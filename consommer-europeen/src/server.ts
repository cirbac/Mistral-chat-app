import express, { Request, Response } from 'express';
import compression from 'compression';
import { MoteurRecherche } from './recherche';
import path from 'node:path';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const rootDir = path.join(__dirname, '..');
const envPath = path.join(rootDir, '.env');
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const PORT = Number(process.env.PORT ?? 3000);

interface Produit {
  id: string;
  nom: string;
  assemblage: string | null;
  origine_pieces: string | null;
  certifications: string[];
  note: string;
  openfoodfacts?: string | null;
  image?: string | null;
}

interface Groupe {
  id: string;
  groupe: string;
  marques: string[];
  aliases?: string[];
  siege: string;
  openfoodfacts?: string | null;
  siege_pays: string;
  statut: string;
  commentaire: string;
  sources: number[];
  lieux_production: string[];
  certifications: string[];
  produits: Produit[];
  sous_categorie?: string;
  logo?: string;
  site?: string;
  histoire?: string;
}

interface Secteur {
  id: string;
  num: string;
  nom: string;
  keywords?: string[];
  aliases?: string[];
  note?: string;
  sous_categories?: string[];
  groupes: Groupe[];
}

interface GrilleMeta {
  meta: Record<string, unknown> & { stats?: Record<string, number> };
  methode: { criteres: string[]; texte: string };
  statuts: { id: string; label: string; couleur: string; description: string }[];
  preferences: { id: string; label: string; description: string }[];
}

const dataDir = path.join(rootDir, 'data');
const grille = JSON.parse(readFileSync(path.join(dataDir, 'grille.json'), 'utf8')) as GrilleMeta;
const secteurs: Secteur[] = readdirSync(dataDir)
  .filter((f) => f.startsWith('secteurs-') && f.endsWith('.json'))
  .sort()
  .flatMap((f) => JSON.parse(readFileSync(path.join(dataDir, f), 'utf8')) as Secteur[]);

for (const f of readdirSync(dataDir).filter((f) => /^extensions-.*\.json$/.test(f))) {
  const extensions = JSON.parse(readFileSync(path.join(dataDir, f), 'utf8')) as Record<string, { groupes: Groupe[] }>;
  for (const [num, ext] of Object.entries(extensions)) {
    const secteur = secteurs.find((s) => s.num === num);
    if (secteur) secteur.groupes.push(...ext.groupes);
  }
}

const pharesData: Record<string, Produit[]> = {};
for (const f of readdirSync(dataDir).filter((f) => /^produits-(phares|lot).*\.json$/.test(f))) {
  Object.assign(pharesData, JSON.parse(readFileSync(path.join(dataDir, f), 'utf8')) as Record<string, Produit[]>);
}
{
  const phares = pharesData;
  for (const [gid, produits] of Object.entries(phares)) {
    for (const s of secteurs) {
      const g = s.groupes.find((x) => x.id === gid);
      if (g) {
        const existing = new Set(g.produits.map((p) => p.id));
        g.produits.push(...produits.filter((p) => !existing.has(p.id)));
      }
    }
  }
}

const masseFiles = readdirSync(dataDir)
  .filter((f) => /^produits-masse-.*\.json$/.test(f))
  .sort();
for (const f of masseFiles) {
  const masse = JSON.parse(readFileSync(path.join(dataDir, f), 'utf8')) as Record<string, Produit[]>;
  for (const [gid, produits] of Object.entries(masse)) {
    for (const s of secteurs) {
      const g = s.groupes.find((x) => x.id === gid);
      if (g) {
        const existing = new Set(g.produits.map((p) => p.id));
        g.produits.push(...produits.filter((p) => !existing.has(p.id)));
      }
    }
  }
}

const imagesOffPath = path.join(dataDir, 'images-off.json');
const imagesOff: Record<string, string> = existsSync(imagesOffPath)
  ? (JSON.parse(readFileSync(imagesOffPath, 'utf8')) as Record<string, string>)
  : {};

const enrichPath = path.join(dataDir, 'marques-enrichies.json');
if (existsSync(enrichPath)) {
  const enrich = JSON.parse(readFileSync(enrichPath, 'utf8')) as Record<string, { domaine?: string; logo_domaine?: string; histoire?: string }>;
  for (const s of secteurs) {
    for (const g of s.groupes) {
      const e = enrich[g.id];
      if (e) {
        if (e.domaine) g.site = `https://www.${e.domaine}`;
        const logoDomaine = e.logo_domaine || e.domaine;
        if (logoDomaine) g.logo = `https://www.google.com/s2/favicons?domain=${logoDomaine}&sz=256`;
        if (e.histoire) g.histoire = e.histoire;
      }
    }
  }
}

