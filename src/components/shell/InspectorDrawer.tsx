import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CornerDownRight,
  GitBranch,
  Layers,
  LayoutGrid,
  Link2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  BusLink,
  Entity,
  Flow,
  RequirementLevel,
  SpecOverlay,
} from '../../schema/atlas';
import { resolveEntityStateVisual, StateVisualRenderer } from '../micro';
import { OverviewPanel } from '../overview';
import { CopyButton } from './CopyButton';
import { planeColor, planeTint, PLANE_META } from './planeMeta';

export interface InspectorDrawerProps {
  entities: Entity[];
  buses?: BusLink[];
  selectedEntityId: string | null;
  selectedBusId?: string | null;
  activeFlow: Flow | null;
  stepIndex: number;
  activeTriggerPath?: string | null;
  paramValues: Record<string, string | boolean>;
  onParamChange: (paramId: string, value: string | boolean) => void;
  onSelectEntity: (entityId: string) => void;
  onDrillDown: (entityId: string) => void;
  onJumpToStep: (stepId: string) => void;
  onOpenMicroView?: () => void;
  onClose?: () => void;
  /** All flows; enables the "Start here" guided flows in the overview. */
  flows?: Flow[];
  /** Start a flow from the overview's "Start here" list. */
  onStartFlow?: (flowId: string) => void;
  /** Brand name used in the overview heading. */
  appTitle?: string;
  /** Override for the overview purpose paragraph. */
  appDescription?: string;
}

const REQ_BADGE_STYLE: Record<RequirementLevel, string> = {
  mandatory:
    'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  recommended:
    'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  conditional:
    'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  optional:
    'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:text-slate-300',
  informative:
    'border-cyan-500/35 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  prohibited:
    'border-red-600/40 bg-red-600/15 text-red-700 dark:text-red-300',
};

