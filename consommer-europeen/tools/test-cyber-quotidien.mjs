import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { comparerVerrous, decouperTache, executerCycle } from './cyber-quotidien.mjs';

const directory = mkdtempSync(join(tmpdir(), 'cyber-quotidien-'));

function fixture(nom, versions) {
  const cwd = join(directory, nom);
  mkdirSync(cwd, { recursive: true });
  const manifest = join(cwd, 'package.json');
  const lock = join(cwd, 'package-lock.json');
  writeFileSync(manifest, JSON.stringify({ name: nom, version: '1.0.0' }, null, 2) + '\n');
  const packages = { '': { name: nom, version: '1.0.0' } };
  for (const [name, version] of Object.entries(versions)) packages[`node_modules/${name}`] = { version };
  writeFileSync(lock, JSON.stringify({ name: nom, lockfileVersion: 3, packages }, null, 2) + '\n');
  return { id: nom, cwd, manifest, lock };
}

function definitionsDefaut() {
  return {
    ws: { severite: 'high', fixed: '8.23.4', source: 1251030, titre: 'ws: Memory exhaustion DoS' },
    axios: { severite: 'moderate', fixed: '1.7.0', source: 1251031, titre: 'axios: advisory de test' },
    major: { severite: 'high', fixed: '2.0.0', source: 1251032, titre: 'major: upgrade breaking', direct: true, majeur: true },
  };
}

function fakeNpm(projet, definitions, options = {}) {
  return (command, args) => {
    assert.equal(command, 'npm');
    const lock = JSON.parse(readFileSync(projet.lock, 'utf8'));
    if (args[0] === 'audit') {
      if (options.auditInvalide) return { status: 1, stdout: 'not-json', stderr: '' };
      const vulnerabilities = {};
      for (const [name, definition] of Object.entries(definitions)) {
        const installe = lock.packages[`node_modules/${name}`];
        if (!installe || installe.version === definition.fixed) continue;
        vulnerabilities[name] = {
          name,
          severity: definition.severite,
          isDirect: Boolean(definition.direct),
          via: [{ source: definition.source, name, title: definition.titre, url: `https://example.invalid/${definition.source}`, severity: definition.severite }],
          range: `<${definition.fixed}`,
          fixAvailable: definition.majeur
            ? { isSemVerMajor: true, version: definition.fixed }
            : definition.direct
              ? { isSemVerMajor: false, version: definition.fixed }
              : true,
        };
      }
      return { status: Object.keys(vulnerabilities).length ? 1 : 0, stdout: JSON.stringify({ vulnerabilities }), stderr: '' };
    }
    if (options.echecUpdate) return { status: 1, stdout: '', stderr: 'échec simulé' };
    const name = args[0] === 'update' ? args[1] : args[1].split('@')[0];
    const definition = definitions[name];
    lock.packages[`node_modules/${name}`].version = definition.fixed;
    if (options.debordement) {
      const autre = Object.keys(definitions).find((item) => item !== name);
      lock.packages[`node_modules/${autre}`].version = definitions[autre].fixed;
    }
    if (options.integriteAutre) {
      const autre = Object.keys(definitions).find((item) => item !== name);
      lock.packages[`node_modules/${autre}`].integrity = 'modification hors périmètre';
    }
    writeFileSync(projet.lock, JSON.stringify(lock, null, 2) + '\n');
    return { status: 0, stdout: '{}', stderr: '' };
  };
}

function sorties(nom) {
  return {
    backlogPath: join(directory, `${nom}-backlog.json`),
    metricsPath: join(directory, `${nom}-metrics.json`),
    reportPath: join(directory, `${nom}-report.md`),
  };
}

