<template>
  <div class="terminal-window" @click="focusCommandInput">
    <header class="terminal-titlebar">
      <div class="window-controls" aria-hidden="true">
        <span class="window-control close"></span>
        <span class="window-control minimize"></span>
        <span class="window-control maximize"></span>
      </div>
      <div class="terminal-title">guest@linux-tools: ~</div>
      <div class="titlebar-spacer" aria-hidden="true"></div>
    </header>

    <main ref="terminalViewport" class="terminal-viewport" aria-label="Linux Tools 终端">
      <div class="terminal-history" aria-live="polite" aria-relevant="additions">
        <template v-for="entry in outputEntries" :key="entry.id">
          <div v-if="entry.type === 'command'" class="terminal-command-line">
            <TerminalPrompt />
            <span class="command-text">{{ entry.text }}</span>
          </div>
          <pre v-else class="terminal-output" :class="`output-${entry.tone}`">{{ entry.text }}</pre>
        </template>
      </div>

      <form class="terminal-command-line active-command-line" @submit.prevent="executeCommand">
        <label class="sr-only" for="terminal-command">终端命令</label>
        <TerminalPrompt />
        <input
          id="terminal-command"
          ref="commandInput"
          v-model="currentCommand"
          class="terminal-input"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          aria-describedby="terminal-instructions"
          @keydown="handleInputKeydown"
        />
      </form>
    </main>

    <p id="terminal-instructions" class="sr-only">
      输入 help 查看命令，按 Tab 补全，按上下方向键浏览历史命令。
    </p>
  </div>
</template>

