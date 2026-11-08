import assert from 'node:assert/strict'
import { test } from 'node:test'
import { generateParentFeedback } from '../src/services/ai.ts'
globalThis.window = { setTimeout, clearTimeout }

const record = { name: '测试学生', grade: '三年级', homework: { 数学: '已完成', 语文: '', 英语: '' }, errorCount: 1, mainProblem: '', performance: '良好', notes: '' }
const preferences = { length: '标准', tone: '温和' }
const feedback = { positive: '完成作业', issue: '需检查', suggestion: '认真检查', finalText: '完成作业，建议认真检查。' }

test('client preserves backup model and waits 35 seconds', async (t) => {
  let duration
  t.mock.property(globalThis, 'window', {
    setTimeout: (_callback, ms) => { duration = ms; return 1 }, clearTimeout: () => {},
  })
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ...feedback, model: 'qwen-plus' }))
  const result = await generateParentFeedback(record, preferences)
  assert.equal(result.source, 'ai')
  assert.equal(result.model, 'qwen-plus')
  assert.equal(duration, 35000)
})

for (const code of ['MISSING_API_KEY', 'MODEL_AUTH_ERROR', 'MODELS_UNAVAILABLE']) {
  test(`client ${code} returns editable template and safe reason`, async (t) => {
    t.mock.property(globalThis, 'window', { setTimeout, clearTimeout })
    t.mock.method(globalThis, 'fetch', async () => Response.json({ code, error: 'untrusted detail' }, { status: 503 }))
    const result = await generateParentFeedback(record, preferences)
    assert.equal(result.source, 'fallback')
    assert.ok(result.finalText.length > 0)
    assert.ok(result.fallbackReason)
    assert.ok(!result.fallbackReason.includes('untrusted'))
  })
}

test('client network failure produces a template', async (t) => {
  t.mock.property(globalThis, 'window', { setTimeout, clearTimeout })
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('offline') })
  const result = await generateParentFeedback(record, preferences)
  assert.equal(result.source, 'fallback')
  assert.ok(result.finalText.includes('测试学生'))
})
