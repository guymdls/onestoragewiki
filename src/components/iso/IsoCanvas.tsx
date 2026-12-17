import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowUpLeft, Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  computeIsoLayout,
  type IsoLayoutEdge,
  type IsoLayoutMode,
  type IsoLayoutResult,
} from '../../layout/elkIsoLayout';
import type { BusLink, Entity, FlowStep, PlaneId } from '../../schema/atlas';
import { IsoBlock, type CompareRole } from './IsoBlock';
import { IsoDrilledChassis } from './IsoDrilledChassis';
import { IsoLink } from './IsoLink';
import { IsoMinimap } from './IsoMinimap';
import { IsoEdgeBundlePopover, IsoEdgeTooltip, IsoNodeTooltip } from './IsoOverlays';
import { IsoZone } from './IsoZone';
import { CANVAS_PALETTE, COMPARE_THEME, ISO_COS, ISO_SIN, quantizeScale } from './isoMath';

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
  activePlanes: PlaneId[];
  zoomEntityId: string | null;
  selectedEntityId?: string | null;
  selectedLinkId?: string | null;
  activeStep?: FlowStep | null;
  focusEntityId?: string | null;
  activeEntityIds?: string[];
  activeLinkIds?: string[];
  mutatedEntityIds?: string[];
  compareHighlight?: CompareHighlight | null;
  theme?: 'light' | 'dark';
  /** Layout disclosure strategy. Defaults to `'auto'` (overview at Root, detailed when drilled in). */
  layoutMode?: IsoLayoutMode;
  onSelectEntity?: (entityId: string | null) => void;
  onSelectLink?: (linkId: string | null) => void;
  onDrillDown?: (entityId: string) => void;
  onZoomOut?: () => void;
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
  activePlanes,
  zoomEntityId,
  selectedEntityId = null,
  selectedLinkId = null,
  activeStep = null,
  focusEntityId,
  activeEntityIds,
  activeLinkIds,
  mutatedEntityIds,
  compareHighlight = null,
  theme: themeProp,
  layoutMode = 'auto',
  onSelectEntity,
  onSelectLink,
  onDrillDown,
  onZoomOut,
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

  const entityById = useMemo(() => {
    const map = new Map<string, Entity>();
    for (const e of entities) map.set(e.id, e);
    return map;
  }, [entities]);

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

  const computeFitCamera = useCallback(
    (bounds: IsoLayoutResult['bounds']): CameraState => {
      const padX = 48;
      const padY = 56;
      const availW = Math.max(200, viewport.width - padX);
      const availH = Math.max(200, viewport.height - padY);
      const scale = Math.max(
        0.14,
        Math.min(1.35, Math.min(availW / bounds.width, availH / bounds.height)),
      );
      const centerX = bounds.minX + bounds.width * 0.5;
      const centerY = bounds.minY + bounds.height * 0.5;
      return {
        x: viewport.width * 0.5 - centerX * scale,
        y: viewport.height * 0.5 - centerY * scale,
        scale,
      };
    },
    [viewport.height, viewport.width],
  );

  const computeFitCameraRef = useRef(computeFitCamera);
  computeFitCameraRef.current = computeFitCamera;

  // Clear ephemeral popovers / hover on zoom level change
  useEffect(() => {
    setBundlePopover(null);
    setHoveredEntityId(null);
    setHoveredEdgeId(null);
    setHoveredPortId(null);
  }, [zoomEntityId, layoutMode]);

  // Dismiss bundle popover on Escape
  useEffect(() => {
    if (!bundlePopover) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBundlePopover(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bundlePopover]);

  // Run async ELK isometric layout whenever graph inputs change
  useEffect(() => {
    let cancelled = false;
    setIsLayouting(true);

    computeIsoLayout({
      entities,
      buses,
      zoomEntityId,
      activePlanes,
      mode: layoutMode,
    })
      .then((res) => {
        if (cancelled) return;
        setLayout(res);
        setIsLayouting(false);

        const zoomKey = `${zoomEntityId ?? '__root__'}::${layoutMode}::${entities.length}`;
        if (lastZoomKeyRef.current !== zoomKey) {
          lastZoomKeyRef.current = zoomKey;
          userAdjustedCameraRef.current = false;
          setCamera(computeFitCameraRef.current(res.bounds));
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
  }, [entities, buses, zoomEntityId, activePlanes, layoutMode]);

  // Keep initial fit exact if container resizes before the user manually pans/zooms
  useEffect(() => {
    if (!layout || userAdjustedCameraRef.current) return;
    setCamera(computeFitCamera(layout.bounds));
  }, [layout, computeFitCamera]);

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
    const targetScale = Math.max(cur.scale, 0.6);
    const targetCam: CameraState = {
      x: viewport.width * 0.5 - targetNode.centerIso.x * targetScale,
      y: viewport.height * 0.5 - targetNode.centerIso.y * targetScale,
      scale: targetScale,
    };
    animateCameraTo(targetCam, 360);
  }, [resolvedFocusId, visibleFocusId, layout, viewport.width, viewport.height, animateCameraTo]);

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
        '[data-entity-id],[data-zone-id],[data-zone-pill-id],[data-link-id],[data-drilled-chassis-id],[data-iso-ui]',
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

  const handleFitToView = () => {
    if (!layout) return;
    userAdjustedCameraRef.current = false;
    animateCameraTo(computeFitCamera(layout.bounds), 320);
  };

  const handleZoomBy = (factor: number) => {
    userAdjustedCameraRef.current = true;
    const cur = cameraRef.current;
    const nextScale = Math.max(0.18, Math.min(3.2, cur.scale * factor));
    const cx = viewport.width * 0.5;
    const cy = viewport.height * 0.5;
    const ratio = nextScale / cur.scale;
    animateCameraTo(
      {
        x: cx - (cx - cur.x) * ratio,
        y: cy - (cy - cur.y) * ratio,
        scale: nextScale,
      },
      200,
    );
  };

  const handleResetCamera = () => {
    userAdjustedCameraRef.current = false;
    if (!layout) {
      animateCameraTo({ x: viewport.width * 0.5, y: viewport.height * 0.5, scale: 1 }, 260);
      return;
    }
    animateCameraTo(computeFitCamera(layout.bounds), 280);
  };

  const handleMinimapNavigate = useCallback(
    (worldX: number, worldY: number) => {
      cancelAnimation();
      userAdjustedCameraRef.current = true;
      setCamera((prev) => ({
        ...prev,
        x: viewport.width * 0.5 - worldX * prev.scale,
        y: viewport.height * 0.5 - worldY * prev.scale,
      }));
    },
    [cancelAnimation, viewport.height, viewport.width],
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
      onDrillDown?.(entityId);
    },
    [onDrillDown],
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

      const isActive = edge.busIds.some((id) => activeLinkSet.has(id));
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
      selectedLinkId,
    ],
  );

  const zoomPercent = Math.round(camera.scale * 100);
  const lodScale = quantizeScale(camera.scale);

  const hoveredNode =
    !isDragging && hoveredEntityId && layout ? layout.nodesById[hoveredEntityId] ?? null : null;
  const hoveredEdge =
    !isDragging && !hoveredNode && hoveredEdgeId && bundlePopover?.edgeId !== hoveredEdgeId
      ? edgesById.get(hoveredEdgeId) ?? null
      : null;
  const activeBundleEdge = bundlePopover ? edgesById.get(bundlePopover.edgeId) ?? null : null;

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden select-none ${className}`}
      style={{ backgroundColor: palette.background }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
    >
      <svg
        className="block h-full w-full"
        width="100%"
        height="100%"
        aria-label="Isometric architecture topology canvas"
      >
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
          {/* Diamond 2:1 isometric background grid pattern */}
          <pattern
            id={`iso-grid-${patternId}`}
            width={GRID_TILE_W}
            height={GRID_TILE_H}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${camera.x}, ${camera.y}) scale(${camera.scale})`}
          >
            <path
              d={`M 0 ${GRID_TILE_H * 0.5} L ${GRID_TILE_W * 0.5} 0 L ${GRID_TILE_W} ${GRID_TILE_H * 0.5} L ${GRID_TILE_W * 0.5} ${GRID_TILE_H} Z`}
              fill="none"
              stroke={palette.gridLine}
              strokeWidth={1 / Math.max(0.35, camera.scale)}
            />
          </pattern>
        </defs>

        {/* Infinite isometric diamond grid */}
        <rect width="100%" height="100%" fill={`url(#iso-grid-${patternId})`} />

        {/* World scene camera group */}
        <g transform={`translate(${camera.x}, ${camera.y}) scale(${camera.scale})`}>
          {/* Layer 0: Drilled Outer 3D Cloudcraft Chassis Slab & Boundary Port Traces */}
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
              onSelectEntity={handleSelectEntity}
              onSelectBus={handleSelectLink}
              onJumpToExternalEntity={handleJumpToExternalEntity}
              onZoomOut={onZoomOut}
              onHoverPortChange={setHoveredPortId}
            />
          )}

          {/* Layer 1: Isometric Zones (sorted outer-to-inner) */}
          {layout?.zones.map((zone) => {
            const compareRole = compareNodeRoleMap.get(zone.entity.id) ?? null;
            const isActive = visibleActiveEntitySet.has(zone.entity.id);
            const isFocused = visibleFocusId === zone.entity.id;
            const isSelected = selectedEntityId === zone.entity.id;
            const isHovered = hoveredEntityId === zone.entity.id;
            const isMutated = visibleMutatedSet.has(zone.entity.id);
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
                renderPart="mat"
                zoomScale={lodScale}
                onSelect={handleSelectEntity}
                onDrillDown={handleDrillDown}
                onHoverChange={setHoveredEntityId}
              />
            );
          })}

          {/* Layer 2: Orthogonal Isometric Link Paths */}
          {layout?.edges.map((edge) => {
            const state = resolveEdgeState(edge);
            return (
              <IsoLink
                key={`path-${edge.id}`}
                edge={edge}
                theme={theme}
                isActive={state.isActive}
                isSelected={state.isSelected}
                isHovered={state.isHovered}
                isConnectedHover={state.isConnectedHover}
                isDimmed={state.isDimmed}
                compareRole={state.compareRole}
                renderPart="path"
                zoomScale={lodScale}
                onSelect={handleSelectLink}
                onEdgeClick={handleEdgeClick}
                onHoverChange={setHoveredEdgeId}
              />
            );
          })}

          {/* Layer 3: Extruded 2.5D Isometric Blocks (painter's depth order) */}
          {layout?.blocks.map((block) => {
            const compareRole = compareNodeRoleMap.get(block.entity.id) ?? null;
            const isActive = visibleActiveEntitySet.has(block.entity.id);
            const isFocused = visibleFocusId === block.entity.id;
            const isSelected = selectedEntityId === block.entity.id;
            const isHovered = hoveredEntityId === block.entity.id;
            const isMutated = visibleMutatedSet.has(block.entity.id);
            const isDimmed = hasCompareMode
              ? !compareRole
              : hasActiveFlowStep && !isActive && !isFocused;

            return (
              <IsoBlock
                key={block.entity.id}
                node={block}
                theme={theme}
                isActive={isActive}
                isFocused={isFocused}
                isSelected={isSelected}
                isHovered={isHovered}
                isMutated={isMutated}
                isDimmed={isDimmed}
                compareRole={compareRole}
                zoomScale={lodScale}
                onSelect={handleSelectEntity}
                onDrillDown={handleDrillDown}
                onHoverChange={setHoveredEntityId}
              />
            );
          })}

          {/* Layer 4a: Zone Header Pills (above blocks so zone headers stay legible) */}
          {layout?.zones.map((zone) => {
            const compareRole = compareNodeRoleMap.get(zone.entity.id) ?? null;
            const isActive = visibleActiveEntitySet.has(zone.entity.id);
            const isFocused = visibleFocusId === zone.entity.id;
            const isSelected = selectedEntityId === zone.entity.id;
            const isHovered = hoveredEntityId === zone.entity.id;
            const isMutated = visibleMutatedSet.has(zone.entity.id);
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
                renderPart="pill"
                zoomScale={lodScale}
                onSelect={handleSelectEntity}
                onDrillDown={handleDrillDown}
                onHoverChange={setHoveredEntityId}
              />
            );
          })}

          {/* Layer 4b: LOD Edge Pill Labels & Aggregated Count Badges */}
          {layout?.edges.map((edge) => {
            const state = resolveEdgeState(edge);
            return (
              <IsoLink
                key={`label-${edge.id}`}
                edge={edge}
                theme={theme}
                isActive={state.isActive}
                isSelected={state.isSelected}
                isHovered={state.isHovered}
                isConnectedHover={state.isConnectedHover}
                isDimmed={state.isDimmed}
                compareRole={state.compareRole}
                renderPart="label"
                zoomScale={lodScale}
                onSelect={handleSelectLink}
                onEdgeClick={handleEdgeClick}
                onHoverChange={setHoveredEdgeId}
              />
            );
          })}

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
              onSelectEntity={handleSelectEntity}
              onSelectBus={handleSelectLink}
              onJumpToExternalEntity={handleJumpToExternalEntity}
              onZoomOut={onZoomOut}
              onHoverPortChange={setHoveredPortId}
            />
          )}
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

      {/* Floating Impact Compare Legend */}
      {compareHighlight && (
        <div
          data-iso-ui="compare-legend"
          className="pointer-events-auto absolute top-3 left-3 z-10 rounded-xl border px-3 py-2.5 shadow-lg backdrop-blur-md"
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

      {/* Zoom-out quick pill when drilled into a subtree */}
      {zoomEntityId !== null && onZoomOut && (
        <button
          type="button"
          data-iso-ui="zoom-out"
          onClick={(e) => {
            e.stopPropagation();
            onZoomOut();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 right-3 z-10 flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium shadow-sm backdrop-blur-md transition hover:opacity-90"
          style={{
            backgroundColor: palette.pillBg,
            borderColor: palette.surfaceBorder,
            color: palette.text,
          }}
        >
          <ArrowUpLeft size={14} />
          <span>Up One Level</span>
        </button>
      )}

      {/* Corner minimap (shown automatically when zoomed in or panned) */}
      {!isLayouting && layout && (layout.zones.length > 0 || layout.blocks.length > 0) && (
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

      {/* Camera controls toolbar */}
      <div
        data-iso-ui="camera-controls"
        className="absolute bottom-4 right-4 z-10 flex items-center gap-1 rounded-xl border p-1 shadow-lg backdrop-blur-md"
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