<script setup>
import { defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { runToolCommand } from './services/terminalTools.js'

const PROMPT_TEXT = 'guest@linux-tools:~$'
const MAX_OUTPUT_ENTRIES = 1000
const TOOL_COMMANDS = ['base64', 'hash', 'json', 'password', 'uuid']
const BUILTIN_COMMANDS = [
  'clear',
  'date',
  'echo',
  'help',
  'history',
  'ls',
  'man',
  'pwd',
  'reset',
  'whoami'
]
const AVAILABLE_COMMANDS = [...TOOL_COMMANDS, ...BUILTIN_COMMANDS].sort()

const COMMAND_HELP = {
  hash: ['hash <md5|sha1|sha256|sha384|sha512> <字符串>', '计算字符串哈希摘要。'],
  uuid: ['uuid generate [数量]', '生成 1 到 100 个 UUID v4。'],
  base64: ['base64 <encode|decode> <文本>', '编码或解码 UTF-8 文本。'],
  json: ['json <format|compress|validate> <JSON>', '格式化、压缩或验证 JSON。'],
  password: [
    'password generate [长度] [数量] [--symbols] [--exclude <字符>]',
    '生成安全随机密码。'
  ],
  clear: ['clear', '清空当前终端屏幕。'],
  reset: ['reset', '重置并清空当前终端屏幕。'],
  history: ['history', '显示本次会话的命令历史。'],
  ls: ['ls', '列出可用工具。'],
  pwd: ['pwd', '显示当前目录。'],
  whoami: ['whoami', '显示当前用户。'],
  date: ['date', '显示当前系统时间。'],
  echo: ['echo [文本]', '输出文本。'],
  help: ['help [命令]', '显示可用命令或指定命令的帮助。'],
  man: ['man <命令>', '显示指定命令的使用说明。']
}

const GENERAL_HELP = `Linux Tools commands

工具:
  hash       计算 MD5、SHA1、SHA256、SHA384、SHA512
  uuid       生成 UUID v4
  base64     Base64 编码与解码
  json       格式化、压缩与验证 JSON
  password   生成安全随机密码

终端:
  help       显示帮助
  man        显示命令说明
  ls         列出可用工具
  history    显示命令历史
  clear      清空屏幕
  pwd        显示当前目录
  whoami     显示当前用户
  date       显示当前时间
  echo       输出文本

输入 "<命令> --help" 查看具体用法。`

const TerminalPrompt = defineComponent({
  name: 'TerminalPrompt',
  setup() {
    return () =>
      h('span', { class: 'terminal-prompt', 'aria-label': `${PROMPT_TEXT} ` }, [
        h('span', { class: 'prompt-user' }, 'guest@linux-tools'),
        h('span', { class: 'prompt-separator' }, ':'),
        h('span', { class: 'prompt-path' }, '~'),
        h('span', { class: 'prompt-symbol' }, '$')
      ])
  }
})

const commandInput = ref(null)
const terminalViewport = ref(null)
const currentCommand = ref('')
const outputEntries = ref([])
const commandHistory = ref([])
const historyIndex = ref(0)
const historyDraft = ref('')
let entryId = 0
let focusTimer
let layoutVersion = 0

function appendEntry(type, text, tone = 'normal') {
  outputEntries.value.push({
    id: entryId,
    type,
    text: String(text),
    tone
  })
  if (outputEntries.value.length > MAX_OUTPUT_ENTRIES) {
    outputEntries.value = outputEntries.value.slice(-MAX_OUTPUT_ENTRIES)
  }
  entryId += 1
}

function appendCommand(command) {
  appendEntry('command', command)
}

function appendOutput(text, tone = 'normal') {
  String(text)
    .split('\n')
    .forEach((line) => appendEntry('output', line, tone))
}

function recordHistory(command) {
  if (commandHistory.value.at(-1) !== command) {
    commandHistory.value.push(command)
    commandHistory.value = commandHistory.value.slice(-100)
  }
  historyIndex.value = commandHistory.value.length
  historyDraft.value = ''
}

function helpFor(commandName) {
  const help = COMMAND_HELP[commandName]
  if (!help) {
    return {
      text: `bash: help: no help topics match '${commandName}'`,
      tone: 'error'
    }
  }
  return {
    text: `NAME\n  ${commandName} - ${help[1]}\n\nSYNOPSIS\n  ${help[0]}`,
    tone: 'normal'
  }
}

function stripEchoQuotes(value) {
  const trimmed = value.trim()
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

function runBuiltin(command, commandName) {
  const argumentText = command.slice(commandName.length).trim()

  switch (commandName) {
    case 'help':
      return argumentText ? helpFor(argumentText.toLowerCase()) : { text: GENERAL_HELP }
    case 'man':
      return argumentText
        ? helpFor(argumentText.toLowerCase())
        : { text: 'What manual page do you want?', tone: 'error' }
    case 'ls':
      return { text: TOOL_COMMANDS.join('  ') }
    case 'pwd':
      return { text: '/home/guest' }
    case 'whoami':
      return { text: 'guest' }
    case 'date':
      return { text: new Date().toString() }
    case 'echo':
      return { text: stripEchoQuotes(argumentText) }
    case 'history':
      return {
        text: commandHistory.value
          .map((historyCommand, index) => `${String(index + 1).padStart(4)}  ${historyCommand}`)
          .join('\n')
      }
    default:
      return null
  }
}

function dispatchCommand(command) {
  const commandName = command.split(/\s+/, 1)[0].toLowerCase()
  const normalizedCommand = command.toLowerCase()

  if (normalizedCommand === 'clear' || normalizedCommand === 'reset') {
    outputEntries.value = []
    return
  }

  if (normalizedCommand.endsWith(' --help')) {
    const target = normalizedCommand.slice(0, -7).trim()
    if (!target.includes(' ')) {
      const help = helpFor(target)
      appendOutput(help.text, help.tone)
      return
    }
  }

  if (BUILTIN_COMMANDS.includes(commandName)) {
    const result = runBuiltin(command, commandName)
    if (result) appendOutput(result.text, result.tone)
    return
  }

  if (TOOL_COMMANDS.includes(commandName)) {
    try {
      const result = runToolCommand(commandName, command)
      appendOutput(result.result)
    } catch (error) {
      appendOutput(error instanceof Error ? error.message : '命令执行失败', 'error')
    }
    return
  }

  appendOutput(`bash: ${commandName}: command not found`, 'error')
}

function executeCommand() {
  const command = currentCommand.value.trim()
  if (!command) return

  appendCommand(command)
  recordHistory(command)
  currentCommand.value = ''
  dispatchCommand(command)
  fitOutputToViewport()
}

function navigateHistory(direction) {
  if (!commandHistory.value.length) return
  if (historyIndex.value === commandHistory.value.length && direction < 0) {
    historyDraft.value = currentCommand.value
  }

  historyIndex.value = Math.max(
    0,
    Math.min(commandHistory.value.length, historyIndex.value + direction)
  )
  currentCommand.value =
    historyIndex.value === commandHistory.value.length
      ? historyDraft.value
      : commandHistory.value[historyIndex.value]
}

function completeCommand() {
  const value = currentCommand.value
  const leadingWhitespace = value.match(/^\s*/)?.[0] || ''
  const commandPart = value.slice(leadingWhitespace.length)
  if (!commandPart || commandPart.includes(' ')) return

  const matches = AVAILABLE_COMMANDS.filter((command) =>
    command.startsWith(commandPart.toLowerCase())
  )
  if (matches.length === 1) {
    currentCommand.value = `${leadingWhitespace}${matches[0]} `
    return
  }
  if (matches.length > 1) {
    appendOutput(matches.join('  '), 'muted')
    fitOutputToViewport()
  }
}

function interruptCommand() {
  appendCommand(`${currentCommand.value}^C`)
  currentCommand.value = ''
  historyIndex.value = commandHistory.value.length
  historyDraft.value = ''
  fitOutputToViewport()
}

function handleInputKeydown(event) {
  if (event.key === 'Enter') {
    event.preventDefault()
    executeCommand()
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    navigateHistory(-1)
    return
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    navigateHistory(1)
    return
  }
  if (event.key === 'Tab') {
    event.preventDefault()
    completeCommand()
    return
  }
  if (event.ctrlKey && event.key.toLowerCase() === 'c') {
    const selection = window.getSelection()?.toString()
    if (!selection) {
      event.preventDefault()
      interruptCommand()
    }
  }
}

function focusCommandInput(event) {
  if (event?.target instanceof HTMLInputElement) return
  const selection = window.getSelection()
  if (selection && !selection.isCollapsed) return
  focusInput()
}

function focusInput() {
  commandInput.value?.focus({ preventScroll: true })
}

function scheduleInputFocus() {
  window.clearTimeout(focusTimer)
  focusTimer = window.setTimeout(focusInput, 0)
}

function handleDocumentCopy() {
  scheduleInputFocus()
}

function handleWindowFocus() {
  scheduleInputFocus()
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') scheduleInputFocus()
}

async function fitOutputToViewport() {
  const currentLayoutVersion = ++layoutVersion
  await nextTick()
  const viewport = terminalViewport.value
  if (!viewport) return

  while (
    currentLayoutVersion === layoutVersion &&
    outputEntries.value.length &&
    viewport.scrollHeight > viewport.clientHeight
  ) {
    const firstEntry = viewport.querySelector('.terminal-history > *')
    const entryHeight = firstEntry?.getBoundingClientRect().height || 22
    const overflow = viewport.scrollHeight - viewport.clientHeight
    const removeCount = Math.max(1, Math.ceil(overflow / entryHeight))
    outputEntries.value.splice(0, Math.min(removeCount, outputEntries.value.length))
    await nextTick()
  }

  if (currentLayoutVersion === layoutVersion) {
    focusInput()
  }
}

function handleWindowResize() {
  fitOutputToViewport()
}

function clearVisibleOutput() {
  outputEntries.value = []
  fitOutputToViewport()
}

function handleGlobalKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'l') {
    event.preventDefault()
    clearVisibleOutput()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
  window.addEventListener('focus', handleWindowFocus)
  window.addEventListener('resize', handleWindowResize)
  document.addEventListener('copy', handleDocumentCopy)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  focusInput()
  fitOutputToViewport()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
  window.removeEventListener('focus', handleWindowFocus)
  window.removeEventListener('resize', handleWindowResize)
  document.removeEventListener('copy', handleDocumentCopy)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.clearTimeout(focusTimer)
  layoutVersion += 1
})
</script>

<style src="./style.css"></style>
