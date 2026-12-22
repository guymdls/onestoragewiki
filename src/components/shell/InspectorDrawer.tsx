import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Cable,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CornerDownRight,
  Cpu,
  Eye,
  GitBranch,
  Layers,
  LayoutGrid,
  Link2,
  Play,
  Sparkles,
  Table2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  resolveEffectiveLayoutMode,
  type IsoLayoutMode,
} from '../../layout/elkIsoLayout';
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
import {
  BusLink,
  Entity,
  Flow,
  RequirementLevel,
  SpecOverlay,
} from '../../schema/atlas';
import {
  resolveActiveStepNumbering,
  useAtlasStore,
  type InspectorTab,
} from '../../store/atlasStore';
import { resolveEntityStateVisual, StateVisualRenderer } from '../micro';
import { OverviewPanel } from '../overview';
import { CopyButton } from './CopyButton';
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

const PORT_DIR_LABEL: Record<PortDirection, string> = {
  in: '← IN',
  out: '→ OUT',
  bi: '⇄ I/O',
};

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
}: InspectorDrawerProps) {
  const [contextMode, setContextMode] = useState<'step' | 'entity'>('step');
  const [activeSpecTab, setActiveSpecTab] = useState<string>('');
  const [localTab, setLocalTab] = useState<InspectorTab>('io');
  const [localSpecLensId, setLocalSpecLensId] = useState<string | null>(null);
  const [deepSubBlocksOpen, setDeepSubBlocksOpen] = useState(false);
  const [internalLinksOpen, setInternalLinksOpen] = useState(false);
  // Bottom-sheet expansion (only affects < lg screens).
  const [sheetExpanded, setSheetExpanded] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const effectiveTab: InspectorTab = inspectorTabProp ?? localTab;
  const effectiveSpecLensId: string | null =
    activeSpecLensIdProp !== undefined ? activeSpecLensIdProp : localSpecLensId;

  const specCatalog = useMemo(
    () => specCatalogProp ?? buildSpecCatalog(entities, buses),
    [specCatalogProp, entities, buses],
  );

  // Reset scroll offset whenever selection, active flow, active tab, or active lens changes.
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [selectedEntityId, selectedBusId, activeFlow?.id, effectiveTab, effectiveSpecLensId]);

  // Reset collapsible disclosures when target changes.
  useEffect(() => {
    setInternalLinksOpen(false);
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
  const visibleEntityIds = useMemo(
    () => getVisibleEntityIdsForView(entities, zoomEntityId, layoutMode),
    [entities, zoomEntityId, layoutMode],
  );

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

  const parentEntity = useMemo(() => {
    if (!selectedEntity?.parentId) return null;
    return entityById.get(selectedEntity.parentId) ?? null;
  }, [selectedEntity, entityById]);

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

  return (
    <aside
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
            {/* Empty State → Overview / Subsystem Directory */}
            {effectiveMode === 'empty' && (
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
            )}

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
                      {currentStep.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {currentStep.explanation}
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
                    <StateVisualRenderer
                      visual={resolvedVisual.visual}
                      title={visualTargetEntity.name}
                      activePatchSummary={resolvedVisual.activePatchSummary}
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
                          title={branch.condition}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-500/20 dark:text-amber-200"
                        >
                          <CornerDownRight className="h-3 w-3" />
                          <span>{branch.label}</span>
                          <span className="font-mono text-[10px] opacity-75">
                            ({branch.condition})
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
                <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {parentEntity && (
                        <button
                          type="button"
                          onClick={() => handleInspectEntity(parentEntity.id)}
                          className="mb-1 inline-flex items-center gap-1 rounded-md border border-slate-200/90 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 transition-colors hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-300"
                        >
                          <span
                            className="h-2 w-2 shrink-0 rounded-sm"
                            style={{ backgroundColor: parentEntity.zoneColor }}
                          />
                          <span className="truncate">{parentEntity.shortLabel || parentEntity.name}</span>
                          <span>/</span>
                        </button>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-sm"
                          style={{ backgroundColor: selectedEntity.zoneColor }}
                        />
                        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                          {selectedEntity.name}
                        </h2>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {selectedEntity.category}
                        </span>
                        {selectedEntity.planeTags.map((plane) => (
                          <span
                            key={plane}
                            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium"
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
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                        <span>Drill In ({selectedEntityDescendantCount})</span>
                      </button>
                    )}
                  </div>

                  <p className="text-xs font-medium leading-relaxed text-slate-800 dark:text-slate-200">
                    {selectedEntity.summary}
                  </p>

                  {/* Hardware & Protocol Spec Sheet Grid */}
                  {selectedEntity.specs && selectedEntity.specs.length > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-slate-200/90 bg-white/90 p-2.5 dark:border-slate-700/80 dark:bg-slate-950/55">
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
                              {spec.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                </section>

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

                {/* PORTS & I/O TRACE (N) — Numbered 1-to-1 with 3D Canvas Badges */}
                <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <Cable className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Ports &amp; I/O Trace ({directionalPorts.length})</span>
                    </div>
                    <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      Click a chip to follow the data
                    </span>
                  </div>

                  {directionalPorts.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No external I/O ports cross this block&apos;s boundary.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {directionalPorts.map((port) => {
                        const dirColor = DIRECTION_COLORS[port.direction];
                        const dirLabel = PORT_DIR_LABEL[port.direction];
                        const peerVisibleEnt = entityById.get(port.peerVisibleEntityId) ?? null;
                        const peerLeafEnt = entityById.get(port.peerEntityId) ?? null;
                        const peerDisplayName =
                          peerVisibleEnt?.name ??
                          peerLeafEnt?.name ??
                          port.peerVisibleEntityId;
                        const busTitle = port.bus.interconnectType ?? port.bus.label;
                        const portSpecs = port.specIds
                          .map((sid) => specCatalog.byId.get(sid))
                          .filter((s): s is SpecCatalogEntry => Boolean(s));

                        return (
                          <div
                            key={`${port.portNumber}:${port.peerVisibleEntityId}:${port.bus.id}`}
                            className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700"
                          >
                            {/* Top Row: Circular Number Badge + Direction Tag + Clickable Peer Block */}
                            <div className="flex items-center gap-2">
                              <span
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold tabular-nums text-white shadow-xs"
                                style={{ backgroundColor: dirColor }}
                                title={`Port ${port.portNumber} (${dirLabel})`}
                              >
                                {port.portNumber}
                              </span>
                              <span
                                className="shrink-0 font-mono text-[11px] font-bold tracking-tight"
                                style={{ color: dirColor }}
                              >
                                {dirLabel}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleFollowPeer(port.peerVisibleEntityId)}
                                title={`Follow data path to ${peerDisplayName}`}
                                className="min-w-0 flex-1 cursor-pointer truncate text-left text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                              >
                                {peerDisplayName}
                              </button>
                            </div>

                            {/* Bottom Row: Bus Label + Rate + Governing Spec Chips */}
                            <div className="flex flex-wrap items-center gap-1.5 pl-7 text-[11px]">
                              <button
                                type="button"
                                onClick={() => handleInspectBus(port.bus.id)}
                                title={port.bus.label}
                                className="cursor-pointer font-mono font-medium text-slate-700 hover:text-blue-700 hover:underline dark:text-slate-200 dark:hover:text-blue-300"
                              >
                                {busTitle}
                              </button>
                              {port.bus.bandwidth && (
                                <span className="font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
                                  · {port.bus.bandwidth}
                                </span>
                              )}
                              {port.buses.length > 1 && (
                                <span
                                  className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                  title={`${port.buses.length} interconnects share this port`}
                                >
                                  +{port.buses.length - 1} more
                                </span>
                              )}
                              {portSpecs.map((sp) => (
                                <SpecChipButton
                                  key={sp.id}
                                  spec={sp}
                                  active={effectiveSpecLensId === sp.id}
                                  onClick={() => handleSelectSpecLens(sp.id, true)}
                                />
                              ))}
                            </div>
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

                {/* Deep Architectural Notes & Primary Citation */}
                {(selectedEntity.deepDetails || selectedEntity.sourceCitation) && (
                  <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    {selectedEntity.deepDetails && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Architecture Notes
                        </div>
                        <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {selectedEntity.deepDetails}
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

                        return (
                          <div
                            key={child.id}
                            className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm transition-colors hover:border-blue-400/80 dark:border-slate-800 dark:bg-slate-900/85 dark:hover:border-blue-500/70"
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
                                {child.summary}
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
                        const parent = ent?.parentId ? entityById.get(ent.parentId) : null;
                        const card = (
                          <button
                            type="button"
                            onClick={() => handleFollowPeer(ep.id)}
                            className="flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500"
                          >
                            <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                              {ep.role}
                            </span>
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
                            <span className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {parent ? `${parent.shortLabel} · ` : ''}
                              {ent?.category ?? 'Block'}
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
                    {selectedBus.summary}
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
                                {layer}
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
                <StateVisualRenderer
                  visual={resolvedVisual.visual}
                  title={visualTargetEntity.name}
                  activePatchSummary={resolvedVisual.activePatchSummary}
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
                            {overlay.sectionRef}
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
                                      {field.name}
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
                                      {field.description}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {overlay.notes && (
                          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                            {overlay.notes}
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
                          {activeSpecEntry.summary}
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
                                  {summaryInfo.sectionRef}
                                </div>
                              )}
                              {summaryInfo.note && (
                                <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                                  {summaryInfo.note}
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
