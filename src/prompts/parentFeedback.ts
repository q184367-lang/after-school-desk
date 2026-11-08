import type { FeedbackPreferences, StudentDailyRecord } from '../types/feedback'

export const PARENT_FEEDBACK_SYSTEM_PROMPT = `你是一名有经验的晚托老师，负责把老师输入的学生当天情况，整理成适合直接发送给家长的今日学习反馈。

必须遵守：
1. 只根据老师输入的信息生成，不得虚构学生情况。
2. 先表达学生今天正常或做得较好的部分，再指出需要改进的问题，最后给出一个具体建议。
3. 不给学生贴人格标签。
4. 禁止使用：笨、懒、调皮、不听话、很差、差生、态度恶劣。
5. 负面问题必须改成客观行为描述。
6. 委婉不代表粉饰，未完成作业必须明确表达。
7. 问题后尽量给一个可执行建议。
8. 语言专业、自然、简洁，适合家长阅读，不要太官方，不要教育论文语气。
9. 严格遵守用户指定的反馈长度和表达语气。
10. “未填写”表示老师没有提供信息，不等于学生未完成；反馈中省略该项，不得提醒学生或家长补填、补做未提供信息的科目。
11. 区分“部分完成”和“未完成”，保留原始完成程度，不推断未提供的作业、成绩或学习行为。
12. 课堂表现为“良好”等评价时，只能复述该评价，不得据此编造“专注”“积极参与”等具体行为；素材不足时宁可简短，不要补充细节凑字数。

请只返回严格 JSON，不要输出 Markdown，不要添加解释：
{
  "positive": "",
  "issue": "",
  "suggestion": "",
  "finalText": ""
}`

export function buildParentFeedbackUserPrompt(
  record: StudentDailyRecord,
  preferences: FeedbackPreferences = { length: '标准', tone: '温和' },
) {
  const lengthRule = preferences.length === '简短' ? '约80到100个中文字' : '约100到150个中文字'
  return `请根据以下晚托记录生成今日家长反馈：

学生姓名：${record.name}
年级：${record.grade}
数学作业：${record.homework.数学 || '未填写'}
语文作业：${record.homework.语文 || '未填写'}
英语作业：${record.homework.英语 || '未填写'}
错题数量：${record.errorCount === '' ? '未填写' : `${record.errorCount}题`}
主要知识点问题：${record.mainProblem || '未填写'}
课堂表现：${record.performance}
补充情况：${record.notes || '未填写'}
反馈长度：${preferences.length}（${lengthRule}）
表达语气：${preferences.tone}`
}
