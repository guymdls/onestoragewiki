import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FolderOpen,
  HelpCircle,
  Info,
  Link2,
  Lock,
  Pencil,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  encodeStackSelection,
  getOptionAvailability,
  getOptionImpact,
  getOptionRequirements,
  type AutoAdjustedNotice,
  type OptionImpact,
  type OptionRequirement,
  type ResolvedStackProfile,
  type StackSelection,
} from '../../lib/stackConfigurator';
import type {
  AtlasDataset,
  Entity,
  StackConfiguratorDefinition,
  StackDisplayMode,
  StackLayerDefinition,
  StackLayerGroup,
  StackMetricScores,
  StackOption,
} from '../../schema/atlas';
import type { SavedStack, StackPreviewTarget } from '../../store/atlasStore';
import { SpecRichText } from './SpecRichText';

export interface StackBuilderPanelProps {
  isOpen: boolean;
  config: StackConfiguratorDefinition;
  dataset: AtlasDataset;
  displayMode: StackDisplayMode;
  selection: StackSelection;
  profile: ResolvedStackProfile;
  activeLayerId: string | null;
  autoAdjustedNotices: AutoAdjustedNotice[];
  savedStacks: SavedStack[];
  onClose: () => void;
  onSelectLayer: (layerId: string) => void;
  onSelectOption: (layerId: string, optionId: string, reconcile?: boolean) => void;
  onClearLayer: (layerId: string) => void;
  onClearAll: () => void;
  onDismissNotices: () => void;
  onSetPreview: (preview: StackPreviewTarget | null) => void;
  onSetDisplayMode: (mode: StackDisplayMode) => void;
  onSaveStack: (name: string) => SavedStack | null;
  onLoadSavedStack: (id: string) => void;
  onRenameSavedStack: (id: string, name: string) => void;
  onDeleteSavedStack: (id: string) => void;
  buildShareUrl: (stackCode: string, displayMode: StackDisplayMode) => string;
}

type BuilderTab = 'layers' | 'summary';

interface LayerGroupStyle {
  label: string;
  dot: string;
  pill: string;
}

const LAYER_GROUP_META: Record<StackLayerGroup, LayerGroupStyle> = {
  'host-sw': {
    label: 'Host SW',
    dot: '#0284C7',
    pill: 'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-200',
  },
  'host-hw': {
    label: 'Host HW',
    dot: '#7C3AED',
    pill: 'border-violet-500/30 bg-violet-500/10 text-violet-800 dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-200',
  },
  interconnect: {
    label: 'Interconnect',
    dot: '#D97706',
    pill: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200',
  },
  'nvme-protocol': {
    label: 'Protocol',
    dot: '#0891B2',
    pill: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-800 dark:border-cyan-400/30 dark:bg-cyan-500/15 dark:text-cyan-200',
  },
  'ssd-media': {
    label: 'Media & FTL',
    dot: '#059669',
    pill: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200',
  },
};

const METRIC_AXES: Array<{
  key: keyof StackMetricScores;
  label: string;
  shortLabel: string;
  dotActiveClass: string;
  barClass: string;
}> = [
  {
    key: 'latency',
    label: 'Latency',
    shortLabel: 'Lat',
    dotActiveClass: 'bg-sky-500 dark:bg-sky-400',
    barClass: 'bg-sky-500 dark:bg-sky-400',
  },
  {
    key: 'iops',
    label: 'IOPS',
    shortLabel: 'IOPS',
    dotActiveClass: 'bg-blue-600 dark:bg-blue-400',
    barClass: 'bg-blue-600 dark:bg-blue-400',
  },
  {
    key: 'cpuEfficiency',
    label: 'CPU Eff.',
    shortLabel: 'CPU',
    dotActiveClass: 'bg-violet-500 dark:bg-violet-400',
    barClass: 'bg-violet-500 dark:bg-violet-400',
  },
  {
    key: 'isolation',
    label: 'Isolation',
    shortLabel: 'Iso',
    dotActiveClass: 'bg-amber-500 dark:bg-amber-400',
    barClass: 'bg-amber-500 dark:bg-amber-400',
  },
  {
    key: 'wafEndurance',
    label: 'WAF / Endur.',
    shortLabel: 'WAF',
    dotActiveClass: 'bg-emerald-500 dark:bg-emerald-400',
    barClass: 'bg-emerald-500 dark:bg-emerald-400',
  },
];

function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopyText(text));
  }
  return Promise.resolve(fallbackCopyText(text));
}

