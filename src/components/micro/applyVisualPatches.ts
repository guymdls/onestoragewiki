import {
  BitfieldEntry,
  BitfieldStripVisual,
  CellMatrixVisual,
  Entity,
  Flow,
  FlowStep,
  MappingTableVisual,
  RingBufferVisual,
  StateVisual,
  StateVisualPatch,
} from '../../schema/atlas';

export interface ResolvedEntityStateVisual {
  visual: StateVisual | null;
  activePatchSummary?: string;
  isPatchedThisStep: boolean;
}

function cloneVisual(visual: StateVisual): StateVisual {
  switch (visual.kind) {
    case 'CellMatrix':
      return {
        ...visual,
        legend: visual.legend.map((l) => ({ ...l })),
        cells: visual.cells.map((c) => ({ ...c })),
      };
    case 'RingBuffer':
      return {
        ...visual,
        pointers: visual.pointers.map((p) => ({ ...p })),
        slots: visual.slots.map((s) => ({ ...s })),
      };
    case 'BitfieldStrip':
      return {
        ...visual,
        fields: visual.fields.map((f) => ({
          ...f,
          enumOptions: f.enumOptions?.map((o) => ({ ...o })),
        })),
      };
    case 'MappingTable':
      return {
        ...visual,
        entries: visual.entries.map((e) => ({ ...e })),
      };
  }
}

function clearMutatedFlags(visual: StateVisual): void {
  switch (visual.kind) {
    case 'CellMatrix':
      for (const cell of visual.cells) cell.mutated = false;
      break;
    case 'RingBuffer':
      for (const slot of visual.slots) slot.mutated = false;
      break;
    case 'BitfieldStrip':
      for (const field of visual.fields) field.mutated = false;
      break;
    case 'MappingTable':
      for (const entry of visual.entries) entry.mutated = false;
      break;
  }
}

export function isStepVisible(
  step: FlowStep,
  flow: Flow,
  activeTriggerPath?: string | null,
  paramValues?: Record<string, string | boolean>,
): boolean {
  if (
    activeTriggerPath &&
    step.whenTriggerPaths &&
    step.whenTriggerPaths.length > 0 &&
    !step.whenTriggerPaths.includes(activeTriggerPath)
  ) {
    return false;
  }

  if (step.whenParams) {
    for (const [key, expected] of Object.entries(step.whenParams)) {
      const provided = paramValues && key in paramValues ? paramValues[key] : undefined;
      const fallback = flow.parameters.find((p) => p.id === key)?.defaultValue;
      const effective = provided !== undefined ? provided : fallback;
      if (effective !== undefined && effective !== expected) {
        return false;
      }
    }
  }

  return true;
}

