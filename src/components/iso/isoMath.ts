import type {
  ArchitecturalLayerKind,
  BusLink,
  InterconnectMedium,
  PlaneId,
} from '../../schema/atlas';

export interface IsoPoint {
  x: number;
  y: number;
}

export interface Rect2D {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const ISO_COS = 0.866;
export const ISO_SIN = 0.5;

/**
 * Project a 2D/3D world coordinate into 2:1 isometric screen coordinates.
 * Positive z lifts upward (negative SVG y).
 */
export function toIso(x: number, y: number, z = 0): IsoPoint {
  return {
    x: (x - y) * ISO_COS,
    y: (x + y) * ISO_SIN - z,
  };
}

/**
 * Inverse 2:1 isometric projection onto the z=0 plane.
 */
export function fromIso(isoX: number, isoY: number): IsoPoint {
  const a = isoX / ISO_COS; // x - y
  const b = isoY / ISO_SIN; // x + y
  return {
    x: (a + b) * 0.5,
    y: (b - a) * 0.5,
  };
}

/**
 * Top face polygon (clockwise from back-top corner) at elevation z.
 */
export function extrudeTopFace(rect: Rect2D, z = 0): IsoPoint[] {
  const { x, y, width, height } = rect;
  return [
    toIso(x, y, z),
    toIso(x + width, y, z),
    toIso(x + width, y + height, z),
    toIso(x, y + height, z),
  ];
}

/**
 * Left-front vertical face polygon extruded from z=depth down to z=0.
 */
export function extrudeLeftFace(rect: Rect2D, depth: number): IsoPoint[] {
  const { x, y, width, height } = rect;
  return [
    toIso(x, y + height, depth),
    toIso(x + width, y + height, depth),
    toIso(x + width, y + height, 0),
    toIso(x, y + height, 0),
  ];
}

/**
 * Right-front vertical face polygon extruded from z=depth down to z=0.
 */
export function extrudeRightFace(rect: Rect2D, depth: number): IsoPoint[] {
  const { x, y, width, height } = rect;
  return [
    toIso(x + width, y + height, depth),
    toIso(x + width, y, depth),
    toIso(x + width, y, 0),
    toIso(x + width, y + height, 0),
  ];
}

/**
 * Front-top isometric V-ridge polyline (West -> South apex -> East) at elevation z,
 * used for crisp 1px specular machined-edge highlights on 3D isometric plinths and slabs.
 */
export function extrudeFrontVRidgePath(rect: Rect2D, z = 0): string {
  const { x, y, width, height } = rect;
  return pointsToSvgPath(
    [
      toIso(x, y + height, z),
      toIso(x + width, y + height, z),
      toIso(x + width, y, z),
    ],
    false,
  );
}

export type CadViewPresetKind = 'isometric' | 'iso' | 'top-down' | 'side-stack';

/**
 * Counter-transform for floating 3D callout pills so they remain 100% horizontal,
 * un-rotated, and un-squashed when `IsoCanvas` applies Top-Down PCB or Side Stack
 * SVG matrix projections on the world scene group.
 */
export function getCadCounterTransform(
  cx: number,
  cy: number,
  cadViewPreset: CadViewPresetKind = 'isometric',
): string {
  const pos = `translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`;
  if (cadViewPreset === 'top-down') {
    // Exact inverse of `matrix(0.57735027, -0.57735027, 1, 1, 0, 0)`
    return `${pos} matrix(0.8660254, 0.5, -0.8660254, 0.5, 0, 0)`;
  }
  if (cadViewPreset === 'side-stack') {
    // Exact inverse of `matrix(1, 0, 0, 0.62, 0, 0)` (keeps pills exact 1.0 aspect ratio)
    return `${pos} scale(1, 1.6129)`;
  }
  return pos;
}

/**
 * Shared vertical screen-space elevation (negative Y) for floating holographic Z-Stack glass planes.
 * Keeps `IsoBlock`, `IsoLink`, and `IsoCanvas` projected bounds 100% synchronized across all presets:
 *  - Tier 1 base: 58px at 0% -> ~97px at 35% -> 170px at 100% explode
 *  - Tier 2 base: 118px at 0% -> ~183px at 35% -> 304px at 100% explode
 *  - Side Stack preset multiplies lift by 1.55x to compensate for `scaleY(0.62)` compression.
 */
export function computeFloatingPlaneLiftY(
  elevationTier: 0 | 1 | 2 | undefined,
  floatingLiftPx: number | undefined,
  explodeFactor = 0,
  cadViewPreset: CadViewPresetKind = 'isometric',
): number {
  if (!elevationTier) return 0;
  const defaultBase = elevationTier === 2 ? 118 : 58;
  const tierDelta =
    floatingLiftPx !== undefined && floatingLiftPx > 0
      ? Math.max(-24, Math.min(20, floatingLiftPx - (elevationTier === 2 ? 166 : 88)))
      : 0;
  const base = Math.max(42, defaultBase + tierDelta);
  const explodeBoost = explodeFactor * (elevationTier === 2 ? 186 : 112);
  const presetMult = cadViewPreset === 'side-stack' ? 1.55 : 1;
  return -((base + explodeBoost) * presetMult);
}

/**
 * Shared callout pill anchor in pre-lift isometric coordinates for L1 macro assemblies.
 *  - Physical Z=0 boards anchor cleanly on their unobstructed front-south rim apron
 *    (clear of incoming north/west copper wires and overhead floating glass planes).
 *  - Floating glass planes stagger `protocol-plane` (upper-left) vs `logical-plane`
 *    (centered-south) so adjacent Tier-1 pills never collide in Side Stack or Top-Down views.
 */
export function getMacroNodeCalloutAnchorIso(
  rect: Rect2D,
  options: {
    isFloatingGlassPlane: boolean;
    layerKind?: ArchitecturalLayerKind;
  },
): IsoPoint {
  if (options.isFloatingGlassPlane) {
    if (options.layerKind === 'protocol-plane') {
      return toIso(rect.x + rect.width * 0.44, rect.y + rect.height * 0.12, 14);
    }
    if (options.layerKind === 'logical-plane') {
      return toIso(rect.x + rect.width * 0.52, rect.y + rect.height * 0.4, 14);
    }
    return toIso(rect.x + rect.width * 0.48, rect.y + rect.height * 0.16, 14);
  }
  return toIso(rect.x + rect.width * 0.46, rect.y + rect.height * 0.94, 16);
}

/**
 * Convert a list of 2D/isometric points into an SVG path string.
 */
export function pointsToSvgPath(pts: IsoPoint[], closed = true): string {
  if (pts.length === 0) return '';
  const fmt = (n: number) => Number(n.toFixed(2));
  const [first, ...rest] = pts;
  const segments = [`M ${fmt(first.x)} ${fmt(first.y)}`];
  for (const pt of rest) {
    segments.push(`L ${fmt(pt.x)} ${fmt(pt.y)}`);
  }
  if (closed) {
    segments.push('Z');
  }
  return segments.join(' ');
}

/**
 * Sample a point along a polyline `offsetPx` away from its start (`fromStart = true`)
 * or end (`fromStart = false`), clamped cleanly to `[minFrac, maxFrac]` of total
 * polyline length so port badges sit clearly outside their endpoint block pill.
 */
export function samplePointAlongPolyline(
  pts: IsoPoint[],
  fromStart: boolean,
  offsetPx = 52,
  minFrac = 0.18,
  maxFrac = 0.55,
): IsoPoint | null {
  if (pts.length === 0) return null;
  if (pts.length === 1) return pts[0];

  const ordered = fromStart ? pts : [...pts].reverse();
  let totalLen = 0;
  for (let i = 1; i < ordered.length; i++) {
    totalLen += Math.hypot(ordered[i].x - ordered[i - 1].x, ordered[i].y - ordered[i - 1].y);
  }
  if (totalLen < 1e-3) return ordered[0];

  const minDist = totalLen * Math.max(0, Math.min(1, minFrac));
  const maxDist = totalLen * Math.max(minFrac, Math.min(1, maxFrac));
  const targetDist = Math.max(minDist, Math.min(maxDist, offsetPx));
  let walked = 0;
  for (let i = 1; i < ordered.length; i++) {
    const a = ordered[i - 1];
    const b = ordered[i];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (walked + segLen >= targetDist && segLen > 1e-4) {
      const t = (targetDist - walked) / segLen;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
      };
    }
    walked += segLen;
  }
  return ordered[ordered.length - 1];
}

