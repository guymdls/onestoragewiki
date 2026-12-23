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
  question: string;
  whyItMatters: string;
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
    question: nonEmptyString,
    whyItMatters: nonEmptyString,
    options: z.array(StackOptionSchema).min(1),
  })
  .strict();

export interface StackConfiguratorDefinition {
  layers: StackLayerDefinition[];
  baseActiveEntityIds: string[];
  baseActiveBusIds: string[];
  excludedEntityIds?: string[];
}

export const StackConfiguratorDefinitionSchema: z.ZodType<StackConfiguratorDefinition> = z
  .object({
    layers: z.array(StackLayerDefinitionSchema).min(1),
    baseActiveEntityIds: z.array(nonEmptyString),
    baseActiveBusIds: z.array(nonEmptyString),
    excludedEntityIds: z.array(nonEmptyString).optional(),
  })
  .strict();

// ============================================================================
// Zero-Hallucination Provenance & Specialized 3D Engineering Workbenches
// ============================================================================

export const SpecProvenanceStatusValues = [
  'normative-spec',
  'implementation-example',
] as const;

export type SpecProvenanceStatus = (typeof SpecProvenanceStatusValues)[number];
export const SpecProvenanceStatusSchema = z.enum(SpecProvenanceStatusValues);

export interface SpecProvenance {
  status: SpecProvenanceStatus;
  requirementLevel?: RequirementLevel;
  specName: string;
  sectionRef: string;
  sourceCitation: string;
  implementationNote?: string;
}

export const SpecProvenanceSchema: z.ZodType<SpecProvenance> = z
  .object({
    status: SpecProvenanceStatusSchema,
    requirementLevel: RequirementLevelSchema.optional(),
    specName: nonEmptyString,
    sectionRef: nonEmptyString,
    sourceCitation: nonEmptyString,
    implementationNote: nonEmptyString.optional(),
  })
  .strict()
  .superRefine((prov, ctx) => {
    if (prov.status === 'normative-spec' && !prov.requirementLevel) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['requirementLevel'],
        message: 'SpecProvenance with status "normative-spec" requires requirementLevel',
      });
    }
    if (
      prov.status === 'implementation-example' &&
      (!prov.implementationNote || prov.implementationNote.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['implementationNote'],
        message:
          'SpecProvenance with status "implementation-example" requires non-empty implementationNote',
      });
    }
  });

export interface FirstPrinciplesStrip {
  problem: string;
  physicalBottleneck: string;
  mechanism: string;
  specConstruct: string;
}

export const FirstPrinciplesStripSchema: z.ZodType<FirstPrinciplesStrip> = z
  .object({
    problem: nonEmptyString,
    physicalBottleneck: nonEmptyString,
    mechanism: nonEmptyString,
    specConstruct: nonEmptyString,
  })
  .strict();

export const WorkbenchTeamPersonaValues = [
  'device-nand',
  'workload-test',
  'firmware-spec',
  'physical-ee',
] as const;

export type WorkbenchTeamPersona = (typeof WorkbenchTeamPersonaValues)[number];
export const WorkbenchTeamPersonaSchema = z.enum(WorkbenchTeamPersonaValues);

export interface WorkbenchStackSyncRule {
  layerId: string;
  optionId: string;
  applyModeId: string;
  syncNote: string;
}

export const WorkbenchStackSyncRuleSchema: z.ZodType<WorkbenchStackSyncRule> = z
  .object({
    layerId: kebabCaseId,
    optionId: kebabCaseId,
    applyModeId: nonEmptyString,
    syncNote: nonEmptyString,
  })
  .strict();

export interface WorkbenchBase {
  id: string;
  order: number;
  title: string;
  shortTitle: string;
  teamPersona: WorkbenchTeamPersona;
  teamLabel: string;
  tagline: string;
  anchorEntityIds: string[];
  relatedFlowIds?: string[];
  stackSyncRules?: WorkbenchStackSyncRule[];
  firstPrinciples: FirstPrinciplesStrip;
  provenance: SpecProvenance;
}

const workbenchBaseFields = {
  id: kebabCaseId,
  order: z.number().int().positive(),
  title: nonEmptyString,
  shortTitle: nonEmptyString,
  teamPersona: WorkbenchTeamPersonaSchema,
  teamLabel: nonEmptyString,
  tagline: nonEmptyString,
  anchorEntityIds: z.array(nonEmptyString).min(1),
  relatedFlowIds: z.array(nonEmptyString).optional(),
  stackSyncRules: z.array(WorkbenchStackSyncRuleSchema).optional(),
  firstPrinciples: FirstPrinciplesStripSchema,
  provenance: SpecProvenanceSchema,
} as const;

// ---- Workbench 1: Parallel Array Arena (Device / 3D NAND & FTL) ----

export const NandAddressAxisValues = [
  'channel',
  'die',
  'plane',
  'block',
  'page',
  'sector',
] as const;
export type NandAddressAxis = (typeof NandAddressAxisValues)[number];
export const NandAddressAxisSchema = z.enum(NandAddressAxisValues);

export const PlacementGcBehaviorValues = [
  'mixed-swiss-cheese',
  'fdp-ru-isolated',
  'zns-host-sequential',
] as const;
export type PlacementGcBehavior = (typeof PlacementGcBehaviorValues)[number];
export const PlacementGcBehaviorSchema = z.enum(PlacementGcBehaviorValues);

