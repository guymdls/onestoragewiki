import React, { useMemo } from 'react';
import { ChevronUp, SlidersHorizontal } from 'lucide-react';
import type { Flow, PlaneId } from '../../schema/atlas';
import { CANVAS_PALETTE, hexToRgba } from './isoMath';

export interface IsoCadControlsProps {
  theme: 'light' | 'dark';
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  explodeFactor: number;
  onExplodeFactorChange: (factor: number) => void;
  onToggleExplode: () => void;
  showSpecLayers?: boolean;
  onShowSpecLayersChange?: (show: boolean) => void;
  showSpecGovernanceLinks?: boolean;
  onShowSpecGovernanceLinksChange?: (show: boolean) => void;
  showHeatsink: boolean;
  onShowHeatsinkChange: (show: boolean) => void;
  xrayMode: boolean;
  onXrayModeChange: (xray: boolean) => void;
  showCalloutLabels: boolean;
  onShowCalloutLabelsChange: (show: boolean) => void;
  showSpecDots?: boolean;
  onShowSpecDotsChange?: (show: boolean) => void;
  livePacketsActive: boolean;
  onLivePacketsActiveChange: (active: boolean) => void;
  activePlanes: PlaneId[];
  onTogglePlane?: (plane: PlaneId) => void;
  flows?: Flow[];
  hasActiveGuidedFlow?: boolean;
  onStartFlow?: (flowId: string) => void;
}

interface DataPathRowMeta {
  plane: PlaneId;
  label: string;
  color: string;
}

const DATA_PATH_ROWS: DataPathRowMeta[] = [
  { plane: 'in-band-data', label: 'DMA Data', color: '#0284C7' },
  { plane: 'control-admin', label: 'Cmd / Doorbell', color: '#EC4899' },
  { plane: 'oob-management', label: 'OOB SMBus', color: '#F59E0B' },
  { plane: 'security-crypto', label: 'Security', color: '#8B5CF6' },
  { plane: 'mutation-fault', label: 'Fault / Mutation', color: '#E11D48' },
];

interface PillSwitchProps {
  checked: boolean;
  onChange: () => void;
  activeColor?: string;
  isDark: boolean;
  ariaLabel: string;
}

