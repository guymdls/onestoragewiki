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
  StackPreset,
} from '../schema/atlas';

export type { StackDisplayMode } from '../schema/atlas';

export interface OptionAvailability {
  enabled: boolean;
  reasons: string[];
  primaryReason: string | null;
  reconcilePatch?: Record<string, string>;
}

export interface AutoAdjustedNotice {
  layerId: string;
  layerTitle: string;
  fromOptionId: string;
  fromLabel: string;
  toOptionId: string;
  toLabel: string;
  reason: string;
}

export interface StackSelectionChangeResult {
  selection: Record<string, string>;
  autoAdjusted: AutoAdjustedNotice[];
  matchedPresetId: string | null;
}

export interface SelectedStackLayerOption {
  layer: StackLayerDefinition;
  option: StackOption;
}

export interface ResolvedStackProfile {
  displayMode: StackDisplayMode;
  selection: Record<string, string>;
  activeEntityIds: Set<string>;
  bypassedEntityIds: Set<string>;
  bypassReasonByEntityId: Record<string, string>;
  activeBusIds: Set<string>;
  bypassedBusIds: Set<string>;
  matchedPreset: StackPreset | null;
  scorecard: StackMetricScores;
  recommendedFlowIds: string[];
  flowParamOverrides: Record<string, Record<string, string | boolean>>;
  selectedOptions: SelectedStackLayerOption[];
  activeEntityCount: number;
  bypassedEntityCount: number;
  activeBusCount: number;
  bypassedBusCount: number;
}

const MAX_RECONCILE_PASSES = 4;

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

function normalizeSelection(
  config: StackConfiguratorDefinition,
  selection: Record<string, string>,
): Record<string, string> {
  const { sortedLayers, optionByLayerAndId } = buildLayerIndex(config);
  const normalized: Record<string, string> = {};

  for (const layer of sortedLayers) {
    const optMap = optionByLayerAndId.get(layer.id);
    const candidate = selection[layer.id];
    if (candidate && optMap?.has(candidate)) {
      normalized[layer.id] = candidate;
    } else if (optMap?.has(layer.defaultOptionId)) {
      normalized[layer.id] = layer.defaultOptionId;
    } else if (layer.options.length > 0) {
      normalized[layer.id] = layer.options[0].id;
    }
  }

  return normalized;
}

export function getDefaultStackSelection(
  config: StackConfiguratorDefinition,
): Record<string, string> {
  const selection: Record<string, string> = {};
  for (const layer of getSortedLayers(config)) {
    selection[layer.id] = layer.defaultOptionId;
  }
  return selection;
}

export function matchesConstraintClause(
  selection: Record<string, string>,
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
  selection: Record<string, string>,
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
  const mergedPatch: Record<string, string> = {};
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
  selection: Record<string, string>,
  layerId: string,
  optionId: string,
): OptionAvailability {
  const normalized = normalizeSelection(config, selection);
  const direct = computeDirectAvailability(config, normalized, layerId, optionId);
  if (direct.enabled || !direct.reconcilePatch) {
    return direct;
  }

  // Resolve transitive reconcile patches if any patched layer option is itself disabled
  const resolvedPatch: Record<string, string> = { ...direct.reconcilePatch };
  const simulated: Record<string, string> = { ...normalized, ...resolvedPatch };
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

    // Also check if target option now triggers a secondary rule after applying partial patches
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

  return {
    ...direct,
    reconcilePatch: resolvedPatch,
  };
}

export function findMatchingPresetId(
  config: StackConfiguratorDefinition,
  selection: Record<string, string>,
): string | null {
  const normalized = normalizeSelection(config, selection);
  for (const preset of config.presets) {
    const matchesAllLayers = config.layers.every(
      (layer) => preset.selection[layer.id] === normalized[layer.id],
    );
    if (matchesAllLayers) {
      return preset.id;
    }
  }
  return null;
}

function runFixedPointAutoAdjust(
  config: StackConfiguratorDefinition,
  working: Record<string, string>,
  pinnedLayerIds: Set<string>,
  reasonsByLayer: Map<string, string>,
): void {
  const sortedLayers = getSortedLayers(config);

  for (let pass = 0; pass < MAX_RECONCILE_PASSES; pass += 1) {
    let changed = false;

    for (const layer of sortedLayers) {
      if (pinnedLayerIds.has(layer.id)) continue;

      const currentOptId = working[layer.id];
      const avail = computeDirectAvailability(config, working, layer.id, currentOptId);
      if (avail.enabled) continue;

      const firstEnabled = layer.options.find(
        (candidate) => computeDirectAvailability(config, working, layer.id, candidate.id).enabled,
      );

      if (firstEnabled && firstEnabled.id !== currentOptId) {
        working[layer.id] = firstEnabled.id;
        if (!reasonsByLayer.has(layer.id)) {
          reasonsByLayer.set(
            layer.id,
            avail.primaryReason ?? `Adjusted ${layer.shortTitle} for stack compatibility`,
          );
        }
        changed = true;
      }
    }

    if (!changed) break;
  }
}

