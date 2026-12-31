import {
  extrudeLeftFace,
  extrudeRightFace,
  extrudeTopFace,
  formatBusInterconnectBadge,
  fromIso,
  pointsToSvgPath,
  resolveBusMedium,
  resolveWireStyleFamily,
  toIso,
  type CadViewPresetKind,
  type IsoPoint,
  type Rect2D,
} from '../components/iso/isoMath';
import {
  detectPhysicalNandArray,
  type DetectedNandArray,
} from '../lib/nandHierarchy';
import type {
  ArchitecturalLayerKind,
  BusLink,
  Entity,
  InterconnectMedium,
  PlaneId,
} from '../schema/atlas';

/**
 * Unified High-Resolution Single-Page Architectural Schematic layout mode.
 * Legacy mode tokens (`auto`, `macro`, `overview`, `detailed`) remain accepted in
 * `IsoLayoutMode` for URL and test compatibility and always resolve cleanly to `'unified'`.
 */
export type IsoLayoutMode = 'unified' | 'auto' | 'macro' | 'overview' | 'detailed';
export type ResolvedIsoLayoutMode = 'unified';

export type IsoEdgeChannelKind =
  | 'data'
  | 'control'
  | 'oob-security'
  | 'spec-governance';

export interface IsoNandCutawayBay {
  nand: DetectedNandArray;
  /** 2D layout rectangle allocated for the dedicated NAND cutaway bay. */
  rect2D: Rect2D;
  /** Isometric world center of the bay. */
  isoCenter: IsoPoint;
  /** Isometric world bounding box for camera fitting, minimap, and focus glide. */
  isoBounds: IsoLayoutBounds;
  /** Native SVG top-left anchor `(x, y)` and dimensions `(width, height)` inside world SVG space. */
  anchorX: number;
  anchorY: number;
  width: number;
  height: number;
  /** Left-edge isometric bus docking point where the Flash Channel highway enters the bay. */
  flashBusEntryIso: IsoPoint;
  /** True when the 3D NAND Cutaway Bay is expanded to full high-res 640x420 detail; false for calm compact cutaway. */
  isExpanded?: boolean;
}

export interface ComputeIsoLayoutInput {
  entities: Entity[];
  buses: BusLink[];
  zoomEntityId: string | null;
  activePlanes: PlaneId[];
  maxDepth?: number;
  mode?: IsoLayoutMode;
  /** Optional entity IDs to exclude cleanly from the unified sheet (e.g. hide-bypassed mode). */
  hiddenEntityIds?: Set<string>;
  /** Optional bypassed entity IDs forwarded to physical NAND tier metadata. */
  bypassedEntityIds?: Set<string>;
  /** Domain / NAND root IDs currently unfolded in-place on the unified sheet (empty = calm folded overview). */
  expandedZoneIds?: Iterable<string>;
  /** When true (Pure 3D Hardware Bench mode), remaps hidden non-physical OOB/control bus endpoints onto their kept physical hardware anchors. */
  projectHiddenBusesToAnchors?: boolean;
  /** Kept for compatibility with existing callers. */
  stackedTierFloors?: boolean;
  /** Kept for compatibility with existing callers. */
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
  | 'userspace'
  | 'virtualization'
  | 'kernel'
  | 'hardware'
  | 'protocol'
  | 'logical'
  | 'compliance';

const SOFTWARE_PLANE_CATEGORY_RE =
  /^(?:firmware-engine|background-engine|firmware-unit|software(?:-[a-z0-9-]+)?|userspace(?:-[a-z0-9-]+)?|kernel(?:-[a-z0-9-]+)?|guest-[a-z0-9-]+|hypervisor(?:-[a-z0-9-]+)?|vmm(?:-[a-z0-9-]+)?|container(?:-[a-z0-9-]+)?|virtual-machine|virtualization-tier|virtualization-layer|virtio(?:-[a-z0-9-]+)?|bare-metal-tenant|gpu-tenancy|gpu-partition)$/;

const FIRMWARE_CATEGORY_RE = /^(?:firmware-engine|background-engine|firmware-unit)$/;

function normalizeCategoryToken(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw.trim().toLowerCase().replace(/[\s_]+/g, '-');
}

/**
 * Domain-agnostic resolver for an entity's effective `ArchitecturalLayerKind`
 * (100% metadata-driven — ZERO hardcoded entity IDs):
 *  a) Returns `entity.layerKind` when explicitly declared;
 *  b) Classifies domain-agnostic software, firmware, and virtualization categories
 *     as `'software-plane'`;
 *  c) Walks `parentId` upward via `entityById` (cycle-safe) and inherits the nearest
 *     ancestor's effective `layerKind`.
 */
export function resolveEffectiveLayerKind(
  entity: Entity,
  entityById: Map<string, Entity>,
): ArchitecturalLayerKind | undefined {
  if (entity.layerKind) {
    return entity.layerKind;
  }

  const catNorm = normalizeCategoryToken(entity.category);
  if (catNorm && SOFTWARE_PLANE_CATEGORY_RE.test(catNorm)) {
    return 'software-plane';
  }

  const seen = new Set<string>([entity.id]);
  let curParentId: string | null = entity.parentId;
  while (curParentId !== null && !seen.has(curParentId)) {
    seen.add(curParentId);
    const ancestor = entityById.get(curParentId);
    if (!ancestor) break;
    if (ancestor.layerKind) {
      return ancestor.layerKind;
    }
    const ancCat = normalizeCategoryToken(ancestor.category);
    if (ancCat && SOFTWARE_PLANE_CATEGORY_RE.test(ancCat)) {
      return 'software-plane';
    }
    curParentId = ancestor.parentId;
  }

  return undefined;
}

function withEffectiveLayerKind(
  entity: Entity,
  effectiveLayerKind: ArchitecturalLayerKind | undefined,
): Entity {
  return effectiveLayerKind && !entity.layerKind
    ? { ...entity, layerKind: effectiveLayerKind }
    : entity;
}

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
    catNorm === 'userspace-tier' ||
    catNorm === 'userspace-layer' ||
    /\b(user-?space|userspace|bypass-tier|io-engine|spdk)\b/.test(tokens)
  ) {
    return { kind: 'userspace', rank: 5 };
  }
  if (
    iconNorm === 'app' ||
    catNorm === 'software-tier' ||
    /\b(app|application|runtime|workload|framework|terminal)\b/.test(tokens)
  ) {
    return { kind: 'application', rank: 0 };
  }
  if (
    entity.layerKind === 'software-plane' ||
    (catNorm !== '' && SOFTWARE_PLANE_CATEGORY_RE.test(catNorm)) ||
    (entity.elevationTier ?? 0) >= 1
  ) {
    return { kind: 'application', rank: (entity.elevationTier ?? 1) >= 2 ? 4 : 14 };
  }
  if (catNorm === 'hardware-tier' || /\b(hardware|silicon|physical)\b/.test(tokens)) {
    return { kind: 'hardware', rank: 30 };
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
  /** Number of direct children in the active dataset. */
  directChildCount: number;
  /** Number of links whose endpoints both fall inside this node's subtree. */
  internalLinkCount: number;
  /** True when this node hides deeper levels. */
  isCollapsed: boolean;
  /** Visible ancestor node id (zone that contains this node), or null at the top. */
  visibleParentId: string | null;
  /** Immediate children summary. */
  previewChildren: IsoPreviewChild[];
  /** Kept for compatibility. */
  isMacroAssembly?: boolean;
  /** True when this zone is a top-level domain slab. */
  isOverviewZone?: boolean;
  /** Unified single-page schematic band assignment ('hardware' = Band A spine, 'model-spec' = Band B blueprint). */
  sheetBand?: 'hardware' | 'model-spec';
  /** Human-readable architectural band tag rendered on unified zone headers. */
  bandTag?: string;
  /** True when this zone belongs to the Unified High-Res Single-Page schematic. */
  isUnifiedZone?: boolean;
  /** True when this block belongs to the Unified High-Res Single-Page schematic. */
  isUnifiedBlock?: boolean;
  /** True when this unified domain zone is currently folded into a calm overview pad. */
  isFolded?: boolean;
  /** True when this unified domain zone contains sub-components that can be expanded/folded in-place. */
  isExpandable?: boolean;
  /** Count of active functional sub-components revealed when this unified domain zone is expanded. */
  expandedChildCount?: number;
  /** True when this expanded root renders as a frameless dashed domain outline around detached tier boards. */
  isFramelessDomainGroup?: boolean;
  /** Legacy compatibility fields. */
  isStackBand?: boolean;
  isStackedFloor?: boolean;
  stackBandIndex?: number;
  stackFloorLevel?: number;
  stackFloorHeight?: number;
  stackFloorCount?: number;
  stackBandKind?: StackBandKind;
  unwrappedWrappers?: string[];
  elevationTier: 0 | 1 | 2;
  layerKind?: ArchitecturalLayerKind;
  isFloatingGlassPlane: boolean;
  anchorTargets: IsoAnchorTarget[];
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
  /** Representative bus (first in `buses`). */
  bus: BusLink;
  /** All buses folded into this drawn edge (sorted: dominant plane first, then label). */
  buses: BusLink[];
  busIds: string[];
  count: number;
  dominantPlane: PlaneId;
  planeCounts: Partial<Record<PlaneId, number>>;
  /** True when the folded buses run in both directions between the two nodes. */
  bidirectional: boolean;
  /** Rich interconnect type + bandwidth/width badge text. */
  interconnectBadge: string;
  /** Physical/logical medium of the primary bus for multi-rail trace styling. */
  medium: InterconnectMedium;
  sourceVisibleId: string;
  targetVisibleId: string;
  /** Every visible node touched by at least one folded bus. */
  endpointNodeIds: string[];
  points2D: IsoPoint[];
  pointsIso: IsoPoint[];
  svgPath: string;
  labelAnchorIso: IsoPoint;
  /** True when resting wire label is suppressed (shown on hover/select/active flow). */
  labelHiddenByCollision?: boolean;
  isCrossPlaneLink?: boolean;
  sourceIsFloating?: boolean;
  targetIsFloating?: boolean;
  sourceElevationTier?: 0 | 1 | 2;
  targetElevationTier?: 0 | 1 | 2;
  sourceFloatingLiftPx?: number;
  targetFloatingLiftPx?: number;
  isLayeredBoardEdge?: boolean;
  isIntraBandEdge?: boolean;
  isTierTrunk?: boolean;
  wireFamilyId?: string;
  sourceBandIndex?: number;
  targetBandIndex?: number;
  sourceFloorLevel?: number;
  targetFloorLevel?: number;
  stackFloorHeight?: number;
  floorRiserWaypoints?: Array<{ pt: IsoPoint; floorLevel: number }>;
  isExteriorRiser?: boolean;
  trunkLabelOffsetY?: number;
  /** Semantic channel classification used for untangled schematic routing & resting visibility. */
  channelKind?: IsoEdgeChannelKind;
  /** True for primary inter-assembly Band A spine highways that keep concise resting badges. */
  isPrimarySpine?: boolean;
  /** True for the dedicated multi-channel Flash Bus connecting the SSD Controller to the 3D NAND Cutaway Bay. */
  isNandFlashBus?: boolean;
}

