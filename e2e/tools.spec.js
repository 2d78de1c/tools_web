import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const toolOutput = (page) => page.getByRole('region', { name: '处理结果', exact: true }).locator('pre')
const passwordOutput = (page) => page.getByRole('region', { name: '密码结果', exact: true }).locator('code')

async function expectClipboard(page, text) {
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(text)
}

async function openTool(page, name, hash) {
  await page.goto('/')
  await page.getByRole('link', { name, exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`#${hash}$`))
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
}

async function expectPageFitsViewport(page) {
  const widths = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth
  }))
  expect(widths.document).toBe(widths.viewport)
}

test('手机工具目录支持键盘关闭和切换，返回密码页后保留本次结果和复制按钮', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#password')
  await page.getByRole('button', { name: '生成密码', exact: true }).click()
  const password = await passwordOutput(page).textContent()
  const menu = page.getByRole('button', { name: '工具目录' })
  await menu.click()
  await expect(page.getByRole('navigation', { name: '工具导航' }).getByRole('link')).toHaveCount(7)
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await expect(menu).toHaveAttribute('aria-expanded', 'false')

  await menu.click()
  await page.getByRole('link', { name: 'IP 归属查询' }).click()
  await expect(page.getByRole('main')).toBeFocused()
  await expect(page.getByRole('heading', { name: 'IP 归属查询' })).toBeVisible()
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await expectPageFitsViewport(page)
  await page.goBack()
  await expect(passwordOutput(page)).toHaveText(password)
  await expect(page.getByRole('button', { name: '复制第 1 条密码' })).toBeVisible()
})

test('首页使用默认配置生成一条 16 位密码', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '随机密码生成', exact: true })).toBeVisible()
  await expect(page.getByLabel('密码长度', { exact: true })).toHaveValue('16')
  await expect(page.getByLabel('密码数量', { exact: true })).toHaveValue('1')
  for (const name of ['a-z', 'A-Z', '0-9', '自定义符号']) {
    await expect(page.getByRole('checkbox', { name, exact: true })).toBeChecked()
  }
  await expect(passwordOutput(page)).toHaveCount(0)

  await page.getByRole('button', { name: '生成密码', exact: true }).click()
  const password = passwordOutput(page)
  await expect(password).toHaveCount(1)
  await expect(password).toHaveText(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^a-zA-Z0-9]).{16}$/)
})

test('密码生成遵循字符组，可复制结果和清除本次历史', async ({ page, context }) => {
  await page.goto('/')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('checkbox', { name: '0-9', exact: true }).uncheck()
  await page.getByRole('checkbox', { name: '自定义符号', exact: true }).uncheck()
  await page.getByLabel('密码数量', { exact: true }).selectOption('2')
  await page.getByRole('button', { name: '生成密码', exact: true }).click()

  const passwords = passwordOutput(page)
  await expect(passwords).toHaveCount(2)
  for (const password of await passwords.all()) {
    await expect(password).toHaveText(/^(?=.*[a-z])(?=.*[A-Z])[a-zA-Z]{16}$/)
  }
  const firstPassword = await passwords.first().textContent()
  await page.getByRole('button', { name: '复制第 1 条密码', exact: true }).click()
  await expectClipboard(page, firstPassword)

  await page.getByRole('button', { name: '查看历史记录', exact: true }).click()
  const history = page.getByRole('region', { name: '密码历史记录', exact: true })
  await expect(history.getByText(firstPassword, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '清除历史', exact: true }).click()
  await expect(history.getByText('暂无历史记录')).toBeVisible()

  await page.getByRole('checkbox', { name: '记录历史记录', exact: true }).uncheck()
  await page.getByRole('button', { name: '生成密码', exact: true }).click()
  await expect(passwords).toHaveCount(2)
  await expect(history.getByText('暂无历史记录')).toBeVisible()
})

