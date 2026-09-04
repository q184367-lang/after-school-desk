import type { StudentDailyRecord } from '../types/feedback'

export function validateDailyRecord(record: StudentDailyRecord): string | null {
  if (!record.name.trim()) {
    return '请输入学生姓名'
  }

  const hasHomework = Object.values(record.homework).some(Boolean)
  const hasErrorCount = typeof record.errorCount === 'number' && record.errorCount > 0
  const hasProblem = record.mainProblem.trim().length > 0
  const hasNotes = record.notes.trim().length > 0
  const hasPerformance = record.performance !== '良好'

  if (!hasHomework && !hasErrorCount && !hasProblem && !hasNotes && !hasPerformance) {
    return '请至少填写一项今日学习情况'
  }

  return null
}
