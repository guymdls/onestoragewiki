import React, { useMemo } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp } from 'lucide-react';
import type { PipelineStageLayout } from '../../layout/stackPipelineLayout';
import type { PipelineNodeItem, PipelineStage } from '../../lib/pipelineModel';
import {
  formatCompactMetricChip,
  METRIC_CATEGORY_COLORS,
} from '../../lib/specBadges';
import type { SpecCatalog } from '../../lib/specTrace';
import { hexToRgba } from '../iso/isoMath';
import { PipelineNodeCard, type PipelineNodeSpecDot } from './PipelineNodeCard';

export interface PipelineStageColumnProps {
  stage: PipelineStage;
  stageLayout?: PipelineStageLayout;
  mode: 'desktop' | 'mobile';
  theme: 'light' | 'dark';
  selectedEntityId: string | null;
  hoveredEntityId: string | null;
  spotlightEntityIds: Set<string>;
  spotlightStageIds: Set<string>;
  hasSpotlight: boolean;
  activeSpecLensId: string | null;
  specCatalog: SpecCatalog;
  onToggleStage: (stageId: string) => void;
  onSelectEntity: (entityId: string) => void;
  onHoverEntity: (entityId: string | null) => void;
  onHoverStage: (stageId: string | null) => void;
  onOpenStageInIso: (entityId: string) => void;
}

