// Aperçu sans navigateur visible : captures d'écran + vérifications automatiques du design v2.
// Pensé pour un agent sans outil de visualisation : chaque règle de la maquette devient un test
// lisible en texte (OK / ÉCHEC), et les captures servent à la relecture humaine.
//
// Usage : node tools/apercu.mjs [url de base] [dossier de sortie]
//   ex.   node tools/apercu.mjs http://localhost:3000 apercu
// Prérequis : playwright installé (npm i --no-save playwright@1.63.0 && npx playwright install chromium)
// Code de sortie : 0 si toutes les vérifications passent, 1 sinon.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axePath = require.resolve('axe-core/axe.min.js');
const axeSource = readFileSync(axePath, 'utf8');

const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const OUT = process.argv[3] || 'apercu';
mkdirSync(OUT, { recursive: true });

// Couleurs de la maquette (doivent correspondre aux variables --st-* de style.css)
const STATUTS = {
  rang1: { couleur: 'rgb(76, 195, 138)', fond: 'rgb(29, 61, 87)' },
  rang2: { couleur: 'rgb(108, 180, 255)', fond: 'rgb(34, 59, 105)' },
  vigilance: { couleur: 'rgb(242, 184, 75)', fond: 'rgb(56, 60, 77)' },
  hors_zones: { couleur: 'rgb(255, 128, 128)', fond: 'rgb(58, 51, 85)' },
};

const resultats = [];
const manquants = new Set();
const manquantsExternes = new Set();
function verifier(nom, ok, detail = '', bloquant = true) {
  const etat = ok ? 'OK' : bloquant ? 'ÉCHEC' : 'ATTENTION';
  resultats.push({ nom, ok: Boolean(ok), bloquant, etat, detail });
  console.log(`${etat.padEnd(9)} ${nom}${detail ? ` : ${detail}` : ''}`);
}

// Contraste WCAG calculé dans la page : couleur du texte contre le premier fond opaque des ancêtres
const CONTRASTE = `(sel) => {
  const lum = (c) => {
    const [r, g, b] = c.match(/[\\d.]+/g).slice(0, 3).map(Number).map((v) => {
      v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const fondDe = (e) => {
    for (let n = e; n; n = n.parentElement) {
      const bg = getComputedStyle(n).backgroundColor;
      const a = bg.match(/[\\d.]+/g);
      if (a && (a.length < 4 || Number(a[3]) > 0.9)) return bg;
    }
    return 'rgb(11, 22, 48)';
  };
  return [...document.querySelectorAll(sel)].slice(0, 30).map((e) => {
    const l1 = lum(getComputedStyle(e).color), l2 = lum(fondDe(e));
    return { texte: e.textContent.trim().slice(0, 30), ratio: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05) };
  });
}`;

async function nouvellePage(navigateur, { mobile = false, pref = 'ue', reducedMotion = 'no-preference', serviceWorkers = 'allow' } = {}) {
  const ctx = await navigateur.newContext({
    ...(mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }),
    reducedMotion,
    serviceWorkers,
  });
  await ctx.addInitScript((p) => { try { localStorage.setItem('ce-pref', p); } catch {} }, pref);
  const page = await ctx.newPage();
  page.erreurs = [];
  page.on('pageerror', (e) => page.erreurs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.erreurs.push(m.text()); });
  page.on('response', (r) => {
    if (r.status() < 400) return;
    const entree = `${r.status()} ${r.url().replace(BASE, '')}`;
    if (r.url().startsWith(`${BASE}/`)) manquants.add(entree);
    else manquantsExternes.add(entree);
  });
  return page;
}

async function rechercher(page, q) {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.fill('#search', q);
  await page.keyboard.press('Enter');
  await page.waitForSelector('#results .home-titre', { timeout: 10000 });
  await page.waitForTimeout(300);
}

async function capture(page, nom, pleinePage = false) {
  const fichier = path.join(OUT, `${nom}.png`);
  await page.screenshot({ path: fichier, fullPage: pleinePage });
  return fichier;
}

