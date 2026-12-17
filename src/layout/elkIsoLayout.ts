import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkExtendedEdge, ElkNode, ElkPoint } from 'elkjs/lib/elk-api';
import {
  extrudeLeftFace,
  extrudeRightFace,
  extrudeTopFace,
  pointsToSvgPath,
  toIso,
  type IsoPoint,
  type Rect2D,
} from '../components/iso/isoMath';
import type { BusLink, Entity, PlaneId } from '../schema/atlas';

/**
 * Layout modes:
 *  - `overview`: progressive-disclosure map. Only top-level entities (relative to
 *    the zoom root) are laid out as zone mats; their direct children are packed
 *    inside as compact tiles. Links are aggregated between the top-level zones so
 *    the overview stays readable regardless of dataset size.
 *  - `detailed`: hierarchical ELK layout with nested zones and block-level links
 *    (aggregated per visible node pair).
 *  - `auto`: overview at the root, detailed when drilled into a subtree.
 */
export type IsoLayoutMode = 'auto' | 'overview' | 'detailed';

export interface ComputeIsoLayoutInput {
  entities: Entity[];
  buses: BusLink[];
  zoomEntityId: string | null;
  activePlanes: PlaneId[];
  maxDepth?: number;
  mode?: IsoLayoutMode;
  /** Extra ELK options merged into the root graph (advanced tuning). */
  elkOptions?: Record<string, string>;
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
  sourceVisibleId: string;
  targetVisibleId: string;
  /** Every visible node (and visible ancestor) touched by at least one folded bus. */
  endpointNodeIds: string[];
  points2D: IsoPoint[];
  pointsIso: IsoPoint[];
  svgPath: string;
  labelAnchorIso: IsoPoint;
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
  mode: 'overview' | 'detailed';
  zones: IsoLayoutNode[];
  blocks: IsoLayoutNode[];
  nodesById: Record<string, IsoLayoutNode>;
  edges: IsoLayoutEdge[];
  /** bus id -> drawn edge id (only for buses that are drawn). */
  busToEdgeId: Record<string, string>;
  descendantToVisibleMap: Record<string, string>;
  bounds: IsoLayoutBounds;
}

const BLOCK_WIDTH = 160;
const BLOCK_HEIGHT = 88;
const BLOCK_EXTRUDE_DEPTH = 22;
const COLLAPSED_ZONE_WIDTH = 186;
const COLLAPSED_ZONE_HEIGHT = 104;
const EDGE_ELEVATION_Z = 8;

// Overview tiles (direct children packed inside top-level zone mats)
const OVERVIEW_TILE_WIDTH = 138;
const OVERVIEW_TILE_HEIGHT = 76;
const OVERVIEW_TILE_GAP = 16;
const OVERVIEW_ZONE_PAD_TOP = 64;
const OVERVIEW_ZONE_PAD_SIDE = 18;
const OVERVIEW_EMPTY_ZONE_WIDTH = 192;
const OVERVIEW_EMPTY_ZONE_HEIGHT = 104;

const ZONE_PADDING_BY_DEPTH = (depth: number): string => {
  const top = depth === 1 ? 56 : 48;
  const side = depth === 1 ? 36 : 28;
  return `[top=${top},left=${side},bottom=${side},right=${side}]`;
};

const BASE_ELK_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
  'elk.spacing.nodeNode': '54',
  'elk.spacing.edgeNode': '34',
  'elk.spacing.edgeEdge': '22',
  'elk.layered.spacing.nodeNodeBetweenLayers': '76',
  'elk.layered.spacing.edgeNodeBetweenLayers': '36',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '22',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
  'elk.contentAlignment': 'H_CENTER V_CENTER',
};

const OVERVIEW_ELK_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.spacing.nodeNode': '48',
  'elk.spacing.edgeNode': '28',
  'elk.spacing.edgeEdge': '18',
  'elk.layered.spacing.nodeNodeBetweenLayers': '66',
  'elk.layered.spacing.edgeNodeBetweenLayers': '28',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '18',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
  'elk.layered.mergeEdges': 'true',
  'elk.padding': '[top=20,left=20,bottom=20,right=20]',
};

/**
 * Overview candidates: each is tried and the most compact isometric footprint
 * wins. Keeps the overview readable for any dataset shape (wide, deep, sparse).
 */