export function InspectorDrawer({
  entities,
  buses = [],
  selectedEntityId,
  selectedBusId = null,
  activeFlow,
  stepIndex,
  activeTriggerPath,
  paramValues,
  onParamChange,
  onSelectEntity,
  onDrillDown,
  onJumpToStep,
  onOpenMicroView,
  onClose,
  flows = [],
  onStartFlow,
  appTitle,
  appDescription,
}: InspectorDrawerProps) {
  const [contextMode, setContextMode] = useState<'step' | 'entity'>('step');
  const [activeSpecTab, setActiveSpecTab] = useState<string>('');
  // Bottom-sheet expansion (only affects < lg screens).
  const [sheetExpanded, setSheetExpanded] = useState(true);

  // Re-open the sheet when the user picks something new.
  useEffect(() => {
    if (selectedEntityId || selectedBusId || activeFlow) setSheetExpanded(true);
  }, [selectedEntityId, selectedBusId, activeFlow?.id]);

  const entityById = useMemo(
    () => new Map(entities.map((e) => [e.id, e])),
    [entities],
  );

  const selectedEntity = useMemo(
    () => (selectedEntityId ? entityById.get(selectedEntityId) ?? null : null),
    [selectedEntityId, entityById],
  );

  const selectedBus = useMemo(
    () => (selectedBusId ? buses.find((b) => b.id === selectedBusId) ?? null : null),
    [selectedBusId, buses],
  );

  const currentStep = useMemo(() => {
    if (!activeFlow || activeFlow.steps.length === 0) return null;
    const clamped = Math.max(0, Math.min(stepIndex, activeFlow.steps.length - 1));
    return activeFlow.steps[clamped] ?? null;
  }, [activeFlow, stepIndex]);

  // Switch context smartly when selection or step changes
  useEffect(() => {
    if (selectedEntityId && (!currentStep || selectedEntityId !== currentStep.focusEntityId)) {
      setContextMode('entity');
    } else if (currentStep) {
      setContextMode('step');
    }
  }, [selectedEntityId, currentStep?.id]);

  // Determine which entity's StateVisual to render live
  const visualTargetEntity = useMemo(() => {
    if (selectedEntity) {
      const resolvedSel = resolveEntityStateVisual(
        selectedEntity,
        activeFlow,
        stepIndex,
        paramValues,
        activeTriggerPath,
      );
      if (resolvedSel.visual) return selectedEntity;
    }

    if (currentStep) {
      const focusEnt = entityById.get(currentStep.focusEntityId);
      if (focusEnt) {
        const resolvedFocus = resolveEntityStateVisual(
          focusEnt,
          activeFlow,
          stepIndex,
          paramValues,
          activeTriggerPath,
        );
        if (resolvedFocus.visual) return focusEnt;
      }

      for (const patch of currentStep.stateVisualPatches) {
        const patchedEnt = entityById.get(patch.targetEntityId);
        if (patchedEnt) return patchedEnt;
      }
    }

    return null;
  }, [
    selectedEntity,
    currentStep,
    entityById,
    activeFlow,
    stepIndex,
    paramValues,
    activeTriggerPath,
  ]);

  const resolvedVisual = useMemo(
    () =>
      resolveEntityStateVisual(
        visualTargetEntity,
        activeFlow,
        stepIndex,
        paramValues,
        activeTriggerPath,
      ),
    [visualTargetEntity, activeFlow, stepIndex, paramValues, activeTriggerPath],
  );

  // Auto-group specOverlays dynamically by unique specName
  const groupedSpecTabs = useMemo(() => {
    const rawOverlays: SpecOverlay[] = [];

    if (currentStep && (contextMode === 'step' || !selectedEntity)) {
      rawOverlays.push(...currentStep.specOverlays);
    }
    if (selectedEntity) {
      rawOverlays.push(...selectedEntity.specOverlays);
    } else if (selectedBus) {
      rawOverlays.push(...selectedBus.specOverlays);
    } else if (currentStep) {
      const focusEnt = entityById.get(currentStep.focusEntityId);
      if (focusEnt) rawOverlays.push(...focusEnt.specOverlays);
    }

    const bySpec = new Map<string, SpecOverlay[]>();
    const seenKey = new Set<string>();

    for (const overlay of rawOverlays) {
      const dedupeKey = `${overlay.specName}::${overlay.sectionRef}::${overlay.sourceCitation}`;
      if (seenKey.has(dedupeKey)) continue;
      seenKey.add(dedupeKey);

      const list = bySpec.get(overlay.specName) ?? [];
      list.push(overlay);
      bySpec.set(overlay.specName, list);
    }

    return Array.from(bySpec.entries()).map(([specName, overlays]) => ({
      specName,
      overlays,
    }));
  }, [currentStep, contextMode, selectedEntity, selectedBus, entityById]);

  useEffect(() => {
    if (groupedSpecTabs.length === 0) {
      setActiveSpecTab('');
      return;
    }
    if (!groupedSpecTabs.some((t) => t.specName === activeSpecTab)) {
      setActiveSpecTab(groupedSpecTabs[0].specName);
    }
  }, [groupedSpecTabs, activeSpecTab]);

  const childEntities = useMemo(() => {
    if (!selectedEntity) return [];
    return entities.filter((e) => e.parentId === selectedEntity.id);
  }, [entities, selectedEntity]);

  const effectiveMode: 'step' | 'entity' | 'bus' | 'empty' = useMemo(() => {
    if (currentStep && (contextMode === 'step' || (!selectedEntity && !selectedBus))) {
      return 'step';
    }
    if (selectedEntity) return 'entity';
    if (selectedBus) return 'bus';
    if (currentStep) return 'step';
    return 'empty';
  }, [currentStep, contextMode, selectedEntity, selectedBus]);

  const activeTabData = useMemo(
    () => groupedSpecTabs.find((t) => t.specName === activeSpecTab) ?? groupedSpecTabs[0] ?? null,
    [groupedSpecTabs, activeSpecTab],
  );

  const contextLabel =
    effectiveMode === 'entity' && selectedEntity
      ? selectedEntity.shortLabel || selectedEntity.name
      : effectiveMode === 'bus' && selectedBus
        ? selectedBus.label
        : effectiveMode === 'step' && currentStep
          ? currentStep.title
          : null;

  return (
    <aside
      aria-label="Architecture and specification inspector"
      className={`relative z-20 flex w-full min-w-0 shrink-0 flex-col rounded-t-2xl border-t border-slate-200 bg-white/95 shadow-[0_-10px_30px_-12px_rgba(15,23,42,0.25)] backdrop-blur-md dark:border-slate-800 dark:bg-[#0F172A]/95 dark:shadow-[0_-10px_30px_-12px_rgba(0,0,0,0.6)] lg:h-full lg:w-[35%] lg:min-w-[330px] lg:max-w-[560px] lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-none ${
        sheetExpanded ? 'h-[55%]' : 'h-auto'
      }`}
    >
      {/* Bottom-sheet grab handle (small screens only) */}
      <button
        type="button"
        onClick={() => setSheetExpanded((v) => !v)}
        aria-label={sheetExpanded ? 'Collapse inspector' : 'Expand inspector'}
        aria-expanded={sheetExpanded}
        className="flex w-full items-center justify-center pt-1.5 lg:hidden"
      >
        <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600" />
      </button>

      {/* Top Drawer Bar */}
      <div
        className={`flex items-center justify-between gap-2 px-4 py-2 lg:py-2.5 ${
          sheetExpanded ? 'border-b border-slate-200 dark:border-slate-800' : 'lg:border-b lg:border-slate-200 lg:dark:border-slate-800'
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {currentStep && (selectedEntity || selectedBus) ? (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setContextMode('step')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  effectiveMode === 'step'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Step Narrative
              </button>
              <button
                type="button"
                onClick={() => setContextMode('entity')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  effectiveMode !== 'step'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {selectedEntity ? 'Entity Spec' : 'Bus Spec'}
              </button>
            </div>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 font-display text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {effectiveMode === 'empty' ? 'Overview' : 'Inspector'}
              </span>
              {contextLabel && (
                <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-200 lg:hidden">
                  · {contextLabel}
                </span>
              )}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSheetExpanded((v) => !v)}
            aria-label={sheetExpanded ? 'Collapse inspector' : 'Expand inspector'}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 lg:hidden"
          >
            {sheetExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          {resolvedVisual.visual && onOpenMicroView && (
            <button
              type="button"
              onClick={onOpenMicroView}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <LayoutGrid className="h-3 w-3" />
              <span>Expand</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Close inspector"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Inspector Content */}
      <div
        className={`min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 pb-8 lg:block lg:pb-24 ${
          sheetExpanded ? '' : 'hidden'
        }`}
      >
        {/* Empty State → Overview / landing panel */}
        {effectiveMode === 'empty' && (
          <OverviewPanel
            entities={entities}
            buses={buses}
            flows={flows}
            title={appTitle}
            description={appDescription}
            onDrillIn={onDrillDown}
            onStartFlow={onStartFlow}
          />
        )}

        {/* Step Narrative Mode */}
        {effectiveMode === 'step' && activeFlow && currentStep && (
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-white">
                  STEP {stepIndex + 1}/{activeFlow.steps.length}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {activeFlow.domain}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onSelectEntity(currentStep.focusEntityId)}
                className="inline-flex items-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-300"
              >
                <Layers className="h-3 w-3" />
                <span>
                  {entityById.get(currentStep.focusEntityId)?.shortLabel ??
                    currentStep.focusEntityId}
                </span>
              </button>
            </div>

            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {currentStep.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {currentStep.explanation}
              </p>
            </div>

            {/* Branch Jump Chips */}
            {currentStep.branches.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <GitBranch className="h-3 w-3" />
                  <span>Conditional Branches</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {currentStep.branches.map((branch) => (
                    <button
                      key={`${branch.label}:${branch.targetStepId}`}
                      type="button"
                      onClick={() => onJumpToStep(branch.targetStepId)}
                      title={branch.condition}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-500/20 dark:text-amber-200"
                    >
                      <CornerDownRight className="h-3 w-3" />
                      <span>{branch.label}</span>
                      <span className="font-mono text-[10px] opacity-75">
                        ({branch.condition})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5 pt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
              <BookOpen className="h-3 w-3 shrink-0" />
              <span className="min-w-0 flex-1 truncate" title={currentStep.sourceCitation}>
                {currentStep.sourceCitation}
              </span>
              <CopyButton text={currentStep.sourceCitation} />
            </div>
          </section>
        )}

        {/* Entity Detail Mode */}
        {effectiveMode === 'entity' && selectedEntity && (
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-sm shrink-0"
                    style={{ backgroundColor: selectedEntity.zoneColor }}
                  />
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {selectedEntity.name}
                  </h2>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {selectedEntity.category}
                  </span>
                  {selectedEntity.planeTags.map((plane) => (
                    <span
                      key={plane}
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium"
                      title={PLANE_META[plane].description}
                      style={{
                        borderColor: planeTint(plane, 45),
                        backgroundColor: planeTint(plane, 10),
                        color: planeColor(plane),
                      }}
                    >
                      {PLANE_META[plane].label}
                    </span>
                  ))}
                </div>
              </div>

              {childEntities.length > 0 && (
                <button
                  type="button"
                  onClick={() => onDrillDown(selectedEntity.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                  <span>Drill In ({childEntities.length})</span>
                </button>
              )}
            </div>

            <p className="text-xs font-medium leading-relaxed text-slate-800 dark:text-slate-200">
              {selectedEntity.summary}
            </p>

            {selectedEntity.deepDetails && (
              <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {selectedEntity.deepDetails}
              </p>
            )}

            {childEntities.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Sub-components
                </div>
                <div className="flex flex-wrap gap-1">
                  {childEntities.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => onSelectEntity(child.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <span>{child.shortLabel || child.name}</span>
                      <ChevronRight className="h-3 w-3 text-slate-400" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5 pt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
              <BookOpen className="h-3 w-3 shrink-0" />
              <span className="min-w-0 flex-1 truncate" title={selectedEntity.sourceCitation}>
                {selectedEntity.sourceCitation}
              </span>
              <CopyButton text={selectedEntity.sourceCitation} />
            </div>
          </section>
        )}

        {/* Bus Detail Mode */}
        {effectiveMode === 'bus' && selectedBus && (
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 shrink-0" style={{ color: planeColor(selectedBus.plane) }} />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {selectedBus.label}
                </h2>
              </div>
              <span
                className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                title={PLANE_META[selectedBus.plane].description}
                style={{
                  borderColor: planeTint(selectedBus.plane, 45),
                  backgroundColor: planeTint(selectedBus.plane, 10),
                  color: planeColor(selectedBus.plane),
                }}
              >
                {PLANE_META[selectedBus.plane].label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => onSelectEntity(selectedBus.fromEntityId)}
                className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {entityById.get(selectedBus.fromEntityId)?.shortLabel ??
                  selectedBus.fromEntityId}
              </button>
              <span className="text-slate-400">&rarr;</span>
              <button
                type="button"
                onClick={() => onSelectEntity(selectedBus.toEntityId)}
                className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {entityById.get(selectedBus.toEntityId)?.shortLabel ??
                  selectedBus.toEntityId}
              </button>
            </div>

            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {selectedBus.summary}
            </p>

            {selectedBus.protocolLayers.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {selectedBus.protocolLayers.map((layer) => (
                  <span
                    key={layer}
                    className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {layer}
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5 pt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
              <BookOpen className="h-3 w-3 shrink-0" />
              <span className="min-w-0 flex-1 truncate" title={selectedBus.sourceCitation}>
                {selectedBus.sourceCitation}
              </span>
              <CopyButton text={selectedBus.sourceCitation} />
            </div>
          </section>
        )}

        {/* Embedded Live StateVisualRenderer */}
        {resolvedVisual.visual && visualTargetEntity && (
          <section className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Live State Micro-View &bull; {visualTargetEntity.shortLabel}
              </span>
            </div>
            <StateVisualRenderer
              visual={resolvedVisual.visual}
              title={visualTargetEntity.name}
              activePatchSummary={resolvedVisual.activePatchSummary}
              isPatchedThisStep={resolvedVisual.isPatchedThisStep}
              sourceCitation={visualTargetEntity.sourceCitation}
              paramValues={paramValues}
              onParamChange={onParamChange}
              compact
            />
          </section>
        )}

        {/* Auto-grouped Dynamic Spec Tabs */}
        {groupedSpecTabs.length > 0 && (
          <section className="space-y-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Specification Overlays ({groupedSpecTabs.length})
            </div>

            {/* Tab Bar */}
            <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2 dark:border-slate-800">
              {groupedSpecTabs.map((tab) => {
                const isActive = activeTabData?.specName === tab.specName;
                return (
                  <button
                    key={tab.specName}
                    type="button"
                    onClick={() => setActiveSpecTab(tab.specName)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-sm dark:bg-blue-600 dark:text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tab.specName}
                  </button>
                );
              })}
            </div>

            {/* Active Spec Tab Panels */}
            {activeTabData && (
              <div className="space-y-3">
                {activeTabData.overlays.map((overlay, idx) => (
                  <div
                    key={`${overlay.specName}-${overlay.sectionRef}-${idx}`}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/80"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 break-words font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {overlay.sectionRef}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          REQ_BADGE_STYLE[overlay.requirementLevel]
                        }`}
                      >
                        {overlay.requirementLevel}
                      </span>
                    </div>

                    {overlay.fieldsOrRegisters.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                        <table className="w-full border-collapse text-left text-[11px]">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                              <th className="px-2 py-1.5">Name</th>
                              <th className="px-2 py-1.5">Offset</th>
                              <th className="px-2 py-1.5">Bits</th>
                              <th className="px-2 py-1.5">Value</th>
                              <th className="px-2 py-1.5">Description</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {overlay.fieldsOrRegisters.map((field, fIdx) => (
                              <tr
                                key={`${field.name}-${fIdx}`}
                                className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                              >
                                <td className="px-2 py-1.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                                  {field.name}
                                </td>
                                <td className="px-2 py-1.5 font-mono tabular-nums text-blue-700 dark:text-blue-300">
                                  {field.offset ?? '—'}
                                </td>
                                <td className="px-2 py-1.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                  {field.bits ?? field.size ?? '—'}
                                </td>
                                <td className="px-2 py-1.5 font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                                  {field.value ?? field.access ?? '—'}
                                </td>
                                <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">
                                  {field.description}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {overlay.notes && (
                      <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {overlay.notes}
                      </p>
                    )}

                    <div className="flex items-start gap-1.5 border-t border-slate-100 pt-2 font-mono text-[10px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <BookOpen className="mt-0.5 h-3 w-3 shrink-0" />
                      <span className="min-w-0 flex-1 break-words">{overlay.sourceCitation}</span>
                      <CopyButton
                        text={`${overlay.specName}, ${overlay.sectionRef} — ${overlay.sourceCitation}`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  );
}
