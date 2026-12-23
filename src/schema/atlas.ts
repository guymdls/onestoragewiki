import { z } from 'zod';

const nonEmptyString = z.string().trim().min(1, 'Must be a non-empty string');

export const PlaneIdValues = [
  'in-band-data',
  'control-admin',
  'oob-management',
  'security-crypto',
  'mutation-fault',
] as const;

export type PlaneId = (typeof PlaneIdValues)[number];
export const PlaneIdSchema = z.enum(PlaneIdValues);

export const RequirementLevelValues = [
  'mandatory',
  'optional',
  'conditional',
  'prohibited',
  'informative',
  'recommended',
] as const;

export type RequirementLevel = (typeof RequirementLevelValues)[number];
export const RequirementLevelSchema = z.enum(RequirementLevelValues);

export interface SpecFieldOrRegister {
  name: string;
  offset?: string;
  bits?: string;
  size?: string;
  access?: string;
  value?: string;
  description: string;
}

export const SpecFieldOrRegisterSchema: z.ZodType<SpecFieldOrRegister> = z.object({
  name: nonEmptyString,
  offset: z.string().optional(),
  bits: z.string().optional(),
  size: z.string().optional(),
  access: z.string().optional(),
  value: z.string().optional(),
  description: z.string(),
});

export interface SpecOverlay {
  specName: string;
  sectionRef: string;
  requirementLevel: RequirementLevel;
  fieldsOrRegisters: SpecFieldOrRegister[];
  notes: string;
  sourceCitation: string;
}

export const SpecOverlaySchema: z.ZodType<SpecOverlay> = z.object({
  specName: nonEmptyString,
  sectionRef: nonEmptyString,
  requirementLevel: RequirementLevelSchema,
  fieldsOrRegisters: z.array(SpecFieldOrRegisterSchema),
  notes: z.string(),
  sourceCitation: nonEmptyString,
});

export const StateVisualKindValues = [
  'CellMatrix',
  'RingBuffer',
  'BitfieldStrip',
  'MappingTable',
] as const;

export type StateVisualKind = (typeof StateVisualKindValues)[number];
export const StateVisualKindSchema = z.enum(StateVisualKindValues);

export interface CellMatrixLegendItem {
  state: string;
  label: string;
  color: string;
}

export interface CellMatrixCell {
  id: string;
  row: number;
  col: number;
  label: string;
  hex?: string;
  state: string;
  tooltip?: string;
  mutated?: boolean;
}

export interface CellMatrixVisual {
  kind: 'CellMatrix';
  title: string;
  subtitle?: string;
  columns: number;
  rows: number;
  legend: CellMatrixLegendItem[];
  cells: CellMatrixCell[];
}

export const CellMatrixSchema = z.object({
  kind: z.literal('CellMatrix'),
  title: nonEmptyString,
  subtitle: z.string().optional(),
  columns: z.number().int().positive(),
  rows: z.number().int().positive(),
  legend: z.array(
    z.object({
      state: nonEmptyString,
      label: nonEmptyString,
      color: nonEmptyString,
    }),
  ),
  cells: z.array(
    z.object({
      id: nonEmptyString,
      row: z.number().int().nonnegative(),
      col: z.number().int().nonnegative(),
      label: z.string(),
      hex: z.string().optional(),
      state: nonEmptyString,
      tooltip: z.string().optional(),
      mutated: z.boolean().optional(),
    }),
  ),
});

export const RingBufferSlotStateValues = [
  'free',
  'queued',
  'active',
  'completed',
  'error',
  'reserved',
] as const;

export type RingBufferSlotState = (typeof RingBufferSlotStateValues)[number];
export const RingBufferSlotStateSchema = z.enum(RingBufferSlotStateValues);

export interface RingBufferPointer {
  id: string;
  label: string;
  index: number;
  color: string;
}

export interface RingBufferSlot {
  index: number;
  id: string;
  label: string;
  hex?: string;
  state: RingBufferSlotState;
  meta?: string;
  mutated?: boolean;
}

export interface RingBufferVisual {
  kind: 'RingBuffer';
  title: string;
  subtitle?: string;
  capacity: number;
  circular?: boolean;
  pointers: RingBufferPointer[];
  slots: RingBufferSlot[];
}

export const RingBufferSchema = z.object({
  kind: z.literal('RingBuffer'),
  title: nonEmptyString,
  subtitle: z.string().optional(),
  capacity: z.number().int().positive(),
  circular: z.boolean().optional(),
  pointers: z.array(
    z.object({
      id: nonEmptyString,
      label: nonEmptyString,
      index: z.number().int().nonnegative(),
      color: nonEmptyString,
    }),
  ),
  slots: z.array(
    z.object({
      index: z.number().int().nonnegative(),
      id: nonEmptyString,
      label: z.string(),
      hex: z.string().optional(),
      state: RingBufferSlotStateSchema,
      meta: z.string().optional(),
      mutated: z.boolean().optional(),
    }),
  ),
});

export interface BitfieldEnumOption {
  label: string;
  value: string;
  hex: string;
  notes?: string;
}

export interface BitfieldEntry {
  id: string;
  name: string;
  msb: number;
  lsb: number;
  valueHex: string;
  valueBin?: string;
  description: string;
  interactiveParamId?: string;
  enumOptions?: BitfieldEnumOption[];
  mutated?: boolean;
}

