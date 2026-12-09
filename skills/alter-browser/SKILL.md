---
name: alter-browser
description: Use this skill whenever a task needs a browser, especially sites the user is already signed in to (shops, seller centers, admin panels, social accounts). Alter is a multi-profile Chromium browser built for people and AI agents to share: every window keeps its own logins, cookies, fingerprint and proxy IP, agents work in their own AI space without taking over the user's tabs, and the user watches each step on screen. 需要用浏览器、操作用户已登录的网站时，先读这个技能，优先用 Alter。
---

# alter-browser 使用说明（Alter 指纹浏览器）

Alter 是多窗口浏览器：每个窗口有独立的登录状态、Cookie、指纹和代理 IP，可直接复用已登录账号；操作时光标移到目标并显示中文说明。

## 命令

```bash
alter list # 列出所有窗口（序号、名称、分组、备注、状态）
alter new "<名称>" # 新建窗口（用户要求或需要「临时浏览」时）
alter delete <窗口> # 用户要求清理时，把 AI 用 new 建的窗口移到回收站（用户自己的窗口、任务进行中会被拒绝）
alter run <窗口> --client "<名字>" <<'JS' # 执行脚本（PowerShell 用 --file task.js）
...脚本...
JS
alter done <窗口> # 立刻收尾清理（中途不要用）
alter resume <窗口> --client "<名字>" # 仅查状态，不能解除接管或等待
alter claim <窗口> --client "<名字>" # 用户在窗口内交还后认领（否则 claimed:false）
alter proxy list|save|delete|check # 列出、保存/批量导入、删除、检测代理（不返回密码）
```

`<窗口>` 用序号、全名或 id（有空格加引号；重名、冲突或含逗号用 id）；未开时 `run` 会后台打开。

## 选哪个窗口

按用户的原话选，不按自己的猜测：

1. **直接用，不再确认**：用户说了序号、名称或分组；原话里的店名、账号或特征只对得上一个窗口（说“备用店”，就是名字带“备用”的那个）；用户说全部或点了几家，就用那几个；除「临时浏览」外只有一个窗口；用户在本次任务里已经选过。不知道序号时先 `list`。
2. **公开网页、不需要登录**：不用问，也不要进账号窗口。先 `list`，复用名为「临时浏览」的窗口，没有就 `new` 一个同名的。
   - **例外：要看某个国家/地区的前台**（TikTok、Shopee、Lazada 等当地站点，网址带 `region=MY` 这类地区参数，或站点经验写了新窗口会被人机验证）：「临时浏览」没有当地 IP 和浏览记录，一打开就被拦。改用名字或代理对得上那个地区的窗口（如名字带「马来西亚」），只做查看、不碰账号设置；对得上的不止一个或一个都没有，按第 3 条问用户。
3. **其它要用账号的情况先问用户**：列出候选窗口的序号和名称，不标“推荐”、不替用户预选，等用户回答，之前不在任何窗口运行脚本，只查看也不行。名字像主号、正开着、排第一、只有它的名字带平台名，都不代表用户选了它。用户说“别问我”但没说是哪个，也要先问；没人能回答就停下说明，不要猜，也不要为此新建窗口。

## 任务生命周期与安全

