import type { PropsWithChildren } from 'react'

export function AppShell({ children }: PropsWithChildren) {
  return (
    <main className="min-h-dvh bg-slate-100 text-slate-950">
      <div className="mx-auto min-h-dvh w-full max-w-[430px] bg-[#fbfcff] shadow-xl shadow-slate-300/40">
        {children}
      </div>
    </main>
  )
}
