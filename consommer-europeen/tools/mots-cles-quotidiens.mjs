import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'data');

const MOTS_OUTILS = new Set(`a au aux avec ce ces cet cette chez dans de des du elle en et ils la le les leur lui ma mais mes ne nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton un une vos votre vous y the and for with from by of in on to an marque marques produit produits modele modeles gamme gammes serie series collection collections edition version versions offre offres service services solution solutions article articles group groupe holding holdings sa sas ag inc llc ltd company co premium design luxe confort qualite prix cher best seller nouveau nouvelle officiel site internet online centre ville formule midi matin soir jour nuit sejour cm mm km kg mg ml cl dl cc cv w kw kwh v ah mah ghz mhz gb go mo ko to px pouce pouces inch inches mp`.split(' '));
const LIEUX_STATIQUES = new Set(`europe europeen europeenne france francais francaise allemagne allemand allemande italie italien italienne espagne espagnol espagnole chine chinois chinoise japon japonais japonaise etats unis royaume uni suisse belgique belgique pays bas suede suedois suedoise norvege norvegien norvegienne danemark danois danoise finlande finlandais finlandaise pologne polonais polonaise autriche autrichien autrichienne portugal portugais portugaise irlande irlandais irlandaise luxembourg monaco canada canadien canadienne coree coréen coreenne taiwan taiwanais taiwanaise inde indien indienne bresil bresilien bresilienne mexique mexicain mexicaine turquie turc turque maroc marocain marocaine algerie algerien algerienne tunisie tunisien tunisienne senegal senegalais senegalaise cote ivoire paris lyon marseille lille bordeaux nantes strasbourg boulogne billancourt`.split(' ').map(cleMot));
export const MOTIF_PRODUITS_SUIVIS = /^produits-(phares|lot).*\.json$/;
const NON_GENERALISABLES = new Set(['echarpe', 'foulard']);
const ASSOCIATIONS_VERIFIEES = [
  { gid: 'vetements-chaussures-et-sport-atelier-paulin', mots: ['foulard', 'écharpe'], source: 508 },
];

