import { useEffect, useState } from "react";
import { Wand2 } from "lucide-react";
import { splitDraftSegments } from "../refine-proposal";

const QUICK_REFINES = [
  "再亲切一点",
  "再精简一点",
  "去掉感叹号",
  "更偏专业",
] as const;

export interface RefineBarProps {
  disabled?: boolean;
  busy?: boolean;
  draftText?: string;
  onRefine: (instruction: string, targetSegmentIndex?: number) => void;
}

export function RefineBar({
  disabled,
  busy,
  draftText = "",
  onRefine,
}: RefineBarProps) {
  const [text, setText] = useState("");
  const segments = splitDraftSegments(draftText);
  const [scope, setScope] = useState<string>("all");

  useEffect(() => {
    if (scope !== "all" && Number(scope) >= segments.length) {
      setScope("all");
    }
  }, [segments.length, scope]);

  const submit = (instruction: string) => {
    const clean = instruction.trim();
    if (!clean || disabled || busy) return;
    const targetSegmentIndex = scope === "all" ? undefined : Number(scope);
    onRefine(clean, targetSegmentIndex);
    setText("");
  };

  return (
    <div className="refine-bar">
      {segments.length > 1 && (
        <div className="refine-scope-row" role="group" aria-label="精修作用范围">
          <span className="muted">精修句段：</span>
          <button
            type="button"
            className={`refine-chip ${scope === "all" ? "is-selected" : ""}`}
            disabled={disabled || busy}
            onClick={() => setScope("all")}
          >
            全文
          </button>
          {segments.map((_, idx) => (
            <button
              key={idx}
              type="button"
              className={`refine-chip ${scope === String(idx) ? "is-selected" : ""}`}
              disabled={disabled || busy}
              onClick={() => setScope(String(idx))}
            >
              第 {idx + 1} 段
            </button>
          ))}
        </div>
      )}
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
          placeholder="只提改法，先看差异再应用，如：第2段再精简、去掉感叹号…"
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
          生成提案
        </button>
      </div>
    </div>
  );
}
