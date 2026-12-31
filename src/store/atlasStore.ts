import { create } from 'zustand';
import type { CompareHighlight } from '../components/iso';
import {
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
  applyStackSelectionChange,
  clearStackLayer,
  decodeStackSelection,
  encodeStackSelection,
  normalizeStackSelection,
  reconcileAndSelectOption,
  resolveActiveStackProfile,
  type AutoAdjustedNotice,
  type StackSelection,
} from '../lib/stackConfigurator';
import { detectPhysicalNandArray } from '../lib/nandHierarchy';
import { resolvePipelineStageIdForEntity } from '../lib/pipelineModel';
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
  type StackConfiguratorDefinition,
  type StackDisplayMode,
} from '../schema/atlas';

export type PlaybackSpeed = 0.5 | 1 | 2;
export type ViewMode = 'iso' | 'pipeline' | 'micro';
export type FlowViewMode = 'path' | 'map';
export type CadViewPreset = 'isometric' | 'top-down' | 'side-stack';
export type InspectorTab = 'io' | 'spec' | 'matrix';
export type FlowContextMode = 'focus' | 'full';

export interface StackPreviewTarget {
  layerId: string;
  optionId: string;
}

export interface SavedStack {
  id: string;
  name: string;
  selection: StackSelection;
  displayMode: StackDisplayMode;
  createdAt: number;
  updatedAt: number;
}

export type { ThemeMode };
export type { StackDisplayMode } from '../schema/atlas';
export type { AutoAdjustedNotice, StackSelection } from '../lib/stackConfigurator';

export const SAVED_STACKS_STORAGE_KEY = 'onestoragewiki:savedStacks';

