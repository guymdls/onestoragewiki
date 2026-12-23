import { useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  GitBranch,
  GitCompare,
  Info,
  Layers,
  LayoutGrid,
  Moon,
  Search,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { Entity, Flow, PlaneId } from '../../schema/atlas';
import { buildEntityHierarchy } from './interconnectMeta';
import { PlaneLegendList, WireAndTraceLegend } from './PlaneLegend';
import { ShortcutHelpPopover } from './ShortcutHelp';
import { usePopover } from './usePopover';

export interface TopBarProps {
  title?: string;
  /** Optional link back to a parent site (e.g. portfolio hub), rendered at the far left. */
  homeHref?: string;
  /** Label for the home link. Defaults to "Hub". */
  homeLabel?: string;
  entities: Entity[];
  flows: Flow[];
  zoomEntityId: string | null;
  onZoomChange: (entityId: string | null) => void;
  /** Retained for backward-compatibility; live plane filtering lives in CAD Studio. */
  activePlanes: PlaneId[];
  /** Retained for backward-compatibility; live plane filtering lives in CAD Studio. */
  onTogglePlane: (plane: PlaneId) => void;
  activeFlowId: string | null;
  compareFlowId: string | null;
  compareEnabled: boolean;
  onOpenFlowPicker: () => void;
  onToggleCompare: () => void;
  onOpenComparePicker?: () => void;
  onSelectCompareFlow?: (flowId: string | null) => void;
  viewMode: 'iso' | 'workbench' | 'micro';
  onViewModeChange: (mode: 'iso' | 'workbench' | 'micro') => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenSearch: () => void;
  /** Optional browser-style navigation history controls. */
  canGoBack?: boolean;
  canGoForward?: boolean;
  onGoBack?: () => void;
  onGoForward?: () => void;
  /** Optional Stack Builder pill next to Flows. */
  hasStackConfigurator?: boolean;
  stackMode?: 'atlas' | 'custom';
  stackDecidedCount?: number;
  stackTotalLayers?: number;
  stackBuilderOpen?: boolean;
  onOpenStackBuilder?: () => void;
}

/** Compact right-aligned Visual Legend icon + popover, matching ShortcutHelpPopover. */
function CompactPlaneLegendButton({
  theme,
  className = '',
}: {
  theme: 'light' | 'dark';
  className?: string;
}) {
  const { open, toggle, ref } = usePopover<HTMLDivElement>();

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Visual legend: wires, I/O trace and planes"
        title="Wires, I/O trace & semantic plane legend (L toggles canvas legend)"
        className={`inline-flex items-center justify-center rounded-lg border p-1.5 transition-colors ${
          open
            ? 'border-slate-400 bg-slate-100 text-slate-900 dark:border-slate-500 dark:bg-slate-800 dark:text-white'
            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
        }`}
      >
        <Info className="h-4 w-4" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Visual legend: wires, I/O trace and semantic planes"
          className="fixed left-3 right-3 z-50 mt-2 max-h-[78vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-[#0F172A] sm:absolute sm:left-auto sm:right-0 sm:w-[332px]"
        >
          <WireAndTraceLegend theme={theme} />

          <div className="mt-3 border-t border-slate-200 pt-2.5 dark:border-slate-800">
            <div className="mb-1.5 font-display text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Semantic Planes
            </div>
            <PlaneLegendList compact />
          </div>

          <p className="mt-3 border-t border-slate-200 pt-2 text-[11px] leading-snug text-slate-600 dark:border-slate-800 dark:text-slate-300">
            Press <kbd className="rounded border border-slate-300 bg-slate-50 px-1 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">L</kbd> to toggle the on-canvas legend, or filter live planes
            inside <span className="font-semibold text-slate-800 dark:text-slate-100">CAD Studio</span>.
          </p>
        </div>
      )}
    </div>
  );
}

