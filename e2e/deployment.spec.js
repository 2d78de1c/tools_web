import { once } from 'node:events'
import { readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

const host = '127.0.0.1'
const dist = fileURLToPath(new URL('../dist', import.meta.url))
const legacyRoutes = [
  ['home', '', '随机密码生成'],
  ['hash-service', '#hash', 'Hash 计算'],
  ['uuid-generator', '#uuid', 'UUID 生成'],
  ['base64', '#base64', 'Base64 编解码'],
  ['json', '#json', 'JSON 格式化'],
  ['password', '#password', '随机密码生成'],
  ['privacy', '', '随机密码生成']
]
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm'
}

function createStaticServer(mount) {
  return createServer(async (request, response) => {
    const { pathname } = new URL(request.url, `http://${host}`)
    if (!pathname.startsWith(mount)) {
      response.writeHead(404).end()
      return
    }

    const path = resolve(dist, pathname.slice(mount.length))
    if (path !== dist && !path.startsWith(`${dist}${sep}`)) {
      response.writeHead(404).end()
      return
    }

    try {
      const isDirectory = (await stat(path)).isDirectory()
      if (isDirectory && !pathname.endsWith('/')) {
        response.writeHead(308, { location: `${pathname}/` }).end()
        return
      }

      const file = isDirectory ? join(path, 'index.html') : path
      const body = await readFile(file)
      const contentType = contentTypes[extname(file)] ?? 'application/octet-stream'
      response.writeHead(200, { 'content-type': contentType }).end(body)
    } catch (error) {
      response.writeHead(error.code === 'ENOENT' || error.code === 'ENOTDIR' ? 404 : 500).end()
    }
  })
}

for (const mount of ['/', '/tools/']) {
  test.describe(`静态部署 ${mount}`, () => {
    let server
    let homeURL

    test.beforeAll(async () => {
      server = createStaticServer(mount)
      await once(server.listen(0, host), 'listening')
      homeURL = `http://${host}:${server.address().port}${mount}`
    })

    test.afterAll(async () => {
      if (server?.listening) await once(server.close(), 'close')
    })

    test('首页载入挂载目录中的 JS 和 CSS，未知地址返回 404', async ({ page, request }) => {
      const [script, stylesheet, document] = await Promise.all([
        page.waitForResponse((response) => response.request().resourceType() === 'script'),
        page.waitForResponse((response) => response.request().resourceType() === 'stylesheet'),
        page.goto(homeURL)
      ])

      expect(document.status()).toBe(200)
      for (const asset of [script, stylesheet]) {
        expect(asset.status()).toBe(200)
        expect(asset.url().startsWith(`${homeURL}assets/`), asset.url()).toBe(true)
      }
      await expect(page.getByRole('heading', { name: '随机密码生成', exact: true })).toBeVisible()
      await page.getByRole('link', { name: 'Base64 编解码', exact: true }).click()
      await expect(page).toHaveURL(`${homeURL}#base64`)
      await expect(page.getByRole('heading', { name: 'Base64 编解码', exact: true })).toBeVisible()

      const missing = await request.get(new URL('missing-page', homeURL).href)
      expect(missing.status()).toBe(404)
    })

    test('JSON 和 cURL 按需加载，cURL 从当前目录载入 WASM 后可断网转换', async ({ page, context }) => {
      const wasm = []
      page.on('response', response => {
        if (response.url().endsWith('.wasm')) wasm.push(response)
      })
      await page.goto(homeURL + '#json')
      await page.getByRole('button', { name: '载入示例' }).click()
      await expect(page.getByRole('status')).toHaveText('JSON 语法有效')
      expect(wasm).toHaveLength(0)

      await page.getByRole('link', { name: 'cURL 转 Python' }).click()
      const command = page.getByLabel('cURL 命令')
      await command.fill('curl -T sample.txt https://example.com/sample.txt')
      const code = page.getByRole('region', { name: 'Python 代码' }).locator('pre')
      await expect(code).toContainText("requests.put('https://example.com/sample.txt'")
      expect(wasm).toHaveLength(2)
      for (const response of wasm) {
        expect(response.status()).toBe(200)
        expect(response.url().startsWith(homeURL + 'assets/')).toBe(true)
      }

      await context.setOffline(true)
      await command.fill(`curl https://example.com/items --json '{"price":0.1234567890123456789}'`)
      await expect(code).toContainText("requests.post('https://example.com/items'")
      await expect(code).toContainText('0.1234567890123456789')
    })

    for (const [legacyPath, hash, heading] of legacyRoutes) {
      test(`旧入口 ${legacyPath} 经目录重定向打开对应工具`, async ({ page }) => {
        const legacyURL = new URL(legacyPath, homeURL).href
        const canonicalURL = `${legacyURL}/`
        const [redirect, legacyPage] = await Promise.all([
          page.waitForResponse(legacyURL),
          page.waitForResponse(canonicalURL),
          page.goto(legacyURL)
        ])

        expect(redirect.status()).toBe(308)
        expect(await redirect.headerValue('location')).toBe(new URL(canonicalURL).pathname)
        expect(legacyPage.status()).toBe(200)
        await expect(page).toHaveURL(`${homeURL}${hash}`)
        await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
      })
    }
  })
}
