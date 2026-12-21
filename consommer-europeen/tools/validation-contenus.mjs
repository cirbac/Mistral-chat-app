import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'data');
const PLACEHOLDERS = /d[ée]tails?\s+à\s+compl[ée]ter|à\s+compl[ée]ter|à\s+v[ée]rifier|non\s+renseign[ée]|groupe\s+r[ée]f[ée]renc[ée]\s+dans\s+la\s+grille|lorem|placeholder|à\s+remplacer\s+par\s+un\s+vrai/i;

export function domaineValide(valeur) {
  const domaine = String(valeur ?? '').trim();
  if (!domaine || domaine.length > 253 || /\s/.test(domaine) || !domaine.includes('.')) return false;
  const hote = domaine.split('/')[0].toLowerCase();
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(hote);
}

function contientPlaceholder(valeur) {
  return PLACEHOLDERS.test(String(valeur ?? '').trim());
}

export function textePlaceholder(valeur) {
  return contientPlaceholder(valeur);
}

function urlValide(valeur) {
  try {
    const url = new URL(String(valeur));
    return ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname);
  } catch {
    return false;
  }
}

function validationCommune(validation) {
  return validation?.statut === 'valide' && Boolean(validation.valideLe) && urlValide(validation.source ?? validation.url);
}

export function estTaskValidee(tache) {
  if (!tache || tache.fait || tache.quarantaine || !validationCommune(tache.validation)) return false;
  const validation = tache.validation;
  if (tache.type === 'source') {
    return validation.methode === 'wikipedia-exists' || Boolean(validation.validePar);
  }
  if (tache.type === 'produits') {
    if (!Array.isArray(tache.produits) || !tache.produits.length) return false;
    if (validation.methode === 'openfoodfacts-exists') return tache.produits.every((produit) => urlValide(produit.openfoodfacts) && !contientPlaceholder(produit.nom));
    return Boolean(validation.validePar) && tache.produits.every((produit) => Boolean(produit.nom) && !contientPlaceholder(produit.nom));
  }
  if (['fiche', 'enrich'].includes(tache.type)) {
    if (!validation.validePar || contientPlaceholder(tache.histoire)) return false;
    return !tache.domaine || domaineValide(tache.domaine);
  }
  return false;
}

export function estEntreeMarqueValidee(entree) {
  if (!entree || entree.fait || entree.quarantaine || !validationCommune(entree.validation)) return false;
  return Boolean(entree.validation.validePar && entree.source && urlValide(entree.source) && entree.groupe?.groupe && !contientPlaceholder(entree.groupe.commentaire));
}

export function motifEnrichissementQuarantine(entree) {
  if (entree?.validation?.statut === 'valide' && validationCommune(entree.validation) && entree.validation.validePar) return '';
  if (entree?.validation) return 'validation-invalide';
  if (entree?.domaine && !domaineValide(entree.domaine)) return 'domaine-invalide';
  if (textePlaceholder(entree?.histoire)) return 'texte-generique-ou-placeholder';
  return '';
}

export function tacheValidationRequise(type, gid, raison) {
  return {
    type,
    gid,
    fait: false,
    quarantaine: true,
    validation: { statut: 'requis' },
    raison,
  };
}

export function classerTache(tache) {
  if (estTaskValidee(tache)) return { destination: 'active', raison: '' };
  const texte = JSON.stringify(tache);
  return {
    destination: 'quarantaine',
    raison: textePlaceholder(texte) ? 'texte-generique-ou-domaine-devine' : 'validation-officielle-ou-humaine-requise',
  };
}

function lireJson(fichier, defaut) {
  return existsSync(fichier) ? JSON.parse(readFileSync(fichier, 'utf8')) : defaut;
}

function ecrireJson(fichier, valeur) {
  writeFileSync(fichier, JSON.stringify(valeur, null, 1) + '\n');
}

function urlWikipedia(texte) {
  const correspondance = String(texte ?? '').match(/https:\/\/fr\.wikipedia\.org\/wiki\/[^\s]+/i);
  return correspondance?.[0] ?? '';
}

