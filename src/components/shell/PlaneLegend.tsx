import { Info } from 'lucide-react';
import { WIRE_STYLE_FAMILIES, type WireStyleFamily } from '../iso/isoMath';
import { DIRECTION_COLORS } from '../../lib/specTrace';
import { PLANE_META, PLANE_ORDER, planeColor } from './planeMeta';
import { usePopover } from './usePopover';

function WireStyleSwatch({
  family,
  theme,
}: {
  family: WireStyleFamily;
  theme: 'light' | 'dark';
}) {
  const stroke = theme === 'dark' ? family.darkColor : family.lightColor;

  return (
    <svg width="28" height="10" viewBox="0 0 28 10" aria-hidden className="shrink-0">
      {family.pattern === 'twin-rail' ? (
        <>
          <line x1="1" y1="3.4" x2="27" y2="3.4" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <line x1="1" y1="6.8" x2="27" y2="6.8" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
        </>
      ) : family.pattern === 'dual-track' ? (
        <>
          <line x1="1" y1="3.5" x2="27" y2="3.5" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
          <line x1="1" y1="6.7" x2="27" y2="6.7" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" opacity="0.72" />
        </>
      ) : family.pattern === 'power-ticks' ? (
        <>
          <line x1="1" y1="5" x2="27" y2="5" stroke={stroke} strokeWidth={family.width} strokeLinecap="round" />
          <line x1="8" y1="2.2" x2="8" y2="7.8" stroke={stroke} strokeWidth="1.2" opacity="0.85" />
          <line x1="15" y1="2.2" x2="15" y2="7.8" stroke={stroke} strokeWidth="1.2" opacity="0.85" />
          <line x1="22" y1="2.2" x2="22" y2="7.8" stroke={stroke} strokeWidth="1.2" opacity="0.85" />
        </>
      ) : (
        <line
          x1="1"
          y1="5"
          x2="27"
          y2="5"
          stroke={stroke}
          strokeWidth={family.width}
          strokeDasharray={family.dashArray}
          strokeLinecap={family.strokeLinecap ?? 'butt'}
        />
      )}
    </svg>
  );
}

function resolveLegendTheme(theme?: 'light' | 'dark'): 'light' | 'dark' {
  if (theme) return theme;
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark';
  }
  return 'light';
}

/**
 * Compact visual key for the 7 wire styles (`WIRE_STYLE_FAMILIES`), directional I/O trace markers,
 * spec badges, and 3D layer elevations — consistent with the on-canvas IsoLegend.
 */
export function WireAndTraceLegend({ theme }: { theme?: 'light' | 'dark' }) {
  const effectiveTheme = resolveLegendTheme(theme);

  return (
    <div className="space-y-3">
      {/* 7-Family Wire Grammar (shared with IsoLink & IsoLegend) */}
      <div>
        <div className="mb-1.5 font-display text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Wires &amp; Buses
        </div>
        <ul className="space-y-1">
          {WIRE_STYLE_FAMILIES.map((family) => (
            <li
              key={family.id}
              className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200"
            >
              <WireStyleSwatch family={family} theme={effectiveTheme} />
              <span className="truncate font-medium">{family.label}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Directional I/O Trace & Spec Badges */}
      <div className="border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
        <div className="mb-1.5 font-display text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          I/O Trace &amp; Spec Markers
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200/80 bg-slate-50/80 px-1.5 py-1 dark:border-slate-800 dark:bg-slate-900/70">
            <span
              aria-hidden
              className="inline-block h-1.5 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: DIRECTION_COLORS.in }}
            />
            <span className="truncate font-mono text-[10px]">← IN</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200/80 bg-slate-50/80 px-1.5 py-1 dark:border-slate-800 dark:bg-slate-900/70">
            <span
              aria-hidden
              className="inline-block h-1.5 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: DIRECTION_COLORS.out }}
            />
            <span className="truncate font-mono text-[10px]">→ OUT</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200/80 bg-slate-50/80 px-1.5 py-1 dark:border-slate-800 dark:bg-slate-900/70">
            <span
              aria-hidden
              className="inline-block h-1.5 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: DIRECTION_COLORS.bi }}
            />
            <span className="truncate font-mono text-[10px]">⇄ I/O</span>
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden
              className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-cyan-600 font-mono text-[9px] font-bold text-white"
            >
              1
            </span>
            <span>Port #</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden
              className="inline-flex h-4 w-4 items-center justify-center rounded bg-blue-600 font-mono text-[9px] font-bold text-white"
            >
              1
            </span>
            <span>Spec Lens #</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span aria-hidden className="inline-flex items-center gap-0.5">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            </span>
            <span>Spec Dots</span>
          </span>
        </div>
      </div>

      {/* 3D Elevation Layer Cue */}
      <div className="border-t border-slate-200/80 pt-2 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden
              className="inline-block h-2.5 w-3.5 rounded-sm border border-slate-500 bg-slate-200 dark:border-slate-400 dark:bg-slate-700"
            />
            <span>Solid PCB (Z=0)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden
              className="inline-block h-2.5 w-3.5 rounded-sm border border-dashed border-sky-500 bg-sky-500/10 dark:border-sky-400"
            />
            <span>Glass Stack (Z+1/2)</span>
          </span>
        </div>
      </div>
    </div>
  );
}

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
export function PlaneLegendPopover({ theme }: { theme?: 'light' | 'dark' } = {}) {
  const { open, toggle, ref } = usePopover<HTMLDivElement>();

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Visual legend: wires, I/O trace and planes"
        title="Wires, I/O trace & semantic plane legend"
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
          aria-label="Visual legend: wires, I/O trace and semantic planes"
          className="fixed left-3 right-3 z-50 mt-2 max-h-[78vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-[#0F172A] sm:absolute sm:left-0 sm:right-auto sm:w-[332px]"
        >
          <WireAndTraceLegend theme={theme} />

          <div className="mt-3 border-t border-slate-200 pt-2.5 dark:border-slate-800">
            <div className="mb-1.5 font-display text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Semantic Planes
            </div>
            <PlaneLegendList compact />
          </div>

          <div className="mt-3 space-y-1 border-t border-slate-200 pt-2 text-[11px] leading-snug text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <p>
              Press <kbd className="rounded border border-slate-300 bg-slate-50 px-1 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">L</kbd> to toggle the collapsible on-canvas legend anytime.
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
