import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkExtendedEdge, ElkNode, ElkPoint } from 'elkjs/lib/elk-api';
import {
  computeFloatingPlaneLiftY,
  extrudeLeftFace,
  extrudeRightFace,
  extrudeTopFace,
  formatBusInterconnectBadge,
  getMacroNodeCalloutAnchorIso,
  pointsToSvgPath,
  resolveBusMedium,
  resolveWireStyleFamily,
  toIso,
  type CadViewPresetKind,
  type IsoPoint,
  type Rect2D,
} from '../components/iso/isoMath';
import type {
  ArchitecturalLayerKind,
  BusLink,
  Entity,
  InterconnectMedium,
  PlaneId,
} from '../schema/atlas';

/**
 * 3-Tier Semantic Layout Modes:
 *  - `macro` (`L1 · System`): Top-level architectural domains rendered as large 3D Hero
 *    Hardware Assembly Blocks (`268×184`, `z=28`) across structured `layoutTier` columns
 *    with generous `130px` orthogonal interconnect highways. Default at Root (`zoomEntityId === null`).
 *  - `overview` (`L2 · Subsystems`): Functional subsystem blocks. At Root, expands all top-level
 *    domains into 3D zones containing their direct/unwrapped subsystem blocks. When drilled into
 *    a Depth-1 domain, wraps the domain in `IsoDrilledChassis` and renders its major subsystems
 *    as spacious `215×138` 3D cutaway blocks without exploding grandchildren prematurely.
 *  - `detailed` (`L3 · Silicon`): Deep hierarchical layout expanding nested sub-zones, queues,
 *    registers, and leaf silicon engines in place. Default when drilled into Depth-2+ subsystems.
 *  - `auto`: `macro` (`L1`) at Root, `overview` (`L2`) at Depth-1 domains, `detailed` (`L3`) at Depth-2+.
 */
export type IsoLayoutMode = 'auto' | 'macro' | 'overview' | 'detailed';
export type ResolvedIsoLayoutMode = 'macro' | 'overview' | 'detailed';

export interface ComputeIsoLayoutInput {
  entities: Entity[];
  buses: BusLink[];
  zoomEntityId: string | null;
  activePlanes: PlaneId[];
  maxDepth?: number;
  mode?: IsoLayoutMode;
  /** Render layered tier boards as Z-stacked isometric floors (true in Isometric/Side-Stack, false in Top-Down PCB). */
  stackedTierFloors?: boolean;
  /** Extra ELK options merged into the root graph (advanced tuning). */
  elkOptions?: Record<string, string>;
}

export interface IsoPreviewChild {
  id: string;
  label: string;
  color: string;
  childCount: number;
  layerKind?: ArchitecturalLayerKind;
  elevationTier?: 0 | 1 | 2;
  visualArchetype?: string;
}

export interface IsoAnchorTarget {
  entityId: string;
  centerIso: IsoPoint;
}

export type StackBandKind =
  | 'application'
  | 'virtualization'
  | 'kernel'
  | 'hardware'
  | 'protocol'
  | 'logical'
  | 'compliance';

/**
 * Domain-agnostic classifier mapping a container entity onto a layered stack band family
 * and top-to-bottom stack rank strictly from schema metadata (ZERO hardcoded entity IDs).
 */
export function resolveStackBandKind(
  entity: Pick<
    Entity,
    | 'layerKind'
    | 'elevationTier'
    | 'category'
    | 'iconType'
    | 'visualArchetype'
    | 'name'
    | 'shortLabel'
  >,
): { kind: StackBandKind; rank: number } {
  const iconNorm = (entity.iconType ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  const catNorm = (entity.category ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  const tokens = [
    catNorm,
    iconNorm,
    (entity.visualArchetype ?? '').trim().toLowerCase(),
    (entity.shortLabel ?? '').trim().toLowerCase(),
    (entity.name ?? '').trim().toLowerCase(),
  ]
    .filter(Boolean)
    .join(' ');

  if (entity.layerKind === 'physical-chassis' || entity.layerKind === 'physical-interconnect') {
    return { kind: 'hardware', rank: 30 };
  }
  if (entity.layerKind === 'compliance-plane') {
    return { kind: 'compliance', rank: 2 };
  }
  if (entity.layerKind === 'protocol-plane') {
    return { kind: 'protocol', rank: 22 };
  }
  if (entity.layerKind === 'logical-plane') {
    return { kind: 'logical', rank: 24 };
  }

  if (
    iconNorm === 'hypervisor' ||
    iconNorm === 'vm' ||
    iconNorm === 'container' ||
    /\b(virtualization|virtualization-tier|tenancy|tenant|hypervisor|vmm|guest-vm|virtual-machine|container|mxgpu|vgpu)\b/.test(
      tokens,
    )
  ) {
    return { kind: 'virtualization', rank: 10 };
  }
  if (
    iconNorm === 'kernel' ||
    catNorm === 'kernel-tier' ||
    catNorm === 'kernel-subsystem' ||
    catNorm === 'kernel-driver' ||
    /\b(kernel|os-kernel|syscall|ring-?0|privileged)\b/.test(tokens)
  ) {
    return { kind: 'kernel', rank: 20 };
  }
  if (
    iconNorm === 'app' ||
    catNorm === 'software-tier' ||
    /\b(app|application|user-?space|runtime|workload|framework|terminal)\b/.test(tokens)
  ) {
    return { kind: 'application', rank: 0 };
  }
  if (catNorm === 'hardware-tier' || /\b(hardware|silicon|physical)\b/.test(tokens)) {
    return { kind: 'hardware', rank: 30 };
  }

  if (entity.layerKind === 'software-plane' || (entity.elevationTier ?? 0) >= 1) {
    return { kind: 'application', rank: (entity.elevationTier ?? 1) >= 2 ? 4 : 14 };
  }
  return { kind: 'hardware', rank: 30 };
}

export interface IsoLayoutNode {
  entity: Entity;
  kind: 'zone' | 'block';
  depth: number;
  rect: Rect2D;
  isometricDepth: number;
  hasVisibleChildren: boolean;
  totalDescendantCount: number;
  /** Number of direct children in the full dataset (independent of visibility). */
  directChildCount: number;
  /** Number of links whose endpoints both fall inside this node's subtree but are not drawn separately. */
  internalLinkCount: number;
  /** True when this node hides deeper levels (drill-down reveals more). */
  isCollapsed: boolean;
  /** Visible ancestor node id (zone that contains this node), or null at the top. */
  visibleParentId: string | null;
  /** Immediate children summary so every colored block visibly displays what lives inside it. */
  previewChildren: IsoPreviewChild[];
  /** True when this block is a top-level L1 Hero Hardware Assembly (`macro` mode). */
  isMacroAssembly?: boolean;
  /** True when this zone is a top-level Root overview domain slab. */
  isOverviewZone?: boolean;
  /** True when this zone is a full-width horizontal stack band inside a drilled layered tier board. */
  isStackBand?: boolean;
  /** True when this node (band or child block) sits on a Z-stacked isometric floor deck. */
  isStackedFloor?: boolean;
  /** 0-based top-to-bottom stack index when `isStackBand` is true. */
  stackBandIndex?: number;
  /** 0-based bottom-to-top floor elevation index (0 = Physical HW base, 1 = Kernel, 2 = Virt, 3 = App). */
  stackFloorLevel?: number;
  /** Uniform 2D floor depth used for dynamic vertical floor separation. */
  stackFloorHeight?: number;
  /** Total number of stacked floors on the current board. */
  stackFloorCount?: number;
  /** Semantic architectural band family when `isStackBand` is true. */
  stackBandKind?: StackBandKind;
  /** Optional intermediate single-child wrapper labels auto-unwrapped into this zone in overview mode. */
  unwrappedWrappers?: string[];
  /** Architectural vertical Z-Stack tier: 0 = physical ground floor, 1 = SW/protocol/logical, 2 = compliance/canopy. */
  elevationTier: 0 | 1 | 2;
  /** Optional domain-agnostic architectural layer classification from Entity.layerKind. */
  layerKind?: ArchitecturalLayerKind;
  /** True when this L1 macro assembly renders as a floating translucent glass plane above physical hardware. */
  isFloatingGlassPlane: boolean;
  /** Ground-floor Z=0 isometric centers of physicalAnchorIds this floating glass plane hovers over. */
  anchorTargets: IsoAnchorTarget[];
  /** Base vertical screen lift in pixels (before explodeFactor boost; 0 for tier-0 physical hardware). */
  floatingLiftPx: number;
  isoTopFace: IsoPoint[];
  isoLeftFace: IsoPoint[];
  isoRightFace: IsoPoint[];
  topPath: string;
  leftPath: string;
  rightPath: string;
  centerIso: IsoPoint;
  headerAnchorIso: IsoPoint;
  painterOrder: number;
}

export interface IsoLayoutEdge {
  /** Stable id of the (possibly aggregated) drawn edge. */
  id: string;
  /** Representative bus (first in `buses`). Kept for backwards compatibility. */
  bus: BusLink;
  /** All buses folded into this drawn edge (sorted: dominant plane first, then label). */
  buses: BusLink[];
  busIds: string[];
  count: number;
  dominantPlane: PlaneId;
  planeCounts: Partial<Record<PlaneId, number>>;
  /** True when the folded buses run in both directions between the two nodes. */
  bidirectional: boolean;
  /** Rich interconnect type + bandwidth/width badge text (never generic plane label). */
  interconnectBadge: string;
  /** Physical/logical medium of the primary bus for multi-rail trace styling. */
  medium: InterconnectMedium;
  sourceVisibleId: string;
  targetVisibleId: string;
  /** Every visible node (and visible ancestor) touched by at least one folded bus. */
  endpointNodeIds: string[];
  points2D: IsoPoint[];
  pointsIso: IsoPoint[];
  svgPath: string;
  labelAnchorIso: IsoPoint;
  /** True inside dense drilled views when every anchor along a short trace overlaps a block or zone pill (shown on hover/active/selected). */
  labelHiddenByCollision?: boolean;
  /** True when either visible endpoint is a floating glass plane (false for ground-floor physical wires). */
  isCrossPlaneLink?: boolean;
  sourceIsFloating?: boolean;
  targetIsFloating?: boolean;
  sourceElevationTier?: 0 | 1 | 2;
  targetElevationTier?: 0 | 1 | 2;
  sourceFloatingLiftPx?: number;
  targetFloatingLiftPx?: number;
  /** Layered-tier wire de-clutter & stacked-floor vertical riser metadata. */
  isLayeredBoardEdge?: boolean;
  isIntraBandEdge?: boolean;
  isTierTrunk?: boolean;
  wireFamilyId?: string;
  sourceBandIndex?: number;
  targetBandIndex?: number;
  sourceFloorLevel?: number;
  targetFloorLevel?: number;
  stackFloorHeight?: number;
  /** Per-waypoint floor level tags for dynamic Z-stacked vertical risers driven by explodeFactor. */
  floorRiserWaypoints?: Array<{ pt: IsoPoint; floorLevel: number }>;
  /** True when a stacked-floor trunk runs on the exterior bypass shaft across >= 2 floors. */
  isExteriorRiser?: boolean;
  /** Optional vertical stagger offset for parallel exterior trunk labels to avoid collisions. */
  trunkLabelOffsetY?: number;
}

export interface IsoBoundaryPort {
  id: string;
  side: 'left' | 'right';
  /** External peer entity (or consolidated destination domain) outside the zoomed entity's subtree. */
  externalEntity: Entity;
  /** Top-level/parent context label for the external entity (if nested). */
  externalZoneLabel?: string;
  /** Internal visible node id inside the zoomed chassis connected to this port (or null if chassis-level). */
  internalVisibleId: string | null;
  /** True when multiple external peers in the same destination domain were consolidated into one port group. */
  isConsolidatedDomainPort?: boolean;
  /** Floor level this port docks onto when rendered in Stacked Isometric Floor mode. */
  internalFloorLevel?: number;
  stackFloorHeight?: number;
  /** Maps individual bus id -> specific internal visible node id for exact active-flow routing. */
  busTargetsByBusId?: Record<string, string>;
  bus: BusLink;
  buses: BusLink[];
  busIds: string[];
  count: number;
  dominantPlane: PlaneId;
  bidirectional: boolean;
  interconnectBadge: string;
  medium: InterconnectMedium;
  /** 2D coordinate on the chassis border rim. */
  port2D: IsoPoint;
  /** Projected isometric coordinate of the port pad on the chassis rim. */
  portIso: IsoPoint;
  /** Orthogonal 2D & isometric trace from the border port directly to the internal child block. */
  points2D: IsoPoint[];
  pointsIso: IsoPoint[];
  svgPath: string;
}

export interface IsoDrilledChassisLayout {
  entity: Entity;
  rect: Rect2D;
  extrudeDepth: number;
  isoTopFace: IsoPoint[];
  isoLeftFace: IsoPoint[];
  isoRightFace: IsoPoint[];
  innerFloorFace: IsoPoint[];
  topPath: string;
  leftPath: string;
  rightPath: string;
  innerFloorPath: string;
  nameplateIso: IsoPoint;
  boundaryPorts: IsoBoundaryPort[];
  /** True when the drilled chassis wraps a Z-stacked isometric floor tower (no flat giant backdrop slab). */
  isStackedFloorChassis?: boolean;
  stackFloorCount?: number;
  stackFloorHeight?: number;
}

export interface IsoLayoutBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface IsoLayoutResult {
  mode: ResolvedIsoLayoutMode;
  zones: IsoLayoutNode[];
  blocks: IsoLayoutNode[];
  nodesById: Record<string, IsoLayoutNode>;
  edges: IsoLayoutEdge[];
  /** Aggregated inter-tier trunk wires (one per tier-pair x wire-family) for layered tier boards. */
  tierTrunks?: IsoLayoutEdge[];
  /** True when this view is a drilled layered architectural tier board. */
  isLayeredTierBoard?: boolean;
  /** True when layered tiers are rendered as Z-stacked isometric floors (false in Top-Down PCB). */
  isStackedFloorLayout?: boolean;
  /** Four 2D corner points of the stacked floor footprint for subtle vertical corner guide rails. */
  floorGuideCorners?: IsoPoint[];
  stackFloorCount?: number;
  stackFloorHeight?: number;
  /** Outer 3D colored Cloudcraft chassis & external boundary ports when drilled in (`zoomEntityId !== null`). */
  chassis: IsoDrilledChassisLayout | null;
  /** bus id -> drawn edge id (only for buses that are drawn). */
  busToEdgeId: Record<string, string>;
  descendantToVisibleMap: Record<string, string>;
  bounds: IsoLayoutBounds;
}

/* ------------------------------------------------------------------------- */
/* Sizing & Spacing Constants                                                */
/* ------------------------------------------------------------------------- */

const BLOCK_WIDTH = 160;
const BLOCK_HEIGHT = 92;
const CUTAWAY_BLOCK_WIDTH = 202;
const CUTAWAY_BLOCK_HEIGHT = 130;
const BLOCK_EXTRUDE_DEPTH = 20;
const CHASSIS_EXTRUDE_DEPTH = 24;
const EDGE_ELEVATION_Z = 8;

// L1 Macro Hero Hardware Assembly dimensions & crisp copper-trace highway corridors
const MACRO_BLOCK_WIDTH = 256;
const MACRO_BLOCK_HEIGHT = 176;
const MACRO_BLOCK_EXTRUDE_DEPTH = 28;
const MACRO_TIER_CORRIDOR_X = 112;
const MACRO_TIER_GAP_Y = 52;
const MACRO_MGMT_RAIL_CORRIDOR_Y = 94;

// L1 Physical-First Multi-Plane Z-Stack proportions (100% derived from layerKind/elevationTier/topology)
const ZSTACK_PRIMARY_CHASSIS_W = 290;
const ZSTACK_PRIMARY_CHASSIS_H = 205;
const ZSTACK_SECONDARY_CHASSIS_W = 250;
const ZSTACK_SECONDARY_CHASSIS_H = 180;
const ZSTACK_DIRECT_CHASSIS_W = 225;
const ZSTACK_DIRECT_CHASSIS_H = 165;
const ZSTACK_INTERCONNECT_W = 185;
const ZSTACK_INTERCONNECT_H = 140;
const ZSTACK_GLASS_W = 225;
const ZSTACK_GLASS_H = 135;
const ZSTACK_GLASS_EXTRUDE_DEPTH = 4;
const ZSTACK_PCB_SURFACE_Z = 12;
const ZSTACK_LIFT_TIER1_SINGLE_PX = 82;
const ZSTACK_LIFT_TIER1_BRIDGE_PX = 94;
const ZSTACK_LIFT_TIER2_SINGLE_PX = 166;
const ZSTACK_LIFT_TIER2_DUAL_PX = 148;
const ZSTACK_DEFAULT_EXPLODE = 0.35;

const PHYSICAL_WIRE_MEDIUMS = new Set<InterconnectMedium>([
  'serdes-lanes',
  'sideband-oob',
  'die-interposer',
  'memory-bus',
  'flash-channel',
]);

// L2 Drilled Subsystem Cutaway Block dimensions
const L2_CUTAWAY_BLOCK_WIDTH = 215;
const L2_CUTAWAY_BLOCK_HEIGHT = 138;
const L2_LEAF_BLOCK_WIDTH = 182;
const L2_LEAF_BLOCK_HEIGHT = 104;

// Drilled Layered Tier Band Stack dimensions (Top-Down PCB horizontal bands)
// Column pitch = 180 + 56 = 236u guarantees wide open gutters so top-down callout pills NEVER collide horizontally!
const BAND_BLOCK_W = 180;
const BAND_BLOCK_H = 94;
const BAND_INNER_GAP_X = 56;
const BAND_INNER_GAP_Y = 54;
const BAND_PAD_TOP = 64;
const BAND_PAD_BOTTOM = 24;
const BAND_PAD_SIDE = 34;
const BAND_STACK_GAP_Y = 64;

// Drilled Layered Tier Z-Stacked Isometric Floor dimensions (Physical HW Z=0 -> Kernel -> Virt -> App)
// Left-aligned dx=178, dy=106 grid guarantees >=48px isoY clearance between every pair of callout pills!
const STACK_FLOOR_BLOCK_W = 152;
const STACK_FLOOR_BLOCK_H_2ROW = 68;
const STACK_FLOOR_BLOCK_H_1ROW = 78;
const STACK_FLOOR_GAP_X = 40;
const STACK_FLOOR_GAP_Y = 34;
const STACK_FLOOR_PAD_SIDE = 18;
const STACK_FLOOR_PAD_TOP = 10;
const STACK_FLOOR_PAD_BOTTOM = 10;
const STACK_FLOOR_H_DEFAULT =
  STACK_FLOOR_PAD_TOP +
  STACK_FLOOR_BLOCK_H_2ROW * 2 +
  STACK_FLOOR_GAP_Y +
  STACK_FLOOR_PAD_BOTTOM;

/**
 * Pure vertical screen-space lift (negative = upward) for a Z-stacked isometric tier floor.
 * Driven smoothly by the CAD Studio Z-Stack Explode slider with guaranteed zero cross-floor pill overlap.
 */
export function computeStackFloorLiftY(
  floorLevel: number | undefined,
  floorHeight: number | undefined,
  explodeFactor: number,
  preset: CadViewPresetKind = 'isometric',
): number {
  if (preset === 'top-down' || !floorLevel || floorLevel <= 0) return 0;
  const h = floorHeight ?? STACK_FLOOR_H_DEFAULT;
  const safeExplode = Math.max(0, Math.min(1, explodeFactor));
  // Generous open-sky gallery height between adjacent isometric floors so Row 1 upper pills
  // (e.g. Bare Metal Tenant) NEVER touch Row 0 lower pills (e.g. IRQ & Posted MSI-X):
  // explode=0 -> +72px, default 0.35 -> +102px, explode=1.0 -> +158px
  const galleryGap = 72 + safeExplode * 86;
  const presetMult = preset === 'side-stack' ? 1.14 : 1;
  return -floorLevel * (h + galleryGap) * presetMult;
}

// Root L2 Board overview tile dimensions & PCB mounting clearances
const OVERVIEW_TILE_W = 136;
const OVERVIEW_TILE_H = 84;
const OVERVIEW_CUTAWAY_TILE_H = 104;
const OVERVIEW_DENSE_TILE_W = 114;
const OVERVIEW_DENSE_TILE_H = 72;
const OVERVIEW_DENSE_CUTAWAY_H = 88;
const OVERVIEW_TILE_GAP = 16;
const OVERVIEW_ZONE_PAD_TOP = 72;
const OVERVIEW_ZONE_PAD_SIDE = 18;
const OVERVIEW_ZONE_PAD_BOTTOM = 18;
const OVERVIEW_EMPTY_ZONE_WIDTH = 184;
const OVERVIEW_EMPTY_ZONE_HEIGHT = 108;

// Root tiered board corridors (wide open streets between all 8 domain zones while keeping Root fit >= 42%)
const TIER_CORRIDOR_X = 124;
const TIER_ZONE_GAP_Y = 70;
const MGMT_RAIL_CORRIDOR_Y = 108;

const ZONE_PADDING_BY_DEPTH = (depth: number) => ({
  top: depth === 1 ? 68 : 54,
  side: depth === 1 ? 28 : 22,
});

const ZONE_PADDING_STR = (depth: number): string => {
  const { top, side } = ZONE_PADDING_BY_DEPTH(depth);
  return `[top=${top},left=${side},bottom=${side},right=${side}]`;
};

const BASE_ELK_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
  'elk.spacing.nodeNode': '42',
  'elk.spacing.edgeNode': '28',
  'elk.spacing.edgeEdge': '18',
  'elk.layered.spacing.nodeNodeBetweenLayers': '64',
  'elk.layered.spacing.edgeNodeBetweenLayers': '30',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '18',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
  'elk.contentAlignment': 'H_CENTER V_CENTER',
};

const PLANE_ORDER: PlaneId[] = [
  'in-band-data',
  'control-admin',
  'oob-management',
  'security-crypto',
  'mutation-fault',
];

const elkInstance = new ELK();

/* ------------------------------------------------------------------------- */
/* Hierarchy & Grid Helpers                                                  */
/* ------------------------------------------------------------------------- */

function countDescendants(
  entityId: string,
  childrenByParent: Map<string | null, Entity[]>,
  memo: Map<string, number>,
  visiting: Set<string>,
): number {
  const cached = memo.get(entityId);
  if (cached !== undefined) return cached;
  if (visiting.has(entityId)) return 0;
  visiting.add(entityId);
  const direct = childrenByParent.get(entityId) ?? [];
  let total = direct.length;
  for (const child of direct) {
    total += countDescendants(child.id, childrenByParent, memo, visiting);
  }
  visiting.delete(entityId);
  memo.set(entityId, total);
  return total;
}

function collectSubtreeIds(
  rootId: string,
  childrenByParent: Map<string | null, Entity[]>,
): Set<string> {
  const set = new Set<string>();
  const queue = [rootId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (set.has(cur)) continue;
    set.add(cur);
    for (const child of childrenByParent.get(cur) ?? []) {
      queue.push(child.id);
    }
  }
  return set;
}

export function getEntityHierarchyDepth(
  entityId: string | null,
  entityById: Map<string, Entity>,
): number {
  if (entityId === null) return 0;
  let depth = 0;
  let cur: string | null = entityId;
  const seen = new Set<string>();
  while (cur !== null && !seen.has(cur)) {
    const ent = entityById.get(cur);
    if (!ent) break;
    seen.add(cur);
    depth += 1;
    cur = ent.parentId;
  }
  return depth;
}

export function resolveEffectiveLayoutMode(
  requestedMode: IsoLayoutMode,
  zoomEntityId: string | null,
  entitiesOrMap: Entity[] | Map<string, Entity>,
): ResolvedIsoLayoutMode {
  if (requestedMode !== 'auto') {
    return requestedMode;
  }
  if (zoomEntityId === null) {
    return 'macro';
  }
  const entityById =
    entitiesOrMap instanceof Map
      ? entitiesOrMap
      : new Map(entitiesOrMap.map((e) => [e.id, e]));
  const zoomDepth = getEntityHierarchyDepth(zoomEntityId, entityById);
  if (zoomDepth <= 1) {
    return 'overview';
  }
  return 'detailed';
}

/**
 * Inside `zoomEntityId`, expand depth 2 by default (revealing direct children + grandchildren).
 * When `zoomEntityId` has only 1 wrapper child (e.g. a single controller or domain wrapper),
 * unwrap extra single-child hops so drilling in always reveals 2 real architectural levels.
 * At Root (`zoomEntityId === null`) in `detailed` (`L3`) mode, expand depth 3 so nested
 * sub-zones and leaf engines expand in place.
 */
function chooseEffectiveMaxDepth(
  rootIds: string[],
  childrenByParent: Map<string | null, Entity[]>,
  zoomEntityId: string | null,
  explicitMaxDepth?: number,
): number {
  if (explicitMaxDepth !== undefined && explicitMaxDepth >= 1) {
    return explicitMaxDepth;
  }
  if (zoomEntityId === null) {
    return 3;
  }

  let depth = 2;
  let cursorIds = rootIds;
  while (cursorIds.length === 1 && depth < 4) {
    const nextKids = childrenByParent.get(cursorIds[0]) ?? [];
    if (nextKids.length === 0) break;
    depth += 1;
    cursorIds = nextKids.map((k) => k.id);
  }
  return depth;
}

/**
 * Choose a balanced 2–4 column count targeting ~16:10 (1.45–1.65) architectural aspect ratio.
 * Never produces a skinny 1×N column when count >= 2.
 */
function chooseBalancedGridCols(
  items: Array<{ width: number; height: number }>,
  minCols = 2,
  maxCols = 4,
  targetAspect = 1.52,
): number {
  const n = items.length;
  if (n <= 1) return 1;
  if (n === 2) return 2;

  const avgW = items.reduce((acc, it) => acc + it.width, 0) / n;
  const avgH = items.reduce((acc, it) => acc + it.height, 0) / n;
  const lo = Math.min(n, minCols);
  const hi = Math.min(n, maxCols);

  let bestCols = lo;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let cols = lo; cols <= hi; cols++) {
    const rows = Math.ceil(n / cols);
    const estW = cols * avgW + (cols - 1) * 32;
    const estH = rows * avgH + (rows - 1) * 28;
    const aspect = estW / Math.max(1, estH);
    const ratioPenalty = Math.abs(Math.log(aspect / targetAspect));
    // Slight preference against sparse trailing row
    const emptySlots = cols * rows - n;
    const score = ratioPenalty + emptySlots * 0.04;
    if (score < bestScore) {
      bestScore = score;
      bestCols = cols;
    }
  }
  return bestCols;
}

function overviewGridCols(count: number): { cols: number; rows: number } {
  if (count <= 0) return { cols: 0, rows: 0 };
  if (count === 1) return { cols: 1, rows: 1 };
  // Keep overview zones 2 cols for <= 6 tiles, 3 cols for 7+ tiles so tier columns stay sleek
  const cols = count <= 6 ? 2 : 3;
  return { cols, rows: Math.ceil(count / cols) };
}

function planeRank(plane: PlaneId): number {
  const idx = PLANE_ORDER.indexOf(plane);
  return idx === -1 ? PLANE_ORDER.length : idx;
}

/* ------------------------------------------------------------------------- */
/* Longest-Segment Collision-Avoided Edge Pill Placement                     */
/* ------------------------------------------------------------------------- */

interface LabelBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function makeLabelBox(
  center: IsoPoint,
  labelText: string,
  extraCountPill = false,
  pillScale = 1.45,
): LabelBox {
  const textW = Math.min(144, Math.max(40, labelText.length * 5.2 + 16));
  const countW = extraCountPill ? 24 : 0;
  const halfW = ((textW + countW) * 0.5 + 5) * pillScale;
  const halfH = 10.5 * pillScale;
  return {
    minX: center.x - halfW,
    minY: center.y - halfH,
    maxX: center.x + halfW,
    maxY: center.y + halfH,
  };
}

