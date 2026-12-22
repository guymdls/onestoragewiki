import type { Flow } from '../../schema/atlas';

export const flows: Flow[] = [
  {
    id: 'flow-fdp-placement-write-ruh',
    title: 'Flexible Data Placement (FDP) Write, RUH Isolation & Rollover',
    domain: 'nvme-storage-namespaces',
    summary:
      'Endurance-Group FDP enablement (Log 20h, Feature 1Dh), Namespace Placement Handle List & Data Placement Directive (DTYPE=02h), Write CDW13.DSPEC PID (RGID:PHNDL) & DSM routing, RUAMW decrement, implicit/manual RUH rollover (I/O Mgmt Send MO=01h), and FDP Events Log 23h (0h/03h/80h/81h).',
    triggerPaths: [
      'fdp-enable-and-write',
      'fdp-ru-rollover',
      'fdp-invalid-pid',
    ],
    parameters: [
      {
        id: 'fdpConfig',
        label: 'FDP Config Profile',
        type: 'enum',
        defaultValue: 'fdp-die-placement',
        options: [
          {
            value: 'fdp-die-placement',
            label: 'FDPDP (NRG=4, RGIF=4, Die-Aligned)',
            description:
              'OCP DSSD v2.8 Section 6.1.4 FDPDP-1/2: NRG matches flash dies, upper 4 PID bits select RGID and lower 12 bits select PHNDL.',
          },
          {
            value: 'fdp-srg-isolated',
            label: 'FDPSRG2 (NRG=1, RGIF=0, >=8 RUHs)',
            description:
              'OCP DSSD v2.8 Section 6.1.3 FDPSRG2-1/2: Single Reclaim Group (NRG=1, VWCP=0b, >=8 namespaces, immutable RUNS).',
          },
        ],
      },
      {
        id: 'ruhType',
        label: 'RUH Isolation Type (RUHT)',
        type: 'enum',
        defaultValue: 'persistently-isolated',
        options: [
          {
            value: 'persistently-isolated',
            label: 'Persistently Isolated (RUHT=2h)',
            description:
              'Controller GC relocation keeps user data strictly within the same RUH inside the same Reclaim Group.',
          },
          {
            value: 'initially-isolated',
            label: 'Initially Isolated (RUHT=1h)',
            description:
              'Host writes are initially isolated per RUH; GC may combine data across Initially Isolated RUHs in the same RG and log Event 80h.',
          },
        ],
      },
      {
        id: 'validPid',
        label: 'Valid DSPEC PID',
        type: 'boolean',
        defaultValue: true,
      },
      {
        id: 'manualRollover',
        label: 'Host I/O Mgmt Send Rollover (MO=01h)',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    steps: [
      {
        id: 'fdp-step-1-enable',
        title: 'Inspect Log 20h & Enable FDP on Endurance Group (Feature 1Dh)',
        explanation:
          'Host verifies Identify Controller FDPS=1b, deletes any namespaces in target Endurance Group ENDGID=0001h (else Feature 1Dh aborts with Command Sequence Error), reads FDP Configurations Log 20h for valid FDPCV=1b descriptors (RUNS, NRG, RGIF, NRUH, ERUTL, FDPVWC), and issues Set Features FID=1Dh (CDW11.ENDGID=0001h, CDW12.FDPCIDX, CDW12.FDPE=1b, SV=1b if SSFS=1b). Changing Feature 1Dh clears FDP Statistics Log 22h and FDP Events Log 23h.',
        focusEntityId: 'nvme-fdp-subsystem',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-endurance-group',
          'nvme-domain',
          'nvme-fdp-subsystem',
          'nvme-fdp-reclaim-group',
          'ssd-ftl-engine',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-eg',
          'bus-eg-to-domain',
          'bus-fdp-to-eg',
          'bus-fdp-subsys-to-rg',
          'bus-fdp-subsys-to-ftl',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Admin SQ slot 0 queues Set Features FID=1Dh (ENDGID=0001h, FDPE=1b)',
            pointerUpdates: [{ pointerId: 'asq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'SetFeat 1Dh',
                hex: '0x09',
                state: 'active',
                meta: 'ENDGID=1, FDPE=1b, SV=1b',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-fdp-reclaim-group',
            kind: 'MappingTable',
            summary: 'FDP Reclaim Groups RG0..RG3 initialized from Log 20h descriptor',
            mappingUpdates: [
              {
                entryId: 'rg-0',
                meta: '8 RUHs | RUNS 4 GiB | FDPCV=1b Active',
                status: 'valid',
                mutated: true,
              },
              {
                entryId: 'rg-1',
                meta: '8 RUHs | RUNS 4 GiB | FDPCV=1b Active',
                status: 'valid',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'ssd-ftl-engine',
            kind: 'BitfieldStrip',
            summary: 'FTL switches allocation mode to FDP Reclaim Unit boundaries',
            bitfieldUpdates: [
              {
                fieldId: 'ftl-fdp-mode',
                valueHex: '0x1',
                valueBin: '1',
                description: 'FDP Mode Enabled (1b): FTL enforces RUH -> RU placement per ENDGID.',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'FDP Config Active -> Create NS',
            condition: 'Set Features 1Dh completes with Successful Completion (00h)',
            targetStepId: 'fdp-step-2-ns-create-directive',
          },
        ],
        whenTriggerPaths: ['fdp-enable-and-write', 'fdp-ru-rollover', 'fdp-invalid-pid'],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef:
              'Section 5.2.13.1.29 (Log 20h), Section 5.2.30.1.21 (Feature 1Dh), Section 8.1.12',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Set Features 1Dh CDW11 / CDW12',
                bits: '15:0',
                size: '4B',
                description:
                  'CDW11.ENDGID[15:0]; CDW12.FDPCIDX[15:8], CDW12.FDPE[0]=1b (requires SV=1b when ONCS.SSFS=1b).',
              },
              {
                name: 'FDP Configuration Descriptor (Log 20h)',
                offset: '23:00',
                size: 'Variable',
                description:
                  'FDPCV[7], FDPVWC[4], RGIF[3:0] (Byte 02); NRUH (05:04); NRG (11:08); RUNS (23:16); ERUTL (27:24).',
              },
            ],
            notes:
              'If namespaces already exist in the Endurance Group when changing Feature 1Dh, the controller aborts with Command Sequence Error.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figures 293-294 (pp. 319-320), Figures 499-500 (pp. 506-507), Section 8.1.12 (pp. 674-677)',
          },
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 6.1.1-6.1.4 (FDPG, FDPSRG, FDPDP)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'FDPSRG-1..8 / FDPDP-1..2',
                description:
                  'FDPSRG: NRG=1, >=8 RUHs, VWCP=0b, >=8 namespaces, immutable RUNS; FDPDP: NRG matches flash die count, >=8 RUHs.',
              },
            ],
            notes:
              'FDPG-2 requires clear disclosure of supported FDP Event Types and optional fields.',
            sourceCitation:
              'OCP Datacenter NVMe SSD Specification, Version 2.8, Sections 6.1.1-6.1.4 (pp. 216-217)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.30.1.21 (pp. 506-507) & Section 8.1.12 (pp. 674-677); OCP DSSD v2.8, Section 6.1 (pp. 216-217)',
      },
      {
        id: 'fdp-step-2-ns-create-directive',
        title: 'Create CSI 00h NS (Placement Handle List) & Enable Directive 02h',
        explanation:
          'Host creates an NVM Command Set (CSI=00h) namespace via Namespace Management (0Dh, SEL=0h) supplying NPHNDLS (<= min(NRUH, 128)) and the Placement Handle List (bytes 767:512) binding PHNDL 0..3 to RUHIDs (shared RUHIDs across namespaces require matching Format Index else Invalid Format; duplicate/out-of-range RUHIDs abort with Invalid Placement Handle List). Host then configures FDP Events via Feature 1Eh and enables Data Placement via Directive Send (19h, DOPER=01h, CDW11.DTYPE=00h, CDW12.DTYPE=02h, ENDIR=1b).',
        focusEntityId: 'nvme-namespace',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
          'nvme-namespace',
          'nvme-fdp-ruh',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-ns',
          'bus-ns-to-fdp-ruh',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Admin SQ queues NS Mgmt Create (0Dh) + Feature 1Eh + Directive Send (19h)',
            pointerUpdates: [
              { pointerId: 'asq-head', index: 1 },
              { pointerId: 'asq-tail', index: 3 },
            ],
            slotUpdates: [
              { index: 0, label: 'SetFeat 1Dh', hex: '0x09', state: 'completed', mutated: false },
              {
                index: 1,
                label: 'NS Create (PH)',
                hex: '0x0D',
                state: 'active',
                meta: 'CSI=00h, NPHNDLS=4',
                mutated: true,
              },
              {
                index: 2,
                label: 'DirSend 02h',
                hex: '0x19',
                state: 'queued',
                meta: 'DOPER=01h, ENDIR=1b',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-fdp-ruh',
            kind: 'MappingTable',
            summary: 'Namespace PHNDL 0..3 bound to RUH 0..3 (RUHA=1h Host Specified)',
            mappingUpdates: [
              {
                entryId: 'ruh-map-0',
                meta: 'RUHA=1h | RUHT=2h | RUAMW: 768K',
                status: 'valid',
                mutated: true,
              },
              {
                entryId: 'ruh-map-2',
                meta: 'RUHA=1h | RUHT=1h | RUAMW: 960K',
                status: 'valid',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'Admin CQ posts CQE DW0=NSID 1 and Directive 02h enabled',
            pointerUpdates: [{ pointerId: 'acq-tail', index: 2 }],
            slotUpdates: [
              {
                index: 0,
                label: '1Dh OK',
                hex: '0x00',
                state: 'completed',
                mutated: true,
              },
              {
                index: 1,
                label: 'NSID=1 OK',
                hex: '0x00',
                state: 'completed',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Proceed to FDP Write',
            condition: 'Data Placement Directive (DTYPE=02h) enabled on NSID 1',
            targetStepId: 'fdp-step-3-write-dspec',
          },
        ],
        whenTriggerPaths: ['fdp-enable-and-write', 'fdp-ru-rollover', 'fdp-invalid-pid'],
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 4.1.6.3-4.1.6.4 (Namespace Management Host Specified Fields, Fig. 134)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'NPHNDLS & Placement Handle List',
                offset: '393:392 / 767:512',
                description:
                  'NPHNDLS <= min(NRUH, 128); each 2B entry maps PHNDL i to RUHID. Log 21h reports RUHA=1h (Host Specified) or 2h (Controller Specified).',
              },
            ],
            notes:
              'Streams Directive (DTYPE=01h) cannot be enabled on a namespace in an FDP-enabled Endurance Group (aborts with Invalid Field in Command).',
            sourceCitation:
              'NVM Express NVM Command Set Specification, Revision 1.3, Section 4.1.6.3-4.1.6.4 & Figure 134 (pp. 111-112); NVMe Base 2.4, Section 8.1.9.3 (pp. 649-650)',
          },
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.30.1.22 (Feature 1Eh) & Section 8.1.9.4 (Data Placement Directive)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Feature 1Eh CDW11.PHNDL / NOET & CDW12.FDPEE',
                bits: '23:0 / 0',
                description:
                  'Enables or disables listed FDP Event Types (Figure 303) per RUH referenced by PHNDL.',
              },
            ],
            notes:
              'Enabling Data Placement Directive when FDP is disabled aborts with FDP Disabled.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figures 501-505 (pp. 507-508) & Section 8.1.9.4 (p. 653)',
          },
        ],
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Figure 134 (pp. 111-112); NVMe Base 2.4, Section 8.1.12 (pp. 674-678)',
      },
      {
        id: 'fdp-step-3-write-dspec',
        title: 'Host Submits Write (01h) with DTYPE=02h, CDW13.DSPEC PID & DSM',
        explanation:
          'Host constructs a 64B NVM Write SQE (Opcode 01h) setting CDW12.DTYPE=02h (bits 23:20), CETYPE=0h (bits 19:16), and CDW13.DSPEC (bits 31:16) carrying the 16-bit Placement Identifier (PID). With RGIF=4, bits 31:28 encode RGID=1h and bits 27:16 encode PHNDL=002h (PID=0x1002); with RGIF=0 (Single RG), all 16 DSPEC bits encode PHNDL. CDW13.DSM[7:0] optionally supplies INCPRS, SEQREQ, AL, and AF hints. Writes with DTYPE=00h default to PHNDL=0h and a controller-chosen RG.',
        focusEntityId: 'nvme-fdp-subsystem',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
          'nvme-namespace',
          'nvme-fdp-ruh',
          'nvme-fdp-reclaim-group',
          'nvme-fdp-subsystem',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-ns',
          'bus-ns-to-fdp-ruh',
          'bus-fdp-rg-to-ruh',
          'bus-fdp-subsys-to-rg',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'I/O SQ slot 0 queues Write (01h) with DTYPE=02h and DSPEC PID=0x1002',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'Wr PID=1002',
                hex: '0x01',
                state: 'active',
                meta: 'DTYPE=02h, NLB=63 (256 KiB)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-fdp-subsystem',
            kind: 'BitfieldStrip',
            summary: 'Write CDW13 DSPEC (RGID=1h, PHNDL=002h) and DSM hints decoded',
            bitfieldUpdates: [
              {
                fieldId: 'fdp-cdw13-rgid',
                valueHex: '0x1',
                valueBin: '0001',
                mutated: true,
              },
              {
                fieldId: 'fdp-cdw13-phndl',
                valueHex: '0x002',
                valueBin: '000000000010',
                mutated: true,
              },
              {
                fieldId: 'fdp-cdw13-seqreq',
                valueHex: '0x1',
                valueBin: '1',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Valid PID -> Resolve RUH',
            condition: 'validPid == true (RGID < NRG && PHNDL < NPHNDLS)',
            targetStepId: 'fdp-step-4-ruh-resolve',
          },
          {
            label: 'Invalid PID -> Event 03h',
            condition: 'validPid == false (RGID >= NRG || PHNDL >= NPHNDLS)',
            targetStepId: 'fdp-step-5-invalid-pid',
          },
        ],
        whenTriggerPaths: ['fdp-enable-and-write', 'fdp-ru-rollover', 'fdp-invalid-pid'],
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 3.3.6 (Write Command, Figures 71-72)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Write CDW12.DTYPE / CETYPE',
                bits: '23:20 / 19:16',
                description: 'DTYPE=02h selects Data Placement; CETYPE=0h enables DSPEC + DSM in CDW13.',
              },
              {
                name: 'Write CDW13.DSPEC & DSM',
                bits: '31:16 / 7:0',
                description:
                  'DSPEC carries 16-bit PID; DSM[7:0] carries INCPRS[7], SEQREQ[6], AL[5:4], AF[3:0].',
              },
            ],
            notes:
              'If DTYPE specifies an unsupported/disabled directive type when directives are enabled, controller aborts with Invalid Field in Command.',
            sourceCitation:
              'NVM Express NVM Command Set Specification, Revision 1.3, Figures 71-72 (pp. 54-55)',
          },
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Figures 296-297 (Placement Identifier RGIF=0h / RGIF>0h)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'PID Bit Split (Figure 297)',
                bits: '15:0',
                description:
                  'When RGIF > 0: RGID = PID[15:(16-RGIF)], PHNDL = PID[(15-RGIF):0]; RGID ignored when NRG=1h.',
              },
            ],
            notes:
              'Write commands without DTYPE=02h default to PHNDL=0h with controller-selected RGID.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figures 296-297 (pp. 321-322) & Section 8.1.12 (pp. 674-678)',
          },
        ],
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Figures 71-72 (pp. 54-55); NVMe Base 2.4, Figures 296-297 (pp. 321-322)',
      },
      {
        id: 'fdp-step-4-ruh-resolve',
        title: 'Map PID -> RUH -> Active Reclaim Unit & Decrement RUAMW',
        explanation:
          'Controller confirms RGID < NRG and PHNDL < NPHNDLS, translates PID=0x1002 via the namespace PHNDL table to RUH 2 inside Reclaim Group 1 (RU #4), and constrains FTL physical block allocation exclusively to RU #4. Writing 64 blocks decrements RUAMW in RU #4, updates FTL L2P entries, and increments HBMW and MBMW in FDP Statistics Log 22h. Hosts query current RUAMW and EARUTR via I/O Management Receive (MO=01h).',
        focusEntityId: 'nvme-fdp-ruh',
        activeEntityIds: [
          'nvme-namespace',
          'nvme-fdp-ruh',
          'nvme-fdp-reclaim-unit',
          'ssd-ftl-engine',
          'ssd-l2p-mapping-table',
        ],
        activeLinkIds: [
          'bus-ns-to-fdp-ruh',
          'bus-fdp-ruh-to-ru',
          'bus-fdp-to-ftl',
          'bus-ftl-to-l2p',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-fdp-ruh',
            kind: 'MappingTable',
            summary: 'PID 0x1002 resolved to RUH 2 -> RG1 / RU #4; RUAMW decremented by 64 blocks',
            mappingUpdates: [
              {
                entryId: 'ruh-map-2',
                targetValue: 'RUH 2 -> RG1 / RU #4',
                meta: 'Initially Isolated (1h) | RUAMW: 959,936',
                status: 'hit',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-fdp-reclaim-unit',
            kind: 'CellMatrix',
            summary: 'RG1 RU #4 absorbs write payload inside isolated erase boundary',
            cellUpdates: [
              {
                cellId: 'ru-rg1-0',
                state: 'active',
                label: 'RU4 (RUH2)',
                hex: '93%',
                tooltip: 'RG1 RU #4 | Bound to RUH 2 | RUAMW decremented after PID 0x1002 Write',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'ssd-l2p-mapping-table',
            kind: 'MappingTable',
            summary: 'FTL updates L2P indirection to NAND block inside RG1 RU #4',
            mappingUpdates: [
              {
                entryId: 'l2p-entry-2',
                targetValue: 'RG1/RU4 Ch4/Die0/Blk12/Pg3',
                status: 'remapped',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'RU Capacity Exhausted',
            condition: 'Incoming write NLB > remaining RUAMW',
            targetStepId: 'fdp-step-6-implicit-rollover',
          },
          {
            label: 'Host Manual Rollover',
            condition: 'manualRollover == true (I/O Mgmt Send MO=01h)',
            targetStepId: 'fdp-step-7-manual-rollover',
          },
        ],
        whenTriggerPaths: ['fdp-enable-and-write', 'fdp-ru-rollover'],
        whenParams: { validPid: true },
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 3.2.1.1 (Reclaim Unit Handle Status Descriptor, Figure 21)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'RUH Status Descriptor (32B)',
                offset: '31:00',
                size: '32B',
                description:
                  'PID (01:00), RUHID (03:02), EARUTR (07:04, seconds remaining), RUAMW (15:08, remaining writable logical blocks).',
              },
            ],
            notes:
              'RUAMW * Formatted LBA Size may differ from RUNS due to defect management or over-provisioning.',
            sourceCitation:
              'NVM Express NVM Command Set Specification, Revision 1.3, Section 3.2.1.1 Figure 21 (p. 26)',
          },
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.13.1.31 (FDP Statistics Log 22h) & Section 7.3 (I/O Mgmt Receive)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'HBMW / MBMW / MBE (Log 22h)',
                offset: '47:00',
                size: '48B',
                description:
                  '16B Host Bytes with Metadata Written, 16B Media Bytes with Metadata Written, 16B Media Bytes Erased.',
              },
            ],
            notes:
              'FDP Statistics Log 22h enables direct host calculation of Write Amplification Factor (WAF = MBMW / HBMW).',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figure 300 (pp. 323-324) & Section 7.3 (pp. 594-595)',
          },
        ],
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Figure 21 (p. 26); NVMe Base 2.4, Section 5.2.13.1.31 (pp. 323-324) & Section 8.1.12 (pp. 674-676)',
      },
      {
        id: 'fdp-step-5-invalid-pid',
        title: 'Invalid PID Fallback Placement & Log 23h Host Event 03h',
        explanation:
          'Because Write CDW13.DSPEC specifies an out-of-range PID (e.g., PID=0x900F where RGID >= NRG or PHNDL >= NPHNDLS), the controller does NOT abort the write. Instead, it selects a valid accessible Reclaim Group (RG0) and RUH (RUH 0) for placement and records Host Event Type 03h (Invalid Placement Identifier) in FDP Events Log 23h (FDPET=1b) if enabled on the selected RUH—storing the bad PID in bytes 03:02 (PIV=1) and the controller-chosen RGICD/RUHID in bytes 35:32 (LV=1).',
        focusEntityId: 'nvme-aer-cdq',
        activeEntityIds: [
          'nvme-fdp-subsystem',
          'nvme-fdp-reclaim-group',
          'nvme-fdp-ruh',
          'nvme-fdp-reclaim-unit',
          'nvme-namespace',
          'nvme-controller',
          'nvme-aer-cdq',
        ],
        activeLinkIds: [
          'bus-fdp-subsys-to-rg',
          'bus-fdp-rg-to-ruh',
          'bus-fdp-ruh-to-ru',
          'bus-ns-to-fdp-ruh',
          'bus-ctrl-to-ns',
          'bus-ctrl-to-aer-cdq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-fdp-subsystem',
            kind: 'BitfieldStrip',
            summary: 'Invalid DSPEC PID=0x900F detected (RGID 9 >= NRG 4)',
            bitfieldUpdates: [
              {
                fieldId: 'fdp-cdw13-rgid',
                valueHex: '0x9',
                valueBin: '1001',
                description: 'Invalid RGID (9 >= NRG=4): triggers fallback placement + Event 03h.',
                mutated: true,
              },
              {
                fieldId: 'fdp-cdw13-phndl',
                valueHex: '0x00F',
                valueBin: '000000001111',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-fdp-ruh',
            kind: 'MappingTable',
            summary: 'Controller redirects Invalid PID 0x900F to valid RG0 / RUH 0',
            mappingUpdates: [
              {
                entryId: 'ruh-map-0',
                meta: 'Fallback Target for PID 0x900F | Event 03h Logged',
                status: 'remapped',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: 'FDP Events Log 23h records Host Event 03h (Invalid PID)',
            pointerUpdates: [{ pointerId: 'cdq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'FDP Evt 03h',
                hex: '0x03',
                state: 'error',
                meta: 'PID=0x900F -> RGICD=0, RUHID=0',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['fdp-invalid-pid', 'fdp-enable-and-write'],
        whenParams: { validPid: false },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.13.1.32.1.4 (Invalid Placement Identifier Event 03h) & Section 8.1.12',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'FDP Event 03h Entry (Figure 303)',
                offset: '63:00',
                size: '64B',
                description:
                  'ETYP=03h; FDPEF (LV=1, NSIDV=1, PIV=1); PID=bad DSPEC; RGICD/RUHID=controller-selected target.',
              },
            ],
            notes:
              'Host should enable Invalid Placement Identifier (03h) across all RUHs via Feature 1Eh so fallback selection still emits the event.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Section 5.2.13.1.32.1.4 & Figure 303 (pp. 324-326), Section 8.1.12 (p. 675)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.13.1.32.1.4 (p. 326) & Section 8.1.12 (p. 675)',
      },
      {
        id: 'fdp-step-6-implicit-rollover',
        title: 'RU Capacity Exhausted -> Implicit RUH Rollover & Event 81h',
        explanation:
          'When a Write to PID 0x2003 (RUH 3 -> RG2 / RU #8) exhausts the remaining RUAMW (128K blocks), the controller seals RU #8 (RUAMW=0), atomically rebinds RUH 3 to an empty erased Reclaim Unit within the same Reclaim Group (RG2 / RU #10), and logs Controller Event Type 81h (Implicitly Modified Reclaim Unit Handle) in Log Page 23h (FDPET=0b). Expiry of ERUTL similarly triggers reassignment and Host Event 1h.',
        focusEntityId: 'nvme-fdp-reclaim-unit',
        activeEntityIds: [
          'nvme-fdp-ruh',
          'nvme-fdp-reclaim-unit',
          'ssd-ftl-engine',
          'nvme-controller',
          'nvme-aer-cdq',
        ],
        activeLinkIds: [
          'bus-fdp-ruh-to-ru',
          'bus-fdp-to-ftl',
          'bus-ctrl-to-ftl',
          'bus-ctrl-to-aer-cdq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-fdp-reclaim-unit',
            kind: 'CellMatrix',
            summary: 'RG2 RU #8 sealed full; RUH 3 rolls over to empty RG2 RU #10',
            cellUpdates: [
              {
                cellId: 'ru-rg2-0',
                state: 'full',
                label: 'RU8 (FULL)',
                hex: '0%',
                tooltip: 'RG2 RU #8 | Written to Capacity (RUAMW = 0)',
                mutated: true,
              },
              {
                cellId: 'ru-rg2-2',
                state: 'active',
                label: 'RU10 (RUH3)',
                hex: '98%',
                tooltip: 'RG2 RU #10 | Newly bound to RUH 3 after implicit rollover',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-fdp-ruh',
            kind: 'MappingTable',
            summary: 'RUH 3 updated to RG2 / RU #10 with full RUAMW',
            mappingUpdates: [
              {
                entryId: 'ruh-map-3',
                targetValue: 'RUH 3 -> RG2 / RU #10',
                meta: 'Persistently Isolated (2h) | RUAMW: 1,000K',
                status: 'remapped',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: 'FDP Events Log 23h records Controller Event 81h (Implicitly Modified RUH)',
            pointerUpdates: [{ pointerId: 'cdq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'FDP Evt 81h',
                hex: '0x81',
                state: 'active',
                meta: 'RGICD=2, RUHID=3 implicit rollover',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Proceed to GC & Dealloc',
            condition: 'Verify RUH isolation and RU-aligned deallocation',
            targetStepId: 'fdp-step-8-gc-isolation-dealloc',
          },
        ],
        whenTriggerPaths: ['fdp-ru-rollover'],
        whenParams: { validPid: true },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.13.1.32.2.2 (Event 81h) & Section 8.1.12',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Controller Event 81h / Host Event 1h',
                offset: '00',
                size: '1B',
                description:
                  '81h: Implicitly Modified RUH (e.g., write > remaining RUAMW); 1h: Reclaim Unit Time Limit Exceeded (ERUTL expiry).',
              },
            ],
            notes:
              'A Reclaim Unit may only be referenced by one Reclaim Unit Handle at any point in time.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Section 5.2.13.1.32.2.2 (p. 327) & Section 8.1.12 (pp. 675-676)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.13.1.32 (pp. 325-327) & Section 8.1.12 (pp. 675-676)',
      },
      {
        id: 'fdp-step-7-manual-rollover',
        title: 'Host Triggers Rollover via I/O Mgmt Send (MO=01h) -> Event 0h',
        explanation:
          'Host submits I/O Management Send (CDW10.MO=01h Reclaim Unit Handle Update, CDW10.MOS=NPID <= min(MAXPIDS, NRG*NRUH)) with a Placement Identifier List containing PID=0x0000. Because RG0 / RU #0 already holds user data but is not yet written to capacity, the controller switches RUH 0 to empty RG0 / RU #3 and logs Host Event Type 0h (Reclaim Unit Not Fully Written To Capacity) in Log 23h.',
        focusEntityId: 'nvme-io-sq',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
          'nvme-aer-cdq',
          'nvme-namespace',
          'nvme-fdp-ruh',
          'nvme-fdp-reclaim-unit',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-aer-cdq',
          'bus-ctrl-to-ns',
          'bus-ns-to-fdp-ruh',
          'bus-fdp-ruh-to-ru',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'I/O SQ submits I/O Mgmt Send (MO=01h, NPID=0 -> 1 PID: 0x0000)',
            pointerUpdates: [
              { pointerId: 'iosq-head', index: 1 },
              { pointerId: 'iosq-tail', index: 2 },
            ],
            slotUpdates: [
              {
                index: 1,
                label: 'IOMgmtSnd 01h',
                hex: '0x1D',
                state: 'active',
                meta: 'MO=01h, PID List=[0x0000]',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-fdp-reclaim-unit',
            kind: 'CellMatrix',
            summary: 'RG0 RU #0 retired early; RUH 0 switches to empty RG0 RU #3',
            cellUpdates: [
              {
                cellId: 'ru-rg0-0',
                state: 'full',
                label: 'RU0 (PARTIAL)',
                hex: '25%',
                tooltip: 'RG0 RU #0 | Retired before capacity -> Host Event 0h',
                mutated: true,
              },
              {
                cellId: 'ru-rg0-3',
                state: 'active',
                label: 'RU3 (RUH0)',
                hex: '100%',
                tooltip: 'RG0 RU #3 | Fresh empty RU assigned to RUH 0',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-fdp-ruh',
            kind: 'MappingTable',
            summary: 'PID 0x0000 (RUH 0) now targets RG0 / RU #3',
            mappingUpdates: [
              {
                entryId: 'ruh-map-0',
                targetValue: 'RUH 0 -> RG0 / RU #3',
                meta: 'Persistently Isolated (2h) | RUAMW: 1,024K',
                status: 'remapped',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Proceed to GC & Dealloc',
            condition: 'Verify GC isolation and RU-aligned deallocation',
            targetStepId: 'fdp-step-8-gc-isolation-dealloc',
          },
        ],
        whenTriggerPaths: ['fdp-ru-rollover', 'fdp-enable-and-write'],
        whenParams: { validPid: true, manualRollover: true },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 7.4.1 (I/O Mgmt Send MO=01h, Figures 655-657) & Section 5.2.13.1.32.1.1',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'I/O Management Send CDW10 (MO=01h)',
                bits: '31:16 / 7:0',
                description:
                  'MOS=NPID (0-based <= min(MAXPIDS, NRG*NRUH)), MO=01h. Invalid PID or NPID > MAXPIDS aborts with Invalid Field in Command; disabled FDP aborts with FDP Disabled.',
              },
            ],
            notes:
              'If the referenced RU already contains user data and is not full, rolling over via MO=01h logs Host Event 0h (RU Not Fully Written To Capacity).',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figures 655-657 (pp. 596-597) & Section 5.2.13.1.32.1.1 (p. 326)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 7.4.1 (pp. 596-597) & Section 5.2.13.1.32.1.1 (p. 326)',
      },
      {
        id: 'fdp-step-8-gc-isolation-dealloc',
        title: 'GC Relocation Isolation (RUHT 1h vs 2h) & Whole-RU Deallocate',
        explanation:
          'Within each Reclaim Group, GC relocation obeys RUHT: Persistently Isolated (RUHT=2h, OCP FDPSRG2-2) relocates valid pages solely within the same RUH, whereas Initially Isolated (RUHT=1h, OCP FDPSRG-4) may consolidate across Initially Isolated RUHs in the same RG and log Controller Event 80h (Media Reallocated, NVM Command Set 1.3 Fig. 116). Host issues Dataset Management (09h, AD=1b) aligned to an entire RU (RG3 RU #15) to reclaim full erase blocks with WAF ≈ MBMW/HBMW ≈ 1.0.',
        focusEntityId: 'ssd-gc-wear-leveling',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-aer-cdq',
          'nvme-namespace',
          'nvme-fdp-ruh',
          'nvme-fdp-reclaim-unit',
          'ssd-ftl-engine',
          'ssd-gc-wear-leveling',
          'ssd-nand-channel-ctrl',
          'nand-die',
          'nand-plane',
          'nand-block',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-aer-cdq',
          'bus-ctrl-to-ns',
          'bus-ns-to-fdp-ruh',
          'bus-fdp-ruh-to-ru',
          'bus-fdp-to-ftl',
          'bus-gc-to-ftl',
          'bus-ftl-to-nandctrl',
          'bus-nandctrl-to-die',
          'bus-die-to-plane',
          'bus-plane-to-block',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-fdp-reclaim-unit',
            kind: 'CellMatrix',
            summary: 'RG3 RU #15 deallocated via DSM AD=1b and erased without valid-page copy',
            cellUpdates: [
              {
                cellId: 'ru-rg3-3',
                state: 'erased',
                label: 'RU15',
                hex: '100%',
                tooltip: 'RG3 RU #15 | Whole-RU DSM Deallocate -> clean block erase (WAF ~ 1.0)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'ssd-gc-wear-leveling',
            kind: 'BitfieldStrip',
            summary: 'FDP stream alignment drops effective WAF toward 1.02',
            bitfieldUpdates: [
              {
                fieldId: 'gc-waf-q8',
                valueHex: '0x0105',
                description: 'WAF Q8.8 = 1.02 (MBMW / HBMW near 1.0 due to RU-aligned deallocation).',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nand-block',
            kind: 'CellMatrix',
            summary: 'Target erase unit reclaimed cleanly to erased pool',
            cellUpdates: [
              {
                cellId: 'blk-cell-4',
                state: 'erased',
                label: 'Erased',
                tooltip: 'Full Reclaim Unit block erased without cross-stream valid-page migration',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['fdp-enable-and-write', 'fdp-ru-rollover'],
        whenParams: { validPid: true },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 8.1.12 (Figures 731-732) & Section 5.2.13.1.32.2.1 (Event 80h)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'RUHT Isolation (Figure 295 & 731-732)',
                bits: '7:0',
                description:
                  '1h = Initially Isolated (GC may mix Initially Isolated RUHs in same RG; emits Event 80h); 2h = Persistently Isolated (GC must stay in same RUH).',
              },
            ],
            notes:
              'Host aligns Dataset Management (AD=1b) LBA ranges to full RUs to avoid background relocation.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figures 295 & 731-732 (pp. 321, 675-678); NVM Command Set 1.3, Figure 116 (p. 78)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 8.1.12 (pp. 675-678); NVM Command Set 1.3, Figure 116 (p. 78)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Sections 3.2.4, 5.2.13.1.29-32, 5.2.30.1.21-22, 7.3-7.4, 8.1.12 (pp. 110, 319-327, 506-508, 594-597, 673-678); NVM Command Set 1.3, Sections 3.2.1.1 & 4.1.6.4 (pp. 26, 111-112); OCP DSSD v2.8, Section 6.1 (pp. 216-217)',
  },

  {
    id: 'flow-nvm-dix-dif-write-verify',
    title: 'NVM Write/Read/Compare with T10 DIX/DIF Protection Info',
    domain: 'nvme-storage-namespaces',
    summary:
      'End-to-end T10 DIX (4K+64 separate MPTR, Type 3) and DIF (512+8 contiguous extended LBA, Type 2) plus 32b/64b Guard formats, PRINFO (PRACT, GRDCHK, ATCHK, RTCHK) and STC validation across Write, Read, Compare, Copy, and Deallocate.',
    triggerPaths: [
      'dix-4k-write-read',
      'dif-512-compare-copy',
      'pi-pract-offload',
      'pi-error-dealloc',
    ],
    parameters: [
      {
        id: 'piProfile',
        label: 'DIF/DIX Profile',
        type: 'enum',
        defaultValue: 'dix-1-4k64',
        options: [
          {
            value: 'dix-1-4k64',
            label: 'OCP DIX-1 (4K+64, Type 3, MSET=0b)',
            description:
              'OCP DSSD v2.8 Section 6.2: 4 KiB LBA + 64B separate MPTR metadata, PI=011b Type 3, PIL=0b, GRDCHK=1b, ATCHK=0b, RTCHK=0b, STC=0b.',
          },
          {
            value: 'dif-1-512-8',
            label: 'OCP DIF-1 (512+8, Type 2, MSET=1b)',
            description:
              'OCP DSSD v2.8 Section 6.3: 512B LBA + 8B contiguous extended LBA, PI=010b Type 2, PIL=0b, PRACT=0b/1b, PRCHK configurable.',
          },
          {
            value: 'type1-32b-guard',
            label: 'Extended 32b Guard (CRC-32C, Type 1, STS>0)',
            description:
              'NVM Command Set 1.3 Section 5.3.1.2: 16B PI with CRC-32C (1EDC6F41h), App Tag, Storage Tag + Ref Tag across CDW2/3/14 (requires ELBAS=1b & LBAFEE=1b).',
          },
        ],
      },
      {
        id: 'pract',
        label: 'PRACT Strip/Insert Offload',
        type: 'boolean',
        defaultValue: false,
      },
      {
        id: 'injectTagMismatch',
        label: 'Inject Guard/Ref Tag Mismatch',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    steps: [
      {
        id: 'pi-step-1-format-layout',
        title: 'Format Namespace LBAF & Select DIX-1 / DIF-1 / Extended PI Format',
        explanation:
          'Namespace FLBAS and DPS settings bind the LBA size, metadata size (MS), metadata transfer mode (MSET=0b separate MPTR for DIX vs MSET=1b contiguous extended LBA for DIF), Protection Information Location (PIL=0b trailing bytes of metadata), and PI Type (Type 1, Type 2, or Type 3). Extended formats (16b Guard with STS>0, 32b Guard CRC-32C poly 1EDC6F41h, 64b Guard poly 1_AD93D235_94C93659h) require CTRATT.ELBAS=1b, LBA >= 4 KiB (for 32b/64b), and Host Behavior Support Feature 16h LBAFEE=1b.',
        focusEntityId: 'nvme-namespace',
        activeEntityIds: ['nvme-controller', 'nvme-namespace', 'nvme-pi-engine'],
        activeLinkIds: ['bus-ctrl-to-ns', 'bus-ns-to-pi'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-namespace',
            kind: 'BitfieldStrip',
            summary: 'Format settings active: DIX-1 (4K+64, Type 3, MSET=0b, PIL=0b)',
            bitfieldUpdates: [
              { fieldId: 'fmt-pil', valueHex: '0x0', valueBin: '0', mutated: true },
              { fieldId: 'fmt-pi', valueHex: '0x3', valueBin: '011', mutated: true },
              { fieldId: 'fmt-mset', valueHex: '0x0', valueBin: '0', mutated: true },
              { fieldId: 'fmt-lbafl', valueHex: '0x2', valueBin: '0010', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Submit Protected I/O',
            condition: 'Namespace formatted with End-to-End PI enabled',
            targetStepId: 'pi-step-2-write-host-dma',
          },
        ],
        whenTriggerPaths: [
          'dix-4k-write-read',
          'dif-512-compare-copy',
          'pi-pract-offload',
          'pi-error-dealloc',
        ],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 6.2 (DIX-1) & Section 6.3 (DIF-1)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'DIX-1 vs DIF-1 Profile',
                description:
                  'DIX-1: 4K+64, MSET=0b, PI=011b (Type 3), PIL=0b, LBAFEE=0b, GRDCHK=1b. DIF-1: 512+8, MSET=1b, PI=010b (Type 2), PIL=0b, LBAFEE=0b, PRCHK[2:0]=0b/1b.',
              },
            ],
            notes: 'Both OCP profiles set LBAFEE=0b so Storage Tag is absent (STC=0b).',
            sourceCitation:
              'OCP Datacenter NVMe SSD Specification, Version 2.8, Sections 6.2-6.3 (pp. 217-218)',
          },
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 5.3.1 (16b, 32b, and 64b Guard Protection Information)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: '32b / 64b Guard Formats (Figs. 157, 159)',
                size: '16B PI',
                description:
                  '32b Guard: 4B CRC-32C + 2B App Tag + 10B Storage/Ref Space; 64b Guard: 8B CRC-64 + 2B App Tag + 6B Storage/Ref Space.',
              },
            ],
            notes:
              'I/O commands to namespaces formatted with extended PI abort if Host Behavior Support LBAFEE=0h.',
            sourceCitation:
              'NVM Express NVM Command Set Specification, Revision 1.3, Section 3.1 (p. 27) & Section 5.3.1 (pp. 130-141)',
          },
        ],
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Section 5.3.1 (pp. 130-141); OCP DSSD v2.8, Sections 6.2-6.3 (pp. 217-218)',
      },
      {
        id: 'pi-step-2-write-host-dma',
        title: 'Write (01h) Host DMA: DPTR Data + MPTR/DIF Metadata & Tag Dwords',
        explanation:
          'Host submits Write (01h) with CDW12.PRINFO[29:26] (PRACT, GRDCHK, ATCHK, RTCHK), CDW12.STC[24], CDW15.LBAT/LBATM, and variable-width LBST/ILBRT packed across CDW2[15:00], CDW3[31:00], and CDW14[31:00]. For DIX (MSET=0b), DPTR fetches 4 KiB user blocks while MPTR fetches the separate 64B metadata buffer (56B host metadata + 8B trailing PI). For DIF (MSET=1b), 512B data + 8B PI stream contiguously via DPTR. When PRACT=1b and MS == PI size, no metadata buffer is transferred from host.',
        focusEntityId: 'nvme-prp-sgl-dma',
        activeEntityIds: [
          'host-nvme-driver',
          'host-dram-memory',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'I/O SQ slot 0 holds Write (01h) with PRINFO, MPTR/DPTR, and ILBRT/LBAT',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'Wr PI (01h)',
                hex: '0x01',
                state: 'active',
                meta: 'PRINFO + LBAT/ILBRT',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-prp-sgl-dma',
            kind: 'MappingTable',
            summary: 'DMA engine fetches DPTR LBA payload and MPTR separate metadata buffer',
            mappingUpdates: [
              {
                entryId: 'prp1-entry',
                meta: '4 KiB LBA Payload + Contiguous DIF or DIX Data',
                status: 'hit',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'Host DRAM holds separate DIX metadata page & 4 KiB write payload',
            cellUpdates: [
              {
                cellId: 'dram-page-1-1',
                state: 'descriptor',
                label: 'MPTR Meta',
                tooltip: 'Separate 64B-per-LBA DIX metadata buffer (56B Meta + 8B PI)',
                mutated: true,
              },
              {
                cellId: 'dram-page-2-0',
                state: 'payload',
                label: '4K Data',
                tooltip: 'Logical Block Data Buffer targeted by PRP1/DPTR',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'PRACT=0b -> Controller Checks PI',
            condition: 'pract == false',
            targetStepId: 'pi-step-3-write-check',
          },
          {
            label: 'PRACT=1b -> Controller Inserts PI',
            condition: 'pract == true',
            targetStepId: 'pi-step-4-write-pract-insert',
          },
        ],
        whenTriggerPaths: [
          'dix-4k-write-read',
          'dif-512-compare-copy',
          'pi-pract-offload',
          'pi-error-dealloc',
        ],
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 2.1.5 (Figures 11-12) & Section 5.3.1.4.1 (Figures 164-167)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'CDW12.PRINFO & STC',
                bits: '29:26 / 24',
                description:
                  'PRINFO[29]=PRACT, [28]=GRDCHK, [27]=ATCHK, [26]=RTCHK; CDW12[24]=STC (Storage Tag Check).',
              },
              {
                name: 'CDW2/3/14 (LBST + ILBRT) & CDW15 (LBATM + LBAT)',
                description:
                  '16b Guard uses CDW14; 32b Guard spans CDW2[15:00], CDW3, CDW14; 64b Guard spans CDW3[15:00] and CDW14.',
              },
            ],
            notes: 'PIL=0b places PI in the last bytes of metadata; Guard CRC covers LBA data + preceding metadata.',
            sourceCitation:
              'NVM Express NVM Command Set Specification, Revision 1.3, Figures 11-12 (pp. 21-22) & Figures 164-167 (pp. 137-139)',
          },
        ],
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Section 2.1.5 (pp. 21-22) & Section 5.3.1.4 (pp. 137-141)',
      },
      {
        id: 'pi-step-3-write-check',
        title: 'Write PI Check (PRACT=0b): Guard CRC, App Tag & Ref/Storage Tag',
        explanation:
          'With PRACT=0b, the PI Engine verifies inbound PI per PRCHK/STC before admitting blocks to FTL/DRAM: GRDCHK=1b checks Guard CRC over the LBA (plus 56B non-PI metadata in 4K+64); ATCHK=1b compares (PI.AppTag & LBATM) == (LBAT & LBATM); STC=1b compares (PI.ST & LBSTM) == (LBST & LBSTM); RTCHK=1b checks incrementing Ref Tag from ILBRT on Type 1/2 (Type 1 requires ILBRT == SLBA[lsb]; Type 3 skips Ref Tag). Escape values (AppTag==FFFFh for Type 1/2; AppTag==FFFFh and all Ref Tag bits 1 for Type 3) bypass checking.',
        focusEntityId: 'nvme-pi-engine',
        activeEntityIds: [
          'nvme-namespace',
          'nvme-pi-engine',
          'ssd-ftl-engine',
          'ssd-dram-write-buffer',
        ],
        activeLinkIds: ['bus-ns-to-pi', 'bus-pi-to-ftl', 'bus-ftl-to-dram'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-pi-engine',
            kind: 'BitfieldStrip',
            summary: '16b Guard CRC-16, Application Tag, and Reference Tag verified (PRACT=0b)',
            bitfieldUpdates: [
              {
                fieldId: 'pi-guard',
                valueHex: '0xA4F2',
                description: 'CRC-16 verified over 4 KiB block + 56B preceding DIX metadata.',
                mutated: true,
              },
              { fieldId: 'pi-apptag', valueHex: '0x1234', mutated: true },
              { fieldId: 'pi-reftag', valueHex: '0x00001000', mutated: true },
            ],
          },
          {
            targetEntityId: 'ssd-dram-write-buffer',
            kind: 'CellMatrix',
            summary: 'Verified LBA + 64B metadata staged into PLP-backed DRAM write buffer',
            cellUpdates: [
              {
                cellId: 'dram-slot-0',
                state: 'write-dirty',
                label: '4K+PI OK',
                tooltip: 'Validated payload + T10 PI staged for NAND programming',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'PI Passed -> Read/Verify',
            condition: 'injectTagMismatch == false',
            targetStepId: 'pi-step-5-read-verify',
          },
          {
            label: 'PI Mismatch -> Error Status',
            condition: 'injectTagMismatch == true',
            targetStepId: 'pi-step-8-pi-error-dealloc',
          },
        ],
        whenTriggerPaths: [
          'dix-4k-write-read',
          'dif-512-compare-copy',
          'pi-error-dealloc',
        ],
        whenParams: { pract: false },
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 5.3.2.1 (Fig. 174) & Section 5.3.3 (PRCHK)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Type 1 / 2 / 3 Checking Rules',
                description:
                  'Type 1: ILBRT must equal SLBA[lsb] or Invalid PI (81h). Type 2: ILBRT independent of SLBA. Type 3: Ref Tag not checked (RTCHK=1b ignored or aborts 81h).',
              },
            ],
            notes: 'AppTag=FFFFh (Type 1/2) or AppTag=FFFFh + RefTag=all-1s (Type 3) disables PI checking.',
            sourceCitation:
              'NVM Express NVM Command Set Specification, Revision 1.3, Section 5.3.2.1 (pp. 141-143) & Section 5.3.3 (p. 151)',
          },
        ],
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Section 5.3.2.1 (pp. 141-143) & Section 5.3.3 (p. 151)',
      },
      {
        id: 'pi-step-4-write-pract-insert',
        title: 'Write PI Offload (PRACT=1b): Controller Generates & Inserts PI',
        explanation:
          'When PRACT=1b on Write, PRCHK and STC are ignored by the controller. If Metadata Size equals PI size (e.g., 512+8 DIF-1), host sends only logical block data and the controller computes Guard CRC, populates App Tag from CDW15.LBAT and Reference/Storage Tag from CDW2/3/14 (incremented per block), and appends PI before writing to NVM. If MS > PI size (e.g., 4K+64 DIX-1), host sends 64B metadata and the controller overwrites the trailing PI bytes.',
        focusEntityId: 'nvme-pi-engine',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-namespace',
          'nvme-pi-engine',
          'ssd-ftl-engine',
          'ssd-dram-write-buffer',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-ns',
          'bus-ns-to-pi',
          'bus-pi-to-ftl',
          'bus-ftl-to-dram',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-pi-engine',
            kind: 'BitfieldStrip',
            summary: 'PRACT=1b: controller generates Guard CRC and inserts LBAT/ILBRT PI tuple',
            bitfieldUpdates: [
              {
                fieldId: 'pi-guard',
                valueHex: '0x7C19',
                description: 'Controller-generated Guard CRC (PRCHK & STC ignored under PRACT=1b).',
                mutated: true,
              },
              { fieldId: 'pi-apptag', valueHex: '0x0042', mutated: true },
              { fieldId: 'pi-reftag', valueHex: '0x00001000', mutated: true },
            ],
          },
          {
            targetEntityId: 'ssd-dram-write-buffer',
            kind: 'CellMatrix',
            summary: 'Data + controller-inserted PI written into DRAM buffer',
            cellUpdates: [
              {
                cellId: 'dram-slot-1',
                state: 'write-dirty',
                label: 'PRACT Ins',
                tooltip: 'Controller appended/overwrote trailing PI bytes before NAND program',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Read Back & Verify',
            condition: 'Verify Read behavior with PRACT=1b strip/pass-through',
            targetStepId: 'pi-step-5-read-verify',
          },
        ],
        whenTriggerPaths: ['pi-pract-offload', 'dix-4k-write-read', 'dif-512-compare-copy'],
        whenParams: { pract: true },
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 5.3.2.1 (PRACT=1b Write, Figure 174)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'PRACT=1b Write Rules',
                description:
                  'MS == PI size: metadata absent from host buffer, controller appends PI. MS > PI size: controller overwrites PI portion of host-supplied metadata.',
              },
            ],
            notes: 'Write Zeroes (08h) should also set PRACT=1b to avoid all-zeroes invalid PI.',
            sourceCitation:
              'NVM Express NVM Command Set Specification, Revision 1.3, Section 5.3.2.1 (pp. 141-143) & Section 3.3.8 (p. 57)',
          },
        ],
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Section 5.3.2.1 (pp. 141-143)',
      },
      {
        id: 'pi-step-5-read-verify',
        title: 'Read (02h) Media Fetch, PI Verification & PRACT Strip/Pass-Through',
        explanation:
          'On Read (02h), NAND pages pass through LDPC decode and AES-XTS decryption into the PI Engine, which checks Guard CRC, App Tag, Storage Tag, and Reference Tag per PRCHK/STC (even when PRACT=1b). If PRACT=0b, both LBA data and metadata/PI are transferred unchanged to host. If PRACT=1b and MS == PI size, the controller strips PI and returns only LBA data; if MS > PI size, LBA data and metadata (with PI unchanged) are returned to host.',
        focusEntityId: 'nvme-pi-engine',
        activeEntityIds: [
          'nand-page',
          'nand-block',
          'nand-plane',
          'nand-die',
          'ssd-nand-channel-ctrl',
          'ssd-ecc-ldpc-engine',
          'crypto-xts-aes-engine',
          'ssd-dram-write-buffer',
          'ssd-ftl-engine',
          'nvme-pi-engine',
          'nvme-namespace',
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'nvme-io-cq',
        ],
        activeLinkIds: [
          'bus-block-to-page',
          'bus-plane-to-block',
          'bus-die-to-plane',
          'bus-nandctrl-to-die',
          'bus-ldpc-to-nandctrl',
          'bus-crypto-to-ldpc',
          'bus-dram-to-crypto',
          'bus-ftl-to-dram',
          'bus-pi-to-ftl',
          'bus-ns-to-pi',
          'bus-ctrl-to-ns',
          'bus-ctrl-to-prp-dma',
          'bus-ctrl-to-iocq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-ecc-ldpc-engine',
            kind: 'BitfieldStrip',
            summary: 'LDPC Stage 1 hard decode passes clean codeword to PI Engine',
            bitfieldUpdates: [
              { fieldId: 'ldpc-stage', valueHex: '0x1', mutated: true },
              { fieldId: 'ldpc-syndrome', valueHex: '0x0000', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-pi-engine',
            kind: 'BitfieldStrip',
            summary: 'Read PI check passes before host DMA transfer',
            bitfieldUpdates: [
              {
                fieldId: 'pi-guard',
                valueHex: '0xA4F2',
                description: 'Read PI verified on media-to-host path per PRCHK/STC.',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'I/O CQ slot 0 posts Read (02h) Successful Completion',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'Rd PI OK',
                hex: '0x00',
                state: 'completed',
                meta: 'Guard/Tag Verified',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Compare Dual-Leg PI',
            condition: 'Compare (05h) checks both Host and Media legs',
            targetStepId: 'pi-step-6-compare-dual-leg',
          },
        ],
        whenTriggerPaths: ['dix-4k-write-read', 'dif-512-compare-copy', 'pi-pract-offload'],
        whenParams: { injectTagMismatch: false },
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 5.3.2.2 (Read Command PI Processing, Figure 175)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Read PRACT=0b vs PRACT=1b',
                description:
                  'Unlike Write, Read ALWAYS checks PI per PRCHK/STC when PRACT=1b; PRACT=1b strips PI from host transfer only when MS == PI size.',
              },
            ],
            notes:
              'Checks are skipped only if escape values (AppTag=FFFFh; plus RefTag=all-1s in Type 3) are present on media.',
            sourceCitation:
              'NVM Express NVM Command Set Specification, Revision 1.3, Section 5.3.2.2 & Figure 175 (pp. 143-145)',
          },
        ],
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Section 5.3.2.2 (pp. 143-145)',
      },
      {
        id: 'pi-step-6-compare-dual-leg',
        title: 'Compare (05h) Dual-Leg PI Check (Host Comparison Buffer vs NVM)',
        explanation:
          'Compare (05h) performs PI checks on BOTH legs concurrently (Figure 176): the host-to-controller comparison buffer is validated like a Write, while the NVM-to-controller media read is validated like a Read—both using CDW12.PRINFO, STC, CDW2/3/14 (ELBST/EILBRT), and CDW15 (ELBAT/ELBATM). Controller compares logical block data and non-PI metadata; any difference aborts with Compare Failure (85h).',
        focusEntityId: 'nvme-pi-engine',
        activeEntityIds: [
          'nvme-io-sq',
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'nvme-io-cq',
          'nvme-namespace',
          'nvme-pi-engine',
          'ssd-ftl-engine',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-prp-dma',
          'bus-ctrl-to-iocq',
          'bus-ctrl-to-ns',
          'bus-ns-to-pi',
          'bus-pi-to-ftl',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'I/O SQ slot 1 submits Compare (05h) with ELBST/EILBRT & ELBAT/ELBATM',
            pointerUpdates: [
              { pointerId: 'iosq-head', index: 1 },
              { pointerId: 'iosq-tail', index: 2 },
            ],
            slotUpdates: [
              {
                index: 1,
                label: 'Compare 05h',
                hex: '0x05',
                state: 'active',
                meta: 'Dual-leg PRINFO check',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'I/O CQ slot 1 posts Compare Successful Completion',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 2 }],
            slotUpdates: [
              {
                index: 1,
                label: 'Cmp Match',
                hex: '0x00',
                state: 'completed',
                meta: 'Host PI == Media PI & Data Match',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Copy Command PI Rules',
            condition: 'Verify Copy (19h) PRINFOR / PRINFOW transform',
            targetStepId: 'pi-step-7-copy-prinfo',
          },
        ],
        whenTriggerPaths: ['dif-512-compare-copy', 'dix-4k-write-read'],
        whenParams: { injectTagMismatch: false },
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 3.3.1 (Compare) & Section 5.3.2.4 (Figure 176)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Compare ELBTU/ELBTL & ELBAT/ELBATM',
                description:
                  'Shared across both host-to-controller and media-to-controller PI validation paths.',
              },
            ],
            notes: 'Any data or non-PI metadata mismatch completes with Compare Failure (85h).',
            sourceCitation:
              'NVM Express NVM Command Set Specification, Revision 1.3, Section 3.3.1 (pp. 27-30) & Section 5.3.2.4 Figure 176 (p. 146)',
          },
        ],
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Section 3.3.1 (pp. 27-30) & Section 5.3.2.4 (p. 146)',
      },
      {
        id: 'pi-step-7-copy-prinfo',
        title: 'Copy (19h) Source PRINFOR & Destination PRINFOW Transform',
        explanation:
          'Copy (19h) applies independent PRINFOR (CDW12[15:12], STCR[25]) on each Source Range read and PRINFOW (CDW12[29:26], STCW[24]) on the destination write, ensuring user data is never unprotected in transit. For same-NS or matching-PI cross-NS copies, PRINFOR.PRACT and PRINFOW.PRACT must match (0b pass-through or 1b controller regenerate, else Invalid Field). Copying non-PI to MD==PI dest sets PRINFOW.PRACT=1b (insert); copying MD==PI to non-PI dest sets PRINFOR.PRACT=1b (strip).',
        focusEntityId: 'nvme-namespace',
        activeEntityIds: [
          'nvme-io-sq',
          'nvme-controller',
          'nvme-namespace',
          'nvme-pi-engine',
          'ssd-ftl-engine',
          'ssd-l2p-mapping-table',
        ],
        activeLinkIds: ['bus-ctrl-to-iosq', 'bus-ctrl-to-ns', 'bus-ns-to-pi', 'bus-pi-to-ftl', 'bus-ftl-to-l2p'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'I/O SQ slot 2 submits Copy (19h) with PRINFOR & PRINFOW',
            pointerUpdates: [
              { pointerId: 'iosq-head', index: 2 },
              { pointerId: 'iosq-tail', index: 3 },
            ],
            slotUpdates: [
              {
                index: 2,
                label: 'Copy (19h)',
                hex: '0x19',
                state: 'active',
                meta: 'PRINFOR == PRINFOW.PRACT',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'ssd-l2p-mapping-table',
            kind: 'MappingTable',
            summary: 'Destination LBA remapped with verified/regenerated Protection Info',
            mappingUpdates: [
              {
                entryId: 'l2p-entry-3',
                targetValue: 'Ch3/Die2/Pln1/Blk44/Pg8 (PI Copied)',
                status: 'remapped',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['dif-512-compare-copy'],
        whenParams: { injectTagMismatch: false },
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 3.3.2 (Copy, Fig. 35) & Section 5.3.2.5 (Figs. 177-182)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Copy CDW12.PRINFOW / PRINFOR / STCR / STCW',
                bits: '29:24 / 15:12',
                description:
                  'Recalculates write PI prior to verifying/stripping read PI so data is continuously protected inside the controller.',
              },
            ],
            notes:
              'Incompatible formats or mismatched PRACT values abort with Incompatible Namespace or Format (85h) or Invalid Field in Command.',
            sourceCitation:
              'NVM Express NVM Command Set Specification, Revision 1.3, Section 3.3.2 (pp. 30-44) & Section 5.3.2.5 (pp. 146-150)',
          },
        ],
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Section 3.3.2 (pp. 30-44) & Section 5.3.2.5 (pp. 146-150)',
      },
      {
        id: 'pi-step-8-pi-error-dealloc',
        title: 'PI Check Error Codes (02h/03h/04h/81h) & Deallocated PI (FFh)',
        explanation:
          'PI validation failures abort the command with Media/Data Integrity codes: 02h End-to-end Guard Check Error, 03h Application Tag Check Error, 04h Reference Tag Check Error, 08h Storage Tag Check Error, or Command Specific 81h Invalid Protection Information (e.g., Type 1 ILBRT != SLBA[lsb]). Separately, Dataset Management Deallocate (09h, AD=1b) carries no PRINFO; per Section 3.3.3.2.1 & OCP TRIM-2 (DLFEAT.DRB=001b), reading a deallocated block returns 00h data with App/Ref/Storage tags set to all FFh (disabling checks) and Guard set to FFh or CRC(00h).',
        focusEntityId: 'nvme-pi-engine',
        activeEntityIds: [
          'ssd-ftl-engine',
          'nvme-pi-engine',
          'nvme-namespace',
          'nvme-controller',
          'nvme-io-cq',
        ],
        activeLinkIds: ['bus-pi-to-ftl', 'bus-ns-to-pi', 'bus-ctrl-to-ns', 'bus-ctrl-to-iocq'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-pi-engine',
            kind: 'BitfieldStrip',
            summary: 'Guard/Tag mismatch (02h/04h) or Deallocated LBA FFh escape pattern',
            bitfieldUpdates: [
              {
                fieldId: 'pi-guard',
                valueHex: '0xFFFF',
                description: 'Guard mismatch triggers SCT=2h SC=02h; deallocated block returns FFh or CRC(00h).',
                mutated: true,
              },
              { fieldId: 'pi-apptag', valueHex: '0xFFFF', mutated: true },
              { fieldId: 'pi-reftag', valueHex: '0xFFFFFFFF', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'I/O CQ posts PI Check Error (02h/03h/04h) or Invalid PI (81h)',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'PI Err 02h',
                hex: '0x02',
                state: 'error',
                meta: 'Guard/Ref Tag Check Failed',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['pi-error-dealloc', 'dix-4k-write-read', 'dif-512-compare-copy'],
        whenParams: { injectTagMismatch: true },
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 3.3.3.2.1 (Deallocated LBAs) & Section 5.3.3 (PI Errors)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Deallocated PI Pattern',
                description:
                  'App Tag = FFh, Storage Tag = FFh, Reference Tag = FFh; Guard = FFh (GDS=0b) or CRC of deterministic 00h data (GDS=1b).',
              },
            ],
            notes:
              'If Error Recovery Feature DULBE=1b, reading a deallocated block aborts with Deallocated or Unwritten Logical Block (87h).',
            sourceCitation:
              'NVM Express NVM Command Set Specification, Revision 1.3, Section 3.3.3.2.1 (pp. 47-48) & Section 5.3.3 (p. 151); OCP DSSD v2.8, Section 4.13 TRIM-1/2 (p. 163)',
          },
        ],
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Section 3.3.3.2.1 (pp. 47-48) & Section 5.3.3 (p. 151)',
      },
    ],
    sourceCitation:
      'NVM Express NVM Command Set Specification, Revision 1.3, Sections 2.1.5, 3.3.1-3.3.6, 5.3 (pp. 21-55, 130-151); OCP DSSD v2.8, Sections 4.13, 6.2-6.3 (pp. 163, 217-218)',
  },

  {
    id: 'flow-zns-kv-namespace-ops',
    title: 'ZNS Zone Append, KV Operations & Namespace Management',
    domain: 'nvme-storage-namespaces',
    summary:
      'Namespace Management Create/Delete (0Dh) and Namespace Attachment Attach/Detach (15h) across I/O Command Sets (CSI 00h NVM, 01h Key-Value, 02h Zoned Namespace), ZNS zone state transitions & error codes B8h-BFh / Log BFh / AEN EFh, and KV Store/Retrieve/Delete/Exist operations.',
    triggerPaths: [
      'ns-create-attach',
      'zns-zone-lifecycle',
      'kv-store-retrieve',
    ],
    parameters: [
      {
        id: 'csiMode',
        label: 'I/O Command Set (CSI)',
        type: 'enum',
        defaultValue: 'zns-csi-02h',
        options: [
          {
            value: 'zns-csi-02h',
            label: 'Zoned Namespace (CSI 02h / ZNSCS)',
            description:
              'NVMe Base 2.4 Figure 337 CSI=02h: sequential-write zones, Changed Zone List Log BFh, AEN EFh, ZNS status codes B8h-BFh.',
          },
          {
            value: 'kv-csi-01h',
            label: 'Key-Value (CSI 01h / KVCS)',
            description:
              'NVMe Base 2.4 Figure 337 CSI=01h: variable key-value operations, Feature 20h, KV status codes 85h-89h.',
          },
          {
            value: 'nvm-csi-00h',
            label: 'NVM Command Set (CSI 00h / NVMCS)',
            description:
              'Standard LBA namespace creation and attachment (OCP NVMe-AD-3/4).',
          },
        ],
      },
      {
        id: 'zoneError',
        label: 'Inject ZNS Boundary/State Error',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    steps: [
      {
        id: 'znskv-step-1-ns-mgmt-create',
        title: 'Namespace Management Create (0Dh, SEL=0h) & CSI Selection',
        explanation:
          'Controller exposes simultaneous CSI combinations via Identify CNS 1Ch (I/O Command Set Vector Figure 355: bit 0 NVMCS, bit 1 KVCS, bit 2 ZNSCS) and activates them via Feature 19h. Host issues Namespace Management (0Dh, mandatory per OCP NVMe-AD-3) with NSID=0h, CDW10.SEL=0h (Create), CDW11.CSI (00h/01h/02h), and a 4096B SIOCS buffer (NSZE, NCAP, FLBAS, DPS, NVMSETID, ENDGID). Controller allocates an available NSID and returns it in CQE DW0 without attaching it to any controller.',
        focusEntityId: 'nvme-namespace',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
          'nvme-endurance-group',
          'nvme-nvm-set',
          'nvme-namespace',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-eg',
          'bus-eg-to-nvmset',
          'bus-nvmset-to-ns',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Admin SQ slot 0 queues Namespace Management Create (0Dh, SEL=0h)',
            pointerUpdates: [{ pointerId: 'asq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'NS Create 0Dh',
                hex: '0x0D',
                state: 'active',
                meta: 'SEL=0h, CSI=02h/01h/00h',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'Admin CQ returns allocated NSID=2 in CQE DW0 (detached)',
            pointerUpdates: [{ pointerId: 'acq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'DW0=NSID 2',
                hex: '0x00',
                state: 'completed',
                meta: 'Allocated NSID=2 (unattached)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Attach Namespace to Controller',
            condition: 'NS Create returns allocated NSID in CQE DW0',
            targetStepId: 'znskv-step-2-ns-attach',
          },
        ],
        whenTriggerPaths: ['ns-create-attach', 'zns-zone-lifecycle', 'kv-store-retrieve'],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.25 (Namespace Management, Figs. 446-450) & Figure 337/355 (CSI)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'NS Mgmt CDW10.SEL / CDW11.CSI',
                bits: '3:0 / 31:24',
                description:
                  'SEL: 0h=Create, 1h=Delete, 2h=Restore Default; CSI: 00h=NVM, 01h=KV, 02h=ZNS. Errors: 15h Insufficient Capacity, 16h NSID Unavailable, 0Ah Invalid Format.',
              },
            ],
            notes:
              'I/O Submission Queues continue executing commands on other namespaces during Namespace Management.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Section 5.2.25 (pp. 472-474), Figure 337 (p. 366), Figure 355 (p. 425); OCP DSSD v2.8, NVMe-AD-3 (p. 11)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.25 (pp. 472-474) & Figure 337/355 (pp. 366, 425)',
      },
      {
        id: 'znskv-step-2-ns-attach',
        title: 'Namespace Attachment (15h, SEL=0h) & Controller List Validation',
        explanation:
          'Host submits Namespace Attachment (15h, mandatory per OCP NVMe-AD-4) with NSID=2, CDW10.SEL=0h (Controller Attach), and a single-page 4096B Controller List (Section 4.6.1). Controller verifies attachment quotas (MAXDNA, MAXCNA) and confirms the target controller both supports and enabled the namespace CSI (else aborting with 29h I/O Command Set Not Supported or 2Ah Not Enabled, or 18h/19h/27h). Attachment persists across all resets and secondary controller offline transitions.',
        focusEntityId: 'nvme-controller',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
          'nvme-namespace',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-ns',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Admin SQ slot 1 submits Namespace Attachment (15h, SEL=0h Controller Attach)',
            pointerUpdates: [
              { pointerId: 'asq-head', index: 1 },
              { pointerId: 'asq-tail', index: 2 },
            ],
            slotUpdates: [
              {
                index: 1,
                label: 'NS Attach 15h',
                hex: '0x15',
                state: 'active',
                meta: 'NSID=2, CNTID=[0x0001]',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'Admin CQ posts Attach completion; NSID 2 is now active on Controller 1',
            pointerUpdates: [{ pointerId: 'acq-tail', index: 2 }],
            slotUpdates: [
              {
                index: 1,
                label: 'Attach OK',
                hex: '0x00',
                state: 'completed',
                meta: 'Persistent across resets',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'ZNS CSI 02h -> Zone Append',
            condition: 'csiMode == zns-csi-02h',
            targetStepId: 'znskv-step-3-zns-open-append',
          },
          {
            label: 'KV CSI 01h -> Store/Retrieve',
            condition: 'csiMode == kv-csi-01h',
            targetStepId: 'znskv-step-6-kv-store-retrieve',
          },
          {
            label: 'Teardown -> Detach & Delete',
            condition: 'csiMode == nvm-csi-00h',
            targetStepId: 'znskv-step-7-ns-detach-delete',
          },
        ],
        whenTriggerPaths: ['ns-create-attach', 'zns-zone-lifecycle', 'kv-store-retrieve'],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.24 (Namespace Attachment, Figures 442-444) & Section 8.1.17',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'NS Attachment CDW10.SEL & Status Codes',
                bits: '3:0',
                description:
                  '0h=Attach, 1h=Detach. Status: 18h Already Attached, 19h Private, 1Ah Not Attached, 1Ch Controller List Invalid, 27h Limit Exceeded, 29h/2Ah CSI Unsupported/Disabled.',
              },
            ],
            notes:
              'If using PRPs, DPTR must not point to a PRP List (Controller List buffer cannot cross more than one page boundary).',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Section 5.2.24 (pp. 470-471) & Section 8.1.17 (pp. 686-687); OCP DSSD v2.8, NVMe-AD-4 (p. 11)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.24 (pp. 470-471) & Section 8.1.17 (pp. 686-687)',
      },
      {
        id: 'znskv-step-3-zns-open-append',
        title: 'ZNS (CSI 02h) Zone Open & Nameless Zone Append Execution',
        explanation:
          'On a Zoned Namespace (CSI 02h), Zones transition from Empty (WP == ZSLBA) to Implicitly Open on Write/Zone Append, or Explicitly Open via Zone Management Send (Open). Zone Append commands specify ZSLBA rather than the exact Write Pointer, allowing parallel host submissions without serialization locks: the controller appends sequentially at WP, advances WP, and returns the assigned LBA in CQE DW0.',
        focusEntityId: 'nvme-zns-kv-extensions',
        activeEntityIds: [
          'nvme-io-sq',
          'nvme-controller',
          'nvme-io-cq',
          'nvme-namespace',
          'nvme-zns-kv-extensions',
          'ssd-ftl-engine',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-iocq',
          'bus-ctrl-to-ns',
          'bus-ns-to-zns-kv',
          'bus-zns-kv-to-ftl',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'I/O SQ submits Zone Append targeting Zone 4 ZSLBA',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'Zone Append',
                hex: '0x7D',
                state: 'active',
                meta: 'Target Z4 ZSLBA (nameless WP)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-zns-kv-extensions',
            kind: 'CellMatrix',
            summary: 'Zone 4 transitions Empty -> Implicit Open (35%); Zone 1 advances (88%)',
            cellUpdates: [
              {
                cellId: 'zone-4',
                state: 'open',
                label: 'Z4 [OPEN]',
                hex: '35%',
                tooltip: 'Zone 4 | State: Implicit Open | WP advanced via Zone Append',
                mutated: true,
              },
              {
                cellId: 'zone-1',
                state: 'open',
                label: 'Z1 [OPEN]',
                hex: '88%',
                tooltip: 'Zone 1 | State: Explicit Open | WP approaching ZCAP',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'I/O CQ posts Zone Append completion with assigned LBA in DW0',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'DW0=AppLBA',
                hex: '0x00',
                state: 'completed',
                meta: 'Controller assigned sequential LBA',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Close / Full / Reset Zones',
            condition: 'zoneError == false',
            targetStepId: 'znskv-step-4-zns-close-full-reset',
          },
          {
            label: 'Boundary / State Violation',
            condition: 'zoneError == true',
            targetStepId: 'znskv-step-5-zns-errors-logbf',
          },
        ],
        whenTriggerPaths: ['zns-zone-lifecycle', 'ns-create-attach'],
        whenParams: { csiMode: 'zns-csi-02h' },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Figure 337 (CSI 02h ZNS) & Figure 355 (ZNSCS bit 2)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'CSI 02h (Zoned Namespace Command Set)',
                value: '02h',
                description:
                  'Defined in the NVM Express Zoned Namespace Command Set Specification referenced by Figure 337.',
              },
            ],
            notes:
              'ZNS commands inherit shared generic status codes 14h (Atomic Write Unit Exceeded), 1Eh (SGL Granularity Invalid), 80h (LBA Out of Range), and 84h (Format In Progress).',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figure 103 (pp. 175-176), Figure 337 (p. 366), Figure 355 (p. 425)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Figure 103 (pp. 175-176), Figure 337 (p. 366), Figure 355 (p. 425)',
      },
      {
        id: 'znskv-step-4-zns-close-full-reset',
        title: 'ZNS Zone Close, Full Transition & Zone Reset (Empty)',
        explanation:
          'Writing to Zone Capacity (WP == ZSLBA + ZCAP) transitions Zone 1 from Open to Full, releasing its Open/Active Zone resource slot. Zone Management Send (Close) moves partially written Zone 2 to Closed (preserving WP without holding Open Zone quota). Zone Management Send (Reset) on Full Zone 0 erases the zone media and resets WP = ZSLBA, returning Zone 0 to Empty; Zone Management Receive (Report Zones) inspects descriptors.',
        focusEntityId: 'nvme-zns-kv-extensions',
        activeEntityIds: [
          'nvme-io-cq',
          'nvme-controller',
          'nvme-namespace',
          'nvme-zns-kv-extensions',
          'ssd-ftl-engine',
          'ssd-nand-channel-ctrl',
          'nand-die',
          'nand-plane',
          'nand-block',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iocq',
          'bus-ctrl-to-ns',
          'bus-ns-to-zns-kv',
          'bus-zns-kv-to-ftl',
          'bus-ftl-to-nandctrl',
          'bus-nandctrl-to-die',
          'bus-die-to-plane',
          'bus-plane-to-block',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-zns-kv-extensions',
            kind: 'CellMatrix',
            summary: 'Z1 -> Full, Z2 -> Closed (WP saved), Z0 Reset -> Empty',
            cellUpdates: [
              {
                cellId: 'zone-1',
                state: 'full',
                label: 'Z1 [FULL]',
                hex: '100%',
                tooltip: 'Zone 1 | State: Full | WP = SLBA + ZCAP',
                mutated: true,
              },
              {
                cellId: 'zone-2',
                state: 'closed',
                label: 'Z2 [CLSD]',
                hex: '28%',
                tooltip: 'Zone 2 | State: Closed | Open Zone slot released',
                mutated: true,
              },
              {
                cellId: 'zone-0',
                state: 'empty',
                label: 'Z0 [EMPT]',
                hex: '0%',
                tooltip: 'Zone 0 | State: Empty after Zone Reset (WP = SLBA)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nand-block',
            kind: 'CellMatrix',
            summary: 'NAND blocks underlying Zone 0 erased on Zone Reset',
            cellUpdates: [
              {
                cellId: 'blk-cell-0',
                state: 'erased',
                label: 'Erased',
                tooltip: 'Zone 0 physical erase blocks reclaimed cleanly',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Detach & Delete NS',
            condition: 'Proceed to namespace cleanup',
            targetStepId: 'znskv-step-7-ns-detach-delete',
          },
        ],
        whenTriggerPaths: ['zns-zone-lifecycle'],
        whenParams: { csiMode: 'zns-csi-02h', zoneError: false },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Figure 105 (ZNS Status Codes B8h-BFh)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'Zone State Enforcement',
                value: 'B9h / BDh / BEh / BFh',
                description:
                  'Writes to Full zones abort with B9h; exceeding open/active limits aborts with BEh/BDh; illegal transitions abort with BFh.',
              },
            ],
            notes: 'Zone Reset returns WP to ZSLBA without requiring FTL page-level GC.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figure 105 (p. 179)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Figure 105 (p. 179)',
      },
      {
        id: 'znskv-step-5-zns-errors-logbf',
        title: 'ZNS Errors (B8h-BFh), Changed Zone List (Log BFh) & AEN EFh',
        explanation:
          'Violating ZNS zone invariants aborts with Command Specific Status Codes (NVMe Base 2.4 Figure 105): B8h Zoned Boundary Error, B9h Zone Is Full, BAh Zone Is Read Only, BBh Zone Is Offline, BCh Zone Invalid Write (SLBA != WP), BDh Too Many Active Zones, BEh Too Many Open Zones, or BFh Invalid Zone State Transition. Autonomous zone transitions (e.g., to Read-Only or Offline) trigger AEN EFh (Zone Descriptor Changed, when ZDCN is enabled) and append entries to Log Page BFh (Changed Zone List).',
        focusEntityId: 'nvme-aer-cdq',
        activeEntityIds: [
          'nvme-zns-kv-extensions',
          'nvme-namespace',
          'nvme-controller',
          'nvme-io-cq',
          'nvme-aer-cdq',
        ],
        activeLinkIds: ['bus-ns-to-zns-kv', 'bus-ctrl-to-ns', 'bus-ctrl-to-iocq', 'bus-ctrl-to-aer-cdq'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-zns-kv-extensions',
            kind: 'CellMatrix',
            summary: 'Zone 7 transitions to Read-Only; unaligned write to Zone 2 fails BCh',
            cellUpdates: [
              {
                cellId: 'zone-7',
                state: 'readonly',
                label: 'Z7 [RO]',
                hex: '81%',
                tooltip: 'Zone 7 | Autonomous transition -> Read-Only (BAh) | Listed in Log BFh',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'I/O CQ posts ZNS Status Code BCh (Zone Invalid Write)',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 2 }],
            slotUpdates: [
              {
                index: 1,
                label: 'ZNS Err BCh',
                hex: '0xBC',
                state: 'error',
                meta: 'SLBA != Zone Write Pointer',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: 'AEN EFh (Zone Descriptor Changed) points host to Log Page BFh',
            pointerUpdates: [{ pointerId: 'cdq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'AEN EFh',
                hex: '0xEF',
                state: 'active',
                meta: 'Changed Zone List (Log BFh)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['zns-zone-lifecycle'],
        whenParams: { csiMode: 'zns-csi-02h', zoneError: true },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Figure 105 (ZNS Status B8h-BFh), Figure 153 (AEN EFh), Log BFh',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'ZNS Status Codes B8h-BFh (Figure 105)',
                value: 'B8h-BFh',
                description:
                  'B8h Boundary, B9h Full, BAh Read Only, BBh Offline, BCh Invalid Write, BDh Active Limit, BEh Open Limit, BFh Invalid Transition.',
              },
              {
                name: 'AEN EFh & Log Page BFh',
                description:
                  'Zone Descriptor Changed AEN (AEI=EFh when Identify ZDCN=1b) notifies host to read Changed Zone List Log BFh.',
              },
            ],
            notes: 'Log Page BFh clears on read with RAE=0b.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figure 105 (p. 179), Figure 153 (p. 214), Log BFh Table (p. 75), ZDCN (p. 368)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Figure 105 (p. 179), Figure 153 (p. 214), Log BFh (p. 75)',
      },
      {
        id: 'znskv-step-6-kv-store-retrieve',
        title: 'Key-Value (CSI 01h) Store, Retrieve, Exist & Delete Operations',
        explanation:
          'In a Key-Value Namespace (CSI 01h, Feature 20h Key Value Configuration), hosts address variable-length opaque keys and values directly rather than LBAs: Store inserts/updates a Key->Value mapping, Retrieve reads value bytes into host buffers, Exist tests presence, List enumerates keys, and Delete removes entries. Invalid sizes or missing/conflicting keys return KV generic status codes (NVMe Base 2.4 Figure 103): 85h Invalid Value Size, 86h Invalid Key Size, 87h KV Key Does Not Exist, 88h Unrecovered Error, and 89h Key Exists.',
        focusEntityId: 'nvme-zns-kv-extensions',
        activeEntityIds: [
          'nvme-io-sq',
          'nvme-controller',
          'nvme-io-cq',
          'nvme-namespace',
          'nvme-zns-kv-extensions',
          'ssd-ftl-engine',
          'ssd-l2p-mapping-table',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-iocq',
          'bus-ctrl-to-ns',
          'bus-ns-to-zns-kv',
          'bus-zns-kv-to-ftl',
          'bus-ftl-to-l2p',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-zns-kv-extensions',
            kind: 'MappingTable',
            summary: 'KV Namespace (CSI 01h) variable Key -> Value index & status codes 85h-89h',
            visualOverride: {
              kind: 'MappingTable',
              title: 'Key-Value Namespace Store Index (CSI 01h)',
              subtitle: 'Variable-Length Key -> Value Physical Extent Map (Feature 20h)',
              sourceColumnLabel: 'KV Key',
              targetColumnLabel: 'Value Size & Physical Extent',
              metaColumnLabel: 'Operation / Status',
              entries: [
                {
                  id: 'kv-entry-0',
                  sourceKey: 'key:"session:9941"',
                  sourceHex: '12B',
                  targetValue: 'Value 8 KiB -> Die1/Blk20/Pg0..1',
                  targetHex: '0x2000',
                  meta: 'Store (Put) -> OK (00h)',
                  status: 'remapped',
                  mutated: true,
                },
                {
                  id: 'kv-entry-1',
                  sourceKey: 'key:"tensor:layer4"',
                  sourceHex: '13B',
                  targetValue: 'Value 64 KiB -> Die2/Blk08/Pg0..15',
                  targetHex: '0x10000',
                  meta: 'Retrieve (Get) -> Hit (00h)',
                  status: 'hit',
                  mutated: true,
                },
                {
                  id: 'kv-entry-2',
                  sourceKey: 'key:"tmp:deleted"',
                  sourceHex: '11B',
                  targetValue: 'Unmapped (Deleted)',
                  targetHex: '0x0',
                  meta: 'Retrieve -> 87h Key Does Not Exist',
                  status: 'invalidated',
                  mutated: true,
                },
              ],
            },
          },
          {
            targetEntityId: 'ssd-l2p-mapping-table',
            kind: 'MappingTable',
            summary: 'FTL persists KV extent allocation in indirection table',
            mappingUpdates: [
              {
                entryId: 'l2p-entry-4',
                targetValue: 'KV Extent: Die1/Blk20/Pg0..1',
                status: 'remapped',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'I/O CQ posts KV Store/Retrieve completions',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'KV Store OK',
                hex: '0x00',
                state: 'completed',
                meta: 'CSI=01h Key stored',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Detach & Delete NS',
            condition: 'Proceed to namespace cleanup',
            targetStepId: 'znskv-step-7-ns-detach-delete',
          },
        ],
        whenTriggerPaths: ['kv-store-retrieve', 'ns-create-attach'],
        whenParams: { csiMode: 'kv-csi-01h' },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Figure 103 (KV Status Codes 85h-89h), Figure 337 (CSI 01h), Feature 20h',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'KV Generic Status Codes (Figure 103)',
                value: '85h-89h',
                description:
                  '85h Invalid Value Size, 86h Invalid Key Size, 87h KV Key Does Not Exist, 88h Unrecovered Error, 89h Key Exists.',
              },
              {
                name: 'CSI 01h & Feature 20h (Key Value Configuration)',
                description:
                  'KVCS bit 1 in I/O Command Set Vector (Figure 355); Feature 20h defined in NVM Express Key Value Command Set Specification.',
              },
            ],
            notes: 'CSI 01h namespaces cannot coexist inside an FDP-enabled Endurance Group (FDP mandates CSI 00h).',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figure 103 (p. 176), Feature 20h Table (p. 77), Figure 337 (p. 366), Figure 355 (p. 425)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Figure 103 (p. 176), Figure 337 (p. 366), Figure 355 (p. 425)',
      },
      {
        id: 'znskv-step-7-ns-detach-delete',
        title: 'Namespace Detach (15h, SEL=1h) & Delete (0Dh, SEL=1h)',
        explanation:
          'Host detaches NSID 2 from Controller 1 via Namespace Attachment (15h, SEL=1h), turning NSID 2 into an inactive NSID. Host then issues Namespace Management Delete (0Dh, SEL=1h, NSID=2) to convert NSID 2 into an unallocated NSID and return capacity to the Endurance Group/NVM Set. Deleting a still-attached namespace automatically detaches all controllers and raises Attached Namespace Attribute Changed alongside Allocated Namespace Attribute Changed AENs.',
        focusEntityId: 'nvme-namespace',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
          'nvme-aer-cdq',
          'nvme-namespace',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-aer-cdq',
          'bus-ctrl-to-ns',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Admin SQ queues NS Detach (15h, SEL=1h) followed by NS Delete (0Dh, SEL=1h)',
            pointerUpdates: [
              { pointerId: 'asq-head', index: 2 },
              { pointerId: 'asq-tail', index: 4 },
            ],
            slotUpdates: [
              {
                index: 2,
                label: 'NS Detach 15h',
                hex: '0x15',
                state: 'completed',
                meta: 'SEL=1h Detach CNTID=1',
                mutated: true,
              },
              {
                index: 3,
                label: 'NS Delete 0Dh',
                hex: '0x0D',
                state: 'active',
                meta: 'SEL=1h, NSID=2 -> Unallocated',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: 'Allocated/Attached Namespace Attribute Changed AEN posted',
            pointerUpdates: [{ pointerId: 'cdq-tail', index: 2 }],
            slotUpdates: [
              {
                index: 1,
                label: 'NS Attr AEN',
                hex: '0x02',
                state: 'active',
                meta: 'Namespace Attribute Changed (Log 04h)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['ns-create-attach', 'zns-zone-lifecycle', 'kv-store-retrieve'],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.24-5.2.25 & Section 8.1.17 (Detached vs Unallocated NSID)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'NSID Lifecycle',
                description:
                  'Detach -> Inactive NSID (commands abort Invalid NS or Format); Delete -> Unallocated NSID and capacity freed.',
              },
            ],
            notes:
              'Underlying Namespaces associated with Exported Namespaces cannot be deleted (aborts with Command Sequence Error).',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Section 5.2.25 (p. 472) & Section 8.1.17 (pp. 686-687)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.25 (p. 472) & Section 8.1.17 (pp. 686-687)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Sections 5.2.24-5.2.25, 8.1.17, Figures 103, 105, 153, 337, 355 (pp. 175-179, 214, 366, 425, 470-474, 686-687); OCP DSSD v2.8, NVMe-AD-3/4 (p. 11)',
  },

  {
    id: 'flow-nvme-format-sanitize',
    title: 'Format NVM & Sanitize State Machine (Block/Crypto/Overwrite)',
    domain: 'nvme-storage-namespaces',
    summary:
      'Format NVM (80h: SES, LBAF, MSET, PI) vs Sanitize (84h: SANACT Block/Crypto/Overwrite, AUSE, NDAS/NODRM, EMVS Media Verification, PREQ), Admin command processing restrictions (Section 5.1.1), Sanitize Status Log 81h (SPROG, SSTAT, SANS), and AEN 01h/02h/03h.',
    triggerPaths: [
      'format-nvm',
      'sanitize-block-crypto-overwrite',
      'sanitize-media-verify-ndas',
    ],
    parameters: [
      {
        id: 'operation',
        label: 'Erase / Format Operation',
        type: 'enum',
        defaultValue: 'sanitize-crypto',
        options: [
          {
            value: 'sanitize-crypto',
            label: 'Sanitize Crypto Erase (SANACT=100b)',
            description:
              'Deletes media encryption keys across the NVM subsystem (ETCE); supports EMVS=1b Media Verification.',
          },
          {
            value: 'sanitize-block',
            label: 'Sanitize Block Erase (SANACT=010b)',
            description:
              'Issues physical NAND block erase operations across all user-data and spare media (ETBE); supports EMVS=1b.',
          },
          {
            value: 'sanitize-overwrite',
            label: 'Sanitize Overwrite (SANACT=011b)',
            description:
              'Writes CDW11.OVRPAT for OWPASS passes (0h=16 passes), optionally inverting per pass (OIPBP=1b, ETO).',
          },
          {
            value: 'format-nvm',
            label: 'Format NVM (Opcode 80h, SES=000b/001b/010b)',
            description:
              'Low-level format updating LBAF/PI/MSET with optional User Data Erase (001b) or Crypto Erase (010b).',
          },
        ],
      },
      {
        id: 'ndas',
        label: 'No-Deallocate After Sanitize (NDAS)',
        type: 'boolean',
        defaultValue: false,
      },
      {
        id: 'emvs',
        label: 'Enter Media Verification State (EMVS)',
        type: 'boolean',
        defaultValue: false,
      },
      {
        id: 'ause',
        label: 'Allow Unrestricted Sanitize Exit (AUSE)',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    steps: [
      {
        id: 'fmtsan-step-1-prechecks',
        title: 'Pre-Flight Checks: SANICAP, FNA Scope, Write-Protect & PMR Gate',
        explanation:
          'Controller validates command eligibility before starting Format NVM (80h) or Sanitize (84h): no affected namespace may be write protected (Feature 84h -> 20h Namespace is Write Protected); Persistent Memory Region must be disabled (Sanitize -> 23h Prohibited While PMR Enabled); no pending FW activation reset (0Bh/10h/11h); no suspended controller (39h); and Admin queues must not reside in CMB if unsupported (2Ch). Format NVM checks FNA.FNS (SES=000b), FNA.SENS (SES=001b/010b), and FNVMBS; Sanitize checks SANICAP and VERS.',
        focusEntityId: 'nvme-namespace',
        activeEntityIds: [
          'nvme-admin-sq',
          'nvme-controller',
          'nvme-namespace',
          'nvme-lockdown-sanitize',
        ],
        activeLinkIds: ['bus-ctrl-to-asq', 'bus-ctrl-to-ns', 'bus-lockdown-to-ctrl'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-namespace',
            kind: 'BitfieldStrip',
            summary: 'Format NVM CDW10 & Namespace Write Protection pre-flight validated',
            bitfieldUpdates: [
              { fieldId: 'fmt-ses', valueHex: '0x0', valueBin: '000', mutated: true },
              { fieldId: 'fmt-pi', valueHex: '0x0', valueBin: '000', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-lockdown-sanitize',
            kind: 'BitfieldStrip',
            summary: 'Lockdown check passes (OFI=0x84 Sanitize not prohibited)',
            bitfieldUpdates: [
              { fieldId: 'lkdn-prhbt', valueHex: '0x0', valueBin: '0', mutated: true },
              { fieldId: 'lkdn-ofi', valueHex: '0x84', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Format NVM (80h)',
            condition: 'operation == format-nvm',
            targetStepId: 'fmtsan-step-2-format-nvm',
          },
          {
            label: 'Sanitize (84h)',
            condition: 'operation != format-nvm',
            targetStepId: 'fmtsan-step-3-sanitize-start',
          },
        ],
        whenTriggerPaths: [
          'format-nvm',
          'sanitize-block-crypto-overwrite',
          'sanitize-media-verify-ndas',
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.11 (Format NVM, Fig. 194) & Section 5.2.26 (Sanitize, Fig. 453)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Sanitize Error Gates (Figure 453)',
                description:
                  '0Bh/10h/11h FW Activation Reset Required, 23h PMR Enabled, 39h Controller Suspended, 20h NS Write Protected, 2Ch Queue in CMB.',
              },
            ],
            notes:
              'OCP DSSD v2.8 NVMe-AD-7 mandates Block Erase, Overwrite, Crypto Erase, and Sanitize Status Log 81h.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Section 5.2.11 (pp. 232-234) & Section 5.2.26 (pp. 475-478); OCP DSSD v2.8, NVMe-AD-7 (p. 11)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Sections 5.2.11 & 5.2.26 (pp. 232-235, 474-478)',
      },
      {
        id: 'fmtsan-step-2-format-nvm',
        title: 'Format NVM (80h): Update LBAF/PI/MSET & Optional Secure Erase (SES)',
        explanation:
          'Format NVM (80h) configures CDW10 LBAFU[13:12] + LBAFL[3:0], PIL[8], PI[7:5], MSET[4], and SES[11:9] (000b=None, 001b=User Data Erase, 010b=Cryptographic Erase deleting encryption keys). OCP NVMe-AD-5 mandates all three SES modes and NVMe-AD-23 mandates per-namespace formatting (FNA[1:0]=00b). While formatting runs, conflicting I/O and non-exempt Admin commands abort with Format In Progress (84h). After completion, Identify Namespace reflects the new format and previous user data is inaccessible.',
        focusEntityId: 'nvme-namespace',
        activeEntityIds: [
          'nvme-admin-sq',
          'nvme-controller',
          'nvme-admin-cq',
          'nvme-namespace',
          'crypto-xts-aes-engine',
          'ssd-ftl-engine',
          'ssd-l2p-mapping-table',
        ],
        activeLinkIds: [
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-ns',
          'bus-ctrl-to-crypto',
          'bus-ctrl-to-ftl',
          'bus-ftl-to-l2p',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Admin SQ queues Format NVM (80h) with SES=010b Cryptographic Erase',
            pointerUpdates: [{ pointerId: 'asq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'Format 80h',
                hex: '0x80',
                state: 'active',
                meta: 'SES=010b, PI=011b, LBAF=1',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-namespace',
            kind: 'BitfieldStrip',
            summary: 'Format NVM CDW10 commits SES=010b (Crypto Erase) & LBAF=0x1',
            bitfieldUpdates: [
              { fieldId: 'fmt-ses', valueHex: '0x2', valueBin: '010', mutated: true },
              { fieldId: 'fmt-lbafl', valueHex: '0x1', valueBin: '0001', mutated: true },
            ],
          },
          {
            targetEntityId: 'crypto-xts-aes-engine',
            kind: 'CellMatrix',
            summary: 'Media Encryption Key slot 00 zeroized by SES=010b Crypto Erase',
            cellUpdates: [
              {
                cellId: 'mek-slot-00',
                state: 'zeroized',
                label: 'MEK00 ZERO',
                tooltip: 'Cryptographic Erase deleted encryption key for formatted namespace',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'ssd-l2p-mapping-table',
            kind: 'MappingTable',
            summary: 'Namespace L2P entries invalidated post-format',
            mappingUpdates: [
              {
                entryId: 'l2p-entry-0',
                targetValue: 'Unmapped (Formatted)',
                status: 'invalidated',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'Admin CQ posts Format NVM Successful Completion (00h)',
            pointerUpdates: [{ pointerId: 'acq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'Format OK',
                hex: '0x00',
                state: 'completed',
                meta: 'Identify NS updated',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['format-nvm'],
        whenParams: { operation: 'format-nvm' },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.11 (Figure 195 Format NVM CDW10) & Section 5.1.1 (Figure 144)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Format NVM CDW10',
                bits: '13:0',
                description:
                  'LBAFU[13:12], SES[11:9] (000b/001b/010b), PIL[8], PI[7:5], MSET[4], LBAFL[3:0]. Status 0Ah=Invalid Format, 84h=Format In Progress.',
              },
            ],
            notes:
              'OCP NVMe-AD-8 requires deallocated/erased LBAs to return deterministic zeroes after purge.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figures 144 & 195-196 (pp. 204-205, 234-235); OCP DSSD v2.8, NVMe-AD-5/8/23 (pp. 11-12)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.11 (pp. 232-235) & Section 5.1.1 (pp. 204-205)',
      },
      {
        id: 'fmtsan-step-3-sanitize-start',
        title: 'Sanitize (84h) Start -> Idle to Restricted/Unrestricted Processing & Log 81h',
        explanation:
          'Host submits Sanitize (84h) specifying SANACT[2:0] (010b Block, 011b Overwrite, 100b Crypto), AUSE[3] (0b=Restricted Processing, 1b=Unrestricted Processing), OWPASS[7:4] & OIPBP[8] & CDW11.OVRPAT, NDAS[9], EMVS[10], and PREQ[11]. Before posting the Sanitize Admin CQE, controller transitions the Sanitize State Machine from Idle to Restricted or Unrestricted Processing and initializes Sanitize Status Log 81h (SPROG=0h, SOS=010b Sanitizing, MVCNCLD=0b, SCDW10). Sanitize proceeds asynchronously in the background.',
        focusEntityId: 'nvme-controller',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-lockdown-sanitize',
          'nvme-admin-cq',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-lockdown-to-ctrl',
          'bus-ctrl-to-acq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Admin SQ queues Sanitize (84h) starting background state machine',
            pointerUpdates: [{ pointerId: 'asq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'Sanitize 84h',
                hex: '0x84',
                state: 'active',
                meta: 'SANACT=010b/011b/100b; Log 81h SOS=010b',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'Admin CQ posts immediate CQE (sanitize continues in background)',
            pointerUpdates: [{ pointerId: 'acq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'San Started',
                hex: '0x00',
                state: 'completed',
                meta: 'Log 81h initialized prior to CQE',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Enforce Admin/IO Restrictions',
            condition: 'Sanitize State Machine in Processing state',
            targetStepId: 'fmtsan-step-4-admin-restrictions',
          },
        ],
        whenTriggerPaths: ['sanitize-block-crypto-overwrite', 'sanitize-media-verify-ndas'],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.26 (Figures 451-452) & Section 8.1.27.4.1 (Figure 773)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Sanitize CDW10 & CDW11',
                bits: '31:0',
                description:
                  'PREQ[11], EMVS[10], NDAS[9], OIPBP[8], OWPASS[7:4] (0h=16 passes), AUSE[3], SANACT[2:0]; CDW11=OVRPAT.',
              },
              {
                name: 'Sanitize Status Log 81h (Figure 312)',
                offset: '47:00',
                description:
                  'SPROG (01:00, /65536), SSTAT (03:02: SOS[2:0], OPC[7:3], GDE[8], MVCNCLD[9], NDE[10], PRGD[11]), SCDW10 (07:04), ETO/ETBE/ETCE/ETPVDS, SSI.SANS (36[3:0]).',
              },
            ],
            notes:
              'Log 81h is retained across power cycles and resets; Sanitize Namespace (5.2.27) supports Crypto Erase (100b) per NSID.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figure 312 (pp. 340-344), Figures 451-452 (pp. 476-477), Section 8.1.27.4 (pp. 746-748)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.26 (pp. 474-477) & Section 8.1.27.4 (pp. 746-748)',
      },
      {
        id: 'fmtsan-step-4-admin-restrictions',
        title: 'Admin & I/O Processing Restrictions During Sanitize (Section 5.1.1)',
        explanation:
          'While NVM subsystem Sanitize is active (Figure 144), all I/O commands (except Flush where permitted) and prohibited Admin commands—including Device Self-test, Set Features Namespace Write Protection (84h), Sanitize with SANACT != 101b, Persistent Event Log, and Vendor-specific logs—abort with Sanitize In Progress (1Dh). Allowed Admin commands: Abort, AER, Create/Delete I/O SQ/CQ, Identify, Get Features, Keep Alive, NVMe-MI Send/Receive, and Get Log Page for Log 81h, SMART 02h, and Error Info 01h (returning LBA=0h).',
        focusEntityId: 'nvme-controller',
        activeEntityIds: [
          'nvme-admin-sq',
          'nvme-io-sq',
          'nvme-controller',
          'nvme-admin-cq',
          'nvme-io-cq',
        ],
        activeLinkIds: [
          'bus-ctrl-to-asq',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-iocq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'Incoming Read (02h) on I/O SQ blocked during active sanitize',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'Read (Blocked)',
                hex: '0x02',
                state: 'error',
                meta: 'Aborted: 1Dh Sanitize In Progress',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'I/O CQ posts 1Dh (Sanitize In Progress)',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'Err 1Dh',
                hex: '0x1D',
                state: 'error',
                meta: 'Sanitize In Progress',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Admin SQ polls Log Page 81h (Sanitize Status — explicitly allowed)',
            pointerUpdates: [
              { pointerId: 'asq-head', index: 1 },
              { pointerId: 'asq-tail', index: 2 },
            ],
            slotUpdates: [
              {
                index: 1,
                label: 'GetLog 81h',
                hex: '0x02',
                state: 'active',
                meta: 'Poll SPROG & SSTAT (allowed)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Execute Media/Crypto Erase',
            condition: 'Background sanitize engine performs erase passes',
            targetStepId: 'fmtsan-step-5-media-erase-exec',
          },
        ],
        whenTriggerPaths: ['sanitize-block-crypto-overwrite', 'sanitize-media-verify-ndas'],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.1.1 (Figure 144 Admin Commands Allowed During Sanitize)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Allowed Log Pages During Sanitize',
                description:
                  '01h Error Info (LBA=0h), 02h SMART, 0Fh/0Ch/0Eh/10h/11h, 81h Sanitize Status. Persistent Event Log & Vendor Specific logs are prohibited.',
              },
            ],
            notes:
              'In Restricted/Unrestricted Failure states, prohibited commands abort with Sanitize Failed (1Ch).',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Section 5.1.1 Figure 144 (pp. 204-205) & Section 8.1.27.5 (pp. 755-757)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.1.1 Figure 144 (pp. 204-205)',
      },
      {
        id: 'fmtsan-step-5-media-erase-exec',
        title: 'Execute Sanitize: Crypto Erase / Block Erase / Overwrite Passes',
        explanation:
          'Controller executes the selected SANACT across all user data, caches, and over-provisioned/deallocated blocks: Crypto Erase (100b) zeroizes Media Encryption Keys in the AES-XTS engine (ETCE); Block Erase (010b) applies physical NAND block erase pulses (Verase ~23V) across all blocks (ETBE); Overwrite (011b) writes OVRPAT for OWPASS passes (0h=16 passes, inverting per pass if OIPBP=1b, ETO), updating SPROG (0..FFFFh) and OPC in Log 81h.',
        focusEntityId: 'crypto-xts-aes-engine',
        activeEntityIds: [
          'crypto-xts-aes-engine',
          'nvme-controller',
          'ssd-ftl-engine',
          'ssd-l2p-mapping-table',
          'ssd-nand-channel-ctrl',
          'nand-die',
          'nand-plane',
          'nand-block',
        ],
        activeLinkIds: [
          'bus-ctrl-to-crypto',
          'bus-ctrl-to-ftl',
          'bus-ftl-to-l2p',
          'bus-ftl-to-nandctrl',
          'bus-nandctrl-to-die',
          'bus-die-to-plane',
          'bus-plane-to-block',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'crypto-xts-aes-engine',
            kind: 'CellMatrix',
            summary: 'Crypto Erase destroys MEK slots 00..01; all ciphertext unreadable',
            cellUpdates: [
              {
                cellId: 'mek-slot-00',
                state: 'zeroized',
                label: 'MEK00 ZERO',
                tooltip: 'Sanitize Crypto Erase zeroized primary MEK',
                mutated: true,
              },
              {
                cellId: 'mek-slot-01',
                state: 'zeroized',
                label: 'MEK01 ZERO',
                tooltip: 'Sanitize Crypto Erase zeroized secondary MEK',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nand-block',
            kind: 'CellMatrix',
            summary: 'Block Erase / Overwrite clears NAND blocks (SPROG advancing)',
            cellUpdates: [
              {
                cellId: 'blk-cell-0',
                state: 'erased',
                label: 'Erased',
                tooltip: 'NAND block erased/overwritten during Sanitize processing',
                mutated: true,
              },
              {
                cellId: 'blk-cell-1',
                state: 'erased',
                label: 'Erased',
                tooltip: 'NAND block erased/overwritten during Sanitize processing',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'ssd-l2p-mapping-table',
            kind: 'MappingTable',
            summary: 'All L2P mappings invalidated across subsystem',
            mappingUpdates: [
              {
                entryId: 'l2p-entry-0',
                targetValue: 'Sanitized (Unmapped)',
                status: 'invalidated',
                mutated: true,
              },
              {
                entryId: 'l2p-entry-1',
                targetValue: 'Sanitized (Unmapped)',
                status: 'invalidated',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'EMVS=1b -> Media Verification',
            condition: 'emvs == true (Block or Crypto Erase with NDAS=0b)',
            targetStepId: 'fmtsan-step-6-media-verification',
          },
          {
            label: 'EMVS=0b -> Complete & Deallocate',
            condition: 'emvs == false',
            targetStepId: 'fmtsan-step-7-ndas-dealloc-complete',
          },
        ],
        whenTriggerPaths: ['sanitize-block-crypto-overwrite', 'sanitize-media-verify-ndas'],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 8.1.27.2-8.1.27.3 (Block Erase, Overwrite, Crypto Erase)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Sanitize Action Types',
                description:
                  '010b Block Erase (physical erase), 011b Overwrite (OWPASS 1..16 passes, OIPBP bit-invert), 100b Crypto Erase (key destruction).',
              },
            ],
            notes:
              'EMVS=1b is invalid with Overwrite (011b) or NDAS=1b (aborts with Invalid Field in Command).',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Section 5.2.26 (p. 475) & Section 8.1.27.2-3 (pp. 740-744)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 8.1.27.2-3 (pp. 740-744)',
      },
      {
        id: 'fmtsan-step-6-media-verification',
        title: 'Media Verification State (EMVS=1b) & Exit MV (SANACT=101b)',
        explanation:
          'With SANICAP.VERS=1b (mandated by OCP NVMe-AD-26), Block/Crypto Erase with EMVS=1b and NDAS=0b transitions on completion to Media Verification (SPROG=FFFFh) and emits AEN 03h (Entered Media Verification State, AET=110b, LID=81h). Media remains readable for host audit (9Ch Successful Media Verification Read when applicable), while SANACT != 101b aborts. Host then issues Sanitize SANACT=101b (Exit Media Verification State), transitioning to Post-Verification Deallocation -> Idle.',
        focusEntityId: 'nvme-admin-sq',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-io-sq',
          'nvme-aer-cdq',
          'nvme-admin-cq',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-aer-cdq',
          'bus-ctrl-to-acq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: 'AEN 03h (Entered Media Verification State, LID=81h) delivered to host',
            pointerUpdates: [{ pointerId: 'cdq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 0,
                label: 'AEN 03h MV',
                hex: '0x03',
                state: 'active',
                meta: 'Sanitize Entered Media Verification',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Host issues Sanitize SANACT=101b (Exit Media Verification State)',
            pointerUpdates: [
              { pointerId: 'asq-head', index: 2 },
              { pointerId: 'asq-tail', index: 3 },
            ],
            slotUpdates: [
              {
                index: 2,
                label: 'Exit MV 101b',
                hex: '0x84',
                state: 'active',
                meta: 'SANACT=101b -> Post-Verif Dealloc',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Post-Verification Dealloc -> Idle',
            condition: 'Post-Verification Deallocation completes',
            targetStepId: 'fmtsan-step-7-ndas-dealloc-complete',
          },
        ],
        whenTriggerPaths: ['sanitize-media-verify-ndas', 'sanitize-block-crypto-overwrite'],
        whenParams: { emvs: true },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 8.1.27.4.6-8.1.27.4.7 (Media Verification & Post-Verification Dealloc)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Media Verification & Exit (SANACT=101b)',
                description:
                  'Reset or subsystem composition change during MV sets MVCNCLD=1b and forces transition to Post-Verification Deallocation.',
              },
            ],
            notes:
              'OCP DSSD v2.8 NVMe-AD-26 mandates Media Verification state support.',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Sections 8.1.27.4.6-7 (pp. 753-755); OCP DSSD v2.8, NVMe-AD-26 (p. 12)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Sections 8.1.27.4.6-7 (pp. 753-755)',
      },
      {
        id: 'fmtsan-step-7-ndas-dealloc-complete',
        title: 'NDAS/NODRM Handling, Log 81h Completion & AEN 01h/02h',
        explanation:
          'With NDAS=0b (or No-Deallocate Inhibited=1b), controller deallocates all user-data media (OCP NVMe-AD-8 requires subsequent reads return 00h), sets GDE=1b, SSTAT.SOS=001b (Sanitized), SANS=0h (Idle), SPROG=FFFFh, and raises AEN 01h (Sanitize Operation Completed, LID=81h). If NDAS=1b with Feature 17h NODRM=1b (Warning Mode) or OCP NVMe-AD-19 forces deallocation on ECC failure, controller sets SOS=100b (Sanitized Unexpected Deallocate) and raises AEN 02h. Failed operations enter Restricted/Unrestricted Failure until recovery (SANACT=001b in Unrestricted mode).',
        focusEntityId: 'nvme-aer-cdq',
        activeEntityIds: [
          'ssd-gc-wear-leveling',
          'ssd-ftl-engine',
          'nvme-controller',
          'nvme-aer-cdq',
          'nvme-admin-cq',
        ],
        activeLinkIds: ['bus-gc-to-ftl', 'bus-ctrl-to-ftl', 'bus-ctrl-to-aer-cdq', 'bus-ctrl-to-acq'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: 'AEN 01h (Sanitized) or 02h (Unexpected Deallocate) signals Log 81h ready',
            pointerUpdates: [{ pointerId: 'cdq-tail', index: 2 }],
            slotUpdates: [
              {
                index: 1,
                label: 'AEN 01h/02h',
                hex: '0x01',
                state: 'completed',
                meta: 'Log 81h SOS=001b/100b, GDE=1b, SANS=0h',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'Admin CQ returns Log 81h (SPROG=FFFFh, SOS=001b, GDE=1b) and clears AEN',
            pointerUpdates: [{ pointerId: 'acq-tail', index: 2 }],
            slotUpdates: [
              {
                index: 1,
                label: 'Log 81h Done',
                hex: '0x00',
                state: 'completed',
                meta: 'SANS=0h Idle | Power mgmt resumed',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'ssd-gc-wear-leveling',
            kind: 'BitfieldStrip',
            summary: 'All user blocks reclaimed to erased free pool (100% free)',
            bitfieldUpdates: [
              { fieldId: 'gc-free-pct', valueHex: '0x64', mutated: true },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['sanitize-block-crypto-overwrite', 'sanitize-media-verify-ndas'],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.13.1.38 (Log 81h) & Section 5.2.30.1.16 (Feature 17h NODRM)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'SSTAT.SOS & Feature 17h NODRM',
                description:
                  'SOS: 001b Sanitized, 010b Sanitizing, 011b Failed, 100b Sanitized Unexpected Deallocate (AEN 02h when NODRM=1b or forced dealloc).',
              },
            ],
            notes:
              'OCP DSSD v2.8 mandates NODMMAS=01b (NVMe-AD-17), No-Deallocate Inhibited=0b (NVMe-AD-18), and SOS=100b on checksum-triggered dealloc (NVMe-AD-19).',
            sourceCitation:
              'NVM Express Base Specification, Revision 2.4, Figure 312 (pp. 340-342), Figure 492 (pp. 503-504), Section 8.1.27.4 (pp. 748-755); OCP DSSD v2.8, NVMe-AD-17..19 (pp. 11-12)',
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.13.1.38 (pp. 339-344) & Section 5.2.30.1.16 (pp. 503-504)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Sections 5.1.1, 5.2.11, 5.2.13.1.38, 5.2.26-27, 5.2.30.1.16, 8.1.27 (pp. 204-205, 232-235, 339-344, 474-480, 503-504, 737-757); OCP DSSD v2.8, Section 4.3 NVMe-AD-5..26 (pp. 11-12)',
  },
];
