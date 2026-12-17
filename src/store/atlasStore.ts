import { create } from 'zustand';
import type { CompareHighlight } from '../components/iso';
// Import from the module directly (not the micro barrel) so heavy micro views can be code-split.
import { isStepVisible } from '../components/micro/applyVisualPatches';
import {
  applyDocumentTheme,
  getInitialTheme,
  persistTheme,
  type ThemeMode,
} from '../lib/theme';
import {
  loadAtlasRegistry,
  validateAtlasDataset,
  type ValidationResult,
} from '../registry/loader';
import {
  PlaneIdValues,
  type BusLink,
  type Entity,
  type Flow,
  type FlowStep,
  type PlaneId,
} from '../schema/atlas';

export type PlaybackSpeed = 0.5 | 1 | 2;
export type ViewMode = 'iso' | 'micro';
export type { ThemeMode };

export interface AtlasState {
  entities: Entity[];
  buses: BusLink[];
  flows: Flow[];
  validation: ValidationResult;

  zoomEntityId: string | null;
  selectedEntityId: string | null;
  selectedBusId: string | null;

  activeFlowId: string | null;
  compareFlowId: string | null;
  compareEnabled: boolean;
  triggerPath: string | null;
  paramValues: Record<string, string | boolean>;
  stepIndex: number;
  isPlaying: boolean;
  playbackSpeed: PlaybackSpeed;

  activePlanes: PlaneId[];
  viewMode: ViewMode;
  theme: ThemeMode;

  searchOpen: boolean;
  flowPickerOpen: boolean;
  comparePickerOpen: boolean;
  inspectorOpen: boolean;
  autoFocusEnabled: boolean;

  setZoomEntityId: (entityId: string | null) => void;
  zoomOut: () => void;
  selectEntity: (entityId: string | null) => void;
  selectBus: (busId: string | null) => void;
  selectFromSearch: (
    kind: 'entity' | 'bus',
    id: string,
    suggestedZoomId: string | null,
  ) => void;

  selectFlow: (flowId: string | null) => void;
  exitFlow: () => void;
  setCompareFlowId: (flowId: string | null) => void;
  toggleCompare: () => void;

  setTriggerPath: (triggerPath: string | null) => void;
  setParamValue: (paramId: string, value: string | boolean) => void;
  setStepIndex: (index: number) => void;
  jumpToStep: (stepId: string) => void;
  nextStep: () => void;
  prevStep: () => void;
  togglePlay: () => void;
  setIsPlaying: (playing: boolean) => void;
  setPlaybackSpeed: (speed: PlaybackSpeed) => void;

  togglePlane: (plane: PlaneId) => void;
  setViewMode: (mode: ViewMode) => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;

  setSearchOpen: (open: boolean) => void;
  setFlowPickerOpen: (open: boolean) => void;
  setComparePickerOpen: (open: boolean) => void;
  setInspectorOpen: (open: boolean) => void;
  setAutoFocusEnabled: (enabled: boolean) => void;
}

export function getDefaultParamValues(
  flow: Flow | null | undefined,
): Record<string, string | boolean> {
  if (!flow) return {};
  const defaults: Record<string, string | boolean> = {};
  for (const param of flow.parameters) {
    defaults[param.id] = param.defaultValue;
  }
  return defaults;
}

export function getVisibleStepIndices(
  flow: Flow | null | undefined,
  triggerPath: string | null,
  paramValues: Record<string, string | boolean>,
): number[] {
  if (!flow || flow.steps.length === 0) return [];
  const indices: number[] = [];
  for (let i = 0; i < flow.steps.length; i++) {
    if (isStepVisible(flow.steps[i], flow, triggerPath, paramValues)) {
      indices.push(i);
    }
  }
  return indices;
}

function buildHierarchyMaps(entities: Entity[]): {
  entityById: Map<string, Entity>;
  childrenByParent: Map<string | null, Entity[]>;
} {
  const entityById = new Map<string, Entity>();
  const childrenByParent = new Map<string | null, Entity[]>();

  for (const entity of entities) {
    entityById.set(entity.id, entity);
    const siblings = childrenByParent.get(entity.parentId) ?? [];
    siblings.push(entity);
    childrenByParent.set(entity.parentId, siblings);
  }

  return { entityById, childrenByParent };
}

/**
 * Mirrors `elkIsoLayout.ts` effectiveMaxDepth & descendant visibility rules
 * so we know which entity IDs render directly (not collapsed) at a zoom root.
 */
