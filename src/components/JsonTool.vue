<script setup>
import { nextTick, onDeactivated, ref } from 'vue'
import JsonEditor from './JsonEditor.vue'
import ToolIcon from './ToolIcon.vue'
import { processJson } from '../services/terminalTools.js'
import { cancelPendingCopy, writeClipboard } from '../services/copyText.js'
import trash from '../assets/octicons/trash.svg'
import grip from '../assets/octicons/grabber.svg'

const actions = [
  ['format', '校验 / 格式化'], ['compress', '压缩'], ['escape', '转义'],
  ['unescape', '去转义'], ['unicodeToChinese', 'Unicode转中文'], ['chineseToUnicode', '中文转Unicode']
]
const input = ref(null)
const output = ref(null)
const resultPane = ref(null)
const result = ref(null)
const feedback = ref('')
const error = ref('')
const collapsed = ref(false)
const lines = ref(1)
const heightKey = 'tools.json.editorHeight'
const minHeight = 128
const maxHeight = 1200
const height = ref(Math.min(330, Math.max(220, Math.round(window.innerWidth * 0.28))))
let drag

try {
  const saved = Number(localStorage.getItem(heightKey))
  if (saved >= minHeight && saved <= maxHeight) height.value = saved
} catch {
  // Storage is optional, including in private browsing.
}