export interface IsoBoundaryPort {
  id: string;
  side: 'left' | 'right';
  externalEntity: Entity;
  externalZoneLabel?: string;
  internalVisibleId: string | null;
  isConsolidatedDomainPort?: boolean;
  internalFloorLevel?: number;
  stackFloorHeight?: number;
  busTargetsByBusId?: Record<string, string>;
  bus: BusLink;
  buses: BusLink[];
  busIds: string[];
  count: number;
  dominantPlane: PlaneId;
  bidirectional: boolean;
  interconnectBadge: string;
  medium: InterconnectMedium;
  port2D: IsoPoint;
  portIso: IsoPoint;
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
  tierTrunks?: IsoLayoutEdge[];
  isLayeredTierBoard?: boolean;
  isStackedFloorLayout?: boolean;
  floorGuideCorners?: IsoPoint[];
  stackFloorCount?: number;
  stackFloorHeight?: number;
  chassis: IsoDrilledChassisLayout | null;
  /** Dedicated embedded pure-SVG 3D NAND Cutaway Bay positioned beside the SSD Controller SoC. */
  nandCutawayBay?: IsoNandCutawayBay | null;
  /** True when computed by the Unified High-Res Single-Page 2-Band layout engine. */
  isUnifiedSheet?: boolean;
  /** bus id -> drawn edge id (only for buses that are drawn). */
  busToEdgeId: Record<string, string>;
  descendantToVisibleMap: Record<string, string>;
  bounds: IsoLayoutBounds;
}

/* ------------------------------------------------------------------------- */
/* Unified High-Res Single-Page Geometry Constants                           */
/* ------------------------------------------------------------------------- */

const UNIFIED_CARD_W = 224;
const UNIFIED_CARD_H = 96;
const UNIFIED_CARD_GAP_X = 26;
const UNIFIED_CARD_GAP_Y = 44;

const UNIFIED_ZONE_PAD_TOP = 128;
const UNIFIED_ZONE_PAD_LEFT = 72;
const UNIFIED_ZONE_PAD_RIGHT = 28;
const UNIFIED_ZONE_PAD_BOTTOM = 28;

const UNIFIED_SUBZONE_PAD_TOP = 64;
const UNIFIED_SUBZONE_PAD_LEFT = 34;
const UNIFIED_SUBZONE_PAD_RIGHT = 24;
const UNIFIED_SUBZONE_PAD_BOTTOM = 22;
const UNIFIED_DETACHED_TIER_GAP_Y = 96;
const UNIFIED_SUBGROUP_EXTRA_GAP_Y = 18;

const UNIFIED_ZONE_GAP_X = 120;
const UNIFIED_INTER_BAND_CORRIDOR_Y = 160;
const UNIFIED_FLASH_CORRIDOR_X = 152;

const UNIFIED_FOLDED_HW_W = 316;
const UNIFIED_FOLDED_HW_H = 172;
const UNIFIED_FOLDED_MODEL_W = 296;
const UNIFIED_FOLDED_MODEL_H = 158;

const UNIFIED_NAND_COMPACT_W = 400;
const UNIFIED_NAND_COMPACT_H = 262;
const UNIFIED_NAND_FULL_W = 640;
const UNIFIED_NAND_FULL_H = 420;

const UNIFIED_BLOCK_EXTRUDE_Z = 18;
const UNIFIED_ZONE_EXTRUDE_Z = 14;
const UNIFIED_SUBZONE_EXTRUDE_Z = 8;
const UNIFIED_EDGE_Z = 8;

const STACK_FLOOR_H_DEFAULT = 190;

const PLANE_ORDER: PlaneId[] = [
  'in-band-data',
  'control-admin',
  'oob-management',
  'security-crypto',
  'mutation-fault',
];

function planeRank(plane: PlaneId): number {
  const idx = PLANE_ORDER.indexOf(plane);
  return idx === -1 ? PLANE_ORDER.length : idx;
}

/* ------------------------------------------------------------------------- */
/* Exported Hierarchy & Compatibility Helpers                                */
/* ------------------------------------------------------------------------- */

export function computeStackFloorLiftY(
  floorLevel: number | undefined,
  floorHeight: number | undefined,
  explodeFactor: number,
  preset: CadViewPresetKind = 'isometric',
): number {
  if (preset === 'top-down' || !floorLevel || floorLevel <= 0) return 0;
  const h = floorHeight ?? STACK_FLOOR_H_DEFAULT;
  const safeExplode = Math.max(0, Math.min(1, explodeFactor));
  const galleryGap = 72 + safeExplode * 86;
  const presetMult = preset === 'side-stack' ? 1.14 : 1;
  return -floorLevel * (h + galleryGap) * presetMult;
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
  _requestedMode: IsoLayoutMode,
  _zoomEntityId: string | null,
  _entitiesOrMap: Entity[] | Map<string, Entity>,
): ResolvedIsoLayoutMode {
  return 'unified';
}

/* ------------------------------------------------------------------------- */
/* Domain-Agnostic Unified Band, Tree & Edge Classifiers                     */
/* ------------------------------------------------------------------------- */

function classifyUnifiedSheetBand(
  root: Entity,
  effectiveLayerKind?: ArchitecturalLayerKind,
): 'hardware' | 'model-spec' {
  const layerKind = effectiveLayerKind ?? root.layerKind;
  if (
    layerKind === 'physical-chassis' ||
    layerKind === 'physical-interconnect'
  ) {
    return 'hardware';
  }
  if (
    layerKind === 'protocol-plane' ||
    layerKind === 'logical-plane' ||
    layerKind === 'compliance-plane' ||
    layerKind === 'software-plane'
  ) {
    return 'model-spec';
  }
  if ((root.elevationTier ?? 0) >= 1) {
    return 'model-spec';
  }
  if (!root.planeTags.includes('in-band-data')) {
    return 'model-spec';
  }
  return 'hardware';
}

function resolveUnifiedBandTag(
  entity: Entity,
  band: 'hardware' | 'model-spec',
  effectiveLayerKind?: ArchitecturalLayerKind,
): string {
  const layerKind = effectiveLayerKind ?? entity.layerKind;
  if (layerKind === 'physical-interconnect') return 'INTERCONNECT FABRIC';
  if (layerKind === 'physical-chassis') return 'PHYSICAL HARDWARE';
  if (layerKind === 'protocol-plane') return 'PROTOCOL MODEL';
  if (layerKind === 'logical-plane') return 'LOGICAL MODEL';
  if (layerKind === 'compliance-plane') {
    return /security|oob|mgmt|crypto/i.test(`${entity.category} ${entity.name}`)
      ? 'OOB & SECURITY'
      : 'SPEC GOVERNANCE';
  }
  if (layerKind === 'software-plane') {
    const catNorm = normalizeCategoryToken(entity.category);
    if (FIRMWARE_CATEGORY_RE.test(catNorm)) {
      return 'FIRMWARE';
    }
    return 'SOFTWARE STACK';
  }
  return band === 'hardware' ? 'PHYSICAL HARDWARE' : 'ARCHITECTURAL MODEL';
}

function resolveTierSubZoneTag(
  entity: Entity,
  effectiveLayerKind?: ArchitecturalLayerKind,
): string {
  const catNorm = normalizeCategoryToken(entity.category);
  const layerKind = effectiveLayerKind ?? entity.layerKind;
  if (
    FIRMWARE_CATEGORY_RE.test(catNorm) ||
    (layerKind === 'software-plane' &&
      /\b(firmware|ftl)\b/i.test(`${entity.category} ${entity.name} ${entity.shortLabel}`))
  ) {
    return 'FIRMWARE';
  }
  const { kind } = resolveStackBandKind(withEffectiveLayerKind(entity, layerKind));
  if (kind === 'application') return 'APPLICATION';
  if (kind === 'userspace') return 'USER SPACE';
  if (kind === 'virtualization') return 'VIRTUALIZATION';
  if (kind === 'kernel') return 'OS KERNEL';
  if (kind === 'hardware') return 'PHYSICAL HW';
  if (kind === 'protocol') return 'PROTOCOL';
  if (kind === 'logical') return 'LOGICAL';
  return 'GOVERNANCE';
}

function modelPlaneSortRank(layerKind?: ArchitecturalLayerKind): number {
  if (layerKind === 'protocol-plane') return 0;
  if (layerKind === 'logical-plane') return 1;
  if (layerKind === 'software-plane') return 2;
  if (layerKind === 'compliance-plane') return 3;
  return 4;
}

function isLayeredTierRoot(
  root: Entity,
  directChildren: Entity[],
  childrenByParent: Map<string | null, Entity[]>,
  entityById: Map<string, Entity>,
): boolean {
  if (resolveEffectiveLayerKind(root, entityById) !== 'physical-chassis') return false;
  if (directChildren.length < 2) return false;
  const distinctKinds = new Set<StackBandKind>();
  let containerCount = 0;
  for (const child of directChildren) {
    const kids = childrenByParent.get(child.id) ?? [];
    if (kids.length > 0) containerCount += 1;
    const childEffectiveLayer = resolveEffectiveLayerKind(child, entityById);
    distinctKinds.add(
      resolveStackBandKind(withEffectiveLayerKind(child, childEffectiveLayer)).kind,
    );
  }
  return distinctKinds.size >= 2 && containerCount >= 2;
}

function countDescendants(
  entityId: string,
  childrenByParent: Map<string | null, Entity[]>,
  excludedIds: Set<string>,
  memo: Map<string, number>,
  visiting: Set<string>,
): number {
  const cached = memo.get(entityId);
  if (cached !== undefined) return cached;
  if (visiting.has(entityId)) return 0;
  visiting.add(entityId);
  const direct = (childrenByParent.get(entityId) ?? []).filter((c) => !excludedIds.has(c.id));
  let total = direct.length;
  for (const child of direct) {
    total += countDescendants(child.id, childrenByParent, excludedIds, memo, visiting);
  }
  visiting.delete(entityId);
  memo.set(entityId, total);
  return total;
}

function chooseUnifiedGridCols(cardCount: number, isHostTiered: boolean): number {
  if (cardCount <= 1) return 1;
  if (isHostTiered) {
    if (cardCount <= 12) return Math.min(4, cardCount);
    if (cardCount <= 24) return 5;
    return 6;
  }
  if (cardCount <= 4) return 2;
  if (cardCount <= 15) return 3;
  if (cardCount <= 28) return 4;
  return 5;
}