function getDirectlyVisibleIdsAtZoom(
  entityById: Map<string, Entity>,
  childrenByParent: Map<string | null, Entity[]>,
  zoomEntityId: string | null,
): Set<string> {
  let topLevel = childrenByParent.get(zoomEntityId) ?? [];
  if (topLevel.length === 0 && zoomEntityId !== null) {
    const self = entityById.get(zoomEntityId);
    if (self) topLevel = [self];
  }
  if (topLevel.length === 0) return new Set();

  const countAtDepth = (limit: number): number => {
    let total = 0;
    const queue: Array<{ id: string; depth: number }> = topLevel.map((e) => ({
      id: e.id,
      depth: 1,
    }));
    while (queue.length > 0) {
      const current = queue.shift()!;
      total += 1;
      if (current.depth < limit) {
        for (const child of childrenByParent.get(current.id) ?? []) {
          queue.push({ id: child.id, depth: current.depth + 1 });
        }
      }
    }
    return total;
  };

  const maxDepth =
    zoomEntityId === null
      ? countAtDepth(3) <= 26
        ? 3
        : 2
      : countAtDepth(4) <= 18
        ? 4
        : countAtDepth(3) <= 30
          ? 3
          : 2;

  const visible = new Set<string>();
  const queue: Array<{ id: string; depth: number }> = topLevel.map((e) => ({
    id: e.id,
    depth: 1,
  }));
  while (queue.length > 0) {
    const current = queue.shift()!;
    visible.add(current.id);
    if (current.depth < maxDepth) {
      for (const child of childrenByParent.get(current.id) ?? []) {
        queue.push({ id: child.id, depth: current.depth + 1 });
      }
    }
  }
  return visible;
}

/**
 * Ensures `targetEntityId` is directly visible on the IsoCanvas:
 * - Keeps `currentZoomId` when `targetEntityId` is already visible there.
 * - Falls back to root (`null`) if `targetEntityId` is visible at root+nested depth.
 * - Otherwise zooms to `parentId` (or grandparent when parent has a single child).
 */
export function resolveSafeZoomEntityId(
  entities: Entity[],
  currentZoomId: string | null,
  targetEntityId: string | null,
): string | null {
  if (!targetEntityId) return currentZoomId;
  const { entityById, childrenByParent } = buildHierarchyMaps(entities);
  const target = entityById.get(targetEntityId);
  if (!target) return currentZoomId;

  const currentVisible = getDirectlyVisibleIdsAtZoom(
    entityById,
    childrenByParent,
    currentZoomId,
  );
  if (currentVisible.has(targetEntityId)) {
    return currentZoomId;
  }

  if (currentZoomId !== null) {
    const rootVisible = getDirectlyVisibleIdsAtZoom(entityById, childrenByParent, null);
    if (rootVisible.has(targetEntityId)) {
      return null;
    }
  }

  if (target.parentId !== null) {
    const parentChildren = childrenByParent.get(target.parentId) ?? [];
    if (parentChildren.length === 1) {
      const grandparentId = entityById.get(target.parentId)?.parentId ?? null;
      if (grandparentId !== null) {
        const gpVisible = getDirectlyVisibleIdsAtZoom(
          entityById,
          childrenByParent,
          grandparentId,
        );
        if (gpVisible.has(targetEntityId)) {
          return grandparentId;
        }
      }
    }
  }

  return target.parentId;
}

function collectFlowFootprint(
  flow: Flow,
  triggerPath: string | null,
  paramValues: Record<string, string | boolean>,
): { entityIds: Set<string>; linkIds: Set<string> } {
  const entityIds = new Set<string>();
  const linkIds = new Set<string>();

  const visibleIndices = getVisibleStepIndices(flow, triggerPath, paramValues);
  const indices =
    visibleIndices.length > 0 ? visibleIndices : flow.steps.map((_, i) => i);

  for (const idx of indices) {
    const step = flow.steps[idx];
    if (!step) continue;
    entityIds.add(step.focusEntityId);
    for (const id of step.activeEntityIds) entityIds.add(id);
    for (const patch of step.stateVisualPatches) entityIds.add(patch.targetEntityId);
    for (const linkId of step.activeLinkIds) linkIds.add(linkId);
  }

  return { entityIds, linkIds };
}