export interface PlaneThemeEntry {
  color: string;
  label: string;
  glow: string;
}

export const PLANE_THEME: Record<PlaneId, PlaneThemeEntry> = {
  'in-band-data': {
    color: '#2563EB',
    label: 'In-Band Data',
    glow: 'rgba(37, 99, 235, 0.45)',
  },
  'control-admin': {
    color: '#0891B2',
    label: 'Control / Admin',
    glow: 'rgba(8, 145, 178, 0.45)',
  },
  'oob-management': {
    color: '#D97706',
    label: 'OOB Management',
    glow: 'rgba(217, 119, 6, 0.45)',
  },
  'security-crypto': {
    color: '#7C3AED',
    label: 'Security / Crypto',
    glow: 'rgba(124, 58, 237, 0.45)',
  },
  'mutation-fault': {
    color: '#E11D48',
    label: 'Mutation / Fault',
    glow: 'rgba(225, 29, 72, 0.48)',
  },
};

export const VERIFIED_MUTATION_COLOR = '#059669';

/* ------------------------------------------------------------------------- */
/* Level-of-detail (LOD) helpers                                              */
/* ------------------------------------------------------------------------- */

/** Minimum on-screen font size (px) for primary labels (zone titles, block names). */
export const LOD_MIN_LABEL_PX = 11.2;
/** Below this camera scale, edge text labels are hidden (unless highlighted). */
export const LOD_EDGE_LABEL_MIN_SCALE = 0.14;
/** Below this camera scale, block subtitles (category / spec pills) are hidden. */
export const LOD_SUBTITLE_MIN_SCALE = 0.14;
/** Below this camera scale, block sculptures simplify when labels need the room. */
export const LOD_ICON_MIN_SCALE = 0.14;

