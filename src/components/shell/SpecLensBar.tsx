import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, ChevronDown, Sparkles, X } from 'lucide-react';
import {
  DIRECTION_COLORS,
  isPrimarySpec,
  type SpecCatalog,
  type SpecCatalogEntry,
} from '../../lib/specTrace';
import { usePopover } from './usePopover';

export interface SpecLensBarProps {
  specCatalog: SpecCatalog;
  activeSpecLensId: string | null;
  hoverSpecLensId?: string | null;
  /** Retained for backward-compatibility; app-wide Reset View lives in the canvas toolbar. */
  hasActiveTraceOrSelection?: boolean;
  onSelectSpecLens: (specId: string | null) => void;
  onHoverSpecLens?: (specId: string | null) => void;
  /** Retained as optional for backward-compatibility; app-wide Reset View lives in the canvas toolbar. */
  onReset?: () => void;
  /** Optional close callback to collapse the Spec Lens bar. */
  onClose?: () => void;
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

/**
 * Responsive desktop inline chip budget so the top 8 industry specifications fit
 * cleanly on 1440px+ without clipped partial dots, scaling down gracefully on narrower desktops.
 */
function getDesktopInlineCap(width: number): number {
  if (width >= 1360) return 8;
  if (width >= 1180) return 6;
  if (width >= 1024) return 5;
  return 4;
}

function formatSpecTooltip(spec: SpecCatalogEntry): string {
  const blockCount = spec.directEntityIds.size;
  const busCount = spec.directBusIds.size;
  return `${spec.fullName} — ${blockCount} block${
    blockCount === 1 ? '' : 's'
  }${busCount > 0 ? `, ${busCount} bus${busCount === 1 ? '' : 'es'}` : ''}`;
}

export function SpecLensBar({
  specCatalog,
  activeSpecLensId,
  hoverSpecLensId = null,
  onSelectSpecLens,
  onHoverSpecLens,
  onClose,
}: SpecLensBarProps) {
  const moreMenu = usePopover<HTMLDivElement>();

  const [inlineCap, setInlineCap] = useState<number>(() =>
    typeof window !== 'undefined' ? getDesktopInlineCap(window.innerWidth) : 8,
  );

  useEffect(() => {
    const onResize = () => {
      setInlineCap(getDesktopInlineCap(window.innerWidth));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const { primarySpecs, moreSpecs, moreIndustrySpecs, moreBookSpecs } = useMemo(() => {
    const primary: SpecCatalogEntry[] = [];
    const more: SpecCatalogEntry[] = [];

    for (const spec of specCatalog.specs) {
      if (isPrimarySpec(spec) && primary.length < inlineCap) {
        primary.push(spec);
      } else {
        more.push(spec);
      }
    }

    // Fallback if a custom registry only defines reference books
    if (primary.length === 0 && more.length > 0) {
      const slicedPrimary = more.slice(0, inlineCap);
      const slicedMore = more.slice(inlineCap);
      return {
        primarySpecs: slicedPrimary,
        moreSpecs: slicedMore,
        moreIndustrySpecs: slicedMore.filter((s) => isPrimarySpec(s)),
        moreBookSpecs: slicedMore.filter((s) => !isPrimarySpec(s)),
      };
    }

    return {
      primarySpecs: primary,
      moreSpecs: more,
      moreIndustrySpecs: more.filter((s) => isPrimarySpec(s)),
      moreBookSpecs: more.filter((s) => !isPrimarySpec(s)),
    };
  }, [specCatalog.specs, inlineCap]);

  const activeMoreSpec = useMemo(
    () => moreSpecs.find((s) => s.id === activeSpecLensId) ?? null,
    [moreSpecs, activeSpecLensId],
  );

  const renderSpecChip = (spec: SpecCatalogEntry, compactDesktop = false) => {
    const isActive = activeSpecLensId === spec.id;
    const isPreviewed = !isActive && hoverSpecLensId === spec.id;
    const tooltip = formatSpecTooltip(spec);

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
        className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border py-0.5 text-[11px] transition-all ${
          compactDesktop ? 'px-2' : 'px-2.5'
        } ${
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
  };

  const renderPopoverSpecRow = (spec: SpecCatalogEntry) => {
    const isActive = activeSpecLensId === spec.id;
    const blockCount = spec.directEntityIds.size;
    const busCount = spec.directBusIds.size;
    const tooltip = formatSpecTooltip(spec);

    return (
      <button
        key={spec.id}
        type="button"
        role="menuitemradio"
        aria-checked={isActive}
        title={tooltip}
        onClick={() => {
          onSelectSpecLens(isActive ? null : spec.id);
          moreMenu.close();
        }}
        onMouseLeave={() => {
          if (hoverSpecLensId === spec.id) onHoverSpecLens?.(null);
        }}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
          isActive
            ? 'bg-blue-50 font-semibold text-slate-950 dark:bg-blue-950/50 dark:text-white'
            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/75'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden
            className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/15"
            style={{ backgroundColor: spec.color }}
          />
          <span className="min-w-0">
            <span className="block truncate leading-tight">{spec.shortLabel}</span>
            {spec.fullName !== spec.shortLabel && (
              <span className="block truncate text-[10px] font-normal text-slate-500 dark:text-slate-400">
                {spec.fullName}
              </span>
            )}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <span
            className="rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            title={`${blockCount} block${blockCount === 1 ? '' : 's'}${
              busCount > 0 ? `, ${busCount} bus${busCount === 1 ? '' : 'es'}` : ''
            }`}
          >
            {blockCount} {blockCount === 1 ? 'blk' : 'blks'}
          </span>
          {isActive && <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />}
        </span>
      </button>
    );
  };

  return (
    <div
      role="region"
      aria-label="Specification lens and I/O trace controls"
      className={`relative flex min-h-[38px] shrink-0 items-center justify-between gap-2 border-b border-slate-200/90 bg-white/95 px-3 py-1 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95 sm:px-4 ${
        moreMenu.open ? 'z-40' : 'z-30'
      }`}
    >
      {/* Mobile (< 768px): horizontally scrollable chip strip with smooth right-edge fade */}
      <div
        className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5 pr-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:hidden"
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

        {specCatalog.specs.map((spec) => renderSpecChip(spec, false))}
      </div>

      {/* Desktop (>= 768px): crisp single-row primary specs + "+N more ▾" popover */}
      <div className="hidden min-w-0 flex-1 items-center gap-1 py-0.5 md:flex">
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

        {primarySpecs.map((spec) => renderSpecChip(spec, true))}

        {moreSpecs.length > 0 && (
          <div ref={moreMenu.ref} className="relative shrink-0">
            <button
              type="button"
              onClick={moreMenu.toggle}
              aria-haspopup="menu"
              aria-expanded={moreMenu.open}
              aria-label={`Show ${moreSpecs.length} more specifications and references`}
              title={
                activeMoreSpec
                  ? `Active: ${activeMoreSpec.fullName} — browse all ${moreSpecs.length} additional specifications & reference books`
                  : `Browse ${moreSpecs.length} more specifications & reference books`
              }
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] transition-all ${
                activeMoreSpec
                  ? 'font-bold text-slate-950 shadow-sm dark:text-white'
                  : moreMenu.open
                    ? 'border-slate-400 bg-slate-100 font-semibold text-slate-900 dark:border-slate-500 dark:bg-slate-800 dark:text-white'
                    : 'border-slate-200 bg-slate-50/90 font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
              style={
                activeMoreSpec
                  ? {
                      borderColor: activeMoreSpec.color,
                      backgroundColor: hexToRgba(activeMoreSpec.color, 0.15),
                      boxShadow: `0 0 0 1px ${hexToRgba(activeMoreSpec.color, 0.25)}`,
                    }
                  : undefined
              }
            >
              {activeMoreSpec ? (
                <>
                  <span
                    aria-hidden
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: activeMoreSpec.color }}
                  />
                  <span className="max-w-[92px] truncate">{activeMoreSpec.shortLabel}</span>
                  {moreSpecs.length > 1 && (
                    <span className="font-mono text-[10px] opacity-75">
                      +{moreSpecs.length - 1}
                    </span>
                  )}
                </>
              ) : (
                <span>+{moreSpecs.length} more</span>
              )}
              <ChevronDown
                className={`h-3 w-3 shrink-0 opacity-80 transition-transform ${
                  moreMenu.open ? 'rotate-180' : ''
                }`}
              />
            </button>

            {moreMenu.open && (
              <div
                role="menu"
                aria-label="Additional specifications and reference books"
                className="absolute right-0 top-full z-40 mt-1.5 w-80 max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0F172A] xl:left-0 xl:right-auto"
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    More Specs &amp; References
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                    {moreSpecs.length}
                  </span>
                </div>

                <div className="max-h-[min(420px,calc(100vh-140px))] overflow-y-auto p-1.5">
                  {moreIndustrySpecs.length > 0 && (
                    <div>
                      {moreBookSpecs.length > 0 && (
                        <div className="px-2 pb-1 pt-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          Industry Specifications
                        </div>
                      )}
                      <div className="space-y-0.5">
                        {moreIndustrySpecs.map((spec) => renderPopoverSpecRow(spec))}
                      </div>
                    </div>
                  )}

                  {moreIndustrySpecs.length > 0 && moreBookSpecs.length > 0 && (
                    <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />
                  )}

                  {moreBookSpecs.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1 px-2 pb-1 pt-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        <BookOpen className="h-3 w-3" />
                        <span>Reference Books</span>
                      </div>
                      <div className="space-y-0.5">
                        {moreBookSpecs.map((spec) => renderPopoverSpecRow(spec))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Compact I/O Trace direction legend (desktop) */}
      <div className="flex shrink-0 items-center gap-2">
        <div
          aria-label="I/O trace direction legend"
          className="hidden items-center gap-2 border-l border-slate-200/90 pl-2.5 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400 lg:flex"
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

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide specification lens bar"
            title="Hide Spec Lens bar"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
