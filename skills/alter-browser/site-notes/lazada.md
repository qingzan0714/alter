# Lazada

- 域名：`www.lazada.sg`（他站未测）
- 直达：`https://www.lazada.sg/tag/<连字符词>/?q=<词>&catalog_redirect_tag=true`（换词 `#q`）

## 脚本（标签搜索页）
```js
const k = "usb cable", t = await tab()
await t.goto("https://www.lazada.sg/tag/" + k.replace(/ /g, "-") + "/?q=" + encodeURIComponent(k) + "&catalog_redirect_tag=true", "搜索")
const r = await t.evaluate(() => {
  if (/verify|captcha|punish|login/i.test(location.href + document.title)) return { blocked: true }
  const items = [...document.querySelectorAll("div[data-item-id]")].map(e => {
    const a = [...e.querySelectorAll('a[href*="/products/"]')].find(x => x.textContent.trim())
    const title = a?.textContent.trim() || ""
    return { id: e.dataset.itemId, title: title.slice(0, 60), info: e.innerText.replace(title, "").replace(/\s+/g, " ").trim() }
  })
  return { blocked: false, count: items.length, items }
})
if (r.blocked) { await handOff("Lazada 触发验证"); return }
console.log(JSON.stringify(r))
```

## 坑
- 超 1200 链，禁 `snapshot({full:true})`，用 `div[data-item-id]` / `snapshot({root})`；新页 `tab("p2",{blockMedia:true})`；接口用 `waitForResponse`；商详 `/products/pdp-i<id>.html`；搜框 `#q`。

## handOff
- 遇验证或空结果即 `handOff`，**不重试不拖拽**；需登录或查单时交接。
