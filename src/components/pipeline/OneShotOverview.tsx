import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Layers,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  MatrixColKey,
  MatrixNodeItem,
  StackMatrixModel,
} from '../../lib/matrixModel';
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
  onSelectEntity?: (entityId: string) => void;
  onOpenLab: () => void;
  onOpenNandCutaway: () => void;
}

const PILLAR_CUTAWAY_SPRITES: Record<MatrixColKey, string> = {
  hostCol: 'cad-sprites/studio/host-os-cutaway.png',
  fabricCol: 'cad-sprites/studio/pcie-link-cutaway.png',
  deviceCol: 'cad-sprites/studio/controller-soc-cutaway.png',
  mediaCol: 'cad-sprites/nand-sim/nand-state-idle.png',
};

const NAND_OP_META: Record<
  TrafficTickSnapshot['nandOp'],
  { label: string; badgeCls: string }
> = {
  idle: {
    label: 'IDLE',
    badgeCls:
      'border-slate-300 bg-slate-100/95 text-slate-700 dark:border-slate-600 dark:bg-slate-800/95 dark:text-slate-200',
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

interface SubTierGroup {
  id: string;
  label: string;
  badgeText?: string;
  accentClass: string;
  dotColor: string;
  nodes: MatrixNodeItem[];
  connectorBelow?: string;
  defaultCap?: number;
  isSolid?: boolean;
  isBypassedAll?: boolean;
}

function sanitizeDisplayTitle(title: string): string {
  return title
    .replace(/PLP Caps C2h\/C6h/i, 'PLP Health (FID C6h)')
    .replace(/VPD \/ FRU & App A/i, 'FRU / VPD EEPROM')
    .replace(/CPU Core & SB/i, 'CPU Core / Cache')
    .replace(/\s*\(IOV\)/gi, '');
}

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

      <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-1.5">
        {crossing.slice(0, 2).map((pkt) => (
          <span
            key={pkt.id}
            data-oneshot-packet={pkt.id}
            className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full border px-1.5 py-0.5 font-mono text-[8px] font-bold text-white shadow-md oneshot-packet-bob"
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
          <span className="inline-flex items-center gap-0.5 rounded-full border border-slate-200/80 bg-white/85 px-1.5 py-0.5 font-mono text-[8px] font-semibold text-slate-400 dark:border-slate-700/80 dark:bg-slate-900/75 dark:text-slate-500">
            <ArrowRight className="h-2.5 w-2.5" />
            <span>{fromIdx === 2 ? 'ONFI' : 'DMA'}</span>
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
  onSelectEntity,
  onOpenLab,
  onOpenNandCutaway,
}) => {
  const isDark = theme === 'dark';
  const [expandedTiers, setExpandedTiers] = useState<Record<string, boolean>>({});
  const nandOpMeta = NAND_OP_META[tick.nandOp];
  const isFdpGcTick = tick.gcMode === 'fdp' && tick.nandOp === 'gc';

  const toggleTier = (tierId: string) => {
    setExpandedTiers((prev) => ({ ...prev, [tierId]: !prev[tierId] }));
  };

  const handleChipClick = (
    node: MatrixNodeItem,
    colKey: MatrixColKey,
    rootId: string | null,
  ) => {
    if (onSelectEntity) {
      onSelectEntity(node.id);
    } else {
      onFocusColumn(colKey, rootId);
    }
  };

  const subTiersByCol = useMemo<Record<MatrixColKey, SubTierGroup[]>>(() => {
    const collectCol = (colKey: MatrixColKey): MatrixNodeItem[] =>
      model.cells
        .filter((c) => c.colKey === colKey)
        .flatMap((c) => c.allNodes);

    const hostNodes = collectCol('hostCol');
    const fabricNodes = collectCol('fabricCol');
    const deviceNodes = collectCol('deviceCol');
    const mediaNodes = collectCol('mediaCol');

    const sortActiveFirst = (list: MatrixNodeItem[]) =>
      [...list].sort((a, b) => {
        if (a.isBypassed !== b.isBypassed) return a.isBypassed ? 1 : -1;
        if (a.isDirectlyActivated !== b.isDirectlyActivated) {
          return a.isDirectlyActivated ? -1 : 1;
        }
        return a.subGroupRank - b.subGroupRank;
      });

    // Stage 1: Host / OS Server — 4 explicit sub-tiers
    const hostTenancy = sortActiveFirst(
      hostNodes.filter((n) => /virtualization|guest|tenant|container|hypervisor/i.test(n.subGroupLabel)),
    );
    const hostUser = sortActiveFirst(
      hostNodes.filter((n) => /application|user-space/i.test(n.subGroupLabel)),
    );
    const hostKernel = sortActiveFirst(
      hostNodes.filter((n) => /kernel|driver/i.test(n.subGroupLabel)),
    );
    const hostHw = sortActiveFirst(
      hostNodes.filter(
        (n) =>
          n.rowKey === 'siliconRow' ||
          /management-controller|sideband-hub|power-hardware/i.test(n.entity.category),
      ),
    );

    // Stage 2: PCIe 6.0 Interconnect — 4 chained realistic segments (NOT one box!)
    const pciePhy = sortActiveFirst(
      fabricNodes.filter((n) => n.entity.category === 'phy-layer'),
    );
    const pcieRetimerSwitch = sortActiveFirst(
      fabricNodes.filter((n) =>
        ['phy-retimer', 'fabric-switch', 'security-policy'].includes(n.entity.category),
      ),
    );
    const pcieSlot = sortActiveFirst(
      fabricNodes.filter((n) =>
        ['physical-connector', 'transport-engine', 'management-store'].includes(n.entity.category),
      ),
    );
    const pcieEndpoint = sortActiveFirst(
      fabricNodes.filter(
        (n) =>
          !pciePhy.includes(n) &&
          !pcieRetimerSwitch.includes(n) &&
          !pcieSlot.includes(n),
      ),
    );

    // Stage 3: SSD Controller & FTL — 4 explicit internal sub-modules (exclude OOB management-endpoint from Media Back-End)
    const ctrlFrontEnd = sortActiveFirst(
      deviceNodes.filter((n) =>
        /queue|register|arbitration|event-mechanism|frontend|management-endpoint/i.test(
          `${n.entity.category} ${n.subGroupLabel}`,
        ),
      ),
    );
    const ctrlFtlFw = sortActiveFirst(
      deviceNodes.filter(
        (n) =>
          /ftl|firmware|background-engine|mapping-table/i.test(
            `${n.entity.category} ${n.subGroupLabel}`,
          ) && !ctrlFrontEnd.includes(n),
      ),
    );
    const ctrlDramSec = sortActiveFirst(
      deviceNodes.filter(
        (n) =>
          /memory|crypto|security|attestation|power|plp|session|policy/i.test(
            `${n.entity.category} ${n.subGroupLabel}`,
          ) &&
          !ctrlFrontEnd.includes(n) &&
          !ctrlFtlFw.includes(n),
      ),
    );
    const ctrlBackEnd = sortActiveFirst(
      deviceNodes.filter(
        (n) =>
          !ctrlFrontEnd.includes(n) &&
          !ctrlFtlFw.includes(n) &&
          !ctrlDramSec.includes(n) &&
          !/telemetry|log-|counter|fault|management/i.test(n.entity.category),
      ),
    );

    // Stage 4: 3D NAND & Storage Model — Logical Model above Silicon Hierarchy
    const mediaLogical = sortActiveFirst(
      mediaNodes.filter((n) => n.rowKey === 'stackRow'),
    );

    return {
      hostCol: [
        {
          id: 'host-tenancy',
          label: 'Tenancy & Isolation',
          badgeText: 'VM / BM / MIG',
          accentClass:
            'border-violet-400/55 bg-violet-500/[0.06] dark:border-violet-500/45 dark:bg-violet-500/10',
          dotColor: '#7C3AED',
          nodes: hostTenancy,
          defaultCap: 3,
        },
        {
          id: 'host-user',
          label: 'User Space & App',
          badgeText: 'Ring 3',
          accentClass:
            'border-blue-400/55 bg-blue-500/[0.06] dark:border-blue-500/45 dark:bg-blue-500/10',
          dotColor: '#2563EB',
          nodes: hostUser,
          defaultCap: 3,
        },
        {
          id: 'host-kernel',
          label: 'OS Kernel & Drivers',
          badgeText: 'Ring 0',
          accentClass:
            'border-cyan-500/55 bg-cyan-500/[0.06] dark:border-cyan-500/45 dark:bg-cyan-500/10',
          dotColor: '#0891B2',
          nodes: hostKernel,
          defaultCap: 3,
        },
        {
          id: 'host-hw',
          label: 'Physical Host HW',
          badgeText: 'CPU · DDR5 · RC',
          accentClass:
            'border-slate-300 bg-slate-100/80 dark:border-slate-600 dark:bg-slate-800/75',
          dotColor: '#059669',
          nodes: hostHw,
          defaultCap: 4,
          isSolid: true,
        },
      ],
      fabricCol: [
        {
          id: 'pcie-phy',
          label: 'PHY & 64 GT/s Lanes',
          badgeText: '256B Flit',
          accentClass:
            'border-blue-400/55 bg-blue-500/[0.06] dark:border-blue-500/45 dark:bg-blue-500/10',
          dotColor: '#2563EB',
          nodes: pciePhy,
          connectorBelow: 'PAM4 · FEC',
          defaultCap: 2,
          isSolid: true,
        },
        {
          id: 'pcie-retimer',
          label: 'Retimer & Switch Fabric',
          badgeText: 'CTLE / ACS',
          accentClass:
            'border-cyan-500/55 bg-cyan-500/[0.06] dark:border-cyan-500/45 dark:bg-cyan-500/10',
          dotColor: '#0891B2',
          nodes: pcieRetimerSwitch,
          connectorBelow: 'Gold Edge',
          defaultCap: 2,
          isSolid: true,
          isBypassedAll:
            pcieRetimerSwitch.length > 0 &&
            pcieRetimerSwitch.every((n) => n.isBypassed),
        },
        {
          id: 'pcie-slot',
          label: 'EDSFF / Card-Edge Slot',
          badgeText: '12V · 3.3V Aux',
          accentClass:
            'border-amber-500/55 bg-amber-500/[0.07] dark:border-amber-500/45 dark:bg-amber-500/10',
          dotColor: '#D97706',
          nodes: pcieSlot,
          connectorBelow: 'TLP · PF/VF',
          defaultCap: 2,
          isSolid: true,
        },
        {
          id: 'pcie-endpoint',
          label: 'Endpoint TLP, DLLP & Virt',
          badgeText: 'MSI-X / IDE',
          accentClass:
            'border-violet-400/55 bg-violet-500/[0.06] dark:border-violet-500/45 dark:bg-violet-500/10',
          dotColor: '#7C3AED',
          nodes: pcieEndpoint,
          defaultCap: 4,
        },
      ],
      deviceCol: [
        {
          id: 'ctrl-fe',
          label: 'NVMe Front-End & Queues',
          badgeText: 'BAR0 · SQ/CQ',
          accentClass:
            'border-blue-400/55 bg-blue-500/[0.06] dark:border-blue-500/45 dark:bg-blue-500/10',
          dotColor: '#2563EB',
          nodes: ctrlFrontEnd,
          defaultCap: 3,
        },
        {
          id: 'ctrl-ftl',
          label: 'FTL, GC & Placement FW',
          badgeText: 'Firmware',
          accentClass:
            'border-amber-500/55 bg-amber-500/[0.07] dark:border-amber-500/45 dark:bg-amber-500/10',
          dotColor: '#D97706',
          nodes: ctrlFtlFw,
          defaultCap: 3,
        },
        {
          id: 'ctrl-dram-sec',
          label: 'DRAM, Crypto & PLP',
          badgeText: 'PLP: OK',
          accentClass:
            'border-violet-400/55 bg-violet-500/[0.06] dark:border-violet-500/45 dark:bg-violet-500/10',
          dotColor: '#7C3AED',
          nodes: ctrlDramSec,
          defaultCap: 3,
        },
        {
          id: 'ctrl-be',
          label: 'Media Back-End & ECC',
          badgeText: 'LDPC · ONFI',
          accentClass:
            'border-emerald-500/55 bg-emerald-500/[0.06] dark:border-emerald-500/45 dark:bg-emerald-500/10',
          dotColor: '#059669',
          nodes: ctrlBackEnd,
          defaultCap: 3,
          isSolid: true,
        },
      ],
      mediaCol: [
        {
          id: 'media-logical',
          label: 'Logical & Placement Model',
          badgeText: 'NSID · FDP',
          accentClass:
            'border-emerald-500/55 bg-emerald-500/[0.06] dark:border-emerald-500/45 dark:bg-emerald-500/10',
          dotColor: '#059669',
          nodes: mediaLogical,
          defaultCap: 4,
        },
      ],
    };
  }, [model.cells]);

  const nandTiers = model.nandArray?.tiers ?? [];

  const renderTierBox = (
    tier: SubTierGroup,
    colKey: MatrixColKey,
    rootId: string | null,
  ) => {
    const isExpanded = Boolean(expandedTiers[tier.id]);
    const cap = tier.defaultCap ?? 3;
    const visible = isExpanded ? tier.nodes : tier.nodes.slice(0, cap);
    const hidden = Math.max(0, tier.nodes.length - visible.length);

    return (
      <React.Fragment key={tier.id}>
        <div
          data-oneshot-subtier={tier.id}
          className={`rounded-xl border px-2 py-1.5 transition-all ${
            tier.isSolid ? 'border-solid' : 'border-dashed'
          } ${tier.accentClass} ${tier.isBypassedAll ? 'opacity-50 grayscale' : ''}`}
        >
          <div className="mb-1 flex items-center justify-between gap-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: tier.dotColor }}
              />
              <span className="truncate font-mono text-[8.5px] font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                {tier.label}
              </span>
            </div>
            {tier.badgeText && (
              <span className="shrink-0 rounded bg-white/80 px-1 py-px font-mono text-[7.5px] font-bold text-slate-500 dark:bg-slate-900/80 dark:text-slate-400">
                {tier.badgeText}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {visible.map((node) => (
              <button
                key={node.id}
                type="button"
                data-oneshot-chip={node.id}
                title={node.entity.summary}
                onClick={(e) => {
                  e.stopPropagation();
                  handleChipClick(node, colKey, rootId);
                }}
                className={`max-w-full cursor-pointer truncate rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold transition ${
                  node.isBypassed
                    ? 'border-slate-200/70 bg-slate-100/70 text-slate-400 line-through dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-500'
                    : node.isFlowFocus || node.isFlowActive
                      ? 'border-blue-500 bg-blue-50 text-blue-800 shadow-xs dark:border-sky-400 dark:bg-sky-950/70 dark:text-sky-200'
                      : 'border-slate-200/90 bg-white/95 text-slate-700 hover:border-blue-400 hover:text-blue-700 dark:border-slate-600/80 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:text-sky-300'
                }`}
              >
                {sanitizeDisplayTitle(node.title)}
              </button>
            ))}
            {(hidden > 0 || isExpanded) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleTier(tier.id);
                }}
                className="cursor-pointer rounded-md border border-slate-300/80 bg-white/75 px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-sky-700 hover:bg-sky-50 dark:border-slate-600 dark:bg-slate-800 dark:text-sky-300"
              >
                {isExpanded ? 'less' : `+${hidden}`}
              </button>
            )}
          </div>

          {/* Live FTL/GC Heartbeat Bar embedded directly inside Stage 3's FTL tier */}
          {tier.id === 'ctrl-ftl' && (
            <button
              type="button"
              data-oneshot-ftl-heartbeat="true"
              onClick={(e) => {
                e.stopPropagation();
                onOpenLab();
              }}
              className="mt-1.5 flex w-full cursor-pointer flex-col gap-0.5 rounded-lg border border-amber-500/45 bg-amber-500/12 px-2 py-1 text-left transition hover:border-amber-500 hover:bg-amber-500/20"
            >
              <div className="flex items-center justify-between font-mono text-[8.5px] font-extrabold text-amber-900 dark:text-amber-200">
                <span className="inline-flex items-center gap-1">
                  <Activity className="h-2.5 w-2.5" />
                  {tick.gcStage.replace('-', ' ').toUpperCase()}
                </span>
                <span>WAF {tick.telemetry.wafLabel} · Buf {tick.writeBufferFillPct}%</span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-amber-950/15 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-500"
                  style={{ width: `${tick.writeBufferFillPct}%` }}
                />
              </div>
            </button>
          )}
        </div>

        {/* Chained Physical Link Indicator between split PCIe segments */}
        {tier.connectorBelow && (
          <div
            aria-hidden="true"
            className="flex items-center justify-center gap-1 py-0.5 font-mono text-[8px] font-bold text-slate-500 dark:text-slate-400"
          >
            <span className="h-px w-6 bg-amber-500/50" />
            <span className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-white/90 px-1.5 py-px dark:border-slate-700 dark:bg-slate-800">
              <ArrowDown className="h-2.5 w-2.5 text-blue-600 dark:text-sky-400" />
              {tier.connectorBelow}
            </span>
            <span className="h-px w-6 bg-amber-500/50" />
          </div>
        )}
      </React.Fragment>
    );
  };

  return (
    <div
      data-oneshot-overview="true"
      style={{
        paddingLeft: leftPanelWidth > 0 ? `${leftPanelWidth + 14}px` : undefined,
      }}
      className="relative flex h-full w-full flex-col overflow-y-auto px-3 pb-28 pt-14 md:px-4 lg:pb-24 lg:pt-14"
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

      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-2.5">
        {/* Main 4-Pillar Blender Cutaway + Default-Visible Sub-Module Studio Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_84px_1fr_84px_1fr_84px_1fr] lg:items-stretch lg:gap-0">
          {model.columns.map((colMeta, colIdx) => {
            const isHighlighted = tick.activeCols.includes(colIdx as TrafficColIndex);
            const isNandPillar = colMeta.key === 'mediaCol';
            const spriteSrc = isNandPillar
              ? getNandSimAssetPath(isFdpGcTick ? 'idle' : tick.nandOp)
              : `${import.meta.env.BASE_URL}${PILLAR_CUTAWAY_SPRITES[colMeta.key]}`;

            const subBlockCount = model.cells
              .filter((c) => c.colKey === colMeta.key)
              .reduce((acc, c) => acc + c.allNodes.length, 0);

            const tiers = subTiersByCol[colMeta.key];

            return (
              <React.Fragment key={colMeta.key}>
                <article
                  data-oneshot-pillar={colMeta.key}
                  className={`group relative flex min-w-0 flex-col gap-2 overflow-hidden rounded-2xl border p-2.5 shadow-md transition-all duration-300 ${
                    isHighlighted
                      ? isDark
                        ? 'border-sky-400/75 bg-slate-900/95 ring-1 ring-sky-400/35'
                        : 'border-blue-500/75 bg-white ring-2 ring-blue-500/15'
                      : isDark
                        ? 'border-slate-700/85 bg-slate-900/90 hover:border-slate-500'
                        : 'border-slate-200/95 bg-white/95 hover:border-blue-300'
                  }`}
                >
                  {/* Pillar Header */}
                  <div className="flex items-start justify-between gap-2 px-0.5">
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
                        <h3 className="truncate font-display text-[13px] font-bold leading-tight text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-sky-300">
                          {colMeta.title}
                        </h3>
                        <p className="truncate text-[9.5px] text-slate-500 dark:text-slate-400">
                          {colMeta.subtitle}
                        </p>
                      </div>
                    </button>
                    <span className="shrink-0 rounded-full border border-slate-200/90 bg-slate-50 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {subBlockCount}
                    </span>
                  </div>

                  {/* Matching Blender 5.3.1 Cycles Cutaway Hero Stage */}
                  <button
                    type="button"
                    onClick={() =>
                      isNandPillar
                        ? onOpenLab()
                        : onFocusColumn(colMeta.key, colMeta.primaryRootId)
                    }
                    className={`relative flex h-[132px] w-full shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border p-1.5 transition-transform duration-300 hover:scale-[1.015] ${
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
                          : `${colMeta.title} 3D Cycles cutaway`
                      }
                      className="h-full w-full object-contain drop-shadow-[0_10px_18px_rgba(15,23,42,0.18)]"
                    />
                    {isNandPillar && (
                      <span
                        className={`absolute top-1.5 right-1.5 rounded-full border px-2 py-0.5 font-mono text-[8px] font-extrabold tracking-wide backdrop-blur-sm ${
                          isFdpGcTick
                            ? 'border-emerald-400 bg-emerald-500/15 text-emerald-800 dark:border-emerald-500/70 dark:bg-emerald-500/20 dark:text-emerald-200'
                            : nandOpMeta.badgeCls
                        }`}
                      >
                        {isFdpGcTick ? 'FDP ISOLATED' : nandOpMeta.label}
                      </span>
                    )}
                    <span
                      title={NAND_SIM_RENDER_BADGE}
                      className="absolute bottom-1 left-1.5 rounded-full bg-white/85 px-1.5 py-0.5 font-mono text-[7.5px] font-semibold text-slate-500 backdrop-blur-xs dark:bg-slate-900/85 dark:text-slate-400"
                    >
                      <span className="hidden sm:inline">Click to inspect</span>
                      <span className="sm:hidden">Tap to inspect</span>
                    </span>
                  </button>

                  {/* Default-Visible Sub-Module Tiers */}
                  <div className="flex flex-1 flex-col gap-1.5">
                    {tiers.map((tier) =>
                      renderTierBox(tier, colMeta.key, colMeta.primaryRootId),
                    )}

                    {/* Stage 4: Physical 3D NAND Silicon Cascading Hierarchy + Lab Trigger */}
                    {isNandPillar && (
                      <>
                        <div
                          data-oneshot-subtier="media-silicon-hierarchy"
                          className="rounded-xl border border-solid border-emerald-500/45 bg-emerald-500/[0.05] px-2 py-1.5 dark:border-emerald-500/40 dark:bg-emerald-500/10"
                        >
                          <div className="mb-1 flex items-center justify-between gap-1">
                            <span className="font-mono text-[8.5px] font-extrabold uppercase tracking-wide text-emerald-800 dark:text-emerald-200">
                              Physical Silicon Hierarchy
                            </span>
                            <span className="font-mono text-[7.5px] font-bold text-emerald-700 dark:text-emerald-300">
                              {nandTiers.length} Tiers
                            </span>
                          </div>
                          <div className="flex flex-col gap-1">
                            {nandTiers.map((t, idx) => (
                              <button
                                key={t.role}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onSelectEntity) onSelectEntity(t.entity.id);
                                  else onOpenNandCutaway();
                                }}
                                style={{ marginLeft: `${idx * 8}px` }}
                                className="flex cursor-pointer items-center justify-between gap-1 rounded-md border border-emerald-500/35 bg-white/95 px-2 py-0.5 text-left text-[9.5px] font-semibold text-slate-800 transition hover:border-emerald-500 hover:bg-emerald-50 dark:border-emerald-500/35 dark:bg-slate-900/90 dark:text-slate-100"
                              >
                                <span className="truncate">
                                  <span className="mr-1 font-mono text-[8px] font-bold text-emerald-600 dark:text-emerald-400">
                                    {idx + 1}.
                                  </span>
                                  {t.label}
                                </span>
                                <span className="shrink-0 font-mono text-[8px] text-slate-500 dark:text-slate-400">
                                  {t.role === 'channel'
                                    ? 'ONFI'
                                    : t.role === 'package'
                                      ? 'Pkg'
                                      : t.role === 'die'
                                        ? 'LUN'
                                        : t.role === 'plane'
                                          ? 'Plane'
                                          : t.role === 'block'
                                            ? 'Blk'
                                            : 'CTF Cell'}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mt-auto flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            data-oneshot-open-lab="true"
                            onClick={onOpenLab}
                            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[10.5px] font-bold text-white shadow-xs transition hover:bg-amber-600"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>FTL &amp; GC Lab</span>
                          </button>
                          <button
                            type="button"
                            data-pipeline-nand-toggle="true"
                            onClick={onOpenNandCutaway}
                            title="Open interactive 3D NAND hierarchy diagram in Matrix view"
                            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Layers className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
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
                ? 'border-amber-500/35 bg-slate-900/85'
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
                    .map((n) => sanitizeDisplayTitle(n.title));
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
