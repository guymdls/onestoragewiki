import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  Cable,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FileDown,
  GitBranch,
  GitCompare,
  Keyboard,
  Layers,
  LayoutGrid,
  Link2,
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
import { usePopover } from './usePopover';

export type TopBarViewMode = 'iso' | 'pipeline' | 'micro';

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
  /** Spec governance links visibility toggle (inside View menu). */
  showSpecGovernanceLinks?: boolean;
  onToggleSpecGovernanceLinks?: () => void;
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
  { keys: 'R', label: 'Reset view & fit architecture' },
  { keys: '0', label: 'Fit unified architecture' },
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
  flows,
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
  showSpecGovernanceLinks = false,
  onToggleSpecGovernanceLinks,
  showLegend = false,
  onToggleLegend,
  showSpecBar = false,
  activeSpecLensId = null,
  onToggleSpecBar,
  inspectorOpen = false,
  onToggleInspector,
}: TopBarProps) {
  const viewMenu = usePopover<HTMLDivElement>();
  const [shortcutsExpanded, setShortcutsExpanded] = useState(false);

  const backEnabled = Boolean(canGoBack && onGoBack);
  const forwardEnabled = Boolean(canGoForward && onGoForward);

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

  const activeFlow = useMemo(
    () => flows.find((f) => f.id === activeFlowId) ?? null,
    [flows, activeFlowId],
  );

  const compareFlow = useMemo(
    () => flows.find((f) => f.id === compareFlowId) ?? null,
    [flows, compareFlowId],
  );

  const setupEdited = stackDecidedCount > 0;
  const handbookHref = `${import.meta.env.BASE_URL}handbook/onestoragewiki-handbook.pdf`;
  const viewHasActiveOverlay =
    Boolean(activeSpecLensId) ||
    showSpecBar ||
    showLegend ||
    showSpecGovernanceLinks;

  return (
    <header
      data-topbar="true"
      className="relative z-[45] max-w-full shrink-0 border-b border-slate-200/90 bg-white/95 px-1.5 py-1.5 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95 sm:px-3.5"
    >
      <div className="flex h-[34px] flex-nowrap items-center justify-between gap-1 sm:gap-2">
        {/* Left: Hub · Logo + Brand · ← → · 3D Schematic | 2D Schematic Segmented Switch */}
        <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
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
            <span className="hidden truncate font-display text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:inline sm:text-sm">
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

          {/* 1-Click 2D Matrix (Makeover A) | 3D Bench (Makeover B) Segmented Switch Pill */}
          <div
            role="group"
            aria-label="Architecture layout mode"
            data-topbar-mode-switch="true"
            className="inline-flex h-7 shrink-0 items-center rounded-lg border border-slate-200/90 bg-slate-100/90 p-0.5 dark:border-slate-700/80 dark:bg-slate-900/90"
          >
            <button
              type="button"
              data-topbar-mode="pipeline"
              aria-pressed={viewMode === 'pipeline'}
              aria-label="2D Matrix"
              title="Makeover A: 2D Stack × I/O Matrix — Aligned Software, Silicon/DRAM & OOB Swimlanes"
              onClick={() => onViewModeChange('pipeline')}
              className={`inline-flex h-full cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 text-[11px] font-semibold transition-all sm:gap-1 sm:px-2 ${
                viewMode === 'pipeline'
                  ? 'bg-white text-blue-700 shadow-xs dark:bg-blue-600 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Workflow className="h-3 w-3 shrink-0" />
              <span>
                2D<span className="hidden lg:inline"> Matrix</span>
              </span>
            </button>
            <button
              type="button"
              data-topbar-mode="iso"
              aria-pressed={viewMode === 'iso'}
              aria-label="3D Bench"
              title="Makeover B: 3D Hardware Bench — Pure Physical PCBs + Synced 2D Software/Spec Drawer"
              onClick={() => onViewModeChange('iso')}
              className={`inline-flex h-full cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 text-[11px] font-semibold transition-all sm:gap-1 sm:px-2 ${
                viewMode === 'iso'
                  ? 'bg-white text-blue-700 shadow-xs dark:bg-blue-600 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Box className="h-3 w-3 shrink-0" />
              <span>
                3D<span className="hidden lg:inline"> Bench</span>
              </span>
            </button>
          </div>

          {viewMode === 'micro' && (
            <span
              data-topbar-micro-badge="true"
              className="hidden shrink-0 items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-50/80 px-2 py-0.5 text-[11px] font-semibold text-cyan-900 dark:border-cyan-400/30 dark:bg-cyan-950/50 dark:text-cyan-200 xl:inline-flex"
            >
              <LayoutGrid className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400" />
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
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border px-1.5 text-xs font-semibold transition-colors sm:gap-1.5 sm:px-2.5 ${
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
            className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-1.5 text-xs font-medium transition-colors sm:px-2.5 ${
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
            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200/90 bg-slate-50/90 px-1.5 text-xs text-slate-600 transition-colors hover:border-blue-300 hover:bg-white hover:text-slate-900 dark:border-slate-700/80 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-blue-500/60 dark:hover:bg-slate-800 dark:hover:text-white sm:px-2.5"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="hidden whitespace-nowrap font-medium sm:inline">
              Search
            </span>
            <kbd className="hidden shrink-0 rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[10px] font-medium leading-none text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 md:inline">
              &#8984;K
            </kbd>
          </button>

          {/* Desktop Handbook PDF Pill (hidden on mobile/tablet so 390px header stays uncluttered) */}
          <a
            href={handbookHref}
            target="_blank"
            rel="noopener noreferrer"
            data-handbook-pdf-link="true"
            aria-label="Open printable Engineering Handbook PDF"
            title="Open printable A4 Engineering Handbook PDF"
            className="hidden h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-800 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:border-blue-500/60 dark:hover:bg-slate-800 dark:hover:text-white lg:inline-flex"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
            <span>Handbook</span>
          </a>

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
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border px-1.5 text-xs font-medium transition-colors sm:gap-1.5 sm:px-2.5 ${
                viewMenu.open
                  ? 'border-blue-500/60 bg-blue-50 text-blue-800 dark:border-blue-400/60 dark:bg-blue-950/60 dark:text-blue-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-950 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <Sliders
                className={`h-3.5 w-3.5 shrink-0 ${
                  viewHasActiveOverlay && !viewMenu.open
                    ? 'text-blue-600 dark:text-blue-400'
                    : ''
                }`}
              />
              <span>View</span>
              {viewHasActiveOverlay && !viewMenu.open && (
                <span
                  aria-hidden="true"
                  className="hidden h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400 sm:inline-block"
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
                        label: '2D Stack × I/O Matrix',
                        badge: 'Default',
                        icon: <Workflow className="h-3.5 w-3.5" />,
                      },
                      {
                        mode: 'iso' as const,
                        label: '3D Hardware Bench',
                        badge: 'Dual-Deck',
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
                {(onToggleSpecGovernanceLinks ||
                  onToggleInspector ||
                  onToggleSpecBar ||
                  onToggleLegend) && (
                  <div className="space-y-0.5 border-t border-slate-100 py-2 dark:border-slate-800">
                    <div className="px-2 pb-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Panels &amp; Overlays
                    </div>
                    {onToggleSpecGovernanceLinks && (
                      <MenuSwitchRow
                        icon={<Link2 className="h-3.5 w-3.5" />}
                        label="Spec Governance Links"
                        checked={showSpecGovernanceLinks}
                        dataToggle="spec-governance-links"
                        onToggle={onToggleSpecGovernanceLinks}
                      />
                    )}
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

                {/* Section 4: Reference, Theme & Shortcuts */}
                <div className="space-y-0.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                  <div className="px-2 pb-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Reference, Theme &amp; Shortcuts
                  </div>

                  <a
                    href={handbookHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    data-handbook-pdf-link="true"
                    onClick={() => viewMenu.close()}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100/90 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800/80 dark:hover:text-white"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FileDown className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                      <span className="truncate">Handbook PDF</span>
                    </span>
                    <span className="shrink-0 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                      A4 PDF
                    </span>
                  </a>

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