function boxOverlapArea(a: LabelBox, b: LabelBox): number {
  const ix = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
  if (ix <= 0) return 0;
  const iy = Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
  return ix * iy;
}

interface PolySegment {
  p0: IsoPoint;
  p1: IsoPoint;
  len: number;
  normal: IsoPoint;
}

function extractSortedSegments(points: IsoPoint[]): PolySegment[] {
  const segs: PolySegment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      segs.push({
        p0,
        p1,
        len,
        normal: { x: -dy / len, y: dx / len },
      });
    }
  }
  segs.sort((a, b) => b.len - a.len);
  return segs;
}

function chooseCollisionAvoidedLabelAnchor(
  pointsIso: IsoPoint[],
  labelText: string,
  hasCountPill: boolean,
  placedBoxes: LabelBox[],
  blockBoxes: LabelBox[],
  zoneInteriorBoxes: LabelBox[],
  pillScale = 1.45,
  hideOnHardCollision = false,
  onlyPillCollisionsAreHard = false,
): { anchor: IsoPoint; hasHardCollision: boolean } {
  if (pointsIso.length === 0) return { anchor: { x: 0, y: 0 }, hasHardCollision: false };
  if (pointsIso.length === 1) return { anchor: pointsIso[0], hasHardCollision: false };

  const sortedSegs = extractSortedSegments(pointsIso);
  if (sortedSegs.length === 0) return { anchor: pointsIso[0], hasHardCollision: false };

  const candidateSegs = sortedSegs.slice(0, 5);
  const tCandidates = [0.5, 0.36, 0.64, 0.22, 0.78, 0.14, 0.86];
  const offsetSteps = [0, -18, 18, -34, 34, -52, 52];

  let bestAnchor: IsoPoint = {
    x: (sortedSegs[0].p0.x + sortedSegs[0].p1.x) * 0.5,
    y: (sortedSegs[0].p0.y + sortedSegs[0].p1.y) * 0.5,
  };
  let bestScore = Number.POSITIVE_INFINITY;
  let bestHardOverlap = Number.POSITIVE_INFINITY;

  for (let si = 0; si < candidateSegs.length; si++) {
    const seg = candidateSegs[si];
    for (let ti = 0; ti < tCandidates.length; ti++) {
      const t = tCandidates[ti];
      const basePt: IsoPoint = {
        x: seg.p0.x + (seg.p1.x - seg.p0.x) * t,
        y: seg.p0.y + (seg.p1.y - seg.p0.y) * t,
      };
      for (let oi = 0; oi < offsetSteps.length; oi++) {
        const offset = offsetSteps[oi];
        const candidate: IsoPoint = {
          x: basePt.x + seg.normal.x * offset * 0.65,
          y: basePt.y + seg.normal.y * offset * 0.65 + offset * 0.4,
        };
        const box = makeLabelBox(candidate, labelText, hasCountPill, pillScale);

        let penalty = si * 24 + ti * 8 + Math.abs(offset) * 0.5;
        let hardOverlap = 0;
        for (const placed of placedBoxes) {
          const overlap = boxOverlapArea(box, placed);
          if (overlap > 0) {
            penalty += 9500 + overlap * 6;
            hardOverlap += overlap;
          }
          // In Z-Stack macro mode, also check Top-Down orthographic projection clearance
          // (`tx = 0.57735*x + y, ty = -0.57735*x + y`) so pills never collide when switching presets!
          if (onlyPillCollisionsAreHard) {
            const pCx = (placed.minX + placed.maxX) * 0.5;
            const pCy = (placed.minY + placed.maxY) * 0.5;
            const pHalfW = (placed.maxX - placed.minX) * 0.5 + 14;
            const pHalfH = (placed.maxY - placed.minY) * 0.5 + 10;
            const bHalfW = (box.maxX - box.minX) * 0.5 + 10;
            const bHalfH = (box.maxY - box.minY) * 0.5 + 8;
            const cTx = 0.57735 * candidate.x + candidate.y;
            const cTy = -0.57735 * candidate.x + candidate.y;
            const pTx = 0.57735 * pCx + pCy;
            const pTy = -0.57735 * pCx + pCy;
            const tdOx = Math.min(cTx + bHalfW, pTx + pHalfW) - Math.max(cTx - bHalfW, pTx - pHalfW);
            const tdOy = Math.min(cTy + bHalfH, pTy + pHalfH) - Math.max(cTy - bHalfH, pTy - pHalfH);
            if (tdOx > 0 && tdOy > 0) {
              penalty += 4800 + tdOx * tdOy * 3;
            }
          }
        }
        for (const blockBox of blockBoxes) {
          const overlap = boxOverlapArea(box, blockBox);
          if (overlap > 0) {
            penalty += (onlyPillCollisionsAreHard ? 420 : 3800) + overlap * (onlyPillCollisionsAreHard ? 0.6 : 3.2);
            if (!onlyPillCollisionsAreHard) {
              hardOverlap += overlap;
            }
          }
        }
        for (const zBox of zoneInteriorBoxes) {
          const overlap = boxOverlapArea(box, zBox);
          if (overlap > 0) {
            penalty += 1500 + overlap * 1.4;
          }
        }

        if (penalty < bestScore) {
          bestScore = penalty;
          bestAnchor = candidate;
          bestHardOverlap = hardOverlap;
        }
        if (penalty === 0) {
          placedBoxes.push(box);
          return { anchor: candidate, hasHardCollision: false };
        }
      }
    }
  }

  const hasHardCollision = bestHardOverlap > 18;
  if (!(hideOnHardCollision && hasHardCollision)) {
    placedBoxes.push(makeLabelBox(bestAnchor, labelText, hasCountPill, pillScale));
  }
  return { anchor: bestAnchor, hasHardCollision };
}

/* ------------------------------------------------------------------------- */
/* Root Structured Tiered Board & Orthogonal Corridor Highway Router         */
/* ------------------------------------------------------------------------- */

function inferRootLayoutTiers(
  topEntities: Entity[],
  edges: Array<{ source: string; target: string; dominantPlane: PlaneId }>,
): Map<string, { tier: number; isMgmtRail: boolean }> {
  const result = new Map<string, { tier: number; isMgmtRail: boolean }>();
  const unresolved: Entity[] = [];

  for (const ent of topEntities) {
    if (typeof ent.layoutTier === 'number') {
      result.set(ent.id, {
        tier: ent.layoutTier,
        isMgmtRail: ent.layoutTier >= 4,
      });
    } else if (
      ent.planeTags.length > 0 &&
      ent.planeTags.every((p) => p === 'oob-management' || p === 'security-crypto')
    ) {
      result.set(ent.id, { tier: 4, isMgmtRail: true });
    } else {
      unresolved.push(ent);
    }
  }

  if (unresolved.length === 0) {
    return result;
  }

  // Topological fallback for any top-level entities lacking explicit `layoutTier`
  const unresolvedIds = new Set(unresolved.map((e) => e.id));
  const outAdj = new Map<string, Set<string>>();
  const inDeg = new Map<string, number>();
  for (const e of unresolved) {
    outAdj.set(e.id, new Set());
    inDeg.set(e.id, 0);
  }

  for (const edge of edges) {
    if (edge.dominantPlane === 'oob-management') continue;
    if (!unresolvedIds.has(edge.source) || !unresolvedIds.has(edge.target)) continue;
    if (edge.source === edge.target) continue;
    const targets = outAdj.get(edge.source)!;
    if (!targets.has(edge.target)) {
      targets.add(edge.target);
      inDeg.set(edge.target, (inDeg.get(edge.target) ?? 0) + 1);
    }
  }

  // Longest-path DAG layering (cycle-safe BFS rank clamped to 0..3)
  const rank = new Map<string, number>();
  const queue: string[] = [];
  for (const e of unresolved) {
    if ((inDeg.get(e.id) ?? 0) === 0) {
      rank.set(e.id, 0);
      queue.push(e.id);
    }
  }
  if (queue.length === 0 && unresolved.length > 0) {
    // Cycle tie-break: pick node with highest out-degree
    const seed = [...unresolved].sort(
      (a, b) => (outAdj.get(b.id)?.size ?? 0) - (outAdj.get(a.id)?.size ?? 0),
    )[0];
    rank.set(seed.id, 0);
    queue.push(seed.id);
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curRank = rank.get(cur) ?? 0;
    for (const nxt of outAdj.get(cur) ?? []) {
      const nextRank = Math.min(3, curRank + 1);
      if (rank.get(nxt) === undefined) {
        rank.set(nxt, nextRank);
        queue.push(nxt);
      }
    }
  }

  for (const e of unresolved) {
    const r = rank.get(e.id) ?? 2;
    result.set(e.id, { tier: r, isMgmtRail: false });
  }

  return result;
}

interface TieredZonePlacement {
  rectsById: Map<string, Rect2D>;
  colByZoneId: Map<string, number>;
  colBounds: Array<{ colIndex: number; minX: number; maxX: number }>;
  boardMinY: number;
  boardMaxY: number;
}

interface TieredPlacementOptions {
  corridorX?: number;
  zoneGapY?: number;
  mgmtCorridorY?: number;
  isMacro?: boolean;
}

function placeTieredOverviewZones(
  topEntities: Entity[],
  sizesById: Map<string, { width: number; height: number }>,
  edges: Array<{ source: string; target: string; dominantPlane: PlaneId }>,
  options: TieredPlacementOptions = {},
): TieredZonePlacement {
  const corridorX = options.corridorX ?? TIER_CORRIDOR_X;
  const zoneGapY = options.zoneGapY ?? TIER_ZONE_GAP_Y;
  const mgmtCorridorY = options.mgmtCorridorY ?? MGMT_RAIL_CORRIDOR_Y;
  const isMacro = options.isMacro ?? false;

  const tierInfo = inferRootLayoutTiers(topEntities, edges);

  const dataTiers = new Map<number, Entity[]>();
  const mgmtEntities: Entity[] = [];

  for (const ent of topEntities) {
    const info = tierInfo.get(ent.id) ?? { tier: 2, isMgmtRail: false };
    if (info.isMgmtRail) {
      mgmtEntities.push(ent);
    } else {
      const list = dataTiers.get(info.tier) ?? [];
      list.push(ent);
      dataTiers.set(info.tier, list);
    }
  }

  // Edge degree map so highly connected hub zones sit toward the top/middle spine of their tier
  const degreeMap = new Map<string, number>();
  for (const edge of edges) {
    degreeMap.set(edge.source, (degreeMap.get(edge.source) ?? 0) + 1);
    degreeMap.set(edge.target, (degreeMap.get(edge.target) ?? 0) + 1);
  }

  const sortedTierKeys = [...dataTiers.keys()].sort((a, b) => a - b);
  // If every single entity was marked management, treat them as data columns
  if (sortedTierKeys.length === 0 && mgmtEntities.length > 0) {
    dataTiers.set(0, [...mgmtEntities]);
    mgmtEntities.length = 0;
    sortedTierKeys.push(0);
  }

  const colHeights: number[] = [];
  const colWidths: number[] = [];
  const orderedCols: Entity[][] = [];

  for (const tierKey of sortedTierKeys) {
    const colEnts = [...(dataTiers.get(tierKey) ?? [])].sort(
      (a, b) => (degreeMap.get(b.id) ?? 0) - (degreeMap.get(a.id) ?? 0) || a.name.localeCompare(b.name),
    );
    orderedCols.push(colEnts);
    let maxW = 0;
    let totalH = 0;
    colEnts.forEach((e, idx) => {
      const sz = sizesById.get(e.id) ?? {
        width: OVERVIEW_EMPTY_ZONE_WIDTH,
        height: OVERVIEW_EMPTY_ZONE_HEIGHT,
      };
      maxW = Math.max(maxW, sz.width);
      totalH += sz.height + (idx > 0 ? zoneGapY : 0);
    });
    colWidths.push(maxW);
    colHeights.push(totalH);
  }

  const tallestDataCol = Math.max(300, ...colHeights);
  const rectsById = new Map<string, Rect2D>();
  const colByZoneId = new Map<string, number>();
  const colBounds: Array<{ colIndex: number; minX: number; maxX: number }> = [];

  let cursorX = 0;
  let boardMinY = Number.POSITIVE_INFINITY;
  let boardMaxY = Number.NEGATIVE_INFINITY;

  orderedCols.forEach((colEnts, colIdx) => {
    const colW = colWidths[colIdx];
    const colH = colHeights[colIdx];
    const slack = Math.max(0, tallestDataCol - colH);
    // In L1 macro mode, gently step Y along the isometric horizontal axis (small Y on left,
    // mid-lower Y on right) so the projected 2:1 diamond fits widescreen at ~70%–88% zoom!
    const startY = isMacro
      ? colIdx === 0
        ? 52
        : colIdx === 1
          ? 28
          : slack * 0.44
      : mgmtEntities.length > 0 && colIdx <= 1
        ? Math.min(96, Math.max(24, slack * 0.16))
        : slack * 0.28;

    let cursorY = startY;
    for (const ent of colEnts) {
      const sz = sizesById.get(ent.id)!;
      const rect: Rect2D = {
        x: cursorX,
        y: cursorY,
        width: sz.width,
        height: sz.height,
      };
      rectsById.set(ent.id, rect);
      colByZoneId.set(ent.id, colIdx);
      boardMinY = Math.min(boardMinY, rect.y);
      boardMaxY = Math.max(boardMaxY, rect.y + rect.height);
      cursorY += sz.height + zoneGapY;
    }

    colBounds.push({ colIndex: colIdx, minX: cursorX, maxX: cursorX + colW });
    cursorX += colW + corridorX;
  });

  // Place Parallel Management & Security Rail cleanly below Tier 1 (or Tier 0)
  if (mgmtEntities.length > 0) {
    const anchorColIdx = orderedCols.length > 1 ? 1 : 0;
    let mgmtX = colBounds[anchorColIdx]?.minX ?? 0;

    for (const ent of mgmtEntities) {
      const sz = sizesById.get(ent.id)!;
      // Find lowest bottom among any data zones whose X span overlaps [mgmtX - 48, mgmtX + sz.width + 48]
      let maxAboveBottom = 0;
      for (const r of rectsById.values()) {
        const overlapsX = r.x < mgmtX + sz.width + 48 && r.x + r.width > mgmtX - 48;
        if (overlapsX) {
          maxAboveBottom = Math.max(maxAboveBottom, r.y + r.height);
        }
      }

      const mgmtY = maxAboveBottom + mgmtCorridorY;
      const rect: Rect2D = {
        x: mgmtX,
        y: mgmtY,
        width: sz.width,
        height: sz.height,
      };
      rectsById.set(ent.id, rect);
      // Assign closest matching column index so vertical corridor routing works seamlessly
      let assignedCol = anchorColIdx;
      for (const cb of colBounds) {
        if (mgmtX >= cb.minX - 20 && mgmtX <= cb.maxX + 20) {
          assignedCol = cb.colIndex;
          break;
        }
      }
      colByZoneId.set(ent.id, assignedCol);
      boardMinY = Math.min(boardMinY, rect.y);
      boardMaxY = Math.max(boardMaxY, rect.y + rect.height);

      mgmtX += sz.width + corridorX;
    }
  }

  if (!Number.isFinite(boardMinY)) {
    boardMinY = 0;
    boardMaxY = 400;
  }

  return { rectsById, colByZoneId, colBounds, boardMinY, boardMaxY };
}

function segmentHitsAnyRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rects: Iterable<Rect2D>,
  ignoreA: Rect2D,
  ignoreB: Rect2D,
  pad = 10,
): boolean {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);

  for (const r of rects) {
    if (r === ignoreA || r === ignoreB) continue;
    if (
      maxX > r.x - pad &&
      minX < r.x + r.width + pad &&
      maxY > r.y - pad &&
      minY < r.y + r.height + pad
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Route Root overview edges orthogonally through the dedicated 94px inter-tier vertical
 * corridors and collision-free horizontal highways so ribbons NEVER cut across unrelated zones.
 */
function routeTieredOverviewEdges<T extends { elkId: string; source: string; target: string }>(
  preparedEdges: T[],
  placement: TieredZonePlacement,
): Map<string, IsoPoint[]> {
  const { rectsById, colByZoneId, colBounds, boardMinY, boardMaxY } = placement;
  const allRects = [...rectsById.values()];
  const routedById = new Map<string, IsoPoint[]>();

  // Pre-allocate staggered port slots along each zone's 4 sides so parallel ports never overlap
  type Side = 'left' | 'right' | 'top' | 'bottom';
  interface PortReq {
    edgeId: string;
    endpoint: 'source' | 'target';
    zoneId: string;
    side: Side;
    peerCoord: number;
  }

  const portReqs: PortReq[] = [];
  const edgeSideChoice = new Map<string, { srcSide: Side; tgtSide: Side; sameColDirect: boolean }>();

  for (const edge of preparedEdges) {
    const sRect = rectsById.get(edge.source);
    const tRect = rectsById.get(edge.target);
    if (!sRect || !tRect) continue;

    const sCol = colByZoneId.get(edge.source) ?? 0;
    const tCol = colByZoneId.get(edge.target) ?? 0;
    const sCy = sRect.y + sRect.height * 0.5;
    const tCy = tRect.y + tRect.height * 0.5;
    const sCx = sRect.x + sRect.width * 0.5;
    const tCx = tRect.x + tRect.width * 0.5;

    if (sCol === tCol) {
      const midX = (sCx + tCx) * 0.5;
      const topY = Math.min(sRect.y + sRect.height, tRect.y + tRect.height);
      const botY = Math.max(sRect.y, tRect.y);
      const blockedVertically = segmentHitsAnyRect(midX, topY, midX, botY, allRects, sRect, tRect, 6);

      if (!blockedVertically) {
        const srcSide: Side = sCy <= tCy ? 'bottom' : 'top';
        const tgtSide: Side = sCy <= tCy ? 'top' : 'bottom';
        edgeSideChoice.set(edge.elkId, { srcSide, tgtSide, sameColDirect: true });
        portReqs.push(
          { edgeId: edge.elkId, endpoint: 'source', zoneId: edge.source, side: srcSide, peerCoord: tCx },
          { edgeId: edge.elkId, endpoint: 'target', zoneId: edge.target, side: tgtSide, peerCoord: sCx },
        );
      } else {
        const detourSide: Side = sCol < colBounds.length - 1 ? 'right' : 'left';
        edgeSideChoice.set(edge.elkId, { srcSide: detourSide, tgtSide: detourSide, sameColDirect: false });
        portReqs.push(
          { edgeId: edge.elkId, endpoint: 'source', zoneId: edge.source, side: detourSide, peerCoord: tCy },
          { edgeId: edge.elkId, endpoint: 'target', zoneId: edge.target, side: detourSide, peerCoord: sCy },
        );
      }
    } else {
      const srcSide: Side = sCol < tCol ? 'right' : 'left';
      const tgtSide: Side = sCol < tCol ? 'left' : 'right';
      edgeSideChoice.set(edge.elkId, { srcSide, tgtSide, sameColDirect: false });
      portReqs.push(
        { edgeId: edge.elkId, endpoint: 'source', zoneId: edge.source, side: srcSide, peerCoord: tCy },
        { edgeId: edge.elkId, endpoint: 'target', zoneId: edge.target, side: tgtSide, peerCoord: sCy },
      );
    }
  }

  // Group port requests per (zoneId, side) and distribute evenly along the middle 68% of the rim
  const portCoords = new Map<string, IsoPoint>();
  const groupedPorts = new Map<string, PortReq[]>();
  for (const req of portReqs) {
    const k = `${req.zoneId}::${req.side}`;
    const list = groupedPorts.get(k) ?? [];
    list.push(req);
    groupedPorts.set(k, list);
  }

  for (const list of groupedPorts.values()) {
    list.sort((a, b) => a.peerCoord - b.peerCoord || a.edgeId.localeCompare(b.edgeId));
    const rect = rectsById.get(list[0].zoneId)!;
    const n = list.length;
    list.forEach((req, idx) => {
      const frac = n === 1 ? 0.5 : 0.18 + (0.64 * idx) / (n - 1);
      let pt: IsoPoint;
      if (req.side === 'left') {
        pt = { x: rect.x, y: rect.y + rect.height * frac };
      } else if (req.side === 'right') {
        pt = { x: rect.x + rect.width, y: rect.y + rect.height * frac };
      } else if (req.side === 'top') {
        pt = { x: rect.x + rect.width * frac, y: rect.y };
      } else {
        pt = { x: rect.x + rect.width * frac, y: rect.y + rect.height };
      }
      portCoords.set(`${req.edgeId}::${req.endpoint}`, pt);
    });
  }

  // Candidate horizontal bus highways between stacked zones + top/bottom board margins
  const candidateHighwaysY: number[] = [];
  const yBorders = new Set<number>();
  for (const r of allRects) {
    yBorders.add(r.y);
    yBorders.add(r.y + r.height);
  }
  const sortedYs = [...yBorders].sort((a, b) => a - b);
  for (let i = 0; i < sortedYs.length - 1; i++) {
    const gap = sortedYs[i + 1] - sortedYs[i];
    if (gap >= 34) {
      const mid = (sortedYs[i] + sortedYs[i + 1]) * 0.5;
      candidateHighwaysY.push(mid, mid - 12, mid + 12);
    }
  }
  for (let k = 0; k < 5; k++) {
    candidateHighwaysY.push(boardMinY - 34 - k * 15);
    candidateHighwaysY.push(boardMaxY + 34 + k * 15);
  }

  const corridorLaneUsage = new Map<number, number>();
  const usedHighways: Array<{ y: number; minX: number; maxX: number }> = [];

  const allocateCorridorX = (leftCol: number): number => {
    const cbLeft = colBounds[leftCol];
    const cbRight = colBounds[leftCol + 1];
    const used = corridorLaneUsage.get(leftCol) ?? 0;
    corridorLaneUsage.set(leftCol, used + 1);

    if (cbLeft && cbRight) {
      const cStart = cbLeft.maxX + 18;
      const cSpan = Math.max(16, cbRight.minX - cbLeft.maxX - 36);
      const step = 13;
      const offset = (used * step) % cSpan;
      return cStart + offset;
    }
    if (cbLeft) {
      return cbLeft.maxX + 26 + used * 13;
    }
    return -32 - used * 13;
  };

  for (const edge of preparedEdges) {
    const sRect = rectsById.get(edge.source);
    const tRect = rectsById.get(edge.target);
    const choice = edgeSideChoice.get(edge.elkId);
    const pStart = portCoords.get(`${edge.elkId}::source`);
    const pEnd = portCoords.get(`${edge.elkId}::target`);
    if (!sRect || !tRect || !choice || !pStart || !pEnd) continue;

    const sCol = colByZoneId.get(edge.source) ?? 0;
    const tCol = colByZoneId.get(edge.target) ?? 0;

    if (choice.sameColDirect) {
      const midY = (pStart.y + pEnd.y) * 0.5;
      routedById.set(edge.elkId, [
        pStart,
        { x: pStart.x, y: midY },
        { x: pEnd.x, y: midY },
        pEnd,
      ]);
      continue;
    }

    if (sCol === tCol) {
      const laneX =
        choice.srcSide === 'right' ? allocateCorridorX(sCol) : allocateCorridorX(sCol - 1);
      routedById.set(edge.elkId, [
        pStart,
        { x: laneX, y: pStart.y },
        { x: laneX, y: pEnd.y },
        pEnd,
      ]);
      continue;
    }

    if (Math.abs(sCol - tCol) === 1) {
      const minCol = Math.min(sCol, tCol);
      const laneX = allocateCorridorX(minCol);
      // Verify the vertical segment inside the corridor doesn't nick a wide management zone
      if (!segmentHitsAnyRect(laneX, pStart.y, laneX, pEnd.y, allRects, sRect, tRect, 6)) {
        routedById.set(edge.elkId, [
          pStart,
          { x: laneX, y: pStart.y },
          { x: laneX, y: pEnd.y },
          pEnd,
        ]);
        continue;
      }
    }

    // Multi-tier span (|sCol - tCol| >= 2 or blocked): route via source corridor -> open horizontal highway -> target corridor
    const srcCorridorCol = sCol < tCol ? sCol : sCol - 1;
    const tgtCorridorCol = sCol < tCol ? tCol - 1 : tCol;
    const laneX1 = allocateCorridorX(srcCorridorCol);
    const laneX2 = allocateCorridorX(tgtCorridorCol);

    // Prefer advancing X first before dropping Y (`laneX2` L-bend) when clear, preventing negative isoX overhang
    if (!segmentHitsAnyRect(pStart.x, pStart.y, laneX2, pStart.y, allRects, sRect, tRect, 10) &&
        !segmentHitsAnyRect(laneX2, pStart.y, laneX2, pEnd.y, allRects, sRect, tRect, 10)) {
      routedById.set(edge.elkId, [
        pStart,
        { x: laneX2, y: pStart.y },
        { x: laneX2, y: pEnd.y },
        pEnd,
      ]);
      continue;
    }

    // Check if direct straight horizontal or 1-corridor L/Z bend via `laneX1` is clear (when not protruding left of board)
    const protrudesLeft = pEnd.y > pStart.y + 160 && laneX1 < pEnd.x;
    if (!protrudesLeft &&
        !segmentHitsAnyRect(laneX1, pEnd.y, pEnd.x, pEnd.y, allRects, sRect, tRect, 10) &&
        !segmentHitsAnyRect(laneX1, pStart.y, laneX1, pEnd.y, allRects, sRect, tRect, 10)) {
      routedById.set(edge.elkId, [
        pStart,
        { x: laneX1, y: pStart.y },
        { x: laneX1, y: pEnd.y },
        pEnd,
      ]);
      continue;
    }

    // Pick shortest collision-free horizontal highway
    let bestHighwayY = boardMinY - 38;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const hy of candidateHighwaysY) {
      if (segmentHitsAnyRect(laneX1, hy, laneX2, hy, allRects, sRect, tRect, 10)) continue;
      if (segmentHitsAnyRect(laneX1, pStart.y, laneX1, hy, allRects, sRect, tRect, 8)) continue;
      if (segmentHitsAnyRect(laneX2, hy, laneX2, pEnd.y, allRects, sRect, tRect, 8)) continue;

      const minSpanX = Math.min(laneX1, laneX2);
      const maxSpanX = Math.max(laneX1, laneX2);
      const collidesUsed = usedHighways.some(
        (u) => Math.abs(u.y - hy) < 10 && maxSpanX > u.minX - 6 && minSpanX < u.maxX + 6,
      );
      const dist =
        Math.abs(pStart.y - hy) + Math.abs(pEnd.y - hy) + (collidesUsed ? 420 : 0);
      if (dist < bestDist) {
        bestDist = dist;
        bestHighwayY = hy;
      }
    }

    usedHighways.push({
      y: bestHighwayY,
      minX: Math.min(laneX1, laneX2),
      maxX: Math.max(laneX1, laneX2),
    });

    routedById.set(edge.elkId, [
      pStart,
      { x: laneX1, y: pStart.y },
      { x: laneX1, y: bestHighwayY },
      { x: laneX2, y: bestHighwayY },
      { x: laneX2, y: pEnd.y },
      pEnd,
    ]);
  }

  return routedById;
}

/* ------------------------------------------------------------------------- */
/* Option A: Domain-Agnostic 3D Physical-First Multi-Plane Z-Stack Layout    */
/* ------------------------------------------------------------------------- */

interface ZStackEdgeLike {
  elkId: string;
  source: string;
  target: string;
  buses: BusLink[];
  planeCounts: Partial<Record<PlaneId, number>>;
  dominantPlane: PlaneId;
  bidirectional: boolean;
  endpointNodeIds: string[];
  isPhysicalBridge?: boolean;
}

interface PhysicalZStackResult {
  rectsById: Map<string, Rect2D>;
  anchorTargetsById: Map<string, IsoAnchorTarget[]>;
  floatingLiftById: Map<string, number>;
  synthesizedPhysicalEdges: ZStackEdgeLike[];
  routedPoints2DById: Map<string, IsoPoint[]>;
}

/**
 * Computes a domain-agnostic 3D Physical-First Multi-Plane Z-Stack layout for L1 macro mode:
 *  - Ground floor (`elevationTier === 0`): real physical assemblies arranged along a horizontal
 *    isometric spine (primary upstream chassis -> physical interconnect(s) -> primary downstream
 *    chassis) with direct-attached sibling chassis tucked cleanly southwest/below upstream.
 *  - Floating holographic glass planes (`elevationTier >= 1`): positioned directly over their
 *    `physicalAnchorIds` footprint with deterministic collision-free offsets when multiple planes
 *    share an anchor, and exact ground-floor `anchorTargets` for vertical alignment beams.
 *  - Ground-floor physical wires: routes direct physical edges + synthesizes physical-wire
 *    ground projections for dual-anchored floating planes so toggling off floating glass leaves
 *    a complete, unobstructed physical hardware + wire topology.
 */
function placePhysicalZStackMacro(
  topEntities: Entity[],
  preparedEdges: ZStackEdgeLike[],
): PhysicalZStackResult {
  const rectsById = new Map<string, Rect2D>();
  const anchorTargetsById = new Map<string, IsoAnchorTarget[]>();
  const floatingLiftById = new Map<string, number>();
  const synthesizedPhysicalEdges: ZStackEdgeLike[] = [];
  const routedPoints2DById = new Map<string, IsoPoint[]>();

  const entityById = new Map<string, Entity>(topEntities.map((e) => [e.id, e]));
  const physicalEntities = topEntities.filter((e) => (e.elevationTier ?? 0) === 0);
  const floatingEntities = topEntities.filter((e) => (e.elevationTier ?? 0) >= 1);
  const physicalIdSet = new Set(physicalEntities.map((e) => e.id));

  // Build undirected adjacency among physical nodes (direct edges) and across floating bridges
  const directPhysAdj = new Map<string, Set<string>>();
  const anchoredBridgeAdj = new Map<string, Set<string>>();
  const totalBusDegree = new Map<string, number>();
  const anchorRefCount = new Map<string, number>();
  for (const p of physicalEntities) {
    directPhysAdj.set(p.id, new Set());
    anchoredBridgeAdj.set(p.id, new Set());
    totalBusDegree.set(p.id, 0);
    anchorRefCount.set(p.id, 0);
  }

  for (const edge of preparedEdges) {
    totalBusDegree.set(edge.source, (totalBusDegree.get(edge.source) ?? 0) + edge.buses.length);
    totalBusDegree.set(edge.target, (totalBusDegree.get(edge.target) ?? 0) + edge.buses.length);
    if (physicalIdSet.has(edge.source) && physicalIdSet.has(edge.target)) {
      directPhysAdj.get(edge.source)?.add(edge.target);
      directPhysAdj.get(edge.target)?.add(edge.source);
    }
  }

  for (const f of floatingEntities) {
    const validAnchors = (f.physicalAnchorIds ?? []).filter((id) => physicalIdSet.has(id));
    for (const id of validAnchors) {
      anchorRefCount.set(id, (anchorRefCount.get(id) ?? 0) + 1);
    }
    if (validAnchors.length >= 2) {
      for (let i = 0; i < validAnchors.length; i++) {
        for (let j = i + 1; j < validAnchors.length; j++) {
          anchoredBridgeAdj.get(validAnchors[i])?.add(validAnchors[j]);
          anchoredBridgeAdj.get(validAnchors[j])?.add(validAnchors[i]);
        }
      }
    }
  }

  // Also infer 2-hop physical bridge pairs through floating protocol-plane entities
  const edgePeersOf = new Map<string, Set<string>>();
  for (const edge of preparedEdges) {
    if (!edgePeersOf.has(edge.source)) edgePeersOf.set(edge.source, new Set());
    if (!edgePeersOf.has(edge.target)) edgePeersOf.set(edge.target, new Set());
    edgePeersOf.get(edge.source)!.add(edge.target);
    edgePeersOf.get(edge.target)!.add(edge.source);
  }
  for (const f of floatingEntities) {
    if (f.layerKind !== 'protocol-plane') continue;
    const physPeers = [...(edgePeersOf.get(f.id) ?? [])].filter((id) => physicalIdSet.has(id));
    for (let i = 0; i < physPeers.length; i++) {
      for (let j = i + 1; j < physPeers.length; j++) {
        anchoredBridgeAdj.get(physPeers[i])?.add(physPeers[j]);
        anchoredBridgeAdj.get(physPeers[j])?.add(physPeers[i]);
      }
    }
  }

  // 1. Classify ground-floor physical assemblies strictly from layerKind + layoutTier + topology
  const interconnects = physicalEntities
    .filter((e) => e.layerKind === 'physical-interconnect')
    .sort((a, b) => (a.layoutTier ?? 99) - (b.layoutTier ?? 99) || a.name.localeCompare(b.name));
  const interconnectIdSet = new Set(interconnects.map((e) => e.id));

  const chassis = physicalEntities
    .filter((e) => e.layerKind !== 'physical-interconnect')
    .sort(
      (a, b) =>
        (a.layoutTier ?? 99) - (b.layoutTier ?? 99) ||
        (totalBusDegree.get(b.id) ?? 0) - (totalBusDegree.get(a.id) ?? 0) ||
        a.name.localeCompare(b.name),
    );

  const primaryUpstream = chassis[0] ?? null;
  const remainingChassis = primaryUpstream ? chassis.slice(1) : [];

  const isLinkedToAnyInterconnect = (entityId: string): boolean => {
    for (const icId of interconnectIdSet) {
      if (directPhysAdj.get(entityId)?.has(icId)) return true;
      if (anchoredBridgeAdj.get(entityId)?.has(icId)) return true;
    }
    return false;
  };

  const directAttachedChassis: Entity[] = [];
  const downstreamChassis: Entity[] = [];

  for (const c of remainingChassis) {
    const directlyConnectedToUpstream =
      primaryUpstream !== null && Boolean(directPhysAdj.get(primaryUpstream.id)?.has(c.id));
    const connectsViaInterconnect = isLinkedToAnyInterconnect(c.id);
    if (directlyConnectedToUpstream && !connectsViaInterconnect) {
      directAttachedChassis.push(c);
    } else {
      downstreamChassis.push(c);
    }
  }

  // Primary downstream chassis (richest anchored floating stack / highest tier) leads the East spine
  downstreamChassis.sort(
    (a, b) =>
      (anchorRefCount.get(b.id) ?? 0) - (anchorRefCount.get(a.id) ?? 0) ||
      (b.layoutTier ?? 0) - (a.layoutTier ?? 0) ||
      a.name.localeCompare(b.name),
  );
  directAttachedChassis.sort((a, b) => a.name.localeCompare(b.name));

  // 2. Place Ground Floor (Z = 0) along an isometric horizontal spine (cx + cy ~ constant)
  const spineBaseY = Math.max(245, 220 * (interconnects.length + 1));
  let upstreamRect: Rect2D | null = null;
  let lastSpineRect: Rect2D | null = null;

  if (primaryUpstream) {
    upstreamRect = {
      x: 0,
      y: spineBaseY,
      width: ZSTACK_PRIMARY_CHASSIS_W,
      height: ZSTACK_PRIMARY_CHASSIS_H,
    };
    rectsById.set(primaryUpstream.id, upstreamRect);
    lastSpineRect = upstreamRect;
  }

  interconnects.forEach((ic, idx) => {
    const prev = lastSpineRect;
    const x = prev ? prev.x + prev.width + 35 : idx * (ZSTACK_INTERCONNECT_W + 70);
    const y = prev ? Math.max(45, prev.y - 195) : spineBaseY - 195;
    const rect: Rect2D = {
      x,
      y,
      width: ZSTACK_INTERCONNECT_W,
      height: ZSTACK_INTERCONNECT_H,
    };
    rectsById.set(ic.id, rect);
    lastSpineRect = rect;
  });

  downstreamChassis.forEach((ds, idx) => {
    const isPrimary = idx === 0;
    const w = isPrimary ? ZSTACK_PRIMARY_CHASSIS_W : ZSTACK_SECONDARY_CHASSIS_W;
    const h = isPrimary ? ZSTACK_PRIMARY_CHASSIS_H : ZSTACK_SECONDARY_CHASSIS_H;
    const anchorPrev = lastSpineRect;
    if (isPrimary) {
      const x = anchorPrev ? anchorPrev.x + anchorPrev.width + 50 : 560;
      const y = anchorPrev ? Math.max(15, anchorPrev.y - 230) : 15;
      const rect: Rect2D = { x, y, width: w, height: h };
      rectsById.set(ds.id, rect);
      lastSpineRect = rect;
    } else {
      const primaryRect = rectsById.get(downstreamChassis[0].id);
      const x = (primaryRect?.x ?? 560) + idx * 45;
      const y = (primaryRect ? primaryRect.y + primaryRect.height : 220) + 60 + (idx - 1) * (h + 55);
      rectsById.set(ds.id, { x, y, width: w, height: h });
    }
  });

  // Place direct-attached chassis cleanly southwest/below primaryUpstream along a generous direct bus
  // (126px 2D corridor gives crisp breathing room between upstream PCB, link pill, and direct-attached chassis)
  directAttachedChassis.forEach((da, idx) => {
    const base = upstreamRect ?? {
      x: 0,
      y: spineBaseY,
      width: ZSTACK_PRIMARY_CHASSIS_W,
      height: ZSTACK_PRIMARY_CHASSIS_H,
    };
    const rect: Rect2D = {
      x: base.x + 225 + idx * (ZSTACK_DIRECT_CHASSIS_W + 48),
      y: base.y + base.height + 126,
      width: ZSTACK_DIRECT_CHASSIS_W,
      height: ZSTACK_DIRECT_CHASSIS_H,
    };
    rectsById.set(da.id, rect);
  });

  // 3. Synthesize ground-floor physical wire projections for dual-anchored floating planes
  //    when their two physical anchors lack a direct Z=0 edge (e.g. interconnect -> storage or sideband OOB)
  const hasDirectPhysPair = (idA: string, idB: string): boolean =>
    Boolean(directPhysAdj.get(idA)?.has(idB)) ||
    synthesizedPhysicalEdges.some(
      (e) =>
        (e.source === idA && e.target === idB) || (e.source === idB && e.target === idA),
    );

  const findPreparedEdgeBetween = (idA: string, idB: string): ZStackEdgeLike | undefined =>
    preparedEdges.find(
      (e) =>
        (e.source === idA && e.target === idB) || (e.source === idB && e.target === idA),
    );

  let bridgeSeq = 0;
  for (const f of floatingEntities) {
    const resolvedAnchors = (f.physicalAnchorIds ?? []).filter((id) => rectsById.has(id));
    if (resolvedAnchors.length !== 2) continue;
    const [aId, bId] = resolvedAnchors;
    if (aId === bId || hasDirectPhysPair(aId, bId)) continue;

    const edgeAF = findPreparedEdgeBetween(aId, f.id);
    const edgeFB = findPreparedEdgeBetween(f.id, bId);
    if (!edgeAF || !edgeFB) continue;

    const aEnt = entityById.get(aId);
    const bEnt = entityById.get(bId);
    const touchesInterconnect =
      aEnt?.layerKind === 'physical-interconnect' ||
      bEnt?.layerKind === 'physical-interconnect';

    const rawCandidates = [...edgeAF.buses, ...edgeFB.buses];
    const physMediumCandidates = rawCandidates.filter((b) =>
      PHYSICAL_WIRE_MEDIUMS.has(resolveBusMedium(b)),
    );
    let chosenBuses = physMediumCandidates.length > 0 ? physMediumCandidates : rawCandidates;

    if (touchesInterconnect) {
      const serdesOrData = chosenBuses.filter(
        (b) => resolveBusMedium(b) === 'serdes-lanes' || b.plane === 'in-band-data',
      );
      if (serdesOrData.length > 0) chosenBuses = serdesOrData;
    } else {
      const sidebandOrOob = chosenBuses.filter(
        (b) => resolveBusMedium(b) === 'sideband-oob' || b.plane === 'oob-management',
      );
      if (sidebandOrOob.length > 0) chosenBuses = sidebandOrOob;
    }

    // Deduplicate chosen buses while preserving deterministic order
    const uniqBusMap = new Map<string, BusLink>();
    for (const b of chosenBuses) {
      if (!uniqBusMap.has(b.id)) uniqBusMap.set(b.id, b);
    }
    const bridgeBuses = [...uniqBusMap.values()];
    if (bridgeBuses.length === 0) continue;

    const planeCounts: Partial<Record<PlaneId, number>> = {};
    for (const b of bridgeBuses) {
      planeCounts[b.plane] = (planeCounts[b.plane] ?? 0) + 1;
    }
    const dominantPlane = (Object.keys(planeCounts) as PlaneId[]).sort(
      (p, q) => (planeCounts[q] ?? 0) - (planeCounts[p] ?? 0) || planeRank(p) - planeRank(q),
    )[0];

    bridgeBuses.sort((b1, b2) => {
      const d1 = b1.plane === dominantPlane ? 0 : 1;
      const d2 = b2.plane === dominantPlane ? 0 : 1;
      const t1 = b1.interconnectType ? 0 : 1;
      const t2 = b2.interconnectType ? 0 : 1;
      return d1 - d2 || t1 - t2 || planeRank(b1.plane) - planeRank(b2.plane) || b1.id.localeCompare(b2.id);
    });

    // Orient source -> target left-to-right along 2D X
    const rA = rectsById.get(aId)!;
    const rB = rectsById.get(bId)!;
    const [srcId, tgtId] = rA.x <= rB.x ? [aId, bId] : [bId, aId];

    synthesizedPhysicalEdges.push({
      elkId: `__iso_phys_bridge_${bridgeSeq++}`,
      buses: bridgeBuses,
      planeCounts,
      dominantPlane,
      source: srcId,
      target: tgtId,
      bidirectional: edgeAF.bidirectional || edgeFB.bidirectional || bridgeBuses.length > 1,
      endpointNodeIds: [srcId, tgtId],
      isPhysicalBridge: true,
    });
  }

  // 4. Place Floating Holographic Glass Planes (Z + 1 and Z + 2) over their physicalAnchorIds
  const resolveAnchorIds = (ent: Entity): string[] => {
    const explicit = (ent.physicalAnchorIds ?? []).filter((id) => rectsById.has(id));
    if (explicit.length > 0) return explicit;
    // Domain-agnostic fallback: pick the physical entity sharing the highest bus count with `ent`
    let bestId: string | null = null;
    let bestCount = -1;
    for (const edge of preparedEdges) {
      const peer =
        edge.source === ent.id ? edge.target : edge.target === ent.id ? edge.source : null;
      if (peer && rectsById.has(peer) && edge.buses.length > bestCount) {
        bestCount = edge.buses.length;
        bestId = peer;
      }
    }
    if (bestId) return [bestId];
    return primaryUpstream ? [primaryUpstream.id] : [];
  };

  interface FloatingAnchorMeta {
    entity: Entity;
    tier: 1 | 2;
    anchors: string[];
  }
  const floatingMetas: FloatingAnchorMeta[] = floatingEntities.map((entity) => ({
    entity,
    tier: (entity.elevationTier ?? 1) >= 2 ? 2 : 1,
    anchors: resolveAnchorIds(entity),
  }));

  // Index dual-anchor planes per (tier, anchorId) so single-anchor planes on the same tier offset cleanly away
  const dualBridgeByTierAnchor = new Map<string, FloatingAnchorMeta>();
  const singleGroupByTierAnchor = new Map<string, FloatingAnchorMeta[]>();
  for (const fm of floatingMetas) {
    if (fm.anchors.length >= 2) {
      for (const aId of fm.anchors) {
        dualBridgeByTierAnchor.set(`${fm.tier}::${aId}`, fm);
      }
    } else if (fm.anchors.length === 1) {
      const k = `${fm.tier}::${fm.anchors[0]}`;
      const list = singleGroupByTierAnchor.get(k) ?? [];
      list.push(fm);
      singleGroupByTierAnchor.set(k, list);
    }
  }

  const rectCenter = (r: Rect2D): IsoPoint => ({
    x: r.x + r.width * 0.5,
    y: r.y + r.height * 0.5,
  });

  for (const fm of floatingMetas) {
    const { entity, tier, anchors } = fm;
    const anchorRects = anchors
      .map((id) => ({ id, rect: rectsById.get(id)! }))
      .filter((a) => Boolean(a.rect));

    // Populate exact ground-floor PCB surface targets for vertical dashed alignment beams
    anchorTargetsById.set(
      entity.id,
      anchorRects.map(({ id, rect }) => ({
        entityId: id,
        centerIso: toIso(
          rect.x + rect.width * 0.5,
          rect.y + rect.height * 0.5,
          ZSTACK_PCB_SURFACE_Z,
        ),
      })),
    );

    const baseLiftPx =
      tier === 1
        ? anchorRects.length >= 2
          ? ZSTACK_LIFT_TIER1_BRIDGE_PX
          : ZSTACK_LIFT_TIER1_SINGLE_PX
        : anchorRects.length >= 2
          ? ZSTACK_LIFT_TIER2_DUAL_PX
          : ZSTACK_LIFT_TIER2_SINGLE_PX;
    floatingLiftById.set(entity.id, baseLiftPx);

    let cx = 360;
    let cy = 220;

    if (anchorRects.length === 1) {
      const a = anchorRects[0];
      const baseC = rectCenter(a.rect);
      cx = baseC.x;
      cy = baseC.y;

      // If a tier-1 dual-anchor bridge plane also anchors on this chassis,
      // shift the single-anchor tier-1 plane toward the rear half away from the bridge's
      // other anchor so same-tier glass sheets & pills NEVER collide (while tier-2 canopies stay centered)!
      const sharedBridge = tier === 1 ? dualBridgeByTierAnchor.get(`${tier}::${a.id}`) : undefined;
      if (sharedBridge) {
        const otherAnchorId = sharedBridge.anchors.find((id) => id !== a.id);
        const otherRect = otherAnchorId ? rectsById.get(otherAnchorId) : undefined;
        if (otherRect) {
          const otherC = rectCenter(otherRect);
          const vx = baseC.x - otherC.x;
          const vy = baseC.y - otherC.y;
          const vLen = Math.max(1, Math.hypot(vx, vy));
          cx += (vx / vLen) * 48;
          cy += (vy / vLen) * 48;
        } else {
          cx += 40;
          cy -= 24;
        }
      }

      // Deterministic fan-out when multiple single-anchor planes share the exact same anchor & tier
      const siblings = singleGroupByTierAnchor.get(`${tier}::${a.id}`) ?? [fm];
      if (siblings.length > 1) {
        const idx = siblings.indexOf(fm);
        const shift = (idx - (siblings.length - 1) * 0.5) * 62;
        cx += shift * 0.6;
        cy += shift * 0.8;
      }
    } else if (anchorRects.length >= 2) {
      // Order anchors along spine X ascending
      const ordered = [...anchorRects].sort((a, b) => a.rect.x - b.rect.x);
      const c0 = rectCenter(ordered[0].rect);
      const c1 = rectCenter(ordered[ordered.length - 1].rect);

      if (tier === 1) {
        // Tier-1 bridge (e.g. protocol-plane bridging [interconnect, storage]):
        // hover cleanly over the interconnect -> front-storage seam with ample horizontal clearance from rear tier-1 planes!
        cx = c0.x * 0.64 + c1.x * 0.36;
        cy = c0.y * 0.64 + c1.y * 0.36;
      } else {
        // Tier-2 cross-cutting canopy (e.g. compliance-plane spanning [host, storage]):
        // hover cleanly along the sideband corridor clear of both upstream & direct-attached chassis
        cx = (c0.x + c1.x) * 0.5 - 35;
        cy = (c0.y + c1.y) * 0.5 + 75;
      }
    }

    rectsById.set(entity.id, {
      x: cx - ZSTACK_GLASS_W * 0.5,
      y: cy - ZSTACK_GLASS_H * 0.5,
      width: ZSTACK_GLASS_W,
      height: ZSTACK_GLASS_H,
    });
  }

  // 5. Route all ground-floor physical wires (clean orthogonal copper/interposer highways)
  //    and cross-plane holographic links (clean direct connectors between facing rims)
  const physRects = physicalEntities
    .map((e) => rectsById.get(e.id))
    .filter((r): r is Rect2D => Boolean(r));
  const allEdges = [...preparedEdges, ...synthesizedPhysicalEdges];

  for (const edge of allEdges) {
    const sRect = rectsById.get(edge.source);
    const tRect = rectsById.get(edge.target);
    if (!sRect || !tRect) continue;

    const srcIsFloat = !physicalIdSet.has(edge.source);
    const tgtIsFloat = !physicalIdSet.has(edge.target);

    if (srcIsFloat || tgtIsFloat) {
      // Cross-plane link: clean direct 2-point span between inset facing edges so lifted endpoints track smoothly
      const sC = rectCenter(sRect);
      const tC = rectCenter(tRect);
      const dx = tC.x - sC.x;
      const dy = tC.y - sC.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) {
        routedPoints2DById.set(edge.elkId, [sC, { x: tC.x + 1, y: tC.y }]);
      } else {
        const sInset = Math.min(dist * 0.24, Math.min(sRect.width, sRect.height) * 0.32);
        const tInset = Math.min(dist * 0.24, Math.min(tRect.width, tRect.height) * 0.32);
        routedPoints2DById.set(edge.elkId, [
          { x: sC.x + (dx / dist) * sInset, y: sC.y + (dy / dist) * sInset },
          { x: tC.x - (dx / dist) * tInset, y: tC.y - (dy / dist) * tInset },
        ]);
      }
      continue;
    }

    // Ground-floor physical wire between two Z=0 hardware assemblies
    const [leftR, rightR, swapped] =
      sRect.x <= tRect.x ? [sRect, tRect, false] : [tRect, sRect, true];

    // Case A: Vertically stacked direct-attached chassis (e.g. Host -> HBF below along UCIe-A)
    const upperR = sRect.y <= tRect.y ? sRect : tRect;
    const lowerR = sRect.y <= tRect.y ? tRect : sRect;
    const overlapMinX = Math.max(upperR.x + 20, lowerR.x + 20);
    const overlapMaxX = Math.min(upperR.x + upperR.width - 20, lowerR.x + lowerR.width - 20);
    if (lowerR.y >= upperR.y + upperR.height + 24 && overlapMaxX >= overlapMinX) {
      const dropX = (overlapMinX + overlapMaxX) * 0.5;
      const pts: IsoPoint[] = [
        { x: dropX, y: upperR.y + upperR.height },
        { x: dropX, y: lowerR.y },
      ];
      routedPoints2DById.set(edge.elkId, sRect === upperR ? pts : pts.reverse());
      continue;
    }

    // Check whether any third physical board sits horizontally between leftR and rightR
    const midCorridorX = (leftR.x + leftR.width + rightR.x) * 0.5;
    const hasObstacleBetween = physRects.some(
      (r) =>
        r !== leftR &&
        r !== rightR &&
        r.x + r.width > leftR.x + leftR.width - 10 &&
        r.x < rightR.x + 10 &&
        r.y < Math.max(leftR.y + leftR.height, rightR.y + rightR.height) &&
        r.y + r.height > Math.min(leftR.y, rightR.y),
    );

    if (!hasObstacleBetween && rightR.x >= leftR.x + leftR.width + 12) {
      // Case B: Adjacent spine boards (Host -> PCIe Fabric, PCIe Fabric -> Enterprise SSD)
      const pStart: IsoPoint = {
        x: leftR.x + leftR.width,
        y: leftR.y + leftR.height * 0.34,
      };
      const pEnd: IsoPoint = {
        x: rightR.x,
        y: rightR.y + rightR.height * 0.44,
      };
      const pts: IsoPoint[] = [
        pStart,
        { x: midCorridorX, y: pStart.y },
        { x: midCorridorX, y: pEnd.y },
        pEnd,
      ];
      routedPoints2DById.set(edge.elkId, swapped ? pts.reverse() : pts);
    } else {
      // Case C: Non-adjacent physical bypass (e.g. Host BMC -> SSD SMBus OOB sweeping along front corridor)
      const interveningBottom = physRects
        .filter(
          (r) =>
            r !== leftR &&
            r !== rightR &&
            r.x + r.width > leftR.x + leftR.width - 20 &&
            r.x < rightR.x + rightR.width * 0.5,
        )
        .reduce((acc, r) => Math.max(acc, r.y + r.height), leftR.y);

      const lowerBoundY = physRects
        .filter((r) => r !== leftR && r !== rightR && r.y >= leftR.y + leftR.height)
        .reduce((acc, r) => Math.min(acc, r.y - 36), Number.POSITIVE_INFINITY);

      const desiredCorridorY = Math.max(
        leftR.y + leftR.height * 0.42,
        interveningBottom + 135,
      );
      const corridorY = Number.isFinite(lowerBoundY)
        ? Math.min(desiredCorridorY, lowerBoundY)
        : desiredCorridorY;

      const exitY = Math.min(leftR.y + leftR.height - 24, Math.max(leftR.y + 32, corridorY));
      const entryX = rightR.x + rightR.width * 0.32;
      const pts: IsoPoint[] = [
        { x: leftR.x + leftR.width, y: exitY },
        { x: entryX, y: exitY },
        { x: entryX, y: rightR.y + rightR.height },
      ];
      routedPoints2DById.set(edge.elkId, swapped ? pts.reverse() : pts);
    }
  }

  return {
    rectsById,
    anchorTargetsById,
    floatingLiftById,
    synthesizedPhysicalEdges,
    routedPoints2DById,
  };
}

/* ------------------------------------------------------------------------- */
/* 2D Multi-Column Connected-Component Packer for Drilled Views              */
/* ------------------------------------------------------------------------- */

/**
 * Order sibling nodes topologically using active edges between them so connected pipelines
 * flow naturally left-to-right / top-to-bottom across adjacent 2D grid cells.
 */
function orderItemsTopologically<T extends { id: string }>(
  items: T[],
  directedPairs: Array<{ from: string; to: string }>,
): T[] {
  if (items.length <= 2 || directedPairs.length === 0) return items;
  const byId = new Map(items.map((it) => [it.id, it]));
  const adj = new Map<string, Set<string>>();
  const inDeg = new Map<string, number>();
  const deg = new Map<string, number>();
  for (const it of items) {
    adj.set(it.id, new Set());
    inDeg.set(it.id, 0);
    deg.set(it.id, 0);
  }
  for (const { from, to } of directedPairs) {
    if (from === to || !byId.has(from) || !byId.has(to)) continue;
    const set = adj.get(from)!;
    if (!set.has(to)) {
      set.add(to);
      inDeg.set(to, (inDeg.get(to) ?? 0) + 1);
      deg.set(from, (deg.get(from) ?? 0) + 1);
      deg.set(to, (deg.get(to) ?? 0) + 1);
    }
  }

  // Place connected pipeline items first in topological order, then isolated support blocks
  const connected = items.filter((it) => (deg.get(it.id) ?? 0) > 0);
  const isolated = items.filter((it) => (deg.get(it.id) ?? 0) === 0);
  if (connected.length === 0) return items;

  const remaining = new Set(connected.map((it) => it.id));
  const orderedConnected: T[] = [];
  while (remaining.size > 0) {
    let pick: string | null = null;
    let bestIn = Number.POSITIVE_INFINITY;
    let bestOut = -1;
    for (const id of remaining) {
      const ind = inDeg.get(id) ?? 0;
      const outd = adj.get(id)?.size ?? 0;
      if (ind < bestIn || (ind === bestIn && outd > bestOut)) {
        bestIn = ind;
        bestOut = outd;
        pick = id;
      }
    }
    if (!pick) break;
    remaining.delete(pick);
    orderedConnected.push(byId.get(pick)!);
    for (const nxt of adj.get(pick) ?? []) {
      inDeg.set(nxt, Math.max(0, (inDeg.get(nxt) ?? 0) - 1));
    }
  }

  return [...orderedConnected, ...isolated];
}

