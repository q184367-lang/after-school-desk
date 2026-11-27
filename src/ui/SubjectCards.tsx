import { useState } from "react";
import { subjects, noteGroups } from "../feedback-options";
import { homeworkStatuses, type HomeworkStatus } from "../subject-record";
import type { Observation } from "../domain";

const subjectIcons: Record<"chinese" | "math" | "english", string> = {
  chinese: "📖",
  math: "📐",
  english: "🔤",
};

const statusShortLabels: Record<HomeworkStatus, string> = {
  已完成: "已完成",
  基本完成: "基本完成",
  未完成: "未完成",
  没有布置该学科作业: "无作业",
  作业留在学校: "留校",
  作业在学校已上交: "校内已交",
  未核实: "未核实",
};
const oppositePairs = [
  ["朗读较流利", "朗读容易漏字"],
  ["背诵已完成", "背诵仍需练习"],
  ["生字书写准确", "生字易混淆"],
  ["计算较准确", "计算仍有错漏"],
  ["应用题能独立完成", "应用题需要引导"],
  ["单词认读较熟练", "单词认读需巩固"],
  ["单词听写准确", "单词听写需巩固"],
  ["英语背诵已完成", "英语背诵仍需练习"],
];
export function SubjectCards({
  record,
  onChange,
}: {
  record: Observation;
  onChange: (r: Observation) => void;
}) {
  const [expanded, setExpanded] = useState<string[]>([]);
  return (
    <div className="subject-records">
      <nav className="subject-jumps" aria-label="学科快捷定位">
        {subjects.map((s) => (
          <button
            type="button"
            key={s.id}
            onClick={() =>
              document
                .getElementById("subject-" + s.id)
                ?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          >
            <span className="subject-emoji" aria-hidden="true">
              {subjectIcons[s.id]}
            </span>
            {s.name}
          </button>
        ))}
      </nav>
      {subjects.map((s) => {
        const check = record.subjectChecks?.[s.id],
          selected = record.details?.[s.id] || [];
        const options: readonly string[] = noteGroups.find(
          (g) => g.id === s.id,
        )!.options;
        const shown = expanded.includes(s.id) ? options : options.slice(0, 6);
        const update = (
          field: "homeworkStatus" | "learningNote",
          value: string,
        ) =>
          onChange({
            ...record,
            subjectChecks: {
              ...record.subjectChecks,
              [s.id]: {
                ...check,
                learningNote: check?.learningNote || "",
                [field]: field === "learningNote" ? value : value || undefined,
              },
            },
          });
        return (
          <section
            className={`surface subject-record-card subject-theme-${s.id}`}
            id={"subject-" + s.id}
            key={s.id}
          >
            <div className="subject-card-heading">
              <div className="subject-title-wrap">
                <span className="subject-badge-icon" aria-hidden="true">
                  {subjectIcons[s.id]}
                </span>
                <h2>{s.name}</h2>
              </div>
              <span className={check?.homeworkStatus ? "subject-status-chip is-set" : "subject-status-chip"}>
                {check?.homeworkStatus ? statusShortLabels[check.homeworkStatus] : "未记录"}
              </span>
            </div>
            <div className="status-field-group">
              <p className="field-caption">
                作业情况 <small>点选即存，再点清除</small>
              </p>
              <div
                className="choices status-pills"
                role="group"
                aria-label={`${s.name}作业情况`}
              >
                {homeworkStatuses.map((v) => {
                  const active = check?.homeworkStatus === v;
                  return (
                    <button
                      type="button"
                      key={v}
                      title={v}
                      aria-label={`${s.name}${v}`}
                      aria-pressed={active}
                      className={
                        active
                          ? "choice status-pill chosen"
                          : "choice status-pill"
                      }
                      onClick={() => update("homeworkStatus", active ? "" : v)}
                    >
                      {statusShortLabels[v]}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="field-caption">
              常用反馈 <small>可多选，再点撤销</small>
            </p>
            <div className="choices">
              {[...shown, ...selected.filter((v) => !shown.includes(v))]
                .filter((v, i, a) => a.indexOf(v) === i)
                .map((v) => (
                  <button
                    type="button"
                    className={
                      selected.includes(v) ? "choice chosen" : "choice"
                    }
                    aria-pressed={selected.includes(v)}
                    key={v}
                    onClick={() => {
                      const opposite =
                        oppositePairs.find((pair) => pair.includes(v)) || [];
                      const values = selected.includes(v)
                        ? selected.filter((x) => x !== v)
                        : [...selected.filter((x) => !opposite.includes(x)), v];
                      onChange({
                        ...record,
                        subjectChecks: {
                          ...record.subjectChecks,
                          [s.id]: {
                            ...check,
                            learningNote: check?.learningNote || "",
                          },
                        },
                        details: { ...record.details, [s.id]: values },
                      });
                    }}
                  >
                    {v}
                  </button>
                ))}
            </div>
            <button
              type="button"
              className="text-button subject-more"
              onClick={() =>
                setExpanded(
                  expanded.includes(s.id)
                    ? expanded.filter((x) => x !== s.id)
                    : [...expanded, s.id],
                )
              }
            >
              {expanded.includes(s.id) ? "收起反馈选项" : "更多反馈选项"}
            </button>
            {((check?.homeworkStatus === "已完成" && /作业(?:尚未|还没|没有|未)完成/.test(check.learningNote || "")) || (check?.homeworkStatus === "未完成" && /作业(?:已经全部|已全部|全部|已经|已)完成/.test(check.learningNote || ""))) && <p className="subject-conflict" role="status">作业状态与补充文字可能不一致，请核对；原始记录未自动修改。</p>}
          <label className="subject-note-label">
              具体学习情况 <small>选填</small>
              <textarea
                aria-label={`${s.name}具体学习情况`}
                value={check?.learningNote || ""}
                maxLength={1000}
                placeholder={`记录${s.name}今天的一件具体事情，未观察到可留空。`}
                onChange={(e) => update("learningNote", e.target.value)}
              />
            </label>
          </section>
        );
      })}
    </div>
  );
}
