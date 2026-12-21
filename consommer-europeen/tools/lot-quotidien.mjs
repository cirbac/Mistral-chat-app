import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { estEntreeMarqueValidee, estTaskValidee } from './validation-contenus.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'data');

const args = process.argv.slice(2);
const nIdx = args.indexOf('--n');
const N = nIdx !== -1 ? Math.max(1, parseInt(args[nIdx + 1] ?? '6', 10) || 6) : 6;
const mIdx = args.indexOf('--m');
let M = mIdx !== -1 ? Math.max(0, parseInt(args[mIdx + 1] ?? '8', 10) || 0) : 8;
const DRY = args.includes('--dry');
const pIdx = args.indexOf('--phase');
const PHASE = pIdx !== -1 ? String(args[pIdx + 1] || 'marques') : 'marques';
const AMEL_TYPES = { produits: ['produits'], motscles: ['motsCles'], fiches: ['fiche', 'enrich', 'source'] }[PHASE] || null;

function terminerSansStock(raison) {
  const date = new Date().toISOString().slice(0, 10);
  const metriques = {
    marques: 0, taches: 0, sources: 0, produits: 0, motsCles: 0, enrichissements: 0, ajouts: 0,
    noOp: true, suspendu: true, stockInsuffisant: true, raison, phase: PHASE, date,
  };
  writeFileSync('/tmp/phase-metrics.json', JSON.stringify(metriques, null, 2) + '\n');
  writeFileSync('/tmp/lot-titre.txt', `Travail auto ${PHASE} ${date} : stock validé épuisé\n`);
  writeFileSync('/tmp/lot-body.md', `## Stock validé épuisé\n\nPhase \`${PHASE}\` suspendue : ${raison}.\n\nAucune donnée n’a été publiée. Fournir des candidats sourcés et validés avant de reprendre la phase.`);
  console.log(`Phase ${PHASE} suspendue : ${raison}`);
  process.exit(0);
}

function slugify(s) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const planPath = join(dataDir, 'plan-ajouts.json');
if (!existsSync(planPath)) {
  terminerSansStock('plan-ajouts.json absent');
}
const plan = JSON.parse(readFileSync(planPath, 'utf8'));

const secteurs = readdirSync(dataDir).filter((f) => /^secteurs-.*\.json$/.test(f)).sort()
  .flatMap((f) => JSON.parse(readFileSync(join(dataDir, f), 'utf8')));
const secteurByNum = new Map(secteurs.map((s) => [s.num, s]));

let maxLot = 0;
for (const f of readdirSync(dataDir)) {
  const m = f.match(/^(?:extensions|sources|produits)-lot(\d+)\.json$/);
  if (m) maxLot = Math.max(maxLot, parseInt(m[1], 10));
}
const lotNum = maxLot + 1;
const lotTag = String(lotNum).padStart(2, '0');

const sources = Object.assign({}, ...readdirSync(dataDir).filter((f) => /^sources.*\.json$/.test(f)).sort()
  .map((f) => JSON.parse(readFileSync(join(dataDir, f), 'utf8'))));
let nextSource = 0;
for (const k of Object.keys(sources)) { const v = parseInt(k, 10); if (Number.isFinite(v)) nextSource = Math.max(nextSource, v); }
const normTxt0 = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
{
  const nomsExistants0 = new Set();
  const idsExistants0 = new Set();
  const scan = (g) => { idsExistants0.add(g.id); nomsExistants0.add(normTxt0(g.groupe)); for (const m of g.marques ?? []) nomsExistants0.add(normTxt0(m)); };
  for (const sx of secteurs) for (const g of sx.groupes) scan(g);
  for (const f of readdirSync(dataDir).filter((f) => /^extensions-.*\.json$/.test(f))) {
    for (const b of Object.values(JSON.parse(readFileSync(join(dataDir, f), 'utf8')))) for (const g of b.groupes ?? []) scan(g);
  }
  for (const e of plan) {
    if (e.fait) continue;
    const noms = [e.groupe?.groupe, ...(e.groupe?.marques ?? [])].map((x) => normTxt0(x)).filter(Boolean);
    if (noms.some((n) => nomsExistants0.has(n))) { e.fait = true; e.ignore = 'deja-present'; }
  }
  writeFileSync(planPath, JSON.stringify(plan, null, 1) + '\n');
}
const dispo = plan.filter((e) => !e.fait && estEntreeMarqueValidee(e));
const lot = PHASE === 'marques' ? dispo.slice(0, N) : [];
if (PHASE === 'marques' && !lot.length) {
  terminerSansStock('aucune marque candidate avec source et validation humaine');
}
if (AMEL_TYPES && !existsSync(join(dataDir, 'plan-ameliorations.json'))) {
  terminerSansStock('plan-ameliorations.json absent');
}
console.log(`Phase ${PHASE} : ${lot.length} marque(s) (${dispo.length} restantes au plan)`);


