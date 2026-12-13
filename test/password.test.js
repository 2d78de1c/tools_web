import assert from 'node:assert/strict'
import test from 'node:test'
import { generatePasswords } from '../src/features/password/password.js'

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
})
