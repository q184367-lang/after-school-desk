export type ScoreValue = number | null;
export const scoreDimensions = [
  {
    key: "homework",
    field: "homeworkScore",
    label: "作业完成",
    max: 4,
    descriptions: [
      "有正常完成机会，但未完成任何任务",
      "仅完成少量任务",
      "完成部分任务，仍有较多未完成",
      "大部分完成，少量未完成",
      "当天要求完成的作业全部完成",
    ],
  },
  {
    key: "focus",
    field: "focusScore",
    label: "专注与自律",
    max: 3,
    descriptions: [
      "反复提醒仍未能正常参与任务",
      "多次提醒，专注状态不稳定",
      "偶尔提醒后能继续任务",
      "基本独立专注，无需明显提醒",
    ],
  },
  {
    key: "review",
    field: "reviewScore",
    label: "自查与订正",
    max: 3,
    descriptions: [
      "有明确检查机会和要求，但未执行",
      "检查或订正不完整",
      "提醒后完成检查及必要订正",
      "主动检查并完成必要订正",
    ],
  },
] as const;
export interface ScoreInput {
  studentId: string;
  date: string;
  homeworkScore: ScoreValue;
  focusScore: ScoreValue;
  reviewScore: ScoreValue;
  notes: { homework: string; focus: string; review: string };
  evaluatorId: string;
  context: "normal" | "absent" | "no-homework";
}
export interface DailyScore extends ScoreInput {
  id: string;
  actualScore: number;
  effectiveMax: number;
  createdAt: string;
  updatedAt: string;
  audit: Array<{ at: string; by: string; previous: Omit<DailyScore, "audit"> }>;
}
export const scoreKey = (studentId: string, date: string) =>
  `${studentId}:${date}`;
export function scoreTotals(values: ScoreValue[]) {
  let actualScore = 0,
    effectiveMax = 0;
  values.forEach((value, index) => {
    if (value !== null && value !== undefined) {
      actualScore += value;
      effectiveMax += [4, 3, 3][index];
    }
  });
  return {
    actualScore,
    effectiveMax,
    rate: effectiveMax
      ? Math.round((actualScore / effectiveMax) * 1000) / 10
      : null,
  };
}
export function assertScore(input: ScoreInput) {
  if (
    !input ||
    typeof input.studentId !== "string" ||
    !input.studentId ||
    input.studentId.length > 100 ||
    typeof input.evaluatorId !== "string" ||
    !input.evaluatorId ||
    input.evaluatorId.length > 120 ||
    !validDate(input.date) ||
    !["normal", "absent", "no-homework"].includes(input.context)
  )
    throw Error("评分资料格式不正确");
  for (const d of scoreDimensions) {
    const value = input[d.field];
    if (
      value !== null &&
      (!Number.isInteger(value) || value < 0 || value > d.max)
    )
      throw Error("评分超出范围");
    if (
      typeof input.notes?.[d.key] !== "string" ||
      input.notes[d.key].length > 500
    )
      throw Error("评分说明格式不正确");
    if (value !== null && value <= 1 && !input.notes[d.key].trim())
      throw Error(`${d.label}低分请填写具体事实依据`);
  }
  if (
    input.context === "absent" &&
    [input.homeworkScore, input.focusScore, input.reviewScore].some(
      (v) => v !== null,
    )
  )
    throw Error("缺勤日不应评分");
  if (input.context === "no-homework" && input.homeworkScore !== null)
    throw Error("无作业日请将作业完成标为不适用");
}
export function validDate(date: string) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    return false;
  const d = new Date(date + "T12:00:00Z");
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}
export function saveScore(
  previous: DailyScore | undefined,
  input: ScoreInput,
): DailyScore {
  assertScore(input);
  if (
    previous &&
    (previous.studentId !== input.studentId ||
      previous.date !== input.date ||
      previous.evaluatorId !== input.evaluatorId)
  )
    throw Error("不可覆盖其他学生、日期或教师的评分");
  const now = new Date().toISOString(),
    totals = scoreTotals([
      input.homeworkScore,
      input.focusScore,
      input.reviewScore,
    ]);
  const { audit, ...prior } = previous || {};
  return {
    ...input,
    id: previous?.id || scoreKey(input.studentId, input.date),
    actualScore: totals.actualScore,
    effectiveMax: totals.effectiveMax,
    createdAt: previous?.createdAt || now,
    updatedAt: now,
    audit: previous
      ? [
          ...previous.audit,
          {
            at: now,
            by: input.evaluatorId,
            previous: prior as Omit<DailyScore, "audit">,
          },
        ]
      : [],
  };
}
export function scoreStats(scores: DailyScore[]) {
  const actualScore = scores.reduce((a, s) => a + s.actualScore, 0),
    effectiveMax = scores.reduce((a, s) => a + s.effectiveMax, 0);
  return {
    days: scores.filter((s) => s.effectiveMax > 0).length,
    actualScore,
    effectiveMax,
    rate: effectiveMax
      ? Math.round((actualScore / effectiveMax) * 1000) / 10
      : null,
  };
}
export function validScore(value: unknown): value is DailyScore {
  try {
    const s = value as DailyScore;
    assertScore(s);
    const totals = scoreTotals([s.homeworkScore, s.focusScore, s.reviewScore]);
    return (
      s.id === scoreKey(s.studentId, s.date) &&
      s.actualScore === totals.actualScore &&
      s.effectiveMax === totals.effectiveMax &&
      Number.isFinite(Date.parse(s.createdAt)) &&
      Number.isFinite(Date.parse(s.updatedAt)) &&
      Array.isArray(s.audit) &&
      s.audit.every((a) => {
        if (!a || a.by !== s.evaluatorId || !Number.isFinite(Date.parse(a.at)))
          return false;
        const p = a.previous;
        assertScore(p);
        const t = scoreTotals([p.homeworkScore, p.focusScore, p.reviewScore]);
        return (
          p.id === s.id &&
          p.studentId === s.studentId &&
          p.date === s.date &&
          p.evaluatorId === s.evaluatorId &&
          p.actualScore === t.actualScore &&
          p.effectiveMax === t.effectiveMax &&
          Number.isFinite(Date.parse(p.createdAt)) &&
          Number.isFinite(Date.parse(p.updatedAt))
        );
      })
    );
  } catch {
    return false;
  }
}