export const PipelineStageColumn: React.FC<PipelineStageColumnProps> = React.memo(
  ({
    stage,
    stageLayout,
    mode,
    theme,
    selectedEntityId,
    hoveredEntityId,
    spotlightEntityIds,
    spotlightStageIds,
    hasSpotlight,
    activeSpecLensId,
    specCatalog,
    onToggleStage,
    onSelectEntity,
    onHoverEntity,
    onHoverStage,
    onOpenStageInIso,
  }) => {
    const isDark = theme === 'dark';
    const isSideband = stage.lane === 'sideband';
    const isCompactSideband = isSideband && !stage.isExpanded;
    const useTwoColGrid =
      mode === 'desktop' &&
      !isCompactSideband &&
      (stageLayout?.columnCount === 2 ||
        (stage.isExpanded &&
          (stage.visibleNodes.length > 6 ||
            (isSideband && stage.visibleNodes.length >= 2))));
    const isStageSelected = selectedEntityId === stage.entity.id;
    const isStageSpotlighted = hasSpotlight && spotlightStageIds.has(stage.id);
    const isExpandable = stage.hiddenActiveNodeCount > 0 || stage.isExpanded;

    const activeSpecEntry = activeSpecLensId
      ? specCatalog.byId.get(activeSpecLensId) ?? null
      : null;

    const nodeHeightById = useMemo(() => {
      const map = new Map<string, number>();
      if (stageLayout) {
        for (const n of stageLayout.nodes) {
          map.set(n.id, n.rect.height);
        }
      }
      return map;
    }, [stageLayout]);

    const getSpecDots = (entityId: string): PipelineNodeSpecDot[] => {
      const specIds = specCatalog.directSpecIdsByEntityId.get(entityId) ?? [];
      if (specIds.length === 0) return [];
      const dots: PipelineNodeSpecDot[] = [];
      for (const sid of specIds) {
        const entry = specCatalog.byId.get(sid);
        if (entry && !entry.isBook) {
          dots.push({ id: entry.id, color: entry.color, label: entry.shortLabel });
          if (dots.length >= 3) break;
        }
      }
      return dots;
    };

    const containerStyle: React.CSSProperties =
      mode === 'desktop' && stageLayout
        ? {
            position: 'absolute',
            left: `${stageLayout.rect.x}px`,
            top: `${stageLayout.rect.y}px`,
            width: `${stageLayout.rect.width}px`,
            minHeight: `${stageLayout.rect.height}px`,
          }
        : {};

    const frameBorderColor = isStageSelected
      ? isDark
        ? '#38BDF8'
        : '#2563EB'
      : isStageSpotlighted
        ? hexToRgba(stage.accentColor, isDark ? 0.65 : 0.55)
        : isDark
          ? 'rgba(51, 65, 85, 0.82)'
          : 'rgba(203, 213, 225, 0.88)';

    const frameBgColor = isSideband
      ? isDark
        ? 'rgba(15, 23, 42, 0.84)'
        : 'rgba(248, 250, 252, 0.96)'
      : isDark
        ? 'rgba(15, 23, 42, 0.92)'
        : 'rgba(255, 255, 255, 0.96)';

    // Build visual sequence with optional sub-container group headers when expanded
    const renderItems: Array<
      | { kind: 'group'; key: string; label: string }
      | { kind: 'node'; key: string; item: PipelineNodeItem }
    > = [];
    let lastGroup: string | null = null;
    for (let i = 0; i < stage.visibleNodes.length; i += 1) {
      const item = stage.visibleNodes[i];
      if (stage.isExpanded && item.groupLabel && item.groupLabel !== lastGroup) {
        renderItems.push({
          kind: 'group',
          key: `grp:${stage.id}:${i}:${item.groupLabel}`,
          label: item.groupLabel,
        });
        lastGroup = item.groupLabel;
      } else if (stage.isExpanded && !item.groupLabel) {
        lastGroup = null;
      }
      renderItems.push({
        kind: 'node',
        key: item.id,
        item,
      });
    }

    return (
      <section
        data-pipeline-stage={stage.id}
        data-pipeline-lane={stage.lane}
        data-pipeline-expanded={stage.isExpanded ? 'true' : 'false'}
        data-pipeline-compact-sideband={isCompactSideband ? 'true' : undefined}
        data-pipeline-grid-cols={useTwoColGrid ? '2' : '1'}
        aria-label={stage.title}
        onMouseEnter={() => onHoverStage(stage.id)}
        onMouseLeave={() => onHoverStage(null)}
        className={`flex min-w-0 flex-col rounded-2xl border transition-[border-color,box-shadow,opacity] duration-150 ${
          isSideband || stage.isBypassed ? 'border-dashed' : 'border-solid'
        } ${
          isDark
            ? 'shadow-[0_10px_28px_-14px_rgba(2,6,23,0.75)]'
            : 'shadow-[0_6px_22px_-12px_rgba(15,23,42,0.12)]'
        } ${stage.isBypassed ? 'opacity-65' : ''}`}
        style={{
          ...containerStyle,
          borderColor: frameBorderColor,
          backgroundColor: frameBgColor,
          boxShadow: isStageSelected
            ? isDark
              ? '0 0 0 2px rgba(56, 189, 248, 0.35), 0 12px 28px -12px rgba(2, 6, 23, 0.78)'
              : '0 0 0 2px rgba(37, 99, 235, 0.22), 0 10px 24px -10px rgba(37, 99, 235, 0.18)'
            : undefined,
        }}
      >
        {/* Subtle top color accent bar */}
        <div
          aria-hidden="true"
          className="h-[3px] w-full shrink-0 rounded-t-2xl"
          style={{
            backgroundColor: stage.accentColor,
            opacity: isSideband ? 0.72 : 0.92,
          }}
        />

        {/* Stage Header */}
        <header
          className={isCompactSideband ? 'px-2.5 pt-2 pb-1' : 'px-2.5 pt-2 pb-1.5'}
          style={
            mode === 'desktop' && stageLayout
              ? { minHeight: `${Math.max(54, stageLayout.headerRect.height - 3)}px` }
              : undefined
          }
        >
          <div className="mb-1 flex items-center justify-between gap-1">
            <span
              className="inline-flex items-center rounded-md border px-1.5 py-[2px] font-mono text-[9px] font-bold uppercase leading-none tracking-wider"
              style={{
                borderColor: hexToRgba(stage.accentColor, isDark ? 0.42 : 0.32),
                backgroundColor: hexToRgba(stage.accentColor, isDark ? 0.16 : 0.09),
                color: isDark ? '#E2E8F0' : stage.accentColor,
              }}
            >
              {stage.layerBadge}
            </span>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                data-pipeline-open-iso={stage.entity.id}
                title={`Focus ${stage.title} in 3D Schematic`}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenStageInIso(stage.entity.id);
                }}
                className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-300"
              >
                <span>3D View</span>
                <ArrowUpRight size={11} className="shrink-0" />
              </button>

              {isExpandable && (
                <button
                  type="button"
                  data-pipeline-stage-toggle={stage.id}
                  aria-expanded={stage.isExpanded}
                  aria-label={
                    stage.isExpanded
                      ? `Collapse ${stage.title}`
                      : `Expand ${stage.title}`
                  }
                  title={
                    stage.isExpanded
                      ? 'Collapse stage'
                      : `Expand stage (+${stage.hiddenActiveNodeCount} more)`
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleStage(stage.id);
                  }}
                  className="inline-flex h-5 w-5 items-center justify-center rounded-md border border-slate-200/80 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  {stage.isExpanded ? (
                    <ChevronUp size={12} />
                  ) : (
                    <ChevronDown size={12} />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Full untruncated Stage Title */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectEntity(stage.entity.id);
            }}
            className="block w-full min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:rounded"
          >
            <h3
              data-pipeline-stage-title="true"
              className="break-words text-[13px] font-bold leading-snug text-slate-900 transition-colors hover:text-sky-700 dark:text-slate-100 dark:hover:text-sky-300"
            >
              {stage.title}
            </h3>
          </button>

          {/* Plain-English stage subtitle */}
          {stage.subtitle && (
            <p
              data-pipeline-stage-subtitle="true"
              className="mt-0.5 break-words text-[10.5px] leading-snug text-slate-500 dark:text-slate-400"
            >
              {stage.subtitle}
            </p>
          )}

          {/* Source-of-Truth Governing Spec Pill(s): calm 1 primary pill when folded, up to 3 when expanded */}
          {stage.specBadges.length > 0 && (
            <div
              data-pipeline-stage-spec-badges="true"
              className="mt-1 flex flex-wrap gap-1"
            >
              {stage.specBadges.slice(0, stage.isExpanded ? 3 : 1).map((badge) => (
                <span
                  key={badge.shortTag}
                  data-pipeline-spec-badge={badge.shortTag}
                  title={`${badge.specName}${
                    badge.sectionRef ? ` · ${badge.sectionRef}` : ''
                  } — ${badge.sourceCitation}`}
                  className="inline-flex items-center gap-1 rounded-md border px-1.5 py-[1px] font-mono text-[8.5px] font-semibold leading-tight"
                  style={{
                    borderColor: hexToRgba(badge.color, isDark ? 0.44 : 0.34),
                    backgroundColor: hexToRgba(badge.color, isDark ? 0.16 : 0.08),
                    color: isDark ? '#E2E8F0' : badge.color,
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: badge.color }}
                  />
                  <span>{badge.shortTag}</span>
                </span>
              ))}
            </div>
          )}

          {/* 1–2 Stage Headline KPI Chips */}
          {stage.headlineMetrics.length > 0 && (
            <div
              data-pipeline-stage-kpi-chips="true"
              className="mt-1 flex flex-wrap gap-1"
            >
              {stage.headlineMetrics.slice(0, 2).map((metric, idx) => {
                const catColor = METRIC_CATEGORY_COLORS[metric.category] ?? '#0284C7';
                const chipText = formatCompactMetricChip(metric);
                const tip = [
                  `${metric.label}: ${metric.value}`,
                  metric.benchmarkNote ?? null,
                  `Source: ${metric.sourceCitation}`,
                ]
                  .filter(Boolean)
                  .join('\n');
                return (
                  <span
                    key={`${metric.label}-${idx}`}
                    data-pipeline-stage-kpi="true"
                    title={tip}
                    className="inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-[1px] font-mono text-[8.5px] font-semibold leading-tight tabular-nums"
                    style={{
                      borderColor: hexToRgba(catColor, isDark ? 0.4 : 0.3),
                      backgroundColor: hexToRgba(catColor, isDark ? 0.14 : 0.07),
                      color: isDark ? '#E2E8F0' : '#0F172A',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: catColor }}
                    />
                    <span className="truncate">{chipText}</span>
                  </span>
                );
              })}
            </div>
          )}

          {/* Subtle stack-choice tags touching this stage */}
          {stage.activeLayerTags.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {stage.activeLayerTags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/8 px-1.5 py-[1px] font-mono text-[9px] font-semibold leading-tight text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/12 dark:text-emerald-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </header>

        {/* Stage Nodes Body */}
        {isCompactSideband ? (
          /* Compact Horizontal Sideband Summary Rail Card (top 2–3 inline block chips + Expand footer) */
          <div className="flex flex-1 flex-col gap-2 px-2.5 pb-2.5 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {stage.visibleNodes.map((item) => {
                const isSelected = selectedEntityId === item.id;
                const isHovered = hoveredEntityId === item.id;
                const isConnected =
                  hasSpotlight &&
                  (spotlightEntityIds.has(item.id) || isSelected || isHovered);
                const isDimmed =
                  hasSpotlight &&
                  !isConnected &&
                  !item.isFlowActive &&
                  !item.isFlowFocus;
                const isSpecLensLit = activeSpecEntry
                  ? activeSpecEntry.directEntityIds.has(item.id) ||
                    activeSpecEntry.bubbledEntityIds.has(item.id)
                  : false;
                const chipLabel = item.entity.shortLabel || item.title;

                return (
                  <button
                    key={item.id}
                    type="button"
                    data-pipeline-node={item.id}
                    data-pipeline-node-preview={item.previewDelta ?? undefined}
                    data-pipeline-node-selected={isSelected ? 'true' : undefined}
                    aria-pressed={isSelected}
                    title={item.title}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEntity(item.id);
                    }}
                    onMouseEnter={() => onHoverEntity(item.id)}
                    onMouseLeave={() => onHoverEntity(null)}
                    onFocus={() => onHoverEntity(item.id)}
                    onBlur={() => onHoverEntity(null)}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-left text-[11px] font-medium leading-tight transition-[border-color,background-color,box-shadow,opacity] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                    style={{
                      borderColor: isSelected
                        ? isDark
                          ? '#38BDF8'
                          : '#2563EB'
                        : item.previewDelta === 'add'
                          ? '#10B981'
                          : item.previewDelta === 'bypass'
                            ? '#F59E0B'
                            : activeSpecEntry && isSpecLensLit
                              ? activeSpecEntry.color
                              : isHovered || isConnected || item.isFlowActive
                                ? hexToRgba(stage.accentColor, isDark ? 0.72 : 0.6)
                                : isDark
                                  ? 'rgba(51, 65, 85, 0.85)'
                                  : '#E2E8F0',
                      backgroundColor: isSelected
                        ? isDark
                          ? 'rgba(15, 23, 42, 0.98)'
                          : 'rgba(239, 246, 255, 0.96)'
                        : isDark
                          ? 'rgba(15, 23, 42, 0.82)'
                          : '#FFFFFF',
                      color: isDark ? '#E2E8F0' : '#0F172A',
                      opacity:
                        isSelected || isHovered || item.isFlowFocus
                          ? 1
                          : activeSpecEntry && !isSpecLensLit
                            ? 0.45
                            : isDimmed
                              ? 0.56
                              : 1,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          item.previewDelta === 'add'
                            ? '#10B981'
                            : item.previewDelta === 'bypass'
                              ? '#F59E0B'
                              : stage.accentColor,
                      }}
                    />
                    <span
                      data-pipeline-node-title="true"
                      className="whitespace-normal break-words"
                    >
                      {chipLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {isExpandable && (
              <button
                type="button"
                data-pipeline-stage-footer={stage.id}
                aria-expanded={stage.isExpanded}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStage(stage.id);
                }}
                className="flex min-h-[28px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/90 px-2.5 py-1 text-[10.5px] font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <span>Expand</span>
                <ChevronDown size={12.5} className="shrink-0" />
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-2 px-2.5 pb-2.5 pt-1">
            <div
              className={
                useTwoColGrid
                  ? 'grid grid-cols-2 gap-2'
                  : 'flex flex-1 flex-col gap-2'
              }
            >
              {renderItems.map((entry) => {
                if (entry.kind === 'group') {
                  return (
                    <div
                      key={entry.key}
                      data-pipeline-group-header="true"
                      className={`mt-1 flex items-center gap-2 pt-0.5 first:mt-0 ${
                        useTwoColGrid ? 'col-span-2' : ''
                      }`}
                    >
                      <span className="break-words font-mono text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {entry.label}
                      </span>
                      <span
                        aria-hidden="true"
                        className="h-px flex-1 bg-slate-200/85 dark:bg-slate-700/75"
                      />
                    </div>
                  );
                }

                const item = entry.item;
                const isSelected = selectedEntityId === item.id;
                const isHovered = hoveredEntityId === item.id;
                const isConnected =
                  hasSpotlight &&
                  (spotlightEntityIds.has(item.id) || isSelected || isHovered);
                const isDimmed =
                  hasSpotlight &&
                  !isConnected &&
                  !item.isFlowActive &&
                  !item.isFlowFocus;

                const isSpecLensLit = activeSpecEntry
                  ? activeSpecEntry.directEntityIds.has(item.id) ||
                    activeSpecEntry.bubbledEntityIds.has(item.id)
                  : false;

                return (
                  <PipelineNodeCard
                    key={entry.key}
                    item={item}
                    theme={theme}
                    stageAccentColor={stage.accentColor}
                    isSelected={isSelected}
                    isHovered={isHovered}
                    isConnectedToSpotlight={isConnected}
                    isDimmedBySpotlight={isDimmed}
                    specLensActive={Boolean(activeSpecEntry)}
                    isSpecLensLit={isSpecLensLit}
                    specLensColor={activeSpecEntry?.color ?? null}
                    specDots={getSpecDots(item.id)}
                    minHeight={
                      mode === 'desktop' ? nodeHeightById.get(item.id) : undefined
                    }
                    onSelect={onSelectEntity}
                    onHoverChange={onHoverEntity}
                  />
                );
              })}
            </div>

            {/* Expand / Fold Footer Row */}
            {isExpandable && (
              <button
                type="button"
                data-pipeline-stage-footer={stage.id}
                aria-expanded={stage.isExpanded}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStage(stage.id);
                }}
                className="flex min-h-[30px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/90 px-2 py-1 text-[10.5px] font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                {stage.isExpanded ? (
                  <>
                    <span>Fold</span>
                    <ChevronUp size={12.5} className="shrink-0" />
                  </>
                ) : (
                  <>
                    <span>Expand</span>
                    <ChevronDown size={12.5} className="shrink-0" />
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </section>
    );
  },
);

PipelineStageColumn.displayName = 'PipelineStageColumn';
