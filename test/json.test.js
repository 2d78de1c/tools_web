import assert from 'node:assert/strict'
import test from 'node:test'
import { processJson } from '../src/features/json/json.js'

test('JSON 格式化和压缩只调整字符串外的空白', () => {
  const value = String.raw`"前  后, \" \u4f60 \\{ \/ \n"`
  const raw = `{ "id" : 9007199254740993 , "huge": 1e400, "id" : -0,
    "2" : [ { }, [ ], 1.2300E+4 ], "1" : ${value} }`

  const compressed = processJson('compress', raw)
  const formatted = processJson('format', raw)

  assert.equal(
    compressed.result,
    `{"id":9007199254740993,"huge":1e400,"id":-0,"2":[{},[],1.2300E+4],"1":${value}}`
  )
  assert.equal(formatted.result, `{
  "id": 9007199254740993,
  "huge": 1e400,
  "id": -0,
  "2": [
    {},
    [],
    1.2300E+4
  ],
  "1": ${value}
}`)
})

test('JSON 转义与去转义只处理一层，保留原有换行、空白和反斜杠', () => {
  const input = ' {\n  "键": "C:\\\\tmp", "id": 9007199254740993\n} '
  const escaped = processJson('escape', input).result
  assert.equal(escaped, String.raw` {\n  \"键\": \"C:\\\\tmp\", \"id\": 9007199254740993\n} `)
  assert.equal(processJson('unescape', escaped).result, input)
  assert.equal(processJson('unescape', JSON.stringify(input)).result, input)
  assert.equal(processJson('unescape', input).result, input)
  assert.equal(processJson('unescape', '{\n  \\"a\\": \\"b\\"\n}').result, '{\n  "a": "b"\n}')
  assert.throws(() => processJson('unescape', String.raw`\q`), SyntaxError)
})

test('Unicode 编码和还原支持中文、非 ASCII 字符与代理对', () => {
  const input = '{"中文":"é😀","id":9007199254740993,"id":1e309}'
  const encoded = processJson('chineseToUnicode', input).result
  assert.equal(encoded, String.raw`{"\u4e2d\u6587":"\u00e9\ud83d\ude00","id":9007199254740993,"id":1e309}`)
  assert.equal(processJson('unicodeToChinese', encoded).result, input)
  assert.equal(processJson('unicodeToChinese', String.raw`\u4F60\u597D\uD83D\uDE00`).result, '你好😀')
})

test('Unicode 还原保留字面量、JSON 特殊字符、孤立代理项和无效编码', () => {
  const raw = String.raw`["\\u4e2d","\\\u6587","\u000A\u0022\u005C","\uD800a\uDC00"]`
  const decoded = processJson('unicodeToChinese', raw).result
  assert.equal(decoded, String.raw`["\\u4e2d","\\文","\u000A\u0022\u005C","\uD800a\uDC00"]`)
  assert.deepEqual(JSON.parse(decoded), JSON.parse(raw))
  assert.equal(processJson('unicodeToChinese', String.raw`\u12zz`).result, String.raw`\u12zz`)
})
