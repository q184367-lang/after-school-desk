import { ThemeControl } from "./ThemeControl";
import { ImportData } from "./ImportData";
import { StyleProfileCard } from "./StyleProfileCard";
import { confirmFeedbackSent, draftIsStale } from "../workflow";
import { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  CalendarDays,
  Check,
  Users,
  Settings,
  Download,
  Info,
  Plus,
  Search,
  ArrowLeft,
  Copy,
  Send,
} from "lucide-react";
import {
  blank,
  key,
  today,
  transition,
  type Feedback,
  type Student,
  type Style,
} from "../domain";
import { useWorkbench } from "../store";
import { Badge, Empty, SearchBox, RecordRow, timeLabel } from "./Common";
export function Home() {
  const { data, date, open, navigate } = useWorkbench(),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("全部");
  const active = data.students.filter((s) => s.active),
    get = (id: string) => data.feedbacks[key(id, date)] || blank(id, date),
    sent = active.filter((s) => get(s.id).status === "已发送").length;
  const visible = active
    .filter((s) => s.name.includes(search) || s.grade.includes(search))
    .filter(
      (s) =>
        filter === "全部" ||
        (filter === "未完成" && get(s.id).status !== "已发送") ||
        (filter === "已发送" && get(s.id).status === "已发送"),
    );
  const next = active.find((s) => get(s.id).status !== "已发送");
  const nextFeedback = next ? get(next.id) : null;
  const nextHasDraft = Boolean(
    nextFeedback &&
      (nextFeedback.text.trim() ||
        nextFeedback.record.event.trim() ||
        Object.keys(nextFeedback.record.subjectChecks || {}).length > 0),
  );
  return (
    <div className="page home-page">
      <div className="page-title">
        <h1>今日工作台</h1>
        <span className="home-progress-pill" aria-label="今日发送进度">
          已发 {sent}/{active.length}
        </span>
      </div>
      {next && (
        <button
          className="primary wide xiaofu-start"
          onClick={() => open(next.id)}
        >
          {nextHasDraft ? `继续记录 · ${next.name}` : `开始记录 · ${next.name}`}
        </button>
      )}
      <div className="growth-entry-links">
        <button onClick={() => navigate("growth")}>
          学生成长记录
          <ChevronRight size={15} />
        </button>
        <button onClick={() => navigate("weekly")}>
          每周反馈
          <ChevronRight size={15} />
        </button>
      </div>
      <section className="surface student-surface">
        <SearchBox value={search} onChange={setSearch} />
        <div className="segments">
          {["全部", "未完成", "已发送"].map((v) => (
            <button
              key={v}
              className={filter === v ? "selected" : ""}
              onClick={() => setFilter(v)}
            >
              {v}
              <small>
                {v === "全部"
                  ? active.length
                  : v === "未完成"
                    ? active.length - sent
                    : sent}
              </small>
            </button>
          ))}
        </div>
        <div className="student-list">
          {visible.map((s) => (
            <button
              key={s.id}
              className="student-row"
              aria-label={`${s.name} ${get(s.id).status}`}
              onClick={() => open(s.id)}
            >
              <span className="initial-avatar">{s.name[0]}</span>
              <b>{s.name}</b>
              <span className="grade">{s.grade}</span>
              <Badge status={get(s.id).status} />
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
        {!visible.length && (
          <Empty
            title={active.length ? "没有匹配的学生" : "还没有在托学生"}
            text={
              active.length
                ? "试试其他姓名或筛选条件。"
                : "到“更多 → 学生管理”添加学生即可开始。"
            }
          />
        )}
      </section>
      <p className="footnote">
        <Check size={14} /> 本机保存 · 未云端同步
      </p>
    </div>
  );
}
export function Pending() {
  const { data, put, markCopied, open, notify } = useWorkbench(),
    [selected, setSelected] = useState(""),
    [lastSent, setLastSent] = useState<Feedback | null>(null);
  const entries = Object.values(data.feedbacks)
    .filter(
      (f) =>
        (f.status === "待发送" || f.status === "待审核") && !!f.text.trim(),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const f =
    entries.find((f) => key(f.studentId, f.date) === selected) || entries[0];
  const name = f ? data.students.find((s) => s.id === f.studentId)?.name : "";
  const copy = async () => {
    if (!f) return;
    if (draftIsStale(f)) {
      notify("记录已更新，请先更新文案");
      return;
    }
    try {
      await navigator.clipboard.writeText(f.text);
      if (markCopied(f.studentId, f.date, f.text))
        notify("已复制，请实际发送给家长后再确认");
    } catch {
      notify("复制失败，请选中文案手动复制");
    }
  };
  return (
    <div className="page">
      <div className="page-title">
        <h1>待发送</h1>
        <span>共 {entries.length} 份</span>
      </div>
      <p className="page-description">复制后，实际发给家长再确认。</p>
      {lastSent && (
        <div className="success-inline">
          <Check size={16} />
          已确认 {
            data.students.find((s) => s.id === lastSent.studentId)?.name
          }{" "}
          的发送
          <button
            onClick={() => {
              const current =
                data.feedbacks[key(lastSent.studentId, lastSent.date)];
              if (
                current?.status === "已发送" &&
                put(transition(current, "undo"))
              ) {
                setLastSent(null);
                notify("已撤销发送确认");
              }
            }}
          >
            撤销
          </button>
        </div>
      )}
      {entries.length > 0 ? (
        <>
          <section className="surface compact-list">
            {entries.map((item) => (
              <button
                className={
                  key(item.studentId, item.date) === key(f.studentId, f.date)
                    ? "queue-row selected-row"
                    : "queue-row"
                }
                key={key(item.studentId, item.date)}
                onClick={() => setSelected(key(item.studentId, item.date))}
              >
                <b>
                  {data.students.find((s) => s.id === item.studentId)?.name}
                </b>
                <span>{item.date === today() ? "今天" : item.date}</span>
                <Badge status={item.status} />
              </button>
            ))}
          </section>
          <section className="surface message-panel">
            <div className="message-heading">
              <h2>{name}</h2>
              <span className="neutral-tag">待发送</span>
            </div>
            <p className="muted">反馈日期 {f.date}</p>
            <div className="message-content" tabIndex={0}>
              {f.text}
            </div>
            {draftIsStale(f) && (
              <p className="stale-warning">记录已更新，请先查看并更新文案。</p>
            )}
            <div className="copy-state">
              {f.copiedAt ? "已复制 · 尚未确认发送" : "尚未复制 · 尚未确认发送"}
            </div>
            <button
              className="secondary wide"
              disabled={draftIsStale(f)}
              onClick={copy}
            >
              <Copy size={17} />
              {f.copiedAt ? "再次复制" : "复制反馈"}
            </button>
            <button
              className="primary wide"
              disabled={draftIsStale(f)}
              onClick={() => {
                const sent = confirmFeedbackSent(f);
                if (put(sent)) {
                  setLastSent(sent);
                  notify("已记录实际发送时间");
                }
              }}
            >
              我已实际发送，确认标记
            </button>
            <p className="footnote">确认后记录发送时间，可撤销。</p>
          </section>
          <button
            className="text-button centered"
            onClick={() => open(f.studentId, f.date, "review")}
          >
            查看或修改文案
          </button>
        </>
      ) : (
        <section className="surface">
          <Empty
            title="当前没有待发送反馈"
            text="生成后的未发送反馈会出现在这里。"
          />
        </section>
      )}
    </div>
  );
}
export function HistoryPage() {
  const { data, open } = useWorkbench(),
    [search, setSearch] = useState(""),
    [student, setStudent] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [onlyPending, setOnlyPending] = useState(false),
    [selected, setSelected] = useState("");
  const list = Object.values(data.feedbacks)
    .filter(
      (f) =>
        (!student || f.studentId === student) &&
        (!from || f.date >= from) &&
        (!to || f.date <= to) &&
        (!onlyPending || f.status !== "已发送") &&
        (data.students.find((s) => s.id === f.studentId)?.name || "").includes(
          search,
        ),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt),
    );
  return (
    <div className="page">
      <div className="page-title">
        <h1>历史记录</h1>
      </div>
      <SearchBox value={search} onChange={setSearch} />
      <div className="history-filters">
        <label>
          学生
          <select
            aria-label="筛选学生"
            value={student}
            onChange={(e) => setStudent(e.target.value)}
          >
            <option value="">全部学生</option>
            {data.students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.active ? "" : "（已停用）"}
              </option>
            ))}
          </select>
        </label>
        <div className="range">
          <label>
            开始日期
            <input
              aria-label="开始日期"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            结束日期
            <input
              aria-label="结束日期"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        <label className="check-label">
          <input
            type="checkbox"
            checked={onlyPending}
            onChange={(e) => setOnlyPending(e.target.checked)}
          />
          仅看未发送
        </label>
      </div>
      <section className="surface history-list">
        {list.map((item) => (
          <div
            className={
              selected === key(item.studentId, item.date)
                ? "selected-record"
                : ""
            }
            key={key(item.studentId, item.date)}
          >
            <RecordRow
              f={item}
              expanded={selected === key(item.studentId, item.date)}
              onClick={() =>
                setSelected(
                  selected === key(item.studentId, item.date)
                    ? ""
                    : key(item.studentId, item.date),
                )
              }
            />
            {selected === key(item.studentId, item.date) && (
              <section className="message-panel history-detail">
                <h2>{item.date} 的反馈</h2>
                {item.date !== today() && (
                  <p className="historical-note">
                    历史反馈 · 所属日期保持 {item.date}
                  </p>
                )}
                <div className="message-content">
                  {item.text || "尚未生成文案，请进入记录页补充。"}
                </div>
                <div className="metadata-row">
                  <span>更新时间</span>
                  <span>{timeLabel(item.updatedAt)}</span>
                </div>
                <div className="metadata-row">
                  <span>实际发送</span>
                  <span>{timeLabel(item.sentAt)}</span>
                </div>
                <button
                  className="primary wide"
                  onClick={() => open(item.studentId, item.date)}
                >
                  {item.status === "已发送" ? "查看发送记录" : "查看并补发"}
                </button>
                <button
                  className="text-button centered"
                  onClick={() => open(item.studentId, item.date, "record")}
                >
                  编辑反馈记录
                </button>
              </section>
            )}
          </div>
        ))}
        {!list.length && (
          <Empty
            title="没有匹配的历史反馈"
            text="可调整日期范围，或在今日工作台选择历史日期补录。"
          />
        )}
      </section>
    </div>
  );
}
export function More() {
  const { navigate } = useWorkbench();
  return (
    <div className="page">
      <div className="page-title">
        <h1>更多</h1>
      </div>
      <section className="surface link-list">
        <button onClick={() => navigate("growth")}>
          <Users size={20} />
          <span>学生成长记录</span>
          <ChevronRight size={17} />
        </button>
        <button onClick={() => navigate("weekly")}>
          <CalendarDays size={20} />
          <span>每周反馈</span>
          <ChevronRight size={17} />
        </button>
        <button onClick={() => navigate("students")}>
          <Users size={20} />
          <span>学生管理</span>
          <ChevronRight size={17} />
        </button>
        <button onClick={() => navigate("settings")}>
          <Settings size={20} />
          <span>设置</span>
          <ChevronRight size={17} />
        </button>
      </section>
      <p className="footnote">晚托工作台 · 老师的每日工作空间</p>
    </div>
  );
}
function StudentForm({
  student,
  onClose,
  onSave,
}: {
  student: Student;
  onClose: () => void;
  onSave: (s: Student) => void;
}) {
  const [draft, setDraft] = useState(student),
    dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="student-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.name.trim() && draft.grade.trim())
            onSave({
              ...draft,
              name: draft.name.trim(),
              grade: draft.grade.trim(),
            });
        }}
      >
        <div className="dialog-title">
          <h2>学生资料</h2>
          <button type="button" onClick={onClose}>
            取消
          </button>
        </div>
        <label className="form-label">
          姓名
          <input
            autoFocus
            aria-label="学生姓名"
            required
            maxLength={30}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <label className="form-label">
          年级
          <input
            aria-label="学生年级"
            required
            maxLength={30}
            value={draft.grade}
            onChange={(e) => setDraft({ ...draft, grade: e.target.value })}
          />
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={draft.active}
            onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
          />
          在托学生
        </label>
        <p className="muted">停用后保留历史反馈。</p>
        <button className="primary wide" type="submit">
          保存学生
        </button>
      </form>
    </dialog>
  );
}
export function Students() {
  const { data, save, notify } = useWorkbench(),
    [search, setSearch] = useState(""),
    [active, setActive] = useState(true),
    [form, setForm] = useState<Student | null>(null);
  const list = data.students.filter(
    (s) =>
      s.active === active &&
      (s.name.includes(search) || s.grade.includes(search)),
  );
  return (
    <div className="page">
      <div className="page-title">
        <h1>学生管理</h1>
      </div>
      <SearchBox
        value={search}
        onChange={setSearch}
        placeholder="搜索姓名或年级"
      />
      <div className="segments">
        {[true, false].map((value) => (
          <button
            className={value === active ? "selected" : ""}
            key={String(value)}
            onClick={() => setActive(value)}
          >
            {value ? "在托" : "已停用"}（
            {data.students.filter((s) => s.active === value).length}）
          </button>
        ))}
      </div>
      <section className="surface">
        {list.map((s) => (
          <button
            className="student-row"
            key={s.id}
            onClick={() => setForm({ ...s })}
          >
            <span className="initial-avatar">{s.name[0]}</span>
            <b>{s.name}</b>
            <span className="grade">{s.grade}</span>
            <ChevronRight size={17} />
          </button>
        ))}
        {!list.length && (
          <Empty
            title={active ? "没有在托学生" : "没有停用学生"}
            text="添加新学生或调整筛选条件。"
          />
        )}
      </section>
      <p className="footnote">
        点击学生可编辑姓名、年级或停用。停用后保留历史反馈。
      </p>
      <button
        className="primary wide"
        onClick={() =>
          setForm({
            id: crypto.randomUUID(),
            name: "",
            grade: "三年级",
            active: true,
            createdAt: new Date().toISOString(),
          })
        }
      >
        添加学生
      </button>
      <p className="footnote">首次示例均为虚拟学生资料。</p>
      {form && (
        <StudentForm
          student={form}
          onClose={() => setForm(null)}
          onSave={(s) => {
            if (
              save({
                ...data,
                students: data.students.some((x) => x.id === s.id)
                  ? data.students.map((x) => (x.id === s.id ? s : x))
                  : [...data.students, s],
              })
            ) {
              setForm(null);
              notify("学生资料已保存");
            }
          }}
        />
      )}
    </div>
  );
}
export function SettingsPage() {
  const { data, save, exportData, notify, aiOnline, aiProviderLabel, openAiConfig } = useWorkbench(),
    [showAi, setShowAi] = useState(false),
    [aiStatus, setAiStatus] = useState("正在检查配置…");
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    fetch("/api/ai/status", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error("status");
        const result = await response.json();
        if (typeof result.configured !== "boolean") throw Error("status");
        setAiStatus(
          result.configured ? "已配置千问 · 调用时检测可用性" : "尚未配置",
        );
      })
      .catch(() => setAiStatus("暂时无法检查，请刷新重试"))
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, []);
  return (
    <div className="page">
      <div className="page-title">
        <h1>设置</h1>
      </div>
      <h2 className="section-label">外观</h2><section className="surface settings-list"><ThemeControl /></section>
      <h2 className="section-label">反馈偏好</h2>
      <section className="surface settings-list">
        <label>
          <span>默认篇幅</span>
          <select
            aria-label="默认篇幅"
            value={data.settings.length || "简短"}
            onChange={(e) =>
              save({
                ...data,
                settings: {
                  ...data.settings,
                  length: e.target.value as "简短" | "详细",
                },
              })
            }
          >
            <option>简短</option>
            <option>详细</option>
          </select>
        </label>
        <label>
          <span>默认语气</span>
          <select
            aria-label="默认语气"
            value={data.settings.style}
            onChange={(e) =>
              save({
                ...data,
                settings: { ...data.settings, style: e.target.value as Style },
              })
            }
          >
            <option value="自然亲切">自然</option>
            <option value="温和鼓励">温和</option>
            <option value="简洁专业">专业</option>
          </select>
        </label>
        <label>
          <span>每日反馈文末表情（最多1个）</span>
          <input
            className="switch"
            aria-label="少量表情"
            type="checkbox"
            checked={data.settings.emoji}
            onChange={(e) =>
              save({
                ...data,
                settings: { ...data.settings, emoji: e.target.checked },
              })
            }
          />
        </label>
      </section>
      <h2 className="section-label">我的文风与防雷同（V2）</h2>
      <StyleProfileCard
        profile={data.settings.styleProfile}
        onSave={(nextProfile) => {
          if (
            save({
              ...data,
              settings: {
                ...data.settings,
                styleProfile: nextProfile,
              },
            })
          ) {
            notify(
              nextProfile
                ? "已保存我的文风画像，下次生成与润色将自动贴近你的文风"
                : "已清空个人文风画像，恢复默认语气",
            );
          }
        }}
      />
      <h2 className="section-label">AI 生成与润色</h2>
      <section className="surface settings-list">
        <div className="setting-static">
          <span>服务状态</span>
          <span className="muted">
            {aiOnline &&
            aiProviderLabel &&
            !["AI 在线", "AI 未连", "服务端托管 AI", "待测试", "暂不可用", "验证中"].includes(
              aiProviderLabel,
            )
              ? `已连接 · ${aiProviderLabel}`
              : aiStatus}
          </span>
        </div>
        <button
          type="button"
          className="setting-static"
          onClick={() => openAiConfig?.()}
        >
          <span>选择服务商与配置 API Key</span>
          <ChevronRight size={17} />
        </button>
        <p className="setting-help">
          支持 DeepSeek / 通义千问 / Kimi / 智谱 GLM / Claude / Gemini 等多服务商，点击上方即可选择服务商并填入 API Key 测试连接；未连接时仍可使用本地模板与手动编辑。
        </p>
        <button className="setting-static" onClick={() => setShowAi(!showAi)}>
          <span>配置说明</span>
          <ChevronRight size={17} />
        </button>
        {showAi && (
          <p className="setting-help">
            登录工作台后即可调用已配置的 AI。默认使用千问
            Flash，遇到暂时故障时尝试
            Plus；润色会参考当前文案与原始记录，失败时保留原文。
          </p>
        )}
      </section>
      <h2 className="section-label">数据与备份（仅晚托本机数据）</h2>
      <p className="private-note">
        本页导出、导入与清空仅作用于<strong>晚托本机数据</strong>（学生、每日/每周反馈）。
        <strong>家教本机数据</strong>请切换到「家教」首页单独导出或导入；
        <strong>服务端内部积分</strong>保存在本机 SQLite 后端。所有备份均不含家长发送权限，且绝不含 AI API Key。
      </p>
      <section className="surface settings-list">
        <div className="setting-static">
          <span>晚托数据存储</span>
          <span className="muted">本机保存（与家教隔离）</span>
        </div>
        <div className="setting-static">
          <span>家教数据存储</span>
          <span className="muted">家教页独立备份/导入</span>
        </div>
        <div className="setting-static">
          <span>服务端内部积分</span>
          <span className="muted">仅连接本机后端时入库</span>
        </div>
        <p className="setting-help">
          手机与电脑的本机数据不会自动同步。清理浏览器缓存前请分别导出晚托与家教备份。
        </p>
        <button className="setting-static blue" onClick={exportData}>
          <Download size={18} />
          <span>导出全部数据 JSON</span>
          <ChevronRight size={17} />
        </button>
      </section>
      <ImportData />
      <section className="surface danger-zone">
        <button
          onClick={() => {
            if (
              prompt("请输入“删除全部数据”以确认（仅清空晚托本机数据，不影响家教记录）。建议先导出备份。") ===
                "删除全部数据" &&
              save({
                ...data,
                students: [],
                feedbacks: {},
                scores: {},
                weeklyFeedbacks: {},
              })
            ) {
              try {
                Object.keys(sessionStorage)
                  .filter((key) =>
                    key.startsWith("after-school-weekly-draft-v1:"),
                  )
                  .forEach((key) => sessionStorage.removeItem(key));
                notify("已删除全部本机数据及本标签页周报草稿");
              } catch {
                notify(
                  "正式记录已删除，但草稿清理失败，请关闭本标签页清除会话草稿",
                );
              }
            }
          }}
        >
          删除本机全部数据
          <ChevronRight size={16} />
        </button>
        <small>删除前将再次确认</small>
      </section>
      <p className="footnote">晚托工作台 · 小辅 AI 合并版</p>
    </div>
  );
}
