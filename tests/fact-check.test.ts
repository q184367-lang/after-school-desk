import { expect, it } from "vitest";
import {
  advice,
  discipline,
  handwriting,
  sentences,
} from "../src/feedback";
import { noteGroups } from "../src/feedback-options";
// @ts-expect-error JavaScript service boundary
import {
  coversCheckedOptions,
  inventedFact,
  acceptDailyFeedback,
} from "../server/fact-check.mjs";

const empty = {
  homework: "未核实",
  quality: "未记录",
  focus: "未记录",
  attitudes: [] as string[],
  improvements: [] as string[],
  event: "",
};

function withLabel(label: string) {
  return { ...empty, attitudes: [label], improvements: [] };
}

it("每个勾选项的模板句子都算覆盖，而不是只认选项原词", () => {
  const maps = [sentences, advice, handwriting, discipline];
  const seen = new Set<string>();
  for (const group of noteGroups) {
    for (const label of group.options) seen.add(label);
  }
  for (const label of [
    ...Object.keys(handwriting),
    ...Object.keys(discipline),
  ])
    seen.add(label);
  for (const label of seen) {
    const sentence =
      sentences[label] || advice[label] || handwriting[label] || discipline[label] || label;
    const record =
      advice[label] && !sentences[label]
        ? { ...empty, improvements: [label] }
        : handwriting[label]
          ? { ...empty, handwriting: label }
          : discipline[label]
            ? { ...empty, discipline: label }
            : withLabel(label);
    expect(coversCheckedOptions(sentence, record), label).toBe(true);
  }
  for (const [label, sentence] of maps.flatMap((map) => Object.entries(map))) {
    expect(coversCheckedOptions(sentence, withLabel(label)), label).toBe(true);
  }
});

it("否定词不能把反义句算成原选项，矛盾的专注表述会被拦住", () => {
  const focused = { ...empty, focus: "专注" };
  expect(acceptDailyFeedback("小明家长您好！写作业时比较专注。", "小明", focused)).toBe(true);
  expect(acceptDailyFeedback("小明家长您好！偶尔走神。", "小明", focused)).toBe(false);
  expect(acceptDailyFeedback("小明家长您好！不够专注。", "小明", focused)).toBe(false);
  expect(acceptDailyFeedback("小明家长您好！不分心。", "小明", { ...empty, focus: "偶尔分心" })).toBe(false);
  expect(inventedFact("小明家长您好！建议数学计算时再核对一次。", {
    ...empty,
    homework: "全部完成",
    improvements: ["计算准确"],
  })).toBe("");
});
