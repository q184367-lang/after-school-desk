import { afterEach, expect, it, vi } from "vitest";
import { blank, template } from "../src/domain";
import { CLIENT_AI_TIMEOUT_MS, SERVER_AI_BUDGET_MS } from "../src/ai-budget";
// @ts-expect-error JavaScript service boundary
import { DAILY_PROMPT } from "../server/ai-prompt.mjs";
// @ts-expect-error JavaScript service boundary
import { stripDecorativeEmoji, dailyFeedbackIssue } from "../server/fact-check.mjs";
// @ts-expect-error JavaScript service boundary
import { generateDaily } from "../server/ai.mjs";

const env = {
  AI_API_KEY: "test-secret",
  AI_BASE_URL: "https://example.invalid/v1",
  AI_MODEL: "primary-model",
  AI_BACKUP_MODEL: "backup-model",
};

const base = {
  homework: "未核实",
  quality: "未记录",
  focus: "未记录",
  attitudes: [] as string[],
  improvements: [] as string[],
  event: "",
};

const cases = [
  {
    name: "林一一",
    record: { ...base },
    good: "林一一家长您好！今天老师暂时没有记录更多细节，有需要可以随时和我沟通。",
    omit: "今天你完成了作业",
    templateHas: ["林一一家长您好"],
    templateLacks: ["尚未核实", "全部完成", "专注", "建议"],
  },
  {
    name: "陈二乐",
    record: {
      ...base,
      homework: "全部完成",
      quality: "较好",
      focus: "专注",
      attitudes: ["认真订正", "配合老师"],
      subjectChecks: { math: { inspection: "全部正确", correction: "无需订正" } },
    },
    good: "陈二乐家长您好！今天作业全部完成，质量较好，写作业时比较专注，发现错题能认真订正，也能配合老师安排。\n🔢 数学：作业全部正确，无需订正。",
    omit: "陈二乐家长您好！今天作业全部完成。",
    templateHas: ["全部完成", "较好", "专注", "认真订正", "配合老师", "全部正确"],
    templateLacks: ["积极", "主动", "进步", "提醒后", "建议"],
  },
  {
    name: "王三木",
    record: {
      ...base,
      homework: "部分未完成",
      event: "语文作文没写",
      subjectChecks: { chinese: { inspection: "尚未检查" } },
    },
    good: "王三木家长您好！今天还有部分作业没有完成，主要是语文作文没写。\n📖 语文：作业尚未检查。\n建议今晚先把作文完成。",
    omit: "王三木家长您好！今天还有部分作业没有完成。",
    templateHas: ["部分", "语文", "尚未检查", "作文没写"],
    templateLacks: ["拖拉", "不会写", "专注", "已补完", "英语"],
  },
  {
    name: "赵四宁",
    record: {
      ...base,
      homework: "全部完成",
      subjectChecks: { math: { inspection: "错题较多", correction: "已订正" } },
      details: { math: ["计算仍有错漏"] },
      improvements: ["计算准确"],
    },
    good: "赵四宁家长您好！今天作业全部完成。\n🔢 数学：错题较多，已经完成订正，计算中仍有错漏。\n建议算完后再核对一次结果。",
    omit: "赵四宁家长您好！今天作业全部完成。\n🔢 数学：错题较多。",
    templateHas: ["全部完成", "错题较多", "订正", "错漏"],
    templateLacks: ["粗心", "不认真", "正确率", "其他同学"],
  },
  {
    name: "钱五月",
    record: {
      ...base,
      homework: "基本完成",
      focus: "多次提醒",
      discipline: "偶尔交谈",
      attitudes: ["愿意提问"],
      event: "提醒后订正了数学错题",
    },
    good: "钱五月家长您好！今天作业基本完成，学习过程中需要多次提醒保持专注，偶尔会和同伴交谈。遇到不明白的地方愿意向老师提问，数学错题在提醒后完成了订正。",
    omit: "钱五月家长您好！今天作业基本完成。",
    fabricate: "钱五月家长您好！今天作业基本完成，学习过程中需要多次提醒保持专注，偶尔会和同伴交谈。遇到不明白的地方愿意向老师提问，数学错题在提醒后完成了订正。孩子今天很主动。",
    templateHas: ["基本完成", "多次提醒", "交谈", "愿意", "提问", "提醒后"],
    templateLacks: ["主动", "独立", "多动", "调皮", "不听话"],
  },
  {
    name: "孙六一",
    record: {
      ...base,
      homework: "部分未完成",
      event: "气死我了，磨蹭了一个小时数学一个字没写，懒死了",
    },
    good: "孙六一家长您好！今天还有部分作业没有完成，数学作业在晚托期间还没有开始写。建议今晚先陪孩子把数学第一题做出来。",
    omit: "孙六一家长您好！",
    templateHas: ["部分", "数学"],
    templateLacks: ["气死", "磨蹭", "懒", "笨"],
    rawNote: "气死我了，磨蹭了一个小时数学一个字没写，懒死了",
  },
  {
    name: "周七安",
    record: {
      ...base,
      homework: "部分未完成",
      event: "语文练习卷忘在学校，还剩一张",
      details: { routine: ["个人物品易遗忘"], family: ["检查作业是否带齐"] },
    },
    good: "周七安家长您好！今天还有部分作业没完成，语文练习卷忘在学校，还剩一张。本次有遗忘个人物品的情况。\n家校建议：检查作业是否带齐。",
    omit: "周七安家长您好！今天还有部分作业没完成。",
    templateHas: ["部分", "忘在学校", "遗忘", "带齐"],
    templateLacks: ["丢三落四", "不重视"],
  },
  {
    name: "吴八岁",
    record: {
      ...base,
      homework: "基本完成",
      details: { chinese: ["生字易混淆"] },
      improvements: ["背诵巩固"],
    },
    good: "吴八岁家长您好！今天的作业大部分完成了。\n📖 语文：本次练习中有生字容易混淆。\n建议把背诵任务分成小段，陪孩子反复巩固。",
    omit: "吴八岁家长您好！\n📖 语文：本次练习中有生字容易混淆。",
    templateHas: ["完成", "生字", "小段"],
    templateLacks: ["英语", "数学", "15分钟", "半小时"],
  },
];

