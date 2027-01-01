import {
  resolveEntityVisualKind,
  type EntityTypeBadgeCode,
} from '../components/iso/IsoBlock';
import { resolveWireStyleFamily } from '../components/iso/isoMath';
import {
  resolveEffectiveLayerKind,
  resolveStackBandKind,
} from '../layout/elkIsoLayout';
import type {
  ArchitecturalLayerKind,
  AtlasDataset,
  BusLink,
  Entity,
  EntityMetricItem,
  PlaneId,
  StackDisplayMode,
} from '../schema/atlas';
import {
  detectPhysicalNandArray,
  type DetectedNandArray,
} from './nandHierarchy';
import {
  derivePlainSubtitle,
  formatPipelineConnectionLabel,
} from './pipelineModel';
import {
  getHeadlineMetrics,
  getPrimarySpecBadge,
  type SpecAuthorityBadge,
} from './specBadges';
import type { ResolvedStackProfile } from './stackConfigurator';

export type MatrixColKey = 'hostCol' | 'fabricCol' | 'deviceCol' | 'mediaCol';
export type MatrixRowKey = 'stackRow' | 'siliconRow' | 'oobRow';

export interface MatrixMemoryStripe {
  id: string;
  label: string;
  color: string;
}

export interface MatrixNodeItem {
  id: string;
  cellId: string;
  colKey: MatrixColKey;
  rowKey: MatrixRowKey;
  entity: Entity;
  rootEntityId: string;
  title: string;
  subtitle: string;
  typeBadge: EntityTypeBadgeCode;
  isNonPhysical: boolean;
  runsOnLabel: string | null;
  memoryStripes: MatrixMemoryStripe[];
  primarySpecBadge: SpecAuthorityBadge | null;
  headlineMetrics: EntityMetricItem[];
  subGroupLabel: string;
  subGroupRank: number;
  isDirectlyActivated: boolean;
  isBypassed: boolean;
  isMutated: boolean;
  isFlowActive: boolean;
  isFlowFocus: boolean;
  previewDelta: 'add' | 'bypass' | null;
  busDegree: number;
}

export interface MatrixCellModel {
  id: string;
  colKey: MatrixColKey;
  rowKey: MatrixRowKey;
  colIndex: 0 | 1 | 2 | 3;
  rowIndex: 0 | 1 | 2;
  title: string;
  accentColor: string;
  specBadges: SpecAuthorityBadge[];
  isExpanded: boolean;
  visibleNodes: MatrixNodeItem[];
  allNodes: MatrixNodeItem[];
  hiddenNodeCount: number;
  isBypassed: boolean;
  /** Present on `(siliconRow, mediaCol)` when a physical 3D NAND hierarchy exists. */
  hasNandCutaway: boolean;
}

export interface MatrixColumnMeta {
  key: MatrixColKey;
  index: 0 | 1 | 2 | 3;
  stepNumber: string;
  title: string;
  subtitle: string;
  accentColor: string;
  primaryRootId: string | null;
}

export interface MatrixRowMeta {
  key: MatrixRowKey;
  index: 0 | 1 | 2;
  shortTag: string;
  title: string;
  subtitle: string;
  accentColor: string;
}

export interface MatrixConnection {
  id: string;
  fromCellId: string;
  toCellId: string;
  fromColIndex: number;
  toColIndex: number;
  fromRowIndex: number;
  toRowIndex: number;
  fromNodeId: string | null;
  toNodeId: string | null;
  primaryBus: BusLink;
  buses: BusLink[];
  label: string;
  wireFamily: string;
  color: string;
  isDashed: boolean;
  isDotted: boolean;
  isFlowActive: boolean;
  isBypassed: boolean;
  isSpecGovernance: boolean;
  /** True for the calm structural spine & stack-to-silicon trunks shown at rest. */
  isPrimaryTrunk: boolean;
  count: number;
}

export interface StackMatrixModel {
  columns: MatrixColumnMeta[];
  rows: MatrixRowMeta[];
  cells: MatrixCellModel[];
  cellsById: Record<string, MatrixCellModel>;
  nandArray: DetectedNandArray | null;
  connections: MatrixConnection[];
  nodeToCellId: Record<string, string>;
  entityToVisibleNodeId: Record<string, string>;
  entityToColKey: Record<string, MatrixColKey>;
  activeBlockCount: number;
  activeBusCount: number;
}

export interface BuildStackMatrixParams {
  dataset: AtlasDataset;
  stackProfile: ResolvedStackProfile | null;
  stackDisplayMode: StackDisplayMode;
  expandedCellIds: Iterable<string>;
  activePlanes: Set<PlaneId>;
  activeEntityIds?: string[];
  activeLinkIds?: string[];
  focusEntityId?: string | null;
  mutatedEntityIds?: string[];
  stackPreviewImpact?: {
    addsEntityIds: Set<string>;
    bypassesEntityIds: Set<string>;
  } | null;
  theme?: 'light' | 'dark';
}

const STRIPE_COLORS = ['#0284C7', '#7C3AED', '#0D9488', '#D97706'] as const;

export function makeMatrixCellId(rowKey: MatrixRowKey, colKey: MatrixColKey): string {
  return `cell:${rowKey}:${colKey}`;
}

function defaultTierForKind(kind: ArchitecturalLayerKind | undefined): number {
  switch (kind) {
    case 'software-plane':
      return 0;
    case 'physical-interconnect':
      return 1;
    case 'protocol-plane':
      return 2;
    case 'logical-plane':
    case 'physical-chassis':
      return 3;
    case 'compliance-plane':
      return 4;
    default:
      return 2;
  }
}