const PillSwitch: React.FC<PillSwitchProps> = ({
  checked,
  onChange,
  activeColor = '#0284C7',
  isDark,
  ariaLabel,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={onChange}
    className="relative inline-flex h-[17px] w-[31px] shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
    style={{
      backgroundColor: checked
        ? activeColor
        : isDark
          ? 'rgba(51, 65, 85, 0.9)'
          : '#CBD5E1',
    }}
  >
    <span
      className="inline-block h-[13px] w-[13px] rounded-full bg-white shadow-sm transition-transform duration-150"
      style={{
        transform: checked ? 'translateX(14px)' : 'translateX(0px)',
      }}
    />
  </button>
);

export const IsoCadControls: React.FC<IsoCadControlsProps> = ({
  theme,
  isOpen,
  onOpenChange,
  explodeFactor,
  onExplodeFactorChange,
  onToggleExplode,
  showSpecGovernanceLinks = false,
  onShowSpecGovernanceLinksChange,
  xrayMode,
  onXrayModeChange,
  showCalloutLabels,
  onShowCalloutLabelsChange,
  showSpecDots = false,
  onShowSpecDotsChange,
  livePacketsActive,
  onLivePacketsActiveChange,
  activePlanes,
  onTogglePlane,
}) => {
  const isDark = theme === 'dark';
  const palette = CANVAS_PALETTE[theme];
  const activePlaneSet = useMemo(() => new Set(activePlanes), [activePlanes]);
  const explodePercent = Math.round(explodeFactor * 100);

  const cardSurface: React.CSSProperties = {
    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.93)' : 'rgba(255, 255, 255, 0.96)',
    borderColor: isDark ? 'rgba(51, 65, 85, 0.85)' : '#E2E8F0',
    color: palette.text,
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        data-iso-ui="cad-controls-toggle"
        aria-expanded={false}
        title="Expand 3D CAD controls & plane filters"
        onClick={() => onOpenChange(true)}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className="pointer-events-auto inline-flex h-[30px] cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold shadow-sm backdrop-blur-md transition hover:opacity-95"
        style={cardSurface}
      >
        <SlidersHorizontal size={12} className="shrink-0 text-[#0284C7]" />
        <span>CAD</span>
        {explodePercent > 0 && (
          <span className="rounded bg-sky-500/15 px-1 py-0.2 font-mono text-[9px] font-bold tabular-nums text-[#0284C7] dark:text-sky-300">
            {explodePercent}%
          </span>
        )}
      </button>
    );
  }

  return (
    <div
      data-iso-ui="cad-controls"
      className="pointer-events-auto flex w-[208px] flex-col gap-2 rounded-2xl border p-2.5 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.16)] backdrop-blur-md"
      style={cardSurface}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {/* Compact Clickable Header to Collapse */}
      <button
        type="button"
        aria-expanded={true}
        title="Collapse CAD controls"
        aria-label="Collapse CAD controls"
        onClick={() => onOpenChange(false)}
        className="flex w-full cursor-pointer items-center justify-between gap-1 rounded-md text-left transition hover:opacity-85"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <SlidersHorizontal size={11.5} className="shrink-0 text-[#0284C7]" />
          <span className="truncate font-mono text-[10px] font-extrabold uppercase tracking-wider">
            CAD Controls
          </span>
        </span>
        <span className="rounded-md p-0.5 opacity-65 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10">
          <ChevronUp size={13} />
        </span>
      </button>

      {/* Z-Stack Explode */}
      <div
        className="border-t pt-1.5"
        style={{ borderColor: isDark ? 'rgba(51, 65, 85, 0.6)' : '#F1F5F9' }}
      >
        <div className="mb-1 flex items-center justify-between gap-1">
          <span
            className="font-mono text-[9px] font-bold uppercase tracking-wider"
            style={{ color: palette.mutedText }}
          >
            Z-Stack Explode
          </span>
          <div className="flex items-center gap-1">
            <span className="font-mono text-[10px] font-bold text-[#0284C7] tabular-nums dark:text-sky-400">
              {explodePercent}%
            </span>
            <button
              type="button"
              onClick={onToggleExplode}
              className="rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider transition hover:bg-black/5 dark:hover:bg-white/10"
              style={{
                borderColor: isDark ? '#334155' : '#CBD5E1',
                backgroundColor:
                  explodePercent > 0
                    ? hexToRgba('#0284C7', isDark ? 0.22 : 0.1)
                    : isDark
                      ? 'rgba(30, 41, 59, 0.7)'
                      : '#F8FAFC',
                color: explodePercent > 0 ? (isDark ? '#38BDF8' : '#0284C7') : palette.text,
              }}
            >
              {explodePercent >= 46 ? 'Collapse' : 'Explode'}
            </button>
          </div>
        </div>
        <input
          type="range"
          aria-label="Z-Stack Explode percentage"
          min={0}
          max={100}
          step={1}
          value={explodePercent}
          onChange={(e) => onExplodeFactorChange(Number(e.target.value) / 100)}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-[#0284C7] dark:bg-slate-700"
        />
      </div>

      {/* Compact CAD Layer Toggles */}
      <div
        className="flex flex-col gap-1.5 border-t pt-1.5 text-[11px] font-medium"
        style={{ borderColor: isDark ? 'rgba(51, 65, 85, 0.6)' : '#F1F5F9' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <span
              aria-hidden
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px] border border-dashed"
              style={{
                backgroundColor: showSpecGovernanceLinks
                  ? isDark
                    ? 'rgba(139, 92, 246, 0.28)'
                    : 'rgba(124, 58, 237, 0.16)'
                  : 'transparent',
                borderColor: '#7C3AED',
              }}
            />
            <span className="truncate">Spec Governance Links</span>
          </span>
          <PillSwitch
            checked={showSpecGovernanceLinks}
            onChange={() => onShowSpecGovernanceLinksChange?.(!showSpecGovernanceLinks)}
            activeColor="#7C3AED"
            isDark={isDark}
            ariaLabel="Toggle Spec Governance Links"
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate">X-Ray / Wireframe</span>
          <PillSwitch
            checked={xrayMode}
            onChange={() => onXrayModeChange(!xrayMode)}
            isDark={isDark}
            ariaLabel="Toggle X-Ray / Wireframe"
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate">3D Callout Labels</span>
          <PillSwitch
            checked={showCalloutLabels}
            onChange={() => onShowCalloutLabelsChange(!showCalloutLabels)}
            isDark={isDark}
            ariaLabel="Toggle 3D Callout Labels"
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <span aria-hidden className="inline-flex shrink-0 items-center gap-0.5">
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: '#0284C7', opacity: showSpecDots ? 1 : 0.35 }}
              />
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: '#7C3AED', opacity: showSpecDots ? 1 : 0.35 }}
              />
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: '#059669', opacity: showSpecDots ? 1 : 0.35 }}
              />
            </span>
            <span className="truncate">Spec Dots on Chips</span>
          </span>
          <PillSwitch
            checked={showSpecDots}
            onChange={() => onShowSpecDotsChange?.(!showSpecDots)}
            activeColor="#0284C7"
            isDark={isDark}
            ariaLabel="Toggle Spec Dots on Chips"
          />
        </div>
      </div>

      {/* Live Data Paths (All 5 Semantic Planes + Pause/Play) */}
      <div
        className="flex flex-col gap-1.5 border-t pt-1.5"
        style={{ borderColor: isDark ? 'rgba(51, 65, 85, 0.6)' : '#F1F5F9' }}
      >
        <div className="flex items-center justify-between gap-1">
          <span
            className="font-mono text-[9px] font-bold uppercase tracking-wider"
            style={{ color: palette.mutedText }}
          >
            Live Data Paths
          </span>
          <button
            type="button"
            onClick={() => onLivePacketsActiveChange(!livePacketsActive)}
            className="rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider transition hover:bg-black/5 dark:hover:bg-white/10"
            style={{
              borderColor: isDark ? '#334155' : '#CBD5E1',
              backgroundColor: !livePacketsActive
                ? hexToRgba('#0284C7', isDark ? 0.22 : 0.1)
                : isDark
                  ? 'rgba(30, 41, 59, 0.7)'
                  : '#F8FAFC',
              color: !livePacketsActive ? (isDark ? '#38BDF8' : '#0284C7') : palette.text,
            }}
          >
            {livePacketsActive ? 'Pause' : 'Play'}
          </button>
        </div>

        {DATA_PATH_ROWS.map((row) => {
          const isPlaneOn = activePlaneSet.has(row.plane);
          return (
            <div
              key={row.plane}
              className="flex items-center justify-between gap-1.5 text-[10.5px] font-medium"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: row.color,
                    opacity: isPlaneOn ? 1 : 0.35,
                  }}
                />
                <span
                  className="truncate"
                  style={{ opacity: isPlaneOn ? 1 : 0.55 }}
                >
                  {row.label}
                </span>
              </div>
              <PillSwitch
                checked={isPlaneOn}
                onChange={() => onTogglePlane?.(row.plane)}
                activeColor={row.color}
                isDark={isDark}
                ariaLabel={`Toggle ${row.label}`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