export function computeCompareHighlight(
  activeFlow: Flow | null | undefined,
  compareFlow: Flow | null | undefined,
  triggerPath: string | null,
  paramValues: Record<string, string | boolean>,
): CompareHighlight | null {
  if (!activeFlow || !compareFlow) return null;

  const footprintA = collectFlowFootprint(activeFlow, triggerPath, paramValues);
  const footprintB = collectFlowFootprint(
    compareFlow,
    null,
    getDefaultParamValues(compareFlow),
  );

  const flowAOnlyIds: string[] = [];
  const flowBOnlyIds: string[] = [];
  const sharedIds: string[] = [];

  for (const id of footprintA.entityIds) {
    if (footprintB.entityIds.has(id)) {
      sharedIds.push(id);
    } else {
      flowAOnlyIds.push(id);
    }
  }
  for (const id of footprintB.entityIds) {
    if (!footprintA.entityIds.has(id)) {
      flowBOnlyIds.push(id);
    }
  }

  const flowAOnlyLinks: string[] = [];
  const flowBOnlyLinks: string[] = [];
  const sharedLinks: string[] = [];

  for (const id of footprintA.linkIds) {
    if (footprintB.linkIds.has(id)) {
      sharedLinks.push(id);
    } else {
      flowAOnlyLinks.push(id);
    }
  }
  for (const id of footprintB.linkIds) {
    if (!footprintA.linkIds.has(id)) {
      flowBOnlyLinks.push(id);
    }
  }

  return {
    flowAOnlyIds,
    flowBOnlyIds,
    sharedIds,
    flowAOnlyLinks,
    flowBOnlyLinks,
    sharedLinks,
    flowALabel: activeFlow.title,
    flowBLabel: compareFlow.title,
  };
}

export function getMutatedEntityIdsForStep(
  step: FlowStep | null | undefined,
): string[] {
  if (!step) return [];
  const seen = new Set<string>();
  for (const patch of step.stateVisualPatches) {
    seen.add(patch.targetEntityId);
  }
  return Array.from(seen);
}

function clampVisibleStepIndex(
  flow: Flow,
  requestedIndex: number,
  triggerPath: string | null,
  paramValues: Record<string, string | boolean>,
): number {
  if (flow.steps.length === 0) return 0;
  const clamped = Math.max(0, Math.min(requestedIndex, flow.steps.length - 1));
  const visible = getVisibleStepIndices(flow, triggerPath, paramValues);
  if (visible.length === 0 || visible.includes(clamped)) {
    return clamped;
  }
  return (
    visible.find((idx) => idx >= clamped) ?? visible[visible.length - 1] ?? 0
  );
}

const initialDataset = loadAtlasRegistry();
const initialValidation = validateAtlasDataset(initialDataset);
const initialTheme: ThemeMode = getInitialTheme();
applyDocumentTheme(initialTheme);

