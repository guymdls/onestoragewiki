import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  computeIsoLayout,
  resolveEffectiveLayoutMode,
  type IsoLayoutEdge,
  type IsoLayoutMode,
  type IsoLayoutNode,
  type IsoLayoutResult,
  type ResolvedIsoLayoutMode,
} from '../../layout/elkIsoLayout';
import type { BusLink, Entity, Flow, FlowStep, PlaneId } from '../../schema/atlas';
import { IsoBlock, type CompareRole } from './IsoBlock';
import { IsoCadControls } from './IsoCadControls';
import { IsoDrilledChassis } from './IsoDrilledChassis';
import { IsoLevelBar } from './IsoLevelBar';
import { IsoLink } from './IsoLink';
import { IsoMinimap } from './IsoMinimap';
import { IsoEdgeBundlePopover, IsoEdgeTooltip, IsoNodeTooltip } from './IsoOverlays';
import { IsoZone } from './IsoZone';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  ISO_COS,
  ISO_SIN,
  computeFloatingPlaneLiftY,
  getMacroNodeCalloutAnchorIso,
  quantizeScale,
} from './isoMath';
import { IsoSvgDefs } from './isoShaders';
import type { CadViewPreset } from '../../store/atlasStore';

export interface CompareHighlight {
  flowAOnlyIds: string[];
  flowBOnlyIds: string[];
  sharedIds: string[];
  flowAOnlyLinks: string[];
  flowBOnlyLinks: string[];
  sharedLinks: string[];
  flowALabel?: string;
  flowBLabel?: string;
}

export interface IsoCanvasProps {
  entities: Entity[];
  buses: BusLink[];
  flows?: Flow[];
  activePlanes: PlaneId[];
  zoomEntityId: string | null;
  selectedEntityId?: string | null;
  selectedLinkId?: string | null;
  activeFlow?: Flow | null;
  activeStep?: FlowStep | null;
  activeStepIndex?: number;
  visibleStepIndices?: number[];
  focusEntityId?: string | null;
  activeEntityIds?: string[];
  activeLinkIds?: string[];
  mutatedEntityIds?: string[];
  compareHighlight?: CompareHighlight | null;
  theme?: 'light' | 'dark';
  /** 3-tier semantic layout strategy (`auto` = L1 macro at Root, L2 overview at Domain, L3 detailed at Deep Silicon). */
  layoutMode?: IsoLayoutMode;
  /** CAD Studio controls (controlled or uncontrolled with sensible defaults). */
  explodeFactor?: number;
  showSpecLayers?: boolean;
  showHeatsink?: boolean;
  xrayMode?: boolean;
  showCalloutLabels?: boolean;
  livePacketsActive?: boolean;
  cadViewPreset?: CadViewPreset;
  onSelectEntity?: (entityId: string | null) => void;
  onSelectLink?: (linkId: string | null) => void;
  onDrillDown?: (entityId: string) => void;
  onZoomOut?: () => void;
  onSelectLevel?: (level: ResolvedIsoLayoutMode) => void;
  onLayoutModeChange?: (mode: IsoLayoutMode) => void;
  onNavigateToZoom?: (
    entityId: string | null,
    options?: { preserveLayoutMode?: boolean },
  ) => void;
  onTogglePlane?: (plane: PlaneId) => void;
  onExplodeFactorChange?: (factor: number) => void;
  onToggleExplode?: () => void;
  onShowSpecLayersChange?: (show: boolean) => void;
  onShowHeatsinkChange?: (show: boolean) => void;
  onXrayModeChange?: (xray: boolean) => void;
  onShowCalloutLabelsChange?: (show: boolean) => void;
  onLivePacketsActiveChange?: (active: boolean) => void;
  onCadViewPresetChange?: (preset: CadViewPreset) => void;
  onResetCadView?: () => void;
  onStartFlow?: (flowId: string) => void;
  onLocateEntity?: (entityId: string) => void;
  className?: string;
}

interface CameraState {
  x: number;
  y: number;
  scale: number;
}

interface BundlePopoverState {
  edgeId: string;
  anchor: { x: number; y: number };
}

const GRID_CELL_WORLD = 44;
const GRID_TILE_W = 2 * GRID_CELL_WORLD * ISO_COS;
const GRID_TILE_H = 2 * GRID_CELL_WORLD * ISO_SIN;

interface Matrix2x2 {
  a: number;
  b: number;
  c: number;
  d: number;
  svgMatrix: string;
}

const VIEW_PRESET_MATRIX: Record<CadViewPreset, Matrix2x2> = {
  isometric: {
    a: 1,
    b: 0,
    c: 0,
    d: 1,
    svgMatrix: '',
  },
  // Exact linear inverse of `isoX = (x - y) * cos30, isoY = (x + y) * sin30`
  'top-down': {
    a: 0.57735027,
    b: -0.57735027,
    c: 1,
    d: 1,
    svgMatrix: 'matrix(0.57735027, -0.57735027, 1, 1, 0, 0)',
  },
  'side-stack': {
    a: 1,
    b: 0,
    c: 0,
    d: 0.62,
    svgMatrix: 'matrix(1, 0, 0, 0.62, 0, 0)',
  },
};

const DEFAULT_EXPLODE_FACTOR = 0.35;

function getFloatingPlaneLiftY(
  node: Pick<IsoLayoutNode, 'isFloatingGlassPlane' | 'elevationTier' | 'floatingLiftPx'>,
  effectiveExplode: number,
  preset: CadViewPreset = 'isometric',
): number {
  if (!node.isFloatingGlassPlane) return 0;
  return computeFloatingPlaneLiftY(
    node.elevationTier,
    node.floatingLiftPx > 0 ? node.floatingLiftPx : undefined,
    effectiveExplode,
    preset,
  );
}

function computeProjectedSceneBounds(
  res: IsoLayoutResult,
  preset: CadViewPreset,
  effectiveExplode: number,
): IsoLayoutResult['bounds'] {
  const hasFloatingPlanes = res.blocks.some((b) => b.isFloatingGlassPlane);
  if (preset === 'isometric' && effectiveExplode <= 0.01 && !hasFloatingPlanes) {
    return res.bounds;
  }
  const m = VIEW_PRESET_MATRIX[preset];
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  const includeIso = (ix: number, iy: number) => {
    const tx = m.a * ix + m.c * iy;
    const ty = m.b * ix + m.d * iy;
    if (tx < minX) minX = tx;
    if (ty < minY) minY = ty;
    if (tx > maxX) maxX = tx;
    if (ty > maxY) maxY = ty;
  };

  // Counter-transformed callout pills stay un-rotated & un-squashed in post-matrix screen space
  const includeScreenPill = (
    ix: number,
    iy: number,
    leftW: number,
    rightW: number,
    topH: number,
    bottomH: number,
  ) => {
    const tx = m.a * ix + m.c * iy;
    const ty = m.b * ix + m.d * iy;
    if (tx - leftW < minX) minX = tx - leftW;
    if (tx + rightW > maxX) maxX = tx + rightW;
    if (ty - topH < minY) minY = ty - topH;
    if (ty + bottomH > maxY) maxY = ty + bottomH;
  };

  for (const n of [...res.zones, ...res.blocks]) {
    const liftY = getFloatingPlaneLiftY(n, effectiveExplode, preset);
    for (const pt of n.isoTopFace) includeIso(pt.x, pt.y + liftY);
    if (preset !== 'top-down') {
      for (const pt of n.isoLeftFace) includeIso(pt.x, pt.y + liftY);
      for (const pt of n.isoRightFace) includeIso(pt.x, pt.y + liftY);
    }
    for (const anchor of n.anchorTargets) {
      includeIso(anchor.centerIso.x, anchor.centerIso.y);
    }
    if (n.isFloatingGlassPlane && n.isoTopFace[0]) {
      const pillAnchor = getMacroNodeCalloutAnchorIso(n.rect, {
        isFloatingGlassPlane: true,
        layerKind: n.layerKind,
      });
      includeScreenPill(pillAnchor.x, pillAnchor.y + liftY, 195, 210, 26, 22);
    } else if (n.isoTopFace[0]) {
      if (n.isMacroAssembly) {
        const frontPill = getMacroNodeCalloutAnchorIso(n.rect, {
          isFloatingGlassPlane: false,
          layerKind: n.layerKind,
        });
        includeScreenPill(frontPill.x, frontPill.y, 138, 138, 22, 26);
      }
      const hasSwOverlay =
        Boolean(n.isMacroAssembly) &&
        n.previewChildren.some(
          (ch) =>
            ch.layerKind === 'software-plane' || ch.visualArchetype === 'software-stack',
        );
      if (hasSwOverlay) {
        const swLift =
          -(46 + effectiveExplode * 42) * (preset === 'side-stack' ? 1.55 : 1);
        includeIso(n.centerIso.x, n.isoTopFace[0].y + swLift - 16);
        includeScreenPill(n.centerIso.x, n.isoTopFace[0].y + swLift, 145, 145, 24, 18);
      } else if (effectiveExplode > 0) {
        includeIso(n.centerIso.x, n.isoTopFace[0].y - effectiveExplode * 52);
      }
    }
  }
  for (const e of res.edges) {
    if (e.isCrossPlaneLink) continue;
    for (const pt of e.pointsIso) includeIso(pt.x, pt.y);
  }
  if (res.chassis) {
    for (const pt of res.chassis.isoTopFace) includeIso(pt.x, pt.y);
    if (preset !== 'top-down') {
      for (const pt of res.chassis.isoLeftFace) includeIso(pt.x, pt.y);
      for (const pt of res.chassis.isoRightFace) includeIso(pt.x, pt.y);
    }
    for (const port of res.chassis.boundaryPorts) {
      const lateral = port.side === 'left' ? -155 : 155;
      includeIso(port.portIso.x + lateral, port.portIso.y);
    }
  }

  if (!Number.isFinite(minX)) {
    return res.bounds;
  }

  const pad = preset === 'top-down' ? 48 : hasFloatingPlanes ? 24 : 30;
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

function detectDocumentTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  const root = document.documentElement;
  if (root.classList.contains('dark') || root.getAttribute('data-theme') === 'dark') {
    return 'dark';
  }
  return 'light';
}