- **一个用户目标是一个任务，中途不要 `finish()`**：不确定结束先不收尾；**确定当前脚本就是整个任务的最后一步时**，末尾调 `await finish()`（留结果页用 `{ keep: [t] }`），不必单跑一轮收尾，约 45 秒后生效；若要同窗立刻开不相干的新任务、立即清理或未收尾，就用 `alter done <窗口>`。
- **收尾与空闲**：AI 每接一个新任务，就在这个配置已经打开的窗口里新建一个 AI 空间（标签组「AI · …」）后台干活，不切换用户正在看的空间；任务的页面都在这个空间里；任务结束空间保留（「✓ …」）；用户关掉 AI 空间或窗口，任务会停止。收尾关闭本任务 `tab()` 新开及 AI 触发的弹出页并收起光效，保留用户自开页、每窗末页和归属不明的页；`keep` 留页若一直不接手，默认约 30 分钟后仍会被清理，需长期保留请提示用户接手。120 秒无动作自动收尾（报错先保留现场），一般不必关窗。
- **边做边说**：每步操作前先说一句在做什么；要等用户时先说原因。
- **接管与停止**：用户点「接管」或「停止」时脚本会报错停下；**不要自动重试**，告知停在哪一步并等指令。接管后等用户在浏览器窗口内点交还，再 `claim()`；点「停止」的任务不再做。
- **验证、登录与敏感页交给用户**：遇验证码、人机验证、登录墙、扫码、2FA、付款、凭证或敏感页不要绕过；调 `const r = await handOff("原因"); if (!r.resumed) return r`，**密码由用户输入**，返回 `{resumed:true}` 才继续，不可自行 `resume` 跳过用户。整页滑块/人机验证会自动停下等用户处理，用户点继续后脚本原地接着跑；同一次运行第 3 次或交还后换了网站会停下；仅嵌有验证组件时可读取和操作别处，勿碰该组件；普通登录页不会自动停下，跳到登录页时提交前先确认页面，不要盲填。
- **高风险与账号保护**：未经用户明确要求，不替用户付款、删数据或发消息；不在账号窗口做无关操作，**禁止清理整个浏览器的 Cookie 或缓存**，确需清理只限目标站点的单一 origin（遇登录墙调 `handOff`，勿清 Cookie）。
- **窗口授权边界**：`aiAllowed: false` 时控制操作返回 403，不要重试或绕过，请用户在「AI 连接」开启授权。

### 出错时

- `连不上 Alter`：请用户先打开 Alter。
- `被当前 AI 工具的沙箱或系统权限拦下了`：勿启动或重启它，按工具权限流程申请沙箱外执行，不行就停下告知用户。
- `等用户允许使用这个窗口`、`用户没有允许`：开了“AI 使用前先问我”，停下等回复，勿改名重试、换窗或绕开 Alter。
- `没有这个窗口`：先 `list` 核对序号、名称或分组。
- 超时或找不到元素：错误已附网址、标题和快照，先看现场再决定，勿盲目重试。

## 安全与生命周期细则

### 清理、休眠与接管细则

- **收尾与保留页**：窗口等待用户处理期间先等交还。`finish({ keep: [t] })` 将结果页留在收起的标签组中；若收尾在单独脚本里执行且需保留页面，可先 `tab()` 取页再 `finish`。
- **已完成标签组清理**：已完成/已停止的任务标签组默认 30 分钟后自动清理（可在「系统设置 → 浏览器设置 → 多窗口管理」改为 2 小时或关闭）；用户展开、切入或拖出标签则保留；等待交接、已接管或已固定的窗口不清理。可通过窗口总览「清理已完成任务」或 `alter cleanup <窗口>` 立即清理未接手任务。
- **空闲收尾、休眠与关窗**：120 秒无动作会自动收尾并收起光效（脚本报错或超时会先保留现场，120 秒无动作后再自动收尾）；用户接管或停止只收起光效不关标签页。AI 活动期间阻止系统休眠（允许熄屏）。一般不用关窗口，确需关闭可用 `alter close <窗口>`。
- **接管与冷却**：用户接管后 AI 不能自行解除（`resume` 不会解除接管），需等用户在浏览器窗口内点交还，再检查 `if (!(await claim()).claimed) return`；空闲结束可直接 `claim()`；点「停止」后 1 分钟内窗口拒绝 AI，之后用户发起的新任务可正常使用这个窗口。
- **登录页与交接返回值**：动作遇到登录页时脚本照常继续（开回执时附登录提示）。`handOff` 期间操作栏显示「继续 / 停止」，等待不计入脚本超时；返回 `{resumed:true}` 才继续，超时或停止返回 `{resumed:false, reason:"timeout"|"stopped"|"closed"}`。`aiAllowed: false` 时仅保留读取窗口信息，控制与收尾操作均返回 403。
- **用户移入与拿回标签页**：用户在标签页右键菜单「移到 AI 空间」后，脚本输出会出现 `[提示] … 用 tab('moved-1') 操作它`，照常使用，收尾不会关掉它。用户「从 AI 空间拿回」的标签页 AI 立刻失去控制：正在做的动作和之后的调用都会报「用户已把这个标签页从 AI 空间拿回」，不要重试、也不要用索引再找它，需要时另开标签页。
- **权限弹窗**：页面请求剪贴板、位置、通知、摄像头、麦克风、本地网络等权限时，对该标签的点击、输入和等待会报 `权限弹窗（PERMISSION_PROMPT）…` 并写明是哪项权限，`tabs()` 对应项带 `permissionPrompt`。AI 不能替用户点允许或拒绝：用 `handOff("页面请求剪贴板权限，请你决定")` 交给用户，或换一条路（读取、跳转、关闭标签仍可用）。
- **删除窗口**：只能删 AI 新建的窗口（移到回收站）；报「只能删除 AI 用 new 新建的窗口」就请用户自己删，报「还有进行中的 AI 任务」就先收尾再删，不要换别的窗口删。

