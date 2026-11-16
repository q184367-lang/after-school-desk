import { it, expect } from "vitest";
import { blank, transition, initial, key, validData } from "../src/domain";
import {
  changeRecord,
  makeDraft,
  restoreDraft,
  draftIsStale,
} from "../src/workflow";
it("生成草稿后修改记录必须重新审核，旧文案保留", () => {
  let f = makeDraft(blank("a", "2026-11-06"), "真实草稿");
  expect(draftIsStale(f)).toBe(false);
  f = transition(f, "review");
  f = changeRecord(f, { ...f.record, event: "新增实际事件" });
  expect(f.status).toBe("待审核");
  expect(f.text).toBe("真实草稿");
  expect(draftIsStale(f)).toBe(true);
  expect(() => transition(f, "review")).toThrow("记录已更新");
});
it("重新生成可恢复上一版，不改变原始记录", () => {
  let f = blank("a", "2026-11-06");
  f.record.event = "真实观察";
  f = makeDraft(f, "草稿一");
  f = makeDraft(f, "草稿二");
  const restored = restoreDraft(f);
  expect(restored.text).toBe("草稿一");
  expect(restored.record.event).toBe("真实观察");
  expect(restored.status).toBe("待审核");
  expect(restored.sentAt).toBeNull();
});
it("复制元数据不会触发发送状态，只有确认才写发送时间", () => {
  let f = transition(makeDraft(blank("a", "2026-11-06"), "审核文案"), "review");
  f = { ...f, copiedAt: new Date().toISOString() };
  expect(f.status).toBe("待发送");
  expect(f.sentAt).toBeNull();
  f = transition(f, "send");
  expect(f.sentAt).toBeTruthy();
  expect(f.date).toBe("2026-11-06");
});
it("旧数据保持可读，扩展元数据保存后可读，损坏类型拒绝", () => {
  const d = initial();
  let f = blank(d.students[0].id, "2026-11-06");
  d.feedbacks[key(f.studentId, f.date)] = f;
  expect(validData(d)).toBe(true);
  f = makeDraft(f, "第一版");
  f = makeDraft(f, "第二版");
  d.feedbacks[key(f.studentId, f.date)] = f;
  expect(validData(d)).toBe(true);
  Object.assign(f, { generatedFrom: 77 });
  expect(validData(d)).toBe(false);
});

import { readyDraft, confirmFeedbackSent, restoreTeacherDraft } from "../src/workflow";
it("简化流程生成即待发送，确认发送时无单独审核前置", () => {
  const f = readyDraft(blank("a", "2026-11-06"), "老师可核对和编辑的文案");
  expect(f.status).toBe("待发送");
  expect(f.sentAt).toBeNull();
  const sent = confirmFeedbackSent(f);
  expect(sent.status).toBe("已发送");
  expect(sent.sentAt).toBeTruthy();
  expect(sent.date).toBe("2026-11-06");
});
it("手改稿独立保存，连续换说法后仍能恢复，旧记录没有该字段也能读取", () => {
  const d = initial();
  let f = readyDraft(blank(d.students[0].id, "2026-11-16"), "机器草稿");
  d.feedbacks[key(f.studentId, f.date)] = f;
  expect(validData(d)).toBe(true);
  f = {
    ...f,
    text: "机器草稿改",
    teacherDraft: { text: "机器草稿改" },
    generatedFrom: JSON.stringify(f.record),
  };
  f = readyDraft(f, "说法一");
  f = readyDraft(f, "说法二");
  expect(f.text).toBe("说法二");
  expect(f.previousDraft?.text).toBe("说法一");
  expect(f.teacherDraft?.text).toBe("机器草稿改");
  expect(restoreTeacherDraft(f).text).toBe("机器草稿改");
  d.feedbacks[key(f.studentId, f.date)] = f;
  expect(validData(d)).toBe(true);
  f.teacherDraft = { text: 3 } as never;
  expect(validData(d)).toBe(false);
});
it("旧待审核文案可直接确认发送，但空文案和过期草稿仍不能发送", () => {
  const old = makeDraft(blank("a", "2026-11-06"), "旧文案");
  expect(confirmFeedbackSent(old).status).toBe("已发送");
  expect(() => confirmFeedbackSent(blank("a", "2026-11-06"))).toThrow();
  const f = changeRecord(readyDraft(blank("a", "2026-11-06"), "旧草稿"), {
    ...old.record,
    event: "后来记录",
  });
  expect(() => confirmFeedbackSent(f)).toThrow("记录已更新");
});