test('密码规则冲突时移除旧的本次结果，保留明确标示的历史记录', async ({ page }) => {
  await page.goto('/#password')
  const generate = page.getByRole('button', { name: '生成密码', exact: true })
  await generate.click()
  const previous = await passwordOutput(page).textContent()
  await page.getByRole('checkbox', { name: '排除字符', exact: true }).check()
  await page.getByRole('textbox', { name: '要排除的字符' }).fill('0123456789')
  await generate.click()

  await expect(page.getByRole('alert')).toBeVisible()
  await expect(passwordOutput(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: '复制第 1 条密码', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '查看历史记录' }).click()
  await expect(page.getByRole('region', { name: '密码历史记录' }).locator('code')).toHaveText(previous)
})

test('连续复制两条密码时，较晚返回的旧请求不会改动当前选择', async ({ page }) => {
  await page.goto('/#password')
  await page.getByLabel('密码数量', { exact: true }).selectOption('2')
  await page.getByRole('button', { name: '生成密码', exact: true }).click()
  const second = await passwordOutput(page).nth(1).textContent()
  await page.evaluate(() => {
    let attempts = 0
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText() {
        if (++attempts === 1) {
          return new Promise((_, reject) => { window.declineFirstCopy = reject })
        }
        return Promise.reject(new Error('permission denied'))
      }
    } })
  })
  await page.getByRole('button', { name: '复制第 1 条密码', exact: true }).click()
  await page.getByRole('button', { name: '复制第 2 条密码', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.getSelection().toString())).toBe(second)
  await page.evaluate(() => window.declineFirstCopy(new Error('permission denied')))
  expect(await page.evaluate(() => window.getSelection().toString())).toBe(second)
})

test('IP 只在主动提交有效公网地址时查询，并可在限流后重试', async ({ page, baseURL }) => {
  const address = '8.8.4.4'
  const lookupURL = `https://ip.zhangzehao.com/ip2location?ip=${address}`
  const requests = []
  const { promise: releaseResponse, resolve: respond } = Promise.withResolvers()
  const siteOrigin = new URL(baseURL).origin
  const headers = { 'access-control-allow-origin': '*' }
  await page.route((url) => url.origin !== siteOrigin, async (route) => {
    const url = route.request().url()
    requests.push(url)
    if (url !== lookupURL) {
      await route.abort()
      return
    }
    if (requests.length === 1) {
      await releaseResponse
      await route.fulfill({ status: 429, headers })
      return
    }
    await route.fulfill({
      headers,
      json: {
        ip: address,
        status: 'ok',
        country: '美国',
        region: 'California',
        city: 'Mountain View',
        organization: 'Google LLC',
        asn: 15169,
        timezone: '-08:00'
      }
    })
  })

  await openTool(page, 'IP 归属查询', 'ip')
  expect(requests).toEqual([])
  const input = page.getByLabel('IP 地址', { exact: true })
  const submit = page.getByRole('button', { name: '查询', exact: true })
  await input.fill('203.0.113.42')
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('私有或保留范围')
  expect(requests).toEqual([])

  await input.fill(address)
  try {
    await submit.click()
    await expect(page.getByText('正在查询…', { exact: true })).toBeVisible()
  } finally {
    respond()
  }
  await expect(page.getByRole('alert')).toHaveText('查询服务请求过多，请稍后再试。')

  await submit.click()
  await expect(page.getByText('Mountain View', { exact: true })).toBeVisible()
  await expect(page.getByText('Google LLC', { exact: true })).toBeVisible()
  await expect(page.getByText('AS15169', { exact: true })).toBeVisible()
  await expect(page.getByText('网络运营商', { exact: true })).toHaveCount(0)
  expect(requests).toEqual([lookupURL, lookupURL])

  await page.getByRole('button', { name: '清空', exact: true }).click()
  await expect(input).toHaveValue('')
  await expect(page.getByText('Mountain View', { exact: true })).toHaveCount(0)
})

