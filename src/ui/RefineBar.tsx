import { useState } from "react";
import { Wand2 } from "lucide-react";

const QUICK_REFINES = [
  "再亲切一点",
  "再精简一点",
  "更偏鼓励",
  "换个开头",
] as const;

export interface RefineBarProps {
  disabled?: boolean;
  busy?: boolean;
  onRefine: (instruction: string) => void;
}

export function RefineBar({ disabled, busy, onRefine }: RefineBarProps) {
  const [text, setText] = useState("");

  const submit = (instruction: string) => {
    const clean = instruction.trim();
    if (!clean || disabled || busy) return;
    onRefine(clean);
    setText("");
  };

  return (
    <div className="refine-bar">
      <div className="refine-chips" role="group" aria-label="快捷精修指令">
        {QUICK_REFINES.map((chip) => (
          <button
            key={chip}
            type="button"
            className="refine-chip"
            disabled={disabled || busy}
            onClick={() => submit(chip)}
          >
            {chip}
          </button>
        ))}
      </div>
      <div className="refine-input-row">
        <input
          type="text"
          aria-label="一句话精修指令"
          maxLength={200}
          disabled={disabled || busy}
          value={text}
          placeholder="一句话精修，如：第二段再精简点、语气更温和…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit(text);
            }
          }}
        />
        <button
          type="button"
          className="refine-submit"
          disabled={disabled || busy || !text.trim()}
          onClick={() => submit(text)}
        >
          <Wand2 size={14} />
          精修
        </button>
      </div>
    </div>
  );
}
