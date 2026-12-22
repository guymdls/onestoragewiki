import type {
  ArchitecturalLayerKind,
  AtlasDataset,
  BusLink,
  Entity,
  Flow,
  FlowStep,
} from '../schema/atlas';

export type AtlasGraphInput = Pick<AtlasDataset, 'entities' | 'buses'>;
export type AtlasGraphSource = AtlasGraphIndex | AtlasGraphInput;

export interface AtlasGraphIndex {
  readonly __isAtlasGraphIndex: true;
  entities: Entity[];
  buses: BusLink[];
  entityById: Map<string, Entity>;
  busById: Map<string, BusLink>;
  childrenByParent: Map<string | null, Entity[]>;
  /** Inclusive ancestor chain from root (index 0) down to entityId (last element). */
  ancestorIdsByEntity: Map<string, string[]>;
  /** Set of all strict descendants of entityId. */
  descendantIdsByEntity: Map<string, Set<string>>;
  /** Root ancestor entity ID (parentId === null) for each entity. */
  rootEntityIdByEntity: Map<string, string>;
  /** 1-based hierarchy level (L1 = root, L2 = child, L3 = grandchild, ...). */
  levelByEntity: Map<string, number>;
  /** Direct buses incident to each entity. */
  busesByEntity: Map<string, { incoming: BusLink[]; outgoing: BusLink[] }>;
}

export type EntityPlaneBadge =
  | 'SW'
  | 'VIRT'
  | 'HW'
  | 'MEM'
  | 'FABRIC'
  | 'PROTO'
  | 'LOGICAL'
  | 'SPEC';

export interface LocationSegment {
  id: string;
  name: string;
  shortLabel: string;
  level: number;
  category: string;
  layerKind?: ArchitecturalLayerKind;
  elevationTier?: 0 | 1 | 2;
  zoneColor: string;
}

export interface PhysicalAnchorInfo {
  id: string;
  entity: Entity;
  locationPath: LocationSegment[];
  breadcrumb: string;
  inheritedFromEntityId?: string;
}

export interface EntityLocationInfo {
  entityId: string;
  entity: Entity;
  level: number;
  rootEntityId: string;
  rootEntity: Entity;
  /** Full ancestor chain from root down to this entity (inclusive). */
  locationPath: LocationSegment[];
  ancestorIds: string[];
  /** Ancestor chain excluding this entity itself (empty for root domains). */
  parentPath: LocationSegment[];
  /** Short breadcrumb including self, e.g. "NVMe Storage Hierarchy › Endurance Group › FDP". */
  breadcrumb: string;
  /** Short breadcrumb of ancestors only, e.g. "NVMe Storage Hierarchy › Endurance Group". */
  parentBreadcrumb: string;
  /** Full entity names joined with " › ". */
  fullBreadcrumb: string;
  planeBadge: EntityPlaneBadge;
  planeLabel: string;
  /** Direct physicalAnchorIds declared on this entity (filtered to existing IDs). */
  physicalAnchorIds: string[];
  /** Resolved direct physical anchors. */
  physicalAnchors: PhysicalAnchorInfo[];
  /** Direct anchors if declared on this entity, otherwise inherited from nearest ancestor with anchors. */
  effectivePhysicalAnchors: PhysicalAnchorInfo[];
  directChildIds: string[];
  siblingIds: string[];
}

export interface EntityConnectionItem {
  bus: BusLink;
  direction: 'outbound' | 'inbound';
  localEntityId: string;
  localEntity: Entity;
  remoteEntityId: string;
  remoteEntity: Entity;
  remoteLocation: EntityLocationInfo;
}

export interface EntityConnectionGroup {
  remoteRootEntityId: string;
  remoteRootEntity: Entity;
  items: EntityConnectionItem[];
}

export interface EntityConnectionsSummary {
  entityId: string;
  incoming: EntityConnectionItem[];
  outgoing: EntityConnectionItem[];
  all: EntityConnectionItem[];
  byRemoteRootDomain: EntityConnectionGroup[];
}

export interface FlowVariantOptions {
  triggerPath?: string | null;
  paramValues?: Record<string, string | boolean>;
}

export interface ResolvedFlowVariant {
  id: string;
  triggerPath: string | null;
  paramValues: Record<string, string | boolean>;
  stepIds: string[];
  steps: FlowStep[];
}

export interface HopGraphNeighbor {
  linkId: string;
  neighborId: string;
  direction: 'out' | 'in';
}

export interface HopGraph {
  nodeIds: string[];
  edges: BusLink[];
  adjacency: Record<string, HopGraphNeighbor[]>;
}

export interface HopConnectedComponent {
  index: number;
  linkIds: string[];
  entityIds: string[];
  rootEntityIds: string[];
}

export interface HopEdge {
  hopIndex: number;
  linkId: string;
  bus: BusLink;
  fromEntityId: string;
  toEntityId: string;
  reversed: boolean;
  componentIndex: number;
  sharesEndpointWithPrev: boolean;
  sharedEndpointId: string | null;
}

export interface MissingConnectionPair {
  fromEntityId: string;
  toEntityId: string;
  reason: 'disconnected-component' | 'orphan-entity' | 'no-active-links';
  suggestedBusIds: string[];
}

export type FlowPathRuleId = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6';

export interface FlowPathRuleIssue {
  rule: FlowPathRuleId;
  severity: 'error' | 'warn';
  message: string;
  entityIds?: string[];
  linkIds?: string[];
}

export interface StepNarrativeInitiatorCheck {
  requiresHostInitiator: boolean;
  requiresBmcInitiator: boolean;
  hostMatch?: string;
  bmcMatch?: string;
  hasActiveHostInitiator: boolean;
  hasLinkedHostInitiator: boolean;
  hasActiveBmcInitiator: boolean;
  hasLinkedBmcInitiator: boolean;
}

export interface SpannedRootDomain {
  rootEntityId: string;
  rootEntity: Entity;
  entityIds: string[];
  firstHopIndex: number;
}

export interface StepPathAnalysis {
  flowId: string;
  stepId: string;
  stepTitle: string;
  focusEntityId: string;
  activeEntityIds: string[];
  activeLinkIds: string[];
  danglingLinkIds: string[];
  hopGraph: HopGraph;
  components: HopConnectedComponent[];
  isConnected: boolean;
  orderedHops: HopEdge[];
  rawLinksFormOrderedWalk: boolean;
  initiatorEntityId: string | null;
  initiatorEntity: Entity | null;
  initiatorRole: 'host' | 'bmc' | 'device' | 'other' | null;
  /** Endpoints of activeLinkIds plus all of their ancestors and descendants. */
  touchedEntityIds: Set<string>;
  /** Entities in activeEntityIds or focusEntityId that are not touched by activeLinkIds. */
  orphanActiveEntityIds: string[];
  missingConnectionPairs: MissingConnectionPair[];
  entityLocations: Record<string, EntityLocationInfo>;
  spannedRootDomains: SpannedRootDomain[];
  initiatorCheck: StepNarrativeInitiatorCheck;
  issues: FlowPathRuleIssue[];
  errors: FlowPathRuleIssue[];
  warnings: FlowPathRuleIssue[];
  ok: boolean;
}

export interface FlowSwimlane {
  key: string;
  rootEntityId: string;
  label: string;
  shortLabel: string;
  zoneColor: string;
  layerKind?: ArchitecturalLayerKind;
  elevationTier?: 0 | 1 | 2;
  rank: number;
  entityIds: string[];
  firstStepIndex: number;
}

export interface FlowPathAnalysis {
  flowId: string;
  triggerPath: string | null;
  paramValues: Record<string, string | boolean>;
  steps: FlowStep[];
  stepAnalyses: StepPathAnalysis[];
  unionEntityIds: string[];
  unionLinkIds: string[];
  entityLocations: Record<string, EntityLocationInfo>;
  swimlanes: FlowSwimlane[];
  errors: Array<{ stepId: string; issue: FlowPathRuleIssue }>;
  warnings: Array<{ stepId: string; issue: FlowPathRuleIssue }>;
  ok: boolean;
}