export function cleMot(valeur) {
  const brut = String(valeur ?? '').toLowerCase().normalize('NFC').trim();
  if (brut === 'thé') return 'thé';
  return brut.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const MOTS_VIDES_DEDUP = new Set('a au aux avec ce ces cet cette chez dans de des du en et ou la le les un une the and for with from by of in on to an par pas plus mais dont que qui quoi son ses sur se ne y il elle on nous vous ils elles leur leurs mon ma mes ton ta tes pour sans tres'.split(' '));

export function cleAssociation(valeur) {
  const cle = cleMot(valeur);
  if (cle === 'thé') return cle;
  return cle.split(' ').filter((mot) => mot && !MOTS_VIDES_DEDUP.has(mot)).join(' ');
}

function tokens(valeur) {
  return String(valeur ?? '').toLowerCase().normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function stemMot(valeur) {
  const mot = cleMot(valeur);
  return mot.length > 3 ? mot.replace(/(s|x)$/, '') : mot;
}

function hashStable(valeur) {
  let hash = 2166136261;
  for (const caractere of String(valeur)) {
    hash ^= caractere.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function tokensMarque(noms) {
  return new Set(noms.flatMap(tokens).map(cleMot).filter((mot) => mot.length >= 3 && !MOTS_OUTILS.has(mot)));
}

function nettoyer(texte, contexte) {
  const conserves = [];
  for (const brut of tokens(texte)) {
    const mot = cleMot(brut);
    if (!/^\p{L}+$/u.test(brut) || mot.length < 3 || MOTS_OUTILS.has(mot)) continue;
    if (contexte.marquePropre.has(mot)) continue;
    if (contexte.marquesGlobales.has(mot) || contexte.lieuxGlobaux.has(mot)) return [];
    conserves.push(brut);
  }
  return conserves;
}

function variantes(texte, contexte) {
  const mots = nettoyer(texte, contexte);
  if (!mots.length) return [];
  const candidats = [mots.join(' ')];
  return [...new Map(candidats.map((mot) => [cleAssociation(mot), mot])).entries()].filter(([cle, mot]) => {
    const normalise = cleMot(mot);
    const nombreMots = tokens(mot).length;
    return cle.length >= 3 && normalise.length <= 50 && mot.length <= 60 && nombreMots <= 5 && (nombreMots > 1 || normalise.length >= 4) && !MOTS_OUTILS.has(normalise);
  }).map(([cle, mot]) => ({ cle, mot: mot.toLowerCase() }));
}

export function construireCandidats({ secteurs, produitsParGroupe = {}, associationsVerifiees = ASSOCIATIONS_VERIFIEES, nonGeneralisables = NON_GENERALISABLES }) {
  const groupes = secteurs.flatMap((secteur) => secteur.groupes.map((groupe) => ({ secteur, groupe })));
  const marquesGlobales = new Set();
  const lieuxGlobaux = new Set(LIEUX_STATIQUES);
  for (const { groupe } of groupes) {
    for (const mot of tokensMarque([groupe.groupe, ...(groupe.marques ?? [])])) marquesGlobales.add(mot);
    for (const texte of [groupe.siege ?? '', ...(groupe.lieux_production ?? [])]) {
      for (const mot of tokens(texte).map(cleMot)) {
        if (mot.length >= 3 && !MOTS_OUTILS.has(mot)) lieuxGlobaux.add(mot);
      }
    }
  }
  const candidats = new Map();
  const ajouter = (gid, variante, priorite, provenance) => {
    const cleCandidate = `${gid}|${variante.cle}`;
    const precedent = candidats.get(cleCandidate);
    if (!precedent || priorite < precedent.priorite) candidats.set(cleCandidate, { gid, ...variante, priorite, provenance });
  };
  for (const { secteur, groupe } of groupes) {
    const contexte = { marquePropre: tokensMarque([groupe.groupe, ...(groupe.marques ?? [])]), marquesGlobales, lieuxGlobaux };
    const produits = produitsParGroupe[groupe.id] ?? groupe.produits ?? [];
    const tokensContexte = new Set(tokens([
      groupe.groupe,
      ...(groupe.marques ?? []),
      groupe.commentaire ?? '',
      groupe.sous_categorie ?? '',
      ...produits.map((produit) => produit.nom ?? ''),
    ].join(' ')).map(stemMot).filter(Boolean));
    for (const verification of associationsVerifiees.filter((item) => item.gid === groupe.id)) {
      for (const texte of verification.mots) {
        for (const variante of variantes(texte, contexte)) ajouter(groupe.id, variante, 0, `source-${verification.source}`);
      }
    }
    for (const produit of produits) {
      for (const variante of variantes(produit.nom ?? '', contexte)) ajouter(groupe.id, variante, 1, 'produit');
    }
    const motsSectoriels = secteur.keywords ?? [];
    for (const texte of motsSectoriels) {
      if ([...nonGeneralisables].some((mot) => cleMot(texte) === cleMot(mot))) continue;
      for (const variante of variantes(texte, contexte)) {
        const requis = tokens(variante.mot).map(stemMot);
        if (requis.length && requis.every((mot) => tokensContexte.has(mot))) ajouter(groupe.id, variante, 2, 'secteur');
      }
    }
  }
  return [...candidats.values()];
}

export function selectionnerCandidats(candidats, { quota = 1000, date = new Date().toISOString().slice(0, 10), existantes = {}, maxParGroupe = 50 } = {}) {
  const dejaParGroupe = new Map(Object.entries(existantes).map(([gid, mots]) => [gid, new Set(mots)]));
  const disponibles = candidats.filter((candidat) => !(dejaParGroupe.get(candidat.gid) ?? new Set()).has(candidat.cle));
  const tries = [...disponibles].sort((a, b) => a.priorite - b.priorite
    || hashStable(`${date}|${a.gid}|${a.cle}`) - hashStable(`${date}|${b.gid}|${b.cle}`)
    || a.gid.localeCompare(b.gid) || a.cle.localeCompare(b.cle));
  const selection = [];
  const parGroupe = new Map();
  for (const candidat of tries) {
    if (selection.length >= quota) break;
    const count = parGroupe.get(candidat.gid) ?? 0;
    if (count >= maxParGroupe) continue;
    selection.push(candidat);
    parGroupe.set(candidat.gid, count + 1);
  }
  const stockRestant = Math.max(0, disponibles.length - selection.length);
  return {
    selection,
    stockRestant,
    stockInsuffisant: selection.length < quota && stockRestant === 0,
    disponibles: disponibles.length,
    parPriorite: {
      verifiees: disponibles.filter((c) => c.priorite === 0).length,
      produits: disponibles.filter((c) => c.priorite === 1).length,
      sectoriels: disponibles.filter((c) => c.priorite === 2).length,
    },
  };
}

export function appliquerSelection(motsExistants, selection) {
  const mots = Object.fromEntries(Object.entries(motsExistants).map(([gid, mots]) => [gid, [...mots]]));
  const ajouts = [];
  for (const candidat of selection) {
    const existants = new Set((mots[candidat.gid] ?? []).map(cleAssociation));
    if (existants.has(candidat.cle)) continue;
    mots[candidat.gid] = [...(mots[candidat.gid] ?? []), candidat.mot];
    ajouts.push(candidat);
  }
  return { mots, ajouts };
}

function lireJson(fichier, defaut) {
  return existsSync(fichier) ? JSON.parse(readFileSync(fichier, 'utf8')) : defaut;
}

function chargerDonnees() {
  const secteurs = readdirSync(dataDir).filter((f) => /^secteurs-.*\.json$/.test(f)).sort()
    .flatMap((f) => lireJson(join(dataDir, f), []));
  for (const f of readdirSync(dataDir).filter((f) => /^extensions-.*\.json$/.test(f)).sort()) {
    const extensions = lireJson(join(dataDir, f), {});
    for (const [num, block] of Object.entries(extensions)) {
      const secteur = secteurs.find((item) => item.num === num);
      if (secteur) secteur.groupes.push(...(block.groupes ?? []));
    }
  }
  const produitsParGroupe = {};
  for (const groupe of secteurs.flatMap((secteur) => secteur.groupes)) {
    produitsParGroupe[groupe.id] = [...(groupe.produits ?? [])];
  }
  for (const f of readdirSync(dataDir).filter((f) => MOTIF_PRODUITS_SUIVIS.test(f)).sort()) {
    const produits = lireJson(join(dataDir, f), {});
    for (const [gid, liste] of Object.entries(produits)) {
      if (!Array.isArray(liste)) continue;
      produitsParGroupe[gid] = [...(produitsParGroupe[gid] ?? [])];
      const ids = new Set(produitsParGroupe[gid].map((produit) => produit.id));
      produitsParGroupe[gid].push(...liste.filter((produit) => !ids.has(produit.id)));
    }
  }
  return { secteurs, produitsParGroupe };
}

async function main() {
  const args = process.argv.slice(2);
  const option = (nom, defaut) => {
    const index = args.indexOf(nom);
    return index === -1 ? defaut : args[index + 1];
  };
  const quota = Math.max(0, Math.min(10000, Number.parseInt(option('--quota', '1000'), 10) || 0));
  const maxParGroupe = Math.max(1, Math.min(1000, Number.parseInt(option('--max-par-groupe', '50'), 10) || 50));
  const date = option('--date', new Date().toISOString().slice(0, 10));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Date invalide : ${date}`);
  const dry = args.includes('--dry');
  const { secteurs, produitsParGroupe } = chargerDonnees();
  const motsExistants = lireJson(join(dataDir, 'mots-cles-marques.json'), {});
  const groupes = secteurs.flatMap((secteur) => secteur.groupes);
  const existantes = Object.fromEntries(groupes.map((groupe) => [groupe.id, new Set([
    ...(motsExistants[groupe.id] ?? []),
    ...(groupe.aliases ?? []),
  ].map(cleAssociation))]));
  const candidats = construireCandidats({ secteurs, produitsParGroupe });
  const resultat = selectionnerCandidats(candidats, { quota, date, existantes, maxParGroupe });
  const { mots, ajouts } = appliquerSelection(motsExistants, resultat.selection);
  const metriques = {
    motsCles: ajouts.length,
    groupes: new Set(ajouts.map((candidat) => candidat.gid)).size,
    quota,
    stockRestant: resultat.stockRestant,
    stockInsuffisant: resultat.stockInsuffisant,
    candidatsDisponibles: resultat.disponibles,
    candidatsVerifies: resultat.parPriorite.verifiees,
    candidatsProduits: resultat.parPriorite.produits,
    candidatsSectoriels: resultat.parPriorite.sectoriels,
    noOp: ajouts.length === 0,
    date,
  };
  writeFileSync('/tmp/phase-metrics.json', JSON.stringify(metriques, null, 2) + '\n');
  writeFileSync('/tmp/mots-cles-selection.json', JSON.stringify(ajouts, null, 2) + '\n');
  console.log(JSON.stringify(metriques));
  console.log(ajouts.slice(0, 20).map((candidat) => `${candidat.gid} + ${candidat.mot} (${candidat.provenance})`).join('\n'));
  if (!dry && ajouts.length) {
    writeFileSync(join(dataDir, 'mots-cles-marques.json'), JSON.stringify(mots, null, 1) + '\n');
    const historiquePath = join(dataDir, 'mots-cles-historique.json');
    const historique = lireJson(historiquePath, { version: 1, runs: [] });
    historique.runs = [...(historique.runs ?? []), metriques].slice(-30);
    writeFileSync(historiquePath, JSON.stringify(historique, null, 1) + '\n');
  }
  const titre = `Travail auto motscles ${date} : ${ajouts.length} associations`;
  const body = `## Lot automatique du ${date}\n\n- Nouvelles associations marque/mot-clé : **${ajouts.length}**\n- Groupes concernés : **${metriques.groupes}**\n- Quota demandé : ${quota}\n- Candidats pertinents restants : ${resultat.stockRestant}\n- Origine : produits déjà référencés d’abord, puis mots-clés sectoriels ; associations vérifiées prioritaires.\n- Stock insuffisant : ${resultat.stockInsuffisant ? 'oui' : 'non'}\n\n## Exemples\n\n${ajouts.slice(0, 20).map((candidat) => `- \`${candidat.gid}\` + « ${candidat.mot} » (${candidat.provenance})`).join('\n') || '- Aucun candidat pertinent nouveau.'}\n\n## Vérification\n\n- Déduplication par groupe avec les mots-clés et alias existants.\n- Exclusion des nombres, unités, marques tierces, lieux et mots-outils.\n- Maximum ${maxParGroupe} associations par groupe et par jour.\n- check:data, build et tests de recherche avant publication.`;
  writeFileSync('/tmp/lot-titre.txt', titre + '\n');
  writeFileSync('/tmp/lot-body.md', body + '\n');
  if (dry || !ajouts.length) return;
  execSync('node tools/check-data.mjs', { cwd: root, stdio: 'inherit' });
  execSync('npm run build', { cwd: root, stdio: 'inherit' });
  execSync(`set -euo pipefail\nPORT=3987 RL_LIMIT=100000 node dist/server.js > /tmp/mots-cles-server.log 2>&1 &\nPID=$!\ntrap 'kill "$PID" 2>/dev/null || true' EXIT\nfor i in $(seq 1 30); do\n  if curl -sf http://localhost:3987/healthz > /dev/null; then break; fi\n  sleep 1\ndone\nnode tools/test-recherche.mjs http://localhost:3987 --strict`, { cwd: root, stdio: 'inherit', shell: '/bin/bash' });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