async function wikipediaExiste(url) {
  if (!url) return false;
  try {
    const reponse = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
      headers: { 'User-Agent': 'ConsommerEuropeen/1.0 (validation de sources)' },
    });
    if (!reponse.ok) return false;
    const finale = new URL(reponse.url);
    if (finale.hostname !== 'fr.wikipedia.org' || !finale.pathname.startsWith('/wiki/')) return false;
    const contenu = await reponse.text();
    return /<html[\s>]/i.test(contenu) && !/Wikipedia does not have an article with this exact name/i.test(contenu);
  } catch {
    return false;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const dateIndex = args.indexOf('--date');
  const date = dateIndex === -1 ? new Date().toISOString().slice(0, 10) : args[dateIndex + 1];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Date invalide : ${date}`);
  const planPath = join(dataDir, 'plan-ameliorations.json');
  const quarantainePlanPath = join(dataDir, 'plan-ameliorations-quarantaine.json');
  const plan = lireJson(planPath, []);
  const quarantainePlan = lireJson(quarantainePlanPath, { version: 1, taches: [] });
  const actives = [];
  const enQuarantaine = [...(quarantainePlan.taches ?? [])];
  let wikipediaValidees = 0;
  for (const tache of plan) {
    if (tache.fait) {
      actives.push(tache);
      continue;
    }
    if (tache.type === 'source') {
      const url = urlWikipedia(tache.texte);
      if (url) {
        if (await wikipediaExiste(url)) {
          tache.validation = { statut: 'valide', methode: 'wikipedia-exists', url, valideLe: date };
          wikipediaValidees++;
          actives.push(tache);
          continue;
        }
        enQuarantaine.push({ ...tache, quarantaine: true, raison: 'page-wikipedia-inexistante-ou-inaccessible', dateQuarantaine: date });
        continue;
      }
    }
    const classement = classerTache(tache);
    if (classement.destination === 'active') actives.push(tache);
    else enQuarantaine.push({ ...tache, quarantaine: true, raison: classement.raison, dateQuarantaine: date });
  }

  const marquesPath = join(dataDir, 'plan-ajouts.json');
  const marquesQuarantainePath = join(dataDir, 'plan-ajouts-quarantaine.json');
  const marques = lireJson(marquesPath, []);
  const marquesQuarantaine = lireJson(marquesQuarantainePath, { version: 1, entrees: [] });
  const marquesActives = [];
  for (const entree of marques) {
    if (entree.fait || estEntreeMarqueValidee(entree)) marquesActives.push(entree);
    else marquesQuarantaine.entrees.push({ ...entree, quarantaine: true, raison: 'source-et-validation-humaine-requises', dateQuarantaine: date });
  }

  const enrichPath = join(dataDir, 'marques-enrichies.json');
  const enrichQuarantainePath = join(dataDir, 'marques-enrichies-quarantaine.json');
  const enrichissements = lireJson(enrichPath, {});
  const enrichQuarantaine = lireJson(enrichQuarantainePath, { version: 1, entrees: {} });
  const enrichActifs = {};
  let enrichQuarantaines = 0;
  for (const [gid, entree] of Object.entries(enrichissements)) {
    const raison = motifEnrichissementQuarantine(entree);
    if (!raison) enrichActifs[gid] = entree;
    else {
      enrichQuarantaine.entrees[gid] = { ...entree, quarantaine: { raison, date } };
      enrichQuarantaines++;
    }
  }

  const metriques = {
    wikipediaValidees,
    tachesActives: actives.filter((tache) => !tache.fait).length,
    tachesQuarantaine: enQuarantaine.length,
    marquesActives: marquesActives.filter((entree) => !entree.fait).length,
    marquesQuarantaine: marquesQuarantaine.entrees.length,
    enrichissementsActifs: Object.keys(enrichActifs).length,
    enrichissementsQuarantaine: Object.keys(enrichQuarantaine.entrees).length,
    enrichQuarantaines,
    date,
  };
  ecrireJson(planPath, actives);
  if (enQuarantaine.length || existsSync(quarantainePlanPath)) ecrireJson(quarantainePlanPath, { ...quarantainePlan, taches: enQuarantaine });
  ecrireJson(marquesPath, marquesActives);
  if (marquesQuarantaine.entrees.length || existsSync(marquesQuarantainePath)) ecrireJson(marquesQuarantainePath, marquesQuarantaine);
  ecrireJson(enrichPath, enrichActifs);
  if (Object.keys(enrichQuarantaine.entrees).length || existsSync(enrichQuarantainePath)) ecrireJson(enrichQuarantainePath, enrichQuarantaine);
  writeFileSync('/tmp/validation-contenus.json', JSON.stringify(metriques, null, 2) + '\n');
  console.log(JSON.stringify(metriques));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
