<script setup>
import { computed, onActivated, onBeforeUnmount, onDeactivated, ref, shallowRef } from 'vue'
import { Text } from '@codemirror/state'
import JsonEditor from './JsonEditor.vue'
import ToolIcon from './ToolIcon.vue'
import { jsonDiagnostic } from '../services/jsonDiagnostic.js'
import { processJson } from '../services/terminalTools.js'
import { cancelPendingCopy, writeClipboard } from '../services/copyText.js'
import trash from '../assets/octicons/trash.svg'
import grip from '../assets/octicons/grabber.svg'

const actions = {
  format: '校验 / 格式化', compress: '压缩', escape: '转义', unescape: '去转义',
  unicodeToChinese: 'Unicode转中文', chineseToUnicode: '中文转Unicode'
}
const editor = ref(null)
const doc = shallowRef(Text.empty)
const hasText = computed(() => doc.value.length > 0)
const autoFormat = ref(true)
const wrap = ref(true)
const diagnostic = ref(null)
const feedback = ref('')
const error = ref('')
const heightKey = 'tools.json.editorHeight'
const minHeight = 128
const maxHeight = 1200
const height = ref(defaultHeight())
let timer
let composing = false
let customHeight = false
let drag

try {
  const saved = Number(localStorage.getItem(heightKey))
  if (saved >= minHeight && saved <= maxHeight) {
    height.value = saved
    customHeight = true
  }
} catch {
  // Storage is optional, including in private browsing.
}

function defaultHeight() {
  const available = window.innerHeight - 404
  return Math.max(240, Math.min(maxHeight, available))
}

function fitEditor() {
  if (!customHeight && !drag) height.value = defaultHeight()
}

function rememberHeight() {
  customHeight = true
  try {
    localStorage.setItem(heightKey, String(height.value))
  } catch {
    // The current session can still use the new size.
  }
}

function resize(value) {
  height.value = Math.round(Math.max(minHeight, Math.min(maxHeight, value)))
}

function startDrag(event) {
  if (!event.isPrimary || event.button !== 0) return
  event.currentTarget.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, start: event.clientY, height: height.value }
}

function moveDrag(event) {
  if (event.pointerId === drag?.id) resize(drag.height + event.clientY - drag.start)
}

function endDrag(event) {
  if (event.pointerId !== drag?.id) return
  drag = null
  rememberHeight()
}

function resizeByKey(event) {
  const sizes = { ArrowUp: height.value - 20, ArrowDown: height.value + 20, Home: minHeight, End: maxHeight }
  if (!Object.hasOwn(sizes, event.key)) return
  event.preventDefault()
  resize(sizes[event.key])
  rememberHeight()
}

function cancelFormat() {
  clearTimeout(timer)
  timer = null
}

onActivated(() => {
  fitEditor()
  window.addEventListener('resize', fitEditor)
  if (timer) run('format', true)
  if (!hasText.value && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    editor.value.focus()
  }
})
onDeactivated(() => {
  window.removeEventListener('resize', fitEditor)
  clearTimeout(timer)
  cancelPendingCopy()
})
onBeforeUnmount(cancelFormat)

function resetStatus() {
  cancelFormat()
  cancelPendingCopy()
  diagnostic.value = null
  error.value = ''
  feedback.value = ''
}

function onEdit({ pasted, undo, atEnd }) {
  resetStatus()
  if (!autoFormat.value || !hasText.value || undo || composing) return
  timer = setTimeout(() => run('format', true, !pasted || !atEnd), pasted ? 0 : 300)
}

// Replacing the document during IME composition commits the unfinished text.
function setComposing(active) {
  composing = active
  if (active) cancelFormat()
  else onEdit({})
}

function clear() {
  resetStatus()
  editor.value.replace('')
  editor.value.focus()
}

function loadExample() {
  editor.value.replace('{"service":"api","ready":true,"replicas":2,"nodes":[{"name":"node-01","city":"上海"},{"name":"node-02","city":"北京"}]}')
  run('format')
}

