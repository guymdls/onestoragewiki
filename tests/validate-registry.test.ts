import { describe, expect, it } from 'vitest';
import {
  extractWorkbenchModules,
  loadAtlasRegistry,
  mergeStackConfiguratorModules,
  validateAtlasDataset,
  validateManifest,
} from '../src/registry/loader';
import type {
  AtlasDataset,
  AtlasManifest,
  CommandNegativeTesterWorkbench,
  EeBoardPowerPlpWorkbench,
  EngineeringWorkbench,
  GlossaryTerm,
  ParallelArrayArenaWorkbench,
  SpecLogStateMachineWorkbench,
  SpecProvenance,
  StackConfiguratorDefinition,
} from '../src/schema/atlas';

function makeValidDataset(): AtlasDataset {
  return {
    entities: [
      {
        id: 'nvme-controller',
        name: 'NVMe Controller',
        shortLabel: 'NVMe Ctrl',
        category: 'controller',
        planeTags: ['in-band-data', 'control-admin'],
        parentId: null,
        zoneColor: '#2563eb',
        iconType: 'cpu',
        summary: 'Top-level NVMe PCIe controller.',
        deepDetails: 'Manages submission/completion queues and namespaces.',
        defaultStateVisual: {
          kind: 'BitfieldStrip',
          title: 'Controller Configuration (CC)',
          bitWidth: 32,
          fields: [
            {
              id: 'cc-en',
              name: 'EN',
              msb: 0,
              lsb: 0,
              valueHex: '0x1',
              valueBin: '1',
              description: 'Enable controller',
            },
          ],
        },
        specOverlays: [
          {
            specName: 'NVMe Base 2.4',
            sectionRef: '3.1.4.5',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CC.EN',
                offset: '0x14',
                bits: '0',
                access: 'RW',
                description: 'Enable',
              },
            ],
            notes: 'Transitions controller ready state.',
            sourceCitation: 'NVMe Base 2.4, Section 3.1.4.5, p. 64',
          },
        ],
        sourceCitation: 'NVMe Base 2.4, Section 3.1, p. 55',
      },
      {
        id: 'nvme-sq-1',
        name: 'I/O Submission Queue 1',
        shortLabel: 'SQ1',
        category: 'queue',
        planeTags: ['in-band-data'],
        parentId: 'nvme-controller',
        zoneColor: '#0891b2',
        iconType: 'layers',
        summary: 'Circular host-memory submission queue.',
        deepDetails: '64-byte SQEs indexed by SQ1TDBL.',
        defaultStateVisual: {
          kind: 'RingBuffer',
          title: 'SQ1 Ring',
          capacity: 4,
          circular: true,
          pointers: [
            { id: 'sq-head', label: 'Head', index: 0, color: '#10b981' },
            { id: 'sq-tail', label: 'Tail', index: 0, color: '#3b82f6' },
          ],
          slots: [
            { index: 0, id: 'slot-0', label: 'Free', state: 'free' },
            { index: 1, id: 'slot-1', label: 'Free', state: 'free' },
          ],
        },
        specOverlays: [],
        sourceCitation: 'NVMe Base 2.4, Section 3.3, p. 91',
      },
      {
        id: 'ftl-l2p',
        name: 'FTL L2P Mapping Table',
        shortLabel: 'L2P',
        category: 'table',
        planeTags: ['in-band-data'],
        parentId: 'nvme-controller',
        zoneColor: '#059669',
        iconType: 'table',
        summary: 'Logical-to-physical mapping table.',
        deepDetails: 'Maps LBA to NAND PPA.',
        defaultStateVisual: {
          kind: 'MappingTable',
          title: 'L2P Entries',
          sourceColumnLabel: 'LBA',
          targetColumnLabel: 'PPA',
          entries: [
            {
              id: 'lba-0',
              sourceKey: 'LBA 0x0',
              targetValue: 'Die0/Blk4/Pg1',
              status: 'valid',
            },
          ],
        },
        specOverlays: [],
        sourceCitation: 'Inside Solid State Drives, Ch. 5, p. 112',
      },
      {
        id: 'nand-die-0',
        name: 'NAND Die 0',
        shortLabel: 'Die 0',
        category: 'media',
        planeTags: ['in-band-data'],
        parentId: 'nvme-controller',
        zoneColor: '#7c3aed',
        iconType: 'grid',
        summary: '3D TLC NAND Die.',
        deepDetails: 'Planes, blocks, and pages.',
        defaultStateVisual: {
          kind: 'CellMatrix',
          title: 'Block 4 Pages',
          columns: 2,
          rows: 1,
          legend: [{ state: 'programmed', label: 'Programmed', color: '#2563eb' }],
          cells: [
            { id: 'pg-0', row: 0, col: 0, label: 'P0', state: 'programmed' },
          ],
        },
        specOverlays: [],
        sourceCitation: 'Inside Solid State Drives, Ch. 2, p. 28',
      },
    ],
    buses: [
      {
        id: 'bus-sq-fetch',
        fromEntityId: 'nvme-sq-1',
        toEntityId: 'nvme-controller',
        plane: 'in-band-data',
        label: 'PCIe DMA SQE Fetch',
        protocolLayers: ['PCIe TLP', 'NVMe SQE'],
        summary: 'Controller fetches 64B SQEs via PCIe MRd.',
        specOverlays: [],
        sourceCitation: 'NVMe PCIe Transport 1.4, Section 4.1, p. 24',
      },
    ],
    flows: [
      {
        id: 'flow-nvme-write',
        title: 'NVMe Write Command Lifecycle',
        domain: 'nvme',
        summary: 'End-to-end NVM Write submission through completion.',
        triggerPaths: ['host-io'],
        parameters: [
          {
            id: 'fua',
            label: 'Force Unit Access',
            type: 'boolean',
            defaultValue: false,
          },
          {
            id: 'dtype',
            label: 'Directive Type',
            type: 'enum',
            defaultValue: 'none',
            options: [
              { value: 'none', label: 'None' },
              { value: 'fdp', label: 'FDP Placement' },
            ],
          },
        ],
        steps: [
          {
            id: 'step-submit',
            title: 'Host Enqueues Write SQE',
            explanation: 'Host writes 64B SQE to SQ1 and rings SQ1TDBL.',
            focusEntityId: 'nvme-sq-1',
            activeEntityIds: ['nvme-sq-1', 'nvme-controller'],
            activeLinkIds: ['bus-sq-fetch'],
            stateVisualPatches: [
              {
                targetEntityId: 'nvme-sq-1',
                kind: 'RingBuffer',
                summary: 'Slot 0 queued and tail advanced to 1',
                pointerUpdates: [{ pointerId: 'sq-tail', index: 1 }],
                slotUpdates: [
                  { index: 0, label: 'Write', hex: '0x01', state: 'queued', mutated: true },
                ],
              },
              {
                targetEntityId: 'nand-die-0',
                kind: 'CellMatrix',
                summary: 'Override cell view on write target',
                visualOverride: {
                  kind: 'CellMatrix',
                  title: 'Target Block Override',
                  columns: 1,
                  rows: 1,
                  legend: [{ state: 'active', label: 'Active', color: '#f59e0b' }],
                  cells: [{ id: 'pg-0', row: 0, col: 0, label: 'P0', state: 'active' }],
                },
              },
            ],
            branches: [
              {
                label: 'FDP Enabled',
                condition: 'dtype == fdp',
                targetStepId: 'step-program',
              },
            ],
            whenTriggerPaths: ['host-io'],
            whenParams: { fua: false, dtype: 'fdp' },
            specOverlays: [],
            sourceCitation: 'NVM Command Set 1.3, Section 3.2.4, p. 42',
          },
          {
            id: 'step-program',
            title: 'Program NAND Page',
            explanation: 'Controller updates L2P and programs NAND page.',
            focusEntityId: 'ftl-l2p',
            activeEntityIds: ['ftl-l2p', 'nand-die-0'],
            activeLinkIds: [],
            stateVisualPatches: [
              {
                targetEntityId: 'ftl-l2p',
                kind: 'MappingTable',
                summary: 'LBA 0x0 remapped',
                mappingUpdates: [
                  { entryId: 'lba-0', targetValue: 'Die0/Blk4/Pg2', status: 'remapped' },
                ],
              },
            ],
            branches: [],
            specOverlays: [],
            sourceCitation: 'NVMe Base 2.4, Section 4.1, p. 120',
          },
        ],
        sourceCitation: 'NVM Command Set 1.3, Section 3.2, p. 38',
      },
    ],
  };
}

