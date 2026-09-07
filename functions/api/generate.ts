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
  DEEPSEEK_API_KEY?: string
}

type DeepSeekResponse = {
  choices?: Array<{
    message?: {
      content?: string
    }
  }>
}

const MODEL_TIMEOUT_MS = 10000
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

    if (!env.DEEPSEEK_API_KEY) {
      return jsonResponse({ error: 'Missing DEEPSEEK_API_KEY' }, 503)
    }

    const body = await safeJson(request)
    const record = body?.record
    const preferences = parsePreferences(body?.preferences)

    if (!isStudentDailyRecord(record) || !preferences) {
      return jsonResponse({ error: 'Invalid student record' }, 400)
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), MODEL_TIMEOUT_MS)

    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content: PARENT_FEEDBACK_SYSTEM_PROMPT,
          },
          {
            role: 'user',
            content: buildParentFeedbackUserPrompt(record, preferences),
          },
        ],
        temperature: 0.4,
        max_tokens: 500,
        response_format: {
          type: 'json_object',
        },
      }),
      signal: controller.signal,
    })

    clearTimeout(timeout)

    if (!response.ok) {
      return jsonResponse({ error: 'Model request failed' }, 502)
    }

    const data = (await response.json()) as DeepSeekResponse
    const content = data.choices?.[0]?.message?.content
    const parsed = parseFeedbackJson(content)

    if (!parsed || hasForbiddenWords(parsed)) {
      return jsonResponse({ error: 'Invalid model response' }, 502)
    }

    return jsonResponse(parsed)
  } catch {
    return jsonResponse({ error: 'Generate request failed' }, 502)
  }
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
  if (!content) {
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
    typeof record.grade === 'string' &&
    typeof record.homework === 'object' &&
    typeof record.mainProblem === 'string' &&
    record.mainProblem.length <= 60 &&
    typeof record.performance === 'string' &&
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
