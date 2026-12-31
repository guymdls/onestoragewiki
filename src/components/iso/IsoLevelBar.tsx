import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Crosshair,
  ExternalLink,
  Layers,
  MapPin,
  Radio,
  RotateCcw,
  Route,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  IsoEdgeChannelKind,
  IsoLayoutMode,
  ResolvedIsoLayoutMode,
} from '../../layout/elkIsoLayout';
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

export interface UnifiedFocusRegionItem {
  id: string;
  label: string;
  fullName: string;
  color: string;
  band: 'hardware' | 'model-spec' | 'media';
  isBypassed?: boolean;
  isExpanded?: boolean;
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
  visibleFocusContainerId?: string | null;
  stepSpanItems?: StepSpanEntityItem[];
  showStepSpansChip?: boolean;
  showReturnToStep?: boolean;
  /** Fold / Expand all state for the calm fold-by-default Unified 3D Schematic. */
  hasAnyExpandedZone?: boolean;
  onExpandAllZones?: () => void;
  onCollapseAllZones?: () => void;
  /** Dynamically derived unified sheet Quick-Focus regions (Band A, Band B & 3D NAND Cutaway Bay). */
  focusRegions?: UnifiedFocusRegionItem[];
  activeFocusRegionId?: string | null;
  onFocusRegion?: (regionId: string | null) => void;
  /** Signal channel filter state for the unified schematic. */
  enabledChannelKinds?: Set<IsoEdgeChannelKind>;
  onToggleChannelKind?: (channel: IsoEdgeChannelKind) => void;
  showSpecGovernanceLinks?: boolean;
  onToggleSpecGovernanceLinks?: () => void;
  /** Separate Physical HW vs Software/Protocol Stack view filter. */
  canvasPerspective?: 'all' | 'physical' | 'stack';
  onCanvasPerspectiveChange?: (perspective: 'all' | 'physical' | 'stack') => void;
  /** Focus-on-demand wire visibility ('focus' hides spaghetti until pick/hover, 'all' shows all). */
  wireFocusMode?: 'focus' | 'all';
  onWireFocusModeChange?: (mode: 'focus' | 'all') => void;
  /** Consolidated Wire Legend & collapsible 3D CAD Options inside the Signals ▾ dropdown. */
  showLegend?: boolean;
  onToggleLegend?: () => void;
  explodeFactor?: number;
  onExplodeFactorChange?: (factor: number) => void;
  xrayMode?: boolean;
  onXrayModeChange?: (xray: boolean) => void;
  showCalloutLabels?: boolean;
  onShowCalloutLabelsChange?: (show: boolean) => void;
  showCadSprites?: boolean;
  onShowCadSpritesChange?: (show: boolean) => void;
  showSpecDots?: boolean;
  onShowSpecDotsChange?: (show: boolean) => void;
  livePacketsActive?: boolean;
  onLivePacketsActiveChange?: (active: boolean) => void;
  /** Active Stack Configurator profile & display controls (shown when no flow is running). */
  stackProfile?: ResolvedStackProfile | null;
  stackDisplayMode?: StackDisplayMode;
  /** Desktop pixel width of the left-docked Stack Builder panel (`0` when closed or on mobile). */
  leftPanelWidth?: number;
  onOpenStackBuilder?: (layerId?: string) => void;
  onOpenStackModal?: () => void;
  onOpenSetupGate?: () => void;
  onSetStackDisplayMode?: (mode: StackDisplayMode) => void;
  theme: 'light' | 'dark';
  onSelectLevel?: (level: ResolvedIsoLayoutMode) => void;
  onZoomOut?: () => void;
  onNavigateToEntity?: (
    entityId: string | null,
    options?: { preserveLayoutMode?: boolean },
  ) => void;
  onSelectEntity?: (entityId: string) => void;
  onFocusEntity?: (entityId: string) => void;
  onStartFlow?: (flowId: string) => void;
  onLocatePacket?: (entityId: string) => void;
  onJumpToStepEntity?: (entityId: string) => void;
  onReturnToStep?: () => void;
}