/**
 * Factor by which a label drawn at `baseFontPx` world units must be enlarged so it
 * renders at least `minScreenPx` on screen at `zoomScale`. Strictly capped `<= 1.45`
 * so zooming out or zooming in to 320% never blows up text awkwardly.
 */
export function lodLabelFactor(
  zoomScale: number,
  baseFontPx: number,
  maxFactor = 1.45,
  minScreenPx = LOD_MIN_LABEL_PX,
): number {
  const safeScale = Math.max(0.05, zoomScale);
  const cappedMax = Math.min(1.45, Math.max(1, maxFactor));
  return Math.max(1, Math.min(cappedMax, minScreenPx / (baseFontPx * safeScale)));
}

/** Quantize a camera scale so LOD-dependent rendering does not churn every frame. */
export function quantizeScale(scale: number): number {
  return Math.round(scale * 40) / 40;
}

/**
 * Greedy word wrap into at most `maxLines` lines of `maxChars`; the last line is
 * ellipsized when the text does not fit.
 */
export function wrapLabel(text: string, maxChars: number, maxLines = 2): string[] {
  const limit = Math.max(4, Math.floor(maxChars));
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= limit) return [clean];

  // Tokenize on spaces while also allowing clean breaks after "/" or "-" inside long tokens
  const tokens: Array<{ text: string; joinWithSpace: boolean }> = [];
  for (const spaceWord of clean.split(' ')) {
    if (spaceWord.length <= limit) {
      tokens.push({ text: spaceWord, joinWithSpace: true });
      continue;
    }
    const parts = spaceWord.split(/(?<=[/-])/).filter(Boolean);
    parts.forEach((part, idx) => {
      tokens.push({ text: part, joinWithSpace: idx === 0 });
    });
  }

  const lines: string[] = [];
  let current = '';
  for (const tok of tokens) {
    let piece = tok.text;
    while (piece.length > limit) {
      if (current) {
        lines.push(current);
        current = '';
      }
      lines.push(piece.slice(0, limit));
      piece = piece.slice(limit);
    }
    const sep = current && tok.joinWithSpace ? ' ' : '';
    const candidate = `${current}${sep}${piece}`;
    if (candidate.length <= limit) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = piece;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1];
  const base = last.length >= limit ? last.slice(0, limit - 1) : last;
  kept[maxLines - 1] = `${base.replace(/[\s·,/&-]+$/, '')}…`;
  return kept;
}

