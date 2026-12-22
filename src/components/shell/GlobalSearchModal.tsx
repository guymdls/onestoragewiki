import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Cable,
  Cpu,
  GitBranch,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { BusLink, Entity, EntitySpecItem, Flow, PlaneId } from '../../schema/atlas';
import {
  buildAtlasGraphIndex,
  getEntityLocation,
  type EntityLocationInfo,
  type EntityPlaneBadge,
} from '../../lib/flowPath';
import { buildEntityHierarchy, getInterconnectMediumMeta } from './interconnectMeta';
import { PLANE_META, planeColor, planeTint } from './planeMeta';

export interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  entities: Entity[];
  buses: BusLink[];
  flows: Flow[];
  onSelectEntity: (entityId: string, zoomEntityId: string | null) => void;
  onSelectFlow: (flowId: string) => void;
  onSelectBus?: (busId: string, zoomEntityId: string | null) => void;
}

type SearchCategoryFilter = 'all' | 'entity' | 'bus' | 'field' | 'flow';

type SearchResultItem =
  | {
      kind: 'entity';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      level: number;
      locationBreadcrumb: string;
      planeBadge: EntityPlaneBadge;
      planeLabel: string;
      anchorHint?: string;
      zoneColor: string;
      specPills: EntitySpecItem[];
      citation: string;
      entityId: string;
      zoomEntityId: string | null;
      score: number;
    }
  | {
      kind: 'bus';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      fromLocation?: string;
      toLocation?: string;
      plane: PlaneId;
      mediumLabel?: string;
      mediumBadgeClass?: string;
      bandwidth?: string;
      lanesOrWidth?: string;
      citation: string;
      busId: string;
      fallbackEntityId: string;
      fallbackZoomEntityId: string | null;
      zoomEntityId: string | null;
      score: number;
    }
  | {
      kind: 'field';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      level?: number;
      locationBreadcrumb?: string;
      citation: string;
      offset?: string;
      entityId: string;
      busId?: string;
      zoomEntityId: string | null;
      score: number;
    }
  | {
      kind: 'flow';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      citation: string;
      flowId: string;
      score: number;
    };

function tokenizeQuery(q: string): string[] {
  return q
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function scoreField(
  haystack: string | undefined | null,
  q: string,
  tokens: string[],
  weight: number,
): number {
  if (!haystack) return 0;
  const h = haystack.toLowerCase();
  if (h === q) return weight * 4;
  if (h.startsWith(q)) return weight * 2.5;
  if (h.includes(q)) return weight * 1.5;
  if (tokens.length > 1) {
    let hitCount = 0;
    for (const tok of tokens) {
      if (h.includes(tok)) hitCount += 1;
    }
    if (hitCount > 0) {
      return weight * (hitCount / tokens.length);
    }
  }
  return 0;
}

function matchesAllQueryTokens(parts: Array<string | undefined | null>, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const combined = parts.filter(Boolean).join(' ').toLowerCase();
  for (const tok of tokens) {
    if (!combined.includes(tok)) return false;
  }
  return true;
}

const FILTER_OPTIONS: Array<{ id: SearchCategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'entity', label: 'Hardware & Blocks' },
  { id: 'bus', label: 'Interconnects' },
  { id: 'field', label: 'Registers & Fields' },
  { id: 'flow', label: 'Flows' },
];

const PLANE_BADGE_CLASS: Record<EntityPlaneBadge, string> = {
  HW: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  MEM: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  FABRIC: 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  SW: 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  VIRT: 'border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  PROTO: 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  LOGICAL: 'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  SPEC: 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300',
};

function formatEntityLocationMeta(loc: EntityLocationInfo | null): {
  level: number;
  locationBreadcrumb: string;
  planeBadge: EntityPlaneBadge;
  planeLabel: string;
  anchorHint?: string;
} {
  if (!loc) {
    return {
      level: 1,
      locationBreadcrumb: 'System Root',
      planeBadge: 'HW',
      planeLabel: 'Physical HW',
    };
  }
  const locationBreadcrumb = loc.parentBreadcrumb || 'Top-Level Domain';
  const anchor = loc.effectivePhysicalAnchors[0];
  return {
    level: loc.level,
    locationBreadcrumb,
    planeBadge: loc.planeBadge,
    planeLabel: loc.planeLabel,
    anchorHint: anchor ? anchor.entity.shortLabel || anchor.entity.name : undefined,
  };
}

