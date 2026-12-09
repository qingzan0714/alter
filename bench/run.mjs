#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTask } from './check.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TASK_SETS = {
  default: path.join(__dirname, 'tasks.json'),
  hard: path.join(__dirname, 'tasks-hard.json'),
};
const SHIMS_DIR = path.join(__dirname, 'shims');
const LOGS_DIR = path.join(__dirname, 'logs');
const DEFAULT_RESULTS = path.join(__dirname, 'results.jsonl');
const AGENT_BROWSER_BIN = process.env.BENCH_REAL_AGENT_BROWSER || 'agent-browser';
// The bundled 0.45.0 binary ships without skill-data; this folder holds the upstream core skill
// that some agent tools bundle.
const AGENT_BROWSER_SKILLS_DIR = path.join(__dirname, 'agent-browser-skills');
// Each agent CLI runs the same prompt; only the harness differs.
const AGENTS = {
  codex: { bin: 'codex', model: 'gpt-6.2-sol' },
  claude: { bin: 'claude', model: 'claude-opus-5-5' },
  agy: { bin: 'agy', model: 'Gemini 4 Neon (High)' },
};
const BROWSERS = ['duokai', 'ego', 'agentbrowser', 'both'];
const CLI_NAMES = { duokai: 'duokai', ego: 'ego-browser', agentbrowser: 'agent-browser' };

function parseArgs(argv) {
  const opts = {
    set: 'default',
    browser: null,
    task: null,
    runs: 1,
    agent: 'codex',
    model: null,
    effort: 'high',
    timeoutSec: 240,
    out: DEFAULT_RESULTS,
    duokaiWindow: '1',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--set' || a === '-s') opts.set = argv[++i];
    else if (a === '--browser' || a === '-b') opts.browser = argv[++i];
    else if (a === '--task' || a === '-t') opts.task = argv[++i];
    else if (a === '--runs' || a === '-n') opts.runs = Number.parseInt(argv[++i], 10);
    else if (a === '--model' || a === '-m') opts.model = argv[++i];
    else if (a === '--agent') opts.agent = argv[++i];
    else if (a === '--effort') opts.effort = argv[++i];
    else if (a === '--timeout') opts.timeoutSec = Number.parseInt(argv[++i], 10);
    else if (a === '--out' || a === '-o') opts.out = path.resolve(argv[++i]);
    else if (a === '--duokai-window') opts.duokaiWindow = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log(`Usage: node run.mjs --browser <duokai|ego|agentbrowser|both> --task <task-id[,id2]|all> [options]

Options:
  -s, --set <default|hard>         Task set (default: default -> tasks.json; hard -> tasks-hard.json)
  -b, --browser <duokai|ego|agentbrowser|both>
                                   Target browser(s); both = duokai + ego
  -t, --task <id[,id2]|all>        Task ID(s) from the chosen task set, or "all"
  -n, --runs <N>                   Repeat count (default: 1)
  -m, --model <name>               Codex model (default: gpt-6.1-sol)
      --effort <level>             model_reasoning_effort (default: medium)
      --timeout <sec>              Per-run timeout in seconds (default: 240)
  -o, --out <path>                 JSONL output path (default: results.jsonl)
      --duokai-window <seq|name>   Alter window used by duokai runs (default: 1)`);
      process.exit(0);
    }
  }
  if (!Object.prototype.hasOwnProperty.call(TASK_SETS, opts.set)) {
    console.error(`Error: --set must be one of ${Object.keys(TASK_SETS).join(', ')}`);
    process.exit(1);
  }
  if (!opts.browser || !BROWSERS.includes(opts.browser)) {
    console.error(`Error: --browser must be one of ${BROWSERS.join(', ')}`);
    process.exit(1);
  }
  if (!AGENTS[opts.agent]) {
    console.error(`Error: --agent must be one of ${Object.keys(AGENTS).join(', ')}`);
    process.exit(1);
  }
  if (!opts.model) opts.model = AGENTS[opts.agent].model;
  if (!opts.task) {
    console.error('Error: --task is required (task id or "all")');
    process.exit(1);
  }
  if (!Number.isInteger(opts.runs) || opts.runs < 1) {
    console.error('Error: --runs must be a positive integer');
    process.exit(1);
  }
  return opts;
}

