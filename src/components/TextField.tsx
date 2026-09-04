import type { InputHTMLAttributes, PropsWithChildren, TextareaHTMLAttributes } from 'react'

type FieldShellProps = PropsWithChildren<{
  label: string
}>

export function FieldShell({ children, label }: FieldShellProps) {
  return (
    <label className="grid gap-2">
      <span className="text-sm font-semibold text-slate-800">{label}</span>
      {children}
    </label>
  )
}

export function TextField(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
      {...props}
    />
  )
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className="min-h-24 w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-3 text-[15px] text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
      {...props}
    />
  )
}
