import { expect, it } from "vitest";
import {
  advice,
  discipline,
  handwriting,
  sentences,
} from "../src/feedback";
import { noteGroups } from "../src/feedback-options";
// @ts-expect-error JavaScript service boundary
import { coversCheckedOptions, inventedFact, acceptDailyFeedback, stripDecorativeEmoji } from "../server/fact-check.mjs";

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
  expect(acceptDailyFeedback("小明家长您好！写作业很专注。", "小明", focused)).toBe(true);
  expect(acceptDailyFeedback("小明家长您好！偶尔走神。", "小明", focused)).toBe(false);
  expect(acceptDailyFeedback("小明家长您好！不够专注。", "小明", focused)).toBe(false);
  for (const phrase of ["不太专注", "不是很专注", "没那么专注", "不怎么专注", "比较专注，但注意力不集中"])
    expect(acceptDailyFeedback(`小明家长您好！${phrase}。`, "小明", focused), phrase).toBe(false);
  const finished = { ...empty, homework: "全部完成" };
  expect(acceptDailyFeedback("小明家长您好！今天作业全部完成。", "小明", finished)).toBe(true);
  expect(acceptDailyFeedback("小明家长您好！未能全部完成。", "小明", finished)).toBe(false);
  expect(acceptDailyFeedback("小明家长您好！未全部完成。", "小明", finished)).toBe(false);
  expect(acceptDailyFeedback("小明家长您好！不分心。", "小明", { ...empty, focus: "偶尔分心" })).toBe(false);
  expect(inventedFact("小明家长您好！建议数学计算时再核对一次。", {
    ...empty,
    homework: "全部完成",
    improvements: ["计算准确"],
  })).toBe("");
});

it("自然改写可覆盖作业和检查事实，否定、漏写及新增评价仍被拦住", () => {
  const record = {
    ...empty,
    homework: "全部完成",
    subjectChecks: { math: { inspection: "全部正确", correction: "无需订正" } },
  };
  const valid = "小明家长您好！今天的作业都做完了。\n🔢 数学：检查没有发现错题，不用订正。";
  expect(acceptDailyFeedback(valid, "小明", record)).toBe(true);
  for (const text of [
    valid.replace("作业都做完了", "作业基本都做完了"),
    valid.replace("作业都做完了", "作业还没做完"),
    valid.replace("检查没有发现错题", "检查发现了错题"),
    valid.replace("，不用订正", ""),
    valid + "孩子今天很积极。",
  ]) {
    expect(acceptDailyFeedback(text, "小明", record), text).toBe(false);
  }
  expect(acceptDailyFeedback(valid, "小明", { ...record, homework: "基本完成" })).toBe(false);
});

it("偶尔分心和偶尔交谈可以同时写到基准表现，模板句和未字选项不被否定词打断", () => {
  const distracted = { ...empty, focus: "偶尔分心" };
  expect(
    acceptDailyFeedback(
      "小明家长您好！大部分时间比较专注，偶尔会分心。",
      "小明",
      distracted,
    ),
  ).toBe(true);
  expect(coversCheckedOptions("偶尔会分心", distracted)).toBe(true);
  const chatting = { ...empty, discipline: "偶尔交谈" };
  expect(
    acceptDailyFeedback(
      "小明家长您好！基本遵守纪律，偶尔会与同伴交谈。",
      "小明",
      chatting,
    ),
  ).toBe(true);
  expect(coversCheckedOptions("偶尔会与同伴交谈", chatting)).toBe(true);
  expect(
    acceptDailyFeedback(
      "小明家长您好！学习过程中需要多次提醒保持专注。",
      "小明",
      { ...empty, focus: "多次提醒" },
    ),
  ).toBe(true);
  expect(
    acceptDailyFeedback("小明家长您好！还有部分作业没有完成。", "小明", {
      ...empty,
      homework: "部分未完成",
    }),
  ).toBe(true);
  expect(
    acceptDailyFeedback("小明家长您好！\n📖 语文：作业尚未检查。", "小明", {
      ...empty,
      subjectChecks: { chinese: { inspection: "尚未检查" } },
    }),
  ).toBe(true);
  expect(
    acceptDailyFeedback("小明家长您好！\n🔢 数学：订正情况尚未核实。", "小明", {
      ...empty,
      subjectChecks: { math: { correction: "未核实" } },
    }),
  ).toBe(true);
});

it("装饰表情会连同肤色和按键序列一起去掉", () => {
  const stripped = stripDecorativeEmoji("好👍\u{1F3FB} 1\uFE0F\u20E3 📖");
  expect(stripped).not.toContain("📖");
  expect(stripped).not.toMatch(/\p{Emoji_Modifier}/u);
  expect(stripped).not.toContain("\u20E3");
  expect(stripped).not.toMatch(/1/);
});

it('允许截图相关评价的自然同义表达，否定和遗漏仍拒绝',()=>{
 const r={...empty,attitudes:['主动开始作业'],details:{english:['英语背诵仍需练习','发音需要纠正']}};
 const text='今天能主动开始写作业。\n🔤 英语：背诵仍需练习，发音还需纠正。';
 expect(acceptDailyFeedback(text,'虚拟学生',r)).toBe(true);
 expect(acceptDailyFeedback(text.replace('主动开始写作业','没有主动开始写作业'),'虚拟学生',r)).toBe(false);
 expect(acceptDailyFeedback(text.replace('，发音还需纠正',''),'虚拟学生',r)).toBe(false);
});
