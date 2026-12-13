import assert from 'node:assert/strict'
import test from 'node:test'
import { jsonDiagnostic } from '../src/features/json/jsonDiagnostic.js'

test('JSON 校验定位缺失值和尾随逗号，浏览器未给出偏移时也能定位', () => {
  for (const [text, line, column, hint] of [
    ['{"id":}', 1, 7, '冒号后缺少值。'],
    ['{\n  "id": 1,\n}', 3, 1, '最后一项后面不能有逗号。'],
    ['[\n  true,\n  ]', 3, 3, '最后一项后面不能有逗号。']
  ]) {
    const expected = { line, column, hint, position: text.length - 1 }
    assert.deepEqual(jsonDiagnostic(text, new SyntaxError()), expected)
    assert.throws(() => JSON.parse(text), cause => {
      assert.deepEqual(jsonDiagnostic(text, cause), expected)
      return true
    })
  }
})

test('JSON 报错使用解析器的精确位置，不回显原文', () => {
  const raw = '{"private_field":"未闭合'
  const error = new SyntaxError(`Unterminated string in JSON at position ${raw.length} (line 1 column ${raw.length + 1})`)
  assert.deepEqual(jsonDiagnostic(raw, error), {
    position: raw.length, hint: '字符串缺少结束的双引号。', line: 1, column: raw.length + 1
  })
  assert.doesNotMatch(jsonDiagnostic(raw, new SyntaxError(raw)).hint, /private_field/)
})

test('转义片段提示去转义，缺少结束括号定位到文本末尾', () => {
  assert.match(jsonDiagnostic(String.raw`{\"n\": 2}`, new SyntaxError()).hint, /去转义/)
  const raw = '{\n  "n": []'
  const issue = jsonDiagnostic(raw, new SyntaxError())
  assert.equal(issue.position, raw.length)
  assert.equal(issue.line, 2)
  assert.equal(issue.column, 10)
  assert.match(issue.hint, /不完整/)
})