function avatarDataUri(nom: string, couleur: string): string {
  const initial = (nom.trim()[0] ?? '?').toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="20" fill="#ffffff"/><text x="48" y="64" font-family="system-ui,sans-serif" font-size="48" font-weight="700" fill="${couleur}" text-anchor="middle">${initial}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

const PALETTE = ['#1e3a8a', '#274b8f', '#16336e', '#2c5aa8', '#1b2f5c', '#35609f', '#12264d', '#3a6ab5'];
const logosDir = path.join(rootDir, 'public', 'assets', 'logos');
if (!existsSync(logosDir)) mkdirSync(logosDir, { recursive: true });
for (const s of secteurs) {
  for (const g of s.groupes) {
    if (g.site && g.logo && g.logo.includes('google.com/s2/favicons')) {
      const m = g.logo.match(/domain=([^&]+)/);
      if (m) {
        const cacheKey = m[1].replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
        const suffixe = g.site === `https://www.${m[1]}` ? '' : `-${cacheKey}`;
        const filename = `${g.id}${suffixe}.png`;
        const file = path.join(logosDir, filename);
        if (!existsSync(file)) {
          fetch(`https://www.google.com/s2/favicons?domain=${m[1]}&sz=256`, { headers: { 'User-Agent': 'ConsommerEuropeen/1.0' } })
            .then(async (r) => {
              if (r.ok) {
                const buf = Buffer.from(await r.arrayBuffer());
                if (buf.length > 200) {
                  writeFileSync(file, buf);
                  g.logo = `assets/logos/${filename}`;
                }
              }
            })
            .catch(() => {});
        }
        g.logo = `assets/logos/${filename}`;
      }
    }
    if (g.logo && !/^(?:https?:|data:)/.test(g.logo)) {
      const localLogo = path.join(rootDir, 'public', g.logo.replace(/^\/+/, ''));
      if (!existsSync(localLogo)) g.logo = undefined;
    }
    if (!g.logo) {
      let h = 0;
      for (const c of g.groupe) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      g.logo = avatarDataUri(g.groupe, PALETTE[h % PALETTE.length]);
    }
  }
}

const motsClesPath = path.join(dataDir, 'mots-cles-marques.json');
const motsClesGlobal: Record<string, string[]> = existsSync(motsClesPath)
  ? (JSON.parse(readFileSync(motsClesPath, 'utf8')) as Record<string, string[]>)
  : {};
if (existsSync(motsClesPath)) {
  const motsCles = motsClesGlobal;
  for (const s of secteurs) {
    for (const g of s.groupes) {
      const kws = motsCles[g.id];
      if (kws && kws.length > 0) {
        const set = new Set([...(g.aliases ?? []), ...kws]);
        g.aliases = [...set];
      }
    }
  }
}

const ajoutsPath = path.join(dataDir, 'ajouts.json');
let ajouts: { num: string; groupe: Groupe }[] = [];
const ajoutsSources: Record<string, string> = {};
const ajoutsMotsCles: Record<string, string[]> = {};

function persistAjouts() {
  writeFileSync(ajoutsPath, JSON.stringify({ groupes: ajouts, sources: ajoutsSources, motsCles: ajoutsMotsCles }, null, 1) + '\n', 'utf8');
}

function loadAjoutsRaw(raw: unknown) {
  if (Array.isArray(raw)) {
    ajouts = raw as { num: string; groupe: Groupe }[];
    return;
  }
  if (raw && typeof raw === 'object') {
    const o = raw as { groupes?: unknown; sources?: unknown; motsCles?: unknown };
    ajouts = Array.isArray(o.groupes) ? (o.groupes as { num: string; groupe: Groupe }[]) : [];
    if (o.sources && typeof o.sources === 'object') Object.assign(ajoutsSources, o.sources as Record<string, string>);
    if (o.motsCles && typeof o.motsCles === 'object') Object.assign(ajoutsMotsCles, o.motsCles as Record<string, string[]>);
  }
}

function applyAjoutsMotsCles() {
  for (const s of secteurs) {
    for (const g of s.groupes) {
      const kws = ajoutsMotsCles[g.id];
      if (kws && kws.length > 0) g.aliases = [...new Set([...(g.aliases ?? []), ...kws])];
    }
  }
}

function attachAjouts() {
  for (const a of ajouts) {
    const secteur = secteurs.find((s) => s.num === a.num);
    if (secteur && !secteur.groupes.some((g) => g.id === a.groupe.id)) secteur.groupes.push(a.groupe);
  }
  applyAjoutsMotsCles();
}

async function githubSaveAjouts() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  if (!token || !repo) return;
  try {
    const p = 'consommer-europeen/data/ajouts.json';
    const h = { Authorization: `Bearer ${token}`, 'User-Agent': 'CirbaConsult/1.0', 'Content-Type': 'application/json' };
    const g = await fetch(`https://api.github.com/repos/${repo}/contents/${p}`, { headers: h });
    const sha = g.ok ? ((await g.json()) as { sha?: string }).sha : undefined;
    await fetch(`https://api.github.com/repos/${repo}/contents/${p}`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ message: 'chore: ajouts admin (marques/produits/sources)', content: Buffer.from(JSON.stringify({ groupes: ajouts, sources: ajoutsSources, motsCles: ajoutsMotsCles }, null, 1) + '\n').toString('base64'), ...(sha ? { sha } : {}) }),
    });
  } catch (e) {
    console.error('githubSaveAjouts:', e);
  }
}

async function githubCreateIssue(title: string, body: string) {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  if (!token || !repo) return;
  try {
    await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'CirbaConsult/1.0', 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: title.slice(0, 200), body: body.slice(0, 4000), labels: ['contestation'] }),
    });
  } catch {}
}

