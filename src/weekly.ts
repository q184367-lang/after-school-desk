import { effectiveObservation, homeworkStatuses, subjectStatusText } from "./subject-record.ts";
import type { Data, Feedback, Observation, Style } from "./domain.ts";
import { validDate } from "./growth.ts";
export interface WeeklySource {
  id: string;
  studentId: string;
  date: string;
  content: string;
  record: Partial<Observation>;
  updatedAt: string;
}
export interface WeeklyFeedback {
  id: string;
  studentId: string;
  weekStart: string;
  weekEnd: string;
  sourceDailyFeedbackIds: string[];
  sourceFingerprint: string;
  generatedText: string;
  finalEditedText: string;
  status: "draft" | "reviewed";
  method: "ai" | "rules";
  remark: string;
  style: Style;
  emoji: boolean;
  createdAt: string;
  updatedAt: string;
}
export const shanghaiDate = (now = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
export function addDays(date: string, days: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function weekRange(date = shanghaiDate()) {
  if (!validDate(date)) throw Error("周次日期不正确");
  const day = new Date(date + "T12:00:00Z").getUTCDay(),
    start = addDays(date, -((day + 6) % 7));
  return { start, end: addDays(start, 6) };
}
export const isAfterSchool = (f: { mode?: string }) =>
  !f.mode || ["afterSchool", "after-school", "晚托"].includes(f.mode);
const sensitive =
  /(?:积分|得分率|满分|排名|排行榜|评分|分数|\d+(?:\.\d+)?\s*分(?:[，。；\s/]|$)|多动症|自闭症|抑郁症|人格障碍|明显进步|提升很大|一直表现优秀|诊断为|心理障碍|性格内向|性格外向|天生懒惰)/;
export function parentText(text: unknown) {
  return typeof text === "string"
    ? text
        .split(/[\n。；]/)
        .filter((line) => !sensitive.test(line))
        .join("。")
        .trim()
    : "";
}
const scalar = (value: unknown, options: string[]) =>
  typeof value === "string" && options.includes(value) ? value : undefined;
export function cleanRecord(
  r: Partial<Observation> | undefined,
): Partial<Observation> {
  if (!r) return {};
  r = effectiveObservation(r);
  return {
    homework: scalar(r.homework, [
      "全部完成",
      "基本完成",
      "部分未完成",
      "未核实",
    ]),
    quality: scalar(r.quality, ["较好", "一般", "需订正", "未记录"]),
    focus: scalar(r.focus, ["专注", "偶尔分心", "多次提醒", "未记录"]),
    handwriting: scalar(r.handwriting, [
      "工整清晰",
      "基本工整",
      "字迹潦草",
      "卷面需整理",
      "未记录",
    ]),
    discipline: scalar(r.discipline, [
      "遵守纪律",
      "偶尔交谈",
      "多次提醒",
      "影响同伴",
      "未记录",
    ]),
    event: parentText(r.event),
    attitudes: Array.isArray(r.attitudes)
      ? r.attitudes.map(parentText).filter(Boolean)
      : [],
    improvements: Array.isArray(r.improvements)
      ? r.improvements.map(parentText).filter(Boolean)
      : [],
    subjectChecks: r.subjectChecks
      ? Object.fromEntries(
          ["chinese", "math", "english"]
            .filter((k) => r.subjectChecks?.[k as "chinese"])
            .map((k) => {
              const c = r.subjectChecks![k as "chinese"]!;
              return [
                k,
                {
                  homeworkStatus: homeworkStatuses.includes(c.homeworkStatus!) ? c.homeworkStatus : undefined,
                  learningNote: typeof c.learningNote === "string" ? parentText(c.learningNote).slice(0,1000) : undefined,
                  inspection: [
                    "全部正确",
                    "少量错题",
                    "错题较多",
                    "尚未检查",
                  ].includes(c.inspection || "")
                    ? c.inspection
                    : undefined,
                  correction: [
                    "无需订正",
                    "已订正",
                    "部分待订正",
                    "未核实",
                  ].includes(c.correction || "")
                    ? c.correction
                    : undefined,
                },
              ];
            }),
        )
      : undefined,
    details: r.details
      ? Object.fromEntries(
          Object.entries(r.details)
            .filter(([k]) =>
              [
                "chinese",
                "math",
                "english",
                "habits",
                "routine",
                "social",
                "family",
              ].includes(k),
            )
            .map(([k, v]) => [
              k,
              Array.isArray(v) ? v.map(parentText).filter(Boolean) : [],
            ]),
        )
      : undefined,
  };
}
export function hasWeeklyFacts(text: string, record?: Partial<Observation>) {
  if (parentText(text).trim()) return true;
  const r = cleanRecord(record);
  return !!(
    r.event ||
    [r.homework, r.focus, r.quality, r.handwriting, r.discipline].some(
      (v) => v && !["未核实", "未记录"].includes(v),
    ) ||
    r.attitudes?.length ||
    r.improvements?.length ||
    Object.values(r.details || {}).some((v) => v.length) ||
    Object.values(r.subjectChecks || {}).some(
      (v) =>
        v.homeworkStatus || v.learningNote ||
        (v.inspection && v.inspection !== "尚未检查") ||
        (v.correction && v.correction !== "未核实"),
    )
  );
}
const usableDailyText = (f: Feedback) =>
  f.generatedFrom !== undefined && f.generatedFrom !== JSON.stringify(f.record)
    ? ""
    : parentText(f.text);
export function weeklySources(
  data: Pick<Data, "feedbacks">,
  studentId: string,
  start: string,
): WeeklySource[] {
  const { end } = weekRange(start);
  return Object.entries(data.feedbacks)
    .filter(
      ([, f]) =>
        f.studentId === studentId &&
        isAfterSchool(f) &&
        f.date >= start &&
        f.date <= end &&
        hasWeeklyFacts(usableDailyText(f), f.record),
    )
    .map(([id, f]) => ({
      id,
      studentId: f.studentId,
      date: f.date,
      content: usableDailyText(f),
      record: cleanRecord(f.record),
      updatedAt: f.updatedAt,
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
export function weeklyContext(
  name: string,
  sources: WeeklySource[],
  remark: string,
  style: Style,
  emoji: boolean,
) {
  return {
    name,
    days: sources.map((s) => ({
      id: s.id,
      date: s.date,
      content: parentText(s.content),
      record: cleanRecord(s.record),
    })),
    remark: parentText(remark),
    style,
    emoji,
  };
}
export const sourceFingerprint = (sources: WeeklySource[]) =>
  JSON.stringify(sources.map(({ updatedAt, ...facts }) => facts));
export const weeklyKey = (id: string, start: string) => `${id}:${start}`;
export function parentSafe(text: string) {
  return (
    !sensitive.test(text) &&
    !/(?:明显进步|提升很大|一直表现优秀|诊断为|心理障碍)/.test(text)
  );
}
export function ruleWeekly(
  name: string,
  sources: WeeklySource[],
  remark: string,
  style: Style,
  emoji: boolean,
  variant = 0,
) {
  if (!sources.length) throw Error("暂无足够记录");
  const days = new Set(sources.map((s) => s.date)).size;
  const opening =
    style === "简洁专业"
      ? `${name}家长您好，本周学习记录如下。`
      : style === "温和鼓励"
        ? `${name}家长您好，想和您一起看看这周实际记录的学习情况。`
        : variant % 2
          ? `${name}家长您好，整理了这周实际记录到的晚托情况。`
          : `${name}家长您好，和您分享这周记录到的学习情况。`;
  const complete = sources.filter(
      (s) => s.record.homework === "全部完成",
    ).length,
    partial = sources.filter((s) =>
      ["部分未完成", "基本完成"].includes(s.record.homework || ""),
    ).length;
  const homework = complete
    ? `有${complete}次记录了当天要求的作业全部完成${partial ? `，另有${partial}次记录仍有作业未完成` : ""}。`
    : partial
      ? `有${partial}次记录提到作业仍有未完成部分。`
      : "作业完成情况以各日记录为准，未核实部分不作判断。";
  const event = sources
    .map(
      (s) =>
        [s.record.event, ...Object.entries(s.record.subjectChecks||{}).map(([id,c])=>[subjectStatusText(({chinese:"语文",math:"数学",english:"英语"} as Record<string,string>)[id],c.homeworkStatus),c.learningNote].filter(Boolean).join("，"))].filter(Boolean).map(value=>`${s.date.slice(5)}：${parentText(value)}`).join("；"),
    )
    .filter(Boolean)
    .slice(-2)
    .join("；");
  const focus = sources
    .filter((s) => s.record.focus && s.record.focus !== "未记录")
    .map((s) => s.record.focus);
  const recordedText = sources
    .filter((s) => s.content)
    .slice(-2)
    .map((s) => `${s.date.slice(5)}：${parentText(s.content).slice(0, 180)}`)
    .join("；");
  const observations = sources
    .flatMap((s) => [
      s.record.handwriting,
      s.record.discipline,
      ...(s.record.attitudes || []),
      ...Object.values(s.record.details || {}).flat(),
    ])
    .filter((v): v is string => !!v && v !== "未记录")
    .slice(0, 3);
  const behaviour = event
    ? `具体观察中，${event}。`
    : focus.length
      ? `课堂专注情况记录为：${[...new Set(focus)].join("、")}。`
      : recordedText
        ? `每日反馈曾记录：${recordedText}。`
        : observations.length
          ? `实际记录中提到${[...new Set(observations)].join("、")}。`
          : "课堂表现的具体记录较少，本周不作概括性评价。";
  const issues = [
    ...new Set(
      sources
        .flatMap((s) => s.record.improvements || [])
        .map(parentText)
        .filter(Boolean),
    ),
  ].slice(0, 2);
  const corrections = sources.some((s) =>
    Object.values(s.record.subjectChecks || {}).some(
      (v) => v.correction === "部分待订正",
    ),
  );
  const improve = issues.length
    ? `接下来需要关注${issues.join("和")}。`
    : corrections
      ? "已有记录中还有部分内容待订正，需要继续跟进。"
      : "尚无足够记录确定需要反复强调的问题，后续继续观察。";
  const advice = issues.includes("书写规范")
    ? "下周可以选一小段作业，完成后专门检查字的大小和排列。"
    : issues.includes("时间安排")
      ? "下周可以把一次任务分成两小段，每段结束时核对完成情况。"
      : corrections
        ? "下周可以在离开前留几分钟，对照当天错题检查是否完成订正。"
        : "下周可以在完成任务后留两分钟，自己核对是否有遗漏。";
  const note = parentText(remark);
  return (
    [
      opening,
      days === 1
        ? "本周仅有1天有效记录，以下只总结当日事实，不能据此判断一周变化。"
        : `本周共有${days}天有效记录；缺少记录的日期不作推测。`,
      homework,
      behaviour,
      improve,
      style === "温和鼓励"
        ? advice
            .replace("下周可以", "下周不妨先试试")
            .replace("自己核对是否有遗漏", "给自己一点检查时间，看看有没有遗漏")
        : advice,
      note ? `老师补充：${note}` : "",
    ]
      .filter(Boolean)
      .join("\n\n") + (emoji ? " 🌱" : "")
  );
}
export function validWeekly(value: unknown): value is WeeklyFeedback {
  const w = value as WeeklyFeedback;
  return (
    !!w &&
    typeof w.studentId === "string" &&
    validDate(w.weekStart) &&
    weekRange(w.weekStart).start === w.weekStart &&
    w.weekEnd === weekRange(w.weekStart).end &&
    w.id === weeklyKey(w.studentId, w.weekStart) &&
    Array.isArray(w.sourceDailyFeedbackIds) &&
    w.sourceDailyFeedbackIds.every((x) => typeof x === "string") &&
    typeof w.sourceFingerprint === "string" &&
    typeof w.generatedText === "string" &&
    typeof w.finalEditedText === "string" &&
    parentSafe(w.finalEditedText) &&
    ["draft", "reviewed"].includes(w.status) &&
    ["ai", "rules"].includes(w.method) &&
    typeof w.remark === "string" &&
    ["自然亲切", "简洁专业", "温和鼓励"].includes(w.style) &&
    typeof w.emoji === "boolean" &&
    Number.isFinite(Date.parse(w.createdAt)) &&
    Number.isFinite(Date.parse(w.updatedAt))
  );
}
