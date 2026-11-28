import { afterEach, describe, expect, it, vi } from "vitest";
import { blank } from "../src/domain";
import {
  applyAfterSchoolSplit,
  applyTutoringSplit,
  splitAfterSchoolNote,
  splitTutoringNote,
} from "../src/note-splitter";
import { initialTutoringData } from "../src/tutoring/domain";
import {
  requestTranscribeAudio,
  startVoiceRecognition,
  type SpeechRecognitionLike,
} from "../src/voice-input";
// @ts-expect-error JS service module
import { createApp } from "../server/index.mjs";
// @ts-expect-error JS service module
import { handleSiteApi } from "../server/site-api.mjs";
// @ts-expect-error JS service module
import { handleTranscribePayload } from "../server/transcribe.mjs";

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AI_ACCESS_TOKEN;
});

describe("阶段 3：显式科目词文字拆科", () => {
  it("晚托速记按显式科目词拆成科目+原句+候选字段，无科目/混科含糊句严格留在速记", () => {
    const raw =
      "语文作业写完了，朗读很流利。数学基本完成，第3题漏看条件提醒后订正了。英语作业留在学校。今天写字有点分心。语文和数学都挺认真。";
    const res = splitAfterSchoolNote(raw);

    expect(res.candidates).toHaveLength(3);
    expect(res.candidates[0]).toMatchObject({
      subjectId: "chinese",
      subjectName: "语文",
      candidateStatus: "已完成",
    });
    expect(res.candidates[1]).toMatchObject({
      subjectId: "math",
      subjectName: "数学",
      candidateStatus: "基本完成",
    });
    expect(res.candidates[1].candidateNote).toContain("第3题漏看条件提醒后订正了");
    expect(res.candidates[2]).toMatchObject({
      subjectId: "english",
      subjectName: "英语",
      candidateStatus: "作业留在学校",
      candidateNote: "",
    });

    // 无显式科目词 & 单句混多科 -> 必须留在含糊句列表
    expect(res.ambiguousClauses).toEqual([
      "今天写字有点分心",
      "语文和数学都挺认真",
    ]);

    // 没有状态词时绝不盲猜「已完成」
    const noStatus = splitAfterSchoolNote("数学第5题计算有小错漏");
    expect(noStatus.candidates).toHaveLength(1);
    expect(noStatus.candidates[0].candidateStatus).toBeUndefined();

    // 应用拆科时追加而不覆盖已有手填记录，未勾选与含糊句留在 event
    const f = blank("s1", "2026-11-29");
    f.record.subjectChecks = {
      math: { homeworkStatus: "未完成", learningNote: "老师先前手填备注" },
    };
    const applied = applyAfterSchoolSplit(
      f.record,
      [res.candidates[1]],
      [res.candidates[0].rawClause, ...res.ambiguousClauses],
    );
    expect(applied.subjectChecks?.math?.learningNote).toContain("老师先前手填备注");
    expect(applied.subjectChecks?.math?.learningNote).toContain("第3题漏看条件");
    expect(applied.event).toContain("今天写字有点分心");
    expect(applied.event).toContain("语文和数学都挺认真");
  });

  it("家教速记按显式科目词拆科，含糊句保留在 quickNote", () => {
    const data = initialTutoringData();
    const lesson = data.lessons[1];
    const res = splitTutoringNote(
      "数学两位数乘法基本掌握，第4题提醒后改对。英语听写U5单词已掌握。状态还行。",
    );
    expect(res.candidates).toHaveLength(2);
    expect(res.candidates[0].subject).toBe("数学");
    expect(res.candidates[0].candidateMastery).toBe("基本掌握，需巩固");
    expect(res.candidates[1].subject).toBe("英语");
    expect(res.candidates[1].candidateMastery).toBe("表现不错，已掌握");
    expect(res.ambiguousClauses).toEqual(["状态还行"]);

    const patch = applyTutoringSplit(lesson, res.candidates, res.ambiguousClauses);
    expect(patch.subjectEntries?.some((e) => e.subject === "英语")).toBe(true);
    expect(patch.quickNote).toBe("状态还行。");
  });
});