export interface BitfieldStripVisual {
  kind: 'BitfieldStrip';
  title: string;
  subtitle?: string;
  bitWidth: number;
  fields: BitfieldEntry[];
}

export const BitfieldStripSchema = z.object({
  kind: z.literal('BitfieldStrip'),
  title: nonEmptyString,
  subtitle: z.string().optional(),
  bitWidth: z.number().int().positive(),
  fields: z.array(
    z.object({
      id: nonEmptyString,
      name: nonEmptyString,
      msb: z.number().int().nonnegative(),
      lsb: z.number().int().nonnegative(),
      valueHex: z.string(),
      valueBin: z.string().optional(),
      description: z.string(),
      interactiveParamId: z.string().optional(),
      enumOptions: z
        .array(
          z.object({
            label: nonEmptyString,
            value: z.string(),
            hex: z.string(),
            notes: z.string().optional(),
          }),
        )
        .optional(),
      mutated: z.boolean().optional(),
    }),
  ),
});

export const MappingEntryStatusValues = [
  'valid',
  'invalidated',
  'remapped',
  'hit',
  'miss',
  'pending',
] as const;

export type MappingEntryStatus = (typeof MappingEntryStatusValues)[number];
export const MappingEntryStatusSchema = z.enum(MappingEntryStatusValues);

export interface MappingTableEntry {
  id: string;
  sourceKey: string;
  sourceHex?: string;
  targetValue: string;
  targetHex?: string;
  meta?: string;
  status: MappingEntryStatus;
  mutated?: boolean;
}

export interface MappingTableVisual {
  kind: 'MappingTable';
  title: string;
  subtitle?: string;
  sourceColumnLabel: string;
  targetColumnLabel: string;
  metaColumnLabel?: string;
  entries: MappingTableEntry[];
}

export const MappingTableSchema = z.object({
  kind: z.literal('MappingTable'),
  title: nonEmptyString,
  subtitle: z.string().optional(),
  sourceColumnLabel: nonEmptyString,
  targetColumnLabel: nonEmptyString,
  metaColumnLabel: z.string().optional(),
  entries: z.array(
    z.object({
      id: nonEmptyString,
      sourceKey: z.string(),
      sourceHex: z.string().optional(),
      targetValue: z.string(),
      targetHex: z.string().optional(),
      meta: z.string().optional(),
      status: MappingEntryStatusSchema,
      mutated: z.boolean().optional(),
    }),
  ),
});

export type StateVisual =
  | CellMatrixVisual
  | RingBufferVisual
  | BitfieldStripVisual
  | MappingTableVisual;

export const StateVisualSchema = z.discriminatedUnion('kind', [
  CellMatrixSchema,
  RingBufferSchema,
  BitfieldStripSchema,
  MappingTableSchema,
]);

export interface StateVisualPatch {
  targetEntityId: string;
  kind: StateVisualKind;
  summary: string;
  cellUpdates?: Array<{
    cellId: string;
    state?: string;
    label?: string;
    hex?: string;
    tooltip?: string;
    mutated?: boolean;
  }>;
  pointerUpdates?: Array<{
    pointerId: string;
    index: number;
  }>;
  slotUpdates?: Array<{
    index: number;
    label?: string;
    hex?: string;
    state?: RingBufferSlotState;
    meta?: string;
    mutated?: boolean;
  }>;
  bitfieldUpdates?: Array<{
    fieldId: string;
    valueHex?: string;
    valueBin?: string;
    description?: string;
    mutated?: boolean;
  }>;
  mappingUpdates?: Array<{
    entryId: string;
    targetValue?: string;
    targetHex?: string;
    meta?: string;
    status?: MappingEntryStatus;
    mutated?: boolean;
  }>;
  visualOverride?: StateVisual;
}

export const StateVisualPatchSchema: z.ZodType<StateVisualPatch> = z.object({
  targetEntityId: nonEmptyString,
  kind: StateVisualKindSchema,
  summary: z.string(),
  cellUpdates: z
    .array(
      z.object({
        cellId: nonEmptyString,
        state: z.string().optional(),
        label: z.string().optional(),
        hex: z.string().optional(),
        tooltip: z.string().optional(),
        mutated: z.boolean().optional(),
      }),
    )
    .optional(),
  pointerUpdates: z
    .array(
      z.object({
        pointerId: nonEmptyString,
        index: z.number().int().nonnegative(),
      }),
    )
    .optional(),
  slotUpdates: z
    .array(
      z.object({
        index: z.number().int().nonnegative(),
        label: z.string().optional(),
        hex: z.string().optional(),
        state: RingBufferSlotStateSchema.optional(),
        meta: z.string().optional(),
        mutated: z.boolean().optional(),
      }),
    )
    .optional(),
  bitfieldUpdates: z
    .array(
      z.object({
        fieldId: nonEmptyString,
        valueHex: z.string().optional(),
        valueBin: z.string().optional(),
        description: z.string().optional(),
        mutated: z.boolean().optional(),
      }),
    )
    .optional(),
  mappingUpdates: z
    .array(
      z.object({
        entryId: nonEmptyString,
        targetValue: z.string().optional(),
        targetHex: z.string().optional(),
        meta: z.string().optional(),
        status: MappingEntryStatusSchema.optional(),
        mutated: z.boolean().optional(),
      }),
    )
    .optional(),
  visualOverride: StateVisualSchema.optional(),
});

export interface EntitySpecItem {
  label: string;
  value: string;
}