export interface ParallelArrayGeometry {
  channels: number;
  diesPerChannel: number;
  planesPerDie: number;
  blocksPerPlaneShown: number;
  pagesPerBlockShown: number;
  provenance: SpecProvenance;
}

export const ParallelArrayGeometrySchema: z.ZodType<ParallelArrayGeometry> = z
  .object({
    channels: z.number().int().positive(),
    diesPerChannel: z.number().int().positive(),
    planesPerDie: z.number().int().positive(),
    blocksPerPlaneShown: z.number().int().positive(),
    pagesPerBlockShown: z.number().int().positive(),
    provenance: SpecProvenanceSchema,
  })
  .strict();

export interface NandCellModeConfig {
  id: string;
  label: string;
  bitsPerCell: number;
  pageTypes: string[];
  tReadUs: number;
  tProgUs: number;
  tEraseMs: number;
  suspendNote: string;
  provenance: SpecProvenance;
}

export const NandCellModeConfigSchema: z.ZodType<NandCellModeConfig> = z
  .object({
    id: nonEmptyString,
    label: nonEmptyString,
    bitsPerCell: z.number().int().positive(),
    pageTypes: z.array(nonEmptyString).min(1),
    tReadUs: z.number().positive(),
    tProgUs: z.number().positive(),
    tEraseMs: z.number().positive(),
    suspendNote: nonEmptyString,
    provenance: SpecProvenanceSchema,
  })
  .strict();

export interface IndirectionUnitConfig {
  id: string;
  label: string;
  iuBytes: number;
  lbaBytes: number;
  rmwPenaltyNote: string;
  ocpCounterRef: string;
  provenance: SpecProvenance;
}

export const IndirectionUnitConfigSchema: z.ZodType<IndirectionUnitConfig> = z
  .object({
    id: nonEmptyString,
    label: nonEmptyString,
    iuBytes: z.number().int().positive(),
    lbaBytes: z.number().int().positive(),
    rmwPenaltyNote: nonEmptyString,
    ocpCounterRef: nonEmptyString,
    provenance: SpecProvenanceSchema,
  })
  .strict();

export interface NandAddressSlice {
  id: string;
  field: string;
  shortLabel: string;
  bitWidth: number;
  color: string;
  mapsToAxis: NandAddressAxis;
  meaning: string;
  provenance: SpecProvenance;
}

export const NandAddressSliceSchema: z.ZodType<NandAddressSlice> = z
  .object({
    id: nonEmptyString,
    field: nonEmptyString,
    shortLabel: nonEmptyString,
    bitWidth: z.number().int().positive(),
    color: nonEmptyString,
    mapsToAxis: NandAddressAxisSchema,
    meaning: nonEmptyString,
    provenance: SpecProvenanceSchema,
  })
  .strict();

export interface NandPlacementMode {
  id: string;
  label: string;
  badge: string;
  wafTypical: string;
  tailLatencyNote: string;
  gcBehavior: PlacementGcBehavior;
  specSummary: string;
  streamMappingNote: string;
  provenance: SpecProvenance;
}

export const NandPlacementModeSchema: z.ZodType<NandPlacementMode> = z
  .object({
    id: nonEmptyString,
    label: nonEmptyString,
    badge: nonEmptyString,
    wafTypical: nonEmptyString,
    tailLatencyNote: nonEmptyString,
    gcBehavior: PlacementGcBehaviorSchema,
    specSummary: nonEmptyString,
    streamMappingNote: nonEmptyString,
    provenance: SpecProvenanceSchema,
  })
  .strict();

export interface ParallelArrayArenaWorkbench extends WorkbenchBase {
  kind: 'parallel-array-arena';
  geometry: ParallelArrayGeometry;
  cellModes: NandCellModeConfig[];
  iuConfigs: IndirectionUnitConfig[];
  addressSlices: NandAddressSlice[];
  placementModes: NandPlacementMode[];
}

const ParallelArrayArenaWorkbenchObjectSchema = z
  .object({
    ...workbenchBaseFields,
    kind: z.literal('parallel-array-arena'),
    geometry: ParallelArrayGeometrySchema,
    cellModes: z.array(NandCellModeConfigSchema).min(1),
    iuConfigs: z.array(IndirectionUnitConfigSchema).min(1),
    addressSlices: z.array(NandAddressSliceSchema).min(1),
    placementModes: z.array(NandPlacementModeSchema).min(1),
  })
  .strict();

// ---- Workbench 2: Command & Negative Tester (Host Workload / FW Test) ----

export const CommandTestVectorCategoryValues = [
  'valid-baseline',
  'boundary-violation',
  'alignment-rmw',
  'placement-error',
  'state-sequence-error',
  'fault-injection',
] as const;
export type CommandTestVectorCategory = (typeof CommandTestVectorCategoryValues)[number];
export const CommandTestVectorCategorySchema = z.enum(CommandTestVectorCategoryValues);

export const CommandTestVectorOutcomeValues = [
  'pass',
  'abort-cqe',
  'pass-with-warning',
] as const;
export type CommandTestVectorOutcome = (typeof CommandTestVectorOutcomeValues)[number];
export const CommandTestVectorOutcomeSchema = z.enum(CommandTestVectorOutcomeValues);

