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
import {
  computeStackFloorLiftY,
  type IsoLayoutNode,
  type IsoPreviewChild,
} from '../../layout/elkIsoLayout';
import {
  METRIC_CATEGORY_COLORS,
  formatCompactMetricChip,
  type SpecAuthorityBadge,
} from '../../lib/specBadges';
import type {
  ArchitecturalLayerKind,
  Entity,
  EntityMetricItem,
  StateVisualKind,
} from '../../schema/atlas';
import {
  resolveSculptureArchetype,
  type HardwareSculptureArchetype,
} from './IsoHardwareSculpture';
import { resolveBlockCadSprite } from './cadHardwareSprites';
import {
  COMPARE_THEME,
  ISO_COS,
  ISO_SIN,
  LOD_SUBTITLE_MIN_SCALE,
  VERIFIED_MUTATION_COLOR,
  computeFloatingPlaneLiftY,
  extrudeTopFace,
  fromIso,
  getCadCounterTransform,
  getMacroNodeCalloutAnchorIso,
  hexToRgba,
  lodLabelFactor,
  pointsToSvgPath,
  shadeHexColor,
  toIso,
  truncateText,
  type CadViewPresetKind,
  type IsoPoint,
  type Rect2D,
} from './isoMath';
import {
  ISO_SHADER_IDS,
  resolveFloatingGlassMaterial,
  resolvePcbSubstrateMaterial,
  type FloatingGlassMaterial,
} from './isoShaders';

const ICON_REGISTRY: Record<string, LucideIcon> = {
  activity: Activity,
  'alert-triangle': AlertTriangle,
  app: Terminal,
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
  'gpu-slice': LayoutGrid,
  grid: Grid3x3,
  'grid-3x3': Grid3x3,
  'hard-disk': HardDrive,
  'hard-drive': HardDrive,
  hypervisor: Boxes,
  kernel: Layers,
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
  'primary-controller': Microchip,
  radio: Radio,
  router: Router,
  'secondary-controller': Blocks,
  server: Server,
  settings: Settings,
  'share-2': Share2,
  shield: Shield,
  'shield-check': ShieldCheck,
  sliders: Sliders,
  'square-stack': SquareStack,
  'sriov-vf-array': GitBranch,
  table: Table,
  terminal: Terminal,
  thermometer: Thermometer,
  vm: Box,
  workflow: Workflow,
  zap: Zap,
};

export function resolveEntityIcon(iconType: string): LucideIcon {
  const normalized = iconType.trim().toLowerCase().replace(/[\s_]+/g, '-');
  return ICON_REGISTRY[normalized] ?? Box;
}

export type CompareRole = 'flowAOnly' | 'flowBOnly' | 'shared';
export type StackVisualState = 'none' | 'active' | 'bypassed';
export type StackPreviewState = 'none' | 'add' | 'bypass';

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
  | 'software-fw'
  | 'firmware-sw'
  | 'virtual-instance'
  | 'protocol-model'
  | 'logical-model'
  | 'spec-policy';

export type EntityTypeBadgeCode =
  | 'HW'
  | 'MEM'
  | 'SW'
  | 'FW'
  | 'VIRT'
  | 'PROTO'
  | 'LOGICAL'
  | 'SPEC';

export function isNonPhysicalVisualKind(kind: EntityVisualKind): boolean {
  return (
    kind === 'software-fw' ||
    kind === 'firmware-sw' ||
    kind === 'virtual-instance' ||
    kind === 'protocol-model' ||
    kind === 'logical-model' ||
    kind === 'spec-policy'
  );
}

export interface EntityTypeBadgeStyle {
  code: EntityTypeBadgeCode;
  label: string;
  dot: string;
  lightBg: string;
  lightText: string;
  lightBorder: string;
  darkBg: string;
  darkText: string;
  darkBorder: string;
}

export const ENTITY_TYPE_BADGE_STYLES: Record<EntityTypeBadgeCode, EntityTypeBadgeStyle> = {
  HW: {
    code: 'HW',
    label: 'Hardware Chip',
    dot: '#059669',
    lightBg: '#D1FAE5',
    lightText: '#065F46',
    lightBorder: '#6EE7B7',
    darkBg: 'rgba(16, 185, 129, 0.22)',
    darkText: '#6EE7B7',
    darkBorder: 'rgba(52, 211, 153, 0.45)',
  },
  MEM: {
    code: 'MEM',
    label: 'Memory / Media',
    dot: '#D97706',
    lightBg: '#FEF3C7',
    lightText: '#92400E',
    lightBorder: '#FCD34D',
    darkBg: 'rgba(245, 158, 11, 0.22)',
    darkText: '#FDE68A',
    darkBorder: 'rgba(251, 191, 36, 0.45)',
  },
  SW: {
    code: 'SW',
    label: 'Software / Kernel',
    dot: '#0284C7',
    lightBg: '#E0F2FE',
    lightText: '#0369A1',
    lightBorder: '#7DD3FC',
    darkBg: 'rgba(56, 189, 248, 0.22)',
    darkText: '#BAE6FD',
    darkBorder: 'rgba(56, 189, 248, 0.48)',
  },
  FW: {
    code: 'FW',
    label: 'Controller Firmware',
    dot: '#0891B2',
    lightBg: '#CFFAFE',
    lightText: '#155E75',
    lightBorder: '#67E8F9',
    darkBg: 'rgba(6, 182, 212, 0.24)',
    darkText: '#67E8F9',
    darkBorder: 'rgba(34, 211, 238, 0.50)',
  },
  VIRT: {
    code: 'VIRT',
    label: 'Virtual Instance',
    dot: '#7C3AED',
    lightBg: '#EDE9FE',
    lightText: '#5B21B6',
    lightBorder: '#C4B5FD',
    darkBg: 'rgba(167, 139, 250, 0.24)',
    darkText: '#DDD6FE',
    darkBorder: 'rgba(167, 139, 250, 0.48)',
  },
  PROTO: {
    code: 'PROTO',
    label: 'Protocol Layer',
    dot: '#2563EB',
    lightBg: '#DBEAFE',
    lightText: '#1D4ED8',
    lightBorder: '#93C5FD',
    darkBg: 'rgba(59, 130, 246, 0.24)',
    darkText: '#93C5FD',
    darkBorder: 'rgba(96, 165, 250, 0.48)',
  },
  LOGICAL: {
    code: 'LOGICAL',
    label: 'Logical Storage Model',
    dot: '#0D9488',
    lightBg: '#CCFBF1',
    lightText: '#115E59',
    lightBorder: '#5EEAD4',
    darkBg: 'rgba(20, 184, 166, 0.24)',
    darkText: '#5EEAD4',
    darkBorder: 'rgba(45, 212, 191, 0.48)',
  },
  SPEC: {
    code: 'SPEC',
    label: 'Spec / Compliance',
    dot: '#4F46E5',
    lightBg: '#E0E7FF',
    lightText: '#3730A3',
    lightBorder: '#A5B4FC',
    darkBg: 'rgba(99, 102, 241, 0.24)',
    darkText: '#C7D2FE',
    darkBorder: 'rgba(129, 140, 248, 0.50)',
  },
};

export interface EntityVisualKindMeta {
  kind: EntityVisualKind;
  typeBadge: EntityTypeBadgeCode;
  badgeLabel: string;
  compactBadge: string;
  mutatedBadge: string;
  calloutDotColor: string;
}

const VISUAL_KIND_META: Record<EntityVisualKind, EntityVisualKindMeta> = {
  'silicon-hw': {
    kind: 'silicon-hw',
    typeBadge: 'HW',
    badgeLabel: 'SILICON HW',
    compactBadge: 'HW · SILICON',
    mutatedBadge: '✏️ HW UPDATED',
    calloutDotColor: '#059669',
  },
  'memory-buffer': {
    kind: 'memory-buffer',
    typeBadge: 'MEM',
    badgeLabel: 'MEMORY / BUFFER',
    compactBadge: 'MEM · RAM',
    mutatedBadge: '✏️ MEM UPDATED',
    calloutDotColor: '#D97706',
  },
  'flash-media': {
    kind: 'flash-media',
    typeBadge: 'MEM',
    badgeLabel: '3D FLASH MEDIA',
    compactBadge: 'MEM · FLASH',
    mutatedBadge: '✏️ MEDIA UPDATED',
    calloutDotColor: '#D97706',
  },
  'queue-ring': {
    kind: 'queue-ring',
    typeBadge: 'MEM',
    badgeLabel: 'QUEUE / RING',
    compactBadge: 'MEM · QUEUE',
    mutatedBadge: '✏️ QUEUE UPDATED',
    calloutDotColor: '#D97706',
  },
  'register-table': {
    kind: 'register-table',
    typeBadge: 'HW',
    badgeLabel: 'REGISTER / TABLE',
    compactBadge: 'HW · REG',
    mutatedBadge: '✏️ REG UPDATED',
    calloutDotColor: '#059669',
  },
  'phy-connector': {
    kind: 'phy-connector',
    typeBadge: 'HW',
    badgeLabel: 'PHY / CONNECTOR',
    compactBadge: 'HW · PHY',
    mutatedBadge: '✏️ LINK UPDATED',
    calloutDotColor: '#059669',
  },
  'power-plp': {
    kind: 'power-plp',
    typeBadge: 'HW',
    badgeLabel: 'POWER / PLP',
    compactBadge: 'HW · POWER',
    mutatedBadge: '✏️ PLP UPDATED',
    calloutDotColor: '#EA580C',
  },
  'software-fw': {
    kind: 'software-fw',
    typeBadge: 'SW',
    badgeLabel: 'SOFTWARE / KERNEL',
    compactBadge: 'SW · PROCESS',
    mutatedBadge: '✏️ SW UPDATED',
    calloutDotColor: '#0284C7',
  },
  'firmware-sw': {
    kind: 'firmware-sw',
    typeBadge: 'FW',
    badgeLabel: 'CONTROLLER FIRMWARE',
    compactBadge: 'FW · FIRMWARE',
    mutatedBadge: '✏️ FW UPDATED',
    calloutDotColor: '#0891B2',
  },
  'virtual-instance': {
    kind: 'virtual-instance',
    typeBadge: 'VIRT',
    badgeLabel: 'VIRTUAL INSTANCE',
    compactBadge: 'VIRT · TENANT',
    mutatedBadge: '✏️ VIRT UPDATED',
    calloutDotColor: '#7C3AED',
  },
  'protocol-model': {
    kind: 'protocol-model',
    typeBadge: 'PROTO',
    badgeLabel: 'PROTOCOL MODEL',
    compactBadge: 'PROTO · LAYER',
    mutatedBadge: '✏️ PROTO UPDATED',
    calloutDotColor: '#2563EB',
  },
  'logical-model': {
    kind: 'logical-model',
    typeBadge: 'LOGICAL',
    badgeLabel: 'LOGICAL MODEL',
    compactBadge: 'LOGICAL · VIEW',
    mutatedBadge: '✏️ MODEL UPDATED',
    calloutDotColor: '#0D9488',
  },
  'spec-policy': {
    kind: 'spec-policy',
    typeBadge: 'SPEC',
    badgeLabel: 'COMPLIANCE / SPEC',
    compactBadge: 'SPEC · POLICY',
    mutatedBadge: '✏️ SPEC UPDATED',
    calloutDotColor: '#4F46E5',
  },
};

export interface ResolveEntityVisualKindOptions {
  layerKind?: ArchitecturalLayerKind;
  sheetBand?: 'hardware' | 'model-spec';
}

