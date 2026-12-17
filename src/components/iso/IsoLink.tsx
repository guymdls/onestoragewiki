import React from 'react';
import type { IsoLayoutEdge } from '../../layout/elkIsoLayout';
import type { InterconnectMedium } from '../../schema/atlas';
import type { CompareRole } from './IsoBlock';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  LOD_EDGE_LABEL_MIN_SCALE,
  PLANE_THEME,
  formatBusInterconnectBadge,
  hexToRgba,
  lodLabelFactor,
  resolveBusMedium,
  truncateText,
  type IsoPoint,
} from './isoMath';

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
  strokeColor: string;
  coreBgColor: string;
  shadowColor: string;
  baseWidth: number;
  isHighlighted: boolean;
  isActive: boolean;
  hasCompare: boolean;
  screenComp: number;
}

/**
 * Renders medium-specific multi-rail hardware traces:
 *  - `serdes-lanes` / `die-interposer`: double-rail parallel SerDes differential ribbon
 *  - `memory-bus` / `flash-channel`: triple-line parallel memory/flash bus
 *  - `on-die-crossbar`: solid bold silicon NoC trace with inner highlight filament
 *  - `sideband-oob`: crisp dashed management/control trace
 *  - `software-ipc`: pill-dotted ring/IPC trace
 */
