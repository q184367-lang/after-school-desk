import { afterEach, expect, it, vi } from "vitest";
import { requestDailyAI } from "../src/ai-client";
afterEach(() => vi.restoreAllMocks());
it("静态站点和登录页面返回明确提示", async () => {
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("", { status: 405 }));
  await expect(requestDailyAI({})).rejects.toThrow("接口尚未上线");
  mock.mockResolvedValue(
    new Response("<html>sign in</html>", {
      headers: { "Content-Type": "text/html" },
    }),
  );
  await expect(requestDailyAI({})).rejects.toThrow("登录状态");
});
it("保留模型错误分类且不回显未知服务端正文", async () => {
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      Response.json(
        { code: "MODEL_AUTH_ERROR", error: "secret text" },
        { status: 502 },
      ),
    );
  await expect(requestDailyAI({})).rejects.toThrow("模型权限");
  mock.mockResolvedValue(
    Response.json({ error: "secret text" }, { status: 500 }),
  );
  await expect(requestDailyAI({})).rejects.not.toThrow("secret text");
});
it("成功返回模型和文案，空文案视作失败", async () => {
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ text: "真实反馈", model: "qwen-plus" }));
  expect(await requestDailyAI({})).toEqual({
    text: "真实反馈",
    model: "qwen-plus",
  });
  mock.mockResolvedValue(Response.json({ text: "" }));
  await expect(requestDailyAI({})).rejects.toThrow("有效文案");
  mock.mockResolvedValue(
    Response.json({
      text: "虚拟同学家长您好！",
      source: "template",
      fallback: true,
      reason: "MODEL_AUTH_ERROR",
    }),
  );
  expect(await requestDailyAI({})).toMatchObject({
    text: "虚拟同学家长您好！",
    fallback: true,
    reason: "MODEL_AUTH_ERROR",
  });
});
