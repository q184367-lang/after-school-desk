// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

import {
  clearDirectSessionProvider,
  connectDirectSessionProvider,
  DIRECT_SESSION_PROVIDERS,
  getDirectSessionProvider,
  requestDirectSessionDailyAI,
  type ServerAiStatus,
} from "../src/ai-providers";
import { AiConnectModal } from "../src/ui/AiConnectModal";
import { VoiceMicButton } from "../src/ui/VoiceMicButton";
import { formatTutoringSectionIcons } from "../src/tutoring/feedback";
import { initialTutoringData } from "../src/tutoring/domain";
import {
  mergeTutoringImport,
  parseImport,
  parseTutoringImport,
  previewTutoringImport,
} from "../src/import-data";

beforeEach(() => {
  localStorage.clear();
  clearDirectSessionProvider();
});

afterEach(() => {
  vi.restoreAllMocks();
  clearDirectSessionProvider();
  document.body.innerHTML = "";
});

describe("v2.3：纯静态会话 AI 事实校验、D-01/D-03、UI-01 焦点与本地输入法语音", () => {
  it("纯静态会话直连 AI：密钥仅驻留内存不落盘，且强制走同套前端事实校验防编造", async () => {
    let mode: "probe" | "hallucinate" | "empty_polish" = "probe";
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      expect(String(input)).toBe("https://api.deepseek.com/v1/chat/completions");
      if (mode === "probe") {
        return Response.json({ choices: [{ message: { content: "连接成功" } }] });
      }
      if (mode === "hallucinate") {
        return Response.json({
          choices: [
            {
              message: {
                content: "虚拟同学家长您好！今天数学作业全部完成，正确率100%，表现非常优秀。",
              },
            },
          ],
        });
      }
      return Response.json({ choices: [{ message: { content: "" } }] });
    });

    const connected = await connectDirectSessionProvider({
      providerId: "deepseek",
      apiModel: "deepseek-chat",
      apiKey: "sk-memory-only-secret",
    });
    expect(connected.ok).toBe(true);
    expect(getDirectSessionProvider()?.providerLabel).toBe("DeepSeek");
    // Key MUST NOT exist anywhere in localStorage
    expect(JSON.stringify(localStorage)).not.toContain("sk-memory-only-secret");

    // Hallucinated completion & 100% accuracy MUST be rejected by client-side fact-check!
    mode = "hallucinate";
    const gen = await requestDirectSessionDailyAI({
      name: "虚拟同学",
      operation: "generate",
      style: "自然亲切",
      length: "简短",
      emoji: false,
      feedback: {
        date: "2026-12-03",
        record: {
          homework: "未核实",
          subjectChecks: {
            math: { homeworkStatus: "作业留在学校" },
          },
        },
      },
    });
    expect(gen.fallback).toBe(true);
    expect(gen.reason).toBe("FACT_CHECK_REJECTED");
    expect(gen.text).not.toContain("正确率100%");
    expect(gen.text).toContain("作业留在学校");

    // Empty response on polish MUST preserve teacher's manual draft
    mode = "empty_polish";
    const polished = await requestDirectSessionDailyAI({
      name: "虚拟同学",
      operation: "polish",
      style: "自然亲切",
      length: "简短",
      emoji: false,
      feedback: {
        date: "2026-12-03",
        record: { homework: "未核实", subjectChecks: { math: { homeworkStatus: "作业留在学校" } } },
        text: "老师手改稿：今天数学作业留在学校，今晚回家确认一下。",
      },
    });
    expect(polished.fallback).toBe(true);
    expect(polished.text).toBe("老师手改稿：今天数学作业留在学校，今晚回家确认一下。");
  });

  it("D-01：家教轻分节图标仅做纯排版切换，绝不覆盖老师手改正文", () => {
    const manualAfter = "林小满第16次辅导反馈\n\n语文方面：这是老师亲自手改的评语，必须完整保留。\n\n数学：第3题验算已订正。";
    const withIcons = formatTutoringSectionIcons(manualAfter, true);
    expect(withIcons).toContain("📖 语文方面：这是老师亲自手改的评语，必须完整保留。");
    expect(withIcons).toContain("📐 数学：第3题验算已订正。");
    const stripped = formatTutoringSectionIcons(withIcons, false);
    expect(stripped).toBe(manualAfter);

    const manualBefore = "林小满第16次辅导课前提醒\n\n本节目标：老师手改的课前目标。\n\n课前准备：带错题本。";
    const beforeWithIcons = formatTutoringSectionIcons(manualBefore, true);
    expect(beforeWithIcons).toContain("📚 本节目标：老师手改的课前目标。");
    expect(beforeWithIcons).toContain("🎒 课前准备：带错题本。");
    expect(formatTutoringSectionIcons(beforeWithIcons, false)).toBe(manualBefore);
  });

  it("D-03：家教备份导入预览与冲突保护，晚托导入识别家教备份并给出引导", () => {
    const base = initialTutoringData();
    // After-school import cleanly guides user to Tutoring page instead of generic error
    expect(() => parseImport(base)).toThrow("家教工作台");

    // Tutoring backup round-trip + conflict protection
    const incoming = structuredClone(base);
    incoming.students.push({
      id: "tut-new-1",
      name: "新学员测试",
      grade: "五年级",
      subjects: ["数学"],
      totalLessons: 12,
      completedLessons: 2,
      active: true,
    });
    incoming.lessons.push({
      ...incoming.lessons[0],
      id: "lesson-new-99",
      studentId: "tut-new-1",
      sessionNumber: 3,
      date: "2026-12-03",
      text: "新课次课后稿",
      preNoticeText: "新课次课前提醒",
    });

    const parsed = parseTutoringImport(incoming);
    const preview = previewTutoringImport(base, parsed);
    expect(preview.newStudents).toBe(1);
    expect(preview.newLessons).toBe(1);
    expect(preview.skippedLessons).toBe(base.lessons.length);

    const merged = mergeTutoringImport(base, parsed);
    expect(merged.addedStudents).toBe(1);
    expect(merged.addedLessons).toBe(1);
    expect(merged.skippedLessons).toBe(base.lessons.length);
    expect(merged.data.lessons.some((l) => l.id === "lesson-new-99" && l.preNoticeText === "新课次课前提醒")).toBe(true);

    // Corrupted backup rejected without mutating existing data
    expect(() => parseTutoringImport({ students: "bad" })).toThrow("格式不正确");
  });

  it("UI-01：AI 配置弹窗打开后焦点进入弹窗，Esc 关闭后焦点回到触发按钮", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const trigger = document.createElement("button");
    trigger.textContent = "触发按钮";
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    const status: ServerAiStatus = {
      state: "unconfigured",
      mode: "none",
      customEnabled: true,
      staticHost: true,
      authenticated: true,
      requiresToken: false,
      allowedProviders: DIRECT_SESSION_PROVIDERS,
    };
    let closed = false;
    const root = createRoot(host);

    await act(async () => {
      root.render(
        createElement(AiConnectModal, {
          open: true,
          serverStatus: status,
          accessToken: "",
          onAccessTokenChange: () => {},
          onTestingChange: () => {},
          onStatusRefresh: async () => {},
          onClose: () => {
            closed = true;
          },
          notify: () => {},
        }),
      );
      await new Promise((r) => setTimeout(r, 10));
    });

    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog.contains(document.activeElement)).toBe(true);

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(closed).toBe(true);

    await act(async () => {
      root.render(
        createElement(AiConnectModal, {
          open: false,
          serverStatus: status,
          accessToken: "",
          onAccessTokenChange: () => {},
          onTestingChange: () => {},
          onStatusRefresh: async () => {},
          onClose: () => {},
          notify: () => {},
        }),
      );
    });
    expect(document.activeElement).toBe(trigger);

    await act(async () => root.unmount());
    trigger.remove();
  });

  it("本地输入法语音按钮点击直接聚焦目标输入框，不报浏览器不支持错误", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const notify = vi.fn();

    await act(async () => {
      root.render(
        createElement(
          "div",
          { className: "quick-voice-card" },
          createElement(VoiceMicButton, {
            label: "一句话语音速记",
            targetId: "ime-test-box",
            onTranscript: () => {},
            onNotify: notify,
          }),
          createElement("textarea", { id: "ime-test-box", defaultValue: "原有速记" }),
        ),
      );
    });

    const btn = host.querySelector('button[aria-label="本地输入法一句话语音速记"]') as HTMLButtonElement;
    const textarea = host.querySelector("#ime-test-box") as HTMLTextAreaElement;
    expect(btn).toBeTruthy();

    await act(async () => {
      btn.click();
    });
    expect(document.activeElement).toBe(textarea);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0][0]).not.toContain("不支持");

    await act(async () => root.unmount());
  });
});
