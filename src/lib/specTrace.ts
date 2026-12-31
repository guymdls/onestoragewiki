import {
  resolveEffectiveLayoutMode,
  type IsoLayoutMode,
} from '../layout/elkIsoLayout';
import type { BusLink, Entity, SpecOverlay } from '../schema/atlas';

export const SPEC_COLOR_PALETTE = [
  '#0284C7',
  '#0891B2',
  '#2563EB',
  '#4F46E5',
  '#D97706',
  '#7C3AED',
  '#DB2777',
  '#0D9488',
  '#059669',
  '#DC2626',
] as const;

export type PortDirection = 'in' | 'out' | 'bi';

export const DIRECTION_COLORS: Record<PortDirection, string> = {
  in: '#06B6D4',
  out: '#F97316',
  bi: '#8B5CF6',
};

export interface SpecCatalogEntry {
  id: string;
  fullName: string;
  shortLabel: string;
  color: string;
  summary: string;
  /** `true` for textbooks / reference books, `false` for formal industry specifications. */
  isBook?: boolean;
  directEntityIds: Set<string>;
  bubbledEntityIds: Set<string>;
  directBusIds: Set<string>;
  overlaysByEntityId: Map<string, SpecOverlay[]>;
  aggregatedOverlaysByEntityId: Map<
    string,
    Array<{ entityId: string; overlay: SpecOverlay }>
  >;
}

export interface SpecCatalog {
  specs: SpecCatalogEntry[];
  byId: Map<string, SpecCatalogEntry>;
  specIdsByEntityId: Map<string, string[]>;
  directSpecIdsByEntityId: Map<string, string[]>;
  specIdsByBusId: Map<string, string[]>;
}

export interface DirectionalPort {
  portNumber: number;
  direction: PortDirection;
  bus: BusLink;
  /** All boundary buses folded into this visible port entry (first is `bus`). */
  buses: BusLink[];
  peerEntityId: string;
  peerVisibleEntityId: string;
  localEntityId: string;
  specIds: string[];
}

export interface TraceVisibleEdge {
  id: string;
  sourceVisibleId: string;
  targetVisibleId: string;
  busIds: string[];
  buses?: BusLink[];
  bus?: BusLink;
  bidirectional?: boolean;
}

export interface TraceHighlightState {
  mode: 'none' | 'lens' | 'trace' | 'wire';
  lensSpecId: string | null;
  lensColor: string | null;
  focusEntityId: string | null;
  focusBusId: string | null;
  litEntityIds: Set<string>;
  litBusIds: Set<string>;
  /** Numbered 1..N markers on visible lit entities in Spec Lens mode */
  lensEntityNumbers: Map<string, number>;
  /** Direction color per lit bus/edge in I/O Trace or Wire mode */
  busDirections: Map<string, PortDirection>;
  /** Numbered 1..N port badge per lit bus/edge in I/O Trace mode */
  busPortNumbers: Map<string, number>;
}

export interface ComputeTraceHighlightInput {
  entities: Entity[];
  buses: BusLink[];
  specCatalog: SpecCatalog;
  visibleEntityIds: Iterable<string>;
  visibleEdges?: TraceVisibleEdge[];
  activeFlowId?: string | null;
  activeSpecLensId?: string | null;
  hoverSpecLensId?: string | null;
  hoverMatrixEntityId?: string | null;
  selectedEntityId?: string | null;
  selectedBusId?: string | null;
}

const COMPOUND_SPEC_SPLIT_RE = /\s+&\s+/;

const REFERENCE_BOOK_EXCLUSION_RE =
  /\b(?:Edition|Ed\.?|OSTEP|Perspective|Quantitative|Systems\s+Performance|MindShare|Inside\s+(?:Solid\s+State\s+Drives?|SSDs?)|Three\s+Easy\s+Pieces|Computer\s+(?:Architecture|Systems))\b/i;

const FORMAL_SPEC_SIGNAL_RE =
  /\b(?:Specification|Spec\.?|Standard|Revision|Rev\.?|Version|Ver\.?|v0\.|v2\.|v\d+\.\d+|NVMe|NVM\s+Express|PCIe?|PCI\s+Express|OCP|TCG|SPDM|DICE|HBF|IEEE|ANSI|ISO|JEDEC|ONFI|SNIA|DMTF|IETF|RFC\s*\d+)\b/i;

const FEATURED_BOOK_RE = /\bInside\s+(?:Solid\s+State\s+Drives?|SSDs?)\b/i;

function classifyIsPrimarySpecName(fullName: string): boolean {
  const trimmed = fullName.trim();
  if (!trimmed) return false;
  if (REFERENCE_BOOK_EXCLUSION_RE.test(trimmed)) return false;
  return FORMAL_SPEC_SIGNAL_RE.test(trimmed);
}

/**
 * Returns `true` when `entry` represents a formal industry specification
 * (as opposed to a general textbook or technical reference book).
 */
export function isPrimarySpec(
  entry: Pick<SpecCatalogEntry, 'fullName' | 'isBook'>,
): boolean {
  if (typeof entry.isBook === 'boolean') {
    return !entry.isBook;
  }
  return classifyIsPrimarySpecName(entry.fullName);
}

/**
 * Splits compound overlay names (e.g. `"Spec A & Spec B"`) into constituent spec strings.
 */