test('编辑 IP 地址会取消旧查询并清空旧结果，新的地址需要手动提交', async ({ page }) => {
  await page.goto('/#ip')
  await page.evaluate(() => {
    window.ipRequests = []
    const fetch = window.fetch.bind(window)
    window.fetch = (url, options) => {
      const requestURL = new URL(url, location.href)
      if (requestURL.origin !== 'https://ip.zhangzehao.com' || requestURL.pathname !== '/ip2location') {
        return fetch(url, options)
      }
      const { promise, resolve } = Promise.withResolvers()
      window.ipRequests.push({ signal: options.signal, complete: () => resolve(Response.json({
        ip: requestURL.searchParams.get('ip'), status: 'ok', city: '测试城市'
      })) })
      return promise
    }
  })
  const address = page.getByLabel('IP 地址', { exact: true })
  const submit = page.getByRole('button', { name: '查询', exact: true })
  await address.fill('8.8.8.8')
  await submit.click()
  await expect(page.getByText('正在查询…', { exact: true })).toBeVisible()
  await address.fill('8.8.4.4')
  expect(await page.evaluate(() => window.ipRequests[0].signal.aborted)).toBe(true)
  await page.evaluate(() => window.ipRequests[0].complete())
  await expect(page.getByText('正在查询…', { exact: true })).toHaveCount(0)
  await expect(page.getByText('测试城市')).toHaveCount(0)
  expect(await page.evaluate(() => window.ipRequests.length)).toBe(1)
  await submit.click()
  await page.evaluate(() => window.ipRequests[1].complete())
  await expect(page.getByText('测试城市')).toBeVisible()
  await address.fill('1.1.1.1')
  await expect(page.getByText('测试城市')).toHaveCount(0)
  expect(await page.evaluate(() => window.ipRequests.length)).toBe(2)
})

test('窄屏保留全部 100 个 UUID，并能复制包含换行的完整结果', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#uuid')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await expect(page.getByRole('heading', { name: 'UUID 生成', exact: true })).toBeVisible()
  await page.getByLabel('数量', { exact: true }).fill('100')
  await page.getByRole('button', { name: '生成 UUID', exact: true }).click()

  const output = toolOutput(page)
  await expect(output).toBeVisible()
  const result = await output.textContent()
  const values = result.split('\n')
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  expect(values).toHaveLength(100)
  expect(new Set(values).size).toBe(100)
  expect(values.every((value) => uuid.test(value))).toBe(true)
  await expectPageFitsViewport(page)

  await page.getByRole('button', { name: '复制结果', exact: true }).click()
  await expectClipboard(page, result)
})

test('剪贴板接口不可用时可手动复制完整结果', async ({ page, context }) => {
  await page.goto('/#uuid')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByLabel('数量', { exact: true }).fill('20')
  await page.getByRole('button', { name: '生成 UUID', exact: true }).click()
  const output = toolOutput(page)
  await expect(output).toBeVisible()
  const result = await output.textContent()

  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: undefined
  }))
  await page.getByRole('button', { name: '复制结果', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('已选中结果，请使用系统复制。')
  await expect.poll(() => page.evaluate(() => window.getSelection().toString())).toBe(result)

  await page.keyboard.press('ControlOrMeta+C')
  await page.evaluate(() => delete navigator.clipboard)
  await expectClipboard(page, result)
})

test('五种 Hash 均按多行原文计算，切换算法时清除旧结果', async ({ page }) => {
  await openTool(page, 'Hash 计算', 'hash')
  const text = '  第一行\n第二行\n末行  '
  await page.getByLabel('输入文本', { exact: true }).fill(text)
  const mode = page.getByLabel('算法', { exact: true })
  await expect(mode).toHaveValue('sha256')
  for (const algorithm of ['sha256', 'sha384', 'sha512', 'sha1', 'md5']) {
    await mode.selectOption(algorithm)
    await expect(toolOutput(page)).toHaveCount(0)
    await page.getByRole('button', { name: '计算 Hash', exact: true }).click()
    await expect(toolOutput(page)).toHaveText(createHash(algorithm).update(text).digest('hex'))
  }
})

