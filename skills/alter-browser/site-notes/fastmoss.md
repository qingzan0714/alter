# FastMoss

- 域名：`www.fastmoss.com`
- 直达：`https://www.fastmoss.com/`（未登录仅证实入口页；子页与搜索页未证实）

## 脚本（首页）
```js
const t = await tab()
await t.goto("https://www.fastmoss.com/", "打开首页")
const r = await t.evaluate(() => {
  if (/verify|captcha|challenge/i.test(document.title + location.href)) return { blocked: true }
  const txt = document.body?.innerText || ""
  const loggedOut = /\bLog in\b/.test(txt) && /\bSign up\b/.test(txt)
  const hasSearch = !!document.querySelector('input[type="text"][placeholder*="Search TikTok"]')
  return { blocked: false, loggedOut, hasSearch }
})
if (r.blocked) { await handOff("FastMoss 验证页"); return }
console.log(JSON.stringify(r))
```

## 坑
- `#rc_select_0` 非主搜索框；主搜索框为 `input[type="text"][placeholder*="Search TikTok"]` + `button "Search"`。
- 未登录首页仅入口（`Dashboard/Product/Creator/Shop/LIVE/Video/Pricing`），勿编内页选择器或硬拼路由；已登录后翻页取榜单优先 `t.waitForResponse` 截接口 JSON，找按钮可用 `snapshot({ interactiveOnly: true })`。
- 含 `href="#"` 空链与 `button "Close banner"`；按 `href` 与文本选链接。

## handOff
- 进数据栏或搜索弹登录墙即交接；翻页提示升级套餐（Basic 只给看第 1 页）不交接：用第 1 页已有的数据先交付，说明只拿到几条、升级后能看更多；类目、日期、价格筛选没对上就自己改对再取，不要让用户去点；遇整页验证 Alter 会自动停下等用户处理，交还后脚本原地接着跑，不用自己 `handOff`；**不重试、不点不拖**。