function buildAutoAdjustedNotices(
  config: StackConfiguratorDefinition,
  before: Record<string, string>,
  after: Record<string, string>,
  targetLayerId: string,
  reasonsByLayer: Map<string, string>,
): AutoAdjustedNotice[] {
  const { sortedLayers, optionByLayerAndId } = buildLayerIndex(config);
  const notices: AutoAdjustedNotice[] = [];

  for (const layer of sortedLayers) {
    if (layer.id === targetLayerId) continue;
    const fromOptionId = before[layer.id];
    const toOptionId = after[layer.id];
    if (!fromOptionId || !toOptionId || fromOptionId === toOptionId) continue;

    const optMap = optionByLayerAndId.get(layer.id);
    const fromOpt = optMap?.get(fromOptionId);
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
    });
  }

  return notices;
}

export function applyStackSelectionChange(
  config: StackConfiguratorDefinition,
  selection: Record<string, string>,
  layerId: string,
  optionId: string,
): StackSelectionChangeResult {
  const baseSelection = normalizeSelection(config, selection);
  const { optionByLayerAndId } = buildLayerIndex(config);

  if (!optionByLayerAndId.get(layerId)?.has(optionId)) {
    return {
      selection: baseSelection,
      autoAdjusted: [],
      matchedPresetId: findMatchingPresetId(config, baseSelection),
    };
  }

  const availability = computeDirectAvailability(config, baseSelection, layerId, optionId);
  if (!availability.enabled) {
    return {
      selection: baseSelection,
      autoAdjusted: [],
      matchedPresetId: findMatchingPresetId(config, baseSelection),
    };
  }

  const working: Record<string, string> = {
    ...baseSelection,
    [layerId]: optionId,
  };
  const reasonsByLayer = new Map<string, string>();
  const pinnedLayerIds = new Set<string>([layerId]);

  runFixedPointAutoAdjust(config, working, pinnedLayerIds, reasonsByLayer);

  return {
    selection: working,
    autoAdjusted: buildAutoAdjustedNotices(
      config,
      baseSelection,
      working,
      layerId,
      reasonsByLayer,
    ),
    matchedPresetId: findMatchingPresetId(config, working),
  };
}

