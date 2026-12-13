// curlconverter's webParser uses root-relative URLs. Let Vite resolve both
// WebAssembly files alongside the site, including when deployed in a subdirectory.
import Parser from 'web-tree-sitter'
import runtimeUrl from 'web-tree-sitter/tree-sitter.wasm?url'
import bashUrl from 'curlconverter/dist/tree-sitter-bash.wasm?url'

async function loadWasm(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('无法加载 cURL 转换组件')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (!WebAssembly.validate(bytes)) throw new Error('cURL 转换组件无效')
  return bytes
}

const [runtime, grammar] = await Promise.all([loadWasm(runtimeUrl), loadWasm(bashUrl)])
await Parser.init({ wasmBinary: runtime })
const parser = new Parser()
parser.setLanguage(await Parser.Language.load(grammar))

export default {
  parse(command) {
    const tree = parser.parse(command)
    // toPythonWarn is synchronous. Release the WASM tree after each conversion.
    queueMicrotask(() => tree.delete())
    return tree
  }
}
