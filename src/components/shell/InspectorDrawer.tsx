import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Boxes,
  Cable,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  Cpu,
  Eye,
  GitBranch,
  Layers,
  LayoutGrid,
  Link2,
  Play,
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
import { useAtlasStore } from '../../store/atlasStore';
import { resolveEntityStateVisual, StateVisualRenderer } from '../micro';
import { OverviewPanel } from '../overview';
import { CopyButton } from './CopyButton';
import { buildEntityHierarchy, getInterconnectMediumMeta } from './interconnectMeta';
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
  /** Optional bus selection callback; falls back to store selection when omitted. */
  onSelectBus?: (busId: string) => void;
  onDrillDown: (entityId: string) => void;
  onJumpToStep: (stepId: string) => void;
  onOpenMicroView?: () => void;
  onClose?: () => void;
  /** All flows; enables the "Start here" guided flows and bus flow lookup. */
  flows?: Flow[];
  /** Start a flow from the overview or bus architecture sheet. */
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

type ConnectedLinkDirection = 'outgoing' | 'incoming' | 'internal';

interface ConnectedInterconnectRow {
  bus: BusLink;
  direction: ConnectedLinkDirection;
  peerEntityId: string | null;
  localEntityId: string;
}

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
  onSelectBus,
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
  const [linkFilter, setLinkFilter] = useState<'all' | ConnectedLinkDirection>('all');
  // Bottom-sheet expansion (only affects < lg screens).
  const [sheetExpanded, setSheetExpanded] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Reset scroll offset whenever selection or active flow changes.
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [selectedEntityId, selectedBusId, activeFlow?.id]);

  // Reset interconnect direction filter when switching selected entity.
  useEffect(() => {
    setLinkFilter('all');
  }, [selectedEntityId]);

  // Re-open the sheet when the user picks something new.
  useEffect(() => {
    if (selectedEntityId || selectedBusId || activeFlow) setSheetExpanded(true);
  }, [selectedEntityId, selectedBusId, activeFlow?.id]);

  const hierarchy = useMemo(() => buildEntityHierarchy(entities), [entities]);
  const entityById = hierarchy.entityById;

  const busById = useMemo(() => new Map(buses.map((b) => [b.id, b])), [buses]);

  const selectedEntity = useMemo(
    () => (selectedEntityId ? entityById.get(selectedEntityId) ?? null : null),
    [selectedEntityId, entityById],
  );

  const selectedBus = useMemo(
    () => (selectedBusId ? busById.get(selectedBusId) ?? null : null),
    [selectedBusId, busById],
  );

  const currentStep = useMemo(() => {
    if (!activeFlow || activeFlow.steps.length === 0) return null;
    const clamped = Math.max(0, Math.min(stepIndex, activeFlow.steps.length - 1));
    return activeFlow.steps[clamped] ?? null;
  }, [activeFlow, stepIndex]);

  // Switch context smartly when entity/bus selection or step changes.
  useEffect(() => {
    if (selectedBusId) {
      setContextMode('entity');
    } else if (
      selectedEntityId &&
      (!currentStep || selectedEntityId !== currentStep.focusEntityId)
    ) {
      setContextMode('entity');
    } else if (currentStep) {
      setContextMode('step');
    }
  }, [selectedEntityId, selectedBusId, currentStep?.id]);

  const handleInspectEntity = useCallback(
    (entityId: string) => {
      setContextMode('entity');
      onSelectEntity(entityId);
    },
    [onSelectEntity],
  );

  const handleInspectBus = useCallback(
    (busId: string, drillIfOverview = false) => {
      setContextMode('entity');
      if (onSelectBus) {
        onSelectBus(busId);
        return;
      }
      const bus = busById.get(busId);
      const commonContainer = bus
        ? hierarchy.findCommonZoomContainer(bus.fromEntityId, bus.toEntityId)
        : null;
      const store = useAtlasStore.getState();
      if (drillIfOverview && commonContainer !== null && store.zoomEntityId === null) {
        onDrillDown(commonContainer);
      }
      if (store.buses.some((b) => b.id === busId)) {
        store.selectFromSearch('bus', busId, commonContainer);
      } else {
        store.selectBus(busId);
      }
    },
    [onSelectBus, busById, hierarchy, onDrillDown],
  );

  const effectiveMode: 'step' | 'entity' | 'bus' | 'empty' = useMemo(() => {
    if (currentStep && (contextMode === 'step' || (!selectedEntity && !selectedBus))) {
      return 'step';
    }
    if (selectedEntity) return 'entity';
    if (selectedBus) return 'bus';
    if (currentStep) return 'step';
    return 'empty';
  }, [currentStep, contextMode, selectedEntity, selectedBus]);

  // Determine which entity's StateVisual to render live (only in step / entity modes).
  const visualTargetEntity = useMemo(() => {
    if (effectiveMode === 'bus' || effectiveMode === 'empty') {
      return null;
    }

    if (effectiveMode === 'entity' && selectedEntity) {
      const resolvedSel = resolveEntityStateVisual(
        selectedEntity,
        activeFlow,
        stepIndex,
        paramValues,
        activeTriggerPath,
      );
      if (resolvedSel.visual) return selectedEntity;
      return null;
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
    effectiveMode,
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

  // Auto-group specOverlays dynamically by unique specName according to effectiveMode.
  const groupedSpecTabs = useMemo(() => {
    const rawOverlays: SpecOverlay[] = [];

    if (effectiveMode === 'bus' && selectedBus) {
      rawOverlays.push(...selectedBus.specOverlays);
    } else if (effectiveMode === 'entity' && selectedEntity) {
      rawOverlays.push(...selectedEntity.specOverlays);
    } else if (effectiveMode === 'step' && currentStep) {
      rawOverlays.push(...currentStep.specOverlays);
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
  }, [effectiveMode, currentStep, selectedEntity, selectedBus, entityById]);

  useEffect(() => {
    if (groupedSpecTabs.length === 0) {
      setActiveSpecTab('');
      return;
    }
    if (!groupedSpecTabs.some((t) => t.specName === activeSpecTab)) {
      setActiveSpecTab(groupedSpecTabs[0].specName);
    }
  }, [groupedSpecTabs, activeSpecTab]);

  // Direct children and total nested sub-components for selectedEntity.
  const childEntities = useMemo(() => {
    if (!selectedEntity) return [];
    return hierarchy.childrenByParent.get(selectedEntity.id) ?? [];
  }, [hierarchy, selectedEntity]);

  const selectedEntityDescendantCount = useMemo(() => {
    if (!selectedEntity) return 0;
    return hierarchy.descendantCountById.get(selectedEntity.id) ?? 0;
  }, [hierarchy, selectedEntity]);

  const parentEntity = useMemo(() => {
    if (!selectedEntity?.parentId) return null;
    return entityById.get(selectedEntity.parentId) ?? null;
  }, [selectedEntity, entityById]);

  // Connected Interconnects Matrix for selectedEntity (including its nested subtree).
  const connectedInterconnects = useMemo(() => {
    if (!selectedEntity) {
      return {
        all: [] as ConnectedInterconnectRow[],
        outgoingCount: 0,
        incomingCount: 0,
        internalCount: 0,
      };
    }

    const subtreeIds = hierarchy.getSubtreeIds(selectedEntity.id);
    const outgoing: ConnectedInterconnectRow[] = [];
    const incoming: ConnectedInterconnectRow[] = [];
    const internal: ConnectedInterconnectRow[] = [];

    for (const bus of buses) {
      const fromIn = subtreeIds.has(bus.fromEntityId);
      const toIn = subtreeIds.has(bus.toEntityId);
      if (!fromIn && !toIn) continue;

      if (fromIn && !toIn) {
        outgoing.push({
          bus,
          direction: 'outgoing',
          peerEntityId: bus.toEntityId,
          localEntityId: bus.fromEntityId,
        });
      } else if (!fromIn && toIn) {
        incoming.push({
          bus,
          direction: 'incoming',
          peerEntityId: bus.fromEntityId,
          localEntityId: bus.toEntityId,
        });
      } else {
        internal.push({
          bus,
          direction: 'internal',
          peerEntityId: null,
          localEntityId: bus.fromEntityId,
        });
      }
    }

    return {
      all: [...outgoing, ...incoming, ...internal],
      outgoingCount: outgoing.length,
      incomingCount: incoming.length,
      internalCount: internal.length,
    };
  }, [selectedEntity, hierarchy, buses]);

  const filteredInterconnectRows = useMemo(() => {
    if (linkFilter === 'all') return connectedInterconnects.all;
    return connectedInterconnects.all.filter((row) => row.direction === linkFilter);
  }, [connectedInterconnects, linkFilter]);

  // Flows traversing selectedBus.
  const busTraversingFlows = useMemo(() => {
    if (!selectedBus) return [];
    const matches: Array<{ flow: Flow; activeStepCount: number; firstStepNumber: number }> = [];
    for (const flow of flows) {
      let activeStepCount = 0;
      let firstStepNumber = 0;
      flow.steps.forEach((step, idx) => {
        if (step.activeLinkIds.includes(selectedBus.id)) {
          activeStepCount += 1;
          if (firstStepNumber === 0) firstStepNumber = idx + 1;
        }
      });
      if (activeStepCount > 0) {
        matches.push({ flow, activeStepCount, firstStepNumber });
      }
    }
    return matches;
  }, [selectedBus, flows]);

  const activeTabData = useMemo(
    () => groupedSpecTabs.find((t) => t.specName === activeSpecTab) ?? groupedSpecTabs[0] ?? null,
    [groupedSpecTabs, activeSpecTab],
  );

  const contextLabel =
    effectiveMode === 'entity' && selectedEntity
      ? selectedEntity.shortLabel || selectedEntity.name
      : effectiveMode === 'bus' && selectedBus
        ? selectedBus.interconnectType ?? selectedBus.label
        : effectiveMode === 'step' && currentStep
          ? currentStep.title
          : null;

  const selectedBusMediumMeta = getInterconnectMediumMeta(selectedBus?.medium);

  return (
    <aside
      aria-label="Architecture and specification inspector"
      className={`relative z-20 flex w-full min-w-0 shrink-0 flex-col rounded-t-2xl border-t border-slate-200 bg-white/95 shadow-[0_-10px_30px_-12px_rgba(15,23,42,0.25)] backdrop-blur-md dark:border-slate-800 dark:bg-[#0F172A]/95 dark:shadow-[0_-10px_30px_-12px_rgba(0,0,0,0.6)] lg:h-full lg:max-h-none lg:w-[336px] xl:w-[360px] lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-none ${
        sheetExpanded ? 'h-[55%] max-h-[65vh]' : 'h-auto'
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
        className={`flex items-center justify-between gap-2 px-3.5 py-2 ${
          sheetExpanded
            ? 'border-b border-slate-200 dark:border-slate-800'
            : 'lg:border-b lg:border-slate-200 lg:dark:border-slate-800'
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {currentStep && (selectedEntity || selectedBus) ? (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setContextMode('step')}
                className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                  effectiveMode === 'step'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Step
              </button>
              <button
                type="button"
                onClick={() => setContextMode('entity')}
                className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                  effectiveMode !== 'step'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {selectedEntity ? 'Entity Spec' : 'Link Spec'}
              </button>
            </div>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 font-display text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {effectiveMode === 'empty'
                  ? 'Overview'
                  : effectiveMode === 'bus'
                    ? 'Interconnect'
                    : 'Inspector'}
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
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Hide inspector"
              title="Hide inspector panel"
            >
              <span>Hide</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Inspector Content */}
      <div
        ref={scrollContainerRef}
        className={`min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain p-3.5 pb-8 lg:block lg:pb-20 ${
          sheetExpanded ? '' : 'hidden'
        }`}
      >
        {/* Empty State → Overview / Subsystem Directory */}
        {effectiveMode === 'empty' && (
          <OverviewPanel
            entities={entities}
            buses={buses}
            flows={flows}
            title={appTitle}
            description={appDescription}
            onSelectEntity={handleInspectEntity}
            onDrillIn={onDrillDown}
            onSelectBus={(busId) => handleInspectBus(busId, true)}
            onStartFlow={onStartFlow}
          />
        )}

        {/* Step Narrative Mode */}
        {effectiveMode === 'step' && activeFlow && currentStep && (
          <>
            <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/70">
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
                  onClick={() => handleInspectEntity(currentStep.focusEntityId)}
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
                <h2 className="font-display text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                  {currentStep.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {currentStep.explanation}
                </p>
              </div>

              {/* Compact Active Interconnects Chip Row */}
              {currentStep.activeLinkIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 border-t border-slate-200/80 pt-2 dark:border-slate-800">
                  <span className="mr-0.5 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <Cable className="h-3 w-3" />
                    <span>Links:</span>
                  </span>
                  {currentStep.activeLinkIds.map((linkId) => {
                    const bus = busById.get(linkId);
                    if (!bus) return null;
                    return (
                      <button
                        key={bus.id}
                        type="button"
                        onClick={() => handleInspectBus(bus.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-800 transition-colors hover:border-blue-400 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500"
                      >
                        <Link2
                          className="h-2.5 w-2.5 shrink-0"
                          style={{ color: planeColor(bus.plane) }}
                        />
                        <span className="font-mono font-semibold">
                          {bus.interconnectType ?? bus.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                <BookOpen className="h-3 w-3 shrink-0" />
                <span className="min-w-0 flex-1 truncate" title={currentStep.sourceCitation}>
                  {currentStep.sourceCitation}
                </span>
                <CopyButton text={currentStep.sourceCitation} />
              </div>
            </section>

            {/* Live State Micro-View placed ABOVE Conditional Branches so it stays above the 900px fold */}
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

            {/* Conditional Branches */}
            {currentStep.branches.length > 0 && (
              <section className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/70">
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
              </section>
            )}
          </>
        )}

        {/* Entity Detail Mode */}
        {effectiveMode === 'entity' && selectedEntity && (
          <>
            <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {parentEntity && (
                    <button
                      type="button"
                      onClick={() => handleInspectEntity(parentEntity.id)}
                      className="mb-1 inline-flex items-center gap-1 rounded-md border border-slate-200/90 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 transition-colors hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-300"
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-sm"
                        style={{ backgroundColor: parentEntity.zoneColor }}
                      />
                      <span className="truncate">{parentEntity.shortLabel || parentEntity.name}</span>
                      <span>/</span>
                    </button>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: selectedEntity.zoneColor }}
                    />
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {selectedEntity.name}
                    </h2>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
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
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                    <span>Drill In ({selectedEntityDescendantCount})</span>
                  </button>
                )}
              </div>

              <p className="text-xs font-medium leading-relaxed text-slate-800 dark:text-slate-200">
                {selectedEntity.summary}
              </p>

              {/* Hardware & Protocol Spec Sheet Grid */}
              {selectedEntity.specs && selectedEntity.specs.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-slate-200/90 bg-white/90 p-2.5 dark:border-slate-700/80 dark:bg-slate-950/55">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <Cpu className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                    <span>Hardware &amp; Protocol Specs</span>
                  </div>
                  <dl className="grid grid-cols-2 gap-1.5">
                    {selectedEntity.specs.map((spec, idx) => (
                      <div
                        key={`${spec.label}-${idx}`}
                        className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/80"
                      >
                        <dt className="truncate font-mono text-[9px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {spec.label}
                        </dt>
                        <dd className="mt-0.5 break-words font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {spec.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {selectedEntity.deepDetails && (
                <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {selectedEntity.deepDetails}
                </p>
              )}

              <div className="flex items-center gap-1.5 pt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                <BookOpen className="h-3 w-3 shrink-0" />
                <span className="min-w-0 flex-1 truncate" title={selectedEntity.sourceCitation}>
                  {selectedEntity.sourceCitation}
                </span>
                <CopyButton text={selectedEntity.sourceCitation} />
              </div>
            </section>

            {/* "Inside This Block" Explorer */}
            {childEntities.length > 0 && (
              <section className="space-y-2.5 rounded-xl border border-blue-500/25 bg-gradient-to-b from-blue-50/50 to-white p-3.5 dark:border-blue-400/20 dark:from-blue-950/25 dark:to-slate-900/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    <Boxes className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>
                      Inside This Block ({selectedEntityDescendantCount} sub-component
                      {selectedEntityDescendantCount === 1 ? '' : 's'})
                    </span>
                  </div>
                  {selectedEntityDescendantCount > childEntities.length && (
                    <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-blue-700 dark:text-blue-300">
                      {childEntities.length} direct
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {childEntities.map((child) => {
                    const childDirectCount =
                      (hierarchy.childrenByParent.get(child.id) ?? []).length;
                    const childTotalDescendants =
                      hierarchy.descendantCountById.get(child.id) ?? 0;
                    const childSpecs = child.specs?.slice(0, 2) ?? [];

                    return (
                      <div
                        key={child.id}
                        className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm transition-colors hover:border-blue-400/80 dark:border-slate-800 dark:bg-slate-900/85 dark:hover:border-blue-500/70"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleInspectEntity(child.id)}
                            className="group flex min-w-0 flex-1 items-start gap-2 text-left"
                          >
                            <span
                              className="mt-1 h-3 w-3 shrink-0 rounded-sm"
                              style={{ backgroundColor: child.zoneColor }}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-display text-xs font-semibold text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
                                  {child.name}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                  {child.category}
                                </span>
                                {childTotalDescendants > 0 && (
                                  <span className="inline-flex items-center gap-0.5 rounded border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                                    <Layers className="h-2.5 w-2.5" />
                                    {childTotalDescendants} sub-block
                                    {childTotalDescendants === 1 ? '' : 's'}
                                  </span>
                                )}
                                {child.defaultStateVisual && (
                                  <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-800 dark:text-cyan-300">
                                    {child.defaultStateVisual.kind}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        </div>

                        {child.summary && (
                          <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                            {child.summary}
                          </p>
                        )}

                        {childSpecs.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {childSpecs.map((spec, sIdx) => (
                              <span
                                key={`${child.id}-spec-${sIdx}`}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200/90 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200"
                              >
                                <span className="text-slate-500 dark:text-slate-400">
                                  {spec.label}:
                                </span>
                                <span className="font-semibold">{spec.value}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800/80">
                          <button
                            type="button"
                            onClick={() => handleInspectEntity(child.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Inspect</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (childDirectCount > 0) {
                                onDrillDown(child.id);
                                handleInspectEntity(child.id);
                              } else {
                                onDrillDown(selectedEntity.id);
                                handleInspectEntity(child.id);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-blue-700"
                          >
                            <ZoomIn className="h-3 w-3" />
                            <span>Drill Inside</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Connected Interconnects Matrix on Every Entity */}
            {connectedInterconnects.all.length > 0 && (
              <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    <Cable className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Connected Interconnects ({connectedInterconnects.all.length})</span>
                  </div>

                  {/* Direction Filter Pills when multiple buckets exist */}
                  {[
                    connectedInterconnects.outgoingCount > 0,
                    connectedInterconnects.incomingCount > 0,
                    connectedInterconnects.internalCount > 0,
                  ].filter(Boolean).length > 1 && (
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-950">
                      <button
                        type="button"
                        onClick={() => setLinkFilter('all')}
                        className={`rounded px-1.5 py-0.5 font-mono font-medium ${
                          linkFilter === 'all'
                            ? 'bg-slate-900 text-white dark:bg-blue-600'
                            : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                        }`}
                      >
                        All ({connectedInterconnects.all.length})
                      </button>
                      {connectedInterconnects.outgoingCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setLinkFilter('outgoing')}
                          className={`rounded px-1.5 py-0.5 font-mono font-medium ${
                            linkFilter === 'outgoing'
                              ? 'bg-slate-900 text-white dark:bg-blue-600'
                              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                          }`}
                        >
                          Out ({connectedInterconnects.outgoingCount})
                        </button>
                      )}
                      {connectedInterconnects.incomingCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setLinkFilter('incoming')}
                          className={`rounded px-1.5 py-0.5 font-mono font-medium ${
                            linkFilter === 'incoming'
                              ? 'bg-slate-900 text-white dark:bg-blue-600'
                              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                          }`}
                        >
                          In ({connectedInterconnects.incomingCount})
                        </button>
                      )}
                      {connectedInterconnects.internalCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setLinkFilter('internal')}
                          className={`rounded px-1.5 py-0.5 font-mono font-medium ${
                            linkFilter === 'internal'
                              ? 'bg-slate-900 text-white dark:bg-blue-600'
                              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                          }`}
                        >
                          Internal ({connectedInterconnects.internalCount})
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  {filteredInterconnectRows.map((row) => {
                    const { bus, direction, peerEntityId, localEntityId } = row;
                    const mediumMeta = getInterconnectMediumMeta(bus.medium);
                    const peerEntity = peerEntityId ? entityById.get(peerEntityId) ?? null : null;
                    const localEntity = entityById.get(localEntityId) ?? null;
                    const fromEnt = entityById.get(bus.fromEntityId) ?? null;
                    const toEnt = entityById.get(bus.toEntityId) ?? null;
                    const typeBadge = bus.interconnectType ?? bus.label;

                    return (
                      <div
                        key={`${direction}:${bus.id}`}
                        className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900/85"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                            {/* Direction Pill */}
                            <span
                              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                direction === 'outgoing'
                                  ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
                                  : direction === 'incoming'
                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-violet-500/10 text-violet-700 dark:text-violet-300'
                              }`}
                            >
                              {direction === 'outgoing' && (
                                <>
                                  <ArrowUpRight className="h-3 w-3" />
                                  <span>OUT</span>
                                </>
                              )}
                              {direction === 'incoming' && (
                                <>
                                  <ArrowDownLeft className="h-3 w-3" />
                                  <span>IN</span>
                                </>
                              )}
                              {direction === 'internal' && (
                                <>
                                  <ArrowLeftRight className="h-3 w-3" />
                                  <span>INT</span>
                                </>
                              )}
                            </span>

                            {/* Interconnect Type Badge */}
                            <button
                              type="button"
                              onClick={() => handleInspectBus(bus.id)}
                              className="min-w-0 truncate rounded-md border px-2 py-0.5 text-left font-mono text-[11px] font-semibold transition-opacity hover:opacity-85"
                              style={{
                                borderColor: planeTint(bus.plane, 45),
                                backgroundColor: planeTint(bus.plane, 10),
                                color: planeColor(bus.plane),
                              }}
                              title={bus.label}
                            >
                              {typeBadge}
                            </button>
                          </div>

                          {/* Inspect Bus Button */}
                          <button
                            type="button"
                            onClick={() => handleInspectBus(bus.id)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500"
                            aria-label={`Inspect interconnect ${typeBadge}`}
                          >
                            <Link2 className="h-3 w-3" />
                            <span>Bus Spec</span>
                          </button>
                        </div>

                        {bus.interconnectType && bus.label !== bus.interconnectType && (
                          <p className="mt-1 truncate text-[11px] text-slate-600 dark:text-slate-300">
                            {bus.label}
                          </p>
                        )}

                        {/* Hardware Link Parameters */}
                        {(mediumMeta || bus.bandwidth || bus.lanesOrWidth) && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px]">
                            {mediumMeta && (
                              <span
                                className={`rounded border px-1.5 py-0.5 font-medium ${mediumMeta.badgeClass}`}
                              >
                                {mediumMeta.short}
                              </span>
                            )}
                            {bus.bandwidth && (
                              <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                {bus.bandwidth}
                              </span>
                            )}
                            {bus.lanesOrWidth && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono tabular-nums text-slate-600 dark:bg-slate-800/80 dark:text-slate-300">
                                {bus.lanesOrWidth}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Connected Peer Entity (1-click jump) */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-1.5 text-[11px] dark:border-slate-800/80">
                          {direction !== 'internal' ? (
                            <>
                              <span className="text-[10px] uppercase tracking-wider text-slate-400">
                                {direction === 'outgoing' ? 'Peer →' : '← Peer'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  peerEntityId && handleInspectEntity(peerEntityId)
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-800 transition-colors hover:border-blue-400 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500"
                              >
                                {peerEntity && (
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-sm"
                                    style={{ backgroundColor: peerEntity.zoneColor }}
                                  />
                                )}
                                <span className="truncate">
                                  {peerEntity?.shortLabel ??
                                    peerEntity?.name ??
                                    peerEntityId}
                                </span>
                              </button>

                              {localEntity && localEntity.id !== selectedEntity.id && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                                  <span>via</span>
                                  <button
                                    type="button"
                                    onClick={() => handleInspectEntity(localEntity.id)}
                                    className="rounded border border-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:text-slate-300"
                                  >
                                    {localEntity.shortLabel || localEntity.name}
                                  </button>
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleInspectEntity(bus.fromEntityId)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-800 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                {fromEnt && (
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-sm"
                                    style={{ backgroundColor: fromEnt.zoneColor }}
                                  />
                                )}
                                <span className="truncate">
                                  {fromEnt?.shortLabel ?? bus.fromEntityId}
                                </span>
                              </button>
                              <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" />
                              <button
                                type="button"
                                onClick={() => handleInspectEntity(bus.toEntityId)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-800 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                {toEnt && (
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-sm"
                                    style={{ backgroundColor: toEnt.zoneColor }}
                                  />
                                )}
                                <span className="truncate">
                                  {toEnt?.shortLabel ?? bus.toEntityId}
                                </span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}

        {/* Rich Interconnect / Bus Architecture Sheet */}
        {effectiveMode === 'bus' && selectedBus && (
          <>
            <section className="space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <Cable
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: planeColor(selectedBus.plane) }}
                    />
                    <span>Interconnect Architecture Sheet</span>
                  </div>
                  <h2 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {selectedBus.interconnectType ?? selectedBus.label}
                  </h2>
                  {selectedBus.interconnectType &&
                    selectedBus.label !== selectedBus.interconnectType && (
                      <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                        {selectedBus.label}
                      </p>
                    )}
                </div>

                <span
                  className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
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

              {/* Interconnect Technical Spec Sheet Grid */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200/90 bg-white/90 p-2.5 dark:border-slate-700/80 dark:bg-slate-950/55">
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/80">
                  <div className="font-mono text-[9px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Interconnect Type
                  </div>
                  <div className="mt-0.5 break-words font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {selectedBus.interconnectType ?? selectedBus.label}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/80">
                  <div className="font-mono text-[9px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Physical Medium
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {selectedBusMediumMeta ? (
                      <span
                        className={`inline-block rounded border px-1.5 py-0.5 text-[10px] ${selectedBusMediumMeta.badgeClass}`}
                      >
                        {selectedBusMediumMeta.label}
                      </span>
                    ) : (
                      PLANE_META[selectedBus.plane].label
                    )}
                  </div>
                </div>

                {selectedBus.bandwidth && (
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/80">
                    <div className="font-mono text-[9px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Bandwidth / Rate
                    </div>
                    <div className="mt-0.5 break-words font-mono text-[11px] font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                      {selectedBus.bandwidth}
                    </div>
                  </div>
                )}

                {selectedBus.lanesOrWidth && (
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/80">
                    <div className="font-mono text-[9px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Lanes / Bus Width
                    </div>
                    <div className="mt-0.5 break-words font-mono text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {selectedBus.lanesOrWidth}
                    </div>
                  </div>
                )}
              </div>

              {/* From -> To Hardware Endpoints Card */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Connected Endpoints
                </div>
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  {[
                    { role: 'Initiator / Source', id: selectedBus.fromEntityId },
                    { role: 'Target / Completer', id: selectedBus.toEntityId },
                  ].map((ep, idx) => {
                    const ent = entityById.get(ep.id);
                    const parent = ent?.parentId ? entityById.get(ent.parentId) : null;
                    const card = (
                      <button
                        type="button"
                        onClick={() => handleInspectEntity(ep.id)}
                        className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500"
                      >
                        <span className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                          {ep.role}
                        </span>
                        <span className="flex min-w-0 items-center gap-1.5">
                          {ent && (
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-sm"
                              style={{ backgroundColor: ent.zoneColor }}
                            />
                          )}
                          <span className="truncate font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {ent?.shortLabel ?? ent?.name ?? ep.id}
                          </span>
                        </span>
                        <span className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {parent ? `${parent.shortLabel} · ` : ''}
                          {ent?.category ?? 'Block'}
                        </span>
                      </button>
                    );

                    return (
                      <Fragment key={`${ep.role}:${ep.id}`}>
                        {card}
                        {idx === 0 && (
                          <div
                            className="flex h-7 w-7 items-center justify-center rounded-full border"
                            style={{
                              borderColor: planeTint(selectedBus.plane, 45),
                              backgroundColor: planeTint(selectedBus.plane, 12),
                              color: planeColor(selectedBus.plane),
                            }}
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </div>
                        )}
                      </Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Summary */}
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {selectedBus.summary}
              </p>

              {/* Visual OSI / Protocol Layer Stack */}
              {selectedBus.protocolLayers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1">
                      <Layers className="h-3 w-3" />
                      <span>Protocol Layer Stack ({selectedBus.protocolLayers.length})</span>
                    </span>
                    <span className="font-mono text-[9px] font-normal">Upper &rarr; Physical</span>
                  </div>
                  <div className="space-y-1">
                    {selectedBus.protocolLayers.map((layer, idx) => {
                      const layerNum = selectedBus.protocolLayers.length - idx;
                      return (
                        <div
                          key={`${layer}-${idx}`}
                          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/70"
                          style={{
                            borderLeftWidth: '3px',
                            borderLeftColor: planeColor(selectedBus.plane),
                          }}
                        >
                          <span
                            className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                            style={{
                              backgroundColor: planeTint(selectedBus.plane, 12),
                              color: planeColor(selectedBus.plane),
                            }}
                          >
                            L{layerNum}
                          </span>
                          <span className="min-w-0 flex-1 break-words font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200">
                            {layer}
                          </span>
                        </div>
                      );
                    })}
                  </div>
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

            {/* Flows Traversing This Interconnect */}
            {busTraversingFlows.length > 0 && (
              <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <Play className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                  <span>Flows Traversing This Interconnect ({busTraversingFlows.length})</span>
                </div>
                <div className="space-y-1.5">
                  {busTraversingFlows.map(({ flow, activeStepCount, firstStepNumber }) => (
                    <button
                      key={flow.id}
                      type="button"
                      disabled={!onStartFlow}
                      onClick={() => onStartFlow?.(flow.id)}
                      className="group flex w-full items-start justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/50 disabled:cursor-default dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500 dark:hover:bg-blue-950/30"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-display text-xs font-semibold text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
                          {flow.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {flow.domain}
                          </span>
                          <span className="rounded bg-blue-500/10 px-1.5 py-0.5 font-mono font-medium tabular-nums text-blue-700 dark:text-blue-300">
                            {activeStepCount}/{flow.steps.length} step
                            {activeStepCount === 1 ? '' : 's'} (from step {firstStepNumber})
                          </span>
                        </div>
                      </div>
                      {onStartFlow && (
                        <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white transition-colors group-hover:bg-blue-700">
                          <Play className="h-2.5 w-2.5" />
                          <span>Launch</span>
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* Embedded Live StateVisualRenderer (Entity mode; Step mode renders it above branches) */}
        {effectiveMode !== 'step' && resolvedVisual.visual && visualTargetEntity && (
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
