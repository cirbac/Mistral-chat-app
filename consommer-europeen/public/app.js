const state = {
  catalogueFiltres: { secteur: '', statut: '', page: 0 },
  vocab: [],
  precedent: null,
  meta: null,
  pref: (() => { try { return localStorage.getItem('ce-pref') || 'ue'; } catch { return 'ue'; } })(),
  view: 'home',
  secteurId: null,
  favoris: (() => { try { return JSON.parse(localStorage.getItem('ce-favoris') || '[]'); } catch { return []; } })(),
  lang: (() => { try { return localStorage.getItem('ce-lang') || 'fr'; } catch { return 'fr'; } })(),
  compare: (() => { try { return JSON.parse(localStorage.getItem('ce-compare') || '[]'); } catch { return []; } })(),
};

function saveFavoris() { try { localStorage.setItem('ce-favoris', JSON.stringify(state.favoris)); } catch {} }
function saveCompare() { try { localStorage.setItem('ce-compare', JSON.stringify(state.compare)); } catch {} }
function estFavori(id) { return state.favoris.includes(id); }
function toggleFavori(id) {
  const i = state.favoris.indexOf(id);
  if (i === -1) state.favoris.push(id); else state.favoris.splice(i, 1);
  saveFavoris();
  document.querySelectorAll('[data-fav="' + id + '"]').forEach((b) => {
    b.classList.toggle('fav-active', estFavori(id));
    b.setAttribute('aria-pressed', String(estFavori(id)));
    b.textContent = estFavori(id) ? '★' : '☆';
  });
}
function boutonFavori(id) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'fav-btn';
  b.dataset.fav = id;
  b.textContent = estFavori(id) ? '★' : '☆';
  b.classList.toggle('fav-active', estFavori(id));
  b.setAttribute('aria-pressed', String(estFavori(id)));
  b.title = 'Ajouter/retirer des favoris';
  b.setAttribute('aria-label', 'Favori : ' + id);
  b.addEventListener('click', (e) => { e.stopPropagation(); toggleFavori(id); });
  return b;
}

const STATUT_EN = { rang1: 'Europe', rang2: 'Allied democracies', vigilance: 'Caution', hors_zones: 'Non-democratic control', propose: 'Suggested' };
function sl(statut, label) { return state.lang === 'en' ? (STATUT_EN[statut] || label) : label; }

const I18N_EN = {
  kicker: 'Buy European',
  h1: 'Check where a brand or product comes from',
  sub: 'Find out who owns your favourite brands and where the products are made.',
  searchLabel: 'Search the database',
  searchPh: 'Brand or product…',
  examples: 'Popular searches',
  barcodeToggle: 'Enter a barcode',
  barcodePh: 'Barcode (8–14 digits)',
  catAction: 'Browse the full catalogue',
  catActionSub: 'All brands, sorted by sector and status.',
  verifAction: 'Check a list',
  verifActionSub: 'Paste several brands or products to check them at once.',
  introKicker: 'Context',
  introTitle: 'Why buy European?',
  catTitle: 'Browse by category',
  trustKicker: 'Method and transparency',
  trustTitle: 'Sourced information, not a recommendation',
  enBref: 'At a glance',
  alts: 'European alternatives',
  altsNote: 'Recommended brands for your preference, in the same product category.',
  histoire: 'History and positioning',
  detention: 'Ownership and control',
  sources: 'Sources',
  copyLink: 'Copy link to this page',
  signaler: 'Report an error on this page',
  envoyer: 'Send report',
  phSignal: 'Describe the error (source, date, screenshot…)',
  phMail: 'Your e-mail (optional, for a reply)',
  merici: 'Thank you, your report has been recorded.',
  favoris: 'My favourites',
  aucunFav: 'No favourites yet — click ☆ on a card.',
  comparer: 'Compare selection',
  histo: 'Status history',
  footerFav: 'My favourites',
  footerLegal: 'Legal notices',
  footerCharte: 'Independence charter',
  aCompleter: 'Profile being sourced — help us via « Report an error »',
  footerAide: 'Help',
};
function t(k, fr) { return state.lang === 'en' && I18N_EN[k] ? I18N_EN[k] : fr; }

function applyLang() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (!k || !I18N_EN[k]) return;
    if (state.lang === 'en') { if (!el.getAttribute('data-fr')) el.setAttribute('data-fr', el.textContent); el.textContent = I18N_EN[k]; }
    else el.textContent = el.getAttribute('data-fr') || el.textContent;
  });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
    const k = el.getAttribute('data-i18n-ph');
    if (!k || !I18N_EN[k]) return;
    if (state.lang === 'en') el.setAttribute('placeholder', I18N_EN[k]);
    else el.setAttribute('placeholder', el.getAttribute('data-fr-ph') || el.getAttribute('placeholder'));
  });
  const b = document.getElementById('lang-toggle');
  if (b) b.textContent = state.lang === 'en' ? 'FR' : 'EN';
}

const IMAGES = {
  '01': 'assets/cats/01-1503376780353-7e6692767b70.jpg',
  '02': 'assets/cats/02-1558981403-c5f9899a28bc.jpg',
  '03': 'assets/cats/03-1578844251758-2f71da64c96f.jpg',
  '04': 'assets/cats/04-1626806787461-102c1bfaaea1.jpg',
  '05': 'assets/cats/05-1593359677879-a4bb92f829d1.jpg',
  '06': 'assets/cats/06-1511707171634-5f897ff02aa9.jpg',
  '07': 'assets/cats/07-1461749280684-dccba630e2f6.jpg',
  '08': 'assets/cats/08-1504674900247-0877df9cc836.jpg',
  '09': 'assets/cats/09-1556228720-195a672e8a03.jpg',
  '09b': 'assets/cats/09b-1596462502278-27bfdc403348.jpg',
  '10': 'assets/cats/10-1441986300917-64674bd600d8.jpg',
  '11': 'assets/cats/11-1488646953014-85cb44e25828.jpg',
  '12': 'assets/cats/12-1563013544-824ae1b704d3.jpg',
  '13': 'assets/cats/13-1466611653911-95081537e5b7.jpg',
  '14': 'assets/cats/14-1541354329998-f4d9a9f9297f.jpg',
  '15': 'assets/cats/15-1474487548417-781cb71495f3.jpg',
  '16': 'assets/cats/16-1566073771259-6a8506099945.jpg',
  '17': 'assets/cats/17-1493711662062-fa541adb3fc8.jpg',
  '18': 'assets/cats/18-1585320806297-9794b3e4eeae.jpg',
  '19': 'assets/cats/19-1523275335684-37898b6baf30.jpg',
  '20': 'assets/cats/20-1522869635100-9f4c5e86aa37.jpg',
  '21': 'assets/cats/21-1517248135467-4c7edcad34c4.jpg',
};

const el = {
  pref: document.getElementById('pref'),
  prefSeg: document.getElementById('pref-seg'),
  prefSummary: document.getElementById('pref-summary'),
  search: document.getElementById('search'),
  mobileSearch: document.getElementById('mobile-search'),
  suggestions: document.getElementById('suggestions'),
  chips: document.getElementById('secteur-chips'),
  home: document.getElementById('home'),
  homeGrid: document.getElementById('home-grid'),
  catalogue: document.getElementById('catalogue'),
  catalogueRetour: document.getElementById('catalogue-retour'),
  catalogueCount: document.getElementById('catalogue-count'),
  catFiltresStatuts: document.getElementById('cat-filtres-statuts'),
  catFiltresSecteurs: document.getElementById('cat-filtres-secteurs'),
  catalogueResults: document.getElementById('catalogue-results'),
  cataloguePlus: document.getElementById('catalogue-plus'),
  btnCatalogue: document.getElementById('btn-catalogue'),
  btnVerifier: document.getElementById('btn-verifier'),
  onboarding: document.getElementById('onboarding'),
  onboardingOk: document.getElementById('onboarding-ok'),
  footerAide: document.getElementById('footer-aide'),
  favoris: document.getElementById('favoris'),
  favorisRetour: document.getElementById('favoris-retour'),
  favorisCount: document.getElementById('favoris-count'),
  favorisResults: document.getElementById('favoris-results'),
  btnComparer: document.getElementById('btn-comparer'),
  comparer: document.getElementById('comparer'),
  comparerRetour: document.getElementById('comparer-retour'),
  comparerCount: document.getElementById('comparer-count'),
  comparerTable: document.getElementById('comparer-table'),
  barcodeToggle: document.getElementById('barcode-toggle'),
  barcodeForm: document.getElementById('barcode-form'),
  barcodeInput: document.getElementById('barcode-input'),
  barcodeResult: document.getElementById('barcode-result'),
  verifier: document.getElementById('verifier'),
  verifierRetour: document.getElementById('verifier-retour'),
  verifierForm: document.getElementById('verifier-form'),
  verifierTexte: document.getElementById('verifier-texte'),
  verifierMsg: document.getElementById('verifier-msg'),
  verifierCount: document.getElementById('verifier-count'),
  verifierResults: document.getElementById('verifier-results'),
  methodText: document.getElementById('method-text'),
  methodCriteria: document.getElementById('method-criteria'),
  statusLegend: document.getElementById('status-legend'),
  results: document.getElementById('results'),
  detail: document.getElementById('detail'),
  detailModal: document.getElementById('detail-modal'),
  detailClose: document.getElementById('detail-close'),
  contenu: document.querySelector('.contenu'),
  footer: document.getElementById('footer'),
  logoHome: document.getElementById('logo-home'),
};

