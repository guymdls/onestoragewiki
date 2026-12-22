import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Crosshair,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Workflow,
} from 'lucide-react';
import {
  buildRoundedOrthogonalPath,
  computeFlowPathLayout,
  type FlowPathLayoutBounds,
  type FlowPathLayoutResult,
  type FlowPathNodeLayout,
  type FlowPathOrientation,
} from '../../layout/flowPathLayout';
import {
  analyzeStepPath,
  buildAtlasGraphIndex,
  type HopEdge,
  type StepPathAnalysis,
} from '../../lib/flowPath';
import type { BusLink, Entity, Flow, FlowStep } from '../../schema/atlas';
import { resolveActiveStepNumbering } from '../../store/atlasStore';
import { ENTITY_TYPE_BADGE_STYLES } from '../iso/IsoBlock';
import { IsoLegend } from '../iso/IsoLegend';
import {
  CANVAS_PALETTE,
  INTERCONNECT_MEDIUM_LABELS,
  WIRE_STYLE_FAMILIES,
  getWireStyleFamilyForTheme,
  hexToRgba,
  resolveBusMedium,
  resolveWireStyleFamily,
  samplePointAlongPolyline,
  truncateText,
  type IsoPoint,
  type Rect2D,
} from '../iso/isoMath';
import { IsoSvgDefs } from '../iso/isoShaders';
import {
  FlowAnchorTether,
  FlowMissingHopConnector,
  FlowPathEdge,
  type FlowEdgeStepRole,
} from './FlowPathEdge';
import { FlowPathNode, type FlowNodeStepRole } from './FlowPathNode';

export interface FlowPathCanvasProps {
  entities: Entity[];
  buses: BusLink[];
  flow: Flow;
  activeStep: FlowStep | null;
  stepIndex: number;
  triggerPath: string | null;
  paramValues: Record<string, string | boolean>;
  selectedEntityId: string | null;
  selectedLinkId: string | null;
  mutatedEntityIds: string[];
  theme: 'light' | 'dark';
  livePacketsActive?: boolean;
  showLegend: boolean;
  flowAutoFramePaused: boolean;
  recenterFlowNonce: number;
  fitAllNonce: number;
  zoomToFocusNonce: number;
  onSetShowLegend: (show: boolean) => void;
  onSelectEntity: (entityId: string | null) => void;
  onSelectLink: (linkId: string | null) => void;
  onShowInMap: (entityId: string) => void;
  onManualPanPause: () => void;
  onResetCadView: () => void;
}

interface CameraState {
  x: number;
  y: number;
  scale: number;
}

interface HopRenderItem {
  key: string;
  hop: HopEdge;
  hopNumber: number;
  color: string;
  orientedPoints: IsoPoint[];
  orientedPath: string;
  badgePoint: IsoPoint;
}

/**
 * Build ordered hop render items (with collision-free badge placements) for any
 * layout + step analysis pair so both rendering and camera framing include exact
 * hop badge bounding boxes.
 */
function buildOrderedHopItemsForLayout(
  res: FlowPathLayoutResult,
  stepAnalysis: StepPathAnalysis | null,
  theme: 'light' | 'dark',
): HopRenderItem[] {
  if (!stepAnalysis) return [];
  const raw: Array<{
    key: string;
    hop: HopEdge;
    hopNumber: number;
    color: string;
    orientedPoints: IsoPoint[];
    orientedPath: string;
  }> = [];

  for (const hop of stepAnalysis.orderedHops) {
    const edgeLayout = res.edgesById[hop.linkId];
    if (!edgeLayout || edgeLayout.points.length < 2) continue;
    const orientedPoints = hop.reversed
      ? [...edgeLayout.points].reverse()
      : edgeLayout.points;
    const orientedPath = buildRoundedOrthogonalPath(orientedPoints, 7);
    const fam = resolveWireStyleFamily(hop.bus, theme);
    raw.push({
      key: `${hop.linkId}::${hop.hopIndex}`,
      hop,
      hopNumber: hop.hopIndex + 1,
      color: fam.color,
      orientedPoints,
      orientedPath,
    });
  }

  return placeHopBadgesWithoutOverlap(raw, res.nodes);
}

function clampTooltipPos(
  anchor: { x: number; y: number },
  viewport: { width: number; height: number },
  boxW: number,
  boxH: number,
): { left: number; top: number } {
  const margin = 12;
  const safeTop = 12;
  const safeBottom = 16;
  let left = anchor.x + 14;
  if (left + boxW > viewport.width - margin) {
    left = anchor.x - boxW - 14;
  }
  left = Math.max(margin, Math.min(viewport.width - boxW - margin, left));
  const maxBottom = Math.max(safeTop + 60, viewport.height - safeBottom);
  let top = anchor.y + 14;
  if (top + boxH > maxBottom) {
    top = anchor.y - boxH - 14;
  }
  top = Math.max(safeTop, Math.min(Math.max(safeTop, maxBottom - boxH), top));
  return { left, top };
}

function rectContainsPointWithPad(r: Rect2D, pt: IsoPoint, pad: number): boolean {
  return (
    pt.x >= r.x - pad &&
    pt.x <= r.x + r.width + pad &&
    pt.y >= r.y - pad &&
    pt.y <= r.y + r.height + pad
  );
}

/**
 * Compute collision-free circular hop badge positions along active hop polylines,
 * ensuring zero overlap with any node card and zero overlap between sibling hop badges.
 */
function placeHopBadgesWithoutOverlap(
  rawHops: Array<{
    key: string;
    hop: HopEdge;
    hopNumber: number;
    color: string;
    orientedPoints: IsoPoint[];
    orientedPath: string;
  }>,
  nodes: FlowPathNodeLayout[],
): HopRenderItem[] {
  const placed: Array<{ x: number; y: number }> = [];
  const badgeR = 11.4;
  const minBadgeSep = 26;
  const nodePad = badgeR + 4.5;

  const scoreCandidate = (pt: IsoPoint): number => {
    let cost = 0;
    for (const n of nodes) {
      if (rectContainsPointWithPad(n.rect, pt, nodePad)) {
        const cx = n.rect.x + n.rect.width * 0.5;
        const cy = n.rect.y + n.rect.height * 0.5;
        const penX = n.rect.width * 0.5 + nodePad - Math.abs(pt.x - cx);
        const penY = n.rect.height * 0.5 + nodePad - Math.abs(pt.y - cy);
        cost += 200 + Math.min(penX, penY) * 10;
      }
    }
    for (const p of placed) {
      const d = Math.hypot(pt.x - p.x, pt.y - p.y);
      if (d < minBadgeSep) {
        cost += 120 + (minBadgeSep - d) * 14;
      }
    }
    return cost;
  };

  return rawHops.map((item) => {
    const pts = item.orientedPoints;
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }

    const fracs = [0.5, 0.35, 0.65, 0.25, 0.75, 0.42, 0.58, 0.18, 0.82];
    let bestPt: IsoPoint =
      samplePointAlongPolyline(pts, true, totalLen * 0.5, 0.12, 0.88) ??
      pts[Math.floor(pts.length * 0.5)] ?? { x: 0, y: 0 };
    let bestCost = Number.POSITIVE_INFINITY;

    for (let fi = 0; fi < fracs.length; fi++) {
      const f = fracs[fi];
      const cand = samplePointAlongPolyline(pts, true, totalLen * f, 0.1, 0.9);
      if (!cand) continue;
      const cost = scoreCandidate(cand) + fi * 1.5;
      if (cost < bestCost) {
        bestCost = cost;
        bestPt = cand;
      }
      if (cost < 0.01) break;
    }

    // If all on-polyline points sit close to a node or sibling badge, probe small orthogonal offsets
    if (bestCost > 10) {
      const offsets: Array<[number, number]> = [
        [0, -14],
        [0, 14],
        [-14, 0],
        [14, 0],
        [0, -22],
        [0, 22],
        [-22, 0],
        [22, 0],
      ];
      for (const [ox, oy] of offsets) {
        const cand = { x: bestPt.x + ox, y: bestPt.y + oy };
        const cost = scoreCandidate(cand) + 6;
        if (cost < bestCost) {
          bestCost = cost;
          bestPt = cand;
        }
      }
    }

    let finalPt = { ...bestPt };
    for (let iter = 0; iter < 12; iter++) {
      let pushed = false;
      for (const p of placed) {
        const dx = finalPt.x - p.x;
        const dy = finalPt.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < minBadgeSep) {
          const safeD = d < 0.1 ? 1 : d;
          const ux = d < 0.1 ? 0 : dx / safeD;
          const uy = d < 0.1 ? -1 : dy / safeD;
          finalPt.x += ux * (minBadgeSep - d + 2);
          finalPt.y += uy * (minBadgeSep - d + 2);
          pushed = true;
        }
      }
      // Guarantee sibling push-apart never pushes a badge back onto a node card
      for (const n of nodes) {
        if (rectContainsPointWithPad(n.rect, finalPt, nodePad)) {
          const leftDist = Math.abs(finalPt.x - (n.rect.x - nodePad));
          const rightDist = Math.abs(n.rect.x + n.rect.width + nodePad - finalPt.x);
          const topDist = Math.abs(finalPt.y - (n.rect.y - nodePad));
          const bottomDist = Math.abs(n.rect.y + n.rect.height + nodePad - finalPt.y);
          const m = Math.min(leftDist, rightDist, topDist, bottomDist);
          if (m === leftDist) finalPt.x = n.rect.x - nodePad - 1;
          else if (m === rightDist) finalPt.x = n.rect.x + n.rect.width + nodePad + 1;
          else if (m === topDist) finalPt.y = n.rect.y - nodePad - 1;
          else finalPt.y = n.rect.y + n.rect.height + nodePad + 1;
          pushed = true;
        }
      }
      if (!pushed) break;
    }

    placed.push(finalPt);
    return {
      ...item,
      badgePoint: finalPt,
    };
  });
}

