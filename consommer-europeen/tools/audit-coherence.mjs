import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'data');
const FIX = process.argv.includes('--fix');
const CAP_PAR_TYPE = Math.max(1, Number.parseInt(process.env.AUDIT_CAP_PAR_TYPE || '40', 10) || 40);

const secteurs = readdirSync(dataDir).filter((f) => /^secteurs-.*\.json$/.test(f)).sort()
  .flatMap((f) => JSON.parse(readFileSync(join(dataDir, f), 'utf8')));
const extFiles = readdirSync(dataDir).filter((f) => /^extensions-.*\.json$/.test(f)).sort();
const extDatas = extFiles.map((f) => ({ f, data: JSON.parse(readFileSync(join(dataDir, f), 'utf8')) }));
for (const { data } of extDatas) {
  for (const [num, block] of Object.entries(data)) {
    const s = secteurs.find((x) => x.num === num);
    if (s) s.groupes.push(...block.groupes);
  }
}
const all = secteurs.flatMap((s) => s.groupes.map((g) => ({ g, s })));
const mots = JSON.parse(readFileSync(join(dataDir, 'mots-cles-marques.json'), 'utf8'));
const enr = JSON.parse(readFileSync(join(dataDir, 'marques-enrichies.json'), 'utf8'));

const gidFile = new Map();
for (const f of readdirSync(dataDir).filter((f) => /^secteurs-.*\.json$/.test(f)).sort()) {
  const arr = JSON.parse(readFileSync(join(dataDir, f), 'utf8'));
  for (const sx of arr) for (const g of sx.groupes ?? []) gidFile.set(g.id, f);
}
for (const { f, data } of extDatas) {
  for (const b of Object.values(data)) for (const g of b.groupes ?? []) gidFile.set(g.id, f);
}

const UE = new Set(['FR','DE','IT','ES','NL','BE','PT','AT','SE','FI','DK','PL','CZ','SK','HU','RO','BG','HR','SI','EE','LV','LT','LU','IE','GR','CY','MT','GB','CH','NO','IS','MC','LI','SM','VA','AD']);
const HD = new Set(['JP','KR','TW','CA']);
const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const rapport = { incoherences: [], marquesVides: [], produitsDoublons: 0, tachesAjoutees: 0 };
const fixes = [];
const touched = new Set();

for (const { g } of all) {
  const pays = g.siege_pays || '';
  const etranger = /contrôl|rachet|filiale|propriét|fonds|actionnair|détenu|participation|maison mère|holding|états-unis|chine|japon|corée|taïwan|canada/i.test(g.commentaire || '');
  if (g.statut === 'rang1' && pays && !UE.has(pays)) rapport.incoherences.push('rang1 hors UE: ' + g.id + ' (' + pays + ')');
  if (g.statut === 'rang2' && pays && !HD.has(pays)) rapport.incoherences.push('rang2 hors HD: ' + g.id + ' (' + pays + ')');
  if (g.statut === 'hors_zones' && UE.has(pays) && !etranger) rapport.incoherences.push(g.statut + ' siège UE sans contrôle étranger mentionné: ' + g.id);
  if (!g.marques || g.marques.length === 0 || g.marques.every((m) => !m || m.trim().length < 2)) {
    rapport.marquesVides.push(g.id);
    if (FIX) { g.marques = [g.groupe]; fixes.push('marques remplies: ' + g.id); touched.add(gidFile.get(g.id)); }
  }
}

const seen = new Set();
for (const f of readdirSync(dataDir).filter((f) => /^secteurs-.*\.json$/.test(f)).sort()) {
  const arr = JSON.parse(readFileSync(join(dataDir, f), 'utf8'));
  for (const s of arr) for (const g of s.groupes) for (const p of g.produits ?? []) seen.add(p.id);
}
const dirtyProd = new Map();
for (const f of readdirSync(dataDir).filter((f) => /^produits-(phares|lot|masse).*\.json$/.test(f)).sort()) {
  const data = JSON.parse(readFileSync(join(dataDir, f), 'utf8'));
  let changed = false;
  for (const gid of Object.keys(data)) {
    const before = data[gid].length;
    data[gid] = data[gid].filter((p) => { if (seen.has(p.id)) { rapport.produitsDoublons++; changed = true; return false; } seen.add(p.id); return true; });
    if (data[gid].length !== before) changed = true;
  }
  if (changed) dirtyProd.set(f, data);
}

