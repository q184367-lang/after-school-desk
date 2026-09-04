import type { Dispatch, SetStateAction } from 'react'
import { BookOpen, Sparkles } from 'lucide-react'
import { Button } from '../components/Button'
import { Header } from '../components/Header'
import { SegmentedChoice } from '../components/SegmentedChoice'
import { FieldShell, TextArea, TextField } from '../components/TextField'
import { exampleDailyRecord } from '../data/demo'
import type {
  ClassPerformance,
  Grade,
  HomeworkStatus,
  StudentDailyRecord,
  Subject,
} from '../types/feedback'

type InputPageProps = {
  error: string
  isGenerating: boolean
  record: StudentDailyRecord
  setRecord: Dispatch<SetStateAction<StudentDailyRecord>>
  onBack: () => void
  onGenerate: (record: StudentDailyRecord) => void
}

const grades: Grade[] = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级']
const subjects: Subject[] = ['数学', '语文', '英语']
const homeworkOptions: { value: HomeworkStatus; label: string }[] = [
  { value: '已完成', label: '已完成' },
  { value: '部分完成', label: '部分完成' },
  { value: '未完成', label: '未完成' },
]
const performanceOptions: { value: ClassPerformance; label: string }[] = [
  { value: '优秀', label: '优秀' },
  { value: '良好', label: '良好' },
  { value: '一般', label: '一般' },
  { value: '需关注', label: '需关注' },
]

export function InputPage({
  error,
  isGenerating,
  record,
  setRecord,
  onBack,
  onGenerate,
}: InputPageProps) {
  function update<K extends keyof StudentDailyRecord>(key: K, value: StudentDailyRecord[K]) {
    setRecord((current) => ({ ...current, [key]: value }))
  }

  function updateHomework(subject: Subject, value: HomeworkStatus) {
    setRecord((current) => ({
      ...current,
      homework: {
        ...current.homework,
        [subject]: value,
      },
    }))
  }

  return (
    <div className="min-h-dvh pb-28">
      <Header title="今日学生反馈" onBack={onBack} />

      <section className="grid gap-5 px-5 py-5">
        <FieldShell label="学生姓名">
          <TextField
            autoComplete="off"
            onChange={(event) => update('name', event.target.value)}
            placeholder="请输入学生姓名"
            value={record.name}
          />
        </FieldShell>

        <FieldShell label="年级">
          <select
            className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] text-slate-950 outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
            onChange={(event) => update('grade', event.target.value as Grade)}
            value={record.grade}
          >
            {grades.map((grade) => (
              <option key={grade} value={grade}>
                {grade}
              </option>
            ))}
          </select>
        </FieldShell>

        <section className="grid gap-3">
          <h2 className="text-sm font-semibold text-slate-800">作业情况</h2>
          {subjects.map((subject) => (
            <div className="grid grid-cols-[44px_1fr] items-center gap-3" key={subject}>
              <span className="text-sm font-medium text-slate-700">{subject}</span>
              <SegmentedChoice
                options={homeworkOptions}
                value={record.homework[subject]}
                onChange={(value) => updateHomework(subject, value)}
              />
            </div>
          ))}
        </section>

        <div className="grid grid-cols-[1fr_1.4fr] gap-3">
          <FieldShell label="错题数量">
            <TextField
              inputMode="numeric"
              min={0}
              onChange={(event) => {
                const value = event.target.value
                update('errorCount', value === '' ? '' : Math.max(0, Number(value)))
              }}
              placeholder="3"
              type="number"
              value={record.errorCount}
            />
          </FieldShell>
          <FieldShell label="主要问题">
            <TextField
              onChange={(event) => update('mainProblem', event.target.value)}
              placeholder="小数除法"
              value={record.mainProblem}
            />
          </FieldShell>
        </div>

        <section className="grid gap-2">
          <h2 className="text-sm font-semibold text-slate-800">课堂表现</h2>
          <SegmentedChoice
            options={performanceOptions}
            value={record.performance}
            onChange={(value) => update('performance', value)}
            tone="blue"
          />
        </section>

        <FieldShell label="补充情况">
          <TextArea
            onChange={(event) => update('notes', event.target.value)}
            placeholder="今天讲话两次，提醒后有所改善。"
            value={record.notes}
          />
        </FieldShell>

        {error ? (
          <div className="rounded-2xl border border-orange-100 bg-orange-50 px-4 py-3 text-sm text-orange-700">
            {error}
          </div>
        ) : null}
      </section>

      <div className="fixed inset-x-0 bottom-0 mx-auto max-w-[430px] border-t border-slate-100 bg-white/95 px-5 pb-5 pt-3 backdrop-blur">
        {isGenerating ? (
          <div className="mb-3 rounded-2xl bg-blue-50 px-4 py-3 text-center text-sm font-medium text-blue-700">
            正在整理今日学习情况……
          </div>
        ) : null}
        <div className="grid grid-cols-[0.86fr_1.6fr] gap-3">
          <Button
            disabled={isGenerating}
            onClick={() => setRecord({ ...exampleDailyRecord })}
            variant="secondary"
          >
            <BookOpen className="h-4 w-4" />
            使用示例
          </Button>
          <Button disabled={isGenerating} onClick={() => onGenerate(record)}>
            <Sparkles className="h-4 w-4" />
            AI 生成家长反馈
          </Button>
        </div>
      </div>
    </div>
  )
}