export const PipelineStageStatusValues = ['ok', 'warn', 'fail'] as const;
export type PipelineStageStatus = (typeof PipelineStageStatusValues)[number];
export const PipelineStageStatusSchema = z.enum(PipelineStageStatusValues);

export interface CommandDwordField {
  id: string;
  name: string;
  msb: number;
  lsb: number;
  defaultHex: string;
  description: string;
  provenance: SpecProvenance;
}

export const CommandDwordFieldSchema: z.ZodType<CommandDwordField> = z
  .object({
    id: nonEmptyString,
    name: nonEmptyString,
    msb: z.number().int().min(0).max(31),
    lsb: z.number().int().min(0).max(31),
    defaultHex: nonEmptyString,
    description: nonEmptyString,
    provenance: SpecProvenanceSchema,
  })
  .strict()
  .superRefine((field, ctx) => {
    if (field.lsb > field.msb) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lsb'],
        message: `CommandDwordField "${field.id}" has lsb (${field.lsb}) > msb (${field.msb})`,
      });
    }
  });

export interface CommandDwordDefinition {
  dwordIndex: number;
  label: string;
  fields: CommandDwordField[];
}

function validateBitfieldNonOverlap(
  fields: Array<{ id: string; msb: number; lsb: number }>,
  ownerLabel: string,
  ctx: z.RefinementCtx,
  fieldPathPrefix: (string | number)[],
): void {
  const bitOwner = new Map<number, string>();
  const seenIds = new Set<string>();
  fields.forEach((field, idx) => {
    if (seenIds.has(field.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [...fieldPathPrefix, idx, 'id'],
        message: `Duplicate bitfield ID "${field.id}" in ${ownerLabel}`,
      });
    } else {
      seenIds.add(field.id);
    }
    if (field.lsb > field.msb) return;
    for (let bit = field.lsb; bit <= field.msb; bit += 1) {
      const prev = bitOwner.get(bit);
      if (prev !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [...fieldPathPrefix, idx],
          message: `Bit overlap in ${ownerLabel}: field "${field.id}" [${field.msb}:${field.lsb}] overlaps field "${prev}" at bit ${bit}`,
        });
        break;
      }
      bitOwner.set(bit, field.id);
    }
  });
}

export const CommandDwordDefinitionSchema: z.ZodType<CommandDwordDefinition> = z
  .object({
    dwordIndex: z.number().int().min(0).max(15),
    label: nonEmptyString,
    fields: z.array(CommandDwordFieldSchema).min(1),
  })
  .strict()
  .superRefine((dw, ctx) => {
    validateBitfieldNonOverlap(dw.fields, `commandDword DW${dw.dwordIndex}`, ctx, ['fields']);
  });

export interface CommandCompletionField {
  id: string;
  dwordIndex: number;
  name: string;
  msb: number;
  lsb: number;
  description: string;
  provenance: SpecProvenance;
}

export const CommandCompletionFieldSchema: z.ZodType<CommandCompletionField> = z
  .object({
    id: nonEmptyString,
    dwordIndex: z.number().int().min(0).max(3),
    name: nonEmptyString,
    msb: z.number().int().min(0).max(31),
    lsb: z.number().int().min(0).max(31),
    description: nonEmptyString,
    provenance: SpecProvenanceSchema,
  })
  .strict()
  .superRefine((field, ctx) => {
    if (field.lsb > field.msb) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lsb'],
        message: `CommandCompletionField "${field.id}" has lsb (${field.lsb}) > msb (${field.msb})`,
      });
    }
  });

export interface CommandTestPipelineStage {
  stage: string;
  detail: string;
  status: PipelineStageStatus;
}

export const CommandTestPipelineStageSchema: z.ZodType<CommandTestPipelineStage> = z
  .object({
    stage: nonEmptyString,
    detail: nonEmptyString,
    status: PipelineStageStatusSchema,
  })
  .strict();

export interface ExpectedCqeResult {
  sctHex: string;
  sctName: string;
  scHex: string;
  scName: string;
  dnr: 0 | 1;
  phaseBit: 0 | 1;
}

export const ExpectedCqeResultSchema: z.ZodType<ExpectedCqeResult> = z
  .object({
    sctHex: nonEmptyString,
    sctName: nonEmptyString,
    scHex: nonEmptyString,
    scName: nonEmptyString,
    dnr: z.union([z.literal(0), z.literal(1)]),
    phaseBit: z.union([z.literal(0), z.literal(1)]),
  })
  .strict();

export interface CommandTestVector {
  id: string;
  title: string;
  category: CommandTestVectorCategory;
  outcome: CommandTestVectorOutcome;
  sqeOverrides: Record<string, string>;
  pipelineStages: CommandTestPipelineStage[];
  expectedCqe: ExpectedCqeResult;
  sideEffects: string[];
  cliHint: string;
  activeEntityIds: string[];
  provenance: SpecProvenance;
}

