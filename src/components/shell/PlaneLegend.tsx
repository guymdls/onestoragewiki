import { Info } from 'lucide-react';
import { PLANE_META, PLANE_ORDER, planeColor } from './planeMeta';
import { usePopover } from './usePopover';

/** Static list of the 5 semantic planes with color swatches and explanations. */
export function PlaneLegendList({ compact = false }: { compact?: boolean }) {
  return (
    <ul className={compact ? 'space-y-1.5' : 'space-y-2'}>
      {PLANE_ORDER.map((plane) => {
        const meta = PLANE_META[plane];
        return (
          <li key={plane} className="flex items-start gap-2">
            <span
              aria-hidden
              className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white dark:ring-slate-900"
              style={{ backgroundColor: planeColor(plane) }}
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {meta.label}
              </div>
              {!compact && (
                <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                  {meta.description}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** "What do the colors mean?" button + popover for the TopBar. */
export function PlaneLegendPopover() {
  const { open, toggle, ref } = usePopover<HTMLDivElement>();

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Plane color legend"
        title="What do the plane colors mean?"
        className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] font-medium transition-colors sm:px-2 ${
          open
            ? 'border-slate-400 bg-slate-100 text-slate-900 dark:border-slate-500 dark:bg-slate-800 dark:text-white'
            : 'border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
        }`}
      >
        <Info className="h-3 w-3" />
        <span>Legend</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Plane color legend"
          className="fixed left-3 right-3 z-50 mt-2 rounded-xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-[#0F172A] sm:absolute sm:left-0 sm:right-auto sm:w-80"
        >
          <div className="mb-2 font-display text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Semantic planes
          </div>
          <PlaneLegendList />
          <div className="mt-3 space-y-1 border-t border-slate-200 pt-2 text-[11px] leading-snug text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <p>
              Every block and link is tagged with the planes it participates in. Click a plane
              pill to hide or show it on the canvas.
            </p>
            <p>
              <span className="font-semibold text-slate-800 dark:text-slate-100">Zones</span> are
              top-level domains — double-click one to drill in.{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                Animated links
              </span>{' '}
              show traffic for the current flow step; mutated state glows in the fault color.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
