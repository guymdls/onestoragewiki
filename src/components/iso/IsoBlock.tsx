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
import type { Entity } from '../../schema/atlas';
import {
  resolveSculptureArchetype,
  type HardwareSculptureArchetype,
} from './IsoHardwareSculpture';
import {
  COMPARE_THEME,
  LOD_SUBTITLE_MIN_SCALE,
  VERIFIED_MUTATION_COLOR,
  extrudeTopFace,
  getCadCounterTransform,
  hexToRgba,
  lodLabelFactor,
  pointsToSvgPath,
  toIso,
  truncateText,
  type CadViewPresetKind,
  type Rect2D,
} from './isoMath';
import {
  ISO_SHADER_IDS,
  resolvePcbSubstrateMaterial,
} from './isoShaders';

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

/* ------------------------------------------------------------------------- */
/* Domain-Agnostic Entity Visual Kind Taxonomy                               */
/* ------------------------------------------------------------------------- */

export type EntityVisualKind =
  | 'silicon-hw'
  | 'memory-buffer'
  | 'flash-media'
  | 'queue-ring'
  | 'register-table'
  | 'phy-connector'
  | 'power-plp'
  | 'software-fw';

export interface EntityVisualKindMeta {
  kind: EntityVisualKind;
  badgeLabel: string;
  compactBadge: string;
  mutatedBadge: string;
  calloutDotColor: string;
}

const VISUAL_KIND_META: Record<EntityVisualKind, EntityVisualKindMeta> = {
  'silicon-hw': {
    kind: 'silicon-hw',
    badgeLabel: 'SILICON HW',
    compactBadge: 'SILICON',
    mutatedBadge: '✏️ HW UPDATED',
    calloutDotColor: '#0EA5E9',
  },
  'memory-buffer': {
    kind: 'memory-buffer',
    badgeLabel: 'MEMORY / BUFFER',
    compactBadge: 'MEMORY',
    mutatedBadge: '✏️ MEM UPDATED',
    calloutDotColor: '#EC4899',
  },
  'flash-media': {
    kind: 'flash-media',
    badgeLabel: '3D FLASH MEDIA',
    compactBadge: '3D FLASH',
    mutatedBadge: '✏️ MEDIA UPDATED',
    calloutDotColor: '#6366F1',
  },
  'queue-ring': {
    kind: 'queue-ring',
    badgeLabel: 'QUEUE / RING',
    compactBadge: 'QUEUE',
    mutatedBadge: '✏️ QUEUE UPDATED',
    calloutDotColor: '#EC4899',
  },
  'register-table': {
    kind: 'register-table',
    badgeLabel: 'REGISTER / TABLE',
    compactBadge: 'REGISTER',
    mutatedBadge: '✏️ REG UPDATED',
    calloutDotColor: '#0EA5E9',
  },
  'phy-connector': {
    kind: 'phy-connector',
    badgeLabel: 'PHY / CONNECTOR',
    compactBadge: 'PHY SLOT',
    mutatedBadge: '✏️ LINK UPDATED',
    calloutDotColor: '#0EA5E9',
  },
  'power-plp': {
    kind: 'power-plp',
    badgeLabel: 'POWER / PLP',
    compactBadge: 'POWER',
    mutatedBadge: '✏️ PLP UPDATED',
    calloutDotColor: '#F59E0B',
  },
  'software-fw': {
    kind: 'software-fw',
    badgeLabel: 'SOFTWARE / FW',
    compactBadge: 'SOFTWARE',
    mutatedBadge: '✏️ SW UPDATED',
    calloutDotColor: '#06B6D4',
  },
};

export function resolveEntityVisualKind(
  entity: Pick<Entity, 'visualArchetype' | 'iconType' | 'category' | 'defaultStateVisual'>,
): EntityVisualKindMeta {
  const tokens = [entity.visualArchetype, entity.category, entity.iconType]
    .filter(Boolean)
    .map((s) => s!.trim().toLowerCase().replace(/[\s_]+/g, '-'))
    .join(' ');
  const stateKind = entity.defaultStateVisual?.kind;

  if (/\b(software|kernel|firmware|driver|terminal|file-code)\b/.test(tokens)) {
    return VISUAL_KIND_META['software-fw'];
  }
  if (
    stateKind === 'RingBuffer' ||
    /\b(queue|ring|telemetry-buffer|event-mechanism|workflow|list-ordered)\b/.test(tokens)
  ) {
    return VISUAL_KIND_META['queue-ring'];
  }
  if (
    !/\bmemory-controller\b/.test(tokens) &&
    /\b(dram|dimm|sram|memory|management-store|management-buffer|buffer|cache)\b/.test(tokens)
  ) {
    return VISUAL_KIND_META['memory-buffer'];
  }
  if (
    stateKind === 'BitfieldStrip' ||
    stateKind === 'MappingTable' ||
    /\b(register|mapping-table|counter-bank|interrupt-table|log-page|log-subsystem|telemetry-table|telemetry-subsystem|binary|table)\b/.test(
      tokens,
    )
  ) {
    return VISUAL_KIND_META['register-table'];
  }

  const archetype = resolveSculptureArchetype(entity);
  switch (archetype) {
    case 'software-stack':
      return VISUAL_KIND_META['software-fw'];
    case 'dram-dimm':
      return VISUAL_KIND_META['memory-buffer'];
    case 'nand-3d-stack':
      return VISUAL_KIND_META['flash-media'];
    case 'queue-ring':
      return VISUAL_KIND_META['queue-ring'];
    case 'register-bank':
      return VISUAL_KIND_META['register-table'];
    case 'connector-phy':
      return VISUAL_KIND_META['phy-connector'];
    case 'capacitor-pmic':
      return VISUAL_KIND_META['power-plp'];
    default:
      return VISUAL_KIND_META['silicon-hw'];
  }
}

/* ------------------------------------------------------------------------- */
/* 3D Isometric CAD Geometry & Silkscreen Helpers                            */
/* ------------------------------------------------------------------------- */

function insetRect(r: Rect2D, padX: number, padY = padX): Rect2D {
  return {
    x: r.x + padX,
    y: r.y + padY,
    width: Math.max(4, r.width - padX * 2),
    height: Math.max(4, r.height - padY * 2),
  };
}

function subRectFrac(r: Rect2D, u0: number, v0: number, uw: number, vh: number): Rect2D {
  return {
    x: r.x + r.width * u0,
    y: r.y + r.height * v0,
    width: Math.max(3, r.width * uw),
    height: Math.max(3, r.height * vh),
  };
}

interface CadBoxProps {
  rect: Rect2D;
  z0: number;
  z1: number;
  topFill: string;
  leftFill: string;
  rightFill: string;
  stroke?: string;
  strokeWidth?: number;
  specular?: boolean;
  specularColor?: string;
  opacity?: number;
  xray?: boolean;
  dashed?: boolean;
}

