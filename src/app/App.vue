<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { NConfigProvider, zhCN } from 'naive-ui'
import ToolIcon from '../shared/ToolIcon.vue'
import { homeTool, resolveTool, tools } from './tools.js'
import { theme } from './theme.js'
import './style.css'
import '../shared/panes.css'

const active = shallowRef(resolveTool(window.location.hash))
const title = computed(() => active.value.title || active.value.name)
const menuOpen = ref(false)
const menuButton = ref(null)
const main = ref(null)

function syncLocation() {
  active.value = resolveTool(window.location.hash)
  menuOpen.value = false
}

function selectTool() {
  const fromMenu = menuOpen.value
  menuOpen.value = false
  if (fromMenu) nextTick(() => main.value?.focus())
}

function dismissMenu(event) {
  if (event.key !== 'Escape' || !menuOpen.value) return
  menuOpen.value = false
  menuButton.value?.focus()
}

watch(title, (value) => {
  document.title = value + ' · 实用工具箱'
}, { immediate: true })
onMounted(() => window.addEventListener('hashchange', syncLocation))
onBeforeUnmount(() => window.removeEventListener('hashchange', syncLocation))
</script>

<template>
  <NConfigProvider :theme-overrides="theme" :locale="zhCN">
    <div class="app-shell" @keydown="dismissMenu">
      <a class="skip-link" href="#tool-content" @click.prevent="main.focus()">跳至工具</a>
      <header class="site-header">
        <div class="top-bar">
          <a :href="'#' + homeTool.id" class="wordmark" aria-label="实用工具箱首页" @click="selectTool">
            <span class="wordmark-icon"><ToolIcon name="box" :size="23" /></span>
            <strong>实用工具箱</strong>
          </a>
          <button ref="menuButton" class="menu-button" type="button" :aria-expanded="menuOpen" aria-controls="tool-directory" @click="menuOpen = !menuOpen">
            <ToolIcon :name="menuOpen ? 'close' : 'grid'" :size="15" /> 工具目录
          </button>
          <nav id="tool-directory" class="tool-nav" :class="{ 'is-open': menuOpen }" aria-label="工具导航">
            <a v-for="tool in tools" :key="tool.id" :href="'#' + tool.id" :aria-current="tool.id === active.id ? 'page' : undefined" @click="selectTool">
              <ToolIcon :name="tool.icon" :size="16" /><span>{{ tool.name }}</span>
            </a>
          </nav>
        </div>
      </header>
      <main id="tool-content" ref="main" tabindex="-1" class="tool-workspace" :class="{ 'compact-workspace': active.compact }">
        <div class="breadcrumb"><ToolIcon name="grid" :size="13" />工具目录 <ToolIcon name="chevron-right" :size="9" /> {{ active.group }}</div>
        <header class="page-heading">
          <div>
            <h1>{{ title }}</h1>
            <p>{{ active.description }}</p>
          </div>
          <span class="processing-status"><ToolIcon :name="active.online ? 'globe' : 'shield'" :size="15" />{{ active.online ? '联网查询' : '本机处理' }}</span>
        </header>
        <KeepAlive>
          <component :is="active.component" v-if="active.cache !== false" :key="active.id" />
        </KeepAlive>
        <component :is="active.component" v-if="active.cache === false" :key="active.id" />
      </main>
    </div>
  </NConfigProvider>
</template>
