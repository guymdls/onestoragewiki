import React from 'react';
import type { IsoLayoutEdge } from '../../layout/elkIsoLayout';
import type { InterconnectMedium, PlaneId } from '../../schema/atlas';
import type { CompareRole } from './IsoBlock';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  LOD_EDGE_LABEL_MIN_SCALE,
  formatBusInterconnectBadge,
  formatCompactCadTracePill,
  getCadCounterTransform,
  hexToRgba,
  lodLabelFactor,
  resolveBusMedium,
  truncateText,
  type CadViewPresetKind,
  type IsoPoint,
} from './isoMath';
import { resolveCadPacketColor } from './isoShaders';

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
  renderPart?: 'both' | 'path' | 'label';
  /** Current camera scale; drives level-of-detail for labels and stroke widths. */
  zoomScale?: number;
  /** CAD Studio optional controls. */
  explodeFactor?: number;
  showHeatsink?: boolean;
  xrayMode?: boolean;
  showCalloutLabels?: boolean;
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

  const isMultiLane =
    medium === 'serdes-lanes' ||
    medium === 'die-interposer' ||
    medium === 'memory-bus' ||
    medium === 'flash-channel';

  const shouldStreamPackets = isActive || (livePacketsActive && !isDimmed);
  const dotScale = Math.min(1.48, Math.max(0.9, screenComp * (isActive ? 1.18 : 0.94)));
  const animDur = isActive ? 1.25 : 2.15;
  const packetOffsets = isMultiLane ? [0, animDur * 0.34, animDur * 0.68] : [0, animDur * 0.5];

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
        strokeWidth={isMultiLane ? baseWidth * 3.4 + 1.2 : baseWidth * 1.6 + 1.0}
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(0, 1.5)"
        opacity={isDark ? 0.34 : 0.18}
      />

      {isMultiLane ? (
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
  renderPart = 'both',
  zoomScale = 1,
  showCalloutLabels = true,
  livePacketsActive = true,
  cadViewPreset = 'isometric',
  onSelect,
  onEdgeClick,
  onHoverChange,
}) => {
  const { bus, svgPath, labelAnchorIso, count, dominantPlane, pointsIso } = edge;
  if (!svgPath || pointsIso.length < 2) return null;

  const palette = CANVAS_PALETTE[theme];
  const isDark = theme === 'dark';
  const medium = edge.medium ?? resolveBusMedium(bus);
  const pkt = resolveCadPacketColor(dominantPlane, medium);
  const strokeColor = compareRole ? COMPARE_THEME[compareRole] : pkt.dot;
  const isHighlighted =
    isActive || isSelected || isHovered || isConnectedHover || Boolean(compareRole);
  const isAggregated = count > 1;

  const screenComp = Math.min(1.58, Math.max(1, 0.72 / Math.max(0.08, zoomScale)));
  const bundleBonus = isAggregated ? Math.min(0.8, Math.log2(count) * 0.28) : 0;
  const baseWidth = ((isActive ? 2.3 : isHighlighted ? 2.05 : 1.6) + bundleBonus) * screenComp;
  const arrowScale = Math.min(1.72, screenComp * (isAggregated ? 1.1 : 1));

  const endArrow = isHighlighted ? arrowTransformAt(pointsIso, true, arrowScale) : null;
  const startArrow =
    isHighlighted && edge.bidirectional ? arrowTransformAt(pointsIso, false, arrowScale) : null;
  const startPt = pointsIso[0];
  const endPt = pointsIso[pointsIso.length - 1];

  const showPath = renderPart === 'both' || renderPart === 'path';
  const showLabel = renderPart === 'both' || renderPart === 'label';

  // Declutter resting link callouts: show resting pills ONLY on non-colliding primary highways
  // (data highways, bundled trunks, or primary OOB SMBus trunks >= 72px long).
  // Secondary single-wire CSR/cipher/control stubs stay unobstructed until hovered/selected/active!
  const traceLen = polylineLength(pointsIso);
  const isPrimaryHighway =
    traceLen >= 72 &&
    (count >= 2 || dominantPlane === 'in-band-data' || medium === 'sideband-oob');

  const showText =
    (showCalloutLabels &&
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

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onEdgeClick) {
      onEdgeClick(edge, e);
    } else {
      onSelect(bus.id);
    }
  };

  return (
    <g
      data-link-id={bus.id}
      data-edge-id={edge.id}
      data-edge-count={count}
      data-edge-medium={medium}
      data-edge-active={isActive ? 'true' : undefined}
      style={{
        cursor: 'pointer',
        opacity: isDimmed ? 0.34 : 1,
        transition: 'opacity 220ms ease',
      }}
      onClick={handleClick}
      onMouseEnter={() => onHoverChange(edge.id)}
      onMouseLeave={() => onHoverChange(null)}
    >
      {showPath && (
        <>
          <path
            d={svgPath}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(16, baseWidth * 5)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {(isHovered || isConnectedHover || isActive) && (
            <path
              d={svgPath}
              fill="none"
              stroke={hexToRgba(strokeColor, isActive ? 0.28 : 0.18)}
              strokeWidth={baseWidth * 3.4 + 6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {renderMediumStyledTrace({
            svgPath,
            medium,
            dominantPlane,
            strokeColor,
            coreBgColor: palette.background,
            shadowColor: palette.shadow,
            baseWidth,
            isHighlighted,
            isActive,
            isDimmed,
            hasCompare: Boolean(compareRole),
            livePacketsActive,
            isDark,
            screenComp,
          })}

          {/* Annular Copper/Gold PCB Solder Via Pads at Endpoints (bronze inner hole in Light mode!) */}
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
                fill={isActive ? strokeColor : '#F59E0B'}
                stroke="#92400E"
                strokeWidth={0.8}
              />
              <ellipse
                cx={0}
                cy={0}
                rx={1.9}
                ry={1.15}
                fill={isDark ? '#0F172A' : '#92400E'}
              />
            </g>
          ))}

          {endArrow && (
            <polygon
              points="-7,-4 1.4,0 -7,4"
              fill={strokeColor}
              stroke={isDark ? '#0F172A' : '#FFFFFF'}
              strokeWidth={0.7}
              transform={endArrow}
            />
          )}
          {startArrow && (
            <polygon
              points="-7,-4 1.4,0 -7,4"
              fill={strokeColor}
              stroke={isDark ? '#0F172A' : '#FFFFFF'}
              strokeWidth={0.7}
              transform={startArrow}
            />
          )}
        </>
      )}

      {/* Compact Counter-Transformed Floating White `• PCIe 6.0 x16` / `• OOB SMBus` Pill */}
      {showLabel && showText && (
        <g
          transform={`${getCadCounterTransform(labelAnchorIso.x, labelAnchorIso.y, cadViewPreset)} scale(${labelFactor.toFixed(3)}) translate(${(-pillWidth * 0.5).toFixed(1)}, ${(-pillHeight * 0.5).toFixed(1)})`}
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
    </g>
  );
};
