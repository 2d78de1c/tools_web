import { encodeUtf8 } from '../../shared/utf8.js'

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
