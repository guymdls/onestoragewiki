import React, { useMemo } from 'react';
import {
  computeStackFloorLiftY,
  type IsoBoundaryPort,
  type IsoDrilledChassisLayout,
} from '../../layout/elkIsoLayout';
import type { Entity } from '../../schema/atlas';
import type { CompareRole } from './IsoBlock';
import { IsoHardwareSculpture } from './IsoHardwareSculpture';
import { renderMediumStyledTrace } from './IsoLink';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  getCadCounterTransform,
  lodLabelFactor,
  pointsToSvgPath,
  toIso,
  truncateText,
  type CadViewPresetKind,
  type IsoPoint,
} from './isoMath';
import {
  ISO_SHADER_IDS,
  resolveCadPacketColor,
  resolvePcbSubstrateMaterial,
} from './isoShaders';

export interface DecollidedBoundaryPortTab {
  portId: string;
  side: 'left' | 'right';
  anchorIso: IsoPoint;
  liftedAnchorIso: IsoPoint;
  tabW: number;
  tabH: number;
  portFactor: number;
  dirText: string;
  extraCount: string;
}

/**
 * Computes exact de-collided external boundary port card geometry along left/right
 * chassis rims so `IsoDrilledChassis` rendering and `IsoCanvas` collision avoidance
 * (off-screen stubs, hop badges, edge callouts) share 100% identical bounding boxes.
 */
export function computeDecollidedBoundaryPortTabs(
  boundaryPorts: IsoBoundaryPort[],
  zoomScale: number,
  isStackedFloorChassis: boolean,
  explodeFactor: number,
  cadViewPreset: CadViewPresetKind = 'isometric',
): {
  portFactor: number;
  tabsById: Map<string, DecollidedBoundaryPortTab>;
} {
  const leftPorts = boundaryPorts.filter((p) => p.side === 'left');
  const rightPorts = boundaryPorts.filter((p) => p.side === 'right');
  const maxSideCount = Math.max(leftPorts.length, rightPorts.length);

  const portFactor = lodLabelFactor(
    zoomScale,
    9.0,
    maxSideCount >= 6 ? 1.28 : 1.62,
    maxSideCount >= 6 ? 9.2 : 10.0,
  );

  const tabsById = new Map<string, DecollidedBoundaryPortTab>();

  const spreadSide = (ports: IsoBoundaryPort[], side: 'left' | 'right') => {
    if (ports.length === 0) return;
    const sorted = [...ports].sort((a, b) => a.portIso.y - b.portIso.y);
    const minStepY = 18.5 * portFactor;
    const ys = sorted.map((p) => p.portIso.y);

    for (let i = 1; i < ys.length; i++) {
      if (ys[i] - ys[i - 1] < minStepY) {
        ys[i] = ys[i - 1] + minStepY;
      }
    }
    const origMean = sorted.reduce((acc, p) => acc + p.portIso.y, 0) / sorted.length;
    const newMean = ys.reduce((acc, v) => acc + v, 0) / ys.length;
    const shiftY = origMean - newMean;

    sorted.forEach((port, idx) => {
      const outDir = side === 'left' ? -1 : 1;
      const staggerX = sorted.length >= 5 ? (idx % 2) * 10 * outDir : 0;
      const anchorIso: IsoPoint = {
        x: port.portIso.x + outDir * 14 * portFactor + staggerX,
        y: ys[idx] + shiftY,
      };
      const portLiftY = isStackedFloorChassis
        ? computeStackFloorLiftY(
            port.internalFloorLevel,
            port.stackFloorHeight,
            explodeFactor,
            cadViewPreset,
          )
        : 0;
      const peerLabel = truncateText(
        port.externalEntity.shortLabel || port.externalEntity.name,
        18,
      );
      const dirText = port.bidirectional
        ? `↔ ${peerLabel}`
        : port.side === 'left'
          ? `← ${peerLabel}`
          : `→ ${peerLabel}`;
      const extraCount = port.count > 1 ? `×${port.count}` : '';
      const countW = extraCount ? Math.max(20, extraCount.length * 5.6 + 8) : 0;
      const chevronW = 10;
      const tabW = Math.min(
        174,
        Math.max(92, Math.ceil(dirText.length * 5.45) + 20 + countW + chevronW),
      );
      tabsById.set(port.id, {
        portId: port.id,
        side,
        anchorIso,
        liftedAnchorIso: { x: anchorIso.x, y: anchorIso.y + portLiftY },
        tabW,
        tabH: 19,
        portFactor,
        dirText,
        extraCount,
      });
    });
  };

  spreadSide(leftPorts, 'left');
  spreadSide(rightPorts, 'right');

  return { portFactor, tabsById };
}