function fallbackCopyText(text: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function formatImpactSegments(
  impact: OptionImpact,
  entityById: Map<string, Entity>,
  layerById: Map<string, StackLayerDefinition>,
  optionByLayerAndId: Map<string, Map<string, StackOption>>,
): {
  addsText: string | null;
  bypassesText: string | null;
  clearsText: string | null;
} {
  const addsCount = impact.addsEntityIds.length;
  const addsText =
    addsCount > 0
      ? `+${addsCount} ${addsCount === 1 ? 'block' : 'blocks'}`
      : null;

  let bypassesText: string | null = null;
  if (impact.bypassesEntityIds.length > 0) {
    const seenNames = new Set<string>();
    const names: string[] = [];
    for (const id of impact.bypassesEntityIds) {
      const ent = entityById.get(id);
      const label = ent?.shortLabel || ent?.name || id;
      if (!seenNames.has(label)) {
        seenNames.add(label);
        names.push(label);
      }
    }
    const maxShown = 3;
    const shown = names.slice(0, maxShown).join(', ');
    const extra = names.length - maxShown;
    bypassesText =
      extra > 0 ? `bypasses ${shown} +${extra}` : `bypasses ${shown}`;
  }

  let clearsText: string | null = null;
  if (impact.clearsDecided.length > 0) {
    const items = impact.clearsDecided.slice(0, 2).map((c) => {
      const layer = layerById.get(c.layerId);
      const opt = optionByLayerAndId.get(c.layerId)?.get(c.optionId);
      return `${layer?.shortTitle ?? c.layerTitle}: ${opt?.shortLabel ?? c.label}`;
    });
    const extra = impact.clearsDecided.length - items.length;
    clearsText =
      extra > 0
        ? `clears ${items.join(', ')} +${extra}`
        : `clears ${items.join(', ')}`;
  }

  return { addsText, bypassesText, clearsText };
}

function formatReconcileSummary(
  reconcilePatch: StackSelection,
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

function formatRequirementChipLabel(req: OptionRequirement): string {
  if (req.allowedShortLabels.length > 0 && req.allowedShortLabels.length <= 2) {
    return `Requires ${req.layerShortTitle}: ${req.allowedShortLabels.join(' / ')}`;
  }
  if (req.blockingShortLabels.length > 0 && req.blockingShortLabels.length <= 2) {
    return `Requires ${req.layerShortTitle} ≠ ${req.blockingShortLabels.join(' / ')}`;
  }
  return `Requires ${req.layerShortTitle} change`;
}

function MiniMetricDotsRow({ metrics }: { metrics: StackMetricScores }) {
  return (
    <div
      data-option-metric-dots="true"
      className="grid grid-cols-5 divide-x divide-slate-200/80 rounded-lg border border-slate-200/75 bg-slate-50/80 py-1.5 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/50"
    >
      {METRIC_AXES.map((axis) => {
        const score = Math.max(0, Math.min(5, Math.round(metrics[axis.key])));
        return (
          <div
            key={axis.key}
            title={`${axis.label}: ${score}/5`}
            className="flex flex-col items-center gap-1 px-1"
          >
            <div className="flex w-full items-center justify-between gap-0.5 font-mono text-[9px] leading-none text-slate-500 dark:text-slate-400">
              <span>{axis.shortLabel}</span>
              <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                {score}
              </span>
            </div>
            <div className="flex items-center gap-[2px]" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((pip) => (
                <span
                  key={pip}
                  className={`h-1.5 w-1.5 rounded-full ${
                    pip <= score
                      ? axis.dotActiveClass
                      : 'bg-slate-200 dark:bg-slate-700/80'
                  }`}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ScorecardBarRow({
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
    <div className="grid grid-cols-[74px_1fr_32px] items-center gap-2 text-[11px]">
      <span className="truncate font-medium text-slate-600 dark:text-slate-300">
        {label}
      </span>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/85 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-right font-mono text-[10.5px] font-semibold tabular-nums text-slate-800 dark:text-slate-100">
        {clamped.toFixed(1)}
      </span>
    </div>
  );
}

export function StackBuilderPanel({
  isOpen,
  config,
  dataset,
  displayMode,
  selection,
  profile,
  activeLayerId,
  autoAdjustedNotices,
  savedStacks,
  onClose,
  onSelectLayer,
  onSelectOption,
  onClearLayer,
  onClearAll,
  onDismissNotices,
  onSetPreview,
  onSetDisplayMode,
  onSaveStack,
  onLoadSavedStack,
  onRenameSavedStack,
  onDeleteSavedStack,
  buildShareUrl,
}: StackBuilderPanelProps) {
  const sortedLayers = useMemo(
    () => [...config.layers].sort((a, b) => a.order - b.order),
    [config.layers],
  );

  const [activeTab, setActiveTab] = useState<BuilderTab>('layers');
  const [whyOpen, setWhyOpen] = useState(false);
  const [showUnavailable, setShowUnavailable] = useState(true);
  const [expandedOptionIds, setExpandedOptionIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [saveInputOpen, setSaveInputOpen] = useState(false);
  const [saveNameDraft, setSaveNameDraft] = useState('');
  const [saveFeedback, setSaveFeedback] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const saveInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const entityById = useMemo(
    () => new Map<string, Entity>(dataset.entities.map((e) => [e.id, e])),
    [dataset.entities],
  );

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
    if (!activeLayerId) return 0;
    const idx = sortedLayers.findIndex((l) => l.id === activeLayerId);
    return idx >= 0 ? idx : 0;
  }, [sortedLayers, activeLayerId]);

  const activeLayer = sortedLayers[activeLayerIndex] ?? null;

  // Switching layers returns to Layers tab, collapses verbose drawers, and scrolls to top
  useEffect(() => {
    if (!isOpen || !activeLayerId) return;
    setActiveTab('layers');
    setWhyOpen(false);
    setExpandedOptionIds(new Set());
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeLayerId, isOpen]);

  useEffect(() => {
    if (saveInputOpen) {
      const t = window.setTimeout(() => saveInputRef.current?.focus(), 20);
      return () => window.clearTimeout(t);
    }
  }, [saveInputOpen]);

  useEffect(() => {
    if (renamingId) {
      const t = window.setTimeout(() => renameInputRef.current?.focus(), 20);
      return () => window.clearTimeout(t);
    }
  }, [renamingId]);

  // Clear preview on unmount or panel close
  useEffect(() => {
    if (!isOpen) {
      onSetPreview(null);
    }
  }, [isOpen, onSetPreview]);

  const conflictLayerIds = useMemo(
    () =>
      new Set(
        autoAdjustedNotices
          .filter((n) => n.action === 'cleared')
          .map((n) => n.layerId),
      ),
    [autoAdjustedNotices],
  );

  // Precompute option availability, requirements, and impact deltas for the active layer
  const activeLayerOptionsData = useMemo(() => {
    if (!activeLayer) return [];
    return activeLayer.options.map((option) => {
      const availability = getOptionAvailability(
        config,
        selection,
        activeLayer.id,
        option.id,
      );
      const requirements = getOptionRequirements(
        config,
        activeLayer.id,
        option.id,
        selection,
      );
      const isSelected = selection[activeLayer.id] === option.id;
      const impact = isSelected
        ? null
        : getOptionImpact(
            dataset,
            config,
            selection,
            activeLayer.id,
            option.id,
            displayMode,
          );
      return {
        option,
        availability,
        requirements,
        isSelected,
        impact,
      };
    });
  }, [activeLayer, config, dataset, selection, displayMode]);

  const unavailableCount = useMemo(
    () => activeLayerOptionsData.filter((d) => !d.availability.enabled).length,
    [activeLayerOptionsData],
  );

  const visibleOptionEntries = useMemo(
    () =>
      showUnavailable
        ? activeLayerOptionsData
        : activeLayerOptionsData.filter(
            (d) => d.availability.enabled || d.isSelected,
          ),
    [activeLayerOptionsData, showUnavailable],
  );

  if (!isOpen || sortedLayers.length === 0) return null;

  const decidedCount = profile.decidedCount;
  const totalLayers = profile.totalLayers;

  const toggleDetails = (optionId: string) => {
    setExpandedOptionIds((prev) => {
      const next = new Set(prev);
      if (next.has(optionId)) next.delete(optionId);
      else next.add(optionId);
      return next;
    });
  };

  const handleJumpToLayer = (layerId: string) => {
    onSetPreview(null);
    onSelectLayer(layerId);
    setActiveTab('layers');
    setWhyOpen(false);
    setExpandedOptionIds(new Set());
  };

  const handlePrevLayer = () => {
    const prev = sortedLayers[activeLayerIndex - 1];
    if (prev) handleJumpToLayer(prev.id);
  };

  const handleNextLayer = () => {
    const next = sortedLayers[activeLayerIndex + 1];
    if (next) {
      handleJumpToLayer(next.id);
    } else {
      onSetPreview(null);
      setActiveTab('summary');
    }
  };

  const handleSkipLayer = () => {
    if (activeLayer && selection[activeLayer.id] !== undefined) {
      onClearLayer(activeLayer.id);
    }
    handleNextLayer();
  };

  const handleCopyShareLink = async () => {
    const code = encodeStackSelection(config, selection);
    const url = buildShareUrl(code, displayMode);
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 1800);
    }
  };

  const handleConfirmSave = () => {
    const created = onSaveStack(saveNameDraft);
    if (created) {
      setSaveNameDraft('');
      setSaveInputOpen(false);
      setSaveFeedback(true);
      window.setTimeout(() => setSaveFeedback(false), 1800);
    }
  };

  const handleCommitRename = () => {
    if (renamingId && renameDraft.trim()) {
      onRenameSavedStack(renamingId, renameDraft.trim());
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  return (
    <aside
      aria-label="Your Storage Setup"
      data-stack-builder-panel="true"
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-white text-slate-900 shadow-2xl dark:bg-[#0F172A] dark:text-slate-100 md:absolute md:inset-y-0 md:left-0 md:right-auto md:z-30 md:w-[390px] md:border-r md:border-slate-200/90 md:bg-white/98 md:backdrop-blur-md md:dark:border-slate-800 md:dark:bg-[#0F172A]/98"
    >
      {/* Compact Header */}
      <div className="shrink-0 border-b border-slate-200/90 bg-white/95 px-3.5 pt-2.5 pb-2 dark:border-slate-800 dark:bg-[#0F172A]/95">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600/10 text-blue-600 ring-1 ring-blue-600/20 dark:bg-blue-500/20 dark:text-blue-300 dark:ring-blue-400/25">
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </div>
            <h2
              data-builder-header-title="true"
              className="truncate font-display text-[13.5px] font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Your Setup ·{' '}
              <span className="font-mono text-blue-600 dark:text-blue-400">
                {decidedCount}/{totalLayers}
              </span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            data-builder-close="true"
            aria-label="Close setup editor"
            title="Close (Esc)"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs: Layers | Summary */}
        <div
          role="tablist"
          aria-label="Setup editor tabs"
          className="mt-2 grid grid-cols-2 gap-1 rounded-lg border border-slate-200/90 bg-slate-100/90 p-0.5 dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'layers'}
            data-builder-tab="layers"
            onClick={() => {
              onSetPreview(null);
              setActiveTab('layers');
            }}
            className={`truncate rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
              activeTab === 'layers'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Layers
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'summary'}
            data-builder-tab="summary"
            onClick={() => {
              onSetPreview(null);
              setActiveTab('summary');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
              activeTab === 'summary'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <span>Summary</span>
            {savedStacks.length > 0 && (
              <span className="rounded-full bg-blue-500/15 px-1.5 font-mono text-[9.5px] tabular-nums text-blue-700 dark:text-blue-300">
                {savedStacks.length}
              </span>
            )}
          </button>
        </div>

        {/* Top-Down Progress Stepper (1..N) */}
        <div
          aria-label="Setup layer progress"
          data-builder-stepper="true"
          className="mt-2.5 flex items-center justify-between gap-0.5"
        >
          {sortedLayers.map((layer, idx) => {
            const optId = selection[layer.id];
            const isDecided = optId !== undefined;
            const isConflict = conflictLayerIds.has(layer.id);
            const isCurrent =
              activeTab === 'layers' && activeLayer?.id === layer.id;
            const chosenOpt = isDecided
              ? optionByLayerAndId.get(layer.id)?.get(optId)
              : undefined;

            return (
              <div key={layer.id} className="flex min-w-0 flex-1 items-center">
                <button
                  type="button"
                  data-stepper-layer-id={layer.id}
                  data-stepper-state={
                    isConflict
                      ? 'conflict'
                      : isDecided
                        ? 'decided'
                        : 'undecided'
                  }
                  onClick={() => handleJumpToLayer(layer.id)}
                  title={`${layer.order}. ${layer.title} — ${
                    isConflict
                      ? 'Cleared due to conflict (click to choose)'
                      : chosenOpt
                        ? chosenOpt.label
                        : 'Undecided'
                  }`}
                  className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold transition-all ${
                    isConflict
                      ? 'border-2 border-amber-500 bg-amber-500/20 text-amber-800 dark:border-amber-400 dark:bg-amber-500/25 dark:text-amber-200'
                      : isDecided
                        ? 'bg-blue-600 text-white shadow-sm hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400'
                        : 'border-2 border-slate-300 bg-white text-slate-500 hover:border-blue-400 hover:text-blue-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-blue-400 dark:hover:text-blue-300'
                  } ${
                    isCurrent
                      ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-white dark:ring-blue-400 dark:ring-offset-[#0F172A]'
                      : ''
                  }`}
                >
                  {isDecided && !isConflict ? (
                    <span className="sr-only">{layer.order} decided</span>
                  ) : null}
                  {layer.order}
                </button>

                {idx < sortedLayers.length - 1 && (
                  <div
                    aria-hidden="true"
                    className={`h-[2px] flex-1 transition-colors ${
                      isDecided
                        ? 'bg-blue-500/55 dark:bg-blue-400/45'
                        : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Auto-Cleared / Auto-Switched Compatibility Notices */}
      {autoAdjustedNotices.length > 0 && (
        <div
          data-stack-auto-adjusted="true"
          className="shrink-0 border-b border-amber-500/35 bg-amber-50/95 px-3.5 py-2 text-[11px] text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/45 dark:text-amber-100"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {autoAdjustedNotices.every((n) => n.action === 'cleared')
                  ? `Cleared ${autoAdjustedNotices.length} conflicting ${
                      autoAdjustedNotices.length === 1 ? 'layer' : 'layers'
                    }`
                  : `Updated ${autoAdjustedNotices.length} ${
                      autoAdjustedNotices.length === 1 ? 'layer' : 'layers'
                    } for compatibility`}
              </span>
            </div>
            <button
              type="button"
              onClick={onDismissNotices}
              aria-label="Dismiss compatibility notice"
              className="rounded p-0.5 text-amber-700/75 hover:bg-amber-200/50 hover:text-amber-950 dark:text-amber-300/75 dark:hover:bg-amber-900/50 dark:hover:text-amber-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <ul className="mt-1.5 space-y-1">
            {autoAdjustedNotices.map((notice) => {
              const targetLayer = layerById.get(notice.layerId);
              return (
                <li
                  key={`${notice.layerId}:${notice.action}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white/75 px-2 py-1 dark:bg-slate-900/60"
                >
                  <div className="min-w-0 flex-1 leading-snug">
                    <span className="font-semibold">
                      {targetLayer?.shortTitle ?? notice.layerTitle}:
                    </span>{' '}
                    {notice.action === 'cleared' ? (
                      <span>
                        cleared{' '}
                        <span className="line-through opacity-75">
                          {notice.fromLabel}
                        </span>
                      </span>
                    ) : (
                      <span>
                        <span className="line-through opacity-75">
                          {notice.fromLabel}
                        </span>{' '}
                        → <span className="font-semibold">{notice.toLabel}</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    data-jump-conflict-layer={notice.layerId}
                    onClick={() => handleJumpToLayer(notice.layerId)}
                    className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-amber-600 px-2 py-0.5 font-mono text-[10px] font-semibold text-white transition-colors hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                  >
                    <span>{notice.action === 'cleared' ? 'Fix' : 'View'}</span>
                    <ArrowRight className="h-2.5 w-2.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Scrollable Main Content: Layers OR Summary */}
      <div
        ref={scrollContainerRef}
        className="min-h-0 flex-1 overflow-y-auto bg-slate-50/70 p-3.5 dark:bg-slate-950/45"
      >
        {activeTab === 'layers' && activeLayer ? (
          <div className="space-y-3" data-builder-layer-view={activeLayer.id}>
            {/* Layer Context Header (whyItMatters collapsed by default) */}
            <div className="space-y-1.5 rounded-xl border border-slate-200/90 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-white dark:bg-slate-100 dark:text-slate-900">
                    Layer {activeLayer.order}/{totalLayers}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold ${
                      LAYER_GROUP_META[activeLayer.layerGroup]?.pill ??
                      'border-slate-300 bg-slate-100 text-slate-700'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor:
                          LAYER_GROUP_META[activeLayer.layerGroup]?.dot ?? '#64748B',
                      }}
                    />
                    {LAYER_GROUP_META[activeLayer.layerGroup]?.label ??
                      activeLayer.layerGroup}
                  </span>
                </div>

                {selection[activeLayer.id] ? (
                  <button
                    type="button"
                    onClick={() => onClearLayer(activeLayer.id)}
                    title="Clear this layer back to undecided"
                    className="inline-flex items-center gap-1 rounded-full border border-blue-500/35 bg-blue-50 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-400/35 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-900/70"
                  >
                    <Check className="h-2.5 w-2.5" />
                    <span className="max-w-[110px] truncate">
                      {optionByLayerAndId
                        .get(activeLayer.id)
                        ?.get(selection[activeLayer.id])?.shortLabel ??
                        selection[activeLayer.id]}
                    </span>
                    <X className="h-2.5 w-2.5 opacity-75" />
                  </button>
                ) : (
                  <span className="rounded-full border border-dashed border-slate-300 px-2 py-0.5 font-mono text-[9.5px] font-medium text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    Undecided
                  </span>
                )}
              </div>

              <h3
                data-builder-layer-question="true"
                className="font-display text-[14px] font-bold leading-snug text-slate-900 dark:text-white"
              >
                {activeLayer.question}
              </h3>

              <div>
                <button
                  type="button"
                  data-builder-why-toggle="true"
                  aria-expanded={whyOpen}
                  onClick={() => setWhyOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 transition-colors hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300"
                >
                  <HelpCircle className="h-3 w-3" />
                  <span>Why this matters</span>
                  <ChevronDown
                    className={`h-3 w-3 transition-transform ${
                      whyOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {whyOpen && (
                  <p
                    data-builder-layer-why="true"
                    className="mt-1.5 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300"
                  >
                    <SpecRichText text={activeLayer.whyItMatters} hoverOnly />
                  </p>
                )}
              </div>
            </div>

            {/* Options Toolbar + Show Unavailable Toggle */}
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Options ({activeLayer.options.length - unavailableCount}/
                {activeLayer.options.length} available)
              </span>

              {unavailableCount > 0 && (
                <label
                  data-show-unavailable-toggle="true"
                  className="inline-flex cursor-pointer select-none items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                >
                  <input
                    type="checkbox"
                    checked={showUnavailable}
                    onChange={(e) => setShowUnavailable(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-800"
                  />
                  <span>Show unavailable ({unavailableCount})</span>
                </label>
              )}
            </div>

            {/* Compact Scannable Option Cards */}
            <div className="space-y-2">
              {visibleOptionEntries.map(
                ({ option, availability, requirements, isSelected, impact }) => {
                  const isDisabled = !availability.enabled;
                  const isExpanded = expandedOptionIds.has(option.id);
                  const blockingReqs = requirements.filter(
                    (r) => r.currentlyBlocked,
                  );
                  const displayedReqs =
                    blockingReqs.length > 0 ? blockingReqs : requirements;

                  const reqsByLayer: OptionRequirement[] = [];
                  const seenReqLayers = new Set<string>();
                  for (const req of displayedReqs) {
                    if (!seenReqLayers.has(req.layerId)) {
                      seenReqLayers.add(req.layerId);
                      reqsByLayer.push(req);
                    }
                  }

                  const reconcileSummary =
                    isDisabled && availability.reconcilePatch
                      ? formatReconcileSummary(
                          availability.reconcilePatch,
                          layerById,
                          optionByLayerAndId,
                        )
                      : [];

                  const impactSegments =
                    impact && !isSelected
                      ? formatImpactSegments(
                          impact,
                          entityById,
                          layerById,
                          optionByLayerAndId,
                        )
                      : null;

                  const hasImpactText = Boolean(
                    impactSegments &&
                      (impactSegments.addsText ||
                        impactSegments.bypassesText ||
                        impactSegments.clearsText),
                  );

                  const compactTags = option.impactTags.slice(0, 2);
                  const extraTags = option.impactTags.slice(2);

                  const handleCardClick = () => {
                    if (isDisabled) return;
                    if (isSelected) {
                      onClearLayer(activeLayer.id);
                    } else {
                      onSelectOption(activeLayer.id, option.id, false);
                    }
                  };

                  const handleStartPreview = () => {
                    if (!isDisabled && !isSelected) {
                      onSetPreview({
                        layerId: activeLayer.id,
                        optionId: option.id,
                      });
                    }
                  };

                  const handleEndPreview = () => {
                    onSetPreview(null);
                  };

                  return (
                    <article
                      key={option.id}
                      data-stack-option-id={option.id}
                      data-stack-option-selected={isSelected ? 'true' : 'false'}
                      data-stack-option-disabled={isDisabled ? 'true' : 'false'}
                      tabIndex={isDisabled ? -1 : 0}
                      onClick={handleCardClick}
                      onKeyDown={(e) => {
                        if (
                          !isDisabled &&
                          (e.key === 'Enter' || e.key === ' ') &&
                          e.target === e.currentTarget
                        ) {
                          e.preventDefault();
                          handleCardClick();
                        }
                      }}
                      onMouseEnter={handleStartPreview}
                      onMouseLeave={handleEndPreview}
                      onFocus={handleStartPreview}
                      onBlur={handleEndPreview}
                      className={`rounded-xl border p-3 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        isDisabled
                          ? 'border-dashed border-slate-300/90 bg-slate-100/75 dark:border-slate-700/90 dark:bg-slate-900/45'
                          : isSelected
                            ? 'cursor-pointer border-blue-500 bg-blue-50/55 shadow-sm ring-1 ring-blue-500/30 dark:border-blue-400 dark:bg-blue-950/35'
                            : 'cursor-pointer border-slate-200/95 bg-white shadow-sm hover:border-blue-400 hover:bg-white dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-blue-500/70 dark:hover:bg-slate-900'
                      }`}
                    >
                      {/* Top Title + Selection / Lock Indicator */}
                      <div
                        className={`flex items-start justify-between gap-2 ${
                          isDisabled ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <h4 className="font-display text-[13px] font-bold leading-snug text-slate-900 dark:text-slate-50">
                            {option.label}
                          </h4>
                          <p
                            title={option.tagline}
                            className={`mt-0.5 text-[11.5px] leading-snug text-slate-600 dark:text-slate-300 ${
                              isExpanded ? '' : 'line-clamp-1'
                            }`}
                          >
                            <SpecRichText text={option.tagline} hoverOnly />
                          </p>
                        </div>

                        <div className="shrink-0 pt-0.5">
                          {isSelected ? (
                            <span
                              title="Selected — click card again to undecide"
                              className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-white shadow-sm dark:bg-blue-500"
                            >
                              <Check className="h-2.5 w-2.5" />
                              Chosen
                            </span>
                          ) : isDisabled ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-200/80 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                              <Lock className="h-2.5 w-2.5" />
                              Locked
                            </span>
                          ) : (
                            <span
                              aria-hidden="true"
                              className="inline-block h-4 w-4 rounded-full border-2 border-slate-300 dark:border-slate-600"
                            />
                          )}
                        </div>
                      </div>

                      {/* 2 Compact Impact Tags */}
                      <div
                        className={`mt-1.5 flex flex-wrap gap-1 ${
                          isDisabled ? 'opacity-65' : ''
                        }`}
                      >
                        {compactTags.map((tag, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center rounded border border-slate-200/90 bg-slate-100/90 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-200"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      {/* "Choosing this will…" Compact 1-Liner */}
                      {!isDisabled && (
                        <div
                          data-option-impact-line={option.id}
                          className="mt-2 rounded-lg border border-slate-200/80 bg-slate-50/90 px-2 py-1 text-[10.5px] leading-snug text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300"
                        >
                          {isSelected ? (
                            <span className="flex items-center justify-between gap-2 text-blue-700 dark:text-blue-300">
                              <span className="font-medium">
                                Active in your setup
                              </span>
                              <span className="font-mono text-[9.5px] opacity-80">
                                Click to clear
                              </span>
                            </span>
                          ) : (
                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                              <span className="font-semibold text-slate-500 dark:text-slate-400">
                                Choosing this will:
                              </span>
                              {hasImpactText && impactSegments ? (
                                <>
                                  {impactSegments.addsText && (
                                    <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                      {impactSegments.addsText}
                                    </span>
                                  )}
                                  {impactSegments.addsText &&
                                    (impactSegments.bypassesText ||
                                      impactSegments.clearsText) && (
                                      <span className="text-slate-400">·</span>
                                    )}
                                  {impactSegments.bypassesText && (
                                    <span className="text-[10px] text-slate-700 dark:text-slate-200">
                                      {impactSegments.bypassesText}
                                    </span>
                                  )}
                                  {impactSegments.bypassesText &&
                                    impactSegments.clearsText && (
                                      <span className="text-slate-400">·</span>
                                    )}
                                  {impactSegments.clearsText && (
                                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                                      {impactSegments.clearsText}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                  keep current active blocks
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Unavailable Requirements Chips + Switch Compatible */}
                      {isDisabled && (
                        <div
                          data-stack-disabled-banner={option.id}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2 space-y-1.5 rounded-lg border border-amber-500/40 bg-amber-50/95 p-2 text-[11px] text-amber-950 dark:border-amber-400/35 dark:bg-amber-950/45 dark:text-amber-100"
                        >
                          {reqsByLayer.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {reqsByLayer.map((req) => (
                                <button
                                  key={req.layerId}
                                  type="button"
                                  data-requirement-chip-layer={req.layerId}
                                  onClick={() => handleJumpToLayer(req.layerId)}
                                  title={`Jump to ${req.layerTitle}`}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-600/35 bg-white/90 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-amber-900 transition-colors hover:border-amber-600 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-slate-900/80 dark:text-amber-200 dark:hover:bg-amber-900/50"
                                >
                                  <span>{formatRequirementChipLabel(req)}</span>
                                  <ArrowRight className="h-2.5 w-2.5 opacity-75" />
                                </button>
                              ))}
                            </div>
                          )}

                          {availability.reconcilePatch &&
                            Object.keys(availability.reconcilePatch).length >
                              0 && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                {reconcileSummary.length > 0 && (
                                  <span className="font-mono text-[9.5px] text-amber-800 dark:text-amber-300">
                                    Adjusts: {reconcileSummary.join(' · ')}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  data-switch-compatible-id={option.id}
                                  onClick={() =>
                                    onSelectOption(
                                      activeLayer.id,
                                      option.id,
                                      true,
                                    )
                                  }
                                  onMouseEnter={() =>
                                    onSetPreview({
                                      layerId: activeLayer.id,
                                      optionId: option.id,
                                    })
                                  }
                                  onMouseLeave={() => onSetPreview(null)}
                                  onFocus={() =>
                                    onSetPreview({
                                      layerId: activeLayer.id,
                                      optionId: option.id,
                                    })
                                  }
                                  onBlur={() => onSetPreview(null)}
                                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[10.5px] font-semibold text-white shadow-sm transition-colors hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                                >
                                  <span>Switch compatible</span>
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                        </div>
                      )}

                      {/* Collapsed-by-default Details Drawer (Metrics / Pros / Cons / Trade-off / Citation) */}
                      <div
                        className="mt-2 border-t border-slate-100 pt-1.5 dark:border-slate-800/80"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          data-option-details-toggle={option.id}
                          aria-expanded={isExpanded}
                          onClick={() => toggleDetails(option.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 transition-colors hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3 w-3" />
                          ) : (
                            <ChevronRight className="h-3 w-3" />
                          )}
                          <span>{isExpanded ? 'Hide details' : 'Details'}</span>
                        </button>

                        {isExpanded && (
                          <div
                            data-option-details-body={option.id}
                            className="mt-2 space-y-2 text-[11px]"
                          >
                            {extraTags.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {extraTags.map((tag, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}

                            <MiniMetricDotsRow metrics={option.metrics} />

                            <div className="rounded-lg border border-emerald-500/20 bg-emerald-50/50 p-2 dark:border-emerald-500/20 dark:bg-emerald-950/25">
                              <div className="mb-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                                Pros
                              </div>
                              <ul className="space-y-1">
                                {option.pros.map((pro, idx) => (
                                  <li
                                    key={idx}
                                    className="flex items-start gap-1.5 leading-snug text-slate-700 dark:text-slate-200"
                                  >
                                    <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    <span>
                                      <SpecRichText text={pro} hoverOnly />
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="rounded-lg border border-amber-500/25 bg-amber-50/50 p-2 dark:border-amber-500/20 dark:bg-amber-950/25">
                              <div className="mb-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                                Cons &amp; Limits
                              </div>
                              <ul className="space-y-1">
                                {option.cons.map((con, idx) => (
                                  <li
                                    key={idx}
                                    className="flex items-start gap-1.5 leading-snug text-slate-700 dark:text-slate-200"
                                  >
                                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
                                    <span>
                                      <SpecRichText text={con} hoverOnly />
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="rounded-lg border border-slate-200/80 bg-slate-50/85 p-2 dark:border-slate-800 dark:bg-slate-950/60">
                              <div className="mb-0.5 flex items-center gap-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                <Info className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                                <span>Trade-Off</span>
                              </div>
                              <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                                <SpecRichText
                                  text={option.tradeoffNote}
                                  hoverOnly
                                />
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              <BookOpen className="h-3 w-3 shrink-0 opacity-75" />
                              <span
                                className="truncate"
                                title={option.sourceCitation}
                              >
                                {option.sourceCitation}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                },
              )}

              {visibleOptionEntries.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white/80 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
                  All options in this layer are currently blocked by other choices.
                  Enable <span className="font-semibold">Show unavailable</span> to
                  inspect requirements or switch compatible layers.
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Summary Tab */
          <div className="space-y-3.5" data-builder-summary-view="true">
            {/* Active / Bypassed Counts */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-slate-200/90 bg-white px-2.5 py-2 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
                <div className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {profile.activeEntityCount}
                </div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Active blocks
                </div>
              </div>
              <div className="rounded-xl border border-slate-200/90 bg-white px-2.5 py-2 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
                <div className="font-mono text-sm font-bold tabular-nums text-amber-700 dark:text-amber-400">
                  {profile.bypassedEntityCount}
                </div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {displayMode === 'hide-bypassed' ? 'Hidden' : 'Dimmed'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200/90 bg-white px-2.5 py-2 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
                <div className="font-mono text-sm font-bold tabular-nums text-sky-700 dark:text-sky-400">
                  {profile.activeBusCount}
                </div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Active links
                </div>
              </div>
            </div>

            {/* Live Scorecard (Decided Layers Only) */}
            <div className="space-y-2 rounded-xl border border-slate-200/90 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Trade-Off Scorecard
                </span>
                <span className="font-mono text-[9.5px] text-slate-400 dark:text-slate-500">
                  {decidedCount > 0
                    ? `${decidedCount} decided ${decidedCount === 1 ? 'layer' : 'layers'}`
                    : 'No layers decided'}
                </span>
              </div>

              {profile.scorecard ? (
                <div className="space-y-1.5" data-summary-scorecard="true">
                  {METRIC_AXES.map((axis) => (
                    <ScorecardBarRow
                      key={axis.key}
                      label={axis.label}
                      value={profile.scorecard![axis.key]}
                      barClass={axis.barClass}
                    />
                  ))}
                </div>
              ) : (
                <p className="py-1 text-[11.5px] text-slate-500 dark:text-slate-400">
                  Choose one or more layers to compute your setup&apos;s live
                  latency, IOPS, CPU, isolation, and WAF profile.
                </p>
              )}
            </div>

            {/* All Layers List */}
            <div className="space-y-1 rounded-xl border border-slate-200/90 bg-white p-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
              <div className="mb-1 flex items-center justify-between px-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Layers ({decidedCount}/{totalLayers})
                </span>
                <span className="font-mono text-[9.5px] text-slate-400">
                  Click to edit
                </span>
              </div>

              {sortedLayers.map((layer) => {
                const chosenId = selection[layer.id];
                const chosenOpt = chosenId
                  ? optionByLayerAndId.get(layer.id)?.get(chosenId)
                  : undefined;
                const groupMeta = LAYER_GROUP_META[layer.layerGroup];
                const isConflict = conflictLayerIds.has(layer.id);

                return (
                  <div
                    key={layer.id}
                    data-summary-layer-row={layer.id}
                    className="flex items-center gap-1 rounded-lg transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70"
                  >
                    <button
                      type="button"
                      onClick={() => handleJumpToLayer(layer.id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2 py-1.5 text-left text-[11.5px]"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor: groupMeta?.dot ?? '#64748B',
                          }}
                        />
                        <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                          {layer.order}. {layer.shortTitle}
                        </span>
                      </span>

                      {chosenOpt ? (
                        <span className="max-w-[140px] truncate rounded-md bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-200">
                          {chosenOpt.shortLabel}
                        </span>
                      ) : (
                        <span
                          className={`rounded-md border border-dashed px-1.5 py-0.5 font-mono text-[9.5px] font-medium ${
                            isConflict
                              ? 'border-amber-500/60 text-amber-700 dark:text-amber-300'
                              : 'border-slate-300 text-slate-400 dark:border-slate-700 dark:text-slate-500'
                          }`}
                        >
                          {isConflict ? 'Cleared' : 'Undecided'}
                        </span>
                      )}
                    </button>

                    {chosenOpt && (
                      <button
                        type="button"
                        onClick={() => onClearLayer(layer.id)}
                        aria-label={`Clear ${layer.shortTitle}`}
                        title={`Undecide ${layer.shortTitle}`}
                        className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Saved Stacks List */}
            <div
              data-saved-stacks-section="true"
              className="space-y-2 rounded-xl border border-slate-200/90 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/80"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Bookmark className="h-3 w-3" />
                  <span>Saved Setups ({savedStacks.length})</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSaveInputOpen(true)}
                  className="font-mono text-[10px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  + Save current
                </button>
              </div>

              {savedStacks.length === 0 ? (
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                  No saved setups yet. Use{' '}
                  <span className="font-semibold">Save stack…</span> below to keep
                  this configuration in your browser.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {savedStacks.map((saved) => {
                    const count = Object.keys(saved.selection).length;
                    const isRenaming = renamingId === saved.id;
                    return (
                      <li
                        key={saved.id}
                        data-saved-stack-id={saved.id}
                        className="rounded-lg border border-slate-200/85 bg-slate-50/75 p-2 dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        {isRenaming ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={renameInputRef}
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCommitRename();
                                if (e.key === 'Escape') {
                                  setRenamingId(null);
                                  setRenameDraft('');
                                }
                              }}
                              aria-label="Rename saved stack"
                              className="min-w-0 flex-1 rounded-md border border-blue-400 bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none dark:bg-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={handleCommitRename}
                              className="rounded-md bg-blue-600 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-blue-700"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(null);
                                setRenameDraft('');
                              }}
                              className="rounded-md px-1.5 py-1 text-[10.5px] text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                                {saved.name}
                              </div>
                              <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                {count}/{totalLayers} layers ·{' '}
                                {saved.displayMode === 'hide-bypassed'
                                  ? 'Hide bypassed'
                                  : 'Dim bypassed'}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                data-load-saved-stack={saved.id}
                                onClick={() => onLoadSavedStack(saved.id)}
                                title="Load this saved stack"
                                className="inline-flex items-center gap-1 rounded-md border border-blue-500/40 bg-blue-50 px-2 py-1 text-[10.5px] font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-400/40 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-900/80"
                              >
                                <FolderOpen className="h-3 w-3" />
                                <span>Load</span>
                              </button>
                              <button
                                type="button"
                                data-rename-saved-stack={saved.id}
                                onClick={() => {
                                  setRenamingId(saved.id);
                                  setRenameDraft(saved.name);
                                }}
                                aria-label={`Rename ${saved.name}`}
                                title="Rename saved stack"
                                className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                data-delete-saved-stack={saved.id}
                                onClick={() => onDeleteSavedStack(saved.id)}
                                aria-label={`Delete ${saved.name}`}
                                title="Delete saved stack"
                                className="rounded-md p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-700 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Inline Save Stack Name Input Bar */}
      {saveInputOpen && (
        <div
          data-save-stack-bar="true"
          className="shrink-0 border-t border-blue-500/30 bg-blue-50/85 px-3.5 py-2 dark:border-blue-400/30 dark:bg-blue-950/50"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleConfirmSave();
            }}
            className="flex items-center gap-1.5"
          >
            <input
              ref={saveInputRef}
              type="text"
              value={saveNameDraft}
              onChange={(e) => setSaveNameDraft(e.target.value)}
              placeholder={`Name this setup (e.g. Custom Stack ${savedStacks.length + 1})`}
              aria-label="Custom setup name"
              className="min-w-0 flex-1 rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-blue-500/50 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              data-save-stack-confirm="true"
              className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setSaveInputOpen(false);
                setSaveNameDraft('');
              }}
              className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-blue-100 dark:text-slate-300 dark:hover:bg-blue-900/60"
              aria-label="Cancel saving setup"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Sticky Footer Controls */}
      <div className="shrink-0 space-y-2 border-t border-slate-200/90 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-[#0F172A]">
        {/* Row 1: Step Navigation (Layers Tab) */}
        {activeTab === 'layers' && (
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              disabled={activeLayerIndex <= 0}
              onClick={handlePrevLayer}
              data-builder-prev="true"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>

            <button
              type="button"
              onClick={handleSkipLayer}
              data-builder-skip="true"
              title="Leave this layer undecided and continue"
              className="inline-flex min-w-0 items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:bg-slate-800/70"
            >
              <SkipForward className="h-3 w-3 shrink-0" />
              <span className="truncate">Skip</span>
            </button>

            <button
              type="button"
              onClick={handleNextLayer}
              data-builder-next="true"
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11.5px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
            >
              <span>
                {activeLayerIndex >= sortedLayers.length - 1
                  ? 'Summary'
                  : 'Next'}
              </span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Row 2: Hide | Dim Toggle + Save / Share */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          {/* Hide | Dim Bypassed Toggle (Hide default) */}
          <div
            role="group"
            aria-label="Bypassed block display mode"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
          >
            <button
              type="button"
              data-builder-mode-btn="hide-bypassed"
              aria-pressed={displayMode === 'hide-bypassed'}
              onClick={() => onSetDisplayMode('hide-bypassed')}
              title="Hide bypassed blocks on canvas"
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                displayMode === 'hide-bypassed'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <EyeOff className="h-3 w-3" />
              <span>Hide</span>
            </button>
            <button
              type="button"
              data-builder-mode-btn="dim-bypassed"
              aria-pressed={displayMode === 'dim-bypassed'}
              onClick={() => onSetDisplayMode('dim-bypassed')}
              title="Dim bypassed blocks on canvas"
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                displayMode === 'dim-bypassed'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Eye className="h-3 w-3" />
              <span>Dim</span>
            </button>
          </div>

          {/* Save & Share */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              data-builder-save-btn="true"
              onClick={() => setSaveInputOpen((v) => !v)}
              title="Save current setup locally"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {saveFeedback ? (
                <Sparkles className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Bookmark className="h-3 w-3" />
              )}
              <span>{saveFeedback ? 'Saved!' : 'Save stack…'}</span>
            </button>

            <button
              type="button"
              data-builder-share-btn="true"
              onClick={handleCopyShareLink}
              title="Copy shareable URL for this setup"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {shareCopied ? (
                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Link2 className="h-3 w-3" />
              )}
              <span>{shareCopied ? 'Copied!' : 'Copy share link'}</span>
            </button>
          </div>
        </div>

        {/* Row 3: Clear All + Done */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            disabled={decidedCount === 0}
            onClick={onClearAll}
            data-builder-clear-all="true"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Clear all</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            data-builder-done="true"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1 text-[11.5px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
