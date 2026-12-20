import React from 'react';
import type { IsoLayoutEdge } from '../../layout/elkIsoLayout';
import { DIRECTION_COLORS, type PortDirection } from '../../lib/specTrace';
import type { BusLink, InterconnectMedium, PlaneId } from '../../schema/atlas';
import type { CompareRole } from './IsoBlock';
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
  /** Directional I/O Trace & Spec Lens highlight props (driven by traceHighlight). */
  traceDirection?: PortDirection | null;
  tracePortNumber?: number | null;
  lensGlowColor?: string | null;
  traceDimmed?: boolean;
  portAnchorPoint?: IsoPoint | null;
  /** Which visible endpoint (`source` or `target`) belongs to the traced block so arrows orient accurately. */
  traceFocusEnd?: 'source' | 'target' | null;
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

  const shouldStreamPackets = isActive || (livePacketsActive && !isDimmed && !isTraceLit);
  const dotScale = Math.min(1.42, Math.max(0.84, screenComp * (isActive ? 1.14 : 0.88)));
  const animDur = isActive ? 1.25 : 2.3;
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
  traceDirection = null,
  tracePortNumber = null,
  lensGlowColor = null,
  traceDimmed = false,
  portAnchorPoint = null,
  traceFocusEnd = null,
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
  const { bus, svgPath, labelAnchorIso, count, dominantPlane, pointsIso } = edge;
  if (!svgPath || pointsIso.length < 2) return null;

  const traceColor = lensGlowColor
    ? lensGlowColor
    : traceDirection
      ? DIRECTION_COLORS[traceDirection]
      : null;
  const isTraceLit = Boolean(traceColor);

  // Hide cross-plane holographic links cleanly when SW & Spec Glass is toggled OFF (unless active/selected/lit by lens or trace)
  if (isCrossPlane && !showSpecLayers && !isActive && !isSelected && !isTraceLit) {
    return null;
  }

  const palette = CANVAS_PALETTE[theme];
  const isDark = theme === 'dark';
  const medium = edge.medium ?? resolveBusMedium(bus);
  const wireFamily = resolveWireStyleFamily(
    {
      plane: bus.plane ?? dominantPlane,
      medium,
      label: bus.label,
      protocolLayers: bus.protocolLayers,
      interconnectType: bus.interconnectType,
    },
    theme,
  );
  const pkt = resolveCadPacketColor(dominantPlane, medium);
  const strokeColor = compareRole
    ? COMPARE_THEME[compareRole]
    : traceColor ?? wireFamily.color;
  const isHighlighted =
    isActive || isSelected || isHovered || isConnectedHover || Boolean(compareRole) || isTraceLit;
  const isAggregated = count > 1;

  // Elevate cross-plane link endpoints to match their connected floating glass planes smoothly
  const srcLiftY =
    isCrossPlane && edge.sourceIsFloating
      ? computeFloatingPlaneLiftY(
          edge.sourceElevationTier ?? 1,
          edge.sourceFloatingLiftPx,
          explodeFactor,
          cadViewPreset,
        )
      : 0;
  const dstLiftY =
    isCrossPlane && edge.targetIsFloating
      ? computeFloatingPlaneLiftY(
          edge.targetElevationTier ?? 1,
          edge.targetFloatingLiftPx,
          explodeFactor,
          cadViewPreset,
        )
      : 0;

  const elevated = isCrossPlane
    ? elevatePolylineY(pointsIso, labelAnchorIso, srcLiftY, dstLiftY)
    : { pointsIso, svgPath, labelAnchorIso };
  const effectivePointsIso = elevated.pointsIso;
  const effectiveSvgPath = elevated.svgPath;
  const effectiveLabelAnchor = elevated.labelAnchorIso;

  const screenComp = Math.min(1.58, Math.max(1, 0.72 / Math.max(0.08, zoomScale)));
  const bundleBonus = isAggregated ? Math.min(0.75, Math.log2(count) * 0.25) : 0;
  const hoverWidthBoost = isHovered ? 1.6 : 0;
  const stateWidthBoost = isActive || isTraceLit ? 0.55 : isSelected ? 0.45 : isConnectedHover ? 0.3 : 0;
  const baseWidth = (wireFamily.width + bundleBonus + stateWidthBoost + hoverWidthBoost) * screenComp;
  const arrowScale = Math.min(1.85, screenComp * (isTraceLit ? 1.24 : isAggregated ? 1.1 : 1));

  // Orient directional I/O trace arrows & animated dash flow accurately relative to the traced block!
  const traceFlowForward =
    traceDirection === 'in'
      ? traceFocusEnd === 'target'
      : traceDirection === 'out'
        ? traceFocusEnd !== 'target'
        : true;

  const showEndArrow = isTraceLit
    ? traceDirection === 'bi' || (traceDirection !== null && traceFlowForward)
    : isHighlighted;
  const showStartArrow = isTraceLit
    ? traceDirection === 'bi' || (traceDirection !== null && !traceFlowForward)
    : isHighlighted && edge.bidirectional;

  const endArrow = showEndArrow ? arrowTransformAt(effectivePointsIso, true, arrowScale) : null;
  const startArrow = showStartArrow ? arrowTransformAt(effectivePointsIso, false, arrowScale) : null;
  const startPt = effectivePointsIso[0];
  const endPt = effectivePointsIso[effectivePointsIso.length - 1];

  const showPath = renderPart === 'both' || renderPart === 'path';
  const showLabel = renderPart === 'both' || renderPart === 'label';

  // Declutter resting link callouts:
  // - Cross-plane holographic links stay quiet at rest (pill shows on hover/selection/active flow)
  // - Physical Z=0 wires show crisp resting callout pills on primary highways (copper SerDes, sideband OOB, die interposer)
  // - Dimmed wires during active I/O Trace / Spec Lens hide their resting pill so zero clutter competes!
  const traceLen = polylineLength(effectivePointsIso);
  const isPrimaryHighway =
    !isCrossPlane &&
    traceLen >= 64 &&
    (count >= 2 ||
      dominantPlane === 'in-band-data' ||
      medium === 'sideband-oob' ||
      medium === 'die-interposer');

  const showText = traceDimmed
    ? isHovered || isSelected
    : (showCalloutLabels &&
        zoomScale >= LOD_EDGE_LABEL_MIN_SCALE &&
        !edge.labelHiddenByCollision &&
        isPrimaryHighway) ||
      isHighlighted;

  const rawLabelText = isHighlighted
    ? truncateText(edge.interconnectBadge || formatBusInterconnectBadge(bus, 20), 20)
    : formatCompactCadTracePill(bus, 15);
  const labelText = rawLabelText.replace(/\b([A-Za-z0-9-]+)\s+\1\b/gi, '$1');

  const extraCountText = isAggregated ? `+${count - 1}` : '';
  const countWidth = isAggregated ? Math.max(17, extraCountText.length * 5.6 + 6) : 0;
  const textWidth = Math.min(116, Math.max(32, labelText.length * 5.1 + 4));
  const pillHeight = 17;
  const pillWidth = Math.min(142, 14 + textWidth + (isAggregated ? countWidth + 4 : 4));
  const labelFactor = lodLabelFactor(zoomScale, 8.3, 1.44, 9.0);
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

  const groupOpacity = isHovered
    ? 1
    : traceDimmed
      ? 0.14
      : isCrossPlane
        ? isHighlighted
          ? 1
          : isDimmed
            ? 0.14
            : 0.34
        : isDimmed
          ? 0.32
          : 1;

  const crossPlaneRestingStroke = 1.25 * Math.min(1.25, screenComp);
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
      data-cross-plane-link={isCrossPlane ? 'true' : undefined}
      data-edge-active={isActive ? 'true' : undefined}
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
            strokeWidth={Math.max(16, baseWidth * 3.4)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {(isHovered || isConnectedHover || isActive) && (
            <path
              d={effectiveSvgPath}
              fill="none"
              stroke={hexToRgba(strokeColor, isHovered ? 0.36 : isActive ? 0.3 : 0.2)}
              strokeWidth={isCrossPlane ? crossPlaneStrokeWidth + 6.5 : baseWidth * 2.1 + 5.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={isHovered ? `url(#${ISO_SHADER_IDS.traceGlowFilter})` : undefined}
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

              {/* Animated packet dot along cross-plane link when actively highlighted */}
              {(isActive || isSelected || isHovered) && (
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
                isActive,
                isDimmed: isDimmed || traceDimmed,
                hasCompare: Boolean(compareRole),
                livePacketsActive: livePacketsActive && !traceDimmed && !isTraceLit,
                isDark,
                screenComp,
                wireFamily,
                isHovered,
                isTraceLit,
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
              strokeWidth={isTraceLit ? 0.95 : 0.7}
              transform={endArrow}
            />
          )}
          {startArrow && (
            <polygon
              points="-7,-4 1.4,0 -7,4"
              fill={strokeColor}
              stroke={isDark ? '#0F172A' : '#FFFFFF'}
              strokeWidth={isTraceLit ? 0.95 : 0.7}
              transform={startArrow}
            />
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
              isActive || isSelected || isHovered
                ? strokeColor
                : isDark
                  ? '#334155'
                  : '#CBD5E1'
            }
            strokeWidth={isActive ? 1.8 : isHighlighted ? 1.4 : 1.05}
            strokeDasharray={isCrossPlane && !isActive ? '4 2' : undefined}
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
