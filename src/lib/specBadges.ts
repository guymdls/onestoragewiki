import type {
  Entity,
  EntityMetricCategory,
  EntityMetricItem,
  RequirementLevel,
  SpecOverlay,
} from '../schema/atlas';

export interface SpecAuthorityBadge {
  specName: string;
  shortTag: string;
  sectionRef: string | null;
  requirementLevel: RequirementLevel | null;
  color: string;
  sourceCitation: string;
}

export const METRIC_CATEGORY_LABELS: Record<EntityMetricCategory, string> = {
  throughput: 'Throughput',
  iops: 'IOPS',
  latency: 'Latency',
  endurance: 'Endurance',
  efficiency: 'Efficiency',
  reliability: 'Reliability',
  capacity: 'Capacity',
  power: 'Power',
};

export const METRIC_CATEGORY_COLORS: Record<EntityMetricCategory, string> = {
  throughput: '#0284C7',
  iops: '#2563EB',
  latency: '#7C3AED',
  endurance: '#D97706',
  efficiency: '#059669',
  reliability: '#0D9488',
  capacity: '#0891B2',
  power: '#DC2626',
};

const FALLBACK_SPEC_PALETTE = [
  '#0284C7',
  '#2563EB',
  '#0891B2',
  '#059669',
  '#4F46E5',
  '#7C3AED',
  '#0D9488',
  '#D97706',
  '#DB2777',
  '#0369A1',
] as const;

const COMPOUND_SPEC_SPLIT_RE = /\s+&\s+/;

const REFERENCE_BOOK_RE =
  /\b(?:Edition|Ed\.?|OSTEP|Perspective|Quantitative|Systems\s+Performance|MindShare|Inside\s+(?:Solid\s+State\s+Drives?|SSDs?)|Three\s+Easy\s+Pieces|Computer\s+(?:Architecture|Systems)|User\s+Guides?|Virtualization\s+Guide|Kernel\s+.*Documentation)\b/i;

const REQUIREMENT_PRIORITY: Record<RequirementLevel, number> = {
  mandatory: 5,
  conditional: 4,
  recommended: 3,
  optional: 2,
  prohibited: 2,
  informative: 1,
};

