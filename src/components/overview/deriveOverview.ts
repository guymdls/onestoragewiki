import type {
  BusLink,
  Entity,
  Flow,
  InterconnectMedium,
  PlaneId,
  SpecOverlay,
} from '../../schema/atlas';

export interface DomainCard {
  entity: Entity;
  childCount: number;
  descendantCount: number;
  flowCount: number;
  planes: PlaneId[];
}

export interface SpecSummary {
  /** Most frequently used spelling of this spec name. */
  name: string;
  /** Number of overlay citations across entities, buses and flow steps. */
  citations: number;
  /** Other spellings merged into this entry. */
  aliases: string[];
}

export interface StarterFlow {
  flow: Flow;
  stepCount: number;
  domainIds: string[];
  branchCount: number;
}

export interface InterconnectSummary {
  /** Most frequent display name for this interconnect type. */
  interconnectType: string;
  /** True when derived from explicit `bus.interconnectType` metadata. */
  hasExplicitType: boolean;
  /** Physical interconnect medium token when available. */
  medium?: InterconnectMedium;
  /** Representative bandwidth specification when available. */
  bandwidth?: string;
  /** Representative lanes or bus-width specification when available. */
  lanesOrWidth?: string;
  /** Dominant semantic plane among links of this type. */
  primaryPlane: PlaneId;
  /** Distinct semantic planes touched by links of this type. */
  planes: PlaneId[];
  /** Number of links in the loaded dataset sharing this interconnect type. */
  busCount: number;
  /** Representative bus link id to open in the Bus Inspector on click. */
  representativeBusId: string;
  /** Endpoints of the representative bus link. */
  sampleEndpoints: {
    fromId: string;
    toId: string;
  };
}

export interface OverviewData {
  domains: DomainCard[];
  interconnects: InterconnectSummary[];
  specs: SpecSummary[];
  starters: StarterFlow[];
  totals: {
    entities: number;
    buses: number;
    flows: number;
    steps: number;
    citations: number;
  };
}

/** Walk parentId links to the top-level ancestor (cycle-safe). */
function makeRootResolver(entityById: Map<string, Entity>) {
  const cache = new Map<string, string | null>();
  return (id: string): string | null => {
    if (cache.has(id)) return cache.get(id) ?? null;
    const visited = new Set<string>();
    let current = entityById.get(id);
    let root: string | null = null;
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      if (current.parentId === null) {
        root = current.id;
        break;
      }
      current = entityById.get(current.parentId);
    }
    cache.set(id, root);
    return root;
  };
}

/**
 * Generic spec-name normalization so trivial spelling variants
 * ("Revision 2.4" vs "Rev 2.4", punctuation, case) collapse together.
 */
export function normalizeSpecName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\brevision\b/g, 'rev')
    .replace(/\bversion\b/g, 'v')
    .replace(/\bspecification\b/g, 'spec')
    .replace(/\bv\s+(?=\d)/g, 'v')
    .replace(/[^a-z0-9.]+/g, ' ')
    .trim();
}

function normalizeInterconnectKey(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, ' ').trim();
}

function collectOverlays(entities: Entity[], buses: BusLink[], flows: Flow[]): SpecOverlay[] {
  const all: SpecOverlay[] = [];
  for (const e of entities) all.push(...e.specOverlays);
  for (const b of buses) all.push(...b.specOverlays);
  for (const f of flows) for (const s of f.steps) all.push(...s.specOverlays);
  return all;
}

