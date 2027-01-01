import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import {
  computeIsoLayout,
  computeStackFloorLiftY,
  resolveEffectiveLayerKind,
  resolveEffectiveLayoutMode,
  type IsoBoundaryPort,
  type IsoEdgeChannelKind,
  type IsoLayoutEdge,
  type IsoLayoutMode,
  type IsoLayoutNode,
  type IsoLayoutResult,
  type ResolvedIsoLayoutMode,
} from '../../layout/elkIsoLayout';
import {
  analyzeStepPath,
  buildAtlasGraphIndex,
  getEntityConnections,
  getEntityLocation,
  isAncestorOf,
} from '../../lib/flowPath';
import {
  getHeadlineMetrics,
  getPrimarySpecBadge,
  getZoneSpecBadges,
  type SpecAuthorityBadge,
} from '../../lib/specBadges';
import {
  buildSpecCatalog,
  computeTraceHighlight,
  type PortDirection,
  type SpecCatalog,
  type TraceHighlightState,
} from '../../lib/specTrace';
import {
  getOptionImpact,
  type OptionImpact,
  type ResolvedStackProfile,
  type StackDisplayMode,
} from '../../lib/stackConfigurator';
import type {
  AtlasDataset,
  BusLink,
  Entity,
  EntityMetricItem,
  Flow,
  FlowStep,
  PlaneId,
  StackConfiguratorDefinition,
} from '../../schema/atlas';
import { NandHierarchy3DCutawaySvg } from '../nand';
import {
  IsoBlock,
  resolveEntityVisualKind,
  type CompareRole,
  type StackPreviewState,
  type StackVisualState,
} from './IsoBlock';
import { IsoDrilledChassis, computeDecollidedBoundaryPortTabs } from './IsoDrilledChassis';
import { resolveSculptureArchetype } from './IsoHardwareSculpture';
import { IsoLegend } from './IsoLegend';
import {
  IsoLevelBar,
  type StepSpanEntityItem,
  type UnifiedFocusRegionItem,
} from './IsoLevelBar';
import {
  IsoLink,
  resolveEdgeLiftedGeometry,
  type FlowLinkRole,
  type FlowSpotlightWireMode,
} from './IsoLink';
import { IsoMinimap } from './IsoMinimap';
import {
  IsoBoundaryPortPopover,
  IsoEdgeBundlePopover,
  IsoEdgeTooltip,
  IsoNodeTooltip,
  IsoStepCaptionCard,
  type ScreenRect,
} from './IsoOverlays';
import { IsoZone } from './IsoZone';
import { SyncedStackDeck } from './SyncedStackDeck';
import { resolvePhysicalHardwareAnchors } from '../../lib/matrixModel';
import { resolveZoneCadSprite } from './cadHardwareSprites';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  ISO_COS,
  ISO_SIN,
  LOD_EDGE_LABEL_MIN_SCALE,
  computeFloatingPlaneLiftY,
  extrudeTopFace,
  formatBusInterconnectBadge,
  formatCompactCadTracePill,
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
  resolveFlowStepExpandedZoneIds,
  resolveStepFocusView,
  useAtlasStore,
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
  /** Unified high-resolution single-page architectural schematic layout mode. */
  layoutMode?: IsoLayoutMode;
  /** CAD Studio controls (controlled or uncontrolled with sensible defaults). */
  explodeFactor?: number;
  showSpecLayers?: boolean;
  showSpecGovernanceLinks?: boolean;
  onSetShowSpecGovernanceLinks?: (show: boolean) => void;
  showHeatsink?: boolean;
  xrayMode?: boolean;
  showCalloutLabels?: boolean;
  showCadSprites?: boolean;
  livePacketsActive?: boolean;
  cadViewPreset?: CadViewPreset;
  cameraFocusRegionId?: string | null;
  cameraFocusNonce?: number;
  onFocusRegion?: (entityId: string | null) => void;
  expandedIsoZoneIds?: string[];
  onToggleIsoZone?: (zoneId: string) => void;
  onExpandAllIsoZones?: (zoneIds: string[]) => void;
  onCollapseAllIsoZones?: () => void;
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
  onRecenterFlow?: () => void;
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
  onShowCadSpritesChange?: (show: boolean) => void;
  onLivePacketsActiveChange?: (active: boolean) => void;
  onCadViewPresetChange?: (preset: CadViewPreset) => void;
  onResetCadView?: () => void;
  onOpenFtlLab?: () => void;
  onStartFlow?: (flowId: string) => void;
  onLocateEntity?: (entityId: string) => void;
  /** Live Dynamic Stack Configurator props (100% domain-agnostic; Flow Step Focus takes priority during flows). */
  stackConfigurator?: StackConfiguratorDefinition | null;
  stackProfile?: ResolvedStackProfile | null;
  stackDisplayMode?: StackDisplayMode;
  /** Option currently hovered/focused in the Stack Builder for zero-relayout live canvas preview. */
  stackPreview?: { layerId: string; optionId: string } | null;
  /** Desktop pixel width of the left-docked Stack Builder panel (`0` when closed or on mobile sheet). */
  leftPanelWidth?: number;
  onOpenStackBuilder?: (layerId?: string) => void;
  onOpenStackModal?: () => void;
  onOpenSetupGate?: () => void;
  onSetStackDisplayMode?: (mode: StackDisplayMode) => void;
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

