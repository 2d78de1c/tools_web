// Compatibility entry for the original command syntax. The web UI imports each feature directly.
import { calculateHash } from '../features/hash/hash.js'
import { generateUuids } from '../features/uuid/uuid.js'
import { convertBase64 } from '../features/base64/base64.js'
import { processJson as transformJson } from '../features/json/json.js'
import { generatePasswords, PASSWORD_SYMBOLS, validatePasswordSize } from '../features/password/password.js'

export { calculateHash, generateUuids, convertBase64, generatePasswords, PASSWORD_SYMBOLS }

const PASSWORD_GROUPS = [
  'abcdefghijkmnopqrstuvwxyz',
  'ABCDEFGHJKLMNPQRSTUVWXYZ',
  '23456789'
]

function stripOuterQuotes(value) {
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

function stripSingleOuterQuotes(value) {
  const trimmed = value.trim()
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

function tokenizeArguments(value) {
  const tokens = []
  let token = ''
  let quote = ''
  let escaping = false
  let hasQuotesOrEscapes = false

  for (const character of value.trim()) {
    if (escaping) {
      token += character
      escaping = false
      continue
    }
    if (character === '\\') {
      escaping = true
      hasQuotesOrEscapes = true
      continue
    }
    if (quote) {
      if (character === quote) {
        quote = ''
      } else {
        token += character
      }
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      hasQuotesOrEscapes = true
      continue
    }
    if (/\s/.test(character)) {
      if (token || hasQuotesOrEscapes) {
        tokens.push({ value: token, hasQuotesOrEscapes })
        token = ''
        hasQuotesOrEscapes = false
      }
      continue
    }
    token += character
  }

  if (escaping || quote) {
    throw new Error('参数中的引号或转义符不完整')
  }
  if (token || hasQuotesOrEscapes) tokens.push({ value: token, hasQuotesOrEscapes })
  return tokens
}

function runHash(command) {
  const match = command.match(/^hash\s+(md5|sha1|sha256|sha384|sha512)\s+([\s\S]+)$/i)
  if (!match) throw new Error('用法：hash <md5|sha1|sha256|sha384|sha512> <字符串>')

  const algorithm = match[1].toLowerCase()
  const input = stripOuterQuotes(match[2])
  return {
    label: '结果：',
    result: calculateHash(algorithm, input),
    meta: [`算法: ${algorithm}`, `输入: ${input}`]
  }
}

function runUuid(command) {
  const match = command.match(/^uuid\s+generate(?:\s+(\d+))?\s*$/i)
  if (!match) throw new Error('用法：uuid generate [数量]')

  const count = Number(match[1] || 1)
  const values = generateUuids(count)
  return {
    label: `生成 ${count} 个 UUID：`,
    result: values.join('\n'),
    meta: ['版本: UUID v4', `数量: ${count}`]
  }
}

function runBase64(command) {
  const match = command.match(/^base64\s+(encode|decode)\s+([\s\S]+)$/i)
  if (!match) throw new Error('用法：base64 <encode|decode> <文本>')

  const operation = match[1].toLowerCase()
  const input = stripOuterQuotes(match[2])
  return {
    label: operation === 'encode' ? '编码结果：' : '解码结果：',
    result: convertBase64(operation, input),
    meta: [`操作: ${operation}`, `输入长度: ${input.length} 字符`]
  }
}

export function processJson(operation, raw) {
  const { result, type } = transformJson(operation, raw)
  const labels = { format: '格式化结果：', compress: '压缩结果：', validate: '验证通过：' }
  const meta = [`操作: ${operation}`]
  if (type) meta.push(`类型: ${type}`)
  return { label: labels[operation] ?? '转换结果：', result, meta }
}

function runJson(command) {
  const match = command.match(/^json\s+(format|compress|validate)\s+([\s\S]+)$/i)
  if (!match) throw new Error('用法：json <format|compress|validate> <JSON>')

  const operation = match[1].toLowerCase()
  return processJson(operation, stripSingleOuterQuotes(match[2]))
}

function runPassword(command) {
  const match = command.match(/^password\s+generate(?=\s|$)([\s\S]*)$/i)
  if (!match) throw new Error('用法：password generate [长度] [数量] [选项]')

  const tokens = tokenizeArguments(match[1])
  let length = 20
  let count = 1
  let cursor = 0

  if (/^\d+$/.test(tokens[cursor]?.value || '')) {
    length = Number(tokens[cursor].value)
    cursor += 1
  }
  if (/^\d+$/.test(tokens[cursor]?.value || '')) {
    count = Number(tokens[cursor].value)
    cursor += 1
  }
  validatePasswordSize(length, count)

  let includeSymbols = false
  let excludedCharacters = ''
  while (cursor < tokens.length) {
    const option = tokens[cursor].value.toLowerCase()
    if (option === '--symbols') {
      includeSymbols = true
      cursor += 1
      continue
    }
    if (option === '--exclude') {
      const argument = tokens[cursor + 1]
      if (!argument || (!argument.hasQuotesOrEscapes && /^--(?:symbols|exclude)$/i.test(argument.value))) {
        throw new Error('--exclude 后必须提供要排除的字符')
      }
      excludedCharacters += argument.value
      cursor += 2
      continue
    }
    throw new Error(`未知参数：${tokens[cursor].value}`)
  }

  const excluded = new Set(excludedCharacters)
  if (includeSymbols && [...PASSWORD_SYMBOLS].every((character) => excluded.has(character))) {
    throw new Error('--symbols 已启用，但特殊字符均被排除')
  }

  const groups = includeSymbols ? [...PASSWORD_GROUPS, PASSWORD_SYMBOLS] : PASSWORD_GROUPS
  // The old command syntax skips exhausted default groups. The form requires every selected group.
  const characterGroups = groups.filter(group => [...group].some(char => !excluded.has(char)))
  if (!characterGroups.length) throw new Error('排除字符后没有可用字符')
  const passwords = generatePasswords({ length, count, characterGroups, excludedCharacters })

  return {
    label: `生成 ${count} 个安全密码：`,
    result: passwords.join('\n'),
    meta: [
      `长度: ${length}`,
      `特殊字符: ${includeSymbols ? '开启' : '关闭'}`,
      `排除字符: ${excluded.size}`
    ]
  }
}

const TOOL_RUNNERS = {
  hash: runHash,
  uuid: runUuid,
  base64: runBase64,
  json: runJson,
  password: runPassword
}

export function runToolCommand(toolKey, command) {
  if (!Object.hasOwn(TOOL_RUNNERS, toolKey)) throw new Error('未知工具')
  return TOOL_RUNNERS[toolKey](command)
}