test('窄屏 Base64 完整编码和解码长多行文本', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#base64')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await expect(page.getByRole('heading', { name: 'Base64 编解码', exact: true })).toBeVisible()
  const original = ` 第一行\n${'长文本'.repeat(256)}\n末行 `
  const encoded = Buffer.from(original).toString('base64')
  const plain = page.getByLabel('原文', { exact: true })
  const base64 = page.getByLabel('Base64 文本', { exact: true })
  const copy = page.getByRole('button', { name: '复制结果', exact: true })
  await expect(page.getByRole('checkbox', { name: '多行' })).not.toBeChecked()

  await plain.fill(original)
  await page.getByRole('button', { name: 'Base64编码' }).click()
  await expect(base64).toHaveValue(encoded)
  await expectPageFitsViewport(page)
  await copy.click()
  await expectClipboard(page, encoded)

  await plain.clear()
  await page.getByRole('button', { name: 'Base64解码' }).click()
  await expect(plain).toHaveValue(original)
  await copy.click()
  await expectClipboard(page, original)
  await expectPageFitsViewport(page)
})

test('Base64 逐行处理、定位错误，清空后可重新输入', async ({ page }) => {
  await openTool(page, 'Base64 编解码', 'base64')
  const plain = page.getByPlaceholder('Base64编码内容粘贴在这里')
  const base64 = page.getByPlaceholder('Base64解码内容粘贴在这里')
  const decode = page.getByRole('button', { name: 'Base64解码' })
  await page.getByRole('checkbox', { name: '多行' }).check()
  await plain.fill('A\n\nB\n')
  await page.getByRole('button', { name: 'Base64编码' }).click()
  await expect(base64).toHaveValue('QQ==\n\nQg==\n')

  await base64.fill('QQ==\n\n@')
  await decode.click()
  await expect(page.getByRole('alert')).toContainText('第 3 行')
  await expect(plain).toHaveValue('A\n\nB\n')
  await expect(page.getByRole('button', { name: '复制结果' })).toHaveCount(0)
  await base64.fill('5L2g5aW9\n\nQQ==')
  await decode.click()
  await expect(plain).toHaveValue('你好\n\nA')
  await expect(page.getByRole('alert')).toHaveCount(0)

  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.getByRole('button', { name: '复制结果' }).click()
  await expect(plain).toBeFocused()
  expect(await plain.evaluate(field => field.value.slice(field.selectionStart, field.selectionEnd))).toBe('你好\n\nA')
  await page.getByRole('button', { name: '清空结果' }).click()
  await expect(plain).toHaveValue('')
  await expect(base64).toHaveValue('')
  await expect(plain).toBeFocused()
  await expect(page.getByRole('status')).toBeEmpty()
})

test('粘贴 cURL 即可复制和下载 Python，命令不联网、不写入浏览器存储', async ({ page, context, baseURL }) => {
  const external = []
  await page.route(url => url.origin !== new URL(baseURL).origin, route => {
    external.push(route.request().url())
    return route.abort()
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openTool(page, 'cURL 转 Python', 'curl')
  const input = page.getByRole('textbox', { name: 'cURL 命令' })
  const output = page.getByRole('region', { name: 'Python 代码' }).locator('pre')
  const copy = page.getByRole('button', { name: '复制代码' })
  const save = page.getByRole('button', { name: '保存 .py' })
  await expect(input).toBeFocused()
  await expect(copy).toBeDisabled()
  const curl = `curl 'https://api.example.com/items?q=1' \\
    -H 'Content-Type: application/json' \\
    -b 'theme=demo' \\
    --data-raw '{"message":"<img src=x>","done":true}'`
  await page.evaluate(text => navigator.clipboard.writeText(text), curl)
  await input.press('ControlOrMeta+v')
  await expect(output).toContainText('requests.post(')
  await expect(output).toContainText('cookies=cookies')
  await expect(output).toContainText("'done': True")
  await expect(output).toContainText('<img src=x>')
  await expect(output.locator('img')).toHaveCount(0)
  const code = await output.textContent()
  await copy.click()
  await expectClipboard(page, code)
  const pending = page.waitForEvent('download')
  await save.click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('request.py')
  expect(await readFile(await file.path(), 'utf8')).toBe(code + '\n')
  expect(external).toEqual([])
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)

  await input.fill("curl 'https://example.com")
  await expect(page.getByRole('alert')).toContainText('引号是否闭合')
  await expect(output).toHaveCount(0)
  await expect(copy).toBeDisabled()
  await expect(save).toBeDisabled()
  await page.getByRole('button', { name: '清空' }).click()
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('cURL 转换组件缺失时提示重试，其他工具仍可使用', async ({ page }) => {
  await page.route('**/*.wasm', route => route.fulfill({ status: 404 }))
  await page.goto('/#curl')
  await expect(page.getByRole('alert')).toContainText('转换组件加载失败')
  await expect(page.getByRole('button', { name: '复制代码' })).toBeDisabled()
  await page.getByRole('link', { name: 'UUID 生成' }).click()
  await page.getByRole('button', { name: '生成 UUID' }).click()
  await expect(toolOutput(page)).toHaveText(/^[a-f0-9-]{36}$/)
})

test('手机目录可进入 cURL，切换示例、手动复制及长命令换行', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/')
  await page.getByRole('button', { name: '工具目录' }).click()
  await page.getByRole('link', { name: 'cURL 转 Python' }).click()
  await expect(page).toHaveURL(/#curl$/)
  const output = page.getByRole('region', { name: 'Python 代码' }).locator('pre')
  for (const [name, snippet] of [['GET', 'params=params'], ['POST', 'requests.post('], ['JSON', 'json=json_data'], ['表单', 'data=data'], ['文件', 'files=files']]) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(output).toContainText(snippet)
    await expectPageFitsViewport(page)
  }
  await page.getByRole('textbox', { name: 'cURL 命令' }).fill(`curl 'https://api.example.com/${'a'.repeat(512)}'`)
  await expect(output).toContainText('requests.get(')
  await expectPageFitsViewport(page)
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.getByRole('button', { name: '复制代码' }).click()
  await expect(page.getByRole('status')).toHaveText('已选中代码，请使用系统复制。')
  expect(await page.evaluate(() => window.getSelection().toString())).toBe(await output.textContent())
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'cURL 命令' })).toHaveValue('')
})