const ext = {};
const src = {};
const prod = {};
let keywordAdditions = 0;
let productAdditions = 0;
let enrichAdditions = 0;
const mots = JSON.parse(readFileSync(join(dataDir, 'mots-cles-marques.json'), 'utf8'));
const enr = JSON.parse(readFileSync(join(dataDir, 'marques-enrichies.json'), 'utf8'));
const aujourdhui = new Date().toISOString().slice(0, 10);
const normTxt = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const dejaVus = new Set();
const nomsExistants = new Set();
const ajouterGroupeExistant = (g) => {
  dejaVus.add(g.id);
  nomsExistants.add(normTxt(g.groupe));
  for (const m of g.marques ?? []) nomsExistants.add(normTxt(m));
};
for (const s of secteurs) for (const g of s.groupes) ajouterGroupeExistant(g);
for (const f of readdirSync(dataDir).filter((f) => /^extensions-.*\.json$/.test(f))) {
  const ext = JSON.parse(readFileSync(join(dataDir, f), 'utf8'));
  for (const block of Object.values(ext)) for (const g of block.groupes ?? []) ajouterGroupeExistant(g);
}

for (const e of lot) {
  const s = secteurByNum.get(e.num);
  if (!s) throw new Error(`Secteur inconnu dans le plan: ${e.num}`);
  const nom = e.groupe.groupe.trim();
  let gid = s.id + '-' + slugify(nom);
  let i = 2;
  while (dejaVus.has(gid)) gid = s.id + '-' + slugify(nom) + '-' + i++;
  dejaVus.add(gid);
  const srcIds = [];
  if (e.source && String(e.source).trim()) {
    nextSource += 1;
    src[String(nextSource)] = String(e.source).trim().slice(0, 500);
    srcIds.push(nextSource);
  }
  const g = {
    id: gid,
    groupe: nom,
    marques: (e.groupe.marques ?? [nom]).map(String),
    siege: e.groupe.siege ?? 'À vérifier',
    siege_pays: (e.groupe.siege_pays ?? '??').toUpperCase().slice(0, 2),
    statut: e.groupe.statut ?? 'propose',
    sous_categorie: e.groupe.sous_categorie ?? '',
    commentaire: (e.groupe.commentaire ?? '') + (srcIds.length ? ` [${srcIds.join(',')}]` : ''),
    sources: srcIds,
    lieux_production: e.groupe.lieux_production ?? [],
    certifications: e.groupe.certifications ?? [],
    produits: [],
  };
  for (const p of e.produits ?? []) {
    if (!p.nom || String(p.nom).trim().length < 2) continue;
    g.produits.push({
      id: gid + '-' + slugify(String(p.nom)).slice(0, 60),
      nom: String(p.nom).trim().slice(0, 120),
      assemblage: p.assemblage ? String(p.assemblage).slice(0, 80) : null,
      origine_pieces: p.origine_pieces ? String(p.origine_pieces).slice(0, 80) : null,
      certifications: p.certifications ?? [],
      note: p.note ? String(p.note).slice(0, 300) : '',
    });
  }
  (ext[e.num] ??= { groupes: [] }).groupes.push(g);
  if (g.produits.length) prod[gid] = g.produits;
  productAdditions += g.produits.length;
  if (e.motsCles?.length) {
    const add = e.motsCles.map((k) => String(k).trim().toLowerCase()).filter(Boolean);
    mots[gid] = [...new Set(add)];
    keywordAdditions += new Set(add.map(normTxt)).size;
  }
  if (e.enrich) {
    enr[gid] = e.enrich;
    enrichAdditions++;
  }
  e.fait = true;
  e.faitLe = aujourdhui;
}

