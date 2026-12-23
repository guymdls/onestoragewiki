import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Cpu,
  FileCode2,
  FlaskConical,
  GitBranch,
  Layers,
  SlidersHorizontal,
  Terminal,
  Zap,
} from 'lucide-react';
import type { ResolvedStackProfile } from '../../lib/stackConfigurator';
import type { ThemeMode } from '../../lib/theme';
import type {
  EngineeringWorkbench,
  Entity,
  Flow,
  WorkbenchStackSyncRule,
  WorkbenchTeamPersona,
} from '../../schema/atlas';
import { SpecRichText } from '../shell/SpecRichText';
import { CommandNegativeTesterView } from './CommandNegativeTesterView';
import { EeBoardPowerPlpView } from './EeBoardPowerPlpView';
import { ParallelArrayArenaView } from './ParallelArrayArenaView';
import { ProvenanceBadge, type WorkbenchViewProps } from './ProvenanceBadge';
import { SpecLogStateMachineView } from './SpecLogStateMachineView';

export type { WorkbenchViewProps } from './ProvenanceBadge';

export interface WorkbenchShellProps {
  workbenches: EngineeringWorkbench[];
  activeWorkbenchId: string | null;
  theme: ThemeMode;
  stackMode: 'atlas' | 'custom';
  stackProfile: ResolvedStackProfile | null;
  entities: Entity[];
  flows: Flow[];
  onSelectWorkbench: (workbenchId: string) => void;
  onBackToMap: () => void;
  onNavigateToEntity: (entityId: string) => void;
  onStartFlow: (flowId: string) => void;
  onOpenStackBuilder?: () => void;
}

const PERSONA_META: Record<
  WorkbenchTeamPersona,
  {
    accentHex: string;
    activeClass: string;
    badgeClass: string;
    Icon: typeof Cpu;
  }
> = {
  'workload-test': {
    accentHex: '#0284C7',
    activeClass:
      'border-sky-500/55 bg-sky-50 text-sky-900 shadow-xs dark:border-sky-400/55 dark:bg-sky-950/55 dark:text-sky-100',
    badgeClass:
      'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200',
    Icon: Terminal,
  },
  'firmware-spec': {
    accentHex: '#7C3AED',
    activeClass:
      'border-violet-500/55 bg-violet-50 text-violet-900 shadow-xs dark:border-violet-400/55 dark:bg-violet-950/55 dark:text-violet-100',
    badgeClass:
      'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-200',
    Icon: FileCode2,
  },
  'device-nand': {
    accentHex: '#059669',
    activeClass:
      'border-emerald-500/55 bg-emerald-50 text-emerald-900 shadow-xs dark:border-emerald-400/55 dark:bg-emerald-950/55 dark:text-emerald-100',
    badgeClass:
      'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200',
    Icon: Cpu,
  },
  'physical-ee': {
    accentHex: '#D97706',
    activeClass:
      'border-amber-500/55 bg-amber-50 text-amber-950 shadow-xs dark:border-amber-400/55 dark:bg-amber-950/55 dark:text-amber-100',
    badgeClass:
      'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200',
    Icon: Zap,
  },
};

const FIRST_PRINCIPLES_STEPS = [
  {
    key: 'problem' as const,
    num: '1',
    label: 'Problem',
    accentClass:
      'border-rose-500/30 bg-rose-50/60 dark:border-rose-400/25 dark:bg-rose-950/25',
    pillClass:
      'bg-rose-600 text-white dark:bg-rose-500',
  },
  {
    key: 'physicalBottleneck' as const,
    num: '2',
    label: 'Physical Bottleneck',
    accentClass:
      'border-amber-500/30 bg-amber-50/60 dark:border-amber-400/25 dark:bg-amber-950/25',
    pillClass:
      'bg-amber-600 text-white dark:bg-amber-500',
  },
  {
    key: 'mechanism' as const,
    num: '3',
    label: 'Mechanism',
    accentClass:
      'border-sky-500/30 bg-sky-50/60 dark:border-sky-400/25 dark:bg-sky-950/25',
    pillClass:
      'bg-sky-600 text-white dark:bg-sky-500',
  },
  {
    key: 'specConstruct' as const,
    num: '4',
    label: 'Spec Construct',
    accentClass:
      'border-emerald-500/30 bg-emerald-50/60 dark:border-emerald-400/25 dark:bg-emerald-950/25',
    pillClass:
      'bg-emerald-600 text-white dark:bg-emerald-500',
  },
];

