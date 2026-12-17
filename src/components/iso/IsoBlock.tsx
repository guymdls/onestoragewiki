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
  type LucideIcon,
} from 'lucide-react';
import type { IsoLayoutNode } from '../../layout/elkIsoLayout';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  LOD_SUBTITLE_MIN_SCALE,
  VERIFIED_MUTATION_COLOR,
  hexToRgba,
  lodLabelFactor,
  pointsToSvgPath,
  shadeHexColor,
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
  /** Current camera scale; drives level-of-detail for labels and subtitles. */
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
    centerIso,
    topPath,
    leftPath,
    rightPath,
    isoTopFace,
    isCollapsed,
    totalDescendantCount,
  } = node;
  const Icon = resolveEntityIcon(entity.iconType);
  const palette = CANVAS_PALETTE[theme];

  const canDrill = isCollapsed && totalDescendantCount > 0;
  const isElevated = isActive || isFocused || isSelected || isHovered;
  const baseColor = compareRole
    ? COMPARE_THEME[compareRole]
    : entity.zoneColor || '#3B82F6';

  const topFill =
    theme === 'dark'
      ? shadeHexColor(baseColor, isElevated ? -0.35 : -0.52)
      : shadeHexColor(baseColor, isElevated ? 0.72 : 0.82);

  const leftFill =
    theme === 'dark'
      ? shadeHexColor(baseColor, -0.62)
      : shadeHexColor(baseColor, 0.35);

  const rightFill =
    theme === 'dark'
      ? shadeHexColor(baseColor, -0.76)
      : shadeHexColor(baseColor, 0.12);

  const strokeColor =
    isFocused || isSelected || isActive || compareRole
      ? baseColor
      : theme === 'dark'
        ? shadeHexColor(baseColor, 0.15)
        : shadeHexColor(baseColor, -0.15);

  const mutationColor = entity.planeTags.includes('mutation-fault')
    ? '#E11D48'
    : VERIFIED_MUTATION_COLOR;

  // Base floor shadow polygon (projected at z = 0)
  const baseShadowPath = pointsToSvgPath(
    isoTopFace.map((pt) => ({ x: pt.x, y: pt.y + node.isometricDepth + 4 })),
    true,
  );

  // Subtle inner rim on collapsible blocks to signal deeper children on drill-down
  const innerRimPath = canDrill
    ? pointsToSvgPath(
        isoTopFace.map((pt) => ({
          x: centerIso.x + (pt.x - centerIso.x) * 0.87,
          y: centerIso.y + (pt.y - centerIso.y) * 0.87,
        })),
        true,
      )
    : '';

  const showDetailedChrome = zoomScale >= LOD_SUBTITLE_MIN_SCALE;
  const rawLabel = entity.shortLabel || entity.name;
  const shortText = truncateText(rawLabel, 18);
  const categoryText = truncateText(entity.category, 16);

  // Compact LOD mode (zoomed out): hide icon & category pill, scale 2-line title to stay >= 11px on screen
  const compactFontPx = Math.min(24, Math.max(12.5, Math.ceil(11.4 / Math.max(0.25, zoomScale))));
  const maxCharsPerLine = compactFontPx >= 21 ? 12 : compactFontPx >= 17 ? 14 : 16;
  const compactLines = wrapLabel(rawLabel, maxCharsPerLine, 2);
  const lineHeight = compactFontPx * 1.12;
  const compactStartY =
    compactLines.length === 1
      ? canDrill
        ? -2
        : 5
      : canDrill
        ? -lineHeight * 0.36
        : -lineHeight * 0.16;

  // Detailed LOD mode: gentle lift so label stays >= 11px even near the threshold
  const detailFontPx = Math.min(16, Math.max(11, 11.2 / Math.max(0.55, zoomScale)));

  // Descendant count badge sizing for collapsed blocks (tucked cleanly at the front-bottom lip)
  const countText = canDrill ? `+${totalDescendantCount}` : '';
  const badgeFactor = lodLabelFactor(zoomScale, 9.5, 1.75, 9.5);
  const badgeW = Math.max(23, countText.length * 6.0 + 9);
  const badgeH = 14;

  return (
    <g
      data-entity-id={entity.id}
      data-collapsed={canDrill ? 'true' : undefined}
      style={{
        cursor: 'pointer',
        opacity: isDimmed ? 0.3 : 1,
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
      {/* Subtle floor drop shadow */}
      <path
        d={baseShadowPath}
        fill={palette.shadow}
        opacity={isElevated ? 0.85 : 0.45}
        style={{ transition: 'opacity 220ms ease' }}
      />

      {/* Lifted 2.5D isometric prism group */}
      <g
        style={{
          transform: isElevated ? 'translateY(-8px)' : 'translateY(0px)',
          transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          filter:
            isFocused || isSelected
              ? `drop-shadow(0 8px 14px ${hexToRgba(baseColor, 0.45)})`
              : isActive || compareRole
                ? `drop-shadow(0 5px 10px ${hexToRgba(baseColor, 0.32)})`
                : undefined,
        }}
      >
        {/* Left-front extruded face */}
        <path
          d={leftPath}
          fill={leftFill}
          stroke={strokeColor}
          strokeWidth={isFocused || isSelected ? 1.5 : 1}
          strokeLinejoin="round"
        />

        {/* Right-front extruded face */}
        <path
          d={rightPath}
          fill={rightFill}
          stroke={strokeColor}
          strokeWidth={isFocused || isSelected ? 1.5 : 1}
          strokeLinejoin="round"
        />

        {/* Top face */}
        <path
          d={topPath}
          fill={topFill}
          stroke={strokeColor}
          strokeWidth={isFocused || isSelected ? 2.2 : isActive || compareRole ? 1.8 : 1.25}
          strokeLinejoin="round"
        />

        {/* Subtle dashed inner rim indicating nested children inside this block */}
        {canDrill && (
          <path
            d={innerRimPath}
            fill="none"
            stroke={hexToRgba(strokeColor, theme === 'dark' ? 0.55 : 0.4)}
            strokeWidth={1}
            strokeDasharray="4 3"
            strokeLinejoin="round"
            pointerEvents="none"
          />
        )}

        {/* Mutated state pulse ring */}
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

        {/* Top-face labels (LOD-aware) */}
        <g transform={`translate(${centerIso.x}, ${centerIso.y})`} pointerEvents="none">
          {showDetailedChrome ? (
            <>
              {/* Icon circle badge */}
              <circle
                cx={0}
                cy={-11}
                r={13}
                fill={hexToRgba(baseColor, theme === 'dark' ? 0.28 : 0.16)}
                stroke={hexToRgba(baseColor, 0.6)}
                strokeWidth={1}
              />
              <g transform="translate(-8, -19)">
                <Icon
                  size={16}
                  strokeWidth={2}
                  color={theme === 'dark' ? '#F8FAFC' : shadeHexColor(baseColor, -0.35)}
                />
              </g>

              {/* Short label */}
              <text
                x={0}
                y={12}
                textAnchor="middle"
                fill={palette.text}
                fontSize={detailFontPx}
                fontWeight={600}
                fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
                paintOrder="stroke"
                stroke={topFill}
                strokeWidth={2.5}
                strokeLinejoin="round"
              >
                {shortText}
              </text>

              {/* Category pill */}
              <rect
                x={-44}
                y={17}
                width={88}
                height={14}
                rx={7}
                fill={theme === 'dark' ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.88)'}
                stroke={hexToRgba(baseColor, 0.35)}
                strokeWidth={0.75}
              />
              <text
                x={0}
                y={26.5}
                textAnchor="middle"
                fill={palette.mutedText}
                fontSize={8.5}
                fontWeight={500}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {categoryText}
              </text>
            </>
          ) : (
            /* Compact overview LOD: clean wrapped primary label legible >= 11px on screen */
            <text
              x={0}
              y={compactStartY}
              textAnchor="middle"
              fill={palette.text}
              fontSize={compactFontPx}
              fontWeight={700}
              fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
              paintOrder="stroke"
              stroke={topFill}
              strokeWidth={4}
              strokeLinejoin="round"
            >
              {compactLines.map((line, i) => (
                <tspan key={i} x={0} dy={i === 0 ? 0 : lineHeight}>
                  {line}
                </tspan>
              ))}
            </text>
          )}
        </g>

        {/* Child-count drill-down badge on collapsed blocks (tucked on bottom-front lip) */}
        {canDrill && (
          <g
            transform={`translate(${centerIso.x + 26}, ${centerIso.y + 42}) scale(${badgeFactor.toFixed(3)})`}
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
            <title>{`Double-click or click badge to drill into ${entity.name} (${totalDescendantCount} nested)`}</title>
            <rect
              x={-badgeW * 0.5}
              y={-badgeH * 0.5}
              width={badgeW}
              height={badgeH}
              rx={badgeH * 0.5}
              fill={theme === 'dark' ? '#0F172A' : '#FFFFFF'}
              stroke={baseColor}
              strokeWidth={1.25}
              style={{ filter: `drop-shadow(0 1px 2px ${palette.shadow})` }}
            />
            <text
              x={0}
              y={3.3}
              textAnchor="middle"
              fill={theme === 'dark' ? '#E2E8F0' : shadeHexColor(baseColor, -0.35)}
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
    </g>
  );
};
