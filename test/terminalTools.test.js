import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { calculateHash, convertBase64, generatePasswords, processJson, runToolCommand } from '../src/services/terminalTools.js'

test('hash 命令计算已知 SHA-256 摘要', () => {
  const output = runToolCommand('hash', 'hash sha256 "hello world"')
  assert.equal(
    output.result,
    'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9'
  )
  assert.deepEqual(output.meta, ['算法: sha256', '输入: hello world'])
})

test('Hash 的五种算法都按 UTF-8 计算 Unicode 原文', () => {
  const input = ' \uFEFF你好😀\nCafe\u0301 '
  for (const algorithm of ['md5', 'sha1', 'sha256', 'sha384', 'sha512']) {
    const output = runToolCommand('hash', `hash ${algorithm.toUpperCase()} "${input}"`)
    assert.equal(output.result, createHash(algorithm).update(input, 'utf8').digest('hex'), algorithm)
    assert.deepEqual(output.meta, [`算法: ${algorithm}`, `输入: ${input}`])
  }
})

test('Hash 拒绝不成对的 UTF-16 代理项', () => {
  assert.throws(() => runToolCommand('hash', 'hash sha256 "\uD800"'), URIError)
})

test('Hash 和 Base64 保留引号内首尾空格与换行', () => {
  const raw = '\n abc \n'
  const hash = runToolCommand('hash', `hash sha256 "${raw}"  `)
  const encoded = runToolCommand('base64', `base64 encode "${raw}"  `)
  const decoded = runToolCommand('base64', `base64 decode "${encoded.result}"`)

  assert.equal(hash.result, '58ed8cccadaf66be90de8c02534a8c952606b33cafd89c0fa08f1e3c3e468103')
  assert.equal(encoded.result, 'CiBhYmMgCg==')
  assert.equal(decoded.result, raw)
})

test('Base64 支持 UTF-8 往返和空文本', () => {
  const encoded = runToolCommand('base64', 'base64 encode "你好，Linux"')
  const decoded = runToolCommand('base64', `base64 decode "${encoded.result}"`)
  const empty = runToolCommand('base64', 'base64 encode ""')

  assert.equal(decoded.result, '你好，Linux')
  assert.equal(empty.result, '')
})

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

test('Base64 保留 UTF-8 文本开头的 U+FEFF', () => {
  const raw = '\uFEFFa'
  const encoded = runToolCommand('base64', `base64 encode "${raw}"`)
  const decoded = runToolCommand('base64', `base64 decode "${encoded.result}"`)

  assert.equal(encoded.result, '77u/YQ==')
  assert.equal(decoded.result, raw)
})

