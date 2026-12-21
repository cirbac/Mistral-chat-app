import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
};
const repo = option('--repo', process.env.GITHUB_REPOSITORY);
const date = option('--date', new Date().toISOString().slice(0, 10));
const output = option('--output', '/tmp/revue-workflow.md');
const alertesPath = option('--alertes', '');
if (!repo) throw new Error('Dépôt GitHub requis via --repo ou GITHUB_REPOSITORY.');
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Date invalide : ${date}`);

const phases = {
  '0 6 * * *': { name: 'cyber', time: '06:00' },
  '30 6 * * *': { name: 'marques', time: '06:30' },
  '30 11 * * *': { name: 'produits', time: '11:30' },
  '30 13 * * *': { name: 'fiches', time: '13:30' },
  '30 15 * * *': { name: 'motscles', time: '15:30' },
  '30 18 * * *': { name: 'analyse', time: '18:30' },
  '0 21 * * *': { name: 'revue', time: '21:00' },
  '0 23 * * *': { name: 'optimisation', time: '23:00' },
};
const workflowNames = new Set(['Travail quotidien (phases)', 'CI', 'Aperçu design']);
const fields = 'databaseId,displayTitle,event,status,conclusion,headBranch,createdAt,updatedAt,url,workflowName';
const runs = JSON.parse(execFileSync('gh', ['run', 'list', '--repo', repo, '--limit', '100', '--json', fields], {
  encoding: 'utf8',
  maxBuffer: 10 * 1024 * 1024,
}));
const currentRun = String(process.env.GITHUB_RUN_ID || '');
const dayRuns = runs.filter((run) => run.createdAt.slice(0, 10) === date && workflowNames.has(run.workflowName))
  .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
const currentRunData = dayRuns.find((run) => String(run.databaseId) === currentRun);
const now = new Date();
const referenceTime = currentRunData ? new Date(currentRunData.createdAt) : date === now.toISOString().slice(0, 10) ? now : new Date(`${date}T23:59:59Z`);
const cronOf = (run) => Object.keys(phases).find((cron) => run.displayTitle.includes(cron));
const scheduledByPhase = new Map();
const findings = [];
const rows = [];
const flags = new Set();
const phasesNoop = new Set();
let unidentified = 0;

for (const run of dayRuns) {
  const cron = cronOf(run);
  const config = cron ? phases[cron] : null;
  const phase = config?.name || run.workflowName;
  const createdAt = new Date(run.createdAt);
  const updatedAt = new Date(run.updatedAt);
  let delay = null;
  if (config && run.workflowName === 'Travail quotidien (phases)' && run.event === 'schedule') {
    const scheduledAt = new Date(`${run.createdAt.slice(0, 10)}T${config.time}:00Z`);
    if (scheduledAt > createdAt) scheduledAt.setUTCDate(scheduledAt.getUTCDate() - 1);
    delay = Math.round((createdAt - scheduledAt) / 60000);
    if (scheduledAt.toISOString().slice(0, 10) === date) {
      const phaseRuns = scheduledByPhase.get(cron) || [];
      phaseRuns.push(run);
      scheduledByPhase.set(cron, phaseRuns);
    }
    if (delay > 10) {
      flags.add('delayed');
      findings.push(`[${phase} — run ${run.databaseId}](${run.url}) : cron retardé de **${delay} min**.`);
    }
  } else if (run.workflowName === 'Travail quotidien (phases)' && run.event === 'schedule') {
    unidentified++;
  }
  const duration = Math.max(0, Math.round((updatedAt - createdAt) / 60000));
  const state = `${run.status}${run.conclusion ? `/${run.conclusion}` : ''}`;
  rows.push(`| ${phase} | ${run.event} | ${state} | ${delay === null ? '—' : `${delay} min`} | ${duration} min | [run ${run.databaseId}](${run.url}) |`);
  if (String(run.databaseId) === currentRun) continue;
  if (['failure', 'cancelled', 'timed_out', 'startup_failure'].includes(run.conclusion)) {
    flags.add('failed');
    findings.push(`[${phase} — run ${run.databaseId}](${run.url}) : **${run.conclusion}**.`);
  } else if (run.status !== 'completed') {
    flags.add('failed');
    findings.push(`[${phase} — run ${run.databaseId}](${run.url}) : exécution **${run.status}** à vérifier.`);
  }
  if (duration > 30) {
    flags.add('long');
    findings.push(`[${phase} — run ${run.databaseId}](${run.url}) : durée de **${duration} min**.`);
  }
}

for (const [cron, config] of Object.entries(phases)) {
  const phaseRuns = scheduledByPhase.get(cron) || [];
  const manualCurrent = currentRunData?.event === 'workflow_dispatch' && currentRunData.displayTitle.includes(config.name);
  const notYetDue = new Date(`${date}T${config.time}:00Z`) > referenceTime;
  if (!phaseRuns.length && !unidentified && !manualCurrent && !notYetDue) {
    flags.add('missing');
    findings.push(`Phase **${config.name}** absente des exécutions planifiées pour le ${date}.`);
  }
  if (phaseRuns.length > 1) {
    flags.add('duplicated');
    findings.push(`Phase **${config.name}** exécutée **${phaseRuns.length} fois** pour le ${date}.`);
  }
}
if (unidentified) {
  flags.add('unidentified');
  findings.push(`**${unidentified}** run(s) planifié(s) sans cron dans leur titre : couverture des phases non vérifiable pour ces exécutions historiques.`);
}
if (!dayRuns.length) {
  flags.add('missing');
  findings.push(`Aucune exécution CI, aperçu ou travail quotidien créée le ${date}.`);
}
if (alertesPath) {
  const alertes = JSON.parse(readFileSync(alertesPath, 'utf8'));
  for (const alerte of alertes.alerts || []) {
    flags.add('noop');
    phasesNoop.add(alerte.phase);
    const lien = alerte.lastRunUrl ? ` ([dernier run](${alerte.lastRunUrl}))` : '';
    findings.push(`Phase **${alerte.phase}** : **${alerte.consecutive} exécutions planifiées consécutives sans modification**${lien}.`);
  }
}

if (!findings.length) findings.push('Aucune anomalie détectée.');

const recommendations = [];
if (phasesNoop.has('cyber')) recommendations.push('Priorité cybersécurité : traiter la sous-tâche datée la plus ancienne du backlog, avec un seul package par jour et un second audit ; ne jamais créer un faux correctif pour éviter un noOp.');
if (flags.has('failed')) recommendations.push('Corriger les exécutions en échec ou encore actives listées ci-dessus, puis relancer uniquement la phase concernée.');
if (flags.has('delayed') || flags.has('missing')) recommendations.push('Examiner la file Actions ; si les retards persistent, regrouper les phases en moins de crons sans revenir à une détection basée sur l’heure réelle.');
if (flags.has('duplicated')) recommendations.push('Limiter les relances manuelles d’une phase déjà exécutée et conserver la déduplication des issues quotidiennes.');
if (flags.has('long')) recommendations.push('Mesurer l’apport d’un cache npm et conserver un checkout Git limité aux refs nécessaires.');
if (flags.has('unidentified')) recommendations.push('À partir des runs avec le nouveau titre, utiliser le cron affiché pour fiabiliser le prochain rapport.');
if (flags.has('noop') && [...phasesNoop].some((phase) => phase !== 'design' && phase !== 'cyber')) recommendations.push('Alimenter les phases no-op avec des candidats sourcés et validés, ou les suspendre explicitement ; ne pas augmenter leurs quotas sans stock pertinent.');
if (phasesNoop.has('design')) recommendations.push('Pour le design no-op, analyser les captures et les référentiels W3C/Apple/web.dev, puis étendre tools/fix-design.mjs uniquement pour un défaut mesuré accompagné de son test ; ne pas appliquer de variation cosmétique artificielle.');
if (!recommendations.length) recommendations.push('Aucune anomalie détectée : conserver la configuration et comparer les prochaines revues pour repérer une dérive.');

const report = [
  `# Revue d’optimisation du workflow quotidien — ${date}`,
  '',
  `Périmètre : runs créés le ${date}, phases attendues jusqu’à ${referenceTime.toISOString()}.`,
  '',
  '## Constats',
  ...findings.map((finding) => `- ${finding}`),
  '',
  '## Recommandations',
  ...recommendations.map((recommendation, index) => `${index + 1}. ${recommendation}`),
  '',
  '## Exécutions analysées',
  '',
  '| Phase / workflow | Événement | État | Retard du cron | Durée | Lien |',
  '|---|---|---|---|---:|---|',
  ...(rows.length ? rows : ['| — | — | — | — | — | — |']),
  '',
].join('\n');
writeFileSync(output, report);
console.log(report);
