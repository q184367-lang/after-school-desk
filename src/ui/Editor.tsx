import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Copy,
  RotateCcw,
  Sparkles,
  Send,
  Trash2,
  Info,
} from "lucide-react";
import {
  blank,
  key,
  template,
  transition,
  type Feedback,
  type Observation,
  type Style,
} from "../domain";
import { useWorkbench, type Stage } from "../store";
import {
  subjects,
  inspectionOptions,
  correctionOptions,
  handwritingOptions,
  disciplineOptions,
} from "../feedback-options";
import { selectSubjectCheck } from "../SubjectChecks";
import { QuickNotes } from "../QuickNotes";
import {
  changeRecord,
  makeDraft,
  restoreDraft,
  draftIsStale,
} from "../workflow";
import { compactFeedback } from "../feedback";
import { timeLabel } from "./Common";
export function Editor({
  selection,
}: {
  selection: { id: string; date: string; stage: Stage };
}) {
  const {
    data,
    put,
    markCopied,
    save,
    open,
    navigate,
    notify,
    error,
    readOnly,
  } = useWorkbench();
  const student = data.students.find((s) => s.id === selection.id),
    f =
      data.feedbacks[key(selection.id, selection.date)] ||
      blank(selection.id, selection.date);
  const [stage, setStage] = useState<Stage>(selection.stage),
    [style, setStyle] = useState<Style>(data.settings.style),
    [length, setLength] = useState(data.settings.length || "简短"),
    [verified, setVerified] = useState(false),
    [busy, setBusy] = useState(false),
    [token, setToken] = useState("");
  const latest = useRef(f),
    request = useRef<AbortController | null>(null);
  latest.current = f;
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => setVerified(false), [f.text, f.updatedAt]);
  if (!student)
    return (
      <div className="page">
        <h1>未找到学生</h1>
        <button onClick={() => navigate("today")}>返回工作台</button>
      </div>
    );
  const locked = f.status === "已发送",
    stale = draftIsStale(f),
    roster = data.students.filter((s) => s.active || s.id === student.id),
    index = roster.findIndex((s) => s.id === student.id);
  const move = (offset: number) => {
    const next = roster[index + offset];
    if (next) open(next.id, selection.date, "record");
  };
  const updateRecord = (record: Observation) => {
    try {
      put(changeRecord(f, record));
    } catch (e) {
      notify(String(e));
    }
  };
  const generate = () => {
    try {
      let text = template(
        student.name,
        f,
        style,
        data.settings.emoji,
        f.generationCount || 0,
      );
      if (length === "简短")
        text = text.replace(
          /\n\n这些习惯可以一点点练习，不必急于一次做好。/,
          "",
        );
      if (
        put({
          ...makeDraft(f, text),
          generationCount: (f.generationCount || 0) + 1,
        })
      ) {
        setStage("review");
        setVerified(false);
        window.scrollTo(0, 0);
      }
    } catch (e) {
      notify(String(e));
    }
  };
  const editText = (text: string, manual = true) => {
    if (text === f.text) return;
    put({
      ...f,
      text,
      previousDraft:
        f.previousDraft ||
        (f.text
          ? {
              text: f.text,
              source: f.generatedFrom ?? JSON.stringify(f.record),
            }
          : undefined),
      generatedFrom: manual ? JSON.stringify(f.record) : f.generatedFrom,
      status: "待审核",
      sentAt: null,
      copiedAt: null,
    });
  };
  const doTransition = (action: "review" | "send" | "undo") => {
    try {
      if (action === "review" && f.status === "待发送" && !stale) {
        setStage("send");
        return;
      }
      if (put(transition(f, action))) {
        setStage("send");
        setVerified(false);
        notify(
          action === "review"
            ? "审核通过，等待实际发送"
            : action === "send"
              ? "已确认发送，并记录实际发送时间"
              : "已撤销发送确认",
        );
      }
    } catch (e) {
      notify(String(e));
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(f.text);
      if (markCopied(f.studentId, f.date, f.text))
        notify("已复制，请实际发送给家长后再确认");
    } catch {
      notify("复制失败，请在文案中手动选择并复制");
    }
  };
  const polish = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const snapshot = JSON.stringify(f),
      timer = setTimeout(() => controller.abort(), 18000);
    setBusy(true);
    try {
      const response = await fetch("/api/polish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: student.name,
          feedback: f,
          style,
          emoji: data.settings.emoji,
        }),
        signal: controller.signal,
      });
      if (!response.ok) throw Error("不可用");
      const result = await response.json();
      if (typeof result.text !== "string" || !result.text.trim())
        throw Error("空响应");
      if (JSON.stringify(latest.current) !== snapshot) {
        notify("记录已更新，已丢弃本次 AI 结果");
        return;
      }
      if (put(makeDraft(f, result.text))) notify("润色已生成，请重新核对事实");
    } catch {
      if (!controller.signal.aborted || request.current === controller)
        notify("AI 暂不可用，已保留原文，基础反馈仍可使用");
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  };
  return (
    <div className="editor-page">
      <div className="editor-identity">
        <div>
          <h1>{student.name}</h1>
          <span>{student.grade}</span>
        </div>
        <div className="student-pager">
          <button
            aria-label="上一位"
            disabled={index <= 0 || busy}
            onClick={() => move(-1)}
          >
            <ChevronLeft size={22} />
          </button>
          <span>
            {index + 1} / {roster.length}
          </span>
          <button
            aria-label="下一位"
            disabled={index >= roster.length - 1 || busy}
            onClick={() => move(1)}
          >
            <ChevronRight size={22} />
          </button>
        </div>
      </div>
      <div className="workflow-bar">
        <div className="steps">
          {(
            [
              { id: "record", label: "记录" },
              { id: "review", label: "审核" },
              { id: "send", label: "发送" },
            ] as const
          ).map((step, i) => (
            <button
              className={stage === step.id ? "current" : ""}
              key={step.id}
              disabled={
                busy ||
                (step.id === "send" && !["待发送", "已发送"].includes(f.status))
              }
              onClick={() => setStage(step.id)}
            >
              {step.label}
              {stage === step.id && <span className="step-dot" />}
            </button>
          ))}
        </div>
        <span className="saved-label">
          <Check size={16} />
          {error
            ? "保存失败"
            : data.feedbacks[key(f.studentId, f.date)]
              ? "已保存"
              : "尚未记录"}
        </span>
      </div>
      {locked && (
        <div className="success-inline">
          <Check size={16} />
          已发送 · {timeLabel(f.sentAt)}
          <button onClick={() => doTransition("undo")}>撤销发送确认</button>
        </div>
      )}
      {stage === "record" && (
        <>
          <fieldset
            disabled={locked || busy || readOnly}
            className="record-fieldset"
          >
            <section className="surface record-form">
              <div className="observation-input">
                <label htmlFor="event">今日观察</label>
                <textarea
                  id="event"
                  aria-label="具体事件"
                  placeholder="若有特别表现，记一件就好。"
                  value={f.record.event}
                  onChange={(e) =>
                    updateRecord({ ...f.record, event: e.target.value })
                  }
                />
              </div>
              <section className="subject-table">
                <h2>作业情况</h2>
                <div className="subject-column-labels">
                  <span />
                  <span>检查</span>
                  <span>订正</span>
                </div>
                {subjects.map((subject) => (
                  <div className="subject-line" key={subject.id}>
                    <label>{subject.name}</label>
                    <select
                      aria-label={`${subject.name}检查情况`}
                      value={
                        f.record.subjectChecks?.[subject.id]?.inspection || ""
                      }
                      onChange={(e) =>
                        updateRecord(
                          e.target.value
                            ? selectSubjectCheck(
                                f.record,
                                subject.id,
                                "inspection",
                                e.target.value,
                              )
                            : {
                                ...f.record,
                                subjectChecks: {
                                  ...f.record.subjectChecks,
                                  [subject.id]: {
                                    ...f.record.subjectChecks?.[subject.id],
                                    inspection: undefined,
                                  },
                                },
                              },
                        )
                      }
                    >
                      <option value="">未选择</option>
                      {inspectionOptions.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                    <select
                      aria-label={`${subject.name}订正情况`}
                      value={
                        f.record.subjectChecks?.[subject.id]?.correction || ""
                      }
                      onChange={(e) =>
                        updateRecord(
                          e.target.value
                            ? selectSubjectCheck(
                                f.record,
                                subject.id,
                                "correction",
                                e.target.value,
                              )
                            : {
                                ...f.record,
                                subjectChecks: {
                                  ...f.record.subjectChecks,
                                  [subject.id]: {
                                    ...f.record.subjectChecks?.[subject.id],
                                    correction: undefined,
                                  },
                                },
                              },
                        )
                      }
                    >
                      <option value="">未选择</option>
                      {correctionOptions.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </section>
              <section className="daily-behaviour">
                <h2>今日表现</h2>
                <label className="value-row">
                  <span>书写</span>
                  <select
                    aria-label="书写工整程度"
                    value={f.record.handwriting || "未记录"}
                    onChange={(e) =>
                      updateRecord({ ...f.record, handwriting: e.target.value })
                    }
                  >
                    {handwritingOptions.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label className="value-row">
                  <span>课堂纪律</span>
                  <select
                    aria-label="课堂纪律"
                    value={f.record.discipline || "未记录"}
                    onChange={(e) =>
                      updateRecord({ ...f.record, discipline: e.target.value })
                    }
                  >
                    {disciplineOptions.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <details className="more-notes">
                  <summary>
                    更多观察
                    <ChevronDown size={17} />
                  </summary>
                  <div className="additional-fields">
                    {(
                      [
                        {
                          field: "homework",
                          label: "整体作业完成情况",
                          values: [
                            "全部完成",
                            "基本完成",
                            "部分未完成",
                            "未核实",
                          ],
                        },
                        {
                          field: "focus",
                          label: "专注情况",
                          values: ["专注", "偶尔分心", "多次提醒", "未记录"],
                        },
                        {
                          field: "quality",
                          label: "整体作业质量",
                          values: ["较好", "一般", "需订正", "未记录"],
                        },
                      ] as const
                    ).map((group) => (
                      <label className="value-row" key={group.field}>
                        <span>{group.label}</span>
                        <select
                          aria-label={group.label}
                          value={f.record[group.field]}
                          onChange={(e) =>
                            updateRecord({
                              ...f.record,
                              [group.field]: e.target.value,
                            })
                          }
                        >
                          {group.values.map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                    ))}
                    <QuickNotes
                      record={f.record}
                      onChange={updateRecord}
                      includeSubjects={false}
                    />
                  </div>
                </details>
              </section>
            </section>
          </fieldset>
          <p className="editor-caption">
            仅使用本次记录生成，未记录内容不评价。
          </p>
          <div className="sticky-action">
            <button
              className="primary wide"
              disabled={locked || busy || readOnly}
              onClick={generate}
            >
              生成草稿，进入审核
            </button>
            <p>生成不代表已发送</p>
          </div>
        </>
      )}
      {stage === "review" && (
        <>
          <section className="surface review-panel">
            <div className="section-heading">
              <h2>反馈草稿</h2>
              <span>可直接编辑</span>
            </div>
            <fieldset disabled={locked || busy || readOnly}>
              <div className="draft-options">
                <label>
                  篇幅
                  <select
                    aria-label="篇幅"
                    value={length}
                    onChange={(e) =>
                      setLength(e.target.value as "简短" | "详细")
                    }
                  >
                    <option>简短</option>
                    <option>详细</option>
                  </select>
                </label>
                <label>
                  语气
                  <select
                    aria-label="语气"
                    value={style}
                    onChange={(e) => setStyle(e.target.value as Style)}
                  >
                    <option value="自然亲切">自然</option>
                    <option value="温和鼓励">温和</option>
                    <option value="简洁专业">专业</option>
                  </select>
                </label>
              </div>
              {stale && (
                <div className="stale-warning" role="alert">
                  记录已更新，当前草稿可能过期。请更新草稿，或人工修改文案后再审核。
                </div>
              )}
              <textarea
                className="feedback-text"
                aria-label="反馈文案"
                value={f.text}
                placeholder="还没有草稿，可返回记录页生成，或直接填写文案。"
                onChange={(e) => editText(e.target.value)}
              />
              <div className="draft-actions">
                <button onClick={generate}>
                  <RotateCcw size={16} />
                  {stale ? "更新草稿" : "换个说法"}
                </button>
                <button
                  disabled={!f.previousDraft}
                  onClick={() => {
                    try {
                      if (put(restoreDraft(f)))
                        notify("已恢复上一版，请重新审核");
                    } catch (e) {
                      notify(String(e));
                    }
                  }}
                >
                  <RotateCcw size={16} />
                  恢复上一版
                </button>
              </div>
            </fieldset>
            <details className="original-record">
              <summary>
                查看原始记录
                <ChevronRight size={17} />
              </summary>
              <div>
                <p>{f.record.event || "未补充具体事件"}</p>
                {subjects.map((s) => (
                  <p key={s.id}>
                    {s.name}：
                    {f.record.subjectChecks?.[s.id]?.inspection || "未选择"}
                    ；订正：
                    {f.record.subjectChecks?.[s.id]?.correction || "未选择"}
                  </p>
                ))}
                <p>
                  书写：{f.record.handwriting || "未记录"}；纪律：
                  {f.record.discipline || "未记录"}
                </p>
              </div>
              <fieldset disabled={locked || busy || readOnly}>
                <details className="review-more">
                  <summary>
                    更多操作
                    <ChevronDown size={16} />
                  </summary>
                  <label className="form-label">
                    服务访问口令（仅本次会话，非模型密钥）
                    <input
                      aria-label="AI服务访问口令"
                      type="password"
                      autoComplete="off"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                    />
                  </label>
                  <div className="draft-actions">
                    <button onClick={polish}>
                      <Sparkles size={15} />
                      {busy ? "润色中…" : "AI 润色"}
                    </button>
                    <button
                      disabled={stale || !f.text}
                      onClick={() => editText(compactFeedback(f.text), false)}
                    >
                      一键精简
                    </button>
                    <button
                      disabled={stale || !f.text}
                      onClick={() =>
                        editText(
                          f.text
                            .replace(/；/g, "；\n")
                            .replace(/\n{3,}/g, "\n\n"),
                          false,
                        )
                      }
                    >
                      重新排版
                    </button>
                  </div>
                </details>
              </fieldset>
            </details>
          </section>
          <label className="verify-label">
            <input
              type="checkbox"
              aria-label="我已核对事实与待完成事项"
              disabled={locked || stale || busy}
              checked={verified}
              onChange={(e) => setVerified(e.target.checked)}
            />
            我已核对事实与待完成事项
          </label>
          <p className="editor-caption">本次审核不会标记为已发送。</p>
          <div className="sticky-action">
            <button
              className="primary wide"
              disabled={
                !verified ||
                !f.text.trim() ||
                stale ||
                locked ||
                busy ||
                readOnly
              }
              onClick={() => doTransition("review")}
            >
              审核通过，进入待发
            </button>
            <button
              className="text-button centered"
              disabled={busy}
              onClick={() => setStage("record")}
            >
              返回修改记录
            </button>
          </div>
        </>
      )}
      {stage === "send" && (
        <>
          <section className="surface message-panel">
            <div className="section-heading">
              <h2>{locked ? "发送记录" : "待发送反馈"}</h2>
              <span>{locked ? "已发送" : "已审核"}</span>
            </div>
            <p className="muted">反馈日期 {f.date}</p>
            <div className="message-content" tabIndex={0}>
              {f.text || "尚无反馈文案"}
            </div>
            {locked ? (
              <div className="metadata-row">
                <span>实际发送时间</span>
                <span>{timeLabel(f.sentAt)}</span>
              </div>
            ) : (
              <div className="copy-state">
                {f.copiedAt
                  ? "已复制 · 尚未确认发送"
                  : "尚未复制 · 尚未确认发送"}
              </div>
            )}
            <button
              className="secondary wide"
              disabled={!f.text}
              onClick={copy}
            >
              <Copy size={17} />
              {f.copiedAt ? "再次复制" : "复制反馈"}
            </button>
            {!locked && (
              <button
                className="primary wide"
                disabled={f.status !== "待发送" || readOnly}
                onClick={() => doTransition("send")}
              >
                我已实际发送，确认标记
              </button>
            )}
            <p className="footnote">只有手动确认后才记录发送时间。</p>
            {!locked && (
              <button
                className="text-button centered"
                onClick={() => setStage("review")}
              >
                返回审核修改
              </button>
            )}
          </section>
          {locked && (
            <button
              className="primary wide"
              disabled={index >= roster.length - 1}
              onClick={() => move(1)}
            >
              处理下一位学生
            </button>
          )}
        </>
      )}
      <button
        className="delete-feedback"
        disabled={busy}
        onClick={() => {
          if (
            confirm(
              `删除${student.name}在${selection.date}的反馈？此操作不可撤销。`,
            )
          ) {
            const feedbacks = { ...data.feedbacks };
            delete feedbacks[key(f.studentId, f.date)];
            if (save({ ...data, feedbacks })) navigate("today");
          }
        }}
      >
        <Trash2 size={13} />
        删除此日反馈
      </button>
    </div>
  );
}
