import type { FeedbackPreferences, ParentFeedbackResponse, StudentDailyRecord } from '../types/feedback'
import { generateFallbackFeedback } from './fallback'

const TIMEOUT_MS = 35000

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
      const data = await response.json().catch(() => null)
      const reasons: Record<string, string> = {
        MISSING_API_KEY: '尚未配置千问 API 密钥',
        MISSING_WORKSPACE_ID: '尚未配置北京业务空间',
        MODEL_AUTH_ERROR: '千问密钥或模型访问权限无效',
        MODEL_REQUEST_ERROR: '千问接口配置有误',
        MODELS_UNAVAILABLE: '千问主备模型暂不可用',
        INVALID_INPUT: '学生记录格式不正确',
      }
      return { ...generateFallbackFeedback(record, preferences), fallbackReason: reasons[data?.code] || 'AI 服务暂不可用' }
    }

    const data = await response.json()
    if (!isParentFeedbackResponse(data)) {
      throw new Error('Generate response has an invalid shape')
    }

    return { ...data, source: 'ai' }
  } catch (error) {
    return { ...generateFallbackFeedback(record, preferences), fallbackReason: error instanceof Error && error.name === 'AbortError' ? 'AI 请求超时' : 'AI 服务暂不可用' }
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
