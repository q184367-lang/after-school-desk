import { it, expect } from "vitest";
import { blank, initial, key, validData, hydrateData } from "../src/domain";
import { scoreTotals, saveScore, scoreStats, validScore } from "../src/growth";
import {
  shanghaiDate,
  weekRange,
  weeklySources,
  weeklyContext,
  ruleWeekly,
  sourceFingerprint,
} from "../src/weekly";
it("积分8/10、NA变分母、0有效、全NA无得分率", () => {
  expect(scoreTotals([4, 2, 2])).toEqual({
    actualScore: 8,
    effectiveMax: 10,
    rate: 80,
  });
  expect(scoreTotals([null, 2, 2])).toEqual({
    actualScore: 4,
    effectiveMax: 6,
    rate: 66.7,
  });
  expect(scoreTotals([0, null, null])).toEqual({
    actualScore: 0,
    effectiveMax: 4,
    rate: 0,
  });
  expect(scoreTotals([null, null, null])).toEqual({
    actualScore: 0,
    effectiveMax: 0,
    rate: null,
  });
});
it("重复评分更新同条并保留审计、低分须事实依据", () => {
  const input = {
    studentId: "s",
    date: "2026-11-06",
    homeworkScore: 4,
    focusScore: 2,
    reviewScore: 2,
    notes: { homework: "", focus: "", review: "" },
    evaluatorId: "local-teacher",
    context: "normal" as const,
  };
  const one = saveScore(undefined, input),
    two = saveScore(one, { ...input, focusScore: 3 });
  expect(two.id).toBe(one.id);
  expect(two.audit).toHaveLength(1);
  expect(two.actualScore).toBe(9);
  expect(() => saveScore(one, { ...input, focusScore: 0 })).toThrow("依据");
  expect(scoreStats([one, two]).effectiveMax).toBe(20);
});
it("中国时间跨日及周一到周日准确", () => {
  expect(shanghaiDate(new Date("2026-11-08T17:00:00Z"))).toBe("2026-11-09");
  expect(weekRange("2026-11-08")).toEqual({
    start: "2026-11-02",
    end: "2026-11-08",
  });
  expect(weekRange("2026-11-09").start).toBe("2026-11-09");
});
it("周报来源仅当前学生本周晚托，排除家教和只有积分的数据", () => {
  const a = blank("a", "2026-11-04");
  a.text = "数学错题已订正";
  const tutor = { ...a, studentId: "a", date: "2026-11-05", mode: "tutoring" };
  const b = { ...a, studentId: "b" };
  const data = { ...initial(), feedbacks: { a, tutor, b } };
  const sources = weeklySources(data, "a", "2026-11-02");
  expect(sources).toHaveLength(1);
  const c = weeklyContext("虚拟学生", sources, "真实周备注", "自然亲切", false);
  expect(JSON.stringify(c)).not.toMatch(
    /actualScore|effectiveMax|evaluatorId|scores/,
  );
  expect(c.days[0].content).toContain("数学错题");
  expect(() => ruleWeekly("同学", [], "", "自然亲切", false)).toThrow(
    "暂无足够记录",
  );
});
it("单日规则模板不宣称周趋势，保留具体事件且无积分", () => {
  const f = blank("a", "2026-11-04");
  f.record.event = "第3题漏看条件，提醒后已订正";
  f.text = "老师实际记录";
  const s = weeklySources(
    { ...initial(), feedbacks: { [key("a", f.date)]: f } },
    "a",
    "2026-11-02",
  );
  const text = ruleWeekly("虚拟学生", s, "", "自然亲切", false);
  expect(text).toContain("仅有1天");
  expect(text).toContain("第3题漏看条件");
  expect(text).not.toMatch(/明显进步|一直表现|积分|排名/);
  const before = sourceFingerprint(s);
  f.record.event = "来源后来修改";
  expect(
    sourceFingerprint(
      weeklySources(
        { ...initial(), feedbacks: { [key("a", f.date)]: f } },
        "a",
        "2026-11-02",
      ),
    ),
  ).not.toBe(before);
});
it("旧反馈不自动补分，新字段损坏拒绝读取", () => {
  const d = initial();
  expect(validData(d)).toBe(true);
  expect(d.scores).toBeUndefined();
  Object.assign(d, {
    scores: { bad: { studentId: d.students[0].id, homeworkScore: 999 } },
  });
  expect(validData(d)).toBe(false);
});
it("旧版纯文本和书写纪律观察可用于真实周总结", () => {
  const legacy = blank("a", "2026-11-04");
  legacy.text = "英语朗读漏了两处，提醒后重新读了一遍";
  const observed = blank("a", "2026-11-05");
  observed.record.handwriting = "工整清晰";
  observed.record.discipline = "遵守纪律";
  const sources = weeklySources(
    { feedbacks: { legacy, observed } },
    "a",
    "2026-11-02",
  );
  expect(sources).toHaveLength(2);
  expect(ruleWeekly("虚拟学生", sources, "", "自然亲切", false)).toContain(
    "英语朗读漏了两处",
  );
});
it("AI上下文的标量字段也拒绝嵌入内部积分对象", () => {
  const source: any = {
    id: "s",
    date: "2026-11-04",
    studentId: "a",
    content: "",
    updatedAt: "",
    record: {
      homework: { actualScore: 8 },
      focus: { evaluatorId: "teacher" },
      handwriting: { scores: [8] },
    },
  };
  expect(
    JSON.stringify(weeklyContext("学生", [source], "", "自然亲切", false)),
  ).not.toMatch(/actualScore|evaluatorId|scores/);
});
it("缺勤不能记录数字分，无作业只排除作业维度", () => {
  const input = {
    studentId: "a",
    date: "2026-11-05",
    homeworkScore: null,
    focusScore: 2,
    reviewScore: 3,
    notes: { homework: "", focus: "", review: "" },
    evaluatorId: "local-t",
    context: "no-homework" as const,
  };
  expect(saveScore(undefined, input).effectiveMax).toBe(6);
  expect(() => saveScore(undefined, { ...input, context: "absent" })).toThrow(
    "缺勤",
  );
  expect(
    saveScore(undefined, {
      ...input,
      context: "absent",
      focusScore: null,
      reviewScore: null,
    }).effectiveMax,
  ).toBe(0);
});

