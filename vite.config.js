import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const legacyPaths = {
  home: '',
  'hash-service': 'hash',
  'uuid-generator': 'uuid',
  base64: 'base64',
  json: 'json',
  password: 'password',
  privacy: ''
}

export default defineConfig({
  base: './',
  build: { license: { fileName: 'licenses.md' } },
  // Keep curlconverter's parser import visible to the plugin in dev as well as production.
  optimizeDeps: { exclude: ['curlconverter'], include: ['web-tree-sitter'] },
  plugins: [
    vue(),
    {
      name: 'curlconverter-wasm-urls',
      enforce: 'pre',
      resolveId(source, importer) {
        if (source === './Parser.js' && importer?.split('?')[0].endsWith('/curlconverter/dist/src/shell/tokenizer.js')) {
          return fileURLToPath(new URL('./src/services/curlWebParser.js', import.meta.url))
        }
      }
    },
    {
      name: 'legacy-tool-links',
      apply: 'build',
      generateBundle() {
        for (const [path, tool] of Object.entries(legacyPaths)) {
          const target = tool ? `../#${tool}` : '../'
          this.emitFile({
            type: 'asset',
            fileName: `${path}/index.html`,
            source: `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="refresh" content="0; url=${target}">
<title>实用工具箱</title></head>
<body><a href="${target}">打开工具</a></body></html>`
          })
        }
      }
    }
  ],
  server: { port: 5173 }
})
