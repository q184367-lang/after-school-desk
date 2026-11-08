import {
  PARENT_FEEDBACK_SYSTEM_PROMPT,
  buildParentFeedbackUserPrompt,
} from '../../src/prompts/parentFeedback'
import type {
  FeedbackPreferences,
  ParentFeedbackResponse,
  StudentDailyRecord,
} from '../../src/types/feedback'

type Env = {
  DASHSCOPE_API_KEY?: string
  DASHSCOPE_WORKSPACE_ID?: string
}

type QwenResponse = {
  choices?: Array<{
    message?: {
      content?: string
    }
  }>
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
}

const MODEL_TIMEOUT_MS = 15000
const MODELS = ['qwen-flash', 'qwen-plus'] as const
const MAX_TEXT_LENGTH = 160
const MAX_REQUEST_BYTES = 5000
const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_REQUESTS = 10
const FORBIDDEN_WORDS = ['笨', '懒', '调皮', '不听话', '很差', '差生', '态度恶劣']
const requestBuckets = new Map<string, { count: number; resetAt: number }>()

export const onRequestOptions: PagesFunction<Env> = async () => {
  return new Response(null, {
    headers: corsHeaders(),
  })
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const contentLength = Number(request.headers.get('Content-Length') || 0)
    if (contentLength > MAX_REQUEST_BYTES) {
      return jsonResponse({ error: 'Request too large' }, 413)
    }

    if (!allowRequest(request)) {
      return jsonResponse({ error: 'Too many requests' }, 429)
    }

    const body = await safeJson(request)
    const record = body?.record
    const preferences = parsePreferences(body?.preferences)

    if (!isStudentDailyRecord(record) || !preferences) {
      return jsonResponse({ code: 'INVALID_INPUT', error: '学生记录格式不正确' }, 400)
    }

    const apiKey = env.DASHSCOPE_API_KEY?.trim()
    if (!apiKey) {
      return jsonResponse({ code: 'MISSING_API_KEY', error: '尚未配置千问 API 密钥' }, 503)
    }
    const workspaceId = env.DASHSCOPE_WORKSPACE_ID?.trim()
    if (!workspaceId || !/^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(workspaceId)) {
      return jsonResponse({ code: 'MISSING_WORKSPACE_ID', error: '请配置北京地域的业务空间 ID' }, 503)
    }
    const endpoint = `https://${workspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions`
    for (const model of MODELS) {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), MODEL_TIMEOUT_MS)
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            enable_thinking: false,
            messages: [
              { role: 'system', content: PARENT_FEEDBACK_SYSTEM_PROMPT },
              { role: 'user', content: buildParentFeedbackUserPrompt(record, preferences) },
            ],
            temperature: 0.4,
            max_tokens: 500,
            response_format: { type: 'json_object' },
          }),
          signal: controller.signal,
          // Workers support manual/follow, not error. Reject 3xx below without forwarding credentials.
          redirect: 'manual',
        })
        if (!response.ok) {
          // Body cleanup must not turn a terminal HTTP error into a retry.
          await response.body?.cancel().catch(() => {})
          if (response.status === 401 || response.status === 403) {
            return jsonResponse({ code: 'MODEL_AUTH_ERROR', error: '千问密钥或模型访问权限无效' }, 502)
          }
          if (response.status !== 429 && response.status !== 408 && response.status < 500) {
            return jsonResponse({ code: 'MODEL_REQUEST_ERROR', error: '千问请求配置有误，请检查业务空间和模型权限' }, 400)
          }
          continue
        }
        const data = (await response.json()) as QwenResponse | null
        const parsed = parseFeedbackJson(data?.choices?.[0]?.message?.content)
        if (!parsed || hasForbiddenWords(parsed)) continue
        return jsonResponse({ ...parsed, source: 'ai', model, usage: parseUsage(data?.usage) })
      } catch {
        // Network failures, timeouts and malformed upstream responses try the next model.
      } finally {
        clearTimeout(timeout)
      }
    }
    return jsonResponse({ code: 'MODELS_UNAVAILABLE', error: '千问主备模型暂不可用，已使用本地模板' }, 502)
  } catch {
    return jsonResponse({ error: 'Generate request failed' }, 502)
  }
}