function setSearchValue(v) {
  el.search.value = v;
  if (el.mobileSearch) el.mobileSearch.value = v;
}

let netBannerTimer;
function showNetBanner(msg) {
  const b = document.getElementById('net-banner');
  if (!b) return;
  b.textContent = msg;
  b.classList.remove('hidden');
  clearTimeout(netBannerTimer);
  netBannerTimer = setTimeout(() => b.classList.add('hidden'), 8000);
}

async function api(path) {
  try {
    const res = await fetch(path);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Erreur ${res.status}`);
    }
    return await res.json();
  } catch (e) {
    showNetBanner('Le service démarre ou est indisponible — nouvelle tentative…');
    throw e;
  }
}

let detailLastFocus = null;
function openDetail() {
  detailLastFocus = document.activeElement;
  el.detailModal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  el.detailClose.focus();
}

function closeDetail() {
  if (location.hash.startsWith('#/marque/') || location.hash.startsWith('#/produit/')) history.back();
  el.detailModal.classList.add('hidden');
  document.body.style.overflow = '';
  el.contenu.classList.remove('avec-detail');
  if (detailLastFocus && detailLastFocus.focus) detailLastFocus.focus();
}

el.detailClose.addEventListener('click', closeDetail);
el.detailModal.addEventListener('click', (e) => {
  if (e.target === el.detailModal) closeDetail();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !el.detailModal.classList.contains('hidden')) closeDetail();
});

// --- Design v2 : statuts, pictogrammes, préférences -------------------------
const PICTOS = {
  rang1: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  rang2: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z"/>',
  vigilance: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  hors_zones: '<path d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3z"/><path d="M9 9l6 6M15 9l-6 6"/>',
  propose: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
};

/** Pictogramme SVG d'un statut (chaînes constantes : aucune donnée utilisateur dans innerHTML). */
function picto(statut, taille = 24) {
  const span = document.createElement('span');
  span.className = 'picto-svg';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg width="${taille}" height="${taille}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${PICTOS[statut] || PICTOS.hors_zones}</svg>`;
  return span;
}

function statutMeta(id) {
  return (state.meta?.statuts ?? []).find((x) => x.id === id) || { id, label: id, description: '' };
}

/** Libellés courts du sélecteur de préférence (les descriptions restent celles de grille.json). */
const PREF_COURT = { fr: 'France', ue: 'Europe', hautes_democraties: 'Europe + démocraties alliées', all: 'Tout' };

/** Mots significatifs d'un texte, sans accents ni pluriel simple (« Smartphones » → « smartphone »). */
function motsDe(t) {
  return (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/).filter((m) => m.length >= 4).map((m) => m.replace(/[sx]$/, ''));
}

/** Sous-catégories visées par une fiche : la sienne, sinon celles dont le nom apparaît dans sa description. */
function sousCatsVisees(g, sousCats) {
  if (g.sous_categorie) return new Set([g.sous_categorie]);
  const texte = new Set(motsDe([g.commentaire, g.histoire, ...(g.aliases || [])].join(' ')));
  return new Set(sousCats.filter((sc) => motsDe(sc).some((m) => texte.has(m))));
}

function changerPref(id) {
  if (!state.meta.preferences.some((p) => p.id === id) || id === state.pref) return;
  state.pref = id;
  try { localStorage.setItem('ce-pref', state.pref); } catch {}
  renderPrefSelect();
  if (state.view === 'sector' && state.secteurId) showSecteur(state.secteurId);
  else if (state.view === 'catalogue') showCatalogue(true);
  else if (state.view === 'verifier') showVerifier();
  else runSearch();
}

const PAYS = { FR: 'France', DE: 'Allemagne', IT: 'Italie', ES: 'Espagne', SE: 'Suède', NL: 'Pays-Bas', BE: 'Belgique', CH: 'Suisse', GB: 'Royaume-Uni', DK: 'Danemark', FI: 'Finlande', NO: 'Norvège', PL: 'Pologne', CZ: 'Tchéquie', PT: 'Portugal', AT: 'Autriche', IE: 'Irlande', US: 'États-Unis', CN: 'Chine', JP: 'Japon', KR: 'Corée du Sud', TW: 'Taïwan', CA: 'Canada', IN: 'Inde', TR: 'Turquie', AU: 'Australie', AE: 'Émirats arabes unis', SG: 'Singapour', IL: 'Israël', MT: 'Malte', LT: 'Lituanie', RO: 'Roumanie', SK: 'Slovaquie', HU: 'Hongrie', SI: 'Slovénie', BG: 'Bulgarie', GR: 'Grèce', LU: 'Luxembourg', EE: 'Estonie', LV: 'Lettonie' };

function badge(statutLabel, couleur, pays) {
  const label = (pays && PAYS[pays]) ? PAYS[pays] : statutLabel;
  const s = document.createElement('span');
  s.className = 'badge';
  s.style.background = couleur;
  const st = (state.meta?.statuts ?? []).find((x) => x.label === statutLabel);
  if (st?.pictogramme) {
    const p = document.createElement('span');
    p.className = 'picto';
    p.textContent = st.pictogramme;
    s.appendChild(p);
  }
  s.appendChild(document.createTextNode(label));
  return s;
}

function esc(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

function show(view) {
  state.view = view;
  hideSuggestions();
  if (view !== 'results') setSearchValue('');
  document.body.classList.toggle('hero-compact', view !== 'home');
  el.home.classList.toggle('hidden', view !== 'home');
  el.results.classList.toggle('hidden', view !== 'results' && view !== 'sector');
  el.catalogue.classList.toggle('hidden', view !== 'catalogue');
  el.verifier.classList.toggle('hidden', view !== 'verifier');
  el.favoris.classList.toggle('hidden', view !== 'favoris');
  el.comparer.classList.toggle('hidden', view !== 'comparer');
  closeDetail();
  if (view === 'home') setSearchValue('');
}

function renderPrefSummary() {
  const preference = state.meta.preferences.find((p) => p.id === state.pref);
  if (!preference) return;
  el.prefSummary.textContent = '';
  const texte = document.createElement('div');
  texte.className = 'pref-summary-text';
  const titre = document.createElement('strong');
  titre.className = 'pref-summary-title';
  titre.textContent = `Préférence : ${preference.label}`;
  const description = document.createElement('span');
  description.className = 'pref-summary-description';
  description.textContent = preference.description;
  texte.append(titre, description);
  const actions = document.createElement('div');
  actions.className = 'pref-summary-actions';
  const modifier = document.createElement('button');
  modifier.type = 'button';
  modifier.className = 'pref-summary-button pref-summary-modifier';
  modifier.textContent = 'Modifier';
  modifier.addEventListener('click', () => {
    const cible = window.matchMedia('(max-width: 1100px)').matches
      ? el.pref
      : el.prefSeg.querySelector('button[aria-pressed="true"]');
    cible?.focus();
  });
  const basculer = document.createElement('button');
  basculer.type = 'button';
  basculer.className = 'pref-summary-button pref-summary-toggle';
  basculer.textContent = state.pref === 'all' ? 'Filtrer sur l’Europe' : 'Tout afficher';
  basculer.addEventListener('click', () => changerPref(state.pref === 'all' ? 'ue' : 'all'));
  actions.append(modifier, basculer);
  el.prefSummary.append(texte, actions);
}

function renderPrefSelect() {
  el.pref.textContent = '';
  for (const p of state.meta.preferences) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = PREF_COURT[p.id] || p.label;
    opt.title = p.description;
    if (p.id === state.pref) opt.selected = true;
    el.pref.appendChild(opt);
  }
  renderPrefSummary();
  // Sélecteur segmenté (écrans larges) : mêmes valeurs que la liste déroulante (mobile)
  const seg = el.prefSeg;
  if (!seg) return;
  seg.querySelectorAll('button').forEach((b) => b.remove());
  for (const p of state.meta.preferences) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = PREF_COURT[p.id] || p.label;
    b.title = p.description;
    b.setAttribute('aria-pressed', String(p.id === state.pref));
    b.addEventListener('click', () => changerPref(p.id));
    seg.appendChild(b);
  }
}

