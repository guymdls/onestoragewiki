import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  BatteryCharging,
  Binary,
  Blocks,
  Box,
  Boxes,
  Cable,
  CircuitBoard,
  Cog,
  Container,
  Cpu,
  Database,
  Disc,
  Eye,
  FileCode,
  Folder,
  Gauge,
  GitBranch,
  Globe,
  Grid3x3,
  HardDrive,
  Key,
  KeyRound,
  Layers,
  LayoutGrid,
  ListOrdered,
  Lock,
  MemoryStick,
  Microchip,
  Network,
  Package,
  Radio,
  Router,
  Server,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Sliders,
  SquareStack,
  Table,
  Terminal,
  Thermometer,
  Workflow,
  Zap,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import type { IsoLayoutNode } from '../../layout/elkIsoLayout';
import { IsoHardwareSculpture } from './IsoHardwareSculpture';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  LOD_ICON_MIN_SCALE,
  LOD_SUBTITLE_MIN_SCALE,
  VERIFIED_MUTATION_COLOR,
  extrudeTopFace,
  hexToRgba,
  lodLabelFactor,
  pointsToSvgPath,
  shadeHexColor,
  toIso,
  truncateText,
  wrapLabel,
} from './isoMath';

const ICON_REGISTRY: Record<string, LucideIcon> = {
  activity: Activity,
  'alert-triangle': AlertTriangle,
  'arrow-left-right': ArrowLeftRight,
  battery: BatteryCharging,
  'battery-charging': BatteryCharging,
  binary: Binary,
  blocks: Blocks,
  box: Box,
  boxes: Boxes,
  cable: Cable,
  chip: Microchip,
  'circuit-board': CircuitBoard,
  cog: Cog,
  container: Container,
  cpu: Cpu,
  database: Database,
  disc: Disc,
  eye: Eye,
  'file-code': FileCode,
  folder: Folder,
  gauge: Gauge,
  'git-branch': GitBranch,
  globe: Globe,
  grid: Grid3x3,
  'grid-3x3': Grid3x3,
  'hard-disk': HardDrive,
  'hard-drive': HardDrive,
  key: Key,
  'key-round': KeyRound,
  layers: Layers,
  'layout-grid': LayoutGrid,
  'list-ordered': ListOrdered,
  lock: Lock,
  memory: MemoryStick,
  'memory-stick': MemoryStick,
  microchip: Microchip,
  network: Network,
  package: Package,
  radio: Radio,
  router: Router,
  server: Server,
  settings: Settings,
  'share-2': Share2,
  shield: Shield,
  'shield-check': ShieldCheck,
  sliders: Sliders,
  'square-stack': SquareStack,
  table: Table,
  terminal: Terminal,
  thermometer: Thermometer,
  workflow: Workflow,
  zap: Zap,
};

export function resolveEntityIcon(iconType: string): LucideIcon {
  const normalized = iconType.trim().toLowerCase().replace(/[\s_]+/g, '-');
  return ICON_REGISTRY[normalized] ?? Box;
}

export type CompareRole = 'flowAOnly' | 'flowBOnly' | 'shared';

export interface IsoBlockProps {
  node: IsoLayoutNode;
  theme: 'light' | 'dark';
  isActive: boolean;
  isFocused: boolean;
  isSelected: boolean;
  isHovered: boolean;
  isMutated: boolean;
  isDimmed: boolean;
  compareRole?: CompareRole | null;
  /** Current camera scale; drives level-of-detail for labels, specs, and cutaway sub-trays. */
  zoomScale?: number;
  onSelect: (entityId: string) => void;
  onDrillDown?: (entityId: string) => void;
  onHoverChange: (entityId: string | null) => void;
}

