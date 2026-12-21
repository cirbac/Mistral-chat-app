import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function appliquerCorrectifs({ html, css, server }) {
  const corrections = [];
  let sortieHtml = html;
  let sortieCss = css;
  let sortieServer = server;

  const heroIsole = /<section class="hero">\s*<img class="hero-stars"([^>]*)\/>\s*<div class="hero-inner">\s*<div class="hero-copy">\s*<p class="hero-kicker">([^<]+)<\/p>/;
  const heroAbsolu = /\.hero-stars\s*\{[^}]*position:\s*absolute;[^}]*\}/;
  if (heroIsole.test(sortieHtml) || heroAbsolu.test(sortieCss)) {
    sortieHtml = sortieHtml.replace(heroIsole, (_correspondance, attributs, titre) => `<section class="hero">\n      <div class="hero-inner">\n        <div class="hero-copy">\n          <p class="hero-kicker"><img class="hero-stars"${attributs}/><span>${titre.trim()}</span></p>`);
    sortieCss = sortieCss.replace(heroAbsolu, `.hero-stars {
  position: static;
  width: 56px;
  height: 56px;
  flex: 0 0 auto;
  object-fit: contain;
  transform: none;
  image-rendering: pixelated;
  filter: drop-shadow(0 0 14px rgba(255, 210, 0, 0.3));
}`);
    sortieCss = sortieCss.replace(/@media \(max-width: 900px\)\s*\{\s*\.hero-stars\s*\{[^}]*\}\s*\}/, '@media (max-width: 900px) {\n  .hero-stars { width: 40px; height: 40px; }\n}');
    if (!/\.hero-kicker\s*\{[^}]*display:\s*flex/.test(sortieCss)) {
      sortieCss += '\n.hero-kicker { display: flex; align-items: center; gap: 12px; }\n';
    }
    corrections.push({ id: 'hero-sans-collision', fichiers: ['public/index.html', 'public/style.css'] });
  }

  if (!sortieServer.includes('const localLogo =') && sortieServer.includes('    if (!g.logo) {')) {
    sortieServer = sortieServer.replace('    if (!g.logo) {', `    if (g.logo && !/^(?:https?:|data:)/.test(g.logo)) {
      const localLogo = path.join(rootDir, 'public', g.logo.replace(/^\\/+/, ''));
      if (!existsSync(localLogo)) g.logo = undefined;
    }
    if (!g.logo) {`);
    corrections.push({ id: 'logo-local-existant', fichiers: ['src/server.ts'] });
  }

  const cibles = [
    ['cibles-hors-preference', /(\.hors-pref-item\s*\{[^}]*min-height:\s*)40px/],
    ['cibles-chips', /(\.chip\s*\{[^}]*min-height:\s*)40px/],
    ['cible-preference', /(\.topbar-pref select\s*\{[^}]*?)height:\s*34px;/],
  ];
  for (const [id, motif] of cibles) {
    if (motif.test(sortieCss)) {
      sortieCss = sortieCss.replace(motif, (_correspondance, prefixe) => id === 'cible-preference' ? `${prefixe}min-height: 44px;` : `${prefixe}44px`);
      corrections.push({ id, fichiers: ['public/style.css'] });
    }
  }

  return {
    html: sortieHtml,
    css: sortieCss,
    server: sortieServer,
    corrections,
    noOp: corrections.length === 0,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const outputIndex = args.indexOf('--output');
  const output = outputIndex === -1 ? '/tmp/design-fixes.json' : args[outputIndex + 1];
  const fichiers = {
    html: join(root, 'public', 'index.html'),
    css: join(root, 'public', 'style.css'),
    server: join(root, 'src', 'server.ts'),
  };
  const entrees = Object.fromEntries(Object.entries(fichiers).map(([cle, fichier]) => [cle, readFileSync(fichier, 'utf8')]));
  const resultat = appliquerCorrectifs(entrees);
  for (const cle of Object.keys(fichiers)) {
    if (resultat[cle] !== entrees[cle]) writeFileSync(fichiers[cle], resultat[cle]);
  }
  const rapport = { noOp: resultat.noOp, corrections: resultat.corrections, date: new Date().toISOString() };
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(rapport, null, 2) + '\n');
  console.log(JSON.stringify(rapport));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
