import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Binary,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  GitBranch,
  Layers,
  Radio,
  RotateCcw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import type {
  SpecLogField,
  SpecLogStateMachineWorkbench,
  SpecLogStructure,
  SpecStateActor,
  SpecStateKind,
  SpecStateMachine,
  SpecStateMachineState,
  SpecStateMachineTransition,
} from '../../schema/atlas';
import { SpecRichText } from '../shell/SpecRichText';
import { ProvenanceBadge, type WorkbenchViewProps } from './ProvenanceBadge';

type ViewModeTab = 'logs' | 'statemachines';

type FieldCategory =
  | 'counter'
  | 'threshold-config'
  | 'recovery-control'
  | 'identifier-guid'
  | 'reserved';

interface CategoryStyle {
  label: string;
  shortLabel: string;
  tileLight: string;
  tileDark: string;
  tileActiveRing: string;
  badgeClass: string;
  swatchClass: string;
}

const FIELD_CATEGORY_STYLES: Record<FieldCategory, CategoryStyle> = {
  counter: {
    label: 'Counters & Telemetry',
    shortLabel: 'Counters',
    tileLight: 'border-emerald-300/90 bg-emerald-50/75 text-emerald-950 hover:border-emerald-500',
    tileDark: 'border-emerald-500/35 bg-emerald-950/35 text-emerald-100 hover:border-emerald-400',
    tileActiveRing: 'ring-2 ring-emerald-500 border-emerald-600 dark:ring-emerald-400 dark:border-emerald-300',
    badgeClass:
      'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-200',
    swatchClass: 'bg-emerald-500',
  },
  'threshold-config': {
    label: 'Thresholds & Config',
    shortLabel: 'Thresholds',
    tileLight: 'border-amber-300/90 bg-amber-50/80 text-amber-950 hover:border-amber-500',
    tileDark: 'border-amber-500/35 bg-amber-950/35 text-amber-100 hover:border-amber-400',
    tileActiveRing: 'ring-2 ring-amber-500 border-amber-600 dark:ring-amber-400 dark:border-amber-300',
    badgeClass:
      'border-amber-500/40 bg-amber-500/15 text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-200',
    swatchClass: 'bg-amber-500',
  },
  'recovery-control': {
    label: 'Recovery & Control',
    shortLabel: 'Recovery',
    tileLight: 'border-rose-300/90 bg-rose-50/80 text-rose-950 hover:border-rose-500',
    tileDark: 'border-rose-500/35 bg-rose-950/35 text-rose-100 hover:border-rose-400',
    tileActiveRing: 'ring-2 ring-rose-500 border-rose-600 dark:ring-rose-400 dark:border-rose-300',
    badgeClass:
      'border-rose-500/40 bg-rose-500/15 text-rose-800 dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-200',
    swatchClass: 'bg-rose-500',
  },
  'identifier-guid': {
    label: 'Identifiers & GUIDs',
    shortLabel: 'IDs / GUIDs',
    tileLight: 'border-sky-300/90 bg-sky-50/80 text-sky-950 hover:border-sky-500',
    tileDark: 'border-sky-500/35 bg-sky-950/35 text-sky-100 hover:border-sky-400',
    tileActiveRing: 'ring-2 ring-sky-500 border-sky-600 dark:ring-sky-400 dark:border-sky-300',
    badgeClass:
      'border-sky-500/40 bg-sky-500/15 text-sky-800 dark:border-sky-400/40 dark:bg-sky-500/20 dark:text-sky-200',
    swatchClass: 'bg-sky-500',
  },
  reserved: {
    label: 'Reserved',
    shortLabel: 'Reserved',
    tileLight: 'border-dashed border-slate-300 bg-slate-100/70 text-slate-600 hover:border-slate-400',
    tileDark: 'border-dashed border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-500',
    tileActiveRing: 'ring-2 ring-slate-500 border-slate-600 dark:ring-slate-400 dark:border-slate-400',
    badgeClass:
      'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300',
    swatchClass: 'bg-slate-400',
  },
};

function classifyFieldCategory(field: SpecLogField): FieldCategory {
  const n = field.name.toLowerCase();
  if (n.includes('reserved')) return 'reserved';
  if (
    n.includes('guid') ||
    n.includes('version') ||
    n.includes('revision') ||
    n.includes('error id') ||
    n.includes('panic id') ||
    n.includes('pointer') ||
    n.includes('uuid') ||
    n.includes('svn') ||
    n.includes('ver (')
  ) {
    return 'identifier-guid';
  }
  if (
    n.includes('action') ||
    n.includes('reset') ||
    n.includes('recovery') ||
    n.includes('capabilities') ||
    n.includes('opcode') ||
    n.includes('cdw') ||
    n.includes('timeout') ||
    n.includes('trigger') ||
    n.includes('status')
  ) {
    return 'recovery-control';
  }
  if (
    n.includes('threshold') ||
    n.includes('timer') ||
    n.includes('window') ||
    n.includes('configuration') ||
    n.includes('attributes') ||
    n.includes('size') ||
    n.includes('units') ||
    n.includes('limit') ||
    n.includes('handle') ||
    n.includes('max placement') ||
    n.includes('number of') ||
    n.includes('estimate')
  ) {
    return 'threshold-config';
  }
  return 'counter';
}

type ByteMapSegment =
  | { kind: 'field'; field: SpecLogField; byteCount: number; category: FieldCategory }
  | { kind: 'gap'; startByte: number; endByte: number; byteCount: number };

function buildByteMapSegments(fields: SpecLogField[]): ByteMapSegment[] {
  const sorted = [...fields].sort(
    (a, b) => a.startByte - b.startByte || a.endByte - b.endByte,
  );
  const segments: ByteMapSegment[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const field = sorted[i];
    if (i > 0) {
      const prev = sorted[i - 1];
      if (field.startByte > prev.endByte + 1) {
        const gapStart = prev.endByte + 1;
        const gapEnd = field.startByte - 1;
        segments.push({
          kind: 'gap',
          startByte: gapStart,
          endByte: gapEnd,
          byteCount: gapEnd - gapStart + 1,
        });
      }
    }
    segments.push({
      kind: 'field',
      field,
      byteCount: Math.max(1, field.endByte - field.startByte + 1),
      category: classifyFieldCategory(field),
    });
  }
  return segments;
}

const ACTOR_META: Record<
  SpecStateActor,
  {
    label: string;
    shortLabel: string;
    laneIndex: number;
    accentHex: string;
    badgeClass: string;
    laneFillLight: string;
    laneFillDark: string;
    Icon: typeof Cpu;
  }
