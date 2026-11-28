import { useState } from "react";
import { Check, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  DEMO_STYLE_SAMPLES,
  extractStyleSummary,
  hasActiveStyleProfile,
  NARRATIVE_ANGLES,
  sanitizeStyleText,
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
  const [customNote, setCustomNote] = useState(profile?.customNote || "");

  const previewSummary = extractStyleSummary(samples, customNote);
  const active = hasActiveStyleProfile(profile);

  const updateSample = (idx: number, value: string) => {
    setSamples((prev) => prev.map((item, i) => (i === idx ? value : item)));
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
    setSamples([...DEMO_STYLE_SAMPLES]);
    setCustomNote("少用感叹号，像微信平实聊天，先夸具体细节再提一个小动作");
  };

  const handleSave = () => {
    const cleanSamples = samples
      .map((s) => sanitizeStyleText(s, 800))
      .filter(Boolean)
      .slice(0, 3);
    const cleanNote = sanitizeStyleText(customNote, 200);
    const summary = extractStyleSummary(cleanSamples, cleanNote);
    if (!summary) {
      onSave(undefined);
      return;
    }
    onSave({
      samples: cleanSamples,
      summary,
      ...(cleanNote ? { customNote: cleanNote } : {}),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleClear = () => {
    setSamples([""]);
    setCustomNote("");
    onSave(undefined);
  };

  return (
    <section className="surface style-profile-card" aria-label="我的文风画像">
      <div className="style-profile-head">
        <div>
          <strong>
            <Sparkles size={15} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            我的文风样本（学你本人说话）
          </strong>
          <p className="muted">
            粘贴 1～3 篇你最满意的真实反馈（请先替换真实姓名），AI 生成与润色会自动贴近你的称呼、节奏与标点习惯；仅保存在本机。
          </p>
        </div>
        <span className={`draft-source-pill ${active ? "is-active" : ""}`}>
          {active ? "已启用我的文风" : "未设置"}
        </span>
      </div>

      <div className="style-samples-list">
        {samples.map((sample, idx) => (
          <div className="style-sample-item" key={idx}>
            <div className="style-sample-label">
              <label htmlFor={`style-sample-${idx}`}>文风样本 {idx + 1}</label>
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
              placeholder="粘贴一篇你平时写给家长、自己觉得最自然的微信反馈（先去掉真实姓名）……"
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

      <label className="style-note-field">
        <span>补充个人习惯（选填）</span>
        <input
          type="text"
          aria-label="补充个人文风习惯"
          maxLength={200}
          placeholder="例如：少用感叹号、习惯称呼“妈妈您好”、不要寒暄直接进主题"
          value={customNote}
          onChange={(e) => setCustomNote(e.target.value)}
        />
      </label>

      {previewSummary && (
        <div className="style-summary-preview" role="status">
          <span className="style-summary-title">
            <Check size={14} /> 自动提炼的文风规则
          </span>
          <p>{previewSummary}</p>
        </div>
      )}

      <div className="style-profile-actions">
        <button type="button" className="primary" onClick={handleSave}>
          保存我的文风
        </button>
        {(active || samples.some((s) => s.trim()) || customNote.trim()) && (
          <button type="button" className="secondary" onClick={handleClear}>
            <Trash2 size={14} /> 清空
          </button>
        )}
      </div>

      <div className="angle-rotation-box">
        <div className="angle-rotation-head">
          <span>6 种防雷同叙事视角（自动轮换）</span>
          <small className="muted">连续多人自动避开最近 2 种</small>
        </div>
        <div className="angle-chips">
          {NARRATIVE_ANGLES.map((angle) => (
            <span key={angle.id} className="angle-chip" title={angle.prompt}>
              {angle.shortLabel}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
