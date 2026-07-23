import CryptoJS from 'crypto-js'

const HASH_ALGORITHMS = {
  md5: CryptoJS.MD5,
  sha1: CryptoJS.SHA1,
  sha256: CryptoJS.SHA256,
  sha384: CryptoJS.SHA384,
  sha512: CryptoJS.SHA512
}

const PASSWORD_GROUPS = [
  'abcdefghijkmnopqrstuvwxyz',
  'ABCDEFGHJKLMNPQRSTUVWXYZ',
  '23456789'
]
const PASSWORD_SYMBOLS = '!@#$%^&*()-_=+'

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

function getCryptoApi() {
  const cryptoApi = globalThis.crypto
  if (!cryptoApi?.getRandomValues) {
    throw new Error('当前浏览器不支持安全随机数生成')
  }
  return cryptoApi
}

function secureRandomIndex(max, cryptoApi = getCryptoApi()) {
  if (!Number.isSafeInteger(max) || max < 1) {
    throw new Error('随机数范围无效')
  }

  const ceiling = Math.floor(0x100000000 / max) * max
  const random = new Uint32Array(1)
  do {
    cryptoApi.getRandomValues(random)
  } while (random[0] >= ceiling)
  return random[0] % max
}

function secureShuffle(values, cryptoApi) {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const target = secureRandomIndex(index + 1, cryptoApi)
    ;[values[index], values[target]] = [values[target], values[index]]
  }
  return values
}

