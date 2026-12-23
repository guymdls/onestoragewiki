/**
 * Shareable deep links: mirrors key navigation state into the URL hash and
 * restores it on load / on manual hash edits.
 *
 * Hash format (all keys optional, order-insensitive):
 *   #zoom=<entityId>&sel=<entityId>&bus=<busId>&flow=<flowId>&cmp=<flowId>
 *    &trig=<triggerPath>&step=<index>&view=iso|workbench|micro&wb=<workbenchId>&theme=light|dark
 *
 * Every ID is validated against the loaded registry; unknown values are
 * silently ignored so stale or hand-edited links degrade gracefully.
 * Domain-agnostic: no IDs are hardcoded here.
 */
import type { IsoLayoutMode } from '../layout/elkIsoLayout';
import {
  decodeStackSelection,
  encodeStackSelection,
} from './stackConfigurator';
import {
  useAtlasStore,
  type AtlasState,
  type CustomStackDisplayMode,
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
  activeWorkbenchId?: string | null;
  flowViewMode?: FlowViewMode;
  theme?: ThemeMode;
  stack?: string;
  stackDisplayMode?: StackDisplayMode;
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
  wb: 'wb',
  theme: 'theme',
  stack: 'stack',
  sm: 'sm',
} as const;

function parseStackDisplayModeParam(
  value: string | undefined,
): StackDisplayMode | undefined {
  if (!value) return undefined;
  const norm = value.trim().toLowerCase();
  if (norm === 'dim' || norm === 'dim-bypassed') return 'dim-bypassed';
  if (norm === 'hide' || norm === 'hide-bypassed') return 'hide-bypassed';
  if (norm === 'all') return 'all';
  return undefined;
}

