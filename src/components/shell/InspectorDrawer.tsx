import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Boxes,
  Cable,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  CornerDownRight,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  FlaskConical,
  GitBranch,
  Layers,
  LayoutGrid,
  Link2,
  MapPin,
  Play,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Terminal,
  X,
  Zap,
  ZoomIn,
} from 'lucide-react';
import {
  resolveEffectiveLayoutMode,
  type IsoLayoutMode,
} from '../../layout/elkIsoLayout';
import {
  buildAtlasGraphIndex,
  getEntityConnections,
  getEntityLocation,
  type EntityLocationInfo,
  type EntityPlaneBadge,
} from '../../lib/flowPath';
import {
  buildSpecCatalog,
  computeDirectionalPorts,
  DIRECTION_COLORS,
  getOrderedVisibleLensEntities,
  getVisibleEntityIdsForView,
  type PortDirection,
  type SpecCatalog,
  type SpecCatalogEntry,
} from '../../lib/specTrace';
import type {
  ResolvedStackProfile,
  StackDisplayMode,
  StackMetricScores,
} from '../../lib/stackConfigurator';
import {
  BusLink,
  EngineeringWorkbench,
  Entity,
  Flow,
  RequirementLevel,
  SpecOverlay,
  type StackConfiguratorDefinition,
  type StackLayerDefinition,
  type StackLayerGroup,
  type WorkbenchTeamPersona,
} from '../../schema/atlas';
import {
  resolveActiveStepNumbering,
  useAtlasStore,
  type InspectorTab,
} from '../../store/atlasStore';
import { resolveWireStyleFamily } from '../iso/isoMath';
import { resolveEntityStateVisual, StateVisualRenderer } from '../micro';
import { deriveOverview, OverviewPanel } from '../overview';
import { CopyButton } from './CopyButton';
import { SpecRichText } from './SpecRichText';
import { buildEntityHierarchy, getInterconnectMediumMeta } from './interconnectMeta';
import { planeColor, planeTint, PLANE_META } from './planeMeta';

export interface InspectorDrawerProps {
  entities: Entity[];
  buses?: BusLink[];
  selectedEntityId: string | null;
  selectedBusId?: string | null;
  activeFlow: Flow | null;
  stepIndex: number;
  activeTriggerPath?: string | null;
  paramValues: Record<string, string | boolean>;
  onParamChange: (paramId: string, value: string | boolean) => void;
  onSelectEntity: (entityId: string) => void;
  /** Optional bus selection callback; falls back to store selection when omitted. */
  onSelectBus?: (busId: string | null) => void;
  onDrillDown: (entityId: string) => void;
  onJumpToStep: (stepId: string) => void;
  onOpenMicroView?: () => void;
  onClose?: () => void;
  /** All flows; enables the "Start here" guided flows and bus flow lookup. */
  flows?: Flow[];
  /** Start a flow from the overview or bus architecture sheet. */
  onStartFlow?: (flowId: string) => void;
  /** Brand name used in the overview heading. */
  appTitle?: string;
  /** Override for the overview purpose paragraph. */
  appDescription?: string;
  /** Dynamic Spec Catalog driving Spec Lens, Governing Specs, Ports, and Matrix. */
  specCatalog?: SpecCatalog;
  /** Current canvas zoom container entity ID (null = System root). */
  zoomEntityId?: string | null;
  /** Current canvas layout mode (`auto` | `macro` | `overview` | `detailed`). */
  layoutMode?: IsoLayoutMode;
  /** Currently active Spec Lens ID (null = off). */
  activeSpecLensId?: string | null;
  /** Active top-level Inspector tab (`io` | `spec` | `matrix`). */
  inspectorTab?: InspectorTab;
  /** Callback when switching the 3-tab traceability bar. */
  onInspectorTabChange?: (tab: InspectorTab) => void;
  /** Pin or clear a Spec Lens. */
  onSelectSpecLens?: (specId: string | null) => void;
  /** Live hover preview for a Spec Lens (Matrix column hover). */
  onHoverSpecLens?: (specId: string | null) => void;
  /** Live hover preview for an entity I/O trace (Matrix row hover). */
  onHoverMatrixEntity?: (entityId: string | null) => void;
  /** Selects a peer block and triggers zoom-to-selection on the 3D canvas. */
  onFollowPeerEntity?: (entityId: string) => void;
  /** Live Dynamic Stack Configurator config, mode, profile & controls (domain-agnostic). */
  stackConfigurator?: StackConfiguratorDefinition | null;
  stackMode?: 'atlas' | 'custom';
  stackProfile?: ResolvedStackProfile | null;
  stackDisplayMode?: StackDisplayMode;
  onOpenStackBuilder?: (layerId?: string) => void;
  onOpenStackModal?: () => void;
  onSetStackDisplayMode?: (mode: StackDisplayMode) => void;
  onGoFullAtlas?: () => void;
  onResetToShowAll?: () => void;
  /** Specialized 3D Engineering Workbenches & launcher callback. */
  workbenches?: EngineeringWorkbench[];
  onOpenWorkbench?: (workbenchId?: string) => void;
}

const REQ_BADGE_STYLE: Record<RequirementLevel, string> = {
  mandatory:
    'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  recommended:
    'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  conditional:
    'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  optional:
    'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:text-slate-300',
  informative:
    'border-cyan-500/35 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  prohibited:
    'border-red-600/40 bg-red-600/15 text-red-700 dark:text-red-300',
};

const PLANE_KIND_BADGE_STYLE: Record<EntityPlaneBadge, string> = {
  HW: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300',
  MEM: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-700 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-300',
  FABRIC: 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-300',
  SW: 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-300',
  VIRT: 'border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:border-indigo-400/35 dark:bg-indigo-500/15 dark:text-indigo-300',
  PROTO: 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-300',
  LOGICAL: 'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-300',
  SPEC: 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-300',
};

const STACK_LAYER_GROUP_DOT: Record<StackLayerGroup, string> = {
  'host-sw': '#0284C7',
  'host-hw': '#6366F1',
  interconnect: '#D97706',
  'nvme-protocol': '#7C3AED',
  'ssd-media': '#059669',
};

const WORKBENCH_PERSONA_STYLE: Record<
  WorkbenchTeamPersona,
  {
    color: string;
    pillClass: string;
    Icon: typeof Cpu;
  }
> = {
  'device-nand': {
    color: '#059669',
    pillClass:
      'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300',
    Icon: Cpu,
  },
  'workload-test': {
    color: '#0284C7',
    pillClass:
      'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-300',
    Icon: Terminal,
  },
  'firmware-spec': {
    color: '#7C3AED',
    pillClass:
      'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-300',
    Icon: FileCode2,
  },
  'physical-ee': {
    color: '#D97706',
    pillClass:
      'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-300',
    Icon: Zap,
  },
};

const STACK_SCORECARD_BARS: Array<{
  key: keyof StackMetricScores;
  label: string;
  color: string;
}> = [
  { key: 'latency', label: 'Latency', color: '#0284C7' },
  { key: 'iops', label: 'IOPS', color: '#10B981' },
  { key: 'cpuEfficiency', label: 'CPU Eff.', color: '#6366F1' },
  { key: 'isolation', label: 'Isolation', color: '#8B5CF6' },
  { key: 'wafEndurance', label: 'WAF', color: '#F59E0B' },
];

