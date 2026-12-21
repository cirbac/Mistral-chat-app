import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(root, '..');
const LIVE = process.env.CE_LIVE_URL || 'https://consommer-europeen.onrender.com';
const LOCAL = process.env.CE_LOCAL_URL || 'http://localhost:3988';

const findings = [];
const ok = [];
const inconclusive = [];
const sev = (s, msg) => findings.push({ severity: s, msg });
const unknown = (msg) => { inconclusive.push(msg); sev('medium', msg); };
const good = (msg) => ok.push(msg);

// 1) npm audit
const auditRaw = (() => { try { return execSync('npm audit --json', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) { return e.stdout?.toString() || '{}'; } })();
try {
  const a = JSON.parse(auditRaw);
  const vulns = a.vulnerabilities || {};
  const counts = { critical: 0, high: 0, moderate: 0, low: 0 };
  for (const v of Object.values(vulns)) counts[v.severity] = (counts[v.severity] || 0) + 1;
  if (counts.critical > 0) sev('critical', `npm audit: ${counts.critical} vulnérabilités CRITICAL`);
  if (counts.high > 0) sev('high', `npm audit: ${counts.high} vulnérabilités HIGH`);
  if (counts.critical === 0 && counts.high === 0) good(`npm audit: 0 critical/high (${counts.moderate} moderate, ${counts.low} low)`);
} catch { unknown('npm audit illisible'); }

// 2) scan secrets dans le dépôt
const PATTERNS = [
  [/ghp_[A-Za-z0-9]{36}/, 'token GitHub (ghp_)'],
  [/github_pat_[A-Za-z0-9_]{22,}/, 'PAT GitHub fin (github_pat_)'],
  [/AKIA[0-9A-Z]{16}/, 'clé AWS (AKIA)'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'clé privée PEM'],
  [/xox[baprs]-[A-Za-z0-9-]{10,}/, 'token Slack'],
  [/sk-[A-Za-z0-9]{20,}/, 'clé API type sk-'],
  [/(?:password|passwd|secret|api[_-]?key)\s*[:=]\s*["'][^"'\s]{8,}["']/i, 'secret en clair (password=...)'],
];
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'apercu', 'assets', 'apercu-design']);
const SKIP_FILES = /\.(png|jpg|jpeg|gif|webp|ico|woff2?|ttf)$/i;
let scanned = 0;
const walk = (dir) => {
  for (const e of readdirSync(dir)) {
    if (SKIP_DIRS.has(e)) continue;
    const p = join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) { walk(p); continue; }
    if (SKIP_FILES.test(e)) continue;
    let txt;
    try { txt = readFileSync(p, 'utf8'); } catch { continue; }
    if (txt.length > 500_000) continue;
    scanned++;
    for (const [re, label] of PATTERNS) {
      const m = txt.match(re);
      if (m) sev('critical', `secret détecté (${label}) dans ${relative(repoRoot, p)}`);
    }
  }
};
const findingsBeforeSecrets = findings.length;
walk(repoRoot);
if (findings.length === findingsBeforeSecrets) good(`scan secrets: ${scanned} fichiers scannés, aucun pattern trouvé`);

// 3) endpoints admin sans token → 403
const adminPosts = ['/api/admin/groupe', '/api/produits', '/api/admin/import'];
for (const base of [LOCAL, LIVE]) {
  for (const ep of adminPosts) {
    try {
      const r = await fetch(base + ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(15000) });
      if (r.status === 403 || r.status === 404) good(`${base === LIVE ? 'live' : 'local'} ${ep} sans token → ${r.status}`);
      else sev('critical', `${base === LIVE ? 'live' : 'local'} ${ep} sans token → ${r.status} (ATTENDU 403/404)`);
    } catch (e) { unknown( `${base} ${ep}: erreur réseau ${e.message}`); }
  }
  try {
    const r = await fetch(base + '/api/admin/ajouts', { signal: AbortSignal.timeout(15000) });
    if (r.status === 403) good(`${base === LIVE ? 'live' : 'local'} GET /api/admin/ajouts sans token → 403`);
    else sev('high', `${base === LIVE ? 'live' : 'local'} /api/admin/ajouts sans token → ${r.status}`);
  } catch (e) { unknown( `${base} /api/admin/ajouts: ${e.message}`); }
}

