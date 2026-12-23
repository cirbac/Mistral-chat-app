async function init() {
  const meta = await (await fetch('/api/meta')).json();
  document.getElementById('methode-texte').textContent = meta.methode?.texte || '';
  const crit = document.getElementById('methode-criteres');
  crit.textContent = '';
  for (const c of meta.methode?.criteres || []) {
    const li = document.createElement('li');
    li.innerHTML = '<span class="method-step-number" aria-hidden="true">✓</span><div></div>';
    li.querySelector('div').textContent = c;
    crit.appendChild(li);
  }
  const sg = document.getElementById('statuts-grid');
  for (const st of meta.statuts || []) {
    const card = document.createElement('div');
    card.className = 'statut-card';
    card.style.borderLeft = '4px solid ' + (st.couleur || '#888');
    const picto = document.createElement('span');
    picto.className = 'statut-picto';
    picto.style.color = st.couleur || '#888';
    picto.textContent = st.pictogramme || '●';
    const body = document.createElement('div');
    const h = document.createElement('strong');
    h.textContent = st.label;
    const p = document.createElement('p');
    p.textContent = st.description || '';
    body.append(h, p);
    card.append(picto, body);
    sg.appendChild(card);
  }
  const pg = document.getElementById('prefs-grid');
  for (const pr of meta.preferences || []) {
    const card = document.createElement('div');
    card.className = 'statut-card';
    const h = document.createElement('strong');
    h.textContent = pr.label;
    const p = document.createElement('p');
    p.textContent = pr.description || '';
    card.append(h, p);
    pg.appendChild(card);
  }
  const v = meta.meta?.versionDonnees || meta.meta?.version || '';
  const d = meta.meta?.dateDonnees || '';
  if (v || d) document.title = `Méthode (grille ${v}${d ? ' du ' + d : ''}) — Consommer européen`;
}
init();
