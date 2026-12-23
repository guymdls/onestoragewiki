import type {
  AtlasDataset,
  Entity,
  Flow,
  FlowStep,
  StackConfiguratorDefinition,
  StackConstraintClause,
  StackDisplayMode,
  StackLayerDefinition,
  StackMetricScores,
  StackOption,
} from '../schema/atlas';

export type { StackDisplayMode, StackMetricScores } from '../schema/atlas';

/**
 * Partial stack selection mapping `layerId -> optionId`.
 * A missing `layerId` key means that layer is *undecided*.
 */
export type StackSelection = Record<string, string>;

export interface OptionAvailability {
  enabled: boolean;
  reasons: string[];
  primaryReason: string | null;
  reconcilePatch?: StackSelection;
}

export interface AutoAdjustedNotice {
  layerId: string;
  layerTitle: string;
  fromOptionId: string;
  fromLabel: string;
  toOptionId?: string;
  toLabel?: string;
  reason: string;
  action: 'cleared' | 'switched';
}

export interface StackSelectionChangeResult {
  selection: StackSelection;
  autoAdjusted: AutoAdjustedNotice[];
}

export interface SelectedStackLayerOption {
  layer: StackLayerDefinition;
  option: StackOption;
}

export interface ResolvedStackProfile {
  displayMode: StackDisplayMode;
  selection: StackSelection;
  activeEntityIds: Set<string>;
  bypassedEntityIds: Set<string>;
  bypassReasonByEntityId: Record<string, string>;
  /** Maps bypassed entityId -> decided layerId responsible for the bypass (when attributable to a layer). */
  bypassLayerIdByEntityId: Record<string, string>;
  activeBusIds: Set<string>;
  bypassedBusIds: Set<string>;
  /** Average metric scores across decided layers only; null when 0 layers are decided. */
  scorecard: StackMetricScores | null;
  recommendedFlowIds: string[];
  flowParamOverrides: Record<string, Record<string, string | boolean>>;
  selectedOptions: SelectedStackLayerOption[];
  undecidedLayerIds: string[];
  decidedCount: number;
  totalLayers: number;
  activeEntityCount: number;
  bypassedEntityCount: number;
  activeBusCount: number;
  bypassedBusCount: number;
}

export interface DisabledOptionImpact {
  layerId: string;
  layerTitle: string;
  optionId: string;
  label: string;
  reason: string;
}

export interface ClearedDecidedImpact {
  layerId: string;
  layerTitle: string;
  optionId: string;
  label: string;
  reason: string;
}

export interface OptionImpact {
  addsEntityIds: string[];
  bypassesEntityIds: string[];
  addsBusIds: string[];
  bypassesBusIds: string[];
  disablesOptions: DisabledOptionImpact[];
  clearsDecided: ClearedDecidedImpact[];
}

export interface OptionRequirement {
  layerId: string;
  layerTitle: string;
  layerShortTitle: string;
  blockingOptionIds: string[];
  blockingLabels: string[];
  blockingShortLabels: string[];
  allowedOptionIds: string[];
  allowedLabels: string[];
  allowedShortLabels: string[];
  reason: string;
  /** True when `selection` was provided and this constraint currently blocks the option. */
  currentlyBlocked: boolean;
  /** Static reconcile hint declared on this constraint rule, if any. */
  reconcileTo?: StackSelection;
}

const MAX_RECONCILE_PASSES = 6;
const CODEC_VERSION_PREFIX = 'v1.';
const CODEC_UNDECIDED_CHAR = '-';

function getSortedLayers(config: StackConfiguratorDefinition): StackLayerDefinition[] {
  return [...config.layers].sort((a, b) => a.order - b.order);
}

function buildLayerIndex(config: StackConfiguratorDefinition): {
  sortedLayers: StackLayerDefinition[];
  layerById: Map<string, StackLayerDefinition>;
  optionByLayerAndId: Map<string, Map<string, StackOption>>;
} {
  const sortedLayers = getSortedLayers(config);
  const layerById = new Map<string, StackLayerDefinition>();
  const optionByLayerAndId = new Map<string, Map<string, StackOption>>();

  for (const layer of sortedLayers) {
    layerById.set(layer.id, layer);
    const optMap = new Map<string, StackOption>();
    for (const opt of layer.options) {
      optMap.set(opt.id, opt);
    }
    optionByLayerAndId.set(layer.id, optMap);
  }

  return { sortedLayers, layerById, optionByLayerAndId };
}

/**
 * Strips unknown layer IDs or invalid option IDs while preserving partial/undecided layers.
 * Output keys follow ascending `layer.order`.
 */
export function normalizeStackSelection(
  config: StackConfiguratorDefinition,
  selection: StackSelection,
): StackSelection {
  const { sortedLayers, optionByLayerAndId } = buildLayerIndex(config);
  const normalized: StackSelection = {};

  for (const layer of sortedLayers) {
    const candidate = selection[layer.id];
    if (candidate !== undefined && optionByLayerAndId.get(layer.id)?.has(candidate)) {
      normalized[layer.id] = candidate;
    }
  }

  return normalized;
}

/**
 * Evaluates a `disabledWhen` constraint clause against a (possibly partial) selection.
 * Returns true ONLY when every layer referenced by `clause` is decided AND matches one of its listed option IDs.
 */
export function matchesConstraintClause(
  selection: StackSelection,
  clause: StackConstraintClause,
): boolean {
  const entries = Object.entries(clause);
  if (entries.length === 0) return false;
  return entries.every(([layerId, optionIds]) => {
    const selected = selection[layerId];
    return selected !== undefined && optionIds.includes(selected);
  });
}

