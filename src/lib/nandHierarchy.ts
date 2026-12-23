import type { BusLink, Entity, EntityMetricItem } from '../schema/atlas';
import {
  formatCompactMetricChip,
  getEntitySpecBadges,
  getHeadlineMetrics,
  shortenSpecName,
} from './specBadges';

export type NandTierRole = 'channel' | 'package' | 'die' | 'plane' | 'block' | 'page';

export interface NandHierarchyTier {
  role: NandTierRole;
  entity: Entity;
  label: string;
  subtitle: string;
  depthIndex: number;
  isBypassed: boolean;
}

export interface DetectedNandArray {
  hostChassisRootId: string;
  mediaRootId: string;
  mediaEntityIds: Set<string>;
  channelEntity: Entity | null;
  tiers: NandHierarchyTier[];
  tierByRole: Partial<Record<NandTierRole, NandHierarchyTier>>;
  busFromController: BusLink | null;
}

const MIN_PHYSICAL_MEDIA_CHAIN_DEPTH = 4;

const MEDIA_CATEGORY_RE = /^media-/i;
const FLASH_CHANNEL_CATEGORY_RE = /(?:nand|flash).*(?:ctrl|interface|channel)/i;

const MEDIA_ROLE_ORDER: readonly Exclude<NandTierRole, 'channel'>[] = [
  'package',
  'die',
  'plane',
  'block',
  'page',
];

const MEDIA_CATEGORY_ROLE_PATTERNS: ReadonlyArray<{
  role: Exclude<NandTierRole, 'channel'>;
  pattern: RegExp;
}> = [
  { role: 'package', pattern: /^media-.*(?:package|pkg|bga|tsop)/i },
  { role: 'die', pattern: /^media-.*(?:die|lun|chip)/i },
  { role: 'plane', pattern: /^media-.*plane/i },
  { role: 'block', pattern: /^media-.*(?:block|blk|erase)/i },
  { role: 'page', pattern: /^media-.*(?:page|wordline|wl|cell)/i },
];

const PROTOCOL_STANDARD_TOKEN_RE = /\b(ONFI|Toggle|JEDEC|JESD)\s*(\d+(?:\.\d+)?)\b/i;

function isPhysicalMediaStackEntity(entity: Entity): boolean {
  return (
    entity.visualArchetype === 'nand-3d-stack' &&
    MEDIA_CATEGORY_RE.test(entity.category.trim())
  );
}

function inferMediaRoleFromCategory(
  category: string,
): Exclude<NandTierRole, 'channel'> | null {
  const clean = category.trim();
  for (const entry of MEDIA_CATEGORY_ROLE_PATTERNS) {
    if (entry.pattern.test(clean)) {
      return entry.role;
    }
  }
  return null;
}

function collectSubtreeIds(
  rootId: string,
  childrenByParentId: Map<string | null, Entity[]>,
): Set<string> {
  const result = new Set<string>();
  const stack: string[] = [rootId];
  while (stack.length > 0) {
    const currentId = stack.pop()!;
    if (result.has(currentId)) continue;
    result.add(currentId);
    const children = childrenByParentId.get(currentId);
    if (children) {
      for (const child of children) {
        if (!result.has(child.id)) {
          stack.push(child.id);
        }
      }
    }
  }
  return result;
}

function findDeepestPhysicalMediaChain(
  start: Entity,
  childrenByParentId: Map<string | null, Entity[]>,
  visitedPath: Set<string>,
): Entity[] {
  const nextVisited = new Set(visitedPath);
  nextVisited.add(start.id);

  const children = (childrenByParentId.get(start.id) ?? []).filter(
    (child) => !nextVisited.has(child.id) && isPhysicalMediaStackEntity(child),
  );

  if (children.length === 0) {
    return [start];
  }

  let bestTail: Entity[] = [];
  for (const child of children) {
    const candidateTail = findDeepestPhysicalMediaChain(
      child,
      childrenByParentId,
      nextVisited,
    );
    if (candidateTail.length > bestTail.length) {
      bestTail = candidateTail;
    }
  }

  return [start, ...bestTail];
}

