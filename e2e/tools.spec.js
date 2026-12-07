import { createHash } from 'node:crypto'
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
  await expect(page.getByRole('navigation', { name: '工具导航' }).getByRole('link')).toHaveCount(6)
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

test('Hash 按原文计算，包括多行输入和首尾空白', async ({ page }) => {
  await openTool(page, 'Hash 计算', 'hash')
  const text = '  第一行\n第二行\n末行  '
  await page.getByLabel('输入文本', { exact: true }).fill(text)
  await page.getByRole('button', { name: '计算 Hash', exact: true }).click()
  await expect(toolOutput(page)).toHaveText(createHash('sha256').update(text).digest('hex'))
})

test('窄屏 Base64 完整编码和解码长多行文本', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#base64')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await expect(page.getByRole('heading', { name: 'Base64 编解码', exact: true })).toBeVisible()
  const original = ` 第一行\n${'长文本'.repeat(256)}\n末行 `
  const encoded = Buffer.from(original).toString('base64')
  const input = page.getByLabel('输入文本', { exact: true })
  const operation = page.getByLabel('操作', { exact: true })

  await input.fill(original)
  await operation.selectOption({ label: '编码' })
  await page.getByRole('button', { name: '编码', exact: true }).click()
  await expect(toolOutput(page)).toHaveText(encoded)
  await expectPageFitsViewport(page)
  await page.getByRole('button', { name: '复制结果', exact: true }).click()
  await expectClipboard(page, encoded)

  await input.fill(encoded)
  await operation.selectOption({ label: '解码' })
  await page.getByRole('button', { name: '解码', exact: true }).click()
  await expect(toolOutput(page)).toHaveText(original)
  expect(await toolOutput(page).textContent()).toBe(original)
})

test('JSON 格式化、压缩和验证保留大整数、指数和重复键', async ({ page }) => {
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
  const input = page.getByLabel('JSON 文本', { exact: true })
  const operation = page.getByLabel('操作', { exact: true })
  const output = toolOutput(page)

  await input.fill(compact)
  await operation.selectOption({ label: '格式化' })
  await page.getByRole('button', { name: '格式化', exact: true }).click()
  await expect(output).toHaveText(formatted)
  expect(await output.textContent()).toBe(formatted)

  await input.fill(formatted)
  await operation.selectOption({ label: '压缩' })
  await page.getByRole('button', { name: '压缩', exact: true }).click()
  await expect(output).toHaveText(compact)

  await operation.selectOption({ label: '验证' })
  await page.getByRole('button', { name: '验证', exact: true }).click()
  await expect(output).toHaveText('JSON 语法有效')

  await input.fill('{"id":}')
  await page.getByRole('button', { name: '验证', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('JSON 语法错误')
  await expect(output).toHaveCount(0)
})