function isBookLikeSpec(specName: string): boolean {
  return REFERENCE_BOOK_RE.test(specName.trim());
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function resolveSpecBadgeColor(shortTag: string, fullSpecName: string): string {
  const lower = `${shortTag} ${fullSpecName}`.toLowerCase();
  if (isBookLikeSpec(fullSpecName)) return '#D97706';
  if (/\bocp\b/.test(lower)) return '#059669';
  if (/\bnvme-mi\b|\bmctp\b|\bspdm\b|\btcg\b|\bopal\b|\bdice\b/.test(lower)) return '#7C3AED';
  if (/\bnvm\s+cmd\b|\bcommand\s+set\b/.test(lower)) return '#4F46E5';
  if (/\bnvme\s+pcie\b|\bpcie\s+transport\b/.test(lower)) return '#0891B2';
  if (/\bnvme\b|\bnvm\s+express\b/.test(lower)) return '#2563EB';
  if (/\bpcie\b|\bpci\s+express\b/.test(lower)) return '#0284C7';
  if (/\bonfi\b|\bjedec\b|\bjesd\b|\btoggle\b/.test(lower)) return '#0D9488';
  return FALLBACK_SPEC_PALETTE[stableHash(shortTag.toLowerCase()) % FALLBACK_SPEC_PALETTE.length];
}

function extractVersionToken(input: string): string | null {
  const match = input.match(/\b(?:v|rev\.?\s*|revision\s*|version\s*|ver\.?\s*)?(\d+\.\d+(?:\.\d+)?)\b/i);
  return match ? match[1] : null;
}

function fitTagLength(tag: string, maxLen: number): string {
  const clean = tag.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;

  const tokens = clean.split(' ').filter(Boolean);
  if (tokens.length <= 1) {
    return clean.slice(0, maxLen).trim();
  }

  const last = tokens[tokens.length - 1];
  const hasVersionTail = /^v?\d+(?:\.\d+)*[a-z]?$/i.test(last);

  if (hasVersionTail) {
    const suffix = ` ${last}`;
    const budget = maxLen - suffix.length;
    if (budget >= 3) {
      let body = '';
      for (let i = 0; i < tokens.length - 1; i += 1) {
        const next = body ? `${body} ${tokens[i]}` : tokens[i];
        if (next.length <= budget) {
          body = next;
        } else if (!body) {
          body = tokens[i].slice(0, budget);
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
    const next = acc ? `${acc} ${tok}` : tok;
    if (next.length <= maxLen) {
      acc = next;
    } else if (!acc) {
      return tok.slice(0, maxLen).trim();
    } else {
      break;
    }
  }
  return acc.trim();
}

/**
 * Derives a crisp, compact Source-of-Truth badge tag from any specification
 * or reference textbook name via generic pattern rules.
 */
export function shortenSpecName(specName: string): string {
  const raw = specName.trim();
  if (!raw) return 'Spec';

  // If a compound name is passed directly, shorten the first spec segment cleanly
  const primary = COMPOUND_SPEC_SPLIT_RE.test(raw)
    ? raw.split(COMPOUND_SPEC_SPLIT_RE)[0].trim()
    : raw;

  // Drop slash-separated alternate version suffixes (e.g. "v2.8 / v2.7" -> "v2.8")
  const normalized = primary.replace(/\s*\/\s*v?\d+(?:\.\d+)*/gi, '').trim();
  const ver = extractVersionToken(normalized);

  // Generic family pattern rules (domain-agnostic standard abbreviations)
  if (/\b(?:OCP\s+Datacenter\s+NVMe\s+SSD|OCP\s+DSSD)\b/i.test(normalized)) {
    return ver ? `OCP v${ver}` : 'OCP DSSD';
  }
  if (/\b(?:NVM\s+Express|NVMe)\s+Management\s+Interface\b|\bNVMe-MI\b/i.test(normalized)) {
    return ver ? `NVMe-MI ${ver}` : 'NVMe-MI';
  }
  if (/\b(?:NVM\s+Express|NVMe)\s+(?:over\s+)?PCIe\s+Transport\b/i.test(normalized)) {
    return ver ? `NVMe PCIe ${ver}` : 'NVMe PCIe';
  }
  if (/\b(?:NVM\s+Express|NVMe)\s+NVM\s+Command\s+Set\b|\bNVM\s+Command\s+Set\b/i.test(normalized)) {
    return ver ? `NVM Cmd ${ver}` : 'NVM Cmd';
  }
  if (/\b(?:NVM\s+Express|NVMe)\s+Base\b/i.test(normalized)) {
    return ver ? `NVMe ${ver}` : 'NVMe Base';
  }
  if (/\bPCI\s+Express\b|\bPCIe\b/i.test(normalized)) {
    if (/\bTechnology\b|\bMindShare\b/i.test(normalized)) {
      return 'PCIe Tech';
    }
    return ver ? `PCIe ${ver}` : 'PCIe Base';
  }
  if (/\bInside\s+(?:Solid\s+State\s+Drives?|SSDs?)\b/i.test(normalized)) {
    return 'Inside SSDs';
  }
  if (/\bSystems\s+Performance\b/i.test(normalized)) {
    return 'Systems Perf';
  }
  if (/\bThree\s+Easy\s+Pieces\b|\bOSTEP\b/i.test(normalized)) {
    return 'OSTEP';
  }
  if (/\bComputer\s+Architecture\b/i.test(normalized)) {
    return 'Comp Arch';
  }
  if (/\bComputer\s+Systems\b.*\bProgrammer/i.test(normalized)) {
    return 'CS:APP';
  }
  if (/\bTCG\b.*\bOpal\b/i.test(normalized)) {
    return ver ? `TCG Opal ${ver}` : 'TCG Opal';
  }
  if (/\bTCG\b.*\bCore\b/i.test(normalized)) {
    return ver ? `TCG Core ${ver}` : 'TCG Core';
  }
  if (/\bONFI\b/i.test(normalized)) {
    return ver ? `ONFI ${ver}` : 'ONFI';
  }
  if (/\bJESD\d+[A-Z0-9-]*\b/i.test(normalized)) {
    const jedec = normalized.match(/\b(JESD\d+[A-Z0-9-]*)\b/i);
    if (jedec) return jedec[1].toUpperCase();
  }
  if (/\bSPDM\b/i.test(normalized)) {
    return ver ? `SPDM ${ver}` : 'SPDM';
  }
  if (/\bLinux\s+Kernel\s+Virtualization\b/i.test(normalized)) {
    return 'Linux Virt';
  }
  if (/\bNVIDIA\b.*\bMIG\b/i.test(normalized)) {
    return 'NVIDIA MIG';
  }
  if (/\bAMD\b.*\bMxGPU\b/i.test(normalized)) {
    return 'AMD MxGPU';
  }
  if (/\bVIRTIO\b/i.test(normalized)) {
    return ver ? `VIRTIO ${ver}` : 'VIRTIO';
  }

  // Generic parenthetical acronym rule for long reference titles without version numbers
  const parenAcronym = normalized.match(/\(([A-Z][A-Z0-9-]{2,7})\)/);
  if (parenAcronym && !ver && normalized.split(/\s+/).length >= 4) {
    return fitTagLength(parenAcronym[1], 16);
  }

  // Safe generic fallback shortening for any unknown specification or document
  let fallback = normalized
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\bNVM\s+Express\b/gi, 'NVMe')
    .replace(/\bPCI\s+Express\b/gi, 'PCIe')
    .replace(/\bSolid\s+State\s+Drives?\b/gi, 'SSDs')
    .replace(/\bDatacenter\b/gi, 'DC')
    .replace(/\bManagement\s+Interface\b/gi, 'MI')
    .replace(/\bCommand\s+Set\b/gi, 'Cmd')
    .replace(
      /\b(?:Specification|Spec\.?|Standard|Revision|Rev\.?|Version|Ver\.?|Edition|Ed\.?|Second|Third|Fourth|Fifth|\d+(?:st|nd|rd|th)|Documentation|Guide|Guides)\b/gi,
      ' ',
    )
    .replace(/[,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!fallback) {
    fallback = primary;
  }

  return fitTagLength(fallback, 16);
}

function parseCitationFallback(citation: string): SpecAuthorityBadge | null {
  const firstClause = citation.split(';')[0]?.trim();
  if (!firstClause) return null;

  const secMatch = firstClause.match(
    /\b(?:Section|Sec\.?|Chapter|Ch\.?|Appendix|App\.?)\s+[\w.-]+/i,
  );
  const sectionRef = secMatch ? secMatch[0].trim() : null;

  // Extract document prefix before section/chapter/page reference
  let docPart = firstClause
    .replace(/,?\s*\b(?:Sections?|Sec\.?|Chapters?|Ch\.?|Appendix|App\.?|Figures?|Fig\.?|pp?\.?)\b.*$/i, '')
    .trim();

  if (!docPart) {
    docPart = firstClause;
  }

  // Map common shorthand corpus slugs found in citations into readable spec names
  let specName = docPart;
  if (/^nvme-base-2\.4$/i.test(docPart)) specName = 'NVM Express Base Specification, Rev 2.4';
  else if (/^nvme-pcie-transport$/i.test(docPart)) specName = 'NVMe PCIe Transport 1.4';
  else if (/^ocp-dssd-2\.8$/i.test(docPart)) specName = 'OCP Datacenter NVMe SSD v2.8';
  else if (/^ocp-dssd-2\.7$/i.test(docPart)) specName = 'OCP Datacenter NVMe SSD v2.7';
  else if (/^pcie-base-6\.0$/i.test(docPart)) specName = 'PCI Express Base Specification, Revision 6.0';
  else if (/^book-ostep$/i.test(docPart)) specName = 'Operating Systems: Three Easy Pieces (OSTEP)';
  else if (/^book-systems-perf-2e$/i.test(docPart)) specName = 'Systems Performance, Second Edition';
  else if (/^book-pcie-tech$/i.test(docPart)) specName = 'PCI Express Technology (MindShare)';
  else if (/^book-csapp-3e$/i.test(docPart)) specName = "Computer Systems: A Programmer's Perspective, 3rd Ed.";

  const shortTag = shortenSpecName(specName);
  return {
    specName,
    shortTag,
    sectionRef,
    requirementLevel: null,
    color: resolveSpecBadgeColor(shortTag, specName),
    sourceCitation: citation,
  };
}

function overlayToBadges(overlay: SpecOverlay): SpecAuthorityBadge[] {
  const parts = COMPOUND_SPEC_SPLIT_RE.test(overlay.specName)
    ? overlay.specName
        .split(COMPOUND_SPEC_SPLIT_RE)
        .map((p) => p.trim())
        .filter(Boolean)
    : [overlay.specName.trim()];

  return parts.filter(Boolean).map((part) => {
    const shortTag = shortenSpecName(part);
    return {
      specName: part,
      shortTag,
      sectionRef: overlay.sectionRef.trim() || null,
      requirementLevel: overlay.requirementLevel,
      color: resolveSpecBadgeColor(shortTag, part),
      sourceCitation: overlay.sourceCitation,
    };
  });
}

/**
 * Returns deduplicated, authority-ordered Source-of-Truth spec badges for an entity.
 * Mandatory overlays are prioritized ahead of non-mandatory overlays, with
 * deterministic fallback parsing of `entity.sourceCitation` when `specOverlays` is empty.
 */
export function getEntitySpecBadges(
  entity: Entity,
  maxCount?: number,
): SpecAuthorityBadge[] {
  const overlays = entity.specOverlays ?? [];
  const orderedOverlays = [
    ...overlays.filter((o) => o.requirementLevel === 'mandatory'),
    ...overlays.filter((o) => o.requirementLevel !== 'mandatory'),
  ];

  const badges: SpecAuthorityBadge[] = [];
  const seenKeys = new Set<string>();

  for (const overlay of orderedOverlays) {
    for (const badge of overlayToBadges(overlay)) {
      const key = badge.shortTag.toLowerCase();
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      badges.push(badge);
    }
  }

  if (badges.length === 0 && entity.sourceCitation.trim().length > 0) {
    const parsed = parseCitationFallback(entity.sourceCitation);
    if (parsed) {
      badges.push(parsed);
    }
  }

  if (typeof maxCount === 'number' && maxCount >= 0) {
    return badges.slice(0, maxCount);
  }
  return badges;
}

/**
 * Returns the single primary governing Source-of-Truth spec badge for an entity
 * (preferring `mandatory` overlays first, else first overlay, else parsed `sourceCitation`).
 */
export function getPrimarySpecBadge(entity: Entity): SpecAuthorityBadge | null {
  return getEntitySpecBadges(entity, 1)[0] ?? null;
}

/**
 * Aggregates dominant Source-of-Truth spec badges across a zone root and all of
 * its descendants so every domain header clearly surfaces its governing specs.
 */
export function getZoneSpecBadges(
  entities: Entity[],
  rootId: string,
  maxCount = 3,
): SpecAuthorityBadge[] {
  const entityById = new Map<string, Entity>();
  const childrenByParent = new Map<string | null, Entity[]>();

  for (const entity of entities) {
    entityById.set(entity.id, entity);
    const siblings = childrenByParent.get(entity.parentId) ?? [];
    siblings.push(entity);
    childrenByParent.set(entity.parentId, siblings);
  }

  const root = entityById.get(rootId);
  if (!root) return [];

  // BFS traversal of root + all descendants (cycle-safe)
  const subtree: Entity[] = [];
  const visited = new Set<string>();
  const queue: Entity[] = [root];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    subtree.push(current);
    const children = childrenByParent.get(current.id);
    if (children) {
      for (const child of children) {
        if (!visited.has(child.id)) {
          queue.push(child);
        }
      }
    }
  }

  interface AggregatedEntry {
    badge: SpecAuthorityBadge;
    score: number;
    mandatoryCount: number;
    isFormal: boolean;
    firstSeenOrder: number;
    fromRoot: boolean;
  }

  const stats = new Map<string, AggregatedEntry>();
  let orderCounter = 0;

  for (const entity of subtree) {
    const isRoot = entity.id === rootId;
    const entityBadges = getEntitySpecBadges(entity);
    for (const badge of entityBadges) {
      const key = badge.shortTag.toLowerCase();
      const levelWeight = badge.requirementLevel
        ? REQUIREMENT_PRIORITY[badge.requirementLevel]
        : 1;
      const isMandatory = badge.requirementLevel === 'mandatory';
      const isFormal = !isBookLikeSpec(badge.specName);
      const increment = (isMandatory ? 3 : levelWeight >= 3 ? 2 : 1) + (isRoot ? 2 : 0);

      const existing = stats.get(key);
      if (!existing) {
        stats.set(key, {
          badge,
          score: increment,
          mandatoryCount: isMandatory ? 1 : 0,
          isFormal,
          firstSeenOrder: orderCounter++,
          fromRoot: isRoot,
        });
      } else {
        existing.score += increment;
        if (isMandatory) existing.mandatoryCount += 1;
        if (isRoot && !existing.fromRoot) {
          existing.fromRoot = true;
          existing.badge = badge;
        } else if (
          !existing.fromRoot &&
          isMandatory &&
          existing.badge.requirementLevel !== 'mandatory'
        ) {
          existing.badge = badge;
        }
      }
    }
  }

  const ranked = [...stats.values()].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.mandatoryCount !== a.mandatoryCount) return b.mandatoryCount - a.mandatoryCount;
    if (a.isFormal !== b.isFormal) return a.isFormal ? -1 : 1;
    return a.firstSeenOrder - b.firstSeenOrder;
  });

  const limit = Math.max(0, maxCount);
  return ranked.slice(0, limit).map((entry) => entry.badge);
}

