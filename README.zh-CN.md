<div align="center">

# Alter

**多账号浏览器，AI Agent 可以直接用。**

[下载 macOS 版](https://github.com/qingzan0714/alter/releases/latest/download/Alter-arm64.dmg) · [下载 Windows 版](https://github.com/qingzan0714/alter/releases/latest/download/Alter-x64-setup.exe) · [文档](docs/) · [English](README.md)

</div>

Alter 是一个基于 Chromium 的多窗口浏览器。每个窗口有自己的登录、Cookie、指纹和代理 IP，开十个窗口就是十个互不相干的账号。

Claude Code、Codex、Cursor、Antigravity 这些 Agent 装上 `alter-browser` 技能，就能直接用这些窗口干活：打开你已经登录的后台，查订单、填表、导数据。Agent 在窗口里单独开一组标签，不会动你正在看的页面；它每点一下，窗口里都有光标和一句说明，你随时可以接手或停下。

## 演示

[![Alter 演示视频](assets/demo-poster.jpg)](assets/alter-demo.mp4)

点图片播放，68 秒。

## 安装

### 1. 下载 App

- macOS：[下载 Alter（Apple 芯片，macOS 12 及以上）](https://github.com/qingzan0714/alter/releases/latest/download/Alter-arm64.dmg)
- Windows：[下载 Alter（64 位）](https://github.com/qingzan0714/alter/releases/latest/download/Alter-x64-setup.exe)

两个安装包都没有付费签名，第一次打开会被系统拦一下，这不是病毒，放行一次就好：Mac 到「隐私与安全性」点「仍要打开」；Windows 出现「Windows 已保护你的电脑」时点「更多信息」→「仍要运行」。步骤见 [docs/install.md](docs/install.md#第一次打开)。Intel Mac 版还没有。

打开一次，Alter 会装好 `alter` 命令，并把 `alter-browser` 技能放进电脑上已有的 Agent。

### 2. 只装技能

```bash
npx skills add qingzan0714/alter
```

Agent 第一次跑浏览器任务时，会提示你下载 App。

### 3. 让 Agent 自己装

把这句话发给你的 Agent：

```
帮我装 Alter：https://github.com/qingzan0714/alter ，按 docs/install.md 的步骤来。
```

## 试一下

在 Agent 里说：

```
用 alter-browser，在「MY-01」窗口打开卖家中心，把今天的新订单列给我。
```

Agent 会选好窗口，开一组自己的标签，跑完把结果告诉你。

## 能做什么

| | |
|---|---|
| **每个窗口一个身份** | 登录、Cookie、指纹、代理 IP 按窗口分开存。新建窗口时填代理即可，不用另装插件。 |
| **用你已经登录的账号** | Agent 直接进你登录好的后台，不用把密码交给它。 |
| **不抢你的页面** | Agent 在自己的标签组里干活，你的标签、鼠标、当前页面都不动。 |
| **多个窗口一起跑** | 一个 Agent 一个窗口，或者一段脚本同时跑一组窗口。 |
| **看得见，停得下** | 每一步都有光标和中文说明。碰到登录、验证码、付款，Agent 会停下来交给你。 |
| **一次写完一段脚本** | Agent 把多个步骤写成一段 JavaScript，Alter 一次跑完，来回调用少，token 也省。 |
| **数据在本机** | 窗口资料、Cookie、代理账号都只存在你的电脑上。 |

## 跑分

| 模型 | 浏览器 | 平均耗时 | 成功率 | 平均 token | 平均调用次数 |
|---|---|---:|---:|---:|---:|
| Claude Opus 5.5 | Alter | 42.8 秒 | 6/6 | **5.9 万** | **5.5** |
| | EGO Lite | **39.8 秒** | 6/6 | 6.2 万 | 9.0 |
| GPT 6.2 Sol | Alter | **86.6 秒** | 6/6 | **42.0 万** | **3.2** |
| | EGO Lite | 91.7 秒 | 6/6 | 47.8 万 | 5.8 |
| Gemini 4 Neon | Alter | **98.1 秒** | 6/6 | **3.8 万** | **3.3** |
| | EGO Lite | 100.2 秒 | 6/6 | 4.4 万 | 5.8 |

- **稳定性**：两边都是 36 次全部通过。
- **token**：三个模型用 Alter 都更省，少 5% 到 14%。
- **调用次数**：三个模型用 Alter 都更少，大约少 40%。任务越长差得越多：长任务里 Alter 要 4 到 8 次，EGO Lite 要 9 到 12 次。
- **速度**：基本持平。GPT 6.2 Sol 和 Gemini 用 Alter 略快，Opus 用 EGO Lite 略快。

测试方法：3 个公开测试网站上的多步任务，短、中、长各一个：
- 短：翻完 4 页书目并统计；
- 中：下载单据，解析后填表，再上传回执；
- 长：在表格里删、改、增、排序。

每个任务在两个浏览器上各跑 2 次，所以表里每一格是 6 次的平均。提示词完全相同：
- GPT 6.2 Sol 用 Codex 跑；
- Gemini 4 Neon 用 Antigravity 命令行跑；
- Opus 5.5 用 Claude Code 的子代理跑。

结果由脚本按固定标准自动判定。token 是各家命令行自己报的，三家算法不同，只能在同一个模型里比，不能跨模型比。调用次数这一列：
- GPT 和 Gemini 记的是浏览器命令的调用次数；
- Opus 记的是全部工具调用，包括读技能文档。

样本不多，数字会有波动。任务、脚本和每一次的原始记录都在 [`bench/`](bench/)，可以自己复现。

## 仓库内容

| 路径 | 内容 |
|---|---|
| `skills/alter-browser/` | Agent 读的技能：命令、脚本 API、安全规则，以及亚马逊、1688、Lazada、Shopee、TikTok Shop、FastMoss 的网站笔记 |
| `.claude-plugin/`、`skills/alter-browser/agents/` | Claude Code 和 Codex 的插件配置 |
| `bench/` | 跑分任务、运行脚本和结果 |
| `docs/` | 安装说明和命令参考 |

安装包在 [Releases](https://github.com/qingzan0714/alter/releases) 里免费下载；App 本身的源码不在这个仓库。

## 致谢

Alter 的浏览器内核基于 [Fury](https://github.com/furyteamtop/fury-antidetect-browser) 的 Chromium 补丁和启动器构建，感谢 Fury 团队把这些工作开源。我们改过的启动器源码公开在 [qingzan0714/alter-launcher](https://github.com/qingzan0714/alter-launcher)（AGPL-3.0）。完整的第三方许可证见 App 内的「第三方声明」。

## 许可证

本仓库内容使用 [MIT 许可证](LICENSE)。Alter App 不开源，其中的启动器按 AGPL-3.0 单独开源，见上方致谢。
