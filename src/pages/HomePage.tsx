import type { ReactNode } from 'react'
import { BookCheck, Check, ChevronRight, FilePenLine, Plus, UserRound, UsersRound } from 'lucide-react'
import { Button } from '../components/Button'
import { demoRecords } from '../data/demo'
import type { SavedFeedbackRecord, StudentProfile } from '../types/feedback'

type HomePageProps = {
  hasDraft: boolean
  records: SavedFeedbackRecord[]
  students: StudentProfile[]
  onCreate: () => void
  onOpenRecord: (record: SavedFeedbackRecord) => void
  onResumeDraft: () => void
  onSelectStudent: (student: StudentProfile) => void
  onExport: () => void
}

export function HomePage({
  hasDraft,
  records,
  students,
  onCreate,
  onOpenRecord,
  onResumeDraft,
  onSelectStudent,
  onExport,
}: HomePageProps) {
  const visibleRecords = (records.length > 0 ? records : students.length === 0 ? demoRecords : []).slice(0, 5)
  const completedToday = new Set(
    records.filter((record) => isToday(record.generatedAt)).map((record) => record.name.trim()),
  )
  const todayCount = completedToday.size
  const progressTotal = Math.max(students.length, todayCount)

  return (
    <div className="min-h-dvh pb-10">
      <section className="px-5 pb-6 pt-10">
        <div className="mb-8">
          <div>
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <BookCheck className="h-6 w-6" />
              </div>
              <h1 className="text-[28px] font-bold leading-none text-slate-950">小辅 AI</h1>
            </div>
            <p className="text-[15px] text-slate-500">让晚托老师少写反馈，多关注学生</p>
            <p className="mt-1 text-xs text-slate-400">AfterClass AI Assistant</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <StatCard
            icon={<UsersRound className="h-6 w-6" />}
            label={progressTotal > 0 ? '今日进度' : '今日已生成'}
            tone="green"
            value={progressTotal > 0 ? `${todayCount}/${progressTotal}` : '0'}
          />
          <StatCard
            icon={<UserRound className="h-6 w-6" />}
            label="常用学生"
            tone="amber"
            value={String(students.length)}
          />
        </div>

        <Button className="mt-7 w-full rounded-[18px] text-base" onClick={onCreate}>
          <Plus className="h-5 w-5" />
          生成今日反馈
        </Button>

        {hasDraft ? (
          <button
            className="mt-3 flex min-h-14 w-full items-center rounded-2xl border border-blue-100 bg-blue-50 px-4 text-left text-blue-800"
            onClick={onResumeDraft}
            type="button"
          >
            <FilePenLine className="mr-3 h-5 w-5 shrink-0" />
            <span className="flex-1">
              <span className="block text-sm font-semibold">继续上次填写</span>
              <span className="mt-0.5 block text-xs text-blue-600">未完成内容已自动保存</span>
            </span>
            <ChevronRight className="h-5 w-5" />
          </button>
        ) : null}
      </section>

      {students.length > 0 ? (
        <section className="mb-7 px-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-950">常用学生</h2>
            <span className="text-xs text-slate-400">点击直接填写</span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {students.map((student) => {
              const isCompleted = completedToday.has(student.name)
              return (
                <button
                  aria-label={`${student.name} · ${student.grade}${isCompleted ? ' · 今日已完成' : ''}`}
                  className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3 text-sm font-medium transition active:bg-slate-50 ${
                    isCompleted
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                  key={student.id}
                  onClick={() => onSelectStudent(student)}
                  type="button"
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
                  {student.name} · {student.grade}
                </button>
              )
            })}
          </div>
        </section>
      ) : null}

      <section className="mx-5 mb-7 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
        <h2 className="text-base font-semibold text-slate-950">晚托工作台合并版</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">已整合每日反馈、AI 润色和发送进度。先导出本机记录，再到工作台的“更多 → 设置”导入。</p>
        <button type="button" className="mt-3 min-h-11 rounded-xl bg-white px-4 text-sm font-semibold text-emerald-800" onClick={onExport}>导出小辅数据 JSON</button>
        <a className="mt-3 block py-2 text-sm font-semibold text-emerald-800 underline" href="https://after-school-desk-20261106.auinn-01.chatgpt.site/">打开晚托工作台</a>
        <p className="mt-1 text-xs leading-5 text-slate-500">原记录仍保留在此浏览器；迁移后不会自动跨设备同步。</p>
      </section>
      <section className="px-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-950">最近记录</h2>
          <span className="text-sm text-slate-400">
            {records.length > 0 ? '保存在本机' : students.length === 0 ? '演示数据' : '本机暂无记录'}
          </span>
        </div>

        <div className="grid gap-3">
          {visibleRecords.map((record) => (
            <RecordCard
              key={record.id}
              record={record}
              onClick={() => onOpenRecord(record)}
            />
          ))}
          {visibleRecords.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-5 py-7 text-center">
              <p className="text-sm font-medium text-slate-600">还没有保存的反馈</p>
              <p className="mt-1 text-xs text-slate-400">从常用学生开始填写，记录会显示在这里</p>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  )
}

type StatCardProps = {
  icon: ReactNode
  label: string
  tone: 'green' | 'amber'
  value: string
}

function StatCard({ icon, label, tone, value }: StatCardProps) {
  const palette =
    tone === 'green'
      ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
      : 'bg-amber-50 text-amber-600 border-amber-100'

  return (
    <div className={`rounded-2xl border p-4 ${palette}`}>
      <div className="mb-4 flex items-center gap-2 text-sm font-medium">
        {icon}
        {label}
      </div>
      <p className="text-[32px] font-bold leading-none text-slate-950">{value}</p>
    </div>
  )
}

function RecordCard({ record, onClick }: { record: SavedFeedbackRecord; onClick: () => void }) {
  return (
    <button
      className="flex min-h-20 w-full items-center rounded-2xl border border-slate-200 bg-white px-4 text-left shadow-sm transition active:bg-slate-50"
      onClick={onClick}
      type="button"
    >
      <Avatar name={record.name} />
      <div className="ml-3 flex-1">
        <p className="font-semibold text-slate-950">
          {record.name} · {record.grade}
        </p>
        <p className="mt-1 text-xs text-slate-400">{formatTime(record.generatedAt)}</p>
      </div>
      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-600">
        已生成
      </span>
      <ChevronRight className="ml-1 h-4 w-4 shrink-0 text-slate-300" />
    </button>
  )
}

function Avatar({ name }: { name: string }) {
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
      <span className="text-sm font-bold">{name.slice(0, 1)}</span>
    </div>
  )
}

function formatTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return '今天'
  }
  const time = `${date.getHours().toString().padStart(2, '0')}:${date
    .getMinutes()
    .toString()
    .padStart(2, '0')}`
  return isToday(value) ? `今天 ${time}` : `${date.getMonth() + 1}月${date.getDate()}日 ${time}`
}

function isToday(value: string) {
  const date = new Date(value)
  const now = new Date()
  return (
    !Number.isNaN(date.getTime()) &&
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  )
}
