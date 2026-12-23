import React from 'react';
import { ZoomIn } from 'lucide-react';
import {
  computeStackFloorLiftY,
  resolveStackBandKind,
  type IsoLayoutNode,
} from '../../layout/elkIsoLayout';
import type { CompareRole, StackPreviewState, StackVisualState } from './IsoBlock';
import { IsoHardwareSculpture } from './IsoHardwareSculpture';
import {
  COMPARE_THEME,
  LOD_SUBTITLE_MIN_SCALE,
  VERIFIED_MUTATION_COLOR,
  extrudeFrontVRidgePath,
  getCadCounterTransform,
  hexToRgba,
  lodLabelFactor,
  pointsToSvgPath,
  shadeHexColor,
  toIso,
  truncateText,
  type CadViewPresetKind,
} from './isoMath';
import {
  ISO_SHADER_IDS,
  resolvePcbSubstrateMaterial,
  resolveStackBandMaterial,
} from './isoShaders';

export interface IsoZoneProps {
  node: IsoLayoutNode;
  theme: 'light' | 'dark';
  isActive: boolean;
  isFocused: boolean;
  isSelected: boolean;
  isHovered: boolean;
  isMutated: boolean;
  isDimmed: boolean;
  compareRole?: CompareRole | null;
  stepSequenceNumbers?: number[];
  /** Spec Lens & Directional I/O Trace overlays (driven 100% by specCatalog / traceHighlight). */
  specDotColors?: string[];
  showSpecDots?: boolean;
  lensBadgeNumber?: number | null;
  lensGlowColor?: string | null;
  traceDimmed?: boolean;
  isTraceFocus?: boolean;
  /** Dynamic Stack Configurator visual state (`active` vs `bypassed` in Dim mode). */
  stackState?: StackVisualState;
  stackBypassReason?: string | null;
  /** Live hover preview overlay when hovering an option in the Stack Builder (`add` = green pulse +, `bypass` = amber dashed -). */
  stackPreviewState?: StackPreviewState;
  renderPart?: 'both' | 'mat' | 'pill';
  /** Current camera scale; keeps zone title pills legible >= 11px on screen. */
  zoomScale?: number;
  /** CAD Studio optional controls. */
  explodeFactor?: number;
  showHeatsink?: boolean;
  xrayMode?: boolean;
  showCalloutLabels?: boolean;
  showSpecLayers?: boolean;
  livePacketsActive?: boolean;
  cadViewPreset?: CadViewPresetKind;
  onSelect: (entityId: string) => void;
  onDrillDown: (entityId: string) => void;
  onHoverChange: (entityId: string | null) => void;
}

const OUTER_PCB_SLAB_DEPTH = 15;
const INNER_PCB_SLAB_DEPTH = 8.5;

