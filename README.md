<div align="center">

# Alter

**A multi-account browser your AI agents can use.**

[Download for macOS](https://github.com/qingzan0714/alter/releases/latest/download/Alter-arm64.dmg) · [Download for Windows](https://github.com/qingzan0714/alter/releases/latest/download/Alter-x64-setup.exe) · [Docs](docs/) · [简体中文](README.zh-CN.md)

</div>

Alter is a Chromium browser with many windows. Each window keeps its own logins, cookies, fingerprint and proxy IP, so ten windows are ten separate accounts.

Install the `alter-browser` skill and Claude Code, Codex, Cursor or Antigravity can work in those windows: open the dashboards you are already signed in to, check orders, fill in forms, export data. The agent opens its own group of tabs and leaves the page you're on alone. Every click shows a cursor and a one-line note in the window, and you can take over or stop it at any time.

## Demo

[![Alter demo video](assets/demo-poster.jpg)](assets/alter-demo.mp4)

Click to play (68 s, narration in Chinese).

## Install

### 1. Download the app

- macOS: [Download Alter (Apple silicon, macOS 12 or later)](https://github.com/qingzan0714/alter/releases/latest/download/Alter-arm64.dmg)
- Windows: [Download Alter (64-bit)](https://github.com/qingzan0714/alter/releases/latest/download/Alter-x64-setup.exe)

Neither build is signed with a paid certificate, so the system stops it once on first launch. It is not malware: on a Mac click "Open Anyway" in Privacy & Security; on Windows, if "Windows protected your PC" appears, click "More info" → "Run anyway". See [docs/install.md](docs/install.md#first-launch). There is no Intel Mac build yet.

Open it once. Alter installs the `alter` command and adds the `alter-browser` skill to the agents on your computer.

### 2. Add only the skill

```bash
npx skills add qingzan0714/alter
```

The first time your agent runs a browser task, it asks you to download the app.

### 3. Let your agent set it up

Paste this into your agent:

```
Set up Alter for me: https://github.com/qingzan0714/alter. Follow docs/install.md.
```

## Try it

Tell your agent:

```
Use alter-browser: in my "MY-01" window, open Seller Center and list today's new orders.
```

The agent picks the window, opens its own tabs, and reports back when it's done.

## What it does

| | |
|---|---|
| **One identity per window** | Logins, cookies, fingerprint and proxy IP are kept per window. Add a proxy when you create the window; no extension needed. |
| **Uses the accounts you're signed in to** | The agent works in dashboards you've already logged in to. You never hand it a password. |
| **Leaves your page alone** | The agent works in its own tab group. Your tabs, mouse and current page don't move. |
| **Many windows at once** | One agent per window, or one script across a group of windows. |
| **You can watch and stop it** | Every step shows a cursor and a note. Logins, CAPTCHAs and payments are handed back to you. |
| **One script, not one click at a time** | The agent writes several steps as one JavaScript snippet and Alter runs it in one go: fewer round trips, fewer tokens. |
| **Your data stays local** | Profiles, cookies and proxy credentials stay on your computer. |

## Benchmarks

| Model | Browser | Avg time | Success | Avg tokens | Avg calls |
|---|---|---:|---:|---:|---:|
| Claude Opus 5.5 | Alter | 42.8 s | 6/6 | **59K** | **5.5** |
| | EGO Lite | **39.8 s** | 6/6 | 62K | 9.0 |
| GPT 6.2 Sol | Alter | **86.6 s** | 6/6 | **420K** | **3.2** |
| | EGO Lite | 91.7 s | 6/6 | 478K | 5.8 |
| Gemini 4 Neon | Alter | **98.1 s** | 6/6 | **38K** | **3.3** |
| | EGO Lite | 100.2 s | 6/6 | 44K | 5.8 |

- **Reliability:** every run passed on both browsers, 36 of 36.
- **Tokens:** with Alter, all three models used 5% to 14% fewer tokens.
- **Calls:** with Alter, all three models made about 40% fewer calls. The longer the task, the bigger the gap: on the long task Alter needed 4 to 8 calls and EGO Lite 9 to 12.
- **Speed:** about the same. GPT 6.2 Sol and Gemini were slightly faster on Alter; Opus was slightly faster on EGO Lite.

Method: three multi-step tasks on public test sites, one short, one medium and one long:
- short: page through a 4-page catalogue and compute stats;
- medium: download a file, parse it, fill in a form, then upload a receipt;
- long: delete, edit, add and sort rows in a table.

Each task ran twice on each browser, so every cell above averages 6 runs. The prompts were identical:
- GPT 6.2 Sol ran in Codex;
- Gemini 4 Neon ran in the Antigravity CLI;
- Opus 5.5 ran as a Claude Code subagent.

Answers were graded automatically against fixed checks. Token counts are what each CLI reports; each vendor counts differently, so compare within a model, not across models. In the calls column:
- GPT and Gemini count browser CLI calls;
- Opus counts all tool calls, including reading the skill.

This is a small sample, so expect some variance. The tasks, scripts and every raw run are in [`bench/`](bench/) so you can rerun them.

## What's in this repository

| Path | Contents |
|---|---|
| `skills/alter-browser/` | The skill agents read: commands, the script API, safety rules, and notes for Amazon, 1688, Lazada, Shopee, TikTok Shop and FastMoss |
| `.claude-plugin/`, `skills/alter-browser/agents/` | Plugin manifests for Claude Code and Codex |
| `bench/` | Benchmark tasks, runner and results |
| `docs/` | Install guide and command reference |

The Alter app is a free download and is not part of this repository.

## Acknowledgements

Alter's browser kernel is built on the Chromium patch series and launcher from [Fury](https://github.com/furyteamtop/fury-antidetect-browser). Thanks to the Fury team for open-sourcing their work. Our modified launcher is published at [qingzan0714/alter-launcher](https://github.com/qingzan0714/alter-launcher) under AGPL-3.0. Full third-party licenses are listed in the app under Third-Party Notices.

## License

The contents of this repository are released under the [MIT License](LICENSE). The Alter app is proprietary, except its launcher, which is open source under AGPL-3.0 (see Acknowledgements).
