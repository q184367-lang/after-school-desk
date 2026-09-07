import { useState } from 'react'
import { ArrowRight, Clipboard, FilePenLine, RefreshCcw, Save, Trash2, UserRound } from 'lucide-react'
import { Button } from '../components/Button'
import { Header } from '../components/Header'
import type { ParentFeedbackResponse, StudentDailyRecord } from '../types/feedback'
import { copyText } from '../utils/clipboard'

type ResultPageProps = {
  canDelete: boolean
  feedback: ParentFeedbackResponse
  isHistory: boolean
  isGenerating: boolean
  record: StudentDailyRecord
  onBack: () => void
  onCopy: () => void
  onCopyFailure: () => void
  onDelete: () => void
  onEditDetails: () => void
  onFeedbackChange: (value: string) => void
  onNext: () => void
  onRegenerate: () => void
  onSave: () => void
}

export function ResultPage({
  canDelete,
  feedback,
  isHistory,
  isGenerating,
  record,
  onBack,
  onCopy,
  onCopyFailure,
  onDelete,
  onEditDetails,
  onFeedbackChange,
  onNext,
  onRegenerate,
  onSave,
}: ResultPageProps) {
  const [deleteArmed, setDeleteArmed] = useState(false)
  const hasText = feedback.finalText.trim().length > 0

  async function handleCopy() {
    const copied = await copyText(feedback.finalText)
    if (copied) {
      onCopy()
    } else {
      onCopyFailure()
    }
  }

  return (
    <div className="min-h-dvh pb-8">
      <Header title="今日学习反馈" onBack={onBack} />

      <section className="px-5 py-5">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-700">
            <UserRound className="h-6 w-6" />
          </div>
          <div>
            <p className="text-lg font-bold text-slate-950">
              {record.name} · {record.grade}
            </p>
            <p className="mt-1 text-xs text-slate-400">今日学习反馈</p>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <label className="text-sm font-semibold text-slate-800" htmlFor="feedback-content">
              反馈内容
            </label>
            <span className="text-xs text-slate-400">可修改 · {feedback.finalText.length}/320</span>
          </div>
          <textarea
            aria-label="反馈内容"
            className="min-h-56 w-full resize-none bg-transparent text-base leading-8 text-slate-800 outline-none"
            id="feedback-content"
            maxLength={320}
            onChange={(event) => onFeedbackChange(event.target.value)}
            value={feedback.finalText}
          />
        </div>

        <div className="mt-6 grid gap-3">
          <Button className="w-full rounded-[18px] text-base" disabled={isGenerating || !hasText} onClick={handleCopy}>
            <Clipboard className="h-5 w-5" />
            复制反馈
          </Button>

          {isHistory ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Button disabled={!hasText} onClick={onSave} variant="secondary">
                  <Save className="h-5 w-5" />
                  {canDelete ? '保存修改' : '保存到本机'}
                </Button>
                <Button onClick={onEditDetails} variant="secondary">
                  <FilePenLine className="h-5 w-5" />
                  修改学生情况
                </Button>
              </div>
              {canDelete ? (
                <Button
                  className="w-full"
                  onClick={() => (deleteArmed ? onDelete() : setDeleteArmed(true))}
                  variant={deleteArmed ? 'danger' : 'ghost'}
                >
                  <Trash2 className="h-5 w-5" />
                  {deleteArmed ? '确认删除这条记录' : '删除记录'}
                </Button>
              ) : null}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Button disabled={isGenerating} onClick={onRegenerate} variant="secondary">
                  <RefreshCcw className={`h-5 w-5 ${isGenerating ? 'animate-spin' : ''}`} />
                  {isGenerating ? '生成中…' : '重新生成'}
                </Button>

                <Button disabled={!hasText} onClick={onSave} variant="secondary">
                  <Save className="h-5 w-5" />
                  保存记录
                </Button>
              </div>

              <Button className="w-full" disabled={isGenerating} onClick={onNext} variant="secondary">
                保存并继续下一位
                <ArrowRight className="h-5 w-5" />
              </Button>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
