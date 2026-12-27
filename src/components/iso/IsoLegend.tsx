import React from 'react';
import { ChevronUp } from 'lucide-react';
import { DIRECTION_COLORS } from '../../lib/specTrace';
import { ENTITY_TYPE_BADGE_STYLES, type EntityTypeBadgeCode } from './IsoBlock';
import {
  CANVAS_PALETTE,
  WIRE_STYLE_FAMILIES,
  getWireStyleFamilyForTheme,
  hexToRgba,
  type WireStyleFamily,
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

type LegendSculptureKey =
  | 'vm'
  | 'container'
  | 'hypervisor'
  | 'gpu-slice'
  | 'sriov'
  | 'secondary-ctrl';

const SCULPTURE_LEGEND_ITEMS: Array<{ key: LegendSculptureKey; label: string }> = [
  { key: 'vm', label: 'VM' },
  { key: 'container', label: 'Container' },
  { key: 'hypervisor', label: 'Hypervisor' },
  { key: 'gpu-slice', label: 'GPU Slice' },
  { key: 'sriov', label: 'SR-IOV VF' },
  { key: 'secondary-ctrl', label: '2° Ctrl' },
];

const MiniSculptureSwatchSvg: React.FC<{ kind: LegendSculptureKey; isDark: boolean }> = ({
  kind,
  isDark,
}) => {
  if (kind === 'vm') {
    return (
      <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true" className="shrink-0">
        <polygon
          points="7,1 13,4 7,7 1,4"
          fill={isDark ? 'rgba(167,139,250,0.38)' : 'rgba(221,214,254,0.9)'}
          stroke="#7C3AED"
          strokeWidth="0.9"
          strokeDasharray="2 1"
        />
        <polygon points="1,4 7,7 7,11 1,8" fill="rgba(124,58,237,0.45)" stroke="#7C3AED" strokeWidth="0.7" />
        <polygon points="7,7 13,4 13,8 7,11" fill="rgba(91,33,182,0.55)" stroke="#7C3AED" strokeWidth="0.7" />
        <polygon points="7,2.6 10,4 7,5.4 4,4" fill="#38BDF8" />
      </svg>
    );
  }
  if (kind === 'container') {
    return (
      <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true" className="shrink-0">
        <ellipse
          cx="7"
          cy="7.5"
          rx="6"
          ry="3.4"
          fill="none"
          stroke="#8B5CF6"
          strokeWidth="0.85"
          strokeDasharray="2 1.2"
        />
        <polygon points="7,1.5 11.2,3.7 7,5.8 2.8,3.7" fill="#14B8A6" stroke="#0F766E" strokeWidth="0.65" />
        <polygon points="2.8,3.7 7,5.8 7,9 2.8,6.9" fill="#0D9488" />
        <polygon points="7,5.8 11.2,3.7 11.2,6.9 7,9" fill="#0F766E" />
      </svg>
    );
  }
  if (kind === 'hypervisor') {
    return (
      <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true" className="shrink-0">
        <polygon points="7,2.5 13,5.5 7,8.5 1,5.5" fill={isDark ? '#4C1D95' : '#DDD6FE'} stroke="#7C3AED" strokeWidth="0.8" />
        <line x1="3" y1="4.8" x2="10.5" y2="8.2" stroke="#E2E8F0" strokeWidth="1.35" strokeLinecap="round" />
        <line x1="5" y1="3.4" x2="12" y2="6.6" stroke="#CBD5E1" strokeWidth="1.35" strokeLinecap="round" />
        <circle cx="7" cy="5.5" r="1.4" fill="#F59E0B" />
      </svg>
    );
  }
  if (kind === 'gpu-slice') {
    return (
      <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true" className="shrink-0">
        <polygon points="7,1 13,4.2 7,7.4 1,4.2" fill="#0F766E" opacity="0.35" />
        <polygon points="7,1.5 9.8,3 7,4.5 4.2,3" fill="#38BDF8" />
        <polygon points="10.2,3.3 12.6,4.6 10.2,6 7.8,4.6" fill="#A78BFA" />
        <polygon points="3.8,3.3 6.2,4.6 3.8,6 1.4,4.6" fill="#34D399" />
        <polygon points="7,5 9.8,6.5 7,8 4.2,6.5" fill="#60A5FA" />
      </svg>
    );
  }
  if (kind === 'sriov') {
    return (
      <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true" className="shrink-0">
        <rect x="1" y="2.5" width="5.5" height="7" rx="1" fill="#CBD5E1" stroke="#475569" strokeWidth="0.7" />
        <line x1="6.5" y1="4" x2="8.5" y2="4" stroke="#F59E0B" strokeWidth="0.9" />
        <line x1="6.5" y1="6" x2="8.5" y2="6" stroke="#F59E0B" strokeWidth="0.9" />
        <line x1="6.5" y1="8" x2="8.5" y2="8" stroke="#F59E0B" strokeWidth="0.9" />
        <rect x="8.5" y="2.8" width="4.2" height="1.8" rx="0.5" fill="#8B5CF6" />
        <rect x="8.5" y="5.1" width="4.2" height="1.8" rx="0.5" fill="#A78BFA" />
        <rect x="8.5" y="7.4" width="4.2" height="1.8" rx="0.5" fill="#8B5CF6" />
      </svg>
    );
  }
  // secondary-ctrl
  return (
    <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true" className="shrink-0">
      <rect x="2.5" y="1.5" width="9" height="4.2" rx="1" fill="#CBD5E1" stroke="#D97706" strokeWidth="0.7" />
      <line x1="4.5" y1="5.7" x2="3.5" y2="7.5" stroke="#38BDF8" strokeWidth="0.85" />
      <line x1="7" y1="5.7" x2="7" y2="7.5" stroke="#38BDF8" strokeWidth="0.85" />
      <line x1="9.5" y1="5.7" x2="10.5" y2="7.5" stroke="#F59E0B" strokeWidth="0.85" />
      <rect x="1.5" y="7.5" width="3.2" height="3" rx="0.5" fill="#8B5CF6" />
      <rect x="5.4" y="7.5" width="3.2" height="3" rx="0.5" fill="#A78BFA" />
      <rect x="9.3" y="7.5" width="3.2" height="3" rx="0.5" fill="#94A3B8" />
    </svg>
  );
};

export interface IsoLegendProps {
  theme: 'light' | 'dark';
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  showSpecLayers?: boolean;
  onToggleSpecLayers?: () => void;
  showSpecGovernanceLinks?: boolean;
  onToggleSpecGovernanceLinks?: () => void;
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

      {/* Section 1: Wires & Buses (All 7 Families) */}
      <div className="border-t pt-1" style={{ borderColor: dividerColor }}>
        <div
          className="mb-0.5 px-0.5 font-mono text-[8px] font-bold uppercase tracking-wider"
          style={{ color: palette.mutedText }}
        >
          Wires &amp; Buses
        </div>
        <div className="flex flex-col gap-[2px]">
          {themedFamilies.map((fam) => (
            <div
              key={fam.id}
              className="flex items-center gap-1.5 px-0.5 text-[9.5px] leading-tight"
            >
              <WireSwatchSvg family={fam} isDark={isDark} bgColor={palette.surface} />
              <span className="truncate font-medium" style={{ color: palette.text }}>
                {fam.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Section 2: Physical vs Non-Physical Layers & Sculptures */}
      <div
        data-iso-ui="legend-entity-types"
        className="border-t pt-1"
        style={{ borderColor: dividerColor }}
      >
        <div
          className="mb-0.5 px-0.5 font-mono text-[8px] font-bold uppercase tracking-wider"
          style={{ color: palette.mutedText }}
        >
          Physical Hardware (Solid)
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
                <span className="truncate opacity-85">{shortDesc}</span>
              </div>
            );
          })}
        </div>
        <div
          className="mb-0.5 px-0.5 font-mono text-[8px] font-bold uppercase tracking-wider"
          style={{ color: palette.mutedText }}
        >
          Non-Physical Layers (Dashed Glass)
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
        <div className="grid grid-cols-2 gap-x-1 gap-y-[2px] px-0.5 text-[8.5px] leading-tight">
          {SCULPTURE_LEGEND_ITEMS.map((item) => (
            <div key={item.key} className="flex min-w-0 items-center gap-1">
              <MiniSculptureSwatchSvg kind={item.key} isDark={isDark} />
              <span className="truncate font-medium" style={{ color: palette.text }}>
                {item.label}
              </span>
            </div>
          ))}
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