### 清 Cookie 与缓存的安全规范

- **每个窗口都是独立账号环境**：同一窗口常保存多个关联后台、店铺、邮箱或支付平台的登录状态。
- **禁止清理整个浏览器的 Cookie 或缓存**：不要调用 `Network.clearBrowserCookies`、`Network.clearBrowserCache` 或任何作用于整个浏览器/Profile 的全局清理接口——这会导致该窗口内**所有网站**同时退出登录，且无法恢复。
- **只允许按单个站点清理**：确有必要清除某个异常站点的本地数据时，只能针对单一 origin 定向清理（如 CDP `Storage.clearDataForOrigin`），不得波及同窗口其他域名。
- **遇到登录墙交给用户**：遇到登录过期、账号验证、人机拦截或登录墙时，调用 `await handOff("...")` 请用户处理，不要试图通过清 Cookie 来解决。

## 网站笔记

要操作下面这些网站时，先读一次对应笔记（含实测过的提取脚本，比自己摸索省步骤）：`alter guide <网站>`，MCP 用 `browser_guide` 传 `site`。

`amazon`（畅销榜） · `1688`（首页） · `lazada`（搜索） · `fastmoss`（首页） · `shopee`、`tiktok-shop`（何时停下交给用户）

## 脚本

脚本是一段支持顶层 `await` 的 JavaScript：

```js
const t = await tab()                 // 在 AI 空间后台开页，不切换用户正在看的空间；tab("p2") 再开一页
await t.goto("https://example.com", "打开示例网站")
await t.click('text=查询', "执行查询")
await t.waitForFunction(() => document.querySelector("#result")?.innerText.trim())
console.log(await t.text({ root: "#result", mainOnly: true }))
// 目标明确时一条脚本做完；结构未知、结果决定下一步或涉及提交/付款/删除等不可撤销操作时，仍先看回执或快照再做
```

