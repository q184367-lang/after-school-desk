type Option<T extends string> = {
  value: T
  label: string
}

type SegmentedChoiceProps<T extends string> = {
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
  tone?: 'blue' | 'green'
}

export function SegmentedChoice<T extends string>({
  options,
  value,
  onChange,
  tone = 'green',
}: SegmentedChoiceProps<T>) {
  const active =
    tone === 'green'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
      : 'border-blue-300 bg-blue-50 text-blue-700'

  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option) => (
        <button
          className={`min-h-10 rounded-xl border px-2 text-sm transition ${
            option.value === value ? active : 'border-slate-200 bg-white text-slate-600'
          }`}
          key={option.value}
          onClick={() => onChange(option.value)}
          type="button"
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
