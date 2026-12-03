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
import type {
  TutoringData,
  TutoringLesson,
  TutoringStudent,
} from "./tutoring/domain";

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
export function isTutoringBackup(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    Array.isArray(v.students) &&
    Array.isArray(v.lessons) &&
    !Object.hasOwn(v, "feedbacks") &&
    v.format !== "xiaofu-ai-backup"
  );
}

export function parseImport(value: unknown): ImportBundle {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("请选择有效的 JSON 备份文件");
  const v = value as Record<string, unknown>;
  if (isTutoringBackup(v)) {
    throw Error(
      "这是「家教工作台」的备份文件，请切换到「家教」首页点击「导入家教备份」恢复，未修改晚托数据。",
    );
  }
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

export interface TutoringImportPreview {
  data: TutoringData;
  studentsCount: number;
  lessonsCount: number;
  newStudents: number;
  matchedStudents: number;
  newLessons: number;
  skippedLessons: number;
  conflicts: string[];
}

export function parseTutoringImport(value: unknown): TutoringData {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw Error("请选择有效的家教 JSON 备份文件");
  }
  const v = value as Record<string, unknown>;
  if (v.format === "xiaofu-ai-backup" || Object.hasOwn(v, "feedbacks")) {
    throw Error("这是「晚托工作台」的备份文件，请在晚托「设置 → 导入数据」中恢复。");
  }
  if (!Array.isArray(v.students) || !Array.isArray(v.lessons)) {
    throw Error("家教备份格式不正确（缺少学员或课次列表），未修改现有数据");
  }
  if (v.students.length > 2000 || v.lessons.length > 10000) {
    throw Error("家教备份数据量超出上限");
  }
  const students: TutoringStudent[] = v.students.map((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw Error("家教备份包含损坏的学员记录，未修改任何数据");
    }
    const s = raw as Record<string, unknown>;
    const id = string(s.id, 120).trim();
    const name = string(s.name, 50).trim();
    const grade = string(s.grade, 40).trim();
    if (!id || !name) throw Error("家教备份缺少学员编号或姓名");
    const totalLessons =
      typeof s.totalLessons === "number" && Number.isFinite(s.totalLessons) && s.totalLessons >= 0
        ? Math.floor(s.totalLessons)
        : 20;
    const completedLessons =
      typeof s.completedLessons === "number" &&
      Number.isFinite(s.completedLessons) &&
      s.completedLessons >= 0
        ? Math.floor(s.completedLessons)
        : 0;
    const subjects = Array.isArray(s.subjects)
      ? s.subjects.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : ["数学"];
    return {
      id,
      name,
      grade: grade || "未填年级",
      subjects: subjects.length ? subjects : ["数学"],
      totalLessons,
      completedLessons,
      active: s.active !== false,
    };
  });

  const studentIds = new Set(students.map((s) => s.id));
  const lessons: TutoringLesson[] = v.lessons.map((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw Error("家教备份包含损坏的课次记录，未修改任何数据");
    }
    const l = raw as Record<string, unknown>;
    const id = string(l.id, 120).trim();
    const studentId = string(l.studentId, 120).trim();
    const date = string(l.date, 30).trim();
    if (!id || !studentId || !date || !studentIds.has(studentId)) {
      throw Error("家教备份包含无效课次或无法匹配学员的记录，未修改任何数据");
    }
    const sessionNumber =
      typeof l.sessionNumber === "number" && Number.isFinite(l.sessionNumber) && l.sessionNumber > 0
        ? Math.floor(l.sessionNumber)
        : 1;
    const entries = Array.isArray(l.subjectEntries) ? l.subjectEntries : [];
    const safeStatus = (val: unknown) =>
      val === "已发送" || val === "待发送" || val === "未记录" ? val : "未记录";
    return {
      id,
      mode: "tutoring",
      studentId,
      sessionNumber,
      date,
      duration: typeof l.duration === "string" ? l.duration : "2 小时",
      subjectEntries: entries.map((entryRaw) => {
        const e = (entryRaw && typeof entryRaw === "object" ? entryRaw : {}) as Record<string, unknown>;
        return {
          subject: typeof e.subject === "string" && e.subject.trim() ? e.subject.trim() : "数学",
          topic: typeof e.topic === "string" ? e.topic : "",
          mastery:
            e.mastery === "表现不错，已掌握" ||
            e.mastery === "基本掌握，需巩固" ||
            e.mastery === "仍需重点突破"
              ? e.mastery
              : "",
          highlights: Array.isArray(e.highlights)
            ? e.highlights.filter((x): x is string => typeof x === "string")
            : [],
          focusAreas: Array.isArray(e.focusAreas)
            ? e.focusAreas.filter((x): x is string => typeof x === "string")
            : [],
          detail: typeof e.detail === "string" ? e.detail : "",
          advice: typeof e.advice === "string" ? e.advice : "",
        };
      }),
      quickNote: typeof l.quickNote === "string" ? l.quickNote : "",
      careNote: typeof l.careNote === "string" ? l.careNote : "",
      teacherMemo: typeof l.teacherMemo === "string" ? l.teacherMemo : "",
      text: typeof l.text === "string" ? l.text : "",
      ...(typeof l.lastManualText === "string" ? { lastManualText: l.lastManualText } : {}),
      ...(typeof l.angleId === "string" ? { angleId: l.angleId } : {}),
      status: safeStatus(l.status),
      copiedAt: typeof l.copiedAt === "string" ? l.copiedAt : null,
      sentAt: typeof l.sentAt === "string" ? l.sentAt : null,
      preNoticeText: typeof l.preNoticeText === "string" ? l.preNoticeText : "",
      ...(typeof l.preNoticeLastManualText === "string"
        ? { preNoticeLastManualText: l.preNoticeLastManualText }
        : {}),
      preNoticeStatus: safeStatus(l.preNoticeStatus),
      preNoticeCopiedAt: typeof l.preNoticeCopiedAt === "string" ? l.preNoticeCopiedAt : null,
      preNoticeSentAt: typeof l.preNoticeSentAt === "string" ? l.preNoticeSentAt : null,
      lessonCounted: typeof l.lessonCounted === "boolean" ? l.lessonCounted : l.status === "已发送",
      updatedAt: typeof l.updatedAt === "string" ? l.updatedAt : new Date().toISOString(),
    };
  });

  const rawSettings = (v.settings && typeof v.settings === "object" ? v.settings : {}) as Record<
    string,
    unknown
  >;
  return {
    version: 2,
    students,
    lessons,
    settings: {
      style:
        rawSettings.style === "自然亲切" ||
        rawSettings.style === "简洁专业" ||
        rawSettings.style === "温和鼓励"
          ? rawSettings.style
          : "自然亲切",
      length: rawSettings.length === "简短" ? "简短" : "详细",
      emoji: !!rawSettings.emoji,
      sectionIcons: !!rawSettings.sectionIcons,
      recentAngles: Array.isArray(rawSettings.recentAngles)
        ? rawSettings.recentAngles.filter((x): x is string => typeof x === "string")
        : [],
    },
  };
}