/**
 * Route an internal edge orthogonally between two grid cells through the inter-column
 * and inter-row gutter streets so traces never cut across sibling blocks.
 */
function routeOrthogonalGridEdge(
  srcRect: Rect2D,
  tgtRect: Rect2D,
  srcCol: number,
  srcRow: number,
  tgtCol: number,
  tgtRow: number,
  colX: number[],
  colW: number[],
  rowY: number[],
  rowH: number[],
  gapX: number,
  gapY: number,
  laneIdx: number,
): IsoPoint[] {
  const laneShift = ((laneIdx % 3) - 1) * 6;
  const sCx = srcRect.x + srcRect.width * 0.5;
  const sCy = srcRect.y + srcRect.height * 0.5;
  const tCx = tgtRect.x + tgtRect.width * 0.5;
  const tCy = tgtRect.y + tgtRect.height * 0.5;

  // Adjacent horizontally in the same row
  if (srcRow === tgtRow && Math.abs(srcCol - tgtCol) === 1) {
    const sx = srcCol < tgtCol ? srcRect.x + srcRect.width : srcRect.x;
    const tx = srcCol < tgtCol ? tgtRect.x : tgtRect.x + tgtRect.width;
    const midX = (sx + tx) * 0.5 + laneShift;
    return [
      { x: sx, y: sCy + laneShift },
      { x: midX, y: sCy + laneShift },
      { x: midX, y: tCy + laneShift },
      { x: tx, y: tCy + laneShift },
    ];
  }

  // Adjacent vertically in the same column
  if (srcCol === tgtCol && Math.abs(srcRow - tgtRow) === 1) {
    const sy = srcRow < tgtRow ? srcRect.y + srcRect.height : srcRect.y;
    const ty = srcRow < tgtRow ? tgtRect.y : tgtRect.y + tgtRect.height;
    const midY = (sy + ty) * 0.5 + laneShift;
    return [
      { x: sCx + laneShift, y: sy },
      { x: sCx + laneShift, y: midY },
      { x: tCx + laneShift, y: midY },
      { x: tCx + laneShift, y: ty },
    ];
  }

  // Route via vertical gutter right of srcCol (or left if going left) -> horizontal gutter above tgtRow
  const vCol = srcCol <= tgtCol ? srcCol : srcCol - 1;
  const gutterX =
    vCol >= 0 && vCol < colX.length - 1
      ? colX[vCol] + colW[vCol] + gapX * 0.5 + laneShift
      : vCol < 0
        ? colX[0] - gapX * 0.45 + laneShift
        : colX[colX.length - 1] + colW[colW.length - 1] + gapX * 0.45 + laneShift;

  const hRow = srcRow <= tgtRow ? Math.max(0, tgtRow - 1) : tgtRow;
  const gutterY =
    hRow >= 0 && hRow < rowY.length - 1
      ? rowY[hRow] + rowH[hRow] + gapY * 0.5 + laneShift
      : rowY[0] - gapY * 0.45 + laneShift;

  const sx = gutterX >= sCx ? srcRect.x + srcRect.width : srcRect.x;
  const tx = gutterX <= tCx ? tgtRect.x : tgtRect.x + tgtRect.width;

  if (srcRow === tgtRow) {
    // Same row, non-adjacent columns: hop through horizontal gutter just above/below the row
    const rowBypassY =
      srcRow < rowY.length - 1
        ? rowY[srcRow] + rowH[srcRow] + gapY * 0.5 + laneShift
        : rowY[srcRow] - gapY * 0.5 + laneShift;
    const sy = rowBypassY > sCy ? srcRect.y + srcRect.height : srcRect.y;
    const ty = rowBypassY > tCy ? tgtRect.y + tgtRect.height : tgtRect.y;
    return [
      { x: sCx + laneShift, y: sy },
      { x: sCx + laneShift, y: rowBypassY },
      { x: tCx + laneShift, y: rowBypassY },
      { x: tCx + laneShift, y: ty },
    ];
  }

  return [
    { x: sx, y: sCy + laneShift * 0.5 },
    { x: gutterX, y: sCy + laneShift * 0.5 },
    { x: gutterX, y: gutterY },
    { x: gutterX, y: tCy + laneShift * 0.5 },
    { x: tx, y: tCy + laneShift * 0.5 },
  ];
}

/**
 * Compact 2D Topological Architectural Grid layout candidate for drilled root containers.
 * Eliminates huge empty oceans or isolated far-right blocks while routing edges cleanly
 * through inter-cell orthogonal streets.
 */
function buildTopologicalGridElkCandidate(baseGraph: ElkNode): ElkNode {
  const rawChildren = baseGraph.children ?? [];
  if (rawChildren.length <= 1) return baseGraph;

  const edges = (baseGraph.edges ?? []) as ElkExtendedEdge[];
  const pairs = edges.map((e) => ({ from: e.sources[0], to: e.targets[0] }));
  const ordered = orderItemsTopologically(rawChildren, pairs);

  const dims = ordered.map((c) => ({
    width: c.width ?? BLOCK_WIDTH,
    height: c.height ?? BLOCK_HEIGHT,
  }));
  const cols = chooseBalancedGridCols(dims, 2, 4, 1.52);
  const rows = Math.ceil(ordered.length / cols);
  const PAD = 26;
  const GAP_X = 56;
  const GAP_Y = 74;

  const colW = new Array<number>(cols).fill(0);
  const rowH = new Array<number>(rows).fill(0);
  ordered.forEach((c, idx) => {
    colW[idx % cols] = Math.max(colW[idx % cols], c.width ?? BLOCK_WIDTH);
    rowH[Math.floor(idx / cols)] = Math.max(rowH[Math.floor(idx / cols)], c.height ?? BLOCK_HEIGHT);
  });

  const colX = new Array<number>(cols).fill(PAD);
  for (let c = 1; c < cols; c++) colX[c] = colX[c - 1] + colW[c - 1] + GAP_X;
  const rowY = new Array<number>(rows).fill(PAD);
  for (let r = 1; r < rows; r++) rowY[r] = rowY[r - 1] + rowH[r - 1] + GAP_Y;

  const slotById = new Map<string, { rect: Rect2D; col: number; row: number }>();
  const placedChildren: ElkNode[] = ordered.map((c, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const w = c.width ?? BLOCK_WIDTH;
    const h = c.height ?? BLOCK_HEIGHT;
    const x = colX[col] + (colW[col] - w) * 0.5;
    const y = rowY[row] + (rowH[row] - h) * 0.5;
    slotById.set(c.id, { rect: { x, y, width: w, height: h }, col, row });
    return {
      ...c,
      x,
      y,
      width: w,
      height: h,
    };
  });

  const routedEdges: ElkExtendedEdge[] = edges.map((e, idx) => {
    const s = slotById.get(e.sources[0]);
    const t = slotById.get(e.targets[0]);
    if (!s || !t) return e;
    const pts = routeOrthogonalGridEdge(
      s.rect,
      t.rect,
      s.col,
      s.row,
      t.col,
      t.row,
      colX,
      colW,
      rowY,
      rowH,
      GAP_X,
      GAP_Y,
      idx,
    );
    return {
      ...e,
      sections: [
        {
          id: `${e.id}_sec0`,
          startPoint: pts[0],
          bendPoints: pts.slice(1, -1),
          endPoint: pts[pts.length - 1],
        },
      ],
    };
  });

  return {
    ...baseGraph,
    width: colX[cols - 1] + colW[cols - 1] + PAD,
    height: rowY[rows - 1] + rowH[rows - 1] + PAD,
    children: placedChildren,
    edges: routedEdges,
  };
}

function translateElkEdgeSections(edge: ElkExtendedEdge, dx: number, dy: number): void {
  for (const sec of edge.sections ?? []) {
    sec.startPoint.x += dx;
    sec.startPoint.y += dy;
    for (const bp of sec.bendPoints ?? []) {
      bp.x += dx;
      bp.y += dy;
    }
    sec.endPoint.x += dx;
    sec.endPoint.y += dy;
  }
}

/**
 * Packs disconnected components among `laidOut.children` into a compact 2D multi-column
 * architectural grid (2–4 columns, balanced ~16:10 aspect ratio), rigidly translating
 * each component's nodes and internal edge routes so a skinny 1×N line never occurs.
 */
