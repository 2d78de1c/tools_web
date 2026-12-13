<script setup>
import paths from '../assets/bootstrap-icons/tool-paths.json'

defineProps({
  name: { type: String, required: true },
  size: { type: [Number, String], default: '1em' }
})
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
    <path v-for="path in paths[name]" :key="path.d" v-bind="path" />
  </svg>
</template>
