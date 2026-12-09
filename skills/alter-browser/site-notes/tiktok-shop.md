# TikTok Shop 经验笔记

## 适用域名
- `www.tiktok.com`（`/shop` 路径；其余卖家后台域名未取样证实）

## 可直达网址
- 无已证实免验证直达页（取样访问 `https://www.tiktok.com/shop` 直接返回人机验证页）。

## 提取脚本
- 无。取样为安全验证页，禁止编造商品或店铺提取脚本。

## 已知的坑
- 看马来西亚等当地前台（`shop.tiktok.com/view/product/...?region=MY`）不要用「临时浏览」：没有当地 IP，一打开就是 `Security Check`（12-07 定时任务实测）。用名字带对应地区的窗口（如带「马来西亚」）。
- 打开 `https://www.tiktok.com/shop` 即触发标题为 `Security Check` 的拼图滑块验证（页面提示 `Verify to continue` 与 `Drag the puzzle piece into place`），DOM 中无链接与输入框。
- 禁止调用 `t.drag`、`t.mouse` 或重复 `t.goto` 试图通过滑块验证。
- 马来西亚前台逐个直接打开商品详情页（`goto(".../shop/my/pdp/<id>")`，取完数据立刻跳下一个）最容易弹验证：12-06 ~ 12-08 主力001 打开约 155 个详情页，弹了 10 次，大多是一打开就弹。要看多个商品时，先打开搜索或列表页，再一个个点进去、看完退回列表；销量、评论、图片能从 FastMoss 拿到的就别来前台逐页抓。
- Alter 对 `tiktok.com` 默认有站点预算（每个窗口每小时 30 页）。拟人和仿人模式下，`goto` 要打开的商品如果在当前页或上一页列表里有链接，会自动退回列表再点进去，不直接打开网址；超出预算时会放慢并在输出里提示等待秒数，这时先做别的站点的事。

## 必须 handOff
- 出现 `Security Check` 拼图/人机验证时，Alter 会自动停下等用户处理，用户交还后脚本原地接着跑，脚本不用自己 `handOff`。
- 空白页或登录墙时：**立即停止**，调用 `await handOff("TikTok Shop 需要登录，请手动处理")` 交给用户。
- **不重试、不点击或拖拽任何验证元素**、不清理全浏览器 Cookie。
- 已登录卖家后台不在数据页（如停在首页）不算卡住：自己点进「数据概览」等页面再取，不要让用户去开。
- 已登录卖家后台翻页取数优先用 `t.waitForResponse` 截接口 JSON，并用 `snapshot({ root, interactiveOnly: true })` 精简弹窗与表格读取。
