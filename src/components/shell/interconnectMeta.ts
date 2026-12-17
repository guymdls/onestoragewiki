import type { Entity, InterconnectMedium } from '../../schema/atlas';

export interface InterconnectMediumMeta {
  /** Full descriptive label for architecture sheets. */
  label: string;
  /** Compact pill label for cards and search rows. */
  short: string;
  /** Tailwind border/background/text classes supporting light & dark mode. */
  badgeClass: string;
}

export const INTERCONNECT_MEDIUM_META: Record<InterconnectMedium, InterconnectMediumMeta> = {
  'serdes-lanes': {
    label: 'High-Speed SerDes Lanes',
    short: 'SerDes Lanes',
    badgeClass:
      'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-300',
  },
  'memory-bus': {
    label: 'Memory Channel Bus',
    short: 'Memory Bus',
    badgeClass:
      'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  'die-interposer': {
    label: '2.5D / 3D Die & TSV Interposer',
    short: 'Die / TSV',
    badgeClass:
      'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-300',
  },
  'on-die-crossbar': {
    label: 'On-Die Crossbar / Coherent NoC',
    short: 'On-Die NoC',
    badgeClass:
      'border-cyan-500/35 bg-cyan-500/10 text-cyan-700 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-300',
  },
  'flash-channel': {
    label: 'Non-Volatile Flash Channel',
    short: 'Flash Channel',
    badgeClass:
      'border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:border-indigo-400/35 dark:bg-indigo-500/15 dark:text-indigo-300',
  },
  'sideband-oob': {
    label: 'Out-of-Band Sideband Bus',
    short: 'Sideband OOB',
    badgeClass:
      'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-300',
  },
  'software-ipc': {
    label: 'Software / Shared-Memory IPC',
    short: 'Software IPC',
    badgeClass:
      'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:border-slate-500/40 dark:bg-slate-500/15 dark:text-slate-300',
  },
};

const FALLBACK_MEDIUM_CLASS =
  'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:border-slate-500/40 dark:bg-slate-500/15 dark:text-slate-300';

export function getInterconnectMediumMeta(
  medium?: InterconnectMedium | string | null,
): InterconnectMediumMeta | null {
  if (!medium) return null;
  if (medium in INTERCONNECT_MEDIUM_META) {
    return INTERCONNECT_MEDIUM_META[medium as InterconnectMedium];
  }
  const formatted = medium
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
  return {
    label: formatted,
    short: formatted,
    badgeClass: FALLBACK_MEDIUM_CLASS,
  };
}

export interface EntityHierarchyIndex {
  entityById: Map<string, Entity>;
  childrenByParent: Map<string | null, Entity[]>;
  descendantCountById: Map<string, number>;
  getSubtreeIds: (rootId: string) => Set<string>;
  getAncestors: (entityId: string) => Entity[];
  findCommonZoomContainer: (fromEntityId: string, toEntityId: string) => string | null;
}

/**
 * Cycle-safe hierarchy index used by Inspector, Overview, and Global Search.
 */
export function buildEntityHierarchy(entities: Entity[]): EntityHierarchyIndex {
  const entityById = new Map<string, Entity>();
  const childrenByParent = new Map<string | null, Entity[]>();

  for (const entity of entities) {
    entityById.set(entity.id, entity);
    const list = childrenByParent.get(entity.parentId) ?? [];
    list.push(entity);
    childrenByParent.set(entity.parentId, list);
  }

  const subtreeCache = new Map<string, Set<string>>();

  const getSubtreeIds = (rootId: string): Set<string> => {
    const cached = subtreeCache.get(rootId);
    if (cached) return cached;

    const visited = new Set<string>();
    const queue: string[] = [rootId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (visited.has(cur)) continue;
      visited.add(cur);
      for (const child of childrenByParent.get(cur) ?? []) {
        if (!visited.has(child.id)) {
          queue.push(child.id);
        }
      }
    }
    subtreeCache.set(rootId, visited);
    return visited;
  };

  const descendantCountById = new Map<string, number>();
  for (const entity of entities) {
    const subtree = getSubtreeIds(entity.id);
    descendantCountById.set(entity.id, Math.max(0, subtree.size - 1));
  }

  const getAncestors = (entityId: string): Entity[] => {
    const chain: Entity[] = [];
    const seen = new Set<string>([entityId]);
    let curId = entityById.get(entityId)?.parentId ?? null;
    while (curId !== null && !seen.has(curId)) {
      seen.add(curId);
      const ent = entityById.get(curId);
      if (!ent) break;
      chain.push(ent);
      curId = ent.parentId;
    }
    return chain;
  };

  const findCommonZoomContainer = (
    fromEntityId: string,
    toEntityId: string,
  ): string | null => {
    if (!entityById.has(fromEntityId) || !entityById.has(toEntityId)) {
      return null;
    }
    if (fromEntityId === toEntityId) {
      return entityById.get(fromEntityId)?.parentId ?? null;
    }

    const fromAncestors = getAncestors(fromEntityId).map((e) => e.id);
    const toAncestors = getAncestors(toEntityId).map((e) => e.id);

    // If one endpoint directly contains the other, zoom into that container endpoint.
    if (toAncestors.includes(fromEntityId)) return fromEntityId;
    if (fromAncestors.includes(toEntityId)) return toEntityId;

    const toAncestorSet = new Set(toAncestors);
    for (const ancId of fromAncestors) {
      if (toAncestorSet.has(ancId)) return ancId;
    }

    return null;
  };

  return {
    entityById,
    childrenByParent,
    descendantCountById,
    getSubtreeIds,
    getAncestors,
    findCommonZoomContainer,
  };
}
