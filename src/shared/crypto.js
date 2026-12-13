export function getCryptoApi() {
  const cryptoApi = globalThis.crypto
  if (!cryptoApi?.getRandomValues) {
    throw new Error('当前浏览器不支持安全随机数生成')
  }
  return cryptoApi
}