interface BoundaryPortPopoverState {
  portId: string;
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
  showCadSprites = true,
): IsoLayoutResult['bounds'] {
  const hasFloatingPlanes = res.blocks.some((b) => b.isFloatingGlassPlane);
  const isStackedFloors = Boolean(res.isStackedFloorLayout);
  const hasFoldedCadSprites =
    showCadSprites &&
    preset === 'isometric' &&
    res.zones.some(
      (z) =>
        z.isUnifiedZone &&
        Boolean(z.isFolded) &&
        !z.hasVisibleChildren &&
        resolveZoneCadSprite(z.entity) !== null,
    );
  if (
    preset === 'isometric' &&
    effectiveExplode <= 0.01 &&
    !hasFloatingPlanes &&
    !isStackedFloors &&
    !hasFoldedCadSprites
  ) {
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
    if (
      showCadSprites &&
      preset === 'isometric' &&
      n.kind === 'zone' &&
      n.isUnifiedZone &&
      n.isFolded &&
      !n.hasVisibleChildren &&
      resolveZoneCadSprite(n.entity) !== null
    ) {
      const isoSpanW = (n.rect.width + n.rect.height) * ISO_COS;
      const isoSpanH = (n.rect.width + n.rect.height) * ISO_SIN;
      includeScreenPill(
        n.centerIso.x,
        n.centerIso.y - 6,
        isoSpanW * 0.56,
        isoSpanW * 0.56,
        isoSpanH * 0.69,
        isoSpanH * 0.69,
      );
      const sePt = toIso(n.rect.x + n.rect.width, n.rect.y + n.rect.height, 0);
      // Reserve full South-West Folded Hardware Info Card pinned at (se.x - 10, se.y + 8)
      includeScreenPill(sePt.x - 10, sePt.y + 8, 408, 12, 8, 118);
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
  if (res.nandCutawayBay) {
    const bay = res.nandCutawayBay;
    includeScreenPill(
      bay.isoCenter.x,
      bay.isoCenter.y,
      bay.width * 0.5 + 14,
      bay.width * 0.5 + 14,
      bay.height * 0.5 + 34,
      bay.height * 0.5 + 14,
    );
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
  layoutMode = 'unified',
  explodeFactor: explodeFactorProp,
  showSpecLayers: showSpecLayersProp,
  showSpecGovernanceLinks: showSpecGovernanceLinksProp,
  onSetShowSpecGovernanceLinks,
  showHeatsink: showHeatsinkProp,
  xrayMode: xrayModeProp,
  showCalloutLabels: showCalloutLabelsProp,
  showCadSprites: showCadSpritesProp,
  livePacketsActive: livePacketsActiveProp,
  cadViewPreset: cadViewPresetProp,
  cameraFocusRegionId = null,
  cameraFocusNonce,
  onFocusRegion,
  expandedIsoZoneIds: expandedIsoZoneIdsProp,
  onToggleIsoZone,
  onExpandAllIsoZones,
  onCollapseAllIsoZones,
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
  onRecenterFlow,
  showLegend: showLegendProp,
  onSetShowLegend,
  onSetShowSpecDots,
  onTriggerZoomToSelection,
  onSetActiveSpecLensId,
  onClearTraceAndLens,
  onSelectEntity,
  onSelectLink,
  onDrillDown,
  onZoomOut,
  onSelectLevel,
  onLayoutModeChange,
  onNavigateToZoom,
  onExplodeFactorChange,
  onShowSpecLayersChange,
  onXrayModeChange,
  onShowCalloutLabelsChange,
  onShowCadSpritesChange,
  onLivePacketsActiveChange,
  onCadViewPresetChange,
  onResetCadView,
  onOpenFtlLab,
  onStartFlow,
  onLocateEntity,
  stackConfigurator = null,
  stackProfile = null,
  stackDisplayMode,
  stackPreview = null,
  leftPanelWidth = 0,
  onOpenStackBuilder,
  onOpenStackModal,
  onOpenSetupGate,
  onSetStackDisplayMode,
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
  const [settledExpandedKey, setSettledExpandedKey] = useState<string>('');
  const [isLayouting, setIsLayouting] = useState<boolean>(true);
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [hoveredBusId, setHoveredBusId] = useState<string | null>(null);
  const [hoveredPortId, setHoveredPortId] = useState<string | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [bundlePopover, setBundlePopover] = useState<BundlePopoverState | null>(null);
  const [boundaryPortPopover, setBoundaryPortPopover] =
    useState<BoundaryPortPopoverState | null>(null);
  const [uncontrolledMode, setUncontrolledMode] = useState<IsoLayoutMode | null>(null);

  // Uncontrolled fallbacks for CAD Studio, Legend, Signal Channels & Unified Fold/Expand state
  const [localExplode, setLocalExplode] = useState<number>(DEFAULT_EXPLODE_FACTOR);
  const [localShowSpecLayers, setLocalShowSpecLayers] = useState<boolean>(true);
  const [localShowSpecGovernanceLinks, setLocalShowSpecGovernanceLinks] = useState<boolean>(false);
  const [localHeatsink, setLocalHeatsink] = useState<boolean>(false);
  const [localXray, setLocalXray] = useState<boolean>(false);
  const [localCallouts, setLocalCallouts] = useState<boolean>(true);
  const [localShowCadSprites, setLocalShowCadSprites] = useState<boolean>(true);
  const [localShowSpecDots, setLocalShowSpecDots] = useState<boolean>(false);
  const [localLivePackets, setLocalLivePackets] = useState<boolean>(true);
  const [localViewPreset, setLocalViewPreset] = useState<CadViewPreset>('isometric');
  const [localLegendOpen, setLocalLegendOpen] = useState<boolean>(false);
  const [localExpandedZoneIds, setLocalExpandedZoneIds] = useState<string[]>([]);
  const [activeFocusRegionId, setActiveFocusRegionId] = useState<string | null>(
    cameraFocusRegionId ?? null,
  );
  const [enabledChannelKinds, setEnabledChannelKinds] = useState<Set<IsoEdgeChannelKind>>(
    () => new Set<IsoEdgeChannelKind>(['data', 'control', 'oob-security']),
  );
  const [canvasPerspective, setCanvasPerspective] = useState<'all' | 'physical' | 'stack'>('physical');
  const [wireFocusMode, setWireFocusMode] = useState<'focus' | 'all'>('focus');
  const [syncedDeckOpen, setSyncedDeckOpen] = useState<boolean>(true);
  const [deckHoverEntityId, setDeckHoverEntityId] = useState<string | null>(null);
  const [deckHoverAnchorIds, setDeckHoverAnchorIds] = useState<string[]>([]);
  const prevPresetBeforeTraceRef = useRef<CadViewPreset | null>(null);
  const pendingFocusZoneAfterLayoutRef = useRef<string | null>(null);
  const pendingRefitAfterCollapseRef = useRef<boolean>(false);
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

  // Builder-aware desktop left offset (`0` on mobile sheet or when builder is closed)
  const isDesktopViewport =
    typeof window !== 'undefined' ? window.innerWidth >= 768 : viewport.width >= 768;
  const effectiveLeftPanelWidth =
    isDesktopViewport && leftPanelWidth > 0
      ? Math.min(leftPanelWidth, Math.max(0, viewport.width - 220))
      : 0;
  const effectiveLeftPanelWidthRef = useRef<number>(effectiveLeftPanelWidth);
  effectiveLeftPanelWidthRef.current = effectiveLeftPanelWidth;
  const visibleCanvasWidth = Math.max(200, viewport.width - effectiveLeftPanelWidth);
  const isBuilderSqueezingLeftRail =
    effectiveLeftPanelWidth > 0 && visibleCanvasWidth < 720;

  // Auto-collapse Legend whenever a guided flow starts OR left-docked builder narrows canvas.
  const prevCollapseReasonRef = useRef<boolean>(Boolean(activeFlow) || isBuilderSqueezingLeftRail);
  useEffect(() => {
    const shouldAutoCollapse = Boolean(activeFlow) || isBuilderSqueezingLeftRail;
    if (shouldAutoCollapse !== prevCollapseReasonRef.current) {
      prevCollapseReasonRef.current = shouldAutoCollapse;
      if (shouldAutoCollapse) {
        applyLegendOpen(false, false);
      }
    }
  }, [activeFlow, isBuilderSqueezingLeftRail, applyLegendOpen]);

  const activeExplodeFactor = explodeFactorProp ?? localExplode;
  const activeShowSpecLayers = showSpecLayersProp ?? localShowSpecLayers;
  const activeShowSpecGovernanceLinks =
    showSpecGovernanceLinksProp ?? localShowSpecGovernanceLinks;
  const activeShowHeatsink = showHeatsinkProp ?? localHeatsink;
  const activeXrayMode = xrayModeProp ?? localXray;
  const activeShowCalloutLabels = showCalloutLabelsProp ?? localCallouts;
  const activeShowCadSprites = showCadSpritesProp ?? localShowCadSprites;
  const activeShowSpecDots = showSpecDotsProp ?? localShowSpecDots;
  const activeLivePackets = livePacketsActiveProp ?? localLivePackets;
  const activeViewPreset: CadViewPreset = cadViewPresetProp ?? localViewPreset;
  const activeExpandedZoneIds = expandedIsoZoneIdsProp ?? localExpandedZoneIds;

  const handleSetShowSpecGovernanceLinks = useCallback(
    (show: boolean) => {
      if (onSetShowSpecGovernanceLinks) {
        onSetShowSpecGovernanceLinks(show);
      } else {
        setLocalShowSpecGovernanceLinks(show);
      }
      if (onShowSpecLayersChange) {
        onShowSpecLayersChange(show);
      }
    },
    [onSetShowSpecGovernanceLinks, onShowSpecLayersChange],
  );

  const handleToggleChannelKind = useCallback(
    (channel: IsoEdgeChannelKind) => {
      if (channel === 'spec-governance') {
        handleSetShowSpecGovernanceLinks(!activeShowSpecGovernanceLinks);
        return;
      }
      setEnabledChannelKinds((prev) => {
        const next = new Set(prev);
        if (next.has(channel)) {
          next.delete(channel);
        } else {
          next.add(channel);
        }
        return next;
      });
    },
    [activeShowSpecGovernanceLinks, handleSetShowSpecGovernanceLinks],
  );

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
  const [manualPanDrifted, setManualPanDrifted] = useState(false);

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

  const graphIndex = useMemo(
    () => buildAtlasGraphIndex({ entities, buses }),
    [entities, buses],
  );

  // Dynamic Stack Configurator mode resolution (Flow Step Focus / Compare always takes priority!)
  const effectiveStackDisplayMode: StackDisplayMode =
    stackDisplayMode ?? stackProfile?.displayMode ?? 'hide-bypassed';
  const isStackModeActive = Boolean(
    stackProfile && !activeFlow && !compareHighlight,
  );
  const hasDecidedStackLayers = Boolean(stackProfile && stackProfile.decidedCount > 0);
  const isStackDimMode = isStackModeActive && effectiveStackDisplayMode === 'dim-bypassed';
  const isStackHideMode = isStackModeActive && effectiveStackDisplayMode === 'hide-bypassed';

  // Live hover preview overlay (pure visual delta via getOptionImpact — zero ELK re-layout!)
  const impactDataset = useMemo<AtlasDataset>(
    () => ({ entities, buses, flows }),
    [entities, buses, flows],
  );
  const previewImpact = useMemo<OptionImpact | null>(() => {
    if (!stackPreview || !stackConfigurator || activeFlow || compareHighlight) {
      return null;
    }
    const baseSelection = stackProfile?.selection ?? {};
    return getOptionImpact(
      impactDataset,
      stackConfigurator,
      baseSelection,
      stackPreview.layerId,
      stackPreview.optionId,
    );
  }, [
    stackPreview,
    stackConfigurator,
    activeFlow,
    compareHighlight,
    impactDataset,
    stackProfile?.selection,
  ]);

  const {
    previewAddEntityIds,
    previewBypassEntityIds,
    previewAddBusIds,
    previewBypassBusIds,
  } = useMemo(() => {
    if (!previewImpact) {
      return {
        previewAddEntityIds: new Set<string>(),
        previewBypassEntityIds: new Set<string>(),
        previewAddBusIds: new Set<string>(),
        previewBypassBusIds: new Set<string>(),
      };
    }
    return {
      previewAddEntityIds: new Set<string>(previewImpact.addsEntityIds),
      previewBypassEntityIds: new Set<string>(previewImpact.bypassesEntityIds),
      previewAddBusIds: new Set<string>(previewImpact.addsBusIds),
      previewBypassBusIds: new Set<string>(previewImpact.bypassesBusIds),
    };
  }, [previewImpact]);
  const hasPreviewImpact = Boolean(
    previewImpact &&
      (previewAddEntityIds.size > 0 ||
        previewBypassEntityIds.size > 0 ||
        previewAddBusIds.size > 0 ||
        previewBypassBusIds.size > 0),
  );

  // In Hide mode, pass pruned active entities & buses (preserving ancestors and stepping up if zoomEntityId is bypassed).
  // When 0 layers are decided and nothing is bypassed, keep all entities neutral and visible.
  const { layoutEntities, layoutBuses, effectiveZoomEntityId } = useMemo(() => {
    if (
      !isStackHideMode ||
      !stackProfile ||
      (stackProfile.bypassedEntityIds.size === 0 && stackProfile.bypassedBusIds.size === 0)
    ) {
      return {
        layoutEntities: entities,
        layoutBuses: buses,
        effectiveZoomEntityId: zoomEntityId,
      };
    }

    const keepEntityIds = new Set<string>(stackProfile.activeEntityIds);
    for (const id of Array.from(keepEntityIds)) {
      let cur = entityById.get(id)?.parentId ?? null;
      const seen = new Set<string>([id]);
      while (cur !== null && !seen.has(cur) && entityById.has(cur)) {
        seen.add(cur);
        keepEntityIds.add(cur);
        cur = entityById.get(cur)?.parentId ?? null;
      }
    }

    let safeZoomId: string | null = zoomEntityId;
    if (safeZoomId !== null && !keepEntityIds.has(safeZoomId)) {
      let cur: string | null = entityById.get(safeZoomId)?.parentId ?? null;
      const seen = new Set<string>([safeZoomId]);
      safeZoomId = null;
      while (cur !== null && !seen.has(cur) && entityById.has(cur)) {
        seen.add(cur);
        if (keepEntityIds.has(cur)) {
          safeZoomId = cur;
          break;
        }
        cur = entityById.get(cur)?.parentId ?? null;
      }
    }

    const filteredEntities = entities.filter((e) => keepEntityIds.has(e.id));
    if (filteredEntities.length === 0) {
      return {
        layoutEntities: entities,
        layoutBuses: buses,
        effectiveZoomEntityId: zoomEntityId,
      };
    }

    const filteredBuses = buses.filter(
      (b) =>
        stackProfile.activeBusIds.has(b.id) &&
        keepEntityIds.has(b.fromEntityId) &&
        keepEntityIds.has(b.toEntityId),
    );

    return {
      layoutEntities: filteredEntities,
      layoutBuses: filteredBuses,
      effectiveZoomEntityId: safeZoomId,
    };
  }, [isStackHideMode, stackProfile, entities, buses, zoomEntityId, entityById]);

  // If current zoomEntityId became bypassed while entering Hide mode, step store navigation up to its active ancestor / L1
  useEffect(() => {
    if (!isStackHideMode) return;
    if (zoomEntityId !== null && effectiveZoomEntityId !== zoomEntityId) {
      onNavigateToZoom?.(effectiveZoomEntityId);
    }
  }, [isStackHideMode, zoomEntityId, effectiveZoomEntityId, onNavigateToZoom]);

  const drilledChassisSubtreeIds = useMemo(() => {
    const set = new Set<string>();
    const cid = layout?.chassis?.entity.id;
    if (!cid) return set;
    set.add(cid);
    for (const d of graphIndex.descendantIdsByEntity.get(cid) ?? []) {
      set.add(d);
    }
    return set;
  }, [layout?.chassis?.entity.id, graphIndex]);

  const effectiveMode: ResolvedIsoLayoutMode = useMemo(
    () =>
      layout?.mode ??
      resolveEffectiveLayoutMode(activeLayoutMode, effectiveZoomEntityId, entityById),
    [layout?.mode, activeLayoutMode, effectiveZoomEntityId, entityById],
  );

  // Flow Map mode helpers: ordered entities spanned by the current step + "Return to step" drift detection
  const stepPathAnalysis = useMemo(
    () => (activeFlow && activeStep ? analyzeStepPath(graphIndex, activeFlow, activeStep) : null),
    [graphIndex, activeFlow, activeStep],
  );

  const { stepSpanItems, showStepSpansChip } = useMemo(() => {
    if (!activeFlow || !activeStep || compareHighlight) {
      return { stepSpanItems: [] as StepSpanEntityItem[], showStepSpansChip: false };
    }

    const orderedIds: string[] = [];
    const seen = new Set<string>();
    const pushId = (id: string | null | undefined) => {
      if (!id || seen.has(id) || !entityById.has(id)) return;
      seen.add(id);
      orderedIds.push(id);
    };

    if (stepPathAnalysis) {
      for (const hop of stepPathAnalysis.orderedHops) {
        pushId(hop.fromEntityId);
        pushId(hop.toEntityId);
      }
    }
    for (const eid of activeStep.activeEntityIds) {
      pushId(eid);
    }
    pushId(activeStep.focusEntityId);

    const items: StepSpanEntityItem[] = [];
    for (const eid of orderedIds) {
      const loc = getEntityLocation(graphIndex, eid);
      if (!loc) continue;
      const isDirectlyVisible = Boolean(layout?.nodesById[eid]);
      const isMappedToVisible = Boolean(
        layout && (layout.nodesById[eid] || layout.descendantToVisibleMap[eid]),
      );
      items.push({
        entity: loc.entity,
        rootEntity: loc.rootEntity,
        level: loc.level,
        isDirectlyVisible,
        isMappedToVisible,
        isFocus: activeStep.focusEntityId === eid,
        locationBreadcrumb: loc.breadcrumb,
      });
    }

    const hasOffLevelOrHidden = items.some(
      (it) => !it.isDirectlyVisible || !it.isMappedToVisible,
    );
    return {
      stepSpanItems: items,
      showStepSpansChip: Boolean(layout && items.length > 0 && hasOffLevelOrHidden),
    };
  }, [activeFlow, activeStep, compareHighlight, stepPathAnalysis, entityById, graphIndex, layout]);

  const showReturnToStep = useMemo(() => {
    if (!activeFlow || !activeStep || compareHighlight) return false;
    if (isLayouting) return false;
    // Wait until async layout settles for the current zoomEntityId before evaluating drift
    if (layout && (layout.chassis?.entity.id ?? null) !== zoomEntityId) return false;
    if (manualPanDrifted) return true;
    const expected = resolveStepFocusView(
      entities,
      buses,
      activeStep,
      zoomEntityId,
      activeLayoutMode,
    );
    const expectedResolved = resolveEffectiveLayoutMode(
      expected.layoutMode,
      expected.zoomEntityId,
      entityById,
    );
    if (zoomEntityId === expected.zoomEntityId && effectiveMode === expectedResolved) {
      return false;
    }
    // When the user intentionally clicked "Show in Map" on the active step's focus block,
    // they are directly inspecting the step focus on its home board — do not flash "Return to step"
    // until they pan away or navigate elsewhere.
    const isDirectlyInspectingStepFocus = Boolean(
      layout &&
        activeStep.focusEntityId &&
        layout.nodesById[activeStep.focusEntityId] &&
        selectedEntityId === activeStep.focusEntityId,
    );
    if (isDirectlyInspectingStepFocus) return false;
    return true;
  }, [
    activeFlow,
    activeStep,
    compareHighlight,
    isLayouting,
    layout,
    manualPanDrifted,
    entities,
    buses,
    zoomEntityId,
    activeLayoutMode,
    entityById,
    effectiveMode,
    selectedEntityId,
  ]);

  const hasFlowHelperRow = Boolean(
    activeFlow && activeStep && !compareHighlight && (showStepSpansChip || showReturnToStep),
  );
  const hasSecondTopHudRow = hasFlowHelperRow;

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

  const hasDockedSyncedDeck =
    canvasPerspective === 'physical' && viewport.width >= 1024;

  const getSafeViewportCenter = useCallback(() => {
    const effAvailW = Math.max(200, viewport.width - effectiveLeftPanelWidth);
    const reserveLeftLegendCard = activeLegendOpen && effAvailW >= 560;
    const leftPad = effectiveLeftPanelWidth + (reserveLeftLegendCard ? 236 : 20);
    const rightPad = 24;
    const topPad = hasSecondTopHudRow ? 96 : 52;
    const bottomPad = hasDockedSyncedDeck
      ? syncedDeckOpen
        ? 214
        : 64
      : viewport.width >= 720
        ? 72
        : 64;
    const availW = Math.max(200, viewport.width - leftPad - rightPad);
    const availH = Math.max(180, viewport.height - topPad - bottomPad);
    return {
      availW,
      availH,
      screenCenterX: leftPad + availW * 0.5,
      screenCenterY: topPad + availH * 0.5,
    };
  }, [
    effectiveLeftPanelWidth,
    activeLegendOpen,
    hasSecondTopHudRow,
    hasDockedSyncedDeck,
    syncedDeckOpen,
    viewport.width,
    viewport.height,
  ]);

  const computeFitCamera = useCallback(
    (bounds: IsoLayoutResult['bounds']): CameraState => {
      const { availW, availH, screenCenterX, screenCenterY } = getSafeViewportCenter();
      const scale = Math.max(
        0.18,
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

  const computeCameraForRegion = useCallback(
    (targetLayout: IsoLayoutResult, regionId: string): CameraState | null => {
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

      const bay = targetLayout.nandCutawayBay;
      if (
        bay &&
        (regionId === bay.nand.mediaRootId || bay.nand.mediaEntityIds.has(regionId))
      ) {
        const tx = m.a * bay.isoCenter.x + m.c * bay.isoCenter.y;
        const ty = m.b * bay.isoCenter.x + m.d * bay.isoCenter.y;
        minX = tx - bay.width * 0.5 - 24;
        maxX = tx + bay.width * 0.5 + 24;
        minY = ty - bay.height * 0.5 - 38;
        maxY = ty + bay.height * 0.5 + 24;
      } else {
        const targetNode =
          targetLayout.nodesById[regionId] ??
          (targetLayout.descendantToVisibleMap[regionId]
            ? targetLayout.nodesById[targetLayout.descendantToVisibleMap[regionId]]
            : null);
        if (!targetNode) return null;
        const liftY = getFloatingPlaneLiftY(targetNode, effectiveExplodeFactor, activeViewPreset);
        for (const pt of targetNode.isoTopFace) includeIso(pt.x, pt.y + liftY);
        if (activeViewPreset !== 'top-down') {
          for (const pt of targetNode.isoLeftFace) includeIso(pt.x, pt.y + liftY);
          for (const pt of targetNode.isoRightFace) includeIso(pt.x, pt.y + liftY);
        }
        includeIso(targetNode.centerIso.x, targetNode.centerIso.y + liftY);
        if (
          activeShowCadSprites &&
          activeViewPreset === 'isometric' &&
          targetNode.kind === 'zone' &&
          targetNode.isUnifiedZone &&
          targetNode.isFolded &&
          !targetNode.hasVisibleChildren &&
          resolveZoneCadSprite(targetNode.entity) !== null
        ) {
          const sePt = toIso(
            targetNode.rect.x + targetNode.rect.width,
            targetNode.rect.y + targetNode.rect.height,
            0,
          );
          includeIso(sePt.x - 290, sePt.y + 92);
          includeIso(sePt.x, sePt.y + 8);
        }
        if (!Number.isFinite(minX)) return null;
        const pad = targetNode.kind === 'zone' ? 110 : 135;
        minX -= pad;
        minY -= pad;
        maxX += pad;
        maxY += pad;
      }

      const boxW = Math.max(180, maxX - minX);
      const boxH = Math.max(150, maxY - minY);
      const { availW, availH, screenCenterX, screenCenterY } = getSafeViewportCenter();
      const targetScale = Math.max(
        0.24,
        Math.min(1.18, Math.min(availW / boxW, availH / boxH)),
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
      presetMatrix,
      effectiveExplodeFactor,
      activeViewPreset,
      activeShowCadSprites,
      getSafeViewportCenter,
    ],
  );
  const computeCameraForRegionRef = useRef(computeCameraForRegion);
  computeCameraForRegionRef.current = computeCameraForRegion;

  const currentFlowStepKey = activeFlow
    ? `${activeFlow.id}::${activeStep?.id ?? activeStepIndex}`
    : null;
  const [manualZoneOverrideStepKey, setManualZoneOverrideStepKey] = useState<string | null>(null);

  // During guided flows in Map mode, automatically unfold ONLY the root domain(s)
  // containing the active focus entity (unless the user manually toggled zones on this step).
  const effectiveExpandedZoneIds = useMemo(() => {
    const activeFocus =
      focusEntityId !== undefined ? focusEntityId : (activeStep?.focusEntityId ?? null);
    if (
      activeFlow &&
      activeFocus &&
      entityById.has(activeFocus) &&
      manualZoneOverrideStepKey !== currentFlowStepKey
    ) {
      if (expandedIsoZoneIdsProp !== undefined && activeExpandedZoneIds.length > 0) {
        return activeExpandedZoneIds;
      }
      const syntheticStep: FlowStep = activeStep ?? {
        id: '__focus__',
        title: '',
        explanation: '',
        focusEntityId: activeFocus,
        activeEntityIds: activeEntityIds ?? [activeFocus],
        activeLinkIds: activeLinkIds ?? [],
        stateVisualPatches: [],
        branches: [],
        specOverlays: [],
        sourceCitation: '',
      };
      return resolveFlowStepExpandedZoneIds(entities, buses, syntheticStep);
    }
    return activeExpandedZoneIds;
  }, [
    activeExpandedZoneIds,
    expandedIsoZoneIdsProp,
    activeFlow,
    activeStep,
    activeEntityIds,
    activeLinkIds,
    focusEntityId,
    currentFlowStepKey,
    manualZoneOverrideStepKey,
    entities,
    buses,
    entityById,
  ]);

  const effectiveExpandedKey = useMemo(
    () => [...effectiveExpandedZoneIds].sort().join(','),
    [effectiveExpandedZoneIds],
  );

  // Clear ephemeral popovers / hover / manual pan drift on zoom level, active flow, or active step change
  useEffect(() => {
    setBundlePopover(null);
    setBoundaryPortPopover(null);
    setHoveredEntityId(null);
    setHoveredEdgeId(null);
    setHoveredBusId(null);
    setHoveredPortId(null);
    setManualPanDrifted(false);
  }, [zoomEntityId, activeLayoutMode, activeFlow?.id, activeStep?.id]);

  // Dismiss bundle / boundary-port popovers on Escape, and support Backspace up-leveling when drilled in
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (bundlePopover || boundaryPortPopover)) {
        setBundlePopover(null);
        setBoundaryPortPopover(null);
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
            setBoundaryPortPopover(null);
            onZoomOut();
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bundlePopover, boundaryPortPopover, zoomEntityId, activeLayoutMode, onZoomOut]);

  const handleSetCanvasPerspective = useCallback(
    (next: 'all' | 'physical' | 'stack') => {
      setCanvasPerspective(next);
      // When entering Physical or Stack perspective while everything is folded, auto-expand matching domains
      // so the user immediately sees the chips/memory regions or layered software stack!
      if (next !== 'all' && activeExpandedZoneIds.length === 0) {
        const rootsToOpen = layoutEntities
          .filter((e) => e.parentId === null)
          .filter((root) => {
            const lk = resolveEffectiveLayerKind(root, entityById);
            if (next === 'physical') {
              return lk === 'physical-chassis' || lk === 'physical-interconnect';
            }
            return (
              lk !== 'physical-interconnect' &&
              (lk !== 'physical-chassis' ||
                layoutEntities.some(
                  (child) =>
                    child.parentId === root.id &&
                    resolveEffectiveLayerKind(child, entityById) !== 'physical-chassis',
                ))
            );
          })
          .slice(0, 2)
          .map((r) => r.id);
        if (rootsToOpen.length > 0) {
          if (onExpandAllIsoZones) {
            onExpandAllIsoZones(rootsToOpen);
          } else {
            setLocalExpandedZoneIds(rootsToOpen);
          }
        }
      }
      pendingRefitAfterCollapseRef.current = true;
    },
    [activeExpandedZoneIds.length, layoutEntities, entityById, onExpandAllIsoZones],
  );

  // Domain-agnostic entity filter for Physical HW vs. Software/Protocol Stack views
  const perspectiveHiddenEntityIds = useMemo(() => {
    if (canvasPerspective === 'all') return undefined;
    const hidden = new Set<string>();
    const isNonPhysicalKind = (lk: ReturnType<typeof resolveEffectiveLayerKind>): boolean =>
      lk === 'software-plane' ||
      lk === 'protocol-plane' ||
      lk === 'logical-plane' ||
      lk === 'compliance-plane';

    if (canvasPerspective === 'physical') {
      for (const ent of layoutEntities) {
        const lk = resolveEffectiveLayerKind(ent, entityById);
        if (
          isNonPhysicalKind(lk) ||
          /translation-table|mapping-table/i.test(ent.category)
        ) {
          hidden.add(ent.id);
        }
      }
      return hidden.size > 0 ? hidden : undefined;
    }

    // 'stack' perspective: hide pure-hardware branches that contain zero non-physical descendants
    const hasNonPhysicalDescendant = new Map<string, boolean>();
    const childrenMap = new Map<string, Entity[]>();
    for (const ent of layoutEntities) {
      if (ent.parentId) {
        const list = childrenMap.get(ent.parentId) ?? [];
        list.push(ent);
        childrenMap.set(ent.parentId, list);
      }
    }
    const checkHasNonPhys = (id: string, visiting = new Set<string>()): boolean => {
      if (hasNonPhysicalDescendant.has(id)) return hasNonPhysicalDescendant.get(id)!;
      if (visiting.has(id)) return false;
      visiting.add(id);
      const ent = entityById.get(id);
      if (ent && isNonPhysicalKind(resolveEffectiveLayerKind(ent, entityById))) {
        hasNonPhysicalDescendant.set(id, true);
        return true;
      }
      const kids = childrenMap.get(id) ?? [];
      const found = kids.some((k) => checkHasNonPhys(k.id, visiting));
      hasNonPhysicalDescendant.set(id, found);
      return found;
    };
    for (const ent of layoutEntities) {
      if (!checkHasNonPhys(ent.id)) {
        hidden.add(ent.id);
      }
    }
    return hidden.size > 0 ? hidden : undefined;
  }, [canvasPerspective, layoutEntities, entityById]);

  // Domain-agnostic "runs on -> HW" anchor label for every flat Code/Spec entity via physicalAnchorIds
  const hardwareAnchorLabelByEntityId = useMemo(() => {
    const map = new Map<string, string>();
    for (const ent of entities) {
      if (!ent.physicalAnchorIds || ent.physicalAnchorIds.length === 0) continue;
      for (const anchorId of ent.physicalAnchorIds) {
        const anchor = entityById.get(anchorId);
        if (anchor) {
          map.set(ent.id, anchor.shortLabel || anchor.name);
          break;
        }
      }
    }
    return map;
  }, [entities, entityById]);

  // Domain-agnostic resident memory regions rendered as colored stripes inside physical MEM chips
  const embeddedMemoryRegionsByEntityId = useMemo(() => {
    const map = new Map<string, Array<{ id: string; label: string; color: string }>>();
    const stripeColors = ['#0284C7', '#7C3AED', '#0D9488', '#D97706'];
    const isPhysicalMem = (ent: Entity): boolean => {
      const lk = resolveEffectiveLayerKind(ent, entityById);
      if (lk !== 'physical-chassis') return false;
      const cat = (ent.category || '').toLowerCase();
      const arch = (ent.visualArchetype || '').toLowerCase();
      return (
        cat === 'memory-hardware' ||
        cat === 'memory-buffer' ||
        cat === 'accelerator-memory' ||
        cat === 'cache-hierarchy' ||
        arch === 'dram-dimm' ||
        arch === 'hbm-stack'
      );
    };

    const extractShortRegionName = (bus: BusLink, peer: Entity | undefined): string | null => {
      const lbl = bus.label || '';
      if (/sqe|sq\/cq|doorbell|ring/i.test(lbl)) return 'SQ/CQ Rings';
      if (/prp|sgl/i.test(lbl)) return 'PRP/SGL Lists';
      if (/hugepage|spdk/i.test(lbl)) return 'HugePages';
      if (/page\s*cache|pte|page\s*walk/i.test(lbl)) return 'Page Cache';
      if (/l2p|mapping|indirection/i.test(lbl)) return 'L2P Table';
      if (/write\s*buf|coalesc/i.test(lbl)) return 'Write Buffer';
      if (/checkpoint|journal|meta/i.test(lbl)) return 'FTL Ckpt';
      if (/hbm|tensor|bar1|gds/i.test(lbl)) return 'HBM Tensors';
      if (/ddio|llc|snoop|coherent/i.test(lbl)) return 'DDIO / LLC';
      if (peer) {
        const peerLk = resolveEffectiveLayerKind(peer, entityById);
        if (peerLk && peerLk !== 'physical-chassis') {
          return peer.shortLabel || peer.name;
        }
      }
      return null;
    };

    for (const ent of layoutEntities) {
      if (!isPhysicalMem(ent)) continue;
      const seenLabels = new Set<string>();
      const regions: Array<{ id: string; label: string; color: string }> = [];
      for (const bus of layoutBuses) {
        if (bus.fromEntityId !== ent.id && bus.toEntityId !== ent.id) continue;
        const peerId = bus.fromEntityId === ent.id ? bus.toEntityId : bus.fromEntityId;
        const peer = entityById.get(peerId);
        const regLabel = extractShortRegionName(bus, peer);
        if (!regLabel || seenLabels.has(regLabel)) continue;
        seenLabels.add(regLabel);
        regions.push({
          id: `${ent.id}::${bus.id}`,
          label: regLabel,
          color: stripeColors[regions.length % stripeColors.length],
        });
        if (regions.length >= 3) break;
      }
      if (regions.length > 0) {
        map.set(ent.id, regions);
      }
    }
    return map;
  }, [layoutEntities, layoutBuses, entityById]);

  // Run deterministic unified 2-band isometric layout (<15ms) whenever graph inputs or fold/expand state change
  const wantStackedTierFloors = activeViewPreset !== 'top-down';
  useEffect(() => {
    let cancelled = false;
    const runExpandedKey = effectiveExpandedKey;
    setIsLayouting(true);

    computeIsoLayout({
      entities: layoutEntities,
      buses: layoutBuses,
      zoomEntityId: effectiveZoomEntityId,
      activePlanes,
      mode: activeLayoutMode,
      hiddenEntityIds: perspectiveHiddenEntityIds,
      projectHiddenBusesToAnchors: canvasPerspective === 'physical',
      expandedZoneIds: effectiveExpandedZoneIds,
      bypassedEntityIds: isStackDimMode ? stackProfile?.bypassedEntityIds : undefined,
      stackedTierFloors: wantStackedTierFloors,
    })
      .then((res) => {
        if (cancelled) return;
        setLayout(res);
        setSettledExpandedKey(runExpandedKey);
        setIsLayouting(false);

        const zoomKey = `${effectiveZoomEntityId ?? '__root__'}::${res.mode}::${res.isStackedFloorLayout ? 'stack' : 'flat'}::${canvasPerspective}::${layoutEntities.length}::${layoutBuses.length}::${isStackHideMode ? 'hide' : 'full'}`;

        // Smoothly glide camera onto a newly unfolded domain without abrupt jumps
        const pendingFocusId = pendingFocusZoneAfterLayoutRef.current;
        if (pendingFocusId) {
          pendingFocusZoneAfterLayoutRef.current = null;
          lastZoomKeyRef.current = zoomKey;
          const focusCam = computeCameraForRegionRef.current(res, pendingFocusId);
          if (focusCam) {
            userAdjustedCameraRef.current = true;
            animateCameraTo(focusCam, 340);
            return;
          }
        }

        // Smoothly re-fit full unified sheet after Collapse All / Expand All
        if (pendingRefitAfterCollapseRef.current) {
          pendingRefitAfterCollapseRef.current = false;
          lastZoomKeyRef.current = zoomKey;
          userAdjustedCameraRef.current = false;
          const projBounds = computeProjectedSceneBounds(
            res,
            activeViewPreset,
            effectiveExplodeFactor,
            activeShowCadSprites,
          );
          animateCameraTo(computeFitCameraRef.current(projBounds), 320);
          return;
        }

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
              activeShowCadSprites,
            );
            setCamera(computeFitCameraRef.current(projBounds));
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSettledExpandedKey(runExpandedKey);
          setIsLayouting(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    layoutEntities,
    layoutBuses,
    effectiveZoomEntityId,
    activePlanes,
    activeLayoutMode,
    perspectiveHiddenEntityIds,
    canvasPerspective,
    effectiveExpandedKey,
    isStackDimMode,
    stackProfile?.bypassedEntityIds,
    wantStackedTierFloors,
    isStackHideMode,
  ]);

  const projectedBounds = useMemo(
    () =>
      layout
        ? computeProjectedSceneBounds(
            layout,
            activeViewPreset,
            effectiveExplodeFactor,
            activeShowCadSprites,
          )
        : null,
    [layout, activeViewPreset, effectiveExplodeFactor, activeShowCadSprites],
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

  // Smoothly re-frame 3D Hardware Bench camera when the Lower Synced 2D Stack Drawer folds/expands
  const prevSyncedDeckRef = useRef<boolean>(syncedDeckOpen);
  useEffect(() => {
    if (prevSyncedDeckRef.current === syncedDeckOpen) return;
    prevSyncedDeckRef.current = syncedDeckOpen;
    if (!projectedBounds || hasActiveFlowRef.current) return;
    userAdjustedCameraRef.current = false;
    animateCameraTo(computeFitCamera(projectedBounds), 240);
  }, [syncedDeckOpen, projectedBounds, computeFitCamera, animateCameraTo]);

  // Smoothly re-frame camera when Inspector drawer, Legend, or docked Stack Builder toggles
  const hasLeftRailOpen = activeLegendOpen;
  const prevPanelLayoutRef = useRef<{
    width: number;
    railOpen: boolean;
    leftPanelWidth: number;
  }>({
    width: viewport.width,
    railOpen: hasLeftRailOpen,
    leftPanelWidth: effectiveLeftPanelWidth,
  });
  useEffect(() => {
    const prev = prevPanelLayoutRef.current;
    const widthChanged = Math.abs(prev.width - viewport.width) > 90;
    const railToggled = prev.railOpen !== hasLeftRailOpen;
    const leftPanelChanged = Math.abs(prev.leftPanelWidth - effectiveLeftPanelWidth) > 10;
    if (!widthChanged && !railToggled && !leftPanelChanged) return;
    prevPanelLayoutRef.current = {
      width: viewport.width,
      railOpen: hasLeftRailOpen,
      leftPanelWidth: effectiveLeftPanelWidth,
    };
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
    if (!userAdjustedCameraRef.current && !leftPanelChanged) return;
    userAdjustedCameraRef.current = false;
    animateCameraTo(computeFitCamera(projectedBounds), 240);
  }, [
    viewport.width,
    hasLeftRailOpen,
    effectiveLeftPanelWidth,
    projectedBounds,
    layout,
    computeFitCamera,
    animateCameraTo,
  ]);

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
    const direct =
      layout.descendantToVisibleMap[resolvedFocusId] ??
      (layout.nodesById[resolvedFocusId] ? resolvedFocusId : null);
    if (direct) return direct;
    // In Pure 3D Hardware Bench mode, map a Lower-Deck software/spec focus onto its primary physical hardware anchor
    const anchors = resolvePhysicalHardwareAnchors(
      resolvedFocusId,
      layoutEntities,
      layoutBuses,
    );
    for (const aid of anchors) {
      const mapped =
        layout.descendantToVisibleMap[aid] ??
        (layout.nodesById[aid] ? aid : null);
      if (mapped) return mapped;
    }
    return null;
  }, [resolvedFocusId, layout, layoutEntities, layoutBuses]);

  const visibleSelectedId = useMemo(() => {
    if (!selectedEntityId || !layout) return selectedEntityId;
    const direct =
      layout.descendantToVisibleMap[selectedEntityId] ??
      (layout.nodesById[selectedEntityId] ? selectedEntityId : null);
    if (direct) return direct;
    const anchors = resolvePhysicalHardwareAnchors(
      selectedEntityId,
      layoutEntities,
      layoutBuses,
    );
    for (const aid of anchors) {
      const mapped =
        layout.descendantToVisibleMap[aid] ??
        (layout.nodesById[aid] ? aid : null);
      if (mapped) return mapped;
    }
    return selectedEntityId;
  }, [selectedEntityId, layout, layoutEntities, layoutBuses]);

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
    const addOrMap = (id: string) => {
      const mapped = layout.descendantToVisibleMap[id] ?? id;
      if (layout.nodesById[mapped]) {
        set.add(mapped);
        return;
      }
      for (const aid of resolvePhysicalHardwareAnchors(id, layoutEntities, layoutBuses)) {
        const am = layout.descendantToVisibleMap[aid] ?? aid;
        if (layout.nodesById[am]) set.add(am);
      }
    };
    for (const id of resolvedActiveEntityIds) {
      addOrMap(id);
    }
    for (const aid of deckHoverAnchorIds) {
      const mapped = layout.descendantToVisibleMap[aid] ?? aid;
      if (layout.nodesById[mapped]) set.add(mapped);
    }
    if (selectedEntityId && !layout.nodesById[selectedEntityId] && !layout.descendantToVisibleMap[selectedEntityId]) {
      addOrMap(selectedEntityId);
    }
    if (visibleFocusId) set.add(visibleFocusId);
    return set;
  }, [
    resolvedActiveEntityIds,
    deckHoverAnchorIds,
    selectedEntityId,
    visibleFocusId,
    layout,
    layoutEntities,
    layoutBuses,
  ]);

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

  // Dynamically build/consume SpecCatalog and compute TraceHighlight across the unified schematic
  const resolvedSpecCatalog = useMemo(
    () => specCatalogProp ?? buildSpecCatalog(entities, buses),
    [specCatalogProp, entities, buses],
  );

  const visibleEntityIds = useMemo(() => {
    if (!layout) return [] as string[];
    const ids = [
      ...layout.zones.map((z) => z.entity.id),
      ...layout.blocks.map((b) => b.entity.id),
    ];
    if (layout.nandCutawayBay) {
      for (const mid of layout.nandCutawayBay.nand.mediaEntityIds) {
        if (!ids.includes(mid)) ids.push(mid);
      }
    }
    return ids;
  }, [layout]);

  // Source-of-Truth spec authority badges & headline KPI chips (100% schema-derived)
  const zoneSpecBadgesById = useMemo(() => {
    const map = new Map<string, SpecAuthorityBadge[]>();
    if (!layout) return map;
    for (const z of layout.zones) {
      const badges = getZoneSpecBadges(layoutEntities, z.entity.id, 2);
      if (badges.length > 0) map.set(z.entity.id, badges);
    }
    return map;
  }, [layout, layoutEntities]);

  const zoneHeadlineMetricsById = useMemo(() => {
    const map = new Map<string, EntityMetricItem[]>();
    if (!layout) return map;
    for (const z of layout.zones) {
      const collected: EntityMetricItem[] = [...getHeadlineMetrics(z.entity, 2)];
      const seenLabels = new Set(collected.map((m) => m.label.toLowerCase()));
      if (collected.length < 2) {
        const descIds = graphIndex.descendantIdsByEntity.get(z.entity.id);
        if (descIds) {
          for (const did of descIds) {
            if (collected.length >= 2) break;
            const desc = entityById.get(did);
            if (!desc) continue;
            for (const m of getHeadlineMetrics(desc, 2)) {
              const key = m.label.toLowerCase();
              if (seenLabels.has(key)) continue;
              seenLabels.add(key);
              collected.push(m);
              if (collected.length >= 2) break;
            }
          }
        }
      }
      if (collected.length > 0) map.set(z.entity.id, collected.slice(0, 2));
    }
    return map;
  }, [layout, graphIndex, entityById]);

  const blockPrimarySpecById = useMemo(() => {
    const map = new Map<string, SpecAuthorityBadge | null>();
    if (!layout) return map;
    for (const b of layout.blocks) {
      map.set(b.entity.id, getPrimarySpecBadge(b.entity));
    }
    return map;
  }, [layout]);

  const blockHeadlineMetricsById = useMemo(() => {
    const map = new Map<string, EntityMetricItem[]>();
    if (!layout) return map;
    for (const b of layout.blocks) {
      const metrics = getHeadlineMetrics(b.entity, 2);
      if (metrics.length > 0) map.set(b.entity.id, metrics);
    }
    return map;
  }, [layout]);

  const handleClickZoneSpecBadge = useCallback(
    (badge: SpecAuthorityBadge) => {
      if (!onSetActiveSpecLensId) return;
      const needleName = badge.specName.trim().toLowerCase();
      const needleTag = badge.shortTag.trim().toLowerCase();
      const matched = resolvedSpecCatalog.specs.find((s) => {
        const sName = s.fullName.trim().toLowerCase();
        const sShort = s.shortLabel.trim().toLowerCase();
        return (
          sName === needleName ||
          sShort === needleTag ||
          sName.includes(needleTag) ||
          needleName.includes(sShort)
        );
      });
      if (matched) {
        onSetActiveSpecLensId(activeSpecLensId === matched.id ? null : matched.id);
      }
    },
    [onSetActiveSpecLensId, resolvedSpecCatalog, activeSpecLensId],
  );

  // Dynamically derived unified Quick-Focus Region items (Band A, 3D NAND Array, Band B)
  const focusRegions = useMemo<UnifiedFocusRegionItem[]>(() => {
    if (!layout) return [];
    const expandedSet = new Set(effectiveExpandedZoneIds);
    const hwItems: UnifiedFocusRegionItem[] = [];
    const modelItems: UnifiedFocusRegionItem[] = [];
    for (const z of layout.zones) {
      if (z.depth !== 1) continue;
      const band = z.sheetBand === 'model-spec' ? 'model-spec' : 'hardware';
      const item: UnifiedFocusRegionItem = {
        id: z.entity.id,
        label: z.entity.shortLabel || z.entity.name,
        fullName: z.entity.name,
        color: z.entity.zoneColor || '#0284C7',
        band,
        isBypassed: Boolean(
          isStackDimMode && stackProfile?.bypassedEntityIds.has(z.entity.id),
        ),
        isExpanded: expandedSet.has(z.entity.id),
      };
      if (band === 'hardware') hwItems.push(item);
      else modelItems.push(item);
    }
    const items: UnifiedFocusRegionItem[] = [...hwItems];
    if (layout.nandCutawayBay) {
      const mediaRoot = entityById.get(layout.nandCutawayBay.nand.mediaRootId);
      items.push({
        id: layout.nandCutawayBay.nand.mediaRootId,
        label: '3D NAND Array',
        fullName: mediaRoot?.name ?? '3D NAND Flash Media Hierarchy',
        color: '#059669',
        band: 'media',
        isExpanded: Boolean(layout.nandCutawayBay.isExpanded),
      });
    }
    items.push(...modelItems);
    return items;
  }, [layout, effectiveExpandedZoneIds, isStackDimMode, stackProfile, entityById]);

  const hasAnyExpandedZone = useMemo(
    () => activeExpandedZoneIds.length > 0,
    [activeExpandedZoneIds],
  );

  const traceHighlight: TraceHighlightState = useMemo(() => {
    if (!layout) return EMPTY_TRACE_HIGHLIGHT;
    if (hasCompareMode && !activeSpecLensId && !hoverSpecLensId) {
      return EMPTY_TRACE_HIGHLIGHT;
    }
    const rawTraceTarget = deckHoverEntityId ?? selectedEntityId;
    const mappedTraceTarget =
      rawTraceTarget &&
      layout &&
      !layout.nodesById[rawTraceTarget] &&
      !layout.descendantToVisibleMap[rawTraceTarget]
        ? resolvePhysicalHardwareAnchors(rawTraceTarget, layoutEntities, layoutBuses)[0] ??
          rawTraceTarget
        : rawTraceTarget;
    const effectiveTraceEntityId =
      isStackModeActive &&
      stackProfile &&
      mappedTraceTarget &&
      stackProfile.bypassedEntityIds.has(mappedTraceTarget)
        ? null
        : mappedTraceTarget;
    const effectiveTraceBusId =
      isStackModeActive &&
      stackProfile &&
      selectedLinkId &&
      stackProfile.bypassedBusIds.has(selectedLinkId)
        ? null
        : selectedLinkId;
    return computeTraceHighlight({
      entities: layoutEntities,
      buses: layoutBuses,
      specCatalog: resolvedSpecCatalog,
      visibleEntityIds,
      visibleEdges: layout.edges,
      activeFlowId: activeFlow?.id ?? (hasActiveFlowStep ? '__active_flow__' : null),
      activeSpecLensId,
      hoverSpecLensId,
      hoverMatrixEntityId,
      selectedEntityId: effectiveTraceEntityId,
      selectedBusId: effectiveTraceBusId,
    });
  }, [
    layout,
    hasCompareMode,
    activeSpecLensId,
    hoverSpecLensId,
    isStackModeActive,
    stackProfile,
    layoutEntities,
    layoutBuses,
    resolvedSpecCatalog,
    visibleEntityIds,
    activeFlow?.id,
    hasActiveFlowStep,
    hoverMatrixEntityId,
    selectedEntityId,
    deckHoverEntityId,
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

  // Auto-switch to flat 2D Top-Down view when tracing a clicked wire or stepping a guided flow,
  // and cleanly restore the previous 3D preset once the trace/flow ends!
  const shouldAutoTopDown = Boolean(
    selectedLinkId !== null || (activeFlow !== null && activeStep !== null),
  );
  useEffect(() => {
    if (shouldAutoTopDown) {
      if (activeViewPreset !== 'top-down') {
        prevPresetBeforeTraceRef.current = activeViewPreset;
        if (onCadViewPresetChange) onCadViewPresetChange('top-down');
        else setLocalViewPreset('top-down');
      }
    } else if (prevPresetBeforeTraceRef.current !== null) {
      const restore = prevPresetBeforeTraceRef.current;
      prevPresetBeforeTraceRef.current = null;
      if (onCadViewPresetChange) onCadViewPresetChange(restore);
      else setLocalViewPreset(restore);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldAutoTopDown]);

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
    if (isStackModeActive && stackProfile && stackProfile.bypassedEntityIds.has(hoveredEntityId)) {
      return set;
    }
    for (const edge of layout.edges) {
      if (edge.endpointNodeIds.includes(hoveredEntityId)) {
        set.add(edge.id);
      }
    }
    return set;
  }, [hoveredEntityId, layout, isStackModeActive, stackProfile]);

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

      if (targetLayout.nandCutawayBay) {
        const bay = targetLayout.nandCutawayBay;
        const stepTouchesNand =
          (resolvedFocusId !== null &&
            (resolvedFocusId === bay.nand.mediaRootId ||
              bay.nand.mediaEntityIds.has(resolvedFocusId))) ||
          resolvedActiveEntityIds.some(
            (id) => id === bay.nand.mediaRootId || bay.nand.mediaEntityIds.has(id),
          );
        if (stepTouchesNand) {
          const tx = m.a * bay.isoCenter.x + m.c * bay.isoCenter.y;
          const ty = m.b * bay.isoCenter.x + m.d * bay.isoCenter.y;
          if (tx - bay.width * 0.5 < minX) minX = tx - bay.width * 0.5;
          if (tx + bay.width * 0.5 > maxX) maxX = tx + bay.width * 0.5;
          if (ty - bay.height * 0.5 < minY) minY = ty - bay.height * 0.5;
          if (ty + bay.height * 0.5 > maxY) maxY = ty + bay.height * 0.5;
        }
      }

      if (!Number.isFinite(minX)) {
        const fallback = computeProjectedSceneBounds(
          targetLayout,
          activeViewPreset,
          effectiveExplodeFactor,
          activeShowCadSprites,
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
        0.18,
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
    if (settledExpandedKey !== effectiveExpandedKey) return;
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
    settledExpandedKey,
    effectiveExpandedKey,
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
    if (settledExpandedKey !== effectiveExpandedKey) return;
    lastHandledRecenterNonceRef.current = recenterFlowNonce;
    lastFramedStepKeyRef.current = stepFrameKey;
    setManualPanDrifted(false);
    const stepCam = computeStepFocusCamera(layout);
    if (stepCam) {
      userAdjustedCameraRef.current = true;
      animateCameraTo(stepCam, 360);
    }
  }, [
    recenterFlowNonce,
    isLayouting,
    layout,
    settledExpandedKey,
    effectiveExpandedKey,
    stepFrameKey,
    computeStepFocusCamera,
    animateCameraTo,
  ]);

  // Smooth wheel zoom centered on pointer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      // Allow scrolling inside interactive popovers & left rail without zooming the canvas
      if (
        (e.target as Element | null)?.closest(
          '[data-iso-ui="bundle-popover"],[data-iso-ui="boundary-port-popover"],[data-iso-ui="left-rail"],[data-iso-ui="step-caption-card"]',
        )
      ) {
        return;
      }
      e.preventDefault();
      cancelAnimation();
      userAdjustedCameraRef.current = true;
      if (hasActiveFlowRef.current) {
        setManualPanDrifted(true);
        onManualPanPause?.();
      }

      const rect = el.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;

      const cur = cameraRef.current;
      const factor = Math.exp(-e.deltaY * 0.0014);
      const nextScale = Math.max(0.18, Math.min(3.2, cur.scale * factor));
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
        setManualPanDrifted(true);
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
        // Background click clears active selection and dismisses popovers
        setBundlePopover(null);
        setBoundaryPortPopover(null);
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

  // Double-clicking empty canvas grid background smoothly up-levels only when drilled in
  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onZoomOut) return;
    if (zoomEntityId === null) return;
    const target = e.target as Element | null;
    const clickedInteractive = target?.closest(
      '[data-entity-id],[data-block-pill-id],[data-zone-id],[data-zone-pill-id],[data-link-id],[data-drilled-chassis-id],[data-iso-ui]',
    );
    if (!clickedInteractive) {
      e.stopPropagation();
      setBundlePopover(null);
      setBoundaryPortPopover(null);
      onZoomOut();
    }
  };

  const handleFitToView = useCallback(() => {
    if (!projectedBounds) return;
    setActiveFocusRegionId(null);
    userAdjustedCameraRef.current = false;
    animateCameraTo(computeFitCamera(projectedBounds), 320);
  }, [projectedBounds, animateCameraTo, computeFitCamera]);

  const handleToggleIsoZone = useCallback(
    (zoneId: string) => {
      setBundlePopover(null);
      setBoundaryPortPopover(null);
      setManualZoneOverrideStepKey(currentFlowStepKey);
      const isCurrentlyExpanded = activeExpandedZoneIds.includes(zoneId);
      if (!isCurrentlyExpanded) {
        pendingFocusZoneAfterLayoutRef.current = zoneId;
        pendingRefitAfterCollapseRef.current = false;
        setActiveFocusRegionId(zoneId);
      } else if (activeExpandedZoneIds.length <= 1) {
        pendingFocusZoneAfterLayoutRef.current = null;
        pendingRefitAfterCollapseRef.current = true;
        setActiveFocusRegionId(null);
      }
      if (onToggleIsoZone) {
        onToggleIsoZone(zoneId);
      } else {
        setLocalExpandedZoneIds((prev) =>
          prev.includes(zoneId) ? prev.filter((id) => id !== zoneId) : [...prev, zoneId],
        );
      }
    },
    [activeExpandedZoneIds, currentFlowStepKey, onToggleIsoZone],
  );

  const handleExpandAllZones = useCallback(() => {
    if (!layout) return;
    setBundlePopover(null);
    setBoundaryPortPopover(null);
    setManualZoneOverrideStepKey(currentFlowStepKey);
    const allIds = layout.zones.filter((z) => z.depth === 1).map((z) => z.entity.id);
    if (layout.nandCutawayBay && !allIds.includes(layout.nandCutawayBay.nand.mediaRootId)) {
      allIds.push(layout.nandCutawayBay.nand.mediaRootId);
    }
    pendingFocusZoneAfterLayoutRef.current = null;
    pendingRefitAfterCollapseRef.current = true;
    setActiveFocusRegionId(null);
    if (onExpandAllIsoZones) {
      onExpandAllIsoZones(allIds);
    } else {
      setLocalExpandedZoneIds(allIds);
    }
  }, [layout, currentFlowStepKey, onExpandAllIsoZones]);

  const handleCollapseAllZones = useCallback(() => {
    setBundlePopover(null);
    setBoundaryPortPopover(null);
    setManualZoneOverrideStepKey(currentFlowStepKey);
    pendingFocusZoneAfterLayoutRef.current = null;
    pendingRefitAfterCollapseRef.current = true;
    setActiveFocusRegionId(null);
    if (onCollapseAllIsoZones) {
      onCollapseAllIsoZones();
    } else {
      setLocalExpandedZoneIds([]);
    }
  }, [currentFlowStepKey, onCollapseAllIsoZones]);

  const skipNextCameraFocusNonceRef = useRef<number | null>(null);

  const handleFocusRegion = useCallback(
    (regionId: string | null) => {
      setBundlePopover(null);
      setBoundaryPortPopover(null);
      setActiveFocusRegionId(regionId);
      if (onFocusRegion) {
        skipNextCameraFocusNonceRef.current = (cameraFocusNonce ?? 0) + 1;
        onFocusRegion(regionId);
      }
      if (regionId === null) {
        handleFitToView();
        return;
      }
      if (!layout) return;
      const focusCam = computeCameraForRegion(layout, regionId);
      if (focusCam) {
        userAdjustedCameraRef.current = true;
        animateCameraTo(focusCam, 340);
      }
    },
    [
      onFocusRegion,
      cameraFocusNonce,
      handleFitToView,
      layout,
      computeCameraForRegion,
      animateCameraTo,
    ],
  );

  // React to external `cameraFocusNonce` increments (e.g. search jump, pipeline "Open in 3D", deep-link focus)
  const lastHandledCameraFocusNonceRef = useRef<number>(
    cameraFocusRegionId ? 0 : (cameraFocusNonce ?? 0),
  );
  useEffect(() => {
    if (cameraFocusNonce === undefined) return;
    if (cameraFocusNonce === lastHandledCameraFocusNonceRef.current) return;
    if (skipNextCameraFocusNonceRef.current === cameraFocusNonce) {
      lastHandledCameraFocusNonceRef.current = cameraFocusNonce;
      skipNextCameraFocusNonceRef.current = null;
      return;
    }
    if (isLayouting || !layout) return;
    if (settledExpandedKey !== effectiveExpandedKey) return;
    lastHandledCameraFocusNonceRef.current = cameraFocusNonce;
    setActiveFocusRegionId(cameraFocusRegionId ?? null);
    if (!cameraFocusRegionId) {
      handleFitToView();
      return;
    }
    const focusCam = computeCameraForRegion(layout, cameraFocusRegionId);
    if (focusCam) {
      userAdjustedCameraRef.current = true;
      animateCameraTo(focusCam, 340);
    }
  }, [
    cameraFocusNonce,
    cameraFocusRegionId,
    isLayouting,
    layout,
    settledExpandedKey,
    effectiveExpandedKey,
    handleFitToView,
    computeCameraForRegion,
    animateCameraTo,
  ]);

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

      if (layout.nandCutawayBay && selectedEntityId) {
        const bay = layout.nandCutawayBay;
        if (
          selectedEntityId === bay.nand.mediaRootId ||
          bay.nand.mediaEntityIds.has(selectedEntityId)
        ) {
          const tx = m.a * bay.isoCenter.x + m.c * bay.isoCenter.y;
          const ty = m.b * bay.isoCenter.x + m.d * bay.isoCenter.y;
          if (tx - bay.width * 0.5 < minX) minX = tx - bay.width * 0.5;
          if (tx + bay.width * 0.5 > maxX) maxX = tx + bay.width * 0.5;
          if (ty - bay.height * 0.5 < minY) minY = ty - bay.height * 0.5;
          if (ty + bay.height * 0.5 > maxY) maxY = ty + bay.height * 0.5;
        }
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
        0.18,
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
    setBoundaryPortPopover(null);
    setActiveFocusRegionId(null);
    setEnabledChannelKinds(new Set<IsoEdgeChannelKind>(['data', 'control', 'oob-security']));
    userAdjustedCameraRef.current = false;
    pendingFocusZoneAfterLayoutRef.current = null;
    pendingRefitAfterCollapseRef.current = true;
    if (onResetCadView) {
      onResetCadView();
      if (zoomEntityId !== null || activeExpandedZoneIds.length > 0) {
        return;
      }
    } else {
      setLocalViewPreset('isometric');
      setLocalExplode(DEFAULT_EXPLODE_FACTOR);
      setLocalShowSpecLayers(true);
      setLocalShowSpecGovernanceLinks(false);
      setLocalXray(false);
      setLocalHeatsink(false);
      setLocalCallouts(true);
      setLocalShowCadSprites(true);
      setLocalExpandedZoneIds([]);
    }
    if (!layout) {
      animateCameraTo({ x: viewport.width * 0.5, y: viewport.height * 0.5, scale: 1 }, 260);
      return;
    }
    const isoBounds = computeProjectedSceneBounds(
      layout,
      'isometric',
      DEFAULT_EXPLODE_FACTOR,
      true,
    );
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
        setManualPanDrifted(true);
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
      setBoundaryPortPopover(null);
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
      setBoundaryPortPopover(null);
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

  const handleBoundaryPortClick = useCallback(
    (port: IsoBoundaryPort, event: React.MouseEvent) => {
      setBundlePopover(null);
      const rect = containerRef.current?.getBoundingClientRect();
      const hasClientPos =
        typeof event.clientX === 'number' &&
        typeof event.clientY === 'number' &&
        (event.clientX !== 0 || event.clientY !== 0);
      const anchor =
        rect && hasClientPos
          ? { x: event.clientX - rect.left, y: event.clientY - rect.top }
          : { x: viewport.width * 0.5, y: viewport.height * 0.45 };
      setBoundaryPortPopover((prev) =>
        prev?.portId === port.id ? null : { portId: port.id, anchor },
      );
    },
    [viewport.height, viewport.width],
  );

  const handleReturnToStep = useCallback(() => {
    setBundlePopover(null);
    setBoundaryPortPopover(null);
    setManualPanDrifted(false);
    if (onRecenterFlow) {
      onRecenterFlow();
      return;
    }
    useAtlasStore.getState().triggerRecenterFlow();
  }, [onRecenterFlow]);

  const handleDrillDown = useCallback(
    (entityId: string) => {
      setBundlePopover(null);
      setBoundaryPortPopover(null);
      // On the Unified Single-Page Schematic, double-clicking a domain unfolds it in-place
      // instead of hiding the rest of the architecture.
      if (effectiveZoomEntityId === null) {
        let rootId = entityId;
        let cur: string | null = entityId;
        const seen = new Set<string>();
        while (cur && !seen.has(cur)) {
          seen.add(cur);
          rootId = cur;
          cur = entityById.get(cur)?.parentId ?? null;
        }
        onSelectEntity?.(entityId);
        handleToggleIsoZone(rootId);
        return;
      }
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
    [
      effectiveZoomEntityId,
      childCountById,
      entityById,
      onDrillDown,
      onSelectEntity,
      zoomEntityId,
      handleToggleIsoZone,
    ],
  );

  const handleSelectLevel = useCallback(
    (level: ResolvedIsoLayoutMode) => {
      setBundlePopover(null);
      setBoundaryPortPopover(null);
      if (onSelectLevel) {
        onSelectLevel(level);
        return;
      }
      if (zoomEntityId !== null && onNavigateToZoom) {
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
      setBoundaryPortPopover(null);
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
      setBoundaryPortPopover(null);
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

  const handleJumpToStepEntity = useCallback(
    (targetEntityId: string) => {
      onManualPanPause?.();
      handleLocatePacket(targetEntityId);
    },
    [onManualPanPause, handleLocatePacket],
  );

  const handleJumpToExternalEntity = useCallback(
    (externalEntity: Entity) => {
      setBundlePopover(null);
      setBoundaryPortPopover(null);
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

  // Unified projected-space obstacle rects for all counter-transformed static pills on the canvas:
  // block callout pills (+ step trail circles), mutation UPDATED badges, exact decollided boundary port
  // cards (+10px padding), chassis nameplate, and trace port circles. Shared by edge labels, hop badges,
  // and selected-block off-screen stubs so none of them ever overlap!
  const canvasPillObstacleModel = useMemo(() => {
    interface ProjBox {
      minX: number;
      minY: number;
      maxX: number;
      maxY: number;
    }

    const m = presetMatrix;
    const det = m.a * m.d - m.b * m.c || 1;
    const toProj = (pt: IsoPoint): IsoPoint => ({
      x: m.a * pt.x + m.c * pt.y,
      y: m.b * pt.x + m.d * pt.y,
    });
    const fromProj = (pt: IsoPoint): IsoPoint => ({
      x: (m.d * pt.x - m.c * pt.y) / det,
      y: (-m.b * pt.x + m.a * pt.y) / det,
    });

    const allStaticBoxes: ProjBox[] = [];
    const portCircleBoxes: ProjBox[] = [];

    if (!layout) {
      return {
        toProj,
        fromProj,
        allStaticBoxes,
        allStaticWithPortsBoxes: allStaticBoxes,
      };
    }

    const mutBadgeFactor = lodLabelFactor(lodScale, 8.5, 1.4, 9.0);
    const portBadgeFactor = lodLabelFactor(lodScale, 10.5, 1.42, 10.4);
    const isTopDown = activeViewPreset === 'top-down';

    for (const blk of layout.blocks) {
      const ent = blk.entity;
      const liftY = getFloatingPlaneLiftY(blk, effectiveExplodeFactor, activeViewPreset);
      const isMacro = Boolean(blk.isMacroAssembly);
      const isGlass = Boolean(blk.isFloatingGlassPlane);
      const isFloor = Boolean(blk.isStackedFloor);
      const isTopDownBlk = !isMacro && isTopDown;
      const localExp = isFloor ? 0 : effectiveExplodeFactor;
      const canDrill = blk.isCollapsed && blk.totalDescendantCount > 0;
      const isActive = visibleActiveEntitySet.has(ent.id);
      const isFocused = visibleFocusId === ent.id;
      const isSelected = visibleSelectedId === ent.id;
      const isMutated = visibleMutatedSet.has(ent.id);
      const isElevated = isActive || isFocused || isSelected || isMutated;

      // 1. Block floating callout pill (+ trailing step sequence circles)
      if (activeShowCalloutLabels || isElevated) {
        const label = truncateText(
          (ent.shortLabel || ent.name).toUpperCase(),
          isMacro ? 20 : isFloor ? 15 : isTopDownBlk ? (canDrill ? 14 : 16) : 18,
        );
        const fontPx = isMacro ? 10.2 : isFloor ? 9.8 : 9.3;
        const rawFactor = lodLabelFactor(
          lodScale,
          fontPx,
          isMacro ? 1.48 : isFloor ? 1.88 : 1.38,
          isMacro ? 10.4 : isFloor ? 10.6 : 9.4,
        );
        const countText = canDrill ? `+${blk.totalDescendantCount}` : '';
        const badgeW = isMacro ? 16 : 36;
        const labelW = Math.ceil(label.length * (isMacro ? 6.25 : isFloor ? 5.95 : 5.75)) + 6;
        const countW = countText ? Math.max(22, countText.length * 5.6 + 8) + 19 : 0;
        const dotCount = activeShowSpecDots
          ? Math.min(4, specDotColorsByEntityId.get(ent.id)?.length ?? 0)
          : 0;
        const dotsW =
          (isFloor || isTopDownBlk) && !isElevated
            ? 0
            : dotCount > 0
              ? dotCount * 8.0 + 6
              : 0;
        const pillW = badgeW + labelW + countW + dotsW + 10;
        const pillH = isMacro ? 21 : isFloor ? 18.5 : 19.5;
        const factor =
          isTopDownBlk && !isElevated
            ? Math.min(rawFactor, (blk.rect.width + 40) / Math.max(1, pillW))
            : rawFactor;

        const archetype = resolveSculptureArchetype(ent);
        const visualKind = resolveEntityVisualKind(ent);
        const componentTopZ = isMacro
          ? 34 + localExp * 26
          : archetype === 'dram-dimm'
            ? 42 + localExp * 20
            : archetype === 'container-pod'
              ? 23 + localExp * 22
              : archetype === 'vm-instance' || archetype === 'hypervisor-slab'
                ? 20 + localExp * 24
                : visualKind.typeBadge === 'SW'
                  ? 22 + localExp * 30
                  : 17 + localExp * 32;

        const anchorIso = isGlass
          ? getMacroNodeCalloutAnchorIso(blk.rect, {
              isFloatingGlassPlane: true,
              layerKind: blk.layerKind,
            })
          : isMacro
            ? getMacroNodeCalloutAnchorIso(blk.rect, {
                isFloatingGlassPlane: false,
                layerKind: blk.layerKind,
              })
            : toIso(
                blk.rect.x + blk.rect.width * (isTopDown ? 0.5 : 0.42),
                blk.rect.y + blk.rect.height * (isTopDown ? 0.36 : 0.38),
                componentTopZ + 8,
              );

        const p = toProj({ x: anchorIso.x, y: anchorIso.y + liftY });
        const hoverShiftY = isElevated ? -5 : 0;
        const halfW = pillW * 0.5 * factor;
        const halfH = pillH * 0.5 * factor;
        const trailCount = Math.min(3, stepSequenceNumbersByNodeId.get(ent.id)?.length ?? 0);
        const trailExtraW =
          trailCount > 0 ? (10 * factor + trailCount * 16 * mutBadgeFactor) : 0;
        const pad = 6;

        allStaticBoxes.push({
          minX: p.x - halfW - pad,
          minY: p.y + hoverShiftY - halfH - pad,
          maxX: p.x + halfW + trailExtraW + pad,
          maxY: p.y - hoverShiftY * 0.25 + halfH + pad,
        });
      }

      // 2. Active mutation (`✏️ ... UPDATED`) badge below block center
      if (isMutated) {
        const mIso = {
          x: blk.centerIso.x,
          y: blk.centerIso.y + liftY + (isGlass ? 18 : 22),
        };
        const mp = toProj(mIso);
        const halfW = 48 * mutBadgeFactor + 7;
        const halfH = 8 * mutBadgeFactor + 7;
        allStaticBoxes.push({
          minX: mp.x - halfW,
          minY: mp.y - halfH - 5,
          maxX: mp.x + halfW,
          maxY: mp.y + halfH,
        });
      }
    }

    // 3. Exact de-collided external boundary port cards (+10px padding) & chassis nameplate
    if (layout.chassis) {
      const { tabsById } = computeDecollidedBoundaryPortTabs(
        layout.chassis.boundaryPorts,
        lodScale,
        Boolean(layout.chassis.isStackedFloorChassis),
        effectiveExplodeFactor,
        activeViewPreset,
      );
      const portPad = 10;
      for (const tab of tabsById.values()) {
        const tp = toProj(tab.liftedAnchorIso);
        const w = tab.tabW * tab.portFactor;
        const h = tab.tabH * tab.portFactor;
        allStaticBoxes.push({
          minX: (tab.side === 'left' ? tp.x - w : tp.x) - portPad,
          minY: tp.y - h * 0.5 - portPad,
          maxX: (tab.side === 'left' ? tp.x : tp.x + w) + portPad,
          maxY: tp.y + h * 0.5 + portPad,
        });
      }

      const headerFactor = lodLabelFactor(lodScale, 11.0, 1.36, 10.6);
      const topFloorLiftY = layout.chassis.isStackedFloorChassis
        ? computeStackFloorLiftY(
            Math.max(0, (layout.chassis.stackFloorCount ?? 1) - 1),
            layout.chassis.stackFloorHeight ?? 145,
            effectiveExplodeFactor,
            activeViewPreset,
          )
        : 0;
      const np = toProj({
        x: layout.chassis.nameplateIso.x,
        y:
          layout.chassis.nameplateIso.y +
          topFloorLiftY -
          (layout.chassis.isStackedFloorChassis ? 46 : 24) * headerFactor,
      });
      const plateHalfW = 148 * headerFactor + 8;
      const plateHalfH = 20 * headerFactor + 8;
      allStaticBoxes.push({
        minX: np.x - plateHalfW,
        minY: np.y - plateHalfH,
        maxX: np.x + plateHalfW,
        maxY: np.y + plateHalfH,
      });
    }

    // 4. Trace port badge circles (`1`, `2`, ...) anchored on edges
    for (const ptIso of portAnchorPointsByEdgeId.values()) {
      const pp = toProj(ptIso);
      const r = 10.5 * portBadgeFactor + 6;
      portCircleBoxes.push({
        minX: pp.x - r,
        minY: pp.y - r,
        maxX: pp.x + r,
        maxY: pp.y + r,
      });
    }

    return {
      toProj,
      fromProj,
      allStaticBoxes,
      allStaticWithPortsBoxes: [...allStaticBoxes, ...portCircleBoxes],
    };
  }, [
    layout,
    presetMatrix,
    lodScale,
    activeViewPreset,
    effectiveExplodeFactor,
    visibleActiveEntitySet,
    visibleFocusId,
    visibleSelectedId,
    visibleMutatedSet,
    activeShowCalloutLabels,
    activeShowSpecDots,
    specDotColorsByEntityId,
    stepSequenceNumbersByNodeId,
    portAnchorPointsByEdgeId,
  ]);

  // De-collide visible edge callout pills against block callout pills, UPDATED badges,
  // boundary port cards, trace port circles, and other edge pills!
  const decollidedEdgeLabels = useMemo(() => {
    interface ProjBox {
      minX: number;
      minY: number;
      maxX: number;
      maxY: number;
    }

    const anchorByEdgeId = new Map<string, IsoPoint>();
    const placedBoxes: ProjBox[] = [];
    if (!layout) {
      return { anchorByEdgeId, placedBoxes };
    }

    const { toProj, fromProj, allStaticWithPortsBoxes } = canvasPillObstacleModel;
    const overlapArea = (a: ProjBox, b: ProjBox) => {
      const ox = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
      const oy = Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
      return ox * oy;
    };

    const samplePoly = (
      pts: IsoPoint[],
      frac: number,
    ): { pt: IsoPoint; nx: number; ny: number } => {
      if (pts.length < 2) return { pt: pts[0] ?? { x: 0, y: 0 }, nx: 0, ny: -1 };
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      }
      if (total < 1e-3) return { pt: pts[0], nx: 0, ny: -1 };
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
            nx: -dy / seg,
            ny: dx / seg,
          };
        }
        walked += seg;
      }
      return { pt: pts[pts.length - 1], nx: 0, ny: -1 };
    };

    const isTraceActive = traceHighlight.mode !== 'none';

    interface LabeledEdgeEntry {
      edge: IsoLayoutEdge;
      priority: number;
      liftedPts: IsoPoint[];
      defaultLiftedAnchor: IsoPoint;
      labelDy: number;
      pillW: number;
      pillH: number;
      labelFactor: number;
    }

    const candidatesToPlace: LabeledEdgeEntry[] = [];

    for (const edge of layout.edges) {
      const rawState = resolveEdgeState(edge);
      const isTrunk = Boolean(edge.isTierTrunk);
      const trunkYieldsToFlow = isTrunk && hasActiveFlowStep && !hasCompareMode;
      const isLitEdge =
        !isTrunk &&
        isTraceActive &&
        (traceHighlight.litBusIds.has(edge.id) ||
          edge.busIds.some((bid) => traceHighlight.litBusIds.has(bid)));
      const traceDimmed = isTraceActive && !isLitEdge;
      const isActive = trunkYieldsToFlow ? false : rawState.isActive;
      const isSelected = rawState.isSelected;
      const isHovered = rawState.isHovered;
      const isHighlighted =
        isActive || isSelected || isHovered || rawState.isConnectedHover || Boolean(rawState.compareRole) || isLitEdge;
      const flowRole = trunkYieldsToFlow ? 'inactive' : rawState.flowLinkRole;
      const isFlowHairline =
        flowRole === 'inactive' &&
        (flowSpotlightWireMode === 'focus-hairline' || flowSpotlightWireMode === 'focus-hidden');
      const isPreviewEdge =
        !isTrunk &&
        hasPreviewImpact &&
        !hasActiveFlowStep &&
        !hasCompareMode &&
        edge.busIds.some((bid) => previewAddBusIds.has(bid) || previewBypassBusIds.has(bid));
      const isStackBypassedEdge =
        !isPreviewEdge &&
        isStackModeActive &&
        stackProfile !== null &&
        !hasActiveFlowStep &&
        !hasCompareMode &&
        (hasDecidedStackLayers || stackProfile.bypassedBusCount > 0) &&
        (isTrunk
          ? true
          : !edge.busIds.some((bid) => stackProfile.activeBusIds.has(bid)));

      const lifted = resolveEdgeLiftedGeometry(edge, effectiveExplodeFactor, activeViewPreset);
      let traceLen = 0;
      for (let i = 1; i < lifted.pointsIso.length; i++) {
        traceLen += Math.hypot(
          lifted.pointsIso[i].x - lifted.pointsIso[i - 1].x,
          lifted.pointsIso[i].y - lifted.pointsIso[i - 1].y,
        );
      }
      const isMajorMacroHighway =
        Boolean(edge.isPrimarySpine || edge.isNandFlashBus) &&
        !edge.isCrossPlaneLink &&
        traceLen >= 68;

      const willShowPill =
        isStackBypassedEdge || isFlowHairline || flowRole === 'prev-ghost' || flowRole === 'next-preview'
          ? isHovered || isSelected
          : traceDimmed
            ? isHovered || isSelected
            : isHighlighted
              ? true
              : isTrunk
                ? activeShowCalloutLabels && !rawState.isDimmed && !trunkYieldsToFlow && lodScale >= 0.65
                : activeShowCalloutLabels &&
                  lodScale >= LOD_EDGE_LABEL_MIN_SCALE &&
                  !edge.labelHiddenByCollision &&
                  isMajorMacroHighway;

      if (!willShowPill) continue;

      const activeBusOverride =
        flowRole === 'active'
          ? (edge.buses.find((b) => activeLinkSet.has(b.id)) ?? null)
          : null;
      const wireFamily = resolveWireStyleFamily(activeBusOverride ?? edge.bus, theme);
      const isStackedRiserTrunk = isTrunk && Boolean(edge.floorRiserWaypoints?.length);
      const rawLabelText = activeBusOverride
        ? truncateText(formatBusInterconnectBadge(activeBusOverride, 20), 20)
        : isStackedRiserTrunk && !isHighlighted
          ? wireFamily.shortLabel.slice(0, 5)
          : isTrunk
            ? truncateText(edge.interconnectBadge || wireFamily.shortLabel, 14)
            : isHighlighted
              ? truncateText(edge.interconnectBadge || formatBusInterconnectBadge(edge.bus, 20), 20)
              : formatCompactCadTracePill(edge.bus, 15);
      const labelText = rawLabelText.replace(/\b([A-Za-z0-9-]+)\s+\1\b/gi, '$1');
      const isAggregated = edge.count > 1;
      const extraCountText = isAggregated ? (isTrunk ? `×${edge.count}` : `+${edge.count - 1}`) : '';
      const countWidth = isAggregated ? Math.max(19, extraCountText.length * 5.8 + 7) : 0;
      const textWidth = Math.min(
        116,
        Math.max(isStackedRiserTrunk && !isHighlighted ? 20 : 30, labelText.length * 5.25 + 4),
      );
      const pillH = isTrunk ? 18 : 17;
      const pillW = Math.min(144, 14 + textWidth + (isAggregated ? countWidth + 4 : 4));
      const labelFactor = lodLabelFactor(
        lodScale,
        isTrunk ? 8.8 : 8.3,
        isTrunk ? 1.68 : 1.44,
        isTrunk ? 9.8 : 9.0,
      );

      candidatesToPlace.push({
        edge,
        priority: isActive ? 0 : isSelected || isHovered ? 1 : isLitEdge ? 2 : 3,
        liftedPts: lifted.pointsIso,
        defaultLiftedAnchor: lifted.labelAnchorIso,
        labelDy: lifted.labelAnchorIso.y - edge.labelAnchorIso.y,
        pillW,
        pillH,
        labelFactor,
      });
    }

    candidatesToPlace.sort((a, b) => a.priority - b.priority);

    const fracs = [0.5, 0.36, 0.64, 0.25, 0.75, 0.16, 0.84];
    const perpDists = [0, -18, 18, -32, 32, -48, 48, -64, 64];

    for (const item of candidatesToPlace) {
      const halfW = item.pillW * 0.5 * item.labelFactor;
      const halfH = item.pillH * 0.5 * item.labelFactor;
      const defProj = toProj(item.defaultLiftedAnchor);

      const scoreCand = (candProj: IsoPoint): number => {
        const box: ProjBox = {
          minX: candProj.x - halfW - 3,
          minY: candProj.y - halfH - 3,
          maxX: candProj.x + halfW + 3,
          maxY: candProj.y + halfH + 3,
        };
        let ov = 0;
        for (const ob of allStaticWithPortsBoxes) ov += overlapArea(box, ob);
        for (const pb of placedBoxes) ov += overlapArea(box, pb);
        const dist = Math.hypot(candProj.x - defProj.x, candProj.y - defProj.y);
        return ov * 2000 + dist * 0.28;
      };

      let bestProj = defProj;
      let bestScore = scoreCand(defProj);

      // Only search alternatives if the default anchor has any collision!
      if (bestScore >= 1) {
        const tryList: IsoPoint[] = [];
        // Pure vertical & horizontal shifts around default anchor first (cleanest near short traces)
        for (const dy of [-22, 22, -38, 38, -54, 54]) {
          tryList.push({ x: defProj.x, y: defProj.y + dy * item.labelFactor });
        }
        for (const dx of [-36, 36, -64, 64, -92, 92]) {
          tryList.push({ x: defProj.x + dx * item.labelFactor, y: defProj.y });
          tryList.push({
            x: defProj.x + dx * item.labelFactor,
            y: defProj.y + 22 * item.labelFactor,
          });
          tryList.push({
            x: defProj.x + dx * item.labelFactor,
            y: defProj.y - 22 * item.labelFactor,
          });
        }
        // Polyline walk + perpendicular offsets
        for (const frac of fracs) {
          const s = samplePoly(item.liftedPts, frac);
          const sp = toProj(s.pt);
          const nProj = toProj({ x: s.pt.x + s.nx, y: s.pt.y + s.ny });
          const ndx = nProj.x - sp.x;
          const ndy = nProj.y - sp.y;
          const nLen = Math.hypot(ndx, ndy) || 1;
          const ux = ndx / nLen;
          const uy = ndy / nLen;
          for (const d of perpDists) {
            tryList.push({
              x: sp.x + ux * d * item.labelFactor,
              y: sp.y + uy * d * item.labelFactor,
            });
          }
        }

        for (const cand of tryList) {
          const sc = scoreCand(cand);
          if (sc < bestScore) {
            bestScore = sc;
            bestProj = cand;
          }
        }
      }

      if (Math.hypot(bestProj.x - defProj.x, bestProj.y - defProj.y) > 0.5) {
        const liftedIso = fromProj(bestProj);
        anchorByEdgeId.set(item.edge.id, {
          x: liftedIso.x,
          y: liftedIso.y - item.labelDy,
        });
      }

      placedBoxes.push({
        minX: bestProj.x - halfW - 6,
        minY: bestProj.y - halfH - 6,
        maxX: bestProj.x + halfW + 6,
        maxY: bestProj.y + halfH + 6,
      });
    }

    return { anchorByEdgeId, placedBoxes };
  }, [
    layout,
    canvasPillObstacleModel,
    resolveEdgeState,
    hasActiveFlowStep,
    hasCompareMode,
    traceHighlight,
    flowSpotlightWireMode,
    effectiveExplodeFactor,
    activeViewPreset,
    activeShowCalloutLabels,
    lodScale,
    activeLinkSet,
    theme,
    isStackModeActive,
    hasDecidedStackLayers,
    stackProfile,
    hasPreviewImpact,
    previewAddBusIds,
    previewBypassBusIds,
    effectiveZoomEntityId,
    effectiveMode,
  ]);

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

    const { toProj, fromProj, allStaticWithPortsBoxes } = canvasPillObstacleModel;
    const hopObstacles = [...allStaticWithPortsBoxes, ...decollidedEdgeLabels.placedBoxes];
    const badgeScale = lodLabelFactor(lodScale, 10.5, 1.45, 10.6);
    const badgeR = 12.4 * badgeScale + 5;
    const placedBadgeBoxes: Array<{ minX: number; minY: number; maxX: number; maxY: number }> = [];

    const overlapArea = (
      a: { minX: number; minY: number; maxX: number; maxY: number },
      b: { minX: number; minY: number; maxX: number; maxY: number },
    ) => {
      const ox = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
      const oy = Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
      return ox * oy;
    };

    const candidateFracs = [0.48, 0.35, 0.62, 0.24, 0.74, 0.16, 0.84, 0.1, 0.9, 0.55];
    const perpOffsets = [0, -18, 18, -32, 32, -46, 46];

    return rawHops.map((hop, idx) => {
      let bestBadgeProj = toProj(sampleAtFraction(hop.orientedPts, candidateFracs[0]).pt);
      let bestFrac = candidateFracs[0];
      let bestScore = Number.POSITIVE_INFINITY;

      for (const frac of candidateFracs) {
        const s = sampleAtFraction(hop.orientedPts, frac);
        const sp = toProj(s.pt);
        const nProj = toProj({ x: s.pt.x + s.nx, y: s.pt.y + s.ny });
        const ndx = nProj.x - sp.x;
        const ndy = nProj.y - sp.y;
        const nLen = Math.hypot(ndx, ndy) || 1;
        const ux = ndx / nLen;
        const uy = ndy / nLen;

        for (const off of perpOffsets) {
          const candProj: IsoPoint = {
            x: sp.x + ux * off * badgeScale,
            y: sp.y + uy * off * badgeScale,
          };
          const box = {
            minX: candProj.x - badgeR,
            minY: candProj.y - badgeR,
            maxX: candProj.x + badgeR,
            maxY: candProj.y + badgeR,
          };
          let ov = 0;
          for (const ob of hopObstacles) ov += overlapArea(box, ob);
          for (const pb of placedBadgeBoxes) ov += overlapArea(box, pb) * 2.5;
          const score = ov * 3000 + Math.abs(off) * 1.4 + Math.abs(frac - 0.48) * 10;
          if (score < bestScore) {
            bestScore = score;
            bestBadgeProj = candProj;
            bestFrac = frac;
          }
          if (ov === 0 && off === 0 && Math.abs(frac - 0.48) < 0.02) break;
        }
      }

      // If still overlapping on an ultra-tight trace, also test pure vertical/horizontal escape offsets
      if (bestScore >= 1000) {
        const midProj = toProj(sampleAtFraction(hop.orientedPts, 0.5).pt);
        for (const [dx, dy] of [
          [0, -28],
          [0, 28],
          [-34, 0],
          [34, 0],
          [-34, -28],
          [34, -28],
          [-34, 28],
          [34, 28],
          [0, -48],
          [0, 48],
        ]) {
          const candProj: IsoPoint = {
            x: midProj.x + dx * badgeScale,
            y: midProj.y + dy * badgeScale,
          };
          const box = {
            minX: candProj.x - badgeR,
            minY: candProj.y - badgeR,
            maxX: candProj.x + badgeR,
            maxY: candProj.y + badgeR,
          };
          let ov = 0;
          for (const ob of hopObstacles) ov += overlapArea(box, ob);
          for (const pb of placedBadgeBoxes) ov += overlapArea(box, pb) * 2.5;
          const score = ov * 3000 + Math.hypot(dx, dy) * 1.8;
          if (score < bestScore) {
            bestScore = score;
            bestBadgeProj = candProj;
          }
        }
      }

      placedBadgeBoxes.push({
        minX: bestBadgeProj.x - badgeR - 3,
        minY: bestBadgeProj.y - badgeR - 3,
        maxX: bestBadgeProj.x + badgeR + 3,
        maxY: bestBadgeProj.y + badgeR + 3,
      });

      const badgeAnchor = fromProj(bestBadgeProj);

      // Place directional chevron cleanly along the polyline away from the hop badge
      const chevFracCandidates = [
        Math.min(0.88, bestFrac + 0.16),
        Math.max(0.12, bestFrac - 0.16),
        Math.min(0.9, bestFrac + 0.24),
        Math.max(0.1, bestFrac - 0.24),
      ];
      let chevronSample = sampleAtFraction(hop.orientedPts, chevFracCandidates[0]);
      let bestChevDist = -1;
      for (const cf of chevFracCandidates) {
        const s = sampleAtFraction(hop.orientedPts, cf);
        const cp = toProj(s.pt);
        const d = Math.hypot(cp.x - bestBadgeProj.x, cp.y - bestBadgeProj.y);
        if (d > bestChevDist) {
          bestChevDist = d;
          chevronSample = s;
        }
      }

      return {
        ...hop,
        hopNumber: idx + 1,
        orientedPath: pointsToSvgPath(hop.orientedPts, false),
        badgeAnchor,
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
    canvasPillObstacleModel,
    decollidedEdgeLabels,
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

    const topHudY = hasFlowHelperRow ? 98 : 54;
    const hudLeftOrigin = effectiveLeftPanelWidth;
    const hudObstacles: ScreenRect[] = [
      ...(hudLeftOrigin > 0
        ? [{ minX: 0, minY: 0, maxX: hudLeftOrigin, maxY: viewport.height }]
        : []),
      // Top IsoLevelBar (+ optional Flow Map helper row)
      { minX: hudLeftOrigin, minY: 0, maxX: viewport.width, maxY: topHudY },
      // Left HUD rail (only present when Wire Legend is explicitly opened via Signals ▾)
      ...(activeLegendOpen
        ? [{ minX: hudLeftOrigin, minY: topHudY - 2, maxX: hudLeftOrigin + 238, maxY: viewport.height - 44 }]
        : []),
      // Bottom-right consolidated view/zoom pill
      {
        minX: Math.max(hudLeftOrigin, viewport.width - 420),
        minY: viewport.height - 64,
        maxX: viewport.width,
        maxY: viewport.height,
      },
    ];

    const safeBounds: ScreenRect = {
      minX: hudLeftOrigin + 12,
      minY: topHudY + 4,
      maxX: Math.max(hudLeftOrigin + 250, viewport.width - 12),
      maxY: Math.max(150, viewport.height - 68),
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
    effectiveLeftPanelWidth,
    activeLegendOpen,
    hasFlowHelperRow,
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
  const hoveredNodeLocation = useMemo(
    () => (hoveredNode ? getEntityLocation(graphIndex, hoveredNode.entity.id) : null),
    [hoveredNode, graphIndex],
  );
  const activeBundleEdge = bundlePopover ? edgesById.get(bundlePopover.edgeId) ?? null : null;
  const activeBoundaryPort = useMemo(
    () =>
      boundaryPortPopover && layout?.chassis
        ? (layout.chassis.boundaryPorts.find((p) => p.id === boundaryPortPopover.portId) ?? null)
        : null,
    [boundaryPortPopover, layout?.chassis],
  );

  // Selected-block off-screen link stubs: when a block is selected, draw stubs for its links
  // whose far end is outside the current view (or clipped outside the viewport), labelled with destination location.
  const selectedOffscreenStubs = useMemo(() => {
    interface OffscreenLinkStub {
      id: string;
      side: 'left' | 'right';
      direction: 'outbound' | 'inbound' | 'bidirectional';
      targetEntityId: string;
      targetLabel: string;
      destinationLocation: string;
      busCount: number;
      primaryBusId: string;
      color: string;
      dashArray?: string;
      originIso: IsoPoint;
      pillAnchorIso: IsoPoint;
    }

    if (
      !selectedEntityId ||
      !layout ||
      hasCompareMode ||
      (isStackModeActive && stackProfile && stackProfile.bypassedEntityIds.has(selectedEntityId))
    ) {
      return [] as OffscreenLinkStub[];
    }
    const selVisId =
      layout.nodesById[selectedEntityId]
        ? selectedEntityId
        : (layout.descendantToVisibleMap[selectedEntityId] ?? null);
    if (!selVisId) return [] as OffscreenLinkStub[];
    const selNode = layout.nodesById[selVisId];
    if (!selNode) return [] as OffscreenLinkStub[];

    const selLiftY = getFloatingPlaneLiftY(selNode, effectiveExplodeFactor, activeViewPreset);
    const projectScreen = (ix: number, iy: number) => {
      const tx = presetMatrix.a * ix + presetMatrix.c * iy;
      const ty = presetMatrix.b * ix + presetMatrix.d * iy;
      return { x: camera.x + tx * camera.scale, y: camera.y + ty * camera.scale };
    };
    const selScreen = projectScreen(selNode.centerIso.x, selNode.centerIso.y + selLiftY);
    const selInViewport =
      selScreen.x >= -40 &&
      selScreen.x <= viewport.width + 40 &&
      selScreen.y >= -40 &&
      selScreen.y <= viewport.height + 40;

    const conns = getEntityConnections(graphIndex, selectedEntityId, {
      includeDescendants: true,
    });
    if (conns.all.length === 0) return [] as OffscreenLinkStub[];

    const selLoc = getEntityLocation(graphIndex, selectedEntityId);
    const selTier = selLoc?.rootEntity.layoutTier ?? 4;

    const topSafeY = hasSecondTopHudRow ? 98 : 52;
    const offItems = conns.all.filter((item) => {
      // Skip strict ancestors of the selected block (e.g. unwrapped wrapper parent on the same board)
      if (isAncestorOf(graphIndex, item.remoteEntityId, selectedEntityId)) return false;
      // Skip links whose remote end sits inside the currently drilled chassis's unwrapped wrappers
      if (
        layout.chassis &&
        isAncestorOf(graphIndex, layout.chassis.entity.id, item.remoteEntityId) &&
        isAncestorOf(graphIndex, item.remoteEntityId, selVisId)
      ) {
        return false;
      }
      const mappedRemote =
        layout.nodesById[item.remoteEntityId]
          ? item.remoteEntityId
          : (layout.descendantToVisibleMap[item.remoteEntityId] ?? null);
      // Case A: Far end lives strictly outside the currently visible hierarchy (e.g. drilled board)
      if (!mappedRemote) return true;
      if (mappedRemote === selVisId) return false;
      // Case B: Far end is in this view but clipped outside the current zoomed viewport
      if (!selInViewport) return false;
      const peerNode = layout.nodesById[mappedRemote];
      if (!peerNode) return true;
      const peerLift = getFloatingPlaneLiftY(peerNode, effectiveExplodeFactor, activeViewPreset);
      const peerScr = projectScreen(peerNode.centerIso.x, peerNode.centerIso.y + peerLift);
      return (
        peerScr.x < 12 ||
        peerScr.x > viewport.width - 12 ||
        peerScr.y < topSafeY ||
        peerScr.y > viewport.height - 62
      );
    });

    if (offItems.length === 0) return [] as OffscreenLinkStub[];

    interface GroupedStub {
      key: string;
      targetEntityId: string;
      targetLabel: string;
      destinationLocation: string;
      remoteTier: number;
      hasOut: boolean;
      hasIn: boolean;
      buses: BusLink[];
    }

    const byRemote = new Map<string, GroupedStub>();
    for (const item of offItems) {
      const existing = byRemote.get(item.remoteEntityId);
      const destLocText =
        item.remoteLocation.parentBreadcrumb
          ? `L${item.remoteLocation.level} ${item.remoteLocation.parentBreadcrumb}`
          : `L${item.remoteLocation.level} ${item.remoteLocation.rootEntity.shortLabel}`;
      if (!existing) {
        byRemote.set(item.remoteEntityId, {
          key: item.remoteEntityId,
          targetEntityId: item.remoteEntityId,
          targetLabel: item.remoteEntity.shortLabel || item.remoteEntity.name,
          destinationLocation: destLocText,
          remoteTier: item.remoteLocation.rootEntity.layoutTier ?? 4,
          hasOut: item.direction === 'outbound',
          hasIn: item.direction === 'inbound',
          buses: [item.bus],
        });
      } else {
        if (item.direction === 'outbound') existing.hasOut = true;
        else existing.hasIn = true;
        if (!existing.buses.some((b) => b.id === item.bus.id)) {
          existing.buses.push(item.bus);
        }
      }
    }

    let groups = Array.from(byRemote.values()).sort(
      (a, b) => b.buses.length - a.buses.length || a.targetLabel.localeCompare(b.targetLabel),
    );

    // Keep at most 6 clean, legible stubs by consolidating overflow entries per root domain
    if (groups.length > 6) {
      const kept = groups.slice(0, 4);
      const overflowByRoot = new Map<string, GroupedStub>();
      for (const extra of groups.slice(4)) {
        const loc = getEntityLocation(graphIndex, extra.targetEntityId);
        const rootEnt = loc?.rootEntity;
        const rootId = rootEnt?.id ?? extra.targetEntityId;
        const prev = overflowByRoot.get(rootId);
        if (!prev) {
          overflowByRoot.set(rootId, {
            key: `root:${rootId}`,
            targetEntityId: extra.targetEntityId,
            targetLabel: rootEnt?.shortLabel || extra.targetLabel,
            destinationLocation: rootEnt ? rootEnt.name : extra.destinationLocation,
            remoteTier: extra.remoteTier,
            hasOut: extra.hasOut,
            hasIn: extra.hasIn,
            buses: [...extra.buses],
          });
        } else {
          prev.hasOut = prev.hasOut || extra.hasOut;
          prev.hasIn = prev.hasIn || extra.hasIn;
          for (const b of extra.buses) {
            if (!prev.buses.some((e) => e.id === b.id)) prev.buses.push(b);
          }
        }
      }
      groups = [...kept, ...Array.from(overflowByRoot.values()).slice(0, 2)];
    }

    const stubFactor = lodLabelFactor(lodScale, 9.0, 1.48, 9.4);
    const zMid = selNode.kind === 'zone' ? 2 : selNode.isMacroAssembly ? 14 : 10;
    // Anchor off the upper-north-east and upper-north-west flanks so stubs project cleanly
    // into open airspace above neighboring sibling blocks instead of crossing over them!
    const rawLeftOrigin = toIso(
      selNode.rect.x,
      selNode.rect.y + selNode.rect.height * 0.32,
      zMid,
    );
    const rawRightOrigin = toIso(
      selNode.rect.x + selNode.rect.width,
      selNode.rect.y + selNode.rect.height * 0.28,
      zMid,
    );
    const leftOrigin: IsoPoint = { x: rawLeftOrigin.x, y: rawLeftOrigin.y + selLiftY };
    const rightOrigin: IsoPoint = { x: rawRightOrigin.x, y: rawRightOrigin.y + selLiftY };

    const { toProj, fromProj, allStaticBoxes } = canvasPillObstacleModel;
    const badgeScale = lodLabelFactor(lodScale, 10.5, 1.45, 10.6);

    // Collect sibling block footprints + ALL static pill boxes (including exact decollided boundary port
    // cards with +10px padding!), edge callout pills, and active hop badges in projected space!
    const stubObstacles: Array<{ minX: number; minY: number; maxX: number; maxY: number }> = [
      ...allStaticBoxes,
      ...decollidedEdgeLabels.placedBoxes,
    ];

    for (const blk of layout.blocks) {
      if (blk.entity.id === selVisId) continue;
      const bLift = getFloatingPlaneLiftY(blk, effectiveExplodeFactor, activeViewPreset);
      let minX = Number.POSITIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;
      for (const pt of blk.isoTopFace) {
        const p = toProj({ x: pt.x, y: pt.y + bLift });
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      stubObstacles.push({ minX: minX - 8, minY: minY - 12, maxX: maxX + 8, maxY: maxY + 10 });
    }

    for (const hop of orderedFlowHops) {
      const hp = toProj(hop.badgeAnchor);
      const r = 12.4 * badgeScale + 8;
      stubObstacles.push({ minX: hp.x - r, minY: hp.y - r, maxX: hp.x + r, maxY: hp.y + r });
    }

    // Also avoid floating HUD bars & viewport edges so off-screen stubs never slip under the bottom preset bar!
    const safeCamScale = Math.max(0.12, camera.scale);
    const screenRectToProj = (minX: number, minY: number, maxX: number, maxY: number) => ({
      minX: (minX - camera.x) / safeCamScale,
      minY: (minY - camera.y) / safeCamScale,
      maxX: (maxX - camera.x) / safeCamScale,
      maxY: (maxY - camera.y) / safeCamScale,
    });
    // Top level bar + helper row
    stubObstacles.push(screenRectToProj(-2000, -2000, viewport.width + 2000, topSafeY + 6));
    // Bottom viewport edge & HUD preset/camera strip (keep stubs cleanly above the floating bottom bars!)
    stubObstacles.push(
      screenRectToProj(
        Math.max(0, viewport.width * 0.5 - 260),
        viewport.height - 72,
        Math.min(viewport.width, viewport.width * 0.5 + 260),
        viewport.height + 2000,
      ),
    );
    stubObstacles.push(
      screenRectToProj(
        Math.max(0, viewport.width - 200),
        viewport.height - 72,
        viewport.width + 2000,
        viewport.height + 2000,
      ),
    );
    // Hard bottom / right / left viewport edges (respecting left-docked Stack Builder panel)
    stubObstacles.push(screenRectToProj(-2000, viewport.height - 10, viewport.width + 2000, viewport.height + 2000));
    stubObstacles.push(screenRectToProj(viewport.width - 12, -2000, viewport.width + 2000, viewport.height + 2000));
    stubObstacles.push(
      screenRectToProj(-2000, -2000, effectiveLeftPanelWidth + 12, viewport.height + 2000),
    );

    const leftList: GroupedStub[] = [];
    const rightList: GroupedStub[] = [];
    for (const g of groups) {
      const preferLeft =
        g.remoteTier < selTier
          ? true
          : g.remoteTier > selTier
            ? false
            : g.hasIn && !g.hasOut;
      if (preferLeft) leftList.push(g);
      else rightList.push(g);
    }

    const computeStubPillW = (g: GroupedStub): number => {
      const arrowChar = g.hasOut && g.hasIn ? '↔' : g.hasOut ? '→' : '←';
      const titleStr = `${arrowChar} ${truncateText(g.targetLabel, 17)}`;
      const countStr = g.buses.length > 1 ? `×${g.buses.length}` : '';
      const locStr = truncateText(g.destinationLocation, 24);
      const countW = countStr ? Math.max(19, countStr.length * 5.2 + 7) : 0;
      const topLineW = Math.ceil(titleStr.length * 5.65) + 18 + countW;
      const locLineW = Math.ceil(locStr.length * 4.95) + 16;
      return Math.min(182, Math.max(106, topLineW, locLineW));
    };

    const placedStubBoxes: Array<{ minX: number; minY: number; maxX: number; maxY: number }> = [];
    const calcBoxOverlap = (
      box: { minX: number; minY: number; maxX: number; maxY: number },
    ): number => {
      let ov = 0;
      for (const sb of stubObstacles) {
        const ox = Math.max(0, Math.min(box.maxX, sb.maxX) - Math.max(box.minX, sb.minX));
        const oy = Math.max(0, Math.min(box.maxY, sb.maxY) - Math.max(box.minY, sb.minY));
        ov += ox * oy;
      }
      for (const pb of placedStubBoxes) {
        const ox = Math.max(0, Math.min(box.maxX, pb.maxX) - Math.max(box.minX, pb.minX));
        const oy = Math.max(0, Math.min(box.maxY, pb.maxY) - Math.max(box.minY, pb.minY));
        ov += ox * oy * 2;
      }
      return ov;
    };

    const out: OffscreenLinkStub[] = [];
    const placeSide = (list: GroupedStub[], side: 'left' | 'right') => {
      if (list.length === 0) return;
      const origin = side === 'left' ? leftOrigin : rightOrigin;
      const originProj = toProj(origin);
      const outDir = side === 'left' ? -1 : 1;
      const stepY = 33 * stubFactor;
      const pillH = 27 * stubFactor;
      const pillWidths = list.map((g) => computeStubPillW(g) * stubFactor);

      // Search contiguous vertical/horizontal stack placements first (preferring closest 0-overlap)
      const offsets = [-28, 48, -60, 82, -92, 114, -124, 146, 0, -160, 178, -196, 210];
      const outDists = [48, 72, 98, 128, 162, 198];
      let bestCand = { offset: offsets[0] * stubFactor, outDist: outDists[0] * stubFactor };
      let bestOverlap = Number.POSITIVE_INFINITY;
      let bestDistPenalty = Number.POSITIVE_INFINITY;

      for (const od of outDists) {
        for (const off of offsets) {
          const outDist = od * stubFactor;
          const offset = off * stubFactor;
          let ov = 0;
          const baseY = originProj.y + offset - ((list.length - 1) * stepY) * 0.5;
          for (let i = 0; i < list.length; i++) {
            const ax = originProj.x + outDir * outDist;
            const ay = baseY + i * stepY;
            const w = pillWidths[i];
            const box = {
              minX: (side === 'left' ? ax - w : ax) - 3,
              minY: ay - pillH * 0.5 - 3,
              maxX: (side === 'left' ? ax : ax + w) + 3,
              maxY: ay + pillH * 0.5 + 3,
            };
            ov += calcBoxOverlap(box);
          }
          const distPenalty = Math.abs(off) + (od - 48) * 1.5;
          if (ov < bestOverlap || (ov === bestOverlap && distPenalty < bestDistPenalty)) {
            bestOverlap = ov;
            bestDistPenalty = distPenalty;
            bestCand = { offset, outDist };
          }
        }
        if (bestOverlap === 0) break;
      }

      const startY = originProj.y + bestCand.offset - ((list.length - 1) * stepY) * 0.5;

      list.forEach((g, idx) => {
        const repBus = g.buses[0];
        const fam = resolveWireStyleFamily(repBus, theme);
        const dir: 'outbound' | 'inbound' | 'bidirectional' =
          g.hasOut && g.hasIn ? 'bidirectional' : g.hasOut ? 'outbound' : 'inbound';
        const w = pillWidths[idx];
        let anchorProj: IsoPoint = {
          x: originProj.x + outDir * bestCand.outDist,
          y: startY + idx * stepY,
        };

        // Per-stub escape fallback if a crowded rim still caused any overlap on this individual stub
        const makeBox = (ap: IsoPoint) => ({
          minX: (side === 'left' ? ap.x - w : ap.x) - 3,
          minY: ap.y - pillH * 0.5 - 3,
          maxX: (side === 'left' ? ap.x : ap.x + w) + 3,
          maxY: ap.y + pillH * 0.5 + 3,
        });
        if (calcBoxOverlap(makeBox(anchorProj)) > 0) {
          let bestLocal = anchorProj;
          let bestLocalOv = calcBoxOverlap(makeBox(anchorProj));
          for (const extraOut of [0, 26, 56, 88]) {
            for (const dySteps of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) {
              const cand: IsoPoint = {
                x: anchorProj.x + outDir * extraOut * stubFactor,
                y: anchorProj.y + dySteps * stepY,
              };
              const ov = calcBoxOverlap(makeBox(cand));
              if (ov < bestLocalOv) {
                bestLocalOv = ov;
                bestLocal = cand;
                if (ov === 0) break;
              }
            }
            if (bestLocalOv === 0) break;
          }
          anchorProj = bestLocal;
        }

        placedStubBoxes.push(makeBox(anchorProj));

        out.push({
          id: `stub:${side}:${g.key}`,
          side,
          direction: dir,
          targetEntityId: g.targetEntityId,
          targetLabel: g.targetLabel,
          destinationLocation: g.destinationLocation,
          busCount: g.buses.length,
          primaryBusId: repBus.id,
          color: fam.color,
          dashArray: fam.dashArray,
          originIso: origin,
          pillAnchorIso: fromProj(anchorProj),
        });
      });
    };

    placeSide(leftList, 'left');
    placeSide(rightList, 'right');
    return out;
  }, [
    selectedEntityId,
    layout,
    hasCompareMode,
    effectiveExplodeFactor,
    activeViewPreset,
    presetMatrix.a,
    presetMatrix.b,
    presetMatrix.c,
    presetMatrix.d,
    camera.x,
    camera.y,
    camera.scale,
    viewport.width,
    viewport.height,
    effectiveLeftPanelWidth,
    graphIndex,
    hasSecondTopHudRow,
    lodScale,
    theme,
    canvasPillObstacleModel,
    decollidedEdgeLabels,
    orderedFlowHops,
    isStackModeActive,
    stackProfile,
  ]);

  // Partition blocks & edges into ground vs floating planes, and compute layered-tier wire de-clutter sets
  const {
    groundEdges,
    crossPlaneEdges,
    groundBlocks,
    floatingBlocks,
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
      const rawFocusInspectEntity =
        hoveredEntityId ??
        (visibleSelectedId && !hoveredTrunkId ? visibleSelectedId : null);
      const focusInspectEntity =
        isStackModeActive &&
        stackProfile &&
        rawFocusInspectEntity &&
        stackProfile.bypassedEntityIds.has(rawFocusInspectEntity)
          ? null
          : rawFocusInspectEntity;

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

        // During live Stack Builder hover preview, reveal affected individual edges so +/− bus overlays show cleanly
        if (
          hasPreviewImpact &&
          e.busIds.some((bid) => previewAddBusIds.has(bid) || previewBypassBusIds.has(bid))
        ) {
          revealedIndividual.push(e);
          continue;
        }

        // In Stack Configurator mode (Dim or Hide) once at least 1 layer is decided (or any bus bypassed),
        // reveal the exact active stack routes on layered-tier boards (plus faint bypassed ghosts in Dim mode)
        // so routing clearly reflects the chosen stack; when 0 layers are decided, keep neutral default routing.
        if (
          isStackModeActive &&
          stackProfile &&
          (hasDecidedStackLayers || stackProfile.bypassedBusCount > 0)
        ) {
          const hasActiveBus = e.busIds.some((bid) => stackProfile.activeBusIds.has(bid));
          if (hasActiveBus || isStackDimMode || isDirectEdgeHoverOrSel) {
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
    isStackModeActive,
    hasDecidedStackLayers,
    isStackDimMode,
    stackProfile,
    hasPreviewImpact,
    previewAddBusIds,
    previewBypassBusIds,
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

    const isStackBypassedNode =
      isStackDimMode &&
      stackProfile !== null &&
      stackProfile.bypassedEntityIds.has(block.entity.id);
    const nodeStackState: StackVisualState = isStackModeActive
      ? isStackBypassedNode
        ? 'bypassed'
        : hasDecidedStackLayers
          ? 'active'
          : 'none'
      : 'none';
    const nodeBypassReason =
      isStackBypassedNode && stackProfile
        ? (stackProfile.bypassReasonByEntityId[block.entity.id] ?? null)
        : null;
    const nodePreviewState: StackPreviewState =
      !hasActiveFlowStep && !hasCompareMode && hasPreviewImpact
        ? previewAddEntityIds.has(block.entity.id)
          ? 'add'
          : previewBypassEntityIds.has(block.entity.id)
            ? 'bypass'
            : 'none'
        : 'none';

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
        primarySpecBadge={blockPrimarySpecById.get(block.entity.id) ?? null}
        headlineMetrics={blockHeadlineMetricsById.get(block.entity.id)}
        hardwareAnchorLabel={hardwareAnchorLabelByEntityId.get(block.entity.id) ?? null}
        embeddedMemoryRegions={embeddedMemoryRegionsByEntityId.get(block.entity.id)}
        lensBadgeNumber={lensBadgeNumber}
        lensGlowColor={lensGlowColor}
        traceDimmed={traceDimmed}
        isTraceFocus={isTraceFocus}
        stackState={nodeStackState}
        stackBypassReason={nodeBypassReason}
        stackPreviewState={nodePreviewState}
        renderPart={renderPart}
        zoomScale={lodScale}
        explodeFactor={effectiveExplodeFactor}
        showSpecLayers={blockShowSpecLayers}
        showHeatsink={activeShowHeatsink}
        xrayMode={activeXrayMode}
        showCalloutLabels={activeShowCalloutLabels}
        showCadSprites={activeShowCadSprites}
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

    const isStackBypassedZone =
      isStackDimMode &&
      stackProfile !== null &&
      stackProfile.bypassedEntityIds.has(zone.entity.id);
    const zoneStackState: StackVisualState = isStackModeActive
      ? isStackBypassedZone
        ? 'bypassed'
        : hasDecidedStackLayers
          ? 'active'
          : 'none'
      : 'none';
    const zoneBypassReason =
      isStackBypassedZone && stackProfile
        ? (stackProfile.bypassReasonByEntityId[zone.entity.id] ?? null)
        : null;
    const zonePreviewState: StackPreviewState =
      !hasActiveFlowStep && !hasCompareMode && hasPreviewImpact
        ? previewAddEntityIds.has(zone.entity.id)
          ? 'add'
          : previewBypassEntityIds.has(zone.entity.id)
            ? 'bypass'
            : 'none'
        : 'none';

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
        specBadges={zoneSpecBadgesById.get(zone.entity.id)}
        onClickSpecBadge={handleClickZoneSpecBadge}
        headlineMetrics={zoneHeadlineMetricsById.get(zone.entity.id)}
        onToggleExpand={zone.isExpandable ? handleToggleIsoZone : undefined}
        lensBadgeNumber={lensBadgeNumber}
        lensGlowColor={lensGlowColor}
        traceDimmed={traceDimmed}
        isTraceFocus={isTraceFocus}
        stackState={zoneStackState}
        stackBypassReason={zoneBypassReason}
        stackPreviewState={zonePreviewState}
        renderPart={renderPart}
        zoomScale={lodScale}
        explodeFactor={effectiveExplodeFactor}
        showSpecLayers={activeShowSpecLayers}
        showHeatsink={activeShowHeatsink}
        xrayMode={activeXrayMode}
        showCalloutLabels={activeShowCalloutLabels}
        showCadSprites={activeShowCadSprites}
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
    const isTrunk = Boolean(edge.isTierTrunk);
    const isTraceActive = traceHighlight.mode !== 'none';
    const isLitEdge =
      !isTrunk &&
      isTraceActive &&
      (traceHighlight.litBusIds.has(edge.id) ||
        edge.busIds.some((bid) => traceHighlight.litBusIds.has(bid)));

    // Untangled Unified Schematic Signal Channel & Spec-Governance Filtering:
    // Spec-governance links stay hidden at rest unless explicitly enabled or connected to hover/selection.
    const channelKind: IsoEdgeChannelKind = edge.channelKind ?? 'data';
    const isConnectedToSelection =
      selectedEntityId !== null &&
      (edge.sourceVisibleId === visibleSelectedId ||
        edge.targetVisibleId === visibleSelectedId ||
        edge.buses.some(
          (b) => b.fromEntityId === selectedEntityId || b.toEntityId === selectedEntityId,
        ));
    const isEdgeRevealedByInteraction =
      rawState.isHovered ||
      rawState.isSelected ||
      rawState.isConnectedHover ||
      rawState.isActive ||
      isLitEdge ||
      isConnectedToSelection;

    if (
      channelKind === 'spec-governance' &&
      !activeShowSpecGovernanceLinks &&
      !isEdgeRevealedByInteraction
    ) {
      return null;
    }
    // Focus-on-Demand Wire Mode: at rest, hide secondary/internal spaghetti wires and keep ONLY
    // clean primary inter-domain trunks until the user hovers or clicks a block or wire!
    const isCrossRootDataInStack =
      canvasPerspective === 'stack' &&
      channelKind === 'data' &&
      edge.sourceVisibleId !== edge.targetVisibleId &&
      layout?.nodesById[edge.sourceVisibleId]?.visibleParentId !==
        layout?.nodesById[edge.targetVisibleId]?.visibleParentId;
    const isPrimaryTrunkAtRest = Boolean(
      edge.isPrimarySpine || edge.isNandFlashBus || isTrunk || isCrossRootDataInStack,
    );
    if (
      wireFocusMode === 'focus' &&
      !hasActiveFlowStep &&
      !hasCompareMode &&
      !isEdgeRevealedByInteraction &&
      !isPrimaryTrunkAtRest
    ) {
      return null;
    }
    if (
      channelKind !== 'spec-governance' &&
      !enabledChannelKinds.has(channelKind) &&
      !rawState.isActive &&
      !rawState.isSelected &&
      !rawState.isHovered &&
      !isLitEdge
    ) {
      return null;
    }

    // On layered-tier boards, when individual active/inspected wires are revealed, trunks yield
    // to quiet hairlines/dimmed context so exact individual step/hover wires pop without duplication!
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
        ? theme === 'dark'
          ? 0.4
          : 0.34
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

    // Resolve active vs. bypassed routing in Stack Configurator mode (Flow / Compare takes full priority)
    let stackLinkState: StackVisualState = 'none';
    let stackActiveBusOverride: BusLink | null = null;
    if (
      isStackModeActive &&
      stackProfile &&
      !hasActiveFlowStep &&
      !hasCompareMode &&
      (hasDecidedStackLayers || stackProfile.bypassedBusCount > 0)
    ) {
      if (isTrunk && hasRevealedIndividualEdges && !rawState.isHovered && bundlePopover?.edgeId !== edge.id) {
        // Yield trunks to faint hairlines whenever individual stack routes are revealed on layered boards
        stackLinkState = 'bypassed';
      } else {
        const activeBusesOnEdge = edge.buses.filter((b) => stackProfile.activeBusIds.has(b.id));
        if (activeBusesOnEdge.length > 0) {
          stackLinkState = 'active';
          if (!stackProfile.activeBusIds.has(edge.bus.id)) {
            stackActiveBusOverride = activeBusesOnEdge[0];
          }
        } else {
          stackLinkState = 'bypassed';
        }
      }
    }

    // Live Stack Builder hover preview overlay for buses (pure overlay, Flow / Compare takes priority)
    let edgePreviewState: StackPreviewState = 'none';
    let previewBusOverride: BusLink | null = null;
    if (!isTrunk && hasPreviewImpact && !hasActiveFlowStep && !hasCompareMode) {
      const addedBus = edge.buses.find((b) => previewAddBusIds.has(b.id)) ?? null;
      if (addedBus) {
        edgePreviewState = 'add';
        if (!previewAddBusIds.has(edge.bus.id)) {
          previewBusOverride = addedBus;
        }
      } else {
        const bypassedBus = edge.buses.find((b) => previewBypassBusIds.has(b.id)) ?? null;
        if (bypassedBus) {
          const allRemainingBypassed =
            !stackProfile ||
            edge.busIds.every(
              (bid) => previewBypassBusIds.has(bid) || stackProfile.bypassedBusIds.has(bid),
            );
          if (allRemainingBypassed || edge.busIds.length === 1) {
            edgePreviewState = 'bypass';
            if (!previewBypassBusIds.has(edge.bus.id)) {
              previewBusOverride = bypassedBus;
            }
          }
        }
      }
    }

    const activeBusOverride =
      state.flowLinkRole === 'active'
        ? (edge.buses.find((b) => activeLinkSet.has(b.id)) ?? null)
        : previewBusOverride ?? stackActiveBusOverride;

    const overriddenLabelAnchor = decollidedEdgeLabels.anchorByEdgeId.get(edge.id);
    const resolvedEdge = overriddenLabelAnchor
      ? { ...edge, labelAnchorIso: overriddenLabelAnchor }
      : edge;

    const srcEnt = entityById.get(edge.sourceVisibleId) ?? entityById.get(edge.bus.fromEntityId);
    const tgtEnt = entityById.get(edge.targetVisibleId) ?? entityById.get(edge.bus.toEntityId);
    const sourceEntityLabel = srcEnt ? srcEnt.shortLabel || srcEnt.name : null;
    const targetEntityLabel = tgtEnt ? tgtEnt.shortLabel || tgtEnt.name : null;
    const portEdgeLabel =
      (activeBusOverride ?? edge.bus).lanesOrWidth?.trim() ||
      (activeBusOverride ?? edge.bus).interconnectType?.trim() ||
      edge.interconnectBadge ||
      null;

    return (
      <IsoLink
        key={`${renderPart}-${edge.id}`}
        edge={resolvedEdge}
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
        sourceEntityLabel={sourceEntityLabel}
        targetEntityLabel={targetEntityLabel}
        portEdgeLabel={portEdgeLabel}
        calmRestingOpacity={edgePreviewState !== 'none' ? undefined : calmRestingOpacity}
        isMacroLevel={Boolean(edge.isPrimarySpine || edge.isNandFlashBus)}
        stackLinkState={stackLinkState}
        stackPreviewState={edgePreviewState}
        renderPart={renderPart}
        zoomScale={lodScale}
        explodeFactor={effectiveExplodeFactor}
        showSpecLayers={edgeShowSpecLayers}
        showCalloutLabels={activeShowCalloutLabels}
        livePacketsActive={
          stackLinkState === 'bypassed' || edgePreviewState === 'bypass' ? false : edgeLivePackets
        }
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
          @keyframes isoPreviewAddPulse {
            0%, 100% { stroke-opacity: 1; }
            50% { stroke-opacity: 0.42; }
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
          .iso-preview-add-pulse {
            animation: isoPreviewAddPulse 1.15s ease-in-out infinite;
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
                activeBoundaryPortId={boundaryPortPopover?.portId ?? null}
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
                onBoundaryPortClick={handleBoundaryPortClick}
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

                {/* Layer 3a-media: Embedded Pure-SVG 3D NAND Cutaway Bay */}
                {layout?.nandCutawayBay && (() => {
                  const bay = layout.nandCutawayBay;
                  const isBayExpanded = Boolean(bay.isExpanded);
                  const rawActiveSet = new Set(resolvedActiveEntityIds);
                  const rawMutatedSet = new Set(resolvedMutatedIds);
                  const isBayDark = theme === 'dark';
                  const btnBg = isBayDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.96)';
                  const btnBorder = isBayDark
                    ? 'rgba(16, 185, 129, 0.65)'
                    : 'rgba(5, 150, 105, 0.45)';
                  const btnInk = isBayDark ? '#6EE7B7' : '#047857';
                  return (
                    <g
                      data-iso-ui="nand-cutaway-bay"
                      data-nand-expanded={isBayExpanded ? 'true' : 'false'}
                      transform={getCadCounterTransform(
                        bay.isoCenter.x,
                        bay.isoCenter.y,
                        activeViewPreset,
                      )}
                    >
                      {isBayExpanded ? (
                        <NandHierarchy3DCutawaySvg
                          nand={bay.nand}
                          x={-bay.width * 0.5}
                          y={-bay.height * 0.5}
                          width={bay.width}
                          height={bay.height}
                          theme={theme}
                          selectedEntityId={selectedEntityId}
                          hoveredEntityId={hoveredEntityId}
                          activeEntityIds={rawActiveSet}
                          focusEntityId={resolvedFocusId}
                          mutatedEntityIds={rawMutatedSet}
                          onSelectEntity={handleSelectEntity}
                          onHoverEntity={setHoveredEntityId}
                        />
                      ) : (
                        <g
                          style={{ cursor: 'pointer' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleIsoZone(bay.nand.mediaRootId);
                          }}
                        >
                          <image
                            href={`${import.meta.env.BASE_URL}cad-sprites/nand-sim/nand-state-idle.png`}
                            x={-bay.width * 0.56}
                            y={-bay.height * 0.56}
                            width={bay.width * 1.12}
                            height={bay.height * 1.12}
                            preserveAspectRatio="xMidYMid meet"
                          />
                          <rect
                            x={-92}
                            y={bay.height * 0.42}
                            width={184}
                            height={22}
                            rx={11}
                            fill={btnBg}
                            stroke={btnBorder}
                            strokeWidth={1.2}
                          />
                          <text
                            x={0}
                            y={bay.height * 0.42 + 14.5}
                            textAnchor="middle"
                            fontSize={10}
                            fontWeight={700}
                            fontFamily="JetBrains Mono, monospace"
                            fill={btnInk}
                          >
                            3D NAND · Click Expand
                          </text>
                        </g>
                      )}
                      {/* Native SVG Expand / Fold toggle anchored cleanly above the top-right rim */}
                      <g
                        data-nand-expand-btn="true"
                        data-iso-ui="nand-expand-toggle"
                        role="button"
                        tabIndex={0}
                        aria-label={isBayExpanded ? 'Fold 3D NAND Array' : 'Expand 3D NAND Array'}
                        style={{ cursor: 'pointer' }}
                        transform={`translate(${(bay.width * 0.5 - 78).toFixed(1)}, ${(-bay.height * 0.5 - 24).toFixed(1)})`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleIsoZone(bay.nand.mediaRootId);
                        }}
                        onDoubleClick={(e) => e.stopPropagation()}
                      >
                        <rect
                          x={0}
                          y={0}
                          width={74}
                          height={20}
                          rx={10}
                          fill={btnBg}
                          stroke={btnBorder}
                          strokeWidth={1.1}
                        />
                        <text
                          x={37}
                          y={13.5}
                          textAnchor="middle"
                          fill={btnInk}
                          fontSize={9.5}
                          fontWeight={700}
                          fontFamily="Inter, system-ui, sans-serif"
                        >
                          {isBayExpanded ? 'Fold ▴' : 'Expand ▾'}
                        </text>
                      </g>
                    </g>
                  );
                })()}

                {/* Layer 3b: Cross-Plane Links & Protocol/Model Traces */}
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
                activeBoundaryPortId={boundaryPortPopover?.portId ?? null}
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
                onBoundaryPortClick={handleBoundaryPortClick}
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

            {/* Layer 4e: Selected-Block Off-Screen Link Stubs (labelled with destination location) */}
            {selectedOffscreenStubs.length > 0 && (
              <g data-iso-ui="selected-offscreen-stubs">
                {selectedOffscreenStubs.map((stub) => {
                  const stubFactor = lodLabelFactor(lodScale, 9.0, 1.48, 9.4);
                  const arrowChar =
                    stub.direction === 'bidirectional'
                      ? '↔'
                      : stub.direction === 'outbound'
                        ? '→'
                        : '←';
                  const titleStr = `${arrowChar} ${truncateText(stub.targetLabel, 17)}`;
                  const countStr = stub.busCount > 1 ? `×${stub.busCount}` : '';
                  const locStr = truncateText(stub.destinationLocation, 24);
                  const countW = countStr ? Math.max(19, countStr.length * 5.2 + 7) : 0;
                  const topLineW = Math.ceil(titleStr.length * 5.65) + 18 + countW;
                  const locLineW = Math.ceil(locStr.length * 4.95) + 16;
                  const pillW = Math.min(182, Math.max(106, topLineW, locLineW));
                  const pillH = 27;
                  const localX = stub.side === 'left' ? -pillW : 0;
                  const isDark = theme === 'dark';
                  const midX = (stub.originIso.x + stub.pillAnchorIso.x) * 0.5;
                  const pathD = `M ${stub.originIso.x.toFixed(1)} ${stub.originIso.y.toFixed(1)} L ${midX.toFixed(1)} ${stub.originIso.y.toFixed(1)} L ${midX.toFixed(1)} ${stub.pillAnchorIso.y.toFixed(1)} L ${stub.pillAnchorIso.x.toFixed(1)} ${stub.pillAnchorIso.y.toFixed(1)}`;

                  return (
                    <g
                      key={stub.id}
                      data-iso-ui="offscreen-link-stub"
                      data-stub-target={stub.targetEntityId}
                    >
                      <path
                        d={pathD}
                        fill="none"
                        stroke={stub.color}
                        strokeWidth={1.75}
                        strokeDasharray={stub.dashArray ?? '5 3'}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pointerEvents="none"
                      />
                      <circle
                        cx={stub.originIso.x}
                        cy={stub.originIso.y}
                        r={3}
                        fill={stub.color}
                        stroke={isDark ? '#0F172A' : '#FFFFFF'}
                        strokeWidth={1.2}
                        pointerEvents="none"
                      />
                      <g
                        role="button"
                        tabIndex={0}
                        aria-label={`Off-screen link to ${stub.targetLabel} (${stub.destinationLocation}) — click to jump`}
                        transform={`${getCadCounterTransform(stub.pillAnchorIso.x, stub.pillAnchorIso.y, activeViewPreset)} scale(${stubFactor.toFixed(3)}) translate(${localX.toFixed(1)}, ${(-pillH * 0.5).toFixed(1)})`}
                        style={{ cursor: 'pointer' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleLocatePacket(stub.targetEntityId);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            handleLocatePacket(stub.targetEntityId);
                          }
                        }}
                      >
                        <title>{`Jump to ${stub.targetLabel} (${stub.destinationLocation}) — ${stub.busCount} ${stub.busCount === 1 ? 'link' : 'links'}`}</title>
                        <rect
                          x={0}
                          y={0}
                          width={pillW}
                          height={pillH}
                          rx={7}
                          fill={isDark ? 'rgba(15, 23, 42, 0.96)' : 'rgba(255, 255, 255, 0.98)'}
                          stroke={stub.color}
                          strokeWidth={1.45}
                          strokeDasharray="4 2"
                          style={{
                            filter: isDark
                              ? 'drop-shadow(0 3px 8px rgba(2, 6, 23, 0.65))'
                              : 'drop-shadow(0 3px 8px rgba(15, 23, 42, 0.14))',
                          }}
                        />
                        <circle cx={7.5} cy={9.5} r={2.6} fill={stub.color} />
                        <text
                          x={13.5}
                          y={12.0}
                          fill={isDark ? '#F8FAFC' : '#0F172A'}
                          fontSize={8.4}
                          fontWeight={700}
                          fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
                        >
                          {titleStr}
                        </text>
                        {countStr && (
                          <g transform={`translate(${pillW - countW - 3.5}, 3.6)`}>
                            <rect
                              x={0}
                              y={0}
                              width={countW}
                              height={10.8}
                              rx={5.4}
                              fill={stub.color}
                            />
                            <text
                              x={countW * 0.5}
                              y={8.0}
                              textAnchor="middle"
                              fill="#FFFFFF"
                              fontSize={7.2}
                              fontWeight={800}
                              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                            >
                              {countStr}
                            </text>
                          </g>
                        )}
                        <text
                          x={7.5}
                          y={22.2}
                          fill={isDark ? '#94A3B8' : '#475569'}
                          fontSize={7.2}
                          fontWeight={600}
                          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                        >
                          {locStr}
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
          location={hoveredNodeLocation}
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
          graphIndex={graphIndex}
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

      {/* Interactive Boundary Port Bus Picker Popover (click a consolidated external port on a drilled board) */}
      {activeBoundaryPort && boundaryPortPopover && (
        <IsoBoundaryPortPopover
          port={activeBoundaryPort}
          graphIndex={graphIndex}
          internalSubtreeIds={drilledChassisSubtreeIds}
          selectedLinkId={selectedLinkId}
          anchor={boundaryPortPopover.anchor}
          viewport={viewport}
          theme={theme}
          onNavigateToEntity={handleLocatePacket}
          onSelectBus={handleSelectLink}
          onClose={() => setBoundaryPortPopover(null)}
        />
      )}

      {/* Top HUD Bar: Calm Minimal Unified Schematic Strip (Fold/Expand · Jump ▾ · Signals ▾ + Setup Pill) */}
      <div
        className="pointer-events-none absolute top-3 right-3 z-20 flex items-start transition-[left] duration-200"
        style={{ left: effectiveLeftPanelWidth + 12 }}
      >
        <IsoLevelBar
          entities={layoutEntities}
          buses={layoutBuses}
          flows={flows}
          zoomEntityId={effectiveZoomEntityId}
          selectedEntityId={selectedEntityId}
          layoutMode={activeLayoutMode}
          effectiveMode={effectiveMode}
          activeFlow={activeFlow}
          activeStep={activeStep}
          activeStepDisplayNumber={activeStepDisplayNumber}
          totalVisibleSteps={totalVisibleSteps}
          visibleFocusContainerId={visibleFocusId}
          stepSpanItems={stepSpanItems}
          showStepSpansChip={showStepSpansChip}
          showReturnToStep={showReturnToStep}
          hasAnyExpandedZone={hasAnyExpandedZone}
          onExpandAllZones={handleExpandAllZones}
          onCollapseAllZones={handleCollapseAllZones}
          focusRegions={focusRegions}
          activeFocusRegionId={activeFocusRegionId}
          onFocusRegion={handleFocusRegion}
          enabledChannelKinds={enabledChannelKinds}
          onToggleChannelKind={handleToggleChannelKind}
          showSpecGovernanceLinks={activeShowSpecGovernanceLinks}
          onToggleSpecGovernanceLinks={() =>
            handleSetShowSpecGovernanceLinks(!activeShowSpecGovernanceLinks)
          }
          canvasPerspective={canvasPerspective}
          onCanvasPerspectiveChange={handleSetCanvasPerspective}
          wireFocusMode={wireFocusMode}
          onWireFocusModeChange={setWireFocusMode}
          showLegend={activeLegendOpen}
          onToggleLegend={() => applyLegendOpen(!activeLegendOpen, true)}
          explodeFactor={activeExplodeFactor}
          onExplodeFactorChange={(f) =>
            onExplodeFactorChange ? onExplodeFactorChange(f) : setLocalExplode(f)
          }
          xrayMode={activeXrayMode}
          onXrayModeChange={(v) => (onXrayModeChange ? onXrayModeChange(v) : setLocalXray(v))}
          showCalloutLabels={activeShowCalloutLabels}
          onShowCalloutLabelsChange={(v) =>
            onShowCalloutLabelsChange ? onShowCalloutLabelsChange(v) : setLocalCallouts(v)
          }
          showCadSprites={activeShowCadSprites}
          onShowCadSpritesChange={(v) =>
            onShowCadSpritesChange ? onShowCadSpritesChange(v) : setLocalShowCadSprites(v)
          }
          showSpecDots={activeShowSpecDots}
          onShowSpecDotsChange={(v) =>
            onSetShowSpecDots ? onSetShowSpecDots(v) : setLocalShowSpecDots(v)
          }
          livePacketsActive={activeLivePackets}
          onLivePacketsActiveChange={(v) =>
            onLivePacketsActiveChange ? onLivePacketsActiveChange(v) : setLocalLivePackets(v)
          }
          stackProfile={stackProfile}
          stackDisplayMode={effectiveStackDisplayMode}
          leftPanelWidth={effectiveLeftPanelWidth}
          onOpenStackBuilder={onOpenStackBuilder}
          onOpenStackModal={onOpenStackModal}
          onOpenSetupGate={onOpenSetupGate}
          onSetStackDisplayMode={onSetStackDisplayMode}
          theme={theme}
          onSelectLevel={handleSelectLevel}
          onZoomOut={onZoomOut}
          onNavigateToEntity={handleNavigateToEntity}
          onSelectEntity={handleSelectEntity}
          onFocusEntity={handleQuickFocusEntity}
          onStartFlow={onStartFlow}
          onLocatePacket={handleLocatePacket}
          onJumpToStepEntity={handleJumpToStepEntity}
          onReturnToStep={handleReturnToStep}
        />
      </div>

      {/* Floating Click-to-Trace Status Bar (Wire end-to-end trace or Block I/O trace + 1-click 2D/3D switch) */}
      {!activeFlow &&
        !compareHighlight &&
        (traceHighlight.mode === 'wire' || traceHighlight.mode === 'trace') && (() => {
          const tracedBus =
            traceHighlight.focusBusId
              ? layoutBuses.find((b) => b.id === traceHighlight.focusBusId) ??
                layout?.edges.find(
                  (e) =>
                    e.id === traceHighlight.focusBusId ||
                    e.busIds.includes(traceHighlight.focusBusId!),
                )?.bus ??
                null
              : null;
          const tracedEntity =
            traceHighlight.focusEntityId
              ? entityById.get(traceHighlight.focusEntityId) ?? null
              : null;
          const fromEnt = tracedBus ? entityById.get(tracedBus.fromEntityId) ?? null : null;
          const toEnt = tracedBus ? entityById.get(tracedBus.toEntityId) ?? null : null;
          const hopCount = layout
            ? layout.edges.filter(
                (e) =>
                  traceHighlight.litBusIds.has(e.id) ||
                  e.busIds.some((bid) => traceHighlight.litBusIds.has(bid)),
              ).length
            : 0;
          return (
            <div
              data-iso-ui="trace-banner"
              data-trace-mode={traceHighlight.mode}
              className="pointer-events-auto absolute top-[54px] left-1/2 z-30 flex max-w-[min(90%,640px)] -translate-x-1/2 items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] shadow-lg backdrop-blur-md"
              style={{
                backgroundColor: palette.pillBg,
                borderColor: theme === 'dark' ? 'rgba(56, 189, 248, 0.45)' : 'rgba(2, 132, 199, 0.35)',
                color: palette.text,
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <span
                className="inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold uppercase tracking-wider text-white"
                style={{
                  backgroundColor: traceHighlight.mode === 'wire' ? '#0284C7' : '#0D9488',
                }}
              >
                {traceHighlight.mode === 'wire' ? 'Path Trace' : 'I/O Trace'}
              </span>
              {traceHighlight.mode === 'wire' && tracedBus ? (
                <span className="min-w-0 truncate font-medium">
                  <span className="font-semibold">
                    {fromEnt?.shortLabel || fromEnt?.name || tracedBus.fromEntityId}
                  </span>
                  <span className="mx-1 opacity-60">→</span>
                  <span className="font-semibold">
                    {toEnt?.shortLabel || toEnt?.name || tracedBus.toEntityId}
                  </span>
                  <span className="mx-1.5 opacity-45">·</span>
                  <span>{tracedBus.label}</span>
                  {tracedBus.interconnectType && (
                    <span className="ml-1.5 font-mono text-[10px] opacity-70">
                      ({tracedBus.interconnectType})
                    </span>
                  )}
                </span>
              ) : tracedEntity ? (
                <span className="min-w-0 truncate font-medium">
                  <span className="font-semibold">{tracedEntity.shortLabel || tracedEntity.name}</span>
                  <span className="mx-1.5 opacity-45">·</span>
                  <span className="font-mono text-[10px] opacity-80">
                    {hopCount} connected {hopCount === 1 ? 'link' : 'links'}
                  </span>
                </span>
              ) : null}
              {traceHighlight.mode === 'wire' && hopCount > 1 && (
                <span className="shrink-0 rounded-full bg-sky-500/15 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-sky-700 dark:text-sky-300">
                  {hopCount} hops
                </span>
              )}
              <button
                type="button"
                data-iso-ui="trace-2d-toggle"
                onClick={() => {
                  const nextPreset: CadViewPreset =
                    activeViewPreset === 'top-down' ? 'isometric' : 'top-down';
                  if (onCadViewPresetChange) onCadViewPresetChange(nextPreset);
                  else setLocalViewPreset(nextPreset);
                }}
                className="shrink-0 cursor-pointer rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold transition hover:opacity-90"
                style={{
                  borderColor: theme === 'dark' ? '#334155' : '#CBD5E1',
                  backgroundColor:
                    activeViewPreset === 'top-down'
                      ? theme === 'dark'
                        ? 'rgba(56, 189, 248, 0.22)'
                        : '#E0F2FE'
                      : 'transparent',
                }}
              >
                {activeViewPreset === 'top-down' ? '3D View' : '2D Trace'}
              </button>
              <button
                type="button"
                data-iso-ui="trace-clear"
                onClick={() => {
                  onSelectLink?.(null);
                  onSelectEntity?.(null);
                  onClearTraceAndLens?.();
                }}
                className="shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold opacity-70 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
              >
                Clear
              </button>
            </div>
          );
        })()}

      {/* Left HUD Corner: Rendered ONLY when Wire Legend (toggled in Signals ▾) or Impact Compare is active */}
      {(activeLegendOpen || Boolean(compareHighlight)) && (
        <div
          data-iso-ui="left-rail"
          className={`pointer-events-none absolute z-20 flex flex-col items-start gap-1.5 overflow-y-auto pr-0.5 transition-[top,left] duration-200 ${
            hasSecondTopHudRow
              ? 'top-[96px] max-h-[calc(100%-152px)]'
              : 'top-[54px] max-h-[calc(100%-110px)]'
          }`}
          style={{ left: effectiveLeftPanelWidth + 12 }}
        >
          {activeLegendOpen && (
            <IsoLegend
              theme={theme}
              isOpen={activeLegendOpen}
              onOpenChange={(open) => applyLegendOpen(open, true)}
              showSpecLayers={activeShowSpecGovernanceLinks}
              onToggleSpecLayers={() =>
                handleSetShowSpecGovernanceLinks(!activeShowSpecGovernanceLinks)
              }
            />
          )}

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
      )}

      {/* Floating Hover Readout Pill (single-line status bar neatly above bottom preset bar) */}
      {!isDragging && (hoveredNode || hoveredReadoutBus) && (
        <div
          data-iso-ui="hover-readout-pill"
          className="pointer-events-none absolute bottom-[62px] z-20 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] shadow-lg backdrop-blur-md transition-[left] duration-200"
          style={{
            left:
              effectiveLeftPanelWidth > 0
                ? `${Math.round(effectiveLeftPanelWidth + visibleCanvasWidth * 0.5)}px`
                : '50%',
            maxWidth:
              effectiveLeftPanelWidth > 0
                ? `${Math.max(200, visibleCanvasWidth - 24)}px`
                : 'calc(100% - 32px)',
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
              const isHoveredBypassed = Boolean(
                isStackDimMode && stackProfile?.bypassedEntityIds.has(ent.id),
              );
              const hoveredBypassReason = isHoveredBypassed
                ? (stackProfile?.bypassReasonByEntityId[ent.id] ??
                  'Bypassed in the current stack configuration')
                : null;
              return (
                <>
                  {isHoveredBypassed ? (
                    <span
                      data-bypassed-readout="true"
                      className="inline-flex shrink-0 items-center rounded-md bg-amber-600 px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold uppercase tracking-wider text-white"
                    >
                      BYPASSED
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-block h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: accent }}
                    />
                  )}
                  <span className="max-w-[180px] truncate font-semibold sm:max-w-[230px]">
                    {ent.name}
                  </span>
                  {hoveredBypassReason ? (
                    <span
                      className="max-w-[340px] truncate text-[10.5px] font-medium text-amber-700 dark:text-amber-300 md:max-w-[460px]"
                      title={hoveredBypassReason}
                    >
                      · {hoveredBypassReason}
                    </span>
                  ) : (
                    <>
                      {hoveredNodeLocation?.parentBreadcrumb && (
                        <span
                          className="hidden max-w-[200px] shrink-0 truncate font-mono text-[9.5px] md:inline"
                          style={{ color: palette.mutedText }}
                        >
                          {hoveredNodeLocation.parentBreadcrumb}
                        </span>
                      )}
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
                        {hoveredNode.isFolded
                          ? 'Click: inspect · Expand ▾ to unfold in-place'
                          : isDrillable
                            ? 'Click: trace I/O & inspect'
                            : 'Click: trace I/O & inspect'}
                      </span>
                    </>
                  )}
                </>
              );
            })()
          ) : hoveredReadoutBus ? (
            (() => {
              const fam = resolveWireStyleFamily(hoveredReadoutBus, theme);
              const bw = hoveredReadoutBus.bandwidth ?? hoveredReadoutBus.lanesOrWidth;
              const isBusBypassed = Boolean(
                isStackDimMode && stackProfile?.bypassedBusIds.has(hoveredReadoutBus.id),
              );
              return (
                <>
                  {isBusBypassed ? (
                    <span
                      data-bypassed-readout="true"
                      className="inline-flex shrink-0 items-center rounded-md bg-amber-600 px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold uppercase tracking-wider text-white"
                    >
                      BYPASSED
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-block h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: fam.color }}
                    />
                  )}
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
                    · {isBusBypassed ? 'Bypassed in active stack · Click: inspect bus' : 'Click: inspect bus'}
                  </span>
                </>
              );
            })()
          ) : null}
        </div>
      )}

      {/* Corner minimap (shown automatically when zoomed in on wide desktop when Legend and Synced Deck are closed) */}
      {!isLayouting &&
        !activeLegendOpen &&
        !(hasDockedSyncedDeck && syncedDeckOpen) &&
        isMinimapVisible &&
        visibleCanvasWidth >= 720 &&
        layout &&
        (layout.zones.length > 0 || layout.blocks.length > 0) && (
          <div
            className="pointer-events-none absolute inset-y-0 right-0 z-10 transition-[left] duration-200"
            style={{ left: effectiveLeftPanelWidth }}
          >
            <IsoMinimap
              layout={layout}
              camera={camera}
              viewport={viewport}
              theme={theme}
              selectedEntityId={selectedEntityId}
              activeEntityIds={visibleActiveEntitySet}
              onNavigate={handleMinimapNavigate}
            />
          </div>
        )}

      {/* Makeover B Lower Deck: Synchronized 2D Software, Queues & Spec Drawer aligned under the 3D Hardware Bench */}
      {canvasPerspective === 'physical' && (
        <SyncedStackDeck
          entities={entities}
          buses={buses}
          activePlanes={activePlanes}
          stackProfile={stackProfile}
          stackDisplayMode={effectiveStackDisplayMode}
          selectedEntityId={selectedEntityId ?? null}
          hoveredCanvasEntityId={hoveredEntityId}
          activeStep={activeStep}
          mutatedEntityIds={resolvedMutatedIds}
          leftPanelWidth={effectiveLeftPanelWidth}
          isOpen={syncedDeckOpen}
          onToggleOpen={() => {
            setSyncedDeckOpen((prev) => {
              const next = !prev;
              pendingRefitAfterCollapseRef.current = true;
              return next;
            });
          }}
          theme={theme}
          onSelectEntity={(id) => handleSelectEntity(id)}
          onHoverDeckEntity={(id, anchors) => {
            setDeckHoverEntityId(id);
            setDeckHoverAnchorIds(anchors);
          }}
          onOpenFtlLab={onOpenFtlLab}
        />
      )}

      {/* Single Clean Bottom-Right View & Zoom Pill (`3D | Top-Down | - % + | Fit | Reset View`) */}
      <div
        data-iso-ui="cad-view-presets"
        className="pointer-events-auto absolute right-3 bottom-3 z-20 flex items-center gap-0.5 rounded-xl border p-1 shadow-[0_10px_28px_-8px_rgba(15,23,42,0.2)] backdrop-blur-md sm:right-4 sm:bottom-3.5 sm:gap-1"
        style={{
          maxWidth:
            effectiveLeftPanelWidth > 0
              ? `${Math.max(220, visibleCanvasWidth - 20)}px`
              : 'calc(100% - 20px)',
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
            { id: 'isometric', label: '3D', title: 'Isometric 3D View' },
            { id: 'top-down', label: 'Top-Down', shortLabel: 'Top', title: 'Top-Down 2D Blueprint View' },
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
              className={`whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition-all sm:px-2.5 ${
                isActive
                  ? 'bg-[#0284C7] text-white shadow-sm'
                  : theme === 'dark'
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
              }`}
            >
              {'shortLabel' in preset ? (
                <>
                  <span className="sm:hidden">{preset.shortLabel}</span>
                  <span className="hidden sm:inline">{preset.label}</span>
                </>
              ) : (
                preset.label
              )}
            </button>
          );
        })}

        <div
          className="mx-0.5 hidden h-4 w-px shrink-0 sm:block"
          style={{ backgroundColor: theme === 'dark' ? '#334155' : '#E2E8F0' }}
        />

        <div data-iso-ui="camera-controls" className="hidden items-center gap-0.5 sm:flex">
          <button
            type="button"
            title="Zoom out"
            onClick={() => handleZoomBy(0.8)}
            className="rounded-lg p-1 transition hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Minus size={14} />
          </button>
          <span className="min-w-[40px] text-center font-mono text-[11px] font-medium tabular-nums">
            {zoomPercent}%
          </span>
          <button
            type="button"
            title="Zoom in"
            onClick={() => handleZoomBy(1.25)}
            className="rounded-lg p-1 transition hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Plus size={14} />
          </button>
        </div>

        <div
          className="mx-0.5 h-4 w-px shrink-0"
          style={{ backgroundColor: theme === 'dark' ? '#334155' : '#E2E8F0' }}
        />

        <button
          type="button"
          title="Fit Sheet (0)"
          onClick={handleFitToView}
          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition-all ${
            theme === 'dark'
              ? 'text-slate-300 hover:bg-white/10 hover:text-white'
              : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
          }`}
        >
          <Maximize2 size={13} className="shrink-0" />
          <span className="hidden sm:inline">Fit</span>
        </button>

        <button
          type="button"
          data-reset-view-button="true"
          data-iso-ui="reset-view"
          title="Reset View (R)"
          onClick={handleResetCamera}
          className={`whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition-all sm:px-2.5 ${
            theme === 'dark'
              ? 'text-slate-200 hover:bg-white/10 hover:text-white'
              : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900'
          }`}
        >
          Reset View
        </button>
      </div>

      {/* Layout computing / empty state overlay */}
      {isLayouting && (
        <div
          data-iso-ui="loading"
          className="pointer-events-none absolute bottom-4 rounded-lg border px-2.5 py-1 font-mono text-[11px] shadow-sm backdrop-blur-sm transition-[left] duration-200"
          style={{
            left: effectiveLeftPanelWidth + 16,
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
