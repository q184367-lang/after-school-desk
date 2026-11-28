import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AI_PROVIDERS,
  configSignature,
  isCustomAiVerified,
  resolveProviderEndpoint,
} from "../src/ai-providers";
// @ts-expect-error JavaScript service boundary
import { createApp } from "../server/index.mjs";
// @ts-expect-error JavaScript service boundary
import { resetRateLimits } from "../server/rate-limit.mjs";
// @ts-expect-error JavaScript service boundary
import { isAllowedUpstreamUrl, resolveUpstreamEndpoint } from "../server/custom-ai.mjs";

beforeEach(() => resetRateLimits());

async function withServer(fn: (url: string) => Promise<void>) {
  const app = createApp();
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  try {
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error("port");
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    server.close();
  }
}

describe("多服务商 AI 配置与连接测试", () => {
  it("内置多个常用服务商预设，正确补全 OpenAI / Anthropic 端点", () => {
    expect(AI_PROVIDERS.length).toBeGreaterThanOrEqual(10);
    expect(AI_PROVIDERS.map((p) => p.id)).toEqual(
      expect.arrayContaining(["deepseek", "tongyi", "kimi", "glm", "openai", "claude", "gemini"]),
    );
    expect(resolveProviderEndpoint("openai", "https://api.deepseek.com")).toBe(
      "https://api.deepseek.com/v1/chat/completions",
    );
    expect(resolveProviderEndpoint("openai", "https://api.deepseek.com/v1")).toBe(
      "https://api.deepseek.com/v1/chat/completions",
    );
    expect(
      resolveProviderEndpoint("openai", "https://dashscope.aliyuncs.com/compatible-mode/v1"),
    ).toBe("https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions");
    expect(resolveProviderEndpoint("anthropic", "https://api.anthropic.com")).toBe(
      "https://api.anthropic.com/v1/messages",
    );
    expect(resolveUpstreamEndpoint("anthropic", "https://api.anthropic.com/v1")).toBe(
      "https://api.anthropic.com/v1/messages",
    );
  });

  it("修改模型或 Key 后，之前的验证签名自动失效", () => {
    const base = {
      providerId: "deepseek",
      providerLabel: "DeepSeek",
      apiType: "openai" as const,
      apiBase: "https://api.deepseek.com/v1",
      apiModel: "deepseek-chat",
      apiKey: "sk-abc",
      verifiedAt: "2026-11-29T00:00:00.000Z",
    };
    const verified = { ...base, verifiedSignature: configSignature(base) };
    expect(isCustomAiVerified(verified)).toBe(true);
    expect(isCustomAiVerified({ ...verified, apiKey: "sk-changed" })).toBe(false);
    expect(isCustomAiVerified({ ...verified, apiModel: "deepseek-reasoner" })).toBe(false);
  });

  it("代理校验拒绝非 HTTPS 与内网地址，防止 SSRF", () => {
    expect(isAllowedUpstreamUrl("https://api.deepseek.com/v1")).toBe(true);
    expect(isAllowedUpstreamUrl("http://api.deepseek.com/v1")).toBe(false);
    expect(isAllowedUpstreamUrl("https://localhost/v1")).toBe(false);
    expect(isAllowedUpstreamUrl("https://127.0.0.1/v1")).toBe(false);
    expect(isAllowedUpstreamUrl("https://192.168.1.3/v1")).toBe(false);
    expect(isAllowedUpstreamUrl("https://10.0.0.1/v1")).toBe(false);
  });

  it("Express /api/ai/custom-test 支持 OpenAI 与 Anthropic 测试且不泄漏 API Key", async () => {
    const originalFetch = globalThis.fetch;
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const target = String(input);
      if (target === "https://api.deepseek.com/v1/chat/completions") {
        return Response.json({
          choices: [{ message: { content: "连接成功" } }],
        });
      }
      if (target === "https://api.anthropic.com/v1/messages") {
        return Response.json(
          { error: { message: "bad key sk-secret-999" } },
          { status: 401 },
        );
      }
      return originalFetch(input, init);
    });
    try {
      await withServer(async (url) => {
        const okRes = await originalFetch(`${url}/api/ai/custom-test`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            apiType: "openai",
            apiBase: "https://api.deepseek.com/v1",
            apiModel: "deepseek-chat",
            apiKey: "sk-test-ok",
          }),
        });
        expect(okRes.status).toBe(200);
        const okBody = await okRes.json();
        expect(okBody.ok).toBe(true);
        expect(okBody.reply).toBe("连接成功");

        const badRes = await originalFetch(`${url}/api/ai/custom-test`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            apiType: "anthropic",
            apiBase: "https://api.anthropic.com/v1",
            apiModel: "claude-sonnet-4-20250514",
            apiKey: "sk-secret-999",
          }),
        });
        const badText = await badRes.text();
        expect(badText).not.toContain("sk-secret-999");
        expect(JSON.parse(badText).ok).toBe(false);

        const ssrfRes = await originalFetch(`${url}/api/ai/custom-test`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            apiType: "openai",
            apiBase: "http://127.0.0.1:3001",
            apiModel: "test",
            apiKey: "sk-x",
          }),
        });
        expect(ssrfRes.status).toBe(400);
      });
    } finally {
      spy.mockRestore();
    }
  });
});
