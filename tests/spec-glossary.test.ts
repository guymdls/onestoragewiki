import { describe, expect, it } from 'vitest';
import {
  buildSpecGlossaryIndex,
  lookupSpecTerm,
  tokenizeSpecText,
  type SpecTextSegment,
} from '../src/lib/specGlossary';
import { loadAtlasRegistry } from '../src/registry/loader';
import type { AtlasDataset, GlossaryTerm } from '../src/schema/atlas';

function makeGlossaryTestDataset(): AtlasDataset {
  const glossary: GlossaryTerm[] = [
    {
      id: 'gloss-test-sqe',
      term: 'SQE',
      kind: 'protocol-concept',
      fullName: 'Submission Queue Entry',
      meaning: '64-byte NVMe command descriptor placed by the host into a Submission Queue.',
      bitsOrValues: '64 bytes (CDW0..CDW15)',
      specName: 'NVMe Base 2.4',
      sectionRef: 'Section 4.2',
      sourceCitation: 'NVMe Base 2.4, Section 4.2',
      relatedEntityIds: ['ent-nvme-ctrl'],
    },
    {
      id: 'gloss-test-opcode-01h',
      term: 'Opcode 01h',
      kind: 'command-log',
      fullName: 'NVM Write Command',
      meaning: 'Writes user data and optional metadata to logical blocks on an NVM namespace.',
      bitsOrValues: 'CDW0.OPC = 01h',
      specName: 'NVM Command Set 1.3',
      sectionRef: 'Section 3.2.4',
      sourceCitation: 'NVM Command Set 1.3, Section 3.2.4',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-cdw12-dtype',
      term: 'CDW12.DTYPE',
      aliases: ['DTYPE'],
      kind: 'register-field',
      fullName: 'Directive Type',
      meaning: 'Selects the NVMe directive associated with the write command (02h = Data Placement).',
      bitsOrValues: 'Bits 23:20 · 00h=None, 02h=Data Placement',
      specName: 'NVM Command Set 1.3',
      sectionRef: 'Section 3.2.4',
      sourceCitation: 'NVM Command Set 1.3, Section 3.2.4',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-cetype',
      term: 'CETYPE',
      kind: 'register-field',
      fullName: 'Command Extension Type',
      meaning: 'Selects the command extension format carried in CDW2/CDW3 or CDW13.',
      bitsOrValues: 'Bits 19:16 · 0h=None',
      specName: 'NVM Command Set 1.3',
      sectionRef: 'Section 3.2.4',
      sourceCitation: 'NVM Command Set 1.3, Section 3.2.4',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-cdw13-dspec',
      term: 'CDW13.DSPEC',
      aliases: ['DSPEC'],
      kind: 'register-field',
      fullName: 'Directive Specific (Placement Identifier)',
      meaning: 'Carries the 16-bit Placement Identifier (PID) when CDW12.DTYPE=02h.',
      bitsOrValues: 'Bits 31:16 · RGID + PHNDL per RGIF',
      specName: 'NVM Command Set 1.3',
      sectionRef: 'Section 3.2.4 / Fig. 297',
      sourceCitation: 'NVM Command Set 1.3, Section 3.2.4',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-pid',
      term: 'PID',
      kind: 'register-field',
      fullName: 'Placement Identifier',
      meaning: '16-bit FDP identifier composed of Reclaim Group ID (RGID) and Placement Handle (PHNDL).',
      bitsOrValues: '16 bits (RGID upper RGIF bits + PHNDL lower bits)',
      specName: 'NVMe Base 2.4',
      sectionRef: 'Section 8.1.11',
      sourceCitation: 'NVMe Base 2.4, Section 8.1.11',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-rgif',
      term: 'RGIF',
      kind: 'register-field',
      fullName: 'Reclaim Group Identifier Format',
      meaning: 'Number of most-significant bits in the 16-bit PID allocated to RGID.',
      bitsOrValues: '0..15 bits (0 = single Reclaim Group)',
      specName: 'NVMe Base 2.4',
      sectionRef: 'Section 8.1.11',
      sourceCitation: 'NVMe Base 2.4, Section 8.1.11',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-rgid',
      term: 'RGID',
      kind: 'register-field',
      fullName: 'Reclaim Group Identifier',
      meaning: 'Selects the target FDP Reclaim Group (isolation domain) within an Endurance Group.',
      specName: 'NVMe Base 2.4',
      sectionRef: 'Section 8.1.11',
      sourceCitation: 'NVMe Base 2.4, Section 8.1.11',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-phndl',
      term: 'PHNDL',
      kind: 'register-field',
      fullName: 'Placement Handle',
      meaning: 'Namespace-scoped handle mapped to a Reclaim Unit Handle Identifier (RUHID).',
      specName: 'NVMe Base 2.4',
      sectionRef: 'Section 8.1.11',
      sourceCitation: 'NVMe Base 2.4, Section 8.1.11',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-cdw13-dsm',
      term: 'CDW13.DSM',
      aliases: ['DSM'],
      kind: 'register-field',
      fullName: 'Dataset Management Hints',
      meaning: 'Optional 8-bit workload hint byte carrying compressibility, sequentiality, latency, and frequency hints.',
      bitsOrValues: 'Bits 7:0 (INCPRS, SEQREQ, AL, AF)',
      specName: 'NVM Command Set 1.3',
      sectionRef: 'Section 3.2.4',
      sourceCitation: 'NVM Command Set 1.3, Section 3.2.4',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-incprs',
      term: 'INCPRS',
      kind: 'register-field',
      fullName: 'Incompressible Hint',
      meaning: 'Indicates the host expects the written data to be incompressible.',
      bitsOrValues: 'CDW13 Bit 7',
      specName: 'NVM Command Set 1.3',
      sectionRef: 'Section 3.2.4',
      sourceCitation: 'NVM Command Set 1.3, Section 3.2.4',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-seqreq',
      term: 'SEQREQ',
      kind: 'register-field',
      fullName: 'Sequential Request Hint',
      meaning: 'Indicates this command is part of a sequential read or write access stream.',
      bitsOrValues: 'CDW13 Bit 6',
      specName: 'NVM Command Set 1.3',
      sectionRef: 'Section 3.2.4',
      sourceCitation: 'NVM Command Set 1.3, Section 3.2.4',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-al',
      term: 'AL',
      kind: 'register-field',
      fullName: 'Access Latency',
      meaning: '2-bit Dataset Management hint describing host latency sensitivity (None/Idle/Normal/Low).',
      bitsOrValues: 'CDW13 Bits 5:4',
      specName: 'NVM Command Set 1.3',
      sectionRef: 'Section 3.2.4',
      sourceCitation: 'NVM Command Set 1.3, Section 3.2.4',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-af',
      term: 'AF',
      kind: 'register-field',
      fullName: 'Access Frequency',
      meaning: '4-bit Dataset Management hint indicating expected read/write access frequency.',
      bitsOrValues: 'CDW13 Bits 3:0',
      specName: 'NVM Command Set 1.3',
      sectionRef: 'Section 3.2.4',
      sourceCitation: 'NVM Command Set 1.3, Section 3.2.4',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-erec-family',
      term: 'EREC',
      prefixPattern: 'EREC',
      kind: 'requirement-id',
      fullName: 'OCP Error Recovery Requirement Family',
      meaning: 'OCP DSSD requirement governing Error Recovery Log C1h fields and host recovery sequences.',
      specName: 'OCP DSSD v2.8',
      sectionRef: 'Section 4.8.7',
      sourceCitation: 'OCP DSSD v2.8, Section 4.8.7',
      relatedEntityIds: ['ent-ocp-erec'],
    },
    {
      id: 'gloss-test-erec-func-2',
      term: 'EREC-FUNC-2',
      kind: 'requirement-id',
      fullName: 'Admin Command Recovery Test',
      meaning: 'Mandatory post-reset Admin command sequence verifying controller recovery before I/O.',
      specName: 'OCP DSSD v2.8',
      sectionRef: 'Section 4.8.7.1',
      sourceCitation: 'OCP DSSD v2.8, Section 4.8.7.1, p. 42',
      relatedEntityIds: ['ent-ocp-erec'],
    },
    {
      id: 'gloss-test-erec-4',
      term: 'EREC-4',
      kind: 'requirement-id',
      fullName: 'Reserved PLP Flush Data Loss Error ID',
      meaning: 'Reserves Error ID 00000000_00000001h for Power Loss Protection flush data loss events.',
      specName: 'OCP DSSD v2.8',
      sectionRef: 'Section 4.8.7',
      sourceCitation: 'OCP DSSD v2.8, Section 4.8.7',
      relatedEntityIds: ['ent-ocp-erec'],
    },
    {
      id: 'gloss-test-func-family',
      term: 'FUNC',
      prefixPattern: 'FUNC',
      kind: 'requirement-id',
      fullName: 'Functional Requirement Family',
      meaning: 'General OCP DSSD functional behavior requirement.',
      specName: 'OCP DSSD v2.8',
      sectionRef: 'Section 4.2',
      sourceCitation: 'OCP DSSD v2.8, Section 4.2',
      relatedEntityIds: ['ent-ocp-erec'],
    },
    {
      id: 'gloss-test-crash-5',
      term: 'CRASH-5',
      kind: 'requirement-id',
      fullName: 'Firmware Watchdog Timeout Limit',
      meaning: 'Requires firmware hang/panic detection and watchdog expiration in under 2 seconds.',
      specName: 'OCP DSSD v2.8',
      sectionRef: 'Section 4.8.7',
      sourceCitation: 'OCP DSSD v2.8, Section 4.8.7',
      relatedEntityIds: ['ent-ocp-erec'],
    },
    {
      id: 'gloss-test-csts-cfs',
      term: 'CSTS.CFS',
      kind: 'register-field',
      fullName: 'Controller Fatal Status',
      meaning: 'Set to 1b when a fatal controller error occurs and Admin/I/O processing has halted.',
      bitsOrValues: 'BAR0+1Ch Bit 1 (RO)',
      specName: 'NVMe Base 2.4',
      sectionRef: 'Section 3.1.4.6',
      sourceCitation: 'NVMe Base 2.4, Section 3.1.4.6',
      relatedEntityIds: ['ent-nvme-ctrl'],
    },
    {
      id: 'gloss-test-log-c1h',
      term: 'Log C1h',
      kind: 'command-log',
      fullName: 'OCP Error Recovery Log Page',
      meaning: '512-byte OCP vendor-unique log reporting panic Error ID, reset wait time, and recovery actions.',
      bitsOrValues: 'LID = C1h (512 bytes)',
      specName: 'OCP DSSD v2.8',
      sectionRef: 'Section 4.8.7',
      sourceCitation: 'OCP DSSD v2.8, Section 4.8.7',
      relatedEntityIds: ['ent-ocp-erec'],
    },
    {
      id: 'gloss-test-perst',
      term: 'PERST#',
      kind: 'register-field',
      fullName: 'PCIe Fundamental Reset Sideband Signal',
      meaning: 'Active-low sideband pin asserting a fundamental hardware reset to the PCIe endpoint.',
      specName: 'PCIe Base 6.0',
      sectionRef: 'Section 6.6.1',
      sourceCitation: 'PCIe Base 6.0, Section 6.6.1',
      relatedEntityIds: ['ent-pcie'],
    },
    {
      id: 'gloss-test-wear-leveling',
      term: 'Wear Leveling',
      kind: 'protocol-concept',
      fullName: 'NAND Flash Wear Leveling',
      meaning: 'Distributes Program/Erase cycles evenly across NAND flash blocks to maximize drive endurance.',
      specName: 'Inside Solid State Drives',
      sourceCitation: 'Inside Solid State Drives, Ch. 5',
      relatedEntityIds: ['ent-nvme-ctrl'],
    },
    // Multi-meaning Layer 1 collision test: AER in NVMe vs AER in PCIe
    {
      id: 'gloss-test-aer-nvme',
      term: 'AER',
      kind: 'command-log',
      fullName: 'Asynchronous Event Request',
      meaning: 'Outstanding NVMe Admin command completed asynchronously when a health or status event occurs.',
      specName: 'NVMe Base 2.4',
      sourceCitation: 'NVMe Base 2.4, Section 5.2',
      relatedEntityIds: ['ent-nvme-ctrl'],
    },
    {
      id: 'gloss-test-aer-pcie',
      term: 'AER',
      kind: 'register-field',
      fullName: 'Advanced Error Reporting',
      meaning: 'PCIe Extended Capability logging correctable and uncorrectable link and TLP errors.',
      specName: 'PCIe Base 6.0',
      sourceCitation: 'PCIe Base 6.0, Section 7.8.4',
      relatedEntityIds: ['ent-pcie'],
    },
    // Layer 1 CSI scoped strictly to ent-nvme-ctrl (while ent-mi defines CSI locally)
    {
      id: 'gloss-test-csi-nvme',
      term: 'CSI',
      kind: 'register-field',
      fullName: 'Command Set Identifier',
      meaning: '8-bit identifier selecting the I/O Command Set (00h=NVM, 01h=KV, 02h=ZNS).',
      specName: 'NVMe Base 2.4',
      sourceCitation: 'NVMe Base 2.4, Section 5.15',
      relatedEntityIds: ['ent-nvme-ctrl'],
    },
    // Short common-looking uppercase terms to verify strict case sensitivity
    {
      id: 'gloss-test-pi',
      term: 'PI',
      kind: 'protocol-concept',
      fullName: 'End-to-End Protection Information',
      meaning: 'T10 Guard/Application/Reference metadata tags protecting each logical block end-to-end.',
      specName: 'NVM Command Set 1.3',
      sourceCitation: 'NVM Command Set 1.3, Section 5.2',
      relatedEntityIds: ['ent-nvme-ctrl'],
    },
    {
      id: 'gloss-test-ru',
      term: 'RU',
      kind: 'protocol-concept',
      fullName: 'Reclaim Unit',
      meaning: 'Minimum physical unit of media reclaimed independently under Flexible Data Placement.',
      specName: 'NVMe Base 2.4',
      sourceCitation: 'NVMe Base 2.4, Section 8.1.11',
      relatedEntityIds: ['ent-fdp'],
    },
    {
      id: 'gloss-test-cap',
      term: 'CAP',
      kind: 'register-field',
      fullName: 'Controller Capabilities Register',
      meaning: '64-bit BAR0 register advertising MQES, DSTRD, timeout, and supported features.',
      specName: 'NVMe Base 2.4',
      sourceCitation: 'NVMe Base 2.4, Section 3.1.4.1',
      relatedEntityIds: ['ent-nvme-ctrl'],
    },
    {
      id: 'gloss-test-switch',
      term: 'Switch',
      kind: 'protocol-concept',
      fullName: 'PCIe Switch Fabric',
      meaning: 'Multi-port PCIe packet switch routing TLPs between upstream and downstream ports.',
      specName: 'PCIe Base 6.0',
      sourceCitation: 'PCIe Base 6.0, Section 1.3',
      relatedEntityIds: ['ent-pcie'],
    },
  ];

  return {
    entities: [
      {
        id: 'ent-nvme-ctrl',
        name: 'NVMe Controller',
        shortLabel: 'NVMe',
        category: 'controller',
        planeTags: ['in-band-data'],
        parentId: null,
        zoneColor: '#2563eb',
        iconType: 'cpu',
        summary: 'NVMe controller',
        deepDetails: 'NVMe controller registers.',
        defaultStateVisual: {
          kind: 'BitfieldStrip',
          title: 'Controller Configuration (CC — BAR0 + 14h)',
          bitWidth: 32,
          fields: [
            {
              id: 'cc-en',
              name: 'EN',
              msb: 0,
              lsb: 0,
              valueHex: '0x1',
              description: 'Enables controller processing when set to 1b.',
            },
            {
              id: 'cc-rsvd',
              name: 'RSVD',
              msb: 31,
              lsb: 25,
              valueHex: '0x0',
              description: 'Reserved bits.',
            },
          ],
        },
        specOverlays: [
          {
            specName: 'NVMe Base 2.4',
            sectionRef: 'Section 3.1.4',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CSTS.RDY',
                offset: '0x1C',
                bits: '0',
                access: 'RO',
                description: 'Controller Ready indicator set to 1b once ready to process commands.',
              },
              {
                name: 'SCS.OLS',
                bits: '0',
                description: 'Secondary Controller Online Status bit.',
              },
              {
                name: 'Feature 1Dh',
                description: 'Flexible Data Placement enable/disable configuration feature.',
              },
            ],
            notes: 'Core registers.',
            sourceCitation: 'NVMe Base 2.4, Section 3.1.4',
          },
        ],
        sourceCitation: 'NVMe Base 2.4, Section 3.1',
      },
      {
        id: 'ent-fdp',
        name: 'FDP Subsystem',
        shortLabel: 'FDP',
        category: 'storage',
        planeTags: ['in-band-data'],
        parentId: 'ent-nvme-ctrl',
        zoneColor: '#059669',
        iconType: 'layers',
        summary: 'Flexible Data Placement',
        deepDetails: 'Reclaim groups and handles.',
        specOverlays: [],
        sourceCitation: 'NVMe Base 2.4, Section 8.1.11',
      },
      {
        id: 'ent-ocp-erec',
        name: 'OCP Error Recovery',
        shortLabel: 'EREC',
        category: 'compliance',
        planeTags: ['mutation-fault'],
        parentId: 'ent-nvme-ctrl',
        zoneColor: '#dc2626',
        iconType: 'shield',
        summary: 'OCP Error Recovery Log C1h',
        deepDetails: 'Error recovery workflow.',
        specOverlays: [
          {
            specName: 'OCP DSSD v2.8',
            sectionRef: 'Section 4.8.7',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'EREC-1..5 & EREC-14..17',
                description: 'Compound summary of Error Recovery log header and recovery action requirements.',
              },
              {
                name: 'Device Capabilities (DCLP-11,12,14,15)',
                description: 'Device Capabilities Log C4h capability advertisement bits.',
              },
              {
                name: 'BUCCAP / BUCC / BUCSTS / BUCR',
                description: 'Base Die UCIe Channel Configuration & Status MMIO register group.',
              },
            ],
            notes: 'Error recovery requirements.',
            sourceCitation: 'OCP DSSD v2.8, Section 4.8.7',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8, Section 4.8.7',
      },
      {
        id: 'ent-pcie',
        name: 'PCIe Endpoint',
        shortLabel: 'PCIe',
        category: 'interconnect',
        planeTags: ['in-band-data'],
        parentId: null,
        zoneColor: '#7c3aed',
        iconType: 'link',
        summary: 'PCIe Gen6 endpoint',
        deepDetails: 'FLR and MSI-X.',
        specOverlays: [
          {
            specName: 'PCIe Base 6.0',
            sectionRef: 'Section 7.5.3',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'PXDC.IFLR (Initiate Function Level Reset)',
                bits: '15',
                description: 'Writing 1b initiates a Function Level Reset on this PCIe Function.',
              },
              {
                name: 'BUCC.WLS',
                description: 'UCIe channel width & lane status field.',
              },
            ],
            notes: 'PCIe control fields.',
            sourceCitation: 'PCIe Base 6.0, Section 7.5.3',
          },
        ],
        sourceCitation: 'PCIe Base 6.0, Section 7.5',
      },
      {
        id: 'ent-mi',
        name: 'NVMe-MI Management Endpoint',
        shortLabel: 'NVMe-MI',
        category: 'management',
        planeTags: ['oob-management'],
        parentId: null,
        zoneColor: '#0891b2',
        iconType: 'cpu',
        summary: 'Out-of-band management',
        deepDetails: 'NVMe-MI DW0 header.',
        specOverlays: [
          {
            specName: 'NVMe-MI 2.2',
            sectionRef: 'Section 3.1',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CSI',
                bits: '0',
                description: 'Command Slot Identifier selecting slot 0 or slot 1 in NVMe-MI message header DW0.',
              },
              {
                name: 'SCS.OLS',
                bits: '0',
                description: 'Management-endpoint local view of online status.',
              },
            ],
            notes: 'NVMe-MI header.',
            sourceCitation: 'NVMe-MI 2.2, Section 3.1',
          },
        ],
        sourceCitation: 'NVMe-MI 2.2, Section 3.1',
      },
    ],
    buses: [],
    flows: [],
    glossary,
  };
}