export function truncateText(text: string, maxLen: number): string {
  const limit = Math.max(2, Math.floor(maxLen));
  if (text.length <= limit) return text;
  return `${text.slice(0, limit - 1)}…`;
}

export const COMPARE_THEME = {
  flowAOnly: '#2563EB',
  flowBOnly: '#D97706',
  shared: '#7C3AED',
} as const;

export const CANVAS_PALETTE = {
  light: {
    background: '#F4F6F9',
    gridLine: '#E3E8F0',
    gridMajor: '#CBD5E1',
    surface: '#FFFFFF',
    surfaceBorder: '#DCE3EC',
    text: '#0F172A',
    mutedText: '#475569',
    pillBg: 'rgba(255, 255, 255, 0.97)',
    shadow: 'rgba(15, 23, 42, 0.16)',
  },
  dark: {
    background: '#0B1120',
    gridLine: '#1A2436',
    gridMajor: '#2D3B52',
    surface: '#0F172A',
    surfaceBorder: '#334155',
    text: '#F1F5F9',
    mutedText: '#94A3B8',
    pillBg: 'rgba(15, 23, 42, 0.95)',
    shadow: 'rgba(2, 6, 23, 0.58)',
  },
} as const;

function parseHexColor(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

export function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexColor(hex);
  if (!rgb) {
    return `rgba(59, 130, 246, ${alpha})`;
  }
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

/**
 * Lighten (factor > 0) or darken (factor < 0) a hex color by blending with white/black.
 */
export function shadeHexColor(hex: string, factor: number): string {
  const rgb = parseHexColor(hex);
  if (!rgb) return hex;
  const clamped = Math.max(-1, Math.min(1, factor));
  const target = clamped >= 0 ? 255 : 0;
  const ratio = Math.abs(clamped);
  const toChannel = (c: number) =>
    Math.round(c + (target - c) * ratio)
      .toString(16)
      .padStart(2, '0');
  return `#${toChannel(rgb[0])}${toChannel(rgb[1])}${toChannel(rgb[2])}`;
}

export const INTERCONNECT_MEDIUM_LABELS: Record<InterconnectMedium, string> = {
  'serdes-lanes': 'SerDes Lanes',
  'memory-bus': 'Memory Bus',
  'die-interposer': '2.5D/3D Interposer',
  'on-die-crossbar': 'On-Die Crossbar',
  'flash-channel': 'Flash Channel',
  'sideband-oob': 'Sideband / OOB',
  'software-ipc': 'Software IPC',
};

/* ------------------------------------------------------------------------- */
/* 7-Family Wire Color + Line-Pattern Grammar (Single Source of Truth)       */
/* ------------------------------------------------------------------------- */

export type WireStyleFamilyId =
  | 'pcie-data'
  | 'memory-soc'
  | 'flash-media'
  | 'control-ipc'
  | 'oob-sideband'
  | 'security-crypto'
  | 'power-rail';

export type WireTrackPattern =
  | 'twin-rail'
  | 'dual-track'
  | 'wide-ribbon'
  | 'short-dash'
  | 'dash-dot'
  | 'dotted-chain'
  | 'power-ticks';

export interface WireStyleFamily {
  id: WireStyleFamilyId;
  label: string;
  shortLabel: string;
  lightColor: string;
  darkColor: string;
  /** Resolved stroke color for the active theme (`lightColor` in catalog; themed via `resolveWireStyleFamily`). */
  color: string;
  /** Secondary highlight color for inner tracks, packet cores, and power-rail ticks. */
  accentColor: string;
  /** Soft glow halo color for hover/active illumination. */
  glow: string;
  width: number;
  dashArray?: string;
  strokeLinecap?: 'butt' | 'round' | 'square';
  pattern: WireTrackPattern;
}

export const WIRE_STYLE_FAMILIES: readonly WireStyleFamily[] = [
  {
    id: 'pcie-data',
    label: 'PCIe / High-Speed Data',
    shortLabel: 'PCIe / Data',
    lightColor: '#2563EB',
    darkColor: '#38BDF8',
    color: '#2563EB',
    accentColor: '#93C5FD',
    glow: 'rgba(37, 99, 235, 0.52)',
    width: 2.8,
    dashArray: undefined,
    strokeLinecap: 'round',
    pattern: 'twin-rail',
  },
  {
    id: 'memory-soc',
    label: 'Memory / SoC Fabric',
    shortLabel: 'Memory / SoC',
    lightColor: '#0891B2',
    darkColor: '#22D3EE',
    color: '#0891B2',
    accentColor: '#A5F3FC',
    glow: 'rgba(8, 145, 178, 0.52)',
    width: 2.4,
    dashArray: undefined,
    strokeLinecap: 'round',
    pattern: 'dual-track',
  },
  {
    id: 'flash-media',
    label: 'Flash / Die-to-Die',
    shortLabel: 'Flash / D2D',
    lightColor: '#059669',
    darkColor: '#34D399',
    color: '#059669',
    accentColor: '#A7F3D0',
    glow: 'rgba(5, 150, 105, 0.54)',
    width: 3.2,
    dashArray: undefined,
    strokeLinecap: 'round',
    pattern: 'wide-ribbon',
  },
  {
    id: 'control-ipc',
    label: 'Control / Admin / IPC',
    shortLabel: 'Control / IPC',
    lightColor: '#DB2777',
    darkColor: '#F472B6',
    color: '#DB2777',
    accentColor: '#FBCFE8',
    glow: 'rgba(219, 39, 119, 0.52)',
    width: 2.2,
    dashArray: '6 3.5',
    strokeLinecap: 'butt',
    pattern: 'short-dash',
  },
  {
    id: 'oob-sideband',
    label: 'OOB / SMBus / MCTP',
    shortLabel: 'OOB / Sideband',
    lightColor: '#D97706',
    darkColor: '#FBBF24',
    color: '#D97706',
    accentColor: '#FDE68A',
    glow: 'rgba(217, 119, 6, 0.52)',
    width: 2.2,
    dashArray: '10 4 2 4',
    strokeLinecap: 'round',
    pattern: 'dash-dot',
  },
  {
    id: 'security-crypto',
    label: 'Security / Crypto',
    shortLabel: 'Security',
    lightColor: '#7C3AED',
    darkColor: '#A78BFA',
    color: '#7C3AED',
    accentColor: '#DDD6FE',
    glow: 'rgba(124, 58, 237, 0.54)',
    width: 2.4,
    dashArray: '2.5 3.5',
    strokeLinecap: 'round',
    pattern: 'dotted-chain',
  },
  {
    id: 'power-rail',
    label: 'Power / PLP Rail',
    shortLabel: 'Power / PLP',
    lightColor: '#EA580C',
    darkColor: '#FB923C',
    color: '#EA580C',
    accentColor: '#FED7AA',
    glow: 'rgba(234, 88, 12, 0.54)',
    width: 3.0,
    dashArray: undefined,
    strokeLinecap: 'round',
    pattern: 'power-ticks',
  },
] as const;

const WIRE_FAMILY_BY_ID: Record<WireStyleFamilyId, WireStyleFamily> = WIRE_STYLE_FAMILIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<WireStyleFamilyId, WireStyleFamily>,
);