interface ChannelSwitchMeta {
  id: IsoEdgeChannelKind;
  glyph: string;
  label: string;
  hint: string;
  color: string;
}

const SIGNAL_CHANNEL_ROWS: readonly ChannelSwitchMeta[] = [
  {
    id: 'data',
    glyph: '●',
    label: 'Data Path',
    hint: 'Physical spine & flash channels',
    color: '#2563EB',
  },
  {
    id: 'control',
    glyph: '┄',
    label: 'Control / Queues',
    hint: 'Admin, doorbells & protocol links',
    color: '#0891B2',
  },
  {
    id: 'oob-security',
    glyph: '⋯',
    label: 'OOB / Security',
    hint: 'Subtle sideband & crypto rails',
    color: '#D97706',
  },
  {
    id: 'spec-governance',
    glyph: '◇',
    label: 'Spec Governance Links',
    hint: 'Off by default to keep sheet calm',
    color: '#7C3AED',
  },
];

const MiniSwitch: React.FC<{
  checked: boolean;
  color?: string;
  isDark: boolean;
}> = ({ checked, color = '#0284C7', isDark }) => (
  <span
    aria-hidden="true"
    className="relative inline-flex h-[15px] w-[27px] shrink-0 items-center rounded-full p-0.5 transition-colors duration-150"
    style={{
      backgroundColor: checked
        ? color
        : isDark
          ? 'rgba(51, 65, 85, 0.9)'
          : '#CBD5E1',
    }}
  >
    <span
      className="inline-block h-[11px] w-[11px] rounded-full bg-white shadow-xs transition-transform duration-150"
      style={{ transform: checked ? 'translateX(12px)' : 'translateX(0px)' }}
    />
  </span>
);