function renderTrust() {
  el.methodText.textContent = state.meta.methode?.texte || '';
  el.methodCriteria.textContent = '';
  for (const critere of state.meta.methode?.criteres || []) {
    const li = document.createElement('li');
    li.textContent = critere;
    el.methodCriteria.appendChild(li);
  }
  el.statusLegend.textContent = '';
  for (const statut of state.meta.statuts.filter((s) => s.id !== 'propose')) {
    const item = document.createElement('div');
    item.className = `status-item st-${statut.id}`;
    const entete = document.createElement('div');
    entete.className = 'status-item-head';
    const nom = document.createElement('strong');
    nom.textContent = statut.label;
    entete.append(picto(statut.id, 18), nom);
    const description = document.createElement('p');
    description.textContent = statut.description;
    item.append(entete, description);
    el.statusLegend.appendChild(item);
  }
}

function renderHome() {
  state.precedent = { type: 'home' };
  show('home');
  closeDetail();
  el.results.textContent = '';
  el.chips.textContent = '';
  el.homeGrid.textContent = '';
  for (const s of state.meta.secteurs) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'cat-card';
    const imgWrap = document.createElement('div');
    imgWrap.className = 'cat-img';
    const icone = document.createElement('img');
    icone.src = IMAGES[s.num] || '';
    icone.alt = '';
    icone.loading = 'lazy';
    imgWrap.appendChild(icone);
    const corps = document.createElement('div');
    corps.className = 'cat-body';
    const nom = document.createElement('strong');
    nom.textContent = s.nom;
    const count = document.createElement('small');
    count.textContent = `${s.nbGroupes} marque${s.nbGroupes > 1 ? 's' : ''} référencée${s.nbGroupes > 1 ? 's' : ''}`;
    corps.append(nom, count);
    card.append(imgWrap, corps);
    card.addEventListener('click', () => showSecteur(s.id));
    el.homeGrid.appendChild(card);
  }
}

function carteGroupe(g) {
  const carte = document.createElement('div');
  carte.className = `carte carte-v2 st-${g.statut}`;
  carte.appendChild(boutonFavori(g.id));
  const tuile = document.createElement('span');
  tuile.className = 'carte-tuile';
  tuile.appendChild(picto(g.statut, 24));
  carte.appendChild(tuile);
  const corps = document.createElement('div');
  corps.className = 'carte-corps';
  const lib = document.createElement('span');
  lib.className = 'carte-statut';
  lib.textContent = g.statutLabel;
  const h = document.createElement('h3');
  const ouvrir = document.createElement('button');
  ouvrir.type = 'button';
  ouvrir.className = 'carte-open';
  ouvrir.textContent = g.groupe;
  ouvrir.setAttribute('aria-label', `Voir la fiche de ${g.groupe}, ${g.statutLabel}`);
  ouvrir.addEventListener('click', (e) => { e.stopPropagation(); showGroupe(g.id); });
  h.appendChild(ouvrir);
  const ctrl = document.createElement('p');
  ctrl.className = 'carte-controle';
  ctrl.textContent = `Contrôle : ${g.siege}`;
  const marques = document.createElement('p');
  marques.className = 'carte-marques';
  marques.textContent = g.marques.join(' · ');
  corps.append(lib, h, ctrl, marques);
  if (g.recommande && state.pref === 'all') {
    const tag = document.createElement('span');
    tag.className = 'tag-recommande';
    tag.textContent = '✓ recommandé';
    corps.appendChild(tag);
  }
  carte.appendChild(corps);
  const logo = document.createElement('span');
  logo.className = 'carte-avatar';
  logo.textContent = (g.groupe || '?').trim().charAt(0).toUpperCase();
  if (g.logo && !g.logo.startsWith('data:')) {
    const img = document.createElement('img');
    img.src = g.logo;
    img.alt = '';
    img.loading = 'lazy';
    // Logo absent (404) : on revient à l'initiale
    img.onerror = () => { logo.textContent = (g.groupe || '?').trim().charAt(0).toUpperCase(); };
    logo.textContent = '';
    logo.appendChild(img);
  }
  carte.appendChild(logo);
  carte.addEventListener('click', () => showGroupe(g.id));
  return carte;
}

async function showSecteur(id) {
  const s = await api(`/api/secteurs/${id}?pref=${state.pref}`);
  state.secteurId = id;
  if (location.hash !== '#/secteur/' + encodeURIComponent(id)) location.hash = '#/secteur/' + encodeURIComponent(id);
  state.precedent = { type: 'sector', id };
  show('sector');
  el.chips.textContent = '';
  el.results.textContent = '';

  const head = document.createElement('div');
  head.className = 'cat-header';
  const retour = document.createElement('button');
  retour.className = 'retour';
  retour.type = 'button';
  retour.textContent = '← Toutes les catégories';
  retour.addEventListener('click', renderHome);
  const titre = document.createElement('h2');
  titre.textContent = `${s.num} · ${s.nom}`;
  head.append(retour, titre);
  if (s.note) {
    const note = document.createElement('p');
    note.className = 'cat-note';
    note.textContent = s.note;
    head.appendChild(note);
  }
  el.results.appendChild(head);

  const cards = [];
  if (s.sous_categories.length > 0) {
    const sous = document.createElement('div');
    sous.className = 'sous-cats';
    const label = document.createElement('span');
    label.className = 'sous-cats-label';
    label.textContent = 'Sous-catégories :';
    sous.appendChild(label);
    const tous = document.createElement('button');
    tous.type = 'button';
    tous.className = 'chip chip-active';
    tous.textContent = 'Toutes';
    tous.addEventListener('click', () => filtrerSousCat(null, tous));
    sous.appendChild(tous);
    for (const sc of s.sous_categories) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.textContent = sc;
      chip.addEventListener('click', () => filtrerSousCat(sc, chip));
      sous.appendChild(chip);
    }
    el.results.appendChild(sous);
  }

  const titreMarques = document.createElement('h3');
  titreMarques.className = 'cat-sous-titre';
  el.results.appendChild(titreMarques);

  const liste = document.createElement('div');
  liste.className = 'results';
  let masq = 0;
  for (const g of s.groupes) {
    const c = carteGroupe(g);
    c.dataset.sousCat = g.sous_categorie || '';
    c.dataset.recommande = g.recommande ? '1' : '0';
    if (state.pref !== 'all' && !g.recommande) {
      masq++;
      c.style.display = 'none';
      c.classList.add('carte-grisee');
    }
    cards.push(c);
    liste.appendChild(c);
  }
  el.results.appendChild(liste);

  function majTitre(sc) {
    let aff = 0;
    for (const c of cards) {
      if (c.style.display !== 'none' && (!sc || c.dataset.sousCat === sc)) aff++;
    }
    titreMarques.textContent = `Marques (${aff} affichée${aff > 1 ? 's' : ''}${masq > 0 ? `, ${masq} masquée${masq > 1 ? 's' : ''} par votre préférence` : ''})`;
    let vide = el.results.querySelector('.vide-filtre');
    if (aff === 0) {
      if (!vide) {
        vide = document.createElement('p');
        vide.className = 'vide vide-filtre';
        el.results.appendChild(vide);
      }
      vide.textContent = masq > 0
        ? `Aucune marque recommandée dans cette sélection avec votre préférence (${masq} masquée${masq > 1 ? 's' : ''} au total). Passez en « Tout afficher » pour les voir.`
        : 'Aucune marque dans cette catégorie.';
    } else if (vide) {
      vide.remove();
    }
  }

  function filtrerSousCat(sc, chip) {
    for (const c of cards) {
      const match = !sc || c.dataset.sousCat === sc;
      const show = match && (sc || c.dataset.recommande === '1' || state.pref === 'all');
      c.style.display = show ? '' : 'none';
      c.classList.toggle('carte-grisee', show && c.dataset.recommande !== '1');
    }
    for (const b of el.results.querySelectorAll('.sous-cats .chip')) b.classList.remove('chip-active');
    if (chip) chip.classList.add('chip-active');
    majTitre(sc);
  }
  filtrerSousCat(null, el.results.querySelector('.sous-cats .chip'));
  window.scrollTo({ top: 0 });
}

function renderResults(data, q) {
  el.chips.textContent = '';
  el.results.textContent = '';
  state.precedent = { type: 'search', q };
  show('results');
  for (const s of data.secteurs) {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.type = 'button';
    chip.textContent = `${s.num} · ${s.nom} (${s.nbGroupes})`;
    chip.addEventListener('click', () => showSecteur(s.id));
    el.chips.appendChild(chip);
  }
  const entete = document.createElement('div');
  entete.className = 'res-entete';
  const titre = document.createElement('h2');
  titre.className = 'home-titre';
  titre.textContent = `Résultats pour « ${data.corrige || q} »`;
  const resume = document.createElement('p');
  resume.className = 'res-resume';
  const n = data.groupes.length;
  resume.textContent = `${n} marque${n > 1 ? 's' : ''} correspond${n > 1 ? 'ent' : ''} à votre préférence` +
    (data.masquees > 0 ? ` · ${data.masquees} hors préférence, listée${data.masquees > 1 ? 's' : ''} plus bas` : '');
  entete.append(titre, resume);
  if (data.corrige) {
    const c = document.createElement('p');
    c.className = 'res-corrige';
    c.textContent = `Aucun résultat pour « ${q} » : nous avons cherché « ${data.corrige} ».`;
    entete.appendChild(c);
  }
  el.results.appendChild(entete);

  if (n === 0 && data.masquees === 0) {
    const p = document.createElement('p');
    p.className = 'vide';
    p.textContent = `Aucun résultat pour « ${q} ».`;
    el.results.appendChild(p);
  }

  // Regroupement par secteur quand les résultats en couvrent plusieurs (« smartphone » : fabricants, opérateurs…)
  const groupes = new Map();
  for (const g of data.groupes) {
    const cle = g.secteurNom || '';
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle).push(g);
  }
  const titrer = groupes.size > 1 && n >= 4;
  for (const [secteurNom, liste] of groupes) {
    if (titrer) {
      const h = document.createElement('h3');
      h.className = 'res-groupe-titre';
      h.textContent = secteurNom;
      el.results.appendChild(h);
    }
    const grille = document.createElement('div');
    grille.className = 'grille-cartes';
    for (const g of liste) grille.appendChild(carteGroupe(g));
    el.results.appendChild(grille);
  }

  if (data.masquees > 0) el.results.appendChild(blocHorsPref(data));
}

