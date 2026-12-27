import React from 'react';
import type { Entity } from '../../schema/atlas';
import {
  ISO_COS,
  ISO_SIN,
  hexToRgba,
  pointsToSvgPath,
  shadeHexColor,
  type IsoPoint,
} from './isoMath';
import { ISO_SHADER_IDS } from './isoShaders';

export type HardwareSculptureArchetype =
  | 'cpu-socket'
  | 'gpu-accelerator'
  | 'gpu-partition'
  | 'dram-dimm'
  | 'root-complex'
  | 'switch-fabric'
  | 'sriov-vf-array'
  | 'controller-asic'
  | 'secondary-controller'
  | 'nand-3d-stack'
  | 'capacitor-pmic'
  | 'queue-ring'
  | 'register-bank'
  | 'security-hsm'
  | 'bmc-module'
  | 'connector-phy'
  | 'vm-instance'
  | 'container-pod'
  | 'hypervisor-slab'
  | 'app-process'
  | 'kernel-subsystem'
  | 'software-stack'
  | 'hardware-module';

const ARCHETYPE_TOKEN_MAP: Record<string, HardwareSculptureArchetype> = {
  // CPU & compute sockets
  'cpu-socket': 'cpu-socket',
  cpu: 'cpu-socket',
  'processor-unit': 'cpu-socket',
  'compute-hardware': 'cpu-socket',
  'system-root': 'cpu-socket',

  // GPU & AI accelerator complexes
  'gpu-accelerator': 'gpu-accelerator',
  gpu: 'gpu-accelerator',
  accelerator: 'gpu-accelerator',

  // DRAM DIMMs & memory arrays
  'dram-dimm': 'dram-dimm',
  memory: 'dram-dimm',
  'memory-stick': 'dram-dimm',
  'memory-hardware': 'dram-dimm',
  'sram-buffer': 'dram-dimm',
  'memory-region': 'dram-dimm',

  // Root Complex & multi-port coherent hubs
  'root-complex': 'root-complex',
  router: 'root-complex',
  'interconnect-root': 'root-complex',
  'translation-hardware': 'root-complex',
  'interconnect-unit': 'root-complex',

  // Switch fabrics & crossbars
  'switch-fabric': 'switch-fabric',
  network: 'switch-fabric',
  'fabric-switch': 'switch-fabric',
  'fabric-root': 'switch-fabric',
  'arrow-left-right': 'switch-fabric',
  'share-2': 'switch-fabric',

  // Controller ASICs & silicon engines
  'controller-asic': 'controller-asic',
  chip: 'controller-asic',
  microchip: 'controller-asic',
  'circuit-board': 'controller-asic',
  'protocol-controller': 'controller-asic',
  'dma-engine': 'controller-asic',
  'ecc-hardware': 'controller-asic',
  'nand-interface': 'controller-asic',
  'integrity-engine': 'controller-asic',
  'command-extension': 'controller-asic',
  'coordination-engine': 'controller-asic',
  'memory-controller': 'controller-asic',
  'soc-root': 'controller-asic',

  // 3D NAND & HBF stacked wafer towers
  'hbf-cube': 'nand-3d-stack',
  'nand-3d-stack': 'nand-3d-stack',
  layers: 'nand-3d-stack',
  'hard-drive': 'nand-3d-stack',
  'hard-disk': 'nand-3d-stack',
  'square-stack': 'nand-3d-stack',
  database: 'nand-3d-stack',
  disc: 'nand-3d-stack',
  'nand-stack': 'nand-3d-stack',
  'nand-array': 'nand-3d-stack',
  'hbf-root': 'nand-3d-stack',
  'logic-die': 'nand-3d-stack',
  'media-package': 'nand-3d-stack',
  'media-die': 'nand-3d-stack',
  'media-plane': 'nand-3d-stack',
  'media-block': 'nand-3d-stack',
  'media-page': 'nand-3d-stack',
  'storage-root': 'nand-3d-stack',
  'storage-domain': 'nand-3d-stack',
  'storage-group': 'nand-3d-stack',
  'namespace-unit': 'nand-3d-stack',
  'storage-region': 'nand-3d-stack',
  'placement-subsystem': 'nand-3d-stack',
  'placement-group': 'nand-3d-stack',
  'placement-handle': 'nand-3d-stack',
  'placement-unit': 'nand-3d-stack',

  // PLP Capacitors & PMIC power/thermal units
  'capacitor-pmic': 'capacitor-pmic',
  'battery-charging': 'capacitor-pmic',
  battery: 'capacitor-pmic',
  zap: 'capacitor-pmic',
  thermometer: 'capacitor-pmic',
  'power-hardware': 'capacitor-pmic',
  'thermal-hardware': 'capacitor-pmic',
  'hardware-control': 'capacitor-pmic',
  'fault-injector': 'capacitor-pmic',
  'alert-triangle': 'capacitor-pmic',

  // Circular submission/completion ring buffers
  'queue-ring': 'queue-ring',
  'list-ordered': 'queue-ring',
  workflow: 'queue-ring',
  activity: 'queue-ring',
  'git-branch': 'queue-ring',
  'queue-structure': 'queue-ring',
  'queue-optimization': 'queue-ring',
  'telemetry-buffer': 'queue-ring',
  'event-mechanism': 'queue-ring',

  // Register banks & lookup tables
  'register-bank': 'register-bank',
  binary: 'register-bank',
  table: 'register-bank',
  grid: 'register-bank',
  'grid-3x3': 'register-bank',
  'layout-grid': 'register-bank',
  sliders: 'register-bank',
  settings: 'register-bank',
  cog: 'register-bank',
  'register-space': 'register-bank',
  'mapping-table': 'register-bank',
  'counter-bank': 'register-bank',
  'interrupt-table': 'register-bank',
  'interrupt-controller': 'register-bank',
  'log-page': 'register-bank',
  'log-subsystem': 'register-bank',
  'telemetry-table': 'register-bank',
  'telemetry-subsystem': 'register-bank',
  'error-engine': 'register-bank',

  // Cryptographic HSMs & security enclaves
  'security-hsm': 'security-hsm',
  shield: 'security-hsm',
  'shield-check': 'security-hsm',
  lock: 'security-hsm',
  key: 'security-hsm',
  'key-round': 'security-hsm',
  'security-root': 'security-hsm',
  'security-interface': 'security-hsm',
  'security-processor': 'security-hsm',
  'security-provider': 'security-hsm',
  'crypto-engine': 'security-hsm',
  'attestation-engine': 'security-hsm',
  'policy-engine': 'security-hsm',
  'session-engine': 'security-hsm',

  // OOB / BMC management modules
  'bmc-module': 'bmc-module',
  server: 'bmc-module',
  gauge: 'bmc-module',
  eye: 'bmc-module',
  radio: 'bmc-module',
  'management-controller': 'bmc-module',
  'management-endpoint': 'bmc-module',
  'transport-engine': 'bmc-module',
  'management-store': 'bmc-module',
  'management-buffer': 'bmc-module',

  // Edge connectors & SerDes PHYs
  'connector-phy': 'connector-phy',
  cable: 'connector-phy',
  'phy-layer': 'connector-phy',
  'phy-controller': 'connector-phy',
  'endpoint-interface': 'connector-phy',
  'interconnect-tsv': 'connector-phy',
  'debug-interface': 'connector-phy',
  'protocol-layer': 'connector-phy',

  // Software & kernel layers
  'software-stack': 'software-stack',
  'app-process': 'app-process',
  app: 'app-process',
  application: 'app-process',
  'user-app': 'app-process',
  'software-tier': 'app-process',
  'application-tier': 'app-process',
  userspace: 'app-process',
  workload: 'app-process',
  'ai-framework': 'app-process',
  'database-engine': 'app-process',
  terminal: 'app-process',
  globe: 'app-process',

  kernel: 'kernel-subsystem',
  'os-kernel': 'kernel-subsystem',
  'kernel-tier': 'kernel-subsystem',
  'kernel-subsystem': 'kernel-subsystem',
  'kernel-driver': 'kernel-subsystem',
  'file-code': 'kernel-subsystem',
  folder: 'kernel-subsystem',

  'software-layer': 'software-stack',
  'firmware-engine': 'software-stack',
  'background-engine': 'software-stack',
  'firmware-unit': 'software-stack',

  // Virtualization, Tenancy, VMs, Containers, Hypervisors & Partitioned Hardware
  vm: 'vm-instance',
  'vm-instance': 'vm-instance',
  'guest-vm': 'vm-instance',
  'virtual-machine': 'vm-instance',
  'virtual-instance': 'vm-instance',
  'guest-driver': 'vm-instance',
  virtio: 'vm-instance',

  container: 'container-pod',
  containers: 'container-pod',
  'container-pod': 'container-pod',
  'container-runtime': 'container-pod',
  'os-container': 'container-pod',
  namespace: 'container-pod',
  namespaces: 'container-pod',
  cgroup: 'container-pod',
  pod: 'container-pod',

  hypervisor: 'hypervisor-slab',
  'hypervisor-slab': 'hypervisor-slab',
  'virtualization-tier': 'hypervisor-slab',
  'virtualization-layer': 'hypervisor-slab',
  kvm: 'hypervisor-slab',
  vmm: 'hypervisor-slab',
  qemu: 'hypervisor-slab',
  vhost: 'hypervisor-slab',

  'gpu-slice': 'gpu-partition',
  'gpu-partition': 'gpu-partition',
  'gpu-mig': 'gpu-partition',
  'gpu-tenancy': 'gpu-partition',
  'gpu-vgpu': 'gpu-partition',
  'gpu-vf': 'gpu-partition',
  mig: 'gpu-partition',
  vgpu: 'gpu-partition',
  mxgpu: 'gpu-partition',
  'accelerator-partition': 'gpu-partition',

  'sriov-vf-array': 'sriov-vf-array',
  sriov: 'sriov-vf-array',
  'sr-iov': 'sriov-vf-array',
  'sriov-vf': 'sriov-vf-array',
  'vf-array': 'sriov-vf-array',
  'virtualization-fabric': 'sriov-vf-array',
  'pf-vf': 'sriov-vf-array',

  'primary-controller': 'controller-asic',
  'secondary-controller': 'secondary-controller',
  'nvme-secondary': 'secondary-controller',
  'sub-controller': 'secondary-controller',
  'multi-controller': 'secondary-controller',
};

/** High-specificity `iconType` tokens that take precedence over coarse fallback `visualArchetype` values. */
const HIGH_SPECIFICITY_ICON_ARCHETYPES: Record<string, HardwareSculptureArchetype> = {
  vm: 'vm-instance',
  'vm-instance': 'vm-instance',
  'guest-vm': 'vm-instance',
  container: 'container-pod',
  'container-pod': 'container-pod',
  hypervisor: 'hypervisor-slab',
  'hypervisor-slab': 'hypervisor-slab',
  'gpu-slice': 'gpu-partition',
  'gpu-partition': 'gpu-partition',
  'sriov-vf-array': 'sriov-vf-array',
  sriov: 'sriov-vf-array',
  'secondary-controller': 'secondary-controller',
  'primary-controller': 'controller-asic',
  app: 'app-process',
  kernel: 'kernel-subsystem',
};

const SOFTWARE_PLANE_SPECIFIC_ARCHETYPES = new Set<HardwareSculptureArchetype>([
  'vm-instance',
  'container-pod',
  'hypervisor-slab',
  'gpu-partition',
  'sriov-vf-array',
  'secondary-controller',
  'queue-ring',
  'register-bank',
  'app-process',
  'kernel-subsystem',
]);

function normalizeToken(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw.trim().toLowerCase().replace(/[\s_]+/g, '-');
}

/**
 * Resolve generic 3D hardware/software/virtual sculpture archetype from
 * `entity.iconType`, `entity.visualArchetype`, `entity.category`, and `entity.layerKind`
 * (100% domain-agnostic — ZERO hardcoded entity IDs).
 */
