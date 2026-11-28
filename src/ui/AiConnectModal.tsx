import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plug,
  PlugZap,
  Trash2,
  Wifi,
  X,
  AlertCircle,
} from "lucide-react";
import {
  AI_PROVIDERS,
  clearCustomAiConfig,
  configSignature,
  isCustomAiConfigured,
  isCustomAiVerified,
  saveCustomAiConfig,
  testCustomAiConnection,
  type AiApiType,
  type CustomAiConfig,
} from "../ai-providers";

export function AiConnectButton({
  connected,
  pending,
  label,
  onClick,
}: {
  connected: boolean;
  pending?: boolean;
  label: string;
  onClick: () => void;
}) {
  const stateClass = connected
    ? "is-online"
    : pending
      ? "is-pending"
      : "is-offline";
  return (
    <button
      type="button"
      className={`ai-connect-btn ${stateClass}`}
      aria-label={connected ? `AI 已连接：${label}，点击管理` : "配置并连接 AI 服务"}
      title={
        connected
          ? `AI 已连接（${label}），点击切换服务商或测试`
          : pending
            ? "已填写 API 配置但尚未测试连接，点击测试"
            : "点击选择服务商并配置 API Key"
      }
      onClick={onClick}
    >
      <span className="ai-connect-icon" aria-hidden="true">
        {connected ? <PlugZap size={16} strokeWidth={2.2} /> : <Plug size={16} strokeWidth={2} />}
      </span>
      <span className="ai-connect-label-desktop">{label}</span>
      <span className="ai-connect-label-mobile">AI</span>
      <span className="ai-connect-dot" aria-hidden="true" />
    </button>
  );
}