function inputOf(item: { name: string; record: Record<string, unknown> }, text = "") {
  return {
    name: item.name,
    operation: "generate" as const,
    style: "自然亲切" as const,
    emoji: false,
    length: "详细" as const,
    feedback: {
      date: "2026-11-16",
      text,
      record: item.record,
    },
  };
}

function reply(content: string) {
  return Response.json({ choices: [{ message: { content } }] });
}

afterEach(() => vi.restoreAllMocks());

it("每日接口接受真实同义改写，自动补齐已记录科目的行首图标", async () => {
  const record = {
    ...base,
    homework: "全部完成",
    subjectChecks: { math: { inspection: "全部正确", correction: "无需订正" } },
  };
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    reply("虚拟同学家长您好！今天的作业都做完了。\n数学: 检查没有发现错题，不用订正。"),
  );
  const result = await generateDaily(inputOf({ name: "虚拟同学", record }), env);
  expect(result.body).toMatchObject({
    source: "ai",
    model: "primary-model",
    text: "虚拟同学家长您好！今天的作业都做完了。\n🔢 数学：检查没有发现错题，不用订正。",
  });
});

it("生成请求提供已选事实的措辞参考，让模型保留难以改写的选项", async () => {
  const record = {
    ...base,
    homework: "基本完成",
    focus: "多次提醒",
    discipline: "偶尔交谈",
    attitudes: ["愿意提问"],
    subjectChecks: { math: { inspection: "错题较多", correction: "已订正" } },
  };
  const expected =
    "虚拟同学家长您好！今天作业基本完成，学习中需要多次提醒保持专注，偶尔会与同伴交谈，遇到问题愿意向老师提问。\n🔢 数学：错题较多，已订正。";
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const { messages } = JSON.parse(String(init?.body));
    const { wordingHints } = JSON.parse(messages[1].content);
    return reply(wordingHints?.includes("多次提醒") ? expected : "虚拟同学家长您好！今天作业基本完成。");
  });
  const result = await generateDaily(inputOf({ name: "虚拟同学", record }), env);
  expect(result.body).toMatchObject({ source: "ai", text: expected });
});

