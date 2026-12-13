<script setup>
import { ref } from 'vue'
import TextToolForm from '../../shared/TextToolForm.vue'
import { generateUuids } from './uuid.js'

const count = ref(1)

function generate() {
  return generateUuids(count.value).join('\n')
}
</script>

<template>
  <TextToolForm title="生成设置" icon="sliders" action="生成 UUID" :execute="generate"
    empty-icon="fingerprint" empty-text="点击「生成 UUID」即可查看标识符">
    <div>
      <label class="pane-label" for="uuid-count">数量</label>
      <div class="quantity-controls">
        <input id="uuid-count" v-model.number="count" class="native-field" type="number" min="1" max="100" step="1"
          aria-describedby="quantity-hint" required>
        <span id="quantity-hint">1 至 100 个 UUID v4</span>
      </div>
    </div>
  </TextToolForm>
</template>

<style scoped>
.quantity-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 14px; }
.quantity-controls .native-field { width: 7rem; }
#quantity-hint { color: var(--muted); font-size: 13px; }
</style>