export const IsoZone: React.FC<IsoZoneProps> = ({
  node,
  theme,
  isActive,
  isFocused,
  isSelected,
  isHovered,
  isMutated,
  isDimmed,
  compareRole = null,
  specDotColors,
  showSpecDots = false,
  lensBadgeNumber = null,
  lensGlowColor = null,
  traceDimmed = false,
  isTraceFocus = false,
  stackState = 'none',
  stackBypassReason = null,
  stackPreviewState = 'none',
  renderPart = 'both',
  zoomScale = 1,
  explodeFactor = 0,
  xrayMode = false,
  showCalloutLabels = true,
  cadViewPreset = 'isometric',
  onSelect,
  onDrillDown,
  onHoverChange,
}) => {
  const {
    entity,
    topPath,
    rect,
    totalDescendantCount,
    hasVisibleChildren,
    centerIso,
    previewChildren,
  } = node;
  const isDark = theme === 'dark';

  const isStackBand = Boolean(node.isStackBand);
  const isStackedFloor = Boolean(node.isStackedFloor);
  const stackBandKind = isStackBand
    ? (node.stackBandKind ?? resolveStackBandKind(entity).kind)
    : null;
  const bandMat = stackBandKind ? resolveStackBandMaterial(stackBandKind, theme) : null;
  const floorLiftY = isStackedFloor
    ? computeStackFloorLiftY(node.stackFloorLevel, node.stackFloorHeight, explodeFactor, cadViewPreset)
    : 0;

  const baseColor = compareRole
    ? COMPARE_THEME[compareRole]
    : bandMat
      ? bandMat.accent
      : entity.zoneColor || '#0EA5E9';

  const isHighlighted =
    isActive ||
    isFocused ||
    isSelected ||
    isHovered ||
    Boolean(compareRole) ||
    Boolean(lensGlowColor) ||
    isTraceFocus;
  const pcb = resolvePcbSubstrateMaterial(entity, theme);
  const isGlassSubstrate =
    (bandMat ? !bandMat.isSolidPcb : false) ||
    pcb.kind === 'virtual-glass' ||
    pcb.kind === 'software-glass';

  const rimStroke = lensGlowColor
    ? lensGlowColor
    : isFocused
      ? '#FBBF24'
      : isSelected || compareRole
        ? baseColor
        : isHovered || isActive
          ? shadeHexColor(baseColor, isDark ? 0.24 : -0.1)
          : bandMat
            ? bandMat.borderStroke
            : pcb.wallStroke;

  const mutationColor = entity.planeTags.includes('mutation-fault')
    ? '#E11D48'
    : VERIFIED_MUTATION_COLOR;

  const slabDepth = bandMat
    ? isStackedFloor
      ? bandMat.isSolidPcb
        ? 15
        : 6.5
      : bandMat.slabDepth
    : node.depth === 1
      ? OUTER_PCB_SLAB_DEPTH
      : INNER_PCB_SLAB_DEPTH;
  const subZoneExplodeLift =
    !isStackedFloor && node.depth > 1 && explodeFactor > 0 ? explodeFactor * 14 : 0;
  const totalMatTranslateY = isStackedFloor ? floorLiftY : -subZoneExplodeLift;

  const ambientShadowPath = pointsToSvgPath(
    [
      toIso(rect.x + 2, rect.y + 2, -slabDepth - 6),
      toIso(rect.x + rect.width + 2, rect.y + 2, -slabDepth - 6),
      toIso(rect.x + rect.width + 2, rect.y + rect.height + 2, -slabDepth - 6),
      toIso(rect.x + 2, rect.y + rect.height + 2, -slabDepth - 6),
    ],
    true,
  );
  const contactShadowPath = pointsToSvgPath(
    [
      toIso(rect.x, rect.y, -slabDepth - 2),
      toIso(rect.x + rect.width, rect.y, -slabDepth - 2),
      toIso(rect.x + rect.width, rect.y + rect.height, -slabDepth - 2),
      toIso(rect.x, rect.y + rect.height, -slabDepth - 2),
    ],
    true,
  );

  const leftRimPath = pointsToSvgPath(
    [
      toIso(rect.x, rect.y + rect.height, 0),
      toIso(rect.x + rect.width, rect.y + rect.height, 0),
      toIso(rect.x + rect.width, rect.y + rect.height, -slabDepth),
      toIso(rect.x, rect.y + rect.height, -slabDepth),
    ],
    true,
  );
  const rightRimPath = pointsToSvgPath(
    [
      toIso(rect.x + rect.width, rect.y + rect.height, 0),
      toIso(rect.x + rect.width, rect.y, 0),
      toIso(rect.x + rect.width, rect.y, -slabDepth),
      toIso(rect.x + rect.width, rect.y + rect.height, -slabDepth),
    ],
    true,
  );

  const copperLayerPath = pointsToSvgPath(
    [
      toIso(rect.x, rect.y + rect.height, -slabDepth * 0.48),
      toIso(rect.x + rect.width, rect.y + rect.height, -slabDepth * 0.48),
      toIso(rect.x + rect.width, rect.y, -slabDepth * 0.48),
    ],
    false,
  );
  const frontCornerSpinePath = pointsToSvgPath(
    [
      toIso(rect.x + rect.width, rect.y + rect.height, 0),
      toIso(rect.x + rect.width, rect.y + rect.height, -slabDepth),
    ],
    false,
  );
  const topEdgeSpecularPath = extrudeFrontVRidgePath(rect, 0);

  // 4 Brushed Silver Cylindrical M3 Corner Mounting Screw Standoffs (only on solid physical PCB decks!)
  const screwInset = node.depth === 1 ? 13 : 9;
  const showCornerScrews = !isGlassSubstrate && rect.width >= 96 && rect.height >= 76;
  const cornerScrewPts = showCornerScrews
    ? [
        toIso(rect.x + screwInset, rect.y + screwInset, 0),
        toIso(rect.x + rect.width - screwInset, rect.y + screwInset, 0),
        toIso(rect.x + rect.width - screwInset, rect.y + rect.height - screwInset, 0),
        toIso(rect.x + screwInset, rect.y + rect.height - screwInset, 0),
      ]
    : [];

  // Colored West-edge tier stripe + subtle right-side etched watermark for stacked horizontal tier bands
  const bandWestRailPath = bandMat
    ? pointsToSvgPath(
        [
          toIso(rect.x + 2, rect.y + 3, 0.35),
          toIso(rect.x + 9.5, rect.y + 3, 0.35),
          toIso(rect.x + 9.5, rect.y + rect.height - 3, 0.35),
          toIso(rect.x + 2, rect.y + rect.height - 3, 0.35),
        ],
        true,
      )
    : '';
  const bandWatermarkIso = bandMat
    ? toIso(rect.x + rect.width - 68, rect.y + 18, 0.4)
    : null;
  const bandTierOrdinal =
    typeof node.stackBandIndex === 'number'
      ? String(node.stackBandIndex + 1).padStart(2, '0')
      : '';

  const silkInset = node.depth === 1 ? 7 : 5;
  const innerSilkscreenPath =
    hasVisibleChildren && rect.width > 56 && rect.height > 56
      ? pointsToSvgPath(
          [
            toIso(rect.x + silkInset, rect.y + silkInset, 0),
            toIso(rect.x + rect.width - silkInset, rect.y + silkInset, 0),
            toIso(rect.x + rect.width - silkInset, rect.y + rect.height - silkInset, 0),
            toIso(rect.x + silkInset, rect.y + rect.height - silkInset, 0),
          ],
          true,
        )
      : '';

  const goldEdgeFingers =
    node.depth === 1 && pcb.hasEdgeGoldFingers && rect.height >= 90 && !xrayMode
      ? [0.22, 0.32, 0.42, 0.52, 0.62, 0.72].map((frac, idx) => {
          const fy = rect.y + rect.height * frac;
          const fh = Math.min(11, rect.height * 0.06);
          return {
            key: idx,
            path: pointsToSvgPath(
              [
                toIso(rect.x + 1, fy, 0.4),
                toIso(rect.x + 11, fy, 0.4),
                toIso(rect.x + 11, fy + fh, 0.4),
                toIso(rect.x + 1, fy + fh, 0.4),
              ],
              true,
            ),
          };
        })
      : [];

  // Architectural floor display title derived 100% from generic bandKind/entity metadata (0 hardcoded IDs)
  const stackedFloorTitle =
    stackBandKind === 'application'
      ? 'APPLICATION'
      : stackBandKind === 'virtualization'
        ? 'VIRT & TENANCY'
        : stackBandKind === 'kernel'
          ? 'KERNEL (RING 0)'
          : stackBandKind === 'hardware'
            ? 'PHYSICAL HW'
            : truncateText((entity.shortLabel || entity.name).toUpperCase(), 18);
  const floorHeaderLabel = bandTierOrdinal
    ? `${bandTierOrdinal} · ${stackedFloorTitle}`
    : stackedFloorTitle;
  // Anchor leader dot on the exposed West corner bevel of the floor slab (below/left of all block callout pills!)
  const westDeckEdgeIso = isStackedFloor
    ? toIso(rect.x, rect.y + rect.height, -slabDepth - 6)
    : null;
  const floorHeaderFactor = lodLabelFactor(zoomScale, 11.2, 1.62, 11.6);
  const floorLabelW = Math.max(92, Math.ceil(floorHeaderLabel.length * 6.95) + 12);
  const floorCountBadgeText = totalDescendantCount > 0 ? `+${totalDescendantCount}` : '';
  const floorCountW = floorCountBadgeText
    ? Math.max(24, Math.ceil(floorCountBadgeText.length * 5.8) + 8)
    : 0;
  const floorZoomW = totalDescendantCount > 0 ? 17 : 0;
  const floorCardW = 14 + floorLabelW + floorCountW + floorZoomW + 6;
  const floorCardH = 26;

  // Sleek Floating White `• LABEL` 3D Callout Pill (or `[BADGE] LABEL` for Top-Down Horizontal Tier Bands)
  const topEdgeMid = isStackBand
    ? toIso(rect.x + Math.min(rect.width * 0.2, 138), rect.y + 10, 0)
    : toIso(rect.x + Math.min(rect.width * 0.24, 56), rect.y, 0);
  const rawLabel = (entity.shortLabel || entity.name).toUpperCase();
  const pillLabel = truncateText(rawLabel, isStackBand ? 20 : 18);
  const countBadgeText = totalDescendantCount > 0 ? `+${totalDescendantCount}` : '';

  const pillFontPx = 10.0;
  const maxPillScale = node.isOverviewZone ? 1.54 : isStackBand ? 1.44 : 1.26;
  const pillFactor = lodLabelFactor(
    zoomScale,
    pillFontPx,
    maxPillScale,
    node.isOverviewZone ? 10.4 : isStackBand ? 10.2 : 9.4,
  );
  const pillLiftY =
    (node.isOverviewZone ? 14 : isStackBand ? 8 : 9) * pillFactor +
    (pillFactor > 1.35 ? 8 * (pillFactor - 1.35) : 0) +
    subZoneExplodeLift;

  const bandBadgeText = bandMat ? bandMat.badge : '';
  const bandBadgeW = bandBadgeText ? Math.max(30, Math.ceil(bandBadgeText.length * 5.6) + 12) : 0;
  const pillLeadX = bandBadgeText ? 7 + bandBadgeW + 6 : 18.5;
  const labelWidth = Math.min(192, Math.max(52, Math.ceil(pillLabel.length * 6.35) + 12));
  const countWidth = countBadgeText
    ? Math.max(23, Math.ceil(countBadgeText.length * 5.8) + 8)
    : 0;
  const zoomBtnWidth = totalDescendantCount > 0 ? 18 : 0;
  const ioFlagWidth = isFocused ? 54 : 0;
  const visibleSpecDots = showSpecDots ? (specDotColors ?? []).slice(0, 4) : [];
  const specDotsWidth = visibleSpecDots.length > 0 ? visibleSpecDots.length * 8.0 + 4 : 0;
  const totalPillWidth =
    pillLeadX +
    labelWidth +
    countWidth +
    zoomBtnWidth +
    (ioFlagWidth > 0 ? ioFlagWidth + 5 : 0) +
    specDotsWidth +
    6;
  const pillHeight = isStackBand ? 22 : 20.5;

  const isStackBypassed = stackState === 'bypassed';
  const isPreviewAdd = stackPreviewState === 'add';
  const isPreviewBypass = stackPreviewState === 'bypass';
  const hasStackPreview = isPreviewAdd || isPreviewBypass;
  const showMat = renderPart === 'both' || renderPart === 'mat';
  const showPill =
    (renderPart === 'both' || renderPart === 'pill') &&
    (showCalloutLabels || isHighlighted || hasStackPreview);
  const showCollapsedChrome = zoomScale >= LOD_SUBTITLE_MIN_SCALE;
  const matOpacity = isPreviewAdd
    ? 0.88
    : isPreviewBypass
      ? isStackBypassed
        ? 0.34
        : 0.78
      : isStackBypassed
        ? isSelected
          ? 0.48
          : isHovered
            ? 0.42
            : 0.18
        : traceDimmed
          ? 0.24
          : isDimmed
            ? 0.62
            : 1;
  const pillOpacity = hasStackPreview
    ? 1
    : isStackBypassed
      ? isSelected
        ? 0.86
        : isHovered
          ? 0.94
          : 0.24
      : traceDimmed
        ? 0.34
        : isDimmed
          ? 0.62
          : 1;
  const matFilter =
    isStackBypassed && !isPreviewAdd
      ? isHovered || isSelected
        ? 'saturate(0.38)'
        : 'saturate(0.14)'
      : undefined;

  return (
    <g
      data-zone-id={showMat ? entity.id : undefined}
      data-zone-pill-id={showPill ? entity.id : undefined}
      data-pcb-kind={pcb.kind}
      data-stack-state={stackState !== 'none' ? stackState : undefined}
      data-stack-preview={hasStackPreview ? stackPreviewState : undefined}
      data-stack-band={bandMat ? bandMat.kind : undefined}
      data-stack-band-index={
        bandMat && typeof node.stackBandIndex === 'number' ? node.stackBandIndex : undefined
      }
      data-stack-floor-level={
        isStackedFloor && typeof node.stackFloorLevel === 'number' ? node.stackFloorLevel : undefined
      }
      data-lens-badge={lensBadgeNumber != null ? lensBadgeNumber : undefined}
      style={{
        cursor: 'pointer',
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(entity.id);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (totalDescendantCount > 0) {
          onDrillDown(entity.id);
        }
      }}
      onMouseEnter={() => onHoverChange(entity.id)}
      onMouseLeave={() => onHoverChange(null)}
    >
      {showMat && (
        <g
          transform={
            Math.abs(totalMatTranslateY) > 0.05
              ? `translate(0, ${totalMatTranslateY.toFixed(1)})`
              : undefined
          }
          style={{
            opacity: matOpacity,
            filter: matFilter,
            transition: 'opacity 220ms ease, filter 220ms ease',
          }}
        >
          {/* Soft architectural studio shadows under 3D PCB slab (omitted on translucent upper glass decks) */}
          {(!isStackedFloor || !isGlassSubstrate) && (
            <>
              <path
                d={ambientShadowPath}
                fill={isDark ? 'rgba(2, 6, 23, 0.45)' : 'rgba(15, 23, 42, 0.1)'}
                opacity={xrayMode ? 0.14 : 1}
                pointerEvents="none"
              />
              <path
                d={contactShadowPath}
                fill={isDark ? 'rgba(2, 6, 23, 0.62)' : 'rgba(15, 23, 42, 0.15)'}
                opacity={xrayMode ? 0.16 : 1}
                pointerEvents="none"
              />
            </>
          )}

          {/* Thick 3D Extruded PCB / Frosted Band Left & Right Side-Wall Skirts */}
          <path
            d={leftRimPath}
            fill={bandMat ? bandMat.leftWallFill : pcb.leftWallFill}
            fillOpacity={xrayMode ? 0.25 : 1}
            stroke={xrayMode ? '#0284C7' : bandMat ? bandMat.borderStroke : pcb.wallStroke}
            strokeWidth={1.05}
            strokeLinejoin="round"
          />
          <path
            d={rightRimPath}
            fill={bandMat ? bandMat.rightWallFill : pcb.rightWallFill}
            fillOpacity={xrayMode ? 0.25 : 1}
            stroke={xrayMode ? '#0284C7' : bandMat ? bandMat.borderStroke : pcb.wallStroke}
            strokeWidth={1.05}
            strokeLinejoin="round"
          />

          {/* Internal multi-layer copper power/ground plane stripe along solid physical PCB edge */}
          {!xrayMode && !isGlassSubstrate && (
            <path
              d={copperLayerPath}
              fill="none"
              stroke={pcb.copperPlaneColor}
              strokeWidth={0.95}
              opacity={0.76}
              pointerEvents="none"
            />
          )}
          <path
            d={frontCornerSpinePath}
            fill="none"
            stroke={isDark ? 'rgba(255, 255, 255, 0.32)' : 'rgba(255, 255, 255, 0.8)'}
            strokeWidth={1}
            pointerEvents="none"
          />

          {/* Theme-Aware Multi-Layer PCB / Translucent Tier Band Top Surface */}
          <path
            d={topPath}
            fill={
              xrayMode
                ? isDark
                  ? 'rgba(15, 23, 42, 0.22)'
                  : 'rgba(224, 242, 254, 0.38)'
                : bandMat
                  ? bandMat.topFill
                  : node.depth > 1
                    ? pcb.subZoneTopFill
                    : pcb.topFill
            }
            fillOpacity={isStackedFloor && isGlassSubstrate && !xrayMode ? (isDark ? 0.84 : 0.88) : 1}
            stroke={xrayMode ? '#0284C7' : rimStroke}
            strokeWidth={
              isFocused
                ? 2.5
                : isSelected
                  ? 2.2
                  : isHovered
                    ? 1.9
                    : bandMat
                      ? 1.55
                      : 1.25
            }
            strokeDasharray={
              xrayMode
                ? '5 3.5'
                : bandMat
                  ? bandMat.borderDashArray
                  : isGlassSubstrate
                    ? '6 3.5'
                    : undefined
            }
            strokeLinejoin="round"
            style={{
              filter: isFocused
                ? 'drop-shadow(0 0 12px rgba(245, 158, 11, 0.45))'
                : isSelected
                  ? `drop-shadow(0 0 10px ${hexToRgba(baseColor, 0.35)})`
                  : undefined,
            }}
          />

          {!xrayMode && (
            <path
              d={topPath}
              fill={`url(#${isGlassSubstrate ? ISO_SHADER_IDS.glassSpecularSheen : ISO_SHADER_IDS.zoneBoardSheen})`}
              pointerEvents="none"
            />
          )}

          {/* Crisp 1px top-edge specular V-ridge highlight */}
          <path
            d={topEdgeSpecularPath}
            fill="none"
            stroke={isFocused ? '#FEF08A' : bandMat ? bandMat.rimHighlight : pcb.rimHighlight}
            strokeWidth={1.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />

          {/* Colored West-Edge Architectural Tier Rail Stripe & Etched Tier Watermark for Stack Bands */}
          {bandMat && !xrayMode && (
            <>
              <path
                d={bandWestRailPath}
                fill={bandMat.railStripeFill}
                opacity={isDark ? 0.78 : 0.85}
                pointerEvents="none"
              />
              {bandWatermarkIso && (
                <g
                  transform={`translate(${bandWatermarkIso.x.toFixed(1)}, ${bandWatermarkIso.y.toFixed(1)}) matrix(0.866, 0.5, -0.866, 0.5, 0, 0)`}
                  pointerEvents="none"
                >
                  <text
                    x={0}
                    y={0}
                    textAnchor="end"
                    fill={bandMat.accent}
                    fontSize={9.5}
                    fontWeight={800}
                    letterSpacing="0.09em"
                    opacity={isDark ? 0.72 : 0.68}
                    fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                  >
                    {`${bandTierOrdinal} · ${bandMat.subBadge}`}
                  </text>
                </g>
              )}
            </>
          )}

          {/* 24K Gold edge-connector fingers on ingress edge of Storage PCBs */}
          {goldEdgeFingers.map((finger) => (
            <path
              key={finger.key}
              d={finger.path}
              fill={`url(#${ISO_SHADER_IDS.goldTop}) #FBBF24`}
              stroke="#B45309"
              strokeWidth={0.35}
              pointerEvents="none"
            />
          ))}

          {/* Subtle PCB / Band silkscreen perimeter guide */}
          {innerSilkscreenPath && (
            <path
              d={innerSilkscreenPath}
              fill={bandMat ? bandMat.innerFloorFill : 'none'}
              stroke={
                xrayMode
                  ? 'rgba(2, 132, 199, 0.4)'
                  : bandMat
                    ? bandMat.silkscreenStroke
                    : pcb.silkscreenStroke
              }
              strokeWidth={0.8}
              strokeDasharray={bandMat && !bandMat.isSolidPcb ? '4 3' : undefined}
              pointerEvents="none"
            />
          )}

          {/* 4 Brushed Silver Cylindrical M3 Corner Mounting Screw Standoffs */}
          {cornerScrewPts.map((pt, idx) => {
            const rScale = node.depth === 1 ? 1 : 0.76;
            return (
              <g
                key={idx}
                transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) scale(${rScale})`}
                pointerEvents="none"
              >
                <ellipse
                  cx={0}
                  cy={0.4}
                  rx={5.5}
                  ry={3.2}
                  fill={isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(255, 255, 255, 0.65)'}
                  stroke={isDark ? 'rgba(203, 213, 225, 0.45)' : '#94A3B8'}
                  strokeWidth={0.65}
                />
                <ellipse cx={0} cy={0.3} rx={4.2} ry={2.45} fill={pcb.screwCollarFill} />
                <ellipse
                  cx={0}
                  cy={-0.7}
                  rx={4.0}
                  ry={2.3}
                  fill={`url(#${ISO_SHADER_IDS.m3ScrewTop}) #CBD5E1`}
                  stroke={isDark ? '#CBD5E1' : '#94A3B8'}
                  strokeWidth={0.55}
                />
                <ellipse cx={0} cy={-0.7} rx={1.4} ry={0.82} fill="#475569" />
              </g>
            );
          })}

          {isMutated && (
            <path
              d={topPath}
              fill="none"
              stroke={mutationColor}
              strokeWidth={2.6}
              strokeLinejoin="round"
              className="iso-mutation-ring"
            />
          )}

          {/* Vivid Spec Lens Glow Perimeter Outline */}
          {lensGlowColor && (
            <path
              d={topPath}
              fill="none"
              stroke={lensGlowColor}
              strokeWidth={2.6}
              strokeLinejoin="round"
              pointerEvents="none"
              style={{
                filter: `drop-shadow(0 0 8px ${hexToRgba(lensGlowColor, 0.72)})`,
              }}
            />
          )}

          {/* Crisp I/O Trace Focus Perimeter Outline */}
          {!lensGlowColor && isTraceFocus && (
            <path
              d={topPath}
              fill="none"
              stroke={isDark ? '#F8FAFC' : '#0F172A'}
              strokeWidth={2.5}
              strokeLinejoin="round"
              pointerEvents="none"
            />
          )}

          {!hasVisibleChildren && (
            <g transform={`translate(${centerIso.x}, ${centerIso.y})`} pointerEvents="none">
              {showCollapsedChrome && (
                <>
                  <g transform="translate(0, -14)">
                    <IsoHardwareSculpture
                      entity={entity}
                      accentColor={baseColor}
                      theme={theme}
                      scale={1.06}
                      isHighlighted={isHighlighted}
                    />
                  </g>
                  {previewChildren.slice(0, 2).map((ch, idx) => (
                    <text
                      key={ch.id}
                      x={0}
                      y={16 + idx * 9.5}
                      textAnchor="middle"
                      fill={isDark ? '#CBD5E1' : '#334155'}
                      fontSize={7.8}
                      fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                    >
                      · {truncateText(ch.label, 18)}
                    </text>
                  ))}
                </>
              )}
            </g>
          )}
        </g>
      )}

      {/* Soft dashed perimeter silhouette hint on bypassed zones/floors */}
      {showMat && isStackBypassed && !hasStackPreview && (
        <path
          data-iso-ui="bypassed-perimeter"
          d={topPath}
          transform={
            Math.abs(totalMatTranslateY) > 0.05
              ? `translate(0, ${totalMatTranslateY.toFixed(1)})`
              : undefined
          }
          fill="none"
          stroke={isHovered || isSelected ? '#F59E0B' : isDark ? '#94A3B8' : '#64748B'}
          strokeWidth={isHovered || isSelected ? 1.9 : 1.3}
          strokeDasharray="5 3.5"
          strokeLinejoin="round"
          opacity={isHovered || isSelected ? 0.9 : 0.36}
          pointerEvents="none"
        />
      )}

      {/* Live Stack Builder hover preview overlay on zones/floors */}
      {showMat && isPreviewAdd && (
        <g
          data-iso-ui="stack-preview-outline"
          data-stack-preview-kind="add"
          transform={
            Math.abs(totalMatTranslateY) > 0.05
              ? `translate(0, ${totalMatTranslateY.toFixed(1)})`
              : undefined
          }
          pointerEvents="none"
        >
          <path
            d={topPath}
            fill={isDark ? 'rgba(52, 211, 153, 0.08)' : 'rgba(16, 185, 129, 0.07)'}
            stroke={isDark ? '#34D399' : '#10B981'}
            strokeWidth={5.4}
            strokeLinejoin="round"
            opacity={0.26}
            className="iso-preview-add-pulse"
          />
          <path
            d={topPath}
            fill="none"
            stroke={isDark ? '#34D399' : '#059669'}
            strokeWidth={2.5}
            strokeLinejoin="round"
            className="iso-preview-add-pulse"
            style={{
              filter: `drop-shadow(0 0 8px ${hexToRgba(isDark ? '#34D399' : '#10B981', 0.62)})`,
            }}
          />
        </g>
      )}
      {showMat && isPreviewBypass && (
        <path
          data-iso-ui="stack-preview-outline"
          data-stack-preview-kind="bypass"
          d={topPath}
          transform={
            Math.abs(totalMatTranslateY) > 0.05
              ? `translate(0, ${totalMatTranslateY.toFixed(1)})`
              : undefined
          }
          fill={isDark ? 'rgba(251, 191, 36, 0.07)' : 'rgba(245, 158, 11, 0.06)'}
          stroke={isDark ? '#FBBF24' : '#D97706'}
          strokeWidth={2.35}
          strokeDasharray="6 3.5"
          strokeLinejoin="round"
          opacity={0.95}
          pointerEvents="none"
        />
      )}

      {/* Architectural Left-Wing Floor Header Card (Stacked Floors) OR Floating Top-Edge Zone Callout Pill */}
      {showPill && isStackedFloor && westDeckEdgeIso && bandMat ? (
        <g
          data-iso-ui="stack-floor-header"
          style={{
            opacity: pillOpacity,
            transition: 'opacity 220ms ease',
          }}
        >
          {/* Colored 45-deg chamfered CAD leader + anchor dot below West tip bevel so card & leader clear ALL block pills */}
          <path
            d={`M ${(westDeckEdgeIso.x - 62).toFixed(1)} ${(westDeckEdgeIso.y + floorLiftY + 24).toFixed(1)} L ${(westDeckEdgeIso.x - 24).toFixed(1)} ${(westDeckEdgeIso.y + floorLiftY + 24).toFixed(1)} L ${westDeckEdgeIso.x.toFixed(1)} ${(westDeckEdgeIso.y + floorLiftY).toFixed(1)}`}
            fill="none"
            stroke={bandMat.accent}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />
          <circle
            cx={westDeckEdgeIso.x}
            cy={westDeckEdgeIso.y + floorLiftY}
            r={3.4}
            fill={bandMat.accent}
            stroke={isDark ? '#0F172A' : '#FFFFFF'}
            strokeWidth={1.3}
            pointerEvents="none"
          />
          <g
            transform={`${getCadCounterTransform(westDeckEdgeIso.x - 62, westDeckEdgeIso.y + floorLiftY + 24, cadViewPreset)} scale(${floorHeaderFactor.toFixed(3)}) translate(${(-floorCardW).toFixed(1)}, ${(-floorCardH * 0.5).toFixed(1)})`}
          >
            <rect
              x={0}
              y={0}
              width={floorCardW}
              height={floorCardH}
              rx={8}
              fill={
                isTraceFocus && !lensGlowColor
                  ? isDark
                    ? '#F8FAFC'
                    : '#0F172A'
                  : isDark
                    ? 'rgba(15, 23, 42, 0.96)'
                    : '#FFFFFF'
              }
              stroke={
                isPreviewAdd
                  ? isDark
                    ? '#34D399'
                    : '#059669'
                  : isPreviewBypass
                    ? isDark
                      ? '#FBBF24'
                      : '#D97706'
                    : isStackBypassed && (isHovered || isSelected)
                      ? '#F59E0B'
                      : lensGlowColor
                        ? lensGlowColor
                        : isFocused
                          ? '#FBBF24'
                          : isSelected || isHovered
                            ? bandMat.accent
                            : hexToRgba(bandMat.accent, isDark ? 0.65 : 0.48)
              }
              strokeWidth={
                hasStackPreview || lensGlowColor || isHovered || isSelected || isFocused ? 2.0 : 1.35
              }
              strokeDasharray={
                isPreviewBypass
                  ? '4 2.5'
                  : isPreviewAdd
                    ? undefined
                    : isStackBypassed
                      ? '4 2.5'
                      : undefined
              }
              style={{
                filter: isDark
                  ? 'drop-shadow(0 4px 10px rgba(2, 6, 23, 0.68))'
                  : 'drop-shadow(0 3px 9px rgba(15, 23, 42, 0.14))',
              }}
            />
            <rect
              x={3.5}
              y={4}
              width={4}
              height={floorCardH - 8}
              rx={2}
              fill={bandMat.accent}
            />
            <text
              x={13}
              y={floorCardH * 0.5 + 3.8}
              fill={
                isTraceFocus && !lensGlowColor
                  ? isDark
                    ? '#0F172A'
                    : '#FFFFFF'
                  : isDark
                    ? '#F8FAFC'
                    : '#0F172A'
              }
              fontSize={11.2}
              fontWeight={800}
              letterSpacing="0.03em"
              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            >
              {floorHeaderLabel}
            </text>
            {floorCountBadgeText && (
              <g transform={`translate(${13 + floorLabelW - 4}, ${(floorCardH * 0.5 - 8).toFixed(1)})`}>
                <rect
                  x={0}
                  y={0}
                  width={floorCountW}
                  height={16}
                  rx={8}
                  fill={bandMat.badgeBg}
                  stroke={hexToRgba(bandMat.accent, 0.35)}
                  strokeWidth={0.7}
                />
                <text
                  x={floorCountW * 0.5}
                  y={11.2}
                  textAnchor="middle"
                  fill={bandMat.badgeText}
                  fontSize={8.8}
                  fontWeight={800}
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  {floorCountBadgeText}
                </text>
              </g>
            )}
            {totalDescendantCount > 0 && (
              <g
                transform={`translate(${floorCardW - 18}, ${(floorCardH * 0.5 - 6).toFixed(1)})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onDrillDown(entity.id);
                }}
              >
                <title>{`Drill into ${entity.name}`}</title>
                <ZoomIn size={12} color={bandMat.accent} strokeWidth={2.4} />
              </g>
            )}
            {isStackBypassed && !hasStackPreview && (isHovered || isSelected) && (
              <g
                data-iso-ui="bypassed-badge"
                transform={`translate(${(floorCardW * 0.5 - 29).toFixed(1)}, -15.5)`}
                pointerEvents="none"
              >
                {stackBypassReason && <title>{stackBypassReason}</title>}
                <rect
                  x={0}
                  y={0}
                  width={58}
                  height={13}
                  rx={6.5}
                  fill="#D97706"
                  stroke={isDark ? '#0F172A' : '#FFFFFF'}
                  strokeWidth={1.1}
                />
                <text
                  x={29}
                  y={9.2}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={7.3}
                  fontWeight={800}
                  letterSpacing="0.06em"
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  BYPASSED
                </text>
              </g>
            )}
            {hasStackPreview && (
              <g
                data-iso-ui="stack-preview-tag"
                data-stack-preview-kind={stackPreviewState}
                transform={`translate(${(floorCardW - 2).toFixed(1)}, -2)`}
                pointerEvents="none"
              >
                <circle
                  cx={0}
                  cy={0}
                  r={7.5}
                  fill={isPreviewAdd ? '#059669' : '#D97706'}
                  stroke={isDark ? '#0F172A' : '#FFFFFF'}
                  strokeWidth={1.4}
                />
                <text
                  x={0}
                  y={3.6}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={11}
                  fontWeight={900}
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  {isPreviewAdd ? '+' : '−'}
                </text>
              </g>
            )}
          </g>
        </g>
      ) : showPill ? (
        <g
          transform={`${getCadCounterTransform(topEdgeMid.x, topEdgeMid.y - pillLiftY, cadViewPreset)} scale(${pillFactor.toFixed(3)}) translate(${(-totalPillWidth * 0.5).toFixed(1)}, ${(-pillHeight * 0.5).toFixed(1)})`}
          style={{
            opacity: pillOpacity,
            transition: 'opacity 220ms ease',
          }}
        >
          {/* Spec Lens Numbered Square Marker (`1..N`) anchored cleanly at left side of pill */}
          {lensBadgeNumber != null && lensGlowColor && (
            <g transform={`translate(-22, ${(pillHeight * 0.5 - 9).toFixed(1)})`} pointerEvents="none">
              <rect
                x={0}
                y={0}
                width={18}
                height={18}
                rx={4.5}
                fill={lensGlowColor}
                stroke="#FFFFFF"
                strokeWidth={1.3}
                style={{
                  filter: `drop-shadow(0 2px 6px ${hexToRgba(lensGlowColor, 0.55)})`,
                }}
              />
              <text
                x={9}
                y={12.6}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={10.2}
                fontWeight={800}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {lensBadgeNumber}
              </text>
            </g>
          )}

          <rect
            x={0}
            y={0}
            width={totalPillWidth}
            height={pillHeight}
            rx={pillHeight * 0.5}
            fill={
              isTraceFocus && !lensGlowColor
                ? isDark
                  ? '#F8FAFC'
                  : '#0F172A'
                : isDark
                  ? 'rgba(15, 23, 42, 0.96)'
                  : '#FFFFFF'
            }
            stroke={
              isPreviewAdd
                ? isDark
                  ? '#34D399'
                  : '#059669'
                : isPreviewBypass
                  ? isDark
                    ? '#FBBF24'
                    : '#D97706'
                  : isStackBypassed && (isHovered || isSelected)
                    ? '#F59E0B'
                    : lensGlowColor
                      ? lensGlowColor
                      : isFocused
                        ? '#FBBF24'
                        : isSelected || isHovered
                          ? baseColor
                          : isDark
                            ? '#334155'
                            : '#CBD5E1'
            }
            strokeWidth={
              hasStackPreview || lensGlowColor || isHovered || isSelected || isFocused ? 1.9 : 1.1
            }
            strokeDasharray={
              isPreviewBypass
                ? '4 2.5'
                : isPreviewAdd
                  ? undefined
                  : isStackBypassed
                    ? '3.5 2.5'
                    : undefined
            }
            style={{
              filter: lensGlowColor
                ? `drop-shadow(0 3px 9px ${hexToRgba(lensGlowColor, 0.38)})`
                : isDark
                  ? 'drop-shadow(0 3px 8px rgba(2, 6, 23, 0.6))'
                  : 'drop-shadow(0 3px 8px rgba(15, 23, 42, 0.12))',
            }}
          />

          {bandMat ? (
            <g transform={`translate(5.5, ${(pillHeight * 0.5 - 7).toFixed(1)})`}>
              <rect
                x={0}
                y={0}
                width={bandBadgeW}
                height={14}
                rx={7}
                fill={bandMat.badgeBg}
                stroke={hexToRgba(bandMat.accent, isDark ? 0.55 : 0.45)}
                strokeWidth={0.7}
              />
              <text
                x={bandBadgeW * 0.5}
                y={9.8}
                textAnchor="middle"
                fill={bandMat.badgeText}
                fontSize={7.8}
                fontWeight={800}
                letterSpacing="0.04em"
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {bandMat.badge}
              </text>
            </g>
          ) : (
            <circle cx={10.5} cy={pillHeight * 0.5} r={3.2} fill={lensGlowColor ?? baseColor} />
          )}

          <text
            x={pillLeadX}
            y={pillHeight * 0.5 + 3.4}
            fill={
              isTraceFocus && !lensGlowColor
                ? isDark
                  ? '#0F172A'
                  : '#FFFFFF'
                : isDark
                  ? '#F8FAFC'
                  : '#0F172A'
            }
            fontSize={pillFontPx}
            fontWeight={700}
            letterSpacing="0.03em"
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
          >
            {pillLabel}
          </text>

          {countBadgeText && (
            <g transform={`translate(${pillLeadX + labelWidth - 4.5}, ${(pillHeight * 0.5 - 7.4).toFixed(1)})`}>
              <rect
                x={0}
                y={0}
                width={countWidth}
                height={14.8}
                rx={7.4}
                fill={isDark ? 'rgba(30, 41, 59, 0.95)' : '#F1F5F9'}
              />
              <text
                x={countWidth * 0.5}
                y={10.5}
                textAnchor="middle"
                fill={isDark ? '#CBD5E1' : '#334155'}
                fontSize={8.4}
                fontWeight={700}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {countBadgeText}
              </text>
            </g>
          )}

          {totalDescendantCount > 0 && (
            <g
              transform={`translate(${pillLeadX + labelWidth - 4.5 + countWidth + 3}, ${(pillHeight * 0.5 - 8).toFixed(1)})`}
              onClick={(e) => {
                e.stopPropagation();
                onDrillDown(entity.id);
              }}
              style={{ cursor: 'zoom-in' }}
            >
              <title>{`Drill inside ${entity.name}`}</title>
              <circle
                cx={8}
                cy={8}
                r={7.8}
                fill={hexToRgba(baseColor, isDark ? 0.28 : 0.14)}
              />
              <g transform="translate(2.6, 2.6)">
                <ZoomIn
                  size={10.6}
                  strokeWidth={2.2}
                  color={isDark ? '#F1F5F9' : shadeHexColor(baseColor, -0.3)}
                />
              </g>
            </g>
          )}

          {isFocused && (
            <g
              transform={`translate(${pillLeadX + labelWidth - 4.5 + countWidth + zoomBtnWidth + 5}, ${(pillHeight * 0.5 - 7.9).toFixed(1)})`}
              pointerEvents="none"
            >
              <rect
                x={0}
                y={0}
                width={52}
                height={15.8}
                rx={7.9}
                fill="#0F172A"
                stroke="#FBBF24"
                strokeWidth={1.25}
              />
              <text
                x={26}
                y={10.9}
                textAnchor="middle"
                fill="#FEF08A"
                fontSize={7.9}
                fontWeight={800}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                ⚡ I/O
              </text>
            </g>
          )}

          {/* Governing Spec Color Dots (up to 4) cleanly aligned at right end of pill */}
          {visibleSpecDots.length > 0 && (
            <g
              data-iso-ui="spec-dots"
              transform={`translate(${pillLeadX + labelWidth - 4.5 + countWidth + zoomBtnWidth + (ioFlagWidth > 0 ? ioFlagWidth + 5 : 0) + 4}, ${(pillHeight * 0.5).toFixed(1)})`}
              pointerEvents="none"
            >
              {visibleSpecDots.map((dotColor, dIdx) => (
                <circle
                  key={`${dotColor}-${dIdx}`}
                  cx={3.2 + dIdx * 8.0}
                  cy={0}
                  r={3.2}
                  fill={dotColor}
                  stroke="#FFFFFF"
                  strokeWidth={1.1}
                />
              ))}
            </g>
          )}
          {/* Crisp amber BYPASSED badge when hovering or selecting a bypassed zone */}
          {isStackBypassed && !hasStackPreview && (isHovered || isSelected) && (
            <g
              data-iso-ui="bypassed-badge"
              transform={`translate(${(totalPillWidth * 0.5 - 29).toFixed(1)}, -15.5)`}
              pointerEvents="none"
            >
              {stackBypassReason && <title>{stackBypassReason}</title>}
              <rect
                x={0}
                y={0}
                width={58}
                height={13}
                rx={6.5}
                fill="#D97706"
                stroke={isDark ? '#0F172A' : '#FFFFFF'}
                strokeWidth={1.1}
              />
              <text
                x={29}
                y={9.2}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={7.3}
                fontWeight={800}
                letterSpacing="0.06em"
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                BYPASSED
              </text>
            </g>
          )}
          {hasStackPreview && (
            <g
              data-iso-ui="stack-preview-tag"
              data-stack-preview-kind={stackPreviewState}
              transform={`translate(${(totalPillWidth - 2).toFixed(1)}, -2)`}
              pointerEvents="none"
            >
              <circle
                cx={0}
                cy={0}
                r={7.5}
                fill={isPreviewAdd ? '#059669' : '#D97706'}
                stroke={isDark ? '#0F172A' : '#FFFFFF'}
                strokeWidth={1.4}
              />
              <text
                x={0}
                y={3.6}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={11}
                fontWeight={900}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {isPreviewAdd ? '+' : '−'}
              </text>
            </g>
          )}
        </g>
      ) : null}
    </g>
  );
};
