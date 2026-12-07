<script setup>
import { computed, onDeactivated, ref, watch } from 'vue'
import { NAlert, NButton, NCard, NInput } from 'naive-ui'
import ToolIcon from './ToolIcon.vue'
import { calculateHash, convertBase64, generateUuids, processJson } from '../services/terminalTools.js'
import { cancelPendingCopy, copyText } from '../services/copyText.js'

const props = defineProps({ tool: { type: String, required: true } })
const options = {
  hash: [['sha256', 'SHA-256'], ['sha384', 'SHA-384'], ['sha512', 'SHA-512'], ['sha1', 'SHA-1'], ['md5', 'MD5']],
  base64: [['encode', '编码'], ['decode', '解码']],
  json: [['format', '格式化'], ['compress', '压缩'], ['validate', '验证']]
}

const mode = ref(options[props.tool]?.[0][0])
const text = ref('')
const count = ref(1)
const result = ref(null)
const error = ref('')
const feedback = ref('')
const output = ref(null)
const action = computed(() => {
  if (props.tool === 'uuid') return '生成 UUID'
  if (props.tool === 'hash') return '计算 Hash'
  return options[props.tool].find(([value]) => value === mode.value)[1]
})

watch([text, count, mode], () => {
  cancelPendingCopy()
  result.value = null
  error.value = ''
  feedback.value = ''
})
onDeactivated(cancelPendingCopy)

function run() {
  cancelPendingCopy()
  error.value = ''
  feedback.value = ''
  try {
    switch (props.tool) {
      case 'uuid': result.value = generateUuids(count.value).join('\n'); break
      case 'hash': result.value = calculateHash(mode.value, text.value); break
      case 'base64': result.value = convertBase64(mode.value, text.value); break
      case 'json': result.value = processJson(mode.value, text.value).result; break
    }
  } catch (cause) {
    result.value = null
    error.value = cause instanceof SyntaxError ? 'JSON 语法错误：' + cause.message : cause.message
  }
}

async function copy() {
  const value = result.value
  const status = await copyText(value, output.value)
  if (status === 'cancelled') return
  feedback.value = {
    copied: '已复制结果',
    selected: '已选中结果，请使用系统复制。',
    failed: value === '' ? '结果为空，无法手动选中。' : '请选中结果后复制。'
  }[status]
}
</script>

<template>
  <div class="tool-panes">
    <NCard>
      <template #header>
        <h2 class="pane-title"><ToolIcon :name="tool === 'uuid' ? 'sliders' : 'terminal'" :size="18" />
          {{ tool === 'uuid' ? '生成设置' : '输入设置' }}
        </h2>
      </template>
      <form class="pane-form" @submit.prevent="run">
        <div v-if="tool === 'uuid'">
          <label class="pane-label" for="uuid-count">数量</label>
          <div class="quantity-controls">
            <input id="uuid-count" v-model.number="count" class="native-field" type="number" min="1" max="100" step="1"
              aria-describedby="quantity-hint" required>
            <span id="quantity-hint" class="quantity-hint">1 至 100 个 UUID v4</span>
          </div>
        </div>
        <template v-else>
          <div>
            <label class="pane-label" for="tool-mode">{{ tool === 'hash' ? '算法' : '操作' }}</label>
            <select id="tool-mode" v-model="mode" class="native-field">
              <option v-for="[value, label] in options[tool]" :key="value" :value="value">{{ label }}</option>
            </select>
          </div>
          <div>
            <label class="pane-label" for="text-input">{{ tool === 'json' ? 'JSON 文本' : '输入文本' }}</label>
            <NInput v-model:value="text" type="textarea" :rows="6"
              :input-props="{ id: 'text-input', spellcheck: false, autocapitalize: 'off' }"
              :placeholder="tool === 'json' ? '粘贴 JSON 文本' : '在此输入或粘贴文本'" />
          </div>
        </template>
        <NButton type="primary" attr-type="submit"><template #icon><ToolIcon name="arrow-right" /></template>{{ action }}</NButton>
      </form>
    </NCard>

    <NCard role="region" aria-label="处理结果">
      <template #header><h2 class="pane-title"><ToolIcon name="code" :size="18" />处理结果</h2></template>
      <template v-if="result !== null" #header-extra>
        <NButton size="small" secondary @click="copy"><template #icon><ToolIcon name="copy" /></template>复制结果</NButton>
      </template>
      <NAlert v-if="error" role="alert" type="error">{{ error }}</NAlert>
      <div v-else-if="result === null" class="pane-empty">
        <ToolIcon :name="tool === 'uuid' ? 'fingerprint' : 'code'" :size="26" />
        <p>{{ tool === 'uuid' ? '点击「生成 UUID」即可查看标识符' : `输入文本后点击「${action}」查看结果` }}</p>
      </div>
      <template v-else>
        <pre ref="output" class="text-output" tabindex="0">{{ result }}</pre>
        <p v-if="result === ''" class="quantity-hint">结果为空文本</p>
      </template>
      <p role="status" class="copy-feedback">{{ feedback }}</p>
    </NCard>
  </div>
</template>

<style scoped>
.quantity-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
}
.quantity-hint, .copy-feedback { color: var(--muted); font-size: 13px; }
.copy-feedback { margin: 10px 0 0; }
.copy-feedback:empty { margin: 0; }
.native-field {
  min-height: 40px;
  width: 100%;
  min-width: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background-color: #fff;
  color: var(--ink);
  font: inherit;
}
.native-field:hover { border-color: var(--accent); }
.quantity-controls .native-field { width: 7rem; }
.text-output {
  margin: 0;
  min-height: 115px;
  max-height: 58vh;
  overflow: auto;
  padding: 15px;
  border-radius: 8px;
  background: #f6f6fc;
  color: var(--ink);
  font: 14px/1.75 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  tab-size: 2;
}
.text-output:empty { display: none; }
</style>