export interface FlowVariantsValidationReport {
  flowId: string;
  flowTitle: string;
  variants: ResolvedFlowVariant[];
  stepAnalysesByStepId: Map<string, StepPathAnalysis>;
  errors: Array<{ stepId: string; variantIds: string[]; issue: FlowPathRuleIssue }>;
  warnings: Array<{ stepId: string; variantIds: string[]; issue: FlowPathRuleIssue }>;
  ok: boolean;
}

// ---------------------------------------------------------------------------
// Generic (zero-hardcoded-ID) classifiers derived solely from schema metadata
// ---------------------------------------------------------------------------

const HOST_INITIATOR_CATEGORIES = new Set([
  'software-layer',
  'software-tier',
  'kernel-driver',
  'kernel-subsystem',
  'kernel-tier',
  'guest-driver',
  'guest-kernel',
  'virtual-machine',
  'hypervisor',
  'vmm-process',
  'virtio-backend',
  'container-runtime',
  'container-isolation',
  'bare-metal-tenant',
  'processor-unit',
  'accelerator-core',
  'accelerator-complex',
  'dma-engine',
]);

const BMC_INITIATOR_CATEGORIES = new Set(['management-controller']);

const MEMORY_CATEGORIES = new Set([
  'memory-hardware',
  'memory-controller',
  'memory-region',
  'cache-hierarchy',
  'sram-buffer',
  'translation-cache',
  'translation-table',
  'mapping-table',
  'queue-structure',
  'register-space',
  'telemetry-buffer',
  'telemetry-table',
  'management-buffer',
  'management-store',
]);

const SOFTWARE_CATEGORIES = new Set([
  'software-layer',
  'software-tier',
  'kernel-driver',
  'kernel-subsystem',
  'kernel-tier',
  'firmware-engine',
  'background-engine',
  'firmware-unit',
]);

const VIRTUALIZATION_CATEGORIES = new Set([
  'virtualization-tier',
  'virtualization-hardware',
  'virtualization-fabric',
  'virtual-machine',
  'guest-kernel',
  'guest-driver',
  'hypervisor',
  'vmm-process',
  'virtio-backend',
  'container-runtime',
  'container-isolation',
  'resource-controller',
  'bare-metal-tenant',
  'gpu-tenancy',
  'gpu-partition',
]);

const FABRIC_CATEGORIES = new Set([
  'fabric-root',
  'fabric-switch',
  'phy-retimer',
  'phy-layer',
  'phy-controller',
  'physical-connector',
  'endpoint-interface',
  'interconnect-root',
  'interconnect-bridge',
  'interconnect-port',
  'interconnect-unit',
  'interconnect-tsv',
  'soc-interconnect',
  'sideband-hub',
]);

function isAtlasGraphIndex(source: AtlasGraphSource): source is AtlasGraphIndex {
  return (source as AtlasGraphIndex).__isAtlasGraphIndex === true;
}

export function ensureAtlasGraphIndex(source: AtlasGraphSource): AtlasGraphIndex {
  return isAtlasGraphIndex(source) ? source : buildAtlasGraphIndex(source);
}

export function buildAtlasGraphIndex(dataset: AtlasGraphInput): AtlasGraphIndex {
  const entityById = new Map<string, Entity>();
  const childrenByParent = new Map<string | null, Entity[]>();

  for (const entity of dataset.entities) {
    entityById.set(entity.id, entity);
    const list = childrenByParent.get(entity.parentId) ?? [];
    list.push(entity);
    childrenByParent.set(entity.parentId, list);
  }

  const ancestorIdsByEntity = new Map<string, string[]>();
  const rootEntityIdByEntity = new Map<string, string>();
  const levelByEntity = new Map<string, number>();

  for (const entity of dataset.entities) {
    const chain: string[] = [];
    const seen = new Set<string>();
    let cur: string | null = entity.id;
    while (cur !== null && !seen.has(cur)) {
      const node = entityById.get(cur);
      if (!node) break;
      seen.add(cur);
      chain.unshift(cur);
      cur = node.parentId;
    }
    ancestorIdsByEntity.set(entity.id, chain);
    rootEntityIdByEntity.set(entity.id, chain[0] ?? entity.id);
    levelByEntity.set(entity.id, Math.max(1, chain.length));
  }

  const descendantIdsByEntity = new Map<string, Set<string>>();
  for (const entity of dataset.entities) {
    descendantIdsByEntity.set(entity.id, new Set<string>());
  }
  for (const entity of dataset.entities) {
    const ancestors = ancestorIdsByEntity.get(entity.id) ?? [];
    for (let i = 0; i < ancestors.length - 1; i++) {
      descendantIdsByEntity.get(ancestors[i])?.add(entity.id);
    }
  }

  const busById = new Map<string, BusLink>();
  const busesByEntity = new Map<string, { incoming: BusLink[]; outgoing: BusLink[] }>();
  for (const entity of dataset.entities) {
    busesByEntity.set(entity.id, { incoming: [], outgoing: [] });
  }
  for (const bus of dataset.buses) {
    busById.set(bus.id, bus);
    const fromEntry = busesByEntity.get(bus.fromEntityId);
    if (fromEntry) fromEntry.outgoing.push(bus);
    const toEntry = busesByEntity.get(bus.toEntityId);
    if (toEntry) toEntry.incoming.push(bus);
  }

  return {
    __isAtlasGraphIndex: true,
    entities: dataset.entities,
    buses: dataset.buses,
    entityById,
    busById,
    childrenByParent,
    ancestorIdsByEntity,
    descendantIdsByEntity,
    rootEntityIdByEntity,
    levelByEntity,
    busesByEntity,
  };
}

// ---------------------------------------------------------------------------
// Lineage, plane classification, location path, and physical anchors
// ---------------------------------------------------------------------------

export function isAncestorOf(
  source: AtlasGraphSource,
  possibleAncestorId: string,
  entityId: string,
): boolean {
  if (possibleAncestorId === entityId) return false;
  const idx = ensureAtlasGraphIndex(source);
  return idx.descendantIdsByEntity.get(possibleAncestorId)?.has(entityId) ?? false;
}

export function isSameOrLineage(
  source: AtlasGraphSource,
  aId: string,
  bId: string,
): boolean {
  if (aId === bId) return true;
  const idx = ensureAtlasGraphIndex(source);
  return (
    (idx.descendantIdsByEntity.get(aId)?.has(bId) ?? false) ||
    (idx.descendantIdsByEntity.get(bId)?.has(aId) ?? false)
  );
}

export function classifyEntityPlane(
  entity: Pick<Entity, 'category' | 'layerKind' | 'elevationTier'>,
  rootEntity?: Pick<Entity, 'category' | 'layerKind' | 'elevationTier'> | null,
): { badge: EntityPlaneBadge; label: string } {
  const cat = entity.category.toLowerCase();
  const effectiveLayerKind = entity.layerKind ?? rootEntity?.layerKind;

  if (VIRTUALIZATION_CATEGORIES.has(cat)) {
    return { badge: 'VIRT', label: 'Virtualization' };
  }
  if (effectiveLayerKind === 'software-plane' || SOFTWARE_CATEGORIES.has(cat)) {
    return { badge: 'SW', label: 'Software' };
  }
  if (MEMORY_CATEGORIES.has(cat)) {
    return { badge: 'MEM', label: 'Memory / State' };
  }
  if (effectiveLayerKind === 'compliance-plane') {
    return { badge: 'SPEC', label: 'Compliance / Spec' };
  }
  if (effectiveLayerKind === 'logical-plane') {
    return { badge: 'LOGICAL', label: 'Logical' };
  }
  if (effectiveLayerKind === 'protocol-plane') {
    return { badge: 'PROTO', label: 'Protocol' };
  }
  if (effectiveLayerKind === 'physical-interconnect' || FABRIC_CATEGORIES.has(cat)) {
    return { badge: 'FABRIC', label: 'Interconnect' };
  }
  return { badge: 'HW', label: 'Physical HW' };
}