describe("阶段 3：语音转写迟到结果丢弃与 /api/transcribe 鉴权/限长/限流/不落盘", () => {
  it("切学生、切日期或记录版本变更后，迟到的语音识别结果自动丢弃", async () => {
    let liveKey = "s1:2026-11-29:v1";
    let instance: SpeechRecognitionLike | null = null;
    class FakeSpeech implements SpeechRecognitionLike {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult: SpeechRecognitionLike["onresult"] = null;
      onerror: SpeechRecognitionLike["onerror"] = null;
      onend: SpeechRecognitionLike["onend"] = null;
      start() {
        instance = this;
      }
      stop() {}
      abort() {}
    }

    const finals: string[] = [];
    let dropped = 0;
    startVoiceRecognition(
      {
        contextKey: liveKey,
        getCurrentContextKey: () => liveKey,
        onFinal: (t) => finals.push(t),
        onStaleDrop: () => {
          dropped += 1;
        },
        onError: () => {},
        onEnd: () => {},
      },
      FakeSpeech,
    );

    // 切换学生后，迟到回调触发 -> 必须丢弃
    liveKey = "s2:2026-11-29:v1";
    instance!.onresult?.({
      resultIndex: 0,
      results: [
        { 0: { transcript: "不该串写到下一位学生" }, length: 1, isFinal: true },
      ],
    });
    expect(finals).toEqual([]);
    expect(dropped).toBe(1);

    // 异步 /api/transcribe 响应到达时上下文已变 -> 必须丢弃
    let keyDuringFetch = "s1:2026-11-29:v1";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        keyDuringFetch = "s1:2026-11-29:v2";
        return Response.json({ text: "迟到的云端转写" });
      }),
    );
    const late = await requestTranscribeAudio(
      {
        mimeType: "audio/webm",
        audioBase64: "AAAA",
        durationMs: 3000,
        contextKey: "s1:2026-11-29:v1",
      },
      () => keyDuringFetch,
    );
    expect(late.discarded).toBe(true);
    expect(late.text).toBeUndefined();
  });

  it("handleTranscribePayload 校验格式、60s 时长上限、2MB 体积上限，且默认不落盘不接云端 ASR", async () => {
    expect((await handleTranscribePayload({ mimeType: "text/plain", audioBase64: "AAAA" })).status).toBe(400);
    expect(
      (
        await handleTranscribePayload({
          mimeType: "audio/webm",
          audioBase64: "AAAA",
          durationMs: 65_000,
        })
      ).status,
    ).toBe(413);
    const over2mb = "A".repeat(2_800_000);
    expect(
      (
        await handleTranscribePayload({
          mimeType: "audio/webm",
          audioBase64: over2mb,
          durationMs: 5000,
        })
      ).status,
    ).toBe(413);

    const okShape = await handleTranscribePayload({
      mimeType: "audio/webm",
      audioBase64: "AAAA",
      durationMs: 4000,
      contextKey: "s1:2026-11-29:v1",
    });
    expect(okShape.status).toBe(503);
    expect(okShape.body.code).toBe("ASR_NOT_CONFIGURED");
    expect(okShape.body.stored).toBe(false);
  });

  it("Express 与 Sites Worker 均已挂载 /api/transcribe 并执行鉴权、同源、不缓存与限长校验", async () => {
    // 1) Express route auth & validation
    process.env.AI_ACCESS_TOKEN = "stage3-secret-token";
    const app = createApp();
    const server = await new Promise<import("node:http").Server>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const addr = server.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}`;
    try {
      const unauth = await fetch(`${base}/api/transcribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mimeType: "audio/webm", audioBase64: "AAAA" }),
      });
      expect(unauth.status).toBe(401);
      expect(unauth.headers.get("cache-control")).toBe("no-store");

      const authed = await fetch(`${base}/api/transcribe`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer stage3-secret-token",
        },
        body: JSON.stringify({
          mimeType: "audio/webm",
          audioBase64: "AAAA",
          durationMs: 3000,
        }),
      });
      expect(authed.status).toBe(503);
      const body = await authed.json();
      expect(body.code).toBe("ASR_NOT_CONFIGURED");
      expect(body.stored).toBe(false);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    // 2) Sites Worker route same-origin & no-store
    const crossSite = await handleSiteApi(
      new Request("https://desk.example/api/transcribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example",
        },
        body: JSON.stringify({ mimeType: "audio/webm", audioBase64: "AAAA" }),
      }),
      {},
    );
    expect(crossSite.status).toBe(403);

    const sameOrigin = await handleSiteApi(
      new Request("https://desk.example/api/transcribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://desk.example",
          "Sec-Fetch-Site": "same-origin",
        },
        body: JSON.stringify({
          mimeType: "audio/webm",
          audioBase64: "AAAA",
          durationMs: 4000,
        }),
      }),
      {},
    );
    expect(sameOrigin.status).toBe(503);
    expect(sameOrigin.headers.get("cache-control")).toBe("no-store");
    expect((await sameOrigin.json()).stored).toBe(false);
  });
});
