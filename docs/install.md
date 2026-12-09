# 安装

1. [下载 Alter](https://github.com/qingzan0714/alter/releases/latest/download/Alter-arm64.dmg)（Apple 芯片，macOS 12 及以上），把 Alter 拖进「应用程序」，然后打开。第一次打开要多点一步，见下面「第一次打开」。
2. 第一次打开时，Alter 会：
   - 安装 `alter` 命令到 `~/.local/bin`；
   - 把 `alter-browser` 技能装进 Claude Code（`~/.claude/skills`）、Codex、Cursor。
3. 在终端运行 `alter list`，能看到窗口列表就说明装好了。

## 第一次打开

Alter 的安装包没有经过苹果公证，第一次打开时 macOS 会提示「无法验证开发者」或「Apple 无法检查其是否包含恶意软件」。这是没付苹果开发者年费的软件都会遇到的提示，不是文件坏了。

1. 双击 Alter，看到提示后点「完成」关掉；
2. 打开「系统设置 → 隐私与安全性」，拉到最下面，在「已阻止使用 Alter」旁边点「仍要打开」；
3. 再确认一次「打开」，输入电脑密码。

以后就能正常打开了。也可以在终端里运行一行命令，效果一样：

```bash
xattr -dr com.apple.quarantine /Applications/Alter.app
```

## First launch

The app is not notarized by Apple, so the first time you open it macOS says it cannot verify the developer. Close the dialog, go to System Settings → Privacy & Security, scroll down and click **Open Anyway** next to the Alter message, then confirm. Or run `xattr -dr com.apple.quarantine /Applications/Alter.app` once in Terminal.

## 只装技能

```bash
npx skills add qingzan0714/alter
```

## 常见问题

- `连不上 Alter`：Alter 没打开，先打开它。
- 被沙箱拦下：在你的 Agent 工具里允许这条命令在沙箱外运行。
- 窗口返回 403：在 Alter 的「AI 连接」里允许这个窗口给 AI 使用。
