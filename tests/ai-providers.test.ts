import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error JavaScript service boundary
import { createApp } from "../server/index.mjs";
// @ts-expect-error JavaScript service boundary
import { handleSiteApi } from "../server/site-api.mjs";
// @ts-expect-error JavaScript service boundary
import { resetRateLimits } from "../server/rate-limit.mjs";
// @ts-expect-error JavaScript service boundary
import { isAllowedUpstreamUrl, resolveUpstreamEndpoint } from "../server/custom-ai.mjs";

beforeEach(() => {
  resetRateLimits();
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const key of [
    "AI_ACCESS_TOKEN",
    "AI_API_KEY",
    "AI_BASE_URL",
    "AI_MODEL",
    "AI_BACKUP_MODEL",
    "AI_API_TYPE",
    "ALLOWED_AI_ENDPOINTS",
  ]) {
    delete process.env[key];
  }
});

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

describe("阶段 1 服务端（AI-02 ~ AI-04）：鉴权白名单、统一协议事实校验与状态一致性", () => {
  it("AI-03：未配置口令、未认证、未登记端点与内网地址在发起上游调用前即被拒绝", async () => {
    expect(isAllowedUpstreamUrl("https://api.deepseek.com/v1")).toBe(true);
    expect(isAllowedUpstreamUrl("http://api.deepseek.com/v1")).toBe(false);
    expect(isAllowedUpstreamUrl("https://127.0.0.1/v1")).toBe(false);
    expect(isAllowedUpstreamUrl("https://192.168.1.3/v1")).toBe(false);
    expect(resolveUpstreamEndpoint("anthropic", "https://api.anthropic.com")).toBe(
      "https://api.anthropic.com/v1/messages",
    );

    const originalFetch = globalThis.fetch;
    let upstreamCalls = 0;
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const target = String(input);
      if (target.startsWith("http://127.0.0.1:")) {
        return originalFetch(input, init);
      }
      upstreamCalls += 1;
      return Response.json({ choices: [{ message: { content: "连接成功" } }] });
    });

    await withServer(async (url) => {
      const noAuthEnv = await originalFetch(`${url}/api/ai/provider/connect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId: "deepseek",
          apiModel: "deepseek-chat",
          apiKey: "sk-test",
        }),
      });
      expect(noAuthEnv.status).toBe(503);
      expect(upstreamCalls).toBe(0);

      process.env.AI_ACCESS_TOKEN = "teacher-secret-token";
      const unauth = await originalFetch(`${url}/api/ai/provider/connect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId: "deepseek",
          apiModel: "deepseek-chat",
          apiKey: "sk-test",
        }),
      });
      expect(unauth.status).toBe(401);
      expect(upstreamCalls).toBe(0);

      const tampered = await originalFetch(`${url}/api/ai/provider/connect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer teacher-secret-token",
        },
        body: JSON.stringify({
          providerId: "deepseek",
          apiBase: "https://evil.example.com/v1",
          apiModel: "deepseek-chat",
          apiKey: "sk-test",
        }),
      });
      expect(tampered.status).toBe(400);
      expect((await tampered.json()).code).toBe("UNREGISTERED_ENDPOINT");
      expect(upstreamCalls).toBe(0);

      const unregisteredCustom = await originalFetch(`${url}/api/ai/provider/connect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer teacher-secret-token",
        },
        body: JSON.stringify({
          providerId: "custom",
          apiBase: "https://unregistered.example.com/v1",
          apiModel: "my-model",
          apiKey: "sk-test",
        }),
      });
      expect(unregisteredCustom.status).toBe(400);
      expect(upstreamCalls).toBe(0);

      expect(
        (
          await originalFetch(`${url}/api/ai/custom-test`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await originalFetch(`${url}/api/ai/custom-daily`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          })
        ).status,
      ).toBe(404);
    });

    spy.mockRestore();
  });

  it("AI-02 & AI-04：OpenAI 与 Anthropic 均统一走服务端事实校验，矛盾事实降级模板且保护手改稿", async () => {
    process.env.AI_ACCESS_TOKEN = "teacher-secret-token";
    const originalFetch = globalThis.fetch;
    let mode: "contradict" | "empty" | "valid_anthropic" = "contradict";
    const seenRedirects: string[] = [];

    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const target = String(input);
      if (target.startsWith("http://127.0.0.1:")) {
        return originalFetch(input, init);
      }
      if (init?.redirect) seenRedirects.push(init.redirect);
      const parsedBody = JSON.parse(String(init?.body || "{}"));
      const isConnectProbe =
        parsedBody?.messages?.[0]?.content === "只回复四个字：连接成功";

      if (target === "https://api.deepseek.com/v1/chat/completions") {
        if (isConnectProbe) {
          return Response.json({ choices: [{ message: { content: "连接成功" } }] });
        }
        if (mode === "contradict") {
          return Response.json({
            choices: [
              {
                message: {
                  content:
                    "虚拟同学家长您好！今天数学作业全部完成，正确率100%，非常出色。",
                },
              },
            ],
          });
        }
        return Response.json({ choices: [{ message: { content: "" } }] });
      }

      if (target === "https://api.anthropic.com/v1/messages") {
        if (isConnectProbe) {
          return Response.json({ content: [{ type: "text", text: "连接成功" }] });
        }
        if (mode === "contradict") {
          return Response.json({
            content: [
              {
                type: "text",
                text: "虚拟同学家长您好！今天数学作业全部完成，正确率100%。",
              },
            ],
          });
        }
        if (mode === "empty") {
          return Response.json({ content: [{ type: "text", text: "" }] });
        }
        return Response.json({
          content: [
            {
              type: "text",
              text: "虚拟同学家长您好！今天数学作业未完成，作业留在学校，回家后请再核对补做。",
            },
          ],
        });
      }

      return originalFetch(input, init);
    });

    await withServer(async (url) => {
      const authHeaders = {
        "Content-Type": "application/json",
        Authorization: "Bearer teacher-secret-token",
      };

      const connectOpenAI = await originalFetch(`${url}/api/ai/provider/connect`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          providerId: "deepseek",
          apiModel: "deepseek-chat",
          apiKey: "sk-live-deepseek-secret",
        }),
      });
      const connectOpenAiText = await connectOpenAI.text();
      expect(connectOpenAI.status).toBe(200);
      expect(connectOpenAiText).not.toContain("sk-live-deepseek-secret");
      expect(JSON.parse(connectOpenAiText)).toMatchObject({
        ok: true,
        providerId: "deepseek",
        providerLabel: "DeepSeek",
        apiModel: "deepseek-chat",
      });

      const statusRes = await originalFetch(`${url}/api/ai/provider/status`, {
        headers: { Authorization: "Bearer teacher-secret-token" },
      });
      const statusText = await statusRes.text();
      expect(statusText).not.toContain("sk-live-deepseek-secret");
      expect(JSON.parse(statusText)).toMatchObject({
        state: "verified",
        mode: "custom",
        providerLabel: "DeepSeek",
        apiModel: "deepseek-chat",
      });

      mode = "contradict";
      const openAiContradict = await originalFetch(`${url}/api/polish`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          name: "虚拟同学",
          feedback: {
            date: "2026-11-29",
            record: {
              homework: "未核实",
              subjectChecks: {
                math: { homeworkStatus: "作业留在学校" },
              },
            },
          },
          operation: "generate",
          style: "自然亲切",
          emoji: false,
        }),
      });
      const openAiContradictBody = await openAiContradict.json();
      expect(openAiContradictBody.source).toBe("template");
      expect(openAiContradictBody.fallback).toBe(true);
      expect(openAiContradictBody.text).not.toContain("正确率100%");

      const connectClaude = await originalFetch(`${url}/api/ai/provider/connect`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          providerId: "claude",
          apiModel: "claude-sonnet-4-20250514",
          apiKey: "sk-ant-secret-key",
        }),
      });
      expect(connectClaude.status).toBe(200);
      expect((await connectClaude.json()).ok).toBe(true);

      mode = "contradict";
      const claudeContradict = await originalFetch(`${url}/api/polish`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          name: "虚拟同学",
          feedback: {
            date: "2026-11-29",
            record: {
              homework: "未核实",
              subjectChecks: {
                math: { homeworkStatus: "作业留在学校" },
              },
            },
          },
          operation: "generate",
          style: "自然亲切",
          emoji: false,
        }),
      });
      const claudeContradictBody = await claudeContradict.json();
      expect(claudeContradictBody.source).toBe("template");
      expect(claudeContradictBody.fallback).toBe(true);
      expect(claudeContradictBody.text).not.toContain("正确率100%");

      mode = "empty";
      const claudePolishEmpty = await originalFetch(`${url}/api/polish`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          name: "虚拟同学",
          feedback: {
            date: "2026-11-29",
            record: { homework: "未完成", event: "数学作业留在学校" },
            text: "老师手改原稿：数学作业留在学校，请今晚确认。",
          },
          operation: "polish",
          style: "自然亲切",
          emoji: false,
        }),
      });
      const claudePolishBody = await claudePolishEmpty.json();
      expect(claudePolishBody.fallback).toBe(true);
      expect(claudePolishBody.text).toBe(
        "老师手改原稿：数学作业留在学校，请今晚确认。",
      );

      mode = "valid_anthropic";
      const claudeValid = await originalFetch(`${url}/api/polish`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          name: "虚拟同学",
          feedback: {
            date: "2026-11-29",
            record: { homework: "未完成", event: "数学作业留在学校" },
          },
          operation: "generate",
          style: "自然亲切",
          emoji: false,
        }),
      });
      const claudeValidBody = await claudeValid.json();
      expect(claudeValidBody.source).toBe("ai");
      expect(claudeValidBody.providerLabel).toBe("Claude");
      expect(claudeValidBody.model).toBe("claude-sonnet-4-20250514");

      expect(seenRedirects.length).toBeGreaterThan(0);
      expect(seenRedirects.every((r) => r === "error")).toBe(true);

      const disc = await originalFetch(`${url}/api/ai/provider/disconnect`, {
        method: "POST",
        headers: { Authorization: "Bearer teacher-secret-token" },
      });
      expect(disc.status).toBe(200);
      const afterDiscStatus = await (
        await originalFetch(`${url}/api/ai/provider/status`)
      ).json();
      expect(afterDiscStatus.state).toBe("unconfigured");
    });

    spy.mockRestore();
  });

  it("AI-02：Sites Worker 返回 customEnabled=false，不提供未鉴权自定义代理", async () => {
    const res = await handleSiteApi(
      new Request("https://example.workers.dev/api/ai/provider/status"),
      {},
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      state: "unconfigured",
      mode: "none",
      customEnabled: false,
      allowedProviders: [],
    });
  });
});
