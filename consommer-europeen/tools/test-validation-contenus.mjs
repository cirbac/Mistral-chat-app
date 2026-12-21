import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classerTache,
  domaineValide,
  estEntreeMarqueValidee,
  estTaskValidee,
  motifEnrichissementQuarantine,
  tacheValidationRequise,
  textePlaceholder,
} from './validation-contenus.mjs';

assert.equal(domaineValide('renault.com'), true);
assert.equal(domaineValide('group.accor.com'), true);
assert.equal(domaineValide('apple.com/apple-watch'), true);
assert.equal(domaineValide('five guys.com'), false);
assert.equal(domaineValide('domaine_invalide'), false);
assert.equal(domaineValide(''), false);
assert.equal(textePlaceholder('Détails à compléter'), true);
assert.equal(textePlaceholder('Texte court'), false);
assert.equal(textePlaceholder('Une histoire suffisamment détaillée et sourcée sur la marque, son histoire et ses produits.'), false);
assert.equal(textePlaceholder(''), false);

const wikipedia = {
  type: 'source', gid: 'asics', texte: 'Wikipédia — Asics — https://fr.wikipedia.org/wiki/Asics', fait: false,
  validation: { statut: 'valide', methode: 'wikipedia-exists', url: 'https://fr.wikipedia.org/wiki/Asics', valideLe: '2026-12-21' },
};
assert.equal(estTaskValidee(wikipedia), true);
assert.equal(classerTache(wikipedia).destination, 'active');
assert.equal(estTaskValidee({ ...wikipedia, validation: { statut: 'requis' } }), false);
assert.equal(classerTache({ ...wikipedia, validation: { statut: 'requis' } }).destination, 'quarantaine');

const humaine = {
  type: 'enrich', gid: 'renault', domaine: 'renault.com',
  histoire: 'Une histoire officielle suffisamment détaillée et relue sur le constructeur et ses activités.',
  validation: { statut: 'valide', methode: 'humaine', source: 'https://www.renaultgroup.com/', validePar: 'Reviewer', valideLe: '2026-12-21' },
};
assert.equal(estTaskValidee(humaine), true);
assert.equal(estTaskValidee({ ...humaine, validation: { ...humaine.validation, validePar: '' } }), false);
assert.equal(estTaskValidee({ ...humaine, domaine: 'five guys.com' }), false);
assert.equal(estTaskValidee({ ...humaine, histoire: 'Détails à compléter' }), false);

const produits = {
  type: 'produits', gid: 'bel', produits: [{ nom: 'La vache qui rit', openfoodfacts: 'https://fr.openfoodfacts.org/produit/3073781090468' }],
  validation: { statut: 'valide', methode: 'openfoodfacts-exists', url: 'https://fr.openfoodfacts.org/produit/3073781090468', valideLe: '2026-12-21' },
};
assert.equal(estTaskValidee(produits), true);
assert.equal(estTaskValidee({ ...produits, produits: [{ nom: 'Produit inventé' }] }), false);

const marque = {
  groupe: { groupe: 'Marque réel', commentaire: 'Entreprise documentée avec une présentation suffisamment détaillée.' },
  source: 'https://example.com/source-officielle',
  validation: { statut: 'valide', methode: 'humaine', source: 'https://example.com/source-officielle', validePar: 'Reviewer', valideLe: '2026-12-21' },
};
assert.equal(estEntreeMarqueValidee(marque), true);
assert.equal(estEntreeMarqueValidee({ ...marque, validation: { statut: 'requis' } }), false);

assert.equal(motifEnrichissementQuarantine({ domaine: 'five guys.com', histoire: '' }), 'domaine-invalide');
assert.equal(motifEnrichissementQuarantine({ domaine: 'renault.com', histoire: 'Détails à compléter' }), 'texte-generique-ou-placeholder');
assert.equal(motifEnrichissementQuarantine({ domaine: 'renault.com', histoire: '' }), '');
assert.equal(motifEnrichissementQuarantine({ domaine: 'renault.com', histoire: 'Court' }), '');
assert.equal(motifEnrichissementQuarantine({
  domaine: 'renault.com', histoire: 'Court',
  validation: { statut: 'valide', methode: 'humaine', source: 'https://www.renault.com/', validePar: 'Reviewer', valideLe: '2026-12-21' },
}), '');

const requise = tacheValidationRequise('fiche', 'exemple', 'Domaine officiel requis');
assert.equal(requise.quarantaine, true);
assert.equal(requise.validation.statut, 'requis');
assert.equal('domaine' in requise, false);
assert.equal('histoire' in requise, false);
assert.equal('produits' in requise, false);
assert.equal('texte' in requise, false);

const toolsDir = dirname(fileURLToPath(import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'validation-contenus-'));
try {
  const tools = join(temp, 'tools');
  const data = join(temp, 'data');
  mkdirSync(tools);
  mkdirSync(data);
  for (const fichier of ['validation-contenus.mjs', 'audit-coherence.mjs', 'lot-quotidien.mjs']) {
    copyFileSync(join(toolsDir, fichier), join(tools, fichier));
  }
  writeFileSync(join(data, 'secteurs-01.json'), JSON.stringify([{
    id: 'auto', num: '01', nom: 'Automobile', keywords: ['voiture'], sous_categories: [],
    groupes: [{
      id: 'auto-test', groupe: 'Test', marques: ['Test'], siege: 'France', siege_pays: 'FR', statut: 'rang1',
      commentaire: '', sources: [], lieux_production: [], certifications: [], produits: [],
    }],
  }]));
  writeFileSync(join(data, 'marques-enrichies.json'), '{}\n');
  writeFileSync(join(data, 'plan-ameliorations.json'), '[]\n');
  execFileSync('node', [join(tools, 'audit-coherence.mjs'), '--fix'], { stdio: 'pipe' });
  const quarantaine = JSON.parse(readFileSync(join(data, 'plan-ameliorations-quarantaine.json'), 'utf8'));
  assert.equal(quarantaine.taches.length, 3);
  assert.deepEqual(new Set(quarantaine.taches.map((tache) => tache.type)), new Set(['source', 'fiche', 'produits']));
  for (const tache of quarantaine.taches) {
    assert.equal(tache.quarantaine, true);
    assert.equal(tache.validation.statut, 'requis');
    assert.equal('domaine' in tache, false);
    assert.equal('histoire' in tache, false);
    assert.equal('texte' in tache, false);
    assert.equal('produits' in tache, false);
    assert.equal('mots' in tache, false);
  }
  assert.deepEqual(JSON.parse(readFileSync(join(data, 'plan-ameliorations.json'), 'utf8')), []);

  writeFileSync(join(data, 'plan-ajouts.json'), '[]\n');
  writeFileSync(join(data, 'secteurs-01.json'), '[]\n');
  execFileSync('node', [join(tools, 'lot-quotidien.mjs'), '--phase', 'marques', '--dry'], { stdio: 'pipe' });
  const metriques = JSON.parse(readFileSync('/tmp/phase-metrics.json', 'utf8'));
  assert.equal(metriques.noOp, true);
  assert.equal(metriques.suspendu, true);
  assert.equal(metriques.stockInsuffisant, true);
  assert.match(metriques.raison, /aucune marque candidate/);
} finally {
  rmSync(temp, { recursive: true, force: true });
}

console.log('OK validation et quarantaine des contenus');