async function githubLoadAjouts() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  if (!token || !repo) return;
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/contents/consommer-europeen/data/ajouts.json`, { headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'CirbaConsult/1.0' } });
    if (!r.ok) return;
    const j = (await r.json()) as { content?: string };
    loadAjoutsRaw(JSON.parse(Buffer.from(j.content ?? '', 'base64').toString('utf8')));
    try {
      persistAjouts();
      void githubSaveAjouts();
    } catch {}
  } catch {}
}
if (existsSync(ajoutsPath)) {
  loadAjoutsRaw(JSON.parse(readFileSync(ajoutsPath, 'utf8')));
} else {
  githubLoadAjouts().then(() => {
    attachAjouts();
    buildIndex();
    searchCache.clear();
  });
}
attachAjouts();

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}
const sources: Record<string, string> = Object.assign(
  {},
  ...readdirSync(dataDir)
    .filter((f) => /^sources.*\.json$/.test(f))
    .sort()
    .map((f) => JSON.parse(readFileSync(path.join(dataDir, f), 'utf8'))),
);
Object.assign(sources, ajoutsSources);

const STATUT_ORDRE = ['rang1', 'rang2', 'vigilance', 'hors_zones'];
const statutsById = new Map(grille.statuts.map((s) => [s.id, s]));

function recommande(statut: string, siegePays: string, pref: string): boolean {
  if (statut === 'propose') return pref === 'all'; // proposition : visible uniquement en « Tout afficher »
  if (pref === 'fr') return (statut === 'rang1' || statut === 'vigilance') && siegePays === 'FR';
  if (pref === 'ue') return statut === 'rang1' || statut === 'vigilance';
  if (pref === 'hautes_democraties') return ['rang1', 'rang2', 'vigilance'].includes(statut);
  return true;
}

function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2019'&]/g, '');
}

function withStatut(g: Groupe, pref: string, secteur?: Secteur) {
  const st = statutsById.get(g.statut);
  const commentaire = (g.commentaire ?? '').replace(/\[\d+(?:\s*,\s*\d+)*\]/g, '').trim();
  return {
    ...g,
    statutLabel: st?.label ?? g.statut,
    statutCouleur: st?.couleur ?? '#6e7781',
    recommande: recommande(g.statut, g.siege_pays, pref),
    aCompleter: !(g.sources && g.sources.length) || !commentaire || !g.site,
    secteurId: secteur?.id,
    secteurNom: secteur?.nom,
  };
}

function lightGroupe<T extends { produits?: Produit[] }>(g: T) {
  const { produits, ...rest } = g;
  return { ...rest, nbProduits: produits ? produits.length : 0 };
}

function sortGroupes<T extends { statut: string; groupe: string; recommande: boolean }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    if (a.recommande !== b.recommande) return a.recommande ? -1 : 1;
    return (STATUT_ORDRE.indexOf(a.statut) - STATUT_ORDRE.indexOf(b.statut)) || a.groupe.localeCompare(b.groupe);
  });
}

const app = express();
app.use(express.json({ limit: '64kb' }));
app.set('trust proxy', 1);
app.use(compression());
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'");
  next();
});

const rlHits = new Map<string, number[]>();
setInterval(() => {
  const now = Date.now();
  for (const [k, arr] of rlHits) {
    const a = arr.filter((t) => now - t < 60000);
    if (a.length) rlHits.set(k, a);
    else rlHits.delete(k);
  }
}, 120000).unref();
app.use('/api/', (req, res, next) => {
  const now = Date.now();
  const key = req.ip ?? 'x';
  const arr = (rlHits.get(key) ?? []).filter((t) => now - t < 60000);
  if (arr.length > Number(process.env.RL_LIMIT ?? 120)) {
    res.status(429).json({ error: 'Trop de requêtes, réessayez dans une minute.' });
    return;
  }
  arr.push(now);
  rlHits.set(key, arr);
  res.setHeader('RateLimit-Limit', String(Number(process.env.RL_LIMIT ?? 120)));
  res.setHeader('RateLimit-Remaining', String(Math.max(0, Number(process.env.RL_LIMIT ?? 120) - arr.length)));
  next();
});

app.get('/healthz', (_req, res) => res.json({ ok: true, groupes: secteurs.reduce((a, x) => a + x.groupes.length, 0) }));

app.use(
  express.static(path.join(rootDir, 'public'), {
    index: false,
    etag: true,
    maxAge: 0,
    setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache'),
  }),
);

app.get('/', (_req, res) => {
  res.sendFile(path.join(rootDir, 'public', 'index.html'));
});

app.get('/methode', (_req, res) => {
  res.sendFile(path.join(rootDir, 'public', 'methode.html'));
});

app.get('/mentions-legales', (_req, res) => {
  res.sendFile(path.join(rootDir, 'public', 'mentions-legales.html'));
});

app.get('/marque/:id', (req, res) => {
  const id = String(req.params.id ?? '');
  const g = secteurs.flatMap((s2) => s2.groupes).find((x) => x.id === id);
  const html = readFileSync(path.join(rootDir, 'public', 'index.html'), 'utf8');
  if (!g) {
    res.status(404).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
    return;
  }
  const st = (grille.statuts as { id: string; label: string }[]).find((x) => x.id === g.statut);
  const label = st?.label ?? g.statut;
  const desc = (g.commentaire || '').replace(/\[\d+(?:\s*,\s*\d+)*\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 180) || (g.groupe + ' — contrôle ' + g.siege + ', statut « ' + label + ' ». Voir la fiche détaillée.');
  const host = req.get('host') || 'consommer-europeen.onrender.com';
  const proto = req.protocol || 'https';
  const logoRel = existsSync(path.join(rootDir, 'public', 'assets', 'logos', g.id + '.png')) ? '/assets/logos/' + g.id + '.png' : (g.logo || '');
  const ogImage = logoRel.startsWith('http') ? logoRel : proto + '://' + host + logoRel;
  const url = proto + '://' + host + '/marque/' + encodeURIComponent(g.id);
  const esc = (x: string) => x.replace(/"/g, '&quot;');
  let out = html
    .replace(/<meta property="og:title" content="[^"]*" \/>/, '<meta property="og:title" content="' + esc(g.groupe + ' — ' + label + ' | Consommer européen') + '" />')
    .replace(/<meta property="og:description" content="[^"]*" \/>/, '<meta property="og:description" content="' + esc(desc) + '" />')
    .replace(/<meta property="og:image" content="[^"]*" \/>/, '<meta property="og:image" content="' + ogImage + '" />');
  const extra = [
    '<meta property="og:type" content="article" />',
    '<meta property="og:url" content="' + url + '" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    '<meta name="twitter:title" content="' + esc(g.groupe + ' — ' + label) + '" />',
    '<meta name="twitter:description" content="' + esc(desc) + '" />',
    ogImage ? '<meta name="twitter:image" content="' + ogImage + '" />' : '',
    '<link rel="canonical" href="' + url + '" />',
  ].filter(Boolean).join('\n    ');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(out.replace('</head>', '    ' + extra + '\n    <script>window.__MARQUE_ID=' + JSON.stringify(g.id) + ';</script>\n  </head>'));
});

const contestationsPath = path.join(dataDir, 'contestations.json');
const histoPath = path.join(dataDir, 'historique-statuts.json');
function histoLoad(): Record<string, unknown>[] { try { return JSON.parse(readFileSync(histoPath, 'utf8')); } catch { return []; } }
function histoRecord(gid: string, avant: string, apres: string, note: string) {
  const l = histoLoad();
  l.push({ gid, avant, apres, date: new Date().toISOString().slice(0, 10), note });
  try { writeFileSync(histoPath, JSON.stringify(l, null, 1) + '\n'); } catch {}
}
app.post('/api/contestations', (req, res) => {
  const gid = typeof req.body?.gid === 'string' ? req.body.gid.slice(0, 80) : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 120) : '';
  const page = typeof req.body?.page === 'string' ? req.body.page.slice(0, 200) : '';
  if (message.length < 10) {
    res.status(400).json({ error: 'Décrivez le problème (10 caractères minimum).' });
    return;
  }
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    res.status(400).json({ error: 'Adresse e-mail invalide.' });
    return;
  }
  let list: Record<string, unknown>[] = [];
  try { list = JSON.parse(readFileSync(contestationsPath, 'utf8')); } catch {}
  const entry = { date: new Date().toISOString(), gid, page, email, message };
  list.push(entry);
  try { writeFileSync(contestationsPath, JSON.stringify(list, null, 1) + '\n'); } catch {}
  void githubCreateIssue('🚩 Contestation' + (gid ? ' — ' + gid : ''), '**Fiche** : ' + (gid || '-') + '\n**Page** : ' + (page || '-') + '\n**Contact** : ' + (email || '-') + '\n\n' + message);
  res.json({ ok: true });
});

app.get('/api/export', (req, res) => {
  const pref = getPref(req);
  const lignes = secteurs.flatMap((s2) => s2.groupes.map((g) => {
    const it = withStatut(g, pref, s2);
    return {
      id: it.id,
      groupe: it.groupe,
      secteur: s2.nom,
      statut: it.statut,
      statutLabel: it.statutLabel,
      controle: it.siege,
      siege_pays: it.siege_pays,
      sous_categorie: it.sous_categorie ?? '',
      marques: (it.marques ?? []).join(' | '),
      lieux_production: (it.lieux_production ?? []).join(' | '),
      certifications: (it.certifications ?? []).join(' | '),
      sources: (it.sources ?? []).join(','),
      site: it.site ?? '',
      commentaire: (it.commentaire ?? '').replace(/\[\d+(?:\s*,\s*\d+)*\]/g, '').trim(),
      produits: (it.produits ?? []).map((p2) => p2.nom).join(' | '),
    };
  }));
  res.json({ version: grille.meta?.version ?? '', dateDonnees: grille.meta?.date ?? '', licence: 'CC BY-SA 4.0', source: 'https://github.com/cirbac/Mistral-chat-app/tree/main/consommer-europeen', total: lignes.length, groupes: lignes });
});

app.get('/export.csv', (req, res) => {
  const pref = getPref(req);
  const cols = ['id', 'groupe', 'secteur', 'statut', 'statutLabel', 'controle', 'siege_pays', 'sous_categorie', 'marques', 'lieux_production', 'certifications', 'sources', 'site', 'commentaire', 'produits'];
  const esc = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const lignes = secteurs.flatMap((s2) => s2.groupes.map((g) => {
    const it = withStatut(g, pref, s2);
    return { id: it.id, groupe: it.groupe, secteur: s2.nom, statut: it.statut, statutLabel: it.statutLabel, controle: it.siege, siege_pays: it.siege_pays, sous_categorie: it.sous_categorie ?? '', marques: (it.marques ?? []).join(' | '), lieux_production: (it.lieux_production ?? []).join(' | '), certifications: (it.certifications ?? []).join(' | '), sources: (it.sources ?? []).join(','), site: it.site ?? '', commentaire: (it.commentaire ?? '').replace(/\[\d+(?:\s*,\s*\d+)*\]/g, '').trim(), produits: (it.produits ?? []).map((p2) => p2.nom).join(' | ') };
  }));
  const csv = [cols.join(';')].concat(lignes.map((l) => cols.map((c: string) => esc((l as Record<string, unknown>)[c])).join(';'))).join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="consommer-europeen-export.csv"');
  res.send(csv);
});

app.get('/api/off/barcode/:code', async (req, res) => {
  const code = String(req.params.code ?? '').replace(/\D/g, '').slice(0, 14);
  if (code.length < 8) { res.status(400).json({ error: 'Code-barres invalide (8 chiffres min.).' }); return; }
  try {
    const fields = 'code,product_name,brands,quantity,nutriscore_grade,ecoscore_grade,nova_group,image_front_url,url';
    const r = await fetch('https://world.openfoodfacts.org/api/v0/product/' + code + '.json?fields=' + fields, { headers: { 'User-Agent': 'CirbaConsult/1.0 (contact admin@sirbaconsul.com)' } });
    if (r.status !== 200) { res.json({ disponible: false }); return; }
    const j = (await r.json()) as { status?: number; product?: Record<string, unknown> };
    if (j.status !== 1 || !j.product) { res.json({ disponible: false }); return; }
    const p2 = j.product;
    const marque = String(p2.brands ?? '').split(',')[0].trim();
    let groupeId: string | null = null;
    if (marque) {
      const r2 = moteur.rechercher(marque, () => true);
      if (r2.recommandes.length > 0) groupeId = r2.recommandes[0].g.id;
    }
    res.json({
      disponible: true,
      code,
      nom: String(p2.product_name ?? ''),
      marque,
      quantite: String(p2.quantity ?? ''),
      nutriscore: p2.nutriscore_grade ?? null,
      ecoscore: p2.ecoscore_grade ?? null,
      nova: p2.nova_group ?? null,
      image: p2.image_front_url ?? null,
      url: p2.url ?? null,
      groupeId,
    });
  } catch {
    res.status(502).json({ error: 'Open Food Facts indisponible.' });
  }
});

const statsPath = path.join(dataDir, 'stats.json');
let stats: Record<string, Record<string, number>> = {};
try { stats = JSON.parse(readFileSync(statsPath, 'utf8')); } catch {}
function bumpStats(type: string) {
  const j = new Date().toISOString().slice(0, 10);
  stats[j] = stats[j] || {};
  stats[j][type] = (stats[j][type] || 0) + 1;
  try { writeFileSync(statsPath, JSON.stringify(stats, null, 1) + '\n'); } catch {}
}
app.post('/api/stats', (req, res) => {
  const t = String(req.body?.type ?? '');
  if (['vue', 'recherche', 'verif', 'contestation', 'scan'].includes(t)) bumpStats(t);
  res.json({ ok: true });
});
app.get('/api/admin/stats', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const totaux: Record<string, number> = {};
  for (const j of Object.values(stats)) for (const [k, v] of Object.entries(j)) totaux[k] = (totaux[k] || 0) + v;
  res.json({ jours: stats, totaux, groupes: secteurs.reduce((a, x) => a + x.groupes.length, 0), sources: Object.keys(sources).length });
});

app.get('/api/meta', (_req, res) => {
  res.json({
    meta: grille.meta,
    methode: grille.methode,
    statuts: grille.statuts,
    preferences: grille.preferences,
    secteurs: [...secteurs]
      .sort((a, b) => {
        const ordre = (grille.meta as Record<string, unknown>).ordreCategories as string[] | undefined;
        const oa = (ordre ?? []).indexOf(a.num);
        const ob = (ordre ?? []).indexOf(b.num);
        return (oa === -1 ? 999 : oa) - (ob === -1 ? 999 : ob) || a.num.localeCompare(b.num);
      })
      .map((s) => ({
        id: s.id,
        num: s.num,
        nom: s.nom,
        keywords: s.keywords ?? [],
        sous_categories: s.sous_categories ?? [],
        nbGroupes: s.groupes.length,
      })),
    propositionsActives: process.env.PROPOSITIONS_ACTIVE === '1',
    nbGroupes: secteurs.reduce((a, s) => a + s.groupes.length, 0),
    nbProduits: secteurs.reduce((a, s) => a + s.groupes.reduce((b, g) => b + g.produits.length, 0), 0),
    nbSources: Object.keys(sources).length,
  });
});

function getPref(req: Request): string {
  const pref = String(req.query.pref ?? 'ue');
  return grille.preferences.some((p) => p.id === pref) ? pref : 'ue';
}

app.get('/api/accueil', (req, res) => {
  const pref = getPref(req);
  const wrap = (p: Produit, g: Groupe, s: Secteur) => {
    const m = (p.openfoodfacts ?? '').match(/produit\/(\d+)/);
    const image = m ? imagesOff[m[1]] ?? null : null;
    return {
      produit: { ...p, image },
      groupe: withStatut(g, pref, s),
      secteur: { id: s.id, num: s.num, nom: s.nom },
    };
  };
  const phares: ReturnType<typeof wrap>[] = [];
  const seen = new Set<string>();
  for (const [gid, ps] of Object.entries(pharesData)) {
    for (const s of secteurs) {
      const g = s.groupes.find((x) => x.id === gid);
      if (!g) continue;
      if (!withStatut(g, pref, s).recommande) continue;
      for (const p of g.produits) {
        if (!ps.some((y) => y.id === p.id) || seen.has(p.id)) continue;
        seen.add(p.id);
        phares.push(wrap(p, g, s));
      }
    }
  }
  const nouveaux: ReturnType<typeof wrap>[] = [];
  const recents: [string, Produit][] = [];
  for (const f of [...masseFiles].reverse()) {
    const m = JSON.parse(readFileSync(path.join(dataDir, f), 'utf8')) as Record<string, Produit[]>;
    for (const [gid, ps] of Object.entries(m)) for (const p of ps) recents.push([gid, p]);
  }
  for (const [gid, p] of recents.slice(0, 24)) {
    for (const s of secteurs) {
      const g = s.groupes.find((x) => x.id === gid);
      if (!g) continue;
      if (!withStatut(g, pref, s).recommande) break;
      nouveaux.push(wrap(p, g, s));
      break;
    }
  }
  phares.sort((a, b) => (b.produit.image ? 1 : 0) - (a.produit.image ? 1 : 0));
  res.json({ phares: phares.slice(0, 24), nouveaux });
});

const SYNONYMES: Record<string, string[]> = {
  the: ['thé', 'tea'], 'thé': ['the', 'tea'], tea: ['thé', 'the'],
  cafe: ['café', 'coffee'], 'café': ['cafe', 'coffee'], coffee: ['café', 'cafe'],
  voiture: ['automobile', 'vehicule'], auto: ['voiture', 'automobile'], automobile: ['voiture', 'vehicule'], car: ['voiture', 'automobile'], vehicule: ['voiture', 'automobile'],
  pneu: ['pneumatique', 'tire', 'tyre'], pneumatique: ['pneu', 'tire', 'tyre'], tire: ['pneu', 'pneumatique'],
  shampoing: ['shampoo'], shampoo: ['shampoing'],
  dentifrice: ['toothpaste'], toothpaste: ['dentifrice'],
  yaourt: ['yogurt', 'yoghurt'], yogurt: ['yaourt'], yoghurt: ['yaourt'],
  lait: ['milk'], milk: ['lait'],
  eau: ['water'], water: ['eau'],
  jus: ['juice'], juice: ['jus'],
  pain: ['bread'], bread: ['pain'],
  beurre: ['butter'], butter: ['beurre'],
  fromage: ['cheese'], cheese: ['fromage'],
  chocolat: ['chocolate'], chocolate: ['chocolat'],
  lessive: ['detergent', 'laundry'], detergent: ['lessive'],
  biere: ['bière', 'beer'], 'bière': ['biere', 'beer'], beer: ['bière', 'biere'],
  vin: ['wine'], wine: ['vin'],
  moto: ['scooter', 'deux-roues'], scooter: ['moto', 'deux-roues'],
  telephonie: ['telephone', 'smartphone', 'mobile'], telephone: ['telephonie', 'smartphone'], smartphone: ['telephone', 'mobile'],
  ordinateur: ['computer', 'pc'], computer: ['ordinateur', 'pc'], pc: ['ordinateur'],
  botte: ['bottes', 'bottine', 'bottines', 'boots'], bottes: ['botte', 'bottines', 'boots'], boots: ['bottes', 'botte'], bottine: ['bottes', 'botte'], bottines: ['bottes', 'botte'],
  basket: ['baskets', 'sneakers'], baskets: ['basket', 'sneakers'], sneakers: ['baskets'],
  'écharpe': ['echarpe', 'foulard'], echarpe: ['écharpe', 'foulard'], foulard: ['écharpe', 'echarpe'],
};

app.get('/api/catalogue', (req, res) => {
  const pref = getPref(req);
  const secteurId = String(req.query.secteur ?? '');
  const statut = String(req.query.statut ?? '');
  const page = Math.max(0, Number(req.query.page ?? 0));
  const PAGE = 48;
  let list = secteurs.flatMap((s) => s.groupes.map((g) => ({ g, s })));
  if (secteurId) list = list.filter((x) => x.s.id === secteurId);
  let items = list.map((x) => ({
    ...lightGroupe(withStatut(x.g, pref, x.s)),
    secteur: { id: x.s.id, num: x.s.num, nom: x.s.nom },
  }));
  if (statut) items = items.filter((x) => x.statut === statut);
  else items = items.filter((x) => x.recommande);
  items = sortGroupes(items);
  res.json({
    total: items.length,
    page,
    pageSize: PAGE,
    groupes: items.slice(page * PAGE, (page + 1) * PAGE),
  });
});

for (const s of secteurs) {
  const known = new Set(s.sous_categories ?? []);
  for (const g of s.groupes) {
    if (g.sous_categorie && !known.has(g.sous_categorie)) g.sous_categorie = '';
    const seenP = new Set<string>();
    g.produits = g.produits.filter((pr) => {
      if (!pr.id || seenP.has(pr.id) || (pr.nom ?? '').trim().length < 3) return false;
      seenP.add(pr.id);
      return true;
    });
  }
}
{
  const byName = new Map<string, Groupe>();
  for (const s of secteurs) for (const g of s.groupes) byName.set(norm(g.groupe), g);
  const PRUDENCE: Record<string, number> = { hors_zones: 1, vigilance: 2, rang2: 3, rang1: 4, propose: 5 };
  for (const s of secteurs) {
    for (const g of s.groupes) {
      const m = /\(([^)]+)\)\s*$/.exec(g.groupe);
      if (!m) continue;
      const parent = byName.get(norm(m[1].replace(/\s*(groupe|group|sa|ag|holdings?)\s*$/i, '').trim()));
      if (parent && parent.id !== g.id && parent.statut !== 'propose' && g.statut !== 'propose') {
        if (PRUDENCE[parent.statut] < PRUDENCE[g.statut]) {
          g.statut = parent.statut;
          if (parent.siege_pays && parent.siege_pays !== '??') g.siege_pays = parent.siege_pays;
        }
      }
    }
  }
}
dedupGroupes();

const moteur = new MoteurRecherche<Groupe, Secteur>(SYNONYMES);
function buildIndex() {
  moteur.indexer(secteurs);
}
const searchCache = new Map<string, unknown>();

function dedupGroupes() {
  for (const s of secteurs) {
    const seen = new Map<string, Groupe>();
    const out: Groupe[] = [];
    for (const g of s.groupes) {
      const key = norm(g.groupe);
      if (g.statut === 'propose') { out.push(g); continue; }
      const ex = seen.get(key);
      if (ex) {
        ex.marques = [...new Set([...ex.marques, ...g.marques])];
        ex.aliases = [...new Set([...(ex.aliases ?? []), ...(g.aliases ?? [])])];
        ex.produits = [...ex.produits, ...g.produits.filter((pr) => !ex.produits.some((q) => q.id === pr.id))];
        ex.sources = [...new Set([...ex.sources, ...g.sources])];
        ex.lieux_production = [...new Set([...ex.lieux_production, ...g.lieux_production])];
        ex.certifications = [...new Set([...ex.certifications, ...g.certifications])];
        if (!ex.commentaire && g.commentaire) ex.commentaire = g.commentaire;
        if (!ex.site && g.site) { ex.site = g.site; ex.logo = g.logo; }
        if (!ex.histoire && g.histoire) ex.histoire = g.histoire;
        const PRUDENCE: Record<string, number> = { hors_zones: 1, vigilance: 2, rang2: 3, rang1: 4, propose: 5 };
        if (g.statut !== 'propose' && ex.statut !== 'propose' && PRUDENCE[g.statut] < PRUDENCE[ex.statut]) ex.statut = g.statut;
      } else {
        seen.set(key, g);
        out.push(g);
      }
    }
    s.groupes = out;
  }
}
buildIndex();

const vocabMotsCles = new Set<string>();
for (const s of secteurs) {
  vocabMotsCles.add(norm(s.nom));
  for (const k of [...(s.keywords ?? []), ...(s.aliases ?? [])]) vocabMotsCles.add(norm(k));
  for (const g of s.groupes) {
    vocabMotsCles.add(norm(g.groupe));
    for (const m of g.marques) vocabMotsCles.add(norm(m));
    for (const a of g.aliases ?? []) vocabMotsCles.add(norm(a));
  }
}
for (const k of Object.keys(SYNONYMES)) vocabMotsCles.add(norm(k));
for (const v of Object.values(SYNONYMES)) for (const x of v) vocabMotsCles.add(norm(x));
for (const kws of Object.values(motsClesGlobal)) for (const k of kws) vocabMotsCles.add(norm(k));
vocabMotsCles.delete('');

function lev(a: string, b: string): number {
  const m = a.length, n = b.length;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}

function motsProches(qRaw: string, max = 5): string[] {
  const q = qRaw.slice(0, 30);
  const exact = [...vocabMotsCles]
    .filter((m) => m.includes(q))
    .sort((a, b) => (a.startsWith(q) ? 0 : 1) - (b.startsWith(q) ? 0 : 1) || a.length - b.length || a.localeCompare(b))
    .slice(0, max);
  if (exact.length > 0) return exact;
  if (q.length < 3 || q.length > 30) return [];
  const maxD = Math.max(2, Math.floor(q.length / 2));
  return [...vocabMotsCles]
    .filter((m) => Math.abs(m.length - q.length) <= 2)
    .map((m) => ({ m, d: lev(q, m) }))
    .filter((x) => x.d <= maxD)
    .sort((a, b) => a.d - b.d || a.m.length - b.m.length)
    .slice(0, max)
    .map((x) => x.m);
}

app.get('/api/mots-cles', (req, res) => {
  if (String(req.query.all ?? '') === '1') {
    res.json({ mots: [...vocabMotsCles].sort((a, b) => a.localeCompare(b)).slice(0, 4000) });
    return;
  }
  const q = norm(String(req.query.q ?? '').trim());
  if (q.length < 2) {
    res.json({ mots: [] });
    return;
  }
  res.json({ mots: motsProches(q, 10) });
});

app.get('/api/search', (req, res) => {
  const brutQ = String(req.query.q ?? '').trim().slice(0, 80);
  const pref = getPref(req);
  const qNorm = norm(brutQ);
  if (qNorm.length < 2) {
    res.json({ q: qNorm, corrige: null, pref, secteurs: [], groupes: [], masquees: 0, horsPref: [], mots: motsProches(qNorm, 5) });
    return;
  }
  // La clé garde les accents : « thé » et « the » ne sont pas la même recherche.
  const cacheKey = `${pref}|${brutQ.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }
  const r = moteur.rechercher(brutQ, (g) => recommande(g.statut, g.siege_pays, pref));
  const carte = (x: { g: Groupe; s: Secteur; score: number }) => lightGroupe({ ...withStatut(x.g, pref, x.s), score: x.score });
  const out = {
    q: r.q || qNorm,
    corrige: r.corrige,
    pref,
    secteurs: r.secteurs.map((s) => ({ id: s.id, num: s.num, nom: s.nom, nbGroupes: s.groupes.length })),
    groupes: r.recommandes.map(carte),
    masquees: r.masques.length,
    horsPref: r.masques.slice(0, 8).map(carte),
    mots: motsProches(norm(r.corrige ?? brutQ), 5),
  };
  if (searchCache.size > 100) searchCache.clear();
  searchCache.set(cacheKey, out);
  res.json(out);
});

