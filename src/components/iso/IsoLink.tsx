import React from 'react';
import { computeStackFloorLiftY, type IsoLayoutEdge } from '../../layout/elkIsoLayout';
import { DIRECTION_COLORS, type PortDirection } from '../../lib/specTrace';
import type { BusLink, InterconnectMedium, PlaneId } from '../../schema/atlas';
import type { CompareRole, StackPreviewState, StackVisualState } from './IsoBlock';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  LOD_EDGE_LABEL_MIN_SCALE,
  computeFloatingPlaneLiftY,
  formatBusInterconnectBadge,
  formatCompactCadTracePill,
  getCadCounterTransform,
  hexToRgba,
  lodLabelFactor,
  pointsToSvgPath,
  resolveBusMedium,
  resolveWireStyleFamily,
  samplePointAlongPolyline,
  shadeHexColor,
  truncateText,
  type CadViewPresetKind,
  type IsoPoint,
  type WireStyleFamily,
} from './isoMath';
import { ISO_SHADER_IDS, resolveCadPacketColor } from './isoShaders';

export type FlowLinkRole = 'none' | 'active' | 'prev-ghost' | 'next-preview' | 'inactive';
export type FlowSpotlightWireMode = 'none' | 'focus-hairline' | 'focus-hidden' | 'full';

export interface IsoLinkProps {
  edge: IsoLayoutEdge;
  theme: 'light' | 'dark';
  isActive: boolean;
  isSelected: boolean;
  isHovered: boolean;
  isDimmed: boolean;
  /** Highlighted because a node this edge touches is hovered. */
  isConnectedHover?: boolean;
  compareRole?: CompareRole | null;
  /** Step Focus role: active hop, previous step ghost trail, next step dotted preview, or inactive. */
  flowLinkRole?: FlowLinkRole;
  /** How inactive wires collapse while a flow is active (hairlines, hidden, or full context). */
  flowSpotlightMode?: FlowSpotlightWireMode;
  /** True when the true bus direction runs sourceVisible -> targetVisible (false if reversed). */
  flowDirectionForward?: boolean | null;
  /** When an aggregated edge carries an active flow bus, prefer that bus's label & wire family. */
  activeBusOverride?: BusLink | null;
  /** Suppress default asynchronous packet dots when IsoCanvas drives sequential hop-by-hop pulses. */
  suppressDefaultPackets?: boolean;
  /** Directional I/O Trace & Spec Lens highlight props (driven by traceHighlight). */
  traceDirection?: PortDirection | null;
  tracePortNumber?: number | null;
  lensGlowColor?: string | null;
  traceDimmed?: boolean;
  portAnchorPoint?: IsoPoint | null;
  /** Which visible endpoint (`source` or `target`) belongs to the traced block so arrows orient accurately. */
  traceFocusEnd?: 'source' | 'target' | null;
  /** Optional subtle resting opacity multiplier (e.g. calm unhovered wires at rest). */
  calmRestingOpacity?: number;
  /** True when rendered at L1 Macro system overview (allows minimal inter-board resting labels). */
  isMacroLevel?: boolean;
  /** Dynamic Stack Configurator wire state (`active` keeps 7-family; `bypassed` drops to 0.08 hairline, packets off). */
  stackLinkState?: StackVisualState;
  /** Live hover preview overlay when hovering an option in the Stack Builder (`add` = green pulse +, `bypass` = amber dashed -). */
  stackPreviewState?: StackPreviewState;
  renderPart?: 'both' | 'path' | 'label';
  /** Current camera scale; drives level-of-detail for labels and stroke widths. */
  zoomScale?: number;
  /** CAD Studio optional controls. */
  explodeFactor?: number;
  showHeatsink?: boolean;
  xrayMode?: boolean;
  showCalloutLabels?: boolean;
  showSpecLayers?: boolean;
  livePacketsActive?: boolean;
  cadViewPreset?: CadViewPresetKind;
  /** Called with the representative bus id when no `onEdgeClick` is supplied. */
  onSelect: (linkId: string) => void;
  /** Rich click handler (receives the whole, possibly aggregated, edge). */
  onEdgeClick?: (edge: IsoLayoutEdge, event: React.MouseEvent) => void;
  /** Called with the drawn edge id (`edge.id`). */
  onHoverChange: (edgeId: string | null) => void;
  /** Optional wire hover callback reporting the hovered representative BusLink up to IsoCanvas. */
  onHoverWire?: (bus: BusLink | null) => void;
}

export interface MediumTraceRenderOptions {
  svgPath: string;
  medium: InterconnectMedium;
  dominantPlane?: PlaneId;
  strokeColor: string;
  coreBgColor: string;
  shadowColor: string;
  baseWidth: number;
  isHighlighted: boolean;
  isActive: boolean;
  isDimmed?: boolean;
  hasCompare: boolean;
  livePacketsActive?: boolean;
  isDark?: boolean;
  screenComp: number;
  /** Optional pre-resolved 7-family wire style (auto-derived if omitted for backward compatibility). */
  wireFamily?: WireStyleFamily;
  /** Optional direct hover state for thickening & luminous halo feedback. */
  isHovered?: boolean;
  /** Optional flag indicating Spec Lens or Directional I/O Trace color takes priority. */
  isTraceLit?: boolean;
  /** Reverse packet dot motion direction (e.g. inbound I/O trace wire). */
  reversePackets?: boolean;
}

function scaleDashArray(dashArray: string | undefined, factor: number): string | undefined {
  if (!dashArray) return undefined;
  const clamped = Math.min(1.45, Math.max(0.85, factor));
  return dashArray
    .trim()
    .split(/\s+/)
    .map((tok) => {
      const n = Number(tok);
      return Number.isFinite(n) ? (n * clamped).toFixed(1) : tok;
    })
    .join(' ');
}

