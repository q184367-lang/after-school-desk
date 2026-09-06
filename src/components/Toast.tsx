import { AlertCircle, CheckCircle2, X } from 'lucide-react'

type ToastProps = {
  message: string
  onClose: () => void
  tone?: 'success' | 'warning'
}

export function Toast({ message, onClose, tone = 'success' }: ToastProps) {
  const palette =
    tone === 'success'
      ? 'border-emerald-100 bg-emerald-50 text-emerald-900 shadow-emerald-900/10'
      : 'border-amber-100 bg-amber-50 text-amber-900 shadow-amber-900/10'
  const icon =
    tone === 'success' ? (
      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
    ) : (
      <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
    )

  return (
    <div className={`safe-toast fixed inset-x-0 z-50 mx-auto flex w-[min(398px,calc(100%-32px))] items-center gap-3 rounded-2xl border px-4 py-3 text-sm shadow-lg ${palette}`}>
      {icon}
      <span className="flex-1">{message}</span>
      <button aria-label="关闭提示" className="rounded-full p-1" onClick={onClose}>
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
