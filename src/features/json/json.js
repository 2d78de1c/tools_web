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
    return { result: JSON_TEXT_TRANSFORMS[operation](raw) }
  }
  if (!['format', 'compress', 'validate'].includes(operation)) throw new Error('未知 JSON 操作')
  const parsed = JSON.parse(raw)
  const type = parsed === null ? 'null' : Array.isArray(parsed) ? 'array' : typeof parsed
  const result = operation === 'validate' ? 'JSON 语法有效' : formatJson(raw, operation === 'format')
  return { result, type }
}