function computeDirectAvailability(
  config: StackConfiguratorDefinition,
  selection: StackSelection,
  layerId: string,
  optionId: string,
): OptionAvailability {
  const { layerById, optionByLayerAndId } = buildLayerIndex(config);
  const layer = layerById.get(layerId);
  const option = optionByLayerAndId.get(layerId)?.get(optionId);

  if (!layer || !option) {
    const msg = `Unknown stack option "${layerId}.${optionId}"`;
    return {
      enabled: false,
      reasons: [msg],
      primaryReason: msg,
    };
  }

  const rules = option.disabledWhen ?? [];
  const reasons: string[] = [];
  const seenReasons = new Set<string>();
  const mergedPatch: StackSelection = {};
  let hasPatch = false;

  for (const rule of rules) {
    if (!matchesConstraintClause(selection, rule.when)) continue;

    if (!seenReasons.has(rule.reason)) {
      seenReasons.add(rule.reason);
      reasons.push(rule.reason);
    }

    if (rule.reconcileTo) {
      for (const [patchLayerId, patchOptionId] of Object.entries(rule.reconcileTo)) {
        if (
          patchLayerId !== layerId &&
          mergedPatch[patchLayerId] === undefined &&
          selection[patchLayerId] !== undefined &&
          selection[patchLayerId] !== patchOptionId &&
          optionByLayerAndId.get(patchLayerId)?.has(patchOptionId)
        ) {
          mergedPatch[patchLayerId] = patchOptionId;
          hasPatch = true;
        }
      }
    }
  }

  if (reasons.length === 0) {
    return {
      enabled: true,
      reasons: [],
      primaryReason: null,
    };
  }

  return {
    enabled: false,
    reasons,
    primaryReason: reasons[0] ?? null,
    ...(hasPatch ? { reconcilePatch: mergedPatch } : {}),
  };
}

export function getOptionAvailability(
  config: StackConfiguratorDefinition,
  selection: StackSelection,
  layerId: string,
  optionId: string,
): OptionAvailability {
  const normalized = normalizeStackSelection(config, selection);
  const direct = computeDirectAvailability(config, normalized, layerId, optionId);
  if (direct.enabled || !direct.reconcilePatch) {
    return direct;
  }

  // Resolve transitive reconcile patches if any patched layer option is itself disabled
  const resolvedPatch: StackSelection = { ...direct.reconcilePatch };
  const simulated: StackSelection = { ...normalized, ...resolvedPatch };
  const visited = new Set<string>([`${layerId}:${optionId}`]);

  for (let pass = 0; pass < MAX_RECONCILE_PASSES; pass += 1) {
    let added = false;

    for (const [patchLayerId, patchOptionId] of Object.entries(resolvedPatch)) {
      const visitKey = `${patchLayerId}:${patchOptionId}`;
      if (visited.has(visitKey)) continue;
      visited.add(visitKey);

      const patchAvail = computeDirectAvailability(config, simulated, patchLayerId, patchOptionId);
      if (!patchAvail.enabled && patchAvail.reconcilePatch) {
        for (const [depLayerId, depOptionId] of Object.entries(patchAvail.reconcilePatch)) {
          if (depLayerId !== layerId && resolvedPatch[depLayerId] === undefined) {
            resolvedPatch[depLayerId] = depOptionId;
            simulated[depLayerId] = depOptionId;
            added = true;
          }
        }
      }
    }

    // Re-check whether target option triggers a secondary rule after applying partial patches
    const recheck = computeDirectAvailability(config, simulated, layerId, optionId);
    if (!recheck.enabled && recheck.reconcilePatch) {
      for (const [depLayerId, depOptionId] of Object.entries(recheck.reconcilePatch)) {
        if (depLayerId !== layerId && resolvedPatch[depLayerId] === undefined) {
          resolvedPatch[depLayerId] = depOptionId;
          simulated[depLayerId] = depOptionId;
          added = true;
        }
      }
    }

    if (!added) break;
  }

  // Only expose reconcilePatch if applying it genuinely enables the target option
  const finalTargetCheck = computeDirectAvailability(config, simulated, layerId, optionId);
  if (!finalTargetCheck.enabled) {
    return {
      enabled: false,
      reasons: direct.reasons,
      primaryReason: direct.primaryReason,
    };
  }

  return {
    ...direct,
    reconcilePatch: resolvedPatch,
  };
}

/**
 * Fixed-point conflict clearing: any non-pinned decided layer whose current choice is now
 * disabled is cleared back to *undecided* (never silently swapped to a different option).
 */
function runFixedPointClearConflicts(
  config: StackConfiguratorDefinition,
  working: StackSelection,
  pinnedLayerIds: Set<string>,
  reasonsByLayer: Map<string, string>,
): void {
  const sortedLayers = getSortedLayers(config);

  for (let pass = 0; pass < MAX_RECONCILE_PASSES; pass += 1) {
    let changed = false;

    for (const layer of sortedLayers) {
      if (pinnedLayerIds.has(layer.id)) continue;

      const currentOptId = working[layer.id];
      if (currentOptId === undefined) continue;

      const avail = computeDirectAvailability(config, working, layer.id, currentOptId);
      if (avail.enabled) continue;

      delete working[layer.id];
      if (!reasonsByLayer.has(layer.id)) {
        reasonsByLayer.set(
          layer.id,
          avail.primaryReason ?? `Cleared ${layer.shortTitle} due to incompatibility`,
        );
      }
      changed = true;
    }

    if (!changed) break;
  }
}

