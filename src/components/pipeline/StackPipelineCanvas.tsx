import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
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
  X,
} from 'lucide-react';
import {
  computeStackPipelineLayout,
  type PipelineEdgeLayout,
  type PipelineLayoutBounds,
  type PipelineRect,
  type PipelineStageLayout,
} from '../../layout/stackPipelineLayout';
import {
  deriveNandArraySpecPill,
  getTierDisplayMetrics,
  type DetectedNandArray,
} from '../../lib/nandHierarchy';
import {
  buildStackPipelineGraph,
  type PipelineConnection,
  type PipelineStage,
} from '../../lib/pipelineModel';
import type { SpecCatalog } from '../../lib/specTrace';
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
import { NandHierarchy3DCutawayCard } from '../nand';
import { SpecRichText } from '../shell/SpecRichText';
import { usePopover } from '../shell/usePopover';
import { PipelineEdgeLayer } from './PipelineEdgeLayer';
import { PipelineStageColumn } from './PipelineStageColumn';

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
  onToggleStage: (stageId: string) => void;
  onExpandAllStages: (stageIds: string[]) => void;
  onCollapseAllStages: () => void;
  onSelectEntity: (entityId: string) => void;
  onSelectLink: (busId: string) => void;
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

const MIN_SCALE = 0.24;
const MAX_SCALE = 2.0;
const NAND_SIM_MIN_READABLE_SCALE = 0.86;
const MOBILE_BREAKPOINT_PX = 768;

