import { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Binary,
  CheckCircle2,
  Cpu,
  Filter,
  GitBranch,
  Layers,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import type {
  CommandCompletionField,
  CommandDwordDefinition,
  CommandDwordField,
  CommandNegativeTesterWorkbench,
  CommandTestVector,
  CommandTestVectorCategory,
  CommandTestVectorOutcome,
  PipelineStageStatus,
  SpecProvenance,
} from '../../schema/atlas';
import { CopyButton } from '../shell/CopyButton';
import { SpecRichText } from '../shell/SpecRichText';
import { ProvenanceBadge, type WorkbenchViewProps } from './ProvenanceBadge';

const CATEGORY_META: Record<
  CommandTestVectorCategory,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  'valid-baseline': {
    label: 'Valid',
    shortLabel: 'Valid',
    badgeClass:
      'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200',
  },
  'boundary-violation': {
    label: 'Boundary & DMA',
    shortLabel: 'Boundary',
    badgeClass:
      'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200',
  },
  'alignment-rmw': {
    label: 'Alignment / RMW',
    shortLabel: 'Alignment',
    badgeClass:
      'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200',
  },
  'placement-error': {
    label: 'Placement (FDP)',
    shortLabel: 'Placement',
    badgeClass:
      'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200',
  },
  'state-sequence-error': {
    label: 'Sequence & ZNS',
    shortLabel: 'Sequence / ZNS',
    badgeClass:
      'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-200',
  },
  'fault-injection': {
    label: 'Fault Injection',
    shortLabel: 'Fault Inj',
    badgeClass:
      'border-fuchsia-500/35 bg-fuchsia-500/10 text-fuchsia-700 dark:border-fuchsia-400/35 dark:bg-fuchsia-500/15 dark:text-fuchsia-200',
  },
};

const OUTCOME_META: Record<
  CommandTestVectorOutcome,
  {
    shortBadge: string;
    cardRing: string;
    pillClass: string;
    accentHex: string;
  }
> = {
  pass: {
    shortBadge: 'PASS',
    cardRing: 'border-emerald-500/60 bg-emerald-50/70 dark:border-emerald-400/55 dark:bg-emerald-950/35',
    pillClass:
      'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-200',
    accentHex: '#10B981',
  },
  'pass-with-warning': {
    shortBadge: 'PASS · PENALTY/LOG',
    cardRing: 'border-amber-500/65 bg-amber-50/70 dark:border-amber-400/55 dark:bg-amber-950/35',
    pillClass:
      'border-amber-500/45 bg-amber-500/15 text-amber-900 dark:border-amber-400/45 dark:bg-amber-500/20 dark:text-amber-200',
    accentHex: '#F59E0B',
  },
  'abort-cqe': {
    shortBadge: 'ABORT CQE',
    cardRing: 'border-rose-500/65 bg-rose-50/70 dark:border-rose-400/55 dark:bg-rose-950/35',
    pillClass:
      'border-rose-500/45 bg-rose-500/15 text-rose-800 dark:border-rose-400/45 dark:bg-rose-500/20 dark:text-rose-200',
    accentHex: '#F43F5E',
  },
};

const CLI_HARNESS_PROVENANCE: SpecProvenance = {
  status: 'implementation-example',
  specName: 'Linux nvme-cli / io_uring_cmd & SPDK Host Harnesses',
  sectionRef: 'Host Passthrough Command Construction (Non-Normative)',
  sourceCitation:
    'NVMe Base 2.4 Sec. 4.1.1 wire SQE mapping expressed via common open-source host CLI/API validation tooling',
  implementationNote:
    'Exact host CLI flags, device nodes (/dev/nvme0n1, /dev/ng0n1), and SPDK raw SQE API calls depend on the host OS kernel and test-tooling version; the 64B SQE bits and 16B CQE status codes are normative.',
};

const ACRONYMS = new Set([
  'nvme',
  'ocp',
  'prp',
  'sgl',
  'dma',
  'sq',
  'cq',
  'fdp',
  'zns',
  'kv',
  'ftl',
  'spdk',
  'ruh',
  'io',
  'c0',
  'c1',
  'ssd',
  'pcie',
  'tlp',
  'aer',
  'cdq',
  'cmd',
]);

