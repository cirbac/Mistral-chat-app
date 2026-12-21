import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'data');
const args = process.argv.slice(2);
const nIdx = args.indexOf('--n');
const N = nIdx !== -1 ? Math.max(1, parseInt(args[nIdx + 1] ?? '40', 10) || 40) : 40;

const secteurs = readdirSync(dataDir).filter((f) => /^secteurs-.*\.json$/.test(f)).sort()
  .flatMap((f) => JSON.parse(readFileSync(join(dataDir, f), 'utf8')));
for (const f of readdirSync(dataDir).filter((f) => /^extensions-.*\.json$/.test(f)).sort()) {
  const ext = JSON.parse(readFileSync(join(dataDir, f), 'utf8'));
  for (const [num, b] of Object.entries(ext)) {
    const s = secteurs.find((x) => x.num === num);
    if (s) s.groupes.push(...b.groupes);
  }
}
const groupes = secteurs.flatMap((s) => s.groupes.map((g) => ({ g, s })));

const statePath = join(dataDir, 'croisillon.json');
const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : { checked: {}, mismatches: [] };

const dispo = groupes.filter(({ g }) => !state.checked[g.id]).slice(0, N);
console.log(`Croisement GLEIF/Wikidata : ${dispo.length} groupes à vérifier (${Object.keys(state.checked).length} déjà faits)`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = { 'User-Agent': 'CirbaConsult/1.0 (consommer-europeen; contact alexis.abric@cirbaconsult.com)' };

async function gleifCountry(name) {
  const url = 'https://api.gleif.org/api/v1/lei-records?filter[entity.names]=' + encodeURIComponent(name) + '&page[size]=1';
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (!r.ok) return null;
  const j = await r.json();
  const rec = j.data?.[0]?.attributes;
  const c = rec?.entity?.legalAddress?.country;
  return typeof c === 'string' && /^[A-Z]{2}$/.test(c) ? c : null;
}

async function wikidataQid(name) {
  const url = 'https://www.wikidata.org/w/api.php?action=wbsearchentities&search=' + encodeURIComponent(name) + '&language=fr&format=json&limit=1&type=item';
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (!r.ok) return null;
  const j = await r.json();
  return j.search?.[0]?.id ?? null;
}

const rapport = [];
let mismatches = 0;
for (const { g } of dispo) {
  const gleif = await gleifCountry(g.groupe);
  await sleep(250);
  const qid = await wikidataQid(g.groupe);
  await sleep(250);
  const pays = (g.siege_pays || '').toUpperCase();
  const ok = !gleif || !pays || gleif === pays;
  state.checked[g.id] = { date: new Date().toISOString().slice(0, 10), gleif, wikidata: qid, siege_pays: pays, ok };
  if (!ok) {
    mismatches++;
    rapport.push(`- **${g.groupe}** (${g.id}) : siège déclaré ${pays || '?'} vs GLEIF ${gleif}`);
  }
}
state.mismatches = [...(state.mismatches || []), ...dispo.filter(({ g }) => !state.checked[g.id].ok).map(({ g }) => g.id)];
writeFileSync(statePath, JSON.stringify(state, null, 1) + '\n');

// tâches de vérif dans le plan d'améliorations (cap 20)
const amelPath = join(dataDir, 'plan-ameliorations.json');
if (existsSync(amelPath) && mismatches > 0) {
  const amel = JSON.parse(readFileSync(amelPath, 'utf8'));
  const deja = new Set(amel.map((t) => t.type + '|' + t.gid));
  for (const { g } of dispo) {
    if (state.checked[g.id].ok || deja.has('verif|' + g.id)) continue;
    amel.push({ type: 'verif', gid: g.id, note: `GLEIF indique ${state.checked[g.id].gleif}, fiche déclare ${g.siege_pays || '?'} — à recouper.`, fait: false });
  }
  writeFileSync(amelPath, JSON.stringify(amel, null, 1) + '\n');
}

const total = Object.keys(state.checked).length;
const bad = Object.values(state.checked).filter((c) => !c.ok).length;
console.log(`Vérifiés cette fois: ${dispo.length} | total: ${total}/${groupes.length} | incohérences cumulées: ${bad}`);
console.log('--- rapport ---');
console.log(rapport.slice(0, 30).join('\n') || '(aucune incohérence cette fois)');
writeFileSync(join(root, 'croisillon-rapport.md'), '# Croisillon GLEIF/Wikidata — ' + new Date().toISOString().slice(0, 10) + `\n\nVérifiés: ${total}/${groupes.length} · incohérences: ${bad}\n\n` + (rapport.slice(0, 30).join('\n') || 'Aucune incohérence cette fois.') + '\n');
