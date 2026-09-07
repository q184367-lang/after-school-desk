import { useEffect, useState } from 'react'
import type { Dispatch, FocusEvent, SetStateAction } from 'react'
import { BookOpen, Sparkles, UserRound, WandSparkles } from 'lucide-react'
import { Button } from '../components/Button'
import { Header } from '../components/Header'
import { SegmentedChoice } from '../components/SegmentedChoice'
import { FieldShell, TextArea, TextField } from '../components/TextField'
import { exampleDailyRecord } from '../data/demo'
import type {
  ClassPerformance,
  FeedbackPreferences,
  Grade,
  HomeworkStatus,
  StudentDailyRecord,
  Subject,
} from '../types/feedback'

type InputPageProps = {
  error: string
  isGenerating: boolean
  preferences: FeedbackPreferences
  record: StudentDailyRecord
  recentStudents: Array<{ name: string; grade: Grade }>
  setRecord: Dispatch<SetStateAction<StudentDailyRecord>>
  setPreferences: Dispatch<SetStateAction<FeedbackPreferences>>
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
const commonProblems = ['计算粗心', '审题不清', '小数除法', '单词掌握不牢']
const commonNotes = ['提醒后有所改善', '能够主动订正', '完成效率有待提高']

export function InputPage({
  error,
  isGenerating,
  preferences,
  record,
  recentStudents,
  setRecord,
  setPreferences,
  onBack,
  onGenerate,
}: InputPageProps) {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) {
      return
    }

    const updateKeyboardState = () => {
      setIsKeyboardOpen(window.innerHeight - viewport.height > 140)
    }
    viewport.addEventListener('resize', updateKeyboardState)
    return () => viewport.removeEventListener('resize', updateKeyboardState)
  }, [])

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

  function appendNote(value: string) {
    if (record.notes.includes(value)) {
      return
    }

    const prefix = record.notes.trim()
    update('notes', `${prefix}${prefix ? '；' : ''}${value}。`)
  }

  function handleFieldFocus(event: FocusEvent<HTMLElement>) {
    window.setTimeout(() => event.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' }), 180)
  }

  function handleGenerate() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    onGenerate(record)
  }

  return (
    <div className="min-h-dvh pb-36">
      <Header title="今日学生反馈" onBack={onBack} />

      <section className="grid gap-5 px-5 py-5">
        <FieldShell label="学生姓名">
          <TextField
            autoComplete="off"
            enterKeyHint="next"
            maxLength={20}
            onChange={(event) => update('name', event.target.value)}
            onFocus={handleFieldFocus}
            placeholder="请输入学生姓名"
            value={record.name}
          />
        </FieldShell>

        {recentStudents.length > 0 ? (
          <div className="-mt-2">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <UserRound className="h-3.5 w-3.5" />
              最近学生
            </div>
            <div className="flex flex-wrap gap-2">
              {recentStudents.map((student) => (
                <button
                  className="min-h-9 rounded-full border border-slate-200 bg-white px-3 text-sm text-slate-700 transition active:bg-slate-50"
                  key={`${student.name}-${student.grade}`}
                  onClick={() =>
                    setRecord((current) => ({ ...current, name: student.name, grade: student.grade }))
                  }
                  type="button"
                >
                  {student.name} · {student.grade}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <FieldShell label="年级">
          <select
            className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base text-slate-950 outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
            onChange={(event) => update('grade', event.target.value as Grade)}
            onFocus={handleFieldFocus}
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
              max={999}
              min={0}
              onChange={(event) => {
                const value = event.target.value
                update('errorCount', value === '' ? '' : Math.max(0, Number(value)))
              }}
              onFocus={handleFieldFocus}
              placeholder="3"
              type="number"
              value={record.errorCount}
            />
          </FieldShell>
          <FieldShell label="主要问题">
            <TextField
              maxLength={60}
              onChange={(event) => update('mainProblem', event.target.value)}
              onFocus={handleFieldFocus}
              placeholder="小数除法"
              value={record.mainProblem}
            />
          </FieldShell>
        </div>

        <QuickChoices
          label="常用问题"
          options={commonProblems}
          selected={record.mainProblem}
          onChoose={(value) => update('mainProblem', value)}
        />

        <section className="grid gap-2">
          <h2 className="text-sm font-semibold text-slate-800">课堂表现</h2>
          <SegmentedChoice
            options={performanceOptions}
            value={record.performance}
            onChange={(value) => update('performance', value)}
            tone="blue"
          />
        </section>

        <section className="grid gap-3">
          <h2 className="text-sm font-semibold text-slate-800">反馈偏好</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <span className="text-xs font-medium text-slate-500">内容长度</span>
              <SegmentedChoice
                options={[
                  { value: '简短', label: '简短' },
                  { value: '标准', label: '标准' },
                ]}
                value={preferences.length}
                onChange={(length) => setPreferences((current) => ({ ...current, length }))}
                tone="blue"
              />
            </div>
            <div className="grid gap-2">
              <span className="text-xs font-medium text-slate-500">表达语气</span>
              <SegmentedChoice
                options={[
                  { value: '温和', label: '温和' },
                  { value: '客观', label: '客观' },
                ]}
                value={preferences.tone}
                onChange={(tone) => setPreferences((current) => ({ ...current, tone }))}
                tone="blue"
              />
            </div>
          </div>
        </section>

        <FieldShell label="补充情况">
          <TextArea
            enterKeyHint="done"
            maxLength={300}
            onChange={(event) => update('notes', event.target.value)}
            onFocus={handleFieldFocus}
            placeholder="今天讲话两次，提醒后有所改善。"
            value={record.notes}
          />
        </FieldShell>

        <QuickChoices label="快捷补充" options={commonNotes} onChoose={appendNote} />

        {error ? (
          <div className="rounded-2xl border border-orange-100 bg-orange-50 px-4 py-3 text-sm text-orange-700">
            {error}
          </div>
        ) : null}
      </section>

      <div
        className={`safe-bottom fixed inset-x-0 bottom-0 mx-auto max-w-[430px] border-t border-slate-100 bg-white/95 px-5 pt-3 backdrop-blur ${
          isKeyboardOpen ? 'pointer-events-none translate-y-full opacity-0' : 'translate-y-0 opacity-100'
        } transition duration-200`}
      >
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
          <Button disabled={isGenerating} onClick={handleGenerate}>
            <Sparkles className="h-4 w-4" />
            AI 生成家长反馈
          </Button>
        </div>
      </div>
    </div>
  )
}

function QuickChoices({
  label,
  options,
  selected,
  onChoose,
}: {
  label: string
  options: string[]
  selected?: string
  onChoose: (value: string) => void
}) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <WandSparkles className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            className={`min-h-9 rounded-full border px-3 text-sm transition ${
              selected === option
                ? 'border-blue-300 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-600 active:bg-slate-50'
            }`}
            key={option}
            onClick={() => onChoose(option)}
            type="button"
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  )
}