function run(operation, automatic = false, keepCursor = false) {
  const text = doc.value.toString()
  resetStatus()
  if (!text || (operation === 'format' && !text.trim())) {
    if (!automatic) {
      error.value = '请输入要处理的文本。'
      editor.value.focus()
    }
    return
  }
  let result
  try {
    result = processJson(operation, text).result
  } catch (cause) {
    if (operation === 'unescape') {
      error.value = '去转义失败，请检查引号和反斜杠。'
    } else {
      error.value = 'JSON 语法错误'
      diagnostic.value = jsonDiagnostic(text, cause)
      if (!automatic) editor.value.focus(diagnostic.value.position)
    }
    return
  }

  editor.value.replace(result, keepCursor)
  if (!result) feedback.value = '转换后内容为空'
  else if (operation === 'format') feedback.value = 'JSON 语法有效'
  else if (result === text) feedback.value = '内容未变化'
  else feedback.value = actions[operation] + '完成'
}

async function copy() {
  const status = await writeClipboard(doc.value.toString())
  if (status === 'cancelled') return
  if (status === 'copied') {
    feedback.value = '已复制'
    return
  }
  editor.value.selectAll()
  feedback.value = '已选中文本，请使用系统复制。'
}

function save() {
  const text = doc.value.toString()
  let isJson = true
  try { JSON.parse(text) } catch { isJson = false }
  const file = new Blob([text], { type: (isJson ? 'application/json' : 'text/plain') + ';charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = isJson ? 'result.json' : 'result.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
</script>

<template>
  <section class="json-tool" aria-label="JSON 转换" :style="{ '--editor-height': height + 'px' }">
    <div class="actions" role="group" aria-label="JSON 操作">
      <button v-for="(label, id) in actions" :key="id" :class="id" @click="run(id)">{{ label }}</button>
      <span class="shortcut">格式化快捷键 <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd></span>
    </div>

    <header>
      <label class="auto">
        <input type="checkbox" v-model="autoFormat" @change="autoFormat ? run('format', true) : cancelFormat()">自动格式化
      </label>
      <div class="file-actions">
        <button v-if="!hasText" class="example" @click="loadExample">载入示例</button>
        <button v-else class="clear" @click="clear"><img :src="trash" alt="">清空</button>
        <button :disabled="!hasText" @click="save">保存本地</button>
        <button class="copy" :disabled="!hasText" @click="copy">
          <ToolIcon name="copy" :size="14" />复制
        </button>
      </div>
    </header>

    <JsonEditor id="json-editor" ref="editor" :wrap="wrap" :error-at="diagnostic?.position"
      @compositionstart="setComposing(true)" @compositionend="setComposing(false)"
      @change="doc = $event" @edit="onEdit" @format="run('format')" />

    <div v-if="error" class="error" role="alert">
      <strong>{{ error }}</strong>
      <template v-if="diagnostic">
        <span>{{ diagnostic.hint }}</span>
        <button @click="editor.focus(diagnostic.position)">定位到第 {{ diagnostic.line }} 行，第 {{ diagnostic.column }} 列</button>
      </template>
    </div>

    <footer>
      <span>{{ doc.lines.toLocaleString() }} 行 · {{ doc.length.toLocaleString() }} 字符</span>
      <span role="status"><ToolIcon v-if="feedback === 'JSON 语法有效'" name="check" :size="15" />{{ feedback }}</span>
      <div class="display-actions">
        <label><input type="checkbox" v-model="wrap">自动换行</label>
        <button :disabled="!hasText" @click="editor.foldAll()">折叠全部</button>
        <button :disabled="!hasText" @click="editor.unfoldAll()">展开全部</button>
      </div>
    </footer>
    <div class="resize-handle" role="separator" aria-label="调整编辑器高度" tabindex="0"
      :aria-valuenow="height" :aria-valuemin="minHeight" :aria-valuemax="maxHeight" aria-controls="json-editor"
      title="拖动调整高度，或按 ↑ ↓ 键" @pointerdown="startDrag" @pointermove="moveDrag"
      @lostpointercapture="endDrag" @keydown="resizeByKey">
      <img :src="grip" alt="">
    </div>
  </section>
</template>

<style scoped>
.json-tool {
  --rule: #e5e7f0;
  --tint: #f8f9fd;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: 0 3px 12px #24275206;
  font-size: 14px;
  line-height: 1.5;
}
button, label, [role="status"] { display: inline-flex; align-items: center; gap: 6px; }
button {
  padding: 4px 7px;
  justify-content: center;
  background: transparent;
  border: 0;
  border-radius: 6px;
  color: #4c5266;
  min-height: 30px;
  white-space: nowrap;
}
button:hover:not(:disabled) { background: #eeeffc; color: var(--accent); }
button:disabled { cursor: default; opacity: .48; }
.actions, header, footer, .file-actions, .display-actions { display: flex; align-items: center; }
.actions { gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--rule); }
.actions button {
  min-height: 36px;
  padding: 6px clamp(10px, 1.2vw, 17px);
  border: 1px solid #dadee9;
  background: white;
}
.actions button:hover { border-color: #bbb9ee; }
.actions .format { color: white; background: var(--accent); border-color: var(--accent); font-weight: 600; }
.actions .format:hover:not(:disabled) { background: #423bbb; color: white; }
.shortcut { margin-left: auto; font-size: 12px; color: var(--muted); }
kbd { padding: 2px 5px; border: 1px solid var(--line); border-radius: 4px; font: 12px var(--mono); }
header, footer { gap: 16px; padding: 0 15px; color: var(--muted); }
header {
  min-height: 52px;
  background: var(--tint);
  border-bottom: 1px solid var(--rule);
  font-size: 13px;
}
.file-actions, .display-actions { margin-left: auto; gap: 8px; }
.example { color: var(--accent); }
label { cursor: pointer; min-height: 30px; user-select: none; }
input { margin: 0; accent-color: var(--accent); width: 14px; height: 14px; cursor: pointer; }
.auto input {
  appearance: none;
  width: 28px;
  height: 16px;
  border-radius: 10px;
  background: #949bae;
  padding: 2px;
}
.auto input::before { content: ''; display: block; width: 12px; height: 12px; border-radius: 50%; background: white; }
.auto input:checked { background: var(--accent); }
.auto input:checked::before { transform: translateX(12px); }
.clear img { width: 14px; opacity: .65; }
.clear:hover:not(:disabled) { color: #bc321e; background: #ffebe9; }
.copy { color: var(--accent); font-weight: 600; border: 1px solid #d6d5f7; background: #f0efff; padding-inline: 10px; }
.copy:hover:not(:disabled) { background: #e4e2ff; }
.json-editor { height: var(--editor-height); overflow: hidden; }
.json-editor:focus-within { outline: 2px solid #b8b6f5; outline-offset: -2px; }
.error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px 10px;
  padding: 6px 14px;
  color: #a42f24;
  background: #fff4f2;
  font-size: 13px;
}
.error button { color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }
footer {
  min-height: 38px;
  border-top: 1px solid var(--rule);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
[role="status"] { color: #087465; }
[role="status"] svg { flex: none; }
.resize-handle {
  display: grid;
  place-items: center;
  height: 16px;
  background: var(--tint);
  border-top: 1px solid var(--rule);
  border-radius: 0 0 14px 14px;
  cursor: ns-resize;
  touch-action: none;
  user-select: none;
}
.resize-handle img { opacity: .4; transform: rotate(90deg) scaleY(1.5); pointer-events: none; }
.resize-handle:hover, .resize-handle:focus-visible { background: #eeeffc; }

@media (max-width: 920px) {
  .shortcut { display: none; }
  header, footer { padding-inline: 10px; gap: 10px; }
}
@media (max-width: 760px) {
  .actions { gap: 5px; padding: 9px; font-size: 13px; }
  .actions button { flex: 1; padding-inline: 4px; }
  .resize-handle { height: 20px; }
  .file-actions, .display-actions { gap: 4px; }
  footer { flex-wrap: wrap; row-gap: 0; }
}
@media (max-width: 600px) {
  .actions { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); }
  .actions button { grid-column: span 3; padding-inline: 0; }
  .actions .format { grid-column: span 6; }
  .actions .unescape { grid-column: span 2; }
  .actions .unicodeToChinese, .actions .chineseToUnicode { grid-column: span 5; }
  header, footer { flex-wrap: wrap; justify-content: space-between; row-gap: 5px; padding-block: 7px; }
  .display-actions { flex-basis: 100%; justify-content: space-between; }
  header button, footer button { min-height: 32px; }
  .display-actions button { padding-inline: 4px; }
}
@media (max-width: 390px) {
  header, .actions { font-size: 12px; }
  header { column-gap: 4px; padding-inline: 7px; }
  header button, .copy { padding-inline: 4px; }
  .copy svg { display: none; }
}
</style>
