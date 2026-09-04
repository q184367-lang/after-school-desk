import { CheckCircle2, X } from 'lucide-react'

type ToastProps = {
  message: string
  onClose: () => void
}

export function Toast({ message, onClose }: ToastProps) {
  return (
    <div className="fixed inset-x-0 bottom-5 z-50 mx-auto flex w-[min(398px,calc(100%-32px))] items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 shadow-lg shadow-emerald-900/10">
      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
      <span className="flex-1">{message}</span>
      <button aria-label="关闭提示" className="rounded-full p-1 text-emerald-700" onClick={onClose}>
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
