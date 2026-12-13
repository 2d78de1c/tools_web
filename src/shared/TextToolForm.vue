<script setup>
import { onDeactivated, ref } from 'vue'
import { NAlert, NButton, NCard } from 'naive-ui'
import ToolIcon from './ToolIcon.vue'
import { cancelPendingCopy, copyText } from './copyText.js'

const props = defineProps({
  title: { type: String, required: true },
  icon: { type: String, required: true },
  action: { type: String, required: true },
  execute: { type: Function, required: true },
  emptyIcon: { type: String, required: true },
  emptyText: { type: String, required: true }
})

const result = ref(null)
const error = ref('')
const feedback = ref('')
const output = ref(null)
onDeactivated(cancelPendingCopy)

function reset() {
  cancelPendingCopy()
  result.value = null
  error.value = ''
  feedback.value = ''
}

function run() {
  reset()
  try {
    result.value = props.execute()
  } catch (cause) {
    error.value = cause.message
  }
}

async function copy() {
  const value = result.value
  const status = await copyText(value, output.value)
  if (status === 'cancelled') return
  feedback.value = {
    copied: '已复制结果',
    selected: '已选中结果，请使用系统复制。',
    failed: '请选中结果后复制。'
  }[status]
}
</script>

<template>
  <div class="tool-panes">
    <NCard>
      <template #header>
        <h2 class="pane-title"><ToolIcon :name="icon" :size="18" />{{ title }}</h2>
      </template>
      <form class="pane-form" @input="reset" @submit.prevent="run">
        <slot />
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
        <ToolIcon :name="emptyIcon" :size="26" />
        <p>{{ emptyText }}</p>
      </div>
      <pre v-else ref="output" class="text-output" tabindex="0">{{ result }}</pre>
      <p role="status" class="copy-feedback">{{ feedback }}</p>
    </NCard>
  </div>
</template>

<style scoped>
.copy-feedback { margin: 10px 0 0; color: var(--muted); font-size: 13px; }
.copy-feedback:empty { margin: 0; }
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
</style>
