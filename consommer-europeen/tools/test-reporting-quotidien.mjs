import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyserRapports } from './alertes-noop.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const report = (phase, date, noOp, event = 'schedule', status = 'success') => ({
  phase,
  date,
  noOp,
  event,
  status,
  runUrl: `https://example.invalid/${phase}/${date}`,
});

let result = analyserRapports([
  report('motscles', '2026-12-21T15:30:00Z', true),
  report('motscles', '2026-12-20T15:30:00Z', true),
]);
assert.equal(result.alerts.length, 1);
assert.equal(result.alerts[0].consecutive, 2);

result = analyserRapports([
  report('motscles', '2026-12-21T15:30:00Z', false),
  report('motscles', '2026-12-20T15:30:00Z', true),
  report('motscles', '2026-12-19T15:30:00Z', true),
]);
assert.equal(result.alerts.length, 0);

result = analyserRapports([
  report('produits', '2026-12-21T11:30:00Z', true, 'workflow_dispatch'),
  report('produits', '2026-12-20T11:30:00Z', true),
]);
assert.equal(result.alerts.length, 0);

result = analyserRapports([
  report('design', '2026-12-21T22:30:00Z', true),
  report('design', '2026-12-20T22:30:00Z', true),
]);
assert.equal(result.alerts.length, 1);
assert.equal(result.alerts[0].phase, 'design');

result = analyserRapports([
  report('cyber', '2026-12-21T06:00:00Z', true),
  report('cyber', '2026-12-20T06:00:00Z', true),
]);
assert.equal(result.alerts.length, 1);
assert.equal(result.alerts[0].phase, 'cyber');

result = analyserRapports([
  report('revue', '2026-12-21T21:00:00Z', true),
  report('revue', '2026-12-20T21:00:00Z', true),
]);
assert.equal(result.alerts.length, 0);

result = analyserRapports([
  report('marques', '2026-12-21T06:30:00Z', true, 'schedule', 'failure'),
  report('marques', '2026-12-20T06:30:00Z', true),
  report('marques', '2026-12-19T06:30:00Z', true),
]);
assert.equal(result.alerts.length, 0);

result = analyserRapports([
  report('fiches', '2026-12-21T13:30:00Z', true),
  report('fiches', '2026-12-20T13:30:00Z', true),
  report('fiches', '2026-12-19T13:30:00Z', true),
], 3);
assert.equal(result.alerts[0].consecutive, 3);

const directory = mkdtempSync(join(tmpdir(), 'reporting-quotidien-'));
try {
  const mockGh = join(directory, 'gh');
  writeFileSync(mockGh, '#!/bin/bash\necho "[]"\n', { mode: 0o755 });
  const alertesPath = join(directory, 'alertes.json');
  writeFileSync(alertesPath, JSON.stringify({
    alerts: [
      { phase: 'cyber', consecutive: 2, lastRunUrl: 'https://example.invalid/run/cyber' },
      { phase: 'motscles', consecutive: 2, lastRunUrl: 'https://example.invalid/run/1' },
      { phase: 'design', consecutive: 2, lastRunUrl: 'https://example.invalid/run/2' },
    ],
  }));
  const output = join(directory, 'revue.md');
  execFileSync('node', ['tools/revue-workflow.mjs', '--repo', 'test/test', '--date', '2026-12-21', '--output', output, '--alertes', alertesPath], {
    cwd: root,
    env: { ...process.env, PATH: `${directory}:${process.env.PATH}` },
    stdio: 'pipe',
  });
  const revue = readFileSync(output, 'utf8');
  assert.match(revue, /Priorité cybersécurité : traiter la sous-tâche datée la plus ancienne/);
  assert.match(revue, /Phase \*\*motscles\*\* : \*\*2 exécutions planifiées consécutives sans modification\*\*/);
  assert.match(revue, /Alimenter les phases no-op/);
  assert.match(revue, /Pour le design no-op, analyser les captures/);
  assert.match(revue, /ne pas appliquer de variation cosmétique artificielle/);

  const phaseOutput = join(directory, 'phase.json');
  execFileSync('node', ['tools/rapport-quotidien.mjs', '--phase', 'test', '--status', 'success', '--event', 'schedule', '--output', phaseOutput], {
    cwd: root,
    env: { ...process.env, GITHUB_REPOSITORY: 'test/test', GITHUB_RUN_ID: '123' },
    stdio: 'pipe',
  });
  const phase = JSON.parse(readFileSync(phaseOutput, 'utf8'));
  assert.equal(phase.phase, 'test');
  assert.equal(phase.runId, '123');
  assert.equal(phase.runUrl, 'https://github.com/test/test/actions/runs/123');
  assert.ok(Array.isArray(phase.files));
  assert.equal(typeof phase.noOp, 'boolean');
} finally {
  rmSync(directory, { recursive: true, force: true });
}

const workflow = readFileSync(join(root, '..', '.github', 'workflows', 'ajouts-quotidiens.yml'), 'utf8');
assert.equal((workflow.match(/\$\{GITHUB_RUN_ATTEMPT\}/g) || []).length, 2);
assert.equal((workflow.match(/gh pr create/g) || []).length, 2);
assert.equal((workflow.match(/Vérifiez Settings > Actions > General > Workflow permissions/g) || []).length, 2);
assert.ok(!workflow.includes('/actions/permissions/workflow'));
assert.ok(!workflow.includes('can_approve_pull_request_tasks'));
assert.ok(!workflow.includes('gh workflow run ci.yml'));
assert.match(workflow, /\.noOp = false \| \.auditInconclusif/);
assert.ok(workflow.indexOf('Auditer les contrôles cyber restants') < workflow.indexOf('Consolider les métriques cyber'));
assert.ok(workflow.indexOf('Consolider les métriques cyber') < workflow.indexOf('Publier le correctif cyber et son rapport'));

console.log('OK reporting quotidien, alertes no-op et publication directe');
