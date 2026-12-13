import assert from 'node:assert/strict'
import test from 'node:test'
import { curlToPython } from '../src/features/curl/curlToPython.js'

// 逐字校验迁移前的完整输出，包括缩进、转义和注释。
function testConversion(name, command, expected) {
  test(`cURL 转 Python · ${name}`, () => {
    assert.equal(curlToPython(command).code, expected)
  })
}

testConversion(
  'GET 查询参数',
  "curl 'https://example.com/items?page=1&tag=red&tag=green'",
  `import requests

params = {
    'page': '1',
    'tag': [
        'red',
        'green',
    ],
}

response = requests.get('https://example.com/items', params=params)`
)

testConversion(
  '紧凑的短参数和 HEAD',
  'curl -sSI https://example.com',
  `import requests

response = requests.head('https://example.com')`
)

testConversion(
  'URL 编码的中文表单',
  "curl example.com --data-urlencode 'q=上海' -d 'page=1'",
  `import requests

data = {
    'q': '上海',
    'page': '1',
}

response = requests.post('http://example.com', data=data)`
)

testConversion(
  '基本认证和超时',
  "curl -u 'demo:a:b' --connect-timeout 5 -m 30 example.com",
  `import requests

response = requests.get('http://example.com', auth=('demo', 'a:b'), timeout=(5, 30))`
)

testConversion(
  '自定义方法和 JSON',
  `curl -XPATCH --json '{"enabled":false}' https://example.com`,
  `import requests

headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
}

json_data = {
    'enabled': False,
}

response = requests.patch('https://example.com', headers=headers, json=json_data)

# Note: json_data will not be serialized by requests
# exactly as it was in the original request.
#data = '{"enabled":false}'
#response = requests.patch('https://example.com', headers=headers, data=data)`
)

testConversion(
  '高精度小数',
  `curl example.com --json '{"x":0.1234567890123456789}'`,
  `import requests

headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
}

data = '{"x":0.1234567890123456789}'

response = requests.post('http://example.com', headers=headers, data=data)`
)

testConversion(
  '带引号和分隔符的上传路径',
  `curl example.com -F 'file=@"dir/a,b; c.txt";type=text/plain'`,
  `import requests

files = {
    'file': ('dir/a,b; c.txt', open('dir/a,b; c.txt', 'rb'), 'text/plain'),
}

response = requests.post('http://example.com', files=files)`
)

testConversion(
  '二进制请求体',
  'curl example.com --data-binary @payload.bin',
  `import requests

headers = {
    'Content-Type': 'application/x-www-form-urlencoded',
}

with open('payload.bin', 'rb') as f:
    data = f.read()

response = requests.post('http://example.com', headers=headers, data=data)`
)

testConversion(
  '上传文件的 PUT 请求',
  'curl -T sample.txt https://example.com/sample.txt',
  `import requests

with open('sample.txt', 'rb') as f:
    data = f.read()

response = requests.put('https://example.com/sample.txt', data=data)`
)

testConversion(
  '多行请求的 Cookie 和请求头',
  [
    "curl 'https://api.example.com/items' \\",
    "  -H 'Accept: application/json' \\",
    "  -b 'theme=dark; lang=en' --compressed"
  ].join('\r\n'),
  `import requests

cookies = {
    'theme': 'dark',
    'lang': 'en',
}

headers = {
    'Accept': 'application/json',
    # 'Cookie': 'theme=dark; lang=en',
}

response = requests.get('https://api.example.com/items', cookies=cookies, headers=headers)`
)

testConversion(
  '单引号和换行符的请求体',
  String.raw`curl https://example.com --data-raw $'it\'s\nready'`,
  String.raw`import requests

headers = {
    'Content-Type': 'application/x-www-form-urlencoded',
}

data = "it's\nready"

response = requests.post('https://example.com', headers=headers, data=data)`
)

test('保留转换提示，重复的请求头和协议差异显示中文说明', () => {
  const { code, warnings } = curlToPython("curl --http2 example.com -H 'X-Tag: a' -H 'X-Tag: b'")
  assert.match(code, /requests\.get\(/)
  assert.ok(warnings.some(text => text.includes('同名请求头')))
  assert.ok(warnings.some(text => text.includes('HTTP/2')))
  assert.ok(curlToPython('curl -T sample.txt https://example.com').warnings.some(text => text.includes('文件路径')))
})

test('JSON 请求体保留大整数和小数原文，浮点数溢出时改用原始请求体', () => {
  const nested = curlToPython(`curl example.com --json '{"id":9007199254740993,"amounts":[30.50,1.23e-07]}'`)
  assert.match(nested.code, /'id': 9007199254740993,/)
  assert.match(nested.code, /'amounts': \[\s+30\.50,\s+1\.23e-07,/)
  assert.match(nested.code, /headers=headers, json=json_data\)/)

  const overflow = curlToPython(`curl example.com --json '{"value":1e400}'`)
  assert.ok(overflow.code.includes(`data = '{"value":1e400}'`))
  assert.doesNotMatch(overflow.code, /json_data|Infinity/)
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