export const EntitySpecItemSchema: z.ZodType<EntitySpecItem> = z.object({
  label: nonEmptyString,
  value: nonEmptyString,
});

export const ArchitecturalLayerKindValues = [
  'physical-chassis',
  'physical-interconnect',
  'software-plane',
  'protocol-plane',
  'logical-plane',
  'compliance-plane',
] as const;

export type ArchitecturalLayerKind = (typeof ArchitecturalLayerKindValues)[number];
export const ArchitecturalLayerKindSchema = z.enum(ArchitecturalLayerKindValues);

export interface Entity {
  id: string;
  name: string;
  shortLabel: string;
  category: string;
  planeTags: PlaneId[];
  parentId: string | null;
  zoneColor: string;
  iconType: string;
  summary: string;
  deepDetails: string;
  specs?: EntitySpecItem[];
  layoutTier?: number;
  layerKind?: ArchitecturalLayerKind;
  elevationTier?: 0 | 1 | 2;
  physicalAnchorIds?: string[];
  /**
   * Generic 3D isometric hardware sculpture token (e.g. 'cpu-socket' | 'gpu-accelerator' |
   * 'dram-dimm' | 'root-complex' | 'switch-fabric' | 'controller-asic' | 'nand-3d-stack' |
   * 'hbf-cube' | 'capacitor-pmic' | 'queue-ring' | 'register-bank' | 'security-hsm' |
   * 'bmc-module' | 'connector-phy' | 'software-stack').
   */
  visualArchetype?: string;
  defaultStateVisual?: StateVisual;
  specOverlays: SpecOverlay[];
  sourceCitation: string;
}

export const EntitySchema: z.ZodType<Entity> = z.object({
  id: nonEmptyString,
  name: nonEmptyString,
  shortLabel: nonEmptyString,
  category: nonEmptyString,
  planeTags: z.array(PlaneIdSchema),
  parentId: nonEmptyString.nullable(),
  zoneColor: nonEmptyString,
  iconType: nonEmptyString,
  summary: z.string(),
  deepDetails: z.string(),
  specs: z.array(EntitySpecItemSchema).optional(),
  layoutTier: z.number().int().min(0).max(8).optional(),
  layerKind: ArchitecturalLayerKindSchema.optional(),
  elevationTier: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
  physicalAnchorIds: z.array(nonEmptyString).optional(),
  visualArchetype: z.string().trim().min(1).optional(),
  defaultStateVisual: StateVisualSchema.optional(),
  specOverlays: z.array(SpecOverlaySchema),
  sourceCitation: nonEmptyString,
});

export const InterconnectMediumValues = [
  'serdes-lanes',
  'memory-bus',
  'die-interposer',
  'on-die-crossbar',
  'flash-channel',
  'sideband-oob',
  'software-ipc',
] as const;

export type InterconnectMedium = (typeof InterconnectMediumValues)[number];
export const InterconnectMediumSchema = z.enum(InterconnectMediumValues);

export interface BusLink {
  id: string;
  fromEntityId: string;
  toEntityId: string;
  plane: PlaneId;
  label: string;
  protocolLayers: string[];
  interconnectType?: string;
  bandwidth?: string;
  lanesOrWidth?: string;
  medium?: InterconnectMedium;
  summary: string;
  specOverlays: SpecOverlay[];
  sourceCitation: string;
}

export const BusLinkSchema: z.ZodType<BusLink> = z.object({
  id: nonEmptyString,
  fromEntityId: nonEmptyString,
  toEntityId: nonEmptyString,
  plane: PlaneIdSchema,
  label: nonEmptyString,
  protocolLayers: z.array(z.string()),
  interconnectType: nonEmptyString.optional(),
  bandwidth: nonEmptyString.optional(),
  lanesOrWidth: nonEmptyString.optional(),
  medium: InterconnectMediumSchema.optional(),
  summary: z.string(),
  specOverlays: z.array(SpecOverlaySchema),
  sourceCitation: nonEmptyString,
});

export interface FlowParameterOption {
  value: string;
  label: string;
  description?: string;
}

export interface FlowParameter {
  id: string;
  label: string;
  type: 'boolean' | 'enum';
  defaultValue: string | boolean;
  options?: FlowParameterOption[];
}

export const FlowParameterSchema: z.ZodType<FlowParameter> = z.object({
  id: nonEmptyString,
  label: nonEmptyString,
  type: z.enum(['boolean', 'enum']),
  defaultValue: z.union([z.string(), z.boolean()]),
  options: z
    .array(
      z.object({
        value: z.string(),
        label: nonEmptyString,
        description: z.string().optional(),
      }),
    )
    .optional(),
});

export interface FlowBranch {
  label: string;
  condition: string;
  targetStepId: string;
}

export interface FlowStep {
  id: string;
  title: string;
  explanation: string;
  focusEntityId: string;
  activeEntityIds: string[];
  activeLinkIds: string[];
  stateVisualPatches: StateVisualPatch[];
  branches: FlowBranch[];
  whenTriggerPaths?: string[];
  whenParams?: Record<string, string | boolean>;
  specOverlays: SpecOverlay[];
  sourceCitation: string;
}