export function reconcileAndSelectOption(
  config: StackConfiguratorDefinition,
  selection: Record<string, string>,
  layerId: string,
  optionId: string,
): StackSelectionChangeResult {
  const baseSelection = normalizeSelection(config, selection);
  const { optionByLayerAndId } = buildLayerIndex(config);

  if (!optionByLayerAndId.get(layerId)?.has(optionId)) {
    return {
      selection: baseSelection,
      autoAdjusted: [],
      matchedPresetId: findMatchingPresetId(config, baseSelection),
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
      matchedPresetId: findMatchingPresetId(config, baseSelection),
    };
  }

  const working: Record<string, string> = { ...baseSelection };
  const reasonsByLayer = new Map<string, string>();
  const pinnedLayerIds = new Set<string>([layerId]);

  for (const [patchLayerId, patchOptionId] of Object.entries(availability.reconcilePatch)) {
    if (patchLayerId === layerId) continue;
    if (!optionByLayerAndId.get(patchLayerId)?.has(patchOptionId)) continue;
    if (working[patchLayerId] !== patchOptionId) {
      working[patchLayerId] = patchOptionId;
      reasonsByLayer.set(
        patchLayerId,
        availability.primaryReason ?? 'Switched to satisfy compatibility requirement',
      );
    }
    pinnedLayerIds.add(patchLayerId);
  }

  working[layerId] = optionId;

  // Fixed-point auto-adjustment for all non-pinned layers
  runFixedPointAutoAdjust(config, working, pinnedLayerIds, reasonsByLayer);

  // If any patched layer (other than target layerId) is still disabled, allow fixed-point pass over it too
  const targetOnlyPin = new Set<string>([layerId]);
  runFixedPointAutoAdjust(config, working, targetOnlyPin, reasonsByLayer);

  // Verify the target option is now genuinely enabled; if not, do not corrupt selection
  const finalCheck = computeDirectAvailability(config, working, layerId, optionId);
  if (!finalCheck.enabled) {
    return {
      selection: baseSelection,
      autoAdjusted: [],
      matchedPresetId: findMatchingPresetId(config, baseSelection),
    };
  }

  return {
    selection: working,
    autoAdjusted: buildAutoAdjustedNotices(
      config,
      baseSelection,
      working,
      layerId,
      reasonsByLayer,
    ),
    matchedPresetId: findMatchingPresetId(config, working),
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

function computeScorecard(selectedOptions: SelectedStackLayerOption[]): StackMetricScores {
  if (selectedOptions.length === 0) {
    return {
      latency: 3,
      iops: 3,
      cpuEfficiency: 3,
      isolation: 3,
      wafEndurance: 3,
    };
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
  selection: Record<string, string>,
  displayMode: StackDisplayMode,
): ResolvedStackProfile {
  const normalizedSelection = normalizeSelection(config, selection);
  const { sortedLayers, optionByLayerAndId } = buildLayerIndex(config);

  const selectedOptions: SelectedStackLayerOption[] = [];
  for (const layer of sortedLayers) {
    const optId = normalizedSelection[layer.id];
    const opt = optionByLayerAndId.get(layer.id)?.get(optId);
    if (opt) {
      selectedOptions.push({ layer, option: opt });
    }
  }

  const matchedPresetId = findMatchingPresetId(config, normalizedSelection);
  const matchedPreset = matchedPresetId
    ? config.presets.find((p) => p.id === matchedPresetId) ?? null
    : null;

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

  if (matchedPreset) {
    for (const flowId of matchedPreset.recommendedFlowIds) {
      addCandidateFlowId(flowId);
    }
  }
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
      activeBusIds,
      bypassedBusIds,
      matchedPreset,
      scorecard,
      recommendedFlowIds: candidateFlowIds,
      flowParamOverrides,
      selectedOptions,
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
      }
    }
  }

  // Expand explicit bypass roots down their subtrees
  const explicitBypassSubtreeReason = new Map<string, string>();
  for (const [rootId, reason] of explicitBypassRootReason.entries()) {
    for (const descId of collectSubtree(rootId, childrenById, entityById)) {
      if (!explicitBypassSubtreeReason.has(descId)) {
        explicitBypassSubtreeReason.set(descId, reason);
      }
    }
  }

  // Expand excludedEntityIds down their subtrees
  const excludedSubtreeReason = new Map<string, string>();
  const excludedReason = 'Outside this stack configuration (visible in Show All mode)';
  for (const excludedId of config.excludedEntityIds ?? []) {
    for (const descId of collectSubtree(excludedId, childrenById, entityById)) {
      if (!excludedSubtreeReason.has(descId)) {
        excludedSubtreeReason.set(descId, excludedReason);
      }
    }
  }

  // Identify entities activated ONLY by unselected options of each layer
  const unselectedOnlyRootReason = new Map<string, string>();
  for (const { layer, option: selectedOpt } of selectedOptions) {
    const alternativesByEntity = new Map<string, Set<string>>();
    for (const otherOpt of layer.options) {
      if (otherOpt.id === selectedOpt.id) continue;
      for (const id of otherOpt.activatesEntityIds) {
        if (!entityById.has(id)) continue;
        if (selectedActivated.has(id) || baseActivated.has(id)) continue;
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
    }
  }

  const unselectedOnlySubtreeReason = new Map<string, string>();
  for (const [rootId, reason] of unselectedOnlyRootReason.entries()) {
    const stack: string[] = [rootId];
    const visited = new Set<string>([rootId]);
    while (stack.length > 0) {
      const current = stack.pop()!;
      if (selectedActivated.has(current) || baseActivated.has(current)) continue;
      if (!unselectedOnlySubtreeReason.has(current)) {
        unselectedOnlySubtreeReason.set(current, reason);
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

  // Partition all non-active entities into bypassedEntityIds with clear reasons
  const bypassedEntityIds = new Set<string>();
  const bypassReasonByEntityId: Record<string, string> = {};
  const defaultBypassReason = 'Not on the active path for the current stack configuration';

  for (const entity of dataset.entities) {
    if (activeEntityIds.has(entity.id)) continue;
    bypassedEntityIds.add(entity.id);
    bypassReasonByEntityId[entity.id] =
      explicitBypassRootReason.get(entity.id) ??
      explicitBypassSubtreeReason.get(entity.id) ??
      excludedSubtreeReason.get(entity.id) ??
      unselectedOnlyRootReason.get(entity.id) ??
      unselectedOnlySubtreeReason.get(entity.id) ??
      defaultBypassReason;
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

  const unselectedOnlyBuses = new Set<string>();
  for (const { layer, option: selectedOpt } of selectedOptions) {
    for (const otherOpt of layer.options) {
      if (otherOpt.id === selectedOpt.id) continue;
      for (const busId of otherOpt.activatesBusIds ?? []) {
        if (!selectedActivatedBuses.has(busId) && !baseBuses.has(busId)) {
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
    activeBusIds,
    bypassedBusIds,
    matchedPreset,
    scorecard,
    recommendedFlowIds,
    flowParamOverrides,
    selectedOptions,
    activeEntityCount: activeEntityIds.size,
    bypassedEntityCount: bypassedEntityIds.size,
    activeBusCount: activeBusIds.size,
    bypassedBusCount: bypassedBusIds.size,
  };
}
