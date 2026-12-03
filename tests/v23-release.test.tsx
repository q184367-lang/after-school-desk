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
    expect(host.querySelector('button[aria-label*="浏览器麦克风"]')).toBeNull();

    await act(async () => {
      btn.click();
    });
    expect(document.activeElement).toBe(textarea);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0][0]).not.toContain("不支持");

    await act(async () => root.unmount());
  });

  it("纯静态直连 AI 润色/调语气：传递 wordingHints，遗漏事实时自动重试补全，复读原稿时自动重试，精修绝不破坏段落，补全后保持表情规则", async () => {
    const payloads: Array<Record<string, unknown>> = [];
    let scenario:
      | "probe"
      | "missing_then_ok"
      | "echo_then_polished"
      | "repair_with_emoji"
      | "refine_no_append" = "probe";
    let attemptIndex = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const body = JSON.parse(String(init?.body || "{}"));
      if (scenario === "probe") {
        return Response.json({ choices: [{ message: { content: "连接成功" } }] });
      }
      const userMsg = body.messages?.find((m: { role: string }) => m.role === "user");
      payloads.push(JSON.parse(userMsg?.content || "{}"));
      attemptIndex++;

      if (scenario === "missing_then_ok") {
        if (attemptIndex === 1) {
          // Misses math homeworkStatus ("作业留在学校")
          return Response.json({
            choices: [{ message: { content: "林小满家长您好！今天语文作业已完成，请知悉。" } }],
          });
        }
        return Response.json({
          choices: [
            {
              message: {
                content:
                  "林小满家长您好！今天语文作业已完成，默写生字无错漏；数学作业留在学校，今晚回家记得确认一下。",
              },
            },
          ],
        });
      }

      if (scenario === "repair_with_emoji") {
        // Mentions both subjects (passes layout check) and has no follow-up keywords (so initial format adds 📝),
        // but omits math "未完成" & improvement "审题习惯" so auto-repair must run and strip 📝.
        return Response.json({
          choices: [
            {
              message: {
                content: "林小满家长您好！今天语文作业已完成，数学在练习册上做题。",
              },
            },
          ],
        });
      }

      if (scenario === "refine_no_append") {
        // Single-segment refine on paragraph 1 while paragraph 2 paraphrases a checked fact
        return Response.json({
          choices: [
            {
              message: {
                content: "林小满家长您好，今天语文作业已完成。",
              },
            },
          ],
        });
      }

      if (attemptIndex === 1) {
        return Response.json({
          choices: [
            {
              message: {
                content: "林小满家长您好！语文作业已完成。",
              },
            },
          ],
        });
      }
      return Response.json({
        choices: [
          {
            message: {
              content: "林小满家长您好！今天语文作业已完成，辛苦您知悉。",
            },
          },
        ],
      });
    });

    await connectDirectSessionProvider({
      providerId: "deepseek",
      apiModel: "deepseek-chat",
      apiKey: "sk-polish-retry-test",
    });

    scenario = "missing_then_ok";
    attemptIndex = 0;
    const restyled = await requestDirectSessionDailyAI({
      name: "林小满",
      operation: "restyle",
      style: "自然亲切",
      length: "简短",
      emoji: false,
      feedback: {
        date: "2026-12-03",
        record: {
          homework: "未核实",
          subjectChecks: {
            chinese: { homeworkStatus: "已完成", learningNote: "默写生字无错漏" },
            math: { homeworkStatus: "作业留在学校" },
          },
        },
        text: "林小满家长您好！语文作业已完成，默写生字无错漏；数学作业留在学校。",
      },
    });
    expect(restyled.fallback).toBeUndefined();
    expect(restyled.text).toContain("作业留在学校");
    expect(restyled.text).toContain("默写生字无错漏");
    expect(restyled.text).not.toContain("\n\n默写生字无错漏");
    expect(payloads[0].wordingHints).toBeTruthy();
    expect(payloads[0].requiredLearningNotes).toBeTruthy();
    expect(payloads[1].missingFacts).toBeTruthy();

    // P0-2: Auto-repair with emoji=true must strip mid-text emoji when unfinished fact is appended & group improvements
    scenario = "repair_with_emoji";
    attemptIndex = 0;
    const repaired = await requestDirectSessionDailyAI({
      name: "林小满",
      operation: "polish",
      style: "自然亲切",
      length: "简短",
      emoji: true,
      feedback: {
        date: "2026-12-03",
        record: {
          homework: "未核实",
          improvements: ["审题习惯"],
          subjectChecks: {
            chinese: { homeworkStatus: "已完成" },
            math: { homeworkStatus: "未完成" },
          },
        },
        text: "林小满家长您好！语文作业已完成，数学作业未完成。",
      },
    });
    expect(repaired.fallback).toBeUndefined();
    expect(repaired.text).toContain("数学作业未完成");
    expect(repaired.text).toContain("建议：");
    expect(repaired.text).not.toContain("📝");

    // P0-1: operation === "refine" MUST NEVER auto-append extra paragraphs
    scenario = "refine_no_append";
    attemptIndex = 0;
    const refined = await requestDirectSessionDailyAI({
      name: "林小满",
      operation: "refine",
      instruction: "去掉感叹号",
      targetSegmentIndex: 0,
      style: "自然亲切",
      length: "简短",
      emoji: false,
      feedback: {
        date: "2026-12-03",
        record: {
          homework: "未核实",
          subjectChecks: {
            chinese: { homeworkStatus: "已完成" },
            math: { homeworkStatus: "作业留在学校" },
          },
        },
        text: "林小满家长您好！语文作业已完成。\n\n数学本子放学校了。",
      },
    });
    expect(refined.fallback).toBe(true);
    expect(refined.text).toBe("林小满家长您好！语文作业已完成。\n\n数学本子放学校了。");

    scenario = "echo_then_polished";
    attemptIndex = 0;
    const polished = await requestDirectSessionDailyAI({
      name: "林小满",
      operation: "polish",
      style: "温和鼓励",
      length: "简短",
      emoji: false,
      feedback: {
        date: "2026-12-03",
        record: {
          homework: "未核实",
          subjectChecks: {
            chinese: { homeworkStatus: "已完成" },
          },
        },
        text: "林小满家长您好！语文作业已完成。",
      },
    });
    expect(polished.fallback).toBeUndefined();
    expect(attemptIndex).toBe(2);
    expect(polished.text).toContain("辛苦您知悉");
  });
});
