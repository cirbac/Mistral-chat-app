import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PHASES_A_SURVEILLER = new Set(['cyber', 'marques', 'produits', 'fiches', 'motscles', 'analyse', 'design']);

export function analyserRapports(reports, threshold = 2) {
  const byPhase = new Map();
  const scheduled = reports.filter((report) => report.event === 'schedule' && PHASES_A_SURVEILLER.has(report.phase))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  for (const report of scheduled) {
    const phaseReports = byPhase.get(report.phase) || [];
    phaseReports.push(report);
    byPhase.set(report.phase, phaseReports);
  }
  const alerts = [];
  for (const [phase, phaseReports] of byPhase) {
    let consecutive = 0;
    let latest = null;
    for (const report of phaseReports) {
      if (report.status !== 'success' || !report.noOp) break;
      consecutive++;
      latest ||= report;
    }
    if (consecutive >= threshold) {
      alerts.push({
        phase,
        consecutive,
        lastDate: latest.date,
        lastRunUrl: latest.runUrl,
        message: `${consecutive} exécutions planifiées consécutives sans modification`,
      });
    }
  }
  return { alerts, reportsAnalyzed: reports.length, scheduledAnalyzed: scheduled.length };
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const index = args.indexOf(name);
    return index === -1 ? fallback : args[index + 1];
  };
  const repo = option('--repo', process.env.GITHUB_REPOSITORY);
  const output = option('--output', '/tmp/alertes-noop.json');
  const threshold = Number(option('--threshold', '2'));
  if (!repo) throw new Error('Dépôt GitHub requis via --repo ou GITHUB_REPOSITORY.');
  const data = JSON.parse(execFileSync('gh', ['api', `repos/${repo}/actions/artifacts?per_page=100`], {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  }));
  const artifacts = data.artifacts.filter((artifact) => artifact.name.startsWith('quotidien-') && !artifact.expired)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const reports = [];
  for (const artifact of artifacts) {
    const directory = mkdtempSync(join(tmpdir(), 'quotidien-noop-'));
    try {
      const zipPath = join(directory, 'rapport.zip');
      const zip = execFileSync('gh', ['api', `repos/${repo}/actions/artifacts/${artifact.id}/zip`], {
        maxBuffer: 50 * 1024 * 1024,
      });
      writeFileSync(zipPath, zip);
      const content = execFileSync('unzip', ['-p', zipPath, 'rapport.json'], { encoding: 'utf8' });
      reports.push(JSON.parse(content));
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
  const result = { ...analyserRapports(reports, threshold), generatedAt: new Date().toISOString() };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