app.post('/api/verifier', (req, res) => {
  const texte: string = typeof req.body?.texte === 'string' ? req.body.texte : '';
  const lignes: string[] = texte
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2 && l.length <= 120)
    .slice(0, 200);
  if (!lignes.length) {
    res.status(400).json({ error: 'Aucune ligne exploitable (2 à 120 caractères par ligne, 200 lignes max).' });
    return;
  }
  const pref = getPref(req);
  const carte = (x: { g: Groupe; s: Secteur; score: number }) => lightGroupe({ ...withStatut(x.g, pref, x.s), score: x.score });
  const lignesOut = lignes.map((l: string) => {
    const r = moteur.rechercher(l, (g) => recommande(g.statut, g.siege_pays, pref));
    return {
      texte: l,
      corrige: r.corrige,
      trouve: r.recommandes.length > 0 || r.masques.length > 0,
      horsPrefUniquement: r.recommandes.length === 0 && r.masques.length > 0,
      top: (r.recommandes.length ? r.recommandes : r.masques).slice(0, 3).map(carte),
      alternatives: (r.recommandes.length ? r.masques : r.recommandes).slice(0, 3).map(carte),
    };
  });
  res.json({ pref, total: lignes.length, trouves: lignesOut.filter((x: { trouve: boolean }) => x.trouve).length, lignes: lignesOut });
});