const OVERVIEW_CANDIDATES: Array<Record<string, string>> = [
  {
    'elk.layered.layering.strategy': 'COFFMAN_GRAHAM',
    'elk.layered.layering.coffmanGraham.layerBound': '4',
  },
  {
    'elk.layered.layering.strategy': 'COFFMAN_GRAHAM',
    'elk.layered.layering.coffmanGraham.layerBound': '3',
  },
  {},
  {
    'elk.direction': 'RIGHT',
    'elk.layered.wrapping.strategy': 'MULTI_EDGE',
    'elk.aspectRatio': '1.0',
  },
];

/** Preferred on-screen aspect (width / height) used to score overview candidates. */
const OVERVIEW_TARGET_ASPECT = 1.38;

function isoFootprintScore(graph: ElkNode): number {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const child of graph.children ?? []) {
    const x = child.x ?? 0;
    const y = child.y ?? 0;
    const w = child.width ?? 0;
    const h = child.height ?? 0;
    for (const [cx, cy] of [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]) {
      const p = toIso(cx, cy, 0);
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
  }
  if (!Number.isFinite(minX)) return Number.POSITIVE_INFINITY;
  return Math.max((maxX - minX) / OVERVIEW_TARGET_ASPECT, maxY - minY);
}

const PLANE_ORDER: PlaneId[] = [
  'in-band-data',
  'control-admin',
  'oob-management',
  'security-crypto',
  'mutation-fault',
];

const elkInstance = new ELK();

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

function chooseEffectiveMaxDepth(
  rootIds: string[],
  childrenByParent: Map<string | null, Entity[]>,
  zoomEntityId: string | null,
  explicitMaxDepth?: number,
): number {
  if (explicitMaxDepth !== undefined && explicitMaxDepth >= 1) {
    return explicitMaxDepth;
  }

  // Count how many nodes appear at each depth threshold so views stay legible.
  const countAtDepth = (limit: number): number => {
    let total = 0;
    const queue: Array<{ id: string; depth: number }> = rootIds.map((id) => ({
      id,
      depth: 1,
    }));
    while (queue.length > 0) {
      const current = queue.shift()!;
      total += 1;
      if (current.depth < limit) {
        for (const child of childrenByParent.get(current.id) ?? []) {
          queue.push({ id: child.id, depth: current.depth + 1 });
        }
      }
    }
    return total;
  };

  if (zoomEntityId === null) {
    return countAtDepth(3) <= 26 ? 3 : 2;
  }

  if (countAtDepth(4) <= 18) return 4;
  if (countAtDepth(3) <= 30) return 3;
  return 2;
}

function overviewGrid(count: number): { cols: number; rows: number } {
  if (count <= 0) return { cols: 0, rows: 0 };
  const cols = count <= 2 ? count : Math.ceil(Math.sqrt(count));
  return { cols, rows: Math.ceil(count / cols) };
}

function planeRank(plane: PlaneId): number {
  const idx = PLANE_ORDER.indexOf(plane);
  return idx === -1 ? PLANE_ORDER.length : idx;
}

interface LabelBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function makeLabelBox(center: IsoPoint, labelText: string, compactBadge = false): LabelBox {
  const halfW = compactBadge ? 34 : Math.min(96, Math.max(40, labelText.length * 3.4 + 14));
  const halfH = compactBadge ? 22 : 12;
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

function samplePolyline(points: IsoPoint[], t: number): { point: IsoPoint; normal: IsoPoint } {
  if (points.length === 0) {
    return { point: { x: 0, y: 0 }, normal: { x: 0, y: -1 } };
  }
  if (points.length === 1) {
    return { point: points[0], normal: { x: 0, y: -1 } };
  }

  const segLengths: number[] = [];
  let totalLength = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    totalLength += len;
  }

  if (totalLength < 1e-3) {
    return { point: points[0], normal: { x: 0, y: -1 } };
  }

  const targetDist = totalLength * Math.max(0, Math.min(1, t));
  let walked = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i];
    if (walked + len >= targetDist || i === segLengths.length - 1) {
      const localT = len > 1e-3 ? (targetDist - walked) / len : 0.5;
      const p0 = points[i];
      const p1 = points[i + 1];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const normLen = len > 1e-3 ? len : 1;
      return {
        point: {
          x: p0.x + dx * localT,
          y: p0.y + dy * localT,
        },
        normal: {
          x: -dy / normLen,
          y: dx / normLen,
        },
      };
    }
    walked += len;
  }

  return { point: points[0], normal: { x: 0, y: -1 } };
}