it("模型漏写或添加事实后，备用模型以记录生成的安全草稿为参考修正", async () => {
  const record = {
    ...base,
    homework: "基本完成",
    focus: "多次提醒",
    discipline: "偶尔交谈",
    attitudes: ["愿意提问"],
    event: "提醒后订正了数学错题",
    subjectChecks: { math: { inspection: "错题较多", correction: "已订正" } },
  };
  const corrected =
    "虚拟同学家长您好！作业基本完成，学习时需要多次提醒保持专注，偶尔会和同伴交谈，遇到不懂的地方愿意向老师提问。\n🔢 数学：错题较多，提醒后已订正。";
  const unsupported = "虚拟同学家长您好！孩子积极完成了全部作业。";
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const { messages } = JSON.parse(String(init?.body));
    const { referenceDraft } = JSON.parse(messages[1].content);
    return reply(
      referenceDraft?.includes("提醒后订正了数学错题") &&
        referenceDraft.includes("需要多次提醒保持专注") &&
        !referenceDraft.includes("积极")
        ? corrected
        : unsupported,
    );
  });
  const result = await generateDaily(inputOf({ name: "虚拟同学", record }), env);
  expect(result.body).toMatchObject({
    source: "ai",
    model: "backup-model",
    text: corrected,
  });
});

it("提示词只允许复述已有事实，服务端时限短于页面超时", () => {
  expect(DAILY_PROMPT).toContain("不得新增任何事实");
  expect(DAILY_PROMPT).toContain("不得漏掉任何已勾选的事实");
  expect(DAILY_PROMPT).toContain("提醒后");
  expect(DAILY_PROMPT).toMatch(/气死|懒/);
  expect(SERVER_AI_BUDGET_MS).toBeLessThan(CLIENT_AI_TIMEOUT_MS);
});

it("关闭表情时去掉装饰符号和 ZWJ，并保留三个科目图标", () => {
  expect("📖🔢🔤".match(/\p{Extended_Pictographic}/gu)).toEqual([
    "📖",
    "🔢",
    "🔤",
  ]);
  const stripped = stripDecorativeEmoji("📖 语文 🌱👨‍👩‍👧 🔢 ❤\uFE0F 🔤");
  expect(stripped).toContain("📖");
  expect(stripped).toContain("🔢");
  expect(stripped).toContain("🔤");
  expect(stripped).not.toContain("🌱");
  expect(stripped).not.toContain("\u200D");
  expect(stripped).not.toContain("\uFE0F");
  expect(stripped.match(/\p{Extended_Pictographic}/gu)).toEqual([
    "📖",
    "🔢",
    "🔤",
  ]);
});

it("漏写、编造和装饰表情不会原样返回，超时和校验失败改为模板", async () => {
  for (const item of cases) {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    fetchMock.mockResolvedValue(reply(item.good));
    const accepted = await generateDaily(inputOf(item), env);
    expect(accepted.status, item.name).toBe(200);
    expect(accepted.body.source, item.name).toBe("ai");
    expect(accepted.body.text, item.name).toBe(item.good);
    expect(fetchMock, item.name).toHaveBeenCalledTimes(1);

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(reply(item.omit));
    const omitted = await generateDaily(inputOf(item), env);
    expect(omitted.status, item.name).toBe(200);
    if (omitted.body.source === "ai") {
      expect(omitted.body.factsRestored, item.name).toBe(true);
      expect(dailyFeedbackIssue(omitted.body.text, item.name, item.record)).toBe("");
    } else expect(omitted.body.source, item.name).toBe("template");
    expect(fetchMock, item.name).toHaveBeenCalledTimes(2);

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      reply(item.fabricate || `${item.good}\n提醒后才写完。`),
    );
    const invented = await generateDaily(inputOf(item), env);
    expect(invented.status, item.name).toBe(200);
    expect(invented.body.source, item.name).toBe("template");
    expect(invented.body.text, item.name).not.toContain("提醒后才写完");
    if (item.name !== "钱五月")
      expect(invented.body.text, item.name).not.toContain("提醒后");

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(reply(`${item.good} 🌱👨‍👩‍👧❤\uFE0F`));
    const decorated = await generateDaily(inputOf(item), env);
    expect(decorated.status, item.name).toBe(200);
    expect(decorated.body.source, item.name).toBe("ai");
    expect(decorated.body.text, item.name).not.toContain("🌱");
    expect(decorated.body.text, item.name).not.toContain("\u200D");
    expect(decorated.body.text, item.name).not.toMatch(
      /(?!📖|🔢|🔤)\p{Extended_Pictographic}/u,
    );
    for (const icon of ["📖", "🔢", "🔤"]) {
      if (item.good.includes(icon))
        expect(decorated.body.text, item.name).toContain(icon);
    }

    fetchMock.mockReset();
    fetchMock.mockRejectedValue(Object.assign(new Error("timeout"), { name: "TimeoutError" }));
    const timedOut = await generateDaily(inputOf(item), env);
    expect(timedOut.status, item.name).toBe(200);
    expect(timedOut.body.source, item.name).toBe("template");
    expect(JSON.stringify(timedOut.body), item.name).not.toContain("test-secret");

    const local = template(
      item.name,
      { ...blank("virtual", "2026-11-16"), record: item.record as never },
      "自然亲切",
      false,
      0,
      "详细",
    );
    for (const fact of item.templateHas) expect(local, item.name).toContain(fact);
    for (const banned of item.templateLacks)
      expect(local, item.name).not.toContain(banned);
    if ("rawNote" in item && item.rawNote) {
      expect(local, item.name).not.toContain(item.rawNote);
      expect(timedOut.body.text, item.name).not.toContain("气死");
      expect(timedOut.body.text, item.name).not.toContain("懒");
    }
    fetchMock.mockRestore();
  }
});

