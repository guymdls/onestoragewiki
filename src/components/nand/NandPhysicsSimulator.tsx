import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { DetectedNandArray, NandTierRole } from '../../lib/nandHierarchy';

/* -------------------------------------------------------------------------------------------------
 * NAND Cell & GC Simulator
 *
 * Pure-HTML companion to the SVG cutaway. It is driven by five Blender Cycles renders of the same
 * scene (channels → BGA package → victim block → open block → magnified TLC charge-trap cell), one
 * per operation, and mirrors each render with a page matrix, a TLC Vth strip and readouts.
 * All timings are typical ranges (vendor-specific) — never spec numbers.
 * -----------------------------------------------------------------------------------------------*/

export type NandSimOp = 'idle' | 'program' | 'read' | 'gc' | 'erase';
export type NandSimGcMode = 'standard' | 'fdp';
export type NandPageState = 'valid' | 'stale' | 'free' | 'program' | 'read' | 'gc' | 'erase';
export type NandSimTimingKey = 'tR' | 'tPROG' | 'tBERS';

export interface NandSimOpSpec {
  id: NandSimOp;
  label: string;
  timingKey: NandSimTimingKey | null;
  accent: string;
  summary: string;
  more: string;
}

export const NAND_SIM_TIMING_RANGES: Readonly<Record<NandSimTimingKey, string>> = {
  tR: '~35–90 µs',
  tPROG: '~0.3–3 ms',
  tBERS: '~3–15 ms',
};
export const NAND_SIM_TLC_ENDURANCE = '~3K–10K P/E';
export const NAND_SIM_RANGE_LABEL = 'typical ranges, vendor-specific';
export const NAND_SIM_CITATION = 'Inside Solid State Drives (2nd ed.); vendor datasheets';
export const NAND_SIM_RENDER_BADGE = 'Rendered in Blender 5.3 Cycles';
export const NAND_SIM_GRAY_CODE_NOTE = 'example Gray code; encoding is vendor-specific';
export const NAND_SIM_STEP_MS = 2500;
export const NAND_SIM_REDUCED_MOTION_STEP_MS = 4000;

export const NAND_SIM_OPS: ReadonlyArray<NandSimOpSpec> = [
  {
    id: 'idle',
    label: 'Idle',
    timingKey: null,
    accent: '#64748B',
    summary:
      'The array is quiescent. Block 0 holds valid (green) pages, one stale (red) page left by an earlier overwrite (WL2) and two free wordlines (WL4, WL5); Block 1 is erased and open. Each TLC cell stores 3 bits as one of 8 threshold-voltage (Vth) states.',
    more:
      'NAND pages cannot be overwritten in place: an update is written to a free page and the old copy is marked stale in the FTL mapping table. Stale pages only become usable again once their whole erase block is erased.',
  },
  {
    id: 'program',
    label: 'Program (tPROG)',
    timingKey: 'tPROG',
    accent: '#3B82F6',
    summary:
      'Host data travels over an active channel into the plane’s page/cache register, then is programmed into the next free wordline (WL4). Incremental step pulse programming (ISPP) traps electrons in the nitride layer, shifting each cell’s Vth right toward its target state.',
    more:
      'Pages inside a block are programmed in order. Pulse-and-verify loops repeat until every cell reaches its target level, which is why programming is far slower than reading. Multi-plane operations let several planes program in parallel.',
  },
  {
    id: 'read',
    label: 'Read (tR)',
    timingKey: 'tR',
    accent: '#10B981',
    summary:
      'Only plane 0 is active: the die senses one wordline (WL1) of Block 0 by applying read reference voltages between adjacent Vth states. WL4, programmed in the previous step, now holds valid data. Cells either conduct or not, the result is latched into the page register during tR, then streamed out over the channel.',
    more:
      'TLC needs 7 read reference voltages to separate 8 states; with Gray coding each logical page (lower, middle, upper) needs only a subset of them. LDPC ECC corrects raw bit errors from Vth drift, and read-retry shifts the references when errors exceed ECC capability.',
  },
  {
    id: 'gc',
    label: 'GC Relocation',
    timingKey: null,
    accent: '#F59E0B',
    summary:
      'Later host overwrites have invalidated WL0, WL4 and WL5, so Block 0 is picked as the GC victim: most of its pages are stale. Its two remaining valid pages (WL1 and WL3, amber) are read and re-programmed into WL0–WL1 of open Block 1, after which Block 0 holds no valid data and can be erased.',
    more:
      'Relocation writes are extra NAND writes the host never asked for, which raises write amplification (WAF). Victim selection policy and data placement decide how many valid pages must be copied — compare Standard LBA placement with FDP below.',
  },
  {
    id: 'erase',
    label: 'Block Erase (tBERS)',
    timingKey: 'tBERS',
    accent: '#8B5CF6',
    summary:
      'With no valid data left, all of Block 0 is erased at once: a high erase voltage on the channel side pulls trapped charge out, collapsing every cell back to the ER state. Erase works on whole blocks only, never on single pages. The relocated data now lives as valid pages in Block 1 (WL0–WL1).',
    more:
      'Every program/erase cycle wears the tunnel oxide. TLC endurance is typically ~3K–10K P/E cycles, so FTL wear leveling spreads erases across blocks. The erased block returns to the free pool.',
  },
];

