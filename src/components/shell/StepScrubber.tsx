import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Focus,
  GitBranch,
  Layers,
  Map as MapIcon,
  Pause,
  Play,
  Route,
  Sliders,
  Sparkles,
  Workflow,
  X,
} from 'lucide-react';
import { analyzeStepPath, buildAtlasGraphIndex } from '../../lib/flowPath';
import type { BusLink, Entity, Flow } from '../../schema/atlas';
import {
  resolveActiveStepNumbering,
  type FlowContextMode,
  type FlowViewMode,
} from '../../store/atlasStore';
import { SpecRichText } from './SpecRichText';
import { usePopover } from './usePopover';

export interface StepScrubberProps {
  flow: Flow | null;
  stepIndex: number;
  isPlaying: boolean;
  playbackSpeed: 0.5 | 1 | 2;
  activeTriggerPath: string | null;
  paramValues: Record<string, string | boolean>;
  entities?: Entity[];
  buses?: BusLink[];
  selectedEntityId?: string | null;
  flowViewMode?: FlowViewMode;
  flowContextMode?: FlowContextMode;
  hideInactiveFlowWires?: boolean;
  flowAutoFramePaused?: boolean;
  onStepChange: (index: number) => void;
  onTogglePlay: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onSpeedChange: (speed: 0.5 | 1 | 2) => void;
  onTriggerPathChange: (triggerPath: string | null) => void;
  onParamChange: (paramId: string, value: string | boolean) => void;
  onSelectEntity?: (entityId: string) => void;
  onFlowViewModeChange?: (mode: FlowViewMode) => void;
  onFlowContextModeChange?: (mode: FlowContextMode) => void;
  onHideInactiveFlowWiresChange?: (hide: boolean) => void;
  onRecenter?: () => void;
  onExitFlow: () => void;
}

const SPEED_OPTIONS: Array<0.5 | 1 | 2> = [0.5, 1, 2];