function buildAutoAdjustedNotices(
  config: StackConfiguratorDefinition,
  before: StackSelection,
  after: StackSelection,
  targetLayerId: string,
  reasonsByLayer: Map<string, string>,
): AutoAdjustedNotice[] {
  const { sortedLayers, optionByLayerAndId } = buildLayerIndex(config);
  const notices: AutoAdjustedNotice[] = [];

  for (const layer of sortedLayers) {
    if (layer.id === targetLayerId) continue;
    const fromOptionId = before[layer.id];
    const toOptionId = after[layer.id];
    if (fromOptionId === undefined || fromOptionId === toOptionId) continue;

    const optMap = optionByLayerAndId.get(layer.id);
    const fromOpt = optMap?.get(fromOptionId);

    if (toOptionId === undefined) {
      notices.push({
        layerId: layer.id,
        layerTitle: layer.title,
        fromOptionId,
        fromLabel: fromOpt?.label ?? fromOptionId,
        reason:
          reasonsByLayer.get(layer.id) ??
          `Cleared ${layer.shortTitle} because it conflicts with your new choice`,
        action: 'cleared',
      });
    } else {
      const toOpt = optMap?.get(toOptionId);
      notices.push({
        layerId: layer.id,
        layerTitle: layer.title,
        fromOptionId,
        fromLabel: fromOpt?.label ?? fromOptionId,
        toOptionId,
        toLabel: toOpt?.label ?? toOptionId,
        reason:
          reasonsByLayer.get(layer.id) ??
          `Switched ${layer.shortTitle} to stay compatible with your selection`,
        action: 'switched',
      });
    }
  }

  return notices;
}

/**
 * Removes a single layer's decision, returning it to *undecided*.
 * Because fewer decided layers can never newly trigger a `disabledWhen` clause,
 * clearing a layer never introduces conflicts.
 */
export function clearStackLayer(
  config: StackConfiguratorDefinition,
  selection: StackSelection,
  layerId: string,
): StackSelection {
  const normalized = normalizeStackSelection(config, selection);
  if (!(layerId in normalized)) {
    return normalized;
  }
  const next = { ...normalized };
  delete next[layerId];
  return next;
}

export function applyStackSelectionChange(
  config: StackConfiguratorDefinition,
  selection: StackSelection,
  layerId: string,
  optionId: string,
): StackSelectionChangeResult {
  const baseSelection = normalizeStackSelection(config, selection);
  const { optionByLayerAndId } = buildLayerIndex(config);

  if (!optionByLayerAndId.get(layerId)?.has(optionId)) {
    return {
      selection: baseSelection,
      autoAdjusted: [],
    };
  }

  const availability = computeDirectAvailability(config, baseSelection, layerId, optionId);
  if (!availability.enabled) {
    return {
      selection: baseSelection,
      autoAdjusted: [],
    };
  }

  const working: StackSelection = {
    ...baseSelection,
    [layerId]: optionId,
  };
  const reasonsByLayer = new Map<string, string>();
  const pinnedLayerIds = new Set<string>([layerId]);

  runFixedPointClearConflicts(config, working, pinnedLayerIds, reasonsByLayer);

  return {
    selection: normalizeStackSelection(config, working),
    autoAdjusted: buildAutoAdjustedNotices(
      config,
      baseSelection,
      working,
      layerId,
      reasonsByLayer,
    ),
  };
}

export function reconcileAndSelectOption(
  config: StackConfiguratorDefinition,
  selection: StackSelection,
  layerId: string,
  optionId: string,
): StackSelectionChangeResult {
  const baseSelection = normalizeStackSelection(config, selection);
  const { optionByLayerAndId } = buildLayerIndex(config);

  if (!optionByLayerAndId.get(layerId)?.has(optionId)) {
    return {
      selection: baseSelection,
      autoAdjusted: [],
    };
  }

  const availability = getOptionAvailability(config, baseSelection, layerId, optionId);
  if (availability.enabled) {
    return applyStackSelectionChange(config, baseSelection, layerId, optionId);
  }

  if (!availability.reconcilePatch || Object.keys(availability.reconcilePatch).length === 0) {
    return {
      selection: baseSelection,
      autoAdjusted: [],
    };
  }

  const working: StackSelection = { ...baseSelection };
  const reasonsByLayer = new Map<string, string>();
  const pinnedLayerIds = new Set<string>([layerId]);

  for (const [patchLayerId, patchOptionId] of Object.entries(availability.reconcilePatch)) {
    if (patchLayerId === layerId) continue;
    if (!optionByLayerAndId.get(patchLayerId)?.has(patchOptionId)) continue;
    if (working[patchLayerId] !== undefined && working[patchLayerId] !== patchOptionId) {
      working[patchLayerId] = patchOptionId;
      reasonsByLayer.set(
        patchLayerId,
        availability.primaryReason ?? 'Switched to satisfy compatibility requirement',
      );
      pinnedLayerIds.add(patchLayerId);
    }
  }

  working[layerId] = optionId;

  // Clear any non-pinned decided layers that now conflict
  runFixedPointClearConflicts(config, working, pinnedLayerIds, reasonsByLayer);

  // If any patched layer itself still conflicts with another decided choice, clear it too
  const targetOnlyPin = new Set<string>([layerId]);
  runFixedPointClearConflicts(config, working, targetOnlyPin, reasonsByLayer);

  // Verify the target option is genuinely enabled; if not, leave selection untouched
  const finalCheck = computeDirectAvailability(config, working, layerId, optionId);
  if (!finalCheck.enabled) {
    return {
      selection: baseSelection,
      autoAdjusted: [],
    };
  }

  const finalSelection = normalizeStackSelection(config, working);
  return {
    selection: finalSelection,
    autoAdjusted: buildAutoAdjustedNotices(
      config,
      baseSelection,
      finalSelection,
      layerId,
      reasonsByLayer,
    ),
  };
}

