import assert from 'node:assert/strict'
import test from 'node:test'
import { lookupIp, parsePublicIp } from '../src/features/ip/ipLookup.js'

test('接受公网 IPv4 和 IPv6，规范化 IPv6 写法', () => {
  assert.deepEqual(parsePublicIp(' 8.8.4.4 '), { address: '8.8.4.4', version: 'IPv4' })
  assert.deepEqual(parsePublicIp('2001:4860:4860:0:0:0:0:8888'), {
    address: '2001:4860:4860::8888',
    version: 'IPv6'
  })
  assert.deepEqual(parsePublicIp('2606:4700:4700::1111'), {
    address: '2606:4700:4700::1111',
    version: 'IPv6'
  })
})

test('空白、主机名和格式错误的 IPv4/IPv6 无法发起查询', async () => {
  let requests = 0
  const fetcher = () => { requests += 1 }
  const invalid = [
    '', 'example.com', '8.08.4.4', '1.2.3.256', '8.8.4.4:53', '8.8.4.4/32',
    '2001::abcd::1', '[2606:4700::1111]', 'fe80::1%en0'
  ]
  for (const address of invalid) {
    await assert.rejects(lookupIp(address, { fetcher }), { code: 'invalid-address' })
  }
  assert.equal(requests, 0)
})

test('IANA 的公网协议例外与相邻保留地址按各自前缀判定', () => {
  const reachable = [
    '192.0.0.9', '192.0.0.10', '2001:1::1', '2001:1::2', '2001:1::3',
    '2001:3:ffff::1', '2001:4:112::1', '2001:20::1', '2001:3f:ffff::1'
  ]
  for (const address of reachable) assert.equal(parsePublicIp(address).address, address)
  const reserved = [
    '192.0.0.8', '192.0.0.11', '2001:1::4', '2001:1:0:1::1', '2001:2::1',
    '2001:4:113::1', '2001:1f::1', '2001:40::1'
  ]
  for (const address of reserved) {
    assert.throws(() => parsePublicIp(address), { code: 'reserved-address' }, address)
  }
})

test('全球单播范围内的未分配空段不会发送给查询服务', async () => {
  const allocated = [
    '2001:200::1', '2001:fff::1', '2001:1200::1', '2001:4dff::1', '2001:5000::1', '2001:8000::1',
    '2003:3fff::1', '241f::1', '2610:1ff::1', '2620:1ff::1', '263f::1', '2c0f::1'
  ]
  for (const address of allocated) assert.equal(parsePublicIp(address).address, address)
  const unassigned = [
    '2000::1', '2001:1000::1', '2001:11ff::1', '2001:4e00::1', '2001:6000::1', '2001:c000::1', '2003:4000::1',
    '2004::1', '2420::1', '2610:200::1', '2620:200::1', '2640::1', '2c10::1'
  ]
  let requests = 0
  const fetcher = () => { requests += 1 }
  for (const address of unassigned) {
    await assert.rejects(lookupIp(address, { fetcher }), { code: 'reserved-address' }, address)
  }
  assert.equal(requests, 0)
})

test('私有、共享、保留、组播与文档地址无须请求查询服务', async () => {
  let requests = 0
  const fetcher = () => { requests += 1 }
  const reserved = [
    '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.0.1',
    '172.31.0.1', '192.0.2.1', '192.168.1.2', '198.19.0.1', '198.51.100.1',
    '203.0.113.1', '224.0.0.1', '255.255.255.255',
    '::', '::1', '::ffff:8.8.4.4', '64:ff9b::808:404', '2001:db8::1',
    '2002:808:404::1', '2d00::1', '3ffe::1', '3fff::1', 'fc00::1', 'fe80::1', 'ff02::1'
  ]
  for (const address of reserved) {
    await assert.rejects(lookupIp(address, { fetcher }), { code: 'reserved-address' })
  }
  assert.equal(requests, 0)
})