function packRootComponentsIntoArchitecturalGrid(laidOut: ElkNode): void {
  const children = laidOut.children ?? [];
  if (children.length <= 1) return;

  const childById = new Map<string, ElkNode>();
  // Map every nested descendant ELK node id back to its top-level child owner
  const topOwnerOf = new Map<string, string>();
  const indexSubtree = (node: ElkNode, topId: string) => {
    topOwnerOf.set(node.id, topId);
    for (const sub of node.children ?? []) {
      indexSubtree(sub, topId);
    }
  };
  for (const ch of children) {
    childById.set(ch.id, ch);
    indexSubtree(ch, ch.id);
  }

  const adj = new Map<string, Set<string>>();
  for (const ch of children) adj.set(ch.id, new Set());

  const rootEdges = (laidOut.edges ?? []) as ElkExtendedEdge[];
  const edgesByCompNode = new Map<string, ElkExtendedEdge[]>();

  for (const edge of rootEdges) {
    const sTop = topOwnerOf.get(edge.sources[0]);
    const tTop = topOwnerOf.get(edge.targets[0]);
    if (!sTop || !tTop) continue;
    if (sTop !== tTop) {
      adj.get(sTop)?.add(tTop);
      adj.get(tTop)?.add(sTop);
    }
    const list = edgesByCompNode.get(sTop) ?? [];
    list.push(edge);
    edgesByCompNode.set(sTop, list);
  }

  // Extract connected components in deterministic order
  const visited = new Set<string>();
  interface ComponentBox {
    nodeIds: string[];
    edges: ElkExtendedEdge[];
    minX: number;
    minY: number;
    width: number;
    height: number;
  }

  const multiNodeComps: ComponentBox[] = [];
  const isolatedComps: ComponentBox[] = [];

  for (const ch of children) {
    if (visited.has(ch.id)) continue;
    const compIds: string[] = [];
    const compEdges: ElkExtendedEdge[] = [];
    const queue = [ch.id];
    visited.add(ch.id);

    while (queue.length > 0) {
      const cur = queue.shift()!;
      compIds.push(cur);
      for (const e of edgesByCompNode.get(cur) ?? []) {
        compEdges.push(e);
      }
      for (const nb of adj.get(cur) ?? []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }

    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    for (const id of compIds) {
      const n = childById.get(id)!;
      const nx = n.x ?? 0;
      const ny = n.y ?? 0;
      const nw = n.width ?? BLOCK_WIDTH;
      const nh = n.height ?? BLOCK_HEIGHT;
      minX = Math.min(minX, nx);
      minY = Math.min(minY, ny);
      maxX = Math.max(maxX, nx + nw);
      maxY = Math.max(maxY, ny + nh);
    }
    for (const e of compEdges) {
      for (const sec of e.sections ?? []) {
        for (const pt of [sec.startPoint, ...(sec.bendPoints ?? []), sec.endPoint]) {
          minX = Math.min(minX, pt.x);
          minY = Math.min(minY, pt.y);
          maxX = Math.max(maxX, pt.x);
          maxY = Math.max(maxY, pt.y);
        }
      }
    }

    const box: ComponentBox = {
      nodeIds: compIds,
      edges: compEdges,
      minX,
      minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    };
    if (compIds.length > 1) {
      multiNodeComps.push(box);
    } else {
      isolatedComps.push(box);
    }
  }

  const totalComps = multiNodeComps.length + isolatedComps.length;
  if (totalComps <= 1) return;

  const translateComp = (comp: ComponentBox, targetX: number, targetY: number) => {
    const dx = targetX - comp.minX;
    const dy = targetY - comp.minY;
    for (const id of comp.nodeIds) {
      const n = childById.get(id)!;
      n.x = (n.x ?? 0) + dx;
      n.y = (n.y ?? 0) + dy;
    }
    for (const e of comp.edges) {
      translateElkEdgeSections(e, dx, dy);
    }
  };

  const GAP_X = 36;
  const GAP_Y = 32;
  const PAD = 24;
  let cursorY = PAD;
  let maxRowRight = PAD;

  // 1. Place connected pipeline subgraphs in balanced rows at the top
  if (multiNodeComps.length > 0) {
    multiNodeComps.sort((a, b) => b.nodeIds.length - a.nodeIds.length);
    const cols = chooseBalancedGridCols(multiNodeComps, 1, 2, 1.55);
    for (let i = 0; i < multiNodeComps.length; i += cols) {
      const rowSlice = multiNodeComps.slice(i, i + cols);
      let cx = PAD;
      let rowH = 0;
      for (const comp of rowSlice) {
        translateComp(comp, cx, cursorY);
        cx += comp.width + GAP_X;
        rowH = Math.max(rowH, comp.height);
      }
      maxRowRight = Math.max(maxRowRight, cx - GAP_X);
      cursorY += rowH + GAP_Y + 8;
    }
  }

  // 2. Pack isolated sibling blocks / sub-zones into a crisp 2–4 column ~16:10 architectural grid
  if (isolatedComps.length > 0) {
    const minCols = isolatedComps.length >= 2 ? 2 : 1;
    let cols = chooseBalancedGridCols(isolatedComps, minCols, 4, 1.55);
    // If a wide connected pipeline sits above, match its width up to 4 columns
    if (multiNodeComps.length > 0 && isolatedComps.length >= 3) {
      const avgIsoW =
        isolatedComps.reduce((s, c) => s + c.width, 0) / isolatedComps.length + GAP_X;
      const matchedCols = Math.round((maxRowRight - PAD) / Math.max(120, avgIsoW));
      cols = Math.max(2, Math.min(4, Math.min(isolatedComps.length, Math.max(cols, matchedCols))));
    }

    // Compute per-column max widths and per-row max heights for crisp grid alignment
    const rows = Math.ceil(isolatedComps.length / cols);
    const colWidths = new Array<number>(cols).fill(0);
    const rowHeights = new Array<number>(rows).fill(0);

    isolatedComps.forEach((comp, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      colWidths[c] = Math.max(colWidths[c], comp.width);
      rowHeights[r] = Math.max(rowHeights[r], comp.height);
    });

    const colStartX = new Array<number>(cols).fill(PAD);
    for (let c = 1; c < cols; c++) {
      colStartX[c] = colStartX[c - 1] + colWidths[c - 1] + GAP_X;
    }

    const rowStartY = new Array<number>(rows).fill(cursorY);
    for (let r = 1; r < rows; r++) {
      rowStartY[r] = rowStartY[r - 1] + rowHeights[r - 1] + GAP_Y;
    }

    isolatedComps.forEach((comp, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      translateComp(comp, colStartX[c], rowStartY[r]);
    });

    const lastCol = cols - 1;
    const lastRow = rows - 1;
    maxRowRight = Math.max(maxRowRight, colStartX[lastCol] + colWidths[lastCol]);
    cursorY = rowStartY[lastRow] + rowHeights[lastRow] + PAD;
  }

  laidOut.width = maxRowRight + PAD;
  laidOut.height = cursorY;
}

/* ------------------------------------------------------------------------- */
/* Drilled Layered Architectural Tier Band Stack & Orthogonal Band Router    */
/* ------------------------------------------------------------------------- */

/**
 * Detect whether a drilled board's direct children are layered architectural tier
 * containers (e.g. Application / Virtualization / Kernel / Physical Silicon),
 * strictly from hierarchy shape + `layerKind` / `elevationTier` / `category`.
 */
function isLayeredTierStackBoard(
  topLevelEntities: Entity[],
  childrenByParent: Map<string | null, Entity[]>,
): boolean {
  if (topLevelEntities.length < 2 || topLevelEntities.length > 6) return false;
  const containerCount = topLevelEntities.filter(
    (e) => (childrenByParent.get(e.id)?.length ?? 0) > 0,
  ).length;
  if (containerCount < Math.max(2, topLevelEntities.length - 1)) return false;

  const hasElevated = topLevelEntities.some(
    (e) =>
      e.layerKind === 'software-plane' ||
      e.layerKind === 'logical-plane' ||
      e.layerKind === 'protocol-plane' ||
      (e.elevationTier ?? 0) >= 1,
  );
  const hasPhysical = topLevelEntities.some(
    (e) =>
      e.layerKind === 'physical-chassis' ||
      e.layerKind === 'physical-interconnect' ||
      (e.layerKind !== 'software-plane' &&
        e.layerKind !== 'logical-plane' &&
        e.layerKind !== 'protocol-plane' &&
        e.layerKind !== 'compliance-plane' &&
        (e.elevationTier ?? 0) === 0),
  );
  return hasElevated && hasPhysical;
}

interface PlacedBandChildSlot {
  id: string;
  bandIndex: number;
  row: number;
  rowCount: number;
  col: number;
  colCount: number;
  rect: Rect2D;
}

interface PlacedStackBand {
  entity: Entity;
  bandIndex: number;
  bandKind: StackBandKind;
  rect: Rect2D;
  rowYs: number[];
  rowCount: number;
  children: PlacedBandChildSlot[];
}

interface LayeredTierStackPlacement {
  bands: PlacedStackBand[];
  rectsById: Map<string, Rect2D>;
  slotByChildId: Map<string, PlacedBandChildSlot>;
  bandWidth: number;
}

function buildLayeredTierStackPlacement(
  orderedBands: Array<{ entity: Entity; bandKind: StackBandKind; kids: Entity[] }>,
): LayeredTierStackPlacement {
  const rowPlan = orderedBands.map((b) => {
    const n = b.kids.length;
    if (n === 0) return { cols: 1, rows: 1, perRow: [0] };
    if (n <= 4) return { cols: n, rows: 1, perRow: [n] };
    if (n <= 8) {
      const topRow = Math.ceil(n / 2);
      return { cols: topRow, rows: 2, perRow: [topRow, n - topRow] };
    }
    const cols = 4;
    const rows = Math.ceil(n / cols);
    const perRow: number[] = [];
    for (let r = 0; r < rows; r++) {
      perRow.push(Math.min(cols, n - r * cols));
    }
    return { cols, rows, perRow };
  });

  const maxCols = Math.max(3, ...rowPlan.map((p) => p.cols));
  const usableW = maxCols * BAND_BLOCK_W + (maxCols - 1) * BAND_INNER_GAP_X;
  const bandWidth = BAND_PAD_SIDE * 2 + usableW;

  const bands: PlacedStackBand[] = [];
  const rectsById = new Map<string, Rect2D>();
  const slotByChildId = new Map<string, PlacedBandChildSlot>();

  let cursorY = 0;
  orderedBands.forEach((b, bandIndex) => {
    const plan = rowPlan[bandIndex];
    const rows = plan.rows;
    const bandHeight =
      BAND_PAD_TOP +
      rows * BAND_BLOCK_H +
      Math.max(0, rows - 1) * BAND_INNER_GAP_Y +
      BAND_PAD_BOTTOM;

    const bandRect: Rect2D = {
      x: 0,
      y: cursorY,
      width: bandWidth,
      height: bandHeight,
    };
    rectsById.set(b.entity.id, bandRect);

    const rowYs: number[] = [];
    const placedChildren: PlacedBandChildSlot[] = [];

    let childCursor = 0;
    for (let r = 0; r < rows; r++) {
      const rowY = cursorY + BAND_PAD_TOP + r * (BAND_BLOCK_H + BAND_INNER_GAP_Y);
      rowYs.push(rowY);
      const countInRow = plan.perRow[r] ?? 0;
      if (countInRow <= 0) continue;

      const rowGap =
        countInRow > 1
          ? Math.min(64, Math.max(BAND_INNER_GAP_X, (usableW - countInRow * BAND_BLOCK_W) / (countInRow - 1)))
          : 0;
      const rowContentW = countInRow * BAND_BLOCK_W + Math.max(0, countInRow - 1) * rowGap;
      const startX = BAND_PAD_SIDE + (usableW - rowContentW) * 0.5;

      for (let c = 0; c < countInRow; c++) {
        const kid = b.kids[childCursor++];
        if (!kid) break;
        const childRect: Rect2D = {
          x: startX + c * (BAND_BLOCK_W + rowGap),
          y: rowY,
          width: BAND_BLOCK_W,
          height: BAND_BLOCK_H,
        };
        rectsById.set(kid.id, childRect);
        const slot: PlacedBandChildSlot = {
          id: kid.id,
          bandIndex,
          row: r,
          rowCount: rows,
          col: c,
          colCount: countInRow,
          rect: childRect,
        };
        placedChildren.push(slot);
        slotByChildId.set(kid.id, slot);
      }
    }

    bands.push({
      entity: b.entity,
      bandIndex,
      bandKind: b.bandKind,
      rect: bandRect,
      rowYs,
      rowCount: rows,
      children: placedChildren,
    });

    cursorY += bandHeight + BAND_STACK_GAP_Y;
  });

  return { bands, rectsById, slotByChildId, bandWidth };
}

/**
 * Route edges across and within stacked horizontal tier bands cleanly via inter-band
 * corridors, intra-band row gutters, and dedicated left/right vertical express rails
 * for multi-band hops so traces NEVER slash through unrelated child blocks.
 */
function routeLayeredBandEdges<T extends { elkId: string; source: string; target: string }>(
  preparedEdges: T[],
  placement: LayeredTierStackPlacement,
): Map<string, IsoPoint[]> {
  const { bands, rectsById, slotByChildId, bandWidth } = placement;
  const routedById = new Map<string, IsoPoint[]>();

  const corridorLaneCount = new Map<string, number>();
  const nextLane = (key: string): number => {
    const n = corridorLaneCount.get(key) ?? 0;
    corridorLaneCount.set(key, n + 1);
    return n;
  };

  const portCountBySide = new Map<string, number>();
  const allocPortFrac = (nodeId: string, side: 'top' | 'bottom' | 'left' | 'right'): number => {
    const key = `${nodeId}::${side}`;
    const idx = portCountBySide.get(key) ?? 0;
    portCountBySide.set(key, idx + 1);
    const pattern = [0.5, 0.32, 0.68, 0.22, 0.78, 0.41, 0.59];
    return pattern[idx % pattern.length];
  };

  const interBandMidY = (upperBandIdx: number): number => {
    const upper = bands[upperBandIdx];
    const lower = bands[upperBandIdx + 1];
    if (upper && lower) {
      return (upper.rect.y + upper.rect.height + lower.rect.y) * 0.5;
    }
    return upper ? upper.rect.y + upper.rect.height + BAND_STACK_GAP_Y * 0.5 : 0;
  };

  // Find a vertical gutter X inside a band clear of blocks in row `blockedRow`
  const pickClearBandExitX = (slot: PlacedBandChildSlot, preferCenterX: number): number => {
    const band = bands[slot.bandIndex];
    if (!band) return slot.rect.x + slot.rect.width * 0.5;
    const otherRowBlocks = band.children
      .filter((ch) => ch.row !== slot.row)
      .sort((a, b) => a.rect.x - b.rect.x);
    if (otherRowBlocks.length === 0) return preferCenterX;

    const candidates: number[] = [
      BAND_PAD_SIDE * 0.48,
      bandWidth - BAND_PAD_SIDE * 0.48,
    ];
    for (let i = 0; i < otherRowBlocks.length - 1; i++) {
      candidates.push((otherRowBlocks[i].rect.x + otherRowBlocks[i].rect.width + otherRowBlocks[i + 1].rect.x) * 0.5);
    }
    let best = candidates[0];
    let bestDist = Number.POSITIVE_INFINITY;
    for (const cx of candidates) {
      const d = Math.abs(cx - preferCenterX);
      if (d < bestDist) {
        bestDist = d;
        best = cx;
      }
    }
    return best;
  };

  for (const edge of preparedEdges) {
    const sRect = rectsById.get(edge.source);
    const tRect = rectsById.get(edge.target);
    if (!sRect || !tRect) continue;

    const sSlot = slotByChildId.get(edge.source);
    const tSlot = slotByChildId.get(edge.target);

    // Fallback if either endpoint is a band zone itself
    if (!sSlot || !tSlot) {
      const sCx = sRect.x + sRect.width * 0.5;
      const tCx = tRect.x + tRect.width * 0.5;
      const goingDown = sRect.y <= tRect.y;
      const sy = goingDown ? sRect.y + sRect.height : sRect.y;
      const ty = goingDown ? tRect.y : tRect.y + tRect.height;
      const midY = (sy + ty) * 0.5;
      routedById.set(edge.elkId, [
        { x: sCx, y: sy },
        { x: sCx, y: midY },
        { x: tCx, y: midY },
        { x: tCx, y: ty },
      ]);
      continue;
    }

    // 1. Intra-band edge (same horizontal tier band)
    if (sSlot.bandIndex === tSlot.bandIndex) {
      const band = bands[sSlot.bandIndex];
      const lane = nextLane(`intra:${sSlot.bandIndex}:${sSlot.row}-${tSlot.row}`);
      const shift = ((lane % 5) - 2) * 5.5;

      if (sSlot.row === tSlot.row && Math.abs(sSlot.col - tSlot.col) === 1) {
        const leftToRight = sSlot.col < tSlot.col;
        const sx = leftToRight ? sRect.x + sRect.width : sRect.x;
        const tx = leftToRight ? tRect.x : tRect.x + tRect.width;
        const sy = sRect.y + sRect.height * allocPortFrac(edge.source, leftToRight ? 'right' : 'left');
        const ty = tRect.y + tRect.height * allocPortFrac(edge.target, leftToRight ? 'left' : 'right');
        const midX = (sx + tx) * 0.5 + shift * 0.5;
        routedById.set(edge.elkId, [
          { x: sx, y: sy },
          { x: midX, y: sy },
          { x: midX, y: ty },
          { x: tx, y: ty },
        ]);
      } else if (sSlot.row !== tSlot.row) {
        const upper = sSlot.row < tSlot.row ? sSlot : tSlot;
        const lower = sSlot.row < tSlot.row ? tSlot : sSlot;
        const gutterY =
          (upper.rect.y + upper.rect.height + lower.rect.y) * 0.5 + shift * 0.75;
        const ux = upper.rect.x + upper.rect.width * allocPortFrac(upper.id, 'bottom');
        const lx = lower.rect.x + lower.rect.width * allocPortFrac(lower.id, 'top');
        const pts: IsoPoint[] = [
          { x: ux, y: upper.rect.y + upper.rect.height },
          { x: ux, y: gutterY },
          { x: lx, y: gutterY },
          { x: lx, y: lower.rect.y },
        ];
        routedById.set(edge.elkId, sSlot === upper ? pts : pts.reverse());
      } else {
        // Same row, non-adjacent columns: hop cleanly via intra-band horizontal channel
        const useBelow = sSlot.row < band.rowCount - 1;
        const channelY = useBelow
          ? sRect.y + sRect.height + BAND_INNER_GAP_Y * 0.42 + shift * 0.7
          : sRect.y - 12 + shift * 0.45;
        const sy = useBelow ? sRect.y + sRect.height : sRect.y;
        const ty = useBelow ? tRect.y + tRect.height : tRect.y;
        const sx = sRect.x + sRect.width * allocPortFrac(edge.source, useBelow ? 'bottom' : 'top');
        const tx = tRect.x + tRect.width * allocPortFrac(edge.target, useBelow ? 'bottom' : 'top');
        routedById.set(edge.elkId, [
          { x: sx, y: sy },
          { x: sx, y: channelY },
          { x: tx, y: channelY },
          { x: tx, y: ty },
        ]);
      }
      continue;
    }

    // 2. Inter-band edge: orient upper -> lower
    const swapped = sSlot.bandIndex > tSlot.bandIndex;
    const upper = swapped ? tSlot : sSlot;
    const lower = swapped ? sSlot : tSlot;
    const bandDelta = lower.bandIndex - upper.bandIndex;

    if (bandDelta === 1) {
      // Adjacent horizontal bands: route through the dedicated inter-band highway corridor
      const lane = nextLane(`corridor:${upper.bandIndex}`);
      const laneOffset = ((lane % 7) - 3) * 5.8;
      const corridorY = interBandMidY(upper.bandIndex) + laneOffset;

      const uPortX = upper.rect.x + upper.rect.width * allocPortFrac(upper.id, 'bottom');
      const lPortX = lower.rect.x + lower.rect.width * allocPortFrac(lower.id, 'top');

      const pts: IsoPoint[] = [{ x: uPortX, y: upper.rect.y + upper.rect.height }];

      // If `upper` is NOT on the bottom row of its band, weave cleanly around the row below it
      if (upper.row < upper.rowCount - 1) {
        const intraGutterY =
          upper.rect.y + upper.rect.height + BAND_INNER_GAP_Y * 0.46 + (lane % 3 - 1) * 4;
        const exitX = pickClearBandExitX(upper, (uPortX + lPortX) * 0.5);
        pts.push(
          { x: uPortX, y: intraGutterY },
          { x: exitX, y: intraGutterY },
          { x: exitX, y: corridorY },
        );
      } else {
        pts.push({ x: uPortX, y: corridorY });
      }

      // If `lower` is NOT on the top row of its band, weave cleanly around the row above it
      if (lower.row > 0) {
        const entryX = pickClearBandExitX(lower, lPortX);
        const intraGutterY = lower.rect.y - BAND_INNER_GAP_Y * 0.46 + (lane % 3 - 1) * 4;
        pts.push(
          { x: entryX, y: corridorY },
          { x: entryX, y: intraGutterY },
          { x: lPortX, y: intraGutterY },
          { x: lPortX, y: lower.rect.y },
        );
      } else {
        pts.push({ x: lPortX, y: corridorY }, { x: lPortX, y: lower.rect.y });
      }

      routedById.set(edge.elkId, swapped ? pts.reverse() : pts);
    } else {
      // Non-adjacent bands (skip >= 1 band): route via clean Left or Right vertical express bus rail
      const avgX = (upper.rect.x + upper.rect.width * 0.5 + lower.rect.x + lower.rect.width * 0.5) * 0.5;
      const useRightRail = avgX >= bandWidth * 0.5;
      const railSide = useRightRail ? 'right' : 'left';
      const railIdx = nextLane(`express:${railSide}`);
      const railX = useRightRail
        ? bandWidth + 28 + (railIdx % 6) * 11
        : -28 - (railIdx % 6) * 11;

      const uCorridorY =
        upper.row < upper.rowCount - 1
          ? upper.rect.y + upper.rect.height + BAND_INNER_GAP_Y * 0.5 + ((railIdx % 3) - 1) * 4
          : interBandMidY(upper.bandIndex) - 14 + (railIdx % 4) * 5;
      const lCorridorY =
        lower.row > 0
          ? lower.rect.y - BAND_INNER_GAP_Y * 0.5 + ((railIdx % 3) - 1) * 4
          : interBandMidY(lower.bandIndex - 1) + 12 - (railIdx % 4) * 5;

      const uPortX = upper.rect.x + upper.rect.width * allocPortFrac(upper.id, 'bottom');
      const lPortX = lower.rect.x + lower.rect.width * allocPortFrac(lower.id, 'top');

      const pts: IsoPoint[] = [
        { x: uPortX, y: upper.rect.y + upper.rect.height },
        { x: uPortX, y: uCorridorY },
        { x: railX, y: uCorridorY },
        { x: railX, y: lCorridorY },
        { x: lPortX, y: lCorridorY },
        { x: lPortX, y: lower.rect.y },
      ];
      routedById.set(edge.elkId, swapped ? pts.reverse() : pts);
    }
  }

  return routedById;
}

interface StackedFloorPlacement extends LayeredTierStackPlacement {
  floorHeight: number;
  floorCount: number;
  floorLevelByBandIndex: number[];
  floorGuideCorners: IsoPoint[];
}

/**
 * Z-Stacked Isometric Floor placement for layered tier boards (e.g. Host L2 in Isometric 3D):
 * All N tier floors share an identical compact 2D footprint (`floorW x floorH`) and separate
 * vertically via `computeStackFloorLiftY` so Physical Silicon sits solid at Z=0 while Kernel,
 * Virtualization/Tenancy, and Application hover above as translucent glass decks.
 * Uses left-aligned dx=178, dy=96 grid so EVERY pair of block callout pills clears by >=41px isoY!
 */
function buildStackedFloorTierPlacement(
  orderedBands: Array<{ entity: Entity; bandKind: StackBandKind; kids: Entity[] }>,
): StackedFloorPlacement {
  const floorCount = orderedBands.length;
  const rowPlan = orderedBands.map((b) => {
    const n = b.kids.length;
    if (n === 0) return { cols: 1, rows: 1, perRow: [0] };
    if (n <= 4) return { cols: n, rows: 1, perRow: [n] };
    if (n <= 8) {
      const topRow = Math.ceil(n / 2);
      return { cols: topRow, rows: 2, perRow: [topRow, n - topRow] };
    }
    const cols = 4;
    const rows = Math.ceil(n / cols);
    const perRow: number[] = [];
    for (let r = 0; r < rows; r++) {
      perRow.push(Math.min(cols, n - r * cols));
    }
    return { cols, rows, perRow };
  });

  const maxCols = Math.max(3, ...rowPlan.map((p) => p.cols));
  const maxRows = Math.max(1, ...rowPlan.map((p) => p.rows));
  const usableW = maxCols * STACK_FLOOR_BLOCK_W + (maxCols - 1) * STACK_FLOOR_GAP_X;
  const floorW = STACK_FLOOR_PAD_SIDE * 2 + usableW;
  const floorH =
    maxRows === 1
      ? STACK_FLOOR_PAD_TOP + STACK_FLOOR_BLOCK_H_1ROW + STACK_FLOOR_PAD_BOTTOM + 26
      : STACK_FLOOR_PAD_TOP +
        maxRows * STACK_FLOOR_BLOCK_H_2ROW +
        (maxRows - 1) * STACK_FLOOR_GAP_Y +
        STACK_FLOOR_PAD_BOTTOM;

  const bands: PlacedStackBand[] = [];
  const rectsById = new Map<string, Rect2D>();
  const slotByChildId = new Map<string, PlacedBandChildSlot>();
  const floorLevelByBandIndex: number[] = [];

  orderedBands.forEach((b, bandIndex) => {
    const plan = rowPlan[bandIndex];
    const rows = plan.rows;
    const floorLevel = floorCount - 1 - bandIndex;
    floorLevelByBandIndex.push(floorLevel);

    const bandRect: Rect2D = { x: 0, y: 0, width: floorW, height: floorH };
    rectsById.set(b.entity.id, bandRect);

    const blockH = rows === 1 ? STACK_FLOOR_BLOCK_H_1ROW : STACK_FLOOR_BLOCK_H_2ROW;
    const totalRowsH = rows * blockH + Math.max(0, rows - 1) * STACK_FLOOR_GAP_Y;
    const topStartY =
      rows === 1
        ? Math.round((floorH - totalRowsH) * 0.5)
        : STACK_FLOOR_PAD_TOP;

    const rowYs: number[] = [];
    const placedChildren: PlacedBandChildSlot[] = [];

    let childCursor = 0;
    for (let r = 0; r < rows; r++) {
      const rowY = topStartY + r * (blockH + STACK_FLOOR_GAP_Y);
      rowYs.push(rowY);
      const countInRow = plan.perRow[r] ?? 0;
      if (countInRow <= 0) continue;

      // Keep strict left-aligned column pitch (dx=178) on 2-row floors so diagonal pairs clear by >=41px isoY;
      // center gracefully on 1-row floors when fewer than maxCols blocks exist.
      const rowGap =
        rows === 1 && countInRow > 1 && countInRow < maxCols
          ? Math.min(54, Math.max(STACK_FLOOR_GAP_X, (usableW - countInRow * STACK_FLOOR_BLOCK_W) / (countInRow - 1)))
          : STACK_FLOOR_GAP_X;
      const rowContentW = countInRow * STACK_FLOOR_BLOCK_W + Math.max(0, countInRow - 1) * rowGap;
      const startX =
        rows === 1
          ? STACK_FLOOR_PAD_SIDE + (usableW - rowContentW) * 0.5
          : STACK_FLOOR_PAD_SIDE;

      for (let c = 0; c < countInRow; c++) {
        const kid = b.kids[childCursor++];
        if (!kid) break;
        const childRect: Rect2D = {
          x: startX + c * (STACK_FLOOR_BLOCK_W + rowGap),
          y: rowY,
          width: STACK_FLOOR_BLOCK_W,
          height: blockH,
        };
        rectsById.set(kid.id, childRect);
        const slot: PlacedBandChildSlot = {
          id: kid.id,
          bandIndex,
          row: r,
          rowCount: rows,
          col: c,
          colCount: countInRow,
          rect: childRect,
        };
        placedChildren.push(slot);
        slotByChildId.set(kid.id, slot);
      }
    }

    bands.push({
      entity: b.entity,
      bandIndex,
      bandKind: b.bandKind,
      rect: bandRect,
      rowYs,
      rowCount: rows,
      children: placedChildren,
    });
  });

  const floorGuideCorners: IsoPoint[] = [
    { x: 0, y: 0 },
    { x: floorW, y: 0 },
    { x: floorW, y: floorH },
    { x: 0, y: floorH },
  ];

  return {
    bands,
    rectsById,
    slotByChildId,
    bandWidth: floorW,
    floorHeight: floorH,
    floorCount,
    floorLevelByBandIndex,
    floorGuideCorners,
  };
}

/**
 * Route individual edges on Z-stacked isometric floors with explicit per-waypoint floor levels:
 * - Intra-floor edges stay flat on their floor's deck through orthogonal gutters.
 * - Adjacent inter-floor edges exit the upper floor's front rim (u, floorH), drop PURE VERTICALLY
 *   across the open-sky gallery onto the lower floor's back rim (u - floorH, 0), and run cleanly to target.
 * - Multi-floor skip edges step out to the right exterior vertical express shaft so they never pierce middle floors.
 */
function routeStackedFloorEdges<T extends { elkId: string; source: string; target: string }>(
  preparedEdges: T[],
  placement: StackedFloorPlacement,
): {
  points2DById: Map<string, IsoPoint[]>;
  riserWaypointsById: Map<string, Array<{ pt: IsoPoint; floorLevel: number }>>;
} {
  const { bands, rectsById, slotByChildId, bandWidth, floorHeight, floorLevelByBandIndex } = placement;
  const points2DById = new Map<string, IsoPoint[]>();
  const riserWaypointsById = new Map<string, Array<{ pt: IsoPoint; floorLevel: number }>>();

  const laneCounters = new Map<string, number>();
  const nextLane = (key: string): number => {
    const n = laneCounters.get(key) ?? 0;
    laneCounters.set(key, n + 1);
    return n;
  };

  for (const edge of preparedEdges) {
    const sRect = rectsById.get(edge.source);
    const tRect = rectsById.get(edge.target);
    if (!sRect || !tRect) continue;

    const sSlot = slotByChildId.get(edge.source);
    const tSlot = slotByChildId.get(edge.target);
    if (!sSlot || !tSlot) continue;

    const sFloor = floorLevelByBandIndex[sSlot.bandIndex] ?? 0;
    const tFloor = floorLevelByBandIndex[tSlot.bandIndex] ?? 0;

    // 1. Intra-floor edge (flat on sFloor)
    if (sSlot.bandIndex === tSlot.bandIndex) {
      const lane = nextLane(`sfloor-intra:${sSlot.bandIndex}:${sSlot.row}-${tSlot.row}`);
      const shift = ((lane % 5) - 2) * 4.5;
      let pts2D: IsoPoint[];

      if (sSlot.row === tSlot.row && Math.abs(sSlot.col - tSlot.col) === 1) {
        const l2r = sSlot.col < tSlot.col;
        const sx = l2r ? sRect.x + sRect.width : sRect.x;
        const tx = l2r ? tRect.x : tRect.x + tRect.width;
        const sy = sRect.y + sRect.height * 0.5 + shift;
        const ty = tRect.y + tRect.height * 0.5 + shift;
        const midX = (sx + tx) * 0.5;
        pts2D = [
          { x: sx, y: sy },
          { x: midX, y: sy },
          { x: midX, y: ty },
          { x: tx, y: ty },
        ];
      } else if (sSlot.row !== tSlot.row) {
        const upper = sSlot.row < tSlot.row ? sSlot : tSlot;
        const lower = sSlot.row < tSlot.row ? tSlot : sSlot;
        const gutterY = (upper.rect.y + upper.rect.height + lower.rect.y) * 0.5 + shift;
        const ux = upper.rect.x + upper.rect.width * 0.5 + shift;
        const lx = lower.rect.x + lower.rect.width * 0.5 + shift;
        const raw: IsoPoint[] = [
          { x: ux, y: upper.rect.y + upper.rect.height },
          { x: ux, y: gutterY },
          { x: lx, y: gutterY },
          { x: lx, y: lower.rect.y },
        ];
        pts2D = sSlot === upper ? raw : raw.reverse();
      } else {
        const band = bands[sSlot.bandIndex];
        const useBelow = sSlot.row < band.rowCount - 1;
        const chY = useBelow
          ? sRect.y + sRect.height + STACK_FLOOR_GAP_Y * 0.48 + shift * 0.7
          : Math.max(4, sRect.y - 6) + shift * 0.4;
        const sy = useBelow ? sRect.y + sRect.height : sRect.y;
        const ty = useBelow ? tRect.y + tRect.height : tRect.y;
        const sx = sRect.x + sRect.width * 0.5 + shift;
        const tx = tRect.x + tRect.width * 0.5 + shift;
        pts2D = [
          { x: sx, y: sy },
          { x: sx, y: chY },
          { x: tx, y: chY },
          { x: tx, y: ty },
        ];
      }

      points2DById.set(edge.elkId, pts2D);
      riserWaypointsById.set(
        edge.elkId,
        pts2D.map((p) => ({ pt: toIso(p.x, p.y, EDGE_ELEVATION_Z), floorLevel: sFloor })),
      );
      continue;
    }

    // 2. Inter-floor edge: orient upper (higher floorLevel, smaller bandIndex) -> lower
    const swapped = sFloor < tFloor;
    const upper = swapped ? tSlot : sSlot;
    const lower = swapped ? sSlot : tSlot;
    const fUpper = swapped ? tFloor : sFloor;
    const fLower = swapped ? sFloor : tFloor;
    const floorDelta = fUpper - fLower;

    const uCx = upper.rect.x + upper.rect.width * 0.5;
    const uCy = upper.rect.y + upper.rect.height * 0.5;
    const lCx = lower.rect.x + lower.rect.width * 0.5;
    const lCy = lower.rect.y + lower.rect.height * 0.5;

    let waypoints: Array<{ p2d: IsoPoint; floorLevel: number }>;

    if (floorDelta === 1) {
      // Adjacent floors: exit upper front edge at (u, floorH) -> PURE VERTICAL drop -> enter lower back edge (u - floorH, 0)
      const lane = nextLane(`adj:${fUpper}-${fLower}`);
      const jitter = ((lane % 5) - 2) * 14;
      const desiredU = (uCx + (lCx + floorHeight)) * 0.5 + jitter;
      const dockU = Math.max(floorHeight + 22, Math.min(bandWidth - 22, desiredU));
      const lowerDockX = dockU - floorHeight;

      const uExitY = upper.rect.y + upper.rect.height;
      const uGutterY =
        upper.row < upper.rowCount - 1
          ? uExitY + STACK_FLOOR_GAP_Y * 0.5
          : floorHeight - 4;
      const lEntryGutterY = lower.row > 0 ? lower.rect.y - STACK_FLOOR_GAP_Y * 0.5 : 4;

      waypoints = [
        { p2d: { x: uCx, y: uExitY }, floorLevel: fUpper },
        { p2d: { x: uCx, y: uGutterY }, floorLevel: fUpper },
        { p2d: { x: dockU, y: uGutterY }, floorLevel: fUpper },
        { p2d: { x: dockU, y: floorHeight }, floorLevel: fUpper },
        // Pure vertical drop in open-sky gallery: toIso(dockU, floorH).x === toIso(dockU - floorH, 0).x!
        { p2d: { x: lowerDockX, y: 0 }, floorLevel: fLower },
        { p2d: { x: lowerDockX, y: lEntryGutterY }, floorLevel: fLower },
        { p2d: { x: lCx, y: lEntryGutterY }, floorLevel: fLower },
        { p2d: { x: lCx, y: lower.rect.y }, floorLevel: fLower },
      ];
    } else {
      // Multi-floor skip (>= 2 floors): route out to right exterior vertical shaft so trace never pierces middle floors
      const lane = nextLane(`skip:${fUpper}-${fLower}`);
      const shaftX = bandWidth + 24 + (lane % 6) * 16;
      const shaftY = Math.max(24, Math.min(floorHeight - 24, (uCy + lCy) * 0.5));
      waypoints = [
        { p2d: { x: upper.rect.x + upper.rect.width, y: uCy }, floorLevel: fUpper },
        { p2d: { x: shaftX, y: uCy }, floorLevel: fUpper },
        { p2d: { x: shaftX, y: shaftY }, floorLevel: fUpper },
        // Pure vertical exterior drop at identical (shaftX, shaftY)
        { p2d: { x: shaftX, y: shaftY }, floorLevel: fLower },
        { p2d: { x: shaftX, y: lCy }, floorLevel: fLower },
        { p2d: { x: lower.rect.x + lower.rect.width, y: lCy }, floorLevel: fLower },
      ];
    }

    if (swapped) waypoints.reverse();

    // Collapse redundant consecutive identical (p2d, floorLevel) points
    const cleaned: Array<{ p2d: IsoPoint; floorLevel: number }> = [];
    for (const wp of waypoints) {
      const prev = cleaned[cleaned.length - 1];
      if (
        !prev ||
        prev.floorLevel !== wp.floorLevel ||
        Math.hypot(prev.p2d.x - wp.p2d.x, prev.p2d.y - wp.p2d.y) > 0.5
      ) {
        cleaned.push(wp);
      }
    }

    points2DById.set(
      edge.elkId,
      cleaned.map((w) => w.p2d),
    );
    riserWaypointsById.set(
      edge.elkId,
      cleaned.map((w) => ({
        pt: toIso(w.p2d.x, w.p2d.y, EDGE_ELEVATION_Z),
        floorLevel: w.floorLevel,
      })),
    );
  }

  return { points2DById, riserWaypointsById };
}

/**
 * Aggregate all inter-band buses on a layered tier board into ONE clean trunk edge per
 * `(upperBandIndex, lowerBandIndex, wireFamilyId)` carrying every underlying bus & a `×N` badge.
 * Works seamlessly for BOTH Z-stacked isometric floors (vertical risers) and Top-Down horizontal bands!
 */
function buildLayeredTierTrunks<
  T extends {
    source: string;
    target: string;
    buses: BusLink[];
    endpointNodeIds: string[];
  },
>(
  preparedEdges: T[],
  placement: LayeredTierStackPlacement,
  stackedInfo: StackedFloorPlacement | null,
): IsoLayoutEdge[] {
  const { bands, slotByChildId, bandWidth } = placement;

  interface TrunkBucket {
    upperBandIdx: number;
    lowerBandIdx: number;
    familyId: string;
    buses: BusLink[];
    busIdSet: Set<string>;
    endpointSet: Set<string>;
    hasDown: boolean;
    hasUp: boolean;
  }

  const buckets = new Map<string, TrunkBucket>();

  const bandIndexOfNode = (nodeId: string): number | null => {
    const slot = slotByChildId.get(nodeId);
    if (slot) return slot.bandIndex;
    const band = bands.find((b) => b.entity.id === nodeId);
    return band ? band.bandIndex : null;
  };

  for (const edge of preparedEdges) {
    const sb = bandIndexOfNode(edge.source);
    const tb = bandIndexOfNode(edge.target);
    if (sb === null || tb === null || sb === tb) continue;

    const upperIdx = Math.min(sb, tb);
    const lowerIdx = Math.max(sb, tb);

    for (const bus of edge.buses) {
      const fam = resolveWireStyleFamily(bus, 'light');
      const key = `${upperIdx}:${lowerIdx}:${fam.id}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          upperBandIdx: upperIdx,
          lowerBandIdx: lowerIdx,
          familyId: fam.id,
          buses: [],
          busIdSet: new Set<string>(),
          endpointSet: new Set<string>([
            bands[upperIdx].entity.id,
            bands[lowerIdx].entity.id,
          ]),
          hasDown: false,
          hasUp: false,
        };
        buckets.set(key, bucket);
      }
      if (!bucket.busIdSet.has(bus.id)) {
        bucket.busIdSet.add(bus.id);
        bucket.buses.push(bus);
      }
      if (sb < tb) bucket.hasDown = true;
      else bucket.hasUp = true;
      for (const ep of edge.endpointNodeIds) bucket.endpointSet.add(ep);
    }
  }

  // Group buckets by (upperBandIdx, lowerBandIdx) so multiple wire families stagger cleanly side-by-side
  const byPair = new Map<string, TrunkBucket[]>();
  const familyOrder: Record<string, number> = {
    'pcie-data': 0,
    'memory-soc': 1,
    'flash-media': 2,
    'control-ipc': 3,
    'oob-sideband': 4,
    'security-crypto': 5,
    'power-rail': 6,
  };

  for (const b of buckets.values()) {
    const pairKey = `${b.upperBandIdx}:${b.lowerBandIdx}`;
    const list = byPair.get(pairKey) ?? [];
    list.push(b);
    byPair.set(pairKey, list);
  }
  for (const list of byPair.values()) {
    list.sort(
      (a, b) =>
        (familyOrder[a.familyId] ?? 99) - (familyOrder[b.familyId] ?? 99) ||
        b.buses.length - a.buses.length,
    );
  }

  const trunks: IsoLayoutEdge[] = [];
  let skipShaftIdx = 0;

  const sortedPairKeys = [...byPair.keys()].sort();
  for (const pairKey of sortedPairKeys) {
    const list = byPair.get(pairKey)!;
    const upperIdx = list[0].upperBandIdx;
    const lowerIdx = list[0].lowerBandIdx;
    const bandDelta = lowerIdx - upperIdx;
    const upperBand = bands[upperIdx];
    const lowerBand = bands[lowerIdx];

    list.forEach((bucket, famIdx) => {
      const sortedBuses = [...bucket.buses].sort(
        (a, b) =>
          (a.interconnectType ? 0 : 1) - (b.interconnectType ? 0 : 1) ||
          planeRank(a.plane) - planeRank(b.plane) ||
          a.label.localeCompare(b.label),
      );
      const rep = sortedBuses[0];
      const planeCounts: Partial<Record<PlaneId, number>> = {};
      for (const b of sortedBuses) {
        planeCounts[b.plane] = (planeCounts[b.plane] ?? 0) + 1;
      }
      const dominantPlane = (Object.keys(planeCounts) as PlaneId[]).sort(
        (p, q) => (planeCounts[q] ?? 0) - (planeCounts[p] ?? 0) || planeRank(p) - planeRank(q),
      )[0];
      const medium = resolveBusMedium(rep);
      const fam = resolveWireStyleFamily(rep, 'light');

      let points2D: IsoPoint[];
      let pointsIso: IsoPoint[];
      let labelAnchorIso: IsoPoint;
      let floorRiserWaypoints: Array<{ pt: IsoPoint; floorLevel: number }> | undefined;
      let isExteriorRiser = false;
      let trunkLabelOffsetY = 0;
      let sourceFloorLevel: number | undefined;
      let targetFloorLevel: number | undefined;

      if (stackedInfo) {
        const fUpper = stackedInfo.floorLevelByBandIndex[upperIdx] ?? 0;
        const fLower = stackedInfo.floorLevelByBandIndex[lowerIdx] ?? 0;
        sourceFloorLevel = fUpper;
        targetFloorLevel = fLower;

        if (bandDelta === 1) {
          // Dedicated right-exterior inner vertical riser spine anchored near North-East corner
          // (isoX >= 665, clearing East block pills like VHOST BACKEND / HOST BMC by >70px!)
          const shaftX = bandWidth + 62 + famIdx * 42;
          const dockY = 18 + (famIdx % 2) * 14;
          trunkLabelOffsetY = list.length > 1 ? (famIdx - (list.length - 1) * 0.5) * 32 : 0;

          const pInTop2D: IsoPoint = { x: bandWidth, y: dockY };
          const pOutTop2D: IsoPoint = { x: shaftX, y: dockY };
          const pOutBot2D: IsoPoint = { x: shaftX, y: dockY };
          const pInBot2D: IsoPoint = { x: bandWidth, y: dockY };

          const pInTopIso = toIso(pInTop2D.x, pInTop2D.y, 2);
          const pOutTopIso = toIso(pOutTop2D.x, pOutTop2D.y, 2);
          const pOutBotIso = toIso(pOutBot2D.x, pOutBot2D.y, 2);
          const pInBotIso = toIso(pInBot2D.x, pInBot2D.y, 2);

          points2D = [pInTop2D, pOutTop2D, pOutBot2D, pInBot2D];
          pointsIso = [pInTopIso, pOutTopIso, pOutBotIso, pInBotIso];
          floorRiserWaypoints = [
            { pt: pInTopIso, floorLevel: fUpper },
            { pt: pOutTopIso, floorLevel: fUpper },
            { pt: pOutBotIso, floorLevel: fLower },
            { pt: pInBotIso, floorLevel: fLower },
          ];
          labelAnchorIso = { x: pOutTopIso.x, y: pOutTopIso.y };
        } else {
          // Outer right-wing vertical express riser spine strictly to the right of inner adjacent risers
          isExteriorRiser = true;
          const shaftLane = skipShaftIdx++;
          const shaftX = bandWidth + 152 + shaftLane * 34;
          const dockY = Math.max(12, Math.min(44, 14 + (shaftLane % 3) * 12));
          // Stagger parallel exterior shaft badges vertically so two shafts spanning the same floor pair never collide
          trunkLabelOffsetY = list.length > 1 ? (famIdx - (list.length - 1) * 0.5) * 38 : 0;
          const pInTop2D: IsoPoint = { x: bandWidth, y: dockY };
          const pOutTop2D: IsoPoint = { x: shaftX, y: dockY };
          const pOutBot2D: IsoPoint = { x: shaftX, y: dockY };
          const pInBot2D: IsoPoint = { x: bandWidth, y: dockY };

          const pInTopIso = toIso(pInTop2D.x, pInTop2D.y, 2);
          const pOutTopIso = toIso(pOutTop2D.x, pOutTop2D.y, 2);
          const pOutBotIso = toIso(pOutBot2D.x, pOutBot2D.y, 2);
          const pInBotIso = toIso(pInBot2D.x, pInBot2D.y, 2);

          points2D = [pInTop2D, pOutTop2D, pOutBot2D, pInBot2D];
          pointsIso = [pInTopIso, pOutTopIso, pOutBotIso, pInBotIso];
          floorRiserWaypoints = [
            { pt: pInTopIso, floorLevel: fUpper },
            { pt: pOutTopIso, floorLevel: fUpper },
            { pt: pOutBotIso, floorLevel: fLower },
            { pt: pInBotIso, floorLevel: fLower },
          ];
          labelAnchorIso = { x: pOutTopIso.x, y: pOutTopIso.y };
        }
      } else {
        // Top-Down PCB Horizontal Bands: crisp vertical highway trunk or exterior side bus rail
        if (bandDelta === 1) {
          const spanMinX = bandWidth * 0.22;
          const spanMaxX = bandWidth * 0.78;
          const frac = list.length === 1 ? 0.5 : (famIdx + 0.5) / list.length;
          const trunkX = spanMinX + (spanMaxX - spanMinX) * frac;
          const yTop = upperBand.rect.y + upperBand.rect.height;
          const yBot = lowerBand.rect.y;
          points2D = [
            { x: trunkX, y: yTop },
            { x: trunkX, y: yBot },
          ];
          pointsIso = points2D.map((p) => toIso(p.x, p.y, EDGE_ELEVATION_Z));
          labelAnchorIso = toIso(trunkX, (yTop + yBot) * 0.5, EDGE_ELEVATION_Z);
        } else {
          const railLane = skipShaftIdx++;
          const useRight = railLane % 2 === 0;
          const sideSlot = Math.floor(railLane / 2);
          const railX = useRight
            ? bandWidth + 26 + sideSlot * 24
            : -26 - sideSlot * 24;
          const dockX = useRight ? bandWidth : 0;
          const yTop = upperBand.rect.y + upperBand.rect.height * 0.62;
          const yBot = lowerBand.rect.y + lowerBand.rect.height * 0.38;
          points2D = [
            { x: dockX, y: yTop },
            { x: railX, y: yTop },
            { x: railX, y: yBot },
            { x: dockX, y: yBot },
          ];
          pointsIso = points2D.map((p) => toIso(p.x, p.y, EDGE_ELEVATION_Z));
          labelAnchorIso = toIso(railX, (yTop + yBot) * 0.5, EDGE_ELEVATION_Z);
        }
      }

      const trunkLabel =
        sortedBuses.length > 1
          ? fam.shortLabel
          : formatBusInterconnectBadge(rep, 18);

      trunks.push({
        id: `trunk:${upperIdx}-${lowerIdx}:${bucket.familyId}`,
        bus: rep,
        buses: sortedBuses,
        busIds: sortedBuses.map((b) => b.id),
        count: sortedBuses.length,
        dominantPlane,
        planeCounts,
        bidirectional: bucket.hasDown && bucket.hasUp,
        interconnectBadge: trunkLabel,
        medium,
        sourceVisibleId: upperBand.entity.id,
        targetVisibleId: lowerBand.entity.id,
        endpointNodeIds: [...bucket.endpointSet],
        points2D,
        pointsIso,
        svgPath: pointsToSvgPath(pointsIso, false),
        labelAnchorIso,
        labelHiddenByCollision: false,
        isTierTrunk: true,
        isLayeredBoardEdge: true,
        isIntraBandEdge: false,
        wireFamilyId: bucket.familyId,
        sourceBandIndex: upperIdx,
        targetBandIndex: lowerIdx,
        sourceFloorLevel,
        targetFloorLevel,
        stackFloorHeight: stackedInfo?.floorHeight,
        floorRiserWaypoints,
        isExteriorRiser,
        trunkLabelOffsetY: trunkLabelOffsetY !== 0 ? trunkLabelOffsetY : undefined,
      });
    });
  }

  return trunks;
}

/* ------------------------------------------------------------------------- */
/* Layout Core                                                               */
/* ------------------------------------------------------------------------- */

interface VisibleMeta {
  entity: Entity;
  depth: number;
  hasVisibleChildren: boolean;
  isCollapsed: boolean;
  visibleParentId: string | null;
  kind: 'zone' | 'block';
  isMacroAssembly?: boolean;
  isStackBand?: boolean;
  isStackedFloor?: boolean;
  stackBandIndex?: number;
  stackFloorLevel?: number;
  stackFloorHeight?: number;
  stackFloorCount?: number;
  stackBandKind?: StackBandKind;
  extrudeDepth?: number;
  unwrappedWrappers?: string[];
}

interface EdgeGroup {
  key: string;
  a: string;
  b: string;
  members: Array<{ bus: BusLink; from: string; to: string; sv: string; tv: string }>;
}

function emptyResult(): IsoLayoutResult {
  return {
    mode: 'detailed',
    zones: [],
    blocks: [],
    nodesById: {},
    edges: [],
    tierTrunks: [],
    isLayeredTierBoard: false,
    isStackedFloorLayout: false,
    chassis: null,
    busToEdgeId: {},
    descendantToVisibleMap: {},
    bounds: { minX: -200, minY: -200, maxX: 200, maxY: 200, width: 400, height: 400 },
  };
}

export async function computeIsoLayout({
  entities,
  buses,
  zoomEntityId,
  activePlanes,
  maxDepth,
  mode: requestedMode = 'auto',
  stackedTierFloors = true,
  elkOptions,
}: ComputeIsoLayoutInput): Promise<IsoLayoutResult> {
  const entityById = new Map<string, Entity>();
  const childrenByParent = new Map<string | null, Entity[]>();

  for (const entity of entities) {
    entityById.set(entity.id, entity);
    const list = childrenByParent.get(entity.parentId) ?? [];
    list.push(entity);
    childrenByParent.set(entity.parentId, list);
  }

  // Deterministic ordering keeps layout stable across renders.
  for (const list of childrenByParent.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name));
  }

  const descendantCountMemo = new Map<string, number>();
  const totalDescendantCountMap = new Map<string, number>();
  for (const entity of entities) {
    totalDescendantCountMap.set(
      entity.id,
      countDescendants(entity.id, childrenByParent, descendantCountMemo, new Set()),
    );
  }

  let topLevelEntities = childrenByParent.get(zoomEntityId) ?? [];
  if (topLevelEntities.length === 0 && zoomEntityId !== null) {
    const zoomedSelf = entityById.get(zoomEntityId);
    if (zoomedSelf) {
      topLevelEntities = [zoomedSelf];
    }
  }

  if (topLevelEntities.length === 0) {
    return emptyResult();
  }

  const mode: ResolvedIsoLayoutMode = resolveEffectiveLayoutMode(
    requestedMode,
    zoomEntityId,
    entityById,
  );
  const isRootTieredBoard = zoomEntityId === null && (mode === 'macro' || mode === 'overview');

  const activePlaneSet = new Set<PlaneId>(activePlanes);

  // Compute direct + subtree bus connectivity degree so previewChildren surfaces key hub modules first
  const directBusDegree = new Map<string, number>();
  for (const bus of buses) {
    if (!activePlaneSet.has(bus.plane)) continue;
    directBusDegree.set(bus.fromEntityId, (directBusDegree.get(bus.fromEntityId) ?? 0) + 1);
    directBusDegree.set(bus.toEntityId, (directBusDegree.get(bus.toEntityId) ?? 0) + 1);
  }
  const subtreeImportanceScore = (entityId: string): number => {
    const descCount = totalDescendantCountMap.get(entityId) ?? 0;
    const directDeg = directBusDegree.get(entityId) ?? 0;
    return descCount * 3 + directDeg;
  };

  // Pre-build immediate/unwrapped previewChildren for every entity (peeking through single-child
  // wrapper chains up to 3 hops so collapsed L1/L2 blocks always list meaningful inner sub-modules!)
  const buildPreviewChildren = (entity: Entity): IsoPreviewChild[] => {
    let candidates = childrenByParent.get(entity.id) ?? [];
    let hops = 0;
    while (candidates.length === 1 && hops < 3) {
      const grand = childrenByParent.get(candidates[0].id) ?? [];
      if (grand.length === 0) break;
      candidates = grand;
      hops += 1;
    }

    // When a board's direct children are layered tier containers (e.g. App/Virt/Kernel + Physical HW),
    // unwrap the physical-chassis tier container into its real silicon sub-chips so L1 macro PCBs
    // continue displaying concrete physical hardware packages alongside the floating SW/Virt glass tiers.
    if (isLayeredTierStackBoard(candidates, childrenByParent)) {
      const expandedTierPreview: Entity[] = [];
      for (const item of candidates) {
        const itemKids = childrenByParent.get(item.id) ?? [];
        if (item.layerKind === 'physical-chassis' && itemKids.length > 0) {
          expandedTierPreview.push(...itemKids);
        } else {
          expandedTierPreview.push(item);
        }
      }
      candidates = expandedTierPreview;
    }

    // For deep narrow hierarchies (e.g. 2 branches after unwrapping), include one more BFS tier up to 6 items
    if (
      candidates.length > 0 &&
      candidates.length <= 2 &&
      (totalDescendantCountMap.get(entity.id) ?? 0) > candidates.length
    ) {
      const expanded: Entity[] = [...candidates];
      for (const item of candidates) {
        for (const sub of childrenByParent.get(item.id) ?? []) {
          if (expanded.length < 6) {
            expanded.push(sub);
          }
        }
      }
      candidates = expanded;
    }

    const sorted = [...candidates].sort(
      (a, b) =>
        subtreeImportanceScore(b.id) - subtreeImportanceScore(a.id) ||
        a.name.localeCompare(b.name),
    );

    return sorted.map((ch) => ({
      id: ch.id,
      label: ch.shortLabel || ch.name,
      color: ch.zoneColor || entity.zoneColor || '#3B82F6',
      childCount: totalDescendantCountMap.get(ch.id) ?? 0,
      layerKind: ch.layerKind,
      elevationTier: ch.elevationTier,
      visualArchetype: ch.visualArchetype,
    }));
  };

  const visibleMeta = new Map<string, VisibleMeta>();
  const unwrappedWrapperToZoneMap = new Map<string, string>();
  const overviewZoneTileGrids = new Map<
    string,
    {
      tiles: Entity[];
      cols: number;
      tileW: number;
      rowHeights: number[];
      width: number;
      height: number;
    }
  >();

  // Pre-packed 2D multi-column grid sub-zones in detailed mode (when a sub-zone's direct children have 0 edges between them)
  const prepackedSubZoneSlots = new Map<string, Rect2D>();

  // Drilled layered tier band stack (e.g. Application -> Virtualization -> Kernel -> Physical Silicon)
  const useDrilledTierBands =
    zoomEntityId !== null &&
    (mode === 'overview' || mode === 'detailed') &&
    isLayeredTierStackBoard(topLevelEntities, childrenByParent);
  const useStackedTierFloors = useDrilledTierBands && stackedTierFloors;
  const orderedStackBands: Array<{
    entity: Entity;
    bandKind: StackBandKind;
    kids: Entity[];
  }> = [];

  let elkChildren: ElkNode[] = [];

  if (mode === 'macro' && zoomEntityId === null) {
    /* --------------------------------------------------------------------- */
    /* Tier L1 (`macro` at Root): Physical-First Z-Stack / Hero Assemblies   */
    /* --------------------------------------------------------------------- */
    for (const entity of topLevelEntities) {
      const totalDescendants = totalDescendantCountMap.get(entity.id) ?? 0;
      const isFloatingGlass = (entity.elevationTier ?? 0) >= 1;
      const extrudeDepth = isFloatingGlass
        ? ZSTACK_GLASS_EXTRUDE_DEPTH
        : entity.layerKind === 'physical-interconnect'
          ? 20
          : MACRO_BLOCK_EXTRUDE_DEPTH;
      visibleMeta.set(entity.id, {
        entity,
        depth: 1,
        hasVisibleChildren: false,
        isCollapsed: totalDescendants > 0,
        visibleParentId: null,
        kind: 'block',
        isMacroAssembly: true,
        extrudeDepth,
      });
    }
  } else if (mode === 'overview' && zoomEntityId === null) {
    /* --------------------------------------------------------------------- */
    /* Tier L2 at Root (`overview` at Root): 8 Zones + Direct Sub-Blocks     */
    /* --------------------------------------------------------------------- */
    for (const entity of topLevelEntities) {
      let kids = childrenByParent.get(entity.id) ?? [];
      const unwrappedLabels: string[] = [];

      // Auto-unwrap single-child wrapper chains (up to 2 hops) so top-level zones never hide behind a single opaque container!
      let hops = 0;
      while (kids.length === 1 && hops < 2) {
        const wrapper = kids[0];
        const grandKids = childrenByParent.get(wrapper.id) ?? [];
        if (grandKids.length === 0) break;
        unwrappedWrapperToZoneMap.set(wrapper.id, entity.id);
        unwrappedLabels.push(wrapper.shortLabel || wrapper.name);
        kids = grandKids;
        hops += 1;
      }

      if (kids.length === 0) {
        visibleMeta.set(entity.id, {
          entity,
          depth: 1,
          hasVisibleChildren: false,
          isCollapsed: false,
          visibleParentId: null,
          kind: 'block',
        });
        overviewZoneTileGrids.set(entity.id, {
          tiles: [],
          cols: 0,
          tileW: OVERVIEW_EMPTY_ZONE_WIDTH,
          rowHeights: [],
          width: OVERVIEW_EMPTY_ZONE_WIDTH,
          height: OVERVIEW_EMPTY_ZONE_HEIGHT,
        });
        continue;
      }

      visibleMeta.set(entity.id, {
        entity,
        depth: 1,
        hasVisibleChildren: true,
        isCollapsed: false,
        visibleParentId: null,
        kind: 'zone',
        unwrappedWrappers: unwrappedLabels.length > 0 ? unwrappedLabels : undefined,
      });

      const isDense = kids.length >= 7;
      const tileW = isDense ? OVERVIEW_DENSE_TILE_W : OVERVIEW_TILE_W;
      const baseTileH = isDense ? OVERVIEW_DENSE_TILE_H : OVERVIEW_TILE_H;
      const cutawayTileH = isDense ? OVERVIEW_DENSE_CUTAWAY_H : OVERVIEW_CUTAWAY_TILE_H;

      const { cols, rows } = overviewGridCols(kids.length);
      const rowHeights = new Array<number>(rows).fill(baseTileH);

      kids.forEach((kid, index) => {
        const kidHasDescendants = (totalDescendantCountMap.get(kid.id) ?? 0) > 0;
        const r = Math.floor(index / cols);
        if (kidHasDescendants) {
          rowHeights[r] = Math.max(rowHeights[r], cutawayTileH);
        }
        visibleMeta.set(kid.id, {
          entity: kid,
          depth: 2,
          hasVisibleChildren: false,
          isCollapsed: kidHasDescendants,
          visibleParentId: entity.id,
          kind: 'block',
        });
      });

      const totalRowsH =
        rowHeights.reduce((acc, h) => acc + h, 0) + Math.max(0, rows - 1) * OVERVIEW_TILE_GAP;
      const width = Math.max(
        OVERVIEW_EMPTY_ZONE_WIDTH,
        OVERVIEW_ZONE_PAD_SIDE * 2 + cols * tileW + (cols - 1) * OVERVIEW_TILE_GAP,
      );
      const height = Math.max(
        OVERVIEW_EMPTY_ZONE_HEIGHT,
        OVERVIEW_ZONE_PAD_TOP + OVERVIEW_ZONE_PAD_BOTTOM + totalRowsH,
      );

      overviewZoneTileGrids.set(entity.id, {
        tiles: kids,
        cols,
        tileW,
        rowHeights,
        width,
        height,
      });
    }
  } else if (useDrilledTierBands) {
    /* --------------------------------------------------------------------- */
    /* Drilled Layered Tier Stack: Stacked Horizontal Bands + Visible Blocks */
    /* --------------------------------------------------------------------- */
    const sortedBands = [...topLevelEntities].sort((a, b) => {
      const ra = resolveStackBandKind(a).rank;
      const rb = resolveStackBandKind(b).rank;
      if (ra !== rb) return ra - rb;
      const ta = a.layoutTier ?? 99;
      const tb = b.layoutTier ?? 99;
      if (ta !== tb) return ta - tb;
      return a.name.localeCompare(b.name);
    });

    const floorCount = sortedBands.length;
    sortedBands.forEach((band, bandIndex) => {
      const { kind: bandKind } = resolveStackBandKind(band);
      const rawKids = childrenByParent.get(band.id) ?? [];
      const floorLevel = useStackedTierFloors ? floorCount - 1 - bandIndex : undefined;

      // Order direct children topologically left-to-right using active intra-band buses
      const kidOwnerMap = new Map<string, string>();
      for (const k of rawKids) {
        for (const subId of collectSubtreeIds(k.id, childrenByParent)) {
          kidOwnerMap.set(subId, k.id);
        }
      }
      const intraPairs: Array<{ from: string; to: string }> = [];
      for (const bus of buses) {
        if (!activePlaneSet.has(bus.plane)) continue;
        const o1 = kidOwnerMap.get(bus.fromEntityId);
        const o2 = kidOwnerMap.get(bus.toEntityId);
        if (o1 && o2 && o1 !== o2) intraPairs.push({ from: o1, to: o2 });
      }
      const baseSortedKids = [...rawKids].sort(
        (a, b) =>
          (a.layoutTier ?? 99) - (b.layoutTier ?? 99) ||
          (totalDescendantCountMap.get(b.id) ?? 0) - (totalDescendantCountMap.get(a.id) ?? 0) ||
          a.name.localeCompare(b.name),
      );
      const orderedKids = orderItemsTopologically(baseSortedKids, intraPairs);

      orderedStackBands.push({ entity: band, bandKind, kids: orderedKids });

      if (orderedKids.length === 0) {
        visibleMeta.set(band.id, {
          entity: band,
          depth: 1,
          hasVisibleChildren: false,
          isCollapsed: false,
          visibleParentId: null,
          kind: 'block',
          isStackBand: true,
          isStackedFloor: useStackedTierFloors || undefined,
          stackBandIndex: bandIndex,
          stackFloorLevel: floorLevel,
          stackFloorCount: useStackedTierFloors ? floorCount : undefined,
          stackBandKind: bandKind,
          extrudeDepth: BLOCK_EXTRUDE_DEPTH,
        });
      } else {
        visibleMeta.set(band.id, {
          entity: band,
          depth: 1,
          hasVisibleChildren: true,
          isCollapsed: false,
          visibleParentId: null,
          kind: 'zone',
          isStackBand: true,
          isStackedFloor: useStackedTierFloors || undefined,
          stackBandIndex: bandIndex,
          stackFloorLevel: floorLevel,
          stackFloorCount: useStackedTierFloors ? floorCount : undefined,
          stackBandKind: bandKind,
        });
        for (const kid of orderedKids) {
          const kidDesc = totalDescendantCountMap.get(kid.id) ?? 0;
          visibleMeta.set(kid.id, {
            entity: kid,
            depth: 2,
            hasVisibleChildren: false,
            isCollapsed: kidDesc > 0,
            visibleParentId: band.id,
            kind: 'block',
            isStackedFloor: useStackedTierFloors || undefined,
            stackBandIndex: bandIndex,
            stackFloorLevel: floorLevel,
            stackFloorCount: useStackedTierFloors ? floorCount : undefined,
            stackBandKind: bandKind,
            extrudeDepth: BLOCK_EXTRUDE_DEPTH,
          });
        }
      }
    });
  } else if (mode === 'overview' || mode === 'macro') {
    /* --------------------------------------------------------------------- */
    /* Tier L2 Drilled (`overview` inside a Domain): Spacious Cutaway Blocks */
    /* --------------------------------------------------------------------- */
    let l2Entities = topLevelEntities;
    let unwrapHops = 0;
    while (l2Entities.length === 1 && unwrapHops < 2) {
      const sole = l2Entities[0];
      const grandKids = childrenByParent.get(sole.id) ?? [];
      if (grandKids.length === 0) break;
      l2Entities = grandKids;
      unwrapHops += 1;
    }

    const useMacroSizing = mode === 'macro';
    elkChildren = l2Entities.map((entity) => {
      const totalDescendants = totalDescendantCountMap.get(entity.id) ?? 0;
      const isCompound = totalDescendants > 0;
      visibleMeta.set(entity.id, {
        entity,
        depth: 1,
        hasVisibleChildren: false,
        isCollapsed: isCompound,
        visibleParentId: null,
        kind: 'block',
        isMacroAssembly: useMacroSizing || undefined,
        extrudeDepth: useMacroSizing ? MACRO_BLOCK_EXTRUDE_DEPTH : BLOCK_EXTRUDE_DEPTH,
      });
      return {
        id: entity.id,
        width: useMacroSizing
          ? MACRO_BLOCK_WIDTH
          : isCompound
            ? L2_CUTAWAY_BLOCK_WIDTH
            : L2_LEAF_BLOCK_WIDTH,
        height: useMacroSizing
          ? MACRO_BLOCK_HEIGHT
          : isCompound
            ? L2_CUTAWAY_BLOCK_HEIGHT
            : L2_LEAF_BLOCK_HEIGHT,
      };
    });
  } else {
    /* --------------------------------------------------------------------- */
    /* Tier L3 (`detailed`): Deep Hierarchical Sub-Zones & Silicon Engines   */
    /* --------------------------------------------------------------------- */
    const effectiveMaxDepth = chooseEffectiveMaxDepth(
      topLevelEntities.map((e) => e.id),
      childrenByParent,
      zoomEntityId,
      maxDepth,
    );

    const buildElkNode = (entity: Entity, depth: number, parentVisibleId: string | null): ElkNode => {
      const directChildren = childrenByParent.get(entity.id) ?? [];
      const expandChildren = directChildren.length > 0 && depth < effectiveMaxDepth;
      const totalDescendants = totalDescendantCountMap.get(entity.id) ?? 0;

      visibleMeta.set(entity.id, {
        entity,
        depth,
        hasVisibleChildren: expandChildren,
        isCollapsed: !expandChildren && totalDescendants > 0,
        visibleParentId: parentVisibleId,
        kind: expandChildren ? 'zone' : 'block',
      });

      if (expandChildren) {
        const builtChildren = directChildren.map((child) => buildElkNode(child, depth + 1, entity.id));

        // Pack all leaf-block sub-zones (e.g. Root Complex, CPU Complex, GPU Complex, OS Kernel, OCP Telemetry)
        // into a compact 2–3 column topological 2D chip grid so sub-zones never stretch into 1×6 planks!
        const allLeafSized = builtChildren.every(
          (c) => typeof c.width === 'number' && typeof c.height === 'number' && !c.children?.length,
        );

        if (allLeafSized && builtChildren.length >= 1) {
          const childOwnerMap = new Map<string, string>();
          for (const ch of directChildren) {
            for (const subId of collectSubtreeIds(ch.id, childrenByParent)) {
              childOwnerMap.set(subId, ch.id);
            }
          }
          const subPairs: Array<{ from: string; to: string }> = [];
          for (const bus of buses) {
            if (!activePlaneSet.has(bus.plane)) continue;
            const o1 = childOwnerMap.get(bus.fromEntityId);
            const o2 = childOwnerMap.get(bus.toEntityId);
            if (o1 && o2 && o1 !== o2) subPairs.push({ from: o1, to: o2 });
          }

          const orderedChildren = orderItemsTopologically(builtChildren, subPairs);
          const pad = ZONE_PADDING_BY_DEPTH(depth);
          const itemDims = orderedChildren.map((c) => ({
            width: c.width ?? BLOCK_WIDTH,
            height: c.height ?? BLOCK_HEIGHT,
          }));
          const cols = chooseBalancedGridCols(itemDims, 2, 3, 1.48);
          const rows = Math.ceil(orderedChildren.length / cols);
          const gapX = subPairs.length > 0 ? 38 : 34;
          const gapY = subPairs.length > 0 ? 40 : 38;

          const colW = new Array<number>(cols).fill(0);
          const rowH = new Array<number>(rows).fill(0);
          orderedChildren.forEach((c, idx) => {
            colW[idx % cols] = Math.max(colW[idx % cols], c.width ?? BLOCK_WIDTH);
            rowH[Math.floor(idx / cols)] = Math.max(
              rowH[Math.floor(idx / cols)],
              c.height ?? BLOCK_HEIGHT,
            );
          });

          const colX = new Array<number>(cols).fill(pad.side);
          for (let col = 1; col < cols; col++) colX[col] = colX[col - 1] + colW[col - 1] + gapX;
          const rowY = new Array<number>(rows).fill(pad.top);
          for (let row = 1; row < rows; row++) rowY[row] = rowY[row - 1] + rowH[row - 1] + gapY;

          orderedChildren.forEach((c, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const w = c.width ?? BLOCK_WIDTH;
            const h = c.height ?? BLOCK_HEIGHT;
            prepackedSubZoneSlots.set(c.id, {
              x: colX[col] + (colW[col] - w) * 0.5,
              y: rowY[row] + (rowH[row] - h) * 0.5,
              width: w,
              height: h,
            });
          });

          const totalW = colX[cols - 1] + colW[cols - 1] + pad.side;
          const totalH = rowY[rows - 1] + rowH[rows - 1] + pad.side;
          return {
            id: entity.id,
            width: totalW,
            height: totalH,
          };
        }

        const bound = Math.max(2, Math.min(3, Math.ceil(Math.sqrt(builtChildren.length))));
        return {
          id: entity.id,
          layoutOptions: {
            ...BASE_ELK_OPTIONS,
            // Alternate direction inside sub-zones so horizontal pipelines of compound zones don't stretch 3000px wide
            'elk.direction': depth % 2 === 1 ? 'DOWN' : 'RIGHT',
            'elk.layered.layering.strategy': 'COFFMAN_GRAHAM',
            'elk.layered.layering.coffmanGraham.layerBound': String(bound),
            'elk.padding': ZONE_PADDING_STR(depth),
          },
          children: builtChildren,
        };
      }

      const isCutawayCompound = totalDescendants > 0;
      return {
        id: entity.id,
        width: isCutawayCompound ? CUTAWAY_BLOCK_WIDTH : BLOCK_WIDTH,
        height: isCutawayCompound ? CUTAWAY_BLOCK_HEIGHT : BLOCK_HEIGHT,
      };
    };

    elkChildren = topLevelEntities.map((entity) => buildElkNode(entity, 1, null));
  }

  // Map every entity in the zoomed subtree to its deepest visible node.
  const descendantToVisibleMap: Record<string, string> = {};
  for (const entity of entities) {
    if (unwrappedWrapperToZoneMap.has(entity.id)) {
      descendantToVisibleMap[entity.id] = unwrappedWrapperToZoneMap.get(entity.id)!;
      continue;
    }
    let cursor: string | null = entity.id;
    const guard = new Set<string>();
    while (cursor !== null && !guard.has(cursor)) {
      guard.add(cursor);
      if (visibleMeta.has(cursor)) {
        descendantToVisibleMap[entity.id] = cursor;
        break;
      }
      if (unwrappedWrapperToZoneMap.has(cursor)) {
        descendantToVisibleMap[entity.id] = unwrappedWrapperToZoneMap.get(cursor)!;
        break;
      }
      if (zoomEntityId !== null && cursor === zoomEntityId) {
        break;
      }
      cursor = entityById.get(cursor)?.parentId ?? null;
    }
  }

  const routingNodeOf = (visibleId: string): string => {
    if (mode === 'detailed' || useDrilledTierBands) return visibleId;
    let cursor = visibleId;
    const guard = new Set<string>();
    while (!guard.has(cursor)) {
      guard.add(cursor);
      const parent = visibleMeta.get(cursor)?.visibleParentId ?? null;
      if (parent === null) return cursor;
      cursor = parent;
    }
    return cursor;
  };

  const visibleChainOf = (visibleId: string): string[] => {
    const chain: string[] = [];
    let cursor: string | null = visibleId;
    const guard = new Set<string>();
    while (cursor !== null && !guard.has(cursor)) {
      guard.add(cursor);
      chain.push(cursor);
      cursor = visibleMeta.get(cursor)?.visibleParentId ?? null;
    }
    return chain;
  };

  const seenBusIds = new Set<string>();
  const internalLinkCounts = new Map<string, number>();
  const groups = new Map<string, EdgeGroup>();

  for (const bus of buses) {
    if (!activePlaneSet.has(bus.plane)) continue;
    if (seenBusIds.has(bus.id)) continue;

    const sv = descendantToVisibleMap[bus.fromEntityId];
    const tv = descendantToVisibleMap[bus.toEntityId];
    if (!sv || !tv) continue;
    seenBusIds.add(bus.id);

    const from = routingNodeOf(sv);
    const to = routingNodeOf(tv);
    if (from === to) {
      internalLinkCounts.set(from, (internalLinkCounts.get(from) ?? 0) + 1);
      continue;
    }

    const [a, b] = from < to ? [from, to] : [to, from];
    const key = `${a}\u0000${b}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, a, b, members: [] };
      groups.set(key, group);
    }
    group.members.push({ bus, from, to, sv, tv });
  }

  interface PreparedEdge {
    elkId: string;
    buses: BusLink[];
    planeCounts: Partial<Record<PlaneId, number>>;
    dominantPlane: PlaneId;
    source: string;
    target: string;
    bidirectional: boolean;
    endpointNodeIds: string[];
    isPhysicalBridge?: boolean;
  }

  const prepared: PreparedEdge[] = [];
  const sortedGroups = [...groups.values()].sort((x, y) => x.key.localeCompare(y.key));
  sortedGroups.forEach((group, index) => {
    const planeCounts: Partial<Record<PlaneId, number>> = {};
    for (const m of group.members) {
      planeCounts[m.bus.plane] = (planeCounts[m.bus.plane] ?? 0) + 1;
    }
    const dominantPlane = (Object.keys(planeCounts) as PlaneId[]).sort(
      (p, q) => (planeCounts[q] ?? 0) - (planeCounts[p] ?? 0) || planeRank(p) - planeRank(q),
    )[0];

    const bandwidthPriority = (b: BusLink): number => {
      const spec = `${b.bandwidth ?? ''} ${b.interconnectType ?? ''}`;
      if (/\bTB\/s\b/i.test(spec)) return 0;
      if (/\bGB\/s\b|\bGT\/s\b/i.test(spec)) return 1;
      if (/\bMB\/s\b|\bMT\/s\b|\bMHz\b/i.test(spec)) return 2;
      return 3;
    };

    const members = [...group.members].sort((m1, m2) => {
      const d1 = m1.bus.plane === dominantPlane ? 0 : 1;
      const d2 = m2.bus.plane === dominantPlane ? 0 : 1;
      // Prefer high-throughput primary fabric interconnects with explicit `interconnectType` as representative
      const t1 = m1.bus.interconnectType ? 0 : 1;
      const t2 = m2.bus.interconnectType ? 0 : 1;
      const bw1 = bandwidthPriority(m1.bus);
      const bw2 = bandwidthPriority(m2.bus);
      return (
        d1 - d2 ||
        t1 - t2 ||
        bw1 - bw2 ||
        planeRank(m1.bus.plane) - planeRank(m2.bus.plane) ||
        m1.bus.label.localeCompare(m2.bus.label) ||
        m1.bus.id.localeCompare(m2.bus.id)
      );
    });

    let forward = 0;
    let backward = 0;
    for (const m of members) {
      if (m.from === group.a) forward += 1;
      else backward += 1;
    }
    const source = forward >= backward ? group.a : group.b;
    const target = source === group.a ? group.b : group.a;

    const endpointSet = new Set<string>();
    for (const m of members) {
      for (const id of visibleChainOf(m.sv)) endpointSet.add(id);
      for (const id of visibleChainOf(m.tv)) endpointSet.add(id);
    }

    prepared.push({
      elkId: `__iso_edge_${index}`,
      buses: members.map((m) => m.bus),
      planeCounts,
      dominantPlane,
      source,
      target,
      bidirectional: forward > 0 && backward > 0,
      endpointNodeIds: [...endpointSet],
    });
  });

  const zones: IsoLayoutNode[] = [];
  const blocks: IsoLayoutNode[] = [];
  const nodesById: Record<string, IsoLayoutNode> = {};
  const absPosById = new Map<string, Rect2D>();
  const edgePoints2DById = new Map<string, IsoPoint[]>();
  const edgeRiserWaypointsById = new Map<string, Array<{ pt: IsoPoint; floorLevel: number }>>();
  let tierTrunks: IsoLayoutEdge[] = [];
  let stackedFloorPlacement: StackedFloorPlacement | null = null;

  const addLayoutNode = (
    meta: VisibleMeta,
    rect: Rect2D,
    zStackInfo?: { anchorTargets?: IsoAnchorTarget[]; floatingLiftPx?: number },
  ): void => {
    const totalDescendantCount = totalDescendantCountMap.get(meta.entity.id) ?? 0;
    const kind = meta.kind;
    const zDepth = kind === 'block' ? (meta.extrudeDepth ?? BLOCK_EXTRUDE_DEPTH) : 0;
    const elevationTier: 0 | 1 | 2 = meta.entity.elevationTier ?? 0;
    const isFloatingGlassPlane = Boolean(meta.isMacroAssembly && elevationTier >= 1);
    const defaultFloatingLiftPx = !isFloatingGlassPlane
      ? 0
      : elevationTier === 2
        ? ZSTACK_LIFT_TIER2_SINGLE_PX
        : ZSTACK_LIFT_TIER1_SINGLE_PX;
    const floatingLiftPx = isFloatingGlassPlane
      ? (zStackInfo?.floatingLiftPx ?? defaultFloatingLiftPx)
      : 0;
    const anchorTargets = isFloatingGlassPlane ? (zStackInfo?.anchorTargets ?? []) : [];

    const isoTopFace = extrudeTopFace(rect, zDepth);
    const isoLeftFace = kind === 'block' ? extrudeLeftFace(rect, zDepth) : [];
    const isoRightFace = kind === 'block' ? extrudeRightFace(rect, zDepth) : [];
    const centerIso = toIso(rect.x + rect.width * 0.5, rect.y + rect.height * 0.5, zDepth);
    const headerAnchorIso = toIso(rect.x + Math.min(26, rect.width * 0.2), rect.y, 0);

    const layoutNode: IsoLayoutNode = {
      entity: meta.entity,
      kind,
      depth: meta.depth,
      rect,
      isometricDepth: zDepth,
      hasVisibleChildren: meta.hasVisibleChildren,
      totalDescendantCount,
      directChildCount: (childrenByParent.get(meta.entity.id) ?? []).length,
      internalLinkCount: internalLinkCounts.get(meta.entity.id) ?? 0,
      isCollapsed: meta.isCollapsed,
      visibleParentId: meta.visibleParentId,
      previewChildren: buildPreviewChildren(meta.entity),
      isMacroAssembly: meta.isMacroAssembly,
      isOverviewZone: isRootTieredBoard && mode === 'overview' && kind === 'zone',
      isStackBand: meta.isStackBand,
      isStackedFloor: meta.isStackedFloor,
      stackBandIndex: meta.stackBandIndex,
      stackFloorLevel: meta.stackFloorLevel,
      stackFloorHeight: meta.stackFloorHeight,
      stackFloorCount: meta.stackFloorCount,
      stackBandKind: meta.stackBandKind,
      unwrappedWrappers: meta.unwrappedWrappers,
      elevationTier,
      layerKind: meta.entity.layerKind,
      isFloatingGlassPlane,
      anchorTargets,
      floatingLiftPx,
      isoTopFace,
      isoLeftFace,
      isoRightFace,
      topPath: pointsToSvgPath(isoTopFace, true),
      leftPath: isoLeftFace.length > 0 ? pointsToSvgPath(isoLeftFace, true) : '',
      rightPath: isoRightFace.length > 0 ? pointsToSvgPath(isoRightFace, true) : '',
      centerIso,
      headerAnchorIso,
      painterOrder: rect.x + rect.width * 0.5 + (rect.y + rect.height * 0.5),
    };

    nodesById[meta.entity.id] = layoutNode;
    if (kind === 'zone') {
      zones.push(layoutNode);
    } else {
      blocks.push(layoutNode);
    }
  };

  /* ----------------------------------------------------------------------- */
  /* Branch 1: Root Structured Board (Physical-First Z-Stack or Tiered)      */
  /* ----------------------------------------------------------------------- */
  const usePhysicalZStackMacro =
    zoomEntityId === null &&
    mode === 'macro' &&
    topLevelEntities.some((e) => (e.elevationTier ?? 0) === 0) &&
    topLevelEntities.some((e) => (e.elevationTier ?? 0) >= 1);

  if (usePhysicalZStackMacro) {
    const zStack = placePhysicalZStackMacro(topLevelEntities, prepared);

    for (const ent of topLevelEntities) {
      const topRect = zStack.rectsById.get(ent.id);
      const meta = visibleMeta.get(ent.id);
      if (!topRect || !meta) continue;

      absPosById.set(ent.id, topRect);
      addLayoutNode(meta, topRect, {
        anchorTargets: zStack.anchorTargetsById.get(ent.id) ?? [],
        floatingLiftPx: zStack.floatingLiftById.get(ent.id) ?? 0,
      });
    }

    for (const synthEdge of zStack.synthesizedPhysicalEdges) {
      prepared.push(synthEdge);
    }
    for (const [elkId, pts] of zStack.routedPoints2DById) {
      edgePoints2DById.set(elkId, pts);
    }
  } else if (isRootTieredBoard) {
    const sizesById = new Map<string, { width: number; height: number }>();
    if (mode === 'macro') {
      for (const ent of topLevelEntities) {
        sizesById.set(ent.id, { width: MACRO_BLOCK_WIDTH, height: MACRO_BLOCK_HEIGHT });
      }
    } else {
      for (const [id, grid] of overviewZoneTileGrids) {
        sizesById.set(id, { width: grid.width, height: grid.height });
      }
    }

    const placement = placeTieredOverviewZones(
      topLevelEntities,
      sizesById,
      prepared,
      mode === 'macro'
        ? {
            corridorX: MACRO_TIER_CORRIDOR_X,
            zoneGapY: MACRO_TIER_GAP_Y,
            mgmtCorridorY: MACRO_MGMT_RAIL_CORRIDOR_Y,
            isMacro: true,
          }
        : undefined,
    );

    for (const ent of topLevelEntities) {
      const topRect = placement.rectsById.get(ent.id);
      const meta = visibleMeta.get(ent.id);
      if (!topRect || !meta) continue;

      absPosById.set(ent.id, topRect);
      addLayoutNode(meta, topRect);

      if (mode === 'overview') {
        const grid = overviewZoneTileGrids.get(ent.id);
        if (grid && grid.tiles.length > 0 && grid.cols > 0) {
          const gridW = grid.cols * grid.tileW + (grid.cols - 1) * OVERVIEW_TILE_GAP;
          const offsetX = Math.max(OVERVIEW_ZONE_PAD_SIDE, (topRect.width - gridW) * 0.5);

          const rowStartY: number[] = [];
          let ry = topRect.y + OVERVIEW_ZONE_PAD_TOP;
          for (const rh of grid.rowHeights) {
            rowStartY.push(ry);
            ry += rh + OVERVIEW_TILE_GAP;
          }

          grid.tiles.forEach((tile, index) => {
            const tileMeta = visibleMeta.get(tile.id);
            if (!tileMeta) return;
            const col = index % grid.cols;
            const row = Math.floor(index / grid.cols);
            const tileRect: Rect2D = {
              x: topRect.x + offsetX + col * (grid.tileW + OVERVIEW_TILE_GAP),
              y: rowStartY[row],
              width: grid.tileW,
              height: grid.rowHeights[row],
            };
            absPosById.set(tile.id, tileRect);
            addLayoutNode(tileMeta, tileRect);
          });
        }
      }
    }

    const routedOverview = routeTieredOverviewEdges(prepared, placement);
    for (const [elkId, pts] of routedOverview) {
      edgePoints2DById.set(elkId, pts);
    }
  } else if (useDrilledTierBands) {
    /* --------------------------------------------------------------------- */
    /* Branch 1b: Drilled Layered Tier Stack (Z-Stacked Floors or Top-Down)  */
    /* --------------------------------------------------------------------- */
    if (useStackedTierFloors) {
      stackedFloorPlacement = buildStackedFloorTierPlacement(orderedStackBands);

      for (const band of stackedFloorPlacement.bands) {
        const bandMeta = visibleMeta.get(band.entity.id);
        if (bandMeta) {
          bandMeta.stackFloorHeight = stackedFloorPlacement.floorHeight;
          absPosById.set(band.entity.id, band.rect);
          addLayoutNode(bandMeta, band.rect);
        }
        for (const slot of band.children) {
          const childMeta = visibleMeta.get(slot.id);
          if (childMeta) {
            childMeta.stackFloorHeight = stackedFloorPlacement.floorHeight;
            absPosById.set(slot.id, slot.rect);
            addLayoutNode(childMeta, slot.rect);
          }
        }
      }

      const routedFloors = routeStackedFloorEdges(prepared, stackedFloorPlacement);
      for (const [elkId, pts] of routedFloors.points2DById) {
        edgePoints2DById.set(elkId, pts);
      }
      for (const [elkId, wps] of routedFloors.riserWaypointsById) {
        edgeRiserWaypointsById.set(elkId, wps);
      }

      tierTrunks = buildLayeredTierTrunks(prepared, stackedFloorPlacement, stackedFloorPlacement);
    } else {
      const stackPlacement = buildLayeredTierStackPlacement(orderedStackBands);

      for (const band of stackPlacement.bands) {
        const bandMeta = visibleMeta.get(band.entity.id);
        if (bandMeta) {
          absPosById.set(band.entity.id, band.rect);
          addLayoutNode(bandMeta, band.rect);
        }
        for (const slot of band.children) {
          const childMeta = visibleMeta.get(slot.id);
          if (childMeta) {
            absPosById.set(slot.id, slot.rect);
            addLayoutNode(childMeta, slot.rect);
          }
        }
      }

      const routedBandEdges = routeLayeredBandEdges(prepared, stackPlacement);
      for (const [elkId, pts] of routedBandEdges) {
        edgePoints2DById.set(elkId, pts);
      }

      tierTrunks = buildLayeredTierTrunks(prepared, stackPlacement, null);
    }
  } else {
    /* --------------------------------------------------------------------- */
    /* Branch 2: Detailed / Drilled Subtree Layout + 2D Multi-Column Grid    */
    /* --------------------------------------------------------------------- */
    // Notice: if an edge touches a child inside a pre-packed sub-zone, route to its sub-zone or child.
    // To keep ELK hierarchy valid when a pre-packed sub-zone omitted ELK `children`, attach pre-packed children
    // to `elkChildren` only if an edge directly references them, or remap ELK endpoint to the pre-packed node after layout.
    const elkNodeIds = new Set<string>();
    const markElkIds = (nodes: ElkNode[]) => {
      for (const n of nodes) {
        elkNodeIds.add(n.id);
        if (n.children) markElkIds(n.children);
      }
    };
    markElkIds(elkChildren);

    const resolveElkEndpoint = (nodeId: string): string | null => {
      let cur: string | null = nodeId;
      const guard = new Set<string>();
      while (cur && !guard.has(cur)) {
        if (elkNodeIds.has(cur)) return cur;
        guard.add(cur);
        cur = visibleMeta.get(cur)?.visibleParentId ?? null;
      }
      return null;
    };

    const elkEdges: ElkExtendedEdge[] = [];
    for (const p of prepared) {
      const sElk = resolveElkEndpoint(p.source);
      const tElk = resolveElkEndpoint(p.target);
      if (!sElk || !tElk || sElk === tElk) continue;
      elkEdges.push({
        id: p.elkId,
        sources: [sElk],
        targets: [tElk],
      });
    }

    const bound = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(elkChildren.length * 1.45))));
    const baseRootGraph: ElkNode = {
      id: '__iso_root__',
      layoutOptions: {
        ...BASE_ELK_OPTIONS,
        'elk.layered.layering.strategy': 'COFFMAN_GRAHAM',
        'elk.layered.layering.coffmanGraham.layerBound': String(bound),
        'elk.padding': '[top=24,left=24,bottom=24,right=24]',
        ...elkOptions,
      },
      children: elkChildren,
      edges: elkEdges,
    };

    let laidOut = await elkInstance.layout(baseRootGraph);
    if (!elkOptions && elkChildren.length >= 2) {
      packRootComponentsIntoArchitecturalGrid(laidOut);

      const scoreGraph = (g: ElkNode) => {
        const gw = Math.max(1, g.width ?? 1);
        const gh = Math.max(1, g.height ?? 1);
        const asp = gw / gh;
        // Strongly reward compact isometric span (gw + gh) AND balanced ~1.52 (~16:10) aspect ratio
        return Math.abs(Math.log(asp / 1.52)) * 850 + (gw + gh) * 0.72;
      };

      let best = laidOut;
      let bestScore = scoreGraph(laidOut);

      // Compare against our compact 2D Topological Grid Floorplan candidate (zero empty ocean!)
      const allFixedTopChildren = elkChildren.every(
        (c) => typeof c.width === 'number' && typeof c.height === 'number' && !c.children?.length,
      );
      if (allFixedTopChildren) {
        const gridCand = buildTopologicalGridElkCandidate(baseRootGraph);
        const gridScore = scoreGraph(gridCand);
        if (gridScore < bestScore) {
          best = gridCand;
          bestScore = gridScore;
        }
      }

      const w0 = best.width ?? 1;
      const h0 = best.height ?? 1;
      const aspect0 = w0 / Math.max(1, h0);

      if (aspect0 > 2.2 || aspect0 < 0.85) {
        const candidates: Array<Record<string, string>> = [
          {
            'elk.direction': 'RIGHT',
            'elk.layered.wrapping.strategy': 'MULTI_EDGE',
            'elk.aspectRatio': '1.55',
          },
          {
            'elk.direction': 'DOWN',
            'elk.layered.layering.strategy': 'COFFMAN_GRAHAM',
            'elk.layered.layering.coffmanGraham.layerBound': '3',
          },
        ];

        for (const cand of candidates) {
          try {
            const cloneGraph: ElkNode = structuredClone({
              ...baseRootGraph,
              layoutOptions: { ...baseRootGraph.layoutOptions, ...cand },
            });
            const res = await elkInstance.layout(cloneGraph);
            packRootComponentsIntoArchitecturalGrid(res);
            const sc = scoreGraph(res);
            if (sc < bestScore) {
              best = res;
              bestScore = sc;
            }
          } catch {
            // keep best so far
          }
        }
      }
      laidOut = best;
    }

    const rootGraph = baseRootGraph;

    absPosById.set(rootGraph.id, {
      x: 0,
      y: 0,
      width: laidOut.width ?? 0,
      height: laidOut.height ?? 0,
    });

    const collectedLaidOutEdges: Array<ElkExtendedEdge & { container?: string }> = [
      ...((laidOut.edges ?? []) as Array<ElkExtendedEdge & { container?: string }>),
    ];

    const collectNode = (node: ElkNode, parentAbsX: number, parentAbsY: number): void => {
      const absX = parentAbsX + (node.x ?? 0);
      const absY = parentAbsY + (node.y ?? 0);
      const width = node.width ?? BLOCK_WIDTH;
      const height = node.height ?? BLOCK_HEIGHT;

      const rect: Rect2D = { x: absX, y: absY, width, height };
      absPosById.set(node.id, rect);

      if (node.edges && node.edges.length > 0) {
        for (const edge of node.edges) {
          collectedLaidOutEdges.push({
            ...(edge as ElkExtendedEdge),
            container: (edge as ElkExtendedEdge & { container?: string }).container ?? node.id,
          });
        }
      }

      const meta = visibleMeta.get(node.id);
      if (meta) {
        addLayoutNode(meta, rect);
      }

      // Materialize any pre-packed 2D grid children recursively inside this sub-zone
      const materializePrepacked = (parentId: string, pAbsX: number, pAbsY: number) => {
        for (const childEnt of childrenByParent.get(parentId) ?? []) {
          const slot = prepackedSubZoneSlots.get(childEnt.id);
          const childMeta = visibleMeta.get(childEnt.id);
          if (slot && childMeta) {
            const childRect: Rect2D = {
              x: pAbsX + slot.x,
              y: pAbsY + slot.y,
              width: slot.width,
              height: slot.height,
            };
            absPosById.set(childEnt.id, childRect);
            addLayoutNode(childMeta, childRect);
            if (childMeta.hasVisibleChildren) {
              materializePrepacked(childEnt.id, childRect.x, childRect.y);
            }
          }
        }
      };

      if (meta?.hasVisibleChildren && (!node.children || node.children.length === 0)) {
        materializePrepacked(node.id, absX, absY);
      }

      for (const child of node.children ?? []) {
        collectNode(child, absX, absY);
      }
    };

    for (const child of laidOut.children ?? []) {
      collectNode(child, 0, 0);
    }

    for (const elkEdge of collectedLaidOutEdges) {
      const containerId = elkEdge.container ?? rootGraph.id;
      const containerOffset = absPosById.get(containerId) ?? { x: 0, y: 0, width: 0, height: 0 };
      const raw2DPoints: ElkPoint[] = [];
      for (const sec of elkEdge.sections ?? []) {
        raw2DPoints.push(sec.startPoint);
        if (sec.bendPoints) raw2DPoints.push(...sec.bendPoints);
        raw2DPoints.push(sec.endPoint);
      }
      if (raw2DPoints.length > 0) {
        edgePoints2DById.set(
          elkEdge.id,
          raw2DPoints.map((pt) => ({
            x: pt.x + containerOffset.x,
            y: pt.y + containerOffset.y,
          })),
        );
      }
    }

    // Route internal edges inside pre-packed sub-zones through their inter-cell grid gutters
    for (const [idx, p] of prepared.entries()) {
      if (edgePoints2DById.has(p.elkId)) {
        const pts = edgePoints2DById.get(p.elkId)!;
        const srcNode = nodesById[p.source];
        const tgtNode = nodesById[p.target];
        if (srcNode && prepackedSubZoneSlots.has(p.source) && pts.length >= 2) {
          const sy = srcNode.rect.y + srcNode.rect.height * 0.5;
          const sx =
            pts[1].x >= srcNode.rect.x + srcNode.rect.width * 0.5
              ? srcNode.rect.x + srcNode.rect.width
              : srcNode.rect.x;
          pts[0] = { x: sx, y: sy };
          pts[1] = { x: pts[1].x, y: sy };
        }
        if (tgtNode && prepackedSubZoneSlots.has(p.target) && pts.length >= 2) {
          const last = pts.length - 1;
          const ty = tgtNode.rect.y + tgtNode.rect.height * 0.5;
          const tx =
            pts[last - 1].x >= tgtNode.rect.x + tgtNode.rect.width * 0.5
              ? tgtNode.rect.x + tgtNode.rect.width
              : tgtNode.rect.x;
          pts[last] = { x: tx, y: ty };
          pts[last - 1] = { x: pts[last - 1].x, y: ty };
        }
        continue;
      }

      const src = nodesById[p.source];
      const tgt = nodesById[p.target];
      if (src && tgt) {
        const shift = ((idx % 3) - 1) * 5;
        const sCx = src.rect.x + src.rect.width * 0.5;
        const sCy = src.rect.y + src.rect.height * 0.5;
        const tCx = tgt.rect.x + tgt.rect.width * 0.5;
        const tCy = tgt.rect.y + tgt.rect.height * 0.5;
        if (Math.abs(sCy - tCy) < 28) {
          const sx = sCx <= tCx ? src.rect.x + src.rect.width : src.rect.x;
          const tx = sCx <= tCx ? tgt.rect.x : tgt.rect.x + tgt.rect.width;
          const midX = (sx + tx) * 0.5 + shift;
          edgePoints2DById.set(p.elkId, [
            { x: sx, y: sCy + shift },
            { x: midX, y: sCy + shift },
            { x: midX, y: tCy + shift },
            { x: tx, y: tCy + shift },
          ]);
        } else if (Math.abs(sCx - tCx) < 36) {
          const sy = sCy <= tCy ? src.rect.y + src.rect.height : src.rect.y;
          const ty = sCy <= tCy ? tgt.rect.y : tgt.rect.y + tgt.rect.height;
          const midY = (sy + ty) * 0.5 + shift;
          edgePoints2DById.set(p.elkId, [
            { x: sCx + shift, y: sy },
            { x: sCx + shift, y: midY },
            { x: tCx + shift, y: midY },
            { x: tCx + shift, y: ty },
          ]);
        } else {
          const sx = sCx <= tCx ? src.rect.x + src.rect.width : src.rect.x;
          const gutterX =
            sCx <= tCx ? src.rect.x + src.rect.width + 17 + shift : src.rect.x - 17 + shift;
          const tx = gutterX <= tCx ? tgt.rect.x : tgt.rect.x + tgt.rect.width;
          edgePoints2DById.set(p.elkId, [
            { x: sx, y: sCy + shift },
            { x: gutterX, y: sCy + shift },
            { x: gutterX, y: tCy + shift },
            { x: tx, y: tCy + shift },
          ]);
        }
      }
    }
  }

  // Sort zones outer-to-inner (depth ascending), then painter order
  zones.sort((a, b) => a.depth - b.depth || a.painterOrder - b.painterOrder);
  // Sort blocks by floating Z-Stack tier (Z=0 physical first, then Z+1, then Z+2) while preserving exact painter order on ground plane
  blocks.sort(
    (a, b) =>
      (a.isFloatingGlassPlane ? a.elevationTier : 0) -
        (b.isFloatingGlassPlane ? b.elevationTier : 0) || a.painterOrder - b.painterOrder,
  );

  /* ----------------------------------------------------------------------- */
  /* Build IsoLayoutEdge[] with Rich Interconnect Type Badges & Mediums      */
  /* ----------------------------------------------------------------------- */

  const estEdgePillScale = 1.58;

  // Full top-face + 3D CAD package + floating callout pill bounding boxes so ground-floor edge pills avoid physical boards
  const blockBoxes: LabelBox[] = blocks
    .filter((b) => !b.isFloatingGlassPlane)
    .map((b) => {
      const allPts = [...b.isoTopFace, ...b.isoLeftFace, ...b.isoRightFace];
      const xs = allPts.map((p) => p.x);
      const ys = allPts.map((p) => p.y);
      return {
        minX: Math.min(...xs) + 4,
        minY: Math.min(...ys) - (b.isMacroAssembly ? 36 : 26),
        maxX: Math.max(...xs) - 4,
        maxY: Math.max(...ys) + 8,
      };
    });

  // In Root overview mode, penalize placing edge pills inside zone interiors so pills sit in open corridors
  const zoneInteriorBoxes: LabelBox[] =
    isRootTieredBoard && mode === 'overview'
      ? zones.map((z) => {
          const xs = z.isoTopFace.map((p) => p.x);
          const ys = z.isoTopFace.map((p) => p.y);
          return {
            minX: Math.min(...xs) + 26,
            minY: Math.min(...ys) + 14,
            maxX: Math.max(...xs) - 26,
            maxY: Math.max(...ys) - 14,
          };
        })
      : [];

  // Exact zone header pill & macro assembly callout pill obstacle boxes so link pills NEVER collide with node pills!
  const placedLabelBoxes: LabelBox[] = [
    ...zones.map((z) => {
      const anchor = z.isStackBand
        ? toIso(z.rect.x + Math.min(z.rect.width * 0.2, 138), z.rect.y + 10, 0)
        : toIso(z.rect.x + Math.min(z.rect.width * 0.22, 52), z.rect.y, 0);
      const pillScale = z.isStackBand ? 1.45 : 1.72;
      const rawLen = Math.min(24, (z.entity.shortLabel || z.entity.name).length);
      const estW = (rawLen * 6.85 + (z.isStackBand ? 128 : 94)) * pillScale;
      const estH = 24 * pillScale;
      const cy = anchor.y - (z.isStackBand ? 8 : 14) * pillScale;
      return {
        minX: anchor.x - estW * 0.5 - 12,
        minY: cy - estH * 0.5 - 10,
        maxX: anchor.x + estW * 0.5 + 12,
        maxY: cy + estH * 0.5 + 10,
      };
    }),
    ...blocks
      .filter((b) => b.isMacroAssembly)
      .map((b) => {
        const pillScale = 1.48;
        const rawLen = Math.min(20, (b.entity.shortLabel || b.entity.name).length);
        const estW = (rawLen * 6.4 + (b.isFloatingGlassPlane ? 112 : 68)) * pillScale;
        const estH = 24 * pillScale;
        const anchor = getMacroNodeCalloutAnchorIso(b.rect, {
          isFloatingGlassPlane: b.isFloatingGlassPlane,
          layerKind: b.layerKind,
        });
        const liftY = b.isFloatingGlassPlane
          ? computeFloatingPlaneLiftY(
              b.elevationTier,
              b.floatingLiftPx > 0 ? b.floatingLiftPx : undefined,
              ZSTACK_DEFAULT_EXPLODE,
            )
          : 0;
        const cy = anchor.y + liftY;
        return {
          minX: anchor.x - estW * 0.5 - 16,
          minY: cy - estH * 0.5 - 18,
          maxX: anchor.x + estW * 0.5 + 16,
          maxY: cy + estH * 0.5 + 18,
        };
      }),
  ];

  const edges: IsoLayoutEdge[] = [];
  const busToEdgeId: Record<string, string> = {};

  // Place primary / higher-count interconnect badges first so they get prime corridor slots
  const orderedPrepared = [...prepared].sort((a, b) => b.buses.length - a.buses.length);

  for (const info of orderedPrepared) {
    let rawPts = edgePoints2DById.get(info.elkId);
    if (!rawPts || rawPts.length < 2) {
      const src = nodesById[info.source];
      const tgt = nodesById[info.target];
      if (!src || !tgt) continue;
      rawPts = [
        { x: src.rect.x + src.rect.width * 0.5, y: src.rect.y + src.rect.height * 0.5 },
        { x: tgt.rect.x + tgt.rect.width * 0.5, y: tgt.rect.y + tgt.rect.height * 0.5 },
      ];
    }

    const deduped2D: IsoPoint[] = [];
    for (const pt of rawPts) {
      const prev = deduped2D[deduped2D.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.25) {
        deduped2D.push(pt);
      }
    }
    if (deduped2D.length < 2) continue;

    const representative = info.buses[0];
    const count = info.buses.length;
    const interconnectBadge = formatBusInterconnectBadge(representative, 23);
    const medium = resolveBusMedium(representative);

    const srcNode = nodesById[info.source];
    const tgtNode = nodesById[info.target];
    const sourceIsFloating = Boolean(srcNode?.isFloatingGlassPlane);
    const targetIsFloating = Boolean(tgtNode?.isFloatingGlassPlane);
    const isCrossPlaneLink = sourceIsFloating || targetIsFloating;

    const pointsIso = deduped2D.map((pt) => toIso(pt.x, pt.y, EDGE_ELEVATION_Z));
    const svgPath = pointsToSvgPath(pointsIso, false);
    const { anchor: labelAnchorIso, hasHardCollision } = chooseCollisionAvoidedLabelAnchor(
      pointsIso,
      interconnectBadge,
      count > 1,
      placedLabelBoxes,
      blockBoxes,
      zoneInteriorBoxes,
      estEdgePillScale,
      true,
      usePhysicalZStackMacro && !isCrossPlaneLink,
    );

    const edgeId = info.isPhysicalBridge
      ? `phys-bridge:${info.source}->${info.target}`
      : count > 1
        ? `agg:${info.source}->${info.target}`
        : representative.id;
    for (const b of info.buses) {
      if (!info.isPhysicalBridge || !busToEdgeId[b.id]) {
        busToEdgeId[b.id] = edgeId;
      }
    }

    const riserWps = edgeRiserWaypointsById.get(info.elkId);
    const srcBandIdx = srcNode?.stackBandIndex;
    const tgtBandIdx = tgtNode?.stackBandIndex;
    const isIntraBand =
      useDrilledTierBands &&
      srcBandIdx !== undefined &&
      tgtBandIdx !== undefined &&
      srcBandIdx === tgtBandIdx;
    const wireFamId = resolveWireStyleFamily(representative, 'light').id;

    edges.push({
      id: edgeId,
      bus: representative,
      buses: info.buses,
      busIds: info.buses.map((b) => b.id),
      count,
      dominantPlane: info.dominantPlane,
      planeCounts: info.planeCounts,
      bidirectional: info.bidirectional,
      interconnectBadge,
      medium,
      sourceVisibleId: info.source,
      targetVisibleId: info.target,
      endpointNodeIds: info.endpointNodeIds,
      points2D: deduped2D,
      pointsIso,
      svgPath,
      labelAnchorIso,
      labelHiddenByCollision: isCrossPlaneLink
        ? true
        : hasHardCollision,
      isCrossPlaneLink,
      sourceIsFloating,
      targetIsFloating,
      sourceElevationTier: srcNode?.elevationTier ?? 0,
      targetElevationTier: tgtNode?.elevationTier ?? 0,
      sourceFloatingLiftPx: srcNode?.floatingLiftPx ?? 0,
      targetFloatingLiftPx: tgtNode?.floatingLiftPx ?? 0,
      isLayeredBoardEdge: useDrilledTierBands || undefined,
      isIntraBandEdge: isIntraBand || undefined,
      wireFamilyId: wireFamId,
      sourceBandIndex: srcBandIdx,
      targetBandIndex: tgtBandIdx,
      sourceFloorLevel: srcNode?.stackFloorLevel,
      targetFloorLevel: tgtNode?.stackFloorLevel,
      stackFloorHeight: stackedFloorPlacement?.floorHeight,
      floorRiserWaypoints: riserWps,
    });
  }

  /* ----------------------------------------------------------------------- */
  /* Level B: Outer 3D Colored Cloudcraft Chassis + Consolidated Domain Ports */
  /* ----------------------------------------------------------------------- */

  let chassis: IsoDrilledChassisLayout | null = null;
  if (zoomEntityId !== null) {
    const zoomedEntity = entityById.get(zoomEntityId);
    if (zoomedEntity) {
      const zoomedSubtreeIds = collectSubtreeIds(zoomEntityId, childrenByParent);

      // Build ancestor set of zoomEntityId so external peers consolidate cleanly by destination domain (LCA-sibling rule, 0 hardcoded IDs!)
      const zoomAncestorIds = new Set<string>();
      {
        let cur: Entity | undefined = zoomedEntity;
        const guard = new Set<string>();
        while (cur && !guard.has(cur.id)) {
          guard.add(cur.id);
          zoomAncestorIds.add(cur.id);
          cur = cur.parentId ? entityById.get(cur.parentId) : undefined;
        }
      }

      const resolveExternalDomainEntity = (ext: Entity): Entity => {
        let cur: Entity = ext;
        const guard = new Set<string>();
        while (cur.parentId && !guard.has(cur.id) && !zoomAncestorIds.has(cur.parentId)) {
          guard.add(cur.id);
          const parent = entityById.get(cur.parentId);
          if (!parent) break;
          cur = parent;
        }
        return cur;
      };

      const resolveExternalContextLabel = (ext: Entity): string | undefined => {
        if (!ext.parentId) return undefined;
        let cur: Entity | undefined = entityById.get(ext.parentId);
        let topParent: Entity | undefined = cur;
        const guard = new Set<string>();
        while (cur && cur.parentId && !guard.has(cur.id)) {
          guard.add(cur.id);
          cur = entityById.get(cur.parentId);
          if (cur) topParent = cur;
        }
        return topParent ? topParent.shortLabel || topParent.name : undefined;
      };

      // Consolidate cross-boundary buses into ONE labelled port group per destination domain
      interface BoundaryGroup {
        externalEntity: Entity;
        distinctRawPeers: Set<string>;
        internalCounts: Map<string, number>;
        busTargetsByBusId: Record<string, string>;
        incomingCount: number;
        outgoingCount: number;
        buses: BusLink[];
      }

      const boundaryGroups = new Map<string, BoundaryGroup>();
      for (const bus of buses) {
        if (!activePlaneSet.has(bus.plane)) continue;
        const fromInside = zoomedSubtreeIds.has(bus.fromEntityId);
        const toInside = zoomedSubtreeIds.has(bus.toEntityId);
        if (fromInside === toInside) continue;

        const externalId = fromInside ? bus.toEntityId : bus.fromEntityId;
        const internalId = fromInside ? bus.fromEntityId : bus.toEntityId;
        const rawExternal = entityById.get(externalId);
        if (!rawExternal) continue;

        const domainEntity = resolveExternalDomainEntity(rawExternal);
        const internalVisibleId =
          descendantToVisibleMap[internalId] ??
          (nodesById[internalId] ? internalId : null);

        const groupKey = domainEntity.id;
        let bg = boundaryGroups.get(groupKey);
        if (!bg) {
          bg = {
            externalEntity: domainEntity,
            distinctRawPeers: new Set<string>(),
            internalCounts: new Map<string, number>(),
            busTargetsByBusId: {},
            incomingCount: 0,
            outgoingCount: 0,
            buses: [],
          };
          boundaryGroups.set(groupKey, bg);
        }
        bg.distinctRawPeers.add(rawExternal.id);
        if (internalVisibleId) {
          bg.internalCounts.set(
            internalVisibleId,
            (bg.internalCounts.get(internalVisibleId) ?? 0) + 1,
          );
          bg.busTargetsByBusId[bus.id] = internalVisibleId;
        }
        if (toInside) bg.incomingCount += 1;
        else bg.outgoingCount += 1;
        bg.buses.push(bus);
      }

      const pickPrimaryInternalId = (bg: BoundaryGroup): string | null => {
        let bestId: string | null = null;
        let bestScore = -1;
        for (const [id, cnt] of bg.internalCounts.entries()) {
          // On stacked floors prefer the lowest floor (Physical Silicon Z=0) for clean external port anchoring
          const node = nodesById[id];
          const floorBias = stackedFloorPlacement
            ? (stackedFloorPlacement.floorCount - (node?.stackFloorLevel ?? 0)) * 0.35
            : 0;
          const score = cnt + floorBias;
          if (score > bestScore) {
            bestScore = score;
            bestId = id;
          }
        }
        return bestId;
      };

      const leftGroups: Array<{ bg: BoundaryGroup; internalVisibleId: string | null }> = [];
      const rightGroups: Array<{ bg: BoundaryGroup; internalVisibleId: string | null }> = [];
      for (const bg of boundaryGroups.values()) {
        const internalVisibleId = pickPrimaryInternalId(bg);
        if (stackedFloorPlacement) {
          // On Z-stacked isometric floors, Left wing hosts the large Floor Header Cards;
          // Right-front rim hosts all consolidated external domain ports cleanly with ZERO collisions!
          rightGroups.push({ bg, internalVisibleId });
        } else if (bg.incomingCount > bg.outgoingCount) {
          leftGroups.push({ bg, internalVisibleId });
        } else {
          rightGroups.push({ bg, internalVisibleId });
        }
      }

      // Compute 2D content bounds of internal nodes & (in Top-Down/normal mode) trunk/edge bends
      let cMinX = Number.POSITIVE_INFINITY;
      let cMinY = Number.POSITIVE_INFINITY;
      let cMaxX = Number.NEGATIVE_INFINITY;
      let cMaxY = Number.NEGATIVE_INFINITY;

      for (const n of [...zones, ...blocks]) {
        cMinX = Math.min(cMinX, n.rect.x);
        cMinY = Math.min(cMinY, n.rect.y);
        cMaxX = Math.max(cMaxX, n.rect.x + n.rect.width);
        cMaxY = Math.max(cMaxY, n.rect.y + n.rect.height);
      }
      if (!stackedFloorPlacement) {
        const edgeSourceForBounds = useDrilledTierBands ? tierTrunks : edges;
        for (const e of edgeSourceForBounds) {
          for (const pt of e.points2D) {
            cMinX = Math.min(cMinX, pt.x);
            cMinY = Math.min(cMinY, pt.y);
            cMaxX = Math.max(cMaxX, pt.x);
            cMaxY = Math.max(cMaxY, pt.y);
          }
        }
      }
      if (!Number.isFinite(cMinX)) {
        cMinX = 0;
        cMinY = 0;
        cMaxX = BLOCK_WIDTH;
        cMaxY = BLOCK_HEIGHT;
      }

      const leftCorridor = stackedFloorPlacement
        ? 12
        : leftGroups.length > 0
          ? Math.min(92, 60 + leftGroups.length * 4)
          : 36;
      const rightCorridor = stackedFloorPlacement
        ? 16
        : rightGroups.length > 0
          ? Math.min(92, 60 + rightGroups.length * 4)
          : 36;
      const topMargin = stackedFloorPlacement ? 16 : 74;
      const bottomMargin = stackedFloorPlacement ? 16 : 42;

      const maxSidePorts = Math.max(leftGroups.length, rightGroups.length);
      const minPortSpanH = stackedFloorPlacement
        ? 0
        : 136 + Math.max(0, maxSidePorts - 1) * (maxSidePorts >= 6 ? 46 : 42);
      const rawChassisH = cMaxY - cMinY + topMargin + bottomMargin;
      const extraH = Math.max(0, minPortSpanH - rawChassisH);

      const chassisRect: Rect2D = stackedFloorPlacement
        ? {
            x: 0,
            y: 0,
            width: stackedFloorPlacement.bandWidth,
            height: stackedFloorPlacement.floorHeight,
          }
        : {
            x: cMinX - leftCorridor,
            y: cMinY - topMargin - extraH * 0.35,
            width: cMaxX - cMinX + leftCorridor + rightCorridor,
            height: rawChassisH + extraH,
          };

      const buildSidePorts = (
        sideGroups: Array<{ bg: BoundaryGroup; internalVisibleId: string | null }>,
        side: 'left' | 'right',
      ): IsoBoundaryPort[] => {
        if (sideGroups.length === 0) return [];

        const sorted = [...sideGroups].sort((a, b) => {
          const na = a.internalVisibleId ? nodesById[a.internalVisibleId] : null;
          const nb = b.internalVisibleId ? nodesById[b.internalVisibleId] : null;
          const ya = na ? na.rect.y + na.rect.height * 0.5 : chassisRect.y + chassisRect.height * 0.5;
          const yb = nb ? nb.rect.y + nb.rect.height * 0.5 : chassisRect.y + chassisRect.height * 0.5;
          return ya - yb || b.bg.buses.length - a.bg.buses.length || a.bg.externalEntity.name.localeCompare(b.bg.externalEntity.name);
        });

        const usableTop = stackedFloorPlacement
          ? Math.min(chassisRect.height * 0.54, 102)
          : chassisRect.y + Math.min(118, chassisRect.height * 0.26);
        const usableBottom = stackedFloorPlacement
          ? chassisRect.height + 10
          : chassisRect.y + chassisRect.height - 34;
        const usableSpan = Math.max(36, usableBottom - usableTop);

        return sorted.map(({ bg, internalVisibleId }, idx) => {
          const sortedBuses = [...bg.buses].sort(
            (b1, b2) =>
              (b1.interconnectType ? 0 : 1) - (b2.interconnectType ? 0 : 1) ||
              planeRank(b1.plane) - planeRank(b2.plane),
          );
          const rep = sortedBuses[0];
          const planeCounts: Partial<Record<PlaneId, number>> = {};
          for (const b of sortedBuses) {
            planeCounts[b.plane] = (planeCounts[b.plane] ?? 0) + 1;
          }
          const dominantPlane = (Object.keys(planeCounts) as PlaneId[]).sort(
            (p, q) => (planeCounts[q] ?? 0) - (planeCounts[p] ?? 0) || planeRank(p) - planeRank(q),
          )[0];

          const frac = sorted.length === 1 ? 0.5 : idx / (sorted.length - 1);
          const portY = usableTop + usableSpan * frac;
          const portX = stackedFloorPlacement
            ? chassisRect.width + 10
            : side === 'left'
              ? chassisRect.x + 8
              : chassisRect.x + chassisRect.width - 8;
          const port2D: IsoPoint = { x: portX, y: portY };

          const internalNode = internalVisibleId ? nodesById[internalVisibleId] : null;
          let points2D: IsoPoint[] = [];

          if (stackedFloorPlacement) {
            // Short clean gold-finger stub exiting Floor 0's lower-right edge (clear of North-East bypass shafts!)
            points2D = [
              { x: chassisRect.width - 4, y: portY },
              port2D,
            ];
          } else if (internalNode) {
            const targetY = internalNode.rect.y + internalNode.rect.height * 0.5;
            if (side === 'left') {
              const targetX = useDrilledTierBands ? Math.max(0, internalNode.rect.x) : internalNode.rect.x;
              const laneX = chassisRect.x + 28 + ((idx * 14) % Math.max(18, leftCorridor - 42));
              points2D = [
                port2D,
                { x: laneX, y: portY },
                { x: laneX, y: targetY },
                { x: targetX, y: targetY },
              ];
            } else {
              const sourceX = internalNode.rect.x + internalNode.rect.width;
              const laneX =
                chassisRect.x +
                chassisRect.width -
                28 -
                ((idx * 14) % Math.max(18, rightCorridor - 42));
              points2D = [
                { x: sourceX, y: targetY },
                { x: laneX, y: targetY },
                { x: laneX, y: portY },
                port2D,
              ];
            }
          }

          const pointsIso = points2D.map((pt) => toIso(pt.x, pt.y, EDGE_ELEVATION_Z));
          const portId = `bport:${side}:${bg.externalEntity.id}`;
          for (const b of sortedBuses) {
            if (!busToEdgeId[b.id]) {
              busToEdgeId[b.id] = portId;
            }
          }

          return {
            id: portId,
            side,
            externalEntity: bg.externalEntity,
            externalZoneLabel: resolveExternalContextLabel(bg.externalEntity),
            internalVisibleId,
            isConsolidatedDomainPort:
              bg.distinctRawPeers.size > 1 || sortedBuses.length > 1 || undefined,
            internalFloorLevel: stackedFloorPlacement ? 0 : undefined,
            stackFloorHeight: stackedFloorPlacement?.floorHeight,
            busTargetsByBusId: bg.busTargetsByBusId,
            bus: rep,
            buses: sortedBuses,
            busIds: sortedBuses.map((b) => b.id),
            count: sortedBuses.length,
            dominantPlane,
            bidirectional: bg.incomingCount > 0 && bg.outgoingCount > 0,
            interconnectBadge: formatBusInterconnectBadge(rep, 22),
            medium: resolveBusMedium(rep),
            port2D,
            portIso: toIso(port2D.x, port2D.y, EDGE_ELEVATION_Z),
            points2D,
            pointsIso,
            svgPath: pointsIso.length >= 2 ? pointsToSvgPath(pointsIso, false) : '',
          };
        });
      };

      const boundaryPorts = [
        ...buildSidePorts(leftGroups, 'left'),
        ...buildSidePorts(rightGroups, 'right'),
      ];

      // Chassis slab sits from z = 0 (board surface) down to z = -CHASSIS_EXTRUDE_DEPTH
      const isoTopFace = extrudeTopFace(chassisRect, 0);
      const { x, y, width, height } = chassisRect;
      const isoLeftFace: IsoPoint[] = [
        toIso(x, y + height, 0),
        toIso(x + width, y + height, 0),
        toIso(x + width, y + height, -CHASSIS_EXTRUDE_DEPTH),
        toIso(x, y + height, -CHASSIS_EXTRUDE_DEPTH),
      ];
      const isoRightFace: IsoPoint[] = [
        toIso(x + width, y + height, 0),
        toIso(x + width, y, 0),
        toIso(x + width, y, -CHASSIS_EXTRUDE_DEPTH),
        toIso(x + width, y + height, -CHASSIS_EXTRUDE_DEPTH),
      ];
      const inset = 18;
      const innerFloorFace = extrudeTopFace(
        {
          x: x + inset,
          y: y + inset,
          width: Math.max(40, width - inset * 2),
          height: Math.max(40, height - inset * 2),
        },
        0,
      );

      chassis = {
        entity: zoomedEntity,
        rect: chassisRect,
        extrudeDepth: CHASSIS_EXTRUDE_DEPTH,
        isoTopFace,
        isoLeftFace,
        isoRightFace,
        innerFloorFace,
        topPath: pointsToSvgPath(isoTopFace, true),
        leftPath: pointsToSvgPath(isoLeftFace, true),
        rightPath: pointsToSvgPath(isoRightFace, true),
        innerFloorPath: pointsToSvgPath(innerFloorFace, true),
        // Anchor chassis nameplate cleanly in open sky ABOVE top-North apex (never overlapping Floor 3 Row 0!)
        nameplateIso: stackedFloorPlacement
          ? toIso(0, 0, 32)
          : toIso(x, y, 26),
        boundaryPorts,
        isStackedFloorChassis: Boolean(stackedFloorPlacement) || undefined,
        stackFloorCount: stackedFloorPlacement?.floorCount,
        stackFloorHeight: stackedFloorPlacement?.floorHeight,
      };
    }
  }

  /* ----------------------------------------------------------------------- */
  /* Compute Global Isometric Scene Bounds                                   */
  /* ----------------------------------------------------------------------- */

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  const includePoint = (pt: IsoPoint) => {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  };

  for (const node of [...zones, ...blocks]) {
    const defaultLiftY = node.isFloatingGlassPlane
      ? computeFloatingPlaneLiftY(
          node.elevationTier,
          node.floatingLiftPx > 0 ? node.floatingLiftPx : undefined,
          ZSTACK_DEFAULT_EXPLODE,
        )
      : node.isStackedFloor
        ? computeStackFloorLiftY(
            node.stackFloorLevel,
            node.stackFloorHeight,
            ZSTACK_DEFAULT_EXPLODE,
          )
        : 0;

    for (const pt of node.isoTopFace) includePoint({ x: pt.x, y: pt.y + defaultLiftY });
    for (const pt of node.isoLeftFace) includePoint({ x: pt.x, y: pt.y + defaultLiftY });
    for (const pt of node.isoRightFace) includePoint({ x: pt.x, y: pt.y + defaultLiftY });
    for (const anchor of node.anchorTargets) includePoint(anchor.centerIso);

    if (node.kind === 'block' && node.isoTopFace.length > 0) {
      if (node.isFloatingGlassPlane) {
        // Reserve full top & wide horizontal headroom for counter-transformed floating glass callout pills at Z+1 / Z+2
        const pillAnchor = getMacroNodeCalloutAnchorIso(node.rect, {
          isFloatingGlassPlane: true,
          layerKind: node.layerKind,
        });
        const pillY = pillAnchor.y + defaultLiftY;
        const topY = Math.min(node.isoTopFace[0].y + defaultLiftY - 24, pillY - 28);
        includePoint({ x: pillAnchor.x - 195, y: topY });
        includePoint({ x: pillAnchor.x + 210, y: topY });
        includePoint({ x: pillAnchor.x + 210, y: pillY + 24 });
      } else {
        const hasFloatingSwOverlay =
          Boolean(node.isMacroAssembly) &&
          node.previewChildren.some(
            (ch) =>
              ch.layerKind === 'software-plane' || ch.visualArchetype === 'software-stack',
          );
        const topClearance = hasFloatingSwOverlay
          ? 46 + ZSTACK_DEFAULT_EXPLODE * 42 + 36
          : node.isMacroAssembly
            ? 32
            : 24;
        includePoint({
          x: node.centerIso.x,
          y: node.isoTopFace[0].y + defaultLiftY - topClearance,
        });
        if (node.isMacroAssembly) {
          // Reserve exact clearance for Z=0 front-south rim hardware callout pills
          const frontPill = getMacroNodeCalloutAnchorIso(node.rect, {
            isFloatingGlassPlane: false,
            layerKind: node.layerKind,
          });
          includePoint({ x: frontPill.x - 135, y: frontPill.y + 26 });
          includePoint({ x: frontPill.x + 135, y: frontPill.y + 26 });
        }
      }
    }
    if (node.kind === 'zone') {
      if (node.isStackedFloor) {
        // Dedicated left-gutter architectural Floor Header Card anchored cleanly at West tip bevel (leader=-62 + card ~336)
        const westAnchor = toIso(node.rect.x, node.rect.y + node.rect.height, -10);
        includePoint({ x: westAnchor.x - 400, y: westAnchor.y + defaultLiftY - 4 });
        includePoint({ x: westAnchor.x - 10, y: westAnchor.y + defaultLiftY + 48 });
      } else {
        const topEdgeMid = toIso(
          node.rect.x + Math.min(node.rect.width * 0.36, 86),
          node.rect.y,
          0,
        );
        includePoint({ x: topEdgeMid.x - 115, y: topEdgeMid.y - 38 });
        includePoint({ x: topEdgeMid.x + 115, y: topEdgeMid.y + 10 });
      }
      if (node.isoTopFace[2]) {
        includePoint({ x: node.isoTopFace[2].x, y: node.isoTopFace[2].y + defaultLiftY + 22 });
      }
    }
  }
  const edgesForGlobalBounds = useDrilledTierBands ? tierTrunks : edges;
  for (const edge of edgesForGlobalBounds) {
    if (edge.floorRiserWaypoints && edge.floorRiserWaypoints.length > 0) {
      for (const wp of edge.floorRiserWaypoints) {
        const ly = computeStackFloorLiftY(wp.floorLevel, edge.stackFloorHeight, ZSTACK_DEFAULT_EXPLODE);
        includePoint({ x: wp.pt.x, y: wp.pt.y + ly });
      }
    } else {
      for (const pt of edge.pointsIso) includePoint(pt);
    }
  }
  if (chassis) {
    const topFloorLift = chassis.isStackedFloorChassis
      ? computeStackFloorLiftY(
          Math.max(0, (chassis.stackFloorCount ?? 1) - 1),
          chassis.stackFloorHeight,
          ZSTACK_DEFAULT_EXPLODE,
        )
      : 0;
    if (!chassis.isStackedFloorChassis) {
      for (const pt of chassis.isoTopFace) includePoint(pt);
      for (const pt of chassis.isoLeftFace) includePoint(pt);
      for (const pt of chassis.isoRightFace) includePoint(pt);
    }
    includePoint({ x: chassis.nameplateIso.x - 165, y: chassis.nameplateIso.y + topFloorLift - 56 });
    includePoint({ x: chassis.nameplateIso.x + 165, y: chassis.nameplateIso.y + topFloorLift + 10 });
    const leftPortCount = chassis.boundaryPorts.filter((p) => p.side === 'left').length;
    const rightPortCount = chassis.boundaryPorts.filter((p) => p.side === 'right').length;
    for (const port of chassis.boundaryPorts) {
      const pLift = chassis.isStackedFloorChassis
        ? computeStackFloorLiftY(port.internalFloorLevel, port.stackFloorHeight, ZSTACK_DEFAULT_EXPLODE)
        : 0;
      const denseSide = (port.side === 'left' ? leftPortCount : rightPortCount) >= 6;
      const mag = denseSide ? 198 : 158;
      const lateralPad = port.side === 'left' ? -mag : mag;
      includePoint({ x: port.portIso.x + lateralPad, y: port.portIso.y + pLift - 18 });
      includePoint({ x: port.portIso.x + lateralPad * 0.2, y: port.portIso.y + pLift + 18 });
    }
  }

  if (!Number.isFinite(minX)) {
    minX = -200;
    minY = -200;
    maxX = 200;
    maxY = 200;
  }

  const padding = mode === 'macro' ? 16 : isRootTieredBoard ? 24 : stackedFloorPlacement ? 22 : 32;
  minX -= padding;
  minY -= padding;
  maxX += padding;
  maxY += padding;

  return {
    mode,
    zones,
    blocks,
    nodesById,
    edges,
    tierTrunks,
    isLayeredTierBoard: useDrilledTierBands,
    isStackedFloorLayout: Boolean(stackedFloorPlacement),
    floorGuideCorners: stackedFloorPlacement?.floorGuideCorners,
    stackFloorCount: stackedFloorPlacement?.floorCount,
    stackFloorHeight: stackedFloorPlacement?.floorHeight,
    chassis,
    busToEdgeId,
    descendantToVisibleMap,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    },
  };
}