export function deriveOverview(
  entities: Entity[],
  buses: BusLink[],
  flows: Flow[],
  starterCount = 4,
): OverviewData {
  const entityById = new Map(entities.map((e) => [e.id, e]));
  const rootOf = makeRootResolver(entityById);

  // ---- Domains (top-level entities) ----
  const directChildren = new Map<string, number>();
  const descendants = new Map<string, number>();
  for (const e of entities) {
    if (e.parentId) directChildren.set(e.parentId, (directChildren.get(e.parentId) ?? 0) + 1);
    if (e.parentId !== null) {
      const root = rootOf(e.id);
      if (root) descendants.set(root, (descendants.get(root) ?? 0) + 1);
    }
  }

  // Flow → set of root domains its steps touch.
  const flowDomains = new Map<string, string[]>();
  const domainFlowCount = new Map<string, number>();
  for (const f of flows) {
    const roots = new Set<string>();
    for (const s of f.steps) {
      for (const id of [s.focusEntityId, ...s.activeEntityIds]) {
        const r = rootOf(id);
        if (r) roots.add(r);
      }
    }
    const list = Array.from(roots);
    flowDomains.set(f.id, list);
    for (const r of list) domainFlowCount.set(r, (domainFlowCount.get(r) ?? 0) + 1);
  }

  // Planes used inside each domain (entity tags + buses touching it).
  const domainPlanes = new Map<string, Set<PlaneId>>();
  const addPlane = (root: string | null, p: PlaneId) => {
    if (!root) return;
    const set = domainPlanes.get(root) ?? new Set<PlaneId>();
    set.add(p);
    domainPlanes.set(root, set);
  };
  for (const e of entities) for (const p of e.planeTags) addPlane(rootOf(e.id), p);
  for (const b of buses) {
    addPlane(rootOf(b.fromEntityId), b.plane);
    addPlane(rootOf(b.toEntityId), b.plane);
  }

  const domains: DomainCard[] = entities
    .filter((e) => e.parentId === null)
    .map((entity) => ({
      entity,
      childCount: directChildren.get(entity.id) ?? 0,
      descendantCount: descendants.get(entity.id) ?? 0,
      flowCount: domainFlowCount.get(entity.id) ?? 0,
      planes: Array.from(domainPlanes.get(entity.id) ?? []),
    }));

  // ---- Interconnect Types & Fabrics ----
  const hasExplicitInterconnects = buses.some((b) => Boolean(b.interconnectType?.trim()));
  const interconnectGroups = new Map<
    string,
    {
      spellings: Map<string, number>;
      hasExplicitType: boolean;
      members: BusLink[];
    }
  >();

  for (const bus of buses) {
    const explicit = bus.interconnectType?.trim();
    if (hasExplicitInterconnects && !explicit) continue;
    const rawName = explicit || bus.protocolLayers[0]?.trim() || bus.label.trim();
    if (!rawName) continue;

    const key = normalizeInterconnectKey(rawName);
    const existing = interconnectGroups.get(key) ?? {
      spellings: new Map<string, number>(),
      hasExplicitType: Boolean(explicit),
      members: [],
    };
    existing.spellings.set(rawName, (existing.spellings.get(rawName) ?? 0) + 1);
    existing.hasExplicitType = existing.hasExplicitType || Boolean(explicit);
    existing.members.push(bus);
    interconnectGroups.set(key, existing);
  }

  const interconnects: InterconnectSummary[] = Array.from(interconnectGroups.values())
    .map((group) => {
      const topSpelling =
        Array.from(group.spellings.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
        group.members[0].label;

      const planeCounts = new Map<PlaneId, number>();
      for (const m of group.members) {
        planeCounts.set(m.plane, (planeCounts.get(m.plane) ?? 0) + 1);
      }
      const sortedPlanes = Array.from(planeCounts.entries()).sort((a, b) => b[1] - a[1]);
      const primaryPlane = sortedPlanes[0]?.[0] ?? group.members[0].plane;
      const planes = sortedPlanes.map(([p]) => p);

      const scoreBusRichness = (b: BusLink): number => {
        const crossDomain = rootOf(b.fromEntityId) !== rootOf(b.toEntityId) ? 1 : 0;
        return (
          (b.bandwidth ? 4 : 0) +
          (b.lanesOrWidth ? 4 : 0) +
          (b.medium ? 3 : 0) +
          (b.specOverlays.length > 0 ? 2 : 0) +
          crossDomain
        );
      };

      const rankedMembers = [...group.members].sort(
        (a, b) => scoreBusRichness(b) - scoreBusRichness(a),
      );
      const representative = rankedMembers[0];

      const medium =
        representative.medium ?? group.members.find((m) => Boolean(m.medium))?.medium;
      const bandwidth =
        representative.bandwidth ?? group.members.find((m) => Boolean(m.bandwidth))?.bandwidth;
      const lanesOrWidth =
        representative.lanesOrWidth ??
        group.members.find((m) => Boolean(m.lanesOrWidth))?.lanesOrWidth;

      return {
        interconnectType: topSpelling,
        hasExplicitType: group.hasExplicitType,
        medium,
        bandwidth,
        lanesOrWidth,
        primaryPlane,
        planes,
        busCount: group.members.length,
        representativeBusId: representative.id,
        sampleEndpoints: {
          fromId: representative.fromEntityId,
          toId: representative.toEntityId,
        },
      };
    })
    .sort(
      (a, b) =>
        b.busCount - a.busCount ||
        Number(Boolean(b.bandwidth || b.lanesOrWidth)) -
          Number(Boolean(a.bandwidth || a.lanesOrWidth)) ||
        a.interconnectType.localeCompare(b.interconnectType),
    );

  // ---- Specs covered ----
  const overlays = collectOverlays(entities, buses, flows);
  const specGroups = new Map<string, Map<string, number>>();
  for (const o of overlays) {
    const raw = o.specName.trim();
    if (!raw) continue;
    const key = normalizeSpecName(raw);
    const variants = specGroups.get(key) ?? new Map<string, number>();
    variants.set(raw, (variants.get(raw) ?? 0) + 1);
    specGroups.set(key, variants);
  }
  const specs: SpecSummary[] = Array.from(specGroups.values())
    .map((variants) => {
      const sorted = Array.from(variants.entries()).sort((a, b) => b[1] - a[1]);
      return {
        name: sorted[0][0],
        citations: sorted.reduce((sum, [, n]) => sum + n, 0),
        aliases: sorted.slice(1).map(([n]) => n),
      };
    })
    .sort((a, b) => b.citations - a.citations || a.name.localeCompare(b.name));

  // ---- Starter flows: richest flows, one per distinct domain first ----
  const candidates: StarterFlow[] = flows
    .filter((f) => f.steps.length > 0)
    .map((flow) => ({
      flow,
      stepCount: flow.steps.length,
      domainIds: flowDomains.get(flow.id) ?? [],
      branchCount: flow.steps.reduce((n, s) => n + s.branches.length, 0),
    }))
    .sort(
      (a, b) =>
        b.stepCount - a.stepCount ||
        b.domainIds.length - a.domainIds.length ||
        b.branchCount - a.branchCount ||
        a.flow.title.localeCompare(b.flow.title),
    );

  const starters: StarterFlow[] = [];
  const usedDomainKeys = new Set<string>();
  for (const c of candidates) {
    if (starters.length >= starterCount) break;
    const key = c.flow.domain || c.domainIds[0] || c.flow.id;
    if (usedDomainKeys.has(key)) continue;
    usedDomainKeys.add(key);
    starters.push(c);
  }
  // Top up if there were fewer distinct domains than slots.
  for (const c of candidates) {
    if (starters.length >= starterCount) break;
    if (!starters.includes(c)) starters.push(c);
  }

  return {
    domains,
    interconnects,
    specs,
    starters,
    totals: {
      entities: entities.length,
      buses: buses.length,
      flows: flows.length,
      steps: flows.reduce((n, f) => n + f.steps.length, 0),
      citations: overlays.length,
    },
  };
}
