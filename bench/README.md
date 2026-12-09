# 跑分

主 README 里那张表的任务、脚本和原始记录。

| 文件 | 内容 |
|---|---|
| `tasks-hard.json` | 三个任务：h01 短（多页选品统计）、h06 中（两站比价）、h05 长（下载单据、解析、填表、上传回执） |
| `run.mjs` | 运行器：同一个提示词交给 Codex、Claude Code 或 Antigravity 命令行，记录耗时、token 和命令调用次数 |
| `check.mjs` | 按固定标准判定每次结果是否正确 |
| `shims/` | 包在 `alter`、`ego-browser` 外面的计数脚本，只记调用次数，不改行为 |
| `run-1210.sh` | 2026-12-10 这一轮用的命令 |
| `opus-helper.mjs` | Opus 那一组用 Claude Code 子代理跑，这个脚本生成提示词并记结果 |
| `results-1210.jsonl` | 36 次运行的原始记录 |
| `summary-1210.txt` | 汇总 |

原始记录里，`finalAnswer` 只保留了最后的 JSON 答案，本机路径换成了 `~`；其余字段没动。记录里的浏览器名 `duokai` 就是 Alter（命令的旧名字）。

## 自己跑

需要装好 Alter 和 EGO Lite，以及要测的 Agent 命令行（`codex`、`claude` 或 `agy`）。

```bash
node run.mjs --agent codex --set hard --browser both --task h01,h06,h05 --runs 2 --out results.jsonl
node summarize.mjs --set hard --file results.jsonl
```

`--duokai-window` 指定 Alter 用哪个窗口（序号或名字，默认是 1 号窗口，建议用一个不登录账号的空窗口）。`node run.mjs --help` 看全部参数。
