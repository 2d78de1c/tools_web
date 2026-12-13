import { getCryptoApi } from '../../shared/crypto.js'

export const PASSWORD_SYMBOLS = '!@#$%^&*()-_=+'
const MIN_PASSWORD_ENTROPY_BITS = 32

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

export function validatePasswordSize(length, count) {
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
