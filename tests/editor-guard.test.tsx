// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { blank, initial, key, type Data, type Feedback, type Observation } from "../src/domain";
import { WorkbenchContext, type Stage } from "../src/store";
import { Editor } from "../src/ui/Editor";
import { SiteSessionExpired } from "../src/site-session";
import { ConfirmHost } from "../src/ui/ConfirmDialog";
import { GrowthProvider } from "../src/ui/GrowthContext";

const requestDailyAI = vi.hoisted(() => vi.fn());
vi.mock("../src/ai-client", () => ({
  CLIENT_AI_TIMEOUT_MS: 35000,
  AI_CONFIG_PROBLEM: "AI 配置有问题，请联系维护人员。",
  requestDailyAI: (...args: unknown[]) => requestDailyAI(...args),
}));

let root: Root;
let host: HTMLDivElement;
let saved: Data;
const date = "2026-11-16";

function feedback(text: string): Feedback {
  const student = initial().students[0];
  const f = blank(student.id, date);
  f.text = text;
  f.status = text ? "待发送" : "未记录";
  f.draftSource = text ? "ai" : undefined;
  f.generatedFrom = text ? JSON.stringify(f.record) : undefined;
  return f;
}

function renderEditor(text: string, stage: "record" | "review" = "review", overrides: Partial<Observation> = {}) {
  const student = initial().students[0];
  const f = feedback(text);
  f.record = {...f.record,...overrides};
  let data = initial();
  data = {
    ...data,
    localTeacherId: "local-test",
    feedbacks: { [key(student.id, date)]: f },
  };
  saved = data;
  const setData = (next: Data) => {
    saved = next;
    root.render(<Harness data={next} stage={stage} />);
  };
  function Harness({ data: current, stage: currentStage }: { data: Data; stage: "record" | "review" }) {
    const put = (item: Feedback) => {
      setData({
        ...saved,
        feedbacks: {
          ...saved.feedbacks,
          [key(item.studentId, item.date)]: {
            ...item,
            updatedAt: new Date().toISOString(),
          },
        },
      });
      return true;
    };
    return (
      <WorkbenchContext.Provider
        value={{
          data: current,
          date,
          setDate: () => undefined,
          page: "editor",
          navigate: () => undefined,
          open: () => undefined,
          save: (next) => {
            setData(next);
            return true;
          },
          put,
          rememberSent: () => undefined,
          markCopied: () => true,
          notify: () => undefined,
          error: "",
          exportData: () => undefined,
          readOnly: false,
        }}
      >
        <GrowthProvider>
          <ConfirmHost />
          <Editor
            selection={{ id: student.id, date, stage: currentStage as Stage }}
          />
        </GrowthProvider>
      </WorkbenchContext.Provider>
    );
  }
  act(() => {
    root.render(<Harness data={data} stage={stage} />);
  });
}

function button(name: string) {
  return [...document.querySelectorAll("button")].find(
    (item) => item.textContent?.trim() === name,
  ) as HTMLButtonElement | undefined;
}
function area() {
  return document.querySelector(
    "textarea[aria-label='反馈文案']",
  ) as HTMLTextAreaElement;
}
function typeOne(extra = "！") {
  const input = area();
  const next = input.value + extra;
  Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value",
  )!.set!.call(input, next);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  requestDailyAI.mockReset();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("未手改文案时四个替换动作都不确认", async () => {
  renderEditor("原始反馈");
  await act(async () => {
    button("换个说法")!.click();
  });
  expect(button("先不换")).toBeUndefined();
  expect(requestDailyAI).not.toHaveBeenCalled();

  renderEditor("原始反馈");
  await act(async () => {
    requestDailyAI.mockResolvedValue({ text: "调整后的反馈" });
    button("AI 应用语气与篇幅")!.click();
  });
  expect(button("先不换")).toBeUndefined();

  expect(requestDailyAI.mock.calls.at(-1)?.[0]).toMatchObject({operation: "restyle", feedback: {text: "原始反馈"}});
  requestDailyAI.mockClear();
  requestDailyAI.mockResolvedValue({ text: "润色后的反馈" });
  renderEditor("原始反馈");
  await act(async () => {
    button("AI 润色")!.click();
  });
  expect(button("先不换")).toBeUndefined();
  expect(requestDailyAI).toHaveBeenCalledTimes(1);

  requestDailyAI.mockClear();
  renderEditor("原始反馈", "record");
  await act(async () => {
    button("AI 生成反馈")!.click();
  });
  expect(button("先不换")).toBeUndefined();
  expect(button("取消")).toBeUndefined();
  expect(requestDailyAI).toHaveBeenCalledTimes(1);
});

