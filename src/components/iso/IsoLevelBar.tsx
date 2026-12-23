import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  ExternalLink,
  Layers,
  RotateCcw,
  Route,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { IsoLayoutMode, ResolvedIsoLayoutMode } from '../../layout/elkIsoLayout';
import type { ResolvedStackProfile, StackDisplayMode } from '../../lib/stackConfigurator';
import type { BusLink, Entity, Flow, FlowStep } from '../../schema/atlas';
import {
  CANVAS_PALETTE,
  PLANE_THEME,
  formatBusInterconnectBadge,
  hexToRgba,
  truncateText,
} from './isoMath';

export interface StepSpanEntityItem {
  entity: Entity;
  rootEntity: Entity;
  level: number;
  isDirectlyVisible: boolean;
  isMappedToVisible: boolean;
  isFocus: boolean;
  locationBreadcrumb: string;
}

export interface IsoLevelBarProps {
  entities: Entity[];
  buses: BusLink[];
  flows?: Flow[];
  zoomEntityId: string | null;
  selectedEntityId?: string | null;
  layoutMode: IsoLayoutMode;
  effectiveMode: ResolvedIsoLayoutMode;
  activeFlow?: Flow | null;
  activeStep?: FlowStep | null;
  activeStepDisplayNumber?: number;
  totalVisibleSteps?: number;
  /** Visible ancestor id when the focused entity is collapsed inside an L1/L2 block. */
  visibleFocusContainerId?: string | null;
  /** Flow Map mode helpers: ordered entities spanned by the active step (with visibility). */
  stepSpanItems?: StepSpanEntityItem[];
  showStepSpansChip?: boolean;
  showReturnToStep?: boolean;
  /** Active Stack Configurator mode, profile & display controls (shown when no flow is running). */
  stackMode?: 'atlas' | 'custom';
  stackProfile?: ResolvedStackProfile | null;
  stackDisplayMode?: StackDisplayMode;
  /** Desktop pixel width of the left-docked Stack Builder panel (`0` when closed or on mobile). */
  leftPanelWidth?: number;
  onOpenStackBuilder?: (layerId?: string) => void;
  onOpenStackModal?: () => void;
  onSetStackDisplayMode?: (mode: StackDisplayMode) => void;
  onGoFullAtlas?: () => void;
  onResetToShowAll?: () => void;
  theme: 'light' | 'dark';
  onSelectLevel: (level: ResolvedIsoLayoutMode) => void;
  onZoomOut?: () => void;
  onNavigateToEntity: (
    entityId: string | null,
    options?: { preserveLayoutMode?: boolean },
  ) => void;
  onSelectEntity?: (entityId: string) => void;
  /** Optional quick-jump handler: selects AND smoothly focuses a visible assembly on canvas. */
  onFocusEntity?: (entityId: string) => void;
  onStartFlow?: (flowId: string) => void;
  onLocatePacket?: (entityId: string) => void;
  onJumpToStepEntity?: (entityId: string) => void;
  onReturnToStep?: () => void;
}

interface LevelOption {
  id: ResolvedIsoLayoutMode;
  code: 'L1' | 'L2' | 'L3';
  label: string;
  description: string;
}

const ROOT_LEVEL_OPTIONS: LevelOption[] = [
  {
    id: 'macro',
    code: 'L1',
    label: 'System',
    description:
      'L1 · System Overview — Top-level 3D multi-PCB assemblies & primary copper highways',
  },
  {
    id: 'overview',
    code: 'L2',
    label: 'Board',
    description:
      'L2 · Subsystem Board — Multi-layer PCB view with major functional hardware modules',
  },
  {
    id: 'detailed',
    code: 'L3',
    label: 'Silicon',
    description:
      'L3 · Deep Silicon — Nested sub-zones, queues, registers, tables & silicon dies',
  },
];

function getDepthLevelMeta(levelNum: number): { code: string; label: string } {
  if (levelNum <= 1) return { code: 'L1', label: 'System' };
  if (levelNum === 2) return { code: 'L2', label: 'Board' };
  if (levelNum === 3) return { code: 'L3', label: 'Subsystem' };
  if (levelNum === 4) return { code: 'L4', label: 'Silicon' };
  return { code: `L${levelNum}`, label: 'Deep' };
}

interface DepthStepItem {
  key: string;
  levelNum: number;
  code: string;
  label: string;
  title: string;
  isActive: boolean;
  onClick: () => void;
}