export function renderMediumStyledTrace({
  svgPath,
  medium,
  strokeColor,
  coreBgColor,
  shadowColor,
  baseWidth,
  isHighlighted,
  isActive,
  hasCompare,
  screenComp,
}: MediumTraceRenderOptions): React.ReactNode {
  const glowFilter =
    isActive || isHighlighted
      ? `drop-shadow(0 0 5px ${hexToRgba(strokeColor, isActive ? 0.72 : 0.4)})`
      : undefined;
  const opacity = isHighlighted ? 0.96 : 0.78;

  return (
    <>
      {/* Subtle drop shadow under ribbon */}
      <path
        d={svgPath}
        fill="none"
        stroke={shadowColor}
        strokeWidth={
          medium === 'memory-bus' || medium === 'flash-channel'
            ? baseWidth * 2.5 + 1.6
            : medium === 'serdes-lanes' || medium === 'die-interposer'
              ? baseWidth * 2.1 + 1.4
              : baseWidth + 1.6
        }
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(0, 2)"
        opacity={0.4}
      />

      {(medium === 'serdes-lanes' || medium === 'die-interposer') && (
        <g style={{ filter: glowFilter }}>
          {/* Ambient SerDes ribbon bed */}
          <path
            d={svgPath}
            fill="none"
            stroke={hexToRgba(strokeColor, 0.2)}
            strokeWidth={baseWidth * 2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Outer parallel rail pair */}
          <path
            d={svgPath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={baseWidth * 2.05}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={opacity}
          />
          {/* Inner channel cutout creating crisp parallel double-rail SerDes lines */}
          <path
            d={svgPath}
            fill="none"
            stroke={coreBgColor}
            strokeWidth={Math.max(1.1, baseWidth * 0.78)}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.92}
          />
          {/* Silicon micro-bump cadence ticks for 2.5D/3D die interposer links */}
          {medium === 'die-interposer' && (
            <path
              d={svgPath}
              fill="none"
              stroke={strokeColor}
              strokeWidth={Math.max(0.9, baseWidth * 0.55)}
              strokeDasharray={`${(1.8 * screenComp).toFixed(1)} ${(4.2 * screenComp).toFixed(1)}`}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={opacity}
            />
          )}
        </g>
      )}

      {(medium === 'memory-bus' || medium === 'flash-channel') && (
        <g style={{ filter: glowFilter }}>
          {/* Outer rails (lines 1 & 3 of triple-line bus) */}
          <path
            d={svgPath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={baseWidth * 2.55}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={opacity}
          />
          {/* Dual channel cutout */}
          <path
            d={svgPath}
            fill="none"
            stroke={coreBgColor}
            strokeWidth={baseWidth * 1.48}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.93}
          />
          {/* Center rail (line 2 of triple-line bus; clocked DQS cadence for flash-channel) */}
          <path
            d={svgPath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={Math.max(1.0, baseWidth * 0.56)}
            strokeDasharray={
              medium === 'flash-channel'
                ? `${(5.5 * screenComp).toFixed(1)} ${(2.6 * screenComp).toFixed(1)}`
                : undefined
            }
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={opacity}
          />
        </g>
      )}

      {medium === 'on-die-crossbar' && (
        <g style={{ filter: glowFilter }}>
          <path
            d={svgPath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={baseWidth * 1.35}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={opacity}
          />
          <path
            d={svgPath}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={Math.max(0.8, baseWidth * 0.36)}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.38}
          />
        </g>
      )}

      {medium === 'sideband-oob' && (
        <g style={{ filter: glowFilter }}>
          {/* Faint continuous guide wire */}
          <path
            d={svgPath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={baseWidth * 0.85}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.22}
          />
          {/* Crisp dashed OOB management control trace */}
          <path
            d={svgPath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={baseWidth * 1.15}
            strokeDasharray={`${(6.5 * screenComp).toFixed(1)} ${(4.5 * screenComp).toFixed(1)}`}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={opacity}
          />
        </g>
      )}

      {medium === 'software-ipc' && (
        <g style={{ filter: glowFilter }}>
          <path
            d={svgPath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={baseWidth * 0.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.2}
          />
          <path
            d={svgPath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={baseWidth * 1.2}
            strokeDasharray={`${(2.4 * screenComp).toFixed(1)} ${(4.2 * screenComp).toFixed(1)}`}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={opacity}
          />
        </g>
      )}

      {/* Animated glowing packet pulse along active / compared links */}
      {(isActive || hasCompare) && (
        <path
          d={svgPath}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={(isActive ? 2.9 : 2.1) * screenComp}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="10 18"
          className="iso-packet-pulse"
          opacity={isActive ? 0.95 : 0.65}
          style={{
            filter: `drop-shadow(0 0 5px ${strokeColor})`,
          }}
        />
      )}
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
  onSelect,
  onEdgeClick,
  onHoverChange,
}) => {
  const { bus, svgPath, labelAnchorIso, count, dominantPlane, pointsIso } = edge;
  if (!svgPath || pointsIso.length < 2) return null;

  const palette = CANVAS_PALETTE[theme];
  const planeInfo = PLANE_THEME[dominantPlane] ?? PLANE_THEME[bus.plane];
  const strokeColor = compareRole ? COMPARE_THEME[compareRole] : planeInfo.color;
  const medium = edge.medium ?? resolveBusMedium(bus);
  const isHighlighted =
    isActive || isSelected || isHovered || isConnectedHover || Boolean(compareRole);
  const isAggregated = count > 1;

  const screenComp = Math.min(1.65, Math.max(1, 0.72 / Math.max(0.08, zoomScale)));
  const bundleBonus = isAggregated ? Math.min(0.95, Math.log2(count) * 0.35) : 0;
  const baseWidth = ((isHighlighted ? 2.25 : 1.65) + bundleBonus) * screenComp;
  const arrowScale = Math.min(1.8, screenComp * (isAggregated ? 1.12 : 1));

  const endArrow = arrowTransformAt(pointsIso, true, arrowScale);
  const startArrow = edge.bidirectional ? arrowTransformAt(pointsIso, false, arrowScale) : null;
  const startPt = pointsIso[0];
  const endPt = pointsIso[pointsIso.length - 1];

  const showPath = renderPart === 'both' || renderPart === 'path';
  const showLabel = renderPart === 'both' || renderPart === 'label';

  // Always show explicit interconnect type pills at Root and all zoom levels >= 0.14 scale,
  // hiding only dense colliding internal drilled-subzone pills until hovered/selected/active!
  const showText =
    (zoomScale >= LOD_EDGE_LABEL_MIN_SCALE && !edge.labelHiddenByCollision) || isHighlighted;

  const rawInterconnectText = edge.interconnectBadge || formatBusInterconnectBadge(bus, 23);
  const labelText = truncateText(rawInterconnectText, 23);
  // Show `+N` additional buses pill when `count > 1` (never hide interconnect name behind mute `×2`!)
  const extraCountText = isAggregated ? `+${count - 1}` : '';
  const countWidth = isAggregated ? Math.max(19, extraCountText.length * 5.9 + 8) : 0;
  const textWidth = Math.min(126, Math.max(36, labelText.length * 5.2 + 5));
  const pillHeight = 17.5;
  const pillWidth = Math.min(148, 14 + textWidth + (isAggregated ? countWidth + 4 : 4));
  const labelFactor = lodLabelFactor(zoomScale, 8.5, 1.56, 9.2);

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
      style={{
        cursor: 'pointer',
        opacity: isDimmed ? 0.35 : 1,
        transition: 'opacity 220ms ease',
      }}
      onClick={handleClick}
      onMouseEnter={() => onHoverChange(edge.id)}
      onMouseLeave={() => onHoverChange(null)}
    >
      {showPath && (
        <>
          {/* Wide invisible hit target for effortless hovering/clicking */}
          <path
            d={svgPath}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(15, baseWidth * 5)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Hover halo for connected / hovered ribbons */}
          {(isHovered || isConnectedHover) && !isActive && (
            <path
              d={svgPath}
              fill="none"
              stroke={hexToRgba(strokeColor, 0.22)}
              strokeWidth={baseWidth * 2.8 + 6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Hardware medium-styled ribbon trace */}
          {renderMediumStyledTrace({
            svgPath,
            medium,
            strokeColor,
            coreBgColor: palette.background,
            shadowColor: palette.shadow,
            baseWidth,
            isHighlighted,
            isActive,
            hasCompare: Boolean(compareRole),
            screenComp,
          })}

          {/* 3D Isometric Terminal Port Pads where traces meet blocks/zones */}
          {[startPt, endPt].map((pt, idx) => (
            <g
              key={idx}
              transform={`translate(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)}) scale(${Math.min(1.45, screenComp).toFixed(3)})`}
              pointerEvents="none"
            >
              <polygon
                points="0,-4.4 7.4,0 0,4.4 -7.4,0"
                fill={theme === 'dark' ? '#0F172A' : '#FFFFFF'}
                stroke={strokeColor}
                strokeWidth={1.35}
              />
              <polygon
                points="0,-2.1 3.5,0 0,2.1 -3.5,0"
                fill={isHighlighted ? '#FBBF24' : strokeColor}
              />
            </g>
          ))}

          {/* Directional arrowheads */}
          {endArrow && (
            <polygon points="-7,-4 1,0 -7,4" fill={strokeColor} transform={endArrow} />
          )}
          {startArrow && (
            <polygon points="-7,-4 1,0 -7,4" fill={strokeColor} transform={startArrow} />
          )}
        </>
      )}

      {/* Explicit Interconnect Type + Bandwidth/Width Badge Pill (+N when bundled) */}
      {showLabel && showText && (
        <g
          transform={`translate(${labelAnchorIso.x.toFixed(1)}, ${labelAnchorIso.y.toFixed(1)}) scale(${labelFactor.toFixed(3)}) translate(${(-pillWidth * 0.5).toFixed(1)}, ${(-pillHeight * 0.5).toFixed(1)})`}
        >
          <rect
            x={0}
            y={0}
            width={pillWidth}
            height={pillHeight}
            rx={pillHeight * 0.5}
            fill={palette.pillBg}
            stroke={strokeColor}
            strokeWidth={isHighlighted ? 1.55 : 1.1}
            style={{
              filter: isHighlighted
                ? `drop-shadow(0 2px 6px ${hexToRgba(strokeColor, 0.38)})`
                : `drop-shadow(0 1px 3px ${palette.shadow})`,
            }}
          />
          {/* Medium indicator glyph on left of badge */}
          {medium === 'memory-bus' || medium === 'flash-channel' ? (
            <g transform={`translate(5.5, ${(pillHeight * 0.5 - 3.5).toFixed(1)})`}>
              <line x1={0} y1={1} x2={5.5} y2={1} stroke={strokeColor} strokeWidth={1.2} />
              <line x1={0} y1={3.5} x2={5.5} y2={3.5} stroke={strokeColor} strokeWidth={1.2} />
              <line x1={0} y1={6} x2={5.5} y2={6} stroke={strokeColor} strokeWidth={1.2} />
            </g>
          ) : medium === 'serdes-lanes' || medium === 'die-interposer' ? (
            <g transform={`translate(5.5, ${(pillHeight * 0.5 - 2.5).toFixed(1)})`}>
              <line x1={0} y1={1} x2={5.5} y2={1} stroke={strokeColor} strokeWidth={1.35} />
              <line x1={0} y1={4} x2={5.5} y2={4} stroke={strokeColor} strokeWidth={1.35} />
            </g>
          ) : (
            <circle cx={8.5} cy={pillHeight * 0.5} r={2.8} fill={strokeColor} />
          )}

          <text
            x={15}
            y={pillHeight * 0.5 + 3}
            fill={palette.text}
            fontSize={8.8}
            fontWeight={isHighlighted ? 700 : 600}
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
          >
            {labelText}
          </text>

          {isAggregated && (
            <g transform={`translate(${15 + textWidth + 1}, 2.75)`}>
              <rect
                x={0}
                y={0}
                width={countWidth}
                height={13}
                rx={6.5}
                fill={strokeColor}
              />
              <text
                x={countWidth * 0.5}
                y={9.5}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={8.2}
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
