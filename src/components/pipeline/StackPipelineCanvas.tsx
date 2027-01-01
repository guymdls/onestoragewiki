import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Box,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  computeStackMatrixLayout,
  type MatrixCellLayout,
  type MatrixEdgeLayout,
  type MatrixNodeLayout,
} from '../../layout/stackMatrixLayout';
import type { PipelineLayoutBounds } from '../../layout/stackPipelineLayout';
import {
  buildStackMatrixModel,
  type MatrixNodeItem,
} from '../../lib/matrixModel';
import {
  deriveNandArraySpecPill,
  getTierDisplayMetrics,
  type DetectedNandArray,
} from '../../lib/nandHierarchy';
import { formatCompactMetricChip } from '../../lib/specBadges';
import {
  computeTraceHighlight,
  type SpecCatalog,
} from '../../lib/specTrace';
import {
  getOptionImpact,
  type ResolvedStackProfile,
} from '../../lib/stackConfigurator';
import type {
  AtlasDataset,
  Flow,
  FlowStep,
  PlaneId,
  StackConfiguratorDefinition,
  StackDisplayMode,
} from '../../schema/atlas';
import type { StackPreviewTarget } from '../../store/atlasStore';
import { ENTITY_TYPE_BADGE_STYLES, type EntityTypeBadgeCode } from '../iso/IsoBlock';
import {
  WIRE_STYLE_FAMILIES,
  getWireStyleFamilyForTheme,
  hexToRgba,
  resolveWireStyleFamily,
  type WireStyleFamily,
} from '../iso/isoMath';
import {
  getTrafficTick,
  type TrafficWorkloadId,
} from '../../lib/trafficSimulation';
import { NandHierarchy3DCutawayCard } from '../nand';
import { SpecRichText } from '../shell/SpecRichText';
import { usePopover } from '../shell/usePopover';
import { FtlGcLiveStudio } from './FtlGcLiveStudio';
import { OneShotOverview } from './OneShotOverview';
import { TrafficControlDock } from './TrafficControlDock';

export interface StackPipelineCanvasProps {
  dataset: AtlasDataset;
  stackProfile: ResolvedStackProfile | null;
  stackDisplayMode: StackDisplayMode;
  stackConfigurator: StackConfiguratorDefinition | null;
  stackPreview: StackPreviewTarget | null;
  expandedStageIds: string[];
  activePlanes: Set<PlaneId> | readonly PlaneId[];
  selectedEntityId: string | null;
  selectedLinkId: string | null;
  activeFlow: Flow | null;
  activeStep: FlowStep | null;
  mutatedEntityIds: string[];
  activeSpecLensId: string | null;
  specCatalog: SpecCatalog;
  showLegend: boolean;
  livePacketsActive: boolean;
  showSpecGovernanceLinks?: boolean;
  cameraFocusRegionId?: string | null;
  cameraFocusNonce?: number;
  theme: 'light' | 'dark';
  leftPanelWidth: number;
  fitAllNonce: number;
  openFtlLabNonce?: number;
  onToggleStage: (stageId: string) => void;
  onExpandAllStages: (stageIds: string[]) => void;
  onCollapseAllStages: () => void;
  onSelectEntity: (entityId: string | null) => void;
  onSelectLink: (busId: string | null) => void;
  onOpenStageInIso: (entityId: string) => void;
  onOpenStackBuilder: (layerId?: string) => void;
  onSetShowLegend: (show: boolean) => void;
  onTogglePlane?: (plane: PlaneId) => void;
  onSetShowSpecGovernanceLinks?: (show: boolean) => void;
  onFocusRegion?: (entityId: string | null) => void;
  onResetView: () => void;
}

interface CameraState {
  x: number;
  y: number;
  scale: number;
}

const MIN_SCALE = 0.28;
const MAX_SCALE = 2.0;
const MOBILE_BREAKPOINT_PX = 768;

const LEGEND_BADGE_CODES: Array<{ code: EntityTypeBadgeCode; label: string }> = [
  { code: 'HW', label: 'Hardware (Solid)' },
  { code: 'MEM', label: 'Memory (Striped)' },
  { code: 'SW', label: 'Software (Dashed)' },
  { code: 'FW', label: 'Firmware (Dashed)' },
  { code: 'PROTO', label: 'Protocol / Queue' },
  { code: 'LOGICAL', label: 'Storage Model' },
  { code: 'VIRT', label: 'Virtual / Guest' },
  { code: 'SPEC', label: 'Spec / Telemetry' },
];

const WireLegendSwatch: React.FC<{ family: WireStyleFamily }> = ({ family }) => (
  <svg
    width="26"
    height="10"
    viewBox="0 0 26 10"
    aria-hidden="true"
    className="shrink-0"
  >
    <line
      x1="1"
      y1="5"
      x2="25"
      y2="5"
      stroke={family.color}
      strokeWidth={family.pattern === 'wide-ribbon' ? 2.8 : 2}
      strokeDasharray={family.dashArray}
      strokeLinecap={family.strokeLinecap ?? 'round'}
    />
  </svg>
);

