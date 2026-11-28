import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { subjects, noteGroups } from "../feedback-options";
import { homeworkStatuses, type HomeworkStatus } from "../subject-record";
import type { Observation } from "../domain";
import { appendVoiceTranscript } from "../voice-input";
import { VoiceMicButton } from "./VoiceMicButton";

type SubjectId = "chinese" | "math" | "english";

const subjectBadgeChar: Record<SubjectId, string> = {
  chinese: "语",
  math: "数",
  english: "英",
};

const PRIMARY_STATUSES: readonly HomeworkStatus[] = [
  "已完成",
  "基本完成",
  "未完成",
];

const EXTRA_STATUSES: readonly HomeworkStatus[] = homeworkStatuses.filter(
  (s) => !PRIMARY_STATUSES.includes(s),
);

const statusShortLabels: Record<HomeworkStatus, string> = {
  已完成: "已完成",
  基本完成: "基本完成",
  未完成: "未完成",
  没有布置该学科作业: "无作业",
  作业留在学校: "留校",
  作业在学校已上交: "校内已交",
  未核实: "未核实",
};

const matrixShortLabels: Record<HomeworkStatus, string> = {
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
  onNotify,
  contextKey,
}: {
  record: Observation;
  onChange: (r: Observation) => void;
  onNotify?: (message: string) => void;
  contextKey?: string;
}) {
  const [focused, setFocused] = useState<SubjectId>("chinese");
  const [expanded, setExpanded] = useState<string[]>([]);

  const jumpToSubject = (id: SubjectId) => {
    setFocused(id);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        const el = document.getElementById("subject-" + id);
        el?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
      });
    }
  };

  const updateSubject = (
    id: SubjectId,
    field: "homeworkStatus" | "learningNote",
    value: string,
  ) => {
    const check = record.subjectChecks?.[id];
    onChange({
      ...record,
      subjectChecks: {
        ...record.subjectChecks,
        [id]: {
          ...check,
          learningNote: check?.learningNote || "",
          [field]: field === "learningNote" ? value : value || undefined,
        },
      },
    });
  };

  return (
    <div className="subject-records">
      <div className="subject-matrix-header">
        <span className="matrix-label">📖 三科作业状态</span>
        <small className="muted">点选即存，点击科目展开细节</small>
      </div>
      <div className="subject-matrix" role="tablist" aria-label="学科快捷定位">
        {subjects.map((s) => {
          const check = record.subjectChecks?.[s.id];
          const isFocused = focused === s.id;
          return (
            <div
              key={s.id}
              className={`subject-matrix-tile subject-theme-${s.id} ${isFocused ? "is-focused" : ""}`}
              onClick={() => jumpToSubject(s.id)}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isFocused}
                className="matrix-tile-head"
                onClick={(e) => {
                  e.stopPropagation();
                  jumpToSubject(s.id);
                }}
              >
                <span className="matrix-badge" aria-hidden="true">
                  {subjectBadgeChar[s.id]}
                </span>
                <span className="matrix-name">{s.name}</span>
                <ChevronRight size={14} className="matrix-jump-chevron" aria-hidden="true" />
                {check?.homeworkStatus && (
                  <span className="matrix-status-dot">
                    · {matrixShortLabels[check.homeworkStatus]}
                  </span>
                )}
              </button>
              <div className="matrix-pills">
                {PRIMARY_STATUSES.map((v) => {
                  const active = check?.homeworkStatus === v;
                  return (
                    <button
                      type="button"
                      key={v}
                      title={v}
                      aria-label={`${s.name}${v}`}
                      aria-pressed={active}
                      className={`matrix-pill status-tone-${v === "已完成" ? "done" : v === "基本完成" ? "partial" : "todo"} ${active ? "chosen" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        jumpToSubject(s.id);
                        updateSubject(s.id, "homeworkStatus", active ? "" : v);
                      }}
                    >
                      {matrixShortLabels[v]}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {subjects.map((s) => {
        const check = record.subjectChecks?.[s.id];
        const selected = record.details?.[s.id] || [];
        const options: readonly string[] = noteGroups.find(
          (g) => g.id === s.id,
        )!.options;
        const shown = expanded.includes(s.id) ? options : options.slice(0, 6);
        const isFocused = focused === s.id;

        return (
          <section
            className={`surface subject-record-card subject-theme-${s.id} ${isFocused ? "is-focused" : "is-collapsed"}`}
            id={"subject-" + s.id}
            key={s.id}
          >
            <div className="subject-card-heading">
              <div className="subject-title-wrap">
                <span className="matrix-badge" aria-hidden="true">
                  {subjectBadgeChar[s.id]}
                </span>
                <h2>{s.name}学习记录</h2>
              </div>
              <div
                className="extra-status-pills"
                role="group"
                aria-label={`${s.name}作业情况`}
              >
                {EXTRA_STATUSES.map((v) => {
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
                          ? "choice status-pill extra-pill chosen"
                          : "choice status-pill extra-pill"
                      }
                      onClick={() =>
                        updateSubject(s.id, "homeworkStatus", active ? "" : v)
                      }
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
            {((check?.homeworkStatus === "已完成" &&
              /作业(?:尚未|还没|没有|未)完成/.test(
                check.learningNote || "",
              )) ||
              (check?.homeworkStatus === "未完成" &&
                /作业(?:已经全部|已全部|全部|已经|已)完成/.test(
                  check.learningNote || "",
                ))) && (
              <p className="subject-conflict" role="status">
                作业状态与补充文字可能不一致，请核对；原始记录未自动修改。
              </p>
            )}
            <div className="subject-note-label">
              <label htmlFor={`subject-note-${s.id}`}>
                {s.name}具体学习情况 <small>选填 · 支持语音输入</small>
              </label>
              <div className="voice-textarea-box">
                <textarea
                  id={`subject-note-${s.id}`}
                  aria-label={`${s.name}具体学习情况`}
                  value={check?.learningNote || ""}
                  maxLength={1000}
                  placeholder={`记录${s.name}今天的一件具体事情，未观察到可留空。`}
                  onChange={(e) =>
                    updateSubject(s.id, "learningNote", e.target.value)
                  }
                />
                <div className="voice-textarea-footer">
                  <VoiceMicButton
                    compact
                    showHint
                    contextKey={contextKey}
                    label={`语音输入${s.name}记录`}
                    onTranscript={(spoken) =>
                      updateSubject(
                        s.id,
                        "learningNote",
                        appendVoiceTranscript(check?.learningNote || "", spoken),
                      )
                    }
                    onNotify={onNotify}
                  />
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