const CadBox: React.FC<CadBoxProps> = ({
  rect,
  z0,
  z1,
  topFill,
  leftFill,
  rightFill,
  stroke = 'rgba(71, 85, 105, 0.55)',
  strokeWidth = 0.8,
  specular = true,
  specularColor = 'rgba(255, 255, 255, 0.6)',
  opacity = 1,
  xray = false,
  dashed = false,
}) => {
  const { x, y, width: w, height: h } = rect;
  const nw = toIso(x, y, z1);
  const ne = toIso(x + w, y, z1);
  const se = toIso(x + w, y + h, z1);
  const sw = toIso(x, y + h, z1);
  const seBot = toIso(x + w, y + h, z0);

  const topPath = pointsToSvgPath([nw, ne, se, sw], true);
  const leftPath = pointsToSvgPath([sw, se, seBot, toIso(x, y + h, z0)], true);
  const rightPath = pointsToSvgPath([se, ne, toIso(x + w, y, z0), seBot], true);
  const ridgePath = pointsToSvgPath([sw, se, ne], false);

  const effStroke = xray ? '#0284C7' : stroke;
  const effOpacity = xray ? Math.min(opacity, 0.22) : opacity;

  return (
    <g opacity={effOpacity}>
      {z1 > z0 && (
        <>
          <path
            d={leftPath}
            fill={leftFill}
            stroke={effStroke}
            strokeWidth={strokeWidth}
            strokeDasharray={xray || dashed ? '4 3' : undefined}
            strokeLinejoin="round"
          />
          <path
            d={rightPath}
            fill={rightFill}
            stroke={effStroke}
            strokeWidth={strokeWidth}
            strokeDasharray={xray || dashed ? '4 3' : undefined}
            strokeLinejoin="round"
          />
        </>
      )}
      <path
        d={topPath}
        fill={topFill}
        stroke={effStroke}
        strokeWidth={strokeWidth}
        strokeDasharray={xray || dashed ? '4 3' : undefined}
        strokeLinejoin="round"
      />
      {specular && !xray && (
        <path
          d={ridgePath}
          fill="none"
          stroke={specularColor}
          strokeWidth={0.9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
};

interface IsoSilkscreenProps {
  lidRect: Rect2D;
  z: number;
  primary: string;
  secondary?: string;
  textColor: string;
  subColor?: string;
  pin1Triangle?: boolean;
  pin1Dot?: boolean;
  pin1Color?: string;
}

/**
 * Renders realistic laser-etched IC / IHS silkscreen text projected directly onto the
 * flat isometric top face using `matrix(0.866, -0.5, 0.866, 0.5, cx, cy)` + copper Pin-1 mark!
 */
const IsoLidSilkscreen: React.FC<IsoSilkscreenProps> = ({
  lidRect,
  z,
  primary,
  secondary,
  textColor,
  subColor,
  pin1Triangle = false,
  pin1Dot = false,
  pin1Color = '#D97706',
}) => {
  const cx2d = lidRect.x + lidRect.width * 0.5;
  const cy2d = lidRect.y + lidRect.height * 0.5;
  const center = toIso(cx2d, cy2d, z + 0.25);

  const minSpan = Math.min(lidRect.width, lidRect.height);
  if (minSpan < 24) return null;

  const titleSize = Math.max(5.6, Math.min(10.5, lidRect.height * 0.125, lidRect.width * 0.115));
  const subSize = Math.max(4.8, titleSize * 0.68);
  const maxPrimaryChars = Math.max(6, Math.floor(lidRect.height / (titleSize * 0.64)));
  const maxSubChars = Math.max(8, Math.floor(lidRect.height / (subSize * 0.62)));

  const triPad = Math.max(3.5, minSpan * 0.08);
  const triSize = Math.max(5, Math.min(10.5, minSpan * 0.14));
  const pin1TriPath = pin1Triangle
    ? pointsToSvgPath(
        [
          toIso(lidRect.x + lidRect.width - triPad, lidRect.y + lidRect.height - triPad, z + 0.3),
          toIso(
            lidRect.x + lidRect.width - triPad - triSize,
            lidRect.y + lidRect.height - triPad,
            z + 0.3,
          ),
          toIso(
            lidRect.x + lidRect.width - triPad,
            lidRect.y + lidRect.height - triPad - triSize,
            z + 0.3,
          ),
        ],
        true,
      )
    : '';
  const pin1DotPt = pin1Dot
    ? toIso(lidRect.x + lidRect.width - triPad * 1.3, lidRect.y + lidRect.height - triPad * 1.3, z + 0.3)
    : null;

  return (
    <g pointerEvents="none">
      {pin1TriPath && <path d={pin1TriPath} fill={pin1Color} />}
      {pin1DotPt && (
        <ellipse
          cx={pin1DotPt.x}
          cy={pin1DotPt.y}
          rx={Math.max(1.6, minSpan * 0.032)}
          ry={Math.max(1.0, minSpan * 0.019)}
          fill={pin1Color}
        />
      )}
      <g
        transform={`translate(${center.x.toFixed(2)}, ${center.y.toFixed(2)}) matrix(0.866, -0.5, 0.866, 0.5, 0, 0)`}
      >
        <text
          x={0}
          y={secondary ? -subSize * 0.45 : titleSize * 0.32}
          textAnchor="middle"
          fill={textColor}
          fontSize={titleSize}
          fontWeight={800}
          letterSpacing="0.05em"
          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
        >
          {truncateText(primary.toUpperCase(), maxPrimaryChars)}
        </text>
        {secondary && minSpan >= 42 && (
          <text
            x={0}
            y={titleSize * 0.88}
            textAnchor="middle"
            fill={subColor ?? textColor}
            fontSize={subSize}
            fontWeight={600}
            letterSpacing="0.03em"
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            opacity={0.86}
          >
            {truncateText(secondary.toUpperCase(), maxSubChars)}
          </text>
        )}
      </g>
    </g>
  );
};

const ExplodeGuideLines: React.FC<{ rect: Rect2D; zFrom: number; zTo: number }> = ({
  rect,
  zFrom,
  zTo,
}) => {
  if (zTo - zFrom < 3) return null;
  const corners: Array<[number, number]> = [
    [rect.x, rect.y],
    [rect.x + rect.width, rect.y],
    [rect.x + rect.width, rect.y + rect.height],
    [rect.x, rect.y + rect.height],
  ];
  return (
    <g pointerEvents="none" opacity={0.65}>
      {corners.map(([cx, cy], idx) => {
        const p0 = toIso(cx, cy, zFrom);
        const p1 = toIso(cx, cy, zTo);
        return (
          <line
            key={idx}
            x1={p0.x}
            y1={p0.y}
            x2={p1.x}
            y2={p1.y}
            stroke="#64748B"
            strokeWidth={0.85}
            strokeDasharray="3 2.5"
          />
        );
      })}
    </g>
  );
};

/* ------------------------------------------------------------------------- */
/* Full-Footprint 3D CAD Hardware Package Renderer (Uncovered & Theme-Aware) */
/* ------------------------------------------------------------------------- */

interface FullFootprintCadPackageProps {
  archetype: HardwareSculptureArchetype;
  visualKind: EntityVisualKind;
  theme: 'light' | 'dark';
  rect: Rect2D;
  zBase: number;
  label: string;
  specText: string;
  explodeFactor: number;
  xrayMode: boolean;
  isHighlighted: boolean;
  accentColor: string;
}

const FullFootprintCadPackage: React.FC<FullFootprintCadPackageProps> = ({
  archetype,
  visualKind,
  theme,
  rect,
  zBase,
  label,
  specText,
  explodeFactor,
  xrayMode,
  isHighlighted,
  accentColor,
}) => {
  const isDark = theme === 'dark';

  const nickelTop = `url(#${ISO_SHADER_IDS.nickelTop}) ${isDark ? '#CBD5E1' : '#E2E8F0'}`;
  const nickelLeft = `url(#${ISO_SHADER_IDS.nickelLeft}) ${isDark ? '#94A3B8' : '#CBD5E1'}`;
  const nickelRight = `url(#${ISO_SHADER_IDS.nickelRight}) ${isDark ? '#64748B' : '#94A3B8'}`;

  // Satin Slate-Titanium IC finish in Light theme (ZERO pitch-black!), Matte Molded Epoxy in Dark theme
  const icTop = isDark
    ? `url(#${ISO_SHADER_IDS.epoxyBlackTop}) #171D27`
    : `url(#${ISO_SHADER_IDS.icLightTop}) #475569`;
  const icLeft = isDark
    ? `url(#${ISO_SHADER_IDS.epoxyBlackLeft}) #0E131B`
    : `url(#${ISO_SHADER_IDS.icLightLeft}) #334155`;
  const icRight = isDark
    ? `url(#${ISO_SHADER_IDS.epoxyBlackRight}) #070A0F`
    : `url(#${ISO_SHADER_IDS.icLightRight}) #1E293B`;
  const icStroke = isHighlighted ? accentColor : isDark ? '#334155' : '#64748B';

  const pcbGreenTop = isDark
    ? `url(#${ISO_SHADER_IDS.pcbTop}) #133E29`
    : `url(#${ISO_SHADER_IDS.interposerLightGreenTop}) #2E8560`;
  const pcbGreenLeft = isDark ? `url(#${ISO_SHADER_IDS.pcbLeft}) #0C2A1C` : '#246B4C';
  const pcbGreenRight = isDark ? `url(#${ISO_SHADER_IDS.pcbRight}) #071B12` : '#1B553B';

  const goldTop = `url(#${ISO_SHADER_IDS.goldTop}) #FBBF24`;
  const goldLeft = `url(#${ISO_SHADER_IDS.goldLeft}) #D97706`;
  const goldRight = `url(#${ISO_SHADER_IDS.goldRight}) #92400E`;

  const tantalumTop = `url(#${ISO_SHADER_IDS.tantalumTop}) #F59E0B`;
  const silverCap = `url(#${ISO_SHADER_IDS.capSilverTop}) #E2E8F0`;

  const lidLift = explodeFactor * 32;
  const showInternalDie = xrayMode || explodeFactor > 0.04;

  // Soft studio contact shadow around component base (light subtle tint in Light mode!)
  const aoShadowPath = pointsToSvgPath(
    extrudeTopFace(insetRect(rect, -2), Math.max(0, zBase - 0.25)),
    true,
  );
  const aoShadowFill = isDark ? 'rgba(2, 6, 23, 0.42)' : 'rgba(15, 23, 42, 0.11)';

  /* 1. HOST CPU SOCKET: Organic Substrate + Stepped Brushed-Silver Aluminum IHS Lid */
  if (archetype === 'cpu-socket') {
    const subR = insetRect(rect, rect.width * 0.04, rect.height * 0.05);
    const flangeR = insetRect(rect, rect.width * 0.11, rect.height * 0.12);
    const ihsR = insetRect(rect, rect.width * 0.16, rect.height * 0.17);
    const dieR = insetRect(rect, rect.width * 0.3, rect.height * 0.3);

    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        <CadBox
          rect={subR}
          z0={zBase}
          z1={zBase + 1.4}
          topFill={goldTop}
          leftFill={goldLeft}
          rightFill={goldRight}
          stroke="#B45309"
          strokeWidth={0.5}
          specular={false}
        />
        <CadBox
          rect={insetRect(subR, 1.5)}
          z0={zBase + 1.4}
          z1={zBase + 4.8}
          topFill={pcbGreenTop}
          leftFill={pcbGreenLeft}
          rightFill={pcbGreenRight}
          stroke={isHighlighted ? accentColor : '#1E6B4B'}
        />

        {showInternalDie && (
          <>
            <CadBox
              rect={dieR}
              z0={zBase + 4.8}
              z1={zBase + 8.5}
              topFill={`url(#${ISO_SHADER_IDS.tensorDieTop}) #1E293B`}
              leftFill="#334155"
              rightFill="#1E293B"
              stroke="#38BDF8"
              strokeWidth={0.9}
            />
            <ExplodeGuideLines rect={ihsR} zFrom={zBase + 4.8} zTo={zBase + 5.0 + lidLift} />
          </>
        )}

        <CadBox
          rect={flangeR}
          z0={zBase + 4.8 + lidLift}
          z1={zBase + 9.2 + lidLift}
          topFill={nickelLeft}
          leftFill={nickelRight}
          rightFill="#64748B"
          stroke="#94A3B8"
          xray={xrayMode}
        />
        <CadBox
          rect={ihsR}
          z0={zBase + 9.2 + lidLift}
          z1={zBase + 14.8 + lidLift}
          topFill={nickelTop}
          leftFill={nickelLeft}
          rightFill={nickelRight}
          stroke={isHighlighted ? accentColor : '#94A3B8'}
          strokeWidth={isHighlighted ? 1.4 : 0.85}
          specularColor="#FFFFFF"
          xray={xrayMode}
        />
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={ihsR}
            z={zBase + 14.8 + lidLift}
            primary={label}
            secondary={specText}
            textColor="#1E293B"
            subColor="#334155"
            pin1Triangle={true}
            pin1Color="#C2410C"
          />
        )}
      </g>
    );
  }

  /* 2. DDR5 DRAM DIMMs: Tall Upright 3D Blades in Latched Slots + Cyan-Silver Top Spine */
  if (archetype === 'dram-dimm') {
    const stickCount = rect.height >= 115 ? 3 : 2;
    const slotMarginX = rect.width * 0.06;
    const slotW = rect.width - slotMarginX * 2;
    const bladeHeight = Math.min(42, Math.max(28, rect.width * 0.23));
    const bladeLift = explodeFactor * 20;

    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        {Array.from({ length: stickCount }, (_, sIdx) => {
          const vFrac =
            stickCount === 2 ? (sIdx === 0 ? 0.26 : 0.68) : 0.18 + sIdx * 0.31;
          const slotY = rect.y + rect.height * vFrac;
          const slotH = Math.max(10, rect.height * 0.16);
          const bladeH = Math.max(5.5, slotH * 0.46);
          const bladeY = slotY + (slotH - bladeH) * 0.5;

          return (
            <React.Fragment key={sIdx}>
              {/* Molded DIMM slot housing + silver ejector latches */}
              <CadBox
                rect={{ x: rect.x + slotMarginX, y: slotY, width: slotW, height: slotH }}
                z0={zBase}
                z1={zBase + 5.4}
                topFill={isDark ? '#222936' : '#94A3B8'}
                leftFill={isDark ? '#121720' : '#64748B'}
                rightFill={isDark ? '#090C12' : '#475569'}
                stroke={isDark ? '#334155' : '#64748B'}
                strokeWidth={0.65}
              />
              <CadBox
                rect={{ x: rect.x + slotMarginX - 3, y: slotY + 1, width: 4.5, height: slotH - 2 }}
                z0={zBase}
                z1={zBase + 11.2}
                topFill={nickelTop}
                leftFill={nickelLeft}
                rightFill={nickelRight}
                strokeWidth={0.5}
              />
              <CadBox
                rect={{
                  x: rect.x + slotMarginX + slotW - 1.5,
                  y: slotY + 1,
                  width: 4.5,
                  height: slotH - 2,
                }}
                z0={zBase}
                z1={zBase + 11.2}
                topFill={nickelTop}
                leftFill={nickelLeft}
                rightFill={nickelRight}
                strokeWidth={0.5}
              />

              {/* Tall Upright Cobalt-Steel / Navy 3D DDR5 DIMM Blade */}
              <CadBox
                rect={{
                  x: rect.x + slotMarginX + 4,
                  y: bladeY,
                  width: slotW - 8,
                  height: bladeH,
                }}
                z0={zBase + 4.8 + bladeLift}
                z1={zBase + bladeHeight + bladeLift}
                topFill={isDark ? '#7DD3FC' : '#38BDF8'}
                leftFill={isDark ? '#141C2B' : '#2B4C7E'}
                rightFill={isDark ? '#0A0F18' : '#1E3A5F'}
                stroke={isHighlighted ? '#0284C7' : isDark ? '#1E293B' : '#1D4ED8'}
                strokeWidth={0.85}
                specularColor="#E0F2FE"
                xray={xrayMode}
              />

              {/* 6 DRAM IC Packages on front DIMM face */}
              {!xrayMode &&
                [0.08, 0.21, 0.34, 0.56, 0.69, 0.82].map((uf, icIdx) => (
                  <CadBox
                    key={icIdx}
                    rect={{
                      x: rect.x + slotMarginX + 4 + (slotW - 8) * uf,
                      y: bladeY + bladeH - 0.5,
                      width: (slotW - 8) * 0.095,
                      height: 2.2,
                    }}
                    z0={zBase + 8.8 + bladeLift}
                    z1={zBase + bladeHeight - 4.5 + bladeLift}
                    topFill={isDark ? '#263142' : '#475569'}
                    leftFill={isDark ? '#0B0E15' : '#334155'}
                    rightFill="#1E293B"
                    stroke={isDark ? '#1E293B' : '#64748B'}
                    strokeWidth={0.45}
                    specular={false}
                  />
                ))}
            </React.Fragment>
          );
        })}
      </g>
    );
  }

  /* 3. GPU ACCELERATOR: Open-Top CoWoS Interposer + Mirror GPU Tensor Die + 6x 3D HBM3e Stacks */
  if (archetype === 'gpu-accelerator') {
    const subR = insetRect(rect, rect.width * 0.04, rect.height * 0.05);
    const dieR = subRectFrac(subR, 0.31, 0.16, 0.38, 0.68);
    const hbmRows = [0.16, 0.42, 0.68];

    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        {/* Emerald CoWoS organic substrate + brushed titanium retention frame */}
        <CadBox
          rect={subR}
          z0={zBase}
          z1={zBase + 4.8}
          topFill={pcbGreenTop}
          leftFill={pcbGreenLeft}
          rightFill={pcbGreenRight}
          stroke={isHighlighted ? accentColor : '#1E6B4B'}
        />
        <CadBox
          rect={insetRect(subR, subR.width * 0.06, subR.height * 0.07)}
          z0={zBase + 4.8}
          z1={zBase + 7.2}
          topFill={isDark ? '#1B2230' : nickelLeft}
          leftFill={isDark ? '#10151E' : nickelRight}
          rightFill={isDark ? '#080B10' : '#64748B'}
          stroke={isDark ? '#475569' : '#94A3B8'}
        />

        {/* Back/Left 3 HBM3e 3D Stacked Memory Cubes */}
        {hbmRows.map((vf, idx) => (
          <CadBox
            key={`hbm-l-${idx}`}
            rect={subRectFrac(subR, 0.13, vf, 0.14, 0.2)}
            z0={zBase + 7.2}
            z1={zBase + 14.0}
            topFill={icTop}
            leftFill={icLeft}
            rightFill={icRight}
            stroke={icStroke}
            strokeWidth={0.65}
          />
        ))}

        {/* Central GPU Tensor Compute Die (always uncovered & gleaming!) */}
        <CadBox
          rect={dieR}
          z0={zBase + 7.2 + lidLift * 0.4}
          z1={zBase + 15.0 + lidLift * 0.4}
          topFill={`url(#${ISO_SHADER_IDS.tensorDieTop}) #1E293B`}
          leftFill="#334155"
          rightFill="#1E293B"
          stroke="#38BDF8"
          strokeWidth={1.0}
          specularColor="#BAE6FD"
          xray={xrayMode}
        />

        {/* Front/Right 3 HBM3e 3D Stacked Memory Cubes */}
        {hbmRows.map((vf, idx) => (
          <CadBox
            key={`hbm-r-${idx}`}
            rect={subRectFrac(subR, 0.73, vf, 0.14, 0.2)}
            z0={zBase + 7.2}
            z1={zBase + 14.0}
            topFill={icTop}
            leftFill={icLeft}
            rightFill={icRight}
            stroke={icStroke}
            strokeWidth={0.65}
          />
        ))}
      </g>
    );
  }

  /* 4. 3D NAND STACK / HBF CUBE: 3D BGA Flash Package + Explodable 8-Layer Wafer Stack */
  if (archetype === 'nand-3d-stack') {
    const pkgR = insetRect(rect, rect.width * 0.07, rect.height * 0.08);
    const waferR = insetRect(pkgR, pkgR.width * 0.14, pkgR.height * 0.14);

    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        <CadBox
          rect={pkgR}
          z0={zBase}
          z1={zBase + 2.2}
          topFill={isDark ? '#1B2330' : '#CBD5E1'}
          leftFill={isDark ? '#10151D' : '#94A3B8'}
          rightFill={isDark ? '#080B10' : '#64748B'}
          stroke={isDark ? '#334155' : '#94A3B8'}
          strokeWidth={0.55}
        />

        {showInternalDie && (
          <>
            {[0, 1, 2, 3, 4, 5].map((tier) => {
              const tz0 = zBase + 2.6 + tier * 2.8;
              const isActive = tier === 4;
              return (
                <CadBox
                  key={tier}
                  rect={waferR}
                  z0={tz0}
                  z1={tz0 + 1.8}
                  topFill={
                    isActive
                      ? `url(#${ISO_SHADER_IDS.waferActiveTop}) #38BDF8`
                      : `url(#${ISO_SHADER_IDS.waferGlassTop}) rgba(56, 189, 248, 0.45)`
                  }
                  leftFill="rgba(2, 132, 199, 0.55)"
                  rightFill="rgba(30, 58, 138, 0.65)"
                  stroke={isActive ? '#FFFFFF' : '#0284C7'}
                  strokeWidth={isActive ? 0.95 : 0.5}
                />
              );
            })}
            {[
              [0.25, 0.75],
              [0.5, 0.75],
              [0.75, 0.75],
              [0.75, 0.5],
              [0.75, 0.25],
            ].map(([uf, vf], idx) => {
              const bx = waferR.x + waferR.width * uf;
              const by = waferR.y + waferR.height * vf;
              const p0 = toIso(bx, by, zBase + 2.4);
              const p1 = toIso(bx, by, zBase + 19.2);
              return (
                <line
                  key={idx}
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke="#F59E0B"
                  strokeWidth={1.25}
                />
              );
            })}
            <ExplodeGuideLines rect={pkgR} zFrom={zBase + 2.2} zTo={zBase + 2.4 + lidLift * 1.25} />
          </>
        )}

        <CadBox
          rect={pkgR}
          z0={zBase + 2.2 + lidLift * 1.25}
          z1={zBase + 12.2 + lidLift * 1.25}
          topFill={icTop}
          leftFill={icLeft}
          rightFill={icRight}
          stroke={icStroke}
          strokeWidth={isHighlighted ? 1.4 : 0.85}
          specularColor="rgba(255, 255, 255, 0.48)"
          xray={xrayMode}
        />

        {!xrayMode && (
          <>
            <path
              d={pointsToSvgPath(
                [
                  toIso(pkgR.x, pkgR.y + pkgR.height, zBase + 6.8 + lidLift * 1.25),
                  toIso(pkgR.x + pkgR.width, pkgR.y + pkgR.height, zBase + 6.8 + lidLift * 1.25),
                  toIso(pkgR.x + pkgR.width, pkgR.y, zBase + 6.8 + lidLift * 1.25),
                ],
                false,
              )}
              fill="none"
              stroke="rgba(251, 191, 36, 0.65)"
              strokeWidth={0.85}
            />
            <IsoLidSilkscreen
              lidRect={pkgR}
              z={zBase + 12.2 + lidLift * 1.25}
              primary={label}
              secondary={specText}
              textColor="#F8FAFC"
              subColor="#CBD5E1"
              pin1Dot={true}
              pin1Color="#FBBF24"
            />
          </>
        )}
      </g>
    );
  }

  /* 5. CAPACITOR / PMIC: Satin Gunmetal PMIC QFN IC + Row of Amber-Yellow 3D SMD Tantalum Capacitors */
  if (archetype === 'capacitor-pmic') {
    const pmicR = subRectFrac(rect, 0.08, 0.14, 0.36, 0.68);
    const capCount = 4;

    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        <CadBox
          rect={pmicR}
          z0={zBase}
          z1={zBase + 8.6}
          topFill={icTop}
          leftFill={icLeft}
          rightFill={icRight}
          stroke={isHighlighted ? '#F59E0B' : icStroke}
          xray={xrayMode}
        />
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={pmicR}
            z={zBase + 8.6}
            primary="PMIC"
            textColor="#F8FAFC"
            pin1Dot={true}
          />
        )}

        {Array.from({ length: capCount }, (_, cIdx) => {
          const vf = 0.12 + cIdx * 0.2;
          const capR = subRectFrac(rect, 0.52, vf, 0.38, 0.15);
          const anodeR = subRectFrac(rect, 0.52, vf, 0.08, 0.15);
          return (
            <React.Fragment key={cIdx}>
              <CadBox
                rect={capR}
                z0={zBase}
                z1={zBase + 9.4}
                topFill={tantalumTop}
                leftFill="#D97706"
                rightFill="#B45309"
                stroke="#92400E"
                strokeWidth={0.65}
                specularColor="#FEF08A"
                xray={xrayMode}
              />
              {!xrayMode && (
                <CadBox
                  rect={anodeR}
                  z0={zBase}
                  z1={zBase + 9.55}
                  topFill={silverCap}
                  leftFill="#CBD5E1"
                  rightFill="#94A3B8"
                  stroke="#64748B"
                  strokeWidth={0.45}
                />
              )}
            </React.Fragment>
          );
        })}
      </g>
    );
  }

  /* 6. CONNECTOR PHY: 3D PCIe / SFF-TA-1002 Card-Edge Slot Connector */
  if (archetype === 'connector-phy') {
    const housingR = insetRect(rect, rect.width * 0.08, rect.height * 0.12);
    const trenchR = insetRect(housingR, housingR.width * 0.14, housingR.height * 0.28);

    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        <CadBox
          rect={insetRect(housingR, -2)}
          z0={zBase}
          z1={zBase + 4.5}
          topFill={nickelTop}
          leftFill={nickelLeft}
          rightFill={nickelRight}
          stroke="#94A3B8"
          strokeWidth={0.6}
        />
        <CadBox
          rect={housingR}
          z0={zBase}
          z1={zBase + 14.8}
          topFill={icTop}
          leftFill={icLeft}
          rightFill={icRight}
          stroke={icStroke}
          strokeWidth={0.9}
          xray={xrayMode}
        />
        <CadBox
          rect={trenchR}
          z0={zBase + 14.8}
          z1={zBase + 15.0}
          topFill={isDark ? '#05070B' : '#1E293B'}
          leftFill="#1E293B"
          rightFill="#1E293B"
          stroke="#64748B"
          strokeWidth={0.55}
          specular={false}
        />
        {[0.18, 0.28, 0.38, 0.48, 0.62, 0.72, 0.82].map((uf, idx) => {
          const px = housingR.x + housingR.width * uf;
          const pTop = toIso(px, trenchR.y + trenchR.height * 0.5, zBase + 15.1);
          const pTail = toIso(px, housingR.y + housingR.height + 1.5, zBase + 0.6);
          return (
            <React.Fragment key={idx}>
              <circle cx={pTop.x} cy={pTop.y} r={1.15} fill="#FBBF24" />
              <circle cx={pTail.x} cy={pTail.y} r={1.25} fill="#F59E0B" />
            </React.Fragment>
          );
        })}
      </g>
    );
  }

  /* 7. LOGICAL QUEUE / RING: Frosted Sky-Blueprint Wafer in Light Mode (ZERO black base!) */
  if (visualKind === 'queue-ring') {
    const plateR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    const cx = plateR.x + plateR.width * 0.5;
    const cy = plateR.y + plateR.height * 0.5;
    const radX = plateR.width * 0.32;
    const radY = plateR.height * 0.32;

    return (
      <g>
        <CadBox
          rect={plateR}
          z0={zBase}
          z1={zBase + 3.2}
          topFill={isDark ? 'rgba(15, 23, 42, 0.72)' : 'rgba(224, 242, 254, 0.92)'}
          leftFill={isDark ? 'rgba(14, 165, 233, 0.28)' : '#BAE6FD'}
          rightFill={isDark ? 'rgba(15, 23, 42, 0.55)' : '#7DD3FC'}
          stroke="#0284C7"
          strokeWidth={1.1}
          dashed={true}
        />
        {Array.from({ length: 10 }, (_, idx) => {
          const ang = (idx / 10) * Math.PI * 2;
          const sx = cx + Math.cos(ang) * radX - plateR.width * 0.055;
          const sy = cy + Math.sin(ang) * radY - plateR.height * 0.075;
          const isHead = idx === 2;
          const isTail = idx === 7;
          const isQueued = idx > 2 && idx < 7;
          return (
            <CadBox
              key={idx}
              rect={{
                x: sx,
                y: sy,
                width: plateR.width * 0.11,
                height: plateR.height * 0.15,
              }}
              z0={zBase + 3.2}
              z1={zBase + (isHead ? 10.5 : isTail ? 9.5 : isQueued ? 7.0 : 4.8)}
              topFill={
                isHead
                  ? '#0EA5E9'
                  : isTail
                    ? '#EC4899'
                    : isQueued
                      ? '#38BDF8'
                      : isDark
                        ? '#334155'
                        : '#CBD5E1'
              }
              leftFill={
                isHead ? '#0284C7' : isTail ? '#BE185D' : isDark ? '#1E293B' : '#94A3B8'
              }
              rightFill={isDark ? '#0F172A' : '#64748B'}
              stroke={isHead || isTail ? '#FFFFFF' : '#64748B'}
              strokeWidth={0.65}
            />
          );
        })}
      </g>
    );
  }

  /* 8. REGISTER / TABLE: Thin Etched [31:0] Bit-Grid Blueprint Wafer Card (Light-Aware!) */
  if (visualKind === 'register-table') {
    const cardR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    return (
      <g>
        <CadBox
          rect={cardR}
          z0={zBase}
          z1={zBase + 3.6}
          topFill={isDark ? 'rgba(15, 23, 42, 0.74)' : 'rgba(241, 245, 249, 0.96)'}
          leftFill={isDark ? 'rgba(56, 189, 248, 0.25)' : '#CBD5E1'}
          rightFill={isDark ? 'rgba(30, 41, 59, 0.65)' : '#94A3B8'}
          stroke={isDark ? '#38BDF8' : '#0284C7'}
          strokeWidth={1.05}
        />
        {[0.14, 0.42, 0.7].map((vf, rIdx) =>
          [0.1, 0.32, 0.54, 0.76].map((uf, cIdx) => {
            const isSet = (rIdx + cIdx) % 2 === 0;
            return (
              <CadBox
                key={`${rIdx}-${cIdx}`}
                rect={subRectFrac(cardR, uf, vf, 0.16, 0.19)}
                z0={zBase + 3.6}
                z1={zBase + (isSet ? 6.6 : 4.8)}
                topFill={isSet ? '#0EA5E9' : isDark ? '#334155' : '#E2E8F0'}
                leftFill={isSet ? '#0284C7' : isDark ? '#1E293B' : '#CBD5E1'}
                rightFill={isSet ? '#0369A1' : isDark ? '#0F172A' : '#94A3B8'}
                stroke={isSet ? '#BAE6FD' : '#94A3B8'}
                strokeWidth={0.5}
              />
            );
          }),
        )}
      </g>
    );
  }

  /* 9. SOFTWARE / OS / FIRMWARE: Floating Translucent Frosted Glass Layers */
  if (visualKind === 'software-fw') {
    const glassR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    const floatLift = 6 + explodeFactor * 24;
    return (
      <g>
        <path
          d={pointsToSvgPath(extrudeTopFace(glassR, zBase + 0.4), true)}
          fill={isDark ? 'rgba(6, 182, 212, 0.12)' : 'rgba(14, 165, 233, 0.1)'}
          stroke={isDark ? 'rgba(6, 182, 212, 0.35)' : 'rgba(2, 132, 199, 0.35)'}
          strokeWidth={0.8}
          strokeDasharray="4 3"
        />
        {[0, 1].map((tier) => {
          const tz = zBase + floatLift + tier * (7.5 + explodeFactor * 10);
          const layerR = insetRect(glassR, tier * 4);
          return (
            <CadBox
              key={tier}
              rect={layerR}
              z0={tz}
              z1={tz + 2.6}
              topFill={
                isDark
                  ? tier === 1
                    ? 'rgba(34, 211, 238, 0.28)'
                    : 'rgba(14, 116, 144, 0.22)'
                  : tier === 1
                    ? 'rgba(224, 242, 254, 0.92)'
                    : 'rgba(186, 230, 253, 0.78)'
              }
              leftFill={isDark ? 'rgba(6, 182, 212, 0.22)' : 'rgba(125, 211, 252, 0.75)'}
              rightFill={isDark ? 'rgba(8, 145, 178, 0.16)' : 'rgba(56, 189, 248, 0.65)'}
              stroke={isDark ? (tier === 1 ? '#67E8F9' : '#06B6D4') : '#0284C7'}
              strokeWidth={1.15}
              dashed={true}
            />
          );
        })}
        <IsoLidSilkscreen
          lidRect={insetRect(glassR, 4)}
          z={zBase + floatLift + 10.2 + explodeFactor * 10}
          primary={label}
          secondary={specText}
          textColor={isDark ? '#E0F2FE' : '#0C4A6E'}
          subColor={isDark ? '#67E8F9' : '#0369A1'}
        />
      </g>
    );
  }

  /* 10. CONTROLLER ASIC / ROOT COMPLEX / SWITCH FABRIC / BMC / HSM */
  const useSilverFcbgaLid =
    archetype === 'root-complex' ||
    archetype === 'switch-fabric' ||
    (archetype === 'controller-asic' && rect.width >= 150);

  if (useSilverFcbgaLid) {
    const subR = insetRect(rect, rect.width * 0.06, rect.height * 0.07);
    const lidR = insetRect(rect, rect.width * 0.17, rect.height * 0.18);
    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        <CadBox
          rect={subR}
          z0={zBase}
          z1={zBase + 4.2}
          topFill={pcbGreenTop}
          leftFill={pcbGreenLeft}
          rightFill={pcbGreenRight}
          stroke={isHighlighted ? accentColor : '#1E6B4B'}
        />

        {showInternalDie && (
          <>
            {[
              [0.2, 0.2, '#0EA5E9'],
              [0.52, 0.2, '#6366F1'],
              [0.2, 0.52, '#8B5CF6'],
              [0.52, 0.52, '#F59E0B'],
            ].map(([uf, vf, col], qIdx) => (
              <CadBox
                key={qIdx}
                rect={subRectFrac(subR, uf as number, vf as number, 0.27, 0.27)}
                z0={zBase + 4.2}
                z1={zBase + 8.4}
                topFill={col as string}
                leftFill="#334155"
                rightFill="#1E293B"
                stroke="#FFFFFF"
                strokeWidth={0.55}
              />
            ))}
            <ExplodeGuideLines rect={lidR} zFrom={zBase + 4.2} zTo={zBase + 4.5 + lidLift} />
          </>
        )}

        <CadBox
          rect={lidR}
          z0={zBase + 4.2 + lidLift}
          z1={zBase + 12.6 + lidLift}
          topFill={nickelTop}
          leftFill={nickelLeft}
          rightFill={nickelRight}
          stroke={isHighlighted ? accentColor : '#94A3B8'}
          strokeWidth={isHighlighted ? 1.35 : 0.85}
          specularColor="#FFFFFF"
          xray={xrayMode}
        />
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={lidR}
            z={zBase + 12.6 + lidLift}
            primary={label}
            secondary={specText}
            textColor="#1E293B"
            subColor="#334155"
            pin1Triangle={true}
            pin1Color="#D97706"
          />
        )}
      </g>
    );
  }

  /* Satin Slate-Titanium (Light) / Matte-Black (Dark) QFN/BGA IC with Silver Gull-Wing Pin Leads */
  const icR = insetRect(rect, rect.width * 0.11, rect.height * 0.13);
  return (
    <g>
      <path d={aoShadowPath} fill={aoShadowFill} />

      {[0.18, 0.31, 0.44, 0.57, 0.7, 0.82].map((frac, idx) => {
        const pL = toIso(icR.x + icR.width * frac, icR.y + icR.height + 2.2, zBase + 0.8);
        const pR = toIso(icR.x + icR.width + 2.2, icR.y + icR.height * frac, zBase + 0.8);
        return (
          <React.Fragment key={idx}>
            <ellipse
              cx={pL.x}
              cy={pL.y}
              rx={1.9}
              ry={1.1}
              fill="#E2E8F0"
              stroke="#64748B"
              strokeWidth={0.35}
            />
            <ellipse
              cx={pR.x}
              cy={pR.y}
              rx={1.9}
              ry={1.1}
              fill="#CBD5E1"
              stroke="#64748B"
              strokeWidth={0.35}
            />
          </React.Fragment>
        );
      })}

      <CadBox
        rect={icR}
        z0={zBase + 0.8 + lidLift * 0.6}
        z1={zBase + 10.6 + lidLift * 0.6}
        topFill={icTop}
        leftFill={icLeft}
        rightFill={icRight}
        stroke={
          isHighlighted
            ? accentColor
            : archetype === 'security-hsm'
              ? '#F59E0B'
              : icStroke
        }
        strokeWidth={isHighlighted ? 1.4 : 0.85}
        specularColor="rgba(255, 255, 255, 0.52)"
        xray={xrayMode}
      />

      {!xrayMode && (
        <IsoLidSilkscreen
          lidRect={icR}
          z={zBase + 10.6 + lidLift * 0.6}
          primary={label}
          secondary={specText}
          textColor="#F8FAFC"
          subColor="#CBD5E1"
          pin1Dot={true}
          pin1Color="#FBBF24"
        />
      )}
    </g>
  );
};