// --- Améliorations du jour (plan-ameliorations.json) ---
const amelPath = join(dataDir, 'plan-ameliorations.json');
let amelFaites = 0;
let restantsAmel = 0;
const amelResume = [];
if (existsSync(amelPath) && PHASE !== 'marques') {
  const amel = JSON.parse(readFileSync(amelPath, 'utf8'));
  const dispoAmel = amel.filter((t) => !t.fait && estTaskValidee(t) && (!AMEL_TYPES || AMEL_TYPES.includes(t.type)));
  if (AMEL_TYPES && mIdx === -1) M = 10;
  const taches = dispoAmel.slice(0, M);
  restantsAmel = dispoAmel.length - taches.length;
  if (AMEL_TYPES && !taches.length) { terminerSansStock('aucune tâche avec validation traçable'); }
  const fileOf = new Map();
  for (const f of readdirSync(dataDir).filter((f) => /^(secteurs|extensions)-.*\.json$/.test(f)).sort()) {
    const data = JSON.parse(readFileSync(join(dataDir, f), 'utf8'));
    const blocks = Array.isArray(data) ? data : Object.values(data);
    for (const b of blocks) for (const gg of b.groupes ?? []) fileOf.set(gg.id, { f, data, gg });
  }
  const dirty = new Map();
  for (const t of taches) {
    const loc = fileOf.get(t.gid);
    const gg = loc ? loc.gg : null;
    if (!gg) { t.fait = true; t.ignore = 'groupe-introuvable'; continue; }
    if ((t.type === 'source' || t.type === 'fiche') && t.texte) {
      nextSource += 1;
      src[String(nextSource)] = String(t.texte).slice(0, 500);
      gg.sources = [...(gg.sources ?? []), nextSource];
      const tag = '[' + nextSource + ']';
      if (!String(gg.commentaire ?? '').includes(tag)) gg.commentaire = (String(gg.commentaire ?? '') + ' ' + tag).trim();
      amelResume.push('source #' + nextSource + ' → ' + gg.groupe);
    } else if (t.type === 'motsCles' && Array.isArray(t.mots)) {
      const existantes = new Set([...(mots[t.gid] ?? []), ...(gg.aliases ?? [])].map(normTxt));
      const add = [...new Map(t.mots.map((k) => String(k).trim().toLowerCase()).filter((k) => k.length >= 2 && k.length <= 40).map((k) => [normTxt(k), k])).values()]
        .filter((k) => !existantes.has(normTxt(k)));
      if (add.length) {
        mots[t.gid] = [...new Set([...(mots[t.gid] ?? []), ...add])];
        gg.aliases = [...new Set([...(gg.aliases ?? []), ...add])];
        keywordAdditions += add.length;
        amelResume.push('mots-clés +' + add.length + ' → ' + gg.groupe);
      }
    } else if ((t.type === 'enrich' || t.type === 'fiche') && t.domaine) {
      enr[t.gid] = { ...enr[t.gid], domaine: String(t.domaine).slice(0, 60), histoire: String(t.histoire ?? '').slice(0, 400) };
      enrichAdditions++;
      amelResume.push('enrich → ' + gg.groupe);
    } else if (t.type === 'produits' && Array.isArray(t.produits)) {
      gg.produits = gg.produits ?? [];
      const deja = new Set(gg.produits.map((p2) => p2.id));
      let n = 0;
      for (const pr of t.produits) {
        const pn = String(pr.nom ?? '').trim();
        if (pn.length < 2 || pn.length > 120) continue;
        const pid = t.gid + '-' + slugify(pn).slice(0, 60);
        if (deja.has(pid)) continue;
        deja.add(pid);
        gg.produits.push({ id: pid, nom: pn, assemblage: pr.assemblage ? String(pr.assemblage).slice(0, 80) : null, origine_pieces: pr.origine_pieces ? String(pr.origine_pieces).slice(0, 80) : null, certifications: Array.isArray(pr.certifications) ? pr.certifications : [], note: pr.note ? String(pr.note).slice(0, 300) : '' });
        n++;
      }
      productAdditions += n;
      if (n) amelResume.push('+' + n + ' produit(s) → ' + gg.groupe);
    }
    t.fait = true;
    t.faitLe = aujourdhui;
    if (loc) dirty.set(loc.f, loc.data);
    amelFaites++;
  }
  for (const [f, data] of dirty) writeFileSync(join(dataDir, f), JSON.stringify(data, null, 1) + '\n');
  writeFileSync(amelPath, JSON.stringify(amel, null, 1) + '\n');
  console.log('Améliorations appliquées : ' + amelFaites + ' (restantes: ' + (dispoAmel.length - taches.length) + ')');
  for (const r of amelResume.slice(0, 20)) console.log('  - ' + r);
}

