const base = process.argv[2] || 'http://localhost:3000';
const strict = process.argv.includes('--strict');
let ok = 0, ko = 0;
function check(nom, cond, detail = '') {
  if (cond) { ok++; console.log('  ok  ' + nom); }
  else { ko++; console.log('  KO  ' + nom + (detail ? ' — ' + detail : '')); }
}
async function j(path, opts) {
  const r = await fetch(base + path, opts);
  let body = null;
  try { body = await r.json(); } catch {}
  return { status: r.status, body, text: body ? null : await r.text().catch(() => '') };
}

console.log('Contrat API — ' + base);

const h = await j('/healthz');
check('GET /healthz 200 {ok, groupes>1000}', h.status === 200 && h.body?.ok === true && h.body.groupes > 1000, JSON.stringify(h.body));

const meta = await j('/api/meta');
check('GET /api/meta 200', meta.status === 200);
check('/api/meta.statuts: id/label/couleur/picto', Array.isArray(meta.body?.statuts) && meta.body.statuts.every((s) => s.id && s.label && s.couleur && s.pictogramme), JSON.stringify(meta.body?.statuts?.[0] ?? {}).slice(0, 120));
check('/api/meta.preferences non vide', Array.isArray(meta.body?.preferences) && meta.body.preferences.length >= 3);
check('/api/meta.secteurs non vide', Array.isArray(meta.body?.secteurs) && meta.body.secteurs.length >= 15);

const s = await j('/api/search?q=renault&pref=ue');
check('GET /api/search 200 {q, groupes[]}', s.status === 200 && Array.isArray(s.body?.groupes));
const g0 = s.body?.groupes?.[0] ?? {};
check('lightGroupe: id/groupe/statut/statutLabel/nbProduits/recommande', ['id', 'groupe', 'statut', 'statutLabel', 'nbProduits', 'recommande'].every((k) => k in g0), JSON.stringify(g0).slice(0, 160));
check('lightGroupe: PAS de tableau produits', !('produits' in g0));
check('search q=renault trouve Renault', (s.body?.groupes ?? []).some((g) => /renault/i.test(g.groupe)));
check('search horsPref + masquees présents', Array.isArray(s.body?.horsPref) && typeof s.body?.masquees === 'number');

const gid = g0.id || 'informatique-huawei';
const f = await j('/api/groupes/' + encodeURIComponent(gid) + '?pref=all');
check('GET /api/groupes/:id 200 {sourcesResolues, historique, secteur}', f.status === 200 && Array.isArray(f.body?.sourcesResolues) && Array.isArray(f.body?.historique) && !!f.body?.secteur, f.status + ' ' + JSON.stringify(f.body ?? {}).slice(0, 100));
check('fiche: aCompleter booléen', typeof f.body?.aCompleter === 'boolean');

const cat = await j('/api/catalogue?pref=all&page=0');
check('GET /api/catalogue 200 {items, total}', cat.status === 200 && Array.isArray(cat.body?.groupes) && cat.body?.total > 1000, JSON.stringify(Object.keys(cat.body ?? {})));

const ex = await j('/api/export');
check('GET /api/export {total>1000, licence, groupes[]}', ex.status === 200 && ex.body?.total > 1000 && !!ex.body?.licence && Array.isArray(ex.body?.groupes));

const csv = await fetch(base + '/export.csv');
const csvTxt = await csv.text();
check('GET /export.csv 200 + header id;groupe;...', csv.status === 200 && csvTxt.split('\n')[0].startsWith('id;groupe;') && csvTxt.split('\n').length > 1000);

const og = await fetch(base + '/marque/' + encodeURIComponent(gid));
const ogTxt = await og.text();
check('GET /marque/:id 200 + og:title unique + __MARQUE_ID', og.status === 200 && (ogTxt.match(/og:title/g) || []).length === 1 && ogTxt.includes('__MARQUE_ID'), (ogTxt.match(/og:title/g) || []).length + ' og:title');

const ml = await fetch(base + '/mentions-legales');
const mlTxt = await ml.text();
check('GET /mentions-legales 200 sans donnée perso', ml.status === 200 && !/alexis|abric@/i.test(mlTxt) && mlTxt.includes('admin@sirbaconsul.com'));

const bc = await j('/api/off/barcode/123');
check('GET /api/off/barcode/123 → 400', bc.status === 400);

const ct = await j('/api/contestations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'court' }) });
check('POST /api/contestations invalide → 400', ct.status === 400);

const ad = await j('/api/admin/stats');
check('GET /api/admin/stats sans token → 403', ad.status === 403);

const st = await j('/api/stats', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'vue' }) });
check('POST /api/stats → 200', st.status === 200 && st.body?.ok === true);

const mc = await j('/api/mots-cles?q=ren');
check('GET /api/mots-cles?q 200 {mots[]}', mc.status === 200 && Array.isArray(mc.body?.mots));

console.log(`\n${ok} ok, ${ko} ko sur ${ok + ko}`);
if (strict && ko > 0) process.exit(1);
