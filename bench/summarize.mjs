#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_RESULTS = path.join(__dirname, 'results.jsonl');
const TASK_SETS = {
  default: path.join(__dirname, 'tasks.json'),
  hard: path.join(__dirname, 'tasks-hard.json'),
};

function parseArgs(argv) {
  const opts = { file: DEFAULT_RESULTS, latest: false, set: 'default' };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--file' || argv[i] === '-f') opts.file = path.resolve(argv[++i]);
    else if (argv[i] === '--set' || argv[i] === '-s') opts.set = argv[++i];
    else if (argv[i] === '--latest') opts.latest = true;
    else if (argv[i] === '--help' || argv[i] === '-h') {
      console.log(`Usage: node summarize.mjs [options]

Options:
  -s, --set <default|hard|all>  Task set to summarize (default: default)
  -f, --file <path>             JSONL results file (default: results.jsonl)
      --latest                  Only keep latest run per browser x task`);
      process.exit(0);
    }
  }
  if (!['default', 'hard', 'all'].includes(opts.set)) {
    console.error('Error: --set must be one of default, hard, all');
    process.exit(1);
  }
  return opts;
}

function avg(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function fmtCell(rows) {
  if (!rows || rows.length === 0) return { time: '-', tok: '-', calls: '-', pass: '-' };
  const time = `${(avg(rows.map((r) => r.wallMs)) / 1000).toFixed(1)}s`;
  const tok = Math.round(avg(rows.map((r) => r.tokensUsed || 0))).toLocaleString('en-US');
  const calls = avg(rows.map((r) => r.cliCalls || 0)).toFixed(1);
  const passed = rows.filter((r) => r.pass).length;
  const pass = `${passed}/${rows.length}`;
  return { time, tok, calls, pass };
}

function pad(str, len, right = false) {
  const s = String(str);
  return right ? s.padStart(len) : s.padEnd(len);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(opts.file)) {
    console.error(`No results file found at ${opts.file}`);
    process.exit(1);
  }

  let rows = fs
    .readFileSync(opts.file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));

  const tasks =
    opts.set === 'all'
      ? [
          ...JSON.parse(fs.readFileSync(TASK_SETS.default, 'utf8')),
          ...JSON.parse(fs.readFileSync(TASK_SETS.hard, 'utf8')),
        ]
      : JSON.parse(fs.readFileSync(TASK_SETS[opts.set], 'utf8'));
  const taskIdSet = new Set(tasks.map((t) => t.id));

  if (opts.set !== 'all') {
    rows = rows.filter((r) => (r.set ? r.set === opts.set : taskIdSet.has(r.taskId)));
  }

  if (opts.latest) {
    const map = new Map();
    for (const r of rows) map.set(`${r.browser}:${r.taskId}`, r);
    rows = [...map.values()];
  }

  const seenTaskIds = new Set(rows.map((r) => r.taskId));
  const orderedIds = tasks.map((t) => t.id).filter((id) => seenTaskIds.has(id));
  for (const id of seenTaskIds) {
    if (!orderedIds.includes(id)) orderedIds.push(id);
  }

  if (!rows.length) {
    console.log(`No matching results for set "${opts.set}" in ${opts.file}`);
    return;
  }

  for (const browser of ['duokai', 'ego', 'agentbrowser']) {
    const bRows = rows.filter((r) => r.browser === browser);
    if (!bRows.length) continue;

    console.log(`\n=== ${browser.toUpperCase()} (${bRows.length} run${bRows.length > 1 ? 's' : ''}) ===`);
    console.log(
      `${pad('Task', 24)} | ${pad('Time', 7, true)} | ${pad('Tokens', 9, true)} | ${pad('Calls', 6, true)} | ${pad('Pass', 6, true)}`
    );
    console.log('-'.repeat(64));

    for (const tid of orderedIds) {
      const tRows = bRows.filter((r) => r.taskId === tid);
      if (!tRows.length) continue;
      const c = fmtCell(tRows);
      console.log(
        `${pad(tid, 24)} | ${pad(c.time, 7, true)} | ${pad(c.tok, 9, true)} | ${pad(c.calls, 6, true)} | ${pad(c.pass, 6, true)}`
      );
    }

    console.log('-'.repeat(64));
    const totalTimeSec = (bRows.reduce((a, r) => a + r.wallMs, 0) / 1000).toFixed(1) + 's';
    const totalTok = bRows.reduce((a, r) => a + (r.tokensUsed || 0), 0).toLocaleString('en-US');
    const totalCalls = String(bRows.reduce((a, r) => a + (r.cliCalls || 0), 0));
    const totalPass = `${bRows.filter((r) => r.pass).length}/${bRows.length}`;
    console.log(
      `${pad('TOTAL', 24)} | ${pad(totalTimeSec, 7, true)} | ${pad(totalTok, 9, true)} | ${pad(totalCalls, 6, true)} | ${pad(totalPass, 6, true)}`
    );
    const mean = fmtCell(bRows);
    console.log(
      `${pad('AVERAGE', 24)} | ${pad(mean.time, 7, true)} | ${pad(mean.tok, 9, true)} | ${pad(mean.calls, 6, true)} | ${pad(mean.pass, 6, true)}`
    );
  }
  console.log('');
}

main();
