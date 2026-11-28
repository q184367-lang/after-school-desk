/**
 * Voice-to-text abstraction layer.
 * Uses browser Web Speech API immediately when available, and reserves a clean
 * `/api/transcribe` ASR hook so Whisper / DashScope Paraformer can be plugged in
 * later without changing UI components.
 */

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: {
    resultIndex: number;
    results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
  }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isVoiceSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

/**
 * Merges a newly dictated voice snippet onto an existing text field cleanly.
 */
export function appendVoiceTranscript(existing: string, spoken: string): string {
  const cleanSpoken = spoken.trim();
  if (!cleanSpoken) return existing;
  const trimmed = existing.trim();
  if (!trimmed) return cleanSpoken;
  const needsSep = !/[，,。！？!?;；\n]$/.test(trimmed);
  return `${trimmed}${needsSep ? "，" : ""}${cleanSpoken}`;
}

export interface VoiceSessionHandlers {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}

export function startVoiceRecognition(
  handlers: VoiceSessionHandlers,
  ctor: SpeechCtor | null = getSpeechRecognitionCtor(),
): { stop: () => void } | null {
  if (!ctor) {
    handlers.onError(
      "当前浏览器不支持原生语音听写，可直接使用手机输入法语音，或后续接入 ASR API",
    );
    return null;
  }

  let recognition: SpeechRecognitionLike;
  try {
    recognition = new ctor();
  } catch {
    handlers.onError("无法启动麦克风语音识别，请检查浏览器权限");
    return null;
  }

  recognition.lang = "zh-CN";
  recognition.continuous = false;
  recognition.interimResults = true;

  let committed = "";

  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const item = event.results[i];
      const text = item?.[0]?.transcript || "";
      if (item?.isFinal) {
        committed += text;
      } else {
        interim += text;
      }
    }
    if (interim) handlers.onInterim?.(interim);
    if (committed.trim()) {
      handlers.onFinal(committed.trim());
      committed = "";
    }
  };

  recognition.onerror = (event) => {
    const code = event?.error || "";
    if (code === "not-allowed" || code === "service-not-allowed") {
      handlers.onError("麦克风权限未开启，请在浏览器地址栏允许麦克风访问");
    } else if (code === "no-speech") {
      handlers.onError("没有检测到说话声音，请靠近麦克风重试");
    } else if (code !== "aborted") {
      handlers.onError("语音识别暂不可用，可改用系统输入法语音或后续接入 ASR API");
    }
  };

  recognition.onend = () => {
    handlers.onEnd();
  };

  try {
    recognition.start();
  } catch {
    handlers.onError("启动录音失败，请重试");
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors if already ended.
      }
    },
  };
}
