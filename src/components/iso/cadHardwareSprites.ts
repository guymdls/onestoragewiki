import type { Entity } from '../../schema/atlas';

export type CadHardwareSpriteKey =
  | 'host-server-board'
  | 'pcie-fabric-switch'
  | 'ssd-controller-soc'
  | 'nand-3d-stack'
  | 'dram-dimm'
  | 'capacitor-pmic';

export interface CadHardwareSpriteSpec {
  key: CadHardwareSpriteKey;
  href: string;
  naturalWidth: number;
  naturalHeight: number;
  label: string;
}

function buildCadSpriteHref(filename: string): string {
  const rawBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : './';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normalizedBase}cad-sprites/${filename}`;
}

export const CAD_HARDWARE_SPRITES: Record<CadHardwareSpriteKey, CadHardwareSpriteSpec> = {
  'host-server-board': {
    key: 'host-server-board',
    href: buildCadSpriteHref('host-server-board.png'),
    naturalWidth: 840,
    naturalHeight: 560,
    label: 'Server Motherboard (LGA CPU, 4x DDR5 RDIMMs, PCIe x16, Heatsink & BMC)',
  },
  'pcie-fabric-switch': {
    key: 'pcie-fabric-switch',
    href: buildCadSpriteHref('pcie-fabric-switch.png'),
    naturalWidth: 840,
    naturalHeight: 560,
    label: 'PCIe 6.0 Switch Fabric (Finned Heatsink, 4x PAM4 Retimers & Dual EDSFF Connectors)',
  },
  'ssd-controller-soc': {
    key: 'ssd-controller-soc',
    href: buildCadSpriteHref('ssd-controller-soc.png'),
    naturalWidth: 840,
    naturalHeight: 560,
    label: 'Enterprise EDSFF E3.S SSD Controller SoC (Gold Edge Fingers, ASIC IHS, LPDDR5, PLP Caps & NAND BGAs)',
  },
  'nand-3d-stack': {
    key: 'nand-3d-stack',
    href: buildCadSpriteHref('nand-3d-stack.png'),
    naturalWidth: 640,
    naturalHeight: 480,
    label: '3D NAND Multi-Die BGA Stack (Stepped Silicon Dies, 4-Plane Array & 3D Erase Block Cutaway)',
  },
  'dram-dimm': {
    key: 'dram-dimm',
    href: buildCadSpriteHref('dram-dimm.png'),
    naturalWidth: 640,
    naturalHeight: 440,
    label: 'DDR5 / LPDDR5 Memory Module (Gold Fingers, 8x FBGA DRAM ICs, RCD & Thermal Spreader)',
  },
  'capacitor-pmic': {
    key: 'capacitor-pmic',
    href: buildCadSpriteHref('capacitor-pmic.png'),
    naturalWidth: 640,
    naturalHeight: 440,
    label: 'Enterprise PMIC & PLP Hold-Up Capacitor Bank (5x Tantalum Caps, Copper Busbar & Inductors)',
  },
};

function normalizeToken(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw.trim().toLowerCase().replace(/[\s_]+/g, '-');
}

const NON_PHYSICAL_LAYER_KINDS = new Set<NonNullable<Entity['layerKind']>>([
  'software-plane',
  'protocol-plane',
  'logical-plane',
  'compliance-plane',
]);

const NON_PHYSICAL_BLOCK_CATEGORY_RE =
  /^(?:software-|kernel-|virtual-machine|virtualization-tier|virtualization-layer|virtualization-fabric|guest-|container|hypervisor|vmm-|bare-metal-|gpu-tenancy|gpu-partition|protocol-controller|storage-domain|storage-group|namespace-unit|placement-|telemetry-|log-|session-|policy-|attestation-|management-|admin-command|resource-pool|coordination-|virtio-|memory-region|arbitration-engine|fault-injector|hardware-control|transport-engine)/i;

const NON_PHYSICAL_BLOCK_ICONS = new Set<string>([
  'app',
  'kernel',
  'vm',
  'container',
  'hypervisor',
  'sriov-vf-array',
  'secondary-controller',
]);

/**
 * Resolve a Build123d 3D CAD hardware sprite for a folded physical hardware domain pad.
 * Strictly returns `null` for protocol, logical, compliance, and software mental-model
 * zones so physical hardware boards vs. dashed architectural blueprints stay unmistakable.
 * 100% domain-agnostic (driven exclusively by schema metadata, ZERO hardcoded IDs).
 */
export function resolveZoneCadSprite(
  entity: Pick<Entity, 'layerKind' | 'visualArchetype' | 'category' | 'iconType'>,
): CadHardwareSpriteSpec | null {
  if (
    entity.layerKind !== 'physical-chassis' &&
    entity.layerKind !== 'physical-interconnect'
  ) {
    return null;
  }

  if (entity.layerKind === 'physical-interconnect') {
    return CAD_HARDWARE_SPRITES['pcie-fabric-switch'];
  }

  const arch = normalizeToken(entity.visualArchetype);
  const cat = normalizeToken(entity.category);
  const icon = normalizeToken(entity.iconType);

  if (
    arch === 'controller-asic' ||
    cat === 'soc-root' ||
    (icon === 'circuit-board' && arch !== 'cpu-socket')
  ) {
    return CAD_HARDWARE_SPRITES['ssd-controller-soc'];
  }

  if (
    arch === 'nand-3d-stack' ||
    arch === 'hbf-cube' ||
    /^media-/i.test(cat) ||
    cat === 'hbf-root'
  ) {
    return CAD_HARDWARE_SPRITES['nand-3d-stack'];
  }

  return CAD_HARDWARE_SPRITES['host-server-board'];
}

export interface ResolveBlockCadSpriteOptions {
  /** Unified schematic sheet band; `'model-spec'` blocks stay clean architectural vectors. */
  sheetBand?: 'hardware' | 'model-spec';
}

/**
 * Resolve a Build123d 3D CAD hardware sprite for an individual physical silicon leaf block
 * inside an expanded physical hardware pad.
 * Strictly returns `null` for software, protocol, logical, compliance, and Band B blueprint
 * blocks. 100% domain-agnostic (ZERO hardcoded IDs).
 */
export function resolveBlockCadSprite(
  entity: Pick<Entity, 'layerKind' | 'visualArchetype' | 'category' | 'iconType'>,
  options?: ResolveBlockCadSpriteOptions,
): CadHardwareSpriteSpec | null {
  if (options?.sheetBand === 'model-spec') {
    return null;
  }
  if (entity.layerKind && NON_PHYSICAL_LAYER_KINDS.has(entity.layerKind)) {
    return null;
  }

  const arch = normalizeToken(entity.visualArchetype);
  const cat = normalizeToken(entity.category);
  const icon = normalizeToken(entity.iconType);

  if (NON_PHYSICAL_BLOCK_ICONS.has(icon) || NON_PHYSICAL_BLOCK_CATEGORY_RE.test(cat)) {
    return null;
  }

  if (arch === 'dram-dimm' || icon === 'memory-stick' || cat === 'sram-buffer') {
    return CAD_HARDWARE_SPRITES['dram-dimm'];
  }

  if (arch === 'capacitor-pmic' || cat === 'power-hardware' || icon === 'battery-charging') {
    return CAD_HARDWARE_SPRITES['capacitor-pmic'];
  }

  if (/^media-/i.test(cat) && (arch === 'nand-3d-stack' || !arch)) {
    return CAD_HARDWARE_SPRITES['nand-3d-stack'];
  }

  if (arch === 'switch-fabric' || arch === 'connector-phy' || arch === 'root-complex') {
    return CAD_HARDWARE_SPRITES['pcie-fabric-switch'];
  }

  if (arch === 'cpu-socket') {
    return CAD_HARDWARE_SPRITES['host-server-board'];
  }

  if (arch === 'controller-asic') {
    return CAD_HARDWARE_SPRITES['ssd-controller-soc'];
  }

  return null;
}
