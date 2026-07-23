# Linux Tools

一个运行在浏览器中的 Linux 风格终端工具集。页面首次打开时只显示终端提示符，所有数据都在浏览器本地处理，不会上传。

终端固定适配当前屏幕，不产生页面滚动；输出超过可视区域时会自动移除最旧内容，只保留最新日志。命令输入行持续保持焦点，复制终端内容或重新回到页面后会自动回焦。

## 启动

```bash
npm install
npm run dev
```

打开页面后输入：

```text
guest@linux-tools:~$ help
```

## 工具命令

```text
hash <md5|sha1|sha256|sha384|sha512> <字符串>
uuid generate [数量]
base64 <encode|decode> <文本>
json <format|compress|validate> <JSON>
password generate [长度] [数量] [--symbols] [--exclude <字符>]
```

示例：

```text
hash sha256 "hello world"
uuid generate 5
base64 encode "你好"
json format {"ready":true}
password generate 20 3 --symbols
```

## 终端命令

```text
help [命令]   显示帮助
man <命令>    显示命令说明
ls            列出可用工具
history       显示命令历史
clear/reset   清空屏幕
pwd           显示当前目录
whoami        显示当前用户
date          显示当前时间
echo [文本]   输出文本
```

键盘操作：

- `Enter`：执行命令
- `↑` / `↓`：浏览历史命令
- `Tab`：补全命令
- `Ctrl+C`：中断当前输入
- `Ctrl+L`：清空终端屏幕

## 验证

```bash
npm test
npm run build
```

核心命令逻辑位于 `src/services/terminalTools.js`，使用 Node.js 内置测试框架进行边界验证。