app.get('/api/secteurs/:id', (req, res) => {
  const pref = getPref(req);
  const s = secteurs.find((x) => x.id === req.params.id);
  if (!s) {
    res.status(404).json({ error: 'Secteur introuvable.' });
    return;
  }
  const groupes = sortGroupes(s.groupes.map((g) => lightGroupe(withStatut(g, pref, s))));
  const visibles = groupes.filter((g) => g.recommande);
  res.json({
    id: s.id,
    num: s.num,
    nom: s.nom,
    note: s.note ?? '',
    sous_categories: s.sous_categories ?? [],
    keywords: s.keywords ?? [],
    pref,
    groupes,
    masquees: pref === 'all' ? 0 : groupes.length - visibles.length,
  });
});

app.get('/api/groupes/:id', (req, res) => {
  const pref = getPref(req);
  for (const s of secteurs) {
    const g = s.groupes.find((x) => x.id === req.params.id);
    if (!g) continue;
    const item = withStatut(g, pref, s);
    const produitsOff = g.produits.filter((p) => p.openfoodfacts);
    res.json({
      ...lightGroupe(item),
      produitsOff: produitsOff.slice(0, 6).map((p) => ({ id: p.id, nom: p.nom })),
      nbProduitsOff: produitsOff.length,
      secteur: { id: s.id, num: s.num, nom: s.nom },
      sourcesResolues: g.sources.map((n) => ({ num: n, texte: sources[String(n)] ?? null })),
      historique: histoLoad().filter((h) => h.gid === g.id),
    });
    return;
  }
  res.status(404).json({ error: 'Groupe introuvable.' });
});

