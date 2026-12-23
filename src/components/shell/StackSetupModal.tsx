import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  Info,
  Layers,
  Lock,
  SlidersHorizontal,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  getOptionAvailability,
  resolveActiveStackProfile,
  type AutoAdjustedNotice,
  type ResolvedStackProfile,
} from '../../lib/stackConfigurator';
import type {
  AtlasDataset,
  StackConfiguratorDefinition,
  StackDisplayMode,
  StackLayerDefinition,
  StackLayerGroup,
  StackMetricScores,
  StackOption,
  StackPreset,
  StackPresetDisplayMode,
} from '../../schema/atlas';
import { SpecRichText } from './SpecRichText';

export interface StackSetupModalProps {
  isOpen: boolean;
  config: StackConfiguratorDefinition;
  dataset: AtlasDataset;
  selection: Record<string, string>;
  displayMode: StackDisplayMode;
  activePresetId: string | null;
  autoAdjustedNotices: AutoAdjustedNotice[];
  isFirstVisit?: boolean;
  onClose: () => void;
  onApplyPreset: (presetId: string, displayMode?: StackDisplayMode) => void;
  onPreviewPreset: (presetId: string) => void;
  onSelectLayerOption: (
    layerId: string,
    optionId: string,
    reconcile?: boolean,
  ) => void;
  onApplyCustomStack: (displayMode: StackPresetDisplayMode) => void;
  onShowAll: () => void;
}

type ModalTab = 'presets' | 'customize';

interface LayerGroupStyle {
  label: string;
  dot: string;
  pill: string;
  accentBorder: string;
}

const LAYER_GROUP_META: Record<StackLayerGroup, LayerGroupStyle> = {
  'host-sw': {
    label: 'Host SW',
    dot: '#0284C7',
    pill: 'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-200',
    accentBorder: 'border-l-sky-500',
  },
  'host-hw': {
    label: 'Host HW',
    dot: '#7C3AED',
    pill: 'border-violet-500/30 bg-violet-500/10 text-violet-800 dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-200',
    accentBorder: 'border-l-violet-500',
  },
  interconnect: {
    label: 'Interconnect',
    dot: '#D97706',
    pill: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200',
    accentBorder: 'border-l-amber-500',
  },
  'nvme-protocol': {
    label: 'Protocol',
    dot: '#0891B2',
    pill: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-800 dark:border-cyan-400/30 dark:bg-cyan-500/15 dark:text-cyan-200',
    accentBorder: 'border-l-cyan-500',
  },
  'ssd-media': {
    label: 'Media & FTL',
    dot: '#059669',
    pill: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200',
    accentBorder: 'border-l-emerald-500',
  },
};

const METRIC_AXES: Array<{
  key: keyof StackMetricScores;
  label: string;
  shortLabel: string;
  barClass: string;
}> = [
  {
    key: 'latency',
    label: 'Latency',
    shortLabel: 'Lat',
    barClass: 'bg-sky-500 dark:bg-sky-400',
  },
  {
    key: 'iops',
    label: 'IOPS',
    shortLabel: 'IOPS',
    barClass: 'bg-blue-600 dark:bg-blue-400',
  },
  {
    key: 'cpuEfficiency',
    label: 'CPU Eff.',
    shortLabel: 'CPU',
    barClass: 'bg-violet-500 dark:bg-violet-400',
  },
  {
    key: 'isolation',
    label: 'Isolation',
    shortLabel: 'Iso',
    barClass: 'bg-amber-500 dark:bg-amber-400',
  },
  {
    key: 'wafEndurance',
    label: 'WAF / Endurance',
    shortLabel: 'WAF',
    barClass: 'bg-emerald-500 dark:bg-emerald-400',
  },
];

