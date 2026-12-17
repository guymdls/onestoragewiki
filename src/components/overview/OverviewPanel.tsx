import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  GitBranch,
  Layers,
  MousePointerClick,
  Play,
  ZoomIn,
} from 'lucide-react';
import type { BusLink, Entity, Flow } from '../../schema/atlas';
import { PLANE_META, planeColor } from '../shell/planeMeta';
import { deriveOverview } from './deriveOverview';

export interface OverviewPanelProps {
  entities: Entity[];
  buses?: BusLink[];
  flows?: Flow[];
  /** Brand name shown as the heading. */
  title?: string;
  /** Override for the one-paragraph purpose statement. */
  description?: string;
  /** Drill into a top-level domain (zoom the canvas to it). */
  onDrillIn: (entityId: string) => void;
  /** Start a guided flow. When omitted the "Start here" section is hidden. */
  onStartFlow?: (flowId: string) => void;
  /** Number of "Start here" flows to suggest. */
  starterCount?: number;
  /** Specs shown before "Show all". */
  specLimit?: number;
}

const DEFAULT_DESCRIPTION =
  'An interactive, citation-backed map of the storage stack — from host software through the interconnect and controller down to the media, plus the management and security paths around them. Explore the topology as isometric zones, drill into any block, and replay protocol flows step by step with live queue, register and mapping state next to the exact specification sections behind each step.';

function SectionTitle({ icon: Icon, children }: { icon: typeof Layers; children: ReactNode }) {
  return (
    <h3 className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
      <Icon className="h-3 w-3" />
      <span>{children}</span>
    </h3>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center dark:border-slate-800 dark:bg-slate-900/70">
      <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {value}
      </div>
      <div className="text-[10px] text-slate-500 dark:text-slate-400">{label}</div>
    </div>
  );
}