/** Les marques qui correspondent mais sortent de la préférence : affichées pour information, sans changer de préférence. */
function blocHorsPref(data) {
  const sec = document.createElement('section');
  sec.className = 'hors-pref';
  sec.setAttribute('aria-labelledby', 'hors-pref-titre');
  const tete = document.createElement('div');
  tete.className = 'hors-pref-tete';
  const h = document.createElement('h2');
  h.id = 'hors-pref-titre';
  h.textContent = `Hors de votre préférence (${data.masquees})`;
  const note = document.createElement('span');
  note.textContent = 'Affichées pour information, sans changer votre préférence';
  tete.append(h, note);
  sec.appendChild(tete);
  const liste = document.createElement('div');
  liste.className = 'hors-pref-liste';
  for (const g of data.horsPref || []) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `hors-pref-item st-${g.statut}`;
    b.appendChild(picto(g.statut, 20));
    const nom = document.createElement('span');
    nom.className = 'hors-pref-nom';
    nom.textContent = g.groupe;
    const st = document.createElement('span');
    st.className = 'hors-pref-statut';
    st.textContent = g.siege_pays && g.siege_pays !== '??' ? `${g.statutLabel} · ${g.siege_pays}` : g.statutLabel;
    b.append(nom, st);
    b.addEventListener('click', () => showGroupe(g.id));
    liste.appendChild(b);
  }
  sec.appendChild(liste);
  if ((data.horsPref || []).length < data.masquees) {
    const tout = document.createElement('button');
    tout.type = 'button';
    tout.className = 'chip';
    tout.textContent = `Voir les ${data.masquees} avec « Tout »`;
    tout.addEventListener('click', () => changerPref('all'));
    sec.appendChild(tout);
  }
  return sec;
}

function ligneDtDd(dl, dtText, ddNode) {
  const dt = document.createElement('dt');
  dt.textContent = dtText;
  const dd = document.createElement('dd');
  if (typeof ddNode === 'string') dd.textContent = ddNode;
  else dd.appendChild(ddNode);
  dl.append(dt, dd);
}

function listeSources(container, sourcesResolues) {
  if (!sourcesResolues || sourcesResolues.length === 0) return;
  const h = document.createElement('h3');
  h.textContent = 'Sources';
  container.appendChild(h);
  const ol = document.createElement('ol');
  ol.className = 'sources';
  for (const s of sourcesResolues) {
    const li = document.createElement('li');
    li.id = `src-${s.num}`;
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = `[${s.num}] `;
    li.appendChild(num);
    const texte = s.texte ?? 'voir document source (section Sources du PDF v4)';
    const m = texte.match(/(https?:\/\/[^\s]+)/);
    if (m) {
      const a = document.createElement('a');
      a.href = m[1];
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = m[1];
      li.append(document.createTextNode(texte.slice(0, m.index)), a, document.createTextNode(texte.slice(m.index + m[1].length)));
    } else {
      li.appendChild(document.createTextNode(texte));
    }
    ol.appendChild(li);
  }
  container.appendChild(ol);
}

