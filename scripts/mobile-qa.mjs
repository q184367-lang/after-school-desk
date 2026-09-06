import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const baseUrl = process.env.QA_BASE_URL || 'http://127.0.0.1:5173/'
const outputDir = 'artifacts/mobile-qa'
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'

await mkdir(outputDir, { recursive: true })

const browser = await chromium.launch({ executablePath: chromePath, headless: true })
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
})
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseUrl })
const page = await context.newPage()
const consoleErrors = []
const networkErrors = []
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().startsWith('Failed to load resource:')) {
    consoleErrors.push(message.text())
  }
})
page.on('response', (response) => {
  if (response.status() >= 400 && !response.url().includes('/api/generate')) {
    networkErrors.push(`${response.status()} ${response.url()}`)
  }
})

await page.goto(baseUrl, { waitUntil: 'networkidle' })
await page.screenshot({ path: `${outputDir}/home-390.png`, fullPage: true })

await page.getByRole('button', { name: '生成今日反馈' }).click()
await page.getByRole('button', { name: 'AI 生成家长反馈' }).click()
await page.getByText('请输入学生姓名').waitFor()

await page.getByRole('button', { name: '使用示例' }).click()
await page.screenshot({ path: `${outputDir}/input-390.png`, fullPage: true })
await page.getByRole('button', { name: 'AI 生成家长反馈' }).click()
await page.getByRole('button', { name: '复制反馈' }).waitFor({ timeout: 15000 })
await page.screenshot({ path: `${outputDir}/result-390.png`, fullPage: true })

await page.getByRole('button', { name: '复制反馈' }).click()
await page.getByText('已复制，可以直接发送给家长').waitFor()
await page.getByRole('button', { name: '保存并继续下一位' }).click()

const nextStudentName = await page.getByPlaceholder('请输入学生姓名').inputValue()
const retainedGrade = await page.locator('select').inputValue()
await page.getByRole('button', { name: '返回' }).click()
await page.getByRole('button', { name: /张三.*五年级/ }).first().click()
await page.getByText('张三 · 五年级').waitFor()

for (const width of [375, 430]) {
  await page.setViewportSize({ width, height: 844 })
  const dimensions = await page.evaluate(() => ({ body: document.body.scrollWidth, viewport: window.innerWidth }))
  if (dimensions.body > dimensions.viewport) {
    throw new Error(`${width}px viewport has horizontal overflow: ${JSON.stringify(dimensions)}`)
  }
}

if (nextStudentName !== '' || retainedGrade !== '五年级') {
  throw new Error(`Next-student reset failed: name=${nextStudentName}, grade=${retainedGrade}`)
}
if (consoleErrors.length > 0) {
  throw new Error(`Browser console errors: ${consoleErrors.join('\n')}`)
}
if (networkErrors.length > 0) {
  throw new Error(`Unexpected network errors: ${networkErrors.join('\n')}`)
}

console.log('Mobile QA passed: validation, example, fallback generation, copy, save, next student, history, 375-430px overflow.')
await browser.close()
