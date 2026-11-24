export type WeChatShareOutcome =
  | "shared"
  | "cancelled"
  | "opened_wechat"
  | "copied_only"
  | "failed";

export interface WeChatShareResult {
  outcome: WeChatShareOutcome;
  copied: boolean;
}

export interface WeChatShareDeps {
  writeClipboard?: (text: string) => Promise<void>;
  nativeShare?: (data: ShareData) => Promise<void>;
  isMobile?: boolean;
  openWeChatUrl?: () => void;
}

function detectMobile() {
  if (typeof navigator === "undefined") return false;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) return true;
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches
  );
}

function launchWeChatProtocol() {
  if (typeof document === "undefined") return;
  const link = document.createElement("a");
  link.href = "weixin://";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function forwardToWeChat(
  text: string,
  deps: WeChatShareDeps = {},
): Promise<WeChatShareResult> {
  const writeClipboard =
    deps.writeClipboard ??
    (typeof navigator !== "undefined" && navigator.clipboard?.writeText
      ? (value: string) => navigator.clipboard.writeText(value)
      : undefined);

  let copied = false;
  if (writeClipboard) {
    try {
      await writeClipboard(text);
      copied = true;
    } catch {
      copied = false;
    }
  }

  const mobile = deps.isMobile ?? detectMobile();
  const nativeShare =
    deps.nativeShare ??
    (typeof navigator !== "undefined" && typeof navigator.share === "function"
      ? (data: ShareData) => navigator.share(data)
      : undefined);

  if (mobile && nativeShare) {
    try {
      await nativeShare({ text });
      return { outcome: "shared", copied };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return { outcome: "cancelled", copied };
      }
    }
  }

  const openWeChat = deps.openWeChatUrl ?? launchWeChatProtocol;
  try {
    openWeChat();
    return { outcome: copied ? "opened_wechat" : "failed", copied };
  } catch {
    return { outcome: copied ? "copied_only" : "failed", copied };
  }
}
