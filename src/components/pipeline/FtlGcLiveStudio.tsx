import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Cpu,
  Layers,
  Pause,
  Play,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import {
  TRAFFIC_GC_STAGES,
  type TrafficGcMode,
  type TrafficPageKind,
  type TrafficTickSnapshot,
  type TrafficWorkloadId,
} from '../../lib/trafficSimulation';
import {
  NAND_SIM_RANGE_LABEL,
  NAND_SIM_RENDER_BADGE,
  TLC_VTH_STATES,
  getNandSimAssetPath,
  getVthHighlight,
} from '../nand/NandPhysicsSimulator';

export interface FtlGcLiveStudioProps {
  workloadId: TrafficWorkloadId;
  tick: TrafficTickSnapshot;
  isPlaying: boolean;
  theme: 'light' | 'dark';
  onBackToSystem: () => void;
  onSelectWorkload: (id: TrafficWorkloadId) => void;
  onTogglePlay: () => void;
  onStepNext: () => void;
}

const PAGE_STYLE_MAP: Record<
  TrafficPageKind,
  { label: string; bg: string; border: string; text: string }
> = {
  valid: {
    label: 'Valid',
    bg: 'bg-emerald-500/20 dark:bg-emerald-500/25',
    border: 'border-emerald-500/70',
    text: 'text-emerald-800 dark:text-emerald-200',
  },
  stale: {
    label: 'Stale',
    bg: 'bg-rose-500/18 dark:bg-rose-500/25',
    border: 'border-rose-500/70',
    text: 'text-rose-800 dark:text-rose-200',
  },
  free: {
    label: 'Free',
    bg: 'bg-slate-200/55 dark:bg-slate-700/45',
    border: 'border-slate-300 dark:border-slate-600',
    text: 'text-slate-600 dark:text-slate-300',
  },
  program: {
    label: 'Prog',
    bg: 'bg-blue-500/25 dark:bg-blue-500/35',
    border: 'border-blue-500',
    text: 'text-blue-800 dark:text-blue-100',
  },
  read: {
    label: 'Read',
    bg: 'bg-teal-500/25 dark:bg-teal-500/35',
    border: 'border-teal-500',
    text: 'text-teal-800 dark:text-teal-100',
  },
  gc: {
    label: 'GC Copy',
    bg: 'bg-amber-500/25 dark:bg-amber-500/35',
    border: 'border-amber-500',
    text: 'text-amber-900 dark:text-amber-100',
  },
  erase: {
    label: 'Erase',
    bg: 'bg-violet-500/25 dark:bg-violet-500/35',
    border: 'border-violet-500',
    text: 'text-violet-900 dark:text-violet-100',
  },
};