export function GlobalSearchModal({
  isOpen,
  onClose,
  entities,
  buses,
  flows,
  onSelectEntity,
  onSelectFlow,
  onSelectBus,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<SearchCategoryFilter>('all');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setCategoryFilter('all');
      setActiveIdx(0);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  const hierarchy = useMemo(() => buildEntityHierarchy(entities), [entities]);
  const graphIndex = useMemo(
    () => buildAtlasGraphIndex({ entities, buses }),
    [entities, buses],
  );

  const allMatchingResults = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    const tokens = tokenizeQuery(q);
    const items: SearchResultItem[] = [];
    const byId = hierarchy.entityById;

    if (!q) {
      // Starter overview across hardware blocks, explicit interconnects, and guided flows
      for (const entity of entities.slice(0, 7)) {
        const childCount = (hierarchy.childrenByParent.get(entity.id) ?? []).length;
        const loc = getEntityLocation(graphIndex, entity.id);
        const locMeta = formatEntityLocationMeta(loc);
        items.push({
          kind: 'entity',
          id: `entity:${entity.id}`,
          title: entity.name,
          subtitle: `${entity.category}${
            childCount === 0 ? ' • leaf' : ` • ${childCount} sub-blocks`
          } — ${entity.summary}`,
          badge: entity.shortLabel,
          ...locMeta,
          zoneColor: entity.zoneColor,
          specPills: entity.specs?.slice(0, 2) ?? [],
          citation: entity.sourceCitation,
          entityId: entity.id,
          zoomEntityId: entity.parentId,
          score: 1,
        });
      }

      // Deduplicate starter interconnects by interconnectType/label so starter list stays diverse
      const seenBusTypes = new Set<string>();
      const prioritizedBuses = [...buses].sort(
        (a, b) => Number(Boolean(b.interconnectType)) - Number(Boolean(a.interconnectType)),
      );
      for (const bus of prioritizedBuses) {
        if (seenBusTypes.size >= 6) break;
        const typeKey = (bus.interconnectType ?? bus.label).trim().toLowerCase();
        if (seenBusTypes.has(typeKey)) continue;
        seenBusTypes.add(typeKey);

        const fromEntity = byId.get(bus.fromEntityId);
        const toEntity = byId.get(bus.toEntityId);
        const fromLoc = getEntityLocation(graphIndex, bus.fromEntityId);
        const toLoc = getEntityLocation(graphIndex, bus.toEntityId);
        const mediumMeta = getInterconnectMediumMeta(bus.medium);
        const commonZoom = hierarchy.findCommonZoomContainer(bus.fromEntityId, bus.toEntityId);

        items.push({
          kind: 'bus',
          id: `bus:${bus.id}`,
          title: bus.interconnectType ?? bus.label,
          subtitle: `${fromEntity?.shortLabel ?? bus.fromEntityId} → ${
            toEntity?.shortLabel ?? bus.toEntityId
          }${bus.interconnectType && bus.interconnectType !== bus.label ? ` • ${bus.label}` : ''}`,
          badge: PLANE_META[bus.plane].short,
          fromLocation: fromLoc ? `L${fromLoc.level} ${fromLoc.breadcrumb}` : undefined,
          toLocation: toLoc ? `L${toLoc.level} ${toLoc.breadcrumb}` : undefined,
          plane: bus.plane,
          mediumLabel: mediumMeta?.short,
          mediumBadgeClass: mediumMeta?.badgeClass,
          bandwidth: bus.bandwidth,
          lanesOrWidth: bus.lanesOrWidth,
          citation: bus.sourceCitation,
          busId: bus.id,
          fallbackEntityId: bus.fromEntityId,
          fallbackZoomEntityId: fromEntity?.parentId ?? null,
          zoomEntityId: commonZoom,
          score: 1,
        });
      }

      for (const flow of flows.slice(0, 5)) {
        items.push({
          kind: 'flow',
          id: `flow:${flow.id}`,
          title: flow.title,
          subtitle: `${flow.domain} — ${flow.steps.length} steps`,
          badge: flow.domain,
          citation: flow.sourceCitation,
          flowId: flow.id,
          score: 1,
        });
      }
      return items;
    }

    // 1. Entities, Entity.specs, & their SpecOverlay fields/registers
    for (const entity of entities) {
      const childCount = (hierarchy.childrenByParent.get(entity.id) ?? []).length;
      const loc = getEntityLocation(graphIndex, entity.id);
      const locMeta = formatEntityLocationMeta(loc);
      const specsText =
        entity.specs?.map((s) => `${s.label} ${s.value}`).join(' ') ?? '';

      const entityParts = [
        entity.name,
        entity.shortLabel,
        entity.id,
        entity.category,
        entity.visualArchetype,
        loc?.fullBreadcrumb,
        loc?.breadcrumb,
        loc?.planeLabel,
        `L${locMeta.level}`,
        specsText,
        entity.summary,
        entity.deepDetails,
        entity.sourceCitation,
      ];

      if (matchesAllQueryTokens(entityParts, tokens)) {
        let specScore = 0;
        const matchedSpecs: EntitySpecItem[] = [];
        const otherSpecs: EntitySpecItem[] = [];

        for (const spec of entity.specs ?? []) {
          const sScore =
            scoreField(spec.value, q, tokens, 11) +
            scoreField(spec.label, q, tokens, 8) +
            scoreField(`${spec.label}: ${spec.value}`, q, tokens, 10);
          if (sScore > 0) {
            specScore = Math.max(specScore, sScore);
            matchedSpecs.push(spec);
          } else {
            otherSpecs.push(spec);
          }
        }

        const entityScore =
          scoreField(entity.name, q, tokens, 12) +
          scoreField(entity.shortLabel, q, tokens, 11) +
          scoreField(entity.id, q, tokens, 8) +
          scoreField(entity.category, q, tokens, 6) +
          scoreField(entity.visualArchetype, q, tokens, 5) +
          scoreField(loc?.breadcrumb, q, tokens, 3) +
          specScore +
          scoreField(entity.summary, q, tokens, 5) +
          scoreField(entity.deepDetails, q, tokens, 2) +
          scoreField(entity.sourceCitation, q, tokens, 6);

        if (entityScore > 0) {
          items.push({
            kind: 'entity',
            id: `entity:${entity.id}`,
            title: entity.name,
            subtitle: `${entity.category}${
              childCount === 0 ? ' • leaf' : ` • ${childCount} sub-blocks`
            } — ${entity.summary}`,
            badge: entity.shortLabel,
            ...locMeta,
            zoneColor: entity.zoneColor,
            specPills: [...matchedSpecs, ...otherSpecs].slice(0, 2),
            citation: entity.sourceCitation,
            entityId: entity.id,
            zoomEntityId: entity.parentId,
            score: entityScore,
          });
        }
      }

      for (const overlay of entity.specOverlays) {
        for (const field of overlay.fieldsOrRegisters) {
          const fieldParts = [
            field.name,
            field.offset,
            field.bits,
            field.value,
            field.description,
            overlay.specName,
            overlay.sectionRef,
            overlay.sourceCitation,
          ];
          if (!matchesAllQueryTokens(fieldParts, tokens)) continue;

          const fieldScore =
            scoreField(field.name, q, tokens, 12) +
            scoreField(field.offset, q, tokens, 11) +
            scoreField(field.value, q, tokens, 6) +
            scoreField(field.description, q, tokens, 4) +
            scoreField(overlay.specName, q, tokens, 4) +
            scoreField(overlay.sectionRef, q, tokens, 4) +
            scoreField(overlay.sourceCitation, q, tokens, 6);

          if (fieldScore > 0) {
            items.push({
              kind: 'field',
              id: `field:${entity.id}:${overlay.specName}:${field.name}:${field.offset ?? ''}`,
              title: field.name,
              subtitle: `${entity.name} • ${overlay.specName} ${overlay.sectionRef}`,
              badge: field.bits ? `bits ${field.bits}` : overlay.specName,
              level: locMeta.level,
              locationBreadcrumb: loc?.breadcrumb ?? entity.shortLabel,
              citation: overlay.sourceCitation,
              offset: field.offset,
              entityId: entity.id,
              zoomEntityId: entity.parentId,
              score: fieldScore,
            });
          }
        }
      }
    }

    // 2. Buses / Interconnects & their fields/citations
    for (const bus of buses) {
      const fromEntity = byId.get(bus.fromEntityId);
      const toEntity = byId.get(bus.toEntityId);
      const fromLoc = getEntityLocation(graphIndex, bus.fromEntityId);
      const toLoc = getEntityLocation(graphIndex, bus.toEntityId);
      const mediumMeta = getInterconnectMediumMeta(bus.medium);
      const commonZoom = hierarchy.findCommonZoomContainer(bus.fromEntityId, bus.toEntityId);
      const layersJoined = bus.protocolLayers.join(' ');

      const busParts = [
        bus.interconnectType,
        bus.label,
        bus.bandwidth,
        bus.lanesOrWidth,
        bus.medium,
        mediumMeta?.label,
        mediumMeta?.short,
        layersJoined,
        bus.id,
        bus.summary,
        bus.sourceCitation,
        fromEntity?.name,
        fromEntity?.shortLabel,
        toEntity?.name,
        toEntity?.shortLabel,
      ];

      if (matchesAllQueryTokens(busParts, tokens)) {
        const busScore =
          scoreField(bus.interconnectType, q, tokens, 14) +
          scoreField(bus.label, q, tokens, 10) +
          scoreField(bus.bandwidth, q, tokens, 10) +
          scoreField(bus.lanesOrWidth, q, tokens, 10) +
          scoreField(bus.medium, q, tokens, 7) +
          scoreField(mediumMeta?.label, q, tokens, 7) +
          scoreField(layersJoined, q, tokens, 7) +
          scoreField(bus.id, q, tokens, 6) +
          scoreField(bus.summary, q, tokens, 4) +
          scoreField(bus.sourceCitation, q, tokens, 6) +
          scoreField(fromEntity?.shortLabel, q, tokens, 3) +
          scoreField(toEntity?.shortLabel, q, tokens, 3);

        if (busScore > 0) {
          items.push({
            kind: 'bus',
            id: `bus:${bus.id}`,
            title: bus.interconnectType ?? bus.label,
            subtitle: `${fromEntity?.shortLabel ?? bus.fromEntityId} → ${
              toEntity?.shortLabel ?? bus.toEntityId
            }${
              bus.interconnectType && bus.interconnectType !== bus.label
                ? ` • ${bus.label}`
                : ''
            }`,
            badge: PLANE_META[bus.plane].short,
            fromLocation: fromLoc ? `L${fromLoc.level} ${fromLoc.breadcrumb}` : undefined,
            toLocation: toLoc ? `L${toLoc.level} ${toLoc.breadcrumb}` : undefined,
            plane: bus.plane,
            mediumLabel: mediumMeta?.short,
            mediumBadgeClass: mediumMeta?.badgeClass,
            bandwidth: bus.bandwidth,
            lanesOrWidth: bus.lanesOrWidth,
            citation: bus.sourceCitation,
            busId: bus.id,
            fallbackEntityId: bus.fromEntityId,
            fallbackZoomEntityId: fromEntity?.parentId ?? null,
            zoomEntityId: commonZoom,
            score: busScore,
          });
        }
      }

      for (const overlay of bus.specOverlays) {
        for (const field of overlay.fieldsOrRegisters) {
          const fParts = [
            field.name,
            field.offset,
            field.description,
            overlay.specName,
            overlay.sectionRef,
            overlay.sourceCitation,
          ];
          if (!matchesAllQueryTokens(fParts, tokens)) continue;

          const fScore =
            scoreField(field.name, q, tokens, 11) +
            scoreField(field.offset, q, tokens, 10) +
            scoreField(field.description, q, tokens, 4) +
            scoreField(overlay.specName, q, tokens, 4) +
            scoreField(overlay.sourceCitation, q, tokens, 5);

          if (fScore > 0 && fromEntity) {
            items.push({
              kind: 'field',
              id: `busfield:${bus.id}:${overlay.specName}:${field.name}:${field.offset ?? ''}`,
              title: field.name,
              subtitle: `${bus.interconnectType ?? bus.label} • ${overlay.specName} ${overlay.sectionRef}`,
              badge: field.bits ? `bits ${field.bits}` : overlay.specName,
              level: fromLoc?.level,
              locationBreadcrumb:
                fromLoc && toLoc
                  ? `${fromLoc.rootEntity.shortLabel} → ${toLoc.rootEntity.shortLabel}`
                  : fromLoc?.breadcrumb,
              citation: overlay.sourceCitation,
              offset: field.offset,
              entityId: fromEntity.id,
              busId: bus.id,
              zoomEntityId: commonZoom,
              score: fScore,
            });
          }
        }
      }
    }

    // 3. Flows & step citations
    for (const flow of flows) {
      const stepTexts = flow.steps.flatMap((s) => [s.title, s.explanation, s.sourceCitation]);
      const flowParts = [
        flow.title,
        flow.domain,
        flow.id,
        flow.summary,
        flow.sourceCitation,
        ...flow.triggerPaths,
        ...stepTexts,
      ];

      if (!matchesAllQueryTokens(flowParts, tokens)) continue;

      let flowScore =
        scoreField(flow.title, q, tokens, 11) +
        scoreField(flow.domain, q, tokens, 7) +
        scoreField(flow.id, q, tokens, 7) +
        scoreField(flow.summary, q, tokens, 5) +
        scoreField(flow.sourceCitation, q, tokens, 6);

      for (const step of flow.steps) {
        flowScore +=
          scoreField(step.title, q, tokens, 4) +
          scoreField(step.sourceCitation, q, tokens, 4) +
          scoreField(step.explanation, q, tokens, 1);
      }

      if (flowScore > 0) {
        items.push({
          kind: 'flow',
          id: `flow:${flow.id}`,
          title: flow.title,
          subtitle: `${flow.domain} • ${flow.steps.length} steps — ${flow.summary}`,
          badge: flow.domain,
          citation: flow.sourceCitation,
          flowId: flow.id,
          score: flowScore,
        });
      }
    }

    return q ? items.sort((a, b) => b.score - a.score) : items;
  }, [query, entities, buses, flows, hierarchy, graphIndex]);

  const categoryCounts = useMemo(() => {
    const counts: Record<SearchCategoryFilter, number> = {
      all: allMatchingResults.length,
      entity: 0,
      bus: 0,
      field: 0,
      flow: 0,
    };
    for (const item of allMatchingResults) {
      counts[item.kind] += 1;
    }
    return counts;
  }, [allMatchingResults]);

  const results = useMemo(() => {
    const filtered =
      categoryFilter === 'all'
        ? allMatchingResults
        : allMatchingResults.filter((item) => item.kind === categoryFilter);
    return filtered.slice(0, 45);
  }, [allMatchingResults, categoryFilter]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, categoryFilter]);

  const handleSelectItem = (item: SearchResultItem) => {
    if (item.kind === 'entity') {
      onSelectEntity(item.entityId, item.zoomEntityId);
    } else if (item.kind === 'field') {
      if (item.busId && onSelectBus) {
        onSelectBus(item.busId, item.zoomEntityId);
      } else {
        onSelectEntity(item.entityId, item.zoomEntityId);
      }
    } else if (item.kind === 'flow') {
      onSelectFlow(item.flowId);
    } else if (item.kind === 'bus') {
      if (onSelectBus) {
        onSelectBus(item.busId, item.zoomEntityId);
      } else {
        onSelectEntity(item.fallbackEntityId, item.fallbackZoomEntityId);
      }
    }
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((prev) =>
          results.length > 0 ? (prev - 1 + results.length) % results.length : 0,
        );
      } else if (e.key === 'Enter' && results[activeIdx]) {
        e.preventDefault();
        handleSelectItem(results[activeIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 px-4 pt-14 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global protocol and architecture search"
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-[#0F172A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search hardware blocks, specs, interconnect types, registers, flows, or citations..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="rounded px-1.5 py-0.5 font-mono text-[10px] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200/80 bg-slate-50/70 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/50">
          {FILTER_OPTIONS.map((opt) => {
            const count = categoryCounts[opt.id];
            const selected = categoryFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategoryFilter(opt.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  selected
                    ? 'bg-slate-900 text-white shadow-sm dark:bg-blue-600 dark:text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    selected ? 'text-white/80' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Results */}
        <div className="max-h-[58vh] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/80">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching hardware blocks, specs, interconnects, registers, or flows found.
            </div>
          ) : (
            results.map((item, idx) => {
              const isActive = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => handleSelectItem(item)}
                  className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors ${
                    isActive
                      ? 'bg-blue-50/90 dark:bg-blue-950/45'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="mt-0.5 rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {item.kind === 'entity' && <Box className="h-3.5 w-3.5" />}
                      {item.kind === 'field' && <Table2 className="h-3.5 w-3.5" />}
                      {item.kind === 'flow' && <GitBranch className="h-3.5 w-3.5" />}
                      {item.kind === 'bus' && (
                        <Cable
                          className="h-3.5 w-3.5"
                          style={{ color: planeColor(item.plane) }}
                        />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.kind === 'entity' && (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: item.zoneColor }}
                          />
                        )}
                        <span
                          className={`text-sm font-semibold text-slate-900 dark:text-slate-100 ${
                            item.kind === 'bus' ? 'font-mono text-[13px]' : ''
                          }`}
                        >
                          {item.title}
                        </span>
                        {item.kind === 'entity' && (
                          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-sky-300">
                            L{item.level}
                          </span>
                        )}
                        {item.kind === 'entity' && (
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${PLANE_BADGE_CLASS[item.planeBadge]}`}
                          >
                            {item.planeLabel}
                          </span>
                        )}
                        {item.kind === 'field' && item.offset && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-blue-700 dark:bg-slate-800 dark:text-blue-300">
                            {item.offset}
                          </span>
                        )}
                      </div>

                      {/* Ancestor Location Breadcrumb + Level */}
                      {item.kind === 'entity' && (
                        <div
                          data-search-location="entity"
                          className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-slate-500 dark:text-slate-400"
                        >
                          <span className="truncate">{item.locationBreadcrumb}</span>
                          {item.anchorHint && (
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.2 text-[9.5px] text-slate-600 dark:bg-slate-800/90 dark:text-slate-300">
                              → {item.anchorHint}
                            </span>
                          )}
                        </div>
                      )}

                      {item.kind === 'field' && item.locationBreadcrumb && (
                        <div
                          data-search-location="field"
                          className="mt-0.5 flex items-center gap-1.5 font-mono text-[10.5px] text-slate-500 dark:text-slate-400"
                        >
                          {item.level !== undefined && (
                            <span className="shrink-0 rounded bg-slate-200/80 px-1 py-0.2 text-[9.5px] font-bold text-slate-700 dark:bg-slate-800 dark:text-sky-300">
                              L{item.level}
                            </span>
                          )}
                          <span className="truncate">{item.locationBreadcrumb}</span>
                        </div>
                      )}

                      {item.kind === 'bus' && (item.fromLocation || item.toLocation) && (
                        <div
                          data-search-location="bus"
                          className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400"
                        >
                          {item.fromLocation} → {item.toLocation}
                        </div>
                      )}

                      <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-300">
                        {item.subtitle}
                      </p>

                      {/* Entity hardware spec pills */}
                      {item.kind === 'entity' && item.specPills.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.specPills.map((spec, sIdx) => (
                            <span
                              key={`${item.id}-spec-${sIdx}`}
                              className="inline-flex items-center gap-1 rounded border border-slate-200/90 bg-white px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <span className="text-slate-400">{spec.label}:</span>
                              <span className="font-semibold">{spec.value}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Bus interconnect metadata pills */}
                      {item.kind === 'bus' &&
                        (item.mediumLabel || item.bandwidth || item.lanesOrWidth) && (
                          <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                            {item.mediumLabel && (
                              <span
                                className={`rounded border px-1.5 py-0.5 font-medium ${
                                  item.mediumBadgeClass ?? ''
                                }`}
                              >
                                {item.mediumLabel}
                              </span>
                            )}
                            {item.bandwidth && (
                              <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                                {item.bandwidth}
                              </span>
                            )}
                            {item.lanesOrWidth && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {item.lanesOrWidth}
                              </span>
                            )}
                          </div>
                        )}

                      <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {item.citation}
                      </p>
                    </div>
                  </div>

                  {item.kind === 'bus' ? (
                    <span
                      className="shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold"
                      style={{
                        borderColor: planeTint(item.plane, 45),
                        backgroundColor: planeTint(item.plane, 10),
                        color: planeColor(item.plane),
                      }}
                    >
                      {item.badge}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5" />
            <span>
              {entities.length} entities &bull; {buses.length} interconnects &bull; {flows.length}{' '}
              flows
            </span>
          </div>
          <div className="hidden items-center gap-3 font-mono sm:flex">
            <span>&uarr;&darr; navigate</span>
            <span>&crarr; inspect</span>
            <span>esc close</span>
          </div>
        </div>
      </div>
    </div>
  );
}