export function splitSpecNames(rawSpecName: string): string[] {
  const trimmed = rawSpecName.trim();
  if (!trimmed) return [];
  if (!COMPOUND_SPEC_SPLIT_RE.test(trimmed)) return [trimmed];
  return trimmed
    .split(COMPOUND_SPEC_SPLIT_RE)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/**
 * Generic, domain-agnostic normalization from any specification/book title into
 * a stable canonical ID and a concise `<= 14`-character pill label.
 */
export function normalizeSpecLabel(rawName: string): {
  id: string;
  shortLabel: string;
} {
  let s = rawName.trim();

  // Drop slash-separated alternate version tails (e.g. "v2.8 / v2.7" -> "v2.8")
  s = s.replace(/\s*\/\s*v?\d+(?:\.\d+)*/gi, '');

  // If a verbose title carries a crisp parenthetical acronym like "(OSTEP)", use it
  const parenAcronymMatch = s.match(/\(([A-Z][A-Z0-9-]{2,7})\)/);
  if (parenAcronymMatch) {
    const beforeParen = s.slice(0, parenAcronymMatch.index).trim();
    const acronym = parenAcronymMatch[1];
    // Only collapse to the parenthetical acronym when it is a long book/doc title
    // rather than an abbreviation embedded in a versioned standard (e.g. "(SSC): Opal").
    const hasVersion = /\b\d+\.\d+\b/.test(s);
    if (!hasVersion && beforeParen.split(/\s+/).length >= 4 && acronym !== 'SSDs') {
      const id = slugifySpecId(acronym);
      return { id, shortLabel: acronym.slice(0, 14) };
    }
  }

  // Remove parenthetical remarks like "(2nd Ed.)", "(SSDs)", "(SSC)", "(MindShare)"
  s = s.replace(/\([^)]*\)/g, ' ');

  // Normalize standard engineering compound phrases generically
  s = s
    .replace(/\bNVM\s+Express\b/gi, 'NVMe')
    .replace(/\bPCI\s+Express\b/gi, 'PCIe')
    .replace(/\bSolid\s+State\s+Drives?\b/gi, 'SSDs')
    .replace(/\bDatacenter\s+NVMe\s+SSD\b/gi, 'DSSD')
    .replace(/\bDatacenter\b/gi, 'DC')
    .replace(/\bManagement\s+Interface\b/gi, 'MI')
    .replace(/\bCommand\s+Set\b/gi, 'Cmd')
    .replace(/\bover\s+PCIe\s+Transport\b/gi, '/PCIe')
    .replace(/\bHigh\s+Bandwidth\s+Flash\b/gi, 'HBF')
    .replace(/\bStorage\s+Security\s+Subsystem\s+Class\b/gi, '')
    .replace(/\bStorage\s+Architecture\b/gi, '')
    .replace(/\bTechnology\b/gi, 'Tech')
    .replace(/\bComputer\s+Architecture\b/gi, 'Comp Arch')
    .replace(/\bComputer\s+Systems\b/gi, 'Comp Systems')
    .replace(/\bSystems\s+Performance\b/gi, 'Systems Perf');

  // If there is a colon, drop descriptive book subtitles when left side already has >= 2 words;
  // otherwise keep the right side (e.g. "TCG: Opal, Version 2.30" -> "TCG Opal 2.30").
  const colonIdx = s.indexOf(':');
  if (colonIdx !== -1) {
    const left = s.slice(0, colonIdx).trim();
    const right = s.slice(colonIdx + 1).trim();
    const leftWords = left.split(/\s+/).filter(Boolean);
    if (leftWords.length >= 2 && !/\d+\.\d+/.test(right)) {
      s = left;
    } else {
      s = `${left} ${right}`;
    }
  }

  // Strip boilerplate document/edition words while keeping version numbers
  s = s.replace(
    /\b(?:Specification|Spec\.?|Standard|Revision|Rev\.?|Version|Ver\.?|Edition|Ed\.?|Second|Third|Fourth|Fifth|\d+(?:st|nd|rd|th)|2e|3e|4e|5e)\b/gi,
    ' ',
  );

  // Strip leading 'v' before version digits (e.g. "v2.8" -> "2.8")
  s = s.replace(/\bv(?=\d+(?:\.\d+)*\b)/gi, '');

  // Clean punctuation & whitespace
  s = s.replace(/[,;:]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Tighten common compound notations
  s = s
    .replace(/\bNVMe\s+NVM\b/gi, 'NVMe')
    .replace(/\bNVMe\s+MI\b/gi, 'NVMe-MI')
    .replace(/\bNVMe\s+\/PCIe\b/gi, 'NVMe/PCIe')
    .replace(/\bPCIe\s+Base\b/gi, 'PCIe')
    .replace(/\s+\/\s+/g, '/');

  s = s.replace(/\s+/g, ' ').trim();

  // Enforce <= 14 char budget cleanly while keeping trailing version number if present
  const shortLabel = fitShortLabel(s, 14);
  const id = slugifySpecId(shortLabel || rawName);
  return { id, shortLabel: shortLabel || rawName.slice(0, 14) };
}

function fitShortLabel(label: string, maxLen: number): string {
  if (label.length <= maxLen) return label;
  const tokens = label.split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) return label.slice(0, maxLen).trim();

  const last = tokens[tokens.length - 1];
  const hasTrailingVersion = /^\d+(?:\.\d+)*$/.test(last);

  if (hasTrailingVersion) {
    const bodyTokens = tokens.slice(0, -1);
    const suffix = ` ${last}`;
    const budget = maxLen - suffix.length;
    if (budget >= 3) {
      let body = '';
      for (const tok of bodyTokens) {
        const candidate = body ? `${body} ${tok}` : tok;
        if (candidate.length <= budget) {
          body = candidate;
        } else if (!body) {
          body = tok.slice(0, budget);
          break;
        } else {
          break;
        }
      }
      return `${body.trim()}${suffix}`.slice(0, maxLen).trim();
    }
  }

  let acc = '';
  for (const tok of tokens) {
    const candidate = acc ? `${acc} ${tok}` : tok;
    if (candidate.length <= maxLen) {
      acc = candidate;
    } else if (!acc) {
      return tok.slice(0, maxLen).trim();
    } else {
      break;
    }
  }
  return acc.trim();
}