test('仅请求单个指定地址并保留查询来源提供的字段', async () => {
  const signal = new AbortController().signal
  const fetcher = async (url, options) => {
    assert.equal(url, 'https://ip.zhangzehao.com/ip2location?ip=8.8.4.4')
    assert.equal(options.signal, signal)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.referrerPolicy, 'no-referrer')
    return Response.json({
      ip: '8.8.4.4',
      status: 'ok',
      country: '美国',
      country_code: 'US',
      region: 'California',
      city: 'Mountain View',
      organization: 'Google LLC',
      asn: 15169,
      timezone: '-08:00'
    })
  }

  assert.deepEqual(await lookupIp(' 8.8.4.4 ', { signal, fetcher }), {
    address: '8.8.4.4',
    version: 'IPv4',
    country: '美国',
    region: 'California',
    city: 'Mountain View',
    organization: 'Google LLC',
    asn: 'AS15169',
    timezone: '-08:00'
  })
})

test('接受 IPv6 的等价写法并允许部分字段缺失', async () => {
  const fetcher = async (url) => {
    assert.equal(url, 'https://ip.zhangzehao.com/ip2location?ip=2001%3A4860%3A4860%3A%3A8888')
    return Response.json({
      ip: '2001:4860:4860:0000:0000:0000:0000:8888',
      status: 'ok', country_code: 'US', city: null
    })
  }
  const output = await lookupIp('2001:4860:4860::8888', { fetcher })
  assert.equal(output.version, 'IPv6')
  assert.equal(output.country, 'US')
  assert.equal(output.city, '')
  assert.equal(output.organization, '')
  assert.equal(output.asn, '')
  assert.equal(output.timezone, '')
})

test('没有可展示字段时报告无记录，仍保留仅含 ASN 的记录', async () => {
  const address = '8.8.4.4'
  const noRecord = [
    () => new Response('', { status: 404 }),
    () => Response.json({ ip: address, status: 'not_found' }),
    () => Response.json({ ip: address, status: 'ok', country: '   ', region: '-', asn: 0 })
  ]
  for (const fetcher of noRecord) {
    await assert.rejects(lookupIp(address, { fetcher }), { code: 'not-found' })
  }
  const fetcher = () => Response.json({ ip: address, status: 'ok', asn: 'AS15169' })
  const output = await lookupIp(address, { fetcher })
  assert.equal(output.asn, 'AS15169')
  assert.equal(output.country, '')
})

test('解析服务对地址的错误判定，并拒绝状态矛盾的成功结果', async () => {
  const ip = '8.8.4.4'
  const response = (status, httpStatus) => () => Response.json({ ip, status }, { status: httpStatus })
  await assert.rejects(lookupIp(ip, { fetcher: response('invalid_ip', 400) }), { code: 'invalid-address' })
  await assert.rejects(lookupIp(ip, { fetcher: response('non_public', 200) }), { code: 'reserved-address' })
  await assert.rejects(lookupIp(ip, { fetcher: response('ok', 400) }), { code: 'service' })
})

test('区分限额、网络错误及无效响应', async () => {
  const limited = () => new Response('', { status: 429 })
  const unavailable = () => new Response('', { status: 503 })
  const badJson = () => new Response('Not JSON')
  const unexpected = () => Response.json({ ip: '1.1.1.1', status: 'ok', country_code: 'US' })
  const malformed = () => Response.json({ ip: '8.8.4.4', status: 'unknown', country_code: 'US' })
  const offline = () => { throw new TypeError('Network failed') }

  await assert.rejects(lookupIp('8.8.4.4', { fetcher: limited }), { code: 'rate-limit' })
  await assert.rejects(lookupIp('8.8.4.4', { fetcher: unavailable }), { code: 'service' })
  await assert.rejects(lookupIp('8.8.4.4', { fetcher: badJson }), { code: 'service' })
  await assert.rejects(lookupIp('8.8.4.4', { fetcher: unexpected }), { code: 'service' })
  await assert.rejects(lookupIp('8.8.4.4', { fetcher: malformed }), { code: 'service' })
  await assert.rejects(lookupIp('8.8.4.4', { fetcher: offline }), { code: 'network' })
})

test('已取消的查询保留 AbortError，供组件忽略旧请求', async () => {
  const controller = new AbortController()
  controller.abort()
  const fetcher = async (_url, { signal }) => signal.throwIfAborted()
  await assert.rejects(lookupIp('8.8.4.4', {
    signal: controller.signal,
    fetcher
  }), { name: 'AbortError' })
})
