import assert from 'node:assert/strict'
import test from 'node:test'
import { convertBase64 } from '../src/features/base64/base64.js'
import { calculateHash } from '../src/features/hash/hash.js'

test('Base64 默认整段处理，启用多行时逐行转换并保留空白和换行符', () => {
  assert.equal(convertBase64('encode', 'A\nB'), 'QQpC')
  assert.equal(convertBase64('decode', 'QQ\npC'), 'A\nB')

  const raw = '\n 中文 \r\n\r\n😀\rB\n'
  const encoded = '\nIOS4reaWhyA=\r\n\r\n8J+YgA==\rQg==\n'
  assert.equal(convertBase64('encode', raw, true), encoded)
  assert.equal(convertBase64('decode', encoded, true), raw)
  assert.equal(convertBase64('decode', '', true), '')
})

test('Base64 逐行转换时按原始行号报告错误，包含空行', () => {
  assert.throws(() => convertBase64('decode', 'YQ==\r\n\n@', true), /第 3 行：输入不是有效的 Base64/)
  assert.throws(() => convertBase64('decode', 'YQ==\r/w==', true), /第 2 行：Base64 解码结果不是有效的 UTF-8/)
  assert.throws(() => convertBase64('encode', '\n\uD800', true), /第 2 行：输入含有不成对的 UTF-16/)
})

test('Base64 和 Hash 拒绝不完整的 Unicode 字符，保留合法的替换字符和 emoji', () => {
  for (const input of ['x\uD800', '\uDC00y']) {
    assert.throws(() => convertBase64('encode', input), /不成对的 UTF-16/)
    assert.throws(() => calculateHash('sha256', input), /不成对的 UTF-16/)
  }
  const valid = '\uFFFD😀'
  assert.equal(convertBase64('decode', convertBase64('encode', valid)), valid)
})