function deriveTierSubtitle(entity: Entity): string {
  const headlineMetrics: EntityMetricItem[] = getHeadlineMetrics(entity, 1);
  if (headlineMetrics.length > 0) {
    return formatCompactMetricChip(headlineMetrics[0]);
  }
  const firstSpec = entity.specs?.[0];
  if (firstSpec?.value) {
    return firstSpec.value.trim();
  }
  const firstSentence = entity.summary.split(/\.(?:\s|$)/)[0]?.trim() ?? '';
  return firstSentence || entity.name;
}

/**
 * Extracts compact metric/spec chips for a detected NAND hierarchy tier,
 * preferring structured `entity.metrics` with graceful fallback to `entity.specs`.
 */
export function getTierDisplayMetrics(
  entity: Entity,
  maxCount = 2,
): string[] {
  const headlineMetrics = getHeadlineMetrics(entity, maxCount);
  if (headlineMetrics.length > 0) {
    return headlineMetrics.map((metric) => formatCompactMetricChip(metric));
  }
  if (entity.specs && entity.specs.length > 0) {
    return entity.specs
      .slice(0, maxCount)
      .map((spec) => spec.value.trim())
      .filter(Boolean);
  }
  return [];
}

/**
 * Derives a compact Source-of-Truth specification pill for the detected physical
 * NAND array strictly from `specOverlays` and channel bus metadata (zero hardcoding).
 */
export function deriveNandArraySpecPill(nand: DetectedNandArray): string {
  const parts: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (token: string) => {
    const clean = token.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    parts.push(clean);
  };

  // 1. Check incoming channel bus / channel entity specs for bus standard token (e.g. "ONFI 5.1")
  const busMetaSources: string[] = [];
  if (nand.busFromController?.interconnectType) {
    busMetaSources.push(nand.busFromController.interconnectType);
  }
  if (nand.busFromController?.protocolLayers) {
    busMetaSources.push(...nand.busFromController.protocolLayers);
  }
  if (nand.channelEntity?.specs) {
    for (const s of nand.channelEntity.specs) {
      busMetaSources.push(s.value);
    }
  }
  for (const src of busMetaSources) {
    const match = src.match(PROTOCOL_STANDARD_TOKEN_RE);
    if (match) {
      pushUnique(`${match[1].toUpperCase()} ${match[2]}`);
      break;
    }
  }

  // 2. Collect primary specOverlays[0].specName across the detected tiers
  for (const tier of nand.tiers) {
    const firstOverlay = tier.entity.specOverlays?.[0];
    if (firstOverlay?.specName) {
      pushUnique(shortenSpecName(firstOverlay.specName));
      if (parts.length >= 2) break;
    }
  }

  // 3. Fallback to getEntitySpecBadges if specOverlays[0] yielded fewer than 2 items
  if (parts.length === 0) {
    for (const tier of nand.tiers) {
      const badges = getEntitySpecBadges(tier.entity, 1);
      if (badges[0]?.shortTag) {
        pushUnique(badges[0].shortTag);
        break;
      }
    }
  }

  return parts.slice(0, 2).join(' · ') || 'Physical NAND Spec';
}

function classifyMediaChainRoles(
  chain: Entity[],
): Array<{ role: Exclude<NandTierRole, 'channel'>; entity: Entity }> {
  const assigned = new Map<number, Exclude<NandTierRole, 'channel'>>();
  const usedRoles = new Set<Exclude<NandTierRole, 'channel'>>();

  // Pass 1: Match explicit semantic media-* categories
  for (let idx = 0; idx < chain.length; idx += 1) {
    const inferred = inferMediaRoleFromCategory(chain[idx].category);
    if (inferred && !usedRoles.has(inferred)) {
      assigned.set(idx, inferred);
      usedRoles.add(inferred);
    }
  }

  // Pass 2: Assign any remaining chain nodes in canonical depth order
  const remainingRoles = MEDIA_ROLE_ORDER.filter((role) => !usedRoles.has(role));
  let remCursor = 0;

  const classified: Array<{ role: Exclude<NandTierRole, 'channel'>; entity: Entity }> = [];
  for (let idx = 0; idx < chain.length; idx += 1) {
    let role = assigned.get(idx);
    if (!role) {
      if (remCursor >= remainingRoles.length) break;
      role = remainingRoles[remCursor];
      remCursor += 1;
    }
    classified.push({ role, entity: chain[idx] });
  }

  // Sort by canonical physical depth order (package -> die -> plane -> block -> page)
  classified.sort(
    (a, b) => MEDIA_ROLE_ORDER.indexOf(a.role) - MEDIA_ROLE_ORDER.indexOf(b.role),
  );
  return classified;
}

