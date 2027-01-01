import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { FlowPathCanvas } from './components/flow';
import { IsoCanvas } from './components/iso';
import { StackPipelineCanvas } from './components/pipeline';
import {
  FlowPickerModal,
  GlobalSearchModal,
  InspectorDrawer,
  SpecLensBar,
  StackBuilderPanel,
  StackWelcome,
  StepScrubber,
  TopBar,
} from './components/shell';
import { SpecGlossaryProvider } from './components/shell/SpecGlossaryContext';
import { APP_NAME, HOME_HREF, HOME_LABEL } from './config/app';
import {
  buildSpecCatalog,
  getVisibleEntityIdsForView,
} from './lib/specTrace';
import {
  resolveActiveStackProfile,
  type ResolvedStackProfile,
} from './lib/stackConfigurator';
import { serializeState } from './lib/urlState';
import { loadAtlasRegistry } from './registry/loader';
import type { AtlasDataset, StackDisplayMode } from './schema/atlas';
import {
  computeCompareHighlight,
  getMutatedEntityIdsForStep,
  getVisibleStepIndices,
  useAtlasStore,
} from './store/atlasStore';

// Heavy secondary view: loaded on demand the first time the user opens it.
const MicroWorkspace = lazy(() =>
  import('./components/micro/MicroWorkspace').then((m) => ({
    default: m.MicroWorkspace,
  })),
);

function ViewLoading({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-full w-full items-center justify-center text-xs text-slate-500 dark:text-slate-400"
    >
      <span className="inline-flex items-center gap-2">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600 dark:border-slate-600 dark:border-t-blue-400" />
        {label}
      </span>
    </div>
  );
}

const EMPTY_IDS: string[] = [];
const BASE_PLAYBACK_INTERVAL_MS = 2400;