function polylineLength(pts: IsoPoint[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return total;
}

/**
 * Interpolate vertical screen-space Y elevation smoothly along a cross-plane link's
 * polyline from `srcLiftY` (at start) to `dstLiftY` (at end) so elevated glass-plane
 * endpoints track Z-Stack Explode seamlessly without detached floating line ends.
 */
export function elevatePolylineY(
  pts: IsoPoint[],
  labelAnchor: IsoPoint,
  srcLiftY: number,
  dstLiftY: number,
): { pointsIso: IsoPoint[]; svgPath: string; labelAnchorIso: IsoPoint } {
  if (pts.length < 2 || (Math.abs(srcLiftY) < 0.01 && Math.abs(dstLiftY) < 0.01)) {
    return {
      pointsIso: pts,
      svgPath: pointsToSvgPath(pts, false),
      labelAnchorIso: labelAnchor,
    };
  }

  const cumDist: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cumDist.push(totalLen);
  }
  const safeTotal = Math.max(1e-3, totalLen);

  const liftedPts: IsoPoint[] = pts.map((pt, idx) => {
    const t = totalLen > 1e-3 ? cumDist[idx] / safeTotal : idx / Math.max(1, pts.length - 1);
    const dy = srcLiftY + (dstLiftY - srcLiftY) * t;
    return { x: pt.x, y: pt.y + dy };
  });

  // Project labelAnchor onto closest segment to derive its matching elevation fraction
  let bestDistSq = Number.POSITIVE_INFINITY;
  let bestFrac = 0.5;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLenSq = dx * dx + dy * dy;
    const segT =
      segLenSq > 1e-6
        ? Math.max(0, Math.min(1, ((labelAnchor.x - a.x) * dx + (labelAnchor.y - a.y) * dy) / segLenSq))
        : 0;
    const px = a.x + dx * segT;
    const py = a.y + dy * segT;
    const distSq = (labelAnchor.x - px) ** 2 + (labelAnchor.y - py) ** 2;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      const segLen = Math.sqrt(segLenSq);
      bestFrac = totalLen > 1e-3 ? (cumDist[i - 1] + segLen * segT) / safeTotal : 0.5;
    }
  }
  const labelDy = srcLiftY + (dstLiftY - srcLiftY) * bestFrac;

  return {
    pointsIso: liftedPts,
    svgPath: pointsToSvgPath(liftedPts, false),
    labelAnchorIso: { x: labelAnchor.x, y: labelAnchor.y + labelDy },
  };
}

/**
 * Unified polyline elevator handling BOTH Z-stacked isometric tier floor risers
 * (`edge.floorRiserWaypoints`) and L1 floating glass cross-plane links (`edge.isCrossPlaneLink`).
 */
export function resolveEdgeLiftedGeometry(
  edge: IsoLayoutEdge,
  explodeFactor: number,
  cadViewPreset: CadViewPresetKind = 'isometric',
): { pointsIso: IsoPoint[]; svgPath: string; labelAnchorIso: IsoPoint } {
  if (edge.floorRiserWaypoints && edge.floorRiserWaypoints.length >= 2) {
    const liftedPts: IsoPoint[] = edge.floorRiserWaypoints.map((wp) => ({
      x: wp.pt.x,
      y:
        wp.pt.y +
        computeStackFloorLiftY(wp.floorLevel, edge.stackFloorHeight, explodeFactor, cadViewPreset),
    }));

    // Anchor label cleanly at the midpoint of the vertical riser segment (when crossing floors)
    let labelAnchorIso: IsoPoint | null = null;
    for (let i = 0; i < edge.floorRiserWaypoints.length - 1; i++) {
      if (edge.floorRiserWaypoints[i].floorLevel !== edge.floorRiserWaypoints[i + 1].floorLevel) {
        labelAnchorIso = {
          x: (liftedPts[i].x + liftedPts[i + 1].x) * 0.5,
          y: (liftedPts[i].y + liftedPts[i + 1].y) * 0.5 + (edge.trunkLabelOffsetY ?? 0),
        };
        break;
      }
    }
    if (!labelAnchorIso) {
      const baseLift = computeStackFloorLiftY(
        edge.floorRiserWaypoints[0].floorLevel,
        edge.stackFloorHeight,
        explodeFactor,
        cadViewPreset,
      );
      labelAnchorIso = {
        x: edge.labelAnchorIso.x,
        y: edge.labelAnchorIso.y + baseLift,
      };
    }

    return {
      pointsIso: liftedPts,
      svgPath: pointsToSvgPath(liftedPts, false),
      labelAnchorIso,
    };
  }

  if (edge.isCrossPlaneLink) {
    const srcLiftY = edge.sourceIsFloating
      ? computeFloatingPlaneLiftY(
          edge.sourceElevationTier ?? 1,
          edge.sourceFloatingLiftPx,
          explodeFactor,
          cadViewPreset,
        )
      : 0;
    const dstLiftY = edge.targetIsFloating
      ? computeFloatingPlaneLiftY(
          edge.targetElevationTier ?? 1,
          edge.targetFloatingLiftPx,
          explodeFactor,
          cadViewPreset,
        )
      : 0;
    return elevatePolylineY(edge.pointsIso, edge.labelAnchorIso, srcLiftY, dstLiftY);
  }

  return {
    pointsIso: edge.pointsIso,
    svgPath: edge.svgPath,
    labelAnchorIso: edge.labelAnchorIso,
  };
}

/**
 * Renders 7-family color + line-pattern hardware traces (twin-rail PCIe, dual-track
 * Memory/SoC, wide emerald Flash/Die-to-Die ribbon, short-dash Control/IPC, dash-dot
 * OOB/SMBus, dotted Security/Crypto chain, and ticked Power/PLP rail) with semantic
 * live packet dots streaming along active paths.
 */
