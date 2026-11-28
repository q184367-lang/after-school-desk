import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { startVoiceRecognition } from "../voice-input";

export interface VoiceMicButtonProps {
  label: string;
  disabled?: boolean;
  compact?: boolean;
  showHint?: boolean;
  onTranscript: (text: string) => void;
  onNotify?: (message: string) => void;
}

export function VoiceMicButton({
  label,
  disabled,
  compact = false,
  showHint = false,
  onTranscript,
  onNotify,
}: VoiceMicButtonProps) {
  const [recording, setRecording] = useState(false);
  const [interim, setInterim] = useState("");
  const sessionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(
    () => () => {
      sessionRef.current?.stop();
      sessionRef.current = null;
    },
    [],
  );

  const toggle = () => {
    if (disabled) return;
    if (recording) {
      sessionRef.current?.stop();
      sessionRef.current = null;
      setRecording(false);
      setInterim("");
      return;
    }
    const session = startVoiceRecognition({
      onInterim: (text) => setInterim(text),
      onFinal: (text) => {
        onTranscript(text);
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
    <div className={`voice-mic-wrap ${recording ? "is-recording" : ""}`}>
      {showHint && (
        <span className="voice-mic-hint">
          <span className="voice-wave" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          {recording
            ? interim
              ? `听写中：${interim}`
              : "正在听写，说完自动填入…"
            : "语音转文字 · 可接 ASR API"}
        </span>
      )}
      <button
        type="button"
        className={`voice-mic-btn ${compact ? "is-compact" : ""} ${recording ? "is-recording" : ""}`}
        aria-label={recording ? `停止${label}` : label}
        aria-pressed={recording}
        title={recording ? "点击停止录音" : `${label}（可后续接 ASR API 提升准确度）`}
        disabled={disabled}
        onClick={toggle}
      >
        {recording ? <Square size={14} /> : <Mic size={15} />}
        {!compact && <span>{recording ? "停止录音" : "开始录音"}</span>}
      </button>
    </div>
  );
}
