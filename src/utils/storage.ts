import type {
  FeedbackPreferences,
  Grade,
  SavedFeedbackRecord,
  StudentDailyInput,
  StudentDailyRecord,
  StudentProfile,
} from '../types/feedback'

const STORAGE_KEY = 'xiaofu-ai-feedback-records'
const DRAFT_STORAGE_KEY = 'xiaofu-ai-daily-draft'
const PREFERRED_GRADE_KEY = 'xiaofu-ai-preferred-grade'
const FEEDBACK_PREFERENCES_KEY = 'xiaofu-ai-feedback-preferences'
const STUDENT_PROFILES_KEY = 'xiaofu-ai-student-profiles'
const MAX_RECORDS = 40
const MAX_STUDENTS = 40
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

export function loadStudentProfiles(): StudentProfile[] {
  try {
    const raw = window.localStorage.getItem(STUDENT_PROFILES_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.filter(isStudentProfile).slice(0, MAX_STUDENTS)
      }
    }

    const migrated = profilesFromRecords(loadFeedbackRecords())
    if (migrated.length > 0) {
      window.localStorage.setItem(STUDENT_PROFILES_KEY, JSON.stringify(migrated))
    }
    return migrated
  } catch {
    return []
  }
}

export function rememberStudent(name: string, grade: Grade) {
  const trimmedName = name.trim()
  if (!trimmedName) {
    return loadStudentProfiles()
  }

  const profiles = loadStudentProfiles()
  const existing = profiles.find((profile) => profile.name === trimmedName)
  const profile: StudentProfile = {
    id: existing?.id ?? `student-${Date.now()}-${trimmedName}`,
    name: trimmedName,
    grade,
    updatedAt: new Date().toISOString(),
  }
  const next = [profile, ...profiles.filter((item) => item.id !== profile.id)].slice(0, MAX_STUDENTS)
  window.localStorage.setItem(STUDENT_PROFILES_KEY, JSON.stringify(next))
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

function isStudentProfile(value: unknown): value is StudentProfile {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as StudentProfile
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    candidate.name.trim().length > 0 &&
    GRADES.includes(candidate.grade) &&
    typeof candidate.updatedAt === 'string'
  )
}

function profilesFromRecords(records: SavedFeedbackRecord[]): StudentProfile[] {
  const unique = new Map<string, StudentProfile>()
  records.forEach((record) => {
    const name = record.name.trim()
    if (name && !unique.has(name)) {
      unique.set(name, {
        id: `student-migrated-${name}`,
        name,
        grade: record.grade,
        updatedAt: record.generatedAt,
      })
    }
  })
  return Array.from(unique.values()).slice(0, MAX_STUDENTS)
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
