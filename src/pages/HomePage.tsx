import type { ReactNode } from 'react'
import { BookCheck, ChevronRight, Clock3, FilePenLine, FileText, Home, Plus, UserRound, UsersRound } from 'lucide-react'
import { Button } from '../components/Button'
import { demoRecords } from '../data/demo'
import type { SavedFeedbackRecord } from '../types/feedback'

type HomePageProps = {
  hasDraft: boolean
  records: SavedFeedbackRecord[]
  onCreate: () => void
  onOpenRecord: (record: SavedFeedbackRecord) => void
  onResumeDraft: () => void
}

const pendingRecord = {
  name: '李四',
  grade: '四年级',
  status: '待处理',
}

export function HomePage({ hasDraft, records, onCreate, onOpenRecord, onResumeDraft }: HomePageProps) {
  const visibleRecords = records.length > 0 ? records : demoRecords

  return (
    <div className="min-h-dvh pb-24">
      <section className="px-5 pb-6 pt-10">
        <div className="mb-8 flex items-start justify-between">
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
          <button
            aria-label="通知"
            className="mt-1 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm"
            type="button"
          >
            <Clock3 className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <StatCard icon={<UsersRound className="h-6 w-6" />} label="今日学生" tone="green" value="18" />
          <StatCard icon={<FileText className="h-6 w-6" />} label="待生成反馈" tone="amber" value="6" />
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

      <section className="px-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-950">最近记录</h2>
          <span className="text-sm text-slate-400">{records.length > 0 ? '保存在本机' : '演示数据'}</span>
        </div>

        <div className="grid gap-3">
          {visibleRecords.map((record) => (
            <RecordCard
              key={record.id}
              record={record}
              status="今日反馈已生成"
              onClick={() => onOpenRecord(record)}
            />
          ))}
          <div className="flex min-h-20 items-center rounded-2xl border border-slate-200 bg-white px-4 shadow-sm">
            <Avatar name={pendingRecord.name} tone="rose" />
            <div className="ml-3 flex-1">
              <p className="font-semibold text-slate-950">
                {pendingRecord.name} · {pendingRecord.grade}
              </p>
              <p className="mt-1 text-xs text-slate-400">今天 09:15</p>
            </div>
            <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-600">
              {pendingRecord.status}
            </span>
          </div>
        </div>
      </section>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 mx-auto grid min-h-20 max-w-[430px] grid-cols-3 border-t border-slate-100 bg-white/95 px-6 pt-2 backdrop-blur">
        <TabItem active icon={<Home className="h-5 w-5" />} label="首页" />
        <TabItem icon={<FileText className="h-5 w-5" />} label="记录" />
        <TabItem icon={<UserRound className="h-5 w-5" />} label="我的" />
      </nav>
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

function RecordCard({ record, status, onClick }: { record: SavedFeedbackRecord; status: string; onClick: () => void }) {
  return (
    <button
      className="flex min-h-20 w-full items-center rounded-2xl border border-slate-200 bg-white px-4 text-left shadow-sm transition active:bg-slate-50"
      onClick={onClick}
      type="button"
    >
      <Avatar name={record.name} tone="blue" />
      <div className="ml-3 flex-1">
        <p className="font-semibold text-slate-950">
          {record.name} · {record.grade}
        </p>
        <p className="mt-1 text-xs text-slate-400">{formatTime(record.generatedAt)}</p>
      </div>
      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-600">
        {status}
      </span>
      <ChevronRight className="ml-1 h-4 w-4 shrink-0 text-slate-300" />
    </button>
  )
}

function Avatar({ name, tone }: { name: string; tone: 'blue' | 'rose' }) {
  const bg = tone === 'blue' ? 'bg-blue-100 text-blue-700' : 'bg-rose-100 text-rose-700'
  return (
    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${bg}`}>
      <span className="text-sm font-bold">{name.slice(0, 1)}</span>
    </div>
  )
}

function TabItem({ active = false, icon, label }: { active?: boolean; icon: ReactNode; label: string }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-1 text-xs ${active ? 'text-blue-600' : 'text-slate-500'}`}>
      {icon}
      <span>{label}</span>
    </div>
  )
}

function formatTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return '今天'
  }
  return `${date.getHours().toString().padStart(2, '0')}:${date
    .getMinutes()
    .toString()
    .padStart(2, '0')}`
}
