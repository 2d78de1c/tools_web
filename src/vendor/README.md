# cURL 转 Python 的本地源码

[转换入口](../features/curl/curlToPython.js)只引用仓库内的模块。下表记录了迁入时的版本，后续修改直接在这里维护。安装和构建不会从 npm 或其他站点同步这些文件。

| 目录 | 来源 | 本地调整 |
| --- | --- | --- |
| [curlconverter](curlconverter/) | curlconverter 4.12.0 的 `dist/src` 和 `dist/tree-sitter-bash.wasm` | 保留 Bash 分词、cURL 参数和请求处理、Python `requests` 生成器。使用本地解析器，解析结束时释放语法树和游标。移除未调用的单请求辅助函数、请求头方法和编码接口。 |
| [lossless-json](lossless-json/) | lossless-json 4.3.4 的 `lib/esm` | 保留请求体解析、原始数字文本和精度校验。生成器直接读取数字的原始写法，移除通用序列化、复原回调和可选数字解析器。 |
| [web-tree-sitter](web-tree-sitter/) | web-tree-sitter 0.24.7 的 JS 绑定和 `tree-sitter.wasm` | 改为 ES 模块，只接收调用方传入的 WASM 字节，移除默认下载、外部库加载和动态执行 JavaScript 的逻辑。 |

[解析器](curlconverter/shell/Parser.js)通过相对路径定位两个 WASM 文件。浏览器从本站按需加载，Node.js 测试直接读取同一组文件。更新解析器或语法时，请同时验证这两个文件的兼容性。第三方许可见 [curl-licenses.txt](../../public/curl-licenses.txt)，Vite 会将其复制到部署目录。

在仓库根目录运行 `node --test test/curlToPython.test.js` 即可验证生成结果与错误提示，无需先安装依赖。完整部署验证使用 `npm run build` 和 `npm run test:browser`，覆盖站点根目录、子目录及加载完成后的断网转换。