function collectSubtree(
  rootId: string,
  childrenById: Map<string, string[]>,
  entityById: Map<string, Entity>,
): string[] {
  if (!entityById.has(rootId)) return [];
  const result: string[] = [];
  const visited = new Set<string>([rootId]);
  const stack: string[] = [rootId];

  while (stack.length > 0) {
    const current = stack.pop()!;
    result.push(current);
    const children = childrenById.get(current);
    if (!children) continue;
    for (const childId of children) {
      if (!visited.has(childId) && entityById.has(childId)) {
        visited.add(childId);
        stack.push(childId);
      }
    }
  }

  return result;
}

function computeScorecard(selectedOptions: SelectedStackLayerOption[]): StackMetricScores | null {
  if (selectedOptions.length === 0) {
    return null;
  }

  let latency = 0;
  let iops = 0;
  let cpuEfficiency = 0;
  let isolation = 0;
  let wafEndurance = 0;

  for (const { option } of selectedOptions) {
    latency += option.metrics.latency;
    iops += option.metrics.iops;
    cpuEfficiency += option.metrics.cpuEfficiency;
    isolation += option.metrics.isolation;
    wafEndurance += option.metrics.wafEndurance;
  }

  const count = selectedOptions.length;
  const round1 = (value: number): number => Math.round((value / count) * 10) / 10;

  return {
    latency: round1(latency),
    iops: round1(iops),
    cpuEfficiency: round1(cpuEfficiency),
    isolation: round1(isolation),
    wafEndurance: round1(wafEndurance),
  };
}

function getEffectiveFlowSteps(
  flow: Flow,
  paramOverrides?: Record<string, string | boolean>,
): FlowStep[] {
  const visible = flow.steps.filter((step) => {
    if (!step.whenParams) return true;
    for (const [key, expected] of Object.entries(step.whenParams)) {
      const provided =
        paramOverrides && key in paramOverrides ? paramOverrides[key] : undefined;
      const fallback = flow.parameters.find((p) => p.id === key)?.defaultValue;
      const effective = provided !== undefined ? provided : fallback;
      if (effective !== undefined && effective !== expected) {
        return false;
      }
    }
    return true;
  });

  return visible.length > 0 ? visible : flow.steps;
}

function isFlowCompatibleWithExplicitBypasses(
  flow: Flow,
  paramOverrides: Record<string, string | boolean> | undefined,
  explicitlyBypassedEntityIds: Set<string>,
): boolean {
  if (explicitlyBypassedEntityIds.size === 0) return true;
  const effectiveSteps = getEffectiveFlowSteps(flow, paramOverrides);
  return effectiveSteps.every((step) => !explicitlyBypassedEntityIds.has(step.focusEntityId));
}