function buildLocationSegments(
  idx: AtlasGraphIndex,
  entityId: string,
): LocationSegment[] {
  const ancestorIds = idx.ancestorIdsByEntity.get(entityId) ?? [];
  const segments: LocationSegment[] = [];
  for (let i = 0; i < ancestorIds.length; i++) {
    const ent = idx.entityById.get(ancestorIds[i]);
    if (!ent) continue;
    segments.push({
      id: ent.id,
      name: ent.name,
      shortLabel: ent.shortLabel,
      level: i + 1,
      category: ent.category,
      layerKind: ent.layerKind,
      elevationTier: ent.elevationTier,
      zoneColor: ent.zoneColor,
    });
  }
  return segments;
}

function resolveAnchorsList(
  idx: AtlasGraphIndex,
  anchorIds: string[],
  inheritedFromEntityId?: string,
): PhysicalAnchorInfo[] {
  const out: PhysicalAnchorInfo[] = [];
  const seen = new Set<string>();
  for (const anchorId of anchorIds) {
    if (seen.has(anchorId)) continue;
    const anchor = idx.entityById.get(anchorId);
    if (!anchor) continue;
    seen.add(anchorId);
    const loc = buildLocationSegments(idx, anchor.id);
    out.push({
      id: anchor.id,
      entity: anchor,
      locationPath: loc,
      breadcrumb: loc.map((s) => s.shortLabel).join(' › '),
      ...(inheritedFromEntityId ? { inheritedFromEntityId } : {}),
    });
  }
  return out;
}

export function getEntityLocation(
  source: AtlasGraphSource,
  entityId: string,
): EntityLocationInfo | null {
  const idx = ensureAtlasGraphIndex(source);
  const entity = idx.entityById.get(entityId);
  if (!entity) return null;

  const ancestorIds = idx.ancestorIdsByEntity.get(entityId) ?? [entityId];
  const rootEntityId = ancestorIds[0] ?? entityId;
  const rootEntity = idx.entityById.get(rootEntityId) ?? entity;
  const locationPath = buildLocationSegments(idx, entityId);
  const parentPath = locationPath.slice(0, -1);

  const directAnchorIds = (entity.physicalAnchorIds ?? []).filter((id) =>
    idx.entityById.has(id),
  );
  const physicalAnchors = resolveAnchorsList(idx, directAnchorIds);

  let effectivePhysicalAnchors = physicalAnchors;
  if (effectivePhysicalAnchors.length === 0) {
    for (let i = ancestorIds.length - 2; i >= 0; i--) {
      const anc = idx.entityById.get(ancestorIds[i]);
      if (anc?.physicalAnchorIds && anc.physicalAnchorIds.length > 0) {
        effectivePhysicalAnchors = resolveAnchorsList(
          idx,
          anc.physicalAnchorIds,
          anc.id,
        );
        if (effectivePhysicalAnchors.length > 0) break;
      }
    }
  }

  const { badge, label } = classifyEntityPlane(entity, rootEntity);
  const directChildren = idx.childrenByParent.get(entityId) ?? [];
  const siblings = (idx.childrenByParent.get(entity.parentId) ?? []).filter(
    (e) => e.id !== entityId,
  );

  return {
    entityId,
    entity,
    level: locationPath.length,
    rootEntityId,
    rootEntity,
    locationPath,
    ancestorIds,
    parentPath,
    breadcrumb: locationPath.map((s) => s.shortLabel).join(' › '),
    parentBreadcrumb: parentPath.map((s) => s.shortLabel).join(' › '),
    fullBreadcrumb: locationPath.map((s) => s.name).join(' › '),
    planeBadge: badge,
    planeLabel: label,
    physicalAnchorIds: directAnchorIds,
    physicalAnchors,
    effectivePhysicalAnchors,
    directChildIds: directChildren.map((c) => c.id),
    siblingIds: siblings.map((s) => s.id),
  };
}

export function getEntityConnections(
  source: AtlasGraphSource,
  entityId: string,
  options?: { includeDescendants?: boolean },
): EntityConnectionsSummary {
  const idx = ensureAtlasGraphIndex(source);
  const includeDescendants = options?.includeDescendants ?? true;

  const scopeIds = new Set<string>([entityId]);
  if (includeDescendants) {
    for (const d of idx.descendantIdsByEntity.get(entityId) ?? []) {
      scopeIds.add(d);
    }
  }

  const incoming: EntityConnectionItem[] = [];
  const outgoing: EntityConnectionItem[] = [];
  const seenBusIds = new Set<string>();

  for (const localId of scopeIds) {
    const incident = idx.busesByEntity.get(localId);
    if (!incident) continue;

    for (const bus of incident.outgoing) {
      if (scopeIds.has(bus.toEntityId)) continue;
      if (seenBusIds.has(`out:${bus.id}`)) continue;
      const localEntity = idx.entityById.get(bus.fromEntityId);
      const remoteEntity = idx.entityById.get(bus.toEntityId);
      const remoteLocation = getEntityLocation(idx, bus.toEntityId);
      if (!localEntity || !remoteEntity || !remoteLocation) continue;
      seenBusIds.add(`out:${bus.id}`);
      outgoing.push({
        bus,
        direction: 'outbound',
        localEntityId: bus.fromEntityId,
        localEntity,
        remoteEntityId: bus.toEntityId,
        remoteEntity,
        remoteLocation,
      });
    }

    for (const bus of incident.incoming) {
      if (scopeIds.has(bus.fromEntityId)) continue;
      if (seenBusIds.has(`in:${bus.id}`)) continue;
      const localEntity = idx.entityById.get(bus.toEntityId);
      const remoteEntity = idx.entityById.get(bus.fromEntityId);
      const remoteLocation = getEntityLocation(idx, bus.fromEntityId);
      if (!localEntity || !remoteEntity || !remoteLocation) continue;
      seenBusIds.add(`in:${bus.id}`);
      incoming.push({
        bus,
        direction: 'inbound',
        localEntityId: bus.toEntityId,
        localEntity,
        remoteEntityId: bus.fromEntityId,
        remoteEntity,
        remoteLocation,
      });
    }
  }

  const all = [...outgoing, ...incoming];
  const groupMap = new Map<string, EntityConnectionGroup>();
  for (const item of all) {
    const rootId = item.remoteLocation.rootEntityId;
    let group = groupMap.get(rootId);
    if (!group) {
      group = {
        remoteRootEntityId: rootId,
        remoteRootEntity: item.remoteLocation.rootEntity,
        items: [],
      };
      groupMap.set(rootId, group);
    }
    group.items.push(item);
  }

  const byRemoteRootDomain = Array.from(groupMap.values()).sort(
    (a, b) =>
      (a.remoteRootEntity.layoutTier ?? 99) -
        (b.remoteRootEntity.layoutTier ?? 99) ||
      a.remoteRootEntity.name.localeCompare(b.remoteRootEntity.name),
  );

  return {
    entityId,
    incoming,
    outgoing,
    all,
    byRemoteRootDomain,
  };
}

// ---------------------------------------------------------------------------
// Flow variant / branch resolution
// ---------------------------------------------------------------------------

export function getDefaultFlowParams(
  flow: Flow,
): Record<string, string | boolean> {
  const defaults: Record<string, string | boolean> = {};
  for (const param of flow.parameters) {
    defaults[param.id] = param.defaultValue;
  }
  return defaults;
}

export function isStepVisibleForVariant(
  step: FlowStep,
  flow: Flow,
  options?: FlowVariantOptions,
): boolean {
  const triggerPath = options?.triggerPath ?? null;
  const paramValues = options?.paramValues;

  if (
    triggerPath &&
    step.whenTriggerPaths &&
    step.whenTriggerPaths.length > 0 &&
    !step.whenTriggerPaths.includes(triggerPath)
  ) {
    return false;
  }

  if (step.whenParams) {
    for (const [key, expected] of Object.entries(step.whenParams)) {
      const provided =
        paramValues && key in paramValues ? paramValues[key] : undefined;
      const fallback = flow.parameters.find((p) => p.id === key)?.defaultValue;
      const effective = provided !== undefined ? provided : fallback;
      if (effective !== undefined && effective !== expected) {
        return false;
      }
    }
  }

  return true;
}

