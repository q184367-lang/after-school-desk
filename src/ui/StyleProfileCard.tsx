import { useState } from "react";
import { Check, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  DEFAULT_STYLE_PREFERENCES,
  DEMO_STYLE_SAMPLES,
  formatStylePreferencesSummary,
  hasActiveStyleProfile,
  inferStylePreferences,
  resolveStylePreferences,
  sanitizeStyleText,
  type ClosingPreference,
  type GreetingPreference,
  type PunctuationPreference,
  type SentenceLengthPreference,
  type StylePreferences,
  type StyleProfile,
} from "../voice-style";

export function StyleProfileCard({
  profile,
  onSave,
}: {
  profile?: StyleProfile;
  onSave: (next: StyleProfile | undefined) => void;
}) {
  const initialSamples = profile?.samples?.length ? profile.samples : [""];
  const [samples, setSamples] = useState<string[]>(initialSamples);
  const [prefs, setPrefs] = useState<StylePreferences>(
    resolveStylePreferences(profile) || { ...DEFAULT_STYLE_PREFERENCES },
  );

  const active = hasActiveStyleProfile(profile);
  const previewSummary = formatStylePreferencesSummary(prefs);

  const updateSample = (idx: number, value: string) => {
    const nextSamples = samples.map((item, i) => (i === idx ? value : item));
    setSamples(nextSamples);
    if (nextSamples.some((s) => s.trim())) {
      setPrefs((prev) => ({
        ...inferStylePreferences(nextSamples),
        greeting: prev.greeting,
      }));
    }
  };

  const addSampleSlot = () => {
    if (samples.length >= 3) return;
    setSamples((prev) => [...prev, ""]);
  };

  const removeSampleSlot = (idx: number) => {
    if (samples.length <= 1) {
      setSamples([""]);
      return;
    }
    setSamples((prev) => prev.filter((_, i) => i !== idx));
  };

  const fillDemo = () => {
    const demo = [...DEMO_STYLE_SAMPLES];
    setSamples(demo);
    setPrefs(inferStylePreferences(demo));
  };

  const handleSave = () => {
    const cleanSamples = samples
      .map((s) => sanitizeStyleText(s, 800))
      .filter(Boolean)
      .slice(0, 3);
    onSave({
      samples: cleanSamples,
      preferences: { ...prefs },
      summary: formatStylePreferencesSummary(prefs),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleClear = () => {
    setSamples([""]);
    setPrefs({ ...DEFAULT_STYLE_PREFERENCES });
    onSave(undefined);
  };

  return (
    <section className="surface style-profile-card" aria-label="我的文风画像">
      <div className="style-profile-head">
        <div>
          <strong>
            <Sparkles size={15} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            表达偏好与文风设置
          </strong>
          <p className="muted">
            直接选择你的称呼、句式与标点偏好（也可在本机粘贴样本辅助勾选）；仅将受控偏好选项传给 AI，样本原文绝不外传，也绝不会自动把「家长」改写成「妈妈/爸爸」。
          </p>
        </div>
        <span className={`draft-source-pill ${active ? "is-active" : ""}`}>
          {active ? "已启用" : "默认"}
        </span>
      </div>

      <div className="style-pref-grid">
        <label className="style-note-field">
          <span>称呼偏好</span>
          <select
            aria-label="称呼偏好"
            value={prefs.greeting}
            onChange={(e) =>
              setPrefs({ ...prefs, greeting: e.target.value as GreetingPreference })
            }
          >
            <option value="parent">自然称呼（XX家长您好）</option>
            <option value="direct">省略问候，直接正文</option>
          </select>
        </label>
        <label className="style-note-field">
          <span>句式节奏</span>
          <select
            aria-label="句式节奏"
            value={prefs.sentenceLength}
            onChange={(e) =>
              setPrefs({
                ...prefs,
                sentenceLength: e.target.value as SentenceLengthPreference,
              })
            }
          >
            <option value="short">短句利落</option>
            <option value="balanced">自然连贯</option>
          </select>
        </label>
        <label className="style-note-field">
          <span>标点风格</span>
          <select
            aria-label="标点风格"
            value={prefs.punctuation}
            onChange={(e) =>
              setPrefs({
                ...prefs,
                punctuation: e.target.value as PunctuationPreference,
              })
            }
          >
            <option value="calm">平和克制（少用感叹号）</option>
            <option value="warm">亲和（适度用感叹号）</option>
          </select>
        </label>
        <label className="style-note-field">
          <span>收尾方式</span>
          <select
            aria-label="收尾方式"
            value={prefs.closing}
            onChange={(e) =>
              setPrefs({ ...prefs, closing: e.target.value as ClosingPreference })
            }
          >
            <option value="concise">说完事实即止</option>
            <option value="gentle">轻柔收尾</option>
          </select>
        </label>
      </div>

      <details className="style-samples-drawer">
        <summary>可选：粘贴历史样本辅助识别偏好（仅留本机，不发给 AI）</summary>
        <div className="style-samples-list">
          {samples.map((sample, idx) => (
            <div className="style-sample-item" key={idx}>
              <div className="style-sample-label">
                <label htmlFor={`style-sample-${idx}`}>本机参考样本 {idx + 1}</label>
                {samples.length > 1 && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => removeSampleSlot(idx)}
                  >
                    移除
                  </button>
                )}
              </div>
              <textarea
                id={`style-sample-${idx}`}
                aria-label={`文风样本 ${idx + 1}`}
                maxLength={800}
                placeholder="粘贴一篇历史反馈（仅本机分析句长与标点，绝不上传模型）……"
                value={sample}
                onChange={(e) => updateSample(idx, e.target.value)}
              />
            </div>
          ))}
        </div>
        <div className="style-sample-toolbar">
          {samples.length < 3 && (
            <button type="button" className="choice" onClick={addSampleSlot}>
              <Plus size={13} /> 添加样本 ({samples.length}/3)
            </button>
          )}
          <button type="button" className="choice" onClick={fillDemo}>
            填入示范样本
          </button>
        </div>
      </details>

      <div className="style-summary-preview" role="status">
        <span className="style-summary-title">
          <Check size={14} /> 当前生效的受控偏好
        </span>
        <p>{previewSummary}</p>
      </div>

      <div className="style-profile-actions">
        <button type="button" className="primary" onClick={handleSave}>
          保存表达偏好
        </button>
        {active && (
          <button type="button" className="secondary" onClick={handleClear}>
            <Trash2 size={14} /> 恢复默认
          </button>
        )}
      </div>
    </section>
  );
}
