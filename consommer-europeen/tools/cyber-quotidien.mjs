import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(root, '..');
const SEVERITES = ['critical', 'high', 'moderate', 'low', 'info'];
const PROJETS = [
  { id: 'racine', cwd: repoRoot, manifest: join(repoRoot, 'package.json'), lock: join(repoRoot, 'package-lock.json') },
  { id: 'consommer-europeen', cwd: root, manifest: join(root, 'package.json'), lock: join(root, 'package-lock.json') },
];

const runNpm = (command, args, options) => {
  const result = spawnSync(command, args, { ...options, maxBuffer: 10 * 1024 * 1024 });
  return { status: result.status ?? 1, stdout: result.stdout || '', stderr: result.stderr || result.error?.message || '' };
};

const lireJson = (path, fallback) => {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, 'utf8'));
};

const ajouterJours = (date, jours) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + jours);
  return value.toISOString().slice(0, 10);
};

const rangSeverite = (severite) => {
  const index = SEVERITES.indexOf(severite);
  return index === -1 ? SEVERITES.length : index;
};

export function comparerVerrous(avant, apres) {
  const a = avant.packages || {};
  const b = apres.packages || {};
  const chemins = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  return chemins.flatMap((chemin) => {
    if (a[chemin]?.version === b[chemin]?.version) return [];
    return [{ chemin, avant: a[chemin]?.version || null, apres: b[chemin]?.version || null }];
  });
}

function advisoriesDe(vulnerabilite) {
  return (vulnerabilite.via || []).flatMap((via) => {
    if (!via || typeof via !== 'object') return [];
    return [{
      source: String(via.source || ''),
      titre: String(via.title || via.name || 'Advisory npm'),
      url: String(via.url || ''),
      severite: String(via.severity || vulnerabilite.severity || 'info'),
    }];
  });
}

function candidatDe(projet, vulnerabilite) {
  const advisories = advisoriesDe(vulnerabilite);
  const empreinte = [projet.id, vulnerabilite.name, vulnerabilite.range, ...advisories.map((a) => a.source)].join('|');
  const fix = vulnerabilite.fixAvailable;
  return {
    id: createHash('sha256').update(empreinte).digest('hex').slice(0, 16),
    source: 'npm',
    titre: advisories[0]?.titre || `Vulnérabilité ${vulnerabilite.severity} sur ${vulnerabilite.name}`,
    severite: vulnerabilite.severity || 'info',
    projet: projet.id,
    package: vulnerabilite.name,
    direct: Boolean(vulnerabilite.isDirect),
    fixDisponible: Boolean(fix),
    majeur: Boolean(fix && typeof fix === 'object' && fix.isSemVerMajor),
    versionCorrective: fix && typeof fix === 'object' && typeof fix.version === 'string' ? fix.version : null,
    range: String(vulnerabilite.range || ''),
    advisories,
  };
}

export function decouperTache(candidat, date) {
  const titres = candidat.majeur
    ? ['Analyser les breaking changes et l’advisory', 'Ajouter ou adapter les tests de compatibilité', 'Appliquer la mise à jour majeure avec revue humaine']
    : candidat.fixDisponible
      ? ['Isoler la mise à jour et vérifier les dépendances concernées', 'Appliquer le correctif compatible avec revue humaine', 'Valider les tests et le second audit']
      : ['Analyser l’advisory et le correctif upstream', 'Définir une mitigation temporaire testée', 'Appliquer le correctif définitif avec revue humaine'];
  return titres.map((titre, index) => ({
    id: `${candidat.id}-etape-${index + 1}`,
    date: ajouterJours(date, index + 1),
    titre,
    statut: 'pending',
  }));
}

function auditerProjet(projet, run) {
  const result = run('npm', ['audit', '--json'], { cwd: projet.cwd, encoding: 'utf8' });
  try {
    const audit = JSON.parse(result.stdout);
    const candidats = Object.values(audit.vulnerabilities || {}).map((vulnerabilite) => candidatDe(projet, vulnerabilite));
    return { projet, audit, candidats, erreur: null };
  } catch {
    return { projet, audit: null, candidats: [], erreur: `npm audit illisible pour ${projet.id}` };
  }
}

