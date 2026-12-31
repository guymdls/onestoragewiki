/**
 * Shareable deep links: mirrors key navigation state into the URL hash and
 * restores it on load / on manual hash edits.
 *
 * Hash format (all keys optional, order-insensitive):
 *   #stack=v1.<code>&sm=dim|hide&zoom=<entityId>&sel=<entityId>&bus=<busId>
 *    &spec=<specId>&flow=<flowId>&cmp=<flowId>&trig=<triggerPath>&step=<index>
 *    &view=pipeline|iso|micro&theme=light|dark
 *
 * Every ID is validated against the loaded registry; unknown values are
 * silently ignored so stale or hand-edited links degrade gracefully.
 * Domain-agnostic: no IDs are hardcoded here.
 */
import type { IsoLayoutMode } from '../layout/elkIsoLayout';
import { resolvePipelineStageIdForEntity } from './pipelineModel';
import { buildSpecCatalog } from './specTrace';
import {
  decodeStackSelection,
  encodeStackSelection,
} from './stackConfigurator';
import {
  useAtlasStore,
  type AtlasState,
  type FlowViewMode,
  type StackDisplayMode,
  type ViewMode,
} from '../store/atlasStore';
import { applyDocumentTheme, isThemeMode, type ThemeMode } from './theme';

export interface UrlState {
  zoomEntityId?: string | null;
  layoutMode?: IsoLayoutMode;
  selectedEntityId?: string | null;
  selectedBusId?: string | null;
  activeFlowId?: string | null;
  compareFlowId?: string | null;
  triggerPath?: string | null;
  stepIndex?: number;
  viewMode?: ViewMode;
  flowViewMode?: FlowViewMode;
  theme?: ThemeMode;
  stack?: string;
  stackDisplayMode?: StackDisplayMode;
  spec?: string;
}

const KEYS = {
  zoom: 'zoom',
  lvl: 'lvl',
  sel: 'sel',
  bus: 'bus',
  flow: 'flow',
  cmp: 'cmp',
  trig: 'trig',
  step: 'step',
  view: 'view',
  theme: 'theme',
  stack: 'stack',
  sm: 'sm',
  spec: 'spec',
} as const;

function parseStackDisplayModeParam(
  value: string | undefined,
): StackDisplayMode | undefined {
  if (!value) return undefined;
  const norm = value.trim().toLowerCase();
  if (norm === 'dim' || norm === 'dim-bypassed') return 'dim-bypassed';
  if (norm === 'hide' || norm === 'hide-bypassed') return 'hide-bypassed';
  return undefined;
}

/**
 * Returns true when the URL hash contains a navigation, stack, or spec deep-link parameter
 * (ignoring passive keys like `theme=`).
 */
