import { TutoringApp } from "./tutoring/TutoringApp";
import { ThemeControl, useTheme } from "./ui/ThemeControl";
import { AiConnectButton, AiConnectModal } from "./ui/AiConnectModal";
import {
  EMPTY_SERVER_AI_STATUS,
  fetchServerAiStatus,
  scrubLegacyCustomAiStorage,
  type AiConnectionState,
  type ServerAiStatus,
} from "./ai-providers";
import { confirmLeave } from "./leave-guard";
import { rememberAngle } from "./voice-style";
import { GrowthProvider } from "./ui/GrowthContext";
import { GrowthPage, WeeklyPage } from "./ui/GrowthPages";
import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  FileText,
  Send,
  History,
  Grid2X2,
  Leaf,
  ChevronLeft,
  TrendingUp,
  Users,
  Settings,
  Check,
  X,
} from "lucide-react";
import {
  type Data,
  type Feedback,
  readData,
  validData,
  hydrateData,
  transition,
  initial,
  key,
  STORAGE,
} from "./domain";
import { WorkbenchContext, type Page, type Stage } from "./store";
import { DatePicker } from "./ui/Common";
import {
  Home,
  Pending,
  HistoryPage,
  More,
  Students,
  SettingsPage,
} from "./ui/Pages";
import { Editor } from "./ui/Editor";
import { ConfirmHost } from "./ui/ConfirmDialog";
import { today } from "./domain";
function boot() {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE);
    const data = raw ? hydrateData(JSON.parse(raw)) : initial();
    if (!validData(data)) throw Error("Invalid data");
    return { data: data as Data, error: "", raw };
  } catch {
    return {
      data: initial(),
      error: "本机数据无法读取，已暂停写入以保护原数据。请先导出备份。",
      raw,
    };
  }
}
const links = [
  { id: "today" as Page, label: "今日", icon: CalendarDays },
  { id: "pending" as Page, label: "待发", icon: Send },
  { id: "history" as Page, label: "历史", icon: History },
  { id: "more" as Page, label: "更多", icon: Grid2X2 },
];
export default function App() {
  const [startup] = useState(boot),
    [data, setData] = useState(startup.data),
    [error, setError] = useState(startup.error),
    [readonly, setReadonly] = useState(!!startup.error),
    [deskMode, setDeskMode] = useState<"afterSchool" | "tutoring">("afterSchool"),
    [page, setPage] = useState<Page>("today"),
    [date, updateDate] = useState(today()),
    [selection, setSelection] = useState<{
      id: string;
      date: string;
      stage: Stage;
    } | null>(null),
    [toast, setToast] = useState(""),
    [lastSent, setLastSent] = useState<Feedback | null>(null),
    [aiLoaded, setAiLoaded] = useState(false),
    [serverAiStatus, setServerAiStatus] = useState<ServerAiStatus>(
      EMPTY_SERVER_AI_STATUS,
    ),
    [aiAccessToken, setAiAccessToken] = useState(""),
    [aiModalState, setAiModalState] = useState({
      testing: false,
      dirty: false,
      failed: false,
    }),
    [aiModalOpen, setAiModalOpen] = useState(false);

  const aiConnectionState: AiConnectionState = aiModalState.testing
    ? "testing"
    : aiModalState.failed && serverAiStatus.state !== "verified"
      ? "unavailable"
      : aiModalState.dirty && serverAiStatus.state !== "verified"
        ? "pending"
        : serverAiStatus.state === "verified"
          ? "verified"
          : serverAiStatus.state === "unavailable"
            ? "unavailable"
            : "unconfigured";

  const aiOnline: boolean | null = !aiLoaded
    ? null
    : serverAiStatus.state === "verified";

  const aiProviderLabel =
    aiConnectionState === "testing"
      ? "验证中"
      : aiConnectionState === "verified"
        ? serverAiStatus.providerLabel || "AI 在线"
        : aiConnectionState === "pending"
          ? "待测试"
          : aiConnectionState === "unavailable"
            ? "暂不可用"
            : "AI 未连";

  const latest = useRef(data),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    snapshot = useRef(startup.raw),
    blocked = useRef(!!startup.error);
  useTheme(data.settings.theme);
  latest.current = data;

  const refreshServerAiStatus = async (tokenOverride?: string) => {
    try {
      const next = await fetchServerAiStatus(
        tokenOverride !== undefined ? tokenOverride : aiAccessToken,
      );
      setServerAiStatus(next);
      setAiLoaded(true);
    } catch {
      setServerAiStatus(EMPTY_SERVER_AI_STATUS);
      setAiLoaded(true);
    }
  };

  useEffect(() => {
    const scrubbed = scrubLegacyCustomAiStorage();
    if (scrubbed) {
      setToast("出于安全升级，已清除浏览器旧版明文 API Key，请在 AI 配置中重新连接");
    }
    const controller = new AbortController();
    fetchServerAiStatus("", controller.signal)
      .then((status) => {
        if (!controller.signal.aborted) {
          setServerAiStatus(status);
          setAiLoaded(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setServerAiStatus(EMPTY_SERVER_AI_STATUS);
          setAiLoaded(true);
        }
      });
    return () => controller.abort();
  }, []);
  const notify = (message: string) => {
    setToast(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 4000);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === STORAGE) {
        const result = boot();
        if (result.error) {
          blocked.current = true;
          setReadonly(true);
          setError("其他标签页的数据无法读取，请先导出原始数据。");
        } else {
          snapshot.current = result.raw;
          blocked.current = false;
          setReadonly(false);
          latest.current = result.data;
          setData(result.data);
          setError("");
          notify("已同步其他标签页的本机更新");
        }
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const navigate = (next: Page) => {
    if (next !== page && !confirmLeave()) return;
    setPage(next);
    window.scrollTo(0, 0);
  };
  const switchDeskMode = (next: "afterSchool" | "tutoring") => {
    if (next === deskMode) return;
    if (!confirmLeave()) return;
    setDeskMode(next);
  };
  const setDate = (value: string) => {
    if (value !== date && !confirmLeave()) return;
    updateDate(value);
    if (page === "editor" && selection)
      setSelection({ ...selection, date: value, stage: "record" });
  };
  const save = (next: Data) => {
    try {
      if (blocked.current) {
        setError("本机数据无法读取，已禁止覆盖，请先导出原始数据。");
        return false;
      }
      if (localStorage.getItem(STORAGE) !== snapshot.current) {
        const result = boot();
        if (result.error) {
          blocked.current = true;
          setReadonly(true);
          setError("其他标签页的数据无法读取，已暂停写入。");
        } else {
          snapshot.current = result.raw;
          latest.current = result.data;
          setData(result.data);
          setError("其他标签页已更新数据，本次修改未保存，请核对后重试。");
        }
        return false;
      }
      const raw = JSON.stringify(next);
      localStorage.setItem(STORAGE, raw);
      snapshot.current = raw;
      latest.current = next;
      setData(next);
      setError("");
      return true;
    } catch {
      setError(
        "保存失败，请检查浏览器存储权限或空间。当前步骤未完成，请勿关闭页面。",
      );
      return false;
    }
  };
  const put = (f: Feedback) => {
    const prev = latest.current.feedbacks[key(f.studentId, f.date)];
    const recentAngles =
      f.angleId && f.angleId !== prev?.angleId
        ? rememberAngle(latest.current.settings.recentAngles, f.angleId)
        : latest.current.settings.recentAngles;
    return save({
      ...latest.current,
      ...(recentAngles !== latest.current.settings.recentAngles
        ? { settings: { ...latest.current.settings, recentAngles } }
        : {}),
      feedbacks: {
        ...latest.current.feedbacks,
        [key(f.studentId, f.date)]: {
          ...f,
          updatedAt: new Date().toISOString(),
        },
      },
    });
  };
  const markCopied = (id: string, when: string, text: string) => {
    const current = latest.current.feedbacks[key(id, when)];
    if (!current || current.text !== text) return false;
    return put({ ...current, copiedAt: new Date().toISOString() });
  };
  const open = (id: string, when = date, stage?: Stage) => {
    if (!confirmLeave()) return;
    updateDate(when);
    const f = latest.current.feedbacks[key(id, when)];
    setSelection({
      id,
      date: when,
      stage:
        stage ||
        (f?.status === "已发送" || f?.status === "待发送"
          ? "send"
          : f?.text
            ? "review"
            : "record"),
    });
    setPage("editor");
    window.scrollTo(0, 0);
  };
  const exportData = () => {
    try {
      const raw = blocked.current
        ? localStorage.getItem(STORAGE)
        : JSON.stringify(latest.current, null, 2);
      const url = URL.createObjectURL(
        new Blob([raw || ""], { type: "application/json" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `晚托备份-${today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("已导出本机数据");
    } catch {
      notify("导出失败，请检查浏览器权限");
    }
  };
  const back = () =>
    navigate(page === "students" || page === "settings" ? "more" : "today");
  return (
    <WorkbenchContext.Provider
      value={{
        data,
        date,
        setDate,
        page,
        navigate,
        open,
        save,
        put,
        markCopied,
        rememberSent: setLastSent,
        notify,
        error,
        exportData,
        readOnly: readonly,
        aiOnline,
        aiConnectionState,
        aiProviderLabel,
        aiAccessToken,
        openAiConfig: () => {
          void refreshServerAiStatus();
          setAiModalOpen(true);
        },
      }}
    >
      <GrowthProvider>
        <div className={`app ${page === "editor" ? "editing" : ""}`}>
          <aside className="desktop-sidebar">
            <div className="brand">
              <Leaf size={22} />
              <b>{deskMode === "tutoring" ? "家教" : "晚托"}</b>
              <span>工作台</span>
            </div>
            <div className="mode-switch sidebar-mode-switch" role="tablist" aria-label="工作台模式">
              <button
                type="button"
                role="tab"
                aria-selected={deskMode === "afterSchool"}
                className={deskMode === "afterSchool" ? "active" : ""}
                onClick={() => switchDeskMode("afterSchool")}
              >
                晚托
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={deskMode === "tutoring"}
                className={deskMode === "tutoring" ? "active" : ""}
                onClick={() => switchDeskMode("tutoring")}
              >
                家教
              </button>
            </div>
            {deskMode === "afterSchool" && page !== "editor" && (() => {
              const pendingTotal = Object.values(data.feedbacks).filter(
                (item) =>
                  (item.status === "待发送" || item.status === "待审核") &&
                  !!item.text.trim(),
              ).length;
              return (
                <nav className="sidebar-nav-grouped" aria-label="桌面端导航">
                  <div className="sidebar-nav-group">
                    <span className="sidebar-group-label">每日反馈</span>
                    <button
                      className={page === "today" ? "active" : ""}
                      onClick={() => navigate("today")}
                    >
                      <CalendarDays size={18} />
                      <span>今日工作台</span>
                    </button>
                    <button
                      className={page === "pending" ? "active" : ""}
                      onClick={() => navigate("pending")}
                    >
                      <Send size={18} />
                      <span>待发送</span>
                      {pendingTotal > 0 && (
                        <span className="sidebar-count-badge" aria-hidden="true">
                          {pendingTotal}
                        </span>
                      )}
                    </button>
                    <button
                      className={page === "history" ? "active" : ""}
                      onClick={() => navigate("history")}
                    >
                      <History size={18} />
                      <span>历史记录</span>
                    </button>
                  </div>

                  <div className="sidebar-nav-group">
                    <span className="sidebar-group-label">周期与成长</span>
                    <button
                      className={page === "growth" ? "active" : ""}
                      onClick={() => navigate("growth")}
                    >
                      <TrendingUp size={18} />
                      <span>学生成长记录</span>
                    </button>
                    <button
                      className={page === "weekly" ? "active" : ""}
                      onClick={() => navigate("weekly")}
                    >
                      <FileText size={18} />
                      <span>每周反馈</span>
                    </button>
                  </div>

                  <div className="sidebar-nav-group sidebar-nav-manage">
                    <span className="sidebar-group-label">管理</span>
                    <button
                      className={page === "students" ? "active" : ""}
                      onClick={() => navigate("students")}
                    >
                      <Users size={18} />
                      <span>学生管理</span>
                    </button>
                    <button
                      className={page === "settings" ? "active" : ""}
                      onClick={() => navigate("settings")}
                    >
                      <Settings size={18} />
                      <span>设置</span>
                    </button>
                  </div>
                </nav>
              );
            })()}
            {deskMode === "afterSchool" && page === "editor" && (() => {
              const activeStudents = data.students.filter((s) => s.active);
              const sentTotal = activeStudents.filter(
                (s) => data.feedbacks[key(s.id, date)]?.status === "已发送",
              ).length;
              const pct = activeStudents.length
                ? Math.round((sentTotal / activeStudents.length) * 100)
                : 0;
              return (
                <>
                  <button
                    type="button"
                    className="sidebar-back-btn"
                    onClick={() => navigate("today")}
                  >
                    <ChevronLeft size={16} />
                    返回今日工作台
                  </button>
                  <div className="sidebar-queue-box" aria-label="学生快捷队列">
                    <div className="sidebar-progress-head">
                      <span>今日进度</span>
                      <strong>
                        已发 {sentTotal}/{activeStudents.length}
                      </strong>
                    </div>
                    <div className="sidebar-progress-track">
                      <div
                        className="sidebar-progress-fill"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="sidebar-queue-list">
                      {activeStudents.map((s) => {
                        const st =
                          data.feedbacks[key(s.id, date)]?.status || "未记录";
                        const isCurrent = selection?.id === s.id;
                        const dotClass =
                          st === "已发送"
                            ? "is-sent"
                            : isCurrent
                              ? "is-current"
                              : st === "待发送"
                                ? "is-ready"
                                : "is-idle";
                        return (
                          <button
                            key={s.id}
                            type="button"
                            className={`sidebar-queue-item ${isCurrent ? "is-current" : ""}`}
                            onClick={() => open(s.id, date, "record")}
                          >
                            <span className="queue-avatar">{s.name.slice(-1)}</span>
                            <span className="queue-name">{s.name}</span>
                            <span className={`queue-state ${dotClass}`}>
                              {isCurrent ? "当前" : st === "未记录" ? "待记录" : st}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              );
            })()}
            <p>
              本机工作空间
              <br />
              <span>未云端同步</span>
            </p>
          </aside>
          <div className="workspace">
            <header className="topbar">
              <div className="topbar-left">
                {deskMode === "afterSchool" &&
                (page === "editor" || page === "students" || page === "settings") ? (
                  <button
                    className="back-link"
                    onClick={() => (page === "editor" ? navigate("today") : back())}
                  >
                    <ChevronLeft size={21} />
                    <span>{page === "editor" ? "今日工作台" : "更多"}</span>
                  </button>
                ) : (
                  <>
                    <span className="top-title">
                      {deskMode === "tutoring" ? "家教工作台" : "晚托工作台"}
                    </span>
                    <div
                      className="mode-switch topbar-mode-switch"
                      role="tablist"
                      aria-label="切换模式"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={deskMode === "afterSchool"}
                        className={deskMode === "afterSchool" ? "active" : ""}
                        onClick={() => switchDeskMode("afterSchool")}
                      >
                        晚托
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={deskMode === "tutoring"}
                        className={deskMode === "tutoring" ? "active" : ""}
                        onClick={() => switchDeskMode("tutoring")}
                      >
                        家教
                      </button>
                    </div>
                  </>
                )}
              </div>
              <div className="header-tools">
                {deskMode === "afterSchool" && <DatePicker />}
                <AiConnectButton
                  state={aiConnectionState}
                  label={aiProviderLabel}
                  onClick={() => {
                    void refreshServerAiStatus();
                    setAiModalOpen(true);
                  }}
                />
                <ThemeControl compact />
              </div>
            </header>
            {error && (
              <div className="save-error" role="alert">
                <span>{error}</span>
                <button onClick={exportData}>导出备份</button>
              </div>
            )}
            {lastSent &&
              data.feedbacks[key(lastSent.studentId, lastSent.date)]?.status ===
                "已发送" && (
                <div className="global-send-undo success-inline">
                  <Check size={16} />
                  已标记{" "}
                  {
                    data.students.find((s) => s.id === lastSent.studentId)?.name
                  }{" "}
                  已发送
                  <button
                    onClick={() => {
                      const current =
                        latest.current.feedbacks[
                          key(lastSent.studentId, lastSent.date)
                        ];
                      if (
                        current?.status === "已发送" &&
                        put(transition(current, "undo"))
                      ) {
                        setLastSent(null);
                        notify("已撤销上次发送标记");
                      }
                    }}
                  >
                    撤销上次标记
                  </button>
                </div>
              )}
            <main>
              {deskMode === "tutoring" ? (
                <TutoringApp notify={notify} />
              ) : page === "editor" && selection ? (
                <Editor
                  key={selection.id + selection.date}
                  selection={selection}
                />
              ) : page === "today" ? (
                <Home />
              ) : page === "pending" ? (
                <Pending />
              ) : page === "history" ? (
                <HistoryPage />
              ) : page === "students" ? (
                <Students />
              ) : page === "growth" ? (
                <GrowthPage />
              ) : page === "weekly" ? (
                <WeeklyPage />
              ) : page === "settings" ? (
                <SettingsPage />
              ) : (
                <More />
              )}
            </main>
            {deskMode === "afterSchool" && page !== "editor" && (
              <nav className="bottom-nav" aria-label="主导航">
                {links.map((n) => (
                  <button
                    aria-label={n.label}
                    className={
                      page === n.id ||
                      (n.id === "more" &&
                        ["students", "settings", "growth", "weekly"].includes(
                          page,
                        ))
                        ? "active"
                        : ""
                    }
                    onClick={() => navigate(n.id)}
                    key={n.id}
                  >
                    <n.icon size={23} />
                    <span>{n.label}</span>
                  </button>
                ))}
              </nav>
            )}
          </div>
          <ConfirmHost />
          <AiConnectModal
            open={aiModalOpen}
            serverStatus={serverAiStatus}
            accessToken={aiAccessToken}
            onAccessTokenChange={setAiAccessToken}
            onTestingChange={(testing, dirty, failed) =>
              setAiModalState((prev) =>
                prev.testing === testing &&
                prev.dirty === dirty &&
                prev.failed === failed
                  ? prev
                  : { testing, dirty, failed },
              )
            }
            onStatusRefresh={refreshServerAiStatus}
            onClose={() => setAiModalOpen(false)}
            notify={notify}
          />
          {toast && (
            <div className="toast" role="status">
              <Check size={17} />
              <span>{toast}</span>
              <button aria-label="关闭提示" onClick={() => setToast("")}>
                <X size={15} />
              </button>
            </div>
          )}
        </div>
      </GrowthProvider>
    </WorkbenchContext.Provider>
  );
}