it("改一个字后，四个按钮都会确认，取消则不改文案也不请求", async () => {
  for (const name of ["换个说法", "AI 应用语气与篇幅", "AI 润色"] as const) {
    requestDailyAI.mockClear();
    renderEditor("原始反馈");
    await act(async () => typeOne());
    expect(area().value).toBe("原始反馈！");
    await act(async () => {
      button(name)!.click();
    });
    expect(document.body.textContent).toContain(
      "你改过这条反馈，继续会替换成新的文字。改过的那一版会存成‘我的改稿’，可以随时恢复。",
    );
    await act(async () => {
      button("先不换")!.click();
    });
    expect(area().value).toBe("原始反馈！");
    expect(requestDailyAI).not.toHaveBeenCalled();
  }

  requestDailyAI.mockClear();
  renderEditor("原始反馈");
  await act(async () => typeOne());
  await act(async () => {
    button("填写信息")!.click();
  });
  await act(async () => {
    button("AI 生成反馈")!.click();
  });
  expect(button("先不换")).toBeTruthy();
  await act(async () => {
    button("先不换")!.click();
  });
  expect(requestDailyAI).not.toHaveBeenCalled();
  await act(async () => {
    button("复制与发送")!.click();
  });
  expect(area().value).toBe("原始反馈！");
});

it("已有文字时生成超时保留原文并提示失败", async () => {
  requestDailyAI.mockRejectedValue(new Error("AI 请求超时，请稍后重试"));
  renderEditor("原来的反馈", "record");
  await act(async () => {
    button("AI 生成反馈")!.click();
  });
  expect(document.body.textContent).toContain(
    "AI 这次没生成成功，原来的文字没有动，可以稍后再试。",
  );
  await act(async () => {
    button("复制与发送")!.click();
  });
  expect(area().value).toBe("原来的反馈");
});

it("连续两次换个说法后仍能恢复老师改过的文字", async () => {
  renderEditor("机器草稿");
  await act(async () => typeOne("改"));
  await act(async () => {
    button("换个说法")!.click();
  });
  await act(async () => {
    button("替换")!.click();
  });
  expect(area().value).not.toBe("机器草稿改");
  await act(async () => {
    button("换个说法")!.click();
  });
  expect(button("先不换")).toBeUndefined();
  expect(area().value).not.toBe("机器草稿改");
  await act(async () => {
    button("恢复我的改稿")!.click();
  });
  expect(area().value).toBe("机器草稿改");
});

it("已有文字时，生成和润色遇到认证失败都保留原文并提示配置问题", async () => {
  requestDailyAI.mockResolvedValue({
    text: "虚拟同学家长您好！模板",
    fallback: true,
    reason: "MODEL_AUTH_ERROR",
  });
  renderEditor("原来的反馈", "record");
  await act(async () => {
    button("AI 生成反馈")!.click();
  });
  expect(document.body.textContent).toContain("AI 配置有问题，请联系维护人员。");
  await act(async () => {
    button("复制与发送")!.click();
  });
  expect(area().value).toBe("原来的反馈");

  requestDailyAI.mockClear();
  renderEditor("原来的反馈");
  await act(async () => {
    button("AI 润色")!.click();
  });
  expect(document.body.textContent).toContain("AI 配置有问题，请联系维护人员。");
  expect(area().value).toBe("原来的反馈");
  expect(requestDailyAI).toHaveBeenCalledTimes(1);
});

