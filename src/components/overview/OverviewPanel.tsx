import { useCallback, useMemo, type ReactNode } from 'react';
import { ArrowRight, Compass, Layers, Play } from 'lucide-react';
import type { BusLink, Entity, Flow } from '../../schema/atlas';
import { useAtlasStore } from '../../store/atlasStore';
import { deriveOverview } from './deriveOverview';

export interface OverviewPanelProps {
  entities: Entity[];
  buses?: BusLink[];
  flows?: Flow[];
  /** Brand name shown as the heading. */
  title?: string;
  /** Override for the concise summary statement. */
  description?: string;
  /** Select a top-level domain to highlight and inspect it without zooming in. */
  onSelectEntity?: (entityId: string) => void;
  /** Drill into a top-level domain (zoom the canvas directly into it). */
  onDrillIn: (entityId: string) => void;
  /** Retained for backward compatibility. */
  onSelectBus?: (busId: string) => void;
  /** Start a guided flow. When omitted the quick-start flows section is hidden. */
  onStartFlow?: (flowId: string) => void;
  /** Number of diverse quick-start flows to display. Defaults to 5. */
  starterCount?: number;
  /** Retained for backward compatibility. */
  interconnectLimit?: number;
  /** Retained for backward compatibility. */
  specLimit?: number;
}

const DEFAULT_DESCRIPTION =
  'Interactive 3D map of the storage stack. Click any subsystem to inspect its specs, use the drill arrow to zoom inside, or launch a live flow.';