export function StepScrubber({
  flow,
  stepIndex,
  isPlaying,
  playbackSpeed,
  activeTriggerPath,
  paramValues,
  entities = [],
  buses = [],
  selectedEntityId = null,
  flowViewMode = 'path',
  flowContextMode = 'focus',
  hideInactiveFlowWires = false,
  flowAutoFramePaused = false,
  onStepChange,
  onTogglePlay,
  onPrevStep,
  onNextStep,
  onSpeedChange,
  onTriggerPathChange,
  onParamChange,
  onSelectEntity,
  onFlowViewModeChange,
  onFlowContextModeChange,
  onHideInactiveFlowWiresChange,
  onRecenter,
  onExitFlow,
}: StepScrubberProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showOffPath, setShowOffPath] = useState(false);
  const optionsPopover = usePopover<HTMLDivElement>();

  const graphIndex = useMemo(
    () => buildAtlasGraphIndex({ entities, buses }),
    [entities, buses],
  );
  const entityById = graphIndex.entityById;

  const stepNumbering = useMemo(
    () => resolveActiveStepNumbering(flow, stepIndex, activeTriggerPath, paramValues),
    [flow, stepIndex, activeTriggerPath, paramValues],
  );

  const currentStep = flow ? (flow.steps[stepIndex] ?? flow.steps[0] ?? null) : null;

  // Ordered path breadcrumb of unique entities touched in the active step (true walk order from flowPath.ts)
  const stepPathEntities = useMemo(() => {
    if (!flow || !currentStep || entityById.size === 0) return [] as Entity[];
    const analysis = analyzeStepPath(graphIndex, flow, currentStep, {
      triggerPath: activeTriggerPath,
      paramValues,
    });
    const seen = new Set<string>();
    const ordered: Entity[] = [];
    const pushId = (id: string | null | undefined) => {
      if (!id || seen.has(id)) return;
      const ent = entityById.get(id);
      if (!ent) return;
      seen.add(id);
      ordered.push(ent);
    };

    for (const hop of analysis.orderedHops) {
      pushId(hop.fromEntityId);
      pushId(hop.toEntityId);
    }
    for (const eid of currentStep.activeEntityIds) {
      pushId(eid);
    }
    pushId(currentStep.focusEntityId);
    return ordered;
  }, [flow, currentStep, entityById, graphIndex, activeTriggerPath, paramValues]);

  // Compact active summary for the `Path & Params ▾` popover chip
  const activeOptionsSummary = useMemo(() => {
    if (!flow) return '';
    const tokens: string[] = [];
    if (flow.triggerPaths.length > 0) {
      tokens.push(activeTriggerPath ?? 'All paths');
    }
    for (const param of flow.parameters) {
      const val = param.id in paramValues ? paramValues[param.id] : param.defaultValue;
      if (param.type === 'boolean') {
        tokens.push(`${param.label.split(' ')[0]}:${val ? 'ON' : 'OFF'}`);
      } else {
        const opt = param.options?.find((o) => o.value === String(val));
        const shortOpt = (opt?.label ?? String(val)).split(' (')[0].trim();
        tokens.push(shortOpt);
      }
      if (tokens.length >= 2) break;
    }
    const extraParams = Math.max(0, flow.parameters.length - (tokens.length - (flow.triggerPaths.length > 0 ? 1 : 0)));
    const joined = tokens.join(' · ');
    return extraParams > 0 ? `${joined} +${extraParams}` : joined;
  }, [flow, activeTriggerPath, paramValues]);

  if (!flow) return null;

  const hasOptions = flow.triggerPaths.length > 0 || flow.parameters.length > 0;
  const hoverStep =
    hoverIdx !== null && hoverIdx !== stepIndex ? flow.steps[hoverIdx] ?? null : null;
  const hoverDisplayNum =
    hoverIdx !== null ? (stepNumbering.displayNumberByRawIndex.get(hoverIdx) ?? null) : null;
  const visibleStepCount = stepNumbering.totalSteps;
  const visibleDisplayNum = stepNumbering.displayNumber;
  const firstVisibleRawIdx = stepNumbering.visibleIndices[0] ?? 0;
  const lastVisibleRawIdx =
    stepNumbering.visibleIndices[stepNumbering.visibleIndices.length - 1] ??
    Math.max(0, flow.steps.length - 1);
  const offPathCount = Math.max(0, flow.steps.length - stepNumbering.visibleIndices.length);
  const renderedRawIndices = showOffPath
    ? flow.steps.map((_, idx) => idx)
    : stepNumbering.visibleIndices;

  return (
    <div
      data-flow-ui="step-scrubber"
      className="pointer-events-auto relative z-30 mx-auto w-full max-w-6xl px-2 pb-1.5 sm:px-3"
    >
      <div className="rounded-xl border border-slate-200 bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur-md dark:border-slate-700/80 dark:bg-[#0F172A]/95 sm:px-3">
        {/* Row 1: Prev/Play/Next · Title · Step i/N · Path & Params ▾ · View Path|Map · Re-center · Speed · Exit */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
            {/* Compact Transport Buttons */}
            <div className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={onPrevStep}
                disabled={stepIndex <= firstVisibleRawIdx}
                aria-label="Previous step"
                title="Previous step (←)"
                className="rounded-md p-1 text-slate-700 transition-colors hover:bg-white disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause flow playback' : 'Play flow'}
                title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-blue-700"
              >
                {isPlaying ? (
                  <Pause className="h-3 w-3" />
                ) : (
                  <Play className="h-3 w-3" />
                )}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={onNextStep}
                disabled={stepIndex >= lastVisibleRawIdx}
                aria-label="Next step"
                title="Next step (→)"
                className="rounded-md p-1 text-slate-700 transition-colors hover:bg-white disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Flow Title & Active/Hovered Step Subtitle (single compact line) */}
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="max-w-[200px] truncate font-display text-xs font-semibold text-slate-900 dark:text-slate-100 xl:max-w-[260px]">
                {flow.title}
              </span>
              <span
                data-flow-ui="scrubber-step-badge"
                className="shrink-0 rounded-full bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-blue-700 ring-1 ring-blue-500/20 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-400/25"
              >
                {stepNumbering.isOnPath
                  ? `Step ${visibleDisplayNum}/${visibleStepCount}`
                  : `Off-path · ${visibleStepCount} on-path`}
              </span>
              {hoverStep && hoverIdx !== null ? (
                <span
                  className="hidden min-w-0 flex-1 truncate text-[11px] font-medium text-blue-700 dark:text-blue-300 lg:inline"
                  aria-live="polite"
                >
                  <span className="mr-1 rounded bg-blue-100 px-1 py-0.5 font-mono text-[9.5px] font-bold tabular-nums dark:bg-blue-900/60">
                    {hoverDisplayNum !== null ? `#${hoverDisplayNum}` : 'Off-path'}
                  </span>
                  {hoverStep.title}
                </span>
              ) : (
                currentStep && (
                  <span className="hidden min-w-0 flex-1 truncate text-[11px] text-slate-500 dark:text-slate-400 lg:inline">
                    ·{' '}
                    <SpecRichText
                      text={currentStep.title}
                      contextEntityId={currentStep.focusEntityId}
                    />
                  </span>
                )
              )}
            </div>
          </div>

          {/* Right Controls: Path & Params ▾ · View Path|Map · Map Context · Re-center · Speed · Exit */}
          <div className="flex w-full flex-wrap items-center justify-between gap-1 sm:w-auto sm:justify-end">
            {/* Compact `Path & Params ▾` Upward Popover Chip */}
            {hasOptions && (
              <div ref={optionsPopover.ref} className="relative">
                <button
                  type="button"
                  data-flow-ui="path-params-trigger"
                  onClick={optionsPopover.toggle}
                  aria-expanded={optionsPopover.open}
                  aria-haspopup="dialog"
                  title={`Configure trigger path and parameters (${activeOptionsSummary})`}
                  className={`inline-flex max-w-[140px] items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium transition-colors sm:max-w-[220px] ${
                    optionsPopover.open
                      ? 'border-cyan-500/60 bg-cyan-50 text-cyan-800 dark:border-cyan-400/60 dark:bg-cyan-950/60 dark:text-cyan-200'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <Sliders className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400" />
                  <span className="truncate font-mono text-[10px]">
                    {activeOptionsSummary || 'Path & Params'}
                  </span>
                  <ChevronDown
                    className={`h-3 w-3 shrink-0 opacity-70 transition-transform ${
                      optionsPopover.open ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {optionsPopover.open && (
                  <div
                    role="dialog"
                    aria-label="Trigger path and flow parameters"
                    data-flow-ui="path-params-popover"
                    className="fixed bottom-[126px] left-2 right-2 z-50 max-h-[60vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-[#0F172A] sm:absolute sm:bottom-full sm:left-auto sm:right-0 sm:mb-2 sm:w-[480px]"
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Path &amp; Parameters
                      </span>
                      <button
                        type="button"
                        onClick={optionsPopover.close}
                        aria-label="Close path and parameter options"
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {flow.triggerPaths.length > 0 && (
                      <div className="mb-2.5">
                        <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <Route className="h-3 w-3" />
                          <span>Trigger Path</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => onTriggerPathChange(null)}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                              activeTriggerPath === null
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                                : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                            }`}
                          >
                            All
                          </button>
                          {flow.triggerPaths.map((tp) => (
                            <button
                              key={tp}
                              type="button"
                              onClick={() => onTriggerPathChange(tp)}
                              className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                activeTriggerPath === tp
                                  ? 'bg-cyan-600 text-white'
                                  : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                              }`}
                            >
                              {tp}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {flow.parameters.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <Sliders className="h-3 w-3" />
                          <span>Parameters</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {flow.parameters.map((param) => {
                            const val =
                              param.id in paramValues
                                ? paramValues[param.id]
                                : param.defaultValue;

                            if (param.type === 'boolean') {
                              const boolVal = Boolean(val);
                              return (
                                <button
                                  key={param.id}
                                  type="button"
                                  onClick={() => onParamChange(param.id, !boolVal)}
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                                    boolVal
                                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                  }`}
                                >
                                  <span>{param.label}:</span>
                                  <span className="font-mono font-semibold">
                                    {boolVal ? 'ON' : 'OFF'}
                                  </span>
                                </button>
                              );
                            }

                            const options = param.options ?? [];
                            return (
                              <div
                                key={param.id}
                                className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                              >
                                <span className="font-medium text-slate-500 dark:text-slate-400">
                                  {param.label}:
                                </span>
                                {options.map((opt) => {
                                  const isSelected = String(val) === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      title={opt.description ?? opt.label}
                                      onClick={() => onParamChange(param.id, opt.value)}
                                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                                        isSelected
                                          ? 'bg-blue-600 text-white'
                                          : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* View: Path | Map Toggle */}
            {onFlowViewModeChange && (
              <div
                data-flow-ui="view-mode-toggle"
                role="group"
                aria-label="Flow view mode"
                className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900"
              >
                <span className="hidden pl-1 pr-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wide text-slate-400 xl:inline">
                  View
                </span>
                <button
                  type="button"
                  data-flow-view="path"
                  aria-pressed={flowViewMode === 'path'}
                  onClick={() => onFlowViewModeChange('path')}
                  title="Flow Path View: stable level-free swimlane diagram"
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors ${
                    flowViewMode === 'path'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Workflow className="h-3 w-3" />
                  <span>Path</span>
                </button>
                <button
                  type="button"
                  data-flow-view="map"
                  aria-pressed={flowViewMode === 'map'}
                  onClick={() => onFlowViewModeChange('map')}
                  title="Hierarchical 3D Architecture Map with Step Focus"
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors ${
                    flowViewMode === 'map'
                      ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <MapIcon className="h-3 w-3" />
                  <span>Map</span>
                </button>
              </div>
            )}

            {/* Map-Only Context: Focus | Full Toggle */}
            {flowViewMode === 'map' && onFlowContextModeChange && (
              <div
                data-flow-ui="context-toggle"
                role="group"
                aria-label="Flow context mode"
                className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900"
              >
                <button
                  type="button"
                  aria-pressed={flowContextMode === 'focus'}
                  onClick={() => onFlowContextModeChange('focus')}
                  title="Spotlight active step entities and fade non-active layout"
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold transition-colors ${
                    flowContextMode === 'focus'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Focus className="h-3 w-3" />
                  <span className="hidden sm:inline">Focus</span>
                </button>
                <button
                  type="button"
                  aria-pressed={flowContextMode === 'full'}
                  onClick={() => onFlowContextModeChange('full')}
                  title="Show full layout context while keeping step path highlights"
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold transition-colors ${
                    flowContextMode === 'full'
                      ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  <span className="hidden sm:inline">Full</span>
                </button>
              </div>
            )}

            {/* Map-Only Inactive Wires Toggle */}
            {flowViewMode === 'map' &&
              flowContextMode === 'focus' &&
              onHideInactiveFlowWiresChange && (
                <button
                  type="button"
                  data-flow-ui="inactive-wires-toggle"
                  aria-pressed={hideInactiveFlowWires}
                  onClick={() => onHideInactiveFlowWiresChange(!hideInactiveFlowWires)}
                  title={
                    hideInactiveFlowWires
                      ? 'Non-active wires hidden — click to show faint hairlines'
                      : 'Non-active wires shown as faint hairlines — click to hide completely'
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                    hideInactiveFlowWires
                      ? 'border-sky-500/50 bg-sky-50 text-sky-700 dark:border-sky-400/50 dark:bg-sky-950/50 dark:text-sky-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {hideInactiveFlowWires ? (
                    <EyeOff className="h-3 w-3 shrink-0" />
                  ) : (
                    <Eye className="h-3 w-3 shrink-0" />
                  )}
                  <span className="hidden xl:inline">
                    {hideInactiveFlowWires ? 'Wires: Hidden' : 'Wires: Faint'}
                  </span>
                </button>
              )}

            {/* Re-center Camera on Active Step */}
            {onRecenter && (
              <button
                type="button"
                data-flow-ui="recenter-btn"
                onClick={onRecenter}
                title={
                  flowAutoFramePaused
                    ? 'Auto-frame paused by manual pan — click to re-center on active step'
                    : 'Re-center camera on active step entities'
                }
                className={`relative inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  flowAutoFramePaused
                    ? 'border-amber-500/60 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-400/60 dark:bg-amber-950/50 dark:text-amber-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <Crosshair className="h-3 w-3 shrink-0" />
                <span className="hidden sm:inline">Re-center</span>
                {flowAutoFramePaused && (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-amber-500"
                  />
                )}
              </button>
            )}

            {/* Playback Speed */}
            <div className="hidden rounded-lg border border-slate-200 bg-slate-50 p-0.5 font-mono text-[10.5px] tabular-nums dark:border-slate-700 dark:bg-slate-900 sm:inline-flex">
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onSpeedChange(spd)}
                  className={`rounded-md px-1.5 py-0.5 font-medium transition-colors ${
                    playbackSpeed === spd
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onExitFlow}
              aria-label="Exit active flow"
              title="Exit flow (Esc)"
              className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Row 2: Compact Step Pills + Step Path Breadcrumb (no visible scrollbars!) */}
        <div className="mt-1.5 flex flex-col gap-1 border-t border-slate-100 pt-1.5 dark:border-slate-800">
          {/* Step Timeline Pills */}
          <div
            data-flow-ui="step-timeline"
            className="flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            onMouseLeave={() => setHoverIdx(null)}
          >
            {renderedRawIndices.map((rawIdx, renderPos) => {
              const step = flow.steps[rawIdx];
              if (!step) return null;
              const displayNum = stepNumbering.displayNumberByRawIndex.get(rawIdx) ?? null;
              const isOnPath = displayNum !== null;
              const isActive = rawIdx === stepIndex;
              const isVisited = isOnPath && rawIdx < stepIndex;
              const hasBranches = step.branches.length > 0;
              const patchCount = step.stateVisualPatches.length;
              const shortTitle =
                step.title.length > 26 ? `${step.title.slice(0, 25).trimEnd()}…` : step.title;

              return (
                <div key={step.id} className="flex shrink-0 items-center">
                  {renderPos > 0 && (
                    <span
                      aria-hidden="true"
                      className={`h-[2px] w-2 transition-colors sm:w-3 ${
                        isOnPath && rawIdx <= stepIndex
                          ? 'bg-blue-500/70 dark:bg-blue-400/60'
                          : 'bg-slate-200 dark:bg-slate-700/80'
                      }`}
                    />
                  )}
                  <button
                    type="button"
                    data-step-display-num={displayNum ?? undefined}
                    data-step-off-path={!isOnPath ? 'true' : undefined}
                    onClick={() => onStepChange(rawIdx)}
                    onMouseEnter={() => setHoverIdx(rawIdx)}
                    onFocus={() => setHoverIdx(rawIdx)}
                    onBlur={() => setHoverIdx(null)}
                    aria-label={
                      isOnPath
                        ? `Step ${displayNum}: ${step.title}`
                        : `Off-path step: ${step.title}`
                    }
                    aria-current={isActive ? 'step' : undefined}
                    title={`${isOnPath ? `${displayNum}. ` : '(Off-path) '}${step.title}${
                      hasBranches
                        ? ` | Branches: ${step.branches.map((b) => b.label).join(', ')}`
                        : ''
                    }${patchCount > 0 ? ` | ${patchCount} state patch(es)` : ''}`}
                    className={`group relative flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 font-mono text-[11px] tabular-nums transition-all ${
                      !isOnPath
                        ? isActive
                          ? 'border-dashed border-slate-500 bg-slate-600 font-semibold text-white'
                          : 'border-dashed border-slate-300 bg-slate-50/70 text-slate-400 opacity-55 hover:opacity-85 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-500'
                        : isActive
                          ? 'border-blue-500 bg-blue-600 font-semibold text-white shadow-sm ring-1 ring-blue-500/25'
                          : isVisited
                            ? 'border-blue-500/40 bg-blue-50 text-blue-700 hover:border-blue-500 hover:bg-blue-100 dark:border-blue-400/35 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-900/50'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-bold">{isOnPath ? displayNum : '·'}</span>
                    {isActive && (
                      <span className="hidden max-w-[165px] truncate font-sans text-[10.5px] font-medium text-blue-50 sm:inline">
                        {shortTitle}
                      </span>
                    )}
                    {patchCount > 0 && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isActive ? 'bg-cyan-200' : 'bg-cyan-500'
                        }`}
                      />
                    )}
                    {hasBranches && (
                      <GitBranch
                        className={`h-2.5 w-2.5 ${
                          isActive ? 'text-amber-200' : 'text-amber-500'
                        }`}
                      />
                    )}
                  </button>
                </div>
              );
            })}

            {offPathCount > 0 && (
              <button
                type="button"
                data-flow-ui="toggle-off-path"
                aria-pressed={showOffPath}
                onClick={() => setShowOffPath((v) => !v)}
                title={
                  showOffPath
                    ? 'Hide steps belonging to other trigger paths / parameters'
                    : `Show ${offPathCount} step(s) on alternate trigger paths / parameters`
                }
                className={`ml-1.5 shrink-0 rounded-full border border-dashed px-2 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                  showOffPath
                    ? 'border-slate-400 bg-slate-100 text-slate-700 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-200'
                    : 'border-slate-300 bg-transparent text-slate-500 hover:border-slate-400 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {showOffPath ? 'Hide off-path' : `+${offPathCount} off-path`}
              </button>
            )}
          </div>

          {/* Single-Line Step Path Breadcrumb (horizontally scrollable without visible scrollbar) */}
          {stepPathEntities.length > 0 && (
            <div
              data-flow-ui="step-path-breadcrumb"
              className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                <Sparkles className="h-2.5 w-2.5 text-amber-500" />
                <span>Step Path</span>
              </span>
              <div className="flex items-center gap-1">
                {stepPathEntities.map((ent, idx) => {
                  const isFocus = currentStep?.focusEntityId === ent.id;
                  const isSel = selectedEntityId === ent.id;
                  return (
                    <div key={ent.id} className="flex shrink-0 items-center gap-1">
                      {idx > 0 && (
                        <ChevronRight className="h-2.5 w-2.5 shrink-0 text-slate-400 dark:text-slate-500" />
                      )}
                      <button
                        type="button"
                        data-flow-path-entity={ent.id}
                        onClick={() => onSelectEntity?.(ent.id)}
                        title={`Select ${ent.name}${isFocus ? ' (Focus Entity)' : ''}`}
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium leading-none transition-colors ${
                          isFocus
                            ? 'border-amber-400/70 bg-amber-50 text-amber-900 ring-1 ring-amber-400/30 hover:bg-amber-100 dark:border-amber-400/50 dark:bg-amber-950/50 dark:text-amber-200'
                            : isSel
                              ? 'border-blue-500/60 bg-blue-50 text-blue-800 dark:border-blue-400/60 dark:bg-blue-950/50 dark:text-blue-200'
                              : 'border-slate-200 bg-slate-50/90 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: ent.zoneColor || '#0284C7' }}
                        />
                        <span className="max-w-[130px] truncate">
                          {ent.shortLabel || ent.name}
                        </span>
                        {isFocus && (
                          <span className="rounded bg-amber-500/20 px-1 py-px font-mono text-[8px] font-bold uppercase text-amber-700 dark:text-amber-300">
                            Focus
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