export function OverviewPanel({
  entities,
  buses = [],
  flows = [],
  title = 'Storage Protocol Atlas',
  description = DEFAULT_DESCRIPTION,
  onDrillIn,
  onStartFlow,
  starterCount = 4,
  specLimit = 6,
}: OverviewPanelProps) {
  const [showAllSpecs, setShowAllSpecs] = useState(false);

  const data = useMemo(
    () => deriveOverview(entities, buses, flows, starterCount),
    [entities, buses, flows, starterCount],
  );

  const entityById = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);

  const visibleSpecs = showAllSpecs ? data.specs : data.specs.slice(0, specLimit);
  const maxCitations = data.specs[0]?.citations ?? 1;

  return (
    <div className="space-y-5">
      {/* Purpose */}
      <section className="space-y-2.5 rounded-xl border border-blue-500/25 bg-gradient-to-br from-blue-50 to-white p-3.5 dark:border-blue-400/20 dark:from-blue-950/40 dark:to-slate-900/60">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Welcome to {title}
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{description}</p>
        <div className="grid grid-cols-4 gap-1.5">
          <Stat value={data.domains.length} label="domains" />
          <Stat value={data.totals.entities} label="blocks" />
          <Stat value={data.totals.flows} label="flows" />
          <Stat value={data.totals.citations} label="citations" />
        </div>
        <ol className="space-y-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
          <li className="flex items-start gap-1.5">
            <MousePointerClick className="mt-0.5 h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" />
            <span>
              <strong className="font-semibold text-slate-800 dark:text-slate-100">Click</strong> a
              block or link to inspect it;{' '}
              <strong className="font-semibold text-slate-800 dark:text-slate-100">
                double-click
              </strong>{' '}
              a zone (or pick a domain below) to drill in.
            </span>
          </li>
          <li className="flex items-start gap-1.5">
            <Play className="mt-0.5 h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" />
            <span>
              <strong className="font-semibold text-slate-800 dark:text-slate-100">
                Start a flow
              </strong>{' '}
              to watch a protocol sequence step by step — press{' '}
              <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px] dark:border-slate-600 dark:bg-slate-800">
                ?
              </kbd>{' '}
              for shortcuts.
            </span>
          </li>
        </ol>
      </section>

      {/* Domains */}
      {data.domains.length > 0 && (
        <section className="space-y-2">
          <SectionTitle icon={Layers}>Domains ({data.domains.length})</SectionTitle>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {data.domains.map((d) => (
              <button
                key={d.entity.id}
                type="button"
                onClick={() => onDrillIn(d.entity.id)}
                className="group flex min-w-0 flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-blue-500"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden
                    className="h-3 w-3 shrink-0 rounded-sm"
                    style={{ backgroundColor: d.entity.zoneColor }}
                  />
                  <span className="min-w-0 flex-1 truncate font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {d.entity.name}
                  </span>
                  <ZoomIn className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                </div>
                {d.entity.summary && (
                  <p className="line-clamp-2 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                    {d.entity.summary}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">
                    {d.childCount} sub-component{d.childCount === 1 ? '' : 's'}
                  </span>
                  {d.flowCount > 0 && (
                    <span className="font-mono tabular-nums">
                      · {d.flowCount} flow{d.flowCount === 1 ? '' : 's'}
                    </span>
                  )}
                  {d.planes.length > 0 && (
                    <span className="ml-auto flex items-center gap-0.5">
                      {d.planes.map((p) => (
                        <span
                          key={p}
                          title={PLANE_META[p].label}
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: planeColor(p) }}
                        />
                      ))}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Start here */}
      {onStartFlow && data.starters.length > 0 && (
        <section className="space-y-2">
          <SectionTitle icon={Play}>Start here — guided flows</SectionTitle>
          <div className="space-y-1.5">
            {data.starters.map((s, idx) => {
              const domainLabels = s.domainIds
                .map((id) => entityById.get(id))
                .filter((e): e is Entity => Boolean(e))
                .slice(0, 3);
              return (
                <button
                  key={s.flow.id}
                  type="button"
                  onClick={() => onStartFlow(s.flow.id)}
                  className="group flex w-full min-w-0 items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-blue-500 dark:hover:bg-blue-950/30"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 font-mono text-[11px] font-semibold tabular-nums text-white">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {s.flow.title}
                      </span>
                    </div>
                    {s.flow.summary && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                        {s.flow.summary}
                      </p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {s.stepCount} steps
                      </span>
                      {s.branchCount > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/10 px-1.5 py-0.5 font-mono tabular-nums text-amber-800 dark:text-amber-300">
                          <GitBranch className="h-2.5 w-2.5" />
                          {s.branchCount}
                        </span>
                      )}
                      {domainLabels.map((e) => (
                        <span
                          key={e.id}
                          className="inline-flex max-w-[140px] items-center gap-1 truncate rounded border border-slate-200 px-1.5 py-0.5 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                        >
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: e.zoneColor }}
                          />
                          <span className="truncate">{e.shortLabel || e.name}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                  <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Specs covered */}
      {data.specs.length > 0 && (
        <section className="space-y-2">
          <SectionTitle icon={BookOpen}>Specs covered ({data.specs.length})</SectionTitle>
          <ul className="space-y-1">
            {visibleSpecs.map((spec) => (
              <li
                key={spec.name}
                title={
                  spec.aliases.length > 0 ? `Also cited as:\n${spec.aliases.join('\n')}` : spec.name
                }
                className="relative overflow-hidden rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/70"
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 bg-blue-500/10 dark:bg-blue-400/10"
                  style={{ width: `${Math.max(4, (spec.citations / maxCitations) * 100)}%` }}
                />
                <div className="relative flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[11px] font-medium text-slate-800 dark:text-slate-200">
                    {spec.name}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                    {spec.citations}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {data.specs.length > specLimit && (
            <button
              type="button"
              onClick={() => setShowAllSpecs((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline dark:text-blue-300"
            >
              {showAllSpecs ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              {showAllSpecs ? 'Show fewer' : `Show all ${data.specs.length}`}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
