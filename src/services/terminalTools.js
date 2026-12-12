import { md5, sha1 } from '@noble/hashes/legacy.js'
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'

const HASH_ALGORITHMS = { md5, sha1, sha256, sha384, sha512 }

const PASSWORD_GROUPS = [
  'abcdefghijkmnopqrstuvwxyz',
  'ABCDEFGHJKLMNPQRSTUVWXYZ',
  '23456789'
]
export const PASSWORD_SYMBOLS = '!@#$%^&*()-_=+'
const MIN_PASSWORD_ENTROPY_BITS = 32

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

function createRandomIndex(drawCount) {
  const cryptoApi = getCryptoApi()
  const buffer = new Uint32Array(Math.min(drawCount, 256))
  let cursor = buffer.length

  return (max) => {
    const ceiling = 0x100000000 - (0x100000000 % max)
    let value
    do {
      if (cursor === buffer.length) {
        cryptoApi.getRandomValues(buffer)
        cursor = 0
      }
      value = buffer[cursor++]
    } while (value >= ceiling)
    return value % max
  }
}

function secureShuffle(values, randomIndex) {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const target = randomIndex(index + 1)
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

function encodeUtf8(input) {
  if (/[\uD800-\uDFFF]/u.test(input)) {
    throw new URIError('输入含有不成对的 UTF-16 代理项，请修正后重试')
  }
  return utf8ToBytes(input)
}

function encodeBase64(input) {
  const bytes = encodeUtf8(input)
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
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    throw new Error('Base64 解码结果不是有效的 UTF-8 文本')
  }
}

