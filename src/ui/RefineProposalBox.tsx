import { Check, ShieldCheck, X } from "lucide-react";
import type { RefineProposal } from "../refine-proposal";

export function RefineProposalBox({
  proposal,
  onApply,
  onReject,
}: {
  proposal: RefineProposal;
  onApply: () => void;
  onReject: () => void;
}) {
  const changedCount = proposal.diff.filter((d) => d.kind === "changed").length;

  return (
    <div className="refine-proposal-card" role="region" aria-label="精修编辑提案">
      <div className="refine-proposal-head">
        <strong>
          <ShieldCheck size={15} style={{ verticalAlign: "-2px", marginRight: 5 }} />
          编辑提案对比
          {proposal.targetSegmentIndex !== undefined
            ? `（仅第 ${proposal.targetSegmentIndex + 1} 段）`
            : `（改动 ${changedCount} 段）`}
        </strong>
        <span className="refine-lock-pill">
          已锁定 {proposal.lockedCount} 项事实 · 零增删
        </span>
      </div>
      <p className="muted refine-proposal-meta">指令：{proposal.instruction}</p>

      <div className="refine-diff-list">
        {proposal.diff.map((seg) =>
          seg.kind === "same" ? (
            <div className="refine-diff-same" key={seg.index}>
              <small>第 {seg.index + 1} 段 · 保持不变</small>
              <p>{seg.after}</p>
            </div>
          ) : (
            <div className="refine-diff-changed" key={seg.index}>
              <small>第 {seg.index + 1} 段 · 拟修改</small>
              {seg.before && (
                <div className="diff-before">
                  <span>原稿</span>
                  <p>{seg.before}</p>
                </div>
              )}
              {seg.after && (
                <div className="diff-after">
                  <span>提案</span>
                  <p>{seg.after}</p>
                </div>
              )}
            </div>
          ),
        )}
      </div>

      <div className="refine-proposal-actions">
        <button type="button" className="primary" onClick={onApply}>
          <Check size={14} /> 应用修改
        </button>
        <button type="button" className="secondary" onClick={onReject}>
          <X size={14} /> 放弃，保留原稿
        </button>
      </div>
    </div>
  );
}
