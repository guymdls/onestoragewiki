import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Cable,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  GitBranch,
  GitCompare,
  Keyboard,
  Layers,
  LayoutGrid,
  Moon,
  PanelRight,
  Search,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Workflow,
} from 'lucide-react';
import type { Entity, Flow, StackDisplayMode } from '../../schema/atlas';
import { buildEntityHierarchy } from './interconnectMeta';
import { usePopover } from './usePopover';

export type TopBarViewMode = 'pipeline' | 'iso' | 'micro';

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
  /** Optional click handler for the Pipeline breadcrumb badge (e.g. refit / return from flow). */
  onPipelineBadgeClick?: () => void;
  activeFlowId: string | null;
  compareFlowId: string | null;
  compareEnabled: boolean;
  onOpenFlowPicker: () => void;
  onToggleCompare: () => void;
  onOpenComparePicker?: () => void;
  onSelectCompareFlow?: (flowId: string | null) => void;
  viewMode: TopBarViewMode;
  onViewModeChange: (mode: TopBarViewMode) => void;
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
  /** Bypassed blocks display mode (inside View menu). */
  stackDisplayMode?: StackDisplayMode;
  onSetStackDisplayMode?: (mode: StackDisplayMode) => void;
  /** Wire legend overlay visibility toggle (inside View menu). */
  showLegend?: boolean;
  onToggleLegend?: () => void;
  /** Spec Lens Bar visibility toggle (inside View menu). */
  showSpecBar?: boolean;
  activeSpecLensId?: string | null;
  onToggleSpecBar?: () => void;
  /** Inspector drawer visibility toggle (inside View menu). */
  inspectorOpen?: boolean;
  onToggleInspector?: () => void;
}

const COMPACT_SHORTCUTS: ReadonlyArray<{ keys: string; label: string }> = [
  { keys: '⌘K / /', label: 'Search blocks, specs & flows' },
  { keys: 'R', label: 'Reset view & fit canvas' },
  { keys: '0', label: 'Fit all to viewport' },
  { keys: 'L', label: 'Toggle wire legend' },
  { keys: 'Space', label: 'Play / pause active flow' },
  { keys: '← / →', label: 'Previous / next flow step' },
  { keys: 'Alt+←/→', label: 'History back / forward' },
  { keys: 'Esc', label: 'Close modal or clear selection' },
];