test('粘贴 JSON 后原地格式化，可复制、撤销和继续编辑', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/#json')
  const editor = page.getByLabel('JSON 文本', { exact: true })
  const copy = page.getByRole('button', { name: '复制', exact: true })
  const raw = '{"items":[1,2],"ok":true}'
  const formatted = JSON.stringify(JSON.parse(raw), null, 2)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await expect(editor).toBeFocused()
  await expect(copy).toBeDisabled()
  await page.evaluate(text => navigator.clipboard.writeText(text), raw)
  await page.keyboard.press('ControlOrMeta+v')

  await expect(editor.locator('.cm-line')).toHaveText(formatted.split('\n'))
  await expect(editor).toBeFocused()
  await expect(editor).toBeEditable()
  await expect(page.getByRole('main')).not.toContainText(/原文|结果/)
  await expect(page.locator('.cm-editor')).toHaveCount(1)
  const box = await page.locator('#json-editor').boundingBox()
  expect(box.width).toBeGreaterThan(1000)
  expect(box.y + box.height).toBeLessThanOrEqual(720)
  expect(await page.evaluate(() => window.scrollY)).toEqual(0)

  await page.getByRole('button', { name: '折叠全部' }).click()
  await expect(editor.locator('.cm-foldPlaceholder')).toBeVisible()
  await copy.click()
  await expectClipboard(page, formatted)
  await page.getByRole('checkbox', { name: '自动换行' }).uncheck()
  await expect(editor).not.toHaveClass(/cm-lineWrapping/)
  await expect(editor.locator('.cm-foldPlaceholder')).toBeVisible()
  await page.getByRole('button', { name: '展开全部' }).click()
  await expect(editor.locator('.cm-line')).toHaveText(formatted.split('\n'))

  await editor.press('ControlOrMeta+z')
  await expect(editor).toHaveText(raw)
  await copy.click()
  await expectClipboard(page, raw)
  await expect(page.getByRole('status')).toHaveText('已复制')

  const next = '{"id":2}'
  await page.evaluate(text => navigator.clipboard.writeText(text), next)
  await editor.press('ControlOrMeta+a')
  await page.keyboard.press('ControlOrMeta+v')
  await expect(editor.locator('.cm-line')).toHaveText(['{', '  "id": 2', '}'])
  await editor.press('ControlOrMeta+z')
  await expect(editor).toHaveText(next)
})

