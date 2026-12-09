#!/usr/bin/env node
// Opus runs go through Claude Code subagents (the standalone claude CLI is signed out on this machine).
//   node opus-helper.mjs prompt <taskId> <duokai|ego>          -> prints the exact prompt run.mjs would send
//   node opus-helper.mjs record <taskId> <browser> <run> <ms> <tokens> <toolUses> <answerFile>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTask } from './check.mjs';
const dir = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(dir, 'run.mjs'), 'utf8');
const tasks = JSON.parse(fs.readFileSync(path.join(dir, 'tasks-hard.json'), 'utf8'));
const [, , cmd, id, browser, ...rest] = process.argv;
const task = tasks.find((t) => t.id === id);
// Reuse run.mjs's buildPrompt verbatim so all three agents get identical text.
const fnSrc = src.slice(src.indexOf('function buildPrompt'), src.indexOf('const VALUE_FLAGS'));
const buildPrompt = new Function('path', '__dirname', 'AGENT_BROWSER_BIN', `${fnSrc}; return buildPrompt;`)(path, dir, '');
if (cmd === 'prompt') {
  console.log(buildPrompt(task, browser, { duokaiWindow: '17' }));
} else if (cmd === 'record') {
  const [run, ms, tokens, toolUses, answerFile] = rest;
  const answer = fs.readFileSync(answerFile, 'utf8');
  const check = checkTask(task, answer);
  const rec = { timestamp: new Date().toISOString(), set: 'hard', runIndex: +run, browser, agent: 'claude-subagent',
    taskId: id, model: 'claude-opus-5-5', wallMs: +ms, tokensUsed: +tokens, toolUses: +toolUses,
    pass: check.pass, reasons: check.reasons, finalAnswer: answer };
  fs.appendFileSync(path.join(dir, 'results-1210.jsonl'), JSON.stringify(rec) + '\n');
  console.log(rec.pass ? 'PASS' : 'FAIL: ' + check.reasons.join('; '));
}