function detectUpstreamChannelController(
  hostChassisRootId: string,
  mediaRoot: Entity,
  mediaEntityIds: Set<string>,
  chassisDescendantIds: Set<string>,
  entityById: Map<string, Entity>,
  childrenByParentId: Map<string | null, Entity[]>,
  buses: BusLink[],
): { channelEntity: Entity | null; busFromController: BusLink | null } {
  const directSiblings = (childrenByParentId.get(mediaRoot.parentId) ?? []).filter(
    (candidate) => candidate.id !== mediaRoot.id && !mediaEntityIds.has(candidate.id),
  );

  const isEligibleUpstream = (entityId: string): boolean =>
    entityId !== hostChassisRootId &&
    chassisDescendantIds.has(entityId) &&
    !mediaEntityIds.has(entityId) &&
    entityById.has(entityId);

  const flashBusesToMediaRoot = buses.filter(
    (bus) =>
      bus.medium === 'flash-channel' &&
      bus.toEntityId === mediaRoot.id &&
      isEligibleUpstream(bus.fromEntityId),
  );

  const flashBusesToMediaSubtree = buses.filter(
    (bus) =>
      bus.medium === 'flash-channel' &&
      mediaEntityIds.has(bus.toEntityId) &&
      isEligibleUpstream(bus.fromEntityId),
  );

  // Priority 1: Flash-channel bus targeting mediaRoot whose source also matches channel category
  const idealBus = flashBusesToMediaRoot.find((bus) => {
    const src = entityById.get(bus.fromEntityId);
    return Boolean(src && FLASH_CHANNEL_CATEGORY_RE.test(src.category.trim()));
  });
  if (idealBus) {
    return {
      channelEntity: entityById.get(idealBus.fromEntityId) ?? null,
      busFromController: idealBus,
    };
  }

  // Priority 2: Any flash-channel bus targeting mediaRoot from an upstream sibling/chassis unit
  if (flashBusesToMediaRoot.length > 0) {
    const bus = flashBusesToMediaRoot[0];
    return {
      channelEntity: entityById.get(bus.fromEntityId) ?? null,
      busFromController: bus,
    };
  }

  // Priority 3: Sibling under the same chassis root whose category matches NAND/flash ctrl/interface/channel
  const categoryMatchedSibling =
    directSiblings.find((sibling) =>
      FLASH_CHANNEL_CATEGORY_RE.test(sibling.category.trim()),
    ) ??
    Array.from(chassisDescendantIds)
      .filter(isEligibleUpstream)
      .map((id) => entityById.get(id)!)
      .find((candidate) =>
        FLASH_CHANNEL_CATEGORY_RE.test(candidate.category.trim()),
      ) ??
    null;

  if (categoryMatchedSibling) {
    const busFromSibling =
      flashBusesToMediaSubtree.find(
        (bus) => bus.fromEntityId === categoryMatchedSibling.id,
      ) ??
      buses.find(
        (bus) =>
          bus.fromEntityId === categoryMatchedSibling.id &&
          mediaEntityIds.has(bus.toEntityId),
      ) ??
      null;
    return {
      channelEntity: categoryMatchedSibling,
      busFromController: busFromSibling,
    };
  }

  // Priority 4: Any flash-channel bus targeting a descendant in the media subtree
  if (flashBusesToMediaSubtree.length > 0) {
    const bus = flashBusesToMediaSubtree[0];
    return {
      channelEntity: entityById.get(bus.fromEntityId) ?? null,
      busFromController: bus,
    };
  }

  return { channelEntity: null, busFromController: null };
}