export function App() {
  const entities = useAtlasStore((s) => s.entities);
  const buses = useAtlasStore((s) => s.buses);
  const flows = useAtlasStore((s) => s.flows);
  const validation = useAtlasStore((s) => s.validation);

  const zoomEntityId = useAtlasStore((s) => s.zoomEntityId);
  const layoutMode = useAtlasStore((s) => s.layoutMode);
  const selectedEntityId = useAtlasStore((s) => s.selectedEntityId);
  const selectedBusId = useAtlasStore((s) => s.selectedBusId);

  const navHistory = useAtlasStore((s) => s.navHistory);
  const navHistoryIndex = useAtlasStore((s) => s.navHistoryIndex);
  const showLegend = useAtlasStore((s) => s.showLegend);
  const fitAllNonce = useAtlasStore((s) => s.fitAllNonce);

  const activeFlowId = useAtlasStore((s) => s.activeFlowId);
  const compareFlowId = useAtlasStore((s) => s.compareFlowId);
  const compareEnabled = useAtlasStore((s) => s.compareEnabled);
  const triggerPath = useAtlasStore((s) => s.triggerPath);
  const paramValues = useAtlasStore((s) => s.paramValues);
  const stepIndex = useAtlasStore((s) => s.stepIndex);
  const isPlaying = useAtlasStore((s) => s.isPlaying);
  const playbackSpeed = useAtlasStore((s) => s.playbackSpeed);
  const flowViewMode = useAtlasStore((s) => s.flowViewMode);
  const flowContextMode = useAtlasStore((s) => s.flowContextMode);
  const hideInactiveFlowWires = useAtlasStore((s) => s.hideInactiveFlowWires);
  const flowAutoFramePaused = useAtlasStore((s) => s.flowAutoFramePaused);
  const recenterFlowNonce = useAtlasStore((s) => s.recenterFlowNonce);

  const activePlanes = useAtlasStore((s) => s.activePlanes);
  const viewMode = useAtlasStore((s) => s.viewMode);
  const theme = useAtlasStore((s) => s.theme);
  const expandedPipelineStageIds = useAtlasStore(
    (s) => s.expandedPipelineStageIds,
  );
  const expandedIsoZoneIds = useAtlasStore((s) => s.expandedIsoZoneIds);

  const explodeFactor = useAtlasStore((s) => s.explodeFactor);
  const showSpecLayers = useAtlasStore((s) => s.showSpecLayers);
  const showSpecGovernanceLinks = useAtlasStore((s) => s.showSpecGovernanceLinks);
  const showHeatsink = useAtlasStore((s) => s.showHeatsink);
  const xrayMode = useAtlasStore((s) => s.xrayMode);
  const showCalloutLabels = useAtlasStore((s) => s.showCalloutLabels);
  const showCadSprites = useAtlasStore((s) => s.showCadSprites);
  const livePacketsActive = useAtlasStore((s) => s.livePacketsActive);
  const cadViewPreset = useAtlasStore((s) => s.cadViewPreset);
  const cameraFocusRegionId = useAtlasStore((s) => s.cameraFocusRegionId);
  const cameraFocusNonce = useAtlasStore((s) => s.cameraFocusNonce);

  const activeSpecLensId = useAtlasStore((s) => s.activeSpecLensId);
  const hoverSpecLensId = useAtlasStore((s) => s.hoverSpecLensId);
  const hoverMatrixEntityId = useAtlasStore((s) => s.hoverMatrixEntityId);
  const showSpecDots = useAtlasStore((s) => s.showSpecDots);
  const showSpecBar = useAtlasStore((s) => s.showSpecBar);
  const inspectorTab = useAtlasStore((s) => s.inspectorTab);
  const zoomToFocusNonce = useAtlasStore((s) => s.zoomToFocusNonce);

  const searchOpen = useAtlasStore((s) => s.searchOpen);
  const flowPickerOpen = useAtlasStore((s) => s.flowPickerOpen);
  const comparePickerOpen = useAtlasStore((s) => s.comparePickerOpen);
  const inspectorOpen = useAtlasStore((s) => s.inspectorOpen);

  const stackConfigurator = useAtlasStore((s) => s.stackConfigurator);
  const stackDisplayMode = useAtlasStore((s) => s.stackDisplayMode);
  const stackSelection = useAtlasStore((s) => s.stackSelection);
  const stackAutoAdjustedNotices = useAtlasStore(
    (s) => s.stackAutoAdjustedNotices,
  );
  const stackSetupGateOpen = useAtlasStore((s) => s.stackSetupGateOpen);
  const stackBuilderOpen = useAtlasStore((s) => s.stackBuilderOpen);
  const stackBuilderLayerId = useAtlasStore((s) => s.stackBuilderLayerId);
  const stackPreview = useAtlasStore((s) => s.stackPreview);
  const savedStacks = useAtlasStore((s) => s.savedStacks);

  const setZoomEntityId = useAtlasStore((s) => s.setZoomEntityId);
  const setLayoutMode = useAtlasStore((s) => s.setLayoutMode);
  const setLayoutLevel = useAtlasStore((s) => s.setLayoutLevel);
  const locateEntityOnCanvas = useAtlasStore((s) => s.locateEntityOnCanvas);
  const showEntityInMap = useAtlasStore((s) => s.showEntityInMap);
  const zoomOut = useAtlasStore((s) => s.zoomOut);
  const selectEntity = useAtlasStore((s) => s.selectEntity);
  const selectBus = useAtlasStore((s) => s.selectBus);
  const selectFromSearch = useAtlasStore((s) => s.selectFromSearch);
  const goBack = useAtlasStore((s) => s.goBack);
  const goForward = useAtlasStore((s) => s.goForward);
  const setShowLegend = useAtlasStore((s) => s.setShowLegend);
  const toggleLegend = useAtlasStore((s) => s.toggleLegend);
  const togglePipelineStage = useAtlasStore((s) => s.togglePipelineStage);
  const expandAllPipelineStages = useAtlasStore(
    (s) => s.expandAllPipelineStages,
  );
  const collapseAllPipelineStages = useAtlasStore(
    (s) => s.collapseAllPipelineStages,
  );
  const toggleIsoZone = useAtlasStore((s) => s.toggleIsoZone);
  const expandAllIsoZones = useAtlasStore((s) => s.expandAllIsoZones);
  const collapseAllIsoZones = useAtlasStore((s) => s.collapseAllIsoZones);
  const openStageInIso = useAtlasStore((s) => s.openStageInIso);

  const selectFlow = useAtlasStore((s) => s.selectFlow);
  const exitFlow = useAtlasStore((s) => s.exitFlow);
  const setCompareFlowId = useAtlasStore((s) => s.setCompareFlowId);
  const toggleCompare = useAtlasStore((s) => s.toggleCompare);

  const setTriggerPath = useAtlasStore((s) => s.setTriggerPath);
  const setParamValue = useAtlasStore((s) => s.setParamValue);
  const setStepIndex = useAtlasStore((s) => s.setStepIndex);
  const jumpToStep = useAtlasStore((s) => s.jumpToStep);
  const nextStep = useAtlasStore((s) => s.nextStep);
  const prevStep = useAtlasStore((s) => s.prevStep);
  const togglePlay = useAtlasStore((s) => s.togglePlay);
  const setPlaybackSpeed = useAtlasStore((s) => s.setPlaybackSpeed);
  const setFlowViewMode = useAtlasStore((s) => s.setFlowViewMode);
  const setFlowContextMode = useAtlasStore((s) => s.setFlowContextMode);
  const setHideInactiveFlowWires = useAtlasStore(
    (s) => s.setHideInactiveFlowWires,
  );
  const setFlowAutoFramePaused = useAtlasStore((s) => s.setFlowAutoFramePaused);
  const triggerRecenterFlow = useAtlasStore((s) => s.triggerRecenterFlow);

  const togglePlane = useAtlasStore((s) => s.togglePlane);
  const setViewMode = useAtlasStore((s) => s.setViewMode);
  const toggleTheme = useAtlasStore((s) => s.toggleTheme);

  const setExplodeFactor = useAtlasStore((s) => s.setExplodeFactor);
  const toggleExplode = useAtlasStore((s) => s.toggleExplode);
  const setShowSpecLayers = useAtlasStore((s) => s.setShowSpecLayers);
  const setShowSpecGovernanceLinks = useAtlasStore(
    (s) => s.setShowSpecGovernanceLinks,
  );
  const toggleSpecGovernanceLinks = useAtlasStore(
    (s) => s.toggleSpecGovernanceLinks,
  );
  const setShowHeatsink = useAtlasStore((s) => s.setShowHeatsink);
  const setXrayMode = useAtlasStore((s) => s.setXrayMode);
  const setShowCalloutLabels = useAtlasStore((s) => s.setShowCalloutLabels);
  const setShowCadSprites = useAtlasStore((s) => s.setShowCadSprites);
  const setLivePacketsActive = useAtlasStore((s) => s.setLivePacketsActive);
  const setCadViewPreset = useAtlasStore((s) => s.setCadViewPreset);
  const focusCameraOnRegion = useAtlasStore((s) => s.focusCameraOnRegion);
  const resetCadView = useAtlasStore((s) => s.resetCadView);

  const setActiveSpecLensId = useAtlasStore((s) => s.setActiveSpecLensId);
  const setHoverSpecLensId = useAtlasStore((s) => s.setHoverSpecLensId);
  const setHoverMatrixEntityId = useAtlasStore((s) => s.setHoverMatrixEntityId);
  const setShowSpecDots = useAtlasStore((s) => s.setShowSpecDots);
  const setShowSpecBar = useAtlasStore((s) => s.setShowSpecBar);
  const setInspectorTab = useAtlasStore((s) => s.setInspectorTab);
  const triggerZoomToSelection = useAtlasStore((s) => s.triggerZoomToSelection);
  const clearTraceAndLens = useAtlasStore((s) => s.clearTraceAndLens);

  const setSearchOpen = useAtlasStore((s) => s.setSearchOpen);
  const setFlowPickerOpen = useAtlasStore((s) => s.setFlowPickerOpen);
  const setComparePickerOpen = useAtlasStore((s) => s.setComparePickerOpen);
  const setInspectorOpen = useAtlasStore((s) => s.setInspectorOpen);

  const openSetupGate = useAtlasStore((s) => s.openSetupGate);
  const confirmSetupAndShowLayout = useAtlasStore(
    (s) => s.confirmSetupAndShowLayout,
  );
  const openBuilder = useAtlasStore((s) => s.openBuilder);
  const closeBuilder = useAtlasStore((s) => s.closeBuilder);
  const setBuilderLayerId = useAtlasStore((s) => s.setBuilderLayerId);
  const selectOption = useAtlasStore((s) => s.selectOption);
  const clearLayer = useAtlasStore((s) => s.clearLayer);
  const clearAll = useAtlasStore((s) => s.clearAll);
  const dismissAutoAdjustedNotices = useAtlasStore(
    (s) => s.dismissAutoAdjustedNotices,
  );
  const setPreview = useAtlasStore((s) => s.setPreview);
  const setStackDisplayMode = useAtlasStore((s) => s.setStackDisplayMode);
  const saveStack = useAtlasStore((s) => s.saveStack);
  const loadSavedStack = useAtlasStore((s) => s.loadSavedStack);
  const renameSavedStack = useAtlasStore((s) => s.renameSavedStack);
  const deleteSavedStack = useAtlasStore((s) => s.deleteSavedStack);

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 768px)').matches
      : true,
  );
  const [openFtlLabNonce, setOpenFtlLabNonce] = useState<number>(0);
  const handleOpenFtlLab = useCallback(() => {
    setViewMode('pipeline');
    setOpenFtlLabNonce((n) => n + 1);
  }, [setViewMode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktopViewport(e.matches);
    setIsDesktopViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const canGoBack = navHistoryIndex > 0;
  const canGoForward = navHistoryIndex < navHistory.length - 1;

  const specCatalog = useMemo(
    () => buildSpecCatalog(entities, buses),
    [entities, buses],
  );

  const registryGlossary = useMemo(
    () => loadAtlasRegistry().glossary ?? [],
    [],
  );

  const glossaryDataset = useMemo<AtlasDataset>(
    () => ({
      entities,
      buses,
      flows,
      glossary: registryGlossary,
      ...(stackConfigurator ? { stackConfigurator } : {}),
    }),
    [entities, buses, flows, registryGlossary, stackConfigurator],
  );

  const resolvedStack = useMemo<ResolvedStackProfile | null>(() => {
    if (!stackConfigurator) return null;
    return resolveActiveStackProfile(
      glossaryDataset,
      stackConfigurator,
      stackSelection,
      stackDisplayMode,
    );
  }, [glossaryDataset, stackConfigurator, stackSelection, stackDisplayMode]);

  const leftPanelWidth =
    stackConfigurator &&
    stackBuilderOpen &&
    !stackSetupGateOpen &&
    isDesktopViewport
      ? 390
      : 0;

  const handleToggleStackBuilder = useCallback(() => {
    const state = useAtlasStore.getState();
    if (state.stackBuilderOpen) {
      state.closeBuilder();
    } else {
      state.openBuilder();
    }
  }, []);

  const handleToggleSpecBar = useCallback(() => {
    const state = useAtlasStore.getState();
    if (state.viewMode === 'micro') {
      state.setViewMode('iso');
      state.setShowSpecBar(true);
    } else {
      state.toggleSpecBar();
    }
  }, []);

  const handlePipelineBadgeClick = useCallback(() => {
    const state = useAtlasStore.getState();
    if (state.activeFlowId) {
      state.exitFlow();
    }
    state.triggerFitAll();
  }, []);

  const handleToggleInspector = useCallback(() => {
    const state = useAtlasStore.getState();
    state.setInspectorOpen(!state.inspectorOpen);
  }, []);

  const handleLoadSavedStackFromWelcome = useCallback(
    (id: string) => {
      loadSavedStack(id);
      confirmSetupAndShowLayout();
    },
    [loadSavedStack, confirmSetupAndShowLayout],
  );

  const buildShareUrl = useCallback(
    (stackCode: string, mode: StackDisplayMode) => {
      const state = useAtlasStore.getState();
      const params = new URLSearchParams(
        serializeState({
          ...state,
          stackSetupGateOpen: false,
          stackDisplayMode: mode,
        }),
      );
      params.set('stack', stackCode);
      if (mode === 'dim-bypassed') {
        params.set('sm', 'dim');
      } else {
        params.delete('sm');
      }
      if (typeof window === 'undefined') return `#${params.toString()}`;
      const { origin, pathname, search } = window.location;
      return `${origin}${pathname}${search}#${params.toString()}`;
    },
    [],
  );

  const handleGlossaryNavigateToEntity = useCallback(
    (entityId: string) => {
      const state = useAtlasStore.getState();
      if (state.viewMode === 'pipeline') {
        if (state.activeFlowId && state.flowViewMode === 'path') {
          state.setFlowViewMode('map');
        }
        state.selectFromSearch('entity', entityId, null);
        return;
      }
      locateEntityOnCanvas(entityId);
    },
    [locateEntityOnCanvas],
  );

  const handleShowEntityInMap = useCallback(
    (entityId: string) => {
      const state = useAtlasStore.getState();
      if (state.viewMode === 'pipeline') {
        state.setFlowViewMode('map');
        state.selectFromSearch('entity', entityId, null);
        return;
      }
      showEntityInMap(entityId);
    },
    [showEntityInMap],
  );

  const handleInspectorDrillDown = useCallback(
    (entityId: string) => {
      const state = useAtlasStore.getState();
      if (state.viewMode === 'pipeline') {
        state.openStageInIso(entityId);
        return;
      }
      focusCameraOnRegion(entityId);
    },
    [focusCameraOnRegion],
  );

  const activeFlow = useMemo(
    () => flows.find((f) => f.id === activeFlowId) ?? null,
    [flows, activeFlowId],
  );

  const compareFlow = useMemo(
    () => flows.find((f) => f.id === compareFlowId) ?? null,
    [flows, compareFlowId],
  );

  const currentStep = useMemo(() => {
    if (!activeFlow || activeFlow.steps.length === 0) return null;
    const clamped = Math.max(
      0,
      Math.min(stepIndex, activeFlow.steps.length - 1),
    );
    return activeFlow.steps[clamped] ?? null;
  }, [activeFlow, stepIndex]);

  const visibleStepIndices = useMemo(
    () => getVisibleStepIndices(activeFlow, triggerPath, paramValues),
    [activeFlow, triggerPath, paramValues],
  );

  const handleQuickStartLiveFlow = useCallback(
    (flowId: string) => {
      selectFlow(flowId);
      useAtlasStore.getState().setIsPlaying(true);
    },
    [selectFlow],
  );

  const handleManualPanPause = useCallback(() => {
    setFlowAutoFramePaused(true);
  }, [setFlowAutoFramePaused]);

  const handleFollowPeerEntity = useCallback((entityId: string) => {
    const state = useAtlasStore.getState();
    if (state.viewMode === 'pipeline') {
      if (state.activeFlowId && state.flowViewMode === 'path') {
        state.setFlowViewMode('map');
      }
      state.selectFromSearch('entity', entityId, null);
      return;
    }
    if (state.activeFlowId && state.flowViewMode === 'path') {
      state.locateEntityOnCanvas(entityId);
      return;
    }
    const visibleIds = getVisibleEntityIdsForView(
      state.entities,
      state.zoomEntityId,
      state.layoutMode,
    );
    if (visibleIds.has(entityId)) {
      state.selectEntity(entityId);
      state.triggerZoomToSelection();
    } else {
      state.locateEntityOnCanvas(entityId);
    }
  }, []);

  const mutatedEntityIds = useMemo(
    () => getMutatedEntityIdsForStep(currentStep),
    [currentStep],
  );

  const compareHighlight = useMemo(() => {
    if (!compareEnabled || !activeFlow || !compareFlow) return null;
    return computeCompareHighlight(
      activeFlow,
      compareFlow,
      triggerPath,
      paramValues,
    );
  }, [compareEnabled, activeFlow, compareFlow, triggerPath, paramValues]);

  // Playback interval scaled by playbackSpeed
  useEffect(() => {
    if (!isPlaying || !activeFlow) return;
    const intervalMs = Math.max(
      300,
      Math.round(BASE_PLAYBACK_INTERVAL_MS / playbackSpeed),
    );
    const timer = window.setInterval(() => {
      useAtlasStore.getState().nextStep();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeFlow, playbackSpeed]);

  // Global keyboard shortcuts (Space play/pause, ArrowLeft/ArrowRight step, Escape modals/exit)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const state = useAtlasStore.getState();

      // Keep the custom setup wizard calm and focused until the user confirms their setup
      if (state.stackSetupGateOpen) {
        return;
      }

      if (e.key === 'Escape') {
        if (state.searchOpen) {
          state.setSearchOpen(false);
          return;
        }
        if (state.comparePickerOpen) {
          state.setComparePickerOpen(false);
          return;
        }
        if (state.flowPickerOpen) {
          state.setFlowPickerOpen(false);
          return;
        }
        if (state.stackBuilderOpen) {
          state.closeBuilder();
          return;
        }
        if (state.activeFlowId) {
          e.preventDefault();
          state.exitFlow();
          return;
        }
        if (state.activeSpecLensId) {
          state.setActiveSpecLensId(null);
          return;
        }
        if (state.selectedEntityId || state.selectedBusId) {
          state.selectEntity(null);
          state.selectBus(null);
          return;
        }
        if (state.cameraFocusRegionId !== null) {
          state.focusCameraOnRegion(null);
          return;
        }
        if (state.zoomEntityId !== null) {
          state.zoomOut();
        }
        return;
      }

      if (isTyping) return;

      if (
        state.searchOpen ||
        state.flowPickerOpen ||
        state.comparePickerOpen
      ) {
        return;
      }

      // Browser-style Back / Forward navigation (Alt+ArrowLeft / Alt+ArrowRight)
      if (e.altKey && !e.metaKey && !e.ctrlKey) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          state.goBack();
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          state.goForward();
          return;
        }
        return;
      }

      if (e.metaKey || e.ctrlKey) return;

      // Full app-wide reset view shortcut (R)
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        state.resetCadView();
        return;
      }

      // Canvas navigation & legend shortcuts (0, L in Pipeline & Iso; F in Iso)
      if (state.viewMode === 'iso' || state.viewMode === 'pipeline') {
        if (state.viewMode === 'iso' && (e.key === 'f' || e.key === 'F')) {
          e.preventDefault();
          state.triggerZoomToSelection();
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          state.triggerFitAll();
          return;
        }
        if (e.key === 'l' || e.key === 'L') {
          e.preventDefault();
          state.toggleLegend();
          return;
        }
      }

      if (!state.activeFlowId) return;

      if (e.code === 'Space') {
        if (
          target &&
          (target.tagName === 'BUTTON' ||
            target.tagName === 'A' ||
            target.getAttribute('role') === 'button')
        ) {
          return;
        }
        e.preventDefault();
        state.togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        state.prevStep();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        state.nextStep();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <SpecGlossaryProvider
      dataset={glossaryDataset}
      theme={theme}
      onNavigateToEntity={handleGlossaryNavigateToEntity}
    >
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-ink">
        {/* Top Toolbar */}
        <TopBar
          title={APP_NAME}
          homeHref={HOME_HREF}
          homeLabel={HOME_LABEL}
          entities={entities}
          flows={flows}
          zoomEntityId={zoomEntityId}
          onZoomChange={setZoomEntityId}
          onPipelineBadgeClick={handlePipelineBadgeClick}
          activeFlowId={activeFlowId}
          compareFlowId={compareFlowId}
          compareEnabled={compareEnabled}
          onOpenFlowPicker={() => setFlowPickerOpen(true)}
          onToggleCompare={toggleCompare}
          onOpenComparePicker={() => setComparePickerOpen(true)}
          onSelectCompareFlow={setCompareFlowId}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenSearch={() => setSearchOpen(true)}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          onGoBack={goBack}
          onGoForward={goForward}
          hasStackConfigurator={Boolean(stackConfigurator)}
          stackDecidedCount={resolvedStack?.decidedCount ?? 0}
          stackTotalLayers={
            resolvedStack?.totalLayers ?? stackConfigurator?.layers.length ?? 0
          }
          stackBuilderOpen={stackBuilderOpen}
          hasStackConflicts={stackAutoAdjustedNotices.length > 0}
          onOpenStackBuilder={handleToggleStackBuilder}
          stackDisplayMode={stackDisplayMode}
          onSetStackDisplayMode={setStackDisplayMode}
          showSpecGovernanceLinks={showSpecGovernanceLinks}
          onToggleSpecGovernanceLinks={toggleSpecGovernanceLinks}
          showLegend={showLegend}
          onToggleLegend={toggleLegend}
          showSpecBar={showSpecBar}
          activeSpecLensId={activeSpecLensId}
          onToggleSpecBar={handleToggleSpecBar}
          inspectorOpen={inspectorOpen}
          onToggleInspector={handleToggleInspector}
        />

        {/* Spec Lens Bar (hidden by default; shown when toggled via View menu or active spec deep-link) */}
        {(viewMode === 'pipeline' || viewMode === 'iso') &&
          showSpecBar &&
          !stackSetupGateOpen &&
          !(activeFlow && flowViewMode === 'path') && (
            <SpecLensBar
              specCatalog={specCatalog}
              activeSpecLensId={activeSpecLensId}
              hoverSpecLensId={hoverSpecLensId}
              hasActiveTraceOrSelection={Boolean(
                activeSpecLensId || selectedEntityId || selectedBusId,
              )}
              onSelectSpecLens={setActiveSpecLensId}
              onHoverSpecLens={setHoverSpecLensId}
              onReset={clearTraceAndLens}
              onClose={() => setShowSpecBar(false)}
            />
          )}

        {/* Validation Warning Banner (if dynamic registry ever reports schema issues) */}
        {!validation.ok && (
          <div
            role="alert"
            className="flex items-center gap-2 border-b border-amber-500/40 bg-amber-50 px-4 py-1.5 text-xs text-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="truncate font-mono">
              Registry validation reported {validation.errors.length} issue(s):{' '}
              {validation.errors[0]}
            </span>
          </div>
        )}

        {/* Middle Workspace Split: Main Canvas/Micro + Optional Right Inspector */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          <main className="relative min-h-0 flex-1 overflow-hidden">
            {stackSetupGateOpen ? (
              /* Calm studio/blueprint canvas backdrop behind the Custom Setup Wizard (no competing HUD pills) */
              <div
                aria-hidden="true"
                data-setup-gate-backdrop="true"
                className="h-full w-full bg-slate-50 dark:bg-[#0B1120]"
                style={{
                  backgroundImage:
                    theme === 'dark'
                      ? 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)'
                      : 'radial-gradient(rgba(15, 23, 42, 0.08) 1px, transparent 1px)',
                  backgroundSize: '24px 24px',
                }}
              />
            ) : viewMode === 'micro' ? (
              <Suspense fallback={<ViewLoading label="Loading micro view…" />}>
                <MicroWorkspace
                  entities={entities}
                  selectedEntityId={selectedEntityId}
                  activeFlow={activeFlow}
                  stepIndex={stepIndex}
                  activeTriggerPath={triggerPath}
                  paramValues={paramValues}
                  onParamChange={setParamValue}
                  onSelectEntity={selectEntity}
                  onSwitchToIso={() => setViewMode('iso')}
                />
              </Suspense>
            ) : activeFlow && flowViewMode === 'path' ? (
              <FlowPathCanvas
                entities={entities}
                buses={buses}
                flow={activeFlow}
                activeStep={currentStep}
                stepIndex={stepIndex}
                triggerPath={triggerPath}
                paramValues={paramValues}
                selectedEntityId={selectedEntityId}
                selectedLinkId={selectedBusId}
                mutatedEntityIds={mutatedEntityIds}
                theme={theme}
                livePacketsActive={livePacketsActive}
                showLegend={showLegend}
                flowAutoFramePaused={flowAutoFramePaused}
                recenterFlowNonce={recenterFlowNonce}
                fitAllNonce={fitAllNonce}
                zoomToFocusNonce={zoomToFocusNonce}
                onSetShowLegend={setShowLegend}
                onSelectEntity={selectEntity}
                onSelectLink={selectBus}
                onShowInMap={handleShowEntityInMap}
                onManualPanPause={handleManualPanPause}
                onResetCadView={resetCadView}
              />
            ) : viewMode === 'pipeline' ? (
              <StackPipelineCanvas
                dataset={glossaryDataset}
                stackProfile={resolvedStack}
                stackDisplayMode={stackDisplayMode}
                stackConfigurator={stackConfigurator}
                stackPreview={stackPreview}
                expandedStageIds={expandedPipelineStageIds}
                activePlanes={activePlanes}
                selectedEntityId={selectedEntityId}
                selectedLinkId={selectedBusId}
                activeFlow={activeFlow}
                activeStep={currentStep}
                mutatedEntityIds={mutatedEntityIds}
                activeSpecLensId={activeSpecLensId}
                specCatalog={specCatalog}
                showLegend={showLegend}
                livePacketsActive={livePacketsActive}
                showSpecGovernanceLinks={showSpecGovernanceLinks}
                cameraFocusRegionId={cameraFocusRegionId}
                cameraFocusNonce={cameraFocusNonce}
                theme={theme}
                leftPanelWidth={leftPanelWidth}
                fitAllNonce={fitAllNonce}
                openFtlLabNonce={openFtlLabNonce}
                onToggleStage={togglePipelineStage}
                onExpandAllStages={expandAllPipelineStages}
                onCollapseAllStages={collapseAllPipelineStages}
                onSelectEntity={selectEntity}
                onSelectLink={selectBus}
                onOpenStageInIso={openStageInIso}
                onOpenStackBuilder={openBuilder}
                onSetShowLegend={setShowLegend}
                onTogglePlane={togglePlane}
                onSetShowSpecGovernanceLinks={setShowSpecGovernanceLinks}
                onFocusRegion={focusCameraOnRegion}
                onResetView={resetCadView}
              />
            ) : (
              <IsoCanvas
                entities={entities}
                buses={buses}
                flows={flows}
                activePlanes={activePlanes}
                zoomEntityId={zoomEntityId}
                layoutMode={layoutMode}
                selectedEntityId={selectedEntityId}
                selectedLinkId={selectedBusId}
                activeFlow={activeFlow}
                activeStep={currentStep}
                activeStepIndex={stepIndex}
                visibleStepIndices={visibleStepIndices}
                focusEntityId={currentStep?.focusEntityId ?? null}
                activeEntityIds={currentStep?.activeEntityIds ?? EMPTY_IDS}
                activeLinkIds={currentStep?.activeLinkIds ?? EMPTY_IDS}
                mutatedEntityIds={mutatedEntityIds}
                compareHighlight={compareHighlight}
                theme={theme}
                explodeFactor={explodeFactor}
                showSpecLayers={showSpecLayers}
                showSpecGovernanceLinks={showSpecGovernanceLinks}
                onSetShowSpecGovernanceLinks={setShowSpecGovernanceLinks}
                showHeatsink={showHeatsink}
                xrayMode={xrayMode}
                showCalloutLabels={showCalloutLabels}
                showCadSprites={showCadSprites}
                livePacketsActive={livePacketsActive}
                cadViewPreset={cadViewPreset}
                cameraFocusRegionId={cameraFocusRegionId}
                cameraFocusNonce={cameraFocusNonce}
                onFocusRegion={focusCameraOnRegion}
                expandedIsoZoneIds={expandedIsoZoneIds}
                onToggleIsoZone={toggleIsoZone}
                onExpandAllIsoZones={expandAllIsoZones}
                onCollapseAllIsoZones={collapseAllIsoZones}
                onSelectEntity={selectEntity}
                onSelectLink={selectBus}
                onDrillDown={setZoomEntityId}
                onZoomOut={zoomOut}
                onSelectLevel={setLayoutLevel}
                onLayoutModeChange={setLayoutMode}
                onNavigateToZoom={setZoomEntityId}
                onTogglePlane={togglePlane}
                onExplodeFactorChange={setExplodeFactor}
                onToggleExplode={toggleExplode}
                onShowSpecLayersChange={setShowSpecLayers}
                onShowHeatsinkChange={setShowHeatsink}
                onXrayModeChange={setXrayMode}
                onShowCalloutLabelsChange={setShowCalloutLabels}
                onShowCadSpritesChange={setShowCadSprites}
                onLivePacketsActiveChange={setLivePacketsActive}
                onCadViewPresetChange={setCadViewPreset}
                onResetCadView={resetCadView}
                onOpenFtlLab={handleOpenFtlLab}
                onStartFlow={handleQuickStartLiveFlow}
                onLocateEntity={locateEntityOnCanvas}
                specCatalog={specCatalog}
                activeSpecLensId={activeSpecLensId}
                hoverSpecLensId={hoverSpecLensId}
                hoverMatrixEntityId={hoverMatrixEntityId}
                showSpecDots={showSpecDots}
                zoomToFocusNonce={zoomToFocusNonce}
                fitAllNonce={fitAllNonce}
                flowContextMode={flowContextMode}
                hideInactiveFlowWires={hideInactiveFlowWires}
                flowAutoFramePaused={flowAutoFramePaused}
                recenterFlowNonce={recenterFlowNonce}
                onManualPanPause={handleManualPanPause}
                onRecenterFlow={triggerRecenterFlow}
                showLegend={showLegend}
                onSetShowLegend={setShowLegend}
                canGoBack={canGoBack}
                canGoForward={canGoForward}
                onGoBack={goBack}
                onGoForward={goForward}
                onSetShowSpecDots={setShowSpecDots}
                onTriggerZoomToSelection={triggerZoomToSelection}
                onSetActiveSpecLensId={setActiveSpecLensId}
                onClearTraceAndLens={clearTraceAndLens}
                stackConfigurator={stackConfigurator}
                stackProfile={resolvedStack}
                stackDisplayMode={stackDisplayMode}
                stackPreview={stackPreview}
                leftPanelWidth={leftPanelWidth}
                onOpenStackBuilder={openBuilder}
                onSetStackDisplayMode={setStackDisplayMode}
                onOpenSetupGate={openSetupGate}
              />
            )}

            {/* Left-Docked Live Setup Editor Panel (0px when closed; Mobile Full-Screen Sheet) */}
            {stackConfigurator && resolvedStack && !stackSetupGateOpen && (
              <StackBuilderPanel
                isOpen={stackBuilderOpen}
                config={stackConfigurator}
                dataset={glossaryDataset}
                displayMode={stackDisplayMode}
                selection={stackSelection}
                profile={resolvedStack}
                activeLayerId={stackBuilderLayerId}
                autoAdjustedNotices={stackAutoAdjustedNotices}
                savedStacks={savedStacks}
                onClose={closeBuilder}
                onSelectLayer={setBuilderLayerId}
                onSelectOption={selectOption}
                onClearLayer={clearLayer}
                onClearAll={clearAll}
                onDismissNotices={dismissAutoAdjustedNotices}
                onSetPreview={setPreview}
                onSetDisplayMode={setStackDisplayMode}
                onSaveStack={saveStack}
                onLoadSavedStack={loadSavedStack}
                onRenameSavedStack={renameSavedStack}
                onDeleteSavedStack={deleteSavedStack}
                buildShareUrl={buildShareUrl}
              />
            )}
          </main>

          {inspectorOpen && !stackSetupGateOpen && (
            <InspectorDrawer
              entities={entities}
              buses={buses}
              flows={flows}
              appTitle={APP_NAME}
              selectedEntityId={selectedEntityId}
              selectedBusId={selectedBusId}
              activeFlow={activeFlow}
              stepIndex={stepIndex}
              activeTriggerPath={triggerPath}
              paramValues={paramValues}
              onParamChange={setParamValue}
              onSelectEntity={selectEntity}
              onSelectBus={selectBus}
              onDrillDown={handleInspectorDrillDown}
              onJumpToStep={jumpToStep}
              onStartFlow={selectFlow}
              onOpenMicroView={() => setViewMode('micro')}
              onClose={() => setInspectorOpen(false)}
              specCatalog={specCatalog}
              zoomEntityId={zoomEntityId}
              layoutMode={layoutMode}
              activeSpecLensId={activeSpecLensId}
              inspectorTab={inspectorTab}
              onInspectorTabChange={setInspectorTab}
              onSelectSpecLens={setActiveSpecLensId}
              onHoverSpecLens={setHoverSpecLensId}
              onHoverMatrixEntity={setHoverMatrixEntityId}
              onFollowPeerEntity={handleFollowPeerEntity}
              stackConfigurator={stackConfigurator}
              stackProfile={resolvedStack}
              stackDisplayMode={stackDisplayMode}
              onOpenStackBuilder={openBuilder}
              onSetStackDisplayMode={setStackDisplayMode}
              onOpenSetupGate={openSetupGate}
            />
          )}
        </div>

        {/* Bottom Dock: StepScrubber when a flow is active */}
        {activeFlow && !stackSetupGateOpen && (
          <div className="shrink-0 border-t border-slate-200/80 bg-canvas/90 pt-1 backdrop-blur-sm dark:border-slate-800/80">
            <StepScrubber
              flow={activeFlow}
              stepIndex={stepIndex}
              isPlaying={isPlaying}
              playbackSpeed={playbackSpeed}
              activeTriggerPath={triggerPath}
              paramValues={paramValues}
              entities={entities}
              buses={buses}
              selectedEntityId={selectedEntityId}
              flowViewMode={flowViewMode}
              flowContextMode={flowContextMode}
              hideInactiveFlowWires={hideInactiveFlowWires}
              flowAutoFramePaused={flowAutoFramePaused}
              onStepChange={setStepIndex}
              onTogglePlay={togglePlay}
              onPrevStep={prevStep}
              onNextStep={nextStep}
              onSpeedChange={setPlaybackSpeed}
              onTriggerPathChange={setTriggerPath}
              onParamChange={setParamValue}
              onSelectEntity={selectEntity}
              onFlowViewModeChange={setFlowViewMode}
              onFlowContextModeChange={setFlowContextMode}
              onHideInactiveFlowWiresChange={setHideInactiveFlowWires}
              onRecenter={triggerRecenterFlow}
              onExitFlow={exitFlow}
            />
          </div>
        )}

        {/* Global Search Modal */}
        <GlobalSearchModal
          isOpen={searchOpen}
          onClose={() => setSearchOpen(false)}
          entities={entities}
          buses={buses}
          flows={flows}
          onSelectEntity={(entityId, suggestedZoomId) =>
            selectFromSearch('entity', entityId, suggestedZoomId)
          }
          onSelectFlow={(flowId) => selectFlow(flowId)}
          onSelectBus={(busId, suggestedZoomId) =>
            selectFromSearch('bus', busId, suggestedZoomId)
          }
        />

        {/* Primary Flow Picker Modal */}
        <FlowPickerModal
          isOpen={flowPickerOpen}
          onClose={() => setFlowPickerOpen(false)}
          flows={flows}
          entities={entities}
          activeFlowId={activeFlowId}
          mode="primary"
          recommendedFlowIds={
            (resolvedStack?.decidedCount ?? 0) >= 1
              ? resolvedStack?.recommendedFlowIds
              : undefined
          }
          onSelectFlow={(flowId) => selectFlow(flowId)}
        />

        {/* Compare Flow B Picker Modal */}
        <FlowPickerModal
          isOpen={comparePickerOpen}
          onClose={() => setComparePickerOpen(false)}
          flows={flows}
          entities={entities}
          activeFlowId={activeFlowId}
          compareFlowId={compareFlowId}
          mode="compare"
          onSelectFlow={(flowId) => setCompareFlowId(flowId)}
        />

        {/* First-Visit Custom Setup Wizard */}
        {stackConfigurator && resolvedStack && (
          <StackWelcome
            isOpen={stackSetupGateOpen}
            config={stackConfigurator}
            selection={stackSelection}
            profile={resolvedStack}
            displayMode={stackDisplayMode}
            autoAdjustedNotices={stackAutoAdjustedNotices}
            savedStacks={savedStacks}
            onSelectOption={selectOption}
            onClearLayer={clearLayer}
            onDismissNotices={dismissAutoAdjustedNotices}
            onSetDisplayMode={setStackDisplayMode}
            onLoadSavedStackAndShow={handleLoadSavedStackFromWelcome}
            onConfirmLayout={() => confirmSetupAndShowLayout()}
          />
        )}
      </div>
    </SpecGlossaryProvider>
  );
}

export default App;