async function showGroupe(id) {
  const g = await api(`/api/groupes/${id}?pref=${state.pref}`);
  if (location.hash !== '#/marque/' + encodeURIComponent(id)) location.hash = '#/marque/' + encodeURIComponent(id);
  openDetail();
  el.detail.innerHTML = '';

  // En-tête : logo ou initiale, nom, secteur
  const head = document.createElement('div');
  head.className = 'fiche-head';
  head.appendChild(boutonFavori(g.id));
  if (g.aCompleter) {
    const ac = document.createElement('span');
    ac.className = 'badge-completer';
    ac.textContent = '⚠ ' + t('aCompleter', 'Fiche en cours de sourcing — aidez-nous via « Signaler une erreur »');
    el.detail.appendChild(ac);
  }
  const av = document.createElement('span');
  av.className = 'carte-avatar fiche-avatar';
  av.textContent = (g.groupe || '?').trim().charAt(0).toUpperCase();
  if (g.logo && !g.logo.startsWith('data:')) {
    const img = document.createElement('img');
    img.src = g.logo;
    img.alt = `Logo ${g.groupe}`;
    img.onerror = () => { av.textContent = (g.groupe || '?').trim().charAt(0).toUpperCase(); };
    av.textContent = '';
    av.appendChild(img);
  }
  const titres = document.createElement('div');
  const h = document.createElement('h2');
  h.id = 'detail-titre';
  h.textContent = g.groupe;
  const sous = document.createElement('p');
  sous.className = 'fiche-sous';
  sous.textContent = g.secteur.nom;
  titres.append(h, sous);
  head.append(av, titres);
  el.detail.appendChild(head);

  // Bandeau de statut : pictogramme, libellé, explication tirée de grille.json
  const st = statutMeta(g.statut);
  const bandeau = document.createElement('div');
  bandeau.className = `fiche-statut st-${g.statut}`;
  bandeau.appendChild(picto(g.statut, 32));
  const bt = document.createElement('div');
  const bl = document.createElement('p');
  bl.className = 'fiche-statut-libelle';
  bl.textContent = g.statutLabel;
  const bd = document.createElement('p');
  bd.className = 'fiche-statut-desc';
  bd.textContent = st.description || '';
  bt.append(bl, bd);
  bandeau.appendChild(bt);
  el.detail.appendChild(bandeau);

  // En bref
  const hb = document.createElement('h3');
  hb.textContent = 'En bref';
  const dl = document.createElement('dl');
  dl.className = 'en-bref-v2';
  ligneDtDd(dl, 'Contrôle', g.siege);
  ligneDtDd(dl, 'Production connue', g.lieux_production.length ? g.lieux_production.join(', ') : 'Non renseignée');
  ligneDtDd(dl, 'Marques', g.marques.join(', '));
  ligneDtDd(dl, 'Sources', g.sources.length ? `${g.sources.length} source${g.sources.length > 1 ? 's' : ''} (en bas de fiche)` : 'Aucune source pour l’instant');
  const md = state.meta?.meta;
  if (md?.dateDonnees) ligneDtDd(dl, 'Données', `${md.versionDonnees ? md.versionDonnees + ' du ' : ''}${md.dateDonnees}`);
  el.detail.append(hb, dl);

  if (g.produitsOff?.length) {
    const hOff = document.createElement('h3');
    hOff.textContent = 'Notes Open Food Facts';
    const noteOff = document.createElement('p');
    noteOff.className = 'alt-note';
    noteOff.textContent = 'Les notes Nutri-Score, Green-Score et NOVA appartiennent à chaque produit, pas à la marque. Ouvrez une fiche produit pour les consulter.';
    const listeOff = document.createElement('div');
    listeOff.className = 'alt-grille';
    for (const produit of g.produitsOff) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'alt-carte off-produit';
      const texte = document.createElement('span');
      texte.className = 'alt-texte';
      const nom = document.createElement('strong');
      nom.textContent = produit.nom;
      const lien = document.createElement('span');
      lien.textContent = 'Voir la fiche et les notes OFF →';
      texte.append(nom, lien);
      button.appendChild(texte);
      button.addEventListener('click', () => showProduit(produit.id));
      listeOff.appendChild(button);
    }
    el.detail.append(hOff, noteOff, listeOff);
    if (g.nbProduitsOff > g.produitsOff.length) {
      const suite = document.createElement('p');
      suite.className = 'alt-note';
      suite.textContent = `${g.produitsOff.length} produits affichés sur ${g.nbProduitsOff} avec une fiche OFF.`;
      el.detail.appendChild(suite);
    }
  }

  // Alternatives européennes, pour une marque hors préférence
  if (!g.recommande && g.secteur?.id) {
    try {
      const sec = await api(`/api/secteurs/${g.secteur.id}?pref=${state.pref}`);
      const proches = new Set((g.aliases || []).map((a) => a.toLowerCase()));
      const visees = sousCatsVisees(g, sec.sous_categories || []);
      const alts = (sec.groupes ?? [])
        .filter((x) => x.recommande && x.id !== g.id)
        .map((x) => ({
          x,
          score: (x.aliases || []).filter((a) => proches.has(a.toLowerCase())).length + ([...sousCatsVisees(x, sec.sous_categories || [])].some((v) => visees.has(v)) ? 3 : 0),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 4);
      if (alts.length > 0 && alts[0].score > 0) {
        const ha = document.createElement('h3');
        ha.textContent = 'Alternatives européennes';
        const list = document.createElement('div');
        list.className = 'alt-grille';
        for (const { x, score } of alts) {
          if (score === 0) continue;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `alt-carte st-${x.statut}`;
          const t = document.createElement('span');
          t.className = 'carte-tuile petite';
          t.appendChild(picto(x.statut, 20));
          const txt = document.createElement('span');
          txt.className = 'alt-texte';
          const nm = document.createElement('strong');
          nm.textContent = x.groupe;
          const sb = document.createElement('span');
          sb.textContent = `${x.statutLabel} · contrôle ${x.siege}`;
          txt.append(nm, sb);
          b.append(t, txt);
          b.addEventListener('click', () => showGroupe(x.id));
          list.appendChild(b);
        }
        const note = document.createElement('p');
        note.className = 'alt-note';
        note.textContent = 'Marques recommandées avec votre préférence, dans la même catégorie de produits.';
        el.detail.append(ha, list, note);
      }
    } catch {}
  }

  // Histoire (seulement si elle n'est pas un doublon du commentaire)
  if (g.histoire) {
    const hh = document.createElement('h3');
    hh.textContent = 'Histoire et positionnement';
    const p = document.createElement('p');
    p.className = 'fiche-histoire';
    p.textContent = g.histoire;
    el.detail.append(hh, p);
  }

  // Détention : les renvois [12] deviennent des liens vers la liste des sources
  if (g.commentaire) {
    const hc = document.createElement('h3');
    hc.textContent = 'Détention et contrôle';
    const p = document.createElement('p');
    p.className = 'fiche-texte';
    const morceaux = g.commentaire.split(/\s*\[(\d+(?:\s*,\s*\d+)*)\]/);
    morceaux.forEach((m, i) => {
      if (i % 2 === 0) {
        if (m) p.appendChild(document.createTextNode(m));
      } else {
        for (const num of m.split(',').map((x) => x.trim()).filter(Boolean)) {
          const sup = document.createElement('sup');
          const a = document.createElement('a');
          a.href = `#src-${num}`;
          a.textContent = num;
          a.addEventListener('click', (e) => {
            e.preventDefault();
            el.detail.querySelector(`#src-${CSS.escape(num)}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          });
          sup.appendChild(a);
          p.appendChild(sup);
        }
      }
    });
    el.detail.append(hc, p);
  }

  const liens = document.createElement('div');
  liens.className = 'fiche-liens';
  if (g.site) {
    const a = document.createElement('a');
    a.className = 'lien-externe';
    a.href = g.site;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = `Site officiel (${g.site.replace(/^https?:\/\/(www\.)?/, '')})`;
    liens.appendChild(a);
  }
  if (g.openfoodfacts) {
    const a = document.createElement('a');
    a.className = 'lien-externe';
    a.href = g.openfoodfacts;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'Voir sur Open Food Facts';
    liens.appendChild(a);
  }
  if (liens.childNodes.length) el.detail.appendChild(liens);

  const ficheActions = document.createElement('div');
  ficheActions.className = 'fiche-liens';
  const share = document.createElement('button');
  share.type = 'button';
  share.className = 'chip';
  share.textContent = 'Copier le lien de la fiche';
  share.addEventListener('click', async () => {
    const url = location.origin + '/marque/' + encodeURIComponent(g.id);
    try { await navigator.clipboard.writeText(url); showNetBanner('Lien copié dans le presse-papiers'); }
    catch { showNetBanner(url); }
  });
  const sigBtn = document.createElement('button');
  sigBtn.type = 'button';
  sigBtn.className = 'chip';
  sigBtn.textContent = 'Signaler une erreur sur cette fiche';
  ficheActions.append(share, sigBtn);
  el.detail.appendChild(ficheActions);

  const form = document.createElement('form');
  form.className = 'contestation-form hidden';
  const ta = document.createElement('textarea');
  ta.rows = 3;
  ta.required = true;
  ta.minLength = 10;
  ta.placeholder = 'Décrivez l’erreur constatée (source, date, capture…)';
  const mail = document.createElement('input');
  mail.type = 'email';
  mail.placeholder = 'Votre e-mail (facultatif, pour la réponse)';
  const row = document.createElement('div');
  row.className = 'row';
  const send = document.createElement('button');
  send.type = 'submit';
  send.className = 'chip chip-active';
  send.textContent = 'Envoyer le signalement';
  const msg = document.createElement('span');
  msg.className = 'cat-note';
  row.append(send, msg);
  form.append(ta, mail, row);
  sigBtn.addEventListener('click', () => {
    form.classList.toggle('hidden');
    if (!form.classList.contains('hidden')) ta.focus();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = 'Envoi…';
    try {
      const r = await fetch('/api/contestations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gid: g.id, page: location.href, message: ta.value, email: mail.value }),
      });
      beacon('contestation');
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || ('Erreur ' + r.status));
      msg.textContent = 'Merci, signalement enregistré.';
      form.reset();
      setTimeout(() => form.classList.add('hidden'), 2500);
    } catch (err) {
      msg.textContent = err.message;
    }
  });
  el.detail.appendChild(form);

  if (g.certifications.length > 0) {
    const hc = document.createElement('h3');
    hc.textContent = 'Certifications';
    const ul = document.createElement('ul');
    for (const c of g.certifications) {
      const li = document.createElement('li');
      li.textContent = c;
      ul.appendChild(li);
    }
    el.detail.append(hc, ul);
  }

  listeSources(el.detail, g.sourcesResolues);
  el.detailModal.querySelector('.detail-card').scrollTop = 0;
}

async function showProduit(id) {
  const data = await api(`/api/produits/${id}?pref=${state.pref}`);
  const p = data.produit;
  const g = data.groupe;
  const hash = '#/produit/' + encodeURIComponent(id);
  if (location.hash !== hash) history.pushState(null, '', hash);
  openDetail();
  el.detail.innerHTML = '';

  const retour = document.createElement('button');
  retour.className = 'retour';
  retour.type = 'button';
  retour.textContent = '← Retour';
  retour.addEventListener('click', () => {
    const prec = state.precedent;
    closeDetail();
    if (!prec || prec.type === 'home') renderHome();
    else if (prec.type === 'sector') showSecteur(prec.id);
    else {
      setSearchValue(prec.q);
      runSearch();
    }
  });
  el.detail.appendChild(retour);

  const h = document.createElement('h2');
  h.id = 'detail-titre';
  h.textContent = p.nom;
  el.detail.appendChild(h);
  const badges = document.createElement('div');
  badges.style.display = 'flex';
  badges.style.gap = '8px';
  badges.appendChild(badge(g.statutLabel, g.statutCouleur));
  el.detail.appendChild(badges);

  const dl = document.createElement('dl');
  ligneDtDd(dl, 'Groupe / marque', `${g.groupe} (${g.marques.join(', ')})`);
  ligneDtDd(dl, 'Secteur', `${data.secteur.num} · ${data.secteur.nom}`);
  ligneDtDd(dl, 'Assemblage', p.assemblage ?? 'À vérifier sur la fiche produit / étiquette');
  ligneDtDd(dl, 'Origine des pièces', p.origine_pieces ?? 'Non précisée dans la grille');
  el.detail.appendChild(dl);

  if (p.openfoodfacts) {
    const a = document.createElement('a');
    a.className = 'lien-externe';
    a.href = p.openfoodfacts;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'Voir le produit sur Open Food Facts ↗';
    el.detail.appendChild(a);

    const hOff = document.createElement('h3');
    hOff.textContent = 'Données Open Food Facts';
    el.detail.appendChild(hOff);
    const box = document.createElement('div');
    box.className = 'off-box';
    box.textContent = 'Chargement des données Open Food Facts…';
    el.detail.appendChild(box);
    fetch(`/api/produits/${p.id}/off`)
      .then((r) => r.json())
      .then((off) => {
        box.textContent = '';
        if (!off || !off.disponible) {
          box.textContent = 'Données Open Food Facts indisponibles pour ce produit.';
          return;
        }
        if (off.image) {
          const img = document.createElement('img');
          img.className = 'off-img';
          img.src = off.image;
          img.alt = off.nom || p.nom;
          box.appendChild(img);
        }
        const scores = document.createElement('div');
        scores.className = 'off-scores';
        const mk = (label, grade) => {
          if (!grade) return;
          const b = document.createElement('span');
          b.className = `off-score off-${String(grade).toLowerCase()}`;
          b.textContent = `${label} ${String(grade).toUpperCase()}`;
          scores.appendChild(b);
        };
        mk('Nutri-Score', off.nutriscore);
        mk('Green-Score', off.green);
        if (off.nova) {
          const b = document.createElement('span');
          b.className = 'off-score off-nova';
          b.textContent = `NOVA ${off.nova}`;
          scores.appendChild(b);
        }
        if (scores.childNodes.length) box.appendChild(scores);
        const dlOff = document.createElement('dl');
        if (off.marques) ligneDtDd(dlOff, 'Marques (OFF)', off.marques);
        if (off.quantite) ligneDtDd(dlOff, 'Quantité', off.quantite);
        if (off.origines) ligneDtDd(dlOff, 'Origine des ingrédients', off.origines);
        if (off.fabrication) ligneDtDd(dlOff, 'Lieu de fabrication', off.fabrication);
        if (off.emballage) ligneDtDd(dlOff, 'Emballage', off.emballage);
        if (off.pays) ligneDtDd(dlOff, 'Pays de vente', off.pays);
        if (off.allergenes && off.allergenes.length) ligneDtDd(dlOff, 'Allergènes', off.allergenes.join(', '));
        if (off.labels && off.labels.length) ligneDtDd(dlOff, 'Labels (OFF)', off.labels.map((l) => l.replace(/^en:/, '')).join(', '));
        if (dlOff.childNodes.length) box.appendChild(dlOff);
        if (off.ingredients) {
          const hi = document.createElement('h4');
          hi.textContent = 'Ingrédients';
          const pi = document.createElement('p');
          pi.className = 'off-ingredients';
          pi.textContent = off.ingredients;
          box.append(hi, pi);
        }
      })
      .catch(() => {
        box.textContent = 'Données Open Food Facts indisponibles pour le moment.';
      });
  }

  if (p.certifications.length > 0) {
    const h = document.createElement('h3');
    h.textContent = 'Certifications';
    const ul = document.createElement('ul');
    for (const c of p.certifications) {
      const li = document.createElement('li');
      li.textContent = c;
      ul.appendChild(li);
    }
    el.detail.append(h, ul);
  }

  if (p.note) {
    const h = document.createElement('h3');
    h.textContent = 'Note';
    const par = document.createElement('p');
    par.style.fontSize = '0.9rem';
    par.textContent = p.note;
    el.detail.append(h, par);
  }

  listeSources(el.detail, data.sourcesResolues);
  el.detailModal.querySelector('.detail-card').scrollTop = 0;
}

let searchTimer;
el.search.addEventListener('input', () => {
  renderLocalKeywords();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(runSearch, 250);
});

const normLocal = (t) =>
  (t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function renderLocalKeywords() {
  const q = normLocal(el.search.value.trim());
  if (q.length < 2 || state.vocab.length === 0) {
    return;
  }
  let mots = state.vocab
    .filter((m) => m.includes(q))
    .sort((a, b) => (a.startsWith(q) ? 0 : 1) - (b.startsWith(q) ? 0 : 1) || a.length - b.length)
    .slice(0, 3);
  if (mots.length === 0 && q.length >= 3) {
    const dist = (a, b) => {
      const m = a.length, n = b.length;
      const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
      for (let j = 1; j <= n; j++) d[0][j] = j;
      for (let i = 1; i <= m; i++)
        for (let j = 1; j <= n; j++)
          d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      return d[m][n];
    };
    const maxD = Math.max(2, Math.floor(q.length / 2));
    mots = state.vocab
      .map((m) => ({ m, d: dist(q, m) }))
      .filter((x) => x.d <= maxD)
      .sort((a, b) => a.d - b.d || a.m.length - b.m.length)
      .slice(0, 3)
      .map((x) => x.m);
  }
  if (mots.length === 0) return;
  let kwWrap = el.suggestions.querySelector('.sug-kws');
  if (!kwWrap) {
    kwWrap = document.createElement('div');
    kwWrap.className = 'sug-kws';
    el.suggestions.prepend(kwWrap);
  }
  kwWrap.textContent = '';
  const lab = document.createElement('span');
  lab.className = 'sug-kws-label';
  lab.textContent = 'Mots-clés';
  kwWrap.appendChild(lab);
  for (const m of mots) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sug-kw';
    b.textContent = m;
    b.addEventListener('click', () => {
      setSearchValue(m);
      hideSuggestions();
      runSearch();
    });
    kwWrap.appendChild(b);
  }
  el.suggestions.classList.remove('hidden');
}

el.search.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    clearTimeout(searchTimer);
    hideSuggestions();
    runSearch(true);
  }
});

el.search.addEventListener('focus', () => {
  if (el.search.value.trim().length >= 2) runSearch();
});
el.search.addEventListener('blur', () => setTimeout(hideSuggestions, 150));

/* Synchronisation barre de recherche mobile (fixe en bas) <-> champ principal */
if (el.mobileSearch) {
  el.mobileSearch.addEventListener('input', () => {
    el.search.value = el.mobileSearch.value;
    el.search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  el.mobileSearch.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      el.search.value = el.mobileSearch.value;
      clearTimeout(searchTimer);
      hideSuggestions();
      runSearch(true);
      el.mobileSearch.blur();
    }
  });
  el.search.addEventListener('input', () => {
    if (el.mobileSearch.value !== el.search.value) el.mobileSearch.value = el.search.value;
  });
}

const searchClientCache = new Map();
let searchSeq = 0;
async function runSearch(fromEnter) {
  beacon('recherche');
  const q = el.search.value.trim();
  if (!q) {
    hideSuggestions();
    renderHome();
    return;
  }
  const seq = ++searchSeq;
  const key = `${state.pref}|${q}`;
  let data = searchClientCache.get(key);
  if (!data) {
    data = await api(`/api/search?q=${encodeURIComponent(q)}&pref=${state.pref}`);
    if (location.hash !== '#/recherche?q=' + encodeURIComponent(q)) location.hash = '#/recherche?q=' + encodeURIComponent(q);
    if (seq !== searchSeq) return;
    if (searchClientCache.size > 100) searchClientCache.clear();
    searchClientCache.set(key, data);
  }
  if (seq !== searchSeq) return;
  if (!fromEnter) renderSuggestions(data, q);
  renderResults(data, q);
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideSuggestions();
});

function hideSuggestions() {
  el.suggestions.classList.add('hidden');
  el.suggestions.textContent = '';
}

function renderSuggestions(data, q) {
  if (q.length < 2) {
    hideSuggestions();
    return;
  }
  el.suggestions.textContent = '';
  const MAX_SUG = 5;
  const mots = (data.mots || []).slice(0, 3);
  if (mots.length > 0) {
    const kwWrap = document.createElement('div');
    kwWrap.className = 'sug-kws';
    const lab = document.createElement('span');
    lab.className = 'sug-kws-label';
    lab.textContent = 'Mots-clés';
    kwWrap.appendChild(lab);
    for (const m of mots) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sug-kw';
      b.textContent = m;
      b.addEventListener('click', () => {
        setSearchValue(m);
        hideSuggestions();
        runSearch();
      });
      kwWrap.appendChild(b);
    }
    el.suggestions.appendChild(kwWrap);
  }
  const items = [];
  for (const g of (data.groupes || []).slice(0, 5)) {
    items.push({ kind: 'marque', label: g.groupe, sub: g.marques.slice(0, 3).join(', '), run: () => showGroupe(g.id) });
  }
  for (const sc of (data.secteurs || []).slice(0, 3)) {
    items.push({ kind: 'secteur', label: `${sc.num} · ${sc.nom}`, sub: `${sc.nbGroupes} marques`, run: () => showSecteur(sc.id) });
  }
  const itemsAffiches = items.slice(0, Math.max(0, MAX_SUG - mots.length));
  if (itemsAffiches.length === 0 && mots.length === 0) {
    hideSuggestions();
    return;
  }
  for (const it of itemsAffiches) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sug-item';
    const tag = document.createElement('span');
    tag.className = 'sug-kind';
    tag.textContent = it.kind === 'produit' ? 'Produit' : it.kind === 'marque' ? 'Marque' : 'Catégorie';
    const label = document.createElement('span');
    label.className = 'sug-label';
    label.textContent = it.label;
    const sub = document.createElement('span');
    sub.className = 'sug-sub';
    sub.textContent = it.sub;
    b.append(tag, label, sub);
    b.addEventListener('click', () => {
      hideSuggestions();
      it.run();
    });
    el.suggestions.appendChild(b);
  }
  if (data.horsPref && data.horsPref.length > 0) {
    const hors = document.createElement('div');
    hors.className = 'sug-hors';
    const lab = document.createElement('span');
    lab.className = 'sug-hors-label';
    lab.textContent = `Hors de votre préférence (${data.masquees})`;
    hors.appendChild(lab);
    for (const h of data.horsPref) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sug-item hors';
      const label = document.createElement('span');
      label.className = 'sug-label';
      label.textContent = h.groupe;
      b.append(badge(h.statutLabel, h.statutCouleur), label);
      b.addEventListener('click', () => {
        hideSuggestions();
        showGroupe(h.id);
      });
      hors.appendChild(b);
    }
    el.suggestions.appendChild(hors);
  }
  const all = document.createElement('button');
  all.type = 'button';
  all.className = 'sug-item sug-all';
  all.textContent = `Voir tous les résultats pour « ${q} »`;
  all.addEventListener('click', () => {
    hideSuggestions();
    runSearch();
  });
  el.suggestions.appendChild(all);
  el.suggestions.classList.remove('hidden');
}

el.pref.addEventListener('change', () => changerPref(el.pref.value));


el.logoHome.addEventListener('click', (e) => {
  e.preventDefault();
  location.hash = '#/';
  renderHome();
});

function routeFromHash() {
  const h = location.hash || '#/';
  const m = h.match(/^#\/marque\/(.+)$/);
  if (m) {
    showGroupe(decodeURIComponent(m[1]));
    return;
  }
  const mp = h.match(/^#\/produit\/(.+)$/);
  if (mp) {
    showProduit(decodeURIComponent(mp[1]));
    return;
  }
  const ms = h.match(/^#\/secteur\/(.+)$/);
  if (ms) {
    showSecteur(decodeURIComponent(ms[1]));
    return;
  }
  const mq = h.match(/^#\/recherche\?q=(.*)$/);
  if (mq) {
    setSearchValue(decodeURIComponent(mq[1]));
    runSearch();
    return;
  }
  if (h === '#/catalogue') {
    showCatalogue(true);
    return;
  }
  if (h === '#/verifier') {
    showVerifier();
    return;
  }
  if (h === '#/favoris') {
    showFavoris();
    return;
  }
  if (h === '#/comparer') {
    showComparer();
    return;
  }
  renderHome();
}
window.addEventListener('hashchange', routeFromHash);

document.querySelectorAll('[data-search-example]').forEach((button) => {
  button.addEventListener('click', () => {
    setSearchValue(button.dataset.searchExample || '');
    hideSuggestions();
    runSearch(true);
  });
});

el.btnCatalogue.addEventListener('click', () => showCatalogue(true));
el.catalogueRetour.addEventListener('click', () => renderHome());
el.btnVerifier.addEventListener('click', () => { location.hash = '#/verifier'; });
el.verifierRetour.addEventListener('click', () => renderHome());

function showVerifier() {
  state.precedent = { type: 'home' };
  show('verifier');
  window.scrollTo({ top: 0 });
}

function ligneVerif(l) {
  const row = document.createElement('div');
  row.className = 'verif-ligne ' + (l.trouve ? 'verif-ok' : 'verif-ko');
  const head = document.createElement('div');
  head.className = 'verif-head';
  const q = document.createElement('strong');
  q.textContent = l.texte;
  head.appendChild(q);
  if (l.corrige && l.corrige !== l.texte.toLowerCase()) {
    const c = document.createElement('span');
    c.className = 'cat-note';
    c.textContent = ` → « ${l.corrige} »`;
    head.appendChild(c);
  }
  row.appendChild(head);
  if (l.horsPrefUniquement) {
    const p = document.createElement('p');
    p.className = 'cat-note';
    p.textContent = 'Présent dans la base, mais hors de votre préférence actuelle.';
    row.appendChild(p);
  }
  if (l.trouve && l.top.length) {
    for (const g of l.top) {
      const hit = document.createElement('div');
      hit.className = 'verif-hit st-' + g.statut;
      hit.style.setProperty('--st', `var(--st-${g.statut})`);
      const badge = document.createElement('span');
      badge.className = 'badge st-' + g.statut;
      badge.appendChild(picto(g.statut, 16));
      const bl = document.createElement('span');
      bl.textContent = g.statutLabel || statutMeta(g.statut).label;
      badge.appendChild(bl);
      const nom = document.createElement('span');
      nom.className = 'verif-nom';
      nom.textContent = g.groupe;
      const ctrl = document.createElement('span');
      ctrl.className = 'cat-note';
      ctrl.textContent = `contrôlé depuis ${PAYS[g.siege_pays] || g.siege_pays}`;
      const voir = document.createElement('button');
      voir.type = 'button';
      voir.className = 'chip';
      voir.textContent = 'Voir la fiche →';
      voir.addEventListener('click', () => { location.hash = '#/marque/' + encodeURIComponent(g.id); });
      hit.append(badge, nom, ctrl, voir);
      row.appendChild(hit);
    }
    if (l.alternatives.length) {
      const alt = document.createElement('p');
      alt.className = 'cat-note';
      alt.textContent = 'Hors de votre préférence : ' + l.alternatives.map((g) => g.groupe).join(', ');
      row.appendChild(alt);
    }
  } else {
    const p = document.createElement('p');
    p.className = 'cat-note';
    p.textContent = 'Non référencé dans la base.';
    row.appendChild(p);
  }
  return row;
}

el.verifierForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.verifierMsg.textContent = '';
  el.verifierResults.textContent = '';
  const texte = el.verifierTexte.value;
  if (!texte.trim()) return;
  el.verifierMsg.textContent = 'Vérification en cours…';
  try {
    const res = await fetch(`/api/verifier?pref=${state.pref}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texte }),
    });
    beacon('verif');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
    el.verifierCount.textContent = `${data.total} ligne${data.total > 1 ? 's' : ''} · ${data.trouves} trouvée${data.trouves > 1 ? 's' : ''} dans la base`;
    for (const l of data.lignes) el.verifierResults.appendChild(ligneVerif(l));
    el.verifierMsg.textContent = '';
  } catch (err) {
    el.verifierMsg.textContent = err.message;
  }
});

function renderFiltresCatalogue() {
  el.catFiltresStatuts.textContent = '';
  const statuts = [{ id: '', label: 'Tous statuts' }, ...state.meta.statuts.filter((st) => st.id !== 'propose')];
  for (const st of statuts) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (state.catalogueFiltres.statut === st.id ? ' chip-active' : '');
    b.textContent = st.label;
    b.addEventListener('click', () => {
      state.catalogueFiltres.statut = st.id;
      state.catalogueFiltres.page = 0;
      showCatalogue();
    });
    el.catFiltresStatuts.appendChild(b);
  }
  el.catFiltresSecteurs.textContent = '';
  const tous = document.createElement('button');
  tous.type = 'button';
  tous.className = 'chip' + (state.catalogueFiltres.secteur === '' ? ' chip-active' : '');
  tous.textContent = 'Tous secteurs';
  tous.addEventListener('click', () => {
    state.catalogueFiltres.secteur = '';
    state.catalogueFiltres.page = 0;
    showCatalogue();
  });
  el.catFiltresSecteurs.appendChild(tous);
  for (const s of state.meta.secteurs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (state.catalogueFiltres.secteur === s.id ? ' chip-active' : '');
    b.textContent = `${s.num} · ${s.nom}`;
    b.addEventListener('click', () => {
      state.catalogueFiltres.secteur = s.id;
      state.catalogueFiltres.page = 0;
      showCatalogue();
    });
    el.catFiltresSecteurs.appendChild(b);
  }
}

async function showCatalogue(reset) {
  if (reset) {
    state.catalogueFiltres = { secteur: '', statut: '', page: 0 };
  }
  state.precedent = { type: 'home' };
  show('catalogue');
  renderFiltresCatalogue();
  const f = state.catalogueFiltres;
  const data = await api(`/api/catalogue?pref=${state.pref}&secteur=${f.secteur}&statut=${f.statut}&page=${f.page}`);
  if (f.page === 0) el.catalogueResults.textContent = '';
  el.catalogueCount.textContent = `${data.total} marque${data.total > 1 ? 's' : ''} référencée${data.total > 1 ? 's' : ''}`;
  for (const g of data.groupes) el.catalogueResults.appendChild(carteGroupe(g));
  const hasMore = (f.page + 1) * data.pageSize < data.total;
  el.cataloguePlus.hidden = !hasMore;
  el.cataloguePlus.textContent = `Charger plus (${el.catalogueResults.childElementCount}/${data.total})`;
  window.scrollTo({ top: 0 });
}

el.cataloguePlus.addEventListener('click', () => {
  state.catalogueFiltres.page++;
  showCatalogue(false);
});



el.favorisRetour.addEventListener('click', () => renderHome());
el.comparerRetour.addEventListener('click', () => { location.hash = '#/favoris'; });
el.btnComparer.addEventListener('click', () => { location.hash = '#/comparer'; });

function carteFavori(g) {
  const carte = carteGroupe(g);
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.className = 'compare-cb';
  cb.checked = state.compare.includes(g.id);
  cb.setAttribute('aria-label', 'Sélectionner pour comparer : ' + g.groupe);
  cb.addEventListener('click', (e) => e.stopPropagation());
  cb.addEventListener('change', () => {
    if (cb.checked && state.compare.length >= 3) { cb.checked = false; return; }
    const i = state.compare.indexOf(g.id);
    if (cb.checked && i === -1) state.compare.push(g.id);
    if (!cb.checked && i !== -1) state.compare.splice(i, 1);
    saveCompare();
    el.btnComparer.disabled = state.compare.length < 2;
    el.btnComparer.textContent = `Comparer la sélection (${state.compare.length}/3)`;
  });
  carte.appendChild(cb);
  return carte;
}

async function showFavoris() {
  state.precedent = { type: 'home' };
  show('favoris');
  el.favorisResults.textContent = '';
  el.btnComparer.disabled = state.compare.length < 2;
  el.btnComparer.textContent = `Comparer la sélection (${state.compare.length}/3)`;
  if (!state.favoris.length) {
    el.favorisCount.textContent = 'Aucun favori pour l’instant — cliquez sur ☆ sur une carte.';
    return;
  }
  el.favorisCount.textContent = `${state.favoris.length} favori${state.favoris.length > 1 ? 's' : ''}`;
  for (const id of state.favoris) {
    try {
      const g = await api('/api/groupes/' + encodeURIComponent(id) + '?pref=' + state.pref);
      el.favorisResults.appendChild(carteFavori(g));
    } catch {}
  }
  window.scrollTo({ top: 0 });
}

async function showComparer() {
  show('comparer');
  el.comparerTable.textContent = '';
  const ids = state.compare.slice(0, 3);
  el.comparerCount.textContent = ids.length + ' marque(s) comparée(s)';
  if (ids.length < 2) { el.comparerTable.textContent = 'Sélectionnez au moins 2 favoris.'; return; }
  const gs = [];
  for (const id of ids) { try { gs.push(await api('/api/groupes/' + encodeURIComponent(id) + '?pref=' + state.pref)); } catch {} }
  const lignes = [
    ['Statut', (g) => (g.statutLabel || g.statut)],
    ['Contrôle', (g) => g.siege + (g.siege_pays ? ' (' + (PAYS[g.siege_pays] || g.siege_pays) + ')' : '')],
    ['Secteur', (g) => g.secteur?.nom ?? ''],
    ['Marques', (g) => (g.marques || []).join(', ')],
    ['Production connue', (g) => (g.lieux_production && g.lieux_production.length ? g.lieux_production.join(', ') : 'Non renseignée')],
    ['Sources', (g) => String((g.sources || []).length)],
    ['Site', (g) => g.site || '—'],
  ];
  const table = document.createElement('table');
  table.className = 'table-compare';
  const trh = document.createElement('tr');
  trh.appendChild(document.createElement('th'));
  for (const g of gs) {
    const th = document.createElement('th');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'compare-titre';
    b.textContent = g.groupe;
    b.addEventListener('click', () => showGroupe(g.id));
    th.appendChild(b);
    trh.appendChild(th);
  }
  table.appendChild(trh);
  for (const [label, fn] of lignes) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.textContent = label;
    tr.appendChild(th);
    for (const g of gs) {
      const td = document.createElement('td');
      td.textContent = fn(g);
      tr.appendChild(td);
    }
    table.appendChild(tr);
  }
  el.comparerTable.appendChild(table);
  window.scrollTo({ top: 0 });
}

const scanBtn = document.createElement('button');
scanBtn.type = 'button';
scanBtn.className = 'chip';
scanBtn.id = 'barcode-scan';
scanBtn.textContent = 'Scanner avec la caméra';
scanBtn.addEventListener('click', () => { beacon('scan'); scannerCamera(); });
el.barcodeToggle.parentElement.appendChild(scanBtn);

el.barcodeToggle.addEventListener('click', () => {
  el.barcodeForm.classList.toggle('hidden');
  if (!el.barcodeForm.classList.contains('hidden')) el.barcodeInput.focus();
});
el.barcodeForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = el.barcodeInput.value.replace(/\D/g, '');
  if (code.length < 8) { el.barcodeResult.textContent = '8 chiffres minimum.'; return; }
  el.barcodeResult.textContent = 'Recherche sur Open Food Facts…';
  try {
    const d = await api('/api/off/barcode/' + code);
    if (!d.disponible) { el.barcodeResult.textContent = 'Produit introuvable sur Open Food Facts (code ' + code + ').'; return; }
    let htmlTxt = '';
    htmlTxt += '<strong>' + (d.nom || 'Produit') + '</strong>';
    if (d.marque) htmlTxt += ' — marque : <strong>' + d.marque + '</strong>';
    if (d.quantite) htmlTxt += ' (' + d.quantite + ')';
    const notes = [];
    if (d.nutriscore) notes.push('Nutri-Score ' + String(d.nutriscore).toUpperCase());
    if (d.ecoscore) notes.push('Eco-Score ' + String(d.ecoscore).toUpperCase());
    if (d.nova) notes.push('NOVA ' + d.nova);
    if (notes.length) htmlTxt += ' · ' + notes.join(' · ');
    if (d.groupeId) {
      const g = await api('/api/groupes/' + encodeURIComponent(d.groupeId) + '?pref=' + state.pref);
      htmlTxt += '<br>Marque référencée dans la base : <strong>' + g.groupe + '</strong> (' + (g.statutLabel || g.statut) + ', contrôle ' + g.siege + ') ';
      const voir = document.createElement('button');
      voir.type = 'button';
      voir.className = 'chip';
      voir.textContent = 'Voir la fiche →';
      voir.addEventListener('click', () => showGroupe(d.groupeId));
      el.barcodeResult.innerHTML = htmlTxt + '<br>';
      el.barcodeResult.appendChild(voir);
    } else {
      el.barcodeResult.innerHTML = htmlTxt + '<br><span class="cat-note">Marque non référencée dans la base pour l’instant.</span>';
    }
  } catch (err) {
    el.barcodeResult.textContent = err.message;
  }
});