test('Base64 和 Hash 拒绝不完整的 Unicode 字符，保留合法的替换字符和 emoji', () => {
  for (const input of ['x\uD800', '\uDC00y']) {
    assert.throws(() => convertBase64('encode', input), /不成对的 UTF-16/)
    assert.throws(() => calculateHash('sha256', input), /不成对的 UTF-16/)
  }
  const valid = '\uFFFD😀'
  assert.equal(convertBase64('decode', convertBase64('encode', valid)), valid)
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

test('JSON 格式化和压缩只调整字符串外的空白', () => {
  const value = String.raw`"前  后, \" \u4f60 \\{ \/ \n"`
  const raw = `{ "id" : 9007199254740993 , "huge": 1e400, "id" : -0,
    "2" : [ { }, [ ], 1.2300E+4 ], "1" : ${value} }`

  const compressed = runToolCommand('json', `json compress ${raw}`)
  const formatted = runToolCommand('json', `json format ${raw}`)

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

test('JSON 命令仍拒绝语法无效的输入', () => {
  for (const operation of ['format', 'compress', 'validate']) {
    assert.throws(() => runToolCommand('json', `json ${operation} [1,]`), SyntaxError)
  }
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

test('UUID 命令生成指定数量的 RFC 4122 v4 值', () => {
  const output = runToolCommand('uuid', 'uuid generate 3  ')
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
  assert.throws(
    () => runToolCommand('password', 'password generate --exclude --symbols'),
    /必须提供/
  )
  assert.throws(
    () => runToolCommand('password', 'password generate--symbols'),
    /用法/
  )
})

test('密码命令允许用引号排除看起来像选项的文字', () => {
  const output = runToolCommand('password', 'password generate 8 --exclude "--symbols" --symbols  ')

  assert.equal(output.result.length, 8)
  assert.doesNotMatch(output.result, /[-symbols]/)
  assert.match(output.result, /[@#$%^&*()_=+!]/)
})

test('密码命令拒绝只剩一个字符的候选池', () => {
  const excluded = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ3456789'

  assert.throws(
    () => runToolCommand('password', `password generate 128 --exclude "${excluded}"`),
    /随机性过低/
  )
})

test('密码命令根据可用字符组和长度拒绝过弱的配置', () => {
  const excluded = 'bcdefghijkmnopqrstuvwxyzBCDEFGHJKLMNPQRSTUVWXYZ456789'

  assert.throws(
    () => runToolCommand('password', `password generate 16 --exclude "${excluded}"`),
    /随机性过低/
  )
  const accepted = runToolCommand('password', `password generate 19 --exclude "${excluded}"`)
  assert.match(accepted.result, /^[aA23]{19}$/)
  assert.match(accepted.result, /a/)
  assert.match(accepted.result, /A/)
  assert.match(accepted.result, /[23]/)

  assert.equal(runToolCommand('password', 'password generate 8').result.length, 8)
  assert.equal(runToolCommand('password', 'password generate 8 --symbols').result.length, 8)
})

test('表单密码支持单一字符组与完整数字范围', () => {
  const passwords = generatePasswords({
    length: 16,
    count: 3,
    characterGroups: ['0123456789'],
    excludedCharacters: '1234'
  })

  assert.equal(passwords.length, 3)
  for (const password of passwords) assert.match(password, /^[056789]{16}$/)
})

test('批量密码生成复用随机缓冲区，越界样本会被丢弃并重新取样', (t) => {
  let fills = 0
  t.mock.method(globalThis.crypto, 'getRandomValues', (buffer) => {
    buffer.fill(1)
    if (fills++ === 0) buffer[0] = 0xffffffff
    return buffer
  })

  const options = { length: 16, count: 1, characterGroups: ['0123456789'] }
  assert.deepEqual(generatePasswords(options), ['1'.repeat(16)])
  assert.equal(fills, 2)
  fills = 0
  const batch = generatePasswords({ ...options, length: 128, count: 50 })
  assert.deepEqual(batch, Array(50).fill('1'.repeat(128)))
  assert.ok(fills < 100)
})

test('表单密码按字符处理排除和自定义组重叠', () => {
  const passwords = generatePasswords({
    length: 16,
    count: 3,
    characterGroups: ['0123456789', '22😀😀!'],
    excludedCharacters: '0123!'
  })

  assert.equal(passwords.length, 3)
  for (const password of passwords) {
    assert.equal([...password].length, 16)
    assert.match(password, /^[456789😀]+$/u)
    assert.match(password, /[456789]/)
    assert.match(password, /😀/u)
  }
  const overlapping = generatePasswords({
    length: 16,
    count: 10,
    characterGroups: ['abcdefghijklmnopqrstuvwxyz', 'aaa']
  })
  assert.ok(overlapping.every((password) => password.includes('a')))
  assert.throws(() => generatePasswords({
    length: 16,
    count: 1,
    characterGroups: ['aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaabbbbbbbbbbbbbbbb']
  }), /随机性过低/)
})

test('表单密码拒绝空字符组和非法长度或数量', () => {
  const options = { length: 16, count: 1, characterGroups: ['0123456789'] }
  assert.throws(() => generatePasswords({ ...options, characterGroups: [] }), /至少选择一组/)
  assert.throws(
    () => generatePasswords({ ...options, excludedCharacters: '0123456789' }),
    /没有可用字符/
  )
  assert.throws(() => generatePasswords({ ...options, length: 16.5 }), /密码长度/)
  assert.throws(() => generatePasswords({ ...options, count: 51 }), /生成数量/)
})

test('某个勾选的密码字符组全部被排除时提示修正', () => {
  assert.throws(() => generatePasswords({
    length: 16,
    count: 1,
    characterGroups: ['0123456789', '😀!'],
    excludedCharacters: '!😀'
  }), /调整排除字符或取消勾选/)

  const command = runToolCommand('password', 'password generate 16 --exclude 23456789')
  assert.match(command.result, /^[a-zA-Z]{16}$/)
})

test('未知工具和不合法数量返回明确错误', () => {
  assert.throws(() => runToolCommand('missing', 'anything'), /未知工具/)
  assert.throws(() => runToolCommand('uuid', 'uuid generate 101'), /1 到 100/)
})
