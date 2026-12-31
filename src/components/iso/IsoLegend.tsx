import React from 'react';
import { ChevronUp } from 'lucide-react';
import { DIRECTION_COLORS } from '../../lib/specTrace';
import { ENTITY_TYPE_BADGE_STYLES, type EntityTypeBadgeCode } from './IsoBlock';
import {
  CANVAS_PALETTE,
  WIRE_STYLE_FAMILIES,
  getWireStyleFamilyForTheme,
} from './isoMath';

const PHYSICAL_BADGE_KEYS: Array<{ code: EntityTypeBadgeCode; shortDesc: string }> = [
  { code: 'HW', shortDesc: 'Silicon' },
  { code: 'MEM', shortDesc: 'Memory' },
];

const NON_PHYSICAL_BADGE_KEYS: Array<{ code: EntityTypeBadgeCode; shortDesc: string }> = [
  { code: 'SW', shortDesc: 'Software' },
  { code: 'FW', shortDesc: 'Firmware' },
  { code: 'VIRT', shortDesc: 'Virtual' },
  { code: 'PROTO', shortDesc: 'Protocol' },
  { code: 'LOGICAL', shortDesc: 'Logical' },
  { code: 'SPEC', shortDesc: 'Spec' },
];

export interface IsoLegendProps {
  theme: 'light' | 'dark';
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  showSpecLayers?: boolean;
  onToggleSpecLayers?: () => void;
  showSpecGovernanceLinks?: boolean;
  onToggleSpecGovernanceLinks?: () => void;
}

