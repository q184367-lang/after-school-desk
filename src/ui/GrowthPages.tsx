import { confirmLeave, useLeaveGuard } from "../leave-guard";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, LockKeyhole, Copy } from "lucide-react";
import { useWorkbench } from "../store";
import {
  checkSiteSession,
  SiteSessionExpired,
  siteSignInPath,
} from "../site-session";
import { useGrowth } from "./GrowthContext";
import { scoreDimensions, scoreStats } from "../growth";
import {
  addDays,
  weekRange,
  shanghaiDate,
  weeklySources,
  sourceFingerprint,
  ruleWeekly,
  weeklyKey,
  parentSafe,
  type WeeklyFeedback,
} from "../weekly";
import type { Style, Student } from "../domain";
const studentLabel = (s: Student, all: Student[]) =>
  all.filter((other) => other.name === s.name).length > 1
    ? `${s.name}（${s.grade} · ${s.id.slice(-6)}）`
    : s.name;
import { ScoreCard } from "./ScoreCard";
import { SearchBox, Empty } from "./Common";
export function TeacherConnection() {
  const { session, connect, disconnect } = useGrowth();
  const [token, setToken] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <details className="surface teacher-connection">
      <summary>
        <LockKeyhole size={15} />
        {session ? `认证教师：${session.id}` : "内部数据保存方式：本机"}
        <ChevronRight size={15} />
      </summary>
      <div>
        <p className="private-note">
          本机模式不是账号权限隔离，共享浏览器可读取本机数据。认证后端模式需要管理员配置服务；仅积分保存到后端，学生名单和日反馈仍在本机。
        </p>
        {session ? (
          <button
            className="secondary wide"
            onClick={() => {
              if (!confirmLeave()) return;
              disconnect();
              setToken("");
            }}
          >
            退出教师服务并清除会话评分
          </button>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!confirmLeave()) return;
              setBusy(true);
              setError("");
              try {
                await connect(token);
                setToken("");
              } catch (e) {
                setError(String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="form-label">
              教师访问口令（仅会话内存）
              <input
                aria-label="教师访问口令"
                autoComplete="off"
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
            </label>
            <button className="secondary wide" disabled={busy || !token.trim()}>
              {busy ? "连接中…" : "连接认证后端"}
            </button>
            {error && (
              <p className="inline-error" role="alert">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    </details>
  );
}
export function GrowthPage() {
  const { data, open } = useWorkbench(),
    { scores, session, remove } = useGrowth();
  const [search, setSearch] = useState(""),
    [studentId, setStudentId] = useState(data.students[0]?.id || ""),
    [selectedDate, setSelectedDate] = useState(shanghaiDate()),
    [edit, setEdit] = useState(false);
  const range = weekRange(selectedDate),
    list = data.students.filter((s) => s.name.includes(search));
  const records = scores
    .filter((s) => s.studentId === studentId)
    .sort((a, b) => b.date.localeCompare(a.date));
  const week = records.filter(
      (s) => s.date >= range.start && s.date <= range.end,
    ),
    stats = scoreStats(week);
  const current = records.find((s) => s.date === selectedDate);
  return (
    <div className="page growth-page">
      <div className="page-title">
        <h1>学生成长记录</h1>
        <span>老师内部</span>
      </div>
      <TeacherConnection />
      <SearchBox value={search} onChange={setSearch} />
      <div className="growth-roster">
        {list.map((s) => (
          <button
            key={s.id}
            className={s.id === studentId ? "selected" : ""}
            onClick={() => {
              if (!confirmLeave()) return;
              setStudentId(s.id);
              setEdit(false);
            }}
          >
            {studentLabel(s, data.students)}
            <small>
              {scores.some(
                (r) => r.studentId === s.id && r.date === shanghaiDate(),
              )
                ? "今日已评分"
                : "今日未评分"}
            </small>
          </button>
        ))}
      </div>
      {studentId ? (
        <>
          <label className="form-label">
            查看日期
            <input
              aria-label="评分日期"
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value && confirmLeave()) {
                  setSelectedDate(e.target.value);
                  setEdit(false);
                }
              }}
            />
          </label>
          <section className="surface growth-summary">
            <h2>
              本周 {range.start} — {range.end}
            </h2>
            <p>
              有效评分 {stats.days} 天 · 积分 {stats.actualScore}/
              {stats.effectiveMax}
            </p>
            <p>
              本周平均得分率：
              {stats.rate === null ? "暂无有效评分" : stats.rate + "%"}
              <small>（总得分 ÷ 实际满分）</small>
            </p>
          </section>
          <h2 className="section-label">最近7天</h2>
          <section className="surface score-history">
            {Array.from({ length: 7 }, (_, i) => addDays(selectedDate, -i)).map(
              (when) => {
                const score = records.find((s) => s.date === when);
                return (
                  <button
                    key={when}
                    onClick={() => {
                      if (!confirmLeave()) return;
                      setSelectedDate(when);
                      setEdit(false);
                    }}
                  >
                    <span>{when}</span>
                    <span>
                      {!score
                        ? "未评分"
                        : score.effectiveMax
                          ? `${score.actualScore}/${score.effectiveMax}`
                          : "暂无有效评分"}
                    </span>
                    <ChevronRight size={15} />
                  </button>
                );
              },
            )}
          </section>
          <section className="surface score-detail">
            <h2>{selectedDate} 的内部记录</h2>
            {current ? (
              <>
                {scoreDimensions.map((d) => (
                  <div className="score-history-dimension" key={d.key}>
                    <b>
                      {d.label}：
                      {current[d.field] === null
                        ? "不适用"
                        : `${current[d.field]}/${d.max}`}
                    </b>
                    <p>{current.notes[d.key] || "未填写说明"}</p>
                  </div>
                ))}
                <p className="muted">
                  评分老师：
                  {current.evaluatorId.startsWith("local-")
                    ? "本机老师标识（非认证账号）"
                    : current.evaluatorId}
                </p>
                <details>
                  <summary>修改记录（{current.audit.length}）</summary>
                  {current.audit.map((a, i) => (
                    <p className="muted" key={i}>
                      {new Date(a.at).toLocaleString("zh-CN")} · 修改前{" "}
                      {a.previous.actualScore}/{a.previous.effectiveMax} ·{" "}
                      {Object.values(a.previous.notes)
                        .filter(Boolean)
                        .join("；") || "无额外说明"}
                    </p>
                  ))}
                </details>
                <button
                  className="secondary wide"
                  onClick={() => {
                    if (confirmLeave()) setEdit(!edit);
                  }}
                >
                  编辑当日评分
                </button>
                <button
                  className="text-button centered"
                  onClick={() => {
                    if (confirm("删除此日内部评分？不影响每日反馈。"))
                      void remove(current);
                  }}
                >
                  删除当日评分
                </button>
              </>
            ) : (
              <>
                <p className="muted">此日未评分，不按0分或负面表现处理。</p>
                <button
                  className="secondary wide"
                  onClick={() => {
                    if (confirmLeave()) setEdit(!edit);
                  }}
                >
                  补充当日评分
                </button>
              </>
            )}
          </section>
          {edit && (
            <ScoreCard
              key={studentId + selectedDate + (session?.id || "")}
              studentId={studentId}
              date={selectedDate}
              expanded
            />
          )}
          <button
            className="text-button centered"
            onClick={() => open(studentId, selectedDate, "record")}
          >
            查看当日反馈（积分不会带入文案）
          </button>
        </>
      ) : (
        <Empty
          title="请先添加学生"
          text="在更多 → 学生管理中添加虚拟或实际学生。"
        />
      )}
    </div>
  );
}
interface Draft {
  generated: string;
  text: string;
  method: "ai" | "rules";
  fingerprint: string;
  ids: string[];
  style: Style;
  emoji: boolean;
  remark: string;
}
const draftPrefix = "after-school-weekly-draft-v1:";
function readDraft(
  id: string,
): {
  draft: Draft | null;
  style: Style;
  emoji: boolean;
  remark: string;
} | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(draftPrefix + id) || "null");
    if (
      !v ||
      !["自然亲切", "简洁专业", "温和鼓励"].includes(v.style) ||
      typeof v.emoji !== "boolean" ||
      typeof v.remark !== "string"
    )
      return null;
    if (
      v.draft !== null &&
      (!v.draft ||
        typeof v.draft.text !== "string" ||
        typeof v.draft.generated !== "string" ||
        typeof v.draft.fingerprint !== "string" ||
        !Array.isArray(v.draft.ids) ||
        !v.draft.ids.every((id: unknown) => typeof id === "string") ||
        !["ai", "rules"].includes(v.draft.method))
    )
      return null;
    return v;
  } catch {
    return null;
  }
}
export function WeeklyPage() {
  const { data, save, notify, readOnly } = useWorkbench(),
    { session } = useGrowth();
  const initialCache = readDraft(
    weeklyKey(data.students[0]?.id || "", weekRange().start),
  );
  const initialSaved =
    data.weeklyFeedbacks?.[
      weeklyKey(data.students[0]?.id || "", weekRange().start)
    ];
  const [studentId, setStudentId] = useState(data.students[0]?.id || ""),
    [when, setWhen] = useState(shanghaiDate()),
    [style, setStyle] = useState<Style>(
      initialCache?.style ?? initialSaved?.style ?? data.settings.style,
    ),
    [emoji, setEmoji] = useState(
      initialCache?.emoji ?? initialSaved?.emoji ?? data.settings.emoji,
    ),
    [remark, setRemark] = useState(
      initialCache?.remark ?? initialSaved?.remark ?? "",
    ),
    [draft, setDraft] = useState<Draft | null>(initialCache?.draft ?? null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | SiteSessionExpired>(""),
    [reviewed, setReviewed] = useState(false),
    [method, setMethod] = useState<"tryAI" | "rules">("tryAI");
  const range = weekRange(when),
    id = weeklyKey(studentId, range.start),
    sources = weeklySources(data, studentId, range.start),
    fingerprint = sourceFingerprint(sources),
    saved = data.weeklyFeedbacks?.[id],
    text = draft?.text ?? saved?.finalEditedText ?? "",
    mode = draft?.method ?? saved?.method;
  const displayedFingerprint = draft?.fingerprint ?? saved?.sourceFingerprint,
    stale =
      displayedFingerprint !== undefined &&
      displayedFingerprint !== fingerprint;
  const [cacheError, setCacheError] = useState(false);
  useEffect(() => {
    try {
      sessionStorage.setItem(
        draftPrefix + id,
        JSON.stringify({ draft, style, emoji, remark }),
      );
      setCacheError(false);
    } catch {
      setCacheError(true);
    }
  }, [id, draft, style, emoji, remark]);
  useLeaveGuard(
    cacheError && (!!draft || !!remark),
    "草稿暂存失败，离开会丢失未保存的修改。确认离开？",
  );
  const active = useRef({ id, fingerprint });
  useEffect(
    () => () => {
      active.current = { id: "", fingerprint: "" };
    },
    [],
  );
  active.current = { id, fingerprint };
  const name = data.students.find((s) => s.id === studentId)?.name || "";
  const select = (student: string, date: string) => {
    if (
      draft?.text &&
      draft.text !== (saved?.finalEditedText || "") &&
      !confirm("当前草稿尚未归档，已暂存在本标签页。确认切换？")
    )
      return;
    setStudentId(student);
    setWhen(date);
    const cache = readDraft(weeklyKey(student, weekRange(date).start));
    setDraft(cache?.draft ?? null);
    setError("");
    setReviewed(false);
    const selected =
      data.weeklyFeedbacks?.[weeklyKey(student, weekRange(date).start)];
    setRemark(cache?.remark ?? selected?.remark ?? "");
    setStyle(cache?.style ?? selected?.style ?? data.settings.style);
    setEmoji(cache?.emoji ?? selected?.emoji ?? data.settings.emoji);
  };
  const generate = async () => {
    if (!sources.length) {
      setError("暂无足够记录，请先保存本周每日反馈。只有积分不能生成周反馈。");
      return;
    }
    if (
      text &&
      !confirm("重新生成只替换当前草稿，不覆盖已保存的人工版本。继续？")
    )
      return;
    const requestId = id,
      requestFingerprint = fingerprint;
    setBusy(true);
    setError("");
    setReviewed(false);
    try {
      let generated = "",
        used: "ai" | "rules" = "rules",
        fallback: string | SiteSessionExpired = "";
      if (method === "tryAI") {
        try {
            const response = await fetch(session ? "/api/weekly" : "/api/site-weekly", {
              method: "POST",
              redirect: "manual",
              headers: {
                "Content-Type": "application/json",
                ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
              },
              body: JSON.stringify({
                studentId,
                name,
                weekStart: range.start,
                days: sources,
                remark,
                style,
                emoji,
              }),
              signal: AbortSignal.timeout(18000),
            });
            if (!session) checkSiteSession(response);
            if (!response.ok) throw Error("AI不可用");
            const body = await response.json();
            if (typeof body.text !== "string" || !parentSafe(body.text))
              throw Error("输出无效");
            generated = body.text;
            used = "ai";
          } catch (error) {
            fallback = error instanceof SiteSessionExpired
              ? error
              : "AI请求失败，已使用规则模板（非AI），已保存版本保持不变";
          }
      }
      if (!generated)
        generated = ruleWeekly(
          name,
          sources,
          remark,
          style,
          emoji,
          (saved ? 1 : 0) + (draft ? 1 : 0),
        );
      if (
        active.current.id !== requestId ||
        active.current.fingerprint !== requestFingerprint
      ) {
        notify("来源或学生已改变，已丢弃本次生成结果");
        return;
      }
      setDraft({
        text: generated,
        generated,
        method: used,
        fingerprint: requestFingerprint,
        ids: sources.map((s) => s.id),
        style,
        emoji,
        remark,
      });
      if (fallback) setError(fallback);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  const saveWeekly = () => {
    if (!text.trim() || !parentSafe(text)) {
      setError("请检查文案：不得含内部积分、排名、诊断或无依据的夸大判断。");
      return;
    }
    if (stale) {
      setError("来源已修改，请重新生成或核对来源后再保存。");
      return;
    }
    if (!reviewed) {
      setError("请先自行核对文案后确认。");
      return;
    }
    if (
      saved &&
      saved.finalEditedText !== text &&
      !confirm("确认用当前人工核对版本替换已保存周反馈？")
    )
      return;
    const now = new Date().toISOString();
    const w: WeeklyFeedback = {
      id,
      studentId,
      weekStart: range.start,
      weekEnd: range.end,
      sourceDailyFeedbackIds: draft?.ids || saved?.sourceDailyFeedbackIds || [],
      sourceFingerprint: displayedFingerprint || fingerprint,
      generatedText: draft?.generated || saved?.generatedText || "",
      finalEditedText: text,
      status: "reviewed",
      method: mode || "rules",
      remark: draft?.remark ?? saved?.remark ?? remark,
      style: draft?.style || saved?.style || style,
      emoji: draft?.emoji ?? saved?.emoji ?? emoji,
      createdAt: saved?.createdAt || now,
      updatedAt: now,
    };
    if (
      save({ ...data, weeklyFeedbacks: { ...data.weeklyFeedbacks, [id]: w } })
    ) {
      setDraft(null);
      setError("");
      notify("本周反馈已保存，尚未自动发送");
    }
  };
  const copy = async () => {
    if (!text.trim() || !parentSafe(text) || !reviewed) {
      setError("请核对家长文案并勾选确认后复制。");
      return;
    }
    if (stale) {
      setError("来源已改变，请先核对并更新周反馈。");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      notify("已复制周反馈，请由老师自行发送");
    } catch {
      setError("复制失败，请在文案框手动选择并复制");
    }
  };
  return (
    <div className="page weekly-page">
      <div className="page-title weekly-head">
        <h1>每周反馈</h1>
        <span className="weekly-source-badge">
          本周有效记录 {sources.length} 天
        </span>
      </div>

      <section className="surface weekly-compact-bar">
        <div className="weekly-bar-row">
          <select
            className="weekly-student-select"
            aria-label="周反馈学生"
            disabled={busy}
            value={studentId}
            onChange={(e) => select(e.target.value, when)}
          >
            {data.students.map((s) => (
              <option key={s.id} value={s.id}>
                {studentLabel(s, data.students)}
                {s.active ? "" : "（已停用）"}
              </option>
            ))}
          </select>

          <div className="week-controls weekly-range-pill">
            <button
              type="button"
              aria-label="上一周"
              disabled={busy}
              onClick={() => select(studentId, addDays(range.start, -7))}
            >
              <ChevronLeft size={16} />
            </button>
            <label className="weekly-date-trigger" title="点击切换任意日期所在周">
              <span>
                {range.start} — {range.end}
              </span>
              <input
                aria-label="周反馈日期"
                type="date"
                disabled={busy}
                value={when}
                onChange={(e) =>
                  e.target.value && select(studentId, e.target.value)
                }
              />
            </label>
            <button
              type="button"
              aria-label="下一周"
              disabled={busy}
              onClick={() => select(studentId, addDays(range.start, 7))}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <details className="weekly-source-inline">
          <summary>
            <span>
              {sources.length === 0
                ? "暂无足够记录。只有积分或空白记录不能生成周报。"
                : sources.length === 1
                  ? "仅 1 天有效记录（有限事实总结）· 查看来源"
                  : `依据本周 ${sources.length} 天晚托记录生成（不含内部积分）· 查看来源`}
            </span>
          </summary>
          {sources.length > 0 && (
            <div className="weekly-source-list">
              {sources.map((s) => (
                <div className="weekly-source" key={s.id}>
                  <b>{s.date}</b>
                  <p>{s.record.event || s.content || "结构化观察记录"}</p>
                </div>
              ))}
            </div>
          )}
        </details>
      </section>

      <section className="surface weekly-editor weekly-main-card">
        <div className="weekly-toolbar">
          <label className="weekly-tone-field">
            <span>语气</span>
            <select
              aria-label="周反馈语气"
              value={style}
              onChange={(e) => setStyle(e.target.value as Style)}
              disabled={busy}
            >
              <option value="自然亲切">自然亲切</option>
              <option value="简洁专业">简洁专业</option>
              <option value="温和鼓励">温和鼓励</option>
            </select>
          </label>
          <label className="weekly-emoji-toggle">
            <input
              type="checkbox"
              aria-label="周反馈Emoji"
              checked={emoji}
              onChange={(e) => setEmoji(e.target.checked)}
              disabled={busy}
            />
            <span>1个表情</span>
          </label>
          <button
            type="button"
            className="primary weekly-gen-btn"
            onClick={generate}
            disabled={!sources.length || busy || readOnly}
          >
            {busy ? "生成中…" : text ? "重新生成草稿" : "生成本周反馈"}
          </button>
        </div>

        <label className="weekly-remark-field">
          <span className="muted">补充备注（可选，不填评分/排名）</span>
          <textarea
            aria-label="周总结备注"
            rows={2}
            placeholder="例如：本周口算速度稳了一些，下周继续练应用题读题"
            maxLength={2000}
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            disabled={busy}
          />
        </label>

        {stale && (
          <p className="inline-error" role="alert">
            原始日反馈已修改，当前周反馈可能过期。已保存版本未被覆盖。
          </p>
        )}
        {error instanceof SiteSessionExpired ? (
          <div className="ai-error" role="alert">
            <span>工作台登录状态已失效，本次用规则模板生成。</span>
            <a href={siteSignInPath} target="_top">
              重新登录工作台
            </a>
          </div>
        ) : (
          error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )
        )}

        <div className="weekly-draft-head">
          <div className="weekly-draft-meta">
            <strong>家长周反馈文案</strong>
            {mode && (
              <span className="draft-source-pill">
                {mode === "ai"
                  ? "AI生成草稿 · 请人工核对"
                  : "规则模板生成（非AI） · 请人工核对"}
              </span>
            )}
            {saved && !draft && (
              <span className="draft-source-pill is-saved">已保存</span>
            )}
          </div>
          <span className="muted">{text.length} 字</span>
        </div>

        {draft && (
          <p
            className={cacheError ? "inline-error" : "weekly-cache-hint"}
            role="status"
          >
            {cacheError
              ? "草稿暂存失败，请先保存或复制备份。"
              : "草稿已暂存（刷新可恢复，保存后归档）"}
          </p>
        )}

        <textarea
          className="feedback-text weekly-textarea"
          aria-label="周反馈文案"
          placeholder="点击上方「生成本周反馈」后可直接微调编辑"
          disabled={readOnly || busy || (!draft && !saved)}
          value={text}
          onChange={(e) => {
            setDraft(
              draft
                ? { ...draft, text: e.target.value }
                : {
                    text: e.target.value,
                    generated: saved?.generatedText || "",
                    method: saved?.method || "rules",
                    fingerprint: saved?.sourceFingerprint || fingerprint,
                    ids: saved?.sourceDailyFeedbackIds || [],
                    style,
                    emoji,
                    remark,
                  },
            );
            setReviewed(false);
          }}
        />

        <label className="check-label weekly-review-check">
          <input
            type="checkbox"
            aria-label="已核对周反馈事实"
            checked={reviewed}
            disabled={busy || !text || stale}
            onChange={(e) => setReviewed(e.target.checked)}
          />
          <span>我已核对来源事实，文案可发给家长</span>
        </label>

        <div className="weekly-save-actions">
          <button
            type="button"
            className="secondary"
            disabled={!text || busy || !reviewed || stale}
            onClick={saveWeekly}
          >
            保存周反馈
          </button>
          <button
            type="button"
            className="primary"
            disabled={!text || busy || !reviewed || stale}
            onClick={copy}
          >
            <Copy size={16} />
            复制到微信
          </button>
        </div>

        <div className="weekly-footer-meta">
          {draft && saved && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                if (confirm("放弃当前未保存草稿，恢复已保存版本？")) {
                  setDraft(null);
                  setReviewed(false);
                }
              }}
            >
              恢复已保存的人工版本
            </button>
          )}
          {saved && (
            <span className="muted">
              已存：{new Date(saved.updatedAt).toLocaleString("zh-CN")} ·{" "}
              {saved.method === "ai" ? "AI" : "模板"}
            </span>
          )}
        </div>

        <details className="weekly-advanced">
          <summary>高级选项（生成方式）</summary>
          <div className="weekly-advanced-body">
            <label className="form-label">
              生成方式
              <select
                aria-label="周反馈生成方式"
                value={method}
                disabled={busy}
                onChange={(e) => setMethod(e.target.value as "tryAI" | "rules")}
              >
                <option value="tryAI">尝试既有 AI，不可用时降级</option>
                <option value="rules">只用规则模板（非AI）</option>
              </select>
            </label>
          </div>
        </details>
      </section>
      <TeacherConnection />
      <p className="footnote">不会自动向家长发送，不包含积分、分数或排名。</p>
    </div>
  );
}