export function resolveActiveStackProfile(
  dataset: AtlasDataset,
  config: StackConfiguratorDefinition,
  selection: StackSelection,
  displayMode: StackDisplayMode,
): ResolvedStackProfile {
  const normalizedSelection = normalizeStackSelection(config, selection);
  const { sortedLayers, optionByLayerAndId } = buildLayerIndex(config);

  const selectedOptions: SelectedStackLayerOption[] = [];
  const undecidedLayers: StackLayerDefinition[] = [];
  for (const layer of sortedLayers) {
    const optId = normalizedSelection[layer.id];
    const opt = optId !== undefined ? optionByLayerAndId.get(layer.id)?.get(optId) : undefined;
    if (opt) {
      selectedOptions.push({ layer, option: opt });
    } else {
      undecidedLayers.push(layer);
    }
  }

  const undecidedLayerIds = undecidedLayers.map((l) => l.id);
  const decidedCount = selectedOptions.length;
  const totalLayers = sortedLayers.length;
  const scorecard = computeScorecard(selectedOptions);

  const flowById = new Map<string, Flow>(dataset.flows.map((f) => [f.id, f]));

  const flowParamOverrides: Record<string, Record<string, string | boolean>> = {};
  for (const { option } of selectedOptions) {
    if (!option.flowParamOverrides) continue;
    for (const [flowId, overrides] of Object.entries(option.flowParamOverrides)) {
      if (!flowById.has(flowId)) continue;
      flowParamOverrides[flowId] = {
        ...(flowParamOverrides[flowId] ?? {}),
        ...overrides,
      };
    }
  }

  const candidateFlowIds: string[] = [];
  const seenCandidateFlows = new Set<string>();
  const addCandidateFlowId = (flowId: string) => {
    if (flowById.has(flowId) && !seenCandidateFlows.has(flowId)) {
      seenCandidateFlows.add(flowId);
      candidateFlowIds.push(flowId);
    }
  };

  for (const { option } of selectedOptions) {
    for (const flowId of option.recommendedFlowIds ?? []) {
      addCandidateFlowId(flowId);
    }
  }

  if (displayMode === 'all') {
    const activeEntityIds = new Set(dataset.entities.map((e) => e.id));
    const bypassedEntityIds = new Set<string>();
    const activeBusIds = new Set(dataset.buses.map((b) => b.id));
    const bypassedBusIds = new Set<string>();

    return {
      displayMode,
      selection: normalizedSelection,
      activeEntityIds,
      bypassedEntityIds,
      bypassReasonByEntityId: {},
      bypassLayerIdByEntityId: {},
      activeBusIds,
      bypassedBusIds,
      scorecard,
      recommendedFlowIds: candidateFlowIds,
      flowParamOverrides,
      selectedOptions,
      undecidedLayerIds,
      decidedCount,
      totalLayers,
      activeEntityCount: activeEntityIds.size,
      bypassedEntityCount: 0,
      activeBusCount: activeBusIds.size,
      bypassedBusCount: 0,
    };
  }

  // Build entity tree maps
  const entityById = new Map<string, Entity>();
  const childrenById = new Map<string, string[]>();
  for (const entity of dataset.entities) {
    entityById.set(entity.id, entity);
  }
  for (const entity of dataset.entities) {
    if (entity.parentId !== null && entityById.has(entity.parentId)) {
      const siblings = childrenById.get(entity.parentId) ?? [];
      siblings.push(entity.id);
      childrenById.set(entity.parentId, siblings);
    }
  }

  const baseActivated = new Set<string>(
    config.baseActiveEntityIds.filter((id) => entityById.has(id)),
  );
  const selectedActivated = new Set<string>();
  const explicitBypassRootReason = new Map<string, string>();
  const explicitBypassRootLayer = new Map<string, string>();

  for (const { layer, option } of selectedOptions) {
    for (const id of option.activatesEntityIds) {
      if (entityById.has(id)) {
        selectedActivated.add(id);
      }
    }
    const bypassReason =
      option.bypassReason ?? `Bypassed by ${layer.shortTitle}: ${option.shortLabel}`;
    for (const id of option.bypassesEntityIds ?? []) {
      if (entityById.has(id) && !explicitBypassRootReason.has(id)) {
        explicitBypassRootReason.set(id, bypassReason);
        explicitBypassRootLayer.set(id, layer.id);
      }
    }
  }

  // Undecided layers neither activate nor bypass anything specific:
  // their options' entities stay neutral/visible unless explicitly ruled out by a decided layer.
  const undecidedActivated = new Set<string>();
  for (const layer of undecidedLayers) {
    for (const opt of layer.options) {
      for (const id of opt.activatesEntityIds) {
        if (entityById.has(id)) {
          undecidedActivated.add(id);
        }
      }
    }
  }

  // Expand explicit bypass roots down their subtrees
  const explicitBypassSubtreeReason = new Map<string, string>();
  const explicitBypassSubtreeLayer = new Map<string, string>();
  for (const [rootId, reason] of explicitBypassRootReason.entries()) {
    const rootLayerId = explicitBypassRootLayer.get(rootId);
    for (const descId of collectSubtree(rootId, childrenById, entityById)) {
      if (!explicitBypassSubtreeReason.has(descId)) {
        explicitBypassSubtreeReason.set(descId, reason);
        if (rootLayerId) {
          explicitBypassSubtreeLayer.set(descId, rootLayerId);
        }
      }
    }
  }

  // Expand excludedEntityIds down their subtrees
  const excludedSubtreeReason = new Map<string, string>();
  const excludedReason = 'Outside this stack configuration (visible in Full Atlas mode)';
  for (const excludedId of config.excludedEntityIds ?? []) {
    for (const descId of collectSubtree(excludedId, childrenById, entityById)) {
      if (!excludedSubtreeReason.has(descId)) {
        excludedSubtreeReason.set(descId, excludedReason);
      }
    }
  }

  // Identify entities ruled out because they belong ONLY to unselected options of decided layers
  // (and are neither in base/selected activations nor still reachable via any undecided layer).
  const unselectedOnlyRootReason = new Map<string, string>();
  const unselectedOnlyRootLayer = new Map<string, string>();
  for (const { layer, option: selectedOpt } of selectedOptions) {
    const alternativesByEntity = new Map<string, Set<string>>();
    for (const otherOpt of layer.options) {
      if (otherOpt.id === selectedOpt.id) continue;
      for (const id of otherOpt.activatesEntityIds) {
        if (!entityById.has(id)) continue;
        if (
          selectedActivated.has(id) ||
          baseActivated.has(id) ||
          undecidedActivated.has(id)
        ) {
          continue;
        }
        const set = alternativesByEntity.get(id) ?? new Set<string>();
        set.add(otherOpt.shortLabel);
        alternativesByEntity.set(id, set);
      }
    }

    for (const [id, altLabels] of alternativesByEntity.entries()) {
      if (unselectedOnlyRootReason.has(id)) continue;
      const altList = Array.from(altLabels).slice(0, 2).join(' / ');
      unselectedOnlyRootReason.set(
        id,
        `Not used with ${layer.shortTitle}: ${selectedOpt.shortLabel} (used by ${altList})`,
      );
      unselectedOnlyRootLayer.set(id, layer.id);
    }
  }

  const unselectedOnlySubtreeReason = new Map<string, string>();
  const unselectedOnlySubtreeLayer = new Map<string, string>();
  for (const [rootId, reason] of unselectedOnlyRootReason.entries()) {
    const rootLayerId = unselectedOnlyRootLayer.get(rootId);
    const stack: string[] = [rootId];
    const visited = new Set<string>([rootId]);
    while (stack.length > 0) {
      const current = stack.pop()!;
      if (
        selectedActivated.has(current) ||
        baseActivated.has(current) ||
        undecidedActivated.has(current)
      ) {
        continue;
      }
      if (!unselectedOnlySubtreeReason.has(current)) {
        unselectedOnlySubtreeReason.set(current, reason);
        if (rootLayerId) {
          unselectedOnlySubtreeLayer.set(current, rootLayerId);
        }
      }
      for (const childId of childrenById.get(current) ?? []) {
        if (!visited.has(childId) && entityById.has(childId)) {
          visited.add(childId);
          stack.push(childId);
        }
      }
    }
  }

  // Build seed active set
  const seedActive = new Set<string>();
  for (const id of baseActivated) {
    if (!explicitBypassSubtreeReason.has(id) && !excludedSubtreeReason.has(id)) {
      seedActive.add(id);
    }
  }
  for (const id of selectedActivated) {
    if (!explicitBypassRootReason.has(id)) {
      seedActive.add(id);
    }
  }
  for (const id of undecidedActivated) {
    if (
      !explicitBypassSubtreeReason.has(id) &&
      !excludedSubtreeReason.has(id) &&
      !unselectedOnlySubtreeReason.has(id)
    ) {
      seedActive.add(id);
    }
  }

  // Expand directly-seeded active containers downward to non-bypassed descendants
  const activeEntityIds = new Set<string>();
  for (const seedId of seedActive) {
    if (activeEntityIds.has(seedId)) continue;
    const stack: string[] = [seedId];
    activeEntityIds.add(seedId);

    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const childId of childrenById.get(current) ?? []) {
        if (activeEntityIds.has(childId)) continue;
        if (
          explicitBypassSubtreeReason.has(childId) ||
          excludedSubtreeReason.has(childId) ||
          unselectedOnlySubtreeReason.has(childId)
        ) {
          continue;
        }
        activeEntityIds.add(childId);
        stack.push(childId);
      }
    }
  }

  // Promote all ancestors of every active entity so container hierarchy stays intact
  const activeSnapshot = Array.from(activeEntityIds);
  for (const id of activeSnapshot) {
    const seenAncestors = new Set<string>([id]);
    let parentId = entityById.get(id)?.parentId ?? null;
    while (parentId !== null && entityById.has(parentId) && !seenAncestors.has(parentId)) {
      seenAncestors.add(parentId);
      activeEntityIds.add(parentId);
      parentId = entityById.get(parentId)?.parentId ?? null;
    }
  }

  // Partition all non-active entities into bypassedEntityIds with clear reasons and layer attribution
  const bypassedEntityIds = new Set<string>();
  const bypassReasonByEntityId: Record<string, string> = {};
  const bypassLayerIdByEntityId: Record<string, string> = {};
  const defaultBypassReason = 'Not on the active path for the current stack configuration';

  for (const entity of dataset.entities) {
    if (activeEntityIds.has(entity.id)) continue;
    bypassedEntityIds.add(entity.id);

    if (explicitBypassRootReason.has(entity.id)) {
      bypassReasonByEntityId[entity.id] = explicitBypassRootReason.get(entity.id)!;
      const lid = explicitBypassRootLayer.get(entity.id);
      if (lid) bypassLayerIdByEntityId[entity.id] = lid;
    } else if (explicitBypassSubtreeReason.has(entity.id)) {
      bypassReasonByEntityId[entity.id] = explicitBypassSubtreeReason.get(entity.id)!;
      const lid = explicitBypassSubtreeLayer.get(entity.id);
      if (lid) bypassLayerIdByEntityId[entity.id] = lid;
    } else if (excludedSubtreeReason.has(entity.id)) {
      bypassReasonByEntityId[entity.id] = excludedSubtreeReason.get(entity.id)!;
    } else if (unselectedOnlyRootReason.has(entity.id)) {
      bypassReasonByEntityId[entity.id] = unselectedOnlyRootReason.get(entity.id)!;
      const lid = unselectedOnlyRootLayer.get(entity.id);
      if (lid) bypassLayerIdByEntityId[entity.id] = lid;
    } else if (unselectedOnlySubtreeReason.has(entity.id)) {
      bypassReasonByEntityId[entity.id] = unselectedOnlySubtreeReason.get(entity.id)!;
      const lid = unselectedOnlySubtreeLayer.get(entity.id);
      if (lid) bypassLayerIdByEntityId[entity.id] = lid;
    } else {
      bypassReasonByEntityId[entity.id] = defaultBypassReason;
    }
  }

  // Exclude recommended flows whose effective steps focus explicitly bypassed or excluded entities
  const explicitlyBypassedEntityIds = new Set<string>();
  for (const id of explicitBypassSubtreeReason.keys()) {
    if (bypassedEntityIds.has(id)) {
      explicitlyBypassedEntityIds.add(id);
    }
  }
  for (const id of excludedSubtreeReason.keys()) {
    if (bypassedEntityIds.has(id)) {
      explicitlyBypassedEntityIds.add(id);
    }
  }

  const recommendedFlowIds = candidateFlowIds.filter((flowId) => {
    const flow = flowById.get(flowId);
    if (!flow) return false;
    return isFlowCompatibleWithExplicitBypasses(
      flow,
      flowParamOverrides[flowId],
      explicitlyBypassedEntityIds,
    );
  });

  // Resolve active vs bypassed buses
  const baseBuses = new Set<string>(config.baseActiveBusIds);
  const selectedActivatedBuses = new Set<string>();
  const explicitBypassedBuses = new Set<string>();

  for (const { option } of selectedOptions) {
    for (const busId of option.activatesBusIds ?? []) {
      selectedActivatedBuses.add(busId);
    }
    for (const busId of option.bypassesBusIds ?? []) {
      explicitBypassedBuses.add(busId);
    }
  }

  const undecidedActivatedBuses = new Set<string>();
  for (const layer of undecidedLayers) {
    for (const opt of layer.options) {
      for (const busId of opt.activatesBusIds ?? []) {
        undecidedActivatedBuses.add(busId);
      }
    }
  }

  const unselectedOnlyBuses = new Set<string>();
  for (const { layer, option: selectedOpt } of selectedOptions) {
    for (const otherOpt of layer.options) {
      if (otherOpt.id === selectedOpt.id) continue;
      for (const busId of otherOpt.activatesBusIds ?? []) {
        if (
          !selectedActivatedBuses.has(busId) &&
          !baseBuses.has(busId) &&
          !undecidedActivatedBuses.has(busId)
        ) {
          unselectedOnlyBuses.add(busId);
        }
      }
    }
  }

  const activeBusIds = new Set<string>();
  const bypassedBusIds = new Set<string>();

  for (const bus of dataset.buses) {
    const endpointsActive =
      activeEntityIds.has(bus.fromEntityId) && activeEntityIds.has(bus.toEntityId);
    const explicitlyBypassed = explicitBypassedBuses.has(bus.id);
    const unselectedExclusive = unselectedOnlyBuses.has(bus.id);

    if (!explicitlyBypassed && !unselectedExclusive && endpointsActive) {
      activeBusIds.add(bus.id);
    } else {
      bypassedBusIds.add(bus.id);
    }
  }

  return {
    displayMode,
    selection: normalizedSelection,
    activeEntityIds,
    bypassedEntityIds,
    bypassReasonByEntityId,
    bypassLayerIdByEntityId,
    activeBusIds,
    bypassedBusIds,
    scorecard,
    recommendedFlowIds,
    flowParamOverrides,
    selectedOptions,
    undecidedLayerIds,
    decidedCount,
    totalLayers,
    activeEntityCount: activeEntityIds.size,
    bypassedEntityCount: bypassedEntityIds.size,
    activeBusCount: activeBusIds.size,
    bypassedBusCount: bypassedBusIds.size,
  };
}

