import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BatteryCharging,
  Cpu,
  Flame,
  GitBranch,
  Layers,
  Pause,
  Play,
  Power,
  PowerOff,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type {
  EeBoardPowerPlpWorkbench,
  EeOperatingState,
  EeOperatingStateKind,
  EePinGroup,
  EePowerRail,
  PinGroupCategory,
  PlpFlushStage,
} from '../../schema/atlas';
import { SpecRichText } from '../shell/SpecRichText';
import { ProvenanceBadge, type WorkbenchViewProps } from './ProvenanceBadge';

type SelectionTarget =
  | { kind: 'state' }
  | { kind: 'rail'; id: string }
  | { kind: 'pinGroup'; id: string };

interface CapHealthScenario {
  id: string;
  label: string;
  shortLabel: string;
  factor: number;
  note: string;
}

const CAP_HEALTH_SCENARIOS: CapHealthScenario[] = [
  {
    id: 'healthy-bol',
    label: '100% BOL Healthy Bank',
    shortLabel: '100% Healthy',
    factor: 1.0,
    note: 'Full derated capacitance — completes flush comfortably above V_min (SMART-19 >= 100%).',
  },
  {
    id: 'aged-margin',
    label: '90% Aged Reserve',
    shortLabel: '90% Aged',
    factor: 0.9,
    note: 'Aged capacitor margin — still finishes above V_min with slim end-of-life reserve.',
  },
  {
    id: 'degraded-fail',
    label: '60% Degraded (UVLO Fail)',
    shortLabel: '60% Degraded',
    factor: 0.6,
    note: 'Illustrative failure: drops below V_min mid-flush — why OCP PLP-6 / FID C6h detects true energy margin and enters FID C2h ROM.',
  },
];

const STAGE_ENERGY_SHARES = [0.152, 0.163, 0.602, 0.083];

const STAGE_COLORS = [
  { fill: '#f59e0b', badge: 'border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-200' },
  { fill: '#0284c7', badge: 'border-sky-500/40 bg-sky-500/12 text-sky-800 dark:text-sky-200' },
  { fill: '#ea580c', badge: 'border-orange-500/45 bg-orange-500/15 text-orange-800 dark:text-orange-200' },
  { fill: '#10b981', badge: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200' },
];

function stateAccentMeta(kind: EeOperatingStateKind) {
  switch (kind) {
    case 'normal':
      return {
        dot: 'bg-emerald-500',
        activeBtn:
          'border-emerald-500/60 bg-emerald-50 text-emerald-950 shadow-xs dark:border-emerald-400/60 dark:bg-emerald-950/55 dark:text-emerald-100',
        badge:
          'border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
        Icon: Zap,
      };
    case 'standby-oob':
      return {
        dot: 'bg-sky-500',
        activeBtn:
          'border-sky-500/60 bg-sky-50 text-sky-950 shadow-xs dark:border-sky-400/60 dark:bg-sky-950/55 dark:text-sky-100',
        badge: 'border-sky-500/35 bg-sky-500/15 text-sky-800 dark:text-sky-200',
        Icon: Radio,
      };
    case 'reset-assert':
      return {
        dot: 'bg-violet-500',
        activeBtn:
          'border-violet-500/60 bg-violet-50 text-violet-950 shadow-xs dark:border-violet-400/60 dark:bg-violet-950/55 dark:text-violet-100',
        badge:
          'border-violet-500/35 bg-violet-500/15 text-violet-800 dark:text-violet-200',
        Icon: PowerOff,
      };
    case 'plp-emergency':
      return {
        dot: 'bg-orange-500',
        activeBtn:
          'border-orange-500/70 bg-orange-50 text-orange-950 shadow-xs dark:border-orange-400/70 dark:bg-orange-950/55 dark:text-orange-100',
        badge:
          'border-orange-500/45 bg-orange-500/15 text-orange-800 dark:text-orange-200',
        Icon: BatteryCharging,
      };
    case 'thermal-throttle':
      return {
        dot: 'bg-rose-500',
        activeBtn:
          'border-rose-500/70 bg-rose-50 text-rose-950 shadow-xs dark:border-rose-400/70 dark:bg-rose-950/55 dark:text-rose-100',
        badge: 'border-rose-500/45 bg-rose-500/15 text-rose-800 dark:text-rose-200',
        Icon: Flame,
      };
  }
}

function pinCategoryColor(category: PinGroupCategory, isDark: boolean): string {
  switch (category) {
    case 'high-speed-serdes':
      return isDark ? '#38bdf8' : '#0284c7';
    case 'clock-reset':
      return isDark ? '#a78bfa' : '#7c3aed';
    case 'power-control':
      return isDark ? '#fbbf24' : '#d97706';
    case 'oob-smbus':
      return isDark ? '#34d399' : '#059669';
    case 'presence-led':
      return isDark ? '#fb7185' : '#e11d48';
  }
}

function shortPinLabel(pg: EePinGroup): string {
  const first = pg.signalNames[0] ?? pg.name;
  // Strip trailing parenthetical qualifiers cleanly if needed rather than clipping mid-token
  const base = first.length > 21 ? first.replace(/\s*\([^)]*\)\s*$/, '').trim() : first;
  if (base.length <= 22) return base;
  const words = base.split(/\s+/);
  let out = '';
  for (const w of words) {
    const candidate = out ? `${out} ${w}` : w;
    if (candidate.length > 21) break;
    out = candidate;
  }
  return out || base.slice(0, 21);
}

function shortRailLabel(rail: EePowerRail): string {
  const idx = rail.name.indexOf('—');
  const raw = (idx >= 0 ? rail.name.slice(idx + 1) : rail.name)
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .trim();
  const words = raw.split(/\s+/);
  let out = '';
  for (const word of words) {
    const cleanWord = word.replace(/[,&/]+$/, '');
    if (!cleanWord) continue;
    const candidate = out ? `${out} ${cleanWord}` : cleanWord;
    if (candidate.length > 15) break;
    out = candidate;
  }
  return (out || words[0] || raw).replace(/[\s,&/-]+$/, '');
}

function compactVoltsLabel(nominalVolts: string): string {
  return nominalVolts
    .replace(/\s*\(Example\)/gi, '')
    .replace(/\s+DC\b/gi, '')
    .replace(/\s+V\b/g, 'V')
    .trim();
}

