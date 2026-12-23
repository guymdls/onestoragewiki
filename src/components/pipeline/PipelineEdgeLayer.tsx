import React, { useMemo, useState } from 'react';
import type {
  PipelineEdgeLayout,
  PipelineLayoutBounds,
  PipelineNandBayLayout,
  PipelinePoint,
} from '../../layout/stackPipelineLayout';
import type { SpecCatalog } from '../../lib/specTrace';
import { hexToRgba, resolveWireStyleFamily } from '../iso/isoMath';
import { SpecRichText } from '../shell/SpecRichText';

export interface PipelineEdgeLayerProps {
  edges: PipelineEdgeLayout[];
  bounds: PipelineLayoutBounds;
  theme: 'light' | 'dark';
  selectedLinkId: string | null;
  hoveredEdgeId: string | null;
  spotlightEdgeIds: Set<string>;
  hasSpotlight: boolean;
  activeSpecLensId: string | null;
  specCatalog: SpecCatalog;
  livePacketsActive: boolean;
  showSpecGovernanceLinks?: boolean;
  nandBay?: PipelineNandBayLayout | null;
  isNandBusSpotlighted?: boolean;
  hideStaticSidebandBadge?: boolean;
  sidebandDividerY: number | null;
  sidebandCenterX?: number | null;
  dividerSpanX: { minX: number; maxX: number } | null;
  onSelectLink: (busId: string) => void;
  onHoverEdge: (edgeId: string | null) => void;
}

function computeArrowTransform(points: PipelinePoint[], scale = 1): string | null {
  if (points.length < 2) return null;
  const end = points[points.length - 1];
  let prev = points[points.length - 2];
  for (let i = points.length - 2; i >= 0; i -= 1) {
    if (Math.hypot(end.x - points[i].x, end.y - points[i].y) > 0.5) {
      prev = points[i];
      break;
    }
  }
  const angleDeg = (Math.atan2(end.y - prev.y, end.x - prev.x) * 180) / Math.PI;
  return `translate(${end.x.toFixed(1)}, ${end.y.toFixed(1)}) rotate(${angleDeg.toFixed(1)}) scale(${scale.toFixed(2)})`;
}

type EdgeVisualState = 'spotlight' | 'spec-lit' | 'rest' | 'dim';

