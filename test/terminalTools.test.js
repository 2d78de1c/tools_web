import assert from 'node:assert/strict'
import test from 'node:test'
import { runToolCommand } from '../src/services/terminalTools.js'

test('hash 命令计算已知 SHA-256 摘要', () => {
  const output = runToolCommand('hash', 'hash sha256 "hello world"')
  assert.equal(
    output.result,
    'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9'
  )
  assert.deepEqual(output.meta, ['算法: sha256', '输入: hello world'])
})

test('Base64 支持 UTF-8 往返和空文本', () => {
  const encoded = runToolCommand('base64', 'base64 encode "你好，Linux"')
  const decoded = runToolCommand('base64', `base64 decode "${encoded.result}"`)
  const empty = runToolCommand('base64', 'base64 encode ""')

  assert.equal(decoded.result, '你好，Linux')
  assert.equal(empty.result, '')
})

test('Base64 拒绝非法文本和非 UTF-8 解码结果', () => {
  assert.throws(
    () => runToolCommand('base64', 'base64 decode "not@base64"'),
    /不是有效的 Base64/
  )
  assert.throws(
    () => runToolCommand('base64', 'base64 decode "/w=="'),
    /不是有效的 UTF-8/
  )
})

test('JSON 支持对象、字符串和 null 顶层值', () => {
  const formatted = runToolCommand('json', 'json format \'{"ready":true}\'')
  const stringValue = runToolCommand('json', 'json validate "hello"')
  const nullValue = runToolCommand('json', 'json validate null')

  assert.equal(formatted.result, '{\n  "ready": true\n}')
  assert.deepEqual(stringValue.meta, ['操作: validate', '类型: string'])
  assert.deepEqual(nullValue.meta, ['操作: validate', '类型: null'])
})

test('UUID 命令生成指定数量的 RFC 4122 v4 值', () => {
  const output = runToolCommand('uuid', 'uuid generate 3')
  const values = output.result.split('\n')
  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

  assert.equal(values.length, 3)
  assert.equal(new Set(values).size, 3)
  assert.ok(values.every((value) => uuidV4.test(value)))
})

test('密码生成保证各字符组、排除字符和数量约束', () => {
  const output = runToolCommand(
    'password',
    'password generate 16 4 --symbols --exclude "aA2!"'
  )
  const passwords = output.result.split('\n')

  assert.equal(passwords.length, 4)
  for (const password of passwords) {
    assert.equal(password.length, 16)
    assert.doesNotMatch(password, /[aA2!]/)
    assert.match(password, /[b-z]/)
    assert.match(password, /[B-Z]/)
    assert.match(password, /[3-9]/)
    assert.match(password, /[@#$%^&*()\-_=+]/)
  }
})

test('密码命令拒绝未知参数和残缺选项', () => {
  assert.throws(
    () => runToolCommand('password', 'password generate 20 1 --symbol'),
    /未知参数/
  )
  assert.throws(
    () => runToolCommand('password', 'password generate --exclude'),
    /必须提供/
  )
})

test('未知工具和不合法数量返回明确错误', () => {
  assert.throws(() => runToolCommand('missing', 'anything'), /未知工具/)
  assert.throws(() => runToolCommand('uuid', 'uuid generate 101'), /1 到 100/)
})