export function hasDeepLinkInHash(hash: string): boolean {
  const raw = hash.replace(/^#\/?\??/, '');
  if (!raw) return false;
  const params = new URLSearchParams(raw);
  const nonEmpty = (key: string) => {
    const value = params.get(key);
    return value !== null && value.trim() !== '';
  };
  return (
    nonEmpty(KEYS.flow) ||
    nonEmpty(KEYS.zoom) ||
    nonEmpty(KEYS.sel) ||
    nonEmpty(KEYS.bus) ||
    nonEmpty(KEYS.stack) ||
    nonEmpty(KEYS.lvl) ||
    nonEmpty(KEYS.spec)
  );
}

function parseViewModeParam(value: string | undefined): ViewMode | undefined {
  if (!value) return undefined;
  const norm = value.trim().toLowerCase();
  if (norm === 'pipeline' || norm === 'matrix') return 'pipeline';
  if (norm === 'iso' || norm === 'bench') return 'iso';
  if (norm === 'micro') return 'micro';
  return undefined;
}

function isFlowViewMode(value: unknown): value is FlowViewMode {
  return value === 'path' || value === 'map';
}

function parseLayoutModeParam(value: string | undefined): IsoLayoutMode | undefined {
  if (!value) return undefined;
  const norm = value.trim().toLowerCase();
  if (
    norm === 'unified' ||
    norm === 'auto' ||
    norm === 'macro' ||
    norm === 'overview' ||
    norm === 'detailed' ||
    norm === 'l1' ||
    norm === 'l2' ||
    norm === 'l3'
  ) {
    return 'unified';
  }
  return undefined;
}

export function parseHash(hash: string): UrlState {
  const raw = hash.replace(/^#\/?\??/, '');
  if (!raw) return {};
  const params = new URLSearchParams(raw);
  const out: UrlState = {};

  const str = (key: string): string | undefined => {
    const v = params.get(key);
    return v !== null && v.trim() !== '' ? v : undefined;
  };

  const zoom = str(KEYS.zoom);
  if (zoom !== undefined) out.zoomEntityId = zoom;
  const lvl = parseLayoutModeParam(str(KEYS.lvl));
  if (lvl !== undefined) out.layoutMode = lvl;
  const sel = str(KEYS.sel);
  if (sel !== undefined) out.selectedEntityId = sel;
  const bus = str(KEYS.bus);
  if (bus !== undefined) out.selectedBusId = bus;
  const flow = str(KEYS.flow);
  if (flow !== undefined) out.activeFlowId = flow;
  const cmp = str(KEYS.cmp);
  if (cmp !== undefined) out.compareFlowId = cmp;
  const trig = str(KEYS.trig);
  if (trig !== undefined) out.triggerPath = trig;

  const step = str(KEYS.step);
  if (step !== undefined && /^\d+$/.test(step)) {
    out.stepIndex = Number.parseInt(step, 10);
  }

  const view = str(KEYS.view);
  if (isFlowViewMode(view)) {
    out.flowViewMode = view;
  } else {
    const parsedVm = parseViewModeParam(view);
    if (parsedVm) out.viewMode = parsedVm;
  }
  const theme = str(KEYS.theme);
  if (isThemeMode(theme)) out.theme = theme;

  const stack = str(KEYS.stack);
  if (stack !== undefined) out.stack = stack;
  const sm = parseStackDisplayModeParam(str(KEYS.sm));
  if (sm !== undefined) out.stackDisplayMode = sm;
  const spec = str(KEYS.spec);
  if (spec !== undefined) out.spec = spec;

  return out;
}

type SerializableSlice = Pick<
  AtlasState,
  | 'zoomEntityId'
  | 'cameraFocusRegionId'
  | 'layoutMode'
  | 'selectedEntityId'
  | 'selectedBusId'
  | 'activeFlowId'
  | 'compareFlowId'
  | 'compareEnabled'
  | 'triggerPath'
  | 'stepIndex'
  | 'viewMode'
  | 'flowViewMode'
  | 'theme'
  | 'activeSpecLensId'
  | 'stackConfigurator'
  | 'stackSetupGateOpen'
  | 'stackDisplayMode'
  | 'stackSelection'
>;

export function serializeState(state: SerializableSlice): string {
  const params = new URLSearchParams();
  const focusOrZoom = state.zoomEntityId ?? state.cameraFocusRegionId ?? null;
  if (focusOrZoom) params.set(KEYS.zoom, focusOrZoom);
  if (state.selectedEntityId) params.set(KEYS.sel, state.selectedEntityId);
  else if (state.selectedBusId) params.set(KEYS.bus, state.selectedBusId);
  if (state.activeFlowId) {
    params.set(KEYS.flow, state.activeFlowId);
    if (state.compareEnabled && state.compareFlowId) {
      params.set(KEYS.cmp, state.compareFlowId);
    }
    if (state.triggerPath) params.set(KEYS.trig, state.triggerPath);
    params.set(KEYS.step, String(state.stepIndex));
  }
  if (state.viewMode !== 'pipeline') {
    params.set(KEYS.view, state.viewMode);
  } else if (state.activeFlowId) {
    params.set(KEYS.view, state.flowViewMode);
  }
  if (state.activeSpecLensId) {
    params.set(KEYS.spec, state.activeSpecLensId);
  }
  if (state.stackConfigurator && !state.stackSetupGateOpen) {
    const code = encodeStackSelection(state.stackConfigurator, state.stackSelection);
    params.set(KEYS.stack, code);
    if (state.stackDisplayMode === 'dim-bypassed') {
      params.set(KEYS.sm, 'dim');
    }
  }
  params.set(KEYS.theme, state.theme);
  return params.toString();
}

/** Apply a parsed URL state to the store, validating every ID. */
export function applyUrlState(url: UrlState): void {
  const store = useAtlasStore;
  const { entities, buses, flows } = store.getState();
  const entityIds = new Set(entities.map((e) => e.id));
  const busIds = new Set(buses.map((b) => b.id));

  if (url.theme && url.theme !== store.getState().theme) {
    // Do not persist: a shared link should not overwrite the visitor's saved choice.
    applyDocumentTheme(url.theme);
    store.setState({ theme: url.theme });
  }

  // Apply stack configurator state BEFORE activating any flow so flowParamOverrides merge cleanly.
  let hasValidStackLink = false;
  const stackConfig = store.getState().stackConfigurator;
  if (stackConfig) {
    if (url.stack !== undefined) {
      const trimmedStack = url.stack.trim();
      const decoded = decodeStackSelection(stackConfig, trimmedStack);
      const emptyEncoded = encodeStackSelection(stackConfig, {});
      const isValidV1Token =
        trimmedStack.startsWith('v1.') &&
        (Object.keys(decoded).length > 0 || trimmedStack === emptyEncoded);
      if (isValidV1Token) {
        hasValidStackLink = true;
        const nextMode: StackDisplayMode =
          url.stackDisplayMode === 'dim-bypassed' ? 'dim-bypassed' : 'hide-bypassed';
        store.setState({
          stackSelection: decoded,
          stackDisplayMode: nextMode,
          stackSetupGateOpen: false,
          stackBuilderOpen: false,
          stackBuilderCollapsed: false,
          stackAutoAdjustedNotices: [],
          stackPreview: null,
          expandedPipelineStageIds: [],
        });
      } else {
        // Legacy or unrecognized stack token: stay on default hide-bypassed mode and keep setup gate open
        store.setState({
          stackDisplayMode: 'hide-bypassed',
          stackSelection: {},
          stackAutoAdjustedNotices: [],
          stackPreview: null,
        });
      }
    } else if (url.stackDisplayMode !== undefined) {
      store.setState({
        stackDisplayMode: url.stackDisplayMode,
        stackPreview: null,
      });
    }
  }

  const flow = url.activeFlowId ? flows.find((f) => f.id === url.activeFlowId) : undefined;
  const state = store.getState();

  if (flow) {
    if (state.stackSetupGateOpen) {
      store.setState({ stackSetupGateOpen: false });
    }
    if (state.activeFlowId !== flow.id) state.selectFlow(flow.id);
    if (url.triggerPath && flow.triggerPaths.includes(url.triggerPath)) {
      if (store.getState().triggerPath !== url.triggerPath) {
        store.getState().setTriggerPath(url.triggerPath);
      }
    }
    if (url.stepIndex !== undefined && flow.steps.length > 0) {
      const clamped = Math.max(0, Math.min(url.stepIndex, flow.steps.length - 1));
      if (store.getState().stepIndex !== clamped) store.getState().setStepIndex(clamped);
    }
    const desiredFlowView: FlowViewMode = url.flowViewMode ?? 'path';
    if (store.getState().flowViewMode !== desiredFlowView) {
      store.getState().setFlowViewMode(desiredFlowView);
    }
    const cmp = url.compareFlowId
      ? flows.find((f) => f.id === url.compareFlowId && f.id !== flow.id)
      : undefined;
    const current = store.getState();
    if (cmp) {
      if (current.compareFlowId !== cmp.id || !current.compareEnabled) {
        current.setCompareFlowId(cmp.id);
      }
    } else if (current.compareEnabled || current.compareFlowId) {
      store.setState({ compareFlowId: null, compareEnabled: false });
    }
  } else {
    if (state.activeFlowId) {
      state.exitFlow();
    }
    if (stackConfig && !hasValidStackLink && !store.getState().stackSetupGateOpen) {
      store.setState({ stackSetupGateOpen: true });
    }
  }

  // Unified single-page schematic: always keep zoomEntityId=null and layoutMode='unified',
  // mapping legacy #zoom=<id> cleanly to smooth camera focus (`cameraFocusRegionId`).
  const patch: Partial<AtlasState> = {};
  const current = store.getState();
  if (current.zoomEntityId !== null) patch.zoomEntityId = null;
  if (current.layoutMode !== 'unified') patch.layoutMode = 'unified';

  const hasValidZoom =
    url.zoomEntityId !== undefined && entityIds.has(url.zoomEntityId ?? '');
  if (hasValidZoom) {
    const focusId = url.zoomEntityId ?? null;
    if (current.cameraFocusRegionId !== focusId) {
      patch.cameraFocusRegionId = focusId;
      patch.cameraFocusNonce = current.cameraFocusNonce + 1;
    }
  } else if (url.zoomEntityId === undefined && current.cameraFocusRegionId !== null) {
    patch.cameraFocusRegionId = null;
  }

  const selValid = url.selectedEntityId ? entityIds.has(url.selectedEntityId) : false;
  const busValid = url.selectedBusId ? busIds.has(url.selectedBusId) : false;
  if (selValid) {
    patch.selectedEntityId = url.selectedEntityId ?? null;
    patch.selectedBusId = null;
    patch.inspectorOpen = true;
  } else if (busValid) {
    patch.selectedBusId = url.selectedBusId ?? null;
    patch.selectedEntityId = null;
    patch.inspectorOpen = true;
  } else if (!flow || (url.selectedEntityId === undefined && url.selectedBusId === undefined)) {
    if (!flow && current.selectedEntityId !== null) patch.selectedEntityId = null;
    if (current.selectedBusId !== null) patch.selectedBusId = null;
  }

  if (url.spec !== undefined) {
    const specTrimmed = url.spec.trim();
    const specLower = specTrimmed.toLowerCase();
    const specCatalog = buildSpecCatalog(entities, buses);
    const matchedSpec =
      specCatalog.byId.get(specTrimmed) ??
      specCatalog.specs.find((s) => s.id.toLowerCase() === specLower);
    if (matchedSpec) {
      patch.activeSpecLensId = matchedSpec.id;
      patch.showSpecBar = true;
      patch.inspectorOpen = true;
      if (current.inspectorTab !== 'matrix') {
        patch.inspectorTab = 'spec';
      }
    } else if (specLower === '1' || specLower === 'true' || specLower === 'open') {
      patch.showSpecBar = true;
    }
  } else if (current.activeSpecLensId !== null) {
    patch.activeSpecLensId = null;
  }

  const view: ViewMode =
    url.viewMode ?? (url.layoutMode !== undefined ? 'iso' : 'pipeline');
  if (current.viewMode !== view) patch.viewMode = view;

  if (view === 'pipeline' && selValid && url.selectedEntityId) {
    const stageId = resolvePipelineStageIdForEntity(entities, url.selectedEntityId);
    if (
      stageId &&
      stageId !== url.selectedEntityId &&
      !current.expandedPipelineStageIds.includes(stageId)
    ) {
      patch.expandedPipelineStageIds = [...current.expandedPipelineStageIds, stageId];
    }
  }

  if (Object.keys(patch).length > 0) store.setState(patch);
}

function writeHash(serialized: string): void {
  const next = serialized ? `#${serialized}` : '';
  if (window.location.hash === next || (next === '' && window.location.hash === '')) return;
  const { pathname, search } = window.location;
  // replaceState: keep history clean and avoid triggering `hashchange`.
  window.history.replaceState(window.history.state, '', `${pathname}${search}${next}`);
}

let started = false;

/**
 * Restore state from the current hash, then keep the hash in sync.
 * Idempotent; returns a cleanup function.
 */
export function startUrlSync(): () => void {
  if (typeof window === 'undefined' || started) return () => {};
  started = true;

  applyUrlState(parseHash(window.location.hash));

  let lastWritten = '';
  let pending = 0;
  const flush = () => {
    pending = 0;
    const serialized = serializeState(useAtlasStore.getState());
    if (serialized !== lastWritten) {
      lastWritten = serialized;
      writeHash(serialized);
    }
  };
  flush();

  const unsubscribe = useAtlasStore.subscribe(() => {
    // Coalesce bursts of store updates (playback, drag) into one write per frame.
    if (pending) return;
    pending = window.requestAnimationFrame(flush);
  });

  const onHashChange = () => {
    const serialized = window.location.hash.replace(/^#/, '');
    if (serialized === lastWritten) return;
    applyUrlState(parseHash(window.location.hash));
    lastWritten = '';
    flush();
  };
  window.addEventListener('hashchange', onHashChange);

  return () => {
    started = false;
    unsubscribe();
    if (pending) window.cancelAnimationFrame(pending);
    window.removeEventListener('hashchange', onHashChange);
  };
}