function isPureOobOrPowerPhysical(entity: Entity): boolean {
  const cat = entity.category.trim().toLowerCase();
  const arch = (entity.visualArchetype ?? '').trim().toLowerCase();
  if (
    cat === 'management-controller' ||
    cat === 'sideband-hub' ||
    cat === 'power-hardware' ||
    cat === 'thermal-hardware' ||
    cat === 'debug-interface' ||
    arch === 'bmc-module' ||
    arch === 'capacitor-pmic'
  ) {
    return true;
  }
  const hasInBand = entity.planeTags.includes('in-band-data');
  const hasControl = entity.planeTags.includes('control-admin');
  const hasOob = entity.planeTags.includes('oob-management');
  return hasOob && !hasInBand && !hasControl;
}

function isTranslationTableCategory(entity: Entity): boolean {
  return /translation-table|mapping-table/i.test(entity.category);
}

/**
 * Resolves the physical hardware anchor entity IDs (`physical-chassis` / `physical-interconnect`)
 * associated with any non-physical entity via `physicalAnchorIds`, ancestor anchors, and 1-hop
 * physical bus neighbors. 100% domain-agnostic (zero hardcoded IDs).
 */
export function resolvePhysicalHardwareAnchors(
  entityId: string,
  entities: Entity[],
  buses: BusLink[],
): string[] {
  const byId = new Map(entities.map((e) => [e.id, e]));
  const target = byId.get(entityId);
  if (!target) return [];

  const isPhys = (e: Entity): boolean => {
    const lk = resolveEffectiveLayerKind(e, byId);
    return (
      (lk === 'physical-chassis' || lk === 'physical-interconnect') &&
      !isTranslationTableCategory(e)
    );
  };

  if (isPhys(target)) {
    return [target.id];
  }

  const out: string[] = [];
  const addUnique = (id: string) => {
    const ent = byId.get(id);
    if (ent && isPhys(ent) && !out.includes(id)) {
      out.push(id);
    }
  };

  // 1. Direct & 2-hop transitive physicalAnchorIds (e.g. logical -> firmware -> silicon)
  const queue: string[] = [...(target.physicalAnchorIds ?? [])];
  const visited = new Set<string>([entityId]);
  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (visited.has(curId)) continue;
    visited.add(curId);
    const ent = byId.get(curId);
    if (!ent) continue;
    if (isPhys(ent)) {
      addUnique(ent.id);
    } else if (ent.physicalAnchorIds) {
      for (const nextId of ent.physicalAnchorIds) {
        if (!visited.has(nextId)) queue.push(nextId);
      }
    }
  }

  // 2. Walk parent chain for inherited physicalAnchorIds
  if (out.length === 0) {
    let cur = target.parentId ? byId.get(target.parentId) : undefined;
    const seenAnc = new Set<string>();
    while (cur && !seenAnc.has(cur.id)) {
      seenAnc.add(cur.id);
      if (isPhys(cur)) {
        addUnique(cur.id);
        break;
      }
      for (const aid of cur.physicalAnchorIds ?? []) {
        addUnique(aid);
      }
      if (out.length > 0) break;
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
  }

  // 3. Direct 1-hop physical bus neighbors
  for (const b of buses) {
    if (b.fromEntityId === entityId) addUnique(b.toEntityId);
    else if (b.toEntityId === entityId) addUnique(b.fromEntityId);
  }

  return out;
}

function classifyEntityColumnAndRow(
  entity: Entity,
  root: Entity,
  effectiveLayerKind: ArchitecturalLayerKind | undefined,
  entityById: Map<string, Entity>,
  rootById: Map<string, Entity>,
  liftedNandIds: Set<string>,
): { colKey: MatrixColKey; rowKey: MatrixRowKey } {
  if (liftedNandIds.has(entity.id)) {
    return { colKey: 'mediaCol', rowKey: 'siliconRow' };
  }

  const rootLayerKind = resolveEffectiveLayerKind(root, entityById);
  const rootTier = root.layoutTier ?? defaultTierForKind(rootLayerKind);

  // Determine Row first
  let rowKey: MatrixRowKey;
  if (effectiveLayerKind === 'compliance-plane') {
    rowKey = 'oobRow';
  } else if (
    (effectiveLayerKind === 'physical-chassis' ||
      effectiveLayerKind === 'physical-interconnect') &&
    !isTranslationTableCategory(entity)
  ) {
    rowKey = isPureOobOrPowerPhysical(entity) ? 'oobRow' : 'siliconRow';
  } else {
    // Non-physical software / protocol / logical / translation-table
    const hasInBand = entity.planeTags.includes('in-band-data');
    const isSidebandSecurityOrMgmt =
      !hasInBand &&
      (entity.planeTags.includes('oob-management') ||
        (entity.planeTags.includes('security-crypto') &&
          /security-interface|management|attestation/i.test(entity.category)));
    rowKey = isSidebandSecurityOrMgmt ? 'oobRow' : 'stackRow';
  }

  // Determine Column from root metadata + sideband interconnect anchor bridging
  let colKey: MatrixColKey;
  if (rootTier === 0) {
    colKey = 'hostCol';
  } else if (rootLayerKind === 'physical-interconnect' || rootTier === 1) {
    colKey = 'fabricCol';
  } else if (
    rootLayerKind === 'logical-plane' ||
    /^media-|hbf-root/i.test(root.category)
  ) {
    colKey = 'mediaCol';
  } else {
    colKey = 'deviceCol';
  }

  // If an OOB-rail entity under a compliance root physically anchors onto the interconnect
  // connector/fabric (e.g. MCTP transport or VPD/FRU over SMBus/EDSFF), place it in the
  // central interconnect sideband cell so Host BMC -> Sideband Link -> Device MI flows straight!
  if (rowKey === 'oobRow' && colKey === 'deviceCol' && entity.physicalAnchorIds) {
    const touchesFabric = entity.physicalAnchorIds.some((aid) => {
      const anchorRoot = rootById.get(aid);
      if (!anchorRoot) return false;
      const rk = resolveEffectiveLayerKind(anchorRoot, entityById);
      return rk === 'physical-interconnect' || (anchorRoot.layoutTier ?? 2) === 1;
    });
    if (touchesFabric) {
      colKey = 'fabricCol';
    }
  }

  return { colKey, rowKey };
}