/**
 * Computes the exact delta choosing `(layerId, optionId)` would cause relative to `selection`.
 * Used for live hover previews on the canvas and "Choosing this will…" hints in the builder.
 */
export function getOptionImpact(
  dataset: AtlasDataset,
  config: StackConfiguratorDefinition,
  selection: StackSelection,
  layerId: string,
  optionId: string,
): OptionImpact {
  const emptyImpact: OptionImpact = {
    addsEntityIds: [],
    bypassesEntityIds: [],
    addsBusIds: [],
    bypassesBusIds: [],
    disablesOptions: [],
    clearsDecided: [],
  };

  const { sortedLayers, optionByLayerAndId } = buildLayerIndex(config);
  if (!optionByLayerAndId.get(layerId)?.has(optionId)) {
    return emptyImpact;
  }

  const normalized = normalizeStackSelection(config, selection);
  if (normalized[layerId] === optionId) {
    return emptyImpact;
  }

  const directAvail = computeDirectAvailability(config, normalized, layerId, optionId);
  const simulated = directAvail.enabled
    ? applyStackSelectionChange(config, normalized, layerId, optionId)
    : reconcileAndSelectOption(config, normalized, layerId, optionId);

  if (simulated.selection[layerId] !== optionId) {
    return emptyImpact;
  }

  const before = resolveActiveStackProfile(dataset, config, normalized, 'dim-bypassed');
  const after = resolveActiveStackProfile(dataset, config, simulated.selection, 'dim-bypassed');

  const addsEntityIds: string[] = [];
  const bypassesEntityIds: string[] = [];
  for (const entity of dataset.entities) {
    const wasActive = before.activeEntityIds.has(entity.id);
    const isActive = after.activeEntityIds.has(entity.id);
    if (!wasActive && isActive) {
      addsEntityIds.push(entity.id);
    } else if (wasActive && !isActive) {
      bypassesEntityIds.push(entity.id);
    }
  }

  const addsBusIds: string[] = [];
  const bypassesBusIds: string[] = [];
  for (const bus of dataset.buses) {
    const wasActive = before.activeBusIds.has(bus.id);
    const isActive = after.activeBusIds.has(bus.id);
    if (!wasActive && isActive) {
      addsBusIds.push(bus.id);
    } else if (wasActive && !isActive) {
      bypassesBusIds.push(bus.id);
    }
  }

  const disablesOptions: DisabledOptionImpact[] = [];
  for (const otherLayer of sortedLayers) {
    if (otherLayer.id === layerId) continue;
    for (const opt of otherLayer.options) {
      const beforeAvail = computeDirectAvailability(config, normalized, otherLayer.id, opt.id);
      if (!beforeAvail.enabled) continue;
      const afterAvail = computeDirectAvailability(
        config,
        simulated.selection,
        otherLayer.id,
        opt.id,
      );
      if (!afterAvail.enabled) {
        disablesOptions.push({
          layerId: otherLayer.id,
          layerTitle: otherLayer.title,
          optionId: opt.id,
          label: opt.label,
          reason: afterAvail.primaryReason ?? '',
        });
      }
    }
  }

  const clearsDecided: ClearedDecidedImpact[] = simulated.autoAdjusted
    .filter((notice) => notice.action === 'cleared')
    .map((notice) => ({
      layerId: notice.layerId,
      layerTitle: notice.layerTitle,
      optionId: notice.fromOptionId,
      label: notice.fromLabel,
      reason: notice.reason,
    }));

  return {
    addsEntityIds,
    bypassesEntityIds,
    addsBusIds,
    bypassesBusIds,
    disablesOptions,
    clearsDecided,
  };
}