function MenuSwitchRow({
  icon,
  label,
  checked,
  activeDot = false,
  dataToggle,
  onToggle,
}: {
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  activeDot?: boolean;
  dataToggle: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-view-toggle={dataToggle}
      onClick={onToggle}
      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100/90 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800/80 dark:hover:text-white"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 text-slate-500 dark:text-slate-400">{icon}</span>
        <span className="truncate">{label}</span>
        {activeDot && (
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400"
          />
        )}
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
          checked
            ? 'bg-blue-600 dark:bg-blue-500'
            : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        <span
          className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-3.5' : 'translate-x-0.5'
          }`}
        />
      </span>
    </button>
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
  onPipelineBadgeClick,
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
  stackDisplayMode = 'hide-bypassed',
  onSetStackDisplayMode,
  showLegend = false,
  onToggleLegend,
  showSpecBar = false,
  activeSpecLensId = null,
  onToggleSpecBar,
  inspectorOpen = false,
  onToggleInspector,
}: TopBarProps) {
  const domainMenu = usePopover<HTMLDivElement>();
  const viewMenu = usePopover<HTMLDivElement>();
  const [shortcutsExpanded, setShortcutsExpanded] = useState(false);

  const backEnabled = Boolean(canGoBack && onGoBack);
  const forwardEnabled = Boolean(canGoForward && onGoForward);

  useEffect(() => {
    domainMenu.close();
  }, [zoomEntityId, viewMode, domainMenu.close]);

  useEffect(() => {
    if (!viewMenu.open) {
      setShortcutsExpanded(false);
    }
  }, [viewMenu.open]);

  // Global keyboard shortcuts: ⌘K / Ctrl+K / `/` for Search, `?` for Keyboard Shortcuts inside View menu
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

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        onOpenSearch();
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        if (viewMenu.open && shortcutsExpanded) {
          viewMenu.close();
          setShortcutsExpanded(false);
        } else {
          viewMenu.setOpen(true);
          setShortcutsExpanded(true);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenSearch, viewMenu.open, viewMenu.close, viewMenu.setOpen, shortcutsExpanded]);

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

  const setupEdited = stackDecidedCount > 0;
  const viewHasActiveOverlay =
    Boolean(activeSpecLensId) ||
    showSpecBar ||
    showLegend ||
    viewMode !== 'pipeline';

  return (
    <header
      data-topbar="true"
      className="relative z-[45] max-w-full shrink-0 border-b border-slate-200/90 bg-white/95 px-2 py-1.5 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95 sm:px-3.5"
    >
      <div className="flex h-[34px] flex-nowrap items-center justify-between gap-1.5 sm:gap-2">
        {/* Left: Hub · Logo + Brand · ← → · Contextual Mode Breadcrumb */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
          {homeHref && (
            <a
              href={homeHref}
              title={`Back to ${homeLabel}`}
              aria-label={`Back to ${homeLabel}`}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white sm:px-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{homeLabel}</span>
            </a>
          )}

          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm sm:h-7 sm:w-7">
              <Layers className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
            <span
              className={`truncate font-display text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-sm ${
                viewMode === 'iso' ? 'hidden sm:inline' : 'max-w-[116px] sm:max-w-none'
              }`}
            >
              {title}
            </span>
          </div>

          <span
            aria-hidden="true"
            className="hidden h-4 w-px shrink-0 bg-slate-200 dark:bg-slate-800 md:inline-block"
          />

          {/* Subtle Back / Forward Navigation History (hidden on small mobile) */}
          <div
            role="group"
            aria-label="Navigation history"
            className="hidden shrink-0 items-center rounded-lg border border-slate-200/90 bg-slate-50/90 p-0.5 dark:border-slate-800 dark:bg-slate-900/70 md:inline-flex"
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
              aria-hidden="true"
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

          {/* Contextual Breadcrumb */}
          {viewMode === 'pipeline' && (
            <button
              type="button"
              data-topbar-pipeline-badge="true"
              onClick={() => {
                if (onPipelineBadgeClick) {
                  onPipelineBadgeClick();
                } else {
                  onZoomChange(null);
                }
              }}
              title="My Stack Pipeline — click to fit pipeline or return from active flow"
              className="hidden shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-blue-500/25 bg-blue-50/80 px-2.5 py-1 text-xs font-semibold text-blue-800 transition-colors hover:border-blue-500/45 hover:bg-blue-100/80 dark:border-blue-400/30 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-950/80 md:inline-flex"
            >
              <Workflow className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
              <span className="whitespace-nowrap">My Stack Pipeline</span>
            </button>
          )}

          {viewMode === 'iso' && (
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
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-blue-600/25 bg-blue-600 px-1.5 py-1 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 dark:border-blue-400/30 dark:bg-blue-600 dark:hover:bg-blue-500 sm:px-2"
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
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 font-medium text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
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
                      className="cursor-pointer rounded-l-md px-1.5 py-0.5 font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white sm:px-2"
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
                      className={`inline-flex cursor-pointer items-center rounded-r-md px-1 py-0.5 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white ${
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
                        className={`inline-flex min-w-0 max-w-[78px] cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-medium transition-colors sm:max-w-[130px] xl:max-w-[165px] ${
                          isLast
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                        }`}
                      >
                        {!isLast && crumb.zoneColor && (
                          <span
                            aria-hidden="true"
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
                  className="fixed left-3 right-3 top-[50px] z-50 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0F172A] sm:absolute sm:left-0 sm:right-auto sm:top-full sm:mt-1.5 sm:w-72"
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
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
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
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                            isCurrentRoot
                              ? 'bg-blue-50 font-semibold text-blue-900 dark:bg-blue-950/50 dark:text-blue-200'
                              : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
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
          )}

          {viewMode === 'micro' && (
            <span
              data-topbar-micro-badge="true"
              className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-50/80 px-2.5 py-1 text-xs font-semibold text-cyan-900 dark:border-cyan-400/30 dark:bg-cyan-950/50 dark:text-cyan-200 sm:inline-flex"
            >
              <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
              <span className="whitespace-nowrap">Micro State</span>
            </span>
          )}
        </div>

        {/* Right: EXACTLY 4 Primary Controls (+ contextual Compare pill ONLY when activeFlowId is set) */}
        <div className="flex shrink-0 flex-nowrap items-center gap-1 sm:gap-1.5">
          {/* 1. My Setup (N/9) */}
          {hasStackConfigurator && onOpenStackBuilder && (
            <button
              type="button"
              onClick={onOpenStackBuilder}
              aria-expanded={stackBuilderOpen}
              aria-label={`My Setup (${stackDecidedCount}/${stackTotalLayers})`}
              data-topbar-stack-button="true"
              title={`Edit your storage setup (${stackDecidedCount}/${stackTotalLayers} layers decided)`}
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 text-xs font-semibold transition-colors sm:px-2.5 ${
                hasStackConflicts
                  ? 'border-amber-500/60 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-400/50 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-950/80'
                  : stackBuilderOpen || setupEdited
                    ? 'border-blue-500/50 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-400/50 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-950/80'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span className="font-mono text-[11px] tabular-nums sm:hidden">
                {stackDecidedCount}/{stackTotalLayers}
              </span>
              <span className="hidden sm:inline">
                My Setup ({stackDecidedCount}/{stackTotalLayers})
              </span>
            </button>
          )}

          {/* 2. Trace Flow (+ contextual Compare ONLY when activeFlowId is set) */}
          <button
            type="button"
            onClick={onOpenFlowPicker}
            data-topbar-flows-button="true"
            aria-label={
              activeFlow
                ? `Active flow: ${activeFlow.title}`
                : 'Trace protocol flows'
            }
            title={
              activeFlow
                ? `Active flow: ${activeFlow.title} — click to switch flow`
                : 'Trace guided protocol flows'
            }
            className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors sm:px-2.5 ${
              activeFlow
                ? 'border-blue-500/50 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-400/50 dark:bg-blue-950/50 dark:text-blue-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden max-w-[115px] truncate sm:inline xl:max-w-[165px]">
              {activeFlow ? activeFlow.title : 'Trace Flow'}
            </span>
          </button>

          {activeFlowId && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onToggleCompare}
                aria-label="Toggle impact compare"
                aria-pressed={compareEnabled}
                title="Compare with another protocol flow"
                className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2 text-xs font-medium transition-colors ${
                  compareEnabled
                    ? 'border-violet-500 bg-violet-50 text-violet-700 dark:border-violet-400 dark:bg-violet-950/50 dark:text-violet-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <GitCompare className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden lg:inline">Compare</span>
              </button>

              {compareEnabled &&
                (onOpenComparePicker ? (
                  <button
                    type="button"
                    onClick={onOpenComparePicker}
                    className="hidden h-7 max-w-[125px] cursor-pointer items-center gap-1 truncate rounded-lg border border-amber-500/40 bg-amber-50 px-2 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-200 sm:inline-flex xl:max-w-[155px]"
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
                    className="hidden h-7 max-w-[140px] rounded-lg border border-amber-500/40 bg-amber-50 px-2 text-xs font-medium text-amber-900 focus:outline-none dark:border-amber-400/40 dark:bg-amber-950/50 dark:text-amber-200 sm:block"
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

          {/* 3. Search ⌘K */}
          <button
            type="button"
            onClick={onOpenSearch}
            data-topbar-search-button="true"
            aria-label="Open global search"
            title="Search blocks, buses, specs and flows (⌘K or /)"
            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200/90 bg-slate-50/90 px-2 text-xs text-slate-600 transition-colors hover:border-blue-300 hover:bg-white hover:text-slate-900 dark:border-slate-700/80 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-blue-500/60 dark:hover:bg-slate-800 dark:hover:text-white sm:px-2.5"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="hidden whitespace-nowrap font-medium sm:inline">
              Search
            </span>
            <kbd className="hidden shrink-0 rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[10px] font-medium leading-none text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 md:inline">
              &#8984;K
            </kbd>
          </button>

          {/* 4. View ▾ Consolidated Popover Menu */}
          <div ref={viewMenu.ref} className="relative shrink-0">
            <button
              type="button"
              onClick={viewMenu.toggle}
              aria-haspopup="menu"
              aria-expanded={viewMenu.open}
              aria-label="View options"
              data-topbar-view-menu="true"
              title="Canvas mode, panels, overlays, theme & shortcuts"
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 text-xs font-medium transition-colors sm:px-2.5 ${
                viewMenu.open
                  ? 'border-blue-500/60 bg-blue-50 text-blue-800 dark:border-blue-400/60 dark:bg-blue-950/60 dark:text-blue-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-950 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <Sliders className="h-3.5 w-3.5 shrink-0" />
              <span>View</span>
              {viewHasActiveOverlay && !viewMenu.open && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400"
                />
              )}
              <ChevronDown
                className={`h-3 w-3 shrink-0 opacity-75 transition-transform ${
                  viewMenu.open ? 'rotate-180' : ''
                }`}
              />
            </button>

            {viewMenu.open && (
              <div
                role="menu"
                aria-label="View and workspace options"
                data-topbar-view-popover="true"
                className="fixed left-3 right-3 top-[50px] z-50 max-h-[calc(100vh-66px)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-slate-700 dark:bg-[#0F172A] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-[296px]"
              >
                {/* Section 1: Canvas Mode */}
                <div className="space-y-1 pb-2">
                  <div className="px-2 pt-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Canvas Mode
                  </div>
                  {(
                    [
                      {
                        mode: 'pipeline' as const,
                        label: '2D Pipeline',
                        badge: 'Default',
                        icon: <Workflow className="h-3.5 w-3.5" />,
                      },
                      {
                        mode: 'iso' as const,
                        label: '3D Isometric',
                        badge: null,
                        icon: <Box className="h-3.5 w-3.5" />,
                      },
                      {
                        mode: 'micro' as const,
                        label: 'Micro State',
                        badge: null,
                        icon: <LayoutGrid className="h-3.5 w-3.5" />,
                      },
                    ] as const
                  ).map((item) => {
                    const active = viewMode === item.mode;
                    return (
                      <button
                        key={item.mode}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        data-view-mode-option={item.mode}
                        onClick={() => {
                          onViewModeChange(item.mode);
                          viewMenu.close();
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                          active
                            ? 'bg-blue-50 font-semibold text-blue-900 dark:bg-blue-950/60 dark:text-blue-200'
                            : 'font-medium text-slate-700 hover:bg-slate-100/90 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800/80 dark:hover:text-white'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={`shrink-0 ${
                              active
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {item.icon}
                          </span>
                          <span className="truncate">{item.label}</span>
                          {item.badge && (
                            <span className="rounded-full border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.2 font-mono text-[9px] font-semibold text-blue-700 dark:border-blue-400/30 dark:text-blue-300">
                              {item.badge}
                            </span>
                          )}
                        </span>
                        {active && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Section 2: Bypassed Blocks (when configurator is active) */}
                {hasStackConfigurator && onSetStackDisplayMode && (
                  <div className="space-y-1.5 border-t border-slate-100 py-2 dark:border-slate-800">
                    <div className="px-2 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Bypassed Blocks
                    </div>
                    <div
                      role="group"
                      aria-label="Bypassed blocks visibility"
                      className="grid grid-cols-2 gap-1 px-1"
                    >
                      <button
                        type="button"
                        aria-pressed={stackDisplayMode === 'hide-bypassed'}
                        data-view-bypass-option="hide-bypassed"
                        onClick={() => onSetStackDisplayMode('hide-bypassed')}
                        className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                          stackDisplayMode === 'hide-bypassed'
                            ? 'border-blue-500/50 bg-blue-50 text-blue-800 dark:border-blue-400/50 dark:bg-blue-950/60 dark:text-blue-200'
                            : 'border-slate-200 bg-slate-50/80 text-slate-600 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <EyeOff className="h-3 w-3 shrink-0" />
                        <span>Hide bypassed</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={stackDisplayMode === 'dim-bypassed'}
                        data-view-bypass-option="dim-bypassed"
                        onClick={() => onSetStackDisplayMode('dim-bypassed')}
                        className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                          stackDisplayMode === 'dim-bypassed'
                            ? 'border-blue-500/50 bg-blue-50 text-blue-800 dark:border-blue-400/50 dark:bg-blue-950/60 dark:text-blue-200'
                            : 'border-slate-200 bg-slate-50/80 text-slate-600 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Eye className="h-3 w-3 shrink-0" />
                        <span>Dim bypassed</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Section 3: Panels & Overlays */}
                {(onToggleInspector || onToggleSpecBar || onToggleLegend) && (
                  <div className="space-y-0.5 border-t border-slate-100 py-2 dark:border-slate-800">
                    <div className="px-2 pb-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Panels &amp; Overlays
                    </div>
                    {onToggleInspector && (
                      <MenuSwitchRow
                        icon={<PanelRight className="h-3.5 w-3.5" />}
                        label="Inspector Drawer"
                        checked={inspectorOpen}
                        dataToggle="inspector"
                        onToggle={onToggleInspector}
                      />
                    )}
                    {onToggleSpecBar && (
                      <MenuSwitchRow
                        icon={<Sparkles className="h-3.5 w-3.5" />}
                        label="Spec Lens Bar"
                        checked={showSpecBar}
                        activeDot={Boolean(activeSpecLensId)}
                        dataToggle="spec-bar"
                        onToggle={onToggleSpecBar}
                      />
                    )}
                    {onToggleLegend && (
                      <MenuSwitchRow
                        icon={<Cable className="h-3.5 w-3.5" />}
                        label="Wire Legend"
                        checked={showLegend}
                        dataToggle="legend"
                        onToggle={onToggleLegend}
                      />
                    )}
                  </div>
                )}

                {/* Section 4: Theme & Shortcuts */}
                <div className="space-y-0.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                  <div className="px-2 pb-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Theme &amp; Shortcuts
                  </div>

                  <button
                    type="button"
                    data-view-toggle="theme"
                    onClick={onToggleTheme}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100/90 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800/80 dark:hover:text-white"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 text-slate-500 dark:text-slate-400">
                        {theme === 'light' ? (
                          <Sun className="h-3.5 w-3.5" />
                        ) : (
                          <Moon className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <span className="truncate">
                        {theme === 'light' ? 'Light Studio' : 'Blueprint Dark'}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {theme === 'light' ? 'Switch Dark' : 'Switch Light'}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-view-toggle="shortcuts"
                    aria-expanded={shortcutsExpanded}
                    onClick={() => setShortcutsExpanded((v) => !v)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100/90 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800/80 dark:hover:text-white"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Keyboard className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                      <span className="truncate">Keyboard Shortcuts</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold leading-none text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        ?
                      </kbd>
                      <ChevronDown
                        className={`h-3 w-3 text-slate-400 transition-transform ${
                          shortcutsExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </span>
                  </button>

                  {shortcutsExpanded && (
                    <ul
                      data-view-shortcuts-list="true"
                      className="mt-1 space-y-1 rounded-lg border border-slate-200/80 bg-slate-50/90 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900/75"
                    >
                      {COMPACT_SHORTCUTS.map((sc) => (
                        <li
                          key={sc.keys}
                          className="flex items-center justify-between gap-2 text-[10.5px]"
                        >
                          <span className="truncate text-slate-600 dark:text-slate-300">
                            {sc.label}
                          </span>
                          <kbd className="shrink-0 rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[9.5px] font-semibold leading-none text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {sc.keys}
                          </kbd>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