export const FlowStepSchema: z.ZodType<FlowStep> = z.object({
  id: nonEmptyString,
  title: nonEmptyString,
  explanation: z.string(),
  focusEntityId: nonEmptyString,
  activeEntityIds: z.array(nonEmptyString),
  activeLinkIds: z.array(nonEmptyString),
  stateVisualPatches: z.array(StateVisualPatchSchema),
  branches: z.array(
    z.object({
      label: nonEmptyString,
      condition: z.string(),
      targetStepId: nonEmptyString,
    }),
  ),
  whenTriggerPaths: z.array(z.string()).optional(),
  whenParams: z.record(z.string(), z.union([z.string(), z.boolean()])).optional(),
  specOverlays: z.array(SpecOverlaySchema),
  sourceCitation: nonEmptyString,
});

export interface Flow {
  id: string;
  title: string;
  domain: string;
  summary: string;
  triggerPaths: string[];
  parameters: FlowParameter[];
  steps: FlowStep[];
  sourceCitation: string;
}

export const FlowSchema: z.ZodType<Flow> = z.object({
  id: nonEmptyString,
  title: nonEmptyString,
  domain: nonEmptyString,
  summary: z.string(),
  triggerPaths: z.array(z.string()),
  parameters: z.array(FlowParameterSchema),
  steps: z.array(FlowStepSchema),
  sourceCitation: nonEmptyString,
});

export const GlossaryTermKindValues = [
  'requirement-id',
  'register-field',
  'command-log',
  'protocol-concept',
] as const;

export type GlossaryTermKind = (typeof GlossaryTermKindValues)[number];
export const GlossaryTermKindSchema = z.enum(GlossaryTermKindValues);

export interface GlossaryTerm {
  id: string;
  term: string;
  aliases?: string[];
  prefixPattern?: string;
  kind: GlossaryTermKind;
  fullName: string;
  meaning: string;
  bitsOrValues?: string;
  specName: string;
  sectionRef?: string;
  sourceCitation: string;
  relatedEntityIds?: string[];
}

const kebabCaseId = nonEmptyString.regex(
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  'Must be a kebab-case identifier (lowercase alphanumeric segments separated by hyphens)',
);

const uppercasePrefixPattern = nonEmptyString.regex(
  /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*$/,
  'Must be an uppercase family prefix (e.g. "EREC", "SMART", "DSSD-AEN")',
);

export const GlossaryTermSchema: z.ZodType<GlossaryTerm> = z
  .object({
    id: kebabCaseId,
    term: nonEmptyString,
    aliases: z.array(nonEmptyString).optional(),
    prefixPattern: uppercasePrefixPattern.optional(),
    kind: GlossaryTermKindSchema,
    fullName: nonEmptyString,
    meaning: nonEmptyString,
    bitsOrValues: z.string().optional(),
    specName: nonEmptyString,
    sectionRef: z.string().optional(),
    sourceCitation: nonEmptyString,
    relatedEntityIds: z.array(nonEmptyString).optional(),
  })
  .strict()
  .superRefine((entry, ctx) => {
    if (entry.prefixPattern && /-\d+$/.test(entry.term.trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['prefixPattern'],
        message: `Glossary term "${entry.id}" ("${entry.term}") is a numbered entry ending in "-<digits>" and must not declare prefixPattern "${entry.prefixPattern}"; move prefixPattern onto a family-level entry`,
      });
    }
  });

export const StackDisplayModeValues = ['all', 'dim-bypassed', 'hide-bypassed'] as const;
export type StackDisplayMode = (typeof StackDisplayModeValues)[number];
export const StackDisplayModeSchema = z.enum(StackDisplayModeValues);

export const StackPresetDisplayModeValues = ['dim-bypassed', 'hide-bypassed'] as const;
export type StackPresetDisplayMode = (typeof StackPresetDisplayModeValues)[number];
export const StackPresetDisplayModeSchema = z.enum(StackPresetDisplayModeValues);

export const StackLayerGroupValues = [
  'host-sw',
  'host-hw',
  'interconnect',
  'nvme-protocol',
  'ssd-media',
] as const;
export type StackLayerGroup = (typeof StackLayerGroupValues)[number];
export const StackLayerGroupSchema = z.enum(StackLayerGroupValues);

export interface StackMetricScores {
  latency: number;
  iops: number;
  cpuEfficiency: number;
  isolation: number;
  wafEndurance: number;
}

const stackMetricScore = z.number().int().min(1).max(5);

export const StackMetricScoresSchema: z.ZodType<StackMetricScores> = z
  .object({
    latency: stackMetricScore,
    iops: stackMetricScore,
    cpuEfficiency: stackMetricScore,
    isolation: stackMetricScore,
    wafEndurance: stackMetricScore,
  })
  .strict();

export type StackConstraintClause = Record<string, string[]>;

export const StackConstraintClauseSchema: z.ZodType<StackConstraintClause> = z
  .record(kebabCaseId, z.array(kebabCaseId).min(1))
  .refine(
    (clause) => Object.keys(clause).length > 0,
    'StackConstraintClause must reference at least one layerId',
  );

export interface StackConstraintRule {
  when: StackConstraintClause;
  reason: string;
  reconcileTo?: Record<string, string>;
}

export const StackConstraintRuleSchema: z.ZodType<StackConstraintRule> = z
  .object({
    when: StackConstraintClauseSchema,
    reason: nonEmptyString,
    reconcileTo: z.record(kebabCaseId, kebabCaseId).optional(),
  })
  .strict();

