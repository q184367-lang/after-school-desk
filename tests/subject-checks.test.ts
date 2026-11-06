import { describe, it, expect } from "vitest";
import { blank, initial, key, template, validData } from "../src/domain";
describe("分科检查与订正反馈", () => {
  it("分别组合检查与订正，未选科目不评价，也不编造百分比", () => {
    const f = blank("a", "2026-11-04");
    Object.assign(f.record, {
      subjectChecks: {
        math: { inspection: "少量错题", correction: "已订正" },
        chinese: { inspection: "全部正确" },
        english: { inspection: "尚未检查" },
      },
    });
    const text = template("虚拟同学", f, "自然亲切", false);
    expect(text).toContain("数学作业有少量错题，已经完成订正");
    expect(text).toContain("语文作业全部正确");
    expect(text).toContain("英语作业尚未检查");
    expect(text).not.toContain("%");
  });
  it("只选检查情况不能推断已订正，只选订正也不能推断正确情况", () => {
    const f = blank("a", "2026-11-04");
    Object.assign(f.record, {
      subjectChecks: {
        math: { inspection: "错题较多" },
        chinese: { correction: "部分待订正" },
      },
    });
    const text = template("虚拟同学", f, "自然亲切", false);
    expect(text).toContain("数学作业错题较多");
    expect(text).not.toContain("已经完成订正");
    expect(text).toContain("语文作业还有部分内容待订正");
    expect(text).not.toContain("英语作业");
    expect(text).not.toContain("语文作业全部正确");
  });
  it("文字检查优先于历史百分比，原始百分比及人工文案不改动", () => {
    const f = blank("a", "2026-11-04");
    f.text = "老师旧版手改文案";
    f.record.accuracy = { math: 90, chinese: 0 };
    Object.assign(f.record, {
      subjectChecks: { math: { inspection: "少量错题" } },
    });
    const before = JSON.stringify(f);
    const text = template("虚拟同学", f, "自然亲切", false);
    expect(text).toContain("数学作业有少量错题");
    expect(text).not.toContain("数学作业正确率为90%");
    expect(text).toContain("语文作业正确率为0%");
    expect(JSON.stringify(f)).toBe(before);
  });
  it("校验新增枚举，旧版只有百分比的数据继续有效", () => {
    const d = initial(),
      f = blank(d.students[0].id, "2026-11-04");
    f.record.accuracy = { math: 90 };
    d.feedbacks[key(f.studentId, f.date)] = f;
    expect(validData(d)).toBe(true);
    Object.assign(f.record, {
      subjectChecks: { math: { inspection: "少量错题", correction: "已订正" } },
    });
    expect(validData(d)).toBe(true);
    Object.assign(f.record, {
      subjectChecks: { math: { inspection: "随便填" } },
    });
    expect(validData(d)).toBe(false);
    Object.assign(f.record, {
      subjectChecks: { science: { inspection: "全部正确" } },
    });
    expect(validData(d)).toBe(false);
  });
});

import { selectSubjectCheck } from "../src/SubjectChecks";
it("选择可撤销，互斥项目不共存，历史百分比及其他科目保留", () => {
  const f = blank("a", "2026-11-04");
  f.record.accuracy = { math: 90 };
  let r = selectSubjectCheck(f.record, "math", "inspection", "少量错题");
  r = selectSubjectCheck(r, "math", "correction", "已订正");
  r = selectSubjectCheck(r, "chinese", "inspection", "全部正确");
  r = selectSubjectCheck(r, "math", "inspection", "全部正确");
  expect(r.subjectChecks?.math?.correction).toBeUndefined();
  expect(r.subjectChecks?.chinese?.inspection).toBe("全部正确");
  expect(r.accuracy?.math).toBe(90);
  r = selectSubjectCheck(r, "math", "inspection", "全部正确");
  expect(r.subjectChecks?.math?.inspection).toBeUndefined();
  expect(f.record.subjectChecks).toBeUndefined();
});
it("尚未检查不能同时声明无需订正，不自动推断为已检查", () => {
  let r = selectSubjectCheck(
    blank("a", "2026-11-04").record,
    "math",
    "inspection",
    "尚未检查",
  );
  r = selectSubjectCheck(r, "math", "correction", "无需订正");
  expect(r.subjectChecks?.math?.inspection).toBeUndefined();
  r = selectSubjectCheck(r, "math", "inspection", "尚未检查");
  expect(r.subjectChecks?.math?.correction).toBeUndefined();
  expect(r.accuracy).toBeUndefined();
});
