import { useState } from "react";
import type { Observation, SubjectCheck } from "./domain";
import {
  subjects,
  inspectionOptions,
  correctionOptions,
  type SubjectId,
} from "./feedback-options";
export function selectSubjectCheck(
  record: Observation,
  subject: SubjectId,
  field: keyof SubjectCheck,
  value: string,
): Observation {
  const previous = record.subjectChecks?.[subject] || {},
    next = {
      ...previous,
      [field]: previous[field] === value ? undefined : value,
    } as SubjectCheck;
  if (field === "inspection" && next.inspection) {
    if (
      next.inspection === "尚未检查" &&
      next.correction &&
      next.correction !== "未核实"
    )
      delete next.correction;
    if (
      ["全部正确", "尚未检查"].includes(next.inspection) &&
      next.correction &&
      ["已订正", "部分待订正"].includes(next.correction)
    )
      delete next.correction;
    if (
      ["少量错题", "错题较多"].includes(next.inspection) &&
      next.correction === "无需订正"
    )
      delete next.correction;
  }
  if (field === "correction" && next.correction) {
    if (next.correction !== "未核实" && next.inspection === "尚未检查")
      delete next.inspection;
    if (
      next.correction === "无需订正" &&
      next.inspection &&
      ["少量错题", "错题较多"].includes(next.inspection)
    )
      delete next.inspection;
    if (
      ["已订正", "部分待订正"].includes(next.correction) &&
      next.inspection &&
      ["全部正确", "尚未检查"].includes(next.inspection)
    )
      delete next.inspection;
  }
  return {
    ...record,
    subjectChecks: { ...record.subjectChecks, [subject]: next },
  };
}
export function SubjectChecks({
  record,
  onChange,
}: {
  record: Observation;
  onChange: (record: Observation) => void;
}) {
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const update = (
    subject: SubjectId,
    field: keyof SubjectCheck,
    value: string,
  ) => {
    const previous = record.subjectChecks?.[subject],
      next = selectSubjectCheck(record, subject, field, value),
      other = field === "inspection" ? "correction" : "inspection";
    setNotice(
      previous?.[other] && !next.subjectChecks?.[subject]?.[other]
        ? "已清除不匹配的另一项，请按实际情况重新选择。"
        : "",
    );
    onChange(next);
  };
  const rateCount = subjects.filter(
    (s) => record.accuracy?.[s.id] != null,
  ).length;
  return (
    <section className="subject-checks-section" aria-label="各科作业检查情况">
      <div className="notes-section-title">
        <b>各科作业检查情况</b>
        <span>未选不评价</span>
      </div>
      <p className="group-hint">检查情况与订正进度分别选择，再点一次可撤销。</p>
      <div className="subject-check-list">
        {subjects.map((subject) => (
          <div className="subject-check-card" key={subject.id}>
            <h4>{subject.name}</h4>
            {(
              [
                {
                  field: "inspection",
                  label: "检查情况",
                  options: inspectionOptions,
                },
                {
                  field: "correction",
                  label: "订正情况",
                  options: correctionOptions,
                },
              ] as const
            ).map((group) => (
              <div className="subject-check-row" key={group.field}>
                <span>{group.label}</span>
                <div className="choices">
                  {group.options.map((value) => (
                    <button
                      type="button"
                      className={
                        record.subjectChecks?.[subject.id]?.[group.field] ===
                        value
                          ? "choice chosen"
                          : "choice"
                      }
                      aria-label={`${subject.name}${group.label}：${value}`}
                      aria-pressed={
                        record.subjectChecks?.[subject.id]?.[group.field] ===
                        value
                      }
                      key={value}
                      onClick={() => update(subject.id, group.field, value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      {notice && (
        <p className="group-hint check-notice" role="status">
          {notice}
        </p>
      )}
      <details className="rate-details">
        <summary>
          详细记录：具体百分比（选填）
          {rateCount > 0 && <span>已记录 {rateCount} 科</span>}
        </summary>
        <p className="group-hint">
          仅在确实统计过时填写。选择检查情况后，文案优先用文字描述，原百分比仍保留。
        </p>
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
                      const text = e.target.value,
                        rate = text === "" ? null : Number(text);
                      if (
                        rate !== null &&
                        (!Number.isFinite(rate) || rate < 0 || rate > 100)
                      ) {
                        setError("正确率应在0%到100%之间，未保存超出范围的值");
                        return;
                      }
                      setError("");
                      onChange({
                        ...record,
                        accuracy: { ...record.accuracy, [subject.id]: rate },
                      });
                    }}
                  />
                  <small>%</small>
                </span>
              </label>
              {record.accuracy?.[subject.id] != null && (
                <button
                  type="button"
                  className="clear-rate"
                  aria-label={`清除${subject.name}正确率`}
                  onClick={() => {
                    setError("");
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
        {error && (
          <p role="alert" className="rate-error">
            {error}
          </p>
        )}
      </details>
    </section>
  );
}
