<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { NConfigProvider, zhCN } from 'naive-ui'
import PasswordTool from './components/PasswordTool.vue'
import IpLookup from './components/IpLookup.vue'
import Base64Tool from './components/Base64Tool.vue'
import TextTool from './components/TextTool.vue'
import ToolIcon from './components/ToolIcon.vue'
import './style.css'

const JsonTool = defineAsyncComponent(() => import('./components/JsonTool.vue'))
const CurlTool = defineAsyncComponent(() => import('./components/CurlTool.vue'))

const tools = [
  { id: 'password', name: '密码生成', title: '随机密码生成', group: '生成工具', icon: 'key', description: '选择字符和长度，批量生成密码并复制结果。' },
  { id: 'ip', name: 'IP 归属查询', group: '网络工具', icon: 'globe', description: '查询公网 IPv4 或 IPv6 地址的归属地、网络组织、ASN 和时区。' },
  { id: 'uuid', name: 'UUID 生成', group: '生成工具', icon: 'fingerprint', description: '批量生成 UUID v4，每行一个，可一次复制。' },
  { id: 'hash', name: 'Hash 计算', group: '文本工具', icon: 'hash', description: '选择算法，计算 UTF-8 文本的摘要值。' },
  { id: 'base64', name: 'Base64 编解码', group: '文本工具', icon: 'code', description: '在 UTF-8 文本与 Base64 之间转换。勾选「多行」可逐行编解码。' },
  { id: 'json', name: 'JSON 格式化', group: '文本工具', icon: 'braces', description: '粘贴 JSON 即可自动校验和格式化，支持压缩、转义和 Unicode 转换。' },
  { id: 'curl', name: 'cURL 转 Python', group: '网络工具', icon: 'terminal', description: '粘贴 cURL 命令，自动生成使用 requests 的 Python 代码。' }
]

const theme = {
  common: {
    primaryColor: '#514bd8', primaryColorHover: '#625de5', primaryColorPressed: '#423bbb', primaryColorSuppl: '#514bd8',
    textColorBase: '#191c2b', textColor1: '#191c2b', textColor2: '#393d50', textColor3: '#656b7d',
    borderColor: '#dadde8', dividerColor: '#e6e7f0', borderRadius: '8px',
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
    fontFamilyMono: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  },
  Card: { borderRadius: '16px', borderColor: '#dfe2eb' },
  Button: { fontWeightStrong: '600' }
}

const fragment = ref(window.location.hash.slice(1))
const active = computed(() => tools.find(({ id }) => id === fragment.value) || tools[0])
const menuOpen = ref(false)
const menuButton = ref(null)
const main = ref(null)

function syncLocation() {
  fragment.value = window.location.hash.slice(1)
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

watch(active, (tool) => {
  document.title = (tool.title || tool.name) + ' · 实用工具箱'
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
          <a href="#password" class="wordmark" aria-label="实用工具箱首页" @click="selectTool">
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
      <main id="tool-content" ref="main" tabindex="-1" class="tool-workspace" :class="{ 'json-workspace': active.id === 'json' }">
        <div class="breadcrumb"><ToolIcon name="grid" :size="13" />工具目录 <ToolIcon name="chevron-right" :size="9" /> {{ active.group }}</div>
        <header class="page-heading">
          <div>
            <h1>{{ active.title || active.name }}</h1>
            <p>{{ active.description }}</p>
          </div>
          <span class="processing-status"><ToolIcon :name="active.id === 'ip' ? 'globe' : 'shield'" :size="15" />{{ active.id === 'ip' ? '联网查询' : '本机处理' }}</span>
        </header>
        <KeepAlive><PasswordTool v-if="active.id === 'password'" /></KeepAlive>
        <IpLookup v-if="active.id === 'ip'" />
        <KeepAlive>
          <Base64Tool v-if="active.id === 'base64'" />
          <JsonTool v-else-if="active.id === 'json'" />
          <CurlTool v-else-if="active.id === 'curl'" />
          <TextTool v-else-if="active.id !== 'ip' && active.id !== 'password'" :key="active.id" :tool="active.id" />
        </KeepAlive>
      </main>
    </div>
  </NConfigProvider>
</template>
