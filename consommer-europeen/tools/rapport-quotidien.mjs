import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(root, '..');
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
};
const phase = option('--phase', process.env.PHASE || 'inconnue');
const status = option('--status', process.env.JOB_STATUS || 'success');
const event = option('--event', process.env.GITHUB_EVENT_NAME || 'manual');
const output = option('--output', join(root, 'rapports', 'quotidien', 'rapport.json'));
const runId = String(process.env.GITHUB_RUN_ID || '');
const repository = process.env.GITHUB_REPOSITORY || '';
const serverUrl = process.env.GITHUB_SERVER_URL || 'https://github.com';

const git = (command) => {
  try {
    return execFileSync('git', command, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};
const lines = (value) => value.split('\n').map((line) => line.trim()).filter(Boolean);
const ahead = Number(git(['rev-list', '--count', 'origin/main..HEAD']) || 0);
const committedFiles = lines(git(['diff', '--name-only', 'origin/main...HEAD']));
const uncommittedFiles = lines(git(['status', '--porcelain'])).map((line) => line.slice(3));
const files = [...new Set([...committedFiles, ...uncommittedFiles])].sort();
const prUrl = existsSync('/tmp/pr-url.txt') ? readFileSync('/tmp/pr-url.txt', 'utf8').trim() : '';
const metrics = existsSync('/tmp/phase-metrics.json') ? JSON.parse(readFileSync('/tmp/phase-metrics.json', 'utf8')) : {};
const changed = ahead > 0 || files.length > 0;
const report = {
  version: 1,
  date: new Date().toISOString(),
  phase,
  event,
  status,
  runId,
  runUrl: repository && runId ? `${serverUrl}/${repository}/actions/runs/${runId}` : '',
  branch: git(['branch', '--show-current']),
  headSha: git(['rev-parse', 'HEAD']),
  commitsAhead: ahead,
  changed,
  published: Boolean(prUrl),
  noOp: status === 'success' && (typeof metrics.noOp === 'boolean' ? metrics.noOp : !changed),
  prUrl,
  files,
  metrics,
};
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
