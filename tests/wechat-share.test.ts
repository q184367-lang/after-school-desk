import { describe, expect, it, vi } from "vitest";
import { forwardToWeChat } from "../src/wechat-share";

describe("forwardToWeChat", () => {
  it("手机端优先调用系统分享，并同时复制到剪贴板兜底", async () => {
    const writeClipboard = vi.fn(async () => {});
    const nativeShare = vi.fn(async () => {});
    const openWeChatUrl = vi.fn();

    const result = await forwardToWeChat("小满家长您好，今天作业已完成。", {
      writeClipboard,
      nativeShare,
      isMobile: true,
      openWeChatUrl,
    });

    expect(result).toEqual({ outcome: "shared", copied: true });
    expect(writeClipboard).toHaveBeenCalledWith("小满家长您好，今天作业已完成。");
    expect(nativeShare).toHaveBeenCalledWith({ text: "小满家长您好，今天作业已完成。" });
    expect(openWeChatUrl).not.toHaveBeenCalled();
  });

  it("手机端用户取消系统分享时返回 cancelled 且不强行跳转协议", async () => {
    const abort = new Error("User cancelled");
    abort.name = "AbortError";
    const openWeChatUrl = vi.fn();

    const result = await forwardToWeChat("测试文案", {
      writeClipboard: async () => {},
      nativeShare: async () => {
        throw abort;
      },
      isMobile: true,
      openWeChatUrl,
    });

    expect(result).toEqual({ outcome: "cancelled", copied: true });
    expect(openWeChatUrl).not.toHaveBeenCalled();
  });

  it("电脑端复制文案并尝试唤起 weixin:// 协议", async () => {
    const writeClipboard = vi.fn(async () => {});
    const nativeShare = vi.fn(async () => {});
    const openWeChatUrl = vi.fn();

    const result = await forwardToWeChat("桌面测试文案", {
      writeClipboard,
      nativeShare,
      isMobile: false,
      openWeChatUrl,
    });

    expect(result).toEqual({ outcome: "opened_wechat", copied: true });
    expect(writeClipboard).toHaveBeenCalledWith("桌面测试文案");
    expect(nativeShare).not.toHaveBeenCalled();
    expect(openWeChatUrl).toHaveBeenCalledTimes(1);
  });

  it("剪贴板失败时返回 failed 且不误报成功", async () => {
    const result = await forwardToWeChat("文案", {
      writeClipboard: async () => {
        throw new Error("denied");
      },
      isMobile: false,
      openWeChatUrl: () => {},
    });

    expect(result).toEqual({ outcome: "failed", copied: false });
  });
});
