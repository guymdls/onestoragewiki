import type { PlaneId } from '../../schema/atlas';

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
export const LOD_MIN_LABEL_PX = 11.5;
/** Below this camera scale, edge text labels are hidden (unless highlighted). */
export const LOD_EDGE_LABEL_MIN_SCALE = 0.72;
/** Below this camera scale, block subtitles (category pills) are hidden. */
export const LOD_SUBTITLE_MIN_SCALE = 0.68;
/** Below this camera scale, block icons are hidden when labels need the room. */
export const LOD_ICON_MIN_SCALE = 0.5;

/**
 * Factor by which a label drawn at `baseFontPx` world units must be enlarged so it
 * renders at least `minScreenPx` on screen at `zoomScale`. Clamped to [1, maxFactor].
 */
export function lodLabelFactor(
  zoomScale: number,
  baseFontPx: number,
  maxFactor = 2.6,
  minScreenPx = LOD_MIN_LABEL_PX,
): number {
  const safeScale = Math.max(0.05, zoomScale);
  return Math.max(1, Math.min(maxFactor, minScreenPx / (baseFontPx * safeScale)));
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
    background: '#F8FAFC',
    gridLine: '#E2E8F0',
    gridMajor: '#CBD5E1',
    surface: '#FFFFFF',
    surfaceBorder: '#CBD5E1',
    text: '#0F172A',
    mutedText: '#475569',
    pillBg: 'rgba(255, 255, 255, 0.94)',
    shadow: 'rgba(15, 23, 42, 0.14)',
  },
  dark: {
    background: '#0B1120',
    gridLine: '#1E293B',
    gridMajor: '#334155',
    surface: '#0F172A',
    surfaceBorder: '#334155',
    text: '#F1F5F9',
    mutedText: '#94A3B8',
    pillBg: 'rgba(15, 23, 42, 0.92)',
    shadow: 'rgba(2, 6, 23, 0.55)',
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
