import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Users,
  Send,
  History,
  Settings,
  Leaf,
  Search,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Copy,
  CheckCheck,
  X,
  FileText,
  PanelLeftClose,
  ShieldCheck,
  Clock,
  Download,
  Sparkles,
} from "lucide-react";
import {
  type Data,
  type Feedback,
  type Student,
  type Style,
  type Status,
  blank,
  initial,
  key,
  today,
  template,
  transition,
  readData,
  STORAGE,
} from "./domain";
const navigation = [
  { name: "今日工作台", icon: LayoutDashboard },
  { name: "学生管理", icon: Users },
  { name: "反馈待发", icon: Send },
  { name: "历史记录", icon: History },
  { name: "设置", icon: Settings },
];
const statuses: Status[] = ["未记录", "待审核", "待发送", "已发送"];
function load() {
  try {
    return { data: readData(), error: "" };
  } catch (e) {
    return { data: initial(), error: String(e) };
  }
}
const boot = load();
export default function App() {
  const [data, setData] = useState<Data>(boot.data),
    [error, setError] = useState(boot.error),
    [page, setPage] = useState("今日工作台"),
    [date, setDate] = useState(today()),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("全部学生"),
    [selected, setSelected] = useState<string | null>(null),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [style, setStyle] = useState<Style>(data.settings.style),
    [aiToken, setAiToken] = useState(""),
    [studentForm, setStudentForm] = useState<Student | null>(null);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === STORAGE) {
        try {
          setData(readData());
          setNotice("已载入其他标签页保存的更新");
        } catch {
          setError("其他标签页更新的数据无法读取，请导出备份。");
        }
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    if (!selected && !studentForm) return;
    const previous = document.activeElement as HTMLElement;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]',
        ) || [],
      );
    focusable()[0]?.focus();
    const handler = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !dialog?.querySelector('button[aria-label="关闭录入"]:disabled')
      ) {
        setSelected(null);
        setStudentForm(null);
      }
      if (event.key === "Tab") {
        const elements = focusable(),
          first = elements[0],
          last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [selected, !!studentForm]);
  const save = (next: Data) => {
    try {
      if (boot.error)
        throw Error("原数据读取失败，已禁止覆盖。请先导出原数据。");
      localStorage.setItem(STORAGE, JSON.stringify(next));
      setData(next);
      setError("");
      return true;
    } catch (e) {
      setError(`保存失败：${String(e)}。请勿关闭页面。`);
      return false;
    }
  };
  const notify = (s: string) => {
    setNotice(s);
    setTimeout(() => setNotice(""), 3500);
  };
  const get = (id: string) => data.feedbacks[key(id, date)] || blank(id, date);
  const put = (f: Feedback) =>
    save({
      ...data,
      feedbacks: {
        ...data.feedbacks,
        [key(f.studentId, f.date)]: {
          ...f,
          updatedAt: new Date().toISOString(),
        },
      },
    });
  const edit = (patch: Partial<Feedback>) => {
    if (!selected) return;
    const f = get(selected);
    if (f.status === "已发送") return;
    put({ ...f, ...patch, status: "待审核", sentAt: null });
  };
  const historicalPending = Object.values(data.feedbacks)
    .filter((x) => x.date !== today() && x.status !== "已发送")
    .sort((a, b) => a.date.localeCompare(b.date));
  const active = data.students.filter((s) => s.active),
    list = page === "历史记录" ? data.students : active;
  const counts = statuses.map(
      (s) => active.filter((x) => get(x.id).status === s).length,
    ),
    sent = counts[3],
    remaining = active.length - sent;
  const students = list
    .filter((s) => s.name.includes(search) || s.grade.includes(search))
    .filter((s) =>
      page === "反馈待发"
        ? get(s.id).status === "待发送"
        : page === "历史记录"
          ? !!data.feedbacks[key(s.id, date)]
          : true,
    )
    .filter(
      (s) =>
        filter === "全部学生" ||
        (filter === "未完成"
          ? get(s.id).status !== "已发送"
          : get(s.id).status === filter),
    );
  const student = data.students.find((s) => s.id === selected),
    f = selected ? get(selected) : null;
  const open = (id: string) => {
    setSelected(id);
    setStyle(data.settings.style);
  };
  const action = (item: Feedback, a: "review" | "send" | "undo") => {
    try {
      if (put(transition(item, a)))
        notify(
          a === "send"
            ? "已确认发送，并保存实际发送时间"
            : a === "undo"
              ? "已撤销发送确认"
              : "审核通过，可以复制发送",
        );
    } catch (e) {
      notify(String(e));
    }
  };
  const copy = async (item: Feedback) => {
    try {
      await navigator.clipboard.writeText(item.text);
      notify("已复制，请发送给家长后手动确认");
    } catch {
      notify("复制失败，请在编辑框中手动选择并复制");
    }
  };
  const generate = () => {
    if (f && student)
      edit({ text: template(student.name, f, style, data.settings.emoji) });
  };
  const polish = async () => {
    if (!f || !student) return;
    const snapshot = localStorage.getItem(STORAGE);
    setBusy(true);
    try {
      const res = await fetch("/api/polish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aiToken}`,
        },
        body: JSON.stringify({
          name: student.name,
          feedback: f,
          style,
          emoji: data.settings.emoji,
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw Error("AI 暂不可用");
      const result = await res.json();
      if (typeof result.text !== "string" || !result.text.trim())
        throw Error("无有效文案");
      if (localStorage.getItem(STORAGE) !== snapshot) {
        notify("记录已在其他标签页更新，已丢弃本次 AI 结果");
        return;
      }
      edit({ text: result.text });
      notify("AI 文案已生成，请逐项核对事实");
    } catch {
      if (localStorage.getItem(STORAGE) !== snapshot) {
        notify("记录已更新，请重新查看后再生成");
        return;
      }
      edit({
        text: f.text || template(student.name, f, style, data.settings.emoji),
      });
      notify("AI 不可用，已保留原文或使用基础模板");
    } finally {
      setBusy(false);
    }
  };
  const changeDay = (n: number) => {
    const d = new Date(date + "T12:00:00");
    d.setDate(d.getDate() + n);
    setDate(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    );
  };
  const exportData = () => {
    const blob = new Blob(
      [
        boot.error
          ? localStorage.getItem(STORAGE) || ""
          : JSON.stringify(data, null, 2),
      ],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `晚托备份-${today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    notify("已导出本机数据");
  };
  return (
    <div className="app">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(e) => e.preventDefault()}>
          <span className="brand-icon">
            <Leaf size={23} />
          </span>
          <span>
            晚托<span className="brand-small">老师的每日工作台</span>
          </span>
          <span className="version">2.0</span>
        </a>
        <div className="workspace-label">工作空间</div>
        <nav>
          {navigation.map((n) => (
            <button
              key={n.name}
              className={page === n.name ? "nav active" : "nav"}
              onClick={() => {
                setPage(n.name);
                setFilter("全部学生");
                setSearch("");
              }}
            >
              <n.icon size={19} />
              {n.name}
              {n.name === "反馈待发" && counts[2] > 0 && (
                <span className="nav-count">{counts[2]}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="side-note">
          <div className="note-icon">✦</div>
          <b>每一份反馈，都是一份关注</b>
          <p>
            把时间留给孩子，
            <br />
            把琐碎交给工作台。
          </p>
        </div>
        <div className="local">
          <ShieldCheck size={16} />
          <span>
            数据仅保存在本机<small>未开启云端同步</small>
          </span>
          <span className="dot" />
        </div>
        <div className="teacher">
          <span className="avatar teacher-avatar">师</span>
          <div>
            <b>晚托老师</b>
            <small>本地工作空间</small>
          </div>
          <PanelLeftClose size={17} />
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span>
            工作空间 <span className="slash">/</span> <b>{page}</b>
          </span>
          <div className="top-right">
            <span className="local-pill">
              <span className="dot" /> 本机保存
            </span>
            <span className="avatar small-avatar">师</span>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <div className="eyebrow">陪伴成长，从今天的小事开始</div>
              <h1>
                {page === "今日工作台" ? "把每一份成长，认真记录。" : page}
              </h1>
              <p>
                {page === "今日工作台"
                  ? "记录课堂里的点滴，让家长看见孩子的每一步。"
                  : page === "历史记录"
                    ? "找到那一天的记录，补上一份及时的关心。"
                    : page === "反馈待发"
                      ? "审核通过的反馈在这里。复制后，请记得手动确认发送。"
                      : page === "学生管理"
                        ? "管理学生名单，停用学生不会删除历史记录。"
                        : "按你的习惯，让每天的反馈更顺手。"}
              </p>
            </div>
            <div className="date-control">
              <button aria-label="前一天" onClick={() => changeDay(-1)}>
                <ChevronLeft size={16} />
              </button>
              <input
                aria-label="反馈日期"
                type="date"
                value={date}
                onChange={(e) => {
                  if (e.target.value) setDate(e.target.value);
                }}
              />
              <button aria-label="后一天" onClick={() => changeDay(1)}>
                <ChevronRight size={16} />
              </button>
              <button className="today-btn" onClick={() => setDate(today())}>
                今天
              </button>
            </div>
          </div>
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          {page === "今日工作台" && (
            <>
              <section className="summary-grid">
                <div className="summary">
                  <span>
                    今日学生 <Users size={18} />
                  </span>
                  <strong>
                    {active.length}
                    <small>位</small>
                  </strong>
                  <p>每一位，都值得被看见</p>
                </div>
                <div className="summary">
                  <span>
                    待记录 <FileText size={18} />
                  </span>
                  <strong>
                    {counts[0]}
                    <small>位</small>
                  </strong>
                  <p>
                    <i className="tiny-dot gray" /> 等待记录今天的表现
                  </p>
                </div>
                <div className="summary">
                  <span>
                    待审核 / 待发送 <Clock size={18} />
                  </span>
                  <strong>
                    {counts[1] + counts[2]}
                    <small>份</small>
                  </strong>
                  <p>
                    <i className="tiny-dot orange" /> {counts[1]} 份待审核，
                    {counts[2]} 份待发送
                  </p>
                </div>
                <div className="summary progress-card">
                  <span>
                    反馈发送进度 <CheckCheck size={18} />
                  </span>
                  <strong>
                    {sent}
                    <em>/ {active.length}</em>
                    <small>份</small>
                  </strong>
                  <div className="progress-track">
                    <div
                      style={{
                        width: `${active.length ? (sent / active.length) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <p>
                    {remaining
                      ? `还有 ${remaining} 位学生的反馈待完成`
                      : "今日反馈已全部发送"}
                  </p>
                </div>
              </section>
              <div className="reminder">
                <span className="reminder-symbol">
                  <Clock size={18} />
                </span>
                <span>
                  <b>
                    {remaining
                      ? `还有 ${remaining} 份反馈等你完成`
                      : "今天的反馈都已完成"}
                  </b>
                  <small>
                    生成或复制反馈后，记得在实际发送后确认“已发送”。
                  </small>
                </span>
                <button onClick={() => setFilter("未完成")}>
                  查看未完成 <ArrowUpRight size={16} />
                </button>
              </div>
            </>
          )}
          {["今日工作台", "历史记录", "反馈待发"].includes(page) &&
            historicalPending.length > 0 && (
              <section className="history-pending">
                <div>
                  <h3>
                    <Clock size={16} />
                    历史未发送 <span>{historicalPending.length} 份</span>
                  </h3>
                  <p>以下已记录的反馈仍未发送，包括待审核内容。</p>
                </div>
                <div className="pending-items">
                  {historicalPending
                    .filter((x) => {
                      const s = data.students.find((s) => s.id === x.studentId);
                      return !search || s?.name.includes(search);
                    })
                    .map((item) => (
                      <button
                        key={key(item.studentId, item.date)}
                        onClick={() => {
                          setDate(item.date);
                          open(item.studentId);
                        }}
                      >
                        <b>
                          {data.students.find((s) => s.id === item.studentId)
                            ?.name || "已归档学生"}
                        </b>
                        <span>{item.date}</span>
                        <span
                          className={`status status-${statuses.indexOf(item.status)}`}
                        >
                          {item.status}
                        </span>
                        <ChevronRight size={14} />
                      </button>
                    ))}
                </div>
              </section>
            )}
          {["今日工作台", "反馈待发", "历史记录"].includes(page) && (
            <section className="student-panel">
              <div className="panel-top">
                <div>
                  <h2>
                    {page === "今日工作台"
                      ? "学生反馈"
                      : page === "历史记录"
                        ? "历史反馈"
                        : "待发送反馈"}{" "}
                    <span>{students.length}</span>
                  </h2>
                  <p>{date === today() ? "今天" : date}，从一位学生开始。</p>
                </div>
                <button
                  className="primary"
                  onClick={() => {
                    const first = students.find(
                      (s) => get(s.id).status !== "已发送",
                    );
                    if (first) open(first.id);
                    else notify("当前没有需要处理的学生");
                  }}
                >
                  <Plus size={16} /> 开始记录
                </button>
              </div>
              <div className="list-toolbar">
                <div className="tabs">
                  {["全部学生", "未记录", "待审核", "待发送", "已发送"].map(
                    (s) => (
                      <button
                        key={s}
                        className={filter === s ? "tab selected" : "tab"}
                        onClick={() => setFilter(s)}
                      >
                        {s}
                        {s !== "全部学生" && (
                          <small>{counts[statuses.indexOf(s as Status)]}</small>
                        )}
                      </button>
                    ),
                  )}
                </div>
                <label className="search">
                  <Search size={16} />
                  <input
                    aria-label="搜索学生"
                    placeholder="搜索学生姓名、年级"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>学生</th>
                      <th>作业完成情况</th>
                      <th>专注情况</th>
                      <th>反馈状态</th>
                      <th>最近更新</th>
                      <th className="right">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((s, i) => {
                      const item = get(s.id);
                      return (
                        <tr key={s.id}>
                          <td>
                            <div className="student-name">
                              <span className={`avatar color-${i % 4}`}>
                                {s.name.slice(-2)}
                              </span>
                              <div>
                                <b>{s.name}</b>
                                <small>
                                  {s.grade}{" "}
                                  <span className="demo-label">虚拟学生</span>
                                </small>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span
                              className={
                                item.record.homework === "未核实" ? "muted" : ""
                              }
                            >
                              {item.record.homework === "未核实"
                                ? "—"
                                : item.record.homework}
                            </span>
                          </td>
                          <td
                            className={
                              item.record.focus === "未记录" ? "muted" : ""
                            }
                          >
                            {item.record.focus === "未记录"
                              ? "—"
                              : item.record.focus}
                          </td>
                          <td>
                            <span
                              className={`status status-${statuses.indexOf(item.status)}`}
                            >
                              <i />
                              {item.status}
                            </span>
                          </td>
                          <td className="muted update-time">
                            {data.feedbacks[key(s.id, date)]
                              ? new Date(item.updatedAt).toLocaleTimeString(
                                  "zh-CN",
                                  { hour: "2-digit", minute: "2-digit" },
                                )
                              : "尚未记录"}
                          </td>
                          <td className="right">
                            <button
                              className="row-action"
                              onClick={() => open(s.id)}
                            >
                              {item.status === "未记录"
                                ? "记录反馈"
                                : item.status === "已发送"
                                  ? "查看反馈"
                                  : "继续处理"}{" "}
                              <ChevronRight size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!students.length && (
                  <div className="empty">
                    <Leaf size={30} />
                    <h3>这里暂时没有学生反馈</h3>
                    <p>试试其他筛选条件，或前往学生管理添加学生。</p>
                  </div>
                )}
              </div>
              <div className="table-footer">
                <span>
                  <ShieldCheck size={14} /> 输入记录自动保存至本机
                </span>
                <span>共 {students.length} 位学生</span>
              </div>
            </section>
          )}
          {page === "学生管理" && (
            <section className="settings-panel">
              <div className="section-heading">
                <h2>
                  学生名单 <small>首批为虚拟测试资料</small>
                </h2>
                <button
                  className="primary"
                  onClick={() =>
                    setStudentForm({
                      id: crypto.randomUUID(),
                      name: "",
                      grade: "三年级",
                      active: true,
                      createdAt: new Date().toISOString(),
                    })
                  }
                >
                  <Plus size={16} />
                  添加学生
                </button>
              </div>
              {data.students.map((s) => (
                <div className="manage-row" key={s.id}>
                  <span className="avatar color-0">{s.name.slice(-2)}</span>
                  <b>{s.name}</b>
                  <span>{s.grade}</span>
                  <span className="muted">{s.active ? "在托" : "已停用"}</span>
                  <button onClick={() => setStudentForm({ ...s })}>编辑</button>
                  <button
                    onClick={() =>
                      save({
                        ...data,
                        students: data.students.map((x) =>
                          x.id === s.id ? { ...x, active: !x.active } : x,
                        ),
                      })
                    }
                  >
                    {s.active ? "停用" : "启用"}
                  </button>
                </div>
              ))}
            </section>
          )}
          {page === "设置" && (
            <div className="settings-grid">
              <section className="settings-panel">
                <h2>反馈偏好</h2>
                <label className="field">
                  默认风格
                  <select
                    value={data.settings.style}
                    onChange={(e) =>
                      save({
                        ...data,
                        settings: {
                          ...data.settings,
                          style: e.target.value as Style,
                        },
                      })
                    }
                  >
                    {["自然亲切", "简洁专业", "温和鼓励"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="check-field">
                  <input
                    type="checkbox"
                    checked={data.settings.emoji}
                    onChange={(e) =>
                      save({
                        ...data,
                        settings: { ...data.settings, emoji: e.target.checked },
                      })
                    }
                  />
                  使用少量 Emoji
                </label>
                <h2>AI 润色</h2>
                <p>
                  基础模板始终可用。AI
                  需要维护人员在服务端配置；生成后仍需老师核对事实。
                </p>
                <label className="field">
                  服务访问口令（仅当前会话）
                  <input
                    type="password"
                    autoComplete="off"
                    value={aiToken}
                    onChange={(e) => setAiToken(e.target.value)}
                    placeholder="由维护人员提供，非模型 API 密钥"
                  />
                </label>
                <p className="muted">
                  模型密钥仅在服务器保存，此处不接收模型密钥。
                </p>
              </section>
              <section className="settings-panel">
                <h2>数据管理</h2>
                <div className="storage-message">
                  <ShieldCheck size={25} />
                  <div>
                    <b>本机保存 · 未云端同步</b>
                    <p>
                      数据仅在此浏览器中。手机和电脑不会互相同步。清理浏览器数据会删除记录，请定期导出。
                    </p>
                  </div>
                </div>
                <button className="secondary" onClick={exportData}>
                  <Download size={16} /> 导出全部数据 JSON
                </button>
                <hr />
                <h3>删除本机全部数据</h3>
                <p>将删除所有学生和反馈，无法撤销。建议先导出备份。</p>
                <button
                  className="danger"
                  onClick={() => {
                    if (
                      prompt("请输入“删除全部数据”以确认") === "删除全部数据"
                    ) {
                      if (save({ ...initial(), students: [], feedbacks: {} }))
                        notify("已删除全部本机数据");
                    }
                  }}
                >
                  删除全部数据
                </button>
              </section>
            </div>
          )}
          <footer className="page-footer">
            <Leaf size={14} /> 用心记录，安心陪伴。<span>晚托工作台 2.0</span>
          </footer>
        </main>
      </div>
      {selected && student && f && (
        <div className="overlay">
          <section
            className="editor"
            role="dialog"
            aria-modal="true"
            aria-label="学生反馈录入"
          >
            <div className="editor-head">
              <div>
                <span className="eyebrow">
                  {f.date} · {student.grade}
                </span>
                <h2>
                  {student.name}的晚托反馈{" "}
                  <span
                    className={`status status-${statuses.indexOf(f.status)}`}
                  >
                    {f.status}
                  </span>
                </h2>
              </div>
              <button
                aria-label="关闭录入"
                disabled={busy}
                onClick={() => setSelected(null)}
              >
                <X />
              </button>
            </div>
            <div className="editor-body">
              <fieldset disabled={busy || f.status === "已发送"}>
                <div className="record-column">
                  <h3>
                    <span className="step">1</span>记录今天的情况{" "}
                    <small>点击选择，再次点击可撤销</small>
                  </h3>
                  {(
                    [
                      {
                        field: "homework",
                        label: "作业完成情况",
                        values: [
                          "全部完成",
                          "基本完成",
                          "部分未完成",
                          "未核实",
                        ],
                      },
                      {
                        field: "quality",
                        label: "作业质量",
                        values: ["较好", "一般", "需订正", "未记录"],
                      },
                      {
                        field: "focus",
                        label: "专注情况",
                        values: ["专注", "偶尔分心", "多次提醒", "未记录"],
                      },
                    ] as const
                  ).map((group) => (
                    <div className="choice-group" key={group.field}>
                      <label>{group.label}</label>
                      <div className="choices">
                        {group.values.map((v) => (
                          <button
                            type="button"
                            key={v}
                            className={
                              f.record[group.field] === v
                                ? "choice chosen"
                                : "choice"
                            }
                            onClick={() =>
                              edit({
                                record: {
                                  ...f.record,
                                  [group.field]:
                                    f.record[group.field] === v
                                      ? group.field === "homework"
                                        ? "未核实"
                                        : "未记录"
                                      : v,
                                },
                              })
                            }
                          >
                            {f.record[group.field] === v && <Check size={13} />}{" "}
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {(
                    [
                      {
                        field: "attitudes",
                        label: "学习态度",
                        values: [
                          "积极主动",
                          "认真订正",
                          "愿意提问",
                          "配合老师",
                        ],
                      },
                      {
                        field: "improvements",
                        label: "需要关注",
                        values: [
                          "书写规范",
                          "检查习惯",
                          "时间安排",
                          "独立思考",
                        ],
                      },
                    ] as const
                  ).map((g) => (
                    <div className="choice-group" key={g.field}>
                      <label>
                        {g.label}
                        <small>可多选</small>
                      </label>
                      <div className="choices">
                        {g.values.map((v) => (
                          <button
                            className={
                              f.record[g.field].includes(v)
                                ? "choice chosen"
                                : "choice"
                            }
                            key={v}
                            onClick={() =>
                              edit({
                                record: {
                                  ...f.record,
                                  [g.field]: f.record[g.field].includes(v)
                                    ? f.record[g.field].filter((x) => x !== v)
                                    : [...f.record[g.field], v],
                                },
                              })
                            }
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <label className="field">
                    具体事件 <small>只写真实观察到的情况</small>
                    <textarea
                      aria-label="具体事件"
                      placeholder="例如：数学应用题第 3 题订正后，能说出解题思路。"
                      value={f.record.event}
                      onChange={(e) =>
                        edit({ record: { ...f.record, event: e.target.value } })
                      }
                    />
                  </label>
                </div>
                <div className="text-column">
                  <h3>
                    <span className="step">2</span>生成与审核{" "}
                    <small>文案可以直接修改</small>
                  </h3>
                  <div className="generation-tools">
                    <select
                      aria-label="文案风格"
                      value={style}
                      onChange={(e) => setStyle(e.target.value as Style)}
                    >
                      {["自然亲切", "简洁专业", "温和鼓励"].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                    <button className="primary" onClick={generate}>
                      <Sparkles size={15} />
                      生成基础反馈
                    </button>
                  </div>
                  <textarea
                    className="feedback-text"
                    aria-label="反馈文案"
                    placeholder="先记录学生情况，再生成反馈。生成后请核对事实。"
                    value={f.text}
                    onChange={(e) => edit({ text: e.target.value })}
                  />
                  <div className="text-tools">
                    <button
                      disabled={!f.text}
                      onClick={() =>
                        edit({
                          text: f.text
                            .split("\n")
                            .filter(
                              (s) =>
                                !s.includes("感谢您的配合") &&
                                !s.includes("我们一起陪伴"),
                            )
                            .join("\n")
                            .trim(),
                        })
                      }
                    >
                      一键精简
                    </button>
                    <button
                      disabled={!f.text}
                      onClick={() =>
                        edit({
                          text: f.text
                            .replace(/；/g, "；\n")
                            .replace(/\n{3,}/g, "\n\n"),
                        })
                      }
                    >
                      重新排版
                    </button>
                    <button onClick={generate}>按所选语气重生成</button>
                    <button onClick={polish}>
                      <Sparkles size={13} />
                      {busy ? "润色中…" : "AI 润色"}
                    </button>
                  </div>
                  <div className="gentle-note">
                    <ShieldCheck size={15} />
                    <span>
                      原始记录与文案分开保存。重新生成会替换文案，保留原始记录；发送前请人工审核。
                    </span>
                  </div>
                </div>
              </fieldset>
              {f.status === "已发送" && (
                <div className="sent-info">
                  <CheckCheck size={18} />
                  实际发送时间：{new Date(f.sentAt!).toLocaleString("zh-CN")}
                  <button onClick={() => action(f, "undo")}>
                    撤销发送确认
                  </button>
                </div>
              )}
            </div>
            <div className="editor-footer">
              <span>
                <span className="dot" />
                {error ? "保存失败，请勿关闭" : "已保存至本机"}
              </span>
              <div>
                {f.status === "待审核" && (
                  <button
                    className="primary"
                    disabled={!f.text.trim() || busy}
                    onClick={() => action(f, "review")}
                  >
                    <Check size={16} />
                    审核通过
                  </button>
                )}
                {(f.status === "待发送" || f.status === "已发送") && (
                  <button className="secondary" onClick={() => copy(f)}>
                    <Copy size={16} />
                    复制反馈
                  </button>
                )}
                {f.status === "待发送" && (
                  <button className="primary" onClick={() => action(f, "send")}>
                    <Send size={16} />
                    确认已发送
                  </button>
                )}
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    const i = students.findIndex((s) => s.id === selected);
                    if (i >= 0 && i < students.length - 1)
                      open(students[i + 1].id);
                    else {
                      setSelected(null);
                      notify("已到当前名单末尾");
                    }
                  }}
                >
                  下一位 <ChevronRight size={15} />
                </button>
              </div>
            </div>
            <div className="delete-record">
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm(`删除${student.name}在${date}的反馈？`)) {
                    const feedbacks = { ...data.feedbacks };
                    delete feedbacks[key(student.id, date)];
                    if (save({ ...data, feedbacks })) setSelected(null);
                  }
                }}
              >
                删除此日反馈
              </button>
            </div>
          </section>
        </div>
      )}
      {studentForm && (
        <div className="overlay">
          <form
            role="dialog"
            aria-modal="true"
            aria-label="编辑学生资料"
            className="student-modal"
            onSubmit={(e) => {
              e.preventDefault();
              if (!studentForm.name.trim()) return;
              const s = { ...studentForm, name: studentForm.name.trim() };
              if (
                save({
                  ...data,
                  students: data.students.some((x) => x.id === s.id)
                    ? data.students.map((x) => (x.id === s.id ? s : x))
                    : [...data.students, s],
                })
              )
                setStudentForm(null);
            }}
          >
            <div className="section-heading">
              <h2>学生资料</h2>
              <button
                type="button"
                aria-label="关闭学生资料"
                onClick={() => setStudentForm(null)}
              >
                <X />
              </button>
            </div>
            <label className="field">
              姓名
              <input
                aria-label="学生姓名"
                required
                maxLength={30}
                value={studentForm.name}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, name: e.target.value })
                }
              />
            </label>
            <label className="field">
              年级
              <input
                aria-label="学生年级"
                required
                maxLength={30}
                value={studentForm.grade}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, grade: e.target.value })
                }
              />
            </label>
            <button className="primary" type="submit">
              保存学生
            </button>
          </form>
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          <Check size={17} />
          {notice}
        </div>
      )}
    </div>
  );
}
