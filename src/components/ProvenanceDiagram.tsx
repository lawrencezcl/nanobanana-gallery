import { useMemo, useState } from 'react';
import { ShieldCheck, GitBranch, Fingerprint, Layers, Globe } from 'lucide-react';
import type { Language } from '../types/case';
import {
  buildProvenancePipelineStages,
  type PipelineStageId,
} from '../lib/provenancePipeline';
import { getCurrentSiteBrand } from '../lib/siteBrand';

interface ProvenanceDiagramProps {
  lang: Language;
  totalPublished: number;
  nb3Count: number;
}

const STAGE_ICON: Record<PipelineStageId, typeof GitBranch> = {
  harvest: GitBranch,
  dedup: Fingerprint,
  curate: Layers,
  deliver: Globe,
};

export function ProvenanceDiagram({
  lang,
  totalPublished,
  nb3Count,
}: ProvenanceDiagramProps) {
  const isZh = lang === 'zh';
  const siteBrand = useMemo(() => getCurrentSiteBrand(), []);
  const stages = useMemo(
    () => buildProvenancePipelineStages(totalPublished, nb3Count),
    [totalPublished, nb3Count],
  );
  const [activeId, setActiveId] = useState<PipelineStageId>('harvest');
  const activeStage = stages.find((s) => s.id === activeId) || stages[0];

  return (
    <section
      aria-label={isZh ? '数据溯源与流水线架构图' : 'Open-Source Provenance & Pipeline Architecture'}
      data-testid="provenance-diagram"
      className="mt-12 p-6 sm:p-8 bg-[var(--surface-card)] border border-[var(--border-hairline)] shadow-[var(--shadow-card)] rounded-2xl space-y-6"
    >
      {/* Header: Editorial Title + Quiet Provenance Standard */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="space-y-1.5 max-w-3xl">
          <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50">
            {isZh
              ? '23 大开源信源与双层去重数据流水线'
              : '23 Open-Source Datasets & Dual-Layer Pipeline'}
          </h2>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {isZh
              ? `点击下方架构图中的任意环节，查看 ${siteBrand.brandName} 如何将 149,500+ 原始开源记录提纯为 ${totalPublished.toLocaleString()} 条可溯源高清提示词并全球边缘分发。`
              : `Select any stage in the pipeline diagram below to inspect how ${siteBrand.brandName} distills 149,500+ open-source records into ${totalPublished.toLocaleString()} verified prompts.`}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400 shrink-0">
          <ShieldCheck className="w-4 h-4 text-zinc-900 dark:text-[#F5C400]" aria-hidden="true" />
          <span>C2PA / SynthID · Open Provenance</span>
        </div>
      </div>

      {/* Publication-Grade Interactive 4-Stage Pipeline Flow (Archify + Diagram Design) */}
      <div className="relative">
        {/* Desktop SVG Flow Connectors above stage cards (zero continuous CPU repaints) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 36"
          preserveAspectRatio="none"
          className="hidden lg:block w-full h-8 mb-2 pointer-events-none"
        >
          <line
            x1="150"
            y1="18"
            x2="1050"
            y2="18"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            className="text-zinc-300 dark:text-zinc-700"
          />
          {(() => {
            const activeIdx = Math.max(0, stages.findIndex((s) => s.id === activeId));
            const activeX = 150 + activeIdx * 300;
            return (
              <line
                x1="150"
                y1="18"
                x2={activeX}
                y2="18"
                stroke="#F5C400"
                strokeWidth="2.5"
              />
            );
          })()}
          {[150, 450, 750, 1050].map((cx, i) => {
            const activeIdx = Math.max(0, stages.findIndex((s) => s.id === activeId));
            const isActive = i === activeIdx;
            const isReached = i <= activeIdx;
            return (
              <g key={cx}>
                <circle
                  cx={cx}
                  cy="18"
                  r={isActive ? 6.5 : 4.5}
                  fill={isReached ? '#F5C400' : 'currentColor'}
                  className={isReached ? '' : 'text-zinc-400 dark:text-zinc-600'}
                />
                {isActive && (
                  <circle
                    cx={cx}
                    cy="18"
                    r="11"
                    fill="none"
                    stroke="#F5C400"
                    strokeWidth="1.5"
                    opacity="0.6"
                  />
                )}
              </g>
            );
          })}
        </svg>

        <div
          role="tablist"
          aria-label={isZh ? '数据流水线节点' : 'Pipeline architecture stages'}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          {stages.map((stage) => {
            const Icon = STAGE_ICON[stage.id];
            const isSelected = stage.id === activeId;
            const leadMetric = stage.metrics[0];

            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-stage-id={stage.id}
                onClick={() => setActiveId(stage.id)}
                className={`btn-tactile text-left p-4 rounded-xl border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${
                  isSelected
                    ? 'bg-zinc-950 dark:bg-zinc-950 text-white border-zinc-950 dark:border-[#F5C400] shadow-md'
                    : 'bg-[var(--surface-subtle)] text-zinc-900 dark:text-zinc-100 border-[var(--border-hairline)] hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isSelected ? 'text-[#F5C400]' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {stage.step} · {isZh ? stage.shortTitleZh : stage.shortTitleEn}
                  </span>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isSelected ? 'text-[#F5C400]' : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p className="font-mono tabular-nums text-xl font-bold mt-2">
                  {leadMetric.value}
                </p>
                <p
                  className={`text-xs mt-0.5 truncate ${
                    isSelected ? 'text-zinc-300' : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {isZh ? leadMetric.labelZh : leadMetric.labelEn}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Stage Detail Inspector */}
      <div
        role="tabpanel"
        aria-label={isZh ? activeStage.titleZh : activeStage.titleEn}
        className="pt-5 border-t border-[var(--border-hairline)] grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400">
            <span className="text-zinc-950 dark:text-[#F5C400] font-semibold">
              {activeStage.step}
            </span>
            <span aria-hidden="true">/</span>
            <span>04</span>
          </div>
          <h3 className="font-display text-base sm:text-lg font-bold text-zinc-950 dark:text-zinc-50">
            {isZh ? activeStage.titleZh : activeStage.titleEn}
          </h3>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {isZh ? activeStage.summaryZh : activeStage.summaryEn}
          </p>
          <ul className="space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300 pt-1">
            {(isZh ? activeStage.highlightsZh : activeStage.highlightsEn).map((line) => (
              <li key={line} className="flex items-start gap-2">
                <span className="text-[#EAB308] font-bold leading-5" aria-hidden="true">
                  —
                </span>
                <span className="leading-relaxed">{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <dl className="grid grid-cols-3 gap-3">
            {activeStage.metrics.map((m) => (
              <div
                key={m.labelEn}
                className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]"
              >
                <dt className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {isZh ? m.labelZh : m.labelEn}
                </dt>
                <dd className="font-mono tabular-nums text-sm sm:text-base font-bold text-zinc-950 dark:text-zinc-50 mt-1">
                  {m.value}
                </dd>
              </div>
            ))}
          </dl>

          {activeStage.repos && activeStage.repos.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                {isZh ? '核心直连开源仓库（节选）' : 'Featured Open-Source Repositories'}
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono text-zinc-700 dark:text-zinc-300">
                {activeStage.repos.map((repo) => (
                  <span key={repo} className="truncate max-w-full">
                    {repo}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