function hasSetupGateBypassHash(): boolean {
  if (typeof window === 'undefined') return false;
  const raw = window.location.hash.replace(/^#\/?\??/, '');
  if (!raw) return false;
  const params = new URLSearchParams(raw);
  const stack = params.get('stack')?.trim() ?? '';
  if (stack.startsWith('v1.') && stack.length > 3) return true;
  const flow = params.get('flow')?.trim() ?? '';
  if (flow.length > 0) return true;
  return false;
}

function readSavedStacks(): SavedStack[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_STACKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: SavedStack[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.id !== 'string' || !rec.id.trim()) continue;
      if (typeof rec.name !== 'string' || !rec.name.trim()) continue;
      const selRaw = rec.selection;
      const selection: StackSelection = {};
      if (selRaw && typeof selRaw === 'object' && !Array.isArray(selRaw)) {
        for (const [k, v] of Object.entries(selRaw as Record<string, unknown>)) {
          if (typeof v === 'string' && v.trim()) {
            selection[k] = v;
          }
        }
      }
      const displayMode: StackDisplayMode =
        rec.displayMode === 'dim-bypassed' ? 'dim-bypassed' : 'hide-bypassed';
      const now = Date.now();
      const createdAt =
        typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt)
          ? rec.createdAt
          : now;
      const updatedAt =
        typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt)
          ? rec.updatedAt
          : createdAt;
      out.push({
        id: rec.id,
        name: rec.name.trim(),
        selection,
        displayMode,
        createdAt,
        updatedAt,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function persistSavedStacks(stacks: SavedStack[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVED_STACKS_STORAGE_KEY, JSON.stringify(stacks));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function getFirstStackLayerId(
  config: StackConfiguratorDefinition | null,
): string | null {
  if (!config || config.layers.length === 0) return null;
  const sorted = [...config.layers].sort((a, b) => a.order - b.order);
  return sorted[0]?.id ?? null;
}

export interface NavSnapshot {
  viewMode: ViewMode;
  zoomEntityId: string | null;
  layoutMode: IsoLayoutMode;
  selectedEntityId: string | null;
  selectedBusId: string | null;
  flowViewMode: FlowViewMode;
}

const MAX_NAV_HISTORY = 30;

const INITIAL_NAV_SNAPSHOT: NavSnapshot = {
  viewMode: 'pipeline',
  zoomEntityId: null,
  layoutMode: 'unified',
  selectedEntityId: null,
  selectedBusId: null,
  flowViewMode: 'path',
};

function navSnapshotsEqual(a: NavSnapshot, b: NavSnapshot): boolean {
  return (
    a.viewMode === b.viewMode &&
    a.zoomEntityId === b.zoomEntityId &&
    a.layoutMode === b.layoutMode &&
    a.selectedEntityId === b.selectedEntityId &&
    a.selectedBusId === b.selectedBusId &&
    a.flowViewMode === b.flowViewMode
  );
}

function pushNavSnapshot(
  state: Pick<
    AtlasState,
    | 'viewMode'
    | 'zoomEntityId'
    | 'layoutMode'
    | 'selectedEntityId'
    | 'selectedBusId'
    | 'flowViewMode'
    | 'navHistory'
    | 'navHistoryIndex'
  >,
  nextSnap: NavSnapshot,
): { navHistory: NavSnapshot[]; navHistoryIndex: number } {
  const currentSnap: NavSnapshot = state.navHistory[state.navHistoryIndex] ?? {
    viewMode: state.viewMode,
    zoomEntityId: state.zoomEntityId,
    layoutMode: state.layoutMode,
    selectedEntityId: state.selectedEntityId,
    selectedBusId: state.selectedBusId,
    flowViewMode: state.flowViewMode,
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
  flowViewMode: FlowViewMode;
  flowContextMode: FlowContextMode;
  hideInactiveFlowWires: boolean;
  flowAutoFramePaused: boolean;
  recenterFlowNonce: number;
  preFlowView: {
    zoomEntityId: string | null;
    layoutMode: IsoLayoutMode;
    expandedIsoZoneIds: string[];
  } | null;

  activePlanes: PlaneId[];
  viewMode: ViewMode;
  theme: ThemeMode;
  expandedPipelineStageIds: string[];
  expandedIsoZoneIds: string[];

  explodeFactor: number;
  showSpecLayers: boolean;
  showSpecGovernanceLinks: boolean;
  showHeatsink: boolean;
  xrayMode: boolean;
  showCalloutLabels: boolean;
  showCadSprites: boolean;
  livePacketsActive: boolean;
  cadViewPreset: CadViewPreset;
  cameraFocusRegionId: string | null;
  cameraFocusNonce: number;

  activeSpecLensId: string | null;
  hoverSpecLensId: string | null;
  hoverMatrixEntityId: string | null;
  showSpecDots: boolean;
  showSpecBar: boolean;
  inspectorTab: InspectorTab;
  zoomToFocusNonce: number;

  searchOpen: boolean;
  flowPickerOpen: boolean;
  comparePickerOpen: boolean;
  inspectorOpen: boolean;
  autoFocusEnabled: boolean;

  stackConfigurator: StackConfiguratorDefinition | null;
  stackDisplayMode: StackDisplayMode;
  stackSelection: StackSelection;
  stackAutoAdjustedNotices: AutoAdjustedNotice[];
  stackSetupGateOpen: boolean;
  stackBuilderOpen: boolean;
  stackBuilderCollapsed: boolean;
  stackBuilderLayerId: string | null;
  stackPreview: StackPreviewTarget | null;
  savedStacks: SavedStack[];

  setZoomEntityId: (
    entityId: string | null,
    options?: { preserveLayoutMode?: boolean },
  ) => void;
  setLayoutMode: (mode: IsoLayoutMode) => void;
  setLayoutLevel: (level: ResolvedIsoLayoutMode) => void;
  locateEntityOnCanvas: (entityId: string) => void;
  showEntityInMap: (entityId: string) => void;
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
  setFlowViewMode: (mode: FlowViewMode) => void;
  setFlowContextMode: (mode: FlowContextMode) => void;
  setHideInactiveFlowWires: (hide: boolean) => void;
  setFlowAutoFramePaused: (paused: boolean) => void;
  triggerRecenterFlow: () => void;

  togglePlane: (plane: PlaneId) => void;
  setViewMode: (mode: ViewMode) => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;

  togglePipelineStage: (stageId: string) => void;
  expandAllPipelineStages: (stageIds: string[]) => void;
  collapseAllPipelineStages: () => void;
  toggleIsoZone: (zoneId: string) => void;
  expandAllIsoZones: (zoneIds: string[]) => void;
  collapseAllIsoZones: () => void;
  openStageInIso: (entityId: string) => void;

  setExplodeFactor: (factor: number) => void;
  toggleExplode: () => void;
  setShowSpecLayers: (show: boolean) => void;
  setShowSpecGovernanceLinks: (show: boolean) => void;
  toggleSpecGovernanceLinks: () => void;
  setShowHeatsink: (show: boolean) => void;
  setXrayMode: (xray: boolean) => void;
  setShowCalloutLabels: (show: boolean) => void;
  setShowCadSprites: (show: boolean) => void;
  setLivePacketsActive: (active: boolean) => void;
  setCadViewPreset: (preset: CadViewPreset) => void;
  focusCameraOnRegion: (entityId: string | null) => void;
  resetCadView: () => void;

  setActiveSpecLensId: (specId: string | null) => void;
  setHoverSpecLensId: (specId: string | null) => void;
  setHoverMatrixEntityId: (entityId: string | null) => void;
  setShowSpecDots: (show: boolean) => void;
  setShowSpecBar: (show: boolean) => void;
  toggleSpecBar: () => void;
  setInspectorTab: (tab: InspectorTab) => void;
  triggerZoomToSelection: () => void;
  clearTraceAndLens: () => void;

  setSearchOpen: (open: boolean) => void;
  setFlowPickerOpen: (open: boolean) => void;
  setComparePickerOpen: (open: boolean) => void;
  setInspectorOpen: (open: boolean) => void;
  setAutoFocusEnabled: (enabled: boolean) => void;

  openSetupGate: () => void;
  confirmSetupAndShowLayout: (displayMode?: StackDisplayMode) => void;
  openBuilder: (layerId?: string) => void;
  closeBuilder: () => void;
  setBuilderCollapsed: (collapsed: boolean) => void;
  setBuilderLayerId: (layerId: string) => void;
  selectOption: (
    layerId: string,
    optionId: string,
    reconcile?: boolean,
  ) => void;
  clearLayer: (layerId: string) => void;
  clearAll: () => void;
  dismissAutoAdjustedNotices: () => void;
  setPreview: (preview: StackPreviewTarget | null) => void;
  setStackDisplayMode: (mode: StackDisplayMode) => void;
  saveStack: (name: string) => SavedStack | null;
  loadSavedStack: (id: string) => void;
  renameSavedStack: (id: string, name: string) => void;
  deleteSavedStack: (id: string) => void;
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

export interface ActiveStepNumbering {
  /** Ordered raw indices into `flow.steps` that belong to the active trigger path & params. */
  visibleIndices: number[];
  /** 1-based step number within `visibleIndices`. */
  displayNumber: number;
  /** Total count of on-path steps (`visibleIndices.length`, minimum 1). */
  totalSteps: number;
  /** True when `stepIndex` is on the active path (`visibleIndices.includes(stepIndex)`). */
  isOnPath: boolean;
  /** Maps raw `flow.steps` index -> 1-based on-path step number (only for on-path steps). */
  displayNumberByRawIndex: Map<number, number>;
}

/**
 * Single source of truth for step numbering across HUD, Step Caption Card, StepScrubber,
 * and InspectorDrawer based on the active trigger-path / parameter-filtered step list.
 */
export function resolveActiveStepNumbering(
  flow: Flow | null | undefined,
  stepIndex: number,
  triggerPath: string | null | undefined,
  paramValues: Record<string, string | boolean>,
  precomputedVisibleIndices?: number[],
): ActiveStepNumbering {
  if (!flow || flow.steps.length === 0) {
    return {
      visibleIndices: [],
      displayNumber: 1,
      totalSteps: 1,
      isOnPath: true,
      displayNumberByRawIndex: new Map(),
    };
  }
  const rawVisible =
    precomputedVisibleIndices && precomputedVisibleIndices.length > 0
      ? precomputedVisibleIndices
      : getVisibleStepIndices(flow, triggerPath ?? null, paramValues);
  const visibleIndices =
    rawVisible.length > 0 ? rawVisible : flow.steps.map((_, idx) => idx);

  const displayNumberByRawIndex = new Map<number, number>();
  visibleIndices.forEach((rawIdx, pos) => {
    displayNumberByRawIndex.set(rawIdx, pos + 1);
  });

  const exactPos = visibleIndices.indexOf(stepIndex);
  if (exactPos >= 0) {
    return {
      visibleIndices,
      displayNumber: exactPos + 1,
      totalSteps: visibleIndices.length,
      isOnPath: true,
      displayNumberByRawIndex,
    };
  }

  const nearestPos = visibleIndices.findIndex((rawIdx) => rawIdx >= stepIndex);
  const fallbackPos = nearestPos >= 0 ? nearestPos : visibleIndices.length - 1;
  return {
    visibleIndices,
    displayNumber: fallbackPos + 1,
    totalSteps: visibleIndices.length,
    isOnPath: false,
    displayNumberByRawIndex,
  };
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
 * Mirrors unified single-page schematic visibility rules so we know which entity IDs
 * render directly on the canvas (all active entities on the unified sheet).
 */
function getDirectlyVisibleIdsAtZoom(
  entityById: Map<string, Entity>,
  childrenByParent: Map<string | null, Entity[]>,
  zoomEntityId: string | null,
  layoutMode: IsoLayoutMode = 'unified',
): Set<string> {
  void resolveEffectiveLayoutMode(layoutMode, zoomEntityId, entityById);
  if (zoomEntityId === null) {
    return new Set(entityById.keys());
  }
  const visible = new Set<string>();
  const queue: string[] = [];
  if (entityById.has(zoomEntityId)) {
    queue.push(zoomEntityId);
  }
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visible.has(cur)) continue;
    visible.add(cur);
    for (const child of childrenByParent.get(cur) ?? []) {
      if (!visible.has(child.id)) queue.push(child.id);
    }
  }
  return visible;
}

/**
 * Ensures `targetEntityId` is directly visible as its own 3D block on the IsoCanvas
 * (used for Search selection and `Locate Packet`).
 */
export function resolveSafeZoomEntityId(
  entities: Entity[],
  currentZoomId: string | null,
  targetEntityId: string | null,
  layoutMode: IsoLayoutMode = 'unified',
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
 * Resolves the shallowest hierarchical Map view `(zoomEntityId, layoutMode)` where
 * `targetEntityId` is directly rendered as its own block on `IsoCanvas`.
 */
export function resolveBestMapViewForEntity(
  entities: Entity[],
  _currentZoomId: string | null,
  _currentLayoutMode: IsoLayoutMode,
  targetEntityId: string | null,
  _preferCurrentIfVisible = true,
): { zoomEntityId: string | null; layoutMode: IsoLayoutMode } {
  if (!targetEntityId || !entities.some((e) => e.id === targetEntityId)) {
    return { zoomEntityId: null, layoutMode: 'unified' };
  }
  return { zoomEntityId: null, layoutMode: 'unified' };
}

/**
 * Unified Step Focus resolver: keeps all entities on the single-page schematic
 * (`zoomEntityId: null, layoutMode: 'unified'`) while the canvas glides the camera
 * smoothly to frame the active step's focus entities and links.
 */
export function resolveStepFocusView(
  _entities: Entity[],
  _buses: BusLink[],
  _step: FlowStep | null | undefined,
  _currentZoomId: string | null,
  _currentLayoutMode: IsoLayoutMode,
): { zoomEntityId: string | null; layoutMode: IsoLayoutMode } {
  return { zoomEntityId: null, layoutMode: 'unified' };
}

/**
 * Resolves ONLY the root domain(s) (and 3D NAND Cutaway Bay when focused on
 * lifted physical NAND media) containing `step.focusEntityId` so switching a
 * guided flow to Map mode or stepping in Map mode reveals the active step's
 * path cleanly without exploding every domain on the Unified 3D Sheet.
 */
export function resolveFlowStepExpandedZoneIds(
  entities: Entity[],
  buses: BusLink[],
  step: FlowStep | null | undefined,
): string[] {
  const focusId = step?.focusEntityId;
  if (!focusId) return [];
  const byId = new Map(entities.map((e) => [e.id, e]));
  const target = byId.get(focusId);
  if (!target) return [];

  let cur: Entity | undefined = target;
  let rootId = target.id;
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    rootId = cur.id;
    cur = cur.parentId !== null ? byId.get(cur.parentId) : undefined;
  }

  const detectedNand = detectPhysicalNandArray(entities, buses);
  const isLiftedNandFocus = Boolean(
    detectedNand &&
      (focusId === detectedNand.mediaRootId ||
        detectedNand.mediaEntityIds.has(focusId)),
  );

  if (isLiftedNandFocus && detectedNand) {
    const result: string[] = [detectedNand.mediaRootId];
    const stepTouchesHostChassis = (step?.activeEntityIds ?? []).some((aid) => {
      if (detectedNand.mediaEntityIds.has(aid) || aid === detectedNand.mediaRootId) {
        return false;
      }
      let node = byId.get(aid);
      const visited = new Set<string>();
      while (node && !visited.has(node.id)) {
        visited.add(node.id);
        if (node.id === rootId) return true;
        node = node.parentId !== null ? byId.get(node.parentId) : undefined;
      }
      return false;
    });
    if (stepTouchesHostChassis && !result.includes(rootId)) {
      result.unshift(rootId);
    }
    return result;
  }

  return [rootId];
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

const initialStackConfigurator: StackConfiguratorDefinition | null =
  initialDataset.stackConfigurator ?? null;
const initialStackSetupGateOpen =
  initialStackConfigurator !== null && !hasSetupGateBypassHash();
const initialSavedStacks = readSavedStacks();
const initialStackBuilderLayerId = getFirstStackLayerId(initialStackConfigurator);

export const useAtlasStore = create<AtlasState>((set, get) => ({
  entities: initialDataset.entities,
  buses: initialDataset.buses,
  flows: initialDataset.flows,
  validation: initialValidation,

  zoomEntityId: null,
  layoutMode: 'unified',
  selectedEntityId: null,
  selectedBusId: null,

  navHistory: [INITIAL_NAV_SNAPSHOT],
  navHistoryIndex: 0,
  showLegend: false,
  fitAllNonce: 0,

  activeFlowId: null,
  compareFlowId: null,
  compareEnabled: false,
  triggerPath: null,
  paramValues: {},
  stepIndex: 0,
  isPlaying: false,
  playbackSpeed: 1,
  flowViewMode: 'path',
  flowContextMode: 'focus',
  hideInactiveFlowWires: false,
  flowAutoFramePaused: false,
  recenterFlowNonce: 0,
  preFlowView: null,

  activePlanes: [...PlaneIdValues],
  viewMode: 'pipeline',
  theme: initialTheme,
  expandedPipelineStageIds: [],
  expandedIsoZoneIds: [],

  explodeFactor: 0.35,
  showSpecLayers: true,
  showSpecGovernanceLinks: false,
  showHeatsink: false,
  xrayMode: false,
  showCalloutLabels: true,
  showCadSprites: true,
  livePacketsActive: true,
  cadViewPreset: 'isometric',
  cameraFocusRegionId: null,
  cameraFocusNonce: 0,

  activeSpecLensId: null,
  hoverSpecLensId: null,
  hoverMatrixEntityId: null,
  showSpecDots: false,
  showSpecBar: false,
  inspectorTab: 'io',
  zoomToFocusNonce: 0,

  searchOpen: false,
  flowPickerOpen: false,
  comparePickerOpen: false,
  inspectorOpen: false,
  autoFocusEnabled: true,

  stackConfigurator: initialStackConfigurator,
  stackDisplayMode: 'hide-bypassed',
  stackSelection: {},
  stackAutoAdjustedNotices: [],
  stackSetupGateOpen: initialStackSetupGateOpen,
  stackBuilderOpen: false,
  stackBuilderCollapsed: false,
  stackBuilderLayerId: initialStackBuilderLayerId,
  stackPreview: null,
  savedStacks: initialSavedStacks,

  setZoomEntityId: (entityId, _options) =>
    set((state) => {
      const nextFlowViewMode: FlowViewMode =
        state.activeFlowId !== null ? 'map' : state.flowViewMode;
      const nextSnap: NavSnapshot = {
        viewMode: state.viewMode,
        zoomEntityId: null,
        layoutMode: 'unified',
        selectedEntityId: state.selectedEntityId,
        selectedBusId: state.selectedBusId,
        flowViewMode: nextFlowViewMode,
      };
      return {
        zoomEntityId: null,
        layoutMode: 'unified',
        cameraFocusRegionId: entityId,
        cameraFocusNonce: state.cameraFocusNonce + 1,
        fitAllNonce: entityId === null ? state.fitAllNonce + 1 : state.fitAllNonce,
        flowViewMode: nextFlowViewMode,
        flowAutoFramePaused: state.activeFlowId !== null ? true : state.flowAutoFramePaused,
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

  setLayoutMode: (_mode) =>
    set((state) => {
      const nextFlowViewMode: FlowViewMode =
        state.activeFlowId !== null ? 'map' : state.flowViewMode;
      const nextSnap: NavSnapshot = {
        viewMode: state.viewMode,
        zoomEntityId: null,
        layoutMode: 'unified',
        selectedEntityId: state.selectedEntityId,
        selectedBusId: state.selectedBusId,
        flowViewMode: nextFlowViewMode,
      };
      return {
        zoomEntityId: null,
        layoutMode: 'unified',
        flowViewMode: nextFlowViewMode,
        flowAutoFramePaused: state.activeFlowId !== null ? true : state.flowAutoFramePaused,
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

  setLayoutLevel: (_level) =>
    set((state) => {
      const nextFlowViewMode: FlowViewMode =
        state.activeFlowId !== null ? 'map' : state.flowViewMode;
      const nextSnap: NavSnapshot = {
        viewMode: state.viewMode,
        zoomEntityId: null,
        layoutMode: 'unified',
        selectedEntityId: state.selectedEntityId,
        selectedBusId: state.selectedBusId,
        flowViewMode: nextFlowViewMode,
      };
      return {
        zoomEntityId: null,
        layoutMode: 'unified',
        cameraFocusRegionId: null,
        cameraFocusNonce: state.cameraFocusNonce + 1,
        fitAllNonce: state.fitAllNonce + 1,
        flowViewMode: nextFlowViewMode,
        flowAutoFramePaused: state.activeFlowId !== null ? true : state.flowAutoFramePaused,
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

  locateEntityOnCanvas: (entityId) => {
    const { entities } = get();
    const byId = new Map(entities.map((e) => [e.id, e]));
    let rootId: string | null = null;
    const ent = byId.get(entityId);
    if (ent && ent.parentId !== null) {
      let cur: Entity | undefined = ent;
      const seen = new Set<string>();
      while (cur && cur.parentId !== null && !seen.has(cur.id)) {
        seen.add(cur.id);
        cur = byId.get(cur.parentId);
      }
      if (cur && cur.id !== entityId) {
        rootId = cur.id;
      }
    }
    set((state) => {
      const nextExpandedIso =
        rootId && !state.expandedIsoZoneIds.includes(rootId)
          ? [...state.expandedIsoZoneIds, rootId]
          : state.expandedIsoZoneIds;
      const nextFlowViewMode: FlowViewMode =
        state.activeFlowId !== null ? 'map' : state.flowViewMode;
      const nextSnap: NavSnapshot = {
        viewMode: 'iso',
        zoomEntityId: null,
        layoutMode: 'unified',
        selectedEntityId: entityId,
        selectedBusId: null,
        flowViewMode: nextFlowViewMode,
      };
      return {
        viewMode: 'iso',
        flowViewMode: nextFlowViewMode,
        zoomEntityId: null,
        layoutMode: 'unified',
        expandedIsoZoneIds: nextExpandedIso,
        cameraFocusRegionId: entityId,
        cameraFocusNonce: state.cameraFocusNonce + 1,
        selectedEntityId: entityId,
        selectedBusId: null,
        inspectorOpen: true,
        flowAutoFramePaused: state.activeFlowId !== null ? true : state.flowAutoFramePaused,
        activeSpecLensId: state.inspectorTab === 'matrix' ? state.activeSpecLensId : null,
        inspectorTab: state.inspectorTab === 'matrix' ? 'matrix' : 'io',
        zoomToFocusNonce: state.zoomToFocusNonce + 1,
        ...pushNavSnapshot(state, nextSnap),
      };
    });
  },

  showEntityInMap: (entityId) => {
    get().locateEntityOnCanvas(entityId);
  },

  zoomOut: () => {
    set((state) => {
      if (state.zoomEntityId === null && state.cameraFocusRegionId === null) {
        return state;
      }
      const nextFlowViewMode: FlowViewMode =
        state.activeFlowId !== null ? 'map' : state.flowViewMode;
      const nextSnap: NavSnapshot = {
        viewMode: state.viewMode,
        zoomEntityId: null,
        layoutMode: 'unified',
        selectedEntityId: state.selectedEntityId,
        selectedBusId: state.selectedBusId,
        flowViewMode: nextFlowViewMode,
      };
      return {
        zoomEntityId: null,
        layoutMode: 'unified',
        cameraFocusRegionId: null,
        cameraFocusNonce: state.cameraFocusNonce + 1,
        fitAllNonce: state.fitAllNonce + 1,
        flowViewMode: nextFlowViewMode,
        flowAutoFramePaused: state.activeFlowId !== null ? true : state.flowAutoFramePaused,
        ...pushNavSnapshot(state, nextSnap),
      };
    });
  },

  selectEntity: (entityId) =>
    set((state) => {
      if (entityId === null) {
        const nextSnap: NavSnapshot = {
          viewMode: state.viewMode,
          zoomEntityId: state.zoomEntityId,
          layoutMode: state.layoutMode,
          selectedEntityId: null,
          selectedBusId: state.selectedBusId,
          flowViewMode: state.flowViewMode,
        };
        return {
          selectedEntityId: null,
          ...pushNavSnapshot(state, nextSnap),
        };
      }
      const keepMatrix = state.inspectorTab === 'matrix';
      const nextSnap: NavSnapshot = {
        viewMode: state.viewMode,
        zoomEntityId: state.zoomEntityId,
        layoutMode: state.layoutMode,
        selectedEntityId: entityId,
        selectedBusId: null,
        flowViewMode: state.flowViewMode,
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
          viewMode: state.viewMode,
          zoomEntityId: state.zoomEntityId,
          layoutMode: state.layoutMode,
          selectedEntityId: state.selectedEntityId,
          selectedBusId: null,
          flowViewMode: state.flowViewMode,
        };
        return {
          selectedBusId: null,
          ...pushNavSnapshot(state, nextSnap),
        };
      }
      const keepMatrix = state.inspectorTab === 'matrix';
      const nextSnap: NavSnapshot = {
        viewMode: state.viewMode,
        zoomEntityId: state.zoomEntityId,
        layoutMode: state.layoutMode,
        selectedEntityId: null,
        selectedBusId: busId,
        flowViewMode: state.flowViewMode,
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
    const { entities, buses, zoomEntityId, layoutMode, viewMode } = get();
    if (viewMode === 'pipeline') {
      if (kind === 'entity') {
        if (!entities.some((e) => e.id === id)) return;
        const containingStageId = resolvePipelineStageIdForEntity(entities, id);
        set((state) => {
          const keepMatrix = state.inspectorTab === 'matrix';
          const shouldExpandStage =
            containingStageId !== null &&
            containingStageId !== id &&
            !state.expandedPipelineStageIds.includes(containingStageId);
          const nextExpanded = shouldExpandStage
            ? [...state.expandedPipelineStageIds, containingStageId]
            : state.expandedPipelineStageIds;
          const nextFlowViewMode: FlowViewMode =
            state.activeFlowId !== null ? 'map' : state.flowViewMode;
          const nextSnap: NavSnapshot = {
            viewMode: 'pipeline',
            zoomEntityId: state.zoomEntityId,
            layoutMode: state.layoutMode,
            selectedEntityId: id,
            selectedBusId: null,
            flowViewMode: nextFlowViewMode,
          };
          return {
            viewMode: 'pipeline',
            flowViewMode: nextFlowViewMode,
            expandedPipelineStageIds: nextExpanded,
            selectedEntityId: id,
            selectedBusId: null,
            inspectorOpen: true,
            flowAutoFramePaused: state.activeFlowId !== null ? true : state.flowAutoFramePaused,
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
      set((state) => {
        const keepMatrix = state.inspectorTab === 'matrix';
        const nextFlowViewMode: FlowViewMode =
          state.activeFlowId !== null ? 'map' : state.flowViewMode;
        const nextSnap: NavSnapshot = {
          viewMode: 'pipeline',
          zoomEntityId: state.zoomEntityId,
          layoutMode: state.layoutMode,
          selectedEntityId: null,
          selectedBusId: id,
          flowViewMode: nextFlowViewMode,
        };
        return {
          viewMode: 'pipeline',
          flowViewMode: nextFlowViewMode,
          selectedBusId: id,
          selectedEntityId: null,
          inspectorOpen: true,
          flowAutoFramePaused: state.activeFlowId !== null ? true : state.flowAutoFramePaused,
          activeSpecLensId: keepMatrix ? state.activeSpecLensId : null,
          inspectorTab: keepMatrix ? 'matrix' : 'io',
          zoomToFocusNonce: state.zoomToFocusNonce + 1,
          ...pushNavSnapshot(state, nextSnap),
        };
      });
      return;
    }

    if (kind === 'entity') {
      const ent = entities.find((e) => e.id === id);
      if (!ent) return;
      const byId = new Map(entities.map((e) => [e.id, e]));
      let rootId: string | null = null;
      if (ent.parentId !== null) {
        let cur: Entity | undefined = ent;
        const seen = new Set<string>();
        while (cur && cur.parentId !== null && !seen.has(cur.id)) {
          seen.add(cur.id);
          cur = byId.get(cur.parentId);
        }
        if (cur && cur.id !== id) {
          rootId = cur.id;
        }
      }
      set((state) => {
        const nextExpandedIso =
          rootId && !state.expandedIsoZoneIds.includes(rootId)
            ? [...state.expandedIsoZoneIds, rootId]
            : state.expandedIsoZoneIds;
        const keepMatrix = state.inspectorTab === 'matrix';
        const nextFlowViewMode: FlowViewMode =
          state.activeFlowId !== null ? 'map' : state.flowViewMode;
        const nextSnap: NavSnapshot = {
          viewMode: 'iso',
          zoomEntityId: null,
          layoutMode: 'unified',
          selectedEntityId: id,
          selectedBusId: null,
          flowViewMode: nextFlowViewMode,
        };
        return {
          viewMode: 'iso',
          flowViewMode: nextFlowViewMode,
          selectedEntityId: id,
          selectedBusId: null,
          zoomEntityId: null,
          layoutMode: 'unified',
          expandedIsoZoneIds: nextExpandedIso,
          cameraFocusRegionId: id,
          cameraFocusNonce: state.cameraFocusNonce + 1,
          inspectorOpen: true,
          flowAutoFramePaused: state.activeFlowId !== null ? true : state.flowAutoFramePaused,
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
    void suggestedZoomId;
    void zoomEntityId;
    void layoutMode;
    set((state) => {
      const keepMatrix = state.inspectorTab === 'matrix';
      const nextFlowViewMode: FlowViewMode =
        state.activeFlowId !== null ? 'map' : state.flowViewMode;
      const nextSnap: NavSnapshot = {
        viewMode: 'iso',
        zoomEntityId: null,
        layoutMode: 'unified',
        selectedEntityId: null,
        selectedBusId: id,
        flowViewMode: nextFlowViewMode,
      };
      return {
        viewMode: 'iso',
        flowViewMode: nextFlowViewMode,
        selectedBusId: id,
        selectedEntityId: null,
        zoomEntityId: null,
        layoutMode: 'unified',
        inspectorOpen: true,
        flowAutoFramePaused: state.activeFlowId !== null ? true : state.flowAutoFramePaused,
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
        viewMode: target.viewMode,
        zoomEntityId: target.zoomEntityId,
        layoutMode: target.layoutMode,
        selectedEntityId: target.selectedEntityId,
        selectedBusId: target.selectedBusId,
        flowViewMode: target.flowViewMode,
        flowAutoFramePaused:
          state.activeFlowId !== null && target.flowViewMode === 'map'
            ? true
            : state.flowAutoFramePaused,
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
        viewMode: target.viewMode,
        zoomEntityId: target.zoomEntityId,
        layoutMode: target.layoutMode,
        selectedEntityId: target.selectedEntityId,
        selectedBusId: target.selectedBusId,
        flowViewMode: target.flowViewMode,
        flowAutoFramePaused:
          state.activeFlowId !== null && target.flowViewMode === 'map'
            ? true
            : state.flowAutoFramePaused,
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
    const {
      entities,
      buses,
      flows,
      zoomEntityId,
      layoutMode,
      expandedIsoZoneIds,
      compareFlowId,
      activeFlowId,
      preFlowView,
      stackConfigurator,
      stackDisplayMode,
      stackSelection,
    } = get();
    const flow = flows.find((f) => f.id === flowId);
    if (!flow) return;

    const seededParams = getDefaultParamValues(flow);
    if (stackConfigurator && Object.keys(stackSelection).length > 0) {
      const resolvedStack = resolveActiveStackProfile(
        { entities, buses, flows, stackConfigurator },
        stackConfigurator,
        stackSelection,
        stackDisplayMode,
      );
      const overrides = resolvedStack.flowParamOverrides[flow.id];
      if (overrides) {
        const paramById = new Map(flow.parameters.map((p) => [p.id, p]));
        for (const [paramKey, paramValue] of Object.entries(overrides)) {
          const paramDef = paramById.get(paramKey);
          if (!paramDef) continue;
          if (paramDef.type === 'boolean' && typeof paramValue === 'boolean') {
            seededParams[paramKey] = paramValue;
          } else if (
            paramDef.type === 'enum' &&
            typeof paramValue === 'string' &&
            (!paramDef.options ||
              paramDef.options.length === 0 ||
              paramDef.options.some((opt) => opt.value === paramValue))
          ) {
            seededParams[paramKey] = paramValue;
          }
        }
      }
    }
    const initialTrigger = flow.triggerPaths[0] ?? null;
    const visible = getVisibleStepIndices(flow, initialTrigger, seededParams);
    const initialStepIdx = visible[0] ?? 0;
    const firstStep = flow.steps[initialStepIdx] ?? null;
    const focusId = firstStep?.focusEntityId ?? null;

    // Default to stable level-free Flow Path View when a flow starts (no hierarchical level jump).
    const nextFlowViewMode: FlowViewMode = 'path';

    const clearCompare = compareFlowId === flow.id;
    const savedPreFlowView =
      activeFlowId === null
        ? { zoomEntityId, layoutMode, expandedIsoZoneIds }
        : preFlowView;

    set((state) => {
      const nextSnap: NavSnapshot = {
        viewMode: state.viewMode,
        zoomEntityId: state.zoomEntityId,
        layoutMode: state.layoutMode,
        selectedEntityId: focusId,
        selectedBusId: null,
        flowViewMode: nextFlowViewMode,
      };
      return {
        activeFlowId: flow.id,
        compareFlowId: clearCompare ? null : compareFlowId,
        compareEnabled: clearCompare ? false : state.compareEnabled,
        triggerPath: initialTrigger,
        paramValues: seededParams,
        stepIndex: initialStepIdx,
        isPlaying: false,
        flowViewMode: nextFlowViewMode,
        flowAutoFramePaused: false,
        preFlowView: savedPreFlowView,
        selectedEntityId: focusId,
        selectedBusId: null,
        inspectorOpen: true,
        stackSetupGateOpen: false,
        ...pushNavSnapshot(state, nextSnap),
      };
    });
  },

  exitFlow: () =>
    set((state) => {
      const restore = state.preFlowView;
      const nextZoom = restore ? restore.zoomEntityId : state.zoomEntityId;
      const nextLayout = restore ? restore.layoutMode : state.layoutMode;
      const nextExpandedIso = restore ? restore.expandedIsoZoneIds : state.expandedIsoZoneIds;
      const nextSnap: NavSnapshot = {
        viewMode: state.viewMode,
        zoomEntityId: nextZoom,
        layoutMode: nextLayout,
        selectedEntityId: null,
        selectedBusId: null,
        flowViewMode: 'path',
      };
      return {
        activeFlowId: null,
        compareFlowId: null,
        compareEnabled: false,
        triggerPath: null,
        paramValues: {},
        stepIndex: 0,
        isPlaying: false,
        flowViewMode: 'path',
        flowAutoFramePaused: false,
        preFlowView: null,
        selectedEntityId: null,
        selectedBusId: null,
        zoomEntityId: nextZoom,
        layoutMode: nextLayout,
        expandedIsoZoneIds: nextExpandedIso,
        fitAllNonce: state.fitAllNonce + 1,
        ...pushNavSnapshot(state, nextSnap),
      };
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
    const {
      flows,
      activeFlowId,
      paramValues,
      stepIndex,
      entities,
      buses,
      zoomEntityId,
      layoutMode,
      autoFocusEnabled,
      flowViewMode,
    } = get();
    const flow = flows.find((f) => f.id === activeFlowId);
    if (!flow) {
      set({ triggerPath });
      return;
    }

    const nextIdx = clampVisibleStepIndex(flow, stepIndex, triggerPath, paramValues);
    const nextStep = flow.steps[nextIdx] ?? null;
    const focusId = nextStep?.focusEntityId ?? null;
    const shouldFocusMap = flowViewMode === 'map' && autoFocusEnabled && nextStep !== null;
    const nextView = shouldFocusMap
      ? resolveStepFocusView(entities, buses, nextStep, zoomEntityId, layoutMode)
      : { zoomEntityId, layoutMode };

    set((state) => ({
      triggerPath,
      stepIndex: nextIdx,
      flowAutoFramePaused: false,
      selectedEntityId: focusId,
      selectedBusId: null,
      zoomEntityId: nextView.zoomEntityId,
      layoutMode: nextView.layoutMode,
      expandedIsoZoneIds: shouldFocusMap
        ? resolveFlowStepExpandedZoneIds(entities, buses, nextStep)
        : state.expandedIsoZoneIds,
    }));
  },

  setParamValue: (paramId, value) => {
    const {
      flows,
      activeFlowId,
      triggerPath,
      paramValues,
      stepIndex,
      entities,
      buses,
      zoomEntityId,
      layoutMode,
      autoFocusEnabled,
      flowViewMode,
    } = get();
    const nextParams = { ...paramValues, [paramId]: value };
    const flow = flows.find((f) => f.id === activeFlowId);
    if (!flow) {
      set({ paramValues: nextParams });
      return;
    }

    const nextIdx = clampVisibleStepIndex(flow, stepIndex, triggerPath, nextParams);
    const nextStep = flow.steps[nextIdx] ?? null;
    const focusId = nextStep?.focusEntityId ?? null;
    const shouldFocusMap = flowViewMode === 'map' && autoFocusEnabled && nextStep !== null;
    const nextView = shouldFocusMap
      ? resolveStepFocusView(entities, buses, nextStep, zoomEntityId, layoutMode)
      : { zoomEntityId, layoutMode };

    set((state) => ({
      paramValues: nextParams,
      stepIndex: nextIdx,
      flowAutoFramePaused: false,
      selectedEntityId: focusId,
      selectedBusId: null,
      zoomEntityId: nextView.zoomEntityId,
      layoutMode: nextView.layoutMode,
      expandedIsoZoneIds: shouldFocusMap
        ? resolveFlowStepExpandedZoneIds(entities, buses, nextStep)
        : state.expandedIsoZoneIds,
    }));
  },

  setStepIndex: (index) => {
    const {
      flows,
      activeFlowId,
      entities,
      buses,
      zoomEntityId,
      layoutMode,
      autoFocusEnabled,
      flowViewMode,
    } = get();
    const flow = flows.find((f) => f.id === activeFlowId);
    if (!flow || flow.steps.length === 0) return;

    const clamped = Math.max(0, Math.min(index, flow.steps.length - 1));
    const nextStep = flow.steps[clamped] ?? null;
    const focusId = nextStep?.focusEntityId ?? null;
    const shouldFocusMap = flowViewMode === 'map' && autoFocusEnabled && nextStep !== null;
    const nextView = shouldFocusMap
      ? resolveStepFocusView(entities, buses, nextStep, zoomEntityId, layoutMode)
      : { zoomEntityId, layoutMode };

    set((state) => ({
      stepIndex: clamped,
      flowAutoFramePaused: false,
      selectedEntityId: focusId,
      selectedBusId: null,
      zoomEntityId: nextView.zoomEntityId,
      layoutMode: nextView.layoutMode,
      expandedIsoZoneIds: shouldFocusMap
        ? resolveFlowStepExpandedZoneIds(entities, buses, nextStep)
        : state.expandedIsoZoneIds,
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

  setFlowViewMode: (mode) => {
    const {
      flows,
      activeFlowId,
      stepIndex,
      entities,
      buses,
      zoomEntityId,
      layoutMode,
      autoFocusEnabled,
    } = get();
    const flow = flows.find((f) => f.id === activeFlowId);
    const step = flow?.steps[stepIndex] ?? null;

    if (mode === 'map' && flow && step && autoFocusEnabled) {
      const nextView = resolveStepFocusView(entities, buses, step, zoomEntityId, layoutMode);
      const nextExpandedIso = resolveFlowStepExpandedZoneIds(entities, buses, step);
      set((state) => {
        const nextViewMode: ViewMode =
          state.viewMode === 'micro' ? 'iso' : state.viewMode;
        const nextSnap: NavSnapshot = {
          viewMode: nextViewMode,
          zoomEntityId: nextView.zoomEntityId,
          layoutMode: nextView.layoutMode,
          selectedEntityId: state.selectedEntityId,
          selectedBusId: state.selectedBusId,
          flowViewMode: 'map',
        };
        return {
          viewMode: nextViewMode,
          flowViewMode: 'map',
          zoomEntityId: nextView.zoomEntityId,
          layoutMode: nextView.layoutMode,
          expandedIsoZoneIds: nextExpandedIso,
          cameraFocusRegionId: null,
          flowAutoFramePaused: false,
          recenterFlowNonce: state.recenterFlowNonce + 1,
          ...pushNavSnapshot(state, nextSnap),
        };
      });
      return;
    }

    set((state) => {
      const nextViewMode: ViewMode =
        state.viewMode === 'micro' ? 'iso' : state.viewMode;
      const nextSnap: NavSnapshot = {
        viewMode: nextViewMode,
        zoomEntityId: state.zoomEntityId,
        layoutMode: state.layoutMode,
        selectedEntityId: state.selectedEntityId,
        selectedBusId: state.selectedBusId,
        flowViewMode: mode,
      };
      return {
        viewMode: nextViewMode,
        flowViewMode: mode,
        flowAutoFramePaused: false,
        recenterFlowNonce: state.recenterFlowNonce + 1,
        ...pushNavSnapshot(state, nextSnap),
      };
    });
  },

  setFlowContextMode: (mode) => set({ flowContextMode: mode }),

  setHideInactiveFlowWires: (hide) => set({ hideInactiveFlowWires: hide }),

  setFlowAutoFramePaused: (paused) => set({ flowAutoFramePaused: paused }),

  triggerRecenterFlow: () => {
    const {
      flows,
      activeFlowId,
      stepIndex,
      entities,
      buses,
      zoomEntityId,
      layoutMode,
      flowViewMode,
    } = get();
    const flow = flows.find((f) => f.id === activeFlowId);
    const step = flow?.steps[stepIndex] ?? null;
    if (flowViewMode === 'path') {
      set((state) => ({
        flowAutoFramePaused: false,
        selectedEntityId: step?.focusEntityId ?? state.selectedEntityId,
        selectedBusId: null,
        recenterFlowNonce: state.recenterFlowNonce + 1,
      }));
      return;
    }
    const nextView = step
      ? resolveStepFocusView(entities, buses, step, zoomEntityId, layoutMode)
      : { zoomEntityId, layoutMode };
    const nextExpandedIso = step
      ? resolveFlowStepExpandedZoneIds(entities, buses, step)
      : null;
    set((state) => ({
      flowAutoFramePaused: false,
      selectedEntityId: step?.focusEntityId ?? state.selectedEntityId,
      selectedBusId: null,
      zoomEntityId: nextView.zoomEntityId,
      layoutMode: nextView.layoutMode,
      expandedIsoZoneIds: nextExpandedIso ?? state.expandedIsoZoneIds,
      recenterFlowNonce: state.recenterFlowNonce + 1,
    }));
  },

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

  togglePipelineStage: (stageId) =>
    set((state) => {
      const exists = state.expandedPipelineStageIds.includes(stageId);
      return {
        expandedPipelineStageIds: exists
          ? state.expandedPipelineStageIds.filter((id) => id !== stageId)
          : [...state.expandedPipelineStageIds, stageId],
      };
    }),

  expandAllPipelineStages: (stageIds) =>
    set({
      expandedPipelineStageIds: Array.from(new Set(stageIds)),
    }),

  collapseAllPipelineStages: () =>
    set({
      expandedPipelineStageIds: [],
    }),

  toggleIsoZone: (zoneId) =>
    set((state) => {
      const exists = state.expandedIsoZoneIds.includes(zoneId);
      const next = exists
        ? state.expandedIsoZoneIds.filter((id) => id !== zoneId)
        : [...state.expandedIsoZoneIds, zoneId];
      return {
        expandedIsoZoneIds: next,
        cameraFocusRegionId: exists ? state.cameraFocusRegionId : zoneId,
        cameraFocusNonce: exists ? state.cameraFocusNonce : state.cameraFocusNonce + 1,
      };
    }),

  expandAllIsoZones: (zoneIds) =>
    set((state) => ({
      expandedIsoZoneIds: Array.from(new Set(zoneIds)),
      cameraFocusRegionId: null,
      fitAllNonce: state.fitAllNonce + 1,
    })),

  collapseAllIsoZones: () =>
    set((state) => ({
      expandedIsoZoneIds: [],
      cameraFocusRegionId: null,
      fitAllNonce: state.fitAllNonce + 1,
    })),

  openStageInIso: (entityId) =>
    set((state) => {
      const nextFlowViewMode: FlowViewMode =
        state.activeFlowId !== null ? 'map' : state.flowViewMode;
      const nextSnap: NavSnapshot = {
        viewMode: 'iso',
        zoomEntityId: null,
        layoutMode: 'unified',
        selectedEntityId: state.selectedEntityId,
        selectedBusId: null,
        flowViewMode: nextFlowViewMode,
      };
      return {
        viewMode: 'iso',
        zoomEntityId: null,
        layoutMode: 'unified',
        cameraFocusRegionId: entityId,
        cameraFocusNonce: state.cameraFocusNonce + 1,
        selectedBusId: null,
        flowViewMode: nextFlowViewMode,
        flowAutoFramePaused: state.activeFlowId !== null ? true : state.flowAutoFramePaused,
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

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
  setShowSpecGovernanceLinks: (show) => set({ showSpecGovernanceLinks: show }),
  toggleSpecGovernanceLinks: () =>
    set((state) => ({ showSpecGovernanceLinks: !state.showSpecGovernanceLinks })),
  setShowHeatsink: (show) => set({ showHeatsink: show }),
  setXrayMode: (xray) => set({ xrayMode: xray }),
  setShowCalloutLabels: (show) => set({ showCalloutLabels: show }),
  setShowCadSprites: (show) => set({ showCadSprites: show }),
  setLivePacketsActive: (active) => set({ livePacketsActive: active }),
  setCadViewPreset: (preset) => set({ cadViewPreset: preset }),
  focusCameraOnRegion: (entityId) =>
    set((state) => ({
      zoomEntityId: null,
      layoutMode: 'unified',
      cameraFocusRegionId: entityId,
      cameraFocusNonce: state.cameraFocusNonce + 1,
      fitAllNonce: entityId === null ? state.fitAllNonce + 1 : state.fitAllNonce,
    })),
  resetCadView: () =>
    set((state) => {
      const nextViewMode: ViewMode = state.viewMode;
      const nextSnap: NavSnapshot = {
        viewMode: nextViewMode,
        zoomEntityId: null,
        layoutMode: 'unified',
        selectedEntityId: null,
        selectedBusId: null,
        flowViewMode: 'path',
      };
      return {
        zoomEntityId: null,
        layoutMode: 'unified',
        cameraFocusRegionId: null,
        cameraFocusNonce: state.cameraFocusNonce + 1,
        viewMode: nextViewMode,
        expandedPipelineStageIds: [],
        expandedIsoZoneIds: [],
        flowViewMode: 'path',
        selectedEntityId: null,
        selectedBusId: null,
        activeFlowId: null,
        compareFlowId: null,
        compareEnabled: false,
        triggerPath: null,
        paramValues: {},
        stepIndex: 0,
        isPlaying: false,
        flowContextMode: 'focus',
        hideInactiveFlowWires: false,
        flowAutoFramePaused: false,
        preFlowView: null,
        activeSpecLensId: null,
        hoverSpecLensId: null,
        hoverMatrixEntityId: null,
        inspectorTab: 'io',
        cadViewPreset: 'isometric',
        explodeFactor: 0.35,
        showSpecLayers: true,
        showSpecGovernanceLinks: false,
        showHeatsink: false,
        xrayMode: false,
        showCalloutLabels: true,
        showCadSprites: true,
        showSpecDots: false,
        showSpecBar: false,
        showLegend: false,
        livePacketsActive: true,
        activePlanes: [...PlaneIdValues],
        fitAllNonce: state.fitAllNonce + 1,
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

  setActiveSpecLensId: (specId) =>
    set((state) => ({
      activeSpecLensId: specId,
      showSpecBar: specId !== null ? true : state.showSpecBar,
      inspectorOpen: specId !== null ? true : state.inspectorOpen,
      inspectorTab:
        specId !== null && state.inspectorTab !== 'matrix'
          ? 'spec'
          : state.inspectorTab,
    })),

  setHoverSpecLensId: (specId) => set({ hoverSpecLensId: specId }),

  setHoverMatrixEntityId: (entityId) => set({ hoverMatrixEntityId: entityId }),

  setShowSpecDots: (show) => set({ showSpecDots: show }),

  setShowSpecBar: (show) =>
    set((state) => ({
      showSpecBar: show,
      hoverSpecLensId: show ? state.hoverSpecLensId : null,
    })),

  toggleSpecBar: () =>
    set((state) => {
      const next = !state.showSpecBar;
      return {
        showSpecBar: next,
        hoverSpecLensId: next ? state.hoverSpecLensId : null,
      };
    }),

  setInspectorTab: (tab) => set({ inspectorTab: tab }),

  triggerZoomToSelection: () =>
    set((state) => ({ zoomToFocusNonce: state.zoomToFocusNonce + 1 })),

  clearTraceAndLens: () =>
    set((state) => {
      const nextSnap: NavSnapshot = {
        viewMode: state.viewMode,
        zoomEntityId: state.zoomEntityId,
        layoutMode: state.layoutMode,
        selectedEntityId: null,
        selectedBusId: null,
        flowViewMode: state.flowViewMode,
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

  openSetupGate: () =>
    set({
      stackSetupGateOpen: true,
      stackBuilderOpen: false,
      stackBuilderCollapsed: false,
      stackPreview: null,
      searchOpen: false,
      flowPickerOpen: false,
      comparePickerOpen: false,
    }),

  confirmSetupAndShowLayout: (displayMode) =>
    set((state) => {
      const nextDisplayMode: StackDisplayMode =
        displayMode ?? state.stackDisplayMode ?? 'hide-bypassed';
      const nextViewMode: ViewMode =
        state.viewMode === 'micro'
          ? 'micro'
          : state.viewMode === 'iso'
            ? 'iso'
            : 'pipeline';
      const nextSnap: NavSnapshot = {
        viewMode: nextViewMode,
        zoomEntityId: null,
        layoutMode: 'unified',
        selectedEntityId: null,
        selectedBusId: null,
        flowViewMode: state.activeFlowId !== null ? state.flowViewMode : 'path',
      };
      return {
        stackSetupGateOpen: false,
        stackBuilderOpen: false,
        stackBuilderCollapsed: false,
        stackPreview: null,
        stackDisplayMode: nextDisplayMode,
        zoomEntityId: null,
        layoutMode: 'unified',
        cameraFocusRegionId: null,
        showSpecGovernanceLinks: false,
        viewMode: nextViewMode,
        expandedPipelineStageIds: [],
        expandedIsoZoneIds: [],
        selectedEntityId: null,
        selectedBusId: null,
        inspectorOpen: state.activeFlowId !== null ? state.inspectorOpen : false,
        searchOpen: false,
        flowPickerOpen: false,
        comparePickerOpen: false,
        fitAllNonce: state.fitAllNonce + 1,
        ...pushNavSnapshot(state, nextSnap),
      };
    }),

  openBuilder: (layerId) =>
    set((state) => {
      const config = state.stackConfigurator;
      const validLayerId =
        layerId && config?.layers.some((l) => l.id === layerId)
          ? layerId
          : state.stackBuilderLayerId &&
              config?.layers.some((l) => l.id === state.stackBuilderLayerId)
            ? state.stackBuilderLayerId
            : getFirstStackLayerId(config);
      return {
        stackSetupGateOpen: false,
        stackBuilderOpen: true,
        stackBuilderCollapsed: false,
        stackBuilderLayerId: validLayerId,
        searchOpen: false,
        flowPickerOpen: false,
        comparePickerOpen: false,
      };
    }),

  closeBuilder: () =>
    set({
      stackBuilderOpen: false,
      stackBuilderCollapsed: false,
      stackPreview: null,
    }),

  setBuilderCollapsed: (collapsed) =>
    set((state) =>
      collapsed
        ? {
            stackBuilderOpen: false,
            stackBuilderCollapsed: false,
            stackPreview: null,
          }
        : {
            stackBuilderCollapsed: false,
            stackPreview: state.stackPreview,
          },
    ),

  setBuilderLayerId: (layerId) =>
    set((state) => {
      if (
        state.stackConfigurator &&
        !state.stackConfigurator.layers.some((l) => l.id === layerId)
      ) {
        return state;
      }
      return {
        stackBuilderLayerId: layerId,
        stackPreview: null,
      };
    }),

  selectOption: (layerId, optionId, reconcile = false) => {
    const { stackConfigurator, stackSelection } = get();
    if (!stackConfigurator) return;
    const result = reconcile
      ? reconcileAndSelectOption(
          stackConfigurator,
          stackSelection,
          layerId,
          optionId,
        )
      : applyStackSelectionChange(
          stackConfigurator,
          stackSelection,
          layerId,
          optionId,
        );
    set({
      stackSelection: result.selection,
      stackAutoAdjustedNotices: result.autoAdjusted,
      stackPreview: null,
    });
  },

  clearLayer: (layerId) => {
    const { stackConfigurator, stackSelection } = get();
    if (!stackConfigurator) return;
    const nextSelection = clearStackLayer(
      stackConfigurator,
      stackSelection,
      layerId,
    );
    set({
      stackSelection: nextSelection,
      stackAutoAdjustedNotices: [],
      stackPreview: null,
    });
  },

  clearAll: () =>
    set({
      stackSelection: {},
      stackAutoAdjustedNotices: [],
      stackPreview: null,
    }),

  dismissAutoAdjustedNotices: () => set({ stackAutoAdjustedNotices: [] }),

  setPreview: (preview) => set({ stackPreview: preview }),

  setStackDisplayMode: (mode) =>
    set({
      stackDisplayMode: mode,
    }),

  saveStack: (name) => {
    const { stackConfigurator, stackSelection, stackDisplayMode, savedStacks } =
      get();
    const cleanedSelection = stackConfigurator
      ? normalizeStackSelection(stackConfigurator, stackSelection)
      : { ...stackSelection };
    const trimmed = name.trim() || `Custom Stack ${savedStacks.length + 1}`;
    const now = Date.now();
    const entry: SavedStack = {
      id: `stk-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      selection: cleanedSelection,
      displayMode: stackDisplayMode,
      createdAt: now,
      updatedAt: now,
    };
    const next = [entry, ...savedStacks];
    persistSavedStacks(next);
    set({ savedStacks: next });
    return entry;
  },

  loadSavedStack: (id) => {
    const { savedStacks, stackConfigurator } = get();
    const found = savedStacks.find((s) => s.id === id);
    if (!found) return;
    const safeSelection = stackConfigurator
      ? decodeStackSelection(
          stackConfigurator,
          encodeStackSelection(stackConfigurator, found.selection),
        )
      : { ...found.selection };
    set({
      stackSelection: safeSelection,
      stackDisplayMode: found.displayMode,
      stackAutoAdjustedNotices: [],
      stackPreview: null,
    });
  },

  renameSavedStack: (id, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const { savedStacks } = get();
    const next = savedStacks.map((s) =>
      s.id === id ? { ...s, name: trimmed, updatedAt: Date.now() } : s,
    );
    persistSavedStacks(next);
    set({ savedStacks: next });
  },

  deleteSavedStack: (id) => {
    const { savedStacks } = get();
    const next = savedStacks.filter((s) => s.id !== id);
    persistSavedStacks(next);
    set({ savedStacks: next });
  },
}));