it("基本完成、偶尔分心和愿意提问的同义改写直接通过", async () => {
  const record = {
    ...base,
    homework: "基本完成",
    focus: "偶尔分心",
    attitudes: ["愿意提问"],
  };
  const text =
    "郑小可家长您好！今天的作业大部分完成了。大部分时间比较专注，偶尔会分心。遇到不明白的地方愿意向老师提问。";
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(text));
  const result = await generateDaily(
    {
      name: "郑小可",
      operation: "generate",
      style: "自然亲切",
      emoji: false,
      length: "详细",
      feedback: { date: "2026-11-16", text: "", record },
    },
    env,
  );
  expect(result.status).toBe(200);
  expect(result.body.source).toBe("ai");
  expect(result.body.fallback).toBeUndefined();
  expect(result.body.text).toContain("偶尔会分心");
});

it("同义改写算覆盖，合法的提醒后不会被当成编造", async () => {
  const paraphrase = cases.find((item) => item.name === "吴八岁")!;
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(paraphrase.good));
  const result = await generateDaily(inputOf(paraphrase), env);
  expect(result.body.source).toBe("ai");
  expect(result.body.fallback).toBeUndefined();
  expect(result.body.text).toContain("大部分完成了");

  const reminded = cases.find((item) => item.name === "钱五月")!;
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(reminded.good));
  const kept = await generateDaily(inputOf(reminded), env);
  expect(kept.body.source).toBe("ai");
  expect(kept.body.text).toContain("提醒后");
});

it("全好评和上游失败都不返回 502，情绪原话不会进入家长文本", async () => {
  const positive = cases.find((item) => item.name === "陈二乐")!;
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("busy", { status: 503 }));
  const failed = await generateDaily(inputOf(positive), env);
  expect(failed.status).not.toBe(502);
  expect(failed.body.source).toBe("template");
  expect(failed.body.text).not.toContain("积极");
  expect(failed.body.text).not.toContain("主动");
  expect(fetchMock).toHaveBeenCalledTimes(2);

  const upset = cases.find((item) => item.name === "孙六一")!;
  fetchMock.mockResolvedValue(
    reply(`孙六一家长您好！${upset.record.event}`),
  );
  const cleaned = await generateDaily(inputOf(upset), env);
  expect(cleaned.status).toBe(200);
  expect(cleaned.body.text).not.toContain("气死");
  expect(cleaned.body.text).not.toContain("懒");
  expect(cleaned.body.text).not.toContain("磨蹭");
  expect(cleaned.body.text).not.toContain(upset.record.event);
});

it("时限用尽时不再发起下一次请求，直接使用模板", async () => {
  let now = 0;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  const calls: number[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
    calls.push(now);
    now += 29_000;
    return reply("虚拟同学家长您好！提醒后完成。");
  });
  const result = await generateDaily(inputOf(cases[0]), env);
  expect(calls).toEqual([0]);
  expect(result.status).toBe(200);
  expect(result.body.source).toBe("template");
});
