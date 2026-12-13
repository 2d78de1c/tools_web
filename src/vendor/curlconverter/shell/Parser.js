import Parser from '../../web-tree-sitter/tree-sitter.js'

// Node tests read the same binaries that Vite bundles for the browser.
async function readBytes(url) {
  if (url.protocol === 'file:') return process.getBuiltinModule('fs/promises').readFile(url)
  const response = await fetch(url)
  if (!response.ok) throw new Error('无法加载 cURL 转换组件')
  return new Uint8Array(await response.arrayBuffer())
}

async function loadWasm(url) {
  const bytes = await readBytes(url)
  if (!WebAssembly.validate(bytes)) throw new Error('cURL 转换组件无效')
  return bytes
}

const [runtime, grammar] = await Promise.all([
  loadWasm(new URL('../../web-tree-sitter/tree-sitter.wasm', import.meta.url)),
  loadWasm(new URL('./tree-sitter-bash.wasm', import.meta.url))
])
await Parser.init({ wasmBinary: runtime })
const parser = new Parser()
parser.setLanguage(await Parser.Language.load(grammar))

export default parser
