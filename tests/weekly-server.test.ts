import { it, expect, vi } from "vitest";
// @ts-expect-error JavaScript boundary
import { createApp } from "../server/index.mjs";
it("周报复用供应商，忽略客户端积分及其他字段，未授权拒绝", async () => {
  Object.assign(process.env, {
    TEACHER_ACCOUNTS_JSON: JSON.stringify([
      { id: "t1", token: "weekly-teacher-token", role: "teacher" },
    ]),
    AI_API_KEY: "fake-model-secret",
    AI_BASE_URL: "https://weekly.invalid/v1",
    AI_MODEL: "same-provider-model",
  });
  const realFetch = globalThis.fetch;
  let upstream = "";
  const spy = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, options) => {
      if (String(input).startsWith("https://weekly.invalid")) {
        upstream = String(options?.body);
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    "本周仅有一天观察记录，数学错题已订正。下周可以继续练习做完后检查。",
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return realFetch(input, options);
    });
  const app = createApp({ dbPath: ":memory:" }),
    server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const body = {
    studentId: "a",
    name: "虚拟学生",
    weekStart: "2026-11-02",
    days: [
      {
        id: "a:2026-11-04",
        studentId: "a",
        date: "2026-11-04",
        content: "数学错题已订正",
        record: {
          event: "数学错题已订正",
          scores: 10,
          accuracy: { math: 80 },
          subjectChecks: { malicious: { actualScore: 10 } },
        },
        scores: { actualScore: 9 },
      },
    ],
    remark: "",
    style: "自然亲切",
    emoji: false,
    scores: { actualScore: 8, effectiveMax: 10 },
    teacherId: "must-not-send",
  };
  try {
    expect(
      (
        await realFetch(url + "/api/weekly", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
      ).status,
    ).toBe(401);
    const res = await realFetch(url + "/api/weekly", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer weekly-teacher-token",
      },
      body: JSON.stringify(body),
    });
    expect(res.status).toBe(200);
    expect(upstream).toContain("数学错题已订正");
    expect(upstream).not.toMatch(
      /actualScore|effectiveMax|accuracy|must-not-send|malicious/,
    );
    expect(upstream).toContain("same-provider-model");
    expect(
      (
        await realFetch(url + "/api/weekly", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer weekly-teacher-token",
          },
          body: JSON.stringify({ ...body, days: [] }),
        })
      ).status,
    ).toBe(400);
  } finally {
    spy.mockRestore();
    server.close();
    for (const k of [
      "TEACHER_ACCOUNTS_JSON",
      "AI_API_KEY",
      "AI_BASE_URL",
      "AI_MODEL",
    ])
      delete process.env[k];
  }
});