export function resolveFlowVariantSteps(
  flow: Flow,
  options?: FlowVariantOptions,
): FlowStep[] {
  const visible = flow.steps.filter((s) =>
    isStepVisibleForVariant(s, flow, options),
  );
  return visible.length > 0 ? visible : [...flow.steps];
}

export function enumerateFlowVariants(flow: Flow): ResolvedFlowVariant[] {
  const triggerCandidates: Array<string | null> =
    flow.triggerPaths.length > 0 ? [...flow.triggerPaths] : [null];

  // Identify parameters that actually gate steps (via whenParams) to avoid combinatorial blowup
  const gatingParamIds = new Set<string>();
  for (const step of flow.steps) {
    if (!step.whenParams) continue;
    for (const key of Object.keys(step.whenParams)) {
      gatingParamIds.add(key);
    }
  }

  const defaults = getDefaultFlowParams(flow);
  const gatingParams = flow.parameters.filter((p) => gatingParamIds.has(p.id));

  let paramCombos: Array<Record<string, string | boolean>> = [{ ...defaults }];
  for (const param of gatingParams) {
    const values: Array<string | boolean> =
      param.type === 'boolean'
        ? [true, false]
        : param.options && param.options.length > 0
          ? param.options.map((o) => o.value)
          : [param.defaultValue];

    const next: Array<Record<string, string | boolean>> = [];
    for (const combo of paramCombos) {
      for (const val of values) {
        next.push({ ...combo, [param.id]: val });
      }
    }
    paramCombos = next;
  }

  const variants: ResolvedFlowVariant[] = [];
  const seenSignatures = new Set<string>();

  for (const triggerPath of triggerCandidates) {
    for (const paramValues of paramCombos) {
      const steps = resolveFlowVariantSteps(flow, { triggerPath, paramValues });
      const stepIds = steps.map((s) => s.id);
      const sig = `${triggerPath ?? '*'}::${stepIds.join(',')}`;
      if (seenSignatures.has(sig)) continue;
      seenSignatures.add(sig);

      const paramTag = gatingParams
        .map((p) => `${p.id}=${String(paramValues[p.id])}`)
        .join('&');
      const id = [triggerPath ?? 'default', paramTag].filter(Boolean).join('|');
      variants.push({
        id,
        triggerPath,
        paramValues,
        stepIds,
        steps,
      });
    }
  }

  // Ensure any step only reachable via explicit branch jump (or unreferenced) is covered
  const coveredStepIds = new Set<string>();
  for (const v of variants) {
    for (const sid of v.stepIds) coveredStepIds.add(sid);
  }
  const uncoveredSteps = flow.steps.filter((s) => !coveredStepIds.has(s.id));
  if (uncoveredSteps.length > 0) {
    variants.push({
      id: 'branch-only-steps',
      triggerPath: null,
      paramValues: defaults,
      stepIds: uncoveredSteps.map((s) => s.id),
      steps: uncoveredSteps,
    });
  }

  return variants;
}

// ---------------------------------------------------------------------------
// Shortest path search in full dataset bus graph (undirected)
// ---------------------------------------------------------------------------

