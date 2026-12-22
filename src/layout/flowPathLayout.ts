import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api';
import {
  resolveEntityVisualKind,
  type EntityTypeBadgeCode,
} from '../components/iso/IsoBlock';
import {
  formatBusInterconnectBadge,
  resolveBusMedium,
  resolveWireStyleFamily,
  type IsoPoint,
  type Rect2D,
} from '../components/iso/isoMath';
import {
  analyzeFlowPath,
  buildAtlasGraphIndex,
  getEntityLocation,
  type AtlasGraphIndex,
  type EntityLocationInfo,
  type FlowPathAnalysis,
  type FlowSwimlane,
  type PhysicalAnchorInfo,
} from '../lib/flowPath';
import type {
  ArchitecturalLayerKind,
  BusLink,
  Entity,
  Flow,
  FlowStep,
  InterconnectMedium,
  PlaneId,
} from '../schema/atlas';
import { resolveStackBandKind, type StackBandKind } from './elkIsoLayout';

export type FlowPathOrientation = 'horizontal' | 'vertical';

export interface FlowPathSwimlaneLayout {
  key: string;
  rootEntityId: string;
  label: string;
  shortLabel: string;
  subLabel?: string;
  zoneColor: string;
  layerKind?: ArchitecturalLayerKind;
  elevationTier?: 0 | 1 | 2;
  laneBadge: string;
  rank: number;
  index: number;
  entityIds: string[];
  rect: Rect2D;
  headerRect: Rect2D;
}

export interface FlowPathNodeLayout {
  id: string;
  entity: Entity;
  location: EntityLocationInfo;
  laneKey: string;
  laneIndex: number;
  rect: Rect2D;
  center: IsoPoint;
  typeBadge: EntityTypeBadgeCode;
  /** Concise ancestor breadcrumb excluding self (e.g. "NVMe Storage Hierarchy › Endurance Group"). */
  ancestorBreadcrumb: string;
  /** Physical anchors declared on (or inherited by) a logical/protocol/software/compliance block. */
  physicalAnchors: PhysicalAnchorInfo[];
  /** True when the block represents a non-physical layer that can show a "realized by" anchor chip. */
  isLogicalOrVirtual: boolean;
}

export interface FlowPathEdgeLayout {
  id: string;
  bus: BusLink;
  fromEntityId: string;
  toEntityId: string;
  points: IsoPoint[];
  svgPath: string;
  midPoint: IsoPoint;
  midAngleDeg: number;
  medium: InterconnectMedium;
  dominantPlane: PlaneId;
  interconnectBadge: string;
}

export interface FlowPathAnchorTether {
  id: string;
  fromEntityId: string;
  toAnchorId: string;
  anchorLabel: string;
  anchorEntity: Entity;
  points: IsoPoint[];
  svgPath: string;
  labelPoint: IsoPoint;
}

export interface FlowPathLayoutBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface FlowPathLayoutResult {
  flowId: string;
  orientation: FlowPathOrientation;
  analysis: FlowPathAnalysis;
  lanes: FlowPathSwimlaneLayout[];
  nodes: FlowPathNodeLayout[];
  nodesById: Record<string, FlowPathNodeLayout>;
  edges: FlowPathEdgeLayout[];
  edgesById: Record<string, FlowPathEdgeLayout>;
  anchorTethers: FlowPathAnchorTether[];
  bounds: FlowPathLayoutBounds;
}

export interface ComputeFlowPathLayoutInput {
  entities: Entity[];
  buses: BusLink[];
  flow: Flow;
  triggerPath: string | null;
  paramValues: Record<string, string | boolean>;
  currentStep?: FlowStep | null;
  orientation: FlowPathOrientation;
  graphIndex?: AtlasGraphIndex;
}

const elk = new ELK();

const DESKTOP_NODE_W = 228;
const DESKTOP_NODE_H_BASE = 100;
const DESKTOP_NODE_H_WITH_ANCHOR = 120;

const MOBILE_NODE_W = 268;
const MOBILE_NODE_H_BASE = 100;
const MOBILE_NODE_H_WITH_ANCHOR = 124;

const MEDIA_CATEGORY_RE = /^(?:media-|nand-)/i;

function isMediaLeafEntity(entity: Entity): boolean {
  return (
    MEDIA_CATEGORY_RE.test(entity.category) ||
    entity.visualArchetype === 'nand-3d-stack'
  );
}

/**
 * True only when a `physical-chassis` root domain actually contains dedicated
 * depth-1 software/virtualization tier containers (e.g. Application / Virt / Kernel tiers),
 * distinguishing a multi-tier host platform from an embedded SoC with firmware blocks.
 */
function rootHasDedicatedSoftwareTiers(
  idx: AtlasGraphIndex,
  rootEntityId: string,
): boolean {
  const directChildren = idx.childrenByParent.get(rootEntityId) ?? [];
  return directChildren.some(
    (ch) => ch.layerKind === 'software-plane' || (ch.elevationTier ?? 0) >= 1,
  );
}

function isUnderSoftwareTierChild(location: EntityLocationInfo): boolean {
  const depth1Seg = location.locationPath[1];
  if (!depth1Seg) return false;
  return (
    depth1Seg.layerKind === 'software-plane' ||
    (depth1Seg.elevationTier ?? 0) >= 1
  );
}

function isNonPhysicalEntity(
  entity: Entity,
  location: EntityLocationInfo,
): boolean {
  const effectiveKind = entity.layerKind ?? location.rootEntity.layerKind;
  if (
    effectiveKind === 'logical-plane' ||
    effectiveKind === 'protocol-plane' ||
    effectiveKind === 'compliance-plane' ||
    effectiveKind === 'software-plane'
  ) {
    return true;
  }
  return (
    location.planeBadge === 'LOGICAL' ||
    location.planeBadge === 'PROTO' ||
    location.planeBadge === 'SPEC' ||
    location.planeBadge === 'SW' ||
    location.planeBadge === 'VIRT'
  );
}

function resolveLaneBadgeLabel(
  layerKind: ArchitecturalLayerKind | undefined,
  subKind?: 'software' | 'hardware' | 'soc' | 'media' | StackBandKind,
): string {
  if (subKind === 'software' || subKind === 'application') return 'SW / APP';
  if (subKind === 'virtualization') return 'VIRT';
  if (subKind === 'kernel') return 'KERNEL';
  if (subKind === 'hardware') return 'PHYSICAL HW';
  if (subKind === 'soc') return 'SOC SILICON';
  if (subKind === 'media') return 'MEDIA';
  switch (layerKind) {
    case 'software-plane':
      return 'SOFTWARE';
    case 'physical-interconnect':
      return 'FABRIC';
    case 'protocol-plane':
      return 'PROTOCOL';
    case 'logical-plane':
      return 'LOGICAL';
    case 'compliance-plane':
      return 'COMPLIANCE';
    case 'physical-chassis':
    default:
      return 'HARDWARE';
  }
}