export const IsoLegend: React.FC<IsoLegendProps> = ({
  theme,
  isOpen,
  onOpenChange,
  showSpecGovernanceLinks = false,
  onToggleSpecGovernanceLinks,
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
    ];
    return (
      <button
        type="button"
        data-iso-ui="legend-toggle"
        aria-expanded={false}
        title="Expand Visual Legend (L)"
        aria-label="Expand Visual Legend"
        onClick={() => onOpenChange(true)}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className="pointer-events-auto inline-flex h-[30px] cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold shadow-sm backdrop-blur-md transition hover:opacity-95"
        style={cardSurface}
      >
        <span aria-hidden="true" className="inline-flex items-center gap-0.5">
          {previewSwatches.map((hex, i) => (
            <span
              key={i}
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: hex }}
            />
          ))}
        </span>
        <span>Legend</span>
        <kbd
          className="hidden rounded border px-1 py-px font-mono text-[8.5px] font-bold leading-none opacity-70 sm:inline"
          style={{
            borderColor: isDark ? '#475569' : '#CBD5E1',
            backgroundColor: isDark ? 'rgba(30, 41, 59, 0.8)' : '#F8FAFC',
          }}
        >
          L
        </kbd>
      </button>
    );
  }

  return (
    <div
      data-iso-ui="iso-legend"
      className="pointer-events-auto flex w-[220px] shrink-0 flex-col gap-1 rounded-2xl border p-2 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.16)] backdrop-blur-md"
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

      {/* Section 1: 3 Clean Line Styles (Data Solid · Control Dashed · OOB Dotted) */}
      <div className="border-t pt-1" style={{ borderColor: dividerColor }}>
        <div
          className="mb-0.5 px-0.5 font-mono text-[8px] font-bold uppercase tracking-wider"
          style={{ color: palette.mutedText }}
        >
          Wires (3 Styles · Click to Trace)
        </div>
        <div data-iso-ui="legend-3-line-styles" className="flex flex-col gap-[3px]">
          <div className="flex items-center gap-1.5 px-0.5 text-[9.5px] leading-tight">
            <svg width="26" height="8" viewBox="0 0 26 8" aria-hidden="true" className="shrink-0">
              <line x1="1" y1="4" x2="21" y2="4" stroke={isDark ? '#60A5FA' : '#2563EB'} strokeWidth="2.8" strokeLinecap="round" />
              <polygon points="19,1.2 25.5,4 19,6.8" fill={isDark ? '#60A5FA' : '#2563EB'} />
            </svg>
            <span className="truncate font-medium" style={{ color: palette.text }}>
              Data Path (Solid · BW)
            </span>
          </div>
          <div className="flex items-center gap-1.5 px-0.5 text-[9.5px] leading-tight">
            <svg width="26" height="8" viewBox="0 0 26 8" aria-hidden="true" className="shrink-0">
              <line x1="1" y1="4" x2="21" y2="4" stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="1.6" strokeDasharray="4.5 2.8" strokeLinecap="round" />
              <polygon points="19.5,1.6 25,4 19.5,6.4" fill={isDark ? '#38BDF8' : '#0284C7'} />
            </svg>
            <span className="truncate font-medium" style={{ color: palette.text }}>
              Control / Doorbells (Dashed)
            </span>
          </div>
          <div className="flex items-center gap-1.5 px-0.5 text-[9.5px] leading-tight">
            <svg width="26" height="8" viewBox="0 0 26 8" aria-hidden="true" className="shrink-0">
              <line x1="1" y1="4" x2="24" y2="4" stroke={isDark ? '#F59E0B' : '#D97706'} strokeWidth="1.7" strokeDasharray="1.8 3.2" strokeLinecap="round" />
            </svg>
            <span className="truncate font-medium" style={{ color: palette.text }}>
              OOB / Mgmt (Dotted)
            </span>
          </div>
        </div>
      </div>

      {/* Section 2: 4 Clean Visual Types (Solid 3D HW · MEM + Regions · Flat 2D Code · Spec Overlay) */}
      <div
        data-iso-ui="legend-entity-types"
        className="border-t pt-1"
        style={{ borderColor: dividerColor }}
      >
        <div
          className="mb-0.5 px-0.5 font-mono text-[8px] font-bold uppercase tracking-wider"
          style={{ color: palette.mutedText }}
        >
          1–2 · Physical 3D (HW &amp; MEM Regions)
        </div>
        <div
          data-iso-ui="legend-physical-types"
          className="mb-1 grid grid-cols-2 gap-x-1 gap-y-[2.5px] px-0.5 text-[8.5px] leading-tight"
        >
          {PHYSICAL_BADGE_KEYS.map(({ code, shortDesc }) => {
            const st = ENTITY_TYPE_BADGE_STYLES[code];
            return (
              <div key={code} className="flex min-w-0 items-center gap-1">
                <span
                  className="inline-flex shrink-0 items-center justify-center rounded-full border border-solid px-1.5 py-[1px] font-mono text-[7px] font-extrabold leading-[1.15]"
                  style={{
                    backgroundColor: isDark ? st.darkBg : st.lightBg,
                    color: isDark ? st.darkText : st.lightText,
                    borderColor: isDark ? st.darkBorder : st.lightBorder,
                    minWidth: 28,
                  }}
                >
                  {code}
                </span>
                <span className="truncate opacity-85">
                  {code === 'MEM' ? 'Mem + Regions' : shortDesc}
                </span>
              </div>
            );
          })}
        </div>
        <div
          className="mb-0.5 px-0.5 font-mono text-[8px] font-bold uppercase tracking-wider"
          style={{ color: palette.mutedText }}
        >
          3–4 · Flat 2D Code &amp; Spec (↳ Runs on HW)
        </div>
        <div
          data-iso-ui="legend-non-physical-types"
          className="mb-1 grid grid-cols-2 gap-x-1 gap-y-[2.5px] px-0.5 text-[8.5px] leading-tight"
        >
          {NON_PHYSICAL_BADGE_KEYS.map(({ code, shortDesc }) => {
            const st = ENTITY_TYPE_BADGE_STYLES[code];
            return (
              <div key={code} className="flex min-w-0 items-center gap-1">
                <span
                  className="inline-flex shrink-0 items-center justify-center rounded-full border border-dashed px-1 py-[1px] font-mono text-[6.8px] font-extrabold leading-[1.15]"
                  style={{
                    backgroundColor: isDark ? st.darkBg : st.lightBg,
                    color: isDark ? st.darkText : st.lightText,
                    borderColor: isDark ? st.darkBorder : st.lightBorder,
                    minWidth: code.length >= 6 ? 38 : code.length >= 4 ? 30 : 24,
                  }}
                >
                  {code}
                </span>
                <span className="truncate opacity-85">{shortDesc}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 3: I/O Trace & Specs */}
      <div className="border-t pt-1" style={{ borderColor: dividerColor }}>
        <div
          className="mb-0.5 px-0.5 font-mono text-[8px] font-bold uppercase tracking-wider"
          style={{ color: palette.mutedText }}
        >
          I/O Trace &amp; Specs
        </div>
        <div className="grid grid-cols-3 gap-x-1 gap-y-[2px] px-0.5 text-[9px] leading-tight">
          <div className="flex items-center gap-0.5">
            <span className="font-mono text-[9px] font-extrabold" style={{ color: DIRECTION_COLORS.in }}>
              ← IN
            </span>
          </div>
          <div className="flex items-center gap-0.5">
            <span className="font-mono text-[9px] font-extrabold" style={{ color: DIRECTION_COLORS.out }}>
              → OUT
            </span>
          </div>
          <div className="flex items-center gap-0.5">
            <span className="font-mono text-[9px] font-extrabold" style={{ color: DIRECTION_COLORS.bi }}>
              ⇄ I/O
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-flex h-[12px] w-[12px] shrink-0 items-center justify-center rounded-full font-mono text-[8px] font-extrabold text-white"
              style={{ backgroundColor: DIRECTION_COLORS.in }}
            >
              1
            </span>
            <span className="truncate font-medium">Port</span>
          </div>
          <div className="flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-flex h-[12px] min-w-[12px] shrink-0 items-center justify-center rounded px-0.5 font-mono text-[8px] font-extrabold text-white"
              style={{ backgroundColor: '#0284C7' }}
            >
              1
            </span>
            <span className="truncate font-medium">Lens</span>
          </div>
          <div className="flex items-center gap-1">
            <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-0.5">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#0284C7]" />
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#7C3AED]" />
            </span>
            <span className="truncate font-medium">Specs</span>
          </div>
        </div>
      </div>

      {/* Section 4: Unified Architectural Bands */}
      <div className="border-t pt-1" style={{ borderColor: dividerColor }}>
        <div
          className="mb-0.5 px-0.5 font-mono text-[8px] font-bold uppercase tracking-wider"
          style={{ color: palette.mutedText }}
        >
          Schematic Bands
        </div>
        <div className="flex flex-col gap-1 px-0.5 text-[9px] font-medium leading-tight">
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex min-w-0 items-center gap-1">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border"
                style={{
                  backgroundColor: isDark ? '#1E3A2F' : '#D1FAE5',
                  borderColor: isDark ? '#34D399' : '#059669',
                }}
              />
              <span className="truncate">Physical Spine</span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-1">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border border-dashed"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(56, 189, 248, 0.2)'
                    : 'rgba(14, 165, 233, 0.14)',
                  borderColor: '#0284C7',
                }}
              />
              <span className="truncate">Models &amp; Specs</span>
            </span>
          </div>
          {onToggleSpecGovernanceLinks && (
            <button
              type="button"
              onClick={onToggleSpecGovernanceLinks}
              title="Toggle Spec Governance anchor links"
              className="inline-flex min-w-0 items-center gap-1 text-left transition-opacity"
              style={{ opacity: showSpecGovernanceLinks ? 1 : 0.65 }}
            >
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 shrink-0 rotate-45 border"
                style={{
                  backgroundColor: showSpecGovernanceLinks
                    ? 'rgba(124, 58, 237, 0.35)'
                    : 'transparent',
                  borderColor: '#7C3AED',
                }}
              />
              <span className="truncate">
                Spec Links ({showSpecGovernanceLinks ? 'On' : 'Off'})
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