function chooseCollisionAvoidedLabelAnchor(
  pointsIso: IsoPoint[],
  labelText: string,
  placedBoxes: LabelBox[],
  blockBoxes: LabelBox[],
  compactBadge = false,
): IsoPoint {
  const tCandidates = compactBadge
    ? [0.5, 0.35, 0.65, 0.22, 0.78, 0.14, 0.86]
    : [0.5, 0.36, 0.64, 0.24, 0.76];
  const offsetSteps = compactBadge ? [0, -16, 16, -34, 34] : [0, -22, 22, -44, 44, -66, 66];

  let bestAnchor = samplePolyline(pointsIso, 0.5).point;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let ti = 0; ti < tCandidates.length; ti++) {
    const { point, normal } = samplePolyline(pointsIso, tCandidates[ti]);
    for (let oi = 0; oi < offsetSteps.length; oi++) {
      const offset = offsetSteps[oi];
      const candidate: IsoPoint = {
        x: point.x + normal.x * offset * 0.55,
        y: point.y + (normal.y * offset * 0.55) + offset * 0.6,
      };
      const box = makeLabelBox(candidate, labelText, compactBadge);

      let penalty = ti * 8 + Math.abs(offset) * 0.45;
      for (const placed of placedBoxes) {
        const overlap = boxOverlapArea(box, placed);
        if (overlap > 0) {
          penalty += 5000 + overlap * 4;
        }
      }
      for (const blockBox of blockBoxes) {
        const overlap = boxOverlapArea(box, blockBox);
        if (overlap > 0) {
          penalty += 450 + overlap * 0.8;
        }
      }

      if (penalty < bestScore) {
        bestScore = penalty;
        bestAnchor = candidate;
      }
      if (penalty === 0) {
        placedBoxes.push(box);
        return candidate;
      }
    }
  }

  placedBoxes.push(makeLabelBox(bestAnchor, labelText, compactBadge));
  return bestAnchor;
}

interface VisibleMeta {
  entity: Entity;
  depth: number;
  hasVisibleChildren: boolean;
  isCollapsed: boolean;
  visibleParentId: string | null;
  kind: 'zone' | 'block';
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

  const mode: 'overview' | 'detailed' =
    requestedMode === 'auto'
      ? zoomEntityId === null
        ? 'overview'
        : 'detailed'
      : requestedMode;

  const visibleMeta = new Map<string, VisibleMeta>();
  const overviewTileSlots = new Map<string, { parentId: string; col: number; row: number }>();
  let elkChildren: ElkNode[];