/**
 * Returns up to `maxCount` (default 2) headline performance/engineering metrics
 * for schematic cards, prioritizing `highlight: true` entries first.
 */
export function getHeadlineMetrics(
  entity: Entity,
  maxCount = 2,
): EntityMetricItem[] {
  const metrics = entity.metrics;
  if (!metrics || metrics.length === 0 || maxCount <= 0) {
    return [];
  }

  const highlighted = metrics.filter((m) => m.highlight === true);
  const rest = metrics.filter((m) => m.highlight !== true);
  return [...highlighted, ...rest].slice(0, maxCount);
}

function truncateCompact(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Formats an `EntityMetricItem` into a compact `<= 18` character schematic chip label.
 */
export function formatCompactMetricChip(metric: EntityMetricItem): string {
  const MAX_LEN = 18;

  if (metric.shortLabel && metric.shortLabel.trim().length > 0) {
    return truncateCompact(metric.shortLabel, MAX_LEN);
  }

  const label = metric.label.trim();
  const value = metric.value.trim();

  const colonPair = `${label}: ${value}`;
  if (colonPair.length <= MAX_LEN) return colonPair;

  const spacePair = `${label} ${value}`;
  if (spacePair.length <= MAX_LEN) return spacePair;

  // Strip parenthetical qualifiers or "vs ..." comparison tails to fit compactly
  const strippedValue = value
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+vs\.?\s+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  const compactPair = `${label} ${strippedValue}`.trim();
  if (compactPair.length <= MAX_LEN) return compactPair;

  if (strippedValue.length > 0 && strippedValue.length <= MAX_LEN) {
    return strippedValue;
  }

  if (value.length <= MAX_LEN) {
    return value;
  }

  return truncateCompact(compactPair || value, MAX_LEN);
}
