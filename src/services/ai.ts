import type { FeedbackPreferences, ParentFeedbackResponse, StudentDailyRecord } from '../types/feedback'
import { generateFallbackFeedback } from './fallback'

const TIMEOUT_MS = 12000

export async function generateParentFeedback(
  record: StudentDailyRecord,
  preferences: FeedbackPreferences,
): Promise<ParentFeedbackResponse> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const response = await fetch('/api/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ preferences, record }),
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`Generate request failed: ${response.status}`)
    }

    const data = await response.json()
    if (!isParentFeedbackResponse(data)) {
      throw new Error('Generate response has an invalid shape')
    }

    return { ...data, source: 'ai' }
  } catch (error) {
    if (import.meta.env.DEV) {
      console.info('Using local feedback fallback.', error)
    }
    return generateFallbackFeedback(record, preferences)
  } finally {
    window.clearTimeout(timeout)
  }
}

function isParentFeedbackResponse(value: unknown): value is ParentFeedbackResponse {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as Partial<ParentFeedbackResponse>
  return (
    typeof candidate.positive === 'string' &&
    typeof candidate.issue === 'string' &&
    typeof candidate.suggestion === 'string' &&
    typeof candidate.finalText === 'string' &&
    candidate.finalText.trim().length > 0
  )
}
