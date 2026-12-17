import React from 'react';
import type { IsoLayoutEdge } from '../../layout/elkIsoLayout';
import type { IsoPoint } from './isoMath';
import type { CompareRole } from './IsoBlock';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  LOD_EDGE_LABEL_MIN_SCALE,
  PLANE_THEME,
  hexToRgba,
  lodLabelFactor,
  truncateText,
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
  const { bus, svgPath, labelAnchorIso, count, dominantPlane } = edge;
  if (!svgPath) return null;

  const palette = CANVAS_PALETTE[theme];
  const planeInfo = PLANE_THEME[dominantPlane] ?? PLANE_THEME[bus.plane];
  const strokeColor = compareRole ? COMPARE_THEME[compareRole] : planeInfo.color;
  const isHighlighted =
    isActive || isSelected || isHovered || isConnectedHover || Boolean(compareRole);
  const isAggregated = count > 1;

  // Keep traces visible when zoomed far out; thicken aggregated bundles.
  const screenComp = Math.min(1.8, Math.max(1, 0.75 / Math.max(0.05, zoomScale)));
  const bundleBonus = isAggregated ? Math.min(2.4, Math.log2(count) * 0.9) : 0;
  const traceWidth = ((isHighlighted ? 2.6 : 1.75) + bundleBonus) * screenComp;
  const arrowScale = Math.min(1.9, screenComp * (isAggregated ? 1.15 : 1));

  const endArrow = arrowTransformAt(edge.pointsIso, true, arrowScale);
  const startArrow = edge.bidirectional ? arrowTransformAt(edge.pointsIso, false, arrowScale) : null;

  const showPath = renderPart === 'both' || renderPart === 'path';
  const showLabel = renderPart === 'both' || renderPart === 'label';

  const showText =
    zoomScale >= LOD_EDGE_LABEL_MIN_SCALE || (isActive && !isAggregated);

  const labelSource = isAggregated ? planeInfo.label : bus.label;
  const labelText = truncateText(labelSource, 26);
  const countText = isAggregated ? `×${count}` : '';
  const countWidth = isAggregated ? Math.max(22, countText.length * 6.4 + 10) : 0;
  const textWidth = Math.min(170, Math.max(36, labelText.length * 5.9 + 6));
  const pillHeight = 18;
  const pillWidth = 16 + textWidth + (isAggregated ? countWidth + 4 : 4);
  const labelFactor = lodLabelFactor(zoomScale, 9, 2.0, 10);
  const badgeFactor = lodLabelFactor(zoomScale, 9.5, 2.5, 10.8);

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
      style={{
        cursor: 'pointer',
        opacity: isDimmed ? 0.2 : 1,
        transition: 'opacity 220ms ease',
      }}
      onClick={handleClick}
      onMouseEnter={() => onHoverChange(edge.id)}
      onMouseLeave={() => onHoverChange(null)}
    >
      {showPath && (
        <>
          {/* Wide invisible hit target for easy hovering/clicking */}
          <path
            d={svgPath}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(14, traceWidth * 4)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Subtle drop shadow under trace */}
          <path
            d={svgPath}
            fill="none"
            stroke={palette.shadow}
            strokeWidth={traceWidth + 1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            transform="translate(0, 2)"
            opacity={0.45}
          />

          {/* Hover halo for connected / hovered traces */}
          {(isHovered || isConnectedHover) && !isActive && (
            <path
              d={svgPath}
              fill="none"
              stroke={hexToRgba(strokeColor, 0.22)}
              strokeWidth={traceWidth + 7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Base orthogonal isometric trace */}
          <path
            d={svgPath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={traceWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isHighlighted ? 0.96 : 0.72}
            style={{
              filter: isActive || isSelected
                ? `drop-shadow(0 0 6px ${hexToRgba(strokeColor, 0.7)})`
                : undefined,
              transition: 'stroke-width 180ms ease, stroke-opacity 180ms ease',
            }}
          />

          {/* Animated glowing packet pulse along active links */}
          {(isActive || Boolean(compareRole)) && (
            <path
              d={svgPath}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={isActive ? 2.8 * screenComp : 2 * screenComp}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="10 18"
              className="iso-packet-pulse"
              opacity={isActive ? 0.92 : 0.6}
              style={{
                filter: `drop-shadow(0 0 5px ${strokeColor})`,
              }}
            />
          )}

          {/* Directional arrowheads */}
          {endArrow && (
            <polygon points="-7,-4 1,0 -7,4" fill={strokeColor} transform={endArrow} />
          )}
          {startArrow && (
            <polygon points="-7,-4 1,0 -7,4" fill={strokeColor} transform={startArrow} />
          )}
        </>
      )}

      {showLabel && showText && (
        <g
          transform={`translate(${labelAnchorIso.x}, ${labelAnchorIso.y}) scale(${labelFactor.toFixed(3)}) translate(${-pillWidth * 0.5}, ${-pillHeight * 0.5})`}
        >
          <rect
            x={0}
            y={0}
            width={pillWidth}
            height={pillHeight}
            rx={pillHeight * 0.5}
            fill={palette.pillBg}
            stroke={strokeColor}
            strokeWidth={isHighlighted ? 1.5 : 1}
            style={{
              filter: isHighlighted
                ? `drop-shadow(0 2px 6px ${hexToRgba(strokeColor, 0.35)})`
                : `drop-shadow(0 1px 3px ${palette.shadow})`,
            }}
          />
          <circle cx={9} cy={pillHeight * 0.5} r={3} fill={strokeColor} />
          <text
            x={16}
            y={pillHeight * 0.5 + 3}
            fill={palette.text}
            fontSize={9}
            fontWeight={isHighlighted ? 600 : 500}
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
          >
            {labelText}
          </text>
          {isAggregated && (
            <g transform={`translate(${16 + textWidth + 2}, 2.5)`}>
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
                y={9.6}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={8.5}
                fontWeight={700}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {countText}
              </text>
            </g>
          )}
        </g>
      )}

      {/* Compact count badge for aggregated bundles when text labels are hidden */}
      {showLabel && !showText && isAggregated && (
        <g
          transform={`translate(${labelAnchorIso.x}, ${labelAnchorIso.y}) scale(${(badgeFactor * (isHovered || isSelected ? 1.12 : 1)).toFixed(3)})`}
        >
          {(isHovered || isSelected || isActive) && (
            <rect
              x={-countWidth * 0.5 - 5}
              y={-11.5}
              width={countWidth + 10}
              height={23}
              rx={11.5}
              fill={hexToRgba(strokeColor, 0.22)}
              stroke={strokeColor}
              strokeWidth={1}
            />
          )}
          <rect
            x={-countWidth * 0.5 - 2}
            y={-8.5}
            width={countWidth + 4}
            height={17}
            rx={8.5}
            fill={strokeColor}
            stroke={palette.pillBg}
            strokeWidth={1.6}
            style={{
              filter: isHighlighted
                ? `drop-shadow(0 2px 6px ${hexToRgba(strokeColor, 0.55)})`
                : `drop-shadow(0 1px 3px ${palette.shadow})`,
            }}
          />
          <text
            x={0}
            y={3.3}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={9.5}
            fontWeight={700}
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {countText}
          </text>
        </g>
      )}
    </g>
  );
};
