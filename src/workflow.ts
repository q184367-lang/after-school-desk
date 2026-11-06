import type { Feedback, Observation } from "./domain";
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