interface PartitionSpec {
  key: string;
  rootEntityId: string;
  label: string;
  shortLabel: string;
  subLabel?: string;
  zoneColor: string;
  layerKind?: ArchitecturalLayerKind;
  elevationTier?: 0 | 1 | 2;
  laneBadge: string;
  rank: number;
  firstStepIndex: number;
  entityIds: string[];
}

/**
 * Domain-agnostic swimlane derivation from `analyzeFlowPath` swimlanes:
 *  - Orders root domains strictly via generic metadata (`layoutTier`, `layerKind`,
 *    `elevationTier`, first appearance in the flow) — ZERO hardcoded entity IDs.
 *  - Promotes an OOB/compliance initiator root to the front when Step 0 starts there.
 *  - Splits a multi-tier host chassis into Software vs Hardware ONLY when the root
 *    actually has depth-1 `software-plane` tiers AND both SW & HW appear in the flow.
 *  - Splits a storage/SoC chassis into SoC vs Media ONLY when both SoC & media appear.
 *  - When a flow stays inside a single multi-tier root domain, promotes its depth-1
 *    tiers into swimlanes ordered by `resolveStackBandKind`.
 */
function buildAdaptiveSwimlanes(
  idx: AtlasGraphIndex,
  analysis: FlowPathAnalysis,
  unionEntityIds: string[],
  entityLocations: Record<string, EntityLocationInfo>,
): PartitionSpec[] {
  const firstStepByEntity = new Map<string, number>();
  analysis.stepAnalyses.forEach((sa, sIdx) => {
    const touch = (id: string) => {
      if (!firstStepByEntity.has(id)) firstStepByEntity.set(id, sIdx);
    };
    for (const hop of sa.orderedHops) {
      touch(hop.fromEntityId);
      touch(hop.toEntityId);
    }
    for (const id of sa.activeEntityIds) touch(id);
    touch(sa.focusEntityId);
  });

  const baseLaneMap = new Map<string, FlowSwimlane>();
  for (const lane of analysis.swimlanes) {
    baseLaneMap.set(lane.rootEntityId, { ...lane, entityIds: [...lane.entityIds] });
  }
  for (const id of unionEntityIds) {
    const loc = entityLocations[id];
    if (!loc) continue;
    let lane = baseLaneMap.get(loc.rootEntityId);
    if (!lane) {
      const root = loc.rootEntity;
      lane = {
        key: root.id,
        rootEntityId: root.id,
        label: root.name,
        shortLabel: root.shortLabel,
        zoneColor: root.zoneColor,
        layerKind: root.layerKind,
        elevationTier: root.elevationTier,
        rank: (root.layoutTier ?? 4) * 100,
        entityIds: [],
        firstStepIndex: firstStepByEntity.get(id) ?? 99,
      };
      baseLaneMap.set(loc.rootEntityId, lane);
    }
    if (!lane.entityIds.includes(id)) {
      lane.entityIds.push(id);
    }
  }

  const baseLanes = Array.from(baseLaneMap.values()).sort(
    (a, b) => a.rank - b.rank || a.firstStepIndex - b.firstStepIndex,
  );

  // Single-root multi-tier flow: promote depth-1 stack tiers into clean swimlanes
  if (baseLanes.length === 1) {
    const onlyLane = baseLanes[0];
    const rootEnt = idx.entityById.get(onlyLane.rootEntityId);
    const depth1Groups = new Map<
      string,
      {
        tierEntity: Entity;
        bandKind: StackBandKind;
        bandRank: number;
        entityIds: string[];
        firstStepIndex: number;
      }
    >();
    const rootDirectIds: string[] = [];

    for (const eid of onlyLane.entityIds) {
      const loc = entityLocations[eid];
      const depth1Seg = loc?.locationPath[1];
      if (!depth1Seg) {
        rootDirectIds.push(eid);
        continue;
      }
      const tierEnt = idx.entityById.get(depth1Seg.id);
      if (!tierEnt) {
        rootDirectIds.push(eid);
        continue;
      }
      const band = resolveStackBandKind(tierEnt);
      let group = depth1Groups.get(tierEnt.id);
      if (!group) {
        group = {
          tierEntity: tierEnt,
          bandKind: band.kind,
          bandRank: band.rank,
          entityIds: [],
          firstStepIndex: firstStepByEntity.get(eid) ?? 99,
        };
        depth1Groups.set(tierEnt.id, group);
      }
      group.entityIds.push(eid);
      const fs = firstStepByEntity.get(eid) ?? 99;
      if (fs < group.firstStepIndex) group.firstStepIndex = fs;
    }

    const distinctKinds = new Set(Array.from(depth1Groups.values()).map((g) => g.bandKind));
    if (depth1Groups.size >= 2 && distinctKinds.size >= 2) {
      const specs: PartitionSpec[] = Array.from(depth1Groups.values())
        .sort(
          (a, b) =>
            a.bandRank - b.bandRank ||
            (a.tierEntity.layoutTier ?? 99) - (b.tierEntity.layoutTier ?? 99) ||
            a.firstStepIndex - b.firstStepIndex,
        )
        .map((g, gi) => ({
          key: `${onlyLane.rootEntityId}::${g.tierEntity.id}`,
          rootEntityId: onlyLane.rootEntityId,
          label: g.tierEntity.name,
          shortLabel: g.tierEntity.shortLabel || g.tierEntity.name,
          subLabel: rootEnt?.shortLabel,
          zoneColor: g.tierEntity.zoneColor || onlyLane.zoneColor,
          layerKind: g.tierEntity.layerKind ?? onlyLane.layerKind,
          elevationTier: g.tierEntity.elevationTier ?? onlyLane.elevationTier,
          laneBadge: resolveLaneBadgeLabel(g.tierEntity.layerKind, g.bandKind),
          rank: gi * 10,
          firstStepIndex: g.firstStepIndex,
          entityIds: g.entityIds,
        }));

      if (rootDirectIds.length > 0 && specs.length > 0) {
        specs[specs.length - 1].entityIds.push(...rootDirectIds);
      }
      return specs;
    }
  }

  // Multi-root flow: promote a high-tier compliance/OOB root to the front if Step 0 initiates there
  const firstStepInitiatorId = analysis.stepAnalyses[0]?.initiatorEntityId ?? null;
  const firstStepInitiatorRootId = firstStepInitiatorId
    ? (entityLocations[firstStepInitiatorId]?.rootEntityId ?? null)
    : null;

  const partitions: PartitionSpec[] = [];

  for (const lane of baseLanes) {
    const root = idx.entityById.get(lane.rootEntityId);
    const isPromotedInitiatorRoot =
      firstStepInitiatorRootId === lane.rootEntityId &&
      lane.layerKind === 'compliance-plane' &&
      lane.rank >= 300;
    const baseRank = isPromotedInitiatorRoot ? -100 : lane.rank;

    // 1. Multi-tier host chassis (has dedicated depth-1 software-plane tiers): split SW vs HW when both appear
    if (
      lane.layerKind === 'physical-chassis' &&
      rootHasDedicatedSoftwareTiers(idx, lane.rootEntityId)
    ) {
      const swIds: string[] = [];
      const hwIds: string[] = [];
      for (const eid of lane.entityIds) {
        const loc = entityLocations[eid];
        if (!loc) continue;
        if (isUnderSoftwareTierChild(loc)) {
          swIds.push(eid);
        } else {
          hwIds.push(eid);
        }
      }
      if (swIds.length > 0 && hwIds.length > 0) {
        const swFirst = Math.min(...swIds.map((id) => firstStepByEntity.get(id) ?? 99));
        const hwFirst = Math.min(...hwIds.map((id) => firstStepByEntity.get(id) ?? 99));
        partitions.push({
          key: `${lane.key}::sw`,
          rootEntityId: lane.rootEntityId,
          label: `${lane.shortLabel} · Software & Virt`,
          shortLabel: `${lane.shortLabel} SW`,
          subLabel: 'App / Virt / Kernel',
          zoneColor: '#0284C7',
          layerKind: 'software-plane',
          elevationTier: 1,
          laneBadge: resolveLaneBadgeLabel('software-plane', 'software'),
          rank: baseRank - 5,
          firstStepIndex: swFirst,
          entityIds: swIds,
        });
        partitions.push({
          key: `${lane.key}::hw`,
          rootEntityId: lane.rootEntityId,
          label: `${lane.shortLabel} · Hardware`,
          shortLabel: `${lane.shortLabel} HW`,
          subLabel: 'Physical Silicon',
          zoneColor: lane.zoneColor,
          layerKind: 'physical-chassis',
          elevationTier: 0,
          laneBadge: resolveLaneBadgeLabel('physical-chassis', 'hardware'),
          rank: baseRank,
          firstStepIndex: hwFirst,
          entityIds: hwIds,
        });
        continue;
      }

      if (swIds.length > 0 && hwIds.length === 0) {
        partitions.push({
          key: lane.key,
          rootEntityId: lane.rootEntityId,
          label: `${lane.shortLabel} · Software`,
          shortLabel: `${lane.shortLabel} SW`,
          subLabel: 'Host Software',
          zoneColor: '#0284C7',
          layerKind: 'software-plane',
          elevationTier: 1,
          laneBadge: resolveLaneBadgeLabel('software-plane', 'software'),
          rank: baseRank,
          firstStepIndex: lane.firstStepIndex,
          entityIds: lane.entityIds,
        });
        continue;
      }
    }

    // 2. Storage/SoC physical-chassis root (tier >= 2): split SoC Silicon vs NAND/Media when both appear
    if (lane.layerKind === 'physical-chassis' && (root?.layoutTier ?? 0) >= 2) {
      const mediaIds: string[] = [];
      const socIds: string[] = [];
      for (const eid of lane.entityIds) {
        const ent = idx.entityById.get(eid);
        if (!ent) continue;
        if (isMediaLeafEntity(ent)) {
          mediaIds.push(eid);
        } else {
          socIds.push(eid);
        }
      }
      if (socIds.length > 0 && mediaIds.length > 0) {
        const socFirst = Math.min(...socIds.map((id) => firstStepByEntity.get(id) ?? 99));
        const mediaFirst = Math.min(...mediaIds.map((id) => firstStepByEntity.get(id) ?? 99));
        partitions.push({
          key: `${lane.key}::soc`,
          rootEntityId: lane.rootEntityId,
          label: `${lane.shortLabel} · SoC`,
          shortLabel: 'SSD SoC',
          subLabel: 'Controller Silicon',
          zoneColor: lane.zoneColor,
          layerKind: 'physical-chassis',
          elevationTier: 0,
          laneBadge: resolveLaneBadgeLabel('physical-chassis', 'soc'),
          rank: baseRank,
          firstStepIndex: socFirst,
          entityIds: socIds,
        });
        partitions.push({
          key: `${lane.key}::media`,
          rootEntityId: lane.rootEntityId,
          label: `${lane.shortLabel} · Media`,
          shortLabel: 'NAND / Media',
          subLabel: 'Non-Volatile Media',
          zoneColor: '#059669',
          layerKind: 'physical-chassis',
          elevationTier: 0,
          laneBadge: resolveLaneBadgeLabel('physical-chassis', 'media'),
          rank: baseRank + 15,
          firstStepIndex: mediaFirst,
          entityIds: mediaIds,
        });
        continue;
      }
    }

    partitions.push({
      key: lane.key,
      rootEntityId: lane.rootEntityId,
      label: lane.label,
      shortLabel: lane.shortLabel,
      zoneColor: lane.zoneColor,
      layerKind: lane.layerKind,
      elevationTier: lane.elevationTier,
      laneBadge: resolveLaneBadgeLabel(lane.layerKind),
      rank: baseRank,
      firstStepIndex: lane.firstStepIndex,
      entityIds: lane.entityIds,
    });
  }

  return partitions.sort(
    (a, b) => a.rank - b.rank || a.firstStepIndex - b.firstStepIndex,
  );
}