export const IsoCanvas: React.FC<IsoCanvasProps> = ({
  entities,
  buses,
  flows = [],
  activePlanes,
  zoomEntityId,
  selectedEntityId = null,
  selectedLinkId = null,
  activeFlow = null,
  activeStep = null,
  activeStepIndex = 0,
  visibleStepIndices,
  focusEntityId,
  activeEntityIds,
  activeLinkIds,
  mutatedEntityIds,
  compareHighlight = null,
  theme: themeProp,
  layoutMode = 'auto',
  explodeFactor: explodeFactorProp,
  showSpecLayers: showSpecLayersProp,
  showHeatsink: showHeatsinkProp,
  xrayMode: xrayModeProp,
  showCalloutLabels: showCalloutLabelsProp,
  livePacketsActive: livePacketsActiveProp,
  cadViewPreset: cadViewPresetProp,
  onSelectEntity,
  onSelectLink,
  onDrillDown,
  onZoomOut,
  onSelectLevel,
  onLayoutModeChange,
  onNavigateToZoom,
  onTogglePlane,
  onExplodeFactorChange,
  onToggleExplode,
  onShowSpecLayersChange,
  onShowHeatsinkChange,
  onXrayModeChange,
  onShowCalloutLabelsChange,
  onLivePacketsActiveChange,
  onCadViewPresetChange,
  onResetCadView,
  onStartFlow,
  onLocateEntity,
  className = '',
}) => {
  const patternId = useId().replace(/:/g, '-');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 960,
    height: 640,
  });

  const [docTheme, setDocTheme] = useState<'light' | 'dark'>(detectDocumentTheme);
  const theme = themeProp ?? docTheme;
  const palette = CANVAS_PALETTE[theme];

  const [layout, setLayout] = useState<IsoLayoutResult | null>(null);
  const [isLayouting, setIsLayouting] = useState<boolean>(true);
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [hoveredPortId, setHoveredPortId] = useState<string | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [bundlePopover, setBundlePopover] = useState<BundlePopoverState | null>(null);
  const [uncontrolledMode, setUncontrolledMode] = useState<IsoLayoutMode | null>(null);

  // Uncontrolled fallbacks for CAD Studio state when rendered standalone
  const [localExplode, setLocalExplode] = useState<number>(DEFAULT_EXPLODE_FACTOR);
  const [localShowSpecLayers, setLocalShowSpecLayers] = useState<boolean>(true);
  const [localHeatsink, setLocalHeatsink] = useState<boolean>(false);
  const [localXray, setLocalXray] = useState<boolean>(false);
  const [localCallouts, setLocalCallouts] = useState<boolean>(true);
  const [localLivePackets, setLocalLivePackets] = useState<boolean>(true);
  const [localViewPreset, setLocalViewPreset] = useState<CadViewPreset>('isometric');
  const [cadControlsOpen, setCadControlsOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 && !activeFlow : !activeFlow,
  );
  const userToggledCadControlsRef = useRef<boolean>(false);
  const hasActiveFlowRef = useRef<boolean>(Boolean(activeFlow));
  hasActiveFlowRef.current = Boolean(activeFlow);

  // Auto-collapse CAD Studio card whenever a guided flow starts so the left edge of the PCB stays 100% unobstructed
  const prevHasFlowRef = useRef<boolean>(Boolean(activeFlow));
  useEffect(() => {
    const hasFlow = Boolean(activeFlow);
    if (hasFlow !== prevHasFlowRef.current) {
      prevHasFlowRef.current = hasFlow;
      if (hasFlow) {
        setCadControlsOpen(false);
      } else if (!userToggledCadControlsRef.current) {
        setCadControlsOpen(viewport.width >= 720);
      }
    }
  }, [activeFlow, viewport.width]);

  const activeExplodeFactor = explodeFactorProp ?? localExplode;
  const activeShowSpecLayers = showSpecLayersProp ?? localShowSpecLayers;
  const activeShowHeatsink = showHeatsinkProp ?? localHeatsink;
  const activeXrayMode = xrayModeProp ?? localXray;
  const activeShowCalloutLabels = showCalloutLabelsProp ?? localCallouts;
  const activeLivePackets = livePacketsActiveProp ?? localLivePackets;
  const activeViewPreset: CadViewPreset = cadViewPresetProp ?? localViewPreset;

  const effectiveExplodeFactor =
    activeViewPreset === 'top-down'
      ? 0
      : activeViewPreset === 'side-stack'
        ? Math.max(activeExplodeFactor, 0.72)
        : activeExplodeFactor;
  const presetMatrix = VIEW_PRESET_MATRIX[activeViewPreset];

  // Clear local uncontrolled fallback whenever parent changes zoomEntityId or layoutMode prop
  useEffect(() => {
    setUncontrolledMode(null);
  }, [zoomEntityId, layoutMode]);

  const activeLayoutMode: IsoLayoutMode = uncontrolledMode ?? layoutMode;

  const [camera, setCamera] = useState<CameraState>({ x: 480, y: 320, scale: 1 });
  const cameraRef = useRef<CameraState>(camera);
  cameraRef.current = camera;

  const animFrameRef = useRef<number | null>(null);
  const lastZoomKeyRef = useRef<string | null>(null);
  const userAdjustedCameraRef = useRef<boolean>(false);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
    moved: false,
  });

  const { entityById, childCountById } = useMemo(() => {
    const map = new Map<string, Entity>();
    const counts = new Map<string, number>();
    for (const e of entities) {
      map.set(e.id, e);
      if (e.parentId !== null) {
        counts.set(e.parentId, (counts.get(e.parentId) ?? 0) + 1);
      }
    }
    return { entityById: map, childCountById: counts };
  }, [entities]);

  const effectiveMode: ResolvedIsoLayoutMode = useMemo(
    () =>
      layout?.mode ??
      resolveEffectiveLayoutMode(activeLayoutMode, zoomEntityId, entityById),
    [layout?.mode, activeLayoutMode, zoomEntityId, entityById],
  );

  // Watch document dark mode class/attribute if theme prop is omitted
  useEffect(() => {
    if (themeProp !== undefined) return;
    setDocTheme(detectDocumentTheme());
    const observer = new MutationObserver(() => {
      setDocTheme(detectDocumentTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });
    return () => observer.disconnect();
  }, [themeProp]);

  // Measure container viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport((prev) =>
          Math.abs(prev.width - rect.width) > 1 || Math.abs(prev.height - rect.height) > 1
            ? { width: rect.width, height: rect.height }
            : prev,
        );
        if (!userToggledCadControlsRef.current && !hasActiveFlowRef.current) {
          setCadControlsOpen(rect.width >= 720);
        }
      }
    };
    updateSize();

    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cancelAnimation = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  const animateCameraTo = useCallback(
    (target: CameraState, durationMs = 340) => {
      cancelAnimation();
      const start = cameraRef.current;
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const rawT = Math.min(1, elapsed / durationMs);
        const eased = 1 - Math.pow(1 - rawT, 3);
        setCamera({
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
          scale: start.scale + (target.scale - start.scale) * eased,
        });
        if (rawT < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        } else {
          animFrameRef.current = null;
        }
      };

      animFrameRef.current = requestAnimationFrame(step);
    },
    [cancelAnimation],
  );

  useEffect(() => () => cancelAnimation(), [cancelAnimation]);

  const getSafeViewportCenter = useCallback(() => {
    const reserveLeftCadCard = cadControlsOpen && viewport.width >= 720;
    const leftPad = reserveLeftCadCard ? 236 : 20;
    const rightPad = 24;
    const topPad = 48;
    const bottomPad = viewport.width >= 720 ? 76 : 64;
    const availW = Math.max(200, viewport.width - leftPad - rightPad);
    const availH = Math.max(200, viewport.height - topPad - bottomPad);
    return {
      availW,
      availH,
      screenCenterX: leftPad + availW * 0.5,
      screenCenterY: topPad + availH * 0.5,
    };
  }, [cadControlsOpen, viewport.width, viewport.height]);

  const computeFitCamera = useCallback(
    (bounds: IsoLayoutResult['bounds']): CameraState => {
      const { availW, availH, screenCenterX, screenCenterY } = getSafeViewportCenter();
      const scale = Math.max(
        0.14,
        Math.min(1.35, Math.min(availW / bounds.width, availH / bounds.height)),
      );
      const centerX = bounds.minX + bounds.width * 0.5;
      const centerY = bounds.minY + bounds.height * 0.5;
      return {
        x: screenCenterX - centerX * scale,
        y: screenCenterY - centerY * scale,
        scale,
      };
    },
    [getSafeViewportCenter],
  );

  const computeFitCameraRef = useRef(computeFitCamera);
  computeFitCameraRef.current = computeFitCamera;

  // Clear ephemeral popovers / hover on zoom level change
  useEffect(() => {
    setBundlePopover(null);
    setHoveredEntityId(null);
    setHoveredEdgeId(null);
    setHoveredPortId(null);
  }, [zoomEntityId, activeLayoutMode]);

  // Dismiss bundle popover on Escape, and support Backspace up-leveling when drilled in
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && bundlePopover) {
        setBundlePopover(null);
        return;
      }

      if (e.key === 'Backspace' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const isTyping =
          target !== null &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable);
        if (isTyping) return;
        if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return;

        if (zoomEntityId !== null || activeLayoutMode !== 'auto') {
          if (onZoomOut) {
            e.preventDefault();
            setBundlePopover(null);
            onZoomOut();
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bundlePopover, zoomEntityId, activeLayoutMode, onZoomOut]);

  // Run async ELK isometric layout whenever graph inputs change
  useEffect(() => {
    let cancelled = false;
    setIsLayouting(true);

    computeIsoLayout({
      entities,
      buses,
      zoomEntityId,
      activePlanes,
      mode: activeLayoutMode,
    })
      .then((res) => {
        if (cancelled) return;
        setLayout(res);
        setIsLayouting(false);

        const zoomKey = `${zoomEntityId ?? '__root__'}::${res.mode}::${entities.length}`;
        if (lastZoomKeyRef.current !== zoomKey) {
          lastZoomKeyRef.current = zoomKey;
          userAdjustedCameraRef.current = false;
          const projBounds = computeProjectedSceneBounds(
            res,
            activeViewPreset,
            effectiveExplodeFactor,
          );
          setCamera(computeFitCameraRef.current(projBounds));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsLayouting(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [entities, buses, zoomEntityId, activePlanes, activeLayoutMode]);

  const projectedBounds = useMemo(
    () =>
      layout
        ? computeProjectedSceneBounds(layout, activeViewPreset, effectiveExplodeFactor)
        : null,
    [layout, activeViewPreset, effectiveExplodeFactor],
  );

  // Smoothly re-fit camera when user switches CAD View Preset (Isometric / Top-Down PCB / Side Stack)
  const prevPresetRef = useRef<CadViewPreset>(activeViewPreset);
  useEffect(() => {
    if (prevPresetRef.current === activeViewPreset) return;
    prevPresetRef.current = activeViewPreset;
    if (!projectedBounds) return;
    userAdjustedCameraRef.current = false;
    animateCameraTo(computeFitCamera(projectedBounds), 320);
  }, [activeViewPreset, projectedBounds, computeFitCamera, animateCameraTo]);

  // Keep initial fit exact if container resizes before the user manually pans/zooms
  useEffect(() => {
    if (!projectedBounds || userAdjustedCameraRef.current) return;
    setCamera(computeFitCamera(projectedBounds));
  }, [projectedBounds, computeFitCamera]);

  // Smoothly re-frame camera when Inspector drawer or CAD Studio panel toggles width significantly
  const prevPanelLayoutRef = useRef<{ width: number; cadOpen: boolean }>({
    width: viewport.width,
    cadOpen: cadControlsOpen,
  });
  useEffect(() => {
    const prev = prevPanelLayoutRef.current;
    const widthChanged = Math.abs(prev.width - viewport.width) > 90;
    const cadToggled = prev.cadOpen !== cadControlsOpen;
    if (!widthChanged && !cadToggled) return;
    prevPanelLayoutRef.current = { width: viewport.width, cadOpen: cadControlsOpen };
    if (!projectedBounds || !userAdjustedCameraRef.current) return;
    userAdjustedCameraRef.current = false;
    animateCameraTo(computeFitCamera(projectedBounds), 240);
  }, [viewport.width, cadControlsOpen, projectedBounds, computeFitCamera, animateCameraTo]);

  // Resolve effective active/focus/mutated state (props override activeStep)
  const resolvedFocusId =
    focusEntityId !== undefined ? focusEntityId : (activeStep?.focusEntityId ?? null);
  const resolvedActiveEntityIds = useMemo(
    () => activeEntityIds ?? activeStep?.activeEntityIds ?? [],
    [activeEntityIds, activeStep],
  );
  const resolvedActiveLinkIds = useMemo(
    () => activeLinkIds ?? activeStep?.activeLinkIds ?? [],
    [activeLinkIds, activeStep],
  );
  const resolvedMutatedIds = useMemo(
    () =>
      mutatedEntityIds ??
      activeStep?.stateVisualPatches.map((p) => p.targetEntityId) ??
      [],
    [mutatedEntityIds, activeStep],
  );

  const visibleFocusId = useMemo(() => {
    if (!resolvedFocusId || !layout) return null;
    return (
      layout.descendantToVisibleMap[resolvedFocusId] ??
      (layout.nodesById[resolvedFocusId] ? resolvedFocusId : null)
    );
  }, [resolvedFocusId, layout]);

  const visibleSelectedId = useMemo(() => {
    if (!selectedEntityId || !layout) return selectedEntityId;
    return (
      layout.descendantToVisibleMap[selectedEntityId] ??
      (layout.nodesById[selectedEntityId] ? selectedEntityId : selectedEntityId)
    );
  }, [selectedEntityId, layout]);

  // Numbered Step Trail Badges (1..K) mapped through descendantToVisibleMap across L1/L2/L3
  const {
    stepSequenceNumbersByNodeId,
    activeStepDisplayNumber,
    totalVisibleSteps,
    prevStepVisibleFocusId,
  } = useMemo(() => {
    const byNode = new Map<string, number[]>();
    if (!activeFlow || activeFlow.steps.length === 0) {
      return {
        stepSequenceNumbersByNodeId: byNode,
        activeStepDisplayNumber: 1,
        totalVisibleSteps: 1,
        prevStepVisibleFocusId: null as string | null,
      };
    }

    const ordered =
      visibleStepIndices && visibleStepIndices.length > 0
        ? visibleStepIndices
        : activeFlow.steps.map((_, idx) => idx);

    let pos = ordered.indexOf(activeStepIndex);
    if (pos === -1) {
      pos = Math.max(
        0,
        ordered.findIndex((idx) => idx >= activeStepIndex),
      );
    }

    let prevVisId: string | null = null;
    if (layout) {
      for (let k = 0; k <= pos && k < ordered.length; k++) {
        const step = activeFlow.steps[ordered[k]];
        if (!step) continue;
        const visId =
          layout.descendantToVisibleMap[step.focusEntityId] ??
          (layout.nodesById[step.focusEntityId] ? step.focusEntityId : null);
        if (!visId) continue;
        if (k === pos - 1) prevVisId = visId;
        const displayNum = k + 1;
        const list = byNode.get(visId) ?? [];
        if (!list.includes(displayNum)) {
          list.push(displayNum);
          byNode.set(visId, list);
        }
      }
    }

    return {
      stepSequenceNumbersByNodeId: byNode,
      activeStepDisplayNumber: pos + 1,
      totalVisibleSteps: Math.max(1, ordered.length),
      prevStepVisibleFocusId: prevVisId,
    };
  }, [activeFlow, activeStepIndex, visibleStepIndices, layout]);

  const visibleActiveEntitySet = useMemo(() => {
    const set = new Set<string>();
    if (!layout) return set;
    for (const id of resolvedActiveEntityIds) {
      const mapped = layout.descendantToVisibleMap[id] ?? id;
      if (layout.nodesById[mapped]) set.add(mapped);
    }
    if (visibleFocusId) set.add(visibleFocusId);
    return set;
  }, [resolvedActiveEntityIds, visibleFocusId, layout]);

  // Keep parent zone mats un-dimmed whenever any child inside them is active
  const activeAncestorZoneSet = useMemo(() => {
    const set = new Set<string>();
    if (!layout) return set;
    for (const id of visibleActiveEntitySet) {
      let cur = layout.nodesById[id]?.visibleParentId ?? null;
      while (cur) {
        set.add(cur);
        cur = layout.nodesById[cur]?.visibleParentId ?? null;
      }
    }
    return set;
  }, [visibleActiveEntitySet, layout]);

  const visibleMutatedSet = useMemo(() => {
    const set = new Set<string>();
    if (!layout) return set;
    for (const id of resolvedMutatedIds) {
      const mapped = layout.descendantToVisibleMap[id] ?? id;
      if (layout.nodesById[mapped]) set.add(mapped);
    }
    return set;
  }, [resolvedMutatedIds, layout]);

  const activeLinkSet = useMemo(
    () => new Set<string>(resolvedActiveLinkIds),
    [resolvedActiveLinkIds],
  );

  // Compare highlight resolution (maps deep children onto visible nodes cleanly)
  const compareNodeRoleMap = useMemo(() => {
    const map = new Map<string, CompareRole>();
    if (!compareHighlight || !layout) return map;

    const addRole = (ids: string[], role: CompareRole) => {
      for (const id of ids) {
        const mapped = layout.descendantToVisibleMap[id] ?? id;
        if (!layout.nodesById[mapped]) continue;
        const existing = map.get(mapped);
        if (!existing) {
          map.set(mapped, role);
        } else if (existing !== role) {
          map.set(mapped, 'shared');
        }
      }
    };

    addRole(compareHighlight.sharedIds, 'shared');
    addRole(compareHighlight.flowAOnlyIds, 'flowAOnly');
    addRole(compareHighlight.flowBOnlyIds, 'flowBOnly');
    return map;
  }, [compareHighlight, layout]);

  const compareAncestorZoneSet = useMemo(() => {
    const set = new Set<string>();
    if (!layout) return set;
    for (const id of compareNodeRoleMap.keys()) {
      let cur = layout.nodesById[id]?.visibleParentId ?? null;
      while (cur) {
        set.add(cur);
        cur = layout.nodesById[cur]?.visibleParentId ?? null;
      }
    }
    return set;
  }, [compareNodeRoleMap, layout]);

  const compareLinkRoleMap = useMemo(() => {
    const map = new Map<string, CompareRole>();
    if (!compareHighlight) return map;
    for (const id of compareHighlight.flowAOnlyLinks) map.set(id, 'flowAOnly');
    for (const id of compareHighlight.flowBOnlyLinks) map.set(id, 'flowBOnly');
    for (const id of compareHighlight.sharedLinks) map.set(id, 'shared');
    return map;
  }, [compareHighlight]);

  const hasCompareMode = Boolean(compareHighlight);
  const hasActiveFlowStep = Boolean(
    resolvedFocusId ||
      resolvedActiveEntityIds.length > 0 ||
      resolvedActiveLinkIds.length > 0,
  );

  // Edges connected to the currently hovered node (for subtle hover highlighting)
  const connectedHoverEdgeIds = useMemo(() => {
    const set = new Set<string>();
    if (!hoveredEntityId || !layout) return set;
    for (const edge of layout.edges) {
      if (edge.endpointNodeIds.includes(hoveredEntityId)) {
        set.add(edge.id);
      }
    }
    return set;
  }, [hoveredEntityId, layout]);

  const edgesById = useMemo(() => {
    const map = new Map<string, IsoLayoutEdge>();
    if (!layout) return map;
    for (const e of layout.edges) map.set(e.id, e);
    return map;
  }, [layout]);

  // Auto-pan smoothly toward focused node when stepping through a flow
  const prevFocusRef = useRef<string | null>(null);
  useEffect(() => {
    if (!layout || !visibleFocusId) {
      prevFocusRef.current = null;
      return;
    }
    if (prevFocusRef.current === resolvedFocusId) return;
    prevFocusRef.current = resolvedFocusId;

    const targetNode = layout.nodesById[visibleFocusId];
    if (!targetNode) return;

    userAdjustedCameraRef.current = true;
    const cur = cameraRef.current;
    const targetScale = Math.max(cur.scale, 0.62);
    const { screenCenterX, screenCenterY } = getSafeViewportCenter();
    const liftY = getFloatingPlaneLiftY(targetNode, effectiveExplodeFactor, activeViewPreset);
    const visualY = targetNode.centerIso.y + liftY;
    const tx = presetMatrix.a * targetNode.centerIso.x + presetMatrix.c * visualY;
    const ty = presetMatrix.b * targetNode.centerIso.x + presetMatrix.d * visualY;
    const targetCam: CameraState = {
      x: screenCenterX - tx * targetScale,
      y: screenCenterY - ty * targetScale,
      scale: targetScale,
    };
    animateCameraTo(targetCam, 360);
  }, [
    resolvedFocusId,
    visibleFocusId,
    layout,
    effectiveExplodeFactor,
    activeViewPreset,
    getSafeViewportCenter,
    presetMatrix.a,
    presetMatrix.b,
    presetMatrix.c,
    presetMatrix.d,
    animateCameraTo,
  ]);

  // Smooth wheel zoom centered on pointer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      // Allow scrolling inside interactive popovers without zooming the canvas
      if ((e.target as Element | null)?.closest('[data-iso-ui="bundle-popover"]')) {
        return;
      }
      e.preventDefault();
      cancelAnimation();
      userAdjustedCameraRef.current = true;

      const rect = el.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;

      const cur = cameraRef.current;
      const factor = Math.exp(-e.deltaY * 0.0014);
      const nextScale = Math.max(0.14, Math.min(3.2, cur.scale * factor));
      const ratio = nextScale / cur.scale;

      setCamera({
        x: pointerX - (pointerX - cur.x) * ratio,
        y: pointerY - (pointerY - cur.y) * ratio,
        scale: nextScale,
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [cancelAnimation]);

  // Pointer drag pan & tooltip coordinate tracking
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    cancelAnimation();
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      camStartX: cameraRef.current.x,
      camStartY: cameraRef.current.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      setPointerPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }

    const drag = dragStateRef.current;
    if (!drag.active) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
      userAdjustedCameraRef.current = true;
      setIsDragging(true);
    }

    if (drag.moved) {
      setCamera((prev) => ({
        ...prev,
        x: drag.camStartX + dx,
        y: drag.camStartY + dy,
      }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;
    const wasMoved = drag.moved;
    drag.active = false;
    drag.moved = false;
    if (wasMoved) {
      setIsDragging(false);
    }

    if (!wasMoved) {
      const target = e.target as Element | null;
      const clickedInteractive = target?.closest(
        '[data-entity-id],[data-block-pill-id],[data-zone-id],[data-zone-pill-id],[data-link-id],[data-drilled-chassis-id],[data-iso-ui]',
      );
      if (!clickedInteractive) {
        // Background click clears active selection and dismisses bundle popover
        setBundlePopover(null);
        onSelectEntity?.(null);
        onSelectLink?.(null);
      }
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    setHoveredEntityId(null);
    setHoveredEdgeId(null);
    setHoveredPortId(null);
    handlePointerUp(e);
  };

  // Double-clicking empty canvas grid background smoothly up-levels when drilled in
  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onZoomOut) return;
    if (zoomEntityId === null && effectiveMode === 'macro') return;
    const target = e.target as Element | null;
    const clickedInteractive = target?.closest(
      '[data-entity-id],[data-block-pill-id],[data-zone-id],[data-zone-pill-id],[data-link-id],[data-drilled-chassis-id],[data-iso-ui]',
    );
    if (!clickedInteractive) {
      e.stopPropagation();
      setBundlePopover(null);
      onZoomOut();
    }
  };

  const handleFitToView = () => {
    if (!projectedBounds) return;
    userAdjustedCameraRef.current = false;
    animateCameraTo(computeFitCamera(projectedBounds), 320);
  };

  const handleZoomBy = (factor: number) => {
    userAdjustedCameraRef.current = true;
    const cur = cameraRef.current;
    const nextScale = Math.max(0.18, Math.min(3.2, cur.scale * factor));
    const { screenCenterX, screenCenterY } = getSafeViewportCenter();
    const ratio = nextScale / cur.scale;
    animateCameraTo(
      {
        x: screenCenterX - (screenCenterX - cur.x) * ratio,
        y: screenCenterY - (screenCenterY - cur.y) * ratio,
        scale: nextScale,
      },
      200,
    );
  };

  const handleResetCamera = () => {
    userAdjustedCameraRef.current = false;
    if (onResetCadView) {
      onResetCadView();
    } else {
      setLocalViewPreset('isometric');
      setLocalExplode(DEFAULT_EXPLODE_FACTOR);
      setLocalShowSpecLayers(true);
      setLocalXray(false);
      setLocalHeatsink(false);
      setLocalCallouts(true);
    }
    if (!layout) {
      animateCameraTo({ x: viewport.width * 0.5, y: viewport.height * 0.5, scale: 1 }, 260);
      return;
    }
    const isoBounds = computeProjectedSceneBounds(layout, 'isometric', DEFAULT_EXPLODE_FACTOR);
    animateCameraTo(computeFitCamera(isoBounds), 280);
  };

  const handleSelectViewPreset = (preset: CadViewPreset) => {
    if (onCadViewPresetChange) {
      onCadViewPresetChange(preset);
    } else {
      setLocalViewPreset(preset);
    }
  };

  const handleMinimapNavigate = useCallback(
    (worldX: number, worldY: number) => {
      cancelAnimation();
      userAdjustedCameraRef.current = true;
      const { screenCenterX, screenCenterY } = getSafeViewportCenter();
      const tx = presetMatrix.a * worldX + presetMatrix.c * worldY;
      const ty = presetMatrix.b * worldX + presetMatrix.d * worldY;
      setCamera((prev) => ({
        ...prev,
        x: screenCenterX - tx * prev.scale,
        y: screenCenterY - ty * prev.scale,
      }));
    },
    [
      cancelAnimation,
      getSafeViewportCenter,
      presetMatrix.a,
      presetMatrix.b,
      presetMatrix.c,
      presetMatrix.d,
    ],
  );

  const handleSelectEntity = useCallback(
    (entityId: string) => {
      setBundlePopover(null);
      onSelectLink?.(null);
      onSelectEntity?.(entityId);
    },
    [onSelectEntity, onSelectLink],
  );

  const handleSelectLink = useCallback(
    (linkId: string) => {
      onSelectEntity?.(null);
      onSelectLink?.(linkId);
    },
    [onSelectEntity, onSelectLink],
  );

  const handleEdgeClick = useCallback(
    (edge: IsoLayoutEdge, event: React.MouseEvent) => {
      // Select the dominant/first bus immediately (unless one of the bundle's buses is already selected)
      const keepSelected = selectedLinkId && edge.busIds.includes(selectedLinkId);
      if (!keepSelected) {
        handleSelectLink(edge.bus.id);
      }

      if (edge.count > 1) {
        const rect = containerRef.current?.getBoundingClientRect();
        const anchor = rect
          ? { x: event.clientX - rect.left, y: event.clientY - rect.top }
          : { x: viewport.width * 0.5, y: viewport.height * 0.5 };
        setBundlePopover({ edgeId: edge.id, anchor });
      } else {
        setBundlePopover(null);
      }
    },
    [handleSelectLink, selectedLinkId, viewport.height, viewport.width],
  );

  const handleDrillDown = useCallback(
    (entityId: string) => {
      setBundlePopover(null);
      const hasChildren = (childCountById.get(entityId) ?? 0) > 0;
      if (!hasChildren) {
        const ent = entityById.get(entityId);
        if (ent && ent.parentId !== null && ent.parentId !== zoomEntityId) {
          onSelectEntity?.(entityId);
          onDrillDown?.(ent.parentId);
          return;
        }
      }
      onDrillDown?.(entityId);
    },
    [childCountById, entityById, onDrillDown, onSelectEntity, zoomEntityId],
  );

  const handleSelectLevel = useCallback(
    (level: ResolvedIsoLayoutMode) => {
      setBundlePopover(null);
      if (onSelectLevel) {
        onSelectLevel(level);
        return;
      }
      if (level === 'macro' && zoomEntityId !== null && onNavigateToZoom) {
        onNavigateToZoom(null);
      }
      if (onLayoutModeChange) {
        onLayoutModeChange(level);
      } else {
        setUncontrolledMode(level);
      }
    },
    [onSelectLevel, zoomEntityId, onNavigateToZoom, onLayoutModeChange],
  );

  const handleNavigateToEntity = useCallback(
    (targetId: string | null, options?: { preserveLayoutMode?: boolean }) => {
      setBundlePopover(null);
      if (onNavigateToZoom) {
        onNavigateToZoom(targetId, options);
        return;
      }
      if (targetId === null) {
        onZoomOut?.();
      } else {
        onDrillDown?.(targetId);
      }
    },
    [onNavigateToZoom, onZoomOut, onDrillDown],
  );

  const handleLocatePacket = useCallback(
    (targetEntityId: string) => {
      setBundlePopover(null);
      if (onLocateEntity) {
        onLocateEntity(targetEntityId);
      } else {
        onSelectEntity?.(targetEntityId);
      }
      if (layout) {
        const visId =
          layout.descendantToVisibleMap[targetEntityId] ??
          (layout.nodesById[targetEntityId] ? targetEntityId : null);
        const node = visId ? layout.nodesById[visId] : null;
        if (node) {
          userAdjustedCameraRef.current = true;
          const targetScale = Math.max(cameraRef.current.scale, 0.85);
          const { screenCenterX, screenCenterY } = getSafeViewportCenter();
          const liftY = getFloatingPlaneLiftY(node, effectiveExplodeFactor, activeViewPreset);
          const visualY = node.centerIso.y + liftY;
          const tx = presetMatrix.a * node.centerIso.x + presetMatrix.c * visualY;
          const ty = presetMatrix.b * node.centerIso.x + presetMatrix.d * visualY;
          animateCameraTo(
            {
              x: screenCenterX - tx * targetScale,
              y: screenCenterY - ty * targetScale,
              scale: targetScale,
            },
            320,
          );
        }
      }
    },
    [
      onLocateEntity,
      onSelectEntity,
      layout,
      effectiveExplodeFactor,
      activeViewPreset,
      animateCameraTo,
      getSafeViewportCenter,
      presetMatrix.a,
      presetMatrix.b,
      presetMatrix.c,
      presetMatrix.d,
    ],
  );

  const handleJumpToExternalEntity = useCallback(
    (externalEntity: Entity) => {
      setBundlePopover(null);
      onSelectLink?.(null);
      onSelectEntity?.(externalEntity.id);
      if (externalEntity.parentId !== null) {
        onDrillDown?.(externalEntity.parentId);
      } else {
        onDrillDown?.(externalEntity.id);
      }
    },
    [onDrillDown, onSelectEntity, onSelectLink],
  );

  const resolveEdgeState = useCallback(
    (edge: IsoLayoutEdge) => {
      let hasA = false;
      let hasB = false;
      let hasShared = false;
      for (const id of edge.busIds) {
        const r = compareLinkRoleMap.get(id);
        if (r === 'shared') hasShared = true;
        else if (r === 'flowAOnly') hasA = true;
        else if (r === 'flowBOnly') hasB = true;
      }
      const compareRole: CompareRole | null =
        hasShared || (hasA && hasB) ? 'shared' : hasA ? 'flowAOnly' : hasB ? 'flowBOnly' : null;

      const isDirectActiveBus = edge.busIds.some((id) => activeLinkSet.has(id));
      const isStepTransitionHighway =
        activeLinkSet.size === 0 &&
        prevStepVisibleFocusId !== null &&
        visibleFocusId !== null &&
        prevStepVisibleFocusId !== visibleFocusId &&
        ((edge.sourceVisibleId === prevStepVisibleFocusId &&
          edge.targetVisibleId === visibleFocusId) ||
          (edge.sourceVisibleId === visibleFocusId &&
            edge.targetVisibleId === prevStepVisibleFocusId));
      const isActive = isDirectActiveBus || isStepTransitionHighway;
      const isSelected = selectedLinkId !== null && edge.busIds.includes(selectedLinkId);
      const isHovered = hoveredEdgeId === edge.id || bundlePopover?.edgeId === edge.id;
      const isConnectedHover = connectedHoverEdgeIds.has(edge.id);
      const isDimmed = hasCompareMode
        ? !compareRole
        : hasActiveFlowStep
          ? !isActive
          : hoveredEntityId !== null && connectedHoverEdgeIds.size > 0 && !isConnectedHover;

      return { compareRole, isActive, isSelected, isHovered, isConnectedHover, isDimmed };
    },
    [
      activeLinkSet,
      bundlePopover?.edgeId,
      compareLinkRoleMap,
      connectedHoverEdgeIds,
      hasActiveFlowStep,
      hasCompareMode,
      hoveredEdgeId,
      hoveredEntityId,
      prevStepVisibleFocusId,
      selectedLinkId,
      visibleFocusId,
    ],
  );

  const zoomPercent = Math.round(camera.scale * 100);
  const lodScale = quantizeScale(camera.scale);

  const isMinimapVisible = useMemo(() => {
    if (isLayouting || !layout || (layout.zones.length === 0 && layout.blocks.length === 0)) {
      return false;
    }
    const { bounds } = layout;
    const safeScale = Math.max(0.05, camera.scale);
    const viewMinX = -camera.x / safeScale;
    const viewMinY = -camera.y / safeScale;
    const viewMaxX = viewMinX + viewport.width / safeScale;
    const viewMaxY = viewMinY + viewport.height / safeScale;
    const marginX = bounds.width * 0.04;
    const marginY = bounds.height * 0.04;
    const fullyVisible =
      viewMinX <= bounds.minX + marginX &&
      viewMaxX >= bounds.maxX - marginX &&
      viewMinY <= bounds.minY + marginY &&
      viewMaxY >= bounds.maxY - marginY;
    return !fullyVisible;
  }, [isLayouting, layout, camera.scale, camera.x, camera.y, viewport.width, viewport.height]);

  const hoveredNode =
    !isDragging && hoveredEntityId && layout ? layout.nodesById[hoveredEntityId] ?? null : null;
  const hoveredEdge =
    !isDragging && !hoveredNode && hoveredEdgeId && bundlePopover?.edgeId !== hoveredEdgeId
      ? edgesById.get(hoveredEdgeId) ?? null
      : null;
  const activeBundleEdge = bundlePopover ? edgesById.get(bundlePopover.edgeId) ?? null : null;

  // Partition blocks & edges into physical ground floor (Z=0) vs floating Z-Stack planes (Z+1 / Z+2)
  // so Painter's Algorithm always renders physical hardware & copper wires cleanly beneath floating glass!
  const { groundEdges, crossPlaneEdges, groundBlocks, floatingBlocks, hasFloatingGlassPlanes } =
    useMemo(() => {
      if (!layout) {
        return {
          groundEdges: [] as IsoLayoutEdge[],
          crossPlaneEdges: [] as IsoLayoutEdge[],
          groundBlocks: [] as IsoLayoutNode[],
          floatingBlocks: [] as IsoLayoutNode[],
          hasFloatingGlassPlanes: false,
        };
      }
      const gEdges: IsoLayoutEdge[] = [];
      const xEdges: IsoLayoutEdge[] = [];
      for (const e of layout.edges) {
        if (e.isCrossPlaneLink) xEdges.push(e);
        else gEdges.push(e);
      }
      const gBlocks: IsoLayoutNode[] = [];
      const fBlocks: IsoLayoutNode[] = [];
      for (const b of layout.blocks) {
        if (b.isFloatingGlassPlane) fBlocks.push(b);
        else gBlocks.push(b);
      }
      return {
        groundEdges: gEdges,
        crossPlaneEdges: xEdges,
        groundBlocks: gBlocks,
        floatingBlocks: fBlocks,
        hasFloatingGlassPlanes: fBlocks.length > 0,
      };
    }, [layout]);

  const studioBgColor = theme === 'light' ? '#F4F6F9' : palette.background;
  const studioGridStroke = palette.gridLine;

  const renderBlockNode = (
    block: IsoLayoutNode,
    renderPart: 'both' | 'body' | 'pill' = 'both',
  ) => {
    const compareRole = compareNodeRoleMap.get(block.entity.id) ?? null;
    const isActive = visibleActiveEntitySet.has(block.entity.id);
    const isFocused = visibleFocusId === block.entity.id;
    const isSelected = visibleSelectedId === block.entity.id;
    const isHovered = hoveredEntityId === block.entity.id;
    const isMutated = visibleMutatedSet.has(block.entity.id);
    const stepNums = stepSequenceNumbersByNodeId.get(block.entity.id);
    const isDimmed = hasCompareMode
      ? !compareRole
      : hasActiveFlowStep && !isActive && !isFocused;
    const blockShowSpecLayers =
      activeShowSpecLayers || isActive || isFocused || isSelected;

    return (
      <IsoBlock
        key={`${renderPart}-${block.entity.id}`}
        node={block}
        theme={theme}
        isActive={isActive}
        isFocused={isFocused}
        isSelected={isSelected}
        isHovered={isHovered}
        isMutated={isMutated}
        isDimmed={isDimmed}
        compareRole={compareRole}
        stepSequenceNumbers={stepNums}
        renderPart={renderPart}
        zoomScale={lodScale}
        explodeFactor={effectiveExplodeFactor}
        showSpecLayers={blockShowSpecLayers}
        showHeatsink={activeShowHeatsink}
        xrayMode={activeXrayMode}
        showCalloutLabels={activeShowCalloutLabels}
        cadViewPreset={activeViewPreset}
        onSelect={handleSelectEntity}
        onDrillDown={handleDrillDown}
        onHoverChange={setHoveredEntityId}
      />
    );
  };

  const renderEdgePass = (edge: IsoLayoutEdge, renderPart: 'path' | 'label') => {
    const state = resolveEdgeState(edge);
    const edgeLivePackets = hasActiveFlowStep
      ? activeLivePackets && state.isActive
      : activeLivePackets;
    const edgeShowSpecLayers = activeShowSpecLayers || state.isActive || state.isSelected;
    return (
      <IsoLink
        key={`${renderPart}-${edge.id}`}
        edge={edge}
        theme={theme}
        isActive={state.isActive}
        isSelected={state.isSelected}
        isHovered={state.isHovered}
        isConnectedHover={state.isConnectedHover}
        isDimmed={state.isDimmed}
        compareRole={state.compareRole}
        renderPart={renderPart}
        zoomScale={lodScale}
        explodeFactor={effectiveExplodeFactor}
        showSpecLayers={edgeShowSpecLayers}
        showCalloutLabels={activeShowCalloutLabels}
        livePacketsActive={edgeLivePackets}
        cadViewPreset={activeViewPreset}
        onSelect={handleSelectLink}
        onEdgeClick={handleEdgeClick}
        onHoverChange={setHoveredEdgeId}
      />
    );
  };

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden select-none ${className}`}
      style={{ backgroundColor: studioBgColor }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      onDoubleClick={handleCanvasDoubleClick}
    >
      <svg
        className="block h-full w-full"
        width="100%"
        height="100%"
        aria-label="Isometric architecture topology canvas"
      >
        <IsoSvgDefs theme={theme} />

        <style>{`
          @keyframes isoPacketPulse {
            from { stroke-dashoffset: 28; }
            to { stroke-dashoffset: 0; }
          }
          @keyframes isoMutationPulse {
            0%, 100% { stroke-opacity: 1; }
            50% { stroke-opacity: 0.32; }
          }
          .iso-packet-pulse {
            animation: isoPacketPulse 0.85s linear infinite;
          }
          .iso-mutation-ring {
            animation: isoMutationPulse 1.35s ease-in-out infinite;
          }
        `}</style>

        <defs>
          {activeViewPreset === 'top-down' ? (
            /* Orthographic PCB square drafting grid in Top-Down PCB view */
            <pattern
              id={`iso-grid-${patternId}`}
              width={GRID_CELL_WORLD}
              height={GRID_CELL_WORLD}
              patternUnits="userSpaceOnUse"
              patternTransform={`translate(${camera.x}, ${camera.y}) scale(${camera.scale})`}
            >
              <path
                d={`M ${GRID_CELL_WORLD} 0 L 0 0 0 ${GRID_CELL_WORLD}`}
                fill="none"
                stroke={studioGridStroke}
                strokeWidth={1 / Math.max(0.35, camera.scale)}
              />
            </pattern>
          ) : (
            /* Diamond 2:1 isometric CAD studio background grid pattern */
            <pattern
              id={`iso-grid-${patternId}`}
              width={GRID_TILE_W}
              height={GRID_TILE_H}
              patternUnits="userSpaceOnUse"
              patternTransform={`translate(${camera.x}, ${camera.y}) scale(${
                camera.scale
              }) ${presetMatrix.svgMatrix}`}
            >
              <path
                d={`M 0 ${GRID_TILE_H * 0.5} L ${GRID_TILE_W * 0.5} 0 L ${GRID_TILE_W} ${GRID_TILE_H * 0.5} L ${GRID_TILE_W * 0.5} ${GRID_TILE_H} Z`}
                fill="none"
                stroke={studioGridStroke}
                strokeWidth={1 / Math.max(0.35, camera.scale)}
              />
            </pattern>
          )}
        </defs>

        {/* Infinite CAD studio drafting grid */}
        <rect width="100%" height="100%" fill={`url(#iso-grid-${patternId})`} />

        {/* World scene camera group + CAD View Preset projection group */}
        <g transform={`translate(${camera.x}, ${camera.y}) scale(${camera.scale})`}>
          <g transform={presetMatrix.svgMatrix || undefined}>
            {/* Layer 0: Drilled Outer 3D PCB Chassis Slab & Boundary Port Traces */}
            {layout?.chassis && (
              <IsoDrilledChassis
                chassis={layout.chassis}
                theme={theme}
                zoomScale={lodScale}
                selectedEntityId={selectedEntityId}
                selectedLinkId={selectedLinkId}
                activeLinkSet={activeLinkSet}
                compareLinkRoleMap={compareLinkRoleMap}
                hoveredPortId={hoveredPortId}
                renderPart="slab"
                explodeFactor={effectiveExplodeFactor}
                showHeatsink={activeShowHeatsink}
                xrayMode={activeXrayMode}
                showCalloutLabels={activeShowCalloutLabels}
                livePacketsActive={hasActiveFlowStep ? false : activeLivePackets}
                cadViewPreset={activeViewPreset}
                onSelectEntity={handleSelectEntity}
                onSelectBus={handleSelectLink}
                onJumpToExternalEntity={handleJumpToExternalEntity}
                onZoomOut={onZoomOut}
                onHoverPortChange={setHoveredPortId}
              />
            )}

            {/* Layer 1: Isometric 3D Multi-Layer PCB Zone Platforms (sorted outer-to-inner) */}
            {layout?.zones.map((zone) => {
              const compareRole = compareNodeRoleMap.get(zone.entity.id) ?? null;
              const isActive = visibleActiveEntitySet.has(zone.entity.id);
              const isFocused = visibleFocusId === zone.entity.id;
              const isSelected = visibleSelectedId === zone.entity.id;
              const isHovered = hoveredEntityId === zone.entity.id;
              const isMutated = visibleMutatedSet.has(zone.entity.id);
              const stepNums = stepSequenceNumbersByNodeId.get(zone.entity.id);
              const hasHighlightedChild = hasCompareMode
                ? compareAncestorZoneSet.has(zone.entity.id)
                : activeAncestorZoneSet.has(zone.entity.id);
              const isDimmed = hasCompareMode
                ? !compareRole && !hasHighlightedChild
                : hasActiveFlowStep && !isActive && !isFocused && !hasHighlightedChild;

              return (
                <IsoZone
                  key={`mat-${zone.entity.id}`}
                  node={zone}
                  theme={theme}
                  isActive={isActive}
                  isFocused={isFocused}
                  isSelected={isSelected}
                  isHovered={isHovered}
                  isMutated={isMutated}
                  isDimmed={isDimmed}
                  compareRole={compareRole}
                  stepSequenceNumbers={stepNums}
                  renderPart="mat"
                  zoomScale={lodScale}
                  explodeFactor={effectiveExplodeFactor}
                  showSpecLayers={activeShowSpecLayers}
                  showHeatsink={activeShowHeatsink}
                  xrayMode={activeXrayMode}
                  showCalloutLabels={activeShowCalloutLabels}
                  cadViewPreset={activeViewPreset}
                  onSelect={handleSelectEntity}
                  onDrillDown={handleDrillDown}
                  onHoverChange={setHoveredEntityId}
                />
              );
            })}

            {/* Layer 2a: Ground-Floor Physical Interconnect Traces & Live Packet Dots (Z=0) */}
            {groundEdges.map((edge) => renderEdgePass(edge, 'path'))}

            {/* Layer 3a: Solid Physical Ground-Floor Hardware Assemblies & Chips (Z=0) */}
            {groundBlocks.map((block) =>
              renderBlockNode(block, block.isMacroAssembly ? 'body' : 'both'),
            )}

            {/* Layer 3b: Cross-Plane Holographic Links Rising to Floating Glass Planes */}
            {crossPlaneEdges.map((edge) => renderEdgePass(edge, 'path'))}

            {/* Layer 3c: Floating Holographic SW, Protocol, Logical & Spec Glass Planes (Z+1 -> Z+2) */}
            {floatingBlocks.map((block) =>
              renderBlockNode(block, block.isMacroAssembly ? 'body' : 'both'),
            )}

            {/* Layer 4a: Zone Callout Pills */}
            {layout?.zones.map((zone) => {
              const compareRole = compareNodeRoleMap.get(zone.entity.id) ?? null;
              const isActive = visibleActiveEntitySet.has(zone.entity.id);
              const isFocused = visibleFocusId === zone.entity.id;
              const isSelected = visibleSelectedId === zone.entity.id;
              const isHovered = hoveredEntityId === zone.entity.id;
              const isMutated = visibleMutatedSet.has(zone.entity.id);
              const stepNums = stepSequenceNumbersByNodeId.get(zone.entity.id);
              const hasHighlightedChild = hasCompareMode
                ? compareAncestorZoneSet.has(zone.entity.id)
                : activeAncestorZoneSet.has(zone.entity.id);
              const isDimmed = hasCompareMode
                ? !compareRole && !hasHighlightedChild
                : hasActiveFlowStep && !isActive && !isFocused && !hasHighlightedChild;

              return (
                <IsoZone
                  key={`pill-${zone.entity.id}`}
                  node={zone}
                  theme={theme}
                  isActive={isActive}
                  isFocused={isFocused}
                  isSelected={isSelected}
                  isHovered={isHovered}
                  isMutated={isMutated}
                  isDimmed={isDimmed}
                  compareRole={compareRole}
                  stepSequenceNumbers={stepNums}
                  renderPart="pill"
                  zoomScale={lodScale}
                  explodeFactor={effectiveExplodeFactor}
                  showSpecLayers={activeShowSpecLayers}
                  showHeatsink={activeShowHeatsink}
                  xrayMode={activeXrayMode}
                  showCalloutLabels={activeShowCalloutLabels}
                  cadViewPreset={activeViewPreset}
                  onSelect={handleSelectEntity}
                  onDrillDown={handleDrillDown}
                  onHoverChange={setHoveredEntityId}
                />
              );
            })}

            {/* Layer 4b: Compact Floating Edge Callout Pills (ground-floor wires, then cross-plane) */}
            {groundEdges.map((edge) => renderEdgePass(edge, 'label'))}
            {crossPlaneEdges.map((edge) => renderEdgePass(edge, 'label'))}

            {/* Layer 4c: Topmost Macro Hardware & Floating Glass Callout Pills (never washed out behind glass!) */}
            {groundBlocks
              .filter((b) => b.isMacroAssembly)
              .map((block) => renderBlockNode(block, 'pill'))}
            {floatingBlocks
              .filter((b) => b.isMacroAssembly)
              .map((block) => renderBlockNode(block, 'pill'))}

            {/* Layer 4c: Drilled Chassis Nameplate & External Interface Boundary Port Pads */}
            {layout?.chassis && (
              <IsoDrilledChassis
                chassis={layout.chassis}
                theme={theme}
                zoomScale={lodScale}
                selectedEntityId={selectedEntityId}
                selectedLinkId={selectedLinkId}
                activeLinkSet={activeLinkSet}
                compareLinkRoleMap={compareLinkRoleMap}
                hoveredPortId={hoveredPortId}
                renderPart="overlay"
                explodeFactor={effectiveExplodeFactor}
                showHeatsink={activeShowHeatsink}
                xrayMode={activeXrayMode}
                showCalloutLabels={activeShowCalloutLabels}
                livePacketsActive={hasActiveFlowStep ? false : activeLivePackets}
                cadViewPreset={activeViewPreset}
                onSelectEntity={handleSelectEntity}
                onSelectBus={handleSelectLink}
                onJumpToExternalEntity={handleJumpToExternalEntity}
                onZoomOut={onZoomOut}
                onHoverPortChange={setHoveredPortId}
              />
            )}
          </g>
        </g>
      </svg>

      {/* Rich Hover Tooltip for blocks/zones */}
      {hoveredNode && (
        <IsoNodeTooltip
          node={hoveredNode}
          anchor={pointerPos}
          viewport={viewport}
          theme={theme}
        />
      )}

      {/* Rich Hover Tooltip for single & aggregated edges */}
      {hoveredEdge && (
        <IsoEdgeTooltip
          edge={hoveredEdge}
          entityById={entityById}
          anchor={pointerPos}
          viewport={viewport}
          theme={theme}
        />
      )}

      {/* Interactive Bus Bundle Popover (click an aggregated ×N edge) */}
      {activeBundleEdge && bundlePopover && (
        <IsoEdgeBundlePopover
          edge={activeBundleEdge}
          entityById={entityById}
          selectedLinkId={selectedLinkId}
          anchor={bundlePopover.anchor}
          viewport={viewport}
          theme={theme}
          onSelectBus={handleSelectLink}
          onClose={() => setBundlePopover(null)}
        />
      )}

      {/* Top-Left HUD Stack: L1/L2/L3 Level Bar + Left Floating CAD Hardware Studio Card */}
      <div className="pointer-events-none absolute top-3 left-3 right-16 z-20 flex max-h-[calc(100%-76px)] flex-col items-start gap-2">
        <IsoLevelBar
          entities={entities}
          buses={buses}
          flows={flows}
          zoomEntityId={zoomEntityId}
          layoutMode={activeLayoutMode}
          effectiveMode={effectiveMode}
          activeFlow={activeFlow}
          activeStep={activeStep}
          activeStepDisplayNumber={activeStepDisplayNumber}
          totalVisibleSteps={totalVisibleSteps}
          visibleFocusContainerId={visibleFocusId}
          theme={theme}
          onSelectLevel={handleSelectLevel}
          onZoomOut={onZoomOut}
          onNavigateToEntity={handleNavigateToEntity}
          onSelectEntity={handleSelectEntity}
          onStartFlow={onStartFlow}
          onLocatePacket={handleLocatePacket}
        />

        <IsoCadControls
          theme={theme}
          isOpen={cadControlsOpen}
          onOpenChange={(open) => {
            userToggledCadControlsRef.current = true;
            setCadControlsOpen(open);
          }}
          explodeFactor={activeExplodeFactor}
          onExplodeFactorChange={(f) =>
            onExplodeFactorChange ? onExplodeFactorChange(f) : setLocalExplode(f)
          }
          onToggleExplode={() =>
            onToggleExplode
              ? onToggleExplode()
              : setLocalExplode((prev) => (prev > 0.45 ? 0 : 0.85))
          }
          showSpecLayers={activeShowSpecLayers}
          onShowSpecLayersChange={(v) =>
            onShowSpecLayersChange ? onShowSpecLayersChange(v) : setLocalShowSpecLayers(v)
          }
          showHeatsink={activeShowHeatsink}
          onShowHeatsinkChange={(v) =>
            onShowHeatsinkChange ? onShowHeatsinkChange(v) : setLocalHeatsink(v)
          }
          xrayMode={activeXrayMode}
          onXrayModeChange={(v) =>
            onXrayModeChange ? onXrayModeChange(v) : setLocalXray(v)
          }
          showCalloutLabels={activeShowCalloutLabels}
          onShowCalloutLabelsChange={(v) =>
            onShowCalloutLabelsChange ? onShowCalloutLabelsChange(v) : setLocalCallouts(v)
          }
          livePacketsActive={activeLivePackets}
          onLivePacketsActiveChange={(v) =>
            onLivePacketsActiveChange ? onLivePacketsActiveChange(v) : setLocalLivePackets(v)
          }
          activePlanes={activePlanes}
          onTogglePlane={onTogglePlane}
          flows={flows}
          hasActiveGuidedFlow={hasActiveFlowStep}
          onStartFlow={onStartFlow}
        />

        {/* Floating Impact Compare Legend */}
        {compareHighlight && (
          <div
            data-iso-ui="compare-legend"
            className="pointer-events-auto rounded-xl border px-3 py-2.5 shadow-lg backdrop-blur-md"
            style={{
              backgroundColor: palette.pillBg,
              borderColor: palette.surfaceBorder,
              color: palette.text,
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider opacity-70">
              Impact Compare
            </div>
            <div className="flex flex-col gap-1.5 text-xs">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: COMPARE_THEME.flowAOnly }}
                />
                <span className="font-medium">
                  {compareHighlight.flowALabel ?? 'Flow A Only'}
                </span>
                <span className="ml-auto font-mono text-[11px] tabular-nums opacity-70">
                  {compareHighlight.flowAOnlyIds.length}n / {compareHighlight.flowAOnlyLinks.length}l
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: COMPARE_THEME.flowBOnly }}
                />
                <span className="font-medium">
                  {compareHighlight.flowBLabel ?? 'Flow B Only'}
                </span>
                <span className="ml-auto font-mono text-[11px] tabular-nums opacity-70">
                  {compareHighlight.flowBOnlyIds.length}n / {compareHighlight.flowBOnlyLinks.length}l
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: COMPARE_THEME.shared }}
                />
                <span className="font-medium">Shared Path</span>
                <span className="ml-auto font-mono text-[11px] tabular-nums opacity-70">
                  {compareHighlight.sharedIds.length}n / {compareHighlight.sharedLinks.length}l
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Center CAD View Preset Bar (Isometric CAD | Top-Down PCB | Side Stack | Up Level | Reset View) */}
      <div
        data-iso-ui="cad-view-presets"
        className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-16px)] -translate-x-1/2 items-center gap-0.5 rounded-2xl border p-1 shadow-[0_10px_28px_-8px_rgba(15,23,42,0.2)] backdrop-blur-md sm:bottom-3.5 sm:gap-1 sm:p-1.5"
        style={{
          backgroundColor:
            theme === 'dark' ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)',
          borderColor: theme === 'dark' ? 'rgba(51, 65, 85, 0.85)' : '#E2E8F0',
          color: palette.text,
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        {(
          [
            { id: 'isometric', label: 'Isometric CAD', shortLabel: 'Iso' },
            { id: 'top-down', label: 'Top-Down PCB', shortLabel: 'Top' },
            { id: 'side-stack', label: 'Side Stack', shortLabel: 'Side' },
          ] as const
        ).map((preset) => {
          const isActive = activeViewPreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => handleSelectViewPreset(preset.id)}
              className={`whitespace-nowrap rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-all sm:px-3 sm:py-1.5 sm:text-xs ${
                isActive
                  ? 'bg-[#0284C7] text-white shadow-sm'
                  : theme === 'dark'
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
              }`}
            >
              <span className="sm:hidden">{preset.shortLabel}</span>
              <span className="hidden sm:inline">{preset.label}</span>
            </button>
          );
        })}

        {zoomEntityId !== null && onZoomOut && (
          <button
            type="button"
            onClick={onZoomOut}
            className={`whitespace-nowrap rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-all sm:px-3 sm:py-1.5 sm:text-xs ${
              theme === 'dark'
                ? 'text-sky-300 hover:bg-white/10 hover:text-white'
                : 'text-[#0284C7] hover:bg-sky-500/10'
            }`}
          >
            <span className="sm:hidden">Up</span>
            <span className="hidden sm:inline">Up Level</span>
          </button>
        )}

        <div
          className="mx-0.5 h-4 w-px shrink-0"
          style={{ backgroundColor: theme === 'dark' ? '#334155' : '#E2E8F0' }}
        />

        <button
          type="button"
          onClick={handleResetCamera}
          className={`whitespace-nowrap rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-all sm:px-3 sm:py-1.5 sm:text-xs ${
            theme === 'dark'
              ? 'text-slate-300 hover:bg-white/10 hover:text-white'
              : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
          }`}
        >
          <span className="sm:hidden">Reset</span>
          <span className="hidden sm:inline">Reset View</span>
        </button>
      </div>

      {/* Subtle Bottom-Left Z-Stack Material Legend Chip (L1 Desktop when minimap isn't colliding) */}
      {!isLayouting &&
        zoomEntityId === null &&
        effectiveMode === 'macro' &&
        hasFloatingGlassPlanes &&
        viewport.width >= 1060 &&
        !(!cadControlsOpen && isMinimapVisible) && (
          <div
            data-iso-ui="zstack-floor-legend"
            className="pointer-events-auto absolute bottom-4 left-4 z-10 flex items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-[10px] font-medium shadow-sm backdrop-blur-md"
            style={{
              backgroundColor:
                theme === 'dark' ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.94)',
              borderColor: theme === 'dark' ? 'rgba(51, 65, 85, 0.8)' : '#E2E8F0',
              color: palette.mutedText,
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block h-2.5 w-2.5 rounded-[3px] border"
                style={{
                  backgroundColor: theme === 'dark' ? '#1E3A2F' : '#D1FAE5',
                  borderColor: theme === 'dark' ? '#34D399' : '#059669',
                }}
              />
              <span style={{ color: palette.text }}>Physical PCB</span>
              <span className="font-mono text-[9px] opacity-75">Z=0</span>
            </span>
            <span aria-hidden className="h-3 w-px opacity-25" style={{ backgroundColor: palette.text }} />
            <button
              type="button"
              title="Toggle SW & Spec Glass planes"
              onClick={() =>
                onShowSpecLayersChange
                  ? onShowSpecLayersChange(!activeShowSpecLayers)
                  : setLocalShowSpecLayers(!activeShowSpecLayers)
              }
              className="inline-flex cursor-pointer items-center gap-1.5 transition-opacity hover:opacity-100"
              style={{ opacity: activeShowSpecLayers ? 1 : 0.5 }}
            >
              <span
                aria-hidden
                className="inline-block h-2.5 w-2.5 rounded-[3px] border border-dashed"
                style={{
                  backgroundColor: activeShowSpecLayers
                    ? theme === 'dark'
                      ? 'rgba(56, 189, 248, 0.24)'
                      : 'rgba(14, 165, 233, 0.18)'
                    : 'transparent',
                  borderColor: '#0284C7',
                }}
              />
              <span style={{ color: palette.text }}>SW &amp; Spec Glass</span>
              <span className="font-mono text-[9px] opacity-75">Z+1/Z+2</span>
            </button>
          </div>
        )}

      {/* Corner minimap (shown automatically when zoomed in on wide desktop when CAD card is collapsed) */}
      {!isLayouting &&
        !cadControlsOpen &&
        isMinimapVisible &&
        layout &&
        (layout.zones.length > 0 || layout.blocks.length > 0) && (
          <IsoMinimap
            layout={layout}
            camera={camera}
            viewport={viewport}
            theme={theme}
            selectedEntityId={selectedEntityId}
            activeEntityIds={visibleActiveEntitySet}
            onNavigate={handleMinimapNavigate}
          />
        )}

      {/* Camera zoom toolbar (hidden on narrow mobile where pinch/preset bar takes center stage) */}
      <div
        data-iso-ui="camera-controls"
        className="hidden items-center gap-1 rounded-xl border p-1 shadow-lg backdrop-blur-md md:absolute md:bottom-4 md:right-4 md:z-10 md:flex"
        style={{
          backgroundColor: palette.pillBg,
          borderColor: palette.surfaceBorder,
          color: palette.text,
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          title="Zoom out"
          onClick={() => handleZoomBy(0.8)}
          className="rounded-lg p-1.5 transition hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Minus size={15} />
        </button>
        <span className="min-w-[44px] text-center font-mono text-[11px] font-medium tabular-nums">
          {zoomPercent}%
        </span>
        <button
          type="button"
          title="Zoom in"
          onClick={() => handleZoomBy(1.25)}
          className="rounded-lg p-1.5 transition hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Plus size={15} />
        </button>
        <div
          className="mx-0.5 h-4 w-px"
          style={{ backgroundColor: palette.surfaceBorder }}
        />
        <button
          type="button"
          title="Fit to view"
          onClick={handleFitToView}
          className="rounded-lg p-1.5 transition hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Maximize2 size={15} />
        </button>
        <button
          type="button"
          title="Reset camera"
          onClick={handleResetCamera}
          className="rounded-lg p-1.5 transition hover:bg-black/5 dark:hover:bg-white/10"
        >
          <RotateCcw size={15} />
        </button>
      </div>

      {/* Layout computing / empty state overlay */}
      {isLayouting && (
        <div
          data-iso-ui="loading"
          className="pointer-events-none absolute bottom-4 left-4 rounded-lg border px-2.5 py-1 font-mono text-[11px] shadow-sm backdrop-blur-sm"
          style={{
            backgroundColor: palette.pillBg,
            borderColor: palette.surfaceBorder,
            color: palette.mutedText,
          }}
        >
          Computing isometric layout…
        </div>
      )}

      {!isLayouting && layout && layout.zones.length === 0 && layout.blocks.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className="rounded-xl border px-4 py-3 text-sm shadow-sm"
            style={{
              backgroundColor: palette.pillBg,
              borderColor: palette.surfaceBorder,
              color: palette.mutedText,
            }}
          >
            No topology entities available at this zoom level.
          </div>
        </div>
      )}
    </div>
  );
};
