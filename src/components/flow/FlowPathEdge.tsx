import React from 'react';
import type {
  FlowPathAnchorTether,
  FlowPathEdgeLayout,
  FlowPathNodeLayout,
  FlowPathOrientation,
} from '../../layout/flowPathLayout';
import type { MissingConnectionPair } from '../../lib/flowPath';
import { renderMediumStyledTrace } from '../iso/IsoLink';
import {
  CANVAS_PALETTE,
  formatCompactCadTracePill,
  hexToRgba,
  resolveWireStyleFamily,
  truncateText,
  type IsoPoint,
} from '../iso/isoMath';

export type FlowEdgeStepRole = 'active' | 'prev' | 'next' | 'calm';

function arrowTransformAtPoint(
  pts: IsoPoint[],
  atEnd: boolean,
  scale: number,
): string | null {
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
  return `translate(${end.x.toFixed(1)}, ${end.y.toFixed(1)}) rotate(${angleDeg.toFixed(1)}) scale(${scale.toFixed(2)})`;
}

export interface FlowPathEdgeProps {
  edge: FlowPathEdgeLayout;
  theme: 'light' | 'dark';
  role: FlowEdgeStepRole;
  /** True when active hop traverses from toEntityId -> fromEntityId. */
  reversed?: boolean;
  isSelected: boolean;
  isHovered: boolean;
  isConnectedHover: boolean;
  screenComp?: number;
  renderPart?: 'path' | 'label';
  labelAnchor?: IsoPoint;
  onSelect: (busId: string) => void;
  onHoverChange: (busId: string | null) => void;
}

export const FlowPathEdge: React.FC<FlowPathEdgeProps> = React.memo(
  ({
    edge,
    theme,
    role,
    reversed = false,
    isSelected,
    isHovered,
    isConnectedHover,
    screenComp = 1,
    renderPart = 'path',
    labelAnchor,
    onSelect,
    onHoverChange,
  }) => {
    const isDark = theme === 'dark';
    const palette = CANVAS_PALETTE[theme];
    const wireFamily = resolveWireStyleFamily(edge.bus, theme);
    const color = wireFamily.color;

    const isActive = role === 'active';
    const isPrev = role === 'prev';
    const isNext = role === 'next';
    const isEmphasized = isActive || isSelected || isHovered || isConnectedHover;

    if (renderPart === 'label') {
      const showLabel = isHovered || isSelected;
      if (!showLabel) return null;

      const anchor = labelAnchor ?? edge.midPoint;
      const text = truncateText(formatCompactCadTracePill(edge.bus, 18), 18);
      const pillW = Math.min(138, Math.max(48, text.length * 5.5 + 16));
      const pillH = 17;

      return (
        <g
          transform={`translate(${anchor.x.toFixed(1)}, ${(anchor.y - 12).toFixed(1)})`}
          pointerEvents="none"
        >
          <rect
            x={-pillW * 0.5}
            y={-pillH * 0.5}
            width={pillW}
            height={pillH}
            rx={pillH * 0.5}
            fill={isDark ? 'rgba(15, 23, 42, 0.96)' : 'rgba(255, 255, 255, 0.97)'}
            stroke={color}
            strokeWidth={1.15}
          />
          <circle cx={-pillW * 0.5 + 7.5} cy={0} r={2.6} fill={color} />
          <text
            x={3}
            y={3.1}
            textAnchor="middle"
            fill={palette.text}
            fontSize={8.8}
            fontWeight={700}
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
          >
            {text}
          </text>
        </g>
      );
    }

    const arrowAtEnd = !reversed;
    const arrowScale = (isActive ? 1.24 : isHovered || isSelected ? 1.08 : 0.88) * screenComp;
    const arrowTransform =
      isActive || isPrev || isNext || isSelected || isHovered
        ? arrowTransformAtPoint(edge.points, arrowAtEnd, arrowScale)
        : null;

    return (
      <g
        data-flow-edge={edge.id}
        data-flow-edge-role={role}
        style={{ cursor: 'pointer' }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(edge.id);
        }}
        onMouseEnter={() => onHoverChange(edge.id)}
        onMouseLeave={() => onHoverChange(null)}
      >
        {/* Generous invisible hit corridor for effortless bus selection & hover */}
        <path
          d={edge.svgPath}
          fill="none"
          stroke="transparent"
          strokeWidth={14}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {isActive || isSelected || isHovered ? (
          /* Active / Selected / Hovered: Full 7-Family Wire Grammar (matching IsoLink) */
          <g>
            {renderMediumStyledTrace({
              svgPath: edge.svgPath,
              medium: edge.medium,
              dominantPlane: edge.dominantPlane,
              strokeColor: color,
              coreBgColor: palette.surface,
              shadowColor: palette.shadow,
              baseWidth:
                (wireFamily.width + (isActive ? 0.95 : 0.4) + (isHovered ? 0.8 : 0)) *
                screenComp,
              isHighlighted: true,
              // Drive sequential walk-order packet pulse in FlowPathCanvas instead of un-ordered dots
              isActive: false,
              isDimmed: false,
              hasCompare: false,
              livePacketsActive: false,
              isDark,
              screenComp,
              wireFamily,
              isHovered: isActive || isHovered,
              isTraceLit: false,
            })}
          </g>
        ) : isPrev ? (
          /* Previous Step Ghost Trail */
          <path
            d={edge.svgPath}
            fill="none"
            stroke={color}
            strokeWidth={2.2}
            strokeDasharray="6 4"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={isDark ? 0.48 : 0.42}
          />
        ) : isNext ? (
          /* Next Step Dotted Preview */
          <path
            d={edge.svgPath}
            fill="none"
            stroke={color}
            strokeWidth={2.1}
            strokeDasharray="2.5 5"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={isDark ? 0.58 : 0.52}
          />
        ) : (
          /* Calm Background Path Trace (always visible, quiet) */
          <path
            d={edge.svgPath}
            fill="none"
            stroke={color}
            strokeWidth={isConnectedHover ? 2.2 : 1.6}
            strokeDasharray={wireFamily.dashArray}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={isConnectedHover ? 0.72 : isDark ? 0.32 : 0.28}
          />
        )}

        {/* Directional Endpoint Arrowhead */}
        {arrowTransform && (
          <polygon
            points="-7.5,-3.6 0,0 -7.5,3.6"
            fill={isNext && !isEmphasized ? palette.surface : color}
            stroke={isNext && !isEmphasized ? color : isDark ? '#0F172A' : '#FFFFFF'}
            strokeWidth={isNext && !isEmphasized ? 1.3 : 0.9}
            opacity={isActive || isSelected || isHovered ? 1 : isPrev ? 0.58 : 0.72}
            transform={arrowTransform}
            pointerEvents="none"
          />
        )}
      </g>
    );
  },
);