export function renderMediumStyledTrace({
  svgPath,
  medium,
  dominantPlane = 'in-band-data',
  strokeColor,
  coreBgColor,
  shadowColor,
  baseWidth,
  isHighlighted,
  isActive,
  isDimmed = false,
  hasCompare,
  livePacketsActive = true,
  isDark = false,
  screenComp,
  wireFamily,
  isHovered = false,
  isTraceLit = false,
  reversePackets = false,
}: MediumTraceRenderOptions): React.ReactNode {
  const theme = isDark ? 'dark' : 'light';
  const family =
    wireFamily ??
    resolveWireStyleFamily(
      { plane: dominantPlane, medium, label: '', protocolLayers: [] },
      theme,
    );

  const overrideColor = hasCompare || isTraceLit;
  const primaryColor = overrideColor ? strokeColor : family.color;
  const accentColor = overrideColor ? '#FFFFFF' : family.accentColor;
  const glowRgba = overrideColor ? hexToRgba(strokeColor, 0.56) : family.glow;

  const dielectricChannel = isDark ? '#111827' : coreBgColor;
  const traceW = Math.max(1.5, baseWidth);
  const dashScale = Math.min(1.4, Math.max(0.9, screenComp));

  const isMultiTrack =
    family.pattern === 'twin-rail' ||
    family.pattern === 'dual-track' ||
    family.pattern === 'wide-ribbon';

  const shouldStreamPackets = isActive || (livePacketsActive && !isDimmed);
  const dotScale = Math.min(1.42, Math.max(0.84, screenComp * (isActive ? 1.14 : 0.92)));
  const animDur = isActive ? 1.25 : 2.1;
  const packetOffsets = isMultiTrack ? [0, animDur * 0.34, animDur * 0.68] : [0, animDur * 0.5];

  const glowFilter = isHovered
    ? `drop-shadow(0 0 6px ${glowRgba})`
    : isActive
      ? `drop-shadow(0 0 6px ${glowRgba})`
      : isHighlighted
        ? `drop-shadow(0 0 4px ${hexToRgba(primaryColor, 0.44)})`
        : undefined;

  const shadowWidth =
    family.pattern === 'wide-ribbon'
      ? traceW * 1.85 + 1.4
      : family.pattern === 'twin-rail' || family.pattern === 'dual-track'
        ? traceW * 1.55 + 1.2
        : traceW * 1.3 + 1.0;

  return (
    <>
      {/* Subtle floor shadow under PCB trace */}
      <path
        d={svgPath}
        fill="none"
        stroke={shadowColor}
        strokeWidth={shadowWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(0, 1.4)"
        opacity={isDark ? 0.34 : 0.14}
      />

      {family.pattern === 'wide-ribbon' ? (
        /* Flash / Die-to-Die: Wide Emerald Solid Ribbon */
        <g style={{ filter: glowFilter }}>
          <path
            d={svgPath}
            fill="none"
            stroke={hexToRgba(primaryColor, isDark ? 0.28 : 0.2)}
            strokeWidth={traceW * 1.88}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={svgPath}
            fill="none"
            stroke={primaryColor}
            strokeWidth={traceW * 1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 1 : 0.96}
          />
          <path
            d={svgPath}
            fill="none"
            stroke={dielectricChannel}
            strokeWidth={traceW * 0.64}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.92}
          />
          <path
            d={svgPath}
            fill="none"
            stroke={isActive ? accentColor : primaryColor}
            strokeWidth={Math.max(0.85, traceW * 0.3)}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.98}
          />
        </g>
      ) : family.pattern === 'twin-rail' ? (
        /* PCIe / High-Speed Data: Solid Cobalt Twin-Rail */
        <g style={{ filter: glowFilter }}>
          <path
            d={svgPath}
            fill="none"
            stroke={hexToRgba(primaryColor, isDark ? 0.24 : 0.14)}
            strokeWidth={traceW * 1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={svgPath}
            fill="none"
            stroke={primaryColor}
            strokeWidth={traceW * 1.45}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 1 : 0.96}
          />
          <path
            d={svgPath}
            fill="none"
            stroke={dielectricChannel}
            strokeWidth={Math.max(0.95, traceW * 0.44)}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.95}
          />
        </g>
      ) : family.pattern === 'dual-track' ? (
        /* Memory / SoC Fabric: Solid Deep Teal Dual-Track */
        <g style={{ filter: glowFilter }}>
          <path
            d={svgPath}
            fill="none"
            stroke={hexToRgba(primaryColor, isDark ? 0.2 : 0.13)}
            strokeWidth={traceW * 1.65}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={svgPath}
            fill="none"
            stroke={primaryColor}
            strokeWidth={traceW * 1.36}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 1 : 0.95}
          />
          <path
            d={svgPath}
            fill="none"
            stroke={dielectricChannel}
            strokeWidth={Math.max(0.82, traceW * 0.38)}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.94}
          />
        </g>
      ) : family.pattern === 'power-ticks' ? (
        /* Power / PLP Rail: Thick Solid Coral-Orange Rail + Subtle Voltage Ticks */
        <g style={{ filter: glowFilter }}>
          <path
            d={svgPath}
            fill="none"
            stroke={hexToRgba(primaryColor, isDark ? 0.26 : 0.18)}
            strokeWidth={traceW * 1.65}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={svgPath}
            fill="none"
            stroke={primaryColor}
            strokeWidth={traceW * 1.1}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 1 : 0.96}
          />
          <path
            d={svgPath}
            fill="none"
            stroke={isDark ? '#FEF3C7' : '#FFF7ED'}
            strokeWidth={traceW * 1.48}
            strokeDasharray={`${(1.4 * dashScale).toFixed(1)} ${(9.6 * dashScale).toFixed(1)}`}
            strokeLinecap="butt"
            strokeLinejoin="round"
            strokeOpacity={isDark ? 0.78 : 0.72}
          />
        </g>
      ) : family.pattern === 'dotted-chain' ? (
        /* Security / Crypto: Royal Violet Dotted Chain */
        <g style={{ filter: glowFilter }}>
          <path
            d={svgPath}
            fill="none"
            stroke={hexToRgba(primaryColor, isDark ? 0.22 : 0.13)}
            strokeWidth={traceW * 1.45}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={svgPath}
            fill="none"
            stroke={primaryColor}
            strokeWidth={traceW * 1.08}
            strokeDasharray={scaleDashArray(family.dashArray ?? '2.5 3.5', dashScale)}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 1 : 0.96}
          />
        </g>
      ) : family.pattern === 'dash-dot' ? (
        /* OOB / SMBus / MCTP: Warm Amber Long Dash-Dot */
        <g style={{ filter: glowFilter }}>
          <path
            d={svgPath}
            fill="none"
            stroke={hexToRgba(primaryColor, isDark ? 0.18 : 0.11)}
            strokeWidth={traceW * 1.38}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={svgPath}
            fill="none"
            stroke={primaryColor}
            strokeWidth={traceW * 1.04}
            strokeDasharray={scaleDashArray(family.dashArray ?? '10 4 2 4', dashScale)}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 1 : 0.95}
          />
        </g>
      ) : (
        /* Control / Admin / IPC: Magenta-Pink Crisp Short Dash */
        <g style={{ filter: glowFilter }}>
          <path
            d={svgPath}
            fill="none"
            stroke={hexToRgba(primaryColor, isDark ? 0.18 : 0.11)}
            strokeWidth={traceW * 1.38}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={svgPath}
            fill="none"
            stroke={primaryColor}
            strokeWidth={traceW * 1.04}
            strokeDasharray={scaleDashArray(family.dashArray ?? '6 3.5', dashScale)}
            strokeLinecap={family.strokeLinecap ?? 'butt'}
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 1 : 0.95}
          />
        </g>
      )}

      {/* Bright Glowing Semantic Packet Dots Streaming Smoothly Along Active / Live Traces */}
      {shouldStreamPackets &&
        packetOffsets.map((delaySec, pIdx) => (
          <g key={`pkt-dot-${pIdx}`} pointerEvents="none">
            <g>
              <circle cx={0} cy={0} r={4.6 * dotScale} fill={primaryColor} opacity={0.3} />
              <circle
                cx={0}
                cy={0}
                r={2.7 * dotScale}
                fill={primaryColor}
                stroke={accentColor}
                strokeWidth={0.75 * dotScale}
              />
              <circle cx={0} cy={0} r={1.05 * dotScale} fill="#FFFFFF" />
              <animateMotion
                path={svgPath}
                dur={`${animDur.toFixed(2)}s`}
                begin={`-${delaySec.toFixed(2)}s`}
                repeatCount="indefinite"
                keyPoints={reversePackets ? '1;0' : undefined}
                keyTimes={reversePackets ? '0;1' : undefined}
                calcMode={reversePackets ? 'linear' : undefined}
              />
            </g>
          </g>
        ))}
    </>
  );
}

