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
    finalText:
      '张三今天整体作业完成情况较稳定，数学和英语作业均能按要求完成。数学小数除法部分出现3处错误，相关计算步骤还需要进一步巩固。课堂中有两次与同学交流的情况，提醒后能够及时调整。建议今晚用10分钟重新完成错题，并检查计算步骤。',
  },
  {
    id: 'demo-wangwu',
    name: '王五',
    grade: '六年级',
    generatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    finalText:
      '王五今天能够按计划完成学习任务，课堂配合情况良好。部分知识点的运用还不够熟练，答题时可以进一步注意审题和检查。建议今晚整理今天的易错内容，选择两道同类题重新练习，巩固解题步骤。',
  },
]
