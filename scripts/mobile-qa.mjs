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
await context.addInitScript(() => {
  localStorage.setItem(
    'xiaofu-ai-student-profiles',
    JSON.stringify([
      {
        id: 'student-lisi',
        name: '李四',
        grade: '四年级',
        updatedAt: new Date().toISOString(),
      },
    ]),
  )
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value: async ({ text }) => {
      window.__lastSharedFeedback = text
    },
  })
})
const page = await context.newPage()
// Deterministic workflow test; real model verification is a separate opt-in command.
await page.route('**/api/generate', (route) => route.fulfill({
  status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'MISSING_API_KEY' }),
}))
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
await page.getByRole('button', { name: '简短', exact: true }).click()
await page.getByRole('button', { name: '客观', exact: true }).click()
await page.waitForFunction(() => JSON.parse(localStorage.getItem('xiaofu-ai-daily-draft') || '{}').name === '张三')
await page.reload({ waitUntil: 'networkidle' })
await page.getByRole('button', { name: /继续上次填写/ }).click()
if ((await page.getByPlaceholder('请输入学生姓名').inputValue()) !== '张三') {
  throw new Error('Draft did not survive reload.')
}
await page.screenshot({ path: `${outputDir}/input-390.png`, fullPage: true })
await page.getByRole('button', { name: 'AI 生成家长反馈' }).click()
await page.getByRole('button', { name: '复制反馈' }).waitFor({ timeout: 15000 })
await page.getByText(/模板生成/).waitFor()
const generatedFeedback = await page.getByLabel('反馈内容').inputValue()
const editedFeedback = `${generatedFeedback} 已由老师确认。`
await page.getByLabel('反馈内容').fill(editedFeedback)
await page.screenshot({ path: `${outputDir}/result-390.png`, fullPage: true })
await page.getByRole('button', { name: '保存并返回首页' }).waitFor()

await page.getByRole('button', { name: '分享给家长' }).click()
await page.getByText('已打开分享，可以发送给家长').waitFor()
const sharedFeedback = await page.evaluate(() => window.__lastSharedFeedback)
if (sharedFeedback !== editedFeedback) {
  throw new Error('System share did not receive the edited feedback.')
}
await page.getByRole('button', { name: '复制反馈' }).click()
await page.getByText('已复制，可以直接发送给家长').waitFor()
await page.getByRole('button', { name: '保存并继续下一位' }).click()

const nextStudentName = await page.getByPlaceholder('请输入学生姓名').inputValue()
const retainedGrade = await page.locator('select').inputValue()
await page.getByRole('button', { name: '张三 · 五年级' }).waitFor()
await page.getByRole('button', { name: '返回' }).click()
await page.getByRole('button', { name: /张三.*五年级.*已生成/ }).click()
await page.getByText('张三 · 五年级').waitFor()
if ((await page.getByLabel('反馈内容').inputValue()) !== editedFeedback) {
  throw new Error('Edited feedback was not preserved in history.')
}

await page.getByLabel('反馈内容').fill('张三今日反馈已由老师再次确认。')
await page.getByRole('button', { name: '保存记录' }).click()
await page.getByText('已保存到最近记录').waitFor()
await page.getByRole('button', { name: '已保存' }).waitFor()
await page.getByRole('button', { name: '修改学生情况' }).click()
if ((await page.getByPlaceholder('请输入学生姓名').inputValue()) !== '张三') {
  throw new Error('Saved student details were not restored for editing.')
}
await page.getByRole('button', { name: '返回' }).click()
await page.getByRole('button', { name: /张三.*五年级.*已生成/ }).click()
await page.getByRole('button', { name: '删除记录' }).click()
await page.getByRole('button', { name: '确认删除这条记录' }).click()
await page.getByText('记录已删除').waitFor()
const savedRecords = await page.evaluate(() => JSON.parse(localStorage.getItem('xiaofu-ai-feedback-records') || '[]'))
if (savedRecords.length !== 0) {
  throw new Error('History deletion did not update local storage.')
}
const savedStudents = await page.evaluate(() =>
  JSON.parse(localStorage.getItem('xiaofu-ai-student-profiles') || '[]'),
)
if (savedStudents.length !== 2 || savedStudents[0].name !== '张三' || savedStudents[1].name !== '李四') {
  throw new Error(`Student profile was not preserved: ${JSON.stringify(savedStudents)}`)
}
await page.screenshot({ path: `${outputDir}/home-with-student-390.png`, fullPage: true })
await page.getByRole('button', { name: '张三 · 五年级', exact: true }).click()
if ((await page.getByPlaceholder('请输入学生姓名').inputValue()) !== '张三') {
  throw new Error('Common student shortcut did not prefill the student.')
}

for (const width of [375, 430]) {
  await page.setViewportSize({ width, height: 844 })
  const dimensions = await page.evaluate(() => ({ body: document.body.scrollWidth, viewport: window.innerWidth }))
  if (dimensions.body > dimensions.viewport) {
    throw new Error(`${width}px viewport has horizontal overflow: ${JSON.stringify(dimensions)}`)
  }
}

if (nextStudentName !== '李四' || retainedGrade !== '四年级') {
  throw new Error(`Next-student reset failed: name=${nextStudentName}, grade=${retainedGrade}`)
}
const savedPreferences = await page.evaluate(() =>
  JSON.parse(localStorage.getItem('xiaofu-ai-feedback-preferences') || '{}'),
)
if (savedPreferences.length !== '简短' || savedPreferences.tone !== '客观') {
  throw new Error(`Feedback preferences were not preserved: ${JSON.stringify(savedPreferences)}`)
}
if (consoleErrors.length > 0) {
  throw new Error(`Browser console errors: ${consoleErrors.join('\n')}`)
}
if (networkErrors.length > 0) {
  throw new Error(`Unexpected network errors: ${networkErrors.join('\n')}`)
}

console.log('Mobile QA passed: validation, preferences, fallback, share/copy, save state, common students, progress data, history edit/delete, detail restore, and 375-430px overflow.')
await browser.close()