FlowPathEdge.displayName = 'FlowPathEdge';

/* ------------------------------------------------------------------------- */
/* Logical -> Physical Anchor Dotted Tether                                  */
/* ------------------------------------------------------------------------- */

export interface FlowAnchorTetherProps {
  tether: FlowPathAnchorTether;
  theme: 'light' | 'dark';
  isEmphasized: boolean;
  showLabelPill?: boolean;
}

export const FlowAnchorTether: React.FC<FlowAnchorTetherProps> = React.memo(
  ({ tether, theme, isEmphasized, showLabelPill = true }) => {
    const isDark = theme === 'dark';
    const stroke = isDark ? '#34D399' : '#059669';
    const endPt = tether.points[tether.points.length - 1];
    const labelText = truncateText(`realized by → ${tether.anchorLabel}`, 26);
    const pillW = Math.min(168, Math.max(82, labelText.length * 4.9 + 14));

    return (
      <g
        data-flow-ui="anchor-tether"
        pointerEvents="none"
        opacity={isEmphasized ? 0.92 : 0.32}
        style={{ transition: 'opacity 180ms ease' }}
      >
        <path
          d={tether.svgPath}
          fill="none"
          stroke={stroke}
          strokeWidth={isEmphasized ? 1.7 : 1.2}
          strokeDasharray="2.5 4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {endPt && (
          <polygon
            points={`${endPt.x},${endPt.y - 4.2} ${endPt.x + 4.2},${endPt.y} ${endPt.x},${endPt.y + 4.2} ${endPt.x - 4.2},${endPt.y}`}
            fill={stroke}
            stroke={isDark ? '#0F172A' : '#FFFFFF'}
            strokeWidth={1}
          />
        )}
        {isEmphasized && showLabelPill && (
          <g
            transform={`translate(${tether.labelPoint.x.toFixed(1)}, ${tether.labelPoint.y.toFixed(1)})`}
          >
            <rect
              x={-pillW * 0.5}
              y={-8}
              width={pillW}
              height={16}
              rx={8}
              fill={isDark ? 'rgba(6, 78, 59, 0.92)' : 'rgba(236, 253, 245, 0.96)'}
              stroke={stroke}
              strokeWidth={0.95}
              strokeDasharray="2.5 2"
            />
            <text
              x={0}
              y={2.9}
              textAnchor="middle"
              fill={isDark ? '#A7F3D0' : '#065F46'}
              fontSize={7.8}
              fontWeight={700}
              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            >
              {labelText}
            </text>
          </g>
        )}
      </g>
    );
  },
);

