import React from 'react';
import type { PipelineNodeItem } from '../../lib/pipelineModel';
import {
  formatCompactMetricChip,
  METRIC_CATEGORY_COLORS,
} from '../../lib/specBadges';
import { resolveEntityIcon } from '../iso/IsoBlock';
import { hexToRgba } from '../iso/isoMath';

interface BadgePalette {
  lightBg: string;
  lightText: string;
  lightBorder: string;
  darkBg: string;
  darkText: string;
  darkBorder: string;
  dot: string;
}

const NODE_BADGE_PALETTES: Record<string, BadgePalette> = {
  HW: {
    dot: '#059669',
    lightBg: '#ECFDF5',
    lightText: '#065F46',
    lightBorder: '#A7F3D0',
    darkBg: 'rgba(16, 185, 129, 0.18)',
    darkText: '#6EE7B7',
    darkBorder: 'rgba(52, 211, 153, 0.42)',
  },
  MEM: {
    dot: '#D97706',
    lightBg: '#FFFBEB',
    lightText: '#92400E',
    lightBorder: '#FDE68A',
    darkBg: 'rgba(245, 158, 11, 0.18)',
    darkText: '#FDE68A',
    darkBorder: 'rgba(251, 191, 36, 0.42)',
  },
  SW: {
    dot: '#0284C7',
    lightBg: '#F0F9FF',
    lightText: '#0369A1',
    lightBorder: '#BAE6FD',
    darkBg: 'rgba(56, 189, 248, 0.18)',
    darkText: '#BAE6FD',
    darkBorder: 'rgba(56, 189, 248, 0.42)',
  },
  VIRT: {
    dot: '#7C3AED',
    lightBg: '#F5F3FF',
    lightText: '#5B21B6',
    lightBorder: '#DDD6FE',
    darkBg: 'rgba(167, 139, 250, 0.2)',
    darkText: '#DDD6FE',
    darkBorder: 'rgba(167, 139, 250, 0.44)',
  },
  PROTO: {
    dot: '#0891B2',
    lightBg: '#ECFEFF',
    lightText: '#155E75',
    lightBorder: '#A5F3FC',
    darkBg: 'rgba(6, 182, 212, 0.18)',
    darkText: '#A5F3FC',
    darkBorder: 'rgba(34, 211, 238, 0.42)',
  },
  LOGICAL: {
    dot: '#4F46E5',
    lightBg: '#EEF2FF',
    lightText: '#3730A3',
    lightBorder: '#C7D2FE',
    darkBg: 'rgba(99, 102, 241, 0.2)',
    darkText: '#C7D2FE',
    darkBorder: 'rgba(129, 140, 248, 0.44)',
  },
  FABRIC: {
    dot: '#2563EB',
    lightBg: '#EFF6FF',
    lightText: '#1D4ED8',
    lightBorder: '#BFDBFE',
    darkBg: 'rgba(59, 130, 246, 0.18)',
    darkText: '#BFDBFE',
    darkBorder: 'rgba(96, 165, 250, 0.42)',
  },
  SPEC: {
    dot: '#9333EA',
    lightBg: '#FAF5FF',
    lightText: '#6B21A8',
    lightBorder: '#E9D5FF',
    darkBg: 'rgba(168, 85, 247, 0.18)',
    darkText: '#E9D5FF',
    darkBorder: 'rgba(192, 132, 252, 0.42)',
  },
};

const FALLBACK_BADGE_PALETTE: BadgePalette = {
  dot: '#64748B',
  lightBg: '#F1F5F9',
  lightText: '#334155',
  lightBorder: '#CBD5E1',
  darkBg: 'rgba(148, 163, 184, 0.16)',
  darkText: '#CBD5E1',
  darkBorder: 'rgba(148, 163, 184, 0.35)',
};

export interface PipelineNodeSpecDot {
  id: string;
  color: string;
  label: string;
}

export interface PipelineNodeCardProps {
  item: PipelineNodeItem;
  theme: 'light' | 'dark';
  stageAccentColor: string;
  isSelected: boolean;
  isHovered: boolean;
  isConnectedToSpotlight: boolean;
  isDimmedBySpotlight: boolean;
  specLensActive: boolean;
  isSpecLensLit: boolean;
  specLensColor: string | null;
  specDots: PipelineNodeSpecDot[];
  minHeight?: number;
  onSelect: (entityId: string) => void;
  onHoverChange: (entityId: string | null) => void;
}