function getDirectoryLayerBadgeMeta(entity: Entity): { label: string; className: string } {
  switch (entity.layerKind) {
    case 'physical-chassis':
      return {
        label: 'PHYSICAL',
        className:
          'border border-slate-300/80 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
      };
    case 'physical-interconnect':
      return {
        label: 'FABRIC',
        className:
          'border border-amber-300/80 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-300',
      };
    case 'software-plane':
      return {
        label: 'SOFTWARE',
        className:
          'border border-dashed border-sky-400/80 bg-sky-50 text-sky-700 dark:border-sky-500/60 dark:bg-sky-950/40 dark:text-sky-300',
      };
    case 'protocol-plane':
      return {
        label: 'PROTOCOL',
        className:
          'border border-dashed border-blue-400/80 bg-blue-50 text-blue-700 dark:border-blue-500/60 dark:bg-blue-950/40 dark:text-blue-300',
      };
    case 'logical-plane':
      return {
        label: 'LOGICAL',
        className:
          'border border-dashed border-emerald-400/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-emerald-300',
      };
    case 'compliance-plane':
      return {
        label: 'SPEC',
        className:
          'border border-dashed border-violet-400/80 bg-violet-50 text-violet-700 dark:border-violet-500/60 dark:bg-violet-950/40 dark:text-violet-300',
      };
    default: {
      const cleaned = entity.category
        .replace(/[-_]?root$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim();
      return {
        label: (cleaned || entity.category).toUpperCase(),
        className: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
      };
    }
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(2, 132, 199, ${alpha})`;
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function summarizeOverlayNote(overlay: SpecOverlay): { sectionRef: string; note: string } {
  const sectionRef = overlay.sectionRef?.trim() ?? '';
  const rawNote = overlay.notes?.trim() ?? '';
  if (rawNote.length <= 140) {
    return { sectionRef, note: rawNote };
  }
  return { sectionRef, note: `${rawNote.slice(0, 137).trimEnd()}…` };
}

function getEntitySpecSummary(
  spec: SpecCatalogEntry,
  entityId: string,
): { sectionRef: string; note: string; isDirect: boolean; subOverlayCount: number } {
  const direct = spec.overlaysByEntityId.get(entityId);
  if (direct && direct.length > 0) {
    const first = summarizeOverlayNote(direct[0]);
    const extraRefs = direct
      .slice(1, 3)
      .map((o) => o.sectionRef?.trim())
      .filter((r): r is string => Boolean(r) && r !== first.sectionRef);
    const sectionRef =
      extraRefs.length > 0 ? `${first.sectionRef} · ${extraRefs.join(' · ')}` : first.sectionRef;
    return {
      sectionRef,
      note: first.note,
      isDirect: true,
      subOverlayCount: Math.max(0, direct.length - 1),
    };
  }

  const aggregated = spec.aggregatedOverlaysByEntityId.get(entityId) ?? [];
  if (aggregated.length > 0) {
    const first = summarizeOverlayNote(aggregated[0].overlay);
    const uniqueSubEntities = new Set(aggregated.map((item) => item.entityId));
    return {
      sectionRef: first.sectionRef,
      note: first.note,
      isDirect: false,
      subOverlayCount: uniqueSubEntities.size,
    };
  }

  return { sectionRef: '', note: '', isDirect: false, subOverlayCount: 0 };
}

function SpecChipButton({
  spec,
  onClick,
  active = false,
  countText,
}: {
  spec: SpecCatalogEntry;
  onClick: () => void;
  active?: boolean;
  countText?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${spec.fullName} — Click to open Spec Lens`}
      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] transition-all hover:brightness-95 dark:hover:brightness-110 ${
        active ? 'font-bold text-slate-950 dark:text-white' : 'font-semibold text-slate-800 dark:text-slate-100'
      }`}
      style={{
        borderColor: active ? spec.color : hexToRgba(spec.color, 0.55),
        backgroundColor: hexToRgba(spec.color, active ? 0.18 : 0.1),
      }}
    >
      <span
        aria-hidden
        className="inline-block h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: spec.color }}
      />
      <span>{spec.shortLabel}</span>
      {countText && (
        <span className="font-mono text-[10px] font-medium opacity-75">{countText}</span>
      )}
    </button>
  );
}

export function InspectorDrawer({
  entities,
  buses = [],
  selectedEntityId,
  selectedBusId = null,
  activeFlow,
  stepIndex,
  activeTriggerPath,
  paramValues,
  onParamChange,
  onSelectEntity,
  onSelectBus,
  onDrillDown,
  onJumpToStep,
  onOpenMicroView,
  onClose,
  flows = [],
  onStartFlow,
  appTitle,
  appDescription,
  specCatalog: specCatalogProp,
  zoomEntityId = null,
  layoutMode = 'auto',
  activeSpecLensId: activeSpecLensIdProp,
  inspectorTab: inspectorTabProp,
  onInspectorTabChange,
  onSelectSpecLens,
  onHoverSpecLens,
  onHoverMatrixEntity,
  onFollowPeerEntity,
  stackConfigurator = null,
  stackMode,
  stackProfile = null,
  stackDisplayMode,
  onOpenStackBuilder,
  onOpenStackModal,
  onSetStackDisplayMode,
  onGoFullAtlas,
  onResetToShowAll,
  workbenches = [],
  onOpenWorkbench,
}: InspectorDrawerProps) {
  const [contextMode, setContextMode] = useState<'step' | 'entity'>('step');
  const [activeSpecTab, setActiveSpecTab] = useState<string>('');
  const [localTab, setLocalTab] = useState<InspectorTab>('io');
  const [localSpecLensId, setLocalSpecLensId] = useState<string | null>(null);
  const [deepSubBlocksOpen, setDeepSubBlocksOpen] = useState(false);
  const [internalLinksOpen, setInternalLinksOpen] = useState(false);
  const [miniTreeOpen, setMiniTreeOpen] = useState(true);
  const [showAllSiblings, setShowAllSiblings] = useState(false);
  const [connDirFilter, setConnDirFilter] = useState<'all' | 'outbound' | 'inbound'>('all');
  const [collapsedConnDomains, setCollapsedConnDomains] = useState<Record<string, boolean>>({});
  // Bottom-sheet expansion (only affects < lg screens).
  const [sheetExpanded, setSheetExpanded] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const theme = useAtlasStore((s) => s.theme);

  const effectiveTab: InspectorTab = inspectorTabProp ?? localTab;
  const effectiveSpecLensId: string | null =
    activeSpecLensIdProp !== undefined ? activeSpecLensIdProp : localSpecLensId;

  const effectiveStackDisplayMode: StackDisplayMode =
    stackDisplayMode ?? stackProfile?.displayMode ?? 'all';
  const effectiveStackMode: 'atlas' | 'custom' =
    stackMode ?? (effectiveStackDisplayMode === 'all' ? 'atlas' : 'custom');
  const isStackFilteringActive = Boolean(
    stackProfile &&
      effectiveStackMode === 'custom' &&
      effectiveStackDisplayMode !== 'all' &&
      !activeFlow,
  );
  const isStackDimMode = isStackFilteringActive && effectiveStackDisplayMode === 'dim-bypassed';
  const isStackHideMode = isStackFilteringActive && effectiveStackDisplayMode === 'hide-bypassed';

  const hasStackBuilderOpener = Boolean(onOpenStackBuilder || onOpenStackModal);
  const handleOpenStackBuilder = useCallback(
    (layerId?: string) => {
      if (onOpenStackBuilder) {
        onOpenStackBuilder(layerId);
      } else {
        onOpenStackModal?.();
      }
    },
    [onOpenStackBuilder, onOpenStackModal],
  );

  const handleGoFullAtlas = useCallback(() => {
    if (onGoFullAtlas) {
      onGoFullAtlas();
    } else if (onResetToShowAll) {
      onResetToShowAll();
    } else {
      onSetStackDisplayMode?.('all');
    }
  }, [onGoFullAtlas, onResetToShowAll, onSetStackDisplayMode]);

  // All stack layers sorted top-down (for Overview 9-layer summary + bypass attribution titles)
  const orderedStackLayers = useMemo<StackLayerDefinition[]>(() => {
    if (stackConfigurator?.layers && stackConfigurator.layers.length > 0) {
      return [...stackConfigurator.layers].sort((a, b) => a.order - b.order);
    }
    if (stackProfile?.selectedOptions && stackProfile.selectedOptions.length > 0) {
      return [...stackProfile.selectedOptions]
        .map((s) => s.layer)
        .sort((a, b) => a.order - b.order);
    }
    return [];
  }, [stackConfigurator, stackProfile]);

  const stackLayerById = useMemo(
    () => new Map<string, StackLayerDefinition>(orderedStackLayers.map((l) => [l.id, l])),
    [orderedStackLayers],
  );

  const selectedOptionByLayerId = useMemo(() => {
    const map = new Map<string, (typeof stackProfile extends null ? never : NonNullable<typeof stackProfile>['selectedOptions'][number]['option'])>();
    if (stackProfile) {
      for (const { layer, option } of stackProfile.selectedOptions) {
        map.set(layer.id, option);
      }
    }
    return map;
  }, [stackProfile]);

  const specCatalog = useMemo(
    () => specCatalogProp ?? buildSpecCatalog(entities, buses),
    [specCatalogProp, entities, buses],
  );

  // Reset scroll offset whenever selection, active flow, active tab, active lens, or stack mode changes.
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [
    selectedEntityId,
    selectedBusId,
    activeFlow?.id,
    effectiveTab,
    effectiveSpecLensId,
    effectiveStackMode,
  ]);

  // Reset collapsible disclosures when target changes.
  useEffect(() => {
    setInternalLinksOpen(false);
    setShowAllSiblings(false);
    setConnDirFilter('all');
    setCollapsedConnDomains({});
  }, [selectedEntityId]);

  useEffect(() => {
    setDeepSubBlocksOpen(false);
  }, [effectiveSpecLensId, zoomEntityId, layoutMode]);

  // Re-open the mobile sheet when the user picks something new.
  useEffect(() => {
    if (selectedEntityId || selectedBusId || activeFlow || effectiveSpecLensId) {
      setSheetExpanded(true);
    }
  }, [selectedEntityId, selectedBusId, activeFlow?.id, effectiveSpecLensId]);

  const handleTabChange = useCallback(
    (nextTab: InspectorTab) => {
      if (effectiveTab === 'matrix' && nextTab !== 'matrix') {
        onHoverMatrixEntity?.(null);
        onHoverSpecLens?.(null);
      }
      if (onInspectorTabChange) {
        onInspectorTabChange(nextTab);
      } else {
        setLocalTab(nextTab);
      }
    },
    [effectiveTab, onInspectorTabChange, onHoverMatrixEntity, onHoverSpecLens],
  );

  const handleSelectSpecLens = useCallback(
    (specId: string | null, switchToSpecTab = false) => {
      if (onSelectSpecLens) {
        onSelectSpecLens(specId);
      } else {
        setLocalSpecLensId(specId);
      }
      if (switchToSpecTab && specId !== null) {
        handleTabChange('spec');
      }
    },
    [onSelectSpecLens, handleTabChange],
  );

  const hierarchy = useMemo(() => buildEntityHierarchy(entities), [entities]);
  const graphIndex = useMemo(
    () => buildAtlasGraphIndex({ entities, buses }),
    [entities, buses],
  );
  const entityById = hierarchy.entityById;

  const entityIndexById = useMemo(() => {
    const map = new Map<string, number>();
    entities.forEach((ent, idx) => map.set(ent.id, idx));
    return map;
  }, [entities]);

  const busById = useMemo(() => new Map(buses.map((b) => [b.id, b])), [buses]);

  const selectedEntity = useMemo(
    () => (selectedEntityId ? entityById.get(selectedEntityId) ?? null : null),
    [selectedEntityId, entityById],
  );

  const selectedBus = useMemo(
    () => (selectedBusId ? busById.get(selectedBusId) ?? null : null),
    [selectedBusId, busById],
  );

  const orderedWorkbenches = useMemo(
    () =>
      [...workbenches].sort(
        (a, b) => a.order - b.order || a.id.localeCompare(b.id),
      ),
    [workbenches],
  );

  // Match specialized 3D labs whose anchorEntityIds intersect selectedEntity, its ancestors, or descendants.
  const matchedWorkbenches = useMemo(() => {
    if (!selectedEntity || orderedWorkbenches.length === 0) return [];
    const ancestors = new Set<string>();
    let cur: string | null = selectedEntity.id;
    while (cur && !ancestors.has(cur)) {
      ancestors.add(cur);
      cur = entityById.get(cur)?.parentId ?? null;
    }
    const subtree = hierarchy.getSubtreeIds(selectedEntity.id);

    const ranked: Array<{ wb: EngineeringWorkbench; rank: number }> = [];
    for (const wb of orderedWorkbenches) {
      if (wb.anchorEntityIds.includes(selectedEntity.id)) {
        ranked.push({ wb, rank: 0 });
      } else if (wb.anchorEntityIds.some((aid) => ancestors.has(aid))) {
        ranked.push({ wb, rank: 1 });
      } else if (wb.anchorEntityIds.some((aid) => subtree.has(aid))) {
        ranked.push({ wb, rank: 2 });
      }
    }
    ranked.sort((a, b) => a.rank - b.rank || a.wb.order - b.wb.order);
    return ranked.map((r) => r.wb);
  }, [selectedEntity, orderedWorkbenches, entityById, hierarchy]);

  const currentStep = useMemo(() => {
    if (!activeFlow || activeFlow.steps.length === 0) return null;
    const clamped = Math.max(0, Math.min(stepIndex, activeFlow.steps.length - 1));
    return activeFlow.steps[clamped] ?? null;
  }, [activeFlow, stepIndex]);

  const stepNumbering = useMemo(
    () =>
      resolveActiveStepNumbering(
        activeFlow,
        stepIndex,
        activeTriggerPath ?? null,
        paramValues,
      ),
    [activeFlow, stepIndex, activeTriggerPath, paramValues],
  );

  // Switch context smartly when entity/bus selection or step changes.
  useEffect(() => {
    if (selectedBusId) {
      setContextMode('entity');
    } else if (
      selectedEntityId &&
      (!currentStep || selectedEntityId !== currentStep.focusEntityId)
    ) {
      setContextMode('entity');
    } else if (currentStep) {
      setContextMode('step');
    }
  }, [selectedEntityId, selectedBusId, currentStep?.id]);

  const handleInspectEntity = useCallback(
    (entityId: string) => {
      setContextMode('entity');
      onSelectEntity(entityId);
    },
    [onSelectEntity],
  );

  const handleFollowPeer = useCallback(
    (entityId: string) => {
      setContextMode('entity');
      const store = useAtlasStore.getState();
      if (store.entities.some((e) => e.id === entityId)) {
        store.locateEntityOnCanvas(entityId);
        return;
      }
      if (onFollowPeerEntity) {
        onFollowPeerEntity(entityId);
      } else {
        onSelectEntity(entityId);
      }
    },
    [onFollowPeerEntity, onSelectEntity],
  );

  const handleInspectBus = useCallback(
    (busId: string, drillIfOverview = false) => {
      setContextMode('entity');
      if (onSelectBus) {
        onSelectBus(busId);
        return;
      }
      const bus = busById.get(busId);
      const commonContainer = bus
        ? hierarchy.findCommonZoomContainer(bus.fromEntityId, bus.toEntityId)
        : null;
      const store = useAtlasStore.getState();
      if (drillIfOverview && commonContainer !== null && store.zoomEntityId === null) {
        onDrillDown(commonContainer);
      }
      if (store.buses.some((b) => b.id === busId)) {
        store.selectFromSearch('bus', busId, commonContainer);
      } else {
        store.selectBus(busId);
      }
    },
    [onSelectBus, busById, hierarchy, onDrillDown],
  );

  const effectiveMode: 'step' | 'entity' | 'bus' | 'empty' = useMemo(() => {
    if (currentStep && (contextMode === 'step' || (!selectedEntity && !selectedBus))) {
      return 'step';
    }
    if (selectedEntity) return 'entity';
    if (selectedBus) return 'bus';
    if (currentStep) return 'step';
    return 'empty';
  }, [currentStep, contextMode, selectedEntity, selectedBus]);

  // Exact visible entity set mirroring elkIsoLayout (L1 / L2 / L3)
  const visibleEntityIds = useMemo(() => {
    const base = getVisibleEntityIdsForView(entities, zoomEntityId, layoutMode);
    if (!isStackHideMode || !stackProfile) return base;
    const filtered = new Set<string>();
    for (const id of base) {
      if (stackProfile.activeEntityIds.has(id)) filtered.add(id);
    }
    return filtered;
  }, [entities, zoomEntityId, layoutMode, isStackHideMode, stackProfile]);

  // Stack-synced Overview data (Subsystem Directory + badge-highlighted Recommended Flows)
  const stackOverviewData = useMemo(() => {
    if (!isStackFilteringActive || !stackProfile) return null;

    const overview = deriveOverview(entities, buses, flows, 5);
    const orderedDomains = [...overview.domains]
      .sort(
        (a, b) =>
          (a.entity.elevationTier ?? 0) - (b.entity.elevationTier ?? 0) ||
          (a.entity.layoutTier ?? 99) - (b.entity.layoutTier ?? 99) ||
          a.entity.name.localeCompare(b.entity.name),
      )
      .map((domain) => {
        const subtreeIds = hierarchy.getSubtreeIds(domain.entity.id);
        let activeDescendantCount = 0;
        for (const id of subtreeIds) {
          if (id === domain.entity.id) continue;
          if (stackProfile.activeEntityIds.has(id)) activeDescendantCount += 1;
        }
        const isBypassed = stackProfile.bypassedEntityIds.has(domain.entity.id);
        const bypassReason = isBypassed
          ? (stackProfile.bypassReasonByEntityId[domain.entity.id] ??
            'Bypassed in the current stack configuration')
          : null;
        return {
          ...domain,
          activeDescendantCount,
          isBypassed,
          bypassReason,
        };
      });

    const visibleDomains = isStackHideMode
      ? orderedDomains.filter((d) => !d.isBypassed)
      : orderedDomains;

    const physicalDomains = visibleDomains.filter((d) => (d.entity.elevationTier ?? 0) === 0);
    const elevatedDomains = visibleDomains.filter((d) => (d.entity.elevationTier ?? 0) >= 1);

    const flowById = new Map(flows.map((f) => [f.id, f]));
    const recommendedIdSet = new Set(stackProfile.recommendedFlowIds);
    const recommendedFlows: Array<{
      flow: Flow;
      stepCount: number;
      domainIds: string[];
      isRecommended: boolean;
    }> = [];
    const seenFlowIds = new Set<string>();

    const collectFlowDomainIds = (flow: Flow): string[] => {
      const roots = new Set<string>();
      for (const s of flow.steps) {
        for (const eid of [s.focusEntityId, ...s.activeEntityIds]) {
          let cur = entityById.get(eid);
          const visited = new Set<string>();
          while (cur && !visited.has(cur.id)) {
            visited.add(cur.id);
            if (cur.parentId === null) {
              roots.add(cur.id);
              break;
            }
            cur = entityById.get(cur.parentId);
          }
        }
      }
      return Array.from(roots);
    };

    for (const fid of stackProfile.recommendedFlowIds) {
      const f = flowById.get(fid);
      if (!f || f.steps.length === 0 || seenFlowIds.has(f.id)) continue;
      seenFlowIds.add(f.id);
      recommendedFlows.push({
        flow: f,
        stepCount: f.steps.length,
        domainIds: collectFlowDomainIds(f),
        isRecommended: true,
      });
    }

    // Top up with general quick-start flows if fewer than 5 recommended flows
    for (const st of overview.starters) {
      if (recommendedFlows.length >= 6) break;
      if (seenFlowIds.has(st.flow.id)) continue;
      seenFlowIds.add(st.flow.id);
      recommendedFlows.push({
        flow: st.flow,
        stepCount: st.stepCount,
        domainIds: st.domainIds,
        isRecommended: recommendedIdSet.has(st.flow.id),
      });
    }

    return {
      visibleDomains,
      physicalDomains,
      elevatedDomains,
      hasElevationGroups: physicalDomains.length > 0 && elevatedDomains.length > 0,
      recommendedFlows,
      totalFlows: overview.totals.flows,
    };
  }, [isStackFilteringActive, isStackHideMode, stackProfile, entities, buses, flows, hierarchy, entityById]);

  const selectedEntityBypassReason = useMemo(() => {
    if (!isStackFilteringActive || !stackProfile || !selectedEntity) return null;
    if (!stackProfile.bypassedEntityIds.has(selectedEntity.id)) return null;
    return (
      stackProfile.bypassReasonByEntityId[selectedEntity.id] ??
      'This component is bypassed in the currently selected storage stack.'
    );
  }, [isStackFilteringActive, stackProfile, selectedEntity]);

  const selectedEntityBypassLayerId = useMemo<string | undefined>(() => {
    if (!isStackFilteringActive || !stackProfile || !selectedEntity) return undefined;
    if (!stackProfile.bypassedEntityIds.has(selectedEntity.id)) return undefined;
    return stackProfile.bypassLayerIdByEntityId[selectedEntity.id];
  }, [isStackFilteringActive, stackProfile, selectedEntity]);

  const selectedBusBypassReason = useMemo(() => {
    if (!isStackFilteringActive || !stackProfile || !selectedBus) return null;
    if (!stackProfile.bypassedBusIds.has(selectedBus.id)) return null;
    return (
      stackProfile.bypassReasonByEntityId[selectedBus.fromEntityId] ??
      stackProfile.bypassReasonByEntityId[selectedBus.toEntityId] ??
      'This interconnect is not traversed by the currently selected storage stack.'
    );
  }, [isStackFilteringActive, stackProfile, selectedBus]);

  const selectedBusBypassLayerId = useMemo<string | undefined>(() => {
    if (!isStackFilteringActive || !stackProfile || !selectedBus) return undefined;
    if (!stackProfile.bypassedBusIds.has(selectedBus.id)) return undefined;
    for (const { layer, option } of stackProfile.selectedOptions) {
      if (option.bypassesBusIds?.includes(selectedBus.id)) {
        return layer.id;
      }
    }
    const endpointLayer =
      stackProfile.bypassLayerIdByEntityId[selectedBus.fromEntityId] ??
      stackProfile.bypassLayerIdByEntityId[selectedBus.toEntityId];
    if (endpointLayer) return endpointLayer;
    for (const { layer, option: selectedOpt } of stackProfile.selectedOptions) {
      for (const otherOpt of layer.options) {
        if (otherOpt.id === selectedOpt.id) continue;
        if (otherOpt.activatesBusIds?.includes(selectedBus.id)) {
          return layer.id;
        }
      }
    }
    return undefined;
  }, [isStackFilteringActive, stackProfile, selectedBus]);

  // Directional I/O ports for selectedEntity matching 3D canvas port numbers 1-to-1
  const directionalPorts = useMemo(() => {
    if (!selectedEntity) return [];
    return computeDirectionalPorts(
      selectedEntity.id,
      entities,
      buses,
      visibleEntityIds,
      specCatalog,
    );
  }, [selectedEntity, entities, buses, visibleEntityIds, specCatalog]);

  const tracePortNumberByBusId = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of directionalPorts) {
      for (const b of p.buses) {
        if (!map.has(b.id)) map.set(b.id, p.portNumber);
      }
    }
    return map;
  }, [directionalPorts]);

  // Full domain-agnostic location info (ancestor chain, level, plane kind, physical anchors)
  const selectedEntityLocation = useMemo<EntityLocationInfo | null>(
    () => (selectedEntity ? getEntityLocation(graphIndex, selectedEntity.id) : null),
    [selectedEntity, graphIndex],
  );

  // Reverse physical anchor lookup: logical/protocol blocks realized by selectedEntity
  const realizedByThisBlock = useMemo(() => {
    if (!selectedEntity) return [] as Entity[];
    return entities.filter(
      (ent) =>
        ent.id !== selectedEntity.id &&
        Boolean(ent.physicalAnchorIds?.includes(selectedEntity.id)),
    );
  }, [selectedEntity, entities]);

  // All external connections in/out of selectedEntity (including descendants'), grouped by destination domain
  const entityConnections = useMemo(() => {
    if (!selectedEntity) return null;
    return getEntityConnections(graphIndex, selectedEntity.id, {
      includeDescendants: true,
    });
  }, [selectedEntity, graphIndex]);

  const filteredConnectionGroups = useMemo(() => {
    if (!entityConnections) return [];
    return entityConnections.byRemoteRootDomain
      .map((group) => {
        const items =
          connDirFilter === 'all'
            ? group.items
            : group.items.filter((it) => it.direction === connDirFilter);
        return { ...group, items };
      })
      .filter((group) => group.items.length > 0);
  }, [entityConnections, connDirFilter]);

  const stepFocusLocation = useMemo<EntityLocationInfo | null>(
    () => (currentStep ? getEntityLocation(graphIndex, currentStep.focusEntityId) : null),
    [currentStep, graphIndex],
  );

  // Internal interconnects strictly inside selectedEntity's subtree (for containers)
  const internalInterconnects = useMemo(() => {
    if (!selectedEntity) return [];
    const subtreeIds = hierarchy.getSubtreeIds(selectedEntity.id);
    if (subtreeIds.size <= 1) return [];
    return buses.filter(
      (bus) => subtreeIds.has(bus.fromEntityId) && subtreeIds.has(bus.toEntityId),
    );
  }, [selectedEntity, hierarchy, buses]);

  // Governing specs for selectedEntity (direct + bubbled)
  const selectedEntitySpecs = useMemo(() => {
    if (!selectedEntity) return [];
    const specIds = specCatalog.specIdsByEntityId.get(selectedEntity.id) ?? [];
    return specIds
      .map((sid) => specCatalog.byId.get(sid))
      .filter((s): s is SpecCatalogEntry => Boolean(s));
  }, [selectedEntity, specCatalog]);

  // Governing specs for selectedBus
  const selectedBusSpecs = useMemo(() => {
    if (!selectedBus) return [];
    const specIds = specCatalog.specIdsByBusId.get(selectedBus.id) ?? [];
    return specIds
      .map((sid) => specCatalog.byId.get(sid))
      .filter((s): s is SpecCatalogEntry => Boolean(s));
  }, [selectedBus, specCatalog]);

  // Spec Lens tab derived data
  const activeSpecEntry = useMemo(
    () => (effectiveSpecLensId ? specCatalog.byId.get(effectiveSpecLensId) ?? null : null),
    [effectiveSpecLensId, specCatalog],
  );

  const visibleLensEntities = useMemo(() => {
    if (!activeSpecEntry) return [];
    return getOrderedVisibleLensEntities(
      activeSpecEntry.id,
      visibleEntityIds,
      entities,
      specCatalog,
    );
  }, [activeSpecEntry, visibleEntityIds, entities, specCatalog]);

  const deepLensEntities = useMemo(() => {
    if (!activeSpecEntry) return [];
    const visibleSet = new Set(visibleLensEntities.map((e) => e.id));
    const extras: Entity[] = [];
    for (const eid of activeSpecEntry.directEntityIds) {
      if (visibleSet.has(eid)) continue;
      const ent = entityById.get(eid);
      if (ent) extras.push(ent);
    }
    extras.sort(
      (a, b) =>
        (entityIndexById.get(a.id) ?? 9999) - (entityIndexById.get(b.id) ?? 9999),
    );
    return extras;
  }, [activeSpecEntry, visibleLensEntities, entityById, entityIndexById]);

  const governedLensBuses = useMemo(() => {
    if (!activeSpecEntry) return [];
    return buses.filter((b) => activeSpecEntry.directBusIds.has(b.id));
  }, [activeSpecEntry, buses]);

  // Matrix tab derived rows & columns for current zoom level (L1, L2, AND L3)
  const matrixData = useMemo(() => {
    const resolvedMode = resolveEffectiveLayoutMode(layoutMode, zoomEntityId, entityById);
    const visibleList: Entity[] = [];
    for (const vid of visibleEntityIds) {
      const ent = entityById.get(vid);
      if (ent) visibleList.push(ent);
    }

    // Prefer leaf-most visible blocks at this zoom level so parent zones and their visible
    // children aren't duplicated in the matrix (at L1 macro, all roots are leaf-most visible).
    let rows = visibleList.filter((ent) => {
      const kids = hierarchy.childrenByParent.get(ent.id) ?? [];
      return !kids.some((k) => visibleEntityIds.has(k.id));
    });
    if (rows.length === 0) {
      rows = visibleList;
    }

    rows.sort((a, b) => {
      const pA = a.parentId ? entityById.get(a.parentId) : null;
      const pB = b.parentId ? entityById.get(b.parentId) : null;
      const parentTierDiff = (pA?.layoutTier ?? a.layoutTier ?? 99) - (pB?.layoutTier ?? b.layoutTier ?? 99);
      if (parentTierDiff !== 0) return parentTierDiff;
      const parentIdxDiff =
        (pA ? entityIndexById.get(pA.id) ?? 9999 : entityIndexById.get(a.id) ?? 9999) -
        (pB ? entityIndexById.get(pB.id) ?? 9999 : entityIndexById.get(b.id) ?? 9999);
      if (parentIdxDiff !== 0) return parentIdxDiff;
      const tierDiff = (a.layoutTier ?? 99) - (b.layoutTier ?? 99);
      if (tierDiff !== 0) return tierDiff;
      const elevDiff = (a.elevationTier ?? 0) - (b.elevationTier ?? 0);
      if (elevDiff !== 0) return elevDiff;
      return (entityIndexById.get(a.id) ?? 9999) - (entityIndexById.get(b.id) ?? 9999);
    });

    const coveringSpecs = specCatalog.specs.filter((sp) =>
      rows.some((ent) => sp.bubbledEntityIds.has(ent.id)),
    );
    const columns = coveringSpecs.length > 0 ? coveringSpecs : specCatalog.specs;

    const levelLabel =
      zoomEntityId === null
        ? resolvedMode === 'macro'
          ? 'L1 System'
          : resolvedMode === 'overview'
            ? 'L2 Subsystems'
            : 'L3 Deep View'
        : entityById.get(zoomEntityId)?.shortLabel ??
          entityById.get(zoomEntityId)?.name ??
          'Current View';

    return { rows, columns, levelLabel };
  }, [layoutMode, zoomEntityId, entityById, visibleEntityIds, hierarchy, entityIndexById, specCatalog]);

  // Determine which entity's StateVisual to render live (only in step / entity modes).
  const visualTargetEntity = useMemo(() => {
    if (effectiveMode === 'bus' || effectiveMode === 'empty') {
      return null;
    }

    if (effectiveMode === 'entity' && selectedEntity) {
      const resolvedSel = resolveEntityStateVisual(
        selectedEntity,
        activeFlow,
        stepIndex,
        paramValues,
        activeTriggerPath,
      );
      if (resolvedSel.visual) return selectedEntity;
      return null;
    }

    if (currentStep) {
      const focusEnt = entityById.get(currentStep.focusEntityId);
      if (focusEnt) {
        const resolvedFocus = resolveEntityStateVisual(
          focusEnt,
          activeFlow,
          stepIndex,
          paramValues,
          activeTriggerPath,
        );
        if (resolvedFocus.visual) return focusEnt;
      }

      for (const patch of currentStep.stateVisualPatches) {
        const patchedEnt = entityById.get(patch.targetEntityId);
        if (patchedEnt) return patchedEnt;
      }
    }

    return null;
  }, [
    effectiveMode,
    selectedEntity,
    currentStep,
    entityById,
    activeFlow,
    stepIndex,
    paramValues,
    activeTriggerPath,
  ]);

  const resolvedVisual = useMemo(
    () =>
      resolveEntityStateVisual(
        visualTargetEntity,
        activeFlow,
        stepIndex,
        paramValues,
        activeTriggerPath,
      ),
    [visualTargetEntity, activeFlow, stepIndex, paramValues, activeTriggerPath],
  );

  // Auto-group specOverlays dynamically by unique specName according to effectiveMode.
  const groupedSpecTabs = useMemo(() => {
    const rawOverlays: SpecOverlay[] = [];

    if (effectiveMode === 'bus' && selectedBus) {
      rawOverlays.push(...selectedBus.specOverlays);
    } else if (effectiveMode === 'entity' && selectedEntity) {
      rawOverlays.push(...selectedEntity.specOverlays);
    } else if (effectiveMode === 'step' && currentStep) {
      rawOverlays.push(...currentStep.specOverlays);
      const focusEnt = entityById.get(currentStep.focusEntityId);
      if (focusEnt) rawOverlays.push(...focusEnt.specOverlays);
    }

    const bySpec = new Map<string, SpecOverlay[]>();
    const seenKey = new Set<string>();

    for (const overlay of rawOverlays) {
      const dedupeKey = `${overlay.specName}::${overlay.sectionRef}::${overlay.sourceCitation}`;
      if (seenKey.has(dedupeKey)) continue;
      seenKey.add(dedupeKey);

      const list = bySpec.get(overlay.specName) ?? [];
      list.push(overlay);
      bySpec.set(overlay.specName, list);
    }

    return Array.from(bySpec.entries()).map(([specName, overlays]) => ({
      specName,
      overlays,
    }));
  }, [effectiveMode, currentStep, selectedEntity, selectedBus, entityById]);

  useEffect(() => {
    if (groupedSpecTabs.length === 0) {
      setActiveSpecTab('');
      return;
    }
    if (!groupedSpecTabs.some((t) => t.specName === activeSpecTab)) {
      setActiveSpecTab(groupedSpecTabs[0].specName);
    }
  }, [groupedSpecTabs, activeSpecTab]);

  // Direct children and total nested sub-components for selectedEntity.
  const childEntities = useMemo(() => {
    if (!selectedEntity) return [];
    return hierarchy.childrenByParent.get(selectedEntity.id) ?? [];
  }, [hierarchy, selectedEntity]);

  const selectedEntityDescendantCount = useMemo(() => {
    if (!selectedEntity) return 0;
    return hierarchy.descendantCountById.get(selectedEntity.id) ?? 0;
  }, [hierarchy, selectedEntity]);

  // Flows traversing selectedBus.
  const busTraversingFlows = useMemo(() => {
    if (!selectedBus) return [];
    const matches: Array<{ flow: Flow; activeStepCount: number; firstStepNumber: number }> = [];
    for (const flow of flows) {
      let activeStepCount = 0;
      let firstStepNumber = 0;
      flow.steps.forEach((step, idx) => {
        if (step.activeLinkIds.includes(selectedBus.id)) {
          activeStepCount += 1;
          if (firstStepNumber === 0) firstStepNumber = idx + 1;
        }
      });
      if (activeStepCount > 0) {
        matches.push({ flow, activeStepCount, firstStepNumber });
      }
    }
    return matches;
  }, [selectedBus, flows]);

  const activeTabData = useMemo(
    () => groupedSpecTabs.find((t) => t.specName === activeSpecTab) ?? groupedSpecTabs[0] ?? null,
    [groupedSpecTabs, activeSpecTab],
  );

  const contextLabel =
    effectiveTab === 'spec' && activeSpecEntry
      ? activeSpecEntry.shortLabel
      : effectiveTab === 'matrix'
        ? 'Block × Spec'
        : effectiveMode === 'entity' && selectedEntity
          ? selectedEntity.shortLabel || selectedEntity.name
          : effectiveMode === 'bus' && selectedBus
            ? selectedBus.interconnectType ?? selectedBus.label
            : effectiveMode === 'step' && currentStep
              ? currentStep.title
              : null;

  const selectedBusMediumMeta = getInterconnectMediumMeta(selectedBus?.medium);
  const overlayContextEntityId =
    effectiveMode === 'entity'
      ? selectedEntity?.id ?? null
      : effectiveMode === 'step'
        ? currentStep?.focusEntityId ?? null
        : null;

  return (
    <aside
      data-inspector-drawer="true"
      aria-label="Architecture and specification inspector"
      className={`relative z-20 flex w-full min-w-0 shrink-0 flex-col rounded-t-2xl border-t border-slate-200 bg-white/95 shadow-[0_-10px_30px_-12px_rgba(15,23,42,0.25)] backdrop-blur-md dark:border-slate-800 dark:bg-[#0F172A]/95 dark:shadow-[0_-10px_30px_-12px_rgba(0,0,0,0.6)] lg:h-full lg:max-h-none lg:w-[344px] xl:w-[360px] lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-none ${
        sheetExpanded ? 'h-[55%] max-h-[65vh]' : 'h-auto'
      }`}
    >
      {/* Bottom-sheet grab handle (small screens only) */}
      <button
        type="button"
        onClick={() => setSheetExpanded((v) => !v)}
        aria-label={sheetExpanded ? 'Collapse inspector' : 'Expand inspector'}
        aria-expanded={sheetExpanded}
        className="flex w-full items-center justify-center pt-1.5 lg:hidden"
      >
        <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600" />
      </button>

      {/* Top Drawer Bar */}
      <div
        className={`flex items-center justify-between gap-2 px-3.5 py-2 ${
          sheetExpanded
            ? 'border-b border-slate-200 dark:border-slate-800'
            : 'lg:border-b lg:border-slate-200 lg:dark:border-slate-800'
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {effectiveTab === 'io' && currentStep && (selectedEntity || selectedBus) ? (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setContextMode('step')}
                className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                  effectiveMode === 'step'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Step
              </button>
              <button
                type="button"
                onClick={() => setContextMode('entity')}
                className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                  effectiveMode !== 'step'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {selectedEntity ? 'Entity Spec' : 'Link Spec'}
              </button>
            </div>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 font-display text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {effectiveTab === 'spec'
                  ? 'Spec Lens'
                  : effectiveTab === 'matrix'
                    ? 'Trace Matrix'
                    : effectiveMode === 'empty'
                      ? 'Overview'
                      : effectiveMode === 'bus'
                        ? 'Interconnect'
                        : 'Inspector'}
              </span>
              {contextLabel && (
                <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-200 lg:hidden">
                  · {contextLabel}
                </span>
              )}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSheetExpanded((v) => !v)}
            aria-label={sheetExpanded ? 'Collapse inspector' : 'Expand inspector'}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 lg:hidden"
          >
            {sheetExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          {effectiveTab === 'io' && resolvedVisual.visual && onOpenMicroView && (
            <button
              type="button"
              onClick={onOpenMicroView}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <LayoutGrid className="h-3 w-3" />
              <span>Expand</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Hide inspector"
              title="Hide inspector panel"
            >
              <span>Hide</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* 3-Tab Universal Traceability Switcher (I/O & Inspect | Spec Lens | Matrix) */}
      <div
        role="tablist"
        aria-label="Inspector traceability views"
        className={`shrink-0 border-b border-slate-200 bg-slate-50/70 text-xs font-semibold dark:border-slate-800 dark:bg-slate-950/40 ${
          sheetExpanded ? 'flex' : 'hidden lg:flex'
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={effectiveTab === 'io'}
          onClick={() => handleTabChange('io')}
          className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 border-b-2 px-2.5 py-2 text-[11.5px] transition-colors ${
            effectiveTab === 'io'
              ? 'border-blue-600 bg-white text-slate-950 dark:border-blue-400 dark:bg-[#0F172A] dark:text-white'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Cable className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">I/O &amp; Inspect</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={effectiveTab === 'spec'}
          onClick={() => handleTabChange('spec')}
          className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 border-b-2 px-2.5 py-2 text-[11.5px] transition-colors ${
            effectiveTab === 'spec'
              ? 'border-blue-600 bg-white text-slate-950 dark:border-blue-400 dark:bg-[#0F172A] dark:text-white'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {activeSpecEntry ? (
            <span
              aria-hidden
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: activeSpecEntry.color }}
            />
          ) : (
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="truncate">Spec Lens</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={effectiveTab === 'matrix'}
          onClick={() => handleTabChange('matrix')}
          className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 border-b-2 px-2.5 py-2 text-[11.5px] transition-colors ${
            effectiveTab === 'matrix'
              ? 'border-blue-600 bg-white text-slate-950 dark:border-blue-400 dark:bg-[#0F172A] dark:text-white'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Table2 className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Matrix</span>
        </button>
      </div>

      {/* Scrollable Inspector Content */}
      <div
        ref={scrollContainerRef}
        className={`min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain p-3.5 pb-8 lg:block lg:pb-20 ${
          sheetExpanded ? '' : 'hidden'
        }`}
      >
        {/* ==================== TAB 1: I/O & INSPECT ==================== */}
        {effectiveTab === 'io' && (
          <>
            {/* Empty State → Overview / Active Stack Profile + Synced Subsystem Directory */}
            {effectiveMode === 'empty' &&
              (isStackFilteringActive && stackProfile && stackOverviewData ? (
                <div className="space-y-4">
                  {/* Active Stack Profile Educational Summary Card */}
                  <section
                    data-inspector-card="active-stack-profile"
                    className="space-y-3 rounded-xl border border-sky-500/30 bg-gradient-to-b from-sky-50/85 to-slate-50/85 p-3 dark:border-sky-400/30 dark:from-sky-950/35 dark:to-slate-900/80"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                          <SlidersHorizontal className="h-3 w-3 shrink-0" />
                          <span>Active Stack</span>
                        </div>
                        <h2 className="mt-0.5 truncate font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                          Custom Stack · {stackProfile.decidedCount}/{stackProfile.totalLayers} decided
                        </h2>
                      </div>
                    </div>

                    {/* Active vs Bypassed Counters */}
                    <div className="grid grid-cols-3 gap-1.5">
                      <div className="rounded-lg border border-slate-200/90 bg-white px-2 py-1 text-center dark:border-slate-800 dark:bg-slate-950/60">
                        <div className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {stackProfile.activeEntityCount}
                        </div>
                        <div className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
                          active blocks
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200/90 bg-white px-2 py-1 text-center dark:border-slate-800 dark:bg-slate-950/60">
                        <div className="font-mono text-xs font-bold tabular-nums text-amber-700 dark:text-amber-400">
                          {stackProfile.bypassedEntityCount}
                        </div>
                        <div className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
                          bypassed
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200/90 bg-white px-2 py-1 text-center dark:border-slate-800 dark:bg-slate-950/60">
                        <div className="font-mono text-xs font-bold tabular-nums text-sky-700 dark:text-sky-400">
                          {stackProfile.activeBusCount}
                        </div>
                        <div className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
                          active links
                        </div>
                      </div>
                    </div>

                    {/* 5 Mini Trade-off Bars averaged across decided layers only (hidden when 0 decided) */}
                    {stackProfile.scorecard && stackProfile.decidedCount > 0 && (
                      <div
                        data-inspector-ui="stack-tradeoff-bars"
                        className="space-y-1.5 rounded-lg border border-slate-200/80 bg-white/90 p-2 dark:border-slate-800 dark:bg-slate-950/55"
                      >
                        {STACK_SCORECARD_BARS.map((metric) => {
                          const raw = stackProfile.scorecard![metric.key];
                          const clamped = Math.max(0, Math.min(5, raw));
                          const pct = (clamped / 5) * 100;
                          return (
                            <div
                              key={metric.key}
                              className="grid grid-cols-[62px_1fr_26px] items-center gap-2 text-[10px]"
                            >
                              <span className="truncate font-mono font-semibold text-slate-600 dark:text-slate-300">
                                {metric.label}
                              </span>
                              <div className="h-1.5 overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{
                                    width: `${pct.toFixed(1)}%`,
                                    backgroundColor: metric.color,
                                  }}
                                />
                              </div>
                              <span className="text-right font-mono text-[9.5px] font-bold tabular-nums text-slate-700 dark:text-slate-200">
                                {clamped.toFixed(1)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* All Stack Layers (decided choice or Undecided; click opens Stack Builder at that layer) */}
                    {orderedStackLayers.length > 0 && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <span>
                            Stack Layers ({stackProfile.decidedCount}/{stackProfile.totalLayers})
                          </span>
                          <span className="font-normal normal-case tracking-normal opacity-80">
                            Click layer to edit
                          </span>
                        </div>
                        <div
                          data-inspector-ui="stack-layer-list"
                          className="space-y-1"
                        >
                          {orderedStackLayers.map((layer) => {
                            const chosenOption = selectedOptionByLayerId.get(layer.id) ?? null;
                            const dotColor = STACK_LAYER_GROUP_DOT[layer.layerGroup] ?? '#0284C7';
                            return (
                              <button
                                key={layer.id}
                                type="button"
                                data-stack-layer-row={layer.id}
                                data-stack-layer-state={chosenOption ? 'decided' : 'undecided'}
                                onClick={() => handleOpenStackBuilder(layer.id)}
                                title={
                                  chosenOption
                                    ? `${layer.title}: ${chosenOption.label} — click to edit in Stack Builder`
                                    : `${layer.title}: Undecided — click to choose in Stack Builder`
                                }
                                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2 py-1 text-left text-[10.5px] transition ${
                                  chosenOption
                                    ? 'border-slate-200/90 bg-white hover:border-sky-400 hover:bg-sky-50/70 dark:border-slate-700/90 dark:bg-slate-900 dark:hover:border-sky-500/70 dark:hover:bg-sky-950/35'
                                    : 'border-dashed border-slate-300/80 bg-slate-50/60 hover:border-sky-400 hover:bg-sky-50/50 dark:border-slate-700/75 dark:bg-slate-900/45 dark:hover:border-sky-500/70 dark:hover:bg-sky-950/25'
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-1.5">
                                  {chosenOption ? (
                                    <span
                                      aria-hidden="true"
                                      className="h-2 w-2 shrink-0 rounded-full"
                                      style={{ backgroundColor: dotColor }}
                                    />
                                  ) : (
                                    <span
                                      aria-hidden="true"
                                      className="h-2 w-2 shrink-0 rounded-full border-[1.5px]"
                                      style={{ borderColor: dotColor }}
                                    />
                                  )}
                                  <span className="shrink-0 font-mono text-[9.5px] font-semibold text-slate-600 dark:text-slate-300">
                                    {layer.shortTitle}
                                  </span>
                                </span>
                                <span className="flex min-w-0 items-center gap-1">
                                  {chosenOption ? (
                                    <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                      {chosenOption.shortLabel}
                                    </span>
                                  ) : (
                                    <span className="shrink-0 pr-1 italic text-slate-400 dark:text-slate-500">
                                      Undecided
                                    </span>
                                  )}
                                  <ChevronRight className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500" />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Controls: Dim/Hide + Edit stack + Full Atlas */}
                    <div className="space-y-1.5 border-t border-slate-200/80 pt-2 dark:border-slate-800">
                      {onSetStackDisplayMode && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Bypassed Blocks
                          </span>
                          <div
                            role="group"
                            aria-label="Bypassed display mode"
                            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 font-mono text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950"
                          >
                            <button
                              type="button"
                              aria-pressed={effectiveStackDisplayMode === 'dim-bypassed'}
                              onClick={() => onSetStackDisplayMode('dim-bypassed')}
                              className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 transition ${
                                effectiveStackDisplayMode === 'dim-bypassed'
                                  ? 'bg-[#0284C7] text-white shadow-2xs'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                              }`}
                            >
                              <Eye className="h-2.5 w-2.5" />
                              <span>Dim</span>
                            </button>
                            <button
                              type="button"
                              aria-pressed={effectiveStackDisplayMode === 'hide-bypassed'}
                              onClick={() => onSetStackDisplayMode('hide-bypassed')}
                              className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 transition ${
                                effectiveStackDisplayMode === 'hide-bypassed'
                                  ? 'bg-[#0284C7] text-white shadow-2xs'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                              }`}
                            >
                              <EyeOff className="h-2.5 w-2.5" />
                              <span>Hide</span>
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        {hasStackBuilderOpener && (
                          <button
                            type="button"
                            data-inspector-ui="customize-stack-btn"
                            onClick={() => handleOpenStackBuilder()}
                            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0284C7] px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs transition hover:bg-sky-700"
                          >
                            <SlidersHorizontal className="h-3 w-3 shrink-0" />
                            <span>Edit stack</span>
                          </button>
                        )}

                        {(onGoFullAtlas || onResetToShowAll || onSetStackDisplayMode) && (
                          <button
                            type="button"
                            data-inspector-ui="inspector-full-atlas-btn"
                            onClick={handleGoFullAtlas}
                            className="inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-sky-400 hover:bg-sky-50 hover:text-sky-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-slate-800"
                          >
                            Full Atlas
                          </button>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* 4-Team Specialized 3D Engineering Labs Launcher */}
                  {orderedWorkbenches.length > 0 && onOpenWorkbench && (
                    <section
                      data-inspector-card="overview-engineering-labs"
                      className="space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <FlaskConical className="h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" />
                          <span>4-Team Engineering Labs</span>
                        </h3>
                        <span className="font-mono text-[9.5px] tabular-nums text-slate-400 dark:text-slate-500">
                          {orderedWorkbenches.length} labs
                        </span>
                      </div>
                      <div className="space-y-1">
                        {orderedWorkbenches.map((wb) => {
                          const pStyle = WORKBENCH_PERSONA_STYLE[wb.teamPersona];
                          const Icon = pStyle.Icon;
                          return (
                            <button
                              key={wb.id}
                              type="button"
                              data-overview-lab-btn={wb.id}
                              onClick={() => onOpenWorkbench(wb.id)}
                              className="group flex w-full cursor-pointer items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-2.5 py-2 text-left transition-colors hover:border-blue-400/80 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900/75 dark:hover:border-blue-500/70 dark:hover:bg-blue-950/30"
                            >
                              <span
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200/80 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
                                style={{ color: pStyle.color }}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate font-display text-xs font-semibold text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
                                    {wb.shortTitle}
                                  </span>
                                  <span
                                    className={`shrink-0 rounded border px-1 py-0.2 font-mono text-[8.5px] font-bold uppercase ${pStyle.pillClass}`}
                                  >
                                    {wb.teamLabel}
                                  </span>
                                </div>
                                <p className="mt-0.5 line-clamp-1 text-[10.5px] text-slate-500 dark:text-slate-400">
                                  {wb.tagline}
                                </p>
                              </div>
                              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Badge-Highlighted Recommended Flows for this Stack */}
                  {onStartFlow && stackOverviewData.recommendedFlows.length > 0 && (
                    <section
                      data-inspector-card="stack-recommended-flows"
                      className="space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <Play className="h-3 w-3 shrink-0" />
                          <span>Recommended Flows</span>
                        </h3>
                        <span className="font-mono text-[9.5px] tabular-nums text-slate-400 dark:text-slate-500">
                          {stackOverviewData.recommendedFlows.filter((f) => f.isRecommended).length} matched · {stackOverviewData.totalFlows} total
                        </span>
                      </div>

                      <div className="space-y-1">
                        {stackOverviewData.recommendedFlows.map((item) => {
                          const touchedDots = item.domainIds
                            .map((id) => entityById.get(id))
                            .filter((e): e is Entity => Boolean(e))
                            .slice(0, 4);
                          return (
                            <button
                              key={item.flow.id}
                              type="button"
                              data-recommended-flow={item.isRecommended ? 'true' : undefined}
                              onClick={() => onStartFlow(item.flow.id)}
                              title={item.flow.summary || item.flow.title}
                              className={`group flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                item.isRecommended
                                  ? 'border-sky-300/80 bg-sky-50/45 hover:border-sky-500 hover:bg-sky-50 dark:border-sky-500/40 dark:bg-sky-950/25 dark:hover:border-sky-400 dark:hover:bg-sky-950/45'
                                  : 'border-slate-200/90 bg-white hover:border-blue-400/80 hover:bg-blue-50/45 dark:border-slate-800 dark:bg-slate-900/75 dark:hover:border-blue-500/70 dark:hover:bg-blue-950/30'
                              }`}
                            >
                              <span
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors ${
                                  item.isRecommended
                                    ? 'bg-sky-600 text-white group-hover:bg-sky-700'
                                    : 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white dark:bg-blue-950/60 dark:text-blue-400 dark:group-hover:bg-blue-500 dark:group-hover:text-white'
                                }`}
                              >
                                <Play className="h-3 w-3 translate-x-[0.5px] fill-current" />
                              </span>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate font-display text-xs font-semibold text-slate-900 transition-colors group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
                                    {item.flow.title}
                                  </span>
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                  {item.isRecommended && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1 py-0.2 font-mono text-[8.5px] font-bold uppercase tracking-wider text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                      <Sparkles className="h-2.5 w-2.5" />
                                      <span>Recommended</span>
                                    </span>
                                  )}
                                  {touchedDots.length > 0 && (
                                    <span className="flex items-center gap-0.5" aria-hidden>
                                      {touchedDots.map((ent) => (
                                        <span
                                          key={ent.id}
                                          className="h-1.5 w-1.5 rounded-full"
                                          style={{ backgroundColor: ent.zoneColor }}
                                        />
                                      ))}
                                    </span>
                                  )}
                                  {item.flow.domain && (
                                    <span className="truncate font-mono text-[9.5px] text-slate-500 dark:text-slate-400">
                                      {item.flow.domain}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {item.stepCount} {item.stepCount === 1 ? 'step' : 'steps'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Synced Subsystem Directory (mutes bypassed domains in Dim; hides bypassed root domains in Hide) */}
                  {stackOverviewData.visibleDomains.length > 0 && (
                    <section
                      data-inspector-card="stack-subsystem-directory"
                      className="space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <Layers className="h-3 w-3 shrink-0" />
                          <span>Subsystem Directory</span>
                        </h3>
                        <span className="font-mono text-[9.5px] text-slate-400 dark:text-slate-500">
                          {isStackHideMode ? 'Active only' : 'Synced with stack'}
                        </span>
                      </div>

                      {(() => {
                        const renderDomainRow = (
                          d: (typeof stackOverviewData.visibleDomains)[number],
                        ) => {
                          const badge = getDirectoryLayerBadgeMeta(d.entity);
                          const label = d.entity.shortLabel || d.entity.name;
                          const isFloatingLayer = (d.entity.elevationTier ?? 0) >= 1;
                          const countDisplay = isStackHideMode
                            ? `${d.activeDescendantCount}`
                            : d.isBypassed
                              ? `0/${d.descendantCount}`
                              : d.activeDescendantCount < d.descendantCount
                                ? `${d.activeDescendantCount}/${d.descendantCount}`
                                : `${d.descendantCount}`;
                          return (
                            <div
                              key={d.entity.id}
                              data-directory-domain={d.entity.id}
                              data-directory-bypassed={d.isBypassed ? 'true' : undefined}
                              className={`group flex items-center gap-1 rounded-lg border transition-colors ${
                                d.isBypassed
                                  ? 'border-dashed border-slate-300/80 bg-slate-50/50 opacity-55 hover:border-amber-400/80 hover:opacity-90 dark:border-slate-700/80 dark:bg-slate-900/40'
                                  : isFloatingLayer
                                    ? 'border-dashed border-slate-300/90 bg-slate-50/60 hover:border-blue-400/80 hover:bg-blue-50/35 dark:border-slate-700/90 dark:bg-slate-900/50 dark:hover:border-blue-500/70 dark:hover:bg-blue-950/25'
                                    : 'border-slate-200/90 bg-white hover:border-blue-400/80 hover:bg-blue-50/35 dark:border-slate-800 dark:bg-slate-900/75 dark:hover:border-blue-500/70 dark:hover:bg-blue-950/25'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleInspectEntity(d.entity.id)}
                                title={
                                  d.bypassReason
                                    ? `${d.entity.name} — Bypassed: ${d.bypassReason}`
                                    : `${d.entity.name} — click to select & inspect`
                                }
                                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-l-lg px-2.5 py-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                              >
                                <span
                                  aria-hidden
                                  className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/15"
                                  style={{
                                    backgroundColor: d.isBypassed ? '#94A3B8' : d.entity.zoneColor,
                                  }}
                                />
                                <span
                                  className={`min-w-0 flex-1 truncate font-display text-xs font-semibold transition-colors ${
                                    d.isBypassed
                                      ? 'text-slate-500 dark:text-slate-400'
                                      : 'text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300'
                                  }`}
                                >
                                  {label}
                                </span>
                                {d.isBypassed ? (
                                  <span className="shrink-0 rounded border border-amber-500/40 bg-amber-500/12 px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                                    BYPASSED
                                  </span>
                                ) : (
                                  <span
                                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-wider ${badge.className}`}
                                  >
                                    {badge.label}
                                  </span>
                                )}
                                <span
                                  className="shrink-0 font-mono text-[10px] font-medium tabular-nums text-slate-400 dark:text-slate-500"
                                  title={`${d.activeDescendantCount} active of ${d.descendantCount} sub-components`}
                                >
                                  {countDisplay}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onDrillDown(d.entity.id)}
                                aria-label={`Drill into ${d.entity.name}`}
                                title={`Drill into ${label}`}
                                className="mr-1 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-transparent text-slate-400 transition-all hover:border-blue-600 hover:bg-blue-600 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 group-hover:border-slate-200/90 group-hover:text-blue-600 dark:text-slate-500 dark:group-hover:border-slate-700 dark:group-hover:text-blue-400 dark:hover:border-blue-500 dark:hover:bg-blue-500 dark:hover:text-white"
                              >
                                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                              </button>
                            </div>
                          );
                        };

                        if (!stackOverviewData.hasElevationGroups) {
                          return (
                            <div className="space-y-1">
                              {stackOverviewData.visibleDomains.map(renderDomainRow)}
                            </div>
                          );
                        }

                        return (
                          <div className="space-y-2.5">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between px-0.5">
                                <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                  PHYSICAL HARDWARE (Z=0)
                                </span>
                                <span className="font-mono text-[9px] tabular-nums text-slate-400 dark:text-slate-500">
                                  {stackOverviewData.physicalDomains.length}
                                </span>
                              </div>
                              {stackOverviewData.physicalDomains.map(renderDomainRow)}
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between px-0.5">
                                <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                                  PROTOCOL, LOGICAL &amp; SPEC LAYERS (Z+1 / Z+2)
                                </span>
                                <span className="font-mono text-[9px] tabular-nums text-slate-400 dark:text-slate-500">
                                  {stackOverviewData.elevatedDomains.length}
                                </span>
                              </div>
                              {stackOverviewData.elevatedDomains.map(renderDomainRow)}
                            </div>
                          </div>
                        );
                      })()}
                    </section>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* 4-Team Specialized 3D Engineering Labs Launcher (Full Atlas Overview) */}
                  {orderedWorkbenches.length > 0 && onOpenWorkbench && (
                    <section
                      data-inspector-card="overview-engineering-labs"
                      className="space-y-2 rounded-xl border border-blue-500/25 bg-gradient-to-b from-blue-50/70 to-slate-50/75 p-3 dark:border-blue-400/25 dark:from-blue-950/30 dark:to-slate-900/75"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                          <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                          <span>4-Team Engineering Labs</span>
                        </h3>
                        <span className="font-mono text-[9.5px] tabular-nums text-slate-500 dark:text-slate-400">
                          {orderedWorkbenches.length} specialized
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {orderedWorkbenches.map((wb) => {
                          const pStyle = WORKBENCH_PERSONA_STYLE[wb.teamPersona];
                          const Icon = pStyle.Icon;
                          return (
                            <button
                              key={wb.id}
                              type="button"
                              data-overview-lab-btn={wb.id}
                              onClick={() => onOpenWorkbench(wb.id)}
                              className="group flex w-full cursor-pointer items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-2.5 py-2 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/45 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-blue-500/70 dark:hover:bg-blue-950/35"
                            >
                              <span
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200/80 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
                                style={{ color: pStyle.color }}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate font-display text-xs font-semibold text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
                                    {wb.shortTitle}
                                  </span>
                                  <span
                                    className={`shrink-0 rounded border px-1 py-0.2 font-mono text-[8.5px] font-bold uppercase ${pStyle.pillClass}`}
                                  >
                                    {wb.teamLabel}
                                  </span>
                                </div>
                                <p className="mt-0.5 line-clamp-1 text-[10.5px] text-slate-500 dark:text-slate-400">
                                  {wb.tagline}
                                </p>
                              </div>
                              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  <OverviewPanel
                    entities={entities}
                    buses={buses}
                    flows={flows}
                    title={appTitle}
                    description={appDescription}
                    onSelectEntity={handleInspectEntity}
                    onDrillIn={onDrillDown}
                    onSelectBus={(busId) => handleInspectBus(busId, true)}
                    onStartFlow={onStartFlow}
                  />
                </div>
              ))}

            {/* Step Narrative Mode */}
            {effectiveMode === 'step' && activeFlow && currentStep && (
              <>
                <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        data-inspector-step-badge="true"
                        className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-white"
                      >
                        {stepNumbering.isOnPath
                          ? `STEP ${stepNumbering.displayNumber}/${stepNumbering.totalSteps}`
                          : `OFF-PATH · ${stepNumbering.totalSteps} ON-PATH`}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {activeFlow.domain}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleInspectEntity(currentStep.focusEntityId)}
                      className="inline-flex items-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-300"
                    >
                      <Layers className="h-3 w-3" />
                      <span>
                        {entityById.get(currentStep.focusEntityId)?.shortLabel ??
                          currentStep.focusEntityId}
                      </span>
                    </button>
                  </div>

                  <div>
                    <h2 className="font-display text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                      <SpecRichText
                        text={currentStep.title}
                        contextEntityId={currentStep.focusEntityId}
                      />
                    </h2>
                    {stepFocusLocation && (
                      <div
                        data-inspector-step-location="true"
                        className="mt-1 flex flex-wrap items-center gap-1 font-mono text-[10px] text-slate-500 dark:text-slate-400"
                      >
                        <MapPin className="h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" />
                        {stepFocusLocation.locationPath.map((seg, idx) => (
                          <Fragment key={seg.id}>
                            {idx > 0 && <span className="opacity-55">›</span>}
                            <button
                              type="button"
                              onClick={() => handleFollowPeer(seg.id)}
                              title={`Jump to L${seg.level} ${seg.name}`}
                              className="cursor-pointer rounded px-1 py-0.2 transition hover:bg-blue-500/10 hover:text-blue-700 dark:hover:text-blue-300"
                            >
                              <span className="mr-0.5 font-bold opacity-75">L{seg.level}</span>
                              <span>{seg.shortLabel}</span>
                            </button>
                          </Fragment>
                        ))}
                      </div>
                    )}
                    <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      <SpecRichText
                        text={currentStep.explanation}
                        contextEntityId={currentStep.focusEntityId}
                      />
                    </p>
                  </div>

                  {/* Compact Active Interconnects Chip Row */}
                  {currentStep.activeLinkIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 border-t border-slate-200/80 pt-2 dark:border-slate-800">
                      <span className="mr-0.5 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <Cable className="h-3 w-3" />
                        <span>Links:</span>
                      </span>
                      {currentStep.activeLinkIds.map((linkId) => {
                        const bus = busById.get(linkId);
                        if (!bus) return null;
                        return (
                          <button
                            key={bus.id}
                            type="button"
                            onClick={() => handleInspectBus(bus.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-800 transition-colors hover:border-blue-400 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500"
                          >
                            <Link2
                              className="h-2.5 w-2.5 shrink-0"
                              style={{ color: planeColor(bus.plane) }}
                            />
                            <span className="font-mono font-semibold">
                              {bus.interconnectType ?? bus.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    <BookOpen className="h-3 w-3 shrink-0" />
                    <span className="min-w-0 flex-1 truncate" title={currentStep.sourceCitation}>
                      {currentStep.sourceCitation}
                    </span>
                    <CopyButton text={currentStep.sourceCitation} />
                  </div>
                </section>

                {/* Live State Micro-View placed ABOVE Conditional Branches so it stays above the 900px fold */}
                {resolvedVisual.visual && visualTargetEntity && (
                  <section className="space-y-1.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Live State Micro-View &bull; {visualTargetEntity.shortLabel}
                      </span>
                    </div>
                    {resolvedVisual.isPatchedThisStep && resolvedVisual.activePatchSummary && (
                      <div className="flex items-start gap-2 rounded-lg border border-blue-500/35 bg-blue-500/10 px-2.5 py-1.5 text-[11.5px] text-blue-900 dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-100">
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                        <span className="leading-snug">
                          <SpecRichText
                            text={resolvedVisual.activePatchSummary}
                            contextEntityId={visualTargetEntity.id}
                          />
                        </span>
                      </div>
                    )}
                    <StateVisualRenderer
                      visual={resolvedVisual.visual}
                      title={visualTargetEntity.name}
                      isPatchedThisStep={resolvedVisual.isPatchedThisStep}
                      sourceCitation={visualTargetEntity.sourceCitation}
                      paramValues={paramValues}
                      onParamChange={onParamChange}
                      compact
                    />
                  </section>
                )}

                {/* Conditional Branches */}
                {currentStep.branches.length > 0 && (
                  <section className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                    <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <GitBranch className="h-3 w-3" />
                      <span>Conditional Branches</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {currentStep.branches.map((branch) => (
                        <button
                          key={`${branch.label}:${branch.targetStepId}`}
                          type="button"
                          onClick={() => onJumpToStep(branch.targetStepId)}
                          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-left text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-500/20 dark:text-amber-200"
                        >
                          <CornerDownRight className="h-3 w-3 shrink-0" />
                          <span>{branch.label}</span>
                          <span className="font-mono text-[10px] opacity-80">
                            (
                            <SpecRichText
                              text={branch.condition}
                              contextEntityId={currentStep.focusEntityId}
                              hoverOnly
                            />
                            )
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* Entity Detail Mode */}
            {effectiveMode === 'entity' && selectedEntity && (
              <>
                {/* Bypassed in Current Stack Educational Callout Banner */}
                {selectedEntityBypassReason && stackProfile && (
                  <section
                    data-inspector-card="stack-bypass-banner"
                    role="status"
                    className="space-y-2 rounded-xl border border-amber-500/45 bg-amber-50/90 p-3 dark:border-amber-400/40 dark:bg-amber-950/35"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>Bypassed in Current Stack</span>
                      </div>
                      <span className="font-mono text-[9.5px] font-semibold tabular-nums text-amber-800/85 dark:text-amber-200/85">
                        Custom Stack · {stackProfile.decidedCount}/{stackProfile.totalLayers} decided
                      </span>
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-amber-950 dark:text-amber-100">
                      <SpecRichText
                        text={selectedEntityBypassReason}
                        contextEntityId={selectedEntity.id}
                        hoverOnly
                      />
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {hasStackBuilderOpener && (
                        <button
                          type="button"
                          data-inspector-ui="bypass-edit-stack-btn"
                          data-bypass-layer-id={selectedEntityBypassLayerId}
                          title={
                            selectedEntityBypassLayerId
                              ? `Open Stack Builder at ${stackLayerById.get(selectedEntityBypassLayerId)?.title ?? selectedEntityBypassLayerId}`
                              : 'Open Stack Builder'
                          }
                          onClick={() => handleOpenStackBuilder(selectedEntityBypassLayerId)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-500/50 bg-white px-2 py-1 text-[10.5px] font-semibold text-amber-900 transition hover:bg-amber-100 dark:border-amber-400/40 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-900/40"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          <span>Edit stack</span>
                        </button>
                      )}
                      {(onGoFullAtlas || onResetToShowAll || onSetStackDisplayMode) && (
                        <button
                          type="button"
                          onClick={handleGoFullAtlas}
                          className="inline-flex cursor-pointer items-center rounded-lg bg-amber-600 px-2.5 py-1 text-[10.5px] font-semibold text-white transition hover:bg-amber-700"
                        >
                          Full Atlas
                        </button>
                      )}
                    </div>
                  </section>
                )}

                {/* 1. "WHERE IT LIVES" CARD — Ancestor Chain + Level Badges + Plane/Kind + Physical Anchors + Mini-Tree */}
                {selectedEntityLocation && (
                  <section
                    data-inspector-card="where-it-lives"
                    className="space-y-2 rounded-xl border border-blue-500/25 bg-gradient-to-b from-blue-50/70 to-slate-50/80 p-2.5 dark:border-blue-400/25 dark:from-blue-950/35 dark:to-slate-900/80"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        <Compass className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Where It Lives</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="rounded bg-slate-900/10 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tabular-nums text-slate-700 dark:bg-white/10 dark:text-sky-300">
                          L{selectedEntityLocation.level}
                        </span>
                        <span
                          data-inspector-plane-kind={selectedEntityLocation.planeBadge}
                          className={`rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold ${PLANE_KIND_BADGE_STYLE[selectedEntityLocation.planeBadge]}`}
                        >
                          {selectedEntityLocation.planeLabel}
                        </span>
                      </div>
                    </div>

                    {/* Clickable Ancestor Chain with L1..Ln Badges */}
                    <nav
                      aria-label="Entity location ancestor chain"
                      data-inspector-ui="location-breadcrumbs"
                      className="flex flex-wrap items-center gap-1"
                    >
                      {selectedEntityLocation.locationPath.map((seg, idx) => {
                        const isSelf = seg.id === selectedEntity.id;
                        return (
                          <Fragment key={seg.id}>
                            {idx > 0 && (
                              <ChevronRight
                                aria-hidden="true"
                                className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500"
                              />
                            )}
                            <button
                              type="button"
                              data-location-chip={seg.id}
                              onClick={() => handleFollowPeer(seg.id)}
                              title={`Navigate to L${seg.level} ${seg.name}`}
                              className={`inline-flex max-w-full cursor-pointer items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                                isSelf
                                  ? 'border-blue-500/60 bg-blue-600 text-white shadow-xs hover:bg-blue-700'
                                  : 'border-slate-200/90 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50/70 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:text-blue-300'
                              }`}
                            >
                              <span
                                className={`shrink-0 rounded px-1 py-0.2 font-mono text-[8.5px] font-bold ${
                                  isSelf
                                    ? 'bg-white/20 text-white'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-sky-300'
                                }`}
                              >
                                L{seg.level}
                              </span>
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{
                                  backgroundColor: isSelf ? '#FFFFFF' : seg.zoneColor,
                                }}
                              />
                              <span className="truncate">{seg.shortLabel || seg.name}</span>
                            </button>
                          </Fragment>
                        );
                      })}
                    </nav>

                    {/* "Realized by" Physical Anchors */}
                    {selectedEntityLocation.effectivePhysicalAnchors.length > 0 && (
                      <div
                        data-inspector-ui="physical-anchors"
                        className="space-y-1 border-t border-slate-200/75 pt-1.5 dark:border-slate-800/80"
                      >
                        <div className="flex items-center justify-between gap-1 text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Cpu className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            <span>Realized by</span>
                          </span>
                          {selectedEntityLocation.effectivePhysicalAnchors[0]
                            ?.inheritedFromEntityId && (
                            <span className="font-mono text-[9px] font-normal normal-case opacity-80">
                              via{' '}
                              {entityById.get(
                                selectedEntityLocation.effectivePhysicalAnchors[0]
                                  .inheritedFromEntityId!,
                              )?.shortLabel ?? 'parent'}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {selectedEntityLocation.effectivePhysicalAnchors.map((anchor) => {
                            return (
                              <button
                                key={anchor.id}
                                type="button"
                                data-physical-anchor-chip={anchor.id}
                                onClick={() => handleFollowPeer(anchor.id)}
                                title={`Jump to physical anchor: ${anchor.breadcrumb}`}
                                className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded-md border border-emerald-500/35 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 shadow-2xs transition hover:border-emerald-500 hover:bg-emerald-50 dark:border-emerald-400/35 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                              >
                                <span
                                  aria-hidden="true"
                                  className="h-1.5 w-1.5 shrink-0 rounded-sm"
                                  style={{ backgroundColor: anchor.entity.zoneColor }}
                                />
                                <span className="truncate">
                                  {anchor.entity.shortLabel || anchor.entity.name}
                                </span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-65" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Reverse Realization: logical/SW blocks anchored on this physical hardware */}
                    {realizedByThisBlock.length > 0 && (
                      <div className="space-y-1 border-t border-slate-200/75 pt-2 dark:border-slate-800/80">
                        <div className="flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <Layers className="h-3 w-3 text-violet-600 dark:text-violet-400" />
                          <span>Realizes ({realizedByThisBlock.length})</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {realizedByThisBlock.slice(0, 4).map((hosted) => (
                            <button
                              key={hosted.id}
                              type="button"
                              onClick={() => handleFollowPeer(hosted.id)}
                              title={`Navigate to ${hosted.name}`}
                              className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded-md border border-violet-500/30 bg-white px-1.5 py-0.5 text-[10px] font-medium text-violet-800 transition hover:border-violet-500 hover:bg-violet-50 dark:border-violet-400/30 dark:bg-slate-900 dark:text-violet-300 dark:hover:bg-violet-950/40"
                            >
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: hosted.zoneColor }}
                              />
                              <span className="truncate">
                                {hosted.shortLabel || hosted.name}
                              </span>
                            </button>
                          ))}
                          {realizedByThisBlock.length > 4 && (
                            <span className="self-center font-mono text-[9.5px] text-slate-500 dark:text-slate-400">
                              +{realizedByThisBlock.length - 4} more
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Tiny Interactive Position Mini-Tree */}
                    <div
                      data-inspector-ui="location-minitree"
                      className="border-t border-slate-200/75 pt-1.5 dark:border-slate-800/80"
                    >
                      <button
                        type="button"
                        onClick={() => setMiniTreeOpen((v) => !v)}
                        className="flex w-full cursor-pointer items-center justify-between text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                      >
                        <span className="inline-flex items-center gap-1">
                          {miniTreeOpen ? (
                            <ChevronDown className="h-3 w-3" />
                          ) : (
                            <ChevronRight className="h-3 w-3" />
                          )}
                          <span>Hierarchy Map</span>
                        </span>
                        <span className="font-mono text-[9px] font-normal normal-case">
                          {selectedEntityLocation.siblingIds.length} peer
                          {selectedEntityLocation.siblingIds.length === 1 ? '' : 's'} ·{' '}
                          {selectedEntityLocation.directChildIds.length} child
                          {selectedEntityLocation.directChildIds.length === 1 ? '' : 'ren'}
                        </span>
                      </button>

                      {miniTreeOpen && (
                        <div className="mt-1 space-y-0 rounded-lg border border-slate-200/80 bg-white/85 px-2 py-1.5 font-mono text-[9.5px] leading-tight dark:border-slate-800 dark:bg-slate-950/65">
                          {/* Ancestor rows above self */}
                          {selectedEntityLocation.parentPath.map((seg, idx) => (
                            <button
                              key={`tree-anc-${seg.id}`}
                              type="button"
                              onClick={() => handleFollowPeer(seg.id)}
                              style={{ paddingLeft: `${Math.min(idx, 4) * 10}px` }}
                              className="flex w-full cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-left text-slate-600 transition hover:bg-blue-50/70 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-blue-300"
                            >
                              {idx > 0 && (
                                <span className="shrink-0 text-slate-400 dark:text-slate-600">
                                  └
                                </span>
                              )}
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: seg.zoneColor }}
                              />
                              <span className="shrink-0 text-[9px] font-bold opacity-65">
                                L{seg.level}
                              </span>
                              <span className="truncate">{seg.shortLabel || seg.name}</span>
                            </button>
                          ))}

                          {/* Selected Entity Row ("Here") */}
                          <div
                            style={{
                              paddingLeft: `${Math.min(selectedEntityLocation.parentPath.length, 4) * 10}px`,
                            }}
                            className="flex items-center gap-1.5 rounded-md bg-blue-600/12 px-1.5 py-1 font-semibold text-blue-800 ring-1 ring-inset ring-blue-500/35 dark:bg-blue-500/20 dark:text-blue-200"
                          >
                            {selectedEntityLocation.parentPath.length > 0 && (
                              <span className="shrink-0 text-blue-500">├</span>
                            )}
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 shrink-0 rounded-full ring-2 ring-blue-500/35"
                              style={{ backgroundColor: selectedEntity.zoneColor }}
                            />
                            <span className="shrink-0 text-[9px] font-bold">
                              L{selectedEntityLocation.level}
                            </span>
                            <span className="min-w-0 flex-1 truncate">
                              {selectedEntity.shortLabel || selectedEntity.name}
                            </span>
                            <span className="shrink-0 rounded bg-blue-600 px-1 py-0.2 text-[8.5px] font-bold uppercase text-white">
                              Here
                            </span>
                          </div>

                          {/* Direct children preview beneath self */}
                          {childEntities.slice(0, 3).map((kid, kIdx) => (
                            <button
                              key={`tree-kid-${kid.id}`}
                              type="button"
                              onClick={() => handleFollowPeer(kid.id)}
                              style={{
                                paddingLeft: `${Math.min(selectedEntityLocation.parentPath.length + 1, 5) * 10}px`,
                              }}
                              className="flex w-full cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-left text-slate-600 transition hover:bg-blue-50/70 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-blue-300"
                            >
                              <span className="shrink-0 text-slate-400 dark:text-slate-600">
                                {kIdx === Math.min(childEntities.length, 3) - 1 &&
                                childEntities.length <= 3
                                  ? '└'
                                  : '├'}
                              </span>
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 shrink-0 rounded-sm"
                                style={{ backgroundColor: kid.zoneColor }}
                              />
                              <span className="truncate">{kid.shortLabel || kid.name}</span>
                            </button>
                          ))}
                          {childEntities.length > 3 && (
                            <div
                              style={{
                                paddingLeft: `${Math.min(selectedEntityLocation.parentPath.length + 1, 5) * 10 + 14}px`,
                              }}
                              className="text-[9px] text-slate-400 dark:text-slate-500"
                            >
                              +{childEntities.length - 3} more inside
                            </div>
                          )}

                          {/* Direct siblings beside self */}
                          {selectedEntityLocation.siblingIds.length > 0 && (() => {
                            const shownSibs = showAllSiblings
                              ? selectedEntityLocation.siblingIds
                              : selectedEntityLocation.siblingIds.slice(0, 2);
                            const remainingSibs =
                              selectedEntityLocation.siblingIds.length - shownSibs.length;
                            return (
                              <>
                                {shownSibs.map((sibId) => {
                                  const sib = entityById.get(sibId);
                                  if (!sib) return null;
                                  return (
                                    <button
                                      key={`tree-sib-${sib.id}`}
                                      type="button"
                                      onClick={() => handleFollowPeer(sib.id)}
                                      style={{
                                        paddingLeft: `${Math.min(selectedEntityLocation.parentPath.length, 4) * 10}px`,
                                      }}
                                      className="flex w-full cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-left text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-200"
                                    >
                                      <span className="shrink-0 text-slate-300 dark:text-slate-600">
                                        ·
                                      </span>
                                      <span
                                        aria-hidden="true"
                                        className="h-1.5 w-1.5 shrink-0 rounded-full opacity-75"
                                        style={{ backgroundColor: sib.zoneColor }}
                                      />
                                      <span className="truncate">
                                        {sib.shortLabel || sib.name}
                                      </span>
                                    </button>
                                  );
                                })}
                                {remainingSibs > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setShowAllSiblings(true)}
                                    style={{
                                      paddingLeft: `${Math.min(selectedEntityLocation.parentPath.length, 4) * 10 + 14}px`,
                                    }}
                                    className="cursor-pointer text-[9px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                                  >
                                    +{remainingSibs} more sibling
                                    {remainingSibs === 1 ? '' : 's'}
                                  </button>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* Entity Header + Summary */}
                <section className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: selectedEntity.zoneColor }}
                        />
                        <h2 className="font-display text-[13px] font-semibold leading-snug text-slate-900 dark:text-slate-100">
                          {selectedEntity.name}
                        </h2>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span className="rounded bg-slate-200/80 px-1.5 py-0.2 font-mono text-[9.5px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {selectedEntity.category}
                        </span>
                        {selectedEntity.planeTags.map((plane) => (
                          <span
                            key={plane}
                            className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.2 text-[9.5px] font-medium"
                            title={PLANE_META[plane].description}
                            style={{
                              borderColor: planeTint(plane, 45),
                              backgroundColor: planeTint(plane, 10),
                              color: planeColor(plane),
                            }}
                          >
                            {PLANE_META[plane].label}
                          </span>
                        ))}
                      </div>
                    </div>

                    {childEntities.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onDrillDown(selectedEntity.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-2 py-1 text-[11px] font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
                      >
                        <ZoomIn className="h-3 w-3" />
                        <span>Drill In ({selectedEntityDescendantCount})</span>
                      </button>
                    )}
                  </div>

                  <p className="line-clamp-2 text-[11.5px] leading-snug text-slate-700 dark:text-slate-300">
                    <SpecRichText
                      text={selectedEntity.summary}
                      contextEntityId={selectedEntity.id}
                    />
                  </p>
                </section>

                {/* Specialized 3D Engineering Lab Card (when entity or ancestor/descendant matches anchorEntityIds) */}
                {matchedWorkbenches.length > 0 && onOpenWorkbench && (
                  <section
                    data-inspector-card="specialized-engineering-lab"
                    className="space-y-2 rounded-xl border border-indigo-500/35 bg-gradient-to-br from-indigo-50/85 via-blue-50/70 to-white p-3 shadow-2xs dark:border-indigo-400/35 dark:from-indigo-950/45 dark:via-blue-950/35 dark:to-slate-900/85"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                        <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                        <span>Specialized 3D Engineering Lab</span>
                      </div>
                      {matchedWorkbenches.length > 1 && (
                        <span className="font-mono text-[9.5px] font-semibold tabular-nums text-indigo-600/85 dark:text-indigo-300/85">
                          {matchedWorkbenches.length} matched
                        </span>
                      )}
                    </div>

                    <div className="space-y-2">
                      {matchedWorkbenches.map((wb, idx) => {
                        const pStyle = WORKBENCH_PERSONA_STYLE[wb.teamPersona];
                        const Icon = pStyle.Icon;
                        const isPrimary = idx === 0;
                        return (
                          <div
                            key={wb.id}
                            data-matched-lab-id={wb.id}
                            className={`rounded-lg border p-2.5 ${
                              isPrimary
                                ? 'border-indigo-300/80 bg-white/95 dark:border-indigo-500/40 dark:bg-slate-950/70'
                                : 'border-slate-200/85 bg-white/75 dark:border-slate-800 dark:bg-slate-950/45'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1 space-y-1">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.2 font-mono text-[9px] font-bold uppercase tracking-wider ${pStyle.pillClass}`}
                                >
                                  <Icon className="h-2.5 w-2.5 shrink-0" />
                                  <span>{wb.teamLabel}</span>
                                </span>
                                <h3 className="font-display text-xs font-bold leading-snug text-slate-900 dark:text-slate-100">
                                  {wb.title}
                                </h3>
                                <p className="line-clamp-2 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                                  {wb.tagline}
                                </p>
                              </div>
                            </div>
                            <div className="mt-2 flex justify-end">
                              <button
                                type="button"
                                data-open-lab-btn={wb.id}
                                onClick={() => onOpenWorkbench(wb.id)}
                                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  isPrimary
                                    ? 'bg-indigo-600 text-white shadow-xs hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400'
                                    : 'border border-indigo-500/35 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 dark:border-indigo-400/35 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-950'
                                }`}
                              >
                                <span>Open 3D Lab</span>
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* 2. CONNECTIONS PANEL — All Buses In/Out (incl. Descendants'), Grouped by Destination Domain */}
                <section
                  data-inspector-card="connections-panel"
                  className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <Cable className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      <span>
                        Connections ({entityConnections?.all.length ?? 0})
                      </span>
                    </div>

                    {entityConnections &&
                      entityConnections.outgoing.length > 0 &&
                      entityConnections.incoming.length > 0 && (
                        <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 font-mono text-[9.5px] dark:border-slate-700 dark:bg-slate-950">
                          {(
                            [
                              { id: 'all', label: `All ${entityConnections.all.length}` },
                              { id: 'outbound', label: `Out ${entityConnections.outgoing.length}` },
                              { id: 'inbound', label: `In ${entityConnections.incoming.length}` },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setConnDirFilter(opt.id)}
                              className={`cursor-pointer rounded px-1.5 py-0.5 font-semibold transition ${
                                connDirFilter === opt.id
                                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>

                  {!entityConnections || filteredConnectionGroups.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No external buses cross this block&apos;s boundary.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredConnectionGroups.map((group) => {
                        const isCollapsed = Boolean(
                          collapsedConnDomains[group.remoteRootEntityId],
                        );
                        const domainColor = group.remoteRootEntity.zoneColor || '#0284C7';
                        return (
                          <div
                            key={group.remoteRootEntityId}
                            data-connection-domain={group.remoteRootEntityId}
                            className="overflow-hidden rounded-xl border border-slate-200/90 bg-white/95 dark:border-slate-800 dark:bg-slate-950/55"
                          >
                            {/* Destination Domain Header */}
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedConnDomains((prev) => ({
                                  ...prev,
                                  [group.remoteRootEntityId]: !prev[group.remoteRootEntityId],
                                }))
                              }
                              className="flex w-full cursor-pointer items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/90 px-2.5 py-1.5 text-left transition hover:bg-slate-100/80 dark:border-slate-800/80 dark:bg-slate-900/90 dark:hover:bg-slate-800/80"
                            >
                              <div className="flex min-w-0 items-center gap-1.5">
                                {isCollapsed ? (
                                  <ChevronRight className="h-3 w-3 shrink-0 text-slate-400" />
                                ) : (
                                  <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" />
                                )}
                                <span
                                  aria-hidden="true"
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: domainColor }}
                                />
                                <span className="truncate font-display text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                                  {group.remoteRootEntity.shortLabel ||
                                    group.remoteRootEntity.name}
                                </span>
                              </div>
                              <span className="shrink-0 rounded-full bg-slate-200/80 px-1.5 py-0.2 font-mono text-[9.5px] font-bold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {group.items.length}
                              </span>
                            </button>

                            {!isCollapsed && (
                              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                                {group.items.map((item) => {
                                  const wireFam = resolveWireStyleFamily(item.bus, theme);
                                  const dirKey: PortDirection =
                                    item.direction === 'outbound' ? 'out' : 'in';
                                  const dirColor = DIRECTION_COLORS[dirKey];
                                  const tracePortNum = tracePortNumberByBusId.get(item.bus.id);
                                  const busTitle =
                                    item.bus.interconnectType ?? item.bus.label;
                                  const protoTag = item.bus.protocolLayers[0];
                                  const isFromDescendant =
                                    item.localEntityId !== selectedEntity.id;

                                  return (
                                    <div
                                      key={`${item.direction}:${item.bus.id}`}
                                      data-connection-bus-id={item.bus.id}
                                      className="space-y-1.5 px-2.5 py-2 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-900/60"
                                      style={{
                                        borderLeftWidth: '3px',
                                        borderLeftColor: wireFam.color,
                                      }}
                                    >
                                      {/* Top line: Port # + Direction + Clickable Bus Protocol + Wire Family */}
                                      <div className="flex items-start justify-between gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleInspectBus(item.bus.id)}
                                          title={`Select bus: ${item.bus.label}`}
                                          className="group flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                                        >
                                          {tracePortNum !== undefined && (
                                            <span
                                              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full font-mono text-[9.5px] font-bold tabular-nums text-white"
                                              style={{ backgroundColor: dirColor }}
                                              title={`Canvas Trace Port ${tracePortNum}`}
                                            >
                                              {tracePortNum}
                                            </span>
                                          )}
                                          <span
                                            className="inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.2 font-mono text-[9px] font-bold"
                                            style={{
                                              backgroundColor: hexToRgba(dirColor, 0.14),
                                              color: dirColor,
                                            }}
                                          >
                                            {item.direction === 'outbound' ? (
                                              <ArrowRight className="h-2.5 w-2.5" />
                                            ) : (
                                              <ArrowLeft className="h-2.5 w-2.5" />
                                            )}
                                            <span>
                                              {item.direction === 'outbound' ? 'OUT' : 'IN'}
                                            </span>
                                          </span>
                                          <span className="truncate font-mono text-[11px] font-semibold text-slate-900 group-hover:text-blue-700 group-hover:underline dark:text-slate-100 dark:group-hover:text-blue-300">
                                            <SpecRichText
                                              text={busTitle}
                                              contextEntityId={selectedEntity.id}
                                              hoverOnly
                                            />
                                          </span>
                                        </button>

                                        <span
                                          className="shrink-0 rounded border px-1.5 py-0.2 font-mono text-[8.5px] font-semibold"
                                          style={{
                                            borderColor: hexToRgba(wireFam.color, 0.4),
                                            backgroundColor: hexToRgba(
                                              wireFam.color,
                                              theme === 'dark' ? 0.18 : 0.08,
                                            ),
                                            color:
                                              theme === 'dark' ? '#E2E8F0' : wireFam.color,
                                          }}
                                        >
                                          {wireFam.shortLabel}
                                        </span>
                                      </div>

                                      {/* Far Entity + Protocol/Rate + "Go to other end" Action */}
                                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                                        <div className="min-w-0 flex-1 space-y-0.5">
                                          <div className="flex items-center gap-1 text-[11px]">
                                            <span
                                              aria-hidden="true"
                                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                                              style={{
                                                backgroundColor: item.remoteEntity.zoneColor,
                                              }}
                                            />
                                            <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                                              {item.remoteEntity.shortLabel ||
                                                item.remoteEntity.name}
                                            </span>
                                            <span className="shrink-0 rounded bg-slate-100 px-1 py-0.2 font-mono text-[8.5px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                              L{item.remoteLocation.level}
                                            </span>
                                          </div>
                                          <div className="flex flex-wrap items-center gap-1 font-mono text-[9.5px] text-slate-500 dark:text-slate-400">
                                            {protoTag && (
                                              <span className="truncate max-w-[140px]">
                                                <SpecRichText
                                                  text={protoTag}
                                                  contextEntityId={selectedEntity.id}
                                                />
                                              </span>
                                            )}
                                            {item.bus.bandwidth && (
                                              <span className="tabular-nums text-blue-700 dark:text-blue-300">
                                                · {item.bus.bandwidth}
                                              </span>
                                            )}
                                            {isFromDescendant && (
                                              <span className="rounded bg-slate-100 px-1 py-0.2 text-[9px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                                via{' '}
                                                {item.localEntity.shortLabel ||
                                                  item.localEntity.name}
                                              </span>
                                            )}
                                          </div>
                                          {item.bus.summary && (
                                            <p className="line-clamp-1 text-[10.5px] leading-snug text-slate-500 dark:text-slate-400">
                                              <SpecRichText
                                                text={item.bus.summary}
                                                contextEntityId={selectedEntity.id}
                                              />
                                            </p>
                                          )}
                                        </div>

                                        <button
                                          type="button"
                                          data-connection-goto={item.remoteEntityId}
                                          onClick={() => handleFollowPeer(item.remoteEntityId)}
                                          title={`Go to other end: ${item.remoteLocation.fullBreadcrumb}`}
                                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-blue-500/35 bg-blue-50/90 px-2 py-1 font-mono text-[9.5px] font-semibold text-blue-700 transition hover:border-blue-500 hover:bg-blue-600 hover:text-white dark:border-blue-400/35 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-600 dark:hover:text-white"
                                        >
                                          <span>Go to other end</span>
                                          <ArrowRight className="h-2.5 w-2.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Collapsible Internal Interconnects when inspecting a container block */}
                  {internalInterconnects.length > 0 && (
                    <div className="border-t border-slate-200/80 pt-2 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setInternalLinksOpen((v) => !v)}
                        className="flex w-full cursor-pointer items-center justify-between text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      >
                        <span className="inline-flex items-center gap-1">
                          {internalLinksOpen ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          <span>Internal Interconnects ({internalInterconnects.length})</span>
                        </span>
                      </button>

                      {internalLinksOpen && (
                        <div className="mt-2 space-y-1.5">
                          {internalInterconnects.map((bus) => {
                            const fromEnt = entityById.get(bus.fromEntityId);
                            const toEnt = entityById.get(bus.toEntityId);
                            return (
                              <div
                                key={bus.id}
                                className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-900"
                              >
                                <button
                                  type="button"
                                  onClick={() => handleInspectBus(bus.id)}
                                  className="cursor-pointer font-mono font-semibold text-blue-700 hover:underline dark:text-blue-400"
                                >
                                  {bus.interconnectType ?? bus.label}
                                </button>
                                <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                                  {fromEnt?.shortLabel ?? bus.fromEntityId} ↔{' '}
                                  {toEnt?.shortLabel ?? bus.toEntityId}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Hardware & Protocol Spec Sheet Grid */}
                {selectedEntity.specs && selectedEntity.specs.length > 0 && (
                  <section className="space-y-1.5 rounded-xl border border-slate-200/90 bg-white/90 p-3 dark:border-slate-700/80 dark:bg-slate-950/55">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Cpu className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                      <span>Hardware &amp; Protocol Specs</span>
                    </div>
                    <dl className="grid grid-cols-2 gap-1.5">
                      {selectedEntity.specs.map((spec, idx) => (
                        <div
                          key={`${spec.label}-${idx}`}
                          className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/80"
                        >
                          <dt className="truncate font-mono text-[9px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {spec.label}
                          </dt>
                          <dd className="mt-0.5 break-words font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            <SpecRichText
                              text={spec.value}
                              contextEntityId={selectedEntity.id}
                            />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}

                {/* GOVERNED BY — Clickable Spec Lens Pills */}
                <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Governed By ({selectedEntitySpecs.length})</span>
                    </div>
                    {selectedEntitySpecs.length > 0 && (
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">
                        Click pill for Spec Lens
                      </span>
                    )}
                  </div>

                  {selectedEntitySpecs.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No specification overlay governs this block directly.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedEntitySpecs.map((spec) => {
                        const info = getEntitySpecSummary(spec, selectedEntity.id);
                        return (
                          <div
                            key={spec.id}
                            className="flex items-start gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/90"
                          >
                            <SpecChipButton
                              spec={spec}
                              active={effectiveSpecLensId === spec.id}
                              onClick={() => handleSelectSpecLens(spec.id, true)}
                            />
                            <div className="min-w-0 flex-1 pt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                              {info.sectionRef ? (
                                <span className="font-mono text-[10.5px] font-medium text-slate-800 dark:text-slate-200">
                                  {info.sectionRef}
                                </span>
                              ) : (
                                <span className="text-slate-500 dark:text-slate-400">
                                  {spec.fullName}
                                </span>
                              )}
                              {!info.isDirect && info.subOverlayCount > 0 && (
                                <span className="ml-1.5 rounded bg-slate-100 px-1 py-0.5 font-mono text-[9.5px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                  via {info.subOverlayCount} sub-block
                                  {info.subOverlayCount === 1 ? '' : 's'}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Deep Architectural Notes & Primary Citation */}
                {(selectedEntity.deepDetails || selectedEntity.sourceCitation) && (
                  <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    {selectedEntity.deepDetails && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Architecture Notes
                        </div>
                        <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          <SpecRichText
                            text={selectedEntity.deepDetails}
                            contextEntityId={selectedEntity.id}
                          />
                        </p>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      <BookOpen className="h-3 w-3 shrink-0" />
                      <span className="min-w-0 flex-1 truncate" title={selectedEntity.sourceCitation}>
                        {selectedEntity.sourceCitation}
                      </span>
                      <CopyButton text={selectedEntity.sourceCitation} />
                    </div>
                  </section>
                )}

                {/* "Inside This Block" Explorer */}
                {childEntities.length > 0 && (
                  <section className="space-y-2.5 rounded-xl border border-blue-500/25 bg-gradient-to-b from-blue-50/50 to-white p-3.5 dark:border-blue-400/20 dark:from-blue-950/25 dark:to-slate-900/70">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        <Boxes className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        <span>
                          Inside This Block ({selectedEntityDescendantCount} sub-component
                          {selectedEntityDescendantCount === 1 ? '' : 's'})
                        </span>
                      </div>
                      {selectedEntityDescendantCount > childEntities.length && (
                        <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-blue-700 dark:text-blue-300">
                          {childEntities.length} direct
                        </span>
                      )}
                    </div>

                    <div className="space-y-2">
                      {childEntities.map((child) => {
                        const childDirectCount =
                          (hierarchy.childrenByParent.get(child.id) ?? []).length;
                        const childTotalDescendants =
                          hierarchy.descendantCountById.get(child.id) ?? 0;
                        const childSpecs = child.specs?.slice(0, 2) ?? [];
                        const isChildBypassed = Boolean(
                          isStackFilteringActive && stackProfile?.bypassedEntityIds.has(child.id),
                        );

                        return (
                          <div
                            key={child.id}
                            className={`rounded-xl border p-2.5 shadow-sm transition-colors ${
                              isChildBypassed && isStackDimMode
                                ? 'border-dashed border-slate-300/80 bg-slate-50/60 opacity-65 hover:border-amber-400/80 hover:opacity-95 dark:border-slate-700 dark:bg-slate-900/50'
                                : 'border-slate-200 bg-white hover:border-blue-400/80 dark:border-slate-800 dark:bg-slate-900/85 dark:hover:border-blue-500/70'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => handleInspectEntity(child.id)}
                                className="group flex min-w-0 flex-1 items-start gap-2 text-left"
                              >
                                <span
                                  className="mt-1 h-3 w-3 shrink-0 rounded-sm"
                                  style={{ backgroundColor: child.zoneColor }}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-display text-xs font-semibold text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
                                      {child.name}
                                    </span>
                                    {isChildBypassed && (
                                      <span className="rounded border border-amber-500/40 bg-amber-500/12 px-1 py-0.2 font-mono text-[8.5px] font-bold uppercase text-amber-700 dark:text-amber-300">
                                        Bypassed
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                      {child.category}
                                    </span>
                                    {childTotalDescendants > 0 && (
                                      <span className="inline-flex items-center gap-0.5 rounded border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                                        <Layers className="h-2.5 w-2.5" />
                                        {childTotalDescendants} sub-block
                                        {childTotalDescendants === 1 ? '' : 's'}
                                      </span>
                                    )}
                                    {child.defaultStateVisual && (
                                      <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-800 dark:text-cyan-300">
                                        {child.defaultStateVisual.kind}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            </div>

                            {child.summary && (
                              <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                                <SpecRichText
                                  text={child.summary}
                                  contextEntityId={child.id}
                                />
                              </p>
                            )}

                            {childSpecs.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {childSpecs.map((spec, sIdx) => (
                                  <span
                                    key={`${child.id}-spec-${sIdx}`}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200/90 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200"
                                  >
                                    <span className="text-slate-500 dark:text-slate-400">
                                      {spec.label}:
                                    </span>
                                    <span className="font-semibold">{spec.value}</span>
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800/80">
                              <button
                                type="button"
                                onClick={() => handleInspectEntity(child.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Eye className="h-3 w-3" />
                                <span>Inspect</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (childDirectCount > 0) {
                                    onDrillDown(child.id);
                                    handleInspectEntity(child.id);
                                  } else {
                                    onDrillDown(selectedEntity.id);
                                    handleInspectEntity(child.id);
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-blue-700"
                              >
                                <ZoomIn className="h-3 w-3" />
                                <span>Drill Inside</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* Rich Interconnect / Bus Architecture Sheet */}
            {effectiveMode === 'bus' && selectedBus && (
              <>
                {selectedBusBypassReason && stackProfile && (
                  <section
                    data-inspector-card="stack-bypass-banner"
                    role="status"
                    className="space-y-2 rounded-xl border border-amber-500/45 bg-amber-50/90 p-3 dark:border-amber-400/40 dark:bg-amber-950/35"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>Bypassed in Current Stack</span>
                      </div>
                      <span className="font-mono text-[9.5px] font-semibold tabular-nums text-amber-800/85 dark:text-amber-200/85">
                        Custom Stack · {stackProfile.decidedCount}/{stackProfile.totalLayers} decided
                      </span>
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-amber-950 dark:text-amber-100">
                      <SpecRichText text={selectedBusBypassReason} hoverOnly />
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {hasStackBuilderOpener && (
                        <button
                          type="button"
                          data-inspector-ui="bypass-edit-stack-btn"
                          data-bypass-layer-id={selectedBusBypassLayerId}
                          title={
                            selectedBusBypassLayerId
                              ? `Open Stack Builder at ${stackLayerById.get(selectedBusBypassLayerId)?.title ?? selectedBusBypassLayerId}`
                              : 'Open Stack Builder'
                          }
                          onClick={() => handleOpenStackBuilder(selectedBusBypassLayerId)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-500/50 bg-white px-2 py-1 text-[10.5px] font-semibold text-amber-900 transition hover:bg-amber-100 dark:border-amber-400/40 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-900/40"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          <span>Edit stack</span>
                        </button>
                      )}
                      {(onGoFullAtlas || onResetToShowAll || onSetStackDisplayMode) && (
                        <button
                          type="button"
                          onClick={handleGoFullAtlas}
                          className="inline-flex cursor-pointer items-center rounded-lg bg-amber-600 px-2.5 py-1 text-[10.5px] font-semibold text-white transition hover:bg-amber-700"
                        >
                          Full Atlas
                        </button>
                      )}
                    </div>
                  </section>
                )}

                <section className="space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  {/* Header */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <Cable
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: planeColor(selectedBus.plane) }}
                        />
                        <span>Interconnect Architecture Sheet</span>
                      </div>
                      <h2 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                        {selectedBus.interconnectType ?? selectedBus.label}
                      </h2>
                      {selectedBus.interconnectType &&
                        selectedBus.label !== selectedBus.interconnectType && (
                          <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                            {selectedBus.label}
                          </p>
                        )}
                    </div>

                    <span
                      className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                      title={PLANE_META[selectedBus.plane].description}
                      style={{
                        borderColor: planeTint(selectedBus.plane, 45),
                        backgroundColor: planeTint(selectedBus.plane, 10),
                        color: planeColor(selectedBus.plane),
                      }}
                    >
                      {PLANE_META[selectedBus.plane].label}
                    </span>
                  </div>

                  {/* Interconnect Technical Spec Sheet Grid */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200/90 bg-white/90 p-2.5 dark:border-slate-700/80 dark:bg-slate-950/55">
                    <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/80">
                      <div className="font-mono text-[9px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Interconnect Type
                      </div>
                      <div className="mt-0.5 break-words font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {selectedBus.interconnectType ?? selectedBus.label}
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/80">
                      <div className="font-mono text-[9px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Physical Medium
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {selectedBusMediumMeta ? (
                          <span
                            className={`inline-block rounded border px-1.5 py-0.5 text-[10px] ${selectedBusMediumMeta.badgeClass}`}
                          >
                            {selectedBusMediumMeta.label}
                          </span>
                        ) : (
                          PLANE_META[selectedBus.plane].label
                        )}
                      </div>
                    </div>

                    {selectedBus.bandwidth && (
                      <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/80">
                        <div className="font-mono text-[9px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Bandwidth / Rate
                        </div>
                        <div className="mt-0.5 break-words font-mono text-[11px] font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                          {selectedBus.bandwidth}
                        </div>
                      </div>
                    )}

                    {selectedBus.lanesOrWidth && (
                      <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/80">
                        <div className="font-mono text-[9px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Lanes / Bus Width
                        </div>
                        <div className="mt-0.5 break-words font-mono text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                          {selectedBus.lanesOrWidth}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* From -> To Hardware Endpoints Card (clickable peer jump links) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <span>Connected Endpoints</span>
                      <span className="font-normal normal-case text-slate-400">
                        Click to jump &amp; focus
                      </span>
                    </div>
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                      {[
                        { role: 'From', id: selectedBus.fromEntityId },
                        { role: 'To', id: selectedBus.toEntityId },
                      ].map((ep, idx) => {
                        const ent = entityById.get(ep.id);
                        const epLoc = getEntityLocation(graphIndex, ep.id);
                        const card = (
                          <button
                            type="button"
                            onClick={() => handleFollowPeer(ep.id)}
                            title={epLoc ? `Jump to ${epLoc.fullBreadcrumb}` : undefined}
                            className="flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                                {ep.role}
                              </span>
                              {epLoc && (
                                <span className="rounded bg-slate-100 px-1 py-0.2 font-mono text-[8.5px] font-bold text-slate-500 dark:bg-slate-800 dark:text-sky-300">
                                  L{epLoc.level}
                                </span>
                              )}
                            </div>
                            <span className="flex min-w-0 items-center gap-1.5">
                              {ent && (
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-sm"
                                  style={{ backgroundColor: ent.zoneColor }}
                                />
                              )}
                              <span className="truncate font-display text-xs font-semibold text-blue-700 dark:text-blue-400">
                                {ent?.shortLabel ?? ent?.name ?? ep.id}
                              </span>
                            </span>
                            <span className="truncate font-mono text-[9.5px] text-slate-500 dark:text-slate-400">
                              {epLoc?.parentBreadcrumb || ent?.category || 'Block'}
                            </span>
                          </button>
                        );

                        return (
                          <Fragment key={`${ep.role}:${ep.id}`}>
                            {card}
                            {idx === 0 && (
                              <div
                                className="flex h-7 w-7 items-center justify-center rounded-full border"
                                style={{
                                  borderColor: planeTint(selectedBus.plane, 45),
                                  backgroundColor: planeTint(selectedBus.plane, 12),
                                  color: planeColor(selectedBus.plane),
                                }}
                              >
                                <ArrowRight className="h-3.5 w-3.5" />
                              </div>
                            )}
                          </Fragment>
                        );
                      })}
                    </div>
                  </div>

                  {/* Governing Spec Lens Pills on Bus */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Sparkles className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                      <span>Governing Specs ({selectedBusSpecs.length})</span>
                    </div>
                    {selectedBusSpecs.length === 0 ? (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        No specification overlay linked directly to this bus.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedBusSpecs.map((sp) => (
                          <SpecChipButton
                            key={sp.id}
                            spec={sp}
                            active={effectiveSpecLensId === sp.id}
                            onClick={() => handleSelectSpecLens(sp.id, true)}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Summary */}
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    <SpecRichText text={selectedBus.summary} />
                  </p>

                  {/* Visual OSI / Protocol Layer Stack */}
                  {selectedBus.protocolLayers.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <span className="flex items-center gap-1">
                          <Layers className="h-3 w-3" />
                          <span>Protocol Layer Stack ({selectedBus.protocolLayers.length})</span>
                        </span>
                        <span className="font-mono text-[9px] font-normal">Upper &rarr; Physical</span>
                      </div>
                      <div className="space-y-1">
                        {selectedBus.protocolLayers.map((layer, idx) => {
                          const layerNum = selectedBus.protocolLayers.length - idx;
                          return (
                            <div
                              key={`${layer}-${idx}`}
                              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/70"
                              style={{
                                borderLeftWidth: '3px',
                                borderLeftColor: planeColor(selectedBus.plane),
                              }}
                            >
                              <span
                                className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                                style={{
                                  backgroundColor: planeTint(selectedBus.plane, 12),
                                  color: planeColor(selectedBus.plane),
                                }}
                              >
                                L{layerNum}
                              </span>
                              <span className="min-w-0 flex-1 break-words font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200">
                                <SpecRichText text={layer} />
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 pt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    <BookOpen className="h-3 w-3 shrink-0" />
                    <span className="min-w-0 flex-1 truncate" title={selectedBus.sourceCitation}>
                      {selectedBus.sourceCitation}
                    </span>
                    <CopyButton text={selectedBus.sourceCitation} />
                  </div>
                </section>

                {/* Flows Traversing This Interconnect */}
                {busTraversingFlows.length > 0 && (
                  <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <Play className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                      <span>Flows Traversing This Interconnect ({busTraversingFlows.length})</span>
                    </div>
                    <div className="space-y-1.5">
                      {busTraversingFlows.map(({ flow, activeStepCount, firstStepNumber }) => (
                        <button
                          key={flow.id}
                          type="button"
                          disabled={!onStartFlow}
                          onClick={() => onStartFlow?.(flow.id)}
                          className="group flex w-full items-start justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/50 disabled:cursor-default dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500 dark:hover:bg-blue-950/30"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-display text-xs font-semibold text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
                              {flow.title}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {flow.domain}
                              </span>
                              <span className="rounded bg-blue-500/10 px-1.5 py-0.5 font-mono font-medium tabular-nums text-blue-700 dark:text-blue-300">
                                {activeStepCount}/{flow.steps.length} step
                                {activeStepCount === 1 ? '' : 's'} (from step {firstStepNumber})
                              </span>
                            </div>
                          </div>
                          {onStartFlow && (
                            <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white transition-colors group-hover:bg-blue-700">
                              <Play className="h-2.5 w-2.5" />
                              <span>Launch</span>
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* Embedded Live StateVisualRenderer (Entity mode; Step mode renders it above branches) */}
            {effectiveMode !== 'step' && resolvedVisual.visual && visualTargetEntity && (
              <section className="space-y-1.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Live State Micro-View &bull; {visualTargetEntity.shortLabel}
                  </span>
                </div>
                {resolvedVisual.isPatchedThisStep && resolvedVisual.activePatchSummary && (
                  <div className="flex items-start gap-2 rounded-lg border border-blue-500/35 bg-blue-500/10 px-2.5 py-1.5 text-[11.5px] text-blue-900 dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-100">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                    <span className="leading-snug">
                      <SpecRichText
                        text={resolvedVisual.activePatchSummary}
                        contextEntityId={visualTargetEntity.id}
                      />
                    </span>
                  </div>
                )}
                <StateVisualRenderer
                  visual={resolvedVisual.visual}
                  title={visualTargetEntity.name}
                  isPatchedThisStep={resolvedVisual.isPatchedThisStep}
                  sourceCitation={visualTargetEntity.sourceCitation}
                  paramValues={paramValues}
                  onParamChange={onParamChange}
                  compact
                />
              </section>
            )}

            {/* Auto-grouped Dynamic Spec Tabs */}
            {groupedSpecTabs.length > 0 && (
              <section className="space-y-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Specification Overlays ({groupedSpecTabs.length})
                </div>

                {/* Tab Bar */}
                <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2 dark:border-slate-800">
                  {groupedSpecTabs.map((tab) => {
                    const isActive = activeTabData?.specName === tab.specName;
                    return (
                      <button
                        key={tab.specName}
                        type="button"
                        onClick={() => setActiveSpecTab(tab.specName)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                          isActive
                            ? 'bg-slate-900 text-white shadow-sm dark:bg-blue-600 dark:text-white'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        {tab.specName}
                      </button>
                    );
                  })}
                </div>

                {/* Active Spec Tab Panels */}
                {activeTabData && (
                  <div className="space-y-3">
                    {activeTabData.overlays.map((overlay, idx) => (
                      <div
                        key={`${overlay.specName}-${overlay.sectionRef}-${idx}`}
                        className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/80"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="min-w-0 break-words font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            <SpecRichText
                              text={overlay.sectionRef}
                              contextEntityId={overlayContextEntityId}
                            />
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                              REQ_BADGE_STYLE[overlay.requirementLevel]
                            }`}
                          >
                            {overlay.requirementLevel}
                          </span>
                        </div>

                        {overlay.fieldsOrRegisters.length > 0 && (
                          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                            <table className="w-full border-collapse text-left text-[11px]">
                              <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                                  <th className="px-2 py-1.5">Name</th>
                                  <th className="px-2 py-1.5">Offset</th>
                                  <th className="px-2 py-1.5">Bits</th>
                                  <th className="px-2 py-1.5">Value</th>
                                  <th className="px-2 py-1.5">Description</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {overlay.fieldsOrRegisters.map((field, fIdx) => (
                                  <tr
                                    key={`${field.name}-${fIdx}`}
                                    className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                                  >
                                    <td className="px-2 py-1.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                                      <SpecRichText
                                        text={field.name}
                                        contextEntityId={overlayContextEntityId}
                                      />
                                    </td>
                                    <td className="px-2 py-1.5 font-mono tabular-nums text-blue-700 dark:text-blue-300">
                                      {field.offset ?? '—'}
                                    </td>
                                    <td className="px-2 py-1.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                      {field.bits ?? field.size ?? '—'}
                                    </td>
                                    <td className="px-2 py-1.5 font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                                      {field.value ?? field.access ?? '—'}
                                    </td>
                                    <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">
                                      <SpecRichText
                                        text={field.description}
                                        contextEntityId={overlayContextEntityId}
                                      />
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {overlay.notes && (
                          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                            <SpecRichText
                              text={overlay.notes}
                              contextEntityId={overlayContextEntityId}
                            />
                          </p>
                        )}

                        <div className="flex items-start gap-1.5 border-t border-slate-100 pt-2 font-mono text-[10px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          <BookOpen className="mt-0.5 h-3 w-3 shrink-0" />
                          <span className="min-w-0 flex-1 break-words">{overlay.sourceCitation}</span>
                          <CopyButton
                            text={`${overlay.specName}, ${overlay.sectionRef} — ${overlay.sourceCitation}`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {/* ==================== TAB 2: SPEC LENS ==================== */}
        {effectiveTab === 'spec' && (
          <>
            {!activeSpecEntry ? (
              <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Pick a Specification Lens</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Choose any specification below or in the Spec Lens bar above. Every block and
                    bus it governs lights up on the 3D canvas, numbered to match this list.
                  </p>
                </div>

                <div className="space-y-1.5">
                  {specCatalog.specs.map((spec) => (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => handleSelectSpecLens(spec.id)}
                      title={spec.fullName}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-blue-500"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: spec.color }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {spec.shortLabel}
                          </div>
                          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {spec.fullName}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {spec.directEntityIds.size}b · {spec.directBusIds.size}w
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              <>
                {/* Active Spec Header */}
                <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <span
                        aria-hidden
                        className="mt-1 h-3 w-3 shrink-0 rounded-full ring-2 ring-white dark:ring-slate-900"
                        style={{ backgroundColor: activeSpecEntry.color }}
                      />
                      <div className="min-w-0">
                        <h2 className="font-display text-sm font-bold leading-snug text-slate-900 dark:text-slate-100">
                          {activeSpecEntry.fullName}
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          <SpecRichText text={activeSpecEntry.summary} />
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectSpecLens(null)}
                      title="Turn off Spec Lens"
                      className="shrink-0 cursor-pointer rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white"
                    >
                      Off
                    </button>
                  </div>
                </section>

                {/* Numbered Visible Blocks (1..N matching 3D canvas square markers 1-to-1) */}
                <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Numbered Blocks ({visibleLensEntities.length})
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {matrixData.levelLabel}
                    </span>
                  </div>

                  {visibleLensEntities.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No blocks on the current view are governed by this specification.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {visibleLensEntities.map((ent, idx) => {
                        const parent = ent.parentId ? entityById.get(ent.parentId) : null;
                        const summaryInfo = getEntitySpecSummary(activeSpecEntry, ent.id);

                        return (
                          <div
                            key={ent.id}
                            className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900/90"
                          >
                            <span
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold tabular-nums text-white shadow-xs"
                              style={{ backgroundColor: activeSpecEntry.color }}
                            >
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleFollowPeer(ent.id)}
                                  className="cursor-pointer text-left text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                                >
                                  {ent.name}
                                </button>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  · {parent ? parent.shortLabel || parent.name : ent.category}
                                </span>
                              </div>
                              {summaryInfo.sectionRef && (
                                <div className="font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200">
                                  <SpecRichText
                                    text={summaryInfo.sectionRef}
                                    contextEntityId={ent.id}
                                  />
                                </div>
                              )}
                              {summaryInfo.note && (
                                <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                                  <SpecRichText
                                    text={summaryInfo.note}
                                    contextEntityId={ent.id}
                                  />
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Collapsible Deep Sub-Blocks */}
                  {deepLensEntities.length > 0 && (
                    <div className="border-t border-slate-200/80 pt-2 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setDeepSubBlocksOpen((v) => !v)}
                        className="flex w-full cursor-pointer items-center justify-between text-[11.5px] font-semibold text-slate-700 hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-400"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {deepSubBlocksOpen ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          <span>All {deepLensEntities.length} deep sub-blocks</span>
                        </span>
                      </button>

                      {deepSubBlocksOpen && (
                        <div className="mt-2 space-y-1.5">
                          {deepLensEntities.map((ent) => {
                            const parent = ent.parentId ? entityById.get(ent.parentId) : null;
                            const summaryInfo = getEntitySpecSummary(activeSpecEntry, ent.id);
                            return (
                              <div
                                key={ent.id}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900"
                              >
                                <div className="flex flex-wrap items-baseline gap-x-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleFollowPeer(ent.id)}
                                    className="cursor-pointer text-left text-[11.5px] font-semibold text-blue-700 hover:underline dark:text-blue-400"
                                  >
                                    {ent.name}
                                  </button>
                                  {parent && (
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                      · {parent.shortLabel || parent.name}
                                    </span>
                                  )}
                                </div>
                                {summaryInfo.sectionRef && (
                                  <div className="mt-0.5 font-mono text-[10.5px] text-slate-700 dark:text-slate-300">
                                    {summaryInfo.sectionRef}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Governed Buses */}
                <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    <Cable className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Governed Buses ({governedLensBuses.length})</span>
                  </div>

                  {governedLensBuses.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No direct interconnect overlays for this specification.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {governedLensBuses.map((bus) => {
                        const fromEnt = entityById.get(bus.fromEntityId);
                        const toEnt = entityById.get(bus.toEntityId);
                        return (
                          <div
                            key={bus.id}
                            className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900/90"
                          >
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => handleInspectBus(bus.id, true)}
                                className="cursor-pointer text-left font-mono text-[11.5px] font-semibold text-blue-700 hover:underline dark:text-blue-400"
                              >
                                {bus.interconnectType ?? bus.label}
                              </button>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {fromEnt?.shortLabel ?? fromEnt?.name ?? bus.fromEntityId} ↔{' '}
                                {toEnt?.shortLabel ?? toEnt?.name ?? bus.toEntityId}
                              </div>
                            </div>
                            {bus.bandwidth && (
                              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] font-medium tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                {bus.bandwidth}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}

        {/* ==================== TAB 3: BLOCK × SPEC MATRIX ==================== */}
        {effectiveTab === 'matrix' && (
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <p className="text-[11.5px] leading-snug text-slate-600 dark:text-slate-300">
                Hover a row to trace I/O, hover a column to light a spec. Click to pin.
              </p>
              <span className="shrink-0 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {matrixData.levelLabel} · {matrixData.rows.length}×{matrixData.columns.length}
              </span>
            </div>

            {matrixData.rows.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
                No blocks visible at this zoom level.
              </p>
            ) : (
              <div
                className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                onMouseLeave={() => {
                  onHoverMatrixEntity?.(null);
                  onHoverSpecLens?.(null);
                }}
              >
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-900/90">
                      <th className="sticky left-0 z-10 bg-slate-50/95 px-2.5 py-2 text-left text-[11px] font-semibold text-slate-600 dark:bg-slate-900/95 dark:text-slate-300">
                        Block
                      </th>
                      {matrixData.columns.map((spec) => {
                        const isPinned = effectiveSpecLensId === spec.id;
                        return (
                          <th
                            key={spec.id}
                            onMouseEnter={() => {
                              onHoverMatrixEntity?.(null);
                              onHoverSpecLens?.(spec.id);
                            }}
                            onMouseLeave={() => onHoverSpecLens?.(null)}
                            onClick={() => {
                              onHoverSpecLens?.(null);
                              onHoverMatrixEntity?.(null);
                              handleSelectSpecLens(isPinned ? null : spec.id, false);
                            }}
                            title={`${spec.fullName} — Click to ${isPinned ? 'clear' : 'pin'} Spec Lens`}
                            className={`cursor-pointer px-1.5 py-2 align-bottom transition-colors ${
                              isPinned
                                ? 'bg-blue-50/90 dark:bg-blue-950/50'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <div className="flex flex-col items-center gap-1">
                              <span
                                aria-hidden
                                className="inline-block h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: spec.color }}
                              />
                              <span
                                className="font-mono text-[11px] font-semibold whitespace-nowrap text-slate-700 dark:text-slate-200"
                                style={{
                                  writingMode: 'vertical-rl',
                                  transform: 'rotate(180deg)',
                                }}
                              >
                                {spec.shortLabel}
                              </span>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/90">
                    {matrixData.rows.map((ent) => {
                      const parent = ent.parentId ? entityById.get(ent.parentId) : null;
                      const isSelectedRow = selectedEntityId === ent.id && !effectiveSpecLensId;

                      return (
                        <tr
                          key={ent.id}
                          onMouseEnter={() => {
                            onHoverSpecLens?.(null);
                            onHoverMatrixEntity?.(ent.id);
                          }}
                          onClick={() => {
                            onHoverMatrixEntity?.(null);
                            onHoverSpecLens?.(null);
                            if (effectiveSpecLensId !== null) {
                              handleSelectSpecLens(null, false);
                            }
                            handleFollowPeer(ent.id);
                          }}
                          className={`cursor-pointer transition-colors ${
                            isSelectedRow
                              ? 'bg-blue-50/80 dark:bg-blue-950/40'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <td
                            className={`sticky left-0 z-10 max-w-[132px] whitespace-nowrap px-2.5 py-1.5 ${
                              isSelectedRow
                                ? 'bg-blue-50/95 dark:bg-blue-950/80'
                                : 'bg-white dark:bg-[#0F172A]'
                            }`}
                            title={ent.name}
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              <span
                                aria-hidden
                                className="h-2 w-2 shrink-0 rounded-sm"
                                style={{ backgroundColor: ent.zoneColor }}
                              />
                              <span className="truncate font-mono text-[11.5px] font-semibold text-slate-900 dark:text-slate-100">
                                {ent.shortLabel || ent.name}
                              </span>
                            </div>
                            {parent && parent.id !== zoomEntityId && (
                              <div className="truncate pl-3.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {parent.shortLabel || parent.name}
                              </div>
                            )}
                          </td>

                          {matrixData.columns.map((spec) => {
                            const covered = spec.bubbledEntityIds.has(ent.id);
                            const isPinnedCol = effectiveSpecLensId === spec.id;
                            const cellSummary = covered
                              ? getEntitySpecSummary(spec, ent.id)
                              : null;
                            const dotTooltip = covered
                              ? `${ent.shortLabel || ent.name} × ${spec.shortLabel}${
                                  cellSummary?.sectionRef ? ` — ${cellSummary.sectionRef}` : ''
                                }`
                              : undefined;

                            return (
                              <td
                                key={spec.id}
                                className={`px-1.5 py-1.5 text-center ${
                                  isPinnedCol ? 'bg-blue-50/40 dark:bg-blue-950/25' : ''
                                }`}
                                title={dotTooltip}
                              >
                                {covered ? (
                                  <span
                                    className="inline-block h-3 w-3 rounded-full ring-1 ring-white/80 dark:ring-slate-900"
                                    style={{ backgroundColor: spec.color }}
                                  />
                                ) : (
                                  <span className="inline-block h-1 w-1 rounded-full bg-slate-300 dark:bg-slate-700" />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  );
}
