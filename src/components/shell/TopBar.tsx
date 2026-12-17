import { useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  GitBranch,
  GitCompare,
  Layers,
  LayoutGrid,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { Entity, Flow, PlaneId, PlaneIdValues } from '../../schema/atlas';
import { PLANE_META, planeColor, planeTint } from './planeMeta';
import { PlaneLegendPopover } from './PlaneLegend';
import { ShortcutHelpPopover } from './ShortcutHelp';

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
  activePlanes: PlaneId[];
  onTogglePlane: (plane: PlaneId) => void;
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
}

export function TopBar({
  title = 'Storage Protocol Atlas',
  homeHref,
  homeLabel = 'Hub',
  entities,
  flows,
  zoomEntityId,
  onZoomChange,
  activePlanes,
  onTogglePlane,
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
}: TopBarProps) {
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

  const entityById = useMemo(
    () => new Map(entities.map((e) => [e.id, e])),
    [entities],
  );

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

  const activeFlow = useMemo(
    () => flows.find((f) => f.id === activeFlowId) ?? null,
    [flows, activeFlowId],
  );

  const compareFlow = useMemo(
    () => flows.find((f) => f.id === compareFlowId) ?? null,
    [flows, compareFlowId],
  );

  const activePlaneSet = useMemo(() => new Set(activePlanes), [activePlanes]);

  return (
    <header className="z-30 flex flex-col gap-2 border-b border-slate-200 bg-white/95 px-3 py-2 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95 sm:px-4">
      {/* Primary Toolbar Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Brand + Search + Breadcrumbs */}
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
          {homeHref && (
            <a
              href={homeHref}
              title={`Back to ${homeLabel}`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{homeLabel}</span>
            </a>
          )}
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
              <Layers className="h-4 w-4" />
            </div>
            <span className="truncate font-display text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {title}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700/80 dark:bg-[#0F172A] dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-200"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden rounded border border-slate-200 bg-white px-1 font-mono text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 sm:inline">
              &#8984;K
            </kbd>
          </button>

          {/* Recursive Zoom Breadcrumbs */}
          <nav
            aria-label="Hierarchy breadcrumbs"
            className="flex min-w-0 max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-slate-200/80 bg-slate-50/70 px-2 py-1 text-xs dark:border-slate-800 dark:bg-slate-900/60"
          >
            <button
              type="button"
              onClick={() => onZoomChange(null)}
              className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                zoomEntityId === null
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Root
            </button>
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <div key={crumb.id} className="flex items-center gap-1 shrink-0">
                  <ChevronRight className="h-3 w-3 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => onZoomChange(crumb.id)}
                    className={`whitespace-nowrap rounded px-1.5 py-0.5 font-medium transition-colors ${
                      isLast
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {crumb.shortLabel || crumb.name}
                  </button>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Right: Flow Picker, Compare, Iso/Micro View Mode, Theme Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Flow Picker */}
          <button
            type="button"
            onClick={onOpenFlowPicker}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              activeFlow
                ? 'border-blue-500/50 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-400/50 dark:bg-blue-950/50 dark:text-blue-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5 shrink-0" />
            <span className="max-w-[150px] truncate sm:max-w-[190px]">
              {activeFlow ? activeFlow.title : 'Select Flow'}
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
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  compareEnabled
                    ? 'border-violet-500 bg-violet-50 text-violet-700 dark:border-violet-400 dark:bg-violet-950/50 dark:text-violet-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <GitCompare className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Compare</span>
              </button>

              {compareEnabled && (
                onOpenComparePicker ? (
                  <button
                    type="button"
                    onClick={onOpenComparePicker}
                    className="inline-flex max-w-[170px] items-center gap-1.5 truncate rounded-lg border border-amber-500/40 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-200"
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
                    className="max-w-[180px] rounded-lg border border-amber-500/40 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 focus:outline-none dark:border-amber-400/40 dark:bg-amber-950/50 dark:text-amber-200"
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
                )
              )}
            </div>
          )}

          {/* View Mode Toggle (Iso / Micro) */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => onViewModeChange('iso')}
              aria-label="Isometric topology view"
              title="Isometric topology view"
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'iso'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Iso</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('micro')}
              aria-label="Micro state view"
              title="Micro state view (queues, registers, mappings)"
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'micro'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Micro</span>
            </button>
          </div>

          {/* Keyboard shortcut help (also toggled by "?") */}
          <ShortcutHelpPopover className="hidden sm:block" />

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Semantic Plane Filter Pills Row */}
      <div className="-mx-3 flex flex-nowrap items-center gap-1 overflow-x-auto px-3 pb-0.5 sm:mx-0 sm:flex-wrap sm:gap-1.5 sm:overflow-visible sm:px-0 sm:pb-0">
        <span className="mr-1 hidden text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 sm:inline">
          Planes
        </span>
        {PlaneIdValues.map((plane) => {
          const meta = PLANE_META[plane];
          const isActive = activePlaneSet.has(plane);
          return (
            <button
              key={plane}
              type="button"
              onClick={() => onTogglePlane(plane)}
              aria-pressed={isActive}
              title={`${meta.label} — ${meta.description}\n(click to ${isActive ? 'hide' : 'show'})`}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] font-medium transition-all sm:gap-1.5 sm:px-2.5 ${
                isActive
                  ? 'text-slate-900 shadow-sm dark:text-slate-100'
                  : 'border-slate-200 bg-transparent text-slate-500 opacity-70 hover:opacity-100 dark:border-slate-800 dark:text-slate-400'
              }`}
              style={
                isActive
                  ? {
                      borderColor: planeColor(plane),
                      backgroundColor: planeTint(plane, 12),
                    }
                  : undefined
              }
            >
              <span
                className="h-1.5 w-1.5 rounded-full sm:h-2 sm:w-2"
                style={{ backgroundColor: planeColor(plane) }}
              />
              <span className="sm:hidden">{meta.short}</span>
              <span className="hidden sm:inline">{meta.label}</span>
            </button>
          );
        })}
        <PlaneLegendPopover />
      </div>
    </header>
  );
}
