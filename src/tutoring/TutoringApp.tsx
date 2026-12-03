import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  History,
  Lock,
  MessageCircle,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import { today, type Style } from "../domain";
import {
  mergeTutoringImport,
  parseTutoringImport,
  previewTutoringImport,
  type TutoringImportPreview,
} from "../import-data";
import { forwardToWeChat } from "../wechat-share";
import { appendVoiceTranscript } from "../voice-input";
import { pickNarrativeAngle, rememberAngle } from "../voice-style";
import { timeLabel } from "../ui/Common";
import { RefineBar } from "../ui/RefineBar";
import { RefineProposalBox } from "../ui/RefineProposalBox";
import { NoteSplitPanel } from "../ui/NoteSplitPanel";
import { VoiceMicButton } from "../ui/VoiceMicButton";
import {
  applyTutoringSplit,
  splitTutoringNote,
  type TutoringSplitResult,
} from "../note-splitter";
import {
  buildLocalSegmentProposal,
  buildRefineDiff,
  extractFactLocks,
  validateRefineProposal,
  type RefineProposal,
} from "../refine-proposal";
import {
  blankLesson,
  blankSubjectEntry,
  bootTutoringData,
  FOCUS_TAGS,
  HIGHLIGHT_TAGS,
  latestMemoForStudent,
  MASTERY_LEVELS,
  patchTutoringSlot,
  readTutoringSlot,
  saveTutoringData,
  toggleLessonCountedState,
  TUTORING_STORAGE,
  TUTORING_SUBJECTS,
  type TutoringData,
  type TutoringDraftKind,
  type TutoringDraftSlot,
  type TutoringLesson,
  type TutoringStudent,
  type TutoringSubjectEntry,
} from "./domain";
import {
  createPreLessonNotice,
  createTutoringFeedback,
  formatTutoringSectionIcons,
} from "./feedback";

type View = "home" | "lesson" | "history";
type FeedbackKind = TutoringDraftKind;

const SUBJECT_ICON_MAP: Record<string, string> = {
  语文: "📖",
  数学: "📐",
  英语: "🔤",
  物理: "🔬",
  化学: "🧪",
  科学: "🌿",
};