export const PipelineEdgeLayer: React.FC<PipelineEdgeLayerProps> = React.memo(
  ({
    edges,
    bounds,
    theme,
    selectedLinkId,
    hoveredEdgeId,
    spotlightEdgeIds,
    hasSpotlight,
    activeSpecLensId,
    specCatalog,
    livePacketsActive,
    showSpecGovernanceLinks = false,
    nandBay = null,
    isNandBusSpotlighted = false,
    hideStaticSidebandBadge = false,
    sidebandDividerY,
    sidebandCenterX = null,
    dividerSpanX,
    onSelectLink,
    onHoverEdge,
  }) => {
    const isDark = theme === 'dark';
    const [isNandBusHovered, setIsNandBusHovered] = useState(false);
    const activeSpecEntry = activeSpecLensId
      ? specCatalog.byId.get(activeSpecLensId) ?? null
      : null;

    const classifiedEdges = useMemo(() => {
      const items = edges
        .map((edge) => {
          const conn = edge.connection;
          const wireStyle = resolveWireStyleFamily(conn.primaryBus, theme);
          const isSelected =
            selectedLinkId !== null &&
            (conn.primaryBus.id === selectedLinkId ||
              conn.buses.some((b) => b.id === selectedLinkId));
          const isHovered = hoveredEdgeId === edge.id;
          const isSpotlight =
            isSelected ||
            isHovered ||
            conn.isFlowActive ||
            (hasSpotlight && spotlightEdgeIds.has(edge.id));
          const isSpecLit =
            !hasSpotlight &&
            Boolean(activeSpecEntry) &&
            conn.buses.some((b) => activeSpecEntry!.directBusIds.has(b.id));

          // Keep spec/compliance governance lines completely hidden unless explicitly toggled ON
          // OR spotlighted by hover/selection/active flow/Spec Lens!
          if (
            conn.isSpecGovernance &&
            !showSpecGovernanceLinks &&
            !isSpotlight &&
            !isSpecLit
          ) {
            return null;
          }

          let state: EdgeVisualState;
          if (isSpotlight) {
            state = 'spotlight';
          } else if (hasSpotlight) {
            state = 'dim';
          } else if (activeSpecEntry) {
            state = isSpecLit ? 'spec-lit' : 'dim';
          } else {
            state = 'rest';
          }

          const color =
            state === 'spec-lit' && activeSpecEntry
              ? activeSpecEntry.color
              : wireStyle.color || conn.color;
          const dashArray =
            wireStyle.dashArray ?? (conn.isDashed ? '6 4' : undefined);

          return {
            edge,
            state,
            isSelected,
            isHovered,
            color,
            dashArray,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      // Draw order: dimmed -> resting skip/sideband -> resting adjacent -> spec-lit -> spotlight -> hovered/selected on top
      const rank = (item: (typeof items)[number]): number => {
        if (item.isHovered) return 6;
        if (item.isSelected) return 5;
        if (item.state === 'spotlight') return 4;
        if (item.state === 'spec-lit') return 3;
        if (item.state === 'rest') return item.edge.isAdjacentMain ? 2 : 1;
        return 0;
      };
      items.sort((a, b) => rank(a) - rank(b));
      return items;
    }, [
      edges,
      theme,
      selectedLinkId,
      hoveredEdgeId,
      spotlightEdgeIds,
      hasSpotlight,
      activeSpecEntry,
      showSpecGovernanceLinks,
    ]);

    const nandBusColor = isDark ? '#34D399' : '#059669';
    const isNandBusSelected = Boolean(
      nandBay?.busId && selectedLinkId === nandBay.busId,
    );
    const isNandBusSpotlight =
      isNandBusSelected || isNandBusHovered || isNandBusSpotlighted;
    const showNandAnimatedPackets =
      livePacketsActive && isNandBusSpotlight && Boolean(nandBay?.connectorPath);
    const nandArrowTransform = nandBay
      ? computeArrowTransform(nandBay.connectorPoints, isNandBusSpotlight ? 1.15 : 1.0)
      : null;

    const spotlightPills = useMemo(
      () =>
        classifiedEdges.filter(
          (item) => item.state === 'spotlight' || item.isHovered || item.isSelected,
        ),
      [classifiedEdges],
    );

    const dividerLabelCenterX =
      sidebandCenterX ??
      (dividerSpanX ? (dividerSpanX.minX + dividerSpanX.maxX) * 0.5 : 0);

    return (
      <>
        {/* Layer A: Orthogonal SVG Wire Paths & Sideband Divider */}
        <svg
          data-pipeline-layer="edges-svg"
          width={bounds.width}
          height={bounds.height}
          viewBox={`${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`}
          className="pointer-events-none absolute overflow-visible"
          style={{
            left: `${bounds.minX}px`,
            top: `${bounds.minY}px`,
            zIndex: 4,
          }}
        >
          {/* Optional Sideband Rail Divider Line (behind wire paths) */}
          {sidebandDividerY !== null && dividerSpanX && (
            <line
              x1={dividerSpanX.minX}
              y1={sidebandDividerY}
              x2={dividerSpanX.maxX}
              y2={sidebandDividerY}
              stroke={isDark ? 'rgba(148, 163, 184, 0.24)' : 'rgba(100, 116, 139, 0.22)'}
              strokeWidth={1.25}
              strokeDasharray="6 6"
            />
          )}

          {classifiedEdges.map(
            ({ edge, state, isSelected, isHovered, color, dashArray }) => {
              const isSpotlight = state === 'spotlight';
              const isSpecLit = state === 'spec-lit';
              const isDim = state === 'dim';
              const isCalmRestSkip = state === 'rest' && !edge.isAdjacentMain;

              const strokeOpacity = isSpotlight
                ? 1
                : isSpecLit
                  ? 0.92
                  : isDim
                    ? 0.1
                    : isCalmRestSkip
                      ? edge.connection.isBypassed
                        ? 0.1
                        : 0.16
                      : edge.connection.isBypassed
                        ? 0.25
                        : 0.55;

              const strokeWidth = isSpotlight
                ? isHovered || isSelected
                  ? 2.6
                  : 2.4
                : isSpecLit
                  ? 2.15
                  : isDim || isCalmRestSkip
                    ? 1.15
                    : 1.75;

              const arrowScale = isSpotlight
                ? 1.05
                : isSpecLit
                  ? 0.92
                  : isCalmRestSkip || isDim
                    ? 0.68
                    : 0.85;
              const arrowOpacity = isSpotlight
                ? 1
                : isSpecLit
                  ? 0.95
                  : isDim
                    ? 0.12
                    : isCalmRestSkip
                      ? 0.24
                      : edge.connection.isBypassed
                        ? 0.3
                        : 0.65;
              const arrowTransform = computeArrowTransform(edge.points, arrowScale);
              const showAnimatedPackets =
                livePacketsActive && isSpotlight && edge.svgPath.length > 0;

              return (
                <g
                  key={edge.id}
                  data-pipeline-edge={edge.id}
                  data-pipeline-edge-state={state}
                  className="pointer-events-auto cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectLink(edge.connection.primaryBus.id);
                  }}
                  onMouseEnter={() => onHoverEdge(edge.id)}
                  onMouseLeave={() => onHoverEdge(null)}
                >
                  {/* Generous transparent 14px hit-target for effortless wire hover & selection */}
                  <path
                    d={edge.svgPath}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Soft illumination halo only when spotlighted */}
                  {isSpotlight && (
                    <path
                      d={edge.svgPath}
                      fill="none"
                      stroke={hexToRgba(color, isDark ? 0.28 : 0.18)}
                      strokeWidth={6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents="none"
                    />
                  )}

                  {/* Primary orthogonal wire path */}
                  <path
                    d={edge.svgPath}
                    fill="none"
                    stroke={color}
                    strokeWidth={strokeWidth}
                    strokeOpacity={strokeOpacity}
                    strokeDasharray={dashArray}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      transition:
                        'stroke-opacity 150ms ease, stroke-width 150ms ease',
                    }}
                  />

                  {/* Crisp directional arrowhead */}
                  {arrowTransform && (
                    <polygon
                      points="-7.5,-3.6 0,0 -7.5,3.6"
                      fill={color}
                      fillOpacity={arrowOpacity}
                      transform={arrowTransform}
                      pointerEvents="none"
                    />
                  )}

                  {/* Smooth directional pulse dots ONLY when spotlighted & livePacketsActive */}
                  {showAnimatedPackets && (
                    <g pointerEvents="none">
                      {[0, 0.85].map((beginSec) => (
                        <circle
                          key={beginSec}
                          r={3.2}
                          fill={color}
                          stroke={isDark ? '#0B1120' : '#FFFFFF'}
                          strokeWidth={1.1}
                        >
                          <animateMotion
                            path={edge.svgPath}
                            dur="1.7s"
                            begin={`${beginSec}s`}
                            repeatCount="indefinite"
                          />
                        </circle>
                      ))}
                    </g>
                  )}
                </g>
              );
            },
          )}

          {/* Dedicated Flash Channel Ribbon: SSD Controller SoC -> Embedded 3D NAND Cutaway */}
          {nandBay && nandBay.connectorPath && (
            <g
              data-pipeline-nand-connector="true"
              className={nandBay.busId ? 'pointer-events-auto cursor-pointer' : undefined}
              onClick={(e) => {
                if (!nandBay.busId) return;
                e.stopPropagation();
                onSelectLink(nandBay.busId);
              }}
              onMouseEnter={() => setIsNandBusHovered(true)}
              onMouseLeave={() => setIsNandBusHovered(false)}
            >
              <path
                d={nandBay.connectorPath}
                fill="none"
                stroke="transparent"
                strokeWidth={16}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={nandBay.connectorPath}
                fill="none"
                stroke={hexToRgba(nandBusColor, isDark ? 0.25 : 0.16)}
                strokeWidth={isNandBusSpotlight ? 8 : 6.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                pointerEvents="none"
              />
              <path
                d={nandBay.connectorPath}
                fill="none"
                stroke={nandBusColor}
                strokeWidth={isNandBusSpotlight ? 3.2 : 2.6}
                strokeOpacity={isNandBusSpotlight ? 1 : 0.9}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {nandArrowTransform && (
                <polygon
                  points="-8,-3.8 0,0 -8,3.8"
                  fill={nandBusColor}
                  transform={nandArrowTransform}
                  pointerEvents="none"
                />
              )}
              {showNandAnimatedPackets && (
                <g pointerEvents="none">
                  {[0, 0.9].map((beginSec) => (
                    <circle
                      key={`nand-pulse-${beginSec}`}
                      r={3.2}
                      fill={nandBusColor}
                      stroke={isDark ? '#0B1120' : '#FFFFFF'}
                      strokeWidth={1.1}
                    >
                      <animateMotion
                        path={nandBay.connectorPath}
                        dur="1.8s"
                        begin={`${beginSec}s`}
                        repeatCount="indefinite"
                      />
                    </circle>
                  ))}
                </g>
              )}
            </g>
          )}

          {/* Centered Sideband Rail Divider Badge (omitted when interactive canvas toggle button renders on the divider) */}
          {!hideStaticSidebandBadge && sidebandDividerY !== null && dividerSpanX && (
            <g data-pipeline-ui="sideband-divider" pointerEvents="none">
              <rect
                x={dividerLabelCenterX - 118}
                y={sidebandDividerY - 10}
                width={236}
                height={20}
                rx={10}
                fill={isDark ? '#0B1120' : '#F8FAFC'}
                stroke={isDark ? 'rgba(51, 65, 85, 0.72)' : 'rgba(203, 213, 225, 0.88)'}
                strokeWidth={1}
              />
              <text
                x={dividerLabelCenterX}
                y={sidebandDividerY + 3.5}
                textAnchor="middle"
                fill={isDark ? '#94A3B8' : '#64748B'}
                fontSize={9.5}
                fontWeight={700}
                letterSpacing="0.08em"
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                SIDEBAND · MGMT · COMPLIANCE
              </text>
            </g>
          )}
        </svg>

        {/* Layer B: Crisp Bus Label Pills — spotlighted edges + dedicated ONFI/Toggle Flash Channel pill */}
        <div
          data-pipeline-layer="edge-pills"
          className="pointer-events-none absolute top-0 left-0"
          style={{ zIndex: 25 }}
        >
          {nandBay && (
            <button
              type="button"
              data-pipeline-nand-bus-pill="true"
              title={nandBay.connectorLabel}
              onClick={(e) => {
                if (!nandBay.busId) return;
                e.stopPropagation();
                onSelectLink(nandBay.busId);
              }}
              onMouseEnter={() => setIsNandBusHovered(true)}
              onMouseLeave={() => setIsNandBusHovered(false)}
              onFocus={() => setIsNandBusHovered(true)}
              onBlur={() => setIsNandBusHovered(false)}
              className="pointer-events-auto absolute flex max-w-[118px] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-xl border px-2 py-1 text-center font-mono leading-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              style={{
                left: `${nandBay.connectorLabelPoint.x}px`,
                top: `${nandBay.connectorLabelPoint.y}px`,
                backgroundColor: isDark
                  ? 'rgba(15, 23, 42, 0.98)'
                  : 'rgba(255, 255, 255, 0.99)',
                borderColor: nandBusColor,
                color: isDark ? '#A7F3D0' : '#065F46',
                boxShadow: isDark
                  ? `0 3px 12px -2px ${hexToRgba(nandBusColor, 0.55)}`
                  : `0 3px 10px -2px ${hexToRgba(nandBusColor, 0.3)}`,
                zIndex: isNandBusSelected ? 40 : 28,
              }}
            >
              <span className="inline-flex items-center gap-1 text-[9px] font-bold">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: nandBusColor }}
                />
                <span>ONFI / Toggle</span>
              </span>
              <span className="text-[8.5px] font-semibold opacity-85">
                Flash Channels
              </span>
            </button>
          )}

          {spotlightPills.map(({ edge, isSelected, isHovered, color }) => (
            <button
              key={`pill-${edge.id}`}
              type="button"
              data-pipeline-edge-pill={edge.id}
              data-pipeline-bus-id={edge.connection.primaryBus.id}
              onClick={(e) => {
                e.stopPropagation();
                onSelectLink(edge.connection.primaryBus.id);
              }}
              onMouseEnter={() => onHoverEdge(edge.id)}
              onMouseLeave={() => onHoverEdge(null)}
              onFocus={() => onHoverEdge(edge.id)}
              onBlur={() => onHoverEdge(null)}
              className="pointer-events-auto absolute inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-[2px] font-mono text-[10px] font-semibold leading-tight transition-[opacity,border-color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              style={{
                left: `${edge.labelPoint.x}px`,
                top: `${edge.labelPoint.y}px`,
                opacity: 1,
                backgroundColor: isDark
                  ? 'rgba(15, 23, 42, 0.98)'
                  : 'rgba(255, 255, 255, 0.99)',
                borderColor: color,
                color: isDark ? '#F1F5F9' : '#0F172A',
                boxShadow: isDark
                  ? `0 3px 12px -2px ${hexToRgba(color, 0.58)}`
                  : `0 3px 10px -2px ${hexToRgba(color, 0.34)}`,
                zIndex: isHovered || isSelected ? 40 : 30,
              }}
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
              />
              <SpecRichText text={edge.connection.label} hoverOnly />
            </button>
          ))}
        </div>
      </>
    );
  },
);

PipelineEdgeLayer.displayName = 'PipelineEdgeLayer';