function applyPatchToVisual(
  current: StateVisual | null,
  patch: StateVisualPatch,
  isCurrentStep: boolean,
): StateVisual | null {
  if (patch.visualOverride) {
    const next = cloneVisual(patch.visualOverride);
    if (!isCurrentStep) {
      clearMutatedFlags(next);
    }
    return next;
  }

  if (!current || current.kind !== patch.kind) {
    return current;
  }

  switch (current.kind) {
    case 'CellMatrix': {
      const visual = current as CellMatrixVisual;
      if (patch.cellUpdates) {
        const byId = new Map(visual.cells.map((c) => [c.id, c]));
        for (const upd of patch.cellUpdates) {
          const cell = byId.get(upd.cellId);
          if (!cell) continue;
          if (upd.state !== undefined) cell.state = upd.state;
          if (upd.label !== undefined) cell.label = upd.label;
          if (upd.hex !== undefined) cell.hex = upd.hex;
          if (upd.tooltip !== undefined) cell.tooltip = upd.tooltip;
          cell.mutated = isCurrentStep ? (upd.mutated ?? true) : false;
        }
      }
      return visual;
    }

    case 'RingBuffer': {
      const visual = current as RingBufferVisual;
      if (patch.pointerUpdates) {
        const byId = new Map(visual.pointers.map((p) => [p.id, p]));
        for (const upd of patch.pointerUpdates) {
          const ptr = byId.get(upd.pointerId);
          if (ptr) {
            ptr.index = upd.index;
          }
        }
      }
      if (patch.slotUpdates) {
        const byIdx = new Map(visual.slots.map((s) => [s.index, s]));
        for (const upd of patch.slotUpdates) {
          const existing = byIdx.get(upd.index);
          if (existing) {
            if (upd.label !== undefined) existing.label = upd.label;
            if (upd.hex !== undefined) existing.hex = upd.hex;
            if (upd.state !== undefined) existing.state = upd.state;
            if (upd.meta !== undefined) existing.meta = upd.meta;
            existing.mutated = isCurrentStep ? (upd.mutated ?? true) : false;
          } else {
            const created = {
              index: upd.index,
              id: `slot-${upd.index}`,
              label: upd.label ?? `Slot ${upd.index}`,
              hex: upd.hex,
              state: upd.state ?? ('free' as const),
              meta: upd.meta,
              mutated: isCurrentStep ? (upd.mutated ?? true) : false,
            };
            visual.slots.push(created);
            byIdx.set(upd.index, created);
          }
        }
        visual.slots.sort((a, b) => a.index - b.index);
      }
      return visual;
    }

    case 'BitfieldStrip': {
      const visual = current as BitfieldStripVisual;
      if (patch.bitfieldUpdates) {
        const byId = new Map(visual.fields.map((f) => [f.id, f]));
        for (const upd of patch.bitfieldUpdates) {
          const field = byId.get(upd.fieldId);
          if (!field) continue;
          if (upd.valueHex !== undefined) field.valueHex = upd.valueHex;
          if (upd.valueBin !== undefined) field.valueBin = upd.valueBin;
          if (upd.description !== undefined) field.description = upd.description;
          field.mutated = isCurrentStep ? (upd.mutated ?? true) : false;
        }
      }
      return visual;
    }

    case 'MappingTable': {
      const visual = current as MappingTableVisual;
      if (patch.mappingUpdates) {
        const byId = new Map(visual.entries.map((e) => [e.id, e]));
        for (const upd of patch.mappingUpdates) {
          const entry = byId.get(upd.entryId);
          if (!entry) continue;
          if (upd.targetValue !== undefined) entry.targetValue = upd.targetValue;
          if (upd.targetHex !== undefined) entry.targetHex = upd.targetHex;
          if (upd.meta !== undefined) entry.meta = upd.meta;
          if (upd.status !== undefined) entry.status = upd.status;
          entry.mutated = isCurrentStep ? (upd.mutated ?? true) : false;
        }
      }
      return visual;
    }
  }
}

function hexToBinaryPadded(hex: string, bitCount: number): string | undefined {
  const cleaned = hex.trim().replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]+$/.test(cleaned)) return undefined;
  try {
    const val = BigInt(`0x${cleaned}`);
    return val.toString(2).padStart(bitCount, '0');
  } catch {
    return undefined;
  }
}

function applyParamValuesToBitfield(
  visual: BitfieldStripVisual,
  paramValues?: Record<string, string | boolean>,
): void {
  if (!paramValues) return;

  for (const field of visual.fields) {
    if (!field.interactiveParamId) continue;
    if (!(field.interactiveParamId in paramValues)) continue;

    const rawValue = paramValues[field.interactiveParamId];
    const bitCount = Math.max(1, field.msb - field.lsb + 1);

    if (field.enumOptions && field.enumOptions.length > 0) {
      const matched = field.enumOptions.find((opt) => opt.value === String(rawValue));
      if (matched) {
        field.valueHex = matched.hex;
        const bin = hexToBinaryPadded(matched.hex, bitCount);
        if (bin) field.valueBin = bin;
      }
      continue;
    }

    applyScalarParamToField(field, rawValue, bitCount);
  }
}