async function auditerCollisions(page, nom, selecteur) {
  const collisions = await page.evaluate((sel) => {
    const elements = [...document.querySelectorAll(sel)].map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ el, r }) => {
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0 && r.width > 0 && r.height > 0;
    });
    const resultat = [];
    for (let i = 0; i < elements.length; i++) {
      for (let j = i + 1; j < elements.length; j++) {
        const a = elements[i], b = elements[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (x > 2 && y > 2) resultat.push(`${a.el.className || a.el.id} / ${b.el.className || b.el.id} (${Math.round(x)}x${Math.round(y)} px)`);
      }
    }
    return resultat;
  }, selecteur);
  verifier(`${nom} : aucune collision géométrique`, collisions.length === 0, collisions.slice(0, 5).join(' ; '));
}

async function auditerAxe(page, nom) {
  if (!(await page.evaluate(() => Boolean(window.axe)))) {
    await page.evaluate(axeSource);
  }
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return result.violations.map((v) => ({ id: v.id, impact: v.impact, noeuds: v.nodes.slice(0, 4).map((n) => ({ cible: n.target, raison: n.failureSummary })) }));
  });
  verifier(`${nom} : axe-core WCAG A/AA sans violation`, violations.length === 0, JSON.stringify(violations).slice(0, 1800));
}

async function auditerDefilementFiche(page, nom) {
  const conteneur = await page.evaluate(() => {
    const card = document.querySelector('.detail-card');
    const modal = document.querySelector('#detail-modal');
    const r = card.getBoundingClientRect();
    const cs = getComputedStyle(modal);
    return {
      viewport: innerHeight,
      top: r.top - parseFloat(cs.paddingTop),
      bottom: r.bottom + parseFloat(cs.paddingBottom),
    };
  });
  verifier(`${nom} : conteneur dans la hauteur visible`, conteneur.top >= -1 && conteneur.bottom <= conteneur.viewport + 1, JSON.stringify(conteneur));
  await page.evaluate(() => {
    const card = document.querySelector('.detail-card');
    card.scrollTop = card.scrollHeight;
  });
  await page.waitForTimeout(150);
  const bas = await page.evaluate(() => {
    const card = document.querySelector('.detail-card');
    const dernier = document.querySelector('#detail .sources li:last-child') || document.querySelector('#detail').lastElementChild;
    const r = card.getBoundingClientRect();
    const d = dernier.getBoundingClientRect();
    const maxScroll = card.scrollHeight - card.clientHeight;
    return {
      scrollTop: card.scrollTop,
      maxScroll,
      dernierBas: d.bottom,
      carteBas: r.bottom,
      viewport: innerHeight,
      atteint: Math.abs(card.scrollTop - maxScroll) <= 2,
      visible: d.top >= r.top - 1 && d.bottom <= Math.min(r.bottom, innerHeight) + 1,
    };
  });
  verifier(`${nom} : dernière source atteignable par défilement`, bas.atteint && bas.visible, JSON.stringify(bas));
}

async function auditerClavier(page, nom) {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const arrets = [];
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab');
    arrets.push(await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        nom: el.id || el.className || el.tagName,
        visible: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden',
        focusVisible: el.matches(':focus-visible'),
        indicateur: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none',
      };
    }));
  }
  const utiles = arrets.filter(Boolean);
  const sansIndicateur = utiles.filter((a) => a.visible && a.focusVisible && !a.indicateur);
  verifier(`${nom} : navigation clavier avec indicateur de focus`, utiles.length >= 5 && sansIndicateur.length === 0, sansIndicateur.map((a) => a.nom).join(' ; ') || `${utiles.length} arrêts`);
}