/**
 * Derives human-readable compatibility requirements from `option.disabledWhen` rules.
 * When `selection` is provided, sets `currentlyBlocked` on rules matching the current selection.
 */
export function getOptionRequirements(
  config: StackConfiguratorDefinition,
  layerId: string,
  optionId: string,
  selection?: StackSelection,
): OptionRequirement[] {
  const { layerById, optionByLayerAndId } = buildLayerIndex(config);
  const option = optionByLayerAndId.get(layerId)?.get(optionId);
  if (!option || !option.disabledWhen || option.disabledWhen.length === 0) {
    return [];
  }

  const normalized = selection ? normalizeStackSelection(config, selection) : undefined;

  // Collect all option IDs unconditionally blocked on each referenced layer across single-layer rules
  // so `allowedOptionIds` accurately reflects the true compatible alternatives for that layer.
  const allSingleRuleBlockedByLayer = new Map<string, Set<string>>();
  for (const rule of option.disabledWhen) {
    const clauseEntries = Object.entries(rule.when);
    if (clauseEntries.length !== 1) continue;
    const [refLayerId, refOptionIds] = clauseEntries[0];
    const blockedSet = allSingleRuleBlockedByLayer.get(refLayerId) ?? new Set<string>();
    for (const id of refOptionIds) {
      blockedSet.add(id);
    }
    allSingleRuleBlockedByLayer.set(refLayerId, blockedSet);
  }

  const requirements: OptionRequirement[] = [];
  for (const rule of option.disabledWhen) {
    const isBlockedNow = normalized ? matchesConstraintClause(normalized, rule.when) : false;

    for (const [refLayerId, refOptionIds] of Object.entries(rule.when)) {
      const refLayer = layerById.get(refLayerId);
      const refOptMap = optionByLayerAndId.get(refLayerId);
      if (!refLayer || !refOptMap) continue;

      const validBlockingIds = refOptionIds.filter((id) => refOptMap.has(id));
      if (validBlockingIds.length === 0) continue;

      const blockingLabels = validBlockingIds.map((id) => refOptMap.get(id)!.label);
      const blockingShortLabels = validBlockingIds.map((id) => refOptMap.get(id)!.shortLabel);

      const blockedUnion = new Set<string>([
        ...validBlockingIds,
        ...(allSingleRuleBlockedByLayer.get(refLayerId) ?? []),
      ]);
      const allowedOptions = refLayer.options.filter((opt) => !blockedUnion.has(opt.id));

      requirements.push({
        layerId: refLayer.id,
        layerTitle: refLayer.title,
        layerShortTitle: refLayer.shortTitle,
        blockingOptionIds: validBlockingIds,
        blockingLabels,
        blockingShortLabels,
        allowedOptionIds: allowedOptions.map((opt) => opt.id),
        allowedLabels: allowedOptions.map((opt) => opt.label),
        allowedShortLabels: allowedOptions.map((opt) => opt.shortLabel),
        reason: rule.reason,
        currentlyBlocked: isBlockedNow,
        ...(rule.reconcileTo ? { reconcileTo: { ...rule.reconcileTo } } : {}),
      });
    }
  }

  return requirements;
}