export interface StackOption {
  id: string;
  label: string;
  shortLabel: string;
  tagline: string;
  pros: string[];
  cons: string[];
  tradeoffNote: string;
  impactTags: string[];
  metrics: StackMetricScores;
  activatesEntityIds: string[];
  bypassesEntityIds?: string[];
  bypassReason?: string;
  activatesBusIds?: string[];
  bypassesBusIds?: string[];
  recommendedFlowIds?: string[];
  flowParamOverrides?: Record<string, Record<string, string | boolean>>;
  disabledWhen?: StackConstraintRule[];
  sourceCitation: string;
}

export const StackOptionSchema: z.ZodType<StackOption> = z
  .object({
    id: kebabCaseId,
    label: nonEmptyString,
    shortLabel: nonEmptyString,
    tagline: nonEmptyString,
    pros: z.array(nonEmptyString).min(1),
    cons: z.array(nonEmptyString).min(1),
    tradeoffNote: nonEmptyString,
    impactTags: z.array(nonEmptyString).min(1),
    metrics: StackMetricScoresSchema,
    activatesEntityIds: z.array(nonEmptyString),
    bypassesEntityIds: z.array(nonEmptyString).optional(),
    bypassReason: nonEmptyString.optional(),
    activatesBusIds: z.array(nonEmptyString).optional(),
    bypassesBusIds: z.array(nonEmptyString).optional(),
    recommendedFlowIds: z.array(nonEmptyString).optional(),
    flowParamOverrides: z
      .record(nonEmptyString, z.record(nonEmptyString, z.union([z.string(), z.boolean()])))
      .optional(),
    disabledWhen: z.array(StackConstraintRuleSchema).optional(),
    sourceCitation: nonEmptyString,
  })
  .strict();

export interface StackLayerDefinition {
  id: string;
  order: number;
  title: string;
  shortTitle: string;
  layerGroup: StackLayerGroup;
  summary: string;
  defaultOptionId: string;
  options: StackOption[];
}

export const StackLayerDefinitionSchema: z.ZodType<StackLayerDefinition> = z
  .object({
    id: kebabCaseId,
    order: z.number().int().positive(),
    title: nonEmptyString,
    shortTitle: nonEmptyString,
    layerGroup: StackLayerGroupSchema,
    summary: nonEmptyString,
    defaultOptionId: kebabCaseId,
    options: z.array(StackOptionSchema).min(1),
  })
  .strict();

export interface StackPreset {
  id: string;
  name: string;
  shortName: string;
  badge: string;
  tagline: string;
  workloadSummary: string;
  highlights: string[];
  selection: Record<string, string>;
  recommendedFlowIds: string[];
  defaultDisplayMode: StackPresetDisplayMode;
}

export const StackPresetSchema: z.ZodType<StackPreset> = z
  .object({
    id: kebabCaseId,
    name: nonEmptyString,
    shortName: nonEmptyString,
    badge: nonEmptyString,
    tagline: nonEmptyString,
    workloadSummary: nonEmptyString,
    highlights: z.array(nonEmptyString).min(1),
    selection: z.record(kebabCaseId, kebabCaseId),
    recommendedFlowIds: z.array(nonEmptyString),
    defaultDisplayMode: StackPresetDisplayModeSchema,
  })
  .strict();

export interface StackConfiguratorDefinition {
  layers: StackLayerDefinition[];
  presets: StackPreset[];
  baseActiveEntityIds: string[];
  baseActiveBusIds: string[];
  excludedEntityIds?: string[];
}

export const StackConfiguratorDefinitionSchema: z.ZodType<StackConfiguratorDefinition> = z
  .object({
    layers: z.array(StackLayerDefinitionSchema).min(1),
    presets: z.array(StackPresetSchema),
    baseActiveEntityIds: z.array(nonEmptyString),
    baseActiveBusIds: z.array(nonEmptyString),
    excludedEntityIds: z.array(nonEmptyString).optional(),
  })
  .strict();

function matchesStackClause(
  selection: Record<string, string>,
  clause: StackConstraintClause,
): boolean {
  const entries = Object.entries(clause);
  if (entries.length === 0) return false;
  return entries.every(([layerId, allowedOptions]) => {
    const selected = selection[layerId];
    return selected !== undefined && allowedOptions.includes(selected);
  });
}

export interface AtlasDataset {
  entities: Entity[];
  buses: BusLink[];
  flows: Flow[];
  glossary?: GlossaryTerm[];
  stackConfigurator?: StackConfiguratorDefinition;
}