function redactIps(text) {
  if (!text) return '';
  return String(text).replace(
    /\b(?!127\.0\.0\.1\b)(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g,
    '[REDACTED_IP]'
  );
}

function buildPrompt(task, browser, opts) {
  let body = task.prompt;
  if (task.fixture) {
    const absFixture = path.resolve(__dirname, task.fixture);
    body = body.replaceAll('{{UPLOAD_FILE}}', absFixture);
  }

  if (browser === 'duokai') {
    return [
      body,
      '',
      '执行要求：',
      '1. 必须使用 alter-browser 技能（通过命令 `duokai` 调用）在 Alter 浏览器里实际操作页面完成任务；不要用 curl/fetch/python 等直接抓取网页，不要使用其他浏览器或内置浏览器工具。',
      `2. 仅使用窗口 ${opts.duokaiWindow}（\`duokai run ${opts.duokaiWindow} ...\`），绝对不要新建、关闭或删除任何窗口。完成后调用 \`await finish()\` 或 \`duokai done ${opts.duokaiWindow}\`。`,
      '3. 绝不要在回复中打印真实公网 IP 地址。',
    ].join('\n');
  }

  if (browser === 'agentbrowser') {
    return [
      body,
      '',
      '执行要求：',
      `1. 必须使用 agent-browser 命令行（优先通过命令 \`agent-browser\` 调用，实际程序是 ${AGENT_BROWSER_BIN}）在它自己的浏览器里实际操作页面完成任务；开始前先运行 \`agent-browser skills get core\` 阅读用法。不要用 curl/fetch/python 等直接抓取网页，不要使用其他浏览器或内置浏览器工具。`,
      '2. 环境变量 AGENT_BROWSER_SESSION 已设好本次任务专用的会话，直接用，不要改会话名。完成后运行 `agent-browser close`。',
      '3. 绝不要在回复中打印真实公网 IP 地址。',
    ].join('\n');
  }

  return [
    body,
    '',
    '执行要求：',
    '1. 必须使用 ego-browser 技能（通过命令 `ego-browser` 调用）在 EGO Lite 浏览器里实际操作页面完成任务；不要用 curl/fetch/python 等直接抓取网页，不要使用其他浏览器或内置浏览器工具。',
    '2. 遵循 ego-browser 技能的默认规则（任务空间、收尾等）。',
    '3. 绝不要在回复中打印真实公网 IP 地址。',
  ].join('\n');
}

const VALUE_FLAGS = new Set(['--session', '--profile', '--cdp', '--engine', '--state', '--session-name', '--provider', '--executable-path', '--args', '--config', '--max-output']);

function extractCommandCalls(commandStr, browser) {
  if (!commandStr) return [];
  const cliName = CLI_NAMES[browser];

  // Unwrap `/bin/zsh -lc '...'` or `/bin/zsh -lc "..."` wrapper from Codex
  let body = commandStr.trim();
  const shellWrap = body.match(/^\/bin\/(?:z|ba)?sh\s+-\w*c\s+(['"])([\s\S]*)\1$/);
  if (shellWrap) {
    body = shellWrap[2];
    if (shellWrap[1] === '"') {
      body = body.replace(/\\(["\\$`])/g, '$1');
    }
  }

  // Strip heredoc bodies so occurrences of the CLI name inside JS scripts are not counted
  const lines = body.split('\n');
  const shellLines = [];
  let heredocDelim = null;
  for (const line of lines) {
    if (heredocDelim !== null) {
      if (line.trim() === heredocDelim) heredocDelim = null;
      continue;
    }
    shellLines.push(line);
    const hd = line.match(/<<-?\s*['"]?([A-Za-z0-9_]+)['"]?/);
    if (hd) heredocDelim = hd[1];
  }

  const cleaned = shellLines.join('\n');
  const segments = cleaned.split(/(?:&&|\|\||[;\n|])/);
  const hits = [];
  const escCli = cliName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cmdRe = new RegExp(
    `^\\s*(?:[A-Za-z_][A-Za-z0-9_]*=\\S+\\s+)*(?:(?:\\/[^\\s'"]+)\\/)?(${escCli})(?:\\s+(.*))?$`
  );

  for (const seg of segments) {
    const trimmed = seg.trim();
    if (!trimmed) continue;
    const m = trimmed.match(cmdRe);
    if (!m) continue;
    const isAbs = trimmed.includes(`/${cliName}`);
    const rest = (m[2] || '').trim();
    // Pick first non-flag token as subcommand (or first flag if none)
    const tokens = rest.split(/\s+/).filter((t) => t && !t.startsWith('<') && !t.startsWith('>'));
    let subcmd = '';
    for (let k = 0; k < tokens.length; k++) {
      if (VALUE_FLAGS.has(tokens[k])) { k++; continue; }
      if (!tokens[k].startsWith('-')) { subcmd = tokens[k]; break; }
    }
    if (!subcmd) subcmd = tokens[0] || '';
    hits.push({
      ts: new Date().toISOString(),
      cli: cliName,
      subcmd,
      via: isAbs ? 'jsonl-abs' : 'jsonl-path',
    });
  }
  return hits;
}

function parseCodexEvents(rawStdout, rawStderr, browser) {
  let inputTokens = 0;
  let cachedInputTokens = 0;
  let outputTokens = 0;
  let lastAgentMessage = '';
  const jsonlCalls = [];

  for (const line of rawStdout.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) continue;
    let ev;
    try {
      ev = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (ev.type === 'turn.completed' && ev.usage) {
      inputTokens += Number(ev.usage.input_tokens || 0);
      cachedInputTokens += Number(ev.usage.cached_input_tokens || 0);
      outputTokens += Number(ev.usage.output_tokens || 0);
    }
    if (ev.type === 'item.completed' && ev.item) {
      if (ev.item.type === 'agent_message' && typeof ev.item.text === 'string') {
        lastAgentMessage = ev.item.text;
      }
      if (ev.item.type === 'command_execution' && typeof ev.item.command === 'string') {
        jsonlCalls.push(...extractCommandCalls(ev.item.command, browser));
      }
    }
  }

  let tokensUsed = inputTokens + outputTokens;
  if (tokensUsed === 0) {
    const combined = `${rawStdout}\n${rawStderr}`;
    const m = combined.match(/tokens used\s*\n?\s*([0-9,]+)/i);
    if (m) {
      tokensUsed = Number.parseInt(m[1].replace(/,/g, ''), 10) || 0;
    }
  }

  return {
    tokensUsed,
    inputTokens,
    cachedInputTokens,
    outputTokens,
    lastAgentMessage,
    jsonlCalls,
  };
}

function agentArgs(opts, prompt, codexArgs) {
  if (opts.agent === 'claude') {
    return ['-p', '--output-format', 'stream-json', '--verbose', '--model', opts.model,
      '--effort', opts.effort, '--dangerously-skip-permissions', prompt];
  }
  if (opts.agent === 'agy') {
    return ['-p', prompt, '--model', opts.model, '--output-format', 'stream-json',
      '--dangerously-skip-permissions'];
  }
  return codexArgs;
}

function jsonLines(raw) {
  const out = [];
  for (const line of raw.split('\n')) {
    const t = line.trim();
    if (!t.startsWith('{')) continue;
    try { out.push(JSON.parse(t)); } catch { /* partial line */ }
  }
  return out;
}

// Claude Code: total = fresh input + cache writes + cache reads + output (what the model actually read and wrote).
function parseClaudeEvents(raw, browser) {
  let inputTokens = 0, cachedInputTokens = 0, outputTokens = 0, lastAgentMessage = '';
  const jsonlCalls = [];
  for (const ev of jsonLines(raw)) {
    if (ev.type === 'assistant' && ev.message?.content) {
      for (const c of ev.message.content) {
        if (c.type === 'tool_use' && c.name === 'Bash' && typeof c.input?.command === 'string') {
          jsonlCalls.push(...extractCommandCalls(c.input.command, browser));
        }
      }
    }
    if (ev.type === 'result') {
      const u = ev.usage || {};
      cachedInputTokens = Number(u.cache_read_input_tokens || 0);
      inputTokens = Number(u.input_tokens || 0) + Number(u.cache_creation_input_tokens || 0) + cachedInputTokens;
      outputTokens = Number(u.output_tokens || 0);
      if (typeof ev.result === 'string') lastAgentMessage = ev.result;
    }
  }
  return { tokensUsed: inputTokens + outputTokens, inputTokens, cachedInputTokens, outputTokens, lastAgentMessage, jsonlCalls };
}

// Antigravity CLI: usage arrives per model step and again in the final result event.
function parseAgyEvents(raw, browser) {
  let inputTokens = 0, cachedInputTokens = 0, outputTokens = 0, lastAgentMessage = '';
  const jsonlCalls = [];
  for (const ev of jsonLines(raw)) {
    const st = ev.step_update;
    if (st && st.state === 'DONE' && st.step_type === 'tool' && st.tool_name === 'run_command') {
      const cmd = st.tool_info?.parameters?.CommandLine;
      if (typeof cmd === 'string') jsonlCalls.push(...extractCommandCalls(cmd, browser));
    }
    if (ev.event === 'result' && ev.result) {
      const u = ev.result.usage || {};
      inputTokens = Number(u.input_tokens || 0);
      cachedInputTokens = Number(u.cache_read_tokens || 0);
      outputTokens = Number(u.output_tokens || 0);
      if (typeof ev.result.response === 'string') lastAgentMessage = ev.result.response;
    }
  }
  return { tokensUsed: inputTokens + outputTokens, inputTokens, cachedInputTokens, outputTokens, lastAgentMessage, jsonlCalls };
}

function readShimCalls(logFile) {
  if (!fs.existsSync(logFile)) return [];
  const lines = fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean);
  const calls = [];
  for (const l of lines) {
    try {
      calls.push(JSON.parse(l));
    } catch {
      // ignore malformed
    }
  }
  return calls;
}

function runQuiet(cmd, args, env, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { env, stdio: 'ignore' });
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('close', () => { clearTimeout(timer); resolve(); });
    child.on('error', () => { clearTimeout(timer); resolve(); });
  });
}

// Close every agent-browser session started during the run (they all live in this socket dir).
async function closeAgentBrowser(socketDir, session) {
  const env = { ...process.env, AGENT_BROWSER_SOCKET_DIR: socketDir, AGENT_BROWSER_SESSION: session };
  await runQuiet(AGENT_BROWSER_BIN, ['close', '--all'], env, 30000);
  fs.rmSync(socketDir, { recursive: true, force: true });
}

async function runSingle(task, browser, opts, runIndex) {
  fs.mkdirSync(LOGS_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-bench-'));
  const callLogFile = path.join(tmpDir, 'cli-calls.jsonl');
  const lastMsgFile = path.join(tmpDir, 'last-message.txt');
  const traceLogFile = path.join(LOGS_DIR, `${stamp}_r${runIndex}_${opts.agent}_${browser}_${task.id}.jsonl`);

  const prompt = buildPrompt(task, browser, opts);
  // agent-browser: isolate its daemon in a per-run socket dir so cleanup can close everything it started.
  const abSocketDir = browser === 'agentbrowser' ? fs.mkdtempSync('/tmp/abb-') : null;
  const abSession = `bench-${task.id}-r${runIndex}`;
  const codexArgs = [
    'exec',
    '--skip-git-repo-check',
    '--ephemeral',
    '--json',
    '-m',
    opts.model,
    '-c',
    `model_reasoning_effort=${opts.effort}`,
    '-c',
    'shell_environment_policy.inherit=all',
    // Same interface for every agent: the CLI, not the Alter MCP server Codex also has configured.
    '-c',
    'mcp_servers.alter-browser.enabled=false',
    '--dangerously-bypass-approvals-and-sandbox',
    '-o',
    lastMsgFile,
    prompt,
  ];

  const env = {
    ...process.env,
    PATH: `${SHIMS_DIR}:${process.env.PATH || ''}`,
    BENCH_CALL_LOG: callLogFile,
    BENCH_REAL_DUOKAI: process.env.BENCH_REAL_DUOKAI || path.join(os.homedir(), '.local/bin/alter'),
    BENCH_REAL_EGO: process.env.BENCH_REAL_EGO || path.join(os.homedir(), '.local/bin/ego-browser'),
    BENCH_REAL_AGENT_BROWSER: AGENT_BROWSER_BIN,
  };
  // A nested Claude Code refuses to start inside another one; a missing CA file only prints noise.
  // This runner may itself be started from a Claude Code session: drop its auth and host variables
  // so every agent CLI uses its own normal sign-in.
  for (const k of Object.keys(env)) {
    if (/^(CLAUDECODE|CLAUDE_CODE_|ANTHROPIC_|USE_STAGING_OAUTH|USE_LOCAL_OAUTH|NODE_EXTRA_CA_CERTS)/.test(k)) delete env[k];
  }
  if (abSocketDir) {
    env.AGENT_BROWSER_SKILLS_DIR = AGENT_BROWSER_SKILLS_DIR;
    env.AGENT_BROWSER_SOCKET_DIR = abSocketDir;
    env.AGENT_BROWSER_SESSION = abSession;
  }

  const startMs = Date.now();
  let stdout = '';
  let stderr = '';
  let exitCode = null;
  let timedOut = false;

  await new Promise((resolve) => {
    const child = spawn(AGENTS[opts.agent].bin, agentArgs(opts, prompt, codexArgs), {
      cwd: __dirname,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 5000).unref();
    }, opts.timeoutSec * 1000);

    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      exitCode = code;
      resolve();
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      stderr += `\nSpawn error: ${err.message}`;
      exitCode = -1;
      resolve();
    });
  });

  const wallMs = Date.now() - startMs;
  if (abSocketDir) {
    await closeAgentBrowser(abSocketDir, abSession);
  }
  fs.writeFileSync(traceLogFile, redactIps(stdout + (stderr ? `\n--- STDERR ---\n${stderr}` : '')), 'utf8');

  const parsedEvents =
    opts.agent === 'claude' ? parseClaudeEvents(stdout, browser)
    : opts.agent === 'agy' ? parseAgyEvents(stdout, browser)
    : parseCodexEvents(stdout, stderr, browser);
  const shimCalls = readShimCalls(callLogFile);
  // Prefer PATH shim counts when hit (plus any abs-path calls that bypassed PATH);
  // fall back to Codex JSONL command_execution parsing when login shell (~/.zprofile) reorders PATH.
  const absJsonlCalls = parsedEvents.jsonlCalls.filter((c) => c.via === 'jsonl-abs');
  const allCalls =
    shimCalls.length > 0 ? [...shimCalls, ...absJsonlCalls] : parsedEvents.jsonlCalls;
  const actionCalls = allCalls.filter(
    (c) => !['skill', 'skills', '--help', '-h', '--version', '-v', 'help'].includes(c.subcmd)
  );

  let finalAnswer = '';
  if (fs.existsSync(lastMsgFile)) {
    finalAnswer = fs.readFileSync(lastMsgFile, 'utf8').trim();
  }
  if (!finalAnswer || opts.agent !== 'codex') finalAnswer = parsedEvents.lastAgentMessage;
  finalAnswer = redactIps(finalAnswer);

  const check = checkTask(task, finalAnswer);
  if (actionCalls.length === 0) {
    check.pass = false;
    check.reasons.push('No browser CLI action calls recorded (possible non-browser shortcut)');
  }

  fs.rmSync(tmpDir, { recursive: true, force: true });

  const record = {
    timestamp: new Date().toISOString(),
    set: opts.set,
    runIndex,
    browser,
    agent: opts.agent,
    taskId: task.id,
    taskName: task.name,
    model: opts.model,
    effort: opts.effort,
    wallMs,
    tokensUsed: parsedEvents.tokensUsed,
    inputTokens: parsedEvents.inputTokens,
    cachedInputTokens: parsedEvents.cachedInputTokens,
    outputTokens: parsedEvents.outputTokens,
    cliCalls: allCalls.length,
    actionCalls: actionCalls.length,
    cliSubcommands: allCalls.map((c) => `${c.cli}:${c.subcmd || '?'}`),
    exitCode,
    timedOut,
    pass: check.pass,
    reasons: check.reasons,
    finalAnswer,
    traceLog: path.relative(__dirname, traceLogFile),
  };

  fs.appendFileSync(opts.out, JSON.stringify(record) + '\n', 'utf8');

  const sec = (wallMs / 1000).toFixed(1);
  console.log(
    `[run ${runIndex}] ${browser.padEnd(12)} | ${task.id.padEnd(23)} | ${sec.padStart(5)}s | tok=${String(
      record.tokensUsed
    ).padStart(7)} | calls=${String(record.cliCalls).padStart(2)} (act=${record.actionCalls}) | ${
      record.pass ? 'PASS' : 'FAIL: ' + record.reasons.join('; ')
    }`
  );
  return record;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const tasksPath = TASK_SETS[opts.set];
  const allTasks = JSON.parse(fs.readFileSync(tasksPath, 'utf8'));

  let selectedTasks;
  if (opts.task === 'all') {
    selectedTasks = allTasks;
  } else {
    const wanted = opts.task.split(',').map((s) => s.trim()).filter(Boolean);
    selectedTasks = wanted.map((id) => {
      const found = allTasks.find((t) => t.id === id);
      if (!found) {
        console.error(`Unknown task id in set "${opts.set}": ${id}`);
        process.exit(1);
      }
      return found;
    });
  }

  const browsers = opts.browser === 'both' ? ['duokai', 'ego'] : [opts.browser];

  for (let r = 1; r <= opts.runs; r++) {
    for (const task of selectedTasks) {
      for (const browser of browsers) {
        await runSingle(task, browser, opts, r);
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