export const useAtlasStore = create<AtlasState>((set, get) => ({
  entities: initialDataset.entities,
  buses: initialDataset.buses,
  flows: initialDataset.flows,
  validation: initialValidation,

  zoomEntityId: null,
  selectedEntityId: null,
  selectedBusId: null,

  activeFlowId: null,
  compareFlowId: null,
  compareEnabled: false,
  triggerPath: null,
  paramValues: {},
  stepIndex: 0,
  isPlaying: false,
  playbackSpeed: 1,

  activePlanes: [...PlaneIdValues],
  viewMode: 'iso',
  theme: initialTheme,

  searchOpen: false,
  flowPickerOpen: false,
  comparePickerOpen: false,
  inspectorOpen: true,
  autoFocusEnabled: true,

  setZoomEntityId: (entityId) => set({ zoomEntityId: entityId }),

  zoomOut: () => {
    const { zoomEntityId, entities } = get();
    if (zoomEntityId === null) return;
    const current = entities.find((e) => e.id === zoomEntityId);
    set({ zoomEntityId: current?.parentId ?? null });
  },

  selectEntity: (entityId) =>
    set((state) => ({
      selectedEntityId: entityId,
      selectedBusId: entityId ? null : state.selectedBusId,
      inspectorOpen: entityId ? true : state.inspectorOpen,
    })),

  selectBus: (busId) =>
    set((state) => ({
      selectedBusId: busId,
      selectedEntityId: busId ? null : state.selectedEntityId,
      inspectorOpen: busId ? true : state.inspectorOpen,
    })),

  selectFromSearch: (kind, id, suggestedZoomId) => {
    const { entities, buses, zoomEntityId } = get();
    if (kind === 'entity') {
      const nextZoom = resolveSafeZoomEntityId(entities, zoomEntityId, id);
      set({
        selectedEntityId: id,
        selectedBusId: null,
        zoomEntityId: nextZoom,
        inspectorOpen: true,
      });
      return;
    }

    const bus = buses.find((b) => b.id === id);
    if (!bus) return;
    const { entityById, childrenByParent } = buildHierarchyMaps(entities);
    const currentVisible = getDirectlyVisibleIdsAtZoom(
      entityById,
      childrenByParent,
      zoomEntityId,
    );

    const resolveEndpointZoom = (): string | null => {
      // Check if both endpoints exist in the current subtree (either directly or via ancestor)
      const isInSubtree = (entId: string, rootId: string | null): boolean => {
        if (rootId === null) return entityById.has(entId);
        let cur: string | null = entId;
        const seen = new Set<string>();
        while (cur !== null && !seen.has(cur)) {
          if (cur === rootId) return true;
          seen.add(cur);
          cur = entityById.get(cur)?.parentId ?? null;
        }
        return false;
      };

      if (
        isInSubtree(bus.fromEntityId, zoomEntityId) &&
        isInSubtree(bus.toEntityId, zoomEntityId) &&
        (currentVisible.has(bus.fromEntityId) || currentVisible.has(bus.toEntityId))
      ) {
        return zoomEntityId;
      }
      return suggestedZoomId ?? resolveSafeZoomEntityId(entities, zoomEntityId, bus.fromEntityId);
    };

    set({
      selectedBusId: id,
      selectedEntityId: null,
      zoomEntityId: resolveEndpointZoom(),
      inspectorOpen: true,
    });
  },

  selectFlow: (flowId) => {
    if (!flowId) {
      get().exitFlow();
      return;
    }
    const { flows, entities, zoomEntityId, autoFocusEnabled, compareFlowId } = get();
    const flow = flows.find((f) => f.id === flowId);
    if (!flow) return;

    const seededParams = getDefaultParamValues(flow);
    const initialTrigger = flow.triggerPaths[0] ?? null;
    const visible = getVisibleStepIndices(flow, initialTrigger, seededParams);
    const initialStepIdx = visible[0] ?? 0;
    const firstStep = flow.steps[initialStepIdx] ?? null;
    const focusId = firstStep?.focusEntityId ?? null;

    const nextZoom =
      autoFocusEnabled && focusId
        ? resolveSafeZoomEntityId(entities, zoomEntityId, focusId)
        : zoomEntityId;

    const clearCompare = compareFlowId === flow.id;

    set({
      activeFlowId: flow.id,
      compareFlowId: clearCompare ? null : compareFlowId,
      compareEnabled: clearCompare ? false : get().compareEnabled,
      triggerPath: initialTrigger,
      paramValues: seededParams,
      stepIndex: initialStepIdx,
      isPlaying: false,
      selectedEntityId: focusId,
      selectedBusId: null,
      zoomEntityId: nextZoom,
      inspectorOpen: true,
    });
  },

  exitFlow: () =>
    set({
      activeFlowId: null,
      compareFlowId: null,
      compareEnabled: false,
      triggerPath: null,
      paramValues: {},
      stepIndex: 0,
      isPlaying: false,
    }),

  setCompareFlowId: (flowId) =>
    set((state) => ({
      compareFlowId: flowId && flowId !== state.activeFlowId ? flowId : null,
      compareEnabled: Boolean(flowId && flowId !== state.activeFlowId),
    })),

  toggleCompare: () =>
    set((state) => {
      if (!state.activeFlowId) return state;
      const nextEnabled = !state.compareEnabled;
      return {
        compareEnabled: nextEnabled,
        comparePickerOpen:
          nextEnabled && !state.compareFlowId ? true : state.comparePickerOpen,
      };
    }),

  setTriggerPath: (triggerPath) => {
    const { flows, activeFlowId, paramValues, stepIndex, entities, zoomEntityId, autoFocusEnabled } =
      get();
    const flow = flows.find((f) => f.id === activeFlowId);
    if (!flow) {
      set({ triggerPath });
      return;
    }

    const nextIdx = clampVisibleStepIndex(flow, stepIndex, triggerPath, paramValues);
    const focusId = flow.steps[nextIdx]?.focusEntityId ?? null;
    const nextZoom =
      autoFocusEnabled && focusId
        ? resolveSafeZoomEntityId(entities, zoomEntityId, focusId)
        : zoomEntityId;

    set({
      triggerPath,
      stepIndex: nextIdx,
      selectedEntityId: focusId,
      selectedBusId: null,
      zoomEntityId: nextZoom,
    });
  },

  setParamValue: (paramId, value) => {
    const { flows, activeFlowId, triggerPath, paramValues, stepIndex, entities, zoomEntityId, autoFocusEnabled } =
      get();
    const nextParams = { ...paramValues, [paramId]: value };
    const flow = flows.find((f) => f.id === activeFlowId);
    if (!flow) {
      set({ paramValues: nextParams });
      return;
    }

    const nextIdx = clampVisibleStepIndex(flow, stepIndex, triggerPath, nextParams);
    const focusId = flow.steps[nextIdx]?.focusEntityId ?? null;
    const nextZoom =
      autoFocusEnabled && focusId
        ? resolveSafeZoomEntityId(entities, zoomEntityId, focusId)
        : zoomEntityId;

    set({
      paramValues: nextParams,
      stepIndex: nextIdx,
      selectedEntityId: focusId,
      selectedBusId: null,
      zoomEntityId: nextZoom,
    });
  },

  setStepIndex: (index) => {
    const { flows, activeFlowId, entities, zoomEntityId, autoFocusEnabled } = get();
    const flow = flows.find((f) => f.id === activeFlowId);
    if (!flow || flow.steps.length === 0) return;

    const clamped = Math.max(0, Math.min(index, flow.steps.length - 1));
    const focusId = flow.steps[clamped]?.focusEntityId ?? null;
    const nextZoom =
      autoFocusEnabled && focusId
        ? resolveSafeZoomEntityId(entities, zoomEntityId, focusId)
        : zoomEntityId;

    set({
      stepIndex: clamped,
      selectedEntityId: focusId,
      selectedBusId: null,
      zoomEntityId: nextZoom,
    });
  },

  jumpToStep: (stepId) => {
    const { flows, activeFlowId } = get();
    const flow = flows.find((f) => f.id === activeFlowId);
    if (!flow) return;
    const idx = flow.steps.findIndex((s) => s.id === stepId);
    if (idx >= 0) {
      get().setStepIndex(idx);
    }
  },

  nextStep: () => {
    const { flows, activeFlowId, stepIndex, triggerPath, paramValues } = get();
    const flow = flows.find((f) => f.id === activeFlowId);
    if (!flow || flow.steps.length === 0) return;

    const visible = getVisibleStepIndices(flow, triggerPath, paramValues);
    const nextVisible = visible.find((idx) => idx > stepIndex);
    if (nextVisible !== undefined) {
      get().setStepIndex(nextVisible);
      return;
    }

    if (visible.length === 0 && stepIndex < flow.steps.length - 1) {
      get().setStepIndex(stepIndex + 1);
      return;
    }

    set({ isPlaying: false });
  },

  prevStep: () => {
    const { flows, activeFlowId, stepIndex, triggerPath, paramValues } = get();
    const flow = flows.find((f) => f.id === activeFlowId);
    if (!flow || flow.steps.length === 0) return;

    const visible = getVisibleStepIndices(flow, triggerPath, paramValues);
    for (let i = visible.length - 1; i >= 0; i--) {
      if (visible[i] < stepIndex) {
        get().setStepIndex(visible[i]);
        return;
      }
    }

    if (visible.length === 0 && stepIndex > 0) {
      get().setStepIndex(stepIndex - 1);
    }
  },

  togglePlay: () => {
    const { flows, activeFlowId, isPlaying, stepIndex, triggerPath, paramValues } =
      get();
    const flow = flows.find((f) => f.id === activeFlowId);
    if (!flow || flow.steps.length === 0) return;

    if (isPlaying) {
      set({ isPlaying: false });
      return;
    }

    const visible = getVisibleStepIndices(flow, triggerPath, paramValues);
    const lastVisible =
      visible.length > 0 ? visible[visible.length - 1] : flow.steps.length - 1;
    if (stepIndex >= lastVisible) {
      const firstVisible = visible.length > 0 ? visible[0] : 0;
      get().setStepIndex(firstVisible);
    }
    set({ isPlaying: true });
  },

  setIsPlaying: (playing) => set({ isPlaying: playing }),

  setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),

  togglePlane: (plane) =>
    set((state) => {
      const exists = state.activePlanes.includes(plane);
      return {
        activePlanes: exists
          ? state.activePlanes.filter((p) => p !== plane)
          : [...state.activePlanes, plane],
      };
    }),

  setViewMode: (mode) => set({ viewMode: mode }),

  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.theme === 'light' ? 'dark' : 'light';
      applyDocumentTheme(next);
      persistTheme(next);
      return { theme: next };
    }),

  setTheme: (theme) => {
    applyDocumentTheme(theme);
    persistTheme(theme);
    set({ theme });
  },

  setSearchOpen: (open) => set({ searchOpen: open }),
  setFlowPickerOpen: (open) => set({ flowPickerOpen: open }),
  setComparePickerOpen: (open) => set({ comparePickerOpen: open }),
  setInspectorOpen: (open) => set({ inspectorOpen: open }),
  setAutoFocusEnabled: (enabled) => set({ autoFocusEnabled: enabled }),
}));