export const FlowPathCanvas: React.FC<FlowPathCanvasProps> = ({
  entities,
  buses,
  flow,
  activeStep,
  stepIndex,
  triggerPath,
  paramValues,
  selectedEntityId,
  selectedLinkId,
  mutatedEntityIds,
  theme,
  livePacketsActive = true,
  showLegend,
  flowAutoFramePaused,
  recenterFlowNonce,
  fitAllNonce,
  zoomToFocusNonce,
  onSetShowLegend,
  onSelectEntity,
  onSelectLink,
  onShowInMap,
  onManualPanPause,
  onResetCadView,
}) => {
  const gridPatternId = useId().replace(/:/g, '-');
  const svgWrapRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 960,
    height: 620,
  });

  const isDark = theme === 'dark';
  const palette = CANVAS_PALETTE[theme];
  const orientation: FlowPathOrientation =
    viewport.width < 768 ? 'vertical' : 'horizontal';

  const [layout, setLayout] = useState<FlowPathLayoutResult | null>(null);
  const [isLayouting, setIsLayouting] = useState(true);
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  // Legend stays collapsed by default in Flow Path View; toggles cleanly via top ribbon pill or `L`
  const [legendExpanded, setLegendExpanded] = useState(false);
  const prevShowLegendRef = useRef<boolean>(showLegend);
  useEffect(() => {
    if (prevShowLegendRef.current !== showLegend) {
      prevShowLegendRef.current = showLegend;
      setLegendExpanded(showLegend);
    }
  }, [showLegend]);

  const handleLegendToggle = useCallback(
    (open: boolean) => {
      setLegendExpanded(open);
      onSetShowLegend(open);
    },
    [onSetShowLegend],
  );

  const [camera, setCamera] = useState<CameraState>({ x: 0, y: 0, scale: 0.9 });
  const cameraRef = useRef<CameraState>(camera);
  cameraRef.current = camera;
  const animFrameRef = useRef<number | null>(null);
  const lastLayoutKeyRef = useRef<string | null>(null);
  const lastTrackedStepKeyRef = useRef<string | null>(null);
  const flowAutoFramePausedRef = useRef<boolean>(flowAutoFramePaused);
  flowAutoFramePausedRef.current = flowAutoFramePaused;
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    camX: 0,
    camY: 0,
    moved: false,
  });

  // Measure SVG viewport container
  useEffect(() => {
    const el = svgWrapRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setViewport((prev) =>
          Math.abs(prev.width - r.width) > 1 || Math.abs(prev.height - r.height) > 1
            ? { width: r.width, height: r.height }
            : prev,
        );
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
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
    (target: CameraState, durationMs = 300) => {
      cancelAnimation();
      const start = cameraRef.current;
      const startTime = performance.now();
      const tick = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - rawT, 3);
        setCamera({
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
          scale: start.scale + (target.scale - start.scale) * eased,
        });
        if (rawT < 1) {
          animFrameRef.current = requestAnimationFrame(tick);
        } else {
          animFrameRef.current = null;
        }
      };
      animFrameRef.current = requestAnimationFrame(tick);
    },
    [cancelAnimation],
  );

  useEffect(() => () => cancelAnimation(), [cancelAnimation]);

  // All HUD controls live outside the SVG wrap (top ribbon + sticky lane headers), so full SVG area is unobstructed!
  // Enforce >= 26px inner viewport padding on desktop so active cards & hop badges never graze the edges.
  const getSafeInsets = useCallback(() => {
    const isNarrow = viewport.width < 768;
    const left = legendExpanded && !isNarrow ? 232 : isNarrow ? 12 : 26;
    const right = isNarrow ? 12 : 26;
    const top = isNarrow ? 14 : 26;
    const bottom = isNarrow ? 16 : 26;
    return {
      left,
      right,
      top,
      bottom,
      availW: Math.max(180, viewport.width - left - right),
      availH: Math.max(160, viewport.height - top - bottom),
    };
  }, [viewport.width, viewport.height, legendExpanded]);

  const computeFitBoundsCamera = useCallback(
    (bounds: FlowPathLayoutBounds, maxScale = 1.12): CameraState => {
      const { left, top, availW, availH } = getSafeInsets();
      const fitScale = Math.min(availW / bounds.width, availH / bounds.height);
      const minScale = orientation === 'vertical' ? 0.3 : 0.22;
      const scale = Math.max(minScale, Math.min(maxScale, fitScale));
      const cx = bounds.minX + bounds.width * 0.5;
      const cy = bounds.minY + bounds.height * 0.5;
      return {
        x: left + availW * 0.5 - cx * scale,
        y: top + availH * 0.5 - cy * scale,
        scale,
      };
    },
    [getSafeInsets, orientation],
  );

  const computeFitCameraRef = useRef(computeFitBoundsCamera);
  computeFitCameraRef.current = computeFitBoundsCamera;

  const computeStepReadableCameraRef = useRef<
    ((res: FlowPathLayoutResult) => CameraState) | null
  >(null);

  const graphIndex = useMemo(
    () => buildAtlasGraphIndex({ entities, buses }),
    [entities, buses],
  );

  const paramSignature = useMemo(
    () =>
      Object.entries(paramValues)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${String(v)}`)
        .join('&'),
    [paramValues],
  );

  const stepNumbering = useMemo(
    () => resolveActiveStepNumbering(flow, stepIndex, triggerPath, paramValues),
    [flow, stepIndex, triggerPath, paramValues],
  );
  const offPathStepForLayout = stepNumbering.isOnPath ? null : activeStep;

  // Run async ELK layered swimlane layout ONLY when flow / triggerPath / params / orientation change
  useEffect(() => {
    let cancelled = false;
    setIsLayouting(true);

    computeFlowPathLayout({
      entities,
      buses,
      flow,
      triggerPath,
      paramValues,
      currentStep: offPathStepForLayout,
      orientation,
      graphIndex,
    })
      .then((res) => {
        if (cancelled) return;
        setLayout(res);
        setIsLayouting(false);

        const layoutKey = `${flow.id}::${triggerPath ?? '*'}::${paramSignature}::${orientation}::${offPathStepForLayout?.id ?? ''}`;
        if (lastLayoutKeyRef.current !== layoutKey) {
          lastLayoutKeyRef.current = layoutKey;
          // Leave lastTrackedStepKeyRef cleared so if ResizeObserver refines viewport right after mount,
          // the tracking effect guarantees exact fit; set initial camera immediately for frame-0 sharpness!
          lastTrackedStepKeyRef.current = null;
          cancelAnimation();
          const initCam =
            computeStepReadableCameraRef.current?.(res) ??
            computeFitCameraRef.current(res.bounds);
          setCamera(initCam);
        }
      })
      .catch(() => {
        if (!cancelled) setIsLayouting(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    entities,
    buses,
    flow,
    triggerPath,
    paramSignature,
    orientation,
    offPathStepForLayout,
    graphIndex,
    cancelAnimation,
  ]);

  useEffect(() => {
    setHoveredEntityId(null);
    setHoveredEdgeId(null);
  }, [flow.id, activeStep?.id]);

  // Resolve current, previous, and next step analyses from flowPath.ts
  const {
    currentStepAnalysis,
    activeEntitySet,
    prevEntitySet,
    nextEntitySet,
    activeHopByLinkId,
    prevLinkSet,
    nextLinkSet,
    mutatedSet,
    orphanSet,
  } = useMemo(() => {
    let curAnalysis: StepPathAnalysis | null = null;
    if (activeStep) {
      curAnalysis =
        layout?.analysis.stepAnalyses.find((sa) => sa.stepId === activeStep.id) ??
        analyzeStepPath(graphIndex, flow, activeStep, { triggerPath, paramValues });
    }

    const pos = stepNumbering.visibleIndices.indexOf(stepIndex);
    const prevRawIdx = pos > 0 ? stepNumbering.visibleIndices[pos - 1] : -1;
    const nextRawIdx =
      pos >= 0 && pos < stepNumbering.visibleIndices.length - 1
        ? stepNumbering.visibleIndices[pos + 1]
        : -1;
    const prevStep = prevRawIdx >= 0 ? flow.steps[prevRawIdx] ?? null : null;
    const nextStep = nextRawIdx >= 0 ? flow.steps[nextRawIdx] ?? null : null;

    const actEntities = new Set<string>();
    const actHops = new Map<string, HopEdge>();
    if (activeStep) {
      actEntities.add(activeStep.focusEntityId);
      for (const id of activeStep.activeEntityIds) actEntities.add(id);
    }
    if (curAnalysis) {
      if (curAnalysis.initiatorEntityId) {
        actEntities.add(curAnalysis.initiatorEntityId);
      }
      for (const hop of curAnalysis.orderedHops) {
        actEntities.add(hop.fromEntityId);
        actEntities.add(hop.toEntityId);
        if (!actHops.has(hop.linkId)) {
          actHops.set(hop.linkId, hop);
        }
      }
    }

    const prevEntities = new Set<string>();
    const prevLinks = new Set<string>();
    if (prevStep) {
      prevEntities.add(prevStep.focusEntityId);
      for (const id of prevStep.activeEntityIds) prevEntities.add(id);
      for (const lid of prevStep.activeLinkIds) {
        prevLinks.add(lid);
        const bus = graphIndex.busById.get(lid);
        if (bus) {
          prevEntities.add(bus.fromEntityId);
          prevEntities.add(bus.toEntityId);
        }
      }
    }

    const nextEntities = new Set<string>();
    const nextLinks = new Set<string>();
    if (nextStep) {
      nextEntities.add(nextStep.focusEntityId);
      for (const id of nextStep.activeEntityIds) nextEntities.add(id);
      for (const lid of nextStep.activeLinkIds) {
        nextLinks.add(lid);
        const bus = graphIndex.busById.get(lid);
        if (bus) {
          nextEntities.add(bus.fromEntityId);
          nextEntities.add(bus.toEntityId);
        }
      }
    }

    return {
      currentStepAnalysis: curAnalysis,
      activeEntitySet: actEntities,
      prevEntitySet: prevEntities,
      nextEntitySet: nextEntities,
      activeHopByLinkId: actHops,
      prevLinkSet: prevLinks,
      nextLinkSet: nextLinks,
      mutatedSet: new Set(mutatedEntityIds),
      orphanSet: new Set(curAnalysis?.orphanActiveEntityIds ?? []),
    };
  }, [
    layout?.analysis.stepAnalyses,
    graphIndex,
    flow,
    activeStep,
    stepIndex,
    triggerPath,
    paramValues,
    stepNumbering.visibleIndices,
    mutatedEntityIds,
  ]);

  // Bounding box of the current step's ALL active nodes (including START initiator),
  // active hop wire geometry, AND placed circular hop badges!
  const computeActiveStepBounds = useCallback(
    (res: FlowPathLayoutResult): FlowPathLayoutBounds | null => {
      let minX = Number.POSITIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;

      const stepAnalysis =
        (activeStep
          ? res.analysis.stepAnalyses.find((sa) => sa.stepId === activeStep.id)
          : null) ?? currentStepAnalysis;

      const stepEntityIds = new Set<string>(activeEntitySet);
      if (stepAnalysis?.initiatorEntityId) {
        stepEntityIds.add(stepAnalysis.initiatorEntityId);
      }
      if (stepAnalysis) {
        for (const hop of stepAnalysis.orderedHops) {
          stepEntityIds.add(hop.fromEntityId);
          stepEntityIds.add(hop.toEntityId);
        }
      }

      for (const id of stepEntityIds) {
        const n = res.nodesById[id];
        if (!n) continue;
        // Include 2.5D bevel protrusion (+6px right/bottom) and active focus lift (-4px top)
        minX = Math.min(minX, n.rect.x - 4);
        minY = Math.min(minY, n.rect.y - 6);
        maxX = Math.max(maxX, n.rect.x + n.rect.width + 8);
        maxY = Math.max(maxY, n.rect.y + n.rect.height + 8);
      }

      const stepLinkIds = new Set<string>(activeHopByLinkId.keys());
      if (stepAnalysis) {
        for (const hop of stepAnalysis.orderedHops) stepLinkIds.add(hop.linkId);
      }
      for (const lid of stepLinkIds) {
        const e = res.edgesById[lid];
        if (!e) continue;
        for (const pt of e.points) {
          minX = Math.min(minX, pt.x - 6);
          minY = Math.min(minY, pt.y - 6);
          maxX = Math.max(maxX, pt.x + 6);
          maxY = Math.max(maxY, pt.y + 6);
        }
      }

      // Include every placed hop badge circle (+18px world radius with screenComp margin)
      const hopItems = buildOrderedHopItemsForLayout(res, stepAnalysis, theme);
      for (const item of hopItems) {
        minX = Math.min(minX, item.badgePoint.x - 18);
        minY = Math.min(minY, item.badgePoint.y - 18);
        maxX = Math.max(maxX, item.badgePoint.x + 18);
        maxY = Math.max(maxY, item.badgePoint.y + 18);
      }

      if (!Number.isFinite(minX)) return null;
      const padX = 14;
      const padY = 14;
      return {
        minX: minX - padX,
        minY: minY - padY,
        maxX: maxX + padX,
        maxY: maxY + padY,
        width: Math.max(120, maxX - minX + padX * 2),
        height: Math.max(100, maxY - minY + padY * 2),
      };
    },
    [activeStep, currentStepAnalysis, activeEntitySet, activeHopByLinkId, theme],
  );

  /**
   * Full-Step Readable Camera:
   * - On desktop (`horizontal`), ALWAYS frames 100% of the current step's active nodes
   *   (including the START initiator), active hop edges, and numbered hop badges strictly
   *   inside the visible canvas viewport (`padding >= 26px` below the sticky lane headers
   *   and above the StepScrubber). `FlowPathNode` counter-scales card titles & breadcrumbs
   *   at wider zooms so every card stays >= 12px title / >= 9.8px crumb with zero clipping!
   * - On mobile (`vertical`), keeps the 1-column centered vertical spine razor-sharp (~0.92–1.0x).
   */
  const computeStepReadableCamera = useCallback(
    (res: FlowPathLayoutResult): CameraState => {
      const { left, top, availW, availH } = getSafeInsets();
      const stepBounds = computeActiveStepBounds(res);
      if (!stepBounds) {
        return computeFitBoundsCamera(res.bounds, 1.02);
      }

      if (orientation === 'vertical') {
        // Mobile 390px: vertical 1-column spine fits cleanly at ~0.92–1.0x with zero horizontal clipping!
        const spineW = res.lanes[0]?.rect.width
          ? res.lanes[0].rect.width + 64
          : res.bounds.width;
        const widthFit = Math.max(
          0.86,
          Math.min(1.0, (availW - 8) / Math.max(240, spineW)),
        );
        const cx = res.lanes[0]
          ? res.lanes[0].rect.x + res.lanes[0].rect.width * 0.5
          : res.bounds.minX + res.bounds.width * 0.5;
        const focusNode = activeStep?.focusEntityId
          ? res.nodesById[activeStep.focusEntityId]
          : null;
        const focusLane = focusNode ? res.lanes[focusNode.laneIndex] : null;
        const anchorY = focusNode
          ? Math.max(
              focusLane ? focusLane.rect.y - 8 : stepBounds.minY,
              focusNode.center.y - (availH * 0.45) / widthFit,
            )
          : stepBounds.minY;
        return {
          x: left + availW * 0.5 - cx * widthFit,
          y: top + 8 - anchorY * widthFit,
          scale: widthFit,
        };
      }

      // Desktop horizontal: ALWAYS fit 100% of active nodes + initiator + hop badges strictly inside safe insets!
      const fitStepScale = Math.min(
        availW / stepBounds.width,
        availH / stepBounds.height,
      );
      const scale = Math.max(0.24, Math.min(1.02, fitStepScale));
      const cx = stepBounds.minX + stepBounds.width * 0.5;
      const cy = stepBounds.minY + stepBounds.height * 0.5;
      return {
        x: left + availW * 0.5 - cx * scale,
        y: top + availH * 0.5 - cy * scale,
        scale,
      };
    },
    [
      getSafeInsets,
      computeActiveStepBounds,
      computeFitBoundsCamera,
      orientation,
      activeStep?.focusEntityId,
    ],
  );
  computeStepReadableCameraRef.current = computeStepReadableCamera;

  // Automatic full-step framing on step change or viewport resize (unless user manually panned/zoomed):
  // Smoothly frames 100% of active nodes (including START initiator) and hop badges inside the viewport!
  useEffect(() => {
    if (!layout || isLayouting || !activeStep) return;
    if (flowAutoFramePausedRef.current) return;

    const stepKey = `${flow.id}::${activeStep.id}::${orientation}::${Math.round(viewport.width)}x${Math.round(viewport.height)}`;
    if (lastTrackedStepKeyRef.current === stepKey) return;
    lastTrackedStepKeyRef.current = stepKey;

    const cam = cameraRef.current;
    const { left, right, top, bottom } = getSafeInsets();
    const safeRight = viewport.width - right;
    const safeBottom = viewport.height - bottom;

    const stepBounds = computeActiveStepBounds(layout);
    if (!stepBounds) return;

    const targetCam = computeStepReadableCamera(layout);

    if (orientation === 'horizontal') {
      // Check whether the ENTIRE active step (all active nodes, initiator, hop badges) is already
      // strictly inside safe insets AND near the ideal readable zoom (avoid jitter across similar steps).
      const sMinX = stepBounds.minX * cam.scale + cam.x;
      const sMaxX = stepBounds.maxX * cam.scale + cam.x;
      const sMinY = stepBounds.minY * cam.scale + cam.y;
      const sMaxY = stepBounds.maxY * cam.scale + cam.y;

      const fullStepStrictlyInside =
        sMinX >= left &&
        sMaxX <= safeRight &&
        sMinY >= top &&
        sMaxY <= safeBottom;

      const scaleNearTarget =
        cam.scale >= targetCam.scale * 0.88 && cam.scale <= targetCam.scale * 1.05;

      if (fullStepStrictlyInside && scaleNearTarget) {
        return;
      }
    }

    animateCameraTo(targetCam, 280);
  }, [
    layout,
    isLayouting,
    activeStep,
    flow.id,
    orientation,
    viewport.width,
    viewport.height,
    computeActiveStepBounds,
    computeStepReadableCamera,
    getSafeInsets,
    animateCameraTo,
  ]);

  // React to Re-center / Focus Step (`F`) nonces
  const lastRecenterRef = useRef(recenterFlowNonce);
  useEffect(() => {
    if (recenterFlowNonce === lastRecenterRef.current || !layout) return;
    lastRecenterRef.current = recenterFlowNonce;
    animateCameraTo(computeStepReadableCamera(layout), 320);
  }, [recenterFlowNonce, layout, computeStepReadableCamera, animateCameraTo]);

  const lastFocusRef = useRef(zoomToFocusNonce);
  useEffect(() => {
    if (zoomToFocusNonce === lastFocusRef.current || !layout) return;
    lastFocusRef.current = zoomToFocusNonce;
    if (selectedEntityId && layout.nodesById[selectedEntityId]) {
      const n = layout.nodesById[selectedEntityId];
      const pad = 70;
      animateCameraTo(
        computeFitBoundsCamera(
          {
            minX: n.rect.x - pad,
            minY: n.rect.y - pad,
            maxX: n.rect.x + n.rect.width + pad,
            maxY: n.rect.y + n.rect.height + pad,
            width: n.rect.width + pad * 2,
            height: n.rect.height + pad * 2,
          },
          1.06,
        ),
        300,
      );
      return;
    }
    animateCameraTo(computeStepReadableCamera(layout), 320);
  }, [
    zoomToFocusNonce,
    layout,
    selectedEntityId,
    computeStepReadableCamera,
    computeFitBoundsCamera,
    animateCameraTo,
  ]);

  // React to Fit All (`0`) nonce
  const lastFitAllRef = useRef(fitAllNonce);
  useEffect(() => {
    if (fitAllNonce === lastFitAllRef.current || !layout) return;
    lastFitAllRef.current = fitAllNonce;
    animateCameraTo(computeFitBoundsCamera(layout.bounds), 300);
  }, [fitAllNonce, layout, computeFitBoundsCamera, animateCameraTo]);

  // Smooth wheel zoom toward cursor
  useEffect(() => {
    const el = svgWrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as Element | null)?.closest('[data-iso-ui="iso-legend"]')) {
        return;
      }
      e.preventDefault();
      cancelAnimation();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setCamera((prev) => {
        const nextScale = Math.max(0.22, Math.min(2.2, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        return {
          x: mx - (mx - prev.x) * ratio,
          y: my - (my - prev.y) * ratio,
          scale: nextScale,
        };
      });
      onManualPanPause();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [cancelAnimation, onManualPanPause]);

  // Pointer pan handlers
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      if (
        (e.target as Element | null)?.closest(
          'button,[data-flow-action],[data-iso-ui="iso-legend"]',
        )
      ) {
        return;
      }
      cancelAnimation();
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
        moved: false,
      };
      setIsDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [cancelAnimation],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = svgWrapRef.current?.getBoundingClientRect();
      if (rect) {
        setPointerPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }
      const drag = dragRef.current;
      if (!drag.active) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) > 4) {
        drag.moved = true;
        onManualPanPause();
      }
      setCamera((prev) => ({
        ...prev,
        x: drag.camX + dx,
        y: drag.camY + dy,
      }));
    },
    [onManualPanPause],
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const handleZoomBy = useCallback(
    (factor: number) => {
      cancelAnimation();
      const cx = viewport.width * 0.5;
      const cy = viewport.height * 0.5;
      setCamera((prev) => {
        const nextScale = Math.max(0.22, Math.min(2.2, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        return {
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
          scale: nextScale,
        };
      });
      onManualPanPause();
    },
    [cancelAnimation, viewport.width, viewport.height, onManualPanPause],
  );

  const handleFitPath = useCallback(() => {
    if (!layout) return;
    animateCameraTo(computeFitBoundsCamera(layout.bounds), 300);
  }, [layout, animateCameraTo, computeFitBoundsCamera]);

  const handleFocusStep = useCallback(() => {
    if (!layout) return;
    animateCameraTo(computeStepReadableCamera(layout), 320);
  }, [layout, computeStepReadableCamera, animateCameraTo]);

  const handleAnchorClick = useCallback(
    (anchorId: string) => {
      if (layout?.nodesById[anchorId]) {
        onSelectEntity(anchorId);
      } else {
        onShowInMap(anchorId);
      }
    },
    [layout, onSelectEntity, onShowInMap],
  );

  const isAnchorOnCanvas = useCallback(
    (anchorId: string) => Boolean(layout?.nodesById[anchorId]),
    [layout],
  );

  const orderedHopItems = useMemo<HopRenderItem[]>(() => {
    if (!layout) return [];
    return buildOrderedHopItemsForLayout(layout, currentStepAnalysis, theme);
  }, [layout, currentStepAnalysis, theme]);

  const sortedEdges = useMemo(() => {
    if (!layout) return [];
    const priority = (id: string): number => {
      if (id === selectedLinkId || id === hoveredEdgeId) return 5;
      if (activeHopByLinkId.has(id)) return 4;
      if (prevLinkSet.has(id)) return 3;
      if (nextLinkSet.has(id)) return 2;
      return 1;
    };
    return [...layout.edges].sort((a, b) => priority(a.id) - priority(b.id));
  }, [layout, selectedLinkId, hoveredEdgeId, activeHopByLinkId, prevLinkSet, nextLinkSet]);

  const missingPairs = currentStepAnalysis?.missingConnectionPairs ?? [];
  const initiatorEntity = currentStepAnalysis?.initiatorEntity ?? null;
  const hoveredNode =
    !isDragging && hoveredEntityId && layout ? layout.nodesById[hoveredEntityId] ?? null : null;
  const hoveredEdge =
    !isDragging && !hoveredNode && hoveredEdgeId && layout
      ? layout.edgesById[hoveredEdgeId] ?? null
      : null;
  const selectedNode =
    selectedEntityId && layout ? layout.nodesById[selectedEntityId] ?? null : null;

  const zoomPercent = Math.round(camera.scale * 100);
  const screenComp = Math.min(1.45, Math.max(1, 0.85 / Math.max(0.32, camera.scale)));

  const legendSwatches = useMemo(() => {
    const fams = WIRE_STYLE_FAMILIES.map((f) => getWireStyleFamilyForTheme(f, theme));
    return [fams[0].color, fams[2].color, fams[3].color, fams[4].color];
  }, [theme]);

  return (
    <div
      data-flow-ui="flow-path-canvas"
      data-flow-orientation={orientation}
      className="relative flex h-full w-full flex-col overflow-hidden select-none"
      style={{ backgroundColor: palette.background }}
    >
      {/* Non-Overlapping Top Canvas Toolbar: Path Status + Legend + Fit/Focus/Reset + Zoom (ZERO floating bars over cards!) */}
      <div
        data-flow-ui="path-header-ribbon"
        className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b px-2.5 py-1.5 text-[11px] backdrop-blur-md sm:px-3"
        style={{
          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)',
          borderColor: palette.surfaceBorder,
          color: palette.text,
        }}
      >
        {/* Left: Path View badge, Step i/N, Initiator, Disconnected Warning, Legend toggle */}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider sm:px-2"
            style={{
              backgroundColor: isDark ? 'rgba(37, 99, 235, 0.25)' : '#DBEAFE',
              color: isDark ? '#93C5FD' : '#1D4ED8',
            }}
          >
            <Workflow className="h-3 w-3" />
            <span className="sm:hidden">Path</span>
            <span className="hidden sm:inline">Path View</span>
          </span>

          <span
            data-flow-ui="path-step-badge"
            className="shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums"
            style={{
              borderColor: isDark ? 'rgba(56, 189, 248, 0.35)' : '#BAE6FD',
              backgroundColor: isDark ? 'rgba(14, 165, 233, 0.14)' : '#F0F9FF',
              color: isDark ? '#7DD3FC' : '#0369A1',
            }}
          >
            {stepNumbering.isOnPath
              ? `Step ${stepNumbering.displayNumber}/${stepNumbering.totalSteps}`
              : `Off-path · ${stepNumbering.totalSteps} on-path`}
          </span>

          {initiatorEntity && (
            <button
              type="button"
              onClick={() => onSelectEntity(initiatorEntity.id)}
              title={`Step initiator: ${initiatorEntity.name}`}
              className="inline-flex max-w-[140px] items-center gap-1 truncate rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium transition hover:opacity-90 sm:max-w-[175px]"
              style={{
                borderColor: palette.surfaceBorder,
                backgroundColor: isDark ? 'rgba(30, 41, 59, 0.8)' : '#F8FAFC',
                color: palette.text,
              }}
            >
              <span className="shrink-0 text-[9px] font-bold uppercase opacity-65">Start</span>
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: initiatorEntity.zoneColor || '#0284C7' }}
              />
              <span className="truncate">{initiatorEntity.shortLabel || initiatorEntity.name}</span>
            </button>
          )}

          {missingPairs.length > 0 && (
            <span
              data-flow-ui="missing-hop-warning"
              title={missingPairs
                .map((p) => {
                  const a = graphIndex.entityById.get(p.fromEntityId)?.shortLabel ?? p.fromEntityId;
                  const b = graphIndex.entityById.get(p.toEntityId)?.shortLabel ?? p.toEntityId;
                  return `${a} ⇢ ${b} (${p.reason})`;
                })
                .join('; ')}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/50 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:border-amber-400/50 dark:bg-amber-950/60 dark:text-amber-200"
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>
                {missingPairs.length} missing {missingPairs.length === 1 ? 'hop' : 'hops'}
              </span>
            </span>
          )}

          {/* Docked Legend Toggle Pill (opens IsoLegend popover cleanly below sticky headers) */}
          <button
            type="button"
            data-iso-ui="legend-toggle"
            aria-expanded={legendExpanded}
            aria-label={legendExpanded ? 'Collapse Visual Legend' : 'Expand Visual Legend'}
            title="Toggle Visual Legend (L)"
            onClick={() => handleLegendToggle(!legendExpanded)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[10.5px] font-semibold transition hover:opacity-95 sm:px-2"
            style={{
              backgroundColor: legendExpanded
                ? isDark
                  ? 'rgba(56, 189, 248, 0.2)'
                  : '#E0F2FE'
                : isDark
                  ? 'rgba(30, 41, 59, 0.85)'
                  : '#F8FAFC',
              borderColor: legendExpanded
                ? isDark
                  ? '#38BDF8'
                  : '#0284C7'
                : palette.surfaceBorder,
              color: palette.text,
            }}
          >
            <span aria-hidden="true" className="inline-flex items-center gap-0.5">
              {legendSwatches.map((hex, i) => (
                <span
                  key={i}
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </span>
            <span className="hidden sm:inline">Legend</span>
            <kbd
              className="hidden rounded border px-1 py-px font-mono text-[8.5px] font-bold leading-none opacity-75 md:inline"
              style={{
                borderColor: isDark ? '#475569' : '#CBD5E1',
                backgroundColor: isDark ? 'rgba(15, 23, 42, 0.7)' : '#FFFFFF',
              }}
            >
              L
            </kbd>
            <ChevronDown
              size={11}
              className={`opacity-70 transition-transform ${legendExpanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {/* Right: Show in Map, Fit Path, Focus Step, Single Reset View, Zoom Controls */}
        <div
          data-flow-ui="path-controls"
          className="flex shrink-0 flex-wrap items-center gap-1"
        >
          {selectedNode && (
            <button
              type="button"
              data-flow-ui="selected-show-in-map"
              onClick={() => onShowInMap(selectedNode.id)}
              title={`Open ${selectedNode.entity.name} in hierarchical 3D Map`}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/45 bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-800 transition hover:bg-sky-100 dark:border-sky-400/45 dark:bg-sky-950/50 dark:text-sky-200 dark:hover:bg-sky-900/60"
            >
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="sm:hidden">Map</span>
              <span className="hidden sm:inline">Show in Map</span>
            </button>
          )}

          <button
            type="button"
            data-flow-ui="fit-path-btn"
            title="Fit entire flow path overview (0)"
            onClick={handleFitPath}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold transition hover:opacity-95"
            style={{
              borderColor: palette.surfaceBorder,
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.8)' : '#F8FAFC',
              color: palette.text,
            }}
          >
            <Maximize2 size={11.5} className="shrink-0" />
            <span className="sm:hidden">Fit</span>
            <span className="hidden sm:inline">Fit Path</span>
          </button>

          <button
            type="button"
            data-flow-ui="focus-step-btn"
            title="Frame current step hops at readable zoom (F)"
            onClick={handleFocusStep}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-0.5 text-[10.5px] font-semibold transition ${
              isDark
                ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/30 hover:text-white'
                : 'bg-sky-50 text-[#0284C7] ring-1 ring-sky-300/70 hover:bg-sky-100'
            }`}
          >
            <Crosshair size={11.5} className="shrink-0" />
            <span className="sm:hidden">Step</span>
            <span className="hidden sm:inline">Focus Step</span>
          </button>

          <button
            type="button"
            data-iso-ui="reset-view"
            title="Reset View (R)"
            onClick={onResetCadView}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold transition hover:opacity-95"
            style={{
              borderColor: palette.surfaceBorder,
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.8)' : '#F8FAFC',
              color: palette.mutedText,
            }}
          >
            <RotateCcw size={11} className="shrink-0" />
            <span className="sm:hidden">Reset</span>
            <span className="hidden sm:inline">Reset View</span>
          </button>

          {/* Compact Desktop Zoom Group */}
          <div
            data-iso-ui="camera-controls"
            className="hidden items-center gap-0.5 rounded-lg border px-0.5 py-0.5 md:inline-flex"
            style={{
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.8)' : '#F8FAFC',
              borderColor: palette.surfaceBorder,
              color: palette.text,
            }}
          >
            <button
              type="button"
              title="Zoom out"
              onClick={() => handleZoomBy(0.84)}
              className="rounded p-0.5 transition hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Minus size={12} />
            </button>
            <span className="min-w-[34px] text-center font-mono text-[10px] font-semibold tabular-nums">
              {zoomPercent}%
            </span>
            <button
              type="button"
              title="Zoom in"
              onClick={() => handleZoomBy(1.19)}
              className="rounded p-0.5 transition hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Plus size={12} />
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Sticky Lane Header Strip: Always reserve 36px in horizontal mode so svgWrap height never jumps after layout resolves */}
      {orientation === 'horizontal' && (
        <div
          data-flow-ui="sticky-lane-headers"
          aria-label="Swimlane domain headers"
          className="relative h-[36px] shrink-0 overflow-hidden border-b backdrop-blur-md"
          style={{
            backgroundColor: isDark ? 'rgba(11, 17, 32, 0.94)' : 'rgba(248, 250, 252, 0.96)',
            borderColor: palette.surfaceBorder,
          }}
        >
          {(layout?.lanes ?? []).map((lane) => {
            const screenLeft = lane.rect.x * camera.scale + camera.x;
            const screenWidth = lane.rect.width * camera.scale;
            const screenRight = screenLeft + screenWidth;
            // Skip lanes completely outside viewport horizontally
            if (screenRight < -20 || screenLeft > viewport.width + 20) return null;

            const accent = lane.zoneColor || '#0284C7';
            const hasActiveEntity = lane.entityIds.some((id) => activeEntitySet.has(id));
            // Clamp visible horizontal slice so wide partially-scrolled lanes keep their title pinned in view
            const visLeft = Math.max(4, screenLeft);
            const visRight = Math.min(viewport.width - 4, screenRight);
            const visWidth = Math.max(0, visRight - visLeft);
            if (visWidth < 40) return null;

            return (
              <div
                key={`sticky-${lane.key}`}
                data-flow-sticky-lane={lane.key}
                className="absolute top-1 bottom-1 flex items-center justify-between gap-1.5 overflow-hidden rounded-lg border px-2.5 transition-colors"
                style={{
                  left: `${visLeft.toFixed(1)}px`,
                  width: `${visWidth.toFixed(1)}px`,
                  backgroundColor: isDark
                    ? hexToRgba(accent, hasActiveEntity ? 0.2 : 0.1)
                    : hexToRgba(accent, hasActiveEntity ? 0.14 : 0.07),
                  borderColor: hasActiveEntity
                    ? hexToRgba(accent, isDark ? 0.72 : 0.58)
                    : hexToRgba(accent, isDark ? 0.34 : 0.28),
                }}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{
                      backgroundColor: accent,
                      opacity: hasActiveEntity ? 1 : 0.6,
                    }}
                  />
                  <span
                    className="truncate font-display text-[12.5px] font-bold tracking-tight"
                    style={{ color: palette.text }}
                    title={`${lane.label} · ${lane.laneBadge}`}
                  >
                    {lane.shortLabel || lane.label}
                  </span>
                </div>
                {visWidth >= 145 && (
                  <span
                    className="shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold uppercase leading-none"
                    style={{
                      backgroundColor: isDark
                        ? 'rgba(15, 23, 42, 0.78)'
                        : 'rgba(255, 255, 255, 0.9)',
                      borderColor: hexToRgba(accent, isDark ? 0.55 : 0.45),
                      color: isDark ? '#E2E8F0' : accent,
                    }}
                  >
                    {lane.laneBadge}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Main 100% Unobstructed Interactive Pan/Zoom SVG Surface */}
      <div
        ref={svgWrapRef}
        className="relative min-h-0 flex-1 overflow-hidden"
        style={{ cursor: isDragging ? 'grabbing' : 'grab', touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={() => {
          if (!dragRef.current.moved) {
            onSelectEntity(null);
          }
        }}
      >
        <svg
          data-flow-ui="flow-path-svg"
          width="100%"
          height="100%"
          className="block h-full w-full"
          role="img"
          aria-label={`Flow Path diagram for ${flow.title}`}
        >
          <defs>
            <pattern
              id={gridPatternId}
              width={28}
              height={28}
              patternUnits="userSpaceOnUse"
              patternTransform={`translate(${(camera.x % 28).toFixed(1)}, ${(camera.y % 28).toFixed(1)})`}
            >
              <circle
                cx={14}
                cy={14}
                r={1}
                fill={isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)'}
              />
            </pattern>
          </defs>
          <IsoSvgDefs theme={theme} />

          {/* Blueprint Dot Grid */}
          <rect width="100%" height="100%" fill={`url(#${gridPatternId})`} />

          {/* Camera-Transformed Scene */}
          <g
            transform={`translate(${camera.x.toFixed(2)}, ${camera.y.toFixed(2)}) scale(${camera.scale.toFixed(4)})`}
          >
            {layout && (
              <>
                {/* Layer 1: Swimlane Decks (mobile renders inline headers; desktop uses sticky top bar!) */}
                <g data-flow-layer="swimlanes">
                  {layout.lanes.map((lane) => {
                    const isGlassLane =
                      lane.layerKind === 'software-plane' ||
                      lane.layerKind === 'protocol-plane' ||
                      lane.layerKind === 'logical-plane' ||
                      lane.layerKind === 'compliance-plane';
                    const hasActiveEntity = lane.entityIds.some((id) =>
                      activeEntitySet.has(id),
                    );
                    const accent = lane.zoneColor || '#0284C7';
                    const { x, y, width: lw, height: lh } = lane.rect;
                    const hh = lane.headerRect.height;

                    const badgeW = Math.max(52, lane.laneBadge.length * 5.8 + 14);
                    const titleMaxChars = Math.max(
                      12,
                      Math.floor((lw - badgeW - 34) / 7.2),
                    );
                    const laneTitle = truncateText(
                      lane.shortLabel || lane.label,
                      titleMaxChars,
                    );

                    return (
                      <g
                        key={lane.key}
                        data-flow-lane={lane.key}
                        data-flow-lane-index={lane.index}
                      >
                        <rect
                          x={x}
                          y={y}
                          width={lw}
                          height={lh}
                          rx={13}
                          ry={13}
                          fill={
                            isDark
                              ? hexToRgba(accent, hasActiveEntity ? 0.095 : 0.045)
                              : hexToRgba(accent, hasActiveEntity ? 0.055 : 0.028)
                          }
                          stroke={
                            hasActiveEntity
                              ? hexToRgba(accent, isDark ? 0.65 : 0.5)
                              : isDark
                                ? 'rgba(51, 65, 85, 0.72)'
                                : 'rgba(203, 213, 225, 0.92)'
                          }
                          strokeWidth={hasActiveEntity ? 1.5 : 1.05}
                          strokeDasharray={isGlassLane ? '6 4' : undefined}
                        />

                        {/* Inline Lane Header Band (Vertical Mobile Mode) */}
                        {hh > 0 && (
                          <>
                            <path
                              d={`M ${x + 13} ${y} L ${x + lw - 13} ${y} Q ${x + lw} ${y} ${x + lw} ${y + 13} L ${x + lw} ${y + hh} L ${x} ${y + hh} L ${x} ${y + 13} Q ${x} ${y} ${x + 13} ${y} Z`}
                              fill={
                                isDark
                                  ? hexToRgba(accent, hasActiveEntity ? 0.2 : 0.1)
                                  : hexToRgba(accent, hasActiveEntity ? 0.13 : 0.075)
                              }
                            />
                            <line
                              x1={x}
                              y1={y + hh}
                              x2={x + lw}
                              y2={y + hh}
                              stroke={hexToRgba(accent, isDark ? 0.35 : 0.28)}
                              strokeWidth={0.9}
                            />
                            <circle
                              cx={x + 14}
                              cy={y + hh * 0.5}
                              r={hasActiveEntity ? 4.4 : 3.4}
                              fill={accent}
                              opacity={hasActiveEntity ? 1 : 0.55}
                            />
                            <text
                              x={x + 25}
                              y={y + hh * 0.5 + 4.4}
                              fill={palette.text}
                              fontSize={13}
                              fontWeight={800}
                              fontFamily="var(--font-display, 'Space Grotesk', system-ui, sans-serif)"
                            >
                              {laneTitle}
                            </text>
                            <g
                              transform={`translate(${(x + lw - badgeW - 10).toFixed(1)}, ${(y + hh * 0.5 - 9.5).toFixed(1)})`}
                            >
                              <rect
                                x={0}
                                y={0}
                                width={badgeW}
                                height={19}
                                rx={9.5}
                                fill={isDark ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.9)'}
                                stroke={hexToRgba(accent, isDark ? 0.55 : 0.45)}
                                strokeWidth={0.9}
                              />
                              <text
                                x={badgeW * 0.5}
                                y={12.6}
                                textAnchor="middle"
                                fill={isDark ? '#E2E8F0' : accent}
                                fontSize={8.8}
                                fontWeight={800}
                                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                              >
                                {lane.laneBadge}
                              </text>
                            </g>
                          </>
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* Layer 2: Logical -> Physical Anchor Dotted Tethers (active/selected/hovered blocks) */}
                <g data-flow-layer="anchor-tethers">
                  {layout.anchorTethers.map((tether) => {
                    const emphasized =
                      activeEntitySet.has(tether.fromEntityId) ||
                      selectedEntityId === tether.fromEntityId ||
                      selectedEntityId === tether.toAnchorId ||
                      hoveredEntityId === tether.fromEntityId ||
                      hoveredEntityId === tether.toAnchorId;
                    if (!emphasized) return null;
                    return (
                      <FlowAnchorTether
                        key={tether.id}
                        tether={tether}
                        theme={theme}
                        isEmphasized={emphasized}
                        showLabelPill={orientation === 'horizontal'}
                      />
                    );
                  })}
                </g>

                {/* Layer 3: Orthogonal Bus Traces */}
                <g data-flow-layer="edges">
                  {sortedEdges.map((edge) => {
                    const activeHop = activeHopByLinkId.get(edge.id) ?? null;
                    const role: FlowEdgeStepRole = activeHop
                      ? 'active'
                      : prevLinkSet.has(edge.id)
                        ? 'prev'
                        : nextLinkSet.has(edge.id)
                          ? 'next'
                          : 'calm';
                    const isConnHover =
                      hoveredEntityId !== null &&
                      (edge.fromEntityId === hoveredEntityId ||
                        edge.toEntityId === hoveredEntityId);

                    return (
                      <FlowPathEdge
                        key={edge.id}
                        edge={edge}
                        theme={theme}
                        role={role}
                        reversed={activeHop?.reversed ?? false}
                        isSelected={selectedLinkId === edge.id}
                        isHovered={hoveredEdgeId === edge.id}
                        isConnectedHover={isConnHover}
                        screenComp={screenComp}
                        renderPart="path"
                        onSelect={onSelectLink}
                        onHoverChange={setHoveredEdgeId}
                      />
                    );
                  })}
                </g>

                {/* Layer 4: Amber Dashed Missing-Hop Connectors (if current step has disconnected islands) */}
                {missingPairs.length > 0 && (
                  <g data-flow-layer="missing-hops">
                    {missingPairs.map((pair, idx) => {
                      const fromNode = layout.nodesById[pair.fromEntityId];
                      const toNode = layout.nodesById[pair.toEntityId];
                      if (!fromNode || !toNode) return null;
                      return (
                        <FlowMissingHopConnector
                          key={`missing-${pair.fromEntityId}-${pair.toEntityId}-${idx}`}
                          pair={pair}
                          fromNode={fromNode}
                          toNode={toNode}
                          orientation={orientation}
                          index={idx}
                          theme={theme}
                        />
                      );
                    })}
                  </g>
                )}

                {/* Layer 5: 2.5D Isometric Entity Block Cards */}
                <g data-flow-layer="nodes">
                  {layout.nodes.map((node) => {
                    const role: FlowNodeStepRole = activeEntitySet.has(node.id)
                      ? 'active'
                      : prevEntitySet.has(node.id)
                        ? 'prev'
                        : nextEntitySet.has(node.id)
                          ? 'next'
                          : 'calm';

                    return (
                      <FlowPathNode
                        key={node.id}
                        node={node}
                        theme={theme}
                        role={role}
                        isFocus={activeStep?.focusEntityId === node.id}
                        isInitiator={currentStepAnalysis?.initiatorEntityId === node.id}
                        isMutated={mutatedSet.has(node.id)}
                        isOrphan={orphanSet.has(node.id)}
                        isSelected={selectedEntityId === node.id}
                        isHovered={hoveredEntityId === node.id}
                        cameraScale={camera.scale}
                        isAnchorTargetOnCanvas={isAnchorOnCanvas}
                        onSelect={onSelectEntity}
                        onShowInMap={onShowInMap}
                        onAnchorClick={handleAnchorClick}
                        onHoverChange={setHoveredEntityId}
                      />
                    );
                  })}
                </g>

                {/* Layer 6: Sequential Walk-Order Packet Pulse & Numbered Hop Badges */}
                {orderedHopItems.length > 0 && (
                  <g data-flow-layer="hop-overlays" pointerEvents="none">
                    {livePacketsActive &&
                      (() => {
                        const nHops = orderedHopItems.length;
                        const hopDur = 0.88;
                        const cycleDur = Math.max(1.35, nHops * hopDur);

                        return orderedHopItems.map((item, idx) => {
                          if (nHops === 1) {
                            return (
                              <g key={`pulse-${item.key}`} data-flow-ui="hop-pulse">
                                <g>
                                  <circle cx={0} cy={0} r={7.5} fill={item.color} opacity={0.3} />
                                  <circle
                                    cx={0}
                                    cy={0}
                                    r={4.3}
                                    fill={item.color}
                                    stroke="#FFFFFF"
                                    strokeWidth={1.2}
                                  />
                                  <circle cx={0} cy={0} r={1.6} fill="#FFFFFF" />
                                  <animateMotion
                                    path={item.orientedPath}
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
                            <g key={`pulse-${item.key}`} data-flow-ui="hop-pulse">
                              <g opacity={0}>
                                <circle cx={0} cy={0} r={7.5} fill={item.color} opacity={0.3} />
                                <circle
                                  cx={0}
                                  cy={0}
                                  r={4.3}
                                  fill={item.color}
                                  stroke="#FFFFFF"
                                  strokeWidth={1.2}
                                />
                                <circle cx={0} cy={0} r={1.6} fill="#FFFFFF" />
                                <animateMotion
                                  path={item.orientedPath}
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

                    {/* Numbered Circular Hop Badges */}
                    {orderedHopItems.map((item) => (
                      <g
                        key={`badge-${item.key}`}
                        data-flow-ui="hop-badge"
                        data-hop-number={item.hopNumber}
                        transform={`translate(${item.badgePoint.x.toFixed(1)}, ${item.badgePoint.y.toFixed(1)}) scale(${Math.min(1.14, screenComp).toFixed(2)})`}
                      >
                        <circle
                          cx={0}
                          cy={0}
                          r={9.8}
                          fill={hexToRgba(item.color, isDark ? 0.34 : 0.24)}
                        />
                        <circle
                          cx={0}
                          cy={0}
                          r={8.4}
                          fill={item.color}
                          stroke={isDark ? '#0F172A' : '#FFFFFF'}
                          strokeWidth={1.6}
                          style={{
                            filter: `drop-shadow(0 2px 5px ${hexToRgba(item.color, 0.55)})`,
                          }}
                        />
                        <text
                          x={0}
                          y={3.2}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize={9.4}
                          fontWeight={800}
                          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {item.hopNumber}
                        </text>
                      </g>
                    ))}
                  </g>
                )}

                {/* Layer 7: Hovered / Selected Wire Callout Pill */}
                <g data-flow-layer="edge-labels">
                  {sortedEdges.map((edge) => {
                    const activeHop = activeHopByLinkId.get(edge.id) ?? null;
                    const role: FlowEdgeStepRole = activeHop
                      ? 'active'
                      : prevLinkSet.has(edge.id)
                        ? 'prev'
                        : nextLinkSet.has(edge.id)
                          ? 'next'
                          : 'calm';
                    return (
                      <FlowPathEdge
                        key={`lbl-${edge.id}`}
                        edge={edge}
                        theme={theme}
                        role={role}
                        isSelected={selectedLinkId === edge.id}
                        isHovered={hoveredEdgeId === edge.id}
                        isConnectedHover={false}
                        renderPart="label"
                        onSelect={onSelectLink}
                        onHoverChange={setHoveredEdgeId}
                      />
                    );
                  })}
                </g>
              </>
            )}
          </g>
        </svg>

        {/* Expandable Visual Legend Popover (ONLY mounted when user opens Legend or presses L — zero idle obstruction!) */}
        {legendExpanded && (
          <div
            data-iso-ui="left-rail"
            className="pointer-events-none absolute top-2.5 left-3 z-30 flex max-h-[calc(100%-20px)] flex-col items-start overflow-y-auto"
          >
            <IsoLegend
              theme={theme}
              isOpen={true}
              onOpenChange={handleLegendToggle}
            />
          </div>
        )}

        {/* Rich Hover Tooltip for Entity Block */}
        {hoveredNode &&
          (() => {
            const ent = hoveredNode.entity;
            const loc = hoveredNode.location;
            const badgeSt = ENTITY_TYPE_BADGE_STYLES[hoveredNode.typeBadge];
            const pos = clampTooltipPos(pointerPos, viewport, 300, 176);
            return (
              <div
                data-flow-ui="node-tooltip"
                className="pointer-events-none absolute z-30 w-[300px] rounded-xl border px-3 py-2.5 shadow-xl backdrop-blur-md"
                style={{
                  left: pos.left,
                  top: pos.top,
                  backgroundColor: palette.pillBg,
                  borderColor: palette.surfaceBorder,
                  color: palette.text,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold leading-snug">{ent.name}</div>
                    <div
                      className="mt-0.5 truncate font-mono text-[9.5px]"
                      style={{ color: palette.mutedText }}
                    >
                      L{loc.level} · {loc.breadcrumb}
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[8.5px] font-extrabold"
                    style={{
                      backgroundColor: isDark ? badgeSt.darkBg : badgeSt.lightBg,
                      color: isDark ? badgeSt.darkText : badgeSt.lightText,
                      borderColor: isDark ? badgeSt.darkBorder : badgeSt.lightBorder,
                    }}
                  >
                    {hoveredNode.typeBadge}
                  </span>
                </div>

                {hoveredNode.physicalAnchors.length > 0 && (
                  <div
                    className="mt-1.5 rounded-md border border-dashed px-2 py-1 font-mono text-[9.5px]"
                    style={{
                      borderColor: isDark
                        ? 'rgba(52, 211, 153, 0.4)'
                        : 'rgba(5, 150, 105, 0.35)',
                      backgroundColor: isDark
                        ? 'rgba(16, 185, 129, 0.12)'
                        : 'rgba(16, 185, 129, 0.07)',
                      color: isDark ? '#6EE7B7' : '#065F46',
                    }}
                  >
                    ⇢ Realized by:{' '}
                    {hoveredNode.physicalAnchors
                      .map((a) => a.entity.shortLabel || a.entity.name)
                      .join(', ')}
                  </div>
                )}

                {ent.summary && (
                  <p
                    className="mt-1.5 line-clamp-2 text-[11px] leading-snug"
                    style={{ color: palette.mutedText }}
                  >
                    {ent.summary}
                  </p>
                )}

                <div
                  className="mt-1.5 border-t pt-1 font-mono text-[9.5px]"
                  style={{ borderColor: palette.surfaceBorder, color: palette.mutedText }}
                >
                  Click: inspect · Map↗ / Double-click: Show in Map
                </div>
              </div>
            );
          })()}

        {/* Rich Hover Tooltip for Bus Wire */}
        {hoveredEdge &&
          (() => {
            const bus = hoveredEdge.bus;
            const fam = resolveWireStyleFamily(bus, theme);
            const med = resolveBusMedium(bus);
            const fromEnt = graphIndex.entityById.get(bus.fromEntityId);
            const toEnt = graphIndex.entityById.get(bus.toEntityId);
            const activeHop = activeHopByLinkId.get(bus.id);
            const pos = clampTooltipPos(pointerPos, viewport, 304, 152);

            return (
              <div
                data-flow-ui="edge-tooltip"
                className="pointer-events-none absolute z-30 w-[304px] rounded-xl border px-3 py-2.5 shadow-xl backdrop-blur-md"
                style={{
                  left: pos.left,
                  top: pos.top,
                  backgroundColor: palette.pillBg,
                  borderColor: palette.surfaceBorder,
                  color: palette.text,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: fam.color }}
                    />
                    <span className="truncate">{bus.interconnectType ?? bus.label}</span>
                  </div>
                  {activeHop && (
                    <span
                      className="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-white"
                      style={{ backgroundColor: fam.color }}
                    >
                      Hop #{activeHop.hopIndex + 1}
                    </span>
                  )}
                </div>

                <div
                  className="mt-1 truncate font-mono text-[10px]"
                  style={{ color: palette.mutedText }}
                >
                  {fromEnt?.shortLabel ?? bus.fromEntityId} →{' '}
                  {toEnt?.shortLabel ?? bus.toEntityId}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-1 font-mono text-[9.5px]">
                  <span
                    className="rounded border px-1.5 py-0.5 font-medium"
                    style={{
                      borderColor: hexToRgba(fam.color, 0.45),
                      backgroundColor: hexToRgba(fam.color, isDark ? 0.18 : 0.09),
                      color: isDark ? '#E2E8F0' : fam.color,
                    }}
                  >
                    {INTERCONNECT_MEDIUM_LABELS[med]}
                  </span>
                  {bus.lanesOrWidth && (
                    <span
                      className="rounded px-1.5 py-0.5"
                      style={{
                        backgroundColor: isDark
                          ? 'rgba(148, 163, 184, 0.16)'
                          : 'rgba(15, 23, 42, 0.06)',
                      }}
                    >
                      {bus.lanesOrWidth}
                    </span>
                  )}
                  {bus.bandwidth && (
                    <span
                      className="rounded px-1.5 py-0.5 font-semibold"
                      style={{
                        backgroundColor: isDark
                          ? 'rgba(56, 189, 248, 0.16)'
                          : 'rgba(37, 99, 235, 0.09)',
                        color: isDark ? '#7DD3FC' : '#1D4ED8',
                      }}
                    >
                      {bus.bandwidth}
                    </span>
                  )}
                </div>

                {bus.summary && (
                  <p
                    className="mt-1.5 line-clamp-2 text-[11px] leading-snug"
                    style={{ color: palette.mutedText }}
                  >
                    {bus.summary}
                  </p>
                )}
              </div>
            );
          })()}

        {/* Layout Computing Overlay */}
        {isLayouting && (
          <div
            data-flow-ui="loading"
            className="pointer-events-none absolute bottom-3 left-3 z-20 rounded-lg border px-2.5 py-1 font-mono text-[11px] shadow-sm backdrop-blur-sm"
            style={{
              backgroundColor: palette.pillBg,
              borderColor: palette.surfaceBorder,
              color: palette.mutedText,
            }}
          >
            Computing flow path layout…
          </div>
        )}
      </div>
    </div>
  );
};
