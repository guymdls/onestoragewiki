import React from 'react';
import { ArrowUpLeft } from 'lucide-react';
import type { IsoBoundaryPort, IsoDrilledChassisLayout } from '../../layout/elkIsoLayout';
import type { Entity } from '../../schema/atlas';
import type { CompareRole } from './IsoBlock';
import { IsoHardwareSculpture } from './IsoHardwareSculpture';
import { renderMediumStyledTrace } from './IsoLink';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  PLANE_THEME,
  hexToRgba,
  lodLabelFactor,
  pointsToSvgPath,
  shadeHexColor,
  truncateText,
} from './isoMath';

export interface IsoDrilledChassisProps {
  chassis: IsoDrilledChassisLayout;
  theme: 'light' | 'dark';
  zoomScale?: number;
  selectedEntityId?: string | null;
  selectedLinkId?: string | null;
  activeLinkSet: Set<string>;
  compareLinkRoleMap?: Map<string, CompareRole>;
  hoveredPortId?: string | null;
  renderPart?: 'both' | 'slab' | 'overlay';
  onSelectEntity: (entityId: string) => void;
  onSelectBus: (busId: string) => void;
  onJumpToExternalEntity: (externalEntity: Entity) => void;
  onZoomOut?: () => void;
  onHoverPortChange?: (portId: string | null) => void;
}

