import { useState } from "react";
import { Check, Split, X } from "lucide-react";

export interface SplitCandidateView {
  id: string;
  subjectLabel: string;
  rawClause: string;
  candidateMeta?: string;
  candidateText?: string;
}

export function NoteSplitPanel({
  candidates,
  ambiguousClauses,
  onConfirm,
  onCancel,
}: {
  candidates: SplitCandidateView[];
  ambiguousClauses: string[];
  onConfirm: (selectedIds: string[]) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState<string[]>(() =>
    candidates.map((c) => c.id),
  );

  const toggle = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <div className="note-split-panel" role="region" aria-label="文字拆科确认">
      <div className="note-split-head">
        <strong>
          <Split size={14} style={{ verticalAlign: "-2px", marginRight: 5 }} />
          按显式科目词拆科候选（确认后填入）
        </strong>
        <small className="muted">不覆盖已有手填记录</small>
      </div>

      {candidates.length > 0 ? (
        <div className="note-split-list">
          {candidates.map((item) => {
            const checked = selected.includes(item.id);
            return (
              <label
                key={item.id}
                className={`note-split-item ${checked ? "is-checked" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(item.id)}
                />
                <div className="note-split-body">
                  <div className="note-split-meta-row">
                    <span className="split-subject-tag">{item.subjectLabel}</span>
                    {item.candidateMeta && (
                      <span className="split-field-tag">{item.candidateMeta}</span>
                    )}
                  </div>
                  <p className="split-raw-clause">原句：{item.rawClause}</p>
                  {item.candidateText && (
                    <small className="muted">候选详情：{item.candidateText}</small>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      ) : (
        <p className="muted note-split-empty">
          未识别到明确单一科目词（如“语文 / 数学 / 英语”），全部句子将保留在速记框内。
        </p>
      )}

      {ambiguousClauses.length > 0 && (
        <div className="note-split-ambiguous">
          <span>留在速记待确认（含糊 / 未指明单科）：</span>
          <ul>
            {ambiguousClauses.map((clause, i) => (
              <li key={i}>{clause}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="note-split-actions">
        {candidates.length > 0 && (
          <button
            type="button"
            className="primary"
            disabled={selected.length === 0}
            onClick={() => onConfirm(selected)}
          >
            <Check size={14} /> 确认填入各科（{selected.length}）
          </button>
        )}
        <button type="button" className="secondary" onClick={onCancel}>
          <X size={14} /> 取消
        </button>
      </div>
    </div>
  );
}
