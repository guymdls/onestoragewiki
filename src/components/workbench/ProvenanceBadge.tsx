import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ResolvedStackProfile } from '../../lib/stackConfigurator';
import type { ThemeMode } from '../../lib/theme';
import type {
  EngineeringWorkbench,
  RequirementLevel,
  SpecProvenance,
} from '../../schema/atlas';
import { CopyButton } from '../shell/CopyButton';

/**
 * Shared prop contract implemented by all 4 specialized 3D workbench views:
 * - ParallelArrayArenaView (`parallel-array-arena`)
 * - CommandNegativeTesterView (`command-negative-tester`)
 * - SpecLogStateMachineView (`spec-log-statemachine`)
 * - EeBoardPowerPlpView (`ee-board-power-plp`)
 */
export interface WorkbenchViewProps<T = EngineeringWorkbench> {
  workbench: T;
  theme: ThemeMode;
  stackProfile: ResolvedStackProfile | null;
  onNavigateToEntity: (entityId: string) => void;
  onStartFlow: (flowId: string) => void;
}

export interface ProvenanceBadgeProps {
  provenance: SpecProvenance;
  compact?: boolean;
  className?: string;
}

const REQ_LEVEL_STYLE: Record<RequirementLevel, string> = {
  mandatory:
    'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-200',
  recommended:
    'border-sky-500/40 bg-sky-500/15 text-sky-800 dark:border-sky-400/40 dark:bg-sky-500/20 dark:text-sky-200',
  conditional:
    'border-blue-500/40 bg-blue-500/15 text-blue-800 dark:border-blue-400/40 dark:bg-blue-500/20 dark:text-blue-200',
  optional:
    'border-slate-400/45 bg-slate-500/10 text-slate-700 dark:border-slate-500/45 dark:bg-slate-500/20 dark:text-slate-200',
  informative:
    'border-cyan-500/40 bg-cyan-500/15 text-cyan-800 dark:border-cyan-400/40 dark:bg-cyan-500/20 dark:text-cyan-200',
  prohibited:
    'border-rose-500/45 bg-rose-500/15 text-rose-800 dark:border-rose-400/45 dark:bg-rose-500/20 dark:text-rose-200',
};

interface PopoverCoords {
  left: number;
  top: number;
  width: number;
}

function computePopoverCoords(
  anchor: HTMLElement,
  estimatedHeight: number,
): PopoverCoords {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const margin = 12;
  const gap = 8;
  const width = Math.min(360, Math.max(250, vw - margin * 2));
  const rect = anchor.getBoundingClientRect();

  let left = rect.left;
  if (left + width > vw - margin) {
    left = Math.max(margin, rect.right - width);
  }
  left = Math.max(margin, Math.min(vw - width - margin, left));

  const spaceBelow = vh - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  let top = rect.bottom + gap;
  if (spaceBelow < estimatedHeight + gap && spaceAbove > spaceBelow) {
    top = Math.max(margin, rect.top - estimatedHeight - gap);
  } else {
    top = Math.min(vh - estimatedHeight - margin, top);
  }

  return { left, top: Math.max(margin, top), width };
}

/**
 * Zero-hallucination provenance badge distinguishing normative specification rules
 * (`normative-spec`) from non-normative vendor/microarchitecture examples (`implementation-example`).
 * Hovering peeks the full citation card; clicking pins it so citations can be copied.
 */