export const IsoLevelBar: React.FC<IsoLevelBarProps> = ({
  entities,
  buses,
  zoomEntityId,
  selectedEntityId = null,
  effectiveMode,
  activeFlow = null,
  activeStep = null,
  activeStepDisplayNumber = 1,
  totalVisibleSteps = 1,
  visibleFocusContainerId = null,
  stepSpanItems = [],
  showStepSpansChip = false,
  showReturnToStep = false,
  stackMode,
  stackProfile = null,
  stackDisplayMode = 'all',
  leftPanelWidth = 0,
  onOpenStackBuilder,
  onOpenStackModal,
  onSetStackDisplayMode,
  onGoFullAtlas,
  onResetToShowAll,
  theme,
  onSelectLevel,
  onZoomOut,
  onNavigateToEntity,
  onSelectEntity,
  onFocusEntity,
  onLocatePacket,
  onJumpToStepEntity,
  onReturnToStep,
}) => {
  const palette = CANVAS_PALETTE[theme];
  const isDark = theme === 'dark';

  const { entityById, childCountById } = useMemo(() => {
    const byId = new Map<string, Entity>();
    const counts = new Map<string, number>();
    for (const e of entities) {
      byId.set(e.id, e);
      if (e.parentId !== null) {
        counts.set(e.parentId, (counts.get(e.parentId) ?? 0) + 1);
      }
    }
    return { entityById: byId, childCountById: counts };
  }, [entities]);
  const busById = useMemo(() => new Map(buses.map((b) => [b.id, b])), [buses]);

  // Ancestor chain from root-level domain down to `zoomEntityId` for arbitrary-depth L1..Ln navigation
  const ancestorChain = useMemo(() => {
    if (zoomEntityId === null) return [] as Entity[];
    const chain: Entity[] = [];
    const seen = new Set<string>();
    let cur: string | null = zoomEntityId;
    while (cur !== null && !seen.has(cur)) {
      const ent = entityById.get(cur);
      if (!ent) break;
      seen.add(cur);
      chain.unshift(ent);
      cur = ent.parentId;
    }
    return chain;
  }, [zoomEntityId, entityById]);

  const currentDepth = ancestorChain.length;
  const currentLevelNum = currentDepth + 1;

  const [depthOverflowOpen, setDepthOverflowOpen] = useState(false);
  const depthOverflowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDepthOverflowOpen(false);
  }, [zoomEntityId]);

  useEffect(() => {
    if (!depthOverflowOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (depthOverflowRef.current && !depthOverflowRef.current.contains(e.target as Node)) {
        setDepthOverflowOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDepthOverflowOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [depthOverflowOpen]);

  const { visibleDepthSteps, collapsedDepthSteps } = useMemo(() => {
    if (currentDepth === 0) {
      const steps: DepthStepItem[] = ROOT_LEVEL_OPTIONS.map((opt, idx) => ({
        key: opt.id,
        levelNum: idx + 1,
        code: opt.code,
        label: opt.label,
        title: opt.description,
        isActive: effectiveMode === opt.id,
        onClick: () => onSelectLevel(opt.id),
      }));
      return { visibleDepthSteps: steps, collapsedDepthSteps: [] as DepthStepItem[] };
    }

    const totalLevels = Math.max(3, currentLevelNum);
    const allSteps: DepthStepItem[] = [];

    for (let lvl = 1; lvl <= totalLevels; lvl++) {
      const meta = getDepthLevelMeta(lvl);
      if (lvl === 1) {
        allSteps.push({
          key: 'depth-1',
          levelNum: 1,
          code: meta.code,
          label: meta.label,
          title: 'L1 · System Overview — jump up to top-level system map',
          isActive: false,
          onClick: () => onSelectLevel('macro'),
        });
        continue;
      }

      if (lvl === 2) {
        const ent = ancestorChain[0];
        const isCurrent = currentDepth === 1;
        allSteps.push({
          key: 'depth-2',
          levelNum: 2,
          code: meta.code,
          label: meta.label,
          title: isCurrent
            ? `L2 · Board: ${ent?.name ?? 'Current Board'}`
            : `Jump up to L2 · Board: ${ent?.name ?? 'Board'}`,
          isActive: isCurrent && effectiveMode === 'overview',
          onClick: () => {
            if (isCurrent) {
              onSelectLevel('overview');
            } else if (ent) {
              onNavigateToEntity(ent.id);
            }
          },
        });
        continue;
      }

      if (lvl === 3) {
        const ent = ancestorChain[1];
        const isAtDepth1 = currentDepth === 1;
        const isCurrent = currentDepth === 2;
        allSteps.push({
          key: 'depth-3',
          levelNum: 3,
          code: meta.code,
          label: meta.label,
          title: isAtDepth1
            ? `L3 · Subsystem — expand deeper inside ${ancestorChain[0]?.name ?? 'Board'}`
            : isCurrent
              ? `L3 · Subsystem: ${ent?.name ?? 'Current Subsystem'}`
              : `Jump up to L3 · Subsystem: ${ent?.name ?? 'Subsystem'}`,
          isActive: (isAtDepth1 && effectiveMode === 'detailed') || isCurrent,
          onClick: () => {
            if (isAtDepth1 || isCurrent) {
              onSelectLevel('detailed');
            } else if (ent) {
              onNavigateToEntity(ent.id);
            }
          },
        });
        continue;
      }

      // L4+ arbitrary depth derived directly from ancestor chain
      const ent = ancestorChain[lvl - 2];
      const isCurrent = lvl === currentLevelNum;
      allSteps.push({
        key: `depth-${lvl}`,
        levelNum: lvl,
        code: meta.code,
        label: meta.label,
        title: isCurrent
          ? `${meta.code} · ${meta.label}: ${ent?.name ?? 'Current View'}`
          : `Jump up to ${meta.code} · ${meta.label}: ${ent?.name ?? meta.label}`,
        isActive: isCurrent,
        onClick: () => {
          if (!isCurrent && ent) {
            onNavigateToEntity(ent.id);
          }
        },
      });
    }

    // Keep switcher compact even at very deep hierarchies (L6+): collapse middle steps into a clickable popover
    if (allSteps.length > 5) {
      return {
        visibleDepthSteps: [
          allSteps[0],
          allSteps[1],
          allSteps[allSteps.length - 2],
          allSteps[allSteps.length - 1],
        ],
        collapsedDepthSteps: allSteps.slice(2, allSteps.length - 2),
      };
    }
    return { visibleDepthSteps: allSteps, collapsedDepthSteps: [] as DepthStepItem[] };
  }, [currentDepth, currentLevelNum, effectiveMode, ancestorChain, onSelectLevel, onNavigateToEntity]);

  // Dynamic L1 Quick-Jump chips: physical root assemblies (elevationTier === 0, parentId === null)
  const physicalRootAssemblies = useMemo(() => {
    if (zoomEntityId !== null) return [] as Entity[];
    return entities
      .filter((e) => e.parentId === null && (e.elevationTier ?? 0) === 0)
      .sort((a, b) => (a.layoutTier ?? 99) - (b.layoutTier ?? 99));
  }, [entities, zoomEntityId]);

  // Dynamic L2/L3 Sibling Switcher pills (root-level scoped by elevation group; >5 overflow into +N popover)
  const [siblingOverflowOpen, setSiblingOverflowOpen] = useState(false);
  const siblingOverflowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSiblingOverflowOpen(false);
  }, [zoomEntityId]);

  useEffect(() => {
    if (!siblingOverflowOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        siblingOverflowRef.current &&
        !siblingOverflowRef.current.contains(e.target as Node)
      ) {
        setSiblingOverflowOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSiblingOverflowOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [siblingOverflowOpen]);

  const isCompactForBuilder = leftPanelWidth >= 200;

  const { currentParentId, currentParentLabel, inlineSiblings, overflowSiblings } = useMemo(() => {
    if (zoomEntityId === null) {
      return {
        currentParentId: null as string | null,
        currentParentLabel: null as string | null,
        inlineSiblings: [] as Entity[],
        overflowSiblings: [] as Entity[],
      };
    }
    const current = entityById.get(zoomEntityId) ?? null;
    const parentId = current?.parentId ?? null;
    const parentEnt = parentId ? entityById.get(parentId) ?? null : null;
    const rawSibs = entities.filter((e) => e.parentId === parentId);
    // At root L2 level, scope siblings to the same architectural elevation group
    // (Z=0 physical boards vs Z>=1 elevated SW/Protocol/Spec planes) so pills stay coherent & unclipped.
    const currentIsPhysical = (current?.elevationTier ?? 0) === 0;
    const scopedSibs =
      parentId === null && current
        ? rawSibs.filter((e) => ((e.elevationTier ?? 0) === 0) === currentIsPhysical)
        : rawSibs;
    const sorted = [...scopedSibs].sort((a, b) => {
      const elevDiff = (a.elevationTier ?? 0) - (b.elevationTier ?? 0);
      if (elevDiff !== 0) return elevDiff;
      const tierDiff = (a.layoutTier ?? 99) - (b.layoutTier ?? 99);
      if (tierDiff !== 0) return tierDiff;
      return (childCountById.get(b.id) ?? 0) - (childCountById.get(a.id) ?? 0);
    });
    const drillable = sorted.filter(
      (e) => e.id === zoomEntityId || (childCountById.get(e.id) ?? 0) > 0,
    );
    const pool = drillable.length >= 2 ? drillable : sorted;

    const MAX_INLINE_SIBLINGS = isCompactForBuilder
      ? 2
      : visibleDepthSteps.length >= 4
        ? 4
        : 5;
    let inline: Entity[];
    let overflow: Entity[];
    if (pool.length <= MAX_INLINE_SIBLINGS) {
      inline = pool;
      overflow = [];
    } else {
      const inlineCount = MAX_INLINE_SIBLINGS - 1;
      inline = pool.slice(0, inlineCount);
      overflow = pool.slice(inlineCount);
      if (current && !inline.some((e) => e.id === current.id)) {
        const idxInOverflow = overflow.findIndex((e) => e.id === current.id);
        if (idxInOverflow !== -1) {
          const displaced = inline[inline.length - 1];
          inline = [...inline.slice(0, -1), current];
          overflow = [
            displaced,
            ...overflow.slice(0, idxInOverflow),
            ...overflow.slice(idxInOverflow + 1),
          ];
        }
      }
    }

    return {
      currentParentId: parentId,
      currentParentLabel: parentEnt ? parentEnt.shortLabel || parentEnt.name : 'System',
      inlineSiblings: inline,
      overflowSiblings: overflow,
    };
  }, [entities, zoomEntityId, entityById, childCountById, visibleDepthSteps.length, isCompactForBuilder]);

  const packetStatus = useMemo(() => {
    if (!activeStep) return null;
    const focused = entityById.get(activeStep.focusEntityId) ?? null;
    const focusedLabel = focused
      ? focused.shortLabel || focused.name
      : activeStep.focusEntityId;
    const containerEntity =
      visibleFocusContainerId && visibleFocusContainerId !== activeStep.focusEntityId
        ? entityById.get(visibleFocusContainerId) ?? null
        : null;
    const primaryBus =
      activeStep.activeLinkIds
        .map((id) => busById.get(id))
        .find((b): b is BusLink => Boolean(b)) ?? null;
    const busBadge = primaryBus ? formatBusInterconnectBadge(primaryBus, 18) : null;
    const planeColor = primaryBus
      ? (PLANE_THEME[primaryBus.plane]?.color ?? '#0284C7')
      : focused?.zoneColor || '#0284C7';

    return {
      focused,
      focusedLabel,
      containerLabel: containerEntity
        ? containerEntity.shortLabel || containerEntity.name
        : null,
      busBadge,
      planeColor,
    };
  }, [activeStep, entityById, visibleFocusContainerId, busById]);

  const glassStyle: React.CSSProperties = {
    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.95)',
    borderColor: isDark ? 'rgba(51, 65, 85, 0.85)' : '#E2E8F0',
    color: palette.text,
  };

  // Compact single-row step spans grouping: when > 4 entities span >= 2 root domains,
  // group per spanned root domain (e.g. "Host › NVMe Ctrl › Storage Hierarchy › SSD SoC")
  // with per-domain primary entity jump + clean "+N" dropdown for all individual entities,
  // keeping the bar single-line with ZERO scrollbar overlap!
  const [spanOverflowOpen, setSpanOverflowOpen] = useState(false);
  const spanOverflowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSpanOverflowOpen(false);
  }, [activeStep?.id, zoomEntityId]);

  useEffect(() => {
    if (!spanOverflowOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (spanOverflowRef.current && !spanOverflowRef.current.contains(e.target as Node)) {
        setSpanOverflowOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSpanOverflowOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [spanOverflowOpen]);

  const { compactSpanChips, extraSpanItems } = useMemo(() => {
    if (stepSpanItems.length <= 4) {
      return {
        compactSpanChips: stepSpanItems.map((item) => ({
          key: item.entity.id,
          jumpEntityId: item.entity.id,
          label: truncateText(item.entity.shortLabel || item.entity.name, 16),
          accent: item.entity.zoneColor || '#0284C7',
          isFocus: item.isFocus,
          isDirectlyVisible: item.isDirectlyVisible,
          countInDomain: 1,
          title: `Jump to L${item.level} ${item.locationBreadcrumb}`,
        })),
        extraSpanItems: [] as StepSpanEntityItem[],
      };
    }

    // Group by root domain in walk order
    const domainGroups: Array<{
      rootEntity: Entity;
      items: StepSpanEntityItem[];
    }> = [];
    const byRoot = new Map<string, { rootEntity: Entity; items: StepSpanEntityItem[] }>();
    for (const item of stepSpanItems) {
      let g = byRoot.get(item.rootEntity.id);
      if (!g) {
        g = { rootEntity: item.rootEntity, items: [] };
        byRoot.set(item.rootEntity.id, g);
        domainGroups.push(g);
      }
      g.items.push(item);
    }

    if (domainGroups.length >= 2) {
      const chips = domainGroups.slice(0, 4).map((g) => {
        const rep =
          g.items.find((it) => it.isFocus) ??
          g.items.find((it) => !it.isDirectlyVisible) ??
          g.items[0];
        const allVisible = g.items.every((it) => it.isDirectlyVisible);
        const domainShort = truncateText(g.rootEntity.shortLabel || g.rootEntity.name, 14);
        const repShort = truncateText(rep.entity.shortLabel || rep.entity.name, 12);
        const showRep =
          g.rootEntity.id !== rep.entity.id && domainGroups.length <= 3;
        return {
          key: `dom:${g.rootEntity.id}`,
          jumpEntityId: rep.entity.id,
          label: showRep ? `${domainShort} · ${repShort}` : domainShort,
          accent: rep.entity.zoneColor || g.rootEntity.zoneColor || '#0284C7',
          isFocus: g.items.some((it) => it.isFocus),
          isDirectlyVisible: allVisible,
          countInDomain: g.items.length,
          title: `${g.rootEntity.name}: ${g.items.map((it) => it.entity.shortLabel).join(', ')} — click to jump to ${rep.entity.shortLabel}`,
        };
      });
      const shownIds = new Set(chips.map((c) => c.jumpEntityId));
      const extras = stepSpanItems.filter((it) => !shownIds.has(it.entity.id));
      return { compactSpanChips: chips, extraSpanItems: extras };
    }

    const head = stepSpanItems.slice(0, 4);
    const tail = stepSpanItems.slice(4);
    return {
      compactSpanChips: head.map((item) => ({
        key: item.entity.id,
        jumpEntityId: item.entity.id,
        label: truncateText(item.entity.shortLabel || item.entity.name, 15),
        accent: item.entity.zoneColor || '#0284C7',
        isFocus: item.isFocus,
        isDirectlyVisible: item.isDirectlyVisible,
        countInDomain: 1,
        title: `Jump to L${item.level} ${item.locationBreadcrumb}`,
      })),
      extraSpanItems: tail,
    };
  }, [stepSpanItems]);

  const hasFlowHelperRow = Boolean(
    activeStep &&
      ((showStepSpansChip && compactSpanChips.length > 0) ||
        (showReturnToStep && onReturnToStep)),
  );

  const effectiveStackMode: 'atlas' | 'custom' =
    stackMode ?? (stackDisplayMode === 'all' ? 'atlas' : 'custom');
  const showStackStatusStrip = Boolean(
    stackProfile &&
      effectiveStackMode === 'custom' &&
      stackDisplayMode !== 'all' &&
      !activeFlow &&
      !activeStep,
  );
  const isDimBypassedMode = stackDisplayMode === 'dim-bypassed';
  const hasBuilderOpener = Boolean(onOpenStackBuilder || onOpenStackModal);
  const handleEditStackClick = () => {
    if (onOpenStackBuilder) {
      onOpenStackBuilder();
    } else {
      onOpenStackModal?.();
    }
  };
  const handleFullAtlasClick = () => {
    if (onGoFullAtlas) {
      onGoFullAtlas();
    } else if (onResetToShowAll) {
      onResetToShowAll();
    } else {
      onSetStackDisplayMode?.('all');
    }
  };

  return (
    <div
      data-iso-ui="level-bar"
      className="pointer-events-none flex max-w-full flex-col items-start gap-1.5"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <div className="pointer-events-none flex max-w-full flex-nowrap items-center gap-1.5">
      {/* Crisp Compact Arbitrary-Depth Level Switcher (L1 System | L2 Board | L3 Subsystem | L4+ Silicon/Deep) */}
      <div
        role="group"
        aria-label="Semantic abstraction level"
        data-level-depth={currentLevelNum}
        className="pointer-events-auto inline-flex shrink-0 items-center gap-0.5 rounded-xl border p-1 shadow-md backdrop-blur-md"
        style={glassStyle}
      >
        {visibleDepthSteps.map((step, idx) => {
          const insertEllipsisBefore = collapsedDepthSteps.length > 0 && idx === 2;
          const compactInactiveOnMobile =
            !step.isActive &&
            (visibleDepthSteps.length >= 4 || zoomEntityId !== null || Boolean(activeStep));
          return (
            <React.Fragment key={step.key}>
              {insertEllipsisBefore && (
                <div ref={depthOverflowRef} className="relative inline-flex shrink-0">
                  <button
                    type="button"
                    aria-expanded={depthOverflowOpen}
                    aria-haspopup="menu"
                    title={`Show ${collapsedDepthSteps.length} intermediate hierarchy ${collapsedDepthSteps.length === 1 ? 'level' : 'levels'}`}
                    onClick={() => setDepthOverflowOpen((open) => !open)}
                    className={`inline-flex items-center rounded-lg px-1.5 py-1 font-mono text-[10.5px] font-bold transition ${
                      isDark
                        ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                        : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
                    }`}
                  >
                    …
                  </button>
                  {depthOverflowOpen && (
                    <div
                      role="menu"
                      className="absolute left-0 top-full z-40 mt-1.5 flex min-w-[168px] flex-col gap-0.5 rounded-xl border p-1 shadow-xl backdrop-blur-md"
                      style={glassStyle}
                    >
                      {collapsedDepthSteps.map((mid) => (
                        <button
                          key={mid.key}
                          type="button"
                          role="menuitem"
                          title={mid.title}
                          onClick={() => {
                            setDepthOverflowOpen(false);
                            mid.onClick();
                          }}
                          className={`flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold transition ${
                            isDark
                              ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                              : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900'
                          }`}
                        >
                          <span
                            className={`rounded px-1 py-0.5 font-mono text-[9px] font-bold ${
                              isDark ? 'bg-slate-800 text-sky-300' : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {mid.code}
                          </span>
                          <span className="truncate">{mid.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                aria-pressed={step.isActive}
                title={step.title}
                onClick={step.onClick}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11.5px] font-semibold transition-all ${
                  step.isActive
                    ? 'bg-[#0284C7] text-white shadow-sm'
                    : isDark
                      ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                      : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
                }`}
              >
                <span
                  className={`rounded px-1 py-0.5 font-mono text-[9.5px] font-bold leading-none tracking-tight ${
                    step.isActive
                      ? 'bg-white/20 text-white'
                      : isDark
                        ? 'bg-slate-800 text-sky-300'
                        : 'bg-slate-200/85 text-slate-700'
                  }`}
                >
                  {step.code}
                </span>
                <span className={compactInactiveOnMobile ? 'hidden sm:inline' : undefined}>
                  {step.label}
                </span>
              </button>
            </React.Fragment>
          );
        })}
      </div>

      {/* L1 Desktop Quick-Jump Chips for physical Z=0 root assemblies */}
      {zoomEntityId === null && !activeStep && physicalRootAssemblies.length > 0 && !isCompactForBuilder && (
        <div
          data-iso-ui="quick-jump-bar"
          role="group"
          aria-label="Quick jump to physical assemblies"
          className="pointer-events-auto hidden min-w-0 items-center gap-1 overflow-x-auto rounded-xl border p-1 shadow-md backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:inline-flex"
          style={glassStyle}
        >
          {physicalRootAssemblies.map((ent) => {
            const isSelected = selectedEntityId === ent.id;
            const hasChildren = (childCountById.get(ent.id) ?? 0) > 0;
            const accent = ent.zoneColor || '#0284C7';
            const chipLabel = truncateText(ent.shortLabel || ent.name, 16);
            const isChipBypassed = Boolean(
              showStackStatusStrip &&
                isDimBypassedMode &&
                stackProfile?.bypassedEntityIds.has(ent.id),
            );

            return (
              <div
                key={ent.id}
                className={`inline-flex shrink-0 items-center rounded-lg border transition-all ${
                  isSelected
                    ? ''
                    : isChipBypassed
                      ? isDark
                        ? 'border-dashed border-slate-700/80 opacity-50 hover:opacity-85'
                        : 'border-dashed border-slate-300/80 opacity-50 hover:opacity-85'
                      : isDark
                        ? 'border-transparent hover:bg-white/10'
                        : 'border-transparent hover:bg-slate-900/5'
                }`}
                style={
                  isSelected
                    ? {
                        borderColor: hexToRgba(accent, isDark ? 0.6 : 0.45),
                        backgroundColor: hexToRgba(accent, isDark ? 0.2 : 0.1),
                      }
                    : undefined
                }
              >
                <button
                  type="button"
                  title={`Click to select & focus ${ent.name}${hasChildren ? ' · Double-click to drill into L2' : ''}`}
                  onClick={() => {
                    if (onFocusEntity) {
                      onFocusEntity(ent.id);
                    } else {
                      onSelectEntity?.(ent.id);
                    }
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (hasChildren) onNavigateToEntity(ent.id);
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap px-2 py-1 text-[11px] font-semibold"
                  style={{ color: isSelected ? (isDark ? '#F8FAFC' : '#0F172A') : palette.text }}
                >
                  <span
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: accent }}
                  />
                  <span>{chipLabel}</span>
                </button>
                {hasChildren && (
                  <button
                    type="button"
                    aria-label={`Drill into ${ent.name}`}
                    title={`Drill straight into ${ent.name} (L2)`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onNavigateToEntity(ent.id);
                    }}
                    className={`mr-0.5 inline-flex h-5 w-5 items-center justify-center rounded-md transition ${
                      isDark
                        ? 'text-slate-400 hover:bg-white/15 hover:text-white'
                        : 'text-slate-500 hover:bg-slate-900/10 hover:text-slate-900'
                    }`}
                  >
                    <ArrowRight size={11} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* L2 / L3 Drilled Bar: ↑ Up button + 1-Click Sibling Switcher Pills */}
      {zoomEntityId !== null && (
        <div
          data-iso-ui="sibling-switcher-bar"
          className="pointer-events-auto inline-flex min-w-0 items-center gap-1 rounded-xl border p-1 shadow-md backdrop-blur-md"
          style={glassStyle}
        >
          <button
            type="button"
            data-iso-ui="level-up-chip"
            title={`Up to ${currentParentLabel ?? 'System'} (Backspace)`}
            onClick={() => {
              if (onZoomOut) {
                onZoomOut();
              } else {
                onNavigateToEntity(currentParentId);
              }
            }}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
              isDark
                ? 'bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 hover:text-white'
                : 'bg-sky-50 text-[#0284C7] hover:bg-sky-100'
            }`}
          >
            <ArrowUp size={11.5} />
            <span>Up</span>
          </button>

          {!activeStep && inlineSiblings.length + overflowSiblings.length > 1 && (
            <>
              <span
                aria-hidden="true"
                className="mx-0.5 hidden h-3.5 w-px shrink-0 md:inline-block"
                style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
              />
              <div
                role="group"
                aria-label="Switch sibling board"
                className={`hidden min-w-0 flex-nowrap items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:inline-flex ${
                  isCompactForBuilder
                    ? 'max-w-[200px]'
                    : visibleDepthSteps.length >= 4
                      ? 'max-w-[min(560px,calc(100vw-740px))]'
                      : 'max-w-[min(680px,calc(100vw-660px))]'
                }`}
              >
                {inlineSiblings.map((sib) => {
                  const isCurrent = sib.id === zoomEntityId;
                  const accent = sib.zoneColor || '#0284C7';
                  const isSibBypassed = Boolean(
                    showStackStatusStrip &&
                      isDimBypassedMode &&
                      stackProfile?.bypassedEntityIds.has(sib.id),
                  );
                  return (
                    <button
                      key={sib.id}
                      type="button"
                      aria-current={isCurrent ? 'page' : undefined}
                      title={
                        isCurrent
                          ? `Current view: ${sib.name}`
                          : isSibBypassed
                            ? `${sib.name} (bypassed in active stack) — click to switch`
                            : `Switch directly to ${sib.name}`
                      }
                      onClick={() => {
                        if (!isCurrent) {
                          onNavigateToEntity(sib.id);
                        }
                      }}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition-all ${
                        isCurrent
                          ? 'shadow-sm'
                          : isSibBypassed
                            ? isDark
                              ? 'border border-dashed border-slate-700/80 text-slate-400 opacity-50 hover:opacity-85 hover:text-white'
                              : 'border border-dashed border-slate-300/80 text-slate-500 opacity-50 hover:opacity-85 hover:text-slate-900'
                            : isDark
                              ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                              : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
                      }`}
                      style={
                        isCurrent
                          ? {
                              backgroundColor: hexToRgba(accent, isDark ? 0.24 : 0.14),
                              color: isDark ? '#F8FAFC' : '#0F172A',
                              boxShadow: `inset 0 0 0 1px ${hexToRgba(accent, isDark ? 0.55 : 0.45)}`,
                            }
                          : undefined
                      }
                    >
                      <span
                        className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: accent }}
                      />
                      <span>{truncateText(sib.shortLabel || sib.name, 15)}</span>
                    </button>
                  );
                })}
              </div>

              {overflowSiblings.length > 0 && (
                <div ref={siblingOverflowRef} className="relative hidden shrink-0 md:inline-flex">
                  <button
                    type="button"
                    data-iso-ui="sibling-overflow-trigger"
                    aria-expanded={siblingOverflowOpen}
                    aria-haspopup="menu"
                    title={`Show ${overflowSiblings.length} more sibling ${overflowSiblings.length === 1 ? 'board' : 'boards'}`}
                    onClick={() => setSiblingOverflowOpen((open) => !open)}
                    className={`inline-flex items-center gap-0.5 whitespace-nowrap rounded-lg px-2 py-1 font-mono text-[10.5px] font-semibold transition ${
                      siblingOverflowOpen
                        ? isDark
                          ? 'bg-white/15 text-white'
                          : 'bg-slate-900/10 text-slate-900'
                        : isDark
                          ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                          : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
                    }`}
                  >
                    <span>+{overflowSiblings.length}</span>
                    <ChevronDown size={11} />
                  </button>

                  {siblingOverflowOpen && (
                    <div
                      role="menu"
                      data-iso-ui="sibling-overflow-menu"
                      className="absolute right-0 top-full z-40 mt-1.5 flex min-w-[200px] max-w-[260px] flex-col gap-0.5 rounded-xl border p-1 shadow-xl backdrop-blur-md"
                      style={glassStyle}
                    >
                      {overflowSiblings.map((sib) => {
                        const accent = sib.zoneColor || '#0284C7';
                        return (
                          <button
                            key={sib.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setSiblingOverflowOpen(false);
                              onNavigateToEntity(sib.id);
                            }}
                            className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold transition ${
                              isDark
                                ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                                : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900'
                            }`}
                          >
                            <span
                              className="inline-block h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: accent }}
                            />
                            <span className="truncate">{sib.shortLabel || sib.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Slim Guided Flow Packet Status Pill (shown ONLY when a guided flow step is active) */}
      {activeStep && packetStatus && (
        <div
          data-iso-ui="live-packet-banner"
          className="pointer-events-auto inline-flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden rounded-xl border px-2 py-1 text-[11px] shadow-md backdrop-blur-md sm:px-2.5 sm:text-[11.5px]"
          style={{
            ...glassStyle,
            borderColor: hexToRgba(packetStatus.planeColor, isDark ? 0.55 : 0.42),
          }}
        >
          <span
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
            style={{ backgroundColor: packetStatus.planeColor }}
          >
            <Zap size={10.5} className="fill-current" />
            <span>
              Step {activeStepDisplayNumber}/{totalVisibleSteps}
            </span>
          </span>

          <span className="hidden shrink-0 opacity-70 sm:inline">Packet at</span>

          <span className="inline-flex min-w-0 items-center gap-1 font-semibold">
            <span
              className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
              style={{
                backgroundColor: packetStatus.focused?.zoneColor || packetStatus.planeColor,
              }}
            />
            <span className="max-w-[96px] truncate sm:max-w-none">
              {truncateText(packetStatus.focusedLabel, 20)}
            </span>
            {packetStatus.containerLabel && (
              <span
                className="hidden shrink-0 rounded px-1 py-0.5 font-mono text-[9.5px] font-medium md:inline"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(148, 163, 184, 0.16)'
                    : 'rgba(15, 23, 42, 0.06)',
                  color: palette.mutedText,
                }}
              >
                in {truncateText(packetStatus.containerLabel, 14)}
              </span>
            )}
          </span>

          {packetStatus.busBadge && (
            <span
              className="hidden shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold lg:inline"
              style={{
                borderColor: hexToRgba(packetStatus.planeColor, 0.4),
                backgroundColor: hexToRgba(packetStatus.planeColor, isDark ? 0.18 : 0.08),
                color: isDark ? '#E2E8F0' : packetStatus.planeColor,
              }}
            >
              {packetStatus.busBadge}
            </span>
          )}

          {onLocatePacket && (
            <button
              type="button"
              title={`Center & drill directly to ${packetStatus.focused?.name ?? packetStatus.focusedLabel}`}
              onClick={() => onLocatePacket(activeStep.focusEntityId)}
              className="hidden shrink-0 items-center gap-1 rounded-lg bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#0284C7] ring-1 ring-inset ring-sky-500/35 transition hover:bg-sky-500/25 dark:text-sky-300 sm:inline-flex"
            >
              <Crosshair size={11} />
              <span>Locate</span>
            </button>
          )}
        </div>
      )}
      </div>

      {/* Flow Map Mode Helper Row: "This step spans: ..." per-entity jump chip + "Return to step" pill */}
      {hasFlowHelperRow && (
        <div
          data-iso-ui="flow-map-helper-bar"
          className="pointer-events-none flex max-w-full flex-nowrap items-center gap-1.5"
        >
          {showStepSpansChip && compactSpanChips.length > 0 && (
            <div
              data-iso-ui="step-spans-chip"
              className="pointer-events-auto relative inline-flex min-w-0 max-w-full flex-nowrap items-center gap-1 rounded-xl border px-2 py-0.5 text-[10.5px] shadow-md backdrop-blur-md"
              style={glassStyle}
            >
              <span
                className="inline-flex shrink-0 items-center gap-1 font-mono text-[9.5px] font-semibold uppercase tracking-wider"
                style={{ color: palette.mutedText }}
              >
                <Route size={11} className="text-[#0284C7] dark:text-sky-400" />
                <span className="hidden sm:inline">This step spans:</span>
                <span className="sm:hidden">Spans:</span>
              </span>

              <div className="inline-flex min-w-0 flex-nowrap items-center gap-0.5 overflow-hidden">
                {compactSpanChips.map((chip, idx) => {
                  const isSelected = selectedEntityId === chip.jumpEntityId;

                  const hideOnMobile = idx >= 2;
                  return (
                    <React.Fragment key={chip.key}>
                      {idx > 0 && (
                        <ChevronRight
                          size={10.5}
                          className={`shrink-0 opacity-50 ${hideOnMobile ? 'hidden sm:inline' : ''}`}
                          aria-hidden="true"
                        />
                      )}
                      <button
                        type="button"
                        data-step-span-entity={chip.jumpEntityId}
                        data-step-span-visible={chip.isDirectlyVisible ? 'true' : 'false'}
                        onClick={() => {
                          setSpanOverflowOpen(false);
                          if (onJumpToStepEntity) {
                            onJumpToStepEntity(chip.jumpEntityId);
                          } else if (onLocatePacket) {
                            onLocatePacket(chip.jumpEntityId);
                          } else {
                            onSelectEntity?.(chip.jumpEntityId);
                          }
                        }}
                        title={chip.title}
                        className={`${hideOnMobile ? 'hidden sm:inline-flex' : 'inline-flex'} shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border px-1.5 py-0.5 font-medium transition ${
                          chip.isFocus
                            ? isDark
                              ? 'border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                              : 'border-amber-400/75 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : isSelected
                              ? isDark
                                ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                                : 'border-sky-400/75 bg-sky-50 text-sky-900'
                              : !chip.isDirectlyVisible
                                ? isDark
                                  ? 'border-dashed border-slate-600 bg-slate-800/75 text-slate-200 hover:border-sky-400 hover:text-white'
                                  : 'border-dashed border-slate-300 bg-slate-50/90 text-slate-700 hover:border-sky-500 hover:bg-sky-50'
                                : isDark
                                  ? 'border-slate-700 bg-slate-800/50 text-slate-200 hover:border-slate-500 hover:text-white'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: chip.accent }}
                        />
                        <span className="max-w-[76px] truncate sm:max-w-[140px]">
                          {chip.label}
                        </span>
                        {chip.countInDomain > 1 && (
                          <span className="hidden rounded bg-slate-500/15 px-1 font-mono text-[8.5px] font-bold tabular-nums opacity-80 sm:inline">
                            {chip.countInDomain}
                          </span>
                        )}
                        {!chip.isDirectlyVisible && (
                          <ExternalLink
                            size={9}
                            className="hidden shrink-0 opacity-65 sm:inline"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              {extraSpanItems.length > 0 && (
                <div ref={spanOverflowRef} className="relative inline-flex shrink-0">
                  <button
                    type="button"
                    data-iso-ui="step-spans-all-trigger"
                    aria-expanded={spanOverflowOpen}
                    aria-haspopup="menu"
                    title={`Jump to any of all ${stepSpanItems.length} entities in this step`}
                    onClick={() => setSpanOverflowOpen((v) => !v)}
                    className={`inline-flex cursor-pointer items-center gap-0.5 rounded-lg px-1.5 py-0.5 font-mono text-[9.5px] font-bold transition ${
                      isDark
                        ? 'text-sky-300 hover:bg-white/10'
                        : 'text-[#0284C7] hover:bg-slate-900/5'
                    }`}
                  >
                    <span>All {stepSpanItems.length}</span>
                    <ChevronDown size={10} />
                  </button>
                  {spanOverflowOpen && (
                    <div
                      role="menu"
                      data-iso-ui="step-spans-all-menu"
                      className="absolute right-0 top-full z-40 mt-1.5 flex max-h-[260px] min-w-[230px] max-w-[280px] flex-col gap-0.5 overflow-y-auto rounded-xl border p-1 shadow-xl backdrop-blur-md"
                      style={glassStyle}
                    >
                      {stepSpanItems.map((it) => (
                        <button
                          key={`all-span-${it.entity.id}`}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setSpanOverflowOpen(false);
                            if (onJumpToStepEntity) {
                              onJumpToStepEntity(it.entity.id);
                            } else if (onLocatePacket) {
                              onLocatePacket(it.entity.id);
                            } else {
                              onSelectEntity?.(it.entity.id);
                            }
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[10.5px] transition ${
                            isDark
                              ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                              : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 font-semibold">
                              <span
                                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: it.entity.zoneColor || '#0284C7' }}
                              />
                              <span className="truncate">
                                {it.entity.shortLabel || it.entity.name}
                              </span>
                            </div>
                            <div
                              className="truncate pl-3 font-mono text-[9px]"
                              style={{ color: palette.mutedText }}
                            >
                              L{it.level} {it.rootEntity.shortLabel}
                            </div>
                          </div>
                          {it.isFocus && (
                            <span className="shrink-0 rounded bg-amber-500/20 px-1 py-0.2 font-mono text-[8.5px] font-bold uppercase text-amber-600 dark:text-amber-300">
                              Focus
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {showReturnToStep && onReturnToStep && (
            <button
              type="button"
              data-iso-ui="return-to-step-pill"
              onClick={onReturnToStep}
              title="Return to the active flow step's level and focus view"
              className={`pointer-events-auto inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1 text-[10.5px] font-semibold shadow-md backdrop-blur-md transition ${
                isDark
                  ? 'border-amber-400/65 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30 hover:text-white'
                  : 'border-amber-500/60 bg-amber-50/95 text-amber-900 hover:bg-amber-100'
              }`}
            >
              <RotateCcw size={11} className="shrink-0" />
              <span>Return to step</span>
            </button>
          )}
        </div>
      )}

      {/* Compact Active Stack Status Strip (same second-row slot as Flow Map Helpers; hidden during active flows) */}
      {showStackStatusStrip && stackProfile && (
        <div
          data-iso-ui="stack-status-strip"
          data-stack-display-mode={stackDisplayMode}
          className={`pointer-events-auto inline-flex max-w-full flex-nowrap items-center overflow-x-auto rounded-xl border px-1.5 py-0.5 text-[10px] shadow-md backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            isCompactForBuilder ? 'gap-1 sm:px-1.5 sm:text-[10px]' : 'gap-1 sm:gap-1.5 sm:px-2 sm:text-[10.5px]'
          }`}
          style={{
            ...glassStyle,
            borderColor: isDark ? 'rgba(56, 189, 248, 0.42)' : 'rgba(2, 132, 199, 0.34)',
          }}
        >
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold">
            <span
              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-sky-500/15 text-[#0284C7] dark:bg-sky-500/20 dark:text-sky-300"
              aria-hidden="true"
            >
              <SlidersHorizontal size={10} />
            </span>
            <span>
              Custom Stack · {stackProfile.decidedCount}/{stackProfile.totalLayers} decided
            </span>
          </span>

          <span
            className="hidden shrink-0 whitespace-nowrap font-mono text-[9.5px] tabular-nums md:inline"
            style={{ color: palette.mutedText }}
          >
            · {stackProfile.activeEntityCount} active · {stackProfile.bypassedEntityCount} bypassed
          </span>

          <span
            aria-hidden="true"
            className="hidden h-3.5 w-px shrink-0 sm:mx-0.5 sm:inline-block"
            style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
          />

          {onSetStackDisplayMode && (
            <div
              role="group"
              aria-label="Bypassed blocks visibility"
              className={`inline-flex shrink-0 items-center rounded-lg border p-0.5 font-mono text-[9px] font-semibold sm:text-[9.5px] ${
                isDark
                  ? 'border-slate-700 bg-slate-900/90'
                  : 'border-slate-200 bg-slate-100/90'
              }`}
            >
              <button
                type="button"
                data-stack-mode-btn="dim-bypassed"
                aria-pressed={stackDisplayMode === 'dim-bypassed'}
                title="Fade bypassed blocks & buses while keeping full topology context"
                onClick={() => onSetStackDisplayMode('dim-bypassed')}
                className={`inline-flex cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 transition sm:gap-1 ${
                  stackDisplayMode === 'dim-bypassed'
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {!isCompactForBuilder && <Eye size={9.5} className="hidden sm:inline" />}
                <span>Dim</span>
              </button>
              <button
                type="button"
                data-stack-mode-btn="hide-bypassed"
                aria-pressed={stackDisplayMode === 'hide-bypassed'}
                title="Hide bypassed blocks & re-pack 3D architecture to only active stack"
                onClick={() => onSetStackDisplayMode('hide-bypassed')}
                className={`inline-flex cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 transition sm:gap-1 ${
                  stackDisplayMode === 'hide-bypassed'
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {!isCompactForBuilder && <EyeOff size={9.5} className="hidden sm:inline" />}
                <span>Hide</span>
              </button>
            </div>
          )}

          {hasBuilderOpener && (
            <button
              type="button"
              data-iso-ui="stack-edit-btn"
              onClick={handleEditStackClick}
              title="Open Stack Builder to customize layers"
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border px-1.5 py-0.5 font-medium transition ${
                isCompactForBuilder ? 'sm:px-1.5' : 'sm:px-2'
              } ${
                isDark
                  ? 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-sky-400/60 hover:text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-sky-400 hover:bg-sky-50 hover:text-sky-900'
              }`}
            >
              <span className="sm:hidden">Edit</span>
              <span className="hidden sm:inline">Edit stack</span>
            </button>
          )}

          {(onGoFullAtlas || onResetToShowAll || onSetStackDisplayMode) && (
            <button
              type="button"
              data-iso-ui="stack-full-atlas-btn"
              onClick={handleFullAtlasClick}
              title="Return to Full Atlas showing all subsystems and buses"
              className={`inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg px-1.5 py-0.5 font-semibold transition ${
                isCompactForBuilder ? 'sm:px-1.5' : 'sm:px-2'
              } ${
                isDark
                  ? 'bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 hover:text-white'
                  : 'bg-sky-50 text-[#0284C7] hover:bg-sky-100'
              }`}
            >
              Full Atlas
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------------- */
/* Optional Compact "Block Types" Visual Taxonomy Key (backward-compatible)  */
/* ------------------------------------------------------------------------- */

export interface IsoBlockTypesKeyProps {
  theme: 'light' | 'dark';
  offsetForMinimap?: boolean;
}

export const IsoBlockTypesKey: React.FC<IsoBlockTypesKeyProps> = ({
  theme,
  offsetForMinimap = false,
}) => {
  const [collapsed, setCollapsed] = useState(true);
  const palette = CANVAS_PALETTE[theme];
  const isDark = theme === 'dark';

  const containerStyle: React.CSSProperties = {
    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.94)',
    borderColor: palette.surfaceBorder,
    color: palette.text,
    bottom: offsetForMinimap ? 134 : 16,
    left: 16,
  };

  if (collapsed) {
    return (
      <button
        type="button"
        data-iso-ui="block-types-key"
        onClick={() => setCollapsed(false)}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute z-10 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[10.5px] font-semibold shadow-md backdrop-blur-md"
        style={containerStyle}
      >
        <Sparkles size={12} className="text-[#0284C7]" />
        <span>Block Types</span>
      </button>
    );
  }

  return (
    <div
      data-iso-ui="block-types-key"
      className="pointer-events-auto absolute z-10 flex flex-wrap items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[10.5px] shadow-lg backdrop-blur-md"
      style={containerStyle}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => setCollapsed(true)}
        className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider opacity-70 hover:opacity-100"
      >
        <Layers size={10.5} />
        <span>Block Types</span>
      </button>
    </div>
  );
};
