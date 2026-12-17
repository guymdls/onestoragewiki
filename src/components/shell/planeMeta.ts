import { PlaneId, PlaneIdValues } from '../../schema/atlas';

export interface PlaneMeta {
  /** Full human label. */
  label: string;
  /** Compact label for pills on narrow screens. */
  short: string;
  /** Light-theme base color (also used as fallback). */
  color: string;
  /** CSS custom property (defined in index.css) that switches per theme. */
  cssVar: string;
  /** One-line explanation used by the legend and pill tooltips. */
  description: string;
}

/**
 * Semantic plane metadata. The five planes are a schema-level enum
 * (PlaneIdValues), so their presentation lives here in one place.
 */
export const PLANE_META: Record<PlaneId, PlaneMeta> = {
  'in-band-data': {
    label: 'In-Band Data',
    short: 'Data',
    color: '#2563EB',
    cssVar: '--plane-in-band',
    description:
      'The host data path: read/write payloads, DMA transfers and transport packets carrying user data.',
  },
  'control-admin': {
    label: 'Control / Admin',
    short: 'Control',
    color: '#0891B2',
    cssVar: '--plane-control',
    description:
      'Configuration & control: admin commands, queue setup, register and doorbell writes, feature negotiation.',
  },
  'oob-management': {
    label: 'OOB Mgmt',
    short: 'OOB',
    color: '#D97706',
    cssVar: '--plane-oob',
    description:
      'Out-of-band management: sideband channels (e.g. BMC over SMBus/I²C/MCTP) that work independently of the data path.',
  },
  'security-crypto': {
    label: 'Security',
    short: 'Security',
    color: '#7C3AED',
    cssVar: '--plane-security',
    description:
      'Security & cryptography: authentication, key management, encryption/locking and attestation.',
  },
  'mutation-fault': {
    label: 'Mutation / Fault',
    short: 'Fault',
    color: '#E11D48',
    cssVar: '--plane-mutation',
    description:
      'State changes & faults: mutated state, errors, resets, recovery paths and wear/health events.',
  },
};

export const PLANE_ORDER: readonly PlaneId[] = PlaneIdValues;

/** Theme-aware color (falls back to the light hex if the CSS var is missing). */
export function planeColor(plane: PlaneId): string {
  const meta = PLANE_META[plane];
  return `var(${meta.cssVar}, ${meta.color})`;
}

/** Theme-aware translucent tint of a plane color. `pct` is 0–100. */
export function planeTint(plane: PlaneId, pct: number): string {
  return `color-mix(in srgb, ${planeColor(plane)} ${pct}%, transparent)`;
}