try {
  const comparaison = comparerVerrous(
    { packages: { 'node_modules/ws': { version: '8.22.2' } } },
    { packages: { 'node_modules/ws': { version: '8.23.4' } } },
  );
  assert.deepEqual(comparaison, [{ chemin: 'node_modules/ws', avant: '8.22.2', apres: '8.23.4' }]);
  assert.equal(decouperTache({ id: 'abc', majeur: true, fixDisponible: true }, '2026-12-21').length, 3);
  assert.equal(decouperTache({ id: 'abc', majeur: true, fixDisponible: true }, '2026-12-21')[0].date, '2026-12-22');

  const projet = fixture('success', { ws: '8.22.2' });
  const paths = sorties('success');
  const run = fakeNpm(projet, definitionsDefaut());
  const premier = executerCycle({ projets: [projet], ...paths, date: '2026-12-21', run });
  assert.equal(premier.corrections, 1);
  assert.equal(premier.noOp, false);
  assert.equal(premier.correction.package, 'ws');
  assert.equal(premier.correction.versionAvant, '8.22.2');
  assert.equal(premier.correction.versionApres, '8.23.4');
  assert.equal(premier.audits[0].totalInitial, 1);
  assert.equal(premier.audits[0].totalRestant, 0);
  assert.equal(JSON.parse(readFileSync(projet.lock, 'utf8')).packages['node_modules/ws'].version, '8.23.4');
  const backlogSuccess = JSON.parse(readFileSync(paths.backlogPath, 'utf8'));
  assert.equal(backlogSuccess.taches.length, 1);
  assert.equal(backlogSuccess.taches[0].statut, 'done');
  assert.match(readFileSync(paths.reportPath, 'utf8'), /Second audit sans cette vulnérabilité/);
  const second = executerCycle({ projets: [projet], ...paths, date: '2026-12-22', run });
  assert.equal(second.noOp, true);
  assert.equal(second.corrections, 0);
  assert.equal(JSON.parse(readFileSync(paths.backlogPath, 'utf8')).taches.length, 1);

  const fileProjet = fixture('file', { ws: '8.22.2', axios: '1.6.0' });
  const filePaths = sorties('file');
  const fileRun = fakeNpm(fileProjet, definitionsDefaut());
  const jour1 = executerCycle({ projets: [fileProjet], ...filePaths, date: '2026-12-21', run: fileRun });
  assert.equal(jour1.correction.package, 'ws');
  assert.equal(jour1.backlog.automatiques, 1);
  const jour2 = executerCycle({ projets: [fileProjet], ...filePaths, date: '2026-12-22', run: fileRun });
  assert.equal(jour2.correction.package, 'axios');
  assert.equal(jour2.corrections, 1);
  assert.equal(jour2.backlog.automatiques, 0);
  assert.equal(JSON.parse(readFileSync(filePaths.backlogPath, 'utf8')).taches.filter((tache) => tache.statut === 'done').length, 2);

  const majorProjet = fixture('major', { major: '1.0.0' });
  const majorPaths = sorties('major');
  const majorRun = fakeNpm(majorProjet, definitionsDefaut());
  const major = executerCycle({ projets: [majorProjet], ...majorPaths, date: '2026-12-21', run: majorRun });
  assert.equal(major.corrections, 0);
  assert.equal(major.noOp, false);
  assert.equal(major.backlog.revueHumaine, 1);
  assert.equal(major.backlog.prochaineRevue.date, '2026-12-22');
  const backlogMajor = JSON.parse(readFileSync(majorPaths.backlogPath, 'utf8'));
  assert.equal(backlogMajor.taches[0].automatable, false);
  assert.deepEqual(backlogMajor.taches[0].sousTaches.map((etape) => etape.date), ['2026-12-22', '2026-12-23', '2026-12-24']);
  assert.equal(JSON.parse(readFileSync(majorProjet.lock, 'utf8')).packages['node_modules/major'].version, '1.0.0');
  const majorSuivant = executerCycle({ projets: [majorProjet], ...majorPaths, date: '2026-12-22', run: majorRun });
  assert.equal(majorSuivant.noOp, true);
  assert.equal(JSON.parse(readFileSync(majorPaths.backlogPath, 'utf8')).taches.length, 1);

  const scopeProjet = fixture('scope', { ws: '8.22.2', axios: '1.6.0' });
  const scopePaths = sorties('scope');
  const scope = executerCycle({ projets: [scopeProjet], ...scopePaths, date: '2026-12-21', run: fakeNpm(scopeProjet, definitionsDefaut(), { debordement: true }) });
  assert.equal(scope.corrections, 0);
  assert.match(scope.erreurCorrectif, /dépasse le package visé/);
  const lockScope = JSON.parse(readFileSync(scopeProjet.lock, 'utf8'));
  assert.equal(lockScope.packages['node_modules/ws'].version, '8.22.2');
  assert.equal(lockScope.packages['node_modules/axios'].version, '1.6.0');
  assert.equal(JSON.parse(readFileSync(scopePaths.backlogPath, 'utf8')).taches.find((tache) => tache.package === 'ws').automatable, false);

  const integriteProjet = fixture('integrite', { ws: '8.22.2', axios: '1.6.0' });
  const integritePaths = sorties('integrite');
  const integrite = executerCycle({ projets: [integriteProjet], ...integritePaths, date: '2026-12-21', run: fakeNpm(integriteProjet, definitionsDefaut(), { integriteAutre: true }) });
  assert.equal(integrite.corrections, 0);
  assert.match(integrite.erreurCorrectif, /dépasse le package visé/);
  assert.equal(JSON.parse(readFileSync(integriteProjet.lock, 'utf8')).packages['node_modules/axios'].integrity, undefined);

  const erreurProjet = fixture('erreur', { ws: '8.22.2' });
  const erreurPaths = sorties('erreur');
  const erreur = executerCycle({ projets: [erreurProjet], ...erreurPaths, date: '2026-12-21', run: fakeNpm(erreurProjet, definitionsDefaut(), { auditInvalide: true }) });
  assert.equal(erreur.erreurs.length, 1);
  assert.equal(erreur.noOp, false);
  assert.match(readFileSync(erreurPaths.reportPath, 'utf8'), /npm audit illisible/);
} finally {
  rmSync(directory, { recursive: true, force: true });
}

console.log('OK cyber quotidien : un package par jour, file datée, déduplication et restauration bornée');
