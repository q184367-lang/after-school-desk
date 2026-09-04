import { ChevronLeft } from 'lucide-react'
import { Button } from './Button'

type HeaderProps = {
  title: string
  onBack?: () => void
}

export function Header({ title, onBack }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-center border-b border-slate-100 bg-[#fbfcff]/95 px-4 backdrop-blur">
      {onBack ? (
        <Button
          aria-label="返回"
          className="absolute left-3 h-10 min-h-10 w-10 rounded-full p-0"
          onClick={onBack}
          variant="ghost"
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>
      ) : null}
      <h1 className="text-base font-semibold text-slate-950">{title}</h1>
    </header>
  )
}
