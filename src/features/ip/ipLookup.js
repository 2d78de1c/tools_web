const LOOKUP_ENDPOINT = 'https://ip.zhangzehao.com/ip2location'
const IPV4_ADDRESS = /^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/
const IPV6_ADDRESS = /^[\da-f:.]+$/i
const INVALID_ADDRESS_MESSAGE = '请输入有效的 IPv4 或 IPv6 地址。'
const RESERVED_ADDRESS_MESSAGE = '该地址属于私有或保留范围，无法查询公网归属地。'
const NOT_FOUND_MESSAGE = '查询服务没有此地址的归属记录。'

class IpLookupError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

function normalizeIpv6(address) {
  if (!address.includes(':') || !IPV6_ADDRESS.test(address)) return ''
  try {
    return new URL(`http://[${address}]`).hostname.slice(1, -1)
  } catch {
    return ''
  }
}

function isPublicIpv4([first, second, third, fourth]) {
  // Globally reachable anycast exceptions within the IETF assignments.
  // https://www.iana.org/assignments/iana-ipv4-special-registry/
  if (first === 192 && second === 0 && third === 0) return fourth === 9 || fourth === 10
  return !(
    first === 0 || first === 10 || first === 127 || first >= 224 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && (
      (second === 0 && third === 2) ||
      (second === 88 && third === 99) ||
      second === 168
    )) ||
    (first === 198 && (second === 18 || second === 19 || (second === 51 && third === 100))) ||
    (first === 203 && second === 0 && third === 113)
  )
}

// Global unicast space delegated to the regional registries, checked 2026-12-07. Consecutive
// assignments are grouped by the first two hextets. Unlisted space is reserved.
// https://www.iana.org/assignments/ipv6-unicast-address-assignments/
const regionalIpv6Slash12 = new Set([0x240, 0x241, 0x260, 0x263, 0x280, 0x2a0, 0x2a1, 0x2c0])
const protocolAnycast = new Set(['2001:1::1', '2001:1::2', '2001:1::3'])

function isPublicIpv6(address) {
  const [first, second] = address.split(':')
  const high = Number.parseInt(first, 16)
  const low = Number.parseInt(second || '0', 16)
  if (high === 0x2001) {
    // Specific globally reachable entries take precedence over 2001::/23.
    // https://www.iana.org/assignments/iana-ipv6-special-registry/
    if (low < 0x0200) {
      return protocolAnycast.has(address) || low === 0x0003 ||
        address.startsWith('2001:4:112:') || (low >= 0x0020 && low <= 0x003f)
    }
    return low !== 0x0db8 && (low <= 0x0fff || (low >= 0x1200 && low <= 0x4dff) ||
      (low >= 0x5000 && low <= 0x5fff) || (low >= 0x8000 && low <= 0xbfff))
  }
  if (high === 0x2003) return low < 0x4000
  if (high === 0x2610 || high === 0x2620) return low < 0x0200
  return regionalIpv6Slash12.has(high >>> 4)
}

export function parsePublicIp(value) {
  const address = value.trim()
  if (IPV4_ADDRESS.test(address)) {
    const octets = address.split('.').map(Number)
    if (octets.every((octet) => octet <= 255)) {
      if (isPublicIpv4(octets)) return { address, version: 'IPv4' }
      throw new IpLookupError('reserved-address', RESERVED_ADDRESS_MESSAGE)
    }
  }

  const ipv6 = address.length <= 45 ? normalizeIpv6(address) : ''
  if (ipv6) {
    if (isPublicIpv6(ipv6)) return { address: ipv6, version: 'IPv6' }
    throw new IpLookupError('reserved-address', RESERVED_ADDRESS_MESSAGE)
  }
  throw new IpLookupError('invalid-address', INVALID_ADDRESS_MESSAGE)
}

function readField(value) {
  const field = typeof value === 'string' ? value.trim() : ''
  return field === '-' ? '' : field
}

function formatAsn(value) {
  const digits = typeof value === 'number' ? String(value) : readField(value).replace(/^AS/i, '')
  if (!/^\d{1,10}$/.test(digits)) return ''
  const number = Number(digits)
  return number > 0 && number <= 4294967295 ? `AS${number}` : ''
}

export async function lookupIp(value, { signal, fetcher = globalThis.fetch } = {}) {
  const { address, version } = parsePublicIp(value)
  let response
  try {
    response = await fetcher(`${LOOKUP_ENDPOINT}?ip=${encodeURIComponent(address)}`, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      redirect: 'error'
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new IpLookupError('network', '无法连接到查询服务，请检查网络后重试。')
  }
  if (response.status === 404) {
    throw new IpLookupError('not-found', NOT_FOUND_MESSAGE)
  }
  if (response.status === 429) {
    throw new IpLookupError('rate-limit', '查询服务请求过多，请稍后再试。')
  }
  if (!response.ok && response.status !== 400) {
    throw new IpLookupError('service', '查询服务暂不可用，请稍后再试。')
  }

  let data
  try {
    data = await response.json()
  } catch (error) {
    if (signal?.aborted) throw error
    throw new IpLookupError('service', '查询服务返回了无法读取的数据，请稍后再试。')
  }
  const reportedAddress = readField(data?.ip)
  const matchedAddress = version === 'IPv6' ? normalizeIpv6(reportedAddress) : reportedAddress
  if (matchedAddress !== address) {
    throw new IpLookupError('service', '查询服务未返回此地址的结果，请稍后再试。')
  }
  if (data.status === 'invalid_ip') throw new IpLookupError('invalid-address', INVALID_ADDRESS_MESSAGE)
  if (data.status === 'non_public') throw new IpLookupError('reserved-address', RESERVED_ADDRESS_MESSAGE)
  if (data.status === 'not_found') throw new IpLookupError('not-found', NOT_FOUND_MESSAGE)
  if (!response.ok || data.status !== 'ok') {
    throw new IpLookupError('service', '查询服务返回了无法读取的数据，请稍后再试。')
  }

  const details = {
    country: readField(data.country) || readField(data.country_code),
    region: readField(data.region),
    city: readField(data.city),
    organization: readField(data.organization),
    asn: formatAsn(data.asn),
    timezone: readField(data.timezone)
  }
  if (!Object.values(details).some(Boolean)) {
    throw new IpLookupError('not-found', NOT_FOUND_MESSAGE)
  }
  return { address, version, ...details }
}