export function calculateHash(algorithm, input) {
  if (!Object.hasOwn(HASH_ALGORITHMS, algorithm)) throw new Error('未知哈希算法')
  return bytesToHex(HASH_ALGORITHMS[algorithm](encodeUtf8(input)))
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

export function generateUuids(count) {
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error('数量必须在 1 到 100 之间')
  const cryptoApi = getCryptoApi()
  return Array.from({ length: count }, () => createUuidV4(cryptoApi))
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

export function convertBase64(operation, input, byLine = false) {
  if (operation !== 'encode' && operation !== 'decode') throw new Error('未知 Base64 操作')
  const convert = operation === 'encode' ? encodeBase64 : decodeBase64
  if (!byLine) return convert(input)

  // Captured separators occupy odd indexes and keep each original line ending.
  const parts = input.split(/(\r\n|\r|\n)/)
  for (let index = 0; index < parts.length; index += 2) {
    if (!parts[index]) continue
    try {
      parts[index] = convert(parts[index])
    } catch (cause) {
      throw new Error(`第 ${index / 2 + 1} 行：${cause.message}`, { cause })
    }
  }
  return parts.join('')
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

function formatJson(raw, pretty) {
  // The caller has validated the input, so each token can be copied as written.
  const tokens = raw.matchAll(/"[^"\\]*(?:\\.[^"\\]*)*"|[\[\]{},:]|[^"\[\]{},: \t\r\n]+/g)
  const parts = []
  let previous = ''
  let depth = 0

  for (const [token] of tokens) {
    if (pretty) {
      const followsOpening = previous === '{' || previous === '['
      const isClosing = token === '}' || token === ']'
      if (followsOpening) depth += 1
      if (isClosing) depth -= 1

      if (
        previous === ',' ||
        (followsOpening && !isClosing) ||
        (isClosing && !followsOpening)
      ) {
        parts.push('\n', '  '.repeat(depth))
      } else if (previous === ':') {
        parts.push(' ')
      }
    }
    parts.push(token)
    previous = token
  }

  return parts.join('')
}

function runJson(command) {
  const match = command.match(/^json\s+(format|compress|validate)\s+([\s\S]+)$/i)
  if (!match) throw new Error('用法：json <format|compress|validate> <JSON>')

  const operation = match[1].toLowerCase()
  return processJson(operation, stripSingleOuterQuotes(match[2]))
}

function unescapeJson(raw) {
  try {
    // Only unwrap a JSON string. Keep escapes inside existing objects and arrays intact.
    const parsed = JSON.parse(raw)
    return typeof parsed === 'string' ? parsed : raw
  } catch {
    // An escaped fragment may omit the surrounding quotes and span multiple lines.
    const fragment = raw.replace(/[\r\n\t]/g, (char) => JSON.stringify(char).slice(1, -1))
    return JSON.parse('"' + fragment + '"')
  }
}

function decodeUnicode(raw) {
  // Match literal backslash pairs and UTF-16 surrogate pairs before individual escapes.
  const escapes = /\\\\|\\u[dD][89abAB][\da-fA-F]{2}\\u[dD][c-fC-F][\da-fA-F]{2}|\\u[\da-fA-F]{4}/g
  return raw.replace(escapes, (token) => {
    if (token === '\\\\') return token
    const char = JSON.parse('"' + token + '"')
    // Keep JSON string delimiters, control characters and lone surrogates escaped.
    return /["\\\u0000-\u001f\ud800-\udfff]/u.test(char) ? token : char
  })
}

const JSON_TEXT_TRANSFORMS = {
  escape: (raw) => JSON.stringify(raw).slice(1, -1),
  unescape: unescapeJson,
  unicodeToChinese: decodeUnicode,
  chineseToUnicode: (raw) => raw.replace(/[^\x00-\x7f]/g, (unit) =>
    '\\u' + unit.charCodeAt(0).toString(16).padStart(4, '0'))
}

export function processJson(operation, raw) {
  if (Object.hasOwn(JSON_TEXT_TRANSFORMS, operation)) {
    return {
      label: '转换结果：',
      result: JSON_TEXT_TRANSFORMS[operation](raw),
      meta: [`操作: ${operation}`]
    }
  }
  if (!['format', 'compress', 'validate'].includes(operation)) throw new Error('未知 JSON 操作')
  const parsed = JSON.parse(raw)
  const type = parsed === null ? 'null' : Array.isArray(parsed) ? 'array' : typeof parsed

  if (operation !== 'validate') {
    return {
      label: operation === 'format' ? '格式化结果：' : '压缩结果：',
      result: formatJson(raw, operation === 'format'),
      meta: [`操作: ${operation}`, `类型: ${type}`]
    }
  }
  return {
    label: '验证通过：',
    result: 'JSON 语法有效',
    meta: [`操作: ${operation}`, `类型: ${type}`]
  }
}

function validatePasswordSize(length, count) {
  if (!Number.isInteger(length) || length < 8 || length > 128) {
    throw new Error('密码长度必须在 8 到 128 之间')
  }
  if (!Number.isInteger(count) || count < 1 || count > 50) {
    throw new Error('生成数量必须在 1 到 50 之间')
  }
}

function availablePasswordGroups(characterGroups, excluded) {
  return characterGroups.map((group) => [...new Set(group)].filter((character) => !excluded.has(character)))
}

function samplePasswords(length, count, groups) {
  const characters = [...new Set(groups.flat())]
  if (!characters.length) throw new Error('排除字符后没有可用字符')
  if (groups.length > length) throw new Error('密码长度不能小于所用字符组数')

  // Count the independent draws before shuffling to get a conservative entropy bound.
  const entropyBits = groups.reduce(
    (bits, group) => bits + Math.log2(group.length),
    (length - groups.length) * Math.log2(characters.length)
  )
  if (entropyBits < MIN_PASSWORD_ENTROPY_BITS) {
    throw new Error('密码的随机性过低，请增加长度或保留更多字符')
  }

  // Each password draws once per character and once per shuffle step.
  const randomIndex = createRandomIndex(count * (length * 2 - 1))
  return Array.from({ length: count }, () => {
    const password = groups.map((group) => group[randomIndex(group.length)])
    while (password.length < length) {
      password.push(characters[randomIndex(characters.length)])
    }
    return secureShuffle(password, randomIndex).join('')
  })
}

export function generatePasswords({ length, count, characterGroups, excludedCharacters = '' }) {
  validatePasswordSize(length, count)
  if (!characterGroups.length) throw new Error('请至少选择一组用于生成密码的字符')
  const groups = availablePasswordGroups(characterGroups, new Set(excludedCharacters))
  if (groups.some((group) => !group.length)) {
    throw new Error('选中的字符类型没有可用字符，请调整排除字符或取消勾选该类型')
  }
  return samplePasswords(length, count, groups)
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
  const available = availablePasswordGroups(groups, excluded).filter((group) => group.length)
  const passwords = samplePasswords(length, count, available)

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
