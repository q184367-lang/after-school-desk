import { ArrowRight, Clipboard, Home, RefreshCcw, Save, UserRound } from 'lucide-react'
import { Button } from '../components/Button'
import { Header } from '../components/Header'
import type { ParentFeedbackResponse, StudentDailyRecord } from '../types/feedback'
import { copyText } from '../utils/clipboard'

type ResultPageProps = {
  feedback: ParentFeedbackResponse
  isHistory: boolean
  isGenerating: boolean
  record: StudentDailyRecord
  onBack: () => void
  onCopy: () => void
  onCopyFailure: () => void
  onNext: () => void
  onRegenerate: () => void
  onSave: () => void
}

export function ResultPage({
  feedback,
  isHistory,
  isGenerating,
  record,
  onBack,
  onCopy,
  onCopyFailure,
  onNext,
  onRegenerate,
  onSave,
}: ResultPageProps) {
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

        <article className="select-text rounded-3xl border border-slate-200 bg-white p-5 text-[16px] leading-8 text-slate-800 shadow-sm">
          {feedback.finalText}
        </article>

        <div className="mt-6 grid gap-3">
          <Button className="w-full rounded-[18px] text-base" disabled={isGenerating} onClick={handleCopy}>
            <Clipboard className="h-5 w-5" />
            复制反馈
          </Button>

          {isHistory ? (
            <Button className="w-full" onClick={onBack} variant="secondary">
              <Home className="h-5 w-5" />
              返回首页
            </Button>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Button disabled={isGenerating} onClick={onRegenerate} variant="secondary">
                  <RefreshCcw className={`h-5 w-5 ${isGenerating ? 'animate-spin' : ''}`} />
                  {isGenerating ? '生成中…' : '重新生成'}
                </Button>

                <Button onClick={onSave} variant="secondary">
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
