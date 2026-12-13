import assert from 'node:assert/strict'
import test from 'node:test'
import { toPython } from 'curlconverter'
import { curlToPython } from '../src/services/curlToPython.js'

const samples = [
  ['GET 查询参数', "curl 'https://example.com/items?page=1&tag=red&tag=green'", 'params=params'],
  ['紧凑的短参数和 HEAD', 'curl -sSI https://example.com', 'requests.head('],
  ['URL 编码的中文表单', "curl example.com --data-urlencode 'q=上海' -d 'page=1'", "'q': '上海'"],
  ['基本认证和超时', "curl -u 'demo:a:b' --connect-timeout 5 -m 30 example.com", "auth=('demo', 'a:b')"],
  ['自定义方法和 JSON', "curl -XPATCH --json '{\"enabled\":false}' https://example.com", "'enabled': False"],
  ['高精度小数', "curl example.com --json '{\"x\":0.1234567890123456789}'", '0.1234567890123456789'],
  ['带引号和分隔符的上传路径', "curl example.com -F 'file=@\"dir/a,b; c.txt\";type=text/plain'", "open('dir/a,b; c.txt', 'rb')"],
  ['二进制请求体', 'curl example.com --data-binary @payload.bin', "open('payload.bin', 'rb')"],
  ['上传文件的 PUT 请求', 'curl -T sample.txt https://example.com/sample.txt', 'requests.put('],
  ['多行请求的 Cookie 和请求头', [
    "curl 'https://api.example.com/items' \\",
    "  -H 'Accept: application/json' \\",
    "  -b 'theme=dark; lang=en' --compressed"
  ].join('\r\n'), 'cookies=cookies']
]

for (const [name, command, expected] of samples) {
  test(name + '生成与 curlconverter 官方接口相同的 Python 代码', () => {
    const { code } = curlToPython(command)
    assert.equal(code + '\n', toPython(command))
    assert.ok(code.includes(expected), code)
  })
}

test('保留转换提示，重复的请求头和协议差异显示中文说明', () => {
  const { code, warnings } = curlToPython("curl --http2 example.com -H 'X-Tag: a' -H 'X-Tag: b'")
  assert.match(code, /requests\.get\(/)
  assert.ok(warnings.some(text => text.includes('同名请求头')))
  assert.ok(warnings.some(text => text.includes('HTTP/2')))
  assert.ok(curlToPython('curl -T sample.txt https://example.com').warnings.some(text => text.includes('文件路径')))
})

test('命令不完整时提示修正，错误消息不回显输入内容', () => {
  for (const [command, error] of [
    ['wget example.com', /以 curl 开头/],
    ['curl', /请求地址/],
    ['curl ftp://example.com', /HTTPS/],
    ['curl example.com -H', /缺少值/],
    ['curl example.com --unknown', /识别参数/],
    ["curl 'https://example.com/private_field", /引号/]
  ]) {
    assert.throws(() => curlToPython(command), cause => {
      assert.match(cause.message, error)
      assert.doesNotMatch(cause.message, /private_field/)
      return true
    })
  }
})

test('拒绝 Shell 展开，但单引号中的字面量保持原样', () => {
  assert.throws(() => curlToPython('curl "$URL"'), /Shell/)
  assert.throws(() => curlToPython('curl example.com -H "X-Name: $(echo demo)"'), /Shell/)
  const { code } = curlToPython("curl example.com --data-raw 'price=$5'")
  assert.match(code, /\$5/)
})
