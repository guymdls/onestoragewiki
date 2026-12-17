import { useMemo, useState } from 'react';
import { Layers, LayoutGrid, Sparkles, ArrowLeftRight } from 'lucide-react';
import { Entity, Flow } from '../../schema/atlas';
import { isStepVisible, resolveEntityStateVisual } from './applyVisualPatches';
import { StateVisualRenderer } from './StateVisualRenderer';

export interface MicroWorkspaceProps {
  entities: Entity[];
  selectedEntityId: string | null;
  activeFlow: Flow | null;
  stepIndex: number;
  activeTriggerPath?: string | null;
  paramValues: Record<string, string | boolean>;
  onParamChange: (paramId: string, value: string | boolean) => void;
  onSelectEntity: (entityId: string) => void;
  onSwitchToIso?: () => void;
}

export function MicroWorkspace({
  entities,
  selectedEntityId,
  activeFlow,
  stepIndex,
  activeTriggerPath,
  paramValues,
  onParamChange,
  onSelectEntity,
  onSwitchToIso,
}: MicroWorkspaceProps) {
  const [filterKind, setFilterKind] = useState<string>('all');

  const entityById = useMemo(
    () => new Map(entities.map((e) => [e.id, e])),
    [entities],
  );

  const currentStep = useMemo(() => {
    if (!activeFlow || activeFlow.steps.length === 0) return null;
    const clamped = Math.max(0, Math.min(stepIndex, activeFlow.steps.length - 1));
    return activeFlow.steps[clamped] ?? null;
  }, [activeFlow, stepIndex]);

  const primaryEntity = useMemo(() => {
    if (selectedEntityId) {
      const sel = entityById.get(selectedEntityId);
      if (sel) {
        const resolved = resolveEntityStateVisual(
          sel,
          activeFlow,
          stepIndex,
          paramValues,
          activeTriggerPath,
        );
        if (resolved.visual) return sel;
      }
    }
    if (currentStep) {
      const focused = entityById.get(currentStep.focusEntityId);
      if (focused) {
        const resolvedFocus = resolveEntityStateVisual(
          focused,
          activeFlow,
          stepIndex,
          paramValues,
          activeTriggerPath,
        );
        if (resolvedFocus.visual) return focused;
      }
      for (const patch of currentStep.stateVisualPatches) {
        const target = entityById.get(patch.targetEntityId);
        if (target) return target;
      }
    }
    return entities.find((e) => Boolean(e.defaultStateVisual)) ?? null;
  }, [
    selectedEntityId,
    entityById,
    activeFlow,
    stepIndex,
    paramValues,
    activeTriggerPath,
    currentStep,
    entities,
  ]);

  const primaryResolved = useMemo(
    () =>
      resolveEntityStateVisual(
        primaryEntity,
        activeFlow,
        stepIndex,
        paramValues,
        activeTriggerPath,
      ),
    [primaryEntity, activeFlow, stepIndex, paramValues, activeTriggerPath],
  );

  // Other entities patched during the active step (or active in step with visuals)
  const companionEntities = useMemo(() => {
    if (!currentStep) return [];
    const seen = new Set<string>();
    if (primaryEntity) seen.add(primaryEntity.id);

    const list: Array<{
      entity: Entity;
      resolved: ReturnType<typeof resolveEntityStateVisual>;
    }> = [];

    // First include all entities explicitly patched in this step
    for (const patch of currentStep.stateVisualPatches) {
      if (seen.has(patch.targetEntityId)) continue;
      const entity = entityById.get(patch.targetEntityId);
      if (!entity) continue;
      const resolved = resolveEntityStateVisual(
        entity,
        activeFlow,
        stepIndex,
        paramValues,
        activeTriggerPath,
      );
      if (resolved.visual) {
        seen.add(entity.id);
        list.push({ entity, resolved });
      }
    }

    // Also include active entities that hold state visuals for live context
    for (const activeId of currentStep.activeEntityIds) {
      if (seen.has(activeId)) continue;
      const entity = entityById.get(activeId);
      if (!entity) continue;
      const resolved = resolveEntityStateVisual(
        entity,
        activeFlow,
        stepIndex,
        paramValues,
        activeTriggerPath,
      );
      if (resolved.visual) {
        seen.add(entity.id);
        list.push({ entity, resolved });
      }
    }

    return list;
  }, [
    currentStep,
    primaryEntity,
    entityById,
    activeFlow,
    stepIndex,
    paramValues,
    activeTriggerPath,
  ]);

  const allVisualEntities = useMemo(() => {
    return entities
      .map((entity) => ({
        entity,
        resolved: resolveEntityStateVisual(
          entity,
          activeFlow,
          stepIndex,
          paramValues,
          activeTriggerPath,
        ),
      }))
      .filter((item) => item.resolved.visual !== null)
      .filter((item) =>
        filterKind === 'all' ? true : item.resolved.visual?.kind === filterKind,
      );
  }, [entities, activeFlow, stepIndex, paramValues, activeTriggerPath, filterKind]);

  const availableKinds = useMemo(() => {
    const kinds = new Set<string>();
    for (const entity of entities) {
      if (entity.defaultStateVisual) kinds.add(entity.defaultStateVisual.kind);
    }
    return Array.from(kinds).sort();
  }, [entities]);

  const visibleStepCount = useMemo(() => {
    if (!activeFlow) return 0;
    return activeFlow.steps.filter((s) =>
      isStepVisible(s, activeFlow, activeTriggerPath, paramValues),
    ).length;
  }, [activeFlow, activeTriggerPath, paramValues]);

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#F8FAFC] p-4 pb-28 dark:bg-[#0B1120] sm:p-6 sm:pb-32">
      {/* Top Workspace Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 p-4 shadow-sm dark:border-slate-800 dark:bg-[#0F172A]/90">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
              <LayoutGrid className="h-3 w-3" />
              Micro State Inspector
            </span>
            {activeFlow && currentStep && (
              <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Step {stepIndex + 1}/{activeFlow.steps.length}
                {visibleStepCount !== activeFlow.steps.length
                  ? ` (${visibleStepCount} active)`
                  : ''}
              </span>
            )}
          </div>

          <h2 className="mt-1.5 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            {currentStep
              ? currentStep.title
              : primaryEntity
                ? primaryEntity.name
                : 'Live State Visualizers'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            {currentStep
              ? currentStep.explanation
              : 'Select any entity below or run a flow to observe live bitfield, ring buffer, matrix, and mapping table state transitions.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentStep && currentStep.stateVisualPatches.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">
                {currentStep.stateVisualPatches.length}
              </span>
              <span>patched this step</span>
            </span>
          )}

          {onSwitchToIso && (
            <button
              type="button"
              onClick={onSwitchToIso}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>Back to Iso Topology</span>
            </button>
          )}
        </div>
      </div>

      {/* Primary + Side-by-Side Patched Visualizers */}
      {primaryEntity && primaryResolved.visual ? (
        <div
          className={`grid gap-4 ${
            companionEntities.length > 0 ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {/* Primary Focused / Selected Visualizer */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: primaryEntity.zoneColor }}
                />
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {primaryEntity.name}
                </span>
                <span className="shrink-0 whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {primaryEntity.category}
                </span>
              </div>
              {currentStep?.focusEntityId === primaryEntity.id && (
                <span className="shrink-0 whitespace-nowrap rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                  Step Focus
                </span>
              )}
            </div>

            <StateVisualRenderer
              visual={primaryResolved.visual}
              title={primaryEntity.name}
              activePatchSummary={primaryResolved.activePatchSummary}
              isPatchedThisStep={primaryResolved.isPatchedThisStep}
              sourceCitation={primaryEntity.sourceCitation}
              paramValues={paramValues}
              onParamChange={onParamChange}
            />
          </div>

          {/* Companion / Simultaneously Patched Entities */}
          {companionEntities.length > 0 && (
            <div className="space-y-4">
              {companionEntities.map(({ entity, resolved }) => (
                <div key={entity.id} className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={() => onSelectEntity(entity.id)}
                      className="flex items-center gap-2 text-left hover:underline"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: entity.zoneColor }}
                      />
                      <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {entity.name}
                      </span>
                      <span className="shrink-0 whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {entity.category}
                      </span>
                    </button>
                    {resolved.isPatchedThisStep && (
                      <span className="rounded-full border border-blue-500/40 bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                        Mutated
                      </span>
                    )}
                  </div>

                  <StateVisualRenderer
                    visual={resolved.visual}
                    title={entity.name}
                    activePatchSummary={resolved.activePatchSummary}
                    isPatchedThisStep={resolved.isPatchedThisStep}
                    sourceCitation={entity.sourceCitation}
                    paramValues={paramValues}
                    onParamChange={onParamChange}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/80 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
          No entity with a state visualizer is currently loaded.
        </div>
      )}

      {/* Registry State Visual Catalog Switcher */}
      {allVisualEntities.length > 1 && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white/95 p-4 dark:border-slate-800 dark:bg-[#0F172A]/85">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                All Stateful Components ({allVisualEntities.length})
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setFilterKind('all')}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  filterKind === 'all'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                All
              </button>
              {availableKinds.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setFilterKind(kind)}
                  className={`rounded-md px-2 py-1 font-mono text-[11px] transition-colors ${
                    filterKind === kind
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {kind}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {allVisualEntities.map(({ entity, resolved }) => {
              const isSelected = primaryEntity?.id === entity.id;
              return (
                <button
                  key={entity.id}
                  type="button"
                  onClick={() => onSelectEntity(entity.id)}
                  className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 text-left transition-colors ${
                    isSelected
                      ? 'border-blue-500 bg-blue-500/10 dark:border-blue-400 dark:bg-blue-500/15'
                      : resolved.isPatchedThisStep
                        ? 'border-cyan-500/60 bg-cyan-500/5 hover:bg-cyan-500/10'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: entity.zoneColor }}
                      />
                      <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {entity.shortLabel || entity.name}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {resolved.visual?.title}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[9px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {resolved.visual?.kind}
                    </span>
                    {resolved.isPatchedThisStep && (
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
