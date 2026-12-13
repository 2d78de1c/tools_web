import { expect, test } from '@playwright/test'

test('未知工具链接回退到密码生成，标题和当前导航保持一致', async ({ page }) => {
  await page.goto('/#unknown-tool')
  await expect(page).toHaveTitle('随机密码生成 · 实用工具箱')
  await expect(page.getByRole('link', { name: '密码生成', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: '生成密码', exact: true })).toBeVisible()
})

test('首次打开工具时才加载脚本，加载失败仍可使用首页', async ({ page }) => {
  await page.goto('/')
  const generate = page.getByRole('button', { name: '生成密码', exact: true })
  await expect(generate).toBeVisible()
  await page.route('**/*.js', route => route.abort())
  await page.getByRole('link', { name: 'Hash 计算' }).click()
  await expect(page.getByRole('alert')).toContainText('工具加载失败')
  await page.getByRole('link', { name: '密码生成', exact: true }).click()
  await generate.click()
  await expect(page.getByRole('region', { name: '密码结果' }).locator('code')).toHaveCount(1)
})

test('浏览器后退和前进分别恢复 UUID 和 Hash 的输入与结果', async ({ page }) => {
  await page.goto('/#uuid')
  const count = page.getByLabel('数量', { exact: true })
  const input = page.getByLabel('输入文本', { exact: true })
  const output = page.getByRole('region', { name: '处理结果', exact: true }).locator('pre')
  await count.fill('2')
  await page.getByRole('button', { name: '生成 UUID' }).click()
  const uuids = await output.textContent()

  await page.getByRole('link', { name: 'Hash 计算' }).click()
  await expect(input).toHaveValue('')
  await expect(output).toHaveCount(0)
  await input.fill('工具箱')
  await page.getByRole('button', { name: '计算 Hash' }).click()
  const digest = await output.textContent()

  await page.goBack()
  await expect(count).toHaveValue('2')
  await expect(output).toHaveText(uuids)
  await page.goForward()
  await expect(input).toHaveValue('工具箱')
  await expect(output).toHaveText(digest)
  await input.fill('新的输入')
  await expect(output).toHaveCount(0)
  await page.goBack()
  await count.fill('3')
  await expect(output).toHaveCount(0)
})

test('离开 IP 查询时取消进行中的请求，返回后清空地址和查询状态', async ({ page }) => {
  await page.goto('/#ip')
  await page.evaluate(() => {
    const originalFetch = window.fetch.bind(window)
    window.fetch = (url, options) => {
      if (new URL(url, location.href).origin === location.origin) return originalFetch(url, options)
      const { signal } = options
      window.lookupSignal = signal
      return new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
    }
  })
  const address = page.getByLabel('IP 地址', { exact: true })
  await address.fill('8.8.8.8')
  await page.getByRole('button', { name: '查询', exact: true }).click()
  await expect(page.getByText('正在查询…')).toBeVisible()

  await page.getByRole('link', { name: '密码生成', exact: true }).click()
  await expect(page.getByRole('button', { name: '生成密码', exact: true })).toBeVisible()
  expect(await page.evaluate(() => window.lookupSignal.aborted)).toBe(true)
  await page.goBack()
  await expect(address).toHaveValue('')
  await expect(page.getByText('输入公网 IPv4 或 IPv6 地址开始查询')).toBeVisible()
})
