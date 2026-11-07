import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useWorkbench } from "../store";
import {
  saveScore,
  validScore,
  type DailyScore,
  type ScoreInput,
} from "../growth";
interface Session {
  id: string;
  role: string;
  token: string;
}
interface GrowthState {
  session: Session | null;
  scores: DailyScore[];
  connect: (token: string) => Promise<void>;
  disconnect: () => void;
  saveDaily: (input: ScoreInput) => Promise<boolean>;
  remove: (score: DailyScore) => Promise<boolean>;
}
const Context = createContext<GrowthState | null>(null);
export function GrowthProvider({ children }: { children: ReactNode }) {
  const { data, save, notify, readOnly } = useWorkbench(),
    [session, setSession] = useState<Session | null>(null),
    [remote, setRemote] = useState<DailyScore[]>([]);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const scores = session
    ? remote
    : Object.values(data.scores || {}).filter(
        (s) => s.evaluatorId === data.localTeacherId,
      );
  const connect = async (token: string) => {
    const response = await fetch("/api/internal/session", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw Error("教师服务未配置、口令无效或网络不可用");
    const result = await response.json();
    if (
      typeof result.teacher?.id !== "string" ||
      !["teacher", "admin"].includes(result.teacher.role)
    )
      throw Error("教师身份响应无效");
    const records = await fetch("/api/internal/scores", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(12000),
    });
    if (!records.ok) throw Error("评分读取失败，未切换保存模式");
    const body = await records.json();
    if (
      !Array.isArray(body.scores) ||
      !body.scores.every(
        (s: DailyScore) => validScore(s) && s.evaluatorId === result.teacher.id,
      )
    )
      throw Error("评分响应无效");
    setRemote(body.scores);
    setSession({ ...result.teacher, token });
    notify("已连接认证教师服务；评分不写入本机缓存");
  };
  const saveDaily = async (input: ScoreInput) => {
    if (readOnly) return false;
    try {
      if (session) {
        const active = session;
        const response = await fetch("/api/internal/scores", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${active.token}`,
          },
          body: JSON.stringify({ ...input, evaluatorId: active.id }),
          signal: AbortSignal.timeout(12000),
        });
        const body = await response.json();
        if (!response.ok || !validScore(body.score))
          throw Error(body.error || "后端评分保存失败");
        if (sessionRef.current?.id !== active.id) return false;
        setRemote((old) => [
          ...old.filter((s) => s.id !== body.score.id),
          body.score,
        ]);
        notify("内部评分已保存至认证后端");
        return true;
      }
      const evaluatorId = data.localTeacherId || "local-" + crypto.randomUUID();
      const current =
        data.scores?.[evaluatorId + "|" + input.studentId + ":" + input.date];
      const score = saveScore(current, { ...input, evaluatorId });
      if (
        save({
          ...data,
          localTeacherId: evaluatorId,
          scores: { ...data.scores, [evaluatorId + "|" + score.id]: score },
        })
      ) {
        notify("内部评分已保存至本机，不会进入家长文案");
        return true;
      }
      return false;
    } catch (e) {
      notify(e instanceof Error ? e.message : "评分保存失败，请稍后重试");
      return false;
    }
  };
  const remove = async (score: DailyScore) => {
    try {
      if (session) {
        const active = session;
        const r = await fetch(
          `/api/internal/scores/${encodeURIComponent(score.studentId)}/${score.date}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${session.token}` },
            signal: AbortSignal.timeout(12000),
          },
        );
        if (!r.ok) throw Error("后端删除失败");
        if (sessionRef.current?.id === active.id)
          setRemote((old) => old.filter((s) => s.id !== score.id));
        return true;
      }
      const next = { ...data.scores };
      delete next[score.evaluatorId + "|" + score.id];
      return save({ ...data, scores: next });
    } catch (e) {
      notify(String(e));
      return false;
    }
  };
  return (
    <Context.Provider
      value={{
        session,
        scores,
        connect,
        disconnect: () => {
          setSession(null);
          setRemote([]);
        },
        saveDaily,
        remove,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useGrowth() {
  const value = useContext(Context);
  if (!value) throw Error("Growth unavailable");
  return value;
}