export function findShortestBusPath(
  source: AtlasGraphSource,
  fromEntityId: string,
  toEntityId: string,
  maxDepth = 8,
): string[] | null {
  if (fromEntityId === toEntityId) return [];
  const idx = ensureAtlasGraphIndex(source);
  if (!idx.entityById.has(fromEntityId) || !idx.entityById.has(toEntityId)) {
    return null;
  }

  const visited = new Set<string>([fromEntityId]);
  const queue: Array<{ nodeId: string; path: string[] }> = [
    { nodeId: fromEntityId, path: [] },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.path.length >= maxDepth) continue;
    const incident = idx.busesByEntity.get(cur.nodeId);
    if (!incident) continue;

    const neighbors: Array<{ nextId: string; busId: string }> = [
      ...incident.outgoing.map((b) => ({ nextId: b.toEntityId, busId: b.id })),
      ...incident.incoming.map((b) => ({ nextId: b.fromEntityId, busId: b.id })),
    ];

    for (const { nextId, busId } of neighbors) {
      if (nextId === toEntityId) {
        return [...cur.path, busId];
      }
      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push({ nodeId: nextId, path: [...cur.path, busId] });
      }
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Initiator detection (domain-agnostic via category + root metadata)
// ---------------------------------------------------------------------------

export function isHostInitiatorEntity(
  source: AtlasGraphSource,
  entityId: string,
): boolean {
  const idx = ensureAtlasGraphIndex(source);
  const entity = idx.entityById.get(entityId);
  if (!entity) return false;
  if (entity.layerKind === 'software-plane') return true;
  const rootId = idx.rootEntityIdByEntity.get(entityId) ?? entityId;
  const root = idx.entityById.get(rootId);
  return root?.category === 'system-root' && HOST_INITIATOR_CATEGORIES.has(entity.category);
}

export function isBmcInitiatorEntity(
  source: AtlasGraphSource,
  entityId: string,
): boolean {
  const idx = ensureAtlasGraphIndex(source);
  const entity = idx.entityById.get(entityId);
  return entity ? BMC_INITIATOR_CATEGORIES.has(entity.category) : false;
}

function classifyInitiatorRole(
  idx: AtlasGraphIndex,
  entityId: string | null,
): 'host' | 'bmc' | 'device' | 'other' | null {
  if (!entityId) return null;
  if (isBmcInitiatorEntity(idx, entityId)) return 'bmc';
  if (isHostInitiatorEntity(idx, entityId)) return 'host';
  const rootId = idx.rootEntityIdByEntity.get(entityId) ?? entityId;
  const root = idx.entityById.get(rootId);
  if (root?.category === 'system-root') return 'host';
  if (root) return 'device';
  return 'other';
}

const HOST_SUBJECT_PATTERN = String.raw`(?:host(?:\s+(?:nvme|admin|software|os|kernel|cpu|xpu|storage|system))?(?:\s+driver)?|nvme(?:\.ko)?\s+driver|guest(?:\s+nvme)?(?:\s+vf)?\s+driver|hypervisor|vmm|spdk(?:\s+poll\s+mode\s+driver)?|user-?space(?:\s+app(?:lication)?)?|application)`;

const STRONG_INITIATE_VERBS = String.raw`(?:issues?|submits?|enqueues?|sends?|rings?|polls?|verifies?|inspects?|executes?|triggers?|initiates?|configures?|enables?|disables?|programs?|allocates?|requests?|invokes?|creates?|attaches?|detaches?|deletes?|sets?|gets?|queries?|retrieves?|constructs?|commits?|formats?|sanitizes?|locks?|unlocks?|binds?|maps?|unmaps?|registers?|clears?|re-?arms?|flushes?|resets?|assigns?|transfers?|updates?|downloads?|provisions?|establishes?|authenticates?|starts?)`;

// Match "host writes <target>" / "host reads <target>" only when used as a verb,
// excluding noun compounds like "host write data", "host writes do not stall", or "a host read targets".
const RW_VERB_FOLLOW_EXCLUDE = String.raw`(?:data|payload|buffer|stream|command|request|i\/o|io|traffic|burst|workload|rate|latency|amplification|path|count|arrives?|stalls?|are|were|is|was|can|may|will|should|do|does|did|not|never|from\s+host|into\s+dram|through|preempt|vs\b|\/)`;

const HOST_STRONG_ACTION_RE = new RegExp(
  `\\b${HOST_SUBJECT_PATTERN}\\s+${STRONG_INITIATE_VERBS}\\b`,
  'i',
);

// Matches plural/3rd-person "Host reads ..." / "Host writes ..." (verb form, not noun compound)
const HOST_RW_VERB_RE = new RegExp(
  `\\b${HOST_SUBJECT_PATTERN}\\s+(?:writes|reads)\\s+(?!${RW_VERB_FOLLOW_EXCLUDE}\\b)`,
  'i',
);

const BMC_ACTION_RE = new RegExp(
  `\\b(?:bmc|baseboard\\s+management\\s+controller)\\s+(?:${STRONG_INITIATE_VERBS}|tunnels?|discovers?|injects?|(?:writes?|reads?)\\s+(?!${RW_VERB_FOLLOW_EXCLUDE}\\b))\\b`,
  'i',
);

export function detectNarrativeInitiatorRequirements(
  step: Pick<FlowStep, 'title' | 'explanation'>,
): {
  requiresHostInitiator: boolean;
  requiresBmcInitiator: boolean;
  hostMatch?: string;
  bmcMatch?: string;
} {
  const text = `${step.title}. ${step.explanation}`;
  const hostStrong = text.match(HOST_STRONG_ACTION_RE);
  const hostRw = hostStrong ? null : text.match(HOST_RW_VERB_RE);
  const hostMatch = (hostStrong ?? hostRw)?.[0]?.trim();

  const bmcM = text.match(BMC_ACTION_RE);
  const bmcMatch = bmcM?.[0]?.trim();

  return {
    requiresHostInitiator: Boolean(hostMatch),
    requiresBmcInitiator: Boolean(bmcMatch),
    ...(hostMatch ? { hostMatch } : {}),
    ...(bmcMatch ? { bmcMatch } : {}),
  };
}

// ---------------------------------------------------------------------------
// Hop graph, connected components, and ordered walk
// ---------------------------------------------------------------------------

function sharedEndpoints(a: BusLink, b: BusLink): string[] {
  const out: string[] = [];
  if (a.toEntityId === b.fromEntityId) out.push(a.toEntityId);
  if (a.fromEntityId === b.fromEntityId && !out.includes(a.fromEntityId)) {
    out.push(a.fromEntityId);
  }
  if (a.toEntityId === b.toEntityId && !out.includes(a.toEntityId)) {
    out.push(a.toEntityId);
  }
  if (a.fromEntityId === b.toEntityId && !out.includes(a.fromEntityId)) {
    out.push(a.fromEntityId);
  }
  return out;
}

function orientRawWalk(
  edges: BusLink[],
  componentIndexByLinkId: Map<string, number>,
): HopEdge[] {
  const hops: HopEdge[] = [];
  for (let i = 0; i < edges.length; i++) {
    const bus = edges[i];
    const compIdx = componentIndexByLinkId.get(bus.id) ?? 0;

    if (i === 0) {
      let reversed = false;
      if (edges.length > 1) {
        const next = edges[1];
        // Reverse hop 0 only when it is a head-to-tail reverse chain (bus.from === next.to,
        // bus.to is not shared with next, and it's not a fan-out where bus.from === next.from).
        const nextHasFrom =
          next.fromEntityId === bus.fromEntityId ||
          next.toEntityId === bus.fromEntityId;
        const nextHasTo =
          next.fromEntityId === bus.toEntityId ||
          next.toEntityId === bus.toEntityId;
        if (nextHasFrom && !nextHasTo && next.toEntityId === bus.fromEntityId) {
          reversed = true;
        }
      }
      hops.push({
        hopIndex: 0,
        linkId: bus.id,
        bus,
        fromEntityId: reversed ? bus.toEntityId : bus.fromEntityId,
        toEntityId: reversed ? bus.fromEntityId : bus.toEntityId,
        reversed,
        componentIndex: compIdx,
        sharesEndpointWithPrev: false,
        sharedEndpointId: null,
      });
      continue;
    }

    const prev = hops[i - 1];
    let fromEntityId = bus.fromEntityId;
    let toEntityId = bus.toEntityId;
    let reversed = false;
    let sharedEndpointId: string | null = null;

    if (bus.fromEntityId === prev.toEntityId) {
      sharedEndpointId = prev.toEntityId;
    } else if (bus.toEntityId === prev.toEntityId) {
      fromEntityId = bus.toEntityId;
      toEntityId = bus.fromEntityId;
      reversed = true;
      sharedEndpointId = prev.toEntityId;
    } else if (bus.fromEntityId === prev.fromEntityId) {
      sharedEndpointId = prev.fromEntityId;
    } else if (bus.toEntityId === prev.fromEntityId) {
      fromEntityId = bus.toEntityId;
      toEntityId = bus.fromEntityId;
      reversed = true;
      sharedEndpointId = prev.fromEntityId;
    }

    hops.push({
      hopIndex: i,
      linkId: bus.id,
      bus,
      fromEntityId,
      toEntityId,
      reversed,
      componentIndex: compIdx,
      sharesEndpointWithPrev: sharedEndpointId !== null,
      sharedEndpointId,
    });
  }
  return hops;
}

function buildWalkOrderForComponent(
  idx: AtlasGraphIndex,
  compEdges: BusLink[],
  compIndex: number,
  startHopIndex: number,
): HopEdge[] {
  if (compEdges.length === 0) return [];
  if (compEdges.length === 1) {
    const bus = compEdges[0];
    return [
      {
        hopIndex: startHopIndex,
        linkId: bus.id,
        bus,
        fromEntityId: bus.fromEntityId,
        toEntityId: bus.toEntityId,
        reversed: false,
        componentIndex: compIndex,
        sharesEndpointWithPrev: false,
        sharedEndpointId: null,
      },
    ];
  }

  // Compute node degrees inside this component
  const inDeg = new Map<string, number>();
  const outDeg = new Map<string, number>();
  const nodes: string[] = [];
  const nodeSeen = new Set<string>();
  const touchNode = (id: string) => {
    if (!nodeSeen.has(id)) {
      nodeSeen.add(id);
      nodes.push(id);
    }
  };
  for (const e of compEdges) {
    touchNode(e.fromEntityId);
    touchNode(e.toEntityId);
    outDeg.set(e.fromEntityId, (outDeg.get(e.fromEntityId) ?? 0) + 1);
    inDeg.set(e.toEntityId, (inDeg.get(e.toEntityId) ?? 0) + 1);
  }

  // Pick best starting node: initiator > directed source (in=0,out>0) > degree-1 endpoint > first node
  const nodeScore = (id: string): number => {
    const ind = inDeg.get(id) ?? 0;
    const outd = outDeg.get(id) ?? 0;
    let score = 0;
    if (isHostInitiatorEntity(idx, id) || isBmcInitiatorEntity(idx, id)) score += 100;
    if (ind === 0 && outd > 0) score += 40;
    if (ind + outd === 1) score += 20;
    const root = idx.entityById.get(idx.rootEntityIdByEntity.get(id) ?? id);
    score -= (root?.layoutTier ?? 5) * 2;
    return score;
  };

  let startNode = nodes[0];
  let bestScore = -Infinity;
  for (const n of nodes) {
    const sc = nodeScore(n);
    if (sc > bestScore) {
      bestScore = sc;
      startNode = n;
    }
  }

  const used = new Set<number>();
  const result: HopEdge[] = [];
  const stack: string[] = [startNode];

  while (used.size < compEdges.length) {
    if (stack.length === 0) {
      // Pick next endpoint adjacent to any already-visited node if possible
      let nextIdx = -1;
      for (let i = 0; i < compEdges.length; i++) {
        if (!used.has(i)) {
          nextIdx = i;
          break;
        }
      }
      if (nextIdx < 0) break;
      stack.push(compEdges[nextIdx].fromEntityId);
    }

    const cur = stack[stack.length - 1];
    // Prefer unused outgoing edge from cur, then unused incoming edge to cur
    let chosenIdx = -1;
    let reversed = false;
    for (let i = 0; i < compEdges.length; i++) {
      if (used.has(i)) continue;
      if (compEdges[i].fromEntityId === cur) {
        chosenIdx = i;
        reversed = false;
        break;
      }
    }
    if (chosenIdx === -1) {
      for (let i = 0; i < compEdges.length; i++) {
        if (used.has(i)) continue;
        if (compEdges[i].toEntityId === cur) {
          chosenIdx = i;
          reversed = true;
          break;
        }
      }
    }

    if (chosenIdx === -1) {
      stack.pop();
      continue;
    }

    used.add(chosenIdx);
    const bus = compEdges[chosenIdx];
    const fromEntityId = reversed ? bus.toEntityId : bus.fromEntityId;
    const toEntityId = reversed ? bus.fromEntityId : bus.toEntityId;
    const prev = result.length > 0 ? result[result.length - 1] : null;
    const shared = prev
      ? fromEntityId === prev.toEntityId
        ? prev.toEntityId
        : fromEntityId === prev.fromEntityId
          ? prev.fromEntityId
          : toEntityId === prev.toEntityId
            ? prev.toEntityId
            : toEntityId === prev.fromEntityId
              ? prev.fromEntityId
              : null
      : null;

    result.push({
      hopIndex: startHopIndex + result.length,
      linkId: bus.id,
      bus,
      fromEntityId,
      toEntityId,
      reversed,
      componentIndex: compIndex,
      sharesEndpointWithPrev: shared !== null,
      sharedEndpointId: shared,
    });
    stack.push(toEntityId);
  }

  return result;
}

// ---------------------------------------------------------------------------
// Core step analysis + rules R1..R6
// ---------------------------------------------------------------------------

export function analyzeStepPath(
  source: AtlasGraphSource,
  flow: Flow,
  step: FlowStep,
  _options?: FlowVariantOptions,
): StepPathAnalysis {
  const idx = ensureAtlasGraphIndex(source);
  const issues: FlowPathRuleIssue[] = [];

  // 1. Resolve active links -> hop graph
  const danglingLinkIds: string[] = [];
  const edges: BusLink[] = [];
  const seenLinkIds = new Set<string>();
  for (const linkId of step.activeLinkIds) {
    const bus = idx.busById.get(linkId);
    if (!bus) {
      danglingLinkIds.push(linkId);
      issues.push({
        rule: 'R1',
        severity: 'error',
        message: `Active link "${linkId}" does not exist in dataset.buses.`,
        linkIds: [linkId],
      });
      continue;
    }
    if (!seenLinkIds.has(linkId)) {
      seenLinkIds.add(linkId);
      edges.push(bus);
    }
  }

  const nodeIds: string[] = [];
  const nodeSet = new Set<string>();
  const adjacency: Record<string, HopGraphNeighbor[]> = {};
  const addNode = (id: string) => {
    if (!nodeSet.has(id)) {
      nodeSet.add(id);
      nodeIds.push(id);
      adjacency[id] = [];
    }
  };
  for (const bus of edges) {
    addNode(bus.fromEntityId);
    addNode(bus.toEntityId);
    adjacency[bus.fromEntityId].push({
      linkId: bus.id,
      neighborId: bus.toEntityId,
      direction: 'out',
    });
    adjacency[bus.toEntityId].push({
      linkId: bus.id,
      neighborId: bus.fromEntityId,
      direction: 'in',
    });
  }
  const hopGraph: HopGraph = { nodeIds, edges, adjacency };

  // 2. Connected components over hopGraph (exact shared endpoint entities)
  const components: HopConnectedComponent[] = [];
  const visitedEdgeIdx = new Set<number>();
  const componentIndexByLinkId = new Map<string, number>();

  for (let i = 0; i < edges.length; i++) {
    if (visitedEdgeIdx.has(i)) continue;
    const compIdx = components.length;
    const queue = [i];
    visitedEdgeIdx.add(i);
    const compEdgeIndices: number[] = [];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      compEdgeIndices.push(cur);
      const a = edges[cur];
      for (let j = 0; j < edges.length; j++) {
        if (visitedEdgeIdx.has(j)) continue;
        const b = edges[j];
        if (
          a.fromEntityId === b.fromEntityId ||
          a.fromEntityId === b.toEntityId ||
          a.toEntityId === b.fromEntityId ||
          a.toEntityId === b.toEntityId
        ) {
          visitedEdgeIdx.add(j);
          queue.push(j);
        }
      }
    }

    compEdgeIndices.sort((a, b) => a - b);
    const compLinkIds: string[] = [];
    const compEntityIds: string[] = [];
    const compEntitySet = new Set<string>();
    const compRootIds: string[] = [];
    const compRootSet = new Set<string>();

    for (const ei of compEdgeIndices) {
      const b = edges[ei];
      compLinkIds.push(b.id);
      componentIndexByLinkId.set(b.id, compIdx);
      for (const ep of [b.fromEntityId, b.toEntityId]) {
        if (!compEntitySet.has(ep)) {
          compEntitySet.add(ep);
          compEntityIds.push(ep);
        }
        const rootId = idx.rootEntityIdByEntity.get(ep) ?? ep;
        if (!compRootSet.has(rootId)) {
          compRootSet.add(rootId);
          compRootIds.push(rootId);
        }
      }
    }

    components.push({
      index: compIdx,
      linkIds: compLinkIds,
      entityIds: compEntityIds,
      rootEntityIds: compRootIds,
    });
  }

  // 3. Check raw ordered walk (R6) & compute orderedHops
  const rawDiscontinuities: Array<{ prevLinkId: string; nextLinkId: string }> = [];
  for (let i = 0; i < edges.length - 1; i++) {
    if (sharedEndpoints(edges[i], edges[i + 1]).length === 0) {
      rawDiscontinuities.push({
        prevLinkId: edges[i].id,
        nextLinkId: edges[i + 1].id,
      });
    }
  }
  const rawLinksFormOrderedWalk = rawDiscontinuities.length === 0;

  let orderedHops: HopEdge[];
  if (rawLinksFormOrderedWalk) {
    orderedHops = orientRawWalk(edges, componentIndexByLinkId);
  } else {
    orderedHops = [];
    for (const comp of components) {
      const compEdges = comp.linkIds
        .map((id) => idx.busById.get(id)!)
        .filter(Boolean);
      const walked = buildWalkOrderForComponent(
        idx,
        compEdges,
        comp.index,
        orderedHops.length,
      );
      orderedHops.push(...walked);
    }
  }

  // 4. Touched set (active link endpoints + all ancestors + all descendants)
  const touchedEntityIds = new Set<string>();
  for (const ep of nodeIds) {
    touchedEntityIds.add(ep);
    for (const anc of idx.ancestorIdsByEntity.get(ep) ?? []) {
      touchedEntityIds.add(anc);
    }
    for (const desc of idx.descendantIdsByEntity.get(ep) ?? []) {
      touchedEntityIds.add(desc);
    }
  }

  // 5. Required entities & orphan detection
  const requiredEntities: string[] = [];
  const requiredSet = new Set<string>();
  for (const id of [...step.activeEntityIds, step.focusEntityId]) {
    if (!requiredSet.has(id)) {
      requiredSet.add(id);
      requiredEntities.push(id);
    }
  }

  const uniqueActiveCount = new Set(step.activeEntityIds).size;
  const focusCoveredByActive = step.activeEntityIds.some((id) =>
    isSameOrLineage(idx, id, step.focusEntityId),
  );
  const hasMultipleEntities =
    uniqueActiveCount >= 2 ||
    (Boolean(step.focusEntityId) && !focusCoveredByActive);

  let orphanActiveEntityIds: string[];
  if (edges.length > 0) {
    orphanActiveEntityIds = requiredEntities.filter(
      (id) => !touchedEntityIds.has(id),
    );
  } else if (hasMultipleEntities) {
    orphanActiveEntityIds = [...requiredEntities];
  } else {
    orphanActiveEntityIds = [];
  }

  // 6. Missing-connection pairs (for UI amber connectors + actionable diagnostics)
  const missingConnectionPairs: MissingConnectionPair[] = [];

  // 6a. Disconnected link components -> connect each subsequent component to the nearest previous component
  if (components.length > 1) {
    const mergedNodes = new Set<string>(components[0].entityIds);
    for (let c = 1; c < components.length; c++) {
      const comp = components[c];
      let bestPair: {
        fromEntityId: string;
        toEntityId: string;
        suggestedBusIds: string[];
      } | null = null;

      for (const a of mergedNodes) {
        for (const b of comp.entityIds) {
          const path = findShortestBusPath(idx, a, b, 6);
          if (
            path &&
            (!bestPair || path.length < bestPair.suggestedBusIds.length)
          ) {
            bestPair = { fromEntityId: a, toEntityId: b, suggestedBusIds: path };
          }
        }
      }

      if (bestPair) {
        missingConnectionPairs.push({
          ...bestPair,
          reason: 'disconnected-component',
        });
      } else {
        const prevComp = components[c - 1];
        const fromId =
          prevComp.entityIds[prevComp.entityIds.length - 1] ??
          prevComp.entityIds[0];
        const toId = comp.entityIds[0];
        if (fromId && toId) {
          missingConnectionPairs.push({
            fromEntityId: fromId,
            toEntityId: toId,
            reason: 'disconnected-component',
            suggestedBusIds: [],
          });
        }
      }

      for (const id of comp.entityIds) mergedNodes.add(id);
    }
  }

  // 6b. Orphan active entities -> connect to nearest hop node (or pairwise if 0 links)
  if (edges.length > 0 && orphanActiveEntityIds.length > 0) {
    for (const orphanId of orphanActiveEntityIds) {
      let bestPair: {
        fromEntityId: string;
        toEntityId: string;
        suggestedBusIds: string[];
      } | null = null;
      for (const nodeId of nodeIds) {
        const path = findShortestBusPath(idx, nodeId, orphanId, 6);
        if (
          path &&
          (!bestPair || path.length < bestPair.suggestedBusIds.length)
        ) {
          bestPair = {
            fromEntityId: nodeId,
            toEntityId: orphanId,
            suggestedBusIds: path,
          };
        }
      }
      missingConnectionPairs.push({
        fromEntityId:
          bestPair?.fromEntityId ??
          (nodeIds[nodeIds.length - 1] || step.focusEntityId),
        toEntityId: orphanId,
        reason: 'orphan-entity',
        suggestedBusIds: bestPair?.suggestedBusIds ?? [],
      });
    }
  } else if (edges.length === 0 && hasMultipleEntities) {
    for (let i = 0; i < requiredEntities.length - 1; i++) {
      const a = requiredEntities[i];
      const b = requiredEntities[i + 1];
      const path = findShortestBusPath(idx, a, b, 6);
      missingConnectionPairs.push({
        fromEntityId: a,
        toEntityId: b,
        reason: 'no-active-links',
        suggestedBusIds: path ?? [],
      });
    }
  }

  // 7. Rule enforcement R1..R6

  // R1: each active link's endpoints are in activeEntityIds (or ancestor/descendant of one)
  for (const bus of edges) {
    const fromCovered = step.activeEntityIds.some((ae) =>
      isSameOrLineage(idx, ae, bus.fromEntityId),
    );
    const toCovered = step.activeEntityIds.some((ae) =>
      isSameOrLineage(idx, ae, bus.toEntityId),
    );
    if (!fromCovered || !toCovered) {
      const missingEps: string[] = [];
      if (!fromCovered) missingEps.push(bus.fromEntityId);
      if (!toCovered) missingEps.push(bus.toEntityId);
      issues.push({
        rule: 'R1',
        severity: 'error',
        message: `Active link "${bus.id}" (${bus.fromEntityId} -> ${bus.toEntityId}) has endpoint(s) not covered by activeEntityIds: ${missingEps.join(', ')}.`,
        entityIds: missingEps,
        linkIds: [bus.id],
      });
    }
  }

  // R2: active links form ONE connected component
  if (components.length > 1) {
    const compDesc = components
      .map((c) => `[${c.linkIds.join(', ')}]`)
      .join(' | ');
    issues.push({
      rule: 'R2',
      severity: 'error',
      message: `Active links split into ${components.length} disconnected components: ${compDesc}.`,
      linkIds: edges.map((e) => e.id),
    });
  }

  // R3: every activeEntityId and focusEntityId are touched (when links exist)
  if (edges.length > 0 && orphanActiveEntityIds.length > 0) {
    issues.push({
      rule: 'R3',
      severity: 'error',
      message: `Untouched (orphan) active/focus entity(ies) not connected to any active link: ${orphanActiveEntityIds.join(', ')}.`,
      entityIds: orphanActiveEntityIds,
    });
  }

  // R4: a step with >=2 active entities has >=1 link
  if (hasMultipleEntities && edges.length === 0) {
    issues.push({
      rule: 'R4',
      severity: 'error',
      message: `Step has ${requiredEntities.length} active/focus entities (${requiredEntities.join(', ')}) but 0 active links.`,
      entityIds: requiredEntities,
    });
  }

  // R5: narrative host/BMC command initiation must include initiator entity + its hop
  const narrativeReq = detectNarrativeInitiatorRequirements(step);
  const hasActiveHostInitiator = step.activeEntityIds.some((id) =>
    isHostInitiatorEntity(idx, id),
  );
  const hasLinkedHostInitiator = nodeIds.some((id) =>
    isHostInitiatorEntity(idx, id),
  );
  const hasActiveBmcInitiator = step.activeEntityIds.some((id) =>
    isBmcInitiatorEntity(idx, id),
  );
  const hasLinkedBmcInitiator = nodeIds.some((id) =>
    isBmcInitiatorEntity(idx, id),
  );

  const initiatorCheck: StepNarrativeInitiatorCheck = {
    ...narrativeReq,
    hasActiveHostInitiator,
    hasLinkedHostInitiator,
    hasActiveBmcInitiator,
    hasLinkedBmcInitiator,
  };

  if (
    narrativeReq.requiresHostInitiator &&
    (!hasActiveHostInitiator || !hasLinkedHostInitiator)
  ) {
    issues.push({
      rule: 'R5',
      severity: 'error',
      message: `Narrative indicates host/driver command initiation ("${narrativeReq.hostMatch}") but host initiator is ${
        !hasActiveHostInitiator
          ? 'missing from activeEntityIds'
          : 'not connected by any activeLinkId'
      }.`,
    });
  }
  if (
    narrativeReq.requiresBmcInitiator &&
    (!hasActiveBmcInitiator || !hasLinkedBmcInitiator)
  ) {
    issues.push({
      rule: 'R5',
      severity: 'error',
      message: `Narrative indicates BMC command initiation ("${narrativeReq.bmcMatch}") but BMC initiator is ${
        !hasActiveBmcInitiator
          ? 'missing from activeEntityIds'
          : 'not connected by any activeLinkId'
      }.`,
    });
  }

  // R6 (warn-only): consecutive activeLinkIds share an endpoint (ordered walk)
  if (!rawLinksFormOrderedWalk) {
    const breakDesc = rawDiscontinuities
      .map((d) => `${d.prevLinkId} -/- ${d.nextLinkId}`)
      .join('; ');
    issues.push({
      rule: 'R6',
      severity: 'warn',
      message: `activeLinkIds are not in consecutive shared-endpoint walk order (${breakDesc}).`,
      linkIds: rawDiscontinuities.flatMap((d) => [d.prevLinkId, d.nextLinkId]),
    });
  }

  // 8. Initiator, entity locations, and spanned root domains
  const initiatorEntityId =
    orderedHops[0]?.fromEntityId ??
    step.activeEntityIds[0] ??
    step.focusEntityId ??
    null;
  const initiatorEntity = initiatorEntityId
    ? (idx.entityById.get(initiatorEntityId) ?? null)
    : null;
  const initiatorRole = classifyInitiatorRole(idx, initiatorEntityId);

  const entityLocations: Record<string, EntityLocationInfo> = {};
  for (const id of new Set([...requiredEntities, ...nodeIds])) {
    const loc = getEntityLocation(idx, id);
    if (loc) entityLocations[id] = loc;
  }

  const spannedMap = new Map<string, SpannedRootDomain>();
  const recordSpan = (entityId: string, hopIdx: number) => {
    const rootId = idx.rootEntityIdByEntity.get(entityId);
    if (!rootId) return;
    const rootEnt = idx.entityById.get(rootId);
    if (!rootEnt) return;
    let entry = spannedMap.get(rootId);
    if (!entry) {
      entry = {
        rootEntityId: rootId,
        rootEntity: rootEnt,
        entityIds: [],
        firstHopIndex: hopIdx,
      };
      spannedMap.set(rootId, entry);
    }
    if (!entry.entityIds.includes(entityId)) {
      entry.entityIds.push(entityId);
    }
  };
  orderedHops.forEach((hop, hi) => {
    recordSpan(hop.fromEntityId, hi);
    recordSpan(hop.toEntityId, hi);
  });
  for (const id of requiredEntities) {
    recordSpan(id, orderedHops.length);
  }
  const spannedRootDomains = Array.from(spannedMap.values()).sort(
    (a, b) => a.firstHopIndex - b.firstHopIndex,
  );

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warn');

  return {
    flowId: flow.id,
    stepId: step.id,
    stepTitle: step.title,
    focusEntityId: step.focusEntityId,
    activeEntityIds: step.activeEntityIds,
    activeLinkIds: step.activeLinkIds,
    danglingLinkIds,
    hopGraph,
    components,
    isConnected: components.length <= 1,
    orderedHops,
    rawLinksFormOrderedWalk,
    initiatorEntityId,
    initiatorEntity,
    initiatorRole,
    touchedEntityIds,
    orphanActiveEntityIds,
    missingConnectionPairs,
    entityLocations,
    spannedRootDomains,
    initiatorCheck,
    issues,
    errors,
    warnings,
    ok: errors.length === 0,
  };
}

