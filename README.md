# 实用工具箱

基于 Vue 3 和 Naive UI 的中文网页小工具，首页为随机密码生成器。桌面端从顶部导航切换六项工具，手机端使用「工具目录」，也可以收藏各工具的链接。

| 工具 | 入口 | 功能 |
| --- | --- | --- |
| 随机密码生成 | `#password` | 选择字符组、自定义符号和排除字符，设置长度与数量，生成并复制密码。 |
| IP 归属查询 | `#ip` | 输入公网 IPv4 或 IPv6 查询网络归属。 |
| UUID 生成 | `#uuid` | 一次生成 1 至 100 个 UUID v4。 |
| Hash 计算 | `#hash` | 对 UTF-8 原文计算 MD5、SHA-1、SHA-256、SHA-384 或 SHA-512。 |
| Base64 编解码 | `#base64` | 在原文和 Base64 两栏间双向转换 UTF-8 文本，默认整段处理，勾选「多行」后逐行转换。 |
| JSON 格式化 | `#json` | 校验、格式化、压缩、转义、去转义和 Unicode 双向转换。格式化和压缩保留原始数值、转义和重复键。 |

JSON 编辑器支持折叠节点，按 Ctrl / ⌘ + Enter 可校验并格式化。转换保留原文，点击「用作输入」可继续处理结果。「复制结果」和「保存本地」优先使用结果，尚未转换时使用原文。有效 JSON 下载为 `.json`，其余文本下载为 `.txt`。拖动底部可调整高度，浏览器只记住编辑器高度。

密码用浏览器的 Web Crypto 随机数生成。勾选「记录历史」后，生成记录只放在当前页面的内存中，可手动清除，刷新页面后也会清空。UUID、Hash、Base64 和 JSON 同样在本机处理。

IP 查询在用户提交后调用自建接口 `GET https://ip.zhangzehao.com/ip2location?ip=<公网地址>`。服务使用本地数据库查询国家、省州、城市、网络组织、ASN 和时区。归属地是网络位置估计。数据来源为 [DB-IP City Lite](https://db-ip.com/db/download/ip-to-city-lite)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）和 [IP2Location LITE](https://lite.ip2location.com/)（[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)）。

## 开发与验证

项目使用 Node.js 22.14.0 和 npm。

```bash
npm ci
npm run dev
```

```bash
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

## 静态部署

将 `dist/` 内容部署到站点根目录或子目录。站点内通过 URL 片段切换工具。旧路径（如 `hash-service/`）有独立的跳转页，静态服务器应支持目录索引及末尾斜杠重定向。
