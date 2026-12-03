import { useEffect, useRef, useState } from "react";
import { Keyboard, Mic, Square } from "lucide-react";
import { isVoiceSupported, startVoiceRecognition } from "../voice-input";

export interface VoiceMicButtonProps {
  label: string;
  disabled?: boolean;
  compact?: boolean;
  showHint?: boolean;
  /** Optional explicit textarea/input id to focus for local IME voice dictation. */
  targetId?: string;
  /** Context version key (student + date/lesson + record version) to drop late results. */
  contextKey?: string;
  onTranscript: (text: string) => void;
  onNotify?: (message: string) => void;
}

export function getImeDictationGuide(): string {
  if (typeof navigator === "undefined") {
    return "已聚焦输入框 · 请使用本机输入法语音键说话";
  }
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod|Android|Mobile|MicroMessenger/i.test(ua)) {
    return "键盘已就绪 · 请直接点输入法键盘上的 🎤 语音键说话（支持微信/搜狗/讯飞/系统输入法）";
  }
  if (/Macintosh|Mac OS X/i.test(ua)) {
    return "已聚焦输入框 · 连按两下 Fn / 听写键，或使用搜狗/微信输入法语音说话";
  }
  return "已聚焦输入框 · 按 Win + H 开启系统语音，或直接用搜狗/微信/讯飞输入法语音";
}

export function VoiceMicButton({
  label,
  disabled,
  compact = false,
  showHint = false,
  targetId,
  contextKey = "",
  onTranscript,
  onNotify,
}: VoiceMicButtonProps) {
  const [imeActive, setImeActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [interim, setInterim] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const latestContextRef = useRef(contextKey);
  latestContextRef.current = contextKey;

  const browserMicSupported = isVoiceSupported();

  // Abort any active dictation whenever student / date / lesson / record version changes
  useEffect(() => {
    setImeActive(false);
    if (sessionRef.current) {
      sessionRef.current.abort();
      sessionRef.current = null;
      setRecording(false);
      setInterim("");
    }
  }, [contextKey]);

  useEffect(
    () => () => {
      sessionRef.current?.abort();
      sessionRef.current = null;
    },
    [],
  );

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
    if (recording) {
      sessionRef.current?.stop();
      sessionRef.current = null;
      setRecording(false);
      setInterim("");
    }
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
        target.removeEventListener("blur", onBlur);
      };
      target.addEventListener("blur", onBlur);
    }
    setImeActive(true);
    onNotify?.(getImeDictationGuide());
  };

  const toggleBrowserMic = () => {
    if (disabled) return;
    setImeActive(false);
    if (recording) {
      sessionRef.current?.stop();
      sessionRef.current = null;
      setRecording(false);
      setInterim("");
      return;
    }
    const capturedKey = latestContextRef.current;
    const session = startVoiceRecognition({
      contextKey: capturedKey,
      getCurrentContextKey: () => latestContextRef.current,
      onInterim: (text) => setInterim(text),
      onFinal: (text) => {
        onTranscript(text);
        setInterim("");
      },
      onStaleDrop: () => {
        setRecording(false);
        setInterim("");
      },
      onError: (msg) => {
        setRecording(false);
        setInterim("");
        onNotify?.(msg);
      },
      onEnd: () => {
        sessionRef.current = null;
        setRecording(false);
        setInterim("");
      },
    });
    if (session) {
      sessionRef.current = session;
      setRecording(true);
    }
  };

  return (
    <div
      ref={wrapRef}
      className={`voice-mic-wrap ${recording ? "is-recording" : ""} ${imeActive ? "is-ime-ready" : ""}`}
    >
      {(showHint || imeActive || recording) && (
        <span className="voice-mic-hint" role={imeActive || recording ? "status" : undefined}>
          {recording && (
            <span className="voice-wave" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
          )}
          {recording
            ? interim
              ? `听写中：${interim}`
              : "正在听写，说完自动填入…"
            : imeActive
              ? getImeDictationGuide()
              : "支持本机输入法语音（手机键盘🎤 / Win+H）"}
        </span>
      )}
      <div className="voice-btn-group">
        <button
          type="button"
          className={`voice-mic-btn voice-ime-btn ${compact ? "is-compact" : ""} ${imeActive ? "is-ime-active" : ""}`}
          aria-label={`本地输入法${label}`}
          aria-pressed={imeActive}
          title="聚焦输入框，直接用手机输入法语音键或电脑 Win+H 说话"
          disabled={disabled}
          onClick={triggerLocalIme}
        >
          <Keyboard size={15} aria-hidden="true" />
          {!compact && <span>输入法语音</span>}
        </button>
        {browserMicSupported && (
          <button
            type="button"
            className={`voice-mic-btn voice-web-mic-btn is-compact ${recording ? "is-recording" : ""}`}
            aria-label={recording ? `停止${label}` : `浏览器麦克风${label}`}
            aria-pressed={recording}
            title={recording ? "点击停止网页录音" : "备选：使用浏览器内置麦克风听写"}
            disabled={disabled}
            onClick={toggleBrowserMic}
          >
            {recording ? <Square size={13} /> : <Mic size={14} />}
          </button>
        )}
      </div>
    </div>
  );
}
