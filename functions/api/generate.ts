import {
  PARENT_FEEDBACK_SYSTEM_PROMPT,
  buildParentFeedbackUserPrompt,
} from '../../src/prompts/parentFeedback'
import type { ParentFeedbackResponse, StudentDailyRecord } from '../../src/types/feedback'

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

export const onRequestOptions: PagesFunction<Env> = async () => {
  return new Response(null, {
    headers: corsHeaders(),
  })
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DEEPSEEK_API_KEY) {
    return jsonResponse({ error: 'Missing DEEPSEEK_API_KEY' }, 503)
  }

  const body = await safeJson(request)
  const record = body?.record

  if (!isStudentDailyRecord(record)) {
    return jsonResponse({ error: 'Invalid student record' }, 400)
  }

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
          content: buildParentFeedbackUserPrompt(record),
        },
      ],
      temperature: 0.4,
      max_tokens: 500,
      response_format: {
        type: 'json_object',
      },
    }),
  })

  if (!response.ok) {
    return jsonResponse({ error: 'Model request failed' }, 502)
  }

  const data = (await response.json()) as DeepSeekResponse
  const content = data.choices?.[0]?.message?.content
  const parsed = parseFeedbackJson(content)

  if (!parsed) {
    return jsonResponse({ error: 'Invalid model response' }, 502)
  }

  return jsonResponse(parsed)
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
    headers: corsHeaders(),
  })
}

async function safeJson(request: Request): Promise<{ record?: unknown } | null> {
  try {
    return (await request.json()) as { record?: unknown }
  } catch {
    return null
  }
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
  return (
    typeof record.name === 'string' &&
    typeof record.grade === 'string' &&
    typeof record.homework === 'object' &&
    typeof record.mainProblem === 'string' &&
    typeof record.performance === 'string' &&
    typeof record.notes === 'string'
  )
}

function isParentFeedbackResponse(value: unknown): value is ParentFeedbackResponse {
  if (!value || typeof value !== 'object') {
    return false
  }

  const feedback = value as ParentFeedbackResponse
  return (
    typeof feedback.positive === 'string' &&
    typeof feedback.issue === 'string' &&
    typeof feedback.suggestion === 'string' &&
    typeof feedback.finalText === 'string' &&
    feedback.finalText.trim().length > 0
  )
}