FlowAnchorTether.displayName = 'FlowAnchorTether';

/* ------------------------------------------------------------------------- */
/* Amber Dashed "Missing Hop" Connector (for disconnected step islands)      */
/* ------------------------------------------------------------------------- */

export interface FlowMissingHopConnectorProps {
  pair: MissingConnectionPair;
  fromNode: FlowPathNodeLayout;
  toNode: FlowPathNodeLayout;
  orientation: FlowPathOrientation;
  index: number;
  theme: 'light' | 'dark';
}

export const FlowMissingHopConnector: React.FC<FlowMissingHopConnectorProps> = React.memo(
  ({ pair, fromNode, toNode, orientation, index, theme }) => {
    const isDark = theme === 'dark';
    const amber = isDark ? '#FBBF24' : '#D97706';

    let x1: number;
    let y1: number;
    let x2: number;
    let y2: number;
    let cpx: number;
    let cpy: number;

    if (orientation === 'horizontal') {
      const goRight = toNode.center.x >= fromNode.center.x;
      x1 = goRight ? fromNode.rect.x + fromNode.rect.width : fromNode.rect.x;
      y1 = fromNode.center.y;
      x2 = goRight ? toNode.rect.x : toNode.rect.x + toNode.rect.width;
      y2 = toNode.center.y;
      const archDir = index % 2 === 0 ? -1 : 1;
      const archHeight = Math.min(82, Math.max(38, Math.abs(x2 - x1) * 0.14)) + (index % 3) * 14;
      cpx = (x1 + x2) * 0.5;
      cpy = (y1 + y2) * 0.5 + archDir * archHeight;
    } else {
      x1 = fromNode.center.x;
      y1 = fromNode.rect.y + fromNode.rect.height;
      x2 = toNode.center.x;
      y2 = toNode.rect.y;
      const archDir = index % 2 === 0 ? -1 : 1;
      const archShift = 44 + (index % 3) * 14;
      cpx = (x1 + x2) * 0.5 + archDir * archShift;
      cpy = (y1 + y2) * 0.5;
    }

    const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cpx.toFixed(1)} ${cpy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    // Midpoint on quadratic Bezier at t = 0.5
    const midX = 0.25 * x1 + 0.5 * cpx + 0.25 * x2;
    const midY = 0.25 * y1 + 0.5 * cpy + 0.25 * y2;

    const pillText =
      pair.reason === 'orphan-entity'
        ? '⚠ Unlinked hop'
        : '⚠ Missing hop';
    const pillW = 86;

    return (
      <g data-flow-ui="missing-hop-connector" pointerEvents="none">
        <path
          d={d}
          fill="none"
          stroke={hexToRgba(amber, isDark ? 0.24 : 0.16)}
          strokeWidth={6}
          strokeLinecap="round"
        />
        <path
          d={d}
          fill="none"
          stroke={amber}
          strokeWidth={2.2}
          strokeDasharray="6 4.5"
          strokeLinecap="round"
        />
        <circle cx={x1} cy={y1} r={3.2} fill={amber} />
        <circle cx={x2} cy={y2} r={3.2} fill={amber} />
        <g transform={`translate(${midX.toFixed(1)}, ${midY.toFixed(1)})`}>
          <rect
            x={-pillW * 0.5}
            y={-9}
            width={pillW}
            height={18}
            rx={9}
            fill={isDark ? 'rgba(120, 53, 15, 0.94)' : 'rgba(255, 251, 235, 0.97)'}
            stroke={amber}
            strokeWidth={1.2}
            strokeDasharray="3 2"
          />
          <text
            x={0}
            y={3.2}
            textAnchor="middle"
            fill={isDark ? '#FDE68A' : '#92400E'}
            fontSize={8.2}
            fontWeight={800}
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
          >
            {pillText}
          </text>
        </g>
      </g>
    );
  },
);

FlowMissingHopConnector.displayName = 'FlowMissingHopConnector';
