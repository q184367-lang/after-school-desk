import { describe, expect, it, vi } from "vitest";
import {
  appendVoiceTranscript,
  startVoiceRecognition,
  type SpeechRecognitionLike,
} from "../src/voice-input";

describe("语音输入模块 voice-input", () => {
  it("将语音转写文本自然拼接到已有观察后面", () => {
    expect(appendVoiceTranscript("", "单词听写正确率较高")).toBe(
      "单词听写正确率较高",
    );
    expect(appendVoiceTranscript("第3题漏看条件", "提醒后已订正")).toBe(
      "第3题漏看条件，提醒后已订正",
    );
    expect(appendVoiceTranscript("第3题漏看条件。", "提醒后已订正")).toBe(
      "第3题漏看条件。提醒后已订正",
    );
  });

  it("浏览器不支持 SpeechRecognition 时给出明确提示且不崩溃", () => {
    const onError = vi.fn();
    const session = startVoiceRecognition(
      {
        onFinal: vi.fn(),
        onError,
        onEnd: vi.fn(),
      },
      null,
    );
    expect(session).toBeNull();
    expect(onError).toHaveBeenCalledWith(
      expect.stringContaining("ASR API"),
    );
  });

  it("支持 SpeechRecognition 时能接收临时结果与最终结果并正常停止", () => {
    let instance!: SpeechRecognitionLike;
    class FakeRecognition implements SpeechRecognitionLike {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult: SpeechRecognitionLike["onresult"] = null;
      onerror: SpeechRecognitionLike["onerror"] = null;
      onend: SpeechRecognitionLike["onend"] = null;
      start = vi.fn();
      stop = vi.fn(() => {
        this.onend?.();
      });
      constructor() {
        instance = this;
      }
    }

    const onInterim = vi.fn();
    const onFinal = vi.fn();
    const onEnd = vi.fn();
    const session = startVoiceRecognition(
      { onInterim, onFinal, onError: vi.fn(), onEnd },
      FakeRecognition,
    );

    expect(session).not.toBeNull();
    expect(instance.lang).toBe("zh-CN");
    expect(instance.start).toHaveBeenCalledTimes(1);

    instance.onresult?.({
      resultIndex: 0,
      results: [
        Object.assign([{ transcript: "第三单元课文" }], { isFinal: false }),
      ],
    });
    expect(onInterim).toHaveBeenCalledWith("第三单元课文");

    instance.onresult?.({
      resultIndex: 0,
      results: [
        Object.assign([{ transcript: "第三单元课文还需跟读一遍。" }], {
          isFinal: true,
        }),
      ],
    });
    expect(onFinal).toHaveBeenCalledWith("第三单元课文还需跟读一遍。");

    session!.stop();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