export function AiConnectModal({
  open,
  serverConfigured,
  config,
  onClose,
  onChange,
  notify,
}: {
  open: boolean;
  serverConfigured: boolean;
  config: CustomAiConfig | null;
  onClose: () => void;
  onChange: (next: CustomAiConfig | null) => void;
  notify: (msg: string) => void;
}) {
  const [providerId, setProviderId] = useState(config?.providerId || "deepseek");
  const [providerLabel, setProviderLabel] = useState(
    config?.providerLabel || "DeepSeek",
  );
  const [apiType, setApiType] = useState<AiApiType>(config?.apiType || "openai");
  const [apiBase, setApiBase] = useState(
    config?.apiBase || AI_PROVIDERS[0].base,
  );
  const [apiModel, setApiModel] = useState(
    config?.apiModel || AI_PROVIDERS[0].model,
  );
  const [apiKey, setApiKey] = useState(config?.apiKey || "");
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testState, setTestState] = useState<{
    kind: "idle" | "ok" | "error";
    message: string;
  }>({ kind: "idle", message: "" });
  const keyInputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    if (config) {
      setProviderId(config.providerId || "custom");
      setProviderLabel(config.providerLabel || "自定义");
      setApiType(config.apiType || "openai");
      setApiBase(config.apiBase || "");
      setApiModel(config.apiModel || "");
      setApiKey(config.apiKey || "");
    } else {
      const def = AI_PROVIDERS[0];
      setProviderId(def.id);
      setProviderLabel(def.label);
      setApiType(def.type);
      setApiBase(def.base);
      setApiModel(def.model);
      setApiKey("");
    }
    setShowKey(false);
    setTestState({ kind: "idle", message: "" });
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activePreset = AI_PROVIDERS.find((p) => p.id === providerId);
  const customVerified = isCustomAiVerified(config);
  const customConfigured = isCustomAiConfigured(config);

  const selectProvider = (id: string) => {
    const preset = AI_PROVIDERS.find((p) => p.id === id);
    if (!preset) return;
    setProviderId(preset.id);
    setProviderLabel(preset.label);
    setApiType(preset.type);
    if (preset.id !== "custom") {
      setApiBase(preset.base);
      setApiModel(preset.model);
    }
    setTestState({ kind: "idle", message: "" });
    setTimeout(() => keyInputRef.current?.focus(), 20);
  };

  const buildDraftConfig = (verifiedAt: string | null): CustomAiConfig => {
    const sig = configSignature({ apiType, apiBase, apiModel, apiKey });
    return {
      providerId,
      providerLabel: providerLabel.trim() || activePreset?.label || "自定义",
      apiType,
      apiBase: apiBase.trim(),
      apiModel: apiModel.trim(),
      apiKey: apiKey.trim(),
      verifiedAt,
      verifiedSignature: verifiedAt ? sig : undefined,
    };
  };

  const handleTestAndConnect = async () => {
    if (!apiBase.trim() || !apiModel.trim() || !apiKey.trim()) {
      setTestState({
        kind: "error",
        message: "请完整填写 API 地址、模型名称和 API Key",
      });
      return;
    }
    setTesting(true);
    setTestState({ kind: "idle", message: "" });
    try {
      const result = await testCustomAiConnection({
        apiType,
        apiBase,
        apiModel,
        apiKey,
      });
      if (result.ok) {
        const saved = saveCustomAiConfig(
          buildDraftConfig(new Date().toISOString()),
        );
        onChange(saved);
        const latency =
          typeof result.latencyMs === "number" ? ` · ${result.latencyMs}ms` : "";
        setTestState({
          kind: "ok",
          message: `连接成功（${saved.providerLabel}${latency}）`,
        });
        notify(`AI 已连接：${saved.providerLabel}（${saved.apiModel}）`);
      } else {
        setTestState({
          kind: "error",
          message: result.error || "连接失败，请核对 API 地址、模型和 Key",
        });
      }
    } finally {
      setTesting(false);
    }
  };

  const handleSaveOnly = () => {
    if (!apiBase.trim() || !apiModel.trim() || !apiKey.trim()) {
      setTestState({
        kind: "error",
        message: "请完整填写 API 地址、模型名称和 API Key",
      });
      return;
    }
    const sig = configSignature({ apiType, apiBase, apiModel, apiKey });
    const keepVerified =
      config &&
      config.verifiedAt &&
      config.verifiedSignature === sig
        ? config.verifiedAt
        : null;
    const saved = saveCustomAiConfig(buildDraftConfig(keepVerified));
    onChange(saved);
    notify(
      keepVerified
        ? `已保存 ${saved.providerLabel} 配置`
        : `已保存 ${saved.providerLabel} 配置，建议点击“测试并连接”验证`,
    );
    onClose();
  };

  const handleClear = () => {
    clearCustomAiConfig();
    onChange(null);
    setApiKey("");
    setTestState({ kind: "idle", message: "" });
    notify("已断开并清空本机自定义 AI 配置");
  };

  return (
    <div
      className="ai-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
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
              className={`ai-modal-badge-icon ${
                customVerified || serverConfigured ? "is-online" : ""
              }`}
              aria-hidden="true"
            >
              {customVerified || serverConfigured ? (
                <PlugZap size={18} />
              ) : (
                <Plug size={18} />
              )}
            </span>
            <div>
              <h2 id="ai-modal-title">AI 服务配置</h2>
              <p className="ai-modal-subtitle">
                {customVerified
                  ? `已连接 ${config?.providerLabel}（${config?.apiModel}）`
                  : serverConfigured
                    ? "已通过服务端环境变量连接（也可切换自定义 API）"
                    : "选择服务商并填入 API Key，连接成功后图标变绿"}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="ai-modal-close"
            aria-label="关闭 AI 配置"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="ai-modal-body">
          <div className="ai-provider-section">
            <span className="ai-field-label">快捷选择服务商</span>
            <div className="ai-provider-grid" role="group" aria-label="AI 服务商预设">
              {AI_PROVIDERS.map((p) => (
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
                onChange={(e) => {
                  setApiType(e.target.value as AiApiType);
                  setTestState({ kind: "idle", message: "" });
                }}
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
                  setApiModel(e.target.value);
                  setTestState({ kind: "idle", message: "" });
                }}
              />
            </label>
          </div>

          <label className="ai-field">
            <span className="ai-field-label">API 地址 (Base URL)</span>
            <input
              type="url"
              aria-label="API 地址"
              placeholder="https://api.deepseek.com/v1"
              value={apiBase}
              onChange={(e) => {
                setApiBase(e.target.value);
                setTestState({ kind: "idle", message: "" });
              }}
            />
          </label>

          <label className="ai-field">
            <span className="ai-field-label">API Key</span>
            <div className="ai-key-input-wrap">
              <input
                ref={keyInputRef}
                type={showKey ? "text" : "password"}
                aria-label="API Key"
                autoComplete="off"
                placeholder={activePreset?.placeholderKey || "sk-..."}
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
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
            >
              {testState.kind === "ok" ? (
                <CheckCircle2 size={16} />
              ) : (
                <AlertCircle size={16} />
              )}
              <span>{testState.message}</span>
            </div>
          )}
        </div>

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
                正在测试连接…
              </>
            ) : (
              <>
                <Wifi size={16} />
                测试并连接
              </>
            )}
          </button>
          <button
            type="button"
            className="secondary ai-save-btn"
            disabled={testing}
            onClick={handleSaveOnly}
          >
            仅保存
          </button>
          {customConfigured && (
            <button
              type="button"
              className="ai-clear-btn"
              disabled={testing}
              onClick={handleClear}
              title="断开并清空已保存的本机 API 配置"
            >
              <Trash2 size={15} />
              清空
            </button>
          )}
        </div>

        <p className="ai-modal-footnote">
          API Key 仅保存在当前浏览器本机，不随学生备份导出。连接成功后顶栏图标将变为绿色。
        </p>
      </div>
    </div>
  );
}