function makeValidManifest(): AtlasManifest {
  return {
    sourceMode: 'google-drive-pdfs',
    driveFolderId: 'example-drive-folder-id',
    corpusIndexDir: '/tmp/spec-corpus',
    specs: [
      {
        id: 'nvme-base-2.4',
        title: 'NVM Express Base Specification 2.4',
        category: 'specification',
        version: '2.4',
        pageCount: 600,
        scope: 'Core NVMe architecture',
        driveId: 'example-drive-file-id',
      },
    ],
    entityDomains: [
      {
        domain: 'nvme-core',
        title: 'NVMe Core Architecture',
        targetEntityFile: 'src/registry/entities/nvme-core.ts',
        targetBusFile: 'src/registry/buses/nvme-core.ts',
        governingSpecs: ['nvme-base-2.4'],
        entities: [
          {
            id: 'nvme-controller',
            name: 'NVMe Controller',
            category: 'controller',
            parentId: null,
          },
          {
            id: 'nvme-sq-1',
            name: 'Submission Queue 1',
            category: 'queue',
            parentId: 'nvme-controller',
          },
        ],
      },
    ],
    busDomains: [
      {
        domain: 'nvme-core',
        title: 'NVMe Core Buses',
        targetBusFile: 'src/registry/buses/nvme-core.ts',
        buses: [
          {
            id: 'bus-sq-fetch',
            fromEntityId: 'nvme-sq-1',
            toEntityId: 'nvme-controller',
            plane: 'in-band-data',
            label: 'DMA Fetch',
          },
        ],
      },
    ],
    flowFamilies: [
      {
        family: 'nvme-io',
        title: 'NVMe I/O Flows',
        domain: 'nvme-core',
        targetFlowFile: 'src/registry/flows/nvme-io.ts',
        governingSpecs: ['nvme-base-2.4'],
        flows: [
          {
            id: 'flow-nvme-write',
            title: 'NVMe Write Command Lifecycle',
          },
        ],
      },
    ],
  };
}