  if (mode === 'overview') {
    elkChildren = topLevelEntities.map((entity) => {
      const kids = childrenByParent.get(entity.id) ?? [];
      if (kids.length === 0) {
        visibleMeta.set(entity.id, {
          entity,
          depth: 1,
          hasVisibleChildren: false,
          isCollapsed: false,
          visibleParentId: null,
          kind: 'block',
        });
        return { id: entity.id, width: OVERVIEW_TILE_WIDTH, height: OVERVIEW_TILE_HEIGHT };
      }

      visibleMeta.set(entity.id, {
        entity,
        depth: 1,
        hasVisibleChildren: true,
        isCollapsed: false,
        visibleParentId: null,
        kind: 'zone',
      });

      const { cols, rows } = overviewGrid(kids.length);
      kids.forEach((kid, index) => {
        visibleMeta.set(kid.id, {
          entity: kid,
          depth: 2,
          hasVisibleChildren: false,
          isCollapsed: (totalDescendantCountMap.get(kid.id) ?? 0) > 0,
          visibleParentId: entity.id,
          kind: 'block',
        });
        overviewTileSlots.set(kid.id, {
          parentId: entity.id,
          col: index % cols,
          row: Math.floor(index / cols),
        });
      });

      const width = Math.max(
        OVERVIEW_EMPTY_ZONE_WIDTH,
        OVERVIEW_ZONE_PAD_SIDE * 2 + cols * OVERVIEW_TILE_WIDTH + (cols - 1) * OVERVIEW_TILE_GAP,
      );
      const height = Math.max(
        OVERVIEW_EMPTY_ZONE_HEIGHT,
        OVERVIEW_ZONE_PAD_TOP +
          OVERVIEW_ZONE_PAD_SIDE +
          rows * OVERVIEW_TILE_HEIGHT +
          (rows - 1) * OVERVIEW_TILE_GAP,
      );
      return { id: entity.id, width, height };
    });
  } else {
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
        kind: totalDescendants > 0 ? 'zone' : 'block',
      });

      if (expandChildren) {
        return {
          id: entity.id,
          layoutOptions: {
            ...BASE_ELK_OPTIONS,
            'elk.padding': ZONE_PADDING_BY_DEPTH(depth),
          },
          children: directChildren.map((child) => buildElkNode(child, depth + 1, entity.id)),
        };
      }

      const isCollapsedZone = totalDescendants > 0;
      return {
        id: entity.id,
        width: isCollapsedZone ? COLLAPSED_ZONE_WIDTH : BLOCK_WIDTH,
        height: isCollapsedZone ? COLLAPSED_ZONE_HEIGHT : BLOCK_HEIGHT,
      };
    };

    elkChildren = topLevelEntities.map((entity) => buildElkNode(entity, 1, null));
  }

  // Map every entity in the zoomed subtree to its deepest visible node.
  const descendantToVisibleMap: Record<string, string> = {};
  for (const entity of entities) {
    let cursor: string | null = entity.id;
    const guard = new Set<string>();
    while (cursor !== null && !guard.has(cursor)) {
      guard.add(cursor);
      if (visibleMeta.has(cursor)) {
        descendantToVisibleMap[entity.id] = cursor;
        break;
      }
      if (zoomEntityId !== null && cursor === zoomEntityId) {
        break;
      }
      cursor = entityById.get(cursor)?.parentId ?? null;
    }
  }

  // Edges are routed between "routing nodes": top-level zones in overview mode,
  // the deepest visible node in detailed mode.
  const routingNodeOf = (visibleId: string): string => {
    if (mode === 'detailed') return visibleId;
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

  const activePlaneSet = new Set<PlaneId>(activePlanes);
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

    const members = [...group.members].sort((m1, m2) => {
      const d1 = m1.bus.plane === dominantPlane ? 0 : 1;
      const d2 = m2.bus.plane === dominantPlane ? 0 : 1;
      return (
        d1 - d2 ||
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

  const elkEdges: ElkExtendedEdge[] = prepared.map((p) => ({
    id: p.elkId,
    sources: [p.source],
    targets: [p.target],
  }));

  const rootGraph: ElkNode =
    mode === 'overview'
      ? {
          id: '__iso_root__',
          layoutOptions: { ...OVERVIEW_ELK_OPTIONS, ...elkOptions },
          children: elkChildren,
          edges: elkEdges,
        }
      : {
          id: '__iso_root__',
          layoutOptions: {
            ...BASE_ELK_OPTIONS,
            'elk.padding': '[top=24,left=24,bottom=24,right=24]',
            ...elkOptions,
          },
          children: elkChildren,
          edges: elkEdges,
        };

  let laidOut: ElkNode;
  if (mode === 'overview' && !elkOptions) {
    let best: ElkNode | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const candidate of OVERVIEW_CANDIDATES) {
      try {
        const graph: ElkNode = {
          ...rootGraph,
          layoutOptions: { ...rootGraph.layoutOptions, ...candidate },
          children: elkChildren.map((c) => ({ ...c })),
          edges: elkEdges.map((e) => ({ ...e })),
        };
        const result = await elkInstance.layout(graph);
        const score = isoFootprintScore(result);
        if (score < bestScore - 1) {
          best = result;
          bestScore = score;
        }
      } catch {
        // try the next candidate
      }
    }
    laidOut = best ?? (await elkInstance.layout(rootGraph));
  } else {
    laidOut = await elkInstance.layout(rootGraph);
  }

  // Accumulate absolute 2D positions for every ELK node (relative to parent).
  const absPosById = new Map<string, { x: number; y: number; width: number; height: number }>();
  absPosById.set(rootGraph.id, {
    x: 0,
    y: 0,
    width: laidOut.width ?? 0,
    height: laidOut.height ?? 0,
  });

  const collectedLaidOutEdges: Array<ElkExtendedEdge & { container?: string }> = [
    ...((laidOut.edges ?? []) as Array<ElkExtendedEdge & { container?: string }>),
  ];

  const zones: IsoLayoutNode[] = [];
  const blocks: IsoLayoutNode[] = [];
  const nodesById: Record<string, IsoLayoutNode> = {};

  const addLayoutNode = (meta: VisibleMeta, rect: Rect2D): void => {
    const totalDescendantCount = totalDescendantCountMap.get(meta.entity.id) ?? 0;
    const kind = meta.kind;
    const zDepth = kind === 'block' ? BLOCK_EXTRUDE_DEPTH : 0;

    const isoTopFace = extrudeTopFace(rect, zDepth);
    const isoLeftFace = kind === 'block' ? extrudeLeftFace(rect, zDepth) : [];
    const isoRightFace = kind === 'block' ? extrudeRightFace(rect, zDepth) : [];
    const centerIso = toIso(rect.x + rect.width * 0.5, rect.y + rect.height * 0.5, zDepth);
    // Anchor along the top-left edge of the isometric diamond for zone title pills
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

  const collectNode = (node: ElkNode, parentAbsX: number, parentAbsY: number): void => {
    const absX = parentAbsX + (node.x ?? 0);
    const absY = parentAbsY + (node.y ?? 0);
    const width = node.width ?? BLOCK_WIDTH;
    const height = node.height ?? BLOCK_HEIGHT;

    absPosById.set(node.id, { x: absX, y: absY, width, height });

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
      addLayoutNode(meta, { x: absX, y: absY, width, height });
    }

    for (const child of node.children ?? []) {
      collectNode(child, absX, absY);
    }
  };

  for (const child of laidOut.children ?? []) {
    collectNode(child, 0, 0);
  }

  // Overview tiles are packed deterministically inside their parent zone mat.
  if (mode === 'overview') {
    for (const [tileId, slot] of overviewTileSlots) {
      const parentPos = absPosById.get(slot.parentId);
      const meta = visibleMeta.get(tileId);
      if (!parentPos || !meta) continue;
      const kidsCount = (childrenByParent.get(slot.parentId) ?? []).length;
      const { cols } = overviewGrid(kidsCount);
      const gridWidth = cols * OVERVIEW_TILE_WIDTH + (cols - 1) * OVERVIEW_TILE_GAP;
      const offsetX = Math.max(0, (parentPos.width - gridWidth) * 0.5);
      addLayoutNode(meta, {
        x: parentPos.x + offsetX + slot.col * (OVERVIEW_TILE_WIDTH + OVERVIEW_TILE_GAP),
        y:
          parentPos.y +
          OVERVIEW_ZONE_PAD_TOP +
          slot.row * (OVERVIEW_TILE_HEIGHT + OVERVIEW_TILE_GAP),
        width: OVERVIEW_TILE_WIDTH,
        height: OVERVIEW_TILE_HEIGHT,
      });
    }
  }

  // Sort zones outer-to-inner (depth ascending), then painter order
  zones.sort((a, b) => a.depth - b.depth || a.painterOrder - b.painterOrder);
  // Sort blocks back-to-front in isometric space
  blocks.sort((a, b) => a.painterOrder - b.painterOrder);

  // Build bounding boxes of blocks AND zone header pills so edge badges/labels never collide with them
  const blockBoxes: LabelBox[] = blocks.map((b) => ({
    minX: b.centerIso.x - 68,
    minY: b.centerIso.y - 38,
    maxX: b.centerIso.x + 68,
    maxY: b.centerIso.y + 42,
  }));
  const placedLabelBoxes: LabelBox[] = zones.map((z) => {
    const anchor = toIso(z.rect.x + Math.min(z.rect.width * 0.32, 74), z.rect.y, 0);
    const pillScale = mode === 'overview' ? 1.9 : 1.3;
    const rawLen = Math.min(22, (z.entity.shortLabel || z.entity.name).length);
    const estW = (rawLen * 5.75 + 70) * pillScale;
    const estH = 24 * pillScale;
    const liftY = 6 * pillScale + (pillScale > 1.45 ? 10 * (pillScale - 1.45) : 0);
    const cy = anchor.y - liftY;
    return {
      minX: anchor.x - estW * 0.5 - 8,
      minY: cy - estH * 0.5 - 6,
      maxX: anchor.x + estW * 0.5 + 8,
      maxY: cy + estH * 0.5 + 6,
    };
  });

  const preparedById = new Map(prepared.map((p) => [p.elkId, p]));
  const edges: IsoLayoutEdge[] = [];
  const busToEdgeId: Record<string, string> = {};

  // Place aggregated ×N badges first so they get prime collision-free spots along their traces
  const orderedLaidOutEdges = [...collectedLaidOutEdges].sort((a, b) => {
    const ca = preparedById.get(a.id)?.buses.length ?? 0;
    const cb = preparedById.get(b.id)?.buses.length ?? 0;
    return cb - ca;
  });

  for (const elkEdge of orderedLaidOutEdges) {
    const info = preparedById.get(elkEdge.id);
    if (!info) continue;

    const containerId = elkEdge.container ?? rootGraph.id;
    const containerOffset = absPosById.get(containerId) ?? { x: 0, y: 0 };

    const raw2DPoints: ElkPoint[] = [];
    const sections = elkEdge.sections ?? [];
    if (sections.length > 0) {
      for (const sec of sections) {
        raw2DPoints.push(sec.startPoint);
        if (sec.bendPoints) {
          raw2DPoints.push(...sec.bendPoints);
        }
        raw2DPoints.push(sec.endPoint);
      }
    } else {
      // Fallback straight connection between node centers if ELK omitted sections
      const src = nodesById[info.source];
      const tgt = nodesById[info.target];
      if (src && tgt) {
        raw2DPoints.push(
          { x: src.rect.x + src.rect.width * 0.5 - containerOffset.x, y: src.rect.y + src.rect.height * 0.5 - containerOffset.y },
          { x: tgt.rect.x + tgt.rect.width * 0.5 - containerOffset.x, y: tgt.rect.y + tgt.rect.height * 0.5 - containerOffset.y },
        );
      }
    }

    const points2D: IsoPoint[] = raw2DPoints.map((pt) => ({
      x: pt.x + containerOffset.x,
      y: pt.y + containerOffset.y,
    }));

    // Deduplicate consecutive identical points
    const deduped2D: IsoPoint[] = [];
    for (const pt of points2D) {
      const prev = deduped2D[deduped2D.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.25) {
        deduped2D.push(pt);
      }
    }

    const representative = info.buses[0];
    const count = info.buses.length;
    const pointsIso = deduped2D.map((pt) => toIso(pt.x, pt.y, EDGE_ELEVATION_Z));
    const svgPath = pointsToSvgPath(pointsIso, false);
    const labelAnchorIso = chooseCollisionAvoidedLabelAnchor(
      pointsIso,
      count > 1 ? `×${count}` : representative.label,
      placedLabelBoxes,
      blockBoxes,
      mode === 'overview' && count > 1,
    );

    const edgeId = count > 1 ? `agg:${info.source}->${info.target}` : representative.id;
    for (const b of info.buses) busToEdgeId[b.id] = edgeId;

    edges.push({
      id: edgeId,
      bus: representative,
      buses: info.buses,
      busIds: info.buses.map((b) => b.id),
      count,
      dominantPlane: info.dominantPlane,
      planeCounts: info.planeCounts,
      bidirectional: info.bidirectional,
      sourceVisibleId: info.source,
      targetVisibleId: info.target,
      endpointNodeIds: info.endpointNodeIds,
      points2D: deduped2D,
      pointsIso,
      svgPath,
      labelAnchorIso,
    });
  }

  // Compute global isometric scene bounds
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
    if (node.kind === 'zone') {
      const topEdgeMid = toIso(
        node.rect.x + Math.min(node.rect.width * 0.36, 86),
        node.rect.y,
        0,
      );
      includePoint({ x: topEdgeMid.x - 125, y: topEdgeMid.y - 44 });
      includePoint({ x: topEdgeMid.x + 125, y: topEdgeMid.y + 10 });
    }
  }
  for (const edge of edges) {
    for (const pt of edge.pointsIso) includePoint(pt);
  }

  if (!Number.isFinite(minX)) {
    minX = -200;
    minY = -200;
    maxX = 200;
    maxY = 200;
  }

  const padding = mode === 'overview' ? 40 : 64;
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