function requireAdmin(req: Request, res: Response): boolean {
  const token = process.env.ADMIN_TOKEN;
  if (!token) {
    res.status(403).json({ error: 'Écriture désactivée (ADMIN_TOKEN non défini).' });
    return false;
  }
  if (req.headers['x-admin-token'] !== token) {
    res.status(403).json({ error: 'Non autorisé.' });
    return false;
  }
  return true;
}

app.post('/api/produits', (req, res) => {
  if (process.env.PROPOSITIONS_ACTIVE !== '1') {
    res.status(404).json({ error: 'La fonction « proposer un ajout » est désactivée pour le moment.' });
    return;
  }
  if (!requireAdmin(req, res)) return;
  const { q, num, marque, note } = req.body ?? {};
  if (typeof q !== 'string' || q.trim().length < 2 || q.trim().length > 80) {
    res.status(400).json({ error: 'Champ "q" requis (2 à 80 caractères).' });
    return;
  }
  const secteur = secteurs.find((s) => s.num === String(num)) ?? secteurs[0];
  const nom = q.trim();
  const gid = secteur.id + '-propose-' + slugify(nom);
  const groupe: Groupe = {
    id: gid,
    groupe: marque && typeof marque === 'string' && marque.trim() ? marque.trim() : nom,
    marques: [nom],
    siege: 'À vérifier',
    siege_pays: '??',
    statut: 'propose',
    commentaire: `Ajout proposé par un utilisateur le ${new Date().toISOString().slice(0, 10)} : « ${nom} »${note && typeof note === 'string' ? ' — ' + note.slice(0, 200) : ''}. En attente de vérification (statut, détention, production, source).`,
    sources: [],
    lieux_production: [],
    certifications: [],
    produits: [
      {
        id: gid + '-' + slugify(nom),
        nom,
        assemblage: null,
        origine_pieces: null,
        certifications: [],
        note: 'Produit proposé par un utilisateur — origine à vérifier.',
      },
    ],
  };
  ajouts.push({ num: secteur.num, groupe });
  secteur.groupes.push(groupe);
  try {
    persistAjouts();
    void githubSaveAjouts();
  } catch (err) {
    console.error(err);
  }
  searchCache.clear();
    res.status(201).json({ ok: true, groupe: withStatut(groupe, getPref(req), secteur) });
});