export const AtlasDatasetSchema: z.ZodType<AtlasDataset> = z
  .object({
    entities: z.array(EntitySchema),
    buses: z.array(BusLinkSchema),
    flows: z.array(FlowSchema),
    glossary: z.array(GlossaryTermSchema).optional(),
    stackConfigurator: StackConfiguratorDefinitionSchema.optional(),
  })
  .superRefine((dataset, ctx) => {
    const entityIds = new Set(dataset.entities.map((entity) => entity.id));
    const busIds = new Set(dataset.buses.map((bus) => bus.id));
    const flowMap = new Map(dataset.flows.map((flow) => [flow.id, flow]));

    dataset.entities.forEach((entity, entityIdx) => {
      if (!entity.physicalAnchorIds) return;
      entity.physicalAnchorIds.forEach((anchorId, anchorIdx) => {
        if (anchorId === entity.id) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['entities', entityIdx, 'physicalAnchorIds', anchorIdx],
            message: `Entity "${entity.id}" physicalAnchorIds cannot self-reference "${anchorId}"`,
          });
        } else if (!entityIds.has(anchorId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['entities', entityIdx, 'physicalAnchorIds', anchorIdx],
            message: `Entity "${entity.id}" references dangling physicalAnchorId "${anchorId}"`,
          });
        }
      });
    });

    if (dataset.glossary) {
      const seenGlossaryIds = new Set<string>();
      dataset.glossary.forEach((entry, termIdx) => {
        if (seenGlossaryIds.has(entry.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['glossary', termIdx, 'id'],
            message: `Duplicate glossary term ID "${entry.id}"`,
          });
        } else {
          seenGlossaryIds.add(entry.id);
        }

        if (entry.sourceCitation.trim().length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['glossary', termIdx, 'sourceCitation'],
            message: `Glossary term "${entry.id}" has empty sourceCitation`,
          });
        }

        if (entry.relatedEntityIds) {
          entry.relatedEntityIds.forEach((relEntityId, relIdx) => {
            if (!entityIds.has(relEntityId)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['glossary', termIdx, 'relatedEntityIds', relIdx],
                message: `Glossary term "${entry.id}" references dangling relatedEntityId "${relEntityId}"`,
              });
            }
          });
        }
      });
    }

    if (dataset.stackConfigurator) {
      const cfg = dataset.stackConfigurator;
      const layerMap = new Map<string, StackLayerDefinition>();
      const optionMapByLayer = new Map<string, Map<string, StackOption>>();
      const seenOrders = new Set<number>();

      // Pass 1: unique layers, orders, options, and defaultOptionId checks
      cfg.layers.forEach((layer, layerIdx) => {
        if (layerMap.has(layer.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['stackConfigurator', 'layers', layerIdx, 'id'],
            message: `Duplicate stackConfigurator layer ID "${layer.id}"`,
          });
        } else {
          layerMap.set(layer.id, layer);
        }

        if (seenOrders.has(layer.order)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['stackConfigurator', 'layers', layerIdx, 'order'],
            message: `Duplicate stackConfigurator layer order ${layer.order} on layer "${layer.id}"`,
          });
        } else {
          seenOrders.add(layer.order);
        }

        const optMap = new Map<string, StackOption>();
        layer.options.forEach((opt, optIdx) => {
          if (optMap.has(opt.id)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['stackConfigurator', 'layers', layerIdx, 'options', optIdx, 'id'],
              message: `Duplicate stackConfigurator option ID "${opt.id}" in layer "${layer.id}"`,
            });
          } else {
            optMap.set(opt.id, opt);
          }

          if (opt.sourceCitation.trim().length === 0) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['stackConfigurator', 'layers', layerIdx, 'options', optIdx, 'sourceCitation'],
              message: `Stack option "${layer.id}.${opt.id}" has empty sourceCitation`,
            });
          }
        });
        optionMapByLayer.set(layer.id, optMap);

        if (!optMap.has(layer.defaultOptionId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['stackConfigurator', 'layers', layerIdx, 'defaultOptionId'],
            message: `Stack layer "${layer.id}" defaultOptionId "${layer.defaultOptionId}" does not exist in layer options`,
          });
        }
      });

      // Base and excluded IDs
      cfg.baseActiveEntityIds.forEach((id, idx) => {
        if (!entityIds.has(id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['stackConfigurator', 'baseActiveEntityIds', idx],
            message: `stackConfigurator.baseActiveEntityIds references dangling entity ID "${id}"`,
          });
        }
      });

      cfg.baseActiveBusIds.forEach((id, idx) => {
        if (!busIds.has(id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['stackConfigurator', 'baseActiveBusIds', idx],
            message: `stackConfigurator.baseActiveBusIds references dangling bus ID "${id}"`,
          });
        }
      });

      cfg.excludedEntityIds?.forEach((id, idx) => {
        if (!entityIds.has(id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['stackConfigurator', 'excludedEntityIds', idx],
            message: `stackConfigurator.excludedEntityIds references dangling entity ID "${id}"`,
          });
        }
      });

      // Pass 2: cross-ref option entity/bus/flow/constraint IDs
      cfg.layers.forEach((layer, layerIdx) => {
        layer.options.forEach((opt, optIdx) => {
          const optBasePath = ['stackConfigurator', 'layers', layerIdx, 'options', optIdx];

          opt.activatesEntityIds.forEach((id, idx) => {
            if (!entityIds.has(id)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: [...optBasePath, 'activatesEntityIds', idx],
                message: `Stack option "${layer.id}.${opt.id}" references dangling activatesEntityId "${id}"`,
              });
            }
          });

          opt.bypassesEntityIds?.forEach((id, idx) => {
            if (!entityIds.has(id)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: [...optBasePath, 'bypassesEntityIds', idx],
                message: `Stack option "${layer.id}.${opt.id}" references dangling bypassesEntityId "${id}"`,
              });
            }
          });

          opt.activatesBusIds?.forEach((id, idx) => {
            if (!busIds.has(id)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: [...optBasePath, 'activatesBusIds', idx],
                message: `Stack option "${layer.id}.${opt.id}" references dangling activatesBusId "${id}"`,
              });
            }
          });

          opt.bypassesBusIds?.forEach((id, idx) => {
            if (!busIds.has(id)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: [...optBasePath, 'bypassesBusIds', idx],
                message: `Stack option "${layer.id}.${opt.id}" references dangling bypassesBusId "${id}"`,
              });
            }
          });

          opt.recommendedFlowIds?.forEach((flowId, idx) => {
            if (!flowMap.has(flowId)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: [...optBasePath, 'recommendedFlowIds', idx],
                message: `Stack option "${layer.id}.${opt.id}" references dangling recommendedFlowId "${flowId}"`,
              });
            }
          });

          if (opt.flowParamOverrides) {
            for (const [flowId, paramOverrides] of Object.entries(opt.flowParamOverrides)) {
              const flow = flowMap.get(flowId);
              if (!flow) {
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  path: [...optBasePath, 'flowParamOverrides', flowId],
                  message: `Stack option "${layer.id}.${opt.id}" flowParamOverrides references dangling flowId "${flowId}"`,
                });
                continue;
              }
              const paramMap = new Map(flow.parameters.map((p) => [p.id, p]));
              for (const [paramKey, paramValue] of Object.entries(paramOverrides)) {
                const paramDef = paramMap.get(paramKey);
                if (!paramDef) {
                  ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: [...optBasePath, 'flowParamOverrides', flowId, paramKey],
                    message: `Stack option "${layer.id}.${opt.id}" flowParamOverrides["${flowId}"] references unknown parameter "${paramKey}"`,
                  });
                } else if (paramDef.type === 'boolean' && typeof paramValue !== 'boolean') {
                  ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: [...optBasePath, 'flowParamOverrides', flowId, paramKey],
                    message: `Stack option "${layer.id}.${opt.id}" flowParamOverrides["${flowId}"]["${paramKey}"] must be boolean`,
                  });
                } else if (paramDef.type === 'enum') {
                  if (typeof paramValue !== 'string') {
                    ctx.addIssue({
                      code: z.ZodIssueCode.custom,
                      path: [...optBasePath, 'flowParamOverrides', flowId, paramKey],
                      message: `Stack option "${layer.id}.${opt.id}" flowParamOverrides["${flowId}"]["${paramKey}"] must be string for enum parameter`,
                    });
                  } else if (
                    paramDef.options &&
                    paramDef.options.length > 0 &&
                    !paramDef.options.some((o) => o.value === paramValue)
                  ) {
                    ctx.addIssue({
                      code: z.ZodIssueCode.custom,
                      path: [...optBasePath, 'flowParamOverrides', flowId, paramKey],
                      message: `Stack option "${layer.id}.${opt.id}" flowParamOverrides["${flowId}"]["${paramKey}"] value "${paramValue}" is not in parameter options`,
                    });
                  }
                }
              }
            }
          }

          opt.disabledWhen?.forEach((rule, ruleIdx) => {
            for (const [refLayerId, refOptionIds] of Object.entries(rule.when)) {
              const refOptMap = optionMapByLayer.get(refLayerId);
              if (!refOptMap) {
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  path: [...optBasePath, 'disabledWhen', ruleIdx, 'when', refLayerId],
                  message: `Stack option "${layer.id}.${opt.id}" disabledWhen references unknown layerId "${refLayerId}"`,
                });
                continue;
              }
              refOptionIds.forEach((refOptId, refOptIdx) => {
                if (!refOptMap.has(refOptId)) {
                  ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: [...optBasePath, 'disabledWhen', ruleIdx, 'when', refLayerId, refOptIdx],
                    message: `Stack option "${layer.id}.${opt.id}" disabledWhen references unknown option "${refLayerId}.${refOptId}"`,
                  });
                }
              });
            }

            if (rule.reconcileTo) {
              for (const [patchLayerId, patchOptId] of Object.entries(rule.reconcileTo)) {
                const patchOptMap = optionMapByLayer.get(patchLayerId);
                if (!patchOptMap) {
                  ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: [...optBasePath, 'disabledWhen', ruleIdx, 'reconcileTo', patchLayerId],
                    message: `Stack option "${layer.id}.${opt.id}" reconcileTo references unknown layerId "${patchLayerId}"`,
                  });
                } else if (!patchOptMap.has(patchOptId)) {
                  ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: [...optBasePath, 'disabledWhen', ruleIdx, 'reconcileTo', patchLayerId],
                    message: `Stack option "${layer.id}.${opt.id}" reconcileTo references unknown option "${patchLayerId}.${patchOptId}"`,
                  });
                }
              }
            }
          });
        });
      });

      // Validate default selection has zero constraint violations
      const defaultSelection: Record<string, string> = {};
      for (const layer of cfg.layers) {
        defaultSelection[layer.id] = layer.defaultOptionId;
      }
      cfg.layers.forEach((layer, layerIdx) => {
        const defaultOpt = optionMapByLayer.get(layer.id)?.get(layer.defaultOptionId);
        if (!defaultOpt?.disabledWhen) return;
        for (const rule of defaultOpt.disabledWhen) {
          if (matchesStackClause(defaultSelection, rule.when)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['stackConfigurator', 'layers', layerIdx, 'defaultOptionId'],
              message: `Default stack selection violates constraint on "${layer.id}.${layer.defaultOptionId}": ${rule.reason}`,
            });
          }
        }
      });

      // Pass 3: presets uniqueness, completeness, references, and zero constraint violations
      const seenPresetIds = new Set<string>();
      cfg.presets.forEach((preset, presetIdx) => {
        if (seenPresetIds.has(preset.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['stackConfigurator', 'presets', presetIdx, 'id'],
            message: `Duplicate stackConfigurator preset ID "${preset.id}"`,
          });
        } else {
          seenPresetIds.add(preset.id);
        }

        preset.recommendedFlowIds.forEach((flowId, flowIdx) => {
          if (!flowMap.has(flowId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['stackConfigurator', 'presets', presetIdx, 'recommendedFlowIds', flowIdx],
              message: `Stack preset "${preset.id}" references dangling recommendedFlowId "${flowId}"`,
            });
          }
        });

        for (const [selLayerId, selOptId] of Object.entries(preset.selection)) {
          const selOptMap = optionMapByLayer.get(selLayerId);
          if (!selOptMap) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['stackConfigurator', 'presets', presetIdx, 'selection', selLayerId],
              message: `Stack preset "${preset.id}" references unknown layerId "${selLayerId}"`,
            });
          } else if (!selOptMap.has(selOptId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['stackConfigurator', 'presets', presetIdx, 'selection', selLayerId],
              message: `Stack preset "${preset.id}" references unknown option "${selLayerId}.${selOptId}"`,
            });
          }
        }

        for (const layer of cfg.layers) {
          if (!(layer.id in preset.selection)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['stackConfigurator', 'presets', presetIdx, 'selection'],
              message: `Stack preset "${preset.id}" is missing a selection for layer "${layer.id}"`,
            });
          }
        }

        for (const [selLayerId, selOptId] of Object.entries(preset.selection)) {
          const opt = optionMapByLayer.get(selLayerId)?.get(selOptId);
          if (!opt?.disabledWhen) continue;
          for (const rule of opt.disabledWhen) {
            if (matchesStackClause(preset.selection, rule.when)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['stackConfigurator', 'presets', presetIdx, 'selection', selLayerId],
                message: `Stack preset "${preset.id}" violates constraint on "${selLayerId}.${selOptId}": ${rule.reason}`,
              });
            }
          }
        }
      });
    }
  });

