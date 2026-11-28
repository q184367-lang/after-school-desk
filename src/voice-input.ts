/**
 * Stage 3 Voice-to-text & /api/transcribe client layer.
 *
 * Guarantees:
 * - Uses browser Web Speech API immediately when available.
 * - Guards every live or async transcription callback by `contextKey`
 *   (student + date/lesson + record version): late results arriving after the
 *   teacher switches students, dates, lessons, or edits the record are silently
 *   discarded so transcripts never leak into the wrong student or stale record.
 * - Provides `requestTranscribeAudio` for `/api/transcribe` (auth, limits, no-store).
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
  /** Captured context key (e.g. studentId:date:version) when session starts. */
  contextKey?: string;
  /** Returns the current live context key; if changed, late callbacks are discarded. */
  getCurrentContextKey?: () => string;
  onStaleDrop?: () => void;
}

export function startVoiceRecognition(
  handlers: VoiceSessionHandlers,
  ctor: SpeechCtor | null = getSpeechRecognitionCtor(),
): { stop: () => void; abort: () => void } | null {
  if (!ctor) {
    handlers.onError(
      "当前浏览器不支持原生语音听写，可直接使用手机输入法语音、文字速记拆科或后续接入 ASR API",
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
  let disposed = false;
  const startedKey = handlers.contextKey;
  const isStale = () =>
    disposed ||
    (startedKey !== undefined &&
      handlers.getCurrentContextKey !== undefined &&
      handlers.getCurrentContextKey() !== startedKey);

  recognition.onresult = (event) => {
    if (isStale()) {
      handlers.onStaleDrop?.();
      return;
    }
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
      if (isStale()) {
        handlers.onStaleDrop?.();
        return;
      }
      handlers.onFinal(committed.trim());
      committed = "";
    }
  };

  recognition.onerror = (event) => {
    if (isStale()) return;
    const code = event?.error || "";
    if (code === "not-allowed" || code === "service-not-allowed") {
      handlers.onError("麦克风权限未开启，请在浏览器地址栏允许麦克风访问");
    } else if (code === "no-speech") {
      handlers.onError("没有检测到说话声音，请靠近麦克风重试");
    } else if (code !== "aborted") {
      handlers.onError("语音识别暂不可用，可改用系统输入法语音或文字拆科");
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
    abort: () => {
      disposed = true;
      try {
        recognition.abort ? recognition.abort() : recognition.stop();
      } catch {
        // Ignore abort errors if already ended.
      }
    },
  };
}

export interface TranscribeRequestPayload {
  mimeType: string;
  audioBase64: string;
  durationMs?: number;
  contextKey: string;
}

export interface TranscribeResponse {
  text?: string;
  discarded?: boolean;
  stored?: boolean;
  code?: string;
  error?: string;
}

/**
 * Posts an audio clip to `/api/transcribe` (auth + size/duration caps + no-store)
 * and discards late responses if `getCurrentContextKey()` no longer matches `payload.contextKey`.
 */
export async function requestTranscribeAudio(
  payload: TranscribeRequestPayload,
  getCurrentContextKey: () => string,
  signal?: AbortSignal,
  token = "",
): Promise<TranscribeResponse> {
  const response = await fetch("/api/transcribe", {
    method: "POST",
    redirect: "manual",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (getCurrentContextKey() !== payload.contextKey) {
    return { discarded: true, stored: false };
  }

  const data = await response.json().catch(() => null);
  if (getCurrentContextKey() !== payload.contextKey) {
    return { discarded: true, stored: false };
  }

  if (!response.ok) {
    return {
      stored: false,
      code: data?.code || `HTTP_${response.status}`,
      error: data?.error || "语音转写服务暂不可用，音频未保存",
    };
  }

  return {
    text: typeof data?.text === "string" ? data.text.trim() : "",
    stored: false,
  };
}
