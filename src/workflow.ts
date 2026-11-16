import { transition, type Feedback, type Observation } from "./domain";
export const draftIsStale = (f: Feedback) =>
  !!f.text &&
  f.generatedFrom !== undefined &&
  f.generatedFrom !== JSON.stringify(f.record);
export function changeRecord(f: Feedback, record: Observation): Feedback {
  if (f.status === "已发送") throw Error("请先撤销发送确认");
  return {
    ...f,
    record,
    generatedFrom:
      f.generatedFrom ?? (f.text ? JSON.stringify(f.record) : undefined),
    status: "待审核",
    copiedAt: null,
    sentAt: null,
    updatedAt: new Date().toISOString(),
  };
}
export function makeDraft(f: Feedback, text: string): Feedback {
  if (f.status === "已发送") throw Error("请先撤销发送确认");
  return {
    ...f,
    text,
    previousDraft:
      f.text && f.text !== text
        ? { text: f.text, source: f.generatedFrom ?? JSON.stringify(f.record) }
        : f.previousDraft,
    generatedFrom: JSON.stringify(f.record),
    status: "待审核",
    copiedAt: null,
    sentAt: null,
    updatedAt: new Date().toISOString(),
  };
}
export const isHandEdited = (f: Feedback) =>
  !!f.teacherDraft && f.teacherDraft.text === f.text;

export function restoreTeacherDraft(f: Feedback): Feedback {
  if (f.status === "已发送" || !f.teacherDraft?.text)
    throw Error("没有可恢复的改稿");
  const next = { ...f, text: f.teacherDraft.text };
  return {
    ...next,
    previousDraft:
      f.text !== f.teacherDraft.text
        ? {
            text: f.text,
            source: f.generatedFrom ?? JSON.stringify(f.record),
          }
        : f.previousDraft,
    status: draftIsStale(next) ? "待审核" : "待发送",
    copiedAt: null,
    sentAt: null,
    updatedAt: new Date().toISOString(),
  };
}

export function restoreDraft(f: Feedback): Feedback {
  if (f.status === "已发送" || !f.previousDraft)
    throw Error("没有可恢复的草稿");
  return {
    ...f,
    text: f.previousDraft.text,
    generatedFrom: f.previousDraft.source,
    previousDraft: {
      text: f.text,
      source: f.generatedFrom ?? JSON.stringify(f.record),
    },
    status: "待审核",
    copiedAt: null,
    sentAt: null,
    updatedAt: new Date().toISOString(),
  };
}

export function readyDraft(f: Feedback, text: string): Feedback {
  return { ...makeDraft(f, text), status: "待发送" };
}
export function confirmFeedbackSent(f: Feedback): Feedback {
  if (!f.text.trim()) throw Error("请先生成或填写文案");
  if (draftIsStale(f)) throw Error("记录已更新，请更新文案后再发送");
  const ready = f.status === "待审核" ? transition(f, "review") : f;
  return transition(ready, "send");
}