/**
 * Convert an orthogonal polyline into a smooth PCB-style SVG path with subtle
 * corner fillets (`cornerRadius` px).
 */
export function buildRoundedOrthogonalPath(
  points: IsoPoint[],
  cornerRadius = 7,
): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  }

  const clean: IsoPoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = clean[clean.length - 1];
    if (Math.hypot(points[i].x - prev.x, points[i].y - prev.y) > 0.5) {
      clean.push(points[i]);
    }
  }
  if (clean.length < 2) {
    return `M ${clean[0].x.toFixed(2)} ${clean[0].y.toFixed(2)}`;
  }

  const fmt = (n: number) => Number(n.toFixed(2));
  const cmds: string[] = [`M ${fmt(clean[0].x)} ${fmt(clean[0].y)}`];

  for (let i = 1; i < clean.length - 1; i++) {
    const prev = clean[i - 1];
    const curr = clean[i];
    const next = clean[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    const cross = Math.abs(v1x * v2y - v1y * v2x);
    if (len1 < 1 || len2 < 1 || cross < 0.5) {
      cmds.push(`L ${fmt(curr.x)} ${fmt(curr.y)}`);
      continue;
    }

    const r = Math.min(cornerRadius, len1 * 0.42, len2 * 0.42);
    const beforeX = curr.x - (v1x / len1) * r;
    const beforeY = curr.y - (v1y / len1) * r;
    const afterX = curr.x + (v2x / len2) * r;
    const afterY = curr.y + (v2y / len2) * r;

    cmds.push(`L ${fmt(beforeX)} ${fmt(beforeY)}`);
    cmds.push(`Q ${fmt(curr.x)} ${fmt(curr.y)} ${fmt(afterX)} ${fmt(afterY)}`);
  }

  const last = clean[clean.length - 1];
  cmds.push(`L ${fmt(last.x)} ${fmt(last.y)}`);
  return cmds.join(' ');
}