export const ManifestSpecCategoryValues = ['specification', 'book', 'links'] as const;
export type ManifestSpecCategory = (typeof ManifestSpecCategoryValues)[number];

export interface ManifestSpecEntry {
  id: string;
  title: string;
  category: ManifestSpecCategory;
  version: string;
  pageCount: number;
  scope: string;
  driveId: string;
  pdfPath?: string;
  tocPath?: string;
  pagesPath?: string;
}

export interface ManifestEntitySummary {
  id: string;
  name: string;
  category: string;
  parentId: string | null;
  summary?: string;
}

export interface ManifestEntityDomain {
  domain: string;
  title: string;
  targetEntityFile: string;
  targetBusFile: string;
  governingSpecs: string[];
  entities: ManifestEntitySummary[];
}

export interface ManifestBusSummary {
  id: string;
  fromEntityId: string;
  toEntityId: string;
  plane: PlaneId;
  label: string;
  interconnectType?: string;
}

export interface ManifestBusDomain {
  domain: string;
  title: string;
  targetBusFile: string;
  buses: ManifestBusSummary[];
}

export interface ManifestFlowSummary {
  id: string;
  title: string;
  summary?: string;
}

export interface ManifestFlowFamily {
  family: string;
  title: string;
  domain: string;
  targetFlowFile: string;
  governingSpecs: string[];
  flows: ManifestFlowSummary[];
}

