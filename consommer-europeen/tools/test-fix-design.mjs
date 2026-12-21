import assert from 'node:assert/strict';
import { appliquerCorrectifs } from './fix-design.mjs';
const legacy = {
  html: `<section class="hero">
      <img class="hero-stars" src="assets/eu-stars-pixel.png" alt="" aria-hidden="true" />
      <div class="hero-inner">
        <div class="hero-copy">
          <p class="hero-kicker">Consommer européen</p>`,
  css: `.hero-kicker { color: white; }
.hero-stars { position: absolute; left: 50%; top: 46%; transform: translate(-50%, -50%); width: 320px; }
@media (max-width: 900px) { .hero-stars { left: auto; right: 14px; top: 12px; width: 64px; } }
.hors-pref-item { min-height: 40px; }
.chip { min-height: 40px; }
.topbar-pref select { height: 34px; }`,
  server: `const g = {};
    if (!g.logo) {
      g.logo = 'avatar';
    }`,
};

const corrige = appliquerCorrectifs(legacy);
assert.deepEqual(corrige.corrections.map((c) => c.id), [
  'hero-sans-collision',
  'logo-local-existant',
  'cibles-hors-preference',
  'cibles-chips',
  'cible-preference',
]);
assert.match(corrige.html, /<p class="hero-kicker"><img class="hero-stars"[^>]*\/><span>Consommer européen<\/span><\/p>/);
assert.doesNotMatch(corrige.css, /position:\s*absolute/);
assert.match(corrige.css, /position:\s*static/);
assert.match(corrige.css, /\.hero-stars \{ width: 40px; height: 40px; \}/);
assert.match(corrige.css, /\.hero-kicker \{ display: flex/);
assert.match(corrige.server, /const localLogo = path\.join/);
assert.match(corrige.server, /g\.logo\.replace\(\/\^\\\/\+\//);
assert.equal((corrige.css.match(/min-height:\s*44px/g) || []).length, 3);
assert.doesNotMatch(corrige.css, /min-height:\s*40px|height:\s*34px/);

const secondPass = appliquerCorrectifs(corrige);
assert.equal(secondPass.noOp, true);
assert.equal(secondPass.html, corrige.html);
assert.equal(secondPass.css, corrige.css);
assert.equal(secondPass.server, corrige.server);

console.log('OK correctifs design sûrs et idempotents');
