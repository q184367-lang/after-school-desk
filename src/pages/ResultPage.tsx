import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Clipboard, FilePenLine, House, RefreshCcw, Save, Share2, Trash2, UserRound } from 'lucide-react'
import { Button } from '../components/Button'
import { Header } from '../components/Header'
import type { ParentFeedbackResponse, StudentDailyRecord } from '../types/feedback'
import { copyText } from '../utils/clipboard'
import { shareFeedback, type ShareResult } from '../utils/share'

type ResultPageProps = {
  canDelete: boolean
  feedback: ParentFeedbackResponse
  isHistory: boolean
  isGenerating: boolean
  isSaved: boolean
  record: StudentDailyRecord
  onBack: () => void
  onCopy: () => void
  onCopyFailure: () => void
  onDelete: () => void
  onEditDetails: () => void
  onFeedbackChange: (value: string) => void
  onHome: () => void
  onNext: () => void
  onRegenerate: () => void
  onSave: () => void
  onShareResult: (result: ShareResult) => void
}

export function ResultPage({
  canDelete,
  feedback,
  isHistory,
  isGenerating,
  isSaved,
  record,
  onBack,
  onCopy,
  onCopyFailure,
  onDelete,
  onEditDetails,
  onFeedbackChange,
  onHome,
  onNext,
  onRegenerate,
  onSave,
  onShareResult,
}: ResultPageProps) {
  const [deleteArmed, setDeleteArmed] = useState(false)
  const feedbackRef = useRef<HTMLTextAreaElement>(null)
  const hasText = feedback.finalText.trim().length > 0

  useEffect(() => {
    const textarea = feedbackRef.current
    if (!textarea) {
      return
    }
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.max(224, textarea.scrollHeight)}px`
  }, [feedback.finalText])

  async function handleCopy() {
    const copied = await copyText(feedback.finalText)
    if (copied) {
      onCopy()
    } else {
      onCopyFailure()
    }
  }

  async function handleShare() {
    onShareResult(await shareFeedback(record.name, feedback.finalText))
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
            {feedback.source === 'fallback' ? (
              <p className="mt-1 text-xs text-amber-600">模板生成 · {feedback.fallbackReason || '本地模板'} · 可正常编辑和保存</p>
            ) : null}
            {feedback.source === 'ai' && feedback.model ? (
              <p className="mt-1 text-xs text-emerald-700">{feedback.model === 'qwen-plus' ? 'Qwen Plus · 备用模型' : 'Qwen Flash · 主模型'}</p>
            ) : null}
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
            ref={feedbackRef}
            value={feedback.finalText}
          />
        </div>

        <div className="mt-6 grid gap-3">
          <Button
            className="w-full rounded-[18px] text-base"
            disabled={isGenerating || !hasText}
            onClick={handleShare}
          >
            <Share2 className="h-5 w-5" />
            分享给家长
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button
              disabled={isGenerating || !hasText}
              onClick={handleCopy}
              variant="secondary"
            >
              <Clipboard className="h-5 w-5" />
              复制反馈
            </Button>
            <Button disabled={!hasText || isSaved} onClick={onSave} variant="secondary">
              {isSaved ? <Check className="h-5 w-5" /> : <Save className="h-5 w-5" />}
              {isSaved ? '已保存' : '保存记录'}
            </Button>
          </div>

          {isHistory ? (
            <>
              <Button onClick={onEditDetails} variant="secondary">
                <FilePenLine className="h-5 w-5" />
                修改学生情况
              </Button>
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
              <Button disabled={isGenerating} onClick={onRegenerate} variant="secondary">
                <RefreshCcw className={`h-5 w-5 ${isGenerating ? 'animate-spin' : ''}`} />
                {isGenerating ? '生成中…' : '重新生成'}
              </Button>

              <Button className="w-full" disabled={isGenerating} onClick={onNext} variant="secondary">
                保存并继续下一位
                <ArrowRight className="h-5 w-5" />
              </Button>

              <Button className="w-full" disabled={isGenerating || !hasText} onClick={onHome} variant="ghost">
                <House className="h-5 w-5" />
                保存并返回首页
              </Button>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