function arrowTransformAt(pts: IsoPoint[], atEnd: boolean, scale: number): string | null {
  if (pts.length < 2) return null;
  const ordered = atEnd ? pts : [...pts].reverse();
  const end = ordered[ordered.length - 1];
  let prev = ordered[ordered.length - 2];
  for (let i = ordered.length - 2; i >= 0; i--) {
    if (Math.hypot(end.x - ordered[i].x, end.y - ordered[i].y) > 0.5) {
      prev = ordered[i];
      break;
    }
  }
  const angleDeg = (Math.atan2(end.y - prev.y, end.x - prev.x) * 180) / Math.PI;
  return `translate(${end.x.toFixed(2)}, ${end.y.toFixed(2)}) rotate(${angleDeg.toFixed(1)}) scale(${scale.toFixed(3)})`;
}

export const IsoLink: React.FC<IsoLinkProps> = ({
  edge,
  theme,
  isActive,
  isSelected,
  isHovered,
  isDimmed,
  isConnectedHover = false,
  compareRole = null,
  flowLinkRole = 'none',
  flowSpotlightMode = 'none',
  flowDirectionForward = null,
  activeBusOverride = null,
  suppressDefaultPackets = false,
  traceDirection = null,
  tracePortNumber = null,
  lensGlowColor = null,
  traceDimmed = false,
  portAnchorPoint = null,
  traceFocusEnd = null,
  calmRestingOpacity,
  isMacroLevel = false,
  stackLinkState = 'none',
  stackPreviewState = 'none',
  renderPart = 'both',
  zoomScale = 1,
  explodeFactor = 0,
  showCalloutLabels = true,
  showSpecLayers = true,
  livePacketsActive = true,
  cadViewPreset = 'isometric',
  onSelect,
  onEdgeClick,
  onHoverChange,
  onHoverWire,
}) => {
  const isCrossPlane = Boolean(edge.isCrossPlaneLink);
  const { bus: defaultBus, svgPath, count, dominantPlane, pointsIso } = edge;
  const bus = activeBusOverride ?? defaultBus;
  if (!svgPath || pointsIso.length < 2) return null;

  const traceColor = lensGlowColor
    ? lensGlowColor
    : traceDirection
      ? DIRECTION_COLORS[traceDirection]
      : null;
  const isTraceLit = Boolean(traceColor);

  const isPreviewAdd = stackPreviewState === 'add';
  const isPreviewBypass = stackPreviewState === 'bypass';
  const hasStackPreview = isPreviewAdd || isPreviewBypass;

  // Hide cross-plane holographic links cleanly when SW & Spec Glass is toggled OFF (unless active/selected/lit by lens or trace or stack preview)
  if (
    isCrossPlane &&
    !showSpecLayers &&
    !isActive &&
    !isSelected &&
    !isTraceLit &&
    !hasStackPreview &&
    flowLinkRole !== 'prev-ghost' &&
    flowLinkRole !== 'next-preview'
  ) {
    return null;
  }

  // Hide inactive non-flow wires completely when Focus mode has hidden inactive wires toggled ON
  if (
    flowLinkRole === 'inactive' &&
    flowSpotlightMode === 'focus-hidden' &&
    !isHovered &&
    !isSelected &&
    !isTraceLit &&
    !compareRole
  ) {
    return null;
  }

  const palette = CANVAS_PALETTE[theme];
  const isDark = theme === 'dark';
  const medium = activeBusOverride ? resolveBusMedium(activeBusOverride) : (edge.medium ?? resolveBusMedium(bus));
  const rawWireFamily = resolveWireStyleFamily(
    {
      plane: bus.plane ?? dominantPlane,
      medium,
      label: bus.label,
      protocolLayers: bus.protocolLayers,
      interconnectType: bus.interconnectType,
    },
    theme,
  );
  // Apply crisp untangled unified schematic channel grammar (`data`, `control`, `oob-security`, `spec-governance`)
  const channelKind = edge.channelKind;
  const wireFamily: WireStyleFamily =
    channelKind === 'control'
      ? {
          ...rawWireFamily,
          color: isDark ? '#22D3EE' : '#0891B2',
          dashArray: '8 4',
          pattern: 'short-dash',
        }
      : channelKind === 'oob-security'
        ? {
            ...rawWireFamily,
            dashArray: '3 3',
            pattern: 'dotted-chain',
          }
        : channelKind === 'spec-governance'
          ? {
              ...rawWireFamily,
              color: isDark ? '#A78BFA' : '#7C3AED',
              dashArray: '5 4',
              pattern: 'short-dash',
            }
          : rawWireFamily;
  const pkt = resolveCadPacketColor(dominantPlane, medium);
  const strokeColor = compareRole
    ? COMPARE_THEME[compareRole]
    : traceColor ?? wireFamily.color;
  const isTierTrunk = Boolean(edge.isTierTrunk);
  const isHighlighted =
    isActive || isSelected || isHovered || isConnectedHover || Boolean(compareRole) || isTraceLit;
  const isAggregated = count > 1;

  // Elevate floor-riser waypoints OR cross-plane floating-glass links smoothly with Z-Stack Explode
  const elevated = resolveEdgeLiftedGeometry(edge, explodeFactor, cadViewPreset);
  const effectivePointsIso = elevated.pointsIso;
  const effectiveSvgPath = elevated.svgPath;
  const effectiveLabelAnchor = elevated.labelAnchorIso;

  const isStackBypassed = stackLinkState === 'bypassed';
  const isStackBypassedHairline =
    isStackBypassed && !isHovered && !isSelected && !isTraceLit && !compareRole;
  const isFlowHairline =
    flowLinkRole === 'inactive' &&
    flowSpotlightMode === 'focus-hairline' &&
    !isHovered &&
    !isSelected &&
    !isTraceLit &&
    !compareRole;
  const isFlowPrevGhost = flowLinkRole === 'prev-ghost' && !isActive && !isSelected && !isTraceLit;
  const isFlowNextPreview = flowLinkRole === 'next-preview' && !isActive && !isSelected && !isTraceLit;
  const isRestingWire =
    !isHighlighted &&
    !hasStackPreview &&
    !isStackBypassed &&
    !isFlowHairline &&
    !isFlowPrevGhost &&
    !isFlowNextPreview &&
    !traceDimmed &&
    !isDimmed;

  const screenComp = Math.min(1.58, Math.max(1, 0.72 / Math.max(0.08, zoomScale)));
  const bundleBonus = isAggregated ? Math.min(0.75, Math.log2(count) * 0.25) : 0;
  const hoverWidthBoost = isHovered ? 1.6 : 0;
  const activeFlowBoost = flowLinkRole === 'active' ? 0.85 : 0;
  const stateWidthBoost =
    isActive || isTraceLit ? 0.55 + activeFlowBoost : isSelected ? 0.45 : isConnectedHover ? 0.3 : 0;
  const restingWidthFactor = isRestingWire ? 0.85 : 1;
  const baseWidth =
    (wireFamily.width + bundleBonus + stateWidthBoost + hoverWidthBoost) *
    screenComp *
    restingWidthFactor;
  const arrowScale = Math.min(
    2.05,
    screenComp * (flowLinkRole === 'active' ? 1.32 : isTraceLit ? 1.24 : isAggregated ? 1.1 : 1),
  );

  // Orient directional I/O trace arrows, primary Band A spine arrows & flow step hop arrows accurately
  const traceFlowForward =
    traceDirection === 'in'
      ? traceFocusEnd === 'target'
      : traceDirection === 'out'
        ? traceFocusEnd !== 'target'
        : true;

  const isPrimaryDataSpine = Boolean(edge.isPrimarySpine || edge.isNandFlashBus);
  const showEndArrow = isTraceLit
    ? traceDirection === 'bi' || (traceDirection !== null && traceFlowForward)
    : flowLinkRole === 'active' || isFlowPrevGhost || isFlowNextPreview
      ? flowDirectionForward !== false
      : isHighlighted || isPrimaryDataSpine;
  const showStartArrow = isTraceLit
    ? traceDirection === 'bi' || (traceDirection !== null && !traceFlowForward)
    : flowLinkRole === 'active' || isFlowPrevGhost || isFlowNextPreview
      ? flowDirectionForward === false
      : (isHighlighted || isPrimaryDataSpine) && edge.bidirectional;

  const endArrow = showEndArrow ? arrowTransformAt(effectivePointsIso, true, arrowScale) : null;
  const startArrow = showStartArrow ? arrowTransformAt(effectivePointsIso, false, arrowScale) : null;
  const startPt = effectivePointsIso[0];
  const endPt = effectivePointsIso[effectivePointsIso.length - 1];

  const showPath = renderPart === 'both' || renderPart === 'path';
  const showLabel = renderPart === 'both' || renderPart === 'label';

  // Declutter resting link callouts:
  // - 0 resting labels on internal wires; ONLY primary inter-assembly spine highways show concise resting badges
  // - Hovering, selecting, or activating a flow step always reveals the exact interconnect badge!
  const traceLen = polylineLength(effectivePointsIso);
  const isMajorSpineHighway =
    isPrimaryDataSpine ||
    (isMacroLevel &&
      !isCrossPlane &&
      traceLen >= 72 &&
      (count >= 2 || dominantPlane === 'in-band-data'));

  const showText =
    isStackBypassed || isFlowHairline || isFlowPrevGhost || isFlowNextPreview
      ? isHovered || isSelected
      : traceDimmed
        ? isHovered || isSelected
        : isHighlighted
          ? true
          : isTierTrunk
            ? showCalloutLabels && !isDimmed && zoomScale >= 0.65
            : showCalloutLabels &&
              zoomScale >= LOD_EDGE_LABEL_MIN_SCALE &&
              !edge.labelHiddenByCollision &&
              isMajorSpineHighway;

  const showQuietBundleDot = false;

  const compactTrunkTag =
    wireFamily.id === 'control-ipc'
      ? 'Ctrl'
      : wireFamily.id === 'pcie-data'
        ? 'PCIe'
        : wireFamily.id === 'memory-soc'
          ? 'Mem'
          : wireFamily.id === 'flash-media'
            ? 'Flash'
            : wireFamily.id === 'oob-sideband'
              ? 'OOB'
              : wireFamily.id === 'security-crypto'
                ? 'Sec'
                : wireFamily.id === 'power-rail'
                  ? 'Pwr'
                  : wireFamily.shortLabel;
  const isStackedRiserTrunk = isTierTrunk && Boolean(edge.floorRiserWaypoints?.length);

  const rawLabelText = activeBusOverride
    ? truncateText(formatBusInterconnectBadge(activeBusOverride, 20), 20)
    : isStackedRiserTrunk && !isHighlighted
      ? compactTrunkTag
      : isTierTrunk
        ? truncateText(edge.interconnectBadge || wireFamily.shortLabel, 14)
        : isHighlighted
          ? truncateText(edge.interconnectBadge || formatBusInterconnectBadge(bus, 20), 20)
          : formatCompactCadTracePill(bus, 15);
  const labelText = rawLabelText.replace(/\b([A-Za-z0-9-]+)\s+\1\b/gi, '$1');

  const extraCountText = isAggregated ? (isTierTrunk ? `×${count}` : `+${count - 1}`) : '';
  const countWidth = isAggregated ? Math.max(19, extraCountText.length * 5.8 + 7) : 0;
  const textWidth = Math.min(116, Math.max(isStackedRiserTrunk && !isHighlighted ? 20 : 30, labelText.length * 5.25 + 4));
  const pillHeight = isTierTrunk ? 18 : 17;
  const pillWidth = Math.min(144, 14 + textWidth + (isAggregated ? countWidth + 4 : 4));
  const labelFactor = lodLabelFactor(
    zoomScale,
    isTierTrunk ? 8.8 : 8.3,
    isTierTrunk ? 1.68 : 1.44,
    isTierTrunk ? 9.8 : 9.0,
  );
  const portBadgeFactor = lodLabelFactor(zoomScale, 10.5, 1.42, 10.4);

  const effectivePortBadgeAnchor: IsoPoint | null =
    tracePortNumber != null && traceDirection != null
      ? portAnchorPoint ??
        samplePointAlongPolyline(effectivePointsIso, traceFocusEnd !== 'target', 52, 0.18, 0.55)
      : null;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onEdgeClick) {
      onEdgeClick(edge, e);
    } else {
      onSelect(bus.id);
    }
  };

  const defaultCalmOpacity =
    channelKind === 'data'
      ? isPrimaryDataSpine
        ? isDark
          ? 0.94
          : 0.9
        : isDark
          ? 0.3
          : 0.24
      : channelKind === 'control'
        ? edge.labelHiddenByCollision
          ? isDark
            ? 0.36
            : 0.32
          : 0.38
        : channelKind === 'oob-security'
          ? 0.22
          : channelKind === 'spec-governance'
            ? 0.56
            : isMajorSpineHighway
              ? isDark
                ? 0.5
                : 0.42
              : isDark
                ? 0.44
                : 0.37;

  const groupOpacity = isPreviewAdd
    ? 1
    : isPreviewBypass
      ? 0.96
      : isStackBypassed
        ? isHovered || isSelected
          ? 0.72
          : 0.08
        : isHovered
          ? 1
          : isFlowHairline
            ? 0.17
            : isFlowPrevGhost
              ? 0.34
              : isFlowNextPreview
                ? 0.5
                : traceDimmed
                  ? 0.14
                  : isCrossPlane
                    ? isHighlighted
                      ? 1
                      : isDimmed
                        ? 0.14
                        : isDark
                          ? 0.34
                          : 0.28
                    : isDimmed
                      ? isTierTrunk
                        ? 0.16
                        : 0.32
                      : isHighlighted
                        ? 1
                        : calmRestingOpacity !== undefined
                          ? calmRestingOpacity
                          : defaultCalmOpacity;

  const shouldAnimateInteractivePackets =
    !suppressDefaultPackets &&
    livePacketsActive &&
    !isStackBypassed &&
    !isPreviewBypass &&
    !traceDimmed &&
    (isActive ||
      isHovered ||
      isConnectedHover ||
      isSelected ||
      isPreviewAdd ||
      (isTraceLit && traceDirection !== null));

  const crossPlaneRestingStroke = 1.1 * Math.min(1.25, screenComp);
  const crossPlaneStrokeWidth = isHovered
    ? (1.25 + 1.6) * Math.min(1.3, screenComp)
    : isHighlighted
      ? Math.max(2.3, (1.25 + 0.95) * screenComp)
      : crossPlaneRestingStroke;
  const crossPlaneDashArray = isHighlighted
    ? `${(4.2 * screenComp).toFixed(1)} ${(3.6 * screenComp).toFixed(1)}`
    : `${(2.5 * Math.min(1.2, screenComp)).toFixed(1)} ${(4.5 * Math.min(1.2, screenComp)).toFixed(1)}`;
  const viaStrokeColor = shadeHexColor(strokeColor, isDark ? -0.35 : -0.32);

  return (
    <g
      data-link-id={bus.id}
      data-edge-id={edge.id}
      data-edge-count={count}
      data-edge-medium={medium}
      data-wire-family={wireFamily.id}
      data-channel-kind={channelKind ?? undefined}
      data-primary-spine={isPrimaryDataSpine ? 'true' : undefined}
      data-nand-flash-bus={edge.isNandFlashBus ? 'true' : undefined}
      data-tier-trunk={isTierTrunk ? 'true' : undefined}
      data-cross-plane-link={isCrossPlane ? 'true' : undefined}
      data-edge-active={isActive ? 'true' : undefined}
      data-flow-link-role={flowLinkRole !== 'none' ? flowLinkRole : undefined}
      data-stack-link-state={stackLinkState !== 'none' ? stackLinkState : undefined}
      data-stack-preview={hasStackPreview ? stackPreviewState : undefined}
      data-trace-direction={traceDirection ?? undefined}
      data-trace-port={tracePortNumber != null ? tracePortNumber : undefined}
      style={{
        cursor: 'pointer',
        opacity: groupOpacity,
        transition: 'opacity 180ms ease',
      }}
      onClick={handleClick}
      onMouseEnter={() => {
        onHoverChange(edge.id);
        onHoverWire?.(bus);
      }}
      onMouseLeave={() => {
        onHoverChange(null);
        onHoverWire?.(null);
      }}
    >
      {showPath && (
        <>
          <path
            d={effectiveSvgPath}
            fill="none"
            stroke="transparent"
            strokeWidth={isFlowHairline || isStackBypassedHairline ? 8 : Math.max(16, baseWidth * 3.4)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {isStackBypassed && !hasStackPreview ? (
            /* Ultra-faint hairline for stack-bypassed wires (packet animations strictly stopped!) */
            <path
              d={effectiveSvgPath}
              fill="none"
              stroke={
                isHovered || isSelected
                  ? isDark
                    ? '#F59E0B'
                    : '#D97706'
                  : isDark
                    ? '#64748B'
                    : '#94A3B8'
              }
              strokeWidth={
                isHovered || isSelected
                  ? Math.max(1.5, 1.35 * screenComp)
                  : Math.min(1.0, 0.78 * screenComp)
              }
              strokeDasharray={isHovered || isSelected ? '5 3' : '3.5 3.5'}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : isFlowHairline ? (
            /* Collapsed thin faint hairline for non-active wires during Step Focus */
            <path
              d={effectiveSvgPath}
              fill="none"
              stroke={isDark ? '#64748B' : '#94A3B8'}
              strokeWidth={Math.min(1.05, 0.78 * screenComp)}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : isFlowPrevGhost ? (
            /* Previous step path rendered as a faint ghost trail */
            <>
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={hexToRgba(strokeColor, isDark ? 0.24 : 0.2)}
                strokeWidth={Math.max(4.5, 4.2 * screenComp)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={isDark ? '#94A3B8' : strokeColor}
                strokeWidth={Math.max(1.8, 1.9 * screenComp)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {endArrow && (
                <polygon
                  points="-6,-3.2 1.2,0 -6,3.2"
                  fill={isDark ? '#94A3B8' : strokeColor}
                  transform={endArrow}
                />
              )}
              {startArrow && (
                <polygon
                  points="-6,-3.2 1.2,0 -6,3.2"
                  fill={isDark ? '#94A3B8' : strokeColor}
                  transform={startArrow}
                />
              )}
            </>
          ) : isFlowNextPreview ? (
            /* Next step path rendered as a crisp dotted preview */
            <>
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={strokeColor}
                strokeWidth={Math.max(2.0, 2.1 * screenComp)}
                strokeDasharray={`${(2.4 * screenComp).toFixed(1)} ${(5.2 * screenComp).toFixed(1)}`}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {endArrow && (
                <polygon
                  points="-6.5,-3.6 1.2,0 -6.5,3.6"
                  fill={isDark ? '#0F172A' : '#FFFFFF'}
                  stroke={strokeColor}
                  strokeWidth={1.3}
                  transform={endArrow}
                />
              )}
              {startArrow && (
                <polygon
                  points="-6.5,-3.6 1.2,0 -6.5,3.6"
                  fill={isDark ? '#0F172A' : '#FFFFFF'}
                  stroke={strokeColor}
                  strokeWidth={1.3}
                  transform={startArrow}
                />
              )}
            </>
          ) : (
            <>
          {(isHovered || isConnectedHover || isActive) && (
            <path
              d={effectiveSvgPath}
              fill="none"
              stroke={hexToRgba(strokeColor, isHovered ? 0.36 : isActive ? 0.34 : 0.2)}
              strokeWidth={isCrossPlane ? crossPlaneStrokeWidth + 6.5 : baseWidth * 2.1 + 5.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={isHovered || flowLinkRole === 'active' ? `url(#${ISO_SHADER_IDS.traceGlowFilter})` : undefined}
            />
          )}

          {isCrossPlane ? (
            /* Subordinate Hairline Dashed Holographic Cross-Plane Link (thickens & illuminates on hover/trace) */
            <>
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={strokeColor}
                strokeWidth={crossPlaneStrokeWidth}
                strokeDasharray={crossPlaneDashArray}
                strokeLinecap="round"
                strokeLinejoin="round"
                className={isActive ? 'iso-packet-pulse' : undefined}
                style={{
                  filter:
                    isHovered || isHighlighted
                      ? `drop-shadow(0 0 6px ${wireFamily.glow})`
                      : undefined,
                }}
              />

              {/* Delicate holographic endpoint ring pins */}
              {[startPt, endPt].map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r={
                    isHighlighted
                      ? Math.min(3.3, 2.5 * screenComp)
                      : Math.min(2.4, 1.85 * screenComp)
                  }
                  fill={isDark ? '#0F172A' : '#FFFFFF'}
                  stroke={strokeColor}
                  strokeWidth={isHighlighted ? 1.25 : 0.95}
                  pointerEvents="none"
                />
              ))}

              {/* Animated packet dot along cross-plane link ONLY when interactive (hovered/selected/active flow/preview) */}
              {shouldAnimateInteractivePackets && (
                <g pointerEvents="none">
                  <g>
                    <circle cx={0} cy={0} r={4.4 * screenComp} fill={strokeColor} opacity={0.32} />
                    <circle
                      cx={0}
                      cy={0}
                      r={2.5 * screenComp}
                      fill={strokeColor}
                      stroke={wireFamily.accentColor || pkt.core}
                      strokeWidth={0.7}
                    />
                    <circle cx={0} cy={0} r={1.0 * screenComp} fill="#FFFFFF" />
                    <animateMotion
                      path={effectiveSvgPath}
                      dur={isActive ? '1.35s' : '2.0s'}
                      repeatCount="indefinite"
                      keyPoints={isTraceLit && !traceFlowForward ? '1;0' : undefined}
                      keyTimes={isTraceLit && !traceFlowForward ? '0;1' : undefined}
                      calcMode={isTraceLit && !traceFlowForward ? 'linear' : undefined}
                    />
                  </g>
                </g>
              )}
            </>
          ) : (
            /* Bold Physical Z=0 Hardware Interconnect Wire styled via 7-Family Grammar */
            <>
              {renderMediumStyledTrace({
                svgPath: effectiveSvgPath,
                medium,
                dominantPlane,
                strokeColor,
                coreBgColor: palette.background,
                shadowColor: palette.shadow,
                baseWidth,
                isHighlighted,
                isActive: suppressDefaultPackets ? false : isActive,
                isDimmed: isDimmed || traceDimmed,
                hasCompare: Boolean(compareRole),
                livePacketsActive: shouldAnimateInteractivePackets,
                isDark,
                screenComp,
                wireFamily,
                isHovered,
                isTraceLit,
                reversePackets: isTraceLit && !traceFlowForward,
              })}

              {/* Annular Color-Keyed Solder Via Pads at Physical Endpoints */}
              {[startPt, endPt].map((pt, idx) => (
                <g
                  key={idx}
                  transform={`translate(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)}) scale(${Math.min(1.38, screenComp).toFixed(3)})`}
                  pointerEvents="none"
                >
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={4.6}
                    ry={2.7}
                    fill={strokeColor}
                    stroke={viaStrokeColor}
                    strokeWidth={0.85}
                  />
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={1.85}
                    ry={1.1}
                    fill={isDark ? '#0F172A' : '#FFFFFF'}
                  />
                </g>
              ))}
            </>
          )}

          {/* Vivid Spec Lens or Directional I/O Trace Halo + Animated Dash Flow Overlay */}
          {isTraceLit && traceColor && (
            <g pointerEvents="none" data-iso-ui="trace-wire-overlay">
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={traceColor}
                strokeWidth={Math.min(15, baseWidth * 2.4 + 4.5)}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.34}
                filter={`url(#${ISO_SHADER_IDS.traceGlowFilter})`}
              />
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={traceColor}
                strokeWidth={Math.max(2.8, baseWidth * 1.15)}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={
                  lensGlowColor || traceDirection === 'in' || traceDirection === 'out'
                    ? `${(8 * screenComp).toFixed(1)} ${(6 * screenComp).toFixed(1)}`
                    : undefined
                }
                className={
                  lensGlowColor
                    ? 'iso-trace-flow'
                    : traceDirection === 'in' || traceDirection === 'out'
                      ? traceFlowForward
                        ? 'iso-trace-flow'
                        : 'iso-trace-flow-reverse'
                      : undefined
                }
              />
            </g>
          )}

          {endArrow && (
            <polygon
              points="-7,-4 1.4,0 -7,4"
              fill={strokeColor}
              stroke={isDark ? '#0F172A' : '#FFFFFF'}
              strokeWidth={isTraceLit || flowLinkRole === 'active' ? 1.0 : 0.7}
              transform={endArrow}
            />
          )}
          {startArrow && (
            <polygon
              points="-7,-4 1.4,0 -7,4"
              fill={strokeColor}
              stroke={isDark ? '#0F172A' : '#FFFFFF'}
              strokeWidth={isTraceLit || flowLinkRole === 'active' ? 1.0 : 0.7}
              transform={startArrow}
            />
          )}
            </>
          )}
          {/* Live Stack Builder hover preview wire overlay (green pulsing add / amber dashed bypass) */}
          {isPreviewAdd && (
            <g pointerEvents="none" data-iso-ui="stack-preview-wire" data-stack-preview-kind="add">
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={isDark ? '#34D399' : '#10B981'}
                strokeWidth={Math.min(13, Math.max(7.2, baseWidth * 2.1 + 3.2))}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.32}
                className="iso-preview-add-pulse"
              />
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={isDark ? '#34D399' : '#059669'}
                strokeWidth={Math.max(2.6, baseWidth * 1.15)}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="iso-preview-add-pulse"
                style={{
                  filter: `drop-shadow(0 0 6px ${hexToRgba(isDark ? '#34D399' : '#10B981', 0.65)})`,
                }}
              />
            </g>
          )}
          {isPreviewBypass && (
            <g pointerEvents="none" data-iso-ui="stack-preview-wire" data-stack-preview-kind="bypass">
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={isDark ? '#0F172A' : '#FFFFFF'}
                strokeWidth={Math.max(3.8, baseWidth * 1.45)}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.65}
              />
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={isDark ? '#FBBF24' : '#D97706'}
                strokeWidth={Math.max(2.4, baseWidth * 1.1)}
                strokeDasharray={`${(6 * screenComp).toFixed(1)} ${(4 * screenComp).toFixed(1)}`}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.96}
              />
            </g>
          )}
        </>
      )}

      {/* Compact Counter-Transformed Floating White Callout Pill */}
      {showLabel && showText && (
        <g
          transform={`${getCadCounterTransform(effectiveLabelAnchor.x, effectiveLabelAnchor.y, cadViewPreset)} scale(${labelFactor.toFixed(3)}) translate(${(-pillWidth * 0.5).toFixed(1)}, ${(-pillHeight * 0.5).toFixed(1)})`}
        >
          <rect
            x={0}
            y={0}
            width={pillWidth}
            height={pillHeight}
            rx={pillHeight * 0.5}
            fill={isDark ? 'rgba(15, 23, 42, 0.96)' : '#FFFFFF'}
            stroke={
              isPreviewAdd
                ? isDark
                  ? '#34D399'
                  : '#059669'
                : isPreviewBypass
                  ? isDark
                    ? '#FBBF24'
                    : '#D97706'
                  : isActive || isSelected || isHovered
                    ? strokeColor
                    : isDark
                      ? '#334155'
                      : '#CBD5E1'
            }
            strokeWidth={hasStackPreview ? 1.8 : isActive ? 1.8 : isHighlighted ? 1.4 : 1.05}
            strokeDasharray={
              isPreviewBypass ? '4 2.5' : isPreviewAdd ? undefined : isCrossPlane && !isActive ? '4 2' : undefined
            }
            style={{
              filter: isDark
                ? 'drop-shadow(0 2px 6px rgba(2, 6, 23, 0.6))'
                : 'drop-shadow(0 2px 6px rgba(15, 23, 42, 0.11))',
            }}
          />

          <circle cx={8} cy={pillHeight * 0.5} r={2.7} fill={strokeColor} />

          <text
            x={14}
            y={pillHeight * 0.5 + 2.8}
            fill={isDark ? '#F8FAFC' : '#0F172A'}
            fontSize={8.3}
            fontWeight={700}
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
          >
            {labelText}
          </text>

          {isAggregated && (
            <g transform={`translate(${14 + textWidth + 1}, 2.3)`}>
              <rect
                x={0}
                y={0}
                width={countWidth}
                height={12.4}
                rx={6.2}
                fill={strokeColor}
              />
              <text
                x={countWidth * 0.5}
                y={9.0}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={7.8}
                fontWeight={700}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {extraCountText}
              </text>
            </g>
          )}
          {hasStackPreview && (
            <g
              data-iso-ui="stack-preview-tag"
              data-stack-preview-kind={stackPreviewState}
              transform={`translate(${(pillWidth - 1).toFixed(1)}, -1)`}
              pointerEvents="none"
            >
              <circle
                cx={0}
                cy={0}
                r={6.8}
                fill={isPreviewAdd ? '#059669' : '#D97706'}
                stroke={isDark ? '#0F172A' : '#FFFFFF'}
                strokeWidth={1.3}
              />
              <text
                x={0}
                y={3.3}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={10}
                fontWeight={900}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {isPreviewAdd ? '+' : '−'}
              </text>
            </g>
          )}
        </g>
      )}
      {/* Quiet count dot on non-hovered multi-bus bundles at rest (keeps blocks uncluttered while signaling clickability) */}
      {showLabel && showQuietBundleDot && (
        <g
          data-iso-ui="quiet-bundle-dot"
          transform={`${getCadCounterTransform(effectiveLabelAnchor.x, effectiveLabelAnchor.y, cadViewPreset)} scale(${Math.min(1.18, labelFactor).toFixed(3)})`}
          opacity={0.85}
        >
          <circle
            cx={0}
            cy={0}
            r={7}
            fill={isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.95)'}
            stroke={strokeColor}
            strokeWidth={1.15}
          />
          <text
            x={0}
            y={2.7}
            textAnchor="middle"
            fill={isDark ? '#E2E8F0' : '#334155'}
            fontSize={7.6}
            fontWeight={700}
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {count}
          </text>
        </g>
      )}
      {/* Compact standalone + / − tag on previewed buses whose full label pill is hidden */}
      {showLabel && !showText && hasStackPreview && (
        <g
          data-iso-ui="stack-preview-tag"
          data-stack-preview-kind={stackPreviewState}
          transform={`${getCadCounterTransform(effectiveLabelAnchor.x, effectiveLabelAnchor.y, cadViewPreset)} scale(${labelFactor.toFixed(3)})`}
          pointerEvents="none"
        >
          <circle
            cx={0}
            cy={0}
            r={7}
            fill={isPreviewAdd ? '#059669' : '#D97706'}
            stroke={isDark ? '#0F172A' : '#FFFFFF'}
            strokeWidth={1.35}
          />
          <text
            x={0}
            y={3.4}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={10.5}
            fontWeight={900}
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
          >
            {isPreviewAdd ? '+' : '−'}
          </text>
        </g>
      )}
      {/* Numbered Circular Port Badge (`①..⑨`) anchored right where the traced wire meets the focused block */}
      {showLabel &&
        tracePortNumber != null &&
        traceDirection != null &&
        effectivePortBadgeAnchor && (
          <g
            data-iso-ui="trace-port-badge"
            data-port-number={tracePortNumber}
            transform={`${getCadCounterTransform(effectivePortBadgeAnchor.x, effectivePortBadgeAnchor.y, cadViewPreset)} scale(${portBadgeFactor.toFixed(3)})`}
          >
            <circle
              cx={0}
              cy={0}
              r={9.5}
              fill={DIRECTION_COLORS[traceDirection]}
              stroke="#FFFFFF"
              strokeWidth={1.8}
              style={{
                filter: `drop-shadow(0 2px 6px ${hexToRgba(DIRECTION_COLORS[traceDirection], 0.55)})`,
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
              {tracePortNumber}
            </text>
          </g>
        )}
    </g>
  );
};