function createUuidV4(cryptoApi = getCryptoApi()) {
  if (typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }

  const bytes = new Uint8Array(16)
  cryptoApi.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const value = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`
}

function tokenizeArguments(value) {
  const tokens = []
  let token = ''
  let quote = ''
  let escaping = false
  let hasToken = false

  for (const character of value.trim()) {
    if (escaping) {
      token += character
      escaping = false
      hasToken = true
      continue
    }
    if (character === '\\') {
      escaping = true
      hasToken = true
      continue
    }
    if (quote) {
      if (character === quote) {
        quote = ''
      } else {
        token += character
      }
      hasToken = true
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      hasToken = true
      continue
    }
    if (/\s/.test(character)) {
      if (hasToken) {
        tokens.push(token)
        token = ''
        hasToken = false
      }
      continue
    }
    token += character
    hasToken = true
  }

  if (escaping || quote) {
    throw new Error('参数中的引号或转义符不完整')
  }
  if (hasToken) tokens.push(token)
  return tokens
}

function encodeBase64(input) {
  const bytes = new TextEncoder().encode(input)
  const chunks = []
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(index, index + chunkSize)))
  }
  return btoa(chunks.join(''))
}

function normalizeBase64(input) {
  const normalized = input.replace(/\s+/g, '')
  if (!normalized) return ''
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error('输入不是有效的 Base64 文本')
  }

  const paddingIndex = normalized.indexOf('=')
  const content = paddingIndex === -1 ? normalized : normalized.slice(0, paddingIndex)
  if (content.length % 4 === 1 || (paddingIndex !== -1 && normalized.length % 4 !== 0)) {
    throw new Error('输入不是有效的 Base64 文本')
  }
  return content.padEnd(Math.ceil(content.length / 4) * 4, '=')
}

function decodeBase64(input) {
  let binary
  try {
    binary = atob(normalizeBase64(input))
  } catch {
    throw new Error('输入不是有效的 Base64 文本')
  }

  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('Base64 解码结果不是有效的 UTF-8 文本')
  }
}

function runHash(command) {
  const match = command.match(/^hash\s+(md5|sha1|sha256|sha384|sha512)\s+([\s\S]+)$/i)
  if (!match) throw new Error('用法：hash <md5|sha1|sha256|sha384|sha512> <字符串>')

  const algorithm = match[1].toLowerCase()
  const input = stripOuterQuotes(match[2])
  return {
    label: '结果：',
    result: HASH_ALGORITHMS[algorithm](input).toString(),
    meta: [`算法: ${algorithm}`, `输入: ${input}`]
  }
}

function runUuid(command) {
  const match = command.match(/^uuid\s+generate(?:\s+(\d+))?$/i)
  if (!match) throw new Error('用法：uuid generate [数量]')

  const count = Number(match[1] || 1)
  if (count < 1 || count > 100) throw new Error('数量必须在 1 到 100 之间')
  const cryptoApi = getCryptoApi()
  const values = Array.from({ length: count }, () => createUuidV4(cryptoApi))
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
    result: operation === 'encode' ? encodeBase64(input) : decodeBase64(input),
    meta: [`操作: ${operation}`, `输入长度: ${input.length} 字符`]
  }
}

function runJson(command) {
  const match = command.match(/^json\s+(format|compress|validate)\s+([\s\S]+)$/i)
  if (!match) throw new Error('用法：json <format|compress|validate> <JSON>')

  const operation = match[1].toLowerCase()
  const raw = stripSingleOuterQuotes(match[2])
  const parsed = JSON.parse(raw)
  const type = parsed === null ? 'null' : Array.isArray(parsed) ? 'array' : typeof parsed

  if (operation === 'format') {
    return {
      label: '格式化结果：',
      result: JSON.stringify(parsed, null, 2),
      meta: [`操作: ${operation}`, `类型: ${type}`]
    }
  }
  if (operation === 'compress') {
    return {
      label: '压缩结果：',
      result: JSON.stringify(parsed),
      meta: [`操作: ${operation}`, `类型: ${type}`]
    }
  }
  return {
    label: '验证通过：',
    result: 'JSON 语法有效',
    meta: [`操作: ${operation}`, `类型: ${type}`]
  }
}

function runPassword(command) {
  const match = command.match(/^password\s+generate\b([\s\S]*)$/i)
  if (!match) throw new Error('用法：password generate [长度] [数量] [选项]')

  const tokens = tokenizeArguments(match[1])
  let length = 20
  let count = 1
  let cursor = 0

  if (/^\d+$/.test(tokens[cursor] || '')) {
    length = Number(tokens[cursor])
    cursor += 1
  }
  if (/^\d+$/.test(tokens[cursor] || '')) {
    count = Number(tokens[cursor])
    cursor += 1
  }
  if (length < 8 || length > 128) throw new Error('密码长度必须在 8 到 128 之间')
  if (count < 1 || count > 50) throw new Error('生成数量必须在 1 到 50 之间')

  let includeSymbols = false
  let excludedCharacters = ''
  while (cursor < tokens.length) {
    const option = tokens[cursor].toLowerCase()
    if (option === '--symbols') {
      includeSymbols = true
      cursor += 1
      continue
    }
    if (option === '--exclude') {
      if (cursor + 1 >= tokens.length) {
        throw new Error('--exclude 后必须提供要排除的字符')
      }
      excludedCharacters += tokens[cursor + 1]
      cursor += 2
      continue
    }
    throw new Error(`未知参数：${tokens[cursor]}`)
  }

  const excluded = new Set(excludedCharacters)
  const groups = PASSWORD_GROUPS.map((group) =>
    [...group].filter((character) => !excluded.has(character)).join('')
  ).filter(Boolean)
  if (includeSymbols) {
    const symbols = [...PASSWORD_SYMBOLS]
      .filter((character) => !excluded.has(character))
      .join('')
    if (!symbols) throw new Error('--symbols 已启用，但特殊字符均被排除')
    groups.push(symbols)
  }

  const characters = groups.join('')
  if (!characters) throw new Error('排除字符后没有可用字符')
  const cryptoApi = getCryptoApi()
  const passwords = Array.from({ length: count }, () => {
    const password = groups.map((group) => group[secureRandomIndex(group.length, cryptoApi)])
    while (password.length < length) {
      password.push(characters[secureRandomIndex(characters.length, cryptoApi)])
    }
    return secureShuffle(password, cryptoApi).join('')
  })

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
  const runner = TOOL_RUNNERS[toolKey]
  if (!runner) throw new Error('未知工具')
  return runner(command)
}
