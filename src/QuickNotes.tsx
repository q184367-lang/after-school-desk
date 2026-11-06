import { useState } from "react";
import { Check, Plus, X, ChevronDown } from "lucide-react";
import type { Observation } from "./domain";
import { noteGroups, subjects, toggleNote } from "./feedback-options";
export function QuickNotes({
  record,
  onChange,
}: {
  record: Observation;
  onChange: (record: Observation) => void;
}) {
  const [customGroup, setCustomGroup] = useState<string | null>(null),
    [draft, setDraft] = useState(""),
    [rateError, setRateError] = useState("");
  const chosen = (group: string) =>
    group === "attitudes"
      ? record.attitudes
      : group === "improvements"
        ? record.improvements
        : record.details?.[group] || [];
  const update = (group: string, values: string[]) =>
    onChange(
      group === "attitudes" || group === "improvements"
        ? { ...record, [group]: values }
        : { ...record, details: { ...record.details, [group]: values } },
    );
  const renderGroup = (group: (typeof noteGroups)[number]) => {
    const values = chosen(group.id);
    const options = [
      ...group.options,
      ...values.filter(
        (v) => !(group.options as readonly string[]).includes(v),
      ),
    ];
    return (
      <div className="expanded-notes">
        <p className="group-hint">{group.hint}</p>
        <div className="choices">
          {options.map((value) => (
            <button
              type="button"
              aria-pressed={values.includes(value)}
              key={value}
              className={values.includes(value) ? "choice chosen" : "choice"}
              onClick={() => update(group.id, toggleNote(values, value))}
            >
              {values.includes(value) && <Check size={12} />} {value}
            </button>
          ))}
          <button
            type="button"
            className="choice custom-choice"
            onClick={() => {
              setCustomGroup(group.id);
              setDraft("");
            }}
          >
            <Plus size={12} />
            自定义
          </button>
        </div>
        {customGroup === group.id && (
          <form
            className="custom-note-form"
            onSubmit={(e) => {
              e.preventDefault();
              const text = draft.trim();
              if (!text) return;
              if (!values.includes(text)) update(group.id, [...values, text]);
              setCustomGroup(null);
              setDraft("");
            }}
          >
            <input
              aria-label={`${group.label}自定义内容`}
              placeholder="记录真实情况，最多80字"
              autoFocus
              maxLength={80}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" className="primary" disabled={!draft.trim()}>
              添加
            </button>
            <button
              type="button"
              aria-label="取消自定义"
              onClick={() => setCustomGroup(null)}
            >
              <X size={15} />
            </button>
          </form>
        )}
      </div>
    );
  };
  return (
    <>
      <section className="accuracy-section" aria-label="各科作业正确率">
        <div className="notes-section-title">
          <b>各科作业正确率</b>
          <span>未填不评价</span>
        </div>
        <p className="group-hint">填写老师核实的百分比，三个科目分别记录。</p>
        <div className="accuracy-grid">
          {subjects.map((subject) => (
            <div className="subject-rate" key={subject.id}>
              <label htmlFor={`rate-${subject.id}`}>
                {subject.name}
                <span className="rate-input">
                  <input
                    id={`rate-${subject.id}`}
                    aria-label={`${subject.name}正确率`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step="any"
                    placeholder="未核实"
                    value={record.accuracy?.[subject.id] ?? ""}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === "") {
                        setRateError("");
                        onChange({
                          ...record,
                          accuracy: { ...record.accuracy, [subject.id]: null },
                        });
                        return;
                      }
                      const rate = Number(value);
                      if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
                        setRateError(
                          "正确率应在0%到100%之间，未保存超出范围的值",
                        );
                        return;
                      }
                      setRateError("");
                      onChange({
                        ...record,
                        accuracy: { ...record.accuracy, [subject.id]: rate },
                      });
                    }}
                  />
                  <small>%</small>
                </span>
              </label>
              <div className="rate-shortcuts">
                {[100, 90, 80, 70].map((rate) => (
                  <button
                    type="button"
                    aria-label={`${subject.name}正确率${rate}%`}
                    aria-pressed={record.accuracy?.[subject.id] === rate}
                    key={rate}
                    onClick={() => {
                      setRateError("");
                      onChange({
                        ...record,
                        accuracy: { ...record.accuracy, [subject.id]: rate },
                      });
                    }}
                  >
                    {rate}%
                  </button>
                ))}
              </div>
              {record.accuracy?.[subject.id] != null && (
                <button
                  type="button"
                  className="clear-rate"
                  aria-label={`清除${subject.name}正确率`}
                  onClick={() => {
                    setRateError("");
                    onChange({
                      ...record,
                      accuracy: { ...record.accuracy, [subject.id]: null },
                    });
                  }}
                >
                  清除
                </button>
              )}
            </div>
          ))}
        </div>
        {rateError && (
          <p role="alert" className="rate-error">
            {rateError}
          </p>
        )}
      </section>
      {noteGroups.slice(0, 2).map((group) => (
        <div className="choice-group" key={group.id}>
          <label>
            {group.label}
            <small>可多选 · 再点可撤销</small>
          </label>
          {renderGroup(group)}
        </div>
      ))}
      <div className="notes-section-title more-title">
        <b>更多具体表现</b>
        <span>按需展开</span>
      </div>
      <div className="more-observations">
        {noteGroups.slice(2).map((group) => {
          const values = chosen(group.id);
          return (
            <details className="observation-group" key={group.id}>
              <summary>
                <span>{group.label}</span>
                {values.length > 0 ? (
                  <span className="selection-count">已选 {values.length}</span>
                ) : (
                  <small>选填</small>
                )}
                <ChevronDown size={14} />
              </summary>
              {values.length > 0 && (
                <div className="selected-preview">{values.join("、")}</div>
              )}
              {renderGroup(group)}
            </details>
          );
        })}
      </div>
    </>
  );
}