export interface AtlasManifest {
  sourceMode: string;
  driveFolderId: string;
  corpusIndexDir: string;
  specs: ManifestSpecEntry[];
  entityDomains: ManifestEntityDomain[];
  busDomains: ManifestBusDomain[];
  flowFamilies: ManifestFlowFamily[];
}

export const AtlasManifestSchema: z.ZodType<AtlasManifest> = z.object({
  sourceMode: nonEmptyString,
  driveFolderId: nonEmptyString,
  corpusIndexDir: nonEmptyString,
  specs: z.array(
    z.object({
      id: nonEmptyString,
      title: nonEmptyString,
      category: z.enum(ManifestSpecCategoryValues),
      version: z.string(),
      pageCount: z.number().int().nonnegative(),
      scope: z.string(),
      driveId: nonEmptyString,
      pdfPath: z.string().optional(),
      tocPath: z.string().optional(),
      pagesPath: z.string().optional(),
    }),
  ),
  entityDomains: z.array(
    z.object({
      domain: nonEmptyString,
      title: nonEmptyString,
      targetEntityFile: nonEmptyString,
      targetBusFile: nonEmptyString,
      governingSpecs: z.array(z.string()),
      entities: z.array(
        z.object({
          id: nonEmptyString,
          name: nonEmptyString,
          category: nonEmptyString,
          parentId: nonEmptyString.nullable(),
          summary: z.string().optional(),
        }),
      ),
    }),
  ),
  busDomains: z.array(
    z.object({
      domain: nonEmptyString,
      title: nonEmptyString,
      targetBusFile: nonEmptyString,
      buses: z.array(
        z.object({
          id: nonEmptyString,
          fromEntityId: nonEmptyString,
          toEntityId: nonEmptyString,
          plane: PlaneIdSchema,
          label: nonEmptyString,
          interconnectType: nonEmptyString.optional(),
        }),
      ),
    }),
  ),
  flowFamilies: z.array(
    z.object({
      family: nonEmptyString,
      title: nonEmptyString,
      domain: nonEmptyString,
      targetFlowFile: nonEmptyString,
      governingSpecs: z.array(z.string()),
      flows: z.array(
        z.object({
          id: nonEmptyString,
          title: nonEmptyString,
          summary: z.string().optional(),
        }),
      ),
    }),
  ),
});