export const CommandTestVectorSchema: z.ZodType<CommandTestVector> = z
  .object({
    id: nonEmptyString,
    title: nonEmptyString,
    category: CommandTestVectorCategorySchema,
    outcome: CommandTestVectorOutcomeSchema,
    sqeOverrides: z.record(nonEmptyString, nonEmptyString),
    pipelineStages: z.array(CommandTestPipelineStageSchema).min(1),
    expectedCqe: ExpectedCqeResultSchema,
    sideEffects: z.array(nonEmptyString),
    cliHint: nonEmptyString,
    activeEntityIds: z.array(nonEmptyString),
    provenance: SpecProvenanceSchema,
  })
  .strict();

export interface CommandNegativeTesterWorkbench extends WorkbenchBase {
  kind: 'command-negative-tester';
  commandDwords: CommandDwordDefinition[];
  completionFields: CommandCompletionField[];
  testVectors: CommandTestVector[];
}

const CommandNegativeTesterWorkbenchObjectSchema = z
  .object({
    ...workbenchBaseFields,
    kind: z.literal('command-negative-tester'),
    commandDwords: z.array(CommandDwordDefinitionSchema).min(1),
    completionFields: z.array(CommandCompletionFieldSchema).min(1),
    testVectors: z.array(CommandTestVectorSchema).min(1),
  })
  .strict();

// ---- Workbench 3: Spec Log & State Machine (Firmware / OCP-NVMe Spec) ----

export const SpecStateActorValues = ['device-fw', 'host-driver', 'oob-bmc'] as const;
export type SpecStateActor = (typeof SpecStateActorValues)[number];
export const SpecStateActorSchema = z.enum(SpecStateActorValues);

export const SpecStateKindValues = [
  'normal',
  'fault',
  'recovery',
  'verify',
  'terminal',
] as const;
export type SpecStateKind = (typeof SpecStateKindValues)[number];
export const SpecStateKindSchema = z.enum(SpecStateKindValues);

export interface SpecLogField {
  id: string;
  byteRange: string;
  startByte: number;
  endByte: number;
  name: string;
  latchedBy: string;
  resetPersistence: string;
  raeOrClearRule: string;
  requirementIds: string[];
  relatedEntityId?: string;
  description: string;
  provenance: SpecProvenance;
}

export const SpecLogFieldSchema: z.ZodType<SpecLogField> = z
  .object({
    id: nonEmptyString,
    byteRange: nonEmptyString,
    startByte: z.number().int().nonnegative(),
    endByte: z.number().int().nonnegative(),
    name: nonEmptyString,
    latchedBy: nonEmptyString,
    resetPersistence: nonEmptyString,
    raeOrClearRule: nonEmptyString,
    requirementIds: z.array(nonEmptyString),
    relatedEntityId: nonEmptyString.optional(),
    description: nonEmptyString,
    provenance: SpecProvenanceSchema,
  })
  .strict()
  .superRefine((field, ctx) => {
    if (field.startByte > field.endByte) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startByte'],
        message: `SpecLogField "${field.id}" has startByte (${field.startByte}) > endByte (${field.endByte})`,
      });
    }
  });

export interface SpecLogStructure {
  id: string;
  logIdHex: string;
  title: string;
  totalBytesLabel: string;
  summary: string;
  provenance: SpecProvenance;
  fields: SpecLogField[];
}

export const SpecLogStructureSchema: z.ZodType<SpecLogStructure> = z
  .object({
    id: nonEmptyString,
    logIdHex: nonEmptyString,
    title: nonEmptyString,
    totalBytesLabel: nonEmptyString,
    summary: nonEmptyString,
    provenance: SpecProvenanceSchema,
    fields: z.array(SpecLogFieldSchema).min(1),
  })
  .strict()
  .superRefine((log, ctx) => {
    const seenFieldIds = new Set<string>();
    const indexed = log.fields.map((f, idx) => ({ f, idx }));
    for (const { f, idx } of indexed) {
      if (seenFieldIds.has(f.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fields', idx, 'id'],
          message: `Duplicate log field ID "${f.id}" in logStructure "${log.id}"`,
        });
      } else {
        seenFieldIds.add(f.id);
      }
    }

    const sorted = indexed
      .filter(({ f }) => f.startByte <= f.endByte)
      .sort((a, b) => a.f.startByte - b.f.startByte || a.f.endByte - b.f.endByte);

    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      if (curr.f.startByte <= prev.f.endByte) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fields', curr.idx],
          message: `Byte range overlap in logStructure "${log.id}": field "${curr.f.id}" [${curr.f.startByte}..${curr.f.endByte}] overlaps field "${prev.f.id}" [${prev.f.startByte}..${prev.f.endByte}]`,
        });
      }
    }
  });

export interface SpecStateMachineState {
  id: string;
  order: number;
  code: string;
  title: string;
  actor: SpecStateActor;
  kind: SpecStateKind;
  detail: string;
  registerOrLogEffects: string[];
  requirementIds: string[];
  relatedEntityId?: string;
  provenance: SpecProvenance;
}

export const SpecStateMachineStateSchema: z.ZodType<SpecStateMachineState> = z
  .object({
    id: nonEmptyString,
    order: z.number().int().positive(),
    code: nonEmptyString,
    title: nonEmptyString,
    actor: SpecStateActorSchema,
    kind: SpecStateKindSchema,
    detail: nonEmptyString,
    registerOrLogEffects: z.array(nonEmptyString),
    requirementIds: z.array(nonEmptyString),
    relatedEntityId: nonEmptyString.optional(),
    provenance: SpecProvenanceSchema,
  })
  .strict();