function slugifySpecId(input: string): string {
  const slug = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'spec';
}

function choosePreferredFullName(existing: string, candidate: string, isCompound: boolean): string {
  if (!existing) return candidate;
  if (isCompound) return existing;
  // Prefer cleaner non-slash full names; otherwise prefer longer descriptive full name
  const existingHasSlash = existing.includes('/');
  const candidateHasSlash = candidate.includes('/');
  if (existingHasSlash && !candidateHasSlash) return candidate;
  if (!existingHasSlash && candidateHasSlash) return existing;
  return candidate.length > existing.length ? candidate : existing;
}

function buildHierarchyIndex(entities: Entity[]): {
  entityById: Map<string, Entity>;
  childrenByParent: Map<string | null, Entity[]>;
  indexById: Map<string, number>;
} {
  const entityById = new Map<string, Entity>();
  const childrenByParent = new Map<string | null, Entity[]>();
  const indexById = new Map<string, number>();

  entities.forEach((entity, idx) => {
    entityById.set(entity.id, entity);
    indexById.set(entity.id, idx);
    const siblings = childrenByParent.get(entity.parentId) ?? [];
    siblings.push(entity);
    childrenByParent.set(entity.parentId, siblings);
  });

  return { entityById, childrenByParent, indexById };
}

/**
 * Dynamically discovers 100% of governing specifications from `entities[].specOverlays`
 * and `buses[].specOverlays`, normalizes duplicate edition/revision variants, bubbles
 * coverage up the `parentId` hierarchy (for L1, L2, and L3), and assigns deterministic
 * high-contrast colors.
 */