/**
 * Dynamically detects a physical 3D NAND media hierarchy strictly from entity schema
 * structure (`layerKind === 'physical-chassis'`, `visualArchetype === 'nand-3d-stack'`,
 * `/^media-/i` category chain of depth >= 4, and upstream `flash-channel` controller).
 *
 * 100% domain-agnostic — contains zero hardcoded entity, bus, or configurator IDs,
 * and never false-matches logical storage hierarchy planes.
 */
export function detectPhysicalNandArray(
  entities: Entity[],
  buses: BusLink[],
  bypassedEntityIds?: Set<string>,
): DetectedNandArray | null {
  if (entities.length === 0) return null;

  const entityById = new Map<string, Entity>();
  const childrenByParentId = new Map<string | null, Entity[]>();

  for (const entity of entities) {
    entityById.set(entity.id, entity);
    const list = childrenByParentId.get(entity.parentId) ?? [];
    list.push(entity);
    childrenByParentId.set(entity.parentId, list);
  }

  const physicalChassisRoots = entities.filter(
    (entity) => entity.parentId === null && entity.layerKind === 'physical-chassis',
  );

  interface CandidateMatch {
    hostChassisRootId: string;
    chassisDescendantIds: Set<string>;
    mediaRoot: Entity;
    chain: Entity[];
  }

  let bestCandidate: CandidateMatch | null = null;

  for (const chassisRoot of physicalChassisRoots) {
    const chassisDescendantIds = collectSubtreeIds(
      chassisRoot.id,
      childrenByParentId,
    );

    for (const entityId of chassisDescendantIds) {
      if (entityId === chassisRoot.id) continue;
      const entity = entityById.get(entityId);
      if (!entity || !isPhysicalMediaStackEntity(entity)) continue;

      // Only start chains at the top of a physical media subtree
      const parent = entity.parentId ? entityById.get(entity.parentId) : undefined;
      if (parent && isPhysicalMediaStackEntity(parent)) continue;

      const chain = findDeepestPhysicalMediaChain(
        entity,
        childrenByParentId,
        new Set<string>(),
      );

      if (chain.length < MIN_PHYSICAL_MEDIA_CHAIN_DEPTH) continue;

      if (!bestCandidate || chain.length > bestCandidate.chain.length) {
        bestCandidate = {
          hostChassisRootId: chassisRoot.id,
          chassisDescendantIds,
          mediaRoot: entity,
          chain,
        };
      }
    }
  }

  if (!bestCandidate) {
    return null;
  }

  const { hostChassisRootId, chassisDescendantIds, mediaRoot, chain } = bestCandidate;

  // mediaEntityIds holds ONLY the physical media subtree (package..page), never channelEntity
  const mediaEntityIds = collectSubtreeIds(mediaRoot.id, childrenByParentId);

  const { channelEntity, busFromController } = detectUpstreamChannelController(
    hostChassisRootId,
    mediaRoot,
    mediaEntityIds,
    chassisDescendantIds,
    entityById,
    childrenByParentId,
    buses,
  );

  const classifiedMedia = classifyMediaChainRoles(chain);

  const tiers: NandHierarchyTier[] = [];
  const tierByRole: Partial<Record<NandTierRole, NandHierarchyTier>> = {};

  if (channelEntity) {
    const channelTier: NandHierarchyTier = {
      role: 'channel',
      entity: channelEntity,
      label: channelEntity.shortLabel || channelEntity.name,
      subtitle: deriveTierSubtitle(channelEntity),
      depthIndex: 0,
      isBypassed: Boolean(bypassedEntityIds?.has(channelEntity.id)),
    };
    tiers.push(channelTier);
    tierByRole.channel = channelTier;
  }

  for (let idx = 0; idx < classifiedMedia.length; idx += 1) {
    const { role, entity } = classifiedMedia[idx];
    const mediaTier: NandHierarchyTier = {
      role,
      entity,
      label: entity.shortLabel || entity.name,
      subtitle: deriveTierSubtitle(entity),
      depthIndex: idx + 1,
      isBypassed: Boolean(bypassedEntityIds?.has(entity.id)),
    };
    tiers.push(mediaTier);
    tierByRole[role] = mediaTier;
  }

  return {
    hostChassisRootId,
    mediaRootId: mediaRoot.id,
    mediaEntityIds,
    channelEntity,
    tiers,
    tierByRole,
    busFromController,
  };
}