describe('validateAtlasDataset', () => {
  it('accepts a valid dataset with hierarchies, buses, and patched flows', () => {
    const result = validateAtlasDataset(makeValidDataset());
    expect(result).toEqual({ ok: true, errors: [] });
  });

  it('accepts optional Entity hardware/layout fields and BusLink interconnect metadata', () => {
    const dataset = makeValidDataset();
    dataset.entities[0] = {
      ...dataset.entities[0],
      specs: [
        { label: 'Host Interface', value: 'PCIe 6.0 x16 Flit' },
        { label: 'Max Queues', value: '64K I/O SQ/CQ pairs' },
      ],
      layoutTier: 2,
      visualArchetype: 'controller-asic',
    };
    dataset.entities[3] = {
      ...dataset.entities[3],
      specs: [{ label: 'Interface', value: 'ONFI 5.1 2400 MT/s' }],
      layoutTier: 6,
      visualArchetype: 'nand-3d-stack',
    };
    dataset.buses[0] = {
      ...dataset.buses[0],
      interconnectType: 'PCIe 6.0 x16 Flit',
      bandwidth: '128 GB/s',
      lanesOrWidth: 'x16 SerDes',
      medium: 'serdes-lanes',
    };

    const result = validateAtlasDataset(dataset);
    expect(result).toEqual({ ok: true, errors: [] });

    const invalidTierDataset = makeValidDataset();
    invalidTierDataset.entities[0].layoutTier = 9;
    expect(validateAtlasDataset(invalidTierDataset).ok).toBe(false);

    const manifest = makeValidManifest();
    manifest.busDomains[0].buses[0].interconnectType = 'PCIe 6.0 x16 Flit';
    expect(validateManifest(manifest)).toEqual({ ok: true, errors: [] });
  });

  it('accepts optional architectural Z-stack layer metadata and rejects invalid/dangling/self-referencing physicalAnchorIds', () => {
    const dataset = makeValidDataset();
    dataset.entities[0] = {
      ...dataset.entities[0],
      layerKind: 'physical-chassis',
      elevationTier: 0,
    };
    dataset.entities[1] = {
      ...dataset.entities[1],
      layerKind: 'protocol-plane',
      elevationTier: 1,
      physicalAnchorIds: ['nvme-controller'],
    };
    dataset.entities[2] = {
      ...dataset.entities[2],
      layerKind: 'compliance-plane',
      elevationTier: 2,
      physicalAnchorIds: ['nvme-controller', 'nand-die-0'],
    };

    expect(validateAtlasDataset(dataset)).toEqual({ ok: true, errors: [] });

    const selfRefDataset = makeValidDataset();
    selfRefDataset.entities[1].physicalAnchorIds = ['nvme-sq-1'];
    const selfRefRes = validateAtlasDataset(selfRefDataset);
    expect(selfRefRes.ok).toBe(false);
    expect(selfRefRes.errors.some((e) => e.includes('self-reference'))).toBe(true);

    const danglingAnchorDataset = makeValidDataset();
    danglingAnchorDataset.entities[1].physicalAnchorIds = ['missing-anchor'];
    const danglingRes = validateAtlasDataset(danglingAnchorDataset);
    expect(danglingRes.ok).toBe(false);
    expect(danglingRes.errors.some((e) => e.includes('dangling physicalAnchorId'))).toBe(true);

    const badTierDataset = makeValidDataset();
    (badTierDataset.entities[0] as { elevationTier?: number }).elevationTier = 3;
    expect(validateAtlasDataset(badTierDataset).ok).toBe(false);
  });

  it('rejects self-cycles and multi-node parentId cycles', () => {
    const selfCycle = makeValidDataset();
    selfCycle.entities[0].parentId = 'nvme-controller';
    const selfRes = validateAtlasDataset(selfCycle);
    expect(selfRes.ok).toBe(false);
    expect(selfRes.errors.some((e) => e.includes('cyclic parentId'))).toBe(true);

    const multiCycle = makeValidDataset();
    multiCycle.entities[0].parentId = 'nvme-sq-1';
    const multiRes = validateAtlasDataset(multiCycle);
    expect(multiRes.ok).toBe(false);
    expect(multiRes.errors.some((e) => e.includes('cyclic parentId'))).toBe(true);
  });

  it('rejects dangling references across entities, buses, steps, patches, and branches', () => {
    const dataset = makeValidDataset();
    dataset.entities[1].parentId = 'missing-parent';
    dataset.buses[0].fromEntityId = 'missing-from';
    dataset.buses[0].toEntityId = 'missing-to';
    dataset.flows[0].steps[0].focusEntityId = 'missing-focus';
    dataset.flows[0].steps[0].activeEntityIds.push('missing-active-entity');
    dataset.flows[0].steps[0].activeLinkIds.push('missing-link');
    dataset.flows[0].steps[0].stateVisualPatches[0].targetEntityId = 'missing-patch-target';
    dataset.flows[0].steps[0].branches[0].targetStepId = 'missing-step';

    const result = validateAtlasDataset(dataset);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('dangling parentId'))).toBe(true);
    expect(result.errors.some((e) => e.includes('dangling fromEntityId'))).toBe(true);
    expect(result.errors.some((e) => e.includes('dangling toEntityId'))).toBe(true);
    expect(result.errors.some((e) => e.includes('dangling focusEntityId'))).toBe(true);
    expect(result.errors.some((e) => e.includes('dangling activeEntityId'))).toBe(true);
    expect(result.errors.some((e) => e.includes('dangling activeLinkId'))).toBe(true);
    expect(result.errors.some((e) => e.includes('dangling targetEntityId'))).toBe(true);
    expect(result.errors.some((e) => e.includes('dangling targetStepId'))).toBe(true);
  });

  it('rejects duplicate entity, bus, flow, and step IDs', () => {
    const dataset = makeValidDataset();
    dataset.entities.push({ ...dataset.entities[0] });
    dataset.buses.push({ ...dataset.buses[0] });
    dataset.flows.push({ ...dataset.flows[0] });
    dataset.flows[0].steps.push({ ...dataset.flows[0].steps[0] });

    const result = validateAtlasDataset(dataset);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('Duplicate entity ID'))).toBe(true);
    expect(result.errors.some((e) => e.includes('Duplicate bus ID'))).toBe(true);
    expect(result.errors.some((e) => e.includes('Duplicate flow ID'))).toBe(true);
    expect(result.errors.some((e) => e.includes('duplicate step ID'))).toBe(true);
  });

  it('rejects missing or whitespace-only sourceCitation', () => {
    const dataset = makeValidDataset();
    dataset.entities[0].sourceCitation = '   ';
    const res1 = validateAtlasDataset(dataset);
    expect(res1.ok).toBe(false);

    const dataset2 = makeValidDataset();
    dataset2.flows[0].steps[0].sourceCitation = '';
    const res2 = validateAtlasDataset(dataset2);
    expect(res2.ok).toBe(false);
  });

  it('rejects mismatched stateVisualPatch kind and unknown whenParams keys', () => {
    const dataset = makeValidDataset();
    dataset.flows[0].steps[0].stateVisualPatches[0].kind = 'MappingTable';
    dataset.flows[0].steps[0].whenParams = { unknownParam: true };

    const result = validateAtlasDataset(dataset);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('does not match target entity'))).toBe(true);
    expect(result.errors.some((e) => e.includes('unknown parameter key'))).toBe(true);
  });

  it('accepts valid glossary entries and rejects duplicate IDs, blank citations, extra properties, and dangling relatedEntityIds', () => {
    const validGlossary: GlossaryTerm[] = [
      {
        id: 'gloss-test-cc-en',
        term: 'CC.EN',
        aliases: ['EN'],
        kind: 'register-field',
        fullName: 'Controller Configuration Enable',
        meaning: 'Enables the controller to process commands when transitioned from 0b to 1b.',
        bitsOrValues: 'Bit 0 (RW): 0b = disabled, 1b = enabled',
        specName: 'NVMe Base 2.4',
        sectionRef: 'Section 3.1.4.5',
        sourceCitation: 'NVMe Base 2.4, Section 3.1.4.5, p. 64',
        relatedEntityIds: ['nvme-controller'],
      },
      {
        id: 'gloss-test-erec-family',
        term: 'EREC',
        prefixPattern: 'EREC',
        kind: 'requirement-id',
        fullName: 'Error Recovery Requirement Family',
        meaning: 'OCP Datacenter NVMe SSD error recovery log and host recovery workflow requirement.',
        specName: 'OCP DSSD v2.8',
        sectionRef: 'Section 4.8.7',
        sourceCitation: 'OCP DSSD v2.8, Section 4.8.7, p. 42',
        relatedEntityIds: ['nvme-controller', 'nvme-sq-1'],
      },
    ];

    const validDataset = makeValidDataset();
    validDataset.glossary = validGlossary;
    expect(validateAtlasDataset(validDataset)).toEqual({ ok: true, errors: [] });

    // Duplicate glossary ID
    const dupDataset = makeValidDataset();
    dupDataset.glossary = [validGlossary[0], { ...validGlossary[0], term: 'CC.EN.DUP' }];
    const dupRes = validateAtlasDataset(dupDataset);
    expect(dupRes.ok).toBe(false);
    expect(dupRes.errors.some((e) => e.includes('Duplicate glossary term ID'))).toBe(true);

    // Dangling relatedEntityIds
    const danglingRelDataset = makeValidDataset();
    danglingRelDataset.glossary = [
      { ...validGlossary[0], relatedEntityIds: ['non-existent-entity'] },
    ];
    const danglingRelRes = validateAtlasDataset(danglingRelDataset);
    expect(danglingRelRes.ok).toBe(false);
    expect(danglingRelRes.errors.some((e) => e.includes('dangling relatedEntityId'))).toBe(true);

    // Blank sourceCitation
    const blankCitationDataset = makeValidDataset();
    blankCitationDataset.glossary = [{ ...validGlossary[0], sourceCitation: '   ' }];
    const blankCitationRes = validateAtlasDataset(blankCitationDataset);
    expect(blankCitationRes.ok).toBe(false);

    // Non-kebab-case ID rejected
    const badIdDataset = makeValidDataset();
    badIdDataset.glossary = [{ ...validGlossary[0], id: 'Gloss_Bad_ID' }];
    expect(validateAtlasDataset(badIdDataset).ok).toBe(false);

    // Strict schema rejects unknown fields
    const extraPropDataset = makeValidDataset();
    extraPropDataset.glossary = [
      { ...validGlossary[0], unexpectedField: 'nope' } as unknown as GlossaryTerm,
    ];
    expect(validateAtlasDataset(extraPropDataset).ok).toBe(false);

    // Rejects prefixPattern on any specific numbered requirement term ending in "-<digits>"
    const numberedPrefixDataset = makeValidDataset();
    numberedPrefixDataset.glossary = [
      {
        ...validGlossary[1],
        id: 'gloss-test-erec-9',
        term: 'EREC-9',
        prefixPattern: 'EREC',
      },
    ];
    const numberedPrefixRes = validateAtlasDataset(numberedPrefixDataset);
    expect(numberedPrefixRes.ok).toBe(false);
    expect(
      numberedPrefixRes.errors.some((e) => e.includes('must not declare prefixPattern')),
    ).toBe(true);

    // Accepts family-level wildcard terms with prefixPattern (e.g. "EREC-*")
    const familyWildcardDataset = makeValidDataset();
    familyWildcardDataset.glossary = [
      {
        ...validGlossary[1],
        id: 'gloss-test-erec-wildcard',
        term: 'EREC-*',
        prefixPattern: 'EREC',
      },
    ];
    expect(validateAtlasDataset(familyWildcardDataset)).toEqual({ ok: true, errors: [] });
  });

  it('accepts valid stackConfigurator definitions and rejects duplicate IDs, dangling refs, missing copy, and unknown keys', () => {
    const makeValidStackConfigurator = (): StackConfiguratorDefinition => ({
      baseActiveEntityIds: ['nvme-controller'],
      baseActiveBusIds: ['bus-sq-fetch'],
      excludedEntityIds: ['nand-die-0'],
      layers: [
        {
          id: 'layer-io-path',
          order: 1,
          title: 'I/O Submission Path',
          shortTitle: 'I/O Path',
          layerGroup: 'host-sw',
          summary: 'Controls how commands are submitted to queues.',
          question: 'How does the host submit NVMe commands?',
          whyItMatters:
            'The submission path determines whether I/O traverses standard queues or direct placement directives. It shapes latency, CPU overhead, and write amplification.',
          options: [
            {
              id: 'opt-standard',
              label: 'Standard Queue Path',
              shortLabel: 'Standard',
              tagline: 'Uses submission queue ring.',
              pros: ['Simple'],
              cons: ['Baseline overhead'],
              tradeoffNote: 'Routes writes through SQ1.',
              impactTags: ['Baseline'],
              metrics: {
                latency: 3,
                iops: 3,
                cpuEfficiency: 4,
                isolation: 4,
                wafEndurance: 3,
              },
              activatesEntityIds: ['nvme-sq-1'],
              activatesBusIds: ['bus-sq-fetch'],
              recommendedFlowIds: ['flow-nvme-write'],
              flowParamOverrides: {
                'flow-nvme-write': { fua: false, dtype: 'none' },
              },
              sourceCitation: 'NVMe Base 2.4, Section 3.3, p. 91',
            },
            {
              id: 'opt-direct',
              label: 'Direct Placement Path',
              shortLabel: 'Direct',
              tagline: 'High-efficiency placement write.',
              pros: ['Low WAF'],
              cons: ['Requires placement awareness'],
              tradeoffNote: 'Enables FDP directive parameter.',
              impactTags: ['WAF ~1.0x'],
              metrics: {
                latency: 5,
                iops: 5,
                cpuEfficiency: 4,
                isolation: 4,
                wafEndurance: 5,
              },
              activatesEntityIds: ['nvme-sq-1', 'ftl-l2p'],
              bypassesEntityIds: ['nand-die-0'],
              bypassReason: 'Simulated bypass for validation test.',
              bypassesBusIds: ['bus-sq-fetch'],
              flowParamOverrides: {
                'flow-nvme-write': { fua: true, dtype: 'fdp' },
              },
              sourceCitation: 'NVM Command Set 1.3, Section 3.2.4, p. 42',
            },
          ],
        },
        {
          id: 'layer-mapping',
          order: 2,
          title: 'Mapping Mode',
          shortTitle: 'Mapping',
          layerGroup: 'ssd-media',
          summary: 'Selects FTL mapping granularity.',
          question: 'How should the SSD map logical blocks to flash pages?',
          whyItMatters:
            'FTL mapping granularity balances controller DRAM footprint against random-write agility. Pairing it with placement hints lowers write amplification.',
          options: [
            {
              id: 'map-default',
              label: 'Default L2P',
              shortLabel: 'Default',
              tagline: 'Standard 4 KiB L2P table.',
              pros: ['General purpose'],
              cons: ['Higher DRAM usage'],
              tradeoffNote: 'Maintains fine-grained L2P mapping.',
              impactTags: ['4 KiB IU'],
              metrics: {
                latency: 4,
                iops: 4,
                cpuEfficiency: 4,
                isolation: 4,
                wafEndurance: 4,
              },
              activatesEntityIds: ['ftl-l2p'],
              sourceCitation: 'Inside Solid State Drives, Ch. 5, p. 112',
            },
            {
              id: 'map-direct-only',
              label: 'Direct-Only Mapping',
              shortLabel: 'Direct Map',
              tagline: 'Requires direct I/O path.',
              pros: ['Streamlined mapping'],
              cons: ['Incompatible with standard path'],
              tradeoffNote: 'Only valid alongside direct path.',
              impactTags: ['Direct Only'],
              metrics: {
                latency: 5,
                iops: 5,
                cpuEfficiency: 5,
                isolation: 4,
                wafEndurance: 5,
              },
              activatesEntityIds: ['ftl-l2p'],
              disabledWhen: [
                {
                  when: { 'layer-io-path': ['opt-standard'] },
                  reason: 'Direct-Only Mapping requires Direct Placement Path.',
                  reconcileTo: { 'layer-io-path': 'opt-direct' },
                },
              ],
              sourceCitation: 'Inside Solid State Drives, Ch. 5, p. 118',
            },
          ],
        },
      ],
    });

    // Valid dataset passes
    const validDs = makeValidDataset();
    validDs.stackConfigurator = makeValidStackConfigurator();
    expect(validateAtlasDataset(validDs)).toEqual({ ok: true, errors: [] });

    // Strict schema rejects unknown keys (including legacy `presets`)
    const extraKeyDs = makeValidDataset();
    extraKeyDs.stackConfigurator = {
      ...makeValidStackConfigurator(),
      presets: [],
    } as unknown as StackConfiguratorDefinition;
    expect(validateAtlasDataset(extraKeyDs).ok).toBe(false);

    // Missing question or whyItMatters rejected
    const missingCopyDs = makeValidDataset();
    missingCopyDs.stackConfigurator = makeValidStackConfigurator();
    missingCopyDs.stackConfigurator.layers[0].question = '   ';
    expect(validateAtlasDataset(missingCopyDs).ok).toBe(false);

    // Invalid metric score out of 1..5 rejected
    const badMetricDs = makeValidDataset();
    badMetricDs.stackConfigurator = makeValidStackConfigurator();
    badMetricDs.stackConfigurator.layers[0].options[0].metrics.latency = 6;
    expect(validateAtlasDataset(badMetricDs).ok).toBe(false);

    // Duplicate layer ID and duplicate option ID rejected
    const dupDs = makeValidDataset();
    dupDs.stackConfigurator = makeValidStackConfigurator();
    dupDs.stackConfigurator.layers.push({ ...dupDs.stackConfigurator.layers[0] });
    dupDs.stackConfigurator.layers[0].options.push({
      ...dupDs.stackConfigurator.layers[0].options[0],
    });
    const dupRes = validateAtlasDataset(dupDs);
    expect(dupRes.ok).toBe(false);
    expect(dupRes.errors.some((e) => e.includes('Duplicate stackConfigurator layer ID'))).toBe(true);
    expect(dupRes.errors.some((e) => e.includes('Duplicate stackConfigurator option ID'))).toBe(true);

    // Dangling entity/bus/flow/constraint/reconcile/param references rejected
    const danglingDs = makeValidDataset();
    danglingDs.stackConfigurator = makeValidStackConfigurator();
    danglingDs.stackConfigurator.baseActiveEntityIds.push('missing-entity');
    danglingDs.stackConfigurator.baseActiveBusIds.push('missing-bus');
    danglingDs.stackConfigurator.excludedEntityIds = ['missing-excluded'];
    danglingDs.stackConfigurator.layers[0].options[0].activatesEntityIds.push('missing-act');
    danglingDs.stackConfigurator.layers[0].options[0].bypassesEntityIds = ['missing-byp'];
    danglingDs.stackConfigurator.layers[0].options[0].activatesBusIds = ['missing-act-bus'];
    danglingDs.stackConfigurator.layers[0].options[0].bypassesBusIds = ['missing-byp-bus'];
    danglingDs.stackConfigurator.layers[0].options[0].recommendedFlowIds = ['missing-flow'];
    danglingDs.stackConfigurator.layers[0].options[0].flowParamOverrides = {
      'flow-nvme-write': { unknownParam: true },
    };
    danglingDs.stackConfigurator.layers[1].options[1].disabledWhen = [
      {
        when: { 'layer-io-path': ['non-existent-opt'] },
        reason: 'Invalid option ref',
        reconcileTo: { 'non-existent-layer': 'opt-direct' },
      },
    ];
    const danglingRes = validateAtlasDataset(danglingDs);
    expect(danglingRes.ok).toBe(false);
    expect(danglingRes.errors.some((e) => e.includes('baseActiveEntityIds'))).toBe(true);
    expect(danglingRes.errors.some((e) => e.includes('baseActiveBusIds'))).toBe(true);
    expect(danglingRes.errors.some((e) => e.includes('excludedEntityIds'))).toBe(true);
    expect(danglingRes.errors.some((e) => e.includes('activatesEntityId'))).toBe(true);
    expect(danglingRes.errors.some((e) => e.includes('bypassesEntityId'))).toBe(true);
    expect(danglingRes.errors.some((e) => e.includes('activatesBusId'))).toBe(true);
    expect(danglingRes.errors.some((e) => e.includes('bypassesBusId'))).toBe(true);
    expect(danglingRes.errors.some((e) => e.includes('recommendedFlowId'))).toBe(true);
    expect(danglingRes.errors.some((e) => e.includes('unknown parameter'))).toBe(true);
    expect(danglingRes.errors.some((e) => e.includes('disabledWhen references unknown option'))).toBe(
      true,
    );
    expect(danglingRes.errors.some((e) => e.includes('reconcileTo references unknown layerId'))).toBe(
      true,
    );

    // mergeStackConfiguratorModules merges multiple modules, sorts layers by order, and deduplicates IDs
    const cfg = makeValidStackConfigurator();
    expect(mergeStackConfiguratorModules({})).toBeUndefined();
    const merged = mergeStackConfiguratorModules({
      './configurator/b.ts': {
        layers: [cfg.layers[1]],
        baseActiveEntityIds: ['nvme-controller'],
        baseActiveBusIds: ['bus-sq-fetch'],
        excludedEntityIds: ['nand-die-0'],
      },
      './configurator/a.ts': {
        layers: [cfg.layers[0]],
        baseActiveEntityIds: ['nvme-controller', 'nvme-sq-1'],
        excludedEntityIds: ['nand-die-0'],
      },
    });
    expect(merged).toBeDefined();
    expect(merged?.layers.map((l) => l.order)).toEqual([1, 2]);
    expect(merged?.baseActiveEntityIds).toEqual(['nvme-controller', 'nvme-sq-1']);
    expect(merged?.excludedEntityIds).toEqual(['nand-die-0']);
  });

  it('accepts all 4 engineering workbench kinds and strictly enforces provenance, bit/byte non-overlap, transitions, and cross-refs', () => {
    const normProv: SpecProvenance = {
      status: 'normative-spec',
      requirementLevel: 'mandatory',
      specName: 'NVMe Base 2.4',
      sectionRef: 'Section 3.3',
      sourceCitation: 'NVMe Base 2.4, Section 3.3, p. 91',
    };
    const exampleProv: SpecProvenance = {
      status: 'implementation-example',
      specName: 'Inside Solid State Drives 2e',
      sectionRef: 'Chapter 5',
      sourceCitation: 'Inside Solid State Drives 2e, Ch. 5, p. 112',
      implementationNote:
        'Illustrative geometry and timing values; exact array sizing is vendor/microarchitecture-dependent.',
    };
    const fp = {
      problem: 'Parallelism and command correctness across host and media.',
      physicalBottleneck: 'Single-die flash program latency exceeds bus transfer.',
      mechanism: 'Interleave commands across channels, dies, and planes.',
      specConstruct: 'NVMe SQ/CQ, FDP RUH, OCP Logs, and Hardware PLP.',
    };

    const makeValidWorkbenches = (): [
      ParallelArrayArenaWorkbench,
      CommandNegativeTesterWorkbench,
      SpecLogStateMachineWorkbench,
      EeBoardPowerPlpWorkbench,
    ] => [
      {
        kind: 'parallel-array-arena',
        id: 'wb-nand-arena',
        order: 1,
        title: '3D NAND & FTL Parallel Array Arena',
        shortTitle: '3D NAND & FTL',
        teamPersona: 'device-nand',
        teamLabel: 'Device & NAND',
        tagline: 'Spatial flash channels, dies, planes, IU RMW, and FDP vs ZNS.',
        anchorEntityIds: ['nand-die-0', 'ftl-l2p'],
        relatedFlowIds: ['flow-nvme-write'],
        stackSyncRules: [
          {
            layerId: 'layer-io-path',
            optionId: 'opt-direct',
            applyModeId: 'fdp',
            syncNote: 'Syncs placement arena to NVMe FDP mode.',
          },
        ],
        firstPrinciples: fp,
        provenance: normProv,
        geometry: {
          channels: 8,
          diesPerChannel: 2,
          planesPerDie: 2,
          blocksPerPlaneShown: 4,
          pagesPerBlockShown: 8,
          provenance: exampleProv,
        },
        cellModes: [
          {
            id: 'tlc',
            label: '3D TLC',
            bitsPerCell: 3,
            pageTypes: ['Lower', 'Middle', 'Upper'],
            tReadUs: 45,
            tProgUs: 450,
            tEraseMs: 4.5,
            suspendNote: 'Supports program/erase suspend for read latency QoS.',
            provenance: exampleProv,
          },
        ],
        iuConfigs: [
          {
            id: 'iu-16k',
            label: '16 KiB Coarse IU',
            iuBytes: 16384,
            lbaBytes: 4096,
            rmwPenaltyNote: '4 KiB host write triggers Read-Modify-Write.',
            ocpCounterRef: 'OCP Log C0h Unaligned I/O',
            provenance: exampleProv,
          },
        ],
        addressSlices: [
          {
            id: 'slice-ch',
            field: 'CH',
            shortLabel: 'Channel',
            bitWidth: 3,
            color: '#0284c7',
            mapsToAxis: 'channel',
            meaning: 'Selects one of 8 NAND channels.',
            provenance: exampleProv,
          },
        ],
        placementModes: [
          {
            id: 'fdp',
            label: 'NVMe FDP',
            badge: 'WAF ~1.0x',
            wafTypical: '1.0x–1.1x',
            tailLatencyNote: 'Isolates hot/cold lifetimes into separate RUs.',
            gcBehavior: 'fdp-ru-isolated',
            specSummary: 'Host passes PID in CDW13.DSPEC with DTYPE=02h.',
            streamMappingNote: 'PID -> PH -> RUH -> RG -> RU.',
            provenance: normProv,
          },
        ],
      },
      {
        kind: 'command-negative-tester',
        id: 'wb-cmd-tester',
        order: 2,
        title: 'NVMe Command & Negative Test Generator',
        shortTitle: 'Workload & FW Test',
        teamPersona: 'workload-test',
        teamLabel: 'Host & FW Test',
        tagline: '64B SQE packer, DMA parser, and 16B CQE negative status validator.',
        anchorEntityIds: ['nvme-sq-1', 'nvme-controller'],
        relatedFlowIds: ['flow-nvme-write'],
        firstPrinciples: fp,
        provenance: normProv,
        commandDwords: [
          {
            dwordIndex: 0,
            label: 'CDW0 (Opcode / FUSE / PSDT / CID)',
            fields: [
              {
                id: 'cdw0-opc',
                name: 'OPC',
                msb: 7,
                lsb: 0,
                defaultHex: '0x01',
                description: 'Command Opcode (01h = NVM Write).',
                provenance: normProv,
              },
              {
                id: 'cdw0-psdt',
                name: 'PSDT',
                msb: 15,
                lsb: 14,
                defaultHex: '0x0',
                description: 'PRP or SGL for Data Transfer.',
                provenance: normProv,
              },
              {
                id: 'cdw0-cid',
                name: 'CID',
                msb: 31,
                lsb: 16,
                defaultHex: '0x0042',
                description: 'Command Identifier.',
                provenance: normProv,
              },
            ],
          },
        ],
        completionFields: [
          {
            id: 'cqe-dw3-cid',
            dwordIndex: 3,
            name: 'CID',
            msb: 15,
            lsb: 0,
            description: 'Command Identifier echoed from SQE.',
            provenance: normProv,
          },
          {
            id: 'cqe-dw3-p',
            dwordIndex: 3,
            name: 'P',
            msb: 16,
            lsb: 16,
            description: 'Phase Tag.',
            provenance: normProv,
          },
          {
            id: 'cqe-dw3-sc',
            dwordIndex: 3,
            name: 'SC',
            msb: 24,
            lsb: 17,
            description: 'Status Code.',
            provenance: normProv,
          },
          {
            id: 'cqe-dw3-sct',
            dwordIndex: 3,
            name: 'SCT',
            msb: 27,
            lsb: 25,
            description: 'Status Code Type.',
            provenance: normProv,
          },
          {
            id: 'cqe-dw3-dnr',
            dwordIndex: 3,
            name: 'DNR',
            msb: 31,
            lsb: 31,
            description: 'Do Not Retry.',
            provenance: normProv,
          },
        ],
        testVectors: [
          {
            id: 'vec-valid-write',
            title: 'Valid 4 KiB Aligned NVM Write',
            category: 'valid-baseline',
            outcome: 'pass',
            sqeOverrides: { 'cdw0-opc': '0x01' },
            pipelineStages: [
              { stage: 'SQ Fetch', detail: '64B SQE fetched via PCIe DMA.', status: 'ok' },
              { stage: 'Completion', detail: '16B CQE posted with SC=00h.', status: 'ok' },
            ],
            expectedCqe: {
              sctHex: '0x0',
              sctName: 'Generic Command Status',
              scHex: '0x00',
              scName: 'Successful Completion',
              dnr: 0,
              phaseBit: 1,
            },
            sideEffects: ['Advances SQ1 head pointer and posts MSI-X'],
            cliHint: 'nvme write /dev/nvme0n1 --start-block=0 --block-count=0 --data-size=4096',
            activeEntityIds: ['nvme-sq-1', 'nvme-controller'],
            provenance: normProv,
          },
        ],
      },
      {
        kind: 'spec-log-statemachine',
        id: 'wb-fw-logs',
        order: 3,
        title: 'OCP / NVMe Log Byte-Maps & EREC State Machine',
        shortTitle: 'FW Logs & EREC',
        teamPersona: 'firmware-spec',
        teamLabel: 'FW & Spec',
        tagline: 'Byte-accurate OCP/NVMe log structures and EREC recovery ladders.',
        anchorEntityIds: ['nvme-controller'],
        firstPrinciples: fp,
        provenance: normProv,
        logStructures: [
          {
            id: 'log-c1',
            logIdHex: '0xC1',
            title: 'Error Recovery Log Page',
            totalBytesLabel: '512 Bytes',
            summary: 'Reports panic recovery actions and persistent Panic ID.',
            provenance: normProv,
            fields: [
              {
                id: 'c1-prwt',
                byteRange: '[1:0]',
                startByte: 0,
                endByte: 1,
                name: 'Panic Reset Wait Time',
                latchedBy: 'Device FW during panic latch',
                resetPersistence: 'Cleared on successful recovery',
                raeOrClearRule: 'Cleared on recovery reset',
                requirementIds: ['EREC-1'],
                relatedEntityId: 'nvme-controller',
                description: 'Minimum milliseconds host waits before issuing reset.',
                provenance: normProv,
              },
              {
                id: 'c1-panic-id',
                byteRange: '[11:4]',
                startByte: 4,
                endByte: 11,
                name: 'Panic ID',
                latchedBy: 'Device FW fault handler',
                resetPersistence: 'Persists across controller reset until RAE=0',
                raeOrClearRule: 'Cleared by Get Log Page with RAE=0',
                requirementIds: ['EREC-4'],
                relatedEntityId: 'nvme-controller',
                description: 'Non-zero identifier of latched controller panic.',
                provenance: normProv,
              },
            ],
          },
        ],
        stateMachines: [
          {
            id: 'sm-erec',
            title: 'OCP EREC Panic Recovery Ladder',
            summary: 'Host recovery sequence from panic detection through RAE=0 clear.',
            provenance: normProv,
            states: [
              {
                id: 'st-panic',
                order: 1,
                code: 'S1',
                title: 'Controller Panic Latched',
                actor: 'device-fw',
                kind: 'fault',
                detail: 'Controller asserts CSTS.CFS=1 and latches Panic ID in Log C1h.',
                registerOrLogEffects: ['CSTS.CFS=1', 'Log C1h Panic ID != 0'],
                requirementIds: ['EREC-1'],
                relatedEntityId: 'nvme-controller',
                provenance: normProv,
              },
              {
                id: 'st-recover',
                order: 2,
                code: 'S2',
                title: 'Host Reset & Verify',
                actor: 'host-driver',
                kind: 'recovery',
                detail: 'Host applies ordered reset preference and verifies CSTS.RDY=1.',
                registerOrLogEffects: ['CC.EN=0 -> 1', 'CSTS.RDY=1'],
                requirementIds: ['EREC-2'],
                relatedEntityId: 'nvme-controller',
                provenance: normProv,
              },
            ],
            transitions: [
              {
                fromStateId: 'st-panic',
                toStateId: 'st-recover',
                trigger: 'Wait Panic Reset Wait Time elapsed',
              },
              {
                fromStateId: 'st-recover',
                toStateId: 'st-panic',
                trigger: 'Reset attempt failed -> escalate reset tier',
                isFailureLoopback: true,
              },
            ],
          },
        ],
      },
      {
        kind: 'ee-board-power-plp',
        id: 'wb-ee-plp',
        order: 4,
        title: 'EDSFF Board Power Rails & Hardware PLP Lab',
        shortTitle: 'Physical & EE PLP',
        teamPersona: 'physical-ee',
        teamLabel: 'Physical & EE',
        tagline: 'EDSFF voltage rails, sideband pins, and PLP capacitor hold-up curves.',
        anchorEntityIds: ['nvme-controller', 'nand-die-0'],
        firstPrinciples: fp,
        provenance: normProv,
        formFactorTitle: 'EDSFF E3.S / E1.S (SFF-TA-1002)',
        powerRails: [
          {
            id: 'rail-12v',
            name: '12V Main Rail',
            nominalVolts: '12.0V',
            domain: 'main-inband',
            powersSummary: 'Supplies main eFuse, boost/PLP bank, and PMIC bucks.',
            relatedEntityIds: ['nvme-controller', 'nand-die-0'],
            provenance: normProv,
          },
          {
            id: 'rail-3v3aux',
            name: '3.3Vaux OOB Rail',
            nominalVolts: '3.3V',
            domain: 'aux-oob',
            powersSummary: 'Keeps SMBus/NVMe-MI OOB management island alive.',
            relatedEntityIds: ['nvme-controller'],
            provenance: normProv,
          },
        ],
        pinGroups: [
          {
            id: 'pins-power',
            name: '12V Main Power Blades',
            category: 'power-control',
            signalNames: ['12V', 'PWRDIS', 'PWRBRK#'],
            voltageDomain: '12V / 3.3V',
            eeDesignNote: 'Inrush controlled by hot-swap eFuse.',
            provenance: normProv,
          },
        ],
        operatingStates: [
          {
            id: 'op-normal',
            label: 'PS0 Active Peak',
            badge: '12V + 3.3Vaux',
            kind: 'normal',
            activeRailIds: ['rail-12v', 'rail-3v3aux'],
            activePinGroupIds: ['pins-power'],
            powerDrawLabel: '25W Max',
            hostLinkState: 'PCIe 6.0 x4 L0',
            oobLinkState: 'SMBus/I2C Active',
            narrative: 'Normal active I/O with full rails energized.',
            requirementIds: ['PWR-1'],
            provenance: normProv,
          },
        ],
        plpProfile: {
          vNominal: 24.0,
          vTrip: 10.8,
          vMin: 6.5,
          capacitanceMfExample: 1.5,
          holdUpWindowMs: 25,
          energyBudgetMj: 400,
          healthCheckRef: 'OCP FID C6h PLP Health Check',
          flushStages: [
            {
              id: 'plp-detect',
              startMs: 0,
              endMs: 2,
              label: 'Brownout Detect',
              detail: 'Comparator detects 12V droop below V_trip and isolates main rail.',
              provenance: normProv,
            },
            {
              id: 'plp-flush',
              startMs: 2,
              endMs: 22,
              label: 'SLC Metadata & Write Cache Flush',
              detail: 'Controller flushes dirty DRAM buffers and L2P deltas to NAND.',
              provenance: exampleProv,
            },
          ],
          normativeProvenance: normProv,
          sizingExampleProvenance: exampleProv,
        },
      },
    ];

    // Valid dataset with all 4 workbenches + stackConfigurator passes cleanly
    const validDs = makeValidDataset();
    validDs.stackConfigurator = {
      baseActiveEntityIds: ['nvme-controller'],
      baseActiveBusIds: ['bus-sq-fetch'],
      layers: [
        {
          id: 'layer-io-path',
          order: 1,
          title: 'I/O Path',
          shortTitle: 'I/O',
          layerGroup: 'host-sw',
          summary: 'Summary',
          question: 'Question?',
          whyItMatters: 'Matters.',
          options: [
            {
              id: 'opt-direct',
              label: 'Direct',
              shortLabel: 'Direct',
              tagline: 'Direct path',
              pros: ['Fast'],
              cons: ['Strict'],
              tradeoffNote: 'Note',
              impactTags: ['FDP'],
              metrics: {
                latency: 5,
                iops: 5,
                cpuEfficiency: 4,
                isolation: 4,
                wafEndurance: 5,
              },
              activatesEntityIds: ['nvme-sq-1'],
              sourceCitation: 'NVMe Base 2.4, Section 3.3, p. 91',
            },
          ],
        },
      ],
    };
    validDs.workbenches = makeValidWorkbenches();
    expect(validateAtlasDataset(validDs)).toEqual({ ok: true, errors: [] });

    // Reject normative-spec missing requirementLevel & implementation-example missing implementationNote
    const badNormDs = makeValidDataset();
    badNormDs.workbenches = makeValidWorkbenches();
    badNormDs.workbenches[0].provenance = {
      status: 'normative-spec',
      specName: 'NVMe Base 2.4',
      sectionRef: '3.3',
      sourceCitation: 'NVMe Base 2.4, Section 3.3',
    };
    expect(validateAtlasDataset(badNormDs).ok).toBe(false);

    const badExDs = makeValidDataset();
    badExDs.workbenches = makeValidWorkbenches();
    (badExDs.workbenches[0] as ParallelArrayArenaWorkbench).geometry.provenance = {
      status: 'implementation-example',
      specName: 'Inside SSD',
      sectionRef: 'Ch. 5',
      sourceCitation: 'Inside SSD, Ch. 5',
    };
    expect(validateAtlasDataset(badExDs).ok).toBe(false);

    // Reject bit overlap in commandDwords and completionFields
    const bitOverlapDs = makeValidDataset();
    bitOverlapDs.workbenches = makeValidWorkbenches();
    const cmdWb = bitOverlapDs.workbenches[1] as CommandNegativeTesterWorkbench;
    cmdWb.commandDwords[0].fields.push({
      id: 'cdw0-overlap',
      name: 'BAD',
      msb: 10,
      lsb: 7,
      defaultHex: '0x0',
      description: 'Overlaps bit 7 of OPC.',
      provenance: normProv,
    });
    cmdWb.completionFields.push({
      id: 'cqe-overlap',
      dwordIndex: 3,
      name: 'BAD_CQE',
      msb: 20,
      lsb: 16,
      description: 'Overlaps bit 16 of P.',
      provenance: normProv,
    });
    const bitOverlapRes = validateAtlasDataset(bitOverlapDs);
    expect(bitOverlapRes.ok).toBe(false);
    expect(bitOverlapRes.errors.some((e) => e.includes('Bit overlap in commandDword'))).toBe(true);
    expect(bitOverlapRes.errors.some((e) => e.includes('Bit overlap in completionFields'))).toBe(
      true,
    );

    // Reject byte overlap in logStructures and dangling transition state IDs
    const logOverlapDs = makeValidDataset();
    logOverlapDs.workbenches = makeValidWorkbenches();
    const fwWb = logOverlapDs.workbenches[2] as SpecLogStateMachineWorkbench;
    fwWb.logStructures[0].fields.push({
      id: 'c1-overlap',
      byteRange: '[4:1]',
      startByte: 1,
      endByte: 4,
      name: 'Overlap Field',
      latchedBy: 'FW',
      resetPersistence: 'None',
      raeOrClearRule: 'None',
      requirementIds: ['EREC-1'],
      description: 'Overlaps byte 1 and 4.',
      provenance: normProv,
    });
    fwWb.stateMachines[0].transitions.push({
      fromStateId: 'st-panic',
      toStateId: 'missing-state',
      trigger: 'Bad transition',
    });
    const logOverlapRes = validateAtlasDataset(logOverlapDs);
    expect(logOverlapRes.ok).toBe(false);
    expect(logOverlapRes.errors.some((e) => e.includes('Byte range overlap'))).toBe(true);
    expect(logOverlapRes.errors.some((e) => e.includes('unknown toStateId'))).toBe(true);

    // Reject dangling workbench entity/flow/rail/pinGroup/stackSyncRules refs & duplicate IDs/orders
    const danglingWbDs = makeValidDataset();
    danglingWbDs.stackConfigurator = validDs.stackConfigurator;
    const wbs = makeValidWorkbenches();
    wbs[0].anchorEntityIds.push('missing-anchor-ent');
    wbs[0].relatedFlowIds = ['missing-flow-id'];
    wbs[0].stackSyncRules = [
      {
        layerId: 'missing-layer',
        optionId: 'opt-direct',
        applyModeId: 'fdp',
        syncNote: 'Bad layer ref.',
      },
    ];
    wbs[1].testVectors[0].activeEntityIds.push('missing-tv-ent');
    wbs[2].logStructures[0].fields[0].relatedEntityId = 'missing-log-ent';
    wbs[3].powerRails[0].relatedEntityIds.push('missing-rail-ent');
    wbs[3].operatingStates[0].activeRailIds.push('missing-rail');
    wbs[3].operatingStates[0].activePinGroupIds.push('missing-pin-group');
    danglingWbDs.workbenches = [...wbs, { ...wbs[0] }];
    const danglingWbRes = validateAtlasDataset(danglingWbDs);
    expect(danglingWbRes.ok).toBe(false);
    expect(danglingWbRes.errors.some((e) => e.includes('dangling anchorEntityId'))).toBe(true);
    expect(danglingWbRes.errors.some((e) => e.includes('dangling relatedFlowId'))).toBe(true);
    expect(danglingWbRes.errors.some((e) => e.includes('unknown layerId'))).toBe(true);
    expect(danglingWbRes.errors.some((e) => e.includes('dangling activeEntityId'))).toBe(true);
    expect(danglingWbRes.errors.some((e) => e.includes('dangling relatedEntityId'))).toBe(true);
    expect(danglingWbRes.errors.some((e) => e.includes('unknown activeRailId'))).toBe(true);
    expect(danglingWbRes.errors.some((e) => e.includes('unknown activePinGroupId'))).toBe(true);
    expect(danglingWbRes.errors.some((e) => e.includes('Duplicate workbench ID'))).toBe(true);
    expect(danglingWbRes.errors.some((e) => e.includes('Duplicate workbench order'))).toBe(true);

    // Reject unknown strict keys on workbench
    const extraWbDs = makeValidDataset();
    extraWbDs.workbenches = [
      { ...makeValidWorkbenches()[0], unexpectedProp: true } as unknown as EngineeringWorkbench,
    ];
    expect(validateAtlasDataset(extraWbDs).ok).toBe(false);

    // extractWorkbenchModules supports single `workbench`, `workbenches` array, default export, and sorts by `order`
    const all4 = makeValidWorkbenches();
    const extracted = extractWorkbenchModules({
      './workbenches/d.ts': { default: all4[3] },
      './workbenches/b.ts': { workbench: all4[1] },
      './workbenches/ac.ts': { workbenches: [all4[2], all4[0]] },
    });
    expect(extracted.map((w) => w.order)).toEqual([1, 2, 3, 4]);
  });
});