it("审计快照损坏不能通过读取校验，复制发送时间变化不使周报过期", () => {
  const input = {
    studentId: "a",
    date: "2026-11-05",
    homeworkScore: 4,
    focusScore: 2,
    reviewScore: 3,
    notes: { homework: "", focus: "", review: "" },
    evaluatorId: "local-t",
    context: "normal" as const,
  };
  const a = saveScore(undefined, input),
    b = saveScore(a, input);
  const bad = structuredClone(b);
  (bad.audit[0].previous as any).notes = null;
  expect(validScore(bad)).toBe(false);
  const f = blank("a", input.date);
  f.text = "真实记录";
  const data = { feedbacks: { f } },
    before = sourceFingerprint(weeklySources(data, "a", "2026-11-02"));
  f.updatedAt = "2026-11-09T00:00:00Z";
  f.copiedAt = f.updatedAt;
  f.status = "已发送";
  expect(sourceFingerprint(weeklySources(data, "a", "2026-11-02"))).toBe(
    before,
  );
});
it("日文案过期时周报只使用当前观察，清空观察后旧文案不算来源，旧版文字仍保留", () => {
  const f = blank("a", "2026-11-04");
  f.record.homework = "全部完成";
  f.text = "今天要求的作业全部完成";
  f.generatedFrom = JSON.stringify(f.record);
  f.record = { ...f.record, homework: "部分未完成" };
  const sources = weeklySources({ feedbacks: { f } }, "a", "2026-11-02");
  expect(sources).toHaveLength(1);
  expect(sources[0].content).toBe("");
  expect(
    JSON.stringify(weeklyContext("学生", sources, "", "自然亲切", false)),
  ).not.toContain("全部完成");
  expect(ruleWeekly("学生", sources, "", "自然亲切", false)).not.toContain(
    "全部完成",
  );
  f.record = blank("a", f.date).record;
  expect(weeklySources({ feedbacks: { f } }, "a", "2026-11-02")).toHaveLength(
    0,
  );
  delete f.generatedFrom;
  expect(
    weeklySources({ feedbacks: { f } }, "a", "2026-11-02")[0].content,
  ).toContain("全部完成");
});

it("历史反馈结构化字段部分缺失时仅补未知默认值，原文与实际观察保留", () => {
  const d = initial(),
    f = blank(d.students[0].id, "2026-11-04");
  f.text = "原有人工文案";
  (f as any).record = { event: "旧观察", handwriting: "工整清晰" };
  f.generatedFrom = JSON.stringify(f.record);
  d.feedbacks[key(f.studentId, f.date)] = f;
  const migrated = hydrateData(d) as typeof d;
  expect(validData(migrated)).toBe(true);
  const record = migrated.feedbacks[key(f.studentId, f.date)];
  expect(record.text).toBe(f.text);
  expect(record.record.event).toBe("旧观察");
  expect(record.record.homework).toBe("未核实");
  expect(migrated.scores).toBeUndefined();
  expect(record.generatedFrom).toBe(JSON.stringify(record.record));
});
