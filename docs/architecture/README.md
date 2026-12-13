# 工具箱架构

[应用外壳](../../src/app/App.vue)负责导航、文档标题、键盘焦点和工具切换。每个工具独立管理自己的表单、结果和错误。切换工具使用 URL 片段，站点根目录和子目录共用同一份构建产物。

```mermaid
flowchart TD
    Entry["index.html → src/main.js"] --> Shell["App.vue · 导航与工作区"]
    Shell --> Registry["tools.js · 按 URL 片段选择工具"]
    Registry --> Home["首页 · 密码生成"]
    Registry -->|按需加载| Text["UUID、Hash、Base64"]
    Registry -->|按需加载| Json["JSON · CodeMirror 编辑器"]
    Registry -->|按需加载| Curl["cURL 转 Python"]
    Registry -->|按需加载| Ip["IP 归属查询"]
    Home --> Shared["shared · 组件与浏览器能力"]
    Text --> Shared
    Json --> Shared
    Curl --> Shared
    Ip --> Shared
    Curl --> Converter["curlToPython.js · 转换与错误提示"]
    Converter --> Vendor["vendor · Bash 解析、请求构造、Python 生成"]
    Vendor --> Wasm["本站的 Tree-sitter 运行时与 Bash 语法 WASM"]
    Ip -->|提交有效的公网地址| Endpoint["ip.zhangzehao.com"]
```

## 工具的生命周期

- [工具注册表](../../src/app/tools.js)用稳定的 `id` 关联导航、URL 和组件缓存。空片段和未知片段使用 `homeTool`。历史路径的静态跳转保留在 [Vite 配置](../../vite.config.js)中。
- 本机工具通过 Vue 的 `KeepAlive` 保留当前页面中的状态。离开工具时取消未完成的复制反馈。JSON 页暂停自动格式化，返回时恢复。刷新会清空结果，只有 JSON 编辑器高度使用本地存储。
- IP 工具声明 `online: true` 和 `cache: false`。前者决定页面标识，后者让组件在离开时卸载，取消未完成的请求。重新打开时表单为空。
- cURL 页面先加载界面，再加载[转换入口](../../src/features/curl/curlToPython.js)。转换器加载失败时仍可切换工具。两个 WASM 文件都加载成功后，可在当前页面离线继续转换。来源和本地裁剪记录见[第三方源码说明](../../src/vendor/README.md)。

## 开发边界

1. 在 `src/features/<id>/` 下放置页面及其处理函数。逻辑模块可以直接用 Node.js 测试，页面负责交互和反馈。
2. 在注册表中配置名称、说明、分组、图标和组件。通过 `loadTool(() => import(...))` 加载非首页工具。工具需要更大的编辑空间时可设置 `compact: true`。
3. 多个工具共同使用的代码放入 [shared](../../src/shared/)。例如 UUID 和 Hash 分别提供自己的表单字段，复用 [TextToolForm](../../src/shared/TextToolForm.vue) 处理提交、错误与复制。共享模块不依赖具体工具。
4. 对旧命令语法的兼容集中在 [terminalTools.js](../../src/services/terminalTools.js)。它调用工具函数，网页组件直接引用本工具的模块，避免载入其他工具的依赖。
5. 在 [test](../../test/) 中验证处理结果，在 [e2e](../../e2e/) 中验证导航、状态和静态部署。运行浏览器测试前先执行 `npm run build`。