export const IsoDrilledChassis: React.FC<IsoDrilledChassisProps> = ({
  chassis,
  theme,
  zoomScale = 1,
  selectedEntityId = null,
  selectedLinkId = null,
  activeLinkSet,
  compareLinkRoleMap,
  hoveredPortId = null,
  renderPart = 'both',
  onSelectEntity,
  onSelectBus,
  onJumpToExternalEntity,
  onZoomOut,
  onHoverPortChange,
}) => {
  const {
    entity,
    isoTopFace,
    innerFloorFace,
    topPath,
    leftPath,
    rightPath,
    innerFloorPath,
    extrudeDepth,
    nameplateIso,
    boundaryPorts,
  } = chassis;

  const palette = CANVAS_PALETTE[theme];
  const baseColor = entity.zoneColor || '#3B82F6';
  const isChassisSelected = selectedEntityId === entity.id;

  const showSlab = renderPart === 'both' || renderPart === 'slab';
  const showOverlay = renderPart === 'both' || renderPart === 'overlay';

  const topFill =
    theme === 'dark'
      ? hexToRgba(shadeHexColor(baseColor, -0.35), 0.22)
      : hexToRgba(shadeHexColor(baseColor, 0.25), 0.16);
  const leftWallFill =
    theme === 'dark' ? shadeHexColor(baseColor, -0.64) : shadeHexColor(baseColor, 0.24);
  const rightWallFill =
    theme === 'dark' ? shadeHexColor(baseColor, -0.78) : shadeHexColor(baseColor, 0.04);
  const rimStroke =
    isChassisSelected
      ? baseColor
      : theme === 'dark'
        ? shadeHexColor(baseColor, 0.16)
        : shadeHexColor(baseColor, -0.18);

  const shadowPath = pointsToSvgPath(
    isoTopFace.map((pt) => ({ x: pt.x, y: pt.y + extrudeDepth + 10 })),
    true,
  );

  // Nameplate sizing & specs (strictly sized from actual truncated text so specs never touch Up Level)
  const headerFactor = lodLabelFactor(zoomScale, 11.5, 1.42, 11.0);
  const titleText = truncateText(entity.name, 34);
  const specChips = (entity.specs ?? []).slice(0, 2);
  const rawSpecsRow = specChips
    .map((s) => `${s.label}: ${truncateText(s.value, 14)}`)
    .join(' · ');
  const specsRowText = rawSpecsRow ? truncateText(rawSpecsRow, 46) : '';
  const titleW = Math.max(144, Math.ceil(titleText.length * 7.15) + 20);
  const specsW = specsRowText ? Math.ceil(specsRowText.length * 5.95) + 20 : 0;
  const upBtnW = onZoomOut ? 84 : 0;
  const bodyW = Math.max(titleW, specsW);
  const plateW = 44 + bodyW + (upBtnW > 0 ? upBtnW + 14 : 14);
  const plateH = specChips.length > 0 ? 40 : 28;

  const leftPorts = boundaryPorts.filter((p) => p.side === 'left');
  const rightPorts = boundaryPorts.filter((p) => p.side === 'right');
  const denseLeft = leftPorts.length >= 6;
  const denseRight = rightPorts.length >= 6;

  const portFactor = lodLabelFactor(
    zoomScale,
    8.5,
    denseLeft || denseRight ? 1.06 : 1.34,
    denseLeft || denseRight ? 8.2 : 9.0,
  );
  const screenComp = Math.min(1.55, Math.max(1, 0.75 / Math.max(0.08, zoomScale)));

  const resolvePortState = (port: IsoBoundaryPort) => {
    let compareRole: CompareRole | null = null;
    if (compareLinkRoleMap) {
      for (const bId of port.busIds) {
        const r = compareLinkRoleMap.get(bId);
        if (r === 'shared') {
          compareRole = 'shared';
          break;
        }
        if (r) compareRole = compareRole && compareRole !== r ? 'shared' : r;
      }
    }
    const isActive = port.busIds.some((id) => activeLinkSet.has(id));
    const isSelected = selectedLinkId !== null && port.busIds.includes(selectedLinkId);
    const isHovered = hoveredPortId === port.id;
    const planeInfo = PLANE_THEME[port.dominantPlane] ?? PLANE_THEME[port.bus.plane];
    const strokeColor = compareRole ? COMPARE_THEME[compareRole] : planeInfo.color;
    return { isActive, isSelected, isHovered, strokeColor, compareRole };
  };

  return (
    <g data-drilled-chassis-id={entity.id}>
      {showSlab && (
        <>
          {/* Deep board shadow */}
          <path d={shadowPath} fill={palette.shadow} opacity={theme === 'dark' ? 0.65 : 0.35} />

          {/* Extruded 3D Left-Front & Right-Front Chassis Walls */}
          <path
            d={leftPath}
            fill={leftWallFill}
            stroke={rimStroke}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          <path
            d={rightPath}
            fill={rightWallFill}
            stroke={rimStroke}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />

          {/* Main 3D Colored Chassis Top Deck */}
          <path
            d={topPath}
            fill={topFill}
            stroke={rimStroke}
            strokeWidth={isChassisSelected ? 2.8 : 2.1}
            strokeLinejoin="round"
            style={{ cursor: 'pointer' }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectEntity(entity.id);
            }}
          />

          {/* Recessed Inner PCB / Silicon Package Cavity Floor */}
          <path
            d={innerFloorPath}
            fill={
              theme === 'dark'
                ? 'rgba(2, 6, 23, 0.34)'
                : 'rgba(255, 255, 255, 0.42)'
            }
            stroke={hexToRgba(baseColor, theme === 'dark' ? 0.42 : 0.34)}
            strokeWidth={1.1}
            strokeDasharray="6 4"
            strokeLinejoin="round"
            pointerEvents="none"
          />

          {/* 4 Corner PCB Standoff Mounting Screws */}
          {innerFloorFace.map((corner, idx) => (
            <g key={idx} transform={`translate(${corner.x.toFixed(1)}, ${corner.y.toFixed(1)})`} pointerEvents="none">
              <circle
                cx={0}
                cy={0}
                r={3.5}
                fill={theme === 'dark' ? '#334155' : '#CBD5E1'}
                stroke={rimStroke}
                strokeWidth={0.9}
              />
              <circle cx={0} cy={0} r={1.3} fill={baseColor} />
            </g>
          ))}

          {/* Isometric Boundary Port Traces routing from chassis rim directly to internal child blocks */}
          {boundaryPorts.map((port) => {
            if (!port.svgPath) return null;
            const { isActive, isSelected, isHovered, strokeColor, compareRole } =
              resolvePortState(port);
            const isHighlighted = isActive || isSelected || isHovered || Boolean(compareRole);

            return (
              <g
                key={`bport-trace-${port.id}`}
                data-link-id={port.bus.id}
                style={{ cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectBus(port.bus.id);
                }}
                onMouseEnter={() => onHoverPortChange?.(port.id)}
                onMouseLeave={() => onHoverPortChange?.(null)}
              >
                <path
                  d={port.svgPath}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={16}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {renderMediumStyledTrace({
                  svgPath: port.svgPath,
                  medium: port.medium,
                  strokeColor,
                  coreBgColor: palette.background,
                  shadowColor: palette.shadow,
                  baseWidth: (isHighlighted ? 2.4 : 1.75) * screenComp,
                  isHighlighted,
                  isActive,
                  hasCompare: Boolean(compareRole),
                  screenComp,
                })}
              </g>
            );
          })}
        </>
      )}

      {showOverlay && (
        <>
          {/* Corner Cloudcraft Chassis Nameplate (floated cleanly ABOVE the North apex of the 3D diamond) */}
          <g
            data-iso-ui="chassis-nameplate"
            transform={`translate(${nameplateIso.x.toFixed(1)}, ${(nameplateIso.y - 26 * headerFactor).toFixed(1)}) scale(${headerFactor.toFixed(3)}) translate(${(-plateW * 0.5).toFixed(1)}, ${(-plateH * 0.5).toFixed(1)})`}
            style={{ cursor: 'pointer' }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectEntity(entity.id);
            }}
          >
            <rect
              x={0}
              y={0}
              width={plateW}
              height={plateH}
              rx={10}
              fill={palette.pillBg}
              stroke={baseColor}
              strokeWidth={isChassisSelected ? 2.2 : 1.6}
              style={{
                filter: `drop-shadow(0 4px 10px ${palette.shadow})`,
              }}
            />

            {/* Left accent bar */}
            <rect x={4} y={5} width={3.5} height={plateH - 10} rx={1.75} fill={baseColor} />

            {/* Miniature 3D sculpture emblem */}
            <g transform={`translate(24, ${(plateH * 0.5 + 2).toFixed(1)})`}>
              <IsoHardwareSculpture
                entity={entity}
                accentColor={baseColor}
                theme={theme}
                scale={0.62}
                isHighlighted={true}
              />
            </g>

            {/* Chassis Entity Name */}
            <text
              x={44}
              y={specChips.length > 0 ? 16 : 18.5}
              fill={palette.text}
              fontSize={12}
              fontWeight={700}
              fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
            >
              {titleText}
            </text>

            {/* Chassis Hardware Spec Pills Row */}
            {specChips.length > 0 && (
              <text
                x={44}
                y={31}
                fill={theme === 'dark' ? '#93C5FD' : shadeHexColor(baseColor, -0.42)}
                fontSize={8.8}
                fontWeight={600}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {specsRowText}
              </text>
            )}

            {/* Up One Level button right on the chassis frame */}
            {onZoomOut && (
              <g
                transform={`translate(${plateW - upBtnW - 6}, ${(plateH * 0.5 - 10.5).toFixed(1)})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onZoomOut();
                }}
                style={{ cursor: 'pointer' }}
              >
                <title>Zoom out one hierarchy level</title>
                <rect
                  x={0}
                  y={0}
                  width={upBtnW}
                  height={21}
                  rx={6}
                  fill={hexToRgba(baseColor, theme === 'dark' ? 0.25 : 0.14)}
                  stroke={hexToRgba(baseColor, 0.55)}
                  strokeWidth={1}
                />
                <g transform="translate(6, 4.5)">
                  <ArrowUpLeft
                    size={12}
                    strokeWidth={2.2}
                    color={theme === 'dark' ? '#F8FAFC' : shadeHexColor(baseColor, -0.35)}
                  />
                </g>
                <text
                  x={21}
                  y={14}
                  fill={theme === 'dark' ? '#F8FAFC' : shadeHexColor(baseColor, -0.4)}
                  fontSize={9.2}
                  fontWeight={700}
                  fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
                >
                  Up Level
                </text>
              </g>
            )}
          </g>

          {/* Left (Incoming) & Right (Outgoing) External Boundary Interface Port Pads */}
          {boundaryPorts.map((port) => {
            const { isActive, isSelected, isHovered, strokeColor, compareRole } =
              resolvePortState(port);
            const isHighlighted = isActive || isSelected || isHovered || Boolean(compareRole);

            const isDenseSide = port.side === 'left' ? denseLeft : denseRight;
            const peerLabel = truncateText(
              port.externalEntity.shortLabel || port.externalEntity.name,
              isDenseSide ? 14 : 17,
            );
            const dirText = port.bidirectional
              ? port.side === 'left'
                ? `↔ ${peerLabel}`
                : `${peerLabel} ↔`
              : port.side === 'left'
                ? `← ${peerLabel}`
                : `${peerLabel} →`;

            const badgeText = truncateText(port.interconnectBadge, isDenseSide ? 16 : 20);
            const extraCount = port.count > 1 ? `+${port.count - 1}` : '';

            // When a side has >= 6 ports, render a razor-clean 1-row 16.5px port pill so adjacent ports NEVER overlap!
            const singleRowPeerW = Math.ceil(dirText.length * 5.2) + 20;
            const singleRowBusW = Math.ceil(badgeText.length * 4.85) + (extraCount ? 24 : 10);
            const topTextW = dirText.length * 5.45 + 28;
            const botTextW = badgeText.length * 5.0 + (extraCount ? 28 : 12);

            const cardW = isDenseSide
              ? Math.min(206, Math.max(136, singleRowPeerW + singleRowBusW + 8))
              : Math.min(156, Math.max(108, Math.max(topTextW, botTextW)));
            const cardH = isDenseSide ? 16.5 : 29;

            const cardOffsetX = port.side === 'left' ? -cardW - 10 : 10;
            const cardOffsetY = -cardH * 0.5;
            const extColor = port.externalEntity.zoneColor || strokeColor;

            return (
              <g
                key={`bport-pad-${port.id}`}
                data-iso-ui="boundary-port"
                data-link-id={port.bus.id}
                transform={`translate(${port.portIso.x.toFixed(1)}, ${port.portIso.y.toFixed(1)})`}
                onMouseEnter={() => onHoverPortChange?.(port.id)}
                onMouseLeave={() => onHoverPortChange?.(null)}
              >
                {/* 3D Isometric Gold/Metallic Edge Port Connector Socket on the Chassis Rim */}
                <g
                  style={{ cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectBus(port.bus.id);
                  }}
                >
                  <polygon
                    points="0,-7 11,0 0,7 -11,0"
                    fill={theme === 'dark' ? '#1E293B' : '#FFFFFF'}
                    stroke={strokeColor}
                    strokeWidth={isHighlighted ? 2.2 : 1.6}
                  />
                  <polygon
                    points="0,-3.8 6,0 0,3.8 -6,0"
                    fill={isHighlighted ? '#FBBF24' : strokeColor}
                  />
                </g>

                {/* External Interface Port Pad Card (compact 1-row pill when >= 6 ports on a side, 2-row card otherwise) */}
                <g
                  data-iso-ui="boundary-port-card"
                  transform={`scale(${portFactor.toFixed(3)}) translate(${cardOffsetX.toFixed(1)}, ${cardOffsetY.toFixed(1)})`}
                >
                  <rect
                    x={0}
                    y={0}
                    width={cardW}
                    height={cardH}
                    rx={isDenseSide ? 8.25 : 6.5}
                    fill={palette.pillBg}
                    stroke={isHighlighted ? strokeColor : hexToRgba(strokeColor, 0.72)}
                    strokeWidth={isHighlighted ? 1.7 : 1.15}
                    style={{
                      cursor: 'pointer',
                      filter: isHighlighted
                        ? `drop-shadow(0 3px 8px ${hexToRgba(strokeColor, 0.42)})`
                        : `drop-shadow(0 1px 4px ${palette.shadow})`,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectBus(port.bus.id);
                    }}
                  />

                  {isDenseSide ? (
                    <>
                      {/* Left segment: clickable external peer jump */}
                      <g
                        style={{ cursor: 'pointer' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onJumpToExternalEntity(port.externalEntity);
                        }}
                      >
                        <title>{`Jump to external peer: ${port.externalEntity.name}`}</title>
                        <rect
                          x={1.5}
                          y={1.5}
                          width={singleRowPeerW}
                          height={cardH - 3}
                          rx={6.75}
                          fill={hexToRgba(extColor, theme === 'dark' ? 0.22 : 0.11)}
                        />
                        <circle cx={7.5} cy={cardH * 0.5} r={2.2} fill={extColor} />
                        <text
                          x={12.5}
                          y={cardH * 0.5 + 2.8}
                          fill={palette.text}
                          fontSize={7.8}
                          fontWeight={700}
                          fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
                        >
                          {dirText}
                        </text>
                      </g>
                      {/* Right segment: explicit interconnect type badge */}
                      <text
                        x={singleRowPeerW + 6}
                        y={cardH * 0.5 + 2.7}
                        fill={theme === 'dark' ? '#E2E8F0' : shadeHexColor(strokeColor, -0.28)}
                        fontSize={7.4}
                        fontWeight={600}
                        fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                        pointerEvents="none"
                      >
                        {badgeText}
                      </text>
                      {extraCount && (
                        <text
                          x={cardW - 6}
                          y={cardH * 0.5 + 2.6}
                          textAnchor="end"
                          fill={strokeColor}
                          fontSize={7.2}
                          fontWeight={700}
                          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                          pointerEvents="none"
                        >
                          {extraCount}
                        </text>
                      )}
                    </>
                  ) : (
                    <>
                      {/* Row 1: External Neighbor Jump Link (`← <External Neighbor>` / `<External Neighbor> →`) */}
                      <g
                        style={{ cursor: 'pointer' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onJumpToExternalEntity(port.externalEntity);
                        }}
                      >
                        <title>{`Jump to external peer: ${port.externalEntity.name}${port.externalZoneLabel ? ` (${port.externalZoneLabel})` : ''}`}</title>
                        <rect
                          x={2}
                          y={1.5}
                          width={cardW - 4}
                          height={13.5}
                          rx={4.5}
                          fill={hexToRgba(extColor, theme === 'dark' ? 0.2 : 0.1)}
                        />
                        <circle cx={8.5} cy={8.4} r={2.4} fill={extColor} />
                        <text
                          x={14}
                          y={11.6}
                          fill={palette.text}
                          fontSize={8.6}
                          fontWeight={700}
                          fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
                        >
                          {dirText}
                        </text>
                        <text
                          x={cardW - 6.5}
                          y={11.5}
                          textAnchor="end"
                          fill={theme === 'dark' ? '#93C5FD' : extColor}
                          fontSize={8.2}
                          fontWeight={700}
                          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                        >
                          ↗
                        </text>
                      </g>

                      {/* Row 2: Explicit Interconnect Type Badge (clickable to inspect BusLink) */}
                      <g
                        style={{ cursor: 'pointer' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectBus(port.bus.id);
                        }}
                      >
                        <title>{`Inspect interconnect: ${port.bus.interconnectType ?? port.bus.label}`}</title>
                        <circle cx={8.5} cy={22} r={2.1} fill={strokeColor} />
                        <text
                          x={14}
                          y={25}
                          fill={theme === 'dark' ? '#E2E8F0' : shadeHexColor(strokeColor, -0.25)}
                          fontSize={8.1}
                          fontWeight={600}
                          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                        >
                          {badgeText}
                        </text>
                        {extraCount && (
                          <g transform={`translate(${cardW - 23}, 16.8)`}>
                            <rect
                              x={0}
                              y={0}
                              width={19}
                              height={10.2}
                              rx={5.1}
                              fill={strokeColor}
                            />
                            <text
                              x={9.5}
                              y={7.6}
                              textAnchor="middle"
                              fill="#FFFFFF"
                              fontSize={7.2}
                              fontWeight={700}
                              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                            >
                              {extraCount}
                            </text>
                          </g>
                        )}
                      </g>
                    </>
                  )}
                </g>
              </g>
            );
          })}
        </>
      )}
    </g>
  );
};
