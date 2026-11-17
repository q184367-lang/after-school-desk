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