/**
 * Returns true when the URL hash contains a navigation or stack deep-link parameter
 * (ignoring passive keys like `theme=`). Used to avoid interrupting shared links with
 * the first-visit stack setup modal.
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
    nonEmpty(KEYS.wb) ||
    params.get(KEYS.view) === 'workbench'
  );
}

function isViewMode(value: unknown): value is ViewMode {
  return value === 'iso' || value === 'workbench' || value === 'micro';
}

function isFlowViewMode(value: unknown): value is FlowViewMode {
  return value === 'path' || value === 'map';
}

function parseLayoutModeParam(value: string | undefined): IsoLayoutMode | undefined {
  if (!value) return undefined;
  const norm = value.trim().toLowerCase();
  if (norm === 'auto' || norm === 'macro' || norm === 'overview' || norm === 'detailed') {
    return norm;
  }
  if (norm === 'l1') return 'macro';
  if (norm === 'l2') return 'overview';
  if (norm === 'l3') return 'detailed';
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
    out.viewMode = 'iso';
    out.flowViewMode = view;
  } else if (isViewMode(view)) {
    out.viewMode = view;
  }
  const wb = str(KEYS.wb);
  if (wb !== undefined) {
    out.activeWorkbenchId = wb;
    if (out.viewMode === undefined) {
      out.viewMode = 'workbench';
    }
  }
  const theme = str(KEYS.theme);
  if (isThemeMode(theme)) out.theme = theme;

  const stack = str(KEYS.stack);
  if (stack !== undefined) out.stack = stack;
  const sm = parseStackDisplayModeParam(str(KEYS.sm));
  if (sm !== undefined) out.stackDisplayMode = sm;

  return out;
}

type SerializableSlice = Pick<
  AtlasState,
  | 'zoomEntityId'
  | 'layoutMode'
  | 'selectedEntityId'
  | 'selectedBusId'
  | 'activeFlowId'
  | 'compareFlowId'
  | 'compareEnabled'
  | 'triggerPath'
  | 'stepIndex'
  | 'viewMode'
  | 'activeWorkbenchId'
  | 'flowViewMode'
  | 'theme'
  | 'stackConfigurator'
  | 'stackMode'
  | 'stackDisplayMode'
  | 'stackSelection'
>;

export function serializeState(state: SerializableSlice): string {
  const params = new URLSearchParams();
  if (state.zoomEntityId) params.set(KEYS.zoom, state.zoomEntityId);
  if (state.layoutMode && state.layoutMode !== 'auto') {
    params.set(KEYS.lvl, state.layoutMode);
  }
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
  if (state.viewMode !== 'iso') {
    params.set(KEYS.view, state.viewMode);
    if (state.viewMode === 'workbench' && state.activeWorkbenchId) {
      params.set(KEYS.wb, state.activeWorkbenchId);
    }
  } else if (state.activeFlowId) {
    params.set(KEYS.view, state.flowViewMode);
  }
  if (state.stackMode === 'custom' && state.stackConfigurator) {
    const code = encodeStackSelection(state.stackConfigurator, state.stackSelection);
    params.set(KEYS.stack, code);
    params.set(
      KEYS.sm,
      state.stackDisplayMode === 'hide-bypassed' ? 'hide' : 'dim',
    );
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
        const nextMode: CustomStackDisplayMode =
          url.stackDisplayMode === 'hide-bypassed' ? 'hide-bypassed' : 'dim-bypassed';
        store.setState({
          stackMode: 'custom',
          stackSelection: decoded,
          stackDisplayMode: nextMode,
          lastCustomDisplayMode: nextMode,
          stackAutoAdjustedNotices: [],
          stackPreview: null,
        });
      } else {
        // Legacy or unrecognized stack token: degrade gracefully to Full Atlas
        store.setState({
          stackMode: 'atlas',
          stackDisplayMode: 'all',
          stackSelection: {},
          stackAutoAdjustedNotices: [],
          stackPreview: null,
        });
      }
    } else if (store.getState().stackMode !== 'atlas') {
      store.setState({
        stackMode: 'atlas',
        stackDisplayMode: 'all',
        stackPreview: null,
      });
    }
  }

  const flow = url.activeFlowId ? flows.find((f) => f.id === url.activeFlowId) : undefined;
  const state = store.getState();

  if (flow) {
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
  } else if (state.activeFlowId) {
    state.exitFlow();
  }

  // The link's zoom / selection are restored exactly (absent = root / nothing, except Map-mode flow auto-focus).
  // An unknown ID keeps whatever the flow auto-focus chose (or root without a flow).
  const patch: Partial<AtlasState> = {};
  const current = store.getState();
  const isMapFlowAutoView = Boolean(
    flow && current.flowViewMode === 'map' && url.zoomEntityId === undefined && url.layoutMode === undefined,
  );
  if (!isMapFlowAutoView) {
    let zoom: string | null = current.zoomEntityId;
    if (url.zoomEntityId === undefined) zoom = null;
    else if (entityIds.has(url.zoomEntityId ?? '')) zoom = url.zoomEntityId ?? null;
    else if (!flow) zoom = null;
    if (current.zoomEntityId !== zoom) patch.zoomEntityId = zoom;

    const nextLayoutMode: IsoLayoutMode = url.layoutMode ?? 'auto';
    if (current.layoutMode !== nextLayoutMode) {
      patch.layoutMode = nextLayoutMode;
    }
  }

  const selValid = url.selectedEntityId ? entityIds.has(url.selectedEntityId) : false;
  const busValid = url.selectedBusId ? busIds.has(url.selectedBusId) : false;
  if (selValid) {
    patch.selectedEntityId = url.selectedEntityId ?? null;
    patch.selectedBusId = null;
  } else if (busValid) {
    patch.selectedBusId = url.selectedBusId ?? null;
    patch.selectedEntityId = null;
  } else if (!flow || (url.selectedEntityId === undefined && url.selectedBusId === undefined)) {
    if (!flow && current.selectedEntityId !== null) patch.selectedEntityId = null;
    if (current.selectedBusId !== null) patch.selectedBusId = null;
  }

  const view: ViewMode = url.viewMode ?? 'iso';
  if (current.viewMode !== view) patch.viewMode = view;

  const { workbenches } = store.getState();
  if (url.activeWorkbenchId) {
    const matchedWb = workbenches.find((wb) => wb.id === url.activeWorkbenchId);
    if (matchedWb && current.activeWorkbenchId !== matchedWb.id) {
      patch.activeWorkbenchId = matchedWb.id;
    }
  } else if (view === 'workbench' && !current.activeWorkbenchId && workbenches.length > 0) {
    patch.activeWorkbenchId = workbenches[0].id;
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