test('JSON 字符串中粘贴后，继续输入仍在粘贴位置', async ({ page, context }) => {
  await page.clock.install()
  await page.goto('/#json')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.evaluate(() => navigator.clipboard.writeText('上海'))
  const editor = page.getByLabel('JSON 文本', { exact: true })
  await editor.focus()
  await page.keyboard.insertText('{"city":""}')
  await editor.press('ArrowLeft')
  await editor.press('ArrowLeft')
  await editor.press('ControlOrMeta+v')
  await expect(editor.locator('.cm-line')).toHaveText(['{', '  "city": "上海"', '}'])
  await page.keyboard.insertText('市')
  await expect(editor.locator('.cm-line')).toHaveText(['{', '  "city": "上海市"', '}'])
})

test('JSON 自动格式化等待输入法确认，不会残留拼音', async ({ page, context }) => {
  await page.clock.install()
  await page.goto('/#json')
  const cdp = await context.newCDPSession(page)
  const editor = page.getByLabel('JSON 文本', { exact: true })
  await editor.focus()
  await page.keyboard.insertText('{"name":""}')
  await editor.press('ArrowLeft')
  await editor.press('ArrowLeft')
  await cdp.send('Input.imeSetComposition', { text: 'hanzi', selectionStart: 5, selectionEnd: 5 })
  await page.clock.fastForward(500)
  await expect(editor).toHaveText('{"name":"hanzi"}')
  await cdp.send('Input.insertText', { text: '汉字' })
  await page.clock.fastForward(500)
  await expect(editor.locator('.cm-line')).toHaveText(['{', '  "name": "汉字"', '}'])
})

test('JSON 停止输入后自动格式化，手动操作和清空会取消待处理的更新', async ({ page }) => {
  await page.clock.install()
  await page.goto('/#json')
  const editor = page.getByLabel('JSON 文本', { exact: true })
  const auto = page.getByRole('checkbox', { name: '自动格式化' })
  const raw = '{"ready":true}'
  await editor.focus()
  await page.keyboard.insertText(raw)
  await page.getByRole('button', { name: '压缩' }).click()
  await page.clock.fastForward(500)
  await expect(editor).toHaveText(raw)

  await editor.press('ControlOrMeta+a')
  await page.keyboard.insertText('[1,2]')
  await page.clock.fastForward(500)
  await expect(editor.locator('.cm-line')).toHaveText(['[', '  1,', '  2', ']'])
  await editor.press('ControlOrMeta+a')
  await page.keyboard.insertText(raw)
  await page.getByRole('button', { name: '清空' }).click()
  await page.clock.fastForward(500)
  await expect(page.getByRole('button', { name: '复制', exact: true })).toBeDisabled()
  await expect(editor.locator('.cm-placeholder')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)

  await auto.uncheck()
  await editor.focus()
  await page.keyboard.insertText(raw)
  await page.clock.fastForward(500)
  await expect(editor).toHaveText(raw)
  await expect(page.getByRole('button', { name: '复制', exact: true })).toBeEnabled()
  await auto.check()
  await expect(editor.locator('.cm-line')).toHaveText(['{', '  "ready": true', '}'])
})

test('手机端单框内定位 JSON 语法错误，修正后原地格式化', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#json')
  const editor = page.getByLabel('JSON 文本', { exact: true })
  await editor.focus()
  await page.keyboard.insertText('{\n  "id": 1,\n}')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('最后一项后面不能有逗号')
  await expect(editor.locator('.json-error-char')).toHaveText('}')
  await alert.getByRole('button', { name: /第 3 行，第 1 列/ }).click()
  await expect(editor).toBeFocused()
  await editor.press('ControlOrMeta+a')
  await page.keyboard.insertText('{"id":1}')
  await expect(editor.locator('.cm-line')).toHaveText(['{', '  "id": 1', '}'])
  await expect(alert).toHaveCount(0)
  await expect(editor.locator('.json-error-line')).toHaveCount(0)
  await expect(page.locator('.cm-editor')).toHaveCount(1)
  await expect(page.getByRole('main')).not.toContainText(/原文|结果/)
  await expectPageFitsViewport(page)
})