export function samplePolylineMidpoint(pts: IsoPoint[]): {
  point: IsoPoint;
  angleDeg: number;
} {
  if (pts.length === 0) return { point: { x: 0, y: 0 }, angleDeg: 0 };
  if (pts.length === 1) return { point: pts[0], angleDeg: 0 };

  let total = 0;
  const segLens: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    segLens.push(len);
    total += len;
  }

  if (total < 1e-3) {
    return { point: pts[0], angleDeg: 0 };
  }

  const half = total * 0.5;
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    const segLen = segLens[i];
    if (acc + segLen >= half && segLen > 1e-4) {
      const t = (half - acc) / segLen;
      const a = pts[i];
      const b = pts[i + 1];
      return {
        point: {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
        },
        angleDeg: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
      };
    }
    acc += segLen;
  }

  const a = pts[pts.length - 2];
  const b = pts[pts.length - 1];
  return {
    point: b,
    angleDeg: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
  };
}

/**
 * Assign each entity inside a swimlane to at most 2 compact sub-columns (desktop)
 * or 1 clean vertical row-stack (mobile) based on intra-lane hop depth, preventing
 * ELK from stretching a single lane into 4–5 narrow horizontal columns.
 */
function assignCompactColumns(
  partitions: PartitionSpec[],
  layoutBuses: BusLink[],
  orientation: FlowPathOrientation,
): Map<string, number> {
  const colByEntity = new Map<string, number>();

  if (orientation === 'vertical') {
    // Mobile: each entity gets its own sequential layer row inside its swimlane
    // so the entire vertical diagram stays strictly 1 card wide (~290px) and ultra-legible!
    let nextRow = 0;
    for (const part of partitions) {
      for (const eid of part.entityIds) {
        colByEntity.set(eid, nextRow);
        nextRow += 1;
      }
    }
    return colByEntity;
  }

  // Desktop horizontal: 1 compact column for <= 4 nodes; max 2 balanced columns for >= 5 nodes
  let nextCol = 0;
  for (const part of partitions) {
    const ids = part.entityIds;
    if (ids.length <= 4) {
      for (const id of ids) colByEntity.set(id, nextCol);
      nextCol += 1;
      continue;
    }

    // Compute topological depth within this lane so upstream nodes take sub-col 0 and downstream take sub-col 1
    const idSet = new Set(ids);
    const inDeg = new Map<string, number>();
    const outAdj = new Map<string, string[]>();
    for (const id of ids) {
      inDeg.set(id, 0);
      outAdj.set(id, []);
    }
    for (const bus of layoutBuses) {
      if (idSet.has(bus.fromEntityId) && idSet.has(bus.toEntityId)) {
        outAdj.get(bus.fromEntityId)!.push(bus.toEntityId);
        inDeg.set(bus.toEntityId, (inDeg.get(bus.toEntityId) ?? 0) + 1);
      }
    }

    const topoOrder: string[] = [];
    const visited = new Set<string>();
    const queue = ids.filter((id) => (inDeg.get(id) ?? 0) === 0);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (visited.has(cur)) continue;
      visited.add(cur);
      topoOrder.push(cur);
      for (const nxt of outAdj.get(cur) ?? []) {
        const rem = (inDeg.get(nxt) ?? 1) - 1;
        inDeg.set(nxt, rem);
        if (rem <= 0 && !visited.has(nxt)) queue.push(nxt);
      }
    }
    for (const id of ids) {
      if (!visited.has(id)) topoOrder.push(id);
    }

    const leftCount = Math.ceil(topoOrder.length / 2);
    topoOrder.forEach((id, i) => {
      colByEntity.set(id, nextCol + (i < leftCount ? 0 : 1));
    });
    nextCol += 2;
  }

  return colByEntity;
}

/**
 * Route an intra-column bus edge cleanly without cutting through any intermediate card:
 *  - Vertically adjacent cards in the same column: straight orthogonal segment.
 *  - Non-adjacent cards in the same column: orthogonal C-channel routed cleanly in the column's side gutter.
 */
function routeSameColumnEdge(
  fromRect: Rect2D,
  toRect: Rect2D,
  columnPeers: Rect2D[],
  slotIndex: number,
  orientation: FlowPathOrientation,
): IsoPoint[] {
  if (orientation === 'horizontal') {
    const goingDown = toRect.y >= fromRect.y;
    const upper = goingDown ? fromRect : toRect;
    const lower = goingDown ? toRect : fromRect;
    const hasIntervening = columnPeers.some(
      (r) =>
        r !== fromRect &&
        r !== toRect &&
        r.y >= upper.y + upper.height - 4 &&
        r.y + r.height <= lower.y + 4,
    );

    if (!hasIntervening) {
      const cx = (fromRect.x + fromRect.width * 0.5 + toRect.x + toRect.width * 0.5) * 0.5;
      const offset = ((slotIndex % 3) - 1) * 14;
      const sx = Math.max(fromRect.x + 20, Math.min(fromRect.x + fromRect.width - 20, cx + offset));
      return goingDown
        ? [
            { x: sx, y: fromRect.y + fromRect.height },
            { x: sx, y: toRect.y },
          ]
        : [
            { x: sx, y: fromRect.y },
            { x: sx, y: toRect.y + toRect.height },
          ];
    }

    // Orthogonal C-channel along the right side of the column (alternating right/left for busy columns)
    const useLeft = slotIndex % 2 === 1;
    const channelOffset = 17 + Math.floor(slotIndex / 2) * 11;
    const railX = useLeft
      ? Math.min(fromRect.x, toRect.x) - channelOffset
      : Math.max(fromRect.x + fromRect.width, toRect.x + toRect.width) + channelOffset;
    const startX = useLeft ? fromRect.x : fromRect.x + fromRect.width;
    const endX = useLeft ? toRect.x : toRect.x + toRect.width;
    const startY = fromRect.y + fromRect.height * 0.5;
    const endY = toRect.y + toRect.height * 0.5;
    return [
      { x: startX, y: startY },
      { x: railX, y: startY },
      { x: railX, y: endY },
      { x: endX, y: endY },
    ];
  }

  // Vertical mobile mode (nodes stacked in 1 column, edges routed horizontally/C-channel)
  const startPt: IsoPoint = {
    x: fromRect.x + fromRect.width * 0.5,
    y: toRect.y >= fromRect.y ? fromRect.y + fromRect.height : fromRect.y,
  };
  const endPt: IsoPoint = {
    x: toRect.x + toRect.width * 0.5,
    y: toRect.y >= fromRect.y ? toRect.y : toRect.y + toRect.height,
  };
  return [startPt, endPt];
}