const amelPath = join(dataDir, 'plan-ameliorations.json');
const amel = existsSync(amelPath) ? JSON.parse(readFileSync(amelPath, 'utf8')) : [];
const deja = new Set(amel.map((t) => t.type + '|' + t.gid));
const taches = [];
for (const { g, s } of all) {
  if ((!g.sources || g.sources.length === 0) && !deja.has('source|' + g.id)) {
    const wiki = 'https://fr.wikipedia.org/wiki/' + encodeURIComponent(g.groupe.replace(/ /g, '_').replace(/['’]/g, '%27'));
    taches.push({ type: 'source', gid: g.id, texte: 'Wikipédie — ' + g.groupe + ' — ' + wiki, fait: false });
  }
  if (!enr[g.id] && !deja.has('fiche|' + g.id) && !deja.has('enrich|' + g.id)) {
    const slug = g.groupe.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 24);
    taches.push({ type: 'fiche', gid: g.id, domaine: slug + '.com', histoire: g.groupe + ' — référencé dans la grille v4 (11/10/2026). À compléter (siège : ' + g.siege + ').', fait: false });
  }
  const kws = new Set((mots[g.id] || []).map(norm));
  const manquants = (s.keywords || []).map(norm).filter((k) => k.length >= 4 && !kws.has(k));
  if (manquants.length >= 2 && !deja.has('motsCles|' + g.id)) {
    taches.push({ type: 'motsCles', gid: g.id, mots: manquants.slice(0, 6), fait: false });
  }
  if ((!g.produits || g.produits.length === 0) && !deja.has('produits|' + g.id)) {
    taches.push({ type: 'produits', gid: g.id, produits: [{ nom: g.groupe + ' — produit phare', note: 'À remplacer par un vrai produit phare sourcé.' }], fait: false });
  }
}
rapport.tachesAjoutees = taches.length;

console.log('=== AUDIT COHÉRENCE' + (FIX ? ' (--fix)' : '') + ' ===');
console.log('groupes: ' + all.length + ' | incohérences statut/siège: ' + rapport.incoherences.length + ' | marques vides: ' + rapport.marquesVides.length + ' | ids produits en double: ' + rapport.produitsDoublons + ' | tâches potentielles: ' + taches.length);
for (const x of rapport.incoherences.slice(0, 20)) console.log('  ! ' + x);

let tachesEcrites = 0;
if (FIX) {
  for (const f of touched) writeFileSync(join(dataDir, f), JSON.stringify(JSON.parse(readFileSync(join(dataDir, f), 'utf8')), null, 1) + '\n');
  for (const [f, data] of dirtyProd) writeFileSync(join(dataDir, f), JSON.stringify(data, null, 1) + '\n');
  const perType = {};
  const tachesCap = [];
  for (const t of taches) { const c = (perType[t.type] = (perType[t.type] || 0) + 1); if (c <= CAP_PAR_TYPE) tachesCap.push(t); }
  tachesEcrites = tachesCap.length;
  if (tachesCap.length) writeFileSync(amelPath, JSON.stringify([...amel, ...tachesCap], null, 1) + '\n');
  if (fixes.length || dirtyProd.size || tachesCap.length) {
    console.log('Fix appliqués : ' + fixes.length + ' marques, ' + dirtyProd.size + ' fichiers produits dédupliqués, ' + tachesCap.length + ' tâches ajoutées (cap ' + CAP_PAR_TYPE + '/type)');
  } else {
    console.log('Aucun fix nécessaire.');
  }
}
writeFileSync('/tmp/phase-metrics.json', JSON.stringify({
  incoherences: rapport.incoherences.length,
  marquesCorrigees: fixes.length,
  fichiersProduitsDedupliques: dirtyProd.size,
  produitsDoublons: rapport.produitsDoublons,
  tachesPotentielles: taches.length,
  tachesEcrites,
  capParType: CAP_PAR_TYPE,
  noOp: fixes.length === 0 && dirtyProd.size === 0 && tachesEcrites === 0,
}, null, 2) + '\n');