const PipelineWireLegendPopover: React.FC<{
  theme: 'light' | 'dark';
  onClose: () => void;
}> = ({ theme, onClose }) => {
  const isDark = theme === 'dark';
  const families = useMemo(
    () => WIRE_STYLE_FAMILIES.map((f) => getWireStyleFamilyForTheme(f, theme)),
    [theme],
  );

  return (
    <aside
      data-pipeline-ui="wire-legend"
      data-pipeline-no-pan="true"
      aria-label="Wire and Block Legend"
      className="pointer-events-auto w-[240px] rounded-2xl border border-slate-200/90 bg-white/95 p-3 shadow-lg backdrop-blur-md dark:border-slate-700/85 dark:bg-slate-900/95"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          Matrix &amp; Wire Legend
        </span>
        <button
          type="button"
          aria-label="Close Legend"
          onClick={onClose}
          className="rounded-md p-0.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <X size={13} />
        </button>
      </div>

      <div className="space-y-1.5 border-t border-slate-200/80 pt-2 dark:border-slate-800">
        {families.map((fam) => (
          <div
            key={fam.id}
            className="flex items-center gap-2 text-[10.5px] leading-tight text-slate-700 dark:text-slate-200"
          >
            <WireLegendSwatch family={fam} />
            <span className="break-words font-medium">{fam.label}</span>
          </div>
        ))}
      </div>

      <div className="mt-2.5 border-t border-slate-200/80 pt-2 dark:border-slate-800">
        <div className="mb-1.5 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Card Types
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
          {LEGEND_BADGE_CODES.map(({ code, label }) => {
            const st = ENTITY_TYPE_BADGE_STYLES[code];
            return (
              <div key={code} className="flex items-center gap-1 min-w-0">
                <span
                  className="inline-flex shrink-0 items-center justify-center rounded border px-1 py-px font-mono text-[8.5px] font-bold"
                  style={{
                    backgroundColor: isDark ? st.darkBg : st.lightBg,
                    color: isDark ? st.darkText : st.lightText,
                    borderColor: isDark ? st.darkBorder : st.lightBorder,
                  }}
                >
                  {code}
                </span>
                <span className="truncate text-[9.5px]">{label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};

const SignalsMenuSwitchRow: React.FC<{
  glyph: React.ReactNode;
  label: string;
  checked: boolean;
  disabled?: boolean;
  dataFilter: string;
  onToggle: () => void;
}> = ({ glyph, label, checked, disabled = false, dataFilter, onToggle }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    data-channel-filter={dataFilter}
    onClick={onToggle}
    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11.5px] font-medium text-slate-700 transition-colors hover:bg-slate-100/90 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800/80 dark:hover:text-white"
  >
    <span className="flex min-w-0 items-center gap-2">
      <span aria-hidden="true" className="w-3.5 shrink-0 text-center text-[11px] leading-none">
        {glyph}
      </span>
      <span className="truncate">{label}</span>
    </span>
    <span
      aria-hidden="true"
      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-blue-600 dark:bg-blue-500' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-3.5' : 'translate-x-0.5'
        }`}
      />
    </span>
  </button>
);

const FoldableNandBayCard: React.FC<{
  nand: DetectedNandArray;
  folded: boolean;
  onToggleFold: () => void;
  theme: 'light' | 'dark';
  selectedEntityId: string | null;
  hoveredEntityId: string | null;
  activeEntityIds: Set<string>;
  focusEntityId: string | null;
  mutatedEntityIds: Set<string>;
  onSelectEntity: (entityId: string) => void;
  onHoverEntity: (entityId: string | null) => void;
  onSimulatorOpenChange?: (open: boolean) => void;
}> = ({
  nand,
  folded,
  onToggleFold,
  theme,
  selectedEntityId,
  hoveredEntityId,
  activeEntityIds,
  focusEntityId,
  mutatedEntityIds,
  onSelectEntity,
  onHoverEntity,
  onSimulatorOpenChange,
}) => {
  const isDark = theme === 'dark';
  const specPill = useMemo(() => deriveNandArraySpecPill(nand), [nand]);

  return (
    <div
      data-pipeline-nand-shell="true"
      data-pipeline-nand-folded={folded ? 'true' : 'false'}
      className={`overflow-hidden rounded-xl border shadow-xs transition-colors ${
        isDark
          ? 'border-emerald-500/40 bg-slate-900/95'
          : 'border-emerald-500/35 bg-white/98'
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-emerald-50/60 px-2.5 py-1.5 dark:border-slate-800 dark:bg-emerald-950/35">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 dark:bg-emerald-400"
          />
          <span className="truncate font-display text-[11px] font-bold text-slate-900 dark:text-slate-100">
            3D NAND Cutaway
          </span>
          <span className="hidden truncate rounded border border-emerald-500/30 bg-white/80 px-1.5 py-0.2 font-mono text-[8.5px] font-semibold text-emerald-800 dark:border-emerald-400/30 dark:bg-slate-900/70 dark:text-emerald-300 sm:inline">
            {specPill}
          </span>
        </div>
        <button
          type="button"
          data-pipeline-nand-toggle="true"
          aria-expanded={!folded}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFold();
          }}
          className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-md border border-slate-200/90 bg-white/90 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
        >
          <span>{folded ? 'Expand' : 'Fold'}</span>
          {folded ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
        </button>
      </div>

      {folded ? (
        <div className="space-y-1.5 p-2">
          <div className="grid grid-cols-2 gap-1">
            {nand.tiers.map((tier) => {
              const isSel = selectedEntityId === tier.entity.id;
              const isAct =
                activeEntityIds.has(tier.entity.id) ||
                focusEntityId === tier.entity.id;
              const metric = getTierDisplayMetrics(tier.entity, 1)[0];
              return (
                <button
                  key={tier.entity.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectEntity(tier.entity.id);
                  }}
                  onMouseEnter={() => onHoverEntity(tier.entity.id)}
                  onMouseLeave={() => onHoverEntity(null)}
                  className={`flex min-w-0 cursor-pointer flex-col rounded-lg border px-2 py-1 text-left transition ${
                    isSel
                      ? 'border-blue-500 bg-blue-50/80 dark:border-sky-400 dark:bg-sky-950/40'
                      : isAct
                        ? 'border-emerald-500/60 bg-emerald-50/60 dark:border-emerald-400/50 dark:bg-emerald-950/30'
                        : 'border-slate-200/90 bg-slate-50/80 hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-950/60'
                  }`}
                >
                  <span className="truncate font-mono text-[8.5px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    {tier.role}
                  </span>
                  <span className="truncate text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                    {tier.label}
                  </span>
                  {metric && (
                    <span className="truncate font-mono text-[8.5px] text-slate-500 dark:text-slate-400">
                      {metric}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <NandHierarchy3DCutawayCard
          nand={nand}
          theme={theme}
          selectedEntityId={selectedEntityId}
          hoveredEntityId={hoveredEntityId}
          activeEntityIds={activeEntityIds}
          focusEntityId={focusEntityId}
          mutatedEntityIds={mutatedEntityIds}
          onSelectEntity={onSelectEntity}
          onHoverEntity={onHoverEntity}
          onSimulatorOpenChange={onSimulatorOpenChange}
          className="rounded-none rounded-b-xl border-0 shadow-none"
        />
      )}
    </div>
  );
};

interface MatrixNodeCardViewProps {
  item: MatrixNodeItem;
  theme: 'light' | 'dark';
  compact?: boolean;
  isSelected: boolean;
  isHovered: boolean;
  isLit: boolean;
  isDimmed: boolean;
  specLensColor: string | null;
  onSelect: (entityId: string) => void;
  onHover: (entityId: string | null) => void;
}

const MatrixNodeCardView: React.FC<MatrixNodeCardViewProps> = ({
  item,
  theme,
  compact = false,
  isSelected,
  isHovered,
  isLit,
  isDimmed,
  specLensColor,
  onSelect,
  onHover,
}) => {
  const isDark = theme === 'dark';
  const badgeStyle = ENTITY_TYPE_BADGE_STYLES[item.typeBadge];
  const highlighted =
    isSelected || isHovered || isLit || item.isFlowFocus || item.isFlowActive;

  const borderStyle = item.isNonPhysical ? 'border-dashed' : 'border-solid';
  const hwBevel = !item.isNonPhysical
    ? isDark
      ? 'shadow-[2px_3px_0_0_rgba(15,23,42,0.85)]'
      : 'shadow-[2px_3px_0_0_rgba(148,163,184,0.32)]'
    : '';

  return (
    <button
      type="button"
      data-matrix-node={item.id}
      data-non-physical={item.isNonPhysical ? 'true' : 'false'}
      data-type-badge={item.typeBadge}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(item.id);
      }}
      onMouseEnter={() => onHover(item.id)}
      onMouseLeave={() => onHover(null)}
      style={
        specLensColor
          ? { borderColor: specLensColor, boxShadow: `0 0 0 1.5px ${specLensColor}` }
          : undefined
      }
      className={`group relative flex h-full w-full cursor-pointer flex-col justify-between overflow-hidden rounded-xl border px-2.5 py-1.5 text-left transition-all ${borderStyle} ${hwBevel} ${
        item.isBypassed
          ? 'opacity-40 grayscale'
          : isDimmed && !highlighted
            ? 'opacity-60'
            : 'opacity-100'
      } ${
        isSelected || item.isFlowFocus
          ? 'border-blue-600 bg-blue-50/85 ring-2 ring-blue-500/30 dark:border-sky-400 dark:bg-sky-950/45 dark:ring-sky-400/30'
          : highlighted
            ? 'border-sky-500/80 bg-white shadow-sm dark:border-sky-400/75 dark:bg-slate-800/95'
            : item.isNonPhysical
              ? 'border-slate-300/90 bg-slate-50/75 hover:border-cyan-500/70 hover:bg-white dark:border-slate-700 dark:bg-slate-900/70 dark:hover:border-cyan-400/70 dark:hover:bg-slate-800/90'
              : 'border-slate-300 bg-white hover:border-blue-500/70 dark:border-slate-600/90 dark:bg-slate-800/90 dark:hover:border-sky-400/70'
      }`}
    >
      {/* Left active accent stripe */}
      {highlighted && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-1"
          style={{
            backgroundColor:
              specLensColor ??
              (item.rowKey === 'oobRow'
                ? '#D97706'
                : item.isNonPhysical
                  ? '#0891B2'
                  : '#2563EB'),
          }}
        />
      )}

      {/* Top row: Type Badge + Title + Primary Spec Badge */}
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="inline-flex shrink-0 items-center justify-center rounded border px-1 py-px font-mono text-[8.5px] font-bold leading-tight"
              style={{
                backgroundColor: isDark ? badgeStyle.darkBg : badgeStyle.lightBg,
                color: isDark ? badgeStyle.darkText : badgeStyle.lightText,
                borderColor: isDark ? badgeStyle.darkBorder : badgeStyle.lightBorder,
              }}
            >
              {item.typeBadge}
            </span>
            <span className="truncate text-[11.5px] font-bold leading-snug text-slate-900 dark:text-slate-100">
              {item.title}
            </span>
          </div>

          {item.previewDelta && (
            <span
              className={`shrink-0 rounded px-1 py-px font-mono text-[8.5px] font-bold ${
                item.previewDelta === 'add'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              {item.previewDelta === 'add' ? '+ADD' : '−BYP'}
            </span>
          )}
          {!item.previewDelta && item.primarySpecBadge && !compact && (
            <span
              data-pipeline-node-spec-badge="true"
              className="shrink-0 truncate rounded border px-1 py-px font-mono text-[8.5px] font-semibold"
              style={{
                borderColor: hexToRgba(item.primarySpecBadge.color, 0.35),
                backgroundColor: hexToRgba(item.primarySpecBadge.color, isDark ? 0.16 : 0.08),
                color: isDark ? '#E2E8F0' : item.primarySpecBadge.color,
              }}
            >
              {item.primarySpecBadge.shortTag}
            </span>
          )}
        </div>

        {/* Subtitle or Embedded Memory Stripes for physical MEM blocks */}
        {!compact &&
          (item.memoryStripes.length > 0 ? (
            <div
              data-matrix-memory-stripes="true"
              className="mt-1 flex items-center gap-1 overflow-hidden"
            >
              {item.memoryStripes.map((st) => (
                <span
                  key={st.id}
                  className="inline-flex min-w-0 flex-1 items-center justify-center truncate rounded border px-1 py-0.5 font-mono text-[8.5px] font-semibold leading-none"
                  style={{
                    borderColor: hexToRgba(st.color, 0.5),
                    backgroundColor: hexToRgba(st.color, isDark ? 0.22 : 0.12),
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  }}
                >
                  {st.label}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-0.5 line-clamp-1 text-[10px] leading-tight text-slate-500 dark:text-slate-400">
              <SpecRichText text={item.subtitle} hoverOnly />
            </p>
          ))}
      </div>

      {/* Bottom row: KPI metrics or Runs-On Hardware Anchor */}
      {!compact && (item.headlineMetrics.length > 0 || item.runsOnLabel) && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-1 overflow-hidden">
          {item.headlineMetrics.length > 0 ? (
            <div
              data-pipeline-node-kpi-chips="true"
              className="flex min-w-0 items-center gap-1 overflow-hidden"
            >
              {item.headlineMetrics.slice(0, 2).map((m) => (
                <span
                  key={`${item.id}-${m.label}`}
                  className="truncate rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-slate-700 dark:bg-slate-900/85 dark:text-slate-300"
                >
                  {formatCompactMetricChip(m)}
                </span>
              ))}
            </div>
          ) : (
            <span />
          )}

          {item.runsOnLabel && (
            <span
              data-matrix-runs-on="true"
              className="max-w-[132px] shrink-0 truncate font-mono text-[8.5px] font-medium text-cyan-700 dark:text-cyan-300"
              title={`Runs on ${item.runsOnLabel}`}
            >
              ↳ {item.runsOnLabel}
            </span>
          )}
        </div>
      )}
    </button>
  );
};

export const StackPipelineCanvas: React.FC<StackPipelineCanvasProps> = ({
  dataset,
  stackProfile,
  stackDisplayMode,
  stackConfigurator,
  stackPreview,
  expandedStageIds,
  activePlanes,
  selectedEntityId,
  selectedLinkId,
  activeFlow,
  activeStep,
  mutatedEntityIds,
  activeSpecLensId,
  specCatalog,
  showLegend,
  livePacketsActive,
  showSpecGovernanceLinks,
  cameraFocusRegionId = null,
  cameraFocusNonce = 0,
  theme,
  leftPanelWidth,
  fitAllNonce,
  openFtlLabNonce = 0,
  onToggleStage,
  onExpandAllStages,
  onCollapseAllStages,
  onSelectEntity,
  onSelectLink,
  onOpenStageInIso,
  onOpenStackBuilder,
  onSetShowLegend,
  onTogglePlane,
  onSetShowSpecGovernanceLinks,
  onResetView,
}) => {
  const isDark = theme === 'dark';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const signalsMenu = usePopover<HTMLDivElement>();
  const [localShowSpecGovernance, setLocalShowSpecGovernance] = useState(false);
  const [wireFocusMode, setWireFocusMode] = useState<'focus' | 'all'>('focus');
  const [nandBayFolded, setNandBayFolded] = useState(false);
  const [nandSimOpen, setNandSimOpen] = useState(false);
  const [oobCollapsed, setOobCollapsed] = useState(false);

  // One-Shot Semantic Zoom: 'overview' (LOD 0 Blender 4-pillar hero) -> 'matrix' (LOD 1 full 4x3) -> 'lab' (LOD 2 FTL/GC Studio)
  const [lodView, setLodView] = useState<'overview' | 'matrix' | 'lab'>('overview');
  const [trafficWorkloadId, setTrafficWorkloadId] = useState<TrafficWorkloadId>('wl-rand-write-gc');
  const [trafficTickIndex, setTrafficTickIndex] = useState<number>(0);
  const [trafficPlaying, setTrafficPlaying] = useState<boolean>(true);
  const lastOpenLabNonceRef = useRef<number>(openFtlLabNonce);

  // Respect prefers-reduced-motion on initial mount
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTrafficPlaying(false);
    }
  }, []);

  // Advance live traffic simulation ticks while playing & no protocol flow is overriding
  useEffect(() => {
    if (!trafficPlaying || trafficWorkloadId === 'wl-quiet' || activeFlow) return;
    const id = window.setInterval(() => {
      setTrafficTickIndex((prev) => (prev + 1) % 8);
    }, 1900);
    return () => window.clearInterval(id);
  }, [trafficPlaying, trafficWorkloadId, activeFlow]);

  // Honor explicit jump into FTL & GC Lab (e.g. from 3D Bench SyncedStackDeck)
  useEffect(() => {
    if (openFtlLabNonce !== lastOpenLabNonceRef.current) {
      lastOpenLabNonceRef.current = openFtlLabNonce;
      setLodView('lab');
    }
  }, [openFtlLabNonce]);

  // Switch into LOD 1 matrix whenever a guided flow or explicit cell expansion starts
  useEffect(() => {
    if (activeFlow && lodView === 'overview') {
      setLodView('matrix');
    }
  }, [activeFlow, lodView]);

  const trafficTick = useMemo(
    () => getTrafficTick(trafficWorkloadId, trafficTickIndex),
    [trafficWorkloadId, trafficTickIndex],
  );

  const handleSelectWorkload = useCallback((id: TrafficWorkloadId) => {
    setTrafficWorkloadId(id);
    setTrafficTickIndex(0);
    if (id === 'wl-quiet') {
      setTrafficPlaying(false);
    } else {
      setTrafficPlaying(true);
    }
  }, []);

  const handleStepTraffic = useCallback(() => {
    setTrafficPlaying(false);
    setTrafficTickIndex((prev) => (prev + 1) % 8);
  }, []);

  const effectiveShowSpecGovernance =
    showSpecGovernanceLinks !== undefined
      ? showSpecGovernanceLinks
      : localShowSpecGovernance;

  const handleToggleSpecGovernance = useCallback(() => {
    if (onSetShowSpecGovernanceLinks) {
      onSetShowSpecGovernanceLinks(!effectiveShowSpecGovernance);
    } else {
      setLocalShowSpecGovernance((v) => !v);
    }
  }, [onSetShowSpecGovernanceLinks, effectiveShowSpecGovernance]);

  const [viewport, setViewport] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 852,
  }));

  const isMobile = viewport.width < MOBILE_BREAKPOINT_PX;
  const effectiveLeftPanelWidth = isMobile ? 0 : Math.max(0, leftPanelWidth);

  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [camera, setCamera] = useState<CameraState>({ x: 24, y: 54, scale: 0.9 });
  const cameraRef = useRef<CameraState>(camera);
  cameraRef.current = camera;

  const animFrameRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const lastFitNonceRef = useRef<number>(fitAllNonce);
  const lastCameraFocusNonceRef = useRef<number>(cameraFocusNonce);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
    moved: boolean;
    captured: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    camX: 0,
    camY: 0,
    moved: false,
    captured: false,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setViewport((prev) =>
          Math.abs(prev.width - r.width) > 1 || Math.abs(prev.height - r.height) > 1
            ? { width: r.width, height: r.height }
            : prev,
        );
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const stackPreviewImpact = useMemo(() => {
    if (!stackConfigurator || !stackProfile || !stackPreview) return null;
    const impact = getOptionImpact(
      dataset,
      stackConfigurator,
      stackProfile.selection,
      stackPreview.layerId,
      stackPreview.optionId,
      stackDisplayMode,
    );
    if (
      impact.addsEntityIds.length === 0 &&
      impact.bypassesEntityIds.length === 0
    ) {
      return null;
    }
    return {
      addsEntityIds: new Set<string>(impact.addsEntityIds),
      bypassesEntityIds: new Set<string>(impact.bypassesEntityIds),
    };
  }, [dataset, stackConfigurator, stackProfile, stackPreview, stackDisplayMode]);

  const activePlanesSet = useMemo<Set<PlaneId>>(
    () => (activePlanes instanceof Set ? activePlanes : new Set(activePlanes)),
    [activePlanes],
  );

  const flowActiveEntitySet = useMemo(
    () => new Set<string>(activeStep?.activeEntityIds ?? []),
    [activeStep],
  );
  const mutatedEntitySet = useMemo(
    () => new Set<string>(mutatedEntityIds),
    [mutatedEntityIds],
  );

  const dataChannelActive = activePlanesSet.has('in-band-data');
  const controlChannelActive = activePlanesSet.has('control-admin');
  const oobSecChannelActive =
    activePlanesSet.has('oob-management') || activePlanesSet.has('security-crypto');

  const handleToggleOobSec = useCallback(() => {
    if (!onTogglePlane) return;
    if (oobSecChannelActive) {
      if (activePlanesSet.has('oob-management')) onTogglePlane('oob-management');
      if (activePlanesSet.has('security-crypto')) onTogglePlane('security-crypto');
    } else {
      if (!activePlanesSet.has('oob-management')) onTogglePlane('oob-management');
      if (!activePlanesSet.has('security-crypto')) onTogglePlane('security-crypto');
    }
  }, [onTogglePlane, oobSecChannelActive, activePlanesSet]);

  // Build 4-Column × 3-Row Stack × I/O Matrix Model
  const model = useMemo(
    () =>
      buildStackMatrixModel({
        dataset,
        stackProfile,
        stackDisplayMode,
        expandedCellIds: expandedStageIds,
        activePlanes: activePlanesSet,
        activeEntityIds: activeStep?.activeEntityIds,
        activeLinkIds: activeStep?.activeLinkIds,
        focusEntityId: activeStep?.focusEntityId ?? null,
        mutatedEntityIds,
        stackPreviewImpact,
        theme,
      }),
    [
      dataset,
      stackProfile,
      stackDisplayMode,
      expandedStageIds,
      activePlanesSet,
      activeStep,
      mutatedEntityIds,
      stackPreviewImpact,
      theme,
    ],
  );

  const layout = useMemo(
    () =>
      computeStackMatrixLayout(model, {
        orientation: isMobile ? 'vertical' : 'horizontal',
        compactWidth: Math.max(240, Math.min(358, Math.floor(viewport.width - 28))),
        nandFolded: nandBayFolded,
        oobCollapsed,
      }),
    [model, isMobile, viewport.width, nandBayFolded, oobCollapsed],
  );

  // Auto-open OOB rail when an active flow step or selection lives in Row 2 (OOB)
  useEffect(() => {
    if (!oobCollapsed) return;
    const oobEntityIds = new Set(
      model.cells
        .filter((c) => c.rowKey === 'oobRow')
        .flatMap((c) => c.allNodes.map((n) => n.id)),
    );
    const hitBySelection = Boolean(selectedEntityId && oobEntityIds.has(selectedEntityId));
    const hitByFlow = Boolean(
      activeStep &&
        ((activeStep.focusEntityId && oobEntityIds.has(activeStep.focusEntityId)) ||
          activeStep.activeEntityIds.some((id) => oobEntityIds.has(id))),
    );
    if (hitBySelection || hitByFlow || effectiveShowSpecGovernance) {
      setOobCollapsed(false);
    }
  }, [oobCollapsed, model.cells, selectedEntityId, activeStep, effectiveShowSpecGovernance]);

  const entityById = useMemo(
    () => new Map(dataset.entities.map((e) => [e.id, e])),
    [dataset.entities],
  );

  const visibleMatrixEntityIds = useMemo(() => {
    const ids = new Set<string>(Object.keys(layout.nodesById));
    if (model.nandArray) {
      for (const id of model.nandArray.mediaEntityIds) ids.add(id);
    }
    return ids;
  }, [layout.nodesById, model.nandArray]);

  const traceVisibleEdges = useMemo(
    () =>
      layout.edges.map((e) => ({
        id: e.id,
        sourceVisibleId: e.connection.fromNodeId ?? e.connection.fromCellId,
        targetVisibleId: e.connection.toNodeId ?? e.connection.toCellId,
        busIds: e.connection.buses.map((b) => b.id),
        buses: e.connection.buses,
        bus: e.connection.primaryBus,
      })),
    [layout.edges],
  );

  // Multi-hop end-to-end trace & Spec Lens state (reusing specTrace.ts!)
  const traceHighlight = useMemo(
    () =>
      computeTraceHighlight({
        entities: dataset.entities,
        buses: dataset.buses,
        specCatalog,
        visibleEntityIds: visibleMatrixEntityIds,
        visibleEdges: traceVisibleEdges,
        activeFlowId: activeFlow?.id ?? null,
        activeSpecLensId,
        selectedEntityId: hoveredEntityId ?? selectedEntityId,
        selectedBusId: selectedLinkId,
      }),
    [
      dataset.entities,
      dataset.buses,
      specCatalog,
      visibleMatrixEntityIds,
      traceVisibleEdges,
      activeFlow?.id,
      activeSpecLensId,
      hoveredEntityId,
      selectedEntityId,
      selectedLinkId,
    ],
  );

  // Spotlight calculation across matrix nodes & edges
  const { hasSpotlight, litNodeIds, litEdgeIds } = useMemo(() => {
    const nIds = new Set<string>();
    const eIds = new Set<string>();

    if (hoveredEdgeId) {
      const hit = layout.edges.find((e) => e.id === hoveredEdgeId);
      if (hit) {
        eIds.add(hit.id);
        if (hit.connection.fromNodeId) nIds.add(hit.connection.fromNodeId);
        if (hit.connection.toNodeId) nIds.add(hit.connection.toNodeId);
        for (const b of hit.connection.buses) {
          nIds.add(b.fromEntityId);
          nIds.add(b.toEntityId);
        }
        return { hasSpotlight: true, litNodeIds: nIds, litEdgeIds: eIds };
      }
    }

    if (activeStep) {
      if (activeStep.focusEntityId) nIds.add(activeStep.focusEntityId);
      for (const id of activeStep.activeEntityIds) nIds.add(id);
      for (const edge of layout.edges) {
        if (edge.connection.isFlowActive) {
          eIds.add(edge.id);
          if (edge.connection.fromNodeId) nIds.add(edge.connection.fromNodeId);
          if (edge.connection.toNodeId) nIds.add(edge.connection.toNodeId);
        }
      }
      if (nIds.size > 0 || eIds.size > 0) {
        return { hasSpotlight: true, litNodeIds: nIds, litEdgeIds: eIds };
      }
    }

    if (
      traceHighlight.mode === 'wire' ||
      traceHighlight.mode === 'trace' ||
      traceHighlight.mode === 'lens'
    ) {
      for (const eid of traceHighlight.litEntityIds) {
        nIds.add(eid);
        const vis = model.entityToVisibleNodeId[eid];
        if (vis) nIds.add(vis);
      }
      for (const edge of layout.edges) {
        if (edge.connection.buses.some((b) => traceHighlight.litBusIds.has(b.id))) {
          eIds.add(edge.id);
          if (edge.connection.fromNodeId) nIds.add(edge.connection.fromNodeId);
          if (edge.connection.toNodeId) nIds.add(edge.connection.toNodeId);
        }
      }
      return {
        hasSpotlight: nIds.size > 0 || eIds.size > 0,
        litNodeIds: nIds,
        litEdgeIds: eIds,
      };
    }

    return { hasSpotlight: false, litNodeIds: nIds, litEdgeIds: eIds };
  }, [
    hoveredEdgeId,
    activeStep,
    traceHighlight,
    layout.edges,
    model.entityToVisibleNodeId,
  ]);

  // Camera fit & smooth transitions
  const cancelAnimation = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  useEffect(() => () => cancelAnimation(), [cancelAnimation]);

  const animateCameraTo = useCallback(
    (target: CameraState, durationMs = 220) => {
      cancelAnimation();
      const start = cameraRef.current;
      if (
        durationMs <= 0 ||
        (Math.abs(start.x - target.x) < 0.5 &&
          Math.abs(start.y - target.y) < 0.5 &&
          Math.abs(start.scale - target.scale) < 0.002)
      ) {
        setCamera(target);
        return;
      }
      const t0 = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - t0) / durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        setCamera({
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
          scale: start.scale + (target.scale - start.scale) * eased,
        });
        if (t < 1) {
          animFrameRef.current = requestAnimationFrame(tick);
        } else {
          animFrameRef.current = null;
        }
      };
      animFrameRef.current = requestAnimationFrame(tick);
    },
    [cancelAnimation],
  );

  const computeFitCamera = useCallback(
    (bounds: PipelineLayoutBounds): CameraState => {
      const safeLeft = effectiveLeftPanelWidth + (showLegend ? 252 : 12);
      const safeRight = 14;
      const safeTop = 58;
      const safeBottom = activeFlow ? 48 : 96;
      const availW = Math.max(240, viewport.width - safeLeft - safeRight);
      const availH = Math.max(200, viewport.height - safeTop - safeBottom);

      const rawScale = Math.min(
        availW / Math.max(1, bounds.width),
        availH / Math.max(1, bounds.height),
      );
      const scale = Math.max(MIN_SCALE, Math.min(1.05, rawScale));
      const cx = bounds.minX + bounds.width * 0.5;
      const cy = bounds.minY + bounds.height * 0.5;

      return {
        x: safeLeft + availW * 0.5 - cx * scale,
        y: safeTop + availH * 0.5 - cy * scale,
        scale,
      };
    },
    [effectiveLeftPanelWidth, showLegend, viewport.width, viewport.height, activeFlow],
  );

  // Auto-fit when viewport, bounds, or fitAllNonce changes
  useEffect(() => {
    if (isMobile) return;
    animateCameraTo(computeFitCamera(layout.bounds), 180);
  }, [
    isMobile,
    layout.bounds.width,
    layout.bounds.height,
    effectiveLeftPanelWidth,
    viewport.width,
    viewport.height,
    animateCameraTo,
    computeFitCamera,
  ]);

  useEffect(() => {
    if (fitAllNonce !== lastFitNonceRef.current) {
      lastFitNonceRef.current = fitAllNonce;
      if (!isMobile) {
        animateCameraTo(computeFitCamera(layout.bounds), 220);
      }
    }
  }, [fitAllNonce, isMobile, layout.bounds, animateCameraTo, computeFitCamera]);

  useEffect(() => {
    if (cameraFocusNonce !== lastCameraFocusNonceRef.current) {
      lastCameraFocusNonceRef.current = cameraFocusNonce;
      if (!isMobile && cameraFocusRegionId) {
        const cellId = model.nodeToCellId[cameraFocusRegionId];
        const cellLayout = cellId ? layout.cellsById[cellId] : null;
        if (cellLayout) {
          const safeLeft = effectiveLeftPanelWidth + 18;
          const availW = Math.max(240, viewport.width - safeLeft - 18);
          const availH = Math.max(200, viewport.height - 100);
          const scale = Math.min(
            1.04,
            Math.max(
              0.72,
              Math.min(
                availW / (cellLayout.rect.width + 120),
                availH / (cellLayout.rect.height + 120),
              ),
            ),
          );
          const cx = cellLayout.rect.x + cellLayout.rect.width * 0.5;
          const cy = cellLayout.rect.y + cellLayout.rect.height * 0.5;
          animateCameraTo({
            x: safeLeft + availW * 0.5 - cx * scale,
            y: 52 + availH * 0.5 - cy * scale,
            scale,
          });
        }
      }
    }
  }, [
    cameraFocusNonce,
    cameraFocusRegionId,
    isMobile,
    model.nodeToCellId,
    layout.cellsById,
    effectiveLeftPanelWidth,
    viewport.width,
    viewport.height,
    animateCameraTo,
  ]);

  // Wheel zoom & pan
  useEffect(() => {
    const el = containerRef.current;
    if (!el || isMobile) return;
    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-pipeline-no-pan="true"]')) return;
      e.preventDefault();
      cancelAnimation();
      const cur = cameraRef.current;
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) < 2) {
        const rect = el.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const factor = Math.exp(-e.deltaY * 0.0014);
        const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, cur.scale * factor));
        const wx = (px - cur.x) / cur.scale;
        const wy = (py - cur.y) / cur.scale;
        setCamera({
          x: px - wx * nextScale,
          y: py - wy * nextScale,
          scale: nextScale,
        });
      } else {
        setCamera({
          x: cur.x - e.deltaX,
          y: cur.y - e.deltaY,
          scale: cur.scale,
        });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [isMobile, cancelAnimation]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'button, a, input, select, [data-pipeline-no-pan="true"], [data-matrix-node]',
        )
      ) {
        return;
      }
      cancelAnimation();
      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
        moved: false,
        captured: false,
      };
    },
    [cancelAnimation],
  );

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) > 4) {
      d.moved = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
        d.captured = true;
      } catch {
        // Ignore capture errors
      }
    }
    if (d.moved) {
      setCamera((prev) => ({
        ...prev,
        x: d.camX + dx,
        y: d.camY + dy,
      }));
    }
  }, []);

  const endPointerDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    if (d.captured) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    if (d.moved) {
      suppressNextClickRef.current = true;
    } else if (selectedEntityId || selectedLinkId) {
      // Clicking empty canvas background clears selection trace cleanly
      onSelectEntity(null);
      onSelectLink(null);
    }
    d.active = false;
    setIsDragging(false);
  }, [selectedEntityId, selectedLinkId, onSelectEntity, onSelectLink]);

  const handleClickCapture = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      e.stopPropagation();
    }
  }, []);

  const handleZoomBy = useCallback(
    (factor: number) => {
      if (lodView === 'overview' && factor > 1) {
        setLodView('matrix');
        return;
      }
      const cur = cameraRef.current;
      const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, cur.scale * factor));
      if (nextScale >= 1.45 && lodView === 'matrix') {
        setLodView('lab');
        return;
      }
      const cx = viewport.width * 0.5;
      const cy = viewport.height * 0.5;
      const wx = (cx - cur.x) / cur.scale;
      const wy = (cy - cur.y) / cur.scale;
      animateCameraTo({
        x: cx - wx * nextScale,
        y: cy - wy * nextScale,
        scale: nextScale,
      });
    },
    [lodView, viewport.width, viewport.height, animateCameraTo],
  );

  const handleFitView = useCallback(() => {
    animateCameraTo(computeFitCamera(layout.bounds), 220);
  }, [animateCameraTo, computeFitCamera, layout.bounds]);

  const handleResetViewClick = useCallback(() => {
    setWireFocusMode('focus');
    setOobCollapsed(false);
    setNandBayFolded(false);
    setLodView('overview');
    onResetView();
  }, [onResetView]);

  const handleFocusColumn = useCallback(
    (colKey: string, rootEntityId: string | null) => {
      setLodView('matrix');
      if (rootEntityId) {
        const cellId = model.cells.find((c) => c.colKey === colKey && c.rowKey === 'siliconRow')?.id;
        if (cellId && !expandedStageIds.includes(cellId)) {
          onToggleStage(cellId);
        }
        onSelectEntity(null);
      }
      // Smoothly frame the column once matrix mounts
      window.setTimeout(() => {
        const targetCell = model.cells.find(
          (c) => c.colKey === colKey && c.rowKey === 'siliconRow',
        );
        const cellLayout = targetCell ? layout.cellsById[targetCell.id] : null;
        if (cellLayout) {
          const safeLeft = effectiveLeftPanelWidth + 18;
          const availW = Math.max(240, viewport.width - safeLeft - 18);
          const availH = Math.max(200, viewport.height - 130);
          const scale = Math.min(
            1.02,
            Math.max(
              0.68,
              Math.min(
                availW / (cellLayout.rect.width + 180),
                availH / (cellLayout.rect.height + 260),
              ),
            ),
          );
          const cx = cellLayout.rect.x + cellLayout.rect.width * 0.5;
          const cy = cellLayout.rect.y + cellLayout.rect.height * 0.5;
          animateCameraTo({
            x: safeLeft + availW * 0.5 - cx * scale,
            y: 58 + availH * 0.5 - cy * scale,
            scale,
          });
        }
      }, 60);
    },
    [
      model.cells,
      expandedStageIds,
      onToggleStage,
      onSelectEntity,
      layout.cellsById,
      effectiveLeftPanelWidth,
      viewport.width,
      viewport.height,
      animateCameraTo,
    ],
  );

  const expandableCellIds = useMemo(
    () =>
      model.cells
        .filter((c) => c.allNodes.length > c.visibleNodes.length || c.isExpanded)
        .map((c) => c.id),
    [model.cells],
  );
  const anyExpanded = useMemo(
    () => model.cells.some((c) => c.isExpanded) || expandedStageIds.length > 0,
    [model.cells, expandedStageIds.length],
  );

  const signalsHasCustomState =
    !dataChannelActive ||
    !controlChannelActive ||
    !oobSecChannelActive ||
    effectiveShowSpecGovernance ||
    wireFocusMode === 'all' ||
    showLegend;

  const zoomPercent = Math.round(camera.scale * 100);

  const dotGridBackground: React.CSSProperties = useMemo(
    () => ({
      backgroundColor: isDark ? '#0B1120' : '#F8FAFC',
      backgroundImage: isDark
        ? 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)'
        : 'radial-gradient(rgba(15, 23, 42, 0.08) 1px, transparent 1px)',
      backgroundSize: '22px 22px',
    }),
    [isDark],
  );

  const hoveredEdge = useMemo(
    () => (hoveredEdgeId ? layout.edges.find((e) => e.id === hoveredEdgeId) ?? null : null),
    [hoveredEdgeId, layout.edges],
  );

  const contextStrip = (
    <div
      data-pipeline-ui="context-strip"
      data-pipeline-no-pan="true"
      className="pointer-events-auto inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-md backdrop-blur-md dark:border-slate-700/85 dark:bg-slate-900/95"
    >
      {/* 1. Expand all / Fold all */}
      <button
        type="button"
        data-pipeline-ui="expand-collapse-all"
        onClick={() => {
          if (anyExpanded) {
            onCollapseAllStages();
          } else {
            setLodView('matrix');
            onExpandAllStages(expandableCellIds);
          }
        }}
        className={`inline-flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold transition ${
          anyExpanded
            ? 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-500/20 dark:text-sky-200'
            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white'
        }`}
      >
        {anyExpanded ? (
          <>
            <ChevronsDownUp size={12} className="shrink-0" />
            <span>{isMobile ? 'Fold' : 'Fold all'}</span>
          </>
        ) : (
          <>
            <ChevronsUpDown size={12} className="shrink-0" />
            <span>{isMobile ? 'Expand' : 'Expand all'}</span>
          </>
        )}
      </button>

      <span className="h-3.5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

      {/* 2. Signals ▾ Popover */}
      <div ref={signalsMenu.ref} className="relative shrink-0">
        <button
          type="button"
          data-pipeline-ui="signals-menu"
          aria-haspopup="menu"
          aria-expanded={signalsMenu.open}
          onClick={signalsMenu.toggle}
          className={`inline-flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold transition ${
            signalsMenu.open
              ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white'
          }`}
        >
          <Sliders size={12} className="shrink-0" />
          <span>Signals</span>
          {signalsHasCustomState && !signalsMenu.open && (
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400"
            />
          )}
          <ChevronDown
            size={11}
            className={`shrink-0 opacity-75 transition-transform ${
              signalsMenu.open ? 'rotate-180' : ''
            }`}
          />
        </button>

        {signalsMenu.open && (
          <div
            role="menu"
            aria-label="Signal channels and overlays"
            data-pipeline-ui="signals-popover"
            data-pipeline-no-pan="true"
            className="absolute left-0 top-full z-50 mt-1.5 w-[232px] rounded-xl border border-slate-200/95 bg-white p-1.5 shadow-2xl dark:border-slate-700 dark:bg-[#0F172A]"
          >
            <div className="px-2 pt-0.5 pb-1 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Signal Channels
            </div>
            <SignalsMenuSwitchRow
              glyph={<span className="text-blue-600 dark:text-sky-400">●</span>}
              label="Data Path"
              checked={dataChannelActive}
              disabled={!onTogglePlane}
              dataFilter="data"
              onToggle={() => onTogglePlane?.('in-band-data')}
            />
            <SignalsMenuSwitchRow
              glyph={<span className="text-cyan-600 dark:text-cyan-400">┄</span>}
              label="Control & Queues"
              checked={controlChannelActive}
              disabled={!onTogglePlane}
              dataFilter="control"
              onToggle={() => onTogglePlane?.('control-admin')}
            />
            <SignalsMenuSwitchRow
              glyph={<span className="text-amber-600 dark:text-amber-400">⋯</span>}
              label="OOB & Security"
              checked={oobSecChannelActive}
              disabled={!onTogglePlane}
              dataFilter="oob-sec"
              onToggle={handleToggleOobSec}
            />
            <SignalsMenuSwitchRow
              glyph={<span className="text-violet-600 dark:text-violet-400">◇</span>}
              label="Spec Governance Links"
              checked={effectiveShowSpecGovernance}
              dataFilter="spec-links"
              onToggle={handleToggleSpecGovernance}
            />
            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
            <SignalsMenuSwitchRow
              glyph={<span className="text-emerald-600 dark:text-emerald-400">⇶</span>}
              label="Show All Cross-Links"
              checked={wireFocusMode === 'all'}
              dataFilter="all-wires"
              onToggle={() =>
                setWireFocusMode((m) => (m === 'focus' ? 'all' : 'focus'))
              }
            />
            <SignalsMenuSwitchRow
              glyph={<span className="text-slate-500 dark:text-slate-400">≡</span>}
              label="Matrix & Wire Legend"
              checked={showLegend}
              dataFilter="wire-legend"
              onToggle={() => onSetShowLegend(!showLegend)}
            />
          </div>
        )}
      </div>

      {/* 3. Wires Focus Indicator Pill */}
      {!isMobile && (
        <>
          <span className="h-3.5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
          <button
            type="button"
            data-matrix-ui="wire-mode-pill"
            onClick={() =>
              setWireFocusMode((m) => (m === 'focus' ? 'all' : 'focus'))
            }
            title="Click any block or wire to trace its path, or toggle between calm spine trunks and all cross-links"
            className={`inline-flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold transition ${
              wireFocusMode === 'focus'
                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <span>{wireFocusMode === 'focus' ? 'Wires: Clean Spine' : 'Wires: All'}</span>
          </button>
        </>
      )}

      {/* 4. Edit Setup */}
      {stackConfigurator && (
        <>
          <span className="h-3.5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
          <button
            type="button"
            data-pipeline-ui="edit-setup"
            aria-label="Edit Setup"
            onClick={() => onOpenStackBuilder()}
            className="inline-flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-50 hover:text-sky-800 dark:text-sky-300 dark:hover:bg-sky-950/60"
          >
            <SlidersHorizontal size={11.5} className="shrink-0" />
            <span>{isMobile ? 'Setup' : 'Edit Setup'}</span>
          </button>
        </>
      )}

      {isMobile && (
        <>
          <span className="h-3.5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
          <button
            type="button"
            data-reset-view-button="true"
            data-iso-ui="reset-view"
            aria-label="Reset View"
            title="Reset View (R)"
            onClick={handleResetViewClick}
            className="inline-flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw size={11.5} className="shrink-0" />
            <span>Reset</span>
          </button>
        </>
      )}
    </div>
  );

  const renderCellCard = (cellLayout: MatrixCellLayout, mobileMode = false) => {
    const { cell } = cellLayout;
    const isOob = cell.rowKey === 'oobRow';
    const isStack = cell.rowKey === 'stackRow';
    const cellBorderStyle = isStack
      ? 'border-dashed border-cyan-500/35 dark:border-cyan-400/30'
      : isOob
        ? 'border-amber-500/35 dark:border-amber-400/30'
        : 'border-slate-300/95 dark:border-slate-700/90';

    const cellBg = isStack
      ? 'bg-cyan-50/30 dark:bg-slate-900/55'
      : isOob
        ? 'bg-amber-50/30 dark:bg-slate-900/60'
        : 'bg-white/85 dark:bg-slate-900/80';

    return (
      <section
        key={cell.id}
        data-matrix-cell={cell.id}
        data-matrix-row={cell.rowKey}
        data-matrix-col={cell.colKey}
        style={
          mobileMode
            ? undefined
            : {
                position: 'absolute',
                left: `${cellLayout.rect.x}px`,
                top: `${cellLayout.rect.y}px`,
                width: `${cellLayout.rect.width}px`,
                height: `${cellLayout.rect.height}px`,
                zIndex:
                  cell.hasNandCutaway && nandSimOpen && !nandBayFolded ? 45 : 12,
              }
        }
        className={`rounded-2xl border shadow-xs transition-colors ${cellBorderStyle} ${cellBg} ${
          mobileMode ? 'relative w-full p-2.5' : ''
        }`}
      >
        {/* Cell Header */}
        <div
          style={
            mobileMode
              ? undefined
              : {
                  height: `${cellLayout.headerRect.height}px`,
                }
          }
          className="flex items-center justify-between gap-1.5 border-b border-slate-200/75 px-3 py-1 dark:border-slate-800/85"
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: cell.accentColor }}
            />
            <h3 className="truncate font-display text-[11.5px] font-bold text-slate-800 dark:text-slate-100">
              {cell.title}
            </h3>
          </div>

          <div
            data-pipeline-stage-spec-badges="true"
            className="flex shrink-0 items-center gap-1"
          >
            {cell.specBadges.slice(0, 1).map((sb) => (
              <span
                key={sb.shortTag}
                data-pipeline-spec-badge={sb.shortTag}
                className="rounded border px-1.5 py-0.2 font-mono text-[8.5px] font-semibold"
                style={{
                  borderColor: hexToRgba(sb.color, 0.35),
                  backgroundColor: hexToRgba(sb.color, isDark ? 0.16 : 0.08),
                  color: isDark ? '#E2E8F0' : sb.color,
                }}
              >
                {sb.shortTag}
              </span>
            ))}
          </div>
        </div>

        {mobileMode ? (
          <div className="mt-2 space-y-2">
            {cell.hasNandCutaway && model.nandArray && (
              <FoldableNandBayCard
                nand={model.nandArray}
                folded={nandBayFolded}
                onToggleFold={() => setNandBayFolded((v) => !v)}
                theme={theme}
                selectedEntityId={selectedEntityId}
                hoveredEntityId={hoveredEntityId}
                activeEntityIds={flowActiveEntitySet}
                focusEntityId={activeStep?.focusEntityId ?? null}
                mutatedEntityIds={mutatedEntitySet}
                onSelectEntity={(id) => onSelectEntity(id)}
                onHoverEntity={setHoveredEntityId}
              />
            )}
            {cell.visibleNodes.map((node) => (
              <div key={node.id} className="w-full">
                <MatrixNodeCardView
                  item={node}
                  theme={theme}
                  isSelected={selectedEntityId === node.id}
                  isHovered={hoveredEntityId === node.id}
                  isLit={litNodeIds.has(node.id)}
                  isDimmed={hasSpotlight && !litNodeIds.has(node.id)}
                  specLensColor={
                    activeSpecLensId && traceHighlight.litEntityIds.has(node.id)
                      ? traceHighlight.lensColor
                      : null
                  }
                  onSelect={(id) => onSelectEntity(id)}
                  onHover={setHoveredEntityId}
                />
              </div>
            ))}
            {(cell.hiddenNodeCount > 0 || cell.isExpanded) && (
              <button
                type="button"
                onClick={() => onToggleStage(cell.id)}
                className="flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-200/90 bg-white/85 py-1 font-mono text-[10px] font-semibold text-sky-700 transition hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-sky-300"
              >
                <span>
                  {cell.isExpanded
                    ? 'Fold blocks'
                    : `+${cell.hiddenNodeCount} more blocks`}
                </span>
                {cell.isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Sub-group dividers (Desktop) */}
            {cellLayout.subGroupHeaders.map((sg) => (
              <div
                key={`${cell.id}-sg-${sg.label}`}
                style={{
                  position: 'absolute',
                  left: `${sg.rect.x - cellLayout.rect.x}px`,
                  top: `${sg.rect.y - cellLayout.rect.y}px`,
                  width: `${sg.rect.width}px`,
                  height: `${sg.rect.height}px`,
                }}
                className="flex items-center gap-1.5 px-1"
              >
                <span className="truncate font-mono text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {sg.label}
                </span>
                <span className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
              </div>
            ))}

            {/* Embedded 3D NAND Cutaway inside (siliconRow, mediaCol) */}
            {cell.hasNandCutaway && model.nandArray && cellLayout.nandRect && (
              <div
                data-pipeline-nand-bay="true"
                style={{
                  position: 'absolute',
                  left: `${cellLayout.nandRect.x - cellLayout.rect.x}px`,
                  top: `${cellLayout.nandRect.y - cellLayout.rect.y}px`,
                  width: `${cellLayout.nandRect.width}px`,
                }}
              >
                <FoldableNandBayCard
                  nand={model.nandArray}
                  folded={nandBayFolded}
                  onToggleFold={() => setNandBayFolded((v) => !v)}
                  theme={theme}
                  selectedEntityId={selectedEntityId}
                  hoveredEntityId={hoveredEntityId}
                  activeEntityIds={flowActiveEntitySet}
                  focusEntityId={activeStep?.focusEntityId ?? null}
                  mutatedEntityIds={mutatedEntitySet}
                  onSelectEntity={(id) => onSelectEntity(id)}
                  onHoverEntity={setHoveredEntityId}
                  onSimulatorOpenChange={setNandSimOpen}
                />
              </div>
            )}

            {/* Node Cards */}
            {cellLayout.nodes.map((nl: MatrixNodeLayout) => (
              <div
                key={nl.id}
                style={{
                  position: 'absolute',
                  left: `${nl.rect.x - cellLayout.rect.x}px`,
                  top: `${nl.rect.y - cellLayout.rect.y}px`,
                  width: `${nl.rect.width}px`,
                  height: `${nl.rect.height}px`,
                }}
              >
                <MatrixNodeCardView
                  item={nl.item}
                  theme={theme}
                  compact={isOob && !cell.isExpanded}
                  isSelected={selectedEntityId === nl.id}
                  isHovered={hoveredEntityId === nl.id}
                  isLit={litNodeIds.has(nl.id)}
                  isDimmed={hasSpotlight && !litNodeIds.has(nl.id)}
                  specLensColor={
                    activeSpecLensId && traceHighlight.litEntityIds.has(nl.id)
                      ? traceHighlight.lensColor
                      : null
                  }
                  onSelect={(id) => onSelectEntity(id)}
                  onHover={setHoveredEntityId}
                />
              </div>
            ))}

            {/* Expand / Fold Footer */}
            {cellLayout.footerRect && (
              <button
                type="button"
                data-matrix-cell-toggle={cell.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStage(cell.id);
                }}
                style={{
                  position: 'absolute',
                  left: `${cellLayout.footerRect.x - cellLayout.rect.x}px`,
                  top: `${cellLayout.footerRect.y - cellLayout.rect.y}px`,
                  width: `${cellLayout.footerRect.width}px`,
                  height: `${cellLayout.footerRect.height}px`,
                }}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-200/90 bg-white/90 font-mono text-[10px] font-semibold text-sky-700 transition hover:border-sky-400 hover:bg-sky-50 dark:border-slate-700/80 dark:bg-slate-800/85 dark:text-sky-300 dark:hover:bg-slate-800"
              >
                <span>
                  {cell.isExpanded
                    ? 'Fold cell'
                    : `+${cell.hiddenNodeCount} more in ${cell.title.split(' ')[0]}`}
                </span>
                {cell.isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              </button>
            )}
          </>
        )}
      </section>
    );
  };

  const stageJumpStrip = !isMobile ? (
    <div
      role="tablist"
      aria-label="Semantic zoom & stage jump navigator"
      data-stage-jump-strip="true"
      data-pipeline-no-pan="true"
      className="pointer-events-auto inline-flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-md backdrop-blur-md dark:border-slate-700/85 dark:bg-slate-900/95 [scrollbar-width:none]"
    >
      <button
        type="button"
        role="tab"
        aria-selected={lodView === 'overview'}
        data-stage-jump="overview"
        onClick={() => setLodView('overview')}
        className={`inline-flex h-7 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold transition ${
          lodView === 'overview'
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
        }`}
      >
        Full System
      </button>
      {model.columns.map((colMeta) => {
        const shortName =
          colMeta.key === 'hostCol'
            ? '1 Host'
            : colMeta.key === 'fabricCol'
              ? '2 PCIe'
              : colMeta.key === 'deviceCol'
                ? '3 SSD & FTL'
                : '4 NAND';
        return (
          <button
            key={`jmp-${colMeta.key}`}
            type="button"
            role="tab"
            aria-selected={false}
            data-stage-jump={colMeta.key}
            onClick={() => handleFocusColumn(colMeta.key, colMeta.primaryRootId)}
            className="inline-flex h-7 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {shortName}
          </button>
        );
      })}
      <button
        type="button"
        role="tab"
        aria-selected={lodView === 'matrix'}
        data-stage-jump="matrix"
        onClick={() => {
          setLodView('matrix');
          window.setTimeout(() => animateCameraTo(computeFitCamera(layout.bounds), 220), 40);
        }}
        className={`inline-flex h-7 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold transition ${
          lodView === 'matrix'
            ? 'bg-slate-900 text-white shadow-xs dark:bg-sky-500 dark:text-slate-950'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
        }`}
      >
        Matrix
      </button>
      <span className="mx-0.5 h-3.5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
      <button
        type="button"
        role="tab"
        aria-selected={lodView === 'lab'}
        data-stage-jump="lab"
        onClick={() => setLodView('lab')}
        className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-bold transition ${
          lodView === 'lab'
            ? 'bg-amber-500 text-white shadow-xs'
            : 'bg-amber-500/12 text-amber-800 hover:bg-amber-500/22 dark:bg-amber-500/20 dark:text-amber-200'
        }`}
      >
        <Sparkles size={11} className="shrink-0" />
        <span>FTL &amp; GC Lab</span>
      </button>
    </div>
  ) : null;

  const zoomTierLabel =
    lodView === 'overview' ? 'Overview' : lodView === 'lab' ? 'Deep' : 'Subsystems';

  return (
    <div
      ref={containerRef}
      data-pipeline-canvas="true"
      data-matrix-canvas="true"
      data-pipeline-lod={lodView}
      data-pipeline-mode={isMobile ? 'mobile' : 'desktop'}
      className="relative h-full w-full select-none overflow-hidden"
      style={dotGridBackground}
    >
      {/* Top-Left Context Strip + Semantic Zoom Stage Jump Bar (Desktop) */}
      {!isMobile && (
        <div
          className="pointer-events-none absolute top-3 right-3 z-30 flex flex-nowrap items-center justify-between gap-2 transition-[left] duration-200"
          style={{ left: `${effectiveLeftPanelWidth + 14}px` }}
        >
          {contextStrip}
          {stageJumpStrip}
        </div>
      )}

      {isMobile ? (
        <div className="h-full w-full overflow-y-auto overflow-x-hidden px-3 pt-2.5 pb-28">
          <div className="mb-3 flex max-w-full flex-col gap-2">
            {contextStrip}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLodView('overview')}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  lodView === 'overview'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => setLodView('matrix')}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  lodView === 'matrix'
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-500 dark:bg-sky-500'
                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                All Blocks
              </button>
              <button
                type="button"
                onClick={() => setLodView('lab')}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                  lodView === 'lab'
                    ? 'border-amber-500 bg-amber-500 text-white'
                    : 'border-amber-400/70 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                }`}
              >
                <Sparkles size={11} />
                <span>FTL &amp; GC Lab</span>
              </button>
            </div>
            {showLegend && (
              <PipelineWireLegendPopover
                theme={theme}
                onClose={() => onSetShowLegend(false)}
              />
            )}
          </div>

          {lodView === 'lab' ? (
            <FtlGcLiveStudio
              workloadId={trafficWorkloadId}
              tick={trafficTick}
              isPlaying={trafficPlaying}
              theme={theme}
              onBackToSystem={() => setLodView('overview')}
              onSelectWorkload={handleSelectWorkload}
              onTogglePlay={() => setTrafficPlaying((p) => !p)}
              onStepNext={handleStepTraffic}
            />
          ) : lodView === 'overview' ? (
            <OneShotOverview
              model={model}
              tick={trafficTick}
              theme={theme}
              leftPanelWidth={0}
              oobCollapsed={oobCollapsed}
              onToggleOobCollapsed={() => setOobCollapsed((v) => !v)}
              onFocusColumn={handleFocusColumn}
              onSelectEntity={(id) => onSelectEntity(id)}
              onOpenLab={() => setLodView('lab')}
              onOpenNandCutaway={() => {
                const mediaCellId = model.cells.find(
                  (c) => c.colKey === 'mediaCol' && c.rowKey === 'siliconRow',
                )?.id;
                if (mediaCellId && !expandedStageIds.includes(mediaCellId)) {
                  onToggleStage(mediaCellId);
                }
                setLodView('matrix');
              }}
            />
          ) : (
            <div className="space-y-4">
            {model.columns.map((colMeta, idx) => {
              const colCells = layout.cells.filter(
                (cl) => cl.cell.colKey === colMeta.key,
              );
              return (
                <React.Fragment key={colMeta.key}>
                  <div className="space-y-2 rounded-2xl border border-slate-200/90 bg-white/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold text-white"
                          style={{ backgroundColor: colMeta.accentColor }}
                        >
                          {colMeta.stepNumber}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-display text-xs font-bold text-slate-900 dark:text-slate-100">
                            {colMeta.title}
                          </div>
                          <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                            {colMeta.subtitle}
                          </div>
                        </div>
                      </div>
                      {colMeta.primaryRootId && (
                        <button
                          type="button"
                          onClick={() => onOpenStageInIso(colMeta.primaryRootId!)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <Box size={11} />
                          <span>3D</span>
                        </button>
                      )}
                    </div>
                    {colCells.map((cl) => renderCellCard(cl, true))}
                  </div>
                  {idx < model.columns.length - 1 && (
                    <div className="flex justify-center">
                      <ArrowDown size={15} className="text-slate-400 dark:text-slate-500" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}

            <button
              type="button"
              data-pipeline-sideband-toggle="true"
              aria-expanded={!oobCollapsed}
              onClick={() => setOobCollapsed((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-amber-500/35 bg-white/90 px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:bg-slate-900/85 dark:text-amber-300"
            >
              <span>OOB, Telemetry, Security &amp; PLP Rail</span>
              <span>{oobCollapsed ? 'Expand' : 'Fold'}</span>
            </button>
          </div>
          )}
          {!activeFlow && lodView === 'overview' && (
            <TrafficControlDock
              workloadId={trafficWorkloadId}
              tick={trafficTick}
              isPlaying={trafficPlaying}
              theme={theme}
              leftPanelWidth={0}
              onSelectWorkload={handleSelectWorkload}
              onTogglePlay={() => setTrafficPlaying((p) => !p)}
              onStepNext={handleStepTraffic}
              onOpenLab={() => setLodView('lab')}
            />
          )}
        </div>
      ) : lodView === 'lab' ? (
        <div className="relative h-full w-full overflow-hidden">
          <FtlGcLiveStudio
            workloadId={trafficWorkloadId}
            tick={trafficTick}
            isPlaying={trafficPlaying}
            theme={theme}
            onBackToSystem={() => setLodView('overview')}
            onSelectWorkload={handleSelectWorkload}
            onTogglePlay={() => setTrafficPlaying((p) => !p)}
            onStepNext={handleStepTraffic}
          />
          <div
            data-pipeline-ui="camera-controls"
            data-pipeline-no-pan="true"
            className="pointer-events-auto absolute right-3.5 bottom-3.5 z-30 flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-md dark:border-slate-700/85 dark:bg-slate-900/95"
          >
            <span
              data-pipeline-lod-badge="true"
              className="rounded-lg bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:text-amber-200"
            >
              {zoomTierLabel}
            </span>
            <button
              type="button"
              data-reset-view-button="true"
              data-iso-ui="reset-view"
              title="Reset View (R)"
              onClick={handleResetViewClick}
              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RotateCcw size={12} className="shrink-0" />
              <span>Reset View</span>
            </button>
          </div>
        </div>
      ) : lodView === 'overview' ? (
        <div
          className="relative h-full w-full overflow-hidden"
          onWheel={(e) => {
            if (e.target instanceof HTMLElement && e.target.closest('[data-pipeline-no-pan="true"]')) return;
            if (e.deltaY < -40) {
              setLodView('matrix');
            }
          }}
        >
          {showLegend && (
            <div
              className="pointer-events-none absolute top-[54px] z-30 transition-[left] duration-200"
              style={{ left: `${effectiveLeftPanelWidth + 14}px` }}
            >
              <PipelineWireLegendPopover
                theme={theme}
                onClose={() => onSetShowLegend(false)}
              />
            </div>
          )}

          <OneShotOverview
            model={model}
            tick={trafficTick}
            theme={theme}
            leftPanelWidth={effectiveLeftPanelWidth}
            oobCollapsed={oobCollapsed}
            onToggleOobCollapsed={() => setOobCollapsed((v) => !v)}
            onFocusColumn={handleFocusColumn}
            onSelectEntity={(id) => onSelectEntity(id)}
            onOpenLab={() => setLodView('lab')}
            onOpenNandCutaway={() => {
              const mediaCellId = model.cells.find(
                (c) => c.colKey === 'mediaCol' && c.rowKey === 'siliconRow',
              )?.id;
              if (mediaCellId && !expandedStageIds.includes(mediaCellId)) {
                onToggleStage(mediaCellId);
              }
              setLodView('matrix');
            }}
          />

          {!activeFlow && (
            <TrafficControlDock
              workloadId={trafficWorkloadId}
              tick={trafficTick}
              isPlaying={trafficPlaying}
              theme={theme}
              leftPanelWidth={effectiveLeftPanelWidth}
              onSelectWorkload={handleSelectWorkload}
              onTogglePlay={() => setTrafficPlaying((p) => !p)}
              onStepNext={handleStepTraffic}
              onOpenLab={() => setLodView('lab')}
            />
          )}

          {/* Bottom-Right Zoom Pill + LOD Tier Badge + Single Reset View */}
          <div
            data-pipeline-ui="camera-controls"
            data-pipeline-no-pan="true"
            className="pointer-events-auto absolute right-3.5 bottom-3.5 z-30 flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-md dark:border-slate-700/85 dark:bg-slate-900/95"
          >
            <span
              data-pipeline-lod-badge="true"
              className="rounded-lg bg-blue-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-200"
            >
              {zoomTierLabel}
            </span>
            <button
              type="button"
              title="Zoom out (already at overview)"
              aria-label="Zoom out"
              disabled
              className="inline-flex h-7 w-7 cursor-not-allowed items-center justify-center rounded-xl text-slate-300 dark:text-slate-600"
            >
              <Minus size={13} />
            </button>
            <button
              type="button"
              title="Inspect Sub-Components"
              aria-label="Zoom into sub-components matrix"
              onClick={() => setLodView('matrix')}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Plus size={13} />
            </button>
            <span
              aria-hidden="true"
              className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700"
            />
            <button
              type="button"
              data-reset-view-button="true"
              data-iso-ui="reset-view"
              title="Reset View (R)"
              onClick={handleResetViewClick}
              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RotateCcw size={12} className="shrink-0" />
              <span>Reset View</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`relative h-full w-full overflow-hidden ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointerDrag}
          onPointerCancel={endPointerDrag}
          onClickCapture={handleClickCapture}
        >

          {/* Active Click-to-Trace Status Pill (Top-Center) */}
          {!activeFlow &&
            (traceHighlight.mode === 'wire' || traceHighlight.mode === 'trace') && (() => {
              const tracedBus = traceHighlight.focusBusId
                ? dataset.buses.find((b) => b.id === traceHighlight.focusBusId) ?? null
                : null;
              const tracedEnt = traceHighlight.focusEntityId
                ? entityById.get(traceHighlight.focusEntityId) ?? null
                : null;
              const fromEnt = tracedBus ? entityById.get(tracedBus.fromEntityId) : null;
              const toEnt = tracedBus ? entityById.get(tracedBus.toEntityId) : null;
              return (
                <div
                  data-matrix-ui="trace-banner"
                  data-pipeline-no-pan="true"
                  className="pointer-events-auto absolute top-3 left-1/2 z-30 flex max-w-[min(90%,600px)] -translate-x-1/2 items-center gap-2 rounded-xl border border-sky-500/45 bg-white/96 px-3 py-1.5 text-[11px] shadow-lg backdrop-blur-md dark:border-sky-400/45 dark:bg-slate-900/96"
                >
                  <span className="rounded bg-sky-600 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-white">
                    {traceHighlight.mode === 'wire' ? 'Path Trace' : 'I/O Trace'}
                  </span>
                  {tracedBus ? (
                    <span className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-100">
                      <strong>{fromEnt?.shortLabel || tracedBus.fromEntityId}</strong>
                      <span className="mx-1 opacity-60">→</span>
                      <strong>{toEnt?.shortLabel || tracedBus.toEntityId}</strong>
                      <span className="mx-1.5 opacity-40">·</span>
                      <span>{tracedBus.interconnectType || tracedBus.label}</span>
                    </span>
                  ) : tracedEnt ? (
                    <span className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-100">
                      <strong>{tracedEnt.shortLabel || tracedEnt.name}</strong>
                      <span className="mx-1.5 opacity-40">·</span>
                      <span className="font-mono text-[10px] opacity-75">
                        {litEdgeIds.size} connected {litEdgeIds.size === 1 ? 'path' : 'paths'}
                      </span>
                    </span>
                  ) : null}
                  {tracedEnt && (
                    <button
                      type="button"
                      onClick={() => onOpenStageInIso(tracedEnt.id)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Box size={10.5} />
                      <span>3D Bench</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectEntity(null);
                      onSelectLink(null);
                    }}
                    className="shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    Clear
                  </button>
                </div>
              );
            })()}

          {showLegend && (
            <div
              className="pointer-events-none absolute top-[52px] z-30 transition-[left] duration-200"
              style={{ left: `${effectiveLeftPanelWidth + 14}px` }}
            >
              <PipelineWireLegendPopover
                theme={theme}
                onClose={() => onSetShowLegend(false)}
              />
            </div>
          )}

          {/* World-Transformed Matrix Layer */}
          <div
            data-pipeline-world="true"
            className="absolute top-0 left-0 origin-top-left will-change-transform"
            style={{
              transform: `translate3d(${camera.x.toFixed(1)}px, ${camera.y.toFixed(
                1,
              )}px, 0) scale(${camera.scale.toFixed(4)})`,
            }}
          >
            {/* 1. Column Swimlane Backdrops & Top Column Banners */}
            {layout.columnHeaders.map((colHdr) => (
              <React.Fragment key={colHdr.meta.key}>
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: `${colHdr.backdropRect.x}px`,
                    top: `${colHdr.backdropRect.y}px`,
                    width: `${colHdr.backdropRect.width}px`,
                    height: `${colHdr.backdropRect.height}px`,
                  }}
                  className="rounded-2xl border border-slate-200/55 bg-slate-100/35 dark:border-slate-800/70 dark:bg-slate-900/30"
                />
                <div
                  data-matrix-col-header={colHdr.meta.key}
                  style={{
                    position: 'absolute',
                    left: `${colHdr.rect.x}px`,
                    top: `${colHdr.rect.y}px`,
                    width: `${colHdr.rect.width}px`,
                    height: `${colHdr.rect.height}px`,
                    zIndex: 14,
                  }}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/95 bg-white/95 px-3 shadow-xs dark:border-slate-700/90 dark:bg-slate-900/95"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-extrabold text-white"
                      style={{ backgroundColor: colHdr.meta.accentColor }}
                    >
                      {colHdr.meta.stepNumber}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-display text-[12px] font-bold leading-tight text-slate-900 dark:text-slate-100">
                        {colHdr.meta.title}
                      </div>
                      <div className="truncate text-[9.5px] leading-tight text-slate-500 dark:text-slate-400">
                        {colHdr.meta.subtitle}
                      </div>
                    </div>
                  </div>
                  {colHdr.meta.primaryRootId && (
                    <button
                      type="button"
                      title="Inspect physical board on 3D Hardware Bench"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenStageInIso(colHdr.meta.primaryRootId!);
                      }}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-200/90 bg-slate-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-600 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-400 dark:hover:text-sky-300"
                    >
                      <Box size={10.5} />
                      <span>3D</span>
                    </button>
                  )}
                </div>
              </React.Fragment>
            ))}

            {/* 2. Left Row-Band Pills (SW & SPEC · HW & DRAM · OOB & PWR) */}
            {layout.rowHeaders.map((rowHdr) => (
              <div
                key={rowHdr.meta.key}
                data-matrix-row-header={rowHdr.meta.key}
                style={{
                  position: 'absolute',
                  left: `${rowHdr.rect.x}px`,
                  top: `${rowHdr.rect.y}px`,
                  width: `${rowHdr.rect.width}px`,
                  height: `${rowHdr.rect.height}px`,
                  borderColor: hexToRgba(rowHdr.meta.accentColor, 0.4),
                  backgroundColor: hexToRgba(
                    rowHdr.meta.accentColor,
                    isDark ? 0.14 : 0.08,
                  ),
                }}
                className="flex flex-col items-center justify-center rounded-2xl border px-1.5 text-center"
              >
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold tracking-wide text-white"
                  style={{ backgroundColor: rowHdr.meta.accentColor }}
                >
                  {rowHdr.meta.shortTag}
                </span>
                <span className="mt-1.5 text-[9.5px] font-semibold leading-tight text-slate-600 dark:text-slate-300">
                  {rowHdr.meta.index === 0
                    ? 'Dashed Layers'
                    : rowHdr.meta.index === 1
                      ? 'Solid Silicon'
                      : 'Sideband Rail'}
                </span>
              </div>
            ))}

            {/* 3. Matrix Cells (4 Columns × 3 Rows) */}
            {layout.cells.map((cl) => renderCellCard(cl, false))}

            {/* 4. Collapsible OOB Rail Divider Pill */}
            {layout.oobDividerRect && (
              <button
                type="button"
                data-pipeline-sideband-toggle="true"
                data-pipeline-no-pan="true"
                aria-expanded={!oobCollapsed}
                onClick={(e) => {
                  e.stopPropagation();
                  setOobCollapsed((v) => !v);
                }}
                style={{
                  position: 'absolute',
                  left: `${layout.oobDividerRect.x + layout.oobDividerRect.width * 0.5}px`,
                  top: `${layout.oobDividerRect.y}px`,
                  zIndex: 28,
                }}
                className="inline-flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-500/40 bg-white/98 px-3 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-amber-800 shadow-xs transition hover:border-amber-500 hover:bg-amber-50 dark:border-amber-400/35 dark:bg-slate-900/98 dark:text-amber-300"
              >
                <span>Row 3 · OOB Management, Telemetry, Security &amp; PLP</span>
                <span className="inline-flex items-center gap-0.5 text-sky-700 dark:text-sky-300">
                  <span>{oobCollapsed ? 'Expand' : 'Fold'}</span>
                  {oobCollapsed ? <ChevronDown size={10} /> : <ChevronUp size={10} />}
                </span>
              </button>
            )}

            {/* 5. Orthogonal Corridor & Gutter SVG Wire Overlay (rendered ABOVE backdrops & cells so traces stay crisp!) */}
            <svg
              width={layout.bounds.width}
              height={layout.bounds.height}
              viewBox={`0 0 ${layout.bounds.width} ${layout.bounds.height}`}
              className="pointer-events-none absolute top-0 left-0 overflow-visible"
              style={{ zIndex: 22 }}
            >
              <style>{`
                @keyframes matrixDashFlow {
                  to { stroke-dashoffset: -24; }
                }
                .matrix-trace-flow {
                  stroke-dasharray: 7 5;
                  animation: matrixDashFlow 0.85s linear infinite;
                }
              `}</style>
              {layout.edges.map((edge: MatrixEdgeLayout) => {
                const { connection: conn } = edge;
                if (
                  conn.isSpecGovernance &&
                  !effectiveShowSpecGovernance &&
                  !litEdgeIds.has(edge.id)
                ) {
                  return null;
                }
                const isLit =
                  litEdgeIds.has(edge.id) ||
                  hoveredEdgeId === edge.id ||
                  conn.isFlowActive ||
                  conn.buses.some((b) => b.id === selectedLinkId);

                // In Clean Spine focus mode, show ONLY primary straight trunks at rest,
                // and reveal exact multi-hop node-to-node wires on hover, click, or flow playback!
                if (
                  wireFocusMode === 'focus' &&
                  !isLit &&
                  (!conn.isPrimaryTrunk || hasSpotlight)
                ) {
                  return null;
                }

                const wireTheme = getWireStyleFamilyForTheme(
                  resolveWireStyleFamily(conn.primaryBus),
                  theme,
                );
                const strokeColor = wireTheme.color;
                const strokeW = isLit
                  ? conn.primaryBus.plane === 'in-band-data'
                    ? 3.2
                    : 2.5
                  : conn.primaryBus.plane === 'in-band-data'
                    ? 2.4
                    : 1.75;
                const dashAttr = conn.isDotted
                  ? '2.5 3.5'
                  : conn.isDashed
                    ? '5 3.5'
                    : undefined;
                const opacity = hasSpotlight && !isLit ? 0.2 : isLit ? 1 : 0.78;
                const showPill =
                  isLit || (conn.isPrimaryTrunk && conn.fromRowIndex === conn.toRowIndex);

                return (
                  <g
                    key={edge.id}
                    data-matrix-edge={edge.id}
                    opacity={opacity}
                    className="pointer-events-auto cursor-pointer"
                    onMouseEnter={() => setHoveredEdgeId(edge.id)}
                    onMouseLeave={() => setHoveredEdgeId(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectLink(conn.primaryBus.id);
                    }}
                  >
                    {/* Wide invisible hit target for easy clicking */}
                    <path
                      d={edge.svgPath}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={14}
                    />
                    <path
                      d={edge.svgPath}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={strokeW}
                      strokeDasharray={isLit ? undefined : dashAttr}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {isLit && livePacketsActive && (
                      <path
                        d={edge.svgPath}
                        fill="none"
                        stroke={isDark ? '#F8FAFC' : '#FFFFFF'}
                        strokeWidth={1.5}
                        strokeLinecap="round"
                        className="matrix-trace-flow"
                        opacity={0.9}
                      />
                    )}
                    {/* Directional Arrowhead */}
                    <g
                      transform={`translate(${edge.arrowTip.x.toFixed(1)}, ${edge.arrowTip.y.toFixed(
                        1,
                      )}) rotate(${edge.arrowAngleDeg.toFixed(1)})`}
                    >
                      <polygon
                        points="-7,-3.6 0,0 -7,3.6"
                        fill={strokeColor}
                      />
                    </g>

                    {/* Clean Corridor Protocol Pill */}
                    {showPill && (
                      <g
                        transform={`translate(${edge.labelRect.x.toFixed(
                          1,
                        )}, ${edge.labelRect.y.toFixed(1)})`}
                      >
                        <rect
                          width={edge.labelRect.width}
                          height={edge.labelRect.height}
                          rx={5}
                          fill={isDark ? '#0F172A' : '#FFFFFF'}
                          stroke={strokeColor}
                          strokeWidth={isLit ? 1.5 : 1}
                        />
                        <text
                          x={edge.labelRect.width * 0.5}
                          y={13}
                          textAnchor="middle"
                          fontSize={9.5}
                          fontWeight={700}
                          fontFamily="JetBrains Mono, monospace"
                          fill={isDark ? '#F1F5F9' : '#0F172A'}
                        >
                          {conn.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Bottom-Left Bus Hover Micro-Card */}
          {hoveredEdge && !isDragging && (
            <div
              data-pipeline-ui="edge-hover-card"
              className="pointer-events-none absolute bottom-3.5 z-30 max-w-[340px] rounded-xl border border-slate-200/90 bg-white/95 px-3 py-2 shadow-lg backdrop-blur-md dark:border-slate-700/85 dark:bg-slate-900/95"
              style={{ left: `${effectiveLeftPanelWidth + 14}px` }}
            >
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-slate-900 dark:text-slate-100">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: resolveWireStyleFamily(
                      hoveredEdge.connection.primaryBus,
                      theme,
                    ).color,
                  }}
                />
                <span className="break-words">
                  {hoveredEdge.connection.primaryBus.interconnectType ??
                    hoveredEdge.connection.primaryBus.label}
                </span>
              </div>
              <div className="mt-0.5 break-words font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {entityById.get(hoveredEdge.connection.primaryBus.fromEntityId)
                  ?.shortLabel ??
                  hoveredEdge.connection.primaryBus.fromEntityId}{' '}
                →{' '}
                {entityById.get(hoveredEdge.connection.primaryBus.toEntityId)
                  ?.shortLabel ?? hoveredEdge.connection.primaryBus.toEntityId}
              </div>
            </div>
          )}

          {!activeFlow && (
            <TrafficControlDock
              workloadId={trafficWorkloadId}
              tick={trafficTick}
              isPlaying={trafficPlaying}
              theme={theme}
              leftPanelWidth={effectiveLeftPanelWidth}
              onSelectWorkload={handleSelectWorkload}
              onTogglePlay={() => setTrafficPlaying((p) => !p)}
              onStepNext={handleStepTraffic}
              onOpenLab={() => setLodView('lab')}
            />
          )}

          {/* Bottom-Right Floating Zoom + LOD Badge + Single Reset View Pill */}
          <div
            data-pipeline-ui="camera-controls"
            data-pipeline-no-pan="true"
            className="pointer-events-auto absolute right-3.5 bottom-3.5 z-30 flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-md dark:border-slate-700/85 dark:bg-slate-900/95"
          >
            <span
              data-pipeline-lod-badge="true"
              className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {zoomTierLabel}
            </span>
            <button
              type="button"
              title="Zoom out"
              aria-label="Zoom out"
              onClick={() => handleZoomBy(0.84)}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Minus size={13} />
            </button>

            <span
              data-pipeline-ui="zoom-readout"
              className="min-w-[40px] text-center font-mono text-[10.5px] font-semibold tabular-nums text-slate-700 dark:text-slate-200"
            >
              {zoomPercent}%
            </span>

            <button
              type="button"
              title="Zoom in"
              aria-label="Zoom in"
              onClick={() => handleZoomBy(1.19)}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Plus size={13} />
            </button>

            <button
              type="button"
              title="Fit matrix to view (0)"
              onClick={handleFitView}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-xl px-2 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Maximize2 size={11.5} className="shrink-0" />
              <span>Fit</span>
            </button>

            <span
              aria-hidden="true"
              className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700"
            />

            <button
              type="button"
              data-reset-view-button="true"
              data-iso-ui="reset-view"
              title="Reset View (R)"
              onClick={handleResetViewClick}
              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RotateCcw size={12} className="shrink-0" />
              <span>Reset View</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