export const IsoBlock: React.FC<IsoBlockProps> = ({
  node,
  theme,
  isActive,
  isFocused,
  isSelected,
  isHovered,
  isMutated,
  isDimmed,
  compareRole = null,
  zoomScale = 1,
  onSelect,
  onDrillDown,
  onHoverChange,
}) => {
  const {
    entity,
    rect,
    centerIso,
    topPath,
    leftPath,
    rightPath,
    isoTopFace,
    isCollapsed,
    totalDescendantCount,
    previewChildren,
    isometricDepth,
  } = node;
  const palette = CANVAS_PALETTE[theme];

  const canDrill = isCollapsed && totalDescendantCount > 0;
  const hasCutawayChildren = canDrill && previewChildren.length > 0;
  const isElevated = isActive || isFocused || isSelected || isHovered;
  const baseColor = compareRole
    ? COMPARE_THEME[compareRole]
    : entity.zoneColor || '#3B82F6';

  const topFill =
    theme === 'dark'
      ? shadeHexColor(baseColor, isElevated ? -0.34 : -0.5)
      : shadeHexColor(baseColor, isElevated ? 0.7 : 0.8);

  const leftFill =
    theme === 'dark'
      ? shadeHexColor(baseColor, -0.62)
      : shadeHexColor(baseColor, 0.34);

  const rightFill =
    theme === 'dark'
      ? shadeHexColor(baseColor, -0.76)
      : shadeHexColor(baseColor, 0.12);

  const strokeColor =
    isFocused || isSelected || isActive || compareRole
      ? baseColor
      : theme === 'dark'
        ? shadeHexColor(baseColor, 0.18)
        : shadeHexColor(baseColor, -0.16);

  const mutationColor = entity.planeTags.includes('mutation-fault')
    ? '#E11D48'
    : VERIFIED_MUTATION_COLOR;

  // Base floor drop shadow polygon (projected at z = 0)
  const baseShadowPath = pointsToSvgPath(
    isoTopFace.map((pt) => ({ x: pt.x, y: pt.y + isometricDepth + 5 })),
    true,
  );

  // Classify tile footprint density (dense overview ~118w, regular overview ~142w, detailed 176..222w)
  const isDenseTile = rect.width <= 125;
  const isCompactTile = rect.width <= 150;
  const showSculpture = zoomScale >= LOD_ICON_MIN_SCALE;
  const showSpecAndTrayChrome = zoomScale >= LOD_SUBTITLE_MIN_SCALE;

  const rawLabel = entity.shortLabel || entity.name;

  // Concise hardware spec chips from `entity.specs` (up to 2 chips in JetBrains Mono)
  const specList = entity.specs ?? [];
  const maxSpecChips = hasCutawayChildren ? 1 : isDenseTile ? 1 : 2;
  const visibleSpecs = specList.slice(0, maxSpecChips);

  // Open-top Cloudcraft cutaway tray well polygons on compound blocks
  const trayRect = hasCutawayChildren
    ? {
        x: rect.x + rect.width * 0.1,
        y: rect.y + rect.height * 0.33,
        width: rect.width * 0.82,
        height: rect.height * 0.57,
      }
    : null;

  const trayFloorPts = trayRect ? extrudeTopFace(trayRect, isometricDepth) : [];
  const trayFloorPath = trayFloorPts.length > 0 ? pointsToSvgPath(trayFloorPts, true) : '';
  const trayDepth = 5.5;
  const trayBackLeftWall = trayRect
    ? pointsToSvgPath(
        [
          toIso(trayRect.x, trayRect.y, isometricDepth),
          toIso(trayRect.x + trayRect.width, trayRect.y, isometricDepth),
          toIso(trayRect.x + trayRect.width, trayRect.y, isometricDepth - trayDepth),
          toIso(trayRect.x, trayRect.y, isometricDepth - trayDepth),
        ],
        true,
      )
    : '';
  const trayBackRightWall = trayRect
    ? pointsToSvgPath(
        [
          toIso(trayRect.x, trayRect.y, isometricDepth),
          toIso(trayRect.x, trayRect.y + trayRect.height, isometricDepth),
          toIso(trayRect.x, trayRect.y + trayRect.height, isometricDepth - trayDepth),
          toIso(trayRect.x, trayRect.y, isometricDepth - trayDepth),
        ],
        true,
      )
    : '';

  // Inner mini-chip preview pills rendered right inside the open-top cutaway tray
  const maxPreviewChips = isDenseTile ? 4 : isCompactTile ? 4 : 6;
  const shownPreviewChips = hasCutawayChildren ? previewChildren.slice(0, maxPreviewChips) : [];
  const extraPreviewCount = hasCutawayChildren
    ? Math.max(0, previewChildren.length - shownPreviewChips.length)
    : 0;

  // Title typography
  const titleMaxChars = hasCutawayChildren
    ? isDenseTile
      ? 13
      : isCompactTile
        ? 15
        : 20
    : isDenseTile
      ? 15
      : isCompactTile
        ? 18
        : 20;
  const titleText = truncateText(rawLabel, titleMaxChars);
  const titleFontPx = Math.min(
    13.2,
    Math.max(9.8, 10.2 / Math.max(0.45, Math.min(1, zoomScale))),
  );

  // Far zoom-out fallback (< 0.14 scale)
  const compactFontPx = Math.min(23, Math.max(12.5, Math.ceil(11.4 / Math.max(0.25, zoomScale))));
  const compactLines = wrapLabel(rawLabel, compactFontPx >= 19 ? 13 : 16, 2);
  const compactLineH = compactFontPx * 1.12;

  // Drill-down count badge sizing
  const countText = canDrill ? `+${totalDescendantCount}` : '';
  const badgeFactor = lodLabelFactor(zoomScale, 9.2, 1.42, 9.2);
  const badgeW = Math.max(26, countText.length * 5.8 + 18);
  const badgeH = 15;

  // Non-overlapping 3D sculpture + text + tray slot coordinates relative to centerIso
  const sculptureScale = hasCutawayChildren
    ? isDenseTile
      ? 0.48
      : isCompactTile
        ? 0.56
        : 0.74
    : isDenseTile
      ? 0.62
      : isCompactTile
        ? 0.74
        : 0.9;

  const sculptureOffset = hasCutawayChildren
    ? {
        x: isDenseTile ? -31 : isCompactTile ? -37 : -47,
        y: isDenseTile ? -24 : isCompactTile ? -28 : -35,
      }
    : {
        x: 0,
        y: isDenseTile ? -18 : isCompactTile ? -21 : -24,
      };

  const compoundHeaderX = isDenseTile ? -18 : isCompactTile ? -22 : -29;
  const compoundTitleY = isDenseTile ? -23 : isCompactTile ? -27 : -34;
  const compoundSpecY = isDenseTile ? -14 : isCompactTile ? -17 : -22;

  // Mini-chip grid dimensions inside cutaway tray
  const chipCols = shownPreviewChips.length <= 1 ? 1 : 2;
  const chipW = isDenseTile ? 55 : isCompactTile ? 65 : 82;
  const chipH = isDenseTile ? 12.5 : isCompactTile ? 13.5 : 15.5;
  const chipGapX = 4.5;
  const chipGapY = isCompactTile ? 3.2 : 4.2;
  const trayStartY = isDenseTile ? -5 : isCompactTile ? -7 : -9;

  // Front-bottom vertex for drill-down badge anchor
  const frontVertex = isoTopFace[2] ?? { x: centerIso.x, y: centerIso.y + 44 };

  return (
    <g
      data-entity-id={entity.id}
      data-collapsed={canDrill ? 'true' : undefined}
      data-preview-count={previewChildren.length > 0 ? previewChildren.length : undefined}
      style={{
        cursor: 'pointer',
        // Keep dimmed non-active blocks during flow playback clearly legible (opacity >= 0.55)
        opacity: isDimmed ? 0.58 : 1,
        transition: 'opacity 220ms ease',
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(entity.id);
      }}
      onDoubleClick={(e) => {
        if (canDrill && onDrillDown) {
          e.stopPropagation();
          onDrillDown(entity.id);
        }
      }}
      onMouseEnter={() => onHoverChange(entity.id)}
      onMouseLeave={() => onHoverChange(null)}
    >
      {/* Floor drop shadow */}
      <path
        d={baseShadowPath}
        fill={palette.shadow}
        opacity={isElevated ? 0.85 : 0.45}
        style={{ transition: 'opacity 220ms ease' }}
      />

      {/* Lifted 3D Cloudcraft isometric plinth + hardware sculpture group */}
      <g
        style={{
          transform: isElevated ? 'translateY(-8px)' : 'translateY(0px)',
          transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          filter:
            isFocused || isSelected
              ? `drop-shadow(0 8px 15px ${hexToRgba(baseColor, 0.46)})`
              : isActive || compareRole
                ? `drop-shadow(0 5px 11px ${hexToRgba(baseColor, 0.34)})`
                : undefined,
        }}
      >
        {/* Left-front extruded plinth wall */}
        <path
          d={leftPath}
          fill={leftFill}
          stroke={strokeColor}
          strokeWidth={isFocused || isSelected ? 1.5 : 1.05}
          strokeLinejoin="round"
        />

        {/* Right-front extruded plinth wall */}
        <path
          d={rightPath}
          fill={rightFill}
          stroke={strokeColor}
          strokeWidth={isFocused || isSelected ? 1.5 : 1.05}
          strokeLinejoin="round"
        />

        {/* Plinth top deck */}
        <path
          d={topPath}
          fill={topFill}
          stroke={strokeColor}
          strokeWidth={isFocused || isSelected ? 2.2 : isActive || compareRole ? 1.85 : 1.25}
          strokeLinejoin="round"
        />

        {/* Open-Top Cloudcraft Cutaway Sub-Tray Recessed Cavity for compound blocks */}
        {hasCutawayChildren && showSpecAndTrayChrome && (
          <g pointerEvents="none">
            <path
              d={trayFloorPath}
              fill={theme === 'dark' ? 'rgba(2, 6, 23, 0.62)' : 'rgba(15, 23, 42, 0.08)'}
              stroke={hexToRgba(baseColor, theme === 'dark' ? 0.6 : 0.42)}
              strokeWidth={1}
              strokeLinejoin="round"
            />
            <path
              d={trayBackLeftWall}
              fill={theme === 'dark' ? 'rgba(2, 6, 23, 0.85)' : hexToRgba(baseColor, 0.22)}
            />
            <path
              d={trayBackRightWall}
              fill={theme === 'dark' ? 'rgba(15, 23, 42, 0.75)' : hexToRgba(baseColor, 0.16)}
            />
          </g>
        )}

        {/* Mutated state pulse ring */}
        {isMutated && (
          <path
            d={topPath}
            fill="none"
            stroke={mutationColor}
            strokeWidth={2.7}
            strokeLinejoin="round"
            className="iso-mutation-ring"
          />
        )}

        {/* 3D Isometric Hardware Sculpture sitting on the plinth */}
        {showSculpture && showSpecAndTrayChrome && (
          <g
            transform={`translate(${(centerIso.x + sculptureOffset.x).toFixed(1)}, ${(centerIso.y + sculptureOffset.y).toFixed(1)})`}
          >
            <IsoHardwareSculpture
              entity={entity}
              accentColor={baseColor}
              theme={theme}
              scale={sculptureScale}
              isHighlighted={isElevated}
            />
          </g>
        )}

        {/* Top-face labels, spec chips, and inside-block cutaway mini-chips */}
        <g transform={`translate(${centerIso.x.toFixed(1)}, ${centerIso.y.toFixed(1)})`}>
          {showSpecAndTrayChrome ? (
            hasCutawayChildren ? (
              /* ---------- COMPOUND BLOCK: Header + Open-Top Cutaway Mini-Chips ---------- */
              <>
                {/* Left-aligned header title cleanly to the right of the 3D sculpture */}
                <text
                  x={compoundHeaderX}
                  y={compoundTitleY}
                  textAnchor="start"
                  fill={palette.text}
                  fontSize={titleFontPx}
                  fontWeight={700}
                  fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
                  paintOrder="stroke"
                  stroke={topFill}
                  strokeWidth={3}
                  strokeLinejoin="round"
                  pointerEvents="none"
                >
                  {titleText}
                </text>

                {/* Primary hardware spec chip under compound header */}
                {visibleSpecs.length > 0 && (
                  <text
                    x={compoundHeaderX}
                    y={compoundSpecY}
                    textAnchor="start"
                    fill={theme === 'dark' ? '#93C5FD' : shadeHexColor(baseColor, -0.42)}
                    fontSize={isCompactTile ? 7.5 : 8.3}
                    fontWeight={600}
                    fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                    paintOrder="stroke"
                    stroke={topFill}
                    strokeWidth={2.2}
                    pointerEvents="none"
                  >
                    {truncateText(visibleSpecs[0].value, isCompactTile ? 16 : 21)}
                  </text>
                )}

                {/* Named inner sub-component mini-chips inside the cutaway tray! */}
                {shownPreviewChips.map((chip, idx) => {
                  const col = idx % chipCols;
                  const row = Math.floor(idx / chipCols);
                  const totalGridW = chipCols * chipW + (chipCols - 1) * chipGapX;
                  const cx = -totalGridW * 0.5 + col * (chipW + chipGapX);
                  const cy = trayStartY + row * (chipH + chipGapY);
                  const maxChipChars = isDenseTile ? 9 : isCompactTile ? 11 : 14;
                  const chipLabel = truncateText(chip.label, maxChipChars);

                  return (
                    <g
                      key={chip.id}
                      transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(chip.id);
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      <title>{`Inside ${entity.shortLabel || entity.name}: ${chip.label}${chip.childCount > 0 ? ` (+${chip.childCount} nested)` : ''} — click to inspect`}</title>
                      <rect
                        x={0}
                        y={0}
                        width={chipW}
                        height={chipH}
                        rx={4}
                        fill={
                          theme === 'dark'
                            ? 'rgba(15, 23, 42, 0.92)'
                            : 'rgba(255, 255, 255, 0.94)'
                        }
                        stroke={hexToRgba(chip.color || baseColor, 0.65)}
                        strokeWidth={0.9}
                      />
                      <circle
                        cx={5.5}
                        cy={chipH * 0.5}
                        r={2.2}
                        fill={chip.color || baseColor}
                      />
                      <text
                        x={10}
                        y={chipH * 0.5 + 2.8}
                        fill={palette.text}
                        fontSize={isDenseTile ? 7.2 : isCompactTile ? 7.6 : 8.4}
                        fontWeight={600}
                        fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                      >
                        {chipLabel}
                      </text>
                    </g>
                  );
                })}

                {extraPreviewCount > 0 && (
                  <text
                    x={0}
                    y={
                      trayStartY +
                      Math.ceil(shownPreviewChips.length / chipCols) * (chipH + chipGapY) +
                      6
                    }
                    textAnchor="middle"
                    fill={theme === 'dark' ? '#CBD5E1' : shadeHexColor(baseColor, -0.35)}
                    fontSize={7.8}
                    fontWeight={600}
                    fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                    pointerEvents="none"
                  >
                    +{extraPreviewCount} more inside
                  </text>
                )}
              </>
            ) : (
              /* ---------- LEAF HARDWARE BLOCK: 3D Sculpture + Title + Spec Chips ---------- */
              <g pointerEvents="none">
                <text
                  x={0}
                  y={isDenseTile ? 6 : 8.5}
                  textAnchor="middle"
                  fill={palette.text}
                  fontSize={titleFontPx}
                  fontWeight={700}
                  fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
                  paintOrder="stroke"
                  stroke={topFill}
                  strokeWidth={2.8}
                  strokeLinejoin="round"
                >
                  {titleText}
                </text>

                {visibleSpecs.length > 0 ? (
                  <g transform={`translate(0, ${isDenseTile ? 12.5 : 15})`}>
                    {visibleSpecs.length === 1 ? (
                      <>
                        <rect
                          x={-50}
                          y={0}
                          width={100}
                          height={13.5}
                          rx={6.75}
                          fill={
                            theme === 'dark'
                              ? 'rgba(15, 23, 42, 0.88)'
                              : 'rgba(255, 255, 255, 0.92)'
                          }
                          stroke={hexToRgba(baseColor, 0.48)}
                          strokeWidth={0.8}
                        />
                        <text
                          x={0}
                          y={9.4}
                          textAnchor="middle"
                          fill={theme === 'dark' ? '#E2E8F0' : shadeHexColor(baseColor, -0.45)}
                          fontSize={7.9}
                          fontWeight={600}
                          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                        >
                          {truncateText(visibleSpecs[0].value, 18)}
                        </text>
                      </>
                    ) : (
                      visibleSpecs.map((spec, sIdx) => {
                        const pillW = 68;
                        const gap = 4;
                        const px = sIdx === 0 ? -pillW - gap * 0.5 : gap * 0.5;
                        return (
                          <g key={sIdx} transform={`translate(${px}, 0)`}>
                            <rect
                              x={0}
                              y={0}
                              width={pillW}
                              height={13.5}
                              rx={6.75}
                              fill={
                                theme === 'dark'
                                  ? 'rgba(15, 23, 42, 0.88)'
                                  : 'rgba(255, 255, 255, 0.92)'
                              }
                              stroke={hexToRgba(baseColor, 0.48)}
                              strokeWidth={0.8}
                            />
                            <text
                              x={pillW * 0.5}
                              y={9.4}
                              textAnchor="middle"
                              fill={
                                theme === 'dark' ? '#E2E8F0' : shadeHexColor(baseColor, -0.45)
                              }
                              fontSize={7.6}
                              fontWeight={600}
                              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                            >
                              {truncateText(spec.value, 12)}
                            </text>
                          </g>
                        );
                      })
                    )}
                  </g>
                ) : (
                  /* Clean category chip fallback when specs array is empty */
                  <g transform={`translate(0, ${isDenseTile ? 13 : 16})`}>
                    <rect
                      x={-44}
                      y={0}
                      width={88}
                      height={13.5}
                      rx={6.75}
                      fill={
                        theme === 'dark'
                          ? 'rgba(15, 23, 42, 0.85)'
                          : 'rgba(255, 255, 255, 0.88)'
                      }
                      stroke={hexToRgba(baseColor, 0.38)}
                      strokeWidth={0.75}
                    />
                    <text
                      x={0}
                      y={9.4}
                      textAnchor="middle"
                      fill={palette.mutedText}
                      fontSize={8}
                      fontWeight={500}
                      fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                    >
                      {truncateText(entity.category, 16)}
                    </text>
                  </g>
                )}
              </g>
            )
          ) : (
            /* Extreme zoom-out LOD (< 35%): bold high-contrast wrapped label */
            <text
              x={0}
              y={compactLines.length === 1 ? 4 : -compactLineH * 0.2}
              textAnchor="middle"
              fill={palette.text}
              fontSize={compactFontPx}
              fontWeight={700}
              fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
              paintOrder="stroke"
              stroke={topFill}
              strokeWidth={4}
              strokeLinejoin="round"
              pointerEvents="none"
            >
              {compactLines.map((line, i) => (
                <tspan key={i} x={0} dy={i === 0 ? 0 : compactLineH}>
                  {line}
                </tspan>
              ))}
            </text>
          )}
        </g>

        {/* Drill-in button badge on collapsed compound blocks (anchored near front lip) */}
        {canDrill && (
          <g
            transform={`translate(${(frontVertex.x + 18).toFixed(1)}, ${(frontVertex.y - 2).toFixed(1)}) scale(${badgeFactor.toFixed(3)})`}
            onClick={(e) => {
              e.stopPropagation();
              if (onDrillDown) {
                onDrillDown(entity.id);
              } else {
                onSelect(entity.id);
              }
            }}
            style={{ cursor: onDrillDown ? 'zoom-in' : 'pointer' }}
          >
            <title>{`Drill inside ${entity.name} (${totalDescendantCount} internal components)`}</title>
            <rect
              x={-badgeW * 0.5}
              y={-badgeH * 0.5}
              width={badgeW}
              height={badgeH}
              rx={badgeH * 0.5}
              fill={theme === 'dark' ? '#0F172A' : '#FFFFFF'}
              stroke={baseColor}
              strokeWidth={1.35}
              style={{ filter: `drop-shadow(0 1px 3px ${palette.shadow})` }}
            />
            <g transform={`translate(${(-badgeW * 0.5 + 3.5).toFixed(1)}, -4.5)`}>
              <ZoomIn
                size={9}
                strokeWidth={2.3}
                color={theme === 'dark' ? '#93C5FD' : baseColor}
              />
            </g>
            <text
              x={4.5}
              y={3.2}
              textAnchor="middle"
              fill={theme === 'dark' ? '#E2E8F0' : shadeHexColor(baseColor, -0.35)}
              fontSize={9}
              fontWeight={700}
              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {countText}
            </text>
          </g>
        )}
      </g>
    </g>
  );
};
