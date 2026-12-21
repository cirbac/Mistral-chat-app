import assert from 'node:assert/strict';
import {
  MOTIF_PRODUITS_SUIVIS,
  appliquerSelection,
  cleAssociation,
  cleMot,
  construireCandidats,
  selectionnerCandidats,
} from './mots-cles-quotidiens.mjs';

const secteurs = [
  {
    id: 'automobile', num: '01', nom: 'Automobile',
    keywords: ['voiture', 'électrique', 'voiture électrique', '4x4', 'avion'],
    sous_categories: ['expression marketing ignorée'],
    groupes: [
      {
        id: 'renault', groupe: 'Renault', marques: ['Renault'], commentaire: 'Constructeur de voitures électriques',
        sous_categorie: 'Berlines', siege: 'France (Paris)', lieux_production: ['France'], aliases: [],
        produits: [
          { id: 'clio', nom: 'Renault Clio' },
          { id: 'clio-5', nom: 'Clio 5' },
          { id: 'peugeot-208', nom: 'Peugeot 208' },
          { id: 'clio-paris', nom: 'Clio Paris' },
        ],
      },
      {
        id: 'peugeot', groupe: 'Peugeot', marques: ['Peugeot'], commentaire: 'Constructeur automobile',
        sous_categorie: 'Berlines', siege: 'France (Sochaux)', lieux_production: ['France'], aliases: [], produits: [],
      },
    ],
  },
  {
    id: 'fashion', num: '10', nom: 'Fashion', keywords: ['foulard', 'mode'], sous_categories: [],
    groupes: [
      {
        id: 'vetements-chaussures-et-sport-atelier-paulin', groupe: 'Atelier Paulin', marques: ['Atelier Paulin'],
        commentaire: 'Foulards en soie', sous_categorie: 'Accessoires', siege: 'France (Paris)', lieux_production: ['France'], aliases: [], produits: [],
      },
      {
        id: 'modeco', groupe: 'ModeCo', marques: ['ModeCo'], commentaire: 'Vêtements mode',
        sous_categorie: 'Prêt-à-porter', siege: 'France (Lyon)', lieux_production: ['France'], aliases: [], produits: [],
      },
    ],
  },
];

const candidats = construireCandidats({ secteurs });
assert.equal(cleAssociation('sac à dos'), cleAssociation('sac dos'));
assert.equal(cleAssociation('thé'), 'thé');
assert.equal(cleAssociation('the'), '');
assert.notEqual(cleAssociation('thé'), cleAssociation('the'));
const association = (gid, mot) => candidats.find((candidat) => candidat.gid === gid && candidat.cle === cleAssociation(mot));
assert.equal(MOTIF_PRODUITS_SUIVIS.test('produits-lot12.json'), true);
assert.equal(MOTIF_PRODUITS_SUIVIS.test('produits-phares.json'), true);
assert.equal(MOTIF_PRODUITS_SUIVIS.test('produits-masse-00.json'), false);
assert.equal(association('renault', 'clio')?.priorite, 1);
assert.equal(association('renault', 'renault'), undefined);
assert.equal(association('renault', 'peugeot 208'), undefined);
assert.equal(association('renault', 'clio paris'), undefined);
assert.equal(association('renault', '4x4'), undefined);
assert.equal(association('renault', 'voiture')?.priorite, 2);
assert.equal(association('renault', 'voiture électrique')?.priorite, 2);
assert.equal(association('peugeot', 'voiture'), undefined);
assert.equal(association('peugeot', 'avion'), undefined);
assert.equal(association('renault', 'expression marketing ignorée'), undefined);
assert.equal(association('vetements-chaussures-et-sport-atelier-paulin', 'écharpe')?.provenance, 'source-508');
assert.equal(association('vetements-chaussures-et-sport-atelier-paulin', 'foulard')?.provenance, 'source-508');
assert.equal(association('modeco', 'foulard'), undefined);
assert.equal(association('modeco', 'mode')?.priorite, 2);

const options = { quota: 1000, date: '2026-12-21', existantes: {}, maxParGroupe: 50 };
const premier = selectionnerCandidats(candidats, options);
const second = selectionnerCandidats(candidats, options);
assert.deepEqual(premier.selection, second.selection);
assert.equal(premier.stockInsuffisant, true);
assert.equal(premier.stockRestant, 0);
assert.equal(premier.selection[0].priorite, 0);
assert.ok(premier.selection.length < 1000);

const limite = selectionnerCandidats(candidats, { ...options, maxParGroupe: 1 });
const parGroupe = new Map();
for (const candidat of limite.selection) parGroupe.set(candidat.gid, (parGroupe.get(candidat.gid) ?? 0) + 1);
assert.ok([...parGroupe.values()].every((count) => count <= 1));

const avecExistant = selectionnerCandidats(candidats, {
  ...options,
  existantes: { renault: new Set(['clio']), 'vetements-chaussures-et-sport-atelier-paulin': new Set(['echarpe']) },
});
assert.equal(avecExistant.selection.some((candidat) => candidat.gid === 'renault' && candidat.cle === 'clio'), false);
assert.equal(avecExistant.selection.some((candidat) => candidat.cle === 'echarpe'), false);

const applique = appliquerSelection({}, premier.selection);
assert.equal(applique.ajouts.length, premier.selection.length);
const reapplique = appliquerSelection(applique.mots, premier.selection);
assert.equal(reapplique.ajouts.length, 0);
assert.deepEqual(reapplique.mots, applique.mots);
const doublonSemantique = appliquerSelection({ sac: ['sac à dos'] }, [{ gid: 'sac', cle: cleAssociation('sac dos'), mot: 'sac dos' }]);
assert.equal(doublonSemantique.ajouts.length, 0);

const synthetique = Array.from({ length: 20 }, (_, index) => ({
  gid: `groupe-${index % 4}`, cle: `mot-${index}`, mot: `mot ${index}`, priorite: 1, provenance: 'produit',
}));
const rotationA = selectionnerCandidats(synthetique, { quota: 20, date: '2026-12-21' }).selection.map((candidat) => candidat.cle);
const rotationB = selectionnerCandidats(synthetique, { quota: 20, date: '2026-12-22' }).selection.map((candidat) => candidat.cle);
assert.notDeepEqual(rotationA, rotationB);
const priorite = selectionnerCandidats([
  { gid: 'groupe', cle: 'secteur', mot: 'secteur', priorite: 2, provenance: 'secteur' },
  { gid: 'groupe', cle: 'produit', mot: 'produit', priorite: 1, provenance: 'produit' },
], { quota: 1, date: '2026-12-21' });
assert.equal(priorite.selection[0].cle, 'produit');

console.log(`OK mots-clés quotidiens : ${candidats.length} candidats de test, filtres et déduplication validés`);
