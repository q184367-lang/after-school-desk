import { it, expect } from "vitest";
import { blank, initial, key, template, validData } from "../src/domain";
import { weeklySources, sourceFingerprint } from "../src/weekly";
it("学科状态与具体文字持久化并校验，不破坏旧字段", () => {
  const d = initial(),
    f = blank(d.students[0].id, "2026-11-17");
  (f.record as any).subjectChecks = {
    chinese: {
      homeworkStatus: "没有布置该学科作业",
      learningNote: "阅读练习中能找到依据",
      inspection: "全部正确",
    },
  };
  d.feedbacks[key(f.studentId, f.date)] = f;
  expect(validData(JSON.parse(JSON.stringify(d)))).toBe(true);
  (f.record.subjectChecks!.chinese as any).learningNote = "a".repeat(1001);
  expect(validData(d)).toBe(false);
});
it("学校状态不推断完成或订正，旧总体与该科检查不混入新记录", () => {
  const f = blank("virtual", "2026-11-17");
  f.record.homework = "全部完成";
  (f.record as any).subjectChecks = {
    math: {
      homeworkStatus: "作业留在学校",
      learningNote: "",
      inspection: "全部正确",
      correction: "已订正",
    },
  };
  const text = template("虚拟学生", f, "自然亲切", false, 0, "简短");
  expect(text).toContain("数学");
  expect(text).toContain("作业留在学校");
  expect(text).not.toMatch(/全部完成|全部正确|已订正|完成订正/);
});
it("无作业仍保留该科学习观察并进入周反馈来源和指纹", () => {
  const d = initial(),
    f = blank(d.students[0].id, "2026-11-17");
  (f.record as any).subjectChecks = {
    english: {
      homeworkStatus: "没有布置该学科作业",
      learningNote: "阅读时第二句漏词",
    },
  };
  d.feedbacks[key(f.studentId, f.date)] = f;
  const text = template("虚拟学生", f, "自然亲切", false);
  expect(text).toContain("没有布置");
  expect(text).toContain("阅读时第二句漏词");
  const sources = weeklySources(d, f.studentId, "2026-11-16");
  expect(sources).toHaveLength(1);
  const fp = sourceFingerprint(sources);
  (f.record.subjectChecks!.english as any).learningNote = "阅读已核对";
  expect(
    sourceFingerprint(weeklySources(d, f.studentId, "2026-11-16")),
  ).not.toBe(fp);
});
it("基本完成不是全部完成，学校与无作业不能推断已完成", async () => {
  // @ts-expect-error service boundary
  const { acceptDailyFeedback } = await import("../server/fact-check.mjs");
  const base = {
    homework: "未核实",
    subjectChecks: { math: { homeworkStatus: "基本完成", learningNote: "" } },
  };
  expect(acceptDailyFeedback("数学作业基本完成。", "虚拟学生", base)).toBe(
    true,
  );
  expect(acceptDailyFeedback("数学作业全部完成。", "虚拟学生", base)).toBe(
    false,
  );
  for (const status of [
    "作业留在学校",
    "作业在学校已上交",
    "没有布置该学科作业",
  ])
    expect(
      acceptDailyFeedback("数学作业已完成。", "虚拟学生", {
        ...base,
        subjectChecks: { math: { homeworkStatus: status, learningNote: "" } },
      }),
    ).toBe(false);
});
it("主题字段兼容旧数据，拒绝损坏主题值", () => {
  const d = initial();
  expect(validData(d)).toBe(true);
  (d.settings as any).theme = "broken";
  expect(validData(d)).toBe(false);
});
it("周模板引用新学科具体记录，不把缺少总体状态写成作业完成", async () => {
  const { ruleWeekly } = await import("../src/weekly");
  const d = initial(),
    f = blank("v", "2026-11-17");
  f.record.subjectChecks = {
    english: {
      homeworkStatus: "没有布置该学科作业",
      learningNote: "阅读时第二句漏词",
    },
  };
  d.feedbacks[key("v", f.date)] = f;
  const text = ruleWeekly(
    "虚拟学生",
    weeklySources(d, "v", "2026-11-16"),
    "",
    "自然亲切",
    false,
  );
  expect(text).toContain("阅读时第二句漏词");
  expect(text).toContain("没有布置");
});
it("学校状态与笼统全部完成冲突时拒绝，不误伤另一科完成", async () => {
  // @ts-expect-error service boundary
  const { acceptDailyFeedback } = await import("../server/fact-check.mjs");
  const r = {
    subjectChecks: {
      math: { homeworkStatus: "作业留在学校", learningNote: "" },
      chinese: { homeworkStatus: "已完成", learningNote: "" },
    },
  };
  expect(
    acceptDailyFeedback(
      "今天所有作业都完成了。语文作业已完成，数学作业留在学校。",
      "虚拟学生",
      r,
    ),
  ).toBe(false);
  expect(
    acceptDailyFeedback("语文作业已完成。数学作业留在学校。", "虚拟学生", r),
  ).toBe(true);
});
it('只核实一科完成时不能把所有作业写成全部完成',async()=>{
 // @ts-expect-error service boundary
 const {acceptDailyFeedback}=await import('../server/fact-check.mjs');
 const r={subjectChecks:{chinese:{homeworkStatus:'已完成',learningNote:''}}};
 expect(acceptDailyFeedback('今天所有作业都完成了。语文作业已完成。','虚拟学生',r)).toBe(false);
 expect(acceptDailyFeedback('语文作业已完成。','虚拟学生',r)).toBe(true);
});
it('具体笔记的衔接容错不接受插入否定、数字或范围改变',async()=>{
 // @ts-expect-error service boundary
 const {coversCheckedOptions}=await import('../server/fact-check.mjs');
 const record={subjectChecks:{math:{learningNote:'应用题第3问已经完成'}}};
 expect(coversCheckedOptions('应用题时，第3问已经完成。',record)).toBe(true);
 for(const text of ['应用题第30问已经完成。','应用题第3问已经未完成。','应用题第3问已经基本完成。','应用题第3问已经严重完成。'])expect(coversCheckedOptions(text,record),text).toBe(false);
});
