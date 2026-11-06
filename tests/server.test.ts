import { it, expect } from "vitest";
// @ts-expect-error JavaScript service boundary
import { createApp } from "../server/index.mjs";
async function withServer(fn: (url: string) => Promise<void>) {
  const app = createApp();
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.close();
  }
}
it("未配置 AI 时明确返回不可用，无密钥泄漏", async () => {
  delete process.env.AI_ACCESS_TOKEN;
  await withServer(async (url) => {
    const res = await fetch(url + "/api/polish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    expect(res.status).toBe(503);
    expect(await res.text()).toContain("基础模板");
  });
});
it("AI 配置后，拒绝无授权和格式错误的调用", async () => {
  Object.assign(process.env, {
    AI_ACCESS_TOKEN: "test-only",
    AI_API_KEY: "test-secret",
    AI_BASE_URL: "https://example.invalid",
    AI_MODEL: "test",
  });
  await withServer(async (url) => {
    expect(
      (
        await fetch(url + "/api/polish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await fetch(url + "/api/polish", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer test-only",
          },
          body: "{}",
        })
      ).status,
    ).toBe(400);
  });
  for (const k of ["AI_ACCESS_TOKEN", "AI_API_KEY", "AI_BASE_URL", "AI_MODEL"])
    delete process.env[k];
});

import { vi } from "vitest";
it("AI 适配器只发送观察记录，返回正文且不泄漏密钥", async () => {
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, {
    AI_ACCESS_TOKEN: "test-only",
    AI_API_KEY: "test-secret",
    AI_BASE_URL: "https://example.invalid/v1",
    AI_MODEL: "test-model",
  });
  let outgoing: any;
  const spy = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) => {
      if (String(input).startsWith("https://example.invalid")) {
        outgoing = JSON.parse(String(init?.body));
        return new Response(
          JSON.stringify({
            choices: [
              { message: { content: "虚拟同学家长您好，作业尚未核实。" } },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return originalFetch(input, init);
    });
  try {
    await withServer(async (url) => {
      const res = await originalFetch(url + "/api/polish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-only",
        },
        body: JSON.stringify({
          name: "虚拟同学",
          feedback: {
            date: "2026-11-04",
            record: { homework: "未核实" },
            text: "不应上传旧文案",
          },
          style: "自然亲切",
          emoji: false,
        }),
      });
      expect(res.status).toBe(200);
      const body = await res.text();
      expect(body).toContain("尚未核实");
      expect(body).not.toContain("test-secret");
      expect(outgoing.model).toBe("test-model");
      expect(outgoing.messages[1].content).not.toContain("不应上传旧文案");
    });
  } finally {
    spy.mockRestore();
    for (const k of [
      "AI_ACCESS_TOKEN",
      "AI_API_KEY",
      "AI_BASE_URL",
      "AI_MODEL",
    ])
      delete process.env[k];
  }
});
it("上游失败返回可回退错误，不把供应商错误或密钥传给浏览器", async () => {
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, {
    AI_ACCESS_TOKEN: "test-only",
    AI_API_KEY: "test-secret",
    AI_BASE_URL: "https://example.invalid/v1",
    AI_MODEL: "test",
  });
  const spy = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) =>
      String(input).startsWith("https://example.invalid")
        ? new Response("private-provider-error", { status: 500 })
        : originalFetch(input, init),
    );
  try {
    await withServer(async (url) => {
      const res = await originalFetch(url + "/api/polish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-only",
        },
        body: JSON.stringify({
          name: "虚拟同学",
          feedback: { date: "2026-11-04", record: {} },
          style: "自然亲切",
        }),
      });
      expect(res.status).toBe(502);
      expect(await res.text()).not.toContain("private-provider-error");
    });
  } finally {
    spy.mockRestore();
    for (const k of [
      "AI_ACCESS_TOKEN",
      "AI_API_KEY",
      "AI_BASE_URL",
      "AI_MODEL",
    ])
      delete process.env[k];
  }
});
