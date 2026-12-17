import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Cpu,
  GitBranch,
  Link2,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { BusLink, Entity, Flow } from '../../schema/atlas';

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

type SearchResultItem =
  | {
      kind: 'entity';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      citation: string;
      entityId: string;
      zoomEntityId: string | null;
      score: number;
    }
  | {
      kind: 'field';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      citation: string;
      offset?: string;
      entityId: string;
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
    }
  | {
      kind: 'bus';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      citation: string;
      busId: string;
      fallbackEntityId: string;
      zoomEntityId: string | null;
      score: number;
    };

function scoreMatch(haystack: string, query: string, weight: number): number {
  const h = haystack.toLowerCase();
  if (!h.includes(query)) return 0;
  if (h === query) return weight * 3;
  if (h.startsWith(query)) return weight * 2;
  return weight;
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
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIdx(0);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  const entityMaps = useMemo(() => {
    const byId = new Map<string, Entity>();
    const hasChildren = new Set<string>();
    for (const e of entities) {
      byId.set(e.id, e);
      if (e.parentId) hasChildren.add(e.parentId);
    }
    return { byId, hasChildren };
  }, [entities]);

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    const items: SearchResultItem[] = [];

    if (!q) {
      // Show compact starter overview across entities and flows
      for (const entity of entities.slice(0, 8)) {
        const isLeaf = !entityMaps.hasChildren.has(entity.id);
        items.push({
          kind: 'entity',
          id: `entity:${entity.id}`,
          title: entity.name,
          subtitle: `${entity.category}${isLeaf ? ' (leaf)' : ' (container)'} — ${entity.summary}`,
          badge: entity.shortLabel,
          citation: entity.sourceCitation,
          entityId: entity.id,
          zoomEntityId: entity.parentId,
          score: 1,
        });
      }
      for (const flow of flows.slice(0, 6)) {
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

    // 1. Entities & their SpecOverlay fields/registers
    for (const entity of entities) {
      const isLeaf = !entityMaps.hasChildren.has(entity.id);
      const parentName = entity.parentId ? entityMaps.byId.get(entity.parentId)?.name : null;

      const entityScore =
        scoreMatch(entity.name, q, 10) +
        scoreMatch(entity.shortLabel, q, 9) +
        scoreMatch(entity.id, q, 8) +
        scoreMatch(entity.category, q, 5) +
        scoreMatch(entity.summary, q, 4) +
        scoreMatch(entity.deepDetails, q, 2) +
        scoreMatch(entity.sourceCitation, q, 6);

      if (entityScore > 0) {
        items.push({
          kind: 'entity',
          id: `entity:${entity.id}`,
          title: entity.name,
          subtitle: `${parentName ? `${parentName} / ` : ''}${entity.category}${
            isLeaf ? ' • leaf' : ' • container'
          }`,
          badge: entity.shortLabel,
          citation: entity.sourceCitation,
          entityId: entity.id,
          zoomEntityId: entity.parentId,
          score: entityScore,
        });
      }

      for (const overlay of entity.specOverlays) {
        for (const field of overlay.fieldsOrRegisters) {
          const fieldScore =
            scoreMatch(field.name, q, 12) +
            scoreMatch(field.offset ?? '', q, 11) +
            scoreMatch(field.description, q, 4) +
            scoreMatch(overlay.specName, q, 4) +
            scoreMatch(overlay.sectionRef, q, 4) +
            scoreMatch(overlay.sourceCitation, q, 6);

          if (fieldScore > 0) {
            items.push({
              kind: 'field',
              id: `field:${entity.id}:${overlay.specName}:${field.name}:${field.offset ?? ''}`,
              title: field.name,
              subtitle: `${entity.name} • ${overlay.specName} ${overlay.sectionRef}`,
              badge: field.bits ? `bits ${field.bits}` : overlay.specName,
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

    // 2. Flows & step citations
    for (const flow of flows) {
      let flowScore =
        scoreMatch(flow.title, q, 10) +
        scoreMatch(flow.domain, q, 7) +
        scoreMatch(flow.id, q, 7) +
        scoreMatch(flow.summary, q, 4) +
        scoreMatch(flow.sourceCitation, q, 6);

      for (const step of flow.steps) {
        flowScore +=
          scoreMatch(step.title, q, 4) +
          scoreMatch(step.sourceCitation, q, 4) +
          scoreMatch(step.explanation, q, 1);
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

    // 3. Buses & their fields/citations
    for (const bus of buses) {
      const fromEntity = entityMaps.byId.get(bus.fromEntityId);
      const toEntity = entityMaps.byId.get(bus.toEntityId);

      const busScore =
        scoreMatch(bus.label, q, 8) +
        scoreMatch(bus.id, q, 6) +
        scoreMatch(bus.summary, q, 4) +
        scoreMatch(bus.protocolLayers.join(' '), q, 5) +
        scoreMatch(bus.sourceCitation, q, 6);

      if (busScore > 0) {
        items.push({
          kind: 'bus',
          id: `bus:${bus.id}`,
          title: bus.label,
          subtitle: `${fromEntity?.shortLabel ?? bus.fromEntityId} -> ${
            toEntity?.shortLabel ?? bus.toEntityId
          } (${bus.plane})`,
          badge: bus.plane,
          citation: bus.sourceCitation,
          busId: bus.id,
          fallbackEntityId: bus.fromEntityId,
          zoomEntityId: fromEntity?.parentId ?? null,
          score: busScore,
        });
      }

      for (const overlay of bus.specOverlays) {
        for (const field of overlay.fieldsOrRegisters) {
          const fScore =
            scoreMatch(field.name, q, 11) +
            scoreMatch(field.offset ?? '', q, 10) +
            scoreMatch(overlay.sourceCitation, q, 5);
          if (fScore > 0 && fromEntity) {
            items.push({
              kind: 'field',
              id: `busfield:${bus.id}:${overlay.specName}:${field.name}`,
              title: field.name,
              subtitle: `${bus.label} • ${overlay.specName} ${overlay.sectionRef}`,
              badge: field.bits ? `bits ${field.bits}` : overlay.specName,
              citation: overlay.sourceCitation,
              offset: field.offset,
              entityId: fromEntity.id,
              zoomEntityId: fromEntity.parentId,
              score: fScore,
            });
          }
        }
      }
    }

    return items.sort((a, b) => b.score - a.score).slice(0, 40);
  }, [query, entities, buses, flows, entityMaps]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const handleSelectItem = (item: SearchResultItem) => {
    if (item.kind === 'entity' || item.kind === 'field') {
      onSelectEntity(item.entityId, item.zoomEntityId);
    } else if (item.kind === 'flow') {
      onSelectFlow(item.flowId);
    } else if (item.kind === 'bus') {
      if (onSelectBus) {
        onSelectBus(item.busId, item.zoomEntityId);
      } else {
        onSelectEntity(item.fallbackEntityId, item.zoomEntityId);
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
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 px-4 pt-16 backdrop-blur-sm"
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
            placeholder="Search entities, registers, hex offsets, flows, or spec citations..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching entities, registers, flows, or citations found.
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
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {item.kind === 'entity' && <Box className="h-3.5 w-3.5" />}
                      {item.kind === 'field' && <Table2 className="h-3.5 w-3.5" />}
                      {item.kind === 'flow' && <GitBranch className="h-3.5 w-3.5" />}
                      {item.kind === 'bus' && <Link2 className="h-3.5 w-3.5" />}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                          {item.title}
                        </span>
                        {item.kind === 'field' && item.offset && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-blue-700 dark:bg-slate-800 dark:text-blue-300">
                            {item.offset}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-300">
                        {item.subtitle}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {item.citation}
                      </p>
                    </div>
                  </div>

                  <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    {item.badge}
                  </span>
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
              {entities.length} entities &bull; {buses.length} buses &bull; {flows.length} flows
            </span>
          </div>
          <div className="hidden items-center gap-3 font-mono sm:flex">
            <span>&uarr;&darr; navigate</span>
            <span>&crarr; jump</span>
            <span>esc close</span>
          </div>
        </div>
      </div>
    </div>
  );
}