function rememberHeight() {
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

onDeactivated(cancelPendingCopy)

function reset(lineCount = lines.value) {
  cancelPendingCopy()
  lines.value = lineCount
  result.value = null
  error.value = ''
  feedback.value = ''
}

async function setInput(text) {
  collapsed.value = false
  input.value.replace(text)
  reset()
  await nextTick()
  input.value.focus()
}

async function run(operation) {
  const text = input.value.getText()
  reset()
  if (!text) {
    error.value = '请输入要处理的文本。'
    collapsed.value = false
    await nextTick()
    input.value.focus()
    return
  }
  try {
    result.value = processJson(operation, text).result
    if (operation === 'format') feedback.value = 'JSON 语法有效'
    if (!result.value) feedback.value = '结果为空文本'
  } catch (cause) {
    if (operation === 'unescape') {
      error.value = '去转义失败，请检查引号和反斜杠。'
      return
    }
    const position = cause.message.match(/position (\d+)/)?.[1]
    const location = cause.message.match(/line (\d+) column (\d+)/)
    error.value = location
      ? `JSON 语法错误，请检查第 ${location[1]} 行、第 ${location[2]} 列。`
      : 'JSON 语法错误：' + cause.message
    collapsed.value = false
    await nextTick()
    if (position) input.value.focus(Number(position))
    return
  }
  await nextTick()
  resultPane.value?.scrollIntoView({ block: 'nearest' })
}

async function copy() {
  const text = result.value ?? input.value.getText()
  if (!text) {
    feedback.value = '没有可复制的内容。'
    return
  }
  const status = await writeClipboard(text)
  if (status === 'cancelled') return
  if (status === 'copied') {
    feedback.value = result.value === null ? '已复制原文' : '已复制结果'
    return
  }
  if (result.value === null) collapsed.value = false
  await nextTick()
  const editor = output.value ?? input.value
  editor.selectAll()
  feedback.value = '已选中文本，请使用系统复制。'
}

function save() {
  const text = result.value ?? input.value.getText()
  if (!text) {
    feedback.value = '没有可保存的内容。'
    return
  }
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
  <section class="json-tool" aria-label="JSON 转换">
    <div class="input-frame" :class="{ collapsed }">
      <div v-show="!collapsed" id="json-input">
        <JsonEditor ref="input" :style="{ height: height + 'px' }" @edit="reset" @format="run('format')" />
        <span v-if="lines === 1" class="resize-hint" aria-hidden="true">拖动底部调整高度，下次打开时会保留</span>
        <div class="resize-handle" role="separator" aria-label="调整编辑器高度" tabindex="0"
          :aria-valuenow="height" :aria-valuemin="minHeight" :aria-valuemax="maxHeight" aria-controls="json-input"
          @pointerdown="startDrag" @pointermove="moveDrag" @lostpointercapture="endDrag" @keydown="resizeByKey">
          <img :src="grip" alt="">
        </div>
      </div>
      <button class="collapse" :aria-expanded="!collapsed" aria-controls="json-input"
        :aria-label="collapsed ? '展开编辑器' : '收起编辑器'" @click="collapsed = !collapsed">
        <span v-if="collapsed || lines === 1">{{ collapsed ? '展开编辑器' : '收起编辑器' }}</span>
        <ToolIcon name="chevron-right" :size="16" /><ToolIcon name="chevron-right" :size="16" />
      </button>
    </div>

    <div class="actions" role="group" aria-label="JSON 操作">
      <button v-for="[id, label] in actions" :key="id" :class="id" @click="run(id)">{{ label }}</button>
      <button class="copy" @click="copy">复制结果</button>
      <button class="clear" @click="setInput('')"><img :src="trash" alt="">清空</button>
      <button @click="save">保存本地</button>
    </div>

    <p v-if="error" role="alert">{{ error }}</p>
    <p role="status">{{ feedback }}</p>
    <section v-if="result !== null" ref="resultPane" class="result" aria-label="处理结果">
      <header>
        <h2>处理结果</h2>
        <button @click="setInput(result)">用作输入</button>
      </header>
      <JsonEditor ref="output" readonly :text="result" />
    </section>
  </section>
</template>

<style scoped>
.json-tool { --edge: #d5d8df; min-width: 0; }
button { color: inherit; background: transparent; border: 0; padding: 0; }
.input-frame, .result {
  position: relative;
  border: 1px solid var(--edge);
  border-radius: 5px;
  background: var(--surface);
}
.input-frame:has(.cm-focused), .result:has(.cm-focused) { border-color: #599e9a; }
.input-frame .json-editor, .result .json-editor { overflow: hidden; border-radius: 5px; }
.resize-hint {
  position: absolute;
  bottom: 28px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 13px;
  color: #9b9fa8;
  pointer-events: none;
  white-space: nowrap;
}
.resize-handle {
  height: 17px;
  display: grid;
  place-items: center;
  background: #f0f0f1;
  border-top: 1px solid #e1e2e5;
  border-radius: 0 0 5px 5px;
  cursor: ns-resize;
  touch-action: none;
  user-select: none;
}
.resize-handle img { opacity: .4; transform: rotate(90deg) scaleY(1.5); pointer-events: none; }
.resize-handle:hover, .resize-handle:focus-visible { background: #e0e8eb; }
.collapse {
  display: flex;
  align-items: center;
  position: absolute;
  top: calc(50% - 8px);
  right: -12px;
  transform: translateY(-50%);
  min-height: 36px;
  min-width: 28px;
  justify-content: center;
  background: var(--surface);
  color: #525966;
  font-size: 13px;
}
.collapse span { margin-right: 7px; color: #89909c; }
.collapse svg + svg { margin-left: -8px; }
.collapse:hover, .collapse:hover span { color: #007a70; }
.collapsed .collapse { position: static; width: 100%; transform: none; border-radius: 5px; }
.collapsed .collapse svg { transform: rotate(90deg); }
.collapsed .collapse svg + svg { display: none; }
.actions { display: flex; margin-top: 20px; font-size: 15px; }
.actions button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 43px;
  padding: 6px clamp(12px, 1.6vw, 21px);
  border: 1px solid #c8cbd0;
  margin-left: -1px;
  color: #454950;
  background: white;
  white-space: nowrap;
}
.actions button:first-child { margin-left: 0; border-radius: 4px 0 0 4px; }
.actions button:last-child { border-radius: 0 4px 4px 0; }
.actions .format, .actions .copy, .actions .clear {
  background: var(--button-color);
  border-color: var(--button-color);
  color: white;
}
.format { --button-color: #009688; }
.copy { --button-color: #1e98ed; }
.clear { --button-color: #f65826; gap: 5px; }
.clear img { width: 15px; filter: invert(1); }
.actions button:hover { filter: brightness(.95); }
.actions button:active { filter: brightness(.87); }
.actions button:focus-visible { position: relative; z-index: 1; }
p { margin: 12px 0 0; font-size: 14px; overflow-wrap: anywhere; }
p:empty { margin: 0; }
[role="status"] { color: #087465; }
[role="alert"] { color: #b42318; }
.result { margin-top: 16px; }
.result header { display: flex; align-items: center; justify-content: space-between; padding: 8px 14px; border-bottom: 1px solid #e6e7eb; }
.result h2 { margin: 0; font-size: 15px; }
.result button { padding: 4px; color: var(--accent); font-size: 14px; }
.result button:hover { text-decoration: underline; }
.result :deep(.cm-scroller) { min-height: 96px; max-height: 54vh; }

@media (max-width: 930px) {
  .actions { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 6px; }
  .actions button { grid-column: span 4; padding-inline: 0; margin: 0; }
  .actions button, .actions button:first-child, .actions button:last-child { border-radius: 4px; }
  .actions .format { grid-column: span 6; }
  .actions .compress, .actions .escape { grid-column: span 3; }
  .actions .unescape { grid-column: span 2; }
  .actions .unicodeToChinese, .actions .chineseToUnicode { grid-column: span 5; }
}
@media (max-width: 600px) {
  .actions { margin-top: 14px; font-size: 13px; gap: 5px; }
  .actions button { min-height: 42px; }
  .resize-hint { font-size: 12px; bottom: 35px; }
  .resize-handle { height: 24px; }
  .collapse { right: -8px; }
  .input-frame:not(.collapsed) .collapse span { display: none; }
}
</style>
