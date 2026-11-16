import { useLeaveGuard } from "../leave-guard";
import { registerScoreSession } from "../score-session";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LockKeyhole } from "lucide-react";
import {
  scoreDimensions,
  scoreTotals,
  type ScoreValue,
  assertScore,
} from "../growth";
import { useGrowth } from "./GrowthContext";
import { useWorkbench } from "../store";
import { isAfterSchool } from "../weekly";
import { key } from "../domain";
export function ScoreCard({
  studentId,
  date,
  expanded = false,
}: {
  studentId: string;
  date: string;
  expanded?: boolean;
}) {
  const { session, scores } = useGrowth();
  const { data } = useWorkbench();
  const previous = scores.find(
    (s) => s.studentId === studentId && s.date === date,
  );
  if (!isAfterSchool(data.feedbacks[key(studentId, date)] || {}))
    return (
      <p className="private-note">积分仅适用于晚托记录，家教模式保持独立。</p>
    );
  return (
    <ScoreForm
      key={`${studentId}:${date}:${previous?.updatedAt || ""}:${session?.id || data.localTeacherId || "local"}`}
      studentId={studentId}
      date={date}
      expanded={expanded}
      previous={previous}
    />
  );
}
import type { DailyScore, ScoreInput } from "../growth";
function ScoreForm({
  studentId,
  date,
  expanded,
  previous,
}: {
  studentId: string;
  date: string;
  expanded: boolean;
  previous?: DailyScore;
}) {
  const { session, saveDaily } = useGrowth(),
    { readOnly } = useWorkbench();
  const [values, setValues] = useState<Array<ScoreValue | undefined>>(
      previous
        ? [previous.homeworkScore, previous.focusScore, previous.reviewScore]
        : [undefined, undefined, undefined],
    ),
    [notes, setNotes] = useState(
      previous?.notes || { homework: "", focus: "", review: "" },
    ),
    [context, setContext] = useState<ScoreInput["context"]>(
      previous?.context || "normal",
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const signature = JSON.stringify({
    values: values.map((v) => (v === undefined ? "unset" : v)),
    notes,
    context,
  });
  const [savedSignature, setSavedSignature] = useState(signature);
  const dirty = signature !== savedSignature;
  const ready = values.every((v) => v !== undefined),
    totals = scoreTotals(values.map((v) => v ?? null));
  const missing = () =>
    scoreDimensions.filter((_, index) => values[index] === undefined).map((d) => d.label);
  const save = async () => {
    if (!ready) {
      const names = missing();
      setError(
        names.length
          ? `还没选：${names.join("、")}。请补全或选不适用。`
          : "请逐项评分或选择不适用",
      );
      return false;
    }
    setBusy(true);
    setError("");
    try {
      const input: ScoreInput = {
        studentId,
        date,
        homeworkScore: values[0]!,
        focusScore: values[1]!,
        reviewScore: values[2]!,
        notes,
        evaluatorId: session?.id || previous?.evaluatorId || "local-unassigned",
        context,
      };
      assertScore(input);
      if (await saveDaily(input)) {
        setSavedSignature(signature);
        return true;
      }
      setError("积分未保存，请检查提示并重试；当前选择仍保留。");
      return false;
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const sessionApi = useRef({ dirty: false, save, missing });
  sessionApi.current.dirty = dirty;
  sessionApi.current.save = save;
  sessionApi.current.missing = missing;
  useEffect(() => registerScoreSession(sessionApi.current), []);
  useLeaveGuard(
    dirty || busy,
    "内部积分尚未保存。留在当前页面可继续编辑；确认离开将放弃未保存的选择。",
  );
  return (
    <details className="score-module surface" open={expanded || undefined}>
      <summary>
        <span>
          <LockKeyhole size={15} />
          内部积分
          {dirty && <small className="unsaved-label">编辑未保存</small>}
        </span>
        <span>
          {previous
            ? previous.effectiveMax
              ? `${previous.actualScore}/${previous.effectiveMax}`
              : "暂无有效评分"
            : "未评分"}
          <ChevronDown size={16} />
        </span>
      </summary>
      <div className="score-body">
        <p className="private-note">
          仅供老师内部使用，不会写入家长反馈。
          {session
            ? "认证后端保存"
            : "仅本机保存；共享浏览器中的人可查看本机数据。"}
        </p>
        <fieldset disabled={busy || readOnly}>
          <label className="value-row">
            <span>当天情况</span>
            <select
              aria-label="评分当天情况"
              value={context}
              onChange={(e) => {
                const c = e.target.value as ScoreInput["context"];
                setContext(c);
                if (c === "absent") setValues([null, null, null]);
                else if (c === "no-homework")
                  setValues([null, undefined, undefined]);
                else setValues([undefined, undefined, undefined]);
              }}
            >
              <option value="normal">正常观察</option>
              <option value="absent">学生缺勤</option>
              <option value="no-homework">当天没有作业</option>
            </select>
          </label>
          {scoreDimensions.map((d, i) => (
            <div className="score-dimension" key={d.key}>
              <div className="score-title">
                <b>{d.label}</b>
                <span>满分 {d.max}</span>
              </div>
              <div className="score-buttons">
                {Array.from({ length: d.max + 1 }, (_, n) => d.max - n).map(
                  (v) => (
                    <button
                      type="button"
                      key={v}
                      disabled={
                        context === "absent" ||
                        (context === "no-homework" && i === 0)
                      }
                      aria-label={`${d.label}${v}分`}
                      aria-pressed={values[i] === v}
                      className={values[i] === v ? "selected" : ""}
                      onClick={() =>
                        setValues((old) =>
                          old.map((n, index) => (index === i ? v : n)),
                        )
                      }
                    >
                      {v}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  className={values[i] === null ? "selected" : ""}
                  aria-label={`${d.label}不适用`}
                  aria-pressed={values[i] === null}
                  onClick={() =>
                    setValues((old) =>
                      old.map((v, index) => (index === i ? null : v)),
                    )
                  }
                >
                  不适用
                </button>
              </div>
              <p className="score-description">
                {values[i] === undefined
                  ? "尚未评分，不会按0分处理"
                  : values[i] === null
                    ? "缺乏评估条件或实际观察，本维度不计入满分"
                    : d.descriptions[values[i] as number]}
              </p>
              <label className="score-note">
                <span>
                  评分说明
                  {values[i] != null && values[i]! <= 1
                    ? "（低分需具体事实）"
                    : "（选填）"}
                </span>
                <input
                  aria-label={`${d.label}评分说明`}
                  placeholder="只写观察事实，不按速度或性格判断"
                  maxLength={500}
                  value={notes[d.key]}
                  onChange={(e) =>
                    setNotes({ ...notes, [d.key]: e.target.value })
                  }
                />
              </label>
            </div>
          ))}
          <div className="score-total">
            {!ready
              ? "请完成三个维度或标记不适用"
              : totals.effectiveMax
                ? `当日积分 ${totals.actualScore}/${totals.effectiveMax} · 得分率 ${totals.rate}%`
                : "暂无有效评分，不计算百分比"}
          </div>
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className="primary wide"
            disabled={!ready || busy}
            onClick={save}
          >
            {busy ? "保存中…" : previous ? "更新内部积分" : "保存内部积分"}
          </button>
        </fieldset>
        {previous && (
          <p className="muted">
            最近修改 {new Date(previous.updatedAt).toLocaleString("zh-CN")} ·{" "}
            {previous.audit.length} 次修改记录
          </p>
        )}
      </div>
    </details>
  );
}