describe('validateManifest', () => {
  it('accepts a valid AtlasManifest', () => {
    const result = validateManifest(makeValidManifest());
    expect(result).toEqual({ ok: true, errors: [] });
  });

  it('rejects duplicate IDs, parentId cycles, and dangling bus refs in manifest', () => {
    const manifest = makeValidManifest();
    manifest.specs.push({ ...manifest.specs[0] });
    manifest.entityDomains[0].entities[0].parentId = 'nvme-sq-1';
    manifest.entityDomains[0].entities.push({ ...manifest.entityDomains[0].entities[1] });
    manifest.busDomains[0].buses[0].toEntityId = 'missing-entity';
    manifest.flowFamilies[0].flows.push({ ...manifest.flowFamilies[0].flows[0] });

    const result = validateManifest(manifest);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('Duplicate spec ID'))).toBe(true);
    expect(result.errors.some((e) => e.includes('Duplicate entity ID'))).toBe(true);
    expect(result.errors.some((e) => e.includes('cyclic parentId'))).toBe(true);
    expect(result.errors.some((e) => e.includes('dangling toEntityId'))).toBe(true);
    expect(result.errors.some((e) => e.includes('Duplicate flow ID'))).toBe(true);
  });
});

describe('live registry and manifest on disk', () => {
  it('validates the live dynamically loaded registry dataset', () => {
    const liveDataset = loadAtlasRegistry();
    const result = validateAtlasDataset(liveDataset);
    expect(result).toEqual({ ok: true, errors: [] });
  });

  it('ensures every entity physicalAnchorId resolves to a real non-self entity ID in the live registry', () => {
    const liveDataset = loadAtlasRegistry();
    const entityIds = new Set(liveDataset.entities.map((entity) => entity.id));
    let checkedAnchors = 0;

    for (const entity of liveDataset.entities) {
      if (!entity.physicalAnchorIds) continue;
      for (const anchorId of entity.physicalAnchorIds) {
        checkedAnchors += 1;
        expect(anchorId).not.toBe(entity.id);
        expect(entityIds.has(anchorId)).toBe(true);
      }
    }

    expect(checkedAnchors).toBeGreaterThan(0);
  });

  it('validates live glossary entries for unique IDs, non-empty citations, and valid relatedEntityIds', () => {
    const liveDataset = loadAtlasRegistry();
    const entityIds = new Set(liveDataset.entities.map((entity) => entity.id));
    const glossary = liveDataset.glossary ?? [];
    const seenIds = new Set<string>();

    for (const term of glossary) {
      expect(seenIds.has(term.id)).toBe(false);
      seenIds.add(term.id);
      expect(term.sourceCitation.trim().length).toBeGreaterThan(0);
      if (term.prefixPattern) {
        expect(
          /-\d+$/.test(term.term.trim()),
          `Glossary term "${term.id}" ("${term.term}") ends with -<digits> and must not declare prefixPattern "${term.prefixPattern}"`,
        ).toBe(false);
      }
      if (term.relatedEntityIds) {
        for (const relId of term.relatedEntityIds) {
          expect(entityIds.has(relId)).toBe(true);
        }
      }
    }
  });

  it('validates live stackConfigurator ordering, copy, citations, and references when present on disk', () => {
    const liveDataset = loadAtlasRegistry();
    const cfg = liveDataset.stackConfigurator;
    if (!cfg) return;

    const orders = cfg.layers.map((l) => l.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));

    for (const layer of cfg.layers) {
      expect(layer.question.trim().length).toBeGreaterThan(0);
      expect(layer.whyItMatters.trim().length).toBeGreaterThan(0);
      for (const opt of layer.options) {
        expect(opt.sourceCitation.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('validates live workbenches ordering, provenance, and cross-references when present on disk', () => {
    const liveDataset = loadAtlasRegistry();
    const workbenches = liveDataset.workbenches ?? [];
    if (workbenches.length === 0) return;

    const orders = workbenches.map((wb) => wb.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));

    const entityIds = new Set(liveDataset.entities.map((e) => e.id));
    const flowIds = new Set(liveDataset.flows.map((f) => f.id));
    for (const wb of workbenches) {
      expect(wb.provenance.sourceCitation.trim().length).toBeGreaterThan(0);
      for (const aid of wb.anchorEntityIds) {
        expect(entityIds.has(aid)).toBe(true);
      }
      for (const fid of wb.relatedFlowIds ?? []) {
        expect(flowIds.has(fid)).toBe(true);
      }
    }
  });

  it('validates src/registry/manifest.json when present on disk', () => {
    const manifestModules = import.meta.glob('../src/registry/manifest.json', {
      eager: true,
      import: 'default',
    });
    const manifest = manifestModules['../src/registry/manifest.json'];
    if (manifest !== undefined) {
      const result = validateManifest(manifest);
      expect(result).toEqual({ ok: true, errors: [] });
    }
  });
});