it("生成和润色进行中时再点一次不会发出第二次请求", async () => {
  let pending: Promise<unknown> | undefined;
  requestDailyAI.mockImplementation(
    () =>
      (pending = new Promise((resolve) => {
        setTimeout(
          () => resolve({ text: "虚拟同学家长您好！新的反馈。" }),
          20,
        );
      })),
  );
  renderEditor("原来的反馈", "record");
  await act(async () => {
    button("AI 生成反馈")!.click();
    button("AI 生成反馈")!.click();
  });
  expect(requestDailyAI).toHaveBeenCalledTimes(1);
  await act(async () => {
    await pending;
  });

  requestDailyAI.mockClear();
  pending = undefined;
  renderEditor("原来的反馈");
  await act(async () => {
    button("AI 润色")!.click();
    button("AI 润色")!.click();
  });
  expect(requestDailyAI).toHaveBeenCalledTimes(1);
  await act(async () => {
    await pending;
  });
});

it("返回修改会把焦点放到第一项未选积分", async () => {
  renderEditor("", "record");
  await act(async () => {
    (document.querySelector("[aria-label='作业完成4分']") as HTMLButtonElement).click();
  });
  await act(async () => {
    button("AI 生成反馈")!.click();
  });
  await act(async () => {
    button("保存并继续")!.click();
  });
  await act(async () => {
    button("返回修改")!.click();
  });
  expect(document.activeElement?.getAttribute("aria-label") || "").toMatch(
    /^专注与自律/,
  );
  expect(requestDailyAI).not.toHaveBeenCalled();
});

it("上游认证失败仍给出模板，并提示配置有问题", async () => {
  requestDailyAI.mockResolvedValue({
    text: "虚拟同学家长您好！",
    fallback: true,
    reason: "MODEL_AUTH_ERROR",
  });
  renderEditor("", "record");
  await act(async () => {
    button("AI 生成反馈")!.click();
  });
  expect(document.body.textContent).toContain("AI 配置有问题，请联系维护人员。");
  await act(async () => {
    button("复制与发送")!.click();
  });
  expect(area().value).toContain("家长您好");
});

it("积分没选完时说明缺哪几项，并可以取消回到表单", async () => {
  renderEditor("", "record");
  await act(async () => {
    (document.querySelector("[aria-label='作业完成4分']") as HTMLButtonElement).click();
  });
  await act(async () => {
    button("AI 生成反馈")!.click();
  });
  await act(async () => {
    button("保存并继续")!.click();
  });
  expect(document.body.textContent).toContain("这些积分还没选：专注与自律、自查与订正");
  expect(requestDailyAI).not.toHaveBeenCalled();
  await act(async () => {
    button("取消")!.click();
  });
  expect(
    (document.querySelector("[aria-label='作业完成4分']") as HTMLButtonElement)
      .getAttribute("aria-pressed"),
  ).toBe("true");
  expect(requestDailyAI).not.toHaveBeenCalled();
});

