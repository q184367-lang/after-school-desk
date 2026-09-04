import type { SavedFeedbackRecord } from '../types/feedback'

const STORAGE_KEY = 'xiaofu-ai-feedback-records'
const MAX_RECORDS = 8

export function loadFeedbackRecords(): SavedFeedbackRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return []
    }

    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed.filter(isSavedFeedbackRecord).slice(0, MAX_RECORDS)
  } catch {
    return []
  }
}

export function saveFeedbackRecord(record: SavedFeedbackRecord) {
  const records = loadFeedbackRecords()
  const next = [record, ...records.filter((item) => item.id !== record.id)].slice(0, MAX_RECORDS)
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  return next
}

function isSavedFeedbackRecord(value: unknown): value is SavedFeedbackRecord {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as SavedFeedbackRecord
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.grade === 'string' &&
    typeof candidate.generatedAt === 'string' &&
    typeof candidate.finalText === 'string'
  )
}
