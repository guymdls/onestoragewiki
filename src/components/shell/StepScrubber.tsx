import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Focus,
  GitBranch,
  Layers,
  Pause,
  Play,
  Route,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import type { BusLink, Entity, Flow } from '../../schema/atlas';
import { resolveActiveStepNumbering, type FlowContextMode } from '../../store/atlasStore';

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
  onFlowContextModeChange,
  onHideInactiveFlowWiresChange,
  onRecenter,
  onExitFlow,
}: StepScrubberProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  // Small screens: trigger-path / parameter row is collapsible to save height.
  const [showOptions, setShowOptions] = useState(false);
  // Off-path steps are hidden by default so pill numbers stay strictly 1..N matching HUD/Caption/Inspector.
  const [showOffPath, setShowOffPath] = useState(false);

  const entityById = useMemo(
    () => new Map(entities.map((e) => [e.id, e])),
    [entities],
  );
  const busById = useMemo(() => new Map(buses.map((b) => [b.id, b])), [buses]);

  const stepNumbering = useMemo(
    () => resolveActiveStepNumbering(flow, stepIndex, activeTriggerPath, paramValues),
    [flow, stepIndex, activeTriggerPath, paramValues],
  );

  const currentStep = flow ? (flow.steps[stepIndex] ?? flow.steps[0] ?? null) : null;

  // Ordered path breadcrumb of unique entities touched in the active step (hop order first, then active/focus)
  const stepPathEntities = useMemo(() => {
    if (!currentStep || entityById.size === 0) return [] as Entity[];
    const seen = new Set<string>();
    const ordered: Entity[] = [];
    const pushId = (id: string | null | undefined) => {
      if (!id || seen.has(id)) return;
      const ent = entityById.get(id);
      if (!ent) return;
      seen.add(id);
      ordered.push(ent);
    };

    for (const linkId of currentStep.activeLinkIds) {
      const bus = busById.get(linkId);
      if (!bus) continue;
      pushId(bus.fromEntityId);
      pushId(bus.toEntityId);
    }
    for (const eid of currentStep.activeEntityIds) {
      pushId(eid);
    }
    pushId(currentStep.focusEntityId);
    return ordered;
  }, [currentStep, entityById, busById]);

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
      className="pointer-events-auto z-30 mx-auto w-full max-w-6xl px-2 pb-2 sm:px-4 sm:pb-2.5"
    >
      <div className="rounded-2xl border border-slate-200 bg-white/95 p-2 shadow-xl sm:px-3.5 sm:py-2.5 backdrop-blur-md dark:border-slate-700/80 dark:bg-[#0F172A]/95">
        {/* Top Row: Transport, Flow/Step Title, Focus Context Toggle, Re-center, Speed, Exit */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {/* Transport Buttons */}
            <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={onPrevStep}
                disabled={stepIndex <= firstVisibleRawIdx}
                aria-label="Previous step"
                title="Previous step (←)"
                className="rounded-md p-1.5 text-slate-700 transition-colors hover:bg-white disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause flow playback' : 'Play flow'}
                title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={onNextStep}
                disabled={stepIndex >= lastVisibleRawIdx}
                aria-label="Next step"
                title="Next step (→)"
                className="rounded-md p-1.5 text-slate-700 transition-colors hover:bg-white disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Flow & Active/Hovered Step Label */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {flow.title}
                </span>
                <span
                  data-flow-ui="scrubber-step-badge"
                  className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-blue-700 ring-1 ring-blue-500/20 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-400/25"
                >
                  {stepNumbering.isOnPath
                    ? `Step ${visibleDisplayNum}/${visibleStepCount}`
                    : `Off-path · ${visibleStepCount} on-path`}
                </span>
                <span className="hidden shrink-0 font-mono text-[9.5px] text-slate-400 xl:inline">
                  ←/→ step · Space play
                </span>
              </div>
              {hoverStep && hoverIdx !== null ? (
                <p
                  className="truncate text-[11px] font-medium text-blue-700 dark:text-blue-300"
                  aria-live="polite"
                >
                  <span className="mr-1 rounded bg-blue-100 px-1 py-0.5 font-mono text-[9.5px] font-bold tabular-nums dark:bg-blue-900/60">
                    {hoverDisplayNum !== null ? `Preview #${hoverDisplayNum}` : 'Off-path'}
                  </span>
                  {hoverStep.title}
                </p>
              ) : (
                currentStep && (
                  <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                    {currentStep.title}
                  </p>
                )
              )}
            </div>
          </div>

          {/* Right Controls: Context: Focus | Full, Inactive Wires, Re-center, Speed, Exit */}
          <div className="flex flex-wrap items-center gap-1.5">
            {hasOptions && (
              <button
                type="button"
                onClick={() => setShowOptions((v) => !v)}
                aria-expanded={showOptions}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors sm:hidden ${
                  showOptions
                    ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <Sliders className="h-3 w-3" />
                <span>Options</span>
              </button>
            )}

            {/* Context: Focus | Full Toggle */}
            {onFlowContextModeChange && (
              <div
                data-flow-ui="context-toggle"
                role="group"
                aria-label="Flow context mode"
                className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900"
              >
                <span className="hidden pl-1.5 pr-1 font-mono text-[9.5px] font-semibold uppercase tracking-wide text-slate-400 md:inline">
                  Context
                </span>
                <button
                  type="button"
                  aria-pressed={flowContextMode === 'focus'}
                  onClick={() => onFlowContextModeChange('focus')}
                  title="Spotlight active step entities and fade non-active layout"
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors ${
                    flowContextMode === 'focus'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Focus className="h-3 w-3" />
                  <span>Focus</span>
                </button>
                <button
                  type="button"
                  aria-pressed={flowContextMode === 'full'}
                  onClick={() => onFlowContextModeChange('full')}
                  title="Show full layout context while keeping step path highlights"
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors ${
                    flowContextMode === 'full'
                      ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  <span>Full</span>
                </button>
              </div>
            )}

            {/* Toggle Non-Active Wires between Faint Hairlines and Hidden (in Focus mode) */}
            {flowContextMode === 'focus' && onHideInactiveFlowWiresChange && (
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
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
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
                <span className="hidden lg:inline">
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
                className={`relative inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  flowAutoFramePaused
                    ? 'border-amber-500/60 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-400/60 dark:bg-amber-950/50 dark:text-amber-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <Crosshair className="h-3 w-3 shrink-0" />
                <span>Re-center</span>
                {flowAutoFramePaused && (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-amber-500"
                  />
                )}
              </button>
            )}

            {/* Playback Speed */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900">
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
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Middle Row: Larger Connected Step Timeline (on-path 1..N pills + optional off-path reveal) */}
        <div
          data-flow-ui="step-timeline"
          className="mt-2.5 flex items-center gap-0.5 overflow-x-auto pb-1"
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
                    className={`h-[2px] w-2.5 transition-colors sm:w-3.5 ${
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
                  className={`group relative flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-mono tabular-nums transition-all shrink-0 ${
                    !isOnPath
                      ? isActive
                        ? 'border-dashed border-slate-500 bg-slate-600 font-semibold text-white'
                        : 'border-dashed border-slate-300 bg-slate-50/70 text-slate-400 opacity-55 hover:opacity-85 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-500'
                      : isActive
                        ? 'border-blue-500 bg-blue-600 font-semibold text-white shadow-md shadow-blue-600/20 ring-2 ring-blue-500/25'
                        : isVisited
                          ? 'border-blue-500/40 bg-blue-50 text-blue-700 hover:border-blue-500 hover:bg-blue-100 dark:border-blue-400/35 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-900/50'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="font-bold">{isOnPath ? displayNum : '·'}</span>
                  {isActive && (
                    <span className="hidden max-w-[170px] truncate font-sans text-[11px] font-medium text-blue-50 sm:inline">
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
                      className={`h-3 w-3 ${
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
              className={`ml-2 shrink-0 rounded-full border border-dashed px-2 py-1 font-mono text-[10px] font-medium transition-colors ${
                showOffPath
                  ? 'border-slate-400 bg-slate-100 text-slate-700 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-200'
                  : 'border-slate-300 bg-transparent text-slate-500 hover:border-slate-400 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {showOffPath ? 'Hide off-path' : `+${offPathCount} off-path`}
            </button>
          )}
        </div>

        {/* Path Breadcrumb Row: Ordered Entities Touched in This Step (Click = Select) */}
        {stepPathEntities.length > 0 && (
          <div
            data-flow-ui="step-path-breadcrumb"
            className="mt-1.5 flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-1.5 dark:border-slate-800"
          >
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              <Sparkles className="h-3 w-3 text-amber-500" />
              <span>Step Path</span>
            </span>
            <div className="flex items-center gap-1">
              {stepPathEntities.map((ent, idx) => {
                const isFocus = currentStep?.focusEntityId === ent.id;
                const isSel = selectedEntityId === ent.id;
                return (
                  <div key={ent.id} className="flex shrink-0 items-center gap-1">
                    {idx > 0 && (
                      <ChevronRight className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500" />
                    )}
                    <button
                      type="button"
                      data-flow-path-entity={ent.id}
                      onClick={() => onSelectEntity?.(ent.id)}
                      title={`Select ${ent.name}${isFocus ? ' (Focus Entity)' : ''}`}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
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
                      <span className="max-w-[140px] truncate">
                        {ent.shortLabel || ent.name}
                      </span>
                      {isFocus && (
                        <span className="rounded bg-amber-500/20 px-1 py-0.2 font-mono text-[8.5px] font-bold uppercase text-amber-700 dark:text-amber-300">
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

        {/* Bottom Row: Trigger Path Selector + Interactive Parameter Pills */}
        {hasOptions && (
          <div
            className={`mt-2 flex-wrap items-center gap-2 border-t border-slate-100 pt-2 dark:border-slate-800 ${
              showOptions ? 'flex' : 'hidden'
            } sm:flex`}
          >
            {/* Trigger Paths */}
            {flow.triggerPaths.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Route className="h-3 w-3" />
                  <span>Path</span>
                </span>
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
            )}

            {/* Interactive Parameter Pills */}
            {flow.parameters.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Sliders className="h-3 w-3" />
                  <span>Params</span>
                </span>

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
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900"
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
                            className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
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
            )}
          </div>
        )}
      </div>
    </div>
  );
}