// 4) headers de sécurité (live)
try {
  const r = await fetch(LIVE + '/', { signal: AbortSignal.timeout(20000) });
  const h = r.headers;
  const expect = {
    'content-security-policy': 'CSP',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'X-Frame-Options',
    'referrer-policy': 'Referrer-Policy',
    'strict-transport-security': 'HSTS',
  };
  for (const [k, label] of Object.entries(expect)) {
    if (h.get(k)) good(`live header ${label} présent`);
    else sev(k === 'strict-transport-security' ? 'medium' : 'high', `live header ${label} MANQUANT`);
  }
  const csp = h.get('content-security-policy') || '';
  if (/unsafe-inline/.test(csp) && !/script-src[^;]*'unsafe-inline'/.test(csp)) { /* ok si ciblé */ }
  if (/'unsafe-inline'/.test(csp.split('script-src')[1] || '')) sev('medium', 'CSP script-src contient unsafe-inline');
} catch (e) { unknown( `live headers: ${e.message}`); }

// 5) rate limiting (local, limite haute désactivée exprès ? non — on teste avec la limite par défaut via une instance dédiée : ici on vérifie juste que l'en-tête existe)
try {
  const r = await fetch(LOCAL + '/api/search?q=test', { signal: AbortSignal.timeout(15000) });
  const rl = r.headers.get('ratelimit-limit') || r.headers.get('x-ratelimit-limit');
  if (rl) good(`rate-limit actif (${rl}/min)`);
  else sev('low', 'pas d\'en-tête rate-limit visible sur /api/search');
} catch (e) { unknown( `rate-limit check: ${e.message}`); }

// 6) pas de stack trace dans les erreurs 4xx/5xx
try {
  const r = await fetch(LIVE + '/api/groupes/inexistant-xyz', { signal: AbortSignal.timeout(15000) });
  const t = await r.text();
  if (r.status === 404 && !/at\s+\w+\s+\(/.test(t)) good('404 propre sans stack trace');
  else if (r.status !== 404) sev('low', `/api/groupes/inexistant → ${r.status}`);
  else sev('medium', 'réponse 404 contient une stack trace');
} catch (e) { unknown( `404 check: ${e.message}`); }

// 7) healthz
try {
  const r = await fetch(LIVE + '/healthz', { signal: AbortSignal.timeout(20000) });
  if (r.ok) good('live /healthz OK');
  else sev('high', `live /healthz → ${r.status}`);
} catch (e) { sev('high', `live /healthz injoignable: ${e.message}`); }

const report = [
  `# Audit cybersécurité — ${new Date().toISOString().slice(0, 10)}`,
  '',
  `## Findings (${findings.length})`,
  ...(findings.length ? findings.map((f) => `- **[${f.severity.toUpperCase()}]** ${f.msg}`) : ['- Aucun finding.']),
  '',
  `## Contrôles inconclusifs (${inconclusive.length})`,
  ...(inconclusive.length ? inconclusive.map((msg) => `- **[MEDIUM]** ${msg}`) : ['- Aucun.']),
  '',
  `## OK (${ok.length})`,
  ...ok.map((m) => `- ✅ ${m}`),
  '',
].join('\n');
console.log(report);
try { writeFileSync(join(root, 'audit-cyber-rapport.md'), report); } catch {}
const metrics = {
  findings: {
    total: findings.length,
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    medium: findings.filter((f) => f.severity === 'medium').length,
    low: findings.filter((f) => f.severity === 'low').length,
  },
  inconclusive,
  ok: ok.length,
};
writeFileSync('/tmp/phase-metrics.json', JSON.stringify(metrics, null, 2) + '\n');
const crit = metrics.findings.critical + metrics.findings.high;
process.exit(crit > 0 ? 1 : 0);