/** Derive a concise uppercase monospace tag dynamically from an entity's category. */
function formatDomainCodeTag(entity: Entity): string {
  const cleaned = entity.category
    .replace(/[-_]?root$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return (cleaned || entity.category).toUpperCase();
}

/** Derive a concise architectural layer badge strictly from `entity.layerKind`. */
function getLayerBadgeMeta(entity: Entity): { label: string; className: string } {
  switch (entity.layerKind) {
    case 'physical-chassis':
      return {
        label: 'PHYSICAL',
        className:
          'border border-slate-300/80 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
      };
    case 'physical-interconnect':
      return {
        label: 'FABRIC',
        className:
          'border border-amber-300/80 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-300',
      };
    case 'software-plane':
      return {
        label: 'SOFTWARE',
        className:
          'border border-dashed border-sky-400/80 bg-sky-50 text-sky-700 dark:border-sky-500/60 dark:bg-sky-950/40 dark:text-sky-300',
      };
    case 'protocol-plane':
      return {
        label: 'PROTOCOL',
        className:
          'border border-dashed border-blue-400/80 bg-blue-50 text-blue-700 dark:border-blue-500/60 dark:bg-blue-950/40 dark:text-blue-300',
      };
    case 'logical-plane':
      return {
        label: 'LOGICAL',
        className:
          'border border-dashed border-emerald-400/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-emerald-300',
      };
    case 'compliance-plane':
      return {
        label: 'SPEC',
        className:
          'border border-dashed border-violet-400/80 bg-violet-50 text-violet-700 dark:border-violet-500/60 dark:bg-violet-950/40 dark:text-violet-300',
      };
    default:
      return {
        label: formatDomainCodeTag(entity),
        className: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
      };
  }
}

function SectionHeading({
  icon: Icon,
  children,
  hint,
}: {
  icon: typeof Layers;
  children: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-0.5">
      <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <Icon className="h-3 w-3 shrink-0" />
        <span>{children}</span>
      </h3>
      {hint}
    </div>
  );
}

function MetricPill({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-lg border border-slate-200/90 bg-white px-1.5 py-1 text-center dark:border-slate-800 dark:bg-slate-950/60">
      <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {value}
      </div>
      <div className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
    </div>
  );
}

export function OverviewPanel({
  entities,
  buses = [],
  flows = [],
  title = 'Storage Protocol Atlas',
  description = DEFAULT_DESCRIPTION,
  onSelectEntity,
  onDrillIn,
  onStartFlow,
  starterCount = 5,
}: OverviewPanelProps) {
  const data = useMemo(
    () => deriveOverview(entities, buses, flows, starterCount),
    [entities, buses, flows, starterCount],
  );

  const entityById = useMemo(
    () => new Map(entities.map((e) => [e.id, e])),
    [entities],
  );

  const orderedDomains = useMemo(
    () =>
      [...data.domains].sort(
        (a, b) =>
          (a.entity.elevationTier ?? 0) - (b.entity.elevationTier ?? 0) ||
          (a.entity.layoutTier ?? 99) - (b.entity.layoutTier ?? 99) ||
          a.entity.name.localeCompare(b.entity.name),
      ),
    [data.domains],
  );

  const { physicalDomains, elevatedDomains } = useMemo(() => {
    const physical = orderedDomains.filter((d) => (d.entity.elevationTier ?? 0) === 0);
    const elevated = orderedDomains.filter((d) => (d.entity.elevationTier ?? 0) >= 1);
    return { physicalDomains: physical, elevatedDomains: elevated };
  }, [orderedDomains]);

  const hasElevationGroups = physicalDomains.length > 0 && elevatedDomains.length > 0;

  const handleSelectDomain = useCallback(
    (entityId: string) => {
      if (onSelectEntity) {
        onSelectEntity(entityId);
        return;
      }
      useAtlasStore.getState().selectEntity(entityId);
    },
    [onSelectEntity],
  );

  return (
    <div className="space-y-4">
      {/* Compact Welcome Card + 4-Pill Metrics Row */}
      <section className="space-y-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/65">
        <div className="flex items-center gap-1.5">
          <Compass className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
          <h2 className="truncate font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h2>
        </div>

        <p className="line-clamp-2 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
          {description}
        </p>

        <div className="grid grid-cols-4 gap-1.5">
          <MetricPill value={data.domains.length} label="domains" />
          <MetricPill value={data.totals.entities} label="blocks" />
          <MetricPill value={data.totals.buses} label="links" />
          <MetricPill value={data.totals.flows} label="flows" />
        </div>
      </section>

      {/* Subsystem Directory */}
      {orderedDomains.length > 0 && (
        <section className="space-y-2">
          <SectionHeading
            icon={Layers}
            hint={
              <span className="font-mono text-[9.5px] text-slate-400 dark:text-slate-500">
                Click to inspect
              </span>
            }
          >
            Subsystem Directory
          </SectionHeading>

          {(() => {
            const renderDomainRow = (d: (typeof orderedDomains)[number]) => {
              const badge = getLayerBadgeMeta(d.entity);
              const label = d.entity.shortLabel || d.entity.name;
              const isFloatingLayer = (d.entity.elevationTier ?? 0) >= 1;
              return (
                <div
                  key={d.entity.id}
                  className={`group flex items-center gap-1 rounded-lg border transition-colors hover:border-blue-400/80 hover:bg-blue-50/35 dark:hover:border-blue-500/70 dark:hover:bg-blue-950/25 ${
                    isFloatingLayer
                      ? 'border-dashed border-slate-300/90 bg-slate-50/60 dark:border-slate-700/90 dark:bg-slate-900/50'
                      : 'border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900/75'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectDomain(d.entity.id)}
                    title={`${d.entity.name} — click to select & inspect`}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-l-lg px-2.5 py-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                  >
                    <span
                      aria-hidden
                      className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/15"
                      style={{ backgroundColor: d.entity.zoneColor }}
                    />
                    <span className="min-w-0 flex-1 truncate font-display text-xs font-semibold text-slate-900 transition-colors group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
                      {label}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-wider ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    <span
                      className="shrink-0 font-mono text-[10px] font-medium tabular-nums text-slate-400 dark:text-slate-500"
                      title={`${d.descendantCount} sub-components`}
                    >
                      {d.descendantCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDrillIn(d.entity.id)}
                    aria-label={`Drill into ${d.entity.name}`}
                    title={`Drill into ${label}`}
                    className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-transparent text-slate-400 transition-all hover:border-blue-600 hover:bg-blue-600 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 group-hover:border-slate-200/90 group-hover:text-blue-600 dark:text-slate-500 dark:group-hover:border-slate-700 dark:group-hover:text-blue-400 dark:hover:border-blue-500 dark:hover:bg-blue-500 dark:hover:text-white"
                  >
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </div>
              );
            };

            if (!hasElevationGroups) {
              return <div className="space-y-1">{orderedDomains.map(renderDomainRow)}</div>;
            }

            return (
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      PHYSICAL HARDWARE (Z=0)
                    </span>
                    <span className="font-mono text-[9px] tabular-nums text-slate-400 dark:text-slate-500">
                      {physicalDomains.length}
                    </span>
                  </div>
                  {physicalDomains.map(renderDomainRow)}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                      PROTOCOL, LOGICAL &amp; SPEC LAYERS (Z+1 / Z+2)
                    </span>
                    <span className="font-mono text-[9px] tabular-nums text-slate-400 dark:text-slate-500">
                      {elevatedDomains.length}
                    </span>
                  </div>
                  {elevatedDomains.map(renderDomainRow)}
                </div>
              </div>
            );
          })()}
        </section>
      )}

      {/* Quick-Start Protocol Flows */}
      {onStartFlow && data.starters.length > 0 && (
        <section className="space-y-1.5">
          <SectionHeading
            icon={Play}
            hint={
              <span className="font-mono text-[9.5px] tabular-nums text-slate-400 dark:text-slate-500">
                Top {data.starters.length} of {data.totals.flows}
              </span>
            }
          >
            Quick-Start Protocol Flows
          </SectionHeading>

          <div className="space-y-1">
            {data.starters.map((s) => {
              const touchedDots = s.domainIds
                .map((id) => entityById.get(id))
                .filter((e): e is Entity => Boolean(e))
                .slice(0, 4);

              return (
                <button
                  key={s.flow.id}
                  type="button"
                  onClick={() => onStartFlow(s.flow.id)}
                  title={s.flow.summary || s.flow.title}
                  className="group flex w-full min-w-0 items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-2.5 py-2 text-left transition-colors hover:border-blue-400/80 hover:bg-blue-50/45 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-800 dark:bg-slate-900/75 dark:hover:border-blue-500/70 dark:hover:bg-blue-950/30"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-600 group-hover:text-white dark:bg-blue-950/60 dark:text-blue-400 dark:group-hover:bg-blue-500 dark:group-hover:text-white">
                    <Play className="h-3 w-3 translate-x-[0.5px] fill-current" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-xs font-semibold text-slate-900 transition-colors group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
                      {s.flow.title}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      {touchedDots.length > 0 && (
                        <span className="flex items-center gap-0.5" aria-hidden>
                          {touchedDots.map((ent) => (
                            <span
                              key={ent.id}
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: ent.zoneColor }}
                            />
                          ))}
                        </span>
                      )}
                      {s.flow.domain && (
                        <span className="truncate font-mono text-[9.5px] text-slate-500 dark:text-slate-400">
                          {s.flow.domain}
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {s.stepCount} {s.stepCount === 1 ? 'step' : 'steps'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