function buildIsoNodeGeometry(
  entity: Entity,
  kind: 'zone' | 'block',
  depth: number,
  rect: Rect2D,
  extrudeDepth: number,
  visibleParentId: string | null,
  sheetBand: 'hardware' | 'model-spec',
  bandTag: string,
  options: {
    hasVisibleChildren: boolean;
    totalDescendantCount: number;
    directChildCount: number;
    previewChildren: IsoPreviewChild[];
    unwrappedWrappers?: string[];
    stackBandKind?: StackBandKind;
    isFolded?: boolean;
    isExpandable?: boolean;
    expandedChildCount?: number;
    effectiveLayerKind?: ArchitecturalLayerKind;
    isFramelessDomainGroup?: boolean;
    isStackBand?: boolean;
    stackBandIndex?: number;
  },
): IsoLayoutNode {
  const topZ = kind === 'zone' ? 0 : extrudeDepth;
  const isoTopFace = extrudeTopFace(rect, topZ);
  const isoLeftFace =
    kind === 'zone'
      ? [
          toIso(rect.x, rect.y + rect.height, 0),
          toIso(rect.x + rect.width, rect.y + rect.height, 0),
          toIso(rect.x + rect.width, rect.y + rect.height, -extrudeDepth),
          toIso(rect.x, rect.y + rect.height, -extrudeDepth),
        ]
      : extrudeLeftFace(rect, extrudeDepth);
  const isoRightFace =
    kind === 'zone'
      ? [
          toIso(rect.x + rect.width, rect.y + rect.height, 0),
          toIso(rect.x + rect.width, rect.y, 0),
          toIso(rect.x + rect.width, rect.y, -extrudeDepth),
          toIso(rect.x + rect.width, rect.y + rect.height, -extrudeDepth),
        ]
      : extrudeRightFace(rect, extrudeDepth);

  const centerIso = toIso(
    rect.x + rect.width * 0.5,
    rect.y + rect.height * 0.5,
    topZ,
  );
  const headerAnchorIso =
    kind === 'zone'
      ? toIso(rect.x + Math.min(rect.width * 0.16, depth === 1 ? 56 : 44), rect.y + (depth === 1 ? 14 : 10), 0)
      : toIso(rect.x + rect.width * 0.5, rect.y + rect.height * 0.5, topZ + 8);

  return {
    entity,
    kind,
    depth,
    rect,
    isometricDepth: extrudeDepth,
    hasVisibleChildren: options.hasVisibleChildren,
    totalDescendantCount: options.totalDescendantCount,
    directChildCount: options.directChildCount,
    internalLinkCount: 0,
    isCollapsed: false,
    visibleParentId,
    previewChildren: options.previewChildren,
    isMacroAssembly: false,
    isOverviewZone: kind === 'zone' && depth === 1,
    sheetBand,
    bandTag,
    isUnifiedZone: kind === 'zone',
    isUnifiedBlock: kind === 'block',
    isFolded: options.isFolded,
    isExpandable: options.isExpandable,
    expandedChildCount: options.expandedChildCount,
    isFramelessDomainGroup: options.isFramelessDomainGroup,
    isStackBand: Boolean(options.isStackBand),
    isStackedFloor: false,
    stackBandIndex: options.stackBandIndex,
    stackBandKind: options.stackBandKind,
    unwrappedWrappers: options.unwrappedWrappers,
    elevationTier: 0,
    layerKind: options.effectiveLayerKind ?? entity.layerKind,
    isFloatingGlassPlane: false,
    anchorTargets: [],
    floatingLiftPx: 0,
    isoTopFace,
    isoLeftFace,
    isoRightFace,
    topPath: pointsToSvgPath(isoTopFace, true),
    leftPath: pointsToSvgPath(isoLeftFace, true),
    rightPath: pointsToSvgPath(isoRightFace, true),
    centerIso,
    headerAnchorIso,
    painterOrder: 0,
  };
}

function classifyUnifiedEdgeChannel(
  dominantPlane: PlaneId,
  srcRoot: Entity | undefined,
  tgtRoot: Entity | undefined,
  isSynthesizedAnchor: boolean,
  entityById: Map<string, Entity>,
): IsoEdgeChannelKind {
  if (isSynthesizedAnchor) return 'spec-governance';

  const srcLayerKind = srcRoot ? resolveEffectiveLayerKind(srcRoot, entityById) : undefined;
  const tgtLayerKind = tgtRoot ? resolveEffectiveLayerKind(tgtRoot, entityById) : undefined;

  const isComplianceProfile = (
    root: Entity | undefined,
    layerKind: ArchitecturalLayerKind | undefined,
  ): boolean =>
    Boolean(
      root &&
        layerKind === 'compliance-plane' &&
        /profile|compliance|spec/i.test(root.category),
    );

  if (isComplianceProfile(srcRoot, srcLayerKind) || isComplianceProfile(tgtRoot, tgtLayerKind)) {
    return 'spec-governance';
  }
  if (dominantPlane === 'oob-management' || dominantPlane === 'security-crypto') {
    return 'oob-security';
  }
  const touchesAnyCompliance =
    srcLayerKind === 'compliance-plane' || tgtLayerKind === 'compliance-plane';
  if (touchesAnyCompliance && srcRoot?.id !== tgtRoot?.id) {
    return 'spec-governance';
  }
  if (dominantPlane === 'in-band-data') {
    return 'data';
  }
  return 'control';
}

function emptyResult(): IsoLayoutResult {
  return {
    mode: 'unified',
    zones: [],
    blocks: [],
    nodesById: {},
    edges: [],
    tierTrunks: [],
    isLayeredTierBoard: false,
    isStackedFloorLayout: false,
    chassis: null,
    nandCutawayBay: null,
    isUnifiedSheet: true,
    busToEdgeId: {},
    descendantToVisibleMap: {},
    bounds: { minX: -200, minY: -200, maxX: 200, maxY: 200, width: 400, height: 400 },
  };
}

/* ------------------------------------------------------------------------- */
/* Unified High-Resolution Single-Page 2-Band Layout Engine (<15ms)          */
/* ------------------------------------------------------------------------- */

