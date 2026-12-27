import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Cable,
  Cpu,
  Gauge,
  GitBranch,
  Search,
  Table2,
  X,
} from 'lucide-react';
import {
  BusLink,
  Entity,
  EntityMetricCategory,
  EntityMetricItem,
  EntitySpecItem,
  Flow,
  PlaneId,
  RequirementLevel,
  SpecFieldOrRegister,
  SpecOverlay,
} from '../../schema/atlas';
import {
  buildAtlasGraphIndex,
  getEntityLocation,
  type AtlasGraphIndex,
  type EntityLocationInfo,
  type EntityPlaneBadge,
} from '../../lib/flowPath';
import {
  formatCompactMetricChip,
  METRIC_CATEGORY_COLORS,
  METRIC_CATEGORY_LABELS,
  shortenSpecName,
} from '../../lib/specBadges';
import {
  buildEntityHierarchy,
  getInterconnectMediumMeta,
  type EntityHierarchyIndex,
} from './interconnectMeta';
import { PLANE_META, planeColor, planeTint } from './planeMeta';

export interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  entities: Entity[];
  buses: BusLink[];
  flows: Flow[];
  onSelectEntity: (entityId: string, zoomEntityId: string | null) => void;
  onSelectFlow: (flowId: string) => void;
  onSelectBus?: (busId: string, zoomEntityId: string | null) => void;
}

export type SearchCategoryFilter = 'all' | 'entity' | 'kpi' | 'spec' | 'flow' | 'bus';

export interface SearchMatchReason {
  kind: 'kpi' | 'reg' | 'spec';
  text: string;
  color?: string;
}

export type SearchResultItem =
  | {
      kind: 'entity';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      locationBreadcrumb: string;
      planeBadge: EntityPlaneBadge;
      planeLabel: string;
      anchorHint?: string;
      zoneColor: string;
      specPills: EntitySpecItem[];
      matchReasons: SearchMatchReason[];
      citation: string;
      entityId: string;
      zoomEntityId: string | null;
      score: number;
    }
  | {
      kind: 'kpi';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      locationBreadcrumb: string;
      matchBadge: string;
      metricValue: string;
      metricCategory?: EntityMetricCategory;
      categoryColor: string;
      citation: string;
      entityId: string;
      zoomEntityId: string | null;
      score: number;
    }
  | {
      kind: 'spec';
      entryKind: 'register' | 'overlay';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      locationBreadcrumb?: string;
      matchReasons: SearchMatchReason[];
      requirementLevel?: RequirementLevel;
      citation: string;
      offset?: string;
      value?: string;
      entityId: string;
      busId?: string;
      zoomEntityId: string | null;
      score: number;
    }
  | {
      kind: 'bus';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      fromLocation?: string;
      toLocation?: string;
      plane: PlaneId;
      mediumLabel?: string;
      mediumBadgeClass?: string;
      bandwidth?: string;
      lanesOrWidth?: string;
      citation: string;
      busId: string;
      fallbackEntityId: string;
      fallbackZoomEntityId: string | null;
      zoomEntityId: string | null;
      score: number;
    }
  | {
      kind: 'flow';
      id: string;
      title: string;
      subtitle: string;
      badge: string;
      matchReasons: SearchMatchReason[];
      citation: string;
      flowId: string;
      score: number;
    };

function normalizeQueryString(q: string): string {
  return q
    .trim()
    .toLowerCase()
    .replace(/§+/g, ' ')
    .replace(/\s+/g, ' ');
}