export const NAND_SIM_OP_IDS: ReadonlyArray<NandSimOp> = NAND_SIM_OPS.map((op) => op.id);

export function getNandSimOpSpec(op: NandSimOp): NandSimOpSpec {
  return NAND_SIM_OPS.find((spec) => spec.id === op) ?? NAND_SIM_OPS[0];
}

export function getNextNandSimOp(op: NandSimOp): NandSimOp {
  const idx = NAND_SIM_OP_IDS.indexOf(op);
  return NAND_SIM_OP_IDS[(idx + 1) % NAND_SIM_OP_IDS.length];
}

export function getNandSimAssetPath(op: NandSimOp): string {
  return `${import.meta.env.BASE_URL}cad-sprites/nand-sim/nand-state-${op}.png`;
}

/* ---------------------------------- Page matrix (WL0 = bottom) ---------------------------------- */

export const NAND_SIM_WORDLINE_COUNT = 6;

export interface NandSimPageMatrix {
  victim: ReadonlyArray<NandPageState>;
  open: ReadonlyArray<NandPageState>;
}

/** Mirrors the per-state wordline materials of the Blender scene (index 0 = WL0). */
export const NAND_SIM_PAGE_MATRIX: Readonly<Record<NandSimOp, NandSimPageMatrix>> = {
  idle: {
    victim: ['valid', 'valid', 'stale', 'valid', 'free', 'free'],
    open: ['free', 'free', 'free', 'free', 'free', 'free'],
  },
  program: {
    victim: ['valid', 'valid', 'stale', 'valid', 'program', 'free'],
    open: ['free', 'free', 'free', 'free', 'free', 'free'],
  },
  read: {
    victim: ['valid', 'read', 'stale', 'valid', 'valid', 'free'],
    open: ['free', 'free', 'free', 'free', 'free', 'free'],
  },
  gc: {
    victim: ['stale', 'gc', 'stale', 'gc', 'stale', 'stale'],
    open: ['gc', 'gc', 'free', 'free', 'free', 'free'],
  },
  erase: {
    victim: ['erase', 'erase', 'erase', 'erase', 'erase', 'erase'],
    open: ['valid', 'valid', 'free', 'free', 'free', 'free'],
  },
};

/** FDP variant of the GC step: a reclaim unit holding same-lifetime data, invalidated together. */
export const NAND_SIM_FDP_GC_MATRIX: NandSimPageMatrix = {
  victim: ['stale', 'stale', 'stale', 'stale', 'stale', 'stale'],
  open: ['free', 'free', 'free', 'free', 'free', 'free'],
};

export function getNandSimPageMatrix(op: NandSimOp, gcMode: NandSimGcMode = 'standard'): NandSimPageMatrix {
  if (op === 'gc' && gcMode === 'fdp') return NAND_SIM_FDP_GC_MATRIX;
  return NAND_SIM_PAGE_MATRIX[op];
}

const LIVE_DATA_STATES: ReadonlySet<NandPageState> = new Set<NandPageState>([
  'valid',
  'gc',
  'read',
  'program',
]);

export interface IllustrativeWaf {
  victimPages: number;
  relocatedPages: number;
  hostPages: number;
  nandPages: number;
  waf: number;
}

/**
 * Illustrative WAF for reclaiming one victim block: every live page must be relocated before the
 * erase, and only the remaining pages are freed for new host writes.
 * WAF = (host pages + relocated pages) / host pages.
 */
