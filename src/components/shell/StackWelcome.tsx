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
  HelpCircle,
  Info,
  Layers,
  Lock,
  SkipForward,
  X,
} from 'lucide-react';
import {
  getOptionAvailability,
  getOptionRequirements,
  type AutoAdjustedNotice,
  type OptionRequirement,
  type ResolvedStackProfile,
  type StackSelection,
} from '../../lib/stackConfigurator';
import type {
  StackConfiguratorDefinition,
  StackDisplayMode,
  StackLayerDefinition,
  StackLayerGroup,
  StackOption,
} from '../../schema/atlas';
import type { SavedStack } from '../../store/atlasStore';
import { SpecRichText } from './SpecRichText';
import { usePopover } from './usePopover';

export interface StackWelcomeProps {
  isOpen: boolean;
  config: StackConfiguratorDefinition;
  selection: StackSelection;
  profile: ResolvedStackProfile;
  displayMode: StackDisplayMode;
  autoAdjustedNotices: AutoAdjustedNotice[];
  savedStacks: SavedStack[];
  onSelectOption: (layerId: string, optionId: string, reconcile?: boolean) => void;
  onClearLayer: (layerId: string) => void;
  onDismissNotices: () => void;
  onSetDisplayMode: (mode: StackDisplayMode) => void;
  onLoadSavedStackAndShow: (id: string) => void;
  onConfirmLayout: () => void;
}

const LAYER_GROUP_META: Record<
  StackLayerGroup,
  { label: string; dot: string; pill: string }
