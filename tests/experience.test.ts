import { it, expect } from "vitest";
import { blank, template } from "../src/domain";
import { ruleWeekly } from "../src/weekly";
it("每日短版真实缩短且保留待完成事实和具体事件", () => {
  const f = blank("virtual", "2026-11-07");
  f.record.homework = "部分未完成";
  f.record.event = "数学第3题仍待订正";
  f.record.subjectChecks = { math: { correction: "部分待订正" } };
  f.record.improvements = ["检查习惯"];
  const detailed = template("虚拟学生", f, "自然亲切", false, 0, "详细");
  const short = template("虚拟学生", f, "自然亲切", false, 0, "简短");
  expect(short.length).toBeLessThan(detailed.length);
  expect(short).toContain("部分作业");
  expect(short).toContain("数学第3题仍待订正");
  expect(short).toContain("部分内容待订正");
});
it("周报三种语气不同，事实均保留且不虚构进步", () => {
  const sources = [
    {
      id: "v:2026-11-07",
      studentId: "v",
      date: "2026-11-07",
      content: "",
      record: { homework: "部分未完成", event: "数学第3题仍待订正" },
      updatedAt: "",
    },
  ];
  const texts = (["自然亲切", "温和鼓励", "简洁专业"] as const).map((s) =>
    ruleWeekly("虚拟学生", sources, "", s, false),
  );
  expect(new Set(texts).size).toBe(3);
  for (const t of texts) {
    expect(t).toContain("数学第3题仍待订正");
    expect(t).not.toMatch(/明显进步|积分|排名/);
  }
});