/**
 * Compute a smooth dotted tether connecting a logical/protocol block to its
 * realizing physical anchor block on the same Flow Path canvas.
 */
function buildAnchorTetherGeometry(
  fromNode: FlowPathNodeLayout,
  toNode: FlowPathNodeLayout,
  allNodes: FlowPathNodeLayout[],
  orientation: FlowPathOrientation,
  tetherIdx: number,
  corridorBottomY: number,
  corridorRightX: number,
): { points: IsoPoint[]; svgPath: string; labelPoint: IsoPoint } {
  const stagger = (tetherIdx % 4) * 18;

  if (orientation === 'horizontal') {
    const startPt: IsoPoint = {
      x: fromNode.center.x,
      y: fromNode.rect.y + fromNode.rect.height,
    };
    const endPt: IsoPoint = {
      x: toNode.center.x,
      y: toNode.rect.y + toNode.rect.height,
    };
    const laneGap = Math.abs(toNode.laneIndex - fromNode.laneIndex);
    const sameRow = Math.abs(fromNode.center.y - toNode.center.y) < 110;

    if (laneGap === 1 && sameRow) {
      const dropY = Math.max(startPt.y, endPt.y) + 24 + stagger * 0.5;
      const midX = (startPt.x + endPt.x) * 0.5;
      const minSpanX = Math.min(startPt.x, endPt.x) - 10;
      const maxSpanX = Math.max(startPt.x, endPt.x) + 10;
      const blockedByPeer = allNodes.some(
        (n) =>
          n.id !== fromNode.id &&
          n.id !== toNode.id &&
          n.rect.x + n.rect.width > minSpanX &&
          n.rect.x < maxSpanX &&
          n.rect.y < dropY + 14 &&
          n.rect.y + n.rect.height > Math.min(startPt.y, endPt.y) - 6,
      );
      if (!blockedByPeer) {
        const svgPath = `M ${startPt.x.toFixed(1)} ${startPt.y.toFixed(1)} C ${startPt.x.toFixed(1)} ${dropY.toFixed(1)}, ${endPt.x.toFixed(1)} ${dropY.toFixed(1)}, ${endPt.x.toFixed(1)} ${endPt.y.toFixed(1)}`;
        return {
          points: [startPt, { x: midX, y: dropY }, endPt],
          svgPath,
          labelPoint: { x: midX, y: dropY - 2 },
        };
      }
    }

    const railY = corridorBottomY + 18 + stagger;
    const pts: IsoPoint[] = [
      startPt,
      { x: startPt.x, y: railY },
      { x: endPt.x, y: railY },
      endPt,
    ];
    return {
      points: pts,
      svgPath: buildRoundedOrthogonalPath(pts, 10),
      labelPoint: { x: (startPt.x + endPt.x) * 0.5, y: railY },
    };
  }

  const startPt: IsoPoint = {
    x: fromNode.rect.x + fromNode.rect.width,
    y: fromNode.center.y,
  };
  const endPt: IsoPoint = {
    x: toNode.rect.x + toNode.rect.width,
    y: toNode.center.y,
  };
  const railX = corridorRightX + 18 + stagger;
  const pts: IsoPoint[] = [
    startPt,
    { x: railX, y: startPt.y },
    { x: railX, y: endPt.y },
    endPt,
  ];
  return {
    points: pts,
    svgPath: buildRoundedOrthogonalPath(pts, 10),
    labelPoint: { x: railX, y: (startPt.y + endPt.y) * 0.5 },
  };
}

/**
 * Compute a stable, compact, level-free ELK layered orthogonal swimlane layout
 * for the active flow + trigger path + parameter selection.
 */