export function buildSpecCatalog(
  entities: Entity[],
  buses: BusLink[],
): SpecCatalog {
  const { entityById } = buildHierarchyIndex(entities);

  interface MutableSpec {
    id: string;
    fullName: string;
    shortLabel: string;
    directEntityIds: Set<string>;
    bubbledEntityIds: Set<string>;
    directBusIds: Set<string>;
    overlaysByEntityId: Map<string, SpecOverlay[]>;
    aggregatedOverlaysByEntityId: Map<
      string,
      Array<{ entityId: string; overlay: SpecOverlay }>
    >;
    sampleRefs: Set<string>;
    sampleNotes: string[];
  }

  const mutableById = new Map<string, MutableSpec>();
  const directSpecSetsByEntity = new Map<string, Set<string>>();
  const bubbledSpecSetsByEntity = new Map<string, Set<string>>();
  const specSetsByBus = new Map<string, Set<string>>();

  const getOrCreateSpec = (rawSegment: string, isCompound: boolean): MutableSpec => {
    const { id, shortLabel } = normalizeSpecLabel(rawSegment);
    let entry = mutableById.get(id);
    if (!entry) {
      entry = {
        id,
        fullName: rawSegment.trim(),
        shortLabel,
        directEntityIds: new Set<string>(),
        bubbledEntityIds: new Set<string>(),
        directBusIds: new Set<string>(),
        overlaysByEntityId: new Map<string, SpecOverlay[]>(),
        aggregatedOverlaysByEntityId: new Map<
          string,
          Array<{ entityId: string; overlay: SpecOverlay }>
        >(),
        sampleRefs: new Set<string>(),
        sampleNotes: [],
      };
      mutableById.set(id, entry);
    } else {
      entry.fullName = choosePreferredFullName(entry.fullName, rawSegment.trim(), isCompound);
    }
    return entry;
  };

  // 1. Collect from entities and bubble up parentId chain
  for (const entity of entities) {
    for (const overlay of entity.specOverlays) {
      const parts = splitSpecNames(overlay.specName);
      const isCompound = parts.length > 1;
      for (const part of parts) {
        const spec = getOrCreateSpec(part, isCompound);
        spec.directEntityIds.add(entity.id);

        const directList = spec.overlaysByEntityId.get(entity.id) ?? [];
        directList.push(overlay);
        spec.overlaysByEntityId.set(entity.id, directList);

        let directSet = directSpecSetsByEntity.get(entity.id);
        if (!directSet) {
          directSet = new Set<string>();
          directSpecSetsByEntity.set(entity.id, directSet);
        }
        directSet.add(spec.id);

        if (overlay.sectionRef && spec.sampleRefs.size < 4) {
          spec.sampleRefs.add(overlay.sectionRef.trim());
        }
        if (overlay.notes && spec.sampleNotes.length < 2) {
          spec.sampleNotes.push(overlay.notes.trim());
        }

        // Bubble up ancestor chain (including self)
        let curId: string | null = entity.id;
        const visited = new Set<string>();
        while (curId !== null && !visited.has(curId)) {
          visited.add(curId);
          spec.bubbledEntityIds.add(curId);

          const aggList = spec.aggregatedOverlaysByEntityId.get(curId) ?? [];
          aggList.push({ entityId: entity.id, overlay });
          spec.aggregatedOverlaysByEntityId.set(curId, aggList);

          let bubbledSet = bubbledSpecSetsByEntity.get(curId);
          if (!bubbledSet) {
            bubbledSet = new Set<string>();
            bubbledSpecSetsByEntity.set(curId, bubbledSet);
          }
          bubbledSet.add(spec.id);

          curId = entityById.get(curId)?.parentId ?? null;
        }
      }
    }
  }

  // 2. Collect from buses
  for (const bus of buses) {
    for (const overlay of bus.specOverlays) {
      const parts = splitSpecNames(overlay.specName);
      const isCompound = parts.length > 1;
      for (const part of parts) {
        const spec = getOrCreateSpec(part, isCompound);
        spec.directBusIds.add(bus.id);

        let busSet = specSetsByBus.get(bus.id);
        if (!busSet) {
          busSet = new Set<string>();
          specSetsByBus.set(bus.id, busSet);
        }
        busSet.add(spec.id);

        if (overlay.sectionRef && spec.sampleRefs.size < 4) {
          spec.sampleRefs.add(overlay.sectionRef.trim());
        }
      }
    }
  }

  // 3. Smart Primary-Spec Ordering:
  //    - Formal industry specifications first (ordered by covered entity/bus count descending)
  //    - Technical reference books after (`Inside Solid State Drives` first among books,
  //      followed by the remaining reference books by coverage descending)
  const sortedMutable = Array.from(mutableById.values()).sort((a, b) => {
    const primaryA = classifyIsPrimarySpecName(a.fullName);
    const primaryB = classifyIsPrimarySpecName(b.fullName);
    if (primaryA !== primaryB) return primaryA ? -1 : 1;

    if (!primaryA && !primaryB) {
      const featuredA = FEATURED_BOOK_RE.test(a.fullName);
      const featuredB = FEATURED_BOOK_RE.test(b.fullName);
      if (featuredA !== featuredB) return featuredA ? -1 : 1;
    }

    const covDiff =
      b.directEntityIds.size +
      b.directBusIds.size -
      (a.directEntityIds.size + a.directBusIds.size);
    if (covDiff !== 0) return covDiff;
    const entityDiff = b.directEntityIds.size - a.directEntityIds.size;
    if (entityDiff !== 0) return entityDiff;
    const bubbleDiff = b.bubbledEntityIds.size - a.bubbledEntityIds.size;
    if (bubbleDiff !== 0) return bubbleDiff;
    return a.shortLabel.localeCompare(b.shortLabel);
  });

  const specOrderIndex = new Map<string, number>();
  const specs: SpecCatalogEntry[] = sortedMutable.map((m, idx) => {
    specOrderIndex.set(m.id, idx);
    const color = SPEC_COLOR_PALETTE[idx % SPEC_COLOR_PALETTE.length];
    const refs = Array.from(m.sampleRefs).slice(0, 3);
    const blockWord = m.directEntityIds.size === 1 ? 'block' : 'blocks';
    const busWord = m.directBusIds.size === 1 ? 'bus' : 'buses';
    const coverageText = `Governs ${m.directEntityIds.size} ${blockWord} & ${m.directBusIds.size} ${busWord}`;
    const summary =
      refs.length > 0
        ? `${coverageText} · ${refs.join(' · ')}`
        : m.sampleNotes[0]
          ? `${coverageText} · ${m.sampleNotes[0].slice(0, 110)}`
          : coverageText;

    return {
      id: m.id,
      fullName: m.fullName,
      shortLabel: m.shortLabel,
      color,
      summary,
      isBook: !classifyIsPrimarySpecName(m.fullName),
      directEntityIds: m.directEntityIds,
      bubbledEntityIds: m.bubbledEntityIds,
      directBusIds: m.directBusIds,
      overlaysByEntityId: m.overlaysByEntityId,
      aggregatedOverlaysByEntityId: m.aggregatedOverlaysByEntityId,
    };
  });

  const byId = new Map<string, SpecCatalogEntry>(specs.map((s) => [s.id, s]));

  const sortSpecIds = (ids: Set<string>): string[] =>
    Array.from(ids).sort(
      (a, b) => (specOrderIndex.get(a) ?? 999) - (specOrderIndex.get(b) ?? 999),
    );

  const specIdsByEntityId = new Map<string, string[]>();
  for (const [eid, set] of bubbledSpecSetsByEntity) {
    specIdsByEntityId.set(eid, sortSpecIds(set));
  }

  const directSpecIdsByEntityId = new Map<string, string[]>();
  for (const [eid, set] of directSpecSetsByEntity) {
    directSpecIdsByEntityId.set(eid, sortSpecIds(set));
  }

  const specIdsByBusId = new Map<string, string[]>();
  for (const [bid, set] of specSetsByBus) {
    specIdsByBusId.set(bid, sortSpecIds(set));
  }

  return {
    specs,
    byId,
    specIdsByEntityId,
    directSpecIdsByEntityId,
    specIdsByBusId,
  };
}

/**
 * Returns all visible entity IDs for the Unified High-Resolution Single-Page view
 * (all non-bypassed entities when `zoomEntityId === null`, or the subtree if scoped)
 * so Inspector (`Spec Lens` numbering, `Ports` numbering, `Matrix` rows) and `IsoCanvas`
 * operate on the exact same visible entity set.
 */
export function getVisibleEntityIdsForView(
  entities: Entity[],
  zoomEntityId: string | null,
  layoutMode: IsoLayoutMode = 'unified',
): Set<string> {
  const { entityById, childrenByParent } = buildHierarchyIndex(entities);
  void resolveEffectiveLayoutMode(layoutMode, zoomEntityId, entityById);

  if (zoomEntityId === null) {
    return new Set(entities.map((e) => e.id));
  }

  if (!entityById.has(zoomEntityId)) {
    return new Set(entities.map((e) => e.id));
  }

  const visible = new Set<string>();
  const queue: string[] = [zoomEntityId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visible.has(current)) continue;
    visible.add(current);
    for (const child of childrenByParent.get(current) ?? []) {
      if (!visible.has(child.id)) {
        queue.push(child.id);
      }
    }
  }
  return visible;
}

