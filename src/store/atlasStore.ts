import { create } from 'zustand';
import type { CompareHighlight } from '../components/iso';
import {
  getEntityHierarchyDepth,
  resolveEffectiveLayoutMode,
  type IsoLayoutMode,
  type ResolvedIsoLayoutMode,
} from '../layout/elkIsoLayout';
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
export type CadViewPreset = 'isometric' | 'top-down' | 'side-stack';
export type InspectorTab = 'io' | 'spec' | 'matrix';
export type { ThemeMode };

export interface NavSnapshot {
  zoomEntityId: string | null;
  layoutMode: IsoLayoutMode;
  selectedEntityId: string | null;
  selectedBusId: string | null;
}

const MAX_NAV_HISTORY = 30;

const INITIAL_NAV_SNAPSHOT: NavSnapshot = {
  zoomEntityId: null,
  layoutMode: 'auto',
  selectedEntityId: null,
  selectedBusId: null,
};

function navSnapshotsEqual(a: NavSnapshot, b: NavSnapshot): boolean {
  return (
    a.zoomEntityId === b.zoomEntityId &&
    a.layoutMode === b.layoutMode &&
    a.selectedEntityId === b.selectedEntityId &&
    a.selectedBusId === b.selectedBusId
  );
}

function pushNavSnapshot(
  state: Pick<
    AtlasState,
    | 'zoomEntityId'
    | 'layoutMode'
    | 'selectedEntityId'
    | 'selectedBusId'
    | 'navHistory'
    | 'navHistoryIndex'
  >,
  nextSnap: NavSnapshot,
): { navHistory: NavSnapshot[]; navHistoryIndex: number } {
  const currentSnap: NavSnapshot = state.navHistory[state.navHistoryIndex] ?? {
    zoomEntityId: state.zoomEntityId,
    layoutMode: state.layoutMode,
    selectedEntityId: state.selectedEntityId,
    selectedBusId: state.selectedBusId,
  };

  if (navSnapshotsEqual(currentSnap, nextSnap)) {
    return {
      navHistory: state.navHistory,
      navHistoryIndex: state.navHistoryIndex,
    };
  }

  const truncated = state.navHistory.slice(0, state.navHistoryIndex + 1);
  if (truncated.length === 0) {
    truncated.push(currentSnap);
  }
  truncated.push(nextSnap);

  const capped =
    truncated.length > MAX_NAV_HISTORY
      ? truncated.slice(truncated.length - MAX_NAV_HISTORY)
      : truncated;

  return {
    navHistory: capped,
    navHistoryIndex: capped.length - 1,
  };
}

export interface AtlasState {
  entities: Entity[];
  buses: BusLink[];
  flows: Flow[];
  validation: ValidationResult;

  zoomEntityId: string | null;
  layoutMode: IsoLayoutMode;
  selectedEntityId: string | null;
  selectedBusId: string | null;

  navHistory: NavSnapshot[];
  navHistoryIndex: number;
  showLegend: boolean;
  fitAllNonce: number;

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

  explodeFactor: number;
  showSpecLayers: boolean;
  showHeatsink: boolean;
  xrayMode: boolean;
  showCalloutLabels: boolean;
  livePacketsActive: boolean;
  cadViewPreset: CadViewPreset;

  activeSpecLensId: string | null;
  hoverSpecLensId: string | null;
  hoverMatrixEntityId: string | null;
  showSpecDots: boolean;
  inspectorTab: InspectorTab;
  zoomToFocusNonce: number;

  searchOpen: boolean;
  flowPickerOpen: boolean;
  comparePickerOpen: boolean;
  inspectorOpen: boolean;
  autoFocusEnabled: boolean;

  setZoomEntityId: (
    entityId: string | null,
    options?: { preserveLayoutMode?: boolean },
  ) => void;
  setLayoutMode: (mode: IsoLayoutMode) => void;
  setLayoutLevel: (level: ResolvedIsoLayoutMode) => void;
  locateEntityOnCanvas: (entityId: string) => void;
  zoomOut: () => void;
  selectEntity: (entityId: string | null) => void;
  selectBus: (busId: string | null) => void;
  selectFromSearch: (
    kind: 'entity' | 'bus',
    id: string,
    suggestedZoomId: string | null,
  ) => void;
  goBack: () => void;
  goForward: () => void;
  setShowLegend: (show: boolean) => void;
  toggleLegend: () => void;
  triggerFitAll: () => void;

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

