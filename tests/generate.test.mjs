import assert from 'node:assert/strict'
import { test } from 'node:test'
import { onRequestPost } from '../functions/api/generate.ts'

const env = { DASHSCOPE_API_KEY: 'test-only-key', DASHSCOPE_WORKSPACE_ID: 'test-space' }
const record = {
  name: '测试学生', grade: '三年级', homework: { 数学: '已完成', 语文: '', 英语: '' },
  errorCount: 1, mainProblem: '计算', performance: '良好', notes: '',
}
const feedback = { positive: '完成数学作业。', issue: '计算有一处错误。', suggestion: '建议检查计算步骤。', finalText: '今天完成数学作业，计算有一处错误，建议检查计算步骤。' }
let requestId = 0
function invoke(settings = env, input = record) {
  return onRequestPost({ env: settings, request: new Request('http://localhost/api/generate', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': String(++requestId) },
    body: JSON.stringify({ record: input, preferences: { length: '标准', tone: '温和' } }),
  }) })
}
function success(content = JSON.stringify(feedback)) {
  return Response.json({ choices: [{ message: { content }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 } })
}

test('Flash returns validated feedback, model and usage using Beijing workspace endpoint', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, ...JSON.parse(init.body) })
    assert.equal(init.headers.Authorization, 'Bearer test-only-key')
    assert.equal(init.redirect, 'manual', 'Cloudflare supports manual/follow only; never forward the key on redirects')
    return success()
  })
  const response = await invoke()
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ...feedback, source: 'ai', model: 'qwen-flash', usage: { inputTokens: 100, outputTokens: 50, totalTokens: 150 } })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://test-space.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions')
  assert.equal(calls[0].model, 'qwen-flash')
  assert.equal(calls[0].enable_thinking, false)
  assert.equal(calls[0].response_format.type, 'json_object')
})

for (const failure of [429, 500, 503, 'network', 'invalid', 'null', 'forbidden']) {
  test(`Flash ${failure} falls back once to Plus`, async (t) => {
    const models = []
    t.mock.method(globalThis, 'fetch', async (_url, init) => {
      const body = JSON.parse(init.body)
      models.push(body.model)
      assert.equal(body.enable_thinking, false)
      if (models.length === 2) return success()
      if (failure === 'network') throw new TypeError('network unavailable')
      if (failure === 'invalid') return success('not json')
      if (failure === 'null') return Response.json(null)
      if (failure === 'forbidden') return success(JSON.stringify({ ...feedback, issue: '差生' }))
      return new Response('upstream error', { status: failure })
    })
    const response = await invoke()
    assert.equal(response.status, 200)
    assert.equal((await response.json()).model, 'qwen-plus')
    assert.deepEqual(models, ['qwen-flash', 'qwen-plus'])
  })
}

for (const status of [302, 400, 401, 403, 404]) {
  test(`upstream ${status} does not attempt backup or expose upstream body`, async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('secret upstream detail', { status }))
    const response = await invoke()
    assert.equal(response.status, status === 401 || status === 403 ? 502 : 400)
    assert.equal(fetch.mock.callCount(), 1)
    assert.ok(!(await response.text()).includes('secret upstream detail'))
  })
}

test('both models fail returns a clear error after two attempts', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }))
  const response = await invoke()
  assert.equal(response.status, 502)
  assert.equal((await response.json()).code, 'MODELS_UNAVAILABLE')
  assert.equal(fetch.mock.callCount(), 2)
})

test('authentication response with a broken body still stops without backup', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
    start(controller) { controller.error(new Error('upstream body disconnected')) },
  }), { status: 401 }))
  const response = await invoke()
  assert.equal((await response.json()).code, 'MODEL_AUTH_ERROR')
  assert.equal(fetch.mock.callCount(), 1)
})

for (const [settings, code] of [[{}, 'MISSING_API_KEY'], [{ DASHSCOPE_API_KEY: 'test' }, 'MISSING_WORKSPACE_ID']]) {
  test(`${code} returns configuration error without calling a model`, async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => success())
    const response = await invoke(settings)
    assert.equal(response.status, 503)
    assert.equal((await response.json()).code, code)
    assert.equal(fetch.mock.callCount(), 0)
  })
}

test('invalid student input is rejected before any paid request', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => success())
  for (const input of [{ ...record, homework: null }, { ...record, grade: '未知' }, { ...record, errorCount: -1 }]) {
    assert.equal((await invoke(env, input)).status, 400)
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('Flash timeout at 15s aborts request and allows Plus to succeed', { timeout: 2000 }, async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let signal
  let started
  const ready = new Promise((resolve) => { started = resolve })
  const models = []
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    models.push(JSON.parse(init.body).model)
    if (models.length === 2) return success()
    signal = init.signal
    started()
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }))
  })
  const responsePromise = invoke()
  await ready
  t.mock.timers.tick(14999)
  assert.equal(signal.aborted, false)
  t.mock.timers.tick(1)
  const response = await responsePromise
  assert.equal(signal.aborted, true)
  assert.equal((await response.json()).model, 'qwen-plus')
  assert.deepEqual(models, ['qwen-flash', 'qwen-plus'])
})

test('both timeouts finish after 30s without a third request', { timeout: 2000 }, async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const signals = []
  let firstStarted
  let secondStarted
  const firstReady = new Promise((resolve) => { firstStarted = resolve })
  const secondReady = new Promise((resolve) => { secondStarted = resolve })
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    signals.push(init.signal)
    if (signals.length === 1) firstStarted()
    else secondStarted()
    return new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }))
  })
  const pending = invoke()
  await firstReady
  t.mock.timers.tick(15000)
  await secondReady
  t.mock.timers.tick(15000)
  const response = await pending
  assert.equal(response.status, 502)
  assert.equal((await response.json()).code, 'MODELS_UNAVAILABLE')
  assert.equal(signals.length, 2)
  assert.ok(signals.every((signal) => signal.aborted))
})