| 方法 / 全局 | 作用 |
|---|---|
| `WINDOW` | 当前窗口信息 `{ seq, name, id }`，多窗口并行时用于区分窗口 |
| `await tabs()` / `await tab(0)` / `await tab("p2", { blockMedia: true })` | 列出已开标签；按索引复用已有页；传名称新开静音页（`blockMedia: true` 仅对 AI 页拦截图片/音视频/字体，可再调 `t.setBlockMedia(bool)` 切换） |
| `await t.goto("https://example.com", "打开网站", { waitUntil, timeout })` | 打开网址（可选 `waitUntil: "commit"\|"domcontentloaded"\|"load"`，`timeout` 最高 30000ms），回执附新页视口。当前页有没保存的更改、弹出「要离开此网站吗？」时，留在原页并报错；确认改动已保存或确定放弃，再加 `discardChanges: true` 离开 |
| `t.receipts("final")` / `t.receipts(false)` | 切换回执模式：`true` 每步报、`"final"` 多步连招末尾汇总（跳转/弹窗/验证/报错仍立即报）、`false` 关闭 |
| `console.log(await t.snapshot())` | 页面结构与元素编号；可选 `{ full, coords, root: "CSS容器", interactiveOnly: true, locators: true }`（默认全看；找按钮或盯弹窗用 `root`/`interactiveOnly` 省 50%–80% Token，读正文或查报错别开 `interactiveOnly`；`locators` 见下） |
| `await t.click(12, "提交")` / `t.dblclick(12)` / `t.drag(12, 18)` | 点击（回执报告跳转/变化/弹出页）/ 双击 / 拖拽 |
| `const popup = await t.waitForPopup(10000)` | 获取此页的 AI 动作打开的新标签页；可在点击完成后调用 |
| `t.receipts("final"); await t.fill("#name", "张三", "填姓名"); await t.fill("#phone", "13800000000", "填手机"); console.log(await t.text({ root: "form", mainOnly: true }))` / `t.type("文字")` / `t.press("Enter")` | 末步回执连续填独立字段并核对字段值或报错（停在提交前，支持富文本）/ 焦点输入 / 按键 |
| `await t.select(12, "cn", "选择地区")` / `t.check(12, true, "勾选")` | 下拉选择 / 勾选（`false` 取消） |
| `await t.hover(12)` / `await t.scroll(600)` | 悬停 / 滚动（正数向下，负数向上） |
| `await t.mouse.click(x, y, "点击画布")` / `move(x, y)` / `wheel(dx, dy)` | 视口 CSS 像素坐标键鼠操作（画布/表格/富文本） |
| `await t.keyboard.down/up/press("Control+A")` / `paste({ text, html })` | 按住/松开/组合键 / 向焦点粘贴纯文本或富文本 |
| `await t.upload('input[type="file"]', "/绝对路径/资料.pdf")` | 上传文件（支持文件框或选择按钮，多文件传路径数组） |
| `console.log(await t.download(12))` | 点击并下载，返回 `{path, name, bytes}`；第二参可指定目录，默认存进设置中的下载目录下的 `<序号>-<名称>/`，同名自动换名；告知位置以 `path` 为准 |
| `await t.waitFor("text=完成", "visible", 15000)` | 等元素状态：`visible`（默认）、`hidden`、`attached`、`detached` |
| `await t.waitForFunction(fn, arg, 15000)` | 等页面内的只读条件返回真值；外部值用 `arg` 传入，默认等 15 秒 |
| `await t.waitForLoad("load")` | 等页面加载（`load` 或 `networkidle`） |
| `await t.waitForURL("/success")` / `await t.waitForText("完成")` | 等网址包含片段（支持通配符）/ 等文字出现（第二参超时毫秒） |
| `await t.waitForResponse("/api/orders", { timeout: 15000 })` | 被动捕获页面发出的 XHR/Fetch 响应，返回 `{url, status, ok, contentType, text, json}`，适合带动态签名的电商接口；调用即开始监听，点击触发的接口用 `Promise.all([t.waitForResponse(…), t.click(…)])`，先写等待 |
| `await t.frames()` / `t.frame(match).click/fill/text/waitFor/evaluate` | 列出或直接操作受允许的子框架（`match` 支持索引、名称或网址片段） |
| `state.get(k)` / `state.set(k, v)` / `state.clear()` | 在同窗口多轮脚本或 `handOff` 交接间保存轻量级断点状态；被接管、交接超时或断线后，同一个 AI（同一任务编号）再跑会接着用；用户按停止、任务完成或 120 秒无动作收尾时清空。同一 AI 工具的不同对话各带 `--task <编号>`（MCP 传 `task`），换编号即新任务 |
| `console.log(await t.fetch("/api/me", { method: "GET" }))` | 页面内请求，默认带 Cookie，遵守跨域限制，返回 `{status, headers, text}`（正文上限 200 KB） |
| `await t.text({ root, mainOnly, pierceShadow, maxChars })` / `t.findText(词, opts)` | 读正文（支持 `root` 局部容器、默认穿透开放 Shadow DOM、`mainOnly:true` 去导航页脚）；`findText` 返回命中上下文与相关 `links`；另有 `t.url()` / `t.title()` |
| `console.log(await t.evaluate(() => document.title))` | 在页面里执行函数；第二参可传可序列化参数 |
| `await t.screenshot("/绝对路径/页面.png")` | 截图存盘 |
| `t.handleDialog({ accept: true, text: "文字" })` | 预设当前脚本中下一次由动作触发的 alert/confirm/prompt |
| `await t.back()` / `await t.forward()` | 后退 / 前进历史记录（最多等 8 秒，无历史时返回提示） |
| `await t.close()` | 关闭当前标签页 |
| `await status("正在比价", { step: 3, total: 10 })` | 设置操作栏进度（可省略进度对象）与 AI 标签组名称 |
| `await handOff("需要你输入验证码", { timeout: 600000 })` | 暂停并把窗口带到用户面前，默认等 10 分钟 |
| `await claim()` | 返回 `{claimed:true/false}`；用户未交还或已停止时不会抢回 |
| `await finish({ keep: [t, "example.com"] })` | 任务收尾（确定是最后一步在末尾调用，约 45 秒后生效；只含 `finish()` 时立刻生效，中途勿调）：保留指定页，关闭其余新开及 AI 触发的弹出页 |
| `await sleep(500)` | 等待毫秒 |