export interface SpecStateMachineTransition {
  fromStateId: string;
  toStateId: string;
  trigger: string;
  isFailureLoopback?: boolean;
}

export const SpecStateMachineTransitionSchema: z.ZodType<SpecStateMachineTransition> = z
  .object({
    fromStateId: nonEmptyString,
    toStateId: nonEmptyString,
    trigger: nonEmptyString,
    isFailureLoopback: z.boolean().optional(),
  })
  .strict();

export interface SpecStateMachine {
  id: string;
  title: string;
  summary: string;
  provenance: SpecProvenance;
  states: SpecStateMachineState[];
  transitions: SpecStateMachineTransition[];
}

export const SpecStateMachineSchema: z.ZodType<SpecStateMachine> = z
  .object({
    id: nonEmptyString,
    title: nonEmptyString,
    summary: nonEmptyString,
    provenance: SpecProvenanceSchema,
    states: z.array(SpecStateMachineStateSchema).min(1),
    transitions: z.array(SpecStateMachineTransitionSchema).min(1),
  })
  .strict()
  .superRefine((sm, ctx) => {
    const stateIds = new Set<string>();
    sm.states.forEach((st, idx) => {
      if (stateIds.has(st.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['states', idx, 'id'],
          message: `Duplicate state ID "${st.id}" in stateMachine "${sm.id}"`,
        });
      } else {
        stateIds.add(st.id);
      }
    });
    sm.transitions.forEach((tr, idx) => {
      if (!stateIds.has(tr.fromStateId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['transitions', idx, 'fromStateId'],
          message: `Transition in stateMachine "${sm.id}" references unknown fromStateId "${tr.fromStateId}"`,
        });
      }
      if (!stateIds.has(tr.toStateId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['transitions', idx, 'toStateId'],
          message: `Transition in stateMachine "${sm.id}" references unknown toStateId "${tr.toStateId}"`,
        });
      }
    });
  });

export interface SpecLogStateMachineWorkbench extends WorkbenchBase {
  kind: 'spec-log-statemachine';
  logStructures: SpecLogStructure[];
  stateMachines: SpecStateMachine[];
}

const SpecLogStateMachineWorkbenchObjectSchema = z
  .object({
    ...workbenchBaseFields,
    kind: z.literal('spec-log-statemachine'),
    logStructures: z.array(SpecLogStructureSchema).min(1),
    stateMachines: z.array(SpecStateMachineSchema).min(1),
  })
  .strict();

// ---- Workbench 4: Physical / EE Board, Power Rails & PLP ----

export const PowerRailDomainValues = [
  'main-inband',
  'aux-oob',
  'internal-pmic',
  'plp-holdup',
] as const;
export type PowerRailDomain = (typeof PowerRailDomainValues)[number];
export const PowerRailDomainSchema = z.enum(PowerRailDomainValues);

export const PinGroupCategoryValues = [
  'high-speed-serdes',
  'clock-reset',
  'power-control',
  'oob-smbus',
  'presence-led',
] as const;
export type PinGroupCategory = (typeof PinGroupCategoryValues)[number];
export const PinGroupCategorySchema = z.enum(PinGroupCategoryValues);

export const EeOperatingStateKindValues = [
  'normal',
  'standby-oob',
  'reset-assert',
  'plp-emergency',
  'thermal-throttle',
] as const;
export type EeOperatingStateKind = (typeof EeOperatingStateKindValues)[number];
export const EeOperatingStateKindSchema = z.enum(EeOperatingStateKindValues);

export interface EePowerRail {
  id: string;
  name: string;
  nominalVolts: string;
  domain: PowerRailDomain;
  powersSummary: string;
  relatedEntityIds: string[];
  provenance: SpecProvenance;
}

export const EePowerRailSchema: z.ZodType<EePowerRail> = z
  .object({
    id: nonEmptyString,
    name: nonEmptyString,
    nominalVolts: nonEmptyString,
    domain: PowerRailDomainSchema,
    powersSummary: nonEmptyString,
    relatedEntityIds: z.array(nonEmptyString),
    provenance: SpecProvenanceSchema,
  })
  .strict();

export interface EePinGroup {
  id: string;
  name: string;
  category: PinGroupCategory;
  signalNames: string[];
  voltageDomain: string;
  eeDesignNote: string;
  provenance: SpecProvenance;
}

export const EePinGroupSchema: z.ZodType<EePinGroup> = z
  .object({
    id: nonEmptyString,
    name: nonEmptyString,
    category: PinGroupCategorySchema,
    signalNames: z.array(nonEmptyString).min(1),
    voltageDomain: nonEmptyString,
    eeDesignNote: nonEmptyString,
    provenance: SpecProvenanceSchema,
  })
  .strict();

export interface EeOperatingState {
  id: string;
  label: string;
  badge: string;
  kind: EeOperatingStateKind;
  activeRailIds: string[];
  activePinGroupIds: string[];
  powerDrawLabel: string;
  hostLinkState: string;
  oobLinkState: string;
  narrative: string;
  requirementIds: string[];
  provenance: SpecProvenance;
}