export function computeIllustrativeWaf(victim: ReadonlyArray<NandPageState>): IllustrativeWaf {
  const victimPages = victim.length;
  const relocatedPages = victim.filter((s) => LIVE_DATA_STATES.has(s)).length;
  const hostPages = victimPages - relocatedPages;
  const nandPages = hostPages + relocatedPages;
  const waf = hostPages > 0 ? nandPages / hostPages : Number.POSITIVE_INFINITY;
  return { victimPages, relocatedPages, hostPages, nandPages, waf };
}

export function summarizePages(states: ReadonlyArray<NandPageState>): Record<NandPageState, number> {
  const out: Record<NandPageState, number> = {
    valid: 0,
    stale: 0,
    free: 0,
    program: 0,
    read: 0,
    gc: 0,
    erase: 0,
  };
  for (const s of states) out[s] += 1;
  return out;
}

/* --------------------------------------- TLC Vth strip ----------------------------------------- */

export interface TlcVthState {
  name: string;
  gray: string;
}

/** Standard 8-state TLC ordering with an example Gray code (encoding is vendor-specific). */
export const TLC_VTH_STATES: ReadonlyArray<TlcVthState> = [
  { name: 'ER', gray: '111' },
  { name: 'P1', gray: '110' },
  { name: 'P2', gray: '100' },
  { name: 'P3', gray: '000' },
  { name: 'P4', gray: '010' },
  { name: 'P5', gray: '011' },
  { name: 'P6', gray: '001' },
  { name: 'P7', gray: '101' },
];

export type VthRole = 'populated' | 'source' | 'target' | 'sensed' | 'relocate' | 'erased' | 'collapsed';

export interface VthHighlight {
  op: NandSimOp;
  roles: ReadonlyArray<VthRole>;
  /** Number of read reference voltages drawn between adjacent states (0 or 7 for TLC). */
  readRefCount: number;
  shift: 'none' | 'right' | 'collapse';
  caption: string;
}

export function getVthHighlight(op: NandSimOp): VthHighlight {
  const n = TLC_VTH_STATES.length;
  switch (op) {
    case 'program':
      return {
        op,
        roles: TLC_VTH_STATES.map((_, i) => (i === 0 ? 'source' : 'target')),
        readRefCount: 0,
        shift: 'right',
        caption: 'ISPP pulses shift Vth right, from ER toward each cell’s target state.',
      };
    case 'read':
      return {
        op,
        roles: TLC_VTH_STATES.map(() => 'sensed'),
        readRefCount: n - 1,
        shift: 'none',
        caption: `${n - 1} read reference voltages sit between adjacent states.`,
      };
    case 'gc':
      return {
        op,
        roles: TLC_VTH_STATES.map(() => 'relocate'),
        readRefCount: n - 1,
        shift: 'none',
        caption: 'Valid pages are sensed, then re-programmed to the same states in Block 1.',
      };
    case 'erase':
      return {
        op,
        roles: TLC_VTH_STATES.map((_, i) => (i === 0 ? 'erased' : 'collapsed')),
        readRefCount: 0,
        shift: 'collapse',
        caption: 'Erase collapses every cell of the block back to ER.',
      };
    case 'idle':
    default:
      return {
        op: 'idle',
        roles: TLC_VTH_STATES.map(() => 'populated'),
        readRefCount: 0,
        shift: 'none',
        caption: '8 Vth states store 3 bits per cell.',
      };
  }
}

/* ------------------------------------------ Callouts ------------------------------------------- */

interface SimCallout {
  key: string;
  label: string;
  sub: string;
  role: NandTierRole;
  x: number;
  y: number;
}

const SIM_CALLOUTS: ReadonlyArray<SimCallout> = [
  { key: 'channels', label: 'Channels', sub: 'ONFI bus', role: 'channel', x: 13, y: 25 },
  { key: 'dies', label: 'Dies', sub: 'LUN0-3', role: 'die', x: 27, y: 68 },
  { key: 'planes', label: 'Planes', sub: '+ page reg', role: 'plane', x: 37, y: 22 },
  { key: 'block0', label: 'Block 0', sub: 'victim', role: 'block', x: 59, y: 28 },
  { key: 'block1', label: 'Block 1', sub: 'open', role: 'block', x: 73, y: 36 },
  { key: 'cell', label: 'TLC cell', sub: 'charge trap', role: 'page', x: 86, y: 45 },
];