export function computeUnifiedSinglePageLayout(
  input: ComputeIsoLayoutInput,
): IsoLayoutResult {
  const {
    entities: rawEntities,
    buses: rawBuses,
    activePlanes,
    hiddenEntityIds,
    bypassedEntityIds,
    expandedZoneIds,
    projectHiddenBusesToAnchors = false,
  } = input;

  const expandedZoneSet = new Set<string>(expandedZoneIds ?? []);

  if (rawEntities.length === 0) {
    return emptyResult();
  }

  // 1. Filter hidden entities cleanly without mutating input objects
  let entities = rawEntities;
  let buses = rawBuses;
  if (hiddenEntityIds && hiddenEntityIds.size > 0) {
    const rawById = new Map(rawEntities.map((e) => [e.id, e]));
    const isHidden = (ent: Entity): boolean => {
      if (hiddenEntityIds.has(ent.id)) return true;
      let cur = ent.parentId;
      const seen = new Set<string>([ent.id]);
      while (cur !== null && !seen.has(cur)) {
        if (hiddenEntityIds.has(cur)) return true;
        seen.add(cur);
        cur = rawById.get(cur)?.parentId ?? null;
      }
      return false;
    };
    entities = rawEntities.filter((e) => !isHidden(e));
    const keptIds = new Set(entities.map((e) => e.id));
    if (projectHiddenBusesToAnchors) {
      const resolveKeptRootId = (id: string): string => {
        let cur = rawById.get(id);
        const seen = new Set<string>();
        while (cur && cur.parentId && rawById.has(cur.parentId) && !seen.has(cur.id)) {
          seen.add(cur.id);
          cur = rawById.get(cur.parentId);
        }
        return cur?.id ?? id;
      };
      const resolveKeptAnchor = (id: string): string | null => {
        if (keptIds.has(id)) return id;
        const ent = rawById.get(id);
        if (!ent?.physicalAnchorIds) return null;
        for (const aid of ent.physicalAnchorIds) {
          if (keptIds.has(aid)) return aid;
        }
        return null;
      };
      const projected: BusLink[] = [];
      for (const b of rawBuses) {
        if (keptIds.has(b.fromEntityId) && keptIds.has(b.toEntityId)) {
          projected.push(b);
        } else if (b.plane === 'oob-management') {
          const fromK = resolveKeptAnchor(b.fromEntityId);
          const toK = resolveKeptAnchor(b.toEntityId);
          if (fromK && toK && resolveKeptRootId(fromK) !== resolveKeptRootId(toK)) {
            projected.push({
              ...b,
              fromEntityId: fromK,
              toEntityId: toK,
            });
          }
        }
      }
      buses = projected;
    } else {
      buses = rawBuses.filter(
        (b) => keptIds.has(b.fromEntityId) && keptIds.has(b.toEntityId),
      );
    }
  }

  if (entities.length === 0) {
    return emptyResult();
  }

  const entityById = new Map<string, Entity>();
  const childrenByParent = new Map<string | null, Entity[]>();
  const indexById = new Map<string, number>();

  entities.forEach((entity, idx) => {
    entityById.set(entity.id, entity);
    indexById.set(entity.id, idx);
    const parentKey =
      entity.parentId !== null && entities.some((p) => p.id === entity.parentId)
        ? entity.parentId
        : null;
    const list = childrenByParent.get(parentKey) ?? [];
    list.push(entity);
    childrenByParent.set(parentKey, list);
  });

  // 2. Dynamically detect physical 3D NAND array (ZERO mutation of entity.parentId)
  const detectedNand = detectPhysicalNandArray(entities, buses, bypassedEntityIds);
  const liftedNandMediaIds = detectedNand ? detectedNand.mediaEntityIds : new Set<string>();

  const activePlaneSet = new Set<PlaneId>(activePlanes);

  // Track which entities have direct buses (used when deciding whether to keep single-child wrappers as cards)
  const directBusCount = new Map<string, number>();
  for (const bus of buses) {
    directBusCount.set(bus.fromEntityId, (directBusCount.get(bus.fromEntityId) ?? 0) + 1);
    directBusCount.set(bus.toEntityId, (directBusCount.get(bus.toEntityId) ?? 0) + 1);
  }

  // Root lookup per entity
  const rootByEntityId = new Map<string, Entity>();
  const resolveRootEntity = (entityId: string): Entity | undefined => {
    const cached = rootByEntityId.get(entityId);
    if (cached) return cached;
    let cur = entityById.get(entityId);
    const seen = new Set<string>();
    while (cur && cur.parentId !== null && entityById.has(cur.parentId) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = entityById.get(cur.parentId);
    }
    if (cur) rootByEntityId.set(entityId, cur);
    return cur;
  };
  for (const e of entities) {
    resolveRootEntity(e.id);
  }

  const descCountMemo = new Map<string, number>();
  const getDescCount = (id: string) =>
    countDescendants(id, childrenByParent, liftedNandMediaIds, descCountMemo, new Set());

  // 3. Partition roots into Band A (Physical Hardware Spine) & Band B (Mental Models & Spec Governance)
  const roots = childrenByParent.get(null) ?? [];
  const bandARoots: Entity[] = [];
  const bandBRoots: Entity[] = [];

  for (const root of roots) {
    const rootLayerKind = resolveEffectiveLayerKind(root, entityById);
    if (classifyUnifiedSheetBand(root, rootLayerKind) === 'hardware') {
      bandARoots.push(root);
    } else {
      bandBRoots.push(root);
    }
  }

  bandARoots.sort((a, b) => {
    // Place NAND host chassis root at the rightmost slot of Band A so the 160u Flash Corridor
    // flows directly into the dedicated 3D NAND Cutaway Bay.
    const aIsNandHost = detectedNand?.hostChassisRootId === a.id ? 1 : 0;
    const bIsNandHost = detectedNand?.hostChassisRootId === b.id ? 1 : 0;
    if (aIsNandHost !== bIsNandHost) return aIsNandHost - bIsNandHost;
    const tierDiff = (a.layoutTier ?? 99) - (b.layoutTier ?? 99);
    if (tierDiff !== 0) return tierDiff;
    return (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0);
  });

  bandBRoots.sort((a, b) => {
    const tierDiff = (a.layoutTier ?? 99) - (b.layoutTier ?? 99);
    if (tierDiff !== 0) return tierDiff;
    const kindDiff =
      modelPlaneSortRank(resolveEffectiveLayerKind(a, entityById)) -
      modelPlaneSortRank(resolveEffectiveLayerKind(b, entityById));
    if (kindDiff !== 0) return kindDiff;
    return (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0);
  });

  // Helper: flatten arbitrary-depth subtrees (depth 1..7+) cleanly into functional cards
  // while skipping purely structural single-child wrappers that have no direct buses/metrics/visuals.
  const collectSubtreeCards = (
    containerId: string,
    unwrappedOut: string[],
    skippedMapToFirstCard: string[],
  ): Entity[] => {
    const cards: Entity[] = [];
    const visited = new Set<string>();

    const walk = (parentId: string) => {
      const kids = (childrenByParent.get(parentId) ?? []).filter(
        (k) => !liftedNandMediaIds.has(k.id) && !visited.has(k.id),
      );
      for (const kid of kids) {
        visited.add(kid.id);
        const grandKids = (childrenByParent.get(kid.id) ?? []).filter(
          (g) => !liftedNandMediaIds.has(g.id),
        );
        if (grandKids.length === 0) {
          cards.push(kid);
          continue;
        }

        const hasDirectEngineeringSubstance =
          (directBusCount.get(kid.id) ?? 0) > 0 ||
          Boolean(kid.defaultStateVisual) ||
          Boolean(kid.metrics && kid.metrics.length > 0);

        // Flatten single-child redundant wrapper chains cleanly (while preserving nodes with real specs/buses/metrics)
        if (grandKids.length === 1 && !hasDirectEngineeringSubstance) {
          unwrappedOut.push(kid.shortLabel || kid.name);
          skippedMapToFirstCard.push(kid.id);
          walk(kid.id);
          continue;
        }

        // For multi-child sub-containers, keep the container card if it has direct substance,
        // otherwise map it cleanly onto its subtree while surfacing every leaf directly.
        if (hasDirectEngineeringSubstance) {
          cards.push(kid);
        } else {
          skippedMapToFirstCard.push(kid.id);
        }
        walk(kid.id);
      }
    };

    walk(containerId);
    return cards;
  };

  // Pre-plan every root zone's local dimensions (origin 0,0) before assigning Band B and Band A coordinates
  interface PlannedSubZone {
    entity: Entity;
    localRect: Rect2D;
    cards: Array<{ entity: Entity; localRect: Rect2D }>;
    skippedIds: string[];
  }

  interface PlannedRootZone {
    root: Entity;
    band: 'hardware' | 'model-spec';
    width: number;
    height: number;
    isFolded: boolean;
    isExpandable: boolean;
    expandedChildCount: number;
    subZones: PlannedSubZone[];
    directCards: Array<{ entity: Entity; localRect: Rect2D }>;
    unwrappedWrappers: string[];
    skippedToFirstCard: string[];
  }

  const planRootZone = (
    root: Entity,
    band: 'hardware' | 'model-spec',
  ): PlannedRootZone => {
    const directChildren = (childrenByParent.get(root.id) ?? []).filter(
      (c) => !liftedNandMediaIds.has(c.id),
    );
    const unwrappedWrappers: string[] = [];
    const skippedToFirstCard: string[] = [];
    const totalActiveSubCount = getDescCount(root.id);
    const isExpandable = totalActiveSubCount > 0;
    const isExpanded = expandedZoneSet.has(root.id);

    // Calm Folded-by-Default Overview Pad on the Unified Sheet (unfolds in-place when clicked!)
    if (!isExpanded) {
      return {
        root,
        band,
        width: band === 'hardware' ? UNIFIED_FOLDED_HW_W : UNIFIED_FOLDED_MODEL_W,
        height: band === 'hardware' ? UNIFIED_FOLDED_HW_H : UNIFIED_FOLDED_MODEL_H,
        isFolded: isExpandable,
        isExpandable,
        expandedChildCount: totalActiveSubCount,
        subZones: [],
        directCards: [],
        unwrappedWrappers: [],
        skippedToFirstCard: [],
      };
    }

    if (isLayeredTierRoot(root, directChildren, childrenByParent, entityById)) {
      const sortedTiers = [...directChildren].sort((a, b) => {
        const aLayer = resolveEffectiveLayerKind(a, entityById);
        const bLayer = resolveEffectiveLayerKind(b, entityById);
        return (
          resolveStackBandKind(withEffectiveLayerKind(a, aLayer)).rank -
            resolveStackBandKind(withEffectiveLayerKind(b, bLayer)).rank ||
          (a.layoutTier ?? 99) - (b.layoutTier ?? 99) ||
          (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0)
        );
      });

      const subZones: PlannedSubZone[] = [];
      let cursorY = UNIFIED_ZONE_PAD_TOP - 22;
      let maxSubZoneW = UNIFIED_CARD_W + UNIFIED_SUBZONE_PAD_LEFT + UNIFIED_SUBZONE_PAD_RIGHT;

      for (const tier of sortedTiers) {
        const tierSkipped: string[] = [];
        const tierUnwrapped: string[] = [];

        // Check if this tier's direct children are multi-card subsystems (e.g., CPU Complex,
        // Root Complex, GPU Complex inside Physical HW) so each subsystem starts cleanly on its own row!
        const directSubChildren = (childrenByParent.get(tier.id) ?? []).filter(
          (c) => !liftedNandMediaIds.has(c.id),
        );
        const multiCardSubChildren = directSubChildren.filter(
          (c) =>
            (childrenByParent.get(c.id) ?? []).filter((g) => !liftedNandMediaIds.has(g.id))
              .length >= 2,
        );

        let plannedCards: Array<{ entity: Entity; localRect: Rect2D }> = [];
        let subZoneW = 0;
        let subH = 0;

        if (multiCardSubChildren.length >= 2) {
          // Group cards by direct subsystem child so CPU/DDR5, PCIe RC/IOMMU, and GPU stay cleanly organized
          const groups: Entity[][] = [];
          for (const child of directSubChildren) {
            const childGrandKids = (childrenByParent.get(child.id) ?? []).filter(
              (g) => !liftedNandMediaIds.has(g.id),
            );
            if (childGrandKids.length === 0) {
              // Tuck single-card leaves (e.g. Host BMC) cleanly at the end of the preceding group if present
              if (groups.length > 0) {
                groups[groups.length - 1].push(child);
              } else {
                groups.push([child]);
              }
              continue;
            }
            const subCards: Entity[] = [];
            const hasDirectSubSubstance =
              (directBusCount.get(child.id) ?? 0) > 0 ||
              Boolean(child.defaultStateVisual) ||
              Boolean(child.metrics && child.metrics.length > 0);
            if (hasDirectSubSubstance) {
              subCards.push(child);
            } else {
              tierSkipped.push(child.id);
            }
            subCards.push(...collectSubtreeCards(child.id, tierUnwrapped, tierSkipped));
            if (subCards.length > 0) {
              groups.push(subCards);
            }
          }

          const maxGroupLen = groups.reduce((m, g) => Math.max(m, g.length), 1);
          const cols = Math.min(4, Math.max(2, maxGroupLen <= 3 ? maxGroupLen : 4));
          const innerGridW =
            cols * UNIFIED_CARD_W + Math.max(0, cols - 1) * UNIFIED_CARD_GAP_X;
          subZoneW = innerGridW + UNIFIED_SUBZONE_PAD_LEFT + UNIFIED_SUBZONE_PAD_RIGHT;

          let localY = cursorY + UNIFIED_SUBZONE_PAD_TOP;
          groups.forEach((groupCards, gIdx) => {
            if (gIdx > 0) {
              localY += UNIFIED_SUBGROUP_EXTRA_GAP_Y;
            }
            const groupRows = Math.max(1, Math.ceil(groupCards.length / cols));
            groupCards.forEach((cardEnt, idx) => {
              const col = idx % cols;
              const row = Math.floor(idx / cols);
              plannedCards.push({
                entity: cardEnt,
                localRect: {
                  x:
                    UNIFIED_ZONE_PAD_LEFT +
                    UNIFIED_SUBZONE_PAD_LEFT +
                    col * (UNIFIED_CARD_W + UNIFIED_CARD_GAP_X),
                  y: localY + row * (UNIFIED_CARD_H + UNIFIED_CARD_GAP_Y),
                  width: UNIFIED_CARD_W,
                  height: UNIFIED_CARD_H,
                },
              });
            });
            localY +=
              groupRows * UNIFIED_CARD_H +
              Math.max(0, groupRows - 1) * UNIFIED_CARD_GAP_Y +
              UNIFIED_CARD_GAP_Y;
          });
          subH = Math.max(
            UNIFIED_SUBZONE_PAD_TOP + UNIFIED_CARD_H + UNIFIED_SUBZONE_PAD_BOTTOM,
            localY - UNIFIED_CARD_GAP_Y - cursorY + UNIFIED_SUBZONE_PAD_BOTTOM,
          );
        } else {
          const cards = collectSubtreeCards(tier.id, tierUnwrapped, tierSkipped);
          if (cards.length === 0) {
            cards.push(tier);
          }
          // Size each detached tier board cleanly to its own content so 2-card Application / User Space
          // decks stay crisp and compact instead of stretching into wide empty slabs!
          const cols =
            cards.length <= 2
              ? cards.length
              : cards.length <= 6
                ? 3
                : Math.min(4, chooseUnifiedGridCols(cards.length, true));
          const rows = Math.max(1, Math.ceil(cards.length / Math.max(1, cols)));
          const innerGridW =
            cols * UNIFIED_CARD_W + Math.max(0, cols - 1) * UNIFIED_CARD_GAP_X;
          subZoneW = innerGridW + UNIFIED_SUBZONE_PAD_LEFT + UNIFIED_SUBZONE_PAD_RIGHT;
          subH =
            UNIFIED_SUBZONE_PAD_TOP +
            rows * UNIFIED_CARD_H +
            Math.max(0, rows - 1) * UNIFIED_CARD_GAP_Y +
            UNIFIED_SUBZONE_PAD_BOTTOM;

          plannedCards = cards.map((cardEnt, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            return {
              entity: cardEnt,
              localRect: {
                x:
                  UNIFIED_ZONE_PAD_LEFT +
                  UNIFIED_SUBZONE_PAD_LEFT +
                  col * (UNIFIED_CARD_W + UNIFIED_CARD_GAP_X),
                y:
                  cursorY +
                  UNIFIED_SUBZONE_PAD_TOP +
                  row * (UNIFIED_CARD_H + UNIFIED_CARD_GAP_Y),
                width: UNIFIED_CARD_W,
                height: UNIFIED_CARD_H,
              },
            };
          });
        }

        maxSubZoneW = Math.max(maxSubZoneW, subZoneW);
        subZones.push({
          entity: tier,
          localRect: {
            x: UNIFIED_ZONE_PAD_LEFT,
            y: cursorY,
            width: subZoneW,
            height: subH,
          },
          cards: plannedCards,
          skippedIds: tierSkipped,
        });
        cursorY += subH + UNIFIED_DETACHED_TIER_GAP_Y;
      }

      const zoneW = maxSubZoneW + UNIFIED_ZONE_PAD_LEFT + UNIFIED_ZONE_PAD_RIGHT + 44;
      const zoneH = Math.max(
        UNIFIED_ZONE_PAD_TOP + UNIFIED_CARD_H + UNIFIED_ZONE_PAD_BOTTOM,
        cursorY - UNIFIED_DETACHED_TIER_GAP_Y + UNIFIED_ZONE_PAD_BOTTOM,
      );

      return {
        root,
        band,
        width: zoneW,
        height: zoneH,
        isFolded: false,
        isExpandable,
        expandedChildCount: totalActiveSubCount,
        subZones,
        directCards: [],
        unwrappedWrappers,
        skippedToFirstCard,
      };
    }

    // Standard assembly / protocol / logical / governance zone
    const cards = collectSubtreeCards(root.id, unwrappedWrappers, skippedToFirstCard);
    const cols = chooseUnifiedGridCols(cards.length, false);

    // If this root is the SSD Controller SoC paired with the 3D NAND Cutaway Bay,
    // place `detectedNand.channelEntity` on the rightmost column of the middle row so
    // the Flash Channel Highway exits straight across the Flash Corridor!
    if (
      detectedNand &&
      detectedNand.hostChassisRootId === root.id &&
      detectedNand.channelEntity
    ) {
      const chIdx = cards.findIndex((c) => c.id === detectedNand.channelEntity!.id);
      if (chIdx >= 0 && cards.length > 1) {
        const [chEnt] = cards.splice(chIdx, 1);
        const rows = Math.max(1, Math.ceil((cards.length + 1) / cols));
        const targetRow = Math.floor((rows - 1) * 0.5);
        const targetSlot = Math.min(cards.length, targetRow * cols + (cols - 1));
        cards.splice(targetSlot, 0, chEnt);
      }
    }

    const rows = Math.max(1, Math.ceil(cards.length / Math.max(1, cols)));
    const gridW =
      cards.length > 0
        ? cols * UNIFIED_CARD_W + Math.max(0, cols - 1) * UNIFIED_CARD_GAP_X
        : UNIFIED_CARD_W;
    const gridH =
      cards.length > 0
        ? rows * UNIFIED_CARD_H + Math.max(0, rows - 1) * UNIFIED_CARD_GAP_Y
        : UNIFIED_CARD_H;

    const zoneW = gridW + UNIFIED_ZONE_PAD_LEFT + UNIFIED_ZONE_PAD_RIGHT;
    const zoneH = UNIFIED_ZONE_PAD_TOP + gridH + UNIFIED_ZONE_PAD_BOTTOM;

    const directCards = cards.map((cardEnt, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      return {
        entity: cardEnt,
        localRect: {
          x: UNIFIED_ZONE_PAD_LEFT + col * (UNIFIED_CARD_W + UNIFIED_CARD_GAP_X),
          y: UNIFIED_ZONE_PAD_TOP + row * (UNIFIED_CARD_H + UNIFIED_CARD_GAP_Y),
          width: UNIFIED_CARD_W,
          height: UNIFIED_CARD_H,
        },
      };
    });

    return {
      root,
      band,
      width: zoneW,
      height: zoneH,
      isFolded: false,
      isExpandable,
      expandedChildCount: totalActiveSubCount,
      subZones: [],
      directCards,
      unwrappedWrappers,
      skippedToFirstCard,
    };
  };

  const plannedBandA = bandARoots.map((r) => planRootZone(r, 'hardware'));
  const plannedBandB = bandBRoots.map((r) => planRootZone(r, 'model-spec'));

  const isNandBayExpanded = Boolean(
    detectedNand && expandedZoneSet.has(detectedNand.mediaRootId),
  );
  const nandBayW = isNandBayExpanded ? UNIFIED_NAND_FULL_W : UNIFIED_NAND_COMPACT_W;
  const nandBayH = isNandBayExpanded ? UNIFIED_NAND_FULL_H : UNIFIED_NAND_COMPACT_H;

  // 4. Compute exact 2-Band world coordinates with 160u Inter-Band Schematic Corridor
  const bandBTotalW =
    plannedBandB.reduce((sum, z) => sum + z.width, 0) +
    Math.max(0, plannedBandB.length - 1) * UNIFIED_ZONE_GAP_X;
  const bandBMaxH = plannedBandB.reduce((m, z) => Math.max(m, z.height), 0);

  const bandAZonesW =
    plannedBandA.reduce((sum, z) => sum + z.width, 0) +
    Math.max(0, plannedBandA.length - 1) * UNIFIED_ZONE_GAP_X;
  const bandATotalWWithNand =
    bandAZonesW + (detectedNand ? UNIFIED_FLASH_CORRIDOR_X + nandBayW : 0);

  const sheetTargetW = Math.max(bandBTotalW, bandATotalWWithNand);
  const bandBStartX =
    plannedBandB.length > 0 && sheetTargetW > bandBTotalW
      ? Math.round((sheetTargetW - bandBTotalW) * 0.5)
      : 0;
  const bandAStartX =
    plannedBandA.length > 0 && sheetTargetW > bandATotalWWithNand
      ? Math.round((sheetTargetW - bandATotalWWithNand) * 0.5)
      : 0;

  const bandBY = 0;
  const bandAY =
    plannedBandB.length > 0 ? bandBMaxH + UNIFIED_INTER_BAND_CORRIDOR_Y : 0;

  const zones: IsoLayoutNode[] = [];
  const blocks: IsoLayoutNode[] = [];
  const nodesById: Record<string, IsoLayoutNode> = {};
  const descendantToVisibleMap: Record<string, string> = {};
  const rootZoneRectById = new Map<string, Rect2D>();
  const bandZoneOrderById = new Map<string, { band: 'hardware' | 'model-spec'; idx: number }>();

  const instantiatePlannedZone = (
    plan: PlannedRootZone,
    originX: number,
    originY: number,
    bandIdx: number,
  ) => {
    const rootRect: Rect2D = {
      x: originX,
      y: originY,
      width: plan.width,
      height: plan.height,
    };
    rootZoneRectById.set(plan.root.id, rootRect);
    bandZoneOrderById.set(plan.root.id, { band: plan.band, idx: bandIdx });

    const directKids = (childrenByParent.get(plan.root.id) ?? []).filter(
      (c) => !liftedNandMediaIds.has(c.id),
    );
    const rootEffectiveLayerKind = resolveEffectiveLayerKind(plan.root, entityById);
    const isFramelessGroup = !plan.isFolded && plan.subZones.length >= 2;
    const rootNode = buildIsoNodeGeometry(
      plan.root,
      'zone',
      1,
      rootRect,
      UNIFIED_ZONE_EXTRUDE_Z,
      null,
      plan.band,
      isFramelessGroup
        ? 'LAYERED PLATFORM'
        : resolveUnifiedBandTag(plan.root, plan.band, rootEffectiveLayerKind),
      {
        hasVisibleChildren: plan.subZones.length > 0 || plan.directCards.length > 0,
        totalDescendantCount: getDescCount(plan.root.id),
        directChildCount: directKids.length,
        previewChildren: directKids.slice(0, 4).map((c) => ({
          id: c.id,
          label: c.shortLabel || c.name,
          color: c.zoneColor,
          childCount: (childrenByParent.get(c.id) ?? []).length,
          layerKind: resolveEffectiveLayerKind(c, entityById),
          elevationTier: c.elevationTier,
          visualArchetype: c.visualArchetype,
        })),
        unwrappedWrappers:
          plan.unwrappedWrappers.length > 0 ? plan.unwrappedWrappers : undefined,
        isFolded: plan.isFolded,
        isExpandable: plan.isExpandable,
        expandedChildCount: plan.expandedChildCount,
        effectiveLayerKind: rootEffectiveLayerKind,
        isFramelessDomainGroup: isFramelessGroup,
      },
    );
    zones.push(rootNode);
    nodesById[plan.root.id] = rootNode;
    descendantToVisibleMap[plan.root.id] = plan.root.id;

    // Instantiate detached tier boards & their cards
    plan.subZones.forEach((sub, subIdx) => {
      const subRect: Rect2D = {
        x: originX + sub.localRect.x,
        y: originY + sub.localRect.y,
        width: sub.localRect.width,
        height: sub.localRect.height,
      };
      const subKids = (childrenByParent.get(sub.entity.id) ?? []).filter(
        (c) => !liftedNandMediaIds.has(c.id),
      );
      const subEffectiveLayerKind = resolveEffectiveLayerKind(sub.entity, entityById);
      const subBandTag = resolveTierSubZoneTag(sub.entity, subEffectiveLayerKind);
      const subBandKind = resolveStackBandKind(
        withEffectiveLayerKind(sub.entity, subEffectiveLayerKind),
      ).kind;
      const subNode = buildIsoNodeGeometry(
        sub.entity,
        'zone',
        2,
        subRect,
        subBandKind === 'hardware' ? 14 : UNIFIED_SUBZONE_EXTRUDE_Z,
        plan.root.id,
        plan.band,
        subBandTag,
        {
          hasVisibleChildren: sub.cards.length > 0,
          totalDescendantCount: getDescCount(sub.entity.id),
          directChildCount: subKids.length,
          previewChildren: [],
          stackBandKind: subBandKind,
          isStackBand: true,
          stackBandIndex: subIdx,
          effectiveLayerKind: subEffectiveLayerKind,
        },
      );
      zones.push(subNode);
      nodesById[sub.entity.id] = subNode;
      descendantToVisibleMap[sub.entity.id] = sub.entity.id;

      for (const skippedId of sub.skippedIds) {
        descendantToVisibleMap[skippedId] = sub.entity.id;
      }

      for (const card of sub.cards) {
        if (card.entity.id === sub.entity.id) continue;
        const cardRect: Rect2D = {
          x: originX + card.localRect.x,
          y: originY + card.localRect.y,
          width: card.localRect.width,
          height: card.localRect.height,
        };
        const cardEffectiveLayerKind = resolveEffectiveLayerKind(card.entity, entityById);
        const cardNode = buildIsoNodeGeometry(
          card.entity,
          'block',
          3,
          cardRect,
          UNIFIED_BLOCK_EXTRUDE_Z,
          sub.entity.id,
          plan.band,
          subBandTag,
          {
            hasVisibleChildren: false,
            totalDescendantCount: 0,
            directChildCount: 0,
            previewChildren: [],
            effectiveLayerKind: cardEffectiveLayerKind,
          },
        );
        blocks.push(cardNode);
        nodesById[card.entity.id] = cardNode;
        descendantToVisibleMap[card.entity.id] = card.entity.id;
      }
    });

    // Instantiate direct cards inside standard root zone
    const firstCardId = plan.directCards[0]?.entity.id ?? plan.root.id;
    for (const skippedId of plan.skippedToFirstCard) {
      descendantToVisibleMap[skippedId] = firstCardId;
    }

    for (const card of plan.directCards) {
      const cardRect: Rect2D = {
        x: originX + card.localRect.x,
        y: originY + card.localRect.y,
        width: card.localRect.width,
        height: card.localRect.height,
      };
      const cardEffectiveLayerKind = resolveEffectiveLayerKind(card.entity, entityById);
      const cardNode = buildIsoNodeGeometry(
        card.entity,
        'block',
        2,
        cardRect,
        UNIFIED_BLOCK_EXTRUDE_Z,
        plan.root.id,
        plan.band,
        resolveUnifiedBandTag(card.entity, plan.band, cardEffectiveLayerKind),
        {
          hasVisibleChildren: false,
          totalDescendantCount: 0,
          directChildCount: 0,
          previewChildren: [],
          effectiveLayerKind: cardEffectiveLayerKind,
        },
      );
      blocks.push(cardNode);
      nodesById[card.entity.id] = cardNode;
      descendantToVisibleMap[card.entity.id] = card.entity.id;
    }
  };

  // Place Band B zones (Upper Blueprint Band) — bottom-aligned to the 160u Inter-Band Corridor
  let cursorBX = bandBStartX;
  plannedBandB.forEach((plan, idx) => {
    const yOffset = bandBY + (bandBMaxH - plan.height);
    instantiatePlannedZone(plan, cursorBX, yOffset, idx);
    cursorBX += plan.width + UNIFIED_ZONE_GAP_X;
  });

  // Place Band A zones (Front/Lower Physical Hardware Spine) — top-aligned to the 160u Inter-Band Corridor
  let cursorAX = bandAStartX;
  let bandAMaxY = bandAY;
  plannedBandA.forEach((plan, idx) => {
    instantiatePlannedZone(plan, cursorAX, bandAY, idx);
    bandAMaxY = Math.max(bandAMaxY, bandAY + plan.height);
    cursorAX += plan.width + UNIFIED_ZONE_GAP_X;
  });

  // Ensure every remaining non-lifted entity has a valid descendantToVisibleMap entry
  for (const entity of entities) {
    if (liftedNandMediaIds.has(entity.id)) {
      descendantToVisibleMap[entity.id] = entity.id;
      continue;
    }
    if (descendantToVisibleMap[entity.id]) continue;
    let cur: string | null = entity.parentId;
    const seen = new Set<string>([entity.id]);
    while (cur !== null && !seen.has(cur)) {
      if (nodesById[cur]) {
        descendantToVisibleMap[entity.id] = cur;
        break;
      }
      seen.add(cur);
      cur = entityById.get(cur)?.parentId ?? null;
    }
  }

  // 5. Allocate dedicated 3D NAND Cutaway Bay directly to the right of the SSD Controller SoC
  let nandCutawayBay: IsoNandCutawayBay | null = null;
  if (detectedNand) {
    const hostRect = rootZoneRectById.get(detectedNand.hostChassisRootId);
    const anchorRightX = hostRect
      ? hostRect.x + hostRect.width
      : Math.max(0, cursorAX - UNIFIED_ZONE_GAP_X);
    const anchorTopY = hostRect ? hostRect.y : bandAY;
    const anchorHeight = hostRect ? hostRect.height : nandBayH;

    let bayX = anchorRightX + UNIFIED_FLASH_CORRIDOR_X;
    const bayY =
      anchorTopY + Math.max(0, Math.min(anchorHeight - nandBayH, 36));

    // Guarantee mathematical 0px overlap between the upright SVG card (+ its top Expand/Fold pill)
    // and EVERY Band A / Band B zone in both Isometric 3D and Top-Down 2D projections.
    const topZoneIsoBoxes = zones
      .filter((z) => z.depth === 1)
      .map((z) => {
        const pts = [...z.isoTopFace, ...z.isoLeftFace, ...z.isoRightFace];
        return {
          rect: z.rect,
          minX: Math.min(...pts.map((p) => p.x)),
          maxX: Math.max(...pts.map((p) => p.x)),
          minY: Math.min(...pts.map((p) => p.y)),
          maxY: Math.max(...pts.map((p) => p.y)),
        };
      });

    for (let guard = 0; guard < 24; guard += 1) {
      const cx2D = bayX + nandBayW * 0.5;
      const cy2D = bayY + nandBayH * 0.5;
      const isoC = toIso(cx2D, cy2D, 0);
      const bayLeftIso = isoC.x - nandBayW * 0.5;
      const bayTopIso = isoC.y - nandBayH * 0.5 - 30;
      const bayRightIso = isoC.x + nandBayW * 0.5;
      const bayBottomIso = isoC.y + nandBayH * 0.5;

      let needsShift = false;
      for (const zb of topZoneIsoBoxes) {
        const isoOverlap =
          bayLeftIso < zb.maxX + 44 &&
          bayRightIso > zb.minX - 24 &&
          bayTopIso < zb.maxY + 24 &&
          bayBottomIso > zb.minY - 24;
        const rect2DOverlap =
          bayX < zb.rect.x + zb.rect.width + 64 &&
          bayX + nandBayW > zb.rect.x - 24 &&
          bayY < zb.rect.y + zb.rect.height + 24 &&
          bayY + nandBayH > zb.rect.y - 24;
        if (isoOverlap || rect2DOverlap) {
          needsShift = true;
          break;
        }
      }
      if (!needsShift) break;
      bayX += 76;
    }

    const rect2D: Rect2D = {
      x: bayX,
      y: bayY,
      width: nandBayW,
      height: nandBayH,
    };
    const isoCenter = toIso(
      rect2D.x + rect2D.width * 0.5,
      rect2D.y + rect2D.height * 0.5,
      0,
    );
    const anchorX = isoCenter.x - nandBayW * 0.5;
    const anchorY = isoCenter.y - nandBayH * 0.5;
    const isoBounds: IsoLayoutBounds = {
      minX: anchorX,
      minY: anchorY,
      maxX: anchorX + nandBayW,
      maxY: anchorY + nandBayH,
      width: nandBayW,
      height: nandBayH,
    };
    const flashBusEntryIso: IsoPoint = {
      x: anchorX + 2,
      y: isoCenter.y - 8,
    };

    nandCutawayBay = {
      nand: detectedNand,
      rect2D,
      isoCenter,
      isoBounds,
      anchorX,
      anchorY,
      width: nandBayW,
      height: nandBayH,
      flashBusEntryIso,
      isExpanded: isNandBayExpanded,
    };

    bandAMaxY = Math.max(bandAMaxY, rect2D.y + rect2D.height);
  }

  // Assign deterministic painter's order (zones back-to-front, then blocks back-to-front)
  zones.sort(
    (a, b) =>
      a.depth - b.depth ||
      a.rect.x + a.rect.y - (b.rect.x + b.rect.y) ||
      a.entity.id.localeCompare(b.entity.id),
  );
  zones.forEach((z, idx) => {
    z.painterOrder = idx;
  });

  blocks.sort(
    (a, b) =>
      a.rect.x + a.rect.y - (b.rect.x + b.rect.y) ||
      a.entity.id.localeCompare(b.entity.id),
  );
  blocks.forEach((b, idx) => {
    b.painterOrder = zones.length + idx;
  });

  // 6. Clean Untangled Schematic Edge Routing across Dedicated Corridors
  const resolveEdgeVisibleId = (entityId: string): string | null => {
    if (detectedNand && liftedNandMediaIds.has(entityId)) {
      return detectedNand.mediaRootId;
    }
    if (nodesById[entityId]) return entityId;
    return descendantToVisibleMap[entityId] ?? null;
  };

  interface EdgeBucket {
    key: string;
    a: string;
    b: string;
    members: Array<{ bus: BusLink; sv: string; tv: string }>;
    isSynthesizedAnchor: boolean;
  }

  const edgeBuckets = new Map<string, EdgeBucket>();

  for (const bus of buses) {
    if (!activePlaneSet.has(bus.plane)) continue;
    // Skip internal media-to-media hops already illustrated inside the 3D NAND Cutaway SVG
    if (
      liftedNandMediaIds.has(bus.fromEntityId) &&
      liftedNandMediaIds.has(bus.toEntityId)
    ) {
      continue;
    }

    const sv = resolveEdgeVisibleId(bus.fromEntityId);
    const tv = resolveEdgeVisibleId(bus.toEntityId);
    if (!sv || !tv || sv === tv) continue;

    // Avoid connecting a parent zone to one of its own visible descendants
    const svNode = nodesById[sv];
    const tvNode = nodesById[tv];
    if (svNode && tvNode) {
      if (svNode.visibleParentId === tv || tvNode.visibleParentId === sv) continue;
    }

    const [a, b] = sv < tv ? [sv, tv] : [tv, sv];
    const key = `${a}__${b}`;
    let bucket = edgeBuckets.get(key);
    if (!bucket) {
      bucket = { key, a, b, members: [], isSynthesizedAnchor: false };
      edgeBuckets.set(key, bucket);
    }
    bucket.members.push({ bus, sv, tv });
  }

  // Synthesize subtle `spec-governance` edges from root `physicalAnchorIds` when no explicit bus links them
  const explicitRootPairs = new Set<string>();
  for (const bucket of edgeBuckets.values()) {
    const rA = resolveRootEntity(bucket.a)?.id;
    const rB = resolveRootEntity(bucket.b)?.id;
    if (rA && rB && rA !== rB) {
      explicitRootPairs.add(rA < rB ? `${rA}__${rB}` : `${rB}__${rA}`);
    }
  }

  for (const root of bandBRoots) {
    if (!root.physicalAnchorIds || root.physicalAnchorIds.length === 0) continue;
    for (const anchorId of root.physicalAnchorIds) {
      const anchorVis = resolveEdgeVisibleId(anchorId);
      if (!anchorVis || anchorVis === root.id) continue;
      const anchorRoot = resolveRootEntity(anchorVis);
      if (!anchorRoot || anchorRoot.id === root.id) continue;
      const rootPairKey =
        root.id < anchorRoot.id ? `${root.id}__${anchorRoot.id}` : `${anchorRoot.id}__${root.id}`;
      if (explicitRootPairs.has(rootPairKey)) continue;

      const synthId = `gov-anchor:${root.id}->${anchorRoot.id}`;
      const synthBus: BusLink = {
        id: synthId,
        fromEntityId: root.id,
        toEntityId: anchorRoot.id,
        plane: 'control-admin',
        label: `${root.shortLabel} → ${anchorRoot.shortLabel}`,
        protocolLayers: ['Specification Governance'],
        interconnectType: 'Spec Governance Anchor',
        medium: 'software-ipc',
        summary: `${root.name} defines architectural rules and behavior mapped onto ${anchorRoot.name}.`,
        specOverlays: root.specOverlays.slice(0, 1),
        sourceCitation: root.sourceCitation,
      };
      const [a, b] = root.id < anchorRoot.id ? [root.id, anchorRoot.id] : [anchorRoot.id, root.id];
      const key = `gov__${a}__${b}`;
      if (!edgeBuckets.has(key)) {
        edgeBuckets.set(key, {
          key,
          a,
          b,
          members: [{ bus: synthBus, sv: root.id, tv: anchorRoot.id }],
          isSynthesizedAnchor: true,
        });
      }
    }
  }

  const maxSheetRightX = Math.max(
    cursorAX - UNIFIED_ZONE_GAP_X,
    cursorBX - UNIFIED_ZONE_GAP_X,
    nandCutawayBay ? nandCutawayBay.rect2D.x + nandCutawayBay.rect2D.width : 0,
  );

  const edges: IsoLayoutEdge[] = [];
  const busToEdgeId: Record<string, string> = {};

  let interBandLane = 0;
  let lowerSpineLane = 0;
  let upperBandBLane = 0;
  let oobTopLane = 0;
  let oobBottomLane = 0;
  let specGovLane = 0;
  let spineCorridorLane = 0;
  let tierCorridorLane = 0;
  let tierBypassLane = 0;

  const getEndpointCenter2D = (visibleId: string): IsoPoint | null => {
    if (nandCutawayBay && visibleId === nandCutawayBay.nand.mediaRootId) {
      return fromIso(
        nandCutawayBay.flashBusEntryIso.x,
        nandCutawayBay.flashBusEntryIso.y + UNIFIED_EDGE_Z,
      );
    }
    const n = nodesById[visibleId];
    if (!n) return null;
    return {
      x: n.rect.x + n.rect.width * 0.5,
      y: n.rect.y + n.rect.height * 0.5,
    };
  };

  const getEndpointRect = (visibleId: string): Rect2D | null => {
    if (nandCutawayBay && visibleId === nandCutawayBay.nand.mediaRootId) {
      return nandCutawayBay.rect2D;
    }
    return nodesById[visibleId]?.rect ?? null;
  };

  for (const bucket of edgeBuckets.values()) {
    const sortedMembers = [...bucket.members].sort(
      (m1, m2) =>
        planeRank(m1.bus.plane) - planeRank(m2.bus.plane) ||
        m1.bus.label.localeCompare(m2.bus.label),
    );
    const rep = sortedMembers[0];
    const sourceVisibleId = rep.sv;
    const targetVisibleId = rep.tv;

    const planeCounts: Partial<Record<PlaneId, number>> = {};
    let forwardCount = 0;
    let reverseCount = 0;
    for (const m of sortedMembers) {
      planeCounts[m.bus.plane] = (planeCounts[m.bus.plane] ?? 0) + 1;
      if (m.sv === sourceVisibleId && m.tv === targetVisibleId) forwardCount += 1;
      else reverseCount += 1;
    }
    const dominantPlane = (Object.keys(planeCounts) as PlaneId[]).sort(
      (p, q) => (planeCounts[q] ?? 0) - (planeCounts[p] ?? 0) || planeRank(p) - planeRank(q),
    )[0] ?? rep.bus.plane;

    const srcRoot = resolveRootEntity(sourceVisibleId);
    const tgtRoot = resolveRootEntity(targetVisibleId);
    const isNandFlashBus = Boolean(
      nandCutawayBay &&
        (sourceVisibleId === nandCutawayBay.nand.mediaRootId ||
          targetVisibleId === nandCutawayBay.nand.mediaRootId),
    );

    const channelKind: IsoEdgeChannelKind = isNandFlashBus
      ? 'data'
      : classifyUnifiedEdgeChannel(
          dominantPlane,
          srcRoot,
          tgtRoot,
          bucket.isSynthesizedAnchor,
          entityById,
        );

    const srcBand = srcRoot
      ? classifyUnifiedSheetBand(srcRoot, resolveEffectiveLayerKind(srcRoot, entityById))
      : 'hardware';
    const tgtBand = tgtRoot
      ? classifyUnifiedSheetBand(tgtRoot, resolveEffectiveLayerKind(tgtRoot, entityById))
      : 'hardware';
    const sameRoot = Boolean(srcRoot && tgtRoot && srcRoot.id === tgtRoot.id);

    const isPrimarySpine =
      isNandFlashBus ||
      (channelKind === 'data' &&
        !sameRoot &&
        srcBand === 'hardware' &&
        tgtBand === 'hardware');

    const srcRect = getEndpointRect(sourceVisibleId);
    const tgtRect = getEndpointRect(targetVisibleId);
    const srcCenter = getEndpointCenter2D(sourceVisibleId);
    const tgtCenter = getEndpointCenter2D(targetVisibleId);
    if (!srcRect || !tgtRect || !srcCenter || !tgtCenter) continue;

    let points2D: IsoPoint[] = [];
    let pointsIso: IsoPoint[] = [];

    if (isNandFlashBus && nandCutawayBay) {
      // Dedicated Flash Bus highway from SSD Controller's Channel Controller -> Left Edge of 3D NAND Cutaway Bay
      const srcIsNand = sourceVisibleId === nandCutawayBay.nand.mediaRootId;
      const ctrlRect = srcIsNand ? tgtRect : srcRect;
      const start2D: IsoPoint = {
        x: ctrlRect.x + ctrlRect.width,
        y: ctrlRect.y + ctrlRect.height * 0.5,
      };
      const startIso = toIso(start2D.x, start2D.y, UNIFIED_EDGE_Z);
      const endIso = nandCutawayBay.flashBusEntryIso;
      const midIsoX = (startIso.x + endIso.x) * 0.5;
      const rawIsoPts: IsoPoint[] = [
        startIso,
        { x: midIsoX, y: startIso.y },
        { x: midIsoX, y: endIso.y },
        endIso,
      ];
      pointsIso = srcIsNand ? [...rawIsoPts].reverse() : rawIsoPts;
      points2D = pointsIso.map((pt) => fromIso(pt.x, pt.y + UNIFIED_EDGE_Z));
    } else if (sameRoot) {
      // Check if this edge crosses between two separate detached tier boards inside a layered platform
      const srcVisNode = nodesById[sourceVisibleId];
      const tgtVisNode = nodesById[targetVisibleId];
      const srcTierZone =
        srcVisNode?.visibleParentId && nodesById[srcVisNode.visibleParentId]?.isStackBand
          ? nodesById[srcVisNode.visibleParentId]
          : srcVisNode?.isStackBand
            ? srcVisNode
            : null;
      const tgtTierZone =
        tgtVisNode?.visibleParentId && nodesById[tgtVisNode.visibleParentId]?.isStackBand
          ? nodesById[tgtVisNode.visibleParentId]
          : tgtVisNode?.isStackBand
            ? tgtVisNode
            : null;

      if (
        srcTierZone &&
        tgtTierZone &&
        srcTierZone.entity.id !== tgtTierZone.entity.id &&
        typeof srcTierZone.stackBandIndex === 'number' &&
        typeof tgtTierZone.stackBandIndex === 'number'
      ) {
        const tierSpan = Math.abs(srcTierZone.stackBandIndex - tgtTierZone.stackBandIndex);
        if (tierSpan === 1) {
          // Adjacent detached tier boards: route cleanly through the open 96u inter-board corridor
          const upperZone =
            srcTierZone.rect.y < tgtTierZone.rect.y ? srcTierZone : tgtTierZone;
          const lowerZone =
            srcTierZone.rect.y < tgtTierZone.rect.y ? tgtTierZone : srcTierZone;
          const gapStart = upperZone.rect.y + upperZone.rect.height;
          const gapEnd = lowerZone.rect.y;
          const corridorY =
            gapStart +
            Math.max(18, (gapEnd - gapStart) * 0.34) +
            (tierCorridorLane % 5) * 10;
          tierCorridorLane += 1;
          const srcGoingDown = srcCenter.y < tgtCenter.y;
          const srcExitY = srcGoingDown ? srcRect.y + srcRect.height : srcRect.y;
          const tgtEnterY = srcGoingDown ? tgtRect.y : tgtRect.y + tgtRect.height;
          points2D = [
            { x: srcCenter.x, y: srcExitY },
            { x: srcCenter.x, y: corridorY },
            { x: tgtCenter.x, y: corridorY },
            { x: tgtCenter.x, y: tgtEnterY },
          ];
        } else {
          // Multi-tier bypass (e.g. SPDK -> Physical HW DRAM or App -> OS Kernel skipping Virt):
          // Route cleanly around the East bypass lane so wires never slash through bypassed boards!
          const rootZone = srcRoot ? rootZoneRectById.get(srcRoot.id) : null;
          const maxTierRight = Math.max(
            srcTierZone.rect.x + srcTierZone.rect.width,
            tgtTierZone.rect.x + tgtTierZone.rect.width,
          );
          const bypassBaseX = rootZone
            ? Math.min(rootZone.x + rootZone.width - 14, maxTierRight + 18)
            : maxTierRight + 18;
          const bypassX = bypassBaseX + (tierBypassLane % 5) * 10;
          tierBypassLane += 1;
          points2D = [
            { x: srcRect.x + srcRect.width, y: srcCenter.y },
            { x: bypassX, y: srcCenter.y },
            { x: bypassX, y: tgtCenter.y },
            { x: tgtRect.x + tgtRect.width, y: tgtCenter.y },
          ];
        }
      } else {
        // Intra-board orthogonal local-gutter routing
        const dx = tgtCenter.x - srcCenter.x;
        const dy = tgtCenter.y - srcCenter.y;
        if (Math.abs(dy) < UNIFIED_CARD_H * 0.55) {
          // Same horizontal row: connect right->left cleanly
          const leftR = dx >= 0 ? srcRect : tgtRect;
          const rightR = dx >= 0 ? tgtRect : srcRect;
          const p0: IsoPoint = { x: leftR.x + leftR.width, y: leftR.y + leftR.height * 0.5 };
          const p1: IsoPoint = { x: rightR.x, y: rightR.y + rightR.height * 0.5 };
          points2D = dx >= 0 ? [p0, p1] : [p1, p0];
        } else if (Math.abs(dx) < UNIFIED_CARD_W * 0.55) {
          // Same vertical column: connect bottom->top cleanly
          const topR = dy >= 0 ? srcRect : tgtRect;
          const botR = dy >= 0 ? tgtRect : srcRect;
          const p0: IsoPoint = { x: topR.x + topR.width * 0.5, y: topR.y + topR.height };
          const p1: IsoPoint = { x: botR.x + botR.width * 0.5, y: botR.y };
          points2D = dy >= 0 ? [p0, p1] : [p1, p0];
        } else {
          // Different row & column inside same board: route cleanly through the local card gutter!
          const goRight = dx >= 0;
          const exitX = goRight ? srcRect.x + srcRect.width : srcRect.x;
          const exitY = srcCenter.y;
          const gutterY =
            dy >= 0
              ? srcRect.y + srcRect.height + UNIFIED_CARD_GAP_Y * 0.5
              : srcRect.y - UNIFIED_CARD_GAP_Y * 0.5;
          const enterX = tgtCenter.x;
          const enterY = dy >= 0 ? tgtRect.y : tgtRect.y + tgtRect.height;
          points2D = [
            { x: exitX, y: exitY },
            { x: exitX + (goRight ? 10 : -10), y: exitY },
            { x: exitX + (goRight ? 10 : -10), y: gutterY },
            { x: enterX, y: gutterY },
            { x: enterX, y: enterY },
          ];
        }
      }
      pointsIso = points2D.map((pt) => toIso(pt.x, pt.y, UNIFIED_EDGE_Z));
    } else if (channelKind === 'oob-security') {
      // OOB & Security: route cleanly along the outer perimeter rail (NEVER slashing across cards!)
      const touchesBandA = srcBand === 'hardware' || tgtBand === 'hardware';
      const touchesBandB = srcBand === 'model-spec' || tgtBand === 'model-spec';

      if (touchesBandB && !touchesBandA) {
        const railY = -44 - (oobTopLane % 6) * 14;
        oobTopLane += 1;
        points2D = [
          { x: srcCenter.x, y: srcRect.y },
          { x: srcCenter.x, y: railY },
          { x: tgtCenter.x, y: railY },
          { x: tgtCenter.x, y: tgtRect.y },
        ];
      } else if (touchesBandA && !touchesBandB) {
        const railY = bandAMaxY + 56 + (oobBottomLane % 6) * 14;
        oobBottomLane += 1;
        points2D = [
          { x: srcCenter.x, y: srcRect.y + srcRect.height },
          { x: srcCenter.x, y: railY },
          { x: tgtCenter.x, y: railY },
          { x: tgtCenter.x, y: tgtRect.y + tgtRect.height },
        ];
      } else {
        // Cross-band OOB/Security: run along clean East outer perimeter rail or dedicated inter-band outer lane
        const corridorY =
          bandBMaxH + UNIFIED_INTER_BAND_CORRIDOR_Y - 18 - (oobTopLane % 3) * 10;
        const outerX = maxSheetRightX + 44 + (oobTopLane % 5) * 14;
        oobTopLane += 1;
        const useOuterEast =
          Math.max(srcCenter.x, tgtCenter.x) > maxSheetRightX * 0.65;
        if (useOuterEast) {
          const srcY = srcBand === 'model-spec' ? srcRect.y + srcRect.height * 0.5 : srcCenter.y;
          const tgtY = tgtBand === 'model-spec' ? tgtRect.y + tgtRect.height * 0.5 : tgtCenter.y;
          points2D = [
            { x: srcRect.x + srcRect.width, y: srcY },
            { x: outerX, y: srcY },
            { x: outerX, y: tgtY },
            { x: tgtRect.x + tgtRect.width, y: tgtY },
          ];
        } else {
          const srcExitY = srcBand === 'model-spec' ? srcRect.y + srcRect.height : srcRect.y;
          const tgtExitY = tgtBand === 'model-spec' ? tgtRect.y + tgtRect.height : tgtRect.y;
          points2D = [
            { x: srcCenter.x, y: srcExitY },
            { x: srcCenter.x, y: corridorY },
            { x: tgtCenter.x, y: corridorY },
            { x: tgtCenter.x, y: tgtExitY },
          ];
        }
      }
      pointsIso = points2D.map((pt) => toIso(pt.x, pt.y, UNIFIED_EDGE_Z));
    } else if (srcBand === 'hardware' && tgtBand === 'hardware') {
      // Band A <-> Band A horizontal spine routing!
      const srcOrd = srcRoot ? bandZoneOrderById.get(srcRoot.id)?.idx ?? 0 : 0;
      const tgtOrd = tgtRoot ? bandZoneOrderById.get(tgtRoot.id)?.idx ?? 0 : 0;
      const isAdjacent = Math.abs(srcOrd - tgtOrd) === 1;

      if (isAdjacent) {
        const leftIsSrc = srcCenter.x <= tgtCenter.x;
        const leftRect = leftIsSrc ? srcRect : tgtRect;
        const rightRect = leftIsSrc ? tgtRect : srcRect;
        const leftZone = leftIsSrc
          ? srcRoot
            ? rootZoneRectById.get(srcRoot.id)
            : null
          : tgtRoot
            ? rootZoneRectById.get(tgtRoot.id)
            : null;
        const rightZone = leftIsSrc
          ? tgtRoot
            ? rootZoneRectById.get(tgtRoot.id)
            : null
          : srcRoot
            ? rootZoneRectById.get(srcRoot.id)
            : null;

        const corridorCenterX =
          leftZone && rightZone
            ? (leftZone.x + leftZone.width + rightZone.x) * 0.5
            : (leftRect.x + leftRect.width + rightRect.x) * 0.5;
        const offsetX = ((spineCorridorLane % 5) - 2) * 14;
        spineCorridorLane += 1;
        const midX = corridorCenterX + offsetX;

        const pStart: IsoPoint = {
          x: leftRect.x + leftRect.width,
          y: leftRect.y + leftRect.height * 0.5,
        };
        const pEnd: IsoPoint = {
          x: rightRect.x,
          y: rightRect.y + rightRect.height * 0.5,
        };
        const ordered: IsoPoint[] = [
          pStart,
          { x: midX, y: pStart.y },
          { x: midX, y: pEnd.y },
          pEnd,
        ];
        points2D = leftIsSrc ? ordered : ordered.reverse();
      } else {
        // Non-adjacent Band A bypass: route cleanly along the Lower Spine Bus Rail below Band A
        const railY = bandAMaxY + 26 + (lowerSpineLane % 4) * 14;
        lowerSpineLane += 1;
        points2D = [
          { x: srcCenter.x, y: srcRect.y + srcRect.height },
          { x: srcCenter.x, y: railY },
          { x: tgtCenter.x, y: railY },
          { x: tgtCenter.x, y: tgtRect.y + tgtRect.height },
        ];
      }
      pointsIso = points2D.map((pt) => toIso(pt.x, pt.y, UNIFIED_EDGE_Z));
    } else if (srcBand === 'model-spec' && tgtBand === 'model-spec') {
      // Band B <-> Band B routing cleanly above or along top of Inter-Band Corridor
      const srcOrd = srcRoot ? bandZoneOrderById.get(srcRoot.id)?.idx ?? 0 : 0;
      const tgtOrd = tgtRoot ? bandZoneOrderById.get(tgtRoot.id)?.idx ?? 0 : 0;
      if (Math.abs(srcOrd - tgtOrd) === 1) {
        const leftIsSrc = srcCenter.x <= tgtCenter.x;
        const leftR = leftIsSrc ? srcRect : tgtRect;
        const rightR = leftIsSrc ? tgtRect : srcRect;
        const leftZ = leftIsSrc
          ? srcRoot ? rootZoneRectById.get(srcRoot.id) : null
          : tgtRoot ? rootZoneRectById.get(tgtRoot.id) : null;
        const rightZ = leftIsSrc
          ? tgtRoot ? rootZoneRectById.get(tgtRoot.id) : null
          : srcRoot ? rootZoneRectById.get(srcRoot.id) : null;
        const midX =
          leftZ && rightZ
            ? (leftZ.x + leftZ.width + rightZ.x) * 0.5 + ((upperBandBLane % 3) - 1) * 14
            : (leftR.x + leftR.width + rightR.x) * 0.5;
        upperBandBLane += 1;
        const p0: IsoPoint = { x: leftR.x + leftR.width, y: leftR.y + leftR.height * 0.5 };
        const p1: IsoPoint = { x: rightR.x, y: rightR.y + rightR.height * 0.5 };
        const pts: IsoPoint[] = [p0, { x: midX, y: p0.y }, { x: midX, y: p1.y }, p1];
        points2D = leftIsSrc ? pts : pts.reverse();
      } else {
        const railY = -24 - (upperBandBLane % 4) * 14;
        upperBandBLane += 1;
        points2D = [
          { x: srcCenter.x, y: srcRect.y },
          { x: srcCenter.x, y: railY },
          { x: tgtCenter.x, y: railY },
          { x: tgtCenter.x, y: tgtRect.y },
        ];
      }
      pointsIso = points2D.map((pt) => toIso(pt.x, pt.y, UNIFIED_EDGE_Z));
    } else {
      // Cross-Band (Band B <-> Band A): route strictly through the dedicated 160u Inter-Band Corridor!
      const corridorY =
        channelKind === 'spec-governance'
          ? bandBMaxH + 22 + (specGovLane++ % 5) * 12
          : bandBMaxH + 34 + (interBandLane++ % 7) * 14;
      const srcExitY = srcBand === 'model-spec' ? srcRect.y + srcRect.height : srcRect.y;
      const tgtExitY = tgtBand === 'model-spec' ? tgtRect.y + tgtRect.height : tgtRect.y;
      points2D = [
        { x: srcCenter.x, y: srcExitY },
        { x: srcCenter.x, y: corridorY },
        { x: tgtCenter.x, y: corridorY },
        { x: tgtCenter.x, y: tgtExitY },
      ];
      pointsIso = points2D.map((pt) => toIso(pt.x, pt.y, UNIFIED_EDGE_Z));
    }

    if (pointsIso.length < 2) continue;

    // Anchor label cleanly at the midpoint of the longest segment
    let bestMid = pointsIso[0];
    let bestLen = -1;
    for (let i = 0; i < pointsIso.length - 1; i += 1) {
      const len = Math.hypot(
        pointsIso[i + 1].x - pointsIso[i].x,
        pointsIso[i + 1].y - pointsIso[i].y,
      );
      if (len > bestLen) {
        bestLen = len;
        bestMid = {
          x: (pointsIso[i].x + pointsIso[i + 1].x) * 0.5,
          y: (pointsIso[i].y + pointsIso[i + 1].y) * 0.5,
        };
      }
    }

    const edgeId = bucket.isSynthesizedAnchor
      ? rep.bus.id
      : sortedMembers.length === 1
        ? rep.bus.id
        : `edge:${bucket.key}`;

    const foldedBuses = sortedMembers.map((m) => m.bus);
    const foldedBusIds = foldedBuses.map((b) => b.id);
    for (const bid of foldedBusIds) {
      busToEdgeId[bid] = edgeId;
    }

    const endpointSet = new Set<string>([sourceVisibleId, targetVisibleId]);
    if (srcRoot) endpointSet.add(srcRoot.id);
    if (tgtRoot) endpointSet.add(tgtRoot.id);

    // Keep dual-standard flash bus badges concise (<= 15 chars at rest) so "ONFI 5.1/Toggle"
    // never truncates mid-word to "ONFI 5.1 / Tog…" inside the resting CAD pill.
    const rawBusName = (rep.bus.interconnectType ?? rep.bus.label).trim();
    const dualFlashMatch = isNandFlashBus
      ? rawBusName.match(
          /\b(ONFI|Toggle|JEDEC|JESD)\s*(\d+(?:\.\d+)?)\s*\/\s*(ONFI|Toggle|JEDEC|JESD)\b/i,
        )
      : null;
    const compactFlashPillName =
      dualFlashMatch && `${dualFlashMatch[1]} ${dualFlashMatch[2]}/${dualFlashMatch[3]}`.length <= 15
        ? `${dualFlashMatch[1]} ${dualFlashMatch[2]}/${dualFlashMatch[3]}`
        : null;
    const edgeDisplayBus: BusLink = compactFlashPillName
      ? { ...rep.bus, interconnectType: compactFlashPillName }
      : rep.bus;
    const edgeInterconnectBadge = compactFlashPillName
      ? compactFlashPillName.replace('/', ' / ')
      : formatBusInterconnectBadge(rep.bus, 24);

    edges.push({
      id: edgeId,
      bus: edgeDisplayBus,
      buses: foldedBuses,
      busIds: foldedBusIds,
      count: foldedBuses.length,
      dominantPlane,
      planeCounts,
      bidirectional: forwardCount > 0 && reverseCount > 0,
      interconnectBadge: edgeInterconnectBadge,
      medium: resolveBusMedium(rep.bus),
      sourceVisibleId,
      targetVisibleId,
      endpointNodeIds: Array.from(endpointSet),
      points2D,
      pointsIso,
      svgPath: pointsToSvgPath(pointsIso, false),
      labelAnchorIso: bestMid,
      // 0 resting internal wire labels; ONLY primary inter-assembly spine highways keep concise resting pills
      labelHiddenByCollision: !isPrimarySpine,
      isCrossPlaneLink: false,
      wireFamilyId: resolveWireStyleFamily(rep.bus, 'light').id,
      channelKind,
      isPrimarySpine,
      isNandFlashBus,
    });
  }

  // 7. Compute Global Isometric Scene Bounds (including Zones, Blocks, Edges & 3D NAND Cutaway Bay)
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
    for (const pt of node.isoTopFace) includePoint(pt);
    for (const pt of node.isoLeftFace) includePoint(pt);
    for (const pt of node.isoRightFace) includePoint(pt);
    if (node.kind === 'zone' && node.depth === 1) {
      includePoint({ x: node.headerAnchorIso.x - 180, y: node.headerAnchorIso.y - 60 });
      includePoint({ x: node.headerAnchorIso.x + 240, y: node.headerAnchorIso.y + 12 });
    }
  }

  for (const edge of edges) {
    if (edge.channelKind === 'spec-governance') continue;
    for (const pt of edge.pointsIso) includePoint(pt);
  }

  if (nandCutawayBay) {
    includePoint({ x: nandCutawayBay.isoBounds.minX, y: nandCutawayBay.isoBounds.minY });
    includePoint({ x: nandCutawayBay.isoBounds.maxX, y: nandCutawayBay.isoBounds.maxY });
  }

  if (!Number.isFinite(minX)) {
    return emptyResult();
  }

  const padding = 40;
  minX -= padding;
  minY -= padding;
  maxX += padding;
  maxY += padding;

  return {
    mode: 'unified',
    zones,
    blocks,
    nodesById,
    edges,
    tierTrunks: [],
    isLayeredTierBoard: false,
    isStackedFloorLayout: false,
    chassis: null,
    nandCutawayBay,
    isUnifiedSheet: true,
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

export async function computeIsoLayout(
  input: ComputeIsoLayoutInput,
): Promise<IsoLayoutResult> {
  return computeUnifiedSinglePageLayout(input);
}