export const EeOperatingStateSchema: z.ZodType<EeOperatingState> = z
  .object({
    id: nonEmptyString,
    label: nonEmptyString,
    badge: nonEmptyString,
    kind: EeOperatingStateKindSchema,
    activeRailIds: z.array(nonEmptyString),
    activePinGroupIds: z.array(nonEmptyString),
    powerDrawLabel: nonEmptyString,
    hostLinkState: nonEmptyString,
    oobLinkState: nonEmptyString,
    narrative: nonEmptyString,
    requirementIds: z.array(nonEmptyString),
    provenance: SpecProvenanceSchema,
  })
  .strict();

export interface PlpFlushStage {
  id: string;
  startMs: number;
  endMs: number;
  label: string;
  detail: string;
  provenance: SpecProvenance;
}

export const PlpFlushStageSchema: z.ZodType<PlpFlushStage> = z
  .object({
    id: nonEmptyString,
    startMs: z.number().nonnegative(),
    endMs: z.number().nonnegative(),
    label: nonEmptyString,
    detail: nonEmptyString,
    provenance: SpecProvenanceSchema,
  })
  .strict()
  .superRefine((stage, ctx) => {
    if (stage.startMs > stage.endMs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startMs'],
        message: `PlpFlushStage "${stage.id}" has startMs (${stage.startMs}) > endMs (${stage.endMs})`,
      });
    }
  });

export interface EePlpProfile {
  vNominal: number;
  vTrip: number;
  vMin: number;
  capacitanceMfExample: number;
  holdUpWindowMs: number;
  energyBudgetMj: number;
  healthCheckRef: string;
  flushStages: PlpFlushStage[];
  normativeProvenance: SpecProvenance;
  sizingExampleProvenance: SpecProvenance;
}

export const EePlpProfileSchema: z.ZodType<EePlpProfile> = z
  .object({
    vNominal: z.number().positive(),
    vTrip: z.number().positive(),
    vMin: z.number().positive(),
    capacitanceMfExample: z.number().positive(),
    holdUpWindowMs: z.number().positive(),
    energyBudgetMj: z.number().positive(),
    healthCheckRef: nonEmptyString,
    flushStages: z.array(PlpFlushStageSchema).min(1),
    normativeProvenance: SpecProvenanceSchema,
    sizingExampleProvenance: SpecProvenanceSchema,
  })
  .strict()
  .superRefine((plp, ctx) => {
    if (!(plp.vNominal > plp.vTrip && plp.vTrip > plp.vMin)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['vTrip'],
        message: `EePlpProfile requires vNominal (${plp.vNominal}) > vTrip (${plp.vTrip}) > vMin (${plp.vMin})`,
      });
    }
  });

export interface EeBoardPowerPlpWorkbench extends WorkbenchBase {
  kind: 'ee-board-power-plp';
  formFactorTitle: string;
  powerRails: EePowerRail[];
  pinGroups: EePinGroup[];
  operatingStates: EeOperatingState[];
  plpProfile: EePlpProfile;
}

const EeBoardPowerPlpWorkbenchObjectSchema = z
  .object({
    ...workbenchBaseFields,
    kind: z.literal('ee-board-power-plp'),
    formFactorTitle: nonEmptyString,
    powerRails: z.array(EePowerRailSchema).min(1),
    pinGroups: z.array(EePinGroupSchema).min(1),
    operatingStates: z.array(EeOperatingStateSchema).min(1),
    plpProfile: EePlpProfileSchema,
  })
  .strict();

export type EngineeringWorkbench =
  | ParallelArrayArenaWorkbench
  | CommandNegativeTesterWorkbench
  | SpecLogStateMachineWorkbench
  | EeBoardPowerPlpWorkbench;