function matchedTokens(segments: SpecTextSegment[]): string[] {
  return segments
    .filter((s): s is Extract<SpecTextSegment, { kind: 'term' }> => s.kind === 'term')
    .map((s) => s.matchedText);
}

describe('specGlossary engine', () => {
  it('tokenizes FDP Step 3 prose with exact boundary accuracy and lossless round-trip', () => {
    const index = buildSpecGlossaryIndex(makeGlossaryTestDataset());
    const fdpStep3 =
      'Host constructs a 64B NVM Write SQE (Opcode 01h) setting CDW12.DTYPE=02h (bits 23:20), CETYPE=0h (bits 19:16), and CDW13.DSPEC (bits 31:16) carrying the 16-bit Placement Identifier (PID). With RGIF=4, bits 31:28 encode RGID=1h and bits 27:16 encode PHNDL=002h (PID=0x1002); with RGIF=0 (Single RG), all 16 DSPEC bits encode PHNDL. CDW13.DSM[7:0] optionally supplies INCPRS, SEQREQ, AL, and AF hints. Writes with DTYPE=00h default to PHNDL=0h and a controller-chosen RG.';

    const segments = tokenizeSpecText(fdpStep3, index, 'ent-fdp');

    // Lossless text round-trip
    expect(segments.map((s) => s.text).join('')).toBe(fdpStep3);

    const tokens = matchedTokens(segments);
    expect(tokens).toEqual([
      'SQE',
      'Opcode 01h',
      'CDW12.DTYPE',
      'CETYPE',
      'CDW13.DSPEC',
      'PID',
      'RGIF',
      'RGID',
      'PHNDL',
      'PID',
      'RGIF',
      'DSPEC',
      'PHNDL',
      'CDW13.DSM',
      'INCPRS',
      'SEQREQ',
      'AL',
      'AF',
      'DTYPE',
      'PHNDL',
    ]);

    // Pure hex literal 0x1002 and value suffixes (=02h, [7:0]) are never highlighted
    expect(tokens).not.toContain('0x1002');
    expect(tokens).not.toContain('02h');
    expect(tokens).not.toContain('002h');
  });

  it('tokenizes OCP EREC prose with exact wins over prefix fallback, range stops, and compound guards', () => {
    const index = buildSpecGlossaryIndex(makeGlossaryTestDataset());
    const erecProse =
      'On panic (<2s per CRASH-5), controller sets CSTS.CFS=1b, latches Log C1h per EREC-4, executes EREC-FUNC-2 (and EREC-FUNC-2..5), checks EREC-99 and EREC-FUNC-9 fallback, resets via CC.EN 1b->0b or PERST#, and ignores BOGUS-FUNC-2.';

    const segments = tokenizeSpecText(erecProse, index, 'ent-ocp-erec');
    expect(segments.map((s) => s.text).join('')).toBe(erecProse);

    const termSegments = segments.filter(
      (s): s is Extract<SpecTextSegment, { kind: 'term' }> => s.kind === 'term',
    );
    expect(termSegments.map((s) => s.matchedText)).toEqual([
      'CRASH-5',
      'CSTS.CFS',
      'Log C1h',
      'EREC-4',
      'EREC-FUNC-2',
      'EREC-FUNC-2',
      'EREC-99',
      'EREC-FUNC-9',
      'CC.EN',
      'PERST#',
    ]);

    // Exact EREC-4 beats both Layer 2 compound EREC-1..5 and Layer 1 prefix fallback
    const erec4 = termSegments.find((s) => s.matchedText === 'EREC-4');
    expect(erec4?.entry.id).toBe('gloss-test-erec-4');
    expect(erec4?.entry.source).toBe('glossary');
    expect(erec4?.entry.matchedViaPrefix).toBeUndefined();

    // Exact EREC-FUNC-2 wins over EREC prefix fallback
    const erecFunc2 = termSegments.find((s) => s.matchedText === 'EREC-FUNC-2');
    expect(erecFunc2?.entry.id).toBe('gloss-test-erec-func-2');
    expect(erecFunc2?.entry.source).toBe('glossary');

    // Unknown numbered EREC-99 and EREC-FUNC-9 resolve cleanly via prefixPattern: 'EREC'
    const erec99 = termSegments.find((s) => s.matchedText === 'EREC-99');
    expect(erec99?.entry.source).toBe('prefix');
    expect(erec99?.entry.matchedViaPrefix).toBe('EREC');
    expect(erec99?.entry.id).toBe('gloss-test-erec-family');

    const erecFunc9 = termSegments.find((s) => s.matchedText === 'EREC-FUNC-9');
    expect(erecFunc9?.entry.source).toBe('prefix');
    expect(erecFunc9?.entry.matchedViaPrefix).toBe('EREC');

    // BOGUS-FUNC-2 must NOT falsely trigger FUNC-2 inside an unknown uppercase compound prefix
    expect(termSegments.some((s) => s.matchedText === 'FUNC-2')).toBe(false);

    // Direct lookup API also resolves prefix fallback
    const lookedUp = lookupSpecTerm('EREC-77', index);
    expect(lookedUp?.source).toBe('prefix');
    expect(lookedUp?.matchedViaPrefix).toBe('EREC');
  });

  it('produces zero false matches on normal English prose, substrings, URLs, and pure hex numbers', () => {
    const index = buildSpecGlossaryIndex(makeGlossaryTestDataset());

    const englishProse =
      'In general, a user can log in or set a cap at the max or min end of the bit field to get an id, switch modes, run al/af/pi/ru checks, inspect VALID HAL STAFF SPID CAPABLE Controller-ID strings, read 0x1002 and 0xCAFE and 0xALAF and 02h, or open https://nvmexpress.org/EREC-1/CDW13.DSPEC?RGIF=4&PID=1 for reference.';

    const segments = tokenizeSpecText(englishProse, index);
    expect(segments.map((s) => s.text).join('')).toBe(englishProse);
    expect(matchedTokens(segments)).toEqual([]);

    // Case-insensitive multi-word Layer 1 concept phrases still match cleanly
    const phraseProse = 'Controller schedules wear leveling across NAND blocks.';
    const phraseSegments = tokenizeSpecText(phraseProse, index);
    expect(matchedTokens(phraseSegments)).toEqual(['wear leveling']);
  });

  it('auto-harvests Layer 2 dotted registers, BitfieldStrip fields, ranges, and honors contextEntityId precedence', () => {
    const index = buildSpecGlossaryIndex(makeGlossaryTestDataset());

    // Layer 2 BitfieldStrip dotted register + RSVD excluded
    expect(index.lookup('CC.EN')?.source).toBe('bitfield');
    expect(index.lookup('CC.EN')?.bitsOrValues).toContain('Bit 0');
    expect(index.lookup('CC.RSVD')).toBeUndefined();
    expect(index.lookup('RSVD')).toBeUndefined();

    // Layer 2 specOverlay fields, ranges, comma lists, slash lists, and label-hex tokens
    expect(index.lookup('CSTS.RDY')?.source).toBe('registry-field');
    expect(index.lookup('PXDC.IFLR')?.source).toBe('registry-field');
    expect(index.lookup('BUCC.WLS')?.source).toBe('registry-field');
    expect(index.lookup('DCLP-12')?.source).toBe('registry-field');
    expect(index.lookup('DCLP-15')?.source).toBe('registry-field');
    expect(index.lookup('BUCCAP')?.source).toBe('registry-field');
    expect(index.lookup('Feature 1Dh')?.kind).toBe('command-log');

    // Multi-meaning Layer 1 disambiguation via contextEntityId (AER: NVMe vs PCIe)
    expect(index.lookup('AER', 'ent-nvme-ctrl')?.id).toBe('gloss-test-aer-nvme');
    expect(index.lookup('AER', 'ent-pcie')?.id).toBe('gloss-test-aer-pcie');

    // Entity-local Layer 2 register-field wins when Layer 1 entry is scoped strictly to another entity
    expect(index.lookup('CSI', 'ent-nvme-ctrl')?.id).toBe('gloss-test-csi-nvme');
    expect(index.lookup('CSI', 'ent-mi')?.ownerEntityId).toBe('ent-mi');
    expect(index.lookup('CSI', 'ent-mi')?.source).toBe('registry-field');

    // Pure Layer 2 disambiguation across two entities defining SCS.OLS
    expect(index.lookup('SCS.OLS', 'ent-nvme-ctrl')?.ownerEntityId).toBe('ent-nvme-ctrl');
    expect(index.lookup('SCS.OLS', 'ent-mi')?.ownerEntityId).toBe('ent-mi');
  });

  it('ranks multi-entry Layer 1 context collisions (CA, RID, KV) by exact > ancestor/descendant > root domain > fallback', () => {
    const base = makeGlossaryTestDataset();
    // Build distinct domain trees with nested children/cousins
    const domainEntities: AtlasDataset['entities'] = [
      { ...base.entities[0], id: 'root-pcie', parentId: null },
      { ...base.entities[0], id: 'pcie-tl', parentId: 'root-pcie' },
      { ...base.entities[0], id: 'pcie-aer', parentId: 'root-pcie' },
      { ...base.entities[0], id: 'pcie-tl-sub', parentId: 'pcie-tl' },

      { ...base.entities[0], id: 'root-sec', parentId: null },
      { ...base.entities[0], id: 'sec-spdm', parentId: 'root-sec' },
      { ...base.entities[0], id: 'sec-tcg', parentId: 'root-sec' },

      { ...base.entities[0], id: 'root-hbf', parentId: null },
      { ...base.entities[0], id: 'hbf-axi', parentId: 'root-hbf' },
      { ...base.entities[0], id: 'hbf-ctrl', parentId: 'root-hbf' },

      { ...base.entities[0], id: 'root-host', parentId: null },
      { ...base.entities[0], id: 'host-cpu', parentId: 'root-host' },
      { ...base.entities[0], id: 'host-gpu', parentId: 'root-host' },

      { ...base.entities[0], id: 'root-nvme', parentId: null },
      { ...base.entities[0], id: 'nvme-kv', parentId: 'root-nvme' },
      { ...base.entities[0], id: 'nvme-ns', parentId: 'root-nvme' },
    ];

    const collisionGlossary: GlossaryTerm[] = [
      {
        id: 'gloss-col-ca-pcie',
        term: 'CA',
        kind: 'protocol-concept',
        fullName: 'Completer Abort',
        meaning: 'PCIe Completion status indicating an unrecoverable completer error.',
        specName: 'PCIe Base 6.0',
        sourceCitation: 'PCIe Base 6.0, Section 2.2.9',
        relatedEntityIds: ['pcie-tl'],
      },
      {
        id: 'gloss-col-ca-cert',
        term: 'CA',
        kind: 'protocol-concept',
        fullName: 'Certificate Authority',
        meaning: 'Trusted X.509/DICE root issuing device attestation certificates.',
        specName: 'OCP DSSD v2.8',
        sourceCitation: 'OCP DSSD v2.8, Security Section',
        relatedEntityIds: ['sec-spdm'],
      },
      {
        id: 'gloss-col-rid-pcie',
        term: 'RID',
        kind: 'register-field',
        fullName: 'PCIe Requester/Routing ID',
        meaning: '16-bit Bus/Device/Function identifier routing PCIe TLPs.',
        specName: 'PCIe Base 6.0',
        sourceCitation: 'PCIe Base 6.0, Section 2.2.6',
        relatedEntityIds: ['pcie-tl'],
      },
      {
        id: 'gloss-col-rid-axi',
        term: 'RID',
        kind: 'register-field',
        fullName: 'AXI Read Transaction ID',
        meaning: 'AXI R-Channel read response identifier matching ARID.',
        specName: 'OCP HBF v0.7.0',
        sourceCitation: 'OCP HBF v0.7.0, AXI Section',
        relatedEntityIds: ['hbf-axi'],
      },
      {
        id: 'gloss-col-kv-nvme',
        term: 'KV',
        kind: 'protocol-concept',
        fullName: 'NVMe Key Value Command Set',
        meaning: 'NVMe command set storing variable-length key/value pairs.',
        specName: 'NVMe KV Command Set',
        sourceCitation: 'NVMe Base 2.4 / KV',
        relatedEntityIds: ['nvme-kv'],
      },
      {
        id: 'gloss-col-kv-llm',
        term: 'KV',
        kind: 'protocol-concept',
        fullName: 'Key-Value Attention Cache Tensor',
        meaning: 'Transformer inference Key/Value attention state cached in HBM/HBF.',
        specName: 'OCP HBF v0.7.0',
        sourceCitation: 'OCP HBF v0.7.0, Section 1',
        relatedEntityIds: ['host-cpu', 'root-hbf'],
      },
    ];

    const colIndex = buildSpecGlossaryIndex({
      entities: domainEntities,
      buses: [],
      flows: [],
      glossary: collisionGlossary,
    });

    // Exact match
    expect(colIndex.lookup('CA', 'sec-spdm')?.id).toBe('gloss-col-ca-cert');
    expect(colIndex.lookup('CA', 'pcie-tl')?.id).toBe('gloss-col-ca-pcie');
    expect(colIndex.lookup('RID', 'hbf-axi')?.id).toBe('gloss-col-rid-axi');
    expect(colIndex.lookup('KV', 'host-cpu')?.id).toBe('gloss-col-kv-llm');
    expect(colIndex.lookup('KV', 'nvme-kv')?.id).toBe('gloss-col-kv-nvme');

    // Ancestor / descendant lineage match
    expect(colIndex.lookup('CA', 'pcie-tl-sub')?.id).toBe('gloss-col-ca-pcie');
    expect(colIndex.lookup('CA', 'root-sec')?.id).toBe('gloss-col-ca-cert');
    expect(colIndex.lookup('KV', 'hbf-ctrl')?.id).toBe('gloss-col-kv-llm');

    // Same root domain (sibling/cousin entity not directly listed in relatedEntityIds)
    expect(colIndex.lookup('CA', 'sec-tcg')?.id).toBe('gloss-col-ca-cert');
    expect(colIndex.lookup('CA', 'pcie-aer')?.id).toBe('gloss-col-ca-pcie');
    expect(colIndex.lookup('RID', 'hbf-ctrl')?.id).toBe('gloss-col-rid-axi');
    expect(colIndex.lookup('RID', 'pcie-aer')?.id).toBe('gloss-col-rid-pcie');
    expect(colIndex.lookup('KV', 'host-gpu')?.id).toBe('gloss-col-kv-llm');
    expect(colIndex.lookup('KV', 'nvme-ns')?.id).toBe('gloss-col-kv-nvme');

    // Fallback when context is null/unrelated -> first registered entry
    expect(colIndex.lookup('CA', null)?.id).toBe('gloss-col-ca-pcie');
    expect(colIndex.lookup('RID', 'unknown-entity')?.id).toBe('gloss-col-rid-pcie');
  });

  it('meets <5ms tokenization performance budget on long technical paragraphs against the full live dataset', () => {
    const liveDataset = loadAtlasRegistry();
    const index = buildSpecGlossaryIndex(liveDataset);

    const baseParagraph =
      'Host constructs a 64B NVM Write SQE (Opcode 01h) setting CDW12.DTYPE=02h (bits 23:20), CETYPE=0h (bits 19:16), and CDW13.DSPEC (bits 31:16) carrying the 16-bit Placement Identifier (PID). With RGIF=4, bits 31:28 encode RGID=1h and bits 27:16 encode PHNDL=002h (PID=0x1002); CDW13.DSM[7:0] optionally supplies INCPRS, SEQREQ, AL, and AF hints. On panic (<2s per CRASH-5), the controller sets CSTS.CFS=1b, populates Log C1h per EREC-4, executes EREC-FUNC-2..5, checks CC.EN and CSTS.RDY, and triggers PXDC.IFLR or PERST# if needed. ';
    const longParagraph = baseParagraph.repeat(6); // ~3,200 characters

    // Warm up JIT once
    tokenizeSpecText(longParagraph, index);

    const runs = 10;
    const start = performance.now();
    for (let r = 0; r < runs; r += 1) {
      const segs = tokenizeSpecText(longParagraph, index);
      expect(segs.map((s) => s.text).join('')).toBe(longParagraph);
    }
    const avgMs = (performance.now() - start) / runs;
    expect(avgMs).toBeLessThan(5);
  });

  it('audits whole-spec Layer 1 + Layer 2 coverage across the entire live registry dataset', () => {
    const liveDataset = loadAtlasRegistry();
    const index = buildSpecGlossaryIndex(liveDataset);

    expect(index.exactKeyCount).toBeGreaterThan(200);

    // Core dotted register fields from across NVMe, PCIe, OCP HBF must resolve even via Layer 2
    const coreDottedRegisters = [
      'CC.EN',
      'CSTS.RDY',
      'CSTS.CFS',
      'CAP.DSTRD',
      'CAP.CPS',
      'AQA.ASQS',
      'AQA.ACQS',
      'PXDC.IFLR',
      'PXDCAP.FLRC',
      'BUCC.WLS',
      'PMRSTS.NRDY',
      'CDW12.DTYPE',
      'CDW13.DSPEC',
      'CDW13.DSM',
      'CMD.BME',
      'CMD.MSE',
    ];
    for (const reg of coreDottedRegisters) {
      const resolved = index.lookup(reg);
      expect(resolved, `Expected dotted register ${reg} to resolve in live index`).toBeDefined();
    }

    // Collect all prose & field names across all entities, buses, and flows for coverage visibility
    const allTexts: string[] = [];
    const overlayDotted = new Set<string>();
    const proseDotted = new Set<string>();
    const allReqIds = new Set<string>();
    const dottedRe = /\b([A-Z][A-Z0-9_]*\.[A-Z][A-Z0-9_]*(?:\.[A-Z][A-Z0-9_]*)?)\b/g;

    const collectFromOverlay = (
      overlay: { notes: string; fieldsOrRegisters: Array<{ name: string; description: string }> },
    ): void => {
      allTexts.push(overlay.notes);
      for (const f of overlay.fieldsOrRegisters) {
        allTexts.push(f.name, f.description);
        for (const m of f.name.matchAll(dottedRe)) {
          if (!/(?:^|\.)(?:rsvd[a-z]?|reserved)$/i.test(m[1])) {
            overlayDotted.add(m[1]);
          }
        }
      }
    };

    for (const e of liveDataset.entities) {
      allTexts.push(e.summary, e.deepDetails);
      for (const ov of e.specOverlays) collectFromOverlay(ov);
    }
    for (const b of liveDataset.buses) {
      allTexts.push(b.summary);
      for (const ov of b.specOverlays) collectFromOverlay(ov);
    }
    for (const fl of liveDataset.flows) {
      allTexts.push(fl.summary);
      for (const step of fl.steps) {
        allTexts.push(step.title, step.explanation);
        for (const ov of step.specOverlays) collectFromOverlay(ov);
      }
    }

    const reqIdRe = /\b([A-Z][A-Z0-9]*(?:-[A-Z][A-Z0-9]*)*-\d+)\b/g;
    for (const txt of allTexts) {
      for (const m of txt.matchAll(reqIdRe)) {
        // Ignore single-letter math/index expressions like N-1 or A-1
        if (/^[A-Z]-\d+$/.test(m[1])) continue;
        allReqIds.add(m[1]);
      }
      for (const m of txt.matchAll(dottedRe)) {
        if (!/(?:^|\.)(?:rsvd[a-z]?|reserved)$/i.test(m[1])) {
          proseDotted.add(m[1]);
        }
      }
    }

    const uncoveredOverlayDotted: string[] = [];
    for (const d of overlayDotted) {
      if (!index.lookup(d)) uncoveredOverlayDotted.push(d);
    }

    const uncoveredProseDotted: string[] = [];
    for (const d of proseDotted) {
      if (!index.lookup(d)) uncoveredProseDotted.push(d);
    }

    const uncoveredReqPrefixes = new Set<string>();
    let coveredReqCount = 0;
    for (const req of allReqIds) {
      if (index.lookup(req)) {
        coveredReqCount += 1;
      } else {
        const prefix = req.replace(/-\d+$/, '');
        uncoveredReqPrefixes.add(prefix);
      }
    }

    console.log(
      `[glossary-coverage] glossaryTerms=${liveDataset.glossary?.length ?? 0} exactKeys=${index.exactKeyCount} prefixRules=${index.prefixRuleCount} | overlayDotted=${overlayDotted.size - uncoveredOverlayDotted.length}/${overlayDotted.size} | proseDotted=${proseDotted.size - uncoveredProseDotted.length}/${proseDotted.size} | reqIds=${coveredReqCount}/${allReqIds.size}`,
    );
    if (uncoveredProseDotted.length > 0) {
      console.log(
        `[glossary-coverage] uncoveredProseDotted (${uncoveredProseDotted.length}):`,
        uncoveredProseDotted.sort().slice(0, 60),
      );
    }
    if (uncoveredReqPrefixes.size > 0) {
      console.log(
        `[glossary-coverage] uncoveredReqPrefixes (${uncoveredReqPrefixes.size}):`,
        [...uncoveredReqPrefixes].sort().slice(0, 60),
      );
    }

    // Zero false positives on ordinary English prose against the FULL live index!
    const ordinaryEnglish =
      'When a host driver submits a request in the kernel or checks a status bit at the end of a queue, it can log the result, set a cap or min/max limit, get an id, switch active modes, format a table, or read https://example.org/CC.EN/EREC-1 and 0x1002 without spurious highlights.';
    expect(matchedTokens(tokenizeSpecText(ordinaryEnglish, index))).toEqual([]);

    // Generic protocol/hardware acronyms must NEVER be over-harvested as narrow Layer 2 fields
    const bannedLayer2Acronyms = [
      'NVMe',
      'PCIe',
      'NAND',
      'DRAM',
      'PHY',
      'CRC',
      'GUID',
      'CMD',
      'DMTF',
      'IETF',
      'COSE',
    ];
    for (const tok of bannedLayer2Acronyms) {
      const resolved = index.lookup(tok);
      if (resolved) {
        expect(
          resolved.source,
          `Token "${tok}" must not be auto-harvested as narrow Layer 2 (${resolved.id}: ${resolved.fullName})`,
        ).toBe('glossary');
      }
    }

    // Every dotted register explicitly listed in any overlay's fieldsOrRegisters must be harvested
    expect(uncoveredOverlayDotted).toEqual([]);

    // Verify live cross-domain context disambiguation (CA, RID, KV) across real entity IDs
    expect(index.lookup('CA', 'spdm-dice-rot')?.id).toBe('gloss-pcie-host-root-ca');
    expect(index.lookup('CA', 'pcie-transaction-layer')?.id).toBe('gloss-pcie-host-ca');
    expect(index.lookup('RID', 'hbf-axi-link-layer')?.id).toBe('gloss-ocp-hbf-axi-rid');
    expect(index.lookup('RID', 'pcie-transaction-layer')?.id).toBe('gloss-pcie-host-bdf');
    expect(index.lookup('KV', 'host-cpu-core')?.id).toBe('gloss-pcie-host-kv-cache');
    expect(index.lookup('KV', 'nvme-zns-kv-extensions')?.id).toBe('gloss-nvme-kv');
  });
});
