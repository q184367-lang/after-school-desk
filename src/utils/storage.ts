import type {
  FeedbackPreferences,
  Grade,
  SavedFeedbackRecord,
  StudentDailyInput,
  StudentDailyRecord,
} from '../types/feedback'

const STORAGE_KEY = 'xiaofu-ai-feedback-records'
const DRAFT_STORAGE_KEY = 'xiaofu-ai-daily-draft'
const PREFERRED_GRADE_KEY = 'xiaofu-ai-preferred-grade'
const FEEDBACK_PREFERENCES_KEY = 'xiaofu-ai-feedback-preferences'
const MAX_RECORDS = 8
const GRADES: Grade[] = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级']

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

export function deleteFeedbackRecord(id: string) {
  const next = loadFeedbackRecords().filter((item) => item.id !== id)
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
  const draft = toDailyInput(record)
  window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft))
  savePreferredGrade(record.grade)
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

export function loadPreferredGrade(): Grade {
  const value = window.localStorage.getItem(PREFERRED_GRADE_KEY)
  return GRADES.includes(value as Grade) ? (value as Grade) : '五年级'
}

export function savePreferredGrade(grade: Grade) {
  window.localStorage.setItem(PREFERRED_GRADE_KEY, grade)
}

export function loadFeedbackPreferences(): FeedbackPreferences {
  try {
    const raw = window.localStorage.getItem(FEEDBACK_PREFERENCES_KEY)
    if (!raw) {
      return { length: '标准', tone: '温和' }
    }

    const value = JSON.parse(raw) as Partial<FeedbackPreferences>
    return {
      length: value.length === '简短' ? '简短' : '标准',
      tone: value.tone === '客观' ? '客观' : '温和',
    }
  } catch {
    return { length: '标准', tone: '温和' }
  }
}

export function saveFeedbackPreferences(preferences: FeedbackPreferences) {
  window.localStorage.setItem(FEEDBACK_PREFERENCES_KEY, JSON.stringify(preferences))
}

export function toDailyInput(record: StudentDailyRecord): StudentDailyInput {
  return {
    name: record.name,
    grade: record.grade,
    homework: { ...record.homework },
    errorCount: record.errorCount,
    mainProblem: record.mainProblem,
    performance: record.performance,
    notes: record.notes,
  }
}

function isSavedFeedbackRecord(value: unknown): value is SavedFeedbackRecord {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as SavedFeedbackRecord
  const baseIsValid =
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.grade === 'string' &&
    typeof candidate.generatedAt === 'string' &&
    typeof candidate.finalText === 'string'

  return baseIsValid && (!candidate.details || isStudentDailyInput(candidate.details))
}

function isStudentDailyRecord(value: unknown): value is StudentDailyRecord {
  return isStudentDailyInput(value)
}

function isStudentDailyInput(value: unknown): value is StudentDailyInput {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as StudentDailyInput
  return (
    typeof candidate.name === 'string' &&
    GRADES.includes(candidate.grade) &&
    Boolean(candidate.homework) &&
    typeof candidate.homework === 'object' &&
    (candidate.errorCount === '' || typeof candidate.errorCount === 'number') &&
    typeof candidate.mainProblem === 'string' &&
    typeof candidate.performance === 'string' &&
    typeof candidate.notes === 'string'
  )
}