function formatEntityLabel(entityId: string): string {
  return entityId
    .split('-')
    .map((part) => {
      if (part === 'ocp' || part === 'plp' || part === 'pmic' || part === 'hw' || part === 'bmc' || part === 'mi') {
        return part.toUpperCase();
      }
      if (part === 'pcie') return 'PCIe';
      if (part === 'nvme') return 'NVMe';
      if (part === 'edsff') return 'EDSFF';
      if (part === 'phy') return 'PHY';
      if (part === 'ssd') return 'SSD';
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function computeStageEnergyWeights(stages: PlpFlushStage[]): number[] {
  if (stages.length === STAGE_ENERGY_SHARES.length) {
    return STAGE_ENERGY_SHARES;
  }
  const durations = stages.map((s) => Math.max(0.1, s.endMs - s.startMs));
  const total = durations.reduce((acc, d) => acc + d, 0) || 1;
  return durations.map((d) => d / total);
}

/**
 * Evaluates capacitor bank voltage V_cap(t) and cumulative energy drawn (mJ)
 * via exact energy conservation: E_drawn(t) = 0.5 * C * (V_nom^2 - V(t)^2).
 */
function evaluatePlpAtTime(
  tMs: number,
  profile: EeBoardPowerPlpWorkbench['plpProfile'],
  capFactor: number,
): {
  voltage: number;
  energyDrawnMj: number;
  energyRemainingMj: number;
  energyUsableTotalMj: number;
  hitUvlo: boolean;
  activeStageIndex: number;
} {
  const cEffMf = Math.max(1e-4, profile.capacitanceMfExample * capFactor);
  const vNomSq = profile.vNominal * profile.vNominal;
  const vMinSq = profile.vMin * profile.vMin;
  const energyUsableTotalMj = Math.max(0, 0.5 * cEffMf * (vNomSq - vMinSq));

  const stages = profile.flushStages;
  const weights = computeStageEnergyWeights(stages);
  const lastStageEnd =
    stages.length > 0 ? stages[stages.length - 1].endMs : profile.holdUpWindowMs;

  let energyDrawnMj = 0;
  let activeStageIndex = -1;

  for (let i = 0; i < stages.length; i += 1) {
    const st = stages[i];
    const stageEnergy = profile.energyBudgetMj * weights[i];
    const dur = Math.max(1e-4, st.endMs - st.startMs);

    if (tMs >= st.startMs && tMs <= st.endMs) {
      activeStageIndex = i;
    }

    if (tMs <= st.startMs) {
      continue;
    }
    if (tMs >= st.endMs) {
      energyDrawnMj += stageEnergy;
    } else {
      const frac = Math.min(1, Math.max(0, (tMs - st.startMs) / dur));
      energyDrawnMj += stageEnergy * frac;
    }
  }

  // Post-shutdown passive bleeder after the final stage finishes (strictly monotonically non-increasing)
  if (tMs > lastStageEnd) {
    const tailDur = Math.max(0.25, profile.holdUpWindowMs - lastStageEnd);
    const tailFrac = Math.min(1, (tMs - lastStageEnd) / tailDur);
    const vAfterFlushSq = Math.max(0, vNomSq - (2 * energyDrawnMj) / cEffMf);
    const hitUvlo = vAfterFlushSq < vMinSq;
    // Once UVLO/depletion occurs, capacitor cannot rebound — stays monotonically decaying toward 0V
    const targetEndSq = hitUvlo ? 0 : Math.min(vAfterFlushSq, vMinSq * 0.72);
    const vSq = Math.max(0, vAfterFlushSq - (vAfterFlushSq - targetEndSq) * tailFrac);
    const voltage = Math.sqrt(vSq);
    const energyRemainingMj = Math.max(0, 0.5 * cEffMf * Math.max(0, vSq - vMinSq));
    return {
      voltage,
      energyDrawnMj,
      energyRemainingMj,
      energyUsableTotalMj,
      hitUvlo,
      activeStageIndex: stages.length - 1,
    };
  }

  const rawVSq = vNomSq - (2 * energyDrawnMj) / cEffMf;
  const voltage = Math.sqrt(Math.max(0, rawVSq));
  const energyRemainingMj = Math.max(0, energyUsableTotalMj - energyDrawnMj);
  const hitUvlo = voltage < profile.vMin;

  return {
    voltage,
    energyDrawnMj,
    energyRemainingMj,
    energyUsableTotalMj,
    hitUvlo,
    activeStageIndex,
  };
}

export function EeBoardPowerPlpView({
  workbench,
  theme,
  stackProfile,
  onNavigateToEntity,
  onStartFlow,
}: WorkbenchViewProps<EeBoardPowerPlpWorkbench>) {
  const isDark = theme === 'dark';

  // Resolve custom-stack synced default operating state generically via workbench.stackSyncRules
  const matchedStackRule = useMemo(() => {
    if (!stackProfile || !workbench.stackSyncRules?.length) return null;
    const selectedByLayer = new Map(
      stackProfile.selectedOptions.map((item) => [item.layer.id, item.option.id]),
    );
    for (const rule of workbench.stackSyncRules) {
      if (selectedByLayer.get(rule.layerId) === rule.optionId) {
        return rule;
      }
    }
    return null;
  }, [stackProfile, workbench.stackSyncRules]);

  const plpBypassedInCustomStack = useMemo(() => {
    if (!stackProfile) return false;
    const plpRails = workbench.powerRails.filter((r) => r.domain === 'plp-holdup');
    if (plpRails.length === 0) return false;
    return plpRails.some((r) =>
      r.relatedEntityIds.some((eid) => stackProfile.bypassedEntityIds.has(eid)),
    );
  }, [stackProfile, workbench.powerRails]);

  const initialStateId = useMemo(() => {
    if (
      matchedStackRule &&
      workbench.operatingStates.some((st) => st.id === matchedStackRule.applyModeId)
    ) {
      return matchedStackRule.applyModeId;
    }
    return workbench.operatingStates[0]?.id ?? '';
  }, [matchedStackRule, workbench.operatingStates]);

  const [activeStateId, setActiveStateId] = useState<string>(initialStateId);
  const [selection, setSelection] = useState<SelectionTarget>({ kind: 'state' });
  const [capScenarioId, setCapScenarioId] = useState<string>(CAP_HEALTH_SCENARIOS[0].id);
  const [scrubMs, setScrubMs] = useState<number>(() =>
    Math.min(workbench.plpProfile.holdUpWindowMs, 8.5),
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Sync active operating state whenever Custom Stack rule changes
  useEffect(() => {
    if (initialStateId) {
      setActiveStateId(initialStateId);
    }
  }, [initialStateId]);

  const activeState: EeOperatingState = useMemo(
    () =>
      workbench.operatingStates.find((st) => st.id === activeStateId) ??
      workbench.operatingStates[0],
    [workbench.operatingStates, activeStateId],
  );

  const activeRailSet = useMemo(
    () => new Set(activeState?.activeRailIds ?? []),
    [activeState],
  );
  const activePinGroupSet = useMemo(
    () => new Set(activeState?.activePinGroupIds ?? []),
    [activeState],
  );

  const activeCapScenario = useMemo(
    () =>
      CAP_HEALTH_SCENARIOS.find((c) => c.id === capScenarioId) ?? CAP_HEALTH_SCENARIOS[0],
    [capScenarioId],
  );

  // Smooth RAF playback for the PLP discharge curve scrubber
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    const maxMs = workbench.plpProfile.holdUpWindowMs;

    const tick = (now: number) => {
      const dtSec = Math.min(0.08, (now - lastTs) / 1000);
      lastTs = now;
      // Play full 18ms curve over ~4.5 seconds of wall time for clear inspection
      const rateMsPerSec = maxMs / 4.5;
      setScrubMs((prev) => {
        const next = prev + dtSec * rateMsPerSec;
        if (next >= maxMs) {
          setIsPlaying(false);
          return maxMs;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, workbench.plpProfile.holdUpWindowMs]);

  const handleSelectState = (state: EeOperatingState) => {
    setActiveStateId(state.id);
    setSelection({ kind: 'state' });
    if (state.kind === 'plp-emergency') {
      setScrubMs(0);
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  };

  // Partition rails generically by semantic domain
  const mainRail = useMemo(
    () => workbench.powerRails.find((r) => r.domain === 'main-inband') ?? null,
    [workbench.powerRails],
  );
  const auxRail = useMemo(
    () => workbench.powerRails.find((r) => r.domain === 'aux-oob') ?? null,
    [workbench.powerRails],
  );
  const plpRail = useMemo(
    () => workbench.powerRails.find((r) => r.domain === 'plp-holdup') ?? null,
    [workbench.powerRails],
  );
  const pmicRails = useMemo(
    () => workbench.powerRails.filter((r) => r.domain === 'internal-pmic'),
    [workbench.powerRails],
  );

  const selectedRail = useMemo(
    () =>
      selection.kind === 'rail'
        ? workbench.powerRails.find((r) => r.id === selection.id) ?? null
        : null,
    [selection, workbench.powerRails],
  );

  const selectedPinGroup = useMemo(
    () =>
      selection.kind === 'pinGroup'
        ? workbench.pinGroups.find((p) => p.id === selection.id) ?? null
        : null,
    [selection, workbench.pinGroups],
  );

  // Live PLP evaluation at scrubMs
  const plpSnapshot = useMemo(
    () => evaluatePlpAtTime(scrubMs, workbench.plpProfile, activeCapScenario.factor),
    [scrubMs, workbench.plpProfile, activeCapScenario.factor],
  );

  // Compute complete discharge curve points and UVLO crossing time
  const plpCurveData = useMemo(() => {
    const profile = workbench.plpProfile;
    const steps = 90;
    const points: Array<{ t: number; v: number; hitUvlo: boolean }> = [];
    let uvloCrossMs: number | null = null;

    const lastStageEnd =
      profile.flushStages.length > 0
        ? profile.flushStages[profile.flushStages.length - 1].endMs
        : profile.holdUpWindowMs;

    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * profile.holdUpWindowMs;
      const res = evaluatePlpAtTime(t, profile, activeCapScenario.factor);
      points.push({ t, v: res.voltage, hitUvlo: res.hitUvlo });
      if (uvloCrossMs === null && t <= lastStageEnd && res.voltage < profile.vMin) {
        uvloCrossMs = t;
      }
    }

    const endFlushEval = evaluatePlpAtTime(
      lastStageEnd,
      profile,
      activeCapScenario.factor,
    );

    return {
      points,
      uvloCrossMs,
      lastStageEnd,
      passesFlush: !endFlushEval.hitUvlo && endFlushEval.voltage >= profile.vMin,
      endFlushVoltage: endFlushEval.voltage,
      endFlushReserveMj: endFlushEval.energyRemainingMj,
      energyUsableTotalMj: endFlushEval.energyUsableTotalMj,
    };
  }, [workbench.plpProfile, activeCapScenario.factor]);

  // Derived visual flags for the 2.5D EDSFF schematic
  const isMain12vLive = Boolean(mainRail && activeRailSet.has(mainRail.id));
  const isAux3v3Live = Boolean(auxRail && activeRailSet.has(auxRail.id));
  const isPlpLive = Boolean(plpRail && activeRailSet.has(plpRail.id));
  const isPlpDischarging = activeState.kind === 'plp-emergency';
  const isPwrdis = activeState.kind === 'reset-assert';
  const isStandbyOob = activeState.kind === 'standby-oob';
  const isThermal = activeState.kind === 'thermal-throttle';
  const areInternalBucksLive = pmicRails.some((r) => activeRailSet.has(r.id));

  // Dynamic capacitor bank visual fill % (drains live with scrubber in PLP emergency state)
  const capVisualChargePct = useMemo(() => {
    if (isPlpDischarging) {
      const pct =
        plpSnapshot.energyUsableTotalMj > 0
          ? (plpSnapshot.energyRemainingMj / plpSnapshot.energyUsableTotalMj) * 100
          : 0;
      return Math.max(0, Math.min(100, pct));
    }
    if (isPlpLive) return 100;
    return 0;
  }, [isPlpDischarging, isPlpLive, plpSnapshot]);

  // SVG plot geometry for the PLP curve
  const plot = {
    width: 492,
    height: 258,
    padLeft: 46,
    padRight: 18,
    padTop: 22,
    padBottom: 34,
  };
  const plotW = plot.width - plot.padLeft - plot.padRight;
  const plotH = plot.height - plot.padTop - plot.padBottom;
  const vAxisMax = Math.ceil((workbench.plpProfile.vNominal + 4) / 5) * 5;
  const tAxisMax = Math.max(1, workbench.plpProfile.holdUpWindowMs);

  const xOfT = (t: number) =>
    plot.padLeft + (Math.min(tAxisMax, Math.max(0, t)) / tAxisMax) * plotW;
  const yOfV = (v: number) =>
    plot.padTop + (1 - Math.min(vAxisMax, Math.max(0, v)) / vAxisMax) * plotH;

  const curveLinePath = useMemo(() => {
    if (plpCurveData.points.length === 0) return '';
    return plpCurveData.points
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${xOfT(pt.t).toFixed(1)} ${yOfV(pt.v).toFixed(1)}`,
      )
      .join(' ');
  }, [plpCurveData.points, vAxisMax, tAxisMax]);

  const curveAreaPath = useMemo(() => {
    if (plpCurveData.points.length === 0) return '';
    const first = plpCurveData.points[0];
    const last = plpCurveData.points[plpCurveData.points.length - 1];
    const baseY = yOfV(0).toFixed(1);
    return `${curveLinePath} L ${xOfT(last.t).toFixed(1)} ${baseY} L ${xOfT(first.t).toFixed(1)} ${baseY} Z`;
  }, [curveLinePath, plpCurveData.points, vAxisMax, tAxisMax]);

  const activeMeta = stateAccentMeta(activeState.kind);
  const ActiveStateIcon = activeMeta.Icon;

  // Color tokens for crisp Light Studio & Blueprint Dark SVG rendering
  const svgColors = {
    bg: isDark ? '#080e1c' : '#f8fafc',
    gridDot: isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.09)',
    pcbFill: isDark ? '#0e1b2d' : '#f0fdf4',
    pcbEdge: isDark ? '#1e3a5f' : '#0f766e',
    pcbSide: isDark ? '#091220' : '#ccfbf1',
    cardFill: isDark ? '#111c32' : '#ffffff',
    cardDimFill: isDark ? '#0b1222' : '#f1f5f9',
    border: isDark ? '#263854' : '#cbd5e1',
    ink: isDark ? '#f1f5f9' : '#0f172a',
    muted: isDark ? '#94a3b8' : '#475569',
    traceDead: isDark ? '#283548' : '#cbd5e1',
    mainLive: isDark ? '#fbbf24' : '#d97706',
    auxLive: isDark ? '#34d399' : '#059669',
    plpDischarge: isDark ? '#fb923c' : '#ea580c',
    faultRed: isDark ? '#fb7185' : '#e11d48',
    serdesLive: isDark ? '#38bdf8' : '#0284c7',
    goldPad: isDark ? '#eab308' : '#ca8a04',
    goldPadDim: isDark ? '#475569' : '#94a3b8',
  };

  return (
    <div
      data-workbench-view="ee-board-power-plp"
      data-active-board-state={activeState.id}
      className="space-y-4"
    >
      {/* Optional Custom Stack Bypass Notice (driven dynamically via stackProfile, zero hardcoded IDs) */}
      {plpBypassedInCustomStack && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/45 bg-amber-50/90 px-3.5 py-2 text-xs text-amber-950 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Active Custom Stack Comparison:</strong> Your selected SSD media tier
              omits hardware PLP hold-up capacitors. Switch between all 5 EDSFF board states below
              to compare enterprise PLP &amp; 3.3Vaux OOB hardware against non-PLP designs.
            </span>
          </div>
        </div>
      )}

      {/* TOP BAR: Interactive 5-State Board Power & Fault Switcher */}
      <section className="rounded-2xl border border-slate-200/90 bg-white/95 p-3 shadow-xs dark:border-slate-800 dark:bg-[#0B1120]/95 sm:p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              <Power className="h-3.5 w-3.5" />
              <span>Board Power &amp; Fault State Switcher</span>
            </span>
            <span className="hidden text-xs text-slate-400 sm:inline">·</span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {workbench.formFactorTitle}
            </span>
          </div>
          <ProvenanceBadge provenance={activeState.provenance} compact />
        </div>

        {/* 5-State 1-Click Switcher Buttons */}
        <div
          role="tablist"
          aria-label="EDSFF board operating states"
          className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5"
        >
          {workbench.operatingStates.map((st, idx) => {
            const isSelected = st.id === activeState.id;
            const meta = stateAccentMeta(st.kind);
            const Icon = meta.Icon;
            return (
              <button
                key={st.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-ee-state-btn={st.id}
                onClick={() => handleSelectState(st)}
                className={`group flex cursor-pointer flex-col items-start gap-1 rounded-xl border px-3 py-2 text-left transition-all ${
                  isSelected
                    ? meta.activeBtn
                    : 'border-slate-200/90 bg-slate-50/75 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-900/65 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800/80'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider opacity-75">
                    <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                    <span>State {idx + 1}</span>
                  </span>
                  <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                </div>
                <div className="text-xs font-bold leading-snug">{st.label}</div>
                <span
                  className={`mt-0.5 inline-flex max-w-full truncate rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide ${
                    isSelected
                      ? meta.badge
                      : 'border-slate-200/90 bg-white/75 text-slate-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-400'
                  }`}
                >
                  {st.badge}
                </span>
              </button>
            );
          })}
        </div>

        {/* Live Telemetry Summary Strip for Active State */}
        <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-900/65 md:grid-cols-3">
          <div className="flex items-start gap-2">
            <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0">
              <div className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Power Envelope
              </div>
              <div className="font-mono text-[11.5px] font-semibold text-slate-900 dark:text-slate-100">
                {activeState.powerDrawLabel}
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
            <div className="min-w-0">
              <div className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Host PCIe &amp; Main Domain
              </div>
              <div className="font-mono text-[11.5px] font-semibold text-slate-900 dark:text-slate-100">
                {activeState.hostLinkState}
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Radio className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="min-w-0">
              <div className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                OOB BMC / 3.3Vaux Domain
              </div>
              <div className="font-mono text-[11.5px] font-semibold text-slate-900 dark:text-slate-100">
                {activeState.oobLinkState}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MAIN 2-COLUMN WORKSPACE: Left 2.5D EDSFF Schematic + Inspector | Right PLP Discharge Curve */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* LEFT / CENTER (7 cols): 2.5D Physical EDSFF Card, Edge-Finger Pin Groups & Power-Tree SVG */}
        <div className="space-y-4 xl:col-span-7">
          <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-xs dark:border-slate-800 dark:bg-[#0B1120]/95">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-2.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  2.5D EDSFF Card, Edge-Finger Signal Groups &amp; Power Tree
                </h2>
              </div>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                Click any edge pin group or power rail to inspect EE specs
              </span>
            </div>

            {/* 2.5D Interactive Schematic SVG */}
            <div className="p-2.5 sm:p-3">
              <svg
                viewBox="0 0 806 468"
                role="img"
                aria-label={`2.5D EDSFF board power tree schematic in state: ${activeState.label}`}
                data-ee-pcb-svg="true"
                className="h-auto w-full select-none rounded-xl border border-slate-200/80 dark:border-slate-800"
                style={{ backgroundColor: svgColors.bg }}
              >
                <defs>
                  <pattern
                    id="ee-blueprint-dots"
                    width="18"
                    height="18"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle cx="2" cy="2" r="1" fill={svgColors.gridDot} />
                  </pattern>
                  <linearGradient id="ee-gold-finger" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#b45309" />
                    <stop offset="50%" stopColor="#facc15" />
                    <stop offset="100%" stopColor="#ca8a04" />
                  </linearGradient>
                  <linearGradient id="ee-cap-charge" x1="0" y1="1" x2="0" y2="0">
                    <stop offset="0%" stopColor="#ea580c" />
                    <stop offset="60%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#fde047" />
                  </linearGradient>
                  <filter id="ee-glow-amber" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Blueprint grid backdrop */}
                <rect width="806" height="468" fill="url(#ee-blueprint-dots)" />

                {/* Top Technical Headers inside SVG — >=36px clean horizontal separation */}
                <text
                  x="14"
                  y="19"
                  fill={svgColors.muted}
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                  fontWeight="700"
                  letterSpacing="0.04em"
                >
                  EDGE BAY (SFF-TA-1009)
                </text>
                <text
                  x="186"
                  y="19"
                  fill={svgColors.muted}
                  fontSize="9.2"
                  fontFamily="var(--font-mono)"
                  fontWeight="700"
                  letterSpacing="0.05em"
                >
                  2.5D EDSFF E3.S / E1.S PCB POWER TREE &amp; ISOLATED 3.3Vaux OOB ISLAND
                </text>

                {/* 2.5D Extruded PCB Card Substrate Thickness */}
                <path
                  d="M 164 440 L 786 440 L 794 448 L 172 448 Z"
                  fill={svgColors.pcbEdge}
                  opacity={isDark ? 0.55 : 0.35}
                />
                <path
                  d="M 786 30 L 794 38 L 794 448 L 786 440 Z"
                  fill={svgColors.pcbEdge}
                  opacity={isDark ? 0.72 : 0.5}
                />

                {/* Main PCB Board Body */}
                <rect
                  x="164"
                  y="30"
                  width="622"
                  height="410"
                  rx="10"
                  fill={svgColors.pcbFill}
                  stroke={svgColors.pcbEdge}
                  strokeWidth="1.6"
                />

                {/* Front Bezel Strip on Right Edge (Green ACT + Amber FAULT LEDs with clean padding) */}
                <rect
                  x="768"
                  y="38"
                  width="12"
                  height="394"
                  rx="4"
                  fill={isDark ? '#1e293b' : '#e2e8f0'}
                  stroke={svgColors.border}
                  strokeWidth="1"
                />
                {/* Green Activity LED (FFE1S-4: blinks on I/O, solid idle, off if no 12V) */}
                <circle
                  cx="774"
                  cy="176"
                  r="4.2"
                  fill={
                    isMain12vLive && !isPwrdis
                      ? '#10b981'
                      : isDark
                        ? '#334155'
                        : '#94a3b8'
                  }
                  className={isMain12vLive && !isPwrdis ? 'iso-mutation-ring' : undefined}
                />
                <text
                  x="762"
                  y="179"
                  textAnchor="end"
                  fill={svgColors.muted}
                  fontSize="8"
                  fontFamily="var(--font-mono)"
                  fontWeight="700"
                >
                  ACT
                </text>
                {/* Amber Fault LED (FFE1S-7: independent of 12V, 3.3Vaux & PWRDIS!) */}
                <circle
                  cx="774"
                  cy="202"
                  r="4.2"
                  fill={
                    isPlpDischarging || isThermal
                      ? '#f59e0b'
                      : isDark
                        ? '#475569'
                        : '#cbd5e1'
                  }
                  filter={isPlpDischarging || isThermal ? 'url(#ee-glow-amber)' : undefined}
                />
                <text
                  x="762"
                  y="205"
                  textAnchor="end"
                  fill={svgColors.muted}
                  fontSize="8"
                  fontFamily="var(--font-mono)"
                  fontWeight="700"
                >
                  FLT
                </text>

                {/* ========================================================== */}
                {/* LEFT EDGE: GOLD EDGE-FINGER PIN GROUPS (dynamic from data) */}
                {/* ========================================================== */}
                {workbench.pinGroups.map((pg, idx) => {
                  const total = workbench.pinGroups.length;
                  const topStart = 40;
                  const slotH = Math.min(60, Math.floor(392 / Math.max(1, total)));
                  const y = topStart + idx * slotH;
                  const h = slotH - 8;
                  const isActive = activePinGroupSet.has(pg.id);
                  const isSelected =
                    selection.kind === 'pinGroup' && selection.id === pg.id;
                  const catColor = pinCategoryColor(pg.category, isDark);

                  return (
                    <g
                      key={pg.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Inspect pin group: ${pg.name}`}
                      onClick={() => setSelection({ kind: 'pinGroup', id: pg.id })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelection({ kind: 'pinGroup', id: pg.id });
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      {/* Pin group pill box on host backplane side */}
                      <rect
                        x="12"
                        y={y}
                        width="136"
                        height={h}
                        rx="6"
                        fill={
                          isSelected
                            ? isDark
                              ? '#1e293b'
                              : '#eff6ff'
                            : isActive
                              ? svgColors.cardFill
                              : svgColors.cardDimFill
                        }
                        stroke={
                          isSelected
                            ? '#3b82f6'
                            : isActive
                              ? catColor
                              : svgColors.border
                        }
                        strokeWidth={isSelected ? 2 : isActive ? 1.4 : 1}
                        opacity={isActive || isSelected ? 1 : 0.55}
                      />
                      {/* Status indicator dot */}
                      <circle
                        cx="22"
                        cy={y + 13}
                        r="3.2"
                        fill={isActive ? catColor : svgColors.traceDead}
                      />
                      <text
                        x="30"
                        y={y + 16}
                        fill={isActive ? svgColors.ink : svgColors.muted}
                        fontSize="8.8"
                        fontFamily="var(--font-mono)"
                        fontWeight="700"
                      >
                        {shortPinLabel(pg)}
                      </text>
                      <text
                        x="20"
                        y={y + h - 10}
                        fill={svgColors.muted}
                        fontSize="7.6"
                        fontFamily="var(--font-sans)"
                      >
                        {pg.signalNames.length > 1
                          ? `${pg.signalNames.length} signals · ${pg.category.replace('-', ' ')}`
                          : pg.category}
                      </text>

                      {/* Gold Edge-Finger Connector Teeth mating into PCB at x=148..172 */}
                      {[0, 1, 2].map((finger) => {
                        const fy = y + 8 + finger * Math.max(7, Math.floor((h - 16) / 2.5));
                        return (
                          <rect
                            key={finger}
                            x="148"
                            y={fy}
                            width="22"
                            height="4.5"
                            rx="1.5"
                            fill={
                              isActive ? 'url(#ee-gold-finger)' : svgColors.goldPadDim
                            }
                            opacity={isActive ? 1 : 0.4}
                          />
                        );
                      })}
                    </g>
                  );
                })}

                {/* ========================================================== */}
                {/* UPPER MAIN 12V POWER DOMAIN & SILICON TOPOLOGY             */}
                {/* ========================================================== */}
                <g opacity={isStandbyOob ? 0.34 : 1}>
                  {/* Main domain subtle boundary box */}
                  <rect
                    x="176"
                    y="38"
                    width="558"
                    height="294"
                    rx="8"
                    fill="none"
                    stroke={
                      isPlpDischarging
                        ? svgColors.plpDischarge
                        : isThermal
                          ? svgColors.faultRed
                          : svgColors.border
                    }
                    strokeWidth="1"
                    strokeDasharray="4 4"
                    opacity="0.7"
                  />
                  <text
                    x="196"
                    y="52"
                    fill={
                      isPlpDischarging
                        ? svgColors.plpDischarge
                        : isThermal
                          ? svgColors.faultRed
                          : svgColors.muted
                    }
                    fontSize="8.5"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                  >
                    {isPlpDischarging
                      ? '12V MAIN DOMAIN — BACKPLANE CUT · PLP HOLD-UP ACTIVE'
                      : isThermal
                        ? '12V MAIN DOMAIN — THERMAL THROTTLE / PWRBRK# ACTIVE'
                        : isPwrdis
                          ? '12V MAIN DOMAIN — HELD OFF BY PWRDIS'
                          : '12V MAIN POWER & PCIe 6.0 / SILICON DOMAIN'}
                  </text>

                  {/* Trace: Edge 12V (pin group idx 2 -> y=186) -> eFuse */}
                  <path
                    d="M 170 186 L 188 186 L 188 94 L 200 94"
                    fill="none"
                    stroke={
                      isPlpDischarging
                        ? svgColors.faultRed
                        : isMain12vLive
                          ? svgColors.mainLive
                          : svgColors.traceDead
                    }
                    strokeWidth={isMain12vLive || isPlpDischarging ? 3 : 2}
                    strokeDasharray={isMain12vLive ? '8 5' : undefined}
                    className={isMain12vLive ? 'iso-packet-pulse' : undefined}
                  />

                  {/* Trace: PWRDIS / PWRBRK# sideband (pin group idx 3 -> y=246) -> eFuse & PMIC */}
                  <path
                    d="M 170 246 L 194 246 M 183 246 L 183 128 L 214 128"
                    fill="none"
                    stroke={
                      isPwrdis
                        ? isDark
                          ? '#c4b5fd'
                          : '#7c3aed'
                        : isThermal
                          ? svgColors.faultRed
                          : activePinGroupSet.has(workbench.pinGroups[3]?.id ?? '')
                            ? svgColors.mainLive
                            : svgColors.traceDead
                    }
                    strokeWidth={isPwrdis || isThermal ? 2.4 : 1.3}
                    strokeDasharray={isPwrdis || isThermal ? '6 4' : '3 3'}
                    className={isPwrdis || isThermal ? 'iso-packet-pulse' : undefined}
                  />

                  {/* Trace: eFuse -> Boost/PLP Capacitor Bank */}
                  <path
                    d="M 320 94 L 354 94"
                    fill="none"
                    stroke={
                      isPlpDischarging
                        ? svgColors.faultRed
                        : isMain12vLive && !isPwrdis
                          ? svgColors.mainLive
                          : svgColors.traceDead
                    }
                    strokeWidth={isMain12vLive && !isPwrdis ? 2.8 : 2}
                    strokeDasharray={isMain12vLive && !isPwrdis ? '7 5' : undefined}
                    className={
                      isMain12vLive && !isPwrdis ? 'iso-packet-pulse' : undefined
                    }
                  />

                  {/* Trace: eFuse -> PMIC Input (normal) */}
                  <path
                    d="M 260 128 L 260 172"
                    fill="none"
                    stroke={
                      isMain12vLive && !isPwrdis
                        ? svgColors.mainLive
                        : svgColors.traceDead
                    }
                    strokeWidth={isMain12vLive && !isPwrdis ? 3 : 2}
                    strokeDasharray={isMain12vLive && !isPwrdis ? '7 5' : undefined}
                    className={
                      isMain12vLive && !isPwrdis ? 'iso-packet-pulse' : undefined
                    }
                  />

                  {/* Trace: PCIe 6.0 SerDes (pin group idx 0 -> y=66) routed cleanly through open mid-channel y=140 */}
                  <path
                    d="M 170 66 L 179 66 L 179 140 L 500 140 L 500 172"
                    fill="none"
                    stroke={
                      activePinGroupSet.has(workbench.pinGroups[0]?.id ?? '')
                        ? svgColors.serdesLive
                        : svgColors.traceDead
                    }
                    strokeWidth={
                      activePinGroupSet.has(workbench.pinGroups[0]?.id ?? '') ? 2.3 : 1.4
                    }
                    strokeDasharray={
                      activePinGroupSet.has(workbench.pinGroups[0]?.id ?? '')
                        ? '8 5'
                        : undefined
                    }
                    className={
                      activePinGroupSet.has(workbench.pinGroups[0]?.id ?? '')
                        ? 'iso-packet-pulse'
                        : undefined
                    }
                  />

                  {/* Trace: REFCLK / PERST# / CLKREQ# (pin group idx 1 -> y=126) -> Controller ASIC */}
                  <path
                    d="M 170 126 L 184 126 L 184 156 L 468 156 L 468 172"
                    fill="none"
                    stroke={
                      activePinGroupSet.has(workbench.pinGroups[1]?.id ?? '')
                        ? isDark
                          ? '#a78bfa'
                          : '#7c3aed'
                        : svgColors.traceDead
                    }
                    strokeWidth={
                      activePinGroupSet.has(workbench.pinGroups[1]?.id ?? '') ? 1.9 : 1.2
                    }
                    strokeDasharray={
                      activePinGroupSet.has(workbench.pinGroups[1]?.id ?? '')
                        ? '5 4'
                        : undefined
                    }
                    className={
                      activePinGroupSet.has(workbench.pinGroups[1]?.id ?? '')
                        ? 'iso-packet-pulse'
                        : undefined
                    }
                  />

                  {/* Trace: PLP Capacitor Bank -> PMIC Reverse Hold-Up Discharge Bus */}
                  <path
                    d="M 438 132 L 438 148 L 302 148 L 302 172"
                    fill="none"
                    stroke={
                      isPlpDischarging
                        ? svgColors.plpDischarge
                        : isPlpLive
                          ? svgColors.mainLive
                          : svgColors.traceDead
                    }
                    strokeWidth={isPlpDischarging ? 3.5 : 1.5}
                    strokeDasharray={isPlpDischarging ? '9 5' : '4 4'}
                    className={isPlpDischarging ? 'iso-packet-pulse' : undefined}
                    filter={isPlpDischarging ? 'url(#ee-glow-amber)' : undefined}
                  />
                  {isPlpDischarging && (
                    <g>
                      <rect
                        x="323"
                        y="136"
                        width="94"
                        height="13"
                        rx="3"
                        fill={svgColors.pcbFill}
                        stroke={svgColors.plpDischarge}
                        strokeWidth="0.7"
                      />
                      <text
                        x="370"
                        y="145"
                        textAnchor="middle"
                        fill={svgColors.plpDischarge}
                        fontSize="7.6"
                        fontFamily="var(--font-mono)"
                        fontWeight="700"
                      >
                        HOLD-UP ({plpSnapshot.voltage.toFixed(1)}V)
                      </text>
                    </g>
                  )}

                  {/* BLOCK 1: Hot-Swap eFuse & 12V Input UVLO (Clickable -> mainRail) */}
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label="Inspect 12V main rail and eFuse"
                    onClick={() =>
                      mainRail && setSelection({ kind: 'rail', id: mainRail.id })
                    }
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && mainRail) {
                        e.preventDefault();
                        setSelection({ kind: 'rail', id: mainRail.id });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x="200"
                      y="64"
                      width="120"
                      height="64"
                      rx="8"
                      fill={svgColors.cardFill}
                      stroke={
                        selection.kind === 'rail' && selection.id === mainRail?.id
                          ? '#3b82f6'
                          : isPlpDischarging
                            ? svgColors.faultRed
                            : isMain12vLive
                              ? svgColors.mainLive
                              : svgColors.border
                      }
                      strokeWidth={
                        selection.kind === 'rail' && selection.id === mainRail?.id
                          ? 2.2
                          : 1.5
                      }
                    />
                    <text
                      x="210"
                      y="82"
                      fill={svgColors.ink}
                      fontSize="9.5"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      12V eFuse / UVLO
                    </text>
                    <text
                      x="210"
                      y="96"
                      fill={svgColors.muted}
                      fontSize="8.2"
                      fontFamily="var(--font-sans)"
                    >
                      Inrush &amp; Rev-Block FET
                    </text>
                    <rect
                      x="210"
                      y="104"
                      width="100"
                      height="16"
                      rx="4"
                      fill={
                        isPlpDischarging
                          ? isDark
                            ? 'rgba(225,29,72,0.25)'
                            : '#ffe4e6'
                          : isPwrdis
                            ? isDark
                              ? 'rgba(139,92,246,0.25)'
                              : '#f3e8ff'
                            : isMain12vLive
                              ? isDark
                                ? 'rgba(16,185,129,0.22)'
                                : '#dcfce7'
                              : isDark
                                ? '#1e293b'
                                : '#f1f5f9'
                      }
                    />
                    <text
                      x="260"
                      y="115"
                      textAnchor="middle"
                      fill={
                        isPlpDischarging
                          ? svgColors.faultRed
                          : isPwrdis
                            ? isDark
                              ? '#c4b5fd'
                              : '#6d28d9'
                            : isMain12vLive
                              ? svgColors.auxLive
                              : svgColors.muted
                      }
                      fontSize="8"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      {isPlpDischarging
                        ? '12V CUT · ISOLATED'
                        : isPwrdis
                          ? 'PWRDIS OPEN'
                          : isMain12vLive
                            ? '12.0V CLOSED'
                            : '12V OFF'}
                    </text>
                  </g>

                  {/* BLOCK 2: Boost + 2.5D Polymer Tantalum PLP Capacitor Bank (Clickable -> plpRail) */}
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label="Inspect PLP hold-up capacitor array"
                    onClick={() =>
                      plpRail && setSelection({ kind: 'rail', id: plpRail.id })
                    }
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && plpRail) {
                        e.preventDefault();
                        setSelection({ kind: 'rail', id: plpRail.id });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x="354"
                      y="58"
                      width="176"
                      height="74"
                      rx="8"
                      fill={svgColors.cardFill}
                      stroke={
                        selection.kind === 'rail' && selection.id === plpRail?.id
                          ? '#3b82f6'
                          : isPlpDischarging
                            ? svgColors.plpDischarge
                            : isPlpLive
                              ? svgColors.mainLive
                              : svgColors.border
                      }
                      strokeWidth={
                        isPlpDischarging ||
                        (selection.kind === 'rail' && selection.id === plpRail?.id)
                          ? 2.2
                          : 1.5
                      }
                    />
                    <text
                      x="364"
                      y="73"
                      fill={svgColors.ink}
                      fontSize="9.2"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      PLP Tantalum Bank (Ex.)
                    </text>
                    <text
                      x="522"
                      y="73"
                      textAnchor="end"
                      fill={
                        isPlpDischarging
                          ? svgColors.plpDischarge
                          : isPlpLive
                            ? svgColors.mainLive
                            : svgColors.muted
                      }
                      fontSize="8.5"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      {isPlpDischarging
                        ? `${plpSnapshot.voltage.toFixed(1)}V`
                        : isPlpLive
                          ? `${workbench.plpProfile.vNominal.toFixed(0)}V ARMED`
                          : '0V'}
                    </text>

                    {/* 5 stylized 2.5D SMD Tantalum Capacitor Cans */}
                    {[0, 1, 2, 3, 4].map((capIdx) => {
                      const cx = 366 + capIdx * 31;
                      const cy = 81;
                      const capW = 24;
                      const capH = 34;
                      const fillH = Math.round(((capH - 6) * capVisualChargePct) / 100);
                      return (
                        <g key={capIdx}>
                          {/* 2.5D top bevel */}
                          <path
                            d={`M ${cx} ${cy} L ${cx + 4} ${cy - 3} L ${cx + capW + 4} ${cy - 3} L ${cx + capW} ${cy} Z`}
                            fill={isDark ? '#334155' : '#cbd5e1'}
                          />
                          {/* Cap body */}
                          <rect
                            x={cx}
                            y={cy}
                            width={capW}
                            height={capH}
                            rx="3"
                            fill={isDark ? '#1e293b' : '#f1f5f9'}
                            stroke={
                              isPlpDischarging
                                ? svgColors.plpDischarge
                                : isPlpLive
                                  ? svgColors.mainLive
                                  : svgColors.border
                            }
                            strokeWidth="1.1"
                          />
                          {/* Polarity stripe */}
                          <rect
                            x={cx + 2}
                            y={cy + 2}
                            width={capW - 4}
                            height="3"
                            rx="1"
                            fill={isPlpLive ? '#f59e0b' : svgColors.traceDead}
                          />
                          {/* Dynamic energy charge fill */}
                          {fillH > 0 && (
                            <rect
                              x={cx + 3}
                              y={cy + capH - 2 - fillH}
                              width={capW - 6}
                              height={fillH}
                              rx="1.5"
                              fill="url(#ee-cap-charge)"
                              opacity={isPlpDischarging ? 0.95 : 0.78}
                            />
                          )}
                        </g>
                      );
                    })}
                    <text
                      x="442"
                      y="126"
                      textAnchor="middle"
                      fill={svgColors.muted}
                      fontSize="7.6"
                      fontFamily="var(--font-mono)"
                    >
                      {isPlpDischarging
                        ? `Draining: ${plpSnapshot.energyRemainingMj.toFixed(1)} mJ left`
                        : 'FID C6h 15-min true-margin check (PLP-6)'}
                    </text>
                  </g>

                  {/* BLOCK 3: Multi-Phase PMIC Buck Regulators + Clean Non-Overlapping Buck Traces */}
                  <rect
                    x="194"
                    y="172"
                    width="154"
                    height="144"
                    rx="8"
                    fill={svgColors.cardFill}
                    stroke={
                      isPlpDischarging
                        ? svgColors.plpDischarge
                        : areInternalBucksLive
                          ? svgColors.mainLive
                          : svgColors.border
                    }
                    strokeWidth={areInternalBucksLive ? 1.6 : 1.1}
                  />
                  <text
                    x="204"
                    y="188"
                    fill={svgColors.ink}
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                  >
                    PMIC Buck Regulators
                  </text>
                  <text
                    x="204"
                    y="200"
                    fill={svgColors.muted}
                    fontSize="7.6"
                    fontFamily="var(--font-mono)"
                  >
                    {isPlpDischarging
                      ? 'SRC: PLP HOLD-UP BANK'
                      : areInternalBucksLive
                        ? 'SRC: 12V MAIN (EXAMPLE RAILS)'
                        : 'REGULATORS DISABLED'}
                  </text>

                  {/* Dynamic Internal PMIC Buck Sub-Rails & Clean Non-Crossing Traces */}
                  {pmicRails.slice(0, 4).map((rail, rIdx) => {
                    const ry = 208 + rIdx * 25;
                    const live = activeRailSet.has(rail.id);
                    const sel = selection.kind === 'rail' && selection.id === rail.id;
                    const railPalette = ['#38bdf8', '#a78bfa', '#10b981', '#f59e0b'];
                    const traceCol = isPlpDischarging
                      ? svgColors.plpDischarge
                      : live
                        ? railPalette[rIdx % railPalette.length]
                        : svgColors.traceDead;

                    // Route each buck trace cleanly AROUND silicon blocks (zero crossing behind ASIC!)
                    const tracePaths = [
                      // Buck 1 (VDD_CORE) -> direct into left of Controller ASIC
                      `M 348 ${ry + 10} L 416 ${ry + 10}`,
                      // Buck 2 (LPDDR5 DRAM) -> up & over ASIC into top of DRAM
                      `M 348 ${ry + 10} L 376 ${ry + 10} L 376 163 L 651 163 L 651 172`,
                      // Buck 3 (3D NAND VCC) -> down & under ASIC into bottom of 3D NAND
                      `M 348 ${ry + 10} L 386 ${ry + 10} L 386 325 L 651 325 L 651 316`,
                      // Buck 4 (1.8V Aux/PLL) -> direct into lower-left of Controller ASIC
                      `M 348 ${ry + 10} L 416 ${ry + 10}`,
                    ];

                    return (
                      <g key={rail.id}>
                        {/* Animated Power Trace */}
                        <path
                          d={tracePaths[rIdx % tracePaths.length]}
                          fill="none"
                          stroke={traceCol}
                          strokeWidth={sel ? 3 : live ? 2.1 : 1.3}
                          strokeDasharray={live ? '6 4' : undefined}
                          className={live ? 'iso-packet-pulse' : undefined}
                        />
                        {/* Clickable Buck Pill inside PMIC */}
                        <g
                          role="button"
                          tabIndex={0}
                          aria-label={`Inspect power rail: ${rail.name}`}
                          onClick={() => setSelection({ kind: 'rail', id: rail.id })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelection({ kind: 'rail', id: rail.id });
                            }
                          }}
                          className="cursor-pointer"
                        >
                          <rect
                            x="202"
                            y={ry}
                            width="138"
                            height="20"
                            rx="4.5"
                            fill={
                              sel
                                ? isDark
                                  ? '#1e3a5f'
                                  : '#dbeafe'
                                : isDark
                                  ? '#0f172a'
                                  : '#f8fafc'
                            }
                            stroke={sel ? '#3b82f6' : traceCol}
                            strokeWidth={sel ? 1.8 : 1}
                          />
                          <circle
                            cx="211"
                            cy={ry + 10}
                            r="2.8"
                            fill={live ? traceCol : svgColors.traceDead}
                          />
                          <text
                            x="219"
                            y={ry + 13}
                            fill={live ? svgColors.ink : svgColors.muted}
                            fontSize="8.2"
                            fontFamily="var(--font-mono)"
                            fontWeight="700"
                          >
                            {compactVoltsLabel(rail.nominalVolts)}
                          </text>
                          <text
                            x="336"
                            y={ry + 13}
                            textAnchor="end"
                            fill={svgColors.muted}
                            fontSize="7.5"
                            fontFamily="var(--font-sans)"
                          >
                            {shortRailLabel(rail)}
                          </text>
                        </g>
                      </g>
                    );
                  })}

                  {/* SILICON BLOCK A: Controller ASIC + PCIe 6.0 PHY */}
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label="Inspect Controller ASIC & PCIe 6.0 PHY"
                    onClick={() =>
                      pmicRails[0] &&
                      setSelection({ kind: 'rail', id: pmicRails[0].id })
                    }
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && pmicRails[0]) {
                        e.preventDefault();
                        setSelection({ kind: 'rail', id: pmicRails[0].id });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {/* 2.5D package bevel */}
                    <path
                      d="M 416 172 L 422 167 L 560 167 L 554 172 Z"
                      fill={isDark ? '#1e293b' : '#cbd5e1'}
                    />
                    <rect
                      x="416"
                      y="172"
                      width="138"
                      height="144"
                      rx="8"
                      fill={
                        isThermal
                          ? isDark
                            ? '#2d121d'
                            : '#fff1f2'
                          : svgColors.cardFill
                      }
                      stroke={
                        isThermal
                          ? svgColors.faultRed
                          : isPlpDischarging
                            ? svgColors.plpDischarge
                            : areInternalBucksLive
                              ? svgColors.serdesLive
                              : svgColors.border
                      }
                      strokeWidth={isThermal || isPlpDischarging ? 2.1 : 1.5}
                    />
                    <text
                      x="426"
                      y="190"
                      fill={svgColors.ink}
                      fontSize="9.6"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      Controller ASIC
                    </text>
                    <text
                      x="426"
                      y="203"
                      fill={svgColors.muted}
                      fontSize="8"
                      fontFamily="var(--font-sans)"
                    >
                      PCIe 6.0 PHY · FTL · ECC
                    </text>

                    {/* Inner status badges */}
                    <rect
                      x="426"
                      y="214"
                      width="118"
                      height="24"
                      rx="5"
                      fill={isDark ? '#0f172a' : '#f1f5f9'}
                      stroke={svgColors.border}
                      strokeWidth="0.8"
                    />
                    <text
                      x="485"
                      y="229"
                      textAnchor="middle"
                      fill={
                        isPlpDischarging
                          ? svgColors.plpDischarge
                          : areInternalBucksLive
                            ? svgColors.serdesLive
                            : svgColors.muted
                      }
                      fontSize="8"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      {isPlpDischarging
                        ? 'PCIe PHY SHED (SPOR)'
                        : isThermal
                          ? 'PWRBRK# / >=77°C THROT'
                          : areInternalBucksLive
                            ? '64 GT/s PAM4 L0 LIVE'
                            : 'ASIC POWERED OFF'}
                    </text>

                    <rect
                      x="426"
                      y="246"
                      width="118"
                      height="24"
                      rx="5"
                      fill={isDark ? '#0f172a' : '#f1f5f9'}
                      stroke={svgColors.border}
                      strokeWidth="0.8"
                    />
                    <text
                      x="485"
                      y="261"
                      textAnchor="middle"
                      fill={
                        isThermal
                          ? svgColors.faultRed
                          : isPlpDischarging
                            ? svgColors.plpDischarge
                            : svgColors.muted
                      }
                      fontSize="7.8"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      {isThermal
                        ? '85°C THRMS-1 SHUTDOWN'
                        : isPlpDischarging
                          ? 'FLUSHING DRAM -> SLC'
                          : 'Sensors +/-1°C >=1 Hz'}
                    </text>

                    <text
                      x="485"
                      y="303"
                      textAnchor="middle"
                      fill={svgColors.muted}
                      fontSize="7.5"
                      fontFamily="var(--font-mono)"
                    >
                      {areInternalBucksLive ? 'VDD_CORE + 1.8V AUX' : 'RAILS DE-ENERGIZED'}
                    </text>
                  </g>

                  {/* SILICON BLOCK B: LPDDR5 DRAM Write Buffer */}
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label="Inspect LPDDR5 DRAM Buffer rail"
                    onClick={() =>
                      pmicRails[1] &&
                      setSelection({ kind: 'rail', id: pmicRails[1].id })
                    }
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && pmicRails[1]) {
                        e.preventDefault();
                        setSelection({ kind: 'rail', id: pmicRails[1].id });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x="582"
                      y="172"
                      width="138"
                      height="62"
                      rx="8"
                      fill={svgColors.cardFill}
                      stroke={
                        isPlpDischarging
                          ? svgColors.plpDischarge
                          : areInternalBucksLive
                            ? '#a78bfa'
                            : svgColors.border
                      }
                      strokeWidth={isPlpDischarging ? 2 : 1.4}
                    />
                    <text
                      x="592"
                      y="189"
                      fill={svgColors.ink}
                      fontSize="9.2"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      LPDDR5 DRAM Buffer
                    </text>
                    <text
                      x="592"
                      y="202"
                      fill={svgColors.muted}
                      fontSize="7.8"
                      fontFamily="var(--font-sans)"
                    >
                      Write Cache + L2P Table
                    </text>
                    <text
                      x="592"
                      y="221"
                      fill={
                        isPlpDischarging
                          ? svgColors.plpDischarge
                          : areInternalBucksLive
                            ? isDark
                              ? '#c4b5fd'
                              : '#6d28d9'
                            : svgColors.muted
                      }
                      fontSize="7.8"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      {isPlpDischarging
                        ? 'DRAINING DIRTY PAGES ↓'
                        : areInternalBucksLive
                          ? '1.2V VDDQ ENERGIZED'
                          : 'VOLATILE OFF'}
                    </text>
                  </g>

                  {/* DRAM -> NAND Emergency Flush Arrow */}
                  <path
                    d="M 651 234 L 651 252"
                    fill="none"
                    stroke={
                      isPlpDischarging
                        ? svgColors.plpDischarge
                        : areInternalBucksLive
                          ? svgColors.auxLive
                          : svgColors.traceDead
                    }
                    strokeWidth={isPlpDischarging ? 3.2 : 1.8}
                    strokeDasharray={isPlpDischarging ? '5 3' : undefined}
                    className={isPlpDischarging ? 'iso-packet-pulse' : undefined}
                  />

                  {/* SILICON BLOCK C: 3D NAND Flash Array (2.5D stacked dies) */}
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label="Inspect 3D NAND Array rail"
                    onClick={() =>
                      pmicRails[2] &&
                      setSelection({ kind: 'rail', id: pmicRails[2].id })
                    }
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && pmicRails[2]) {
                        e.preventDefault();
                        setSelection({ kind: 'rail', id: pmicRails[2].id });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {/* Stacked die shadow layers */}
                    <rect
                      x="588"
                      y="247"
                      width="134"
                      height="64"
                      rx="7"
                      fill={isDark ? '#1e293b' : '#e2e8f0'}
                    />
                    <rect
                      x="582"
                      y="252"
                      width="138"
                      height="64"
                      rx="8"
                      fill={svgColors.cardFill}
                      stroke={
                        isPlpDischarging
                          ? svgColors.plpDischarge
                          : areInternalBucksLive
                            ? svgColors.auxLive
                            : svgColors.border
                      }
                      strokeWidth={isPlpDischarging ? 2 : 1.4}
                    />
                    <text
                      x="592"
                      y="269"
                      fill={svgColors.ink}
                      fontSize="9.2"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      3D NAND Flash Array
                    </text>
                    <text
                      x="592"
                      y="282"
                      fill={svgColors.muted}
                      fontSize="7.8"
                      fontFamily="var(--font-sans)"
                    >
                      Parallel SLC / TLC Channels
                    </text>
                    <text
                      x="592"
                      y="302"
                      fill={
                        isPlpDischarging
                          ? svgColors.plpDischarge
                          : areInternalBucksLive
                            ? svgColors.auxLive
                            : svgColors.muted
                      }
                      fontSize="7.8"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      {isPlpDischarging
                        ? 'SLC JOURNAL FLUSH ACTIVE'
                        : isThermal
                          ? 'THERMAL THROTTLED I/O'
                          : areInternalBucksLive
                            ? '2.5V VCC ENERGIZED'
                            : 'NAND ARRAY OFF'}
                    </text>
                  </g>
                </g>

                {/* ========================================================== */}
                {/* LOWER ISOLATED 3.3Vaux OOB BMC / NVMe-MI ISLAND            */}
                {/* ========================================================== */}
                <g
                  role="button"
                  tabIndex={0}
                  aria-label="Inspect 3.3Vaux OOB standby rail and management island"
                  onClick={() =>
                    auxRail && setSelection({ kind: 'rail', id: auxRail.id })
                  }
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && auxRail) {
                      e.preventDefault();
                      setSelection({ kind: 'rail', id: auxRail.id });
                    }
                  }}
                  className="cursor-pointer"
                >
                  {/* Trace from 2-Wire SMBus / 3.3Vaux edge fingers (idx 4 -> y=306) straight into isolated island */}
                  <path
                    d="M 170 306 L 188 306 L 188 390 L 210 390"
                    fill="none"
                    stroke={isAux3v3Live ? svgColors.auxLive : svgColors.traceDead}
                    strokeWidth={isAux3v3Live ? 3 : 1.6}
                    strokeDasharray={isAux3v3Live ? '7 4' : undefined}
                    className={isAux3v3Live ? 'iso-packet-pulse' : undefined}
                  />

                  {/* Isolation Boundary Fence */}
                  <rect
                    x="176"
                    y="338"
                    width="556"
                    height="90"
                    rx="8"
                    fill={
                      isAux3v3Live
                        ? isDark
                          ? 'rgba(16,185,129,0.10)'
                          : 'rgba(16,185,129,0.08)'
                        : isDark
                          ? 'rgba(15,23,42,0.45)'
                          : 'rgba(241,245,249,0.75)'
                    }
                    stroke={
                      selection.kind === 'rail' && selection.id === auxRail?.id
                        ? '#3b82f6'
                        : isAux3v3Live
                          ? svgColors.auxLive
                          : svgColors.border
                    }
                    strokeWidth={isStandbyOob ? 2.2 : 1.4}
                    strokeDasharray="6 3"
                  />

                  <text
                    x="188"
                    y="354"
                    fill={isAux3v3Live ? svgColors.auxLive : svgColors.muted}
                    fontSize="8.8"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                  >
                    ISOLATED 3.3Vaux OOB STANDBY ISLAND (NVMe-MI 2.2 Fig. 168)
                  </text>
                  <text
                    x="720"
                    y="354"
                    textAnchor="end"
                    fill={isAux3v3Live ? svgColors.auxLive : svgColors.muted}
                    fontSize="8.4"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                  >
                    {isAux3v3Live
                      ? isStandbyOob
                        ? 'ONLY ACTIVE DOMAIN (12V OFF)'
                        : '3.3Vaux ENERGIZED'
                      : 'PLS IMPLICIT ABORT (MI 8.1.2)'}
                  </text>

                  {/* 3 Sub-Blocks inside Isolated 3.3Vaux Island */}
                  {[
                    {
                      x: 210,
                      title: 'VPD / FRU EEPROM',
                      sub: 'SMBus A6h / A4h · <=1s',
                      liveLabel: 'SUPPORTED',
                    },
                    {
                      x: 382,
                      title: '2-Wire Mux & SMRST#',
                      sub: 'SMBus E8h · 3.3V Vih1<=3.465V',
                      liveLabel: 'SUPPORTED',
                    },
                    {
                      x: 554,
                      title: 'NVMe-MI ME (MCTP)',
                      sub: 'SMBus 3Ah · 250B MTU',
                      liveLabel: isStandbyOob ? 'OPTIONAL (VPD RD)' : 'ACTIVE',
                    },
                  ].map((box) => (
                    <g key={box.title}>
                      <rect
                        x={box.x}
                        y="364"
                        width="160"
                        height="54"
                        rx="6"
                        fill={svgColors.cardFill}
                        stroke={isAux3v3Live ? svgColors.auxLive : svgColors.border}
                        strokeWidth={isAux3v3Live ? 1.3 : 1}
                        opacity={isAux3v3Live ? 1 : 0.55}
                      />
                      <text
                        x={box.x + 10}
                        y="381"
                        fill={isAux3v3Live ? svgColors.ink : svgColors.muted}
                        fontSize="8.8"
                        fontFamily="var(--font-mono)"
                        fontWeight="700"
                      >
                        {box.title}
                      </text>
                      <text
                        x={box.x + 10}
                        y="394"
                        fill={svgColors.muted}
                        fontSize="7.4"
                        fontFamily="var(--font-sans)"
                      >
                        {box.sub}
                      </text>
                      <text
                        x={box.x + 10}
                        y="409"
                        fill={isAux3v3Live ? svgColors.auxLive : svgColors.muted}
                        fontSize="7.6"
                        fontFamily="var(--font-mono)"
                        fontWeight="700"
                      >
                        {isAux3v3Live ? `● ${box.liveLabel}` : '○ OFFLINE / ABORTED'}
                      </text>
                    </g>
                  ))}
                </g>
              </svg>

              {/* Quick-Select Chips for Rails & Pin Groups */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelection({ kind: 'state' })}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 font-mono text-[10px] font-semibold transition ${
                    selection.kind === 'state'
                      ? 'border-blue-500/60 bg-blue-50 text-blue-800 dark:border-blue-400/60 dark:bg-blue-950/60 dark:text-blue-200'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <ActiveStateIcon className="h-3 w-3" />
                  <span>Active State Brief</span>
                </button>
                {workbench.powerRails.map((rail) => {
                  const isLive = activeRailSet.has(rail.id);
                  const isSel = selection.kind === 'rail' && selection.id === rail.id;
                  return (
                    <button
                      key={rail.id}
                      type="button"
                      data-ee-rail-pill={rail.id}
                      onClick={() => setSelection({ kind: 'rail', id: rail.id })}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] font-semibold transition ${
                        isSel
                          ? 'border-blue-500/60 bg-blue-50 text-blue-800 dark:border-blue-400/60 dark:bg-blue-950/60 dark:text-blue-200'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isLive
                            ? rail.domain === 'plp-holdup' && isPlpDischarging
                              ? 'bg-orange-500'
                              : 'bg-emerald-500'
                            : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                      />
                      <span>{rail.nominalVolts.replace(' (Example)', '')}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* CONTEXTUAL EE INSPECTOR PANEL (State Brief / Selected Rail / Selected Pin Group) */}
          <section
            data-ee-inspector="true"
            className="rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-[#0B1120]/95"
          >
            {selectedRail ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase ${
                          activeRailSet.has(selectedRail.id)
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                            : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {activeRailSet.has(selectedRail.id)
                          ? selectedRail.domain === 'plp-holdup' && isPlpDischarging
                            ? 'DISCHARGING HOLD-UP'
                            : 'ENERGIZED'
                          : 'DE-ENERGIZED'}
                      </span>
                      <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[9.5px] font-bold text-amber-800 dark:text-amber-200">
                        {selectedRail.nominalVolts}
                      </span>
                      <ProvenanceBadge provenance={selectedRail.provenance} compact />
                    </div>
                    <h3 className="mt-1.5 font-display text-sm font-bold text-slate-950 dark:text-white">
                      {selectedRail.name}
                    </h3>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  <SpecRichText text={selectedRail.powersSummary} />
                </p>

                {selectedRail.provenance.implementationNote && (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-50/75 px-3 py-2 text-[11px] leading-relaxed text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/35 dark:text-amber-100">
                    <strong className="font-mono text-[9.5px] uppercase tracking-wider">
                      Example Sizing Note:{' '}
                    </strong>
                    {selectedRail.provenance.implementationNote}
                  </div>
                )}

                {selectedRail.relatedEntityIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                    <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      3D Map Blocks:
                    </span>
                    {selectedRail.relatedEntityIds.map((eid) => (
                      <button
                        key={eid}
                        type="button"
                        onClick={() => onNavigateToEntity(eid)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/60"
                      >
                        <Layers className="h-2.5 w-2.5 text-blue-600 dark:text-blue-400" />
                        <span>{formatEntityLabel(eid)}</span>
                        <ArrowUpRight className="h-2.5 w-2.5" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : selectedPinGroup ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase ${
                          activePinGroupSet.has(selectedPinGroup.id)
                            ? 'border-sky-500/40 bg-sky-500/15 text-sky-800 dark:text-sky-200'
                            : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {activePinGroupSet.has(selectedPinGroup.id)
                          ? 'ACTIVE IN STATE'
                          : 'IDLE / INACTIVE'}
                      </span>
                      <ProvenanceBadge provenance={selectedPinGroup.provenance} compact />
                    </div>
                    <h3 className="mt-1.5 font-display text-sm font-bold text-slate-950 dark:text-white">
                      {selectedPinGroup.name}
                    </h3>
                    <div className="mt-0.5 font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                      Voltage / Electrical Domain: {selectedPinGroup.voltageDomain}
                    </div>
                  </div>
                </div>

                {/* Signal Names Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {selectedPinGroup.signalNames.map((sig) => (
                    <span
                      key={sig}
                      className="rounded-md border border-slate-200/90 bg-slate-50 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <SpecRichText text={sig} />
                    </span>
                  ))}
                </div>

                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  <SpecRichText text={selectedPinGroup.eeDesignNote} />
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase ${activeMeta.badge}`}
                    >
                      <ActiveStateIcon className="h-3 w-3" />
                      <span>{activeState.badge}</span>
                    </span>
                    <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                      {activeState.label} — Board Engineering Behavior
                    </h3>
                  </div>
                  <ProvenanceBadge provenance={activeState.provenance} compact />
                </div>

                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  <SpecRichText text={activeState.narrative} />
                </p>

                {/* Verified Requirement IDs Strip (every pill interactive with SpecRichText glossary!) */}
                {activeState.requirementIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                    <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Governing Requirements:
                    </span>
                    {activeState.requirementIds.map((reqId) => (
                      <span
                        key={reqId}
                        className="rounded-md border border-violet-500/30 bg-violet-50/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-800 dark:border-violet-400/30 dark:bg-violet-950/45 dark:text-violet-200"
                      >
                        <SpecRichText text={reqId} />
                      </span>
                    ))}
                  </div>
                )}

                {/* Related Guided Flows */}
                {workbench.relatedFlowIds && workbench.relatedFlowIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                    <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Related Guided Flows:
                    </span>
                    {workbench.relatedFlowIds.map((fid) => (
                      <button
                        key={fid}
                        type="button"
                        onClick={() => onStartFlow(fid)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-blue-500/35 bg-blue-50/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-700 transition hover:bg-blue-600 hover:text-white dark:border-blue-400/35 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-500 dark:hover:text-white"
                      >
                        <GitBranch className="h-2.5 w-2.5" />
                        <span>{fid.replace(/^flow-/, '')}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT / BOTTOM (5 cols): Interactive Hardware PLP Hold-Up Discharge Curve & Energy Timeline */}
        <div className="space-y-4 xl:col-span-5">
          <section
            data-ee-plp-simulator="true"
            className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-xs dark:border-slate-800 dark:bg-[#0B1120]/95"
          >
            {/* Header with Dual Normative vs Implementation-Example Provenance Badges */}
            <div className="space-y-2 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BatteryCharging className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Hardware PLP Hold-Up Discharge Simulator
                  </h2>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase ${
                    plpCurveData.passesFlush
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                      : 'border-rose-500/45 bg-rose-500/15 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  {plpCurveData.passesFlush ? (
                    <>
                      <ShieldCheck className="h-3 w-3" />
                      <span>Flush Safe</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-3 w-3" />
                      <span>UVLO Fail @ {plpCurveData.uvloCrossMs?.toFixed(1)} ms</span>
                    </>
                  )}
                </span>
              </div>

              {/* Explicit Normative vs Non-Normative Dual Badges */}
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center gap-1">
                  <span className="font-mono text-[9px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    PLP Rules:
                  </span>
                  <ProvenanceBadge
                    provenance={workbench.plpProfile.normativeProvenance}
                    compact
                  />
                </div>
                <div className="inline-flex items-center gap-1">
                  <span className="font-mono text-[9px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Curve Math:
                  </span>
                  <ProvenanceBadge
                    provenance={workbench.plpProfile.sizingExampleProvenance}
                    compact
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 p-3.5">
              {/* Illustrative Capacitor Health Derating Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Capacitor Bank Health Simulation (SMART-19 Margin)
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    C_eff = {(workbench.plpProfile.capacitanceMfExample * activeCapScenario.factor * 1000).toFixed(0)} µF
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {CAP_HEALTH_SCENARIOS.map((sc) => {
                    const active = sc.id === activeCapScenario.id;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        data-plp-health-btn={sc.id}
                        onClick={() => setCapScenarioId(sc.id)}
                        className={`cursor-pointer rounded-lg border px-2 py-1.5 font-mono text-[10px] font-bold transition ${
                          active
                            ? sc.factor < 0.75
                              ? 'border-rose-500/60 bg-rose-50 text-rose-800 dark:border-rose-400/60 dark:bg-rose-950/60 dark:text-rose-200'
                              : 'border-amber-500/60 bg-amber-50 text-amber-900 dark:border-amber-400/60 dark:bg-amber-950/60 dark:text-amber-200'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {sc.shortLabel}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                  <SpecRichText text={activeCapScenario.note} />
                </p>
              </div>

              {/* Interactive Discharge Curve SVG */}
              <svg
                viewBox={`0 0 ${plot.width} ${plot.height}`}
                role="img"
                aria-label="PLP hold-up capacitor voltage discharge curve across emergency flush stages"
                data-ee-plp-svg="true"
                className="h-auto w-full select-none rounded-xl border border-slate-200/80 dark:border-slate-800"
                style={{ backgroundColor: svgColors.bg }}
              >
                <defs>
                  <linearGradient id="plp-area-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={plpCurveData.passesFlush ? '#f59e0b' : '#f43f5e'}
                      stopOpacity="0.34"
                    />
                    <stop
                      offset="100%"
                      stopColor={plpCurveData.passesFlush ? '#f59e0b' : '#f43f5e'}
                      stopOpacity="0.03"
                    />
                  </linearGradient>
                </defs>

                {/* Colored Stage Bands across X-axis */}
                {workbench.plpProfile.flushStages.map((st, idx) => {
                  const sx = xOfT(st.startMs);
                  const ex = xOfT(st.endMs);
                  const col = STAGE_COLORS[idx % STAGE_COLORS.length].fill;
                  const isCurr = plpSnapshot.activeStageIndex === idx;
                  return (
                    <g key={st.id}>
                      <rect
                        x={sx}
                        y={plot.padTop}
                        width={Math.max(1, ex - sx)}
                        height={plotH}
                        fill={col}
                        opacity={isCurr ? (isDark ? 0.16 : 0.14) : isDark ? 0.06 : 0.05}
                      />
                      <text
                        x={(sx + ex) * 0.5}
                        y={plot.padTop + 12}
                        textAnchor="middle"
                        fill={col}
                        fontSize="8.5"
                        fontFamily="var(--font-mono)"
                        fontWeight="700"
                      >
                        S{idx + 1}
                      </text>
                    </g>
                  );
                })}

                {/* Red UVLO Danger Floor below V_min */}
                <rect
                  x={plot.padLeft}
                  y={yOfV(workbench.plpProfile.vMin)}
                  width={plotW}
                  height={Math.max(1, yOfV(0) - yOfV(workbench.plpProfile.vMin))}
                  fill={isDark ? 'rgba(225,29,72,0.18)' : 'rgba(225,29,72,0.10)'}
                />

                {/* Y-axis Gridlines & Labels */}
                {[0, 10, 20, 30, vAxisMax].map((vTick) => {
                  const yy = yOfV(vTick);
                  return (
                    <g key={vTick}>
                      <line
                        x1={plot.padLeft}
                        y1={yy}
                        x2={plot.padLeft + plotW}
                        y2={yy}
                        stroke={svgColors.border}
                        strokeWidth="0.7"
                        opacity="0.5"
                      />
                      <text
                        x={plot.padLeft - 6}
                        y={yy + 3}
                        textAnchor="end"
                        fill={svgColors.muted}
                        fontSize="8.5"
                        fontFamily="var(--font-mono)"
                      >
                        {vTick}V
                      </text>
                    </g>
                  );
                })}

                {/* X-axis Ticks */}
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const tVal = frac * tAxisMax;
                  const xx = xOfT(tVal);
                  return (
                    <g key={frac}>
                      <line
                        x1={xx}
                        y1={plot.padTop + plotH}
                        x2={xx}
                        y2={plot.padTop + plotH + 4}
                        stroke={svgColors.muted}
                        strokeWidth="1"
                      />
                      <text
                        x={xx}
                        y={plot.padTop + plotH + 15}
                        textAnchor="middle"
                        fill={svgColors.muted}
                        fontSize="8.5"
                        fontFamily="var(--font-mono)"
                      >
                        {tVal.toFixed(1)}ms
                      </text>
                    </g>
                  );
                })}

                {/* Threshold Lines: V_nominal, V_trip, V_min */}
                {[
                  {
                    v: workbench.plpProfile.vNominal,
                    label: `V_boost ${workbench.plpProfile.vNominal.toFixed(1)}V`,
                    color: '#10b981',
                    dy: -4,
                  },
                  {
                    v: workbench.plpProfile.vTrip,
                    label: `V_trip ${workbench.plpProfile.vTrip.toFixed(1)}V`,
                    color: '#f59e0b',
                    dy: 10,
                  },
                  {
                    v: workbench.plpProfile.vMin,
                    label: `V_min UVLO ${workbench.plpProfile.vMin.toFixed(1)}V`,
                    color: '#e11d48',
                    dy: -4,
                  },
                ].map((th) => {
                  const yy = yOfV(th.v);
                  return (
                    <g key={th.label}>
                      <line
                        x1={plot.padLeft}
                        y1={yy}
                        x2={plot.padLeft + plotW}
                        y2={yy}
                        stroke={th.color}
                        strokeWidth="1.1"
                        strokeDasharray="4 3"
                      />
                      <text
                        x={plot.padLeft + plotW - 4}
                        y={yy + th.dy}
                        textAnchor="end"
                        fill={th.color}
                        fontSize="8"
                        fontFamily="var(--font-mono)"
                        fontWeight="700"
                      >
                        {th.label}
                      </text>
                    </g>
                  );
                })}

                {/* Area Fill & Voltage Discharge Curve V_cap(t) */}
                {curveAreaPath && <path d={curveAreaPath} fill="url(#plp-area-grad)" />}
                {curveLinePath && (
                  <path
                    d={curveLinePath}
                    fill="none"
                    stroke={plpCurveData.passesFlush ? '#f59e0b' : '#f43f5e'}
                    strokeWidth="2.6"
                    strokeLinejoin="round"
                  />
                )}

                {/* Scrub Time Crosshair & Live Voltage Cursor */}
                <line
                  x1={xOfT(scrubMs)}
                  y1={plot.padTop}
                  x2={xOfT(scrubMs)}
                  y2={plot.padTop + plotH}
                  stroke={isDark ? '#38bdf8' : '#2563eb'}
                  strokeWidth="1.4"
                  strokeDasharray="3 2"
                />
                <circle
                  cx={xOfT(scrubMs)}
                  cy={yOfV(plpSnapshot.voltage)}
                  r="5"
                  fill={plpSnapshot.hitUvlo ? '#e11d48' : '#f59e0b'}
                  stroke="#ffffff"
                  strokeWidth="1.8"
                />

                {/* Live Cursor Callout Box */}
                <g
                  transform={`translate(${Math.min(
                    plot.padLeft + plotW - 142,
                    Math.max(plot.padLeft + 4, xOfT(scrubMs) - 68),
                  )}, ${Math.max(plot.padTop + 16, yOfV(plpSnapshot.voltage) - 34)})`}
                >
                  <rect
                    width="138"
                    height="24"
                    rx="5"
                    fill={isDark ? 'rgba(15,23,42,0.92)' : 'rgba(255,255,255,0.95)'}
                    stroke={plpSnapshot.hitUvlo ? '#e11d48' : '#3b82f6'}
                    strokeWidth="1"
                  />
                  <text
                    x="69"
                    y="15"
                    textAnchor="middle"
                    fill={svgColors.ink}
                    fontSize="8.3"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                  >
                    {scrubMs.toFixed(1)}ms · {plpSnapshot.voltage.toFixed(1)}V ·{' '}
                    {plpSnapshot.energyRemainingMj.toFixed(0)}mJ
                  </text>
                </g>

                {/* Axis Frame */}
                <line
                  x1={plot.padLeft}
                  y1={plot.padTop}
                  x2={plot.padLeft}
                  y2={plot.padTop + plotH}
                  stroke={svgColors.muted}
                  strokeWidth="1.1"
                />
                <line
                  x1={plot.padLeft}
                  y1={plot.padTop + plotH}
                  x2={plot.padLeft + plotW}
                  y2={plot.padTop + plotH}
                  stroke={svgColors.muted}
                  strokeWidth="1.1"
                />
                <text
                  x={plot.padLeft + plotW * 0.5}
                  y={plot.height - 5}
                  textAnchor="middle"
                  fill={svgColors.muted}
                  fontSize="8.5"
                  fontFamily="var(--font-mono)"
                  fontWeight="600"
                >
                  Time Since 12V Cut (ms) — Illustrative E = ½·C·(V_boost² − V_min²)
                </text>
              </svg>

              {/* Play / Pause / Reset + Time Scrubber Controls */}
              <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900/70">
                <button
                  type="button"
                  data-plp-play-btn="true"
                  onClick={() => {
                    if (scrubMs >= workbench.plpProfile.holdUpWindowMs - 0.05) {
                      setScrubMs(0);
                    }
                    setIsPlaying((p) => !p);
                  }}
                  aria-label={isPlaying ? 'Pause PLP discharge simulation' : 'Play PLP discharge simulation'}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 font-mono text-[10.5px] font-bold text-white transition hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3 w-3" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" />
                      <span>Play</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setScrubMs(0);
                  }}
                  aria-label="Reset PLP scrub time to 0 ms"
                  className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white p-1 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <input
                  type="range"
                  min={0}
                  max={workbench.plpProfile.holdUpWindowMs}
                  step={0.1}
                  value={Number(scrubMs.toFixed(1))}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setScrubMs(Number(e.target.value));
                  }}
                  aria-label="Scrub PLP hold-up discharge timeline in milliseconds"
                  className="h-1.5 flex-1 cursor-pointer accent-amber-600 dark:accent-amber-400"
                />
                <span className="w-16 text-right font-mono text-[10.5px] font-bold text-slate-800 dark:text-slate-200">
                  {scrubMs.toFixed(1)} ms
                </span>
              </div>

              {/* Energy Math Readout Cards */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/65">
                  <div className="font-mono text-[9px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Usable Bank E
                  </div>
                  <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                    {plpCurveData.energyUsableTotalMj.toFixed(1)} mJ
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/65">
                  <div className="font-mono text-[9px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Flush Budget
                  </div>
                  <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                    {workbench.plpProfile.energyBudgetMj.toFixed(1)} mJ
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/65">
                  <div className="font-mono text-[9px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Post-Flush Margin
                  </div>
                  <div
                    className={`font-mono text-xs font-bold ${
                      plpCurveData.passesFlush
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {plpCurveData.passesFlush
                      ? `+${plpCurveData.endFlushReserveMj.toFixed(1)} mJ`
                      : 'UVLO FAULT'}
                  </div>
                </div>
              </div>

              {/* Normative OCP Health Check Reference */}
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-50/65 px-3 py-2 text-[11px] leading-snug text-emerald-950 dark:border-emerald-400/25 dark:bg-emerald-950/30 dark:text-emerald-100">
                <div className="mb-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Normative OCP PLP Telemetry &amp; Periodic Health Check
                </div>
                <SpecRichText text={workbench.plpProfile.healthCheckRef} />
              </div>

              {/* Interactive Flush Stages List */}
              <div className="space-y-2 pt-0.5">
                <div className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Emergency Flush Stages (Click stage to scrub)
                </div>
                {workbench.plpProfile.flushStages.map((stage, idx) => {
                  const isActiveStage = plpSnapshot.activeStageIndex === idx;
                  const style = STAGE_COLORS[idx % STAGE_COLORS.length];
                  return (
                    <div
                      key={stage.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setIsPlaying(false);
                        setScrubMs(
                          Number(((stage.startMs + stage.endMs) * 0.5).toFixed(1)),
                        );
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setIsPlaying(false);
                          setScrubMs(
                            Number(((stage.startMs + stage.endMs) * 0.5).toFixed(1)),
                          );
                        }
                      }}
                      className={`cursor-pointer rounded-xl border p-2.5 transition ${
                        isActiveStage
                          ? 'border-amber-500/65 bg-amber-50/75 shadow-2xs dark:border-amber-400/55 dark:bg-amber-950/35'
                          : 'border-slate-200/80 bg-slate-50/60 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold ${style.badge}`}
                          >
                            {stage.startMs.toFixed(1)}–{stage.endMs.toFixed(1)} ms
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {stage.label}
                          </span>
                        </div>
                        <ProvenanceBadge provenance={stage.provenance} compact />
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                        <SpecRichText text={stage.detail} />
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
