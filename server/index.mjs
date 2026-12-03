import { installInternal } from "./internal.mjs";
import { installWeekly } from "./weekly.mjs";
import { generateDaily, aiConfiguration } from "./ai.mjs";
import {
  createCustomProviderStore,
  getAllowedProviders,
  testRegisteredProvider,
} from "./custom-ai.mjs";
import { generateSiteWeekly } from "./site-weekly.mjs";
import {
  handleTranscribePayload,
  MAX_TRANSCRIBE_BODY_BYTES,
} from "./transcribe.mjs";
import { allowRequest, clientIp } from "./rate-limit.mjs";
import express from "express";
import { timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";
const isLoopback = (req) =>
  process.env.LOCAL_AUTO_AUTH === "true" &&
  ["127.0.0.1", "localhost"].includes(req.hostname) &&
  ["127.0.0.1", "::ffff:127.0.0.1", "::1"].includes(req.socket.remoteAddress);
function localSessionAuthorized(req, token) {
  if (
    !isLoopback(req) ||
    req.get("Origin") !== `http://${req.get("Host")}` ||
    req.get("Sec-Fetch-Site") !== "same-origin"
  )
    return false;
  const cookie = (req.get("Cookie") || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("local_ai_session="));
  if (!cookie) return false;
  let value;
  try {
    value = decodeURIComponent(cookie.slice("local_ai_session=".length));
  } catch {
    return false;
  }
  const actual = Buffer.from(value),
    expected = Buffer.from(token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function createApp(options = {}) {
  const app = express();
  const customStore = createCustomProviderStore();
  app.disable("x-powered-by");
  const isAuthorized = (req, token) => {
    if (!token) return false;
    const supplied = Buffer.from(req.get("Authorization") || "");
    const expected = Buffer.from(`Bearer ${token}`);
    return (
      (supplied.length === 0 && localSessionAuthorized(req, token)) ||
      (supplied.length === expected.length && timingSafeEqual(supplied, expected))
    );
  };
  app.use((req, res, next) => {
    if (req.path === "/api/transcribe") return next();
    return express.json({ limit: "64kb" })(req, res, next);
  });
  app.use((req, res, next) => {
    if (
      req.method === "GET" &&
      req.path === "/" &&
      isLoopback(req) &&
      process.env.AI_ACCESS_TOKEN &&
      ["none", "same-origin"].includes(req.get("Sec-Fetch-Site"))
    ) {
      res.cookie("local_ai_session", process.env.AI_ACCESS_TOKEN, {
        httpOnly: true,
        sameSite: "strict",
        path: "/",
      });
      res.set("Cache-Control", "no-store");
    }
    next();
  });
  installInternal(app, options);
  installWeekly(app);
  app.get("/api/ai/status", (_req, res) => {
    res.set("Cache-Control", "no-store");
    const envConfigured = !!aiConfiguration(process.env) && !!process.env.AI_ACCESS_TOKEN;
    const customConfigured = !!customStore.getActive() && !!process.env.AI_ACCESS_TOKEN;
    res.json({
      configured: envConfigured || customConfigured,
    });
  });
  app.get("/api/ai/provider/status", (req, res) => {
    res.set("Cache-Control", "no-store");
    const token = process.env.AI_ACCESS_TOKEN || "";
    const customMeta = token ? customStore.getPublicMeta() : null;
    const envConfig = token ? aiConfiguration(process.env) : null;
    const authenticated = isAuthorized(req, token);
    if (customMeta) {
      return res.json({
        state: "verified",
        mode: "custom",
        customEnabled: true,
        authenticated,
        requiresToken: !authenticated,
        providerId: customMeta.providerId,
        providerLabel: customMeta.providerLabel,
        ...(authenticated
          ? {
              configId: customMeta.configId,
              apiType: customMeta.apiType,
              apiModel: customMeta.apiModel,
              verifiedAt: customMeta.verifiedAt,
            }
          : {}),
        allowedProviders: getAllowedProviders(process.env),
      });
    }
    if (envConfig) {
      return res.json({
        state: "verified",
        mode: "env",
        customEnabled: true,
        authenticated,
        requiresToken: !authenticated,
        providerLabel: envConfig.providerLabel || "服务端托管 AI",
        ...(authenticated
          ? {
              apiType: envConfig.apiType,
              apiModel: envConfig.models[0] || "",
            }
          : {}),
        allowedProviders: getAllowedProviders(process.env),
      });
    }
    return res.json({
      state: "unconfigured",
      mode: "none",
      customEnabled: !!token,
      authenticated,
      requiresToken: !!token && !authenticated,
      allowedProviders: token ? getAllowedProviders(process.env) : [],
    });
  });
  app.post("/api/ai/provider/connect", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (
      !allowRequest(
        clientIp(req.headers, {
          trustForwarded: process.env.TRUST_PROXY === "true",
          socketAddress: req.socket?.remoteAddress || "",
        }),
      )
    )
      return res
        .status(429)
        .json({ ok: false, code: "RATE_LIMITED", error: "操作较频繁，请稍后重试" });
    const token = process.env.AI_ACCESS_TOKEN;
    if (!token)
      return res.status(503).json({
        ok: false,
        code: "AI_AUTH_NOT_CONFIGURED",
        error: "服务端未配置访问口令，已禁用自定义 AI 连接",
      });
    if (!isAuthorized(req, token))
      return res.status(401).json({
        ok: false,
        code: "UNAUTHORIZED",
        error: "服务访问口令不正确或未通过本机认证",
      });
    const result = await testRegisteredProvider(req.body, process.env);
    if (result.verifiedRecord) {
      customStore.setActive(result.verifiedRecord);
    }
    return res.status(result.status).json(result.body);
  });
  app.post("/api/ai/provider/disconnect", (req, res) => {
    res.set("Cache-Control", "no-store");
    if (
      !allowRequest(
        clientIp(req.headers, {
          trustForwarded: process.env.TRUST_PROXY === "true",
          socketAddress: req.socket?.remoteAddress || "",
        }),
      )
    )
      return res
        .status(429)
        .json({ ok: false, code: "RATE_LIMITED", error: "操作较频繁，请稍后重试" });
    const token = process.env.AI_ACCESS_TOKEN;
    if (!token)
      return res.status(503).json({
        ok: false,
        code: "AI_AUTH_NOT_CONFIGURED",
        error: "服务端未配置访问口令",
      });
    if (!isAuthorized(req, token))
      return res.status(401).json({
        ok: false,
        code: "UNAUTHORIZED",
        error: "服务访问口令不正确或未通过本机认证",
      });
    customStore.clear();
    return res.json({ ok: true });
  });
  app.post("/api/polish", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (
      !allowRequest(
        clientIp(req.headers, {
          trustForwarded: process.env.TRUST_PROXY === "true",
          socketAddress: req.socket?.remoteAddress || "",
        }),
      )
    )
      return res
        .status(429)
        .json({ code: "RATE_LIMITED", error: "操作较频繁，请稍后重试" });
    const token = process.env.AI_ACCESS_TOKEN;
    const customEnv = customStore.toEnv();
    const envReady = !!(
      process.env.AI_API_KEY &&
      process.env.AI_BASE_URL &&
      process.env.AI_MODEL
    );
    if (!token || (!customEnv && !envReady))
      return res.status(503).json({ error: "AI 未配置，请使用基础模板" });
    if (!isAuthorized(req, token))
      return res.status(401).json({ error: "服务访问口令不正确" });
    const result = await generateDaily(req.body, customEnv || process.env);
    return res.status(result.status).json(result.body);
  });
  app.post("/api/site-weekly", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (
      !allowRequest(
        clientIp(req.headers, {
          trustForwarded: process.env.TRUST_PROXY === "true",
          socketAddress: req.socket?.remoteAddress || "",
        }),
      )
    )
      return res
        .status(429)
        .json({ code: "RATE_LIMITED", error: "操作较频繁，请稍后重试" });
    const token = process.env.AI_ACCESS_TOKEN;
    if (!token || !aiConfiguration(process.env))
      return res.status(503).json({ error: "AI 服务未配置" });
    const supplied = Buffer.from(req.get("Authorization") || "");
    const expected = Buffer.from(`Bearer ${token}`);
    if (
      !(supplied.length === 0 && localSessionAuthorized(req, token)) &&
      (supplied.length !== expected.length ||
        !timingSafeEqual(supplied, expected))
    )
      return res.status(401).json({ error: "服务访问口令不正确" });
    const result = await generateSiteWeekly(req.body, process.env);
    return res.status(result.status).json(result.body);
  });
  app.post(
    "/api/transcribe",
    express.json({ limit: MAX_TRANSCRIBE_BODY_BYTES }),
    async (req, res) => {
      res.set("Cache-Control", "no-store");
      if (
        !allowRequest(
          clientIp(req.headers, {
            trustForwarded: process.env.TRUST_PROXY === "true",
            socketAddress: req.socket?.remoteAddress || "",
          }),
        )
      )
        return res.status(429).json({
          code: "RATE_LIMITED",
          stored: false,
          error: "操作较频繁，请稍后重试",
        });
      const token = process.env.AI_ACCESS_TOKEN;
      if (!token)
        return res.status(503).json({
          code: "ASR_NOT_CONFIGURED",
          stored: false,
          error: "语音转写鉴权未配置，音频未保存",
        });
      const supplied = Buffer.from(req.get("Authorization") || "");
      const expected = Buffer.from(`Bearer ${token}`);
      if (
        !(supplied.length === 0 && localSessionAuthorized(req, token)) &&
        (supplied.length !== expected.length ||
          !timingSafeEqual(supplied, expected))
      )
        return res.status(401).json({
          code: "UNAUTHORIZED",
          stored: false,
          error: "服务访问口令不正确",
        });
      const result = await handleTranscribePayload(req.body, process.env);
      return res.status(result.status).json(result.body);
    },
  );
  app.use("/api", (_req, res) => res.status(404).json({ error: "接口不存在" }));
  app.use(express.static("dist"));
  app.use((err, _req, res, _next) => {
    if (err?.type === "entity.too.large" || err?.status === 413) {
      return res.status(413).json({
        code: "REQUEST_TOO_LARGE",
        stored: false,
        error: "请求体积超过上限",
      });
    }
    return res.status(400).json({ error: "请求无法处理" });
  });
  return app;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  createApp().listen(
    Number(process.env.PORT || 3001),
    process.env.HOST || "127.0.0.1",
    () => console.log("晚托服务已启动"),
  );