const LEGEND_BADGE_CODES: Array<{ code: EntityTypeBadgeCode; label: string }> = [
  { code: 'HW', label: 'Hardware' },
  { code: 'MEM', label: 'Memory / Media' },
  { code: 'SW', label: 'Software / OS' },
  { code: 'VIRT', label: 'Virtual' },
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
      className="pointer-events-auto w-[224px] rounded-2xl border border-slate-200/90 bg-white/95 p-3 shadow-lg backdrop-blur-md dark:border-slate-700/85 dark:bg-slate-900/95"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          Wire &amp; Block Legend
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
          Block Types
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
          {LEGEND_BADGE_CODES.map(({ code, label }) => {
            const st = ENTITY_TYPE_BADGE_STYLES[code];
            return (
              <div key={code} className="flex items-center gap-1">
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
                <span className="text-[10px]">{label}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-2.5 border-t border-slate-200/80 pt-2 dark:border-slate-800">
        <div className="mb-1 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Live Preview
        </div>
        <div className="flex items-center gap-2 text-[10px]">
          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />+ Added
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
            <span className="h-2 w-2 rounded-full bg-amber-500" />− Bypassed
          </span>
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
      className={`overflow-hidden rounded-2xl border shadow-sm transition-colors ${
        isDark
          ? 'border-emerald-500/40 bg-slate-900/95'
          : 'border-emerald-500/35 bg-white/95'
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-emerald-50/60 px-2.5 py-1.5 dark:border-slate-800 dark:bg-emerald-950/35">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 dark:bg-emerald-400"
          />
          <span className="truncate font-display text-[11.5px] font-bold text-slate-900 dark:text-slate-100">
            3D NAND Flash Array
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
        <div className="space-y-1.5 p-2.5">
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
                  <span className="truncate font-mono text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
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
          className="rounded-none rounded-b-2xl border-0 shadow-none"
        />
      )}
    </div>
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
  const mobileScrollRef = useRef<HTMLDivElement | null>(null);
  const signalsMenu = usePopover<HTMLDivElement>();
  const [localShowSpecGovernance, setLocalShowSpecGovernance] = useState(false);
  const [nandBayFolded, setNandBayFolded] = useState(false);
  // Lift the desktop NAND bay above neighbouring stages while its Cell & GC Simulator is open
  const [nandSimOpen, setNandSimOpen] = useState(false);
  const [sidebandCollapsed, setSidebandCollapsed] = useState(true);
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
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 760,
  }));
  const [viewportMeasured, setViewportMeasured] = useState(false);

  const isMobile = viewport.width < MOBILE_BREAKPOINT_PX;
  const effectiveLeftPanelWidth = isMobile ? 0 : Math.max(0, leftPanelWidth);

  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [hoveredStageId, setHoveredStageId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [camera, setCamera] = useState<CameraState>({ x: 24, y: 64, scale: 0.9 });
  const cameraRef = useRef<CameraState>(camera);
  cameraRef.current = camera;

  const animFrameRef = useRef<number | null>(null);
  const userHasAdjustedCameraRef = useRef<boolean>(false);
  const lastFitTriggerRef = useRef<string>('');
  const lastFitNonceRef = useRef<number>(fitAllNonce);
  const lastCameraFocusNonceRef = useRef<number>(cameraFocusNonce);
  const prevExpandedStageIdsRef = useRef<string[]>(expandedStageIds);
  const focusedExpandedStageIdRef = useRef<string | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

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

  // Measure container viewport cleanly via ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setViewportMeasured(true);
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

  // Compute live stack hover preview delta (+ Add / - Bypass rings)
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

  // Normalize activePlanes (accepts Set<PlaneId> or PlaneId[])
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

  // Build domain-agnostic 2D pipeline graph
  const graph = useMemo(
    () =>
      buildStackPipelineGraph({
        dataset,
        stackProfile,
        stackDisplayMode,
        expandedStageIds,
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

  // Compute deterministic orthographic layout for desktop horizontal mode
  const layout = useMemo(
    () =>
      computeStackPipelineLayout(graph, {
        orientation: isMobile ? 'vertical' : 'horizontal',
        collapsedStageWidth: 224,
        expandedStageWidth: 280,
        expandedGridStageWidth: 468,
        stageGapX: 56,
        compactWidth: Math.max(224, Math.min(360, Math.floor(viewport.width - 32))),
        nandBayFolded,
        sidebandCollapsed,
      }),
    [graph, isMobile, viewport.width, nandBayFolded, sidebandCollapsed],
  );

  // Auto-unfold Sideband rail cleanly whenever an expanded stage, active flow step, or selected entity lives in sideband
  useEffect(() => {
    if (graph.sidebandStages.length === 0) return;
    const sbIds = new Set(graph.sidebandStages.map((s) => s.id));
    const sbNodeIds = new Set(
      graph.sidebandStages.flatMap((s) => [
        s.id,
        s.entity.id,
        ...s.allActiveNodes.map((n) => n.id),
      ]),
    );
    const touchedByExpand = expandedStageIds.some((id) => sbIds.has(id));
    const touchedBySelection = Boolean(selectedEntityId && sbNodeIds.has(selectedEntityId));
    const touchedByFlow = Boolean(
      activeStep &&
        ((activeStep.focusEntityId && sbNodeIds.has(activeStep.focusEntityId)) ||
          activeStep.activeEntityIds.some((id) => sbNodeIds.has(id))),
    );
    if (touchedByExpand || touchedBySelection || touchedByFlow || effectiveShowSpecGovernance) {
      setSidebandCollapsed(false);
    }
  }, [
    graph.sidebandStages,
    expandedStageIds,
    selectedEntityId,
    activeStep,
    effectiveShowSpecGovernance,
  ]);

  // Build entity lookup & owning stage map for spotlighting and tooltips
  const { entityById, stageIdByEntityId } = useMemo(() => {
    const entMap = new Map(dataset.entities.map((e) => [e.id, e]));
    const stgMap = new Map<string, string>();
    const allStages = [...graph.mainStages, ...graph.sidebandStages];

    for (const stage of allStages) {
      stgMap.set(stage.id, stage.id);
      stgMap.set(stage.entity.id, stage.id);
      for (const node of stage.allActiveNodes) {
        stgMap.set(node.id, stage.id);
      }
    }

    if (graph.nandArray) {
      for (const mediaId of graph.nandArray.mediaEntityIds) {
        stgMap.set(mediaId, graph.nandArray.hostChassisRootId);
      }
    }

    // Walk ancestors for any entity not directly in allActiveNodes
    for (const ent of dataset.entities) {
      if (stgMap.has(ent.id)) continue;
      let cur = ent.parentId;
      const visited = new Set<string>([ent.id]);
      while (cur && !visited.has(cur)) {
        visited.add(cur);
        if (stgMap.has(cur)) {
          stgMap.set(ent.id, stgMap.get(cur)!);
          break;
        }
        cur = entMap.get(cur)?.parentId ?? null;
      }
    }

    return { entityById: entMap, stageIdByEntityId: stgMap };
  }, [dataset.entities, graph.mainStages, graph.sidebandStages, graph.nandArray]);

  // Compute In -> Out spotlight sets for hovered/selected block, bus, or active flow step
  const { hasSpotlight, spotlightEdgeIds, spotlightEntityIds, spotlightStageIds } =
    useMemo(() => {
      const edgeIds = new Set<string>();
      const entityIds = new Set<string>();
      const stageIds = new Set<string>();

      const addEdgeAndEndpoints = (edge: PipelineEdgeLayout) => {
        edgeIds.add(edge.id);
        stageIds.add(edge.fromStageId);
        stageIds.add(edge.toStageId);
        if (edge.fromNodeId) entityIds.add(edge.fromNodeId);
        if (edge.toNodeId) entityIds.add(edge.toNodeId);
      };

      // Priority 1: Hovered bus/edge
      if (hoveredEdgeId) {
        const edge = layout.edges.find((e) => e.id === hoveredEdgeId);
        if (edge) {
          addEdgeAndEndpoints(edge);
          return {
            hasSpotlight: true,
            spotlightEdgeIds: edgeIds,
            spotlightEntityIds: entityIds,
            spotlightStageIds: stageIds,
          };
        }
      }

      // Priority 2: Hovered node or hovered stage
      const focusNodeOrStage = hoveredEntityId ?? hoveredStageId;
      if (focusNodeOrStage) {
        const focusStageId =
          stageIdByEntityId.get(focusNodeOrStage) ??
          (layout.stagesById[focusNodeOrStage] ? focusNodeOrStage : null);
        entityIds.add(focusNodeOrStage);
        if (focusStageId) stageIds.add(focusStageId);

        const isStageItself = Boolean(layout.stagesById[focusNodeOrStage]);
        const directMatches: PipelineEdgeLayout[] = [];
        const stageMatches: PipelineEdgeLayout[] = [];

        for (const edge of layout.edges) {
          const touchesExactEntity =
            edge.fromNodeId === focusNodeOrStage ||
            edge.toNodeId === focusNodeOrStage ||
            edge.connection.buses.some(
              (b) =>
                b.fromEntityId === focusNodeOrStage ||
                b.toEntityId === focusNodeOrStage,
            );
          if (touchesExactEntity) {
            directMatches.push(edge);
          } else if (
            focusStageId &&
            (edge.fromStageId === focusStageId || edge.toStageId === focusStageId)
          ) {
            stageMatches.push(edge);
          }
        }

        const chosen =
          isStageItself || directMatches.length === 0
            ? [...directMatches, ...stageMatches]
            : directMatches;
        for (const edge of chosen) {
          addEdgeAndEndpoints(edge);
        }

        return {
          hasSpotlight: true,
          spotlightEdgeIds: edgeIds,
          spotlightEntityIds: entityIds,
          spotlightStageIds: stageIds,
        };
      }

      // Priority 3: Selected bus wire
      if (selectedLinkId) {
        let matched = false;
        for (const edge of layout.edges) {
          if (
            edge.connection.primaryBus.id === selectedLinkId ||
            edge.connection.buses.some((b) => b.id === selectedLinkId)
          ) {
            addEdgeAndEndpoints(edge);
            matched = true;
          }
        }
        if (matched) {
          return {
            hasSpotlight: true,
            spotlightEdgeIds: edgeIds,
            spotlightEntityIds: entityIds,
            spotlightStageIds: stageIds,
          };
        }
      }

      // Priority 4: Selected entity block or stage
      if (selectedEntityId) {
        const focusStageId =
          stageIdByEntityId.get(selectedEntityId) ??
          (layout.stagesById[selectedEntityId] ? selectedEntityId : null);
        if (focusStageId) {
          entityIds.add(selectedEntityId);
          stageIds.add(focusStageId);

          const isStageItself = Boolean(layout.stagesById[selectedEntityId]);
          const directMatches: PipelineEdgeLayout[] = [];
          const stageMatches: PipelineEdgeLayout[] = [];

          for (const edge of layout.edges) {
            const touchesExact =
              edge.fromNodeId === selectedEntityId ||
              edge.toNodeId === selectedEntityId ||
              edge.connection.buses.some(
                (b) =>
                  b.fromEntityId === selectedEntityId ||
                  b.toEntityId === selectedEntityId,
              );
            if (touchesExact) {
              directMatches.push(edge);
            } else if (
              edge.fromStageId === focusStageId ||
              edge.toStageId === focusStageId
            ) {
              stageMatches.push(edge);
            }
          }

          const chosen =
            isStageItself || directMatches.length === 0
              ? [...directMatches, ...stageMatches]
              : directMatches;
          for (const edge of chosen) {
            addEdgeAndEndpoints(edge);
          }

          return {
            hasSpotlight: true,
            spotlightEdgeIds: edgeIds,
            spotlightEntityIds: entityIds,
            spotlightStageIds: stageIds,
          };
        }
      }

      // Priority 5: Active Flow Step
      if (activeStep) {
        let hasFlowHighlight = false;
        if (activeStep.focusEntityId) {
          entityIds.add(activeStep.focusEntityId);
          const sid = stageIdByEntityId.get(activeStep.focusEntityId);
          if (sid) stageIds.add(sid);
          hasFlowHighlight = true;
        }
        for (const eid of activeStep.activeEntityIds) {
          entityIds.add(eid);
          const sid = stageIdByEntityId.get(eid);
          if (sid) stageIds.add(sid);
          hasFlowHighlight = true;
        }
        for (const edge of layout.edges) {
          if (edge.connection.isFlowActive) {
            addEdgeAndEndpoints(edge);
            hasFlowHighlight = true;
          }
        }
        if (hasFlowHighlight) {
          return {
            hasSpotlight: true,
            spotlightEdgeIds: edgeIds,
            spotlightEntityIds: entityIds,
            spotlightStageIds: stageIds,
          };
        }
      }

      return {
        hasSpotlight: false,
        spotlightEdgeIds: edgeIds,
        spotlightEntityIds: entityIds,
        spotlightStageIds: stageIds,
      };
    }, [
      hoveredEdgeId,
      hoveredEntityId,
      hoveredStageId,
      selectedLinkId,
      selectedEntityId,
      activeStep,
      layout.edges,
      layout.stagesById,
      stageIdByEntityId,
    ]);

  // Camera animation helpers (desktop pan/zoom)
  const cancelAnimation = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  useEffect(() => () => cancelAnimation(), [cancelAnimation]);

  const animateCameraTo = useCallback(
    (target: CameraState, durationMs = 240) => {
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
      const startTime = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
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
      const safeLeft = effectiveLeftPanelWidth + (showLegend ? 240 : 14);
      const safeRight = 14;
      const safeTop = 50;
      const safeBottom = 50;
      const availW = Math.max(220, viewport.width - safeLeft - safeRight);
      const availH = Math.max(180, viewport.height - safeTop - safeBottom);

      const rawScale = Math.min(
        availW / Math.max(1, bounds.width),
        availH / Math.max(1, bounds.height),
      );
      const scale = Math.max(MIN_SCALE, Math.min(1.06, rawScale));
      const cx = bounds.minX + bounds.width * 0.5;
      const cy = bounds.minY + bounds.height * 0.5;

      return {
        x: safeLeft + availW * 0.5 - cx * scale,
        y: safeTop + availH * 0.5 - cy * scale,
        scale,
      };
    },
    [effectiveLeftPanelWidth, showLegend, viewport.width, viewport.height],
  );

  // Smooth focus camera for an expanded stage (keeps readable ~78–98% zoom instead of zooming out to 24%)
  const computeStageFocusCamera = useCallback(
    (stageLayout: PipelineStageLayout): CameraState => {
      const safeLeft = effectiveLeftPanelWidth + (showLegend ? 240 : 18);
      const safeRight = 18;
      const safeTop = 54;
      const safeBottom = 56;
      const availW = Math.max(220, viewport.width - safeLeft - safeRight);
      const availH = Math.max(180, viewport.height - safeTop - safeBottom);

      const currentScale = cameraRef.current.scale;
      const maxHorizScale = (availW * 0.92) / Math.max(1, stageLayout.rect.width);
      const desiredScale = Math.min(
        Math.max(currentScale, 0.84),
        Math.max(0.75, maxHorizScale),
      );
      const targetScale = Math.max(0.75, Math.min(0.98, desiredScale));

      const stageCx = stageLayout.rect.x + stageLayout.rect.width * 0.5;
      const scaledStageH = stageLayout.rect.height * targetScale;

      const targetX = safeLeft + availW * 0.5 - stageCx * targetScale;
      let targetY: number;

      if (scaledStageH <= availH) {
        targetY =
          safeTop + (availH - scaledStageH) * 0.5 - stageLayout.rect.y * targetScale;
      } else {
        const selectedNode =
          selectedEntityId &&
          layout.nodesById[selectedEntityId]?.stageId === stageLayout.id
            ? layout.nodesById[selectedEntityId]
            : null;
        if (selectedNode) {
          const desiredY =
            safeTop + availH * 0.45 - selectedNode.center.y * targetScale;
          const maxY = safeTop + 14 - stageLayout.rect.y * targetScale;
          const minY =
            safeTop +
            availH -
            (stageLayout.rect.y + stageLayout.rect.height) * targetScale;
          targetY = Math.max(minY, Math.min(maxY, desiredY));
        } else {
          targetY = safeTop + 14 - stageLayout.rect.y * targetScale;
        }
      }

      return { x: targetX, y: targetY, scale: targetScale };
    },
    [
      effectiveLeftPanelWidth,
      showLegend,
      viewport.width,
      viewport.height,
      selectedEntityId,
      layout.nodesById,
    ],
  );

  const stackProfileKey = useMemo(() => {
    if (!stackProfile) return `none::${stackDisplayMode}`;
    const pairs = Object.entries(stackProfile.selection)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('&');
    return `${stackDisplayMode}::${pairs}`;
  }, [stackProfile, stackDisplayMode]);

  // Reset manual camera flag when stack profile changes
  const lastStackKeyRef = useRef<string>(stackProfileKey);
  useEffect(() => {
    if (lastStackKeyRef.current !== stackProfileKey) {
      lastStackKeyRef.current = stackProfileKey;
      userHasAdjustedCameraRef.current = false;
      focusedExpandedStageIdRef.current = null;
    }
  }, [stackProfileKey]);

  // Smart camera framing:
  // - Full-pipeline fit on initial mount, stackProfile change, fitAllNonce bump, or when collapsing back to 0 expanded stages
  // - Smooth readable stage-focus pan/zoom (~84%) when expanding a stage (NEVER zooming out the whole canvas to 24%!)
  useEffect(() => {
    if (isMobile || !viewportMeasured) return;

    const nonceBumped = fitAllNonce !== lastFitNonceRef.current;
    if (nonceBumped) {
      lastFitNonceRef.current = fitAllNonce;
      userHasAdjustedCameraRef.current = false;
      focusedExpandedStageIdRef.current = null;
      prevExpandedStageIdsRef.current = expandedStageIds;
      lastFitTriggerRef.current = `${stackProfileKey}::${Math.round(viewport.width)}x${Math.round(
        viewport.height,
      )}::${Math.round(effectiveLeftPanelWidth)}`;
      animateCameraTo(computeFitCamera(layout.bounds), 220);
      return;
    }

    const prevExpanded = prevExpandedStageIdsRef.current;
    const prevSet = new Set(prevExpanded);
    const addedIds = expandedStageIds.filter((id) => !prevSet.has(id));
    const expandedChanged =
      prevExpanded.length !== expandedStageIds.length || addedIds.length > 0;
    prevExpandedStageIdsRef.current = expandedStageIds;

    if (addedIds.length > 0) {
      const targetStageId = addedIds[0];
      const stageLayout = layout.stagesById[targetStageId];
      if (stageLayout) {
        focusedExpandedStageIdRef.current = targetStageId;
        userHasAdjustedCameraRef.current = false;
        animateCameraTo(computeStageFocusCamera(stageLayout), 240);
        return;
      }
    }

    if (expandedChanged && prevExpanded.length > 0 && expandedStageIds.length === 0) {
      focusedExpandedStageIdRef.current = null;
      userHasAdjustedCameraRef.current = false;
      animateCameraTo(computeFitCamera(layout.bounds), 240);
      return;
    }

    if (expandedChanged && expandedStageIds.length > 0) {
      const remainingId = expandedStageIds[expandedStageIds.length - 1];
      const stageLayout = layout.stagesById[remainingId];
      if (stageLayout) {
        focusedExpandedStageIdRef.current = remainingId;
        userHasAdjustedCameraRef.current = false;
        animateCameraTo(computeStageFocusCamera(stageLayout), 220);
        return;
      }
    }

    const baseTriggerKey = `${stackProfileKey}::${Math.round(viewport.width)}x${Math.round(
      viewport.height,
    )}::${Math.round(effectiveLeftPanelWidth)}`;

    if (userHasAdjustedCameraRef.current) {
      return;
    }

    const isFirstFit = lastFitTriggerRef.current === '';
    if (lastFitTriggerRef.current === baseTriggerKey) {
      return;
    }
    lastFitTriggerRef.current = baseTriggerKey;

    if (expandedStageIds.length > 0) {
      const focusId = focusedExpandedStageIdRef.current ?? expandedStageIds[0];
      const stageLayout = layout.stagesById[focusId];
      if (stageLayout) {
        animateCameraTo(computeStageFocusCamera(stageLayout), isFirstFit ? 0 : 200);
        return;
      }
    }

    const target = computeFitCamera(layout.bounds);
    animateCameraTo(target, isFirstFit ? 0 : 220);
  }, [
    isMobile,
    viewportMeasured,
    stackProfileKey,
    viewport.width,
    viewport.height,
    effectiveLeftPanelWidth,
    expandedStageIds,
    fitAllNonce,
    layout.bounds,
    layout.stagesById,
    computeFitCamera,
    computeStageFocusCamera,
    animateCameraTo,
  ]);

  // Smooth focus camera for an arbitrary world rect (used for cameraFocusRegionId & NAND bay)
  const computeRectFocusCamera = useCallback(
    (rect: PipelineRect): CameraState => {
      const safeLeft = effectiveLeftPanelWidth + (showLegend ? 240 : 18);
      const safeRight = 18;
      const safeTop = 58;
      const safeBottom = 56;
      const availW = Math.max(220, viewport.width - safeLeft - safeRight);
      const availH = Math.max(180, viewport.height - safeTop - safeBottom);

      const fitScale = Math.min(
        (availW * 0.88) / Math.max(1, rect.width),
        (availH * 0.88) / Math.max(1, rect.height),
      );
      const targetScale = Math.max(0.72, Math.min(1.05, fitScale));
      const cx = rect.x + rect.width * 0.5;
      const cy = rect.y + rect.height * 0.5;
      return {
        x: safeLeft + availW * 0.5 - cx * targetScale,
        y: safeTop + availH * 0.5 - cy * targetScale,
        scale: targetScale,
      };
    },
    [effectiveLeftPanelWidth, showLegend, viewport.width, viewport.height],
  );

  // Focus camera cleanly when cameraFocusNonce bumps (e.g. jump-to-region or search focus)
  useEffect(() => {
    if (isMobile || !viewportMeasured) return;
    if (cameraFocusNonce === lastCameraFocusNonceRef.current) return;
    lastCameraFocusNonceRef.current = cameraFocusNonce;

    if (!cameraFocusRegionId) {
      userHasAdjustedCameraRef.current = false;
      animateCameraTo(computeFitCamera(layout.bounds), 240);
      return;
    }

    if (
      layout.nandBay &&
      (cameraFocusRegionId === layout.nandBay.nand.mediaRootId ||
        layout.nandBay.nand.mediaEntityIds.has(cameraFocusRegionId))
    ) {
      userHasAdjustedCameraRef.current = true;
      animateCameraTo(computeRectFocusCamera(layout.nandBay.rect), 240);
      return;
    }

    const stageId =
      layout.stagesById[cameraFocusRegionId]?.id ??
      stageIdByEntityId.get(cameraFocusRegionId) ??
      null;
    const stageLayout = stageId ? layout.stagesById[stageId] : undefined;
    if (stageLayout) {
      userHasAdjustedCameraRef.current = true;
      animateCameraTo(computeStageFocusCamera(stageLayout), 240);
    }
  }, [
    isMobile,
    viewportMeasured,
    cameraFocusNonce,
    cameraFocusRegionId,
    layout.bounds,
    layout.nandBay,
    layout.stagesById,
    stageIdByEntityId,
    computeFitCamera,
    computeRectFocusCamera,
    computeStageFocusCamera,
    animateCameraTo,
  ]);

  // Wheel zoom around cursor (desktop)
  useEffect(() => {
    if (isMobile) return;
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      // Allow scrolling inside floating popovers like Wire Legend; over the open NAND simulator
      // panel, plain wheel stays scroll while ctrl/meta+wheel (and trackpad pinch) zooms the canvas.
      const targetEl = e.target as HTMLElement | null;
      const noPanEl = targetEl?.closest('[data-pipeline-no-pan="true"]');
      const zoomOverSimPanel =
        Boolean(targetEl?.closest('[data-nand-sim-panel="true"]')) &&
        (e.ctrlKey || e.metaKey);
      if (noPanEl && !zoomOverSimPanel) {
        return;
      }
      e.preventDefault();
      cancelAnimation();
      userHasAdjustedCameraRef.current = true;

      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const clampedDelta = Math.max(-180, Math.min(180, e.deltaY));
      const factor = Math.exp(-clampedDelta * 0.0016);

      setCamera((prev) => {
        const nextScale = Math.max(
          MIN_SCALE,
          Math.min(MAX_SCALE, prev.scale * factor),
        );
        const worldX = (mx - prev.x) / prev.scale;
        const worldY = (my - prev.y) / prev.scale;
        return {
          x: mx - worldX * nextScale,
          y: my - worldY * nextScale,
          scale: nextScale,
        };
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [isMobile, cancelAnimation]);

  // Reframe/zoom the camera when the NAND Cell & GC simulator opens so the panel is readable
  // (>= ~86% zoom) and framed inside the visible viewport.
  useEffect(() => {
    if (isMobile || !nandSimOpen || nandBayFolded) return;
    const raf = requestAnimationFrame(() => {
      const el = containerRef.current;
      const simEl = el?.querySelector<HTMLElement>(
        '[data-pipeline-nand-bay="true"] [data-nand-sim="root"]',
      );
      if (!el) return;

      const cam = cameraRef.current;
      let world: PipelineRect | null = null;
      if (simEl && cam.scale > 0) {
        const box = el.getBoundingClientRect();
        const r = simEl.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          world = {
            x: (r.left - box.left - cam.x) / cam.scale,
            y: (r.top - box.top - cam.y) / cam.scale,
            width: r.width / cam.scale,
            height: r.height / cam.scale,
          };
        }
      }
      if (!world && layout.nandBay) {
        world = layout.nandBay.rect;
      }
      if (!world) return;

      const safeLeft = effectiveLeftPanelWidth + (showLegend ? 240 : 18);
      const safeRight = 18;
      const safeTop = 58;
      const safeBottom = 56;
      const availW = Math.max(220, viewport.width - safeLeft - safeRight);
      const availH = Math.max(180, viewport.height - safeTop - safeBottom);

      const fitScale = Math.min(
        (availW * 0.94) / Math.max(1, world.width),
        (availH * 0.94) / Math.max(1, world.height),
      );
      const targetScale = Math.max(
        NAND_SIM_MIN_READABLE_SCALE,
        Math.min(1.0, fitScale),
      );
      const scaledH = world.height * targetScale;
      const x =
        safeLeft + availW * 0.5 - (world.x + world.width * 0.5) * targetScale;
      const y =
        scaledH <= availH
          ? safeTop + (availH - scaledH) * 0.5 - world.y * targetScale
          : safeTop + 8 - world.y * targetScale;

      userHasAdjustedCameraRef.current = true;
      animateCameraTo({ x, y, scale: targetScale }, 260);
    });
    return () => cancelAnimationFrame(raf);
    // Reframe only on open/unfold transitions so later manual pan/zoom is respected
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobile, nandSimOpen, nandBayFolded]);

  // Pointer drag pan handlers (desktop)
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (isMobile || e.button !== 0) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('[data-pipeline-no-pan="true"]')) {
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
    [isMobile, cancelAnimation],
  );

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
      userHasAdjustedCameraRef.current = true;
      setIsDragging(true);
      if (!drag.captured && containerRef.current) {
        try {
          containerRef.current.setPointerCapture(e.pointerId);
          drag.captured = true;
        } catch {
          // Ignore if pointer capture is unavailable
        }
      }
    }

    if (drag.moved) {
      setCamera((prev) => ({
        ...prev,
        x: drag.camX + dx,
        y: drag.camY + dy,
      }));
    }
  }, []);

  const endPointerDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    if (drag.captured && containerRef.current) {
      try {
        containerRef.current.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    if (drag.moved) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 40);
    }
    dragRef.current.active = false;
    dragRef.current.captured = false;
    setIsDragging(false);
  }, []);

  const handleClickCapture = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, []);

  const handleZoomBy = useCallback(
    (factor: number) => {
      cancelAnimation();
      userHasAdjustedCameraRef.current = true;
      const safeLeft = effectiveLeftPanelWidth;
      const cx = safeLeft + (viewport.width - safeLeft) * 0.5;
      const cy = viewport.height * 0.5;
      const prev = cameraRef.current;
      const nextScale = Math.max(
        MIN_SCALE,
        Math.min(MAX_SCALE, prev.scale * factor),
      );
      const worldX = (cx - prev.x) / prev.scale;
      const worldY = (cy - prev.y) / prev.scale;
      animateCameraTo(
        {
          x: cx - worldX * nextScale,
          y: cy - worldY * nextScale,
          scale: nextScale,
        },
        160,
      );
    },
    [
      cancelAnimation,
      effectiveLeftPanelWidth,
      viewport.width,
      viewport.height,
      animateCameraTo,
    ],
  );

  const handleFitView = useCallback(() => {
    userHasAdjustedCameraRef.current = false;
    animateCameraTo(computeFitCamera(layout.bounds), 220);
  }, [animateCameraTo, computeFitCamera, layout.bounds]);

  const handleResetViewClick = useCallback(() => {
    userHasAdjustedCameraRef.current = false;
    focusedExpandedStageIdRef.current = null;
    setSidebandCollapsed(true);
    setNandBayFolded(false);
    signalsMenu.close();
    if (isMobile && mobileScrollRef.current) {
      mobileScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (expandedStageIds.length === 0) {
      animateCameraTo(computeFitCamera(layout.bounds), 220);
    }
    onResetView();
  }, [
    isMobile,
    expandedStageIds.length,
    animateCameraTo,
    computeFitCamera,
    layout.bounds,
    onResetView,
    signalsMenu,
  ]);

  // Expand all / Fold all helper state
  const allStages: PipelineStage[] = useMemo(
    () => [...graph.mainStages, ...graph.sidebandStages],
    [graph.mainStages, graph.sidebandStages],
  );
  const expandableStageIds = useMemo(
    () =>
      allStages
        .filter((s) => s.hiddenActiveNodeCount > 0 || s.isExpanded)
        .map((s) => s.id),
    [allStages],
  );
  const anyExpanded =
    expandedStageIds.length > 0 ||
    (graph.sidebandStages.length > 0 && !sidebandCollapsed);
  const signalsHasCustomState =
    !dataChannelActive ||
    !controlChannelActive ||
    !oobSecChannelActive ||
    effectiveShowSpecGovernance ||
    showLegend;

  // Divider horizontal span for sideband rail (spans main stages + embedded NAND cutaway + sideband stages)
  const dividerSpanX = useMemo(() => {
    const rects: PipelineRect[] = [
      ...layout.mainStages.map((s) => s.rect),
      ...layout.sidebandStages.map((s) => s.rect),
    ];
    if (layout.nandBay) {
      rects.push(layout.nandBay.rect);
    }
    if (rects.length === 0) return null;
    const minX = Math.min(...rects.map((r) => r.x));
    const maxX = Math.max(...rects.map((r) => r.x + r.width));
    return { minX, maxX };
  }, [layout.mainStages, layout.sidebandStages, layout.nandBay]);

  const hoveredEdge = useMemo(
    () =>
      hoveredEdgeId
        ? layout.edges.find((e) => e.id === hoveredEdgeId) ?? null
        : null,
    [hoveredEdgeId, layout.edges],
  );

  // Subtle architectural dot-grid surface background
  const dotGridBackground: React.CSSProperties = {
    backgroundColor: isDark ? '#0B1120' : '#F8FAFC',
    backgroundImage: isDark
      ? 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)'
      : 'radial-gradient(rgba(15, 23, 42, 0.085) 1px, transparent 1px)',
    backgroundSize: '24px 24px',
  };

  const zoomPercent = Math.round(camera.scale * 100);

  const mainStageIndexById = useMemo(
    () => new Map(graph.mainStages.map((s, idx) => [s.id, idx])),
    [graph.mainStages],
  );

  // Mobile helper: ONLY show actual connections linking fromStage <-> toStage
  // (or strictly downstream stages >= toIndex from fromStage), NEVER repeating an
  // upstream edge (e.g. Stage 2 -> Stage 1) between Stage 2 and Stage 3.
  const getMobileBetweenConnections = (
    fromStage: PipelineStage,
    toStage: PipelineStage,
    toIndex: number,
  ): PipelineConnection[] => {
    const isVisibleConn = (c: PipelineConnection): boolean => {
      if (!c.isSpecGovernance || effectiveShowSpecGovernance) return true;
      if (c.isFlowActive) return true;
      if (
        selectedLinkId &&
        (c.primaryBus.id === selectedLinkId ||
          c.buses.some((b) => b.id === selectedLinkId))
      ) {
        return true;
      }
      return false;
    };

    const forwardDirect = graph.connections.filter(
      (c) =>
        isVisibleConn(c) &&
        c.fromStageId === fromStage.id &&
        c.toStageId === toStage.id,
    );
    const reverseDirect = graph.connections.filter(
      (c) =>
        isVisibleConn(c) &&
        c.fromStageId === toStage.id &&
        c.toStageId === fromStage.id,
    );
    const direct = [...forwardDirect, ...reverseDirect];
    if (direct.length > 0) return direct.slice(0, 2);

    const downstreamSkip = graph.connections.filter((c) => {
      if (!isVisibleConn(c) || c.fromStageId !== fromStage.id) return false;
      const targetIdx = mainStageIndexById.get(c.toStageId);
      return targetIdx !== undefined && targetIdx >= toIndex;
    });
    return downstreamSkip.slice(0, 2);
  };

  const isNandBusSpotlighted = useMemo(() => {
    if (!layout.nandBay) return false;
    const busId = layout.nandBay.busId;
    if (busId && selectedLinkId === busId) return true;
    if (busId && activeStep?.activeLinkIds.includes(busId)) return true;
    const mediaIds = layout.nandBay.nand.mediaEntityIds;
    const channelId = layout.nandBay.nand.channelEntity?.id ?? null;
    const touchesNand = (id: string | null | undefined): boolean =>
      Boolean(id && (mediaIds.has(id) || id === channelId));
    if (touchesNand(hoveredEntityId) || touchesNand(selectedEntityId)) return true;
    if (
      activeStep &&
      (touchesNand(activeStep.focusEntityId) ||
        activeStep.activeEntityIds.some((id) => touchesNand(id)))
    ) {
      return true;
    }
    return false;
  }, [layout.nandBay, selectedLinkId, activeStep, hoveredEntityId, selectedEntityId]);

  // Ultra-calm Top-of-Canvas Strip: ONLY 3 controls on desktop (+ single compact Reset on mobile)
  const contextStrip = (
    <div
      data-pipeline-ui="context-strip"
      data-pipeline-no-pan="true"
      className={`pointer-events-auto inline-flex h-[34px] max-w-full flex-nowrap items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 text-[11px] shadow-sm backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/95 ${
        isMobile ? 'px-1.5 py-1' : 'px-1.5'
      }`}
    >
      {/* 1. Fold All / Expand All */}
      {(expandableStageIds.length > 0 || graph.sidebandStages.length > 0) && (
        <button
          type="button"
          data-pipeline-ui="expand-collapse-all"
          aria-label={anyExpanded ? 'Fold all' : 'Expand all'}
          onClick={() => {
            if (anyExpanded) {
              onCollapseAllStages();
              setSidebandCollapsed(true);
            } else {
              onExpandAllStages(expandableStageIds);
              setSidebandCollapsed(false);
              setNandBayFolded(false);
            }
          }}
          className={`inline-flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white ${
            isMobile ? 'px-1.5' : 'px-2'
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
      )}

      <span className="h-3.5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

      {/* 2. Signals ▾ Single Compact Popover */}
      <div ref={signalsMenu.ref} className="relative shrink-0">
        <button
          type="button"
          data-pipeline-ui="signals-menu"
          aria-haspopup="menu"
          aria-expanded={signalsMenu.open}
          onClick={signalsMenu.toggle}
          className={`inline-flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
            isMobile ? 'px-1.5' : 'px-2'
          } ${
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
            className="absolute left-0 top-full z-50 mt-1.5 w-[224px] rounded-xl border border-slate-200/95 bg-white p-1.5 shadow-2xl dark:border-slate-700 dark:bg-[#0F172A]"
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
              glyph={<span className="text-pink-600 dark:text-pink-400">┄</span>}
              label="Control"
              checked={controlChannelActive}
              disabled={!onTogglePlane}
              dataFilter="control"
              onToggle={() => onTogglePlane?.('control-admin')}
            />
            <SignalsMenuSwitchRow
              glyph={<span className="text-amber-600 dark:text-amber-400">⋯</span>}
              label="OOB / Sec"
              checked={oobSecChannelActive}
              disabled={!onTogglePlane}
              dataFilter="oob-sec"
              onToggle={handleToggleOobSec}
            />
            <SignalsMenuSwitchRow
              glyph={<span className="text-violet-600 dark:text-violet-400">◇</span>}
              label="Spec Links"
              checked={effectiveShowSpecGovernance}
              dataFilter="spec-links"
              onToggle={handleToggleSpecGovernance}
            />
            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
            <SignalsMenuSwitchRow
              glyph={<span className="text-slate-500 dark:text-slate-400">≡</span>}
              label="Wire Legend"
              checked={showLegend}
              dataFilter="wire-legend"
              onToggle={() => onSetShowLegend(!showLegend)}
            />
          </div>
        )}
      </div>

      {/* 3. Edit Setup */}
      {stackConfigurator && stackProfile && stackProfile.decidedCount > 0 && (
        <>
          <span className="h-3.5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
          <button
            type="button"
            data-pipeline-ui="edit-setup"
            aria-label="Edit Setup"
            onClick={() => onOpenStackBuilder()}
            className={`inline-flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg text-[11px] font-semibold text-sky-700 transition hover:bg-sky-50 hover:text-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-sky-300 dark:hover:bg-sky-950/60 dark:hover:text-sky-200 ${
              isMobile ? 'px-1.5' : 'px-2'
            }`}
          >
            <SlidersHorizontal size={11.5} className="shrink-0" />
            <span>{isMobile ? 'Setup' : 'Edit Setup'}</span>
          </button>
        </>
      )}

      {/* Active flow indicator only when tracing a flow (desktop) */}
      {activeFlow && !isMobile && (
        <>
          <span className="h-3.5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
          <span className="inline-flex max-w-[160px] items-center gap-1 truncate rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-700 dark:text-sky-300">
            {activeFlow.title}
          </span>
        </>
      )}

      {/* Single Reset View button on Mobile (< 768px): cleanly inside top bar with zero overlap */}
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
            className="inline-flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <RotateCcw size={11.5} className="shrink-0" />
            <span>Reset</span>
          </button>
        </>
      )}
    </div>
  );

  return (
    <div
      ref={containerRef}
      data-pipeline-canvas="true"
      data-pipeline-mode={isMobile ? 'mobile' : 'desktop'}
      className="relative h-full w-full select-none overflow-hidden"
      style={dotGridBackground}
    >
      {isMobile ? (
        /* Mobile (< 768px): Clean top-to-bottom scrollable stack with downward arrow connectors */
        <div className="relative h-full w-full overflow-hidden">
          <div
            ref={mobileScrollRef}
            className="h-full w-full overflow-y-auto overflow-x-hidden px-3 pt-2.5 pb-8"
          >
            {/* Slim top context strip */}
            <div className="mb-3 flex max-w-full flex-col gap-2">
              {contextStrip}
              {showLegend && (
                <div className="w-full">
                  <PipelineWireLegendPopover
                    theme={theme}
                    onClose={() => onSetShowLegend(false)}
                  />
                </div>
              )}
            </div>

            {graph.mainStages.length === 0 && graph.sidebandStages.length === 0 ? (
              <div className="mx-auto mt-8 max-w-sm rounded-2xl border border-slate-200/90 bg-white/95 p-5 text-center shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  No active pipeline stages match the current filters.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Adjust your setup or reset the view to restore all active stages.
                </p>
                {stackConfigurator && (
                  <button
                    type="button"
                    onClick={() => onOpenStackBuilder()}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700"
                  >
                    <SlidersHorizontal size={12} />
                    <span>Edit Setup</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Main Pipeline Stages (Vertical Stack) */}
                <div className="flex w-full min-w-0 flex-col">
                  {graph.mainStages.map((stage, idx) => {
                    const nextStage = graph.mainStages[idx + 1] ?? null;
                    const betweenConns = nextStage
                      ? getMobileBetweenConnections(stage, nextStage, idx + 1)
                      : [];

                    return (
                      <React.Fragment key={stage.id}>
                        <PipelineStageColumn
                          stage={stage}
                          mode="mobile"
                          theme={theme}
                          selectedEntityId={selectedEntityId}
                          hoveredEntityId={hoveredEntityId}
                          spotlightEntityIds={spotlightEntityIds}
                          spotlightStageIds={spotlightStageIds}
                          hasSpotlight={hasSpotlight}
                          activeSpecLensId={activeSpecLensId}
                          specCatalog={specCatalog}
                          onToggleStage={onToggleStage}
                          onSelectEntity={onSelectEntity}
                          onHoverEntity={setHoveredEntityId}
                          onHoverStage={setHoveredStageId}
                          onOpenStageInIso={onOpenStageInIso}
                        />

                        {nextStage && (
                          <div
                            data-pipeline-mobile-connector="true"
                            className="flex flex-col items-center py-2"
                          >
                            <div
                              aria-hidden="true"
                              className="h-3 w-[1.5px] bg-slate-300 dark:bg-slate-600"
                            />
                            {betweenConns.length > 0 && (
                              <div className="my-1 flex max-w-full flex-wrap items-center justify-center gap-1.5 px-2">
                                {betweenConns.map((conn) => {
                                  const wireStyle = resolveWireStyleFamily(
                                    conn.primaryBus,
                                    theme,
                                  );
                                  const isSelectedBus =
                                    selectedLinkId === conn.primaryBus.id ||
                                    conn.buses.some((b) => b.id === selectedLinkId);
                                  return (
                                    <button
                                      key={conn.id}
                                      type="button"
                                      onClick={() => onSelectLink(conn.primaryBus.id)}
                                      className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold leading-tight transition"
                                      style={{
                                        backgroundColor: isDark
                                          ? 'rgba(15, 23, 42, 0.92)'
                                          : '#FFFFFF',
                                        borderColor: isSelectedBus
                                          ? wireStyle.color
                                          : hexToRgba(wireStyle.color, 0.45),
                                        color: isDark ? '#E2E8F0' : '#0F172A',
                                      }}
                                    >
                                      <span
                                        aria-hidden="true"
                                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                                        style={{ backgroundColor: wireStyle.color }}
                                      />
                                      <span className="break-words">
                                        <SpecRichText text={conn.label} hoverOnly />
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                            <ArrowDown
                              size={15}
                              aria-hidden="true"
                              className="text-slate-400 dark:text-slate-500"
                            />
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {/* Embedded 3D NAND Flash Array Cutaway Card (Mobile vertical stack right after SSD SoC) */}
                  {graph.nandArray && (
                    <div
                      data-pipeline-nand-bay="true"
                      className="flex w-full min-w-0 flex-col"
                    >
                      <div
                        data-pipeline-mobile-nand-connector="true"
                        className="flex flex-col items-center py-2"
                      >
                        <div
                          aria-hidden="true"
                          className="h-3 w-[2px] bg-emerald-500/70 dark:bg-emerald-400/70"
                        />
                        <button
                          type="button"
                          data-pipeline-nand-bus-pill="true"
                          onClick={() => {
                            if (graph.nandArray?.busFromController?.id) {
                              onSelectLink(graph.nandArray.busFromController.id);
                            }
                          }}
                          className="my-1 inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-500/60 bg-white px-2.5 py-0.5 font-mono text-[10px] font-bold leading-tight text-emerald-800 shadow-xs transition hover:bg-emerald-50 dark:border-emerald-400/50 dark:bg-slate-900/95 dark:text-emerald-200 dark:hover:bg-emerald-950/60"
                        >
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 dark:bg-emerald-400"
                          />
                          <span>ONFI / Toggle Flash Channels</span>
                        </button>
                        <ArrowDown
                          size={15}
                          aria-hidden="true"
                          className="text-emerald-600 dark:text-emerald-400"
                        />
                      </div>

                      <FoldableNandBayCard
                        nand={graph.nandArray}
                        folded={nandBayFolded}
                        onToggleFold={() => setNandBayFolded((v) => !v)}
                        theme={theme}
                        selectedEntityId={selectedEntityId}
                        hoveredEntityId={hoveredEntityId}
                        activeEntityIds={flowActiveEntitySet}
                        focusEntityId={activeStep?.focusEntityId ?? null}
                        mutatedEntityIds={mutatedEntitySet}
                        onSelectEntity={onSelectEntity}
                        onHoverEntity={setHoveredEntityId}
                      />
                    </div>
                  )}
                </div>

                {/* Collapsible Sideband Stages below main pipeline */}
                {graph.sidebandStages.length > 0 && (
                  <div className="mt-5 border-t border-dashed border-slate-300/90 pt-3 dark:border-slate-700">
                    <button
                      type="button"
                      data-pipeline-sideband-toggle="true"
                      aria-expanded={!sidebandCollapsed}
                      onClick={() => setSidebandCollapsed((v) => !v)}
                      className="mb-3 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white/90 px-3 py-2 text-left font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-900/85 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <span>
                        Sideband · Mgmt &amp; Compliance ({graph.sidebandStages.length})
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold normal-case tracking-normal text-sky-700 dark:text-sky-300">
                        <span>{sidebandCollapsed ? 'Expand' : 'Fold'}</span>
                        {sidebandCollapsed ? (
                          <ChevronDown size={13} />
                        ) : (
                          <ChevronUp size={13} />
                        )}
                      </span>
                    </button>
                    {!sidebandCollapsed && (
                      <div className="flex w-full min-w-0 flex-col gap-3">
                        {graph.sidebandStages.map((stage) => (
                          <PipelineStageColumn
                            key={stage.id}
                            stage={stage}
                            mode="mobile"
                            theme={theme}
                            selectedEntityId={selectedEntityId}
                            hoveredEntityId={hoveredEntityId}
                            spotlightEntityIds={spotlightEntityIds}
                            spotlightStageIds={spotlightStageIds}
                            hasSpotlight={hasSpotlight}
                            activeSpecLensId={activeSpecLensId}
                            specCatalog={specCatalog}
                            onToggleStage={onToggleStage}
                            onSelectEntity={onSelectEntity}
                            onHoverEntity={setHoveredEntityId}
                            onHoverStage={setHoveredStageId}
                            onOpenStageInIso={onOpenStageInIso}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        /* Desktop (>= 768px): Flat 2D Orthographic Pan & Zoom Canvas */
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
          {/* Slim Top-of-Canvas Context Strip (shifted cleanly past docked StackBuilderPanel) */}
          <div
            className="pointer-events-none absolute top-3 right-3 z-30 flex items-start justify-start transition-[left] duration-200"
            style={{ left: `${effectiveLeftPanelWidth + 14}px` }}
          >
            {contextStrip}
          </div>

          {/* Optional Wire Legend Popover (ONLY visible when showLegend is true) */}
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

          {/* World-Transformed Orthographic Scene Layer (Edges + Stage Columns + Bus Pills) */}
          <div
            data-pipeline-world="true"
            className="absolute top-0 left-0 origin-top-left will-change-transform"
            style={{
              transform: `translate3d(${camera.x.toFixed(1)}px, ${camera.y.toFixed(
                1,
              )}px, 0) scale(${camera.scale.toFixed(4)})`,
            }}
          >
            {/* Orthogonal SVG Edges + Spotlight-Only Bus Label Pills + ONFI Flash Channel Bus */}
            <PipelineEdgeLayer
              edges={layout.edges}
              bounds={layout.bounds}
              theme={theme}
              selectedLinkId={selectedLinkId}
              hoveredEdgeId={hoveredEdgeId}
              spotlightEdgeIds={spotlightEdgeIds}
              hasSpotlight={hasSpotlight}
              activeSpecLensId={activeSpecLensId}
              specCatalog={specCatalog}
              livePacketsActive={livePacketsActive}
              showSpecGovernanceLinks={effectiveShowSpecGovernance}
              nandBay={layout.nandBay}
              isNandBusSpotlighted={isNandBusSpotlighted}
              hideStaticSidebandBadge={graph.sidebandStages.length > 0}
              sidebandDividerY={layout.sidebandDividerY}
              sidebandCenterX={layout.sidebandCenterX}
              dividerSpanX={dividerSpanX}
              onSelectLink={onSelectLink}
              onHoverEdge={setHoveredEdgeId}
            />

            {/* Interactive Foldable Sideband Divider Pill (Desktop) */}
            {graph.sidebandStages.length > 0 && layout.sidebandDividerY !== null && (
              <button
                type="button"
                data-pipeline-sideband-toggle="true"
                data-pipeline-no-pan="true"
                aria-expanded={!sidebandCollapsed}
                onClick={(e) => {
                  e.stopPropagation();
                  setSidebandCollapsed((v) => !v);
                }}
                className="absolute inline-flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300/90 bg-white/98 px-3 py-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-600 shadow-xs transition hover:border-sky-500/60 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900/98 dark:text-slate-300 dark:hover:border-sky-400/60 dark:hover:text-sky-300"
                style={{
                  left: `${
                    layout.sidebandCenterX ??
                    (dividerSpanX ? (dividerSpanX.minX + dividerSpanX.maxX) * 0.5 : 400)
                  }px`,
                  top: `${layout.sidebandDividerY}px`,
                  zIndex: 28,
                }}
              >
                <span>
                  Sideband · Mgmt &amp; Compliance ({graph.sidebandStages.length})
                </span>
                <span className="inline-flex items-center gap-0.5 text-sky-700 dark:text-sky-300">
                  <span>{sidebandCollapsed ? 'Expand' : 'Fold'}</span>
                  {sidebandCollapsed ? (
                    <ChevronDown size={11} />
                  ) : (
                    <ChevronUp size={11} />
                  )}
                </span>
              </button>
            )}

            {/* Main Pipeline Stage Columns (Left-to-Right) */}
            <div data-pipeline-layer="main-stages" className="relative" style={{ zIndex: 10 }}>
              {layout.mainStages.map((stageLayout) => (
                <PipelineStageColumn
                  key={stageLayout.id}
                  stage={stageLayout.stage}
                  stageLayout={stageLayout}
                  mode="desktop"
                  theme={theme}
                  selectedEntityId={selectedEntityId}
                  hoveredEntityId={hoveredEntityId}
                  spotlightEntityIds={spotlightEntityIds}
                  spotlightStageIds={spotlightStageIds}
                  hasSpotlight={hasSpotlight}
                  activeSpecLensId={activeSpecLensId}
                  specCatalog={specCatalog}
                  onToggleStage={onToggleStage}
                  onSelectEntity={onSelectEntity}
                  onHoverEntity={setHoveredEntityId}
                  onHoverStage={setHoveredStageId}
                  onOpenStageInIso={onOpenStageInIso}
                />
              ))}

              {/* Dedicated Split-Out 3D NAND Flash Array Cutaway Bay (Desktop Right-End Foldable Bay) */}
              {layout.nandBay && (
                <div
                  data-pipeline-layer="nand-cutaway-bay"
                  data-pipeline-nand-bay="true"
                  className="absolute"
                  style={{
                    left: `${layout.nandBay.rect.x}px`,
                    top: `${layout.nandBay.rect.y}px`,
                    width: `${layout.nandBay.rect.width}px`,
                    zIndex: nandSimOpen && !nandBayFolded ? 40 : 12,
                  }}
                >
                  <FoldableNandBayCard
                    nand={layout.nandBay.nand}
                    folded={nandBayFolded}
                    onToggleFold={() => setNandBayFolded((v) => !v)}
                    theme={theme}
                    selectedEntityId={selectedEntityId}
                    hoveredEntityId={hoveredEntityId}
                    activeEntityIds={flowActiveEntitySet}
                    focusEntityId={activeStep?.focusEntityId ?? null}
                    mutatedEntityIds={mutatedEntitySet}
                    onSelectEntity={onSelectEntity}
                    onHoverEntity={setHoveredEntityId}
                    onSimulatorOpenChange={setNandSimOpen}
                  />
                </div>
              )}
            </div>

            {/* Sideband Stage Columns (Below Main Pipeline) */}
            {layout.sidebandStages.length > 0 && (
              <div
                data-pipeline-layer="sideband-stages"
                className="relative"
                style={{ zIndex: 10 }}
              >
                {layout.sidebandStages.map((stageLayout) => (
                  <PipelineStageColumn
                    key={stageLayout.id}
                    stage={stageLayout.stage}
                    stageLayout={stageLayout}
                    mode="desktop"
                    theme={theme}
                    selectedEntityId={selectedEntityId}
                    hoveredEntityId={hoveredEntityId}
                    spotlightEntityIds={spotlightEntityIds}
                    spotlightStageIds={spotlightStageIds}
                    hasSpotlight={hasSpotlight}
                    activeSpecLensId={activeSpecLensId}
                    specCatalog={specCatalog}
                    onToggleStage={onToggleStage}
                    onSelectEntity={onSelectEntity}
                    onHoverEntity={setHoveredEntityId}
                    onHoverStage={setHoveredStageId}
                    onOpenStageInIso={onOpenStageInIso}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Calm Bottom-Left Bus Inspector Micro-Card on Wire Hover */}
          {hoveredEdge && !isDragging && (
            <div
              data-pipeline-ui="edge-hover-card"
              className="pointer-events-none absolute bottom-3.5 z-30 max-w-[340px] rounded-xl border border-slate-200/90 bg-white/95 px-3 py-2 shadow-lg backdrop-blur-md transition-[left] duration-200 dark:border-slate-700/85 dark:bg-slate-900/95"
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
                {hoveredEdge.connection.count > 1 && (
                  <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-px font-mono text-[9.5px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {hoveredEdge.connection.count} links
                  </span>
                )}
              </div>
              <div className="mt-0.5 break-words font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {entityById.get(hoveredEdge.connection.primaryBus.fromEntityId)
                  ?.shortLabel ??
                  hoveredEdge.connection.primaryBus.fromEntityId}{' '}
                →{' '}
                {entityById.get(hoveredEdge.connection.primaryBus.toEntityId)
                  ?.shortLabel ?? hoveredEdge.connection.primaryBus.toEntityId}
              </div>
              {(hoveredEdge.connection.primaryBus.lanesOrWidth ||
                hoveredEdge.connection.primaryBus.bandwidth) && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[9.5px]">
                  {hoveredEdge.connection.primaryBus.lanesOrWidth && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {hoveredEdge.connection.primaryBus.lanesOrWidth}
                    </span>
                  )}
                  {hoveredEdge.connection.primaryBus.bandwidth && (
                    <span className="rounded bg-sky-500/10 px-1.5 py-0.5 font-semibold text-sky-700 dark:text-sky-300">
                      {hoveredEdge.connection.primaryBus.bandwidth}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Bottom-Right Floating Zoom + Single Reset View Pill */}
          <div
            data-pipeline-ui="camera-controls"
            data-pipeline-no-pan="true"
            className="pointer-events-auto absolute right-3.5 bottom-3.5 z-30 flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1 shadow-[0_8px_24px_-10px_rgba(15,23,42,0.18)] backdrop-blur-md dark:border-slate-700/85 dark:bg-slate-900/95 dark:shadow-[0_10px_28px_-10px_rgba(2,6,23,0.75)]"
          >
            <button
              type="button"
              title="Zoom out"
              aria-label="Zoom out"
              onClick={() => handleZoomBy(0.84)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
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
              className="inline-flex h-7 w-7 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Plus size={13} />
            </button>

            <button
              type="button"
              title="Fit pipeline to view (0)"
              onClick={handleFitView}
              className="inline-flex h-7 items-center gap-1 rounded-xl px-2 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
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
              className="inline-flex h-7 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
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
