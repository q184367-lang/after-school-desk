import type { SavedFeedbackRecord, StudentDailyRecord } from '../types/feedback'

const STORAGE_KEY = 'xiaofu-ai-feedback-records'
const DRAFT_STORAGE_KEY = 'xiaofu-ai-daily-draft'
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

export function loadDailyDraft(): StudentDailyRecord | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) {
      return null
    }

    const parsed = JSON.parse(raw)
    return isStudentDailyRecord(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function saveDailyDraft(record: StudentDailyRecord) {
  const draft: StudentDailyRecord = {
    name: record.name,
    grade: record.grade,
    homework: { ...record.homework },
    errorCount: record.errorCount,
    mainProblem: record.mainProblem,
    performance: record.performance,
    notes: record.notes,
  }
  window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft))
}

export function clearDailyDraft() {
  window.localStorage.removeItem(DRAFT_STORAGE_KEY)
}

export function hasDraftContent(record: StudentDailyRecord) {
  return Boolean(
    record.name.trim() ||
      Object.values(record.homework).some(Boolean) ||
      record.errorCount !== '' ||
      record.mainProblem.trim() ||
      record.notes.trim() ||
      record.performance !== '良好',
  )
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

function isStudentDailyRecord(value: unknown): value is StudentDailyRecord {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as StudentDailyRecord
  return (
    typeof candidate.name === 'string' &&
    typeof candidate.grade === 'string' &&
    Boolean(candidate.homework) &&
    typeof candidate.homework === 'object' &&
    typeof candidate.mainProblem === 'string' &&
    typeof candidate.performance === 'string' &&
    typeof candidate.notes === 'string'
  )
}
