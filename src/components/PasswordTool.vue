<script setup>
import { nextTick, onDeactivated, ref } from 'vue'
import { NButton, NCard, NCheckbox, NCheckboxGroup, NInput } from 'naive-ui'
import ToolIcon from './ToolIcon.vue'
import { cancelPendingCopy, copyText } from '../services/copyText.js'
import { generatePasswords, PASSWORD_SYMBOLS } from '../services/terminalTools.js'

const characterSets = [
  { id: 'lower', sample: 'a-z', label: '小写字母', characters: 'abcdefghijklmnopqrstuvwxyz' },
  { id: 'upper', sample: 'A-Z', label: '大写字母', characters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
  { id: 'digits', sample: '0-9', label: '数字', characters: '0123456789' }
]
const selectedSets = ref(characterSets.map((set) => set.sample))
const useCustomSymbols = ref(true)
const customSymbols = ref(PASSWORD_SYMBOLS)
const excludeEnabled = ref(false)
const excludedCharacters = ref('ilI1o0O')
const lengths = Array.from({ length: 121 }, (_, index) => index + 8)
const counts = Array.from({ length: 50 }, (_, index) => index + 1)
const length = ref(16)
const count = ref(1)
const recordHistory = ref(true)
const showHistory = ref(false)
const results = ref([])
const resultList = ref(null)
const history = ref([])
const error = ref('')
const consoleFeedback = ref('')
const historyFeedback = ref('')
const copiedEntry = ref(null)
let entryId = 0

onDeactivated(cancelPendingCopy)

async function generate() {
  cancelPendingCopy()
  error.value = ''
  consoleFeedback.value = ''
  historyFeedback.value = ''
  copiedEntry.value = null
  try {
    const groups = characterSets.filter((set) => selectedSets.value.includes(set.sample)).map((set) => set.characters)
    if (useCustomSymbols.value) {
      if (!customSymbols.value) throw new Error('请输入自定义符号，或取消勾选该项')
      groups.push(customSymbols.value)
    }
    const passwords = generatePasswords({
      length: length.value,
      count: count.value,
      characterGroups: groups,
      excludedCharacters: excludeEnabled.value ? excludedCharacters.value : ''
    })
    const entries = passwords.map((value) => ({ id: entryId++, value }))
    results.value = entries
    consoleFeedback.value = `已生成 ${entries.length} 条密码`
    if (recordHistory.value) history.value.unshift(...entries)
    await nextTick()
    if (resultList.value) resultList.value.scrollTop = 0
    if (window.matchMedia('(max-width: 800px)').matches) {
      resultList.value?.firstElementChild?.scrollIntoView({ block: 'nearest' })
    }
  } catch (cause) {
    results.value = []
    error.value = cause instanceof Error ? cause.message : '无法生成密码'
  }
}

function clearHistory() {
  history.value = []
  historyFeedback.value = ''
}

async function copyPassword(event, entry, location) {
  const value = event.currentTarget.closest('.password-result-row').querySelector('.password-value')
  const status = await copyText(entry.value, value)
  if (status === 'cancelled') return
  copiedEntry.value = status === 'copied' ? entry.id : null
  const feedback = location === 'console' ? consoleFeedback : historyFeedback
  feedback.value = {
    copied: '已复制密码',
    selected: '已选中密码，请使用系统复制。',
    failed: '复制失败，请手动选中密码复制。'
  }[status]
}
</script>

<template>
  <div class="tool-panes password-tool">
    <NCard class="password-card" role="region" aria-labelledby="password-settings-title">
      <template #header>
        <h2 id="password-settings-title" class="pane-title"><ToolIcon name="sliders" />生成设置</h2>
      </template>
      <form class="settings-form" novalidate @submit.prevent="generate">
        <div class="size-fields">
          <div class="size-field">
            <label for="password-length">密码长度</label>
            <div class="select-wrap">
              <select id="password-length" v-model="length">
                <option v-for="option in lengths" :key="option" :value="option">{{ option }} 位</option>
              </select>
              <ToolIcon name="chevron-down" />
            </div>
          </div>
          <div class="size-field">
            <label for="password-count">密码数量</label>
            <div class="select-wrap">
              <select id="password-count" v-model="count">
                <option v-for="option in counts" :key="option" :value="option">{{ option }} 个</option>
              </select>
              <ToolIcon name="chevron-down" />
            </div>
          </div>
        </div>

        <div role="group" aria-labelledby="password-sets" class="character-field">
          <span id="password-sets" class="field-title">字符类型</span>
          <div class="set-grid">
            <NCheckboxGroup v-model:value="selectedSets" class="standard-sets">
              <NCheckbox v-for="set in characterSets" :key="set.id" :value="set.sample" :aria-labelledby="'sample-' + set.id"
                :aria-describedby="'charset-' + set.id" class="set-option">
                <span :id="'charset-' + set.id">{{ set.label }}</span>
                <span :id="'sample-' + set.id" class="set-sample">{{ set.sample }}</span>
              </NCheckbox>
            </NCheckboxGroup>
            <NCheckbox v-model:checked="useCustomSymbols" aria-labelledby="symbol-set-label" class="set-option">
              <span id="symbol-set-label">自定义符号</span><span class="set-sample">!@#</span>
            </NCheckbox>
          </div>
        </div>

        <div class="character-inputs">
          <div class="size-field">
            <label for="password-symbols">符号集</label>
            <NInput v-model:value="customSymbols" :disabled="!useCustomSymbols"
              :input-props="{ id: 'password-symbols', 'aria-label': '自定义符号字符', autocomplete: 'off', spellcheck: false }" />
          </div>
          <div class="size-field">
            <NCheckbox v-model:checked="excludeEnabled" class="exclude-label">排除字符</NCheckbox>
            <NInput v-model:value="excludedCharacters" :disabled="!excludeEnabled"
              :input-props="{ 'aria-label': '要排除的字符', autocomplete: 'off', spellcheck: false }" />
          </div>
        </div>
        <div class="generate-area">
          <p v-if="error" class="error-note" role="alert">{{ error }}</p>
          <NButton block type="primary" attr-type="submit" size="large" class="generate-button">
            <template #icon><ToolIcon name="refresh" /></template>生成密码
          </NButton>
        </div>
      </form>
    </NCard>

    <div class="output-column">
      <NCard class="password-card" role="region" aria-label="密码结果">
        <template #header>
          <h2 class="pane-title"><ToolIcon name="key" />生成结果</h2>
        </template>
        <template v-if="results.length" #header-extra><span class="result-count">{{ results.length }} 条</span></template>
        <div v-if="!results.length" class="pane-empty empty-result">
          <span class="empty-key" aria-hidden="true"><ToolIcon name="key" :size="28" /></span>
          <p>{{ error ? '本次未生成密码' : '尚未生成密码' }}</p>
          <span>{{ error ? '调整生成设置后重试。' : '点击「生成密码」后，即可在这里复制。' }}</span>
        </div>
        <ul v-else ref="resultList" class="password-list generated-list" aria-label="本次生成的密码">
          <li v-for="(entry, index) in results" :key="entry.id" class="password-result-row">
            <code class="password-value">{{ entry.value }}</code>
            <NButton quaternary circle size="small" :aria-label="`复制第 ${index + 1} 条密码`" title="复制密码" @click="copyPassword($event, entry, 'console')">
              <template #icon><ToolIcon :name="copiedEntry === entry.id ? 'check' : 'copy'" /></template>
            </NButton>
          </li>
        </ul>
        <p class="feedback" role="status">{{ consoleFeedback }}</p>
      </NCard>

      <NCard class="password-card" role="region" aria-labelledby="password-history-title">
        <template #header><h2 id="password-history-title" class="pane-title"><ToolIcon name="history" />本次历史</h2></template>
        <template v-if="history.length" #header-extra><span class="result-count">{{ history.length }} 条</span></template>
        <div class="history-tools">
          <NCheckbox v-model:checked="recordHistory" :aria-labelledby="null" aria-label="记录历史记录">记录历史</NCheckbox>
          <NButton text type="primary" :aria-expanded="showHistory" aria-controls="password-history" @click="showHistory = !showHistory">
            查看历史记录<ToolIcon class="history-arrow" name="chevron-down" :size="12" />
          </NButton>
        </div>
        <p class="history-note">仅保存在当前页面，刷新后清空。</p>
        <div id="password-history">
          <section v-if="showHistory" aria-label="密码历史记录" class="history-content">
            <div v-if="history.length" class="history-actions"><NButton text type="error" @click="clearHistory">清除历史</NButton></div>
            <ul v-if="history.length" class="password-list history-list">
              <li v-for="(entry, index) in history" :key="entry.id" class="password-result-row">
                <code class="password-value">{{ entry.value }}</code>
                <NButton quaternary circle size="small" :aria-label="`复制第 ${index + 1} 条历史密码`" title="复制密码" @click="copyPassword($event, entry, 'history')">
                  <template #icon><ToolIcon :name="copiedEntry === entry.id ? 'check' : 'copy'" /></template>
                </NButton>
              </li>
            </ul>
            <p v-else class="empty-history">暂无历史记录</p>
            <p class="feedback" role="status">{{ historyFeedback }}</p>
          </section>
        </div>
      </NCard>
    </div>
  </div>
</template>

<style scoped>
.password-tool {
  --mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  container-type: inline-size;
}
.password-card { min-width: 0; }
.output-column { display: grid; gap: 16px; min-width: 0; }
.settings-form { display: grid; gap: 22px; }
.size-fields, .character-inputs, .set-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.size-field { display: grid; grid-template-columns: minmax(0,1fr); align-content: end; gap: 7px; }
.size-field > label, .field-title { font-size: 13px; font-weight: 600; color: var(--ink); }
.field-title { display: block; margin: 0 0 8px; }
.select-wrap { position: relative; }
.select-wrap select {
  appearance: none; width: 100%; padding: 0 30px 0 12px; min-height: 36px;
  font: inherit; line-height: 1.4; color: var(--ink); cursor: pointer;
  background: #fff; border: 1px solid #cfd1df; border-radius: 7px;
}
.select-wrap select:hover { border-color: var(--accent); }
.select-wrap svg { position: absolute; right: 11px; top: 50%; transform: translateY(-50%); color: var(--muted); pointer-events: none; width: 12px; height: 12px; }
.standard-sets { display: contents; }
.set-grid { gap: 8px; }
.set-option { align-items: center; min-width: 0; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; }
.set-option[aria-checked=true] { background: #f7f6ff; border-color: #dbd8f4; }
.set-option :deep(.n-checkbox__label) { display: flex; align-items: baseline; flex-wrap: wrap; justify-content: space-between; flex: 1; min-width: 0; column-gap: 6px; font-size: 13px; }
.set-sample { font: 11px/1.4 var(--mono); color: #636183; }
.character-inputs :deep(input) { font-family: var(--mono); }
.generate-area { padding-top: 16px; border-top: 1px solid var(--line); }
.generate-button { font-weight: 600; }
.error-note { margin: 0 0 10px; font-size: 13px; color: #a22c37; }
.empty-result { gap: 0; }
.empty-key { display: grid; place-items: center; width: 45px; height: 45px; margin-bottom: 9px; border-radius: 13px; color: var(--accent); background: #eae8ff; }
.empty-key svg { transform: rotate(-38deg); }
.empty-result p { margin: 0; font-size: 15px; font-weight: 600; color: #3b3c56; }
.empty-result > span:last-child { margin-top: 4px; font-size: 12px; line-height: 1.55; }
.result-count { font: 12px/1.5 var(--mono); color: var(--muted); }
.history-tools, .history-actions { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 7px 12px; }
.history-arrow { margin-left: 5px; }
[aria-expanded=true] .history-arrow { transform: rotate(180deg); }
.history-note, .empty-history, .feedback { font-size: 12px; margin: 8px 0 0; line-height: 1.6; color: var(--muted); }
.history-content { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--line); }
.history-actions { justify-content: flex-end; margin-bottom: 6px; }
.feedback:empty { margin: 0; }
.password-list { list-style: none; margin: 0; padding: 0; min-width: 0; max-height: 295px; overflow: auto; overscroll-behavior: contain; }
.password-result-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; padding: 8px; }
.password-result-row + .password-result-row { border-top: 1px solid var(--line); }
.generated-list { border: 1px solid #e0dff1; background: #f7f7fc; border-radius: 8px; }
.password-value { min-width: 0; font: 500 14px/1.65 var(--mono); color: #353254; white-space: pre-wrap; overflow-wrap: anywhere; }
.password-result-row button { flex: none; }
@container (max-width: 790px) {
  .set-option { padding-inline: 7px; }
  .set-sample { display: none; }
}
@media (max-width: 800px) {
  .output-column { gap: 14px; }
  .settings-form { gap: 17px; }
  .set-sample { display: inline; }
}
@media (max-width: 380px) {
  .size-fields, .character-inputs { gap: 8px; }
  .set-option { padding-inline: 6px; }
  .set-option :deep(.n-checkbox__label) { font-size: 12px; padding-left: 5px; }
  .set-sample { display: none; }
}
</style>