/**
 * Encodes a (possibly partial) `StackSelection` into a compact, stable, URL-safe token:
 * `v1.<per-layer base36 option index or '-' for undecided>` ordered by `layer.order`.
 */
export function encodeStackSelection(
  config: StackConfiguratorDefinition,
  selection: StackSelection,
): string {
  const normalized = normalizeStackSelection(config, selection);
  const sortedLayers = getSortedLayers(config);
  const chars: string[] = [];

  for (const layer of sortedLayers) {
    const optId = normalized[layer.id];
    if (optId === undefined) {
      chars.push(CODEC_UNDECIDED_CHAR);
      continue;
    }
    const idx = layer.options.findIndex((opt) => opt.id === optId);
    if (idx < 0 || idx >= 36) {
      chars.push(CODEC_UNDECIDED_CHAR);
    } else {
      chars.push(idx.toString(36));
    }
  }

  return `${CODEC_VERSION_PREFIX}${chars.join('')}`;
}

/**
 * Decodes a shareable stack token produced by `encodeStackSelection`.
 * Ignores unknown versions, invalid characters, out-of-range indices, and conflicting entries gracefully,
 * always returning a valid zero-conflict `StackSelection`.
 */
export function decodeStackSelection(
  config: StackConfiguratorDefinition,
  code: string,
): StackSelection {
  if (typeof code !== 'string') return {};
  const trimmed = code.trim();
  if (!trimmed.startsWith(CODEC_VERSION_PREFIX)) {
    return {};
  }

  const payload = trimmed.slice(CODEC_VERSION_PREFIX.length);
  const sortedLayers = getSortedLayers(config);
  const accepted: StackSelection = {};

  const count = Math.min(payload.length, sortedLayers.length);
  for (let i = 0; i < count; i += 1) {
    const ch = payload[i];
    if (ch === CODEC_UNDECIDED_CHAR || ch === '_') continue;
    if (!/^[0-9a-zA-Z]$/.test(ch)) continue;

    const optIdx = Number.parseInt(ch.toLowerCase(), 36);
    const layer = sortedLayers[i];
    if (Number.isNaN(optIdx) || optIdx < 0 || optIdx >= layer.options.length) {
      continue;
    }

    const candidateOptId = layer.options[optIdx].id;
    // Enforce zero-conflict consistency across accepted layers in order
    if (!computeDirectAvailability(config, accepted, layer.id, candidateOptId).enabled) {
      continue;
    }

    const tentative: StackSelection = { ...accepted, [layer.id]: candidateOptId };
    const breaksEarlier = Object.entries(accepted).some(
      ([earlierLayerId, earlierOptId]) =>
        !computeDirectAvailability(config, tentative, earlierLayerId, earlierOptId).enabled,
    );
    if (!breaksEarlier) {
      accepted[layer.id] = candidateOptId;
    }
  }

  return accepted;
}