if (Object.keys(ext).length) writeFileSync(join(dataDir, `extensions-lot${lotTag}.json`), JSON.stringify(ext, null, 1) + '\n');
if (Object.keys(src).length) writeFileSync(join(dataDir, `sources-lot${lotTag}.json`), JSON.stringify(src, null, 1) + '\n');
if (Object.keys(prod).length) writeFileSync(join(dataDir, `produits-lot${lotTag}.json`), JSON.stringify(prod, null, 1) + '\n');
writeFileSync(join(dataDir, 'mots-cles-marques.json'), JSON.stringify(mots, null, 1) + '\n');
writeFileSync(join(dataDir, 'marques-enrichies.json'), JSON.stringify(enr, null, 1) + '\n');
writeFileSync(planPath, JSON.stringify(plan, null, 1) + '\n');
console.log(`Fichiers écrits : extensions-lot${lotTag}.json (${Object.values(ext).reduce((a, b) => a + b.groupes.length, 0)} groupes), sources-lot${lotTag}.json (${Object.keys(src).length} sources), produits-lot${lotTag}.json (${Object.keys(prod).length} groupes avec produits)`);
const restants = PHASE === 'marques' ? dispo.length - lot.length : restantsAmel;
const suspendu = restants === 0;
const metriques = {
  marques: lot.length,
  taches: amelFaites,
  sources: Object.keys(src).length,
  produits: productAdditions,
  motsCles: keywordAdditions,
  enrichissements: enrichAdditions,
  ajouts: lot.length + amelFaites,
  restants,
  suspendu,
  stockInsuffisant: suspendu,
  noOp: lot.length === 0 && productAdditions === 0 && keywordAdditions === 0 && enrichAdditions === 0 && Object.keys(src).length === 0,
};
writeFileSync('/tmp/phase-metrics.json', JSON.stringify(metriques, null, 2) + '\n');

console.log('--- validation : check:data ---');
execSync('node tools/check-data.mjs', { cwd: root, stdio: 'inherit' });
console.log('--- build tsc ---');
execSync('rm -rf dist && npx tsc', { cwd: root, stdio: 'inherit' });
console.log('--- tests recherche ---');
execSync('PORT=3987 RL_LIMIT=100000 node dist/server.js > /tmp/lot-quotidien-server.log 2>&1 & sleep 4; node tools/test-recherche.mjs http://localhost:3987 --strict; kill %1 2>/dev/null || true', { cwd: root, stdio: 'inherit', shell: '/bin/bash' });

if (DRY) {
  console.log('Mode --dry : pas de commit git.');
  process.exit(0);
}

const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
const runTag = String(process.env.GITHUB_RUN_ID || lotTag).replace(/[^a-zA-Z0-9_-]/g, '');
const branch = `bot/lot-auto-${dateTag}-${slugify(PHASE) || 'phase'}-${runTag}`;
const titre = ('Travail auto ' + PHASE + ' ' + new Date().toISOString().slice(0, 10) + ' : ' + (lot.length ? lot.length + ' marques' : '') + (typeof amelFaites !== 'undefined' && amelFaites ? ' + ' + amelFaites + ' améliorations' : '')).replace(/\s+/g, ' ').trim();
const body = `## Lot automatique du ${aujourdhui}

${lot.length} marque(s) piochées dans \`data/plan-ajouts.json\` (${dispo.length - lot.length} restantes) :

${lot.map((e) => `- **${e.groupe.groupe}** (${e.num}${e.groupe.siege_pays ? ', ' + e.groupe.siege_pays : ''}, ${e.groupe.statut})${(e.produits ?? []).length ? ` — ${(e.produits ?? []).length} produit(s)` : ''}`).join('\n')}

Fichiers : \`extensions-lot${lotTag}.json\`, \`sources-lot${lotTag}.json\`, \`produits-lot${lotTag}.json\` + améliorations (sources/mots-clés/enrich/produits) depuis \`plan-ameliorations.json\` + mots-clés + enrichissements + plan marqué fait.

## Métriques réelles
- Marques : ${lot.length}
- Sources : ${Object.keys(src).length}
- Produits : ${productAdditions}
- Nouvelles associations de mots-clés : ${keywordAdditions}
- Enrichissements : ${enrichAdditions}

## Vérification (CI)
- check:data, build tsc et tests recherche stricts (lancés aussi en local avant commit)
`;
writeFileSync('/tmp/lot-titre.txt', titre + '\n');
writeFileSync('/tmp/lot-body.md', body);

execSync('git config user.name "vibe-bot" && git config user.email "vibe-bot@mistral.ai"', { cwd: join(root, '..'), stdio: 'inherit' });
execSync(`git checkout -B ${branch}`, { cwd: join(root, '..'), stdio: 'inherit' });
execSync('git add -- consommer-europeen/data', { cwd: join(root, '..'), stdio: 'inherit' });
if (execSync('git status --porcelain -- consommer-europeen/data', { cwd: join(root, '..') }).toString().trim() === '') { console.log('Aucun changement — rien à committer.'); process.exit(0); }
execSync('git commit --no-gpg-sign -m ' + JSON.stringify(titre + `\n\nGénéré automatiquement par tools/lot-quotidien.mjs (plan-ajouts.json).\n\nCo-authored-by: vibe-bot <vibe@mistral.ai>`), { cwd: join(root, '..'), stdio: 'inherit' });
console.log(`Branche prête : ${branch}`);
console.log(JSON.stringify({ branch, lot: lotTag, n: lot.length, restant: dispo.length - lot.length }));