const POWER_RAIL_KEYWORD_RE =
  /\b(?:power\s+rail|holdup\s+power|hold-?up\s+(?:buck\s+)?rail|buck\s+rail|vdd|vcc|pmic\s+rail|power\s+loss|plp\s+hold-?up|plp\s+power|plp\s+rail|voltage\s+rail)\b/i;

export function getWireStyleFamilyForTheme(
  family: WireStyleFamily,
  theme: 'light' | 'dark',
): WireStyleFamily {
  const color = theme === 'dark' ? family.darkColor : family.lightColor;
  return {
    ...family,
    color,
    glow: hexToRgba(color, theme === 'dark' ? 0.6 : 0.48),
  };
}

/**
 * Domain-agnostic classifier mapping any BusLink onto one of the 7 unmistakable
 * color + line-pattern wire families strictly from schema fields (`medium`, `plane`,
 * `label`, `protocolLayers`).
 */
export function resolveWireStyleFamily(
  bus: Pick<BusLink, 'plane' | 'medium' | 'label' | 'protocolLayers'> & {
    interconnectType?: string;
  },
  theme: 'light' | 'dark' = 'light',
): WireStyleFamily {
  const rawMedium = ((bus.medium as string | undefined) ?? '').trim().toLowerCase();
  const label = (bus.label ?? '').trim();
  const searchable = [label, bus.interconnectType ?? '', ...(bus.protocolLayers ?? [])].join(' ');

  let familyId: WireStyleFamilyId;

  const isPowerLabel =
    POWER_RAIL_KEYWORD_RE.test(searchable) ||
    (bus.plane !== 'in-band-data' &&
      /\bplp\b/i.test(label) &&
      !/\bfault\s+injection\b/i.test(label));

  if (rawMedium === 'power-rail' || isPowerLabel) {
    familyId = 'power-rail';
  } else if (bus.plane === 'security-crypto') {
    familyId = 'security-crypto';
  } else if (bus.plane === 'oob-management' || rawMedium === 'sideband-oob') {
    familyId = 'oob-sideband';
  } else if (rawMedium === 'flash-channel' || rawMedium === 'die-interposer') {
    familyId = 'flash-media';
  } else if (bus.plane === 'control-admin' || rawMedium === 'software-ipc') {
    familyId = 'control-ipc';
  } else if (
    rawMedium === 'memory-bus' ||
    rawMedium === 'soc-fabric' ||
    rawMedium === 'on-die-coherent' ||
    rawMedium === 'on-die-crossbar'
  ) {
    familyId = 'memory-soc';
  } else if (rawMedium === 'pcie-serdes' || rawMedium === 'serdes-lanes' || bus.plane === 'in-band-data') {
    familyId = 'pcie-data';
  } else {
    familyId = 'pcie-data';
  }

  return getWireStyleFamilyForTheme(WIRE_FAMILY_BY_ID[familyId], theme);
}

