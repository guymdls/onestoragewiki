import { useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  GitBranch,
  GitCompare,
  Layers,
  LayoutGrid,
  Moon,
  PanelRight,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { Entity, Flow } from '../../schema/atlas';
import { buildEntityHierarchy } from './interconnectMeta';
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
  activeFlowId: string | null;
  compareFlowId: string | null;
  compareEnabled: boolean;
  onOpenFlowPicker: () => void;
  onToggleCompare: () => void;
  onOpenComparePicker?: () => void;
  onSelectCompareFlow?: (flowId: string | null) => void;
  viewMode: 'iso' | 'micro';
  onViewModeChange: (mode: 'iso' | 'micro') => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenSearch: () => void;
  /** Optional browser-style navigation history controls. */
  canGoBack?: boolean;
  canGoForward?: boolean;
  onGoBack?: () => void;
  onGoForward?: () => void;
  /** Setup editor toggle pill. */
  hasStackConfigurator?: boolean;
  stackDecidedCount?: number;
  stackTotalLayers?: number;
  stackBuilderOpen?: boolean;
  hasStackConflicts?: boolean;
  onOpenStackBuilder?: () => void;
  /** Spec Lens Bar visibility toggle. */
  showSpecBar?: boolean;
  activeSpecLensId?: string | null;
  onToggleSpecBar?: () => void;
  /** Inspector drawer visibility toggle. */
  inspectorOpen?: boolean;
  onToggleInspector?: () => void;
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
  stackDecidedCount = 0,
  stackTotalLayers = 0,
  stackBuilderOpen = false,
  hasStackConflicts = false,
  onOpenStackBuilder,
  showSpecBar = false,
  activeSpecLensId = null,
  onToggleSpecBar,
  inspectorOpen = false,
  onToggleInspector,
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

  const parentEntity =
    breadcrumbs.length >= 2 ? breadcrumbs[breadcrumbs.length - 2] : null;
  const parentEntityId = parentEntity ? parentEntity.id : null;
  const parentLabel = parentEntity
    ? parentEntity.shortLabel || parentEntity.name
    : 'System';
  const activeRootDomainId = breadcrumbs[0]?.id ?? null;

  const activeFlow = useMemo(
    () => flows.find((f) => f.id === activeFlowId) ?? null,
    [flows, activeFlowId],
  );

  const compareFlow = useMemo(
    () => flows.find((f) => f.id === compareFlowId) ?? null,
    [flows, compareFlowId],
  );

  const specsHighlighted = showSpecBar || Boolean(activeSpecLensId);
  const setupEdited = stackDecidedCount > 0;

  return (
    <header className="relative z-[45] max-w-full border-b border-slate-200/90 bg-white/95 px-2.5 py-1.5 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95 sm:px-3.5">
      <div className="flex min-h-[34px] flex-wrap items-center justify-between gap-x-2 gap-y-1.5 lg:flex-nowrap">
        {/* Left: Hub · Logo + Brand · ← → · System Breadcrumb */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2 lg:flex-1">
          {homeHref && (
            <a
              href={homeHref}
              title={`Back to ${homeLabel}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-1.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white sm:px-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{homeLabel}</span>
            </a>
          )}

          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm sm:h-7 sm:w-7">
              <Layers className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
            <span className="truncate font-display text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-sm">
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
            className="hidden shrink-0 items-center rounded-lg border border-slate-200/90 bg-slate-50/90 p-0.5 dark:border-slate-800 dark:bg-slate-900/70 sm:inline-flex"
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

          {/* System Breadcrumb + Up Button + Domain Quick-Jump */}
          <div
            ref={domainMenu.ref}
            className="relative flex min-w-0 items-center gap-1"
          >
            {zoomEntityId !== null && (
              <button
                type="button"
                onClick={() => onZoomChange(parentEntityId)}
                title={`Up to ${parentLabel}`}
                aria-label={`Navigate up to ${parentLabel}`}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-600/25 bg-blue-600 px-1.5 py-1 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 dark:border-blue-400/30 dark:bg-blue-600 dark:hover:bg-blue-500 sm:px-2"
              >
                <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.5} />
                <span className="hidden sm:inline">Up</span>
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
                    className="rounded-l-md px-1.5 py-0.5 font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white sm:px-2"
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
                  <div
                    key={crumb.id}
                    className="flex min-w-0 items-center gap-0.5"
                  >
                    <ChevronRight className="h-3 w-3 shrink-0 text-slate-400" />
                    <button
                      type="button"
                      onClick={() => {
                        domainMenu.close();
                        onZoomChange(crumb.id);
                      }}
                      title={crumb.name}
                      className={`inline-flex min-w-0 max-w-[88px] items-center gap-1 rounded-md px-1.5 py-0.5 font-medium transition-colors sm:max-w-[130px] xl:max-w-[165px] ${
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
                className="fixed left-3 right-3 z-50 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0F172A] sm:absolute sm:left-0 sm:right-auto sm:top-full sm:mt-1.5 sm:w-72"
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
                    const descendantCount =
                      hierarchy.descendantCountById.get(domain.id) ?? 0;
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
                          <span className="truncate">
                            {domain.shortLabel || domain.name}
                          </span>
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

        {/* Right: Search ⌘K · Setup (N/9) · Specs · Flows · 3D CAD | Micro · Inspector · ? · Theme */}
        <div className="flex max-w-full shrink-0 flex-wrap items-center gap-1 sm:gap-1.5 lg:flex-nowrap">
          {/* Global Search */}
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Open global search"
            title="Search blocks, buses, specs and flows (⌘K or /)"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-slate-50/90 px-2 py-1 text-xs text-slate-600 transition-colors hover:border-blue-300 hover:bg-white hover:text-slate-900 dark:border-slate-700/80 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-blue-500/60 dark:hover:bg-slate-800 dark:hover:text-white xl:px-2.5"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="hidden whitespace-nowrap font-medium sm:inline">
              Search
            </span>
            <kbd className="hidden shrink-0 rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[10px] font-medium leading-none text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 xl:inline">
              &#8984;K
            </kbd>
          </button>

          {/* Setup (N/9) Pill */}
          {hasStackConfigurator && onOpenStackBuilder && (
            <button
              type="button"
              onClick={onOpenStackBuilder}
              aria-expanded={stackBuilderOpen}
              data-topbar-stack-button="true"
              title={`Edit your storage setup (${stackDecidedCount}/${stackTotalLayers} layers decided)`}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
                hasStackConflicts
                  ? 'border-amber-500/60 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-400/50 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-950/80'
                  : stackBuilderOpen || setupEdited
                    ? 'border-blue-500/50 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-400/50 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-950/80'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span>
                Setup ({stackDecidedCount}/{stackTotalLayers})
              </span>
            </button>
          )}

          {/* Specs Bar Toggle */}
          {onToggleSpecBar && (
            <button
              type="button"
              onClick={onToggleSpecBar}
              aria-pressed={specsHighlighted}
              aria-label="Toggle specification lens bar"
              data-topbar-specs-button="true"
              title={
                activeSpecLensId
                  ? 'Specification lens active — toggle Spec Lens bar'
                  : showSpecBar
                    ? 'Hide specification lens bar'
                    : 'Show specification lens bar'
              }
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
                specsHighlighted
                  ? 'border-blue-500/50 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-400/50 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-950/80'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Specs</span>
              {activeSpecLensId && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400"
                />
              )}
            </button>
          )}

          {/* Flows Picker */}
          <button
            type="button"
            onClick={onOpenFlowPicker}
            aria-label={
              activeFlow
                ? `Active flow: ${activeFlow.title}`
                : 'Browse guided protocol flows'
            }
            title={
              activeFlow
                ? `Active flow: ${activeFlow.title}`
                : 'Browse guided protocol flows'
            }
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
              activeFlow
                ? 'border-blue-500/50 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-400/50 dark:bg-blue-950/50 dark:text-blue-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden max-w-[110px] truncate sm:inline xl:max-w-[145px]">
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
                    className="inline-flex max-w-[125px] items-center gap-1 truncate rounded-lg border border-amber-500/40 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-200 xl:max-w-[155px]"
                  >
                    <span className="truncate">
                      {compareFlow ? `vs ${compareFlow.title}` : 'Pick Flow B…'}
                    </span>
                  </button>
                ) : (
                  <select
                    aria-label="Select Flow B for comparison"
                    value={compareFlowId ?? ''}
                    onChange={(e) =>
                      onSelectCompareFlow?.(
                        e.target.value ? e.target.value : null,
                      )
                    }
                    className="max-w-[150px] rounded-lg border border-amber-500/40 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 focus:outline-none dark:border-amber-400/40 dark:bg-amber-950/50 dark:text-amber-200"
                  >
                    <option value="">Pick Flow B…</option>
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

          {/* View Mode Toggle (3D CAD | Micro) */}
          <div className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => onViewModeChange('iso')}
              aria-label="3D CAD topology view"
              title="3D CAD isometric topology view"
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium transition-colors sm:px-2 ${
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
              onClick={() => onViewModeChange('micro')}
              aria-label="Micro state view"
              title="Micro state view (queues, registers, mappings)"
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium transition-colors sm:px-2 ${
                viewMode === 'micro'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Micro</span>
            </button>
          </div>

          {/* Inspector Toggle */}
          {onToggleInspector && (
            <button
              type="button"
              onClick={onToggleInspector}
              aria-pressed={inspectorOpen}
              aria-label="Toggle Inspector drawer"
              data-topbar-inspector-button="true"
              title={
                inspectorOpen ? 'Hide Inspector panel' : 'Show Inspector panel'
              }
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
                inspectorOpen
                  ? 'border-blue-500/50 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-400/50 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-950/80'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <PanelRight className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden md:inline">Inspector</span>
            </button>
          )}

          {/* Keyboard Shortcut Help (?) */}
          <ShortcutHelpPopover className="hidden sm:block" />

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            title={
              theme === 'light'
                ? 'Switch to Blueprint Dark mode'
                : 'Switch to Light Studio mode'
            }
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {theme === 'light' ? (
              <Moon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            ) : (
              <Sun className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