export function matchWorkbenchStackSyncRules(
  workbench: EngineeringWorkbench,
  stackMode: 'atlas' | 'custom',
  stackProfile: ResolvedStackProfile | null,
): Array<{
  rule: WorkbenchStackSyncRule;
  layerShortTitle: string;
  optionShortLabel: string;
}> {
  if (
    stackMode !== 'custom' ||
    !stackProfile ||
    !workbench.stackSyncRules ||
    workbench.stackSyncRules.length === 0
  ) {
    return [];
  }
  const selectedByLayer = new Map(
    stackProfile.selectedOptions.map((item) => [item.layer.id, item]),
  );
  const matched: Array<{
    rule: WorkbenchStackSyncRule;
    layerShortTitle: string;
    optionShortLabel: string;
  }> = [];

  for (const rule of workbench.stackSyncRules) {
    const sel = selectedByLayer.get(rule.layerId);
    if (sel && sel.option.id === rule.optionId) {
      matched.push({
        rule,
        layerShortTitle: sel.layer.shortTitle,
        optionShortLabel: sel.option.shortLabel,
      });
    }
  }
  return matched;
}

export function WorkbenchShell({
  workbenches,
  activeWorkbenchId,
  theme,
  stackMode,
  stackProfile,
  entities,
  flows,
  onSelectWorkbench,
  onBackToMap,
  onNavigateToEntity,
  onStartFlow,
  onOpenStackBuilder,
}: WorkbenchShellProps) {
  const [firstPrinciplesOpen, setFirstPrinciplesOpen] = useState(true);

  const orderedWorkbenches = useMemo(
    () =>
      [...workbenches].sort(
        (a, b) => a.order - b.order || a.id.localeCompare(b.id),
      ),
    [workbenches],
  );

  const activeWorkbench = useMemo(
    () =>
      orderedWorkbenches.find((wb) => wb.id === activeWorkbenchId) ??
      orderedWorkbenches[0] ??
      null,
    [orderedWorkbenches, activeWorkbenchId],
  );

  const entityById = useMemo(
    () => new Map(entities.map((e) => [e.id, e])),
    [entities],
  );
  const flowById = useMemo(
    () => new Map(flows.map((f) => [f.id, f])),
    [flows],
  );

  const matchedStackRules = useMemo(
    () =>
      activeWorkbench
        ? matchWorkbenchStackSyncRules(activeWorkbench, stackMode, stackProfile)
        : [],
    [activeWorkbench, stackMode, stackProfile],
  );

  const anchorEntities = useMemo(() => {
    if (!activeWorkbench) return [];
    return activeWorkbench.anchorEntityIds
      .map((id) => entityById.get(id))
      .filter((ent): ent is Entity => Boolean(ent));
  }, [activeWorkbench, entityById]);

  const relatedFlows = useMemo(() => {
    if (!activeWorkbench?.relatedFlowIds) return [];
    return activeWorkbench.relatedFlowIds
      .map((id) => flowById.get(id))
      .filter((flow): flow is Flow => Boolean(flow));
  }, [activeWorkbench, flowById]);

  if (!activeWorkbench) {
    return (
      <div
        data-workbench-shell="true"
        className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center dark:bg-[#070B14]"
      >
        <FlaskConical className="h-8 w-8 text-slate-400" />
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No 3D Engineering Labs Loaded
          </h2>
          <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
            Register workbench definitions under <code className="font-mono">src/registry/workbenches/*.ts</code> to enable specialized team labs.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToMap}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
        >
          <span>Back to 3D Map</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  const activePersonaMeta = PERSONA_META[activeWorkbench.teamPersona];

  const renderWorkbenchView = () => {
    const commonProps = {
      theme,
      stackProfile: stackMode === 'custom' ? stackProfile : null,
      onNavigateToEntity,
      onStartFlow,
    };

    switch (activeWorkbench.kind) {
      case 'parallel-array-arena': {
        const props: WorkbenchViewProps<typeof activeWorkbench> = {
          workbench: activeWorkbench,
          ...commonProps,
        };
        return <ParallelArrayArenaView key={activeWorkbench.id} {...props} />;
      }
      case 'command-negative-tester': {
        const props: WorkbenchViewProps<typeof activeWorkbench> = {
          workbench: activeWorkbench,
          ...commonProps,
        };
        return <CommandNegativeTesterView key={activeWorkbench.id} {...props} />;
      }
      case 'spec-log-statemachine': {
        const props: WorkbenchViewProps<typeof activeWorkbench> = {
          workbench: activeWorkbench,
          ...commonProps,
        };
        return <SpecLogStateMachineView key={activeWorkbench.id} {...props} />;
      }
      case 'ee-board-power-plp': {
        const props: WorkbenchViewProps<typeof activeWorkbench> = {
          workbench: activeWorkbench,
          ...commonProps,
        };
        return <EeBoardPowerPlpView key={activeWorkbench.id} {...props} />;
      }
    }
  };

  return (
    <div
      data-workbench-shell="true"
      data-active-workbench={activeWorkbench.id}
      data-active-workbench-kind={activeWorkbench.kind}
      className="flex h-full w-full flex-col overflow-hidden bg-slate-50/95 dark:bg-[#070B14]"
    >
      {/* (a) Top 4-Team Lab Switcher + Custom Stack Sync Badge + Back to 3D Map */}
      <div className="shrink-0 border-b border-slate-200/90 bg-white/95 px-3 py-2 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Dynamic Multi-Team Lab Switcher */}
          <div
            role="tablist"
            aria-label="Specialized 3D engineering labs"
            className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0"
          >
            {orderedWorkbenches.map((wb) => {
              const isActive = wb.id === activeWorkbench.id;
              const meta = PERSONA_META[wb.teamPersona];
              const Icon = meta.Icon;
              const syncCount = matchWorkbenchStackSyncRules(
                wb,
                stackMode,
                stackProfile,
              ).length;
              return (
                <button
                  key={wb.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-workbench-tab={wb.id}
                  onClick={() => onSelectWorkbench(wb.id)}
                  title={`${wb.teamLabel}: ${wb.title}`}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all ${
                    isActive
                      ? meta.activeClass
                      : 'border-slate-200/90 bg-slate-50/75 text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  <Icon
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: isActive ? meta.accentHex : undefined }}
                  />
                  <span className="whitespace-nowrap">{wb.shortTitle}</span>
                  {syncCount > 0 && (
                    <span
                      title="Synced with active Custom Stack"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500 dark:bg-indigo-400"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Controls: Active Stack Sync Badge + Back to 3D Map */}
          <div className="flex shrink-0 items-center gap-2">
            {matchedStackRules.length > 0 && (
              <button
                type="button"
                data-workbench-stack-sync="true"
                onClick={onOpenStackBuilder}
                title={matchedStackRules
                  .map(
                    (m) =>
                      `${m.layerShortTitle}: ${m.optionShortLabel} — ${m.rule.syncNote}`,
                  )
                  .join('\n')}
                className="inline-flex max-w-[260px] cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 transition hover:bg-indigo-100 dark:border-indigo-400/40 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-950/85"
              >
                <SlidersHorizontal className="h-3 w-3 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <span className="truncate">
                  Stack Sync: {matchedStackRules[0].optionShortLabel}
                  {matchedStackRules.length > 1
                    ? ` +${matchedStackRules.length - 1}`
                    : ''}
                </span>
              </button>
            )}

            <button
              type="button"
              data-workbench-back-to-map="true"
              onClick={onBackToMap}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-200"
            >
              <span>Back to 3D Map</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Lab Body: Header + First-Principles Strip + Active Specialized View */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* (b) Workbench Identity Banner + Collapsible First-Principles Strip */}
        <div className="border-b border-slate-200/80 bg-white/80 px-4 py-3 dark:border-slate-800/90 dark:bg-[#0B1120]/70 sm:px-5">
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${activePersonaMeta.badgeClass}`}
                >
                  {activeWorkbench.teamLabel}
                </span>
                <ProvenanceBadge provenance={activeWorkbench.provenance} />
              </div>

              <h1 className="font-display text-base font-bold tracking-tight text-slate-950 dark:text-white sm:text-lg">
                {activeWorkbench.title}
              </h1>
              <p className="max-w-4xl text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <SpecRichText text={activeWorkbench.tagline} />
              </p>

              {/* Active Stack Sync Explanation Banner (if matched) */}
              {matchedStackRules.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-indigo-700 dark:text-indigo-300">
                  <SlidersHorizontal className="h-3 w-3 shrink-0" />
                  <span className="font-medium">
                    Synced from Custom Stack ({matchedStackRules[0].layerShortTitle}:{' '}
                    <strong>{matchedStackRules[0].optionShortLabel}</strong>) —{' '}
                    <SpecRichText text={matchedStackRules[0].rule.syncNote} />
                  </span>
                </div>
              )}
            </div>

            {/* Anchor 3D Map Entity Pills + Related Flows + First-Principles Toggle */}
            <div className="flex flex-wrap items-center gap-1.5">
              {anchorEntities.slice(0, 3).map((ent) => (
                <button
                  key={ent.id}
                  type="button"
                  onClick={() => onNavigateToEntity(ent.id)}
                  title={`Locate ${ent.name} on 3D Architecture Map`}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200/90 bg-white px-2 py-1 font-mono text-[10px] font-semibold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-200"
                >
                  <Layers className="h-2.5 w-2.5 shrink-0 text-blue-600 dark:text-blue-400" />
                  <span className="max-w-[120px] truncate">{ent.shortLabel || ent.name}</span>
                </button>
              ))}

              {relatedFlows.slice(0, 2).map((flow) => (
                <button
                  key={flow.id}
                  type="button"
                  onClick={() => onStartFlow(flow.id)}
                  title={`Launch guided protocol flow: ${flow.title}`}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-blue-500/35 bg-blue-50/80 px-2 py-1 font-mono text-[10px] font-semibold text-blue-700 transition hover:bg-blue-600 hover:text-white dark:border-blue-400/35 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-500 dark:hover:text-white"
                >
                  <GitBranch className="h-2.5 w-2.5 shrink-0" />
                  <span className="max-w-[140px] truncate">{flow.title}</span>
                </button>
              ))}

              <button
                type="button"
                aria-expanded={firstPrinciplesOpen}
                onClick={() => setFirstPrinciplesOpen((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-100/80 px-2 py-1 font-mono text-[10px] font-semibold text-slate-700 transition hover:bg-slate-200/80 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <BookOpen className="h-3 w-3 shrink-0" />
                <span>First Principles</span>
                {firstPrinciplesOpen ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>

          {/* Collapsible 4-Step First-Principles Learning Strip */}
          {firstPrinciplesOpen && (
            <div
              data-workbench-first-principles="true"
              className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4"
            >
              {FIRST_PRINCIPLES_STEPS.map((step, idx) => (
                <div
                  key={step.key}
                  className={`relative rounded-xl border p-2.5 ${step.accentClass}`}
                >
                  <div className="mb-1 flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full font-mono text-[9.5px] font-bold ${step.pillClass}`}
                      >
                        {step.num}
                      </span>
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        {step.label}
                      </span>
                    </div>
                    {idx < FIRST_PRINCIPLES_STEPS.length - 1 && (
                      <ArrowRight
                        aria-hidden="true"
                        className="hidden h-3 w-3 shrink-0 text-slate-400 xl:block"
                      />
                    )}
                  </div>
                  <p className="text-[11.5px] leading-snug text-slate-700 dark:text-slate-200">
                    <SpecRichText text={activeWorkbench.firstPrinciples[step.key]} />
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* (c) Specialized Team Workbench Canvas / Interactive Engine */}
        <div className="p-3 sm:p-4">{renderWorkbenchView()}</div>
      </div>
    </div>
  );
}
