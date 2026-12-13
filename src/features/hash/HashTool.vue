<script setup>
import { ref } from 'vue'
import { NInput } from 'naive-ui'
import TextToolForm from '../../shared/TextToolForm.vue'
import { calculateHash } from './hash.js'

const algorithms = [['sha256', 'SHA-256'], ['sha384', 'SHA-384'], ['sha512', 'SHA-512'], ['sha1', 'SHA-1'], ['md5', 'MD5']]
const mode = ref(algorithms[0][0])
const text = ref('')

function calculate() {
  return calculateHash(mode.value, text.value)
}
</script>

<template>
  <TextToolForm title="输入设置" icon="terminal" action="计算 Hash" :execute="calculate"
    empty-icon="code" empty-text="输入文本后点击「计算 Hash」查看结果">
    <div>
      <label class="pane-label" for="tool-mode">算法</label>
      <select id="tool-mode" v-model="mode" class="native-field">
        <option v-for="[value, label] in algorithms" :key="value" :value="value">{{ label }}</option>
      </select>
    </div>
    <div>
      <label class="pane-label" for="text-input">输入文本</label>
      <NInput v-model:value="text" type="textarea" :rows="6"
        :input-props="{ id: 'text-input', spellcheck: false, autocapitalize: 'off' }"
        placeholder="在此输入或粘贴文本" />
    </div>
  </TextToolForm>
</template>
