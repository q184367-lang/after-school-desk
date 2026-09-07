import { ChevronLeft } from 'lucide-react'
import { Button } from './Button'

type HeaderProps = {
  title: string
  onBack?: () => void
}

export function Header({ title, onBack }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-center border-b border-slate-100 bg-[#fbfcff]/95 px-4 backdrop-blur">
      {onBack ? (
        <Button
          aria-label="返回"
          className="absolute left-2 h-12 min-h-12 w-12 rounded-full p-0 text-slate-800"
          onClick={onBack}
          title="返回上一页"
          variant="ghost"
        >
          <ChevronLeft className="h-7 w-7" strokeWidth={2.5} />
        </Button>
      ) : null}
      <h1 className="text-base font-semibold text-slate-950">{title}</h1>
    </header>
  )
}
