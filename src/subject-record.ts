import type { Observation, SubjectCheck } from "./domain";
export const homeworkStatuses = [
  "已完成",
  "基本完成",
  "未完成",
  "没有布置该学科作业",
  "作业留在学校",
  "作业在学校已上交",
  "未核实",
] as const;
export type HomeworkStatus = (typeof homeworkStatuses)[number];
export const isSubjectRecord = (check?: SubjectCheck) =>
  check?.homeworkStatus !== undefined || check?.learningNote !== undefined;
/** Parent-facing view only; never mutate the historical source record. */
export function effectiveObservation<T extends Partial<Observation>>(
  record: T,
): T {
  const checks = { ...record.subjectChecks },
    accuracy = { ...record.accuracy };
  let modern = false;
  for (const id of ["chinese", "math", "english"] as const) {
    const c = checks[id];
    if (!isSubjectRecord(c)) continue;
    modern = true;
    checks[id] = {
      homeworkStatus: c?.homeworkStatus,
      learningNote: c?.learningNote,
    };
    delete accuracy[id];
  }
  return {
    ...record,
    ...(modern ? { homework: "未核实" } : {}),
    subjectChecks: record.subjectChecks ? checks : undefined,
    accuracy: record.accuracy ? accuracy : undefined,
  };
}
export function subjectStatusText(subject: string, status?: HomeworkStatus) {
  if (!status) return "";
  if (status === "没有布置该学科作业") return `${subject}今天没有布置作业`;
  if (status === "未核实") return `${subject}作业完成情况尚未核实`;
  if (status === "作业留在学校" || status === "作业在学校已上交")
    return `${subject}${status}`;
  return `${subject}作业${status}`;
}

// With no observable homework, a standalone rating cannot identify the activity
// being rated. The teacher's concrete note remains the source of both facts.
export function independentActivity(status?: HomeworkStatus) {
  return status === "作业留在学校" || status === "作业在学校已上交" || status === "没有布置该学科作业";
}
export function parentReviewNotes(record: Partial<Observation>) {
  const names = { chinese: "语文", math: "数学", english: "英语" };
  return (Object.keys(names) as (keyof typeof names)[]).flatMap(id => {
    const check = record.subjectChecks?.[id];
    const tags = record.details?.[id];
    return independentActivity(check?.homeworkStatus) && tags?.length
      ? [`${names[id]}的「${tags.join("、")}」未单独写入反馈。如有另外观察到的练习和表现，请写入本科具体情况。`]
      : [];
  });
}
