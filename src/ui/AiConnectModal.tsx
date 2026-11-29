import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plug,
  PlugZap,
  ShieldCheck,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import {
  clearProviderHint,
  connectServerProvider,
  disconnectServerProvider,
  readSavedProviderHint,
  saveProviderHint,
  type AiApiType,
  type AiConnectionState,
  type ServerAiStatus,
} from "../ai-providers";

export function AiConnectButton({
  state,
  label,
  onClick,
}: {
  state: AiConnectionState;
  label: string;
  onClick: () => void;
}) {
  const stateClass =
    state === "verified"
      ? "is-online"
      : state === "testing"
        ? "is-testing"
        : state === "pending"
          ? "is-pending"
          : state === "unavailable"
            ? "is-unavailable"
            : "is-offline";
  const ariaLabel =
    state === "verified"
      ? `AI 已连接：${label}，点击管理`
      : state === "testing"
        ? "正在验证 AI 连接"
        : state === "pending"
          ? "AI 配置待测试，点击验证"
          : state === "unavailable"
            ? "AI 当前暂不可用，点击查看或重连"
            : "配置并连接 AI 服务";
  return (
    <button
      type="button"
      className={`ai-connect-btn ${stateClass}`}
      aria-label={ariaLabel}
      title={ariaLabel}
      onClick={onClick}
    >
      <span className="ai-connect-icon" aria-hidden="true">
        {state === "testing" ? (
          <Loader2 size={16} strokeWidth={2.2} className="ai-spin" />
        ) : state === "verified" ? (
          <PlugZap size={16} strokeWidth={2.2} />
        ) : (
          <Plug size={16} strokeWidth={2} />
        )}
      </span>
      <span className="ai-connect-label-desktop">{label}</span>
      <span className="ai-connect-label-mobile">AI</span>
      <span className="ai-connect-dot" aria-hidden="true" />
    </button>
  );
}