function resolveSubGroup(
  entity: Entity,
  effectiveLayerKind: ArchitecturalLayerKind | undefined,
  colKey: MatrixColKey,
  rowKey: MatrixRowKey,
): { label: string; rank: number } {
  if (rowKey === 'stackRow') {
    if (colKey === 'hostCol') {
      const band = resolveStackBandKind({
        ...entity,
        layerKind: effectiveLayerKind ?? entity.layerKind,
      });
      if (band.kind === 'application') return { label: 'Application Workloads', rank: 0 };
      if (band.kind === 'userspace') return { label: 'User-Space I/O & Bypass', rank: 1 };
      if (band.kind === 'virtualization') return { label: 'Virtualization & Guests', rank: 2 };
      return { label: 'OS Kernel & Drivers', rank: 3 };
    }
    if (colKey === 'fabricCol') {
      const cat = entity.category.trim().toLowerCase();
      if (cat === 'phy-layer') {
        return { label: 'PHY & 64 GT/s Lanes', rank: 0 };
      }
      if (
        cat === 'phy-retimer' ||
        cat === 'fabric-switch' ||
        cat === 'security-policy'
      ) {
        return { label: 'Retimer & Switch Fabric', rank: 1 };
      }
      if (
        cat === 'physical-connector' ||
        cat === 'transport-engine' ||
        cat === 'management-store'
      ) {
        return { label: 'EDSFF / Card-Edge Slot', rank: 2 };
      }
      return { label: 'Endpoint TLP, DLLP & Virt', rank: 3 };
    }
    if (colKey === 'deviceCol') {
      if (
        effectiveLayerKind === 'software-plane' ||
        /firmware|background-engine|mapping-table/i.test(entity.category)
      ) {
        return { label: 'FTL & Media Firmware', rank: 1 };
      }
      return { label: 'Protocol Queues & Registers', rank: 0 };
    }
    if (/placement|command-extension/i.test(entity.category)) {
      return { label: 'Data Placement (FDP / ZNS / KV)', rank: 1 };
    }
    return { label: 'Domains, Endurance & Namespaces', rank: 0 };
  }

  if (rowKey === 'siliconRow') {
    if (colKey === 'hostCol') {
      if (/memory/i.test(entity.category)) {
        return { label: 'System DRAM & Memory Ctrl', rank: 1 };
      }
      if (/interconnect|translation|interrupt/i.test(entity.category)) {
        return { label: 'Root Complex & IOMMU', rank: 2 };
      }
      if (/accelerator/i.test(entity.category)) {
        return { label: 'GPU / Accelerator Complex', rank: 3 };
      }
      return { label: 'CPU Cores & Cache Hierarchy', rank: 0 };
    }
    if (colKey === 'fabricCol') {
      const cat = entity.category.trim().toLowerCase();
      if (cat === 'phy-layer') return { label: 'PHY & 64 GT/s Lanes', rank: 0 };
      if (cat === 'physical-connector') return { label: 'EDSFF / Card-Edge Slot', rank: 2 };
      if (cat === 'endpoint-interface') return { label: 'Endpoint TLP, DLLP & Virt', rank: 3 };
      return { label: 'Retimer & Switch Fabric', rank: 1 };
    }
    if (colKey === 'deviceCol') {
      if (/memory/i.test(entity.category)) {
        return { label: 'Controller DRAM Buffer', rank: 1 };
      }
      if (/ecc|nand-interface|boot/i.test(entity.category)) {
        return { label: 'ECC, Boot & Flash Channels', rank: 2 };
      }
      return { label: 'Host Front-End, NoC & Cores', rank: 0 };
    }
    return { label: '3D NAND Flash Array', rank: 0 };
  }

  // oobRow
  if (/power|thermal/i.test(entity.category)) {
    return { label: 'Power Delivery & PLP', rank: 0 };
  }
  if (/telemetry|log-|counter|fault/i.test(entity.category)) {
    return { label: 'Telemetry & Smart Logs', rank: 1 };
  }
  if (/security|crypto|attestation|policy|session/i.test(entity.category)) {
    return { label: 'Security, Attestation & Crypto', rank: 2 };
  }
  return { label: 'Out-of-Band Management', rank: 0 };
}

function defaultCellTitle(colKey: MatrixColKey, rowKey: MatrixRowKey): string {
  if (rowKey === 'stackRow') {
    if (colKey === 'hostCol') return 'Host Software & OS Stack';
    if (colKey === 'fabricCol') return 'Transport & Link Framing';
    if (colKey === 'deviceCol') return 'Protocol Queues & FTL Firmware';
    return 'Logical Storage & Placement';
  }
  if (rowKey === 'siliconRow') {
    if (colKey === 'hostCol') return 'Host CPU, DDR5 & Root Complex';
    if (colKey === 'fabricCol') return 'Physical Switch, Retimer & Slot';
    if (colKey === 'deviceCol') return 'Controller ASIC & DRAM';
    return '3D NAND Flash Hierarchy';
  }
  if (colKey === 'hostCol') return 'Host BMC & Platform OOB';
  if (colKey === 'fabricCol') return 'SMBus / VDM Sideband';
  if (colKey === 'deviceCol') return 'Device MI, Telemetry, Crypto & PLP';
  return 'Media Health & Sanitize';
}

const COL_ACCENTS: Record<MatrixColKey, string> = {
  hostCol: '#2563EB',
  fabricCol: '#0284C7',
  deviceCol: '#0D9488',
  mediaCol: '#059669',
};

