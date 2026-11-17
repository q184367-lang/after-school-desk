// @ts-expect-error JavaScript service boundary
import { acceptDailyFeedback } from "../server/fact-check.mjs";
import { expect, it } from "vitest";
// @ts-expect-error JavaScript service boundary
import { validParentFeedback } from "../server/feedback-validation.mjs";

it("拒绝把反馈写给学生、编造未记录的表现或漏掉已记录科目的独立行", () => {
  const record = { homework: "全部完成", focus: "未记录", quality: "未记录", attitudes: [], improvements: [], event: "", subjectChecks: { chinese: { inspection: "全部正确" }, math: { inspection: "少量错题", correction: "已订正" } } };
  expect(validParentFeedback("小明，今天你完成了作业。", "小明", record)).toBe(false);
  expect(validParentFeedback("小明家长您好！\n\n📖 语文作业全部正确。\n🔢 数学作业有少量错题，已订正。\n\n孩子书写工整，课堂专注。", "小明", record)).toBe(false);
  expect(validParentFeedback("小明家长您好！\n\n📖 语文作业全部正确。\n🔢 数学作业有少量错题，已订正。\n\n孩子整体作业完成积极。", "小明", record)).toBe(false);
  expect(acceptDailyFeedback("小明家长您好！\n\n📖 语文和数学都做了。", "小明", record)).toBe(false);
  expect(validParentFeedback("小明家长您好！\n\n今天作业已全部完成。\n\n📖 语文作业全部正确。\n🔢 数学作业有少量错题，已订正。", "小明", record)).toBe(true);
});
it("允许实际记录的表现和无科目情况，不推断未记录科目", () => {
  const record = { homework: "未核实", handwriting: "工整清晰", focus: "专注", attitudes: [], improvements: [], event: "", details: {} };
  expect(validParentFeedback("小明家长您好！今天书写工整，学习时比较专注。", "小明", record)).toBe(true);
  expect(validParentFeedback("小明家长您好！\n📖 语文作业全部正确。", "小明", record)).toBe(false);
});
