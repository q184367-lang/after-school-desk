import {
  blank,
  hydrateData,
  initial,
  key,
  validData,
  type Data,
  type Student,
} from "./domain";
import { shanghaiDate } from "./weekly";

export interface ImportBundle {
  format: "xiaofu" | "workbench";
  students: Student[];
  data: Data;
  notes: string[];
}
function string(value: unknown, max = 5000): string {
  if (typeof value !== "string" || value.length > max)
    throw Error("备份字段格式不正确");
  return value;
}
export function parseImport(value: unknown): ImportBundle {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("请选择有效的 JSON 备份文件");
  const v = value as Record<string, unknown>;
  if (v.format !== "xiaofu-ai-backup") {
    const data = hydrateData(value);
    if (!validData(data)) throw Error("工作台备份格式不正确，未修改任何数据");
    return {
      format: "workbench",
      students: data.students,
      data,
      notes: ["同一学生同一天已有记录时保留工作台原文，导入记录会跳过。"],
    };
  }
  if (
    v.version !== 1 ||
    !Array.isArray(v.records) ||
    !Array.isArray(v.students) ||
    v.records.length > 10000 ||
    v.students.length > 2000
  )
    throw Error("小辅备份版本或格式不正确");
  const data: Data = { ...initial(), students: [], feedbacks: {} };
  const register = (nameValue: unknown, gradeValue: unknown) => {
    const name = string(nameValue, 50).trim(),
      grade = string(gradeValue, 30).trim();
    if (!name || !grade) throw Error("备份缺少学生姓名或年级");
    const id = JSON.stringify([name, grade]);
    if (!data.students.some((s) => s.id === id))
      data.students.push({
        id,
        name,
        grade,
        active: true,
        createdAt: new Date().toISOString(),
      });
    return id;
  };
  for (const student of v.students) register(student?.name, student?.grade);
  for (const [index, record] of v.records.entries()) {
    if (!record || typeof record !== "object")
      throw Error("小辅记录格式不正确");
    const id = register(record.name, record.grade);
    const at = string(record.generatedAt, 100);
    if (!Number.isFinite(Date.parse(at))) throw Error("小辅记录日期不正确");
    const f = blank(id, shanghaiDate(new Date(at)));
    f.text = string(record.finalText);
    f.updatedAt = at;
    f.status = f.text.trim() ? "待发送" : "未记录";
    if (record.source === "ai") f.draftSource = "ai";
    if (record.source === "fallback") f.draftSource = "template";
    const details = record.details;
    if (details !== undefined) {
      if (!details || typeof details !== "object" || Array.isArray(details))
        throw Error("小辅原始记录格式不正确");
      const observations: string[] = [];
      for (const subject of ["语文", "数学", "英语"]) {
        const status = details.homework?.[subject];
        if (status) observations.push(`${subject}作业：${string(status, 50)}`);
      }
      for (const [field, label] of [
        ["notes", "观察"],
        ["mainProblem", "主要问题"],
        ["performance", "课堂记录"],
      ])
        if (details[field])
          observations.push(`${label}：${string(details[field], 2000)}`);
      if (details.errorCount !== "" && details.errorCount !== undefined) {
        if (
          typeof details.errorCount !== "number" ||
          !Number.isFinite(details.errorCount) ||
          details.errorCount < 0
        )
          throw Error("错题数量不正确");
        observations.push(`原记录错题数：${details.errorCount}`);
      }
      f.record.event = observations.join("；");
    }
    if (f.text.trim()) f.generatedFrom = JSON.stringify(f.record);
    // Preserve all source rows in the preview; merge handles same-day collisions explicitly.
    data.feedbacks[`source-${index}`] = f;
  }
  return {
    format: "xiaofu",
    students: data.students,
    data,
    notes: [
      "小辅记录按北京时间的生成日期归档；没有发送状态，导入后标为待发送。",
      "同名同年级记录在小辅中无法进一步区分，请核对后选择对应学生。",
      ...(v.draft
        ? [
            "备份包含未保存草稿，请先在小辅保存为记录后再导出；本次只导入已保存记录。",
          ]
        : []),
    ],
  };
}

export function mergeImport(
  current: Data,
  bundle: ImportBundle,
  choices: Record<string, string>,
) {
  const next = structuredClone(current);
  if (!next.localTeacherId && bundle.data.localTeacherId)
    next.localTeacherId = bundle.data.localTeacherId;
  let added = 0,
    skipped = 0;
  const conflicts: string[] = [];
  const mapping = new Map<string, string>();
  for (const source of bundle.students) {
    const selected = choices[source.id];
    if (!selected) throw Error(`请为 ${source.name} 选择对应学生或新建`);
    const importKey = `${bundle.format}:${source.id}`;
    let target =
      selected === "new"
        ? next.students.find((s) => s.importKeys?.includes(importKey))
        : next.students.find((s) => s.id === selected);
    if (selected !== "new" && !target)
      throw Error("对应学生已不存在，请重新选择");
    if (!target) {
      target = { ...source, id: crypto.randomUUID(), importKeys: [importKey] };
      next.students.push(target);
    } else
      target.importKeys = [
        ...new Set([...(target.importKeys || []), importKey]),
      ];
    mapping.set(source.id, target.id);
  }
  for (const f of Object.values(bundle.data.feedbacks)) {
    const id = mapping.get(f.studentId)!;
    const k = key(id, f.date);
    if (Object.hasOwn(next.feedbacks, k)) {
      skipped++;
      conflicts.push(
        `${next.students.find((s) => s.id === id)?.name} · ${f.date}`,
      );
      continue;
    }
    next.feedbacks[k] = { ...f, studentId: id };
    added++;
  }
  for (const score of Object.values(bundle.data.scores || {})) {
    const studentId = mapping.get(score.studentId)!;
    const id = key(studentId, score.date),
      k = `${score.evaluatorId}|${id}`;
    next.scores ??= {};
    if (Object.hasOwn(next.scores, k)) {
      skipped++;
      continue;
    }
    next.scores[k] = {
      ...score,
      id,
      studentId,
      audit: score.audit.map((a) => ({
        ...a,
        previous: { ...a.previous, id, studentId },
      })),
    };
    added++;
  }
  for (const weekly of Object.values(bundle.data.weeklyFeedbacks || {})) {
    const studentId = mapping.get(weekly.studentId)!,
      id = key(studentId, weekly.weekStart);
    next.weeklyFeedbacks ??= {};
    if (Object.hasOwn(next.weeklyFeedbacks, id)) {
      skipped++;
      continue;
    }
    next.weeklyFeedbacks[id] = {
      ...weekly,
      id,
      studentId,
      sourceDailyFeedbackIds: weekly.sourceDailyFeedbackIds.map((k) =>
        k.startsWith(weekly.studentId + ":")
          ? studentId + k.slice(weekly.studentId.length)
          : k,
      ),
    };
    added++;
  }
  if (!validData(next)) throw Error("合并后的数据未通过检查，未写入任何数据");
  return { data: next, added, skipped, conflicts };
}

export function downloadBackup(data: unknown, filename: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
