import type { ButtonHTMLAttributes, PropsWithChildren } from 'react'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

type ButtonProps = PropsWithChildren<
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant
  }
>

export function Button({ children, className = '', variant = 'primary', ...props }: ButtonProps) {
  const variants: Record<ButtonVariant, string> = {
    primary:
      'bg-blue-600 text-white shadow-lg shadow-blue-600/20 active:bg-blue-700 disabled:bg-blue-300',
    secondary:
      'border border-slate-200 bg-white text-slate-700 shadow-sm active:bg-slate-50 disabled:text-slate-400',
    ghost: 'bg-transparent text-slate-600 active:bg-slate-100 disabled:text-slate-400',
    danger:
      'border border-red-200 bg-red-50 text-red-700 shadow-sm active:bg-red-100 disabled:text-red-300',
  }

  return (
    <button
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-[15px] font-semibold transition disabled:cursor-not-allowed ${variants[variant]} ${className}`}
      type="button"
      {...props}
    >
      {children}
    </button>
  )
}