export function previewTutoringImport(
  current: TutoringData,
  incoming: TutoringData,
): TutoringImportPreview {
  const { addedStudents, matchedStudents, addedLessons, skippedLessons, conflicts } =
    mergeTutoringImport(current, incoming);
  return {
    data: incoming,
    studentsCount: incoming.students.length,
    lessonsCount: incoming.lessons.length,
    newStudents: addedStudents,
    matchedStudents,
    newLessons: addedLessons,
    skippedLessons,
    conflicts,
  };
}

export function mergeTutoringImport(
  current: TutoringData,
  incoming: TutoringData,
): {
  data: TutoringData;
  addedStudents: number;
  matchedStudents: number;
  addedLessons: number;
  skippedLessons: number;
  conflicts: string[];
} {
  const next: TutoringData = structuredClone(current);
  const idMap = new Map<string, string>();
  let addedStudents = 0;
  let matchedStudents = 0;

  for (const s of incoming.students) {
    const existing =
      next.students.find((item) => item.id === s.id) ||
      next.students.find((item) => item.name === s.name && item.grade === s.grade);
    if (existing) {
      idMap.set(s.id, existing.id);
      matchedStudents += 1;
    } else {
      next.students.push(structuredClone(s));
      idMap.set(s.id, s.id);
      addedStudents += 1;
    }
  }

  let addedLessons = 0;
  let skippedLessons = 0;
  const conflicts: string[] = [];

  for (const lesson of incoming.lessons) {
    const targetStudentId = idMap.get(lesson.studentId) || lesson.studentId;
    const collision = next.lessons.find(
      (existing) =>
        existing.id === lesson.id ||
        (existing.studentId === targetStudentId &&
          existing.sessionNumber === lesson.sessionNumber &&
          existing.date === lesson.date),
    );
    if (collision) {
      skippedLessons += 1;
      const studentName =
        next.students.find((s) => s.id === targetStudentId)?.name || "未知学员";
      conflicts.push(`${studentName} · 第 ${lesson.sessionNumber} 次 (${lesson.date})`);
      continue;
    }
    next.lessons.push({
      ...structuredClone(lesson),
      studentId: targetStudentId,
    });
    addedLessons += 1;
  }

  return {
    data: next,
    addedStudents,
    matchedStudents,
    addedLessons,
    skippedLessons,
    conflicts,
  };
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