/**
 * Resolve effective interconnect medium for a bus, falling back cleanly from plane/protocol
 * when `bus.medium` is omitted.
 */
export function resolveBusMedium(bus: BusLink): InterconnectMedium {
  if (bus.medium) return bus.medium;
  if (bus.plane === 'oob-management') return 'sideband-oob';
  if (bus.plane === 'control-admin') return 'on-die-crossbar';
  return 'serdes-lanes';
}

/**
 * Compact verbose hardware interconnect naming tokens into crisp schematic shorthand
 * while staying 100% domain-agnostic (driven purely by BusLink string fields).
 */
function compactInterconnectName(raw: string): string {
  return raw
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\bover\b/gi, '/')
    .replace(/(\d+)-bit\b/gi, '$1b')
    .replace(/(\d+)-Channel\b/gi, '$1-Ch')
    .replace(/\bChannels?\b/gi, 'Ch')
    .replace(/\bConfiguration\b/gi, 'Cfg')
    .replace(/\bConfig\b/gi, 'Cfg')
    .replace(/\bController\b/gi, 'Ctrl')
    .replace(/\bInterconnect\b/gi, '')
    .replace(/\bSecondary\s+Ctrl\s+/gi, '')
    .replace(/\bDie-to-Die\b/gi, 'D2D')
    .replace(/\bFlit\s+Fabric\b/gi, '')
    .replace(/\bInternal\s+RC\s+Fabric\b/gi, 'RC')
    .replace(/\bInternal\s+Crossbar\b/gi, 'Xbar')
    .replace(/\bCoherent\s+Mesh\b/gi, 'Mesh')
    .replace(/\bx16\s+P2P\s*\/\s*GPUDirect\b/gi, 'P2P / GDS')
    .replace(/\bP2P\s*\/\s*GPUDirect\b/gi, 'P2P / GDS')
    .replace(/\s+&\s+.*$/g, '')
    .replace(/\s+(Pipe|Stream|Fabric|Link|Array)\b/gi, '')
    .replace(/-Stream\b/gi, '-S')
    .replace(/\s+/g, ' ')
    .replace(/[\s·/-]+$/, '')
    .trim();
}

