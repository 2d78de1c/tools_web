const encoder = new TextEncoder()

export function encodeUtf8(input) {
  if (typeof input !== 'string') throw new TypeError('请输入文本')
  if (/[\uD800-\uDFFF]/u.test(input)) {
    throw new URIError('输入含有不成对的 UTF-16 代理项，请修正后重试')
  }
  return encoder.encode(input)
}