/* ------------------------------------------------------------------------- */
/* IsoBlock Component (Open-Top L1 Multi-Chip PCBs & L2/L3 3D CAD Packages)  */
/* ------------------------------------------------------------------------- */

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
  /** Optional visited step numbers (1-based) when stepping through a flow trajectory. */
  stepSequenceNumbers?: number[];
  /** Current camera scale; drives level-of-detail for labels, specs, and cutaway sub-trays. */
  zoomScale?: number;
  /** CAD Studio optional controls (0..1 explode, X-ray, callouts, view preset). */
  explodeFactor?: number;
  showHeatsink?: boolean;
  xrayMode?: boolean;
  showCalloutLabels?: boolean;
  livePacketsActive?: boolean;
  cadViewPreset?: CadViewPresetKind;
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
  stepSequenceNumbers,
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
    rect,
    centerIso,
    isCollapsed,
    totalDescendantCount,
    previewChildren,
  } = node;

  const isMacroAssembly = Boolean(
    (node as { isMacroAssembly?: boolean }).isMacroAssembly,
  );
  const isDark = theme === 'dark';

  const canDrill = isCollapsed && totalDescendantCount > 0;
  const hasCutawayChildren = canDrill && previewChildren.length > 0;
  const isElevated = isActive || isFocused || isSelected || isHovered;

  const archetype = resolveSculptureArchetype(entity);
  const kindMeta = resolveEntityVisualKind(entity);
  const visualKind = kindMeta.kind;

  const baseColor = compareRole
    ? COMPARE_THEME[compareRole]
    : entity.zoneColor || kindMeta.calloutDotColor;

  const mutationColor = entity.planeTags.includes('mutation-fault')
    ? '#E11D48'
    : VERIFIED_MUTATION_COLOR;

  const rawShortLabel = entity.shortLabel || entity.name;
  const primarySpec =
    entity.specs && entity.specs.length > 0 ? entity.specs[0].value : entity.category;

  const pcb = resolvePcbSubstrateMaterial(entity, theme);
  const macroPcbThickness = 12;

  /* ----------------------------------------------------------------------- */
  /* Open-Top L1 Macro Board Sub-Chip Mounting Sites (NO covering heatsink!) */
  /* ----------------------------------------------------------------------- */
  const macroHeroRect = isMacroAssembly
    ? subRectFrac(rect, 0.08, 0.14, 0.44, 0.72)
    : rect;

  const macroSubChipSlots: Rect2D[] = isMacroAssembly
    ? [
        subRectFrac(rect, 0.57, 0.12, 0.17, 0.24),
        subRectFrac(rect, 0.77, 0.12, 0.16, 0.24),
        subRectFrac(rect, 0.57, 0.4, 0.17, 0.24),
        subRectFrac(rect, 0.77, 0.4, 0.16, 0.24),
        subRectFrac(rect, 0.57, 0.68, 0.36, 0.2),
      ]
    : [];

  // L2 Cutaway Subsystems (!isMacroAssembly && hasCutawayChildren):
  // Light ceramic-aluminum interposer in Light mode (ZERO black base!), dark slate in Dark mode
  const isL2McmModule = !isMacroAssembly && hasCutawayChildren && rect.width >= 150;
  const l2MainChipRect = isL2McmModule
    ? subRectFrac(rect, 0.04, 0.08, 0.52, 0.84)
    : rect;
  const l2SubChipSlots: Rect2D[] = isL2McmModule
    ? [
        subRectFrac(rect, 0.6, 0.1, 0.35, 0.23),
        subRectFrac(rect, 0.6, 0.38, 0.35, 0.23),
        subRectFrac(rect, 0.6, 0.66, 0.35, 0.23),
      ]
    : [];

  const subIcTopFill = isDark
    ? `url(#${ISO_SHADER_IDS.epoxyBlackTop}) #151B24`
    : `url(#${ISO_SHADER_IDS.icLightTop}) #475569`;
  const subIcLeftFill = isDark ? '#0E131B' : '#334155';
  const subIcRightFill = isDark ? '#06080C' : '#1E293B';
  const subIcStroke = isDark ? '#334155' : '#64748B';

  /* ----------------------------------------------------------------------- */
  /* Sleek Floating White `• LABEL` 3D Callout Pill Positioning              */
  /* ----------------------------------------------------------------------- */
  const showFloatingCallout =
    (showCalloutLabels && zoomScale >= LOD_SUBTITLE_MIN_SCALE) || isElevated;

  const calloutText = truncateText(rawShortLabel.toUpperCase(), isMacroAssembly ? 20 : 18);
  const countText = canDrill ? `+${totalDescendantCount}` : '';
  const calloutFontPx = isMacroAssembly ? 10.2 : 9.3;
  const calloutFactor = lodLabelFactor(
    zoomScale,
    calloutFontPx,
    isMacroAssembly ? 1.48 : 1.38,
    isMacroAssembly ? 10.4 : 9.4,
  );

  const labelTextW = Math.ceil(calloutText.length * (isMacroAssembly ? 6.25 : 5.75)) + 6;
  const countPillW = countText ? Math.max(22, countText.length * 5.6 + 8) : 0;
  const zoomIconW = canDrill ? 15 : 0;
  const calloutW =
    15 + labelTextW + (countPillW > 0 ? countPillW + 4 : 0) + zoomIconW + 6;
  const calloutH = isMacroAssembly ? 21 : 19;

  const componentTopZ = isMacroAssembly
    ? macroPcbThickness + 20 + explodeFactor * 30
    : archetype === 'dram-dimm'
      ? 42 + explodeFactor * 20
      : visualKind === 'software-fw'
        ? 22 + explodeFactor * 30
        : 17 + explodeFactor * 32;

  const calloutAnchor = toIso(
    rect.x + rect.width * 0.42,
    rect.y + rect.height * 0.38,
    componentTopZ + 8,
  );

  const deckZ = isMacroAssembly ? macroPcbThickness : 0.6;
  const footprintOutlinePath = pointsToSvgPath(extrudeTopFace(insetRect(rect, 1), deckZ), true);
  const mutBadgeFactor = lodLabelFactor(zoomScale, 8.5, 1.4, 9.0);

  return (
    <g
      data-entity-id={entity.id}
      data-entity-kind={visualKind}
      data-macro-assembly={isMacroAssembly ? 'true' : undefined}
      data-io-focused={isFocused ? 'true' : undefined}
      data-io-active={isActive ? 'true' : undefined}
      data-collapsed={canDrill ? 'true' : undefined}
      data-preview-count={previewChildren.length > 0 ? previewChildren.length : undefined}
      style={{
        cursor: 'pointer',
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
      <g
        style={{
          transform: isFocused
            ? 'translateY(-6px)'
            : isElevated
              ? 'translateY(-4px)'
              : 'translateY(0px)',
          transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
          filter: isFocused
            ? 'drop-shadow(0 8px 16px rgba(245, 158, 11, 0.5))'
            : isSelected
              ? `drop-shadow(0 7px 14px ${hexToRgba(baseColor, 0.42)})`
              : undefined,
        }}
      >
        {/* ================================================================= */}
        {/* L1 HERO MACRO ASSEMBLY: Open-Top 3D Multi-Chip PCB (No Canopy!)   */}
        {/* ================================================================= */}
        {isMacroAssembly ? (
          <>
            {/* Soft studio shadow beneath the 3D PCB board */}
            <path
              d={pointsToSvgPath(extrudeTopFace(insetRect(rect, -3), -5), true)}
              fill={isDark ? 'rgba(2, 6, 23, 0.42)' : 'rgba(15, 23, 42, 0.11)'}
              opacity={xrayMode ? 0.12 : 1}
            />
            <path
              d={pointsToSvgPath(extrudeTopFace(rect, -1.5), true)}
              fill={isDark ? 'rgba(2, 6, 23, 0.55)' : 'rgba(15, 23, 42, 0.16)'}
              opacity={xrayMode ? 0.14 : 1}
            />

            {/* Theme-Aware 3D Multi-Layer PCB Board Base (Light Titanium/Mint in Light Mode!) */}
            <CadBox
              rect={rect}
              z0={0}
              z1={macroPcbThickness}
              topFill={pcb.topFill}
              leftFill={pcb.leftWallFill}
              rightFill={pcb.rightWallFill}
              stroke={isFocused ? '#FBBF24' : isSelected ? baseColor : pcb.wallStroke}
              strokeWidth={isFocused || isSelected ? 2.1 : 1.15}
              specularColor={pcb.rimHighlight}
              xray={xrayMode}
            />

            {/* Internal PCB copper laminate stripe */}
            {!xrayMode && (
              <path
                d={pointsToSvgPath(
                  [
                    toIso(rect.x, rect.y + rect.height, macroPcbThickness * 0.5),
                    toIso(rect.x + rect.width, rect.y + rect.height, macroPcbThickness * 0.5),
                    toIso(rect.x + rect.width, rect.y, macroPcbThickness * 0.5),
                  ],
                  false,
                )}
                fill="none"
                stroke={pcb.copperPlaneColor}
                strokeWidth={0.95}
                opacity={0.78}
              />
            )}

            {/* Gold PCIe / EDSFF Edge-Connector Fingers on Storage / Accelerator Boards */}
            {!xrayMode &&
              (pcb.hasEdgeGoldFingers || archetype === 'gpu-accelerator') &&
              [0.2, 0.32, 0.44, 0.56, 0.68, 0.8].map((vf, idx) => (
                <path
                  key={idx}
                  d={pointsToSvgPath(
                    extrudeTopFace(
                      {
                        x: rect.x + 1.5,
                        y: rect.y + rect.height * vf,
                        width: 9,
                        height: rect.height * 0.065,
                      },
                      macroPcbThickness + 0.3,
                    ),
                    true,
                  )}
                  fill={`url(#${ISO_SHADER_IDS.goldTop}) #FBBF24`}
                  stroke="#B45309"
                  strokeWidth={0.3}
                />
              ))}

            {/* 4 Brushed Silver Cylindrical M3 Corner Mounting Screws */}
            {[
              [rect.x + 11, rect.y + 11],
              [rect.x + rect.width - 11, rect.y + 11],
              [rect.x + rect.width - 11, rect.y + rect.height - 11],
              [rect.x + 11, rect.y + rect.height - 11],
            ].map(([sx, sy], idx) => {
              const spt = toIso(sx, sy, macroPcbThickness + 0.3);
              return (
                <g
                  key={idx}
                  transform={`translate(${spt.x.toFixed(1)}, ${spt.y.toFixed(1)})`}
                  pointerEvents="none"
                >
                  <ellipse cx={0} cy={0.3} rx={4.2} ry={2.4} fill={pcb.screwCollarFill} />
                  <ellipse
                    cx={0}
                    cy={-0.5}
                    rx={3.8}
                    ry={2.2}
                    fill={`url(#${ISO_SHADER_IDS.m3ScrewTop}) #CBD5E1`}
                    stroke="#94A3B8"
                    strokeWidth={0.5}
                  />
                  <ellipse cx={0} cy={-0.5} rx={1.3} ry={0.75} fill="#475569" />
                </g>
              );
            })}

            {/* Burnished Copper Microstrip Traces on the PCB connecting Hero Package to Sub-ICs */}
            {previewChildren.slice(0, 5).map((chip, idx) => {
              const slot = macroSubChipSlots[idx];
              if (!slot) return null;
              const pStart = toIso(
                macroHeroRect.x + macroHeroRect.width,
                macroHeroRect.y + macroHeroRect.height * (0.22 + idx * 0.14),
                macroPcbThickness + 0.35,
              );
              const pMid = toIso(
                slot.x - 6,
                macroHeroRect.y + macroHeroRect.height * (0.22 + idx * 0.14),
                macroPcbThickness + 0.35,
              );
              const pEnd = toIso(
                slot.x + 2,
                slot.y + slot.height * 0.5,
                macroPcbThickness + 0.35,
              );
              return (
                <path
                  key={`trace-${chip.id}`}
                  d={pointsToSvgPath([pStart, pMid, pEnd], false)}
                  fill="none"
                  stroke="#D97706"
                  strokeWidth={1.4}
                  opacity={0.88}
                  pointerEvents="none"
                />
              );
            })}

            {/* Uncovered Hero 3D CAD Hardware Package on Left Stage */}
            <FullFootprintCadPackage
              archetype={archetype}
              visualKind={visualKind}
              theme={theme}
              rect={macroHeroRect}
              zBase={macroPcbThickness}
              label={rawShortLabel}
              specText={primarySpec}
              explodeFactor={explodeFactor}
              xrayMode={xrayMode}
              isHighlighted={isElevated}
              accentColor={baseColor}
            />

            {/* Uncovered Clickable 3D Sub-Module ICs & PLP Tantalum Caps on Right Stage */}
            {previewChildren.slice(0, 5).map((chip, idx) => {
              const slot = macroSubChipSlots[idx];
              if (!slot) return null;
              const isPowerSlot = idx === 4 && pcb.kind === 'emerald-storage';
              const subLift = explodeFactor * (14 + (idx % 2) * 8);
              return (
                <g
                  key={chip.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(chip.id);
                    if (onDrillDown) {
                      onDrillDown(entity.id);
                    }
                  }}
                  style={{ cursor: onDrillDown ? 'zoom-in' : 'pointer' }}
                >
                  <title>{`Inside ${entity.name}: ${chip.label} — click to drill inside`}</title>
                  <CadBox
                    rect={slot}
                    z0={macroPcbThickness + subLift}
                    z1={macroPcbThickness + subLift + (isPowerSlot ? 7.8 : 9.2)}
                    topFill={
                      isPowerSlot
                        ? `url(#${ISO_SHADER_IDS.tantalumTop}) #F59E0B`
                        : subIcTopFill
                    }
                    leftFill={isPowerSlot ? '#D97706' : subIcLeftFill}
                    rightFill={isPowerSlot ? '#B45309' : subIcRightFill}
                    stroke={isPowerSlot ? '#92400E' : subIcStroke}
                    strokeWidth={0.75}
                    xray={xrayMode}
                  />
                  {!xrayMode && (
                    <IsoLidSilkscreen
                      lidRect={slot}
                      z={macroPcbThickness + subLift + (isPowerSlot ? 7.8 : 9.2)}
                      primary={chip.label}
                      textColor={isPowerSlot ? '#451A03' : '#F8FAFC'}
                      pin1Dot={!isPowerSlot}
                    />
                  )}
                </g>
              );
            })}
          </>
        ) : isL2McmModule ? (
          /* ================================================================= */
          /* L2 COMPOUND SUBSYSTEM: Light Ceramic / Dark Slate MCM Interposer  */
          /* ================================================================= */
          <>
            <CadBox
              rect={insetRect(rect, 3)}
              z0={0}
              z1={4.2}
              topFill={
                visualKind === 'software-fw'
                  ? isDark
                    ? 'rgba(14, 116, 144, 0.18)'
                    : 'rgba(224, 242, 254, 0.85)'
                  : isDark
                    ? '#1A2332'
                    : '#F1F5F9'
              }
              leftFill={
                visualKind === 'software-fw'
                  ? isDark
                    ? 'rgba(8, 145, 178, 0.2)'
                    : '#BAE6FD'
                  : isDark
                    ? '#111722'
                    : '#CBD5E1'
              }
              rightFill={
                visualKind === 'software-fw'
                  ? isDark
                    ? 'rgba(14, 116, 144, 0.15)'
                    : '#7DD3FC'
                  : isDark
                    ? '#0A0E16'
                    : '#94A3B8'
              }
              stroke={
                isFocused
                  ? '#FBBF24'
                  : isSelected
                    ? baseColor
                    : isDark
                      ? '#334155'
                      : '#94A8BF'
              }
              strokeWidth={1.1}
              specularColor="#FFFFFF"
              dashed={visualKind === 'software-fw'}
              xray={xrayMode}
            />
            <FullFootprintCadPackage
              archetype={archetype}
              visualKind={visualKind}
              theme={theme}
              rect={l2MainChipRect}
              zBase={4.2}
              label={rawShortLabel}
              specText={primarySpec}
              explodeFactor={explodeFactor}
              xrayMode={xrayMode}
              isHighlighted={isElevated}
              accentColor={baseColor}
            />
            {previewChildren.slice(0, 3).map((chip, idx) => {
              const slot = l2SubChipSlots[idx];
              if (!slot) return null;
              return (
                <g
                  key={chip.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(chip.id);
                  }}
                  onDoubleClick={(e) => {
                    if (onDrillDown) {
                      e.stopPropagation();
                      onDrillDown(chip.childCount > 0 ? chip.id : entity.id);
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <title>{`Inside ${entity.name}: ${chip.label} — click to inspect`}</title>
                  <CadBox
                    rect={slot}
                    z0={4.2}
                    z1={11.8}
                    topFill={
                      visualKind === 'software-fw'
                        ? isDark
                          ? 'rgba(6, 182, 212, 0.24)'
                          : 'rgba(186, 230, 253, 0.88)'
                        : subIcTopFill
                    }
                    leftFill={
                      visualKind === 'software-fw'
                        ? isDark
                          ? 'rgba(8, 145, 178, 0.18)'
                          : '#7DD3FC'
                        : subIcLeftFill
                    }
                    rightFill={
                      visualKind === 'software-fw'
                        ? isDark
                          ? '#083344'
                          : '#38BDF8'
                        : subIcRightFill
                    }
                    stroke={visualKind === 'software-fw' ? '#0284C7' : subIcStroke}
                    dashed={visualKind === 'software-fw'}
                    xray={xrayMode}
                  />
                  {!xrayMode && (
                    <IsoLidSilkscreen
                      lidRect={slot}
                      z={11.8}
                      primary={chip.label}
                      textColor={
                        visualKind === 'software-fw' && !isDark ? '#0C4A6E' : '#F8FAFC'
                      }
                      pin1Dot={visualKind !== 'software-fw'}
                    />
                  )}
                </g>
              );
            })}
          </>
        ) : (
          /* ================================================================= */
          /* L2/L3 FULL-FOOTPRINT 3D CAD HARDWARE PACKAGE MOUNTED ON PCB       */
          /* ================================================================= */
          <FullFootprintCadPackage
            archetype={archetype}
            visualKind={visualKind}
            theme={theme}
            rect={rect}
            zBase={0}
            label={rawShortLabel}
            specText={primarySpec}
            explodeFactor={explodeFactor}
            xrayMode={xrayMode}
            isHighlighted={isElevated}
            accentColor={baseColor}
          />
        )}

        {/* Active / Focused / Mutated PCB Footprint Halo Rings */}
        {(isFocused || isActive || isSelected) && (
          <path
            d={footprintOutlinePath}
            fill="none"
            stroke={isFocused ? '#FBBF24' : baseColor}
            strokeWidth={isFocused ? 2.8 : 2.1}
            strokeLinejoin="round"
            className={isFocused ? 'iso-mutation-ring' : undefined}
            pointerEvents="none"
          />
        )}
        {isMutated && (
          <path
            d={footprintOutlinePath}
            fill="none"
            stroke={mutationColor}
            strokeWidth={2.6}
            strokeLinejoin="round"
            className="iso-mutation-ring"
            pointerEvents="none"
          />
        )}

        {/* ================================================================= */}
        {/* SLEEK FLOATING WHITE `• LABEL` 3D CALLOUT PILL (Counter-Skewed!)  */}
        {/* ================================================================= */}
        {showFloatingCallout && (
          <g
            data-iso-ui="cad-callout-pill"
            transform={`${getCadCounterTransform(calloutAnchor.x, calloutAnchor.y, cadViewPreset)} scale(${calloutFactor.toFixed(3)}) translate(${(-calloutW * 0.5).toFixed(1)}, ${(-calloutH * 0.5).toFixed(1)})`}
          >
            <rect
              x={0}
              y={0}
              width={calloutW}
              height={calloutH}
              rx={calloutH * 0.5}
              fill={
                isFocused
                  ? '#0F172A'
                  : isDark
                    ? 'rgba(15, 23, 42, 0.96)'
                    : '#FFFFFF'
              }
              stroke={
                isFocused
                  ? '#FBBF24'
                  : isSelected || isHovered || isActive
                    ? baseColor
                    : isDark
                      ? '#334155'
                      : '#CBD5E1'
              }
              strokeWidth={isFocused ? 2.0 : isSelected || isHovered ? 1.65 : 1.1}
              style={{
                filter: isFocused
                  ? 'drop-shadow(0 4px 10px rgba(245, 158, 11, 0.5))'
                  : isDark
                    ? 'drop-shadow(0 3px 8px rgba(2, 6, 23, 0.65))'
                    : 'drop-shadow(0 3px 8px rgba(15, 23, 42, 0.12))',
              }}
            />

            {isFocused ? (
              <text
                x={8.5}
                y={calloutH * 0.5 + 3.4}
                textAnchor="middle"
                fill="#FBBF24"
                fontSize={9.5}
                fontWeight={900}
              >
                ⚡
              </text>
            ) : (
              <circle
                cx={8.5}
                cy={calloutH * 0.5}
                r={3.1}
                fill={compareRole ? COMPARE_THEME[compareRole] : kindMeta.calloutDotColor}
              />
            )}

            <text
              x={15.5}
              y={calloutH * 0.5 + 3.3}
              fill={isFocused ? '#FEF08A' : isDark ? '#F8FAFC' : '#0F172A'}
              fontSize={calloutFontPx}
              fontWeight={700}
              letterSpacing="0.03em"
              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            >
              {calloutText}
            </text>

            {canDrill && (
              <g
                transform={`translate(${15.5 + labelTextW + 2}, ${(calloutH * 0.5 - 6.8).toFixed(1)})`}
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
                <title>{`Drill inside ${entity.name} (${totalDescendantCount} components)`}</title>
                <rect
                  x={0}
                  y={0}
                  width={countPillW + zoomIconW - 2}
                  height={13.6}
                  rx={6.8}
                  fill={
                    isFocused
                      ? 'rgba(251, 191, 36, 0.22)'
                      : isDark
                        ? '#1E293B'
                        : '#F1F5F9'
                  }
                />
                <text
                  x={countPillW * 0.5}
                  y={9.6}
                  textAnchor="middle"
                  fill={isFocused ? '#FEF08A' : isDark ? '#CBD5E1' : '#334155'}
                  fontSize={8.0}
                  fontWeight={700}
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  {countText}
                </text>
                <g transform={`translate(${countPillW - 1}, 2.3)`}>
                  <ZoomIn
                    size={9}
                    strokeWidth={2.3}
                    color={isFocused ? '#FBBF24' : isDark ? '#93C5FD' : '#2563EB'}
                  />
                </g>
              </g>
            )}
          </g>
        )}

        {/* Step Sequence Trail Numbers (`1`, `2`...) counter-skewed next to Callout Pill */}
        {stepSequenceNumbers && stepSequenceNumbers.length > 0 && (
          <g
            transform={`${getCadCounterTransform(calloutAnchor.x, calloutAnchor.y, cadViewPreset)} translate(${((calloutW * 0.5 + 10) * calloutFactor).toFixed(1)}, 0) scale(${mutBadgeFactor.toFixed(3)})`}
            pointerEvents="none"
          >
            {stepSequenceNumbers.slice(-3).map((stepNum, idx) => (
              <g key={stepNum} transform={`translate(${(idx * 16).toFixed(1)}, 0)`}>
                <circle
                  cx={0}
                  cy={0}
                  r={7.5}
                  fill={
                    isFocused && idx === stepSequenceNumbers.slice(-3).length - 1
                      ? '#FBBF24'
                      : '#0EA5E9'
                  }
                  stroke="#FFFFFF"
                  strokeWidth={1.3}
                />
                <text
                  x={0}
                  y={2.9}
                  textAnchor="middle"
                  fill={
                    isFocused && idx === stepSequenceNumbers.slice(-3).length - 1
                      ? '#0F172A'
                      : '#FFFFFF'
                  }
                  fontSize={8}
                  fontWeight={800}
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  {stepNum}
                </text>
              </g>
            ))}
          </g>
        )}

        {/* Compact Mutated State Pill counter-skewed below Center when `isMutated` */}
        {isMutated && (
          <g
            data-iso-ui="mutation-badge"
            transform={`${getCadCounterTransform(centerIso.x, centerIso.y + 22, cadViewPreset)} scale(${mutBadgeFactor.toFixed(3)})`}
            pointerEvents="none"
          >
            <rect
              x={-48}
              y={-8}
              width={96}
              height={16}
              rx={8}
              fill={mutationColor}
              stroke="#FFFFFF"
              strokeWidth={1.2}
            />
            <text
              x={0}
              y={3}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize={7.5}
              fontWeight={800}
              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            >
              {kindMeta.mutatedBadge}
            </text>
          </g>
        )}
      </g>
    </g>
  );
};
