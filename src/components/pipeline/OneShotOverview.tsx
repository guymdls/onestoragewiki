import React from 'react';
import {
  Activity,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Layers,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { MatrixColKey, StackMatrixModel } from '../../lib/matrixModel';
import type {
  TrafficColIndex,
  TrafficPacketSpec,
  TrafficTickSnapshot,
} from '../../lib/trafficSimulation';
import { NAND_SIM_RENDER_BADGE, getNandSimAssetPath } from '../nand/NandPhysicsSimulator';

export interface OneShotOverviewProps {
  model: StackMatrixModel;
  tick: TrafficTickSnapshot;
  theme: 'light' | 'dark';
  leftPanelWidth: number;
  oobCollapsed: boolean;
  onToggleOobCollapsed: () => void;
  onFocusColumn: (colKey: MatrixColKey, rootEntityId: string | null) => void;
  onOpenLab: () => void;
  onOpenNandCutaway: () => void;
}

const PILLAR_STATIC_SPRITES: Record<MatrixColKey, string> = {
  hostCol: 'cad-sprites/host-server-board.png',
  fabricCol: 'cad-sprites/pcie-fabric-switch.png',
  deviceCol: 'cad-sprites/ssd-controller-soc.png',
  mediaCol: 'cad-sprites/nand-3d-stack.png',
};

const NAND_OP_META: Record<
  TrafficTickSnapshot['nandOp'],
  { label: string; badgeCls: string }
> = {
  idle: {
    label: 'IDLE',
    badgeCls:
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200',
  },
  program: {
    label: 'PROGRAM (tPROG)',
    badgeCls:
      'border-blue-400 bg-blue-500/15 text-blue-800 dark:border-blue-500/70 dark:bg-blue-500/20 dark:text-blue-200',
  },
  read: {
    label: 'READ (tR)',
    badgeCls:
      'border-emerald-400 bg-emerald-500/15 text-emerald-800 dark:border-emerald-500/70 dark:bg-emerald-500/20 dark:text-emerald-200',
  },
  gc: {
    label: 'GC RELOCATE',
    badgeCls:
      'border-amber-400 bg-amber-500/15 text-amber-900 dark:border-amber-500/70 dark:bg-amber-500/20 dark:text-amber-200',
  },
  erase: {
    label: 'ERASE (tBERS)',
    badgeCls:
      'border-violet-400 bg-violet-500/15 text-violet-900 dark:border-violet-500/70 dark:bg-violet-500/20 dark:text-violet-200',
  },
};

const CorridorPacketTrack: React.FC<{
  fromIdx: TrafficColIndex;
  toIdx: TrafficColIndex;
  packets: ReadonlyArray<TrafficPacketSpec>;
  isDark: boolean;
}> = ({ fromIdx, toIdx, packets, isDark }) => {
  const crossing = packets.filter((p) => {
    if (p.isOobRail) return false;
    const minC = Math.min(p.fromCol, p.toCol);
    const maxC = Math.max(p.fromCol, p.toCol);
    return minC <= fromIdx && maxC >= toIdx;
  });

  const activeColor = crossing[0]?.color ?? (isDark ? '#334155' : '#94A3B8');
  const isReverse = crossing.some((p) => p.fromCol > p.toCol);

  return (
    <div
      aria-hidden="true"
      className="relative hidden h-full w-full flex-col items-center justify-center lg:flex"
    >
      {/* Main Copper/Steel Interconnect Bus Line */}
      <svg
        width="100%"
        height="84"
        viewBox="0 0 80 84"
        preserveAspectRatio="none"
        className="overflow-visible"
      >
        <line
          x1="0"
          y1="30"
          x2="80"
          y2="30"
          stroke={isDark ? '#334155' : '#CBD5E1'}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <line
          x1="0"
          y1="54"
          x2="80"
          y2="54"
          stroke={isDark ? '#1E293B' : '#E2E8F0'}
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        {crossing.length > 0 && (
          <line
            x1="0"
            y1="30"
            x2="80"
            y2="30"
            stroke={activeColor}
            strokeWidth="3"
            strokeDasharray="8 6"
            className={isReverse ? 'oneshot-dash-rev' : 'oneshot-dash-fwd'}
          />
        )}
      </svg>

      {/* Crisp Floating Packet Capsules */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-1.5">
        {crossing.slice(0, 2).map((pkt) => (
          <span
            key={pkt.id}
            data-oneshot-packet={pkt.id}
            className="inline-flex max-w-[94px] items-center gap-0.5 whitespace-nowrap rounded-full border px-1.5 py-0.5 font-mono text-[8px] font-bold text-white shadow-md oneshot-packet-bob"
            style={{
              backgroundColor: pkt.color,
              borderColor: 'rgba(255,255,255,0.45)',
            }}
          >
            <span>{pkt.fromCol > pkt.toCol ? '←' : '→'}</span>
            <span>{pkt.badge}</span>
          </span>
        ))}
        {crossing.length === 0 && (
          <span className="inline-flex items-center gap-0.5 rounded-full border border-slate-200/80 bg-white/80 px-1.5 py-0.5 font-mono text-[8px] font-semibold text-slate-400 dark:border-slate-700/80 dark:bg-slate-900/75 dark:text-slate-500">
            <ArrowRight className="h-2.5 w-2.5" />
            <span>DMA</span>
          </span>
        )}
      </div>
    </div>
  );
};

export const OneShotOverview: React.FC<OneShotOverviewProps> = ({
  model,
  tick,
  theme,
  leftPanelWidth,
  oobCollapsed,
  onToggleOobCollapsed,
  onFocusColumn,
  onOpenLab,
  onOpenNandCutaway,
}) => {
  const isDark = theme === 'dark';
  const [mobileSwOpen, setMobileSwOpen] = React.useState(false);
  const nandOpMeta = NAND_OP_META[tick.nandOp];
  const isFdpGcTick = tick.gcMode === 'fdp' && tick.nandOp === 'gc';
  const totalSwCount = model.columns.reduce(
    (sum, col) =>
      sum +
      (model.cells.find((c) => c.colKey === col.key && c.rowKey === 'stackRow')
        ?.allNodes.length ?? 0),
    0,
  );

  return (
    <div
      data-oneshot-overview="true"
      style={{
        paddingLeft: leftPanelWidth > 0 ? `${leftPanelWidth + 16}px` : undefined,
      }}
      className="relative flex h-full w-full flex-col overflow-y-auto px-3 pb-28 pt-14 md:px-5 lg:justify-center lg:overflow-hidden lg:pb-24 lg:pt-14"
    >
      <style>{`
        @keyframes oneshotDashFwd { to { stroke-dashoffset: -28; } }
        @keyframes oneshotDashRev { to { stroke-dashoffset: 28; } }
        @keyframes oneshotBob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-2px); }
        }
        .oneshot-dash-fwd { animation: oneshotDashFwd 0.9s linear infinite; }
        .oneshot-dash-rev { animation: oneshotDashRev 0.9s linear infinite; }
        .oneshot-packet-bob { animation: oneshotBob 1.8s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .oneshot-dash-fwd, .oneshot-dash-rev, .oneshot-packet-bob {
            animation: none !important;
          }
        }
      `}</style>

      <div className="mx-auto flex w-full max-w-[1380px] flex-col gap-3">
        {/* Mobile Collapsible SW & Spec Summary Pill (keeps Host Server above the fold on 390px) */}
        <button
          type="button"
          onClick={() => setMobileSwOpen((v) => !v)}
          className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold lg:hidden ${
            isDark
              ? 'border-slate-700/80 bg-slate-900/80 text-slate-200'
              : 'border-slate-200/90 bg-white/90 text-slate-700'
          }`}
        >
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            SW &amp; Spec Layers · {totalSwCount} blocks
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
            <span>{mobileSwOpen ? 'Hide' : 'Show'}</span>
            {mobileSwOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </span>
        </button>

        {/* Top Compact SW & Spec Glass Band */}
        <div
          data-oneshot-sw-band="true"
          className={`${mobileSwOpen ? 'grid' : 'hidden'} grid-cols-2 gap-2 rounded-2xl border p-2 shadow-sm backdrop-blur-md lg:grid lg:grid-cols-[1fr_84px_1fr_84px_1fr_84px_1fr] lg:items-center lg:gap-0 ${
            isDark
              ? 'border-slate-700/80 bg-slate-900/75'
              : 'border-slate-200/90 bg-white/80'
          }`}
        >
          {model.columns.map((colMeta, colIdx) => {
            const stackCell = model.cells.find(
              (c) => c.colKey === colMeta.key && c.rowKey === 'stackRow',
            );
            const nodeLabels = (stackCell?.allNodes ?? [])
              .filter((n) => !n.isBypassed)
              .slice(0, 2)
              .map((n) => n.title);
            const totalCount = stackCell?.allNodes.length ?? 0;
            return (
              <React.Fragment key={`sw-${colMeta.key}`}>
                <button
                  type="button"
                  onClick={() => onFocusColumn(colMeta.key, colMeta.primaryRootId)}
                  className="flex min-w-0 cursor-pointer flex-col gap-1 rounded-xl border border-dashed border-slate-300/90 bg-slate-50/75 px-2.5 py-1.5 text-left transition hover:border-blue-400 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-sky-400 dark:hover:bg-slate-800"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="font-mono text-[9px] font-extrabold uppercase tracking-wider"
                      style={{ color: colMeta.accentColor }}
                    >
                      SW &amp; SPEC · {colMeta.stepNumber}
                    </span>
                    <span className="shrink-0 font-mono text-[9px] text-slate-400">
                      {totalCount} blocks
                    </span>
                  </div>
                  <div className="flex flex-nowrap items-center gap-1 overflow-hidden">
                    {nodeLabels.map((lbl) => (
                      <span
                        key={lbl}
                        className="max-w-[112px] truncate rounded-md border border-slate-200/90 bg-white px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-700 dark:border-slate-600/80 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {lbl}
                      </span>
                    ))}
                    {totalCount > 2 && (
                      <span className="shrink-0 font-mono text-[9px] font-semibold text-slate-400">
                        +{totalCount - 2}
                      </span>
                    )}
                  </div>
                </button>
                {colIdx < 3 && (
                  <div className="hidden items-center justify-center lg:flex">
                    <span className="h-px w-5 bg-slate-300 dark:bg-slate-700" />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Main 4-Pillar Hardware Studio Row with Live Corridors */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_84px_1fr_84px_1fr_84px_1fr] lg:items-stretch lg:gap-0">
          {model.columns.map((colMeta, colIdx) => {
            const siliconCell = model.cells.find(
              (c) => c.colKey === colMeta.key && c.rowKey === 'siliconRow',
            );
            const isHighlighted = tick.activeCols.includes(colIdx as TrafficColIndex);
            const isNandPillar = colMeta.key === 'mediaCol';
            const isSsdPillar = colMeta.key === 'deviceCol';
            const spriteSrc = isNandPillar
              ? getNandSimAssetPath(isFdpGcTick ? 'idle' : tick.nandOp)
              : `${import.meta.env.BASE_URL}${PILLAR_STATIC_SPRITES[colMeta.key]}`;

            const subBlockCount = model.cells
              .filter((c) => c.colKey === colMeta.key)
              .reduce((acc, c) => acc + c.allNodes.length, 0);

            return (
              <React.Fragment key={colMeta.key}>
                <article
                  data-oneshot-pillar={colMeta.key}
                  className={`group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-3 shadow-md transition-all duration-300 ${
                    isHighlighted
                      ? isDark
                        ? 'border-sky-400/75 bg-slate-900/95 ring-1 ring-sky-400/35'
                        : 'border-blue-500/75 bg-white ring-2 ring-blue-500/15'
                      : isDark
                        ? 'border-slate-700/85 bg-slate-900/88 hover:border-slate-500'
                        : 'border-slate-200/95 bg-white/95 hover:border-blue-300'
                  }`}
                >
                  {/* Pillar Header */}
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onFocusColumn(colMeta.key, colMeta.primaryRootId)}
                      className="flex min-w-0 cursor-pointer items-center gap-2 text-left"
                    >
                      <span
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold text-white shadow-xs"
                        style={{ backgroundColor: colMeta.accentColor }}
                      >
                        {colMeta.stepNumber}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-[13.5px] font-bold leading-tight text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-sky-300">
                          {colMeta.title}
                        </h3>
                        <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                          {colMeta.subtitle}
                        </p>
                      </div>
                    </button>
                    <span className="shrink-0 rounded-full border border-slate-200/90 bg-slate-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {subBlockCount}
                    </span>
                  </div>

                  {/* Blender 5.3 Cycles Hero Stage */}
                  <button
                    type="button"
                    onClick={() =>
                      isNandPillar
                        ? onOpenLab()
                        : onFocusColumn(colMeta.key, colMeta.primaryRootId)
                    }
                    className={`relative my-2.5 flex h-[168px] w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border p-2 transition-transform duration-300 hover:scale-[1.015] ${
                      isDark
                        ? 'border-slate-800 bg-[radial-gradient(circle_at_50%_45%,#1E293B_0%,#0B1120_88%)]'
                        : 'border-slate-200/75 bg-[radial-gradient(circle_at_50%_45%,#FFFFFF_0%,#F1F5F9_90%)]'
                    }`}
                  >
                    <img
                      src={spriteSrc}
                      alt={
                        isNandPillar
                          ? `Live 3D NAND cutaway in ${tick.nandOp} state`
                          : `${colMeta.title} 3D Cycles hardware render`
                      }
                      className="h-full w-full object-contain drop-shadow-[0_10px_18px_rgba(15,23,42,0.18)]"
                    />
                    {isNandPillar && (
                      <span
                        className={`absolute top-2 right-2 rounded-full border px-2 py-0.5 font-mono text-[8.5px] font-extrabold tracking-wide backdrop-blur-sm ${
                          isFdpGcTick
                            ? 'border-emerald-400 bg-emerald-500/15 text-emerald-800 dark:border-emerald-500/70 dark:bg-emerald-500/20 dark:text-emerald-200'
                            : nandOpMeta.badgeCls
                        }`}
                      >
                        {isFdpGcTick ? 'FDP ISOLATED' : nandOpMeta.label}
                      </span>
                    )}
                    <span
                      title={isNandPillar ? NAND_SIM_RENDER_BADGE : undefined}
                      className="absolute bottom-1.5 left-2 rounded-full bg-white/80 px-1.5 py-0.5 font-mono text-[8px] font-semibold text-slate-500 backdrop-blur-xs dark:bg-slate-900/80 dark:text-slate-400"
                    >
                      <span className="hidden sm:inline">Click to zoom in</span>
                      <span className="sm:hidden">Tap to zoom in</span>
                    </span>
                  </button>

                  {/* Pillar-Specific Live Strip / Memory / Action Bar */}
                  {colMeta.key === 'hostCol' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2 py-1 font-mono text-[9.5px] font-bold text-cyan-900 dark:text-cyan-200">
                        <span>MEM · DDR5 DRAM</span>
                        <span>MMU · IOMMU</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onFocusColumn(colMeta.key, colMeta.primaryRootId)}
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-slate-200/90 bg-slate-50 px-2.5 py-1 text-[10.5px] font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <span>Inspect {siliconCell?.allNodes.length ?? 0} HW blocks</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  )}

                  {colMeta.key === 'fabricCol' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between rounded-lg border border-blue-500/35 bg-blue-500/10 px-2 py-1 font-mono text-[9.5px] font-bold text-blue-900 dark:text-blue-200">
                        <span>PCIe x4 · TLP</span>
                        <span>{tick.oobRailActive ? 'In-band quiet' : tick.telemetry.bwLabel}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onFocusColumn(colMeta.key, colMeta.primaryRootId)}
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-slate-200/90 bg-slate-50 px-2.5 py-1 text-[10.5px] font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <span>Inspect PCIe Switch &amp; PHY</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  )}

                  {isSsdPillar && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        data-oneshot-ftl-heartbeat="true"
                        onClick={onOpenLab}
                        className="flex w-full cursor-pointer flex-col gap-1 rounded-lg border border-amber-500/45 bg-amber-500/10 px-2 py-1.5 text-left transition hover:border-amber-500 hover:bg-amber-500/18 dark:bg-amber-500/15"
                      >
                        <div className="flex items-center justify-between font-mono text-[9px] font-extrabold text-amber-900 dark:text-amber-200">
                          <span className="inline-flex items-center gap-1">
                            <Activity className="h-3 w-3" />
                            FTL / GC · {tick.gcStage.replace('-', ' ').toUpperCase()}
                          </span>
                          <span>WAF {tick.telemetry.wafLabel}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-amber-950/15 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-all duration-500"
                            style={{ width: `${tick.writeBufferFillPct}%` }}
                          />
                        </div>
                      </button>
                      <div className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1 font-mono text-[9px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                        <span>LPDDR5 · L2P Map</span>
                        <span>DRAM Buf {tick.writeBufferFillPct}%</span>
                      </div>
                    </div>
                  )}

                  {isNandPillar && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 font-mono text-[8.5px] font-bold text-emerald-900 dark:text-emerald-200">
                        <span>Ch → Die → Plane → Block → Page</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          data-oneshot-open-lab="true"
                          onClick={onOpenLab}
                          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[10.5px] font-bold text-white shadow-xs transition hover:bg-amber-600"
                        >
                          <Sparkles className="h-3 w-3" />
                          <span>FTL &amp; GC Lab</span>
                        </button>
                        <button
                          type="button"
                          data-pipeline-nand-toggle="true"
                          onClick={onOpenNandCutaway}
                          title="Inspect full 3D NAND channel/die/plane hierarchy in matrix"
                          className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Layers className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </article>

                {colIdx < 3 && (
                  <>
                    <CorridorPacketTrack
                      fromIdx={colIdx as TrafficColIndex}
                      toIdx={(colIdx + 1) as TrafficColIndex}
                      packets={tick.packets}
                      isDark={isDark}
                    />
                    <div className="flex items-center justify-center sm:hidden" aria-hidden="true">
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white/90 px-2 py-0.5 font-mono text-[9px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        ↓ {colIdx === 0 ? 'PCIe TLP / SQE' : colIdx === 1 ? 'NVMe DMA' : 'ONFI / Toggle'}
                      </span>
                    </div>
                  </>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Bottom Foldable OOB, Security & Power Rail */}
        <div
          data-oneshot-oob-rail="true"
          className={`relative overflow-hidden rounded-2xl border transition-all ${
            tick.oobRailActive
              ? 'border-amber-500 bg-amber-500/12 shadow-md dark:border-amber-400 dark:bg-amber-500/15'
              : isDark
                ? 'border-amber-500/35 bg-slate-900/80'
                : 'border-amber-500/35 bg-amber-50/55'
          }`}
        >
          <button
            type="button"
            data-pipeline-sideband-toggle="true"
            aria-expanded={!oobCollapsed}
            onClick={onToggleOobCollapsed}
            className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-left"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-amber-500 text-white">
                <Shield className="h-3 w-3" />
              </span>
              <span className="truncate font-mono text-[10px] font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                OOB Management, Security &amp; Power Rail
              </span>
              {tick.oobRailActive && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-600 px-2 py-0.5 font-mono text-[9px] font-bold text-white">
                  <Zap className="h-2.5 w-2.5" />
                  MCTP / OCP Log C0h Active
                </span>
              )}
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[9.5px] font-semibold text-amber-800 dark:text-amber-300">
              <span>{oobCollapsed ? 'Expand' : 'Fold'}</span>
              {oobCollapsed ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            </span>
          </button>

          {!oobCollapsed && (
            <div className="space-y-2 border-t border-amber-500/20 px-3.5 py-2">
              {tick.oobRailActive && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/12 px-2.5 py-1 font-mono text-[9.5px] font-bold text-amber-900 dark:text-amber-200">
                  <span className="shrink-0 rounded bg-amber-600 px-1.5 py-0.5 text-[8.5px] text-white">
                    → MCTP 0x05
                  </span>
                  <span className="h-0.5 flex-1 border-t-2 border-dashed border-amber-500 oneshot-dash-fwd" />
                  <span className="shrink-0 text-[9px]">SMBus 100 kHz–1 MHz · PEC CRC</span>
                  <span className="h-0.5 flex-1 border-t-2 border-dashed border-amber-500 oneshot-dash-rev" />
                  <span className="shrink-0 rounded bg-amber-700 px-1.5 py-0.5 text-[8.5px] text-white">
                    ← OCP Log C0h
                  </span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {model.columns.map((colMeta) => {
                  const oobCell = model.cells.find(
                    (c) => c.colKey === colMeta.key && c.rowKey === 'oobRow',
                  );
                  const nodeCount = oobCell?.allNodes.length ?? 0;
                  const labels = (oobCell?.allNodes ?? [])
                    .slice(0, 2)
                    .map((n) => n.title.replace(/PLP Caps C2h\/C6h/i, 'SMART 02h / OCP C0h · PLP Health'));
                  const isMediaSideband = colMeta.key === 'mediaCol' && nodeCount === 0;
                  return (
                    <button
                      key={`oob-${colMeta.key}`}
                      type="button"
                      onClick={() => onFocusColumn(colMeta.key, colMeta.primaryRootId)}
                      className={`flex min-w-0 cursor-pointer items-center justify-between gap-1 rounded-xl border px-2.5 py-1.5 text-left transition hover:border-amber-500 dark:bg-slate-900/80 ${
                        tick.oobRailActive
                          ? 'border-amber-500/60 bg-amber-50/90'
                          : 'border-amber-500/25 bg-white/85'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[8.5px] font-bold uppercase text-amber-700 dark:text-amber-400">
                          {isMediaSideband ? 'Media Thermal' : `${colMeta.title.split(' ')[0]} Sideband`}
                        </div>
                        <div className="truncate text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                          {isMediaSideband
                            ? 'Die Temp · Thermal via NVMe-MI'
                            : labels.length > 0
                              ? labels.join(' · ')
                              : '3.3V Aux / Telemetry'}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[9px] text-amber-600 dark:text-amber-400">
                        {isMediaSideband ? 'Aux' : nodeCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
