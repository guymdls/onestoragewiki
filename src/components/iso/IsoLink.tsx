import React from 'react';
import type { IsoLayoutEdge } from '../../layout/elkIsoLayout';
import { DIRECTION_COLORS, type PortDirection } from '../../lib/specTrace';
import type { InterconnectMedium, PlaneId } from '../../schema/atlas';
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
  samplePointAlongPolyline,
  truncateText,
  type CadViewPresetKind,
  type IsoPoint,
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
 * Renders exposed burnished copper PCB microstrip traces (parallel copper lanes for
 * high-speed SerDes/memory/flash buses, crisp golden-amber copper microstrip for OOB/control)
 * with bright glowing semantic Packet Dots streaming along active / live data paths!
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
}: MediumTraceRenderOptions): React.ReactNode {
  const pkt = resolveCadPacketColor(dominantPlane, medium);
  const copperOuter = hasCompare ? strokeColor : isActive ? pkt.dot : '#D97706';
  const copperBright = hasCompare ? strokeColor : isActive ? pkt.core : '#EA580C';

  // ZERO black microstrip beds in Light theme — use crisp light dielectric separation!
  const dielectricChannel = isDark ? '#171E2B' : coreBgColor;

  const isDieInterposer = medium === 'die-interposer';
  const isMultiLane =
    medium === 'serdes-lanes' ||
    medium === 'memory-bus' ||
    medium === 'flash-channel';

  const shouldStreamPackets = isActive || (livePacketsActive && !isDimmed);
  const dotScale = Math.min(1.48, Math.max(0.9, screenComp * (isActive ? 1.18 : 0.94)));
  const animDur = isActive ? 1.25 : 2.15;
  const packetOffsets =
    isMultiLane || isDieInterposer ? [0, animDur * 0.34, animDur * 0.68] : [0, animDur * 0.5];

  const glowFilter = isActive
    ? `drop-shadow(0 0 6px ${pkt.glow})`
    : isHighlighted
      ? `drop-shadow(0 0 4px ${hexToRgba(pkt.dot, 0.42)})`
      : undefined;

  return (
    <>
      {/* Subtle floor shadow under PCB trace ribbon */}
      <path
        d={svgPath}
        fill="none"
        stroke={shadowColor}
        strokeWidth={
          isDieInterposer
            ? baseWidth * 4.2 + 1.4
            : isMultiLane
              ? baseWidth * 3.4 + 1.2
              : baseWidth * 1.6 + 1.0
        }
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(0, 1.5)"
        opacity={isDark ? 0.34 : 0.18}
      />

      {isDieInterposer ? (
        /* Wide Emerald 2.5D/3D Silicon Die-to-Die Interposer Ribbon */
        <g style={{ filter: glowFilter }}>
          <path
            d={svgPath}
            fill="none"
            stroke={hasCompare ? hexToRgba(strokeColor, 0.28) : 'rgba(16, 185, 129, 0.28)'}
            strokeWidth={baseWidth * 4.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={svgPath}
            fill="none"
            stroke={hasCompare ? strokeColor : isActive ? '#34D399' : '#059669'}
            strokeWidth={baseWidth * 3.1}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 1 : 0.95}
          />
          <path
            d={svgPath}
            fill="none"
            stroke={dielectricChannel}
            strokeWidth={baseWidth * 1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.92}
          />
          <path
            d={svgPath}
            fill="none"
            stroke={hasCompare ? strokeColor : isActive ? '#A7F3D0' : '#10B981'}
            strokeWidth={baseWidth * 1.05}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.98}
          />
        </g>
      ) : isMultiLane ? (
        <g style={{ filter: glowFilter }}>
          {/* Subtle copper-etch bed in Dark mode, soft amber-bronze rim in Light mode (never black!) */}
          <path
            d={svgPath}
            fill="none"
            stroke={isDark ? '#171E2B' : 'rgba(180, 83, 9, 0.24)'}
            strokeWidth={baseWidth * 3.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isDark ? 0.85 : 0.9}
          />
          {/* Outer parallel copper microstrip lanes (rails 1 & 4) */}
          <path
            d={svgPath}
            fill="none"
            stroke={copperOuter}
            strokeWidth={baseWidth * 3.15}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 1 : 0.94}
          />
          {/* Dielectric separation channel */}
          <path
            d={svgPath}
            fill="none"
            stroke={dielectricChannel}
            strokeWidth={baseWidth * 2.02}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.95}
          />
          {/* Inner parallel copper microstrip lanes (rails 2 & 3) */}
          <path
            d={svgPath}
            fill="none"
            stroke={isActive ? copperBright : '#F59E0B'}
            strokeWidth={baseWidth * 1.12}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 1 : 0.95}
          />
          {/* Center micro-gap creating 4 distinct parallel copper microstrip traces */}
          <path
            d={svgPath}
            fill="none"
            stroke={dielectricChannel}
            strokeWidth={Math.max(0.7, baseWidth * 0.34)}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.94}
          />
        </g>
      ) : (
        <g style={{ filter: glowFilter }}>
          {/* Subtle bronze copper-etch border */}
          <path
            d={svgPath}
            fill="none"
            stroke={isDark ? '#3E250B' : 'rgba(180, 83, 9, 0.28)'}
            strokeWidth={baseWidth * 1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.7}
          />
          {/* Crisp burnished golden-amber copper microstrip trace */}
          <path
            d={svgPath}
            fill="none"
            stroke={
              medium === 'sideband-oob' && !isActive && !hasCompare
                ? '#F59E0B'
                : isActive
                  ? pkt.dot
                  : '#EA580C'
            }
            strokeWidth={baseWidth * 1.2}
            strokeDasharray={
              medium === 'software-ipc'
                ? `${(3.2 * screenComp).toFixed(1)} ${(3.4 * screenComp).toFixed(1)}`
                : undefined
            }
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 1 : 0.94}
          />
        </g>
      )}

      {/* Bright Glowing Semantic Packet Dots Streaming Smoothly Along Copper Traces */}
      {shouldStreamPackets &&
        packetOffsets.map((delaySec, pIdx) => (
          <g key={`pkt-dot-${pIdx}`} pointerEvents="none">
            <g>
              <circle cx={0} cy={0} r={5.2 * dotScale} fill={pkt.dot} opacity={0.32} />
              <circle
                cx={0}
                cy={0}
                r={3.1 * dotScale}
                fill={pkt.dot}
                stroke={pkt.core}
                strokeWidth={0.75 * dotScale}
              />
              <circle cx={0} cy={0} r={1.2 * dotScale} fill="#FFFFFF" />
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
  const pkt = resolveCadPacketColor(dominantPlane, medium);
  const strokeColor = compareRole
    ? COMPARE_THEME[compareRole]
    : traceColor ?? pkt.dot;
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
  const bundleBonus = isAggregated ? Math.min(0.8, Math.log2(count) * 0.28) : 0;
  const baseWidth = ((isActive || isTraceLit ? 2.3 : isHighlighted ? 2.05 : 1.6) + bundleBonus) * screenComp;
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

  const groupOpacity = traceDimmed
    ? 0.14
    : isCrossPlane
      ? isHighlighted
        ? 1
        : isDimmed
          ? 0.18
          : 0.48
      : isDimmed
        ? 0.34
        : 1;

  return (
    <g
      data-link-id={bus.id}
      data-edge-id={edge.id}
      data-edge-count={count}
      data-edge-medium={medium}
      data-cross-plane-link={isCrossPlane ? 'true' : undefined}
      data-edge-active={isActive ? 'true' : undefined}
      data-trace-direction={traceDirection ?? undefined}
      data-trace-port={tracePortNumber != null ? tracePortNumber : undefined}
      style={{
        cursor: 'pointer',
        opacity: groupOpacity,
        transition: 'opacity 220ms ease',
      }}
      onClick={handleClick}
      onMouseEnter={() => onHoverChange(edge.id)}
      onMouseLeave={() => onHoverChange(null)}
    >
      {showPath && (
        <>
          <path
            d={effectiveSvgPath}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(16, baseWidth * 5)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {(isHovered || isConnectedHover || isActive) && (
            <path
              d={effectiveSvgPath}
              fill="none"
              stroke={hexToRgba(strokeColor, isActive ? 0.32 : 0.2)}
              strokeWidth={baseWidth * 3.2 + 5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {isCrossPlane ? (
            /* Subtle Refined Dashed Holographic Cross-Plane Link */
            <>
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={strokeColor}
                strokeWidth={isHighlighted ? baseWidth * 1.4 : baseWidth * 0.92}
                strokeDasharray={`${(5.2 * screenComp).toFixed(1)} ${(4.0 * screenComp).toFixed(1)}`}
                strokeLinecap="round"
                strokeLinejoin="round"
                className={isActive ? 'iso-packet-pulse' : undefined}
                style={{
                  filter: isHighlighted
                    ? `drop-shadow(0 0 6px ${pkt.glow})`
                    : undefined,
                }}
              />

              {/* Subtle holographic endpoint ring pins */}
              {[startPt, endPt].map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r={Math.min(3.4, 2.5 * screenComp)}
                  fill={isDark ? '#0F172A' : '#FFFFFF'}
                  stroke={strokeColor}
                  strokeWidth={1.25}
                  pointerEvents="none"
                />
              ))}

              {/* Animated packet dot along cross-plane link when actively highlighted */}
              {(isActive || isSelected || isHovered) && (
                <g pointerEvents="none">
                  <g>
                    <circle cx={0} cy={0} r={4.6 * screenComp} fill={strokeColor} opacity={0.32} />
                    <circle
                      cx={0}
                      cy={0}
                      r={2.6 * screenComp}
                      fill={strokeColor}
                      stroke={pkt.core}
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
            /* Bold Physical Z=0 Hardware Interconnect Wire / Copper Highway / Interposer Ribbon */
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
              })}

              {/* Annular Copper/Gold/Emerald Solder Via Pads at Physical Endpoints */}
              {[startPt, endPt].map((pt, idx) => (
                <g
                  key={idx}
                  transform={`translate(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)}) scale(${Math.min(1.38, screenComp).toFixed(3)})`}
                  pointerEvents="none"
                >
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={4.8}
                    ry={2.85}
                    fill={
                      isActive
                        ? strokeColor
                        : medium === 'die-interposer'
                          ? '#10B981'
                          : '#F59E0B'
                    }
                    stroke={medium === 'die-interposer' ? '#047857' : '#92400E'}
                    strokeWidth={0.8}
                  />
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={1.9}
                    ry={1.15}
                    fill={
                      isDark
                        ? '#0F172A'
                        : medium === 'die-interposer'
                          ? '#065F46'
                          : '#92400E'
                    }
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
                strokeWidth={baseWidth * 3.6 + 4.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.34}
                filter={`url(#${ISO_SHADER_IDS.traceGlowFilter})`}
              />
              <path
                d={effectiveSvgPath}
                fill="none"
                stroke={traceColor}
                strokeWidth={Math.max(2.8, baseWidth * 1.48)}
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
