import { jsonLanguage } from '@codemirror/lang-json'

// Some engines omit the offset or quote the user's input in the exception.
// Use the same grammar as the editor for a fallback, without displaying the exception.
function errorOffset(text, message) {
  const match = message.match(/at position (\d+)(?: \(line \d+ column \d+\))?$/)
  if (match) return Math.min(Number(match[1]), text.length)
  const cursor = jsonLanguage.parser.parse(text).cursor()
  do {
    if (cursor.type.isError) return cursor.from
  } while (cursor.next())
  return text.length
}

export function jsonDiagnostic(text, cause) {
  const position = errorOffset(text, cause.message)
  const prefix = text.slice(0, position)
  const before = prefix.trimEnd().at(-1)
  const after = text[position]
  let hint = '请检查这里的引号、逗号和括号。'
  if (before === ',' && (after === '}' || after === ']')) hint = '最后一项后面不能有逗号。'
  else if (before === ':' && (!after || '},]'.includes(after))) hint = '冒号后缺少值。'
  else if (/unterminated string/i.test(cause.message)) hint = '字符串缺少结束的双引号。'
  else if (!after) hint = '内容不完整，请检查是否缺少值或结束括号。'
  else if (before === '{' && after === '\\') hint = '内容可能已转义，请尝试「去转义」。'
  else if (cause.message.includes("Expected ':'")) hint = '属性名后缺少冒号。'
  else if (before === '{' || /property name/i.test(cause.message)) hint = '属性名需要用双引号括起来。'
  else if (cause.message.includes("Expected ','")) hint = '请检查这里是否缺少逗号或结束括号。'

  return {
    position, hint,
    line: prefix.split('\n').length,
    column: position - prefix.lastIndexOf('\n')
  }
}