export function resolveSculptureArchetype(
  entity: Pick<Entity, 'visualArchetype' | 'iconType' | 'category'> & {
    layerKind?: Entity['layerKind'];
  },
): HardwareSculptureArchetype {
  const iconTok = normalizeToken(entity.iconType);
  const archTok = normalizeToken(entity.visualArchetype);
  const catTok = normalizeToken(entity.category);

  // 1. Honor explicit high-specificity iconTypes first (e.g. 'vm', 'container', 'hypervisor', 'gpu-slice', 'sriov-vf-array', 'secondary-controller', 'app', 'kernel')
  if (iconTok && HIGH_SPECIFICITY_ICON_ARCHETYPES[iconTok]) {
    return HIGH_SPECIFICITY_ICON_ARCHETYPES[iconTok];
  }

  // 2. Upgrade generic legacy archetypes when category/iconType specifies a richer concrete form
  if (archTok === 'switch-fabric' && catTok === 'virtualization-fabric') {
    return 'sriov-vf-array';
  }
  if (archTok === 'software-stack') {
    if (catTok === 'kernel-subsystem' || catTok === 'kernel-driver' || catTok === 'kernel-tier') {
      return 'kernel-subsystem';
    }
    if (iconTok === 'terminal' || catTok === 'software-tier' || catTok === 'application-tier') {
      return 'app-process';
    }
  }

  // 3. Software-plane database/runtime apps shouldn't degrade to physical 3D NAND flash stacks
  if (
    entity.layerKind === 'software-plane' &&
    iconTok === 'database' &&
    (!archTok || archTok === 'software-stack')
  ) {
    return 'app-process';
  }

  for (const token of [archTok, iconTok, catTok]) {
    if (!token) continue;
    const exact = ARCHETYPE_TOKEN_MAP[token];
    if (exact) {
      if (entity.layerKind === 'software-plane' && exact === 'controller-asic') {
        const catArch = catTok ? ARCHETYPE_TOKEN_MAP[catTok] : undefined;
        const iconArch = iconTok ? ARCHETYPE_TOKEN_MAP[iconTok] : undefined;
        if (catArch && SOFTWARE_PLANE_SPECIFIC_ARCHETYPES.has(catArch)) {
          return catArch;
        }
        if (catArch === 'software-stack') {
          return 'software-stack';
        }
        if (iconArch && SOFTWARE_PLANE_SPECIFIC_ARCHETYPES.has(iconArch)) {
          return iconArch;
        }
        return 'software-stack';
      }
      return exact;
    }
  }

  // 4. Semantic substring fallback (domain-agnostic)
  const combined = `${archTok} ${iconTok} ${catTok}`;
  if (/\b(guest-vm|virtual-machine|vm-instance)\b/.test(combined)) return 'vm-instance';
  if (/\b(container|namespace|cgroup)\b/.test(combined)) return 'container-pod';
  if (/\b(hypervisor|virtualization-tier|vmm|vhost)\b/.test(combined)) return 'hypervisor-slab';
  if (/\b(gpu-slice|gpu-partition|mig|vgpu|mxgpu|gpu-tenancy)\b/.test(combined)) {
    return 'gpu-partition';
  }
  if (/\b(sriov|sr-iov|vf-array)\b/.test(combined)) return 'sriov-vf-array';
  if (/\b(secondary-controller|sub-controller)\b/.test(combined)) return 'secondary-controller';
  if (/\b(kernel-tier|kernel-subsystem|kernel-driver)\b/.test(combined)) return 'kernel-subsystem';
  if (/\b(software-tier|application|user-app|userspace|database-engine|ai-framework)\b/.test(combined)) {
    return 'app-process';
  }

  return entity.layerKind === 'software-plane' ? 'software-stack' : 'hardware-module';
}

/* ------------------------------------------------------------------------- */
/* Precision 2:1 Isometric Micro-Sculpture Primitives                        */
/* ------------------------------------------------------------------------- */

function ptIso(x: number, y: number, z = 0): IsoPoint {
  return {
    x: (x - y) * ISO_COS,
    y: (x + y) * ISO_SIN - z,
  };
}

function isoPrismPaths(x: number, y: number, w: number, h: number, z0: number, z1: number) {
  const nw = ptIso(x, y, z1);
  const ne = ptIso(x + w, y, z1);
  const se = ptIso(x + w, y + h, z1);
  const sw = ptIso(x, y + h, z1);
  const seBot = ptIso(x + w, y + h, z0);

  const top = pointsToSvgPath([nw, ne, se, sw], true);
  const left = pointsToSvgPath([sw, se, seBot, ptIso(x, y + h, z0)], true);
  const right = pointsToSvgPath([se, ne, ptIso(x + w, y, z0), seBot], true);
  const ridge = pointsToSvgPath([sw, se, ne], false);
  const spine = pointsToSvgPath([se, seBot], false);
  return { top, left, right, ridge, spine };
}

function isoPolyPath(pts: Array<[number, number, number]>, closed = true): string {
  return pointsToSvgPath(
    pts.map(([x, y, z]) => ptIso(x, y, z)),
    closed,
  );
}

function isoLinePath(x1: number, y1: number, x2: number, y2: number, z: number): string {
  return pointsToSvgPath([ptIso(x1, y1, z), ptIso(x2, y2, z)], false);
}

interface PrismProps {
  x: number;
  y: number;
  w: number;
  h: number;
  z0: number;
  z1: number;
  topFill: string;
  leftFill: string;
  rightFill: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  specular?: boolean;
  specularColor?: string;
  specularWidth?: number;
}

