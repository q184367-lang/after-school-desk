import { beforeEach, it, expect } from "vitest";
// @ts-expect-error JavaScript service boundary
import { resetRateLimits } from "../server/rate-limit.mjs";
beforeEach(() => resetRateLimits());
import { request as httpRequest } from "node:http";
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
it("AI 编造未记录表现时切换备用模型，合格结果才返回", async () => {
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, { AI_ACCESS_TOKEN: "test-only", AI_API_KEY: "test-secret", AI_BASE_URL: "https://example.invalid/v1", AI_MODEL: "qwen-flash", AI_BACKUP_MODEL: "qwen-plus" });
  const models: string[] = [];
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    if (!String(input).startsWith("https://example.invalid")) return originalFetch(input, init);
    models.push(JSON.parse(String(init?.body)).model);
    const text = models.length === 1 ? "虚拟同学家长您好！孩子书写工整。\n📖 语文作业全部正确。" : "虚拟同学家长您好！\n📖 语文作业全部正确。";
    return Response.json({ choices: [{ message: { content: text } }] });
  });
  try {
    await withServer(async (url) => {
      const response = await originalFetch(url + "/api/polish", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer test-only" }, body: JSON.stringify({ name: "虚拟同学", feedback: { date: "2026-11-04", record: { homework: "未核实", subjectChecks: { chinese: { inspection: "全部正确" } } } }, operation: "generate", style: "自然亲切", emoji: false }) });
      expect(response.status).toBe(200);
      expect((await response.json()).model).toBe("qwen-plus");
      expect(models).toEqual(["qwen-flash", "qwen-plus"]);
    });
  } finally {
    spy.mockRestore();
    for (const k of ["AI_ACCESS_TOKEN", "AI_API_KEY", "AI_BASE_URL", "AI_MODEL", "AI_BACKUP_MODEL"]) delete process.env[k];
  }
});
it("润色请求传入教师修改的草稿，但不传内部积分", async () => {
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, { AI_ACCESS_TOKEN: "test-only", AI_API_KEY: "test-secret", AI_BASE_URL: "https://example.invalid/v1", AI_MODEL: "qwen-flash" });
  let sent: any;
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    if (!String(input).startsWith("https://example.invalid")) return originalFetch(input, init);
    sent = JSON.parse(String(init?.body));
    return Response.json({ choices: [{ message: { content: "虚拟同学家长您好！润色结果。" } }] });
  });
  try {
    await withServer(async (url) => {
      const response = await originalFetch(url + "/api/polish", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer test-only" }, body: JSON.stringify({ name: "虚拟同学", feedback: { date: "2026-11-04", record: { homework: "未核实" }, text: "老师修改过的反馈", score: 99 }, operation: "polish", style: "自然亲切", emoji: false }) });
      expect(response.status).toBe(200);
      const context = JSON.parse(sent.messages[1].content);
      expect(context.draft).toBe("老师修改过的反馈");
      expect(context.score).toBeUndefined();
    });
  } finally {
    spy.mockRestore();
    for (const k of ["AI_ACCESS_TOKEN", "AI_API_KEY", "AI_BASE_URL", "AI_MODEL"]) delete process.env[k];
  }
});
it("本机自动会话只允许本机同源请求，跨站请求仍被拒绝", async () => {
  Object.assign(process.env, { LOCAL_AUTO_AUTH: "true", AI_ACCESS_TOKEN: "test-only", AI_API_KEY: "test-secret", AI_BASE_URL: "https://example.invalid/v1", AI_MODEL: "qwen-flash" });
  const originalFetch = globalThis.fetch;
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => String(input).startsWith("https://example.invalid") ? Response.json({ choices: [{ message: { content: "虚拟学生今日表现良好。" } }] }) : originalFetch(input, init));
  try {
    await withServer(async (url) => {
      const home = await originalFetch(url + "/", { headers: { "Sec-Fetch-Site": "none" } });
      const cookie = home.headers.get("set-cookie")?.split(";")[0];
      expect(cookie).toBeTruthy();
      expect(home.headers.get("set-cookie")).toContain("HttpOnly");
      const body = JSON.stringify({ name: "虚拟同学", feedback: { date: "2026-11-04", record: { homework: "未核实" } }, style: "自然亲切", emoji: false });
      const call = (origin: string, site: string) => originalFetch(url + "/api/polish", { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie!, Origin: origin, "Sec-Fetch-Site": site }, body });
      expect((await call("https://example.invalid", "cross-site")).status).toBe(401);
      expect((await call(url, "same-origin")).status).toBe(200);
      expect((await originalFetch(url + "/api/polish", { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie!, Origin: url, "Sec-Fetch-Site": "same-origin", Authorization: "Bearer wrong" }, body })).status).toBe(401);
      const hostile = await originalFetch(url + "/", { headers: { "Sec-Fetch-Site": "cross-site" } });
      expect(hostile.headers.get("set-cookie")).toBeNull();
      const rebindingCookie = await new Promise<string[] | undefined>((resolve, reject) => {
        const request = httpRequest(url + "/", { headers: { Host: "example.invalid", "Sec-Fetch-Site": "none" } }, (response) => { response.resume(); resolve(response.headers["set-cookie"]); });
        request.on("error", reject);
        request.end();
      });
      expect(rebindingCookie).toBeUndefined();
    });
  } finally {
    spy.mockRestore();
    for (const k of ["LOCAL_AUTO_AUTH", "AI_ACCESS_TOKEN", "AI_API_KEY", "AI_BASE_URL", "AI_MODEL"]) delete process.env[k];
  }
});
it("主模型暂不可用时使用千问备用模型并返回来源", async () => {
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, { AI_ACCESS_TOKEN: "test-only", AI_API_KEY: "test-secret", AI_BASE_URL: "https://example.invalid/v1", AI_MODEL: "qwen-flash", AI_BACKUP_MODEL: "qwen-plus" });
  const calls: any[] = [];
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    if (!String(input).startsWith("https://example.invalid")) return originalFetch(input, init);
    calls.push(JSON.parse(String(init?.body)));
    return calls.length === 1 ? new Response("busy", { status: 503 }) : Response.json({ choices: [{ message: { content: "虚拟同学家长您好！" } }] });
  });
  try {
    await withServer(async (url) => {
      const response = await originalFetch(url + "/api/polish", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer test-only" }, body: JSON.stringify({ name: "虚拟同学", feedback: { date: "2026-11-04", record: { homework: "未核实" } }, style: "自然亲切", emoji: false }) });
      expect(response.status).toBe(200);
      expect((await response.json()).model).toBe("qwen-plus");
      expect(calls.map((call) => call.model)).toEqual(["qwen-flash", "qwen-plus"]);
      expect(calls.every((call) => call.enable_thinking === false)).toBe(true);
    });
  } finally {
    spy.mockRestore();
    for (const k of ["AI_ACCESS_TOKEN", "AI_API_KEY", "AI_BASE_URL", "AI_MODEL", "AI_BACKUP_MODEL"]) delete process.env[k];
  }
});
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
              { message: { content: "虚拟同学家长您好！" } },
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
      expect(body).toContain("家长您好");
      expect(body).not.toContain("尚未核实");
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
      expect(res.status).toBe(200);
      const body = await res.text();
      expect(body).toContain("\"source\":\"template\"");
      expect(body).not.toContain("private-provider-error");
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
it("未开启可信代理时，不同的 X-Forwarded-For 仍算同一个连接", async () => {
  delete process.env.TRUST_PROXY;
  await withServer(async (url) => {
    const statuses = [];
    for (let i = 0; i < 11; i++) {
      statuses.push(
        (
          await fetch(url + "/api/polish", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Forwarded-For": `203.0.113.${i}`,
            },
            body: "{}",
          })
        ).status,
      );
    }
    expect(statuses.slice(0, 10).every((status) => status !== 429)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
it("开启可信代理后按转发地址分别计数", async () => {
  process.env.TRUST_PROXY = "true";
  try {
    await withServer(async (url) => {
      const statuses = [];
      for (let i = 0; i < 11; i++) {
        statuses.push(
          (
            await fetch(url + "/api/polish", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Forwarded-For": "203.0.113.20",
              },
              body: "{}",
            })
          ).status,
        );
      }
      expect(statuses[10]).toBe(429);
      expect(
        (
          await fetch(url + "/api/polish", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Forwarded-For": "203.0.113.21",
            },
            body: "{}",
          })
        ).status,
      ).not.toBe(429);
    });
  } finally {
    delete process.env.TRUST_PROXY;
  }
});
it("本机配置状态只返回是否已配置", async () => {
  Object.assign(process.env, {
    AI_ACCESS_TOKEN: "test-only",
    AI_API_KEY: "test-secret",
    AI_BASE_URL: "https://example.invalid/v1",
    AI_MODEL: "primary-model",
  });
  try {
    await withServer(async (url) => {
      const body = await (await fetch(url + "/api/ai/status")).json();
      expect(body).toEqual({ configured: true });
      expect(JSON.stringify(body)).not.toContain("primary-model");
      expect(JSON.stringify(body)).not.toContain("test-secret");
    });
  } finally {
    for (const k of ["AI_ACCESS_TOKEN", "AI_API_KEY", "AI_BASE_URL", "AI_MODEL"])
      delete process.env[k];
  }
});
