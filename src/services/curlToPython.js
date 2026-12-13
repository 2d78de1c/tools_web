// Import just the official requests generator, without the other language backends.
import { toPythonWarn } from 'curlconverter/dist/src/generators/python/python.js'

const warningMessages = new Map([
  ['repeated-header', '同名请求头重复，requests 只会发送最后一项。'],
  ['--max-time', 'requests 的超时按网络操作计算，无法严格限制请求总时长。'],
  ['http2', '原请求使用 HTTP/2，requests 仅支持 HTTP/1.1。'],
  ['http3', '原请求使用 HTTP/3，requests 仅支持 HTTP/1.1。'],
  ['--header', '请求头均为小写，原请求可能使用 HTTP/2 或 HTTP/3。requests 仅支持 HTTP/1.1。']
])

function conversionError(error) {
  // The upstream diagnostic may include the whole command, including credentials.
  const message = error.message.split('\n')[0]
  if (message.startsWith('Bash parsing error')) return '无法解析 Bash 命令，请检查引号是否闭合、换行符和参数。'
  if (message.startsWith('no URL')) return '请补充请求地址。'
  if (message.startsWith('command should begin')) return '请粘贴以 curl 开头的完整命令。'
  if (message.endsWith('requires parameter')) return '参数缺少值，请检查命令。'
  if (message.endsWith('is unknown')) return '无法识别参数，请检查拼写。'
  return '无法转换，请检查 cURL (bash) 命令。'
}

export function curlToPython(command) {
  let result
  try {
    result = toPythonWarn(command)
  } catch (error) {
    throw new Error(conversionError(error), { cause: error })
  }
  const [code, notices] = result
  const warnings = new Set()
  for (const [id, message] of notices) {
    if (id === 'bad-scheme') throw new Error('请使用 HTTP 或 HTTPS 请求地址。')
    if (id === 'expansion') throw new Error('请先将 Shell 变量或命令替换为实际值。')
    warnings.add(warningMessages.get(id) ?? message.split('\n')[0])
  }
  if (code.includes('verify=False')) warnings.add('生成的代码将跳过 HTTPS 证书校验。')
  if (code.includes('open(')) warnings.add('运行代码前，请检查文件路径和读写操作。')
  return { code: code.trimEnd(), warnings: [...warnings] }
}