> = {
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

function formatRequirementChipLabel(req: OptionRequirement): string {
  if (req.allowedShortLabels.length > 0 && req.allowedShortLabels.length <= 2) {
    return `Requires ${req.layerShortTitle}: ${req.allowedShortLabels.join(' / ')}`;
  }
  if (req.blockingShortLabels.length > 0 && req.blockingShortLabels.length <= 2) {
    return `Requires ${req.layerShortTitle} ≠ ${req.blockingShortLabels.join(' / ')}`;
  }
  return `Requires ${req.layerShortTitle}`;
}

export function StackWelcome({
  isOpen,
  config,
  selection,
  profile,
  displayMode,
  autoAdjustedNotices,
  savedStacks,
  onSelectOption,
  onClearLayer,
  onDismissNotices,
  onSetDisplayMode,
  onLoadSavedStackAndShow,
  onConfirmLayout,
}: StackWelcomeProps) {
  const sortedLayers = useMemo(
    () => [...config.layers].sort((a, b) => a.order - b.order),
    [config.layers],
  );

  const [activeLayerId, setActiveLayerId] = useState<string>(
    () => sortedLayers[0]?.id ?? '',
  );
  const [whyOpen, setWhyOpen] = useState(false);
  const [showUnavailable, setShowUnavailable] = useState(true);
  const [expandedOptionIds, setExpandedOptionIds] = useState<Set<string>>(
    () => new Set(),
  );

  const savedMenu = usePopover<HTMLDivElement>();
  const bodyScrollRef = useRef<HTMLDivElement>(null);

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

  // Reset active layer & collapsibles when wizard opens
  useEffect(() => {
    if (!isOpen) return;
    setActiveLayerId((prev) =>
      prev && sortedLayers.some((l) => l.id === prev)
        ? prev
        : (sortedLayers[0]?.id ?? ''),
    );
    setWhyOpen(false);
    setExpandedOptionIds(new Set());
  }, [isOpen, sortedLayers]);

  const activeLayerIndex = useMemo(() => {
    const idx = sortedLayers.findIndex((l) => l.id === activeLayerId);
    return idx >= 0 ? idx : 0;
  }, [sortedLayers, activeLayerId]);

  const activeLayer = sortedLayers[activeLayerIndex] ?? null;

  const conflictLayerIds = useMemo(
    () =>
      new Set(
        autoAdjustedNotices
          .filter((n) => n.action === 'cleared')
          .map((n) => n.layerId),
      ),
    [autoAdjustedNotices],
  );

  const activeLayerOptions = useMemo(() => {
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
      return { option, availability, requirements, isSelected };
    });
  }, [activeLayer, config, selection]);

  const unavailableCount = useMemo(
    () => activeLayerOptions.filter((d) => !d.availability.enabled).length,
    [activeLayerOptions],
  );

  const visibleOptions = useMemo(
    () =>
      showUnavailable
        ? activeLayerOptions
        : activeLayerOptions.filter((d) => d.availability.enabled || d.isSelected),
    [activeLayerOptions, showUnavailable],
  );

  if (!isOpen || sortedLayers.length === 0 || !activeLayer) return null;

  const decidedCount = profile.decidedCount;
  const totalLayers = profile.totalLayers;
  const canShowLayout = decidedCount >= 1;
  const isFirstLayer = activeLayerIndex <= 0;
  const isLastLayer = activeLayerIndex >= sortedLayers.length - 1;
  const activeChosenId = selection[activeLayer.id];
  const activeChosenOpt = activeChosenId
    ? optionByLayerAndId.get(activeLayer.id)?.get(activeChosenId)
    : undefined;
  const activeGroupMeta = LAYER_GROUP_META[activeLayer.layerGroup];

  const jumpToLayer = (layerId: string) => {
    setActiveLayerId(layerId);
    setWhyOpen(false);
    setExpandedOptionIds(new Set());
    bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handlePrev = () => {
    const prev = sortedLayers[activeLayerIndex - 1];
    if (prev) jumpToLayer(prev.id);
  };

  const handleNext = () => {
    const next = sortedLayers[activeLayerIndex + 1];
    if (next) jumpToLayer(next.id);
  };

  const handleSkip = () => {
    if (selection[activeLayer.id] !== undefined) {
      onClearLayer(activeLayer.id);
    }
    const next = sortedLayers[activeLayerIndex + 1];
    if (next) jumpToLayer(next.id);
  };

  const toggleDetails = (optionId: string) => {
    setExpandedOptionIds((prev) => {
      const next = new Set(prev);
      if (next.has(optionId)) next.delete(optionId);
      else next.add(optionId);
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/20 p-0 backdrop-blur-md dark:bg-slate-950/60 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-wizard-title"
      data-stack-welcome="true"
    >
      <div className="flex h-full w-full max-w-full flex-col overflow-hidden bg-white text-slate-900 shadow-2xl dark:bg-[#0F172A] dark:text-slate-100 sm:h-auto sm:max-h-[min(88vh,780px)] sm:max-w-[700px] sm:rounded-2xl sm:border sm:border-slate-200/90 sm:dark:border-slate-700/80">
        {/* Header */}
        <div className="shrink-0 border-b border-slate-200/80 bg-white px-4 pt-4 pb-3 dark:border-slate-800 dark:bg-[#0F172A] sm:px-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                <Layers className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h1
                  id="setup-wizard-title"
                  className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white sm:text-[17px]"
                >
                  Build Your Storage Setup
                </h1>
                <p className="mt-0.5 text-xs leading-snug text-slate-500 dark:text-slate-400">
                  Choose the layers you care about — skip any you don&apos;t need.
                  Only matching blocks and paths will be shown.
                </p>
              </div>
            </div>

            {savedStacks.length > 0 && (
              <div ref={savedMenu.ref} className="relative shrink-0">
                <button
                  type="button"
                  onClick={savedMenu.toggle}
                  aria-haspopup="menu"
                  aria-expanded={savedMenu.open}
                  data-welcome-saved-setups="true"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Bookmark className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span className="hidden sm:inline">Saved setups</span>
                  <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400 sm:hidden">
                    {savedStacks.length}
                  </span>
                  <ChevronDown
                    className={`h-3 w-3 opacity-75 transition-transform ${
                      savedMenu.open ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {savedMenu.open && (
                  <div
                    role="menu"
                    aria-label="Saved storage setups"
                    className="absolute right-0 top-full z-50 mt-1.5 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0F172A]"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Saved Setups
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-slate-400">
                        {savedStacks.length}
                      </span>
                    </div>
                    <div className="max-h-60 overflow-y-auto p-1">
                      {savedStacks.map((saved) => {
                        const count = Object.keys(saved.selection).length;
                        return (
                          <button
                            key={saved.id}
                            type="button"
                            role="menuitem"
                            data-welcome-load-saved={saved.id}
                            onClick={() => {
                              savedMenu.close();
                              onLoadSavedStackAndShow(saved.id);
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-blue-50 dark:hover:bg-slate-800"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                                {saved.name}
                              </div>
                              <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                {count}/{totalLayers} layers ·{' '}
                                {saved.displayMode === 'hide-bypassed'
                                  ? 'Hide'
                                  : 'Dim'}
                              </div>
                            </div>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Compact 9-Layer Stepper (1..N) */}
          <div
            aria-label="Setup layer progress"
            data-welcome-stepper="true"
            className="mt-3 flex items-center justify-between gap-0.5"
          >
            {sortedLayers.map((layer, idx) => {
              const optId = selection[layer.id];
              const isDecided = optId !== undefined;
              const isConflict = conflictLayerIds.has(layer.id);
              const isCurrent = activeLayer.id === layer.id;
              const chosenOpt = isDecided
                ? optionByLayerAndId.get(layer.id)?.get(optId)
                : undefined;

              return (
                <div key={layer.id} className="flex min-w-0 flex-1 items-center">
                  <button
                    type="button"
                    data-welcome-stepper-layer={layer.id}
                    data-stepper-state={
                      isConflict
                        ? 'conflict'
                        : isDecided
                          ? 'decided'
                          : 'undecided'
                    }
                    onClick={() => jumpToLayer(layer.id)}
                    title={`${layer.order}. ${layer.shortTitle} — ${
                      isConflict
                        ? 'Cleared due to conflict'
                        : chosenOpt
                          ? chosenOpt.shortLabel
                          : 'Skipped / undecided'
                    }`}
                    className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[10.5px] font-bold transition-all sm:h-7 sm:w-7 sm:text-[11px] ${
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

        {/* Auto-Adjusted Compatibility Notice */}
        {autoAdjustedNotices.length > 0 && (
          <div
            data-welcome-auto-adjusted="true"
            className="shrink-0 border-b border-amber-500/35 bg-amber-50/95 px-4 py-2 text-[11px] text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/45 dark:text-amber-100 sm:px-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="inline-flex items-center gap-1 font-semibold text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    {autoAdjustedNotices.every((n) => n.action === 'cleared')
                      ? `Cleared ${autoAdjustedNotices.length} conflicting ${
                          autoAdjustedNotices.length === 1 ? 'layer' : 'layers'
                        }:`
                      : `Adjusted ${autoAdjustedNotices.length} ${
                          autoAdjustedNotices.length === 1 ? 'layer' : 'layers'
                        }:`}
                  </span>
                </span>
                {autoAdjustedNotices.map((notice) => {
                  const targetLayer = layerById.get(notice.layerId);
                  return (
                    <button
                      key={`${notice.layerId}:${notice.action}`}
                      type="button"
                      onClick={() => jumpToLayer(notice.layerId)}
                      className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                    >
                      <span>{targetLayer?.shortTitle ?? notice.layerTitle}</span>
                      <span>· {notice.action === 'cleared' ? 'Fix' : 'View'}</span>
                      <ArrowRight className="h-2.5 w-2.5" />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={onDismissNotices}
                aria-label="Dismiss compatibility notice"
                className="shrink-0 rounded p-0.5 text-amber-700/80 hover:bg-amber-200/50 dark:text-amber-300/80 dark:hover:bg-amber-900/50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active Layer Body */}
        <div
          ref={bodyScrollRef}
          className="min-h-0 flex-1 overflow-y-auto bg-slate-50/75 px-4 py-3.5 dark:bg-slate-950/45 sm:px-5"
        >
          {/* Layer Question & Collapsed Why Toggle */}
          <div className="mb-3 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white dark:bg-slate-100 dark:text-slate-900">
                  {activeLayer.order}/{totalLayers} · {activeLayer.shortTitle}
                </span>
                {activeGroupMeta && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold ${activeGroupMeta.pill}`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: activeGroupMeta.dot }}
                    />
                    {activeGroupMeta.label}
                  </span>
                )}
              </div>

              {activeChosenOpt ? (
                <button
                  type="button"
                  onClick={() => onClearLayer(activeLayer.id)}
                  title="Clear this layer back to skipped"
                  className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-500/35 bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-400/35 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-900/70"
                >
                  <Check className="h-2.5 w-2.5 shrink-0" />
                  <span className="max-w-[140px] truncate">
                    {activeChosenOpt.shortLabel}
                  </span>
                  <X className="h-2.5 w-2.5 shrink-0 opacity-75" />
                </button>
              ) : (
                <span className="rounded-full border border-dashed border-slate-300 px-2 py-0.5 font-mono text-[9.5px] font-medium text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  Optional · Skipped
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2
                data-welcome-layer-question="true"
                className="font-display text-[15px] font-bold leading-snug text-slate-900 dark:text-white sm:text-base"
              >
                {activeLayer.question}
              </h2>

              <button
                type="button"
                data-welcome-why-toggle="true"
                aria-expanded={whyOpen}
                onClick={() => setWhyOpen((v) => !v)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <HelpCircle className="h-3 w-3" />
                <span>Why this matters</span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform ${
                    whyOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            {whyOpen && (
              <p
                data-welcome-layer-why="true"
                className="rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-[11.5px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300"
              >
                <SpecRichText text={activeLayer.whyItMatters} hoverOnly />
              </p>
            )}
          </div>

          {/* Unavailable filter toolbar (shown cleanly when any option is locked) */}
          {unavailableCount > 0 && (
            <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
              <span className="font-mono text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {activeLayer.options.length - unavailableCount}/
                {activeLayer.options.length} compatible
              </span>
              <label
                data-welcome-show-unavailable="true"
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
            </div>
          )}

          {/* Compact Option Cards */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {visibleOptions.map(
              ({ option, availability, requirements, isSelected }) => {
                const isDisabled = !availability.enabled;
                const isExpanded = expandedOptionIds.has(option.id);
                const blockingReqs = requirements.filter(
                  (r) => r.currentlyBlocked,
                );
                const displayedReqs =
                  blockingReqs.length > 0 ? blockingReqs : requirements;

                const reqsByLayer: OptionRequirement[] = [];
                const seenLayers = new Set<string>();
                for (const req of displayedReqs) {
                  if (!seenLayers.has(req.layerId)) {
                    seenLayers.add(req.layerId);
                    reqsByLayer.push(req);
                  }
                }

                const compactTags = option.impactTags.slice(0, 2);
                const extraTags = option.impactTags.slice(2);

                const handleSelect = () => {
                  if (isDisabled) return;
                  if (isSelected) {
                    onClearLayer(activeLayer.id);
                  } else {
                    onSelectOption(activeLayer.id, option.id, false);
                  }
                };

                return (
                  <article
                    key={option.id}
                    data-welcome-option-id={option.id}
                    data-welcome-option-selected={isSelected ? 'true' : 'false'}
                    data-welcome-option-disabled={isDisabled ? 'true' : 'false'}
                    tabIndex={isDisabled ? -1 : 0}
                    onClick={handleSelect}
                    onKeyDown={(e) => {
                      if (
                        !isDisabled &&
                        (e.key === 'Enter' || e.key === ' ') &&
                        e.target === e.currentTarget
                      ) {
                        e.preventDefault();
                        handleSelect();
                      }
                    }}
                    className={`flex min-w-0 flex-col justify-between rounded-xl border p-3 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      isDisabled
                        ? 'border-dashed border-slate-300/90 bg-slate-100/75 dark:border-slate-700/90 dark:bg-slate-900/45'
                        : isSelected
                          ? 'cursor-pointer border-blue-500 bg-blue-50/60 shadow-sm ring-1 ring-blue-500/30 dark:border-blue-400 dark:bg-blue-950/35'
                          : 'cursor-pointer border-slate-200/95 bg-white shadow-sm hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-blue-500/70 dark:hover:bg-slate-900'
                    }`}
                  >
                    <div className="min-w-0">
                      {/* Label + Chosen / Locked indicator */}
                      <div
                        className={`flex items-start justify-between gap-2 ${
                          isDisabled ? 'opacity-60' : ''
                        }`}
                      >
                        <h3 className="min-w-0 flex-1 font-display text-[13px] font-bold leading-snug text-slate-900 dark:text-slate-50">
                          {option.label}
                        </h3>
                        <div className="shrink-0 pt-0.5">
                          {isSelected ? (
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm dark:bg-blue-500">
                              <Check className="h-3 w-3" strokeWidth={2.75} />
                            </span>
                          ) : isDisabled ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full border border-slate-300 bg-slate-200/80 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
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

                      {/* 1-line tagline */}
                      <p
                        title={option.tagline}
                        className={`mt-1 text-[11.5px] leading-snug text-slate-600 dark:text-slate-300 ${
                          isExpanded ? '' : 'line-clamp-1'
                        } ${isDisabled ? 'opacity-60' : ''}`}
                      >
                        <SpecRichText text={option.tagline} hoverOnly />
                      </p>

                      {/* 2 compact impact tags */}
                      <div
                        className={`mt-2 flex flex-wrap gap-1 ${
                          isDisabled ? 'opacity-60' : ''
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

                      {/* Locked Requirements + Switch Compatible */}
                      {isDisabled && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2 space-y-1.5 rounded-lg border border-amber-500/35 bg-amber-50/90 p-2 text-[10.5px] text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/45 dark:text-amber-100"
                        >
                          {reqsByLayer.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {reqsByLayer.map((req) => (
                                <button
                                  key={req.layerId}
                                  type="button"
                                  data-welcome-req-layer={req.layerId}
                                  onClick={() => jumpToLayer(req.layerId)}
                                  title={`Jump to ${req.layerTitle}`}
                                  className="inline-flex items-center gap-0.5 rounded border border-amber-600/35 bg-white/90 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-400/35 dark:bg-slate-900/80 dark:text-amber-200 dark:hover:bg-amber-900/50"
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
                              <button
                                type="button"
                                data-welcome-switch-compatible={option.id}
                                onClick={() =>
                                  onSelectOption(activeLayer.id, option.id, true)
                                }
                                className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2 py-1 text-[10.5px] font-semibold text-white shadow-sm transition-colors hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                              >
                                <span>Switch compatible</span>
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                        </div>
                      )}
                    </div>

                    {/* Collapsed-by-default Details toggle */}
                    <div
                      className="mt-2 border-t border-slate-100 pt-1.5 dark:border-slate-800/80"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        data-welcome-details-toggle={option.id}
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
                          data-welcome-details-body={option.id}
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

                          <div className="rounded-lg border border-emerald-500/20 bg-emerald-50/50 p-2 dark:bg-emerald-950/25">
                            <div className="mb-1 font-mono text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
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

                          <div className="rounded-lg border border-amber-500/25 bg-amber-50/50 p-2 dark:bg-amber-950/25">
                            <div className="mb-1 font-mono text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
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
                            <div className="mb-0.5 flex items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              <Info className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                              <span>Trade-Off</span>
                            </div>
                            <p className="leading-snug text-slate-700 dark:text-slate-300">
                              <SpecRichText text={option.tradeoffNote} hoverOnly />
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 font-mono text-[9.5px] text-slate-500 dark:text-slate-400">
                            <BookOpen className="h-3 w-3 shrink-0 opacity-75" />
                            <span className="truncate" title={option.sourceCitation}>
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
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 space-y-2.5 border-t border-slate-200/90 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0F172A] sm:px-5">
          {/* Row 1: Quiet Status + Hide|Dim Switch */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              data-welcome-status="true"
              className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400"
            >
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {decidedCount}/{totalLayers}
              </span>{' '}
              decided ·{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {profile.activeEntityCount}
              </span>{' '}
              blocks shown
            </span>

            <div
              role="group"
              aria-label="Bypassed blocks display"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
            >
              <button
                type="button"
                data-welcome-display-mode="hide-bypassed"
                aria-pressed={displayMode === 'hide-bypassed'}
                onClick={() => onSetDisplayMode('hide-bypassed')}
                title="Hide bypassed blocks on schematic"
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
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
                data-welcome-display-mode="dim-bypassed"
                aria-pressed={displayMode === 'dim-bypassed'}
                onClick={() => onSetDisplayMode('dim-bypassed')}
                title="Dim bypassed blocks on schematic"
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                  displayMode === 'dim-bypassed'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>Dim</span>
              </button>
            </div>
          </div>

          {/* Row 2: Prev / Skip / Next + Prominent Show My Layout CTA */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isFirstLayer}
                onClick={handlePrev}
                data-welcome-prev="true"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Prev</span>
              </button>

              <button
                type="button"
                disabled={isLastLayer && selection[activeLayer.id] === undefined}
                onClick={handleSkip}
                data-welcome-skip="true"
                title="Leave this layer undecided and continue"
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:bg-slate-800/70"
              >
                <SkipForward className="h-3 w-3" />
                <span>Skip</span>
              </button>

              <button
                type="button"
                disabled={isLastLayer}
                onClick={handleNext}
                data-welcome-next="true"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <span
              title={
                canShowLayout
                  ? 'Open your customized 3D architecture schematic'
                  : 'Pick at least 1 layer to build your architecture'
              }
              className="inline-flex"
            >
              <button
                type="button"
                disabled={!canShowLayout}
                onClick={onConfirmLayout}
                data-welcome-show-layout="true"
                title={
                  canShowLayout
                    ? 'Open your customized 3D architecture schematic'
                    : 'Pick at least 1 layer to build your architecture'
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none dark:bg-blue-500 dark:hover:bg-blue-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
              >
                <span>
                  {canShowLayout ? 'Show My Architecture' : 'Build My Architecture'}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