export function resolveEntityVisualKind(
  entity: Pick<Entity, 'visualArchetype' | 'iconType' | 'category' | 'defaultStateVisual'> & {
    layerKind?: ArchitecturalLayerKind;
    physicalAnchorIds?: string[];
  },
  options?: ResolveEntityVisualKindOptions,
): EntityVisualKindMeta {
  const effectiveLayerKind = options?.layerKind ?? entity.layerKind;
  const cat = (entity.category || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  const tokens = [entity.visualArchetype, entity.category, entity.iconType]
    .filter(Boolean)
    .map((s) => s!.trim().toLowerCase().replace(/[\s_]+/g, '-'))
    .join(' ');
  const stateKind = entity.defaultStateVisual?.kind;
  const hasPhysicalAnchors =
    Array.isArray(entity.physicalAnchorIds) && entity.physicalAnchorIds.length > 0;
  const isPhysicalDomain =
    effectiveLayerKind === 'physical-chassis' ||
    effectiveLayerKind === 'physical-interconnect';
  const archetype = resolveSculptureArchetype({
    ...entity,
    layerKind: effectiveLayerKind,
  });

  // 1. Virtual instances, VMs, containers, hypervisors, SR-IOV VF arrays & secondary controllers
  if (
    archetype === 'vm-instance' ||
    archetype === 'container-pod' ||
    archetype === 'hypervisor-slab' ||
    archetype === 'sriov-vf-array' ||
    archetype === 'secondary-controller'
  ) {
    return VISUAL_KIND_META['virtual-instance'];
  }
  if (archetype === 'gpu-partition') {
    const isPhysicalPartitionHw =
      effectiveLayerKind === 'physical-chassis' ||
      (/\b(hardware|silicon|physical|accelerator-core|accelerator-partition)\b/.test(tokens) &&
        !/\b(virt|virtual|tenant|tenancy|vgpu|mxgpu)\b/.test(tokens));
    return isPhysicalPartitionHw
      ? VISUAL_KIND_META['silicon-hw']
      : VISUAL_KIND_META['virtual-instance'];
  }
  if (
    !isPhysicalDomain &&
    !/\b(virtualization-hardware)\b/.test(tokens) &&
    cat !== 'namespace-unit' &&
    /\b(virtualization|virtualization-tier|virtual-machine|guest-vm|guest-kernel|guest-driver|hypervisor|vmm|vhost|virtio|container|container-isolation|cgroup|tenancy|tenant|virtual-function)\b/.test(
      tokens,
    )
  ) {
    return VISUAL_KIND_META['virtual-instance'];
  }

  // 2. Controller Firmware (firmware-engine, background-engine, firmware-unit, or software-plane
  //    mapping-table / state structures realized on controller silicon via physicalAnchorIds)
  if (
    cat === 'firmware-engine' ||
    cat === 'background-engine' ||
    cat === 'firmware-unit' ||
    (effectiveLayerKind === 'software-plane' && cat === 'mapping-table' && hasPhysicalAnchors) ||
    (cat === 'mapping-table' && hasPhysicalAnchors && !isPhysicalDomain)
  ) {
    return VISUAL_KIND_META['firmware-sw'];
  }

  // 3. Host Software / OS Kernel subsystems
  if (
    effectiveLayerKind === 'software-plane' ||
    archetype === 'app-process' ||
    archetype === 'kernel-subsystem' ||
    archetype === 'software-stack' ||
    /^(?:software-|kernel-|userspace-)/.test(cat) ||
    (!isPhysicalDomain &&
      /\b(software|software-tier|kernel|kernel-tier|driver|file-code|userspace|application)\b/.test(
        tokens,
      ))
  ) {
    return VISUAL_KIND_META['software-fw'];
  }

  // 4. Compliance / Spec / OOB Policy plane
  if (
    effectiveLayerKind === 'compliance-plane' ||
    (!isPhysicalDomain &&
      /^(?:profile-root|security-root|telemetry-|log-subsystem|log-page|counter-bank|fault-injector|hardware-control|management-endpoint|management-store|management-buffer|transport-engine|security-processor|session-engine|security-provider|attestation-engine|policy-engine)/.test(
        cat,
      ))
  ) {
    return VISUAL_KIND_META['spec-policy'];
  }

  // 5. Logical Storage Model plane (Domains, Endurance Groups, NVM Sets, Namespaces, FDP)
  if (
    effectiveLayerKind === 'logical-plane' ||
    (!isPhysicalDomain &&
      /^(?:storage-root|storage-domain|storage-group|namespace-unit|placement-|command-extension|integrity-engine|coordination-engine)/.test(
        cat,
      ))
  ) {
    return VISUAL_KIND_META['logical-model'];
  }

  // 6. Protocol plane (NVMe Subsystems, Controllers, SQ/CQ, Doorbells, BAR0, CMB/PMR)
  if (
    effectiveLayerKind === 'protocol-plane' ||
    (!isPhysicalDomain &&
      /^(?:subsystem-root|protocol-controller|arbitration-engine|queue-structure|queue-optimization|event-mechanism|admin-command|resource-pool|storage-region|memory-region)/.test(
        cat,
      ))
  ) {
    return VISUAL_KIND_META['protocol-model'];
  }

  // Guard: Band B model-spec nodes without explicit layerKind never fall through to HW
  if (options?.sheetBand === 'model-spec') {
    return VISUAL_KIND_META['spec-policy'];
  }

  // 7. Physical Hardware / Memory / Flash / PHY / Power (ONLY when truly physical!)
  if (
    archetype === 'dram-dimm' ||
    cat === 'sram-buffer' ||
    cat === 'cache-hierarchy' ||
    cat === 'accelerator-memory' ||
    (cat === 'memory-hardware' && archetype !== 'register-bank') ||
    (!/\bmemory-controller\b/.test(tokens) &&
      archetype !== 'register-bank' &&
      /\b(dram|dimm|sram|hbm|buffer|cache)\b/.test(tokens))
  ) {
    return VISUAL_KIND_META['memory-buffer'];
  }
  if (archetype === 'nand-3d-stack' || entity.visualArchetype === 'hbf-cube') {
    return VISUAL_KIND_META['flash-media'];
  }
  if (archetype === 'capacitor-pmic' || cat === 'power-hardware') {
    return VISUAL_KIND_META['power-plp'];
  }
  if (archetype === 'connector-phy') {
    return VISUAL_KIND_META['phy-connector'];
  }
  if (
    archetype === 'cpu-socket' ||
    archetype === 'gpu-accelerator' ||
    archetype === 'root-complex' ||
    archetype === 'switch-fabric' ||
    archetype === 'controller-asic' ||
    archetype === 'bmc-module' ||
    archetype === 'security-hsm'
  ) {
    return VISUAL_KIND_META['silicon-hw'];
  }
  if (
    archetype === 'queue-ring' ||
    stateKind === 'RingBuffer' ||
    /\b(queue|ring|list-ordered)\b/.test(tokens)
  ) {
    return VISUAL_KIND_META['queue-ring'];
  }
  if (
    archetype === 'register-bank' ||
    stateKind === 'BitfieldStrip' ||
    stateKind === 'MappingTable' ||
    /\b(register|mapping-table|counter-bank|interrupt-table|binary|table)\b/.test(tokens)
  ) {
    return VISUAL_KIND_META['register-table'];
  }
  return VISUAL_KIND_META['silicon-hw'];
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

/**
 * 4 crisp vertical dashed projection posts anchoring a floating non-physical glass plate
 * (Firmware / Software / Protocol / Logical / Spec) onto its underlying footprint deck.
 */
const FloatingAnchorPosts: React.FC<{
  rect: Rect2D;
  zFrom: number;
  zTo: number;
  color: string;
}> = ({ rect, zFrom, zTo, color }) => {
  const padX = Math.min(8, rect.width * 0.14);
  const padY = Math.min(8, rect.height * 0.14);
  const corners: Array<[number, number]> = [
    [rect.x + padX, rect.y + padY],
    [rect.x + rect.width - padX, rect.y + padY],
    [rect.x + rect.width - padX, rect.y + rect.height - padY],
    [rect.x + padX, rect.y + rect.height - padY],
  ];
  return (
    <g pointerEvents="none" data-iso-ui="non-physical-anchor-posts">
      {corners.map(([cx, cy], idx) => {
        const p0 = toIso(cx, cy, zFrom);
        const p1 = toIso(cx, cy, zTo);
        return (
          <React.Fragment key={idx}>
            <line
              x1={p0.x}
              y1={p0.y}
              x2={p1.x}
              y2={p1.y}
              stroke={color}
              strokeWidth={0.95}
              strokeDasharray="2.5 2"
              opacity={0.78}
            />
            <circle cx={p0.x} cy={p0.y} r={1.35} fill={color} opacity={0.72} />
          </React.Fragment>
        );
      })}
    </g>
  );
};

/* ------------------------------------------------------------------------- */
/* Full-Footprint 3D CAD Hardware Package Renderer (Uncovered & Theme-Aware) */
/* ------------------------------------------------------------------------- */

interface SiliconDieFloorplanOverlayProps {
  rect: Rect2D;
  z: number;
  patternId: string;
  theme: 'light' | 'dark';
  showPerimeterPins?: boolean;
  showCopperRdl?: boolean;
  pinZ?: number;
}

/**
 * Authentic L3 Silicon Die-Floorplan detail overlay for drilled L2/L3 chips:
 * micro-lithography pattern fill (reticle / SRAM bitcell / copper RDL),
 * brushed metallic corner bond-pads, subtle copper redistribution lines, and
 * 4-edge metallic pin leads where interconnect wires terminate.
 */
const SiliconDieFloorplanOverlay: React.FC<SiliconDieFloorplanOverlayProps> = ({
  rect,
  z,
  patternId,
  theme,
  showPerimeterPins = true,
  showCopperRdl = true,
  pinZ = 0.8,
}) => {
  const isDark = theme === 'dark';
  const topFacePath = pointsToSvgPath(extrudeTopFace(rect, z + 0.12), true);
  const innerRdlRect = insetRect(
    rect,
    Math.max(2.5, rect.width * 0.08),
    Math.max(2.5, rect.height * 0.08),
  );
  const innerRdlPath = pointsToSvgPath(extrudeTopFace(innerRdlRect, z + 0.16), true);

  const padW = Math.max(3.2, Math.min(8.5, rect.width * 0.075));
  const padH = Math.max(3.2, Math.min(8.5, rect.height * 0.075));
  const padInsetX = Math.max(2.2, rect.width * 0.045);
  const padInsetY = Math.max(2.2, rect.height * 0.045);

  const cornerPads: Rect2D[] = [
    { x: rect.x + padInsetX, y: rect.y + padInsetY, width: padW, height: padH },
    {
      x: rect.x + rect.width - padInsetX - padW,
      y: rect.y + padInsetY,
      width: padW,
      height: padH,
    },
    {
      x: rect.x + rect.width - padInsetX - padW,
      y: rect.y + rect.height - padInsetY - padH,
      width: padW,
      height: padH,
    },
    {
      x: rect.x + padInsetX,
      y: rect.y + rect.height - padInsetY - padH,
      width: padW,
      height: padH,
    },
  ];

  // Subtle horizontal/vertical copper RDL bus bars across the die street
  const rdlMidH1 = toIso(innerRdlRect.x, innerRdlRect.y + innerRdlRect.height * 0.34, z + 0.18);
  const rdlMidH2 = toIso(
    innerRdlRect.x + innerRdlRect.width,
    innerRdlRect.y + innerRdlRect.height * 0.34,
    z + 0.18,
  );
  const rdlMidV1 = toIso(innerRdlRect.x + innerRdlRect.width * 0.66, innerRdlRect.y, z + 0.18);
  const rdlMidV2 = toIso(
    innerRdlRect.x + innerRdlRect.width * 0.66,
    innerRdlRect.y + innerRdlRect.height,
    z + 0.18,
  );

  const pinFracs = [0.22, 0.38, 0.54, 0.7, 0.84];

  return (
    <g pointerEvents="none" data-iso-ui="silicon-die-floorplan">
      {/* Subtle Lithography / SRAM Bitcell / RDL SVG Pattern */}
      <path d={topFacePath} fill={`url(#${patternId})`} opacity={isDark ? 0.92 : 0.85} />

      {/* Subtle Copper Redistribution Layer (RDL) Perimeter & Street Lines */}
      {showCopperRdl && (
        <>
          <path
            d={innerRdlPath}
            fill="none"
            stroke={isDark ? 'rgba(245, 158, 11, 0.42)' : 'rgba(217, 119, 6, 0.45)'}
            strokeWidth={0.75}
            strokeDasharray="3 2"
          />
          <line
            x1={rdlMidH1.x}
            y1={rdlMidH1.y}
            x2={rdlMidH2.x}
            y2={rdlMidH2.y}
            stroke={isDark ? 'rgba(251, 191, 36, 0.28)' : 'rgba(217, 119, 6, 0.3)'}
            strokeWidth={0.65}
          />
          <line
            x1={rdlMidV1.x}
            y1={rdlMidV1.y}
            x2={rdlMidV2.x}
            y2={rdlMidV2.y}
            stroke={isDark ? 'rgba(251, 191, 36, 0.24)' : 'rgba(217, 119, 6, 0.26)'}
            strokeWidth={0.65}
          />
        </>
      )}

      {/* 4 Brushed Metallic Corner Bond-Pads + Micro Wire-Bond Leads */}
      {cornerPads.map((pad, idx) => {
        const padCenter = toIso(pad.x + pad.width * 0.5, pad.y + pad.height * 0.5, z + 0.24);
        const outerCorner = toIso(
          idx === 0 || idx === 3 ? rect.x + 0.8 : rect.x + rect.width - 0.8,
          idx === 0 || idx === 1 ? rect.y + 0.8 : rect.y + rect.height - 0.8,
          z + 0.2,
        );
        return (
          <React.Fragment key={`bond-pad-${idx}`}>
            <line
              x1={padCenter.x}
              y1={padCenter.y}
              x2={outerCorner.x}
              y2={outerCorner.y}
              stroke="#F59E0B"
              strokeWidth={0.7}
              opacity={0.72}
            />
            <path
              d={pointsToSvgPath(extrudeTopFace(pad, z + 0.22), true)}
              fill={`url(#${ISO_SHADER_IDS.nickelTop}) #E2E8F0`}
              stroke={isDark ? '#94A3B8' : '#64748B'}
              strokeWidth={0.5}
            />
            <circle cx={padCenter.x} cy={padCenter.y} r={0.9} fill="#F59E0B" />
          </React.Fragment>
        );
      })}

      {/* Crisp 4-Edge Metallic Pin Leads Where Interconnect Wires Attach */}
      {showPerimeterPins &&
        pinFracs.map((frac, idx) => {
          const pSouth = toIso(rect.x + rect.width * frac, rect.y + rect.height + 2.4, pinZ);
          const pEast = toIso(rect.x + rect.width + 2.4, rect.y + rect.height * frac, pinZ);
          const pNorth = toIso(rect.x + rect.width * frac, rect.y - 1.8, pinZ);
          const pWest = toIso(rect.x - 1.8, rect.y + rect.height * frac, pinZ);
          return (
            <React.Fragment key={`pin-lead-${idx}`}>
              <ellipse
                cx={pSouth.x}
                cy={pSouth.y}
                rx={1.75}
                ry={1.0}
                fill="#E2E8F0"
                stroke="#64748B"
                strokeWidth={0.35}
              />
              <ellipse
                cx={pEast.x}
                cy={pEast.y}
                rx={1.75}
                ry={1.0}
                fill="#CBD5E1"
                stroke="#64748B"
                strokeWidth={0.35}
              />
              <ellipse
                cx={pNorth.x}
                cy={pNorth.y}
                rx={1.45}
                ry={0.85}
                fill="#CBD5E1"
                stroke="#64748B"
                strokeWidth={0.3}
                opacity={0.85}
              />
              <ellipse
                cx={pWest.x}
                cy={pWest.y}
                rx={1.45}
                ry={0.85}
                fill="#E2E8F0"
                stroke="#64748B"
                strokeWidth={0.3}
                opacity={0.85}
              />
            </React.Fragment>
          );
        })}
    </g>
  );
};

interface FullFootprintCadPackageProps {
  archetype: HardwareSculptureArchetype;
  visualKind: EntityVisualKind;
  stateVisualKind?: StateVisualKind;
  isStackedCube?: boolean;
  /** True when rendered at drilled L2/L3 silicon detail level (!isMacroAssembly). */
  isSiliconDetailLevel?: boolean;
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
  stateVisualKind,
  isStackedCube = false,
  isSiliconDetailLevel = false,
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

  const virtGlassTop = `url(#${ISO_SHADER_IDS.virtGlassTop}) ${isDark ? 'rgba(139, 92, 246, 0.38)' : 'rgba(221, 214, 254, 0.85)'}`;
  const virtGlassLeft = `url(#${ISO_SHADER_IDS.virtGlassLeft}) ${isDark ? 'rgba(109, 40, 217, 0.54)' : '#A78BFA'}`;
  const virtGlassRight = `url(#${ISO_SHADER_IDS.virtGlassRight}) ${isDark ? 'rgba(76, 29, 149, 0.62)' : '#7C3AED'}`;
  const containerTealTop = `url(#${ISO_SHADER_IDS.containerTealTop}) #14B8A6`;
  const containerTealLeft = `url(#${ISO_SHADER_IDS.containerTealLeft}) #0D9488`;
  const containerTealRight = `url(#${ISO_SHADER_IDS.containerTealRight}) #0F766E`;
  const appGlassTop = `url(#${ISO_SHADER_IDS.appGlassTop}) ${isDark ? 'rgba(56, 189, 248, 0.34)' : 'rgba(224, 242, 254, 0.94)'}`;
  const appGlassLeft = `url(#${ISO_SHADER_IDS.appGlassLeft}) ${isDark ? 'rgba(2, 132, 199, 0.48)' : '#7DD3FC'}`;
  const appGlassRight = `url(#${ISO_SHADER_IDS.appGlassRight}) ${isDark ? 'rgba(3, 105, 161, 0.56)' : '#38BDF8'}`;
  const kernelTealTop = `url(#${ISO_SHADER_IDS.kernelTealTop}) ${isDark ? 'rgba(34, 211, 238, 0.34)' : 'rgba(207, 250, 254, 0.94)'}`;
  const kernelTealLeft = `url(#${ISO_SHADER_IDS.kernelTealLeft}) ${isDark ? 'rgba(8, 145, 178, 0.48)' : '#67E8F9'}`;
  const kernelTealRight = `url(#${ISO_SHADER_IDS.kernelTealRight}) ${isDark ? 'rgba(14, 116, 144, 0.56)' : '#22D3EE'}`;

  const lidLift = explodeFactor * 32;
  const showInternalDie = xrayMode || explodeFactor > 0.04;

  // Soft studio contact shadow around component base (light subtle tint in Light mode!)
  const aoShadowPath = pointsToSvgPath(
    extrudeTopFace(insetRect(rect, -2), Math.max(0, zBase - 0.25)),
    true,
  );
  const aoShadowFill = isDark ? 'rgba(2, 6, 23, 0.42)' : 'rgba(15, 23, 42, 0.11)';

  /* 0A. VM INSTANCE: Frosted Violet Glass Chassis + Mini Guest-OS Stack + vCPU Chiplets */
  if (archetype === 'vm-instance') {
    const outerR = insetRect(rect, rect.width * 0.05, rect.height * 0.06);
    const guestOsR = subRectFrac(outerR, 0.08, 0.12, 0.46, 0.48);
    const vmemR = subRectFrac(outerR, 0.08, 0.67, 0.44, 0.22);
    const vcpu1R = subRectFrac(outerR, 0.6, 0.14, 0.31, 0.32);
    const vcpu2R = subRectFrac(outerR, 0.6, 0.54, 0.31, 0.32);
    const canopyLift = explodeFactor * 22;

    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        {/* Virtual hardware baseboard */}
        <CadBox
          rect={outerR}
          z0={zBase}
          z1={zBase + 2.8}
          topFill={isDark ? '#2E1065' : '#EDE9FE'}
          leftFill={virtGlassLeft}
          rightFill={virtGlassRight}
          stroke={isHighlighted ? '#A78BFA' : '#7C3AED'}
          strokeWidth={1.0}
          dashed={true}
        />
        {/* Mini Guest-OS 2-layer floating stack inside VM */}
        {[0, 1].map((t) => (
          <CadBox
            key={t}
            rect={insetRect(guestOsR, t * 2)}
            z0={zBase + 3.4 + t * 4.4}
            z1={zBase + 5.6 + t * 4.4}
            topFill={t === 1 ? appGlassTop : kernelTealTop}
            leftFill={appGlassLeft}
            rightFill={appGlassRight}
            stroke="#38BDF8"
            strokeWidth={0.75}
            dashed={true}
          />
        ))}
        {/* Virtual guest memory strip */}
        <CadBox
          rect={vmemR}
          z0={zBase + 2.8}
          z1={zBase + 6.4}
          topFill={tantalumTop}
          leftFill="#D97706"
          rightFill="#B45309"
          stroke="#FDE68A"
          strokeWidth={0.55}
        />
        {/* Dual Brushed-Nickel vCPU Chiplets */}
        {[vcpu1R, vcpu2R].map((vr, vIdx) => (
          <React.Fragment key={vIdx}>
            <CadBox
              rect={vr}
              z0={zBase + 2.8}
              z1={zBase + 8.6}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={nickelRight}
              stroke="#7C3AED"
              strokeWidth={0.75}
              specularColor="#FFFFFF"
            />
            {!xrayMode && (
              <IsoLidSilkscreen
                lidRect={vr}
                z={zBase + 8.6}
                primary={`vCPU${vIdx}`}
                textColor="#3B0764"
              />
            )}
          </React.Fragment>
        ))}
        {canopyLift > 2 && (
          <ExplodeGuideLines rect={outerR} zFrom={zBase + 2.8} zTo={zBase + 13.5 + canopyLift} />
        )}
        {/* Frosted Translucent Glass VM Canopy Box */}
        <CadBox
          rect={outerR}
          z0={zBase + 2.8 + canopyLift}
          z1={zBase + 14.5 + canopyLift}
          topFill={virtGlassTop}
          leftFill={virtGlassLeft}
          rightFill={virtGlassRight}
          stroke={isHighlighted ? '#DDD6FE' : '#8B5CF6'}
          strokeWidth={1.15}
          opacity={xrayMode ? 0.24 : 0.42}
          specularColor="#FFFFFF"
          dashed={true}
        />
        <path
          d={pointsToSvgPath(extrudeTopFace(outerR, zBase + 14.6 + canopyLift), true)}
          fill={`url(#${ISO_SHADER_IDS.glassSpecularSheen})`}
          pointerEvents="none"
        />
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={insetRect(outerR, 4)}
            z={zBase + 14.8 + canopyLift}
            primary={label}
            secondary={specText}
            textColor={isDark ? '#F5F3FF' : '#3B0764'}
            subColor={isDark ? '#DDD6FE' : '#5B21B6'}
          />
        )}
      </g>
    );
  }

  /* 0B. CONTAINER POD: Stacked Corrugated Shipping-Container Boxes + Namespace Isolation Ring */
  if (archetype === 'container-pod') {
    const padR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    const ringCenter = toIso(padR.x + padR.width * 0.5, padR.y + padR.height * 0.5, zBase + 1.0);
    const ringRx = (padR.width + padR.height) * 0.38;
    const ringRy = ringRx * 0.57;
    const boxLeftR = subRectFrac(padR, 0.1, 0.14, 0.37, 0.72);
    const boxRightR = subRectFrac(padR, 0.53, 0.14, 0.37, 0.72);
    const boxTopR = subRectFrac(padR, 0.2, 0.22, 0.6, 0.54);
    const topLift = explodeFactor * 18;

    return (
      <g>
        {/* Linux Namespace / cgroup v2 Dashed Isolation Ring */}
        <ellipse
          cx={ringCenter.x}
          cy={ringCenter.y}
          rx={ringRx}
          ry={ringRy}
          fill={isDark ? 'rgba(139, 92, 246, 0.12)' : 'rgba(139, 92, 246, 0.08)'}
          stroke={isHighlighted ? '#A78BFA' : '#7C3AED'}
          strokeWidth={1.65}
          strokeDasharray="5 3.5"
        />
        {[0, 90, 180, 270].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <circle
              key={deg}
              cx={ringCenter.x + Math.cos(rad) * ringRx}
              cy={ringCenter.y + Math.sin(rad) * ringRy}
              r={2.5}
              fill="#8B5CF6"
              stroke="#FFFFFF"
              strokeWidth={0.85}
            />
          );
        })}

        {/* Lower Left Corrugated Shipping Container (Teal) */}
        <CadBox
          rect={boxLeftR}
          z0={zBase + 1.4}
          z1={zBase + 10.6}
          topFill={containerTealTop}
          leftFill={containerTealLeft}
          rightFill={containerTealRight}
          stroke="#134E4A"
          strokeWidth={0.8}
          xray={xrayMode}
        />
        {/* Lower Right Corrugated Shipping Container (Sky) */}
        <CadBox
          rect={boxRightR}
          z0={zBase + 1.4}
          z1={zBase + 10.6}
          topFill={isDark ? '#38BDF8' : '#0EA5E9'}
          leftFill="#0284C7"
          rightFill="#0369A1"
          stroke="#0C4A6E"
          strokeWidth={0.8}
          xray={xrayMode}
        />
        {topLift > 2 && (
          <ExplodeGuideLines rect={boxTopR} zFrom={zBase + 10.6} zTo={zBase + 10.6 + topLift} />
        )}
        {/* Top Stacked Offset Container Box (Violet) */}
        <CadBox
          rect={boxTopR}
          z0={zBase + 10.6 + topLift}
          z1={zBase + 18.8 + topLift}
          topFill={isDark ? '#8B5CF6' : '#A78BFA'}
          leftFill="#7C3AED"
          rightFill="#5B21B6"
          stroke={isHighlighted ? '#FFFFFF' : '#DDD6FE'}
          strokeWidth={0.95}
          specularColor="#FFFFFF"
          xray={xrayMode}
        />
        {/* Shipping-container corrugation ribs on top face */}
        {!xrayMode &&
          [0.18, 0.34, 0.5, 0.66, 0.82].map((uf, idx) => {
            const p0 = toIso(
              boxTopR.x + boxTopR.width * uf,
              boxTopR.y + 2,
              zBase + 18.95 + topLift,
            );
            const p1 = toIso(
              boxTopR.x + boxTopR.width * uf,
              boxTopR.y + boxTopR.height - 2,
              zBase + 18.95 + topLift,
            );
            return (
              <line
                key={idx}
                x1={p0.x}
                y1={p0.y}
                x2={p1.x}
                y2={p1.y}
                stroke="rgba(255, 255, 255, 0.38)"
                strokeWidth={0.85}
              />
            );
          })}
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={boxTopR}
            z={zBase + 19.0 + topLift}
            primary={label}
            textColor="#FFFFFF"
          />
        )}
      </g>
    );
  }

  /* 0C. HYPERVISOR SLAB: Ring-(-1) Arbiter Slab + Parallel VM-Exit Rails + EPT Bridge */
  if (archetype === 'hypervisor-slab') {
    const slabR = insetRect(rect, rect.width * 0.05, rect.height * 0.07);
    const railBackR = subRectFrac(slabR, 0.06, 0.14, 0.88, 0.15);
    const railFrontR = subRectFrac(slabR, 0.06, 0.71, 0.88, 0.15);
    const bridgeR = subRectFrac(slabR, 0.3, 0.08, 0.4, 0.84);
    const bridgeLift = explodeFactor * 16;

    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        {/* Base Hypervisor / VMM Slab */}
        <CadBox
          rect={slabR}
          z0={zBase}
          z1={zBase + 5.8}
          topFill={isDark ? '#2E1065' : '#EDE9FE'}
          leftFill={isDark ? '#3B0764' : '#C4B5FD'}
          rightFill={isDark ? '#1E1B4B' : '#A78BFA'}
          stroke={isHighlighted ? '#A78BFA' : '#7C3AED'}
          strokeWidth={1.1}
          xray={xrayMode}
        />
        {/* Parallel Metallic VM-Exit Guide Rails */}
        {[railBackR, railFrontR].map((railR, rIdx) => (
          <React.Fragment key={rIdx}>
            <CadBox
              rect={railR}
              z0={zBase + 5.8}
              z1={zBase + 10.4}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={nickelRight}
              stroke="#6D28D9"
              strokeWidth={0.75}
              specularColor="#FFFFFF"
              xray={xrayMode}
            />
            {/* Amber VM-Exit / VM-Entry Trap Gates */}
            {[0.12, 0.8].map((uf, gIdx) => (
              <CadBox
                key={gIdx}
                rect={subRectFrac(railR, uf, 0.12, 0.09, 0.76)}
                z0={zBase + 10.4}
                z1={zBase + 13.0}
                topFill={goldTop}
                leftFill={goldLeft}
                rightFill={goldRight}
                stroke="#B45309"
                strokeWidth={0.5}
              />
            ))}
          </React.Fragment>
        ))}
        {/* Elevated Central EPT / VMCS Arbiter Bridge */}
        <CadBox
          rect={bridgeR}
          z0={zBase + 8.6 + bridgeLift}
          z1={zBase + 14.4 + bridgeLift}
          topFill={virtGlassTop}
          leftFill="#7C3AED"
          rightFill="#4C1D95"
          stroke={isHighlighted ? '#FFFFFF' : '#DDD6FE'}
          strokeWidth={1.0}
          specularColor="#FFFFFF"
          xray={xrayMode}
        />
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={bridgeR}
            z={zBase + 14.5 + bridgeLift}
            primary={label}
            secondary={specText}
            textColor={isDark ? '#F5F3FF' : '#2E1065'}
            subColor={isDark ? '#DDD6FE' : '#5B21B6'}
          />
        )}
      </g>
    );
  }

  /* 0D. GPU PARTITION: CoWoS Interposer + HBM + Visible MIG / VF Grid of Slice Tiles */
  if (archetype === 'gpu-partition') {
    const subR = insetRect(rect, rect.width * 0.04, rect.height * 0.05);
    const slicePalette = [
      { top: '#38BDF8', left: '#0284C7', right: '#0369A1' },
      { top: '#A78BFA', left: '#7C3AED', right: '#5B21B6' },
      { top: '#34D399', left: '#059669', right: '#047857' },
      { top: '#60A5FA', left: '#2563EB', right: '#1D4ED8' },
      { top: '#C084FC', left: '#9333EA', right: '#6B21A8' },
      { top: '#2DD4BF', left: '#0D9488', right: '#0F766E' },
    ];
    const sliceLift = explodeFactor * 16;

    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        {/* CoWoS Substrate */}
        <CadBox
          rect={subR}
          z0={zBase}
          z1={zBase + 4.4}
          topFill={pcbGreenTop}
          leftFill={pcbGreenLeft}
          rightFill={pcbGreenRight}
          stroke={isHighlighted ? accentColor : '#1E6B4B'}
          xray={xrayMode}
        />
        {/* Flanking Partitioned HBM Stacks */}
        {[0.14, 0.56].map((vf, idx) => (
          <React.Fragment key={idx}>
            <CadBox
              rect={subRectFrac(subR, 0.06, vf, 0.13, 0.3)}
              z0={zBase + 4.4}
              z1={zBase + 11.4}
              topFill={icTop}
              leftFill={icLeft}
              rightFill={icRight}
              stroke="#38BDF8"
              strokeWidth={0.65}
            />
            <CadBox
              rect={subRectFrac(subR, 0.81, vf, 0.13, 0.3)}
              z0={zBase + 4.4}
              z1={zBase + 11.4}
              topFill={icTop}
              leftFill={icLeft}
              rightFill={icRight}
              stroke="#A78BFA"
              strokeWidth={0.65}
            />
          </React.Fragment>
        ))}
        {/* Dark silicon interposer bed beneath GPU slices */}
        <CadBox
          rect={subRectFrac(subR, 0.22, 0.09, 0.56, 0.82)}
          z0={zBase + 4.4}
          z1={zBase + 6.4}
          topFill={isDark ? '#0F172A' : '#334155'}
          leftFill="#1E293B"
          rightFill="#0F172A"
          stroke="#475569"
          strokeWidth={0.6}
        />
        {/* 2x3 Visible Grid of Isolated MIG / VF GPU Partition Slice Tiles */}
        {[0, 1, 2].map((rIdx) =>
          [0, 1].map((cIdx) => {
            const sIdx = rIdx * 2 + cIdx;
            const col = slicePalette[sIdx % slicePalette.length];
            const tileR = subRectFrac(
              subR,
              0.24 + cIdx * 0.27,
              0.12 + rIdx * 0.26,
              0.24,
              0.22,
            );
            return (
              <CadBox
                key={`gpu-slice-${sIdx}`}
                rect={tileR}
                z0={zBase + 6.6 + sliceLift}
                z1={zBase + 13.8 + sliceLift}
                topFill={col.top}
                leftFill={col.left}
                rightFill={col.right}
                stroke="#FFFFFF"
                strokeWidth={0.75}
                specularColor="#FFFFFF"
                xray={xrayMode}
              />
            );
          }),
        )}
      </g>
    );
  }

  /* 0E. SR-IOV VF ARRAY: Physical Function (PF0) Main Block + Row of Protruding VF Tabs */
  if (archetype === 'sriov-vf-array') {
    const subR = insetRect(rect, rect.width * 0.05, rect.height * 0.06);
    const pfR = subRectFrac(subR, 0.06, 0.1, 0.44, 0.8);
    const vfRows = [0.08, 0.3, 0.52, 0.74];

    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        <CadBox
          rect={subR}
          z0={zBase}
          z1={zBase + 3.8}
          topFill={pcbGreenTop}
          leftFill={pcbGreenLeft}
          rightFill={pcbGreenRight}
          stroke={isHighlighted ? '#8B5CF6' : '#1E6B4B'}
          xray={xrayMode}
        />
        {/* Physical Function (PF0) Main Silicon Block */}
        <CadBox
          rect={pfR}
          z0={zBase + 3.8}
          z1={zBase + 13.8}
          topFill={nickelTop}
          leftFill={nickelLeft}
          rightFill={nickelRight}
          stroke="#0284C7"
          strokeWidth={1.0}
          specularColor="#FFFFFF"
          xray={xrayMode}
        />
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={pfR}
            z={zBase + 13.9}
            primary="PF0"
            secondary={label}
            textColor="#0F172A"
            pin1Triangle={true}
          />
        )}
        {/* Copper Bridge Traces + Row of 4 Virtual Function (VF) Tabs */}
        {vfRows.map((vf, idx) => {
          const tabR = subRectFrac(subR, 0.6, vf, 0.35, 0.17);
          const p0 = toIso(
            pfR.x + pfR.width,
            tabR.y + tabR.height * 0.5,
            zBase + 4.1,
          );
          const p1 = toIso(tabR.x, tabR.y + tabR.height * 0.5, zBase + 4.1);
          return (
            <React.Fragment key={idx}>
              <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#F59E0B" strokeWidth={1.5} />
              <CadBox
                rect={tabR}
                z0={zBase + 3.8}
                z1={zBase + 10.6}
                topFill={idx % 2 === 0 ? '#A78BFA' : '#8B5CF6'}
                leftFill="#6D28D9"
                rightFill="#4C1D95"
                stroke="#EDE9FE"
                strokeWidth={0.7}
                xray={xrayMode}
              />
              {!xrayMode && (
                <IsoLidSilkscreen
                  lidRect={tabR}
                  z={zBase + 10.7}
                  primary={`VF${idx + 1}`}
                  textColor="#FFFFFF"
                />
              )}
            </React.Fragment>
          );
        })}
      </g>
    );
  }

  /* 0F. SECONDARY CONTROLLER: Primary NVMe Ctrl Anchor + Hanging Secondary Controller Tiles */
  if (archetype === 'secondary-controller') {
    const subR = insetRect(rect, rect.width * 0.05, rect.height * 0.06);
    const primR = subRectFrac(subR, 0.06, 0.09, 0.44, 0.52);
    const secCols = [0.08, 0.39, 0.7];

    return (
      <g>
        <path d={aoShadowPath} fill={aoShadowFill} />
        <CadBox
          rect={subR}
          z0={zBase}
          z1={zBase + 3.4}
          topFill={isDark ? '#1E2533' : '#DCE6F2'}
          leftFill={isDark ? '#131823' : '#B2C3D8'}
          rightFill={isDark ? '#0C1018' : '#8CA2BD'}
          stroke={isHighlighted ? '#8B5CF6' : '#64748B'}
          xray={xrayMode}
        />
        {/* Primary Controller Anchor ASIC */}
        <CadBox
          rect={primR}
          z0={zBase + 3.4}
          z1={zBase + 12.6}
          topFill={nickelTop}
          leftFill={nickelLeft}
          rightFill={nickelRight}
          stroke="#F59E0B"
          strokeWidth={0.95}
          specularColor="#FFFFFF"
          xray={xrayMode}
        />
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={primR}
            z={zBase + 12.7}
            primary="PRIMARY"
            textColor="#0F172A"
            pin1Dot={true}
          />
        )}
        {/* 3 Hanging Secondary Controller Tiles linked via VQ/VI Resource Traces */}
        {secCols.map((uf, idx) => {
          const tileR = subRectFrac(subR, uf, 0.66, 0.24, 0.26);
          const p0 = toIso(
            primR.x + primR.width * (0.25 + idx * 0.25),
            primR.y + primR.height,
            zBase + 3.7,
          );
          const p1 = toIso(tileR.x + tileR.width * 0.5, tileR.y, zBase + 3.7);
          const ledPt = toIso(
            tileR.x + tileR.width * 0.78,
            tileR.y + tileR.height * 0.24,
            zBase + 10.1,
          );
          return (
            <React.Fragment key={idx}>
              <line
                x1={p0.x}
                y1={p0.y}
                x2={p1.x}
                y2={p1.y}
                stroke={idx < 2 ? '#38BDF8' : '#F59E0B'}
                strokeWidth={1.45}
              />
              <CadBox
                rect={tileR}
                z0={zBase + 3.4}
                z1={zBase + 9.8}
                topFill={idx < 2 ? '#A78BFA' : isDark ? '#475569' : '#CBD5E1'}
                leftFill={idx < 2 ? '#6D28D9' : '#334155'}
                rightFill={idx < 2 ? '#4C1D95' : '#1E293B'}
                stroke="#FFFFFF"
                strokeWidth={0.7}
                xray={xrayMode}
              />
              <circle cx={ledPt.x} cy={ledPt.y} r={1.8} fill={idx < 2 ? '#34D399' : '#FBBF24'} />
              {!xrayMode && (
                <IsoLidSilkscreen
                  lidRect={tileR}
                  z={zBase + 9.9}
                  primary={`SC${idx + 1}`}
                  textColor={idx < 2 ? '#FFFFFF' : '#0F172A'}
                />
              )}
            </React.Fragment>
          );
        })}
      </g>
    );
  }

  /* 0G. APP PROCESS: Floating Frosted-Sky Software Process Card + Execution Lanes */
  if (visualKind === 'software-fw' && archetype === 'app-process') {
    const glassR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    const floatZ = zBase + 6.5 + explodeFactor * 20;
    const titleBarR = subRectFrac(glassR, 0.05, 0.08, 0.9, 0.2);

    return (
      <g data-iso-ui="non-physical-glass-sw">
        {/* Dashed floor syscall footprint + 4 vertical anchor stems */}
        <path
          d={pointsToSvgPath(extrudeTopFace(glassR, zBase + 0.4), true)}
          fill={isDark ? 'rgba(56, 189, 248, 0.1)' : 'rgba(14, 165, 233, 0.09)'}
          stroke={isDark ? 'rgba(56, 189, 248, 0.4)' : 'rgba(2, 132, 199, 0.4)'}
          strokeWidth={0.85}
          strokeDasharray="4 3"
        />
        <FloatingAnchorPosts
          rect={glassR}
          zFrom={zBase + 0.4}
          zTo={floatZ}
          color={isDark ? '#38BDF8' : '#0284C7'}
        />

        {/* Floating Frosted-Sky Application Card */}
        <CadBox
          rect={glassR}
          z0={floatZ}
          z1={floatZ + 4.4}
          topFill={appGlassTop}
          leftFill={appGlassLeft}
          rightFill={appGlassRight}
          stroke={isHighlighted ? '#38BDF8' : '#0284C7'}
          strokeWidth={1.2}
          specularColor="#FFFFFF"
          dashed={true}
          xray={xrayMode}
        />
        <path
          d={pointsToSvgPath(extrudeTopFace(glassR, floatZ + 4.48), true)}
          fill={`url(#${ISO_SHADER_IDS.glassSpecularSheen})`}
          pointerEvents="none"
        />
        {/* Process Window Header Bar */}
        <CadBox
          rect={titleBarR}
          z0={floatZ + 4.4}
          z1={floatZ + 5.8}
          topFill="#0284C7"
          leftFill="#0369A1"
          rightFill="#0C4A6E"
          stroke="#7DD3FC"
          strokeWidth={0.45}
        />
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={subRectFrac(glassR, 0.06, 0.34, 0.88, 0.58)}
            z={floatZ + 4.6}
            primary={label}
            secondary={specText}
            textColor={isDark ? '#E0F2FE' : '#0C4A6E'}
            subColor={isDark ? '#7DD3FC' : '#0369A1'}
          />
        )}
      </g>
    );
  }

  /* 0H. KERNEL SUBSYSTEM: Privileged Ring-0 Teal-Cyan Dual Glass Slab + Dashed Anchor Posts */
  if (visualKind === 'software-fw' && archetype === 'kernel-subsystem') {
    const slabR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    const upperR = insetRect(slabR, 4, 4);
    const floatZ = zBase + 4.5 + explodeFactor * 16;
    const ringPt = toIso(
      upperR.x + upperR.width * 0.24,
      upperR.y + upperR.height * 0.5,
      floatZ + 7.2,
    );

    return (
      <g data-iso-ui="non-physical-glass-sw">
        <path
          d={pointsToSvgPath(extrudeTopFace(slabR, zBase + 0.35), true)}
          fill={isDark ? 'rgba(34, 211, 238, 0.1)' : 'rgba(8, 145, 178, 0.08)'}
          stroke={isDark ? 'rgba(34, 211, 238, 0.42)' : 'rgba(8, 145, 178, 0.38)'}
          strokeWidth={0.85}
          strokeDasharray="4 3"
        />
        <FloatingAnchorPosts
          rect={slabR}
          zFrom={zBase + 0.4}
          zTo={floatZ}
          color={isDark ? '#22D3EE' : '#0891B2'}
        />
        <CadBox
          rect={slabR}
          z0={floatZ}
          z1={floatZ + 2.8}
          topFill={kernelTealTop}
          leftFill={kernelTealLeft}
          rightFill={kernelTealRight}
          stroke="#0891B2"
          strokeWidth={1.0}
          dashed={true}
          xray={xrayMode}
        />
        <CadBox
          rect={upperR}
          z0={floatZ + 4.2 + explodeFactor * 6}
          z1={floatZ + 7.0 + explodeFactor * 6}
          topFill={kernelTealTop}
          leftFill={kernelTealLeft}
          rightFill={kernelTealRight}
          stroke={isHighlighted ? '#67E8F9' : '#0891B2'}
          strokeWidth={1.15}
          specularColor="#FFFFFF"
          dashed={true}
          xray={xrayMode}
        />
        <path
          d={pointsToSvgPath(extrudeTopFace(upperR, floatZ + 7.08 + explodeFactor * 6), true)}
          fill={`url(#${ISO_SHADER_IDS.glassSpecularSheen})`}
          pointerEvents="none"
        />
        {/* Ring-0 Privileged Concentric Emblem */}
        <ellipse
          cx={ringPt.x}
          cy={ringPt.y}
          rx={Math.min(11, upperR.width * 0.11)}
          ry={Math.min(6.4, upperR.height * 0.11)}
          fill="none"
          stroke={isDark ? '#67E8F9' : '#0E7490'}
          strokeWidth={1.2}
          strokeDasharray="3 2"
          pointerEvents="none"
        />
        <circle cx={ringPt.x} cy={ringPt.y} r={2.0} fill="#F59E0B" pointerEvents="none" />
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={subRectFrac(upperR, 0.34, 0.12, 0.62, 0.76)}
            z={floatZ + 7.2 + explodeFactor * 6}
            primary={label}
            secondary={specText}
            textColor={isDark ? '#ECFEFF' : '#164E63'}
            subColor={isDark ? '#67E8F9' : '#0E7490'}
          />
        )}
      </g>
    );
  }

  /* 0I. CONTROLLER FIRMWARE (FW): Floating Teal-Cyan Double Glass Slab + 4 Dashed Anchor Posts + State-Loop Etching */
  if (visualKind === 'firmware-sw') {
    const glassR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    const upperR = insetRect(glassR, 4, 4);
    const floatLift = 6.5 + explodeFactor * 22;
    const upperZ = zBase + floatLift + 5.6 + explodeFactor * 9;
    const topFaceZ = upperZ + 2.8;
    const postColor = isDark ? '#22D3EE' : '#0891B2';

    // Subtle schematic firmware execution / state-loop ellipse projected onto upper glass face
    const loopCx = upperR.x + upperR.width * 0.22;
    const loopCy = upperR.y + upperR.height * 0.5;
    const loopRx = Math.min(upperR.width * 0.14, 15);
    const loopRy = Math.min(upperR.height * 0.24, 15);
    const loopPts = Array.from({ length: 12 }, (_, idx) => {
      const a = (idx / 12) * Math.PI * 2;
      return toIso(loopCx + Math.cos(a) * loopRx, loopCy + Math.sin(a) * loopRy, topFaceZ + 0.18);
    });
    const nodeA = toIso(loopCx + loopRx, loopCy, topFaceZ + 0.2);
    const nodeB = toIso(loopCx - loopRx, loopCy, topFaceZ + 0.2);
    const flowLine1Start = toIso(upperR.x + upperR.width * 0.4, upperR.y + upperR.height * 0.22, topFaceZ + 0.16);
    const flowLine1End = toIso(upperR.x + upperR.width * 0.9, upperR.y + upperR.height * 0.22, topFaceZ + 0.16);
    const flowLine2Start = toIso(upperR.x + upperR.width * 0.4, upperR.y + upperR.height * 0.78, topFaceZ + 0.16);
    const flowLine2End = toIso(upperR.x + upperR.width * 0.9, upperR.y + upperR.height * 0.78, topFaceZ + 0.16);

    return (
      <g data-iso-ui="non-physical-glass-fw">
        {/* Dashed silicon footprint projection shadow */}
        <path
          d={pointsToSvgPath(extrudeTopFace(glassR, zBase + 0.35), true)}
          fill={isDark ? 'rgba(6, 182, 212, 0.12)' : 'rgba(8, 145, 178, 0.09)'}
          stroke={isDark ? 'rgba(34, 211, 238, 0.45)' : 'rgba(8, 145, 178, 0.42)'}
          strokeWidth={0.85}
          strokeDasharray="4 3"
        />
        {/* 4 vertical dashed anchor posts ("runs on controller silicon") */}
        <FloatingAnchorPosts
          rect={glassR}
          zFrom={zBase + 0.4}
          zTo={zBase + floatLift}
          color={postColor}
        />
        {/* Lower translucent teal-cyan glass tier */}
        <CadBox
          rect={glassR}
          z0={zBase + floatLift}
          z1={zBase + floatLift + 2.4}
          topFill={isDark ? 'rgba(8, 145, 178, 0.24)' : 'rgba(165, 243, 252, 0.78)'}
          leftFill={isDark ? 'rgba(6, 182, 212, 0.26)' : 'rgba(103, 232, 249, 0.76)'}
          rightFill={isDark ? 'rgba(14, 116, 144, 0.22)' : 'rgba(34, 211, 238, 0.68)'}
          stroke={isDark ? '#22D3EE' : '#0891B2'}
          strokeWidth={1.05}
          dashed={true}
          xray={xrayMode}
        />
        {/* Upper translucent frosted teal-cyan glass slab */}
        <CadBox
          rect={upperR}
          z0={upperZ}
          z1={topFaceZ}
          topFill={isDark ? 'rgba(34, 211, 238, 0.30)' : 'rgba(207, 250, 254, 0.90)'}
          leftFill={isDark ? 'rgba(6, 182, 212, 0.30)' : 'rgba(103, 232, 249, 0.80)'}
          rightFill={isDark ? 'rgba(8, 145, 178, 0.24)' : 'rgba(34, 211, 238, 0.70)'}
          stroke={isHighlighted ? '#67E8F9' : isDark ? '#22D3EE' : '#0891B2'}
          strokeWidth={1.2}
          specularColor="#FFFFFF"
          dashed={true}
          xray={xrayMode}
        />
        <path
          d={pointsToSvgPath(extrudeTopFace(upperR, topFaceZ + 0.08), true)}
          fill={`url(#${ISO_SHADER_IDS.glassSpecularSheen})`}
          pointerEvents="none"
        />
        {/* Subtle schematic firmware state-loop & control tracks on top face */}
        {!xrayMode && (
          <g pointerEvents="none" opacity={isDark ? 0.78 : 0.7}>
            <path
              d={pointsToSvgPath(loopPts, true)}
              fill="none"
              stroke={isDark ? '#67E8F9' : '#0E7490'}
              strokeWidth={1.0}
              strokeDasharray="2.5 2"
            />
            <circle cx={nodeA.x} cy={nodeA.y} r={1.6} fill={isDark ? '#67E8F9' : '#0891B2'} />
            <circle cx={nodeB.x} cy={nodeB.y} r={1.6} fill="#14B8A6" />
            <line
              x1={flowLine1Start.x}
              y1={flowLine1Start.y}
              x2={flowLine1End.x}
              y2={flowLine1End.y}
              stroke={isDark ? 'rgba(103, 232, 249, 0.45)' : 'rgba(8, 145, 178, 0.38)'}
              strokeWidth={0.75}
              strokeDasharray="3 2"
            />
            <line
              x1={flowLine2Start.x}
              y1={flowLine2Start.y}
              x2={flowLine2End.x}
              y2={flowLine2End.y}
              stroke={isDark ? 'rgba(103, 232, 249, 0.45)' : 'rgba(8, 145, 178, 0.38)'}
              strokeWidth={0.75}
              strokeDasharray="3 2"
            />
          </g>
        )}
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={subRectFrac(upperR, 0.32, 0.16, 0.64, 0.68)}
            z={topFaceZ + 0.15}
            primary={label}
            secondary={specText}
            textColor={isDark ? '#ECFEFF' : '#155E75'}
            subColor={isDark ? '#67E8F9' : '#0E7490'}
          />
        )}
      </g>
    );
  }

  /* 0J. SOFTWARE / OS STACK (SW): Floating Frosted Sky-Blue Glass Stack + 4 Dashed Drop-Posts + Pipeline Lines */
  if (visualKind === 'software-fw') {
    const glassR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    const floatLift = 6 + explodeFactor * 22;
    const upperR = insetRect(glassR, 4, 4);
    const topZ = zBase + floatLift + 6.5 + explodeFactor * 10 + 2.6;
    const postColor = isDark ? '#38BDF8' : '#0284C7';
    const track1A = toIso(upperR.x + upperR.width * 0.1, upperR.y + upperR.height * 0.22, topZ + 0.16);
    const track1B = toIso(upperR.x + upperR.width * 0.9, upperR.y + upperR.height * 0.22, topZ + 0.16);
    const track2A = toIso(upperR.x + upperR.width * 0.1, upperR.y + upperR.height * 0.78, topZ + 0.16);
    const track2B = toIso(upperR.x + upperR.width * 0.9, upperR.y + upperR.height * 0.78, topZ + 0.16);

    return (
      <g data-iso-ui="non-physical-glass-sw">
        <path
          d={pointsToSvgPath(extrudeTopFace(glassR, zBase + 0.4), true)}
          fill={isDark ? 'rgba(56, 189, 248, 0.12)' : 'rgba(14, 165, 233, 0.1)'}
          stroke={isDark ? 'rgba(56, 189, 248, 0.42)' : 'rgba(2, 132, 199, 0.38)'}
          strokeWidth={0.85}
          strokeDasharray="4 3"
        />
        <FloatingAnchorPosts
          rect={glassR}
          zFrom={zBase + 0.4}
          zTo={zBase + floatLift}
          color={postColor}
        />
        {[0, 1].map((tier) => {
          const tz = zBase + floatLift + tier * (6.5 + explodeFactor * 10);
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
                    ? 'rgba(56, 189, 248, 0.28)'
                    : 'rgba(14, 116, 144, 0.22)'
                  : tier === 1
                    ? 'rgba(224, 242, 254, 0.92)'
                    : 'rgba(186, 230, 253, 0.78)'
              }
              leftFill={isDark ? 'rgba(14, 165, 233, 0.24)' : 'rgba(125, 211, 252, 0.78)'}
              rightFill={isDark ? 'rgba(2, 132, 199, 0.18)' : 'rgba(56, 189, 248, 0.68)'}
              stroke={isDark ? (tier === 1 ? '#7DD3FC' : '#38BDF8') : '#0284C7'}
              strokeWidth={1.15}
              dashed={true}
              xray={xrayMode}
            />
          );
        })}
        <path
          d={pointsToSvgPath(extrudeTopFace(upperR, topZ + 0.08), true)}
          fill={`url(#${ISO_SHADER_IDS.glassSpecularSheen})`}
          pointerEvents="none"
        />
        {!xrayMode && (
          <g pointerEvents="none" opacity={isDark ? 0.65 : 0.55}>
            <line
              x1={track1A.x}
              y1={track1A.y}
              x2={track1B.x}
              y2={track1B.y}
              stroke={postColor}
              strokeWidth={0.8}
              strokeDasharray="4 2.5"
            />
            <line
              x1={track2A.x}
              y1={track2A.y}
              x2={track2B.x}
              y2={track2B.y}
              stroke={postColor}
              strokeWidth={0.8}
              strokeDasharray="4 2.5"
            />
          </g>
        )}
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={upperR}
            z={topZ + 0.15}
            primary={label}
            secondary={specText}
            textColor={isDark ? '#E0F2FE' : '#0C4A6E'}
            subColor={isDark ? '#7DD3FC' : '#0369A1'}
          />
        )}
      </g>
    );
  }

  /* 0K. PROTOCOL MODEL (PROTO): Floating Blueprint-Blue Crystalline Plate + Ring Track / Packet Bit-Fields */
  if (visualKind === 'protocol-model') {
    const glassR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    const floatZ = zBase + 6.0 + explodeFactor * 20;
    const topFaceZ = floatZ + 3.4;
    const strokeCol = isDark ? '#60A5FA' : '#2563EB';
    const isRingProto = archetype === 'queue-ring' || stateVisualKind === 'RingBuffer';

    const cx = glassR.x + glassR.width * 0.5;
    const cy = glassR.y + glassR.height * 0.5;
    const outerRingPts = isRingProto
      ? Array.from({ length: 16 }, (_, idx) => {
          const a = (idx / 16) * Math.PI * 2;
          return toIso(
            cx + Math.cos(a) * glassR.width * 0.34,
            cy + Math.sin(a) * glassR.height * 0.34,
            topFaceZ + 0.16,
          );
        })
      : [];
    const innerRingPts = isRingProto
      ? Array.from({ length: 16 }, (_, idx) => {
          const a = (idx / 16) * Math.PI * 2;
          return toIso(
            cx + Math.cos(a) * glassR.width * 0.21,
            cy + Math.sin(a) * glassR.height * 0.21,
            topFaceZ + 0.16,
          );
        })
      : [];
    const headPt = isRingProto
      ? toIso(cx + glassR.width * 0.28, cy, topFaceZ + 0.22)
      : null;
    const tailPt = isRingProto
      ? toIso(cx - glassR.width * 0.28, cy, topFaceZ + 0.22)
      : null;

    return (
      <g data-iso-ui="non-physical-glass-proto">
        <path
          d={pointsToSvgPath(extrudeTopFace(glassR, zBase + 0.35), true)}
          fill={isDark ? 'rgba(59, 130, 246, 0.11)' : 'rgba(37, 99, 235, 0.08)'}
          stroke={isDark ? 'rgba(96, 165, 250, 0.42)' : 'rgba(37, 99, 235, 0.38)'}
          strokeWidth={0.85}
          strokeDasharray="4 3"
        />
        <FloatingAnchorPosts
          rect={glassR}
          zFrom={zBase + 0.4}
          zTo={floatZ}
          color={strokeCol}
        />
        <CadBox
          rect={glassR}
          z0={floatZ}
          z1={topFaceZ}
          topFill={isDark ? 'rgba(37, 99, 235, 0.26)' : 'rgba(219, 234, 254, 0.90)'}
          leftFill={isDark ? 'rgba(29, 78, 216, 0.34)' : 'rgba(147, 197, 253, 0.80)'}
          rightFill={isDark ? 'rgba(30, 64, 175, 0.40)' : 'rgba(96, 165, 250, 0.72)'}
          stroke={isHighlighted ? '#93C5FD' : strokeCol}
          strokeWidth={1.2}
          specularColor="#FFFFFF"
          dashed={true}
          xray={xrayMode}
        />
        <path
          d={pointsToSvgPath(extrudeTopFace(glassR, topFaceZ + 0.08), true)}
          fill={`url(#${ISO_SHADER_IDS.glassSpecularSheen})`}
          pointerEvents="none"
        />
        {!xrayMode && isRingProto && (
          <g pointerEvents="none" opacity={isDark ? 0.82 : 0.74}>
            <path
              d={pointsToSvgPath(outerRingPts, true)}
              fill="none"
              stroke={isDark ? '#93C5FD' : '#1D4ED8'}
              strokeWidth={0.95}
              strokeDasharray="3 2"
            />
            <path
              d={pointsToSvgPath(innerRingPts, true)}
              fill="none"
              stroke={isDark ? 'rgba(147, 197, 253, 0.55)' : 'rgba(37, 99, 235, 0.48)'}
              strokeWidth={0.75}
            />
            {headPt && <circle cx={headPt.x} cy={headPt.y} r={2.1} fill="#38BDF8" />}
            {tailPt && <circle cx={tailPt.x} cy={tailPt.y} r={2.1} fill="#EC4899" />}
          </g>
        )}
        {!xrayMode && !isRingProto && (
          <g pointerEvents="none" opacity={isDark ? 0.55 : 0.48}>
            {[0.2, 0.5, 0.8].map((vf, rIdx) => {
              const p0 = toIso(glassR.x + glassR.width * 0.1, glassR.y + glassR.height * vf, topFaceZ + 0.15);
              const p1 = toIso(glassR.x + glassR.width * 0.9, glassR.y + glassR.height * vf, topFaceZ + 0.15);
              return (
                <line
                  key={`hdr-row-${rIdx}`}
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke={isDark ? '#93C5FD' : '#1D4ED8'}
                  strokeWidth={0.75}
                />
              );
            })}
            {[0.28, 0.52, 0.74].map((uf, cIdx) => {
              const p0 = toIso(glassR.x + glassR.width * uf, glassR.y + glassR.height * 0.2, topFaceZ + 0.15);
              const p1 = toIso(glassR.x + glassR.width * uf, glassR.y + glassR.height * 0.8, topFaceZ + 0.15);
              return (
                <line
                  key={`hdr-col-${cIdx}`}
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke={isDark ? '#93C5FD' : '#1D4ED8'}
                  strokeWidth={0.65}
                  strokeDasharray="2 2"
                />
              );
            })}
          </g>
        )}
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={insetRect(glassR, 4)}
            z={topFaceZ + 0.18}
            primary={label}
            secondary={specText}
            textColor={isDark ? '#DBEAFE' : '#1E3A8A'}
            subColor={isDark ? '#93C5FD' : '#1D4ED8'}
          />
        )}
      </g>
    );
  }

  /* 0L. LOGICAL MODEL (LOGICAL): Floating Emerald-Teal Stepped Logical Strata + Table Grid Etching */
  if (visualKind === 'logical-model') {
    const baseR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    const upperR = insetRect(baseR, 5, 5);
    const floatZ = zBase + 5.8 + explodeFactor * 20;
    const upperZ0 = floatZ + 4.2 + explodeFactor * 8;
    const topFaceZ = upperZ0 + 2.8;
    const strokeCol = isDark ? '#2DD4BF' : '#0D9488';

    return (
      <g data-iso-ui="non-physical-glass-logical">
        <path
          d={pointsToSvgPath(extrudeTopFace(baseR, zBase + 0.35), true)}
          fill={isDark ? 'rgba(20, 184, 166, 0.11)' : 'rgba(13, 148, 136, 0.08)'}
          stroke={isDark ? 'rgba(45, 212, 191, 0.42)' : 'rgba(13, 148, 136, 0.38)'}
          strokeWidth={0.85}
          strokeDasharray="4 3"
        />
        <FloatingAnchorPosts
          rect={baseR}
          zFrom={zBase + 0.4}
          zTo={floatZ}
          color={strokeCol}
        />
        {/* Lower logical stratum */}
        <CadBox
          rect={baseR}
          z0={floatZ}
          z1={floatZ + 2.4}
          topFill={isDark ? 'rgba(15, 118, 110, 0.26)' : 'rgba(153, 246, 228, 0.78)'}
          leftFill={isDark ? 'rgba(13, 148, 136, 0.30)' : 'rgba(94, 234, 212, 0.78)'}
          rightFill={isDark ? 'rgba(17, 94, 89, 0.36)' : 'rgba(45, 212, 191, 0.68)'}
          stroke={strokeCol}
          strokeWidth={1.05}
          dashed={true}
          xray={xrayMode}
        />
        {/* Upper stepped logical abstraction stratum */}
        <CadBox
          rect={upperR}
          z0={upperZ0}
          z1={topFaceZ}
          topFill={isDark ? 'rgba(20, 184, 166, 0.28)' : 'rgba(204, 251, 241, 0.92)'}
          leftFill={isDark ? 'rgba(13, 148, 136, 0.32)' : 'rgba(94, 234, 212, 0.80)'}
          rightFill={isDark ? 'rgba(15, 118, 110, 0.36)' : 'rgba(45, 212, 191, 0.72)'}
          stroke={isHighlighted ? '#5EEAD4' : strokeCol}
          strokeWidth={1.2}
          specularColor="#FFFFFF"
          dashed={true}
          xray={xrayMode}
        />
        <path
          d={pointsToSvgPath(extrudeTopFace(upperR, topFaceZ + 0.08), true)}
          fill={`url(#${ISO_SHADER_IDS.glassSpecularSheen})`}
          pointerEvents="none"
        />
        {/* Subtle hierarchical / logical table grid etched on top stratum */}
        {!xrayMode && (
          <g pointerEvents="none" opacity={isDark ? 0.56 : 0.46}>
            {[0.34, 0.66].map((vf, rIdx) => {
              const p0 = toIso(upperR.x + upperR.width * 0.08, upperR.y + upperR.height * vf, topFaceZ + 0.15);
              const p1 = toIso(upperR.x + upperR.width * 0.92, upperR.y + upperR.height * vf, topFaceZ + 0.15);
              return (
                <line
                  key={`log-row-${rIdx}`}
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke={isDark ? '#5EEAD4' : '#0F766E'}
                  strokeWidth={0.7}
                  strokeDasharray="3 2"
                />
              );
            })}
            {[0.33, 0.67].map((uf, cIdx) => {
              const p0 = toIso(upperR.x + upperR.width * uf, upperR.y + upperR.height * 0.1, topFaceZ + 0.15);
              const p1 = toIso(upperR.x + upperR.width * uf, upperR.y + upperR.height * 0.9, topFaceZ + 0.15);
              return (
                <line
                  key={`log-col-${cIdx}`}
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke={isDark ? '#5EEAD4' : '#0F766E'}
                  strokeWidth={0.7}
                  strokeDasharray="3 2"
                />
              );
            })}
          </g>
        )}
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={upperR}
            z={topFaceZ + 0.18}
            primary={label}
            secondary={specText}
            textColor={isDark ? '#CCFBF1' : '#115E59'}
            subColor={isDark ? '#5EEAD4' : '#0F766E'}
          />
        )}
      </g>
    );
  }

  /* 0M. SPEC / COMPLIANCE POLICY (SPEC): Floating Indigo-Violet Blueprint Plate + Registration Crosshairs + Shield Outline */
  if (visualKind === 'spec-policy') {
    const glassR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    const floatZ = zBase + 6.0 + explodeFactor * 20;
    const topFaceZ = floatZ + 3.4;
    const strokeCol = isDark ? '#818CF8' : '#4F46E5';
    const crossInsetX = Math.min(9, glassR.width * 0.14);
    const crossInsetY = Math.min(9, glassR.height * 0.14);
    const crossCorners: Array<[number, number]> = [
      [glassR.x + crossInsetX, glassR.y + crossInsetY],
      [glassR.x + glassR.width - crossInsetX, glassR.y + crossInsetY],
      [glassR.x + glassR.width - crossInsetX, glassR.y + glassR.height - crossInsetY],
      [glassR.x + crossInsetX, glassR.y + glassR.height - crossInsetY],
    ];
    // Subtle compliance shield diamond on left quadrant of blueprint plate
    const shCx = glassR.x + glassR.width * 0.2;
    const shCy = glassR.y + glassR.height * 0.5;
    const shRx = Math.min(glassR.width * 0.1, 11);
    const shRy = Math.min(glassR.height * 0.18, 12);
    const shieldPts = [
      toIso(shCx, shCy - shRy, topFaceZ + 0.18),
      toIso(shCx + shRx, shCy - shRy * 0.25, topFaceZ + 0.18),
      toIso(shCx + shRx * 0.65, shCy + shRy * 0.75, topFaceZ + 0.18),
      toIso(shCx, shCy + shRy, topFaceZ + 0.18),
      toIso(shCx - shRx * 0.65, shCy + shRy * 0.75, topFaceZ + 0.18),
      toIso(shCx - shRx, shCy - shRy * 0.25, topFaceZ + 0.18),
    ];

    return (
      <g data-iso-ui="non-physical-glass-spec">
        <path
          d={pointsToSvgPath(extrudeTopFace(glassR, zBase + 0.35), true)}
          fill={isDark ? 'rgba(99, 102, 241, 0.11)' : 'rgba(79, 70, 229, 0.08)'}
          stroke={isDark ? 'rgba(129, 140, 248, 0.42)' : 'rgba(79, 70, 229, 0.38)'}
          strokeWidth={0.85}
          strokeDasharray="4 3"
        />
        <FloatingAnchorPosts
          rect={glassR}
          zFrom={zBase + 0.4}
          zTo={floatZ}
          color={strokeCol}
        />
        <CadBox
          rect={glassR}
          z0={floatZ}
          z1={topFaceZ}
          topFill={isDark ? 'rgba(79, 70, 229, 0.25)' : 'rgba(224, 231, 255, 0.90)'}
          leftFill={isDark ? 'rgba(67, 56, 202, 0.34)' : 'rgba(165, 180, 252, 0.80)'}
          rightFill={isDark ? 'rgba(55, 48, 163, 0.40)' : 'rgba(129, 140, 248, 0.72)'}
          stroke={isHighlighted ? '#A5B4FC' : strokeCol}
          strokeWidth={1.2}
          specularColor="#FFFFFF"
          dashed={true}
          xray={xrayMode}
        />
        <path
          d={pointsToSvgPath(extrudeTopFace(glassR, topFaceZ + 0.08), true)}
          fill={`url(#${ISO_SHADER_IDS.glassSpecularSheen})`}
          pointerEvents="none"
        />
        {/* Corner blueprint registration crosshairs (+) & subtle compliance shield outline */}
        {!xrayMode && (
          <g pointerEvents="none" opacity={isDark ? 0.76 : 0.68}>
            {crossCorners.map(([cx, cy], idx) => {
              const h1 = toIso(cx - 2.6, cy, topFaceZ + 0.18);
              const h2 = toIso(cx + 2.6, cy, topFaceZ + 0.18);
              const v1 = toIso(cx, cy - 2.6, topFaceZ + 0.18);
              const v2 = toIso(cx, cy + 2.6, topFaceZ + 0.18);
              return (
                <React.Fragment key={`reg-${idx}`}>
                  <line x1={h1.x} y1={h1.y} x2={h2.x} y2={h2.y} stroke={strokeCol} strokeWidth={0.85} />
                  <line x1={v1.x} y1={v1.y} x2={v2.x} y2={v2.y} stroke={strokeCol} strokeWidth={0.85} />
                </React.Fragment>
              );
            })}
            <path
              d={pointsToSvgPath(shieldPts, true)}
              fill={isDark ? 'rgba(129, 140, 248, 0.18)' : 'rgba(79, 70, 229, 0.12)'}
              stroke={isDark ? '#C7D2FE' : '#4338CA'}
              strokeWidth={0.95}
            />
          </g>
        )}
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={subRectFrac(glassR, 0.3, 0.14, 0.64, 0.72)}
            z={topFaceZ + 0.18}
            primary={label}
            secondary={specText}
            textColor={isDark ? '#E0E7FF' : '#312E81'}
            subColor={isDark ? '#C7D2FE' : '#4338CA'}
          />
        )}
      </g>
    );
  }

  /* 0N. VIRTUAL INSTANCE CATCH-ALL (VIRT): Floating Translucent Violet Frosted-Glass Capsule + 4 Dashed Anchor Posts */
  if (visualKind === 'virtual-instance') {
    const baseR = insetRect(rect, rect.width * 0.06, rect.height * 0.08);
    const upperR = insetRect(baseR, 4, 4);
    const floatZ = zBase + 5.8 + explodeFactor * 20;
    const upperZ0 = floatZ + 4.0 + explodeFactor * 8;
    const topFaceZ = upperZ0 + 2.8;
    const strokeCol = isDark ? '#A78BFA' : '#7C3AED';
    const isKernelVirt = archetype === 'kernel-subsystem';

    // Subtle concentric virtual isolation / kernel-ring emblem on left quadrant
    const emCx = upperR.x + upperR.width * 0.2;
    const emCy = upperR.y + upperR.height * 0.5;
    const emRx = Math.min(upperR.width * 0.13, 13);
    const emRy = Math.min(upperR.height * 0.22, 13);
    const outerEmblemPts = Array.from({ length: 12 }, (_, idx) => {
      const a = (idx / 12) * Math.PI * 2;
      return toIso(
        emCx + Math.cos(a) * emRx,
        emCy + Math.sin(a) * emRy,
        topFaceZ + 0.18,
      );
    });
    const innerEmblemPts = Array.from({ length: 12 }, (_, idx) => {
      const a = (idx / 12) * Math.PI * 2;
      return toIso(
        emCx + Math.cos(a) * (emRx * 0.56),
        emCy + Math.sin(a) * (emRy * 0.56),
        topFaceZ + 0.18,
      );
    });
    const emCenterPt = toIso(emCx, emCy, topFaceZ + 0.2);

    // Subtle layered virtual-capsule schematic etching tracks
    const innerFramePath = pointsToSvgPath(
      extrudeTopFace(insetRect(upperR, 3, 3), topFaceZ + 0.14),
      true,
    );
    const track1A = toIso(
      upperR.x + upperR.width * 0.36,
      upperR.y + upperR.height * 0.22,
      topFaceZ + 0.16,
    );
    const track1B = toIso(
      upperR.x + upperR.width * 0.9,
      upperR.y + upperR.height * 0.22,
      topFaceZ + 0.16,
    );
    const track2A = toIso(
      upperR.x + upperR.width * 0.36,
      upperR.y + upperR.height * 0.78,
      topFaceZ + 0.16,
    );
    const track2B = toIso(
      upperR.x + upperR.width * 0.9,
      upperR.y + upperR.height * 0.78,
      topFaceZ + 0.16,
    );

    return (
      <g data-iso-ui="non-physical-glass-virt">
        {/* Dashed floor footprint shadow beneath floating virtual capsule */}
        <path
          d={pointsToSvgPath(extrudeTopFace(baseR, zBase + 0.35), true)}
          fill={isDark ? 'rgba(139, 92, 246, 0.13)' : 'rgba(124, 58, 237, 0.09)'}
          stroke={isDark ? 'rgba(167, 139, 250, 0.45)' : 'rgba(124, 58, 237, 0.40)'}
          strokeWidth={0.85}
          strokeDasharray="4 3"
        />
        <FloatingAnchorPosts
          rect={baseR}
          zFrom={zBase + 0.4}
          zTo={floatZ}
          color={strokeCol}
        />
        {/* Lower translucent violet frosted-glass isolation deck */}
        <CadBox
          rect={baseR}
          z0={floatZ}
          z1={floatZ + 2.4}
          topFill={isDark ? 'rgba(109, 40, 217, 0.26)' : 'rgba(221, 214, 254, 0.80)'}
          leftFill={isDark ? 'rgba(124, 58, 237, 0.32)' : 'rgba(196, 181, 253, 0.78)'}
          rightFill={isDark ? 'rgba(91, 33, 182, 0.38)' : 'rgba(167, 139, 250, 0.70)'}
          stroke={strokeCol}
          strokeWidth={1.05}
          dashed={true}
          xray={xrayMode}
        />
        {/* Upper stepped translucent violet frosted-glass capsule */}
        <CadBox
          rect={upperR}
          z0={upperZ0}
          z1={topFaceZ}
          topFill={isDark ? 'rgba(139, 92, 246, 0.30)' : 'rgba(237, 233, 254, 0.92)'}
          leftFill={isDark ? 'rgba(124, 58, 237, 0.34)' : 'rgba(196, 181, 253, 0.82)'}
          rightFill={isDark ? 'rgba(109, 40, 217, 0.40)' : 'rgba(167, 139, 250, 0.74)'}
          stroke={isHighlighted ? '#DDD6FE' : strokeCol}
          strokeWidth={1.2}
          specularColor="#FFFFFF"
          dashed={true}
          xray={xrayMode}
        />
        <path
          d={pointsToSvgPath(extrudeTopFace(upperR, topFaceZ + 0.08), true)}
          fill={`url(#${ISO_SHADER_IDS.glassSpecularSheen})`}
          pointerEvents="none"
        />
        {/* Subtle layered kernel / tenant isolation boundary schematic etching */}
        {!xrayMode && (
          <g pointerEvents="none" opacity={isDark ? 0.78 : 0.7}>
            <path
              d={innerFramePath}
              fill="none"
              stroke={isDark ? 'rgba(196, 181, 253, 0.36)' : 'rgba(124, 58, 237, 0.28)'}
              strokeWidth={0.7}
              strokeDasharray="3 2.5"
            />
            <path
              d={pointsToSvgPath(outerEmblemPts, true)}
              fill={isDark ? 'rgba(139, 92, 246, 0.16)' : 'rgba(124, 58, 237, 0.10)'}
              stroke={isDark ? '#C4B5FD' : '#6D28D9'}
              strokeWidth={0.95}
              strokeDasharray="2.5 2"
            />
            <path
              d={pointsToSvgPath(innerEmblemPts, true)}
              fill="none"
              stroke={isDark ? '#DDD6FE' : '#7C3AED'}
              strokeWidth={0.8}
            />
            <circle
              cx={emCenterPt.x}
              cy={emCenterPt.y}
              r={1.7}
              fill={isKernelVirt ? '#F59E0B' : strokeCol}
            />
            <line
              x1={track1A.x}
              y1={track1A.y}
              x2={track1B.x}
              y2={track1B.y}
              stroke={isDark ? 'rgba(196, 181, 253, 0.45)' : 'rgba(109, 40, 217, 0.35)'}
              strokeWidth={0.75}
              strokeDasharray="3 2"
            />
            <line
              x1={track2A.x}
              y1={track2A.y}
              x2={track2B.x}
              y2={track2B.y}
              stroke={isDark ? 'rgba(196, 181, 253, 0.45)' : 'rgba(109, 40, 217, 0.35)'}
              strokeWidth={0.75}
              strokeDasharray="3 2"
            />
          </g>
        )}
        {!xrayMode && (
          <IsoLidSilkscreen
            lidRect={subRectFrac(upperR, 0.3, 0.14, 0.66, 0.72)}
            z={topFaceZ + 0.18}
            primary={label}
            secondary={specText}
            textColor={isDark ? '#F5F3FF' : '#3B0764'}
            subColor={isDark ? '#DDD6FE' : '#5B21B6'}
          />
        )}
      </g>
    );
  }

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
        {!xrayMode && isSiliconDetailLevel && (
          <SiliconDieFloorplanOverlay
            rect={ihsR}
            z={zBase + 14.8 + lidLift}
            patternId={ISO_SHADER_IDS.siliconDieReticle}
            theme={theme}
            showPerimeterPins={true}
            showCopperRdl={true}
            pinZ={zBase + 1.2}
          />
        )}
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
        {/* Drilled SRAM/DRAM Memory Array Base Substrate with Bitcell Grid & Bond Pads */}
        {isSiliconDetailLevel && !xrayMode && (
          <>
            <CadBox
              rect={insetRect(rect, 2)}
              z0={zBase}
              z1={zBase + 1.6}
              topFill={isDark ? '#142033' : '#E2EDF8'}
              leftFill={isDark ? '#0D1522' : '#CBD5E1'}
              rightFill={isDark ? '#070C14' : '#94A3B8'}
              stroke={isDark ? '#334155' : '#94A3B8'}
              strokeWidth={0.6}
            />
            <SiliconDieFloorplanOverlay
              rect={insetRect(rect, 2)}
              z={zBase + 1.6}
              patternId={ISO_SHADER_IDS.sramBitcellGrid}
              theme={theme}
              showPerimeterPins={true}
              showCopperRdl={false}
              pinZ={zBase + 0.6}
            />
          </>
        )}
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
        {isSiliconDetailLevel && !xrayMode && (
          <SiliconDieFloorplanOverlay
            rect={dieR}
            z={zBase + 15.0 + lidLift * 0.4}
            patternId={ISO_SHADER_IDS.siliconDieReticle}
            theme={theme}
            showPerimeterPins={false}
            showCopperRdl={true}
          />
        )}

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

  /* 4. 3D STACKED CUBE / 3D FLASH PACKAGE: Multi-Tier Vertical Die Tower or Explodable BGA Stack */
  if (archetype === 'nand-3d-stack') {
    const pkgR = insetRect(rect, rect.width * 0.07, rect.height * 0.08);
    const waferR = insetRect(pkgR, pkgR.width * 0.14, pkgR.height * 0.14);

    if (isStackedCube) {
      const baseDieR = insetRect(rect, rect.width * 0.06, rect.height * 0.07);
      const tierR = insetRect(baseDieR, baseDieR.width * 0.1, baseDieR.height * 0.1);
      const tierCount = 4;
      const tierStep = 5.4 + explodeFactor * 6.5;
      const tierThickness = 4.2;
      const lightTierTops = ['#475569', '#56677D', '#64748B', '#7C8FA6'];
      const darkTierTops = ['#1E293B', '#28364A', '#334155', '#475569'];
      const topZ = zBase + 4.8 + (tierCount - 1) * tierStep + tierThickness;

      return (
        <g>
          <path d={aoShadowPath} fill={aoShadowFill} />
          {/* Logic Base Die */}
          <CadBox
            rect={baseDieR}
            z0={zBase}
            z1={zBase + 4.4}
            topFill={isDark ? '#134E4A' : '#2DD4BF'}
            leftFill={isDark ? '#0F3D3A' : '#14B8A6'}
            rightFill={isDark ? '#0A2927' : '#0D9488'}
            stroke={isHighlighted ? '#5EEAD4' : '#0D9488'}
            strokeWidth={0.9}
            xray={xrayMode}
          />
          {/* Vertically Stacked Flash Die Tiers */}
          {Array.from({ length: tierCount }, (_, tIdx) => {
            const tz0 = zBase + 4.8 + tIdx * tierStep;
            const tz1 = tz0 + tierThickness;
            const isTop = tIdx === tierCount - 1;
            return (
              <CadBox
                key={tIdx}
                rect={tierR}
                z0={tz0}
                z1={tz1}
                topFill={isDark ? darkTierTops[tIdx] : lightTierTops[tIdx]}
                leftFill={isDark ? '#172030' : '#3E4E63'}
                rightFill={isDark ? '#0F172A' : '#2D3A4C'}
                stroke={isTop && isHighlighted ? '#5EEAD4' : isDark ? '#2DD4BF' : '#14B8A6'}
                strokeWidth={isTop ? 1.15 : 0.75}
                specularColor="#99F6E4"
                xray={xrayMode}
              />
            );
          })}
          {/* Vertical TSV Interconnect Pillars Along Front Edges */}
          {[0.24, 0.5, 0.76].map((frac, idx) => {
            const pL0 = toIso(tierR.x + tierR.width * frac, tierR.y + tierR.height, zBase + 4.4);
            const pL1 = toIso(tierR.x + tierR.width * frac, tierR.y + tierR.height, topZ - 1);
            const pR0 = toIso(tierR.x + tierR.width, tierR.y + tierR.height * frac, zBase + 4.4);
            const pR1 = toIso(tierR.x + tierR.width, tierR.y + tierR.height * frac, topZ - 1);
            return (
              <React.Fragment key={idx}>
                <line
                  x1={pL0.x}
                  y1={pL0.y}
                  x2={pL1.x}
                  y2={pL1.y}
                  stroke="#5EEAD4"
                  strokeWidth={1.15}
                  opacity={0.85}
                  pointerEvents="none"
                />
                <line
                  x1={pR0.x}
                  y1={pR0.y}
                  x2={pR1.x}
                  y2={pR1.y}
                  stroke="#2DD4BF"
                  strokeWidth={1.05}
                  opacity={0.78}
                  pointerEvents="none"
                />
              </React.Fragment>
            );
          })}
          {!xrayMode && (
            <IsoLidSilkscreen
              lidRect={tierR}
              z={topZ}
              primary={label}
              secondary={specText}
              textColor="#F8FAFC"
              subColor="#CCFBF1"
              pin1Dot={true}
              pin1Color="#2DD4BF"
            />
          )}
        </g>
      );
    }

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
            {isSiliconDetailLevel && (
              <SiliconDieFloorplanOverlay
                rect={pkgR}
                z={zBase + 12.2 + lidLift * 1.25}
                patternId={ISO_SHADER_IDS.siliconDieReticle}
                theme={theme}
                showPerimeterPins={true}
                showCopperRdl={true}
                pinZ={zBase + 1.0}
              />
            )}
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
        {isSiliconDetailLevel && !xrayMode && (
          <SiliconDieFloorplanOverlay
            rect={plateR}
            z={zBase + 3.2}
            patternId={ISO_SHADER_IDS.sramBitcellGrid}
            theme={theme}
            showPerimeterPins={true}
            showCopperRdl={true}
            pinZ={zBase + 0.8}
          />
        )}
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
        {isSiliconDetailLevel && !xrayMode && (
          <SiliconDieFloorplanOverlay
            rect={cardR}
            z={zBase + 3.6}
            patternId={ISO_SHADER_IDS.copperRdlTraces}
            theme={theme}
            showPerimeterPins={true}
            showCopperRdl={true}
            pinZ={zBase + 0.8}
          />
        )}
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
        {!xrayMode && isSiliconDetailLevel && (
          <SiliconDieFloorplanOverlay
            rect={lidR}
            z={zBase + 12.6 + lidLift}
            patternId={ISO_SHADER_IDS.siliconDieReticle}
            theme={theme}
            showPerimeterPins={true}
            showCopperRdl={true}
            pinZ={zBase + 1.0}
          />
        )}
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
  const diePatternId =
    visualKind === 'memory-buffer'
      ? ISO_SHADER_IDS.sramBitcellGrid
      : visualKind === 'phy-connector'
        ? ISO_SHADER_IDS.copperRdlTraces
        : ISO_SHADER_IDS.siliconDieReticle;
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

      {!xrayMode && isSiliconDetailLevel && (
        <SiliconDieFloorplanOverlay
          rect={icR}
          z={zBase + 10.6 + lidLift * 0.6}
          patternId={diePatternId}
          theme={theme}
          showPerimeterPins={true}
          showCopperRdl={true}
          pinZ={zBase + 0.8}
        />
      )}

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
/* Z-Stack Multi-Plane Helpers (Domain-Agnostic, Metadata-Driven)            */
/* ------------------------------------------------------------------------- */

const PCB_SURFACE_Z = 12;

/**
 * Clamp a ground-floor anchor point (projected at PCB surface z=12) onto the
 * floating glass sheet's isometric footprint so projection beams drop strictly
 * vertically when directly overhead and fan tautly from the nearest sheet edge
 * when bridging dual anchors.
 */
function resolveGlassBeamTopIso(anchorIso: IsoPoint, rect: Rect2D): IsoPoint {
  const world = fromIso(anchorIso.x, anchorIso.y + PCB_SURFACE_Z);
  const padX = Math.min(18, rect.width * 0.16);
  const padY = Math.min(14, rect.height * 0.16);
  const clampedX = Math.max(rect.x + padX, Math.min(rect.x + rect.width - padX, world.x));
  const clampedY = Math.max(rect.y + padY, Math.min(rect.y + rect.height - padY, world.y));
  return toIso(clampedX, clampedY, 0);
}

/**
 * Pick up to `maxSlots` physical sub-chips on a macro PCB while favoring diverse
 * hardware archetypes (so memory, flash stacks, accelerators, and power/PLP units
 * are visibly represented on multi-child chassis boards with zero hardcoded IDs).
 */
function selectRepresentativePhysicalChips(
  chips: IsoPreviewChild[],
  maxSlots: number,
): IsoPreviewChild[] {
  if (chips.length <= maxSlots) return chips;
  const priorityArchetypes = [
    'gpu-accelerator',
    'root-complex',
    'dram-dimm',
    'nand-3d-stack',
    'hbf-cube',
    'bmc-module',
    'connector-phy',
    'switch-fabric',
    'capacitor-pmic',
  ];
  const picked: IsoPreviewChild[] = [];
  const usedIds = new Set<string>();

  for (const arch of priorityArchetypes) {
    if (picked.length >= maxSlots) break;
    const match = chips.find((ch) => ch.visualArchetype === arch && !usedIds.has(ch.id));
    if (match) {
      picked.push(match);
      usedIds.add(match.id);
    }
  }
  for (const ch of chips) {
    if (picked.length >= maxSlots) break;
    if (!usedIds.has(ch.id)) {
      picked.push(ch);
      usedIds.add(ch.id);
    }
  }
  // Place any capacitor-pmic chip at the dedicated bottom-right power/PLP slot
  const pwrIdx = picked.findIndex((ch) => ch.visualArchetype === 'capacitor-pmic');
  if (pwrIdx !== -1 && pwrIdx !== picked.length - 1) {
    const [pwr] = picked.splice(pwrIdx, 1);
    picked.push(pwr);
  }
  return picked;
}

/**
 * Lightweight etched blueprint wireframe tile for floating holographic glass sheets.
 * Renders pure translucent schematic vectors (never dark opaque BGA silicon!).
 */
const GlassBlueprintTile: React.FC<{
  rect: Rect2D;
  z: number;
  label: string;
  visualArchetype?: string;
  glass: FloatingGlassMaterial;
  accentColor?: string;
  isDark?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
}> = ({ rect, z, label, visualArchetype, glass, accentColor, isDark = false, onClick, title }) => {
  const tileFace = pointsToSvgPath(extrudeTopFace(rect, z), true);
  const cx = rect.x + rect.width * 0.5;
  const cy = rect.y + rect.height * 0.5;
  const centerIso = toIso(cx, cy, z + 0.2);
  const resolvedFill = accentColor
    ? hexToRgba(accentColor, isDark ? 0.22 : 0.13)
    : glass.wireTileFill;
  const resolvedStroke = accentColor
    ? hexToRgba(accentColor, isDark ? 0.85 : 0.72)
    : glass.wireTileStroke;
  const resolvedLabelColor = accentColor
    ? shadeHexColor(accentColor, isDark ? 0.45 : -0.25)
    : glass.labelColor;

  return (
    <g
      onClick={onClick}
      style={{ cursor: onClick ? 'zoom-in' : 'default' }}
    >
      {title && <title>{title}</title>}
      <path
        d={tileFace}
        fill={resolvedFill}
        stroke={resolvedStroke}
        strokeWidth={0.95}
        strokeDasharray="3.5 2.5"
        strokeLinejoin="round"
      />
      {/* Subtle archetype schematic etching */}
      {visualArchetype === 'queue-ring' && (
        <ellipse
          cx={centerIso.x}
          cy={centerIso.y}
          rx={Math.min(18, rect.width * 0.24)}
          ry={Math.min(10, rect.height * 0.2)}
          fill="none"
          stroke={resolvedStroke}
          strokeWidth={0.85}
          strokeDasharray="2.5 2"
          opacity={0.6}
          pointerEvents="none"
        />
      )}
      {visualArchetype === 'register-bank' &&
        [0.28, 0.52, 0.76].map((vf, idx) => {
          const a = toIso(rect.x + rect.width * 0.14, rect.y + rect.height * vf, z + 0.15);
          const b = toIso(rect.x + rect.width * 0.86, rect.y + rect.height * vf, z + 0.15);
          return (
            <line
              key={idx}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={resolvedStroke}
              strokeWidth={0.7}
              opacity={0.45}
              pointerEvents="none"
            />
          );
        })}
      <IsoLidSilkscreen
        lidRect={rect}
        z={z + 0.25}
        primary={label}
        textColor={resolvedLabelColor}
      />
    </g>
  );
};

/* ------------------------------------------------------------------------- */
/* IsoBlock Component (Open-Top L1 Multi-Chip PCBs & Floating Glass Planes)  */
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
  /** Spec Lens & Directional I/O Trace overlays (driven 100% by specCatalog / traceHighlight). */
  specDotColors?: string[];
  showSpecDots?: boolean;
  /** Primary Source-of-Truth badge (`getPrimarySpecBadge`) & up to 2 headline KPI chips (`getHeadlineMetrics`). */
  primarySpecBadge?: SpecAuthorityBadge | null;
  headlineMetrics?: EntityMetricItem[];
  /** Physical hardware target name ("runs on -> HW") resolved dynamically from `physicalAnchorIds` for flat Code/Spec cards. */
  hardwareAnchorLabel?: string | null;
  /** Resident software/protocol memory regions (SQ/CQ, Page Cache, L2P, Write Buffer) rendered as colored stripes inside physical MEM chips. */
  embeddedMemoryRegions?: Array<{ id: string; label: string; color: string }>;
  lensBadgeNumber?: number | null;
  lensGlowColor?: string | null;
  traceDimmed?: boolean;
  isTraceFocus?: boolean;
  /** Dynamic Stack Configurator visual state (`active` vs `bypassed` in Dim mode). */
  stackState?: StackVisualState;
  stackBypassReason?: string | null;
  /** Live hover preview overlay when hovering an option in the Stack Builder (`add` = green pulse +, `bypass` = amber dashed -). */
  stackPreviewState?: StackPreviewState;
  /** Split body geometry from topmost callout pills so floating glass never washes out Z=0 pills. */
  renderPart?: 'both' | 'body' | 'pill';
  /** Current camera scale; drives level-of-detail for labels, specs, and cutaway sub-trays. */
  zoomScale?: number;
  /** CAD Studio optional controls (0..1 explode, X-ray, callouts, view preset, floating spec glass). */
  explodeFactor?: number;
  showHeatsink?: boolean;
  xrayMode?: boolean;
  showCalloutLabels?: boolean;
  showCadSprites?: boolean;
  showSpecLayers?: boolean;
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
  specDotColors,
  showSpecDots = false,
  primarySpecBadge = null,
  headlineMetrics = [],
  hardwareAnchorLabel = null,
  embeddedMemoryRegions = [],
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
  showCadSprites = true,
  showSpecLayers = true,
  cadViewPreset = 'isometric',
  onSelect,
  onDrillDown,
  onHoverChange,
}) => {
  const showBody = renderPart === 'both' || renderPart === 'body';
  const showPill = renderPart === 'both' || renderPart === 'pill';
  const {
    entity,
    rect,
    centerIso,
    isCollapsed,
    totalDescendantCount,
    previewChildren,
  } = node;

  const isMacroAssembly = Boolean(node.isMacroAssembly);
  const elevationTier: 0 | 1 | 2 = node.elevationTier ?? entity.elevationTier ?? 0;
  const layerKind: ArchitecturalLayerKind | undefined = node.layerKind ?? entity.layerKind;
  const isFloatingGlassPlane = Boolean(
    node.isFloatingGlassPlane ?? (isMacroAssembly && elevationTier >= 1),
  );
  const isPhysicalInterconnect =
    isMacroAssembly && !isFloatingGlassPlane && layerKind === 'physical-interconnect';
  const isDark = theme === 'dark';

  // Hide floating holographic spec/protocol glass planes cleanly when toggled off (unless active/selected/focused/lens/trace)
  if (
    isFloatingGlassPlane &&
    !showSpecLayers &&
    !isActive &&
    !isFocused &&
    !isSelected &&
    !lensGlowColor &&
    !isTraceFocus
  ) {
    return null;
  }

  const canDrill = isCollapsed && totalDescendantCount > 0;
  const hasCutawayChildren = canDrill && previewChildren.length > 0;
  const isStackBypassed = stackState === 'bypassed';
  const isPreviewAdd = stackPreviewState === 'add';
  const isPreviewBypass = stackPreviewState === 'bypass';
  const hasStackPreview = isPreviewAdd || isPreviewBypass;
  const isElevated =
    isActive || isFocused || isSelected || isHovered || Boolean(lensGlowColor) || isTraceFocus;
  const visibleSpecDots = showSpecDots ? (specDotColors ?? []).slice(0, 4) : [];
  const specDotsSectionW =
    visibleSpecDots.length > 0 ? visibleSpecDots.length * 8.0 + 4 : 0;

  const archetype = resolveSculptureArchetype({ ...entity, layerKind });
  const isStackedCube = entity.visualArchetype === 'hbf-cube';
  const kindMeta = resolveEntityVisualKind(entity, { layerKind, sheetBand: node.sheetBand });
  const visualKind = kindMeta.kind;
  const isNonPhysicalVisual = isNonPhysicalVisualKind(visualKind);
  const blockCadSprite =
    !isMacroAssembly &&
    !isFloatingGlassPlane &&
    showCadSprites &&
    cadViewPreset === 'isometric' &&
    !xrayMode
      ? resolveBlockCadSprite(entity, {
          sheetBand: node.sheetBand,
          effectiveLayerKind: layerKind,
        })
      : null;

  const baseColor = compareRole
    ? COMPARE_THEME[compareRole]
    : entity.zoneColor || kindMeta.calloutDotColor;

  const mutationColor = entity.planeTags.includes('mutation-fault')
    ? '#E11D48'
    : VERIFIED_MUTATION_COLOR;

  const rawShortLabel = entity.shortLabel || entity.name;
  const primarySpec =
    entity.specs && entity.specs.length > 0 ? entity.specs[0].value : entity.category;

  const mutBadgeFactor = lodLabelFactor(zoomScale, 8.5, 1.4, 9.0);

  /* ======================================================================= */
  /* FLOATING HOLOGRAPHIC GLASS PLANE (Z+1 / Z+2 Software, Protocol & Spec)  */
  /* ======================================================================= */
  if (isFloatingGlassPlane) {
    const glass = resolveFloatingGlassMaterial(layerKind, entity.planeTags, theme);
    const activeTier: 1 | 2 = elevationTier === 2 ? 2 : 1;
    const totalLiftY = computeFloatingPlaneLiftY(
      activeTier,
      node.floatingLiftPx,
      explodeFactor,
      cadViewPreset,
    );
    const hoverLiftY = isStackBypassed ? 0 : isFocused ? -5 : isElevated ? -3 : 0;
    const sheetLiftY = totalLiftY + hoverLiftY;
    const glassThickness = 4;

    const anchors =
      node.anchorTargets && node.anchorTargets.length > 0
        ? node.anchorTargets
        : [{ entityId: entity.id, centerIso }];

    const glassTopFace = pointsToSvgPath(extrudeTopFace(rect, glassThickness), true);
    const glassLeftRim = pointsToSvgPath(
      [
        toIso(rect.x, rect.y + rect.height, glassThickness),
        toIso(rect.x + rect.width, rect.y + rect.height, glassThickness),
        toIso(rect.x + rect.width, rect.y + rect.height, 0),
        toIso(rect.x, rect.y + rect.height, 0),
      ],
      true,
    );
    const glassRightRim = pointsToSvgPath(
      [
        toIso(rect.x + rect.width, rect.y + rect.height, glassThickness),
        toIso(rect.x + rect.width, rect.y, glassThickness),
        toIso(rect.x + rect.width, rect.y, 0),
        toIso(rect.x + rect.width, rect.y + rect.height, 0),
      ],
      true,
    );
    const innerGuideFace = pointsToSvgPath(
      extrudeTopFace(insetRect(rect, 7, 6), glassThickness + 0.15),
      true,
    );

    const glassChildren = previewChildren.slice(0, 4);
    const glassTileSlots: Rect2D[] =
      glassChildren.length <= 1
        ? [subRectFrac(rect, 0.14, 0.24, 0.72, 0.56)]
        : glassChildren.length === 2
          ? [
              subRectFrac(rect, 0.08, 0.24, 0.4, 0.58),
              subRectFrac(rect, 0.52, 0.24, 0.4, 0.58),
            ]
          : [
              subRectFrac(rect, 0.08, 0.2, 0.4, 0.32),
              subRectFrac(rect, 0.52, 0.2, 0.4, 0.32),
              subRectFrac(rect, 0.08, 0.57, 0.4, 0.32),
              subRectFrac(rect, 0.52, 0.57, 0.4, 0.32),
            ];

    // Floating counter-transformed `[TAG · SHORT LABEL +N 🔍]` callout pill
    const showGlassCallout =
      (showCalloutLabels && zoomScale >= LOD_SUBTITLE_MIN_SCALE) || isElevated;
    const hasGlassPillContent =
      showGlassCallout || isMutated || Boolean(stepSequenceNumbers && stepSequenceNumbers.length > 0);
    if (!showBody && !hasGlassPillContent) {
      return null;
    }

    const glassCalloutLabel = truncateText(rawShortLabel.toUpperCase(), 15);
    const glassCountText = canDrill ? `+${totalDescendantCount}` : '';
    const glassFontPx = 9.5;
    const glassPillFactor = lodLabelFactor(zoomScale, glassFontPx, 1.44, 10.0);
    const tagFontPx = 8.0;
    const tagChipW = Math.max(24, Math.ceil(glass.tag.length * 5.2) + 10);
    const labelTextW = Math.ceil(glassCalloutLabel.length * 5.85) + 6;
    const countPillW = glassCountText ? Math.max(21, glassCountText.length * 5.4 + 8) : 0;
    const zoomIconW = canDrill ? 14 : 0;
    const glassPillH = 21;
    const glassPillW =
      14 +
      tagChipW +
      8 +
      labelTextW +
      (countPillW > 0 ? countPillW + 4 : 0) +
      zoomIconW +
      specDotsSectionW +
      6;

    const glassPillAnchor = getMacroNodeCalloutAnchorIso(rect, {
      isFloatingGlassPlane: true,
      layerKind,
    });

    const activeStrokeColor = lensGlowColor
      ? lensGlowColor
      : isFocused
        ? '#FBBF24'
        : compareRole
          ? COMPARE_THEME[compareRole]
          : glass.stroke;

    const glassBodyOpacity = isPreviewAdd
      ? 0.92
      : isPreviewBypass
        ? isStackBypassed
          ? 0.36
          : 0.78
        : isStackBypassed
          ? isSelected
            ? 0.52
            : isHovered
              ? 0.44
              : 0.18
          : traceDimmed
            ? 0.24
            : isDimmed
              ? 0.36
              : 1;
    const glassPillOpacity = hasStackPreview
      ? 1
      : isStackBypassed
        ? isSelected
          ? 0.88
          : isHovered
            ? 0.96
            : 0.22
        : traceDimmed
          ? 0.34
          : isDimmed
            ? 0.36
            : 1;
    const glassBodyFilter =
      isStackBypassed && !isPreviewAdd
        ? isHovered || isSelected
          ? 'saturate(0.38)'
          : 'saturate(0.14)'
        : undefined;

    return (
      <g
        data-entity-id={showBody ? entity.id : undefined}
        data-block-pill-id={showPill ? entity.id : undefined}
        data-entity-kind={showBody ? visualKind : undefined}
        data-entity-type-badge={showBody ? kindMeta.typeBadge : undefined}
        data-type-badge={kindMeta.typeBadge}
        data-non-physical={isNonPhysicalVisual ? 'true' : undefined}
        data-macro-assembly={showBody ? 'true' : undefined}
        data-floating-glass={showBody ? 'true' : undefined}
        data-elevation-tier={activeTier}
        data-layer-kind={layerKind}
        data-stack-state={stackState !== 'none' ? stackState : undefined}
        data-stack-preview={hasStackPreview ? stackPreviewState : undefined}
        data-io-focused={showBody && isFocused ? 'true' : undefined}
        data-io-active={showBody && isActive ? 'true' : undefined}
        data-lens-badge={lensBadgeNumber != null ? lensBadgeNumber : undefined}
        data-collapsed={showBody && canDrill ? 'true' : undefined}
        data-preview-count={
          showBody && previewChildren.length > 0 ? previewChildren.length : undefined
        }
        style={{
          cursor: 'pointer',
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
        {/* Vertical Dashed Alignment Projection Beams down onto Solid Physical PCBs */}
        {showBody && (
          <g
            pointerEvents="none"
            data-iso-ui="glass-projection-beams"
            style={{ opacity: glassBodyOpacity, transition: 'opacity 220ms ease' }}
          >
            {anchors.map((anchor, aIdx) => {
              const topPt = resolveGlassBeamTopIso(anchor.centerIso, rect);
              const topY = topPt.y + sheetLiftY;
              return (
                <React.Fragment key={`${anchor.entityId}-${aIdx}`}>
                  {isElevated && (
                    <line
                      x1={topPt.x}
                      y1={topY}
                      x2={anchor.centerIso.x}
                      y2={anchor.centerIso.y}
                      stroke={activeStrokeColor}
                      strokeWidth={4.2}
                      opacity={0.18}
                      strokeLinecap="round"
                    />
                  )}
                  <line
                    x1={topPt.x}
                    y1={topY}
                    x2={anchor.centerIso.x}
                    y2={anchor.centerIso.y}
                    stroke={activeStrokeColor}
                    strokeWidth={isElevated ? 1.8 : 1.35}
                    strokeDasharray="4 4"
                    opacity={isElevated ? 0.92 : 0.7}
                  />
                  {/* Subtle upper glass contact node */}
                  <circle
                    cx={topPt.x}
                    cy={topY}
                    r={2.3}
                    fill={activeStrokeColor}
                    opacity={0.85}
                  />
                  {/* Glowing anchor pin circle on the physical Z=0 ground floor */}
                  <circle
                    cx={anchor.centerIso.x}
                    cy={anchor.centerIso.y}
                    r={6.8}
                    fill={activeStrokeColor}
                    opacity={isElevated ? 0.28 : 0.16}
                  />
                  <circle
                    cx={anchor.centerIso.x}
                    cy={anchor.centerIso.y}
                    r={3.5}
                    fill={isDark ? '#0F172A' : '#FFFFFF'}
                    stroke={activeStrokeColor}
                    strokeWidth={1.55}
                  />
                  <circle
                    cx={anchor.centerIso.x}
                    cy={anchor.centerIso.y}
                    r={1.45}
                    fill={activeStrokeColor}
                  />
                </React.Fragment>
              );
            })}
          </g>
        )}

        {/* Elevated Translucent Frosted Holographic Isometric Glass Sheet & Pill */}
        <g
          transform={`translate(0, ${sheetLiftY.toFixed(1)})`}
          style={
            showBody
              ? {
                  filter: isFocused
                    ? 'drop-shadow(0 0 14px rgba(245, 158, 11, 0.55))'
                    : isSelected || isHovered || isActive
                      ? `drop-shadow(0 6px 14px ${glass.glow})`
                      : undefined,
                }
              : undefined
          }
        >
          {showBody && (
            <g
              style={{
                opacity: glassBodyOpacity,
                filter: glassBodyFilter,
                transition: 'opacity 220ms ease, filter 220ms ease',
              }}
            >
              {/* Thin 4px frosted glass prism rim */}
              <path
                d={glassLeftRim}
                fill={glass.leftRimFill}
                stroke={activeStrokeColor}
                strokeWidth={0.85}
                strokeOpacity={0.78}
                strokeLinejoin="round"
              />
              <path
                d={glassRightRim}
                fill={glass.rightRimFill}
                stroke={activeStrokeColor}
                strokeWidth={0.85}
                strokeOpacity={0.78}
                strokeLinejoin="round"
              />

              {/* Translucent frosted holographic glass top diamond */}
              <path
                d={glassTopFace}
                fill={glass.topFill}
                stroke={activeStrokeColor}
                strokeWidth={isFocused ? 2.5 : isSelected || isHovered ? 2.0 : 1.6}
                strokeDasharray="6 4"
                strokeLinejoin="round"
              />

              {/* Subtle diagonal glass specular sheen */}
              <path
                d={glassTopFace}
                fill={`url(#${ISO_SHADER_IDS.glassSpecularSheen})`}
                pointerEvents="none"
              />

              {/* Inner architectural blueprint dashed reticle */}
              <path
                d={innerGuideFace}
                fill="none"
                stroke={activeStrokeColor}
                strokeWidth={0.7}
                strokeDasharray="3 3"
                opacity={0.34}
                pointerEvents="none"
              />

              {/* Etched Blueprint Wireframe Tiles inside the Glass Sheet (NO dark BGA chips!) */}
              {glassChildren.map((chip, idx) => {
                const slot = glassTileSlots[idx];
                if (!slot) return null;
                return (
                  <GlassBlueprintTile
                    key={chip.id}
                    rect={slot}
                    z={glassThickness + 0.3}
                    label={chip.label}
                    visualArchetype={chip.visualArchetype}
                    glass={glass}
                    title={`Inside ${entity.name}: ${chip.label} — click to drill inside`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(chip.id);
                      if (onDrillDown) {
                        onDrillDown(entity.id);
                      }
                    }}
                  />
                );
              })}

              {/* Nested hierarchical schematic frame when a logical plane exposes a single root */}
              {glassChildren.length <= 1 && layerKind === 'logical-plane' && (
                <path
                  d={pointsToSvgPath(
                    extrudeTopFace(subRectFrac(rect, 0.22, 0.32, 0.56, 0.4), glassThickness + 0.4),
                    true,
                  )}
                  fill="none"
                  stroke={glass.stroke}
                  strokeWidth={0.85}
                  strokeDasharray="3 2.5"
                  opacity={0.55}
                  pointerEvents="none"
                />
              )}

              {/* Active / Mutated Halo Perimeter */}
              {isMutated && (
                <path
                  d={glassTopFace}
                  fill="none"
                  stroke={mutationColor}
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  className="iso-mutation-ring"
                  pointerEvents="none"
                />
              )}

              {/* Vivid Spec Lens Glow Outline on Floating Glass Rim */}
              {lensGlowColor && (
                <path
                  d={glassTopFace}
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

              {/* Crisp I/O Trace Focus Outline on Floating Glass Rim */}
              {!lensGlowColor && isTraceFocus && (
                <path
                  d={glassTopFace}
                  fill="none"
                  stroke={isDark ? '#F8FAFC' : '#0F172A'}
                  strokeWidth={2.6}
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              )}
            </g>
          )}

          {/* Soft dashed perimeter hint for bypassed floating glass planes */}
          {showBody && isStackBypassed && !hasStackPreview && (
            <path
              data-iso-ui="bypassed-perimeter"
              d={glassTopFace}
              fill="none"
              stroke={isHovered || isSelected ? '#F59E0B' : isDark ? '#94A3B8' : '#64748B'}
              strokeWidth={isHovered || isSelected ? 1.85 : 1.25}
              strokeDasharray="4.5 3.5"
              strokeLinejoin="round"
              opacity={isHovered || isSelected ? 0.92 : 0.38}
              pointerEvents="none"
            />
          )}

          {/* Live Stack Builder hover preview overlay (green pulsing add / amber dashed bypass) */}
          {showBody && isPreviewAdd && (
            <g pointerEvents="none" data-iso-ui="stack-preview-outline" data-stack-preview-kind="add">
              <path
                d={glassTopFace}
                fill={isDark ? 'rgba(52, 211, 153, 0.12)' : 'rgba(16, 185, 129, 0.1)'}
                stroke={isDark ? '#34D399' : '#10B981'}
                strokeWidth={5.2}
                strokeLinejoin="round"
                opacity={0.28}
                className="iso-preview-add-pulse"
              />
              <path
                d={glassTopFace}
                fill="none"
                stroke={isDark ? '#34D399' : '#059669'}
                strokeWidth={2.4}
                strokeLinejoin="round"
                className="iso-preview-add-pulse"
                style={{
                  filter: `drop-shadow(0 0 8px ${hexToRgba(isDark ? '#34D399' : '#10B981', 0.65)})`,
                }}
              />
            </g>
          )}
          {showBody && isPreviewBypass && (
            <g pointerEvents="none" data-iso-ui="stack-preview-outline" data-stack-preview-kind="bypass">
              <path
                d={glassTopFace}
                fill={isDark ? 'rgba(251, 191, 36, 0.1)' : 'rgba(245, 158, 11, 0.09)'}
                stroke={isDark ? '#FBBF24' : '#D97706'}
                strokeWidth={2.35}
                strokeDasharray="6 3.5"
                strokeLinejoin="round"
                opacity={0.96}
              />
            </g>
          )}

          {/* Sleek Counter-Transformed Floating `[TAG · SHORT LABEL +N 🔍]` Callout Pill */}
          {showPill && showGlassCallout && (
            <g
              data-iso-ui="cad-callout-pill"
              data-glass-callout-pill="true"
              transform={`${getCadCounterTransform(glassPillAnchor.x, glassPillAnchor.y, cadViewPreset)} scale(${glassPillFactor.toFixed(3)}) translate(${(-glassPillW * 0.5).toFixed(1)}, ${(-glassPillH * 0.5).toFixed(1)})`}
              style={{ opacity: glassPillOpacity, transition: 'opacity 220ms ease' }}
            >
              {/* Spec Lens Numbered Square Marker (`1..N`) cleanly anchored at left side of glass pill */}
              {lensBadgeNumber != null && lensGlowColor && (
                <g transform={`translate(-22, ${(glassPillH * 0.5 - 9).toFixed(1)})`} pointerEvents="none">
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
                width={glassPillW}
                height={glassPillH}
                rx={glassPillH * 0.5}
                fill={
                  isFocused
                    ? '#0F172A'
                    : isTraceFocus && !lensGlowColor
                      ? isDark
                        ? '#F8FAFC'
                        : '#0F172A'
                      : isDark
                        ? 'rgba(15, 23, 42, 0.94)'
                        : 'rgba(255, 255, 255, 0.96)'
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
                        : activeStrokeColor
                }
                strokeWidth={
                  hasStackPreview
                    ? 2.0
                    : lensGlowColor
                      ? 2.0
                      : isFocused
                        ? 2.0
                        : isSelected || isHovered
                          ? 1.7
                          : 1.3
                }
                strokeDasharray={
                  isPreviewBypass
                    ? '4 2.5'
                    : isPreviewAdd
                      ? undefined
                      : isStackBypassed
                        ? '3.5 2.5'
                        : isFocused || isSelected || lensGlowColor || isTraceFocus
                          ? undefined
                          : '4 2'
                }
                style={{
                  filter: lensGlowColor
                    ? `drop-shadow(0 3px 10px ${hexToRgba(lensGlowColor, 0.42)})`
                    : isDark
                      ? `drop-shadow(0 3px 10px ${glass.glow})`
                      : 'drop-shadow(0 3px 8px rgba(15, 23, 42, 0.14))',
                }}
              />

              {isFocused ? (
                <text
                  x={8.5}
                  y={glassPillH * 0.5 + 3.4}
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
                  cy={glassPillH * 0.5}
                  r={3.0}
                  fill={compareRole ? COMPARE_THEME[compareRole] : glass.accentDot}
                />
              )}

              {/* Colored Layer Tag Chip (SW / PROTOCOL / LOGICAL / SPEC / OOB & SEC) */}
              <g transform={`translate(14.5, ${(glassPillH * 0.5 - 6.8).toFixed(1)})`}>
                <rect
                  x={0}
                  y={0}
                  width={tagChipW}
                  height={13.6}
                  rx={6.8}
                  fill={isFocused ? 'rgba(251, 191, 36, 0.24)' : glass.pillBadgeBg}
                />
                <text
                  x={tagChipW * 0.5}
                  y={9.5}
                  textAnchor="middle"
                  fill={isFocused ? '#FEF08A' : glass.pillBadgeText}
                  fontSize={tagFontPx}
                  fontWeight={800}
                  letterSpacing="0.04em"
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  {glass.tag}
                </text>
              </g>

              <text
                x={14.5 + tagChipW + 4.5}
                y={glassPillH * 0.5 + 3.3}
                fill={
                  isFocused
                    ? '#FEF08A'
                    : isTraceFocus && !lensGlowColor
                      ? isDark
                        ? '#0F172A'
                        : '#FFFFFF'
                      : isDark
                        ? '#F8FAFC'
                        : '#0F172A'
                }
                fontSize={glassFontPx}
                fontWeight={700}
                letterSpacing="0.025em"
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {`· ${glassCalloutLabel}`}
              </text>

              {canDrill && (
                <g
                  transform={`translate(${14.5 + tagChipW + 8 + labelTextW + 1}, ${(glassPillH * 0.5 - 6.8).toFixed(1)})`}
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
                    fontSize={7.9}
                    fontWeight={700}
                    fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                  >
                    {glassCountText}
                  </text>
                  <g transform={`translate(${countPillW - 1}, 2.3)`}>
                    <ZoomIn
                      size={9}
                      strokeWidth={2.3}
                      color={isFocused ? '#FBBF24' : glass.stroke}
                    />
                  </g>
                </g>
              )}

              {/* Governing Spec Color Dots (up to 4) cleanly aligned at right end of glass pill */}
              {visibleSpecDots.length > 0 && (
                <g
                  data-iso-ui="spec-dots"
                  transform={`translate(${14.5 + tagChipW + 8 + labelTextW + (countPillW > 0 ? countPillW + 4 : 0) + zoomIconW + 3}, ${(glassPillH * 0.5).toFixed(1)})`}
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
              {/* Crisp amber BYPASSED badge on hover/selection of bypassed floating plane */}
              {isStackBypassed && !hasStackPreview && (isHovered || isSelected) && (
                <g
                  data-iso-ui="bypassed-badge"
                  transform={`translate(${(glassPillW * 0.5 - 29).toFixed(1)}, -15.5)`}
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
              {/* Crisp + / − preview tag when hovering an option in the Stack Builder */}
              {hasStackPreview && (
                <g
                  data-iso-ui="stack-preview-tag"
                  data-stack-preview-kind={stackPreviewState}
                  transform={`translate(${(glassPillW - 2).toFixed(1)}, -2)`}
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
          )}
          {/* Standalone + / − preview tag when callout labels are toggled off */}
          {showPill && !showGlassCallout && hasStackPreview && (
            <g
              data-iso-ui="stack-preview-tag"
              data-stack-preview-kind={stackPreviewState}
              transform={`${getCadCounterTransform(glassPillAnchor.x, glassPillAnchor.y, cadViewPreset)} scale(${glassPillFactor.toFixed(3)})`}
              pointerEvents="none"
            >
              <circle
                cx={0}
                cy={0}
                r={8.5}
                fill={isPreviewAdd ? '#059669' : '#D97706'}
                stroke={isDark ? '#0F172A' : '#FFFFFF'}
                strokeWidth={1.5}
              />
              <text
                x={0}
                y={4}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={12}
                fontWeight={900}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {isPreviewAdd ? '+' : '−'}
              </text>
            </g>
          )}

          {/* Step Sequence Trail Numbers next to lifted Glass Callout Pill */}
          {showPill && stepSequenceNumbers && stepSequenceNumbers.length > 0 && (
            <g
              transform={`${getCadCounterTransform(glassPillAnchor.x, glassPillAnchor.y, cadViewPreset)} translate(${((glassPillW * 0.5 + 10) * glassPillFactor).toFixed(1)}, 0) scale(${mutBadgeFactor.toFixed(3)})`}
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
                        : glass.accentDot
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

          {/* Compact Mutated Badge on lifted Glass Sheet */}
          {showPill && isMutated && (
            <g
              data-iso-ui="mutation-badge"
              transform={`${getCadCounterTransform(centerIso.x, centerIso.y + 18, cadViewPreset)} scale(${mutBadgeFactor.toFixed(3)})`}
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
  }

  const pcb = resolvePcbSubstrateMaterial(entity, theme);
  const macroPcbThickness = isPhysicalInterconnect ? 10 : 12;

  /* ----------------------------------------------------------------------- */
  /* Separate Floating Software Children from Physical Silicon Chips on PCB  */
  /* ----------------------------------------------------------------------- */
  const isSoftwarePreviewChild = (ch: IsoPreviewChild) =>
    ch.layerKind === 'software-plane' || ch.visualArchetype === 'software-stack';

  const floatingSwChildren =
    isMacroAssembly && layerKind === 'physical-chassis'
      ? previewChildren.filter(isSoftwarePreviewChild)
      : [];
  const hasMiniSwGlass = floatingSwChildren.length > 0 && showSpecLayers;
  const physicalChildrenPool =
    floatingSwChildren.length > 0
      ? previewChildren.filter((ch) => !isSoftwarePreviewChild(ch))
      : previewChildren;
  const displayPhysicalChips = isMacroAssembly
    ? selectRepresentativePhysicalChips(physicalChildrenPool, 5)
    : previewChildren;

  /* ----------------------------------------------------------------------- */
  /* Open-Top L1 Macro Board Sub-Chip Mounting Sites (NO covering heatsink!) */
  /* ----------------------------------------------------------------------- */
  const macroHeroRect = isMacroAssembly
    ? subRectFrac(rect, 0.08, 0.14, 0.44, 0.72)
    : rect;

  const macroSubChipSlots: Rect2D[] = isMacroAssembly
    ? displayPhysicalChips.length <= 3
      ? [
          subRectFrac(rect, 0.57, 0.12, 0.36, 0.22),
          subRectFrac(rect, 0.57, 0.4, 0.36, 0.22),
          subRectFrac(rect, 0.57, 0.68, 0.36, 0.22),
        ]
      : displayPhysicalChips.length === 4
        ? [
            subRectFrac(rect, 0.57, 0.12, 0.17, 0.34),
            subRectFrac(rect, 0.77, 0.12, 0.16, 0.34),
            subRectFrac(rect, 0.57, 0.52, 0.17, 0.34),
            subRectFrac(rect, 0.77, 0.52, 0.16, 0.34),
          ]
        : [
            subRectFrac(rect, 0.57, 0.12, 0.17, 0.24),
            subRectFrac(rect, 0.77, 0.12, 0.16, 0.24),
            subRectFrac(rect, 0.57, 0.4, 0.17, 0.24),
            subRectFrac(rect, 0.77, 0.4, 0.16, 0.24),
            subRectFrac(rect, 0.57, 0.68, 0.36, 0.2),
          ]
    : [];

  // Physical-Interconnect Bridge Sub-Assemblies (Switch/Retimer Silicon + Card-Edge Slot)
  const bridgeSwitchRect = isPhysicalInterconnect
    ? subRectFrac(rect, 0.09, 0.18, 0.42, 0.64)
    : rect;
  const bridgeSlotHousingRect = isPhysicalInterconnect
    ? subRectFrac(rect, 0.62, 0.11, 0.28, 0.78)
    : rect;
  const bridgeSlotTrenchRect = isPhysicalInterconnect
    ? subRectFrac(bridgeSlotHousingRect, 0.28, 0.1, 0.44, 0.8)
    : rect;

  // Floating Mini-SW Glass Plate Geometry over Physical Host PCB
  const miniSwLiftY =
    -(44 + explodeFactor * 68) * (cadViewPreset === 'side-stack' ? 1.55 : 1);
  const miniSwPlateRect = hasMiniSwGlass ? subRectFrac(rect, 0.08, 0.08, 0.78, 0.54) : rect;
  const miniSwGlass = hasMiniSwGlass
    ? resolveFloatingGlassMaterial('software-plane', entity.planeTags, theme)
    : null;
  const miniSwTotalChildren = floatingSwChildren.reduce((acc, ch) => acc + ch.childCount, 0);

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
  const nickelTopFill = `url(#${ISO_SHADER_IDS.nickelTop}) ${isDark ? '#CBD5E1' : '#E2E8F0'}`;
  const nickelLeftFill = `url(#${ISO_SHADER_IDS.nickelLeft}) ${isDark ? '#94A3B8' : '#CBD5E1'}`;
  const nickelRightFill = `url(#${ISO_SHADER_IDS.nickelRight}) ${isDark ? '#64748B' : '#94A3B8'}`;

  /* ----------------------------------------------------------------------- */
  /* Sleek Floating White `• LABEL` 3D Callout Pill Positioning              */
  /* ----------------------------------------------------------------------- */
  const isFloorBlock = Boolean(node.isStackedFloor);
  const floorLiftY = isFloorBlock
    ? computeStackFloorLiftY(node.stackFloorLevel, node.stackFloorHeight, explodeFactor, cadViewPreset)
    : 0;
  const localExplode = isFloorBlock ? 0 : explodeFactor;

  const isUnifiedBlock = Boolean(node.isUnifiedBlock);
  const isTopDownBlock = !isMacroAssembly && cadViewPreset === 'top-down';
  const showFloatingCallout =
    (showCalloutLabels && zoomScale >= LOD_SUBTITLE_MIN_SCALE) || isElevated;
  const showUnifiedMetaDetails =
    isUnifiedBlock && (zoomScale >= 0.45 || isHovered || isSelected || isFocused);
  const visibleKpiChips = showUnifiedMetaDetails
    ? headlineMetrics.slice(0, 2).map((metric) => ({
        metric,
        text: formatCompactMetricChip(metric),
        color: METRIC_CATEGORY_COLORS[metric.category] ?? '#0284C7',
      }))
    : [];
  const visibleSpecMicroTag =
    showUnifiedMetaDetails && primarySpecBadge ? primarySpecBadge : null;

  const calloutText = truncateText(
    isUnifiedBlock ? rawShortLabel : rawShortLabel.toUpperCase(),
    isUnifiedBlock
      ? 22
      : isMacroAssembly
        ? 16
        : isFloorBlock
          ? 13
          : isTopDownBlock
            ? canDrill
              ? 12
              : 14
            : 15,
  );
  const countText = canDrill ? `+${totalDescendantCount}` : '';
  const calloutFontPx = isUnifiedBlock ? 9.6 : isMacroAssembly ? 10.2 : isFloorBlock ? 9.8 : 9.3;
  const rawCalloutFactor = lodLabelFactor(
    zoomScale,
    calloutFontPx,
    isUnifiedBlock ? 1.42 : isMacroAssembly ? 1.45 : isFloorBlock ? 1.45 : 1.38,
    isUnifiedBlock ? 9.8 : isMacroAssembly ? 10.4 : isFloorBlock ? 10.6 : 9.4,
  );

  const labelTextW =
    Math.ceil(calloutText.length * (isUnifiedBlock ? 5.9 : isMacroAssembly ? 6.25 : isFloorBlock ? 5.95 : 5.75)) + 6;
  const showTypeBadge = !isMacroAssembly;
  const typeBadgeStyle = ENTITY_TYPE_BADGE_STYLES[kindMeta.typeBadge];
  const typeBadgeW = showTypeBadge
    ? Math.max(18, Math.ceil(kindMeta.typeBadge.length * 4.6) + 8)
    : 0;
  const leadingContentX = showTypeBadge ? 5.5 + typeBadgeW + 4.5 : 15.5;
  const specTagW = visibleSpecMicroTag
    ? Math.max(32, Math.ceil(visibleSpecMicroTag.shortTag.length * 4.8) + 10)
    : 0;
  const countPillW = countText ? Math.max(22, countText.length * 5.6 + 8) : 0;
  const zoomIconW = canDrill ? 15 : 0;
  const effectiveSpecDotsW = (isFloorBlock || isTopDownBlock) && !isElevated ? 0 : specDotsSectionW;
  const topRowW =
    leadingContentX +
    labelTextW +
    (specTagW > 0 ? specTagW + 5 : 0) +
    (countPillW > 0 ? countPillW + 4 : 0) +
    zoomIconW +
    effectiveSpecDotsW +
    6;
  const visibleAnchorChip =
    showUnifiedMetaDetails && isNonPhysicalVisual && hardwareAnchorLabel
      ? `↳ ${truncateText(hardwareAnchorLabel, 16)}`
      : null;
  const visibleMemRegionChips =
    showUnifiedMetaDetails && kindMeta.typeBadge === 'MEM' && embeddedMemoryRegions.length > 0
      ? embeddedMemoryRegions.slice(0, 3)
      : [];
  const kpiChipLayouts = visibleKpiChips.map((chip) => ({
    ...chip,
    width: Math.max(44, Math.ceil(chip.text.length * 4.75) + 16),
  }));
  const anchorChipW = visibleAnchorChip
    ? Math.max(48, Math.ceil(visibleAnchorChip.length * 4.7) + 12)
    : 0;
  const memRegionChipLayouts = visibleMemRegionChips.map((reg) => ({
    ...reg,
    shortLabel: truncateText(reg.label, 12),
    width: Math.max(38, Math.ceil(truncateText(reg.label, 12).length * 4.55) + 14),
  }));
  const hasSecondaryPillRow =
    kpiChipLayouts.length > 0 || anchorChipW > 0 || memRegionChipLayouts.length > 0;
  const kpiRowW = hasSecondaryPillRow
    ? 8 +
      kpiChipLayouts.reduce((sum, c) => sum + c.width + 4, 0) +
      (anchorChipW > 0 ? anchorChipW + 4 : 0) +
      (kpiChipLayouts.length === 0 && memRegionChipLayouts.length > 0
        ? memRegionChipLayouts.reduce((sum, r) => sum + r.width + 4, 0)
        : 0) +
      4
    : 0;
  const calloutW = Math.max(topRowW, kpiRowW);
  const calloutH = hasSecondaryPillRow
    ? 35
    : isUnifiedBlock
      ? 21
      : isMacroAssembly
        ? 21
        : isFloorBlock
          ? 18.5
          : 19.5;
  const topRowCenterY = hasSecondaryPillRow ? 10.5 : calloutH * 0.5;
  // In Top-Down PCB mode, strictly clamp pill width to column footprint + safe gutter so adjacent pills NEVER touch!
  const maxTopDownPillW = rect.width + 32;
  const calloutFactor =
    isTopDownBlock && !isElevated
      ? Math.min(rawCalloutFactor, maxTopDownPillW / Math.max(1, calloutW))
      : rawCalloutFactor;

  const componentTopZ = isMacroAssembly
    ? isPhysicalInterconnect
      ? macroPcbThickness + 22
      : macroPcbThickness + (isStackedCube ? 30 : 20) + localExplode * 26
    : archetype === 'dram-dimm'
      ? 42 + localExplode * 20
      : archetype === 'container-pod'
        ? 23 + localExplode * 22
        : archetype === 'vm-instance' || archetype === 'hypervisor-slab'
          ? 20 + localExplode * 24
          : isNonPhysicalVisual
            ? 22 + localExplode * 30
            : 17 + localExplode * 32;

  // All Z=0 L1 macro assemblies anchor their callout pill cleanly on the unobstructed front-south
  // rim apron; Top-Down PCB blocks center dead-on over their column to guarantee symmetrical gutter clearance.
  const calloutAnchor = isMacroAssembly
    ? getMacroNodeCalloutAnchorIso(rect, { isFloatingGlassPlane: false, layerKind })
    : isTopDownBlock
      ? toIso(rect.x + rect.width * 0.5, rect.y + rect.height * 0.36, componentTopZ + 8)
      : toIso(
          rect.x + rect.width * 0.42,
          rect.y + rect.height * 0.38,
          componentTopZ + 8,
        );

  const deckZ = isMacroAssembly ? macroPcbThickness : 0.6;
  const footprintOutlinePath = pointsToSvgPath(extrudeTopFace(insetRect(rect, 1), deckZ), true);

  const hasGroundPillContent =
    showFloatingCallout ||
    isMutated ||
    hasStackPreview ||
    Boolean(stepSequenceNumbers && stepSequenceNumbers.length > 0);
  if (!showBody && !hasGroundPillContent) {
    return null;
  }

  const groundBodyOpacity = isPreviewAdd
    ? 0.92
    : isPreviewBypass
      ? isStackBypassed
        ? 0.36
        : 0.78
      : isStackBypassed
        ? isSelected
          ? 0.52
          : isHovered
            ? 0.44
            : 0.18
        : traceDimmed
          ? 0.24
          : isDimmed
            ? 0.58
            : 1;
  const groundPillOpacity = hasStackPreview
    ? 1
    : isStackBypassed
      ? isSelected
        ? 0.88
        : isHovered
          ? 0.96
          : 0.22
      : traceDimmed
        ? 0.34
        : isDimmed
          ? 0.58
          : 1;
  const groundBodyFilter =
    isStackBypassed && !isPreviewAdd
      ? isHovered || isSelected
        ? 'saturate(0.38)'
        : 'saturate(0.14)'
      : undefined;

  return (
    <g
      data-entity-id={showBody ? entity.id : undefined}
      data-block-pill-id={showPill ? entity.id : undefined}
      data-entity-kind={showBody ? visualKind : undefined}
      data-entity-type-badge={showBody ? kindMeta.typeBadge : undefined}
      data-type-badge={kindMeta.typeBadge}
      data-non-physical={isNonPhysicalVisual ? 'true' : undefined}
      data-macro-assembly={showBody && isMacroAssembly ? 'true' : undefined}
      data-elevation-tier={elevationTier}
      data-layer-kind={layerKind}
      data-pcb-kind={showBody && isMacroAssembly ? pcb.kind : undefined}
      data-stack-state={stackState !== 'none' ? stackState : undefined}
      data-stack-preview={hasStackPreview ? stackPreviewState : undefined}
      data-io-focused={showBody && isFocused ? 'true' : undefined}
      data-io-active={showBody && isActive ? 'true' : undefined}
      data-lens-badge={lensBadgeNumber != null ? lensBadgeNumber : undefined}
      data-collapsed={showBody && canDrill ? 'true' : undefined}
      data-preview-count={
        showBody && previewChildren.length > 0 ? previewChildren.length : undefined
      }
      data-stack-floor-level={
        isFloorBlock && typeof node.stackFloorLevel === 'number' ? node.stackFloorLevel : undefined
      }
      transform={
        Math.abs(floorLiftY) > 0.05 ? `translate(0, ${floorLiftY.toFixed(1)})` : undefined
      }
      style={{
        cursor: 'pointer',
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
          transform: isStackBypassed
            ? 'translateY(0px)'
            : isFocused
              ? 'translateY(-6px)'
              : isElevated
                ? 'translateY(-4px)'
                : 'translateY(0px)',
          transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
          filter:
            showBody && !isStackBypassed
              ? lensGlowColor
                ? `drop-shadow(0 0 12px ${hexToRgba(lensGlowColor, 0.52)})`
                : isFocused
                  ? 'drop-shadow(0 8px 16px rgba(245, 158, 11, 0.5))'
                  : isSelected
                    ? `drop-shadow(0 7px 14px ${hexToRgba(baseColor, 0.42)})`
                    : undefined
              : undefined,
        }}
      >
        {/* ================================================================= */}
        {/* SPECIAL PHYSICAL-INTERCONNECT BRIDGE (Switch + Reinforced Slot) */}
        {/* ================================================================= */}
        {showBody && (
          <g
            style={{
              opacity: groundBodyOpacity,
              filter: groundBodyFilter,
              transition: 'opacity 220ms ease, filter 220ms ease',
            }}
          >
            {isPhysicalInterconnect ? (
          <>
            {/* Soft studio shadow beneath the interconnect bridge */}
            <path
              d={pointsToSvgPath(extrudeTopFace(insetRect(rect, -2.5), -4.5), true)}
              fill={isDark ? 'rgba(2, 6, 23, 0.42)' : 'rgba(15, 23, 42, 0.10)'}
              opacity={xrayMode ? 0.12 : 1}
            />
            <path
              d={pointsToSvgPath(extrudeTopFace(rect, -1.2), true)}
              fill={isDark ? 'rgba(2, 6, 23, 0.55)' : 'rgba(15, 23, 42, 0.15)'}
              opacity={xrayMode ? 0.14 : 1}
            />

            {/* Compact Interconnect Backplane PCB Strip */}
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

            {/* Internal copper lane laminate stripe */}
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
                stroke="#D97706"
                strokeWidth={0.95}
                opacity={0.8}
              />
            )}

            {/* Burnished Copper Multi-Lane Differential Traces Spanning West -> Switch -> Slot */}
            {[0.24, 0.38, 0.52, 0.66, 0.78].map((vf, idx) => {
              const pWest = toIso(rect.x + 2, rect.y + rect.height * vf, macroPcbThickness + 0.35);
              const pEast = toIso(
                bridgeSlotHousingRect.x + 2,
                rect.y + rect.height * vf,
                macroPcbThickness + 0.35,
              );
              return (
                <line
                  key={`lane-${idx}`}
                  x1={pWest.x}
                  y1={pWest.y}
                  x2={pEast.x}
                  y2={pEast.y}
                  stroke="#D97706"
                  strokeWidth={1.65}
                  opacity={0.9}
                  pointerEvents="none"
                />
              );
            })}

            {/* Golden Ingress Contact Pads on West Edge */}
            {!xrayMode &&
              [0.24, 0.38, 0.52, 0.66, 0.78].map((vf, idx) => (
                <path
                  key={`west-pad-${idx}`}
                  d={pointsToSvgPath(
                    extrudeTopFace(
                      {
                        x: rect.x + 1.2,
                        y: rect.y + rect.height * vf - 2.6,
                        width: 7.5,
                        height: 5.2,
                      },
                      macroPcbThickness + 0.4,
                    ),
                    true,
                  )}
                  fill={`url(#${ISO_SHADER_IDS.goldTop}) #FBBF24`}
                  stroke="#B45309"
                  strokeWidth={0.35}
                />
              ))}

            {/* Silver/Gunmetal Switch & Retimer FCBGA Silicon IC */}
            <g
              onClick={(e) => {
                e.stopPropagation();
                const swChip = previewChildren[0];
                onSelect(swChip ? swChip.id : entity.id);
                if (onDrillDown) onDrillDown(entity.id);
              }}
              style={{ cursor: onDrillDown ? 'zoom-in' : 'pointer' }}
            >
              <FullFootprintCadPackage
                archetype="switch-fabric"
                visualKind="silicon-hw"
                theme={theme}
                rect={bridgeSwitchRect}
                zBase={macroPcbThickness}
                label={previewChildren[0]?.label ?? rawShortLabel}
                specText={primarySpec}
                explodeFactor={explodeFactor}
                xrayMode={xrayMode}
                isHighlighted={isElevated}
                accentColor={baseColor}
              />
            </g>

            {/* Reinforced 3D Molded Card-Edge Connector Slot + 24K Gold Lane Contacts */}
            <g
              onClick={(e) => {
                e.stopPropagation();
                const slotChip = previewChildren.find(
                  (c) => c.visualArchetype === 'connector-phy',
                );
                onSelect(slotChip ? slotChip.id : entity.id);
                if (onDrillDown) onDrillDown(entity.id);
              }}
              style={{ cursor: onDrillDown ? 'zoom-in' : 'pointer' }}
            >
              {/* Metallic EMI Reinforcement Bracket */}
              <CadBox
                rect={insetRect(bridgeSlotHousingRect, -2.5, -2.5)}
                z0={macroPcbThickness}
                z1={macroPcbThickness + 4.4}
                topFill={nickelTopFill}
                leftFill={nickelLeftFill}
                rightFill={nickelRightFill}
                stroke="#94A3B8"
                strokeWidth={0.65}
              />
              {/* Molded 3D Reinforced Card-Edge Housing (Satin Gunmetal in Light, Dark Epoxy in Dark) */}
              <CadBox
                rect={bridgeSlotHousingRect}
                z0={macroPcbThickness}
                z1={macroPcbThickness + 14.5}
                topFill={subIcTopFill}
                leftFill={subIcLeftFill}
                rightFill={subIcRightFill}
                stroke={isElevated ? baseColor : subIcStroke}
                strokeWidth={0.95}
                specularColor="rgba(255, 255, 255, 0.5)"
                xray={xrayMode}
              />
              {/* Longitudinal Card-Edge Slot Trench */}
              <CadBox
                rect={bridgeSlotTrenchRect}
                z0={macroPcbThickness + 14.5}
                z1={macroPcbThickness + 14.8}
                topFill={isDark ? '#0B0F17' : '#334155'}
                leftFill="#334155"
                rightFill="#1E293B"
                stroke="#64748B"
                strokeWidth={0.55}
                specular={false}
              />
              {/* Twin Rows of 24K Gold Card-Edge Lane Contacts & East Exit Pins */}
              {[0.14, 0.26, 0.38, 0.5, 0.62, 0.74, 0.86].map((vf, idx) => {
                const pinY = bridgeSlotTrenchRect.y + bridgeSlotTrenchRect.height * vf;
                const pTopL = toIso(
                  bridgeSlotTrenchRect.x + bridgeSlotTrenchRect.width * 0.28,
                  pinY,
                  macroPcbThickness + 15.0,
                );
                const pTopR = toIso(
                  bridgeSlotTrenchRect.x + bridgeSlotTrenchRect.width * 0.72,
                  pinY,
                  macroPcbThickness + 15.0,
                );
                const pEastTail = toIso(
                  bridgeSlotHousingRect.x + bridgeSlotHousingRect.width + 2.2,
                  pinY,
                  macroPcbThickness + 0.8,
                );
                return (
                  <React.Fragment key={`slot-pin-${idx}`}>
                    <circle cx={pTopL.x} cy={pTopL.y} r={1.25} fill="#FBBF24" />
                    <circle cx={pTopR.x} cy={pTopR.y} r={1.25} fill="#F59E0B" />
                    <ellipse
                      cx={pEastTail.x}
                      cy={pEastTail.y}
                      rx={2.1}
                      ry={1.2}
                      fill="#FBBF24"
                      stroke="#B45309"
                      strokeWidth={0.35}
                    />
                  </React.Fragment>
                );
              })}
            </g>
          </>
        ) : isMacroAssembly ? (
          /* ================================================================= */
          /* L1 HERO MACRO ASSEMBLY: Open-Top 3D Multi-Chip Physical PCB       */
          /* ================================================================= */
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

            {/* Theme-Aware 3D Multi-Layer PCB Board Base (Light Titanium/Mint/Teal in Light Mode!) */}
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

            {/* Gold Edge-Connector Fingers on Storage / Accelerator Boards */}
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

            {/* Burnished Copper Microstrip Traces on the PCB connecting Hero Package to Physical Sub-ICs */}
            {displayPhysicalChips.slice(0, 5).map((chip, idx) => {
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
              stateVisualKind={entity.defaultStateVisual?.kind}
              isStackedCube={isStackedCube}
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

            {/* Uncovered Clickable 3D Physical Sub-Module ICs & PLP Tantalum Caps on Right Stage */}
            {displayPhysicalChips.slice(0, 5).map((chip, idx) => {
              const slot = macroSubChipSlots[idx];
              if (!slot) return null;
              const chipArch = chip.visualArchetype;
              const isPowerSlot =
                chipArch === 'capacitor-pmic' ||
                (idx === 4 && pcb.kind === 'emerald-storage' && !chipArch);
              const isGpuSlot = chipArch === 'gpu-accelerator';
              const isRootComplexSlot = chipArch === 'root-complex';
              const isDramSlot = chipArch === 'dram-dimm';
              const isFlashSlot = chipArch === 'nand-3d-stack' || chipArch === 'hbf-cube';
              const isBmcSlot = chipArch === 'bmc-module';
              const subLift = explodeFactor * (14 + (idx % 2) * 8);

              const chipTop = isPowerSlot
                ? `url(#${ISO_SHADER_IDS.tantalumTop}) #F59E0B`
                : isGpuSlot
                  ? isDark
                    ? '#115E59'
                    : '#0F766E'
                  : isRootComplexSlot
                    ? nickelTopFill
                    : isDramSlot
                      ? isDark
                        ? '#0369A1'
                        : '#0284C7'
                      : subIcTopFill;
              const chipLeft = isPowerSlot
                ? '#D97706'
                : isGpuSlot
                  ? '#134E4A'
                  : isRootComplexSlot
                    ? nickelLeftFill
                    : isDramSlot
                      ? '#1E3A5F'
                      : subIcLeftFill;
              const chipRight = isPowerSlot
                ? '#B45309'
                : isGpuSlot
                  ? '#042F2E'
                  : isRootComplexSlot
                    ? nickelRightFill
                    : isDramSlot
                      ? '#0F172A'
                      : subIcRightFill;
              const chipStroke = isPowerSlot
                ? '#92400E'
                : isBmcSlot
                  ? '#F59E0B'
                  : isFlashSlot
                    ? '#10B981'
                    : isGpuSlot
                      ? '#14B8A6'
                      : isDramSlot
                        ? '#38BDF8'
                        : subIcStroke;
              const chipHeight = isPowerSlot ? 7.8 : isFlashSlot ? 11.2 : 9.2;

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
                    z1={macroPcbThickness + subLift + chipHeight}
                    topFill={chipTop}
                    leftFill={chipLeft}
                    rightFill={chipRight}
                    stroke={chipStroke}
                    strokeWidth={0.8}
                    xray={xrayMode}
                  />
                  {/* Mirror Tensor Core Accent on Miniature GPU Sub-Chip */}
                  {isGpuSlot && !xrayMode && (
                    <CadBox
                      rect={insetRect(slot, slot.width * 0.22, slot.height * 0.22)}
                      z0={macroPcbThickness + subLift + chipHeight}
                      z1={macroPcbThickness + subLift + chipHeight + 2.4}
                      topFill={`url(#${ISO_SHADER_IDS.tensorDieTop}) #1E293B`}
                      leftFill="#334155"
                      rightFill="#1E293B"
                      stroke="#38BDF8"
                      strokeWidth={0.6}
                    />
                  )}
                  {!xrayMode && (
                    <IsoLidSilkscreen
                      lidRect={slot}
                      z={
                        macroPcbThickness +
                        subLift +
                        chipHeight +
                        (isGpuSlot ? 2.4 : 0)
                      }
                      primary={chip.label}
                      textColor={
                        isPowerSlot
                          ? '#451A03'
                          : isRootComplexSlot
                            ? '#1E293B'
                            : '#F8FAFC'
                      }
                      pin1Dot={!isPowerSlot && !isRootComplexSlot}
                      pin1Color={isBmcSlot ? '#F59E0B' : '#FBBF24'}
                    />
                  )}
                </g>
              );
            })}

            {/* Floating Mini-SW Glass Layer hovering directly over Physical Host PCB */}
            {hasMiniSwGlass && miniSwGlass && (
              <g data-mini-sw-glass="true">
                {/* Tiny vertical dashed alignment beams anchoring Mini-SW Glass onto PCB */}
                {[
                  [miniSwPlateRect.x + 12, miniSwPlateRect.y + miniSwPlateRect.height - 8],
                  [
                    miniSwPlateRect.x + miniSwPlateRect.width - 12,
                    miniSwPlateRect.y + miniSwPlateRect.height - 8,
                  ],
                  [miniSwPlateRect.x + miniSwPlateRect.width * 0.5, miniSwPlateRect.y + 10],
                ].map(([bx, by], bIdx) => {
                  const basePt = toIso(bx, by, macroPcbThickness + 4);
                  return (
                    <React.Fragment key={`mini-sw-beam-${bIdx}`}>
                      <line
                        x1={basePt.x}
                        y1={basePt.y + miniSwLiftY}
                        x2={basePt.x}
                        y2={basePt.y}
                        stroke={miniSwGlass.beamColor}
                        strokeWidth={1.15}
                        strokeDasharray="3.5 3.5"
                        opacity={0.72}
                        pointerEvents="none"
                      />
                      <circle
                        cx={basePt.x}
                        cy={basePt.y}
                        r={2.5}
                        fill={isDark ? '#0F172A' : '#FFFFFF'}
                        stroke={miniSwGlass.beamColor}
                        strokeWidth={1.25}
                        pointerEvents="none"
                      />
                    </React.Fragment>
                  );
                })}

                <g transform={`translate(0, ${miniSwLiftY.toFixed(1)})`}>
                  {/* Thin 3px frosted sky-blue glass rim + dashed holographic plate */}
                  <path
                    d={pointsToSvgPath(
                      [
                        toIso(
                          miniSwPlateRect.x,
                          miniSwPlateRect.y + miniSwPlateRect.height,
                          macroPcbThickness + 7,
                        ),
                        toIso(
                          miniSwPlateRect.x + miniSwPlateRect.width,
                          miniSwPlateRect.y + miniSwPlateRect.height,
                          macroPcbThickness + 7,
                        ),
                        toIso(
                          miniSwPlateRect.x + miniSwPlateRect.width,
                          miniSwPlateRect.y + miniSwPlateRect.height,
                          macroPcbThickness + 4,
                        ),
                        toIso(
                          miniSwPlateRect.x,
                          miniSwPlateRect.y + miniSwPlateRect.height,
                          macroPcbThickness + 4,
                        ),
                      ],
                      true,
                    )}
                    fill={miniSwGlass.leftRimFill}
                    stroke={miniSwGlass.stroke}
                    strokeWidth={0.75}
                    strokeOpacity={0.75}
                  />
                  <path
                    d={pointsToSvgPath(
                      [
                        toIso(
                          miniSwPlateRect.x + miniSwPlateRect.width,
                          miniSwPlateRect.y + miniSwPlateRect.height,
                          macroPcbThickness + 7,
                        ),
                        toIso(
                          miniSwPlateRect.x + miniSwPlateRect.width,
                          miniSwPlateRect.y,
                          macroPcbThickness + 7,
                        ),
                        toIso(
                          miniSwPlateRect.x + miniSwPlateRect.width,
                          miniSwPlateRect.y,
                          macroPcbThickness + 4,
                        ),
                        toIso(
                          miniSwPlateRect.x + miniSwPlateRect.width,
                          miniSwPlateRect.y + miniSwPlateRect.height,
                          macroPcbThickness + 4,
                        ),
                      ],
                      true,
                    )}
                    fill={miniSwGlass.rightRimFill}
                    stroke={miniSwGlass.stroke}
                    strokeWidth={0.75}
                    strokeOpacity={0.75}
                  />
                  <path
                    d={pointsToSvgPath(
                      extrudeTopFace(miniSwPlateRect, macroPcbThickness + 7),
                      true,
                    )}
                    fill={miniSwGlass.topFill}
                    stroke={miniSwGlass.stroke}
                    strokeWidth={1.45}
                    strokeDasharray="5 3.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d={pointsToSvgPath(
                      extrudeTopFace(miniSwPlateRect, macroPcbThickness + 7),
                      true,
                    )}
                    fill={`url(#${ISO_SHADER_IDS.glassSpecularSheen})`}
                    pointerEvents="none"
                  />

                  {/* Etched Wireframe Software / Virtual Tier Tiles inside Mini-SW Glass Plate */}
                  {floatingSwChildren.slice(0, 3).map((swChild, swIdx, arr) => {
                    const swTileRect =
                      arr.length === 1
                        ? subRectFrac(miniSwPlateRect, 0.1, 0.24, 0.8, 0.56)
                        : arr.length === 2
                          ? swIdx === 0
                            ? subRectFrac(miniSwPlateRect, 0.06, 0.22, 0.42, 0.62)
                            : subRectFrac(miniSwPlateRect, 0.52, 0.22, 0.42, 0.62)
                          : subRectFrac(miniSwPlateRect, 0.05 + swIdx * 0.31, 0.22, 0.28, 0.62);
                    return (
                      <GlassBlueprintTile
                        key={swChild.id}
                        rect={swTileRect}
                        z={macroPcbThickness + 7.25}
                        label={swChild.label}
                        visualArchetype={swChild.visualArchetype}
                        glass={miniSwGlass}
                        accentColor={swChild.color}
                        isDark={isDark}
                        title={`${swChild.label} (Software / Virtual Layer) — click to inspect`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(swChild.id);
                          if (onDrillDown) onDrillDown(entity.id);
                        }}
                      />
                    );
                  })}
                </g>
              </g>
            )}
          </>
        ) : isL2McmModule ? (() => {
          const mcmGlassStroke = typeBadgeStyle.dot;
          const mcmBaseTop = isNonPhysicalVisual
            ? hexToRgba(mcmGlassStroke, isDark ? 0.22 : 0.14)
            : isDark
              ? '#1A2332'
              : '#F1F5F9';
          const mcmBaseLeft = isNonPhysicalVisual
            ? hexToRgba(mcmGlassStroke, isDark ? 0.28 : 0.26)
            : isDark
              ? '#111722'
              : '#CBD5E1';
          const mcmBaseRight = isNonPhysicalVisual
            ? hexToRgba(mcmGlassStroke, isDark ? 0.34 : 0.34)
            : isDark
              ? '#0A0E16'
              : '#94A3B8';
          const mcmSubTop = isNonPhysicalVisual
            ? hexToRgba(mcmGlassStroke, isDark ? 0.28 : 0.2)
            : subIcTopFill;
          const mcmSubLeft = isNonPhysicalVisual
            ? hexToRgba(mcmGlassStroke, isDark ? 0.34 : 0.32)
            : subIcLeftFill;
          const mcmSubRight = isNonPhysicalVisual
            ? hexToRgba(mcmGlassStroke, isDark ? 0.42 : 0.42)
            : subIcRightFill;
          const mcmSubText = isNonPhysicalVisual
            ? isDark
              ? typeBadgeStyle.darkText
              : typeBadgeStyle.lightText
            : '#F8FAFC';

          return (
          /* ================================================================= */
          /* L2 COMPOUND SUBSYSTEM: Light Ceramic / Non-Physical Glass Plate   */
          /* ================================================================= */
          <>
            <CadBox
              rect={insetRect(rect, 3)}
              z0={0}
              z1={4.2}
              topFill={mcmBaseTop}
              leftFill={mcmBaseLeft}
              rightFill={mcmBaseRight}
              stroke={
                isFocused
                  ? '#FBBF24'
                  : isSelected
                    ? baseColor
                    : isNonPhysicalVisual
                      ? mcmGlassStroke
                      : isDark
                        ? '#334155'
                        : '#94A8BF'
              }
              strokeWidth={1.1}
              specularColor="#FFFFFF"
              dashed={isNonPhysicalVisual}
              xray={xrayMode}
            />
            <FullFootprintCadPackage
              archetype={archetype}
              visualKind={visualKind}
              stateVisualKind={entity.defaultStateVisual?.kind}
              isStackedCube={isStackedCube}
              isSiliconDetailLevel={true}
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
                    topFill={mcmSubTop}
                    leftFill={mcmSubLeft}
                    rightFill={mcmSubRight}
                    stroke={isNonPhysicalVisual ? mcmGlassStroke : subIcStroke}
                    dashed={isNonPhysicalVisual}
                    xray={xrayMode}
                  />
                  {!xrayMode && (
                    <IsoLidSilkscreen
                      lidRect={slot}
                      z={11.8}
                      primary={chip.label}
                      textColor={mcmSubText}
                      pin1Dot={!isNonPhysicalVisual}
                    />
                  )}
                </g>
              );
            })}
          </>
          );
        })() : isNonPhysicalVisual ? (() => {
          /* ================================================================= */
          /* FLAT 2D CODE / SPEC CARD (ZERO 3D extrusion — unmistakably non-HW)*/
          /* ================================================================= */
          const flatCardRect = insetRect(rect, rect.width * 0.04, rect.height * 0.06);
          const flatAccentRailRect = subRectFrac(flatCardRect, 0, 0, 0.055, 1);
          const glassTagId =
            visualKind === 'firmware-sw'
              ? 'non-physical-glass-fw'
              : visualKind === 'virtual-instance'
                ? 'non-physical-glass-virt'
                : visualKind === 'protocol-model'
                  ? 'non-physical-glass-proto'
                  : visualKind === 'logical-model'
                    ? 'non-physical-glass-logical'
                    : visualKind === 'spec-policy'
                      ? 'non-physical-glass-spec'
                      : 'non-physical-glass-sw';
          const flatAccent = typeBadgeStyle.dot;
          const flatFill = isDark
            ? hexToRgba(flatAccent, 0.16)
            : hexToRgba(flatAccent, 0.10);
          const flatStroke = isFocused
            ? '#FBBF24'
            : isSelected || isHovered
              ? flatAccent
              : hexToRgba(flatAccent, isDark ? 0.85 : 0.72);
          const cardZ = 0.8;
          return (
            <g data-iso-ui={glassTagId} data-flat-code-card="true">
              {/* Crisp 4 corner anchor ticks ("anchored onto hardware deck" — zero tall 3D shadow) */}
              <g data-iso-ui="non-physical-anchor-posts" pointerEvents="none">
                {[
                  toIso(flatCardRect.x, flatCardRect.y, cardZ),
                  toIso(flatCardRect.x + flatCardRect.width, flatCardRect.y, cardZ),
                  toIso(flatCardRect.x + flatCardRect.width, flatCardRect.y + flatCardRect.height, cardZ),
                  toIso(flatCardRect.x, flatCardRect.y + flatCardRect.height, cardZ),
                ].map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r={1.7}
                    fill={flatAccent}
                    opacity={0.78}
                  />
                ))}
              </g>
              {/* Single flat 2D translucent card face — ZERO extruded 3D side walls */}
              <path
                d={pointsToSvgPath(extrudeTopFace(flatCardRect, cardZ), true)}
                fill={xrayMode ? 'none' : flatFill}
                stroke={flatStroke}
                strokeWidth={isElevated ? 1.75 : 1.15}
                strokeDasharray={visualKind === 'virtual-instance' ? '4 3' : '4 2.5'}
                strokeLinejoin="round"
              />
              {/* Bold colored West-edge code/spec accent rail */}
              <path
                d={pointsToSvgPath(extrudeTopFace(flatAccentRailRect, cardZ + 0.15), true)}
                fill={flatAccent}
                opacity={isDark ? 0.88 : 0.82}
                pointerEvents="none"
              />
              {!xrayMode && (
                <IsoLidSilkscreen
                  lidRect={subRectFrac(flatCardRect, 0.1, 0.16, 0.86, 0.68)}
                  z={cardZ + 0.2}
                  primary={rawShortLabel}
                  secondary={hardwareAnchorLabel ? `runs on ${hardwareAnchorLabel}` : primarySpec}
                  textColor={isDark ? typeBadgeStyle.darkText : typeBadgeStyle.lightText}
                  subColor={isDark ? hexToRgba(flatAccent, 0.88) : hexToRgba(flatAccent, 0.9)}
                  pin1Dot={false}
                />
              )}
            </g>
          );
        })() : blockCadSprite ? (() => {
          const blockBaseCenter = toIso(
            rect.x + rect.width * 0.5,
            rect.y + rect.height * 0.5,
            0,
          );
          const isoSpanW = (rect.width + rect.height) * ISO_COS;
          const isoSpanH = (rect.width + rect.height) * ISO_SIN;
          const spriteW = isoSpanW * 0.88;
          const spriteH = isoSpanH * 1.04;
          const spriteX = blockBaseCenter.x - spriteW * 0.5;
          const spriteY = blockBaseCenter.y + 4 - spriteH * 0.5;
          return (
            <g data-iso-ui="block-cad-hardware-sprite">
              {/* Crisp subtle isometric mounting pad beneath Build123d silicon hardware sprite */}
              <path
                d={footprintOutlinePath}
                fill={
                  isDark
                    ? 'rgba(15, 23, 42, 0.34)'
                    : 'rgba(241, 245, 249, 0.68)'
                }
                stroke={
                  isFocused
                    ? '#FBBF24'
                    : isSelected || isHovered
                      ? baseColor
                      : isDark
                        ? 'rgba(71, 85, 105, 0.58)'
                        : 'rgba(148, 163, 184, 0.62)'
                }
                strokeWidth={isElevated ? 1.55 : 0.9}
                strokeLinejoin="round"
              />
              <image
                data-cad-sprite={blockCadSprite.key}
                href={blockCadSprite.href}
                x={Number(spriteX.toFixed(1))}
                y={Number(spriteY.toFixed(1))}
                width={Number(spriteW.toFixed(1))}
                height={Number(spriteH.toFixed(1))}
                preserveAspectRatio="xMidYMid meet"
                pointerEvents="none"
              />
              {/* Colored Resident Memory-Region Stripes projected inside physical MEM chips */}
              {kindMeta.typeBadge === 'MEM' && embeddedMemoryRegions.length > 0 && (
                <g data-iso-ui="embedded-memory-regions" pointerEvents="none">
                  {embeddedMemoryRegions.slice(0, 3).map((reg, rIdx) => {
                    const stripeRect = subRectFrac(
                      insetRect(rect, rect.width * 0.12, rect.height * 0.14),
                      0.04,
                      0.14 + rIdx * 0.27,
                      0.92,
                      0.2,
                    );
                    return (
                      <path
                        key={reg.id}
                        d={pointsToSvgPath(extrudeTopFace(stripeRect, 12), true)}
                        fill={hexToRgba(reg.color, isDark ? 0.78 : 0.72)}
                        stroke={isDark ? '#0F172A' : '#FFFFFF'}
                        strokeWidth={0.7}
                      />
                    );
                  })}
                </g>
              )}
            </g>
          );
        })() : (
          /* ================================================================= */
          /* L2/L3 FULL-FOOTPRINT 3D CAD HARDWARE SILICON PACKAGE ON DECK      */
          /* ================================================================= */
          <g>
            <FullFootprintCadPackage
              archetype={archetype}
              visualKind={visualKind}
              stateVisualKind={entity.defaultStateVisual?.kind}
              isStackedCube={isStackedCube}
              isSiliconDetailLevel={true}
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
            {kindMeta.typeBadge === 'MEM' && embeddedMemoryRegions.length > 0 && !xrayMode && (
              <g data-iso-ui="embedded-memory-regions" pointerEvents="none">
                {embeddedMemoryRegions.slice(0, 3).map((reg, rIdx) => {
                  const stripeRect = subRectFrac(
                    insetRect(rect, rect.width * 0.14, rect.height * 0.16),
                    0.04,
                    0.12 + rIdx * 0.28,
                    0.92,
                    0.2,
                  );
                  return (
                    <path
                      key={reg.id}
                      d={pointsToSvgPath(extrudeTopFace(stripeRect, 15.5), true)}
                      fill={hexToRgba(reg.color, isDark ? 0.82 : 0.76)}
                      stroke={isDark ? '#0F172A' : '#FFFFFF'}
                      strokeWidth={0.7}
                    />
                  );
                })}
              </g>
            )}
          </g>
        )}

        {/* Active / Focused / Mutated / Spec Lens / Trace Focus PCB Footprint Halo Rings */}
        {(isFocused || isActive || isSelected) && !lensGlowColor && !isTraceFocus && (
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
        {lensGlowColor && (
          <path
            d={footprintOutlinePath}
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
        {!lensGlowColor && isTraceFocus && (
          <path
            d={footprintOutlinePath}
            fill="none"
            stroke={isDark ? '#F8FAFC' : '#0F172A'}
            strokeWidth={2.6}
            strokeLinejoin="round"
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
          </g>
        )}

        {/* Soft dashed perimeter silhouette hint on bypassed blocks */}
        {showBody && isStackBypassed && !hasStackPreview && (
          <path
            data-iso-ui="bypassed-perimeter"
            d={footprintOutlinePath}
            fill="none"
            stroke={isHovered || isSelected ? '#F59E0B' : isDark ? '#94A3B8' : '#64748B'}
            strokeWidth={isHovered || isSelected ? 1.85 : 1.25}
            strokeDasharray="4.5 3.5"
            strokeLinejoin="round"
            opacity={isHovered || isSelected ? 0.92 : 0.38}
            pointerEvents="none"
          />
        )}

        {/* Live Stack Builder hover preview overlay (green pulsing add / amber dashed bypass) */}
        {showBody && isPreviewAdd && (
          <g pointerEvents="none" data-iso-ui="stack-preview-outline" data-stack-preview-kind="add">
            <path
              d={footprintOutlinePath}
              fill={isDark ? 'rgba(52, 211, 153, 0.12)' : 'rgba(16, 185, 129, 0.1)'}
              stroke={isDark ? '#34D399' : '#10B981'}
              strokeWidth={5.4}
              strokeLinejoin="round"
              opacity={0.28}
              className="iso-preview-add-pulse"
            />
            <path
              d={footprintOutlinePath}
              fill="none"
              stroke={isDark ? '#34D399' : '#059669'}
              strokeWidth={2.5}
              strokeLinejoin="round"
              className="iso-preview-add-pulse"
              style={{
                filter: `drop-shadow(0 0 8px ${hexToRgba(isDark ? '#34D399' : '#10B981', 0.65)})`,
              }}
            />
          </g>
        )}
        {showBody && isPreviewBypass && (
          <g pointerEvents="none" data-iso-ui="stack-preview-outline" data-stack-preview-kind="bypass">
            <path
              d={footprintOutlinePath}
              fill={isDark ? 'rgba(251, 191, 36, 0.1)' : 'rgba(245, 158, 11, 0.09)'}
              stroke={isDark ? '#FBBF24' : '#D97706'}
              strokeWidth={2.35}
              strokeDasharray="6 3.5"
              strokeLinejoin="round"
              opacity={0.96}
            />
          </g>
        )}

        {/* ================================================================= */}
        {/* TOPMOST FLOATING `SW · OS & APP STACK` PILL OVER PHYSICAL HOST    */}
        {/* ================================================================= */}
        {showPill &&
          hasMiniSwGlass &&
          miniSwGlass &&
          showFloatingCallout &&
          (() => {
            const swPillLabel = 'SW · OS STACK';
            const swCountText = miniSwTotalChildren > 0 ? `+${miniSwTotalChildren}` : '';
            const swFontPx = 8.8;
            const swFactor = lodLabelFactor(zoomScale, swFontPx, 1.38, 9.2);
            const swLabelW = Math.ceil(swPillLabel.length * 5.45) + 6;
            const swCountW = swCountText ? Math.max(19, swCountText.length * 5.2 + 7) : 0;
            const swPillW = 14 + swLabelW + (swCountW > 0 ? swCountW + 4 : 0) + 5;
            const swPillH = 18.5;
            const swPillAnchor = toIso(
              miniSwPlateRect.x + miniSwPlateRect.width * 0.48,
              miniSwPlateRect.y + miniSwPlateRect.height * 0.12,
              macroPcbThickness + 13,
            );
            return (
              <g
                transform={`translate(0, ${miniSwLiftY.toFixed(1)})`}
                style={{ opacity: groundPillOpacity, transition: 'opacity 220ms ease' }}
              >
                <g
                  data-iso-ui="cad-callout-pill"
                  data-mini-sw-pill="true"
                  transform={`${getCadCounterTransform(swPillAnchor.x, swPillAnchor.y, cadViewPreset)} scale(${swFactor.toFixed(3)}) translate(${(-swPillW * 0.5).toFixed(1)}, ${(-swPillH * 0.5).toFixed(1)})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(floatingSwChildren[0].id);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={0}
                    y={0}
                    width={swPillW}
                    height={swPillH}
                    rx={swPillH * 0.5}
                    fill={
                      isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(240, 249, 255, 0.96)'
                    }
                    stroke={miniSwGlass.stroke}
                    strokeWidth={1.25}
                    strokeDasharray="4 2"
                    style={{
                      filter: isDark
                        ? 'drop-shadow(0 2px 8px rgba(56, 189, 248, 0.35))'
                        : 'drop-shadow(0 2px 6px rgba(14, 165, 233, 0.2))',
                    }}
                  />
                  <circle cx={8} cy={swPillH * 0.5} r={2.8} fill={miniSwGlass.accentDot} />
                  <text
                    x={14}
                    y={swPillH * 0.5 + 3.0}
                    fill={isDark ? '#E0F2FE' : '#0C4A6E'}
                    fontSize={swFontPx}
                    fontWeight={800}
                    letterSpacing="0.03em"
                    fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                  >
                    {swPillLabel}
                  </text>
                  {swCountText && (
                    <g
                      transform={`translate(${14 + swLabelW + 2}, ${(swPillH * 0.5 - 6).toFixed(1)})`}
                    >
                      <rect
                        x={0}
                        y={0}
                        width={swCountW}
                        height={12}
                        rx={6}
                        fill={miniSwGlass.pillBadgeBg}
                      />
                      <text
                        x={swCountW * 0.5}
                        y={8.6}
                        textAnchor="middle"
                        fill={miniSwGlass.pillBadgeText}
                        fontSize={7.4}
                        fontWeight={700}
                        fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                      >
                        {swCountText}
                      </text>
                    </g>
                  )}
                </g>
              </g>
            );
          })()}

        {/* ================================================================= */}
        {/* SLEEK FLOATING WHITE `• LABEL` 3D CALLOUT PILL (Counter-Skewed!)  */}
        {/* ================================================================= */}
        {showPill && showFloatingCallout && (
          <g
            data-iso-ui="cad-callout-pill"
            transform={`${getCadCounterTransform(calloutAnchor.x, calloutAnchor.y, cadViewPreset)} scale(${calloutFactor.toFixed(3)}) translate(${(-calloutW * 0.5).toFixed(1)}, ${(-calloutH * 0.5).toFixed(1)})`}
            style={{ opacity: groundPillOpacity, transition: 'opacity 220ms ease' }}
          >
            {/* Spec Lens Numbered Square Marker (`1..N`) cleanly anchored at left side of pill */}
            {lensBadgeNumber != null && lensGlowColor && (
              <g transform={`translate(-22, ${(calloutH * 0.5 - 9).toFixed(1)})`} pointerEvents="none">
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
              width={calloutW}
              height={calloutH}
              rx={kpiChipLayouts.length > 0 ? 8.5 : calloutH * 0.5}
              fill={
                isFocused
                  ? '#0F172A'
                  : isTraceFocus && !lensGlowColor
                    ? isDark
                      ? '#F8FAFC'
                      : '#0F172A'
                    : isNonPhysicalVisual
                      ? isDark
                        ? 'rgba(15, 23, 42, 0.90)'
                        : 'rgba(248, 250, 252, 0.94)'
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
                          : isSelected || isHovered || isActive
                            ? baseColor
                            : isNonPhysicalVisual
                              ? hexToRgba(typeBadgeStyle.dot, isDark ? 0.62 : 0.5)
                              : isDark
                                ? '#334155'
                                : '#CBD5E1'
              }
              strokeWidth={
                hasStackPreview
                  ? 2.0
                  : lensGlowColor
                    ? 2.0
                    : isFocused
                      ? 2.0
                      : isSelected || isHovered
                        ? 1.65
                        : isNonPhysicalVisual
                          ? 1.25
                          : 1.1
              }
              strokeDasharray={
                isPreviewBypass
                  ? '4 2.5'
                  : isPreviewAdd
                    ? undefined
                    : isStackBypassed
                      ? '3.5 2.5'
                      : isNonPhysicalVisual
                        ? '4 2.5'
                        : undefined
              }
              style={{
                filter: lensGlowColor
                  ? `drop-shadow(0 3px 10px ${hexToRgba(lensGlowColor, 0.42)})`
                  : isFocused
                    ? 'drop-shadow(0 4px 10px rgba(245, 158, 11, 0.5))'
                    : isDark
                      ? 'drop-shadow(0 3px 8px rgba(2, 6, 23, 0.65))'
                      : 'drop-shadow(0 3px 8px rgba(15, 23, 42, 0.12))',
              }}
            />

            {showTypeBadge ? (
              <g transform={`translate(4.5, ${(topRowCenterY - 6.3).toFixed(1)})`}>
                <rect
                  x={0}
                  y={0}
                  width={typeBadgeW}
                  height={12.6}
                  rx={6.3}
                  fill={
                    isFocused
                      ? 'rgba(251, 191, 36, 0.25)'
                      : isDark
                        ? typeBadgeStyle.darkBg
                        : typeBadgeStyle.lightBg
                  }
                  stroke={
                    isFocused
                      ? '#FBBF24'
                      : isDark
                        ? typeBadgeStyle.darkBorder
                        : typeBadgeStyle.lightBorder
                  }
                  strokeWidth={0.65}
                />
                <text
                  x={typeBadgeW * 0.5}
                  y={8.9}
                  textAnchor="middle"
                  fill={
                    isFocused
                      ? '#FEF08A'
                      : isDark
                        ? typeBadgeStyle.darkText
                        : typeBadgeStyle.lightText
                  }
                  fontSize={7.0}
                  fontWeight={800}
                  letterSpacing="0.03em"
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  {kindMeta.typeBadge}
                </text>
              </g>
            ) : isFocused ? (
              <text
                x={8.5}
                y={topRowCenterY + 3.4}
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
                cy={topRowCenterY}
                r={3.1}
                fill={
                  lensGlowColor ??
                  (compareRole ? COMPARE_THEME[compareRole] : kindMeta.calloutDotColor)
                }
              />
            )}

            <text
              x={leadingContentX}
              y={topRowCenterY + 3.3}
              fill={
                isFocused
                  ? '#FEF08A'
                  : isTraceFocus && !lensGlowColor
                    ? isDark
                      ? '#0F172A'
                      : '#FFFFFF'
                    : isDark
                      ? '#F8FAFC'
                      : '#0F172A'
              }
              fontSize={calloutFontPx}
              fontWeight={700}
              letterSpacing={isUnifiedBlock ? '0.01em' : '0.03em'}
              fontFamily={
                isUnifiedBlock
                  ? "var(--font-sans, Inter, system-ui, sans-serif)"
                  : "var(--font-mono, 'JetBrains Mono', monospace)"
              }
            >
              {calloutText}
            </text>

            {/* Primary Source-of-Truth Spec Micro-Tag (readable zoom >= 0.45 or hovered/selected) */}
            {visibleSpecMicroTag && (
              <g
                data-iso-ui="block-spec-badge"
                transform={`translate(${(leadingContentX + labelTextW + 2).toFixed(1)}, ${(topRowCenterY - 6.2).toFixed(1)})`}
                pointerEvents="none"
              >
                <rect
                  x={0}
                  y={0}
                  width={specTagW}
                  height={12.4}
                  rx={6.2}
                  fill={hexToRgba(visibleSpecMicroTag.color, isDark ? 0.28 : 0.12)}
                  stroke={hexToRgba(visibleSpecMicroTag.color, isDark ? 0.62 : 0.42)}
                  strokeWidth={0.7}
                />
                <text
                  x={specTagW * 0.5}
                  y={8.7}
                  textAnchor="middle"
                  fill={isDark ? '#F8FAFC' : visibleSpecMicroTag.color}
                  fontSize={6.8}
                  fontWeight={800}
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  {visibleSpecMicroTag.shortTag}
                </text>
              </g>
            )}

            {/* Secondary Pill Row: KPI Chips, "↳ runs on HW" Pin (Code/Spec), or Resident Memory Regions (MEM) */}
            {hasSecondaryPillRow && (() => {
              let kx = 5.5;
              const showMemStripesInline = kpiChipLayouts.length === 0 && memRegionChipLayouts.length > 0;
              return (
                <g data-iso-ui="block-kpi-chips" transform="translate(0, 19.5)" pointerEvents="none">
                  {kpiChipLayouts.map((chip) => {
                    const chipX = kx;
                    kx += chip.width + 4;
                    return (
                      <g key={`${chip.metric.label}-${chip.text}`} transform={`translate(${chipX.toFixed(1)}, 0)`}>
                        <rect
                          x={0}
                          y={0}
                          width={chip.width}
                          height={12}
                          rx={4}
                          fill={isDark ? 'rgba(30, 41, 59, 0.92)' : '#F8FAFC'}
                          stroke={hexToRgba(chip.color, isDark ? 0.52 : 0.36)}
                          strokeWidth={0.7}
                        />
                        <circle cx={5.2} cy={6} r={2} fill={chip.color} />
                        <text
                          x={9.5}
                          y={8.6}
                          fill={isDark ? '#E2E8F0' : '#0F172A'}
                          fontSize={6.8}
                          fontWeight={700}
                          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                        >
                          {chip.text}
                        </text>
                      </g>
                    );
                  })}
                  {showMemStripesInline &&
                    memRegionChipLayouts.map((reg) => {
                      const rxPos = kx;
                      kx += reg.width + 4;
                      return (
                        <g
                          key={reg.id}
                          data-iso-ui="mem-region-chip"
                          transform={`translate(${rxPos.toFixed(1)}, 0)`}
                        >
                          <rect
                            x={0}
                            y={0}
                            width={reg.width}
                            height={12}
                            rx={3.5}
                            fill={hexToRgba(reg.color, isDark ? 0.24 : 0.14)}
                            stroke={hexToRgba(reg.color, isDark ? 0.65 : 0.5)}
                            strokeWidth={0.7}
                          />
                          <rect x={2} y={2} width={2.8} height={8} rx={1.2} fill={reg.color} />
                          <text
                            x={7.5}
                            y={8.6}
                            fill={isDark ? '#F8FAFC' : '#0F172A'}
                            fontSize={6.5}
                            fontWeight={700}
                            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                          >
                            {reg.shortLabel}
                          </text>
                        </g>
                      );
                    })}
                  {visibleAnchorChip && anchorChipW > 0 && (
                    <g
                      data-iso-ui="runs-on-anchor"
                      transform={`translate(${kx.toFixed(1)}, 0)`}
                    >
                      <rect
                        x={0}
                        y={0}
                        width={anchorChipW}
                        height={12}
                        rx={4}
                        fill={isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5'}
                        stroke={isDark ? 'rgba(52, 211, 153, 0.48)' : '#6EE7B7'}
                        strokeWidth={0.7}
                      />
                      <text
                        x={5.5}
                        y={8.6}
                        fill={isDark ? '#6EE7B7' : '#065F46'}
                        fontSize={6.6}
                        fontWeight={700}
                        fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                      >
                        {visibleAnchorChip}
                      </text>
                    </g>
                  )}
                </g>
              );
            })()}

            {canDrill && (
              <g
                transform={`translate(${leadingContentX + labelTextW + 2}, ${(calloutH * 0.5 - 6.8).toFixed(1)})`}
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

            {/* Governing Spec Color Dots (up to 4) cleanly aligned at right end of callout pill */}
            {effectiveSpecDotsW > 0 && visibleSpecDots.length > 0 && (
              <g
                data-iso-ui="spec-dots"
                transform={`translate(${leadingContentX + labelTextW + (countPillW > 0 ? countPillW + 4 : 0) + zoomIconW + 3}, ${(calloutH * 0.5).toFixed(1)})`}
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
            {/* Crisp amber BYPASSED badge when hovering or selecting a bypassed block */}
            {isStackBypassed && !hasStackPreview && (isHovered || isSelected) && (
              <g
                data-iso-ui="bypassed-badge"
                transform={`translate(${(calloutW * 0.5 - 29).toFixed(1)}, -15.5)`}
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
            {/* Crisp + / − preview tag when hovering an option in the Stack Builder */}
            {hasStackPreview && (
              <g
                data-iso-ui="stack-preview-tag"
                data-stack-preview-kind={stackPreviewState}
                transform={`translate(${(calloutW - 2).toFixed(1)}, -2)`}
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
        )}

        {/* Standalone + / − preview tag when callout labels are toggled off */}
        {showPill && !showFloatingCallout && hasStackPreview && (
          <g
            data-iso-ui="stack-preview-tag"
            data-stack-preview-kind={stackPreviewState}
            transform={`${getCadCounterTransform(calloutAnchor.x, calloutAnchor.y, cadViewPreset)} scale(${calloutFactor.toFixed(3)})`}
            pointerEvents="none"
          >
            <circle
              cx={0}
              cy={0}
              r={8.5}
              fill={isPreviewAdd ? '#059669' : '#D97706'}
              stroke={isDark ? '#0F172A' : '#FFFFFF'}
              strokeWidth={1.5}
            />
            <text
              x={0}
              y={4}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize={12}
              fontWeight={900}
              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            >
              {isPreviewAdd ? '+' : '−'}
            </text>
          </g>
        )}

        {/* Step Sequence Trail Numbers (`1`, `2`...) counter-skewed next to Callout Pill */}
        {showPill && stepSequenceNumbers && stepSequenceNumbers.length > 0 && (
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
        {showPill && isMutated && (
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