function synchroniserBacklog(backlog, audits, date) {
  const actifs = new Map(audits.flatMap((audit) => audit.candidats).map((candidat) => [candidat.id, candidat]));
  for (const tache of backlog.taches) {
    if (tache.source !== 'npm') continue;
    if (tache.statut === 'pending' && !actifs.has(tache.id)) {
      tache.statut = 'done';
      tache.resoluLe = date;
      tache.resolution = 'La vulnérabilité n’apparaît plus dans npm audit.';
    } else if (tache.statut === 'done' && actifs.has(tache.id)) {
      tache.statut = 'pending';
      tache.automatable = false;
      tache.rouvertLe = date;
      tache.sousTaches = decouperTache(tache, date);
    }
  }
  const connus = new Set(backlog.taches.map((tache) => tache.id));
  for (const candidat of actifs.values()) {
    if (connus.has(candidat.id)) continue;
    const automatable = candidat.fixDisponible && !candidat.majeur;
    const tache = {
      ...candidat,
      creeLe: date,
      statut: 'pending',
      automatable,
      ...(automatable ? {} : { sousTaches: decouperTache(candidat, date) }),
    };
    backlog.taches.push(tache);
  }
}

function restaurer(projet, manifest, lock) {
  writeFileSync(projet.manifest, manifest);
  writeFileSync(projet.lock, lock);
}

function executerCorrectif(tache, projet, run) {
  const manifest = readFileSync(projet.manifest, 'utf8');
  const lock = readFileSync(projet.lock, 'utf8');
  const args = tache.direct && tache.versionCorrective
    ? ['install', `${tache.package}@${tache.versionCorrective}`, '--package-lock-only', '--ignore-scripts', '--no-audit']
    : ['update', tache.package, '--package-lock-only', '--ignore-scripts', '--no-audit'];
  const result = run('npm', args, { cwd: projet.cwd, encoding: 'utf8' });
  if (result.status !== 0) {
    restaurer(projet, manifest, lock);
    return { ok: false, erreur: `Échec de la commande npm (code ${result.status})` };
  }
  try {
    const apresManifest = readFileSync(projet.manifest, 'utf8');
    const apresLock = readFileSync(projet.lock, 'utf8');
    const avantVerrou = JSON.parse(lock);
    const apresVerrou = JSON.parse(apresLock);
    const changements = comparerVerrous(avantVerrou, apresVerrou);
    const packageUnique = changements.length === 1 && changements[0].chemin.endsWith(`node_modules/${tache.package}`);
    const cible = changements[0]?.chemin;
    const chemins = [...new Set([...Object.keys(avantVerrou.packages || {}), ...Object.keys(apresVerrou.packages || {})])];
    const horsPerimetre = chemins.some((chemin) => chemin !== cible && (tache.direct ? chemin !== '' : true)
      && JSON.stringify(avantVerrou.packages?.[chemin]) !== JSON.stringify(apresVerrou.packages?.[chemin]));
    if (!packageUnique || horsPerimetre || (!tache.direct && apresManifest !== manifest)) {
      restaurer(projet, manifest, lock);
      return { ok: false, erreur: 'La modification dépasse le package visé' };
    }
    const secondAudit = auditerProjet(projet, run);
    if (secondAudit.erreur || secondAudit.candidats.some((candidat) => candidat.id === tache.id)) {
      restaurer(projet, manifest, lock);
      return { ok: false, erreur: 'Le second audit confirme encore la vulnérabilité' };
    }
    return {
      ok: true,
      correction: {
        id: tache.id,
        titre: tache.titre,
        severite: tache.severite,
        projet: projet.id,
        package: tache.package,
        versionAvant: changements[0].avant,
        versionApres: changements[0].apres,
        advisories: tache.advisories,
        fichiers: [projet.manifest, projet.lock].filter((path, index) => index === 1 || readFileSync(path, 'utf8') !== manifest).map((path) => relative(repoRoot, path)),
      },
    };
  } catch {
    restaurer(projet, manifest, lock);
    return { ok: false, erreur: 'Verrou npm illisible après la modification' };
  }
}

function ecrireSortie(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  const temporaire = `${path}.tmp`;
  writeFileSync(temporaire, content);
  renameSync(temporaire, path);
}

