import { RotateCcw, Sparkles } from 'lucide-react';
import {
  DIRECTION_COLORS,
  type SpecCatalog,
} from '../../lib/specTrace';

export interface SpecLensBarProps {
  specCatalog: SpecCatalog;
  activeSpecLensId: string | null;
  hoverSpecLensId?: string | null;
  hasActiveTraceOrSelection: boolean;
  onSelectSpecLens: (specId: string | null) => void;
  onHoverSpecLens?: (specId: string | null) => void;
  onReset: () => void;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(2, 132, 199, ${alpha})`;
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function SpecLensBar({
  specCatalog,
  activeSpecLensId,
  hoverSpecLensId = null,
  hasActiveTraceOrSelection,
  onSelectSpecLens,
  onHoverSpecLens,
  onReset,
}: SpecLensBarProps) {
  const showReset = hasActiveTraceOrSelection || activeSpecLensId !== null;

  return (
    <div
      role="region"
      aria-label="Specification lens and I/O trace controls"
      className="z-20 flex min-h-[38px] shrink-0 items-center justify-between gap-2 border-b border-slate-200/90 bg-white/95 px-3 py-1 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95 sm:px-4"
    >
      {/* Left: SPEC LENS label + Off button + dynamically discovered Spec Chips */}
      <div
        className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5 pr-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          maskImage: 'linear-gradient(to right, black calc(100% - 24px), transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to right, black calc(100% - 24px), transparent 100%)',
        }}
      >
        <span className="inline-flex shrink-0 items-center gap-1 pr-1 font-display text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <Sparkles className="h-3 w-3 text-blue-600 dark:text-blue-400" />
          <span>Spec Lens</span>
        </span>

        <button
          type="button"
          onClick={() => onSelectSpecLens(null)}
          aria-pressed={activeSpecLensId === null}
          title="Turn off Specification Lens overlay"
          className={`shrink-0 cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
            activeSpecLensId === null
              ? 'border-transparent bg-slate-900 text-white shadow-sm dark:bg-blue-600 dark:text-white'
              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white'
          }`}
        >
          Off
        </button>

        {specCatalog.specs.map((spec) => {
          const isActive = activeSpecLensId === spec.id;
          const isPreviewed = !isActive && hoverSpecLensId === spec.id;
          const blockCount = spec.directEntityIds.size;
          const busCount = spec.directBusIds.size;
          const tooltip = `${spec.fullName} — ${blockCount} block${
            blockCount === 1 ? '' : 's'
          }${busCount > 0 ? `, ${busCount} bus${busCount === 1 ? '' : 'es'}` : ''}`;

          return (
            <button
              key={spec.id}
              type="button"
              onClick={() => onSelectSpecLens(isActive ? null : spec.id)}
              onMouseLeave={() => {
                if (hoverSpecLensId === spec.id) onHoverSpecLens?.(null);
              }}
              aria-pressed={isActive}
              title={tooltip}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] transition-all ${
                isActive
                  ? 'font-bold text-slate-950 shadow-sm dark:text-white'
                  : isPreviewed
                    ? 'font-semibold text-slate-900 dark:text-white'
                    : 'border-slate-200 bg-white/80 font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 dark:border-slate-700/90 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
              style={
                isActive
                  ? {
                      borderColor: spec.color,
                      backgroundColor: hexToRgba(spec.color, 0.15),
                      boxShadow: `0 0 0 1px ${hexToRgba(spec.color, 0.25)}`,
                    }
                  : isPreviewed
                    ? {
                        borderColor: spec.color,
                        backgroundColor: hexToRgba(spec.color, 0.08),
                      }
                    : undefined
              }
            >
              <span
                aria-hidden
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: spec.color }}
              />
              <span>{spec.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Right: Compact I/O Trace direction legend (desktop) + Reset button */}
      <div className="flex shrink-0 items-center gap-2">
        <div
          aria-label="I/O trace direction legend"
          className="hidden items-center gap-2.5 border-l border-slate-200/90 pl-2.5 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400 lg:flex"
        >
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              aria-hidden
              className="inline-block h-1 w-3.5 rounded-full"
              style={{ backgroundColor: DIRECTION_COLORS.in }}
            />
            <span>Input</span>
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              aria-hidden
              className="inline-block h-1 w-3.5 rounded-full"
              style={{ backgroundColor: DIRECTION_COLORS.out }}
            />
            <span>Output</span>
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              aria-hidden
              className="inline-block h-1 w-3.5 rounded-full"
              style={{ backgroundColor: DIRECTION_COLORS.bi }}
            />
            <span>Both</span>
          </span>
        </div>

        {showReset && (
          <button
            type="button"
            onClick={onReset}
            title="Clear active Spec Lens and I/O selection"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400 dark:hover:border-blue-500/60 dark:hover:bg-blue-950/50"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        )}
      </div>
    </div>
  );
}
