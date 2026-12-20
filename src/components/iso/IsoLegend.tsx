import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { DIRECTION_COLORS } from '../../lib/specTrace';
import {
  CANVAS_PALETTE,
  WIRE_STYLE_FAMILIES,
  getWireStyleFamilyForTheme,
  hexToRgba,
  type WireStyleFamily,
} from './isoMath';

export interface IsoLegendProps {
  theme: 'light' | 'dark';
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  showSpecLayers?: boolean;
  onToggleSpecLayers?: () => void;
}

const WireSwatchSvg: React.FC<{
  family: WireStyleFamily;
  isDark: boolean;
  bgColor: string;
}> = ({ family, isDark, bgColor }) => {
  const c = family.color;

  if (family.pattern === 'twin-rail') {
    return (
      <svg
        width="26"
        height="8"
        viewBox="0 0 26 8"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        <line x1="1" y1="4" x2="25" y2="4" stroke={hexToRgba(c, isDark ? 0.25 : 0.16)} strokeWidth="6" strokeLinecap="round" />
        <line x1="1" y1="2.4" x2="25" y2="2.4" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
        <line x1="1" y1="5.6" x2="25" y2="5.6" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (family.pattern === 'dual-track') {
    return (
      <svg
        width="26"
        height="8"
        viewBox="0 0 26 8"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        <line x1="1" y1="2.7" x2="25" y2="2.7" stroke={c} strokeWidth="1.25" strokeLinecap="round" />
        <line x1="1" y1="5.3" x2="25" y2="5.3" stroke={c} strokeWidth="1.25" strokeLinecap="round" />
      </svg>
    );
  }

  if (family.pattern === 'wide-ribbon') {
    return (
      <svg
        width="26"
        height="8"
        viewBox="0 0 26 8"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        <line x1="1" y1="4" x2="25" y2="4" stroke={hexToRgba(c, isDark ? 0.3 : 0.22)} strokeWidth="6.4" strokeLinecap="round" />
        <line x1="1" y1="4" x2="25" y2="4" stroke={c} strokeWidth="4.2" strokeLinecap="round" />
        <line x1="1.5" y1="4" x2="24.5" y2="4" stroke={bgColor} strokeWidth="1.3" strokeLinecap="round" />
        <line x1="1.5" y1="4" x2="24.5" y2="4" stroke={c} strokeWidth="0.65" strokeLinecap="round" />
      </svg>
    );
  }

  if (family.pattern === 'power-ticks') {
    return (
      <svg
        width="26"
        height="8"
        viewBox="0 0 26 8"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        <line x1="1" y1="4" x2="25" y2="4" stroke={hexToRgba(c, isDark ? 0.28 : 0.2)} strokeWidth="5.4" strokeLinecap="round" />
        <line x1="1" y1="4" x2="25" y2="4" stroke={c} strokeWidth="3" strokeLinecap="round" />
        <line
          x1="4"
          y1="4"
          x2="23"
          y2="4"
          stroke={isDark ? '#FEF3C7' : '#FFF7ED'}
          strokeWidth="4.6"
          strokeDasharray="1.3 5.4"
          strokeLinecap="butt"
          strokeOpacity="0.88"
        />
      </svg>
    );
  }

  if (family.pattern === 'dotted-chain') {
    return (
      <svg
        width="26"
        height="8"
        viewBox="0 0 26 8"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        <line
          x1="2"
          y1="4"
          x2="24"
          y2="4"
          stroke={c}
          strokeWidth="2.3"
          strokeDasharray="1.6 3.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (family.pattern === 'dash-dot') {
    return (
      <svg
        width="26"
        height="8"
        viewBox="0 0 26 8"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        <line
          x1="1.5"
          y1="4"
          x2="24.5"
          y2="4"
          stroke={c}
          strokeWidth="2.1"
          strokeDasharray="7.5 2.8 1.8 2.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // short-dash (control-ipc)
  return (
    <svg
      width="26"
      height="8"
      viewBox="0 0 26 8"
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      <line
        x1="1"
        y1="4"
        x2="25"
        y2="4"
        stroke={c}
        strokeWidth="2.1"
        strokeDasharray="4.8 2.8"
        strokeLinecap="butt"
      />
    </svg>
  );
};

export const IsoLegend: React.FC<IsoLegendProps> = ({
  theme,
  isOpen,
  onOpenChange,
  showSpecLayers = true,
  onToggleSpecLayers,
}) => {
  const isDark = theme === 'dark';
  const palette = CANVAS_PALETTE[theme];
  const themedFamilies = WIRE_STYLE_FAMILIES.map((f) => getWireStyleFamilyForTheme(f, theme));
  const dividerColor = isDark ? 'rgba(51, 65, 85, 0.6)' : '#F1F5F9';

  const cardSurface: React.CSSProperties = {
    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.93)' : 'rgba(255, 255, 255, 0.96)',
    borderColor: isDark ? 'rgba(51, 65, 85, 0.85)' : '#E2E8F0',
    color: palette.text,
  };

  if (!isOpen) {
    const previewSwatches = [
      themedFamilies[0].color,
      themedFamilies[2].color,
      themedFamilies[3].color,
      themedFamilies[4].color,
    ];
    return (
      <button
        type="button"
        data-iso-ui="legend-toggle"
        title="Expand Visual Legend (L)"
        aria-label="Expand Visual Legend"
        onClick={() => onOpenChange(true)}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-semibold shadow-md backdrop-blur-md transition hover:opacity-95"
        style={cardSurface}
      >
        <span aria-hidden="true" className="inline-flex items-center gap-0.5">
          {previewSwatches.map((hex, i) => (
            <span
              key={i}
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: hex }}
            />
          ))}
        </span>
        <span>Legend</span>
        <kbd
          className="rounded border px-1 py-px font-mono text-[8.5px] font-bold leading-none opacity-75"
          style={{
            borderColor: isDark ? '#475569' : '#CBD5E1',
            backgroundColor: isDark ? 'rgba(30, 41, 59, 0.8)' : '#F8FAFC',
          }}
        >
          L
        </kbd>
        <ChevronDown size={12} className="opacity-70" />
      </button>
    );
  }

  return (
    <div
      data-iso-ui="iso-legend"
      className="pointer-events-auto flex w-[208px] shrink-0 flex-col gap-1.5 rounded-2xl border p-2 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.16)] backdrop-blur-md"
      style={cardSurface}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-1 px-0.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-0.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: themedFamilies[0].color }} />
            <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: themedFamilies[2].color }} />
            <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: themedFamilies[3].color }} />
          </span>
          <span className="truncate font-mono text-[9.5px] font-extrabold uppercase tracking-wider">
            Legend
          </span>
          <kbd
            className="rounded border px-1 py-px font-mono text-[8px] font-bold leading-none opacity-65"
            style={{
              borderColor: isDark ? '#475569' : '#CBD5E1',
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.7)' : '#F8FAFC',
            }}
          >
            L
          </kbd>
        </div>
        <button
          type="button"
          title="Collapse Legend (L)"
          aria-label="Collapse Legend"
          onClick={() => onOpenChange(false)}
          className="rounded-md p-0.5 opacity-60 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
        >
          <ChevronUp size={12.5} />
        </button>
      </div>

      {/* Section 1: Wires & Buses (All 7 Families) */}
      <div className="border-t pt-1.5" style={{ borderColor: dividerColor }}>
        <div
          className="mb-1 px-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider"
          style={{ color: palette.mutedText }}
        >
          Wires &amp; Buses
        </div>
        <div className="flex flex-col gap-[3px]">
          {themedFamilies.map((fam) => (
            <div
              key={fam.id}
              className="flex items-center gap-1.5 px-0.5 text-[10px] leading-tight"
            >
              <WireSwatchSvg family={fam} isDark={isDark} bgColor={palette.surface} />
              <span className="truncate font-medium" style={{ color: palette.text }}>
                {fam.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Section 2: I/O Trace & Specs */}
      <div className="border-t pt-1.5" style={{ borderColor: dividerColor }}>
        <div
          className="mb-1 px-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider"
          style={{ color: palette.mutedText }}
        >
          I/O Trace &amp; Specs
        </div>
        <div className="grid grid-cols-2 gap-x-1.5 gap-y-[3px] px-0.5 text-[10px] leading-tight">
          <div className="flex items-center gap-1">
            <span
              className="font-mono text-[10px] font-extrabold"
              style={{ color: DIRECTION_COLORS.in }}
            >
              ← IN
            </span>
            <span className="truncate opacity-75">Inbound</span>
          </div>
          <div className="flex items-center gap-1">
            <span
              className="font-mono text-[10px] font-extrabold"
              style={{ color: DIRECTION_COLORS.out }}
            >
              → OUT
            </span>
            <span className="truncate opacity-75">Outbound</span>
          </div>
          <div className="flex items-center gap-1">
            <span
              className="font-mono text-[10px] font-extrabold"
              style={{ color: DIRECTION_COLORS.bi }}
            >
              ⇄ I/O
            </span>
            <span className="truncate opacity-75">Duplex</span>
          </div>
          <div className="flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-flex h-[13px] w-[13px] shrink-0 items-center justify-center rounded-full font-mono text-[8.5px] font-extrabold text-white"
              style={{ backgroundColor: DIRECTION_COLORS.in }}
            >
              1
            </span>
            <span className="truncate font-medium">Port ①</span>
          </div>
          <div className="flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-flex h-[13px] min-w-[13px] shrink-0 items-center justify-center rounded px-0.5 font-mono text-[8.5px] font-extrabold text-white"
              style={{ backgroundColor: '#0284C7' }}
            >
              1
            </span>
            <span className="truncate font-medium">Spec Lens</span>
          </div>
          <div className="flex items-center gap-1">
            <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-0.5">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#0284C7]" />
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#7C3AED]" />
            </span>
            <span className="truncate font-medium">Spec Dots</span>
          </div>
        </div>
      </div>

      {/* Section 3: 3D Layers */}
      <div className="border-t pt-1.5" style={{ borderColor: dividerColor }}>
        <div
          className="mb-1 px-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider"
          style={{ color: palette.mutedText }}
        >
          3D Layers
        </div>
        <div className="flex items-center justify-between gap-1 px-0.5 text-[9.5px] font-medium leading-tight">
          <span className="inline-flex min-w-0 items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border"
              style={{
                backgroundColor: isDark ? '#1E3A2F' : '#D1FAE5',
                borderColor: isDark ? '#34D399' : '#059669',
              }}
            />
            <span className="truncate">Solid PCB (Z=0)</span>
          </span>
          <button
            type="button"
            disabled={!onToggleSpecLayers}
            onClick={onToggleSpecLayers}
            title={onToggleSpecLayers ? 'Toggle SW & Spec Glass planes' : undefined}
            className="inline-flex min-w-0 items-center gap-1 transition-opacity disabled:cursor-default"
            style={{ opacity: showSpecLayers ? 1 : 0.5 }}
          >
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border border-dashed"
              style={{
                backgroundColor: showSpecLayers
                  ? isDark
                    ? 'rgba(56, 189, 248, 0.24)'
                    : 'rgba(14, 165, 233, 0.18)'
                  : 'transparent',
                borderColor: '#0284C7',
              }}
            />
            <span className="truncate">Glass (Z+1/2)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