  setExplodeFactor: (factor: number) => void;
  toggleExplode: () => void;
  setShowSpecLayers: (show: boolean) => void;
  setShowHeatsink: (show: boolean) => void;
  setXrayMode: (xray: boolean) => void;
  setShowCalloutLabels: (show: boolean) => void;
  setLivePacketsActive: (active: boolean) => void;
  setCadViewPreset: (preset: CadViewPreset) => void;
  resetCadView: () => void;

  setActiveSpecLensId: (specId: string | null) => void;
  setHoverSpecLensId: (specId: string | null) => void;
  setHoverMatrixEntityId: (entityId: string | null) => void;
  setShowSpecDots: (show: boolean) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  triggerZoomToSelection: () => void;
  clearTraceAndLens: () => void;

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
 * Mirrors `elkIsoLayout.ts` 3-tier visibility rules (`macro` L1 / `overview` L2 / `detailed` L3)
 * so we know which entity IDs render directly as visible nodes at a given zoom & layout mode.
 */
function getDirectlyVisibleIdsAtZoom(
  entityById: Map<string, Entity>,
  childrenByParent: Map<string | null, Entity[]>,
  zoomEntityId: string | null,
  layoutMode: IsoLayoutMode = 'auto',
): Set<string> {
  let topLevel = childrenByParent.get(zoomEntityId) ?? [];
  if (topLevel.length === 0 && zoomEntityId !== null) {
    const self = entityById.get(zoomEntityId);
    if (self) topLevel = [self];
  }
  if (topLevel.length === 0) return new Set();

  const resolved = resolveEffectiveLayoutMode(layoutMode, zoomEntityId, entityById);
  const visible = new Set<string>();

  if (resolved === 'macro' && zoomEntityId === null) {
    for (const ent of topLevel) visible.add(ent.id);
    return visible;
  }

  if (resolved === 'overview' && zoomEntityId === null) {
    for (const ent of topLevel) {
      visible.add(ent.id);
      let kids = childrenByParent.get(ent.id) ?? [];
      let hops = 0;
      while (kids.length === 1 && hops < 2) {
        const grand = childrenByParent.get(kids[0].id) ?? [];
        if (grand.length === 0) break;
        kids = grand;
        hops += 1;
      }
      for (const kid of kids) visible.add(kid.id);
    }
    return visible;
  }

  if (resolved === 'overview' || resolved === 'macro') {
    let l2 = topLevel;
    let hops = 0;
    while (l2.length === 1 && hops < 2) {
      const grand = childrenByParent.get(l2[0].id) ?? [];
      if (grand.length === 0) break;
      l2 = grand;
      hops += 1;
    }
    for (const ent of l2) visible.add(ent.id);
    return visible;
  }

  // `detailed` (`L3 · Deep Silicon`)
  let maxDepth = zoomEntityId === null ? 3 : 2;
  if (zoomEntityId !== null) {
    let cursorIds = topLevel.map((e) => e.id);
    while (cursorIds.length === 1 && maxDepth < 4) {
      const nextKids = childrenByParent.get(cursorIds[0]) ?? [];
      if (nextKids.length === 0) break;
      maxDepth += 1;
      cursorIds = nextKids.map((k) => k.id);
    }
  }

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

function getAncestorChain(
  entityId: string,
  entityById: Map<string, Entity>,
): string[] {
  const chain: string[] = [];
  let cur: string | null = entityId;
  const seen = new Set<string>();
  while (cur !== null && !seen.has(cur)) {
    const ent = entityById.get(cur);
    if (!ent) break;
    seen.add(cur);
    chain.unshift(cur);
    cur = ent.parentId;
  }
  return chain;
}

function isEntityInZoomSubtree(
  entityId: string,
  zoomRootId: string | null,
  entityById: Map<string, Entity>,
): boolean {
  if (zoomRootId === null) return entityById.has(entityId);
  let cur: string | null = entityId;
  const seen = new Set<string>();
  while (cur !== null && !seen.has(cur)) {
    if (cur === zoomRootId) return true;
    seen.add(cur);
    cur = entityById.get(cur)?.parentId ?? null;
  }
  return false;
}

function findLowestCommonAncestor(
  entityIds: string[],
  entityById: Map<string, Entity>,
): string | null {
  const chains = entityIds
    .filter((id) => entityById.has(id))
    .map((id) => getAncestorChain(id, entityById));
  if (chains.length === 0) return null;

  let lca: string | null = null;
  const minLen = Math.min(...chains.map((c) => c.length));
  for (let i = 0; i < minLen; i++) {
    const cand = chains[0][i];
    if (chains.every((c) => c[i] === cand)) {
      lca = cand;
    } else {
      break;
    }
  }
  return lca;
}

/**
 * Ensures `targetEntityId` is directly visible as its own 3D block on the IsoCanvas
 * (used for Search selection and `Locate Packet 🎯`).
 */
export function resolveSafeZoomEntityId(
  entities: Entity[],
  currentZoomId: string | null,
  targetEntityId: string | null,
  layoutMode: IsoLayoutMode = 'auto',
): string | null {
  if (!targetEntityId) return currentZoomId;
  const { entityById, childrenByParent } = buildHierarchyMaps(entities);
  const target = entityById.get(targetEntityId);
  if (!target) return currentZoomId;

  const currentVisible = getDirectlyVisibleIdsAtZoom(
    entityById,
    childrenByParent,
    currentZoomId,
    layoutMode,
  );
  if (currentVisible.has(targetEntityId)) {
    return currentZoomId;
  }

  // Walk ancestors from parent upward to see if an unwrapped parent domain already shows target directly
  let candidateZoom: string | null = target.parentId;
  const seen = new Set<string>();
  while (candidateZoom !== null && !seen.has(candidateZoom)) {
    seen.add(candidateZoom);
    const parentEnt = entityById.get(candidateZoom);
    const parentZoom = parentEnt?.parentId ?? null;
    if (parentZoom !== null) {
      const parentVisible = getDirectlyVisibleIdsAtZoom(
        entityById,
        childrenByParent,
        parentZoom,
        'auto',
      );
      if (parentVisible.has(targetEntityId)) {
        candidateZoom = parentZoom;
        continue;
      }
    }
    break;
  }

  return candidateZoom;
}

/**
 * Smooth, zero-jarring-jump zoom resolver for flow playback & stepping:
 * - Keeps `currentZoomId` whenever `focusEntityId` is inside the currently viewed subtree
 *   (since `IsoCanvas` maps active I/O & flying packets to visible collapsed ancestors at L1/L2/L3!).
 * - When starting a localized single-domain flow, zooms cleanly to the flow's LCA container.
 * - When stepping outside a drilled container, smoothly up-levels to the common ancestor of
 *   `currentZoomId` and `focusEntityId`.
 */
function resolveSmoothFlowZoom(
  entities: Entity[],
  flow: Flow,
  visibleIndices: number[],
  currentZoomId: string | null,
  focusEntityId: string | null,
  isInitialFlowSelect: boolean,
): string | null {
  if (!focusEntityId) return currentZoomId;
  const { entityById, childrenByParent } = buildHierarchyMaps(entities);
  if (!entityById.has(focusEntityId)) return currentZoomId;

  if (isInitialFlowSelect) {
    const stepIndices =
      visibleIndices.length > 0 ? visibleIndices : flow.steps.map((_, i) => i);
    const stepFocusIds = stepIndices
      .map((i) => flow.steps[i]?.focusEntityId)
      .filter((id): id is string => Boolean(id));
    const lca = findLowestCommonAncestor(stepFocusIds, entityById);
    if (lca !== null) {
      const lcaKids = childrenByParent.get(lca) ?? [];
      const containerZoom =
        lcaKids.length > 0 ? lca : (entityById.get(lca)?.parentId ?? null);
      if (currentZoomId === null || !isEntityInZoomSubtree(focusEntityId, currentZoomId, entityById)) {
        return containerZoom;
      }
    }
  }

  if (isEntityInZoomSubtree(focusEntityId, currentZoomId, entityById)) {
    return currentZoomId;
  }

  if (currentZoomId === null) return null;
  return findLowestCommonAncestor([currentZoomId, focusEntityId], entityById);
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
  layoutMode: 'auto',
  selectedEntityId: null,
  selectedBusId: null,

  navHistory: [INITIAL_NAV_SNAPSHOT],
  navHistoryIndex: 0,
  showLegend: true,
  fitAllNonce: 0,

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

  explodeFactor: 0.35,
  showSpecLayers: true,
  showHeatsink: false,
  xrayMode: false,
  showCalloutLabels: true,
  livePacketsActive: true,
  cadViewPreset: 'isometric',

  activeSpecLensId: null,
  hoverSpecLensId: null,
  hoverMatrixEntityId: null,
  showSpecDots: true,
  inspectorTab: 'io',
  zoomToFocusNonce: 0,

  searchOpen: false,
  flowPickerOpen: false,
  comparePickerOpen: false,
  inspectorOpen: true,
  autoFocusEnabled: true,

  setZoomEntityId: (entityId, options) =>
    set((state) => {
      const nextLayoutMode = options?.preserveLayoutMode
        ? state.layoutMode
        : 'auto';
      const nextSnap: NavSnapshot = {
        zoomEntityId: entityId,
        layoutMode: nextLayoutMode,
        selectedEntityId: state.selectedEntityId,
        selectedBusId: state.selectedBusId,
      };
      return {
        zoomEntityId: entityId,
        layoutMode: nextLayoutMode,
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

  setLayoutMode: (mode) =>
    set((state) => {
      const nextSnap: NavSnapshot = {
        zoomEntityId: state.zoomEntityId,
        layoutMode: mode,
        selectedEntityId: state.selectedEntityId,
        selectedBusId: state.selectedBusId,
      };
      return {
        layoutMode: mode,
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

  setLayoutLevel: (level) => {
    const { zoomEntityId, entities, selectedEntityId } = get();
    const { entityById } = buildHierarchyMaps(entities);

    if (level === 'macro') {
      // L1 · System ALWAYS reliably up-levels to the clean top-level system map
      let highlightTopId = selectedEntityId;
      if (zoomEntityId !== null) {
        const chain = getAncestorChain(zoomEntityId, entityById);
        highlightTopId = chain[0] ?? zoomEntityId;
      }
      set((state) => {
        const nextSnap: NavSnapshot = {
          zoomEntityId: null,
          layoutMode: 'macro',
          selectedEntityId: highlightTopId,
          selectedBusId: state.selectedBusId,
        };
        return {
          zoomEntityId: null,
          layoutMode: 'macro',
          selectedEntityId: highlightTopId,
          ...pushNavSnapshot(state, nextSnap),
        };
      });
      return;
    }

    if (level === 'overview') {
      if (zoomEntityId === null) {
        set((state) => {
          const nextSnap: NavSnapshot = {
            zoomEntityId: null,
            layoutMode: 'overview',
            selectedEntityId: state.selectedEntityId,
            selectedBusId: state.selectedBusId,
          };
          return {
            layoutMode: 'overview',
            ...pushNavSnapshot(state, nextSnap),
          };
        });
        return;
      }
      const depth = getEntityHierarchyDepth(zoomEntityId, entityById);
      if (depth >= 2) {
        // Up-level from L3 deep subsystem up to its Depth-1 domain in L2 overview mode
        const chain = getAncestorChain(zoomEntityId, entityById);
        const topDomainId = chain[0] ?? null;
        set((state) => {
          const nextSnap: NavSnapshot = {
            zoomEntityId: topDomainId,
            layoutMode: 'overview',
            selectedEntityId: zoomEntityId,
            selectedBusId: null,
          };
          return {
            zoomEntityId: topDomainId,
            layoutMode: 'overview',
            selectedEntityId: zoomEntityId,
            selectedBusId: null,
            ...pushNavSnapshot(state, nextSnap),
          };
        });
        return;
      }
      set((state) => {
        const nextSnap: NavSnapshot = {
          zoomEntityId: state.zoomEntityId,
          layoutMode: 'overview',
          selectedEntityId: state.selectedEntityId,
          selectedBusId: state.selectedBusId,
        };
        return {
          layoutMode: 'overview',
          ...pushNavSnapshot(state, nextSnap),
        };
      });
      return;
    }

    // level === 'detailed' (`L3 · Silicon`)
    set((state) => {
      const nextSnap: NavSnapshot = {
        zoomEntityId: state.zoomEntityId,
        layoutMode: 'detailed',
        selectedEntityId: state.selectedEntityId,
        selectedBusId: state.selectedBusId,
      };
      return {
        layoutMode: 'detailed',
        ...pushNavSnapshot(state, nextSnap),
      };
    });
  },

  locateEntityOnCanvas: (entityId) => {
    const { entities, zoomEntityId } = get();
    const nextZoom = resolveSafeZoomEntityId(entities, zoomEntityId, entityId, 'auto');
    set((state) => {
      const nextSnap: NavSnapshot = {
        zoomEntityId: nextZoom,
        layoutMode: 'auto',
        selectedEntityId: entityId,
        selectedBusId: null,
      };
      return {
        zoomEntityId: nextZoom,
        layoutMode: 'auto',
        selectedEntityId: entityId,
        selectedBusId: null,
        inspectorOpen: true,
        activeSpecLensId: state.inspectorTab === 'matrix' ? state.activeSpecLensId : null,
        inspectorTab: state.inspectorTab === 'matrix' ? 'matrix' : 'io',
        zoomToFocusNonce: state.zoomToFocusNonce + 1,
        ...pushNavSnapshot(state, nextSnap),
      };
    });
  },

  zoomOut: () => {
    const { zoomEntityId, layoutMode, entities } = get();
    if (zoomEntityId === null) {
      if (layoutMode === 'detailed') {
        set((state) => {
          const nextSnap: NavSnapshot = {
            zoomEntityId: null,
            layoutMode: 'overview',
            selectedEntityId: state.selectedEntityId,
            selectedBusId: state.selectedBusId,
          };
          return {
            layoutMode: 'overview',
            ...pushNavSnapshot(state, nextSnap),
          };
        });
      } else if (layoutMode === 'overview') {
        set((state) => {
          const nextSnap: NavSnapshot = {
            zoomEntityId: null,
            layoutMode: 'auto',
            selectedEntityId: state.selectedEntityId,
            selectedBusId: state.selectedBusId,
          };
          return {
            layoutMode: 'auto',
            ...pushNavSnapshot(state, nextSnap),
          };
        });
      }
      return;
    }
    const current = entities.find((e) => e.id === zoomEntityId);
    const nextZoomId = current?.parentId ?? null;
    set((state) => {
      const nextSnap: NavSnapshot = {
        zoomEntityId: nextZoomId,
        layoutMode: 'auto',
        selectedEntityId: zoomEntityId,
        selectedBusId: null,
      };
      return {
        zoomEntityId: nextZoomId,
        layoutMode: 'auto',
        selectedEntityId: zoomEntityId,
        selectedBusId: null,
        ...pushNavSnapshot(state, nextSnap),
      };
    });
  },

  selectEntity: (entityId) =>
    set((state) => {
      if (entityId === null) {
        const nextSnap: NavSnapshot = {
          zoomEntityId: state.zoomEntityId,
          layoutMode: state.layoutMode,
          selectedEntityId: null,
          selectedBusId: state.selectedBusId,
        };
        return {
          selectedEntityId: null,
          ...pushNavSnapshot(state, nextSnap),
        };
      }
      const keepMatrix = state.inspectorTab === 'matrix';
      const nextSnap: NavSnapshot = {
        zoomEntityId: state.zoomEntityId,
        layoutMode: state.layoutMode,
        selectedEntityId: entityId,
        selectedBusId: null,
      };
      return {
        selectedEntityId: entityId,
        selectedBusId: null,
        inspectorOpen: true,
        activeSpecLensId: keepMatrix ? state.activeSpecLensId : null,
        inspectorTab: keepMatrix ? 'matrix' : 'io',
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

  selectBus: (busId) =>
    set((state) => {
      if (busId === null) {
        const nextSnap: NavSnapshot = {
          zoomEntityId: state.zoomEntityId,
          layoutMode: state.layoutMode,
          selectedEntityId: state.selectedEntityId,
          selectedBusId: null,
        };
        return {
          selectedBusId: null,
          ...pushNavSnapshot(state, nextSnap),
        };
      }
      const keepMatrix = state.inspectorTab === 'matrix';
      const nextSnap: NavSnapshot = {
        zoomEntityId: state.zoomEntityId,
        layoutMode: state.layoutMode,
        selectedEntityId: null,
        selectedBusId: busId,
      };
      return {
        selectedBusId: busId,
        selectedEntityId: null,
        inspectorOpen: true,
        activeSpecLensId: keepMatrix ? state.activeSpecLensId : null,
        inspectorTab: keepMatrix ? 'matrix' : 'io',
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

  selectFromSearch: (kind, id, suggestedZoomId) => {
    const { entities, buses, zoomEntityId, layoutMode } = get();
    if (kind === 'entity') {
      const nextZoom = resolveSafeZoomEntityId(entities, zoomEntityId, id, 'auto');
      set((state) => {
        const keepMatrix = state.inspectorTab === 'matrix';
        const nextLayoutMode = nextZoom === zoomEntityId ? layoutMode : 'auto';
        const nextSnap: NavSnapshot = {
          zoomEntityId: nextZoom,
          layoutMode: nextLayoutMode,
          selectedEntityId: id,
          selectedBusId: null,
        };
        return {
          selectedEntityId: id,
          selectedBusId: null,
          zoomEntityId: nextZoom,
          layoutMode: nextLayoutMode,
          inspectorOpen: true,
          activeSpecLensId: keepMatrix ? state.activeSpecLensId : null,
          inspectorTab: keepMatrix ? 'matrix' : 'io',
          zoomToFocusNonce: state.zoomToFocusNonce + 1,
          ...pushNavSnapshot(state, nextSnap),
        };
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
      layoutMode,
    );

    const resolveEndpointZoom = (): string | null => {
      if (
        isEntityInZoomSubtree(bus.fromEntityId, zoomEntityId, entityById) &&
        isEntityInZoomSubtree(bus.toEntityId, zoomEntityId, entityById) &&
        (currentVisible.has(bus.fromEntityId) || currentVisible.has(bus.toEntityId))
      ) {
        return zoomEntityId;
      }
      return (
        suggestedZoomId ??
        findLowestCommonAncestor([bus.fromEntityId, bus.toEntityId], entityById)
      );
    };

    const targetZoom = resolveEndpointZoom();
    set((state) => {
      const keepMatrix = state.inspectorTab === 'matrix';
      const nextLayoutMode = targetZoom === zoomEntityId ? layoutMode : 'auto';
      const nextSnap: NavSnapshot = {
        zoomEntityId: targetZoom,
        layoutMode: nextLayoutMode,
        selectedEntityId: null,
        selectedBusId: id,
      };
      return {
        selectedBusId: id,
        selectedEntityId: null,
        zoomEntityId: targetZoom,
        layoutMode: nextLayoutMode,
        inspectorOpen: true,
        activeSpecLensId: keepMatrix ? state.activeSpecLensId : null,
        inspectorTab: keepMatrix ? 'matrix' : 'io',
        zoomToFocusNonce: state.zoomToFocusNonce + 1,
        ...pushNavSnapshot(state, nextSnap),
      };
    });
  },

  goBack: () =>
    set((state) => {
      if (state.navHistoryIndex <= 0) return state;
      const nextIndex = state.navHistoryIndex - 1;
      const target = state.navHistory[nextIndex];
      if (!target) return state;
      const hasSelection =
        target.selectedEntityId !== null || target.selectedBusId !== null;
      return {
        zoomEntityId: target.zoomEntityId,
        layoutMode: target.layoutMode,
        selectedEntityId: target.selectedEntityId,
        selectedBusId: target.selectedBusId,
        navHistoryIndex: nextIndex,
        activeSpecLensId: hasSelection ? null : state.activeSpecLensId,
        inspectorTab:
          hasSelection && state.inspectorTab === 'spec'
            ? 'io'
            : state.inspectorTab,
      };
    }),

  goForward: () =>
    set((state) => {
      if (state.navHistoryIndex >= state.navHistory.length - 1) return state;
      const nextIndex = state.navHistoryIndex + 1;
      const target = state.navHistory[nextIndex];
      if (!target) return state;
      const hasSelection =
        target.selectedEntityId !== null || target.selectedBusId !== null;
      return {
        zoomEntityId: target.zoomEntityId,
        layoutMode: target.layoutMode,
        selectedEntityId: target.selectedEntityId,
        selectedBusId: target.selectedBusId,
        navHistoryIndex: nextIndex,
        activeSpecLensId: hasSelection ? null : state.activeSpecLensId,
        inspectorTab:
          hasSelection && state.inspectorTab === 'spec'
            ? 'io'
            : state.inspectorTab,
      };
    }),

  setShowLegend: (show) => set({ showLegend: show }),

  toggleLegend: () => set((state) => ({ showLegend: !state.showLegend })),

  triggerFitAll: () =>
    set((state) => ({ fitAllNonce: state.fitAllNonce + 1 })),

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
        ? resolveSmoothFlowZoom(entities, flow, visible, zoomEntityId, focusId, true)
        : zoomEntityId;

    const clearCompare = compareFlowId === flow.id;

    set((state) => ({
      activeFlowId: flow.id,
      compareFlowId: clearCompare ? null : compareFlowId,
      compareEnabled: clearCompare ? false : state.compareEnabled,
      triggerPath: initialTrigger,
      paramValues: seededParams,
      stepIndex: initialStepIdx,
      isPlaying: false,
      selectedEntityId: focusId,
      selectedBusId: null,
      zoomEntityId: nextZoom,
      layoutMode: nextZoom !== zoomEntityId ? 'auto' : state.layoutMode,
      inspectorOpen: true,
    }));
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

    const visible = getVisibleStepIndices(flow, triggerPath, paramValues);
    const nextIdx = clampVisibleStepIndex(flow, stepIndex, triggerPath, paramValues);
    const focusId = flow.steps[nextIdx]?.focusEntityId ?? null;
    const nextZoom =
      autoFocusEnabled && focusId
        ? resolveSmoothFlowZoom(entities, flow, visible, zoomEntityId, focusId, false)
        : zoomEntityId;

    set((state) => ({
      triggerPath,
      stepIndex: nextIdx,
      selectedEntityId: focusId,
      selectedBusId: null,
      zoomEntityId: nextZoom,
      layoutMode: nextZoom !== zoomEntityId ? 'auto' : state.layoutMode,
    }));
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

    const visible = getVisibleStepIndices(flow, triggerPath, nextParams);
    const nextIdx = clampVisibleStepIndex(flow, stepIndex, triggerPath, nextParams);
    const focusId = flow.steps[nextIdx]?.focusEntityId ?? null;
    const nextZoom =
      autoFocusEnabled && focusId
        ? resolveSmoothFlowZoom(entities, flow, visible, zoomEntityId, focusId, false)
        : zoomEntityId;

    set((state) => ({
      paramValues: nextParams,
      stepIndex: nextIdx,
      selectedEntityId: focusId,
      selectedBusId: null,
      zoomEntityId: nextZoom,
      layoutMode: nextZoom !== zoomEntityId ? 'auto' : state.layoutMode,
    }));
  },

  setStepIndex: (index) => {
    const { flows, activeFlowId, triggerPath, paramValues, entities, zoomEntityId, autoFocusEnabled } = get();
    const flow = flows.find((f) => f.id === activeFlowId);
    if (!flow || flow.steps.length === 0) return;

    const visible = getVisibleStepIndices(flow, triggerPath, paramValues);
    const clamped = Math.max(0, Math.min(index, flow.steps.length - 1));
    const focusId = flow.steps[clamped]?.focusEntityId ?? null;
    const nextZoom =
      autoFocusEnabled && focusId
        ? resolveSmoothFlowZoom(entities, flow, visible, zoomEntityId, focusId, false)
        : zoomEntityId;

    set((state) => ({
      stepIndex: clamped,
      selectedEntityId: focusId,
      selectedBusId: null,
      zoomEntityId: nextZoom,
      layoutMode: nextZoom !== zoomEntityId ? 'auto' : state.layoutMode,
    }));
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

  setExplodeFactor: (factor) =>
    set({ explodeFactor: Math.max(0, Math.min(1, factor)) }),

  toggleExplode: () =>
    set((state) => ({
      explodeFactor: state.explodeFactor > 0.45 ? 0 : 0.85,
    })),

  setShowSpecLayers: (show) => set({ showSpecLayers: show }),
  setShowHeatsink: (show) => set({ showHeatsink: show }),
  setXrayMode: (xray) => set({ xrayMode: xray }),
  setShowCalloutLabels: (show) => set({ showCalloutLabels: show }),
  setLivePacketsActive: (active) => set({ livePacketsActive: active }),
  setCadViewPreset: (preset) => set({ cadViewPreset: preset }),
  resetCadView: () =>
    set((state) => {
      const nextSnap: NavSnapshot = {
        zoomEntityId: null,
        layoutMode: 'auto',
        selectedEntityId: null,
        selectedBusId: null,
      };
      return {
        zoomEntityId: null,
        layoutMode: 'auto',
        viewMode: 'iso',
        selectedEntityId: null,
        selectedBusId: null,
        activeFlowId: null,
        compareFlowId: null,
        compareEnabled: false,
        triggerPath: null,
        paramValues: {},
        stepIndex: 0,
        isPlaying: false,
        activeSpecLensId: null,
        hoverSpecLensId: null,
        hoverMatrixEntityId: null,
        inspectorTab: 'io',
        cadViewPreset: 'isometric',
        explodeFactor: 0.35,
        showSpecLayers: true,
        showHeatsink: false,
        xrayMode: false,
        showCalloutLabels: true,
        showSpecDots: true,
        livePacketsActive: true,
        activePlanes: [...PlaneIdValues],
        fitAllNonce: state.fitAllNonce + 1,
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

  setActiveSpecLensId: (specId) =>
    set((state) => ({
      activeSpecLensId: specId,
      inspectorOpen: specId !== null ? true : state.inspectorOpen,
      inspectorTab:
        specId !== null && state.inspectorTab !== 'matrix'
          ? 'spec'
          : state.inspectorTab,
    })),

  setHoverSpecLensId: (specId) => set({ hoverSpecLensId: specId }),

  setHoverMatrixEntityId: (entityId) => set({ hoverMatrixEntityId: entityId }),

  setShowSpecDots: (show) => set({ showSpecDots: show }),

  setInspectorTab: (tab) => set({ inspectorTab: tab }),

  triggerZoomToSelection: () =>
    set((state) => ({ zoomToFocusNonce: state.zoomToFocusNonce + 1 })),

  clearTraceAndLens: () =>
    set((state) => {
      const nextSnap: NavSnapshot = {
        zoomEntityId: state.zoomEntityId,
        layoutMode: state.layoutMode,
        selectedEntityId: null,
        selectedBusId: null,
      };
      return {
        activeSpecLensId: null,
        hoverSpecLensId: null,
        hoverMatrixEntityId: null,
        selectedEntityId: null,
        selectedBusId: null,
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

  setSearchOpen: (open) => set({ searchOpen: open }),
  setFlowPickerOpen: (open) => set({ flowPickerOpen: open }),
  setComparePickerOpen: (open) => set({ comparePickerOpen: open }),
  setInspectorOpen: (open) => set({ inspectorOpen: open }),
  setAutoFocusEnabled: (enabled) => set({ autoFocusEnabled: enabled }),
}));