export function AiConnectModal({
  open,
  serverStatus,
  accessToken,
  onAccessTokenChange,
  onTestingChange,
  onStatusRefresh,
  onClose,
  notify,
}: {
  open: boolean;
  serverStatus: ServerAiStatus;
  accessToken: string;
  onAccessTokenChange: (next: string) => void;
  onTestingChange: (testing: boolean, dirty: boolean, failed: boolean) => void;
  onStatusRefresh: (tokenOverride?: string) => Promise<void>;
  onClose: () => void;
  notify: (msg: string) => void;
}) {
  const providers = serverStatus.allowedProviders;
  const [providerId, setProviderId] = useState("");
  const [apiType, setApiType] = useState<AiApiType>("openai");
  const [apiBase, setApiBase] = useState("");
  const [apiModel, setApiModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [testState, setTestState] = useState<{
    kind: "idle" | "ok" | "error";
    message: string;
  }>({ kind: "idle", message: "" });

  const keyInputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  const cancelInFlight = () => {
    requestSeqRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setTesting(false);
  };

  useEffect(() => {
    onTestingChange(testing, dirty, testState.kind === "error");
  }, [testing, dirty, testState.kind, onTestingChange]);

  useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        cancelInFlight();
        setApiKey("");
        setDirty(false);
        setTestState({ kind: "idle", message: "" });
      }
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const hint = readSavedProviderHint();
    const initialId =
      serverStatus.mode === "custom" && serverStatus.providerId
        ? serverStatus.providerId
        : hint?.providerId && providers.some((p) => p.id === hint.providerId)
          ? hint.providerId
          : providers[0]?.id || "";
    const preset = providers.find((p) => p.id === initialId) || providers[0];
    setProviderId(preset?.id || "");
    setApiType(
      serverStatus.mode === "custom" && serverStatus.apiType
        ? serverStatus.apiType
        : preset?.apiType || "openai",
    );
    setApiBase(preset?.baseUrl || "");
    setApiModel(
      serverStatus.mode === "custom" && serverStatus.apiModel
        ? serverStatus.apiModel
        : hint?.providerId === preset?.id && hint?.apiModel
          ? hint.apiModel
          : preset?.defaultModel || "",
    );
    setApiKey("");
    setShowKey(false);
    setDirty(false);
    setTestState({ kind: "idle", message: "" });
  }, [open, serverStatus, providers]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        cancelInFlight();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => () => cancelInFlight(), []);

  if (!open) return null;

  const activePreset = providers.find((p) => p.id === providerId);
  const isCustomAllowed = activePreset?.id === "custom";
  const isConnected = serverStatus.state === "verified";

  const selectProvider = (id: string) => {
    const preset = providers.find((p) => p.id === id);
    if (!preset) return;
    cancelInFlight();
    setProviderId(preset.id);
    setApiType(preset.apiType);
    setApiBase(preset.baseUrl);
    setApiModel(preset.defaultModel);
    // AI-01: Switching provider immediately clears API key input and invalidates prior test state
    setApiKey("");
    setDirty(true);
    setTestState({ kind: "idle", message: "" });
    setTimeout(() => keyInputRef.current?.focus(), 20);
  };

  const handleProtocolChange = (nextType: AiApiType) => {
    cancelInFlight();
    setApiType(nextType);
    setApiKey("");
    setDirty(true);
    setTestState({ kind: "idle", message: "" });
  };

  const handleBaseChange = (nextBase: string) => {
    cancelInFlight();
    setApiBase(nextBase);
    setApiKey("");
    setDirty(true);
    setTestState({ kind: "idle", message: "" });
  };

  const handleTestAndConnect = async () => {
    if (!providerId || !apiModel.trim() || !apiKey.trim()) {
      setTestState({
        kind: "error",
        message: "请先选择服务商并完整填写模型名称与 API Key",
      });
      return;
    }
    if (serverStatus.requiresToken && !accessToken.trim()) {
      setTestState({
        kind: "error",
        message: "当前服务需要访问口令，请先填写服务访问口令后再测试连接",
      });
      return;
    }
    cancelInFlight();
    const seq = requestSeqRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setTesting(true);
    setTestState({ kind: "idle", message: "" });

    try {
      const result = await connectServerProvider({
        providerId,
        apiType,
        apiBase: isCustomAllowed ? apiBase : activePreset?.baseUrl,
        apiModel: apiModel.trim(),
        apiKey: apiKey.trim(),
        accessToken: accessToken.trim(),
        signal: controller.signal,
      });
      if (seq !== requestSeqRef.current) return;
      if (result.ok) {
        saveProviderHint({
          providerId: result.providerId || providerId,
          providerLabel: result.providerLabel || activePreset?.label || providerId,
          apiModel: result.apiModel || apiModel.trim(),
          configId: result.configId,
        });
        setApiKey("");
        setDirty(false);
        await onStatusRefresh(accessToken.trim());
        if (seq !== requestSeqRef.current) return;
        const latency =
          typeof result.latencyMs === "number" ? ` · ${result.latencyMs}ms` : "";
        setTestState({
          kind: "ok",
          message: `连接成功（${result.providerLabel || activePreset?.label} · ${result.apiModel || apiModel.trim()}${latency}），密钥已由服务端内存托管`,
        });
        notify(
          `AI 已连接：${result.providerLabel || activePreset?.label}（${result.apiModel || apiModel.trim()}）`,
        );
      } else if (result.code !== "ABORTED") {
        setTestState({
          kind: "error",
          message: result.error || "连接失败，请核对模型名称、口令与 API Key",
        });
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setTesting(false);
        abortRef.current = null;
      }
    }
  };

  const handleDisconnect = async () => {
    cancelInFlight();
    const result = await disconnectServerProvider({
      accessToken: accessToken.trim(),
    });
    if (!result.ok) {
      setTestState({
        kind: "error",
        message: result.error || "断开失败，请检查服务访问口令",
      });
      return;
    }
    clearProviderHint();
    setApiKey("");
    setDirty(false);
    setTestState({ kind: "idle", message: "" });
    await onStatusRefresh(accessToken.trim());
    notify("已断开当前自定义 AI 连接，并清空服务端内存密钥");
  };

  return (
    <div
      className="ai-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          cancelInFlight();
          onClose();
        }
      }}
    >
      <div
        className="ai-modal-card surface"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-modal-title"
      >
        <div className="ai-modal-head">
          <div className="ai-modal-title-group">
            <span
              className={`ai-modal-badge-icon ${isConnected ? "is-online" : ""}`}
              aria-hidden="true"
            >
              {isConnected ? <PlugZap size={18} /> : <Plug size={18} />}
            </span>
            <div>
              <h2 id="ai-modal-title">AI 服务配置</h2>
              <p className="ai-modal-subtitle">
                {serverStatus.mode === "custom"
                  ? `当前生效：${serverStatus.providerLabel || "自定义 AI"}${serverStatus.apiModel ? `（${serverStatus.apiModel}）` : ""}`
                  : serverStatus.mode === "env"
                    ? `当前生效：${serverStatus.providerLabel || "服务端托管 AI"}${serverStatus.apiModel ? `（${serverStatus.apiModel}）` : ""}`
                    : serverStatus.customEnabled
                      ? "选择服务端登记的服务商并测试连接，通过后亮绿"
                      : "当前页面为本地模板模式"}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="ai-modal-close"
            aria-label="关闭 AI 配置"
            onClick={() => {
              cancelInFlight();
              onClose();
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div className="ai-modal-body">
          {!serverStatus.customEnabled ? (
            <div className="ai-static-notice">
              <ShieldCheck size={18} />
              <div>
                <strong>
                  {serverStatus.mode === "env"
                    ? "服务端已托管 AI 服务"
                    : "当前环境仅启用本地模板"}
                </strong>
                <p>
                  {serverStatus.mode === "env"
                    ? "密钥由服务端环境变量保管，所有生成均经过事实核对，无需在浏览器填写 API Key。"
                    : "为防止跳过事实校验和浏览器泄露密钥，静态站点不支持浏览器直连第三方 API。你可以继续使用本地模板，或启动带访问口令的本机服务端后连接服务商。"}
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="ai-provider-section">
                <span className="ai-field-label">已登记服务商（服务端白名单）</span>
                <div
                  className="ai-provider-grid"
                  role="group"
                  aria-label="AI 服务商预设"
                >
                  {providers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`ai-provider-chip ${
                        providerId === p.id ? "is-selected" : ""
                      }`}
                      onClick={() => selectProvider(p.id)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ai-form-row-2">
                <label className="ai-field">
                  <span className="ai-field-label">接口协议</span>
                  <select
                    aria-label="接口协议"
                    value={apiType}
                    disabled={!isCustomAllowed}
                    onChange={(e) =>
                      handleProtocolChange(e.target.value as AiApiType)
                    }
                  >
                    <option value="openai">OpenAI 兼容</option>
                    <option value="anthropic">Anthropic (Claude)</option>
                  </select>
                </label>
                <label className="ai-field">
                  <span className="ai-field-label">模型名称</span>
                  <input
                    type="text"
                    aria-label="模型名称"
                    placeholder="如 deepseek-chat / qwen-plus"
                    value={apiModel}
                    onChange={(e) => {
                      cancelInFlight();
                      setApiModel(e.target.value);
                      setDirty(true);
                      setTestState({ kind: "idle", message: "" });
                    }}
                  />
                </label>
              </div>

              <label className="ai-field">
                <span className="ai-field-label">
                  {isCustomAllowed
                    ? "登记端点地址 (白名单)"
                    : "官方登记端点（只读防篡改）"}
                </span>
                {isCustomAllowed && activePreset?.allowedBases?.length ? (
                  <select
                    aria-label="API 地址"
                    value={apiBase}
                    onChange={(e) => handleBaseChange(e.target.value)}
                  >
                    {activePreset.allowedBases.map((base) => (
                      <option key={base} value={base}>
                        {base}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="url"
                    aria-label="API 地址"
                    readOnly
                    value={apiBase}
                  />
                )}
              </label>

              {serverStatus.requiresToken && (
                <label className="ai-field">
                  <span className="ai-field-label">
                    <KeyRound
                      size={13}
                      style={{ display: "inline", marginRight: 4, verticalAlign: -2 }}
                    />
                    服务访问口令（仅当前会话内存使用）
                  </span>
                  <input
                    type="password"
                    aria-label="服务访问口令"
                    autoComplete="off"
                    placeholder="输入服务端 AI_ACCESS_TOKEN"
                    value={accessToken}
                    onChange={(e) => {
                      onAccessTokenChange(e.target.value);
                      setTestState({ kind: "idle", message: "" });
                    }}
                  />
                </label>
              )}

              <label className="ai-field">
                <span className="ai-field-label">
                  API Key（不写入浏览器存储，仅交由服务端内存验证与托管）
                </span>
                <div className="ai-key-input-wrap">
                  <input
                    ref={keyInputRef}
                    type={showKey ? "text" : "password"}
                    aria-label="API Key"
                    autoComplete="off"
                    placeholder="输入该服务商对应的 API Key"
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      setDirty(true);
                      setTestState({ kind: "idle", message: "" });
                    }}
                  />
                  <button
                    type="button"
                    className="ai-key-toggle"
                    aria-label={showKey ? "隐藏 API Key" : "显示 API Key"}
                    onClick={() => setShowKey((prev) => !prev)}
                  >
                    {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              {testState.kind !== "idle" && (
                <div
                  className={`ai-test-result ${
                    testState.kind === "ok" ? "is-ok" : "is-error"
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  {testState.kind === "ok" ? (
                    <CheckCircle2 size={16} />
                  ) : (
                    <AlertCircle size={16} />
                  )}
                  <span>{testState.message}</span>
                </div>
              )}
            </>
          )}
        </div>

        {serverStatus.customEnabled && (
          <div className="ai-modal-actions">
            <button
              type="button"
              className="primary ai-test-btn"
              disabled={testing}
              onClick={handleTestAndConnect}
            >
              {testing ? (
                <>
                  <Loader2 size={16} className="ai-spin" />
                  正在验证连接…
                </>
              ) : (
                <>
                  <Wifi size={16} />
                  测试并连接
                </>
              )}
            </button>
            {serverStatus.mode === "custom" && (
              <button
                type="button"
                className="ai-clear-btn"
                disabled={testing}
                onClick={handleDisconnect}
                title="断开当前自定义连接并清空服务端内存密钥"
              >
                <Trash2 size={15} />
                断开连接
              </button>
            )}
          </div>
        )}

        <p className="ai-modal-footnote">
          适用范围：用于「晚托每日反馈」的生成、润色与句段精修（所有模型输出统一经服务端事实校验，异常时自动降级本地模板）。家教与周报若未配置服务端密钥仍使用本地模板。密钥不会落盘到浏览器存储或备份文件。
        </p>
      </div>
    </div>
  );
}
