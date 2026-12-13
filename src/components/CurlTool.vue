<script setup>
import { computed, onActivated, onDeactivated, ref, shallowRef, watch } from 'vue'
import { NButton, NCode } from 'naive-ui'
import hljs from 'highlight.js/lib/core'
import python from 'highlight.js/lib/languages/python'
import ToolIcon from './ToolIcon.vue'
import { cancelPendingCopy, copyText } from '../services/copyText.js'

const highlighter = hljs.newInstance()
highlighter.registerLanguage('python', python)

const examples = {
  GET: `curl 'https://api.example.com/users?page=1&limit=10' \\
  -H 'Accept: application/json'`,
  POST: `curl -X POST 'https://api.example.com/messages' \\
  -H 'Content-Type: text/plain' \\
  --data-raw 'Hello, world!'`,
  JSON: `curl 'https://api.example.com/tasks' \\
  -H 'Content-Type: application/json' \\
  --data-raw '{"name":"每日备份","enabled":true}'`,
  表单: `curl 'https://api.example.com/search' \\
  --data-urlencode 'q=上海' \\
  -d 'page=1'`,
  文件: `curl 'https://api.example.com/files' \\
  -F 'title=运行日志' \\
  -F 'file=@app.log;type=text/plain'`
}
const command = ref('')
const input = ref(null)
const output = ref(null)
const feedback = ref('')
const convert = shallowRef(null)
const loadFailed = ref(false)
import('../services/curlToPython.js')
  .then(({ curlToPython }) => { convert.value = curlToPython })
  .catch(() => { loadFailed.value = true })

const result = computed(() => {
  if (!convert.value || !command.value.trim()) return {}
  try {
    return convert.value(command.value)
  } catch (error) {
    return { error: error.message }
  }
})

watch(command, () => {
  feedback.value = ''
  cancelPendingCopy()
  if (output.value) output.value.scrollTop = 0
})
onActivated(() => {
  if (!command.value && window.matchMedia('(hover: hover) and (pointer: fine)').matches) input.value.focus()
})
onDeactivated(cancelPendingCopy)

function clear() {
  command.value = ''
  input.value.focus()
}

async function copy() {
  const status = await copyText(result.value.code, output.value)
  if (status === 'cancelled') return
  feedback.value = {
    copied: '已复制代码',
    selected: '已选中代码，请使用系统复制。',
    failed: '请手动选中代码后复制。'
  }[status]
}