function nextSourceId(): number {
  let max = 0;
  for (const k of Object.keys(sources)) {
    const n = parseInt(k, 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max + 1;
}

function applyAjoutGroupe(payload: Record<string, unknown>): { ok: boolean; id?: string; sourceId?: number; error?: string } {
  const num = String(payload.num ?? '');
  const secteur = secteurs.find((s) => s.num === num);
  if (!secteur) return { ok: false, error: `Secteur inconnu : ${num || '(vide)'}` };
  const g = (payload.groupe ?? {}) as Record<string, unknown>;
  const nom = typeof g.groupe === 'string' ? g.groupe.trim() : '';
  if (nom.length < 2 || nom.length > 60) return { ok: false, error: 'groupe.groupe requis (2 à 60 caractères).' };
  const statut = typeof g.statut === 'string' ? g.statut : 'propose';
  if (!statutsById.has(statut)) return { ok: false, error: `Statut invalide : ${statut}` };
  const sousCat = typeof g.sous_categorie === 'string' ? g.sous_categorie.trim() : '';
  if (sousCat && !(secteur.sous_categories ?? []).includes(sousCat)) return { ok: false, error: `sous_categorie inconnue pour ce secteur : ${sousCat}` };
  const id = typeof g.id === 'string' && g.id.trim() ? g.id.trim() : secteur.id + '-' + slugify(nom);
  const existe = secteurs.some((s) => s.groupes.some((x) => x.id === id)) || ajouts.some((a) => a.groupe.id === id);
  if (existe) return { ok: false, error: `id déjà utilisé : ${id}` };
  const pays = typeof g.siege_pays === 'string' ? g.siege_pays.trim().toUpperCase().slice(0, 2) : '??';
  const marques = Array.isArray(g.marques) ? g.marques.map((m) => String(m).trim()).filter(Boolean).slice(0, 12) : [];
  if (!marques.length) marques.push(nom);
  const srcIds: number[] = Array.isArray(g.sources) ? g.sources.map((n) => parseInt(String(n), 10)).filter((n) => Number.isFinite(n) && sources[String(n)]) : [];
  let sourceId: number | undefined;
  const sourceTexte = typeof payload.sourceTexte === 'string' ? payload.sourceTexte.trim().slice(0, 500) : '';
  if (sourceTexte) {
    sourceId = nextSourceId();
    ajoutsSources[String(sourceId)] = sourceTexte;
    sources[String(sourceId)] = sourceTexte;
    srcIds.push(sourceId);
  }
  const groupe: Groupe = {
    id,
    groupe: nom,
    marques,
    siege: typeof g.siege === 'string' && g.siege.trim() ? g.siege.trim().slice(0, 80) : 'À vérifier',
    siege_pays: pays,
    statut,
    sous_categorie: sousCat || undefined,
    commentaire: typeof g.commentaire === 'string' ? g.commentaire.slice(0, 500) : '',
    sources: srcIds,
    lieux_production: Array.isArray(g.lieux_production) ? g.lieux_production.map((x) => String(x).slice(0, 60)).filter(Boolean).slice(0, 12) : [],
    certifications: Array.isArray(g.certifications) ? g.certifications.map((x) => String(x).slice(0, 40)).filter(Boolean).slice(0, 8) : [],
    produits: [],
  };
  const produits = Array.isArray(payload.produits) ? payload.produits : [];
  for (const p of produits.slice(0, 50)) {
    const pr = p as Record<string, unknown>;
    const pn = typeof pr.nom === 'string' ? pr.nom.trim() : '';
    if (pn.length < 2 || pn.length > 120) continue;
    groupe.produits.push({
      id: id + '-' + slugify(pn).slice(0, 60),
      nom: pn,
      assemblage: typeof pr.assemblage === 'string' && pr.assemblage.trim() ? pr.assemblage.trim().slice(0, 80) : null,
      origine_pieces: typeof pr.origine_pieces === 'string' && pr.origine_pieces.trim() ? pr.origine_pieces.trim().slice(0, 80) : null,
      certifications: Array.isArray(pr.certifications) ? pr.certifications.map((c) => String(c).slice(0, 40)).filter(Boolean).slice(0, 6) : [],
      note: typeof pr.note === 'string' ? pr.note.slice(0, 300) : '',
    });
  }
  const kws = Array.isArray(payload.motsCles) ? payload.motsCles.map((k) => String(k).trim().toLowerCase()).filter((k) => k.length >= 2 && k.length <= 40).slice(0, 20) : [];
  if (kws.length) {
    ajoutsMotsCles[id] = [...new Set([...(ajoutsMotsCles[id] ?? []), ...kws])];
    groupe.aliases = [...new Set([...(groupe.aliases ?? []), ...kws])];
  }
  ajouts.push({ num, groupe });
  secteur.groupes.push(groupe);
  return { ok: true, id, sourceId };
}

function persistAndReindex() {
  try {
    persistAjouts();
    void githubSaveAjouts();
  } catch (e) {
    console.error(e);
  }
  buildIndex();
  searchCache.clear();
}

app.post('/api/admin/groupe', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const r = applyAjoutGroupe(req.body ?? {});
  if (!r.ok) {
    res.status(400).json({ error: r.error });
    return;
  }
  persistAndReindex();
  const secteur = secteurs.find((s) => s.groupes.some((g) => g.id === r.id))!;
  const g = secteur.groupes.find((x) => x.id === r.id)!;
  res.status(201).json({ ok: true, sourceId: r.sourceId, groupe: withStatut(g, 'all', secteur) });
});

app.post('/api/admin/import', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const body = req.body ?? {};
  const items: unknown[] = Array.isArray(body) ? body : Array.isArray(body.items) ? body.items : [];
  if (!items.length || items.length > 200) {
    res.status(400).json({ error: 'Tableau attendu (1 à 200 entrées) : { items: [...] } ou [...].' });
    return;
  }
  const results = items.map((it) => applyAjoutGroupe(it as Record<string, unknown>));
  persistAndReindex();
  res.status(201).json({
    ok: true,
    ajoutes: results.filter((r) => r.ok).length,
    erreurs: results.filter((r) => !r.ok).map((r) => r.error),
    details: results,
  });
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(rootDir, 'public', 'admin.html'));
});