function humanizeEntityId(entityId: string): string {
  return entityId
    .split('-')
    .map((part) => {
      const low = part.toLowerCase();
      if (ACRONYMS.has(low)) return low.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function parseHexBigInt(raw: string | undefined): bigint {
  if (!raw) return 0n;
  const cleaned = raw.trim().replace(/^0x/i, '').replace(/h$/i, '');
  if (!/^[0-9a-fA-F]+$/.test(cleaned)) return 0n;
  try {
    return BigInt(`0x${cleaned}`);
  } catch {
    return 0n;
  }
}

function formatHexWidth(val: bigint, bitWidth: number): string {
  const mask = (1n << BigInt(Math.max(1, bitWidth))) - 1n;
  const masked = val & mask;
  const hexDigits = Math.max(1, Math.ceil(bitWidth / 4));
  return `0x${masked.toString(16).toUpperCase().padStart(hexDigits, '0')}`;
}

function formatBinaryWidth(val: bigint, bitWidth: number): string {
  const mask = (1n << BigInt(Math.max(1, bitWidth))) - 1n;
  const masked = val & mask;
  const str = masked.toString(2).padStart(bitWidth, '0');
  if (bitWidth <= 8) return str;
  // Group into 4-bit nibbles from LSB for crisp engineering readability
  const groups: string[] = [];
  for (let i = str.length; i > 0; i -= 4) {
    groups.unshift(str.slice(Math.max(0, i - 4), i));
  }
  return groups.join('_');
}

function packDwordHex(
  fields: Array<{ id: string; msb: number; lsb: number; defaultHex?: string }>,
  valueByFieldId: Record<string, string>,
): string {
  let acc = 0n;
  for (const field of fields) {
    const bitWidth = Math.max(1, field.msb - field.lsb + 1);
    const mask = (1n << BigInt(bitWidth)) - 1n;
    const raw = valueByFieldId[field.id] ?? field.defaultHex ?? '0x0';
    const val = parseHexBigInt(raw) & mask;
    acc |= val << BigInt(field.lsb);
  }
  return formatHexWidth(acc, 32);
}

interface SandboxEvaluation {
  active: boolean;
  notes: string[];
  projectedStatus?: {
    level: 'ok' | 'warn' | 'fail';
    label: string;
    detail: string;
  };
}

function evaluateInteractiveSandbox(
  baseVector: CommandTestVector,
  userOverrides: Record<string, string>,
  effectiveValues: Record<string, string>,
): SandboxEvaluation {
  const keys = Object.keys(userOverrides);
  if (keys.length === 0) {
    return { active: false, notes: [] };
  }

  const notes: string[] = [];
  const opc = parseHexBigInt(effectiveValues['cdw0-opc']);
  const psdt = parseHexBigInt(effectiveValues['cdw0-psdt']);
  const fua = parseHexBigInt(effectiveValues['cdw12-fua']);
  const dtype = parseHexBigInt(effectiveValues['cdw12-dtype']);
  const nlb = parseHexBigInt(effectiveValues['cdw12-nlb']);
  const prp2Off = parseHexBigInt(effectiveValues['cdw8-prp2-offset']);
  const dspec = parseHexBigInt(effectiveValues['cdw13-dspec']);

  let projectedStatus: SandboxEvaluation['projectedStatus'];

  if (psdt === 1n) {
    notes.push(
      'CDW0.PSDT = 01b (SGLs Used): DPTR (CDW6–CDW9) now carries a 128-bit SGL1 descriptor instead of PRP1/PRP2.',
    );
  } else if (userOverrides['cdw0-psdt'] !== undefined) {
    notes.push(
      'CDW0.PSDT = 00b (PRPs Used): DPTR carries 64-bit PRP1 (CDW6–CDW7) and 64-bit PRP2 (CDW8–CDW9).',
    );
  }

  if (userOverrides['cdw12-fua'] !== undefined) {
    notes.push(
      fua === 1n
        ? 'CDW12.FUA = 1b: Force Unit Access forces commit to non-volatile media before CQE posting.'
        : 'CDW12.FUA = 0b: Controller may complete write once committed to PLP-backed DRAM write cache.',
    );
  }

  if (userOverrides['cdw12-dtype'] !== undefined) {
    notes.push(
      dtype === 2n
        ? `CDW12.DTYPE = 2h (Data Placement / FDP): Controller routes write using CDW13.DSPEC PID=${formatHexWidth(dspec, 16)}.`
        : 'CDW12.DTYPE = 0h (No Directive): CDW13.DSPEC is ignored (FDP namespaces fall back to Placement Handle 0h).',
    );
  }

  if (opc === 0x01n) {
    const transferBlocks = nlb + 1n;
    const transferKiB = transferBlocks * 4n;
    if (transferBlocks > 128n) {
      projectedStatus = {
        level: 'fail',
        label: 'MDTS Boundary Triggered -> SCT=0h, SC=02h (Invalid Field in Command)',
        detail: `NLB=${formatHexWidth(nlb, 16)} requests ${transferBlocks.toString()} LBAs (${transferKiB.toString()} KiB), exceeding a 512 KiB MDTS=7 limit (NVMe Base 2.4 Fig. 338 Byte 77).`,
      };
    } else if (psdt === 0n && transferBlocks === 2n && prp2Off !== 0n) {
      projectedStatus = {
        level: 'fail',
        label: 'PRP2 Direct Offset Triggered -> SCT=0h, SC=13h (PRP Offset Invalid)',
        detail: `8 KiB PRP transfer crosses 1 page boundary, so direct PRP2 Offset[11:2]=${formatHexWidth(prp2Off, 10)} violates NVMe Base 2.4 Sec. 4.3.1 (must be 0h).`,
      };
    } else if (psdt === 0n && transferBlocks === 1n && prp2Off !== 0n) {
      projectedStatus = {
        level: 'warn',
        label: 'Single-Page Transfer: PRP2 Is Reserved / Ignored',
        detail:
          'At NLB=0x0000 (4 KiB, PRP1 aligned), the transfer does not cross a page boundary — switch NLB to 0x0001 (8 KiB) to engage the direct PRP2 offset gate (SC=13h).',
      };
    } else if (baseVector.outcome === 'abort-cqe') {
      projectedStatus = {
        level: 'ok',
        label: 'Sandbox Override Cleared Baseline Fault Condition',
        detail:
          'Current interactive field overrides resolve the faulting condition from the baseline negative vector (reset overrides to restore normative abort case).',
      };
    }
  }

  return { active: true, notes, projectedStatus };
}

function getAdminFieldAnnotation(
  dwordIndex: number,
  effectiveValues: Record<string, string>,
): string | null {
  const opc = parseHexBigInt(effectiveValues['cdw0-opc']);
  if (opc !== 0x09n) return null;
  const cdw10 = parseHexBigInt(effectiveValues['cdw10-slba-lo']);
  const cdw11 = parseHexBigInt(effectiveValues['cdw11-slba-hi']);
  const cdw12Low = parseHexBigInt(effectiveValues['cdw12-nlb']);
  const fid = cdw10 & 0xffn;
  const sv = (cdw10 >> 31n) & 1n;

  if (dwordIndex === 10) {
    return `Set Features CDW10: SV[31]=${sv.toString()}b · FID[7:0]=${formatHexWidth(fid, 8)}`;
  }
  if (dwordIndex === 11) {
    if (fid === 0x1dn) {
      return `FID 1Dh CDW11: ENDGID[15:0]=${formatHexWidth(cdw11 & 0xffffn, 16)}`;
    }
    if (fid === 0xc0n) {
      return `OCP FID C0h CDW11: NUM[6:0]=${formatHexWidth(cdw11 & 0x7fn, 8)} (${(cdw11 & 0x7fn).toString()} pending entry)`;
    }
  }
  if (dwordIndex === 12 && fid === 0x1dn) {
    const fdpcidx = (cdw12Low >> 8n) & 0xffn;
    const fdpe = cdw12Low & 1n;
    return `FID 1Dh CDW12: FDPCIDX[15:8]=${formatHexWidth(fdpcidx, 8)} · FDPE[0]=${fdpe.toString()}b`;
  }
  return null;
}

interface ValidationPipelineSvgProps {
  stages: CommandTestVector['pipelineStages'];
  selectedStageIndex: number;
  onSelectStage: (idx: number) => void;
  theme: 'light' | 'dark';
  expectedCqe: CommandTestVector['expectedCqe'];
}

function ValidationPipelineSvg({
  stages,
  selectedStageIndex,
  onSelectStage,
  theme,
  expectedCqe,
}: ValidationPipelineSvgProps) {
  const isDark = theme === 'dark';
  const count = Math.max(1, stages.length);
  const nodeW = 140;
  const nodeH = 68;
  const gapX = 28;
  const padX = 22;
  const padY = 24;
  const svgW = padX * 2 + count * nodeW + (count - 1) * gapX;
  const svgH = 148;

  const palette = (status: PipelineStageStatus) => {
    if (status === 'fail') {
      return {
        topFill: isDark ? '#3B0F1E' : '#FFF1F2',
        sideFill: isDark ? '#270A14' : '#FFE4E6',
        stroke: isDark ? '#FB7185' : '#E11D48',
        text: isDark ? '#FFE4E6' : '#881337',
        badgeFill: isDark ? '#9F1239' : '#E11D48',
        badgeLabel: 'ABORT',
      };
    }
    if (status === 'warn') {
      return {
        topFill: isDark ? '#352208' : '#FFFBEB',
        sideFill: isDark ? '#241705' : '#FEF3C7',
        stroke: isDark ? '#FBBF24' : '#D97706',
        text: isDark ? '#FEF3C7' : '#78350F',
        badgeFill: isDark ? '#B45309' : '#D97706',
        badgeLabel: 'WARN/LOG',
      };
    }
    return {
      topFill: isDark ? '#0B2922' : '#ECFDF5',
      sideFill: isDark ? '#071C17' : '#D1FAE5',
      stroke: isDark ? '#34D399' : '#059669',
      text: isDark ? '#D1FAE5' : '#064E3B',
      badgeFill: isDark ? '#047857' : '#059669',
      badgeLabel: 'PASS',
    };
  };

  const firstFailIdx = stages.findIndex((s) => s.status === 'fail');

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200/90 bg-slate-50/80 p-2 dark:border-slate-800 dark:bg-[#070C18]">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="h-auto w-full min-w-[660px]"
        role="img"
        aria-label="2.5D NVMe Command Validation Pipeline"
      >
        <defs>
          <pattern
            id="cmd-pipeline-grid"
            width="18"
            height="18"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 18 0 L 0 0 0 18"
              fill="none"
              stroke={isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.06)'}
              strokeWidth="0.8"
            />
          </pattern>
        </defs>

        <rect
          x="0"
          y="0"
          width={svgW}
          height={svgH}
          rx="10"
          fill="url(#cmd-pipeline-grid)"
        />

        {/* Connector tracks between 2.5D hardware blocks */}
        {stages.map((stage, idx) => {
          if (idx === stages.length - 1) return null;
          const x1 = padX + idx * (nodeW + gapX) + nodeW;
          const x2 = x1 + gapX;
          const y = padY + nodeH / 2;
          const next = stages[idx + 1];
          const isFaultLink = stage.status === 'fail' || next.status === 'fail';
          const isWarnLink = !isFaultLink && (stage.status === 'warn' || next.status === 'warn');
          const stroke = isFaultLink
            ? isDark
              ? '#FB7185'
              : '#E11D48'
            : isWarnLink
              ? isDark
                ? '#FBBF24'
                : '#D97706'
              : isDark
                ? '#38BDF8'
                : '#0284C7';
          const skippedAfterFail = firstFailIdx !== -1 && idx >= firstFailIdx && idx < stages.length - 2;

          return (
            <g key={`link-${idx}`}>
              <line
                x1={x1}
                y1={y}
                x2={x2}
                y2={y}
                stroke={stroke}
                strokeWidth={skippedAfterFail ? 1.5 : 2.5}
                strokeOpacity={skippedAfterFail ? 0.35 : 0.9}
                strokeDasharray={skippedAfterFail ? '3 4' : '6 4'}
                className={skippedAfterFail ? '' : 'iso-packet-pulse'}
              />
              <polygon
                points={`${x2 - 1},${y} ${x2 - 7},${y - 4} ${x2 - 7},${y + 4}`}
                fill={stroke}
                fillOpacity={skippedAfterFail ? 0.4 : 0.95}
              />
            </g>
          );
        })}

        {/* Direct abort loopback arc from first failing stage straight to CQE */}
        {firstFailIdx !== -1 && firstFailIdx < stages.length - 1 && (
          <g>
            {(() => {
              const startX = padX + firstFailIdx * (nodeW + gapX) + nodeW / 2;
              const endX = padX + (stages.length - 1) * (nodeW + gapX) + nodeW / 2;
              const baseY = padY + nodeH + 10;
              const arcY = svgH - 14;
              const color = isDark ? '#FB7185' : '#E11D48';
              return (
                <>
                  <path
                    d={`M ${startX} ${baseY} C ${startX} ${arcY}, ${endX} ${arcY}, ${endX} ${baseY}`}
                    fill="none"
                    stroke={color}
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    className="iso-packet-pulse"
                  />
                  <rect
                    x={(startX + endX) / 2 - 74}
                    y={arcY - 12}
                    width="148"
                    height="17"
                    rx="8"
                    fill={isDark ? '#4C0519' : '#FFE4E6'}
                    stroke={color}
                    strokeWidth="1"
                  />
                  <text
                    x={(startX + endX) / 2}
                    y={arcY}
                    textAnchor="middle"
                    fontSize="9"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                    fill={isDark ? '#FECDD3' : '#9F1239'}
                  >
                    SHORT-CIRCUIT → SC={expectedCqe.scHex}
                  </text>
                </>
              );
            })()}
          </g>
        )}

        {/* 2.5D Extruded Pipeline Stage Blocks */}
        {stages.map((stage, idx) => {
          const x = padX + idx * (nodeW + gapX);
          const y = padY;
          const depth = 7;
          const pal = palette(stage.status);
          const isSelected = idx === selectedStageIndex;
          const words = stage.stage.split(' ');
          const line1 = words.slice(0, Math.ceil(words.length / 2)).join(' ');
          const line2 = words.slice(Math.ceil(words.length / 2)).join(' ');

          return (
            <g
              key={stage.stage}
              onClick={() => onSelectStage(idx)}
              style={{ cursor: 'pointer' }}
            >
              {/* 2.5D Bottom extrusion */}
              <polygon
                points={`${x},${y + nodeH} ${x + nodeW},${y + nodeH} ${x + nodeW - depth},${y + nodeH + depth} ${x - depth},${y + nodeH + depth}`}
                fill={pal.sideFill}
                stroke={pal.stroke}
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              {/* 2.5D Left extrusion */}
              <polygon
                points={`${x},${y} ${x},${y + nodeH} ${x - depth},${y + nodeH + depth} ${x - depth},${y + depth}`}
                fill={pal.sideFill}
                stroke={pal.stroke}
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              {/* Top face */}
              <rect
                x={x}
                y={y}
                width={nodeW}
                height={nodeH}
                rx="8"
                fill={pal.topFill}
                stroke={pal.stroke}
                strokeWidth={isSelected ? 2.4 : 1.3}
                className={
                  stage.status !== 'ok' && idx === firstFailIdx
                    ? 'iso-mutation-ring'
                    : ''
                }
              />

              {/* Stage index + status pill */}
              <text
                x={x + 9}
                y={y + 16}
                fontSize="9"
                fontFamily="var(--font-mono)"
                fontWeight="700"
                fill={isDark ? '#94A3B8' : '#64748B'}
              >
                STAGE {idx + 1}
              </text>
              <rect
                x={x + nodeW - 56}
                y={y + 6}
                width="48"
                height="14"
                rx="4"
                fill={pal.badgeFill}
              />
              <text
                x={x + nodeW - 32}
                y={y + 16}
                textAnchor="middle"
                fontSize="8"
                fontFamily="var(--font-mono)"
                fontWeight="700"
                fill="#FFFFFF"
              >
                {pal.badgeLabel}
              </text>

              {/* Stage title */}
              <text
                x={x + 9}
                y={y + 38}
                fontSize="10.5"
                fontFamily="var(--font-sans)"
                fontWeight="700"
                fill={pal.text}
              >
                {line1}
              </text>
              {line2 && (
                <text
                  x={x + 9}
                  y={y + 53}
                  fontSize="10"
                  fontFamily="var(--font-sans)"
                  fontWeight="600"
                  fill={pal.text}
                  fillOpacity="0.88"
                >
                  {line2}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function CommandNegativeTesterView({
  workbench,
  theme,
  stackProfile,
  onNavigateToEntity,
  onStartFlow,
}: WorkbenchViewProps<CommandNegativeTesterWorkbench>) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | CommandTestVectorCategory>('all');
  const [selectedVectorId, setSelectedVectorId] = useState<string>(
    workbench.testVectors[0]?.id ?? '',
  );
  const [userOverrides, setUserOverrides] = useState<Record<string, string>>({});
  const [selectedSqeFieldId, setSelectedSqeFieldId] = useState<string | null>(null);
  const [selectedCqeFieldId, setSelectedCqeFieldId] = useState<string | null>('cqe-dw3-sc');
  const [selectedStageIndex, setSelectedStageIndex] = useState<number>(0);
  const [showCompactDwords, setShowCompactDwords] = useState<boolean>(false);

  // Resolve active Custom Stack sync rules
  const matchedSyncRules = useMemo(() => {
    if (!stackProfile || !workbench.stackSyncRules) return [];
    const selectedByLayer = new Map(
      stackProfile.selectedOptions.map((item) => [item.layer.id, item.option.id]),
    );
    return workbench.stackSyncRules.filter(
      (rule) => selectedByLayer.get(rule.layerId) === rule.optionId,
    );
  }, [stackProfile, workbench.stackSyncRules]);

  const syncedHarnessTag = useMemo(() => {
    const harnessRule = matchedSyncRules.find((r) => r.applyModeId.startsWith('harness:'));
    if (!harnessRule) return null;
    return harnessRule.applyModeId === 'harness:spdk-pmd'
      ? 'SPDK Userspace PMD'
      : harnessRule.applyModeId === 'harness:io-uring-cmd'
        ? 'io_uring_cmd Passthrough'
        : harnessRule.optionId;
  }, [matchedSyncRules]);

  // Apply Custom Stack sync automatically when stackProfile changes
  useEffect(() => {
    if (matchedSyncRules.length === 0) return;

    const vectorRule = matchedSyncRules.find((rule) =>
      workbench.testVectors.some((tv) => tv.id === rule.applyModeId),
    );
    if (vectorRule) {
      setSelectedVectorId(vectorRule.applyModeId);
      setCategoryFilter('all');
    }

    const sglRule = matchedSyncRules.find((rule) => rule.applyModeId === 'psdt:sgl');
    if (sglRule) {
      setUserOverrides({ 'cdw0-psdt': '0x1' });
    } else {
      setUserOverrides({});
    }
  }, [matchedSyncRules, workbench.testVectors]);

  const activeVector = useMemo<CommandTestVector | undefined>(
    () =>
      workbench.testVectors.find((tv) => tv.id === selectedVectorId) ??
      workbench.testVectors[0],
    [workbench.testVectors, selectedVectorId],
  );

  // Sync stage selection to the first failing/warning stage when switching test vectors
  useEffect(() => {
    if (!activeVector) return;
    const focusIdx = activeVector.pipelineStages.findIndex(
      (s) => s.status === 'fail' || s.status === 'warn',
    );
    setSelectedStageIndex(focusIdx >= 0 ? focusIdx : activeVector.pipelineStages.length - 1);

    // Highlight first overridden field in SQE inspector
    const overrideKeys = Object.keys(activeVector.sqeOverrides);
    const interestingKey =
      overrideKeys.find(
        (k) =>
          k.includes('prp2-offset') ||
          k.includes('dspec') ||
          k.includes('dtype') ||
          k.includes('nlb') ||
          k.includes('slba-lo'),
      ) ?? overrideKeys[0];
    setSelectedSqeFieldId(interestingKey ?? 'cdw0-opc');
  }, [activeVector]);

  const availableCategories = useMemo(() => {
    const counts = new Map<CommandTestVectorCategory, number>();
    for (const tv of workbench.testVectors) {
      counts.set(tv.category, (counts.get(tv.category) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [workbench.testVectors]);

  const filteredVectors = useMemo(() => {
    if (categoryFilter === 'all') return workbench.testVectors;
    return workbench.testVectors.filter((tv) => tv.category === categoryFilter);
  }, [workbench.testVectors, categoryFilter]);

  const sortedCommandDwords = useMemo(
    () => [...workbench.commandDwords].sort((a, b) => a.dwordIndex - b.dwordIndex),
    [workbench.commandDwords],
  );

  const sqeFieldById = useMemo(() => {
    const map = new Map<string, { field: CommandDwordField; dword: CommandDwordDefinition }>();
    for (const dw of sortedCommandDwords) {
      for (const f of dw.fields) {
        map.set(f.id, { field: f, dword: dw });
      }
    }
    return map;
  }, [sortedCommandDwords]);

  // Effective SQE field hex values (defaults -> vector overrides -> interactive sandbox overrides)
  const effectiveSqeValues = useMemo(() => {
    const values: Record<string, string> = {};
    for (const dw of sortedCommandDwords) {
      for (const f of dw.fields) {
        values[f.id] = f.defaultHex;
      }
    }
    if (activeVector) {
      for (const [k, v] of Object.entries(activeVector.sqeOverrides)) {
        values[k] = v;
      }
    }
    for (const [k, v] of Object.entries(userOverrides)) {
      values[k] = v;
    }
    return values;
  }, [sortedCommandDwords, activeVector, userOverrides]);

  const sandboxEval = useMemo(
    () =>
      activeVector
        ? evaluateInteractiveSandbox(activeVector, userOverrides, effectiveSqeValues)
        : { active: false, notes: [] },
    [activeVector, userOverrides, effectiveSqeValues],
  );

  // Visible dwords in compact vs full 64-byte view
  const visibleDwords = useMemo(() => {
    if (!showCompactDwords) return sortedCommandDwords;
    return sortedCommandDwords.filter((dw) => {
      if (dw.dwordIndex === 0 || dw.dwordIndex === 1 || dw.dwordIndex === 12) return true;
      return dw.fields.some(
        (f) =>
          (activeVector && activeVector.sqeOverrides[f.id] !== undefined) ||
          userOverrides[f.id] !== undefined,
      );
    });
  }, [sortedCommandDwords, showCompactDwords, activeVector, userOverrides]);

  // Group CQE fields by dwordIndex (DW0..DW3)
  const cqeDwords = useMemo(() => {
    const groups = new Map<number, CommandCompletionField[]>();
    for (const cf of workbench.completionFields) {
      const list = groups.get(cf.dwordIndex) ?? [];
      list.push(cf);
      groups.set(cf.dwordIndex, list);
    }
    return [0, 1, 2, 3].map((dwIdx) => ({
      dwordIndex: dwIdx,
      fields: (groups.get(dwIdx) ?? []).sort((a, b) => b.msb - a.msb),
    }));
  }, [workbench.completionFields]);

  // Compute live CQE field values from activeVector.expectedCqe + SQE CID/OPC
  const cqeValueByFieldId = useMemo(() => {
    const cqe = activeVector?.expectedCqe;
    const isAdmin = parseHexBigInt(effectiveSqeValues['cdw0-opc']) === 0x09n;
    const cidHex = effectiveSqeValues['cdw0-cid'] ?? '0x0042';
    const isAbort = activeVector?.outcome === 'abort-cqe';
    return {
      'cqe-dw0-cs': '0x00000000',
      'cqe-dw1-cs': '0x00000000',
      'cqe-dw2-sqid': isAdmin ? '0x0000' : '0x0001',
      'cqe-dw2-sqhd': isAdmin ? '0x0004' : '0x0018',
      'cqe-dw3-dnr': cqe ? `0x${cqe.dnr}` : '0x0',
      'cqe-dw3-m': isAbort ? '0x1' : '0x0',
      'cqe-dw3-crd': '0x0',
      'cqe-dw3-sct': cqe?.sctHex ?? '0x0',
      'cqe-dw3-sc': cqe?.scHex ?? '0x00',
      'cqe-dw3-p': cqe ? `0x${cqe.phaseBit}` : '0x1',
      'cqe-dw3-cid': cidHex,
    } as Record<string, string>;
  }, [activeVector, effectiveSqeValues]);

  const selectedSqeDetail = selectedSqeFieldId
    ? sqeFieldById.get(selectedSqeFieldId) ?? null
    : null;

  const selectedCqeDetail = useMemo(
    () =>
      workbench.completionFields.find((f) => f.id === selectedCqeFieldId) ??
      workbench.completionFields[workbench.completionFields.length - 1] ??
      null,
    [workbench.completionFields, selectedCqeFieldId],
  );

  const toggleOverride = (fieldId: string, nextValue: string) => {
    setSelectedSqeFieldId(fieldId);
    setUserOverrides((prev) => {
      const baseVal =
        activeVector?.sqeOverrides[fieldId] ??
        sqeFieldById.get(fieldId)?.field.defaultHex ??
        '0x0';
      if (parseHexBigInt(nextValue) === parseHexBigInt(baseVal)) {
        const copy = { ...prev };
        delete copy[fieldId];
        return copy;
      }
      return { ...prev, [fieldId]: nextValue };
    });
  };

  if (!activeVector) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        No command validation test vectors registered.
      </div>
    );
  }

  const outcomeMeta = OUTCOME_META[activeVector.outcome];
  const isSglMode = parseHexBigInt(effectiveSqeValues['cdw0-psdt']) !== 0n;
  const isFuaOn = parseHexBigInt(effectiveSqeValues['cdw12-fua']) === 1n;
  const currentDtype = parseHexBigInt(effectiveSqeValues['cdw12-dtype']);
  const currentNlb = parseHexBigInt(effectiveSqeValues['cdw12-nlb']);
  const currentPrp2Off = parseHexBigInt(effectiveSqeValues['cdw8-prp2-offset']);
  const activeStage =
    activeVector.pipelineStages[selectedStageIndex] ?? activeVector.pipelineStages[0];

  return (
    <div
      data-workbench-view="command-negative-tester"
      className="mx-auto max-w-[1640px] space-y-4"
    >
      {/* =================================================================== */}
      {/* TOP BAR: Filterable Firmware Validation Test Vector Picker          */}
      {/* =================================================================== */}
      <section className="rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#0B1222]/95">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              <Filter className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Firmware Validation Test Vectors ({workbench.testVectors.length})</span>
            </span>

            {/* Category filter pills */}
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`cursor-pointer rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-semibold transition ${
                  categoryFilter === 'all'
                    ? 'border-sky-500 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-slate-950'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600'
                }`}
              >
                All ({workbench.testVectors.length})
              </button>
              {availableCategories.map(([cat, count]) => {
                const meta = CATEGORY_META[cat];
                const isSelected = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`cursor-pointer rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-semibold transition ${
                      isSelected
                        ? 'border-sky-500 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-slate-950'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    {meta.shortLabel} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {matchedSyncRules.length > 0 && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-800 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-200">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>
                Stack Synced: {matchedSyncRules.map((r) => r.optionId).join(' · ')}
              </span>
            </div>
          )}
        </div>

        {/* Test vector card grid */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredVectors.map((tv) => {
            const isSelected = tv.id === activeVector.id;
            const tvOutcome = OUTCOME_META[tv.outcome];
            const catMeta = CATEGORY_META[tv.category];
            const isZns = tv.expectedCqe.sctHex.toLowerCase() === '0x1';
            const overrideEntries = Object.entries(tv.sqeOverrides)
              .filter(
                ([k]) =>
                  !k.endsWith('-cid') && !k.endsWith('-pba-lo') && !k.endsWith('-pba-hi'),
              )
              .slice(0, 3);

            return (
              <button
                key={tv.id}
                type="button"
                data-test-vector-id={tv.id}
                onClick={() => {
                  setSelectedVectorId(tv.id);
                  setUserOverrides({});
                }}
                className={`group flex cursor-pointer flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                  isSelected
                    ? `${tvOutcome.cardRing} ring-2 ring-sky-500/30 dark:ring-sky-400/30`
                    : 'border-slate-200/90 bg-slate-50/55 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700 dark:hover:bg-slate-900'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase ${tvOutcome.pillClass}`}
                    >
                      {tv.outcome === 'pass' ? (
                        <CheckCircle2 className="h-2.5 w-2.5" />
                      ) : tv.outcome === 'pass-with-warning' ? (
                        <AlertTriangle className="h-2.5 w-2.5" />
                      ) : (
                        <AlertOctagon className="h-2.5 w-2.5" />
                      )}
                      <span>
                        {tvOutcome.shortBadge} · {tv.expectedCqe.scHex}
                      </span>
                    </span>

                    <div className="flex items-center gap-1">
                      {isZns && (
                        <span className="rounded border border-violet-500/40 bg-violet-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-violet-700 dark:text-violet-200">
                          ZNS
                        </span>
                      )}
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold ${catMeta.badgeClass}`}
                      >
                        {catMeta.shortLabel}
                      </span>
                    </div>
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-[12px] font-semibold leading-snug text-slate-900 dark:text-slate-100">
                    {tv.title}
                  </p>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-slate-200/70 pt-1.5 dark:border-slate-800/80">
                  {overrideEntries.map(([fieldId, hexVal]) => {
                    const fMeta = sqeFieldById.get(fieldId)?.field;
                    return (
                      <span
                        key={fieldId}
                        className="rounded bg-slate-200/75 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {fMeta?.name ?? fieldId}={hexVal}
                      </span>
                    );
                  })}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* =================================================================== */}
      {/* MAIN SPLIT GRID: Left 64B SQE Bit-Grid | Right 2.5D Pipeline + CQE  */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* LEFT COLUMN (7 cols): Interactive 64-Byte SQE (CDW0..CDW15) Bit-Grid */}
        <section className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#0B1222]/95 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Binary className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  64-Byte Submission Queue Entry (SQE · CDW0–CDW15)
                </h3>
                <p className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                  32-bit MSB → LSB field packing · Click any bitfield to inspect spec rules & provenance
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowCompactDwords((v) => !v)}
                className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {showCompactDwords
                  ? `Show All 16 Dwords (${sortedCommandDwords.length})`
                  : 'Mutated Dwords Only'}
              </button>
              <ProvenanceBadge provenance={workbench.provenance} compact />
            </div>
          </div>

          {/* Interactive Bit-Override Sandbox Controls */}
          <div className="rounded-xl border border-sky-500/25 bg-sky-50/60 p-2.5 dark:border-sky-400/25 dark:bg-sky-950/25">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-sky-800 dark:text-sky-200">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Interactive Bit-Packing Explorer</span>
              </div>
              {sandboxEval.active && (
                <button
                  type="button"
                  onClick={() => setUserOverrides({})}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-sky-500/40 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-800 transition hover:bg-sky-100 dark:border-sky-400/40 dark:bg-slate-900 dark:text-sky-200 dark:hover:bg-sky-950"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  <span>Reset Overrides</span>
                </button>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              {/* PSDT toggle */}
              <div className="flex items-center gap-1 rounded-lg border border-slate-200/90 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900">
                <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  PSDT:
                </span>
                <button
                  type="button"
                  onClick={() => toggleOverride('cdw0-psdt', '0x0')}
                  className={`cursor-pointer rounded px-1.5 py-0.5 font-mono text-[10px] font-bold transition ${
                    !isSglMode
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  00b PRP
                </button>
                <button
                  type="button"
                  onClick={() => toggleOverride('cdw0-psdt', '0x1')}
                  className={`cursor-pointer rounded px-1.5 py-0.5 font-mono text-[10px] font-bold transition ${
                    isSglMode
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  01b SGL
                </button>
              </div>

              {/* FUA toggle */}
              <button
                type="button"
                onClick={() => toggleOverride('cdw12-fua', isFuaOn ? '0x0' : '0x1')}
                className={`cursor-pointer rounded-lg border px-2 py-1 font-mono text-[10px] font-bold transition ${
                  isFuaOn
                    ? 'border-cyan-500 bg-cyan-600 text-white'
                    : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                FUA: {isFuaOn ? '1b (Media)' : '0b (Cache)'}
              </button>

              {/* DTYPE toggle */}
              <button
                type="button"
                onClick={() =>
                  toggleOverride('cdw12-dtype', currentDtype === 2n ? '0x0' : '0x2')
                }
                className={`cursor-pointer rounded-lg border px-2 py-1 font-mono text-[10px] font-bold transition ${
                  currentDtype === 2n
                    ? 'border-sky-500 bg-sky-600 text-white'
                    : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                DTYPE: {currentDtype === 2n ? '2h (FDP)' : '0h (None)'}
              </button>

              {/* NLB selector */}
              <div className="flex items-center gap-1 rounded-lg border border-slate-200/90 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900">
                <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  NLB:
                </span>
                {(
                  [
                    ['0x0000', '4K'],
                    ['0x0001', '8K'],
                    ['0x0003', '16K'],
                    ['0x0080', '>MDTS'],
                  ] as const
                ).map(([hex, label]) => {
                  const active = currentNlb === parseHexBigInt(hex);
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => toggleOverride('cdw12-nlb', hex)}
                      className={`cursor-pointer rounded px-1.5 py-0.5 font-mono text-[10px] font-bold transition ${
                        active
                          ? hex === '0x0080'
                            ? 'bg-rose-600 text-white'
                            : 'bg-sky-600 text-white'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* PRP2 Offset toggle */}
              <button
                type="button"
                onClick={() =>
                  toggleOverride('cdw8-prp2-offset', currentPrp2Off !== 0n ? '0x000' : '0x010')
                }
                className={`cursor-pointer rounded-lg border px-2 py-1 font-mono text-[10px] font-bold transition ${
                  currentPrp2Off !== 0n
                    ? 'border-rose-500 bg-rose-600 text-white'
                    : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                PRP2 Off: {currentPrp2Off !== 0n ? '0x040B (FAULT)' : '0x000 (OK)'}
              </button>
            </div>

            {sandboxEval.active && (
              <div className="mt-2 space-y-1.5 border-t border-sky-500/20 pt-2 text-[11px]">
                {sandboxEval.projectedStatus && (
                  <div
                    className={`rounded-lg border px-2.5 py-1.5 font-mono text-[10.5px] ${
                      sandboxEval.projectedStatus.level === 'fail'
                        ? 'border-rose-500/45 bg-rose-500/12 text-rose-800 dark:text-rose-200'
                        : sandboxEval.projectedStatus.level === 'warn'
                          ? 'border-amber-500/45 bg-amber-500/12 text-amber-900 dark:text-amber-200'
                          : 'border-emerald-500/45 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                    }`}
                  >
                    <div className="font-bold">{sandboxEval.projectedStatus.label}</div>
                    <div className="mt-0.5 font-sans text-[11px] opacity-90">
                      {sandboxEval.projectedStatus.detail}
                    </div>
                  </div>
                )}
                {sandboxEval.notes.map((n, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-1.5 text-[11px] text-sky-900 dark:text-sky-100"
                  >
                    <Zap className="mt-0.5 h-3 w-3 shrink-0 text-sky-600 dark:text-sky-400" />
                    <span>{n}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 16-Dword Visual MSB -> LSB Bit Grid */}
          <div className="space-y-1.5">
            {/* Bit ruler header */}
            <div className="hidden items-center gap-2 px-2 font-mono text-[9.5px] font-semibold text-slate-400 sm:flex">
              <span className="w-[74px] shrink-0">DWORD</span>
              <span className="w-[82px] shrink-0">PACKED HEX</span>
              <div className="flex flex-1 justify-between">
                <span>BIT 31 (MSB)</span>
                <span>23</span>
                <span>15</span>
                <span>7</span>
                <span>BIT 0 (LSB)</span>
              </div>
            </div>

            {visibleDwords.map((dw) => {
              const sortedFields = [...dw.fields].sort((a, b) => b.msb - a.msb);
              const packedHex = packDwordHex(sortedFields, effectiveSqeValues);
              const adminNote = getAdminFieldAnnotation(dw.dwordIndex, effectiveSqeValues);
              const isDptrDword = dw.dwordIndex >= 6 && dw.dwordIndex <= 9;

              return (
                <div
                  key={dw.dwordIndex}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-1.5 dark:border-slate-800/90 dark:bg-slate-900/50"
                >
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                    {/* Dword index & byte range */}
                    <div className="flex items-center justify-between gap-2 sm:w-[162px] sm:shrink-0 sm:justify-start">
                      <span
                        title={dw.label}
                        className="inline-flex w-[66px] shrink-0 items-center justify-center rounded bg-slate-200/85 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-100"
                      >
                        CDW{dw.dwordIndex}
                      </span>
                      <span className="font-mono text-[10.5px] font-semibold tabular-nums text-blue-700 dark:text-cyan-300">
                        {packedHex}
                      </span>
                    </div>

                    {/* Proportional 32-bit MSB -> LSB Strip */}
                    <div className="flex flex-1 flex-wrap gap-1 sm:flex-nowrap">
                      {sortedFields.map((field) => {
                        const span = Math.max(1, field.msb - field.lsb + 1);
                        const valHex = effectiveSqeValues[field.id] ?? field.defaultHex;
                        const isVectorMutated =
                          activeVector.sqeOverrides[field.id] !== undefined &&
                          parseHexBigInt(activeVector.sqeOverrides[field.id]) !==
                            parseHexBigInt(field.defaultHex);
                        const isUserMutated = userOverrides[field.id] !== undefined;
                        const isSelected = selectedSqeFieldId === field.id;

                        const isFaultField =
                          (isVectorMutated && activeVector.outcome === 'abort-cqe') ||
                          (field.id === 'cdw8-prp2-offset' &&
                            parseHexBigInt(valHex) !== 0n &&
                            !isSglMode) ||
                          (field.id === 'cdw12-nlb' &&
                            parseHexBigInt(effectiveSqeValues['cdw0-opc']) === 0x01n &&
                            parseHexBigInt(valHex) >= 0x80n);

                        const isWarnField =
                          !isFaultField &&
                          isVectorMutated &&
                          activeVector.outcome === 'pass-with-warning';

                        const isCyanHighlight =
                          !isFaultField && !isWarnField && (isVectorMutated || isUserMutated);

                        const bitLabel =
                          field.msb === field.lsb
                            ? `[${field.lsb}]`
                            : `[${field.msb}:${field.lsb}]`;

                        // Dynamic SGL label annotation when PSDT=01b/10b
                        const displayName =
                          isSglMode && isDptrDword
                            ? dw.dwordIndex === 6
                              ? field.lsb === 12
                                ? 'SGL1 Addr[31:12]'
                                : field.name.replace('PRP1', 'SGL1')
                              : dw.dwordIndex === 7
                                ? 'SGL1 Addr[63:32]'
                                : dw.dwordIndex === 8
                                  ? field.lsb === 12
                                    ? 'SGL1 Len[31:12]'
                                    : field.name.replace('PRP2', 'SGL1')
                                  : 'SGL1 Type/Rsvd'
                            : field.name;

                        let cellStyle =
                          'border-slate-200/90 bg-white text-slate-800 hover:border-slate-300 dark:border-slate-700/80 dark:bg-[#0D1528] dark:text-slate-100 dark:hover:border-slate-600';
                        if (isFaultField) {
                          cellStyle =
                            'border-rose-500 bg-rose-500/15 text-rose-950 shadow-[0_0_10px_rgba(244,63,94,0.28)] dark:border-rose-400 dark:bg-rose-500/20 dark:text-rose-100';
                        } else if (isWarnField) {
                          cellStyle =
                            'border-amber-500 bg-amber-500/15 text-amber-950 shadow-[0_0_10px_rgba(245,158,11,0.24)] dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-100';
                        } else if (isCyanHighlight) {
                          cellStyle =
                            'border-cyan-500 bg-cyan-500/15 text-cyan-950 shadow-[0_0_10px_rgba(6,182,212,0.24)] dark:border-cyan-400 dark:bg-cyan-500/20 dark:text-cyan-100';
                        }

                        return (
                          <button
                            key={field.id}
                            type="button"
                            onClick={() => setSelectedSqeFieldId(field.id)}
                            style={{ flexGrow: Math.max(2, span), flexBasis: `${Math.max(11, (span / 32) * 100)}%` }}
                            title={`${displayName} ${bitLabel} = ${valHex}`}
                            className={`flex min-w-[54px] cursor-pointer flex-col justify-between rounded-md border px-1.5 py-1 text-left transition ${cellStyle} ${
                              isSelected
                                ? 'ring-2 ring-blue-500/75 dark:ring-cyan-400/75'
                                : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate font-mono text-[9.5px] font-bold">
                                {displayName}
                              </span>
                              <span className="shrink-0 font-mono text-[8.5px] opacity-70">
                                {bitLabel}
                              </span>
                            </div>
                            <span className="mt-0.5 truncate font-mono text-[10px] font-semibold tabular-nums opacity-95">
                              {valHex}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {adminNote && (
                    <div className="mt-1 flex items-center gap-1.5 pl-1 font-mono text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                      <ArrowRight className="h-3 w-3 shrink-0" />
                      <span>{adminNote}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Selected SQE Bitfield Inspector */}
          {selectedSqeDetail && (
            <div className="rounded-xl border border-blue-500/30 bg-blue-50/60 p-3 dark:border-cyan-400/30 dark:bg-slate-900/90">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-blue-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white dark:bg-cyan-500 dark:text-slate-950">
                    CDW{selectedSqeDetail.dword.dwordIndex} · [
                    {selectedSqeDetail.field.msb === selectedSqeDetail.field.lsb
                      ? selectedSqeDetail.field.lsb
                      : `${selectedSqeDetail.field.msb}:${selectedSqeDetail.field.lsb}`}
                    ]
                  </span>
                  <span className="font-display text-xs font-bold text-slate-900 dark:text-slate-100">
                    {selectedSqeDetail.field.name}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-blue-700 dark:text-cyan-300">
                    {effectiveSqeValues[selectedSqeDetail.field.id] ??
                      selectedSqeDetail.field.defaultHex}
                  </span>
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    bin:{' '}
                    {formatBinaryWidth(
                      parseHexBigInt(
                        effectiveSqeValues[selectedSqeDetail.field.id] ??
                          selectedSqeDetail.field.defaultHex,
                      ),
                      selectedSqeDetail.field.msb - selectedSqeDetail.field.lsb + 1,
                    )}
                  </span>
                </div>
                <ProvenanceBadge provenance={selectedSqeDetail.field.provenance} compact />
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-700 dark:text-slate-300">
                <SpecRichText text={selectedSqeDetail.field.description} />
              </p>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN (5 cols): Live 2.5D Validation Pipeline + 16B CQE + Side Effects */}
        <section className="flex flex-col gap-3.5 xl:col-span-5">
          {/* (A) Live 2.5D Validation Pipeline */}
          <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#0B1222]/95">
            <div className="mb-2.5 flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    2.5D Validation Gate Pipeline
                  </h3>
                </div>
                <p className="mt-0.5 text-[11.5px] font-medium text-slate-600 dark:text-slate-300">
                  {activeVector.title}
                </p>
              </div>
              <ProvenanceBadge provenance={activeVector.provenance} compact />
            </div>

            <ValidationPipelineSvg
              stages={activeVector.pipelineStages}
              selectedStageIndex={selectedStageIndex}
              onSelectStage={setSelectedStageIndex}
              theme={theme}
              expectedCqe={activeVector.expectedCqe}
            />

            {/* Selected stage callout */}
            {activeStage && (
              <div
                className={`mt-2.5 rounded-xl border p-2.5 ${
                  activeStage.status === 'fail'
                    ? 'border-rose-500/45 bg-rose-50/75 dark:border-rose-400/40 dark:bg-rose-950/35'
                    : activeStage.status === 'warn'
                      ? 'border-amber-500/45 bg-amber-50/75 dark:border-amber-400/40 dark:bg-amber-950/35'
                      : 'border-emerald-500/35 bg-emerald-50/65 dark:border-emerald-400/30 dark:bg-emerald-950/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                    Stage {selectedStageIndex + 1} · {activeStage.stage}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase ${
                      activeStage.status === 'fail'
                        ? 'bg-rose-600 text-white'
                        : activeStage.status === 'warn'
                          ? 'bg-amber-600 text-white'
                          : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {activeStage.status === 'fail'
                      ? 'Fault Trapped'
                      : activeStage.status === 'warn'
                        ? 'Silent Penalty / Event'
                        : 'Gate Passed'}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-700 dark:text-slate-200">
                  <SpecRichText text={activeStage.detail} />
                </p>
              </div>
            )}

            {/* Compact full 5-stage audit rail */}
            <ol className="mt-2.5 space-y-1">
              {activeVector.pipelineStages.map((st, idx) => {
                const isActive = idx === selectedStageIndex;
                return (
                  <li key={st.stage}>
                    <button
                      type="button"
                      onClick={() => setSelectedStageIndex(idx)}
                      className={`flex w-full cursor-pointer items-start gap-2 rounded-lg border px-2 py-1.5 text-left transition ${
                        isActive
                          ? 'border-sky-500/50 bg-sky-50/70 dark:border-sky-400/45 dark:bg-sky-950/35'
                          : 'border-transparent hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-800 dark:hover:bg-slate-900/60'
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full font-mono text-[9.5px] font-bold text-white ${
                          st.status === 'fail'
                            ? 'bg-rose-600'
                            : st.status === 'warn'
                              ? 'bg-amber-600'
                              : 'bg-emerald-600'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-[10.5px] font-bold text-slate-800 dark:text-slate-100">
                          {st.stage}
                        </div>
                        <p className="line-clamp-2 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                          <SpecRichText text={st.detail} hoverOnly />
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* (B) Expected 16-Byte CQE (DW0..DW3) Visual Bit Strip & Status Decode */}
          <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#0B1222]/95">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Expected 16-Byte CQE (DW0–DW3)
                </h3>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${outcomeMeta.pillClass}`}
              >
                SCT={activeVector.expectedCqe.sctHex} · SC={activeVector.expectedCqe.scHex} · DNR=
                {activeVector.expectedCqe.dnr}
              </span>
            </div>

            {/* Decoded Status Summary Strip */}
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200/80 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="font-mono text-[9.5px] uppercase text-slate-500 dark:text-slate-400">
                  SCT [27:25]
                </div>
                <div className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                  {activeVector.expectedCqe.sctHex}
                </div>
                <div className="truncate text-[10px] text-slate-600 dark:text-slate-300">
                  {activeVector.expectedCqe.sctName}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="font-mono text-[9.5px] uppercase text-slate-500 dark:text-slate-400">
                  SC [24:17]
                </div>
                <div
                  className={`font-mono text-xs font-bold ${
                    activeVector.outcome === 'abort-cqe'
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {activeVector.expectedCqe.scHex}
                </div>
                <div className="truncate text-[10px] text-slate-600 dark:text-slate-300">
                  {activeVector.expectedCqe.scName}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="font-mono text-[9.5px] uppercase text-slate-500 dark:text-slate-400">
                  DNR [31]
                </div>
                <div
                  className={`font-mono text-xs font-bold ${
                    activeVector.expectedCqe.dnr === 1
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {activeVector.expectedCqe.dnr}b
                </div>
                <div className="truncate text-[10px] text-slate-600 dark:text-slate-300">
                  {activeVector.expectedCqe.dnr === 1 ? 'Do Not Retry' : 'Cleared / Retry OK'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="font-mono text-[9.5px] uppercase text-slate-500 dark:text-slate-400">
                  Phase P [16]
                </div>
                <div className="font-mono text-xs font-bold text-sky-700 dark:text-cyan-300">
                  {activeVector.expectedCqe.phaseBit}b
                </div>
                <div className="truncate text-[10px] text-slate-600 dark:text-slate-300">
                  Atomic CQ Commit
                </div>
              </div>
            </div>

            {/* 4-Dword CQE Bit Strip (DW0..DW3) */}
            <div className="mt-2.5 space-y-1.5">
              {cqeDwords.map(({ dwordIndex, fields }) => {
                const packedHex = packDwordHex(fields, cqeValueByFieldId);
                return (
                  <div
                    key={dwordIndex}
                    className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-1.5 dark:border-slate-800 dark:bg-slate-900/55"
                  >
                    <div className="mb-1 flex items-center justify-between font-mono text-[10px]">
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        CQE DW{dwordIndex} (Bytes {dwordIndex * 4 + 3}:{dwordIndex * 4})
                      </span>
                      <span className="font-semibold tabular-nums text-blue-700 dark:text-cyan-300">
                        {packedHex}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {fields.map((cf) => {
                        const span = Math.max(1, cf.msb - cf.lsb + 1);
                        const valHex = cqeValueByFieldId[cf.id] ?? '0x0';
                        const isSelected = selectedCqeDetail?.id === cf.id;
                        const isStatusErrorField =
                          activeVector.outcome === 'abort-cqe' &&
                          (cf.id === 'cqe-dw3-sc' ||
                            cf.id === 'cqe-dw3-sct' ||
                            cf.id === 'cqe-dw3-dnr');
                        const isPhaseOrCid = cf.id === 'cqe-dw3-p' || cf.id === 'cqe-dw3-cid';
                        const bitLabel =
                          cf.msb === cf.lsb ? `[${cf.lsb}]` : `[${cf.msb}:${cf.lsb}]`;

                        return (
                          <button
                            key={cf.id}
                            type="button"
                            onClick={() => setSelectedCqeFieldId(cf.id)}
                            style={{ flexGrow: Math.max(2, span) }}
                            className={`flex min-w-[44px] cursor-pointer flex-col rounded border px-1.5 py-1 text-left transition ${
                              isStatusErrorField
                                ? 'border-rose-500 bg-rose-500/15 text-rose-900 dark:border-rose-400 dark:bg-rose-500/20 dark:text-rose-100'
                                : isPhaseOrCid
                                  ? 'border-sky-500/45 bg-sky-500/10 text-sky-900 dark:border-cyan-400/45 dark:bg-cyan-500/15 dark:text-cyan-100'
                                  : 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-[#0D1528] dark:text-slate-100'
                            } ${isSelected ? 'ring-2 ring-blue-500/75 dark:ring-cyan-400/75' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-1 font-mono text-[9px]">
                              <span className="font-bold">{cf.name}</span>
                              <span className="opacity-70">{bitLabel}</span>
                            </div>
                            <span className="font-mono text-[10px] font-semibold tabular-nums">
                              {valHex}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {selectedCqeDetail && (
              <div className="mt-2 rounded-lg border border-slate-200/80 bg-slate-50/80 p-2 text-[11px] dark:border-slate-800 dark:bg-slate-900/75">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-mono text-[10.5px] font-bold text-slate-900 dark:text-slate-100">
                    CQE DW{selectedCqeDetail.dwordIndex} · {selectedCqeDetail.name} [
                    {selectedCqeDetail.msb === selectedCqeDetail.lsb
                      ? selectedCqeDetail.lsb
                      : `${selectedCqeDetail.msb}:${selectedCqeDetail.lsb}`}
                    ]
                  </span>
                  <ProvenanceBadge provenance={selectedCqeDetail.provenance} compact />
                </div>
                <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                  <SpecRichText text={selectedCqeDetail.description} />
                </p>
              </div>
            )}
          </div>

          {/* (C) Triggered Log / AEN / FW Side-Effects */}
          <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#0B1222]/95">
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              Controller Side-Effects, Log Counters & FW Verification Checks
            </h4>
            <ul className="mt-2 space-y-1.5">
              {activeVector.sideEffects.map((effect, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-[11.5px] leading-relaxed text-slate-700 dark:text-slate-300"
                >
                  <span
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                      activeVector.outcome === 'abort-cqe'
                        ? 'bg-rose-500'
                        : activeVector.outcome === 'pass-with-warning'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                  />
                  <span>
                    <SpecRichText text={effect} />
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* (D) Test-Generator CLI / API Hint Box */}
          <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#0B1222]/95">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Host Test-Generator Command
                </span>
                {syncedHarnessTag && (
                  <span className="rounded-full border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-cyan-800 dark:text-cyan-200">
                    {syncedHarnessTag}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <ProvenanceBadge provenance={CLI_HARNESS_PROVENANCE} compact />
                <CopyButton text={activeVector.cliHint} label="Copy command" />
              </div>
            </div>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-800/80 bg-slate-950 p-2.5 font-mono text-[11px] leading-relaxed text-cyan-300">
              <code>$ {activeVector.cliHint}</code>
            </pre>
          </div>

          {/* (E) Inspect Block in 3D Map -> Links + Related Flows */}
          <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#0B1222]/95">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Inspect Active Hardware Blocks in 3D Map
              </span>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {activeVector.activeEntityIds.length} entities
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {activeVector.activeEntityIds.map((entityId) => (
                <button
                  key={entityId}
                  type="button"
                  onClick={() => onNavigateToEntity(entityId)}
                  title={`Inspect ${entityId} in 3D Architecture Map`}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-50/70 px-2.5 py-1 text-[11px] font-semibold text-blue-800 transition hover:border-blue-500 hover:bg-blue-600 hover:text-white dark:border-blue-400/35 dark:bg-blue-950/45 dark:text-blue-200 dark:hover:bg-blue-500 dark:hover:text-white"
                >
                  <Layers className="h-3 w-3 shrink-0" />
                  <span>{humanizeEntityId(entityId)}</span>
                  <ArrowRight className="h-3 w-3 shrink-0 opacity-75" />
                </button>
              ))}
            </div>

            {workbench.relatedFlowIds && workbench.relatedFlowIds.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2 dark:border-slate-800">
                <span className="font-mono text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                  Trace in 3D Flow:
                </span>
                {workbench.relatedFlowIds.slice(0, 3).map((flowId) => (
                  <button
                    key={flowId}
                    type="button"
                    onClick={() => onStartFlow(flowId)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 transition hover:border-sky-400 hover:bg-sky-50 hover:text-sky-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-500 dark:hover:bg-sky-950/50 dark:hover:text-sky-200"
                  >
                    <GitBranch className="h-2.5 w-2.5 shrink-0" />
                    <span>{flowId.replace(/^flow-/, '')}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
