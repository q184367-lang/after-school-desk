import type { SavedFeedbackRecord, StudentDailyRecord } from '../types/feedback'

export const emptyDailyRecord: StudentDailyRecord = {
  name: '',
  grade: '五年级',
  homework: {
    数学: '',
    语文: '',
    英语: '',
  },
  errorCount: '',
  mainProblem: '',
  performance: '良好',
  notes: '',
}

export const exampleDailyRecord: StudentDailyRecord = {
  name: '张三',
  grade: '五年级',
  homework: {
    数学: '已完成',
    语文: '',
    英语: '已完成',
  },
  errorCount: 3,
  mainProblem: '小数除法',
  performance: '良好',
  notes: '今天讲话两次，提醒后有所改善。',
}

export const demoRecords: SavedFeedbackRecord[] = [
  {
    id: 'demo-zhangsan',
    name: '张三',
    grade: '五年级',
    generatedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    finalText: '今日反馈已生成',
  },
  {
    id: 'demo-wangwu',
    name: '王五',
    grade: '六年级',
    generatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    finalText: '今日反馈已生成',
  },
]