function refineWorkbenchInternal(
  wb: EngineeringWorkbench,
  ctx: z.RefinementCtx,
): void {
  if (wb.kind === 'parallel-array-arena') {
    const checkUnique = (items: Array<{ id: string }>, key: string) => {
      const seen = new Set<string>();
      items.forEach((item, idx) => {
        if (seen.has(item.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key, idx, 'id'],
            message: `Duplicate ID "${item.id}" in workbench "${wb.id}".${key}`,
          });
        } else {
          seen.add(item.id);
        }
      });
    };
    checkUnique(wb.cellModes, 'cellModes');
    checkUnique(wb.iuConfigs, 'iuConfigs');
    checkUnique(wb.addressSlices, 'addressSlices');
    checkUnique(wb.placementModes, 'placementModes');
    return;
  }

  if (wb.kind === 'command-negative-tester') {
    const seenDw = new Set<number>();
    wb.commandDwords.forEach((dw, idx) => {
      if (seenDw.has(dw.dwordIndex)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['commandDwords', idx, 'dwordIndex'],
          message: `Duplicate commandDword dwordIndex ${dw.dwordIndex} in workbench "${wb.id}"`,
        });
      } else {
        seenDw.add(dw.dwordIndex);
      }
    });

    // Validate 0 bit overlaps across completionFields grouped by dwordIndex
    const completionByDw = new Map<
      number,
      Array<{ field: CommandCompletionField; idx: number }>
    >();
    const seenCompletionIds = new Set<string>();
    wb.completionFields.forEach((cf, idx) => {
      if (seenCompletionIds.has(cf.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['completionFields', idx, 'id'],
          message: `Duplicate completionField ID "${cf.id}" in workbench "${wb.id}"`,
        });
      } else {
        seenCompletionIds.add(cf.id);
      }
      const list = completionByDw.get(cf.dwordIndex) ?? [];
      list.push({ field: cf, idx });
      completionByDw.set(cf.dwordIndex, list);
    });

    for (const [dwIndex, entries] of completionByDw.entries()) {
      const bitOwner = new Map<number, string>();
      for (const { field, idx } of entries) {
        if (field.lsb > field.msb) continue;
        for (let bit = field.lsb; bit <= field.msb; bit += 1) {
          const prev = bitOwner.get(bit);
          if (prev !== undefined) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['completionFields', idx],
              message: `Bit overlap in completionFields DW${dwIndex}: field "${field.id}" [${field.msb}:${field.lsb}] overlaps field "${prev}" at bit ${bit}`,
            });
            break;
          }
          bitOwner.set(bit, field.id);
        }
      }
    }

    const seenVectorIds = new Set<string>();
    wb.testVectors.forEach((tv, idx) => {
      if (seenVectorIds.has(tv.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['testVectors', idx, 'id'],
          message: `Duplicate testVector ID "${tv.id}" in workbench "${wb.id}"`,
        });
      } else {
        seenVectorIds.add(tv.id);
      }
    });
    return;
  }

  if (wb.kind === 'spec-log-statemachine') {
    const seenLogIds = new Set<string>();
    wb.logStructures.forEach((log, idx) => {
      if (seenLogIds.has(log.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['logStructures', idx, 'id'],
          message: `Duplicate logStructure ID "${log.id}" in workbench "${wb.id}"`,
        });
      } else {
        seenLogIds.add(log.id);
      }
    });
    const seenSmIds = new Set<string>();
    wb.stateMachines.forEach((sm, idx) => {
      if (seenSmIds.has(sm.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['stateMachines', idx, 'id'],
          message: `Duplicate stateMachine ID "${sm.id}" in workbench "${wb.id}"`,
        });
      } else {
        seenSmIds.add(sm.id);
      }
    });
    return;
  }

  if (wb.kind === 'ee-board-power-plp') {
    const railIds = new Set<string>();
    wb.powerRails.forEach((rail, idx) => {
      if (railIds.has(rail.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['powerRails', idx, 'id'],
          message: `Duplicate powerRail ID "${rail.id}" in workbench "${wb.id}"`,
        });
      } else {
        railIds.add(rail.id);
      }
    });
    const pinGroupIds = new Set<string>();
    wb.pinGroups.forEach((pg, idx) => {
      if (pinGroupIds.has(pg.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pinGroups', idx, 'id'],
          message: `Duplicate pinGroup ID "${pg.id}" in workbench "${wb.id}"`,
        });
      } else {
        pinGroupIds.add(pg.id);
      }
    });
    const opStateIds = new Set<string>();
    wb.operatingStates.forEach((st, stIdx) => {
      if (opStateIds.has(st.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['operatingStates', stIdx, 'id'],
          message: `Duplicate operatingState ID "${st.id}" in workbench "${wb.id}"`,
        });
      } else {
        opStateIds.add(st.id);
      }
      st.activeRailIds.forEach((rid, rIdx) => {
        if (!railIds.has(rid)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['operatingStates', stIdx, 'activeRailIds', rIdx],
            message: `operatingState "${st.id}" in workbench "${wb.id}" references unknown activeRailId "${rid}"`,
          });
        }
      });
      st.activePinGroupIds.forEach((pgId, pIdx) => {
        if (!pinGroupIds.has(pgId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['operatingStates', stIdx, 'activePinGroupIds', pIdx],
            message: `operatingState "${st.id}" in workbench "${wb.id}" references unknown activePinGroupId "${pgId}"`,
          });
        }
      });
    });
  }
}

export const ParallelArrayArenaWorkbenchSchema: z.ZodType<ParallelArrayArenaWorkbench> =
  ParallelArrayArenaWorkbenchObjectSchema.superRefine((wb, ctx) =>
    refineWorkbenchInternal(wb, ctx),
  );

export const CommandNegativeTesterWorkbenchSchema: z.ZodType<CommandNegativeTesterWorkbench> =
  CommandNegativeTesterWorkbenchObjectSchema.superRefine((wb, ctx) =>
    refineWorkbenchInternal(wb, ctx),
  );

export const SpecLogStateMachineWorkbenchSchema: z.ZodType<SpecLogStateMachineWorkbench> =
  SpecLogStateMachineWorkbenchObjectSchema.superRefine((wb, ctx) =>
    refineWorkbenchInternal(wb, ctx),
  );

export const EeBoardPowerPlpWorkbenchSchema: z.ZodType<EeBoardPowerPlpWorkbench> =
  EeBoardPowerPlpWorkbenchObjectSchema.superRefine((wb, ctx) =>
    refineWorkbenchInternal(wb, ctx),
  );

export const EngineeringWorkbenchSchema: z.ZodType<EngineeringWorkbench> = z
  .discriminatedUnion('kind', [
    ParallelArrayArenaWorkbenchObjectSchema,
    CommandNegativeTesterWorkbenchObjectSchema,
    SpecLogStateMachineWorkbenchObjectSchema,
    EeBoardPowerPlpWorkbenchObjectSchema,
  ])
  .superRefine((wb, ctx) => refineWorkbenchInternal(wb, ctx));

