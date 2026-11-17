import { formatParentText } from "../text-format";
import { AI_CONFIG_PROBLEM, CLIENT_AI_TIMEOUT_MS, requestDailyAI } from "../ai-client";
import { askConfirm } from "../confirm";
import { getScoreSession } from "../score-session";
import { confirmLeave } from "../leave-guard";
import { ScoreCard } from "./ScoreCard";
import { isAfterSchool } from "../weekly";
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
  readyDraft,
  confirmFeedbackSent,
  restoreTeacherDraft,
  draftIsStale,
  isHandEdited,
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
    rememberSent,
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
  const [stage, setStage] = useState<Stage>(
      selection.stage === "record" ? "record" : "review",
    ),
    [style, setStyle] = useState<Style>(data.settings.style),
    [length, setLength] = useState(data.settings.length || "简短"),
    [busy, setBusy] = useState(false),
    [token, setToken] = useState(""),
    [aiError, setAiError] = useState(""),
    [banner, setBanner] = useState(""),
    [lastAiAction, setLastAiAction] = useState<"generate" | "polish" | "restyle">(
      "generate",
    );
  const keptTextMessage =
    "AI 这次没生成成功，原来的文字没有动，可以稍后再试。";
  const templateNotice = "本次用基础模板生成，发给家长前请再看一眼。";
  const latest = useRef(f),
    request = useRef<AbortController | null>(null),
    flight = useRef(false);
  latest.current = f;
  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );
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
  const confirmScores = async () => {
    const pending = getScoreSession();
    if (!pending?.dirty) return true;
    const saveFirst = await askConfirm({
      message: "还有积分没保存。先保存积分，再生成反馈？",
      confirmLabel: "保存并继续",
      cancelLabel: "取消",
    });
    if (!saveFirst) return false;
    if (await pending.save()) return true;
    const names = pending.missing?.() ?? [];
    const revise = await askConfirm({
      message: names.length
        ? `这些积分还没选：${names.join("、")}。补全后再生成。`
        : "积分没有保存。请先看页面提示，补全后再生成。",
      confirmLabel: "返回修改",
      cancelLabel: "取消",
    });
    if (revise && names[0]) {
      const target = document.querySelector(
        `button[aria-label^="${names[0]}"]`,
      ) as HTMLButtonElement | null;
      const details = target?.closest("details");
      if (details) details.open = true;
      target?.scrollIntoView({ block: "center" });
      target?.focus();
    }
    return false;
  };
  const confirmHandEdit = async (current: Feedback) => {
    if (!isHandEdited(current)) return true;
    return askConfirm({
      message:
        "你改过这条反馈，继续会替换成新的文字。改过的那一版会存成‘我的改稿’，可以随时恢复。",
      confirmLabel: "替换",
      cancelLabel: "先不换",
    });
  };
  const generateTemplate = async () => {
    if (!(await confirmScores())) return;
    if (!(await confirmHandEdit(latest.current))) return;
    const current = latest.current;
    try {
      let text = template(
        student.name,
        current,
        style,
        data.settings.emoji,
        current.generationCount || 0,
        length,
      );
      if (
        put({
          ...readyDraft(current, text),
          draftSource: "template",
          generationCount: (current.generationCount || 0) + 1,
        })
      ) {
        setStage("review");
        window.scrollTo(0, 0);
      }
    } catch (e) {
      notify(String(e));
    }
  };
  const generateAI = async () => {
    if (flight.current) return;
    flight.current = true;
    try {
    if (!(await confirmScores())) return;
    if (!(await confirmHandEdit(latest.current))) return;
    const source = latest.current;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const signature = (value: Feedback) =>
      JSON.stringify({ ...value, updatedAt: undefined });
    const snapshot = signature(source);
    const timeout = setTimeout(() => controller.abort(), CLIENT_AI_TIMEOUT_MS);
    setBusy(true);
    setAiError("");
    setBanner("");
    setLastAiAction("generate");
    let failureReason = "";
    let aiText = "";
    let model = "";
    let fallback = false;
    let authProblem = false;
    try {
      const result = await requestDailyAI(
        {
          name: student.name,
          feedback: source,
          style,
          emoji: data.settings.emoji,
          operation: "generate",
          length,
        },
        controller.signal,
        token.trim(),
      );
      aiText = result.text;
      model = result.model || "";
      fallback = !!result.fallback;
      authProblem = result.reason === "MODEL_AUTH_ERROR";
    } catch (error) {
      failureReason =
        error instanceof Error ? error.message : "AI 服务暂不可用";
    } finally {
      clearTimeout(timeout);
    }
    if (request.current !== controller) return;
    setBusy(false);
    if (signature(latest.current) !== snapshot) {
      notify("记录已更新，已丢弃本次生成结果");
      return;
    }
    const current = latest.current;
    if ((fallback || !aiText) && current.text.trim()) {
      const message = authProblem ? AI_CONFIG_PROBLEM : keptTextMessage;
      setBanner(message);
      setAiError("");
      notify(message);
      return;
    }
    try {
      const localText = template(
        student.name,
        current,
        style,
        data.settings.emoji,
        current.generationCount || 0,
        length,
      );
      const usedTemplate = fallback || !aiText;
      const text = usedTemplate ? (fallback && aiText ? aiText : localText) : aiText;
      if (failureReason) setAiError(failureReason);
      if (
        put({
          ...readyDraft(current, text),
          draftSource: usedTemplate ? "template" : "ai",
          generationCount: (current.generationCount || 0) + 1,
        })
      ) {
        setStage("review");
        window.scrollTo(0, 0);
        if (authProblem) setBanner(AI_CONFIG_PROBLEM);
        notify(
          authProblem
            ? AI_CONFIG_PROBLEM
            : usedTemplate
              ? templateNotice
              : `${model === "qwen-plus" ? "千问 Plus（备用）" : "千问 Flash"} 已生成，请核对事实`,
        );
      }
    } catch (e) {
      notify(String(e));
    }
    } finally {
      flight.current = false;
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
      ...(manual ? { teacherDraft: { text } } : {}),
      generatedFrom: manual ? JSON.stringify(f.record) : f.generatedFrom,
      status: "待发送",
      sentAt: null,
      copiedAt: null,
    });
  };
  const markAndNext = () => {
    try {
      const sent = confirmFeedbackSent(f);
      if (!put(sent)) return;
      rememberSent(sent);
      const next = roster
        .slice(index + 1)
        .find(
          (s) => data.feedbacks[key(s.id, selection.date)]?.status !== "已发送",
        );
      if (next) open(next.id, selection.date, "record");
      else navigate("today");
      notify("已标记发送，并保存实际发送时间");
    } catch (e) {
      notify(String(e));
    }
  };
  const undo = () => {
    try {
      if (put(transition(f, "undo"))) notify("已撤销发送确认");
    } catch (e) {
      notify(String(e));
    }
  };
  const copy = async () => {
    try {
      if (stale || !f.text.trim()) {
        notify("请先更新文案后再复制");
        return;
      }
      await navigator.clipboard.writeText(f.text);
      if (markCopied(f.studentId, f.date, f.text))
        notify("已复制，请实际发送给家长后再确认");
    } catch {
      notify("复制失败，请在文案中手动选择并复制");
    }
  };
  const polish = async (operation: "polish" | "restyle" = "polish") => {
    if (flight.current) return;
    flight.current = true;
    try {
    if (token.trim() && !/^[\x21-\x7e]+$/.test(token.trim())) {
      notify("服务访问口令不正确，请检查后重试");
      return;
    }
    if (!(await confirmScores())) return;
    if (!(await confirmHandEdit(latest.current))) return;
    const source = latest.current;
    setAiError("");
    setBanner("");
    setLastAiAction(operation);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const snapshot = JSON.stringify(source),
      timer = setTimeout(() => controller.abort(), CLIENT_AI_TIMEOUT_MS);
    setBusy(true);
    try {
      const result = await requestDailyAI(
        {
          name: student.name,
          feedback: source,
          style,
          emoji: data.settings.emoji,
          operation,
          length,
        },
        controller.signal,
        token.trim(),
      );
      if (JSON.stringify(latest.current) !== snapshot) {
        notify("记录已更新，已丢弃本次 AI 结果");
        return;
      }
      if (result.reason === "MODEL_AUTH_ERROR") {
        setBanner(AI_CONFIG_PROBLEM);
        notify(AI_CONFIG_PROBLEM);
        return;
      }
      if (result.fallback) {
        setBanner(keptTextMessage);
        notify(keptTextMessage);
        return;
      }
      if (put({ ...readyDraft(latest.current, result.text), draftSource: "ai" }))
        notify(
          `${result.model === "qwen-plus" ? "千问 Plus（备用）" : result.model === "qwen-flash" ? "千问 Flash" : "AI"} 润色已生成，请核对事实`,
        );
    } catch (error) {
      if (request.current === controller) {
        const reason = error instanceof Error ? error.message : "AI 暂不可用";
        setAiError(reason);
        notify(`${reason}；已保留原文，基础反馈仍可使用`);
      }
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
    } finally {
      flight.current = false;
    }
  };
  return (
    <div className="editor-page">
      {(banner || aiError) && (
        <div className="ai-error" role="alert">
          <span>
            {banner ||
              `${aiError}。${
                lastAiAction !== "generate"
                  ? "原文已保留。"
                  : "当前可使用本地模板。"
              }`}
          </span>
          <button
            disabled={busy || locked || readOnly}
            onClick={() =>
              lastAiAction !== "generate" ? polish(lastAiAction) : generateAI()
            }
          >
            重试 AI {lastAiAction === "restyle" ? "调整语气" : lastAiAction === "polish" ? "润色" : "生成"}
          </button>
        </div>
      )}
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
              { id: "record", label: "填写信息" },
              { id: "review", label: "复制与发送" },
            ] as const
          ).map((step, i) => (
            <button
              className={stage === step.id ? "current" : ""}
              key={step.id}
              disabled={busy}
              onClick={() => {
                if (step.id === stage || confirmLeave()) setStage(step.id);
              }}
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
          <button onClick={undo}>撤销发送确认</button>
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
          {isAfterSchool(f) && (
            <ScoreCard studentId={f.studentId} date={f.date} />
          )}
          <p className="editor-caption">
            仅使用本次记录生成，未记录内容不评价。
          </p>
          <div className="sticky-action">
            <button
              className="primary wide"
              disabled={locked || busy || readOnly}
              onClick={generateAI}
            >
              {busy ? "AI 正在生成反馈…" : "AI 生成反馈"}
            </button>
            <p>点击后立即使用 AI 生成，生成不代表已发送</p>
          </div>
        </>
      )}
      {stage === "review" && (
        <>
          <section className="surface review-panel">
            <div className="section-heading">
              <h2>{locked ? "发送记录" : "复制与发送"}</h2>
              <span>可直接编辑</span>
            </div>
            {f.draftSource && (
              <p className="muted">
                {f.draftSource === "ai" ? "AI 生成" : "本地模板"}
              </p>
            )}
            {f.draftSource === "template" && (
              <p className="muted">{templateNotice}</p>
            )}
            <fieldset disabled={locked || busy || readOnly}>
              <div className="feedback-controls"><p className="controls-caption">调整文案</p><div className="draft-options">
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
                  记录已更新，当前草稿可能过期。请更新草稿或人工修改文案，再复制发送。
                </div>
              )}
              <button
                type="button"
                className="secondary wide"
                onClick={() => void polish("restyle")}
              >
                AI 应用语气与篇幅
              </button>
              <p className="muted">
                选择后点击应用，会更新草稿；改过的文字可以恢复。
              </p>
              <div className="draft-actions primary-tools">
                <button className="ai-polish-action" onClick={() => void polish()} disabled={busy || !f.text.trim()}><Sparkles size={15} />{busy ? "处理中…" : "AI 润色"}</button>
                <span className="muted">{data.settings.emoji ? "表情最多2个" : "表情已关闭"}</span>
              </div></div>
              <textarea
                className="feedback-text"
                aria-label="反馈文案"
                value={f.text}
                placeholder="还没有草稿，可返回记录页生成，或直接填写文案。"
                onChange={(e) => editText(e.target.value)}
              />
              <div className="draft-actions">

                <button onClick={generateTemplate}>
                  <RotateCcw size={16} />
                  {stale ? "更新草稿" : "换个说法"}
                </button>
                <button
                  disabled={!f.teacherDraft?.text || f.teacherDraft.text === f.text}
                  onClick={() => {
                    try {
                      if (put(restoreTeacherDraft(f)))
                        notify("已恢复我的改稿，请核对后复制");
                    } catch (e) {
                      notify(String(e));
                    }
                  }}
                >
                  <RotateCcw size={16} />
                  恢复我的改稿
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
            </details>
            <fieldset disabled={locked || busy || readOnly}>
              <details className="review-more" open>
                <summary>
                  调整文案
                  <ChevronDown size={16} />
                </summary>
                {(location.hostname === "127.0.0.1" ||
                  location.hostname === "localhost") && (
                  <details>
                    <summary>本地服务连接设置</summary>
                    <label className="form-label">
                      服务访问口令（仅本次会话，非模型密钥）
                      <input
                        aria-label="AI服务访问口令"
                        type="password"
                        autoComplete="off"
                        value={token}
                        onChange={(e) => setToken(e.target.value)}
                      />
                      <span className="muted">仅连接本地服务时使用。</span>
                    </label>
                  </details>
                )}
                <div className="draft-actions">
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
                        formatParentText(f.text, data.settings.emoji),
                        false,
                      )
                    }
                  >
                    重新排版
                  </button>
                </div>
              </details>
            </fieldset>
          </section>
          {locked ? (
            <div className="metadata-row">
              <span>实际发送时间</span>
              <span>{timeLabel(f.sentAt)}</span>
            </div>
          ) : (
            <div className="copy-state">
              {f.copiedAt
                ? "已复制 · 尚未确认发送"
                : "核对文案后复制，实际发送后再标记。"}
            </div>
          )}
          <div className="sticky-action send-actions">
            <button
              className="secondary wide"
              disabled={!f.text.trim() || stale || busy}
              onClick={copy}
            >
              <Copy size={17} />
              {f.copiedAt ? "再次复制" : "复制反馈"}
            </button>
            {!locked ? (
              <button
                className="primary wide"
                disabled={!f.text.trim() || stale || busy || readOnly}
                onClick={markAndNext}
              >
                标记已发送并下一位
              </button>
            ) : (
              <button
                className="primary wide"
                disabled={index >= roster.length - 1}
                onClick={() => move(1)}
              >
                处理下一位学生
              </button>
            )}
            <p>复制不代表已发送，请发给家长后再标记。</p>
          </div>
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