function applyScalarParamToField(
  field: BitfieldEntry,
  rawValue: string | boolean,
  bitCount: number,
): void {
  if (typeof rawValue === 'boolean') {
    const num = rawValue ? 1 : 0;
    const hexDigits = Math.max(1, Math.ceil(bitCount / 4));
    field.valueHex = `0x${num.toString(16).toUpperCase().padStart(hexDigits, '0')}`;
    field.valueBin = num.toString(2).padStart(bitCount, '0');
    return;
  }

  const trimmed = rawValue.trim();
  if (/^0x[0-9a-fA-F]+$/i.test(trimmed)) {
    field.valueHex = trimmed;
    const bin = hexToBinaryPadded(trimmed, bitCount);
    if (bin) field.valueBin = bin;
    return;
  }

  if (/^[01]+$/.test(trimmed)) {
    const num = BigInt(`0b${trimmed}`);
    const hexDigits = Math.max(1, Math.ceil(bitCount / 4));
    field.valueHex = `0x${num.toString(16).toUpperCase().padStart(hexDigits, '0')}`;
    field.valueBin = num.toString(2).padStart(bitCount, '0');
    return;
  }

  if (/^\d+$/.test(trimmed)) {
    const num = BigInt(trimmed);
    const hexDigits = Math.max(1, Math.ceil(bitCount / 4));
    field.valueHex = `0x${num.toString(16).toUpperCase().padStart(hexDigits, '0')}`;
    field.valueBin = num.toString(2).padStart(bitCount, '0');
  }
}

/**
 * Resolves the active StateVisual for an entity at a given flow step index,
 * cumulatively applying visible patches from steps 0..stepIndex, marking
 * `mutated: true` solely for mutations introduced on the current stepIndex,
 * and projecting live interactive `paramValues` onto BitfieldStrip fields.
 */
export function resolveEntityStateVisual(
  entity: Entity | null | undefined,
  flow: Flow | null | undefined,
  stepIndex: number,
  paramValues?: Record<string, string | boolean>,
  activeTriggerPath?: string | null,
): ResolvedEntityStateVisual {
  if (!entity) {
    return { visual: null, isPatchedThisStep: false };
  }

  let currentVisual: StateVisual | null = entity.defaultStateVisual
    ? cloneVisual(entity.defaultStateVisual)
    : null;

  if (currentVisual) {
    clearMutatedFlags(currentVisual);
  }

  let isPatchedThisStep = false;
  const activeSummaries: string[] = [];

  if (flow && flow.steps.length > 0 && stepIndex >= 0) {
    const clampedEnd = Math.min(stepIndex, flow.steps.length - 1);

    for (let i = 0; i <= clampedEnd; i++) {
      const step = flow.steps[i];
      if (!isStepVisible(step, flow, activeTriggerPath, paramValues)) {
        continue;
      }

      const isCurrentStep = i === clampedEnd && stepIndex < flow.steps.length;
      if (isCurrentStep && currentVisual) {
        clearMutatedFlags(currentVisual);
      }

      for (const patch of step.stateVisualPatches) {
        if (patch.targetEntityId !== entity.id) continue;
        currentVisual = applyPatchToVisual(currentVisual, patch, isCurrentStep);
        if (isCurrentStep) {
          isPatchedThisStep = true;
          if (patch.summary.trim().length > 0) {
            activeSummaries.push(patch.summary.trim());
          }
        }
      }
    }
  }

  if (currentVisual && currentVisual.kind === 'BitfieldStrip') {
    applyParamValuesToBitfield(currentVisual, paramValues);
  }

  return {
    visual: currentVisual,
    activePatchSummary: activeSummaries.length > 0 ? activeSummaries.join(' • ') : undefined,
    isPatchedThisStep,
  };
}
