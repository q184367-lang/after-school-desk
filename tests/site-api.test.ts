import { afterEach, beforeEach, expect, it, vi } from "vitest";
// @ts-expect-error JavaScript service boundary
import { resetRateLimits } from "../server/rate-limit.mjs";
// @ts-expect-error JavaScript Worker boundary
import { handleSiteApi } from "../server/site-api.mjs";

const env = {
  AI_API_KEY: "test-secret",
  AI_BASE_URL: "https://example.invalid/v1",
  AI_MODEL: "qwen-flash",
  AI_BACKUP_MODEL: "qwen-plus",
};
const body = () => ({
  name: "虚拟同学",
  operation: "generate",
  style: "自然亲切",
  emoji: false,
  length: "简短",
  feedback: {
    date: "2026-11-10",
    text: "老师手改的原文",
    score: 8,
    record: {
      homework: "未核实",
      event: "数学订正完成",
      score: 8,
      evaluatorId: "private",
    },
  },
});
const req = (value: unknown = body(), headers = {}) =>
  new Request("https://desk.example/api/polish", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(value),
  });
beforeEach(() => resetRateLimits());
afterEach(() => vi.restoreAllMocks());

it("线上生成和润色复用模型服务，传入当前草稿并剔除内部字段", async () => {
  const calls: any[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    calls.push(JSON.parse(String(init?.body)));
    return Response.json({
      choices: [
        { message: { content: "虚拟同学家长您好！\n🔢 数学：已完成订正。" } },
      ],
    });
  });
  const generated = await handleSiteApi(req(), env);
  expect(generated.status).toBe(200);
  expect((await generated.json()).model).toBe("qwen-flash");
  const polished = await handleSiteApi(
    req({ ...body(), operation: "polish" }),
    env,
  );
  expect(polished.status).toBe(200);
  expect(JSON.parse(calls[0].messages[1].content).draft).toBeUndefined();
  expect(JSON.parse(calls[1].messages[1].content).draft).toBe("老师手改的原文");
  expect(JSON.stringify(calls)).not.toMatch(/score|evaluatorId|private/);
});

it("主模型限流后使用备用一次，认证失败不再调用", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("", { status: 429 }))
    .mockResolvedValueOnce(
      Response.json({
        choices: [
          { message: { content: "虚拟同学家长您好！\n🔢 数学：已完成订正。" } },
        ],
      }),
    );
  expect((await (await handleSiteApi(req(), env)).json()).model).toBe(
    "qwen-plus",
  );
  expect(fetchMock).toHaveBeenCalledTimes(2);
  fetchMock
    .mockReset()
    .mockResolvedValue(new Response("sensitive upstream", { status: 401 }));
  const failed = await handleSiteApi(req(), env);
  expect(failed.status).toBe(200);
  const fallback = await failed.json();
  expect(fallback.source).toBe("template");
  expect(fallback.reason).toBe("MODEL_AUTH_ERROR");
  expect(fallback.text).toContain("家长您好");
  expect(JSON.stringify(fallback)).not.toContain("test-secret");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("缺少配置、错误输入、跨站与过大请求都不调用模型", async () => {
  const mock = vi.spyOn(globalThis, "fetch");
  expect((await handleSiteApi(req(), {})).status).toBe(503);
  expect((await handleSiteApi(req({}), env)).status).toBe(400);
  expect(
    (await handleSiteApi(req(body(), { Origin: "https://evil.example" }), env))
      .status,
  ).toBe(403);
  expect(
    (await handleSiteApi(req({ ...body(), padding: "x".repeat(25000) }), env))
      .status,
  ).toBe(413);
  expect(mock).not.toHaveBeenCalled();
});

it("配置状态不泄露密钥，不宣称模型已实测可用", async () => {
  const status = await handleSiteApi(
    new Request("https://desk.example/api/ai/status"),
    env,
  );
  const result = await status.json();
  expect(result).toEqual({ configured: true });
  expect(JSON.stringify(result)).not.toContain("test-secret");
  expect(JSON.stringify(result)).not.toMatch(/qwen|model/i);
  expect(
    (
      await handleSiteApi(
        new Request("https://desk.example/api/internal/session"),
        env,
      )
    ).status,
  ).toBe(503);
});

it("同一 IP 每分钟最多 10 次，第 11 次返回 429，不同 IP 分开计数", async () => {
  const call = (path: string, ip: string, header = "CF-Connecting-IP") =>
    handleSiteApi(
      new Request(`https://desk.example${path}`, {
        method: "POST",
        headers: { [header]: ip, "Content-Type": "application/json" },
        body: "{}",
      }),
      {},
    );
  const polish = [];
  for (let i = 0; i < 11; i++) polish.push((await call("/api/polish", "203.0.113.8")).status);
  expect(polish.slice(0, 10).every((status) => status !== 429)).toBe(true);
  expect(polish[10]).toBe(429);
  expect((await call("/api/polish", "203.0.113.9")).status).not.toBe(429);
  const weekly = [];
  for (let i = 0; i < 11; i++)
    weekly.push(
      (await call("/api/site-weekly", `198.51.100.${i}`, "X-Forwarded-For")).status,
    );
  expect(weekly[10]).toBe(429);
  expect(
    (await call("/api/site-weekly", "203.0.113.77", "X-Forwarded-For")).status,
  ).toBe(429);
  expect((await call("/api/polish", "198.51.100.20")).status).not.toBe(429);
  expect((await call("/api/polish", "198.51.100.21")).status).not.toBe(429);
  const limited = await call("/api/polish", "203.0.113.8");
  expect(limited.status).toBe(429);
  expect(await limited.json()).toMatchObject({ code: "RATE_LIMITED" });
  expect(JSON.stringify(await (await handleSiteApi(new Request("https://desk.example/api/ai/status"), env)).json())).not.toMatch(/qwen/);
});
