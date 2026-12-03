import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";

export interface VoiceMicButtonProps {
  label: string;
  disabled?: boolean;
  compact?: boolean;
  showHint?: boolean;
  /** Optional explicit textarea/input id to focus for local IME voice dictation. */
  targetId?: string;
  /** Context version key (student + date/lesson + record version) to reset state on switch. */
  contextKey?: string;
  onTranscript?: (text: string) => void;
  onNotify?: (message: string) => void;
}

export function getImeDictationGuide(): string {
  if (typeof navigator === "undefined") {
    return "已聚焦 · 请用输入法语音键说话";
  }
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod|Android|Mobile|MicroMessenger/i.test(ua)) {
    return "已聚焦 · 点手机键盘 🎤 语音说话";
  }
  if (/Macintosh|Mac OS X/i.test(ua)) {
    return "已聚焦 · 连按 Fn 或用输入法语音说话";
  }
  return "已聚焦 · 按 Win+H 或用输入法语音说话";
}

export function VoiceMicButton({
  label,
  disabled,
  compact = false,
  showHint = false,
  targetId,
  contextKey = "",
  onNotify,
}: VoiceMicButtonProps) {
  const [imeActive, setImeActive] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const blurCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    blurCleanupRef.current?.();
    blurCleanupRef.current = null;
    setImeActive(false);
  }, [contextKey]);

  useEffect(() => {
    return () => {
      blurCleanupRef.current?.();
      blurCleanupRef.current = null;
    };
  }, []);

  const findTargetInput = (): HTMLTextAreaElement | HTMLInputElement | null => {
    if (targetId && typeof document !== "undefined") {
      const el = document.getElementById(targetId);
      if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
        return el;
      }
    }
    const container = wrapRef.current?.closest(
      ".quick-voice-card, .subject-note-label, .tutoring-field-group, .voice-textarea-wrap, .observation-input",
    );
    const found = container?.querySelector("textarea, input");
    if (found instanceof HTMLTextAreaElement || found instanceof HTMLInputElement) {
      return found;
    }
    return null;
  };

  const triggerLocalIme = () => {
    if (disabled) return;
    blurCleanupRef.current?.();
    blurCleanupRef.current = null;
    const target = findTargetInput();
    if (target) {
      target.focus();
      const len = target.value.length;
      try {
        target.setSelectionRange(len, len);
      } catch {
        /* ignore on unsupported input types */
      }
      if (typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      const onBlur = () => {
        setImeActive(false);
        blurCleanupRef.current = null;
      };
      target.addEventListener("blur", onBlur, { once: true });
      blurCleanupRef.current = () => target.removeEventListener("blur", onBlur);
    }
    setImeActive(true);
    onNotify?.(getImeDictationGuide());
  };

  return (
    <div
      ref={wrapRef}
      className={`voice-mic-wrap ${imeActive ? "is-ime-ready" : ""}`}
    >
      {(showHint || imeActive) && (
        <span className="voice-mic-hint" role={imeActive ? "status" : undefined}>
          {imeActive ? getImeDictationGuide() : "手机点键盘🎤 / 电脑 Win+H"}
        </span>
      )}
      <button
        type="button"
        className={`voice-mic-btn voice-ime-btn ${compact ? "is-compact" : ""} ${imeActive ? "is-ime-active" : ""}`}
        aria-label={`本地输入法${label}`}
        aria-pressed={imeActive}
        title="聚焦输入框，直接用手机输入法语音键或电脑 Win+H 说话"
        disabled={disabled}
        onClick={triggerLocalIme}
      >
        <Mic size={15} aria-hidden="true" />
        {!compact && <span>输入法语音</span>}
      </button>
    </div>
  );
}