export function TopBar({
  title = 'Storage Protocol Atlas',
  homeHref,
  homeLabel = 'Hub',
  entities,
  flows,
  zoomEntityId,
  onZoomChange,
  activeFlowId,
  compareFlowId,
  compareEnabled,
  onOpenFlowPicker,
  onToggleCompare,
  onOpenComparePicker,
  onSelectCompareFlow,
  viewMode,
  onViewModeChange,
  theme,
  onToggleTheme,
  onOpenSearch,
  canGoBack = false,
  canGoForward = false,
  onGoBack,
  onGoForward,
  hasStackConfigurator = false,
  stackMode = 'atlas',
  stackDecidedCount = 0,
  stackTotalLayers = 0,
  stackBuilderOpen = false,
  onOpenStackBuilder,
}: TopBarProps) {
  const domainMenu = usePopover<HTMLDivElement>();
  const backEnabled = Boolean(canGoBack && onGoBack);
  const forwardEnabled = Boolean(canGoForward && onGoForward);

  useEffect(() => {
    domainMenu.close();
  }, [zoomEntityId, domainMenu.close]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenSearch();
        return;
      }

      if (!isTyping && e.key === '/') {
        e.preventDefault();
        onOpenSearch();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenSearch]);

  const hierarchy = useMemo(() => buildEntityHierarchy(entities), [entities]);
  const entityById = hierarchy.entityById;

  const rootDomains = useMemo(() => {
    const roots = entities.filter((e) => e.parentId === null);
    return [...roots].sort((a, b) => (a.layoutTier ?? 99) - (b.layoutTier ?? 99));
  }, [entities]);

  const breadcrumbs = useMemo(() => {
    const chain: Entity[] = [];
    const visited = new Set<string>();
    let currentId: string | null = zoomEntityId;
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const found = entityById.get(currentId);
      if (!found) break;
      chain.unshift(found);
      currentId = found.parentId;
    }
    return chain;
  }, [zoomEntityId, entityById]);

  const parentEntity = breadcrumbs.length >= 2 ? breadcrumbs[breadcrumbs.length - 2] : null;
  const parentEntityId = parentEntity ? parentEntity.id : null;
  const parentLabel = parentEntity ? parentEntity.shortLabel || parentEntity.name : 'System';
  const activeRootDomainId = breadcrumbs[0]?.id ?? null;

  const activeFlow = useMemo(
    () => flows.find((f) => f.id === activeFlowId) ?? null,
    [flows, activeFlowId],
  );

  const compareFlow = useMemo(
    () => flows.find((f) => f.id === compareFlowId) ?? null,
    [flows, compareFlowId],
  );

  return (
    <header className="relative z-[45] border-b border-slate-200/90 bg-white/95 px-3 py-1.5 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95 sm:px-4">
      <div className="flex min-h-[34px] flex-wrap items-center justify-between gap-2 lg:flex-nowrap">
        {/* Left: Hub + Brand + History Back/Forward + Unified Breadcrumb Navigation */}
        <div className="flex min-w-0 flex-wrap items-center gap-2 lg:flex-1 lg:flex-nowrap">
          {homeHref && (
            <a
              href={homeHref}
              title={`Back to ${homeLabel}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{homeLabel}</span>
            </a>
          )}

          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
              <Layers className="h-4 w-4" />
            </div>
            <span className="truncate font-display text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {title}
            </span>
          </div>

          <span
            aria-hidden
            className="hidden h-4 w-px shrink-0 bg-slate-200 dark:bg-slate-800 sm:inline-block"
          />

          {/* Compact Back / Forward Navigation History */}
          <div
            role="group"
            aria-label="Navigation history"
            className="inline-flex shrink-0 items-center rounded-lg border border-slate-200/90 bg-slate-50/90 p-0.5 dark:border-slate-800 dark:bg-slate-900/70"
          >
            <button
              type="button"
              onClick={() => {
                if (backEnabled) onGoBack?.();
              }}
              disabled={!backEnabled}
              aria-label="Go back"
              title="Back (Alt+←)"
              className={`inline-flex h-5 w-6 items-center justify-center rounded-md transition-colors ${
                backEnabled
                  ? 'cursor-pointer text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  : 'cursor-not-allowed text-slate-300 dark:text-slate-600'
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <span
              aria-hidden
              className="mx-0.5 h-3.5 w-px bg-slate-200/90 dark:bg-slate-700/80"
            />
            <button
              type="button"
              onClick={() => {
                if (forwardEnabled) onGoForward?.();
              }}
              disabled={!forwardEnabled}
              aria-label="Go forward"
              title="Forward (Alt+→)"
              className={`inline-flex h-5 w-6 items-center justify-center rounded-md transition-colors ${
                forwardEnabled
                  ? 'cursor-pointer text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  : 'cursor-not-allowed text-slate-300 dark:text-slate-600'
              }`}
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Unified Navigation Breadcrumb + Up Button + Domain Quick-Jump Popover */}
          <div ref={domainMenu.ref} className="relative flex min-w-0 items-center gap-1.5">
            {zoomEntityId !== null && (
              <button
                type="button"
                onClick={() => onZoomChange(parentEntityId)}
                title={`Up to ${parentLabel}`}
                aria-label={`Navigate up to ${parentLabel}`}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-600/25 bg-blue-600 px-2 py-1 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 dark:border-blue-400/30 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.5} />
                <span>Up</span>
              </button>
            )}

            <nav
              aria-label="Hierarchy breadcrumbs"
              className="flex min-w-0 items-center gap-0.5 rounded-lg border border-slate-200/90 bg-slate-50/90 p-0.5 text-xs dark:border-slate-800 dark:bg-slate-900/70"
            >
              {zoomEntityId === null ? (
                <button
                  type="button"
                  onClick={domainMenu.toggle}
                  aria-haspopup="menu"
                  aria-expanded={domainMenu.open}
                  title="Jump to any hardware domain"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 font-medium text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
                >
                  <span>System</span>
                  <ChevronDown
                    className={`h-3 w-3 opacity-80 transition-transform ${
                      domainMenu.open ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              ) : (
                <div className="inline-flex shrink-0 items-center">
                  <button
                    type="button"
                    onClick={() => {
                      domainMenu.close();
                      onZoomChange(null);
                    }}
                    title="Return to System overview"
                    className="rounded-l-md px-2 py-0.5 font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    System
                  </button>
                  <button
                    type="button"
                    onClick={domainMenu.toggle}
                    aria-haspopup="menu"
                    aria-expanded={domainMenu.open}
                    aria-label="Quick-jump to domain"
                    title="Quick-jump to any hardware domain"
                    className={`inline-flex items-center rounded-r-md px-1 py-0.5 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white ${
                      domainMenu.open
                        ? 'bg-slate-200/80 text-slate-900 dark:bg-slate-800 dark:text-white'
                        : ''
                    }`}
                  >
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${
                        domainMenu.open ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>
              )}

              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                const label = crumb.shortLabel || crumb.name;
                return (
                  <div key={crumb.id} className="flex min-w-0 items-center gap-0.5">
                    <ChevronRight className="h-3 w-3 shrink-0 text-slate-400" />
                    <button
                      type="button"
                      onClick={() => {
                        domainMenu.close();
                        onZoomChange(crumb.id);
                      }}
                      title={crumb.name}
                      className={`inline-flex min-w-0 max-w-[120px] items-center gap-1 rounded-md px-1.5 py-0.5 font-medium transition-colors sm:max-w-[140px] xl:max-w-[170px] ${
                        isLast
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                      }`}
                    >
                      {!isLast && crumb.zoneColor && (
                        <span
                          aria-hidden
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: crumb.zoneColor }}
                        />
                      )}
                      <span className="truncate">{label}</span>
                    </button>
                  </div>
                );
              })}
            </nav>

            {/* Domain Quick-Jump Dropdown */}
            {domainMenu.open && (
              <div
                role="menu"
                aria-label="Domain quick-jump menu"
                className="absolute left-0 top-full z-50 mt-1.5 w-64 max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0F172A] sm:w-72"
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Jump to Domain
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                    {rootDomains.length}
                  </span>
                </div>
                <div className="max-h-[320px] overflow-y-auto p-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onZoomChange(null);
                      domainMenu.close();
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                      zoomEntityId === null
                        ? 'bg-slate-100 font-semibold text-slate-900 dark:bg-slate-800 dark:text-white'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Layers className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                      <span className="truncate">System Overview</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-[10px] text-slate-400">All</span>
                      {zoomEntityId === null && (
                        <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      )}
                    </span>
                  </button>

                  {rootDomains.length > 0 && (
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                  )}

                  {rootDomains.map((domain) => {
                    const isCurrentRoot = activeRootDomainId === domain.id;
                    const descendantCount = hierarchy.descendantCountById.get(domain.id) ?? 0;
                    return (
                      <button
                        key={domain.id}
                        type="button"
                        role="menuitem"
                        title={domain.name}
                        onClick={() => {
                          onZoomChange(domain.id);
                          domainMenu.close();
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                          isCurrentRoot
                            ? 'bg-blue-50 font-semibold text-blue-900 dark:bg-blue-950/50 dark:text-blue-200'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden
                            className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/15"
                            style={{ backgroundColor: domain.zoneColor }}
                          />
                          <span className="truncate">{domain.shortLabel || domain.name}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span
                            className="rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                            title={`${descendantCount} sub-components`}
                          >
                            {descendantCount}
                          </span>
                          {isCurrentRoot && (
                            <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Search, Flows (+ Compare), 3D CAD / Micro, Legend + ?, Theme Toggle */}
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 lg:flex-nowrap">
          {/* Global Search */}
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Open global search"
            title="Search blocks, buses, specs and flows (⌘K or /)"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-slate-50/90 px-2.5 py-1 text-xs text-slate-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] transition-colors hover:border-blue-300 hover:bg-white hover:text-slate-900 dark:border-slate-700/80 dark:bg-[#0F172A] dark:text-slate-300 dark:shadow-none dark:hover:border-blue-500/60 dark:hover:bg-slate-800 dark:hover:text-white xl:gap-2"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-400" />
            <span className="hidden whitespace-nowrap font-medium sm:inline 2xl:hidden">
              Search
            </span>
            <span className="hidden whitespace-nowrap text-slate-500 dark:text-slate-400 2xl:inline">
              Search blocks, buses, specs…
            </span>
            <kbd className="hidden shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-slate-500 shadow-[0_1px_0_rgba(15,23,42,0.08)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 sm:inline">
              &#8984;K
            </kbd>
          </button>

          {/* Storage Stack Builder Pill */}
          {hasStackConfigurator && onOpenStackBuilder && (
            <button
              type="button"
              onClick={onOpenStackBuilder}
              aria-expanded={stackBuilderOpen}
              data-topbar-stack-button="true"
              data-topbar-stack-mode={stackMode}
              title={
                stackMode === 'custom'
                  ? `Custom Stack (${stackDecidedCount}/${stackTotalLayers} layers decided) — click to open Stack Builder`
                  : 'Full Atlas — click to build a Custom Stack'
              }
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
                stackMode === 'custom' || stackBuilderOpen
                  ? 'border-indigo-500/50 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-400/50 dark:bg-indigo-950/50 dark:text-indigo-200 dark:hover:bg-indigo-950/80'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[110px] truncate sm:max-w-[148px] xl:max-w-[175px]">
                <span className="hidden sm:inline">Stack: </span>
                <span>
                  {stackMode === 'custom'
                    ? `Custom (${stackDecidedCount}/${stackTotalLayers})`
                    : 'Full Atlas'}
                </span>
              </span>
            </button>
          )}

          {/* Flow Picker */}
          <button
            type="button"
            onClick={onOpenFlowPicker}
            title={activeFlow ? `Active flow: ${activeFlow.title}` : 'Browse guided protocol flows'}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              activeFlow
                ? 'border-blue-500/50 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-400/50 dark:bg-blue-950/50 dark:text-blue-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5 shrink-0" />
            <span className="max-w-[105px] truncate sm:max-w-[130px] xl:max-w-[160px]">
              {activeFlow ? activeFlow.title : 'Flows'}
            </span>
          </button>

          {/* Impact Compare Toggle & Flow B Picker (when activeFlowId is set) */}
          {activeFlowId && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleCompare}
                aria-label="Toggle impact compare"
                aria-pressed={compareEnabled}
                title="Compare with another protocol flow"
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
                  compareEnabled
                    ? 'border-violet-500 bg-violet-50 text-violet-700 dark:border-violet-400 dark:bg-violet-950/50 dark:text-violet-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <GitCompare className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden xl:inline">Compare</span>
              </button>

              {compareEnabled &&
                (onOpenComparePicker ? (
                  <button
                    type="button"
                    onClick={onOpenComparePicker}
                    className="inline-flex max-w-[140px] items-center gap-1 truncate rounded-lg border border-amber-500/40 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-200 xl:max-w-[165px]"
                  >
                    <span className="truncate">
                      {compareFlow ? `vs ${compareFlow.title}` : 'Pick Flow B...'}
                    </span>
                  </button>
                ) : (
                  <select
                    aria-label="Select Flow B for comparison"
                    value={compareFlowId ?? ''}
                    onChange={(e) =>
                      onSelectCompareFlow?.(e.target.value ? e.target.value : null)
                    }
                    className="max-w-[160px] rounded-lg border border-amber-500/40 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 focus:outline-none dark:border-amber-400/40 dark:bg-amber-950/50 dark:text-amber-200"
                  >
                    <option value="">Pick Flow B...</option>
                    {flows
                      .filter((f) => f.id !== activeFlowId)
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.title}
                        </option>
                      ))}
                  </select>
                ))}
            </div>
          )}

          {/* View Mode Toggle (3D CAD / 3D Labs / Micro) */}
          <div
            role="group"
            aria-label="Workspace view mode"
            className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
          >
            <button
              type="button"
              onClick={() => onViewModeChange('iso')}
              aria-pressed={viewMode === 'iso'}
              aria-label="3D CAD topology view"
              title="3D CAD isometric topology view"
              className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                viewMode === 'iso'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Box className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">3D CAD</span>
            </button>
            <button
              type="button"
              data-topbar-labs-button="true"
              onClick={() => onViewModeChange('workbench')}
              aria-pressed={viewMode === 'workbench'}
              aria-label="3D Engineering Labs"
              title="Specialized 3D Engineering Labs (NAND/FTL, Workload Test, FW Logs/EREC, EE Power/PLP)"
              className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                viewMode === 'workbench'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline xl:hidden">Labs</span>
              <span className="hidden xl:inline">3D Labs</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('micro')}
              aria-pressed={viewMode === 'micro'}
              aria-label="Micro state view"
              title="Micro state view (queues, registers, mappings)"
              className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                viewMode === 'micro'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Micro</span>
            </button>
          </div>

          {/* Compact Plane Legend + Keyboard Shortcut Help Icons (Desktop/Tablet) */}
          <CompactPlaneLegendButton theme={theme} className="hidden sm:block" />
          <ShortcutHelpPopover className="hidden sm:block" />

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            title={theme === 'light' ? 'Switch to Blueprint Dark mode' : 'Switch to Light Studio mode'}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