export const PipelineNodeCard: React.FC<PipelineNodeCardProps> = React.memo(
  ({
    item,
    theme,
    stageAccentColor,
    isSelected,
    isHovered,
    isConnectedToSpotlight,
    isDimmedBySpotlight,
    specLensActive,
    isSpecLensLit,
    specLensColor,
    specDots,
    minHeight,
    onSelect,
    onHoverChange,
  }) => {
    const isDark = theme === 'dark';
    const Icon = resolveEntityIcon(item.entity.iconType);
    const badgePalette =
      NODE_BADGE_PALETTES[item.typeBadge.toUpperCase()] ?? FALLBACK_BADGE_PALETTE;

    const isPreviewAdd = item.previewDelta === 'add';
    const isPreviewBypass = item.previewDelta === 'bypass';
    const isSoftBypassed = item.isBypassed && !isPreviewAdd;

    // Resolve crisp left accent bar color & border/ring states
    let accentBarColor: string | null = null;
    if (isPreviewAdd) {
      accentBarColor = '#10B981';
    } else if (isPreviewBypass) {
      accentBarColor = '#F59E0B';
    } else if (item.isMutated) {
      accentBarColor = '#F43F5E';
    } else if (item.isFlowFocus) {
      accentBarColor = '#2563EB';
    } else if (specLensActive && isSpecLensLit && specLensColor) {
      accentBarColor = specLensColor;
    } else if (isSelected) {
      accentBarColor = isDark ? '#38BDF8' : '#2563EB';
    } else if (item.isFlowActive) {
      accentBarColor = stageAccentColor;
    } else if (item.isDirectlyActivated && !isSoftBypassed) {
      accentBarColor = stageAccentColor;
    }

    let borderColor: string;
    let backgroundColor: string;
    let boxShadow: string | undefined;

    if (isPreviewAdd) {
      borderColor = isDark ? 'rgba(52, 211, 153, 0.85)' : '#10B981';
      backgroundColor = isDark
        ? 'rgba(6, 78, 59, 0.34)'
        : 'rgba(236, 253, 245, 0.96)';
      boxShadow = isDark
        ? '0 0 0 2px rgba(16, 185, 129, 0.42)'
        : '0 0 0 2px rgba(16, 185, 129, 0.28)';
    } else if (isPreviewBypass) {
      borderColor = isDark ? 'rgba(251, 191, 36, 0.85)' : '#F59E0B';
      backgroundColor = isDark
        ? 'rgba(120, 53, 15, 0.28)'
        : 'rgba(255, 251, 235, 0.96)';
      boxShadow = isDark
        ? '0 0 0 2px rgba(245, 158, 11, 0.38)'
        : '0 0 0 2px rgba(245, 158, 11, 0.28)';
    } else if (isSelected) {
      borderColor = isDark ? '#38BDF8' : '#2563EB';
      backgroundColor = isDark
        ? 'rgba(15, 23, 42, 0.98)'
        : 'rgba(239, 246, 255, 0.96)';
      boxShadow = isDark
        ? '0 0 0 2px rgba(56, 189, 248, 0.35), 0 4px 12px -4px rgba(2, 6, 23, 0.7)'
        : '0 0 0 2px rgba(37, 99, 235, 0.22), 0 4px 10px -4px rgba(37, 99, 235, 0.2)';
    } else if (item.isFlowFocus) {
      borderColor = isDark ? '#60A5FA' : '#2563EB';
      backgroundColor = isDark
        ? 'rgba(30, 58, 138, 0.34)'
        : 'rgba(239, 246, 255, 0.96)';
      boxShadow = isDark
        ? '0 0 0 2px rgba(96, 165, 250, 0.4)'
        : '0 0 0 2px rgba(37, 99, 235, 0.25)';
    } else if (specLensActive && isSpecLensLit && specLensColor) {
      borderColor = hexToRgba(specLensColor, isDark ? 0.85 : 0.72);
      backgroundColor = hexToRgba(specLensColor, isDark ? 0.16 : 0.08);
      boxShadow = `0 0 0 1px ${hexToRgba(specLensColor, 0.32)}`;
    } else if (isHovered || isConnectedToSpotlight || item.isFlowActive) {
      borderColor = hexToRgba(stageAccentColor, isDark ? 0.72 : 0.58);
      backgroundColor = isDark
        ? 'rgba(30, 41, 59, 0.92)'
        : 'rgba(255, 255, 255, 1)';
      boxShadow = isDark
        ? '0 4px 12px -4px rgba(2, 6, 23, 0.65)'
        : '0 4px 10px -4px rgba(15, 23, 42, 0.12)';
    } else {
      borderColor = isDark ? 'rgba(51, 65, 85, 0.85)' : '#E2E8F0';
      backgroundColor = isDark
        ? 'rgba(15, 23, 42, 0.78)'
        : '#FFFFFF';
      boxShadow = isDark
        ? '0 1px 2px rgba(2, 6, 23, 0.4)'
        : '0 1px 2px rgba(15, 23, 42, 0.04)';
    }

    const effectiveOpacity = isPreviewAdd || isPreviewBypass || isSelected || isHovered || item.isFlowFocus
      ? 1
      : specLensActive && !isSpecLensLit
        ? 0.45
        : isSoftBypassed
          ? 0.58
          : isDimmedBySpotlight
            ? 0.56
            : 1;

    return (
      <button
        type="button"
        data-pipeline-node={item.id}
        data-pipeline-node-preview={item.previewDelta ?? undefined}
        data-pipeline-node-selected={isSelected ? 'true' : undefined}
        aria-pressed={isSelected}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(item.id);
        }}
        onMouseEnter={() => onHoverChange(item.id)}
        onMouseLeave={() => onHoverChange(null)}
        onFocus={() => onHoverChange(item.id)}
        onBlur={() => onHoverChange(null)}
        className={`group relative flex w-full min-w-0 flex-col rounded-xl border px-2.5 py-1.5 text-left transition-[border-color,background-color,box-shadow,opacity,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
          isPreviewBypass || isSoftBypassed ? 'border-dashed' : 'border-solid'
        }`}
        style={{
          minHeight: minHeight ? `${minHeight}px` : undefined,
          borderColor,
          backgroundColor,
          boxShadow,
          opacity: effectiveOpacity,
        }}
      >
        {/* Crisp left accent bar */}
        {accentBarColor && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r-full"
            style={{ backgroundColor: accentBarColor }}
          />
        )}

        {/* Top micro-row: icon + type badge + right status indicators */}
        <div className="mb-0.5 flex min-w-0 items-center justify-between gap-1">
          <div className="flex min-w-0 items-center gap-1">
            <Icon
              size={12}
              className="shrink-0 transition-colors"
              style={{
                color: isPreviewAdd
                  ? '#10B981'
                  : isPreviewBypass
                    ? '#F59E0B'
                    : isSelected
                      ? isDark
                        ? '#38BDF8'
                        : '#2563EB'
                      : badgePalette.dot,
              }}
            />
            <span
              className="inline-flex shrink-0 items-center rounded border px-1 py-[1px] font-mono text-[8.5px] font-bold uppercase leading-tight tracking-wide"
              style={{
                backgroundColor: isDark ? badgePalette.darkBg : badgePalette.lightBg,
                color: isDark ? badgePalette.darkText : badgePalette.lightText,
                borderColor: isDark
                  ? badgePalette.darkBorder
                  : badgePalette.lightBorder,
              }}
            >
              {item.typeBadge}
            </span>
            {item.primarySpecBadge && (
              <span
                data-pipeline-node-spec-badge="true"
                title={`${item.primarySpecBadge.specName}${
                  item.primarySpecBadge.sectionRef
                    ? ` · ${item.primarySpecBadge.sectionRef}`
                    : ''
                } (${item.primarySpecBadge.sourceCitation})`}
                className="inline-flex min-w-0 max-w-[96px] items-center gap-1 rounded border px-1 py-[1px] font-mono text-[8px] font-semibold leading-tight"
                style={{
                  borderColor: hexToRgba(
                    item.primarySpecBadge.color,
                    isDark ? 0.42 : 0.3,
                  ),
                  backgroundColor: hexToRgba(
                    item.primarySpecBadge.color,
                    isDark ? 0.14 : 0.07,
                  ),
                  color: isDark ? '#CBD5E1' : item.primarySpecBadge.color,
                }}
              >
                <span
                  aria-hidden="true"
                  className="h-1 w-1 shrink-0 rounded-full"
                  style={{ backgroundColor: item.primarySpecBadge.color }}
                />
                <span className="truncate">{item.primarySpecBadge.shortTag}</span>
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {isPreviewAdd && (
              <span className="inline-flex items-center rounded-full border border-emerald-500/45 bg-emerald-500/15 px-1.5 py-[1px] font-mono text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
                + Add
              </span>
            )}
            {isPreviewBypass && (
              <span className="inline-flex items-center rounded-full border border-amber-500/45 bg-amber-500/15 px-1.5 py-[1px] font-mono text-[9px] font-bold text-amber-800 dark:text-amber-300">
                − Bypass
              </span>
            )}
            {!isPreviewAdd && !isPreviewBypass && item.isMutated && (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/10 px-1.5 py-[1px] font-mono text-[9px] font-bold text-rose-600 dark:text-rose-300">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                Mutated
              </span>
            )}
            {!isPreviewAdd && !isPreviewBypass && !item.isMutated && item.isFlowFocus && (
              <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/40 bg-blue-500/12 px-1.5 py-[1px] font-mono text-[9px] font-bold text-blue-700 dark:text-blue-300">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                Step
              </span>
            )}
            {!isPreviewAdd && !isPreviewBypass && isSoftBypassed && (
              <span className="inline-flex items-center rounded-full border border-slate-400/35 bg-slate-500/10 px-1.5 py-[1px] font-mono text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                Bypassed
              </span>
            )}
            {!isPreviewAdd &&
              !isPreviewBypass &&
              !item.isMutated &&
              !item.isFlowFocus &&
              !isSoftBypassed &&
              specDots.length > 0 && (
                <span
                  className="inline-flex items-center gap-0.5"
                  title={specDots.map((d) => d.label).join(', ')}
                >
                  {specDots.slice(0, 3).map((dot) => (
                    <span
                      key={dot.id}
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: dot.color }}
                    />
                  ))}
                </span>
              )}
          </div>
        </div>

        {/* Full untruncated block title (natural multi-line wrap, NEVER ellipsis/truncate) */}
        <div
          data-pipeline-node-title="true"
          className="break-words text-[12px] font-semibold leading-snug text-slate-900 dark:text-slate-100"
        >
          {item.title}
        </div>

        {/* Crisp plain-English subtitle */}
        {item.subtitle && (
          <div
            data-pipeline-node-subtitle="true"
            className="mt-0.5 break-words text-[10.5px] leading-snug text-slate-500 dark:text-slate-400"
          >
            {item.subtitle}
          </div>
        )}

        {/* 1–2 Headline Engineering KPI Chips with formula & citation hover tooltips */}
        {item.headlineMetrics.length > 0 && (
          <div
            data-pipeline-node-kpi-chips="true"
            className="mt-1 flex flex-wrap items-center gap-1"
          >
            {item.headlineMetrics.slice(0, 2).map((metric, idx) => {
              const catColor = METRIC_CATEGORY_COLORS[metric.category] ?? '#0284C7';
              const chipText = formatCompactMetricChip(metric);
              const tooltipLines = [
                `${metric.label}: ${metric.value}`,
                metric.benchmarkNote ? metric.benchmarkNote : null,
                `Source: ${metric.sourceCitation}`,
              ].filter((line): line is string => Boolean(line));

              return (
                <span
                  key={`${metric.label}-${idx}`}
                  data-pipeline-kpi-chip="true"
                  data-metric-category={metric.category}
                  title={tooltipLines.join('\n')}
                  className="inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-[1px] font-mono text-[8.5px] font-semibold leading-tight tabular-nums"
                  style={{
                    borderColor: hexToRgba(catColor, isDark ? 0.42 : 0.32),
                    backgroundColor: hexToRgba(catColor, isDark ? 0.14 : 0.08),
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
      </button>
    );
  },
);

PipelineNodeCard.displayName = 'PipelineNodeCard';