function extractCompactRate(bus: BusLink): string {
  const src = (bus.bandwidth ?? bus.lanesOrWidth ?? '').trim();
  if (!src) return '';
  // Match crisp engineering rate tokens first (e.g. "3072 GB/s", "4.8 TB/s", "64 GT/s", "2400 MT/s", "400 kHz")
  const rateMatch = src.match(/\d+(?:\.\d+)?\s*(?:TB\/s|GB\/s|MB\/s|GT\/s|MT\/s|GHz|MHz|kHz)\b/i);
  if (rateMatch) {
    return rateMatch[0].replace(/\s+/g, ' ').trim();
  }
  return src
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+(Eff|Raw|Agg|Aggregate|Line-Rate)\b/gi, '')
    .replace(/(\d+)-bit\b/gi, '$1b')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Build a concise, information-dense hardware interconnect badge label from a BusLink
 * (kept compact around <= 23 chars so pills sit cleanly in corridors without overlapping).
 * Never degrades to generic plane names like "In-Band Data".
 */
/**
 * Ultra-crisp resting CAD copper-trace callout token (<= 16 chars, e.g. "PCIe 6.0 x16",
 * "OOB SMBus", "UCIe-A 16-Ch", "AXI4 512b", "ONFI 5.1") without verbose trailing rates.
 */
export function formatCompactCadTracePill(bus: BusLink, maxLen = 16): string {
  const base = compactInterconnectName((bus.interconnectType ?? bus.label).trim())
    .replace(/\bHost\s+/gi, '')
    .replace(/\bShared\b/gi, '')
    .replace(/\bShadow\s+/gi, '')
    .replace(/\bHealth\s+/gi, '')
    .replace(/\bSecure\s+Boot\s+/gi, 'RoT ')
    .replace(/\bTransport\b/gi, '')
    .replace(/\b(?:PLP\s+)?Hold-Up\s+Rail\b/gi, 'PLP Rail')
    .replace(/\b([A-Za-z0-9-]+)\s+\1\b/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (base.length <= maxLen) return base;
  return truncateText(base, maxLen);
}

export function formatBusInterconnectBadge(bus: BusLink, maxLen = 24): string {
  const baseName = compactInterconnectName((bus.interconnectType ?? bus.label).trim());
  const compactRate = extractCompactRate(bus);

  if (!compactRate) {
    return truncateText(baseName, maxLen);
  }

  const lowerName = baseName.toLowerCase();
  if (lowerName.includes(compactRate.toLowerCase())) {
    return truncateText(baseName, maxLen);
  }

  const combined = `${baseName} · ${compactRate}`;
  if (combined.length <= maxLen) {
    return combined;
  }

  // Fit compact type + rate within maxLen whenever rate is a concise engineering number
  const availForType = maxLen - compactRate.length - 3;
  if (compactRate.length <= 10 && availForType >= 9) {
    return `${truncateText(baseName, availForType)} · ${compactRate}`;
  }
  return truncateText(baseName, maxLen);
}

