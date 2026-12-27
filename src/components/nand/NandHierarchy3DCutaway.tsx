import React, { useId, useMemo, useState } from 'react';
import {
  deriveNandArraySpecPill,
  getTierDisplayMetrics,
  type DetectedNandArray,
  type NandHierarchyTier,
  type NandTierRole,
} from '../../lib/nandHierarchy';
import { NandPhysicsSimulator } from './NandPhysicsSimulator';

export interface NandHierarchy3DCutawaySvgProps {
  nand: DetectedNandArray;
  x: number;
  y: number;
  width: number;
  height: number;
  theme: 'light' | 'dark';
  selectedEntityId: string | null;
  hoveredEntityId?: string | null;
  activeEntityIds?: Set<string>;
  focusEntityId?: string | null;
  mutatedEntityIds?: Set<string>;
  onSelectEntity: (entityId: string) => void;
  onHoverEntity?: (entityId: string | null) => void;
}

export interface NandHierarchy3DCutawayCardProps {
  nand: DetectedNandArray;
  theme: 'light' | 'dark';
  selectedEntityId: string | null;
  hoveredEntityId?: string | null;
  activeEntityIds?: Set<string>;
  focusEntityId?: string | null;
  mutatedEntityIds?: Set<string>;
  onSelectEntity: (entityId: string) => void;
  onHoverEntity?: (entityId: string | null) => void;
  className?: string;
  /** Mount the HTML Cell & GC Simulator (collapsed by default) below the cutaway. */
  showSimulator?: boolean;
  simulatorDefaultOpen?: boolean;
  onSimulatorOpenChange?: (open: boolean) => void;
}

const VIEW_W = 640;
const VIEW_H = 420;
const COS30 = 0.8660254;
const SIN30 = 0.5;

const FONT_SANS = 'var(--font-sans, Inter, system-ui, -apple-system, sans-serif)';
const FONT_MONO = 'var(--font-mono, "JetBrains Mono", ui-monospace, SFMono-Regular, monospace)';

interface ThemePalette {
  isDark: boolean;
  chassisTop: string;
  chassisBottom: string;
  chassisBorder: string;
  headerBg: string;
  headerDivider: string;
  gridDot: string;
  titleInk: string;
  secondaryInk: string;
  mutedInk: string;
  bayBg: string;
  bayBorder: string;
  bayHoverBorder: string;
  bayHoverBg: string;
  selectStroke: string;
  selectGlow: string;
  activeStroke: string;
  activeGlow: string;
  focusStroke: string;
  mutateStroke: string;
  mutateAccent: string;
  mutateGlow: string;
  specPillBg: string;
  specPillBorder: string;
  specPillInk: string;
  stepPillBg: string;
  stepPillBorder: string;
  stepPillInk: string;
  frustumStroke: string;
  frustumFill: string;
  frustumPillBg: string;
  frustumPillBorder: string;
  frustumPillInk: string;
  copperMain: string;
  copperLight: string;
  copperDark: string;
  channelRail: string;
  channelRailCore: string;
  phyBg: string;
  phyBorder: string;
  bgaSubTop: string;
  bgaSubLeft: string;
  bgaSubRight: string;
  bgaSubStroke: string;
  bgaBallFill: string;
  bgaBallShine: string;
  epoxyOutline: string;
  dieInactiveTop: string;
  dieInactiveLeft: string;
  dieInactiveRight: string;
  dieInactiveStroke: string;
  dieHeroTop: string;
  dieHeroLeft: string;
  dieHeroRight: string;
  dieHeroStroke: string;
  planeBaseTop: string;
  planeBaseLeft: string;
  planeBaseRight: string;
  planeCellTop: string;
  planeCellLeft: string;
  planeCellRight: string;
  planeHeroTop: string;
  planeHeroLeft: string;
  planeHeroRight: string;
  planeTargetBlk: string;
  regBarBg: string;
  regBarBorder: string;
  regCellBg: string;
  regCellInk: string;
  pwellTop: string;
  pwellLeft: string;
  pwellRight: string;
  wlPlateTop: string;
  wlPlateLeft: string;
  wlPlateRight: string;
  wlPlateStroke: string;
  wlActiveTop: string;
  wlActiveLeft: string;
  wlActiveRight: string;
  wlActiveStroke: string;
  pillarBody: string;
  pillarShade: string;
  pillarShine: string;
  pillarCollar: string;
  bitlineTop: string;
  bitlineStroke: string;
  pageSectorBg: string;
  pageSectorBorder: string;
  pageSectorInk: string;
  pageSectorSubInk: string;
  pageOobBg: string;
  pageOobBorder: string;
  pageOobInk: string;
  pageTimingBg: string;
  pageTimingBorder: string;
  pageTimingInk: string;
  dimRule: string;
}

const THEME_PALETTES: Record<'light' | 'dark', ThemePalette> = {
  light: {
    isDark: false,
    chassisTop: '#FFFFFF',
    chassisBottom: '#F8FAFC',
    chassisBorder: '#CBD5E1',
    headerBg: '#F1F5F9',
    headerDivider: '#E2E8F0',
    gridDot: 'rgba(15, 23, 42, 0.08)',
    titleInk: '#0F172A',
    secondaryInk: '#334155',
    mutedInk: '#64748B',
    bayBg: 'rgba(248, 250, 252, 0.72)',
    bayBorder: '#E2E8F0',
    bayHoverBorder: '#3B82F6',
    bayHoverBg: 'rgba(239, 246, 255, 0.78)',
    selectStroke: '#2563EB',
    selectGlow: 'rgba(37, 99, 235, 0.16)',
    activeStroke: '#0D9488',
    activeGlow: 'rgba(13, 148, 136, 0.15)',
    focusStroke: '#0284C7',
    mutateStroke: '#E11D48',
    mutateAccent: '#059669',
    mutateGlow: 'rgba(225, 29, 72, 0.14)',
    specPillBg: '#ECFDF5',
    specPillBorder: '#A7F3D0',
    specPillInk: '#065F46',
    stepPillBg: '#FFFFFF',
    stepPillBorder: '#CBD5E1',
    stepPillInk: '#0F172A',
    frustumStroke: '#0D9488',
    frustumFill: 'rgba(13, 148, 136, 0.08)',
    frustumPillBg: '#F0FDFA',
    frustumPillBorder: '#5EEAD4',
    frustumPillInk: '#0F766E',
    copperMain: '#D97706',
    copperLight: '#FCD34D',
    copperDark: '#92400E',
    channelRail: '#0D9488',
    channelRailCore: '#5EEAD4',
    phyBg: '#E2E8F0',
    phyBorder: '#94A3B8',
    bgaSubTop: '#CCFBF1',
    bgaSubLeft: '#5EEAD4',
    bgaSubRight: '#14B8A6',
    bgaSubStroke: '#0F766E',
    bgaBallFill: '#94A3B8',
    bgaBallShine: '#F8FAFC',
    epoxyOutline: 'rgba(15, 118, 110, 0.36)',
    dieInactiveTop: '#E2E8F0',
    dieInactiveLeft: '#CBD5E1',
    dieInactiveRight: '#94A3B8',
    dieInactiveStroke: '#64748B',
    dieHeroTop: '#DBEAFE',
    dieHeroLeft: '#60A5FA',
    dieHeroRight: '#2563EB',
    dieHeroStroke: '#1D4ED8',
    planeBaseTop: '#E2E8F0',
    planeBaseLeft: '#CBD5E1',
    planeBaseRight: '#94A3B8',
    planeCellTop: '#F1F5F9',
    planeCellLeft: '#CBD5E1',
    planeCellRight: '#94A3B8',
    planeHeroTop: '#CCFBF1',
    planeHeroLeft: '#2DD4BF',
    planeHeroRight: '#0D9488',
    planeTargetBlk: '#059669',
    regBarBg: '#F0FDFA',
    regBarBorder: '#5EEAD4',
    regCellBg: '#CCFBF1',
    regCellInk: '#0F766E',
    pwellTop: '#FDE68A',
    pwellLeft: '#F59E0B',
    pwellRight: '#B45309',
    wlPlateTop: 'rgba(203, 213, 225, 0.90)',
    wlPlateLeft: '#94A3B8',
    wlPlateRight: '#64748B',
    wlPlateStroke: '#475569',
    wlActiveTop: 'rgba(167, 243, 208, 0.95)',
    wlActiveLeft: '#10B981',
    wlActiveRight: '#047857',
    wlActiveStroke: '#065F46',
    pillarBody: '#38BDF8',
    pillarShade: '#0369A1',
    pillarShine: '#E0F2FE',
    pillarCollar: '#059669',
    bitlineTop: '#F59E0B',
    bitlineStroke: '#B45309',
    pageSectorBg: '#ECFDF5',
    pageSectorBorder: '#34D399',
    pageSectorInk: '#065F46',
    pageSectorSubInk: '#047857',
    pageOobBg: '#EEF2FF',
    pageOobBorder: '#818CF8',
    pageOobInk: '#3730A3',
    pageTimingBg: '#F0F9FF',
    pageTimingBorder: '#7DD3FC',
    pageTimingInk: '#0369A1',
    dimRule: '#94A3B8',
  },
  dark: {
    isDark: true,
    chassisTop: '#0F172A',
    chassisBottom: '#0B1222',
    chassisBorder: '#334155',
    headerBg: '#131E35',
    headerDivider: '#1E293B',
    gridDot: 'rgba(56, 189, 248, 0.13)',
    titleInk: '#F1F5F9',
    secondaryInk: '#CBD5E1',
    mutedInk: '#94A3B8',
    bayBg: 'rgba(15, 23, 42, 0.62)',
    bayBorder: '#1E293B',
    bayHoverBorder: '#38BDF8',
    bayHoverBg: 'rgba(14, 165, 233, 0.10)',
    selectStroke: '#38BDF8',
    selectGlow: 'rgba(56, 189, 248, 0.22)',
    activeStroke: '#34D399',
    activeGlow: 'rgba(52, 211, 153, 0.20)',
    focusStroke: '#22D3EE',
    mutateStroke: '#FB7185',
    mutateAccent: '#34D399',
    mutateGlow: 'rgba(251, 113, 133, 0.20)',
    specPillBg: 'rgba(16, 185, 129, 0.16)',
    specPillBorder: 'rgba(52, 211, 153, 0.48)',
    specPillInk: '#6EE7B7',
    stepPillBg: '#1E293B',
    stepPillBorder: '#334155',
    stepPillInk: '#E2E8F0',
    frustumStroke: '#22D3EE',
    frustumFill: 'rgba(34, 211, 238, 0.10)',
    frustumPillBg: '#0E2439',
    frustumPillBorder: '#0891B2',
    frustumPillInk: '#67E8F9',
    copperMain: '#F59E0B',
    copperLight: '#FDE68A',
    copperDark: '#B45309',
    channelRail: '#2DD4BF',
    channelRailCore: '#99F6E4',
    phyBg: '#1E293B',
    phyBorder: '#475569',
    bgaSubTop: '#134E4A',
    bgaSubLeft: '#0F3F3C',
    bgaSubRight: '#092B29',
    bgaSubStroke: '#2DD4BF',
    bgaBallFill: '#64748B',
    bgaBallShine: '#E2E8F0',
    epoxyOutline: 'rgba(45, 212, 191, 0.42)',
    dieInactiveTop: '#1E293B',
    dieInactiveLeft: '#162033',
    dieInactiveRight: '#0F172A',
    dieInactiveStroke: '#475569',
    dieHeroTop: '#1E3A5F',
    dieHeroLeft: '#1D4ED8',
    dieHeroRight: '#1E3A8A',
    dieHeroStroke: '#38BDF8',
    planeBaseTop: '#1E293B',
    planeBaseLeft: '#152033',
    planeBaseRight: '#0C1424',
    planeCellTop: '#243247',
    planeCellLeft: '#1A2538',
    planeCellRight: '#111927',
    planeHeroTop: '#115E59',
    planeHeroLeft: '#0D9488',
    planeHeroRight: '#0F766E',
    planeTargetBlk: '#34D399',
    regBarBg: 'rgba(17, 94, 89, 0.34)',
    regBarBorder: 'rgba(45, 212, 191, 0.5)',
    regCellBg: 'rgba(20, 184, 166, 0.25)',
    regCellInk: '#5EEAD4',
    pwellTop: '#B45309',
    pwellLeft: '#92400E',
    pwellRight: '#78350F',
    wlPlateTop: 'rgba(51, 65, 85, 0.90)',
    wlPlateLeft: '#334155',
    wlPlateRight: '#1E293B',
    wlPlateStroke: '#64748B',
    wlActiveTop: 'rgba(16, 185, 129, 0.82)',
    wlActiveLeft: '#059669',
    wlActiveRight: '#047857',
    wlActiveStroke: '#6EE7B7',
    pillarBody: '#38BDF8',
    pillarShade: '#0284C7',
    pillarShine: '#BAE6FD',
    pillarCollar: '#34D399',
    bitlineTop: '#FBBF24',
    bitlineStroke: '#D97706',
    pageSectorBg: 'rgba(16, 185, 129, 0.16)',
    pageSectorBorder: 'rgba(52, 211, 153, 0.55)',
    pageSectorInk: '#A7F3D0',
    pageSectorSubInk: '#6EE7B7',
    pageOobBg: 'rgba(129, 140, 248, 0.18)',
    pageOobBorder: 'rgba(165, 180, 252, 0.58)',
    pageOobInk: '#C7D2FE',
    pageTimingBg: 'rgba(56, 189, 248, 0.14)',
    pageTimingBorder: 'rgba(56, 189, 248, 0.45)',
    pageTimingInk: '#7DD3FC',
    dimRule: '#64748B',
  },
};