export function ProvenanceBadge({
  provenance,
  compact = false,
  className = '',
}: ProvenanceBadgeProps) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const isNormative = provenance.status === 'normative-spec';
  const reqLevel: RequirementLevel | undefined = provenance.requirementLevel;

  const cancelCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleHoverClose = useCallback(() => {
    cancelCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 150);
  }, [cancelCloseTimer]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const measuredH = popoverRef.current?.getBoundingClientRect().height ?? 210;
    setCoords(computePopoverCoords(el, Math.max(120, Math.ceil(measuredH))));
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition, provenance]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = () => updatePosition();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinned(false);
        setOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setPinned(false);
      setOpen(false);
    };

    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, updatePosition]);

  useEffect(
    () => () => {
      cancelCloseTimer();
    },
    [cancelCloseTimer],
  );

  const reqLabelUpper = (reqLevel ?? 'normative').toUpperCase();
  const badgeText = isNormative
    ? compact
      ? `SPEC · ${reqLabelUpper}`
      : `NORMATIVE SPEC · ${reqLabelUpper}`
    : compact
      ? 'EXAMPLE · NON-NORMATIVE'
      : 'IMPLEMENTATION EXAMPLE · NON-NORMATIVE';

  const triggerClasses = isNormative
    ? 'border-emerald-500/45 bg-emerald-50 text-emerald-800 hover:border-emerald-500 hover:bg-emerald-100/80 dark:border-emerald-400/40 dark:bg-emerald-950/55 dark:text-emerald-200 dark:hover:border-emerald-400 dark:hover:bg-emerald-950/80'
    : 'border-amber-500/50 bg-amber-50 text-amber-900 hover:border-amber-500 hover:bg-amber-100/80 dark:border-amber-400/45 dark:bg-amber-950/55 dark:text-amber-200 dark:hover:border-amber-400 dark:hover:bg-amber-950/80';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-provenance-badge="true"
        data-provenance-status={provenance.status}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={`${badgeText} — ${provenance.specName} (${provenance.sectionRef}). Click to inspect full citation.`}
        onMouseEnter={() => {
          cancelCloseTimer();
          setOpen(true);
        }}
        onMouseLeave={() => {
          if (!pinned) scheduleHoverClose();
        }}
        onClick={(e) => {
          e.stopPropagation();
          cancelCloseTimer();
          if (open && pinned) {
            setPinned(false);
            setOpen(false);
          } else {
            setPinned(true);
            setOpen(true);
          }
        }}
        className={`inline-flex max-w-full cursor-pointer items-center gap-1 rounded-full border font-mono font-bold uppercase tracking-wider transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[9.5px]'
        } ${triggerClasses} ${className}`}
      >
        {isNormative ? (
          <ShieldCheck
            className={`${compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} shrink-0 text-emerald-600 dark:text-emerald-400`}
          />
        ) : (
          <AlertTriangle
            className={`${compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} shrink-0 text-amber-600 dark:text-amber-400`}
          />
        )}
        <span className="truncate">{badgeText}</span>
        <ChevronDown
          className={`h-2.5 w-2.5 shrink-0 opacity-70 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={`Provenance details: ${badgeText}`}
            data-provenance-popover="true"
            data-provenance-status={provenance.status}
            onMouseEnter={cancelCloseTimer}
            onMouseLeave={() => {
              if (!pinned) scheduleHoverClose();
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: Math.round(coords.left),
              top: Math.round(coords.top),
              width: Math.round(coords.width),
            }}
            className="z-[95] overflow-hidden rounded-xl border border-slate-200 bg-white/98 text-slate-900 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-[#0F172A]/98 dark:text-slate-100"
          >
            {/* Top accent strip */}
            <div
              className={`h-[3px] w-full ${
                isNormative
                  ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500'
                  : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-400'
              }`}
            />

            <div className="space-y-2.5 p-3">
              {/* Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {isNormative ? (
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  )}
                  <div className="min-w-0">
                    <div
                      className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
                        isNormative
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {isNormative ? 'Normative Specification' : 'Implementation Example'}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                      {provenance.specName}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {isNormative && reqLevel && (
                    <span
                      className={`rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${REQ_LEVEL_STYLE[reqLevel]}`}
                    >
                      {reqLevel}
                    </span>
                  )}
                  {!isNormative && (
                    <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-200">
                      Non-Normative
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label="Close provenance details"
                    onClick={() => {
                      setPinned(false);
                      setOpen(false);
                    }}
                    className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Section Reference */}
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/90 px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-900/80">
                <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Section
                </span>
                <span className="truncate font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {provenance.sectionRef}
                </span>
              </div>

              {/* Implementation Note (mandatory for non-normative examples) */}
              {provenance.implementationNote && (
                <div className="rounded-lg border border-amber-500/35 bg-amber-50/85 px-2.5 py-2 text-[11px] leading-relaxed text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/40 dark:text-amber-100">
                  <div className="mb-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    Vendor / Microarchitecture Note
                  </div>
                  <p>{provenance.implementationNote}</p>
                </div>
              )}

              {/* Exact Citation + Copy Button */}
              <div className="space-y-1 border-t border-slate-200/80 pt-2 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <BookOpen className="h-3 w-3 shrink-0" />
                    <span>Source Citation</span>
                  </span>
                  <CopyButton text={provenance.sourceCitation} label="Copy source citation" />
                </div>
                <p className="break-words rounded-md border border-slate-200/70 bg-slate-50/80 px-2 py-1 font-mono text-[10.5px] leading-snug text-slate-700 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-300">
                  {provenance.sourceCitation}
                </p>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
