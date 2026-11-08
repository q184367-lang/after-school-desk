import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const baseUrl = process.env.QA_BASE_URL || 'http://127.0.0.1:8788/'
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true })
try {
  for (const model of ['qwen-flash', 'qwen-plus']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    await page.route('**/api/generate', (route) => route.fulfill({
      contentType: 'application/json', body: JSON.stringify({
        positive: '完成作业', issue: '检查计算', suggestion: '逐步检查', finalText: '今天完成作业，建议逐步检查计算。', source: 'ai', model,
      }),
    }))
    await page.goto(baseUrl)
    await page.getByRole('button', { name: '生成今日反馈' }).click()
    await page.getByRole('button', { name: '使用示例' }).click()
    await page.getByRole('button', { name: 'AI 生成家长反馈' }).click()
    const label = model === 'qwen-flash' ? 'Qwen Flash · 主模型' : 'Qwen Plus · 备用模型'
    await page.getByText(label, { exact: true }).waitFor()
    // Share cancellation must not be reported as sent/successful.
    await page.evaluate(() => Object.defineProperty(navigator, 'share', {
      configurable: true, value: async () => { throw new DOMException('Cancelled', 'AbortError') },
    }))
    await page.getByRole('button', { name: '分享给家长' }).click()
    assert.equal(await page.getByText('已打开分享，可以发送给家长').count(), 0)
    await page.getByRole('button', { name: '保存并返回首页' }).click()
    await page.reload()
    await page.getByRole('button', { name: /张三.*五年级.*已生成/ }).click()
    await page.getByText(label, { exact: true }).waitFor()
    await page.setViewportSize({ width: 1280, height: 900 })
    assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true)
    await context.close()
  }
  const context = await browser.newContext()
  await context.addInitScript(() => localStorage.setItem('xiaofu-ai-feedback-records', JSON.stringify([
    { id: 'legacy', name: '旧记录', grade: '三年级', generatedAt: '2026-11-08T12:00:00Z', finalText: '原来的反馈内容。' },
  ])))
  const page = await context.newPage()
  await page.goto(baseUrl)
  await page.getByRole('button', { name: /旧记录.*已生成/ }).click()
  assert.equal(await page.getByLabel('反馈内容').inputValue(), '原来的反馈内容。')
  assert.equal(await page.getByText(/Qwen Flash|Qwen Plus|模板生成/).count(), 0)
  await context.close()
  console.log('Qwen UI QA passed: both model labels, persisted provenance, share cancellation, legacy history and desktop layout.')
} finally {
  await browser.close()
}
