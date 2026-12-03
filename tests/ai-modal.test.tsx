// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

import {
  CUSTOM_AI_STORAGE_KEY,
  readSavedProviderHint,
  saveProviderHint,
  scrubLegacyCustomAiStorage,
  type ServerAiStatus,
} from "../src/ai-providers";
import { AiConnectModal } from "../src/ui/AiConnectModal";

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("阶段 1 前端（AI-01 & AI-04）：清除旧明文密钥、切预设清输入、废弃过期测试", () => {
  it("AI-01：升级自动清除浏览器旧版明文 API Key 与签名，仅保留非敏感提示", () => {
    localStorage.setItem(
      CUSTOM_AI_STORAGE_KEY,
      JSON.stringify({
        providerId: "deepseek",
        providerLabel: "DeepSeek",
        apiType: "openai",
        apiBase: "https://api.deepseek.com/v1",
        apiModel: "deepseek-chat",
        apiKey: "sk-legacy-plaintext-secret",
        verifiedAt: "2026-11-29T00:00:00.000Z",
        verifiedSignature:
          "openai|https://api.deepseek.com/v1|deepseek-chat|sk-legacy-plaintext-secret",
      }),
    );

    expect(scrubLegacyCustomAiStorage()).toBe(true);
    const rawAfter = localStorage.getItem(CUSTOM_AI_STORAGE_KEY) || "";
    expect(rawAfter).not.toContain("sk-legacy-plaintext-secret");
    expect(rawAfter).not.toContain("verifiedSignature");
    expect(rawAfter).not.toContain("apiKey");
    expect(readSavedProviderHint()).toEqual({
      providerId: "deepseek",
      providerLabel: "DeepSeek",
      apiModel: "deepseek-chat",
    });

    expect(scrubLegacyCustomAiStorage()).toBe(false);

    saveProviderHint({
      providerId: "tongyi",
      providerLabel: "通义千问",
      apiModel: "qwen-plus",
      configId: "cfg-1",
    });
    const savedRaw = localStorage.getItem(CUSTOM_AI_STORAGE_KEY) || "";
    expect(savedRaw).not.toContain("apiKey");
    expect(savedRaw).toContain("cfg-1");
  });

  it("AI-01 & AI-04：切换服务商立即清空 API Key 输入，且关闭/切换时废弃过期测试请求", async () => {
    let resolveFetch: ((res: Response) => void) | null = null;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const status: ServerAiStatus = {
      state: "unconfigured",
      mode: "none",
      customEnabled: true,
      staticHost: false,
      authenticated: true,
      requiresToken: false,
      allowedProviders: [
        {
          id: "deepseek",
          label: "DeepSeek",
          apiType: "openai",
          baseUrl: "https://api.deepseek.com/v1",
          defaultModel: "deepseek-chat",
        },
        {
          id: "tongyi",
          label: "通义千问",
          apiType: "openai",
          baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
          defaultModel: "qwen-plus",
        },
      ],
    };

    const onRefresh = vi.fn(async () => {});
    const notify = vi.fn();
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);

    await act(async () => {
      root.render(
        createElement(AiConnectModal, {
          open: true,
          serverStatus: status,
          accessToken: "",
          onAccessTokenChange: () => {},
          onTestingChange: () => {},
          onStatusRefresh: onRefresh,
          onClose: () => {},
          notify,
        }),
      );
    });

    const keyInput = host.querySelector(
      'input[aria-label="API Key"]',
    ) as HTMLInputElement;
    const setNativeValue = (el: HTMLInputElement, val: string) => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      )!.set!;
      setter.call(el, val);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };

    await act(async () => {
      setNativeValue(keyInput, "sk-deepseek-old-key");
    });
    expect(keyInput.value).toBe("sk-deepseek-old-key");

    const testBtn = Array.from(host.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("测试并连接"),
    )!;
    await act(async () => {
      testBtn.click();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const tongyiBtn = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "通义千问",
    )!;
    await act(async () => {
      tongyiBtn.click();
    });
    expect(keyInput.value).toBe("");

    await act(async () => {
      resolveFetch?.(
        Response.json({
          ok: true,
          providerId: "deepseek",
          providerLabel: "DeepSeek",
          apiModel: "deepseek-chat",
        }),
      );
      await Promise.resolve();
    });
    expect(onRefresh).not.toHaveBeenCalled();
    expect(localStorage.getItem(CUSTOM_AI_STORAGE_KEY)).toBeNull();

    await act(async () => root.unmount());
  });
});
