# 实用工具箱

基于 Vue 3 和 Naive UI 的中文网页小工具，首页为随机密码生成器。桌面端从顶部导航切换七项工具，手机端使用「工具目录」，也可以收藏各工具的链接。

| 工具 | 入口 | 功能 |
| --- | --- | --- |
| 随机密码生成 | `#password` | 选择字符组、自定义符号和排除字符，设置长度与数量，生成并复制密码。 |
| IP 归属查询 | `#ip` | 输入公网 IPv4 或 IPv6 查询网络归属。 |
| UUID 生成 | `#uuid` | 一次生成 1 至 100 个 UUID v4。 |
| Hash 计算 | `#hash` | 对 UTF-8 原文计算 MD5、SHA-1、SHA-256、SHA-384 或 SHA-512。 |
| Base64 编解码 | `#base64` | 在原文和 Base64 两栏间双向转换 UTF-8 文本，默认整段处理，勾选「多行」后逐行转换。 |
| JSON 格式化 | `#json` | 校验、格式化、压缩、转义、去转义和 Unicode 双向转换。格式化和压缩保留原始数值、转义和重复键。 |
| cURL 转 Python | `#curl` | 粘贴单条 cURL 命令，自动生成 Python `requests` 代码，可复制或保存为 `request.py`。 |

粘贴 JSON 后在同一编辑框内自动校验并格式化，手动编辑停顿 300 毫秒后更新。按 Ctrl / ⌘ + Z 可撤销上一步转换。可关闭「自动格式化」，用按钮或 Ctrl / ⌘ + Enter 手动处理。语法错误会标出行列位置，点击提示即可定位。

转换、复制和保存都使用框内当前显示的内容，可直接连续转换。自动换行和折叠只影响显示。有效 JSON 下载为 `.json`，其余文本下载为 `.txt`。拖动底部横条可调整高度，浏览器只记住编辑器高度。

在浏览器开发者工具的「网络」面板右键请求，选择「复制为 cURL (bash)」，再粘贴到 cURL 工具。支持 HTTP(S) 请求的查询参数、请求头、Cookie、基本认证、JSON、表单和文件上传。转换组件从本站加载，加载完成后可断网继续使用。转换在浏览器中完成，不上传命令、不执行 Shell、不读取命令中指定的文件，也不会向目标地址发送请求。

建议每次粘贴一条命令，先将 Shell 变量和命令替换成实际值。部分 cURL 选项与 Python 的行为有差异，例如重定向和 JSON 序列化。运行前请检查转换提示、代码、请求地址和文件路径，并用 `python -m pip install requests` 安装依赖。分享命令或代码前请移除 Cookie、令牌和密码。

密码用浏览器的 Web Crypto 随机数生成。勾选「记录历史」后，生成记录只放在当前页面的内存中，可手动清除，刷新页面后也会清空。UUID、Hash、Base64 和 JSON 同样在本机处理。

IP 查询在用户提交后调用自建接口 `GET https://ip.zhangzehao.com/ip2location?ip=<公网地址>`。服务使用本地数据库查询国家、省州、城市、网络组织、ASN 和时区。归属地是网络位置估计。数据来源为 [DB-IP City Lite](https://db-ip.com/db/download/ip-to-city-lite)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）和 [IP2Location LITE](https://lite.ip2location.com/)（[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)）。

## 项目结构

应用从 [src/main.js](src/main.js) 启动。[工具注册表](src/app/tools.js)统一管理导航顺序、链接、组件、缓存策略和联网标识。密码页随首页加载，其他工具首次打开时按需加载。未知链接回到密码生成页。

| 目录 | 职责 |
| --- | --- |
| [src/app](src/app/) | 页面框架、导航、主题和工具注册。 |
| [src/features](src/features/) | 每项工具一个目录，Vue 组件和对应的处理逻辑放在一起。 |
| [src/shared](src/shared/) | 共用表单、图标、剪贴板、下载、UTF-8 编码和随机数接口。 |
| [src/vendor](src/vendor/) | cURL 转换器用到的本地第三方源码与 WASM。 |
| [src/services/terminalTools.js](src/services/terminalTools.js) | 兼容旧版命令语法，复用各工具的处理函数。网页入口不加载此模块。 |

新增工具时，在 `src/features/<id>/` 下实现页面和处理函数，在注册表中添加一项，然后补充单元测试和浏览器用例。详见[架构与加载流程](docs/architecture/README.md)。

## 开发与验证

项目使用 Node.js 22.14.0 和 npm。

cURL 转 Python 的[入口](src/features/curl/curlToPython.js)直接引用[仓库内的源码](src/vendor/)。Bash 解析、cURL 参数处理、请求构造、无损 JSON 解析和 Python `requests` 代码生成均在本地维护。构建和测试无需安装 `curlconverter` 或访问其网站。只验证转换器时，无需安装任何 npm 依赖，直接运行 `node --test test/curlToPython.test.js`。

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

将 `dist/` 完整部署到站点根目录或子目录。保留 `licenses.md`、`curl-licenses.txt`、`licenses/` 下的图标许可，以及 `assets/` 下的所有分包和两个 `.wasm` 文件。WASM 文件在打开 cURL 工具时从本站加载。站点内通过 URL 片段切换工具。旧路径（如 `hash-service/`）有独立的跳转页，静态服务器应支持目录索引及末尾斜杠重定向。