export async function computeFlowPathLayout({
  entities,
  buses,
  flow,
  triggerPath,
  paramValues,
  currentStep = null,
  orientation,
  graphIndex,
}: ComputeFlowPathLayoutInput): Promise<FlowPathLayoutResult> {
  const idx = graphIndex ?? buildAtlasGraphIndex({ entities, buses });
  const analysis = analyzeFlowPath(idx, flow, { triggerPath, paramValues });

  const unionEntityIds: string[] = [...analysis.unionEntityIds];
  const unionEntitySet = new Set<string>(unionEntityIds);
  const unionLinkIds: string[] = [...analysis.unionLinkIds];
  const unionLinkSet = new Set<string>(unionLinkIds);
  const entityLocations: Record<string, EntityLocationInfo> = {
    ...analysis.entityLocations,
  };

  const ensureEntity = (id: string) => {
    if (!idx.entityById.has(id)) return;
    if (!unionEntitySet.has(id)) {
      unionEntitySet.add(id);
      unionEntityIds.push(id);
    }
    if (!entityLocations[id]) {
      const loc = getEntityLocation(idx, id);
      if (loc) entityLocations[id] = loc;
    }
  };

  if (currentStep) {
    ensureEntity(currentStep.focusEntityId);
    for (const eid of currentStep.activeEntityIds) ensureEntity(eid);
    for (const lid of currentStep.activeLinkIds) {
      const bus = idx.busById.get(lid);
      if (!bus) continue;
      ensureEntity(bus.fromEntityId);
      ensureEntity(bus.toEntityId);
      if (!unionLinkSet.has(lid)) {
        unionLinkSet.add(lid);
        unionLinkIds.push(lid);
      }
    }
  }

  if (unionEntityIds.length === 0) {
    return {
      flowId: flow.id,
      orientation,
      analysis,
      lanes: [],
      nodes: [],
      nodesById: {},
      edges: [],
      edgesById: {},
      anchorTethers: [],
      bounds: { minX: 0, minY: 0, maxX: 400, maxY: 300, width: 400, height: 300 },
    };
  }

  const partitions = buildAdaptiveSwimlanes(
    idx,
    analysis,
    unionEntityIds,
    entityLocations,
  );

  const laneIndexByEntity = new Map<string, number>();
  const laneKeyByEntity = new Map<string, string>();
  partitions.forEach((p, pIdx) => {
    for (const eid of p.entityIds) {
      laneIndexByEntity.set(eid, pIdx);
      laneKeyByEntity.set(eid, p.key);
    }
  });

  const nodeW = orientation === 'horizontal' ? DESKTOP_NODE_W : MOBILE_NODE_W;
  const nodeMetaById = new Map<
    string,
    {
      entity: Entity;
      location: EntityLocationInfo;
      typeBadge: EntityTypeBadgeCode;
      ancestorBreadcrumb: string;
      physicalAnchors: PhysicalAnchorInfo[];
      isLogicalOrVirtual: boolean;
      width: number;
      height: number;
    }
  >();

  for (const eid of unionEntityIds) {
    const entity = idx.entityById.get(eid);
    const location = entityLocations[eid];
    if (!entity || !location) continue;
    const isLogical = isNonPhysicalEntity(entity, location);
    const anchors = isLogical
      ? location.physicalAnchors.length > 0
        ? location.physicalAnchors
        : location.effectivePhysicalAnchors
      : [];
    const hasAnchorStrip = anchors.length > 0;
    const nodeH =
      orientation === 'horizontal'
        ? hasAnchorStrip
          ? DESKTOP_NODE_H_WITH_ANCHOR
          : DESKTOP_NODE_H_BASE
        : hasAnchorStrip
          ? MOBILE_NODE_H_WITH_ANCHOR
          : MOBILE_NODE_H_BASE;
    const kindMeta = resolveEntityVisualKind(entity);

    nodeMetaById.set(eid, {
      entity,
      location,
      typeBadge: kindMeta.typeBadge,
      ancestorBreadcrumb: location.parentBreadcrumb || location.rootEntity.shortLabel,
      physicalAnchors: anchors,
      isLogicalOrVirtual: isLogical,
      width: nodeW,
      height: nodeH,
    });
  }

  const layoutBuses: BusLink[] = [];
  for (const lid of unionLinkIds) {
    const bus = idx.busById.get(lid);
    if (!bus) continue;
    if (!nodeMetaById.has(bus.fromEntityId) || !nodeMetaById.has(bus.toEntityId)) {
      continue;
    }
    if (bus.fromEntityId === bus.toEntityId) continue;
    layoutBuses.push(bus);
  }

  // Assign compact columns (max 2 cols per horizontal swimlane; 1 col vertical mobile stack)
  const colByEntity = assignCompactColumns(partitions, layoutBuses, orientation);

  const elkChildren: ElkNode[] = unionEntityIds
    .filter((id) => nodeMetaById.has(id))
    .map((id) => {
      const meta = nodeMetaById.get(id)!;
      const col = colByEntity.get(id) ?? 0;
      return {
        id,
        width: meta.width,
        height: meta.height,
        layoutOptions: {
          'elk.partitioning.partition': String(col),
        },
      };
    });

  // Pass all cross-column edges to ELK layered + ORTHOGONAL for crossing minimization & orthogonal routing;
  // intra-column edges are routed along dedicated side/vertical orthogonal channels after ELK places nodes.
  const elkReversedEdgeIds = new Set<string>();
  const crossColBuses: BusLink[] = [];
  const sameColBuses: BusLink[] = [];

  for (const bus of layoutBuses) {
    const fromCol = colByEntity.get(bus.fromEntityId) ?? 0;
    const toCol = colByEntity.get(bus.toEntityId) ?? 0;
    if (fromCol === toCol) {
      sameColBuses.push(bus);
    } else {
      crossColBuses.push(bus);
    }
  }

  const elkEdges: ElkExtendedEdge[] = crossColBuses.map((bus) => {
    const fromCol = colByEntity.get(bus.fromEntityId) ?? 0;
    const toCol = colByEntity.get(bus.toEntityId) ?? 0;
    if (fromCol > toCol) {
      elkReversedEdgeIds.add(bus.id);
      return {
        id: bus.id,
        sources: [bus.toEntityId],
        targets: [bus.fromEntityId],
      };
    }
    return {
      id: bus.id,
      sources: [bus.fromEntityId],
      targets: [bus.toEntityId],
    };
  });

  const isHorizontal = orientation === 'horizontal';
  const elkGraph: ElkNode = {
    id: `flow-path-${flow.id}`,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': isHorizontal ? 'RIGHT' : 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.partitioning.activate': 'true',
      'elk.separateConnectedComponents': 'false',
      'elk.spacing.nodeNode': isHorizontal ? '34' : '28',
      'elk.spacing.edgeNode': '16',
      'elk.spacing.edgeEdge': '10',
      'elk.layered.spacing.nodeNodeBetweenLayers': isHorizontal ? '44' : '42',
      'elk.layered.spacing.edgeNodeBetweenLayers': '18',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '10',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.layered.mergeEdges': 'false',
      'elk.padding': '[top=16,left=16,bottom=16,right=16]',
    },
    children: elkChildren,
    edges: elkEdges,
  };

  const laidOut = await elk.layout(elkGraph);

  const rawRects = new Map<string, Rect2D>();
  for (const child of laidOut.children ?? []) {
    const meta = nodeMetaById.get(child.id);
    if (!meta) continue;
    rawRects.set(child.id, {
      x: child.x ?? 0,
      y: child.y ?? 0,
      width: child.width ?? meta.width,
      height: child.height ?? meta.height,
    });
  }

  const rawEdgePoints = new Map<string, IsoPoint[]>();
  for (const edge of laidOut.edges ?? []) {
    const pts: IsoPoint[] = [];
    for (const section of edge.sections ?? []) {
      pts.push({ x: section.startPoint.x, y: section.startPoint.y });
      for (const bp of section.bendPoints ?? []) {
        pts.push({ x: bp.x, y: bp.y });
      }
      pts.push({ x: section.endPoint.x, y: section.endPoint.y });
    }
    if (pts.length >= 2) {
      rawEdgePoints.set(
        edge.id,
        elkReversedEdgeIds.has(edge.id) ? pts.reverse() : pts,
      );
    }
  }

  // Tight, clean swimlane decks (desktop renders sticky lane headers in screen space, so no thick SVG header needed)
  const LANE_HEADER_H = isHorizontal ? 0 : 38;
  const LANE_PAD_X = isHorizontal ? 10 : 16;
  const LANE_PAD_TOP = isHorizontal ? 12 : 14;
  const LANE_PAD_BOTTOM = isHorizontal ? 12 : 16;
  const MIN_LANE_GUTTER = isHorizontal ? 16 : 20;

  const activePartitions = partitions.filter((p) =>
    p.entityIds.some((eid) => rawRects.has(eid)),
  );

  if (!isHorizontal && activePartitions.length > 0) {
    // Mobile vertical 1-column spine: align every card to one crisp X column so
    // the entire swimlane stack stays ~348px wide (fits 390px screens at ~1.0x scale
    // with ZERO horizontal clipping!) while preserving ELK's within-lane vertical order.
    const MOBILE_COL_X = 42;
    const MOBILE_NODE_GAP_Y = 34;
    let curY = 16;
    const verticalOrder: string[] = [];

    for (let pi = 0; pi < activePartitions.length; pi++) {
      const part = activePartitions[pi];
      const orderedIds = part.entityIds
        .filter((eid) => rawRects.has(eid))
        .sort((a, b) => (rawRects.get(a)?.y ?? 0) - (rawRects.get(b)?.y ?? 0));

      curY += LANE_HEADER_H + LANE_PAD_TOP;
      for (let ni = 0; ni < orderedIds.length; ni++) {
        const eid = orderedIds[ni];
        const r = rawRects.get(eid)!;
        r.x = MOBILE_COL_X;
        r.y = curY;
        curY += r.height;
        if (ni < orderedIds.length - 1) {
          curY += MOBILE_NODE_GAP_Y;
        }
        verticalOrder.push(eid);
      }
      curY += LANE_PAD_BOTTOM + MIN_LANE_GUTTER;
    }

    // Re-route all edges orthogonally along the clean vertical spine & side gutters
    const orderIdxById = new Map<string, number>();
    verticalOrder.forEach((id, idx) => orderIdxById.set(id, idx));
    const adjGapSlot = new Map<string, number>();
    let leftTrack = 0;
    let rightTrack = 0;

    rawEdgePoints.clear();
    for (const bus of layoutBuses) {
      const fromRect = rawRects.get(bus.fromEntityId);
      const toRect = rawRects.get(bus.toEntityId);
      if (!fromRect || !toRect) continue;
      const fromIdx = orderIdxById.get(bus.fromEntityId) ?? 0;
      const toIdx = orderIdxById.get(bus.toEntityId) ?? 0;
      const span = Math.abs(toIdx - fromIdx);

      if (span <= 1) {
        const goingDown = toRect.y >= fromRect.y;
        const pairKey = `${Math.min(fromIdx, toIdx)}:${Math.max(fromIdx, toIdx)}`;
        const slot = adjGapSlot.get(pairKey) ?? 0;
        adjGapSlot.set(pairKey, slot + 1);
        const cx = MOBILE_COL_X + nodeW * 0.5 + ((slot % 3) - 1) * 24;
        rawEdgePoints.set(
          bus.id,
          goingDown
            ? [
                { x: cx, y: fromRect.y + fromRect.height },
                { x: cx, y: toRect.y },
              ]
            : [
                { x: cx, y: fromRect.y },
                { x: cx, y: toRect.y + toRect.height },
              ],
        );
      } else {
        // Non-adjacent skip edge: route along alternating compact left/right side rails
        // completely outside the card column so edges and hop badges never overlap cards.
        const useRight = (leftTrack + rightTrack) % 2 === 0;
        if (useRight) {
          const track = rightTrack % 4;
          rightTrack += 1;
          const railX = MOBILE_COL_X + nodeW + 18 + track * 10;
          const sy = fromRect.y + fromRect.height * 0.5;
          const ey = toRect.y + toRect.height * 0.5;
          rawEdgePoints.set(bus.id, [
            { x: MOBILE_COL_X + nodeW, y: sy },
            { x: railX, y: sy },
            { x: railX, y: ey },
            { x: MOBILE_COL_X + nodeW, y: ey },
          ]);
        } else {
          const track = leftTrack % 3;
          leftTrack += 1;
          const railX = MOBILE_COL_X - 18 - track * 10;
          const sy = fromRect.y + fromRect.height * 0.5;
          const ey = toRect.y + toRect.height * 0.5;
          rawEdgePoints.set(bus.id, [
            { x: MOBILE_COL_X, y: sy },
            { x: railX, y: sy },
            { x: railX, y: ey },
            { x: MOBILE_COL_X, y: ey },
          ]);
        }
      }
    }
  }

  if (isHorizontal && activePartitions.length > 1) {
    const minNeededGapX = LANE_PAD_X * 2 + MIN_LANE_GUTTER;
    for (let i = 1; i < activePartitions.length; i++) {
      const prevMaxX = Math.max(
        ...activePartitions[i - 1].entityIds
          .map((id) => rawRects.get(id))
          .filter((r): r is Rect2D => Boolean(r))
          .map((r) => r.x + r.width),
      );
      const curMinX = Math.min(
        ...activePartitions[i].entityIds
          .map((id) => rawRects.get(id))
          .filter((r): r is Rect2D => Boolean(r))
          .map((r) => r.x),
      );
      const deficit = prevMaxX + minNeededGapX - curMinX;
      if (deficit > 0) {
        const splitX = (prevMaxX + curMinX) * 0.5;
        for (let k = i; k < activePartitions.length; k++) {
          for (const eid of activePartitions[k].entityIds) {
            const r = rawRects.get(eid);
            if (r) r.x += deficit;
          }
        }
        for (const pts of rawEdgePoints.values()) {
          for (const pt of pts) {
            if (pt.x > splitX) pt.x += deficit;
          }
        }
      }
    }
  }

  // Route intra-column edges cleanly along dedicated vertical/side orthogonal channels (desktop horizontal)
  if (isHorizontal) {
    const rectsByCol = new Map<number, Rect2D[]>();
    for (const [eid, rect] of rawRects.entries()) {
      const col = colByEntity.get(eid) ?? 0;
      const list = rectsByCol.get(col) ?? [];
      list.push(rect);
      rectsByCol.set(col, list);
    }
    const sameColSlotCount = new Map<number, number>();
    for (const bus of sameColBuses) {
      const fromRect = rawRects.get(bus.fromEntityId);
      const toRect = rawRects.get(bus.toEntityId);
      if (!fromRect || !toRect) continue;
      const col = colByEntity.get(bus.fromEntityId) ?? 0;
      const slot = sameColSlotCount.get(col) ?? 0;
      sameColSlotCount.set(col, slot + 1);
      const peers = rectsByCol.get(col) ?? [];
      rawEdgePoints.set(
        bus.id,
        routeSameColumnEdge(fromRect, toRect, peers, slot, orientation),
      );
    }
  }

  // Final nodes
  const nodes: FlowPathNodeLayout[] = [];
  const nodesById: Record<string, FlowPathNodeLayout> = {};
  let globalMinNodeX = Number.POSITIVE_INFINITY;
  let globalMinNodeY = Number.POSITIVE_INFINITY;
  let globalMaxNodeX = Number.NEGATIVE_INFINITY;
  let globalMaxNodeY = Number.NEGATIVE_INFINITY;

  for (const eid of unionEntityIds) {
    const meta = nodeMetaById.get(eid);
    const rect = rawRects.get(eid);
    if (!meta || !rect) continue;
    globalMinNodeX = Math.min(globalMinNodeX, rect.x);
    globalMinNodeY = Math.min(globalMinNodeY, rect.y);
    globalMaxNodeX = Math.max(globalMaxNodeX, rect.x + rect.width);
    globalMaxNodeY = Math.max(globalMaxNodeY, rect.y + rect.height);

    const node: FlowPathNodeLayout = {
      id: eid,
      entity: meta.entity,
      location: meta.location,
      laneKey: laneKeyByEntity.get(eid) ?? meta.location.rootEntityId,
      laneIndex: laneIndexByEntity.get(eid) ?? 0,
      rect,
      center: {
        x: rect.x + rect.width * 0.5,
        y: rect.y + rect.height * 0.5,
      },
      typeBadge: meta.typeBadge,
      ancestorBreadcrumb: meta.ancestorBreadcrumb,
      physicalAnchors: meta.physicalAnchors,
      isLogicalOrVirtual: meta.isLogicalOrVirtual,
    };
    nodes.push(node);
    nodesById[eid] = node;
  }

  // Build aligned swimlane decks
  const lanes: FlowPathSwimlaneLayout[] = activePartitions.map((part, laneIdx) => {
    const partRects = part.entityIds
      .map((eid) => nodesById[eid]?.rect)
      .filter((r): r is Rect2D => Boolean(r));
    const minX = Math.min(...partRects.map((r) => r.x));
    const maxX = Math.max(...partRects.map((r) => r.x + r.width));
    const minY = Math.min(...partRects.map((r) => r.y));
    const maxY = Math.max(...partRects.map((r) => r.y + r.height));

    if (isHorizontal) {
      const deckX = minX - LANE_PAD_X;
      const deckW = maxX - minX + LANE_PAD_X * 2;
      const deckY = globalMinNodeY - LANE_HEADER_H - LANE_PAD_TOP;
      const deckH =
        globalMaxNodeY - globalMinNodeY + LANE_HEADER_H + LANE_PAD_TOP + LANE_PAD_BOTTOM;
      return {
        key: part.key,
        rootEntityId: part.rootEntityId,
        label: part.label,
        shortLabel: part.shortLabel,
        subLabel: part.subLabel,
        zoneColor: part.zoneColor,
        layerKind: part.layerKind,
        elevationTier: part.elevationTier,
        laneBadge: part.laneBadge,
        rank: part.rank,
        index: laneIdx,
        entityIds: part.entityIds.filter((id) => Boolean(nodesById[id])),
        rect: { x: deckX, y: deckY, width: deckW, height: deckH },
        headerRect: { x: deckX, y: deckY, width: deckW, height: LANE_HEADER_H },
      };
    }

    const deckX = globalMinNodeX - LANE_PAD_X;
    const deckW = globalMaxNodeX - globalMinNodeX + LANE_PAD_X * 2;
    const deckY = minY - LANE_HEADER_H - LANE_PAD_TOP;
    const deckH = maxY - minY + LANE_HEADER_H + LANE_PAD_TOP + LANE_PAD_BOTTOM;
    return {
      key: part.key,
      rootEntityId: part.rootEntityId,
      label: part.label,
      shortLabel: part.shortLabel,
      subLabel: part.subLabel,
      zoneColor: part.zoneColor,
      layerKind: part.layerKind,
      elevationTier: part.elevationTier,
      laneBadge: part.laneBadge,
      rank: part.rank,
      index: laneIdx,
      entityIds: part.entityIds.filter((id) => Boolean(nodesById[id])),
      rect: { x: deckX, y: deckY, width: deckW, height: deckH },
      headerRect: { x: deckX, y: deckY, width: deckW, height: LANE_HEADER_H },
    };
  });

  // Final edges
  const edges: FlowPathEdgeLayout[] = [];
  const edgesById: Record<string, FlowPathEdgeLayout> = {};

  for (const bus of layoutBuses) {
    const fromNode = nodesById[bus.fromEntityId];
    const toNode = nodesById[bus.toEntityId];
    if (!fromNode || !toNode) continue;

    let pts = rawEdgePoints.get(bus.id);
    if (!pts || pts.length < 2) {
      pts = [fromNode.center, toNode.center];
    }
    const mid = samplePolylineMidpoint(pts);
    const medium = resolveBusMedium(bus);
    resolveWireStyleFamily(bus, 'light');

    const edgeLayout: FlowPathEdgeLayout = {
      id: bus.id,
      bus,
      fromEntityId: bus.fromEntityId,
      toEntityId: bus.toEntityId,
      points: pts,
      svgPath: buildRoundedOrthogonalPath(pts, 7),
      midPoint: mid.point,
      midAngleDeg: mid.angleDeg,
      medium,
      dominantPlane: bus.plane,
      interconnectBadge: formatBusInterconnectBadge(bus, 22),
    };
    edges.push(edgeLayout);
    edgesById[bus.id] = edgeLayout;
  }

  // Logical -> physical anchor tethers (primary on-canvas anchor per logical block to keep routing clean)
  const corridorBottomY =
    lanes.length > 0
      ? Math.max(...lanes.map((l) => l.rect.y + l.rect.height))
      : globalMaxNodeY + 24;
  const corridorRightX =
    lanes.length > 0
      ? Math.max(...lanes.map((l) => l.rect.x + l.rect.width))
      : globalMaxNodeX + 24;

  const anchorTethers: FlowPathAnchorTether[] = [];
  const seenTetherPairs = new Set<string>();
  for (const node of nodes) {
    if (!node.isLogicalOrVirtual || node.physicalAnchors.length === 0) continue;
    const onCanvasAnchors = node.physicalAnchors.filter(
      (a) => Boolean(nodesById[a.id]) && a.id !== node.id,
    );
    // Attach up to 2 primary on-canvas anchors per logical block
    for (const anchor of onCanvasAnchors.slice(0, 2)) {
      const targetNode = nodesById[anchor.id];
      if (!targetNode) continue;
      const pairKey = `${node.id}-->${targetNode.id}`;
      if (seenTetherPairs.has(pairKey)) continue;
      seenTetherPairs.add(pairKey);

      const geom = buildAnchorTetherGeometry(
        node,
        targetNode,
        nodes,
        orientation,
        anchorTethers.length,
        corridorBottomY,
        corridorRightX,
      );
      anchorTethers.push({
        id: `anchor-tether::${pairKey}`,
        fromEntityId: node.id,
        toAnchorId: targetNode.id,
        anchorLabel: anchor.entity.shortLabel || anchor.entity.name,
        anchorEntity: anchor.entity,
        points: geom.points,
        svgPath: geom.svgPath,
        labelPoint: geom.labelPoint,
      });
    }
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  const includeRect = (r: Rect2D) => {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  };
  const includePt = (p: IsoPoint) => {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  };

  for (const lane of lanes) includeRect(lane.rect);
  for (const node of nodes) includeRect(node.rect);
  for (const edge of edges) {
    for (const pt of edge.points) includePt(pt);
  }

  const pad = isHorizontal ? 34 : 22;
  minX = (Number.isFinite(minX) ? minX : 0) - pad;
  minY = (Number.isFinite(minY) ? minY : 0) - pad;
  maxX =
    (Number.isFinite(maxX) ? maxX : 400) +
    pad +
    (!isHorizontal && anchorTethers.length > 0 ? 52 : 0);
  maxY =
    (Number.isFinite(maxY) ? maxY : 300) +
    pad +
    (isHorizontal && anchorTethers.length > 0 ? 48 : 0);

  return {
    flowId: flow.id,
    orientation,
    analysis,
    lanes,
    nodes,
    nodesById,
    edges,
    edgesById,
    anchorTethers,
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
