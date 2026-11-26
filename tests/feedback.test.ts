import { describe, it, expect } from "vitest";
import { blank, initial, key, template, validData } from "../src/domain";
it("发送对象是家长，每个已记录科目独立成行且不重复科目名称", () => {
  const f = blank("a", "2026-11-04");
  Object.assign(f.record, {
    subjectChecks: { chinese: { inspection: "全部正确" }, math: { inspection: "少量错题", correction: "已订正" }, english: { inspection: "尚未检查" } },
    details: { chinese: ["朗读较流利"], math: ["计算较准确"], english: ["单词认读较熟练"] },
  });
  for (const style of ["自然亲切", "简洁专业", "温和鼓励"] as const) for (const length of ["简短", "详细"] as const) {
    const text = template("虚拟同学", f, style, false, 0, length);
    expect(text).not.toMatch(/今天你|你完成|同学你好/);
    const lines = text.split("\n");
    expect(lines.filter((line) => line.startsWith("语文"))).toHaveLength(1);
    expect(lines.filter((line) => line.startsWith("数学"))).toHaveLength(1);
    expect(lines.filter((line) => line.startsWith("英语"))).toHaveLength(1);
    expect(lines.find((line) => line.startsWith("语文"))).toContain("朗读");
    expect(lines.find((line) => line.startsWith("数学"))).toContain("完成订正");
    expect(text).not.toContain("今天你");
  }
});
it("未填写的科目不出现，单独的学科观察也有对应行", () => {
  const f = blank("a", "2026-11-04");
  f.record.details = { english: ["发音需要纠正"] };
  const text = template("虚拟同学", f, "自然亲切", false, 0, "简短");
  expect(text).toContain("英语");
  expect(text).not.toContain("语文");
  expect(text).not.toContain("数学");
});
describe("更自然且内容充分的反馈", () => {
  it("将快捷标签写成完整句子，不再堆砌评价标签", () => {
    const f = blank("a", "2026-11-04");
    f.record.homework = "全部完成";
    f.record.focus = "偶尔分心";
    f.record.attitudes = ["愿意提问"];
    const text = template("虚拟同学", f, "自然亲切", false);
    expect(text).toContain("作业已经全部完成");
    expect(text).toContain("过程中偶尔会分心");
    expect(text).toContain("遇到不明白的地方");
    expect(text).not.toContain("学习表现：");
    expect(text).not.toContain("；");
    expect(text).not.toContain("提醒后");
  });
  it("具体事件单独成段，支持学科与生活记录和家校建议", () => {
    const f = blank("a", "2026-11-04");
    Object.assign(f.record, {
      homework: "全部完成",
      event: "数学第3题仍需订正",
      details: {
        chinese: ["朗读较流利"],
        math: ["应用题需要引导"],
        routine: ["主动整理书包"],
        family: ["检查作业是否带齐"],
      },
    });
    const text = template("虚拟同学", f, "自然亲切", false);
    expect(text).toContain("数学第3题仍需订正");
    expect(text).toContain("朗读");
    expect(text).toContain("应用题");
    expect(text).toContain("整理书包");
    expect(text).toContain("作业是否带齐");
    expect(text.indexOf("数学第3题仍需订正")).toBeLessThan(
      text.indexOf("作业已经"),
    );
    expect(text).not.toContain("英语");
  });
  it("三种风格改变正文，换个说法保留全部观察", () => {
    const f = blank("a", "2026-11-04");
    f.record.homework = "全部完成";
    f.record.focus = "专注";
    f.record.event = "口算第二页仍有两题需订正";
    const a = template("虚拟同学", f, "自然亲切", false, 0);
    const b = template("虚拟同学", f, "自然亲切", false, 1);
    const c = template("虚拟同学", f, "简洁专业", false);
    expect(a).not.toBe(b);
    expect(c).toContain("作业：全部完成");
    for (const text of [a, b, c, template("虚拟同学", f, "温和鼓励", false)]) {
      expect(text).toContain(f.record.event);
      expect(text).toContain("2026-11-04");
    }
  });
  it("自定义内容原样保留，不在没有正向观察时添加赞美", () => {
    const f = blank("a", "2026-11-04");
    f.record.attitudes = ["今天有主动借阅绘本"];
    f.record.improvements = ["握笔姿势"];
    const before = JSON.stringify(f.record);
    const text = template("虚拟同学", f, "温和鼓励", false);
    expect(text).toContain("今天有主动借阅绘本");
    expect(text).toContain("握笔姿势");
    expect(text).not.toContain("取得进步");
    expect(JSON.stringify(f.record)).toBe(before);
  });
  it("旧数据和新增记录均可读取，损坏新增字段会被拒绝", () => {
    const d = initial();
    const f = blank(d.students[0].id, "2026-11-04");
    delete (f.record as any).details;
    d.feedbacks[key(f.studentId, f.date)] = f;
    expect(validData(d)).toBe(true);
    (f.record as any).details = { math: ["应用题需要引导"] };
    expect(validData(d)).toBe(true);
    (f.record as any).details = { math: "不应是字符串" };
    expect(validData(d)).toBe(false);
  });
  it("一份空记录不会出现未选学科、生活习惯或表现进步", () => {
    const f = blank("a", "2026-11-04");
    for (const style of ["自然亲切", "简洁专业", "温和鼓励"] as const) {
      const text = template("虚拟同学", f, style, false);
      expect(text).not.toContain("尚未核实");
      for (const fact of [
        "数学",
        "语文",
        "英语",
        "书包",
        "积极主动",
        "取得进步",
        "值得肯定",
      ])
        expect(text).not.toContain(fact);
    }
  });
});