const ROW_METAS: MatrixRowMeta[] = [
  {
    key: 'stackRow',
    index: 0,
    shortTag: 'SW & SPEC',
    title: 'Software, Firmware & Logical Specs',
    subtitle: 'Dashed non-physical layers docked directly above their hardware',
    accentColor: '#0891B2',
  },
  {
    key: 'siliconRow',
    index: 1,
    shortTag: 'HW & DRAM',
    title: 'Physical Silicon & Memory Spine',
    subtitle: 'Solid silicon ICs, striped DRAM modules & straight DMA highways',
    accentColor: '#2563EB',
  },
  {
    key: 'oobRow',
    index: 2,
    shortTag: 'OOB & PWR',
    title: 'OOB Management, Telemetry, Security & PLP',
    subtitle: 'Sideband management, health logs, encryption & hold-up power',
    accentColor: '#D97706',
  },
];

const COL_KEYS: MatrixColKey[] = ['hostCol', 'fabricCol', 'deviceCol', 'mediaCol'];
const ROW_KEYS: MatrixRowKey[] = ['stackRow', 'siliconRow', 'oobRow'];

export function buildStackMatrixModel(params: BuildStackMatrixParams): StackMatrixModel {
  const {
    dataset,
    stackProfile,
    stackDisplayMode,
    expandedCellIds,
    activePlanes,
    activeEntityIds = [],
    activeLinkIds = [],
    focusEntityId = null,
    mutatedEntityIds = [],
    stackPreviewImpact = null,
  } = params;

  const expandedSet = new Set<string>(expandedCellIds);
  const flowActiveEntities = new Set<string>(activeEntityIds);
  const flowActiveLinks = new Set<string>(activeLinkIds);
  const mutatedSet = new Set<string>(mutatedEntityIds);

  const bypassedEntities = stackProfile?.bypassedEntityIds ?? new Set<string>();
  const bypassedBuses = stackProfile?.bypassedBusIds ?? new Set<string>();
  const excludedSet = new Set<string>(
    dataset.stackConfigurator?.excludedEntityIds ?? [],
  );
  const directlyActivatedSet = new Set<string>(
    stackProfile?.selectedOptions.flatMap((so) => so.option.activatesEntityIds) ??
      [],
  );

  const rawById = new Map(dataset.entities.map((e) => [e.id, e]));

  const isExcludedOrAncestorExcluded = (ent: Entity): boolean => {
    if (excludedSet.has(ent.id)) return true;
    let cur = ent.parentId;
    const seen = new Set<string>([ent.id]);
    while (cur && !seen.has(cur)) {
      if (excludedSet.has(cur)) return true;
      seen.add(cur);
      cur = rawById.get(cur)?.parentId ?? null;
    }
    return false;
  };

  const isBypassedOrAncestorBypassed = (ent: Entity): boolean => {
    if (bypassedEntities.has(ent.id) || isExcludedOrAncestorExcluded(ent)) return true;
    let cur = ent.parentId;
    const seen = new Set<string>([ent.id]);
    while (cur && !seen.has(cur)) {
      if (bypassedEntities.has(cur)) return true;
      seen.add(cur);
      cur = rawById.get(cur)?.parentId ?? null;
    }
    return false;
  };

  // Filter entities according to hide-bypassed vs dim-bypassed
  const keptEntities = dataset.entities.filter((ent) => {
    if (stackDisplayMode === 'hide-bypassed') {
      if (isBypassedOrAncestorBypassed(ent)) return false;
    }
    return true;
  });

  const entityById = new Map(keptEntities.map((e) => [e.id, e]));
  const childrenByParent = new Map<string | null, Entity[]>();
  for (const ent of keptEntities) {
    const pKey = ent.parentId && entityById.has(ent.parentId) ? ent.parentId : null;
    const list = childrenByParent.get(pKey) ?? [];
    list.push(ent);
    childrenByParent.set(pKey, list);
  }

  const keptIds = new Set(keptEntities.map((e) => e.id));
  const keptBuses = dataset.buses.filter((b) => {
    if (!keptIds.has(b.fromEntityId) || !keptIds.has(b.toEntityId)) return false;
    if (!activePlanes.has(b.plane)) return false;
    if (stackDisplayMode === 'hide-bypassed' && bypassedBuses.has(b.id)) return false;
    return true;
  });

  const nandArray = detectPhysicalNandArray(
    keptEntities,
    keptBuses,
    stackDisplayMode === 'dim-bypassed' ? bypassedEntities : undefined,
  );
  const liftedNandIds = nandArray ? nandArray.mediaEntityIds : new Set<string>();

  // Root resolution
  const rootById = new Map<string, Entity>();
  const resolveRoot = (ent: Entity): Entity => {
    const hit = rootById.get(ent.id);
    if (hit) return hit;
    let cur = ent;
    const seen = new Set<string>();
    while (cur.parentId && entityById.has(cur.parentId) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = entityById.get(cur.parentId)!;
    }
    rootById.set(ent.id, cur);
    return cur;
  };
  for (const ent of keptEntities) resolveRoot(ent);

  // Bus degree per entity
  const busDegreeById = new Map<string, number>();
  for (const b of keptBuses) {
    busDegreeById.set(b.fromEntityId, (busDegreeById.get(b.fromEntityId) ?? 0) + 1);
    busDegreeById.set(b.toEntityId, (busDegreeById.get(b.toEntityId) ?? 0) + 1);
  }

  // Resident memory stripes for physical MEM blocks (driven by physicalAnchorIds)
  const memoryStripesByMemId = new Map<string, MatrixMemoryStripe[]>();
  const isPhysicalMemBlock = (ent: Entity): boolean => {
    const lk = resolveEffectiveLayerKind(ent, entityById);
    if (lk !== 'physical-chassis' && lk !== 'physical-interconnect') return false;
    return (
      ent.category === 'memory-hardware' ||
      ent.category === 'accelerator-memory' ||
      ent.visualArchetype === 'dram-dimm'
    );
  };
  for (const ent of keptEntities) {
    if (isBypassedOrAncestorBypassed(ent)) continue;
    const lk = resolveEffectiveLayerKind(ent, entityById);
    const isResidentStructure =
      lk === 'software-plane' ||
      lk === 'protocol-plane' ||
      lk === 'logical-plane' ||
      isTranslationTableCategory(ent);
    if (!isResidentStructure || !ent.physicalAnchorIds) continue;
    for (const anchorId of ent.physicalAnchorIds) {
      const memEnt = entityById.get(anchorId);
      if (!memEnt || !isPhysicalMemBlock(memEnt)) continue;
      const list = memoryStripesByMemId.get(anchorId) ?? [];
      if (list.length < 3 && !list.some((r) => r.id === ent.id)) {
        const rawShort = (ent.shortLabel || ent.name)
          .replace(/\s*\([^)]*\)/g, '')
          .trim();
        const parts = rawShort.split(/\s*(?:\/|&|·)\s*/).filter(Boolean);
        const concise =
          rawShort.length <= 13
            ? rawShort
            : (parts.find((p) => p.length >= 3 && p.length <= 13) ??
              rawShort.split(/\s+/).slice(0, 2).join(' '));
        list.push({
          id: ent.id,
          label: concise,
          color: STRIPE_COLORS[list.length % STRIPE_COLORS.length],
        });
        memoryStripesByMemId.set(anchorId, list);
      }
    }
  }

  // Runs-on hardware label for non-physical entities
  const runsOnById = new Map<string, string>();
  for (const ent of keptEntities) {
    if (!ent.physicalAnchorIds || ent.physicalAnchorIds.length === 0) continue;
    for (const aid of ent.physicalAnchorIds) {
      const anchor = entityById.get(aid) ?? rawById.get(aid);
      if (anchor) {
        runsOnById.set(ent.id, anchor.shortLabel || anchor.name);
        break;
      }
    }
  }

  // Derive dynamic Column headers from root entities
  const roots = childrenByParent.get(null) ?? [];
  const hostRoot = roots.find((r) => (r.layoutTier ?? 2) === 0) ?? null;
  const fabricRoot =
    roots.find(
      (r) =>
        resolveEffectiveLayerKind(r, entityById) === 'physical-interconnect' ||
        (r.layoutTier ?? 2) === 1,
    ) ?? null;
  const deviceChassisRoot =
    roots.find(
      (r) =>
        (r.layoutTier ?? 2) >= 2 &&
        resolveEffectiveLayerKind(r, entityById) === 'physical-chassis' &&
        !/^media-|hbf-root/i.test(r.category),
    ) ??
    roots.find((r) => (r.layoutTier ?? 2) >= 2) ??
    null;
  const logicalMediaRoot =
    roots.find((r) => resolveEffectiveLayerKind(r, entityById) === 'logical-plane') ?? null;

  const columns: MatrixColumnMeta[] = [
    {
      key: 'hostCol',
      index: 0,
      stepNumber: '1',
      title: 'Host / OS Server',
      subtitle: 'Tenancy · User · Kernel · Silicon',
      accentColor: COL_ACCENTS.hostCol,
      primaryRootId: hostRoot?.id ?? null,
    },
    {
      key: 'fabricCol',
      index: 1,
      stepNumber: '2',
      title: 'PCIe 6.0 Interconnect',
      subtitle: 'PHY → Retimer → Slot → EP',
      accentColor: COL_ACCENTS.fabricCol,
      primaryRootId: fabricRoot?.id ?? null,
    },
    {
      key: 'deviceCol',
      index: 2,
      stepNumber: '3',
      title: 'Controller & Protocol',
      subtitle: 'Queues · FTL · ASIC & LPDDR5',
      accentColor: COL_ACCENTS.deviceCol,
      primaryRootId: deviceChassisRoot?.id ?? null,
    },
    {
      key: 'mediaCol',
      index: 3,
      stepNumber: '4',
      title: '3D NAND & Storage Model',
      subtitle: 'Namespaces/FDP · Dies & Planes',
      accentColor: COL_ACCENTS.mediaCol,
      primaryRootId: nandArray?.mediaRootId ?? logicalMediaRoot?.id ?? null,
    },
  ];

  // Collect functional card entities (skip root wrappers & pure grouping sub-containers that have active child cards)
  const rawItemsByCellId = new Map<string, MatrixNodeItem[]>();
  for (const rKey of ROW_KEYS) {
    for (const cKey of COL_KEYS) {
      rawItemsByCellId.set(makeMatrixCellId(rKey, cKey), []);
    }
  }

  const entityToColKey: Record<string, MatrixColKey> = {};
  const skippedContainerToChildren = new Map<string, string[]>();

  for (const ent of keptEntities) {
    const root = resolveRoot(ent);
    const effKind = resolveEffectiveLayerKind(ent, entityById);
    const { colKey, rowKey } = classifyEntityColumnAndRow(
      ent,
      root,
      effKind,
      entityById,
      rootById,
      liftedNandIds,
    );
    entityToColKey[ent.id] = colKey;

    // Lifted physical NAND media renders inside the interactive 3D NAND Cutaway card
    if (liftedNandIds.has(ent.id)) {
      continue;
    }

    // Root domain containers don't render as duplicate inner cards when they have children
    const activeKids = (childrenByParent.get(ent.id) ?? []).filter(
      (k) => !liftedNandIds.has(k.id),
    );
    if (ent.parentId === null && activeKids.length > 0) {
      skippedContainerToChildren.set(
        ent.id,
        activeKids.map((k) => k.id),
      );
      continue;
    }

    // Pure grouping tier wrappers (e.g. tier containers with 0 direct buses & 0 metrics) yield to their children
    const busDeg = busDegreeById.get(ent.id) ?? 0;
    const isSelectedOrFlowTarget =
      ent.id === focusEntityId ||
      flowActiveEntities.has(ent.id) ||
      mutatedSet.has(ent.id);
    if (
      activeKids.length > 0 &&
      !isSelectedOrFlowTarget &&
      (busDeg === 0 || /-tier$|-complex$|interconnect-root/i.test(ent.category))
    ) {
      skippedContainerToChildren.set(
        ent.id,
        activeKids.map((k) => k.id),
      );
      continue;
    }

    const cellId = makeMatrixCellId(rowKey, colKey);
    const isPhysLayer =
      effKind === 'physical-chassis' || effKind === 'physical-interconnect';
    const visualMeta = resolveEntityVisualKind(ent, {
      layerKind: effKind,
      sheetBand: isPhysLayer && !isTranslationTableCategory(ent) ? 'hardware' : 'model-spec',
    });
    const isNonPhysical =
      visualMeta.typeBadge !== 'HW' && visualMeta.typeBadge !== 'MEM';
    const subGrp = resolveSubGroup(ent, effKind, colKey, rowKey);
    const isByp = isBypassedOrAncestorBypassed(ent);

    let previewDelta: 'add' | 'bypass' | null = null;
    if (stackPreviewImpact) {
      if (stackPreviewImpact.addsEntityIds.has(ent.id)) previewDelta = 'add';
      else if (stackPreviewImpact.bypassesEntityIds.has(ent.id)) previewDelta = 'bypass';
    }

    const item: MatrixNodeItem = {
      id: ent.id,
      cellId,
      colKey,
      rowKey,
      entity: ent,
      rootEntityId: root.id,
      title: ent.shortLabel || ent.name,
      subtitle: derivePlainSubtitle(ent),
      typeBadge: visualMeta.typeBadge,
      isNonPhysical,
      runsOnLabel: isNonPhysical ? (runsOnById.get(ent.id) ?? null) : null,
      memoryStripes: memoryStripesByMemId.get(ent.id) ?? [],
      primarySpecBadge: getPrimarySpecBadge(ent),
      headlineMetrics: getHeadlineMetrics(ent, 2),
      subGroupLabel: subGrp.label,
      subGroupRank: subGrp.rank,
      isDirectlyActivated: directlyActivatedSet.has(ent.id),
      isBypassed: isByp,
      isMutated: mutatedSet.has(ent.id),
      isFlowActive: flowActiveEntities.has(ent.id),
      isFlowFocus: ent.id === focusEntityId,
      previewDelta,
      busDegree: busDeg,
    };

    rawItemsByCellId.get(cellId)!.push(item);
  }

  // Build MatrixCellModels with smart folded priority selection
  const cells: MatrixCellModel[] = [];
  const cellsById: Record<string, MatrixCellModel> = {};
  const nodeToCellId: Record<string, string> = {};
  const entityToVisibleNodeId: Record<string, string> = {};

  for (let rIdx = 0; rIdx < ROW_KEYS.length; rIdx += 1) {
    const rowKey = ROW_KEYS[rIdx]!;
    for (let cIdx = 0; cIdx < COL_KEYS.length; cIdx += 1) {
      const colKey = COL_KEYS[cIdx]!;
      const cellId = makeMatrixCellId(rowKey, colKey);
      const hasNandCutaway =
        rowKey === 'siliconRow' && colKey === 'mediaCol' && nandArray !== null;
      const allNodes = rawItemsByCellId.get(cellId) ?? [];

      // Sort cleanly by subGroupRank -> active/setup priority -> bus degree -> name
      allNodes.sort((a, b) => {
        if (a.subGroupRank !== b.subGroupRank) return a.subGroupRank - b.subGroupRank;
        if (a.isBypassed !== b.isBypassed) return a.isBypassed ? 1 : -1;
        const aFocus = a.isFlowFocus ? 1 : 0;
        const bFocus = b.isFlowFocus ? 1 : 0;
        if (aFocus !== bFocus) return bFocus - aFocus;
        const aAct = a.isDirectlyActivated ? 1 : 0;
        const bAct = b.isDirectlyActivated ? 1 : 0;
        if (aAct !== bAct) return bAct - aAct;
        const aMem = a.typeBadge === 'MEM' ? 1 : 0;
        const bMem = b.typeBadge === 'MEM' ? 1 : 0;
        if (aMem !== bMem) return bMem - aMem;
        if (a.busDegree !== b.busDegree) return b.busDegree - a.busDegree;
        return a.title.localeCompare(b.title);
      });

      // Check if expanded explicitly by cellId OR by any owning root/stage ID in expandedSet
      const isExpanded =
        expandedSet.has(cellId) ||
        expandedSet.has('*') ||
        allNodes.some(
          (n) =>
            expandedSet.has(n.rootEntityId) ||
            (n.entity.parentId !== null && expandedSet.has(n.entity.parentId)),
        );

      let visibleNodes: MatrixNodeItem[];
      if (isExpanded) {
        visibleNodes = allNodes;
      } else {
        const cap =
          rowKey === 'oobRow'
            ? colKey === 'deviceCol'
              ? 4
              : 2
            : 3;

        const mustShow = allNodes.filter(
          (n) =>
            n.isFlowFocus ||
            n.isFlowActive ||
            n.isMutated ||
            n.previewDelta !== null,
        );
        const picked = new Set<string>(mustShow.map((n) => n.id));

        // Pick at least 1 top representative from each subGroup first for balanced architectural coverage
        const seenSubGroups = new Set<string>();
        for (const n of allNodes) {
          if (picked.size >= Math.max(cap, mustShow.length)) break;
          if (picked.has(n.id)) {
            seenSubGroups.add(n.subGroupLabel);
            continue;
          }
          if (!seenSubGroups.has(n.subGroupLabel)) {
            seenSubGroups.add(n.subGroupLabel);
            picked.add(n.id);
          }
        }

        // Fill remaining slots up to cap by priority order (making sure MEM modules appear on silicon spine)
        for (const n of allNodes) {
          if (picked.size >= Math.max(cap, mustShow.length)) break;
          if (n.typeBadge === 'MEM' && !picked.has(n.id)) {
            picked.add(n.id);
          }
        }
        for (const n of allNodes) {
          if (picked.size >= Math.max(cap, mustShow.length)) break;
          if (!picked.has(n.id)) picked.add(n.id);
        }

        visibleNodes = allNodes.filter((n) => picked.has(n.id));
      }

      for (const n of allNodes) {
        nodeToCellId[n.id] = cellId;
      }
      for (const n of visibleNodes) {
        entityToVisibleNodeId[n.id] = n.id;
      }

      const specBadges: SpecAuthorityBadge[] = [];
      const seenSpecTags = new Set<string>();
      for (const n of allNodes) {
        const b = n.primarySpecBadge;
        if (b && !seenSpecTags.has(b.shortTag)) {
          seenSpecTags.add(b.shortTag);
          specBadges.push(b);
          if (specBadges.length >= 2) break;
        }
      }

      const cell: MatrixCellModel = {
        id: cellId,
        colKey,
        rowKey,
        colIndex: cIdx as 0 | 1 | 2 | 3,
        rowIndex: rIdx as 0 | 1 | 2,
        title: defaultCellTitle(colKey, rowKey),
        accentColor:
          rowKey === 'oobRow'
            ? '#D97706'
            : rowKey === 'stackRow'
              ? '#0891B2'
              : COL_ACCENTS[colKey],
        specBadges,
        isExpanded,
        visibleNodes,
        allNodes,
        hiddenNodeCount: Math.max(0, allNodes.length - visibleNodes.length),
        isBypassed: allNodes.length > 0 && allNodes.every((n) => n.isBypassed),
        hasNandCutaway,
      };
      cells.push(cell);
      cellsById[cellId] = cell;
    }
  }

  // Map lifted NAND media IDs & folded/skipped entities to their owning cell & nearest visible node
  if (nandArray) {
    const nandCellId = makeMatrixCellId('siliconRow', 'mediaCol');
    for (const mid of liftedNandIds) {
      nodeToCellId[mid] = nandCellId;
      entityToColKey[mid] = 'mediaCol';
    }
  }
  for (const ent of keptEntities) {
    if (!nodeToCellId[ent.id]) {
      const kids = skippedContainerToChildren.get(ent.id) ?? [];
      const mappedChild = kids.find((kid) => nodeToCellId[kid]);
      if (mappedChild) {
        nodeToCellId[ent.id] = nodeToCellId[mappedChild]!;
      } else {
        let cur = ent.parentId;
        const seen = new Set<string>([ent.id]);
        while (cur && !seen.has(cur)) {
          seen.add(cur);
          if (nodeToCellId[cur]) {
            nodeToCellId[ent.id] = nodeToCellId[cur]!;
            break;
          }
          cur = entityById.get(cur)?.parentId ?? null;
        }
      }
    }
    if (!entityToVisibleNodeId[ent.id] && nodeToCellId[ent.id]) {
      // Walk ancestors to see if parent is visible in the same cell
      let cur = ent.parentId;
      const seen = new Set<string>([ent.id]);
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        if (
          entityToVisibleNodeId[cur] &&
          nodeToCellId[cur] === nodeToCellId[ent.id]
        ) {
          entityToVisibleNodeId[ent.id] = entityToVisibleNodeId[cur]!;
          break;
        }
        cur = entityById.get(cur)?.parentId ?? null;
      }
    }
  }

  // Aggregate inter-cell (and active intra-cell) connections cleanly
  const groupedBuses = new Map<
    string,
    {
      fromCellId: string;
      toCellId: string;
      fromNodeId: string | null;
      toNodeId: string | null;
      buses: BusLink[];
    }
  >();

  for (const bus of keptBuses) {
    const cA = nodeToCellId[bus.fromEntityId];
    const cB = nodeToCellId[bus.toEntityId];
    if (!cA || !cB) continue;

    const vA = entityToVisibleNodeId[bus.fromEntityId] ?? null;
    const vB = entityToVisibleNodeId[bus.toEntityId] ?? null;
    const isFlowBus = flowActiveLinks.has(bus.id);

    // Intra-cell buses between distinct visible cards stay hidden at rest (`isPrimaryTrunk = false`)
    // and light up cleanly along the right cell margin when either endpoint is hovered, clicked, or flow-active!
    if (cA === cB && (!vA || !vB || vA === vB) && !isFlowBus) {
      continue;
    }

    // Group at cell-pair level at rest, or node-pair level when flow-active or both endpoints are visible
    const key =
      vA && vB && (isFlowBus || cA !== cB)
        ? `${cA}|${vA}->${cB}|${vB}`
        : `${cA}->${cB}`;
    let grp = groupedBuses.get(key);
    if (!grp) {
      grp = {
        fromCellId: cA,
        toCellId: cB,
        fromNodeId: vA,
        toNodeId: vB,
        buses: [],
      };
      groupedBuses.set(key, grp);
    }
    grp.buses.push(bus);
  }

  // Pick at most ONE primary resting trunk per adjacent horizontal spine pair, vertical column stack pair, and horizontal OOB pair!
  const bestPrimaryTrunkKeyBySlot = new Map<string, { key: string; score: number }>();
  const connections: MatrixConnection[] = [];

  const tempConns: Array<{
    key: string;
    fromCell: MatrixCellModel;
    toCell: MatrixCellModel;
    fromNodeId: string | null;
    toNodeId: string | null;
    buses: BusLink[];
    primaryBus: BusLink;
    isSpecGovernance: boolean;
    isFlowActive: boolean;
    isBypassed: boolean;
    slotKey: string | null;
    score: number;
  }> = [];

  for (const [key, grp] of groupedBuses.entries()) {
    const fromCell = cellsById[grp.fromCellId];
    const toCell = cellsById[grp.toCellId];
    if (!fromCell || !toCell) continue;

    const sorted = [...grp.buses].sort((a, b) => {
      const aFlow = flowActiveLinks.has(a.id) ? 1 : 0;
      const bFlow = flowActiveLinks.has(b.id) ? 1 : 0;
      if (aFlow !== bFlow) return bFlow - aFlow;
      const aData = a.plane === 'in-band-data' ? 1 : 0;
      const bData = b.plane === 'in-band-data' ? 1 : 0;
      if (aData !== bData) return bData - aData;
      return a.id.localeCompare(b.id);
    });
    const primaryBus = sorted[0]!;

    const fromRoot = entityById.get(primaryBus.fromEntityId)
      ? resolveRoot(entityById.get(primaryBus.fromEntityId)!)
      : null;
    const toRoot = entityById.get(primaryBus.toEntityId)
      ? resolveRoot(entityById.get(primaryBus.toEntityId)!)
      : null;
    const fromRootLk = fromRoot ? resolveEffectiveLayerKind(fromRoot, entityById) : undefined;
    const toRootLk = toRoot ? resolveEffectiveLayerKind(toRoot, entityById) : undefined;

    const isSpecGovernance = Boolean(
      (fromRoot &&
        fromRootLk === 'compliance-plane' &&
        /profile|compliance|spec/i.test(fromRoot.category)) ||
        (toRoot &&
          toRootLk === 'compliance-plane' &&
          /profile|compliance|spec/i.test(toRoot.category)),
    );

    const colSpan = Math.abs(toCell.colIndex - fromCell.colIndex);

    // Candidate resting trunk slots:
    // 1. Adjacent horizontal silicon spine (row 1, col i <-> col i+1)
    // 2. Vertical stack-to-silicon within same column (col i, row 0 <-> row 1)
    // 3. Horizontal OOB rail between adjacent (or host->device) OOB cells (row 2)
    let slotKey: string | null = null;
    if (!isSpecGovernance) {
      if (
        fromCell.rowIndex === 1 &&
        toCell.rowIndex === 1 &&
        colSpan === 1
      ) {
        const minC = Math.min(fromCell.colIndex, toCell.colIndex);
        slotKey = `spine:${minC}-${minC + 1}`;
      } else if (
        fromCell.colIndex === toCell.colIndex &&
        ((fromCell.rowIndex === 0 && toCell.rowIndex === 1) ||
          (fromCell.rowIndex === 1 && toCell.rowIndex === 0))
      ) {
        slotKey = `stack:${fromCell.colIndex}`;
      } else if (
        fromCell.rowIndex === 2 &&
        toCell.rowIndex === 2 &&
        colSpan >= 1 &&
        colSpan <= 2
      ) {
        const minC = Math.min(fromCell.colIndex, toCell.colIndex);
        const maxC = Math.max(fromCell.colIndex, toCell.colIndex);
        slotKey = `oob:${minC}-${maxC}`;
      }
    }

    const score =
      (primaryBus.plane === 'in-band-data' ? 100 : 0) +
      (toCell.colIndex > fromCell.colIndex ? 25 : 0) +
      sorted.length * 5;

    if (slotKey) {
      const prev = bestPrimaryTrunkKeyBySlot.get(slotKey);
      if (!prev || score > prev.score) {
        bestPrimaryTrunkKeyBySlot.set(slotKey, { key, score });
      }
    }

    tempConns.push({
      key,
      fromCell,
      toCell,
      fromNodeId: grp.fromNodeId,
      toNodeId: grp.toNodeId,
      buses: sorted,
      primaryBus,
      isSpecGovernance,
      isFlowActive: sorted.some((b) => flowActiveLinks.has(b.id)),
      isBypassed: sorted.every((b) => bypassedBuses.has(b.id)),
      slotKey,
      score,
    });
  }

  const winningTrunkKeys = new Set<string>(
    Array.from(bestPrimaryTrunkKeyBySlot.values()).map((v) => v.key),
  );
  // If oob:0-1 and oob:1-2 both exist, suppress redundant skip trunk oob:0-2 at rest
  if (
    bestPrimaryTrunkKeyBySlot.has('oob:0-1') &&
    bestPrimaryTrunkKeyBySlot.has('oob:1-2') &&
    bestPrimaryTrunkKeyBySlot.has('oob:0-2')
  ) {
    winningTrunkKeys.delete(bestPrimaryTrunkKeyBySlot.get('oob:0-2')!.key);
  }

  for (const tc of tempConns) {
    const fam = resolveWireStyleFamily(tc.primaryBus);
    const isOob =
      tc.primaryBus.plane === 'oob-management' ||
      tc.primaryBus.plane === 'security-crypto';
    const isCtrl = tc.primaryBus.plane === 'control-admin';

    connections.push({
      id: tc.key,
      fromCellId: tc.fromCell.id,
      toCellId: tc.toCell.id,
      fromColIndex: tc.fromCell.colIndex,
      toColIndex: tc.toCell.colIndex,
      fromRowIndex: tc.fromCell.rowIndex,
      toRowIndex: tc.toCell.rowIndex,
      fromNodeId: tc.fromNodeId,
      toNodeId: tc.toNodeId,
      primaryBus: tc.primaryBus,
      buses: tc.buses,
      label: formatPipelineConnectionLabel(tc.primaryBus, tc.buses.length),
      wireFamily: fam.id,
      color: fam.color,
      isDashed: isCtrl && !isOob,
      isDotted: isOob || tc.isSpecGovernance,
      isFlowActive: tc.isFlowActive,
      isBypassed: tc.isBypassed,
      isSpecGovernance: tc.isSpecGovernance,
      isPrimaryTrunk: winningTrunkKeys.has(tc.key),
      count: tc.buses.length,
    });
  }

  const activeBlockCount =
    cells.reduce(
      (sum, c) => sum + c.allNodes.filter((n) => !n.isBypassed).length,
      0,
    ) + (nandArray ? nandArray.tiers.filter((t) => !t.isBypassed).length : 0);

  return {
    columns,
    rows: ROW_METAS,
    cells,
    cellsById,
    nandArray,
    connections,
    nodeToCellId,
    entityToVisibleNodeId,
    entityToColKey,
    activeBlockCount,
    activeBusCount: keptBuses.filter((b) => !bypassedBuses.has(b.id)).length,
  };
}
