# Amazon

- 域名：`www.amazon.com`（他站未证实）
- 直达：`https://www.amazon.com/Best-Sellers-Electronics/zgbs/electronics`（勿直达 `/s?k=...`，取样报 Sorry 错误，无搜索脚本）

## 脚本（畅销榜）
```js
const t = await tab()
await t.goto("https://www.amazon.com/Best-Sellers-Electronics/zgbs/electronics", "打开畅销榜")
const r = await t.evaluate(() => {
  if (/sorry|wrong|captcha|robot/i.test(document.title)) return { blocked: true }
  const s = new Set(), items = []
  for (const e of document.querySelectorAll("div[data-asin]")) {
    const asin = e.dataset.asin
    if (!asin || s.has(asin)) continue
    s.add(asin)
    const t = e.innerText.replace(/\s+/g, " ")
    items.push({ asin, rank: t.match(/^#(\d+)/)?.[1], name: t.replace(/^#\d+ /, "").slice(0, 60), price: t.match(/\$[\d,.]+/)?.[0] })
  }
  return { blocked: false, count: items.length, items }
})
if (r.blocked) { await handOff("亚马逊异常或验证"); return }
console.log(JSON.stringify(r))
```

## 坑
- 商详 `/dp/<asin>`；新页 `tab("p2",{blockMedia:true})`；接口 `waitForResponse`。
- 超 300 链，禁 `snapshot({full:true})`，局部 `snapshot({root})`；只用 `div[data-asin]`；搜框 `#twotabsearchtextbox`、提交 `#nav-search-submit-button`，搜索页未证实。

## handOff
- 遇错误/验证即 `handOff`，**不重试不拖拽**，不编搜索脚本；需登录或改配送地时交接。