it("生成前先单独确认未保存积分，取消不会清掉选择", async () => {
  requestDailyAI.mockResolvedValue({ text: "生成后的反馈" });
  renderEditor("", "record");
  await act(async () => {
    [...document.querySelectorAll("summary")]
      .find((item) => item.textContent?.includes("内部积分"))!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  for (const label of ["作业完成4分", "专注与自律3分", "自查与订正3分"]) {
    await act(async () => {
      (document.querySelector(`[aria-label='${label}']`) as HTMLButtonElement).click();
    });
  }
  expect(
    (document.querySelector("[aria-label='作业完成4分']") as HTMLButtonElement)
      .getAttribute("aria-pressed"),
  ).toBe("true");
  await act(async () => {
    button("AI 生成反馈")!.click();
  });
  expect(document.body.textContent).toContain(
    "还有积分没保存。先保存积分，再生成反馈？",
  );
  await act(async () => {
    button("取消")!.click();
  });
  expect(requestDailyAI).not.toHaveBeenCalled();
  expect(
    (document.querySelector("[aria-label='作业完成4分']") as HTMLButtonElement)
      .getAttribute("aria-pressed"),
  ).toBe("true");
  await act(async () => {
    button("AI 生成反馈")!.click();
  });
  await act(async () => {
    button("保存并继续")!.click();
  });
  expect(requestDailyAI).toHaveBeenCalledTimes(1);
  expect(Object.keys(saved.scores || {}).length).toBe(1);
  expect(
    Object.values(saved.scores || {})[0],
  ).toMatchObject({ homeworkScore: 4, focusScore: 3, reviewScore: 3 });
});

it("调整语气失败或降级时保留当前人工文案", async () => {
  renderEditor("老师保留的具体原文");
  requestDailyAI.mockResolvedValue({text: "替代模板", fallback: true});
  await act(async () => { button("AI 应用语气与篇幅")!.click(); });
  expect(area().value).toBe("老师保留的具体原文");
  expect(requestDailyAI.mock.calls.at(-1)?.[0].operation).toBe("restyle");
});
it('文案框位于调整工具之前且默认折叠调整面板，历史原文不被排版自动改写',()=>{
 renderEditor('原文📖 保留人工格式');
 const panel=document.querySelector('.review-panel')!;
 const textarea=area();
 const more=panel.querySelector('.review-more') as HTMLDetailsElement;
 const controls=panel.querySelector('.feedback-controls')!;
 expect(textarea.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect(more.open).toBe(false);
 expect(panel.querySelector('.primary-tools')?.textContent).toContain('AI 润色');
 expect(controls.querySelector('[aria-label="语气"]')).not.toBeNull();
 expect(controls.querySelector('[aria-label="篇幅"]')).not.toBeNull();
 expect(controls.textContent).toContain('AI 应用语气与篇幅');
 expect(controls.textContent).toContain('表情已关闭');
 expect(document.querySelector('.recent-source-panel')).toBeNull();
 expect(textarea.value).toBe('原文📖 保留人工格式');
});
it('桌面预览卡片直接提供复制与标记按钮，且遵守过期草稿限制',async()=>{
 renderEditor('已生成的桌面预览文案', 'record');
 const preview=document.querySelector('.desktop-draft-preview')!;
 const previewCopy=Array.from(preview.querySelectorAll('button')).find(b=>b.textContent?.includes('复制反馈')) as HTMLButtonElement;
 const previewSend=Array.from(preview.querySelectorAll('button')).find(b=>b.textContent?.includes('标记已发送并下一位')) as HTMLButtonElement;
 expect(previewCopy.disabled).toBe(false);
 expect(previewSend.disabled).toBe(false);
 // Modify record so draft becomes stale
 const note=document.querySelector('[aria-label="数学具体学习情况"]') as HTMLTextAreaElement;
 await act(async()=>{const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!;setter.call(note,'补记第5题订正');note.dispatchEvent(new Event('input',{bubbles:true}));note.dispatchEvent(new Event('change',{bubbles:true}));});
 const previewCopyAfter=Array.from(document.querySelectorAll('.desktop-draft-preview button')).find(b=>b.textContent?.includes('复制反馈')) as HTMLButtonElement;
 const previewSendAfter=Array.from(document.querySelectorAll('.desktop-draft-preview button')).find(b=>b.textContent?.includes('标记已发送并下一位')) as HTMLButtonElement;
 expect(previewCopyAfter.disabled).toBe(true);
 expect(previewSendAfter.disabled).toBe(true);
});
it('三科学科录入独立保存状态与具体情况，不再出现检查订正表格',async()=>{
 renderEditor('', 'record');
 expect(document.querySelectorAll('.subject-record-card')).toHaveLength(3);
 const select=document.querySelector('[aria-label="语文作业情况"]') as HTMLSelectElement;
 expect(select).not.toBeNull();expect(select.textContent).toContain('没有布置该学科作业');
 await act(async()=>{select.value='没有布置该学科作业';select.dispatchEvent(new Event('change',{bubbles:true}));});
 const note=document.querySelector('[aria-label="语文具体学习情况"]') as HTMLTextAreaElement;
 await act(async()=>{const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!;setter.call(note,'阅读时能找到依据');note.dispatchEvent(new Event('input',{bubbles:true}));note.dispatchEvent(new Event('change',{bubbles:true}));});
 const f=Object.values(saved.feedbacks)[0];expect(f.record.subjectChecks?.chinese?.homeworkStatus).toBe('没有布置该学科作业');expect(f.record.subjectChecks?.chinese?.learningNote).toBe('阅读时能找到依据');expect(f.record.subjectChecks?.math?.homeworkStatus).toBeUndefined();
 expect(document.querySelector('[aria-label="语文订正情况"]')).toBeNull();
 expect(document.querySelector('.desktop-draft-preview')).not.toBeNull();
 await act(async()=>button('复制与发送')!.click());expect(document.querySelector('.original-record')?.textContent).toContain('阅读时能找到依据');
});
it('篇幅语气显示完整名称，各科学科相反标签不同时保留',async()=>{
 renderEditor('', 'record');
 await act(async()=>{button('朗读较流利')!.click();});
 const expand=Array.from(document.querySelectorAll('.subject-record-card button')).find(b=>b.textContent==='更多反馈选项') as HTMLButtonElement;
 await act(async()=>expand.click());
 await act(async()=>button('朗读容易漏字')!.click());
 expect(Object.values(saved.feedbacks)[0].record.details?.chinese).toContain('朗读容易漏字');
 expect(Object.values(saved.feedbacks)[0].record.details?.chinese).not.toContain('朗读较流利');
 renderEditor('测试文案');
 expect(document.querySelector('[aria-label="篇幅"]')?.textContent).toContain('简短反馈');
 expect(document.querySelector('[aria-label="语气"]')?.textContent).toContain('自然亲切');
});
it('桌面生成后留在同页预览，手机保持两步流程',async()=>{
 const before=window.innerWidth;Object.defineProperty(window,'innerWidth',{value:1280,configurable:true});
 requestDailyAI.mockResolvedValue({text:'桌面文案'});renderEditor('', 'record');
 await act(async()=>button('AI 生成反馈')!.click());
 expect(document.querySelector('.desktop-preview-text')?.textContent).toBe('桌面文案');
 expect(document.querySelector('[aria-label="反馈文案"]')).toBeNull();
 Object.defineProperty(window,'innerWidth',{value:before,configurable:true});
});

it('在旧记录里选择学科标签后，不重新使用旧检查结论',async()=>{
 renderEditor('', 'record', {subjectChecks:{chinese:{inspection:'全部正确'}}});
 await act(async()=>button('朗读较流利')!.click());
 const f=Object.values(saved.feedbacks)[0];expect(f.record.subjectChecks?.chinese?.inspection).toBe('全部正确');expect(f.record.subjectChecks?.chinese?.learningNote).toBe('');
 const {template}=await import('../src/domain');expect(template('虚拟学生',f,'自然亲切',false)).not.toContain('全部正确');
});
it('作业状态与明确补充文字冲突时提示核对，不自动清除原始记录',async()=>{
 renderEditor('', 'record', {subjectChecks:{chinese:{homeworkStatus:'已完成',learningNote:'语文作业未完成'}}});
 expect(document.querySelector('.subject-conflict')?.textContent).toContain('核对');
 expect((document.querySelector('[aria-label="语文具体学习情况"]') as HTMLTextAreaElement).value).toBe('语文作业未完成');
});

it("已有草稿时，站点会话失效仍然显示重新登录入口并保留草稿", async () => {
  requestDailyAI.mockRejectedValue(new SiteSessionExpired());
  renderEditor("原来的反馈", "record");
  await act(async () => {
    button("AI 生成反馈")!.click();
  });
  const alert = host.querySelector('[role="alert"]');
  const signIn = alert?.querySelector("a");
  expect(signIn?.textContent?.trim()).toBe("重新登录工作台");
  expect(signIn?.getAttribute("href")).toBe("/signin-with-chatgpt?return_to=%2F");
  expect(signIn?.target).toBe("_top");
  await act(async () => {
    button("复制与发送")!.click();
  });
  expect(area().value).toBe("原来的反馈");
});