// ---------------------------------------------------------------------------
// Whole-flow path analysis & generic swimlane ordering (for Path View UI)
// ---------------------------------------------------------------------------

function computeRootSwimlaneRank(
  rootEntity: Entity,
  firstStepIndex: number,
): number {
  // Primary: explicit layoutTier if provided (0 = Host, 1 = PCIe, 2 = NVMe/OCP/HBF, 3 = Storage/SoC, 4 = OOB/Sec)
  const tier = rootEntity.layoutTier ?? 4;
  // Secondary tie-breaker from layerKind so protocol -> logical -> physical SoC -> compliance orders cleanly
  const layerOrder: Record<ArchitecturalLayerKind, number> = {
    'software-plane': 0,
    'physical-interconnect': 1,
    'protocol-plane': 2,
    'logical-plane': 3,
    'physical-chassis': 4,
    'compliance-plane': 5,
  };
  const layerOffset = rootEntity.layerKind
    ? layerOrder[rootEntity.layerKind]
    : (rootEntity.elevationTier ?? 0);
  // Host root (tier 0) always precedes fabric (tier 1), etc.
  return tier * 100 + layerOffset * 10 + Math.min(firstStepIndex, 9);
}

export function analyzeFlowPath(
  source: AtlasGraphSource,
  flow: Flow,
  options?: FlowVariantOptions,
): FlowPathAnalysis {
  const idx = ensureAtlasGraphIndex(source);
  const triggerPath = options?.triggerPath ?? flow.triggerPaths[0] ?? null;
  const paramValues = {
    ...getDefaultFlowParams(flow),
    ...(options?.paramValues ?? {}),
  };

  const steps = resolveFlowVariantSteps(flow, { triggerPath, paramValues });
  const stepAnalyses = steps.map((step) =>
    analyzeStepPath(idx, flow, step, { triggerPath, paramValues }),
  );

  const unionEntityIds: string[] = [];
  const unionEntitySet = new Set<string>();
  const firstStepByEntity = new Map<string, number>();

  const unionLinkIds: string[] = [];
  const unionLinkSet = new Set<string>();

  const addUnionEntity = (id: string, stepIdx: number) => {
    if (!idx.entityById.has(id)) return;
    if (!unionEntitySet.has(id)) {
      unionEntitySet.add(id);
      unionEntityIds.push(id);
      firstStepByEntity.set(id, stepIdx);
    }
  };

  stepAnalyses.forEach((sa, sIdx) => {
    for (const hop of sa.orderedHops) {
      addUnionEntity(hop.fromEntityId, sIdx);
      addUnionEntity(hop.toEntityId, sIdx);
      if (!unionLinkSet.has(hop.linkId)) {
        unionLinkSet.add(hop.linkId);
        unionLinkIds.push(hop.linkId);
      }
    }
    for (const id of sa.activeEntityIds) addUnionEntity(id, sIdx);
    addUnionEntity(sa.focusEntityId, sIdx);
  });

  const entityLocations: Record<string, EntityLocationInfo> = {};
  for (const id of unionEntityIds) {
    const loc = getEntityLocation(idx, id);
    if (loc) {
      entityLocations[id] = loc;
      for (const anchor of loc.effectivePhysicalAnchors) {
        if (!entityLocations[anchor.id]) {
          const anchorLoc = getEntityLocation(idx, anchor.id);
          if (anchorLoc) entityLocations[anchor.id] = anchorLoc;
        }
      }
    }
  }

  // Group union entities into swimlanes by root domain (ordered generically via layoutTier + layerKind + first appearance)
  const laneMap = new Map<string, FlowSwimlane>();
  for (const entityId of unionEntityIds) {
    const loc = entityLocations[entityId];
    if (!loc) continue;
    const root = loc.rootEntity;
    const firstStep = firstStepByEntity.get(entityId) ?? 0;
    let lane = laneMap.get(root.id);
    if (!lane) {
      lane = {
        key: root.id,
        rootEntityId: root.id,
        label: root.name,
        shortLabel: root.shortLabel,
        zoneColor: root.zoneColor,
        layerKind: root.layerKind,
        elevationTier: root.elevationTier,
        rank: computeRootSwimlaneRank(root, firstStep),
        entityIds: [],
        firstStepIndex: firstStep,
      };
      laneMap.set(root.id, lane);
    } else if (firstStep < lane.firstStepIndex) {
      lane.firstStepIndex = firstStep;
      lane.rank = computeRootSwimlaneRank(root, firstStep);
    }
    lane.entityIds.push(entityId);
  }

  const swimlanes = Array.from(laneMap.values()).sort(
    (a, b) => a.rank - b.rank || a.firstStepIndex - b.firstStepIndex,
  );

  const errors: Array<{ stepId: string; issue: FlowPathRuleIssue }> = [];
  const warnings: Array<{ stepId: string; issue: FlowPathRuleIssue }> = [];
  for (const sa of stepAnalyses) {
    for (const err of sa.errors) errors.push({ stepId: sa.stepId, issue: err });
    for (const warn of sa.warnings) warnings.push({ stepId: sa.stepId, issue: warn });
  }

  return {
    flowId: flow.id,
    triggerPath,
    paramValues,
    steps,
    stepAnalyses,
    unionEntityIds,
    unionLinkIds,
    entityLocations,
    swimlanes,
    errors,
    warnings,
    ok: errors.length === 0,
  };
}

