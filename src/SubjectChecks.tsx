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
  const [notice, setNotice] = useState("");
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
    </section>
  );
}