const EXPLICIT_BI_SYMBOL_RE = /(?:<->|↔|⇄)/;

const ONE_WAY_TEXT_RE =
  /(?:(?<!<)->|→|\bone[- ]way\b|\brail\b|\bpower\b|\bboot\b|\binline\b|\binterrupts?\b|\birq\b|\bmsi-?x\b|\bdoorbells?\b|\bwrite[- ]only\b|\bread[- ]only\b|\bpoll(?:ing)?\b|\btelemetry\b|\bevents?\b|\balerts?\b|\binject(?:ion)?\b|\bsubmit(?:s|sion)?\b|\bdispatch\b|\btrigger\b|\bnotifications?\b)/i;

const BIDIRECTIONAL_TRANSPORT_RE =
  /\b(?:pcie|pci\s+express|ddr\d?|lpddr\d?|hbm\d?e?|ucie|onfi|toggle|axi\d?|smbus|i2c|i3c|mctp|mesh|snoop|coherent|read\/write|r\/w|rw|duplex|p2p|dma|tsv|crossbar|memory-bus|serdes-lanes|flash-channel|die-interposer|sideband-oob)\b/i;

/**
 * Classifies a bus's direction relative to a focused entity (`isOutgoing = true` when
 * `bus.fromEntityId` is inside the focused entity's subtree).
 */
export function classifyBusDirection(
  bus: BusLink,
  isOutgoing: boolean,
  hasOpposingBus = false,
): PortDirection {
  if (hasOpposingBus) return 'bi';

  const labelAndSummary = `${bus.label} ${bus.summary}`;
  if (EXPLICIT_BI_SYMBOL_RE.test(labelAndSummary)) {
    return 'bi';
  }

  if (ONE_WAY_TEXT_RE.test(labelAndSummary)) {
    return isOutgoing ? 'out' : 'in';
  }

  const transportText = [
    bus.medium ?? '',
    bus.interconnectType ?? '',
    bus.protocolLayers.join(' '),
    bus.label,
    bus.summary,
  ].join(' ');

  if (BIDIRECTIONAL_TRANSPORT_RE.test(transportText)) {
    return 'bi';
  }

  return isOutgoing ? 'out' : 'in';
}

function collectSubtreeIds(
  rootId: string,
  childrenByParent: Map<string | null, Entity[]>,
): Set<string> {
  const result = new Set<string>([rootId]);
  const stack = [rootId];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const child of childrenByParent.get(cur) ?? []) {
      if (!result.has(child.id)) {
        result.add(child.id);
        stack.push(child.id);
      }
    }
  }
  return result;
}

function resolveVisibleAncestor(
  entityId: string,
  entityById: Map<string, Entity>,
  visibleSet: Set<string>,
): string | null {
  let cur: string | null = entityId;
  const seen = new Set<string>();
  while (cur !== null && !seen.has(cur)) {
    if (visibleSet.has(cur)) return cur;
    seen.add(cur);
    cur = entityById.get(cur)?.parentId ?? null;
  }
  return null;
}

function resolveBusSpecIds(bus: BusLink, specCatalog?: SpecCatalog): string[] {
  if (specCatalog) {
    return specCatalog.specIdsByBusId.get(bus.id) ?? [];
  }
  const ids = new Set<string>();
  for (const overlay of bus.specOverlays) {
    for (const part of splitSpecNames(overlay.specName)) {
      ids.add(normalizeSpecLabel(part).id);
    }
  }
  return Array.from(ids);
}

const DIRECTION_SORT_RANK: Record<PortDirection, number> = {
  in: 0,
  bi: 1,
  out: 2,
};

/**
 * Dynamically computes numbered directional I/O ports (`in` / `out` / `bi`) crossing
 * `entityId`'s subtree boundary. When `visibleEntityIds` is supplied, peer endpoints
 * resolve cleanly to their visible containers and fold per visible peer so port numbers
 * (`1..N`) match drawn 3D canvas edges 1-to-1 across L1, L2, and L3.
 */
