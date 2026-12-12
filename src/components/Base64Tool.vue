<script setup>
import { onDeactivated, ref, shallowRef } from 'vue'
import { NButton } from 'naive-ui'
import ToolIcon from './ToolIcon.vue'
import { convertBase64 } from '../services/terminalTools.js'
import { cancelPendingCopy, copyText } from '../services/copyText.js'

const plain = ref('')
const encoded = ref('')
const plainField = ref(null)
const encodedField = ref(null)
const byLine = ref(false)
const result = shallowRef(null)
const error = ref('')
const feedback = ref('')

onDeactivated(cancelPendingCopy)

function resetStatus() {
  cancelPendingCopy()
  result.value = null
  error.value = ''
  feedback.value = ''
}

function convert(operation) {
  resetStatus()
  const encoding = operation === 'encode'
  const source = encoding ? plain : encoded
  const target = encoding ? encoded : plain
  if (!source.value) {
    error.value = encoding ? '请输入要编码的原文。' : '请输入要解码的 Base64 文本。'
    return
  }
  try {
    target.value = convertBase64(operation, source.value, byLine.value)
    if (target.value) {
      result.value = { text: target.value, field: encoding ? encodedField.value : plainField.value }
    } else {
      feedback.value = '结果为空文本'
    }
  } catch (cause) {
    error.value = cause.message
  }
}

async function copyResult() {
  const status = await copyText(result.value.text, result.value.field)
  if (status === 'cancelled') return
  feedback.value = {
    copied: '已复制结果',
    selected: '已选中结果，请使用系统复制。',
    failed: '请选中结果后复制。'
  }[status]
}

function clear() {
  resetStatus()
  plain.value = ''
  encoded.value = ''
  plainField.value.focus()
}
</script>

<template>
  <div class="base64-tool">
    <div class="editors">
      <textarea ref="plainField" v-model="plain" aria-label="原文" placeholder="Base64编码内容粘贴在这里"
        autocapitalize="off" autocomplete="off" spellcheck="false" @input="resetStatus" />
      <textarea ref="encodedField" v-model="encoded" aria-label="Base64 文本" placeholder="Base64解码内容粘贴在这里"
        autocapitalize="off" autocomplete="off" spellcheck="false" @input="resetStatus" />
    </div>
    <div class="toolbar">
      <div class="result">
        <NButton v-if="result" text color="#286db3" @click="copyResult">
          <template #icon><ToolIcon name="copy" /></template>复制结果
        </NButton>
        <span v-if="error" role="alert">{{ error }}</span>
        <span role="status">{{ feedback }}</span>
      </div>
      <label title="勾选后，每行单独编码或解码">
        <input v-model="byLine" type="checkbox" @change="resetStatus">多行
      </label>
      <div class="actions">
        <NButton color="#418ede" @click="convert('encode')">Base64编码</NButton>
        <NButton color="#418ede" @click="convert('decode')">Base64解码</NButton>
        <NButton color="#f7f9fc" text-color="#307bc1" @click="clear">清空结果</NButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.base64-tool {
  padding: 18px 20px 16px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 16px;
}
.editors {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
textarea {
  width: 100%;
  min-height: 224px;
  padding: 11px 15px;
  border: 1px solid #e1e4e9;
  border-radius: 4px;
  color: var(--ink);
  background: var(--surface);
  font-size: 14px;
  line-height: 1.65;
  overflow-wrap: anywhere;
  resize: vertical;
}
textarea:not(:placeholder-shown) { font-family: var(--mono); }
textarea::placeholder { color: #9da4ae; }
textarea:hover { border-color: #9ec5ed; }
textarea:focus { border-color: #418ede; outline: 2px solid #418ede25; outline-offset: 0; }
.toolbar, .result, .actions, label { display: flex; align-items: center; gap: 10px; }
.toolbar { flex-wrap: wrap; justify-content: flex-end; margin-top: 10px; }
.result { flex: 1 1 0; flex-wrap: wrap; color: var(--muted); font-size: 13px; }
[role="alert"] { color: #b42318; }
label { gap: 5px; min-height: 34px; color: var(--ink); cursor: pointer; }
input { margin: 0; width: 14px; height: 14px; accent-color: #418ede; cursor: pointer; }
.actions .n-button { border-radius: 4px; }
@media (max-width: 700px) {
  .base64-tool { padding: 14px; }
  .editors { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  textarea { min-height: 154px; font-size: 16px; padding: 10px 12px; }
  textarea::placeholder { font-size: 14px; }
  .result { flex-basis: 100%; order: 1; }
  .result:has(> [role="status"]:only-child:empty) { display: none; }
}
@media (max-width: 440px) {
  .toolbar { justify-content: space-between; gap: 6px; }
  .actions { flex: 1 1 auto; gap: 6px; }
  .actions .n-button { flex: 1 0 auto; padding-inline: 5px; font-size: 13px; min-height: 38px; }
}
</style>
