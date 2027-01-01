import React, { useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  SkipForward,
} from 'lucide-react';
import {
  TRAFFIC_WORKLOAD_LIST,
  type TrafficTickSnapshot,
  type TrafficWorkloadId,
} from '../../lib/trafficSimulation';

export interface TrafficControlDockProps {
  workloadId: TrafficWorkloadId;
  tick: TrafficTickSnapshot;
  isPlaying: boolean;
  theme: 'light' | 'dark';
  leftPanelWidth: number;
  onSelectWorkload: (id: TrafficWorkloadId) => void;
  onTogglePlay: () => void;
  onStepNext: () => void;
  onOpenLab?: () => void;
}

export const TrafficControlDock: React.FC<TrafficControlDockProps> = ({
  workloadId,
  tick,
  isPlaying,
  theme,
  leftPanelWidth,
  onSelectWorkload,
  onTogglePlay,
  onStepNext,
  onOpenLab,
}) => {
  const [anatomyOpen, setAnatomyOpen] = useState(false);
  const isDark = theme === 'dark';

  const wafBadgeTone =
    tick.telemetry.wafValue >= 1.8
      ? 'border-amber-400/70 bg-amber-500/15 text-amber-800 dark:border-amber-500/60 dark:bg-amber-500/20 dark:text-amber-200'
      : tick.telemetry.wafValue <= 1.05
        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-800 dark:border-emerald-500/60 dark:bg-emerald-500/20 dark:text-emerald-200'
        : 'border-slate-300/80 bg-slate-100/90 text-slate-700 dark:border-slate-600/80 dark:bg-slate-800/80 dark:text-slate-200';

  return (
    <div
      data-traffic-dock="true"
      data-pipeline-no-pan="true"
      style={
        leftPanelWidth > 0
          ? { left: `${leftPanelWidth + 14}px` }
          : undefined
      }
      className={`pointer-events-none absolute bottom-3 z-30 flex flex-col items-center gap-1.5 md:bottom-3.5 ${
        leftPanelWidth > 0
          ? 'right-[236px] max-w-[760px]'
          : 'left-1/2 w-[calc(100%-24px)] max-w-[760px] -translate-x-1/2 md:left-[max(14px,calc(50%-82px))] md:w-[min(760px,calc(100%-290px))]'
      }`}
    >
      {/* Expandable Packet Anatomy Popover — Solid Frosted Sheet Above Dock */}
      {anatomyOpen && (
        <aside
          data-traffic-anatomy="true"
          aria-label="Live Packet Anatomy"
          className={`pointer-events-auto w-full max-w-[490px] rounded-2xl border p-3 shadow-2xl ring-1 backdrop-blur-xl ${
            isDark
              ? 'border-slate-600/90 bg-[#0F172A]/[0.99] text-slate-100 ring-white/10'
              : 'border-slate-300/90 bg-white/[0.99] text-slate-900 ring-slate-900/10'
          }`}
        >
          <div className="mb-2 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  {tick.activePacketAnatomy.planeLabel}
                </span>
                <span className="text-[10px] text-slate-400">•</span>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  Tick {tick.tickIndex + 1}/{tick.tickCount}
                </span>
              </div>
              <h4 className="mt-0.5 text-xs font-bold leading-snug">
                {tick.activePacketAnatomy.headerTitle}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setAnatomyOpen(false)}
              aria-label="Close packet anatomy"
              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mb-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            {tick.activePacketAnatomy.protocolSummary}
          </p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {tick.activePacketAnatomy.fields.map((field) => (
              <div
                key={field.label}
                className="rounded-xl border border-slate-200/80 bg-slate-50/90 px-2 py-1.5 dark:border-slate-700/75 dark:bg-slate-800/70"
              >
                <div className="font-mono text-[9px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {field.label}
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {field.value}
                </div>
                <div className="mt-0.5 line-clamp-2 text-[9px] leading-tight text-slate-500 dark:text-slate-400">
                  {field.note}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between text-[9px] text-slate-500 dark:text-slate-400">
            <span>{tick.telemetry.rangeNote}</span>
            {onOpenLab && (
              <button
                type="button"
                onClick={onOpenLab}
                className="cursor-pointer font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                Open FTL &amp; GC Lab →
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Main Compact Glass Dock — Solid 98% opacity prevents text bleed-through on mobile/dark */}
      <div
        className={`pointer-events-auto flex w-full flex-col gap-1.5 rounded-2xl border px-2.5 py-2 shadow-xl backdrop-blur-xl ${
          isDark
            ? 'border-slate-700/90 bg-[#0F172A]/[0.98] text-slate-100'
            : 'border-slate-200/95 bg-white/[0.98] text-slate-900'
        }`}
      >
        {/* Row 1: Play Controls + 5 Workload Pills + WAF Badge + Anatomy Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-traffic-play="true"
              aria-label={isPlaying ? 'Pause traffic simulation' : 'Play traffic simulation'}
              onClick={onTogglePlay}
              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                isPlaying
                  ? 'border-blue-500/70 bg-blue-600 text-white shadow-xs hover:bg-blue-700'
                  : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              data-traffic-step="true"
              aria-label="Step traffic tick"
              title="Next simulation tick"
              onClick={onStepNext}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Mobile (<sm): Compact zero-clip native select; Desktop (sm+): 5 crisp pill tabs */}
          <select
            aria-label="Select workload scenario"
            value={workloadId}
            onChange={(e) => onSelectWorkload(e.target.value as TrafficWorkloadId)}
            className="h-7 min-w-0 flex-1 rounded-full border border-slate-300 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-800 sm:hidden dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          >
            {TRAFFIC_WORKLOAD_LIST.map((wl) => (
              <option key={wl.id} value={wl.id}>
                {wl.shortLabel}
              </option>
            ))}
          </select>

          <div
            role="tablist"
            aria-label="Live workload scenarios"
            className="hidden min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-x-auto py-0.5 sm:flex [scrollbar-width:none]"
          >
            {TRAFFIC_WORKLOAD_LIST.map((wl) => {
              const active = wl.id === workloadId;
              return (
                <button
                  key={wl.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-traffic-workload={wl.id}
                  title={wl.description}
                  onClick={() => onSelectWorkload(wl.id)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-all ${
                    active
                      ? 'border-transparent text-white shadow-xs'
                      : 'border-slate-200/90 bg-slate-50/90 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                  style={active ? { backgroundColor: wl.accentColor } : undefined}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: active ? '#FFFFFF' : wl.accentColor }}
                  />
                  <span>{wl.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              data-traffic-waf="true"
              className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${wafBadgeTone}`}
              title="Illustrative Write Amplification Factor (typical vendor range)"
            >
              WAF {tick.telemetry.wafLabel}
            </span>
            <button
              type="button"
              data-traffic-anatomy-toggle="true"
              aria-expanded={anatomyOpen}
              onClick={() => setAnatomyOpen((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200/90 bg-slate-50/90 px-2 py-0.5 text-[10px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <span className="hidden sm:inline">Packet</span>
              {anatomyOpen ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronUp className="h-3 w-3" />
              )}
            </button>
          </div>
        </div>

        {/* Row 2: Live Ticker Narrative */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-1 text-[10px] dark:border-slate-700/65">
          <div className="flex min-w-0 items-center gap-1.5">
            <Activity className="h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" />
            <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
              {tick.stageHeadline}
            </span>
          </div>
          <div className="hidden shrink-0 items-center gap-2 font-mono text-[10px] tabular-nums text-slate-500 sm:flex dark:text-slate-400">
            <span>{tick.telemetry.iopsLabel}</span>
            <span>•</span>
            <span>{tick.telemetry.latencyLabel}</span>
            {tick.telemetry.programSuspendActive && (
              <span className="rounded bg-cyan-500/15 px-1.5 py-0.2 font-bold text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300">
                SUSP
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