export const FtlGcLiveStudio: React.FC<FtlGcLiveStudioProps> = ({
  tick,
  isPlaying,
  theme,
  onBackToSystem,
  onSelectWorkload,
  onTogglePlay,
  onStepNext,
}) => {
  const isDark = theme === 'dark';
  const [stageMode, setStageMode] = useState<'cutaway' | 'nand'>('cutaway');

  const activeGcMode: TrafficGcMode = tick.gcMode;
  const isFdpGc = activeGcMode === 'fdp' && tick.nandOp === 'gc';
  const cutawaySrc = `${import.meta.env.BASE_URL}cad-sprites/studio/ftl-gc-cutaway.png`;
  const liveNandSrc = getNandSimAssetPath(isFdpGc ? 'idle' : tick.nandOp);
  const vthHighlight = useMemo(() => getVthHighlight(tick.nandOp), [tick.nandOp]);

  const staleCount = useMemo(
    () => tick.victimBlockPages.filter((p) => p === 'stale').length,
    [tick.victimBlockPages],
  );
  const relocatedCount = useMemo(
    () => tick.victimBlockPages.filter((p) => p === 'gc').length,
    [tick.victimBlockPages],
  );
  const hostFreedCount = Math.max(1, tick.victimBlockPages.length - relocatedCount);
  const marginalWafText = ((hostFreedCount + relocatedCount) / hostFreedCount).toFixed(2);

  const activeStageStep =
    TRAFFIC_GC_STAGES.find((s) => s.id === tick.gcStage)?.step ?? 1;

  return (
    <section
      data-ftl-gc-studio="true"
      aria-label="Live FTL, Garbage Collection & NAND Studio"
      className={`flex h-full w-full flex-col overflow-y-auto px-4 pb-16 pt-16 md:px-6 ${
        isDark ? 'bg-[#0B1120] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      {/* Top Studio Header */}
      <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-3 pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-ftl-lab-back="true"
            onClick={onBackToSystem}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Full System</span>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                <Sparkles className="h-3 w-3" />
                Live Workbench
              </span>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                Tick {tick.tickIndex + 1}/{tick.tickCount}
              </span>
            </div>
            <h2 className="mt-0.5 text-base font-bold tracking-tight md:text-lg">
              FTL Indirection, Garbage Collection &amp; 3D NAND Cell Lab
            </h2>
          </div>
        </div>

        {/* Mode Switch & Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Compare placement mode"
            className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <button
              type="button"
              data-lab-gc-mode="standard"
              onClick={() => onSelectWorkload('wl-rand-write-gc')}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                activeGcMode === 'standard'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Standard LBA (GC)
            </button>
            <button
              type="button"
              data-lab-gc-mode="fdp"
              onClick={() => onSelectWorkload('wl-fdp-isolated')}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                activeGcMode === 'fdp'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              NVMe FDP (Isolated)
            </button>
          </div>
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={onStepNext}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span>Step</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column Interactive Studio Grid */}
      <div className="mx-auto grid w-full max-w-[1320px] grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Column 1 (Left, 5 cols): Blender 5.3 Cycles Visual Stage */}
        <div
          className={`flex flex-col rounded-2xl border p-4 shadow-sm lg:col-span-5 ${
            isDark ? 'border-slate-700/85 bg-slate-900/90' : 'border-slate-200/90 bg-white'
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-amber-500" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                3D Cycles Hardware Cutaway
              </h3>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                data-lab-stage-toggle="cutaway"
                onClick={() => setStageMode('cutaway')}
                className={`cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  stageMode === 'cutaway'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                FTL &amp; GC Cutaway
              </button>
              <button
                type="button"
                data-lab-stage-toggle="nand"
                onClick={() => setStageMode('nand')}
                className={`cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  stageMode === 'nand'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                Live NAND State
              </button>
            </div>
          </div>

          <div
            className={`relative flex min-h-[240px] flex-1 items-center justify-center overflow-hidden rounded-xl border p-2 ${
              isDark
                ? 'border-slate-800 bg-[radial-gradient(circle_at_50%_40%,#1E293B_0%,#0B1120_80%)]'
                : 'border-slate-200/80 bg-[radial-gradient(circle_at_50%_40%,#FFFFFF_0%,#EEF2F7_85%)]'
            }`}
          >
            <img
              src={stageMode === 'cutaway' ? cutawaySrc : liveNandSrc}
              alt={
                stageMode === 'cutaway'
                  ? '3D Blender Cycles cutaway of SSD controller ASIC, LPDDR5 L2P and PLP buffer, and dual 3D NAND superblocks performing GC relocation'
                  : `3D Blender Cycles NAND cutaway showing ${tick.nandOp} state`
              }
              className="h-auto max-h-[300px] w-full object-contain drop-shadow-[0_14px_24px_rgba(15,23,42,0.18)]"
            />
            <span className="absolute bottom-2 left-2 rounded-full border border-slate-300/70 bg-white/85 px-2 py-0.5 font-mono text-[9px] font-semibold text-slate-700 backdrop-blur-sm dark:border-slate-600/70 dark:bg-slate-900/85 dark:text-slate-200">
              {stageMode === 'cutaway'
                ? 'ASIC → LPDDR5 → Dual Superblock'
                : isFdpGc
                  ? 'State: FDP Isolated (0 copy)'
                  : `State: ${tick.nandOp.toUpperCase()}`}
            </span>
            <span
              title={NAND_SIM_RENDER_BADGE}
              className="absolute bottom-2 right-2 rounded-full border border-slate-300/70 bg-white/85 px-2 py-0.5 font-mono text-[9px] font-medium text-slate-500 backdrop-blur-sm dark:border-slate-600/70 dark:bg-slate-900/85 dark:text-slate-400"
            >
              {stageMode === 'cutaway'
                ? 'Controller → DRAM → NAND'
                : isFdpGc
                  ? 'RU0 vs RU1 Isolated'
                  : 'Ch → Die → Block → CTF Cell'}
            </span>
          </div>

          {/* Caption for active tick */}
          <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/90 p-2.5 dark:border-slate-700/75 dark:bg-slate-800/60">
            <div className="text-xs font-bold">{tick.stageHeadline}</div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              {tick.stageCaption}
            </p>
          </div>
        </div>

        {/* Column 2 (Center, 3 cols): PLP Write Buffer + L2P Table + 5-Step GC State Machine */}
        <div className="flex flex-col gap-4 lg:col-span-3">
          {/* DRAM Write Buffer (PLP-Backed) */}
          <div
            className={`rounded-2xl border p-3.5 shadow-sm ${
              isDark ? 'border-slate-700/85 bg-slate-900/90' : 'border-slate-200/90 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  DRAM Write Buffer
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-emerald-700 dark:text-emerald-300">
                  PLP: OK
                </span>
                <span className="font-mono text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400">
                  {tick.writeBufferFillPct}%
                </span>
              </div>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${tick.writeBufferFillPct}%`,
                  backgroundColor:
                    tick.writeBufferFillPct >= 80
                      ? '#F59E0B'
                      : tick.gcMode === 'fdp'
                        ? '#10B981'
                        : '#2563EB',
                }}
              />
            </div>
            <p className="mt-1.5 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
              {tick.writeBufferHint}
            </p>
          </div>

          {/* Live L2P Indirection Table */}
          <div
            className={`flex-1 rounded-2xl border p-3.5 shadow-sm ${
              isDark ? 'border-slate-700/85 bg-slate-900/90' : 'border-slate-200/90 bg-white'
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                L2P Indirection Table
              </span>
              <span className="font-mono text-[9px] text-slate-500 dark:text-slate-400">
                LPDDR5 DRAM
              </span>
            </div>
            <div className="space-y-1.5">
              {tick.l2pRows.map((row) => {
                const isChanged = row.status === 'relocated' || row.status === 'written';
                return (
                  <div
                    key={row.lbaHex}
                    className={`flex items-center justify-between gap-1.5 rounded-xl border px-2 py-1.5 font-mono text-[10px] tabular-nums transition-colors ${
                      row.status === 'relocated'
                        ? 'border-amber-400 bg-amber-500/12 dark:border-amber-500/70 dark:bg-amber-500/18'
                        : row.status === 'read'
                          ? 'border-teal-400 bg-teal-500/12 dark:border-teal-500/70 dark:bg-teal-500/18'
                          : isChanged
                            ? 'border-blue-400 bg-blue-500/10 dark:border-blue-500/70 dark:bg-blue-500/15'
                            : 'border-slate-200/80 bg-slate-50/80 dark:border-slate-700/70 dark:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: row.lifetimeColor }}
                      />
                      <span className="font-bold">{row.lbaHex}</span>
                    </div>
                    <span className="flex shrink-0 items-center gap-1 text-[10px]">
                      <span className="text-slate-400">{row.oldPba}</span>
                      <ArrowRight className="h-2.5 w-2.5 text-slate-400" />
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {row.newPba}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200/70 pt-2 font-mono text-[9px] text-slate-500 dark:border-slate-700/70 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />HOT
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />WARM
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />COLD
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />RUH
              </span>
            </div>
          </div>

          {/* 5-Step GC State Machine */}
          <div
            className={`rounded-2xl border p-3.5 shadow-sm ${
              isDark ? 'border-slate-700/85 bg-slate-900/90' : 'border-slate-200/90 bg-white'
            }`}
          >
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              5-Step GC Machine
            </div>
            <ol className="space-y-1">
              {TRAFFIC_GC_STAGES.map((st) => {
                const isActive = st.id === tick.gcStage;
                const isDone = st.step < activeStageStep;
                return (
                  <li
                    key={st.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-[10px] transition-colors ${
                      isActive
                        ? 'border-amber-500/80 bg-amber-500/15 font-bold text-amber-900 dark:text-amber-200'
                        : isDone
                          ? 'border-emerald-500/35 bg-emerald-500/8 text-emerald-800 dark:text-emerald-300'
                          : 'border-slate-200/60 text-slate-500 dark:border-slate-800 dark:text-slate-400'
                    }`}
                  >
                    <span>
                      {st.step}. {st.label}
                    </span>
                    <span className="truncate text-[9px] font-normal opacity-80">
                      {st.shortDesc}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        {/* Column 3 (Right, 4 cols): Victim vs. Open 8-Page Matrix + WAF/OP + TLC Vth Strip */}
        <div
          className={`flex flex-col gap-3 rounded-2xl border p-4 shadow-sm lg:col-span-4 ${
            isDark ? 'border-slate-700/85 bg-slate-900/90' : 'border-slate-200/90 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Victim vs. Open Block (8 Pages)
            </h3>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[9px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {activeGcMode === 'fdp' ? 'FDP Isolated' : 'Standard LBA'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Victim Block */}
            <div>
              <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
                <span className="font-bold">Victim (Blk 0)</span>
                <span className="text-rose-600 dark:text-rose-400">{staleCount}/8 stale</span>
              </div>
              <div className="flex flex-col-reverse gap-1">
                {tick.victimBlockPages.map((st, idx) => {
                  const style = PAGE_STYLE_MAP[st];
                  return (
                    <div
                      key={`v-${idx}`}
                      className={`flex items-center justify-between rounded-lg border px-2 py-1 font-mono text-[10px] font-semibold transition-all ${style.bg} ${style.border} ${style.text}`}
                    >
                      <span>P{idx}</span>
                      <span>{style.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Open Block */}
            <div>
              <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
                <span className="font-bold">Open (Blk 1)</span>
                <span className="text-amber-600 dark:text-amber-400">
                  {relocatedCount} moving
                </span>
              </div>
              <div className="flex flex-col-reverse gap-1">
                {tick.openBlockPages.map((st, idx) => {
                  const style = PAGE_STYLE_MAP[st];
                  return (
                    <div
                      key={`o-${idx}`}
                      className={`flex items-center justify-between rounded-lg border px-2 py-1 font-mono text-[10px] font-semibold transition-all ${style.bg} ${style.border} ${style.text}`}
                    >
                      <span>P{idx}</span>
                      <span>{style.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Relocation Callout Banner */}
          <div
            className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
              activeGcMode === 'fdp'
                ? 'border-emerald-400/70 bg-emerald-500/12 text-emerald-900 dark:border-emerald-500/60 dark:text-emerald-200'
                : 'border-amber-400/70 bg-amber-500/12 text-amber-900 dark:border-amber-500/60 dark:text-amber-200'
            }`}
          >
            {activeGcMode === 'fdp'
              ? 'FDP isolates lifetimes in separate Reclaim Units → 0 relocated, WAF = 8 / 8 = 1.00×.'
              : relocatedCount > 0
                ? `${relocatedCount} live page(s) relocated → (host + GC) / host = (${hostFreedCount} + ${relocatedCount}) / ${hostFreedCount} = ${marginalWafText}×.`
                : 'Mixed lifetimes fragment blocks over time — toggle FDP mode to compare zero-relocation reclaim.'}
          </div>

          {/* WAF & OP Gauges */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/85 p-2.5 dark:border-slate-700/75 dark:bg-slate-800/60">
              <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Write Amplification
              </div>
              <div className="mt-0.5 font-mono text-lg font-extrabold tabular-nums">
                {tick.telemetry.wafLabel}
              </div>
              <div className="text-[9px] text-slate-500 dark:text-slate-400">
                {activeGcMode === 'fdp' ? 'near-ideal' : 'extra GC writes'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/85 p-2.5 dark:border-slate-700/75 dark:bg-slate-800/60">
              <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Free OP Pool
              </div>
              <div className="mt-0.5 font-mono text-lg font-extrabold tabular-nums">
                {tick.telemetry.opFreePct}%
              </div>
              <div className="text-[9px] text-slate-500 dark:text-slate-400">
                headroom before GC
              </div>
            </div>
          </div>

          {/* TLC 8-State Gaussian Vth Distribution Strip */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/85 p-2.5 dark:border-slate-700/75 dark:bg-slate-800/60">
            <div className="mb-1 flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>TLC Vth States (3 bits/cell)</span>
              <span>{isFdpGc ? '0 GC read refs' : vthHighlight.readRefCount > 0 ? '7 read refs (R1–R7)' : tick.nandOp}</span>
            </div>
            <svg
              viewBox="0 0 320 68"
              className="h-[64px] w-full overflow-visible"
              aria-label="TLC 8-state Vth Gaussian probability distributions with R1 to R7 read references"
            >
              <line
                x1="4"
                y1="52"
                x2="316"
                y2="52"
                stroke={isDark ? '#475569' : '#94A3B8'}
                strokeWidth="1"
              />
              {!isFdpGc &&
                vthHighlight.readRefCount > 0 &&
                [42, 81, 120, 159, 198, 237, 276].map((rx, i) => (
                  <g key={`ref-${i}`}>
                    <line
                      x1={rx}
                      y1="8"
                      x2={rx}
                      y2="52"
                      stroke={isDark ? '#38BDF8' : '#0284C7'}
                      strokeWidth="0.9"
                      strokeDasharray="2.5 2.5"
                      opacity="0.75"
                    />
                    <text
                      x={rx}
                      y="7"
                      textAnchor="middle"
                      fontSize="6.5"
                      fontFamily="JetBrains Mono, monospace"
                      fill={isDark ? '#7DD3FC' : '#0369A1'}
                    >
                      R{i + 1}
                    </text>
                  </g>
                ))}
              {TLC_VTH_STATES.map((st, idx) => {
                const cx = 22 + idx * 39;
                const halfW = idx === 0 ? 18 : 15;
                const peakY =
                  vthHighlight.roles[idx] === 'collapsed'
                    ? 46
                    : idx === 0
                      ? 19
                      : 15;
                const fillColor =
                  isFdpGc
                    ? '#10B981'
                    : vthHighlight.roles[idx] === 'target'
                      ? '#3B82F6'
                      : vthHighlight.roles[idx] === 'sensed'
                        ? '#10B981'
                        : vthHighlight.roles[idx] === 'relocate'
                          ? '#F59E0B'
                          : vthHighlight.roles[idx] === 'erased'
                            ? '#8B5CF6'
                            : vthHighlight.roles[idx] === 'collapsed'
                              ? '#A78BFA'
                              : '#64748B';
                const opacity = vthHighlight.roles[idx] === 'collapsed' ? 0.25 : 0.34;
                const d = `M ${cx - halfW} 52 C ${cx - halfW * 0.45} 52, ${cx - halfW * 0.38} ${peakY}, ${cx} ${peakY} C ${cx + halfW * 0.38} ${peakY}, ${cx + halfW * 0.45} 52, ${cx + halfW} 52 Z`;
                return (
                  <g key={st.name}>
                    <path d={d} fill={fillColor} fillOpacity={opacity} stroke={fillColor} strokeWidth="1.4" />
                    <text
                      x={cx}
                      y="64"
                      textAnchor="middle"
                      fontSize="8"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                      fill={isDark ? '#E2E8F0' : '#334155'}
                    >
                      {st.name}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div className="mt-1 flex flex-col gap-0.5 text-[9.5px] leading-snug text-slate-600 dark:text-slate-300">
              <span>
                {isFdpGc
                  ? 'Stream-isolated reclaim skips read-and-reprogram GC cycles completely.'
                  : vthHighlight.caption}
              </span>
              <span className="font-mono text-[8.5px] text-slate-400 dark:text-slate-500">
                Vth → · {NAND_SIM_RANGE_LABEL}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