app.get('/api/admin/ajouts', (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.json({
    ajouts: ajouts
      .filter((a) => !(a.groupe as { valide?: boolean }).valide)
      .map((a) => ({
        num: a.num,
        secteurNom: secteurs.find((s) => s.num === a.num)?.nom ?? a.num,
        groupe: a.groupe,
      })),
  });
});

app.post('/api/admin/ajouts/:id/valider', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const a = ajouts.find((x) => x.groupe.id === req.params.id);
  if (!a) {
    res.status(404).json({ error: 'Ajout introuvable.' });
    return;
  }
  const { statut, source } = req.body ?? {};
  const statutsIds = grille.statuts.map((s) => s.id);
  if (typeof statut !== 'string' || !statutsIds.includes(statut) || statut === 'propose') {
    res.status(400).json({ error: `Statut invalide (attendu : ${statutsIds.filter((s) => s !== 'propose').join(', ')}).` });
    return;
  }
  a.groupe.statut = statut;
  a.groupe.siege = a.groupe.siege === 'À vérifier' ? 'À préciser' : a.groupe.siege;
  a.groupe.commentaire += ` Validé le ${new Date().toISOString().slice(0, 10)} (statut ${statut})${typeof source === 'string' && source.trim() ? ' — source : ' + source.trim().slice(0, 300) : ''}.`;
  (a.groupe as { valide?: boolean }).valide = true;
  try {
    persistAjouts();
    void githubSaveAjouts();
  } catch (err) {
    console.error(err);
  }
  const secteur = secteurs.find((s) => s.num === a.num);
  res.json({ ok: true, groupe: withStatut(a.groupe, 'all', secteur) });
});

app.delete('/api/admin/ajouts/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const idx = ajouts.findIndex((x) => x.groupe.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Ajout introuvable.' });
    return;
  }
  const [a] = ajouts.splice(idx, 1);
  const secteur = secteurs.find((s) => s.num === a.num);
  if (secteur) secteur.groupes = secteur.groupes.filter((g) => g.id !== a.groupe.id);
  try {
    persistAjouts();
    void githubSaveAjouts();
  } catch (err) {
    console.error(err);
  }
  res.json({ ok: true });
});

app.get('/api/produits/:id', (req, res) => {
  const pref = getPref(req);
  for (const s of secteurs) {
    for (const g of s.groupes) {
      const p = g.produits.find((x) => x.id === req.params.id);
      if (!p) continue;
      res.json({
        produit: p,
        groupe: withStatut(g, pref, s),
        secteur: { id: s.id, num: s.num, nom: s.nom },
        sourcesResolues: g.sources.map((n) => ({ num: n, texte: sources[String(n)] ?? null })),
      });
      return;
    }
  }
  res.status(404).json({ error: 'Produit introuvable.' });
});

const offCache = new Map<string, Record<string, unknown>>();

app.get('/api/produits/:id/off', async (req, res) => {
  try {
    let found: Produit | undefined;
    for (const s of secteurs) {
      for (const g of s.groupes) {
        const p = g.produits.find((x) => x.id === req.params.id);
        if (p) {
          found = p;
          break;
        }
      }
      if (found) break;
    }
    if (!found) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const m = (found.openfoodfacts ?? '').match(/produit\/(\d+)/);
    if (!m) {
      res.json({ disponible: false });
      return;
    }
    const code = m[1];
    const cached = offCache.get(code);
    if (cached) {
      res.json(cached);
      return;
    }
    const fields =
      'code,product_name,brands,quantity,nutriscore_grade,ecoscore_grade,nova_group,ingredients_text,allergens_tags,labels_tags,origins,manufacturing_places,packaging,countries,image_front_url';
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const r = await fetch(
          `https://world.openfoodfacts.org/api/v0/product/${code}.json?fields=${fields}`,
          { headers: { 'User-Agent': 'CirbaConsult/1.0 (contact admin@sirbaconsul.com)' } },
        );
        if (r.status === 200) {
          const j = (await r.json()) as { status?: number; product?: Record<string, unknown> };
          if (j.status === 1 && j.product) {
            const p = j.product as Record<string, any>;
            const out = {
              disponible: true,
              code,
              nom: p.product_name ?? null,
              marques: p.brands ?? null,
              quantite: p.quantity ?? null,
              nutriscore: p.nutriscore_grade ?? null,
              green: p.ecoscore_grade ?? null,
              nova: p.nova_group ?? null,
              ingredients: p.ingredients_text ?? null,
              allergenes: (p.allergens_tags ?? []).map((t: string) => t.replace(/^en:/, '')),
              labels: p.labels_tags ?? [],
              origines: p.origins ?? null,
              fabrication: p.manufacturing_places ?? null,
              emballage: p.packaging ?? null,
              pays: p.countries ?? null,
              image: p.image_front_url ?? null,
            };
            offCache.set(code, out);
            res.json(out);
            return;
          }
        }
        if (r.status === 404) {
          res.json({ disponible: false });
          return;
        }
        await new Promise((r2) => setTimeout(r2, 1500 + attempt * 1000));
      } catch {
        await new Promise((r2) => setTimeout(r2, 1500 + attempt * 1000));
      }
    }
    res.json({ disponible: false });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

app.listen(PORT, () => {
  console.log(`Consommer européen démarré sur http://localhost:${PORT}`);
});