export function executerCycle({ projets = PROJETS, backlogPath = join(root, 'cyber-backlog.json'), metricsPath = '/tmp/cyber-quotidien.json', reportPath = '/tmp/cyber-quotidien.md', date = new Date().toISOString().slice(0, 10), run = runNpm } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Date invalide : ${date}`);
  const backlog = lireJson(backlogPath, { version: 1, taches: [] });
  const backlogAvant = JSON.stringify(backlog);
  const audits = projets.map((projet) => auditerProjet(projet, run));
  synchroniserBacklog(backlog, audits, date);
  const tache = backlog.taches.filter((item) => item.statut === 'pending' && item.automatable)
    .sort((a, b) => rangSeverite(a.severite) - rangSeverite(b.severite) || a.creeLe.localeCompare(b.creeLe) || a.id.localeCompare(b.id))[0];
  let correction = null;
  let erreurCorrectif = null;
  if (tache) {
    const projet = projets.find((item) => item.id === tache.projet);
    const resultat = projet ? executerCorrectif(tache, projet, run) : { ok: false, erreur: `Projet ${tache.projet} introuvable` };
    if (resultat.ok) {
      correction = resultat.correction;
      tache.statut = 'done';
      tache.resoluLe = date;
      tache.resolution = correction;
      delete tache.sousTaches;
    } else {
      erreurCorrectif = resultat.erreur;
      tache.automatable = false;
      tache.derniereErreur = resultat.erreur;
      tache.sousTaches = decouperTache(tache, date);
    }
  }
  const auditsFinaux = correction ? projets.map((projet) => auditerProjet(projet, run)) : audits;
  const backlogModifie = backlogAvant !== JSON.stringify(backlog);
  if (backlogModifie) ecrireSortie(backlogPath, JSON.stringify(backlog, null, 2) + '\n');
  const enAttente = backlog.taches.filter((item) => item.statut === 'pending');
  const revueHumaine = enAttente.filter((item) => !item.automatable);
  const prochaineRevue = revueHumaine.flatMap((item) => (item.sousTaches || []).filter((etape) => etape.statut === 'pending').map((etape) => ({ ...etape, tache: item.titre, severite: item.severite })))
    .sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  const erreurs = [...new Set([...audits, ...auditsFinaux].flatMap((audit) => audit.erreur ? [audit.erreur] : []))];
  const metrics = {
    noOp: !correction && !backlogModifie && erreurs.length === 0,
    corrections: correction ? 1 : 0,
    correction,
    erreurCorrectif,
    audits: audits.map((audit, index) => ({
      projet: audit.projet.id,
      totalInitial: audit.candidats.length,
      totalRestant: auditsFinaux[index].candidats.length,
      criticalRestant: auditsFinaux[index].candidats.filter((item) => item.severite === 'critical').length,
      highRestant: auditsFinaux[index].candidats.filter((item) => item.severite === 'high').length,
    })),
    erreurs,
    backlog: {
      modifie: backlogModifie,
      automatiques: enAttente.filter((item) => item.automatable).length,
      revueHumaine: revueHumaine.length,
      prochaineRevue,
    },
  };
  const lignes = [
    `# Cyber quotidien — ${date}`,
    '',
    '## Correctif du jour',
    correction
      ? `- **${correction.severite.toUpperCase()} — ${correction.package}** (${correction.projet}) : ${correction.versionAvant || '?'} → **${correction.versionApres || '?'}**. Second audit sans cette vulnérabilité.`
      : metrics.erreurs.length
        ? '- **Audit inconclusif** : aucun correctif automatique appliqué, à revérifier en priorité.'
        : '- Aucun correctif automatique sûr appliqué : **noOp**, aucun bug inventé.',
    ...(erreurCorrectif ? [`- Correctif reporté : ${erreurCorrectif}.`] : []),
    '',
    '## File des prochains jours',
    ...(prochaineRevue ? [`- **${prochaineRevue.date}** — ${prochaineRevue.tache} — ${prochaineRevue.titre}`] : ['- Aucune sous-tâche manuelle datée.']),
    `- Correctifs automatiques en attente : **${metrics.backlog.automatiques}**.`,
    `- Chantiers avec revue humaine : **${metrics.backlog.revueHumaine}**.`,
    '',
    '## Audits npm (avant → après)',
    ...metrics.audits.map((audit) => `- ${audit.projet} : **${audit.totalInitial} → ${audit.totalRestant}** vulnérabilité(s), dont ${audit.criticalRestant} critical et ${audit.highRestant} high restants.`),
    ...metrics.erreurs.map((erreur) => `- ⚠️ ${erreur}`),
    '',
    'Limite volontaire : un seul package par exécution. Les upgrades majeurs et les corrections structurelles sont découpés et restent en revue humaine.',
    '',
  ];
  ecrireSortie(metricsPath, JSON.stringify(metrics, null, 2) + '\n');
  ecrireSortie(reportPath, lignes.join('\n'));
  return metrics;
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const index = args.indexOf(name);
    return index === -1 ? fallback : args[index + 1];
  };
  const metrics = executerCycle({
    date: option('--date', new Date().toISOString().slice(0, 10)),
    backlogPath: option('--backlog', join(root, 'cyber-backlog.json')),
    metricsPath: option('--metrics', '/tmp/cyber-quotidien.json'),
    reportPath: option('--report', '/tmp/cyber-quotidien.md'),
  });
  console.log(JSON.stringify(metrics, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