test('JSON 格式化、压缩和验证保留大整数、指数和重复键', async ({ page, context }) => {
  await openTool(page, 'JSON 格式化', 'json')
  const compact = '{"id":9007199254740993,"ratio":1e309,"tag":1,"tag":2}'
  const formatted = [
    '{',
    '  "id": 9007199254740993,',
    '  "ratio": 1e309,',
    '  "tag": 1,',
    '  "tag": 2',
    '}'
  ].join('\n')
  const editor = page.getByLabel('JSON 文本', { exact: true })
  const format = page.getByRole('button', { name: '校验 / 格式化' })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('checkbox', { name: '自动格式化' }).uncheck()
  await editor.focus()
  await page.keyboard.insertText(compact)
  await page.getByTitle('折叠该节点').click()
  await expect(editor.locator('.cm-foldPlaceholder')).toBeVisible()
  await editor.locator('.cm-foldPlaceholder').click()
  await expect(editor).toHaveText(compact)
  await editor.press('ControlOrMeta+Enter')
  await expect(page.getByRole('status')).toHaveText('JSON 语法有效')
  await expect(editor.locator('.cm-line')).toHaveText(formatted.split('\n'))
  await page.getByRole('button', { name: '复制', exact: true }).click()
  await expectClipboard(page, formatted)

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '保存本地' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.json$/)
  expect(await readFile(await download.path(), 'utf8')).toBe(formatted)

  await page.getByRole('button', { name: '压缩' }).click()
  await expect(editor).toHaveText(compact)
  await editor.press('ControlOrMeta+a')
  await page.keyboard.insertText('{"id":}')
  await format.click()
  await expect(page.getByRole('alert')).toContainText('JSON 语法错误')
  await expect(editor).toHaveText('{"id":}')
})

test('窄屏 JSON 可在同一框内连续转义、转换 Unicode、撤销和清空', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#json')
  const editor = page.getByLabel('JSON 文本', { exact: true })
  const text = '{"city":"上海","data":"' + 'abc'.repeat(120) + '"}'
  await page.getByRole('checkbox', { name: '自动格式化' }).uncheck()
  await editor.focus()
  await page.keyboard.insertText(text)
  await page.getByRole('button', { name: '转义', exact: true }).click()
  await expect(editor).toHaveText(JSON.stringify(text).slice(1, -1))
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '保存本地' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.txt$/)
  expect(await readFile(await download.path(), 'utf8')).toBe(JSON.stringify(text).slice(1, -1))
  await expectPageFitsViewport(page)
  await page.getByRole('button', { name: '去转义' }).click()
  await expect(editor).toHaveText(text)
  await page.getByRole('button', { name: '中文转Unicode' }).click()
  const encoded = text.replace('上海', '\\u4e0a\\u6d77')
  await expect(editor).toHaveText(encoded)
  await page.getByRole('button', { name: 'Unicode转中文' }).click()
  await expect(editor).toHaveText(text)
  await editor.press('ControlOrMeta+z')
  await expect(editor).toHaveText(encoded)
  await page.getByRole('button', { name: '清空', exact: true }).click()
  await expect(editor).toBeFocused()
  await expect(editor.locator('.cm-placeholder')).toBeVisible()
  await expectPageFitsViewport(page)
})

test('JSON 编辑框拖动、键盘调高后只记住高度', async ({ page }) => {
  await page.goto('/#json')
  const grip = page.getByRole('separator', { name: '调整编辑器高度' })
  const input = page.getByLabel('JSON 文本', { exact: true })
  await input.focus()
  await page.keyboard.insertText('{"draft":true}')
  const start = Number(await grip.getAttribute('aria-valuenow'))
  const { x, y } = await grip.boundingBox()
  await page.mouse.move(x + 8, y + 6)
  await page.mouse.down()
  await page.mouse.move(x + 8, y + 46)
  await page.mouse.up()
  await expect(grip).toHaveAttribute('aria-valuenow', String(start + 40))
  await grip.press('ArrowDown')
  await page.reload()
  await expect(grip).toHaveAttribute('aria-valuenow', String(start + 60))
  await expect(input.locator('.cm-placeholder')).toBeVisible()
})