function MetricBarRow({
  label,
  value,
  barClass,
}: {
  label: string;
  value: number;
  barClass: string;
}) {
  const clamped = Math.max(0, Math.min(5, value));
  const pct = (clamped / 5) * 100;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-slate-600 dark:text-slate-300">
          {label}
        </span>
        <span className="font-mono text-[10.5px] font-semibold tabular-nums text-slate-800 dark:text-slate-100">
          {clamped.toFixed(1)}
          <span className="text-slate-400 dark:text-slate-500">/5</span>
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function formatReconcileSummary(
  reconcilePatch: Record<string, string>,
  layerById: Map<string, StackLayerDefinition>,
  optionByLayerAndId: Map<string, Map<string, StackOption>>,
): string[] {
  const parts: string[] = [];
  for (const [patchLayerId, patchOptionId] of Object.entries(reconcilePatch)) {
    const layer = layerById.get(patchLayerId);
    const opt = optionByLayerAndId.get(patchLayerId)?.get(patchOptionId);
    if (layer && opt) {
      parts.push(`${layer.shortTitle} → ${opt.shortLabel}`);
    }
  }
  return parts;
}

export function StackSetupModal({
  isOpen,
  config,
  dataset,
  selection,
  displayMode,
  activePresetId,
  autoAdjustedNotices,
  isFirstVisit = false,
  onClose,
  onApplyPreset,
  onPreviewPreset,
  onSelectLayerOption,
  onApplyCustomStack,
  onShowAll,
}: StackSetupModalProps) {
  const sortedLayers = useMemo(
    () => [...config.layers].sort((a, b) => a.order - b.order),
    [config.layers],
  );

  const [activeTab, setActiveTab] = useState<ModalTab>('presets');
  const [activeLayerId, setActiveLayerId] = useState<string>(
    () => sortedLayers[0]?.id ?? '',
  );
  const [targetDisplayMode, setTargetDisplayMode] =
    useState<StackPresetDisplayMode>(() =>
      displayMode === 'hide-bypassed' ? 'hide-bypassed' : 'dim-bypassed',
    );
  const [presetModeOverride, setPresetModeOverride] =
    useState<StackPresetDisplayMode | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!justOpened) return;
    setActiveTab('presets');
    setPresetModeOverride(null);
    setTargetDisplayMode(
      displayMode === 'hide-bypassed' ? 'hide-bypassed' : 'dim-bypassed',
    );
    if (sortedLayers.length > 0 && !sortedLayers.some((l) => l.id === activeLayerId)) {
      setActiveLayerId(sortedLayers[0].id);
    }
  }, [isOpen, displayMode, sortedLayers, activeLayerId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const { layerById, optionByLayerAndId } = useMemo(() => {
    const lMap = new Map<string, StackLayerDefinition>();
    const oMap = new Map<string, Map<string, StackOption>>();
    for (const layer of sortedLayers) {
      lMap.set(layer.id, layer);
      const inner = new Map<string, StackOption>();
      for (const opt of layer.options) {
        inner.set(opt.id, opt);
      }
      oMap.set(layer.id, inner);
    }
    return { layerById: lMap, optionByLayerAndId: oMap };
  }, [sortedLayers]);

  const activeLayerIndex = useMemo(() => {
    const idx = sortedLayers.findIndex((l) => l.id === activeLayerId);
    return idx >= 0 ? idx : 0;
  }, [sortedLayers, activeLayerId]);

  const activeLayer = sortedLayers[activeLayerIndex] ?? null;

  const autoAdjustedLayerIds = useMemo(
    () => new Set(autoAdjustedNotices.map((n) => n.layerId)),
    [autoAdjustedNotices],
  );

  // Preview profile using targetDisplayMode so Blueprint always reflects real active vs bypassed impact
  const previewProfile = useMemo<ResolvedStackProfile>(
    () =>
      resolveActiveStackProfile(dataset, config, selection, targetDisplayMode),
    [dataset, config, selection, targetDisplayMode],
  );

  // Precompute preview metrics and active/bypassed counts for every preset card
  const presetPreviews = useMemo(() => {
    const map = new Map<string, ResolvedStackProfile>();
    for (const preset of config.presets) {
      map.set(
        preset.id,
        resolveActiveStackProfile(
          dataset,
          config,
          preset.selection,
          presetModeOverride ?? preset.defaultDisplayMode,
        ),
      );
    }
    return map;
  }, [config, dataset, presetModeOverride]);

  // Precompute enabled/total option counts per layer for the sidebar badges
  const availabilitySummaryByLayer = useMemo(() => {
    const summary = new Map<string, { enabled: number; total: number }>();
    for (const layer of sortedLayers) {
      let enabled = 0;
      for (const opt of layer.options) {
        if (getOptionAvailability(config, selection, layer.id, opt.id).enabled) {
          enabled += 1;
        }
      }
      summary.set(layer.id, { enabled, total: layer.options.length });
    }
    return summary;
  }, [config, selection, sortedLayers]);

  if (!isOpen) return null;

  const handleCustomizeFromPreset = (preset: StackPreset) => {
    onPreviewPreset(preset.id);
    setTargetDisplayMode(presetModeOverride ?? preset.defaultDisplayMode);
    if (sortedLayers.length > 0) {
      setActiveLayerId(sortedLayers[0].id);
    }
    setActiveTab('customize');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-sm sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Configure Storage Stack"
      data-stack-setup-modal="true"
    >
      <div
        className="flex max-h-[92vh] w-full max-w-[1240px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-[#0F172A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-[#0F172A] sm:gap-2.5 sm:px-5 sm:py-3">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2 sm:flex-initial">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600/10 text-blue-600 ring-1 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-400 dark:ring-blue-400/25">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  Configure Storage Stack
                </h2>
                <p className="truncate text-[11.5px] text-slate-500 dark:text-slate-400">
                  {isFirstVisit
                    ? 'Pick a canonical end-to-end architecture or explore the full unfiltered atlas'
                    : `Model active vs. bypassed hardware, drivers, and protocol layers across ${sortedLayers.length} layers`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close stack configurator"
              className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 sm:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Tab Switcher + Show All + Close */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Stack configurator views"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-700 dark:bg-slate-900"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'presets'}
                data-stack-tab="presets"
                onClick={() => setActiveTab('presets')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  activeTab === 'presets'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Presets</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'customize'}
                data-stack-tab="customize"
                onClick={() => setActiveTab('customize')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  activeTab === 'customize'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Customize Layers ({sortedLayers.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onShowAll}
              data-stack-show-all-header="true"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                displayMode === 'all'
                  ? 'border-emerald-500/50 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-400/40 dark:bg-emerald-950/50 dark:text-emerald-200'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Show All (Full Atlas)</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close stack configurator"
              className="hidden rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 sm:inline-flex"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'presets' ? (
          <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/70 p-4 dark:bg-slate-950/50 sm:p-5">
            <div className="mx-auto max-w-[1160px] space-y-4">
              {/* Featured Full-Width Card: Show All — Full Atlas */}
              <article
                data-stack-show-all-card="true"
                className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition-colors sm:flex-row sm:items-center ${
                  displayMode === 'all'
                    ? 'border-blue-500/60 bg-gradient-to-r from-blue-50/90 via-white to-sky-50/70 shadow-sm ring-1 ring-blue-500/20 dark:border-blue-400/50 dark:from-blue-950/40 dark:via-[#0F172A] dark:to-slate-900'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#0F172A] dark:hover:border-slate-700'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <Layers className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                      Unfiltered Classic View
                    </span>
                    {displayMode === 'all' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <Check className="h-3 w-3" />
                        Currently Active
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Show All — Full Atlas
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Explore every subsystem, bus, and technology together without filtering — classic view.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                    <span>{dataset.entities.length} architectural blocks</span>
                    <span>·</span>
                    <span>{dataset.buses.length} interconnects</span>
                    <span>·</span>
                    <span>{dataset.flows.length} interactive flows</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={onShowAll}
                    data-stack-explore-all-btn="true"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Explore Full Atlas (Show All)</span>
                  </button>
                </div>
              </article>

              {/* Section heading + Optional Dim/Hide preference for presets */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div>
                  <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Canonical End-to-End Stack Setups ({config.presets.length})
                  </h3>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    Apply a real-world architecture to highlight its active datapath and explain every bypassed block, or customize all {sortedLayers.length} layers.
                  </p>
                </div>

                <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-800 dark:bg-slate-900">
                  <span className="font-medium text-slate-500 dark:text-slate-400">
                    Bypassed blocks:
                  </span>
                  <button
                    type="button"
                    onClick={() => setPresetModeOverride('dim-bypassed')}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold transition-colors ${
                      (presetModeOverride ?? 'dim-bypassed') === 'dim-bypassed'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    <span>Dim</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresetModeOverride('hide-bypassed')}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold transition-colors ${
                      presetModeOverride === 'hide-bypassed'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <EyeOff className="h-3 w-3" />
                    <span>Hide</span>
                  </button>
                </div>
              </div>

              {/* 2-Column Preset Grid */}
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {config.presets.map((preset) => {
                  const isActivePreset =
                    displayMode !== 'all' && activePresetId === preset.id;
                  const pProfile = presetPreviews.get(preset.id);

                  return (
                    <article
                      key={preset.id}
                      data-stack-preset-card={preset.id}
                      className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                        isActivePreset
                          ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500/30 dark:border-blue-400 dark:bg-blue-950/30'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-[#0F172A] dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="space-y-2.5">
                        {/* Top Badge Row */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center rounded-full border border-indigo-500/30 bg-indigo-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-indigo-700 dark:border-indigo-400/35 dark:bg-indigo-500/15 dark:text-indigo-200">
                            {preset.badge}
                          </span>
                          <div className="flex items-center gap-2">
                            {pProfile && (
                              <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                                {pProfile.activeEntityCount} active ·{' '}
                                {pProfile.bypassedEntityCount} bypassed
                              </span>
                            )}
                            {isActivePreset && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-white">
                                <Check className="h-2.5 w-2.5" />
                                Active
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Title & Tagline */}
                        <div>
                          <h4 className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                            {preset.name}
                          </h4>
                          <p className="mt-0.5 text-[11.5px] font-medium text-blue-700 dark:text-blue-300">
                            {preset.tagline}
                          </p>
                        </div>

                        {/* Workload Summary */}
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          <SpecRichText text={preset.workloadSummary} hoverOnly />
                        </p>

                        {/* Highlight Bullets */}
                        <ul className="space-y-1">
                          {preset.highlights.map((bullet, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-1.5 text-[11.5px] leading-snug text-slate-700 dark:text-slate-200"
                            >
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              <span>
                                <SpecRichText text={bullet} hoverOnly />
                              </span>
                            </li>
                          ))}
                        </ul>

                        {/* Selected Layer Summary Pills */}
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {sortedLayers.map((layer) => {
                            const optId = preset.selection[layer.id];
                            const opt = optionByLayerAndId
                              .get(layer.id)
                              ?.get(optId);
                            if (!opt) return null;
                            const groupMeta = LAYER_GROUP_META[layer.layerGroup];
                            return (
                              <span
                                key={layer.id}
                                title={`${layer.title}: ${opt.label}`}
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-medium ${groupMeta.pill}`}
                              >
                                <span
                                  aria-hidden="true"
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: groupMeta.dot }}
                                />
                                <span>{opt.shortLabel}</span>
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {/* Footer: Mini Scorecard + Action Buttons */}
                      <div className="mt-3.5 space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                        {pProfile && (
                          <div className="grid grid-cols-5 gap-2.5">
                            {METRIC_AXES.map((axis) => {
                              const score = pProfile.scorecard[axis.key];
                              return (
                                <div key={axis.key} className="space-y-1">
                                  <div className="flex items-center justify-between gap-1 font-mono text-[9.5px] text-slate-500 dark:text-slate-400">
                                    <span>{axis.shortLabel}</span>
                                    <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                                      {score.toFixed(1)}
                                    </span>
                                  </div>
                                  <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                                    <div
                                      className={`h-full rounded-full ${axis.barClass}`}
                                      style={{
                                        width: `${Math.min(100, (score / 5) * 100)}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onApplyPreset(
                                preset.id,
                                presetModeOverride ?? preset.defaultDisplayMode,
                              )
                            }
                            data-apply-preset-id={preset.id}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                          >
                            <span>Apply Setup</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCustomizeFromPreset(preset)}
                            data-customize-preset-id={preset.id}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <span>Customize</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Tab 2 — Customize Layers (Interactive 3-Column Educational Builder) */
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[240px_minmax(0,1fr)_292px] lg:overflow-hidden">
            {/* Left Column: Ordered Layer List (horizontal strip on mobile, sidebar on desktop) */}
            <aside className="border-b border-slate-200 bg-slate-50/90 p-2.5 dark:border-slate-800 dark:bg-slate-950/60 lg:overflow-y-auto lg:border-b-0 lg:border-r lg:p-3">
              <div className="mb-2 hidden items-center justify-between px-1 lg:flex">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Stack Layers (1–{sortedLayers.length})
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  Top → Media
                </span>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible lg:pb-0">
                {sortedLayers.map((layer) => {
                  const isCurrent = activeLayer?.id === layer.id;
                  const selectedOptId = selection[layer.id] ?? layer.defaultOptionId;
                  const selectedOpt = optionByLayerAndId
                    .get(layer.id)
                    ?.get(selectedOptId);
                  const groupMeta = LAYER_GROUP_META[layer.layerGroup];
                  const wasAdjusted = autoAdjustedLayerIds.has(layer.id);
                  const counts = availabilitySummaryByLayer.get(layer.id);
                  const hasDisabled =
                    counts !== undefined && counts.enabled < counts.total;

                  return (
                    <button
                      key={layer.id}
                      type="button"
                      data-stack-layer-nav={layer.id}
                      onClick={() => setActiveLayerId(layer.id)}
                      className={`group flex shrink-0 items-start gap-2 rounded-xl border p-2 text-left transition-colors lg:w-full lg:shrink ${
                        isCurrent
                          ? 'border-blue-500 bg-white shadow-sm ring-1 ring-blue-500/25 dark:border-blue-400 dark:bg-slate-900'
                          : 'border-slate-200/80 bg-white/70 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700 dark:hover:bg-slate-900'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold ${
                          isCurrent
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {layer.order}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: groupMeta.dot }}
                          />
                          <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {layer.shortTitle}
                          </span>
                        </div>

                        <div className="mt-0.5 flex items-center justify-between gap-1">
                          <span className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {selectedOpt?.shortLabel ?? selectedOptId}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {wasAdjusted && (
                              <span
                                title="Automatically adjusted for stack compatibility"
                                className="rounded bg-amber-500/15 px-1 py-0.5 font-mono text-[8.5px] font-bold uppercase text-amber-700 dark:text-amber-300"
                              >
                                Auto
                              </span>
                            )}
                            {hasDisabled && counts && (
                              <span
                                title={`${counts.total - counts.enabled} incompatible option(s) grayed out`}
                                className="inline-flex items-center gap-0.5 font-mono text-[9px] text-slate-400 dark:text-slate-500"
                              >
                                <Lock className="h-2.5 w-2.5" />
                                {counts.enabled}/{counts.total}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Center Column: Active Layer Option Cards */}
            <section className="min-w-0 bg-white p-4 dark:bg-[#0F172A] lg:overflow-y-auto lg:p-5">
              {activeLayer && (
                <div className="space-y-4">
                  {/* Active Layer Header + Prev/Next */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white dark:bg-slate-100 dark:text-slate-900">
                          Layer {activeLayer.order} of {sortedLayers.length}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                            LAYER_GROUP_META[activeLayer.layerGroup].pill
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full"
                            style={{
                              backgroundColor:
                                LAYER_GROUP_META[activeLayer.layerGroup].dot,
                            }}
                          />
                          {LAYER_GROUP_META[activeLayer.layerGroup].label}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {activeLayer.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        <SpecRichText text={activeLayer.summary} hoverOnly />
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={activeLayerIndex <= 0}
                        onClick={() => {
                          const prev = sortedLayers[activeLayerIndex - 1];
                          if (prev) setActiveLayerId(prev.id);
                        }}
                        aria-label="Previous layer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Prev</span>
                      </button>
                      <button
                        type="button"
                        disabled={activeLayerIndex >= sortedLayers.length - 1}
                        onClick={() => {
                          const next = sortedLayers[activeLayerIndex + 1];
                          if (next) setActiveLayerId(next.id);
                        }}
                        aria-label="Next layer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <span className="hidden sm:inline">Next</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Option Cards */}
                  <div className="space-y-3">
                    {activeLayer.options.map((option) => {
                      const availability = getOptionAvailability(
                        config,
                        selection,
                        activeLayer.id,
                        option.id,
                      );
                      const isSelected = selection[activeLayer.id] === option.id;
                      const isDisabled = !availability.enabled;
                      const reconcileItems =
                        isDisabled && availability.reconcilePatch
                          ? formatReconcileSummary(
                              availability.reconcilePatch,
                              layerById,
                              optionByLayerAndId,
                            )
                          : [];

                      return (
                        <article
                          key={option.id}
                          data-stack-option-id={option.id}
                          data-stack-option-disabled={isDisabled ? 'true' : 'false'}
                          data-stack-option-selected={isSelected ? 'true' : 'false'}
                          onClick={() => {
                            if (!isDisabled && !isSelected) {
                              onSelectLayerOption(activeLayer.id, option.id, false);
                            }
                          }}
                          className={`rounded-2xl border p-3.5 transition-all ${
                            isDisabled
                              ? 'border-dashed border-slate-300 bg-slate-50/85 dark:border-slate-700 dark:bg-slate-900/50'
                              : isSelected
                                ? 'cursor-default border-blue-500 bg-blue-50/45 shadow-sm ring-1 ring-blue-500/30 dark:border-blue-400 dark:bg-blue-950/30'
                                : 'cursor-pointer border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-blue-500/60 dark:hover:bg-slate-900'
                          }`}
                        >
                          {/* Smart Gray-Out Educational Banner (full contrast so reason & 1-click Switch compatible stand out clearly) */}
                          {isDisabled && (
                            <div
                              data-stack-disabled-banner={option.id}
                              onClick={(e) => e.stopPropagation()}
                              className="mb-3 flex flex-col justify-between gap-2.5 rounded-xl border border-amber-500/40 bg-amber-50/95 p-2.5 text-amber-950 dark:border-amber-400/35 dark:bg-amber-950/45 dark:text-amber-100 sm:flex-row sm:items-center"
                            >
                              <div className="flex min-w-0 items-start gap-2">
                                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                <div className="min-w-0 space-y-0.5 text-[11.5px] leading-snug">
                                  <div className="font-semibold text-amber-900 dark:text-amber-200">
                                    Incompatible with current stack choices
                                  </div>
                                  {availability.primaryReason && (
                                    <p className="text-amber-900/90 dark:text-amber-100/90">
                                      <SpecRichText
                                        text={availability.primaryReason}
                                        hoverOnly
                                      />
                                    </p>
                                  )}
                                  {availability.reasons.slice(1).map((extra, idx) => (
                                    <p
                                      key={idx}
                                      className="text-[11px] text-amber-800/85 dark:text-amber-200/80"
                                    >
                                      • <SpecRichText text={extra} hoverOnly />
                                    </p>
                                  ))}
                                  {reconcileItems.length > 0 && (
                                    <div className="pt-0.5 font-mono text-[10px] text-amber-800 dark:text-amber-300">
                                      Auto-adjusts: {reconcileItems.join(' · ')}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {availability.reconcilePatch &&
                                Object.keys(availability.reconcilePatch).length >
                                  0 && (
                                  <button
                                    type="button"
                                    data-switch-compatible-id={option.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectLayerOption(
                                        activeLayer.id,
                                        option.id,
                                        true,
                                      );
                                    }}
                                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                                  >
                                    <span>Switch compatible</span>
                                    <ArrowRight className="h-3 w-3" />
                                  </button>
                                )}
                            </div>
                          )}

                          {/* Option Card Body (grayed out + cursor-not-allowed when disabled) */}
                          <div
                            className={
                              isDisabled
                                ? 'cursor-not-allowed opacity-55 saturate-50'
                                : ''
                            }
                          >
                            {/* Top Title + Status Indicator */}
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                                    {option.label}
                                  </h4>
                                  {isDisabled && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-200/80 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                                      <Lock className="h-2.5 w-2.5" />
                                      Grayed Out
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                                  <SpecRichText text={option.tagline} hoverOnly />
                                </p>
                              </div>

                              <div className="shrink-0">
                                {isSelected ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-1 font-mono text-[10px] font-semibold text-white shadow-sm">
                                    <Check className="h-3 w-3" />
                                    Selected
                                  </span>
                                ) : isDisabled ? (
                                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400 dark:border-slate-700 dark:text-slate-500">
                                    <Lock className="h-3 w-3" />
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectLayerOption(
                                        activeLayer.id,
                                        option.id,
                                        false,
                                      );
                                    }}
                                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-400 dark:hover:bg-blue-950/60 dark:hover:text-blue-200"
                                  >
                                    Select
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Impact Tag Pills */}
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {option.impactTags.map((tag, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center rounded-md border border-slate-200/90 bg-slate-100/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-200"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>

                            {/* Pros & Cons Grid */}
                            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              <div className="rounded-xl border border-emerald-500/20 bg-emerald-50/45 p-2.5 dark:border-emerald-500/20 dark:bg-emerald-950/20">
                                <div className="mb-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                                  Pros
                                </div>
                                <ul className="space-y-1">
                                  {option.pros.map((pro, idx) => (
                                    <li
                                      key={idx}
                                      className="flex items-start gap-1.5 text-[11.5px] leading-snug text-slate-700 dark:text-slate-200"
                                    >
                                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                      <span>
                                        <SpecRichText text={pro} hoverOnly />
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              <div className="rounded-xl border border-amber-500/25 bg-amber-50/45 p-2.5 dark:border-amber-500/20 dark:bg-amber-950/20">
                                <div className="mb-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                                  Cons &amp; Limits
                                </div>
                                <ul className="space-y-1">
                                  {option.cons.map((con, idx) => (
                                    <li
                                      key={idx}
                                      className="flex items-start gap-1.5 text-[11.5px] leading-snug text-slate-700 dark:text-slate-200"
                                    >
                                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                      <span>
                                        <SpecRichText text={con} hoverOnly />
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>

                            {/* Trade-off Explanation with Hoverable SpecRichText */}
                            <div className="mt-2.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-950/50">
                              <div className="mb-0.5 flex items-center gap-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                <Info className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                                <span>Engineering Trade-Off</span>
                              </div>
                              <p className="text-[11.5px] leading-relaxed text-slate-700 dark:text-slate-300">
                                <SpecRichText text={option.tradeoffNote} hoverOnly />
                              </p>
                            </div>

                            {/* Grounded Citation Footer */}
                            <div className="mt-2 flex items-center gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              <BookOpen className="h-3 w-3 shrink-0 opacity-75" />
                              <span className="truncate" title={option.sourceCitation}>
                                {option.sourceCitation}
                              </span>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Right Column: Live End-to-End Stack Blueprint */}
            <aside className="flex flex-col border-t border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-950/60 lg:overflow-hidden lg:border-l lg:border-t-0">
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5">
                {/* Blueprint Heading & Matched Preset */}
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Stack Blueprint
                    </h4>
                    <span
                      className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold ${
                        previewProfile.matchedPreset
                          ? 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300'
                          : 'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300'
                      }`}
                    >
                      {previewProfile.matchedPreset
                        ? previewProfile.matchedPreset.shortName
                        : 'Custom Stack'}
                    </span>
                  </div>
                  <p className="font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
                    {previewProfile.activeEntityCount} active ·{' '}
                    {previewProfile.bypassedEntityCount} bypassed ·{' '}
                    {previewProfile.activeBusCount} buses
                  </p>
                </div>

                {/* Recent Auto-Adjustment Notice */}
                {autoAdjustedNotices.length > 0 && (
                  <div
                    data-stack-auto-adjusted="true"
                    className="space-y-1.5 rounded-xl border border-amber-500/35 bg-amber-50/90 p-2.5 text-[11px] dark:border-amber-400/35 dark:bg-amber-950/40"
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>
                        Auto-adjusted {autoAdjustedNotices.length}{' '}
                        {autoAdjustedNotices.length === 1 ? 'layer' : 'layers'}
                      </span>
                    </div>
                    <ul className="space-y-1 text-amber-900/90 dark:text-amber-100/90">
                      {autoAdjustedNotices.map((notice) => (
                        <li key={notice.layerId} className="leading-snug">
                          <span className="font-semibold">{notice.layerTitle}:</span>{' '}
                          <span className="line-through opacity-70">
                            {notice.fromLabel}
                          </span>{' '}
                          → <span className="font-semibold">{notice.toLabel}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 5-Axis Engineering Trade-Off Meters */}
                <div className="space-y-2 rounded-xl border border-slate-200/90 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/75">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Engineering Trade-Off Profile
                  </div>
                  <div className="space-y-2">
                    {METRIC_AXES.map((axis) => (
                      <MetricBarRow
                        key={axis.key}
                        label={axis.label}
                        value={previewProfile.scorecard[axis.key]}
                        barClass={axis.barClass}
                      />
                    ))}
                  </div>
                </div>

                {/* All 9 Layers At-a-Glance */}
                <div className="space-y-1 rounded-xl border border-slate-200/90 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900/75">
                  <div className="mb-1.5 flex items-center justify-between px-1">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Active Stack Chain
                    </span>
                    <span className="font-mono text-[9.5px] text-slate-400">
                      Click to edit
                    </span>
                  </div>
                  {previewProfile.selectedOptions.map(({ layer, option }) => {
                    const groupMeta = LAYER_GROUP_META[layer.layerGroup];
                    const isFocused = activeLayer?.id === layer.id;
                    return (
                      <button
                        key={layer.id}
                        type="button"
                        onClick={() => setActiveLayerId(layer.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[11px] transition-colors ${
                          isFocused
                            ? 'bg-blue-50 font-semibold text-blue-900 dark:bg-blue-950/60 dark:text-blue-200'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: groupMeta.dot }}
                          />
                          <span className="truncate text-slate-500 dark:text-slate-400">
                            {layer.order}. {layer.shortTitle}
                          </span>
                        </span>
                        <span className="max-w-[118px] truncate font-mono text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                          {option.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sticky Display Mode Toggle + Apply CTAs */}
              <div className="space-y-2.5 border-t border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#0F172A]">
                <div className="space-y-1">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    3D Canvas Bypassed Mode
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      data-stack-mode-btn="dim-bypassed"
                      onClick={() => setTargetDisplayMode('dim-bypassed')}
                      className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        targetDisplayMode === 'dim-bypassed'
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      <span>Dim Bypassed</span>
                    </button>
                    <button
                      type="button"
                      data-stack-mode-btn="hide-bypassed"
                      onClick={() => setTargetDisplayMode('hide-bypassed')}
                      className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        targetDisplayMode === 'hide-bypassed'
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <EyeOff className="h-3 w-3" />
                      <span>Hide Bypassed</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    data-apply-custom-stack="true"
                    onClick={() => onApplyCustomStack(targetDisplayMode)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <span>Apply Stack to 3D View</span>
                  </button>
                  <button
                    type="button"
                    data-stack-show-all-footer="true"
                    onClick={onShowAll}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Show All</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