export interface IsoDrilledChassisProps {
  chassis: IsoDrilledChassisLayout;
  theme: 'light' | 'dark';
  zoomScale?: number;
  selectedEntityId?: string | null;
  selectedLinkId?: string | null;
  activeLinkSet: Set<string>;
  compareLinkRoleMap?: Map<string, CompareRole>;
  hoveredPortId?: string | null;
  activeBoundaryPortId?: string | null;
  renderPart?: 'both' | 'slab' | 'overlay';
  /** CAD Studio optional controls. */
  explodeFactor?: number;
  showHeatsink?: boolean;
  xrayMode?: boolean;
  showCalloutLabels?: boolean;
  livePacketsActive?: boolean;
  cadViewPreset?: CadViewPresetKind;
  onSelectEntity: (entityId: string) => void;
  onSelectBus: (busId: string) => void;
  onJumpToExternalEntity: (externalEntity: Entity) => void;
  onBoundaryPortClick?: (port: IsoBoundaryPort, event: React.MouseEvent) => void;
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
  activeBoundaryPortId = null,
  renderPart = 'both',
  explodeFactor = 0,
  xrayMode = false,
  showCalloutLabels = true,
  livePacketsActive = true,
  cadViewPreset = 'isometric',
  onSelectEntity,
  onSelectBus,
  onJumpToExternalEntity,
  onBoundaryPortClick,
  onHoverPortChange,
}) => {
  const {
    entity,
    rect,
    isoTopFace,
    innerFloorFace,
    topPath,
    leftPath,
    rightPath,
    innerFloorPath,
    extrudeDepth,
    nameplateIso,
    boundaryPorts,
    isStackedFloorChassis,
    stackFloorCount,
    stackFloorHeight,
  } = chassis;
  const topFloorLiftY = isStackedFloorChassis
    ? computeStackFloorLiftY(
        Math.max(0, (stackFloorCount ?? 1) - 1),
        stackFloorHeight,
        explodeFactor,
        cadViewPreset,
      )
    : 0;

  const palette = CANVAS_PALETTE[theme];
  const isDark = theme === 'dark';
  const baseColor = entity.zoneColor || '#0EA5E9';
  const isChassisSelected = selectedEntityId === entity.id;
  const pcb = resolvePcbSubstrateMaterial(entity, theme);
  const isGlassChassis = pcb.kind === 'virtual-glass' || pcb.kind === 'software-glass';

  const showSlab = renderPart === 'both' || renderPart === 'slab';
  const showOverlay = renderPart === 'both' || renderPart === 'overlay';

  const rimStroke = isChassisSelected
    ? baseColor
    : xrayMode
      ? '#0284C7'
      : pcb.wallStroke;

  // Soft studio ambient + contact board shadows (crisp light shadow in Light mode, ZERO black puddle!)
  const ambientShadowPath = pointsToSvgPath(
    isoTopFace.map((pt) => ({ x: pt.x, y: pt.y + extrudeDepth + 12 })),
    true,
  );
  const contactShadowPath = pointsToSvgPath(
    isoTopFace.map((pt) => ({ x: pt.x, y: pt.y + extrudeDepth + 4 })),
    true,
  );

  // Multi-layer PCB internal copper ground/power plane stripe along extruded chassis walls
  const pcbCopperSeamZ = -extrudeDepth * 0.48;
  const pcbWallSeamPath = pointsToSvgPath(
    [
      toIso(rect.x, rect.y + rect.height, pcbCopperSeamZ),
      toIso(rect.x + rect.width, rect.y + rect.height, pcbCopperSeamZ),
      toIso(rect.x + rect.width, rect.y, pcbCopperSeamZ),
    ],
    false,
  );

  const frontVRidgePath =
    isoTopFace.length >= 4
      ? pointsToSvgPath([isoTopFace[3], isoTopFace[2], isoTopFace[1]], false)
      : '';
  const frontCornerSpinePath =
    isoTopFace.length >= 3
      ? pointsToSvgPath(
          [isoTopFace[2], { x: isoTopFace[2].x, y: isoTopFace[2].y + extrudeDepth }],
          false,
        )
      : '';

  // Sleek Floating White CAD Chassis Header Card (no duplicate in-SVG Up Level button!)
  const headerFactor = lodLabelFactor(zoomScale, 11.0, 1.36, 10.6);
  const titleText = truncateText(entity.name.toUpperCase(), 34);
  const specChips = (entity.specs ?? []).slice(0, 2);
  const rawSpecsRow = specChips
    .map((s) => `${s.label}: ${truncateText(s.value, 14)}`)
    .join(' · ');
  const specsRowText = rawSpecsRow ? truncateText(rawSpecsRow, 46) : '';
  const titleW = Math.max(136, Math.ceil(titleText.length * 7.05) + 18);
  const specsW = specsRowText ? Math.ceil(specsRowText.length * 5.85) + 18 : 0;
  const bodyW = Math.max(titleW, specsW);
  const plateW = 46 + bodyW + 14;
  const plateH = specChips.length > 0 ? 38 : 26;

  const { portFactor, tabsById: decollidedTabsById } = useMemo(
    () =>
      computeDecollidedBoundaryPortTabs(
        boundaryPorts,
        zoomScale,
        Boolean(isStackedFloorChassis),
        explodeFactor,
        cadViewPreset,
      ),
    [boundaryPorts, zoomScale, isStackedFloorChassis, explodeFactor, cadViewPreset],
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
    const isSelected =
      (selectedLinkId !== null && port.busIds.includes(selectedLinkId)) ||
      activeBoundaryPortId === port.id;
    const isHovered = hoveredPortId === port.id;
    const pkt = resolveCadPacketColor(port.dominantPlane, port.medium);
    const strokeColor = compareRole ? COMPARE_THEME[compareRole] : pkt.dot;
    return { isActive, isSelected, isHovered, strokeColor, compareRole };
  };

  return (
    <g data-drilled-chassis-id={entity.id} data-pcb-kind={pcb.kind}>
      {showSlab && (
        <>
          {/* Skip flat backdrop slab when rendered as a Z-stacked isometric floor tower (Floor 0 IS the solid PCB!) */}
          {!isStackedFloorChassis && (
            <>
          {/* Soft architectural studio board shadows (light in Light theme, rich in Dark theme) */}
          <path
            d={ambientShadowPath}
            fill={isDark ? 'rgba(2, 6, 23, 0.48)' : 'rgba(15, 23, 42, 0.1)'}
            opacity={xrayMode ? 0.14 : 1}
          />
          <path
            d={contactShadowPath}
            fill={isDark ? 'rgba(2, 6, 23, 0.65)' : 'rgba(15, 23, 42, 0.16)'}
            opacity={xrayMode ? 0.16 : 1}
          />

          {/* Thick Theme-Aware 3D Multi-Layer PCB Extruded Walls */}
          <path
            d={leftPath}
            fill={pcb.leftWallFill}
            fillOpacity={xrayMode ? 0.25 : 1}
            stroke={pcb.wallStroke}
            strokeWidth={1.35}
            strokeLinejoin="round"
          />
          <path
            d={rightPath}
            fill={pcb.rightWallFill}
            fillOpacity={xrayMode ? 0.25 : 1}
            stroke={pcb.wallStroke}
            strokeWidth={1.35}
            strokeLinejoin="round"
          />

          {/* Internal PCB copper plane laminate seam (only on physical hardware PCBs) */}
          {!xrayMode && !isGlassChassis && (
            <path
              d={pcbWallSeamPath}
              fill="none"
              stroke={pcb.copperPlaneColor}
              strokeWidth={1.15}
              opacity={0.78}
              pointerEvents="none"
            />
          )}

          {/* Theme-Aware Multi-Layer PCB / Frosted Software-Virtual Top Deck */}
          <path
            d={topPath}
            fill={
              xrayMode
                ? isDark
                  ? 'rgba(15, 23, 42, 0.24)'
                  : 'rgba(224, 242, 254, 0.35)'
                : pcb.topFill
            }
            stroke={rimStroke}
            strokeWidth={isChassisSelected ? 2.6 : 1.65}
            strokeDasharray={xrayMode || isGlassChassis ? '6 4' : undefined}
            strokeLinejoin="round"
            style={{ cursor: 'pointer' }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectEntity(entity.id);
            }}
          />

          {!xrayMode && (
            <path
              d={topPath}
              fill={`url(#${isGlassChassis ? ISO_SHADER_IDS.glassSpecularSheen : ISO_SHADER_IDS.zoneBoardSheen})`}
              pointerEvents="none"
            />
          )}

          {frontVRidgePath && (
            <>
              <path
                d={frontVRidgePath}
                fill="none"
                stroke={pcb.rimHighlight}
                strokeWidth={1.3}
                strokeLinecap="round"
                strokeLinejoin="round"
                pointerEvents="none"
              />
              <path
                d={frontCornerSpinePath}
                fill="none"
                stroke={isDark ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 255, 255, 0.85)'}
                strokeWidth={1.1}
                pointerEvents="none"
              />
            </>
          )}

          {/* Etched PCB silkscreen inner perimeter */}
          <path
            d={innerFloorPath}
            fill={xrayMode ? 'none' : pcb.innerFloorFill}
            stroke={pcb.silkscreenStroke}
            strokeWidth={1.0}
            strokeDasharray="6 4"
            strokeLinejoin="round"
            pointerEvents="none"
          />

          {/* 4 Brushed Silver Cylindrical M3 Corner Mounting Screw Standoffs (physical PCBs) or Glass Anchor Nodes */}
          {innerFloorFace.map((corner, idx) =>
            isGlassChassis ? (
              <g
                key={idx}
                transform={`translate(${corner.x.toFixed(1)}, ${corner.y.toFixed(1)})`}
                pointerEvents="none"
              >
                <circle
                  cx={0}
                  cy={0}
                  r={3.2}
                  fill={isDark ? '#0F172A' : '#FFFFFF'}
                  stroke={pcb.wallStroke}
                  strokeWidth={1.3}
                />
                <circle cx={0} cy={0} r={1.25} fill={pcb.wallStroke} />
              </g>
            ) : (
              <g
                key={idx}
                transform={`translate(${corner.x.toFixed(1)}, ${corner.y.toFixed(1)})`}
                pointerEvents="none"
              >
                <ellipse
                  cx={0}
                  cy={0.6}
                  rx={6.3}
                  ry={3.65}
                  fill={isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(255, 255, 255, 0.7)'}
                  stroke={isDark ? 'rgba(203, 213, 225, 0.45)' : '#94A3B8'}
                  strokeWidth={0.75}
                />
                <ellipse cx={0} cy={0.5} rx={4.7} ry={2.75} fill={pcb.screwCollarFill} />
                <ellipse
                  cx={0}
                  cy={-0.8}
                  rx={4.5}
                  ry={2.6}
                  fill={`url(#${ISO_SHADER_IDS.m3ScrewTop}) #CBD5E1`}
                  stroke={isDark ? '#CBD5E1' : '#94A3B8'}
                  strokeWidth={0.65}
                />
                <ellipse cx={0} cy={-0.8} rx={1.6} ry={0.92} fill="#475569" />
              </g>
            ),
          )}
            </>
          )}

          {/* Burnished Copper Boundary Port Microstrip Traces + Streaming Packet Dots */}
          {boundaryPorts.map((port) => {
            if (!port.svgPath) return null;
            const { isActive, isSelected, isHovered, strokeColor, compareRole } =
              resolvePortState(port);
            const isHighlighted = isActive || isSelected || isHovered || Boolean(compareRole);
            const hasAnyActiveStep = activeLinkSet.size > 0;
            const portDimmed = hasAnyActiveStep && !isActive;
            const portLiftY = isStackedFloorChassis
              ? computeStackFloorLiftY(
                  port.internalFloorLevel,
                  port.stackFloorHeight,
                  explodeFactor,
                  cadViewPreset,
                )
              : 0;

            const portOpacity = isHighlighted
              ? 1
              : portDimmed
                ? 0.28
                : isDark
                  ? 0.45
                  : 0.38;

            return (
              <g
                key={`bport-trace-${port.id}`}
                data-link-id={port.bus.id}
                transform={
                  Math.abs(portLiftY) > 0.05 ? `translate(0, ${portLiftY.toFixed(1)})` : undefined
                }
                style={{
                  cursor: 'pointer',
                  opacity: portOpacity,
                  transition: 'opacity 180ms ease',
                }}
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
                  dominantPlane: port.dominantPlane,
                  strokeColor,
                  coreBgColor: palette.background,
                  shadowColor: palette.shadow,
                  baseWidth: (isHighlighted ? 2.25 : 1.65) * screenComp,
                  isHighlighted,
                  isActive,
                  isDimmed: portDimmed,
                  hasCompare: Boolean(compareRole),
                  livePacketsActive: livePacketsActive && isHighlighted,
                  isDark,
                  screenComp,
                  isHovered,
                })}
              </g>
            );
          })}
        </>
      )}

      {showOverlay && (
        <>
          {/* Sleek Floating White CAD Chassis Header Card (Counter-Transformed!) */}
          <g
            data-iso-ui="chassis-nameplate"
            transform={`${getCadCounterTransform(nameplateIso.x, nameplateIso.y + topFloorLiftY - (isStackedFloorChassis ? 46 : 24) * headerFactor, cadViewPreset)} scale(${headerFactor.toFixed(3)}) translate(${(-plateW * 0.5).toFixed(1)}, ${(-plateH * 0.5).toFixed(1)})`}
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
              rx={11}
              fill={isDark ? 'rgba(15, 23, 42, 0.96)' : '#FFFFFF'}
              stroke={isChassisSelected ? baseColor : isDark ? '#334155' : '#CBD5E1'}
              strokeWidth={isChassisSelected ? 2.0 : 1.2}
              style={{
                filter: isDark
                  ? 'drop-shadow(0 5px 14px rgba(2, 6, 23, 0.65))'
                  : 'drop-shadow(0 4px 10px rgba(15, 23, 42, 0.11))',
              }}
            />

            <g transform={`translate(24, ${(plateH * 0.5 + 2).toFixed(1)})`}>
              <IsoHardwareSculpture
                entity={entity}
                accentColor={baseColor}
                theme={theme}
                scale={0.6}
                isHighlighted={true}
              />
            </g>

            <text
              x={45}
              y={specChips.length > 0 ? 15.5 : 17.5}
              fill={isDark ? '#F8FAFC' : '#0F172A'}
              fontSize={11.2}
              fontWeight={700}
              letterSpacing="0.03em"
              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            >
              {titleText}
            </text>

            {specChips.length > 0 && (
              <text
                x={45}
                y={29.5}
                fill={isDark ? '#94A3B8' : '#475569'}
                fontSize={8.4}
                fontWeight={600}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {specsRowText}
              </text>
            )}
          </g>

          {/* Perimeter Gold-Finger Boundary Sockets & Compact Non-Overlapping Callout Tabs */}
          {boundaryPorts.map((port) => {
            const { isActive, isSelected, isHovered, strokeColor, compareRole } =
              resolvePortState(port);
            const isHighlighted = isActive || isSelected || isHovered || Boolean(compareRole);

            const computedTab = decollidedTabsById.get(port.id);
            const dirText =
              computedTab?.dirText ??
              (port.bidirectional
                ? `↔ ${truncateText(port.externalEntity.shortLabel || port.externalEntity.name, 18)}`
                : port.side === 'left'
                  ? `← ${truncateText(port.externalEntity.shortLabel || port.externalEntity.name, 18)}`
                  : `→ ${truncateText(port.externalEntity.shortLabel || port.externalEntity.name, 18)}`);
            const extraCount = computedTab?.extraCount ?? (port.count > 1 ? `×${port.count}` : '');
            const countW = extraCount ? Math.max(20, extraCount.length * 5.6 + 8) : 0;
            const chevronW = 10;
            const tabW = computedTab?.tabW ?? 110;
            const tabH = computedTab?.tabH ?? 19;
            const isPortOpen = activeBoundaryPortId === port.id;
            const extColor = port.externalEntity.zoneColor || strokeColor;
            const portLiftY = isStackedFloorChassis
              ? computeStackFloorLiftY(
                  port.internalFloorLevel,
                  port.stackFloorHeight,
                  explodeFactor,
                  cadViewPreset,
                )
              : 0;

            const tabAnchor = computedTab?.anchorIso ?? {
              x: port.portIso.x + (port.side === 'left' ? -14 : 14),
              y: port.portIso.y,
            };
            const localCardX = port.side === 'left' ? -tabW : 0;

            return (
              <g
                key={`bport-pad-${port.id}`}
                data-iso-ui="boundary-port"
                data-consolidated-port={port.isConsolidatedDomainPort ? 'true' : undefined}
                data-link-id={port.bus.id}
                transform={
                  Math.abs(portLiftY) > 0.05 ? `translate(0, ${portLiftY.toFixed(1)})` : undefined
                }
                onMouseEnter={() => onHoverPortChange?.(port.id)}
                onMouseLeave={() => onHoverPortChange?.(null)}
              >
                {/* Thin leader wire connecting gold edge socket to de-collided callout tab */}
                {(showCalloutLabels || isHighlighted) && (
                  <line
                    x1={port.portIso.x}
                    y1={port.portIso.y}
                    x2={tabAnchor.x}
                    y2={tabAnchor.y}
                    stroke={isHighlighted ? strokeColor : isDark ? '#475569' : '#94A3B8'}
                    strokeWidth={0.9}
                    strokeDasharray="2 2"
                    pointerEvents="none"
                  />
                )}

                {/* 3D Brushed Metallic / Gold Edge Connector Socket on Chassis Rim */}
                <g
                  transform={`translate(${port.portIso.x.toFixed(1)}, ${port.portIso.y.toFixed(1)})`}
                  style={{ cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onBoundaryPortClick) {
                      onBoundaryPortClick(port, e);
                    } else {
                      onSelectBus(port.bus.id);
                    }
                  }}
                >
                  <polygon
                    points="-9.5,0 0,5.8 9.5,0 9.5,2.8 0,8.6 -9.5,2.8"
                    fill={isDark ? '#0B0E14' : '#94A3B8'}
                    stroke={isDark ? '#334155' : '#64748B'}
                    strokeWidth={0.85}
                  />
                  <polygon
                    points="0,-5.8 9.5,0 0,5.8 -9.5,0"
                    fill={isDark ? '#1E293B' : '#F8FAFC'}
                    stroke={isHighlighted ? strokeColor : isDark ? '#64748B' : '#94A3B8'}
                    strokeWidth={isHighlighted ? 1.9 : 1.2}
                  />
                  <polygon
                    points="0,-3.2 5.4,0 0,3.2 -5.4,0"
                    fill={`url(#${ISO_SHADER_IDS.goldTop}) #FBBF24`}
                  />
                </g>

                {/* Compact Non-Overlapping Clickable External Peer Port Group Button (Counter-Transformed!) */}
                {(showCalloutLabels || isHighlighted) && (
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label={`External port group ${port.externalEntity.name} (${port.count} ${port.count === 1 ? 'bus' : 'buses'}) — click to view underlying buses`}
                    aria-expanded={isPortOpen}
                    data-iso-ui="boundary-port-card"
                    data-boundary-port-id={port.id}
                    data-port-bus-count={port.count}
                    transform={`${getCadCounterTransform(tabAnchor.x, tabAnchor.y, cadViewPreset)} scale(${portFactor.toFixed(3)}) translate(${localCardX.toFixed(1)}, ${(-tabH * 0.5).toFixed(1)})`}
                    style={{ cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onBoundaryPortClick) {
                        onBoundaryPortClick(port, e);
                      } else {
                        onJumpToExternalEntity(port.externalEntity);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        if (onBoundaryPortClick) {
                          onBoundaryPortClick(
                            port,
                            e as unknown as React.MouseEvent,
                          );
                        } else {
                          onJumpToExternalEntity(port.externalEntity);
                        }
                      }
                    }}
                  >
                    <title>{`${port.externalEntity.name} (${port.count} ${port.count === 1 ? 'bus' : 'buses'}) — click to view buses & jump to far end`}</title>
                    <rect
                      x={0}
                      y={0}
                      width={tabW}
                      height={tabH}
                      rx={tabH * 0.5}
                      fill={
                        isPortOpen
                          ? isDark
                            ? 'rgba(2, 132, 199, 0.28)'
                            : '#EFF6FF'
                          : isDark
                            ? 'rgba(15, 23, 42, 0.96)'
                            : '#FFFFFF'
                      }
                      stroke={
                        isPortOpen || isHighlighted
                          ? strokeColor
                          : isDark
                            ? '#334155'
                            : '#CBD5E1'
                      }
                      strokeWidth={isPortOpen ? 1.9 : isHighlighted ? 1.65 : 1.1}
                      style={{
                        filter: isDark
                          ? 'drop-shadow(0 2px 6px rgba(2, 6, 23, 0.58))'
                          : 'drop-shadow(0 2px 6px rgba(15, 23, 42, 0.11))',
                      }}
                    />
                    <circle cx={8.5} cy={tabH * 0.5} r={2.6} fill={extColor} />
                    <text
                      x={14.5}
                      y={tabH * 0.5 + 3.0}
                      fill={isDark ? '#F8FAFC' : '#0F172A'}
                      fontSize={8.5}
                      fontWeight={700}
                      fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
                      pointerEvents="none"
                    >
                      {dirText}
                    </text>
                    {extraCount && (
                      <g
                        transform={`translate(${tabW - countW - chevronW - 2}, 3.6)`}
                        pointerEvents="none"
                      >
                        <rect
                          x={0}
                          y={0}
                          width={countW}
                          height={11.8}
                          rx={5.9}
                          fill={strokeColor}
                        />
                        <text
                          x={countW * 0.5}
                          y={8.6}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize={7.6}
                          fontWeight={800}
                          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {extraCount}
                        </text>
                      </g>
                    )}
                    {/* Subtle dropdown chevron signaling interactive bus picker */}
                    <path
                      d={`M ${(tabW - 8.5).toFixed(1)} ${(tabH * 0.5 - 1.5).toFixed(1)} L ${(tabW - 6.0).toFixed(1)} ${(tabH * 0.5 + 1.5).toFixed(1)} L ${(tabW - 3.5).toFixed(1)} ${(tabH * 0.5 - 1.5).toFixed(1)}`}
                      fill="none"
                      stroke={isHighlighted || isPortOpen ? strokeColor : isDark ? '#94A3B8' : '#64748B'}
                      strokeWidth={1.3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents="none"
                    />
                  </g>
                )}
              </g>
            );
          })}
        </>
      )}
    </g>
  );
};