export interface AtlasDataset {
  entities: Entity[];
  buses: BusLink[];
  flows: Flow[];
  glossary?: GlossaryTerm[];
  stackConfigurator?: StackConfiguratorDefinition;
  workbenches?: EngineeringWorkbench[];
}

export const AtlasDatasetSchema: z.ZodType<AtlasDataset> = z
  .object({
    entities: z.array(EntitySchema),
    buses: z.array(BusLinkSchema),
    flows: z.array(FlowSchema),
    glossary: z.array(GlossaryTermSchema).optional(),
    stackConfigurator: StackConfiguratorDefinitionSchema.optional(),
    workbenches: z.array(EngineeringWorkbenchSchema).optional(),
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

      // Pass 1: unique layers, orders, and options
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
    }

    if (dataset.workbenches) {
      const seenWbIds = new Set<string>();
      const seenWbOrders = new Set<number>();
      const stackOptionIdsByLayer = new Map<string, Set<string>>();
      if (dataset.stackConfigurator) {
        for (const layer of dataset.stackConfigurator.layers) {
          stackOptionIdsByLayer.set(
            layer.id,
            new Set(layer.options.map((opt) => opt.id)),
          );
        }
      }

      dataset.workbenches.forEach((wb, wbIdx) => {
        const wbBasePath = ['workbenches', wbIdx];

        if (seenWbIds.has(wb.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [...wbBasePath, 'id'],
            message: `Duplicate workbench ID "${wb.id}"`,
          });
        } else {
          seenWbIds.add(wb.id);
        }

        if (seenWbOrders.has(wb.order)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [...wbBasePath, 'order'],
            message: `Duplicate workbench order ${wb.order} on workbench "${wb.id}"`,
          });
        } else {
          seenWbOrders.add(wb.order);
        }

        wb.anchorEntityIds.forEach((anchorId, idx) => {
          if (!entityIds.has(anchorId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: [...wbBasePath, 'anchorEntityIds', idx],
              message: `Workbench "${wb.id}" references dangling anchorEntityId "${anchorId}"`,
            });
          }
        });

        wb.relatedFlowIds?.forEach((flowId, idx) => {
          if (!flowMap.has(flowId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: [...wbBasePath, 'relatedFlowIds', idx],
              message: `Workbench "${wb.id}" references dangling relatedFlowId "${flowId}"`,
            });
          }
        });

        wb.stackSyncRules?.forEach((rule, ruleIdx) => {
          if (!dataset.stackConfigurator) return;
          const optSet = stackOptionIdsByLayer.get(rule.layerId);
          if (!optSet) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: [...wbBasePath, 'stackSyncRules', ruleIdx, 'layerId'],
              message: `Workbench "${wb.id}" stackSyncRules references unknown layerId "${rule.layerId}"`,
            });
          } else if (!optSet.has(rule.optionId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: [...wbBasePath, 'stackSyncRules', ruleIdx, 'optionId'],
              message: `Workbench "${wb.id}" stackSyncRules references unknown option "${rule.layerId}.${rule.optionId}"`,
            });
          }
        });

        if (wb.kind === 'command-negative-tester') {
          wb.testVectors.forEach((tv, tvIdx) => {
            tv.activeEntityIds.forEach((eid, eIdx) => {
              if (!entityIds.has(eid)) {
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  path: [...wbBasePath, 'testVectors', tvIdx, 'activeEntityIds', eIdx],
                  message: `Workbench "${wb.id}" testVector "${tv.id}" references dangling activeEntityId "${eid}"`,
                });
              }
            });
          });
        } else if (wb.kind === 'spec-log-statemachine') {
          wb.logStructures.forEach((log, logIdx) => {
            log.fields.forEach((field, fieldIdx) => {
              if (field.relatedEntityId && !entityIds.has(field.relatedEntityId)) {
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  path: [
                    ...wbBasePath,
                    'logStructures',
                    logIdx,
                    'fields',
                    fieldIdx,
                    'relatedEntityId',
                  ],
                  message: `Workbench "${wb.id}" log "${log.id}" field "${field.id}" references dangling relatedEntityId "${field.relatedEntityId}"`,
                });
              }
            });
          });
          wb.stateMachines.forEach((sm, smIdx) => {
            sm.states.forEach((st, stIdx) => {
              if (st.relatedEntityId && !entityIds.has(st.relatedEntityId)) {
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  path: [
                    ...wbBasePath,
                    'stateMachines',
                    smIdx,
                    'states',
                    stIdx,
                    'relatedEntityId',
                  ],
                  message: `Workbench "${wb.id}" stateMachine "${sm.id}" state "${st.id}" references dangling relatedEntityId "${st.relatedEntityId}"`,
                });
              }
            });
          });
        } else if (wb.kind === 'ee-board-power-plp') {
          wb.powerRails.forEach((rail, railIdx) => {
            rail.relatedEntityIds.forEach((eid, eIdx) => {
              if (!entityIds.has(eid)) {
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  path: [...wbBasePath, 'powerRails', railIdx, 'relatedEntityIds', eIdx],
                  message: `Workbench "${wb.id}" powerRail "${rail.id}" references dangling relatedEntityId "${eid}"`,
                });
              }
            });
          });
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