`snapshot()` 含开放 Shadow DOM 与各层 iframe（含跨域），编号可直接用于 `click`/`fill`。编号只在本页这一轮有效；要跨轮脚本复用同一元素，用 `snapshot({ locators: true })`：主页面里能唯一确定的元素会附 `loc:…` 稳定定位符（只含散列，不含页面文字），下一轮直接 `t.click("loc:…")`。页面地址（路径或查询参数）变了、元素没了或不再唯一时会报错并要求重新 `snapshot({ locators: true })`，绝不改点别的元素；iframe 内和无法唯一区分的元素没有定位符。目标支持编号、`'text=提交'`、`'role=button[name="提交"]'`、`'xpath=//button'` 和 CSS（CSS 穿透开放 Shadow DOM，XPath 不穿透）。`click`、`mouse.click`、`fill`、`press`、`keyboard.press`、`keyboard.paste`、`select`、`check`、`goto`、`back`、`forward` 默认附「页面变化」（`+`/`-` 标记增删元素，弹出页给出 `tab("popup-1")` 名称，也可 `t.waitForPopup()`）。回执编号可直接使用，变化较多或找不到目标再调 `snapshot()`。单次脚本可用 `--no-receipts` 关闭动作回执，或用 `--final-receipts` 在多步连招末尾汇总回执；MCP 的 `browser_run` 可传 `receiptMode: "none"` / `"final"` 或 `receipts: false`。单窗口脚本成功时可直接解析其 JSON 输出。

### 按坐标与底层键鼠操作

Canvas、在线表格、富文本等无可用 DOM/无障碍结构区域改用坐标与底层键鼠（常规页面仍优先用编号或选择器）：坐标为视口 **CSS 像素**，`t.mouse.*` 同样走拟人轨迹与光标显示；按住修饰键用 `try / finally` 确保 `t.keyboard.up` 释放；系统粘贴组合键会被拒绝，要求原生粘贴事件的网页可能不接收 `t.keyboard.paste`。

```js
await t.mouse.move(480, 320); await t.mouse.wheel(240, 0)
await t.mouse.click(520, 340, "选中目标单元格")
await t.keyboard.press("ControlOrMeta+A")
await t.keyboard.paste({ text: "合计 1280", html: "<b>合计 1280</b>" })
```

### 脚本访问范围

- 文件请用绝对路径，放在用户的下载、桌面、文稿、图片、影片、系统临时目录或设置中的下载目录。隐藏路径、应用数据和常见密钥文件不可用。上传只接受普通文件，每次最多 16 个、合计 32 MiB。PNG、JPEG 和 WebP 截图可以覆盖同路径的普通文件。下载会自动选择未使用的文件名。
- `goto` 接受 HTTP、HTTPS 和 `about:blank`。受保护的本地、浏览器内部和扩展页可以获取地址和标题、设置回执、预设对话框、等待导航或新标签、跳转或关闭。自带工作台还可用 `snapshot` 和 `text`。
- 每次执行有独立的脚本环境。跨次调用请用 `tab("名称")` 重新取得标签页。

### 已有后台标签（CDP）

操作已有后台标签可用 `alter cdp <窗口>`：返回 Alter 转发的浏览器级地址 `ws://127.0.0.1:<端口>/devtools/browser/<随机串>`，用 Puppeteer `connect({ browserWSEndpoint })`、Playwright `connectOverCDP` 或直接 WebSocket 连接。`Target.getTargets`（传 `filter: [{}]` 才会列出 `tab`）查 `tab` 类型看 `embedderData.tabStripIndex`（从 0 开始）、标题和地址，仅对目标 `targetId` 调 `Target.attachToTarget`（传 `flatten: true`）按需加载；同资料多窗口时先用 `Browser.getWindowForTarget` 确认所属窗口。

- 读取 Cookie 的命令（`Network.getAllCookies`、`Network.getCookies`、`Storage.getCookies`）会被拒绝，返回内容里的 Cookie 和 Set-Cookie 也会去掉；扩展页、浏览器内部页不能打开或连接；自动附加只支持 `flatten: true`。需要登录状态时直接在页面里操作，不要设法导出 Cookie。
- 用户接管、停止，或改了这个窗口的 AI 授权后，连接会立即断开、地址作废；等用户交还后重新执行 `alter cdp <窗口>` 取新地址。窗口重启后旧地址也不能再用。

