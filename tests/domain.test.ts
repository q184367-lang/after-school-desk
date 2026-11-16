import { describe, it, expect } from "vitest";
import { blank, key, template, transition } from "../src/domain";
describe("反馈业务规则", () => {
  it("学生及日期使用不同主键", () => {
    expect(
      new Set([
        key("a", "2026-11-04"),
        key("b", "2026-11-04"),
        key("a", "2026-11-05"),
      ]).size,
    ).toBe(3);
  });
  it("不能直接把未审核记录标记已发送", () =>
    expect(() => transition(blank("a", "2026-11-04"), "send")).toThrow());
  it("只有确认发送记录实际时间，撤销保留所属日期", () => {
    const f = {
      ...blank("a", "2026-11-04"),
      text: "真实记录",
      status: "待审核" as const,
    };
    const reviewed = transition(f, "review");
    expect(reviewed.sentAt).toBeNull();
    const sent = transition(reviewed, "send");
    expect(sent.sentAt).toBeTruthy();
    expect(sent.date).toBe("2026-11-04");
    expect(transition(sent, "undo").sentAt).toBeNull();
  });
  it("模板不推断未记录事实、不改动观察", () => {
    const f = blank("a", "2026-11-04");
    const before = JSON.stringify(f);
    const text = template("虚拟同学", f, "自然亲切", false);
    expect(text).not.toContain("尚未核实");
    expect(text).not.toContain("全部完成");
    expect(JSON.stringify(f)).toBe(before);
  });
  it("三种风格保留具体事件", () => {
    const f = blank("a", "2026-11-04");
    f.record.event = "数学第3题仍需订正";
    for (const s of ["自然亲切", "简洁专业", "温和鼓励"] as const)
      expect(template("虚拟同学", f, s, false)).toContain(f.record.event);
  });
});

import { validData, initial } from "../src/domain";
it("拒绝损坏记录，防止默认资料覆盖原数据", () => {
  const d = initial();
  expect(validData(d)).toBe(true);
  expect(validData({ ...d, students: [{ name: "损坏资料" }] })).toBe(false);
  d.feedbacks["wrong-key"] = blank(d.students[0].id, "2026-11-04");
  expect(validData(d)).toBe(false);
});
it("无法审核空白文案", () => {
  expect(() =>
    transition({ ...blank("a", "2026-11-04"), status: "待审核" }, "review"),
  ).toThrow();
});
