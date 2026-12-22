import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Crosshair, Maximize2, Minus, Plus } from 'lucide-react';
import {
  computeIsoLayout,
  computeStackFloorLiftY,
  resolveEffectiveLayoutMode,
  type IsoLayoutEdge,
  type IsoLayoutMode,
  type IsoLayoutNode,
  type IsoLayoutResult,
  type ResolvedIsoLayoutMode,
} from '../../layout/elkIsoLayout';
import {
  buildSpecCatalog,
  computeTraceHighlight,
  type PortDirection,
  type SpecCatalog,
  type TraceHighlightState,
} from '../../lib/specTrace';
import type { BusLink, Entity, Flow, FlowStep, PlaneId } from '../../schema/atlas';
import { IsoBlock, resolveEntityVisualKind, type CompareRole } from './IsoBlock';
import { IsoCadControls } from './IsoCadControls';
import { IsoDrilledChassis } from './IsoDrilledChassis';
import { resolveSculptureArchetype } from './IsoHardwareSculpture';
import { IsoLegend } from './IsoLegend';
import { IsoLevelBar } from './IsoLevelBar';
import {
  IsoLink,
  resolveEdgeLiftedGeometry,
  type FlowLinkRole,
  type FlowSpotlightWireMode,
} from './IsoLink';
import { IsoMinimap } from './IsoMinimap';
import {
  IsoEdgeBundlePopover,
  IsoEdgeTooltip,
  IsoNodeTooltip,
  IsoStepCaptionCard,
  type ScreenRect,
} from './IsoOverlays';
import { IsoZone } from './IsoZone';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  ISO_COS,
  ISO_SIN,
  computeFloatingPlaneLiftY,
  extrudeTopFace,
  getCadCounterTransform,
  getMacroNodeCalloutAnchorIso,
  hexToRgba,
  lodLabelFactor,
  pointsToSvgPath,
  quantizeScale,
  resolveWireStyleFamily,
  samplePointAlongPolyline,
  toIso,
  truncateText,
  type IsoPoint,
} from './isoMath';
import { IsoSvgDefs, resolveFloatingGlassMaterial } from './isoShaders';
import {
  resolveActiveStepNumbering,
  type CadViewPreset,
  type FlowContextMode,
} from '../../store/atlasStore';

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
  /** Spec Lens, Directional I/O Trace & Zoom-to-Selection props (100% dynamic via specCatalog). */
  specCatalog?: SpecCatalog;
  activeSpecLensId?: string | null;
  hoverSpecLensId?: string | null;
  hoverMatrixEntityId?: string | null;
  showSpecDots?: boolean;
  zoomToFocusNonce?: number;
  fitAllNonce?: number;
  /** Step Focus flow mode controls (Spotlight context, inactive wire mode, auto-frame pause & re-center). */
  flowContextMode?: FlowContextMode;
  hideInactiveFlowWires?: boolean;
  flowAutoFramePaused?: boolean;
  recenterFlowNonce?: number;
  onManualPanPause?: () => void;
  showLegend?: boolean;
  onSetShowLegend?: (show: boolean) => void;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onGoBack?: () => void;
  onGoForward?: () => void;
  onSetShowSpecDots?: (show: boolean) => void;
  onTriggerZoomToSelection?: () => void;
  onSetActiveSpecLensId?: (specId: string | null) => void;
  onClearTraceAndLens?: () => void;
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

const EMPTY_TRACE_HIGHLIGHT: TraceHighlightState = {
  mode: 'none',
  lensSpecId: null,
  lensColor: null,
  focusEntityId: null,
  focusBusId: null,
  litEntityIds: new Set<string>(),
  litBusIds: new Set<string>(),
  lensEntityNumbers: new Map<string, number>(),
  busDirections: new Map<string, PortDirection>(),
  busPortNumbers: new Map<string, number>(),
};

function getFloatingPlaneLiftY(
  node: Pick<
    IsoLayoutNode,
    | 'isFloatingGlassPlane'
    | 'elevationTier'
    | 'floatingLiftPx'
    | 'isStackedFloor'
    | 'stackFloorLevel'
    | 'stackFloorHeight'
  >,
  effectiveExplode: number,
  preset: CadViewPreset = 'isometric',
): number {
  if (node.isFloatingGlassPlane) {
    return computeFloatingPlaneLiftY(
      node.elevationTier,
      node.floatingLiftPx > 0 ? node.floatingLiftPx : undefined,
      effectiveExplode,
      preset,
    );
  }
  if (node.isStackedFloor) {
    return computeStackFloorLiftY(
      node.stackFloorLevel,
      node.stackFloorHeight,
      effectiveExplode,
      preset,
    );
  }
  return 0;
}

