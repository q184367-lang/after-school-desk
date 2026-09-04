import type { ParentFeedbackResponse, StudentDailyRecord } from '../types/feedback'

const subjectOrder = ['数学', '语文', '英语'] as const

export function generateFallbackFeedback(record: StudentDailyRecord): ParentFeedbackResponse {
  const completed = subjectOrder.filter((subject) => record.homework[subject] === '已完成')
  const partial = subjectOrder.filter((subject) => record.homework[subject] === '部分完成')
  const unfinished = subjectOrder.filter((subject) => record.homework[subject] === '未完成')
  const issueParts: string[] = []

  if (partial.length > 0) {
    issueParts.push(`${partial.join('、')}作业今天部分内容尚未完成`)
  }

  if (unfinished.length > 0) {
    issueParts.push(`${unfinished.join('、')}作业今天尚未完成`)
  }

  if (typeof record.errorCount === 'number' && record.errorCount > 0) {
    const problem = record.mainProblem ? `，${record.mainProblem}相关内容还需要进一步巩固` : ''
    issueParts.push(`作业中仍出现${record.errorCount}处错误${problem}`)
  } else if (record.mainProblem) {
    issueParts.push(`${record.mainProblem}相关内容还需要进一步巩固`)
  }

  if (record.performance === '一般' || record.performance === '需关注') {
    issueParts.push('课堂专注度有所波动，提醒后能够继续完成学习任务')
  }

  if (record.notes.trim()) {
    issueParts.push(normalizeNotes(record.notes.trim()))
  }

  const positive =
    completed.length > 0
      ? `${record.name}今天${completed.join('、')}作业能够按要求完成`
      : `${record.name}今天能够参与晚托学习并完成当天安排的部分任务`

  const issue = issueParts.length > 0 ? issueParts.join('，') : '整体学习情况较稳定'
  const suggestion = buildSuggestion(record)
  const finalText = `${positive}。${issue}。${suggestion}`

  return {
    positive,
    issue,
    suggestion,
    finalText: trimToReadableLength(finalText),
  }
}

function buildSuggestion(record: StudentDailyRecord) {
  if (typeof record.errorCount === 'number' && record.errorCount > 0) {
    return record.mainProblem
      ? `建议今晚针对${record.mainProblem}和相关错题安排约10分钟复习，并重新检查易错步骤。`
      : '建议今晚针对相关错题安排约10分钟复习，并重新检查易错部分。'
  }

  if (record.mainProblem) {
    return `建议今晚用约10分钟复习${record.mainProblem}，把关键步骤再梳理一遍。`
  }

  return '建议今晚简短回顾今日作业内容，保持稳定的学习节奏。'
}

function normalizeNotes(notes: string) {
  return notes
    .replaceAll('很调皮', '课堂专注度有所波动')
    .replaceAll('一直讲话', '课堂中出现多次与同学交流的情况')
    .replaceAll('不会做', '对该知识点的掌握还需要进一步巩固')
    .replaceAll('做得很慢', '作业完成效率还有提升空间')
    .replaceAll('错很多', '该部分仍出现一定数量的错误')
    .replaceAll('调皮', '专注度有所波动')
    .replaceAll('不听话', '课堂配合度还需要进一步提升')
}

function trimToReadableLength(text: string) {
  return text.replace(/。{2,}/g, '。').replace(/，。/g, '。')
}