function tokenizeQuery(q: string): string[] {
  return normalizeQueryString(q)
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function hasWordBoundaryMatch(haystackLower: string, needleLower: string): boolean {
  if (!needleLower) return false;
  let idx = haystackLower.indexOf(needleLower);
  while (idx !== -1) {
    const before = idx === 0 ? '' : haystackLower[idx - 1];
    const after =
      idx + needleLower.length >= haystackLower.length
        ? ''
        : haystackLower[idx + needleLower.length];
    const beforeOk = !before || !/[a-z0-9]/.test(before);
    const afterOk = !after || !/[a-z0-9]/.test(after);
    if (beforeOk && afterOk) return true;
    idx = haystackLower.indexOf(needleLower, idx + 1);
  }
  return false;
}

function scoreField(
  haystack: string | undefined | null,
  q: string,
  tokens: string[],
  weight: number,
): number {
  if (!haystack || !q) return 0;
  const h = haystack.toLowerCase();
  if (h === q) return weight * 5;
  if (hasWordBoundaryMatch(h, q)) {
    return weight * (h.startsWith(q) ? 3.8 : 3.2);
  }
  if (h.startsWith(q)) return weight * 2.2;
  if (h.includes(q)) return weight * 1.25;
  if (tokens.length > 1) {
    let hitScore = 0;
    for (const tok of tokens) {
      if (hasWordBoundaryMatch(h, tok)) {
        hitScore += 1.2;
      } else if (h.includes(tok)) {
        hitScore += 0.75;
      }
    }
    if (hitScore > 0) {
      return weight * (hitScore / tokens.length);
    }
  }
  return 0;
}

function matchesAllQueryTokens(
  parts: Array<string | undefined | null>,
  tokens: string[],
): boolean {
  if (tokens.length === 0) return true;
  const combined = parts.filter(Boolean).join(' ').toLowerCase();
  for (const tok of tokens) {
    if (!combined.includes(tok)) return false;
  }
  return true;
}

function truncateCompact(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatKpiMatchBadge(metric: EntityMetricItem): string {
  const short = metric.shortLabel?.trim();
  if (short) {
    const val = metric.value.trim();
    const shortHasDigit = /\d/.test(short);
    if (!shortHasDigit && val && `${short} ${val}`.length <= 28) {
      return `KPI: ${short} ${val}`;
    }
    return `KPI: ${truncateCompact(short, 28)}`;
  }
  const label = metric.label.trim();
  const val = metric.value.trim();
  if (`${label} ${val}`.length <= 28) {
    return `KPI: ${label} ${val}`;
  }
  return `KPI: ${formatCompactMetricChip(metric)}`;
}

function formatParamMatchBadge(spec: EntitySpecItem): string {
  const combined = `${spec.label.trim()} ${spec.value.trim()}`.trim();
  return `Param: ${truncateCompact(combined, 28)}`;
}

function formatRegMatchBadge(field: SpecFieldOrRegister): string {
  const name = truncateCompact(field.name.trim(), 20);
  const offset = field.offset?.trim();
  if (offset) {
    const compactOffset = truncateCompact(offset, 18);
    return `Reg: ${name} ${compactOffset}`;
  }
  const val = field.value?.trim();
  if (val && val.length <= 14) {
    return `Reg: ${name} ${val}`;
  }
  return `Reg: ${name}`;
}

function formatSpecMatchBadge(overlay: SpecOverlay): string {
  const shortSpec = shortenSpecName(overlay.specName);
  const rawSec = overlay.sectionRef.trim();
  if (!rawSec) return `Spec: ${shortSpec}`;
  const secNumMatch = rawSec.match(
    /(?:Sec\.?|Section|§)\s*([0-9]+(?:\.[0-9A-Za-z]+)*)/i,
  );
  if (secNumMatch) {
    return `Spec: ${shortSpec} §${secNumMatch[1]}`;
  }
  return `Spec: ${shortSpec} · ${truncateCompact(rawSec, 18)}`;
}

const FILTER_OPTIONS: Array<{ id: SearchCategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'entity', label: 'Blocks' },
  { id: 'kpi', label: 'KPIs & Params' },
  { id: 'spec', label: 'Registers & Specs' },
  { id: 'flow', label: 'Flows' },
  { id: 'bus', label: 'Buses' },
];

const PLANE_BADGE_CLASS: Record<EntityPlaneBadge, string> = {
  HW: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  MEM: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  FABRIC: 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  SW: 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  VIRT: 'border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  PROTO: 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  LOGICAL: 'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  SPEC: 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300',
};

const MATCH_REASON_STYLE: Record<SearchMatchReason['kind'], string> = {
  kpi: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200',
  reg: 'border-blue-500/35 bg-blue-500/10 text-blue-800 dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-200',
  spec: 'border-amber-500/35 bg-amber-500/10 text-amber-900 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200',
};

function formatEntityLocationMeta(loc: EntityLocationInfo | null): {
  locationBreadcrumb: string;
  planeBadge: EntityPlaneBadge;
  planeLabel: string;
  anchorHint?: string;
} {
  if (!loc) {
    return {
      locationBreadcrumb: 'System Root',
      planeBadge: 'HW',
      planeLabel: 'Physical HW',
    };
  }
  const locationBreadcrumb = loc.parentBreadcrumb || 'Top-Level Domain';
  const anchor = loc.effectivePhysicalAnchors[0];
  return {
    locationBreadcrumb,
    planeBadge: loc.planeBadge,
    planeLabel: loc.planeLabel,
    anchorHint: anchor ? anchor.entity.shortLabel || anchor.entity.name : undefined,
  };
}

export interface ComputeGlobalSearchInput {
  query: string;
  entities: Entity[];
  buses: BusLink[];
  flows: Flow[];
  hierarchy?: EntityHierarchyIndex;
  graphIndex?: AtlasGraphIndex;
}

export function computeGlobalSearchResults({
  query,
  entities,
  buses,
  flows,
  hierarchy: hierarchyArg,
  graphIndex: graphIndexArg,
}: ComputeGlobalSearchInput): SearchResultItem[] {
  const hierarchy = hierarchyArg ?? buildEntityHierarchy(entities);
  const graphIndex = graphIndexArg ?? buildAtlasGraphIndex({ entities, buses });
  const q = normalizeQueryString(query);
  const tokens = tokenizeQuery(query);
  const items: SearchResultItem[] = [];
  const byId = hierarchy.entityById;

  if (!q) {
    // Starter overview across blocks, highlighted KPIs, registers/specs, buses, and flows
    for (const entity of entities.slice(0, 6)) {
      const childCount = (hierarchy.childrenByParent.get(entity.id) ?? []).length;
      const loc = getEntityLocation(graphIndex, entity.id);
      const locMeta = formatEntityLocationMeta(loc);
      items.push({
        kind: 'entity',
        id: `entity:${entity.id}`,
        title: entity.name,
        subtitle: `${entity.category}${
          childCount === 0 ? ' • leaf' : ` • ${childCount} sub-blocks`
        } — ${entity.summary}`,
        badge: entity.shortLabel,
        ...locMeta,
        zoneColor: entity.zoneColor,
        specPills: entity.specs?.slice(0, 2) ?? [],
        matchReasons: [],
        citation: entity.sourceCitation,
        entityId: entity.id,
        zoomEntityId: entity.parentId,
        score: 1,
      });
    }

    // Starter KPI highlights across diverse entities
    let starterKpis = 0;
    for (const entity of entities) {
      if (starterKpis >= 6) break;
      const topMetric =
        entity.metrics?.find((m) => m.highlight === true) ?? entity.metrics?.[0];
      if (!topMetric) continue;
      const loc = getEntityLocation(graphIndex, entity.id);
      items.push({
        kind: 'kpi',
        id: `kpi:${entity.id}:${topMetric.label}`,
        title: topMetric.label,
        subtitle: `${entity.name}${
          topMetric.benchmarkNote ? ` — ${topMetric.benchmarkNote}` : ''
        }`,
        badge: METRIC_CATEGORY_LABELS[topMetric.category] ?? topMetric.category,
        locationBreadcrumb: loc?.breadcrumb ?? entity.shortLabel,
        matchBadge: formatKpiMatchBadge(topMetric),
        metricValue: topMetric.value,
        metricCategory: topMetric.category,
        categoryColor: METRIC_CATEGORY_COLORS[topMetric.category] ?? '#0284C7',
        citation: topMetric.sourceCitation,
        entityId: entity.id,
        zoomEntityId: entity.parentId,
        score: 1,
      });
      starterKpis += 1;
    }

    // Starter Registers & Specs across diverse entities
    let starterSpecs = 0;
    for (const entity of entities) {
      if (starterSpecs >= 6) break;
      const overlay =
        entity.specOverlays.find(
          (ov) => ov.requirementLevel === 'mandatory' && ov.fieldsOrRegisters.length > 0,
        ) ?? entity.specOverlays.find((ov) => ov.fieldsOrRegisters.length > 0);
      if (!overlay) continue;
      const field = overlay.fieldsOrRegisters[0];
      if (!field) continue;
      const loc = getEntityLocation(graphIndex, entity.id);
      items.push({
        kind: 'spec',
        entryKind: 'register',
        id: `field:${entity.id}:${overlay.specName}:${field.name}:${field.offset ?? ''}`,
        title: field.name,
        subtitle: `${entity.name} • ${overlay.specName} ${overlay.sectionRef}`,
        badge: field.bits ? `bits ${field.bits}` : shortenSpecName(overlay.specName),
        locationBreadcrumb: loc?.breadcrumb ?? entity.shortLabel,
        matchReasons: [
          { kind: 'reg', text: formatRegMatchBadge(field) },
          { kind: 'spec', text: formatSpecMatchBadge(overlay) },
        ],
        requirementLevel: overlay.requirementLevel,
        citation: overlay.sourceCitation,
        offset: field.offset,
        value: field.value,
        entityId: entity.id,
        zoomEntityId: entity.parentId,
        score: 1,
      });
      starterSpecs += 1;
    }

    // Deduplicate starter interconnects by interconnectType/label
    const seenBusTypes = new Set<string>();
    const prioritizedBuses = [...buses].sort(
      (a, b) => Number(Boolean(b.interconnectType)) - Number(Boolean(a.interconnectType)),
    );
    for (const bus of prioritizedBuses) {
      if (seenBusTypes.size >= 6) break;
      const typeKey = (bus.interconnectType ?? bus.label).trim().toLowerCase();
      if (seenBusTypes.has(typeKey)) continue;
      seenBusTypes.add(typeKey);

      const fromEntity = byId.get(bus.fromEntityId);
      const toEntity = byId.get(bus.toEntityId);
      const fromLoc = getEntityLocation(graphIndex, bus.fromEntityId);
      const toLoc = getEntityLocation(graphIndex, bus.toEntityId);
      const mediumMeta = getInterconnectMediumMeta(bus.medium);
      const commonZoom = hierarchy.findCommonZoomContainer(bus.fromEntityId, bus.toEntityId);

      items.push({
        kind: 'bus',
        id: `bus:${bus.id}`,
        title: bus.interconnectType ?? bus.label,
        subtitle: `${fromEntity?.shortLabel ?? bus.fromEntityId} → ${
          toEntity?.shortLabel ?? bus.toEntityId
        }${bus.interconnectType && bus.interconnectType !== bus.label ? ` • ${bus.label}` : ''}`,
        badge: PLANE_META[bus.plane].short,
        fromLocation: fromLoc?.breadcrumb,
        toLocation: toLoc?.breadcrumb,
        plane: bus.plane,
        mediumLabel: mediumMeta?.short,
        mediumBadgeClass: mediumMeta?.badgeClass,
        bandwidth: bus.bandwidth,
        lanesOrWidth: bus.lanesOrWidth,
        citation: bus.sourceCitation,
        busId: bus.id,
        fallbackEntityId: bus.fromEntityId,
        fallbackZoomEntityId: fromEntity?.parentId ?? null,
        zoomEntityId: commonZoom,
        score: 1,
      });
    }

    for (const flow of flows.slice(0, 5)) {
      items.push({
        kind: 'flow',
        id: `flow:${flow.id}`,
        title: flow.title,
        subtitle: `${flow.domain} — ${flow.steps.length} steps`,
        badge: flow.domain,
        matchReasons: [],
        citation: flow.sourceCitation,
        flowId: flow.id,
        score: 1,
      });
    }
    return items;
  }

  // 1. Entities, Entity.metrics[], Entity.specs[], & SpecOverlays (fields/registers + sections)
  for (const entity of entities) {
    const childCount = (hierarchy.childrenByParent.get(entity.id) ?? []).length;
    const loc = getEntityLocation(graphIndex, entity.id);
    const locMeta = formatEntityLocationMeta(loc);
    const entityMetricList = entity.metrics ?? [];
    const entitySpecList = entity.specs ?? [];

    const entityMatchReasons: Array<{ reason: SearchMatchReason; score: number }> = [];
    const emittedKpiKeys = new Set<string>();

    // 1a. Index entity.metrics[] directly as KPIs & also accumulate entity match reasons
    let bestEntityMetricScore = 0;
    for (let mIdx = 0; mIdx < entityMetricList.length; mIdx += 1) {
      const metric = entityMetricList[mIdx];
      const mParts = [
        metric.label,
        metric.shortLabel,
        metric.value,
        metric.category,
        METRIC_CATEGORY_LABELS[metric.category],
        metric.benchmarkNote,
        metric.sourceCitation,
        entity.name,
        entity.shortLabel,
      ];
      if (!matchesAllQueryTokens(mParts, tokens)) continue;

      const mScore =
        scoreField(metric.shortLabel, q, tokens, 14) +
        scoreField(metric.label, q, tokens, 13) +
        scoreField(metric.value, q, tokens, 11) +
        scoreField(metric.benchmarkNote, q, tokens, 6) +
        scoreField(metric.sourceCitation, q, tokens, 6) +
        scoreField(metric.category, q, tokens, 4) +
        scoreField(entity.shortLabel, q, tokens, 2) +
        (metric.highlight ? 1.5 : 0);

      if (mScore > 0) {
        bestEntityMetricScore = Math.max(bestEntityMetricScore, mScore);
        const badgeText = formatKpiMatchBadge(metric);
        entityMatchReasons.push({
          reason: {
            kind: 'kpi',
            text: badgeText,
            color: METRIC_CATEGORY_COLORS[metric.category],
          },
          score: mScore,
        });
        emittedKpiKeys.add(metric.label.trim().toLowerCase());
        items.push({
          kind: 'kpi',
          id: `kpi:${entity.id}:${mIdx}:${metric.label}`,
          title: metric.label,
          subtitle: `${entity.name}${
            metric.benchmarkNote ? ` — ${metric.benchmarkNote}` : ''
          }`,
          badge: METRIC_CATEGORY_LABELS[metric.category] ?? metric.category,
          locationBreadcrumb: loc?.breadcrumb ?? entity.shortLabel,
          matchBadge: badgeText,
          metricValue: metric.value,
          metricCategory: metric.category,
          categoryColor: METRIC_CATEGORY_COLORS[metric.category] ?? '#0284C7',
          citation: metric.sourceCitation,
          entityId: entity.id,
          zoomEntityId: entity.parentId,
          score: mScore + 3,
        });
      }
    }

    // 1b. Index entity.specs[] parameters as KPIs & Params (deduped against metrics[])
    let bestEntitySpecParamScore = 0;
    const matchedSpecs: EntitySpecItem[] = [];
    const otherSpecs: EntitySpecItem[] = [];
    for (let sIdx = 0; sIdx < entitySpecList.length; sIdx += 1) {
      const spec = entitySpecList[sIdx];
      const sParts = [spec.label, spec.value, entity.name, entity.shortLabel];
      const sScore = matchesAllQueryTokens(sParts, tokens)
        ? scoreField(spec.value, q, tokens, 11) +
          scoreField(spec.label, q, tokens, 9) +
          scoreField(`${spec.label}: ${spec.value}`, q, tokens, 10)
        : 0;
      if (sScore > 0) {
        bestEntitySpecParamScore = Math.max(bestEntitySpecParamScore, sScore);
        matchedSpecs.push(spec);
        const paramKey = spec.label.trim().toLowerCase();
        if (!emittedKpiKeys.has(paramKey)) {
          const badgeText = formatParamMatchBadge(spec);
          entityMatchReasons.push({
            reason: { kind: 'kpi', text: badgeText },
            score: sScore * 0.85,
          });
          items.push({
            kind: 'kpi',
            id: `param:${entity.id}:${sIdx}:${spec.label}`,
            title: spec.label,
            subtitle: `${entity.name} — ${spec.value}`,
            badge: 'Param',
            locationBreadcrumb: loc?.breadcrumb ?? entity.shortLabel,
            matchBadge: badgeText,
            metricValue: spec.value,
            categoryColor: '#0284C7',
            citation: entity.sourceCitation,
            entityId: entity.id,
            zoomEntityId: entity.parentId,
            score: sScore,
          });
        }
      } else {
        otherSpecs.push(spec);
      }
    }

    // 1c. Index entity.specOverlays[] (fieldsOrRegisters[] AND overlay sectionRef/notes/specName)
    let bestEntityOverlayScore = 0;
    for (let oIdx = 0; oIdx < entity.specOverlays.length; oIdx += 1) {
      const overlay = entity.specOverlays[oIdx];
      const specBadgeText = formatSpecMatchBadge(overlay);
      const shortSpec = shortenSpecName(overlay.specName);
      let overlayMatchedViaField = false;

      for (let fIdx = 0; fIdx < overlay.fieldsOrRegisters.length; fIdx += 1) {
        const field = overlay.fieldsOrRegisters[fIdx];
        const fieldParts = [
          field.name,
          field.offset,
          field.bits,
          field.size,
          field.access,
          field.value,
          field.description,
          overlay.specName,
          shortSpec,
          overlay.sectionRef,
          overlay.notes,
          overlay.sourceCitation,
          entity.name,
          entity.shortLabel,
        ];
        if (!matchesAllQueryTokens(fieldParts, tokens)) continue;

        const fieldScore =
          scoreField(field.name, q, tokens, 13) +
          scoreField(field.offset, q, tokens, 12) +
          scoreField(field.value, q, tokens, 8) +
          scoreField(field.bits, q, tokens, 5) +
          scoreField(field.description, q, tokens, 5) +
          scoreField(overlay.sectionRef, q, tokens, 6) +
          scoreField(overlay.specName, q, tokens, 4) +
          scoreField(shortSpec, q, tokens, 5) +
          scoreField(overlay.sourceCitation, q, tokens, 6);

        if (fieldScore > 0) {
          overlayMatchedViaField = true;
          bestEntityOverlayScore = Math.max(bestEntityOverlayScore, fieldScore);
          const regBadge = formatRegMatchBadge(field);
          entityMatchReasons.push({
            reason: { kind: 'reg', text: regBadge },
            score: fieldScore,
          });
          items.push({
            kind: 'spec',
            entryKind: 'register',
            id: `field:${entity.id}:${oIdx}:${fIdx}:${field.name}:${field.offset ?? ''}`,
            title: field.name,
            subtitle: `${entity.name} • ${overlay.specName} ${overlay.sectionRef}${
              field.description ? ` — ${field.description}` : ''
            }`,
            badge: field.bits ? `bits ${field.bits}` : shortSpec,
            locationBreadcrumb: loc?.breadcrumb ?? entity.shortLabel,
            matchReasons: [
              { kind: 'reg', text: regBadge },
              { kind: 'spec', text: specBadgeText },
            ],
            requirementLevel: overlay.requirementLevel,
            citation: overlay.sourceCitation,
            offset: field.offset,
            value: field.value,
            entityId: entity.id,
            zoomEntityId: entity.parentId,
            score: fieldScore + 2,
          });
        }
      }

      // Also index overlay sectionRef, specName, notes & requirementLevel directly
      const overlayParts = [
        overlay.specName,
        shortSpec,
        overlay.sectionRef,
        overlay.requirementLevel,
        overlay.notes,
        overlay.sourceCitation,
        entity.name,
        entity.shortLabel,
      ];
      if (matchesAllQueryTokens(overlayParts, tokens)) {
        const directOverlayScore =
          scoreField(overlay.sectionRef, q, tokens, 12) +
          scoreField(shortSpec, q, tokens, 9) +
          scoreField(overlay.specName, q, tokens, 7) +
          scoreField(overlay.notes, q, tokens, 5) +
          scoreField(overlay.sourceCitation, q, tokens, 7) +
          scoreField(overlay.requirementLevel, q, tokens, 4);

        if (directOverlayScore > 0) {
          bestEntityOverlayScore = Math.max(bestEntityOverlayScore, directOverlayScore);
          entityMatchReasons.push({
            reason: { kind: 'spec', text: specBadgeText },
            score: directOverlayScore,
          });

          // Emit dedicated Spec Requirement entry whenever sectionRef/spec/notes matched directly
          if (!overlayMatchedViaField || directOverlayScore >= 10) {
            items.push({
              kind: 'spec',
              entryKind: 'overlay',
              id: `overlay:${entity.id}:${oIdx}:${overlay.specName}:${overlay.sectionRef}`,
              title: `${shortSpec} · ${overlay.sectionRef}`,
              subtitle: `${entity.name}${overlay.notes ? ` — ${overlay.notes}` : ''}`,
              badge:
                overlay.requirementLevel === 'mandatory'
                  ? 'Mandatory'
                  : overlay.requirementLevel,
              locationBreadcrumb: loc?.breadcrumb ?? entity.shortLabel,
              matchReasons: [{ kind: 'spec', text: specBadgeText }],
              requirementLevel: overlay.requirementLevel,
              citation: overlay.sourceCitation,
              entityId: entity.id,
              zoomEntityId: entity.parentId,
              score:
                directOverlayScore +
                (overlay.requirementLevel === 'mandatory' ? 2 : 0),
            });
          }
        }
      }
    }

    // 1d. Index the Entity Block itself (including metrics & overlays in searchable corpus!)
    const specsText = entitySpecList.map((s) => `${s.label} ${s.value}`).join(' ');
    const metricsText = entityMetricList
      .map(
        (m) =>
          `${m.label} ${m.shortLabel ?? ''} ${m.value} ${m.benchmarkNote ?? ''} ${m.sourceCitation}`,
      )
      .join(' ');
    const overlaysText = entity.specOverlays
      .map(
        (ov) =>
          `${ov.specName} ${shortenSpecName(ov.specName)} ${ov.sectionRef} ${ov.notes} ${ov.sourceCitation} ${ov.fieldsOrRegisters
            .map(
              (f) => `${f.name} ${f.offset ?? ''} ${f.value ?? ''} ${f.description}`,
            )
            .join(' ')}`,
      )
      .join(' ');

    const entityParts = [
      entity.name,
      entity.shortLabel,
      entity.id,
      entity.category,
      entity.visualArchetype,
      loc?.fullBreadcrumb,
      loc?.breadcrumb,
      loc?.planeLabel,
      specsText,
      metricsText,
      overlaysText,
      entity.summary,
      entity.deepDetails,
      entity.sourceCitation,
    ];

    if (matchesAllQueryTokens(entityParts, tokens)) {
      const bestChildScore = Math.max(
        bestEntitySpecParamScore * 0.85,
        bestEntityMetricScore * 0.85,
        bestEntityOverlayScore * 0.8,
      );
      const entityScore =
        scoreField(entity.name, q, tokens, 12) +
        scoreField(entity.shortLabel, q, tokens, 11) +
        scoreField(entity.id, q, tokens, 8) +
        scoreField(entity.category, q, tokens, 6) +
        scoreField(entity.visualArchetype, q, tokens, 5) +
        scoreField(loc?.breadcrumb, q, tokens, 3) +
        bestChildScore +
        scoreField(entity.summary, q, tokens, 5) +
        scoreField(entity.deepDetails, q, tokens, 2) +
        scoreField(entity.sourceCitation, q, tokens, 6);

      if (entityScore > 0) {
        // Deduplicate & keep top 3 match-reason badges for the entity row
        const seenReasons = new Set<string>();
        const dedupedReasons: SearchMatchReason[] = [];
        for (const entry of entityMatchReasons.sort((a, b) => b.score - a.score)) {
          const rKey = entry.reason.text.toLowerCase();
          if (seenReasons.has(rKey)) continue;
          seenReasons.add(rKey);
          dedupedReasons.push(entry.reason);
          if (dedupedReasons.length >= 3) break;
        }

        items.push({
          kind: 'entity',
          id: `entity:${entity.id}`,
          title: entity.name,
          subtitle: `${entity.category}${
            childCount === 0 ? ' • leaf' : ` • ${childCount} sub-blocks`
          } — ${entity.summary}`,
          badge: entity.shortLabel,
          ...locMeta,
          zoneColor: entity.zoneColor,
          specPills: [...matchedSpecs, ...otherSpecs].slice(0, 2),
          matchReasons: dedupedReasons,
          citation: entity.sourceCitation,
          entityId: entity.id,
          zoomEntityId: entity.parentId,
          score: entityScore,
        });
      }
    }
  }

  // 2. Buses / Interconnects & their specOverlay fields/sections
  for (const bus of buses) {
    const fromEntity = byId.get(bus.fromEntityId);
    const toEntity = byId.get(bus.toEntityId);
    const fromLoc = getEntityLocation(graphIndex, bus.fromEntityId);
    const toLoc = getEntityLocation(graphIndex, bus.toEntityId);
    const mediumMeta = getInterconnectMediumMeta(bus.medium);
    const commonZoom = hierarchy.findCommonZoomContainer(bus.fromEntityId, bus.toEntityId);
    const layersJoined = bus.protocolLayers.join(' ');

    const busParts = [
      bus.interconnectType,
      bus.label,
      bus.bandwidth,
      bus.lanesOrWidth,
      bus.medium,
      mediumMeta?.label,
      mediumMeta?.short,
      layersJoined,
      bus.id,
      bus.summary,
      bus.sourceCitation,
      fromEntity?.name,
      fromEntity?.shortLabel,
      toEntity?.name,
      toEntity?.shortLabel,
    ];

    if (matchesAllQueryTokens(busParts, tokens)) {
      const busScore =
        scoreField(bus.interconnectType, q, tokens, 14) +
        scoreField(bus.label, q, tokens, 10) +
        scoreField(bus.bandwidth, q, tokens, 10) +
        scoreField(bus.lanesOrWidth, q, tokens, 10) +
        scoreField(bus.medium, q, tokens, 7) +
        scoreField(mediumMeta?.label, q, tokens, 7) +
        scoreField(layersJoined, q, tokens, 7) +
        scoreField(bus.id, q, tokens, 6) +
        scoreField(bus.summary, q, tokens, 4) +
        scoreField(bus.sourceCitation, q, tokens, 6) +
        scoreField(fromEntity?.shortLabel, q, tokens, 3) +
        scoreField(toEntity?.shortLabel, q, tokens, 3);

      if (busScore > 0) {
        items.push({
          kind: 'bus',
          id: `bus:${bus.id}`,
          title: bus.interconnectType ?? bus.label,
          subtitle: `${fromEntity?.shortLabel ?? bus.fromEntityId} → ${
            toEntity?.shortLabel ?? bus.toEntityId
          }${
            bus.interconnectType && bus.interconnectType !== bus.label
              ? ` • ${bus.label}`
              : ''
          }`,
          badge: PLANE_META[bus.plane].short,
          fromLocation: fromLoc?.breadcrumb,
          toLocation: toLoc?.breadcrumb,
          plane: bus.plane,
          mediumLabel: mediumMeta?.short,
          mediumBadgeClass: mediumMeta?.badgeClass,
          bandwidth: bus.bandwidth,
          lanesOrWidth: bus.lanesOrWidth,
          citation: bus.sourceCitation,
          busId: bus.id,
          fallbackEntityId: bus.fromEntityId,
          fallbackZoomEntityId: fromEntity?.parentId ?? null,
          zoomEntityId: commonZoom,
          score: busScore,
        });
      }
    }

    for (let oIdx = 0; oIdx < bus.specOverlays.length; oIdx += 1) {
      const overlay = bus.specOverlays[oIdx];
      const shortSpec = shortenSpecName(overlay.specName);
      const specBadgeText = formatSpecMatchBadge(overlay);

      for (let fIdx = 0; fIdx < overlay.fieldsOrRegisters.length; fIdx += 1) {
        const field = overlay.fieldsOrRegisters[fIdx];
        const fParts = [
          field.name,
          field.offset,
          field.bits,
          field.value,
          field.description,
          overlay.specName,
          shortSpec,
          overlay.sectionRef,
          overlay.sourceCitation,
          bus.interconnectType,
          bus.label,
        ];
        if (!matchesAllQueryTokens(fParts, tokens)) continue;

        const fScore =
          scoreField(field.name, q, tokens, 11) +
          scoreField(field.offset, q, tokens, 10) +
          scoreField(field.value, q, tokens, 7) +
          scoreField(field.description, q, tokens, 4) +
          scoreField(overlay.sectionRef, q, tokens, 5) +
          scoreField(shortSpec, q, tokens, 4) +
          scoreField(overlay.specName, q, tokens, 4) +
          scoreField(overlay.sourceCitation, q, tokens, 5);

        if (fScore > 0 && fromEntity) {
          items.push({
            kind: 'spec',
            entryKind: 'register',
            id: `busfield:${bus.id}:${oIdx}:${fIdx}:${field.name}:${field.offset ?? ''}`,
            title: field.name,
            subtitle: `${bus.interconnectType ?? bus.label} • ${overlay.specName} ${overlay.sectionRef}`,
            badge: field.bits ? `bits ${field.bits}` : shortSpec,
            locationBreadcrumb:
              fromLoc && toLoc
                ? `${fromLoc.rootEntity.shortLabel} → ${toLoc.rootEntity.shortLabel}`
                : fromLoc?.breadcrumb,
            matchReasons: [
              { kind: 'reg', text: formatRegMatchBadge(field) },
              { kind: 'spec', text: specBadgeText },
            ],
            requirementLevel: overlay.requirementLevel,
            citation: overlay.sourceCitation,
            offset: field.offset,
            value: field.value,
            entityId: fromEntity.id,
            busId: bus.id,
            zoomEntityId: commonZoom,
            score: fScore,
          });
        }
      }
    }
  }

  // 3. Flows, step explanations & step specOverlays
  for (const flow of flows) {
    const stepTexts = flow.steps.flatMap((s) => [
      s.title,
      s.explanation,
      s.sourceCitation,
      ...s.specOverlays.flatMap((ov) => [
        ov.specName,
        shortenSpecName(ov.specName),
        ov.sectionRef,
        ov.notes,
      ]),
    ]);
    const flowParts = [
      flow.title,
      flow.domain,
      flow.id,
      flow.summary,
      flow.sourceCitation,
      ...flow.triggerPaths,
      ...stepTexts,
    ];

    if (!matchesAllQueryTokens(flowParts, tokens)) continue;

    let flowScore =
      scoreField(flow.title, q, tokens, 11) +
      scoreField(flow.domain, q, tokens, 7) +
      scoreField(flow.id, q, tokens, 7) +
      scoreField(flow.summary, q, tokens, 5) +
      scoreField(flow.sourceCitation, q, tokens, 6);

    const flowSpecReasons: SearchMatchReason[] = [];
    const seenFlowSpecs = new Set<string>();
    for (const step of flow.steps) {
      flowScore +=
        scoreField(step.title, q, tokens, 4) +
        scoreField(step.sourceCitation, q, tokens, 4) +
        scoreField(step.explanation, q, tokens, 1);
      for (const ov of step.specOverlays) {
        const ovScore =
          scoreField(ov.sectionRef, q, tokens, 4) +
          scoreField(ov.specName, q, tokens, 2) +
          scoreField(ov.notes, q, tokens, 2);
        if (ovScore > 0) {
          flowScore += ovScore;
          const badge = formatSpecMatchBadge(ov);
          if (!seenFlowSpecs.has(badge.toLowerCase()) && flowSpecReasons.length < 2) {
            seenFlowSpecs.add(badge.toLowerCase());
            flowSpecReasons.push({ kind: 'spec', text: badge });
          }
        }
      }
    }

    if (flowScore > 0) {
      items.push({
        kind: 'flow',
        id: `flow:${flow.id}`,
        title: flow.title,
        subtitle: `${flow.domain} • ${flow.steps.length} steps — ${flow.summary}`,
        badge: flow.domain,
        matchReasons: flowSpecReasons,
        citation: flow.sourceCitation,
        flowId: flow.id,
        score: flowScore,
      });
    }
  }

  return finalizeSearchResults(items, q, byId);
}

/**
 * Exact name / leading-token boost: a result whose own title IS the query (or starts with it as a
 * whole token, e.g. "SMART-19 Capacitor Health" for "SMART-19") outranks blocks that only mention
 * the query in a parameter or overlay.
 */
function exactTitleBoost(title: string, q: string): number {
  if (!q) return 0;
  const t = title.trim().toLowerCase();
  if (t === q) return 60;
  if (t.startsWith(q) && !/[a-z0-9]/.test(t.charAt(q.length))) return 40;
  if (hasWordBoundaryMatch(t, q)) return 12;
  return 0;
}

function resultOwnerLabel(
  item: SearchResultItem,
  byId: ReadonlyMap<string, Entity>,
): string | null {
  if (item.kind === 'flow') return item.badge || null;
  if (item.kind === 'bus') {
    const from = byId.get(item.fallbackEntityId);
    return from ? from.shortLabel || from.name : null;
  }
  const entity = byId.get(item.entityId);
  if (!entity) return null;
  return entity.shortLabel || entity.name;
}

function resultParentLabel(
  item: SearchResultItem,
  byId: ReadonlyMap<string, Entity>,
): string | null {
  if (item.kind === 'flow' || item.kind === 'bus') return null;
  const entity = byId.get(item.entityId);
  const parent = entity?.parentId ? byId.get(entity.parentId) : undefined;
  return parent ? parent.shortLabel || parent.name : null;
}

/** Sort by score (with exact-title boost) and disambiguate duplicate titles by owner/parent. */
function finalizeSearchResults(
  items: SearchResultItem[],
  q: string,
  byId: ReadonlyMap<string, Entity>,
): SearchResultItem[] {
  const boosted = items.map((item) =>
    q ? { ...item, score: item.score + exactTitleBoost(item.title, q) } : item,
  );
  boosted.sort((a, b) => b.score - a.score);

  const countTitles = (list: SearchResultItem[]) => {
    const counts = new Map<string, number>();
    for (const it of list) {
      const key = it.title.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  };

  let counts = countTitles(boosted);
  let out = boosted.map((item) => {
    if ((counts.get(item.title.trim().toLowerCase()) ?? 0) < 2) return item;
    const owner = resultOwnerLabel(item, byId);
    return owner && !item.title.includes(`· ${owner}`)
      ? { ...item, title: `${item.title} · ${owner}` }
      : item;
  });

  // Same title AND same owner (e.g. two overlays on one block): add the parent block as well
  counts = countTitles(out);
  out = out.map((item) => {
    if ((counts.get(item.title.trim().toLowerCase()) ?? 0) < 2) return item;
    const parent = resultParentLabel(item, byId);
    return parent ? { ...item, title: `${item.title} (${parent})` } : item;
  });
  return out;
}

export function GlobalSearchModal({
  isOpen,
  onClose,
  entities,
  buses,
  flows,
  onSelectEntity,
  onSelectFlow,
  onSelectBus,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<SearchCategoryFilter>('all');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setCategoryFilter('all');
      setActiveIdx(0);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  const hierarchy = useMemo(() => buildEntityHierarchy(entities), [entities]);
  const graphIndex = useMemo(
    () => buildAtlasGraphIndex({ entities, buses }),
    [entities, buses],
  );

  const allMatchingResults = useMemo<SearchResultItem[]>(
    () =>
      computeGlobalSearchResults({
        query,
        entities,
        buses,
        flows,
        hierarchy,
        graphIndex,
      }),
    [query, entities, buses, flows, hierarchy, graphIndex],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<SearchCategoryFilter, number> = {
      all: allMatchingResults.length,
      entity: 0,
      kpi: 0,
      spec: 0,
      flow: 0,
      bus: 0,
    };
    for (const item of allMatchingResults) {
      counts[item.kind] += 1;
    }
    return counts;
  }, [allMatchingResults]);

  const results = useMemo(() => {
    const filtered =
      categoryFilter === 'all'
        ? allMatchingResults
        : allMatchingResults.filter((item) => item.kind === categoryFilter);
    return filtered.slice(0, 45);
  }, [allMatchingResults, categoryFilter]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, categoryFilter]);

  // Keep the keyboard-active row visible inside the scrolling results list
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIdx}"]`);
    row?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIdx, isOpen]);

  const handleSelectItem = (item: SearchResultItem) => {
    if (item.kind === 'entity' || item.kind === 'kpi') {
      onSelectEntity(item.entityId, item.zoomEntityId);
    } else if (item.kind === 'spec') {
      if (item.busId && onSelectBus) {
        onSelectBus(item.busId, item.zoomEntityId);
      } else {
        onSelectEntity(item.entityId, item.zoomEntityId);
      }
    } else if (item.kind === 'flow') {
      onSelectFlow(item.flowId);
    } else if (item.kind === 'bus') {
      if (onSelectBus) {
        onSelectBus(item.busId, item.zoomEntityId);
      } else {
        onSelectEntity(item.fallbackEntityId, item.fallbackZoomEntityId);
      }
    }
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((prev) =>
          results.length > 0 ? (prev - 1 + results.length) % results.length : 0,
        );
      } else if (e.key === 'Enter' && results[activeIdx]) {
        e.preventDefault();
        handleSelectItem(results[activeIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 px-4 pt-14 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global protocol and architecture search"
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-[#0F172A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="global-search-results"
            aria-autocomplete="list"
            aria-activedescendant={
              results[activeIdx] ? `global-search-option-${activeIdx}` : undefined
            }
            placeholder="Search blocks, KPIs (WAF, tPROG, UBER), logs (Log C0h, SMART-19), registers, flows..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="rounded px-1.5 py-0.5 font-mono text-[10px] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Filter Strip */}
        <div
          data-search-filter-bar="true"
          className="flex flex-wrap items-center gap-1.5 border-b border-slate-200/80 bg-slate-50/70 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/50"
        >
          {FILTER_OPTIONS.map((opt) => {
            const count = categoryCounts[opt.id];
            const selected = categoryFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-search-filter={opt.id}
                aria-pressed={selected}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setCategoryFilter(opt.id);
                  inputRef.current?.focus();
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  selected
                    ? 'bg-slate-900 text-white shadow-sm dark:bg-blue-600 dark:text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    selected ? 'text-white/80' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Results */}
        <div
          ref={listRef}
          id="global-search-results"
          role="listbox"
          aria-label="Search results"
          className="max-h-[58vh] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/80"
        >
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching blocks, KPIs, registers, spec sections, flows, or buses found.
            </div>
          ) : (
            results.map((item, idx) => {
              const isActive = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  id={`global-search-option-${idx}`}
                  role="option"
                  aria-selected={isActive}
                  tabIndex={-1}
                  data-idx={idx}
                  data-search-result-kind={item.kind}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => handleSelectItem(item)}
                  className={`flex w-full cursor-pointer items-start justify-between gap-3 px-4 py-3 text-left transition-colors ${
                    isActive
                      ? 'bg-blue-50/90 dark:bg-blue-950/45'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="mt-0.5 rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {item.kind === 'entity' && <Box className="h-3.5 w-3.5" />}
                      {item.kind === 'kpi' && (
                        <Gauge
                          className="h-3.5 w-3.5"
                          style={{ color: item.categoryColor }}
                        />
                      )}
                      {item.kind === 'spec' &&
                        (item.entryKind === 'register' ? (
                          <Table2 className="h-3.5 w-3.5" />
                        ) : (
                          <BookOpen className="h-3.5 w-3.5" />
                        ))}
                      {item.kind === 'flow' && <GitBranch className="h-3.5 w-3.5" />}
                      {item.kind === 'bus' && (
                        <Cable
                          className="h-3.5 w-3.5"
                          style={{ color: planeColor(item.plane) }}
                        />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.kind === 'entity' && (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: item.zoneColor }}
                          />
                        )}
                        {item.kind === 'kpi' && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: item.categoryColor }}
                          />
                        )}
                        <span
                          className={`text-sm font-semibold text-slate-900 dark:text-slate-100 ${
                            item.kind === 'bus' ? 'font-mono text-[13px]' : ''
                          }`}
                        >
                          {item.title}
                        </span>
                        {item.kind === 'entity' && (
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${PLANE_BADGE_CLASS[item.planeBadge]}`}
                          >
                            {item.planeLabel}
                          </span>
                        )}
                        {item.kind === 'kpi' && (
                          <span
                            data-search-match-badge="true"
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${MATCH_REASON_STYLE.kpi}`}
                          >
                            {item.matchBadge}
                          </span>
                        )}
                        {item.kind === 'spec' && item.offset && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-blue-700 dark:bg-slate-800 dark:text-blue-300">
                            {item.offset}
                          </span>
                        )}
                        {item.kind === 'spec' &&
                          item.requirementLevel === 'mandatory' && (
                            <span className="rounded border border-rose-500/35 bg-rose-500/10 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-rose-700 dark:text-rose-300">
                              Mandatory
                            </span>
                          )}
                      </div>

                      {/* Ancestor Location Breadcrumb */}
                      {item.kind === 'entity' && (
                        <div
                          data-search-location="entity"
                          className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-slate-500 dark:text-slate-400"
                        >
                          <span className="truncate">{item.locationBreadcrumb}</span>
                          {item.anchorHint && (
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.2 text-[9.5px] text-slate-600 dark:bg-slate-800/90 dark:text-slate-300">
                              → {item.anchorHint}
                            </span>
                          )}
                        </div>
                      )}

                      {item.kind === 'kpi' && (
                        <div
                          data-search-location="kpi"
                          className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-slate-500 dark:text-slate-400"
                        >
                          <span className="truncate">{item.locationBreadcrumb}</span>
                          <span className="shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.2 font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                            {item.metricValue}
                          </span>
                        </div>
                      )}

                      {item.kind === 'spec' && item.locationBreadcrumb && (
                        <div
                          data-search-location="spec"
                          className="mt-0.5 flex items-center gap-1.5 font-mono text-[10.5px] text-slate-500 dark:text-slate-400"
                        >
                          <span className="truncate">{item.locationBreadcrumb}</span>
                        </div>
                      )}

                      {item.kind === 'bus' && (item.fromLocation || item.toLocation) && (
                        <div
                          data-search-location="bus"
                          className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400"
                        >
                          {item.fromLocation} → {item.toLocation}
                        </div>
                      )}

                      <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-300">
                        {item.subtitle}
                      </p>

                      {/* Crisp Match-Reason Badges (KPI / Reg / Spec) in JetBrains Mono tabular-nums */}
                      {(item.kind === 'entity' ||
                        item.kind === 'spec' ||
                        item.kind === 'flow') &&
                        item.matchReasons.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {item.matchReasons.map((reason, rIdx) => (
                              <span
                                key={`${item.id}-reason-${rIdx}`}
                                data-search-match-badge="true"
                                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${MATCH_REASON_STYLE[reason.kind]}`}
                              >
                                {reason.color && (
                                  <span
                                    aria-hidden="true"
                                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: reason.color }}
                                  />
                                )}
                                <span>{reason.text}</span>
                              </span>
                            ))}
                          </div>
                        )}

                      {/* Entity hardware spec pills (shown when no match-reason badges supersede them) */}
                      {item.kind === 'entity' &&
                        item.matchReasons.length === 0 &&
                        item.specPills.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {item.specPills.map((spec, sIdx) => (
                              <span
                                key={`${item.id}-spec-${sIdx}`}
                                className="inline-flex items-center gap-1 rounded border border-slate-200/90 bg-white px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                <span className="text-slate-400">{spec.label}:</span>
                                <span className="font-semibold">{spec.value}</span>
                              </span>
                            ))}
                          </div>
                        )}

                      {/* Bus interconnect metadata pills */}
                      {item.kind === 'bus' &&
                        (item.mediumLabel || item.bandwidth || item.lanesOrWidth) && (
                          <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                            {item.mediumLabel && (
                              <span
                                className={`rounded border px-1.5 py-0.5 font-medium ${
                                  item.mediumBadgeClass ?? ''
                                }`}
                              >
                                {item.mediumLabel}
                              </span>
                            )}
                            {item.bandwidth && (
                              <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                                {item.bandwidth}
                              </span>
                            )}
                            {item.lanesOrWidth && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {item.lanesOrWidth}
                              </span>
                            )}
                          </div>
                        )}

                      <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {item.citation}
                      </p>
                    </div>
                  </div>

                  {item.kind === 'bus' ? (
                    <span
                      className="shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold"
                      style={{
                        borderColor: planeTint(item.plane, 45),
                        backgroundColor: planeTint(item.plane, 10),
                        color: planeColor(item.plane),
                      }}
                    >
                      {item.badge}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5" />
            <span>
              {entities.length} blocks &bull; {buses.length} buses &bull; {flows.length} flows
            </span>
          </div>
          <div className="hidden items-center gap-3 font-mono sm:flex">
            <span>&uarr;&darr; navigate</span>
            <span>&crarr; inspect</span>
            <span>esc close</span>
          </div>
        </div>
      </div>
    </div>
  );
}
