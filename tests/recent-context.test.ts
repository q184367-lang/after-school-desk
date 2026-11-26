import { it, expect, vi, afterEach } from "vitest";
import { blank, initial, key } from "../src/domain";
import { recentFeedbackSources } from "../src/recent-context";
// @ts-expect-error service module
import { generateDaily } from "../server/ai.mjs";
const env = {
  AI_API_KEY: "virtual",
  AI_BASE_URL: "https://example.invalid/v1",
  AI_MODEL: "qwen-flash",
};
afterEach(() => vi.unstubAllGlobals());
it("近期只取同一学生30天内最近7个有记录教学日，排除当天家教和过期文案", () => {
  const d = initial();
  for (let n = 1; n <= 10; n++) {
    const f = blank("s", `2026-11-${String(n).padStart(2, "0")}`);
    f.record.event = `观察${n}`;
    f.text = `建议${n}`;
    d.feedbacks[key("s", f.date)] = f;
  }
  for (const [studentId, date, mode] of [
    ["other", "2026-11-16", "after-school"],
    ["s", "2026-11-17", "after-school"],
    ["s", "2026-10-01", "after-school"],
    ["s", "2026-11-15", "tutoring"],
  ]) {
    const f = blank(studentId, date);
    f.mode = mode;
    f.text = "不得引用";
    d.feedbacks[key(studentId, date)] = f;
  }
  const stale = blank("s", "2026-11-14");
  stale.text = "过期的旧建议";
  stale.generatedFrom = "old";
  stale.record.event = "新的真实观察";
  d.feedbacks[key("s", stale.date)] = stale;
  const rows = recentFeedbackSources(d, "s", "2026-11-17");
  expect(rows).toHaveLength(7);
  expect(rows[0].date).toBe("2026-11-14");
  expect(rows[0].content).not.toContain("过期");
  expect(rows.every((r) => r.studentId === "s" && r.date < "2026-11-17")).toBe(
    true,
  );
});
it("服务端接收新学科事实，近期上下文隔离且不传积分", async () => {
  let request: any;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, init) => {
      request = JSON.parse(init.body);
      return Response.json({
        choices: [{ message: { content: JSON.stringify({lines:[{id:"r0",choice:0}],action:null}) } }],
      });
    }),
  );
  const input = {
    name: "虚拟学生",
    feedback: {
      studentId: "s",
      date: "2026-11-17",
      record: {
        subjectChecks: {
          math: { homeworkStatus: "作业留在学校", learningNote: "" },
        },
        score: 99,
      },
    },
    recentFeedbacks: [
      {
        id: "r",
        studentId: "s",
        date: "2026-11-16",
        content: "建议先核对题目要求",
        record: { score: 99 },
      },
    ],
    operation: "generate",
    style: "自然亲切",
    emoji: false,
  };
  const result = await generateDaily(input, env);
  expect(result.body.source).toBe("ai");
  const context = JSON.parse(request.messages[1].content);
  expect(context.facts[0].options[0]).toBe("虚拟学生家长您好，数学：作业留在学校。");
  expect(JSON.stringify(context)).not.toContain("核对题目");
  expect(JSON.stringify(context)).not.toContain("score");
});
it("服务端拒绝跨学生、未来、超30天或超过7条的近期来源", async () => {
  const base = {
    name: "虚拟学生",
    feedback: { studentId: "s", date: "2026-11-17", record: {} },
    operation: "generate",
    style: "自然亲切",
    emoji: false,
  };
  for (const rows of [
    [{ id: "1", studentId: "other", date: "2026-11-16", content: "x" }],
    [{ id: "1", studentId: "s", date: "2026-11-17", content: "x" }],
    [{ id: "1", studentId: "s", date: "2026-10-01", content: "x" }],
    Array.from({ length: 8 }, (_, i) => ({
      id: String(i),
      studentId: "s",
      date: "2026-11-16",
      content: "x",
    })),
  ])
    expect(
      (await generateDaily({ ...base, recentFeedbacks: rows }, env)).status,
    ).toBe(400);
});
it("近期长记录有界且客户端不带内部字段", () => {
  const d = initial();
  for (let i = 1; i <= 7; i++) {
    const f = blank("s", `2026-11-${String(i).padStart(2, "0")}`);
    f.text = "旧建议".repeat(1000);
    f.record.event = "具体记录".repeat(400);
    f.record.subjectChecks = {
      chinese: { learningNote: "语文观察".repeat(250) },
      math: { learningNote: "数学观察".repeat(250) },
      english: { learningNote: "英语观察".repeat(250) },
    };
    (f.record as any).score = 99;
    d.feedbacks[key("s", f.date)] = f;
  }
  const sources = recentFeedbackSources(d, "s", "2026-11-17");
  expect(new TextEncoder().encode(JSON.stringify(sources)).length).toBeLessThan(
    24000,
  );
  expect(JSON.stringify(sources)).not.toContain("score");
});

const input = {name:"虚拟学生",feedback:{studentId:"v",date:"2026-11-17",record:{subjectChecks:{math:{homeworkStatus:"已完成",learningNote:"最后一问漏写单位。"}}}},style:"自然亲切"};
it("同一科的事实只出现一次，最多一个有具体依据的动作", async()=>{
 vi.stubGlobal("fetch",vi.fn(async()=>Response.json({choices:[{message:{content:JSON.stringify({lines:[{id:"r0",choice:0}],action:0})}}]})));
 const r=await generateDaily(input,env);
 expect(r.body.source).toBe("ai");
 expect(r.body.text.match(/最后一问漏写单位/g)).toHaveLength(1);
 expect(r.body.text).toContain("核对一遍单位");
 expect(r.body.text).not.toContain("。。");
});
it("模型遗漏或错用证据时重试一次，拒绝未经核实的自由文本",async()=>{
 const fetcher=vi.fn(async()=>Response.json({choices:[{message:{content:JSON.stringify({lines:[{id:"other",choice:0}],action:null,text:"计算很准确"})}}]}));
 vi.stubGlobal("fetch",fetcher);
 const r=await generateDaily(input,env);
 expect(fetcher).toHaveBeenCalledTimes(2);
 expect(r.body.source).toBe("template");expect(r.body.text).not.toContain("计算很准确");expect(r.body.text).toContain("最后一问漏写单位");
});
it("一次失败的建议不会带入重试结果",async()=>{
 let n=0;
 vi.stubGlobal("fetch",vi.fn(async()=>Response.json({choices:[{message:{content:++n===1?"下次先看题目。":JSON.stringify({lines:[{id:"r0",choice:0}],action:null})}}]})));
 const r=await generateDaily(input,env);
 expect(r.body.source).toBe("ai");expect(r.body.text).not.toContain("下次");
});