> = {
  'host-driver': {
    label: 'Host Driver',
    shortLabel: 'Host Driver',
    laneIndex: 0,
    accentHex: '#0284C7',
    badgeClass:
      'border-sky-500/40 bg-sky-500/15 text-sky-800 dark:border-sky-400/40 dark:bg-sky-500/20 dark:text-sky-200',
    laneFillLight: 'rgba(224, 242, 254, 0.42)',
    laneFillDark: 'rgba(12, 74, 110, 0.16)',
    Icon: Server,
  },
  'device-fw': {
    label: 'Device FW',
    shortLabel: 'Device FW',
    laneIndex: 1,
    accentHex: '#7C3AED',
    badgeClass:
      'border-violet-500/40 bg-violet-500/15 text-violet-800 dark:border-violet-400/40 dark:bg-violet-500/20 dark:text-violet-200',
    laneFillLight: 'rgba(237, 233, 254, 0.42)',
    laneFillDark: 'rgba(76, 29, 149, 0.16)',
    Icon: Cpu,
  },
  'oob-bmc': {
    label: 'OOB BMC',
    shortLabel: 'OOB BMC',
    laneIndex: 2,
    accentHex: '#D97706',
    badgeClass:
      'border-amber-500/40 bg-amber-500/15 text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-200',
    laneFillLight: 'rgba(254, 243, 199, 0.42)',
    laneFillDark: 'rgba(120, 53, 15, 0.16)',
    Icon: Radio,
  },
};

const STATE_KIND_META: Record<
  SpecStateKind,
  {
    label: string;
    strokeLight: string;
    strokeDark: string;
    fillLight: string;
    fillDark: string;
    accentHex: string;
    badgeClass: string;
  }
> = {
  normal: {
    label: 'Normal',
    strokeLight: '#2563EB',
    strokeDark: '#60A5FA',
    fillLight: '#EFF6FF',
    fillDark: '#172554',
    accentHex: '#2563EB',
    badgeClass:
      'border-blue-500/40 bg-blue-500/15 text-blue-800 dark:border-blue-400/40 dark:bg-blue-500/20 dark:text-blue-200',
  },
  fault: {
    label: 'Fault / Assert',
    strokeLight: '#E11D48',
    strokeDark: '#FB7185',
    fillLight: '#FFF1F2',
    fillDark: '#4C0519',
    accentHex: '#E11D48',
    badgeClass:
      'border-rose-500/45 bg-rose-500/15 text-rose-800 dark:border-rose-400/45 dark:bg-rose-500/20 dark:text-rose-200',
  },
  recovery: {
    label: 'Recovery / Swap',
    strokeLight: '#D97706',
    strokeDark: '#FBBF24',
    fillLight: '#FFFBEB',
    fillDark: '#451A03',
    accentHex: '#D97706',
    badgeClass:
      'border-amber-500/45 bg-amber-500/15 text-amber-900 dark:border-amber-400/45 dark:bg-amber-500/20 dark:text-amber-200',
  },
  verify: {
    label: 'Verify / Probe',
    strokeLight: '#0891B2',
    strokeDark: '#22D3EE',
    fillLight: '#ECFEFF',
    fillDark: '#083344',
    accentHex: '#0891B2',
    badgeClass:
      'border-cyan-500/45 bg-cyan-500/15 text-cyan-900 dark:border-cyan-400/45 dark:bg-cyan-500/20 dark:text-cyan-200',
  },
  terminal: {
    label: 'Recovered / Clear',
    strokeLight: '#059669',
    strokeDark: '#34D399',
    fillLight: '#ECFDF5',
    fillDark: '#022C22',
    accentHex: '#059669',
    badgeClass:
      'border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:border-emerald-400/45 dark:bg-emerald-500/20 dark:text-emerald-200',
  },
};

function wrapLabelLines(text: string, maxCharsPerLine: number): [string, string] {
  const clean = text.trim();
  if (clean.length <= maxCharsPerLine) return [clean, ''];
  const words = clean.split(/\s+/);
  let line1 = '';
  let line2 = '';
  for (const word of words) {
    if (!line1) {
      line1 = word;
    } else if ((line1 + ' ' + word).length <= maxCharsPerLine && !line2) {
      line1 += ' ' + word;
    } else if (!line2) {
      line2 = word;
    } else if ((line2 + ' ' + word).length <= maxCharsPerLine) {
      line2 += ' ' + word;
    } else {
      if (!line2.endsWith('…')) {
        line2 = line2.slice(0, Math.max(1, maxCharsPerLine - 1)).trimEnd() + '…';
      }
      break;
    }
  }
  return [line1, line2];
}

interface TraceEntry {
  stateId: string;
  code: string;
  viaLoopback?: boolean;
  trigger?: string;
}

