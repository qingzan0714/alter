# 命令参考

打开一次 Alter 后，`alter` 命令装在 `~/.local/bin`。命令只和本机正在运行的 Alter 通信；Alter 没开时会报「连不上 Alter」。

`<窗口>` 可以写序号、全名或 id。名字有空格要加引号；重名或含逗号时用 id。

## 窗口

| 命令 | 作用 |
|---|---|
| `alter list` | 列出所有窗口：序号、名称、分组、备注、状态 |
| `alter new "<名称>"` | 新建窗口 |
| `alter delete <窗口>` | 把 AI 用 `new` 建的窗口移到回收站。用户自己建的窗口、正在跑任务的窗口会被拒绝 |
| `alter open <窗口>` / `alter close <窗口>` | 打开、关闭窗口 |

## 跑任务

| 命令 | 作用 |
|---|---|
| `alter run <窗口> --client "<名字>"` | 在窗口里执行一段脚本，脚本从标准输入读。窗口没开会在后台打开 |
| `alter run <窗口> --file task.js` | 从文件读脚本（PowerShell 里用这个） |
| `alter run 1,2,3 …` / `alter run --all-group <分组> …` | 同一段脚本在多个窗口里并行跑 |
| `alter done <窗口>` | 立刻收尾：关掉本次任务开的标签，收起光效。任务中途不要用 |
| `alter resume <窗口> --client "<名字>"` | 查看任务状态 |
| `alter claim <窗口> --client "<名字>"` | 用户在窗口里点「交还」之后，Agent 认领回来继续 |

`run` 的常用参数：

- `--client "<名字>"`：Agent 的名字，显示在窗口的光标说明里；
- `--on-verify wait|skip`：碰到人机验证时等用户处理，还是跳过这个窗口；
- `--final-receipts`：多步脚本跑完后再一次性汇总每步的回执，省 token 和时间；`--no-receipts` 完全不要回执。

例子：

```bash
alter run "临时浏览" --client "Claude Code" <<'JS'
const t = await tab()
await t.goto("https://example.com", "打开页面")
console.log(await t.text({ mainOnly: true }))
await finish()
JS
```

脚本里能用的方法（`tab`、`goto`、`click`、`fill`、`handOff`、`finish` 等）见技能文件 [SKILL.md](../skills/alter-browser/SKILL.md) 的「脚本」一节。

## 代理

| 命令 | 作用 |
|---|---|
| `alter proxy list` | 列出保存的代理，不返回密码 |
| `alter proxy save` | 保存或批量导入代理 |
| `alter proxy delete` | 删除代理 |
| `alter proxy check` | 检测代理能不能连通、出口 IP 在哪 |

## 文档

| 命令 | 作用 |
|---|---|
| `alter skill [--topic core\|actions\|safety\|parallel\|all]` | 打印技能文档的某一节 |
| `alter guide <网站>` | 打印某个网站的操作笔记，比如 `alter guide amazon` |
| `alter mcp` | 以 MCP 服务器的方式运行，给只支持 MCP 的 Agent 用 |