const MicroPrism: React.FC<PrismProps> = ({
  x,
  y,
  w,
  h,
  z0,
  z1,
  topFill,
  leftFill,
  rightFill,
  stroke = 'rgba(15, 23, 42, 0.5)',
  strokeWidth = 0.5,
  opacity = 1,
  specular = true,
  specularColor = 'rgba(255, 255, 255, 0.58)',
  specularWidth = 0.65,
}) => {
  const { top, left, right, ridge, spine } = isoPrismPaths(x, y, w, h, z0, z1);
  return (
    <g opacity={opacity}>
      {z1 > z0 && (
        <>
          <path
            d={left}
            fill={leftFill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <path
            d={right}
            fill={rightFill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        </>
      )}
      <path
        d={top}
        fill={topFill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      {specular && (
        <>
          <path
            d={ridge}
            fill="none"
            stroke={specularColor}
            strokeWidth={specularWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {z1 - z0 >= 1.6 && (
            <path
              d={spine}
              fill="none"
              stroke={specularColor}
              strokeWidth={specularWidth * 0.78}
              strokeLinecap="round"
              opacity={0.7}
            />
          )}
        </>
      )}
    </g>
  );
};

interface PedestalShadowProps {
  rx?: number;
  ry?: number;
  offsetY?: number;
  isHero?: boolean;
  accent: string;
}

const PedestalContactShadow: React.FC<PedestalShadowProps> = ({
  rx = 24,
  ry = 13.5,
  offsetY = 2.2,
  isHero = false,
  accent,
}) => (
  <g pointerEvents="none">
    <ellipse
      cx={0}
      cy={offsetY}
      rx={rx * (isHero ? 1.08 : 1)}
      ry={ry * (isHero ? 1.08 : 1)}
      fill={`url(#${ISO_SHADER_IDS.pedestalAo}) rgba(2, 6, 23, 0.24)`}
    />
    {isHero && (
      <ellipse
        cx={0}
        cy={offsetY - 0.8}
        rx={rx * 0.94}
        ry={ry * 0.92}
        fill="none"
        stroke={hexToRgba(accent, 0.28)}
        strokeWidth={0.55}
        strokeDasharray="2.4 2.2"
      />
    )}
  </g>
);

interface IsoCylinderProps {
  cx: number;
  cy: number;
  z0: number;
  z1: number;
  rX: number;
  rY: number;
  bodyFill: string;
  capFill: string;
  polarityAngle?: boolean;
}

const IsoCylinder: React.FC<IsoCylinderProps> = ({
  cx,
  cy,
  z0,
  z1,
  rX,
  rY,
  bodyFill,
  capFill,
  polarityAngle = true,
}) => {
  const bot = ptIso(cx, cy, z0);
  const neck = ptIso(cx, cy, z1 - 1.3);
  const top = ptIso(cx, cy, z1);

  return (
    <g>
      {/* Contact AO shadow ring around capacitor base */}
      <ellipse
        cx={bot.x}
        cy={bot.y + 0.7}
        rx={rX * 1.16}
        ry={rY * 1.16}
        fill="rgba(2, 6, 23, 0.36)"
      />
      {/* Curved 3D polymer-tantalum cylinder wall */}
      <path
        d={`M ${(top.x - rX).toFixed(2)} ${top.y.toFixed(2)} L ${(bot.x - rX).toFixed(2)} ${bot.y.toFixed(2)} A ${rX} ${rY} 0 0 0 ${(bot.x + rX).toFixed(2)} ${bot.y.toFixed(2)} L ${(top.x + rX).toFixed(2)} ${top.y.toFixed(2)} Z`}
        fill={bodyFill}
        stroke="#78350F"
        strokeWidth={0.52}
        strokeLinejoin="round"
      />
      {/* Upper dark crimp band */}
      <path
        d={`M ${(neck.x - rX).toFixed(2)} ${neck.y.toFixed(2)} A ${rX} ${rY} 0 0 0 ${(neck.x + rX).toFixed(2)} ${neck.y.toFixed(2)}`}
        fill="none"
        stroke="rgba(69, 26, 3, 0.65)"
        strokeWidth={0.75}
      />
      {/* Brushed metallic silver top cap */}
      <ellipse
        cx={top.x}
        cy={top.y}
        rx={rX}
        ry={rY}
        fill={capFill}
        stroke="#64748B"
        strokeWidth={0.52}
      />
      {/* 1px bright specular front arc on cylinder crown */}
      <path
        d={`M ${(top.x - rX * 0.88).toFixed(2)} ${(top.y + rY * 0.22).toFixed(2)} A ${rX} ${rY} 0 0 0 ${(top.x + rX * 0.88).toFixed(2)} ${(top.y + rY * 0.22).toFixed(2)}`}
        fill="none"
        stroke="rgba(255, 255, 255, 0.85)"
        strokeWidth={0.68}
        strokeLinecap="round"
      />
      {/* Polarity cathode crescent/bar */}
      {polarityAngle && (
        <line
          x1={top.x - rX * 0.48}
          y1={top.y - rY * 0.28}
          x2={top.x + rX * 0.48}
          y2={top.y + rY * 0.28}
          stroke="#78350F"
          strokeWidth={1.05}
          strokeLinecap="round"
        />
      )}
    </g>
  );
};

/* ------------------------------------------------------------------------- */
/* Precomputed Sorted Component Arrays (Exact Isometric Painter's Order)     */
/* ------------------------------------------------------------------------- */

const CPU_SMD_RING: Array<{ x: number; y: number; horiz: boolean }> = [
  { x: -12.6, y: -6.5, horiz: false },
  { x: -6.5, y: -12.6, horiz: true },
  { x: -12.6, y: -1.0, horiz: false },
  { x: -1.0, y: -12.6, horiz: true },
  { x: 4.5, y: -12.6, horiz: true },
  { x: -12.6, y: 4.5, horiz: false },
  { x: 11.2, y: -6.5, horiz: false },
  { x: -6.5, y: 11.2, horiz: true },
  { x: 11.2, y: -1.0, horiz: false },
  { x: -1.0, y: 11.2, horiz: true },
  { x: 11.2, y: 4.5, horiz: false },
  { x: 4.5, y: 11.2, horiz: true },
].sort((a, b) => a.x + a.y - (b.x + b.y));

const GPU_HBM_BACK: Array<{ x: number; y: number }> = [
  { x: -13.4, y: -7.4 },
  { x: -13.4, y: -1.3 },
  { x: 8.4, y: -7.4 },
].sort((a, b) => a.x + a.y - (b.x + b.y));

const GPU_HBM_FRONT: Array<{ x: number; y: number }> = [
  { x: -13.4, y: 4.8 },
  { x: 8.4, y: -1.3 },
  { x: 8.4, y: 4.8 },
].sort((a, b) => a.x + a.y - (b.x + b.y));

const PLP_CAP_BANK: Array<{ cx: number; cy: number; z1: number }> = [
  { cx: -9.4, cy: -1.0, z1: 12.6 },
  { cx: -1.4, cy: -1.0, z1: 13.2 },
  { cx: -5.4, cy: 6.4, z1: 12.6 },
  { cx: 6.6, cy: -1.0, z1: 12.6 },
  { cx: 3.2, cy: 6.4, z1: 12.8 },
].sort((a, b) => a.cx + a.cy - (b.cx + b.cy));

const QUEUE_RING_SLOTS = Array.from({ length: 12 }, (_, slotIdx) => {
  const angle = (slotIdx / 12) * Math.PI * 2 - Math.PI * 0.75;
  const cx = Math.cos(angle) * 9.4;
  const cy = Math.sin(angle) * 9.4;
  return {
    slotIdx,
    x: cx - 2.05,
    y: cy - 2.05,
    cx,
    cy,
  };
}).sort((a, b) => a.cx + a.cy - (b.cx + b.cy));

const WAFER_TSV_PILLARS: Array<[number, number]> = [
  [-6.8, -6.8],
  [0.0, -6.8],
  [-6.8, 0.0],
  [6.8, -6.8],
  [0.0, 0.0],
  [-6.8, 6.8],
  [6.8, 0.0],
  [0.0, 6.8],
  [6.8, 6.8],
];

export interface IsoHardwareSculptureProps {
  entity: Pick<Entity, 'visualArchetype' | 'iconType' | 'category' | 'zoneColor'> & {
    layerKind?: Entity['layerKind'];
  };
  accentColor?: string;
  theme: 'light' | 'dark';
  scale?: number;
  variant?: 'standard' | 'hero';
  isHighlighted?: boolean;
  explodeFactor?: number;
  showHeatsink?: boolean;
  xrayMode?: boolean;
}

export const IsoHardwareSculpture: React.FC<IsoHardwareSculptureProps> = React.memo(
  ({
    entity,
    accentColor,
    theme,
    scale = 1,
    variant = 'standard',
    isHighlighted = false,
  }) => {
    const archetype = resolveSculptureArchetype(entity);
    const isHbfVariant = normalizeToken(entity.visualArchetype) === 'hbf-cube';
    const isHero = variant === 'hero' || scale >= 1.18;

    const accent = accentColor || entity.zoneColor || '#3B82F6';
    const brightAccent = shadeHexColor(accent, theme === 'dark' ? 0.36 : 0.18);
    const midAccent = shadeHexColor(accent, -0.14);
    const deepAccent = shadeHexColor(accent, -0.42);

    // Rich multi-stop shader paint references with instant solid hex fallbacks
    const pcbTop = `url(#${ISO_SHADER_IDS.pcbTop}) ${theme === 'dark' ? '#0F3D36' : '#115E59'}`;
    const pcbLeft = `url(#${ISO_SHADER_IDS.pcbLeft}) #0B2F28`;
    const pcbRight = `url(#${ISO_SHADER_IDS.pcbRight}) #06201B`;

    const siliconTop = `url(#${ISO_SHADER_IDS.siliconTop}) ${theme === 'dark' ? '#1E293B' : '#475569'}`;
    const siliconLeft = `url(#${ISO_SHADER_IDS.siliconLeft}) ${theme === 'dark' ? '#0F172A' : '#334155'}`;
    const siliconRight = `url(#${ISO_SHADER_IDS.siliconRight}) ${theme === 'dark' ? '#020617' : '#1E293B'}`;
    const tensorDieTop = `url(#${ISO_SHADER_IDS.tensorDieTop}) #1E293B`;

    const nickelTop = `url(#${ISO_SHADER_IDS.nickelTop}) ${theme === 'dark' ? '#CBD5E1' : '#E2E8F0'}`;
    const nickelLeft = `url(#${ISO_SHADER_IDS.nickelLeft}) ${theme === 'dark' ? '#94A3B8' : '#CBD5E1'}`;
    const nickelRight = `url(#${ISO_SHADER_IDS.nickelRight}) ${theme === 'dark' ? '#64748B' : '#94A3B8'}`;

    const goldTop = `url(#${ISO_SHADER_IDS.goldTop}) #FBBF24`;
    const goldLeft = `url(#${ISO_SHADER_IDS.goldLeft}) #F59E0B`;
    const goldRight = `url(#${ISO_SHADER_IDS.goldRight}) #B45309`;

    const copperTop = `url(#${ISO_SHADER_IDS.copperTop}) #FB923C`;
    const copperLeft = `url(#${ISO_SHADER_IDS.copperLeft}) #EA580C`;
    const copperRight = `url(#${ISO_SHADER_IDS.copperRight}) #9A3412`;

    const amberCylinderFill = `url(#${ISO_SHADER_IDS.amberCylinder}) #F59E0B`;
    const silverCapFill = `url(#${ISO_SHADER_IDS.capSilverTop}) #F1F5F9`;

    const waferGlassTop = `url(#${ISO_SHADER_IDS.waferGlassTop}) rgba(56, 189, 248, 0.38)`;
    const waferGlassLeft = `url(#${ISO_SHADER_IDS.waferGlassLeft}) rgba(30, 58, 138, 0.52)`;
    const waferGlassRight = `url(#${ISO_SHADER_IDS.waferGlassRight}) rgba(15, 23, 42, 0.68)`;
    const waferActiveTop = `url(#${ISO_SHADER_IDS.waferActiveTop}) #38BDF8`;

    const virtGlassTop = `url(#${ISO_SHADER_IDS.virtGlassTop}) rgba(167, 139, 250, 0.45)`;
    const virtGlassLeft = `url(#${ISO_SHADER_IDS.virtGlassLeft}) rgba(124, 58, 237, 0.55)`;
    const virtGlassRight = `url(#${ISO_SHADER_IDS.virtGlassRight}) rgba(91, 33, 182, 0.65)`;
    const containerTealTop = `url(#${ISO_SHADER_IDS.containerTealTop}) #14B8A6`;
    const containerTealLeft = `url(#${ISO_SHADER_IDS.containerTealLeft}) #0D9488`;
    const containerTealRight = `url(#${ISO_SHADER_IDS.containerTealRight}) #0F766E`;
    const appGlassTop = `url(#${ISO_SHADER_IDS.appGlassTop}) rgba(14, 165, 233, 0.45)`;
    const appGlassLeft = `url(#${ISO_SHADER_IDS.appGlassLeft}) rgba(2, 132, 199, 0.52)`;
    const appGlassRight = `url(#${ISO_SHADER_IDS.appGlassRight}) rgba(3, 105, 161, 0.6)`;
    const kernelTealTop = `url(#${ISO_SHADER_IDS.kernelTealTop}) rgba(6, 182, 212, 0.45)`;
    const kernelTealLeft = `url(#${ISO_SHADER_IDS.kernelTealLeft}) rgba(8, 145, 178, 0.54)`;
    const kernelTealRight = `url(#${ISO_SHADER_IDS.kernelTealRight}) rgba(14, 116, 144, 0.62)`;

    const gold = '#FBBF24';
    const goldDark = '#D97706';
    const rimStroke = isHighlighted ? brightAccent : 'rgba(15, 23, 42, 0.58)';
    const specHighlight = isHighlighted ? '#FFFFFF' : 'rgba(255, 255, 255, 0.72)';

    return (
      <g transform={`scale(${scale.toFixed(3)})`} pointerEvents="none">
        {/* ----------------------------------------------------------------- */}
        {/* 1. CPU SOCKET: Multi-layer Emerald Substrate + LGA + SMD + IHS    */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'cpu-socket' && (
          <>
            <PedestalContactShadow rx={25} ry={14} isHero={isHero} accent={accent} />

            {/* Lower gold LGA pin array carrier bed */}
            <MicroPrism
              x={-15.0}
              y={-15.0}
              w={30.0}
              h={30.0}
              z0={0}
              z1={0.9}
              topFill={goldTop}
              leftFill={goldLeft}
              rightFill={goldRight}
              stroke="#78350F"
              strokeWidth={0.4}
              specular={false}
            />

            {/* Multi-layer organic emerald substrate */}
            <MicroPrism
              x={-14.3}
              y={-14.3}
              w={28.6}
              h={28.6}
              z0={0.9}
              z1={3.1}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
              specularColor="rgba(167, 243, 208, 0.5)"
            />

            {/* Dense gold LGA perimeter contact pads along front-left & front-right rims */}
            {[-12, -9, -6, -3, 0, 3, 6, 9, 12].map((t) => {
              const pL = ptIso(t, 14.35, 1.05);
              const pR = ptIso(14.35, t, 1.05);
              return (
                <React.Fragment key={t}>
                  <circle cx={pL.x} cy={pL.y} r={0.78} fill={gold} stroke="#78350F" strokeWidth={0.22} />
                  <circle cx={pR.x} cy={pR.y} r={0.78} fill={goldDark} stroke="#78350F" strokeWidth={0.22} />
                </React.Fragment>
              );
            })}

            {/* Gold substrate alignment fiducials & Pin-1 triangle corner mark */}
            <path
              d={isoPolyPath(
                [
                  [-13.5, 10.6, 3.22],
                  [-10.6, 13.5, 3.22],
                  [-13.5, 13.5, 3.22],
                ],
                true,
              )}
              fill={goldTop}
              stroke="#78350F"
              strokeWidth={0.3}
            />
            {[
              [-12.8, -12.8],
              [12.8, -12.8],
              [12.8, 12.8],
            ].map(([fx, fy], idx) => {
              const pt = ptIso(fx, fy, 3.2);
              return <circle key={idx} cx={pt.x} cy={pt.y} r={0.72} fill={gold} />;
            })}

            {/* Tiny SMD MLCC decoupling capacitor ring around IHS perimeter */}
            {CPU_SMD_RING.map((smd, idx) => (
              <MicroPrism
                key={idx}
                x={smd.x}
                y={smd.y}
                w={smd.horiz ? 2.2 : 1.3}
                h={smd.horiz ? 1.3 : 2.2}
                z0={3.1}
                z1={4.0}
                topFill="#D97706"
                leftFill="#E2E8F0"
                rightFill="#92400E"
                stroke="rgba(15, 23, 42, 0.45)"
                strokeWidth={0.28}
                specular={false}
              />
            ))}

            {/* Stepped chamfered brushed-nickel IHS lower retention flange */}
            <MicroPrism
              x={-10.6}
              y={-10.6}
              w={21.2}
              h={21.2}
              z0={3.1}
              z1={5.6}
              topFill={nickelLeft}
              leftFill={nickelRight}
              rightFill="#475569"
              stroke="rgba(15, 23, 42, 0.55)"
              specularColor="rgba(255, 255, 255, 0.72)"
            />

            {/* Intermediate chamfer bevel step */}
            <MicroPrism
              x={-9.3}
              y={-9.3}
              w={18.6}
              h={18.6}
              z0={5.6}
              z1={6.7}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={nickelRight}
              strokeWidth={0.38}
              specular={false}
            />

            {/* Upper brushed-nickel IHS plateau */}
            <MicroPrism
              x={-8.0}
              y={-8.0}
              w={16.0}
              h={16.0}
              z0={6.7}
              z1={9.0}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={nickelRight}
              stroke={hexToRgba(accent, 0.72)}
              strokeWidth={0.62}
              specularColor="#FFFFFF"
              specularWidth={0.95}
            />

            {/* Laser-etched multi-core compute chiplet reticle & central I/O hub */}
            <path
              d={isoPolyPath(
                [
                  [-6.0, -6.0, 9.15],
                  [6.0, -6.0, 9.15],
                  [6.0, 6.0, 9.15],
                  [-6.0, 6.0, 9.15],
                ],
                true,
              )}
              fill="none"
              stroke={hexToRgba(deepAccent, 0.55)}
              strokeWidth={0.55}
            />
            <path
              d={[
                isoLinePath(-6.0, -2.0, 6.0, -2.0, 9.18),
                isoLinePath(-6.0, 2.0, 6.0, 2.0, 9.18),
                isoLinePath(-2.0, -6.0, -2.0, 6.0, 9.18),
                isoLinePath(2.0, -6.0, 2.0, 6.0, 9.18),
              ].join(' ')}
              stroke={accent}
              strokeWidth={0.82}
              opacity={0.92}
            />
            {/* Central coherent I/O die emblem etched on IHS */}
            <path
              d={isoPolyPath(
                [
                  [-1.9, -1.9, 9.22],
                  [1.9, -1.9, 9.22],
                  [1.9, 1.9, 9.22],
                  [-1.9, 1.9, 9.22],
                ],
                true,
              )}
              fill={hexToRgba(accent, 0.25)}
              stroke={deepAccent}
              strokeWidth={0.65}
            />
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 2. GPU ACCELERATOR: CoWoS + PCIe Gold Fingers + 6x HBM3e + Fins   */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'gpu-accelerator' && (
          <>
            <PedestalContactShadow rx={27} ry={15} isHero={isHero} accent={accent} />

            {/* Protruding PCIe x16 card-edge PCB tongue & gleaming 24K gold edge fingers */}
            <MicroPrism
              x={-11.8}
              y={12.0}
              w={23.6}
              h={3.6}
              z0={0}
              z1={1.8}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              strokeWidth={0.42}
            />
            {[-10.2, -7.6, -5.0, -2.4, 1.2, 3.8, 6.4, 9.0].map((gx) => (
              <MicroPrism
                key={gx}
                x={gx}
                y={12.6}
                w={1.7}
                h={2.9}
                z0={1.8}
                z1={2.35}
                topFill={goldTop}
                leftFill={goldLeft}
                rightFill={goldRight}
                strokeWidth={0.22}
                specular={false}
              />
            ))}

            {/* Full CoWoS emerald organic module substrate */}
            <MicroPrism
              x={-16.2}
              y={-13.2}
              w={32.4}
              h={25.6}
              z0={0}
              z1={2.3}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
            />

            {/* Burnished copper heatpipe rails running along back heatsink shroud */}
            <MicroPrism
              x={-15.0}
              y={-12.3}
              w={30.0}
              h={1.5}
              z0={2.3}
              z1={4.4}
              topFill={copperTop}
              leftFill={copperLeft}
              rightFill={copperRight}
              strokeWidth={0.35}
            />
            <MicroPrism
              x={-15.0}
              y={-10.1}
              w={30.0}
              h={1.3}
              z0={2.3}
              z1={4.2}
              topFill={copperTop}
              leftFill={copperLeft}
              rightFill={copperRight}
              strokeWidth={0.35}
            />

            {/* Finned heatsink shroud along back rail (9 precision vertical fins) */}
            {[-13.8, -10.4, -7.0, -3.6, -0.2, 3.2, 6.6, 10.0, 13.0].map((fx, i) => (
              <MicroPrism
                key={fx}
                x={fx}
                y={-12.5}
                w={1.75}
                h={3.8}
                z0={2.3}
                z1={9.0}
                topFill={i % 2 === 0 ? nickelTop : copperTop}
                leftFill={i % 2 === 0 ? nickelLeft : copperLeft}
                rightFill={i % 2 === 0 ? nickelRight : copperRight}
                strokeWidth={0.32}
                specularWidth={0.5}
              />
            ))}

            {/* 2.5D Silicon CoWoS Interposer Slab */}
            <MicroPrism
              x={-14.6}
              y={-8.2}
              w={29.2}
              h={19.4}
              z0={2.3}
              z1={3.6}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={goldDark}
              strokeWidth={0.55}
            />

            {/* Back 3 HBM3e 4-high 3D memory cube stacks (painter-sorted behind/left of central die) */}
            {GPU_HBM_BACK.map((cube, cIdx) => (
              <React.Fragment key={`hbm-b-${cIdx}`}>
                {[0, 1, 2, 3].map((tier) => (
                  <MicroPrism
                    key={tier}
                    x={cube.x}
                    y={cube.y}
                    w={5.0}
                    h={5.2}
                    z0={3.6 + tier * 1.42}
                    z1={4.82 + tier * 1.42}
                    topFill={tier === 3 ? brightAccent : tier % 2 === 0 ? midAccent : siliconTop}
                    leftFill={tier === 3 ? accent : deepAccent}
                    rightFill="#020617"
                    stroke={tier === 3 ? '#FFFFFF' : 'rgba(15, 23, 42, 0.65)'}
                    strokeWidth={0.35}
                    specular={tier === 3}
                  />
                ))}
              </React.Fragment>
            ))}

            {/* Mirror-dark central GPU tensor compute die */}
            <MicroPrism
              x={-6.8}
              y={-7.0}
              w={13.6}
              h={16.8}
              z0={3.6}
              z1={9.3}
              topFill={tensorDieTop}
              leftFill="#1E293B"
              rightFill="#020617"
              stroke={brightAccent}
              strokeWidth={0.8}
              specularColor="#FFFFFF"
              specularWidth={0.95}
            />

            {/* High-density Tensor Core / GPC execution grid + central L2 crossbar spine */}
            <path
              d={isoPolyPath(
                [
                  [-1.2, -5.8, 9.48],
                  [1.2, -5.8, 9.48],
                  [1.2, 8.4, 9.48],
                  [-1.2, 8.4, 9.48],
                ],
                true,
              )}
              fill={hexToRgba(brightAccent, 0.32)}
              stroke={brightAccent}
              strokeWidth={0.48}
            />
            <path
              d={[
                isoLinePath(-5.4, -3.6, 5.4, -3.6, 9.5),
                isoLinePath(-5.4, -0.2, 5.4, -0.2, 9.5),
                isoLinePath(-5.4, 3.2, 5.4, 3.2, 9.5),
                isoLinePath(-5.4, 6.4, 5.4, 6.4, 9.5),
                isoLinePath(-3.4, -5.6, -3.4, 8.4, 9.5),
                isoLinePath(3.4, -5.6, 3.4, 8.4, 9.5),
              ].join(' ')}
              stroke={brightAccent}
              strokeWidth={0.68}
              opacity={0.92}
            />

            {/* Front 3 HBM3e 4-high 3D memory cube stacks (painter-sorted in front/right of central die) */}
            {GPU_HBM_FRONT.map((cube, cIdx) => (
              <React.Fragment key={`hbm-f-${cIdx}`}>
                {[0, 1, 2, 3].map((tier) => (
                  <MicroPrism
                    key={tier}
                    x={cube.x}
                    y={cube.y}
                    w={5.0}
                    h={5.2}
                    z0={3.6 + tier * 1.42}
                    z1={4.82 + tier * 1.42}
                    topFill={tier === 3 ? brightAccent : tier % 2 === 0 ? midAccent : siliconTop}
                    leftFill={tier === 3 ? accent : deepAccent}
                    rightFill="#020617"
                    stroke={tier === 3 ? '#FFFFFF' : 'rgba(15, 23, 42, 0.65)'}
                    strokeWidth={0.35}
                    specular={tier === 3}
                  />
                ))}
              </React.Fragment>
            ))}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 3. DRAM DIMM: 3 Upright DDR5 RDIMMs + Latches + 8 ICs + PMIC Hub  */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'dram-dimm' && (
          <>
            <PedestalContactShadow rx={26} ry={14.5} isHero={isHero} accent={accent} />

            {/* Memory channel motherboard base plane */}
            <MicroPrism
              x={-15.2}
              y={-11.5}
              w={30.4}
              h={23.4}
              z0={0}
              z1={1.2}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={rimStroke}
              strokeWidth={0.45}
            />

            {/* 3 Upright Angled Isometric DDR5 RDIMM Modules (back-to-front: -7.4, 0.2, 7.8) */}
            {[-7.4, 0.2, 7.8].map((sy, stickIdx) => (
              <React.Fragment key={sy}>
                {/* Molded DIMM retention socket rail */}
                <MicroPrism
                  x={-14.2}
                  y={sy - 1.5}
                  w={28.4}
                  h={3.4}
                  z0={1.2}
                  z1={3.0}
                  topFill={nickelLeft}
                  leftFill={siliconLeft}
                  rightFill={siliconRight}
                  strokeWidth={0.38}
                />
                {/* Left & Right upright white/metallic DIMM ejector latches */}
                <MicroPrism
                  x={-15.1}
                  y={sy - 1.3}
                  w={1.4}
                  h={3.0}
                  z0={1.2}
                  z1={6.8}
                  topFill={nickelTop}
                  leftFill={nickelLeft}
                  rightFill={nickelRight}
                  strokeWidth={0.32}
                />
                <MicroPrism
                  x={13.7}
                  y={sy - 1.3}
                  w={1.4}
                  h={3.0}
                  z0={1.2}
                  z1={6.8}
                  topFill={nickelTop}
                  leftFill={nickelLeft}
                  rightFill={nickelRight}
                  strokeWidth={0.32}
                />

                {/* 24K Gold DDR5 contact fingers seated into the slot */}
                {[-12.0, -9.2, -6.4, -3.6, 2.2, 5.0, 7.8, 10.6].map((gx) => (
                  <MicroPrism
                    key={gx}
                    x={gx}
                    y={sy - 0.5}
                    w={1.7}
                    h={1.7}
                    z0={2.8}
                    z1={4.1}
                    topFill={goldTop}
                    leftFill={goldLeft}
                    rightFill={goldRight}
                    strokeWidth={0.2}
                    specular={false}
                  />
                ))}

                {/* Upright emerald DDR5 RDIMM PCB blade */}
                <MicroPrism
                  x={-13.4}
                  y={sy - 0.55}
                  w={26.8}
                  h={1.85}
                  z0={3.8}
                  z1={14.6}
                  topFill={stickIdx === 1 ? brightAccent : pcbTop}
                  leftFill={pcbTop}
                  rightFill={pcbRight}
                  stroke={rimStroke}
                  specularColor={specHighlight}
                />

                {/* Left bank: 4 dark DDR5 DRAM IC packages */}
                {[-12.4, -9.6, -6.8, -4.0].map((cx) => (
                  <MicroPrism
                    key={cx}
                    x={cx}
                    y={sy + 1.15}
                    w={2.25}
                    h={0.85}
                    z0={5.3}
                    z1={12.8}
                    topFill={siliconTop}
                    leftFill="#0F172A"
                    rightFill="#020617"
                    stroke={hexToRgba(brightAccent, 0.55)}
                    strokeWidth={0.3}
                    specular={false}
                  />
                ))}

                {/* Central DDR5 RCD + PMIC controller hub with copper power inductor */}
                <MicroPrism
                  x={-1.15}
                  y={sy + 1.15}
                  w={2.4}
                  h={1.05}
                  z0={5.0}
                  z1={13.4}
                  topFill={goldTop}
                  leftFill={copperLeft}
                  rightFill="#020617"
                  stroke="#FEF08A"
                  strokeWidth={0.35}
                />

                {/* Right bank: 4 dark DDR5 DRAM IC packages */}
                {[1.9, 4.7, 7.5, 10.3].map((cx) => (
                  <MicroPrism
                    key={cx}
                    x={cx}
                    y={sy + 1.15}
                    w={2.25}
                    h={0.85}
                    z0={5.3}
                    z1={12.8}
                    topFill={siliconTop}
                    leftFill="#0F172A"
                    rightFill="#020617"
                    stroke={hexToRgba(brightAccent, 0.55)}
                    strokeWidth={0.3}
                    specular={false}
                  />
                ))}
              </React.Fragment>
            ))}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 4. ROOT COMPLEX: 4 SerDes Transceivers + Coherent NoC Mesh + LEDs */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'root-complex' && (
          <>
            <PedestalContactShadow rx={26} ry={14.5} isHero={isHero} accent={accent} />

            {/* Back-North & Back-West directional SerDes transceiver blocks */}
            <MicroPrism
              x={-4.8}
              y={-16.4}
              w={9.6}
              h={4.2}
              z0={0}
              z1={4.0}
              topFill={nickelTop}
              leftFill={goldLeft}
              rightFill={nickelRight}
              strokeWidth={0.45}
            />
            <MicroPrism
              x={-16.4}
              y={-4.8}
              w={4.2}
              h={9.6}
              z0={0}
              z1={4.0}
              topFill={nickelTop}
              leftFill={goldLeft}
              rightFill={nickelRight}
              strokeWidth={0.45}
            />

            {/* Main chipset organic package carrier */}
            <MicroPrism
              x={-12.6}
              y={-12.6}
              w={25.2}
              h={25.2}
              z0={0}
              z1={3.4}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={rimStroke}
            />

            {/* Front-East & Front-South directional SerDes transceiver blocks */}
            <MicroPrism
              x={12.2}
              y={-4.8}
              w={4.2}
              h={9.6}
              z0={0}
              z1={4.0}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={goldRight}
              strokeWidth={0.45}
            />
            <MicroPrism
              x={-4.8}
              y={12.2}
              w={9.6}
              h={4.2}
              z0={0}
              z1={4.0}
              topFill={nickelTop}
              leftFill={goldLeft}
              rightFill={nickelRight}
              strokeWidth={0.45}
            />

            {/* Gold differential lane traces radiating from center to all 4 SerDes blocks */}
            {[-2.2, 0, 2.2].map((t) => (
              <path
                key={t}
                d={[
                  isoLinePath(t, -12.4, t, -8.8, 3.6),
                  isoLinePath(t, 8.8, t, 12.4, 3.6),
                  isoLinePath(-12.4, t, -8.8, t, 3.6),
                  isoLinePath(8.8, t, 12.4, t, 3.6),
                ].join(' ')}
                stroke={gold}
                strokeWidth={0.68}
              />
            ))}

            {/* Stepped coherent bridge interposer */}
            <MicroPrism
              x={-9.2}
              y={-9.2}
              w={18.4}
              h={18.4}
              z0={3.4}
              z1={6.0}
              topFill={midAccent}
              leftFill={deepAccent}
              rightFill={siliconRight}
              strokeWidth={0.5}
            />

            {/* Elevated dark mirror NoC mesh chipset die */}
            <MicroPrism
              x={-6.8}
              y={-6.8}
              w={13.6}
              h={13.6}
              z0={6.0}
              z1={9.0}
              topFill={tensorDieTop}
              leftFill={deepAccent}
              rightFill="#020617"
              stroke={brightAccent}
              strokeWidth={0.8}
              specularColor="#FFFFFF"
            />

            {/* Glowing 3x3 Coherent NoC Mesh Grid & Router Intersections on top */}
            <path
              d={[
                isoLinePath(-5.2, -3.2, 5.2, -3.2, 9.2),
                isoLinePath(-5.2, 0, 5.2, 0, 9.2),
                isoLinePath(-5.2, 3.2, 5.2, 3.2, 9.2),
                isoLinePath(-3.2, -5.2, -3.2, 5.2, 9.2),
                isoLinePath(0, -5.2, 0, 5.2, 9.2),
                isoLinePath(3.2, -5.2, 3.2, 5.2, 9.2),
              ].join(' ')}
              stroke={brightAccent}
              strokeWidth={0.82}
            />
            {[-3.2, 0, 3.2].map((mx) =>
              [-3.2, 0, 3.2].map((my) => {
                const pt = ptIso(mx, my, 9.3);
                const isCenter = mx === 0 && my === 0;
                return (
                  <circle
                    key={`${mx}-${my}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={isCenter ? 2.0 : 0.95}
                    fill={isCenter ? gold : '#E0F2FE'}
                    stroke={isCenter ? '#020617' : brightAccent}
                    strokeWidth={0.45}
                  />
                );
              }),
            )}

            {/* Directional SerDes transceiver link/activity LEDs */}
            {[
              { x: 0, y: -14.2, color: '#34D399' },
              { x: -14.2, y: 0, color: '#38BDF8' },
              { x: 14.2, y: 0, color: '#34D399' },
              { x: 0, y: 14.2, color: gold },
            ].map((led, idx) => {
              const p = ptIso(led.x, led.y, 4.25);
              return <circle key={idx} cx={p.x} cy={p.y} r={1.05} fill={led.color} />;
            })}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 5. SWITCH FABRIC: Multi-Lane Crossbar + Gearbox Retimers + LEDs   */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'switch-fabric' && (
          <>
            <PedestalContactShadow rx={27} ry={15} isHero={isHero} accent={accent} />

            {/* Multi-lane crossbar switch chassis */}
            <MicroPrism
              x={-15.4}
              y={-12.2}
              w={30.8}
              h={24.4}
              z0={0}
              z1={5.8}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={rimStroke}
            />

            {/* Ingress Gearbox Retimer Blocks along left margin */}
            {[-7.8, -3.0, 1.8, 6.6].map((gy) => (
              <MicroPrism
                key={`gb-l-${gy}`}
                x={-14.2}
                y={gy}
                w={2.6}
                h={3.2}
                z0={5.8}
                z1={7.5}
                topFill={copperTop}
                leftFill={copperLeft}
                rightFill={copperRight}
                strokeWidth={0.32}
              />
            ))}

            {/* Central non-blocking silicon crossbar matrix plate */}
            <MicroPrism
              x={-10.6}
              y={-9.2}
              w={21.2}
              h={18.4}
              z0={5.8}
              z1={8.2}
              topFill={tensorDieTop}
              leftFill={deepAccent}
              rightFill="#020617"
              stroke={brightAccent}
              strokeWidth={0.72}
              specularColor="#FFFFFF"
            />

            {/* Egress Gearbox Retimer Blocks along right margin */}
            {[-7.8, -3.0, 1.8, 6.6].map((gy) => (
              <MicroPrism
                key={`gb-r-${gy}`}
                x={11.6}
                y={gy}
                w={2.6}
                h={3.2}
                z0={5.8}
                z1={7.5}
                topFill={goldTop}
                leftFill={goldLeft}
                rightFill={goldRight}
                strokeWidth={0.32}
              />
            ))}

            {/* High-density parallel differential lane traces & switching crosspoints */}
            {[-6.4, -3.8, -1.2, 1.4, 4.0, 6.6].map((ly) => (
              <path
                key={`hl-${ly}`}
                d={isoLinePath(-9.2, ly, 9.2, ly, 8.42)}
                stroke={brightAccent}
                strokeWidth={0.78}
                opacity={0.92}
              />
            ))}
            {[-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((lx) => (
              <path
                key={`vl-${lx}`}
                d={isoLinePath(lx, -7.6, lx, 7.6, 8.42)}
                stroke={gold}
                strokeWidth={0.62}
                opacity={0.82}
              />
            ))}
            {[
              [-4.5, -3.8],
              [1.5, -1.2],
              [-1.5, 4.0],
              [4.5, 1.4],
              [7.5, 6.6],
            ].map(([cx, cy], idx) => {
              const pt = ptIso(cx, cy, 8.5);
              return <circle key={idx} cx={pt.x} cy={pt.y} r={0.95} fill="#FFFFFF" />;
            })}

            {/* Per-port link & activity LEDs along front-left and front-right bevel walls */}
            {[-11.5, -7.0, -2.5, 2.0, 6.5, 11.0].map((px, idx) => {
              const ledPt = ptIso(px, 12.25, 3.1);
              return (
                <circle
                  key={`led-l-${px}`}
                  cx={ledPt.x}
                  cy={ledPt.y}
                  r={1.02}
                  fill={idx % 2 === 0 ? '#34D399' : brightAccent}
                />
              );
            })}
            {[-8.0, -2.5, 3.0, 8.5].map((py, idx) => {
              const ledPt = ptIso(15.45, py, 3.1);
              return (
                <circle
                  key={`led-r-${py}`}
                  cx={ledPt.x}
                  cy={ledPt.y}
                  r={0.95}
                  fill={idx % 2 === 0 ? gold : '#34D399'}
                />
              );
            })}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 6. CONTROLLER ASIC: BGA + Gold Bond Ring + HFE/FTL/SEC/ECC + Slug */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'controller-asic' && (
          <>
            <PedestalContactShadow rx={25.5} ry={14} isHero={isHero} accent={accent} />

            {/* Underneath BGA solder ball spheres visible along bottom front perimeter */}
            {[-11, -7, -3, 1, 5, 9, 13].map((b) => {
              const bL = ptIso(b, 14.2, 0.45);
              const bR = ptIso(14.2, b, 0.45);
              return (
                <React.Fragment key={b}>
                  <circle cx={bL.x} cy={bL.y} r={0.95} fill={nickelLeft} stroke="#334155" strokeWidth={0.25} />
                  <circle cx={bR.x} cy={bR.y} r={0.95} fill={nickelRight} stroke="#1E293B" strokeWidth={0.25} />
                </React.Fragment>
              );
            })}

            {/* Dark BGA SoC organic substrate */}
            <MicroPrism
              x={-14.4}
              y={-14.4}
              w={28.8}
              h={28.8}
              z0={0.7}
              z1={3.3}
              topFill={siliconTop}
              leftFill="#0F172A"
              rightFill="#020617"
              stroke={rimStroke}
            />

            {/* Continuous 24K gold wire-bond perimeter ring + bond pads */}
            <path
              d={isoPolyPath(
                [
                  [-12.1, -12.1, 3.42],
                  [12.1, -12.1, 3.42],
                  [12.1, 12.1, 3.42],
                  [-12.1, 12.1, 3.42],
                ],
                true,
              )}
              fill="none"
              stroke={gold}
              strokeWidth={0.75}
            />
            {[-9.6, -4.8, 0, 4.8, 9.6].map((b) => {
              const p1 = ptIso(b, -12.6, 3.45);
              const p2 = ptIso(b, 12.6, 3.45);
              const p3 = ptIso(-12.6, b, 3.45);
              const p4 = ptIso(12.6, b, 3.45);
              return (
                <React.Fragment key={b}>
                  <circle cx={p1.x} cy={p1.y} r={0.68} fill={gold} />
                  <circle cx={p2.x} cy={p2.y} r={0.68} fill={gold} />
                  <circle cx={p3.x} cy={p3.y} r={0.68} fill={gold} />
                  <circle cx={p4.x} cy={p4.y} r={0.68} fill={gold} />
                </React.Fragment>
              );
            })}

            {/* Exposed 4-Quadrant Silicon Floorplan (HFE, FTL, SEC, ECC) sorted back-to-front */}
            {[
              {
                tag: 'HFE',
                x: -10.2,
                y: -10.2,
                top: brightAccent,
                left: accent,
                detail: [
                  isoLinePath(-9.2, -7.8, -2.0, -7.8, 7.18),
                  isoLinePath(-9.2, -5.6, -2.0, -5.6, 7.18),
                  isoLinePath(-9.2, -3.4, -2.0, -3.4, 7.18),
                ].join(' '),
              },
              {
                tag: 'FTL',
                x: 1.0,
                y: -10.2,
                top: midAccent,
                left: deepAccent,
                detail: [
                  isoLinePath(2.0, -5.6, 9.2, -5.6, 7.18),
                  isoLinePath(5.6, -9.2, 5.6, -2.0, 7.18),
                ].join(' '),
              },
              {
                tag: 'SEC',
                x: -10.2,
                y: 1.0,
                top: '#7C3AED',
                left: '#4C1D95',
                detail: isoPolyPath(
                  [
                    [-8.2, 3.0, 7.18],
                    [-3.0, 3.0, 7.18],
                    [-3.0, 8.2, 7.18],
                    [-8.2, 8.2, 7.18],
                  ],
                  true,
                ),
              },
              {
                tag: 'ECC',
                x: 1.0,
                y: 1.0,
                top: goldTop,
                left: copperLeft,
                detail: [
                  isoLinePath(2.2, 3.8, 9.0, 3.8, 7.18),
                  isoLinePath(2.2, 6.2, 9.0, 6.2, 7.18),
                  isoLinePath(4.4, 2.2, 4.4, 9.0, 7.18),
                  isoLinePath(6.8, 2.2, 6.8, 9.0, 7.18),
                ].join(' '),
              },
            ].map((quad) => {
              const labelCenter = ptIso(quad.x + 4.6, quad.y + 4.6, 7.3);
              return (
                <React.Fragment key={quad.tag}>
                  <MicroPrism
                    x={quad.x}
                    y={quad.y}
                    w={9.2}
                    h={9.2}
                    z0={3.3}
                    z1={7.05}
                    topFill={quad.top}
                    leftFill={quad.left}
                    rightFill="#020617"
                    stroke="#020617"
                    strokeWidth={0.5}
                  />
                  <path
                    d={quad.detail}
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.58)"
                    strokeWidth={0.48}
                  />
                  {isHero && (
                    <text
                      x={labelCenter.x}
                      y={labelCenter.y + 1.4}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize={3.6}
                      fontWeight={800}
                      fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                      paintOrder="stroke"
                      stroke="rgba(2, 6, 23, 0.85)"
                      strokeWidth={0.9}
                    >
                      {quad.tag}
                    </text>
                  )}
                </React.Fragment>
              );
            })}

            {/* Central brushed-nickel & copper thermal slug hub bridging the 4 silicon quadrants */}
            <MicroPrism
              x={-2.8}
              y={-2.8}
              w={5.6}
              h={5.6}
              z0={3.3}
              z1={8.4}
              topFill={nickelTop}
              leftFill={copperLeft}
              rightFill={nickelRight}
              stroke="#0F172A"
              strokeWidth={0.5}
              specularColor="#FFFFFF"
            />
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 7. 3D NAND STACK / HBF CUBE: 8-Layer Cutaway Wafer + TSV Pillars  */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'nand-3d-stack' && (
          <>
            <PedestalContactShadow rx={26} ry={14.5} isHero={isHero} accent={accent} />

            {/* CMOS Under-Array / HBF Logic Interposer Base Die */}
            <MicroPrism
              x={-13.6}
              y={-13.6}
              w={27.2}
              h={27.2}
              z0={0}
              z1={2.8}
              topFill={isHbfVariant ? siliconTop : pcbTop}
              leftFill={isHbfVariant ? siliconLeft : pcbLeft}
              rightFill={isHbfVariant ? siliconRight : pcbRight}
              stroke={goldDark}
              strokeWidth={0.55}
            />

            {/* Micro-bump ring on interposer rim */}
            {[-10, -5, 0, 5, 10].map((m) => {
              const pR = ptIso(12.4, m, 2.95);
              return <circle key={m} cx={pR.x} cy={pR.y} r={0.62} fill={gold} />;
            })}

            {/* Interior 3x3 Vertical 3D Channel-Hole / TSV Pillars piercing through all 8 wafer tiers */}
            {WAFER_TSV_PILLARS.slice(0, 5).map(([px, py], i) => {
              const bot = ptIso(px, py, 2.8);
              const top = ptIso(px, py, 21.8);
              return (
                <line
                  key={`tsv-back-${i}`}
                  x1={bot.x}
                  y1={bot.y}
                  x2={top.x}
                  y2={top.y}
                  stroke={i % 2 === 0 ? gold : '#38BDF8'}
                  strokeWidth={0.95}
                  strokeLinecap="round"
                  opacity={0.78}
                />
              );
            })}

            {/* 8 Stacked Translucent Cutaway 3D Wafer Dies with Glowing Active Wordline Tier (#5) */}
            {[0, 1, 2, 3, 4, 5, 6, 7].map((tier) => {
              const z0 = 3.2 + tier * 2.32;
              const z1 = z0 + 1.48;
              const isActiveTier = tier === 5;
              const isTopTier = tier === 7;
              return (
                <MicroPrism
                  key={tier}
                  x={-10.4}
                  y={-10.4}
                  w={19.4}
                  h={19.4}
                  z0={z0}
                  z1={z1}
                  topFill={
                    isActiveTier
                      ? waferActiveTop
                      : isTopTier
                        ? hexToRgba(brightAccent, 0.72)
                        : waferGlassTop
                  }
                  leftFill={isActiveTier ? '#0284C7' : waferGlassLeft}
                  rightFill={isActiveTier ? '#0369A1' : waferGlassRight}
                  stroke={isActiveTier ? '#FFFFFF' : hexToRgba(brightAccent, 0.65)}
                  strokeWidth={isActiveTier ? 0.9 : 0.42}
                  specularColor={isActiveTier ? '#FFFFFF' : 'rgba(224, 242, 254, 0.75)'}
                  specularWidth={isActiveTier ? 1.05 : 0.6}
                />
              );
            })}

            {/* Foreground Cutaway TSV / 3D NAND Channel Pillars + Active Wordline Charge-Trap Rings */}
            {WAFER_TSV_PILLARS.slice(5).map(([px, py], i) => {
              const bot = ptIso(px, py, 2.8);
              const activePt = ptIso(px, py, 3.2 + 5 * 2.32 + 0.75);
              const top = ptIso(px, py, 21.8);
              return (
                <React.Fragment key={`tsv-front-${i}`}>
                  <line
                    x1={bot.x}
                    y1={bot.y}
                    x2={top.x}
                    y2={top.y}
                    stroke={gold}
                    strokeWidth={1.18}
                    strokeLinecap="round"
                    opacity={0.95}
                  />
                  <circle
                    cx={activePt.x}
                    cy={activePt.y}
                    r={1.15}
                    fill="#E0F2FE"
                    stroke="#0284C7"
                    strokeWidth={0.4}
                  />
                </React.Fragment>
              );
            })}

            {/* Top wafer die reticle grid & TSV landing pads */}
            {WAFER_TSV_PILLARS.map(([px, py], idx) => {
              const capPt = ptIso(px - 0.5, py - 0.5, 21.1);
              return <circle key={idx} cx={capPt.x} cy={capPt.y} r={0.75} fill={gold} />;
            })}

            {/* Peripheral Burnished Copper Page-Buffer & Sense-Amp Bar along front-left ledge */}
            <MicroPrism
              x={-10.4}
              y={9.6}
              w={20.2}
              h={3.2}
              z0={2.8}
              z1={5.3}
              topFill={copperTop}
              leftFill={copperLeft}
              rightFill={copperRight}
              stroke="#7C2D12"
              strokeWidth={0.45}
              specularColor="#FED7AA"
            />
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 8. CAPACITOR / PMIC: 5 Cylindrical 3D Amber PLP Caps + VRM Chokes */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'capacitor-pmic' && (
          <>
            <PedestalContactShadow rx={26} ry={14.5} isHero={isHero} accent={accent} />

            {/* Multi-phase Power Regulation PCB Plane */}
            <MicroPrism
              x={-14.8}
              y={-13.2}
              w={29.6}
              h={26.4}
              z0={0}
              z1={2.4}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
            />

            {/* Etched copper power distribution busbars on PCB */}
            <path
              d={[
                isoLinePath(-12.5, -3.8, 12.5, -3.8, 2.55),
                isoLinePath(-12.5, 3.0, 12.5, 3.0, 2.55),
              ].join(' ')}
              stroke="#FB923C"
              strokeWidth={1.1}
              opacity={0.85}
            />

            {/* Back row of 3 Molded Ferrite Alloy VRM Choke Inductors */}
            {[-13.0, -4.4, 4.2].map((ix) => (
              <MicroPrism
                key={ix}
                x={ix}
                y={-11.6}
                w={7.2}
                h={6.4}
                z0={2.4}
                z1={7.6}
                topFill={siliconTop}
                leftFill={siliconLeft}
                rightFill={siliconRight}
                stroke={nickelRight}
                strokeWidth={0.45}
              />
            ))}

            {/* PMIC QFN Controller IC on right wing */}
            <MicroPrism
              x={8.2}
              y={4.2}
              w={5.0}
              h={5.0}
              z0={2.4}
              z1={4.6}
              topFill="#0F172A"
              leftFill="#1E293B"
              rightFill="#020617"
              stroke={gold}
              strokeWidth={0.5}
            />

            {/* Bank of 5 Cylindrical 3D Amber Polymer-Tantalum PLP Hold-Up Capacitors (painter-sorted) */}
            {PLP_CAP_BANK.map((cap, idx) => (
              <IsoCylinder
                key={idx}
                cx={cap.cx}
                cy={cap.cy}
                z0={2.4}
                z1={cap.z1}
                rX={3.65}
                rY={2.05}
                bodyFill={amberCylinderFill}
                capFill={silverCapFill}
              />
            ))}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 9. QUEUE RING: 12-Segment 3D Circular Ring + Head/Tail Beacons    */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'queue-ring' && (
          <>
            <PedestalContactShadow rx={26} ry={14.5} isHero={isHero} accent={accent} />

            {/* Circular DMA ring controller base plate */}
            <MicroPrism
              x={-14.6}
              y={-14.6}
              w={29.2}
              h={29.2}
              z0={0}
              z1={2.1}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={rimStroke}
            />

            {/* Etched circular ring track on base */}
            <ellipse
              cx={0}
              cy={-2.1}
              rx={16.2}
              ry={9.3}
              fill="none"
              stroke={hexToRgba(brightAccent, 0.45)}
              strokeWidth={1.1}
            />

            {/* Central Doorbell / Arbiter Hub + Head & Tail Laser Pointer Lines */}
            <MicroPrism
              x={-3.0}
              y={-3.0}
              w={6.0}
              h={6.0}
              z0={2.1}
              z1={6.2}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={nickelRight}
              stroke={gold}
              strokeWidth={0.5}
            />

            {/* 12-Segment 3D Isometric Circular Ring Buffer (painter-sorted back-to-front) */}
            {QUEUE_RING_SLOTS.map((slot) => {
              const isHead = slot.slotIdx === 3;
              const isTail = slot.slotIdx === 8;
              const isQueued = slot.slotIdx > 3 && slot.slotIdx < 8;

              const z1 = isHead ? 9.6 : isTail ? 8.8 : isQueued ? 6.4 : 4.1;
              const topFill = isHead
                ? '#38BDF8'
                : isTail
                  ? goldTop
                  : isQueued
                    ? brightAccent
                    : nickelLeft;
              const leftFill = isHead
                ? '#0284C7'
                : isTail
                  ? goldLeft
                  : isQueued
                    ? accent
                    : nickelRight;

              const crownPt = ptIso(slot.cx, slot.cy, z1 + 0.5);

              return (
                <React.Fragment key={slot.slotIdx}>
                  <MicroPrism
                    x={slot.x}
                    y={slot.y}
                    w={4.1}
                    h={4.1}
                    z0={2.1}
                    z1={z1}
                    topFill={topFill}
                    leftFill={leftFill}
                    rightFill="#020617"
                    stroke={isHead || isTail ? '#FFFFFF' : rimStroke}
                    strokeWidth={isHead || isTail ? 0.75 : 0.4}
                    specularColor={isHead || isTail ? '#FFFFFF' : 'rgba(255,255,255,0.55)'}
                  />
                  {(isHead || isTail) && (
                    <circle
                      cx={crownPt.x}
                      cy={crownPt.y}
                      r={1.15}
                      fill={isHead ? '#E0F2FE' : '#FEF08A'}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 10. REGISTER BANK: 4x5 Stepped Glowing Bit-Cell Slabs             */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'register-bank' && (
          <>
            <PedestalContactShadow rx={25.5} ry={14} isHero={isHero} accent={accent} />

            {/* MMIO Decoder Base Slab */}
            <MicroPrism
              x={-14.5}
              y={-13.8}
              w={29.0}
              h={27.6}
              z0={0}
              z1={1.8}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={rimStroke}
            />

            {/* 4 Stepped 3D Rows x 5 Bit-Cell Slabs (stadium stepped back-to-front) */}
            {[
              { y: -12.4, z1: 11.8, activeMask: [1, 3] },
              { y: -6.0, z1: 9.4, activeMask: [0, 2, 4] },
              { y: 0.4, z1: 7.0, activeMask: [1, 4] },
              { y: 6.8, z1: 4.8, activeMask: [0, 2] },
            ].map((row, rIdx) => (
              <React.Fragment key={rIdx}>
                {[-12.6, -6.9, -1.2, 4.5, 10.2].map((cx, cIdx) => {
                  const isSet = row.activeMask.includes(cIdx);
                  const isFlagBit = rIdx === 0 && cIdx === 3;
                  return (
                    <MicroPrism
                      key={cIdx}
                      x={cx}
                      y={row.y}
                      w={4.8}
                      h={5.3}
                      z0={1.8}
                      z1={isSet ? row.z1 + 0.9 : row.z1}
                      topFill={isFlagBit ? goldTop : isSet ? brightAccent : nickelTop}
                      leftFill={isFlagBit ? goldLeft : isSet ? deepAccent : nickelRight}
                      rightFill={siliconLeft}
                      stroke={isSet ? '#FFFFFF' : rimStroke}
                      strokeWidth={isSet ? 0.55 : 0.4}
                      specularColor={isSet ? '#FFFFFF' : 'rgba(255,255,255,0.55)'}
                    />
                  );
                })}
              </React.Fragment>
            ))}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 11. SECURITY HSM: Armored Cryptographic Vault + Key Core + LED    */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'security-hsm' && (
          <>
            <PedestalContactShadow rx={25} ry={14} isHero={isHero} accent={accent} />

            {/* Back-North armored corner bolster */}
            <MicroPrism
              x={-13.6}
              y={-13.6}
              w={4.6}
              h={4.6}
              z0={0}
              z1={9.2}
              topFill={goldTop}
              leftFill={goldLeft}
              rightFill={goldRight}
              strokeWidth={0.42}
            />

            {/* Back-East & Back-West armored corner bolsters */}
            <MicroPrism
              x={9.0}
              y={-13.6}
              w={4.6}
              h={4.6}
              z0={0}
              z1={9.2}
              topFill={goldTop}
              leftFill={goldLeft}
              rightFill={goldRight}
              strokeWidth={0.42}
            />
            <MicroPrism
              x={-13.6}
              y={9.0}
              w={4.6}
              h={4.6}
              z0={0}
              z1={9.2}
              topFill={goldTop}
              leftFill={goldLeft}
              rightFill={goldRight}
              strokeWidth={0.42}
            />

            {/* Heavy armored dark-titanium cryptographic enclave vault */}
            <MicroPrism
              x={-12.4}
              y={-12.4}
              w={24.8}
              h={24.8}
              z0={0}
              z1={8.0}
              topFill="#1E1B4B"
              leftFill="#0F172A"
              rightFill="#020617"
              stroke={brightAccent}
              strokeWidth={0.8}
              specularColor="#E0E7FF"
            />

            {/* Front-South armored corner bolster */}
            <MicroPrism
              x={9.0}
              y={9.0}
              w={4.6}
              h={4.6}
              z0={0}
              z1={9.2}
              topFill={goldTop}
              leftFill={goldLeft}
              rightFill={goldRight}
              strokeWidth={0.42}
            />

            {/* Anti-tamper active Faraday mesh lines etched across vault deck */}
            <path
              d={[
                isoLinePath(-9.5, -5.0, 9.5, -5.0, 8.18),
                isoLinePath(-9.5, 5.0, 9.5, 5.0, 8.18),
                isoLinePath(-5.0, -9.5, -5.0, 9.5, 8.18),
                isoLinePath(5.0, -9.5, 5.0, 9.5, 8.18),
              ].join(' ')}
              stroke={hexToRgba(brightAccent, 0.55)}
              strokeWidth={0.55}
            />

            {/* Raised Hardware Root-of-Trust Key Core */}
            <MicroPrism
              x={-6.0}
              y={-6.0}
              w={12.0}
              h={12.0}
              z0={8.0}
              z1={10.6}
              topFill={brightAccent}
              leftFill={deepAccent}
              rightFill="#312E81"
              stroke="#FFFFFF"
              strokeWidth={0.62}
              specularColor="#FFFFFF"
            />

            {/* Golden key-core ring & glowing emerald FIPS attestation LED */}
            <circle
              cx={ptIso(-0.8, -0.8, 10.9).x}
              cy={ptIso(-0.8, -0.8, 10.9).y}
              r={2.3}
              fill="none"
              stroke={gold}
              strokeWidth={1.15}
            />
            <circle
              cx={ptIso(1.6, 1.6, 10.9).x}
              cy={ptIso(1.6, 1.6, 10.9).y}
              r={1.1}
              fill="#FFFFFF"
            />
            <circle
              cx={ptIso(-8.2, 8.2, 8.4).x}
              cy={ptIso(-8.2, 8.2, 8.4).y}
              r={1.25}
              fill="#34D399"
            />
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 12. BMC MODULE: OOB Mezzanine Card + Shielded Port Jack + LEDs    */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'bmc-module' && (
          <>
            <PedestalContactShadow rx={26} ry={14.5} isHero={isHero} accent={accent} />

            {/* OOB Mezzanine Controller PCB Card */}
            <MicroPrism
              x={-14.6}
              y={-12.0}
              w={29.2}
              h={24.0}
              z0={0}
              z1={2.6}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
            />

            {/* Mezzanine gold edge connector fingers along front-left skirt */}
            {[-12, -9.5, -7, -4.5, -2].map((gx) => (
              <MicroPrism
                key={gx}
                x={gx}
                y={10.8}
                w={1.5}
                h={1.5}
                z0={0.4}
                z1={2.75}
                topFill={goldTop}
                leftFill={goldLeft}
                rightFill={goldRight}
                strokeWidth={0.2}
                specular={false}
              />
            ))}

            {/* BMC ARM SoC with dark finned heatsink */}
            <MicroPrism
              x={-11.8}
              y={-9.2}
              w={10.6}
              h={10.6}
              z0={2.6}
              z1={6.4}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={brightAccent}
              strokeWidth={0.55}
            />
            {[-10.8, -8.2, -5.6, -3.0].map((fx) => (
              <MicroPrism
                key={fx}
                x={fx}
                y={-8.8}
                w={1.4}
                h={9.8}
                z0={6.4}
                z1={8.0}
                topFill={nickelLeft}
                leftFill={siliconLeft}
                rightFill="#020617"
                strokeWidth={0.28}
                specular={false}
              />
            ))}

            {/* Dedicated SPI RoT Boot Flash IC */}
            <MicroPrism
              x={-11.4}
              y={3.6}
              w={6.4}
              h={4.8}
              z0={2.6}
              z1={4.5}
              topFill="#0F172A"
              leftFill="#1E293B"
              rightFill="#020617"
              stroke={gold}
              strokeWidth={0.4}
            />

            {/* Shielded Stainless-Steel OOB RJ45 / MCTP Management Port Jack */}
            <MicroPrism
              x={1.8}
              y={-6.6}
              w={11.0}
              h={14.0}
              z0={2.6}
              z1={11.0}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={nickelRight}
              stroke="#334155"
              strokeWidth={0.55}
              specularColor="#FFFFFF"
            />
            {/* Recessed dark RJ45 port cavity & gold contact pins on front-right jack face */}
            <path
              d={isoPolyPath(
                [
                  [12.9, -4.0, 4.2],
                  [12.9, 4.4, 4.2],
                  [12.9, 4.4, 9.2],
                  [12.9, -4.0, 9.2],
                ],
                true,
              )}
              fill="#020617"
              stroke="#475569"
              strokeWidth={0.45}
            />

            {/* Port Jack Link/Activity LEDs + Board Heartbeat Beacons */}
            <circle cx={ptIso(12.95, -5.3, 9.8).x} cy={ptIso(12.95, -5.3, 9.8).y} r={1.05} fill="#34D399" />
            <circle cx={ptIso(12.95, 5.7, 9.8).x} cy={ptIso(12.95, 5.7, 9.8).y} r={1.05} fill={gold} />
            <circle cx={ptIso(-2.2, 8.8, 3.0).x} cy={ptIso(-2.2, 8.8, 3.0).y} r={1.25} fill="#34D399" />
            <circle cx={ptIso(0.8, 8.8, 3.0).x} cy={ptIso(0.8, 8.8, 3.0).y} r={1.25} fill={brightAccent} />
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 13. CONNECTOR PHY: SFF-TA-1002 Gold-Finger Card-Edge Slot & PHY   */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'connector-phy' && (
          <>
            <PedestalContactShadow rx={26} ry={14.5} isHero={isHero} accent={accent} />

            {/* High-speed molded LCP SFF-TA-1002 Connector Shroud */}
            <MicroPrism
              x={-15.2}
              y={-11.8}
              w={30.4}
              h={12.0}
              z0={0}
              z1={7.4}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={rimStroke}
            />

            {/* Stainless EMI retention clips & SerDes CDR retimer silicon atop shroud */}
            <MicroPrism
              x={-15.6}
              y={-10.6}
              w={2.2}
              h={9.6}
              z0={0}
              z1={7.8}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={nickelRight}
              strokeWidth={0.35}
            />
            <MicroPrism
              x={-6.4}
              y={-9.6}
              w={12.8}
              h={7.4}
              z0={7.4}
              z1={9.0}
              topFill={tensorDieTop}
              leftFill={deepAccent}
              rightFill="#020617"
              stroke={brightAccent}
              strokeWidth={0.6}
            />
            <MicroPrism
              x={13.4}
              y={-10.6}
              w={2.2}
              h={9.6}
              z0={0}
              z1={7.8}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={nickelRight}
              strokeWidth={0.35}
            />

            {/* Protruding EDSFF SFF-TA-1002 emerald card-edge paddle */}
            <MicroPrism
              x={-14.0}
              y={0.2}
              w={28.0}
              h={11.2}
              z0={0}
              z1={2.5}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
            />

            {/* Mechanical polarization keyway notch */}
            <MicroPrism
              x={-2.8}
              y={6.8}
              w={2.2}
              h={4.7}
              z0={0}
              z1={2.7}
              topFill="#020617"
              leftFill="#020617"
              rightFill="#020617"
              specular={false}
            />

            {/* 10 High-density gleaming 24K gold SFF-TA-1002 differential contact fingers */}
            {[-12.2, -9.8, -7.4, -5.0, 0.6, 3.0, 5.4, 7.8, 10.2, 12.2].map((gx) => (
              <MicroPrism
                key={gx}
                x={gx - 0.8}
                y={1.4}
                w={1.55}
                h={9.2}
                z0={2.5}
                z1={3.45}
                topFill={goldTop}
                leftFill={goldLeft}
                rightFill={goldRight}
                strokeWidth={0.22}
                specularColor="#FEF9C3"
                specularWidth={0.45}
              />
            ))}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 14. SOFTWARE STACK: 3 Floating Translucent Glass Layers           */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'software-stack' && (
          <>
            <PedestalContactShadow rx={24} ry={13.5} isHero={isHero} accent={accent} />

            {/* 4 Vertical Syscall / Zero-Copy IPC Light Pillars linking the 3 floating glass tiers */}
            {[
              [-9.6, -9.6],
              [9.6, -9.6],
              [-9.6, 9.6],
              [9.6, 9.6],
            ].map(([px, py], i) => {
              const bot = ptIso(px, py, 1.2);
              const top = ptIso(px, py, 12.8);
              return (
                <line
                  key={i}
                  x1={bot.x}
                  y1={bot.y}
                  x2={top.x}
                  y2={top.y}
                  stroke={hexToRgba(brightAccent, 0.65)}
                  strokeWidth={0.9}
                  strokeDasharray="1.8 1.4"
                />
              );
            })}

            {/* 3 Floating Translucent Glass Abstraction Layers */}
            {[
              { z0: 1.4, z1: 3.3, alpha: 0.46, inset: 0 },
              { z0: 6.4, z1: 8.3, alpha: 0.68, inset: 0.6 },
              { z0: 11.4, z1: 13.4, alpha: 0.88, inset: 1.2 },
            ].map((layer, idx) => {
              const s = 12.4 - layer.inset;
              return (
                <React.Fragment key={idx}>
                  <MicroPrism
                    x={-s}
                    y={-s}
                    w={s * 2}
                    h={s * 2}
                    z0={layer.z0}
                    z1={layer.z1}
                    topFill={idx === 1 ? waferGlassTop : hexToRgba(brightAccent, layer.alpha)}
                    leftFill={hexToRgba(accent, layer.alpha * 0.88)}
                    rightFill={hexToRgba(deepAccent, layer.alpha * 0.95)}
                    stroke={idx === 2 ? '#FFFFFF' : brightAccent}
                    strokeWidth={idx === 2 ? 0.78 : 0.55}
                    specularColor="#FFFFFF"
                    specularWidth={idx === 2 ? 1.0 : 0.7}
                  />
                  {idx === 1 && (
                    <path
                      d={[
                        isoLinePath(-7.5, -2.5, 7.5, -2.5, layer.z1 + 0.2),
                        isoLinePath(-7.5, 2.5, 7.5, 2.5, layer.z1 + 0.2),
                      ].join(' ')}
                      stroke="rgba(255, 255, 255, 0.65)"
                      strokeWidth={0.75}
                    />
                  )}
                </React.Fragment>
              );
            })}

            {/* Top Glass Layer Kernel/io_uring Command Descriptors & Active Execution Beacon */}
            <path
              d={[
                isoLinePath(-7.8, -5.2, 4.8, -5.2, 13.65),
                isoLinePath(-7.8, -1.0, 7.8, -1.0, 13.65),
                isoLinePath(-7.8, 3.2, 2.4, 3.2, 13.65),
                isoLinePath(-7.8, 7.0, 6.2, 7.0, 13.65),
              ].join(' ')}
              stroke="#FFFFFF"
              strokeWidth={1.15}
              strokeLinecap="round"
            />
            <circle
              cx={ptIso(6.8, -5.2, 13.7).x}
              cy={ptIso(6.8, -5.2, 13.7).y}
              r={1.25}
              fill="#34D399"
            />
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 15. HARDWARE MODULE: 2.5D Multi-Chiplet Package + UCIe Bridge     */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'hardware-module' && (
          <>
            <PedestalContactShadow rx={25} ry={14} isHero={isHero} accent={accent} />

            {/* Multi-chiplet emerald organic substrate */}
            <MicroPrism
              x={-13.8}
              y={-13.8}
              w={27.6}
              h={27.6}
              z0={0}
              z1={2.6}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
            />

            {/* Silicon interposer bed with micro-etched die reticle */}
            <MicroPrism
              x={-11.2}
              y={-10.2}
              w={22.4}
              h={20.4}
              z0={2.6}
              z1={3.8}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              strokeWidth={0.4}
            />
            <path
              d={isoPolyPath(
                [
                  [-10.8, -9.8, 3.88],
                  [10.8, -9.8, 3.88],
                  [10.8, 9.8, 3.88],
                  [-10.8, 9.8, 3.88],
                ],
                true,
              )}
              fill={`url(#${ISO_SHADER_IDS.siliconDieReticle})`}
              pointerEvents="none"
            />

            {/* Primary Compute Chiplet */}
            <MicroPrism
              x={-9.8}
              y={-8.6}
              w={8.8}
              h={17.2}
              z0={3.8}
              z1={8.2}
              topFill={brightAccent}
              leftFill={deepAccent}
              rightFill={siliconRight}
              stroke="#FFFFFF"
              strokeWidth={0.55}
            />

            {/* Gold UCIe die-to-die micro-bridge traces */}
            {[-5.2, -1.8, 1.6, 5.0].map((by) => (
              <path
                key={by}
                d={isoLinePath(-1.0, by, 1.2, by, 4.0)}
                stroke={gold}
                strokeWidth={0.85}
              />
            ))}

            {/* Companion Brushed-Nickel I/O Chiplet */}
            <MicroPrism
              x={1.2}
              y={-8.6}
              w={8.6}
              h={17.2}
              z0={3.8}
              z1={7.0}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={nickelRight}
              strokeWidth={0.5}
            />
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 16. VM INSTANCE: Translucent Violet Glass Chassis + Guest OS + vCPU */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'vm-instance' && (
          <>
            <PedestalContactShadow rx={25} ry={14} isHero={isHero} accent="#7C3AED" />

            {/* Virtual hardware baseboard inside crystal VM chassis */}
            <MicroPrism
              x={-13.2}
              y={-12.4}
              w={26.4}
              h={24.8}
              z0={0.4}
              z1={2.0}
              topFill={theme === 'dark' ? '#2E1065' : '#DDD6FE'}
              leftFill={virtGlassLeft}
              rightFill={virtGlassRight}
              stroke="#7C3AED"
              strokeWidth={0.55}
            />

            {/* Mini Guest-OS 2-layer translucent stack on back-left */}
            {[
              { z0: 2.2, z1: 3.7, fill: appGlassTop },
              { z0: 5.4, z1: 7.0, fill: waferActiveTop },
            ].map((gl, idx) => (
              <MicroPrism
                key={idx}
                x={-11.2}
                y={-9.8}
                w={12.0}
                h={11.0}
                z0={gl.z0}
                z1={gl.z1}
                topFill={gl.fill}
                leftFill={appGlassLeft}
                rightFill={appGlassRight}
                stroke="#38BDF8"
                strokeWidth={0.45}
              />
            ))}

            {/* 2 Miniature Brushed-Nickel vCPU Chiplets on front-right */}
            {[
              { x: 2.2, y: -7.8 },
              { x: 2.2, y: 1.6 },
            ].map((vcpu, idx) => (
              <React.Fragment key={idx}>
                <MicroPrism
                  x={vcpu.x}
                  y={vcpu.y}
                  w={8.4}
                  h={7.4}
                  z0={2.0}
                  z1={5.8}
                  topFill={nickelTop}
                  leftFill={nickelLeft}
                  rightFill={nickelRight}
                  stroke="#7C3AED"
                  strokeWidth={0.5}
                />
                <path
                  d={[
                    isoLinePath(vcpu.x + 2.2, vcpu.y + 3.7, vcpu.x + 6.2, vcpu.y + 3.7, 6.0),
                    isoLinePath(vcpu.x + 4.2, vcpu.y + 1.8, vcpu.x + 4.2, vcpu.y + 5.6, 6.0),
                  ].join(' ')}
                  stroke="#7C3AED"
                  strokeWidth={0.65}
                />
              </React.Fragment>
            ))}

            {/* Virtual memory strip along front-left */}
            <MicroPrism
              x={-10.8}
              y={3.6}
              w={10.2}
              h={5.4}
              z0={2.0}
              z1={4.4}
              topFill="#F59E0B"
              leftFill="#D97706"
              rightFill="#92400E"
              strokeWidth={0.35}
            />

            {/* Outer Frosted Translucent Glass VM Canopy Box */}
            <MicroPrism
              x={-14.2}
              y={-13.4}
              w={28.4}
              h={26.8}
              z0={0}
              z1={11.8}
              topFill={virtGlassTop}
              leftFill={virtGlassLeft}
              rightFill={virtGlassRight}
              stroke="#A78BFA"
              strokeWidth={0.78}
              opacity={0.44}
              specularColor="#FFFFFF"
              specularWidth={0.95}
            />
            <circle cx={ptIso(10.8, 9.8, 12.0).x} cy={ptIso(10.8, 9.8, 12.0).y} r={1.25} fill="#34D399" />
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 17. CONTAINER POD: Stacked Ribbed Shipping Boxes + Namespace Ring */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'container-pod' && (
          <>
            <PedestalContactShadow rx={27} ry={15} isHero={isHero} accent="#0D9488" />

            {/* Glowing Linux Namespace / cgroup v2 Dashed Isolation Ring */}
            <ellipse
              cx={0}
              cy={-1.2}
              rx={23.5}
              ry={13.2}
              fill={hexToRgba('#7C3AED', theme === 'dark' ? 0.14 : 0.08)}
              stroke="#8B5CF6"
              strokeWidth={1.15}
              strokeDasharray="3.2 2.2"
            />
            {[
              [-23.5, -1.2],
              [23.5, -1.2],
              [0, -14.4],
              [0, 12.0],
            ].map(([nx, ny], idx) => (
              <circle
                key={idx}
                cx={nx}
                cy={ny}
                r={1.55}
                fill="#A78BFA"
                stroke="#FFFFFF"
                strokeWidth={0.45}
              />
            ))}

            {/* Back-left shipping container */}
            <MicroPrism
              x={-12.2}
              y={-9.2}
              w={11.2}
              h={18.4}
              z0={0.8}
              z1={7.4}
              topFill={containerTealTop}
              leftFill={containerTealLeft}
              rightFill={containerTealRight}
              stroke="#134E4A"
              strokeWidth={0.48}
            />
            {/* Front-right shipping container */}
            <MicroPrism
              x={0.6}
              y={-9.2}
              w={11.2}
              h={18.4}
              z0={0.8}
              z1={7.4}
              topFill={theme === 'dark' ? '#38BDF8' : '#0EA5E9'}
              leftFill="#0284C7"
              rightFill="#0369A1"
              stroke="#0C4A6E"
              strokeWidth={0.48}
            />
            {/* Top stacked offset container */}
            <MicroPrism
              x={-8.8}
              y={-5.8}
              w={17.6}
              h={11.4}
              z0={7.4}
              z1={13.6}
              topFill={virtGlassTop}
              leftFill="#7C3AED"
              rightFill="#5B21B6"
              stroke="#DDD6FE"
              strokeWidth={0.55}
              specularColor="#FFFFFF"
            />
            {/* Corrugation rib lines on top container */}
            {[-5.6, -2.4, 0.8, 4.0, 7.2].map((rx) => (
              <path
                key={rx}
                d={isoLinePath(rx, -5.2, rx, 5.0, 13.75)}
                stroke="rgba(255, 255, 255, 0.55)"
                strokeWidth={0.55}
              />
            ))}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 18. HYPERVISOR SLAB: Arbiter Deck + Parallel VM-Exit Trap Rails   */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'hypervisor-slab' && (
          <>
            <PedestalContactShadow rx={26} ry={14.5} isHero={isHero} accent="#7C3AED" />

            {/* Base Hypervisor / VMM Ring-(-1) Slab */}
            <MicroPrism
              x={-15.0}
              y={-12.8}
              w={30.0}
              h={25.6}
              z0={0}
              z1={4.4}
              topFill={theme === 'dark' ? '#312E81' : '#EDE9FE'}
              leftFill="#5B21B6"
              rightFill="#3B0764"
              stroke="#8B5CF6"
              strokeWidth={0.62}
            />

            {/* Parallel Gleaming Metallic VM-Exit Guide Rails */}
            {[-8.8, 5.4].map((ry, idx) => (
              <React.Fragment key={idx}>
                <MicroPrism
                  x={-13.6}
                  y={ry}
                  w={27.2}
                  h={3.4}
                  z0={4.4}
                  z1={7.8}
                  topFill={nickelTop}
                  leftFill={nickelLeft}
                  rightFill={nickelRight}
                  stroke="#6D28D9"
                  strokeWidth={0.45}
                  specularColor="#FFFFFF"
                />
                {/* Amber VM-Exit / VM-Entry Trap Gate Stops on each rail */}
                {[-9.6, 7.2].map((gx) => (
                  <MicroPrism
                    key={gx}
                    x={gx}
                    y={ry + 0.4}
                    w={2.6}
                    h={2.6}
                    z0={7.8}
                    z1={9.4}
                    topFill={goldTop}
                    leftFill={goldLeft}
                    rightFill={goldRight}
                    strokeWidth={0.3}
                  />
                ))}
              </React.Fragment>
            ))}

            {/* Central Elevated EPT / vCPU Scheduler Bridge spanning both VM-Exit Rails */}
            <MicroPrism
              x={-5.8}
              y={-9.6}
              w={11.6}
              h={19.2}
              z0={6.4}
              z1={10.2}
              topFill={virtGlassTop}
              leftFill="#7C3AED"
              rightFill="#4C1D95"
              stroke="#DDD6FE"
              strokeWidth={0.62}
              specularColor="#FFFFFF"
            />
            <path
              d={[
                isoLinePath(-3.2, -6.2, 3.2, -6.2, 10.4),
                isoLinePath(-3.2, 0, 3.2, 0, 10.4),
                isoLinePath(-3.2, 6.2, 3.2, 6.2, 10.4),
              ].join(' ')}
              stroke="#FDE68A"
              strokeWidth={0.78}
            />
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 19. GPU PARTITION: CoWoS + Visible MIG / VF Grid of Slice Tiles   */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'gpu-partition' && (
          <>
            <PedestalContactShadow rx={27} ry={15} isHero={isHero} accent="#8B5CF6" />

            {/* CoWoS Interposer Base */}
            <MicroPrism
              x={-15.6}
              y={-12.6}
              w={31.2}
              h={25.2}
              z0={0}
              z1={2.6}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
            />

            {/* Side HBM Partitioned Memory Bars */}
            {[-9.8, 0.8].map((hy, idx) => (
              <React.Fragment key={idx}>
                <MicroPrism
                  x={-14.0}
                  y={hy}
                  w={3.6}
                  h={9.0}
                  z0={2.6}
                  z1={7.4}
                  topFill={siliconTop}
                  leftFill={siliconLeft}
                  rightFill={siliconRight}
                  stroke="#38BDF8"
                  strokeWidth={0.4}
                />
                <MicroPrism
                  x={10.4}
                  y={hy}
                  w={3.6}
                  h={9.0}
                  z0={2.6}
                  z1={7.4}
                  topFill={siliconTop}
                  leftFill={siliconLeft}
                  rightFill={siliconRight}
                  stroke="#A78BFA"
                  strokeWidth={0.4}
                />
              </React.Fragment>
            ))}

            {/* Partitioned GPU Die: 2x3 Grid of Distinct MIG / VF Slice Chiplets */}
            {[
              { x: -8.6, y: -10.0, top: '#38BDF8', left: '#0284C7' },
              { x: 0.6, y: -10.0, top: '#A78BFA', left: '#7C3AED' },
              { x: -8.6, y: -3.2, top: '#34D399', left: '#059669' },
              { x: 0.6, y: -3.2, top: '#60A5FA', left: '#2563EB' },
              { x: -8.6, y: 3.6, top: '#C084FC', left: '#9333EA' },
              { x: 0.6, y: 3.6, top: '#2DD4BF', left: '#0D9488' },
            ].map((slice, sIdx) => (
              <MicroPrism
                key={sIdx}
                x={slice.x}
                y={slice.y}
                w={7.8}
                h={5.6}
                z0={2.8}
                z1={9.2}
                topFill={slice.top}
                leftFill={slice.left}
                rightFill="#1E1B4B"
                stroke="#FFFFFF"
                strokeWidth={0.5}
                specularColor="#FFFFFF"
              />
            ))}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 20. SR-IOV VF ARRAY: Physical Function (PF) + Row of VF Tabs      */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'sriov-vf-array' && (
          <>
            <PedestalContactShadow rx={27} ry={15} isHero={isHero} accent="#7C3AED" />

            {/* PCIe Endpoint Carrier Substrate */}
            <MicroPrism
              x={-15.2}
              y={-12.4}
              w={30.4}
              h={24.8}
              z0={0}
              z1={2.4}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
            />

            {/* Primary Physical Function (PF0) Main Silicon Block */}
            <MicroPrism
              x={-13.2}
              y={-10.2}
              w={12.4}
              h={20.4}
              z0={2.4}
              z1={9.6}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={nickelRight}
              stroke="#0284C7"
              strokeWidth={0.62}
              specularColor="#FFFFFF"
            />
            {/* Copper routing traces linking PF -> VF tabs */}
            {[-7.2, -2.4, 2.4, 7.2].map((vy) => (
              <path
                key={vy}
                d={isoLinePath(-0.8, vy, 3.2, vy, 2.65)}
                stroke={gold}
                strokeWidth={0.9}
              />
            ))}

            {/* Row of 4 Protruding Virtual Function (VF1..VF4) Tabs */}
            {[-9.6, -4.6, 0.4, 5.4].map((vy, idx) => (
              <MicroPrism
                key={idx}
                x={3.2}
                y={vy}
                w={10.2}
                h={3.9}
                z0={2.4}
                z1={7.0}
                topFill={idx % 2 === 0 ? '#A78BFA' : '#8B5CF6'}
                leftFill="#6D28D9"
                rightFill="#4C1D95"
                stroke="#EDE9FE"
                strokeWidth={0.45}
              />
            ))}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 21. SECONDARY CONTROLLER: Primary Ctrl + Hanging Secondary Tiles  */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'secondary-controller' && (
          <>
            <PedestalContactShadow rx={27} ry={15} isHero={isHero} accent="#7C3AED" />

            {/* Shared NVMe Subsystem Interposer Base */}
            <MicroPrism
              x={-15.2}
              y={-12.4}
              w={30.4}
              h={24.8}
              z0={0}
              z1={2.2}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={rimStroke}
            />

            {/* Primary Controller Anchor Block on back-left */}
            <MicroPrism
              x={-13.2}
              y={-10.4}
              w={11.8}
              h={14.8}
              z0={2.2}
              z1={9.4}
              topFill={nickelTop}
              leftFill={nickelLeft}
              rightFill={nickelRight}
              stroke={gold}
              strokeWidth={0.62}
            />

            {/* Flexible VQ/VI Bus Bridges connecting Primary -> 3 Hanging Secondary Controller Tiles */}
            {[-6.8, 0.8, 8.4].map((sx, idx) => (
              <React.Fragment key={idx}>
                <path
                  d={isoLinePath(-2.0, -3.0 + idx * 3.0, sx + 2.5, 5.6, 2.5)}
                  stroke={idx === 2 ? '#F59E0B' : '#38BDF8'}
                  strokeWidth={0.85}
                />
                <MicroPrism
                  x={sx}
                  y={5.4}
                  w={6.4}
                  h={6.0}
                  z0={2.2}
                  z1={7.2}
                  topFill={idx < 2 ? '#A78BFA' : nickelLeft}
                  leftFill={idx < 2 ? '#6D28D9' : '#475569'}
                  rightFill="#1E1B4B"
                  stroke="#FFFFFF"
                  strokeWidth={0.45}
                />
                <circle
                  cx={ptIso(sx + 4.8, 9.8, 7.45).x}
                  cy={ptIso(sx + 4.8, 9.8, 7.45).y}
                  r={0.95}
                  fill={idx < 2 ? '#34D399' : '#FBBF24'}
                />
              </React.Fragment>
            ))}
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 22. APP PROCESS: Floating Frosted-Sky User-Space Process Window   */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'app-process' && (
          <>
            <PedestalContactShadow rx={24} ry={13.5} isHero={isHero} accent="#0284C7" />

            {/* Dashed syscall footprint on floor + vertical light stems */}
            <path
              d={isoPolyPath(
                [
                  [-12.2, -10.8, 0.4],
                  [12.2, -10.8, 0.4],
                  [12.2, 10.8, 0.4],
                  [-12.2, 10.8, 0.4],
                ],
                true,
              )}
              fill={hexToRgba('#38BDF8', 0.14)}
              stroke="#0284C7"
              strokeWidth={0.65}
              strokeDasharray="2.5 2"
            />
            {[
              [-9.5, -8.5],
              [9.5, -8.5],
              [-9.5, 8.5],
              [9.5, 8.5],
            ].map(([px, py], i) => {
              const p0 = ptIso(px, py, 0.5);
              const p1 = ptIso(px, py, 7.2);
              return (
                <line
                  key={i}
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke="#38BDF8"
                  strokeWidth={0.75}
                  strokeDasharray="1.8 1.5"
                />
              );
            })}

            {/* Floating Frosted-Sky Application Process Window Card */}
            <MicroPrism
              x={-13.2}
              y={-11.4}
              w={26.4}
              h={22.8}
              z0={6.8}
              z1={10.8}
              topFill={appGlassTop}
              leftFill={appGlassLeft}
              rightFill={appGlassRight}
              stroke="#38BDF8"
              strokeWidth={0.75}
              specularColor="#FFFFFF"
            />
            {/* Top window titlebar strip + 3 execution lane bars */}
            <MicroPrism
              x={-12.0}
              y={-10.2}
              w={24.0}
              h={4.2}
              z0={10.8}
              z1={11.8}
              topFill="#0284C7"
              leftFill="#0369A1"
              rightFill="#0C4A6E"
              strokeWidth={0.3}
            />
            <path
              d={[
                isoLinePath(-9.5, -2.5, 8.5, -2.5, 11.2),
                isoLinePath(-9.5, 2.0, 5.2, 2.0, 11.2),
                isoLinePath(-9.5, 6.5, 9.5, 6.5, 11.2),
              ].join(' ')}
              stroke={theme === 'dark' ? '#E0F2FE' : '#0369A1'}
              strokeWidth={1.2}
              strokeLinecap="round"
            />
            <circle cx={ptIso(9.5, -8.1, 12.1).x} cy={ptIso(9.5, -8.1, 12.1).y} r={1.25} fill="#34D399" />
          </>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 23. KERNEL SUBSYSTEM: Privileged Ring-0 Teal-Cyan Etched Slab     */}
        {/* ----------------------------------------------------------------- */}
        {archetype === 'kernel-subsystem' && (
          <>
            <PedestalContactShadow rx={25} ry={14} isHero={isHero} accent="#0891B2" />

            {/* Lower privileged syscall bus slab */}
            <MicroPrism
              x={-13.6}
              y={-11.8}
              w={27.2}
              h={23.6}
              z0={1.8}
              z1={4.4}
              topFill={kernelTealTop}
              leftFill={kernelTealLeft}
              rightFill={kernelTealRight}
              stroke="#0891B2"
              strokeWidth={0.62}
            />
            {/* Upper Ring-0 kernel glass plate */}
            <MicroPrism
              x={-12.2}
              y={-10.4}
              w={24.4}
              h={20.8}
              z0={6.8}
              z1={9.8}
              topFill={kernelTealTop}
              leftFill={kernelTealLeft}
              rightFill={kernelTealRight}
              stroke="#22D3EE"
              strokeWidth={0.72}
              specularColor="#FFFFFF"
            />
            {/* Iconic Concentric Ring-0 Privileged Emblem + Driver Bus Rails */}
            <ellipse
              cx={ptIso(-3.6, 0, 10.1).x}
              cy={ptIso(-3.6, 0, 10.1).y}
              rx={5.2}
              ry={3.0}
              fill="none"
              stroke={theme === 'dark' ? '#67E8F9' : '#0E7490'}
              strokeWidth={1.05}
            />
            <circle
              cx={ptIso(-3.6, 0, 10.1).x}
              cy={ptIso(-3.6, 0, 10.1).y}
              r={1.45}
              fill={gold}
            />
            <path
              d={[
                isoLinePath(2.4, -5.6, 9.6, -5.6, 10.1),
                isoLinePath(2.4, 0, 9.6, 0, 10.1),
                isoLinePath(2.4, 5.6, 9.6, 5.6, 10.1),
              ].join(' ')}
              stroke={theme === 'dark' ? '#A5F3FC' : '#0E7490'}
              strokeWidth={1.0}
              strokeLinecap="round"
            />
          </>
        )}
      </g>
    );
  },
);

IsoHardwareSculpture.displayName = 'IsoHardwareSculpture';