const PAGE_STATE_STYLE: Readonly<Record<NandPageState, { color: string; label: string }>> = {
  valid: { color: '#16A34A', label: 'valid' },
  stale: { color: '#E11D48', label: 'stale' },
  free: { color: '#334155', label: 'free' },
  program: { color: '#3B82F6', label: 'prog' },
  read: { color: '#34D399', label: 'read' },
  gc: { color: '#F59E0B', label: 'move' },
  erase: { color: '#8B5CF6', label: 'erase' },
};

const VTH_ROLE_STYLE: Readonly<Record<VthRole, { color: string; height: number; opacity: number }>> = {
  populated: { color: '#64748B', height: 62, opacity: 0.85 },
  source: { color: '#64748B', height: 40, opacity: 0.55 },
  target: { color: '#3B82F6', height: 78, opacity: 1 },
  sensed: { color: '#10B981', height: 62, opacity: 0.9 },
  relocate: { color: '#F59E0B', height: 62, opacity: 0.9 },
  erased: { color: '#8B5CF6', height: 100, opacity: 1 },
  collapsed: { color: '#8B5CF6', height: 10, opacity: 0.35 },
};

function resolveTierEntityId(
  nand: DetectedNandArray | null | undefined,
  role: NandTierRole,
): string | null {
  return nand?.tierByRole[role]?.entity.id ?? null;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

function formatWaf(waf: number): string {
  return Number.isFinite(waf) ? waf.toFixed(2) : '∞';
}

/* ------------------------------------------ Component ------------------------------------------ */

export interface NandPhysicsSimulatorProps {
  theme: 'light' | 'dark';
  nand?: DetectedNandArray | null;
  selectedEntityId?: string | null;
  onSelectEntity?: (entityId: string) => void;
  onHoverEntity?: (entityId: string | null) => void;
  defaultOpen?: boolean;
  defaultOp?: NandSimOp;
  defaultGcMode?: NandSimGcMode;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

export const NandPhysicsSimulator: React.FC<NandPhysicsSimulatorProps> = ({
  theme,
  nand = null,
  selectedEntityId = null,
  onSelectEntity,
  onHoverEntity,
  defaultOpen = false,
  defaultOp = 'idle',
  defaultGcMode = 'standard',
  onOpenChange,
  className = '',
}) => {
  const isDark = theme === 'dark';
  const reducedMotion = usePrefersReducedMotion();
  const [open, setOpen] = useState(defaultOpen);
  const [op, setOp] = useState<NandSimOp>(defaultOp);
  const [playing, setPlaying] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [gcMode, setGcMode] = useState<NandSimGcMode>(defaultGcMode);

  const spec = getNandSimOpSpec(op);
  const matrix = getNandSimPageMatrix(op, gcMode);
  const vth = getVthHighlight(op);
  const wafStandard = useMemo(() => computeIllustrativeWaf(NAND_SIM_PAGE_MATRIX.gc.victim), []);
  const wafFdp = useMemo(() => computeIllustrativeWaf(NAND_SIM_FDP_GC_MATRIX.victim), []);
  const waf = gcMode === 'fdp' ? wafFdp : wafStandard;

  // Preload all five renders as soon as the simulator opens (folded state stays network-calm)
  useEffect(() => {
    if (!open || typeof window === 'undefined' || typeof Image === 'undefined') return;
    for (const id of NAND_SIM_OP_IDS) {
      const img = new Image();
      img.src = getNandSimAssetPath(id);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !playing) return;
    const stepMs = reducedMotion ? NAND_SIM_REDUCED_MOTION_STEP_MS : NAND_SIM_STEP_MS;
    const timer = window.setInterval(() => setOp((prev) => getNextNandSimOp(prev)), stepMs);
    return () => window.clearInterval(timer);
  }, [open, playing, reducedMotion]);

  const toggleOpen = useCallback(() => {
    const next = !open;
    setOpen(next);
    if (!next) setPlaying(false);
    onOpenChange?.(next);
  }, [open, onOpenChange]);

  // Tell the host the simulator is closed when it unmounts (e.g. the NAND card is folded)
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  useEffect(() => () => onOpenChangeRef.current?.(false), []);

  const selectOp = (next: NandSimOp) => {
    setPlaying(false);
    setOp(next);
  };

  const selectRole = (role: NandTierRole) => {
    const id = resolveTierEntityId(nand, role);
    if (id && onSelectEntity) onSelectEntity(id);
  };

  const tierProps = (role: NandTierRole) => {
    const id = resolveTierEntityId(nand, role);
    const clickable = Boolean(id && onSelectEntity);
    return {
      id,
      clickable,
      isSelected: Boolean(id && selectedEntityId === id),
      onMouseEnter: () => {
        if (id) onHoverEntity?.(id);
      },
      onMouseLeave: () => {
        if (id) onHoverEntity?.(null);
      },
    };
  };

  const fadeCls = reducedMotion ? '' : 'transition-opacity duration-500 ease-out';
  const growCls = reducedMotion ? '' : 'transition-all duration-500 ease-out';

  const ink = isDark ? 'text-slate-100' : 'text-slate-900';
  const sub = isDark ? 'text-slate-300' : 'text-slate-600';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const cardCls = isDark
    ? 'border-slate-800 bg-slate-950/60'
    : 'border-slate-200/90 bg-slate-50/80';
  const chipIdle = isDark
    ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900';
  const freeCellColor = isDark ? '#1E293B' : '#CBD5E1';

  const renderPageColumn = (
    title: string,
    subtitle: string,
    states: ReadonlyArray<NandPageState>,
    columnKey: 'victim' | 'open',
  ) => {
    const blockTier = tierProps('block');
    const pageTier = tierProps('page');
    const rows = states.map((s, wl) => ({ s, wl })).reverse();
    return (
      <div className="min-w-0 flex-1" data-nand-sim-block={columnKey}>
        <button
          type="button"
          disabled={!blockTier.clickable}
          onClick={() => selectRole('block')}
          onMouseEnter={blockTier.onMouseEnter}
          onMouseLeave={blockTier.onMouseLeave}
          aria-pressed={blockTier.isSelected}
          data-nand-sim-tier="block"
          className={`mb-1 flex w-full min-w-0 flex-col rounded-md border px-1.5 py-0.5 text-left ${
            blockTier.isSelected
              ? isDark
                ? 'border-sky-400 bg-sky-950/40'
                : 'border-blue-500 bg-blue-50'
              : 'border-transparent'
          } ${blockTier.clickable ? 'cursor-pointer' : 'cursor-default'}`}
        >
          <span className={`truncate text-[10px] font-bold ${ink}`}>{title}</span>
          <span className={`truncate font-mono text-[8.5px] ${muted}`}>{subtitle}</span>
        </button>
        <div className="flex flex-col gap-[3px]">
          {rows.map(({ s, wl }) => {
            const st = PAGE_STATE_STYLE[s];
            const color = s === 'free' ? freeCellColor : st.color;
            const glow = s === 'program' || s === 'read' || s === 'gc' || s === 'erase';
            return (
              <button
                key={wl}
                type="button"
                disabled={!pageTier.clickable}
                onClick={() => selectRole('page')}
                onMouseEnter={pageTier.onMouseEnter}
                onMouseLeave={pageTier.onMouseLeave}
                data-nand-sim-page={`${columnKey}-${wl}`}
                data-page-state={s}
                aria-label={`${title} WL${wl}: ${st.label}`}
                className={`flex h-[18px] min-w-0 items-center gap-1.5 rounded-[4px] px-1.5 text-left ${growCls} ${
                  pageTier.clickable ? 'cursor-pointer' : 'cursor-default'
                }`}
                style={{
                  backgroundColor: color,
                  boxShadow: glow ? `0 0 0 1px ${st.color}, 0 0 8px ${st.color}88` : undefined,
                }}
              >
                <span
                  className={`font-mono text-[8.5px] font-bold ${
                    s === 'free' && !isDark ? 'text-slate-600' : 'text-white/90'
                  }`}
                >
                  WL{wl}
                </span>
                <span
                  className={`ml-auto truncate font-mono text-[8.5px] ${
                    s === 'free' && !isDark ? 'text-slate-600' : 'text-white/85'
                  }`}
                >
                  {st.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const victimSummary = summarizePages(matrix.victim);
  const readouts: Array<{ k: string; v: string }> = (() => {
    switch (op) {
      case 'program':
        return [
          { k: 'tPROG', v: NAND_SIM_TIMING_RANGES.tPROG },
          { k: 'Target', v: 'Block 0 · WL4 (next free)' },
          { k: 'Bits / cell', v: '3 (TLC)' },
        ];
      case 'read':
        return [
          { k: 'tR', v: NAND_SIM_TIMING_RANGES.tR },
          { k: 'Target', v: 'Plane 0 · Block 0 · WL1' },
          { k: 'Read refs', v: `${vth.readRefCount} (TLC)` },
        ];
      case 'gc':
        return [
          { k: 'Relocated', v: `${waf.relocatedPages} of ${waf.victimPages} pages` },
          { k: 'Per page', v: 'tR + tPROG' },
          { k: 'WAF (illustrative)', v: formatWaf(waf.waf) },
        ];
      case 'erase':
        return [
          { k: 'tBERS', v: NAND_SIM_TIMING_RANGES.tBERS },
          { k: 'Granularity', v: `whole block · ${NAND_SIM_WORDLINE_COUNT} WL` },
          { k: 'TLC endurance', v: NAND_SIM_TLC_ENDURANCE },
        ];
      case 'idle':
      default:
        return [
          {
            k: 'Block 0',
            v: `${victimSummary.valid} valid · ${victimSummary.stale} stale · ${victimSummary.free} free`,
          },
          { k: 'Block 1', v: 'erased · open' },
          { k: 'TLC endurance', v: NAND_SIM_TLC_ENDURANCE },
        ];
    }
  })();

  return (
    <section
      data-nand-sim="root"
      data-nand-sim-open={open ? 'true' : 'false'}
      aria-label="NAND cell and garbage collection simulator"
      className={`w-full min-w-0 ${className}`.trim()}
    >
      <button
        type="button"
        data-nand-sim-toggle="true"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          toggleOpen();
        }}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-left font-mono text-[10px] font-semibold transition ${
          isDark
            ? 'text-emerald-300 hover:bg-slate-800/70'
            : 'text-emerald-800 hover:bg-emerald-50/80'
        }`}
      >
        <span>{open ? 'Cell & GC Simulator ▾' : 'Cell & GC Simulator ▸'}</span>
        <span className={`truncate text-[9px] font-medium ${muted}`}>
          program · read · GC · erase
        </span>
      </button>

      {open && (
        <div
          data-pipeline-no-pan="true"
          data-nand-sim-panel="true"
          className="flex min-w-0 flex-col gap-2 px-2.5 pb-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Render viewer with crossfading Blender Cycles frames + % positioned callouts */}
          <div
            data-nand-sim-viewer="true"
            className="relative w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950"
            style={{ aspectRatio: '16 / 9' }}
          >
            {NAND_SIM_OP_IDS.map((id) => (
              <img
                key={id}
                src={getNandSimAssetPath(id)}
                alt={id === op ? `Blender render of the NAND array during ${getNandSimOpSpec(id).label}` : ''}
                aria-hidden={id === op ? undefined : true}
                data-nand-sim-frame={id}
                width={960}
                height={540}
                loading="eager"
                decoding="async"
                draggable={false}
                className={`absolute inset-0 h-full w-full select-none object-cover ${fadeCls}`}
                style={{ opacity: id === op ? 1 : 0 }}
              />
            ))}

            {SIM_CALLOUTS.map((c) => {
              const tp = tierProps(c.role);
              return (
                <button
                  key={c.key}
                  type="button"
                  data-nand-sim-callout={c.key}
                  data-nand-sim-tier={c.role}
                  disabled={!tp.clickable}
                  aria-pressed={tp.isSelected}
                  aria-label={`${c.label} ${c.sub}`}
                  onClick={() => selectRole(c.role)}
                  onMouseEnter={tp.onMouseEnter}
                  onMouseLeave={tp.onMouseLeave}
                  className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-baseline gap-1 whitespace-nowrap rounded-full border px-1.5 py-[1px] text-[8.5px] font-semibold leading-tight text-white shadow-sm backdrop-blur-sm ${
                    tp.isSelected
                      ? 'border-sky-300 bg-sky-600/85'
                      : 'border-white/25 bg-slate-950/70 hover:border-white/60'
                  } ${tp.clickable ? 'cursor-pointer' : 'cursor-default'}`}
                  style={{ left: `${c.x}%`, top: `${c.y}%` }}
                >
                  <span>{c.label}</span>
                  <span className="hidden font-mono text-[7.5px] font-medium text-slate-300 sm:inline">
                    {c.sub}
                  </span>
                </button>
              );
            })}

            <span
              className="pointer-events-none absolute left-1.5 top-1.5 rounded-full px-1.5 py-[1px] font-mono text-[8.5px] font-bold text-white"
              style={{ backgroundColor: `${spec.accent}CC` }}
            >
              {spec.label}
            </span>
            <span
              data-nand-sim-badge="true"
              className="pointer-events-none absolute bottom-1.5 right-1.5 rounded border border-white/20 bg-slate-950/70 px-1.5 py-[1px] font-mono text-[7.5px] font-medium text-slate-200"
            >
              {NAND_SIM_RENDER_BADGE}
            </span>
          </div>

          {/* Operation pills + Play / Pause */}
          <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center">
            <div
              role="group"
              aria-label="NAND operation"
              className="grid min-w-0 flex-1 grid-cols-2 gap-1 sm:flex sm:flex-wrap"
            >
              {NAND_SIM_OPS.map((o) => {
                const active = o.id === op;
                return (
                  <button
                    key={o.id}
                    type="button"
                    data-nand-sim-op={o.id}
                    aria-pressed={active}
                    onClick={() => selectOp(o.id)}
                    className={`min-w-0 cursor-pointer truncate rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                      active ? 'text-white' : chipIdle
                    }`}
                    style={
                      active ? { backgroundColor: o.accent, borderColor: o.accent } : undefined
                    }
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              data-nand-sim-play="true"
              aria-pressed={playing}
              onClick={() => setPlaying((v) => !v)}
              className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition ${chipIdle}`}
            >
              {playing ? <Pause size={11} aria-hidden="true" /> : <Play size={11} aria-hidden="true" />}
              <span>{playing ? 'Pause' : 'Play cycle'}</span>
            </button>
          </div>

          {/* Per-op explanation + readouts */}
          <div className={`rounded-lg border px-2 py-1.5 ${cardCls}`}>
            <p className={`text-[10.5px] leading-snug ${sub}`}>{spec.summary}</p>
            {showMore && <p className={`mt-1 text-[10px] leading-snug ${muted}`}>{spec.more}</p>}
            <button
              type="button"
              aria-expanded={showMore}
              onClick={() => setShowMore((v) => !v)}
              className={`mt-0.5 cursor-pointer font-mono text-[9.5px] font-semibold underline-offset-2 hover:underline ${
                isDark ? 'text-sky-300' : 'text-blue-700'
              }`}
            >
              {showMore ? 'Less' : 'More'}
            </button>
            <dl
              className="mt-1.5 grid gap-1"
              style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(118px, 1fr))' }}
            >
              {readouts.map((r) => (
                <div
                  key={r.k}
                  className={`min-w-0 rounded-md border px-1.5 py-1 ${
                    isDark ? 'border-slate-800 bg-slate-900/70' : 'border-slate-200 bg-white'
                  }`}
                >
                  <dt className={`truncate font-mono text-[8.5px] uppercase ${muted}`}>{r.k}</dt>
                  <dd className={`break-words font-mono text-[10.5px] font-bold leading-tight ${ink}`}>
                    {r.v}
                  </dd>
                </div>
              ))}
            </dl>
            <p className={`mt-1 font-mono text-[8.5px] ${muted}`}>
              Timings: {NAND_SIM_RANGE_LABEL} · {NAND_SIM_CITATION}
            </p>
          </div>

          {/* Standard LBA vs FDP — GC only */}
          {op === 'gc' && (
            <div data-nand-sim-waf="true" className={`rounded-lg border px-2 py-1.5 ${cardCls}`}>
              <div className="flex flex-wrap items-center gap-1">
                {(['standard', 'fdp'] as const).map((mode) => {
                  const active = gcMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      data-nand-sim-gc-mode={mode}
                      aria-pressed={active}
                      onClick={() => setGcMode(mode)}
                      className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                        active ? 'border-amber-500 bg-amber-500 text-white' : chipIdle
                      }`}
                    >
                      {mode === 'standard' ? 'Standard LBA' : 'FDP'}
                    </button>
                  );
                })}
              </div>
              <p className={`mt-1 text-[10px] leading-snug ${sub}`}>
                {gcMode === 'standard'
                  ? 'Mixed-lifetime data: long-lived valid pages share the victim with invalidated ones, so GC must copy them out before the erase.'
                  : 'FDP reclaim unit: the host places same-lifetime data together, so its pages are invalidated together and nothing needs relocating.'}
              </p>
              <p className={`mt-1 font-mono text-[10.5px] font-bold ${ink}`} data-nand-sim-waf-value="true">
                WAF = ({waf.hostPages} host + {waf.relocatedPages} relocated) / {waf.hostPages} host ={' '}
                {formatWaf(waf.waf)}
              </p>
              <p className={`mt-0.5 font-mono text-[8.5px] ${muted}`}>
                Illustrative example computed from the page matrix below — not a spec value.
                {gcMode === 'fdp' ? ' The render shows the standard LBA case.' : ''}
              </p>
            </div>
          )}

          {/* Block 0 → Block 1 page matrix */}
          <div className={`rounded-lg border px-2 py-1.5 ${cardCls}`} data-nand-sim-matrix={op}>
            <div className="flex min-w-0 items-stretch gap-2">
              {renderPageColumn(
                op === 'gc' && gcMode === 'fdp' ? 'Reclaim unit' : 'Block 0',
                op === 'gc' && gcMode === 'fdp' ? 'same-lifetime data' : 'victim',
                matrix.victim,
                'victim',
              )}
              <div
                aria-hidden="true"
                className="flex shrink-0 items-center font-mono text-[12px] font-bold"
                style={{ color: op === 'gc' ? '#F59E0B' : isDark ? '#475569' : '#94A3B8' }}
              >
                →
              </div>
              {renderPageColumn('Block 1', 'open / destination', matrix.open, 'open')}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5">
              {(Object.keys(PAGE_STATE_STYLE) as NandPageState[]).map((s) => (
                <span key={s} className={`inline-flex items-center gap-1 font-mono text-[8.5px] ${muted}`}>
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-sm"
                    style={{ backgroundColor: s === 'free' ? freeCellColor : PAGE_STATE_STYLE[s].color }}
                  />
                  {PAGE_STATE_STYLE[s].label}
                </span>
              ))}
            </div>
          </div>

          {/* TLC Vth strip */}
          <div className={`rounded-lg border px-2 py-1.5 ${cardCls}`} data-nand-sim-vth={op}>
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-1">
              <span className={`text-[10px] font-bold ${ink}`}>TLC Vth states</span>
              <span className={`font-mono text-[8.5px] ${muted}`}>{NAND_SIM_GRAY_CODE_NOTE}</span>
            </div>
            <div className="relative grid grid-cols-8 gap-[2px]">
              {TLC_VTH_STATES.map((state, i) => {
                const role = vth.roles[i];
                const rs = VTH_ROLE_STYLE[role];
                return (
                  <div
                    key={state.name}
                    data-vth-state={state.name}
                    data-vth-role={role}
                    className="flex min-w-0 flex-col items-center"
                  >
                    <div className="flex h-8 w-full items-end justify-center">
                      <div
                        className={`w-[78%] rounded-t-full ${growCls}`}
                        style={{
                          height: `${rs.height}%`,
                          backgroundColor: rs.color,
                          opacity: rs.opacity,
                        }}
                      />
                    </div>
                    <span className={`mt-0.5 font-mono text-[9px] font-bold ${ink}`}>{state.name}</span>
                    <span className={`font-mono text-[8px] ${muted}`}>{state.gray}</span>
                  </div>
                );
              })}
              {Array.from({ length: vth.readRefCount }, (_, i) => (
                <div
                  key={`ref-${i}`}
                  aria-hidden="true"
                  data-vth-read-ref={i + 1}
                  className="pointer-events-none absolute top-0 flex h-8 -translate-x-1/2 flex-col items-center"
                  style={{ left: `${((i + 1) / TLC_VTH_STATES.length) * 100}%` }}
                >
                  <span
                    className="h-full border-l border-dashed"
                    style={{ borderColor: op === 'gc' ? '#F59E0B' : '#10B981' }}
                  />
                </div>
              ))}
            </div>
            <p className={`mt-1 text-[9.5px] leading-snug ${sub}`}>
              {vth.shift === 'right' ? '→ ' : vth.shift === 'collapse' ? '← ' : ''}
              {vth.caption}
            </p>
          </div>
        </div>
      )}
    </section>
  );
};

NandPhysicsSimulator.displayName = 'NandPhysicsSimulator';
