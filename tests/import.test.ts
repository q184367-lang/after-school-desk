import { expect, it } from "vitest";
import { initial, blank, key, validData } from "../src/domain";
import { parseImport, mergeImport } from "../src/import-data";
const backup = () => ({
  format: "xiaofu-ai-backup",
  version: 1,
  students: [{ id: "p1", name: "虚拟学生", grade: "三年级" }],
  records: [
    {
      id: "r1",
      name: "虚拟学生",
      grade: "三年级",
      generatedAt: "2026-11-09T17:00:00Z",
      finalText: "老师保留的反馈",
      source: "ai",
      details: {
        homework: { 数学: "已完成", 语文: "", 英语: "" },
        notes: "数学订正完成",
        mainProblem: "",
        errorCount: 0,
        performance: "良好",
      },
    },
  ],
});
it("空工作台恢复备份时保留本机教师身份，已有教师身份不被覆盖", () => {
  const old = { ...initial(), localTeacherId: "teacher-old" };
  const bundle = parseImport(old);
  const choices = Object.fromEntries(bundle.students.map(s => [s.id, "new"]));
  const empty = { ...initial(), students: [], feedbacks: {} };
  expect(mergeImport(empty, bundle, choices).data.localTeacherId).toBe("teacher-old");
  expect(mergeImport({ ...empty, localTeacherId: "teacher-current" }, bundle, choices).data.localTeacherId).toBe("teacher-current");
});
it("小辅按北京时间归档，保留文案，不凭生成记录推断已发送", () => {
  const current = { ...initial(), students: [], feedbacks: {} };
  const bundle = parseImport(backup());
  const mapping = { [bundle.students[0].id]: "new" };
  const result = mergeImport(current, bundle, mapping);
  expect(validData(result.data)).toBe(true);
  const f = Object.values(result.data.feedbacks)[0];
  expect(f.date).toBe("2026-11-10");
  expect(f.text).toBe("老师保留的反馈");
  expect(f.status).toBe("待发送");
  expect(f.sentAt).toBeNull();
  expect(f.record.event).toContain("数学订正完成");
  expect(f.record.homework).toBe("未核实");
});
it("同名匹配须明确选择，既有同日记录不被覆盖，重复导入不新增", () => {
  const current = initial();
  const bundle = parseImport(backup());
  expect(() => mergeImport(current, bundle, {})).toThrow("选择");
  const target = current.students[0].id;
  const k = key(target, "2026-11-10");
  current.feedbacks[k] = {
    ...blank(target, "2026-11-10"),
    text: "已有手改文案",
    updatedAt: "2026-11-10T00:00:00Z",
  };
  const result = mergeImport(current, bundle, {
    [bundle.students[0].id]: target,
  });
  expect(result.data.feedbacks[k].text).toBe("已有手改文案");
  expect(result.skipped).toBe(1);
  const first = mergeImport(
    { ...initial(), students: [], feedbacks: {} },
    bundle,
    { [bundle.students[0].id]: "new" },
  );
  const again = mergeImport(first.data, bundle, {
    [bundle.students[0].id]: "new",
  });
  expect(again.data.students).toHaveLength(1);
  expect(Object.values(again.data.feedbacks)).toHaveLength(1);
});
it("工作台备份保留已发送时间，非法文件整体拒绝", () => {
  const old = initial(),
    id = old.students[0].id;
  old.feedbacks[key(id, "2026-11-09")] = {
    ...blank(id, "2026-11-09"),
    text: "已发文案",
    status: "已发送",
    sentAt: "2026-11-10T00:00:00Z",
    updatedAt: "2026-11-10T00:00:00Z",
  };
  const bundle = parseImport(old);
  const result = mergeImport(
    { ...initial(), students: [], feedbacks: {} },
    bundle,
    Object.fromEntries(bundle.students.map((s) => [s.id, "new"])),
  );
  expect(validData(result.data)).toBe(true);
  expect(Object.values(result.data.feedbacks)[0].sentAt).toBe(
    "2026-11-10T00:00:00Z",
  );
  expect(() =>
    parseImport({ ...backup(), records: [{ name: "x" }] }),
  ).toThrow();
});
