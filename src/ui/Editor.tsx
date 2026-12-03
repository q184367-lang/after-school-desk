import { appendVoiceTranscript } from "../voice-input";
import {
  applyLocalStyleNuance,
  pickNarrativeAngle,
  resolveStylePreferences,
} from "../voice-style";
import {
  buildLocalSegmentProposal,
  buildRefineDiff,
  extractFactLocks,
  validateRefineProposal,
  type RefineProposal,
} from "../refine-proposal";
import { VoiceMicButton } from "./VoiceMicButton";
import { NoteSplitPanel } from "./NoteSplitPanel";
import { RefineBar } from "./RefineBar";
import { RefineProposalBox } from "./RefineProposalBox";
import {
  applyAfterSchoolSplit,
  splitAfterSchoolNote,
  type AfterSchoolSplitResult,
} from "../note-splitter";
import { DesktopPreviewCard } from "./DesktopPreviewCard";
import { forwardToWeChat } from "../wechat-share";
import { parentReviewNotes } from "../subject-record";
import { recentFeedbackSources } from "../recent-context";
import { SubjectCards } from "./SubjectCards";
import { formatParentText } from "../text-format";
import { AI_CONFIG_PROBLEM, CLIENT_AI_TIMEOUT_MS, requestDailyAI } from "../ai-client";
import {
  isLocalWorkbench,
  SiteSessionExpired,
  siteSignInPath,
} from "../site-session";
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
  MessageCircle,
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
function formatAiReceiptLabel(providerLabel?: string, model?: string): string {
  const cleanProvider = (providerLabel || "").trim();
  const cleanModel = (model || "").trim();
  if (cleanProvider && cleanModel) return `${cleanProvider}（${cleanModel}）`;
  if (cleanProvider) return cleanProvider;
  if (cleanModel === "qwen-plus") return "千问 Plus（备用）";
  if (cleanModel === "qwen-flash") return "千问 Flash";
  if (cleanModel) return cleanModel;
  return "AI";
}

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
    aiOnline,
    aiAccessToken,
    openAiConfig,
  } = useWorkbench();
  const [mobileInlineEdit, setMobileInlineEdit] = useState(false);
  const [pendingProposal, setPendingProposal] = useState<RefineProposal | null>(
    null,
  );
  const [splitPreview, setSplitPreview] =
    useState<AfterSchoolSplitResult | null>(null);
  const [recordBeforeSplit, setRecordBeforeSplit] =
    useState<Observation | null>(null);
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
    [aiError, setAiError] = useState<Error | null>(null),
    [banner, setBanner] = useState(""),
    [lastAiAction, setLastAiAction] = useState<
      "generate" | "polish" | "restyle" | "refine"
    >("generate"),
    [lastRefineInstruction, setLastRefineInstruction] = useState("");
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
    index = roster.findIndex((s) => s.id === student.id),
    nextPending = roster
      .slice(index + 1)
      .find(
        (s) => data.feedbacks[key(s.id, selection.date)]?.status !== "已发送",
      );
  const recentSources = recentFeedbackSources(data, f.studentId, f.date);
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
      const angle = pickNarrativeAngle(
        (current.generationCount || 0) + student.name.charCodeAt(0),
        data.settings.recentAngles || [],
      );
      const rawText = template(
        student.name,
        current,
        style,
        data.settings.emoji,
        current.generationCount || 0,
        length,
        true,
      );
      const text = applyLocalStyleNuance(rawText, data.settings.styleProfile);
      if (
        put({
          ...readyDraft(current, text),
          draftSource: "template",
          angleId: angle.id,
          generationCount: (current.generationCount || 0) + 1,
        })
      ) {
        if (window.innerWidth < 1100) setStage("review");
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
    setAiError(null);
    setBanner("");
    setLastAiAction("generate");
    let failure: Error | null = null;
    let aiText = "";
    let model = "";
    let providerLabel = "";
    let angleId = "";
    let fallback = false;
    let authProblem = false;
    const activeStylePrefs = resolveStylePreferences(data.settings.styleProfile);
    const effectiveToken = token.trim() || (aiAccessToken || "").trim();
    try {
      const result = await requestDailyAI(
        {
          name: student.name,
          feedback: source,
          recentFeedbacks: recentSources,
          recentAngles: data.settings.recentAngles || [],
          ...(activeStylePrefs ? { stylePreferences: activeStylePrefs } : {}),
          style,
          emoji: data.settings.emoji,
          operation: "generate",
          length,
        },
        controller.signal,
        effectiveToken,
      );
      aiText = result.text;
      model = result.model || "";
      providerLabel = result.providerLabel || "";
      angleId = result.angleId || "";
      fallback = !!result.fallback;
      authProblem = result.reason === "MODEL_AUTH_ERROR";
    } catch (error) {
      failure = error instanceof Error ? error : Error("AI 服务暂不可用");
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
      if (failure instanceof SiteSessionExpired) {
        setAiError(failure);
        return;
      }
      const message = authProblem ? AI_CONFIG_PROBLEM : keptTextMessage;
      setBanner(message);
      notify(message);
      return;
    }
    try {
      const fallbackAngle = pickNarrativeAngle(
        (current.generationCount || 0) + student.name.charCodeAt(0),
        data.settings.recentAngles || [],
      );
      const localText = applyLocalStyleNuance(
        template(
          student.name,
          current,
          style,
          data.settings.emoji,
          current.generationCount || 0,
          length,
          true,
        ),
        data.settings.styleProfile,
      );
      const usedTemplate = fallback || !aiText;
      const text = usedTemplate
        ? fallback && aiText
          ? aiText
          : localText
        : aiText;
      const usedAngleId = angleId || fallbackAngle.id;
      if (failure) setAiError(failure);
      if (
        put({
          ...readyDraft(current, text),
          draftSource: usedTemplate ? "template" : "ai",
          angleId: usedAngleId,
          generationCount: (current.generationCount || 0) + 1,
        })
      ) {
        if (window.innerWidth < 1100) setStage("review");
        window.scrollTo(0, 0);
        if (authProblem) setBanner(AI_CONFIG_PROBLEM);
        if (authProblem) {
          notify(AI_CONFIG_PROBLEM);
        } else if (!usedTemplate) {
          notify(
            `${formatAiReceiptLabel(providerLabel, model)} 已生成，请核对事实`,
          );
        } else if (!failure) {
          notify(templateNotice);
        }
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
      if (nextPending) open(nextPending.id, selection.date, "record");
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
  const shareToWeChat = async () => {
    if (stale || !f.text.trim()) {
      notify("请先更新文案后再转发");
      return;
    }
    const result = await forwardToWeChat(f.text);
    if (result.copied) markCopied(f.studentId, f.date, f.text);
    if (result.outcome === "shared") {
      notify("已调起系统分享并复制文案，发给家长后请手动标记已发送");
    } else if (result.outcome === "cancelled") {
      notify(result.copied ? "已取消分享，文案已复制到剪贴板" : "已取消分享");
    } else if (result.outcome === "opened_wechat") {
      notify("已复制文案并尝试打开微信，请粘贴发送后再回来标记");
    } else if (result.copied) {
      notify("已复制文案，请切到微信粘贴发送后再标记");
    } else {
      notify("复制失败，请手动选择文案后到微信粘贴");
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
    setAiError(null);
    setBanner("");
    setLastAiAction(operation);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const snapshot = JSON.stringify(source),
      timer = setTimeout(() => controller.abort(), CLIENT_AI_TIMEOUT_MS);
    setBusy(true);
    try {
      const activeStylePrefs = resolveStylePreferences(data.settings.styleProfile);
      const result = await requestDailyAI(
        {
          name: student.name,
          feedback: source,
          recentFeedbacks: recentSources,
          recentAngles: data.settings.recentAngles || [],
          ...(activeStylePrefs ? { stylePreferences: activeStylePrefs } : {}),
          style,
          emoji: data.settings.emoji,
          operation,
          length,
        },
        controller.signal,
        token.trim() || (aiAccessToken || "").trim(),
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
        setBanner(result.reviewNote || keptTextMessage);
        notify(result.reviewNote || keptTextMessage);
        return;
      }
      if (
        put({
          ...readyDraft(latest.current, result.text),
          draftSource: "ai",
          ...(result.angleId ? { angleId: result.angleId } : {}),
        })
      )
        notify(
          `${formatAiReceiptLabel(result.providerLabel, result.model)} 润色已生成，请核对事实`,
        );
    } catch (error) {
      if (request.current === controller) {
        const failure = error instanceof Error ? error : Error("AI 暂不可用");
        setAiError(failure);
        notify(`${failure.message}。已保留原文，基础反馈仍可使用`);
      }
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
    } finally {
      flight.current = false;
    }
  };
  const applyPendingProposal = () => {
    if (!pendingProposal) return;
    const current = latest.current;
    if (current.text.trim() !== pendingProposal.original.trim()) {
      setPendingProposal(null);
      notify("原稿已变动，已取消旧提案，请重新生成提案");
      return;
    }
    if (
      put({
        ...readyDraft(current, pendingProposal.proposed),
        draftSource: pendingProposal.source === "ai" ? "ai" : "template",
      })
    ) {
      setPendingProposal(null);
      notify("已应用精修提案，请核对后复制发送");
    }
  };
  const rejectPendingProposal = () => {
    setPendingProposal(null);
    notify("已放弃精修提案，保留原稿");
  };
  const refineDraft = async (
    instruction: string,
    targetSegmentIndex?: number,
  ) => {
    const clean = instruction.trim();
    if (!clean || flight.current) return;
    flight.current = true;
    try {
      if (!(await confirmScores())) return;
      const source = latest.current;
      const recordNotes = [
        source.record.event || "",
        ...Object.values(source.record.subjectChecks || {}).map(
          (c) => c?.learningNote || "",
        ),
      ].join("\n");
      setAiError(null);
      setBanner("");
      setPendingProposal(null);
      setLastAiAction("refine");
      setLastRefineInstruction(clean);
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      const snapshot = JSON.stringify(source);
      const timer = setTimeout(() => controller.abort(), CLIENT_AI_TIMEOUT_MS);
      setBusy(true);

      const stageProposal = (
        proposed: string,
        proposalSource: "ai" | "local",
      ) => {
        const validation = validateRefineProposal(
          source.text,
          proposed,
          recordNotes,
          targetSegmentIndex,
        );
        if (!validation.ok) {
          notify(validation.reason || "精修提案未通过事实锁校验，已保留原稿");
          return false;
        }
        const locks = extractFactLocks(source.text, recordNotes);
        setPendingProposal({
          original: source.text,
          proposed,
          instruction: clean,
          targetSegmentIndex,
          source: proposalSource,
          lockedCount: locks.length,
          diff: buildRefineDiff(source.text, proposed),
        });
        notify("已生成精修提案，请核对差异后决定是否应用");
        return true;
      };

      try {
        if (aiOnline === false) throw Error("AI_OFFLINE");
        const activeStylePrefs = resolveStylePreferences(
          data.settings.styleProfile,
        );
        const result = await requestDailyAI(
          {
            name: student.name,
            feedback: source,
            recentFeedbacks: recentSources,
            recentAngles: data.settings.recentAngles || [],
            ...(activeStylePrefs ? { stylePreferences: activeStylePrefs } : {}),
            style,
            emoji: data.settings.emoji,
            operation: "refine",
            instruction: clean,
            ...(targetSegmentIndex !== undefined ? { targetSegmentIndex } : {}),
            length,
          },
          controller.signal,
          token.trim() || (aiAccessToken || "").trim(),
        );
        if (JSON.stringify(latest.current) !== snapshot) {
          notify("记录已更新，已丢弃本次精修提案");
          return;
        }
        if (result.fallback) {
          notify(result.reviewNote || keptTextMessage);
          return;
        }
        stageProposal(result.text, "ai");
      } catch {
        const current = latest.current;
        if (JSON.stringify(current) !== snapshot) return;
        const localProposed =
          buildLocalSegmentProposal(current.text, clean, targetSegmentIndex) ||
          (/精简|简短|短一点|压缩/.test(clean) &&
          targetSegmentIndex === undefined
            ? compactFeedback(current.text)
            : null);
        if (!localProposed) {
          notify(
            "当前未连 AI 且该句段暂无可安全微调的本地规则，已保留原稿",
          );
          return;
        }
        stageProposal(localProposed, "local");
      } finally {
        clearTimeout(timer);
        setBusy(false);
      }
    } finally {
      flight.current = false;
    }
  };
  useEffect(() => {
    if (aiOnline) {
      setAiError(null);
      setBanner("");
    }
  }, [aiOnline]);
  const needsSignIn = aiError instanceof SiteSessionExpired;
  const recoveryNote =
    lastAiAction !== "generate" || (needsSignIn && f.text && !stale)
      ? "现有文案可继续编辑。"
      : "当前可使用本地模板。";
  return (
    <div className="editor-page">
      {(banner || aiError) && (
        <div className="ai-error" role="alert">
          <span>{banner || (aiError && `${aiError.message}。${recoveryNote}`)}</span>
          {needsSignIn ? (
            <a href={siteSignInPath} target="_top">
              重新登录工作台
            </a>
          ) : (
            <button
              disabled={busy || locked || readOnly}
              onClick={() =>
                lastAiAction === "refine"
                  ? void refineDraft(lastRefineInstruction)
                  : lastAiAction !== "generate"
                    ? void polish(lastAiAction)
                    : void generateAI()
              }
            >
              重试 AI{" "}
              {lastAiAction === "refine"
                ? "精修"
                : lastAiAction === "restyle"
                  ? "调整语气"
                  : lastAiAction === "polish"
                    ? "润色"
                    : "生成"}
            </button>
          )}
          {aiOnline === false && openAiConfig && (
            <button type="button" onClick={openAiConfig}>
              连接 AI 服务
            </button>
          )}
          {aiOnline !== false && banner === AI_CONFIG_PROBLEM && openAiConfig && (
            <button type="button" onClick={openAiConfig}>
              检查 AI 配置
            </button>
          )}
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
      {recentSources.length > 0 && (
        <details className="recent-source-panel">
          <summary>本次参考记录 · 近期 {recentSources.length} 个教学日</summary>
          <p className="muted">今日事实只用当天记录，历史用于减少重复建议。</p>
          {recentSources.map((row) => (
            <div key={row.id}>
              <button
                type="button"
                className="text-button"
                onClick={() => open(f.studentId, row.date, "record")}
              >
                {row.date} · 查看来源
              </button>
              <p>{row.content || "文案已过期，仅参考有效观察"}</p>
            </div>
          ))}
        </details>
      )}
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
        <div className="record-layout">
          <div className="record-main-col">
            <fieldset
              disabled={locked || busy || readOnly}
              className="record-fieldset"
            >
              <section className="surface record-form">
                <div className="observation-input quick-voice-card">
                  <div className="quick-voice-head">
                    <div>
                      <label htmlFor="event">
                        <span aria-hidden="true">🎙️ </span>一句话速记
                      </label>
                      <small className="muted">说清科目名可自动拆科</small>
                    </div>
                    <VoiceMicButton
                      label="一句话语音速记"
                      targetId="event"
                      disabled={locked || busy || readOnly}
                      contextKey={`${f.studentId}:${f.date}`}
                      onTranscript={(spoken) =>
                        updateRecord({
                          ...f.record,
                          event: appendVoiceTranscript(f.record.event, spoken),
                        })
                      }
                      onNotify={notify}
                    />
                  </div>
                  <textarea
                    id="event"
                    aria-label="具体事件"
                    inputMode="text"
                    enterKeyHint="done"
                    placeholder="例如：语文已完成，数学第3题漏条件已订正…"
                    value={f.record.event}
                    onChange={(e) => {
                      setSplitPreview(null);
                      updateRecord({ ...f.record, event: e.target.value });
                    }}
                  />
                  {(() => {
                    const detected =
                      f.record.event.trim() && !locked
                        ? splitAfterSchoolNote(f.record.event)
                        : null;
                    const detectedCount = detected?.candidates.length || 0;
                    if (!f.record.event.trim() && !recordBeforeSplit) return null;
                    if (locked) return null;
                    return (
                      <div className="note-split-trigger-row">
                        {f.record.event.trim() && (
                          <button
                            type="button"
                            className={`choice note-split-btn ${detectedCount > 0 && !splitPreview ? "has-detected" : ""}`}
                            onClick={() =>
                              setSplitPreview(detected || splitAfterSchoolNote(f.record.event))
                            }
                          >
                            {detectedCount > 0
                              ? `检测到 ${detectedCount} 条分科速记 · 一键拆科确认`
                              : "拆科预览（显式科目词）"}
                          </button>
                        )}
                        {recordBeforeSplit && (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => {
                              updateRecord(recordBeforeSplit);
                              setRecordBeforeSplit(null);
                              setSplitPreview(null);
                              notify("已撤销上次拆科");
                            }}
                          >
                            撤销上次拆科
                          </button>
                        )}
                      </div>
                    );
                  })()}
                  {splitPreview && !locked && (
                    <NoteSplitPanel
                      candidates={splitPreview.candidates.map((c) => ({
                        id: c.id,
                        subjectLabel: c.subjectName,
                        rawClause: c.rawClause,
                        candidateMeta: c.candidateStatus
                          ? `候选状态：${c.candidateStatus}`
                          : undefined,
                        candidateText: c.candidateNote || undefined,
                      }))}
                      ambiguousClauses={splitPreview.ambiguousClauses}
                      onConfirm={(selectedIds) => {
                        const accepted = splitPreview.candidates.filter((c) =>
                          selectedIds.includes(c.id),
                        );
                        const unselectedRaw = splitPreview.candidates
                          .filter((c) => !selectedIds.includes(c.id))
                          .map((c) => c.rawClause);
                        const remaining = [
                          ...unselectedRaw,
                          ...splitPreview.ambiguousClauses,
                        ];
                        setRecordBeforeSplit(f.record);
                        updateRecord(
                          applyAfterSchoolSplit(f.record, accepted, remaining),
                        );
                        setSplitPreview(null);
                        notify(
                          `已按确认结果填入 ${accepted.length} 条分科记录${remaining.length ? "，其余留在速记框" : ""}`,
                        );
                      }}
                      onCancel={() => setSplitPreview(null)}
                    />
                  )}
                </div>
                <SubjectCards
                  record={f.record}
                  onChange={updateRecord}
                  onNotify={notify}
                  contextKey={`${f.studentId}:${f.date}`}
                />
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
              依据当天记录生成，并参考近期反馈避免重复建议。
            </p>
            <div className="sticky-action">
              <button
                className="primary wide"
                disabled={locked || busy || readOnly}
                onClick={aiOnline === false ? () => void generateTemplate() : generateAI}
              >
                {busy
                  ? "正在生成反馈…"
                  : aiOnline === false
                    ? "用本地模板生成"
                    : "AI 生成反馈"}
              </button>
              <p>
                {aiOnline === false
                  ? "未连 AI，直接用本地模板生成；生成不代表已发送"
                  : "点击后立即生成（AI 不可用时自动切回本地模板），生成不代表已发送"}
              </p>
            </div>
            {f.text && (
              <section
                className="surface mobile-inline-preview"
                aria-label="移动端快捷预览与发送"
              >
                <div className="preview-topbar">
                  <div className="preview-heading">
                    <h2>反馈预览</h2>
                    {f.draftSource && (
                      <span className="draft-source-pill">
                        {f.draftSource === "ai" ? "AI 生成" : "本地模板"}
                      </span>
                    )}
                  </div>
                  {!locked && (
                    <label className="inline-edit-toggle">
                      <input
                        type="checkbox"
                        disabled={busy || readOnly}
                        checked={mobileInlineEdit}
                        onChange={(e) => setMobileInlineEdit(e.target.checked)}
                      />
                      <span>直接编辑</span>
                    </label>
                  )}
                </div>
                {stale && (
                  <p className="preview-stale-note" role="status">
                    记录已更新，请重新生成或微调后再复制发送。
                  </p>
                )}
                <div className="wechat-preview-frame">
                  <div className="wechat-frame-header">
                    <MessageCircle size={13} />
                    <span>微信消息预览</span>
                    {f.copiedAt && !locked && (
                      <span className="wechat-copied-tag">已复制 · 待确认发送</span>
                    )}
                  </div>
                  <div className="wechat-bubble">
                    {mobileInlineEdit && !locked ? (
                      <textarea
                        className="desktop-preview-textarea"
                        aria-label="快捷预览编辑"
                        disabled={busy || readOnly}
                        value={f.text}
                        onChange={(e) => editText(e.target.value)}
                      />
                    ) : (
                      <p className="desktop-preview-text">{f.text}</p>
                    )}
                  </div>
                </div>
                <div className="desktop-preview-actions">
                  <div className="desktop-preview-copy-row">
                    <button
                      type="button"
                      className="wechat-share-btn wide"
                      disabled={!f.text.trim() || stale || busy}
                      onClick={() => void shareToWeChat()}
                    >
                      <MessageCircle size={16} />
                      转发到微信
                    </button>
                    <button
                      type="button"
                      className="secondary wide"
                      disabled={!f.text.trim() || stale || busy}
                      onClick={() => void copy()}
                    >
                      <Copy size={16} />
                      {f.copiedAt ? "再次复制" : "复制反馈"}
                    </button>
                  </div>
                  {!locked ? (
                    <button
                      type="button"
                      className="primary wide cockpit-mark-btn"
                      disabled={!f.text.trim() || stale || busy || readOnly}
                      onClick={markAndNext}
                    >
                      标记已发送并下一位
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="primary wide cockpit-mark-btn"
                      disabled={index >= roster.length - 1}
                      onClick={() => move(1)}
                    >
                      处理下一位学生
                    </button>
                  )}
                </div>
              </section>
            )}
          </div>
          <DesktopPreviewCard
            f={f}
            stale={stale}
            locked={locked}
            busy={busy}
            readOnly={readOnly}
            canMoveNext={index < roster.length - 1}
            nextPending={nextPending}
            proposal={pendingProposal}
            aiOnline={aiOnline}
            aiNotice={banner || aiError?.message || ""}
            openAiConfig={openAiConfig}
            onEditText={(text) => {
              setPendingProposal(null);
              editText(text);
            }}
            onPolish={() => void polish()}
            onRefine={(instruction, segIdx) => void refineDraft(instruction, segIdx)}
            onApplyProposal={applyPendingProposal}
            onRejectProposal={rejectPendingProposal}
            onCopy={() => void copy()}
            onShareWeChat={() => void shareToWeChat()}
            onMarkAndNext={markAndNext}
            onMoveNext={() => move(1)}
            onOpenReviewStage={() => {
              if (confirmLeave()) setStage("review");
            }}
          />
        </div>
      )}
      {stage === "review" && (
        <>
          <section className="surface review-panel">
            <div className="section-heading">
              <div className="review-title-group">
                <h2>{locked ? "发送记录" : "复制与发送"}</h2>
                {f.draftSource && (
                  <span className="draft-source-pill">
                    {f.draftSource === "ai" ? "AI 生成" : "本地模板"}
                  </span>
                )}
              </div>
              <span>可直接编辑</span>
            </div>
            <fieldset disabled={locked || busy || readOnly}>
              {stale && (
                <div className="stale-warning" role="alert">
                  <span>记录已更新，当前草稿可能过期。请更新草稿或人工修改文案，再复制发送。</span>
                  <button
                    type="button"
                    className="secondary stale-refresh-btn"
                    onClick={generateTemplate}
                  >
                    更新草稿
                  </button>
                </div>
              )}
              {parentReviewNotes(f.record).map((note) => (
                <p className="muted" key={note}>
                  {note}
                </p>
              ))}
              <div className="wechat-preview-frame review-wechat-frame">
                <div className="wechat-frame-header">
                  <MessageCircle size={13} />
                  <span>微信消息预览</span>
                  {f.copiedAt && !locked && (
                    <span className="wechat-copied-tag">已复制 · 待确认发送</span>
                  )}
                </div>
                <div className="wechat-bubble">
                  <textarea
                    className="feedback-text"
                    aria-label="反馈文案"
                    value={f.text}
                    placeholder="还没有草稿，可返回记录页生成，或直接填写文案。"
                    onChange={(e) => editText(e.target.value)}
                  />
                </div>
              </div>
              <button
                type="button"
                className="wechat-share-btn wide review-wechat-btn"
                disabled={!f.text.trim() || stale || busy}
                onClick={() => void shareToWeChat()}
              >
                <MessageCircle size={16} />
                转发到微信
              </button>
              <details className="review-more">
                <summary>
                  调整文案
                  <ChevronDown size={16} />
                </summary>
                <div className="feedback-controls">
                  {aiOnline === false && openAiConfig && (
                    <div className="inline-ai-connect-hint">
                      <span>未连接 AI（润色需先连接服务商）</span>
                      <button
                        type="button"
                        className="text-button"
                        onClick={openAiConfig}
                      >
                        去连接 AI
                      </button>
                    </div>
                  )}
                  {(banner || aiError) && (
                    <p className="controls-hint" role="status">
                      {banner || aiError?.message}
                    </p>
                  )}
                  <div className="draft-actions primary-tools">
                    <button
                      type="button"
                      className="ai-polish-action"
                      onClick={() => void polish()}
                      disabled={busy || !f.text.trim()}
                    >
                      <Sparkles size={15} />
                      {busy ? "处理中…" : "AI 润色"}
                    </button>
                    <button type="button" onClick={generateTemplate}>
                      <RotateCcw size={15} />
                      换个说法
                    </button>
                    <button
                      type="button"
                      disabled={
                        !f.teacherDraft?.text || f.teacherDraft.text === f.text
                      }
                      onClick={() => {
                        try {
                          if (put(restoreTeacherDraft(f)))
                            notify("已恢复我的改稿，请核对后复制");
                        } catch (e) {
                          notify(String(e));
                        }
                      }}
                    >
                      <RotateCcw size={15} />
                      恢复我的改稿
                    </button>
                  </div>
                  <RefineBar
                    disabled={locked || readOnly || !f.text.trim()}
                    busy={busy}
                    draftText={f.text}
                    onRefine={(instruction, segIdx) =>
                      void refineDraft(instruction, segIdx)
                    }
                  />
                  {pendingProposal && (
                    <RefineProposalBox
                      proposal={pendingProposal}
                      onApply={applyPendingProposal}
                      onReject={rejectPendingProposal}
                    />
                  )}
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
                        <option value="简短">简短反馈</option>
                        <option value="详细">详细反馈</option>
                      </select>
                    </label>
                    <label>
                      语气
                      <select
                        aria-label="语气"
                        value={style}
                        onChange={(e) => setStyle(e.target.value as Style)}
                      >
                        <option value="自然亲切">自然亲切</option>
                        <option value="温和鼓励">温和鼓励</option>
                        <option value="简洁专业">简洁专业</option>
                      </select>
                    </label>
                  </div>
                  <button
                    type="button"
                    className="secondary wide"
                    disabled={busy || !f.text.trim()}
                    onClick={() => void polish("restyle")}
                  >
                    AI 应用语气与篇幅
                  </button>
                  <label className="emoji-toggle-row">
                    <span>
                      文末少量表情
                      <small className="muted">
                        {data.settings.emoji
                          ? "已开启（仅无待办时文末 1 个）"
                          : "表情已关闭（全篇零表情）"}
                      </small>
                    </span>
                    <input
                      type="checkbox"
                      aria-label="文末少量表情"
                      checked={data.settings.emoji}
                      onChange={(e) => {
                        const nextEmoji = e.target.checked;
                        const nextFeedbacks = { ...data.feedbacks };
                        const currentKey = key(f.studentId, f.date);
                        if (!stale && f.text.trim() && nextFeedbacks[currentKey]) {
                          const formatted = formatParentText(f.text, nextEmoji);
                          if (formatted !== f.text) {
                            nextFeedbacks[currentKey] = {
                              ...nextFeedbacks[currentKey],
                              text: formatted,
                              copiedAt: null,
                              updatedAt: new Date().toISOString(),
                            };
                          }
                        }
                        if (
                          save({
                            ...data,
                            settings: { ...data.settings, emoji: nextEmoji },
                            feedbacks: nextFeedbacks,
                          })
                        ) {
                          notify(
                            nextEmoji
                              ? "已开启文末少量表情（有待办或提醒时不显示）"
                              : "已关闭表情并清理当前文案中的表情",
                          );
                        }
                      }}
                    />
                  </label>
                  <div className="draft-actions">
                    <button
                      type="button"
                      disabled={stale || !f.text}
                      onClick={() => editText(compactFeedback(f.text), false)}
                    >
                      一键精简
                    </button>
                    <button
                      type="button"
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
                  {isLocalWorkbench() && (
                    <details className="local-auth-details">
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
                </div>
              </details>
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
                    {f.record.subjectChecks?.[s.id]?.homeworkStatus ||
                      "未选择作业状态"}
                    {f.record.subjectChecks?.[s.id]?.learningNote &&
                      `；${f.record.subjectChecks[s.id]!.learningNote}`}
                    {f.record.details?.[s.id]?.length
                      ? `；${f.record.details[s.id].join("、")}`
                      : ""}
                  </p>
                ))}
                <p>
                  书写：{f.record.handwriting || "未记录"}；纪律：
                  {f.record.discipline || "未记录"}
                </p>
              </div>
            </details>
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
            <p>
              {!locked && nextPending
                ? `复制不代表已发送 · 下一位：${nextPending.name}`
                : "复制不代表已发送，请发给家长后再标记。"}
            </p>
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