function save() {
  const file = new Blob([result.value.code + '\n'], { type: 'text/x-python;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'request.py'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
</script>

<template>
  <div class="converter">
    <section class="panel">
      <header>
        <h2 class="pane-title"><ToolIcon name="terminal" :size="18" /><label for="curl-command">cURL 命令</label></h2>
        <NButton size="small" quaternary :disabled="!command" @click="clear">清空</NButton>
      </header>
      <textarea id="curl-command" ref="input" v-model="command" :aria-invalid="!!result.error"
        autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"
        placeholder="在此粘贴命令，支持从浏览器复制的 cURL (bash)" />
      <footer class="examples" role="group" aria-label="载入示例">
        <span>示例</span>
        <button v-for="(sample, name) in examples" :key="name" :aria-pressed="command === sample"
          type="button" @click="command = sample">{{ name }}</button>
      </footer>
    </section>

    <section class="panel python" aria-label="Python 代码">
      <header>
        <h2 class="pane-title"><ToolIcon name="code" :size="18" />Python <small>requests</small></h2>
        <div class="actions">
          <NButton size="small" quaternary :disabled="!result.code" @click="save">保存 .py</NButton>
          <NButton type="primary" size="small" :disabled="!result.code" @click="copy">
            <template #icon><ToolIcon name="copy" /></template>复制代码
          </NButton>
        </div>
      </header>
      <div v-if="result.code" ref="output" class="output" tabindex="0">
        <NCode v-if="result.code.length < 100000" :hljs="highlighter" :code="result.code" language="python" word-wrap />
        <pre v-else>{{ result.code }}</pre>
      </div>
      <div v-else class="empty">
        <span v-if="loadFailed" role="alert">转换组件加载失败，请刷新页面重试。</span>
        <span v-else-if="!convert" role="status">正在加载 cURL 转换组件…</span>
        <span v-else-if="result.error" role="alert">{{ result.error }}</span>
        <template v-else>
          <ToolIcon name="code" :size="30" />
          <span>粘贴命令或选择示例，即可查看代码</span>
        </template>
      </div>
      <footer>
        <span role="status">{{ feedback }}</span>
        <span v-if="!feedback">安装依赖 <code>pip install requests</code></span>
      </footer>
    </section>
  </div>
  <div v-if="result.warnings?.length" class="warnings" role="status">
    <p v-for="warning in result.warnings" :key="warning">{{ warning }}</p>
  </div>
  <p class="privacy">由 curlconverter 在本机转换，不执行命令或发送目标请求。运行前请检查代码，分享前请移除 Cookie、令牌等敏感信息。</p>
</template>

<style scoped>
.converter {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border: 1px solid var(--line);
  border-radius: 16px;
  overflow: hidden;
  background: var(--surface);
}
.panel { display: grid; grid-template-rows: auto clamp(300px, 100dvh - 455px, 580px) auto; min-width: 0; }
.python { border-left: 1px solid var(--line); }
header, footer, .actions { display: flex; align-items: center; }
header, footer { padding: 10px 18px; }
header { min-height: 58px; justify-content: space-between; border-bottom: 1px solid var(--line); }
.pane-title small { font: 13px var(--mono); color: var(--muted); }
.actions { gap: 6px; }
textarea, .output, .empty {
  width: 100%;
  min-width: 0;
  overflow: auto;
  overflow-wrap: anywhere;
  padding: 16px 20px;
  font: 14px/1.75 var(--mono);
}
textarea { height: 100%; color: var(--ink); resize: none; border: none; background: transparent; }
textarea::placeholder { font: 14px/1.75 -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; color: #767d8d; }
textarea:focus, .output:focus-visible { outline: 2px solid #8883ec; outline-offset: -2px; }
.output, .empty { background: #fafaff; }
.output pre { margin: 0; font: inherit; white-space: pre-wrap; }
.output :deep(.hljs-string) { color: #087355; }
.output :deep(.hljs-keyword), .output :deep(.hljs-literal) { color: #77399c; }
.output :deep(.hljs-number) { color: #ae4909; }
.empty {
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 10px;
  font: inherit;
  text-align: center;
  color: var(--muted);
}
.empty svg { color: #817dd6; }
[role="alert"] { color: #b42318; }
footer { flex-wrap: wrap; min-height: 50px; border-top: 1px solid var(--line); color: var(--muted); font-size: 13px; }
footer code { margin-left: 6px; font-family: var(--mono); color: var(--ink); }
.examples { gap: 6px; }
.examples span { margin-right: 4px; }
.examples button {
  background: transparent;
  color: var(--accent);
  padding: 4px 8px;
  border: 0;
  border-radius: 5px;
  font-weight: 550;
}
.examples button:hover, .examples button[aria-pressed="true"] { background: #efedfd; }
.privacy, .warnings { color: var(--muted); font-size: 13px; margin: 14px 2px 0; }
.warnings p { margin: 0; color: #915008; overflow-wrap: anywhere; }
@media (max-width: 800px) {
  .converter { grid-template-columns: minmax(0, 1fr); }
  .panel { grid-template-rows: auto 180px auto; }
  .python { border-left: 0; border-top: 1px solid var(--line); grid-template-rows: auto minmax(146px, auto) auto; }
  header, footer { padding: 8px 12px; min-height: 46px; }
  textarea, .output, .empty { padding: 12px 14px; }
  textarea { font-size: 16px; }
  .output { max-height: 60vh; }
}
@media (max-width: 440px) {
  .pane-title { font-size: 15px; gap: 6px; }
  .pane-title small { display: none; }
  .examples { gap: 2px; justify-content: space-between; }
  .examples button { padding-inline: 4px; }
  .actions { gap: 0; }
}
</style>