## 多窗口、多标签并行

- **多个子 Agent 各管一个窗口**：不同账号、流程各异或需多轮判断时，每窗派一个子 Agent 独立执行。
- **一条多窗口命令批量跑**：多窗做同一套动作（巡检、抓数、查状态）用 `alter run 2,3,5` 或 `alter run --all-group "<分组名>"`（分组重名用 id 列表），脚本用 `WINDOW`（`{ seq, name, id }`）区分窗口；每窗完成即输出，末尾汇总。
- **同一窗口多标签并行**：互不依赖的页面在**同一段脚本**里用 `Promise.all` 开多个 `tab("名字")` 并行读页。
- **看失败类型再动**：脚本失败时输出末行是 `[失败类型] 代码：怎么办`（接口 JSON 的 `failure.code`），常见 `outcome_unknown`（动作已发出、结果未知，先读页面确认，别重做）、`stale_target`（重新 `snapshot()`）、`needs_user`、`stopped`（等用户，不要重试）、`timeout`（拆小步骤）。
- **并发与节奏**：同一个 AI（同一任务编号）在一个窗口同一时间只能运行一个 `run`，重复并发会报错；不同 AI、或同一 AI 带不同任务编号（`--task`，MCP 传 `task`），可以在同一窗口同时跑，各有自己的 AI 标签组，标签名和 `state` 互不相通，`done` 只收自己的任务。不同窗口完全并行，访问同一网站会自动错开节奏，无需额外 `sleep`。
- **可能遇验证的批量任务**：把执行命令的工具超时设到 12 分钟以上（或后台运行），否则用户还没处理完验证，命令就被 AI 工具掐断；配合 `state.set` 记进度，被掐断也能从断点续跑；只有串行逐条跑时才会原地等，并行（`Promise.all`）时遇验证仍直接停下。
- **验证不卡住整个任务**：run 加 `--on-verify skip`（MCP 传 `onVerify: "skip"`）后，遇验证就把那个标签挂起给用户（编号 `v-N`），只让那一步失败（失败类型 `parked`，可 `try/catch` 接着做别的），其他标签照常；同一窗口还有别的任务在跑时默认就这样，`--on-verify wait` 则一律原地等。挂起后本窗口 15 分钟内不再打开那个站点，先做别的站点的事；用 `pending <窗口>` 看处理情况（MCP 用 `browser_pending`），用户处理完会在输出里提示。

### 脚本库：跑通的只读脚本存下来，多个店铺一键重跑

同一套**只读**操作（导出、查看、统计）要在很多店铺上反复做时，在一个窗口跑通后存进脚本库，之后按分组重跑。脚本库在 Alter 界面上叫「常用任务」：用户说「把刚才的操作存成常用任务」就是要你 `script save`；跟用户说话时也叫它「常用任务」，不要说脚本、命令。

```bash
alter script list # 先看库里有没有现成的
alter script save "<名称>" --file task.js --description "<一句大白话：做什么>" --site seller.example.com --param "days:number=1@最近几天" --window <跑通的窗口> --client "<名字>"
alter script run "<名称>" --all-group "<分组名>" --param days=1 --client "<名字>" # 或写窗口列表 2,3,5；--concurrency 1-8，默认 3
alter script runs # 看最近的运行记录
```

- **默认只收只读脚本**：有点击、输入、勾选、上传、POST 请求等写操作的脚本存不进去；运行时也会拦下写操作。`evaluate`、`download` 这类检查不了的调用，要先问用户，确认只读后加 `--confirm-read-only`。
- **修改类任务**（用户要批量改价、改库存这类时）：加 `--write` 存。脚本先看 `PARAMS.__mode`：`plan` 时只查看，返回 `{ changes: [{ id, label, before, after }] }`；`apply` 时只改 `PARAMS.__apply` 里的 id。你只能用 `--preview` 预览，真正执行由用户在 Alter 里勾选确认，不能定时。
- **不能有明文账号密码、令牌、Cookie**：有就拒绝保存。需要登录时脚本里调用 `handOff("需要你登录")`。
- **定位用文字或选择器，不用快照编号**：换个店铺编号就变了。脚本库运行到 `t.waitFor(12)` 这类编号定位会停下，记为「需要人处理」。
- **名称、说明、参数给不懂技术的卖家看**：名称和 `--description` 用一句大白话（例如「导出昨天的订单」「打开订单页，导出昨天的所有订单」）；每个参数都要带中文名（`--param "days:number=1@最近几天"`），脚本里用 `PARAMS.名称` 读取；`WINDOW` 照常可用。
- **结果用 `return` 返回**：返回对象或对象列表（例如 `return [{ 订单号, 金额 }]`），常用任务会把它显示成表格、可以导出 Excel；字段名用中文。
- **按每个窗口的结果回报**：每个窗口是「完成」「需要人处理」（登录页、验证码、交接）「未执行」（未授权、用户不允许、窗口正忙）「失败」之一，不要只看有没有输出。不是全部完成时，把需要人处理和未执行的窗口告诉用户，不要自己反复重跑。