it("分别表达书写、纪律及各科正确率，0% 也要保留", () => {
  const f = blank("a", "2026-11-04");
  Object.assign(f.record, {
    handwriting: "基本工整",
    discipline: "偶尔交谈",
    accuracy: { chinese: 90, math: 100, english: 0 },
  });
  const text = template("虚拟同学", f, "自然亲切", false);
  expect(text).toContain("书写基本工整");
  expect(text).toContain("偶尔会与同伴交谈");
  expect(text).toContain("语文作业正确率为90%");
  expect(text).toContain("数学作业正确率为100%");
  expect(text).toContain("英语作业正确率为0%");
  expect(text).not.toContain("全部掌握");
});
it("拒绝超出范围或损坏的正确率，接受未填的科目", () => {
  const d = initial();
  const f = blank(d.students[0].id, "2026-11-04");
  d.feedbacks[key(f.studentId, f.date)] = f;
  Object.assign(f.record, { accuracy: { chinese: 90, math: null } });
  expect(validData(d)).toBe(true);
  Object.assign(f.record, { accuracy: { chinese: 101 } });
  expect(validData(d)).toBe(false);
  Object.assign(f.record, { accuracy: { english: -1 } });
  expect(validData(d)).toBe(false);
});

import { callName, compactFeedback, parentNote } from "../src/feedback";
it("精简文案不能删除与问候写在同一行的事实", () => {
  expect(
    compactFeedback(
      "虚拟同学家长您好，数学第3题仍需订正。\n\n反馈日期：2026-11-04",
    ),
  ).toContain("数学第3题仍需订正");
  expect(compactFeedback("虚拟同学家长您好！\n\n数学第3题仍需订正。")).toBe(
    "数学第3题仍需订正。",
  );
});
it("情绪词删掉后不留下半句，有事实的提醒仍然保留", () => {
  expect(parentNote("作业写得很磨蹭")).toBe("");
  expect(parentNote("懒得写")).toBe("");
  expect(parentNote("作业写得很磨蹭")).not.toContain("写得很");
  expect(parentNote("懒得写")).not.toContain("得写");
  expect(parentNote("气死我了，磨蹭了一个小时数学一个字没写，懒死了")).toBe(
    "数学还没有开始写",
  );
  expect(parentNote("今天很懒散")).toBe("");
  expect(parentNote("今天很懒散")).not.toContain("散");
  expect(parentNote("气死了，没带书")).toBe("没带书");
  const f = blank("a", "2026-11-16");
  f.record.homework = "部分未完成";
  f.record.event = "气死我了，磨蹭了一个小时数学一个字没写，懒死了";
  const text = template("孙六一", f, "自然亲切", false);
  expect(text).toContain("数学还没有开始写");
  expect(text).not.toMatch(/写得很。|得写/);
});
it("温和鼓励在正文表达不同，不只是改问候", () => {
  const f = blank("a", "2026-11-04");
  f.record.homework = "全部完成";
  const warm = template("虚拟同学", f, "温和鼓励", false),
    natural = template("虚拟同学", f, "自然亲切", false);
  expect(warm).toContain("作业已经全部完成，这一点值得肯定");
  expect(natural).not.toContain("这一点值得肯定");
});
it("日常微信模板三字名去姓称呼、分科独立成行、三种语气有差异且严格管理表情", () => {
  expect(callName("林小满")).toBe("小满");
  expect(callName("小禾")).toBe("小禾");
  expect(callName("虚拟同学")).toBe("虚拟同学");
  const f = blank("demo-0", "2026-11-24");
  f.record.event = "今天主动把同桌掉的铅笔捡起来还给他。";
  f.record.handwriting = "基本工整";
  f.record.subjectChecks = {
    chinese: { homeworkStatus: "已完成" },
    math: { homeworkStatus: "已完成", learningNote: "第3题漏看条件，提醒后重新读题并订正。" },
  };
  f.record.details = { chinese: ["朗读较流利"] };
  const natural = template("林小满", f, "自然亲切", false, 0, "简短", true);
  const warm = template("林小满", f, "温和鼓励", false, 0, "简短", true);
  const pro = template("林小满", f, "简洁专业", false, 0, "简短", true);
  expect(natural).toMatch(/^小满家长您好，小满今天主动把同桌掉的铅笔捡起来还给他，写字也基本工整。/);
  expect(natural).not.toContain("林小满家长您好");
  expect(natural).not.toContain("方面，");
  expect(natural).toContain("语文：作业已完成，朗读比较流利。\n数学：作业已完成，第3题漏看条件，提醒后重新读题并订正。");
  expect(natural).toContain("下次动笔前，可以把题目要求读完整。");
  expect(natural.split("\n\n")).toHaveLength(3);
  expect(warm).toContain("语文：作业顺利完成，朗读比较流利。");
  expect(warm).toContain("下次动笔前，不妨先把题目要求读完整。");
  expect(pro).toContain("建议：动笔前把题目要求读完整。");
  // 无待办且开启表情时文末最多 1 个中性表情
  const smooth = blank("demo-0", "2026-11-24");
  smooth.record.subjectChecks = { chinese: { homeworkStatus: "已完成" } };
  const withEmoji = template("林小满", smooth, "自然亲切", true, 0, "简短", true);
  expect(withEmoji.endsWith("📝")).toBe(true);
  expect([...withEmoji.matchAll(/\p{Extended_Pictographic}/gu)]).toHaveLength(1);
});
