export type Grade =
  | '一年级'
  | '二年级'
  | '三年级'
  | '四年级'
  | '五年级'
  | '六年级'

export type HomeworkStatus = '已完成' | '部分完成' | '未完成' | ''

export type ClassPerformance = '优秀' | '良好' | '一般' | '需关注'

export type Subject = '数学' | '语文' | '英语'

export type FeedbackLength = '简短' | '标准'

export type FeedbackTone = '温和' | '客观'

export type FeedbackPreferences = {
  length: FeedbackLength
  tone: FeedbackTone
}

export type StudentDailyInput = {
  name: string
  grade: Grade
  homework: Record<Subject, HomeworkStatus>
  errorCount: number | ''
  mainProblem: string
  performance: ClassPerformance
  notes: string
}

export type StudentDailyRecord = StudentDailyInput & {
  id?: string
  generatedAt?: string
  finalText?: string
}

export type ParentFeedbackResponse = {
  positive: string
  issue: string
  suggestion: string
  finalText: string
  source?: 'ai' | 'fallback'
  model?: 'qwen-flash' | 'qwen-plus'
  usage?: { inputTokens: number; outputTokens: number; totalTokens: number }
  fallbackReason?: string
}

export type SavedFeedbackRecord = {
  source?: ParentFeedbackResponse['source']
  model?: ParentFeedbackResponse['model']
  id: string
  name: string
  grade: Grade
  generatedAt: string
  finalText: string
  details?: StudentDailyInput
}

export type StudentProfile = {
  id: string
  name: string
  grade: Grade
  updatedAt: string
}