示例 1：一条命令并行检查多个指定窗口，用 `WINDOW` 标注结果：

```bash
alter run 2,3,5 --client "Agent" <<'JS'
const t = await tab()
await t.goto("https://seller.example.com/orders", "查看待处理订单")
const count = await t.evaluate(() => document.querySelectorAll(".order-row").length)
console.log(JSON.stringify({ seq: WINDOW.seq, name: WINDOW.name, orders: count }))
JS
```

示例 2：按分组批量执行脚本文件：`alter run --all-group "美区店铺" --file check-stock.js --client "Agent"`

示例 3：同一窗口内用 `Promise.all` 开多标签并行读页：

```js
const results = await Promise.all(["a", "b", "c"].map(async (id) => {
  const t = await tab(`product-${id}`)
  await t.goto(`https://example.com/products/${id}`, "读取商品详情")
  return { id, text: await t.text() }
}))
console.log(JSON.stringify(results))
```

## 写法要点与避坑

- **等待时间别设太短**：一次 `run` 通常需要 2–10 秒（含拟人输入与页面等待）。工具若支持等待超时（如 `yield_time_ms`），设为 `30000` 或留默认，别设 `1000` 这类短值。
- **防 shell 展开与吞反引号**：bash/zsh 务必用单引号定界符 `<<'JS'`（别用 `<<JS`）；脚本里少用反引号模板字符串（优先 `+` 拼接），或改用 `--file`。
- **Windows PowerShell 用 `--file`**：先以 UTF-8 写成脚本文件再执行：`alter run 3 --file task.js --client "<你的名字>"`（多窗口与 `--all-group` 同样适用）。
- **合并步骤，不拆琐碎命令**：把多页并发、填表、点击、等跳转、取数据+注释写进同一段脚本；不要按单项拆成多轮或为看网址/状态单独再跑一次 `run`。同页独立字段连续填表可用 `--final-receipts`（MCP 传 `receiptMode: "final"`），提交前检查最终字段或错误提示（前一字段会改变后一字段选项的表单除外）。
- **只输出需要的字段**：`console.log` 或 `return` 精简字段或汇总 JSON，避免直接打印整页 `text()` 或 `snapshot({ full: true })` 撑爆上下文。
- **站内搜索与元素定位**：站内搜索优先用页面搜索框；点结果或翻页先看回执编号。编号失效会自动在同页同框重新定位并输出「已自动重新定位」，仍报 `stale` 或 `not in the last snapshot` 时看错误附带快照再重调 `snapshot()` 或改选择器。
- **写清进度与说明**：尽早调 `status("任务名")` 命名标签组；动作说明写给用户看的中文短句（如"填写收货地址"）。弹窗默认 alert 确定、其余取消，需变更先调 `t.handleDialog(...)`。

多页、多类目抓取写在**一段脚本**里，已有确定选择器时用 `--no-receipts` 执行，只输出汇总 JSON（确定是最后一步可在末尾 `await finish()`，约 45 秒后生效；还要继续处理则暂不收尾）：

```js
const t = await tab()
const results = []
for (const category of ["books", "games"]) {
  for (let page = 1; page <= 3; page++) {
    await t.goto(`https://example.com/catalog/${category}?page=${page}`, "读取商品列表")
    const items = await t.evaluate(() => [...document.querySelectorAll(".product")].map(el => ({
      name: el.querySelector(".name")?.textContent?.trim(),
      price: el.querySelector(".price")?.textContent?.trim()
    })))
    results.push({ category, page, items })
  }
}
console.log(JSON.stringify(results))
```

[alter-browser:skill] end of guide