export function validateAllFlowVariants(
  source: AtlasGraphSource,
  flow: Flow,
): FlowVariantsValidationReport {
  const idx = ensureAtlasGraphIndex(source);
  const variants = enumerateFlowVariants(flow);
  const stepAnalysesByStepId = new Map<string, StepPathAnalysis>();
  const variantsByStepId = new Map<string, string[]>();

  for (const variant of variants) {
    for (const step of variant.steps) {
      const list = variantsByStepId.get(step.id) ?? [];
      list.push(variant.id);
      variantsByStepId.set(step.id, list);

      if (!stepAnalysesByStepId.has(step.id)) {
        stepAnalysesByStepId.set(
          step.id,
          analyzeStepPath(idx, flow, step, {
            triggerPath: variant.triggerPath,
            paramValues: variant.paramValues,
          }),
        );
      }
    }
  }

  // Also ensure every raw step in flow.steps was analyzed
  for (const step of flow.steps) {
    if (!stepAnalysesByStepId.has(step.id)) {
      stepAnalysesByStepId.set(step.id, analyzeStepPath(idx, flow, step));
    }
  }

  const errors: Array<{
    stepId: string;
    variantIds: string[];
    issue: FlowPathRuleIssue;
  }> = [];
  const warnings: Array<{
    stepId: string;
    variantIds: string[];
    issue: FlowPathRuleIssue;
  }> = [];

  for (const step of flow.steps) {
    const sa = stepAnalysesByStepId.get(step.id);
    if (!sa) continue;
    const variantIds = variantsByStepId.get(step.id) ?? ['default'];
    for (const issue of sa.errors) {
      errors.push({ stepId: step.id, variantIds, issue });
    }
    for (const issue of sa.warnings) {
      warnings.push({ stepId: step.id, variantIds, issue });
    }
  }

  return {
    flowId: flow.id,
    flowTitle: flow.title,
    variants,
    stepAnalysesByStepId,
    errors,
    warnings,
    ok: errors.length === 0,
  };
}
