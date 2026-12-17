import React, { useMemo, useState } from 'react';
import { Crosshair, Layers, Sparkles, Zap } from 'lucide-react';
import type { IsoLayoutMode, ResolvedIsoLayoutMode } from '../../layout/elkIsoLayout';
import type { BusLink, Entity, Flow, FlowStep } from '../../schema/atlas';
import {
  CANVAS_PALETTE,
  PLANE_THEME,
  formatBusInterconnectBadge,
  hexToRgba,
  truncateText,
} from './isoMath';

export interface IsoLevelBarProps {
  entities: Entity[];
  buses: BusLink[];
  flows?: Flow[];
  zoomEntityId: string | null;
  layoutMode: IsoLayoutMode;
  effectiveMode: ResolvedIsoLayoutMode;
  activeFlow?: Flow | null;
  activeStep?: FlowStep | null;
  activeStepDisplayNumber?: number;
  totalVisibleSteps?: number;
  /** Visible ancestor id when the focused entity is collapsed inside an L1/L2 block. */
  visibleFocusContainerId?: string | null;
  theme: 'light' | 'dark';
  onSelectLevel: (level: ResolvedIsoLayoutMode) => void;
  onZoomOut?: () => void;
  onNavigateToEntity: (
    entityId: string | null,
    options?: { preserveLayoutMode?: boolean },
  ) => void;
  onSelectEntity?: (entityId: string) => void;
  onStartFlow?: (flowId: string) => void;
  onLocatePacket?: (entityId: string) => void;
}

interface LevelOption {
  id: ResolvedIsoLayoutMode;
  code: 'L1' | 'L2' | 'L3';
  label: string;
  description: string;
}

const LEVEL_OPTIONS: LevelOption[] = [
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

export const IsoLevelBar: React.FC<IsoLevelBarProps> = ({
  entities,
  buses,
  zoomEntityId,
  effectiveMode,
  activeStep = null,
  activeStepDisplayNumber = 1,
  totalVisibleSteps = 1,
  visibleFocusContainerId = null,
  theme,
  onSelectLevel,
  onLocatePacket,
}) => {
  const palette = CANVAS_PALETTE[theme];
  const isDark = theme === 'dark';

  const entityById = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);
  const busById = useMemo(() => new Map(buses.map((b) => [b.id, b])), [buses]);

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

  return (
    <div
      data-iso-ui="level-bar"
      className="pointer-events-none flex max-w-full flex-wrap items-center gap-2"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {/* Crisp Compact Segmented L1 System | L2 Board | L3 Silicon Switcher */}
      <div
        role="group"
        aria-label="Semantic abstraction level"
        className="pointer-events-auto inline-flex items-center gap-0.5 rounded-xl border p-1 shadow-md backdrop-blur-md"
        style={glassStyle}
      >
        {LEVEL_OPTIONS.map((opt) => {
          const isActive = effectiveMode === opt.id;
          const jumpsToRoot = opt.id === 'macro' && zoomEntityId !== null;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={isActive}
              title={
                jumpsToRoot
                  ? `${opt.description} — click to jump up to top-level L1 System map`
                  : opt.description
              }
              onClick={() => onSelectLevel(opt.id)}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold transition-all ${
                isActive
                  ? 'bg-[#0284C7] text-white shadow-sm'
                  : isDark
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
              }`}
            >
              <span
                className={`rounded px-1 py-0.5 font-mono text-[9.5px] font-bold leading-none tracking-tight ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : isDark
                      ? 'bg-slate-800 text-sky-300'
                      : 'bg-slate-200/85 text-slate-700'
                }`}
              >
                {opt.code}
              </span>
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Slim Guided Flow Packet Status Pill (shown ONLY when a guided flow step is active) */}
      {activeStep && packetStatus && (
        <div
          data-iso-ui="live-packet-banner"
          className="pointer-events-auto inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11.5px] shadow-md backdrop-blur-md"
          style={{
            ...glassStyle,
            borderColor: hexToRgba(packetStatus.planeColor, isDark ? 0.55 : 0.42),
          }}
        >
          <span
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
            style={{ backgroundColor: packetStatus.planeColor }}
          >
            <Zap size={10.5} className="fill-current" />
            <span>
              Step {activeStepDisplayNumber}/{totalVisibleSteps}
            </span>
          </span>

          <span className="hidden opacity-70 sm:inline">Packet at</span>

          <span className="inline-flex items-center gap-1 font-semibold">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: packetStatus.focused?.zoneColor || packetStatus.planeColor,
              }}
            />
            <span>{truncateText(packetStatus.focusedLabel, 20)}</span>
            {packetStatus.containerLabel && (
              <span
                className="hidden rounded px-1 py-0.5 font-mono text-[9.5px] font-medium md:inline"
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
              className="hidden rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold lg:inline"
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
              className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#0284C7] ring-1 ring-inset ring-sky-500/35 transition hover:bg-sky-500/25 dark:text-sky-300"
            >
              <Crosshair size={11} />
              <span>Locate</span>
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