function computeProjectedSceneBounds(
  res: IsoLayoutResult,
  preset: CadViewPreset,
  effectiveExplode: number,
): IsoLayoutResult['bounds'] {
  const hasFloatingPlanes = res.blocks.some((b) => b.isFloatingGlassPlane);
  const isStackedFloors = Boolean(res.isStackedFloorLayout);
  if (preset === 'isometric' && effectiveExplode <= 0.01 && !hasFloatingPlanes && !isStackedFloors) {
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
    if (n.isStackedFloor && n.kind === 'zone') {
      const slabD = n.layerKind === 'physical-chassis' ? 14 : 6;
      const westEdge = toIso(n.rect.x, n.rect.y + n.rect.height, -slabD - 6);
      // Reserve full left-gutter leader (-62 from West tip, +24 below bevel) + max scaled floor header width (342) so headers NEVER clip on mobile!
      includeScreenPill(westEdge.x - 62, westEdge.y + liftY + 24, 342, 4, 24, 24);
    } else if (n.isFloatingGlassPlane && n.isoTopFace[0]) {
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
      } else if (effectiveExplode > 0 && !n.isStackedFloor) {
        includeIso(n.centerIso.x, n.isoTopFace[0].y - effectiveExplode * 52);
      }
    }
  }
  const edgesForBounds = res.isLayeredTierBoard && res.tierTrunks ? res.tierTrunks : res.edges;
  for (const e of edgesForBounds) {
    if (e.isCrossPlaneLink) continue;
    const lifted = resolveEdgeLiftedGeometry(e, effectiveExplode, preset);
    for (const pt of lifted.pointsIso) includeIso(pt.x, pt.y);
  }
  if (res.chassis) {
    const topFloorLift = res.chassis.isStackedFloorChassis
      ? computeStackFloorLiftY(
          Math.max(0, (res.chassis.stackFloorCount ?? 1) - 1),
          res.chassis.stackFloorHeight,
          effectiveExplode,
          preset,
        )
      : 0;
    if (!res.chassis.isStackedFloorChassis) {
      for (const pt of res.chassis.isoTopFace) includeIso(pt.x, pt.y);
      if (preset !== 'top-down') {
        for (const pt of res.chassis.isoLeftFace) includeIso(pt.x, pt.y);
        for (const pt of res.chassis.isoRightFace) includeIso(pt.x, pt.y);
      }
    }
    includeScreenPill(
      res.chassis.nameplateIso.x,
      res.chassis.nameplateIso.y + topFloorLift - (res.chassis.isStackedFloorChassis ? 68 : 24),
      165,
      165,
      36,
      20,
    );
    for (const port of res.chassis.boundaryPorts) {
      const portLift = res.chassis.isStackedFloorChassis
        ? computeStackFloorLiftY(
            port.internalFloorLevel,
            port.stackFloorHeight,
            effectiveExplode,
            preset,
          )
        : 0;
      const lateral = port.side === 'left' ? -155 : 155;
      includeIso(port.portIso.x + lateral, port.portIso.y + portLift);
    }
  }

  if (!Number.isFinite(minX)) {
    return res.bounds;
  }

  const pad = preset === 'top-down' ? 42 : isStackedFloors ? 22 : hasFloatingPlanes ? 24 : 30;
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
  specCatalog: specCatalogProp,
  activeSpecLensId = null,
  hoverSpecLensId = null,
  hoverMatrixEntityId = null,
  showSpecDots: showSpecDotsProp,
  zoomToFocusNonce,
  fitAllNonce,
  flowContextMode = 'focus',
  hideInactiveFlowWires = false,
  flowAutoFramePaused = false,
  recenterFlowNonce,
  onManualPanPause,
  showLegend: showLegendProp,
  onSetShowLegend,
  onSetShowSpecDots,
  onTriggerZoomToSelection,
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
  const [hoveredBusId, setHoveredBusId] = useState<string | null>(null);
  const [hoveredPortId, setHoveredPortId] = useState<string | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [bundlePopover, setBundlePopover] = useState<BundlePopoverState | null>(null);
  const [uncontrolledMode, setUncontrolledMode] = useState<IsoLayoutMode | null>(null);

  // Uncontrolled fallbacks for CAD Studio & Legend state when rendered standalone
  const [localExplode, setLocalExplode] = useState<number>(DEFAULT_EXPLODE_FACTOR);
  const [localShowSpecLayers, setLocalShowSpecLayers] = useState<boolean>(true);
  const [localHeatsink, setLocalHeatsink] = useState<boolean>(false);
  const [localXray, setLocalXray] = useState<boolean>(false);
  const [localCallouts, setLocalCallouts] = useState<boolean>(true);
  const [localShowSpecDots, setLocalShowSpecDots] = useState<boolean>(true);
  const [localLivePackets, setLocalLivePackets] = useState<boolean>(true);
  const [localViewPreset, setLocalViewPreset] = useState<CadViewPreset>('isometric');
  const [cadControlsOpen, setCadControlsOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 && !activeFlow : !activeFlow,
  );
  const [localLegendOpen, setLocalLegendOpen] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.innerWidth >= 1024 && window.innerHeight >= 760 && !activeFlow
      : !activeFlow,
  );
  const userToggledCadControlsRef = useRef<boolean>(false);
  const userToggledLegendRef = useRef<boolean>(false);
  const programmaticLegendTargetRef = useRef<boolean | null>(null);
  const prevShowLegendPropRef = useRef<boolean | undefined>(showLegendProp);
  const hasActiveFlowRef = useRef<boolean>(Boolean(activeFlow));
  hasActiveFlowRef.current = Boolean(activeFlow);

  const applyLegendOpen = useCallback(
    (next: boolean, fromUser: boolean) => {
      if (fromUser) {
        userToggledLegendRef.current = true;
        programmaticLegendTargetRef.current = null;
      } else if (onSetShowLegend) {
        programmaticLegendTargetRef.current = next;
      }
      if (onSetShowLegend) {
        onSetShowLegend(next);
      } else {
        setLocalLegendOpen(next);
      }
    },
    [onSetShowLegend],
  );
  const applyLegendOpenRef = useRef(applyLegendOpen);
  applyLegendOpenRef.current = applyLegendOpen;

  // Detect external user toggles of `showLegend` (e.g. pressing `L` keyboard shortcut in App)
  useEffect(() => {
    if (showLegendProp === undefined) return;
    if (prevShowLegendPropRef.current !== showLegendProp) {
      prevShowLegendPropRef.current = showLegendProp;
      if (programmaticLegendTargetRef.current === showLegendProp) {
        programmaticLegendTargetRef.current = null;
      } else {
        userToggledLegendRef.current = true;
      }
    }
  }, [showLegendProp]);

  const activeLegendOpen = showLegendProp ?? localLegendOpen;

  // Auto-collapse CAD Studio & Legend cards whenever a guided flow starts so left PCBs stay unobstructed
  const prevHasFlowRef = useRef<boolean>(Boolean(activeFlow));
  useEffect(() => {
    const hasFlow = Boolean(activeFlow);
    if (hasFlow !== prevHasFlowRef.current) {
      prevHasFlowRef.current = hasFlow;
      if (hasFlow) {
        setCadControlsOpen(false);
        applyLegendOpen(false, false);
      } else {
        if (!userToggledCadControlsRef.current) {
          setCadControlsOpen(viewport.width >= 720);
        }
        if (!userToggledLegendRef.current) {
          const winW = typeof window !== 'undefined' ? window.innerWidth : viewport.width;
          const winH = typeof window !== 'undefined' ? window.innerHeight : viewport.height;
          applyLegendOpen(winW >= 1024 && winH >= 760 && viewport.height >= 640, false);
        }
      }
    }
  }, [activeFlow, viewport.width, viewport.height, applyLegendOpen]);

  const activeExplodeFactor = explodeFactorProp ?? localExplode;
  const activeShowSpecLayers = showSpecLayersProp ?? localShowSpecLayers;
  const activeShowHeatsink = showHeatsinkProp ?? localHeatsink;
  const activeXrayMode = xrayModeProp ?? localXray;
  const activeShowCalloutLabels = showCalloutLabelsProp ?? localCallouts;
  const activeShowSpecDots = showSpecDotsProp ?? localShowSpecDots;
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
  const lastFramedStepKeyRef = useRef<string | null>(null);
  const flowAutoFramePausedRef = useRef<boolean>(flowAutoFramePaused);
  flowAutoFramePausedRef.current = flowAutoFramePaused;
  const computeStepFocusCameraRef = useRef<((res: IsoLayoutResult) => CameraState | null) | null>(
    null,
  );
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
        if (!userToggledLegendRef.current) {
          const winW = typeof window !== 'undefined' ? window.innerWidth : rect.width;
          const winH = typeof window !== 'undefined' ? window.innerHeight : rect.height;
          const shouldOpen = !hasActiveFlowRef.current && winW >= 1024 && winH >= 760 && rect.height >= 640;
          applyLegendOpenRef.current(shouldOpen, false);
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
    const reserveLeftCadCard = (cadControlsOpen || activeLegendOpen) && viewport.width >= 720;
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
  }, [cadControlsOpen, activeLegendOpen, viewport.width, viewport.height]);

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

  // Clear ephemeral popovers / hover on zoom level, active flow, or active step change
  useEffect(() => {
    setBundlePopover(null);
    setHoveredEntityId(null);
    setHoveredEdgeId(null);
    setHoveredBusId(null);
    setHoveredPortId(null);
  }, [zoomEntityId, activeLayoutMode, activeFlow?.id, activeStep?.id]);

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

  // Run async ELK isometric layout whenever graph inputs or stacked-floor preset toggle change
  const wantStackedTierFloors = activeViewPreset !== 'top-down';
  useEffect(() => {
    let cancelled = false;
    setIsLayouting(true);

    computeIsoLayout({
      entities,
      buses,
      zoomEntityId,
      activePlanes,
      mode: activeLayoutMode,
      stackedTierFloors: wantStackedTierFloors,
    })
      .then((res) => {
        if (cancelled) return;
        setLayout(res);
        setIsLayouting(false);

        const zoomKey = `${zoomEntityId ?? '__root__'}::${res.mode}::${res.isStackedFloorLayout ? 'stack' : 'flat'}::${entities.length}`;
        if (lastZoomKeyRef.current !== zoomKey) {
          lastZoomKeyRef.current = zoomKey;
          cancelAnimation();
          const stepCam =
            hasActiveFlowRef.current && !flowAutoFramePausedRef.current
              ? computeStepFocusCameraRef.current?.(res) ?? null
              : null;
          if (stepCam) {
            userAdjustedCameraRef.current = true;
            setCamera(stepCam);
          } else {
            userAdjustedCameraRef.current = false;
            const projBounds = computeProjectedSceneBounds(
              res,
              activeViewPreset,
              effectiveExplodeFactor,
            );
            setCamera(computeFitCameraRef.current(projBounds));
          }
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
  }, [entities, buses, zoomEntityId, activePlanes, activeLayoutMode, wantStackedTierFloors]);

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
    const prevPreset = prevPresetRef.current;
    if (prevPreset === activeViewPreset) return;
    prevPresetRef.current = activeViewPreset;
    // On layered-tier boards, toggling Isometric <-> Top-Down triggers an async re-layout
    // (Z-Stacked Floors <-> Flat Horizontal Bands); let the fresh layout fit the camera cleanly!
    if (
      layout?.isLayeredTierBoard &&
      (prevPreset === 'top-down') !== (activeViewPreset === 'top-down')
    ) {
      cancelAnimation();
      userAdjustedCameraRef.current = false;
      return;
    }
    if (!projectedBounds) return;
    userAdjustedCameraRef.current = false;
    animateCameraTo(computeFitCamera(projectedBounds), 320);
  }, [activeViewPreset, layout?.isLayeredTierBoard, projectedBounds, computeFitCamera, animateCameraTo, cancelAnimation]);

  // Keep initial fit exact if container resizes before the user manually pans/zooms
  useEffect(() => {
    if (!projectedBounds || userAdjustedCameraRef.current) return;
    if (hasActiveFlowRef.current) return;
    cancelAnimation();
    setCamera(computeFitCamera(projectedBounds));
  }, [projectedBounds, computeFitCamera, cancelAnimation]);

  // Smoothly re-frame camera when Inspector drawer or Left Rail (CAD Studio / Legend) toggles width significantly
  const hasLeftRailOpen = cadControlsOpen || activeLegendOpen;
  const prevPanelLayoutRef = useRef<{ width: number; railOpen: boolean }>({
    width: viewport.width,
    railOpen: hasLeftRailOpen,
  });
  useEffect(() => {
    const prev = prevPanelLayoutRef.current;
    const widthChanged = Math.abs(prev.width - viewport.width) > 90;
    const railToggled = prev.railOpen !== hasLeftRailOpen;
    if (!widthChanged && !railToggled) return;
    prevPanelLayoutRef.current = { width: viewport.width, railOpen: hasLeftRailOpen };
    if (!projectedBounds) return;
    if (hasActiveFlowRef.current) {
      if (!flowAutoFramePausedRef.current && layout) {
        const stepCam = computeStepFocusCameraRef.current?.(layout) ?? null;
        if (stepCam) {
          animateCameraTo(stepCam, 240);
        }
      }
      return;
    }
    if (!userAdjustedCameraRef.current) return;
    userAdjustedCameraRef.current = false;
    animateCameraTo(computeFitCamera(projectedBounds), 240);
  }, [viewport.width, hasLeftRailOpen, projectedBounds, layout, computeFitCamera, animateCameraTo]);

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

  // Numbered Step Trail Badges (1..K) + Previous/Next Step resolution across L1/L2/L3
  const {
    stepSequenceNumbersByNodeId,
    activeStepDisplayNumber,
    totalVisibleSteps,
    prevStepVisibleFocusId,
    nextStepVisibleFocusId,
    prevVisibleStep,
    nextVisibleStep,
  } = useMemo(() => {
    const byNode = new Map<string, number[]>();
    if (!activeFlow || activeFlow.steps.length === 0) {
      return {
        stepSequenceNumbersByNodeId: byNode,
        activeStepDisplayNumber: 1,
        totalVisibleSteps: 1,
        prevStepVisibleFocusId: null as string | null,
        nextStepVisibleFocusId: null as string | null,
        prevVisibleStep: null as FlowStep | null,
        nextVisibleStep: null as FlowStep | null,
      };
    }

    const numbering = resolveActiveStepNumbering(
      activeFlow,
      activeStepIndex,
      null,
      {},
      visibleStepIndices,
    );
    const ordered = numbering.visibleIndices;
    const pos = numbering.displayNumber - 1;

    const prevStepObj = pos > 0 ? activeFlow.steps[ordered[pos - 1]] ?? null : null;
    const nextStepObj =
      pos >= 0 && pos < ordered.length - 1 ? activeFlow.steps[ordered[pos + 1]] ?? null : null;

    let prevVisId: string | null = null;
    let nextVisId: string | null = null;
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
      if (nextStepObj) {
        nextVisId =
          layout.descendantToVisibleMap[nextStepObj.focusEntityId] ??
          (layout.nodesById[nextStepObj.focusEntityId] ? nextStepObj.focusEntityId : null);
      }
    }

    return {
      stepSequenceNumbersByNodeId: byNode,
      activeStepDisplayNumber: pos + 1,
      totalVisibleSteps: Math.max(1, ordered.length),
      prevStepVisibleFocusId: prevVisId,
      nextStepVisibleFocusId: nextVisId,
      prevVisibleStep: prevStepObj,
      nextVisibleStep: nextStepObj,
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

  const prevStepLinkSet = useMemo(() => {
    const set = new Set<string>();
    if (!prevVisibleStep) return set;
    for (const id of prevVisibleStep.activeLinkIds) {
      if (!activeLinkSet.has(id)) set.add(id);
    }
    return set;
  }, [prevVisibleStep, activeLinkSet]);

  const nextStepLinkSet = useMemo(() => {
    const set = new Set<string>();
    if (!nextVisibleStep) return set;
    for (const id of nextVisibleStep.activeLinkIds) {
      if (!activeLinkSet.has(id)) set.add(id);
    }
    return set;
  }, [nextVisibleStep, activeLinkSet]);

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
  const isStepFocusActive = Boolean(
    activeFlow && hasActiveFlowStep && !hasCompareMode && flowContextMode === 'focus',
  );
  const flowSpotlightWireMode: FlowSpotlightWireMode =
    !activeFlow || !hasActiveFlowStep || hasCompareMode
      ? 'none'
      : flowContextMode === 'full'
        ? 'full'
        : hideInactiveFlowWires
          ? 'focus-hidden'
          : 'focus-hairline';

  // Dynamically build/consume SpecCatalog and compute TraceHighlight across ALL 3 levels (L1/L2/L3)
  const resolvedSpecCatalog = useMemo(
    () => specCatalogProp ?? buildSpecCatalog(entities, buses),
    [specCatalogProp, entities, buses],
  );

  const visibleEntityIds = useMemo(() => {
    if (!layout) return [] as string[];
    return [
      ...layout.zones.map((z) => z.entity.id),
      ...layout.blocks.map((b) => b.entity.id),
    ];
  }, [layout]);

  const traceHighlight: TraceHighlightState = useMemo(() => {
    if (!layout) return EMPTY_TRACE_HIGHLIGHT;
    if (hasCompareMode && !activeSpecLensId && !hoverSpecLensId) {
      return EMPTY_TRACE_HIGHLIGHT;
    }
    return computeTraceHighlight({
      entities,
      buses,
      specCatalog: resolvedSpecCatalog,
      visibleEntityIds,
      visibleEdges: layout.edges,
      activeFlowId: activeFlow?.id ?? (hasActiveFlowStep ? '__active_flow__' : null),
      activeSpecLensId,
      hoverSpecLensId,
      hoverMatrixEntityId,
      selectedEntityId,
      selectedBusId: selectedLinkId,
    });
  }, [
    layout,
    hasCompareMode,
    activeSpecLensId,
    hoverSpecLensId,
    entities,
    buses,
    resolvedSpecCatalog,
    visibleEntityIds,
    activeFlow?.id,
    hasActiveFlowStep,
    hoverMatrixEntityId,
    selectedEntityId,
    selectedLinkId,
  ]);

  // Precompute up to 4 governing spec dot colors per visible entity
  const specDotColorsByEntityId = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const eid of visibleEntityIds) {
      const specIds = resolvedSpecCatalog.specIdsByEntityId.get(eid);
      if (!specIds || specIds.length === 0) continue;
      const colors: string[] = [];
      for (const sid of specIds) {
        const spec = resolvedSpecCatalog.byId.get(sid);
        if (spec) colors.push(spec.color);
        if (colors.length >= 4) break;
      }
      if (colors.length > 0) map.set(eid, colors);
    }
    return map;
  }, [visibleEntityIds, resolvedSpecCatalog]);

  // Keep ancestor PCB zones un-dimmed whenever a child chip inside them is lit by Spec Lens or I/O Trace
  const traceAncestorZoneSet = useMemo(() => {
    const set = new Set<string>();
    if (!layout || traceHighlight.mode === 'none') return set;
    for (const id of traceHighlight.litEntityIds) {
      let cur = layout.nodesById[id]?.visibleParentId ?? null;
      while (cur) {
        set.add(cur);
        cur = layout.nodesById[cur]?.visibleParentId ?? null;
      }
    }
    return set;
  }, [layout, traceHighlight]);

  // Compute de-overlapped circular port badge anchors (`①..⑨`) along each traced wire exiting the focused block
  // (guaranteed zero overlap with sibling port badges AND zero overlap with visible block/zone callout pills across L1/L2/L3!)
  const portAnchorLodScale = quantizeScale(camera.scale);
  const portAnchorPointsByEdgeId = useMemo(() => {
    const map = new Map<string, IsoPoint>();
    if (!layout || traceHighlight.mode !== 'trace' || !traceHighlight.focusEntityId) {
      return map;
    }

    const focusId = traceHighlight.focusEntityId;
    const m = presetMatrix;
    const det = m.a * m.d - m.b * m.c;
    const safeDet = Math.abs(det) > 1e-6 ? det : 1;
    const toProj = (pt: IsoPoint): IsoPoint => ({
      x: m.a * pt.x + m.c * pt.y,
      y: m.b * pt.x + m.d * pt.y,
    });
    const fromProj = (pt: IsoPoint): IsoPoint => ({
      x: (m.d * pt.x - m.c * pt.y) / safeDet,
      y: (-m.b * pt.x + m.a * pt.y) / safeDet,
    });

    const portBadgeFactor = lodLabelFactor(portAnchorLodScale, 10.5, 1.42, 10.4);
    const badgeR = 10.4 * portBadgeFactor;
    const scaleGuard = Math.max(portAnchorLodScale, 0.42);
    const marginWorld = Math.max(8, 8 / scaleGuard);
    const minSep = Math.max(26 / scaleGuard, 2 * badgeR + marginWorld);
    const pillClear = badgeR + marginWorld;

    // 1. Collect all visible block & zone callout pill bounding boxes in post-matrix coordinates
    interface PillObstacle {
      cx: number;
      cy: number;
      halfW: number;
      halfH: number;
    }
    const pillObstacles: PillObstacle[] = [];

    for (const block of layout.blocks) {
      const ent = block.entity;
      const isMacro = Boolean(block.isMacroAssembly);
      const isGlass = Boolean(block.isFloatingGlassPlane);
      const canDrill = block.isCollapsed && block.totalDescendantCount > 0;
      const dotCount = activeShowSpecDots
        ? Math.min(4, specDotColorsByEntityId.get(ent.id)?.length ?? 0)
        : 0;
      const dotsW = dotCount > 0 ? dotCount * 8.0 + 4 : 0;
      const rawShort = ent.shortLabel || ent.name;

      if (isGlass) {
        const isLit = traceHighlight.litEntityIds.has(ent.id);
        if (!activeShowSpecLayers && !isLit && visibleSelectedId !== ent.id) continue;
        const glass = resolveFloatingGlassMaterial(block.layerKind, ent.planeTags, theme);
        const liftY = getFloatingPlaneLiftY(block, effectiveExplodeFactor, activeViewPreset);
        const anchorIso = getMacroNodeCalloutAnchorIso(block.rect, {
          isFloatingGlassPlane: true,
          layerKind: block.layerKind,
        });
        const label = truncateText(rawShort.toUpperCase(), 18);
        const countText = canDrill ? `+${block.totalDescendantCount}` : '';
        const factor = lodLabelFactor(portAnchorLodScale, 9.5, 1.44, 10.0);
        const tagW = Math.max(24, Math.ceil(glass.tag.length * 5.2) + 10);
        const labelW = Math.ceil(label.length * 5.85) + 6;
        const countW = countText ? Math.max(21, countText.length * 5.4 + 8) : 0;
        const zoomW = canDrill ? 14 : 0;
        const pillW = 14 + tagW + 8 + labelW + (countW > 0 ? countW + 4 : 0) + zoomW + dotsW + 6;
        const p = toProj({ x: anchorIso.x, y: anchorIso.y + liftY });
        pillObstacles.push({
          cx: p.x,
          cy: p.y - 2,
          halfW: (pillW * 0.5) * factor,
          halfH: (21 * 0.5) * factor + 4,
        });
        continue;
      }

      const archetype = resolveSculptureArchetype(ent);
      const kindMeta = resolveEntityVisualKind(ent);
      const isPhysicalInterconnect = isMacro && block.layerKind === 'physical-interconnect';
      const macroPcbThickness = isPhysicalInterconnect ? 10 : 12;
      const isStackedCube = ent.visualArchetype === 'hbf-cube';
      const componentTopZ = isMacro
        ? isPhysicalInterconnect
          ? macroPcbThickness + 22
          : macroPcbThickness + (isStackedCube ? 30 : 20) + effectiveExplodeFactor * 26
        : archetype === 'dram-dimm'
          ? 42 + effectiveExplodeFactor * 20
          : kindMeta.kind === 'software-fw'
            ? 22 + effectiveExplodeFactor * 30
            : 17 + effectiveExplodeFactor * 32;

      const anchorIso = isMacro
        ? getMacroNodeCalloutAnchorIso(block.rect, {
            isFloatingGlassPlane: false,
            layerKind: block.layerKind,
          })
        : toIso(
            block.rect.x + block.rect.width * 0.42,
            block.rect.y + block.rect.height * 0.38,
            componentTopZ + 8,
          );

      const label = truncateText(rawShort.toUpperCase(), isMacro ? 20 : 18);
      const countText = canDrill ? `+${block.totalDescendantCount}` : '';
      const fontPx = isMacro ? 10.2 : 9.3;
      const factor = lodLabelFactor(
        portAnchorLodScale,
        fontPx,
        isMacro ? 1.48 : 1.38,
        isMacro ? 10.4 : 9.4,
      );
      const labelW = Math.ceil(label.length * (isMacro ? 6.25 : 5.75)) + 6;
      const countW = countText ? Math.max(22, countText.length * 5.6 + 8) : 0;
      const zoomW = canDrill ? 15 : 0;
      const pillW = 15 + labelW + (countW > 0 ? countW + 4 : 0) + zoomW + dotsW + 6;
      const pillH = isMacro ? 21 : 19;
      const p = toProj(anchorIso);
      // Account for hover/focus upward elevation (-4..-6px)
      pillObstacles.push({
        cx: p.x,
        cy: p.y - 3,
        halfW: (pillW * 0.5) * factor,
        halfH: (pillH * 0.5) * factor + 5,
      });
    }

    for (const zone of layout.zones) {
      const ent = zone.entity;
      const topEdgeMid = toIso(
        zone.rect.x + Math.min(zone.rect.width * 0.24, 56),
        zone.rect.y,
        0,
      );
      const rawLabel = (ent.shortLabel || ent.name).toUpperCase();
      const pillLabel = truncateText(rawLabel, 22);
      const countBadgeText = zone.totalDescendantCount > 0 ? `+${zone.totalDescendantCount}` : '';
      const pillFontPx = 10.0;
      const maxPillScale = zone.isOverviewZone ? 1.54 : 1.26;
      const pillFactor = lodLabelFactor(
        portAnchorLodScale,
        pillFontPx,
        maxPillScale,
        zone.isOverviewZone ? 10.4 : 9.4,
      );
      const subZoneLift = zone.depth > 1 && effectiveExplodeFactor > 0 ? effectiveExplodeFactor * 14 : 0;
      const pillLiftY =
        (zone.isOverviewZone ? 14 : 9) * pillFactor +
        (pillFactor > 1.35 ? 8 * (pillFactor - 1.35) : 0) +
        subZoneLift;
      const labelW = Math.min(180, Math.max(52, Math.ceil(pillLabel.length * 6.35) + 12));
      const countW = countBadgeText
        ? Math.max(23, Math.ceil(countBadgeText.length * 5.8) + 8)
        : 0;
      const zoomW = zone.totalDescendantCount > 0 ? 18 : 0;
      const dotCount = activeShowSpecDots
        ? Math.min(4, specDotColorsByEntityId.get(ent.id)?.length ?? 0)
        : 0;
      const dotsW = dotCount > 0 ? dotCount * 8.0 + 4 : 0;
      const totalPillW = 14 + labelW + countW + zoomW + dotsW + 6;
      const p = toProj({ x: topEdgeMid.x, y: topEdgeMid.y - pillLiftY });
      pillObstacles.push({
        cx: p.x,
        cy: p.y,
        halfW: (totalPillW * 0.5) * pillFactor,
        halfH: (20.5 * 0.5) * pillFactor + 3,
      });
    }

    // 2. Choose initial collision-aware anchor along each traced wire (~46..62 world units from focused block)
    const entries: Array<{ edgeId: string; x: number; y: number }> = [];

    const scoreCandidate = (pt: IsoPoint, existing: Array<{ x: number; y: number }>, prefPenalty: number) => {
      let cost = prefPenalty;
      for (const ob of pillObstacles) {
        const ox = ob.halfW + pillClear - Math.abs(pt.x - ob.cx);
        const oy = ob.halfH + pillClear - Math.abs(pt.y - ob.cy);
        if (ox > 0 && oy > 0) {
          cost += 120 + Math.min(ox, oy) * 18;
        }
      }
      for (const other of existing) {
        const d = Math.hypot(pt.x - other.x, pt.y - other.y);
        if (d < minSep) {
          cost += 90 + (minSep - d) * 14;
        }
      }
      return cost;
    };

    for (const edge of layout.edges) {
      const portNum =
        traceHighlight.busPortNumbers.get(edge.id) ??
        edge.busIds
          .map((bid) => traceHighlight.busPortNumbers.get(bid))
          .find((n): n is number => n !== undefined);
      if (portNum === undefined || edge.pointsIso.length < 2) continue;

      const pts = resolveEdgeLiftedGeometry(
        edge,
        effectiveExplodeFactor,
        activeViewPreset,
      ).pointsIso;

      const atStart = edge.sourceVisibleId === focusId;
      let totalLen = 0;
      for (let i = 1; i < pts.length; i++) {
        totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      }

      // Candidate offsets along the wire (favoring 46-62 world units clamped to [0.18, 0.55] of wire length)
      const candidateDists = [
        Math.max(totalLen * 0.18, Math.min(totalLen * 0.55, 54)),
        Math.max(totalLen * 0.18, Math.min(totalLen * 0.55, 62)),
        Math.max(totalLen * 0.18, Math.min(totalLen * 0.55, 46)),
        totalLen * 0.38,
        totalLen * 0.48,
        totalLen * 0.55,
        totalLen * 0.24,
        totalLen * 0.18,
      ];

      let bestPt: IsoPoint | null = null;
      let bestCost = Number.POSITIVE_INFINITY;
      candidateDists.forEach((dist, idx) => {
        const raw = samplePointAlongPolyline(pts, atStart, dist, 0.16, 0.58);
        if (!raw) return;
        const proj = toProj(raw);
        const cost = scoreCandidate(proj, entries, idx * 2.5);
        if (cost < bestCost) {
          bestCost = cost;
          bestPt = proj;
        }
      });

      if (!bestPt) continue;
      entries.push({
        edgeId: edge.id,
        x: (bestPt as IsoPoint).x,
        y: (bestPt as IsoPoint).y,
      });
    }

    // 3. Multi-pass de-collision solver: pairwise badge separation + visible pill-box avoidance
    for (let iter = 0; iter < 24; iter++) {
      let moved = false;

      // (a) Enforce pairwise center-to-center separation >= minSep
      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          const a = entries[i];
          const b = entries[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist < minSep) {
            const safeDist = dist < 0.01 ? 1 : dist;
            const angle = (i * 1.17 + j * 0.73) % (Math.PI * 2);
            const ux = dist < 0.01 ? Math.cos(angle) : dx / safeDist;
            const uy = dist < 0.01 ? Math.sin(angle) : dy / safeDist;
            const push = (minSep - dist + 1.2) * 0.52;
            a.x -= ux * push;
            a.y -= uy * push;
            b.x += ux * push;
            b.y += uy * push;
            moved = true;
          }
        }
      }

      // (b) Push any colliding badge cleanly outside every visible block/zone callout pill
      for (const entry of entries) {
        for (const ob of pillObstacles) {
          const dx = entry.x - ob.cx;
          const dy = entry.y - ob.cy;
          const reqX = ob.halfW + pillClear;
          const reqY = ob.halfH + pillClear;
          const penX = reqX - Math.abs(dx);
          const penY = reqY - Math.abs(dy);
          if (penX > 0 && penY > 0) {
            if (penY <= penX) {
              entry.y = ob.cy + (dy >= 0 ? reqY + 1.5 : -(reqY + 1.5));
            } else {
              entry.x = ob.cx + (dx >= 0 ? reqX + 1.5 : -(reqX + 1.5));
            }
            moved = true;
          }
        }
      }

      if (!moved) break;
    }

    for (const item of entries) {
      map.set(item.edgeId, fromProj({ x: item.x, y: item.y }));
    }
    return map;
  }, [
    layout,
    traceHighlight,
    presetMatrix,
    portAnchorLodScale,
    activeShowSpecDots,
    specDotColorsByEntityId,
    activeShowSpecLayers,
    visibleSelectedId,
    theme,
    effectiveExplodeFactor,
    activeViewPreset,
  ]);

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
    for (const t of layout.tierTrunks ?? []) map.set(t.id, t);
    return map;
  }, [layout]);

  const busById = useMemo(() => new Map(buses.map((b) => [b.id, b])), [buses]);

  // Step Focus Auto-Frame Camera: computes the tightest legible framing around the step's active
  // visible entities (resolved through layout.descendantToVisibleMap) + active step wires, with
  // generous breathing padding respecting HUD bars, left rail, and inspector drawer.
  const computeStepFocusCamera = useCallback(
    (targetLayout: IsoLayoutResult): CameraState | null => {
      if (!activeFlow || !hasActiveFlowStep) return null;

      const nodeIds = new Set<string>();
      const mapAndAdd = (id: string | null | undefined) => {
        if (!id) return;
        const vis =
          targetLayout.descendantToVisibleMap[id] ??
          (targetLayout.nodesById[id] ? id : null);
        if (vis && targetLayout.nodesById[vis]) {
          nodeIds.add(vis);
        }
      };

      mapAndAdd(resolvedFocusId);
      for (const id of resolvedActiveEntityIds) {
        mapAndAdd(id);
      }

      const m = presetMatrix;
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

      for (const id of nodeIds) {
        const n = targetLayout.nodesById[id];
        if (!n) continue;
        const liftY = getFloatingPlaneLiftY(n, effectiveExplodeFactor, activeViewPreset);
        for (const pt of n.isoTopFace) includeIso(pt.x, pt.y + liftY);
        if (activeViewPreset !== 'top-down') {
          for (const pt of n.isoLeftFace) includeIso(pt.x, pt.y + liftY);
          for (const pt of n.isoRightFace) includeIso(pt.x, pt.y + liftY);
        }
        includeIso(n.centerIso.x, n.centerIso.y + liftY);
      }

      // Include active step edges (and active boundary ports if drilled) so the whole hop corridor fits
      for (const edge of targetLayout.edges) {
        if (!edge.busIds.some((bid) => activeLinkSet.has(bid))) continue;
        const pts = resolveEdgeLiftedGeometry(
          edge,
          effectiveExplodeFactor,
          activeViewPreset,
        ).pointsIso;
        for (const pt of pts) includeIso(pt.x, pt.y);
      }

      if (targetLayout.chassis) {
        for (const port of targetLayout.chassis.boundaryPorts) {
          if (!port.busIds.some((bid) => activeLinkSet.has(bid))) continue;
          const pLift = targetLayout.chassis.isStackedFloorChassis
            ? computeStackFloorLiftY(
                port.internalFloorLevel,
                port.stackFloorHeight,
                effectiveExplodeFactor,
                activeViewPreset,
              )
            : 0;
          for (const pt of port.pointsIso) includeIso(pt.x, pt.y + pLift);
        }
      }

      if (!Number.isFinite(minX)) {
        const fallback = computeProjectedSceneBounds(
          targetLayout,
          activeViewPreset,
          effectiveExplodeFactor,
        );
        return computeFitCamera(fallback);
      }

      // Generous padding so focus ring, hop markers, callout pills, and step caption card have room
      const padX = nodeIds.size <= 1 ? 155 : 135;
      const padY = nodeIds.size <= 1 ? 135 : 118;
      minX -= padX;
      minY -= padY;
      maxX += padX;
      maxY += padY;

      const boxW = Math.max(220, maxX - minX);
      const boxH = Math.max(180, maxY - minY);
      const { availW, availH, screenCenterX, screenCenterY } = getSafeViewportCenter();
      const targetScale = Math.max(
        0.24,
        Math.min(1.26, Math.min(availW / boxW, availH / boxH)),
      );
      const cx = (minX + maxX) * 0.5;
      const cy = (minY + maxY) * 0.5;

      return {
        x: screenCenterX - cx * targetScale,
        y: screenCenterY - cy * targetScale,
        scale: targetScale,
      };
    },
    [
      activeFlow,
      hasActiveFlowStep,
      resolvedFocusId,
      resolvedActiveEntityIds,
      activeLinkSet,
      presetMatrix,
      effectiveExplodeFactor,
      activeViewPreset,
      computeFitCamera,
      getSafeViewportCenter,
    ],
  );
  computeStepFocusCameraRef.current = computeStepFocusCamera;

  const stepFrameKey =
    activeFlow && hasActiveFlowStep
      ? `${activeFlow.id}::${activeStep?.id ?? activeStepIndex}::${zoomEntityId ?? '__root__'}::${effectiveMode}`
      : null;

  // Auto-frame camera smoothly on every step change (paused when user manually pans until next step or Re-center)
  useEffect(() => {
    if (!stepFrameKey) {
      lastFramedStepKeyRef.current = null;
      return;
    }
    if (isLayouting || !layout) return;
    // Wait until async layout matches the current zoomEntityId before framing!
    const layoutZoomId = layout.chassis?.entity.id ?? null;
    if (layoutZoomId !== zoomEntityId) return;
    if (flowAutoFramePaused) return;
    if (lastFramedStepKeyRef.current === stepFrameKey) return;

    lastFramedStepKeyRef.current = stepFrameKey;
    const stepCam = computeStepFocusCamera(layout);
    if (!stepCam) return;
    userAdjustedCameraRef.current = true;
    animateCameraTo(stepCam, 380);
  }, [
    stepFrameKey,
    isLayouting,
    layout,
    zoomEntityId,
    flowAutoFramePaused,
    computeStepFocusCamera,
    animateCameraTo,
  ]);

  // React to explicit Re-center clicks from StepScrubber
  const lastHandledRecenterNonceRef = useRef<number>(recenterFlowNonce ?? 0);
  useEffect(() => {
    if (recenterFlowNonce === undefined) return;
    if (recenterFlowNonce === lastHandledRecenterNonceRef.current) return;
    if (isLayouting || !layout) return;
    lastHandledRecenterNonceRef.current = recenterFlowNonce;
    lastFramedStepKeyRef.current = stepFrameKey;
    const stepCam = computeStepFocusCamera(layout);
    if (stepCam) {
      userAdjustedCameraRef.current = true;
      animateCameraTo(stepCam, 360);
    }
  }, [recenterFlowNonce, isLayouting, layout, stepFrameKey, computeStepFocusCamera, animateCameraTo]);

  // Smooth wheel zoom centered on pointer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      // Allow scrolling inside interactive popovers & left rail without zooming the canvas
      if (
        (e.target as Element | null)?.closest(
          '[data-iso-ui="bundle-popover"],[data-iso-ui="left-rail"],[data-iso-ui="step-caption-card"]',
        )
      ) {
        return;
      }
      e.preventDefault();
      cancelAnimation();
      userAdjustedCameraRef.current = true;
      if (hasActiveFlowRef.current) {
        onManualPanPause?.();
      }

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
  }, [cancelAnimation, onManualPanPause]);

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
      if (hasActiveFlowRef.current) {
        onManualPanPause?.();
      }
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
    setHoveredBusId(null);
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

  const handleFitToView = useCallback(() => {
    if (!projectedBounds) return;
    userAdjustedCameraRef.current = false;
    animateCameraTo(computeFitCamera(projectedBounds), 320);
  }, [projectedBounds, animateCameraTo, computeFitCamera]);

  const hasZoomSelectionTarget = useMemo(() => {
    if (!layout) return false;
    if (traceHighlight.mode !== 'none' && traceHighlight.litEntityIds.size > 0) return true;
    if (visibleSelectedId && layout.nodesById[visibleSelectedId]) return true;
    if (visibleFocusId && layout.nodesById[visibleFocusId]) return true;
    if (selectedLinkId) return true;
    return false;
  }, [layout, traceHighlight, visibleSelectedId, visibleFocusId, selectedLinkId]);

  const handleZoomToSelection = useCallback(
    (notifyParent = false) => {
      if (!layout) return;
      const targetNodeIds = new Set<string>();
      if (traceHighlight.mode !== 'none' && traceHighlight.litEntityIds.size > 0) {
        for (const id of traceHighlight.litEntityIds) {
          if (layout.nodesById[id]) targetNodeIds.add(id);
        }
      }
      if (targetNodeIds.size === 0 && visibleSelectedId && layout.nodesById[visibleSelectedId]) {
        targetNodeIds.add(visibleSelectedId);
      }
      if (targetNodeIds.size === 0 && visibleFocusId && layout.nodesById[visibleFocusId]) {
        targetNodeIds.add(visibleFocusId);
      }

      const m = presetMatrix;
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

      for (const id of targetNodeIds) {
        const n = layout.nodesById[id];
        if (!n) continue;
        const liftY = getFloatingPlaneLiftY(n, effectiveExplodeFactor, activeViewPreset);
        for (const pt of n.isoTopFace) includeIso(pt.x, pt.y + liftY);
        if (activeViewPreset !== 'top-down') {
          for (const pt of n.isoLeftFace) includeIso(pt.x, pt.y + liftY);
          for (const pt of n.isoRightFace) includeIso(pt.x, pt.y + liftY);
        }
        includeIso(n.centerIso.x, n.centerIso.y + liftY);
      }

      // Include lit wires or selected wire so the full trace corridor frames cleanly
      for (const edge of layout.edges) {
        const edgeMatches =
          (traceHighlight.mode !== 'none' &&
            (traceHighlight.litBusIds.has(edge.id) ||
              edge.busIds.some((bid) => traceHighlight.litBusIds.has(bid)))) ||
          (selectedLinkId !== null && edge.busIds.includes(selectedLinkId));
        if (!edgeMatches) continue;
        const pts = resolveEdgeLiftedGeometry(
          edge,
          effectiveExplodeFactor,
          activeViewPreset,
        ).pointsIso;
        for (const pt of pts) includeIso(pt.x, pt.y);
      }

      if (!Number.isFinite(minX)) {
        handleFitToView();
        return;
      }

      // Generous padding >= 100px so callout pills, spec dots, and port badges breathe cleanly
      const pad = 115;
      minX -= pad;
      minY -= pad;
      maxX += pad;
      maxY += pad;
      const boxW = Math.max(120, maxX - minX);
      const boxH = Math.max(120, maxY - minY);
      const { availW, availH, screenCenterX, screenCenterY } = getSafeViewportCenter();
      const targetScale = Math.max(
        0.2,
        Math.min(1.42, Math.min(availW / boxW, availH / boxH)),
      );
      const cx = (minX + maxX) * 0.5;
      const cy = (minY + maxY) * 0.5;

      userAdjustedCameraRef.current = true;
      animateCameraTo(
        {
          x: screenCenterX - cx * targetScale,
          y: screenCenterY - cy * targetScale,
          scale: targetScale,
        },
        340,
      );

      if (notifyParent && onTriggerZoomToSelection) {
        skipNextZoomNonceRef.current = (zoomToFocusNonce ?? 0) + 1;
        onTriggerZoomToSelection();
      }
    },
    [
      layout,
      traceHighlight,
      visibleSelectedId,
      visibleFocusId,
      selectedLinkId,
      presetMatrix,
      effectiveExplodeFactor,
      activeViewPreset,
      getSafeViewportCenter,
      animateCameraTo,
      handleFitToView,
      onTriggerZoomToSelection,
      zoomToFocusNonce,
    ],
  );

  // React to external `zoomToFocusNonce` increments (e.g. clicking a peer chip in Inspector!)
  const lastHandledZoomNonceRef = useRef<number>(zoomToFocusNonce ?? 0);
  const skipNextZoomNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (zoomToFocusNonce === undefined) return;
    if (zoomToFocusNonce === lastHandledZoomNonceRef.current) return;
    if (skipNextZoomNonceRef.current === zoomToFocusNonce) {
      lastHandledZoomNonceRef.current = zoomToFocusNonce;
      skipNextZoomNonceRef.current = null;
      return;
    }
    if (isLayouting || !layout) return;
    lastHandledZoomNonceRef.current = zoomToFocusNonce;
    handleZoomToSelection(false);
  }, [zoomToFocusNonce, isLayouting, layout, handleZoomToSelection]);

  // React to external `fitAllNonce` increments (e.g. pressing `0` or app-wide `Reset View`)
  const lastHandledFitAllNonceRef = useRef<number>(fitAllNonce ?? 0);
  useEffect(() => {
    if (fitAllNonce === undefined) return;
    if (fitAllNonce === lastHandledFitAllNonceRef.current) return;
    if (isLayouting || !projectedBounds) return;
    lastHandledFitAllNonceRef.current = fitAllNonce;
    handleFitToView();
  }, [fitAllNonce, isLayouting, projectedBounds, handleFitToView]);

  const handleZoomBy = (factor: number) => {
    userAdjustedCameraRef.current = true;
    if (hasActiveFlowRef.current) {
      onManualPanPause?.();
    }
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
    setBundlePopover(null);
    userAdjustedCameraRef.current = false;
    if (onResetCadView) {
      onResetCadView();
      if (zoomEntityId !== null || activeLayoutMode !== 'auto') {
        return;
      }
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
      if (hasActiveFlowRef.current) {
        onManualPanPause?.();
      }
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
      onManualPanPause,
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

  // Quick-jump chip click: selects the assembly & smoothly focuses it on canvas
  const handleQuickFocusEntity = useCallback(
    (entityId: string) => {
      handleSelectEntity(entityId);
      if (!layout) return;
      const targetNode =
        layout.nodesById[entityId] ??
        (layout.descendantToVisibleMap[entityId]
          ? layout.nodesById[layout.descendantToVisibleMap[entityId]]
          : null);
      if (!targetNode) return;

      const m = presetMatrix;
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

      const liftY = getFloatingPlaneLiftY(targetNode, effectiveExplodeFactor, activeViewPreset);
      for (const pt of targetNode.isoTopFace) includeIso(pt.x, pt.y + liftY);
      if (activeViewPreset !== 'top-down') {
        for (const pt of targetNode.isoLeftFace) includeIso(pt.x, pt.y + liftY);
        for (const pt of targetNode.isoRightFace) includeIso(pt.x, pt.y + liftY);
      }
      includeIso(targetNode.centerIso.x, targetNode.centerIso.y + liftY);
      if (!Number.isFinite(minX)) return;

      const pad = 130;
      const boxW = Math.max(140, maxX - minX + pad * 2);
      const boxH = Math.max(140, maxY - minY + pad * 2);
      const { availW, availH, screenCenterX, screenCenterY } = getSafeViewportCenter();
      const targetScale = Math.max(
        0.24,
        Math.min(1.25, Math.min(availW / boxW, availH / boxH)),
      );
      const cx = (minX + maxX) * 0.5;
      const cy = (minY + maxY) * 0.5;

      userAdjustedCameraRef.current = true;
      animateCameraTo(
        {
          x: screenCenterX - cx * targetScale,
          y: screenCenterY - cy * targetScale,
          scale: targetScale,
        },
        320,
      );
    },
    [
      handleSelectEntity,
      layout,
      presetMatrix,
      effectiveExplodeFactor,
      activeViewPreset,
      getSafeViewportCenter,
      animateCameraTo,
    ],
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

  const resolveBusDirectionOnEdge = useCallback(
    (edge: IsoLayoutEdge, candidateBusIds: Iterable<string>): boolean | null => {
      if (!layout) return null;
      for (const bid of candidateBusIds) {
        if (!edge.busIds.includes(bid)) continue;
        const bus = busById.get(bid);
        if (!bus) continue;
        const srcVis = layout.descendantToVisibleMap[bus.fromEntityId] ?? bus.fromEntityId;
        const dstVis = layout.descendantToVisibleMap[bus.toEntityId] ?? bus.toEntityId;
        if (srcVis === edge.sourceVisibleId && dstVis === edge.targetVisibleId) return true;
        if (srcVis === edge.targetVisibleId && dstVis === edge.sourceVisibleId) return false;
      }
      return null;
    },
    [layout, busById],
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

      const isDirectNextPreview = !isActive && edge.busIds.some((id) => nextStepLinkSet.has(id));
      const isFallbackNextPreview =
        !isActive &&
        !isDirectNextPreview &&
        nextStepLinkSet.size === 0 &&
        nextStepVisibleFocusId !== null &&
        visibleFocusId !== null &&
        nextStepVisibleFocusId !== visibleFocusId &&
        ((edge.sourceVisibleId === visibleFocusId &&
          edge.targetVisibleId === nextStepVisibleFocusId) ||
          (edge.sourceVisibleId === nextStepVisibleFocusId &&
            edge.targetVisibleId === visibleFocusId));
      const isNextPreview = isDirectNextPreview || isFallbackNextPreview;

      const isDirectPrevGhost =
        !isActive && !isNextPreview && edge.busIds.some((id) => prevStepLinkSet.has(id));
      const isFallbackPrevGhost =
        !isActive &&
        !isNextPreview &&
        !isDirectPrevGhost &&
        prevStepLinkSet.size === 0 &&
        prevStepVisibleFocusId !== null &&
        visibleFocusId !== null &&
        prevStepVisibleFocusId !== visibleFocusId &&
        ((edge.sourceVisibleId === prevStepVisibleFocusId &&
          edge.targetVisibleId === visibleFocusId) ||
          (edge.sourceVisibleId === visibleFocusId &&
            edge.targetVisibleId === prevStepVisibleFocusId));
      const isPrevGhost = isDirectPrevGhost || isFallbackPrevGhost;

      const flowLinkRole: FlowLinkRole =
        !activeFlow || !hasActiveFlowStep || hasCompareMode
          ? 'none'
          : isActive
            ? 'active'
            : isNextPreview
              ? 'next-preview'
              : isPrevGhost
                ? 'prev-ghost'
                : 'inactive';

      let flowDirectionForward: boolean | null = null;
      if (flowLinkRole === 'active') {
        flowDirectionForward = isDirectActiveBus
          ? resolveBusDirectionOnEdge(edge, resolvedActiveLinkIds)
          : edge.sourceVisibleId === prevStepVisibleFocusId
            ? true
            : edge.targetVisibleId === prevStepVisibleFocusId
              ? false
              : null;
      } else if (flowLinkRole === 'next-preview') {
        flowDirectionForward = isDirectNextPreview
          ? resolveBusDirectionOnEdge(edge, nextStepLinkSet)
          : edge.sourceVisibleId === visibleFocusId
            ? true
            : edge.targetVisibleId === visibleFocusId
              ? false
              : null;
      } else if (flowLinkRole === 'prev-ghost') {
        flowDirectionForward = isDirectPrevGhost
          ? resolveBusDirectionOnEdge(edge, prevStepLinkSet)
          : edge.sourceVisibleId === prevStepVisibleFocusId
            ? true
            : edge.targetVisibleId === prevStepVisibleFocusId
              ? false
              : null;
      }

      const isSelected = selectedLinkId !== null && edge.busIds.includes(selectedLinkId);
      const isHovered = hoveredEdgeId === edge.id || bundlePopover?.edgeId === edge.id;
      const isConnectedHover = connectedHoverEdgeIds.has(edge.id);
      const isDimmed = hasCompareMode
        ? !compareRole
        : hasActiveFlowStep
          ? !isActive
          : hoveredEntityId !== null && connectedHoverEdgeIds.size > 0 && !isConnectedHover;

      return {
        compareRole,
        isActive,
        isSelected,
        isHovered,
        isConnectedHover,
        isDimmed,
        flowLinkRole,
        flowDirectionForward,
      };
    },
    [
      activeFlow,
      activeLinkSet,
      bundlePopover?.edgeId,
      compareLinkRoleMap,
      connectedHoverEdgeIds,
      hasActiveFlowStep,
      hasCompareMode,
      hoveredEdgeId,
      hoveredEntityId,
      nextStepLinkSet,
      nextStepVisibleFocusId,
      prevStepLinkSet,
      prevStepVisibleFocusId,
      resolveBusDirectionOnEdge,
      resolvedActiveLinkIds,
      selectedLinkId,
      visibleFocusId,
    ],
  );

  const zoomPercent = Math.round(camera.scale * 100);
  const lodScale = quantizeScale(camera.scale);

  // Build ordered hops (1 -> 2 -> 3...) along activeLinkIds in step order for numbered hop badges,
  // directional chevrons, and the synchronized hop-by-hop packet pulse.
  const orderedFlowHops = useMemo(() => {
    interface FlowHopItem {
      key: string;
      hopNumber: number;
      edgeId: string | null;
      busId: string;
      orientedPts: IsoPoint[];
      orientedPath: string;
      badgeAnchor: IsoPoint;
      chevronAnchor: IsoPoint;
      angleDeg: number;
      color: string;
      accentColor: string;
    }

    if (!activeFlow || !hasActiveFlowStep || hasCompareMode || !layout) {
      return [] as FlowHopItem[];
    }

    const sampleAtFraction = (
      pts: IsoPoint[],
      frac: number,
    ): { pt: IsoPoint; angleDeg: number; nx: number; ny: number } => {
      if (pts.length < 2) {
        return { pt: pts[0] ?? { x: 0, y: 0 }, angleDeg: 0, nx: 0, ny: -1 };
      }
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      }
      if (total < 1e-3) {
        return { pt: pts[0], angleDeg: 0, nx: 0, ny: -1 };
      }
      const target = Math.max(0, Math.min(1, frac)) * total;
      let walked = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const seg = Math.hypot(b.x - a.x, b.y - a.y);
        if (walked + seg >= target && seg > 1e-4) {
          const t = (target - walked) / seg;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          return {
            pt: { x: a.x + dx * t, y: a.y + dy * t },
            angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
            nx: -dy / seg,
            ny: dx / seg,
          };
        }
        walked += seg;
      }
      const last = pts[pts.length - 1];
      const prev = pts[pts.length - 2];
      const dx = last.x - prev.x;
      const dy = last.y - prev.y;
      const len = Math.max(1e-3, Math.hypot(dx, dy));
      return {
        pt: last,
        angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
        nx: -dy / len,
        ny: dx / len,
      };
    };

    const rawHops: Array<{
      key: string;
      edgeId: string | null;
      busId: string;
      orientedPts: IsoPoint[];
      color: string;
      accentColor: string;
    }> = [];
    const seenEdgeKeys = new Set<string>();

    const pushEdgeHop = (edge: IsoLayoutEdge, busId: string, forward: boolean) => {
      const dedupeKey = `edge:${edge.id}`;
      if (seenEdgeKeys.has(dedupeKey)) return;
      seenEdgeKeys.add(dedupeKey);

      const pts = resolveEdgeLiftedGeometry(
        edge,
        effectiveExplodeFactor,
        activeViewPreset,
      ).pointsIso;
      if (pts.length < 2) return;

      const orientedPts = forward ? pts : [...pts].reverse();
      const bus = busById.get(busId) ?? edge.bus;
      const fam = resolveWireStyleFamily(bus, theme);
      rawHops.push({
        key: `${dedupeKey}:${busId}`,
        edgeId: edge.id,
        busId,
        orientedPts,
        color: fam.color,
        accentColor: fam.accentColor,
      });
    };

    for (const busId of resolvedActiveLinkIds) {
      const bus = busById.get(busId);
      if (!bus) continue;
      const edgeId = layout.busToEdgeId[busId];
      if (edgeId) {
        const edge = edgesById.get(edgeId);
        if (edge) {
          const srcVis = layout.descendantToVisibleMap[bus.fromEntityId] ?? bus.fromEntityId;
          const dstVis = layout.descendantToVisibleMap[bus.toEntityId] ?? bus.toEntityId;
          const forward = !(srcVis === edge.targetVisibleId && dstVis === edge.sourceVisibleId);
          pushEdgeHop(edge, busId, forward);
          continue;
        }
      }
      // Fallback: check drilled chassis boundary ports for cross-boundary active hops
      if (layout.chassis) {
        const port = layout.chassis.boundaryPorts.find((p) => p.busIds.includes(busId));
        if (port && port.pointsIso.length >= 2) {
          const dedupeKey = `port:${port.id}`;
          if (!seenEdgeKeys.has(dedupeKey)) {
            seenEdgeKeys.add(dedupeKey);
            const fromIsInternal = Boolean(layout.descendantToVisibleMap[bus.fromEntityId]);
            const pLift = layout.chassis.isStackedFloorChassis
              ? computeStackFloorLiftY(
                  port.internalFloorLevel,
                  port.stackFloorHeight,
                  effectiveExplodeFactor,
                  activeViewPreset,
                )
              : 0;
            const liftedPortPts =
              Math.abs(pLift) > 0.05
                ? port.pointsIso.map((pt) => ({ x: pt.x, y: pt.y + pLift }))
                : port.pointsIso;
            const orientedPts = fromIsInternal ? [...liftedPortPts].reverse() : liftedPortPts;
            const fam = resolveWireStyleFamily(bus, theme);
            rawHops.push({
              key: `${dedupeKey}:${busId}`,
              edgeId: null,
              busId,
              orientedPts,
              color: fam.color,
              accentColor: fam.accentColor,
            });
          }
        }
      }
    }

    // Fallback when activeLinkIds is empty: highlight transition edge from previous step focus
    if (
      rawHops.length === 0 &&
      resolvedActiveLinkIds.length === 0 &&
      prevStepVisibleFocusId !== null &&
      visibleFocusId !== null &&
      prevStepVisibleFocusId !== visibleFocusId
    ) {
      const transEdge = layout.edges.find(
        (e) =>
          (e.sourceVisibleId === prevStepVisibleFocusId && e.targetVisibleId === visibleFocusId) ||
          (e.sourceVisibleId === visibleFocusId && e.targetVisibleId === prevStepVisibleFocusId),
      );
      if (transEdge) {
        pushEdgeHop(
          transEdge,
          transEdge.bus.id,
          transEdge.sourceVisibleId === prevStepVisibleFocusId,
        );
      }
    }

    const placedAnchors: IsoPoint[] = [];
    const minSep = Math.max(24, 28 / Math.max(lodScale, 0.45));
    const candidateFracs = [0.48, 0.36, 0.62, 0.28, 0.72, 0.54];

    return rawHops.map((hop, idx) => {
      let chosen = sampleAtFraction(hop.orientedPts, candidateFracs[0]);
      let chosenFrac = candidateFracs[0];
      let bestMinDist = -1;

      for (const frac of candidateFracs) {
        const s = sampleAtFraction(hop.orientedPts, frac);
        let nearest = Number.POSITIVE_INFINITY;
        for (const prev of placedAnchors) {
          const d = Math.hypot(s.pt.x - prev.x, s.pt.y - prev.y);
          if (d < nearest) nearest = d;
        }
        if (nearest >= minSep) {
          chosen = s;
          chosenFrac = frac;
          break;
        }
        if (nearest > bestMinDist) {
          bestMinDist = nearest;
          chosen = s;
          chosenFrac = frac;
        }
      }

      placedAnchors.push(chosen.pt);
      const chevronSample = sampleAtFraction(
        hop.orientedPts,
        Math.min(0.86, chosenFrac + 0.14),
      );

      return {
        ...hop,
        hopNumber: idx + 1,
        orientedPath: pointsToSvgPath(hop.orientedPts, false),
        badgeAnchor: chosen.pt,
        chevronAnchor: chevronSample.pt,
        angleDeg: chevronSample.angleDeg,
      };
    });
  }, [
    activeFlow,
    hasActiveFlowStep,
    hasCompareMode,
    layout,
    resolvedActiveLinkIds,
    busById,
    edgesById,
    effectiveExplodeFactor,
    activeViewPreset,
    theme,
    prevStepVisibleFocusId,
    visibleFocusId,
    lodScale,
  ]);

  const orderedHopEdgeIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const h of orderedFlowHops) {
      if (h.edgeId) set.add(h.edgeId);
    }
    return set;
  }, [orderedFlowHops]);

  // Compute screen-space rects for collision-avoiding Step Caption Card anchored next to focus entity
  const stepCaptionGeometry = useMemo(() => {
    if (
      !activeFlow ||
      !activeStep ||
      hasCompareMode ||
      isLayouting ||
      !layout ||
      !visibleFocusId
    ) {
      return null;
    }
    const focusNode = layout.nodesById[visibleFocusId];
    if (!focusNode) return null;

    const projectNodeRect = (node: IsoLayoutNode, includeCalloutPill = true): ScreenRect => {
      const liftY = getFloatingPlaneLiftY(node, effectiveExplodeFactor, activeViewPreset);
      let minX = Number.POSITIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;
      const pts =
        activeViewPreset === 'top-down'
          ? node.isoTopFace
          : [...node.isoTopFace, ...node.isoLeftFace, ...node.isoRightFace];
      for (const pt of pts) {
        const iy = pt.y + liftY;
        const tx = presetMatrix.a * pt.x + presetMatrix.c * iy;
        const ty = presetMatrix.b * pt.x + presetMatrix.d * iy;
        const sx = camera.x + tx * camera.scale;
        const sy = camera.y + ty * camera.scale;
        if (sx < minX) minX = sx;
        if (sy < minY) minY = sy;
        if (sx > maxX) maxX = sx;
        if (sy > maxY) maxY = sy;
      }

      // Include floating `cad-callout-pill` screen rect so Step Caption Card NEVER covers an active block's callout pill!
      if (includeCalloutPill && node.kind === 'block') {
        const ent = node.entity;
        const isMacro = Boolean(node.isMacroAssembly);
        const isGlass = Boolean(node.isFloatingGlassPlane);
        const isFloor = Boolean(node.isStackedFloor);
        const localExp = isFloor ? 0 : effectiveExplodeFactor;
        const canDrill = node.isCollapsed && node.totalDescendantCount > 0;
        const label = truncateText((ent.shortLabel || ent.name).toUpperCase(), isMacro ? 20 : isFloor ? 15 : 18);
        const fontPx = isMacro ? 10.2 : isFloor ? 9.8 : 9.3;
        const factor = lodLabelFactor(
          lodScale,
          fontPx,
          isMacro ? 1.48 : isFloor ? 1.88 : 1.38,
          isMacro ? 10.4 : isFloor ? 10.6 : 9.4,
        );
        const badgeW = isMacro ? 16 : 36;
        const countW = canDrill ? 44 : 0;
        const dotCount = activeShowSpecDots
          ? Math.min(4, specDotColorsByEntityId.get(ent.id)?.length ?? 0)
          : 0;
        const dotsW = dotCount > 0 ? dotCount * 8.0 + 4 : 0;
        const trailCount = Math.min(3, stepSequenceNumbersByNodeId.get(ent.id)?.length ?? 0);
        const trailExtraW = trailCount > 0 ? trailCount * 16 + 10 : 0;
        const pillW = badgeW + Math.ceil(label.length * 6.3) + countW + dotsW + 22;
        const pillH = isMacro ? 24 : 22;

        const anchorIso = isGlass
          ? getMacroNodeCalloutAnchorIso(node.rect, { isFloatingGlassPlane: true, layerKind: node.layerKind })
          : isMacro
            ? getMacroNodeCalloutAnchorIso(node.rect, { isFloatingGlassPlane: false, layerKind: node.layerKind })
            : toIso(
                node.rect.x + node.rect.width * (activeViewPreset === 'top-down' ? 0.5 : 0.42),
                node.rect.y + node.rect.height * 0.38,
                (resolveSculptureArchetype(ent) === 'dram-dimm' ? 42 : 22) + localExp * 26 + 8,
              );
        const tx = presetMatrix.a * anchorIso.x + presetMatrix.c * (anchorIso.y + liftY);
        const ty = presetMatrix.b * anchorIso.x + presetMatrix.d * (anchorIso.y + liftY);
        const sx = camera.x + tx * camera.scale;
        const sy = camera.y + ty * camera.scale - 6; // account for active/focus upward hover lift
        const halfW = pillW * 0.5 * factor * camera.scale + 10;
        const halfH = pillH * 0.5 * factor * camera.scale + 8;
        minX = Math.min(minX, sx - halfW);
        maxX = Math.max(maxX, sx + halfW + trailExtraW * camera.scale);
        minY = Math.min(minY, sy - halfH);
        maxY = Math.max(maxY, sy + halfH);
      }

      if (!Number.isFinite(minX)) {
        const tx = presetMatrix.a * node.centerIso.x + presetMatrix.c * (node.centerIso.y + liftY);
        const ty = presetMatrix.b * node.centerIso.x + presetMatrix.d * (node.centerIso.y + liftY);
        const sx = camera.x + tx * camera.scale;
        const sy = camera.y + ty * camera.scale;
        return { minX: sx - 40, minY: sy - 28, maxX: sx + 40, maxY: sy + 28 };
      }
      return { minX, minY, maxX, maxY };
    };

    const focusScreenRect = projectNodeRect(focusNode);
    const activeBlockRects: ScreenRect[] = [];
    const otherBlockRects: ScreenRect[] = [];

    for (const blk of layout.blocks) {
      if (blk.entity.id === visibleFocusId) continue;
      const r = projectNodeRect(blk);
      if (visibleActiveEntitySet.has(blk.entity.id)) {
        activeBlockRects.push(r);
      } else {
        otherBlockRects.push(r);
      }
    }

    const hudObstacles: ScreenRect[] = [
      // Top IsoLevelBar
      { minX: 0, minY: 0, maxX: viewport.width, maxY: 54 },
      // Left HUD rail (expanded or collapsed buttons)
      cadControlsOpen || activeLegendOpen
        ? { minX: 0, minY: 48, maxX: 238, maxY: viewport.height - 44 }
        : { minX: 6, minY: 48, maxX: 152, maxY: 128 },
      // Bottom-center CAD View Preset Bar
      {
        minX: Math.max(0, viewport.width * 0.5 - 245),
        minY: viewport.height - 64,
        maxX: Math.min(viewport.width, viewport.width * 0.5 + 245),
        maxY: viewport.height,
      },
      // Bottom-right Camera Controls
      {
        minX: Math.max(0, viewport.width - 190),
        minY: viewport.height - 64,
        maxX: viewport.width,
        maxY: viewport.height,
      },
    ];

    const safeBounds: ScreenRect = {
      minX: 12,
      minY: 58,
      maxX: Math.max(250, viewport.width - 12),
      maxY: Math.max(200, viewport.height - 68),
    };

    const projectIsoPt = (pt: IsoPoint) => {
      const tx = presetMatrix.a * pt.x + presetMatrix.c * pt.y;
      const ty = presetMatrix.b * pt.x + presetMatrix.d * pt.y;
      return {
        x: camera.x + tx * camera.scale,
        y: camera.y + ty * camera.scale,
      };
    };

    // Sample points along active hop paths & hop badges so the caption card avoids covering active wires
    const activeEdgePoints: Array<{ x: number; y: number }> = [];
    for (const hop of orderedFlowHops) {
      activeEdgePoints.push(projectIsoPt(hop.badgeAnchor));
      activeEdgePoints.push(projectIsoPt(hop.chevronAnchor));
      const pts = hop.orientedPts;
      for (let i = 0; i < pts.length; i++) {
        activeEdgePoints.push(projectIsoPt(pts[i]));
        if (i + 1 < pts.length) {
          activeEdgePoints.push(
            projectIsoPt({
              x: (pts[i].x + pts[i + 1].x) * 0.5,
              y: (pts[i].y + pts[i + 1].y) * 0.5,
            }),
          );
        }
      }
    }

    return {
      focusScreenRect,
      activeBlockRects,
      otherBlockRects,
      activeEdgePoints,
      hudObstacles,
      safeBounds,
    };
  }, [
    activeFlow,
    activeStep,
    hasCompareMode,
    isLayouting,
    layout,
    visibleFocusId,
    effectiveExplodeFactor,
    activeViewPreset,
    presetMatrix,
    camera.x,
    camera.y,
    camera.scale,
    visibleActiveEntitySet,
    orderedFlowHops,
    viewport.width,
    viewport.height,
    cadControlsOpen,
    activeLegendOpen,
    lodScale,
    activeShowSpecDots,
    specDotColorsByEntityId,
    stepSequenceNumbersByNodeId,
  ]);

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

  const rawHoveredNode =
    !isDragging && hoveredEntityId && layout ? layout.nodesById[hoveredEntityId] ?? null : null;
  // Suppress distracting hover tooltips & readout pills on spotlight-dimmed background blocks during Step Focus
  const isHoveredDimmedByStepFocus = Boolean(
    rawHoveredNode &&
      isStepFocusActive &&
      !visibleActiveEntitySet.has(rawHoveredNode.entity.id) &&
      visibleFocusId !== rawHoveredNode.entity.id &&
      !activeAncestorZoneSet.has(rawHoveredNode.entity.id),
  );
  const hoveredNode = isHoveredDimmedByStepFocus ? null : rawHoveredNode;
  const hoveredEdge =
    !isDragging && !hoveredNode && hoveredEdgeId && bundlePopover?.edgeId !== hoveredEdgeId
      ? edgesById.get(hoveredEdgeId) ?? null
      : null;
  const hoveredReadoutBus = useMemo(() => {
    if (isDragging || hoveredNode) return null;
    if (hoveredEdge) return hoveredEdge.bus;
    if (hoveredBusId) return busById.get(hoveredBusId) ?? null;
    if (hoveredPortId && layout?.chassis) {
      const port = layout.chassis.boundaryPorts.find((p) => p.id === hoveredPortId);
      if (port) return port.bus;
    }
    return null;
  }, [isDragging, hoveredNode, hoveredEdge, hoveredBusId, busById, hoveredPortId, layout?.chassis]);
  const activeBundleEdge = bundlePopover ? edgesById.get(bundlePopover.edgeId) ?? null : null;

  // Partition blocks & edges into ground vs floating planes, and compute layered-tier wire de-clutter sets
  const {
    groundEdges,
    crossPlaneEdges,
    groundBlocks,
    floatingBlocks,
    hasFloatingGlassPlanes,
    layeredTrunks,
    layeredIndividualEdges,
    hasRevealedIndividualEdges,
    stackedFloorLevels,
  } = useMemo(() => {
    if (!layout) {
      return {
        groundEdges: [] as IsoLayoutEdge[],
        crossPlaneEdges: [] as IsoLayoutEdge[],
        groundBlocks: [] as IsoLayoutNode[],
        floatingBlocks: [] as IsoLayoutNode[],
        hasFloatingGlassPlanes: false,
        layeredTrunks: [] as IsoLayoutEdge[],
        layeredIndividualEdges: [] as IsoLayoutEdge[],
        hasRevealedIndividualEdges: false,
        stackedFloorLevels: [] as number[],
      };
    }

    const isLayered = Boolean(layout.isLayeredTierBoard);
    const trunks = isLayered ? (layout.tierTrunks ?? []) : [];
    const revealedIndividual: IsoLayoutEdge[] = [];

    if (isLayered) {
      const traceLitActive = traceHighlight.mode !== 'none';
      const hoveredTrunkId =
        hoveredEdgeId && trunks.some((t) => t.id === hoveredEdgeId) ? hoveredEdgeId : null;
      const focusInspectEntity =
        hoveredEntityId ??
        (visibleSelectedId && !hoveredTrunkId ? visibleSelectedId : null);

      for (const e of layout.edges) {
        const isDirectEdgeHoverOrSel =
          hoveredEdgeId === e.id ||
          bundlePopover?.edgeId === e.id ||
          (selectedLinkId !== null && e.busIds.includes(selectedLinkId));

        if (hasCompareMode) {
          const hasCompareBus = e.busIds.some((bid) => compareLinkRoleMap.has(bid));
          if (hasCompareBus || isDirectEdgeHoverOrSel) {
            revealedIndividual.push(e);
          }
          continue;
        }

        if (hasActiveFlowStep) {
          const isStepWire =
            e.busIds.some(
              (bid) =>
                activeLinkSet.has(bid) ||
                nextStepLinkSet.has(bid) ||
                prevStepLinkSet.has(bid),
            ) ||
            (activeLinkSet.size === 0 &&
              prevStepVisibleFocusId !== null &&
              visibleFocusId !== null &&
              ((e.sourceVisibleId === prevStepVisibleFocusId && e.targetVisibleId === visibleFocusId) ||
                (e.sourceVisibleId === visibleFocusId && e.targetVisibleId === prevStepVisibleFocusId)));
          if (isStepWire || isDirectEdgeHoverOrSel) {
            revealedIndividual.push(e);
          }
          continue;
        }

        if (traceLitActive) {
          const isLit =
            traceHighlight.litBusIds.has(e.id) ||
            e.busIds.some((bid) => traceHighlight.litBusIds.has(bid));
          if (isLit || isDirectEdgeHoverOrSel) {
            revealedIndividual.push(e);
          }
          continue;
        }

        if (focusInspectEntity) {
          if (e.endpointNodeIds.includes(focusInspectEntity) || isDirectEdgeHoverOrSel) {
            revealedIndividual.push(e);
          }
          continue;
        }

        if (isDirectEdgeHoverOrSel) {
          revealedIndividual.push(e);
        }
      }
    }

    const gEdges: IsoLayoutEdge[] = [];
    const xEdges: IsoLayoutEdge[] = [];
    const effectiveEdges = isLayered ? [...trunks, ...revealedIndividual] : layout.edges;
    for (const e of effectiveEdges) {
      if (e.isCrossPlaneLink) xEdges.push(e);
      else gEdges.push(e);
    }

    const gBlocks: IsoLayoutNode[] = [];
    const fBlocks: IsoLayoutNode[] = [];
    for (const b of layout.blocks) {
      if (b.isFloatingGlassPlane) fBlocks.push(b);
      else gBlocks.push(b);
    }

    const floorSet = new Set<number>();
    if (layout.isStackedFloorLayout) {
      for (const z of layout.zones) {
        if (typeof z.stackFloorLevel === 'number') floorSet.add(z.stackFloorLevel);
      }
      for (const b of layout.blocks) {
        if (typeof b.stackFloorLevel === 'number') floorSet.add(b.stackFloorLevel);
      }
    }
    const sortedFloors = [...floorSet].sort((a, b) => a - b);

    return {
      groundEdges: gEdges,
      crossPlaneEdges: xEdges,
      groundBlocks: gBlocks,
      floatingBlocks: fBlocks,
      hasFloatingGlassPlanes: fBlocks.length > 0,
      layeredTrunks: trunks,
      layeredIndividualEdges: revealedIndividual,
      hasRevealedIndividualEdges: revealedIndividual.length > 0,
      stackedFloorLevels: sortedFloors,
    };
  }, [
    layout,
    traceHighlight,
    hoveredEdgeId,
    hoveredEntityId,
    visibleSelectedId,
    selectedLinkId,
    bundlePopover?.edgeId,
    hasCompareMode,
    compareLinkRoleMap,
    hasActiveFlowStep,
    activeLinkSet,
    nextStepLinkSet,
    prevStepLinkSet,
    prevStepVisibleFocusId,
    visibleFocusId,
  ]);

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

    const isTraceActive = traceHighlight.mode !== 'none';
    const isLitByTrace = isTraceActive && traceHighlight.litEntityIds.has(block.entity.id);
    const traceDimmed = isTraceActive && !isLitByTrace;
    const lensBadgeNumber =
      traceHighlight.mode === 'lens'
        ? (traceHighlight.lensEntityNumbers.get(block.entity.id) ?? null)
        : null;
    const lensGlowColor = lensBadgeNumber != null ? traceHighlight.lensColor : null;
    const isTraceFocus =
      traceHighlight.mode === 'trace' && traceHighlight.focusEntityId === block.entity.id;
    const blockShowSpecLayers =
      activeShowSpecLayers || isActive || isFocused || isSelected || isLitByTrace;

    const spotlightDimmed = isStepFocusActive && !isActive && !isFocused && !isLitByTrace;
    const spotlightLit = isStepFocusActive && (isActive || isFocused);

    const blockEl = (
      <IsoBlock
        key={`${renderPart}-${block.entity.id}`}
        node={block}
        theme={theme}
        isActive={isActive}
        isFocused={isFocused}
        isSelected={isSelected}
        isHovered={isHovered}
        isMutated={isMutated}
        isDimmed={spotlightDimmed ? false : isDimmed}
        compareRole={compareRole}
        stepSequenceNumbers={stepNums}
        specDotColors={specDotColorsByEntityId.get(block.entity.id)}
        showSpecDots={activeShowSpecDots}
        lensBadgeNumber={lensBadgeNumber}
        lensGlowColor={lensGlowColor}
        traceDimmed={traceDimmed}
        isTraceFocus={isTraceFocus}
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

    if (spotlightDimmed) {
      return (
        <g
          key={`spot-${renderPart}-${block.entity.id}`}
          data-spotlight-state="dimmed"
          style={{
            opacity: isHovered ? 0.58 : 0.15,
            filter: isHovered ? 'saturate(0.62)' : 'saturate(0.12)',
            transition: 'opacity 220ms ease, filter 220ms ease',
          }}
        >
          {blockEl}
        </g>
      );
    }

    if (spotlightLit) {
      return (
        <g
          key={`spot-${renderPart}-${block.entity.id}`}
          data-spotlight-state={isFocused ? 'focus' : 'active'}
          style={{
            transform: isFocused ? 'translateY(-3px)' : 'translateY(-2px)',
            filter:
              renderPart === 'pill'
                ? undefined
                : isFocused
                  ? 'drop-shadow(0 8px 18px rgba(245, 158, 11, 0.42))'
                  : 'drop-shadow(0 5px 12px rgba(2, 132, 199, 0.28))',
            transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), filter 220ms ease',
          }}
        >
          {blockEl}
        </g>
      );
    }

    return blockEl;
  };

  const renderZoneNode = (zone: IsoLayoutNode, renderPart: 'mat' | 'pill') => {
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

    const isTraceActive = traceHighlight.mode !== 'none';
    const isLitZone = isTraceActive && traceHighlight.litEntityIds.has(zone.entity.id);
    const hasTraceLitChild = isTraceActive && traceAncestorZoneSet.has(zone.entity.id);
    const traceDimmed = isTraceActive && !isLitZone && !hasTraceLitChild;
    const lensBadgeNumber =
      traceHighlight.mode === 'lens'
        ? (traceHighlight.lensEntityNumbers.get(zone.entity.id) ?? null)
        : null;
    const lensGlowColor = lensBadgeNumber != null ? traceHighlight.lensColor : null;
    const isTraceFocus =
      traceHighlight.mode === 'trace' && traceHighlight.focusEntityId === zone.entity.id;

    const spotlightDimmed =
      isStepFocusActive && !isActive && !isFocused && !hasHighlightedChild && !isLitZone;
    const spotlightAncestor =
      isStepFocusActive && !isActive && !isFocused && hasHighlightedChild;

    const zoneEl = (
      <IsoZone
        key={`${renderPart}-${zone.entity.id}`}
        node={zone}
        theme={theme}
        isActive={isActive}
        isFocused={isFocused}
        isSelected={isSelected}
        isHovered={isHovered}
        isMutated={isMutated}
        isDimmed={spotlightDimmed || spotlightAncestor ? false : isDimmed}
        compareRole={compareRole}
        stepSequenceNumbers={stepNums}
        specDotColors={specDotColorsByEntityId.get(zone.entity.id)}
        showSpecDots={activeShowSpecDots}
        lensBadgeNumber={lensBadgeNumber}
        lensGlowColor={lensGlowColor}
        traceDimmed={traceDimmed}
        isTraceFocus={isTraceFocus}
        renderPart={renderPart}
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

    if (spotlightDimmed) {
      return (
        <g
          key={`spot-${renderPart}-${zone.entity.id}`}
          data-spotlight-state="dimmed"
          style={{
            opacity: isHovered ? 0.52 : 0.15,
            filter: isHovered ? 'saturate(0.58)' : 'saturate(0.12)',
            transition: 'opacity 220ms ease, filter 220ms ease',
          }}
        >
          {zoneEl}
        </g>
      );
    }

    if (spotlightAncestor) {
      return (
        <g
          key={`spot-${renderPart}-${zone.entity.id}`}
          data-spotlight-state="ancestor"
          style={{
            opacity: isHovered ? 0.88 : 0.64,
            transition: 'opacity 220ms ease',
          }}
        >
          {zoneEl}
        </g>
      );
    }

    return zoneEl;
  };

  const renderEdgePass = (edge: IsoLayoutEdge, renderPart: 'path' | 'label') => {
    const rawState = resolveEdgeState(edge);
    // On layered-tier boards, when individual active/inspected wires are revealed, trunks yield
    // to quiet hairlines/dimmed context so exact individual step/hover wires pop without duplication!
    const isTrunk = Boolean(edge.isTierTrunk);
    const trunkYieldsToFlow = isTrunk && hasActiveFlowStep && !hasCompareMode;
    const trunkYieldsToInspect =
      isTrunk &&
      !hasActiveFlowStep &&
      !hasCompareMode &&
      hasRevealedIndividualEdges &&
      !rawState.isHovered &&
      bundlePopover?.edgeId !== edge.id;
    const state = trunkYieldsToFlow
      ? {
          ...rawState,
          isActive: false,
          isDimmed: true,
          flowLinkRole: 'inactive' as FlowLinkRole,
          flowDirectionForward: null,
        }
      : trunkYieldsToInspect
        ? { ...rawState, isDimmed: true, isConnectedHover: false }
        : rawState;

    const isTraceActive = traceHighlight.mode !== 'none';
    const isLitEdge =
      !isTrunk &&
      isTraceActive &&
      (traceHighlight.litBusIds.has(edge.id) ||
        edge.busIds.some((bid) => traceHighlight.litBusIds.has(bid)));
    const traceDimmed = isTraceActive && !isLitEdge;
    const lensGlowColor =
      traceHighlight.mode === 'lens' && isLitEdge ? traceHighlight.lensColor : null;
    const traceDirection: PortDirection | null =
      isLitEdge && (traceHighlight.mode === 'trace' || traceHighlight.mode === 'wire')
        ? (traceHighlight.busDirections.get(edge.id) ??
          edge.busIds
            .map((bid) => traceHighlight.busDirections.get(bid))
            .find((d): d is PortDirection => Boolean(d)) ??
          null)
        : null;
    const tracePortNumber: number | null =
      isLitEdge && traceHighlight.mode === 'trace'
        ? (traceHighlight.busPortNumbers.get(edge.id) ??
          edge.busIds
            .map((bid) => traceHighlight.busPortNumbers.get(bid))
            .find((n): n is number => n !== undefined) ??
          null)
        : null;
    const traceFocusEnd: 'source' | 'target' | null =
      traceHighlight.mode === 'trace' && traceHighlight.focusEntityId
        ? edge.sourceVisibleId === traceHighlight.focusEntityId
          ? 'source'
          : edge.targetVisibleId === traceHighlight.focusEntityId
            ? 'target'
            : null
        : null;
    const portAnchorPoint = portAnchorPointsByEdgeId.get(edge.id) ?? null;

    // On dense non-tier drilled boards (e.g. Virt L3), subtly calm unhovered control-plane dashes at rest
    const calmRestingOpacity =
      !layout?.isLayeredTierBoard &&
      zoomEntityId !== null &&
      !hasActiveFlowStep &&
      !hasCompareMode &&
      !isTraceActive &&
      (layout?.edges.length ?? 0) >= 8 &&
      edge.dominantPlane === 'control-admin'
        ? 0.5
        : undefined;

    const edgeLivePackets = hasActiveFlowStep
      ? activeLivePackets && state.isActive
      : activeLivePackets;
    const edgeShowSpecLayers =
      activeShowSpecLayers ||
      state.isActive ||
      state.isSelected ||
      isLitEdge ||
      state.flowLinkRole === 'prev-ghost' ||
      state.flowLinkRole === 'next-preview';
    const suppressDefaultPackets =
      state.flowLinkRole === 'active' && orderedHopEdgeIdSet.has(edge.id);
    const activeBusOverride =
      state.flowLinkRole === 'active'
        ? (edge.buses.find((b) => activeLinkSet.has(b.id)) ?? null)
        : null;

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
        flowLinkRole={state.flowLinkRole}
        flowSpotlightMode={flowSpotlightWireMode}
        flowDirectionForward={state.flowDirectionForward}
        activeBusOverride={activeBusOverride}
        suppressDefaultPackets={suppressDefaultPackets}
        traceDirection={traceDirection}
        tracePortNumber={tracePortNumber}
        lensGlowColor={lensGlowColor}
        traceDimmed={traceDimmed}
        portAnchorPoint={portAnchorPoint}
        traceFocusEnd={traceFocusEnd}
        calmRestingOpacity={calmRestingOpacity}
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
        onHoverWire={(bus) => setHoveredBusId(bus?.id ?? null)}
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
          @keyframes isoTraceFlowForward {
            from { stroke-dashoffset: 14; }
            to { stroke-dashoffset: 0; }
          }
          @keyframes isoTraceFlowReverse {
            from { stroke-dashoffset: 0; }
            to { stroke-dashoffset: 14; }
          }
          @keyframes isoMutationPulse {
            0%, 100% { stroke-opacity: 1; }
            50% { stroke-opacity: 0.32; }
          }
          @keyframes isoFocusRingPulse {
            0%, 100% { stroke-opacity: 0.42; }
            50% { stroke-opacity: 0.14; }
          }
          .iso-packet-pulse {
            animation: isoPacketPulse 0.85s linear infinite;
          }
          .iso-trace-flow {
            animation: isoTraceFlowForward 0.78s linear infinite;
          }
          .iso-trace-flow-reverse {
            animation: isoTraceFlowReverse 0.78s linear infinite;
          }
          .iso-mutation-ring {
            animation: isoMutationPulse 1.35s ease-in-out infinite;
          }
          .iso-focus-ring-pulse {
            animation: isoFocusRingPulse 1.8s ease-in-out infinite;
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

            {layout?.isStackedFloorLayout ? (
              /* ===================================================================== */
              /* Z-STACKED ISOMETRIC FLOORS: Strict Bottom-to-Top Painter's Order      */
              /* Floor 0 (Physical HW PCB) -> Kernel -> Virt/Tenancy -> App Glass Deck */
              /* ===================================================================== */
              <>
                {/* Subtle vertical dashed corner alignment pillars tying all stacked decks into one server tower */}
                {layout.floorGuideCorners &&
                  stackedFloorLevels.length >= 2 &&
                  (() => {
                    const topLvl = stackedFloorLevels[stackedFloorLevels.length - 1];
                    const topLift = computeStackFloorLiftY(
                      topLvl,
                      layout.stackFloorHeight,
                      effectiveExplodeFactor,
                      activeViewPreset,
                    );
                    return (
                      <g pointerEvents="none" data-iso-ui="stack-floor-guides">
                        {layout.floorGuideCorners!.map((corner2D, ci) => {
                          const baseIso = toIso(corner2D.x, corner2D.y, 0);
                          return (
                            <line
                              key={`guide-${ci}`}
                              x1={baseIso.x}
                              y1={baseIso.y}
                              x2={baseIso.x}
                              y2={baseIso.y + topLift}
                              stroke={theme === 'dark' ? '#64748B' : '#94A3B8'}
                              strokeWidth={1.1}
                              strokeDasharray="4 4"
                              opacity={theme === 'dark' ? 0.36 : 0.32}
                            />
                          );
                        })}
                      </g>
                    );
                  })()}

                {/* Render each floor strictly bottom-to-top: slab -> intra-floor traces -> chips -> pills -> rising inter-floor trunks */}
                {stackedFloorLevels.map((floorLvl) => {
                  const floorZones = layout.zones.filter((z) => z.stackFloorLevel === floorLvl);
                  const floorBlocks = groundBlocks.filter((b) => b.stackFloorLevel === floorLvl);
                  const intraEdges = layeredIndividualEdges.filter(
                    (e) => e.sourceFloorLevel === floorLvl && e.targetFloorLevel === floorLvl,
                  );
                  const adjTrunkRisers = layeredTrunks.filter((t) => {
                    if (t.isExteriorRiser) return false;
                    const lo = Math.min(t.sourceFloorLevel ?? 0, t.targetFloorLevel ?? 0);
                    const hi = Math.max(t.sourceFloorLevel ?? 0, t.targetFloorLevel ?? 0);
                    return lo === floorLvl && hi === floorLvl + 1;
                  });
                  const adjIndivRisers = layeredIndividualEdges.filter((e) => {
                    const lo = Math.min(e.sourceFloorLevel ?? 0, e.targetFloorLevel ?? 0);
                    const hi = Math.max(e.sourceFloorLevel ?? 0, e.targetFloorLevel ?? 0);
                    return lo === floorLvl && hi === floorLvl + 1;
                  });

                  return (
                    <g key={`stack-floor-layer-${floorLvl}`} data-stack-floor-layer={floorLvl}>
                      {floorZones.map((zone) => renderZoneNode(zone, 'mat'))}
                      {intraEdges.map((edge) => renderEdgePass(edge, 'path'))}
                      {floorBlocks.map((block) => renderBlockNode(block, 'body'))}
                      {floorBlocks.map((block) => renderBlockNode(block, 'pill'))}
                      {adjTrunkRisers.map((edge) => renderEdgePass(edge, 'path'))}
                      {adjIndivRisers.map((edge) => renderEdgePass(edge, 'path'))}
                    </g>
                  );
                })}

                {/* Exterior multi-floor bypass trunks + revealed multi-floor individual wires */}
                {layeredTrunks
                  .filter((t) => t.isExteriorRiser)
                  .map((edge) => renderEdgePass(edge, 'path'))}
                {layeredIndividualEdges
                  .filter(
                    (e) =>
                      Math.abs((e.sourceFloorLevel ?? 0) - (e.targetFloorLevel ?? 0)) >= 2,
                  )
                  .map((edge) => renderEdgePass(edge, 'path'))}

                {/* Left-wing Large Architectural Floor Header Cards (always crisp & unobstructed) */}
                {layout.zones.map((zone) => renderZoneNode(zone, 'pill'))}

                {/* Trunk ×N Labels & Revealed Active/Hovered Individual Wire Labels */}
                {layeredTrunks.map((edge) => renderEdgePass(edge, 'label'))}
                {layeredIndividualEdges.map((edge) => renderEdgePass(edge, 'label'))}
              </>
            ) : (
              <>
                {/* Layer 1: Isometric 3D Multi-Layer PCB Zone Platforms (sorted outer-to-inner) */}
                {layout?.zones.map((zone) => renderZoneNode(zone, 'mat'))}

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
                {layout?.zones.map((zone) => renderZoneNode(zone, 'pill'))}

                {/* Layer 4b: Compact Floating Edge Callout Pills (ground-floor wires, then cross-plane) */}
                {groundEdges.map((edge) => renderEdgePass(edge, 'label'))}
                {crossPlaneEdges.map((edge) => renderEdgePass(edge, 'label'))}
              </>
            )}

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

            {/* Layer 4d: Step Focus Overlays (Focus Ring, Active Auras, Hop-by-Hop Pulses & Numbered Hop Markers) */}
            {activeFlow && hasActiveFlowStep && !hasCompareMode && layout && (
              <g pointerEvents="none" data-iso-ui="step-focus-overlay">
                {/* Subtle luminous perimeter aura on non-focus active step entities */}
                {isStepFocusActive &&
                  Array.from(visibleActiveEntitySet).map((aid) => {
                    if (aid === visibleFocusId) return null;
                    const n = layout.nodesById[aid];
                    if (!n || n.kind === 'zone') return null;
                    const liftY = getFloatingPlaneLiftY(
                      n,
                      effectiveExplodeFactor,
                      activeViewPreset,
                    );
                    const ringRect = {
                      x: n.rect.x - 3,
                      y: n.rect.y - 3,
                      width: n.rect.width + 6,
                      height: n.rect.height + 6,
                    };
                    const zBase = n.isMacroAssembly ? 12 : 1;
                    const ringPath = pointsToSvgPath(extrudeTopFace(ringRect, zBase), true);
                    const ringColor = n.entity.zoneColor || '#0EA5E9';
                    return (
                      <path
                        key={`active-aura-${aid}`}
                        d={ringPath}
                        transform={`translate(0, ${(liftY - 5).toFixed(1)})`}
                        fill="none"
                        stroke={ringColor}
                        strokeWidth={2.1}
                        strokeLinejoin="round"
                        opacity={0.78}
                        style={{
                          filter: `drop-shadow(0 0 6px ${hexToRgba(ringColor, 0.55)})`,
                        }}
                      />
                    );
                  })}

                {/* Faint dotted destination preview ring on next step's focus entity */}
                {isStepFocusActive &&
                  nextStepVisibleFocusId &&
                  !visibleActiveEntitySet.has(nextStepVisibleFocusId) &&
                  (() => {
                    const nextNode = layout.nodesById[nextStepVisibleFocusId];
                    if (!nextNode) return null;
                    const liftY = getFloatingPlaneLiftY(
                      nextNode,
                      effectiveExplodeFactor,
                      activeViewPreset,
                    );
                    const ringRect = {
                      x: nextNode.rect.x - 4,
                      y: nextNode.rect.y - 4,
                      width: nextNode.rect.width + 8,
                      height: nextNode.rect.height + 8,
                    };
                    const zBase =
                      nextNode.kind === 'zone' ? 0 : nextNode.isMacroAssembly ? 12 : 1;
                    const ringPath = pointsToSvgPath(extrudeTopFace(ringRect, zBase), true);
                    return (
                      <path
                        data-iso-ui="next-focus-preview-ring"
                        d={ringPath}
                        transform={liftY !== 0 ? `translate(0, ${liftY.toFixed(1)})` : undefined}
                        fill="none"
                        stroke={theme === 'dark' ? '#38BDF8' : '#0284C7'}
                        strokeWidth={1.8}
                        strokeDasharray="4 4"
                        strokeLinejoin="round"
                        opacity={0.44}
                      />
                    );
                  })()}

                {/* Strong Focus Ring around the step's focus entity */}
                {visibleFocusId &&
                  (() => {
                    const focusNode = layout.nodesById[visibleFocusId];
                    if (!focusNode) return null;
                    const liftY = getFloatingPlaneLiftY(
                      focusNode,
                      effectiveExplodeFactor,
                      activeViewPreset,
                    );
                    const yShift =
                      liftY + (focusNode.kind === 'zone' ? 0 : isStepFocusActive ? -9 : -6);
                    const pad = focusNode.kind === 'zone' ? 5 : 6;
                    const ringRect = {
                      x: focusNode.rect.x - pad,
                      y: focusNode.rect.y - pad,
                      width: focusNode.rect.width + pad * 2,
                      height: focusNode.rect.height + pad * 2,
                    };
                    const zBase =
                      focusNode.kind === 'zone' ? 0 : focusNode.isMacroAssembly ? 12 : 1;
                    const corners = extrudeTopFace(ringRect, zBase);
                    const ringPath = pointsToSvgPath(corners, true);
                    const ringColor = theme === 'dark' ? '#FBBF24' : '#F59E0B';
                    return (
                      <g
                        data-iso-ui="focus-entity-ring"
                        data-focus-entity={visibleFocusId}
                        transform={`translate(0, ${yShift.toFixed(1)})`}
                      >
                        <path
                          d={ringPath}
                          fill="none"
                          stroke={ringColor}
                          strokeWidth={9.5}
                          strokeLinejoin="round"
                          className="iso-focus-ring-pulse"
                        />
                        <path
                          d={ringPath}
                          fill="none"
                          stroke={theme === 'dark' ? '#0F172A' : '#FFFFFF'}
                          strokeWidth={4.5}
                          strokeLinejoin="round"
                          opacity={0.92}
                        />
                        <path
                          d={ringPath}
                          fill="none"
                          stroke={ringColor}
                          strokeWidth={2.6}
                          strokeLinejoin="round"
                          style={{
                            filter: `drop-shadow(0 0 8px ${hexToRgba(ringColor, 0.72)})`,
                          }}
                        />
                        {corners.map((c, ci) => (
                          <circle
                            key={`fc-${ci}`}
                            cx={c.x}
                            cy={c.y}
                            r={3.2}
                            fill={ringColor}
                            stroke={theme === 'dark' ? '#0F172A' : '#FFFFFF'}
                            strokeWidth={1.3}
                          />
                        ))}
                      </g>
                    );
                  })()}

                {/* Sequential Hop-by-Hop Animated Packet Pulse along ordered activeLinkIds */}
                {activeLivePackets &&
                  orderedFlowHops.length > 0 &&
                  (() => {
                    const nHops = orderedFlowHops.length;
                    const hopDur = 0.92;
                    const cycleDur = Math.max(1.45, nHops * hopDur);
                    const pulseScale = Math.min(1.45, Math.max(0.9, 0.78 / Math.max(0.18, lodScale)));

                    return orderedFlowHops.map((hop, idx) => {
                      if (nHops === 1) {
                        return (
                          <g key={`hop-pulse-${hop.key}`} data-iso-ui="flow-hop-pulse">
                            <g>
                              <circle cx={0} cy={0} r={7.2 * pulseScale} fill={hop.color} opacity={0.28} />
                              <circle
                                cx={0}
                                cy={0}
                                r={4.1 * pulseScale}
                                fill={hop.color}
                                stroke="#FFFFFF"
                                strokeWidth={1.1 * pulseScale}
                              />
                              <circle cx={0} cy={0} r={1.6 * pulseScale} fill="#FFFFFF" />
                              <animateMotion
                                path={hop.orientedPath}
                                dur={`${cycleDur.toFixed(2)}s`}
                                repeatCount="indefinite"
                              />
                            </g>
                          </g>
                        );
                      }

                      const t0 = idx / nHops;
                      const t1 = (idx + 1) / nHops;
                      const eps = Math.min(0.018, (t1 - t0) * 0.08);
                      let keyPoints: string;
                      let keyTimes: string;
                      let opValues: string;
                      let opKeyTimes: string;

                      if (idx === 0) {
                        keyPoints = '0;1;1';
                        keyTimes = `0;${t1.toFixed(4)};1`;
                        opValues = '1;1;0;0';
                        opKeyTimes = `0;${(t1 - eps).toFixed(4)};${t1.toFixed(4)};1`;
                      } else if (idx === nHops - 1) {
                        keyPoints = '0;0;1';
                        keyTimes = `0;${t0.toFixed(4)};1`;
                        opValues = '0;0;1;1';
                        opKeyTimes = `0;${t0.toFixed(4)};${(t0 + eps).toFixed(4)};1`;
                      } else {
                        keyPoints = '0;0;1;1';
                        keyTimes = `0;${t0.toFixed(4)};${t1.toFixed(4)};1`;
                        opValues = '0;0;1;1;0;0';
                        opKeyTimes = `0;${t0.toFixed(4)};${(t0 + eps).toFixed(4)};${(t1 - eps).toFixed(4)};${t1.toFixed(4)};1`;
                      }

                      return (
                        <g key={`hop-pulse-${hop.key}`} data-iso-ui="flow-hop-pulse">
                          <g opacity={0}>
                            <circle cx={0} cy={0} r={7.2 * pulseScale} fill={hop.color} opacity={0.3} />
                            <circle
                              cx={0}
                              cy={0}
                              r={4.2 * pulseScale}
                              fill={hop.color}
                              stroke="#FFFFFF"
                              strokeWidth={1.15 * pulseScale}
                            />
                            <circle cx={0} cy={0} r={1.65 * pulseScale} fill="#FFFFFF" />
                            <animateMotion
                              path={hop.orientedPath}
                              dur={`${cycleDur.toFixed(2)}s`}
                              keyPoints={keyPoints}
                              keyTimes={keyTimes}
                              calcMode="linear"
                              repeatCount="indefinite"
                            />
                            <animate
                              attributeName="opacity"
                              values={opValues}
                              keyTimes={opKeyTimes}
                              dur={`${cycleDur.toFixed(2)}s`}
                              repeatCount="indefinite"
                            />
                          </g>
                        </g>
                      );
                    });
                  })()}

                {/* Numbered Hop Markers (1 -> 2 -> 3...) + Midpoint Direction Chevrons */}
                {orderedFlowHops.map((hop) => {
                  const badgeScale = lodLabelFactor(lodScale, 10.5, 1.45, 10.6);
                  const chevScale = Math.min(1.5, Math.max(0.95, 0.78 / Math.max(0.18, lodScale)));
                  return (
                    <g key={`hop-marker-${hop.key}`}>
                      {/* Midpoint directional arrow chevron oriented along true hop direction */}
                      <polygon
                        points="-4.5,-3.8 4.2,0 -4.5,3.8"
                        fill={hop.color}
                        stroke={theme === 'dark' ? '#0F172A' : '#FFFFFF'}
                        strokeWidth={1.1}
                        transform={`translate(${hop.chevronAnchor.x.toFixed(1)}, ${hop.chevronAnchor.y.toFixed(1)}) rotate(${hop.angleDeg.toFixed(1)}) scale(${chevScale.toFixed(3)})`}
                      />
                      {/* Counter-transformed numbered hop badge */}
                      <g
                        data-iso-ui="flow-hop-badge"
                        data-hop-number={hop.hopNumber}
                        transform={`${getCadCounterTransform(hop.badgeAnchor.x, hop.badgeAnchor.y, activeViewPreset)} scale(${badgeScale.toFixed(3)})`}
                      >
                        <circle
                          cx={0}
                          cy={0}
                          r={12.4}
                          fill={hexToRgba(hop.color, theme === 'dark' ? 0.34 : 0.24)}
                        />
                        <circle
                          cx={0}
                          cy={0}
                          r={9.8}
                          fill={hop.color}
                          stroke={theme === 'dark' ? '#0F172A' : '#FFFFFF'}
                          strokeWidth={2}
                          style={{
                            filter: `drop-shadow(0 2px 6px ${hexToRgba(hop.color, 0.58)})`,
                          }}
                        />
                        <text
                          x={0}
                          y={3.6}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize={10.5}
                          fontWeight={800}
                          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {hop.hopNumber}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>
            )}
          </g>
        </g>
      </svg>

      {/* Step Focus Caption Card anchored next to focus entity (collision-avoiding, flips sides) */}
      {activeFlow && activeStep && stepCaptionGeometry && (
        <IsoStepCaptionCard
          step={activeStep}
          stepDisplayNumber={activeStepDisplayNumber}
          totalVisibleSteps={totalVisibleSteps}
          entityById={entityById}
          busById={busById}
          focusScreenRect={stepCaptionGeometry.focusScreenRect}
          activeBlockRects={stepCaptionGeometry.activeBlockRects}
          otherBlockRects={stepCaptionGeometry.otherBlockRects}
          activeEdgePoints={stepCaptionGeometry.activeEdgePoints}
          isFocusMode={isStepFocusActive}
          hudObstacles={stepCaptionGeometry.hudObstacles}
          safeBounds={stepCaptionGeometry.safeBounds}
          viewport={viewport}
          theme={theme}
          onSelectEntity={handleSelectEntity}
        />
      )}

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

      {/* Top HUD Bar: L1/L2/L3 Switcher + Quick-Jump / Sibling Switcher */}
      <div className="pointer-events-none absolute top-3 left-3 right-16 z-20 flex items-center">
        <IsoLevelBar
          entities={entities}
          buses={buses}
          flows={flows}
          zoomEntityId={zoomEntityId}
          selectedEntityId={selectedEntityId}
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
          onFocusEntity={handleQuickFocusEntity}
          onStartFlow={onStartFlow}
          onLocatePacket={handleLocatePacket}
        />
      </div>

      {/* Left HUD Rail: CAD Studio Controls + Collapsible Visual Legend + Compare Legend */}
      <div
        data-iso-ui="left-rail"
        className="pointer-events-none absolute top-[52px] left-3 z-20 flex max-h-[calc(100%-108px)] flex-col items-start gap-1.5 overflow-y-auto pr-0.5"
      >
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
          showSpecDots={activeShowSpecDots}
          onShowSpecDotsChange={(v) =>
            onSetShowSpecDots ? onSetShowSpecDots(v) : setLocalShowSpecDots(v)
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

        <IsoLegend
          theme={theme}
          isOpen={activeLegendOpen}
          onOpenChange={(open) => applyLegendOpen(open, true)}
          showSpecLayers={activeShowSpecLayers}
          onToggleSpecLayers={() =>
            onShowSpecLayersChange
              ? onShowSpecLayersChange(!activeShowSpecLayers)
              : setLocalShowSpecLayers(!activeShowSpecLayers)
          }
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

      {/* Floating Hover Readout Pill (single-line status bar neatly above bottom preset bar) */}
      {!isDragging && (hoveredNode || hoveredReadoutBus) && (
        <div
          data-iso-ui="hover-readout-pill"
          className="pointer-events-none absolute bottom-[62px] left-1/2 z-20 inline-flex max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] shadow-lg backdrop-blur-md"
          style={{
            backgroundColor:
              theme === 'dark' ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)',
            borderColor: theme === 'dark' ? 'rgba(51, 65, 85, 0.85)' : '#E2E8F0',
            color: palette.text,
          }}
        >
          {hoveredNode ? (
            (() => {
              const ent = hoveredNode.entity;
              const accent = ent.zoneColor || '#0284C7';
              const tagLabel = hoveredNode.isFloatingGlassPlane
                ? resolveFloatingGlassMaterial(hoveredNode.layerKind, ent.planeTags, theme).tag
                : resolveEntityVisualKind(ent).compactBadge;
              const isDrillable = hoveredNode.totalDescendantCount > 0;
              return (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: accent }}
                  />
                  <span className="max-w-[220px] truncate font-semibold sm:max-w-[300px]">
                    {ent.name}
                  </span>
                  <span
                    className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wide"
                    style={{
                      backgroundColor: hexToRgba(accent, theme === 'dark' ? 0.22 : 0.12),
                      color: theme === 'dark' ? '#E2E8F0' : accent,
                    }}
                  >
                    {tagLabel}
                  </span>
                  <span
                    className="hidden shrink-0 font-mono text-[10px] sm:inline"
                    style={{ color: palette.mutedText }}
                  >
                    ·{' '}
                    {isDrillable
                      ? `Click: trace I/O · Double-click: drill (+${hoveredNode.totalDescendantCount})`
                      : 'Click: trace I/O & inspect'}
                  </span>
                </>
              );
            })()
          ) : hoveredReadoutBus ? (
            (() => {
              const fam = resolveWireStyleFamily(hoveredReadoutBus, theme);
              const bw = hoveredReadoutBus.bandwidth ?? hoveredReadoutBus.lanesOrWidth;
              return (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: fam.color }}
                  />
                  <span className="max-w-[220px] truncate font-semibold sm:max-w-[300px]">
                    {hoveredReadoutBus.label}
                  </span>
                  <span
                    className="shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold"
                    style={{
                      borderColor: hexToRgba(fam.color, 0.45),
                      backgroundColor: hexToRgba(fam.color, theme === 'dark' ? 0.22 : 0.1),
                      color: theme === 'dark' ? '#F8FAFC' : fam.color,
                    }}
                  >
                    {fam.shortLabel}
                  </span>
                  {bw && (
                    <span
                      className="hidden shrink-0 font-mono text-[10px] font-semibold tabular-nums md:inline"
                      style={{ color: palette.text }}
                    >
                      · {bw}
                    </span>
                  )}
                  <span
                    className="hidden shrink-0 font-mono text-[10px] sm:inline"
                    style={{ color: palette.mutedText }}
                  >
                    · Click: inspect bus
                  </span>
                </>
              );
            })()
          ) : null}
        </div>
      )}

      {/* Bottom-Center CAD View Preset Bar (Isometric 3D | Top-Down PCB | Up Level | Focus | Reset View) */}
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
            { id: 'isometric', label: 'Isometric 3D', shortLabel: 'Iso', title: 'Isometric 3D' },
            { id: 'top-down', label: 'Top-Down PCB', shortLabel: 'Top', title: 'Top-Down PCB' },
          ] as const
        ).map((preset) => {
          const isActive =
            preset.id === 'isometric'
              ? activeViewPreset !== 'top-down'
              : activeViewPreset === 'top-down';
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isActive}
              title={preset.title}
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
            title="Up Level (Backspace)"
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
          data-iso-ui="zoom-to-selection"
          title="Focus Selection (F)"
          onClick={() => handleZoomToSelection(true)}
          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-all sm:px-3 sm:py-1.5 sm:text-xs ${
            hasZoomSelectionTarget
              ? theme === 'dark'
                ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/30 hover:text-white'
                : 'bg-sky-50 text-[#0284C7] ring-1 ring-sky-300/70 hover:bg-sky-100'
              : theme === 'dark'
                ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
          }`}
        >
          <Crosshair size={13} className="shrink-0" />
          <span className="sm:hidden">Focus</span>
          <span className="hidden sm:inline">Focus</span>
        </button>

        <button
          type="button"
          data-iso-ui="reset-view"
          title="Reset View (R)"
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

      {/* Subtle Bottom-Left Z-Stack Material Legend Chip (only when IsoLegend is collapsed) */}
      {!isLayouting &&
        !activeLegendOpen &&
        zoomEntityId === null &&
        effectiveMode === 'macro' &&
        hasFloatingGlassPlanes &&
        viewport.width >= 1220 &&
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

      {/* Corner minimap (shown automatically when zoomed in on wide desktop when Left Rail is collapsed) */}
      {!isLayouting &&
        !cadControlsOpen &&
        !activeLegendOpen &&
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
          title="Fit All (0)"
          onClick={handleFitToView}
          className="rounded-lg p-1.5 transition hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Maximize2 size={15} />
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