export function TutoringApp({ notify }: { notify: (msg: string) => void }) {
  const [startup] = useState(bootTutoringData);
  const [data, setData] = useState<TutoringData>(startup.data);
  const [storageError, setStorageError] = useState(startup.error);
  const [readOnly, setReadOnly] = useState(startup.readOnly);
  const snapshot = useRef<string | null>(startup.raw);
  const [view, setView] = useState<View>("home");
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [stage, setStage] = useState<"record" | "review">("record");
  const [feedbackKind, setFeedbackKind] = useState<FeedbackKind>("after");
  const [focusedSubject, setFocusedSubject] = useState<string>("");
  const [inlineEditPreview, setInlineEditPreview] = useState(false);
  const [pendingProposal, setPendingProposal] = useState<RefineProposal | null>(
    null,
  );
  const [splitPreview, setSplitPreview] = useState<TutoringSplitResult | null>(
    null,
  );
  const [lessonBeforeSplit, setLessonBeforeSplit] = useState<Pick<
    TutoringLesson,
    "subjectEntries" | "quickNote"
  > | null>(null);
  const [historyStudentId, setHistoryStudentId] = useState<string>("all");
  const [addingStudent, setAddingStudent] = useState(false);
  const [newName, setNewName] = useState("");
  const [newGrade, setNewGrade] = useState("四年级");
  const [newSubjects, setNewSubjects] = useState<string[]>(["语文", "英语"]);
  const [newTotal, setNewTotal] = useState("20");
  const [importPreview, setImportPreview] =
    useState<TutoringImportPreview | null>(null);
  const [importError, setImportError] = useState("");
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== TUTORING_STORAGE) return;
      const next = bootTutoringData();
      if (next.readOnly) {
        setReadOnly(true);
        setStorageError(next.error);
      } else {
        snapshot.current = next.raw;
        setReadOnly(false);
        setStorageError("");
        setData(next.data);
        notify("已同步其他标签页的家教记录");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [notify]);

  const persist = (next: TutoringData): boolean => {
    if (readOnly) {
      setStorageError("当前处于只读保护状态，请先导出备份。");
      return false;
    }
    const result = saveTutoringData(next, snapshot.current);
    if (result.conflict) {
      const fresh = bootTutoringData();
      if (fresh.readOnly) {
        setReadOnly(true);
        setStorageError(fresh.error);
      } else {
        snapshot.current = fresh.raw;
        setData(fresh.data);
        setStorageError("其他标签页已更新家教数据，本次修改未保存，请核对后重试。");
      }
      return false;
    }
    if (!result.ok) {
      setStorageError("保存失败，请检查浏览器存储空间。");
      return false;
    }
    snapshot.current = result.raw ?? null;
    setStorageError("");
    setData(next);
    return true;
  };

  const exportBackup = () => {
    try {
      const raw = readOnly
        ? localStorage.getItem(TUTORING_STORAGE)
        : JSON.stringify(data, null, 2);
      const url = URL.createObjectURL(
        new Blob([raw || ""], { type: "application/json" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `家教备份-${today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("已导出家教完整数据备份（含内部备忘，请勿发给家长）");
    } catch {
      notify("导出失败，请检查浏览器权限");
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError("");
    setImportPreview(null);
    try {
      const rawText = await file.text();
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        throw Error("备份文件已损坏或不是合法 JSON，未修改任何家教数据");
      }
      const incoming = parseTutoringImport(parsedJson);
      setImportPreview(previewTutoringImport(data, incoming));
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "无法读取家教备份文件，未修改原记录",
      );
    } finally {
      if (importInputRef.current) importInputRef.current.value = "";
    }
  };

  const confirmTutoringImport = () => {
    if (!importPreview) return;
    const merged = mergeTutoringImport(data, importPreview.data);
    if (persist(merged.data)) {
      setImportPreview(null);
      setImportError("");
      notify(
        `已导入家教备份：新增 ${merged.addedStudents} 位学员、${merged.addedLessons} 节课次${
          merged.skippedLessons > 0
            ? `，跳过 ${merged.skippedLessons} 条已存在课次（保护原记录）`
            : ""
        }`,
      );
    }
  };

  const activeLesson = data.lessons.find((l) => l.id === activeLessonId) || null;
  const activeStudent = activeLesson
    ? data.students.find((s) => s.id === activeLesson.studentId) || null
    : null;

  const updateLesson = (patch: Partial<TutoringLesson>) => {
    if (!activeLesson) return;
    const updated: TutoringLesson = {
      ...activeLesson,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    persist({
      ...data,
      lessons: data.lessons.map((l) => (l.id === updated.id ? updated : l)),
    });
  };

  const updateSubjectEntry = (
    subject: string,
    patch: Partial<TutoringSubjectEntry>,
  ) => {
    if (!activeLesson) return;
    updateLesson({
      subjectEntries: activeLesson.subjectEntries.map((entry) =>
        entry.subject === subject ? { ...entry, ...patch } : entry,
      ),
    });
  };

  const toggleLessonSubject = (subject: string) => {
    if (!activeLesson) return;
    const exists = activeLesson.subjectEntries.some((e) => e.subject === subject);
    if (exists) {
      if (activeLesson.subjectEntries.length <= 1) {
        notify("至少保留一个辅导科目");
        return;
      }
      const nextEntries = activeLesson.subjectEntries.filter(
        (e) => e.subject !== subject,
      );
      updateLesson({ subjectEntries: nextEntries });
      if (focusedSubject === subject) {
        setFocusedSubject(nextEntries[0]?.subject || "");
      }
    } else {
      updateLesson({
        subjectEntries: [...activeLesson.subjectEntries, blankSubjectEntry(subject)],
      });
      setFocusedSubject(subject);
    }
  };

  const startNewLesson = (student: TutoringStudent) => {
    const created = blankLesson(student, today());
    persist({
      ...data,
      lessons: [created, ...data.lessons],
    });
    setActiveLessonId(created.id);
    setFeedbackKind("after");
    setFocusedSubject(created.subjectEntries[0]?.subject || "");
    setInlineEditPreview(false);
    setStage("record");
    setView("lesson");
    window.scrollTo(0, 0);
  };

  const openLesson = (lesson: TutoringLesson) => {
    setActiveLessonId(lesson.id);
    setFeedbackKind("after");
    setFocusedSubject(lesson.subjectEntries[0]?.subject || "");
    setInlineEditPreview(false);
    setStage(lesson.text ? "review" : "record");
    setView("lesson");
    window.scrollTo(0, 0);
  };

  const buildTextForKind = (
    student: TutoringStudent,
    lesson: TutoringLesson,
    kind: FeedbackKind,
    style: Style,
    length: "简短" | "详细",
    emoji: boolean,
    sectionIcons: boolean,
    angleId?: string,
  ) =>
    kind === "before"
      ? createPreLessonNotice(student, lesson, sectionIcons)
      : createTutoringFeedback(
          student,
          lesson,
          style,
          emoji,
          length,
          sectionIcons,
          angleId,
        );

  const updateActiveSlot = (
    patch: Partial<TutoringDraftSlot>,
    kind: FeedbackKind = feedbackKind,
  ) => {
    if (!activeLesson) return;
    const now = new Date().toISOString();
    persist({
      ...data,
      lessons: data.lessons.map((l) =>
        l.id === activeLesson.id ? patchTutoringSlot(l, kind, patch, now) : l,
      ),
    });
  };

  const generateDraft = (
    overrideStyle?: Style,
    overrideLength?: "简短" | "详细",
    overrideEmoji?: boolean,
    overrideIcons?: boolean,
    overrideKind?: FeedbackKind,
  ) => {
    if (!activeLesson || !activeStudent) return;
    const kind = overrideKind ?? feedbackKind;
    const slot = readTutoringSlot(activeLesson, kind);
    const style = overrideStyle ?? data.settings.style;
    const length = overrideLength ?? data.settings.length;
    const emoji = overrideEmoji ?? data.settings.emoji;
    const sectionIcons = overrideIcons ?? !!data.settings.sectionIcons;
    const angle = pickNarrativeAngle(
      activeLesson.sessionNumber +
        activeStudent.name.charCodeAt(0) +
        (data.settings.recentAngles?.length || 0),
      data.settings.recentAngles || [],
    );
    const angleId = kind === "after" ? angle.id : undefined;
    const text = buildTextForKind(
      activeStudent,
      activeLesson,
      kind,
      style,
      length,
      emoji,
      sectionIcons,
      angleId,
    );
    const now = new Date().toISOString();
    persist({
      ...data,
      settings: {
        ...data.settings,
        ...(angleId
          ? { recentAngles: rememberAngle(data.settings.recentAngles, angleId) }
          : {}),
      },
      lessons: data.lessons.map((l) => {
        if (l.id !== activeLesson.id) return l;
        const patched = patchTutoringSlot(
          l,
          kind,
          {
            text,
            status: slot.status === "已发送" ? "已发送" : "待发送",
            copiedAt: null,
          },
          now,
        );
        return angleId ? { ...patched, angleId } : patched;
      }),
    });
    notify(
      kind === "before"
        ? "已生成课前通知草稿，请核对后发送"
        : "已生成课后反馈草稿，请核对后发送",
    );
  };

  const toggleSectionIcons = (nextIcons: boolean) => {
    if (!activeLesson || !activeStudent) return;
    const slot = readTutoringSlot(activeLesson, feedbackKind);
    const now = new Date().toISOString();
    // D-01: Pure formatting transform on existing text — NEVER overwrite teacher-edited prose
    const text = slot.text.trim()
      ? formatTutoringSectionIcons(slot.text, nextIcons)
      : slot.text;
    const nextManual = slot.lastManualText
      ? formatTutoringSectionIcons(slot.lastManualText, nextIcons)
      : undefined;
    persist({
      ...data,
      settings: { ...data.settings, sectionIcons: nextIcons },
      lessons: data.lessons.map((l) =>
        l.id === activeLesson.id
          ? patchTutoringSlot(
              l,
              feedbackKind,
              {
                text,
                ...(nextManual !== undefined ? { lastManualText: nextManual } : {}),
                copiedAt: null,
              },
              now,
            )
          : l,
      ),
    });
  };

  const applySettingChangeWithDraftGuard = (
    nextSettings: Partial<TutoringData["settings"]>,
    label: string,
  ) => {
    if (!activeLesson || !activeStudent) return;
    const mergedSettings = { ...data.settings, ...nextSettings };
    const slot = readTutoringSlot(activeLesson, feedbackKind);
    const now = new Date().toISOString();
    if (!slot.text.trim()) {
      persist({ ...data, settings: mergedSettings });
      return;
    }
    const candidate = buildTextForKind(
      activeStudent,
      activeLesson,
      feedbackKind,
      mergedSettings.style,
      mergedSettings.length,
      mergedSettings.emoji,
      !!mergedSettings.sectionIcons,
    );
    const hasManualEdit =
      !!slot.lastManualText && slot.lastManualText.trim() === slot.text.trim();
    if (hasManualEdit) {
      persist({ ...data, settings: mergedSettings });
      if (candidate.trim() !== slot.text.trim()) {
        const locks = extractFactLocks(slot.text);
        setPendingProposal({
          original: slot.text,
          proposed: candidate,
          instruction: `按新${label}重排草稿（确认后替换，原手改稿可随时恢复）`,
          source: "local",
          lockedCount: locks.length,
          diff: buildRefineDiff(slot.text, candidate),
        });
        notify(`已更新${label}偏好并保护你的手改稿；如需按新设置替换请确认提案`);
      }
      return;
    }
    persist({
      ...data,
      settings: mergedSettings,
      lessons: data.lessons.map((l) =>
        l.id === activeLesson.id
          ? patchTutoringSlot(l, feedbackKind, { text: candidate, copiedAt: null }, now)
          : l,
      ),
    });
  };

  const restoreLastManualDraft = () => {
    if (!activeLesson) return;
    const slot = readTutoringSlot(activeLesson, feedbackKind);
    if (!slot.lastManualText) return;
    updateActiveSlot(
      { text: slot.lastManualText, copiedAt: null },
      feedbackKind,
    );
    setPendingProposal(null);
    notify("已恢复最近一次手改文案");
  };

  const applyTutoringProposal = () => {
    if (!activeLesson || !pendingProposal) return;
    const slot = readTutoringSlot(activeLesson, feedbackKind);
    if (slot.text.trim() !== pendingProposal.original.trim()) {
      setPendingProposal(null);
      notify("原稿已变动，请重新生成提案");
      return;
    }
    updateActiveSlot(
      {
        text: pendingProposal.proposed,
        ...(slot.lastManualText ? { lastManualText: slot.lastManualText } : {}),
        copiedAt: null,
      },
      feedbackKind,
    );
    setPendingProposal(null);
    notify("已应用新文案提案（仍可点击「恢复最近手改版」找回原稿）");
  };

  const rejectTutoringProposal = () => {
    setPendingProposal(null);
    notify("已放弃精修提案，保留原稿");
  };

  const refineTutoring = (instruction: string, targetSegmentIndex?: number) => {
    if (!activeLesson || !activeStudent || feedbackKind !== "after") return;
    const slot = readTutoringSlot(activeLesson, "after");
    if (!slot.text.trim()) return;
    const proposed = buildLocalSegmentProposal(
      slot.text,
      instruction,
      targetSegmentIndex,
    );
    if (!proposed) {
      notify("当前未连 AI 且该句段暂无可安全微调的本地规则，已保留原稿");
      return;
    }
    const validation = validateRefineProposal(
      slot.text,
      proposed,
      activeLesson.subjectEntries.map((e) => e.detail).join("\n"),
      targetSegmentIndex,
    );
    if (!validation.ok) {
      notify(validation.reason || "精修提案未通过事实锁校验，已保留原稿");
      return;
    }
    const locks = extractFactLocks(slot.text);
    setPendingProposal({
      original: slot.text,
      proposed,
      instruction,
      targetSegmentIndex,
      source: "local",
      lockedCount: locks.length,
      diff: buildRefineDiff(slot.text, proposed),
    });
    notify("已生成精修提案，请核对差异后决定是否应用");
  };

  const handleCopy = async () => {
    if (!activeLesson) return;
    const slot = readTutoringSlot(activeLesson, feedbackKind);
    if (!slot.text.trim()) return;
    try {
      await navigator.clipboard.writeText(slot.text);
      updateActiveSlot({ copiedAt: new Date().toISOString() });
      notify("已复制，请发给家长后再手动标记已发送");
    } catch {
      notify("复制失败，请手动选中文本复制");
    }
  };

  const handleWeChat = async () => {
    if (!activeLesson) return;
    const slot = readTutoringSlot(activeLesson, feedbackKind);
    if (!slot.text.trim()) return;
    const result = await forwardToWeChat(slot.text);
    if (result.copied) updateActiveSlot({ copiedAt: new Date().toISOString() });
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

  const handleMarkSent = () => {
    if (!activeLesson || !activeStudent) return;
    const slot = readTutoringSlot(activeLesson, feedbackKind);
    if (!slot.text.trim()) return;
    const now = new Date().toISOString();
    updateActiveSlot({ status: "已发送", sentAt: now }, feedbackKind);
    notify(
      feedbackKind === "before"
        ? "已标记本节课前通知已发送（不影响课时统计）"
        : "已标记本节课后反馈已发送（课时请按实际授课单独登记）",
    );
  };

  const handleUndoSent = () => {
    if (!activeLesson || !activeStudent) return;
    const slot = readTutoringSlot(activeLesson, feedbackKind);
    if (slot.status !== "已发送") return;
    updateActiveSlot({ status: "待发送", sentAt: null }, feedbackKind);
    notify("已撤销发送标记");
  };

  const handleToggleLessonCounted = () => {
    if (!activeLesson) return;
    const result = toggleLessonCountedState(data, activeLesson.id);
    if (!result) return;
    if (persist(result.next)) {
      notify(
        result.counted
          ? "已登记本节完成授课（已完成课时 +1）"
          : "已撤销本节课时登记",
      );
    }
  };

  const handleDeleteLesson = () => {
    if (!activeLesson) return;
    if (!confirm("删除这节课的记录？此操作不可撤销。")) return;
    persist({
      ...data,
      lessons: data.lessons.filter((l) => l.id !== activeLesson.id),
    });
    setActiveLessonId(null);
    setView("home");
    notify("已删除课次记录");
  };

  const handleAddStudent = () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      notify("请填写学员姓名");
      return;
    }
    const created: TutoringStudent = {
      id: `tut-s-${Date.now()}`,
      name: trimmed,
      grade: newGrade.trim() || "四年级",
      subjects: newSubjects.length ? newSubjects : ["数学"],
      totalLessons: Math.max(1, Number(newTotal) || 20),
      completedLessons: 0,
      active: true,
    };
    persist({ ...data, students: [created, ...data.students] });
    setNewName("");
    setAddingStudent(false);
    notify(`已添加家教学员「${trimmed}」`);
  };

  const pendingCount = data.lessons.filter((l) => l.status === "待发送").length;
  const sentCount = data.lessons.filter((l) => l.status === "已发送").length;

  if (view === "lesson" && activeLesson && activeStudent) {
    const activeSlot = readTutoringSlot(activeLesson, feedbackKind);
    const locked = activeSlot.status === "已发送";
    const prevMemo = latestMemoForStudent(
      data.lessons,
      activeStudent.id,
      activeLesson.id,
    );
    const activeFocusedSubject = activeLesson.subjectEntries.some(
      (e) => e.subject === focusedSubject,
    )
      ? focusedSubject
      : activeLesson.subjectEntries[0]?.subject || "";
    const focusedEntry =
      activeLesson.subjectEntries.find((e) => e.subject === activeFocusedSubject) ||
      activeLesson.subjectEntries[0] ||
      null;

    const switchFeedbackKind = (kind: FeedbackKind) => {
      if (kind === feedbackKind) return;
      setFeedbackKind(kind);
      setInlineEditPreview(false);
      setPendingProposal(null);
    };

    const toggleEntryTag = (
      entry: TutoringSubjectEntry,
      field: "highlights" | "focusAreas",
      tag: string,
    ) => {
      const current = entry[field];
      updateSubjectEntry(entry.subject, {
        [field]: current.includes(tag)
          ? current.filter((t) => t !== tag)
          : [...current, tag],
      });
    };

    const entryHasContent = (entry: TutoringSubjectEntry) =>
      Boolean(
        entry.topic.trim() ||
          entry.mastery ||
          entry.highlights.length ||
          entry.focusAreas.length ||
          entry.detail.trim() ||
          entry.advice.trim(),
      );

    return (
      <div className="editor-page tutoring-editor">
        <div className="tutoring-subbar">
          <button className="back-link" onClick={() => setView("home")}>
            <ChevronLeft size={20} />
            家教工作台
          </button>
          <div className="tutoring-mode-pills" role="group" aria-label="文案类型">
            <button
              type="button"
              className={feedbackKind === "after" ? "active" : ""}
              onClick={() => switchFeedbackKind("after")}
            >
              课后反馈
            </button>
            <button
              type="button"
              className={feedbackKind === "before" ? "active" : ""}
              onClick={() => switchFeedbackKind("before")}
            >
              课前通知
            </button>
          </div>
        </div>

        <div className="editor-identity">
          <div>
            <h1>{activeStudent.name}</h1>
            <span>
              {activeStudent.grade} · 第 {activeLesson.sessionNumber} 次辅导 ·{" "}
              {activeLesson.date}
            </span>
          </div>
          <div className="tutoring-quota-group">
            <span className="tutoring-quota-pill">
              <Lock size={12} />
              已上 {activeStudent.completedLessons}/{activeStudent.totalLessons} 节
            </span>
            <button
              type="button"
              className={`tutoring-count-btn ${activeLesson.lessonCounted ? "is-counted" : ""}`}
              onClick={handleToggleLessonCounted}
            >
              {activeLesson.lessonCounted ? "已记本节课时 · 撤销" : "登记已授课（+1 节）"}
            </button>
          </div>
        </div>

        {prevMemo && (
          <details className="tutoring-prev-memo" open>
            <summary>
              <BookOpen size={15} />
              上次课备忘（第 {prevMemo.sessionNumber} 次 · 仅老师可见）
            </summary>
            <p>{prevMemo.teacherMemo}</p>
          </details>
        )}

        <div className="workflow-bar">
          <div className="steps">
            {(
              [
                { id: "record", label: "记录本节课" },
                { id: "review", label: "复制与发送" },
              ] as const
            ).map((step) => (
              <button
                key={step.id}
                className={stage === step.id ? "current" : ""}
                onClick={() => setStage(step.id)}
              >
                {step.label}
                {stage === step.id && <span className="step-dot" />}
              </button>
            ))}
          </div>
          <span className="saved-label">
            <Check size={16} />
            自动保存在本机
          </span>
        </div>

        {locked && (
          <div className="success-inline">
            <Check size={16} />
            {feedbackKind === "before" ? "课前通知已发送" : "课后反馈已发送"} ·{" "}
            {timeLabel(activeSlot.sentAt)}
            <button onClick={handleUndoSent}>撤销发送确认</button>
          </div>
        )}

        {stage === "record" && (
          <div className="record-layout">
            <div className="record-main-col">
              <fieldset disabled={locked} className="record-fieldset">
                <section className="surface record-form tutoring-form">
                  <div className="quick-voice-card">
                    <div className="quick-voice-head">
                      <div>
                        <label htmlFor="tutoring-quick-note">
                          <span aria-hidden="true">🎙️ </span>一句话语音速记（选填）
                        </label>
                        <small className="muted">
                          口述整节课亮点与提醒，不填细项也能直接出稿
                        </small>
                      </div>
                      <VoiceMicButton
                        label="语音速记本节辅导"
                        targetId="tutoring-quick-note"
                        disabled={locked}
                        contextKey={`${activeLesson.id}:${activeLesson.sessionNumber}:${activeLesson.date}:${activeLesson.updatedAt}`}
                        onTranscript={(chunk) =>
                          updateLesson({
                            quickNote: appendVoiceTranscript(
                              activeLesson.quickNote || "",
                              chunk,
                            ),
                          })
                        }
                        onNotify={notify}
                      />
                    </div>
                    <textarea
                      id="tutoring-quick-note"
                      inputMode="text"
                      enterKeyHint="done"
                      placeholder="点「输入法语音」用手机键盘🎤或 Win+H 说话，例如：语文阅读理解能独立找线索但表达需加强；英语听写U5单词已掌握……"
                      value={activeLesson.quickNote || ""}
                      onChange={(e) => {
                        setSplitPreview(null);
                        updateLesson({ quickNote: e.target.value });
                      }}
                    />
                    {(() => {
                      const noteText = (activeLesson.quickNote || "").trim();
                      if ((!noteText && !lessonBeforeSplit) || locked) return null;
                      const detected = noteText
                        ? splitTutoringNote(activeLesson.quickNote || "")
                        : null;
                      const detectedCount = detected?.candidates.length || 0;
                      return (
                        <div className="note-split-trigger-row">
                          {noteText && (
                            <button
                              type="button"
                              className={`choice note-split-btn ${detectedCount > 0 && !splitPreview ? "has-detected" : ""}`}
                              onClick={() =>
                                setSplitPreview(
                                  detected || splitTutoringNote(activeLesson.quickNote || ""),
                                )
                              }
                            >
                              {detectedCount > 0
                                ? `检测到 ${detectedCount} 条分科速记 · 一键拆科确认`
                                : "拆科预览（显式科目词）"}
                            </button>
                          )}
                          {lessonBeforeSplit && (
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => {
                                updateLesson({
                                  subjectEntries: lessonBeforeSplit.subjectEntries,
                                  quickNote: lessonBeforeSplit.quickNote,
                                });
                                setLessonBeforeSplit(null);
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
                          subjectLabel: c.subject,
                          rawClause: c.rawClause,
                          candidateMeta: c.candidateMastery
                            ? `候选掌握度：${c.candidateMastery}`
                            : undefined,
                          candidateText: c.candidateDetail,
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
                          setLessonBeforeSplit({
                            subjectEntries: activeLesson.subjectEntries,
                            quickNote: activeLesson.quickNote,
                          });
                          updateLesson(
                            applyTutoringSplit(activeLesson, accepted, remaining),
                          );
                          setSplitPreview(null);
                          notify(`已按确认结果填入 ${accepted.length} 条科目记录`);
                        }}
                        onCancel={() => setSplitPreview(null)}
                      />
                    )}
                  </div>

                  <div className="tutoring-meta-grid">
                    <label className="subject-status-label">
                      第几次辅导
                      <input
                        type="number"
                        min={1}
                        value={activeLesson.sessionNumber}
                        onChange={(e) =>
                          updateLesson({
                            sessionNumber: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                      />
                    </label>
                    <label className="subject-status-label">
                      上课日期
                      <input
                        type="date"
                        value={activeLesson.date}
                        onChange={(e) => updateLesson({ date: e.target.value })}
                      />
                    </label>
                    <label className="subject-status-label">
                      课时
                      <input
                        type="text"
                        value={activeLesson.duration}
                        placeholder="如 2 小时"
                        onChange={(e) => updateLesson({ duration: e.target.value })}
                      />
                    </label>
                  </div>

                  <div className="tutoring-field-group">
                    <p className="field-caption">
                      本节辅导科目 <small>点科目切入详情，点 + 增减科目</small>
                    </p>
                    <div className="tutoring-subject-tabs">
                      {activeLesson.subjectEntries.map((entry) => {
                        const isFocused = entry.subject === activeFocusedSubject;
                        const filled = entryHasContent(entry);
                        return (
                          <button
                            type="button"
                            key={entry.subject}
                            className={`tutoring-subject-tab ${isFocused ? "is-focused" : ""}`}
                            onClick={() => setFocusedSubject(entry.subject)}
                          >
                            <span aria-hidden="true">
                              {SUBJECT_ICON_MAP[entry.subject] || "📌"}
                            </span>
                            <span>{entry.subject}</span>
                            {filled && (
                              <Check size={13} aria-label={`${entry.subject}已填`} />
                            )}
                          </button>
                        );
                      })}
                      {TUTORING_SUBJECTS.filter(
                        (subj) =>
                          !activeLesson.subjectEntries.some((e) => e.subject === subj),
                      ).map((subj) => (
                        <button
                          type="button"
                          key={subj}
                          className="choice"
                          onClick={() => toggleLessonSubject(subj)}
                        >
                          + {subj}
                        </button>
                      ))}
                    </div>
                  </div>

                  {focusedEntry && (
                    <section
                      key={focusedEntry.subject}
                      className="surface subject-record-card tutoring-subject-block"
                    >
                      <div className="subject-card-heading">
                        <h2>
                          <span aria-hidden="true">
                            {SUBJECT_ICON_MAP[focusedEntry.subject] || "📌"}{" "}
                          </span>
                          {focusedEntry.subject}方面
                        </h2>
                        <div className="extra-status-pills">
                          <span>{focusedEntry.mastery || "选填掌握度"}</span>
                          {activeLesson.subjectEntries.length > 1 && (
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => toggleLessonSubject(focusedEntry.subject)}
                            >
                              移除此科
                            </button>
                          )}
                        </div>
                      </div>

                      <label className="subject-note-label">
                        本节内容 / 主题
                        <input
                          type="text"
                          className="tutoring-topic-input"
                          placeholder={`例如：${focusedEntry.subject === "语文" ? "阅读理解训练" : focusedEntry.subject === "英语" ? "听写U5单词并预习U6新词" : "两位数乘两位数笔算"}`}
                          value={focusedEntry.topic}
                          onChange={(e) =>
                            updateSubjectEntry(focusedEntry.subject, {
                              topic: e.target.value,
                            })
                          }
                        />
                      </label>

                      <div className="tutoring-field-group">
                        <p className="field-caption">掌握程度</p>
                        <div className="choices">
                          {MASTERY_LEVELS.map((level) => (
                            <button
                              type="button"
                              key={level}
                              className={
                                focusedEntry.mastery === level ? "choice chosen" : "choice"
                              }
                              onClick={() =>
                                updateSubjectEntry(focusedEntry.subject, {
                                  mastery: focusedEntry.mastery === level ? "" : level,
                                })
                              }
                            >
                              {level}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="tutoring-field-group">
                        <p className="field-caption">
                          亮点表现 <small>可多选</small>
                        </p>
                        <div className="choices">
                          {HIGHLIGHT_TAGS.map((tag) => (
                            <button
                              type="button"
                              key={tag}
                              className={
                                focusedEntry.highlights.includes(tag)
                                  ? "choice chosen"
                                  : "choice"
                              }
                              onClick={() =>
                                toggleEntryTag(focusedEntry, "highlights", tag)
                              }
                            >
                              {tag}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="tutoring-field-group">
                        <p className="field-caption">
                          需加强点 <small>可多选</small>
                        </p>
                        <div className="choices">
                          {FOCUS_TAGS.map((tag) => (
                            <button
                              type="button"
                              key={tag}
                              className={
                                focusedEntry.focusAreas.includes(tag)
                                  ? "choice chosen"
                                  : "choice"
                              }
                              onClick={() =>
                                toggleEntryTag(focusedEntry, "focusAreas", tag)
                              }
                            >
                              {tag}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="subject-note-label">
                        <label htmlFor={`tutoring-detail-${focusedEntry.subject}`}>
                          具体表现 / 课上情况 <small>选填 · 支持语音输入</small>
                        </label>
                        <div className="voice-textarea-box">
                          <textarea
                            id={`tutoring-detail-${focusedEntry.subject}`}
                            aria-label={`${focusedEntry.subject}具体表现`}
                            placeholder="写一两句具体观察，比如哪里做得好、哪一步卡住以及课上怎么带他理顺的。"
                            value={focusedEntry.detail}
                            onChange={(e) =>
                              updateSubjectEntry(focusedEntry.subject, {
                                detail: e.target.value,
                              })
                            }
                          />
                          <div className="voice-textarea-footer">
                            <VoiceMicButton
                              label={`语音输入${focusedEntry.subject}表现`}
                              disabled={locked}
                              compact
                              showHint
                              contextKey={`${activeLesson.id}:${activeLesson.sessionNumber}:${activeLesson.date}:${activeLesson.updatedAt}`}
                              onTranscript={(chunk) =>
                                updateSubjectEntry(focusedEntry.subject, {
                                  detail: appendVoiceTranscript(
                                    focusedEntry.detail,
                                    chunk,
                                  ),
                                })
                              }
                              onNotify={notify}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="subject-note-label">
                        <label htmlFor={`tutoring-advice-${focusedEntry.subject}`}>
                          平时建议 / 课后巩固 <small>选填 · 支持语音输入</small>
                        </label>
                        <div className="voice-textarea-box">
                          <textarea
                            id={`tutoring-advice-${focusedEntry.subject}`}
                            aria-label={`${focusedEntry.subject}平时建议`}
                            placeholder="如：平时多读课外书并试着复述故事，或明天重做错题本上 2 道题。"
                            value={focusedEntry.advice}
                            onChange={(e) =>
                              updateSubjectEntry(focusedEntry.subject, {
                                advice: e.target.value,
                              })
                            }
                          />
                          <div className="voice-textarea-footer">
                            <VoiceMicButton
                              label={`语音输入${focusedEntry.subject}建议`}
                              disabled={locked}
                              compact
                              showHint
                              contextKey={`${activeLesson.id}:${activeLesson.sessionNumber}:${activeLesson.date}:${activeLesson.updatedAt}`}
                              onTranscript={(chunk) =>
                                updateSubjectEntry(focusedEntry.subject, {
                                  advice: appendVoiceTranscript(
                                    focusedEntry.advice,
                                    chunk,
                                  ),
                                })
                              }
                              onNotify={notify}
                            />
                          </div>
                        </div>
                      </div>
                    </section>
                  )}

                  <details className="tutoring-private-memo">
                    <summary>
                      <Lock size={14} />
                      老师内部备忘（仅自己可见，绝不写入家长文案）
                      <ChevronDown size={16} />
                    </summary>
                    <textarea
                      placeholder="记下节课先抽查什么、接下来讲哪一章……"
                      value={activeLesson.teacherMemo}
                      onChange={(e) => updateLesson({ teacherMemo: e.target.value })}
                    />
                  </details>
                </section>
              </fieldset>

              <div className="sticky-action">
                <button
                  className="primary wide"
                  disabled={locked}
                  onClick={() => generateDraft()}
                >
                  {feedbackKind === "before" ? "生成课前通知" : "生成课后反馈"}
                </button>
                <p>老师内部备忘与剩余课时绝不发给家长；发送文案不会自动扣课时</p>
              </div>

              {activeSlot.text && (
                <section
                  className="surface mobile-inline-preview"
                  aria-label="移动端快捷预览与发送"
                >
                  <div className="preview-topbar">
                    <div className="preview-heading">
                      <h2>
                        {feedbackKind === "before" ? "课前通知预览" : "课后反馈预览"}
                      </h2>
                      <span className="draft-source-pill">
                        约 {activeSlot.text.replace(/\s+/g, "").length} 字
                      </span>
                    </div>
                    {!locked && (
                      <label className="inline-edit-toggle">
                        <input
                          type="checkbox"
                          checked={inlineEditPreview}
                          onChange={(e) => setInlineEditPreview(e.target.checked)}
                        />
                        <span>直接编辑</span>
                      </label>
                    )}
                  </div>
                  <div className="wechat-preview-frame">
                    <div className="wechat-frame-header">
                      <MessageCircle size={13} />
                      <span>微信气泡预览</span>
                      {activeSlot.copiedAt && !locked && (
                        <span className="wechat-copied-tag">已复制 · 待确认发送</span>
                      )}
                    </div>
                    <div className="wechat-bubble">
                      {inlineEditPreview && !locked ? (
                        <textarea
                          className="desktop-preview-textarea"
                          aria-label="家教快捷预览编辑"
                          value={activeSlot.text}
                          onChange={(e) =>
                            updateActiveSlot({
                              text: e.target.value,
                              lastManualText: e.target.value,
                              copiedAt: null,
                            })
                          }
                        />
                      ) : (
                        <p className="desktop-preview-text">{activeSlot.text}</p>
                      )}
                    </div>
                  </div>
                  <div className="desktop-preview-actions">
                    <div className="desktop-preview-copy-row">
                      <button
                        type="button"
                        className="wechat-share-btn wide"
                        onClick={() => void handleWeChat()}
                      >
                        <MessageCircle size={16} />
                        转发到微信
                      </button>
                      <button
                        type="button"
                        className="secondary wide"
                        onClick={handleCopy}
                      >
                        <Copy size={16} />
                        {activeSlot.copiedAt ? "再次复制" : "复制文案"}
                      </button>
                    </div>
                    {!locked && (
                      <button
                        type="button"
                        className="primary wide cockpit-mark-btn"
                        onClick={handleMarkSent}
                      >
                        标记已发送
                      </button>
                    )}
                  </div>
                </section>
              )}
            </div>

            <aside className="desktop-draft-preview surface">
              <div className="preview-topbar">
                <div className="preview-heading">
                  <h2>{feedbackKind === "before" ? "课前通知预览" : "家长反馈预览"}</h2>
                  <span className="draft-source-pill">
                    {activeSlot.text
                      ? `约 ${activeSlot.text.replace(/\s+/g, "").length} 字`
                      : "家教模板"}
                  </span>
                </div>
                {!locked && (
                  <div className="extra-status-pills">
                    <label className="inline-edit-toggle">
                      <input
                        type="checkbox"
                        checked={!!data.settings.sectionIcons}
                        onChange={(e) => toggleSectionIcons(e.target.checked)}
                      />
                      <span>轻图标</span>
                    </label>
                    {activeSlot.text && (
                      <label className="inline-edit-toggle">
                        <input
                          type="checkbox"
                          checked={inlineEditPreview}
                          onChange={(e) => setInlineEditPreview(e.target.checked)}
                        />
                        <span>就地微调</span>
                      </label>
                    )}
                  </div>
                )}
              </div>

              <div className="wechat-preview-frame">
                <div className="wechat-frame-header">
                  <MessageCircle size={13} />
                  <span>微信长文气泡预览</span>
                  {activeSlot.copiedAt && !locked && (
                    <span className="wechat-copied-tag">已复制 · 待确认发送</span>
                  )}
                </div>
                <div className="wechat-bubble">
                  {inlineEditPreview && activeSlot.text && !locked ? (
                    <textarea
                      className="desktop-preview-textarea"
                      aria-label="桌面家教预览微调"
                      value={activeSlot.text}
                      onChange={(e) =>
                        updateActiveSlot({
                          text: e.target.value,
                          lastManualText: e.target.value,
                          copiedAt: null,
                        })
                      }
                    />
                  ) : (
                    <p
                      className={`desktop-preview-text ${!activeSlot.text ? "is-empty" : ""}`}
                    >
                      {activeSlot.text ||
                        `填写左侧本节课内容后，点击「${feedbackKind === "before" ? "生成课前通知" : "生成课后反馈"}」。`}
                    </p>
                  )}
                </div>
              </div>

              {activeSlot.text && (
                <div className="desktop-preview-actions">
                  <div className="desktop-preview-copy-row">
                    <button
                      className="wechat-share-btn wide"
                      onClick={() => void handleWeChat()}
                    >
                      <MessageCircle size={16} />
                      转发到微信
                    </button>
                    <button className="secondary wide" onClick={handleCopy}>
                      <Copy size={16} />
                      {activeSlot.copiedAt ? "再次复制" : "复制反馈"}
                    </button>
                  </div>
                  {!locked && (
                    <button
                      className="primary wide cockpit-mark-btn"
                      onClick={handleMarkSent}
                    >
                      标记已发送
                    </button>
                  )}
                  {!locked &&
                    activeSlot.lastManualText &&
                    activeSlot.lastManualText !== activeSlot.text && (
                      <button
                        type="button"
                        className="text-button preview-edit-link"
                        onClick={restoreLastManualDraft}
                      >
                        <RotateCcw size={14} />
                        恢复最近手改版
                      </button>
                    )}
                  {!locked && feedbackKind === "after" && (
                    <details className="review-more preview-adjust-details">
                      <summary>
                        调整文案
                        <ChevronDown size={15} />
                      </summary>
                      <div className="preview-adjust-body">
                        <RefineBar
                          disabled={locked || !activeSlot.text.trim()}
                          draftText={activeSlot.text}
                          onRefine={refineTutoring}
                        />
                        {pendingProposal && (
                          <RefineProposalBox
                            proposal={pendingProposal}
                            onApply={applyTutoringProposal}
                            onReject={rejectTutoringProposal}
                          />
                        )}
                        <button
                          type="button"
                          className="text-button preview-edit-link"
                          onClick={() => setStage("review")}
                        >
                          更多篇幅 / 语气设置
                        </button>
                      </div>
                    </details>
                  )}
                </div>
              )}
            </aside>
          </div>
        )}

        {stage === "review" && (
          <>
            <section className="surface review-panel">
              <div className="section-heading">
                <div className="review-title-group">
                  <h2>
                    {locked
                      ? feedbackKind === "before"
                        ? "已发送课前通知"
                        : "已发送反馈"
                      : "复制与发送"}
                  </h2>
                  <span className="draft-source-pill">
                    {activeSlot.text
                      ? `约 ${activeSlot.text.replace(/\s+/g, "").length} 字`
                      : "家教模板"}
                  </span>
                </div>
                {!locked && (
                  <label className="inline-edit-toggle">
                    <input
                      type="checkbox"
                      checked={!!data.settings.sectionIcons}
                      onChange={(e) => toggleSectionIcons(e.target.checked)}
                    />
                    <span>轻分节图标</span>
                  </label>
                )}
              </div>
              <fieldset disabled={locked}>
                <div className="wechat-preview-frame review-wechat-frame">
                  <div className="wechat-frame-header">
                    <MessageCircle size={13} />
                    <span>微信长文气泡预览 · 可直接微调</span>
                    {activeSlot.copiedAt && !locked && (
                      <span className="wechat-copied-tag">已复制 · 待确认发送</span>
                    )}
                  </div>
                  <div className="wechat-bubble">
                    <textarea
                      className="feedback-text tutoring-feedback-text"
                      aria-label="家教反馈文案"
                      value={activeSlot.text}
                      placeholder="可返回上一页生成草稿，或直接编写文案。"
                      onChange={(e) =>
                        updateActiveSlot({
                          text: e.target.value,
                          lastManualText: e.target.value,
                          status: activeSlot.status === "已发送" ? "已发送" : "待发送",
                          copiedAt: null,
                        })
                      }
                    />
                  </div>
                </div>
                <button
                  type="button"
                  className="wechat-share-btn wide review-wechat-btn"
                  disabled={!activeSlot.text.trim()}
                  onClick={() => void handleWeChat()}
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
                    <div className="draft-actions primary-tools">
                      <button type="button" onClick={() => generateDraft()}>
                        <RotateCcw size={15} />
                        重新生成
                      </button>
                      {activeSlot.lastManualText &&
                        activeSlot.lastManualText !== activeSlot.text && (
                          <button
                            type="button"
                            onClick={restoreLastManualDraft}
                          >
                            <RotateCcw size={15} />
                            恢复最近手改版
                          </button>
                        )}
                    </div>
                    {feedbackKind === "after" && (
                      <RefineBar
                        disabled={locked || !activeSlot.text.trim()}
                        draftText={activeSlot.text}
                        onRefine={refineTutoring}
                      />
                    )}
                    {pendingProposal && (
                      <RefineProposalBox
                        proposal={pendingProposal}
                        onApply={applyTutoringProposal}
                        onReject={rejectTutoringProposal}
                      />
                    )}
                    <div className="draft-options">
                      <label>
                        篇幅
                        <select
                          aria-label="家教篇幅"
                          value={data.settings.length}
                          onChange={(e) =>
                            applySettingChangeWithDraftGuard(
                              { length: e.target.value as "简短" | "详细" },
                              "篇幅",
                            )
                          }
                        >
                          <option value="详细">详细温暖版（推荐）</option>
                          <option value="简短">精简版</option>
                        </select>
                      </label>
                      <label>
                        语气
                        <select
                          aria-label="家教语气"
                          value={data.settings.style}
                          onChange={(e) =>
                            applySettingChangeWithDraftGuard(
                              { style: e.target.value as Style },
                              "语气",
                            )
                          }
                        >
                          <option value="自然亲切">自然亲切</option>
                          <option value="温和鼓励">温和鼓励</option>
                          <option value="简洁专业">简洁专业</option>
                        </select>
                      </label>
                    </div>
                    <label className="emoji-toggle-row">
                      <span>
                        轻分节图标（家教长文）
                        <small className="muted">
                          {data.settings.sectionIcons
                            ? "已开启（📖 语文方面 / 💡 另外提醒）"
                            : "纯净文字模式（无分节图标）"}
                        </small>
                      </span>
                      <input
                        type="checkbox"
                        checked={!!data.settings.sectionIcons}
                        onChange={(e) => toggleSectionIcons(e.target.checked)}
                      />
                    </label>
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
                        checked={data.settings.emoji}
                        onChange={(e) =>
                          applySettingChangeWithDraftGuard(
                            { emoji: e.target.checked },
                            "表情",
                          )
                        }
                      />
                    </label>
                  </div>
                </details>
              </fieldset>
            </section>

            <div className="sticky-action send-actions">
              <button
                className="secondary wide"
                disabled={!activeSlot.text.trim()}
                onClick={handleCopy}
              >
                <Copy size={17} />
                {activeSlot.copiedAt ? "再次复制" : "复制反馈"}
              </button>
              {!locked ? (
                <button
                  className="primary wide cockpit-mark-btn"
                  disabled={!activeSlot.text.trim()}
                  onClick={handleMarkSent}
                >
                  标记已发送
                </button>
              ) : (
                <button className="primary wide" onClick={() => setView("home")}>
                  返回家教工作台
                </button>
              )}
              <p>复制或转发不代表已发送；发送文案不会自动加减课时。</p>
            </div>
          </>
        )}

        <button className="delete-feedback" onClick={handleDeleteLesson}>
          <Trash2 size={13} />
          删除本节课记录
        </button>
      </div>
    );
  }

  if (view === "history") {
    const filtered = data.lessons
      .filter((l) => historyStudentId === "all" || l.studentId === historyStudentId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));

    return (
      <div className="page tutoring-page">
        <div className="tutoring-subbar">
          <button className="back-link" onClick={() => setView("home")}>
            <ChevronLeft size={20} />
            家教工作台
          </button>
        </div>
        <div className="page-title">
          <h1>家教历史课次</h1>
          <span>共 {filtered.length} 节</span>
        </div>
        <div className="segments tutoring-filter">
          <button
            className={historyStudentId === "all" ? "selected" : ""}
            onClick={() => setHistoryStudentId("all")}
          >
            全部学员
          </button>
          {data.students.map((s) => (
            <button
              key={s.id}
              className={historyStudentId === s.id ? "selected" : ""}
              onClick={() => setHistoryStudentId(s.id)}
            >
              {s.name}
            </button>
          ))}
        </div>
        <div className="tutoring-history-list">
          {filtered.map((l) => {
            const stu = data.students.find((s) => s.id === l.studentId);
            const subjectsSummary = l.subjectEntries
              .map((e) => (e.topic ? `${e.subject}（${e.topic}）` : e.subject))
              .join(" · ");
            return (
              <section key={l.id} className="surface tutoring-history-card">
                <div className="tutoring-card-top">
                  <div>
                    <strong>{stu?.name || "未知学员"}</strong>
                    <span className="muted">
                      {" "}
                      · 第 {l.sessionNumber} 次 · {l.date}
                    </span>
                  </div>
                  <span className={`badge badge-${l.status}`}>{l.status}</span>
                </div>
                <p className="tutoring-topic-line">{subjectsSummary || "未填写内容"}</p>
                {l.text && <p className="tutoring-preview-snippet">{l.text}</p>}
                {l.teacherMemo && (
                  <p className="tutoring-memo-chip">
                    <Lock size={12} /> 老师备忘：{l.teacherMemo}
                  </p>
                )}
                <button className="text-button" onClick={() => openLesson(l)}>
                  打开查看 / 编辑 <ChevronRight size={14} />
                </button>
              </section>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="page tutoring-page">
      <div className="page-title">
        <h1>家教工作台</h1>
        <span className="draft-source-pill">家教记录保存在本机</span>
      </div>
      <p className="xiaofu-intro">
        单节多科辅导、课前/课后分槽保存与独立课时登记；与晚托数据物理隔离，备课备忘与剩余课时仅自己可见
      </p>

      <div className="xiaofu-stats" aria-label="家教概览">
        <div>
          <span>已发反馈</span>
          <strong>{sentCount}</strong>
          <small>累计已发送课次</small>
        </div>
        <div>
          <span>待发送</span>
          <strong>{pendingCount}</strong>
          <small>草稿尚未标记</small>
        </div>
      </div>

      {storageError && (
        <div className="save-error" role="alert">
          <span>{storageError}</span>
          <button onClick={exportBackup}>导出备份</button>
        </div>
      )}
      <div className="growth-entry-links">
        <button disabled={readOnly} onClick={() => setAddingStudent((v) => !v)}>
          <span>
            <Plus size={15} style={{ verticalAlign: "-2px", marginRight: 4 }} />
            添加家教学员
          </span>
          <ChevronRight size={15} />
        </button>
        <button
          onClick={() => {
            setHistoryStudentId("all");
            setView("history");
          }}
        >
          <span>
            <History size={15} style={{ verticalAlign: "-2px", marginRight: 4 }} />
            全部历史课次
          </span>
          <ChevronRight size={15} />
        </button>
        <button onClick={exportBackup}>
          <span>
            <Download size={15} style={{ verticalAlign: "-2px", marginRight: 4 }} />
            导出家教备份 JSON
          </span>
          <ChevronRight size={15} />
        </button>
        <button
          disabled={readOnly}
          onClick={() => importInputRef.current?.click()}
        >
          <span>
            <Upload size={15} style={{ verticalAlign: "-2px", marginRight: 4 }} />
            导入家教备份
          </span>
          <ChevronRight size={15} />
        </button>
        <input
          ref={importInputRef}
          type="file"
          accept=".json,application/json"
          aria-label="选择家教备份文件"
          style={{ display: "none" }}
          onChange={(e) => void handleImportFile(e.target.files?.[0])}
        />
      </div>

      {importError && (
        <div className="save-error" role="alert">
          <span>{importError}</span>
          <button type="button" onClick={() => setImportError("")}>
            关闭
          </button>
        </div>
      )}

      {importPreview && (
        <section className="surface tutoring-import-preview" role="region" aria-label="家教备份导入预览">
          <h2>家教备份导入预览</h2>
          <p className="muted">
            备份共含 {importPreview.studentsCount} 位学员、{importPreview.lessonsCount} 节课次。
            本次将新增 <b>{importPreview.newStudents}</b> 位学员、<b>{importPreview.newLessons}</b> 节课次
            {importPreview.matchedStudents > 0 ? `（匹配已有学员 ${importPreview.matchedStudents} 位）` : ""}。
          </p>
          {importPreview.skippedLessons > 0 && (
            <div className="note-split-ambiguous">
              <strong>
                已自动保护 {importPreview.skippedLessons} 条已存在课次（将跳过，不覆盖原记录）：
              </strong>
              <ul>
                {importPreview.conflicts.slice(0, 6).map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="note-split-actions">
            <button
              type="button"
              className="primary"
              disabled={importPreview.newStudents === 0 && importPreview.newLessons === 0}
              onClick={confirmTutoringImport}
            >
              确认导入家教备份
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => setImportPreview(null)}
            >
              取消
            </button>
          </div>
        </section>
      )}

      {addingStudent && (
        <section className="surface tutoring-add-card">
          <h2>新增家教学员</h2>
          <div className="tutoring-meta-grid">
            <label className="subject-status-label">
              学员姓名
              <input
                type="text"
                placeholder="如：沈知夏"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </label>
            <label className="subject-status-label">
              年级
              <input
                type="text"
                value={newGrade}
                onChange={(e) => setNewGrade(e.target.value)}
              />
            </label>
            <label className="subject-status-label">
              总课时（节）
              <input
                type="number"
                min={1}
                value={newTotal}
                onChange={(e) => setNewTotal(e.target.value)}
              />
            </label>
          </div>
          <div className="tutoring-field-group">
            <p className="field-caption">常辅导科目（可多选）</p>
            <div className="choices">
              {TUTORING_SUBJECTS.map((subj) => (
                <button
                  type="button"
                  key={subj}
                  className={newSubjects.includes(subj) ? "choice chosen" : "choice"}
                  onClick={() =>
                    setNewSubjects((prev) =>
                      prev.includes(subj)
                        ? prev.filter((x) => x !== subj)
                        : [...prev, subj],
                    )
                  }
                >
                  {subj}
                </button>
              ))}
            </div>
          </div>
          <div className="draft-actions">
            <button className="primary" onClick={handleAddStudent}>
              保存学员
            </button>
            <button className="secondary" onClick={() => setAddingStudent(false)}>
              取消
            </button>
          </div>
        </section>
      )}

      <section className="tutoring-student-grid">
        {data.students.map((s) => {
          const stuLessons = data.lessons.filter((l) => l.studentId === s.id);
          const memo = latestMemoForStudent(data.lessons, s.id);
          const remaining = Math.max(0, s.totalLessons - s.completedLessons);
          return (
            <div key={s.id} className="surface tutoring-student-card">
              <div className="tutoring-card-top">
                <div className="tutoring-student-head">
                  <span className="initial-avatar">{s.name[0]}</span>
                  <div>
                    <strong>{s.name}</strong>
                    <div className="muted">
                      {s.grade} · {s.subjects.join(" / ")}
                    </div>
                  </div>
                </div>
                <span className="tutoring-quota-pill">
                  <Lock size={11} /> 剩 {remaining} 节
                </span>
              </div>
              {memo ? (
                <p className="tutoring-memo-chip">
                  <BookOpen size={12} /> 上次备忘：{memo.teacherMemo}
                </p>
              ) : (
                <p className="muted tutoring-empty-memo">暂无上次备忘，点下方开始记课</p>
              )}
              <div className="tutoring-card-actions">
                <button className="primary" onClick={() => startNewLesson(s)}>
                  记第 {s.completedLessons + 1} 次课
                </button>
                <button
                  className="secondary"
                  onClick={() => {
                    setHistoryStudentId(s.id);
                    setView("history");
                  }}
                >
                  历次记录 ({stuLessons.length})
                </button>
              </div>
            </div>
          );
        })}
      </section>

      <p className="footnote">
        <Check size={14} /> 独立本机 Demo 存储（{TUTORING_STORAGE}），不影响晚托数据
      </p>
    </div>
  );
}
