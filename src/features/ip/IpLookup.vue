<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { NAlert, NButton, NCard, NInput, NSpin } from 'naive-ui'
import ToolIcon from '../../shared/ToolIcon.vue'
import { lookupIp } from './ipLookup.js'

const LOOKUP_TIMEOUT = 8000
const resultFields = [
  { key: 'address', label: 'IP 地址' },
  { key: 'version', label: '地址类型' },
  { key: 'country', label: '国家 / 地区' },
  { key: 'region', label: '省 / 州' },
  { key: 'city', label: '城市' },
  { key: 'organization', label: '网络组织' },
  { key: 'asn', label: 'ASN' },
  { key: 'timezone', label: '时区' }
]

const address = ref('')
const addressInput = ref(null)
const result = ref(null)
const error = ref(null)
const loading = ref(false)
const invalidAddress = computed(() => (
  error.value?.code === 'invalid-address' || error.value?.code === 'reserved-address'
))
let activeRequest

function cancelLookup() {
  const request = activeRequest
  activeRequest = undefined
  request?.controller.abort()
}

function updateAddress(value) {
  address.value = value
  cancelLookup()
  result.value = null
  error.value = null
  loading.value = false
}

async function submitLookup() {
  const value = address.value.trim()
  if (activeRequest?.value === value) return

  cancelLookup()
  const request = { value, controller: new AbortController() }
  activeRequest = request
  result.value = null
  error.value = null
  loading.value = true
  const timeout = setTimeout(() => request.controller.abort(), LOOKUP_TIMEOUT)

  try {
    const data = await lookupIp(value, { signal: request.controller.signal })
    if (activeRequest === request) result.value = data
  } catch (failure) {
    if (activeRequest !== request) return
    error.value = request.controller.signal.aborted
      ? { message: '查询超时，请重试。' }
      : failure
    if (invalidAddress.value) nextTick(() => addressInput.value?.focus())
  } finally {
    clearTimeout(timeout)
    if (activeRequest === request) {
      activeRequest = undefined
      loading.value = false
    }
  }
}

function clearLookup() {
  updateAddress('')
  addressInput.value?.focus()
}

onBeforeUnmount(cancelLookup)
</script>

<template>
  <div class="tool-panes">
    <NCard>
      <template #header><h2 class="pane-title"><ToolIcon name="globe" :size="18" />地址查询</h2></template>
      <form class="pane-form" @submit.prevent="submitLookup">
        <div>
          <label class="pane-label" for="ip-lookup-address">IP 地址</label>
          <NInput ref="addressInput" :value="address" type="text" placeholder="例如 8.8.8.8"
            :status="invalidAddress ? 'error' : undefined"
            :input-props="{
              id: 'ip-lookup-address', autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'search', spellcheck: false,
              'aria-describedby': invalidAddress ? 'ip-lookup-privacy ip-lookup-error' : 'ip-lookup-privacy',
              'aria-invalid': invalidAddress || undefined
            }" @update:value="updateAddress" />
        </div>
        <div class="lookup-actions">
          <NButton type="primary" attr-type="submit"><template #icon><ToolIcon name="arrow-right" /></template>查询</NButton>
          <NButton attr-type="button" @click="clearLookup">清空</NButton>
        </div>
        <p id="ip-lookup-privacy" class="lookup-note">
          <ToolIcon name="shield" :size="16" />
          <span>提交后，ip.zhangzehao.com 会收到查询地址和连接来源。归属地为估算值，数据来自
            <a href="https://db-ip.com/" target="_blank" rel="noopener noreferrer">DB-IP</a> 和
            <a href="https://www.ip2location.com/" target="_blank" rel="noopener noreferrer">IP2Location LITE</a>。</span>
        </p>
      </form>
    </NCard>

    <NCard role="region" aria-labelledby="ip-lookup-result">
      <template #header><h2 id="ip-lookup-result" class="pane-title"><ToolIcon name="terminal" :size="18" />查询结果</h2></template>
      <p :class="loading ? 'lookup-loading' : 'lookup-sr-only'" role="status">
        <template v-if="loading"><NSpin :size="19" aria-hidden="true" />正在查询…</template>
        <template v-else-if="result">查询完成。</template>
      </p>
      <NAlert v-if="error" id="ip-lookup-error" role="alert" :type="error.code === 'not-found' ? 'info' : 'error'">{{ error.message }}</NAlert>
      <dl v-else-if="result" class="lookup-results">
        <div v-for="field in resultFields" :key="field.key">
          <dt>{{ field.label }}</dt>
          <dd>{{ result[field.key] || '—' }}</dd>
        </div>
      </dl>
      <div v-else-if="!loading" class="pane-empty">
        <ToolIcon name="globe" :size="26" />
        <p>输入公网 IPv4 或 IPv6 地址开始查询</p>
      </div>
    </NCard>
  </div>
</template>

<style scoped>
.lookup-actions, .lookup-note, .lookup-loading { display: flex; gap: 9px; }
.lookup-actions { flex-wrap: wrap; }
.lookup-note, .lookup-loading { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.7; }
.lookup-note { align-items: flex-start; border-top: 1px solid var(--line); padding-top: 16px; }
.lookup-note > svg { flex: none; margin-top: 3px; }
.lookup-note a { color: var(--accent); text-underline-offset: .18em; }
.lookup-loading { min-height: 120px; justify-content: center; align-items: center; }
.lookup-results { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 18px; margin: 0; }
.lookup-results div { min-width: 0; border-bottom: 1px solid var(--line); padding-bottom: 10px; }
.lookup-results dt { color: var(--muted); font-size: 12px; }
.lookup-results dd { margin: 3px 0 0; color: var(--ink); font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
.lookup-sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