export const IsoLevelBar: React.FC<IsoLevelBarProps> = ({
  entities,
  buses,
  selectedEntityId = null,
  activeFlow = null,
  activeStep = null,
  activeStepDisplayNumber = 1,
  totalVisibleSteps = 1,
  visibleFocusContainerId = null,
  stepSpanItems = [],
  showStepSpansChip = false,
  showReturnToStep = false,
  hasAnyExpandedZone = false,
  onExpandAllZones,
  onCollapseAllZones,
  focusRegions = [],
  activeFocusRegionId = null,
  onFocusRegion,
  enabledChannelKinds,
  onToggleChannelKind,
  showSpecGovernanceLinks = false,
  onToggleSpecGovernanceLinks,
  canvasPerspective = 'all',
  onCanvasPerspectiveChange,
  wireFocusMode = 'focus',
  onWireFocusModeChange,
  showLegend = false,
  onToggleLegend,
  explodeFactor = 0.35,
  onExplodeFactorChange,
  xrayMode = false,
  onXrayModeChange,
  showCalloutLabels = true,
  onShowCalloutLabelsChange,
  showCadSprites = true,
  onShowCadSpritesChange,
  showSpecDots = false,
  onShowSpecDotsChange,
  livePacketsActive = true,
  onLivePacketsActiveChange,
  stackProfile = null,
  stackDisplayMode = 'hide-bypassed',
  onOpenStackBuilder,
  onOpenStackModal,
  onOpenSetupGate,
  onSetStackDisplayMode,
  theme,
  onSelectEntity,
  onLocatePacket,
  onJumpToStepEntity,
  onReturnToStep,
}) => {
  const palette = CANVAS_PALETTE[theme];
  const isDark = theme === 'dark';

  const entityById = useMemo(
    () => new Map<string, Entity>(entities.map((e) => [e.id, e])),
    [entities],
  );
  const busById = useMemo(() => new Map(buses.map((b) => [b.id, b])), [buses]);

  const [jumpOpen, setJumpOpen] = useState(false);
  const [signalsOpen, setSignalsOpen] = useState(false);
  const [cadSectionOpen, setCadSectionOpen] = useState(false);
  const [spanOverflowOpen, setSpanOverflowOpen] = useState(false);

  const jumpMenuRef = useRef<HTMLDivElement | null>(null);
  const signalsMenuRef = useRef<HTMLDivElement | null>(null);
  const spanOverflowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSpanOverflowOpen(false);
  }, [activeStep?.id]);

  useEffect(() => {
    if (!jumpOpen && !signalsOpen && !spanOverflowOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (jumpOpen && jumpMenuRef.current && !jumpMenuRef.current.contains(target)) {
        setJumpOpen(false);
      }
      if (signalsOpen && signalsMenuRef.current && !signalsMenuRef.current.contains(target)) {
        setSignalsOpen(false);
      }
      if (
        spanOverflowOpen &&
        spanOverflowRef.current &&
        !spanOverflowRef.current.contains(target)
      ) {
        setSpanOverflowOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setJumpOpen(false);
        setSignalsOpen(false);
        setSpanOverflowOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [jumpOpen, signalsOpen, spanOverflowOpen]);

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
    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)',
    borderColor: isDark ? 'rgba(51, 65, 85, 0.85)' : '#E2E8F0',
    color: palette.text,
  };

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
          title: `Focus ${item.locationBreadcrumb}`,
        })),
        extraSpanItems: [] as StepSpanEntityItem[],
      };
    }

    const domainGroups: Array<{ rootEntity: Entity; items: StepSpanEntityItem[] }> = [];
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
        const showRep = g.rootEntity.id !== rep.entity.id && domainGroups.length <= 3;
        return {
          key: `dom:${g.rootEntity.id}`,
          jumpEntityId: rep.entity.id,
          label: showRep ? `${domainShort} · ${repShort}` : domainShort,
          accent: rep.entity.zoneColor || g.rootEntity.zoneColor || '#0284C7',
          isFocus: g.items.some((it) => it.isFocus),
          isDirectlyVisible: allVisible,
          countInDomain: g.items.length,
          title: `${g.rootEntity.name}: ${g.items.map((it) => it.entity.shortLabel).join(', ')}`,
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
        title: `Focus ${item.locationBreadcrumb}`,
      })),
      extraSpanItems: tail,
    };
  }, [stepSpanItems]);

  const hasFlowHelperRow = Boolean(
    activeStep &&
      ((showStepSpansChip && compactSpanChips.length > 0) ||
        (showReturnToStep && onReturnToStep)),
  );

  const showSetupPill = Boolean(stackProfile && !activeFlow && !activeStep);
  const hasBuilderOpener = Boolean(onOpenStackBuilder || onOpenStackModal || onOpenSetupGate);
  const handleEditStackClick = () => {
    if (onOpenStackBuilder) onOpenStackBuilder();
    else if (onOpenStackModal) onOpenStackModal();
    else onOpenSetupGate?.();
  };

  const activeRegionLabel = useMemo(() => {
    if (!activeFocusRegionId) return null;
    return focusRegions.find((r) => r.id === activeFocusRegionId)?.label ?? null;
  }, [activeFocusRegionId, focusRegions]);

  const activeSignalCount =
    (enabledChannelKinds ? enabledChannelKinds.size : 3) +
    (showSpecGovernanceLinks ? 1 : 0);
  const explodePercent = Math.round(explodeFactor * 100);

  return (
    <div
      data-iso-ui="level-bar"
      className="pointer-events-none flex w-full max-w-full flex-col items-start gap-1.5"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <div className="pointer-events-none flex w-full max-w-full flex-wrap items-center justify-between gap-1.5">
        <div className="pointer-events-none flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
          {/* Ultra-Calm Minimal Top-Left Control Pill Bar (<= 36px tall): Fold/Expand All · Jump ▾ · Signals ▾ */}
          <div
            data-iso-ui="unified-minimal-bar"
            className="pointer-events-auto inline-flex h-[34px] shrink-0 items-center gap-0.5 rounded-xl border px-1 shadow-md backdrop-blur-md"
            style={glassStyle}
          >
            {/* 1. Fold all / Expand all toggle */}
            {(onExpandAllZones || onCollapseAllZones) && (
              <button
                type="button"
                data-iso-ui="fold-expand-all-btn"
                title={
                  hasAnyExpandedZone
                    ? 'Fold all domains back to calm overview'
                    : 'Expand all domains on the unified sheet'
                }
                onClick={() => {
                  setJumpOpen(false);
                  setSignalsOpen(false);
                  if (hasAnyExpandedZone) {
                    onCollapseAllZones?.();
                  } else {
                    onExpandAllZones?.();
                  }
                }}
                className={`inline-flex h-[26px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold transition ${
                  hasAnyExpandedZone
                    ? isDark
                      ? 'bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                      : 'bg-sky-50 text-[#0284C7] hover:bg-sky-100'
                    : isDark
                      ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                      : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900'
                }`}
              >
                {hasAnyExpandedZone ? (
                  <ChevronsDownUp size={12} className="shrink-0" />
                ) : (
                  <ChevronsUpDown size={12} className="shrink-0" />
                )}
                <span>{hasAnyExpandedZone ? 'Fold all' : 'Expand all'}</span>
              </button>
            )}

            {/* 2. Jump ▾ compact region glide menu */}
            {focusRegions.length > 0 && onFocusRegion && (
              <>
                <span
                  aria-hidden="true"
                  className="mx-0.5 h-3.5 w-px shrink-0"
                  style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                />
                <div ref={jumpMenuRef} className="relative inline-flex shrink-0">
                  <button
                    type="button"
                    data-iso-ui="jump-region-trigger"
                    aria-expanded={jumpOpen}
                    aria-haspopup="menu"
                    title="Smoothly glide camera to any architecture region"
                    onClick={() => {
                      setSignalsOpen(false);
                      setJumpOpen((v) => !v);
                    }}
                    className={`inline-flex h-[26px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold transition ${
                      jumpOpen || activeRegionLabel
                        ? isDark
                          ? 'bg-white/12 text-white'
                          : 'bg-slate-900/6 text-slate-900'
                        : isDark
                          ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                          : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900'
                    }`}
                  >
                    <MapPin size={11.5} className="shrink-0 text-[#0284C7] dark:text-sky-400" />
                    <span className="max-w-[108px] truncate">
                      {activeRegionLabel ? truncateText(activeRegionLabel, 14) : 'Jump'}
                    </span>
                    <ChevronDown size={11} className="shrink-0 opacity-70" />
                  </button>

                  {jumpOpen && (
                    <div
                      role="menu"
                      data-iso-ui="jump-region-menu"
                      className="absolute left-0 top-full z-40 mt-1.5 flex max-h-[340px] min-w-[232px] max-w-[280px] flex-col gap-0.5 overflow-y-auto rounded-xl border p-1.5 shadow-xl backdrop-blur-md"
                      style={glassStyle}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        data-focus-region="all"
                        onClick={() => {
                          setJumpOpen(false);
                          onFocusRegion(null);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold transition ${
                          activeFocusRegionId === null
                            ? isDark
                              ? 'bg-sky-500/20 text-sky-200'
                              : 'bg-sky-50 text-[#0284C7]'
                            : isDark
                              ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                              : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <MapPin size={11} className="shrink-0" />
                          <span>All Regions</span>
                        </span>
                        <span className="font-mono text-[9px] opacity-65">Fit sheet</span>
                      </button>

                      <div
                        className="my-1 border-t"
                        style={{ borderColor: isDark ? 'rgba(51, 65, 85, 0.7)' : '#E2E8F0' }}
                      />

                      {focusRegions.map((region) => {
                        const isFocused = activeFocusRegionId === region.id;
                        return (
                          <button
                            key={region.id}
                            type="button"
                            role="menuitem"
                            data-focus-region={region.id}
                            onClick={() => {
                              setJumpOpen(false);
                              onFocusRegion(region.id);
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium transition ${
                              isFocused
                                ? isDark
                                  ? 'bg-sky-500/20 font-semibold text-white'
                                  : 'bg-sky-50 font-semibold text-sky-900'
                                : isDark
                                  ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                                  : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <span
                                className="inline-block h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: region.color }}
                              />
                              <span className="truncate">{region.fullName}</span>
                            </span>
                            <span className="shrink-0 font-mono text-[8.5px] uppercase opacity-60">
                              {region.band === 'media'
                                ? 'NAND'
                                : region.band === 'hardware'
                                  ? 'HW'
                                  : 'Model'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* 3. Signals ▾ compact dropdown (Channels + Wire Legend + Collapsible 3D CAD Options) */}
            {(onToggleChannelKind || onToggleSpecGovernanceLinks || onToggleLegend) && (
              <>
                <span
                  aria-hidden="true"
                  className="mx-0.5 h-3.5 w-px shrink-0"
                  style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                />
                <div ref={signalsMenuRef} className="relative inline-flex shrink-0">
                  <button
                    type="button"
                    data-iso-ui="signals-menu-trigger"
                    aria-expanded={signalsOpen}
                    aria-haspopup="menu"
                    title="Filter signal channels, toggle wire legend & 3D CAD options"
                    onClick={() => {
                      setJumpOpen(false);
                      setSignalsOpen((v) => !v);
                    }}
                    className={`inline-flex h-[26px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold transition ${
                      signalsOpen || showSpecGovernanceLinks
                        ? isDark
                          ? 'bg-white/12 text-white'
                          : 'bg-slate-900/6 text-slate-900'
                        : isDark
                          ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                          : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900'
                    }`}
                  >
                    <Radio size={11.5} className="shrink-0 text-[#0284C7] dark:text-sky-400" />
                    <span>Signals</span>
                    <span
                      className="rounded px-1 font-mono text-[9px] font-bold tabular-nums opacity-70"
                      style={{
                        backgroundColor: isDark
                          ? 'rgba(148, 163, 184, 0.16)'
                          : 'rgba(15, 23, 42, 0.06)',
                      }}
                    >
                      {activeSignalCount}
                    </span>
                    <ChevronDown size={11} className="shrink-0 opacity-70" />
                  </button>

                  {signalsOpen && (
                    <div
                      role="menu"
                      data-iso-ui="signals-menu"
                      className="absolute left-0 top-full z-40 mt-1.5 flex w-[248px] flex-col gap-1 rounded-xl border p-2 shadow-xl backdrop-blur-md"
                      style={glassStyle}
                    >
                      <div
                        className="px-1 font-mono text-[9px] font-bold uppercase tracking-wider"
                        style={{ color: palette.mutedText }}
                      >
                        Signal Channels
                      </div>

                      {SIGNAL_CHANNEL_ROWS.map((row) => {
                        const isSpecGov = row.id === 'spec-governance';
                        const isOn = isSpecGov
                          ? showSpecGovernanceLinks
                          : enabledChannelKinds
                            ? enabledChannelKinds.has(row.id)
                            : true;
                        return (
                          <button
                            key={row.id}
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={isOn}
                            data-channel-filter={row.id}
                            onClick={() => {
                              if (isSpecGov) onToggleSpecGovernanceLinks?.();
                              else onToggleChannelKind?.(row.id);
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 text-left transition ${
                              isDark ? 'hover:bg-white/8' : 'hover:bg-slate-900/5'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold leading-tight">
                                <span
                                  aria-hidden="true"
                                  className="font-mono text-[11px]"
                                  style={{ color: row.color }}
                                >
                                  {row.glyph}
                                </span>
                                <span className="truncate">{row.label}</span>
                              </div>
                              <div
                                className="truncate pl-4 text-[9.5px] leading-tight"
                                style={{ color: palette.mutedText }}
                              >
                                {row.hint}
                              </div>
                            </div>
                            <MiniSwitch checked={isOn} color={row.color} isDark={isDark} />
                          </button>
                        );
                      })}

                      {/* Wire Legend Switch */}
                      {onToggleLegend && (
                        <>
                          <div
                            className="my-0.5 border-t"
                            style={{
                              borderColor: isDark ? 'rgba(51, 65, 85, 0.7)' : '#E2E8F0',
                            }}
                          />
                          <button
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={showLegend}
                            data-iso-ui="signals-legend-toggle"
                            onClick={onToggleLegend}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 text-left text-[11px] font-semibold transition ${
                              isDark ? 'hover:bg-white/8' : 'hover:bg-slate-900/5'
                            }`}
                          >
                            <span>Wire Legend</span>
                            <MiniSwitch checked={showLegend} isDark={isDark} />
                          </button>
                        </>
                      )}

                      {/* Collapsible 3D CAD Options */}
                      <div
                        className="my-0.5 border-t"
                        style={{
                          borderColor: isDark ? 'rgba(51, 65, 85, 0.7)' : '#E2E8F0',
                        }}
                      />
                      <button
                        type="button"
                        data-iso-ui="cad-options-accordion"
                        aria-expanded={cadSectionOpen}
                        onClick={() => setCadSectionOpen((v) => !v)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left font-mono text-[9.5px] font-bold uppercase tracking-wider transition ${
                          isDark ? 'text-slate-300 hover:bg-white/8' : 'text-slate-600 hover:bg-slate-900/5'
                        }`}
                      >
                        <span>3D CAD Options</span>
                        {cadSectionOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      </button>

                      {cadSectionOpen && (
                        <div className="flex flex-col gap-1.5 px-1.5 pb-1 pt-0.5 text-[10.5px]">
                          {onShowCadSpritesChange && (
                            <button
                              type="button"
                              role="menuitemcheckbox"
                              aria-checked={showCadSprites}
                              data-iso-ui="cad-hardware-sprites-toggle"
                              title="Real Build123d 3D hardware models on physical spine"
                              onClick={() => onShowCadSpritesChange(!showCadSprites)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 py-0.5 text-left"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block font-medium leading-tight">
                                  CAD Hardware Models
                                </span>
                                <span
                                  className="block truncate text-[9px] leading-tight"
                                  style={{ color: palette.mutedText }}
                                >
                                  Real Build123d 3D hardware models on physical spine
                                </span>
                              </span>
                              <MiniSwitch checked={showCadSprites} isDark={isDark} />
                            </button>
                          )}
                          {onXrayModeChange && (
                            <button
                              type="button"
                              onClick={() => onXrayModeChange(!xrayMode)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 py-0.5"
                            >
                              <span>X-Ray / Wireframe</span>
                              <MiniSwitch checked={xrayMode} isDark={isDark} />
                            </button>
                          )}
                          {onShowCalloutLabelsChange && (
                            <button
                              type="button"
                              onClick={() => onShowCalloutLabelsChange(!showCalloutLabels)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 py-0.5"
                            >
                              <span>3D Callout Labels</span>
                              <MiniSwitch checked={showCalloutLabels} isDark={isDark} />
                            </button>
                          )}
                          {onShowSpecDotsChange && (
                            <button
                              type="button"
                              onClick={() => onShowSpecDotsChange(!showSpecDots)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 py-0.5"
                            >
                              <span>Spec Dots on Chips</span>
                              <MiniSwitch checked={showSpecDots} isDark={isDark} />
                            </button>
                          )}
                          {onLivePacketsActiveChange && (
                            <button
                              type="button"
                              onClick={() => onLivePacketsActiveChange(!livePacketsActive)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 py-0.5"
                            >
                              <span>Live Signal Pulses</span>
                              <MiniSwitch checked={livePacketsActive} isDark={isDark} />
                            </button>
                          )}
                          {onExplodeFactorChange && (
                            <div className="pt-0.5">
                              <div className="mb-1 flex items-center justify-between font-mono text-[9px] uppercase opacity-75">
                                <span>3D Depth Relief</span>
                                <span className="tabular-nums">{explodePercent}%</span>
                              </div>
                              <input
                                type="range"
                                aria-label="3D Depth Relief percentage"
                                min={0}
                                max={100}
                                step={1}
                                value={explodePercent}
                                onChange={(e) => onExplodeFactorChange(Number(e.target.value) / 100)}
                                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-[#0284C7] dark:bg-slate-700"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* 4. Separate Perspective Switcher: All | Physical HW | Software Stack */}
            {onCanvasPerspectiveChange && (
              <>
                <span
                  aria-hidden="true"
                  className="mx-0.5 hidden h-3.5 w-px shrink-0 sm:inline-block"
                  style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                />
                <div
                  data-iso-ui="perspective-toggle"
                  role="group"
                  aria-label="Schematic perspective"
                  className="hidden shrink-0 items-center rounded-lg p-0.5 sm:inline-flex"
                  style={{
                    backgroundColor: isDark
                      ? 'rgba(30, 41, 59, 0.85)'
                      : 'rgba(241, 245, 249, 0.95)',
                  }}
                >
                  {(
                    [
                      { id: 'all', label: 'All', title: 'Show full hardware + software architecture' },
                      {
                        id: 'physical',
                        label: 'Physical',
                        title: 'Physical HW only: boards, chips, memory regions, and physical buses',
                      },
                      {
                        id: 'stack',
                        label: 'Stack',
                        title: 'Software, virtualization, kernel, firmware & protocol layers with runs-on pins',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = canvasPerspective === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-perspective-option={opt.id}
                        aria-pressed={active}
                        title={opt.title}
                        onClick={() => onCanvasPerspectiveChange(opt.id)}
                        className={`h-[22px] cursor-pointer rounded-md px-2 text-[10.5px] font-semibold transition ${
                          active
                            ? isDark
                              ? 'bg-sky-500/25 text-sky-200 shadow-xs'
                              : 'bg-white text-slate-900 shadow-xs'
                            : isDark
                              ? 'text-slate-400 hover:text-slate-200'
                              : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* 5. Focus-on-Demand Wire Toggle (Focus hides spaghetti until pick/hover · All shows every wire) */}
            {onWireFocusModeChange && (
              <>
                <span
                  aria-hidden="true"
                  className="mx-0.5 hidden h-3.5 w-px shrink-0 md:inline-block"
                  style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                />
                <button
                  type="button"
                  data-iso-ui="wire-focus-toggle"
                  data-wire-focus-mode={wireFocusMode}
                  aria-pressed={wireFocusMode === 'focus'}
                  title={
                    wireFocusMode === 'focus'
                      ? 'Focus mode: hides secondary wires until you hover or click a block/wire. Click to show all wires.'
                      : 'Showing all wires. Click to switch back to Focus mode (hide until picked).'
                  }
                  onClick={() =>
                    onWireFocusModeChange(wireFocusMode === 'focus' ? 'all' : 'focus')
                  }
                  className={`hidden h-[26px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[10.5px] font-semibold transition md:inline-flex ${
                    wireFocusMode === 'focus'
                      ? isDark
                        ? 'bg-emerald-500/18 text-emerald-300 hover:bg-emerald-500/28'
                        : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : isDark
                        ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                        : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900'
                  }`}
                >
                  <Route size={11} className="shrink-0" />
                  <span>{wireFocusMode === 'focus' ? 'Wires: Focus' : 'Wires: All'}</span>
                </button>
              </>
            )}
          </div>

          {/* Slim Guided Flow Packet Status Pill (shown ONLY when a guided flow step is active) */}
          {activeStep && packetStatus && (
            <div
              data-iso-ui="live-packet-banner"
              className="pointer-events-auto inline-flex h-[34px] min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden rounded-xl border px-2 text-[11px] shadow-md backdrop-blur-md sm:px-2.5 sm:text-[11.5px]"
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
                  title={`Center directly on ${packetStatus.focused?.name ?? packetStatus.focusedLabel}`}
                  onClick={() => onLocatePacket(activeStep.focusEntityId)}
                  className="hidden shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#0284C7] ring-1 ring-inset ring-sky-500/35 transition hover:bg-sky-500/25 dark:text-sky-300 sm:inline-flex"
                >
                  <Crosshair size={11} />
                  <span>Locate</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Compact Right-Side Setup Pill (hidden during active flows and on <640px mobile where TopBar 4/9 + View menu own setup) */}
        {showSetupPill && stackProfile && (
          <div
            data-iso-ui="stack-status-strip"
            data-stack-display-mode={stackDisplayMode}
            className="pointer-events-auto hidden h-[34px] max-w-full shrink-0 items-center gap-1 rounded-xl border px-2 text-[10.5px] shadow-md backdrop-blur-md sm:inline-flex"
            style={glassStyle}
          >
            <span
              title={`${stackProfile.decidedCount}/${stackProfile.totalLayers} layers decided · ${stackProfile.activeEntityCount} active · ${stackProfile.bypassedEntityCount} bypassed`}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold tabular-nums"
            >
              <SlidersHorizontal size={10.5} className="shrink-0 text-[#0284C7] dark:text-sky-400" />
              <span>
                Setup ({stackProfile.decidedCount}/{stackProfile.totalLayers})
              </span>
            </span>

            {onSetStackDisplayMode && (
              <>
                <span
                  aria-hidden="true"
                  className="mx-0.5 h-3.5 w-px shrink-0"
                  style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                />
                <div
                  role="group"
                  aria-label="Bypassed blocks visibility"
                  className={`inline-flex shrink-0 items-center rounded-lg border p-0.5 font-mono text-[9.5px] font-semibold ${
                    isDark
                      ? 'border-slate-700 bg-slate-900/90'
                      : 'border-slate-200 bg-slate-100/90'
                  }`}
                >
                  <button
                    type="button"
                    data-stack-mode-btn="hide-bypassed"
                    aria-pressed={stackDisplayMode === 'hide-bypassed'}
                    title="Hide bypassed blocks & re-pack schematic to your active setup"
                    onClick={() => onSetStackDisplayMode('hide-bypassed')}
                    className={`cursor-pointer rounded-md px-1.5 py-0.5 transition ${
                      stackDisplayMode === 'hide-bypassed'
                        ? 'bg-[#0284C7] text-white shadow-2xs'
                        : isDark
                          ? 'text-slate-300 hover:text-white'
                          : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Hide
                  </button>
                  <button
                    type="button"
                    data-stack-mode-btn="dim-bypassed"
                    aria-pressed={stackDisplayMode === 'dim-bypassed'}
                    title="Fade bypassed blocks while keeping surrounding context"
                    onClick={() => onSetStackDisplayMode('dim-bypassed')}
                    className={`cursor-pointer rounded-md px-1.5 py-0.5 transition ${
                      stackDisplayMode === 'dim-bypassed'
                        ? 'bg-[#0284C7] text-white shadow-2xs'
                        : isDark
                          ? 'text-slate-300 hover:text-white'
                          : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Dim
                  </button>
                </div>
              </>
            )}

            {hasBuilderOpener && (
              <>
                <span
                  aria-hidden="true"
                  className="mx-0.5 h-3.5 w-px shrink-0"
                  style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                />
                <button
                  type="button"
                  data-iso-ui="stack-edit-btn"
                  onClick={handleEditStackClick}
                  title="Edit your custom setup layers"
                  className={`inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg px-1.5 py-0.5 font-semibold transition ${
                    isDark
                      ? 'text-sky-300 hover:bg-white/10 hover:text-white'
                      : 'text-[#0284C7] hover:bg-sky-50 hover:text-sky-800'
                  }`}
                >
                  Edit
                </button>
              </>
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
                    title={`Jump to any of ${stepSpanItems.length} entities in this step`}
                    onClick={() => setSpanOverflowOpen((v) => !v)}
                    className={`inline-flex cursor-pointer items-center gap-0.5 rounded-lg px-1.5 py-0.5 font-mono text-[9.5px] font-bold transition ${
                      isDark
                        ? 'text-sky-300 hover:bg-white/10'
                        : 'text-[#0284C7] hover:bg-slate-900/5'
                    }`}
                  >
                    <span>+{extraSpanItems.length}</span>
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
                              {it.rootEntity.shortLabel || it.rootEntity.name}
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
              title="Re-center camera on the active flow step"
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