const navigateur = await chromium.launch();
const captures = [];
try {
  // 1. Accueil (bureau)
  const p = await nouvellePage(navigateur);
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  captures.push(await capture(p, '01-accueil-bureau'));
  const starsBureau = await p.evaluate(() => {
    const el = document.querySelector('.hero-stars');
    if (!el) return 'absent';
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return `${Math.round(r.width)}x${Math.round(r.height)} display=${cs.display} opacity=${cs.opacity}`;
  });
  verifier('Bureau : symbole européen (étoiles) visible dans le hero', /^56x56/.test(starsBureau) && !/display=none/.test(starsBureau) && !/opacity=0(\.0+)?$/.test(starsBureau), starsBureau);
  const seg = await p.evaluate(() => {
    const s = document.querySelector('#pref-seg');
    const actif = s?.querySelector('button[aria-pressed="true"]');
    return { visible: s ? getComputedStyle(s).display !== 'none' : false, actif: actif?.textContent, nb: s?.querySelectorAll('button').length };
  });
  verifier('Préférence : sélecteur segmenté visible sur bureau', seg.visible, JSON.stringify(seg));
  verifier('Préférence : « Europe » actif avec pref=ue', seg.actif === 'Europe', `actif = ${seg.actif}`);
  await auditerCollisions(p, 'Accueil bureau', '.hero-stars, .hero-copy h1, .hero-sub, .hero-search-panel, .search-label, #search, .search-examples, #pref-summary');
  await auditerAxe(p, 'Accueil bureau');
  const exemple = p.locator('.search-example').first();
  const feedbackAvant = await exemple.evaluate((el) => { const cs = getComputedStyle(el); return [cs.backgroundColor, cs.borderColor, cs.color, cs.transform].join('|'); });
  await exemple.hover();
  await p.waitForTimeout(250);
  const feedbackApres = await exemple.evaluate((el) => { const cs = getComputedStyle(el); return [cs.backgroundColor, cs.borderColor, cs.color, cs.transform].join('|'); });
  verifier('Interactions : survol avec feedback visuel mesurable', feedbackAvant !== feedbackApres, `${feedbackAvant} → ${feedbackApres}`);
  await auditerClavier(p, 'Accueil bureau');

  // 1b. Thème clair : capture + axe + contraste texte/fond
  await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  await p.waitForTimeout(250);
  captures.push(await capture(p, '09-accueil-clair-bureau'));
  await auditerAxe(p, 'Accueil clair');
  const contraste = await p.evaluate(() => {
    const t = getComputedStyle(document.querySelector('.hero-copy h1')).color;
    const f = getComputedStyle(document.body).backgroundColor;
    return { texte: t, fond: f };
  });
  verifier('Thème clair : attribut appliqué et fond clair', contraste.fond !== 'rgb(11, 22, 48)', JSON.stringify(contraste));
  await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));

  // 2. Résultats « smartphone » (bureau)
  await rechercher(p, 'smartphone');
  captures.push(await capture(p, '02-resultats-smartphone-bureau', true));
  const cartes = await p.evaluate(() => [...document.querySelectorAll('#results .carte')].map((c) => ({
    v2: c.classList.contains('carte-v2'),
    statut: [...c.classList].find((k) => k.startsWith('st-'))?.slice(3),
    bordureInline: c.style.borderLeft || '',
    tuile: Boolean(c.querySelector('.carte-tuile svg')),
    couleurLibelle: c.querySelector('.carte-statut') ? getComputedStyle(c.querySelector('.carte-statut')).color : null,
    fondTuile: c.querySelector('.carte-tuile') ? getComputedStyle(c.querySelector('.carte-tuile')).backgroundColor : null,
    majuscules: c.querySelector('.carte-statut') ? getComputedStyle(c.querySelector('.carte-statut')).textTransform : null,
  })));
  verifier('Cartes : au moins une carte affichée', cartes.length > 0, `${cartes.length} cartes`);
  verifier('Cartes : toutes en design v2 (classe carte-v2)', cartes.every((c) => c.v2));
  verifier('Cartes : plus de liseré gauche en style inline', cartes.every((c) => !c.bordureInline));
  verifier('Cartes : tuile de statut avec pictogramme SVG', cartes.every((c) => c.tuile));
  verifier('Cartes : libellé de statut en majuscules', cartes.every((c) => c.majuscules === 'uppercase'));
  const malColorees = cartes.filter((c) => STATUTS[c.statut] && (c.couleurLibelle !== STATUTS[c.statut].couleur || c.fondTuile !== STATUTS[c.statut].fond));
  verifier('Cartes : couleurs de statut conformes à la maquette', malColorees.length === 0, malColorees.length ? JSON.stringify(malColorees[0]) : '');
  const logos = await p.evaluate(() => [...document.querySelectorAll('#results .carte-avatar img')].map((img) => ({
    src: img.getAttribute('src')?.slice(0, 80), complete: img.complete, largeur: img.naturalWidth,
    fond: getComputedStyle(img).backgroundColor, ajustement: getComputedStyle(img).objectFit,
  })));
  verifier('Logos : images chargées et cadrage cohérent', logos.length > 0 && logos.every((l) => l.complete && l.largeur > 0 && l.ajustement === 'contain') && new Set(logos.map((l) => l.fond)).size === 1, JSON.stringify(logos.slice(0, 3)));
  await auditerCollisions(p, 'Cartes bureau', '#results .carte-tuile, #results .carte-corps, #results .carte-avatar, #results .fav-btn');
  await auditerAxe(p, 'Résultats bureau');
  const colonnes = await p.evaluate(() => {
    const g = document.querySelector('.grille-cartes');
    return g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 1;
  });
  verifier('Résultats : 2 colonnes à 1280 px', colonnes === 2, `${colonnes} colonne(s)`);
  const titres = await p.$$eval('.res-groupe-titre', (h) => h.map((x) => x.textContent));
  verifier('Résultats : regroupés par secteur quand plusieurs secteurs', titres.length >= 2, titres.join(' / '));
  const contrastes = await p.evaluate(`(${CONTRASTE})('.carte-statut, .carte-controle, .carte-marques, .res-resume, .res-groupe-titre')`);
  const faibles = contrastes.filter((c) => c.ratio < 4.5);
  verifier('Contraste : textes des cartes ≥ 4,5:1', faibles.length === 0, faibles.length ? faibles.map((f) => `${f.texte} ${f.ratio.toFixed(2)}`).join(' ; ') : `min ${Math.min(...contrastes.map((c) => c.ratio)).toFixed(2)}`);

  // 3. Marque hors préférence : bloc « Hors de votre préférence »
  await rechercher(p, 'samsung');
  captures.push(await capture(p, '03-resultats-samsung-hors-preference', true));
  const hors = await p.evaluate(() => {
    const s = document.querySelector('.hors-pref');
    return s ? { titre: s.querySelector('h2')?.textContent, premier: s.querySelector('.hors-pref-nom')?.textContent } : null;
  });
  verifier('Hors préférence : bloc affiché pour « samsung » avec pref=ue', Boolean(hors), JSON.stringify(hors));
  verifier('Hors préférence : Samsung en premier', /^Samsung/.test(hors?.premier || ''), hors?.premier || '');

  // 4. Fiche (Huawei, hors préférence)
  await p.goto(`${BASE}/#/marque/informatique-huawei`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#detail h2', { timeout: 10000 });
  await p.waitForTimeout(500);
  captures.push(await capture(p, '04-fiche-huawei-bureau'));
  const fiche = await p.evaluate(() => {
    const d = document.querySelector('#detail');
    const dialog = document.querySelector('#detail-modal');
    const liens = [...d.querySelectorAll('.fiche-texte sup a')];
    return {
      titreRelie: Boolean(document.getElementById(dialog.getAttribute('aria-labelledby') || '')),
      bandeau: d.querySelector('.fiche-statut-libelle')?.textContent,
      badgesDoublons: d.querySelectorAll('.badge').length,
      enBref: [...d.querySelectorAll('.en-bref-v2 dt')].map((x) => x.textContent),
      renvois: liens.length,
      renvoisCasses: liens.filter((a) => !d.querySelector(a.getAttribute('href'))).length,
      alternatives: [...d.querySelectorAll('.alt-carte strong')].map((x) => x.textContent),
    };
  });
  verifier('Fiche : la boîte de dialogue est reliée à son titre (#detail-titre)', fiche.titreRelie);
  verifier('Fiche : bandeau de statut présent', Boolean(fiche.bandeau), fiche.bandeau || '');
  verifier('Fiche : plus de badge de statut en double', fiche.badgesDoublons === 0, `${fiche.badgesDoublons} badge(s)`);
  verifier('Fiche : « En bref » complet', ['Contrôle', 'Production connue', 'Marques', 'Sources'].every((x) => fiche.enBref.includes(x)), fiche.enBref.join(', '));
  verifier('Fiche : renvois [n] cliquables et reliés aux sources', fiche.renvois > 0 && fiche.renvoisCasses === 0, `${fiche.renvois} renvoi(s), ${fiche.renvoisCasses} cassé(s)`);
  verifier('Fiche : alternatives de la même catégorie', fiche.alternatives.length > 0, fiche.alternatives.join(', '));
  const cFiche = await p.evaluate(`(${CONTRASTE})('#detail .fiche-statut-desc, #detail .en-bref-v2 dt, #detail .en-bref-v2 dd, #detail .alt-texte span, #detail .sources li, #detail .sources a')`);
  const cFaibles = cFiche.filter((c) => c.ratio < 4.5);
  verifier('Contraste : textes et liens de la fiche ≥ 4,5:1', cFaibles.length === 0, cFaibles.length ? cFaibles.map((f) => `${f.texte} ${f.ratio.toFixed(2)}`).join(' ; ') : `min ${Math.min(...cFiche.map((c) => c.ratio)).toFixed(2)}`);
  await auditerCollisions(p, 'Fiche bureau', '#detail h2, #detail .fiche-statut, #detail .fiche-head, #detail .alt-grille');
  await auditerAxe(p, 'Fiche bureau');
  await auditerDefilementFiche(p, 'Fiche bureau');
  captures.push(await capture(p, '05-fiche-huawei-bas-bureau'));

  // 5. Page secteur : les cartes y sont aussi en design v2
  await p.goto(`${BASE}/#/secteur/informatique-et-telephonie`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#results .carte', { timeout: 10000 });
  await p.waitForTimeout(300);
  captures.push(await capture(p, '05b-secteur-bureau'));
  const secteurV2 = await p.$$eval('#results .carte', (c) => c.length > 0 && c.every((x) => x.classList.contains('carte-v2')));
  verifier('Page secteur : cartes en design v2', secteurV2);
  const colSecteur = await p.evaluate(() => { const g = document.querySelector('#results > .results'); return g && getComputedStyle(g).display === 'grid' ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 1; });
  verifier('Page secteur : 2 colonnes à 1280 px', colSecteur === 2, `${colSecteur} colonne(s)`);
  verifier('Bureau : aucune erreur JavaScript', p.erreurs.length === 0, p.erreurs.slice(0, 3).join(' | '));

  // 5. Mobile
  const m = await nouvellePage(navigateur, { mobile: true });
  await m.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  captures.push(await capture(m, '06-accueil-mobile'));
  const mob = await m.evaluate(() => ({
    segCache: !document.querySelector('#pref-seg') || getComputedStyle(document.querySelector('#pref-seg')).display === 'none',
    selectVisible: getComputedStyle(document.querySelector('.topbar-pref')).display !== 'none',
    etoiles: (() => { const el = document.querySelector('.hero-stars'); if (!el) return 'absent'; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)} display=${cs.display}`; })(),
    debord: document.scrollingElement.scrollWidth - window.innerWidth,
    topbar: (() => { const l = document.querySelector('.topbar-left').getBoundingClientRect(); const c = document.querySelector('.controls').getBoundingClientRect(); return { chevauche: c.left < l.right - 1, droite: c.right - window.innerWidth }; })(),
  }));
  verifier('Mobile : liste déroulante à la place du sélecteur segmenté', mob.segCache && mob.selectVisible);
  verifier('Mobile : bannière étoiles bien visible (≥ 88 px)', parseInt(mob.etoiles) >= 88 && !/display=none/.test(mob.etoiles), mob.etoiles);
  verifier('Mobile : pas de défilement horizontal (accueil)', mob.debord <= 0, `${mob.debord} px`);
  await auditerCollisions(m, 'Accueil mobile', '.hero-stars, .hero-copy h1, .hero-sub, .hero-search-panel, .search-label, #search, .search-examples, #pref-summary');
  // thème clair en mobile : capture + header toujours sans chevauchement (toggle jour/nuit ajouté)
  await m.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  await m.waitForTimeout(250);
  captures.push(await capture(m, '10-accueil-mobile-clair'));
  const topbarClair = await m.evaluate(() => { const l = document.querySelector('.topbar-left').getBoundingClientRect(); const c = document.querySelector('.controls').getBoundingClientRect(); return { chevauche: c.left < l.right - 1, droite: c.right - window.innerWidth }; });
  verifier('Mobile clair : header sans chevauchement (logo / ☀️ EN / select)', !topbarClair.chevauche && topbarClair.droite <= 1, JSON.stringify(topbarClair));
  await auditerAxe(m, 'Accueil mobile clair');
  await m.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await auditerAxe(m, 'Accueil mobile');
  await rechercher(m, 'smartphone');
  captures.push(await capture(m, '07-resultats-mobile', true));
  const debordRes = await m.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth);
  verifier('Mobile : pas de défilement horizontal (résultats)', debordRes <= 0, `${debordRes} px`);
  const cibles = await m.$$eval('button, select, input[type="checkbox"], .carte, .hors-pref-item, .chip', (els) => els.map((e) => {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    return { nom: e.id || e.className || e.tagName, largeur: r.width, hauteur: r.height, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 };
  }).filter((e) => e.visible && (e.largeur < 44 || e.hauteur < 44)));
  verifier('Mobile : cibles tactiles ≥ 44 px dans les deux dimensions', cibles.length === 0, JSON.stringify(cibles.slice(0, 8)));
  await auditerCollisions(m, 'Cartes mobile', '#results .carte-tuile, #results .carte-corps, #results .carte-avatar, #results .fav-btn');
  await auditerAxe(m, 'Résultats mobile');
  await m.locator('#results .fav-btn').first().click();
  verifier('Favoris : le bouton n’ouvre pas la fiche par propagation', !(await m.evaluate(() => location.hash.startsWith('#/marque/'))));
  await m.goto(`${BASE}/#/favoris`, { waitUntil: 'networkidle' });
  await m.waitForSelector('#favoris-results .carte', { timeout: 10000 });
  verifier('Favoris : les anciens résultats sont masqués', await m.locator('#results').evaluate((el) => el.classList.contains('hidden') && getComputedStyle(el).display === 'none'));
  await m.locator('#favoris-results .compare-cb').first().check();
  verifier('Comparaison : la case met à jour la sélection sans ouvrir la fiche', await m.locator('#favoris-results .compare-cb').first().isChecked() && (await m.locator('#btn-comparer').textContent()).includes('(1/3)') && !(await m.evaluate(() => location.hash.startsWith('#/marque/'))));
  captures.push(await capture(m, '08b-favoris-mobile', true));
  const controlesFavoris = await m.$$eval('#favoris-results button, #favoris-results input[type="checkbox"]', (els) => els.map((e) => {
    const r = e.getBoundingClientRect();
    return { nom: e.className, largeur: r.width, hauteur: r.height };
  }));
  const ciblesFavoris = controlesFavoris.filter((e) => e.largeur < 44 || e.hauteur < 44);
  verifier('Favoris mobile : favoris et comparaison ≥ 44 px', controlesFavoris.length >= 2 && ciblesFavoris.length === 0, JSON.stringify(ciblesFavoris));
  await auditerCollisions(m, 'Favoris mobile', '#favoris-results .carte-tuile, #favoris-results .carte-corps, #favoris-results .fav-btn, #favoris-results .compare-cb');
  await auditerAxe(m, 'Favoris mobile');
  await m.goto(`${BASE}/#/marque/informatique-huawei`, { waitUntil: 'networkidle' });
  await m.waitForSelector('#detail h2', { timeout: 10000 });
  await m.waitForTimeout(400);
  captures.push(await capture(m, '08-fiche-mobile'));
  await auditerAxe(m, 'Fiche mobile');
  verifier('Mobile : aucune erreur JavaScript', m.erreurs.length === 0, m.erreurs.slice(0, 3).join(' | '));

  const off = await nouvellePage(navigateur, { mobile: true, serviceWorkers: 'block' });
  const reponseOff = (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ disponible: true, nom: 'Nutella', nutriscore: 'e', green: 'd', nova: 4, marques: 'Ferrero', quantite: '400 g', ingredients: 'Sucre, huile de palme, noisettes, cacao.' }),
  });
  await off.route('**/api/produits/*/off', reponseOff);
  await off.goto(`${BASE}/#/marque/alimentation-ferrero-lot4`, { waitUntil: 'networkidle' });
  await off.waitForSelector('.off-produit');
  const ficheOffApi = await (await off.request.get(`${BASE}/api/groupes/alimentation-ferrero-lot4?pref=all`)).json();
  const produitId = ficheOffApi.produitsOff[0]?.id;
  const produitApi = produitId ? await (await off.request.get(`${BASE}/api/produits/${encodeURIComponent(produitId)}?pref=all`)).json() : {};
  verifier('Fiche marque : sélection OFF limitée et produit accessible', ficheOffApi.nbProduitsOff >= 6 && ficheOffApi.produitsOff.length === 6 && Boolean(produitApi.produit?.openfoodfacts) && produitApi.groupe?.id === 'alimentation-ferrero-lot4', JSON.stringify({ total: ficheOffApi.nbProduitsOff, selection: ficheOffApi.produitsOff?.length, produit: produitApi.produit?.id }));
  const presentationOff = await off.evaluate(() => ({
    boutons: document.querySelectorAll('.off-produit').length,
    explication: document.querySelector('#detail').textContent.includes('pas à la marque'),
  }));
  verifier('Fiche marque : notes OFF expliquées et six produits maximum', presentationOff.boutons === 6 && presentationOff.explication, JSON.stringify(presentationOff));
  await auditerDefilementFiche(off, 'Fiche marque mobile');
  captures.push(await capture(off, '09-fiche-ferrero-bas-mobile'));
  await off.locator('.off-produit').first().click();
  await off.waitForSelector('.off-score');
  const produitAffiche = await off.evaluate(() => ({
    hash: location.hash,
    titre: document.querySelector('#detail h2')?.textContent,
    titreId: document.querySelector('#detail h2')?.id,
    scores: [...document.querySelectorAll('.off-score')].map((x) => x.textContent),
    lienOff: document.querySelector('#detail a[href*="openfoodfacts"]')?.href || '',
  }));
  verifier('Produit OFF : ouverture depuis la marque et route dédiée', produitAffiche.hash === `#/produit/${encodeURIComponent(produitId)}` && produitAffiche.titre === ficheOffApi.produitsOff[0].nom && produitAffiche.titreId === 'detail-titre' && produitAffiche.lienOff.includes('openfoodfacts.org'), JSON.stringify(produitAffiche));
  verifier('Produit OFF : Nutri-Score, Green-Score et NOVA affichés', JSON.stringify(produitAffiche.scores) === JSON.stringify(['Nutri-Score E', 'Green-Score D', 'NOVA 4']), produitAffiche.scores.join(' | '));
  captures.push(await capture(off, '10-produit-off-mobile'));
  await auditerDefilementFiche(off, 'Fiche produit mobile');
  await off.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await off.goto(`${BASE}/#/produit/${encodeURIComponent(produitId)}`, { waitUntil: 'networkidle' });
  await off.waitForSelector('.off-score');
  verifier('Produit OFF : URL directe ouverte par le routeur', (await off.locator('#detail h2').textContent()) === ficheOffApi.produitsOff[0].nom && off.url().endsWith(`#/produit/${encodeURIComponent(produitId)}`), off.url());
  verifier('Produit OFF mobile : aucune erreur JavaScript', off.erreurs.length === 0, off.erreurs.slice(0, 3).join(' | '));

  const rm = await nouvellePage(navigateur, { reducedMotion: 'reduce' });
  await rm.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const mouvements = await rm.evaluate(() => [...document.querySelectorAll('.home-action, .search-example, .cat-card, .carte')].map((el) => {
    const cs = getComputedStyle(el);
    return { nom: el.className, animation: cs.animationName, dureeAnimation: cs.animationDuration, dureeTransition: cs.transitionDuration };
  }));
  const mouvementActif = mouvements.filter((m) => (m.animation !== 'none' && parseFloat(m.dureeAnimation) > 0.001) || m.dureeTransition.split(',').some((d) => parseFloat(d) > 0.001));
  verifier('Préférence système : mouvement réduit respecté', mouvements.length > 0 && mouvementActif.length === 0, JSON.stringify(mouvementActif.slice(0, 4)));

  const rt = await nouvellePage(navigateur);
  const cdp = await rt.context().newCDPSession(rt);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
  await rt.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const transparences = await rt.evaluate(() => ({
    media: matchMedia('(prefers-reduced-transparency: reduce)').matches,
    panneaux: [...document.querySelectorAll('.topbar, .hero-search-panel, .home-action')].map((el) => ({ nom: el.className, filtre: getComputedStyle(el).backdropFilter, fond: getComputedStyle(el).backgroundColor })),
  }));
  verifier('Préférence système : transparence réduite respectée', transparences.media && transparences.panneaux.every((p) => p.filtre === 'none'), JSON.stringify(transparences));
  verifier('Ressources : aucune réponse HTTP locale en erreur', manquants.size === 0, [...manquants].slice(0, 5).join(' ; ') + (manquants.size > 5 ? ` … (${manquants.size})` : ''));
  verifier('Ressources externes : erreurs isolées du contenu local', manquantsExternes.size === 0, [...manquantsExternes].slice(0, 5).join(' ; '), false);
} finally {
  await navigateur.close();
}

const echecs = resultats.filter((r) => !r.ok && r.bloquant);
const reussies = resultats.filter((r) => r.ok).length;
const alertes = resultats.filter((r) => !r.ok && !r.bloquant).length;
const bilan = `${reussies}/${resultats.length} vérifications réussies, ${echecs.length} échec(s) bloquant(s), ${alertes} avertissement(s).`;
const md = [
  `# Aperçu du design (${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC)`,
  '',
  `Base : ${BASE}`,
  '',
  `**${bilan}**`,
  '',
  '| Résultat | Vérification | Détail |',
  '|---|---|---|',
  ...resultats.map((r) => `| ${r.etat} | ${r.nom} | ${String(r.detail).replace(/\|/g, '/')} |`),
  '',
  '## Captures',
  '',
  ...captures.map((c) => `- ${path.basename(c)}`),
  '',
  '## Référentiels de veille',
  '',
  '- [W3C WAI — conception accessible](https://www.w3.org/WAI/tips/designing/)',
  '- [Apple HIG — accessibilité](https://developer.apple.com/design/human-interface-guidelines/accessibility)',
  '- [web.dev — réactivité INP](https://web.dev/articles/inp)',
  '',
].join('\n');
writeFileSync(path.join(OUT, 'rapport.md'), md);
writeFileSync(path.join(OUT, 'rapport.json'), JSON.stringify({ base: BASE, resultats, captures, ressources: { locales: [...manquants], externes: [...manquantsExternes] } }, null, 1));
console.log(`\n${bilan} Rapport : ${path.join(OUT, 'rapport.md')}`);
process.exitCode = echecs.length ? 1 : 0;
