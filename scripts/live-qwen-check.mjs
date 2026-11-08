// Explicitly requested live check: sends ONE anonymous daily record to the local server.
const baseUrl = process.env.QA_BASE_URL || 'http://127.0.0.1:8788'
const response = await fetch(`${baseUrl.replace(/\/$/, '')}/api/generate`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    record: { name: '测试同学', grade: '三年级', homework: { 数学: '已完成', 语文: '部分完成', 英语: '' }, errorCount: 2, mainProblem: '计算步骤需要检查', performance: '良好', notes: '能主动订正' },
    preferences: { length: '简短', tone: '温和' },
  }), signal: AbortSignal.timeout(35000),
})
const data = await response.json()
if (!response.ok || data.source !== 'ai' || !['qwen-flash', 'qwen-plus'].includes(data.model)) {
  console.error(`Live AI check not passed: HTTP ${response.status}, code=${data.code || 'INVALID_RESPONSE'}. Configure fresh credentials in .dev.vars and restart the local server.`)
  process.exitCode = 1
} else {
  console.log(JSON.stringify({ model: data.model, usage: data.usage, finalText: data.finalText }, null, 2))
  console.log('Usage is for the successful response only; failed attempts may also be billed. Verify total charges in Bailian.')
}