export function SpecLogStateMachineView({
  workbench,
  theme,
  stackProfile,
  onNavigateToEntity,
  onStartFlow,
}: WorkbenchViewProps<SpecLogStateMachineWorkbench>) {
  const isDark = theme === 'dark';

  // Resolve any matching Custom Stack sync rule dynamically (zero hardcoded IDs)
  const matchedSyncModeId = useMemo(() => {
    if (!stackProfile || !workbench.stackSyncRules || workbench.stackSyncRules.length === 0) {
      return null;
    }
    const selectedByLayer = new Map(
      stackProfile.selectedOptions.map((item) => [item.layer.id, item.option.id]),
    );
    for (const rule of workbench.stackSyncRules) {
      if (selectedByLayer.get(rule.layerId) === rule.optionId) {
        return rule.applyModeId;
      }
    }
    return null;
  }, [stackProfile, workbench.stackSyncRules]);

  const [mode, setMode] = useState<ViewModeTab>('logs');
  const [selectedLogId, setSelectedLogId] = useState<string>(
    () => workbench.logStructures[0]?.id ?? '',
  );
  const [selectedFieldId, setSelectedFieldId] = useState<string>(
    () => workbench.logStructures[0]?.fields[0]?.id ?? '',
  );
  const [categoryFilter, setCategoryFilter] = useState<FieldCategory | 'all'>('all');

  const [selectedSmId, setSelectedSmId] = useState<string>(
    () => workbench.stateMachines[0]?.id ?? '',
  );
  const [activeStateId, setActiveStateId] = useState<string>(() => {
    const firstSm = workbench.stateMachines[0];
    if (!firstSm) return '';
    const ordered = [...firstSm.states].sort((a, b) => a.order - b.order);
    return ordered[0]?.id ?? '';
  });
  const [activeLoopbackTransition, setActiveLoopbackTransition] =
    useState<SpecStateMachineTransition | null>(null);
  const [trace, setTrace] = useState<TraceEntry[]>([]);

  // Apply stack sync selection cleanly when Custom Stack changes
  useEffect(() => {
    if (!matchedSyncModeId) return;
    const matchedLog = workbench.logStructures.find((l) => l.id === matchedSyncModeId);
    if (matchedLog) {
      setMode('logs');
      setSelectedLogId(matchedLog.id);
      setSelectedFieldId(matchedLog.fields[0]?.id ?? '');
      setCategoryFilter('all');
      return;
    }
    const matchedSm = workbench.stateMachines.find((sm) => sm.id === matchedSyncModeId);
    if (matchedSm) {
      const ordered = [...matchedSm.states].sort((a, b) => a.order - b.order);
      setMode('statemachines');
      setSelectedSmId(matchedSm.id);
      setActiveStateId(ordered[0]?.id ?? '');
      setActiveLoopbackTransition(null);
      setTrace(
        ordered[0] ? [{ stateId: ordered[0].id, code: ordered[0].code }] : [],
      );
    }
  }, [matchedSyncModeId, workbench.logStructures, workbench.stateMachines]);

  const activeLog: SpecLogStructure | undefined = useMemo(
    () =>
      workbench.logStructures.find((l) => l.id === selectedLogId) ??
      workbench.logStructures[0],
    [workbench.logStructures, selectedLogId],
  );

  const byteMapSegments = useMemo(
    () => (activeLog ? buildByteMapSegments(activeLog.fields) : []),
    [activeLog],
  );

  const sortedLogFields = useMemo(
    () =>
      activeLog
        ? [...activeLog.fields].sort(
            (a, b) => a.startByte - b.startByte || a.endByte - b.endByte,
          )
        : [],
    [activeLog],
  );

  const selectedField: SpecLogField | undefined = useMemo(() => {
    if (!activeLog) return undefined;
    return (
      activeLog.fields.find((f) => f.id === selectedFieldId) ??
      sortedLogFields[0]
    );
  }, [activeLog, selectedFieldId, sortedLogFields]);

  const categoryCounts = useMemo(() => {
    const counts: Record<FieldCategory, number> = {
      counter: 0,
      'threshold-config': 0,
      'recovery-control': 0,
      'identifier-guid': 0,
      reserved: 0,
    };
    for (const f of sortedLogFields) {
      counts[classifyFieldCategory(f)] += 1;
    }
    return counts;
  }, [sortedLogFields]);

  const handleSelectLog = useCallback(
    (log: SpecLogStructure) => {
      setSelectedLogId(log.id);
      const sorted = [...log.fields].sort((a, b) => a.startByte - b.startByte);
      setSelectedFieldId(sorted[0]?.id ?? '');
      setCategoryFilter('all');
    },
    [],
  );

  const handleStepField = useCallback(
    (delta: number) => {
      if (sortedLogFields.length === 0 || !selectedField) return;
      const idx = sortedLogFields.findIndex((f) => f.id === selectedField.id);
      const nextIdx = (idx + delta + sortedLogFields.length) % sortedLogFields.length;
      setSelectedFieldId(sortedLogFields[nextIdx].id);
    },
    [sortedLogFields, selectedField],
  );

  // ---- State Machine Derived Data ----
  const activeSm: SpecStateMachine | undefined = useMemo(
    () =>
      workbench.stateMachines.find((sm) => sm.id === selectedSmId) ??
      workbench.stateMachines[0],
    [workbench.stateMachines, selectedSmId],
  );

  const orderedStates = useMemo(
    () => (activeSm ? [...activeSm.states].sort((a, b) => a.order - b.order) : []),
    [activeSm],
  );

  const stateById = useMemo(
    () => new Map(orderedStates.map((s) => [s.id, s])),
    [orderedStates],
  );

  const activeState: SpecStateMachineState | undefined = useMemo(
    () => stateById.get(activeStateId) ?? orderedStates[0],
    [stateById, activeStateId, orderedStates],
  );

  // Keep trace initialized with first state of active SM
  useEffect(() => {
    if (!activeSm || orderedStates.length === 0) return;
    if (!stateById.has(activeStateId)) {
      const first = orderedStates[0];
      setActiveStateId(first.id);
      setActiveLoopbackTransition(null);
      setTrace([{ stateId: first.id, code: first.code }]);
    } else if (trace.length === 0) {
      const current = stateById.get(activeStateId) ?? orderedStates[0];
      setTrace([{ stateId: current.id, code: current.code }]);
    }
  }, [activeSm, orderedStates, stateById, activeStateId, trace.length]);

  const outgoingTransitions = useMemo(() => {
    if (!activeSm || !activeState) return [];
    return activeSm.transitions.filter((t) => t.fromStateId === activeState.id);
  }, [activeSm, activeState]);

  const allLoopbackTransitions = useMemo(
    () => (activeSm ? activeSm.transitions.filter((t) => t.isFailureLoopback) : []),
    [activeSm],
  );

  const handleSelectSm = useCallback((sm: SpecStateMachine) => {
    const ordered = [...sm.states].sort((a, b) => a.order - b.order);
    setSelectedSmId(sm.id);
    const first = ordered[0];
    setActiveStateId(first?.id ?? '');
    setActiveLoopbackTransition(null);
    setTrace(first ? [{ stateId: first.id, code: first.code }] : []);
  }, []);

  const navigateToState = useCallback(
    (
      targetStateId: string,
      transition?: SpecStateMachineTransition | null,
    ) => {
      const target = stateById.get(targetStateId);
      if (!target) return;
      setActiveStateId(target.id);
      setActiveLoopbackTransition(transition?.isFailureLoopback ? transition : null);
      setTrace((prev) => {
        const next = [
          ...prev,
          {
            stateId: target.id,
            code: target.code,
            viaLoopback: Boolean(transition?.isFailureLoopback),
            trigger: transition?.trigger,
          },
        ];
        return next.slice(-8);
      });
    },
    [stateById],
  );

  const handlePrevState = useCallback(() => {
    if (!activeState || orderedStates.length === 0) return;
    const idx = orderedStates.findIndex((s) => s.id === activeState.id);
    if (idx > 0) {
      navigateToState(orderedStates[idx - 1].id, null);
    }
  }, [activeState, orderedStates, navigateToState]);

  const handleNextState = useCallback(() => {
    if (!activeState || orderedStates.length === 0) return;
    const forward = outgoingTransitions.find((t) => !t.isFailureLoopback);
    if (forward) {
      navigateToState(forward.toStateId, forward);
      return;
    }
    const idx = orderedStates.findIndex((s) => s.id === activeState.id);
    if (idx < orderedStates.length - 1) {
      navigateToState(orderedStates[idx + 1].id, null);
    }
  }, [activeState, orderedStates, outgoingTransitions, navigateToState]);

  const handleSimulateFaultLoopback = useCallback(() => {
    if (!activeSm || !activeState) return;
    // Prefer an outgoing failure loopback from current state
    const directLoopback = outgoingTransitions.find((t) => t.isFailureLoopback);
    if (directLoopback) {
      navigateToState(directLoopback.toStateId, directLoopback);
      return;
    }
    // Otherwise pick the next state in order that has a failure loopback, wrapping around
    if (allLoopbackTransitions.length === 0) return;
    const currOrder = activeState.order;
    const sortedLoopbacks = [...allLoopbackTransitions].sort((a, b) => {
      const oa = stateById.get(a.fromStateId)?.order ?? 0;
      const ob = stateById.get(b.fromStateId)?.order ?? 0;
      return oa - ob;
    });
    const chosen =
      sortedLoopbacks.find((t) => (stateById.get(t.fromStateId)?.order ?? 0) >= currOrder) ??
      sortedLoopbacks[0];
    const fromState = stateById.get(chosen.fromStateId);
    const toState = stateById.get(chosen.toStateId);
    if (!fromState || !toState) return;
    setActiveStateId(toState.id);
    setActiveLoopbackTransition(chosen);
    setTrace((prev) =>
      [
        ...prev,
        { stateId: fromState.id, code: fromState.code },
        {
          stateId: toState.id,
          code: toState.code,
          viaLoopback: true,
          trigger: chosen.trigger,
        },
      ].slice(-8),
    );
  }, [
    activeSm,
    activeState,
    outgoingTransitions,
    allLoopbackTransitions,
    stateById,
    navigateToState,
  ]);

  const handleResetSm = useCallback(() => {
    const first = orderedStates[0];
    if (!first) return;
    setActiveStateId(first.id);
    setActiveLoopbackTransition(null);
    setTrace([{ stateId: first.id, code: first.code }]);
  }, [orderedStates]);

  // Deterministic 2.5D Actor-Lane SVG Layout Constants (zero NaN possible)
  const SVG_WIDTH = 780;
  const LANE_HEADER_H = 44;
  const ROW_TOP_PAD = 64;
  const ROW_PITCH = 88;
  const NODE_W = 212;
  const NODE_H = 62;
  const LANE_CENTERS: Record<SpecStateActor, number> = {
    'host-driver': 134,
    'device-fw': 390,
    'oob-bmc': 646,
  };
  const svgHeight = Math.max(
    320,
    ROW_TOP_PAD + Math.max(1, orderedStates.length) * ROW_PITCH + 24,
  );

  const stateCoords = useMemo(() => {
    const map = new Map<string, { cx: number; cy: number; rowIdx: number }>();
    orderedStates.forEach((st, idx) => {
      map.set(st.id, {
        cx: LANE_CENTERS[st.actor],
        cy: ROW_TOP_PAD + idx * ROW_PITCH + NODE_H / 2,
        rowIdx: idx,
      });
    });
    return map;
  }, [orderedStates]);

  const activeOrderIdx = activeState
    ? orderedStates.findIndex((s) => s.id === activeState.id)
    : 0;

  const isSelectedFieldVolatile = useMemo(() => {
    if (!selectedField) return false;
    const p = selectedField.resetPersistence.toLowerCase();
    return p.includes('volatile') || p.includes('resets to 0 on power cycle');
  }, [selectedField]);

  return (
    <div
      data-workbench-view="spec-log-statemachine"
      className="space-y-4"
    >
      {/* Top 2-Mode Switcher + Live Metrics */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200/90 bg-white/90 px-3 py-2.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
        <div
          role="tablist"
          aria-label="Firmware workbench mode"
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100/85 p-0.5 dark:border-slate-700/80 dark:bg-slate-950/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'logs'}
            data-fw-mode-tab="logs"
            onClick={() => setMode('logs')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              mode === 'logs'
                ? 'bg-white text-violet-800 shadow-2xs dark:bg-violet-950/80 dark:text-violet-200'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Binary className="h-3.5 w-3.5 shrink-0" />
            <span>Visual Log Byte-Maps ({workbench.logStructures.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'statemachines'}
            data-fw-mode-tab="statemachines"
            onClick={() => setMode('statemachines')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              mode === 'statemachines'
                ? 'bg-white text-violet-800 shadow-2xs dark:bg-violet-950/80 dark:text-violet-200'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Workflow className="h-3.5 w-3.5 shrink-0" />
            <span>
              FW &amp; Host State-Machine Ladders ({workbench.stateMachines.length})
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          {mode === 'logs' && activeLog && (
            <>
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10.5px] font-semibold dark:border-slate-700 dark:bg-slate-800/80">
                LID {activeLog.logIdHex} · {activeLog.fields.length} Verified Fields
              </span>
              <span className="hidden font-mono text-[10.5px] text-slate-500 dark:text-slate-400 sm:inline">
                {activeLog.totalBytesLabel}
              </span>
            </>
          )}
          {mode === 'statemachines' && activeSm && (
            <>
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10.5px] font-semibold dark:border-slate-700 dark:bg-slate-800/80">
                {orderedStates.length} States · {activeSm.transitions.length} Transitions ·{' '}
                {allLoopbackTransitions.length} Fault Loopbacks
              </span>
            </>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODE 1: VISUAL LOG BYTE-MAP EXPLORER                                  */}
      {/* ===================================================================== */}
      {mode === 'logs' && activeLog && (
        <div className="space-y-3.5">
          {/* Log Page Selector Strip */}
          <div className="flex flex-wrap items-center gap-1.5">
            {workbench.logStructures.map((log) => {
              const isActive = log.id === activeLog.id;
              return (
                <button
                  key={log.id}
                  type="button"
                  data-fw-log-tab={log.id}
                  onClick={() => handleSelectLog(log)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                    isActive
                      ? 'border-violet-500/60 bg-violet-50 text-violet-950 shadow-2xs dark:border-violet-400/60 dark:bg-violet-950/60 dark:text-violet-100'
                      : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/75 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      isActive
                        ? 'bg-violet-600 text-white dark:bg-violet-500'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {log.logIdHex}
                  </span>
                  <span className="font-semibold">{log.title}</span>
                </button>
              );
            })}
          </div>

          {/* Active Log Overview + Color Legend Filter */}
          <div className="rounded-xl border border-slate-200/90 bg-white/95 p-3.5 dark:border-slate-800 dark:bg-slate-900/80">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-violet-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white dark:bg-violet-500">
                    Log Page {activeLog.logIdHex}
                  </span>
                  <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white sm:text-base">
                    {activeLog.title}
                  </h2>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    ({activeLog.totalBytesLabel})
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <SpecRichText text={activeLog.summary} />
                </p>
              </div>
              <ProvenanceBadge provenance={activeLog.provenance} />
            </div>

            {/* Functional Category Legend / Filter Pills */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
              <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Color Filter:
              </span>
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`cursor-pointer rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold transition ${
                  categoryFilter === 'all'
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-950'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300'
                }`}
              >
                All ({sortedLogFields.length})
              </button>
              {(Object.keys(FIELD_CATEGORY_STYLES) as FieldCategory[]).map((cat) => {
                const count = categoryCounts[cat];
                if (count === 0) return null;
                const style = FIELD_CATEGORY_STYLES[cat];
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(active ? 'all' : cat)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold transition ${
                      active
                        ? style.badgeClass + ' ring-1 ring-current'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${style.swatchClass}`} />
                    <span>
                      {style.shortLabel} ({count})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main 2-Column Byte Map + Selected Field FW Inspector */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Left: Proportional 2D Memory-Map Grid */}
            <div className="space-y-3 xl:col-span-7">
              <div
                className="rounded-xl border border-slate-200/90 p-3.5 dark:border-slate-800"
                style={{
                  backgroundColor: isDark ? '#0B1222' : '#FFFFFF',
                  backgroundImage: isDark
                    ? 'radial-gradient(rgba(148,163,184,0.14) 1px, transparent 1px)'
                    : 'radial-gradient(rgba(15,23,42,0.08) 1px, transparent 1px)',
                  backgroundSize: '18px 18px',
                }}
              >
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Proportional 2D Byte-Offset Map (Little-Endian)
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleStepField(-1)}
                      aria-label="Previous byte field"
                      className="inline-flex cursor-pointer items-center gap-0.5 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[10px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ChevronLeft className="h-3 w-3" />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepField(1)}
                      aria-label="Next byte field"
                      className="inline-flex cursor-pointer items-center gap-0.5 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[10px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Proportional Wrapping Memory-Map Blocks */}
                <div className="flex flex-wrap gap-2">
                  {byteMapSegments.map((seg) => {
                    if (seg.kind === 'gap') {
                      return (
                        <div
                          key={`gap-${seg.startByte}-${seg.endByte}`}
                          data-fw-byte-gap={`${seg.endByte}:${seg.startByte}`}
                          title={`Unmapped byte gap [${seg.endByte}:${seg.startByte}] (${seg.byteCount} bytes) — intentionally unmapped where spec rows were omitted or auxiliary`}
                          className="flex min-w-[126px] flex-col justify-between rounded-lg border border-dashed border-slate-300/90 bg-slate-100/65 px-2.5 py-2 text-slate-500 dark:border-slate-700/90 dark:bg-slate-900/50 dark:text-slate-400"
                          style={{
                            flexGrow: Math.min(2.2, Math.max(0.9, Math.sqrt(seg.byteCount) * 0.4)),
                            flexBasis: '128px',
                          }}
                        >
                          <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                            <span>
                              [{seg.endByte}:{seg.startByte}]
                            </span>
                            <span>{seg.byteCount}B</span>
                          </div>
                          <div className="mt-1 text-[10.5px] font-medium italic">
                            Unmapped span
                          </div>
                        </div>
                      );
                    }

                    const { field, byteCount, category } = seg;
                    const style = FIELD_CATEGORY_STYLES[category];
                    const isSelected = selectedField?.id === field.id;
                    const isDimmed =
                      categoryFilter !== 'all' && categoryFilter !== category;
                    const flexGrowVal = Math.max(
                      1.15,
                      Math.min(4.6, Math.sqrt(byteCount) * 1.1),
                    );
                    const hasVolatileException = field.resetPersistence
                      .toLowerCase()
                      .includes('volatile');

                    return (
                      <button
                        key={field.id}
                        type="button"
                        data-fw-byte-block={field.id}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedFieldId(field.id)}
                        className={`group relative flex min-w-[132px] cursor-pointer flex-col justify-between rounded-lg border px-2.5 py-2 text-left transition-all ${
                          isDark ? style.tileDark : style.tileLight
                        } ${isSelected ? style.tileActiveRing + ' shadow-md' : 'shadow-2xs'} ${
                          isDimmed ? 'opacity-35' : 'opacity-100'
                        }`}
                        style={{
                          flexGrow: flexGrowVal,
                          flexBasis: byteCount >= 16 ? '186px' : byteCount >= 8 ? '156px' : '132px',
                        }}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-tight dark:bg-white/10">
                            [{field.byteRange}]
                          </span>
                          <div className="flex items-center gap-1">
                            {hasVolatileException && (
                              <span
                                title="Volatile across power cycle (exception to SLOG-1)"
                                className="rounded bg-amber-500/20 px-1 font-mono text-[9px] font-bold text-amber-800 dark:text-amber-200"
                              >
                                PWR RST
                              </span>
                            )}
                            <span className="font-mono text-[9.5px] font-semibold opacity-75">
                              {byteCount}B
                            </span>
                          </div>
                        </div>
                        <div className="mt-1.5 line-clamp-2 text-[11.5px] font-semibold leading-snug">
                          {field.name}
                        </div>
                        {field.requirementIds.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            <span className="font-mono text-[9.5px] opacity-75">
                              {field.requirementIds[0]}
                            </span>
                            {field.requirementIds.length > 1 && (
                              <span className="font-mono text-[9px] opacity-60">
                                +{field.requirementIds.length - 1}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact Linear Offset Quick-Index */}
              <div className="rounded-xl border border-slate-200/90 bg-white/90 p-3 dark:border-slate-800 dark:bg-slate-900/75">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Byte Offset Quick-Jump Table ({sortedLogFields.length} Verified Ranges)
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    0 &le; startByte &le; endByte · 0 overlaps
                  </span>
                </div>
                <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200/80 dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="sticky top-0 bg-slate-100/95 font-mono text-[10px] uppercase text-slate-600 dark:bg-slate-950/95 dark:text-slate-400">
                      <tr>
                        <th className="px-2.5 py-1.5">Bytes</th>
                        <th className="px-2.5 py-1.5">Size</th>
                        <th className="px-2.5 py-1.5">Field</th>
                        <th className="hidden px-2.5 py-1.5 sm:table-cell">Req ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                      {sortedLogFields.map((field) => {
                        const isSel = selectedField?.id === field.id;
                        const size = field.endByte - field.startByte + 1;
                        return (
                          <tr
                            key={field.id}
                            onClick={() => setSelectedFieldId(field.id)}
                            className={`cursor-pointer transition ${
                              isSel
                                ? 'bg-violet-50 text-violet-950 dark:bg-violet-950/50 dark:text-violet-100'
                                : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[10.5px] font-semibold">
                              [{field.byteRange}]
                            </td>
                            <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                              {size} B
                            </td>
                            <td className="px-2.5 py-1.5 font-medium">{field.name}</td>
                            <td className="hidden whitespace-nowrap px-2.5 py-1.5 font-mono text-[10px] text-violet-700 dark:text-violet-300 sm:table-cell">
                              {field.requirementIds[0] ?? '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Right: Detailed Firmware Engineering Inspector Card */}
            <div className="xl:col-span-5">
              {selectedField && (
                <div
                  data-fw-field-inspector={selectedField.id}
                  className="sticky top-3 space-y-3 rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white dark:bg-violet-600">
                        Bytes [{selectedField.byteRange}]
                      </span>
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {selectedField.endByte - selectedField.startByte + 1} byte
                        {selectedField.endByte - selectedField.startByte === 0 ? '' : 's'}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          FIELD_CATEGORY_STYLES[classifyFieldCategory(selectedField)].badgeClass
                        }`}
                      >
                        {FIELD_CATEGORY_STYLES[classifyFieldCategory(selectedField)].shortLabel}
                      </span>
                    </div>
                    <ProvenanceBadge provenance={selectedField.provenance} compact />
                  </div>

                  <div>
                    <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                      {selectedField.name}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      <SpecRichText
                        text={selectedField.description}
                        contextEntityId={selectedField.relatedEntityId}
                      />
                    </p>
                  </div>

                  {/* FW Semantics Breakdown */}
                  <div className="space-y-2">
                    <div className="rounded-lg border border-slate-200/90 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                        <Cpu className="h-3.5 w-3.5 shrink-0" />
                        <span>Who Latches / Updates It</span>
                      </div>
                      <p className="text-xs leading-snug text-slate-700 dark:text-slate-200">
                        <SpecRichText
                          text={selectedField.latchedBy}
                          contextEntityId={selectedField.relatedEntityId}
                        />
                      </p>
                    </div>

                    <div
                      className={`rounded-lg border p-2.5 ${
                        isSelectedFieldVolatile
                          ? 'border-amber-400/60 bg-amber-50/80 dark:border-amber-500/45 dark:bg-amber-950/35'
                          : 'border-slate-200/90 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-950/60'
                      }`}
                    >
                      <div
                        className={`mb-1 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                          isSelectedFieldVolatile
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {isSelectedFieldVolatile ? (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>Persistence Across Resets (CC.EN / NSSR / FLR / Power)</span>
                      </div>
                      <p className="text-xs leading-snug text-slate-700 dark:text-slate-200">
                        <SpecRichText
                          text={selectedField.resetPersistence}
                          contextEntityId={selectedField.relatedEntityId}
                        />
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200/90 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                        <span>RAE / Clear Rule</span>
                      </div>
                      <p className="text-xs leading-snug text-slate-700 dark:text-slate-200">
                        <SpecRichText
                          text={selectedField.raeOrClearRule}
                          contextEntityId={selectedField.relatedEntityId}
                        />
                      </p>
                    </div>
                  </div>

                  {/* Hoverable Requirement ID Pills */}
                  {selectedField.requirementIds.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Normative Requirement IDs (Hover / Click to Inspect)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedField.requirementIds.map((reqId) => (
                          <span
                            key={reqId}
                            className="inline-flex items-center rounded-md border border-violet-500/35 bg-violet-50/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-violet-800 dark:border-violet-400/35 dark:bg-violet-950/50 dark:text-violet-200"
                          >
                            <SpecRichText
                              text={reqId}
                              contextEntityId={selectedField.relatedEntityId}
                            />
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Footer Actions: Jump to 3D Block + Related Flow */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                    {selectedField.relatedEntityId ? (
                      <button
                        type="button"
                        data-fw-jump-entity={selectedField.relatedEntityId}
                        onClick={() => onNavigateToEntity(selectedField.relatedEntityId!)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
                      >
                        <Layers className="h-3.5 w-3.5 shrink-0" />
                        <span>Jump to 3D Block</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    ) : (
                      <span />
                    )}

                    {workbench.relatedFlowIds && workbench.relatedFlowIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onStartFlow(workbench.relatedFlowIds![0])}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50"
                      >
                        <GitBranch className="h-3.5 w-3.5 shrink-0" />
                        <span>Launch 3D Flow</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE 2: INTERACTIVE FW & HOST STATE-MACHINE LADDERS                   */}
      {/* ===================================================================== */}
      {mode === 'statemachines' && activeSm && activeState && (
        <div className="space-y-3.5">
          {/* State-Machine Selector Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {workbench.stateMachines.map((sm) => {
              const isActive = sm.id === activeSm.id;
              return (
                <button
                  key={sm.id}
                  type="button"
                  data-fw-sm-tab={sm.id}
                  onClick={() => handleSelectSm(sm)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-left text-xs font-semibold transition ${
                    isActive
                      ? 'border-violet-500/60 bg-violet-50 text-violet-950 shadow-2xs dark:border-violet-400/60 dark:bg-violet-950/60 dark:text-violet-100'
                      : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/75 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800'
                  }`}
                >
                  <Workflow className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                  <span>{sm.title}</span>
                </button>
              );
            })}
          </div>

          {/* State Machine Summary + Stepper Transport Controls */}
          <div className="rounded-xl border border-slate-200/90 bg-white/95 p-3.5 dark:border-slate-800 dark:bg-slate-900/80">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white sm:text-base">
                  {activeSm.title}
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <SpecRichText text={activeSm.summary} />
                </p>
              </div>
              <ProvenanceBadge provenance={activeSm.provenance} />
            </div>

            {/* Interactive Controls: Prev / Next / Simulate Fault Loopback / Reset */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-fw-sm-prev="true"
                  disabled={activeOrderIdx <= 0}
                  onClick={handlePrevState}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Prev</span>
                </button>

                <button
                  type="button"
                  data-fw-sm-next="true"
                  disabled={
                    activeOrderIdx >= orderedStates.length - 1 &&
                    !outgoingTransitions.some((t) => !t.isFailureLoopback)
                  }
                  onClick={handleNextState}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-blue-500 dark:hover:bg-blue-400"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  data-fw-sm-loopback="true"
                  disabled={allLoopbackTransitions.length === 0}
                  onClick={handleSimulateFaultLoopback}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 transition hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-45 dark:border-rose-400/50 dark:bg-rose-950/60 dark:text-rose-200 dark:hover:bg-rose-600 dark:hover:text-white"
                >
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>Simulate Fault Loopback</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetSm}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              {/* Active Step Pill & Live Trace Breadcrumb */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10.5px] font-bold text-white dark:bg-violet-600">
                  State {activeState.code} ({activeOrderIdx + 1}/{orderedStates.length})
                </span>
                {trace.length > 1 && (
                  <div className="hidden items-center gap-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 md:flex">
                    {trace.slice(-5).map((item, idx) => (
                      <span key={`${item.stateId}-${idx}`} className="inline-flex items-center gap-1">
                        {idx > 0 && (
                          <span
                            className={
                              item.viaLoopback
                                ? 'font-bold text-rose-600 dark:text-rose-400'
                                : 'text-slate-400'
                            }
                          >
                            {item.viaLoopback ? '↺' : '→'}
                          </span>
                        )}
                        <span
                          className={`rounded px-1 py-0.5 ${
                            item.viaLoopback
                              ? 'bg-rose-500/15 font-bold text-rose-700 dark:text-rose-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {item.code}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Active Fault Loopback Simulation Banner */}
            {activeLoopbackTransition && (
              <div
                data-fw-loopback-banner="true"
                className="mt-2.5 flex items-start gap-2 rounded-lg border border-dashed border-rose-500/70 bg-rose-50/90 px-3 py-2 text-xs text-rose-900 dark:border-rose-400/60 dark:bg-rose-950/50 dark:text-rose-100"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div>
                  <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider">
                    Fault Loopback Triggered (
                    {stateById.get(activeLoopbackTransition.fromStateId)?.code ?? ''} ↺{' '}
                    {stateById.get(activeLoopbackTransition.toStateId)?.code ?? ''}):
                  </span>{' '}
                  <SpecRichText text={activeLoopbackTransition.trigger} />
                </div>
              </div>
            )}
          </div>

          {/* Main 2-Column 2.5D Flowchart Ladder SVG + Live State Inspector */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Left: 2.5D Connected Actor-Lane State-Machine SVG */}
            <div
              className="overflow-x-auto rounded-xl border border-slate-200/90 p-3 dark:border-slate-800 xl:col-span-7"
              style={{
                backgroundColor: isDark ? '#0B1222' : '#FFFFFF',
                backgroundImage: isDark
                  ? 'radial-gradient(rgba(148,163,184,0.14) 1px, transparent 1px)'
                  : 'radial-gradient(rgba(15,23,42,0.08) 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
            >
              {/* Node Kind Legend */}
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                  {(['normal', 'fault', 'recovery', 'verify', 'terminal'] as SpecStateKind[]).map(
                    (k) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <span
                          className="h-2.5 w-2.5 rounded-xs"
                          style={{ backgroundColor: STATE_KIND_META[k].accentHex }}
                        />
                        <span>{STATE_KIND_META[k].label}</span>
                      </span>
                    ),
                  )}
                  <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                    <span className="inline-block w-4 border-t-2 border-dashed border-current" />
                    <span>Failure Loopback</span>
                  </span>
                </div>
              </div>

              <svg
                viewBox={`0 0 ${SVG_WIDTH} ${svgHeight}`}
                className="h-auto w-full min-w-[600px] select-none"
                role="img"
                aria-label={`${activeSm.title} interactive state-machine diagram`}
              >
                <defs>
                  <marker
                    id="fw-arrow-normal"
                    viewBox="0 0 10 10"
                    refX="8.5"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path
                      d="M 0 1 L 10 5 L 0 9 z"
                      fill={isDark ? '#64748B' : '#94A3B8'}
                    />
                  </marker>
                  <marker
                    id="fw-arrow-active"
                    viewBox="0 0 10 10"
                    refX="8.5"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill={isDark ? '#38BDF8' : '#2563EB'} />
                  </marker>
                  <marker
                    id="fw-arrow-loopback"
                    viewBox="0 0 10 10"
                    refX="8.5"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill={isDark ? '#FB7185' : '#E11D48'} />
                  </marker>
                </defs>

                {/* 3 Actor Swimlane Columns */}
                {(['host-driver', 'device-fw', 'oob-bmc'] as SpecStateActor[]).map((actor) => {
                  const meta = ACTOR_META[actor];
                  const cx = LANE_CENTERS[actor];
                  const laneW = 240;
                  const laneX = cx - laneW / 2;
                  return (
                    <g key={actor}>
                      <rect
                        x={laneX}
                        y={6}
                        width={laneW}
                        height={svgHeight - 14}
                        rx={12}
                        fill={isDark ? meta.laneFillDark : meta.laneFillLight}
                        stroke={isDark ? 'rgba(148,163,184,0.18)' : 'rgba(148,163,184,0.35)'}
                        strokeWidth={1}
                      />
                      <rect
                        x={laneX + 10}
                        y={14}
                        width={laneW - 20}
                        height={LANE_HEADER_H - 16}
                        rx={7}
                        fill={isDark ? '#0F172A' : '#FFFFFF'}
                        stroke={meta.accentHex}
                        strokeOpacity={0.55}
                        strokeWidth={1.2}
                      />
                      <text
                        x={cx}
                        y={32}
                        textAnchor="middle"
                        fill={isDark ? '#F1F5F9' : '#0F172A'}
                        fontSize={11.5}
                        fontWeight={700}
                        fontFamily="var(--font-mono)"
                      >
                        {meta.label.toUpperCase()}
                      </text>
                    </g>
                  );
                })}

                {/* Transition Edges (Forward + Dashed Failure Loopbacks) */}
                {activeSm.transitions.map((tr, trIdx) => {
                  const from = stateCoords.get(tr.fromStateId);
                  const to = stateCoords.get(tr.toStateId);
                  if (!from || !to) return null;

                  const isLoopback = Boolean(tr.isFailureLoopback);
                  const isActiveLoopback =
                    activeLoopbackTransition !== null &&
                    activeLoopbackTransition.fromStateId === tr.fromStateId &&
                    activeLoopbackTransition.toStateId === tr.toStateId &&
                    activeLoopbackTransition.trigger === tr.trigger;
                  const isOutgoingFromActive = tr.fromStateId === activeState.id;

                  let d = '';
                  if (tr.fromStateId === tr.toStateId) {
                    // Self-loopback arc on left edge of node
                    const leftX = from.cx - NODE_W / 2;
                    d = `M ${leftX} ${from.cy - 12} C ${leftX - 42} ${from.cy - 34}, ${leftX - 42} ${from.cy + 34}, ${leftX} ${from.cy + 12}`;
                  } else if (isLoopback) {
                    // Route loopback arc cleanly along left or right margin
                    const goRight = from.cx >= 380 && to.cx >= 380;
                    const startX = goRight ? from.cx + NODE_W / 2 : from.cx - NODE_W / 2;
                    const endX = goRight ? to.cx + NODE_W / 2 : to.cx - NODE_W / 2;
                    const gutterX = goRight
                      ? Math.min(SVG_WIDTH - 10, Math.max(startX, endX) + 38 + (trIdx % 3) * 8)
                      : Math.max(10, Math.min(startX, endX) - 38 - (trIdx % 3) * 8);
                    d = `M ${startX} ${from.cy} C ${gutterX} ${from.cy}, ${gutterX} ${to.cy}, ${endX} ${to.cy}`;
                  } else {
                    const startY = from.cy + NODE_H / 2;
                    const endY = to.cy - NODE_H / 2;
                    const midY = (startY + endY) / 2;
                    d = `M ${from.cx} ${startY} C ${from.cx} ${midY}, ${to.cx} ${midY}, ${to.cx} ${endY}`;
                  }

                  const strokeColor = isLoopback
                    ? isDark
                      ? '#FB7185'
                      : '#E11D48'
                    : isOutgoingFromActive
                      ? isDark
                        ? '#38BDF8'
                        : '#2563EB'
                      : isDark
                        ? '#475569'
                        : '#94A3B8';

                  return (
                    <path
                      key={`${tr.fromStateId}-${tr.toStateId}-${trIdx}`}
                      d={d}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={isActiveLoopback ? 2.8 : isOutgoingFromActive || isLoopback ? 2 : 1.5}
                      strokeDasharray={isLoopback ? '6 4' : undefined}
                      strokeOpacity={isActiveLoopback || isOutgoingFromActive ? 1 : isLoopback ? 0.85 : 0.65}
                      markerEnd={
                        isLoopback
                          ? 'url(#fw-arrow-loopback)'
                          : isOutgoingFromActive
                            ? 'url(#fw-arrow-active)'
                            : 'url(#fw-arrow-normal)'
                      }
                      className={isActiveLoopback ? 'iso-packet-pulse' : undefined}
                    />
                  );
                })}

                {/* 2.5D Interactive State Nodes */}
                {orderedStates.map((st) => {
                  const pos = stateCoords.get(st.id);
                  if (!pos) return null;
                  const x = pos.cx - NODE_W / 2;
                  const y = pos.cy - NODE_H / 2;
                  const kMeta = STATE_KIND_META[st.kind];
                  const isActive = st.id === activeState.id;
                  const [line1, line2] = wrapLabelLines(st.title, 25);

                  return (
                    <g
                      key={st.id}
                      data-fw-sm-node={st.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${st.code} ${st.title}`}
                      onClick={() => navigateToState(st.id, null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigateToState(st.id, null);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      {/* 2.5D extruded base shadow */}
                      <rect
                        x={x + 3}
                        y={y + 4}
                        width={NODE_W}
                        height={NODE_H}
                        rx={10}
                        fill={isDark ? 'rgba(2, 6, 23, 0.72)' : 'rgba(15, 23, 42, 0.12)'}
                      />

                      {/* Active pulse ring */}
                      {isActive && (
                        <rect
                          x={x - 3}
                          y={y - 3}
                          width={NODE_W + 6}
                          height={NODE_H + 6}
                          rx={12}
                          fill="none"
                          stroke={isDark ? kMeta.strokeDark : kMeta.strokeLight}
                          strokeWidth={2.4}
                          className="iso-mutation-ring"
                        />
                      )}

                      {/* Main 2.5D face */}
                      <rect
                        x={x}
                        y={y}
                        width={NODE_W}
                        height={NODE_H}
                        rx={10}
                        fill={isDark ? kMeta.fillDark : kMeta.fillLight}
                        stroke={isDark ? kMeta.strokeDark : kMeta.strokeLight}
                        strokeWidth={isActive ? 2.2 : 1.3}
                      />

                      {/* Left semantic accent bar */}
                      <rect
                        x={x + 1}
                        y={y + 1}
                        width={6}
                        height={NODE_H - 2}
                        rx={4}
                        fill={kMeta.accentHex}
                      />

                      {/* State code pill */}
                      <rect
                        x={x + 13}
                        y={y + 9}
                        width={28}
                        height={17}
                        rx={4}
                        fill={kMeta.accentHex}
                      />
                      <text
                        x={x + 27}
                        y={y + 21}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize={10}
                        fontWeight={700}
                        fontFamily="var(--font-mono)"
                      >
                        {st.code}
                      </text>

                      {/* Kind badge text */}
                      <text
                        x={x + NODE_W - 10}
                        y={y + 20}
                        textAnchor="end"
                        fill={isDark ? '#CBD5E1' : '#475569'}
                        fontSize={9}
                        fontWeight={600}
                        fontFamily="var(--font-mono)"
                      >
                        {kMeta.label}
                      </text>

                      {/* 1–2 line state title */}
                      <text
                        x={x + 14}
                        y={line2 ? y + 39 : y + 44}
                        fill={isDark ? '#F8FAFC' : '#0F172A'}
                        fontSize={11}
                        fontWeight={700}
                        fontFamily="var(--font-sans)"
                      >
                        {line1}
                      </text>
                      {line2 && (
                        <text
                          x={x + 14}
                          y={y + 53}
                          fill={isDark ? '#CBD5E1' : '#334155'}
                          fontSize={10.5}
                          fontWeight={600}
                          fontFamily="var(--font-sans)"
                        >
                          {line2}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Right: Live State & Register/Log Mutation Inspector Card */}
            <div className="xl:col-span-5">
              <div
                data-fw-sm-inspector={activeState.id}
                className="sticky top-3 space-y-3.5 rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded-md px-2 py-0.5 font-mono text-[11px] font-bold text-white"
                      style={{ backgroundColor: STATE_KIND_META[activeState.kind].accentHex }}
                    >
                      {activeState.code}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        ACTOR_META[activeState.actor].badgeClass
                      }`}
                    >
                      {ACTOR_META[activeState.actor].label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        STATE_KIND_META[activeState.kind].badgeClass
                      }`}
                    >
                      {STATE_KIND_META[activeState.kind].label}
                    </span>
                  </div>
                  <ProvenanceBadge provenance={activeState.provenance} compact />
                </div>

                <div>
                  <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                    {activeState.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    <SpecRichText
                      text={activeState.detail}
                      contextEntityId={activeState.relatedEntityId}
                    />
                  </p>
                </div>

                {/* Live Register & Log Mutations */}
                <div className="rounded-lg border border-slate-200/90 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-slate-950/70">
                  <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>Registers, Queues &amp; Logs Mutated in {activeState.code}</span>
                  </div>
                  <ul className="space-y-1.5">
                    {activeState.registerOrLogEffects.map((effect, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5 font-mono text-[11px] leading-snug text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>
                          <SpecRichText
                            text={effect}
                            contextEntityId={activeState.relatedEntityId}
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Interactive Outgoing Transitions */}
                {outgoingTransitions.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Outgoing Transitions (Click to Step)
                    </div>
                    <div className="space-y-1.5">
                      {outgoingTransitions.map((tr, idx) => {
                        const target = stateById.get(tr.toStateId);
                        if (!target) return null;
                        const isLoop = Boolean(tr.isFailureLoopback);
                        return (
                          <button
                            key={`${tr.toStateId}-${idx}`}
                            type="button"
                            onClick={() => navigateToState(tr.toStateId, tr)}
                            className={`flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                              isLoop
                                ? 'border-dashed border-rose-400/80 bg-rose-50/75 text-rose-950 hover:bg-rose-100 dark:border-rose-500/50 dark:bg-rose-950/35 dark:text-rose-100 dark:hover:bg-rose-950/65'
                                : 'border-slate-200 bg-white text-slate-800 hover:border-blue-400 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:hover:border-blue-500 dark:hover:bg-blue-950/40'
                            }`}
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-bold">
                                <span>
                                  {isLoop ? '↺ Fault Loopback →' : '→ Next:'} {target.code}{' '}
                                  {target.title}
                                </span>
                              </div>
                              <div className="text-[11px] leading-snug opacity-85">
                                <SpecRichText
                                  text={tr.trigger}
                                  hoverOnly
                                  contextEntityId={target.relatedEntityId}
                                />
                              </div>
                            </div>
                            <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-70" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Hoverable Requirement ID Pills */}
                {activeState.requirementIds.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Normative Requirement IDs
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeState.requirementIds.map((reqId) => (
                        <span
                          key={reqId}
                          className="inline-flex items-center rounded-md border border-violet-500/35 bg-violet-50/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-violet-800 dark:border-violet-400/35 dark:bg-violet-950/50 dark:text-violet-200"
                        >
                          <SpecRichText
                            text={reqId}
                            contextEntityId={activeState.relatedEntityId}
                          />
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Jump to 3D Block & Launch Guided Flow */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                  {activeState.relatedEntityId ? (
                    <button
                      type="button"
                      onClick={() => onNavigateToEntity(activeState.relatedEntityId!)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
                    >
                      <Layers className="h-3.5 w-3.5 shrink-0" />
                      <span>Jump to 3D Block</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  ) : (
                    <span />
                  )}

                  {workbench.relatedFlowIds && workbench.relatedFlowIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onStartFlow(workbench.relatedFlowIds![0])}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50"
                    >
                      <GitBranch className="h-3.5 w-3.5 shrink-0" />
                      <span>Run 3D Protocol Flow</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SpecLogStateMachineView;
