import { getCryptoApi } from '../../shared/crypto.js'

function createUuidV4(cryptoApi) {
  if (typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }

  const bytes = new Uint8Array(16)
  cryptoApi.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const value = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`
}

export function generateUuids(count) {
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error('数量必须在 1 到 100 之间')
  const cryptoApi = getCryptoApi()
  return Array.from({ length: count }, () => createUuidV4(cryptoApi))
}