export function computeDirectionalPorts(
  entityId: string,
  entities: Entity[],
  buses: BusLink[],
  visibleEntityIds?: Set<string>,
  specCatalog?: SpecCatalog,
): DirectionalPort[] {
  const { entityById, childrenByParent, indexById } = buildHierarchyIndex(entities);
  if (!entityById.has(entityId)) return [];

  const subtreeIds = collectSubtreeIds(entityId, childrenByParent);
  const hasVisibleFilter = Boolean(visibleEntityIds && visibleEntityIds.size > 0);
  const localVisibleId = hasVisibleFilter
    ? resolveVisibleAncestor(entityId, entityById, visibleEntityIds!)
    : entityId;
  const entityIsDirectlyVisible = hasVisibleFilter && visibleEntityIds!.has(entityId);

  interface RawCrossing {
    bus: BusLink;
    isOutgoing: boolean;
    localEntityId: string;
    peerEntityId: string;
    peerVisibleEntityId: string;
  }

  const crossings: RawCrossing[] = [];
  for (const bus of buses) {
    const fromIn = subtreeIds.has(bus.fromEntityId);
    const toIn = subtreeIds.has(bus.toEntityId);
    if (fromIn === toIn) continue;

    const isOutgoing = fromIn;
    const localEntityId = isOutgoing ? bus.fromEntityId : bus.toEntityId;
    const peerEntityId = isOutgoing ? bus.toEntityId : bus.fromEntityId;

    let peerVisibleEntityId = peerEntityId;
    if (hasVisibleFilter) {
      const resolvedPeer = resolveVisibleAncestor(
        peerEntityId,
        entityById,
        visibleEntityIds!,
      );
      if (resolvedPeer) {
        // When inspecting a deep child whose container is collapsed, avoid collapsing
        // sibling peers onto our own parent container so Inspector still lists real peers.
        if (!entityIsDirectlyVisible && resolvedPeer === localVisibleId) {
          peerVisibleEntityId = peerEntityId;
        } else {
          peerVisibleEntityId = resolvedPeer;
        }
      }
    }

    if (entityIsDirectlyVisible && peerVisibleEntityId === entityId) {
      continue;
    }

    crossings.push({
      bus,
      isOutgoing,
      localEntityId,
      peerEntityId,
      peerVisibleEntityId,
    });
  }

  // Group by `peerVisibleEntityId` so visible L1/L2/L3 edges deduplicate 1-to-1
  const groupedByPeer = new Map<string, RawCrossing[]>();
  for (const crossing of crossings) {
    const bucket = groupedByPeer.get(crossing.peerVisibleEntityId) ?? [];
    bucket.push(crossing);
    groupedByPeer.set(crossing.peerVisibleEntityId, bucket);
  }

  const specOrderIndex = new Map<string, number>();
  if (specCatalog) {
    specCatalog.specs.forEach((s, i) => specOrderIndex.set(s.id, i));
  }

  const rawPorts: Array<Omit<DirectionalPort, 'portNumber'>> = [];

  for (const [peerVisibleEntityId, group] of groupedByPeer) {
    const hasOut = group.some((g) => g.isOutgoing);
    const hasIn = group.some((g) => !g.isOutgoing);
    const hasOpposing = hasOut && hasIn;

    let direction: PortDirection;
    if (hasOpposing) {
      direction = 'bi';
    } else {
      const classified = group.map((g) =>
        classifyBusDirection(g.bus, g.isOutgoing, false),
      );
      if (classified.includes('bi')) {
        direction = 'bi';
      } else if (classified.includes('in') && classified.includes('out')) {
        direction = 'bi';
      } else {
        direction = classified[0] ?? (hasOut ? 'out' : 'in');
      }
    }

    // Pick representative primary bus: prefer in-band-data, then control-admin, then first
    const sortedGroup = [...group].sort((a, b) => {
      const rank = (plane: BusLink['plane']): number => {
        if (plane === 'in-band-data') return 0;
        if (plane === 'control-admin') return 1;
        if (plane === 'security-crypto') return 2;
        if (plane === 'oob-management') return 3;
        return 4;
      };
      const rDiff = rank(a.bus.plane) - rank(b.bus.plane);
      if (rDiff !== 0) return rDiff;
      return a.bus.id.localeCompare(b.bus.id);
    });

    const primary = sortedGroup[0];
    const specIdSet = new Set<string>();
    for (const item of sortedGroup) {
      for (const sid of resolveBusSpecIds(item.bus, specCatalog)) {
        specIdSet.add(sid);
      }
    }
    const specIds = Array.from(specIdSet).sort(
      (a, b) => (specOrderIndex.get(a) ?? 999) - (specOrderIndex.get(b) ?? 999),
    );

    rawPorts.push({
      direction,
      bus: primary.bus,
      buses: sortedGroup.map((item) => item.bus),
      peerEntityId: primary.peerEntityId,
      peerVisibleEntityId,
      localEntityId: primary.localEntityId,
      specIds,
    });
  }

  // Deterministic ordering across both Canvas and Inspector:
  // group by direction (in -> bi -> out), then architectural entity order
  rawPorts.sort((a, b) => {
    const dDiff = DIRECTION_SORT_RANK[a.direction] - DIRECTION_SORT_RANK[b.direction];
    if (dDiff !== 0) return dDiff;
    const peerA = entityById.get(a.peerVisibleEntityId);
    const peerB = entityById.get(b.peerVisibleEntityId);
    const tierDiff = (peerA?.layoutTier ?? 99) - (peerB?.layoutTier ?? 99);
    if (tierDiff !== 0) return tierDiff;
    const idxDiff =
      (indexById.get(a.peerVisibleEntityId) ?? 9999) -
      (indexById.get(b.peerVisibleEntityId) ?? 9999);
    if (idxDiff !== 0) return idxDiff;
    return a.peerVisibleEntityId.localeCompare(b.peerVisibleEntityId);
  });

  return rawPorts.map((port, idx) => ({
    ...port,
    portNumber: idx + 1,
  }));
}

/**
 * Deterministic ordering of visible entities covered by a spec so Spec Lens numbered
 * badges (`1..N`) on the 3D canvas match the Inspector's `Spec Lens` tab 1-to-1.
 */
export function getOrderedVisibleLensEntities(
  specId: string,
  visibleEntityIds: Iterable<string>,
  entities: Entity[],
  specCatalog: SpecCatalog,
): Entity[] {
  const spec = specCatalog.byId.get(specId);
  if (!spec) return [];
  const { entityById, indexById } = buildHierarchyIndex(entities);
  const visibleSet = new Set(visibleEntityIds);

  const covered: Entity[] = [];
  for (const vid of visibleSet) {
    if (!spec.bubbledEntityIds.has(vid)) continue;
    const ent = entityById.get(vid);
    if (ent) covered.push(ent);
  }

  covered.sort((a, b) => {
    const tierDiff = (a.layoutTier ?? 99) - (b.layoutTier ?? 99);
    if (tierDiff !== 0) return tierDiff;
    const elevDiff = (a.elevationTier ?? 0) - (b.elevationTier ?? 0);
    if (elevDiff !== 0) return elevDiff;
    return (indexById.get(a.id) ?? 9999) - (indexById.get(b.id) ?? 9999);
  });

  return covered;
}