function isoPt(
  ox: number,
  oy: number,
  u: number,
  v: number,
  z = 0,
): [number, number] {
  return [ox + (u - v) * COS30, oy + (u + v) * SIN30 - z];
}

function polyStr(pts: ReadonlyArray<[number, number]>): string {
  return pts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
}

function clampText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

interface IsoBoxProps {
  ox: number;
  oy: number;
  u: number;
  v: number;
  du: number;
  dv: number;
  z0: number;
  z1: number;
  topFill: string;
  leftFill: string;
  rightFill: string;
  stroke: string;
  strokeWidth?: number;
  rimHighlight?: string;
  opacity?: number;
}

const IsoBox: React.FC<IsoBoxProps> = ({
  ox,
  oy,
  u,
  v,
  du,
  dv,
  z0,
  z1,
  topFill,
  leftFill,
  rightFill,
  stroke,
  strokeWidth = 0.75,
  rimHighlight,
  opacity = 1,
}) => {
  const nw = isoPt(ox, oy, u, v, z1);
  const ne = isoPt(ox, oy, u + du, v, z1);
  const se = isoPt(ox, oy, u + du, v + dv, z1);
  const sw = isoPt(ox, oy, u, v + dv, z1);
  const sw0 = isoPt(ox, oy, u, v + dv, z0);
  const se0 = isoPt(ox, oy, u + du, v + dv, z0);
  const ne0 = isoPt(ox, oy, u + du, v, z0);

  return (
    <g opacity={opacity}>
      {z1 > z0 && (
        <>
          <polygon
            points={polyStr([sw, se, se0, sw0])}
            fill={leftFill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <polygon
            points={polyStr([se, ne, ne0, se0])}
            fill={rightFill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        </>
      )}
      <polygon
        points={polyStr([nw, ne, se, sw])}
        fill={topFill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      {rimHighlight && (
        <polyline
          points={polyStr([sw, se, ne])}
          fill="none"
          stroke={rimHighlight}
          strokeWidth={0.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
};

interface TierVisualState {
  isSelected: boolean;
  isFocused: boolean;
  isHovered: boolean;
  isActive: boolean;
  isMutated: boolean;
  isBypassed: boolean;
}

function resolveTierVisualState(
  tier: NandHierarchyTier | undefined,
  selectedEntityId: string | null,
  effectiveHoveredId: string | null,
  activeEntityIds?: Set<string>,
  focusEntityId?: string | null,
  mutatedEntityIds?: Set<string>,
): TierVisualState {
  if (!tier) {
    return {
      isSelected: false,
      isFocused: false,
      isHovered: false,
      isActive: false,
      isMutated: false,
      isBypassed: false,
    };
  }
  const id = tier.entity.id;
  return {
    isSelected: selectedEntityId === id,
    isFocused: focusEntityId === id,
    isHovered: effectiveHoveredId === id,
    isActive: Boolean(activeEntityIds?.has(id) || focusEntityId === id),
    isMutated: Boolean(mutatedEntityIds?.has(id)),
    isBypassed: tier.isBypassed,
  };
}

function resolveBayFrameStyle(
  st: TierVisualState,
  p: ThemePalette,
): {
  fill: string;
  stroke: string;
  strokeWidth: number;
  dashArray?: string;
  outerHalo: string | null;
  pulseRing: boolean;
} {
  if (st.isSelected) {
    return {
      fill: st.isHovered ? p.bayHoverBg : p.selectGlow,
      stroke: p.selectStroke,
      strokeWidth: 2.1,
      outerHalo: p.selectGlow,
      pulseRing: false,
    };
  }
  if (st.isMutated) {
    return {
      fill: p.mutateGlow,
      stroke: p.mutateStroke,
      strokeWidth: 1.9,
      outerHalo: p.mutateGlow,
      pulseRing: true,
    };
  }
  if (st.isFocused) {
    return {
      fill: p.activeGlow,
      stroke: p.focusStroke,
      strokeWidth: 1.9,
      outerHalo: p.activeGlow,
      pulseRing: true,
    };
  }
  if (st.isActive) {
    return {
      fill: p.activeGlow,
      stroke: p.activeStroke,
      strokeWidth: 1.7,
      outerHalo: p.activeGlow,
      pulseRing: true,
    };
  }
  if (st.isHovered) {
    return {
      fill: p.bayHoverBg,
      stroke: p.bayHoverBorder,
      strokeWidth: 1.5,
      outerHalo: null,
      pulseRing: false,
    };
  }
  if (st.isBypassed) {
    return {
      fill: p.bayBg,
      stroke: p.bayBorder,
      strokeWidth: 1,
      dashArray: '4 3',
      outerHalo: null,
      pulseRing: false,
    };
  }
  return {
    fill: p.bayBg,
    stroke: p.bayBorder,
    strokeWidth: 1,
    outerHalo: null,
    pulseRing: false,
  };
}

function buildTierTooltip(tier: NandHierarchyTier | undefined, fallbackLabel: string): string {
  if (!tier) return fallbackLabel;
  const metrics = getTierDisplayMetrics(tier.entity, 2);
  const metricSuffix = metrics.length > 0 ? ` — ${metrics.join(' · ')}` : '';
  return `${tier.entity.name}${metricSuffix}\n${tier.entity.summary}`;
}

function pickTierCaption(
  tier: NandHierarchyTier | undefined,
  fallback: string,
  maxChars: number,
): string {
  if (!tier) return clampText(fallback, maxChars);
  const metrics = getTierDisplayMetrics(tier.entity, 2);
  if (metrics.length > 0) {
    const joined = metrics.join(' · ');
    if (joined.length <= maxChars) return joined;
    return clampText(metrics[0], maxChars);
  }
  return clampText(tier.subtitle || fallback, maxChars);
}

// Precomputed 3x3 vertical NAND channel pillar coordinates in isometric painter order (back -> front)
const BLOCK_PILLAR_COORDS: ReadonlyArray<[number, number]> = (
  [
    [-20, -20],
    [0, -20],
    [-20, 0],
    [20, -20],
    [0, 0],
    [-20, 20],
    [20, 0],
    [0, 20],
    [20, 20],
  ] as Array<[number, number]>
).sort((a, b) => a[0] + a[1] - (b[0] + b[1]));

const WORDLINE_STRATA: ReadonlyArray<{ z0: number; z1: number; tag?: string; isActive?: boolean }> = [
  { z0: 11, z1: 15, tag: 'WL0' },
  { z0: 24, z1: 29, tag: 'WL k', isActive: true },
  { z0: 38, z1: 42 },
  { z0: 51, z1: 55 },
  { z0: 64, z1: 68 },
  { z0: 77, z1: 81, tag: 'WL231' },
];

const DIE_STACK_LEVELS: ReadonlyArray<{ index: number; label: string; z0: number; z1: number; isHero: boolean }> = [
  { index: 3, label: 'LUN 3', z0: 0, z1: 4.5, isHero: false },
  { index: 2, label: 'LUN 2', z0: 21, z1: 25.5, isHero: false },
  { index: 1, label: 'LUN 1', z0: 42, z1: 46.5, isHero: false },
  { index: 0, label: 'LUN 0', z0: 63, z1: 68.5, isHero: true },
];

const DIE_TSV_CORNERS: ReadonlyArray<[number, number]> = [
  [-14, -14],
  [14, -14],
  [-14, 14],
  [14, 14],
];

const CHANNEL_RAIL_YS = [116, 130, 144, 158, 184, 198, 212, 226] as const;

interface StepBadgeProps {
  x: number;
  y: number;
  width: number;
  stepNum: string;
  label: string;
  accentColor: string;
  state: TierVisualState;
  palette: ThemePalette;
}

const StepBadge: React.FC<StepBadgeProps> = ({
  x,
  y,
  width,
  stepNum,
  label,
  accentColor,
  state,
  palette,
}) => {
  const border = state.isSelected
    ? palette.selectStroke
    : state.isMutated
      ? palette.mutateStroke
      : state.isActive
        ? palette.activeStroke
        : palette.stepPillBorder;

  return (
    <g pointerEvents="none">
      <rect
        x={x}
        y={y}
        width={width}
        height={15}
        rx={4}
        fill={palette.stepPillBg}
        stroke={border}
        strokeWidth={state.isSelected || state.isActive || state.isMutated ? 1.2 : 0.85}
      />
      <rect x={x + 2} y={y + 2} width={15} height={11} rx={2.5} fill={accentColor} />
      <text
        x={x + 9.5}
        y={y + 10.2}
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily={FONT_MONO}
        fontSize={6.8}
        fontWeight={800}
      >
        {stepNum}
      </text>
      <text
        x={x + 21}
        y={y + 10.2}
        fill={palette.stepPillInk}
        fontFamily={FONT_MONO}
        fontSize={7.1}
        fontWeight={700}
        letterSpacing="0.03em"
      >
        {label}
      </text>
      {state.isMutated && (
        <circle cx={x + width - 5.5} cy={y + 7.5} r={2.6} fill={palette.mutateAccent} />
      )}
      {!state.isMutated && state.isActive && (
        <circle cx={x + width - 5.5} cy={y + 7.5} r={2.4} fill={palette.activeStroke} />
      )}
    </g>
  );
};

interface InteractiveBayFrameProps {
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
  state: TierVisualState;
  palette: ThemePalette;
}

const InteractiveBayFrame: React.FC<InteractiveBayFrameProps> = ({
  x,
  y,
  width,
  height,
  rx = 9,
  state,
  palette,
}) => {
  const frame = resolveBayFrameStyle(state, palette);
  return (
    <g>
      {frame.outerHalo && (
        <rect
          x={x - 2.5}
          y={y - 2.5}
          width={width + 5}
          height={height + 5}
          rx={rx + 2}
          fill="none"
          stroke={frame.stroke}
          strokeOpacity={0.34}
          strokeWidth={3}
          className={frame.pulseRing ? 'iso-mutation-ring' : undefined}
          pointerEvents="none"
        />
      )}
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={rx}
        fill={frame.fill}
        stroke={frame.stroke}
        strokeWidth={frame.strokeWidth}
        strokeDasharray={frame.dashArray}
      />
    </g>
  );
};

export const NandHierarchy3DCutawaySvg: React.FC<NandHierarchy3DCutawaySvgProps> = React.memo(
  ({
    nand,
    x,
    y,
    width,
    height,
    theme,
    selectedEntityId,
    hoveredEntityId = null,
    activeEntityIds,
    focusEntityId = null,
    mutatedEntityIds,
    onSelectEntity,
    onHoverEntity,
  }) => {
    const rawUid = useId();
    const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '-');
    const [localHoverId, setLocalHoverId] = useState<string | null>(null);
    const effectiveHoveredId = hoveredEntityId ?? localHoverId;
    const p = THEME_PALETTES[theme];

    const specPillText = useMemo(() => clampText(deriveNandArraySpecPill(nand), 28), [nand]);

    const channelTier = nand.tierByRole.channel;
    const packageTier = nand.tierByRole.package;
    const dieTier = nand.tierByRole.die;
    const planeTier = nand.tierByRole.plane;
    const blockTier = nand.tierByRole.block;
    const pageTier = nand.tierByRole.page;

    const channelState = resolveTierVisualState(
      channelTier,
      selectedEntityId,
      effectiveHoveredId,
      activeEntityIds,
      focusEntityId,
      mutatedEntityIds,
    );
    const packageState = resolveTierVisualState(
      packageTier,
      selectedEntityId,
      effectiveHoveredId,
      activeEntityIds,
      focusEntityId,
      mutatedEntityIds,
    );
    const dieState = resolveTierVisualState(
      dieTier,
      selectedEntityId,
      effectiveHoveredId,
      activeEntityIds,
      focusEntityId,
      mutatedEntityIds,
    );
    const planeState = resolveTierVisualState(
      planeTier,
      selectedEntityId,
      effectiveHoveredId,
      activeEntityIds,
      focusEntityId,
      mutatedEntityIds,
    );
    const blockState = resolveTierVisualState(
      blockTier,
      selectedEntityId,
      effectiveHoveredId,
      activeEntityIds,
      focusEntityId,
      mutatedEntityIds,
    );
    const pageState = resolveTierVisualState(
      pageTier,
      selectedEntityId,
      effectiveHoveredId,
      activeEntityIds,
      focusEntityId,
      mutatedEntityIds,
    );

    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    const scale = Math.min(safeW / VIEW_W, safeH / VIEW_H);
    const offsetX = x + (safeW - VIEW_W * scale) * 0.5;
    const offsetY = y + (safeH - VIEW_H * scale) * 0.5;

    const bindTierHandlers = (tier: NandHierarchyTier | undefined, role: NandTierRole) => {
      if (!tier) {
        return { 'data-nand-tier': role };
      }
      const isSel = selectedEntityId === tier.entity.id;
      return {
        'data-nand-tier': role,
        'data-entity-id': tier.entity.id,
        role: 'button' as const,
        tabIndex: 0,
        'aria-label': `${tier.label} (${role}) — ${tier.subtitle}`,
        'aria-pressed': isSel,
        style: { cursor: 'pointer', outline: 'none' } as React.CSSProperties,
        onClick: (e: React.MouseEvent<SVGGElement>) => {
          e.stopPropagation();
          onSelectEntity(tier.entity.id);
        },
        onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            onSelectEntity(tier.entity.id);
          }
        },
        onMouseEnter: () => {
          setLocalHoverId(tier.entity.id);
          onHoverEntity?.(tier.entity.id);
        },
        onMouseLeave: () => {
          setLocalHoverId((prev) => (prev === tier.entity.id ? null : prev));
          onHoverEntity?.(null);
        },
      };
    };

    // Dynamic tier captions derived cleanly from entity metrics / specs with textbook fallbacks
    const channelMetricLine = pickTierCaption(channelTier, '2400–3600 MT/s', 18);
    const packageMetricLine = pickTierCaption(packageTier, '8–16 Dies · BGA + TSV', 26);
    const dieMetricLine = pickTierCaption(dieTier, '1 Tb TLC · 3K–10K PEC', 26);
    const planeMetricLine = pickTierCaption(planeTier, '4-Plane IPR · 16 KiB Reg', 28);
    const blockMetricLine = pickTierCaption(blockTier, 'tBERS 3–15 ms · 23V', 28);

    const pageTimingLine = useMemo(() => {
      const pageMetrics = pageTier ? getTierDisplayMetrics(pageTier.entity, 2) : [];
      const dieSpecs = dieTier?.entity.specs ?? [];
      const timingSpec = dieSpecs.find((s) => /tR|tPROG|timing/i.test(`${s.label} ${s.value}`));
      if (timingSpec && /tR/i.test(timingSpec.value) && /tPROG/i.test(timingSpec.value)) {
        return clampText(`Read ${timingSpec.value.replace('/', '· Prog')}`, 40);
      }
      if (pageMetrics.some((m) => /tR|tPROG|µs|us|ms/i.test(m))) {
        return clampText(pageMetrics.join(' · '), 40);
      }
      return 'Read tR 35–90 µs · Prog tPROG 0.3–3 ms';
    }, [pageTier, dieTier]);

    const pageSizeSubLabel = pickTierCaption(pageTier, '16 KiB + OOB · 8-State TLC Vth', 34);

    // Dynamic spec pill width
    const specPillWidth = Math.max(92, Math.min(206, specPillText.length * 5.2 + 22));
    const specPillX = VIEW_W - 14 - specPillWidth;

    // Coordinates for Isometric 3D assemblies
    const pkgOx = 188;
    const pkgOy = 246;
    const dieOx = 188;
    const dieOy = 220;
    const planeOx = 351;
    const planeOy = 176;
    const blkOx = 524;
    const blkOy = 216;

    // Precompute Die 0 east edge & Plane bay left edge for Frustum A
    const die0RightTop = isoPt(dieOx, dieOy, 21, -21, 68.5);
    const die0RightBot = isoPt(dieOx, dieOy, 21, 21, 63);

    // Precompute Plane P0 highlighted erase block corner for Frustum B
    const p0BlkTop = isoPt(planeOx, planeOy, 36, -24, 14);
    const p0BlkBot = isoPt(planeOx, planeOy, 36, -12, 10);

    // Precompute Erase Block active Wordline WL k front edge for Frustum C -> Page Strip
    const wlActiveFrontLeft = isoPt(blkOx, blkOy, -32, 34, 24);
    const wlActiveFrontApex = isoPt(blkOx, blkOy, 34, 34, 24);
    const wlActiveFrontRight = isoPt(blkOx, blkOy, 34, -32, 24);

    // SVG defs IDs scoped cleanly by useId()
    const idChassisGrad = `${uid}-chassis-bg`;
    const idTopAccent = `${uid}-top-accent`;
    const idDotGrid = `${uid}-dot-grid`;
    const idOobHatch = `${uid}-oob-hatch`;
    const idPillarGrad = `${uid}-pillar-grad`;
    const idCopperGrad = `${uid}-copper-grad`;
    const idFrustumGrad = `${uid}-frustum-grad`;

    return (
      <g
        data-nand-cutaway="svg"
        transform={`translate(${offsetX.toFixed(2)}, ${offsetY.toFixed(2)}) scale(${scale.toFixed(5)})`}
      >
        <defs>
          <linearGradient id={idChassisGrad} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={p.chassisTop} />
            <stop offset="100%" stopColor={p.chassisBottom} />
          </linearGradient>

          <linearGradient id={idTopAccent} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={p.isDark ? '#34D399' : '#059669'} />
            <stop offset="52%" stopColor={p.isDark ? '#22D3EE' : '#0D9488'} />
            <stop offset="100%" stopColor={p.isDark ? '#38BDF8' : '#2563EB'} />
          </linearGradient>

          <pattern id={idDotGrid} width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="0.85" fill={p.gridDot} />
          </pattern>

          <pattern
            id={idOobHatch}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke={p.pageOobBorder}
              strokeOpacity={0.3}
              strokeWidth="1.2"
            />
          </pattern>

          <linearGradient id={idPillarGrad} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={p.pillarShine} />
            <stop offset="38%" stopColor={p.pillarBody} />
            <stop offset="100%" stopColor={p.pillarShade} />
          </linearGradient>

          <linearGradient id={idCopperGrad} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={p.copperDark} />
            <stop offset="50%" stopColor={p.copperMain} />
            <stop offset="100%" stopColor={p.copperLight} />
          </linearGradient>

          <linearGradient id={idFrustumGrad} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={p.frustumStroke} stopOpacity={0.2} />
            <stop offset="100%" stopColor={p.frustumStroke} stopOpacity={0.03} />
          </linearGradient>
        </defs>

        {/* Outer Architectural Chassis Enclosure */}
        <rect
          x={2}
          y={2}
          width={VIEW_W - 4}
          height={VIEW_H - 4}
          rx={13}
          fill={`url(#${idChassisGrad})`}
          stroke={p.chassisBorder}
          strokeWidth={1.3}
        />

        {/* Engineering Blueprint Micro-Dot Grid */}
        <rect
          x={6}
          y={46}
          width={VIEW_W - 12}
          height={VIEW_H - 52}
          rx={10}
          fill={`url(#${idDotGrid})`}
          pointerEvents="none"
        />

        {/* Header Band */}
        <path
          d={`M 15 3 H ${VIEW_W - 15} A 12 12 0 0 1 ${VIEW_W - 3} 15 V 44 H 3 V 15 A 12 12 0 0 1 15 3 Z`}
          fill={p.headerBg}
          pointerEvents="none"
        />
        <rect
          x={14}
          y={3}
          width={VIEW_W - 28}
          height={3}
          rx={1.5}
          fill={`url(#${idTopAccent})`}
          pointerEvents="none"
        />
        <line
          x1={3}
          y1={44}
          x2={VIEW_W - 3}
          y2={44}
          stroke={p.headerDivider}
          strokeWidth={1}
          pointerEvents="none"
        />

        {/* Header Stacked-Wafer Emblem */}
        <g transform="translate(15, 13)" pointerEvents="none">
          <polygon points="8,1 16,5.5 8,10 0,5.5" fill={p.isDark ? '#34D399' : '#059669'} />
          <polygon
            points="8,6.5 16,11 8,15.5 0,11"
            fill={p.isDark ? '#22D3EE' : '#0D9488'}
            fillOpacity={0.78}
          />
          <polygon
            points="8,12 16,16.5 8,21 0,16.5"
            fill={p.isDark ? '#38BDF8' : '#2563EB'}
            fillOpacity={0.55}
          />
        </g>

        {/* Header Title & Progression Breadcrumb */}
        <text
          x={38}
          y={22}
          fill={p.titleInk}
          fontFamily={FONT_MONO}
          fontSize={10.2}
          fontWeight={800}
          letterSpacing="0.04em"
          pointerEvents="none"
        >
          3D NAND FLASH ARRAY · PHYSICAL MEDIA HIERARCHY
        </text>
        <text
          x={38}
          y={35.5}
          fill={p.mutedInk}
          fontFamily={FONT_SANS}
          fontSize={8.2}
          fontWeight={500}
          pointerEvents="none"
        >
          Channel → Package → Die (LUN) → Plane → Erase Block → Page
        </text>

        {/* Dynamic Source-of-Truth Spec Pill */}
        <g pointerEvents="none">
          <rect
            x={specPillX}
            y={10}
            width={specPillWidth}
            height={16}
            rx={8}
            fill={p.specPillBg}
            stroke={p.specPillBorder}
            strokeWidth={0.9}
          />
          <circle
            cx={specPillX + 9}
            cy={18}
            r={2.5}
            fill={p.isDark ? '#34D399' : '#059669'}
          />
          <text
            x={specPillX + 16}
            y={20.7}
            fill={p.specPillInk}
            fontFamily={FONT_MONO}
            fontSize={7.8}
            fontWeight={700}
          >
            {specPillText}
          </text>
          <text
            x={VIEW_W - 14}
            y={37.5}
            textAnchor="end"
            fill={p.mutedInk}
            fontFamily={FONT_SANS}
            fontSize={7.6}
            fontWeight={500}
          >
            Click any tier to inspect
          </text>
        </g>

        {/* ================================================================= */}
        {/* ZOOM CALLOUT FRUSTUMS (Back-layer translucent projection cones)   */}
        {/* ================================================================= */}
        <g pointerEvents="none">
          {/* Frustum A: Die 0 (LUN 0) -> Multi-Plane Die Top-Surface */}
          <polygon
            points={polyStr([
              die0RightTop,
              [274, 118],
              [274, 224],
              die0RightBot,
            ])}
            fill={`url(#${idFrustumGrad})`}
          />
          <line
            x1={die0RightTop[0]}
            y1={die0RightTop[1]}
            x2={274}
            y2={118}
            stroke={p.frustumStroke}
            strokeWidth={1}
            strokeDasharray="3.5 2.5"
            strokeOpacity={0.72}
          />
          <line
            x1={die0RightBot[0]}
            y1={die0RightBot[1]}
            x2={274}
            y2={224}
            stroke={p.frustumStroke}
            strokeWidth={1}
            strokeDasharray="3.5 2.5"
            strokeOpacity={0.72}
          />

          {/* Frustum B: Plane P0 highlighted block -> 3D Charge-Trap Erase Block */}
          <polygon
            points={polyStr([
              p0BlkTop,
              [462, 114],
              [462, 236],
              p0BlkBot,
            ])}
            fill={`url(#${idFrustumGrad})`}
          />
          <line
            x1={p0BlkTop[0]}
            y1={p0BlkTop[1]}
            x2={462}
            y2={114}
            stroke={p.frustumStroke}
            strokeWidth={1}
            strokeDasharray="3.5 2.5"
            strokeOpacity={0.74}
          />
          <line
            x1={p0BlkBot[0]}
            y1={p0BlkBot[1]}
            x2={462}
            y2={236}
            stroke={p.frustumStroke}
            strokeWidth={1}
            strokeDasharray="3.5 2.5"
            strokeOpacity={0.74}
          />

          {/* Frustum C: Active Wordline WL k -> Physical Page & ECC Strip */}
          <polygon
            points={polyStr([
              wlActiveFrontLeft,
              wlActiveFrontRight,
              [614, 324],
              [396, 324],
            ])}
            fill={p.frustumFill}
          />
          <line
            x1={wlActiveFrontLeft[0]}
            y1={wlActiveFrontLeft[1]}
            x2={396}
            y2={324}
            stroke={p.frustumStroke}
            strokeWidth={1}
            strokeDasharray="3.5 2.5"
            strokeOpacity={0.78}
          />
          <line
            x1={wlActiveFrontRight[0]}
            y1={wlActiveFrontRight[1]}
            x2={614}
            y2={324}
            stroke={p.frustumStroke}
            strokeWidth={1}
            strokeDasharray="3.5 2.5"
            strokeOpacity={0.78}
          />
        </g>

        {/* ================================================================= */}
        {/* TIER 1: FLASH CHANNELS (Ch 0..15 ONFI / Toggle DDR Bus Rails)     */}
        {/* ================================================================= */}
        <g
          {...bindTierHandlers(channelTier, 'channel')}
          opacity={channelState.isBypassed ? 0.42 : 1}
        >
          <title>{buildTierTooltip(channelTier, 'Flash Channels (Ch 0..15)')}</title>
          <InteractiveBayFrame
            x={10}
            y={52}
            width={98}
            height={262}
            state={channelState}
            palette={p}
          />

          <StepBadge
            x={16}
            y={59}
            width={86}
            stepNum="01"
            label="CHANNEL"
            accentColor={p.isDark ? '#0D9488' : '#0F766E'}
            state={channelState}
            palette={p}
          />

          <text
            x={16}
            y={86}
            fill={p.secondaryInk}
            fontFamily={FONT_MONO}
            fontSize={7.2}
            fontWeight={600}
            pointerEvents="none"
          >
            {channelMetricLine}
          </text>

          {/* Left ONFI/Toggle PHY Edge Connector Strip */}
          <rect
            x={16}
            y={104}
            width={17}
            height={140}
            rx={3}
            fill={p.phyBg}
            stroke={p.phyBorder}
            strokeWidth={0.9}
          />
          <text
            x={24.5}
            y={174}
            textAnchor="middle"
            fill={p.secondaryInk}
            fontFamily={FONT_MONO}
            fontSize={6.5}
            fontWeight={700}
            transform="rotate(-90 24.5 174)"
            pointerEvents="none"
          >
            ONFI / TOGGLE PHY
          </text>

          {/* Channel Bank Group Headers */}
          <text
            x={39}
            y={109}
            fill={p.mutedInk}
            fontFamily={FONT_MONO}
            fontSize={6.8}
            fontWeight={700}
            pointerEvents="none"
          >
            Ch 0..7 DDR
          </text>
          <text
            x={39}
            y={176}
            fill={p.mutedInk}
            fontFamily={FONT_MONO}
            fontSize={6.8}
            fontWeight={700}
            pointerEvents="none"
          >
            Ch 8..15 DDR
          </text>

          {/* 8 Parallel Copper/Teal DDR Bus Rails entering Package */}
          {CHANNEL_RAIL_YS.map((ry, idx) => {
            const isCopper = idx % 2 === 1;
            const strokeColor = isCopper ? p.copperMain : p.channelRail;
            const coreColor = isCopper ? p.copperLight : p.channelRailCore;
            const t = idx / (CHANNEL_RAIL_YS.length - 1);
            const targetY = 227.5 + t * 8.5;
            const bendX = 96 - (idx % 4) * 2.5;
            const railPath = `M 33 ${ry} H ${bendX} L 112 ${targetY.toFixed(1)}`;
            return (
              <g key={ry} pointerEvents="none">
                {/* Gold PHY contact pad */}
                <rect x={31} y={ry - 2.3} width={4.5} height={4.6} rx={1} fill={p.copperLight} stroke={p.copperDark} strokeWidth={0.5} />
                {/* Main DDR bus trace */}
                <path
                  d={railPath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Specular metallic highlight core */}
                <path
                  d={railPath}
                  fill="none"
                  stroke={coreColor}
                  strokeWidth={0.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={channelState.isActive ? '5 5' : undefined}
                  className={channelState.isActive ? 'iso-packet-pulse' : undefined}
                />
                {/* Directional chevron arrow */}
                <polyline
                  points={`64,${ry - 2.3} 67.5,${ry} 64,${ry + 2.3}`}
                  fill="none"
                  stroke={coreColor}
                  strokeWidth={0.95}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}

          {/* Control / Strobe Signal Legend */}
          <rect
            x={16}
            y={251}
            width={86}
            height={17}
            rx={4}
            fill={p.regBarBg}
            stroke={p.regBarBorder}
            strokeWidth={0.75}
            pointerEvents="none"
          />
          <text
            x={59}
            y={262}
            textAnchor="middle"
            fill={p.regCellInk}
            fontFamily={FONT_MONO}
            fontSize={6.8}
            fontWeight={700}
            pointerEvents="none"
          >
            DQ[7:0] · DQS · CE#
          </text>

          {/* Tier 1 Bottom Labels */}
          <text
            x={16}
            y={287}
            fill={p.titleInk}
            fontFamily={FONT_SANS}
            fontSize={8.8}
            fontWeight={700}
            pointerEvents="none"
          >
            {clampText(channelTier?.label || 'Flash Channels', 16)}
          </text>
          <text
            x={16}
            y={301}
            fill={p.mutedInk}
            fontFamily={FONT_MONO}
            fontSize={6.9}
            pointerEvents="none"
          >
            Ch 0..15 · CLE/ALE
          </text>
        </g>

        {/* ================================================================= */}
        {/* TIER 2: 3D NAND BGA PACKAGE (Lower Substrate + Solder Balls)      */}
        {/* ================================================================= */}
        <g
          {...bindTierHandlers(packageTier, 'package')}
          opacity={packageState.isBypassed ? 0.42 : 1}
        >
          <title>{buildTierTooltip(packageTier, '3D NAND BGA Package')}</title>
          <InteractiveBayFrame
            x={112}
            y={208}
            width={152}
            height={106}
            state={packageState}
            palette={p}
          />

          {/* BGA Contact Drop Shadow */}
          <ellipse
            cx={pkgOx}
            cy={pkgOy + 23}
            rx={45}
            ry={14}
            fill={p.isDark ? 'rgba(2, 6, 23, 0.55)' : 'rgba(15, 23, 42, 0.12)'}
            pointerEvents="none"
          />

          {/* Crisp DDR Channel Bus Ingress Stubs Plugging Directly into BGA Substrate */}
          <g pointerEvents="none">
            {CHANNEL_RAIL_YS.map((ry, idx) => {
              const isCopper = idx % 2 === 1;
              const strokeColor = isCopper ? p.copperMain : p.channelRail;
              const coreColor = isCopper ? p.copperLight : p.channelRailCore;
              const t = idx / (CHANNEL_RAIL_YS.length - 1);
              const targetX = 156 - t * 13;
              const targetY = 227.5 + t * 8.5;
              const stubPath = `M 112 ${targetY.toFixed(1)} H ${targetX.toFixed(1)}`;
              return (
                <g key={`stub-${ry}`}>
                  <path
                    d={stubPath}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                  <path
                    d={stubPath}
                    fill="none"
                    stroke={coreColor}
                    strokeWidth={0.75}
                    strokeLinecap="round"
                    strokeDasharray={channelState.isActive ? '5 5' : undefined}
                    className={channelState.isActive ? 'iso-packet-pulse' : undefined}
                  />
                </g>
              );
            })}
          </g>

          {/* Isometric BGA Solder Ball Grid (Front South-West & South-East Rows) */}
          <g pointerEvents="none">
            {[-18, -9, 0, 9, 18].map((u) => {
              const [bx, by] = isoPt(pkgOx, pkgOy, u, 23, 2.0);
              return (
                <g key={`bga-sw-${u}`}>
                  <circle cx={bx} cy={by} r={2.9} fill={p.bgaBallFill} stroke={p.bgaSubStroke} strokeWidth={0.45} />
                  <circle cx={bx - 0.8} cy={by - 0.8} r={0.95} fill={p.bgaBallShine} />
                </g>
              );
            })}
            {[-18, -9, 0, 9].map((v) => {
              const [bx, by] = isoPt(pkgOx, pkgOy, 23, v, 2.0);
              return (
                <g key={`bga-se-${v}`}>
                  <circle cx={bx} cy={by} r={2.9} fill={p.bgaBallFill} stroke={p.bgaSubStroke} strokeWidth={0.45} />
                  <circle cx={bx - 0.8} cy={by - 0.8} r={0.95} fill={p.bgaBallShine} />
                </g>
              );
            })}
          </g>

          {/* Organic Package BGA Substrate Slab */}
          <IsoBox
            ox={pkgOx}
            oy={pkgOy}
            u={-26}
            v={-26}
            du={52}
            dv={52}
            z0={4}
            z1={10}
            topFill={p.bgaSubTop}
            leftFill={p.bgaSubLeft}
            rightFill={p.bgaSubRight}
            stroke={p.bgaSubStroke}
            strokeWidth={0.95}
            rimHighlight={p.isDark ? 'rgba(153, 246, 228, 0.55)' : 'rgba(255, 255, 255, 0.85)'}
          />

          {/* Copper Bond-Finger Pads on Package Substrate Shoulder */}
          <g pointerEvents="none">
            {[-16, -8, 0, 8, 16].map((pos) => {
              const [px, py] = isoPt(pkgOx, pkgOy, -23, pos, 10.4);
              return (
                <circle
                  key={`pad-${pos}`}
                  cx={px}
                  cy={py}
                  r={1.4}
                  fill={p.copperMain}
                  stroke={p.copperDark}
                  strokeWidth={0.35}
                />
              );
            })}
          </g>

          {/* Cutaway Translucent Epoxy Mold Lid Outline Framing the Die Stack */}
          <g pointerEvents="none">
            <polyline
              points={polyStr([
                isoPt(pkgOx, pkgOy, -26, 26, 10),
                isoPt(pkgOx, pkgOy, -26, 26, 86),
                isoPt(pkgOx, pkgOy, -26, -26, 86),
                isoPt(pkgOx, pkgOy, 26, -26, 86),
                isoPt(pkgOx, pkgOy, 26, -26, 10),
              ])}
              fill="none"
              stroke={p.epoxyOutline}
              strokeWidth={1}
              strokeDasharray="3 2.5"
            />
          </g>

          {/* Tier 2 Package Step Badge & Specs */}
          <StepBadge
            x={119}
            y={278}
            width={86}
            stepNum="02"
            label="PACKAGE"
            accentColor={p.isDark ? '#10B981' : '#059669'}
            state={packageState}
            palette={p}
          />
          <text
            x={210}
            y={288.5}
            fill={p.mutedInk}
            fontFamily={FONT_MONO}
            fontSize={6.8}
            fontWeight={600}
            pointerEvents="none"
          >
            BGA · TSV
          </text>
          <text
            x={119}
            y={305}
            fill={p.secondaryInk}
            fontFamily={FONT_MONO}
            fontSize={7.1}
            fontWeight={600}
            pointerEvents="none"
          >
            {packageMetricLine}
          </text>
        </g>

        {/* ================================================================= */}
        {/* TIER 3: STACKED SILICON DIES (LUN 0..3 with TSV & Wire-Bond)      */}
        {/* ================================================================= */}
        <g
          {...bindTierHandlers(dieTier, 'die')}
          opacity={dieState.isBypassed ? 0.42 : 1}
        >
          <title>{buildTierTooltip(dieTier, '3D NAND Silicon Dies (LUN 0..3)')}</title>
          <InteractiveBayFrame
            x={112}
            y={52}
            width={152}
            height={152}
            state={dieState}
            palette={p}
          />

          <StepBadge
            x={119}
            y={59}
            width={92}
            stepNum="03"
            label="DIE / LUN"
            accentColor={p.isDark ? '#3B82F6' : '#2563EB'}
            state={dieState}
            palette={p}
          />
          <text
            x={257}
            y={69.5}
            textAnchor="end"
            fill={p.mutedInk}
            fontFamily={FONT_MONO}
            fontSize={6.7}
            fontWeight={700}
            pointerEvents="none"
          >
            3K–10K PEC
          </text>

          <text
            x={119}
            y={86}
            fill={p.secondaryInk}
            fontFamily={FONT_MONO}
            fontSize={7.1}
            fontWeight={600}
            pointerEvents="none"
          >
            {dieMetricLine}
          </text>

          {/* 4 Stacked Isometric Silicon Die Wafers (LUN 3 bottom -> LUN 0 hero top) */}
          {DIE_STACK_LEVELS.map((die, idx) => {
            const nextDie = DIE_STACK_LEVELS[idx + 1];
            const rightTip = isoPt(dieOx, dieOy, 21, -21, (die.z0 + die.z1) * 0.5);
            const leftPadOnSub = isoPt(pkgOx, pkgOy, -23, -12 + idx * 8, 10.4);
            const leftWaferEdge = isoPt(dieOx, dieOy, -21, -12 + idx * 8, die.z1);

            return (
              <g key={die.label}>
                {/* Subtle wire-bond riser curve connecting wafer edge to BGA substrate */}
                <path
                  d={`M ${leftPadOnSub[0].toFixed(1)} ${leftPadOnSub[1].toFixed(1)} Q ${(leftPadOnSub[0] - 8).toFixed(1)} ${((leftPadOnSub[1] + leftWaferEdge[1]) * 0.5).toFixed(1)} ${leftWaferEdge[0].toFixed(1)} ${leftWaferEdge[1].toFixed(1)}`}
                  fill="none"
                  stroke={p.copperMain}
                  strokeWidth={0.8}
                  strokeOpacity={0.68}
                  pointerEvents="none"
                />

                {/* Silicon Die Wafer Prism */}
                <IsoBox
                  ox={dieOx}
                  oy={dieOy}
                  u={-21}
                  v={-21}
                  du={42}
                  dv={42}
                  z0={die.z0}
                  z1={die.z1}
                  topFill={die.isHero ? p.dieHeroTop : p.dieInactiveTop}
                  leftFill={die.isHero ? p.dieHeroLeft : p.dieInactiveLeft}
                  rightFill={die.isHero ? p.dieHeroRight : p.dieInactiveRight}
                  stroke={die.isHero ? p.dieHeroStroke : p.dieInactiveStroke}
                  strokeWidth={die.isHero ? 1.05 : 0.75}
                  rimHighlight={
                    die.isHero
                      ? p.isDark
                        ? '#BAE6FD'
                        : '#FFFFFF'
                      : p.isDark
                        ? 'rgba(148, 163, 184, 0.35)'
                        : 'rgba(255, 255, 255, 0.7)'
                  }
                />

                {/* Top Wafer (Die 0 / LUN 0): Etched 2x2 Quad-Plane Micro-Floorplan */}
                {die.isHero && (
                  <g pointerEvents="none">
                    {/* Subtle cross-hair decoder alleys */}
                    <line
                      x1={isoPt(dieOx, dieOy, -19, 0, die.z1 + 0.3)[0]}
                      y1={isoPt(dieOx, dieOy, -19, 0, die.z1 + 0.3)[1]}
                      x2={isoPt(dieOx, dieOy, 19, 0, die.z1 + 0.3)[0]}
                      y2={isoPt(dieOx, dieOy, 19, 0, die.z1 + 0.3)[1]}
                      stroke={p.dieHeroStroke}
                      strokeOpacity={0.45}
                      strokeWidth={0.7}
                    />
                    <line
                      x1={isoPt(dieOx, dieOy, 0, -19, die.z1 + 0.3)[0]}
                      y1={isoPt(dieOx, dieOy, 0, -19, die.z1 + 0.3)[1]}
                      x2={isoPt(dieOx, dieOy, 0, 19, die.z1 + 0.3)[0]}
                      y2={isoPt(dieOx, dieOy, 0, 19, die.z1 + 0.3)[1]}
                      stroke={p.dieHeroStroke}
                      strokeOpacity={0.45}
                      strokeWidth={0.7}
                    />
                    {/* Illuminated P0 Quadrant on Die 0 feeding into Plane Bay */}
                    <polygon
                      points={polyStr([
                        isoPt(dieOx, dieOy, 2, -18, die.z1 + 0.5),
                        isoPt(dieOx, dieOy, 18, -18, die.z1 + 0.5),
                        isoPt(dieOx, dieOy, 18, -2, die.z1 + 0.5),
                        isoPt(dieOx, dieOy, 2, -2, die.z1 + 0.5),
                      ])}
                      fill={p.isDark ? '#2DD4BF' : '#0D9488'}
                      fillOpacity={0.72}
                      stroke={p.isDark ? '#99F6E4' : '#0F766E'}
                      strokeWidth={0.7}
                    />
                    {/* Hero Die 0 Banner above top wafer */}
                    <text
                      x={dieOx}
                      y={114}
                      textAnchor="middle"
                      fill={p.selectStroke}
                      fontFamily={FONT_MONO}
                      fontSize={7.3}
                      fontWeight={800}
                    >
                      Die 0 / LUN 0
                    </text>
                  </g>
                )}

                {/* Vertical TSV Micro-Pillars Rising to Next Wafer */}
                {nextDie && (
                  <g pointerEvents="none">
                    {DIE_TSV_CORNERS.map(([tu, tv]) => {
                      const bot = isoPt(dieOx, dieOy, tu, tv, die.z1);
                      const top = isoPt(dieOx, dieOy, tu, tv, nextDie.z0);
                      return (
                        <line
                          key={`tsv-${die.index}-${tu}-${tv}`}
                          x1={bot[0]}
                          y1={bot[1]}
                          x2={top[0]}
                          y2={top[1]}
                          stroke={`url(#${idCopperGrad})`}
                          strokeWidth={1.65}
                          strokeLinecap="round"
                        />
                      );
                    })}
                  </g>
                )}

                {/* Right-edge LUN tag */}
                <text
                  x={rightTip[0] + 5}
                  y={rightTip[1] + 2.5}
                  fill={die.isHero ? p.selectStroke : p.mutedInk}
                  fontFamily={FONT_MONO}
                  fontSize={6.8}
                  fontWeight={die.isHero ? 800 : 600}
                  pointerEvents="none"
                >
                  {die.label}
                </text>
              </g>
            );
          })}
        </g>

        {/* ================================================================= */}
        {/* TIER 4: MULTI-PLANE DIE TOP-SURFACE (P0..P3 + 16 KiB Cache Regs)  */}
        {/* ================================================================= */}
        <g
          {...bindTierHandlers(planeTier, 'plane')}
          opacity={planeState.isBypassed ? 0.42 : 1}
        >
          <title>{buildTierTooltip(planeTier, 'Multi-Plane Die Surface (Plane 0..3)')}</title>
          <InteractiveBayFrame
            x={268}
            y={52}
            width={166}
            height={262}
            state={planeState}
            palette={p}
          />

          <StepBadge
            x={275}
            y={59}
            width={78}
            stepNum="04"
            label="PLANE"
            accentColor={p.isDark ? '#8B5CF6' : '#7C3AED'}
            state={planeState}
            palette={p}
          />
          <text
            x={426}
            y={69.5}
            textAnchor="end"
            fill={p.frustumPillInk}
            fontFamily={FONT_MONO}
            fontSize={6.9}
            fontWeight={800}
            pointerEvents="none"
          >
            4-Plane IPR
          </text>

          <text
            x={275}
            y={86}
            fill={p.secondaryInk}
            fontFamily={FONT_MONO}
            fontSize={7.1}
            fontWeight={600}
            pointerEvents="none"
          >
            {planeMetricLine}
          </text>

          {/* Isometric Silicon Die Base Carrier */}
          <IsoBox
            ox={planeOx}
            oy={planeOy}
            u={-42}
            v={-42}
            du={84}
            dv={84}
            z0={0}
            z1={6.5}
            topFill={p.planeBaseTop}
            leftFill={p.planeBaseLeft}
            rightFill={p.planeBaseRight}
            stroke={p.dieInactiveStroke}
            strokeWidth={0.9}
            rimHighlight={p.isDark ? 'rgba(148, 163, 184, 0.4)' : 'rgba(255, 255, 255, 0.85)'}
          />

          {/* 2x2 Multi-Plane Sub-Arrays in Painter's Order: P1 (back) -> P0 & P3 -> P2 (front) */}
          {[
            { id: 'P1', u: -37, v: -37, isHero: false },
            { id: 'P0', u: 3, v: -37, isHero: true },
            { id: 'P3', u: -37, v: 3, isHero: false },
            { id: 'P2', u: 3, v: 3, isHero: false },
          ].map((pl) => {
            const center = isoPt(planeOx, planeOy, pl.u + 17, pl.v + 17, 13.5);
            return (
              <g key={pl.id}>
                <IsoBox
                  ox={planeOx}
                  oy={planeOy}
                  u={pl.u}
                  v={pl.v}
                  du={34}
                  dv={34}
                  z0={6.5}
                  z1={12.5}
                  topFill={pl.isHero ? p.planeHeroTop : p.planeCellTop}
                  leftFill={pl.isHero ? p.planeHeroLeft : p.planeCellLeft}
                  rightFill={pl.isHero ? p.planeHeroRight : p.planeCellRight}
                  stroke={pl.isHero ? p.bgaSubStroke : p.dieInactiveStroke}
                  strokeWidth={pl.isHero ? 1.0 : 0.75}
                  rimHighlight={pl.isHero ? (p.isDark ? '#99F6E4' : '#FFFFFF') : undefined}
                />

                {/* Miniature Erase-Block Grid Etched Across Each Plane */}
                <g pointerEvents="none" opacity={pl.isHero ? 0.8 : 0.45}>
                  {[11, 23].map((step) => {
                    const a = isoPt(planeOx, planeOy, pl.u + step, pl.v + 2, 12.8);
                    const b = isoPt(planeOx, planeOy, pl.u + step, pl.v + 32, 12.8);
                    const c = isoPt(planeOx, planeOy, pl.u + 2, pl.v + step, 12.8);
                    const d = isoPt(planeOx, planeOy, pl.u + 32, pl.v + step, 12.8);
                    return (
                      <g key={`${pl.id}-g-${step}`}>
                        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={p.dieInactiveStroke} strokeWidth={0.5} />
                        <line x1={c[0]} y1={c[1]} x2={d[0]} y2={d[1]} stroke={p.dieInactiveStroke} strokeWidth={0.5} />
                      </g>
                    );
                  })}
                </g>

                {/* Highlighted Target Erase Block Inside Plane P0 (source of Frustum B) */}
                {pl.isHero && (
                  <IsoBox
                    ox={planeOx}
                    oy={planeOy}
                    u={pl.u + 23}
                    v={pl.v + 12}
                    du={10}
                    dv={10}
                    z0={12.5}
                    z1={16.5}
                    topFill={p.planeTargetBlk}
                    leftFill={p.isDark ? '#059669' : '#047857'}
                    rightFill={p.isDark ? '#047857' : '#065F46'}
                    stroke={p.isDark ? '#A7F3D0' : '#064E3B'}
                    strokeWidth={0.85}
                  />
                )}

                {/* Plane Label Badge */}
                <text
                  x={pl.isHero ? center[0] - 4 : center[0]}
                  y={center[1] + 2.5}
                  textAnchor="middle"
                  fill={pl.isHero ? (p.isDark ? '#CCFBF1' : '#0F766E') : p.secondaryInk}
                  fontFamily={FONT_MONO}
                  fontSize={8.2}
                  fontWeight={800}
                  pointerEvents="none"
                >
                  {pl.id}
                </text>
              </g>
            );
          })}

          {/* Dedicated 16 KiB Page Buffer & Cache Register Strip */}
          <g pointerEvents="none">
            {/* Vertical bus ticks linking Die Floorplan -> Register Strip */}
            {[304, 336, 368, 400].map((tx) => (
              <line
                key={`reg-tick-${tx}`}
                x1={tx}
                y1={222}
                x2={tx}
                y2={237}
                stroke={p.frustumStroke}
                strokeWidth={0.95}
                strokeDasharray="2 1.5"
              />
            ))}
            <rect
              x={277}
              y={237}
              width={148}
              height={32}
              rx={5}
              fill={p.regBarBg}
              stroke={p.regBarBorder}
              strokeWidth={0.9}
            />
            <text
              x={351}
              y={247.5}
              textAnchor="middle"
              fill={p.regCellInk}
              fontFamily={FONT_MONO}
              fontSize={6.7}
              fontWeight={800}
            >
              16 KiB PAGE / CACHE REGISTERS
            </text>
            {['PB0', 'PB1', 'CR0', 'CR1'].map((regLabel, rIdx) => {
              const rx = 282 + rIdx * 35;
              return (
                <g key={regLabel}>
                  <rect
                    x={rx}
                    y={251.5}
                    width={32}
                    height={13}
                    rx={2.5}
                    fill={p.regCellBg}
                    stroke={p.regBarBorder}
                    strokeWidth={0.65}
                  />
                  <text
                    x={rx + 16}
                    y={260.3}
                    textAnchor="middle"
                    fill={p.regCellInk}
                    fontFamily={FONT_MONO}
                    fontSize={6.6}
                    fontWeight={700}
                  >
                    {regLabel}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Tier 4 Bottom Labels */}
          <text
            x={275}
            y={287}
            fill={p.titleInk}
            fontFamily={FONT_SANS}
            fontSize={8.8}
            fontWeight={700}
            pointerEvents="none"
          >
            {clampText(planeTier?.label || 'Multi-Plane Die', 22)}
          </text>
          <text
            x={275}
            y={301}
            fill={p.mutedInk}
            fontFamily={FONT_MONO}
            fontSize={6.9}
            pointerEvents="none"
          >
            P0 | P1 | P2 | P3 · Same-Plane Spare
          </text>
        </g>

        {/* ================================================================= */}
        {/* TIER 5: 3D CHARGE-TRAP ERASE BLOCK CUTAWAY (WL0..WL231 Pillars)   */}
        {/* ================================================================= */}
        <g
          {...bindTierHandlers(blockTier, 'block')}
          opacity={blockState.isBypassed ? 0.42 : 1}
        >
          <title>{buildTierTooltip(blockTier, '3D Charge-Trap Erase Block (WL0..WL231)')}</title>
          <InteractiveBayFrame
            x={438}
            y={52}
            width={192}
            height={232}
            state={blockState}
            palette={p}
          />

          <StepBadge
            x={445}
            y={59}
            width={106}
            stepNum="05"
            label="ERASE BLOCK"
            accentColor={p.isDark ? '#A855F7' : '#9333EA'}
            state={blockState}
            palette={p}
          />
          <text
            x={623}
            y={69.5}
            textAnchor="end"
            fill={p.mutedInk}
            fontFamily={FONT_MONO}
            fontSize={6.7}
            fontWeight={700}
            pointerEvents="none"
          >
            WL0..WL231
          </text>

          <text
            x={445}
            y={86}
            fill={p.secondaryInk}
            fontFamily={FONT_MONO}
            fontSize={7.1}
            fontWeight={600}
            pointerEvents="none"
          >
            {`Erase Block · ${clampText(blockMetricLine, 21)}`}
          </text>

          {/* 5A. Common P-Well / Source Line Base Slab (Verase ~23 V) */}
          <IsoBox
            ox={blkOx}
            oy={blkOy}
            u={-34}
            v={-34}
            du={68}
            dv={68}
            z0={0}
            z1={7}
            topFill={p.pwellTop}
            leftFill={p.pwellLeft}
            rightFill={p.pwellRight}
            stroke={p.copperDark}
            strokeWidth={0.9}
            rimHighlight={p.copperLight}
          />

          {/* 5B. Z-Interleaved Vertical Cylindrical NAND Channel Pillars & Horizontal Wordline Strata */}
          {WORDLINE_STRATA.map((wl, wlIdx) => {
            const prevTopZ = wlIdx === 0 ? 7 : WORDLINE_STRATA[wlIdx - 1].z1;
            const isActiveWl = Boolean(wl.isActive);
            const rightTip = isoPt(blkOx, blkOy, 34, -34, (wl.z0 + wl.z1) * 0.5);

            return (
              <g key={`wl-layer-${wlIdx}`}>
                {/* Pillar segments rising from previous stratum to this Wordline */}
                {BLOCK_PILLAR_COORDS.map(([pu, pv], pIdx) => {
                  const bot = isoPt(blkOx, blkOy, pu, pv, prevTopZ);
                  const top = isoPt(blkOx, blkOy, pu, pv, wl.z0 + 1);
                  const r = 3.1;
                  return (
                    <rect
                      key={`seg-${wlIdx}-${pIdx}`}
                      x={top[0] - r}
                      y={top[1]}
                      width={r * 2}
                      height={Math.max(2, bot[1] - top[1])}
                      fill={`url(#${idPillarGrad})`}
                      stroke={p.pillarShade}
                      strokeWidth={0.45}
                    />
                  );
                })}

                {/* Horizontal Control-Gate Wordline Plate */}
                <IsoBox
                  ox={blkOx}
                  oy={blkOy}
                  u={-33}
                  v={-33}
                  du={66}
                  dv={66}
                  z0={wl.z0}
                  z1={wl.z1}
                  topFill={isActiveWl ? p.wlActiveTop : p.wlPlateTop}
                  leftFill={isActiveWl ? p.wlActiveLeft : p.wlPlateLeft}
                  rightFill={isActiveWl ? p.wlActiveRight : p.wlPlateRight}
                  stroke={isActiveWl ? p.wlActiveStroke : p.wlPlateStroke}
                  strokeWidth={isActiveWl ? 1.05 : 0.7}
                  rimHighlight={isActiveWl ? (p.isDark ? '#A7F3D0' : '#FFFFFF') : undefined}
                />

                {/* Charge-Trap Ring Collars where Vertical Channel Pillars Pierce This Wordline */}
                {BLOCK_PILLAR_COORDS.map(([pu, pv], pIdx) => {
                  const hole = isoPt(blkOx, blkOy, pu, pv, wl.z1);
                  return (
                    <ellipse
                      key={`collar-${wlIdx}-${pIdx}`}
                      cx={hole[0]}
                      cy={hole[1]}
                      rx={3.8}
                      ry={2.15}
                      fill={p.pillarBody}
                      stroke={isActiveWl ? p.pillarCollar : p.pillarShade}
                      strokeWidth={isActiveWl ? 1.15 : 0.65}
                    />
                  );
                })}

                {/* Right-margin Wordline stratum annotations */}
                {wl.tag && (
                  <g pointerEvents="none">
                    <line
                      x1={rightTip[0] + 2}
                      y1={rightTip[1]}
                      x2={587}
                      y2={rightTip[1]}
                      stroke={isActiveWl ? p.wlActiveStroke : p.mutedInk}
                      strokeWidth={isActiveWl ? 1.0 : 0.65}
                    />
                    <text
                      x={590}
                      y={rightTip[1] + 2.4}
                      fill={isActiveWl ? (p.isDark ? '#6EE7B7' : '#047857') : p.mutedInk}
                      fontFamily={FONT_MONO}
                      fontSize={isActiveWl ? 7.3 : 6.7}
                      fontWeight={isActiveWl ? 800 : 600}
                    >
                      {wl.tag}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* 5C. Protruding Top Pillar Stems + Gleaming Top Bitlines (BL 0..2) & SSL */}
          <g pointerEvents="none">
            {BLOCK_PILLAR_COORDS.map(([pu, pv], pIdx) => {
              const bot = isoPt(blkOx, blkOy, pu, pv, 81);
              const top = isoPt(blkOx, blkOy, pu, pv, 91);
              const r = 3.1;
              return (
                <g key={`cap-${pIdx}`}>
                  <rect
                    x={top[0] - r}
                    y={top[1]}
                    width={r * 2}
                    height={bot[1] - top[1]}
                    fill={`url(#${idPillarGrad})`}
                    stroke={p.pillarShade}
                    strokeWidth={0.45}
                  />
                  <ellipse
                    cx={top[0]}
                    cy={top[1]}
                    rx={3.2}
                    ry={1.85}
                    fill={p.pillarShine}
                    stroke={p.pillarShade}
                    strokeWidth={0.6}
                  />
                </g>
              );
            })}

            {/* 3 Parallel Isometric Bitline Conductors (BL0..BL2) across top pillars */}
            {[-20, 0, 20].map((bv, bIdx) => {
              const blStart = isoPt(blkOx, blkOy, -29, bv, 92.5);
              const blEnd = isoPt(blkOx, blkOy, 29, bv, 92.5);
              return (
                <g key={`bl-${bIdx}`}>
                  <line
                    x1={blStart[0]}
                    y1={blStart[1]}
                    x2={blEnd[0]}
                    y2={blEnd[1]}
                    stroke={p.bitlineStroke}
                    strokeWidth={3.2}
                    strokeLinecap="round"
                  />
                  <line
                    x1={blStart[0]}
                    y1={blStart[1]}
                    x2={blEnd[0]}
                    y2={blEnd[1]}
                    stroke={p.bitlineTop}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Top Bitline & Bottom P-Well right-side labels */}
            {(() => {
              const blTip = isoPt(blkOx, blkOy, 29, -20, 92.5);
              const pwTip = isoPt(blkOx, blkOy, 34, -34, 3.5);
              return (
                <>
                  <line x1={blTip[0] + 3} y1={blTip[1]} x2={587} y2={blTip[1]} stroke={p.copperMain} strokeWidth={0.8} />
                  <text x={590} y={blTip[1] + 2.4} fill={p.copperMain} fontFamily={FONT_MONO} fontSize={7.0} fontWeight={800}>
                    BL · SSL
                  </text>
                  <line x1={pwTip[0] + 2} y1={pwTip[1]} x2={587} y2={pwTip[1]} stroke={p.copperMain} strokeWidth={0.7} />
                  <text x={590} y={pwTip[1] + 2.4} fill={p.mutedInk} fontFamily={FONT_MONO} fontSize={6.5} fontWeight={700}>
                    GSL/23V
                  </text>
                </>
              );
            })()}
          </g>

          {/* Erase Block Bottom Caption */}
          <text
            x={445}
            y={273}
            fill={p.mutedInk}
            fontFamily={FONT_MONO}
            fontSize={6.9}
            fontWeight={600}
            pointerEvents="none"
          >
            3D Charge-Trap Strings · tBERS 3–15 ms
          </text>
        </g>

        {/* Callout Pill on Frustum C (Active Wordline WL k -> Physical Page) */}
        <g pointerEvents="none">
          <line
            x1={wlActiveFrontApex[0]}
            y1={wlActiveFrontApex[1]}
            x2={524}
            y2={296}
            stroke={p.frustumStroke}
            strokeWidth={1.1}
            strokeDasharray="3 2"
          />
          <rect
            x={446}
            y={295}
            width={156}
            height={17}
            rx={8.5}
            fill={p.frustumPillBg}
            stroke={p.frustumPillBorder}
            strokeWidth={0.9}
          />
          <text
            x={524}
            y={306.2}
            textAnchor="middle"
            fill={p.frustumPillInk}
            fontFamily={FONT_MONO}
            fontSize={7.1}
            fontWeight={800}
          >
            WL k → 16 KiB Physical Page
          </text>
          <polyline
            points="520,315 524,320 528,315"
            fill="none"
            stroke={p.frustumStroke}
            strokeWidth={1.25}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        {/* ================================================================= */}
        {/* TIER 6: PHYSICAL PAGE & ECC CODEWORD STRIP (16 KiB + OOB)         */}
        {/* ================================================================= */}
        <g
          {...bindTierHandlers(pageTier, 'page')}
          opacity={pageState.isBypassed ? 0.42 : 1}
        >
          <title>{buildTierTooltip(pageTier, 'Physical Page & LDPC ECC Codeword Strip (16 KiB + OOB)')}</title>
          <InteractiveBayFrame
            x={10}
            y={324}
            width={620}
            height={88}
            rx={10}
            state={pageState}
            palette={p}
          />

          {/* Top Row: Step Badge + Page Geometry Title + Read/Program Timing Pill */}
          <StepBadge
            x={18}
            y={331}
            width={106}
            stepNum="06"
            label="PHYSICAL PAGE"
            accentColor={p.isDark ? '#EC4899' : '#C026D3'}
            state={pageState}
            palette={p}
          />

          <text
            x={132}
            y={341.8}
            fill={p.titleInk}
            fontFamily={FONT_SANS}
            fontSize={8.5}
            fontWeight={700}
            pointerEvents="none"
          >
            <tspan>{clampText(pageTier?.label || 'Physical Page & ECC', 18)}</tspan>
            <tspan
              fill={p.mutedInk}
              fontFamily={FONT_MONO}
              fontSize={7.0}
              fontWeight={500}
            >
              {`  ·  ${clampText(pageSizeSubLabel, 24)}`}
            </tspan>
          </text>

          {/* Right-Aligned Read/Program Timing Pill */}
          <g pointerEvents="none">
            <rect
              x={392}
              y={331}
              width={230}
              height={15}
              rx={7.5}
              fill={p.pageTimingBg}
              stroke={p.pageTimingBorder}
              strokeWidth={0.85}
            />
            <text
              x={507}
              y={341.2}
              textAnchor="middle"
              fill={p.pageTimingInk}
              fontFamily={FONT_MONO}
              fontSize={7.1}
              fontWeight={700}
            >
              {pageTimingLine}
            </text>
          </g>

          {/* 5-Segment Architectural Codeword Strip: 4 x [4K Sector] + [LDPC Parity + OOB] */}
          <g pointerEvents="none">
            {[0, 1, 2, 3].map((sectorIdx) => {
              const sx = 18 + sectorIdx * 116;
              return (
                <g key={`sector-${sectorIdx}`}>
                  <rect
                    x={sx}
                    y={353}
                    width={111}
                    height={35}
                    rx={5}
                    fill={p.pageSectorBg}
                    stroke={p.pageSectorBorder}
                    strokeWidth={1.05}
                  />
                  {/* Micro top accent bar */}
                  <rect
                    x={sx + 4}
                    y={355.5}
                    width={103}
                    height={2}
                    rx={1}
                    fill={p.pageSectorBorder}
                    fillOpacity={0.75}
                  />
                  <text
                    x={sx + 55.5}
                    y={369}
                    textAnchor="middle"
                    fill={p.pageSectorInk}
                    fontFamily={FONT_MONO}
                    fontSize={8.2}
                    fontWeight={800}
                  >
                    {`4K Sector ${sectorIdx}`}
                  </text>
                  <text
                    x={sx + 55.5}
                    y={381.5}
                    textAnchor="middle"
                    fill={p.pageSectorSubInk}
                    fontFamily={FONT_MONO}
                    fontSize={6.8}
                    fontWeight={600}
                  >
                    {`CW${sectorIdx} · 4096 B Main`}
                  </text>
                </g>
              );
            })}

            {/* Segment 5: LDPC Parity + OOB Spare */}
            <rect
              x={482}
              y={353}
              width={140}
              height={35}
              rx={5}
              fill={p.pageOobBg}
              stroke={p.pageOobBorder}
              strokeWidth={1.15}
            />
            <rect
              x={482}
              y={353}
              width={140}
              height={35}
              rx={5}
              fill={`url(#${idOobHatch})`}
            />
            <text
              x={552}
              y={369}
              textAnchor="middle"
              fill={p.pageOobInk}
              fontFamily={FONT_MONO}
              fontSize={8.1}
              fontWeight={800}
            >
              LDPC Parity + OOB
            </text>
            <text
              x={552}
              y={381.5}
              textAnchor="middle"
              fill={p.pageOobInk}
              fontFamily={FONT_MONO}
              fontSize={6.7}
              fontWeight={600}
              opacity={0.86}
            >
              ~2 KiB ECC · CRC · Meta
            </text>
          </g>

          {/* Bottom CAD Dimension Brackets */}
          <g pointerEvents="none">
            <line x1={18} y1={397} x2={477} y2={397} stroke={p.dimRule} strokeWidth={0.8} />
            <line x1={18} y1={394} x2={18} y2={400} stroke={p.dimRule} strokeWidth={0.9} />
            <line x1={477} y1={394} x2={477} y2={400} stroke={p.dimRule} strokeWidth={0.9} />
            <rect x={165} y={392} width={164} height={11} rx={2} fill={p.chassisBottom} />
            <text
              x={247}
              y={400}
              textAnchor="middle"
              fill={p.mutedInk}
              fontFamily={FONT_MONO}
              fontSize={6.8}
              fontWeight={700}
            >
              16 KiB Main Area (4 × 4 KiB LBA)
            </text>

            <line x1={482} y1={397} x2={622} y2={397} stroke={p.dimRule} strokeWidth={0.8} />
            <line x1={482} y1={394} x2={482} y2={400} stroke={p.dimRule} strokeWidth={0.9} />
            <line x1={622} y1={394} x2={622} y2={400} stroke={p.dimRule} strokeWidth={0.9} />
            <rect x={515} y={392} width={74} height={11} rx={2} fill={p.chassisBottom} />
            <text
              x={552}
              y={400}
              textAnchor="middle"
              fill={p.mutedInk}
              fontFamily={FONT_MONO}
              fontSize={6.8}
              fontWeight={700}
            >
              OOB Spare ECC
            </text>
          </g>
        </g>
      </g>
    );
  },
);

NandHierarchy3DCutawaySvg.displayName = 'NandHierarchy3DCutawaySvg';

export const NandHierarchy3DCutawayCard: React.FC<NandHierarchy3DCutawayCardProps> = React.memo(
  ({
    nand,
    theme,
    selectedEntityId,
    hoveredEntityId = null,
    activeEntityIds,
    focusEntityId = null,
    mutatedEntityIds,
    onSelectEntity,
    onHoverEntity,
    className = '',
    showSimulator = true,
    simulatorDefaultOpen = false,
    onSimulatorOpenChange,
  }) => {
    const isDark = theme === 'dark';

    return (
      <div
        data-nand-cutaway="card"
        className={`relative w-full overflow-hidden rounded-2xl border shadow-sm transition-colors ${
          isDark
            ? 'border-slate-700/90 bg-slate-900/90'
            : 'border-slate-200/95 bg-white/95'
        } ${className}`.trim()}
      >
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="3D NAND Flash Array Physical Media Hierarchy Cutaway"
          className="block h-auto w-full select-none"
        >
          <NandHierarchy3DCutawaySvg
            nand={nand}
            x={0}
            y={0}
            width={VIEW_W}
            height={VIEW_H}
            theme={theme}
            selectedEntityId={selectedEntityId}
            hoveredEntityId={hoveredEntityId}
            activeEntityIds={activeEntityIds}
            focusEntityId={focusEntityId}
            mutatedEntityIds={mutatedEntityIds}
            onSelectEntity={onSelectEntity}
            onHoverEntity={onHoverEntity}
          />
        </svg>
        {showSimulator && (
          <div
            data-nand-cutaway-simulator="true"
            className={`border-t ${isDark ? 'border-slate-800' : 'border-slate-200/90'}`}
          >
            <NandPhysicsSimulator
              theme={theme}
              nand={nand}
              selectedEntityId={selectedEntityId}
              onSelectEntity={onSelectEntity}
              onHoverEntity={onHoverEntity}
              defaultOpen={simulatorDefaultOpen}
              onOpenChange={onSimulatorOpenChange}
            />
          </div>
        )}
      </div>
    );
  },
);

NandHierarchy3DCutawayCard.displayName = 'NandHierarchy3DCutawayCard';