function parseUsage(usage: QwenResponse['usage']) {
  if (!usage || ![usage.prompt_tokens, usage.completion_tokens, usage.total_tokens]
    .every((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0)) return undefined
  return { inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens, totalTokens: usage.total_tokens }
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  }
}

function jsonResponse(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      ...corsHeaders(),
      'Cache-Control': 'no-store',
    },
  })
}

async function safeJson(
  request: Request,
): Promise<{ preferences?: unknown; record?: unknown } | null> {
  try {
    const raw = await request.text()
    if (raw.length > MAX_REQUEST_BYTES) {
      return null
    }
    return JSON.parse(raw) as { preferences?: unknown; record?: unknown }
  } catch {
    return null
  }
}

function parsePreferences(value: unknown): FeedbackPreferences | null {
  if (!value || typeof value !== 'object') {
    return null
  }

  const preferences = value as Partial<FeedbackPreferences>
  if (
    (preferences.length !== '简短' && preferences.length !== '标准') ||
    (preferences.tone !== '温和' && preferences.tone !== '客观')
  ) {
    return null
  }
  return preferences as FeedbackPreferences
}

function allowRequest(request: Request) {
  const now = Date.now()
  const key = request.headers.get('CF-Connecting-IP') || 'unknown'
  const bucket = requestBuckets.get(key)

  if (!bucket || bucket.resetAt <= now) {
    requestBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
    return true
  }

  if (bucket.count >= RATE_LIMIT_REQUESTS) {
    return false
  }

  bucket.count += 1
  if (requestBuckets.size > 1000) {
    for (const [bucketKey, value] of requestBuckets) {
      if (value.resetAt <= now) {
        requestBuckets.delete(bucketKey)
      }
    }
  }
  return true
}

function parseFeedbackJson(content: string | undefined): ParentFeedbackResponse | null {
  if (typeof content !== 'string' || !content) {
    return null
  }

  try {
    const direct = JSON.parse(content)
    return isParentFeedbackResponse(direct) ? direct : null
  } catch {
    const match = content.match(/\{[\s\S]*\}/)
    if (!match) {
      return null
    }

    try {
      const extracted = JSON.parse(match[0])
      return isParentFeedbackResponse(extracted) ? extracted : null
    } catch {
      return null
    }
  }
}

function isStudentDailyRecord(value: unknown): value is StudentDailyRecord {
  if (!value || typeof value !== 'object') {
    return false
  }

  const record = value as StudentDailyRecord
  const errorCountIsValid =
    record.errorCount === '' ||
    (typeof record.errorCount === 'number' && record.errorCount >= 0 && record.errorCount <= 999)

  return (
    typeof record.name === 'string' &&
    record.name.trim().length > 0 &&
    record.name.length <= 20 &&
    ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级'].includes(record.grade) &&
    Boolean(record.homework) && typeof record.homework === 'object' &&
    ['数学', '语文', '英语'].every((subject) => ['', '已完成', '部分完成', '未完成'].includes(record.homework[subject as keyof typeof record.homework])) &&
    typeof record.mainProblem === 'string' &&
    record.mainProblem.length <= 60 &&
    ['优秀', '良好', '一般', '需关注'].includes(record.performance) &&
    typeof record.notes === 'string' &&
    record.notes.length <= 300 &&
    errorCountIsValid
  )
}

function isParentFeedbackResponse(value: unknown): value is ParentFeedbackResponse {
  if (!value || typeof value !== 'object') {
    return false
  }

  const feedback = value as ParentFeedbackResponse
  return (
    typeof feedback.positive === 'string' &&
    feedback.positive.length <= MAX_TEXT_LENGTH &&
    typeof feedback.issue === 'string' &&
    feedback.issue.length <= MAX_TEXT_LENGTH &&
    typeof feedback.suggestion === 'string' &&
    feedback.suggestion.length <= MAX_TEXT_LENGTH &&
    typeof feedback.finalText === 'string' &&
    feedback.finalText.trim().length > 0 &&
    feedback.finalText.length <= 320
  )
}

function hasForbiddenWords(feedback: ParentFeedbackResponse) {
  const content = `${feedback.positive}${feedback.issue}${feedback.suggestion}${feedback.finalText}`
  return FORBIDDEN_WORDS.some((word) => content.includes(word))
}