function emptyTraceHighlight(): TraceHighlightState {
  return {
    mode: 'none',
    lensSpecId: null,
    lensColor: null,
    focusEntityId: null,
    focusBusId: null,
    litEntityIds: new Set<string>(),
    litBusIds: new Set<string>(),
    lensEntityNumbers: new Map<string, number>(),
    busDirections: new Map<string, PortDirection>(),
    busPortNumbers: new Map<string, number>(),
  };
}

/**
 * Computes `TraceHighlightState` for ANY visible set of entities & edges across L1, L2, and L3.
 *
 * Priority:
 *  1. `hoverSpecLensId ?? activeSpecLensId` -> `'lens'`
 *  2. If `activeFlowId` is active (and no spec lens is hovered/pinned) -> `'none'`
 *     so guided flow playback highlighting is never interfered with.
 *  3. `hoverMatrixEntityId ?? selectedEntityId` -> `'trace'`
 *  4. `selectedBusId` -> `'wire'`
 *  5. Otherwise -> `'none'`
 */
export function computeTraceHighlight(
  input: ComputeTraceHighlightInput,
): TraceHighlightState {
  const {
    entities,
    buses,
    specCatalog,
    visibleEntityIds,
    visibleEdges = [],
    activeFlowId = null,
    activeSpecLensId = null,
    hoverSpecLensId = null,
    hoverMatrixEntityId = null,
    selectedEntityId = null,
    selectedBusId = null,
  } = input;

  const effectiveLensId = hoverSpecLensId ?? activeSpecLensId ?? null;

  // Never interfere with guided flow playback unless user explicitly hovers/pins a Spec Lens
  if (activeFlowId && !effectiveLensId) {
    return emptyTraceHighlight();
  }

  const visibleSet = new Set(visibleEntityIds);
  const { entityById } = buildHierarchyIndex(entities);

  // 1. Spec Lens mode
  if (effectiveLensId) {
    const spec = specCatalog.byId.get(effectiveLensId);
    if (!spec) return emptyTraceHighlight();

    const orderedVisible = getOrderedVisibleLensEntities(
      effectiveLensId,
      visibleSet,
      entities,
      specCatalog,
    );

    const litEntityIds = new Set<string>();
    const lensEntityNumbers = new Map<string, number>();
    orderedVisible.forEach((ent, idx) => {
      litEntityIds.add(ent.id);
      lensEntityNumbers.set(ent.id, idx + 1);
    });

    const litBusIds = new Set<string>(spec.directBusIds);
    for (const edge of visibleEdges) {
      const touchesSpecBus = edge.busIds.some((bid) => spec.directBusIds.has(bid));
      if (touchesSpecBus) {
        litBusIds.add(edge.id);
        for (const bid of edge.busIds) {
          if (spec.directBusIds.has(bid)) litBusIds.add(bid);
        }
      }
    }

    return {
      mode: 'lens',
      lensSpecId: spec.id,
      lensColor: spec.color,
      focusEntityId: null,
      focusBusId: null,
      litEntityIds,
      litBusIds,
      lensEntityNumbers,
      busDirections: new Map<string, PortDirection>(),
      busPortNumbers: new Map<string, number>(),
    };
  }

  // 2. Directional I/O Trace mode
  const rawFocusEntityId = hoverMatrixEntityId ?? selectedEntityId ?? null;
  if (rawFocusEntityId) {
    const focusVisibleId = resolveVisibleAncestor(
      rawFocusEntityId,
      entityById,
      visibleSet,
    );
    if (!focusVisibleId) {
      return emptyTraceHighlight();
    }

    const litEntityIds = new Set<string>([focusVisibleId]);
    const litBusIds = new Set<string>();
    const busDirections = new Map<string, PortDirection>();
    const busPortNumbers = new Map<string, number>();

    // Also softly light visible physical anchors of floating software/protocol planes
    const focusEnt = entityById.get(focusVisibleId);
    if (focusEnt?.physicalAnchorIds) {
      for (const anchorId of focusEnt.physicalAnchorIds) {
        const visibleAnchor = resolveVisibleAncestor(anchorId, entityById, visibleSet);
        if (visibleAnchor) litEntityIds.add(visibleAnchor);
      }
    }

    const ports = computeDirectionalPorts(
      focusVisibleId,
      entities,
      buses,
      visibleSet,
      specCatalog,
    );

    for (const port of ports) {
      if (visibleSet.has(port.peerVisibleEntityId)) {
        litEntityIds.add(port.peerVisibleEntityId);
      }
      const portBusIdSet = new Set(port.buses.map((b) => b.id));
      for (const b of port.buses) {
        litBusIds.add(b.id);
        busDirections.set(b.id, port.direction);
        busPortNumbers.set(b.id, port.portNumber);
      }

      for (const edge of visibleEdges) {
        const matchesEndpoints =
          (edge.sourceVisibleId === focusVisibleId &&
            edge.targetVisibleId === port.peerVisibleEntityId) ||
          (edge.targetVisibleId === focusVisibleId &&
            edge.sourceVisibleId === port.peerVisibleEntityId);
        const sharesBus = edge.busIds.some((bid) => portBusIdSet.has(bid));
        if (matchesEndpoints || sharesBus) {
          litBusIds.add(edge.id);
          busDirections.set(edge.id, port.direction);
          busPortNumbers.set(edge.id, port.portNumber);
        }
      }
    }

    return {
      mode: 'trace',
      lensSpecId: null,
      lensColor: null,
      focusEntityId: focusVisibleId,
      focusBusId: null,
      litEntityIds,
      litBusIds,
      lensEntityNumbers: new Map<string, number>(),
      busDirections,
      busPortNumbers,
    };
  }

  // 3. Click-to-Trace Wire Mode — lights the clicked wire AND traces upstream/downstream connected path end-to-end!
  if (selectedBusId) {
    const matchingEdge = visibleEdges.find(
      (e) => e.id === selectedBusId || e.busIds.includes(selectedBusId),
    );
    const matchingBus =
      buses.find((b) => b.id === selectedBusId) ?? matchingEdge?.bus ?? null;

    if (!matchingBus && !matchingEdge) {
      return emptyTraceHighlight();
    }

    const litEntityIds = new Set<string>();
    const litBusIds = new Set<string>();
    const busDirections = new Map<string, PortDirection>();

    const markEdge = (edge: TraceVisibleEdge, dir: PortDirection) => {
      litBusIds.add(edge.id);
      busDirections.set(edge.id, dir);
      for (const bid of edge.busIds) {
        litBusIds.add(bid);
        busDirections.set(bid, dir);
      }
      if (visibleSet.has(edge.sourceVisibleId)) {
        litEntityIds.add(edge.sourceVisibleId);
      }
      if (visibleSet.has(edge.targetVisibleId)) {
        litEntityIds.add(edge.targetVisibleId);
      }
    };

    const seedPlane = matchingBus?.plane ?? matchingEdge?.bus?.plane ?? 'in-band-data';
    const compatiblePlanes =
      seedPlane === 'in-band-data' || seedPlane === 'control-admin'
        ? new Set(['in-band-data', 'control-admin'])
        : new Set([seedPlane]);

    const edgeMatchesChain = (edge: TraceVisibleEdge): boolean => {
      if (edge.id.startsWith('gov-anchor:')) return false;
      const edgeBuses = edge.buses ?? (edge.bus ? [edge.bus] : []);
      if (edgeBuses.length === 0) return true;
      return edgeBuses.some((b) => compatiblePlanes.has(b.plane));
    };

    if (matchingEdge) {
      const seedDir = matchingBus
        ? classifyBusDirection(matchingBus, true, Boolean(matchingEdge.bidirectional))
        : matchingEdge.bidirectional
          ? 'bi'
          : 'out';
      markEdge(matchingEdge, seedDir);

      // Walk upstream (into sourceVisibleId) and downstream (from targetVisibleId) along visible edges
      const MAX_HOPS = 4;
      const visitedDown = new Set<string>([matchingEdge.sourceVisibleId, matchingEdge.targetVisibleId]);
      let frontierDown: string[] = [matchingEdge.targetVisibleId];
      for (let hop = 0; hop < MAX_HOPS && frontierDown.length > 0; hop += 1) {
        const nextFrontier: string[] = [];
        for (const nodeId of frontierDown) {
          for (const edge of visibleEdges) {
            if (litBusIds.has(edge.id) || !edgeMatchesChain(edge)) continue;
            if (edge.sourceVisibleId === nodeId && !visitedDown.has(edge.targetVisibleId)) {
              markEdge(edge, 'out');
              visitedDown.add(edge.targetVisibleId);
              nextFrontier.push(edge.targetVisibleId);
            }
          }
        }
        frontierDown = nextFrontier;
      }

      const visitedUp = new Set<string>([matchingEdge.sourceVisibleId, matchingEdge.targetVisibleId]);
      let frontierUp: string[] = [matchingEdge.sourceVisibleId];
      for (let hop = 0; hop < MAX_HOPS && frontierUp.length > 0; hop += 1) {
        const nextFrontier: string[] = [];
        for (const nodeId of frontierUp) {
          for (const edge of visibleEdges) {
            if (litBusIds.has(edge.id) || !edgeMatchesChain(edge)) continue;
            if (edge.targetVisibleId === nodeId && !visitedUp.has(edge.sourceVisibleId)) {
              markEdge(edge, 'in');
              visitedUp.add(edge.sourceVisibleId);
              nextFrontier.push(edge.sourceVisibleId);
            }
          }
        }
        frontierUp = nextFrontier;
      }
    }

    if (matchingBus) {
      litBusIds.add(matchingBus.id);
      const fromVis = resolveVisibleAncestor(
        matchingBus.fromEntityId,
        entityById,
        visibleSet,
      );
      const toVis = resolveVisibleAncestor(
        matchingBus.toEntityId,
        entityById,
        visibleSet,
      );
      if (fromVis) litEntityIds.add(fromVis);
      if (toVis) litEntityIds.add(toVis);

      const dir = classifyBusDirection(
        matchingBus,
        true,
        Boolean(matchingEdge?.bidirectional),
      );
      busDirections.set(matchingBus.id, dir);
      if (matchingEdge) {
        busDirections.set(matchingEdge.id, dir);
        for (const bid of matchingEdge.busIds) busDirections.set(bid, dir);
      }
    }

    return {
      mode: 'wire',
      lensSpecId: null,
      lensColor: null,
      focusEntityId: null,
      focusBusId: selectedBusId,
      litEntityIds,
      litBusIds,
      lensEntityNumbers: new Map<string, number>(),
      busDirections,
      busPortNumbers: new Map<string, number>(),
    };
  }

  return emptyTraceHighlight();
}