function beacon(type) {
  try { navigator.sendBeacon('/api/stats', new Blob([JSON.stringify({ type })], { type: 'application/json' })); } catch {}
}
beacon('vue');

let zxingCharge = null;
async function chargerZXing() {
  if (window.ZXingReader) return window.ZXingReader;
  if (!zxingCharge) {
    zxingCharge = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = '/assets/zxing.min.js';
      sc.onload = () => res(window.ZXingReader);
      sc.onerror = () => rej(new Error('lib scanner indisponible'));
      document.head.appendChild(sc);
    });
  }
  return zxingCharge;
}

async function scannerCamera() {
  const zone = el.barcodeResult;
  zone.textContent = 'Ouverture de la caméra… (HTTPS requis)';
  let reader;
  try { reader = (await chargerZXing()).BrowserMultiFormatReader; } catch (e) { zone.textContent = e.message + ' — utilisez la saisie manuelle.'; return; }
  const box = document.createElement('div');
  box.className = 'scan-box';
  const video = document.createElement('video');
  video.setAttribute('playsinline', '');
  video.style.cssText = 'width:100%;max-width:420px;border-radius:12px;border:1px solid var(--bordure);background:#000';
  const fermer = document.createElement('button');
  fermer.type = 'button';
  fermer.className = 'chip';
  fermer.textContent = 'Fermer la caméra';
  box.append(video, fermer);
  zone.textContent = '';
  zone.appendChild(box);
  let stop = false;
  fermer.addEventListener('click', () => { stop = true; });
  try {
    const ctrl = await reader.decodeFromVideoDevice(undefined, video, (result) => {
      if (result && !stop) {
        stop = true;
        const code = result.getText().replace(/\D/g, '');
        el.barcodeInput.value = code;
        el.barcodeForm.requestSubmit();
      }
    });
    if ('stop' in ctrl) ctrl.stop(); else if (ctrl?.reset) ctrl.reset();
    fermer.addEventListener('click', () => { try { ctrl.stop(); } catch {} }, { once: true });
  } catch (e) {
    zone.textContent = 'Caméra indisponible (' + e.message + ') — saisie manuelle possible.';
    box.remove();
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

el.onboardingOk.addEventListener('click', () => {
  el.onboarding.classList.add('hidden');
  try { localStorage.setItem('ce-onboarding', '1'); } catch {}
});
el.footerAide.addEventListener('click', (e) => {
  e.preventDefault();
  el.onboarding.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

async function init() {
  state.meta = await api('/api/meta');
  if (!state.meta.preferences.some((p) => p.id === state.pref)) state.pref = 'ue';
  renderPrefSelect();
  renderTrust();
  try {
    const mc = await api('/api/mots-cles?all=1');
    state.vocab = mc.mots || [];
  } catch {}
  const lt = document.getElementById('lang-toggle');
  if (lt) lt.addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'fr' : 'en';
    try { localStorage.setItem('ce-lang', state.lang); } catch {}
    applyLang();
    routeFromHash();
  });
  applyLang();
  let vu = false;
  try { vu = localStorage.getItem('ce-onboarding') === '1'; } catch {}
  if (!vu && el.onboarding) el.onboarding.classList.remove('hidden');
  routeFromHash();
  const mPath = location.pathname.match(/^\/marque\/(.+)/);
  const mid = (window).__MARQUE_ID || (mPath ? decodeURIComponent(mPath[1]) : '');
  if (mid) showGroupe(mid);
}

init();
