import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildLocalSegmentProposal,
  buildRefineDiff,
  extractFactLocks,
  mergeSegmentProposal,
  validateRefineProposal,
} from "../src/refine-proposal";
// @ts-expect-error JS service module
import { generateDaily } from "../server/ai.mjs";

const env = {
  AI_API_KEY: "virtual",
  AI_BASE_URL: "https://example.invalid/v1",
  AI_MODEL: "qwen-flash",
};

afterEach(() => vi.unstubAllGlobals());

describe("阶段 2：指定句段精修提案与事实锁（零增删验证）", () => {
  const sampleDraft = [
    "小满家长您好！今天晚托状态如实同步如下。",
    "语文：作业未完成，朗读容易漏字。",
    "数学：作业基本完成，第3题漏看条件，提醒后已订正。",
    "建议：下次动笔前把题目要求读完整。",
  ].join("\n\n");

  it("自动提取并锁定题号、否定/未完成、提醒后限定与学科归属", () => {
    const locks = extractFactLocks(sampleDraft);
    const tokens = locks.map((l) => l.token);
    expect(tokens).toContain("第3题");
    expect(tokens).toContain("未完成事项");
    expect(tokens).toContain("遗漏/漏看事实");
    expect(tokens).toContain("提醒");
    expect(tokens).toContain("语文");
    expect(tokens).toContain("数学");
  });

  it("事实锁严格拦截：丢题号、改否定、提醒后改主动、凭空加学科、塞套话、改非指定段", () => {
    // 1) 丢题号「第3题」
    const droppedNumber = sampleDraft.replace("第3题漏看条件", "应用题漏看条件");
    expect(validateRefineProposal(sampleDraft, droppedNumber).ok).toBe(false);

    // 2) 未完成被改写成已完成
    const flippedTodo = sampleDraft.replace("语文：作业未完成", "语文：作业已完成");
    expect(validateRefineProposal(sampleDraft, flippedTodo).ok).toBe(false);

    // 3) 提醒后被改写成主动
    const promotedReminder = sampleDraft.replace("提醒后已订正", "主动完成订正");
    expect(validateRefineProposal(sampleDraft, promotedReminder).ok).toBe(false);

    // 4) 凭空编造原稿没有的英语学科
    const inventedSubject = sampleDraft + "\n\n英语：单词听写完成。";
    expect(validateRefineProposal(sampleDraft, inventedSubject).ok).toBe(false);

    // 5) 塞入禁止的空泛推断套话
    const injectedCliche = sampleDraft + "\n\n总体状态比较稳定，是值得肯定的进步！";
    expect(validateRefineProposal(sampleDraft, injectedCliche).ok).toBe(false);

    // 6) 指定只改第 4 段（index=3），却偷偷改了第 1 段
    const tamperedOtherSeg = sampleDraft
      .replace("小满家长您好！", "小满家长您好，")
      .replace("建议：下次动笔前把题目要求读完整。", "下次动笔前可以先读完整题目要求。");
    expect(validateRefineProposal(sampleDraft, tamperedOtherSeg, "", 3).ok).toBe(
      false,
    );
  });

  it("指定句段合规精修通过事实锁，其余段落字节级保持不变并生成清晰 diff", () => {
    const proposed = mergeSegmentProposal(
      sampleDraft,
      3,
      "下次动笔前，可以试着把题目要求读完整。",
    );
    const check = validateRefineProposal(sampleDraft, proposed, "", 3);
    expect(check.ok).toBe(true);

    const diff = buildRefineDiff(sampleDraft, proposed);
    expect(diff).toHaveLength(4);
    expect(diff[0].kind).toBe("same");
    expect(diff[1].kind).toBe("same");
    expect(diff[2].kind).toBe("same");
    expect(diff[3].kind).toBe("changed");
    expect(diff[3].before).toBe("建议：下次动笔前把题目要求读完整。");
    expect(diff[3].after).toBe("下次动笔前，可以试着把题目要求读完整。");

    const localProposal = buildLocalSegmentProposal(sampleDraft, "去掉感叹号", 0);
    expect(localProposal).toBeTruthy();
    expect(validateRefineProposal(sampleDraft, localProposal!, "", 0).ok).toBe(
      true,
    );
  });

  it("服务端 refine 对指定句段只替换目标段；模型违背事实锁时拦截并保留原稿", async () => {
    // 1) 模型试图把「提醒后已订正」改成「主动订正」-> 被拦截并回退保留原稿
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          choices: [
            {
              message: {
                content: "数学：作业基本完成，第3题漏看条件，主动订正了。",
              },
            },
          ],
        }),
      ),
    );
    const rejected = await generateDaily(
      {
        name: "林小满",
        feedback: {
          studentId: "s-1",
          date: "2026-11-28",
          record: {
            subjectChecks: {
              chinese: { homeworkStatus: "未完成", learningNote: "朗读容易漏字" },
              math: {
                homeworkStatus: "基本完成",
                learningNote: "第3题漏看条件，提醒后已订正",
              },
            },
          },
          text: sampleDraft,
        },
        style: "自然亲切",
        length: "简短",
        emoji: false,
        operation: "refine",
        instruction: "更温和一点",
        targetSegmentIndex: 2,
      },
      env,
    );
    expect(rejected.status).toBe(200);
    expect(rejected.body.fallback).toBe(true);
    expect(rejected.body.text).toBe(sampleDraft);

    // 2) 模型合规只微调第 4 段 -> 其余 3 段零改动，校验通过
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          choices: [
            {
              message: {
                content: "下次动笔前，可以先把题目要求读完整。",
              },
            },
          ],
        }),
      ),
    );
    const accepted = await generateDaily(
      {
        name: "林小满",
        feedback: {
          studentId: "s-1",
          date: "2026-11-28",
          record: {
            subjectChecks: {
              chinese: { homeworkStatus: "未完成", learningNote: "朗读容易漏字" },
              math: {
                homeworkStatus: "基本完成",
                learningNote: "第3题漏看条件，提醒后已订正",
              },
            },
          },
          text: sampleDraft,
        },
        style: "自然亲切",
        length: "简短",
        emoji: false,
        operation: "refine",
        instruction: "语气再亲切一点",
        targetSegmentIndex: 3,
      },
      env,
    );
    expect(accepted.status).toBe(200);
    expect(accepted.body.source).toBe("ai");
    expect(accepted.body.text).toContain("语文：作业未完成，朗读容易漏字。");
    expect(accepted.body.text).toContain("数学：作业基本完成，第3题漏看条件，提醒后已订正。");
    expect(accepted.body.text).toContain("下次动笔前，可以先把题目要求读完整。");
  });
});
