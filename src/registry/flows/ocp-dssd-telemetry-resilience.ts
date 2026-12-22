import type { Flow } from '../../schema/atlas';

export const flows: Flow[] = [
  {
    id: 'flow-ocp-telemetry-pull',
    title: 'OCP Host & Controller-Initiated Telemetry Pull (Logs 07h/08h/C9h)',
    domain: 'ocp-dssd-telemetry-health',
    summary:
      'Triggering snapshot via Feature C8h / Log 07h, reading Data Areas 1-4 (including OCP 2.8 human-readable Areas 3-4), Context Descriptors, Event FIFO, and String Log C9h.',
    triggerPaths: ['in-band-admin-log', 'oob-nvme-mi-tunnel'],
    parameters: [
      {
        id: 'telemetryMode',
        label: 'Telemetry Initiation Mode',
        type: 'enum',
        defaultValue: 'host-07h',
        options: [
          {
            value: 'host-07h',
            label: 'Host-Initiated (Log 07h, CTHID=1b)',
            description: 'Host captures an on-demand snapshot via Get Log Page LID 07h (Create Telemetry Host-Initiated Data).',
          },
          {
            value: 'ctrl-08h',
            label: 'Controller-Initiated (Log 08h, TCDA=1)',
            description: 'Device captures error-triggered telemetry (TCDA=01h) and raises Telemetry Log Changed AEN.',
          },
        ],
      },
      {
        id: 'da34Format',
        label: 'Data Area 3 & 4 Format (v2.8 vs v2.7)',
        type: 'enum',
        defaultValue: 'tvdfhr',
        options: [
          {
            value: 'tvdfhr',
            label: 'v2.8 Full Human-Readable (TVDFHR=1b)',
            description: 'Feature C8h TDFHRSFV=1b, TDFHRSF=1b; Data Areas 3 & 4 fully decodable by nvme-cli OCP plugin (Major 0004h).',
          },
          {
            value: 'tvdphr',
            label: 'v2.8 Part Human-Readable (TVDPHR=1b)',
            description: 'Feature C8h TDFHRSFV=1b, TDFHRSF=0b; Data Areas 3 & 4 mix open OCP STATI/FIFOs with vendor sections.',
          },
          {
            value: 'vendor-v27',
            label: 'v2.7 Vendor-Unique Blob (Major 0003h)',
            description: 'Legacy OCP v2.7 layout: open decodable Data Areas 1-2 only, vendor-proprietary Data Areas 3-4.',
          },
        ],
      },
      {
        id: 'da4Support',
        label: 'Host Behavior DA4S Enabled',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    steps: [
      {
        id: 'tel-check-caps',
        title: 'Inspect Log C4h (DCLP-15) & Configure Feature C8h',
        explanation:
          'Host queries Device Capabilities Log C4h (DCLP-15 bytes 275:274 bits 1:0 TVDFHRSPT/TVDPHRSPT) and Identify Controller LPA.DA4S, then issues Set Features FID C8h (renamed Telemetry Management in v2.8 from Telemetry Profile in v2.7) to pick Telemetry Profile (TPS bits 7:0, Profile 0 default or Profile 1 max debug) and v2.8 DA3/DA4 human-readable mode (TDFHRSFV bit 9, TDFHRSF bit 10). Host Behavior Support Feature 16h enables Data Area 4 access beyond the 32 MiB DA1-DA3 cap (TEL-26).',
        focusEntityId: 'ocp-caps-hwcomp-logs',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'ocp-dssd-platform',
          'ocp-caps-hwcomp-logs',
          'ocp-telemetry-engine',
        ],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-ctrl-to-hwcomp', 'bus-ctrl-to-telemetry'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-caps-hwcomp-logs',
            kind: 'MappingTable',
            summary: 'Log C4h DCLP-15 reports TVDFHRSPT=1b & TVDPHRSPT=1b',
            mappingUpdates: [
              {
                entryId: 'log-c4-cb',
                targetValue: 'DCLP-15: TVDFHRSPT=1b TVDPHRSPT=1b | C5h..C7h | CBh',
                meta: 'v2.8 C4h v0003h + Feat C8h',
                status: 'hit',
              },
            ],
          },
          {
            targetEntityId: 'ocp-telemetry-engine',
            kind: 'CellMatrix',
            summary: 'Feature C8h configures DA3/DA4 mode & Telemetry Profile',
            cellUpdates: [
              {
                cellId: 'tel-da3',
                hex: 'C8h: TVDFHR/PHR',
                state: 'da3',
                tooltip: 'OCP v2.8 TELDF-69: Feature C8h selects TVDFHR or TVDPHR for Data Areas 3 & 4',
              },
              {
                cellId: 'tel-da4',
                hex: 'DA4S=1b',
                state: 'da4',
                tooltip: 'TEL-26: Host Behavior Feature 16h enables DA4 retrieval past 32 MiB cap',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'v2.7 Legacy Drive (DCLP-15=00b)',
            condition: 'da34Format == vendor-v27',
            targetStepId: 'tel-header-da1',
          },
        ],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.10 DCLP-15 (p. 76), 4.9.7 TEL-26 (p. 101) & 4.15.17 Feature C8h (pp. 197-200)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'DCLP-15 (Telemetry & LM Data Format Support)',
                offset: 'Log C4h Bytes 275:274',
                bits: '1:0',
                value: 'TVDFHRSPT=1b, TVDPHRSPT=1b',
                description: 'Advertises v2.8 human-readable Data Area 3 & 4 support.',
              },
              {
                name: 'Feature C8h CDW11 (TPS / TDFHRSFV / TDFHRSF)',
                offset: 'CDW11[10:0]',
                bits: '10 TDFHRSF, 9 TDFHRSFV, 7:0 TPS',
                description:
                  'Selects Telemetry Profile (Profile 0 default, Profile 1 max debug) and sets TVDFHR=1b or TVDPHR=1b in DA1 byte 34.',
              },
            ],
            notes: 'Feature C8h was titled Telemetry Profile in OCP v2.7 (p. 162) and expanded to Telemetry Management in v2.8 (p. 197).',
            sourceCitation:
              'OCP DSSD v2.8 FINAL, Sec 4.8.10 DCLP-15 (p. 76), Sec 4.9.7 TEL-26 (p. 101), Sec 4.15.17 (pp. 197-200); OCP DSSD v2.7, Sec 4.15.17 (p. 162)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.8.10, 4.9.7 & 4.15.17 (pp. 76, 101, 197-200)',
      },
      {
        id: 'tel-inband-submit',
        title: 'In-Band Host Submits Get Log Page (07h/08h) via ASQ',
        explanation:
          'Over the in-band PCIe path, host nvme-cli (v2.16+ Linux or Windows plugin) builds a 64B Admin Get Log Page SQE (opcode 02h, LID 07h with CTHID=1b or LID 08h, RAE=0b/1b, NUMDL/LPOL) in ASQ and rings SQ0TDBL at BAR0+1000h. Setting CTHID=1b snapshots Data Area 1 (64 blocks = 32,768B, Last Block 040h per TEL-6) with <1 ms typical / <5 ms max I/O latency impact (TEL-5).',
        focusEntityId: 'nvme-admin-sq',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'ocp-telemetry-engine',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-telemetry',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Get Log Page 07h (CTHID=1b) enqueued in ASQ',
            pointerUpdates: [{ pointerId: 'asq-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'GetLog (07h)',
                hex: '0x02',
                state: 'active',
                meta: 'LID=07h CTHID=1b NUMDL=1FFFh',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Controller-Initiated Event',
            condition: 'telemetryMode == ctrl-08h',
            targetStepId: 'tel-ctrl-event-aen',
          },
        ],
        whenTriggerPaths: ['in-band-admin-log'],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.13.1.8 Telemetry Host-Initiated (Log 07h)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CDW10 (LID / LSP / RAE)',
                offset: 'SQE 43:40',
                bits: 'LID[7:0]=07h, LSP[14:8] (b0=CTHID), RAE[15]',
                description: 'CTHID=1b triggers fresh internal snapshot into Log 07h Data Areas.',
              },
              {
                name: 'CDW11 / CDW12..13 (MCDA / LPOL)',
                description: 'MCDA selects Maximum Created Data Area; LPOL/LPOU stream 512B blocks sequentially.',
              },
            ],
            notes: 'Per TEL-5/TEL-6, Profile 0 Data Area 1 is 32,768 bytes (Last Block = 040h) with <5 ms max I/O impact.',
            sourceCitation:
              'NVMe Base Rev 2.4, Sec 5.2.13.1.8 (pp. 258-261); OCP DSSD v2.8 FINAL, Sec 4.9.7 TEL-5/TEL-6 (p. 100)',
          },
        ],
        sourceCitation:
          'NVMe Base Rev 2.4, Sec 5.2.13.1.8 (pp. 258-261); OCP DSSD v2.8 FINAL, Sec 4.9.7 (p. 100)',
      },
      {
        id: 'tel-oob-tunnel',
        title: 'OOB BMC Tunnels Get Log Page (07h/08h) via NVMe-MI MCTP',
        explanation:
          'When the host OS is hung or telemetry is pulled out-of-band, the BMC wraps an NVMe Admin Get Log Page (02h, LID 07h/08h) inside an NVMe-MI NMIMT=2h message (with IC=1b and 32-bit CRC-32C MIC) over MCTP SMBus/I2C (400 kHz, 250B MTU) or PCIe VDM. The Management Endpoint demultiplexes the packet into Command Slot 0/1 and forwards the tunneled Admin command to the NVMe controller via bus-mi-to-ctrl.',
        focusEntityId: 'nvme-mi-endpoint',
        activeEntityIds: [
          'host-bmc',
          'nvme-mi-mctp-transport',
          'nvme-mi-endpoint',
          'nvme-controller',
          'ocp-telemetry-engine',
        ],
        activeLinkIds: [
          'bus-bmc-to-nvme-mi',
          'bus-mctp-to-mi',
          'bus-mi-to-ctrl',
          'bus-ctrl-to-telemetry',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-bmc',
            kind: 'MappingTable',
            summary: 'BMC issues OOB tunneled Get Log Page 07h/08h over MCTP',
            mappingUpdates: [
              {
                entryId: 'bmc-mi-target-1',
                targetValue: 'Tunneled Admin GetLog (07h/08h)',
                targetHex: 'NMIMT=2h',
                meta: '4 KiB chunks via LPOL/LPOU + CRC-32C',
                status: 'hit',
              },
            ],
          },
          {
            targetEntityId: 'nvme-mi-endpoint',
            kind: 'BitfieldStrip',
            summary: 'NMIMT=2h (Tunneled Admin) + IC=1b active in Command Slot 0',
            bitfieldUpdates: [
              { fieldId: 'nmh-nmimt', valueHex: '2h', valueBin: '0010' },
              { fieldId: 'nmh-ic', valueHex: '1h', valueBin: '1' },
            ],
          },
        ],
        branches: [
          {
            label: 'Controller-Initiated Event',
            condition: 'telemetryMode == ctrl-08h',
            targetStepId: 'tel-ctrl-event-aen',
          },
        ],
        whenTriggerPaths: ['oob-nvme-mi-tunnel'],
        specOverlays: [
          {
            specName: 'NVM Express Management Interface Specification, Revision 2.2',
            sectionRef: 'Section 3.1.1 (NMIMT=2h) & Section 6 Figure 137 (OOB Admin Tunneling)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'NVMe-MI Tunneled Get Log Page (02h)',
                offset: 'NMH NMIMT=2h',
                value: 'Max 4,224B OOB msg',
                description: 'Reads Log 07h/08h/C9h in <=4 KiB slices using LPOL/LPOU byte offsets.',
              },
            ],
            notes: 'OOB telemetry retrieval works independently of PCIe host driver state.',
            sourceCitation:
              'NVMe-MI Rev 2.2, Sec 3.1.1 (pp. 40-44) & Sec 6 Fig. 137 (pp. 140-145); OCP DSSD v2.8 FINAL, Sec 11.3 (pp. 245-248)',
          },
        ],
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 3.1.1 & 6 (pp. 40-44, 140-145); OCP DSSD v2.8 FINAL, Sec 11.3 (pp. 245-248)',
      },
      {
        id: 'tel-ctrl-event-aen',
        title: 'Error Triggers Log 08h (TCDA=01h) & Telemetry Changed AEN',
        explanation:
          'Only on error conditions (TEL-21, or injected Event 0029h EVTDEF-43 in v2.8), the controller freezes debug state into Log 08h, writes a non-zero Error ID into Reason Identifier TELRI-1 (TEL-13), increments TCDGN, flips TCDA from 00h to 01h, and completes an outstanding AER with Telemetry Log Changed (Notice AET=010b, LID=08h per TEL-12). Host reads Log 08h with RAE=0b to clear TCDA back to 00h once extraction completes.',
        focusEntityId: 'nvme-aer-cdq',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'ocp-telemetry-engine',
          'nvme-aer-cdq',
          'nvme-admin-cq',
        ],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-ctrl-to-telemetry', 'bus-ctrl-to-aer-cdq', 'bus-ctrl-to-acq'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: 'Telemetry Log Changed AEN (LID=08h) dispatched',
            pointerUpdates: [{ pointerId: 'cdq-tail', index: 4 }],
            slotUpdates: [
              {
                index: 3,
                label: 'AEN: Tel08h',
                hex: '0x080202',
                state: 'active',
                meta: 'AET=010b AEI=02h LID=08h (TCDA=1)',
              },
            ],
          },
          {
            targetEntityId: 'ocp-telemetry-engine',
            kind: 'CellMatrix',
            summary: 'Header TCDA=01h & non-zero TELRI-1 latched',
            cellUpdates: [
              {
                cellId: 'tel-hdr',
                hex: 'TCDA=01h',
                state: 'header',
                tooltip: 'TELRI-1 non-zero Error ID latched; TCDGN incremented (TEL-12/13/21)',
              },
            ],
          },
        ],
        branches: [],
        whenParams: { telemetryMode: 'ctrl-08h' },
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.9.7 TEL-12, TEL-13, TEL-21 (pp. 100-101) & 4.15.3.4 EVTDEF-43 (p. 183)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'TELRI-1..6 (Reason Identifier)',
                offset: 'Header Bytes 511:384',
                description: 'Error ID (7:0), File ID (71:64), Line Number (73:72), Valid Flags (74); persistent across resets (TEL-4).',
              },
              {
                name: 'TCDA / TCDGN',
                offset: 'Header Bytes 382 / 383',
                value: 'TCDA=01h',
                description: 'Generated exclusively on error conditions (TEL-21); cleared on Log 08h read with RAE=0b.',
              },
            ],
            notes: 'v2.8 added Event Injection ID 0029h (EVTDEF-43) to test TCDA=1 generation and Telemetry Log Changed AEN handling.',
            sourceCitation:
              'OCP DSSD v2.8 FINAL, Sec 4.9.7 (pp. 100-101) & Sec 4.15.3.4 EVTDEF-43 (p. 183); NVMe Base Rev 2.4, Sec 5.2.13.1.9 (pp. 261-262)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec 4.9.7 & 4.15.3.4 (pp. 100-101, 183); NVMe Base Rev 2.4, Sec 5.2.13.1.9 (pp. 261-262)',
      },
      {
        id: 'tel-header-da1',
        title: 'Read 512B NVMe Header & Data Area 1 (SMART 02h/C0h Mirrors)',
        explanation:
          'Controller DMA-transfers the 512B NVMe Telemetry Header (Data Area 1-4 Last Blocks, THS=02h subsystem scope, TELRI) plus the 32,768B Data Area 1 (Last Block 040h). Data Area 1 carries TELDF-1 Major Version (0004h in v2.8 vs 0003h in v2.7), GUID BA560A9C3043424CBC73719D87E64EFAh, TELDF-69 Telemetry Log Info (TVDFHR bit 1 / TVDPHR bit 0), String Log Size SLPS, Event FIFO 1-16 locations, a 512B copy of SMART Log 02h (bytes 1023:512), and a 512B copy of SMART Extended Log C0h (bytes 1535:1024).',
        focusEntityId: 'ocp-telemetry-engine',
        activeEntityIds: [
          'ocp-smart-extended-c0',
          'ocp-telemetry-engine',
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-iommu',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-ctrl-to-smart-c0',
          'bus-ctrl-to-telemetry',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-iommu-to-rc-root-ports',
          'bus-iommu-to-dram',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-telemetry-engine',
            kind: 'CellMatrix',
            summary: 'Header + Data Area 1 (32 KiB, Major 0004h, SMART 02h/C0h) read',
            cellUpdates: [
              {
                cellId: 'tel-hdr',
                hex: '512B OK',
                state: 'header',
                tooltip: 'Header bytes 511:0 parsed: DA1-4 Last Blocks, THS=02h, TELRI-1..6',
              },
              {
                cellId: 'tel-da1',
                hex: 'v0004h / 040h',
                state: 'da1',
                tooltip: 'DA1 32 KiB: GUID BA560A9C..., TELDF-69, SMART 02h (1023:512) + C0h (1535:1024)',
              },
            ],
          },
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'Log C0h v0007h snapshot mirrored in DA1 bytes 1535:1024',
            mappingUpdates: [
              {
                entryId: 'c0-ver-guid',
                targetValue: 'Mirrored in DA1 (1535:1024) | v0007h',
                status: 'hit',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.9.17.1 Telemetry Data Format (TELDF-1..12, TELDF-67..69, pp. 144-156)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'TELDF-1 / TELDF-5',
                offset: 'DA1 Bytes 1:0 & 31:16',
                value: 'Major=0004h (v2.8) / 0003h (v2.7), GUID BA560A9C...',
                description: 'Non-backward-compatible Major bump in v2.8 marks DA3/DA4 expansion.',
              },
              {
                name: 'TELDF-69 (Telemetry Log Info)',
                offset: 'DA1 Byte 34',
                bits: '1 TVDFHR, 0 TVDPHR',
                description: 'Mutually exclusive flags declaring DA3/DA4 full or partial human readability.',
              },
            ],
            notes: 'Data Area 1 is refreshed in the background at least every 10 minutes (TEL-8).',
            sourceCitation:
              'OCP DSSD v2.8 FINAL, Sec 4.9.17.1 (pp. 144-156); OCP DSSD v2.7, Sec 4.9.17.1 (p. 123)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec 4.9.7 & 4.9.17.1 (pp. 100, 144-156); OCP DSSD v2.7, Sec 4.9.17.1 (p. 123)',
      },
      {
        id: 'tel-stats-context',
        title: 'Parse Statistic Buffers & Context Descriptors (6Dh–71h)',
        explanation:
          'Using Data Area 1-4 Statistic Start and Statistic Size Dwords (TELDF-13..17, TELDF-70..72), the parser walks packed 8-byte Statistic Descriptor Headers (STATF-1..5). Standard IDs STATI-2..134 expose Host vs GC Write Bandwidth (0002h/0003h), relocation writes (000Fh-0012h), and ECC/PCIe counters, while Context Statistic Descriptors (STATF-2 bit 6=1b) group child descriptors by NSID (006Dh), Controller (006Eh), Queue (006Fh), and FDP Reclaim Unit Handle (0071h in v2.8).',
        focusEntityId: 'ocp-telemetry-stats-area',
        activeEntityIds: ['ocp-telemetry-engine', 'ocp-telemetry-stats-area'],
        activeLinkIds: ['bus-telemetry-to-stats'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-telemetry-stats-area',
            kind: 'MappingTable',
            summary: 'STATI counters & Context Descriptors (NSID/CTLR/Queue/FDP) decoded',
            mappingUpdates: [
              {
                entryId: 'stati-0002',
                targetValue: 'Host Write 72% + GC Write 28% (WAF = 1.39x)',
                status: 'hit',
              },
              {
                entryId: 'stati-ctx-71',
                targetValue: 'FDP RUH #0..#3 scoped wear/write counters',
                meta: 'STATI-116 (v2.8 CTX-FDP)',
                status: 'hit',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.9.10-4.9.12 Statistic & Context Descriptors (pp. 103-122)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'STATF-1..5 (Statistic Descriptor Header)',
                offset: '8B Header',
                description: 'ID (1:0), Info (2: b6 Context Index, b5:4 Host Hint Type, b3:0 Behavior), NS Info (3), Size DW (5:4), NSID[15:0] (7:6).',
              },
              {
                name: 'Context Descriptors (006Dh–0071h)',
                value: '6Dh NSID, 6Eh CTLR, 6Fh Queue, 71h FDP RUH',
                description: 'STAT-CSD-3 prohibits nesting a Context Descriptor inside another Context Descriptor.',
              },
            ],
            notes: 'TEL-23 mandates SMART 02h, SMART C0h, and Endurance Group 09h STATI entries in Data Area 1 with Host Hint Type 1.',
            sourceCitation:
              'OCP DSSD v2.8 FINAL, Sec 4.9.10-4.9.12 (pp. 103-122); OCP DSSD v2.7, Sec 4.9.12 (pp. 99-103)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.9.10-4.9.12 (pp. 103-122)',
      },
      {
        id: 'tel-event-fifo-c9',
        title: 'Walk Event FIFOs 1–16 & Resolve Strings via Log C9h',
        explanation:
          'The decoder reads the Event FIFO 1-16 Location Table (TELDF-18..65, which in v2.8 permits selector values 03h and 04h in addition to 01h/02h), extracts contiguous 4B-header EVENTD descriptors (Debug Event Classes 01h-0Dh and Vendor Unique 80h-FFh), and fetches Telemetry String Log Page C9h (GUID B13A8369..., sized by SLPS) to resolve FIFO names (bytes 383:128), VU STATI IDs (SITS=6Ch), and VU Event IDs (ESTS/VUETS) into ASCII strings.',
        focusEntityId: 'ocp-telemetry-event-fifo',
        activeEntityIds: [
          'ocp-telemetry-engine',
          'ocp-telemetry-event-fifo',
          'ocp-telemetry-stats-area',
          'ocp-log-pages-suite',
        ],
        activeLinkIds: ['bus-telemetry-to-fifo', 'bus-telemetry-to-stats', 'bus-telemetry-to-string-log-c9'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-telemetry-event-fifo',
            kind: 'RingBuffer',
            summary: 'Event FIFO slot 5 appended & decoded via Log C9h ASCII table',
            pointerUpdates: [{ pointerId: 'fifo-write', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: '08h Media / VU',
                hex: 'Class 08h / 80h',
                state: 'active',
                meta: 'Resolved via Log C9h ESTS/VUETS',
              },
            ],
          },
          {
            targetEntityId: 'ocp-telemetry-stats-area',
            kind: 'MappingTable',
            summary: 'VU STATI 8000h+ resolved through Log C9h SITS -> ASCTS',
            mappingUpdates: [
              {
                entryId: 'stati-vu-c9',
                targetValue: 'Log C9h SITS (6Ch) -> "NAND_SOFT_RETRY_CNT"',
                status: 'hit',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.15 Telemetry String Log C9h (pp. 85-92) & 4.9.15-4.9.16 Event FIFOs (pp. 124-144)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'EVENTD-1..4',
                offset: 'Bytes 3:0+',
                description: 'Byte 0 Debug Event Class (01h-0Dh, 80h-FFh), Bytes 2:1 Event ID, Byte 3 Size in Dwords.',
              },
              {
                name: 'Log C9h GUID & Table Pointers',
                value: 'B13A83691A8F408B9EA495940057AA44h',
                description: 'SITS=6Ch (STATI strings), ESTS (Event strings), VUETS (VU Event strings), ASCTS (ASCII pool).',
              },
            ],
            notes: 'TEL-20 prohibits repurposing or removing VU STATI or Event ID strings across firmware updates.',
            sourceCitation:
              'OCP DSSD v2.8 FINAL, Sec 4.8.15 (pp. 85-92), Sec 4.9.7 TEL-20 (p. 101) & Sec 4.9.15-4.9.16 (pp. 124-144)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.8.15 & 4.9.15-4.9.16 (pp. 85-92, 124-144)',
      },
      {
        id: 'tel-da3-da4-decode',
        title: 'Extract Data Areas 3–4 (v2.8 TVDFHR/PHR & DA4S) for Fleet Analytics',
        explanation:
          'Host reads Data Area 3 (within the NVMe 32 MiB DA1-DA3 ceiling) and Data Area 4 (extended capacity when DA4S=1b per TEL-26). In OCP DSSD v2.8, setting TVDFHR=1b (or TVDPHR=1b) makes Data Areas 3 and 4 openly decodable by the standardized Linux/Windows nvme-cli OCP plugin (95% shared codebase), eliminating vendor-only black-box blobs in v2.7 and powering closed-loop fleet predictive failure detection (tracking Write Amp outliers vs Soft ECC spikes to schedule planned drive replacement before outage).',
        focusEntityId: 'ocp-telemetry-engine',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'ocp-telemetry-engine',
          'ocp-telemetry-stats-area',
          'ocp-telemetry-event-fifo',
          'ocp-log-pages-suite',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-telemetry',
          'bus-telemetry-to-stats',
          'bus-telemetry-to-fifo',
          'bus-telemetry-to-string-log-c9',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-telemetry-engine',
            kind: 'CellMatrix',
            summary: 'Data Areas 1-4 decoded via nvme-cli OCP plugin for fleet health scoring',
            cellUpdates: [
              {
                cellId: 'tel-da2',
                hex: 'Decoded OK',
                state: 'da2',
                tooltip: 'DA2 latency-impacting STATI & Event FIFOs parsed',
              },
              {
                cellId: 'tel-da3',
                hex: 'TVDFHR OK',
                state: 'da3',
                tooltip: 'v2.8 DA3 human-readable debug decoded without proprietary vendor tools',
              },
              {
                cellId: 'tel-da4',
                hex: 'DA4S Complete',
                state: 'da4',
                tooltip: 'Extended DA4 (>32 MiB) decoded and correlated in fleet telemetry pipeline',
              },
            ],
          },
          {
            targetEntityId: 'ocp-log-pages-suite',
            kind: 'MappingTable',
            summary: 'Logs 07h/08h + C9h telemetry pull cycle complete',
            mappingUpdates: [
              {
                entryId: 'log-c9-cb',
                targetValue: 'String Log C9h (v01h) + v2.8 Admin Cmd History CBh',
                status: 'hit',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'Recent Advancements in OCP Telemetry for SSDs',
            sectionRef: 'Micron (Kevin Brent) & Meta (DJ Frometa) OCP Talk + OCP DSSD v2.8 TEL-14/26/69',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'v2.5/v2.7 -> v2.8 DA3/DA4 Expansion',
                value: 'TVDFHR=1b / TVDPHR=1b + DA4S=1b',
                description: 'Expands human-readable nvme-cli OCP plugin decoding beyond 32 MiB DA1-DA3 into DA3 and DA4 across Linux & Windows.',
              },
            ],
            notes: 'Enables proactive fleet remediation by correlating WAF outliers and Soft ECC trends before unplanned SSD failures.',
            sourceCitation:
              'Recent Advancements in OCP Telemetry for SSDs (Micron/Meta); OCP DSSD v2.8 FINAL, Sec 4.9.7 TEL-14/26 (pp. 100-101) & TELDF-69 (p. 145)',
          },
        ],
        sourceCitation:
          'Recent Advancements in OCP Telemetry for SSDs (Micron/Meta); OCP DSSD v2.8 FINAL, Sec 4.9.7 & 4.9.17.1 (pp. 100-101, 145)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sec 4.8.15, 4.9.7-4.9.17 & 4.15.17 (pp. 85-156, 197-200); OCP DSSD v2.7, Sec 4.9 & 4.15.17 (pp. 81-129, 162); NVMe Base 2.4, Sec 5.2.13.1.8-9 (pp. 258-262); Recent Advancements in OCP Telemetry for SSDs',
  },

  {
    id: 'flow-ocp-latency-monitor',
    title: 'OCP Latency Monitor Outlier Capture (Feature C5h & Log C3h/CAh)',
    domain: 'ocp-dssd-telemetry-health',
    summary:
      'Configuring 4 active bucket thresholds, latching Active->Static buckets on timer expiry, and debugging outliers via CAh.',
    triggerPaths: ['in-band-admin-io', 'oob-mi-c3-poll'],
    parameters: [
      {
        id: 'alcalmMode',
        label: 'Active Measured Latency Mode (ALCALM1S)',
        type: 'enum',
        defaultValue: 'largest',
        options: [
          {
            value: 'largest',
            label: 'Mode 1: Largest Latency (ALCALM1S=1b)',
            description: 'Updates Measured Latency & Timestamp whenever a larger outlier occurs after Minimum Window expires.',
          },
          {
            value: 'first',
            label: 'Mode 0: First Event (ALCALM1S=0b)',
            description: 'Latches the first outlier per bucket/command type until bucket reset or rollover.',
          },
        ],
      },
      {
        id: 'cahFormat',
        label: 'Log CAh Debug Telemetry Format',
        type: 'enum',
        defaultValue: 'v28-full',
        options: [
          {
            value: 'v28-full',
            label: 'v2.8 Full Human-Readable (LMDFHRE=1b)',
            description: 'LMDS-12 FHRC=1b: Log CAh formatted as Telemetry DA1-4 fully decodable by nvme-cli OCP plugin.',
          },
          {
            value: 'v28-part',
            label: 'v2.8 Part Human-Readable (LMDPHRE=1b)',
            description: 'LMDS-12 PHRC=1b: Log CAh formatted as Telemetry DA1-4 with mixed open & vendor debug data.',
          },
          {
            value: 'v27-vu',
            label: 'v2.7 Vendor-Specific CAh (00b)',
            description: 'Legacy proprietary Log CAh payload when both LMDPHRE and LMDFHRE are 0b.',
          },
        ],
      },
      {
        id: 'timerRollover',
        label: 'Simulate Active Bucket Timer Expiry',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    steps: [
      {
        id: 'lm-config-c5h',
        title: 'Configure Feature C5h (4096B LMDS-1..12) & Enable LMFE=1b',
        explanation:
          'Host issues Set Features FID C5h (SV=1b persistent) pointing to a 4096B PRP payload (LMDS-1..12). It programs Active Bucket Timer Threshold (default 07E0h in 5-min increments = 7 days), ordered Thresholds A < B < C < D (5 ms units; defaults 05h=25ms, 13h=95ms, 1Eh=150ms, 2Eh=230ms), Active Latency Configuration (ALCALM1S), Minimum Window (default 0Ah = 1.0 s), Debug Log Trigger Enable, LMFE=01h, and v2.8 LMCONFIGE PHRC/FHRC (LMDS-12 bits 1:0). Issuing C5h resets Active and Static Buckets (LMLOG-6).',
        focusEntityId: 'ocp-latency-monitor',
        activeEntityIds: ['host-nvme-driver', 'nvme-bar0-registers', 'nvme-controller', 'nvme-admin-sq', 'ocp-latency-monitor'],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-ctrl-to-asq', 'bus-ctrl-to-latmon'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-latency-monitor',
            kind: 'BitfieldStrip',
            summary: 'Feature C5h enables LMFE=1b, ALCALM1S, Thresholds A-D & v2.8 LMDFHRE=1b',
            bitfieldUpdates: [
              { fieldId: 'lm-lmfe', valueHex: '0x1', valueBin: '1' },
              { fieldId: 'lm-lmdfhre', valueHex: '0x1', valueBin: '1' },
              { fieldId: 'lm-thresh-a', valueHex: '0x08' },
              { fieldId: 'lm-thresh-b', valueHex: '0x14' },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.15.11 Feature C5h (LMDS-1..12, pp. 190-193) & 4.8.8 LMLOG-6 (p. 55)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'LMDS-1..10 & LMDS-12',
                offset: '4096B PRP Bytes 13:0',
                description:
                  'Timer Threshold (1:0), Thresholds A-D (5:2), Active Latency Config (7:6), Min Window (8), Debug Trigger Enable (10:9), Discard Debug Log (11), LMFE (12), v2.8 LMCONFIGE (13: b1 PHRC, b0 FHRC).',
              },
            ],
            notes: 'Factory default has LMFE=0b; once enabled, bucket counters and thresholds persist across power cycles (LMLOG-1, LMLOG-7).',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.8 (pp. 54-55) & Sec 4.15.11 (pp. 190-193)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.8 & 4.15.11 (pp. 54-55, 190-193)',
      },
      {
        id: 'lm-io-sample',
        title: 'Sample SQ-Fetch-to-CQ-Post Duration on Read / Write / Deallocate',
        explanation:
          'For every NVM Read (02h), Write (01h), and Dataset Management Deallocate (09h AD=1) command, the controller starts a latency timer when the SQE is fetched from I/O SQ and stops it when the CQE is posted to I/O CQ, recording the completion timestamp using NVMe Timestamp Feature 0Eh (or Power-On Hours if Feature 0Eh was not set, per LMLOG-8/LMLOG-9).',
        focusEntityId: 'nvme-controller',
        activeEntityIds: ['nvme-io-sq', 'nvme-controller', 'nvme-io-cq', 'ocp-latency-monitor'],
        activeLinkIds: ['bus-ctrl-to-iosq', 'bus-ctrl-to-iocq', 'bus-ctrl-to-latmon'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'Read (02h) & Write (01h) fetched from SQ1 for latency timing',
            slotUpdates: [
              {
                index: 2,
                label: 'Write (01h)',
                hex: '0x01',
                state: 'active',
                meta: 'T_fetch latched -> tail-latency watch',
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'CQE posted with measured SQ->CQ latency 265 ms (>= Thresh D)',
            slotUpdates: [
              {
                index: 2,
                label: 'SQ1 CID=0102',
                hex: '265ms',
                state: 'error',
                meta: 'Outlier >= Thresh D (230 ms)',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.8 LMLOG-8..9 (pp. 54-55) & 22.2.2 Active Bucket Description (pp. 288-291)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Tracked Command Opcodes',
                value: 'Read (02h), Write (01h), DSM Deallocate (09h AD=1)',
                description: 'Measures SSD-internal execution + queueing from SQ fetch to CQ post to isolate SSD stalls from host queuing.',
              },
            ],
            notes: 'Helps hyperscalers (e.g., Meta fleet dashboards) distinguish SSD-side stalls from host block-layer stalls.',
            sourceCitation:
              'OCP DSSD v2.8 FINAL, Sec 4.8.8 (pp. 54-55) & Sec 22.2.2 (pp. 288-291); Recent Advancements in OCP Telemetry for SSDs',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.8 & 22.2.2 (pp. 54-55, 288-291)',
      },
      {
        id: 'lm-active-accumulate',
        title: 'Classify into Active Buckets 0–3 & Atomically Update Stamp',
        explanation:
          'The threshold comparator maps duration into [A,B)->Bucket 0, [B,C)->Bucket 1, [C,D)->Bucket 2, or >=D->Bucket 3 (durations < A are ignored). Saturating 32-bit counters increment on every hit (LMLOG-2). When ALCALM1S=1b and the Active Latency Minimum Window (1.0 s default) has elapsed, the larger Measured Latency (1 ms/LSB) and Latency Stamp update atomically; when ALCALM1S=0b, only the first outlier is latched.',
        focusEntityId: 'ocp-latency-active-buckets',
        activeEntityIds: ['ocp-latency-monitor', 'ocp-latency-active-buckets'],
        activeLinkIds: ['bus-latmon-to-active'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-latency-active-buckets',
            kind: 'CellMatrix',
            summary: 'Active Buckets 1-3 record Read/Write/Dealloc tail outliers',
            cellUpdates: [
              {
                cellId: 'lm-active-b1-dealloc',
                hex: '4',
                state: 'counting',
                tooltip: 'Bucket 1 [B..C): 4 Deallocate outliers',
              },
              {
                cellId: 'lm-active-b2-read',
                hex: '2 (180ms)',
                state: 'outlier',
                tooltip: 'Bucket 2 [C..D): 2 Read outliers, Measured Latency=180 ms',
              },
              {
                cellId: 'lm-active-b3-write',
                hex: '1 (265ms)',
                state: 'debug-trig',
                tooltip: 'Bucket 3 [>=D]: Write outlier 265 ms triggers Debug Log CAh',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Debug Trigger Bit Armed',
            condition: 'cahFormat != v27-vu',
            targetStepId: 'lm-debug-cah-trigger',
          },
          {
            label: 'Active Bucket Timer Expired',
            condition: 'timerRollover == true',
            targetStepId: 'lm-static-rollover',
          },
        ],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.9 LMDATA-12..18 (pp. 60-63) & 22.2.2.5-22.2.2.6 (pp. 291-293)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Active Buckets 0–3 & Stamps',
                offset: 'Log C3h Bytes 217:32',
                description: '12 counters (64B), 12 x 8B stamps (96B), 12 x 2B measured latencies (24B), 12 stamp unit bits (2B).',
              },
            ],
            notes: 'Active Latency Minimum Window suppresses stamp churn under high-QD bursts while counting every outlier.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.9 (pp. 60-63) & Sec 22.2.2.5-22.2.2.6 (pp. 291-293)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.9 & 22.2.2.5-22.2.2.6 (pp. 60-63, 291-293)',
      },
      {
        id: 'lm-debug-cah-trigger',
        title: 'Debug Trigger Latches Root-Cause Telemetry into Log CAh',
        explanation:
          'When an outlier increments a bucket/command counter enabled in Debug Log Trigger Enable (Log C3h bytes 437:436), the controller freezes Debug Log Measured Latency, Debug Log Latency Stamp, Debug Counter Trigger Source, and sets Debug Log Pointer = CAh (LMDATA-31). In OCP v2.8 (LMDFHRE=1b or LMDPHRE=1b), Log CAh uses Telemetry Data Areas 1-4 format (LID=CAh, THS=01h Controller scope, TELDF-6/7=FFh, TELDF-73=CAh, exempt from TEL-5 32 KiB limit per LMDLOG-3).',
        focusEntityId: 'ocp-latency-static-buckets',
        activeEntityIds: ['ocp-latency-active-buckets', 'ocp-latency-static-buckets'],
        activeLinkIds: ['bus-active-to-static'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-latency-static-buckets',
            kind: 'CellMatrix',
            summary: 'Debug Log Pointer = CAh captured on Bucket 3 Write trigger',
            cellUpdates: [
              {
                cellId: 'lm-static-b3-write',
                hex: 'CAh (265ms)',
                state: 'cah-captured',
                tooltip: 'LMDLOG-1..6: Debug Trigger captured into Telemetry-formatted Log CAh',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.16 Latency Monitor Debug Telemetry Log CAh (LMDLOG-1..10, pp. 92-94)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'LMDLOG-4 Header Overrides',
                offset: 'Log CAh Bytes 511:0',
                value: 'LID=CAh, THS=01h, TELDF-6/7=FFh, TELDF-73=CAh',
                description: 'Cleared only by Feature C5h (LMDLOG-2); unaffected by Feature C8h Telemetry Profiles (LMDLOG-5).',
              },
            ],
            notes: 'v2.8 expands Log CAh to Telemetry Data Areas 1-4 when LMDFHRE or LMDPHRE is enabled.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.16 (pp. 92-94) & Sec 4.8.9 LMDATA-28..32 (pp. 66-68)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.9 & 4.8.16 (pp. 66-68, 92-94)',
      },
      {
        id: 'lm-static-rollover',
        title: 'Timer Expiry Atomically Moves Active -> Static Buckets',
        explanation:
          'Upon Active Bucket Timer matching Active Bucket Timer Threshold (5-minute increments), the controller atomically snapshots all Active Bucket Counters (0-3), Active Latency Stamps, Active Measured Latencies, and Stamp Units into the Static Buckets (Log C3h bytes 425:240, LMDATA-20..26), resets Active Counters and Timer to 0, and resets Active Latency Stamps to FFFF_FFFF_FFFF_FFFFh to begin the next monitoring window.',
        focusEntityId: 'ocp-latency-static-buckets',
        activeEntityIds: ['ocp-latency-active-buckets', 'ocp-latency-static-buckets'],
        activeLinkIds: ['bus-active-to-static'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-latency-active-buckets',
            kind: 'CellMatrix',
            summary: 'Active buckets cleared after rollover to Static buckets',
            cellUpdates: [
              { cellId: 'lm-active-b1-dealloc', hex: '0', state: 'idle' },
              { cellId: 'lm-active-b2-read', hex: '0', state: 'idle' },
              { cellId: 'lm-active-b3-write', hex: '0', state: 'idle' },
            ],
          },
          {
            targetEntityId: 'ocp-latency-static-buckets',
            kind: 'CellMatrix',
            summary: 'Static buckets latched with expired window counters',
            cellUpdates: [
              { cellId: 'lm-static-b1-dealloc', hex: '4', state: 'latched' },
              { cellId: 'lm-static-b2-read', hex: '2 (180ms)', state: 'latched' },
              { cellId: 'lm-static-b3-write', hex: '1 (CAh)', state: 'cah-captured' },
            ],
          },
        ],
        branches: [
          {
            label: 'OOB BMC Poll Path',
            condition: 'cahFormat == v27-vu',
            targetStepId: 'lm-read-c3-oob',
          },
        ],
        whenParams: { timerRollover: true },
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '22.2.2.3 Active Bucket Timer Behavior (p. 290) & 22.2.2.7 Static Bucket Description (p. 293)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'LMDATA-20..26 (Static Buckets 0–3)',
                offset: 'Log C3h Bytes 425:240',
                description: 'Frozen snapshot of prior monitoring window for non-blocking host/BMC polling.',
              },
            ],
            notes: 'Provides deterministic multi-day histogram rollovers without resetting counters via Set Features.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.9 (pp. 63-66) & Sec 22.2.2.3/22.2.2.7 (pp. 290, 293)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.9 & 22.2.2.3/22.2.2.7 (pp. 63-66, 290, 293)',
      },
      {
        id: 'lm-read-c3-cah-inband',
        title: 'Host Polls Log C3h & Pulls Debug Telemetry Log CAh In-Band',
        explanation:
          'Host issues in-band Get Log Page LID C3h (4096B, v0006h, GUID 85D45E58D4E643709C6C84D08CC07A92h) as a non-blocking read (LMLOG-4) guaranteed <=10 minutes fresh (LMLOG-5). Seeing Debug Log Pointer = CAh populated, host pulls Log CAh via Get Log Page (02h) and decodes Data Areas 1-4 in nvme-cli, then optionally re-arms by issuing Feature C5h with Discard Debug Log = 02h (LMDS-9: discards CAh without clearing Active/Static buckets).',
        focusEntityId: 'ocp-log-pages-suite',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'ocp-latency-monitor',
          'ocp-latency-active-buckets',
          'ocp-latency-static-buckets',
          'ocp-log-pages-suite',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-latmon',
          'bus-latmon-to-active',
          'bus-active-to-static',
          'bus-latmon-static-to-logs',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-log-pages-suite',
            kind: 'MappingTable',
            summary: 'In-band Log C3h (v0006h) & Telemetry-formatted Log CAh read',
            mappingUpdates: [
              {
                entryId: 'log-c3-ca',
                targetValue: 'Log C3h Read OK | Log CAh Decoded (v2.8 TELDF)',
                status: 'hit',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['in-band-admin-io'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.8 LMLOG-4/5 (p. 54), 4.8.9 LMDATA-35..36 (p. 69) & 4.15.11.1 LMDS-9 (pp. 191-192)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Discard Debug Log = 02h (LMDS-9)',
                offset: 'Feature C5h Byte 11',
                value: '02h',
                description: 'Clears Log CAh so another trigger can be armed while preserving Active & Static Buckets.',
              },
            ],
            notes: 'Setting Discard Debug Log = 01h clears CAh AND reloads/resets Active and Static buckets.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.8-4.8.9 (pp. 54, 69) & Sec 4.15.11.1 (pp. 191-192)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.8-4.8.9 & 4.15.11.1 (pp. 54, 69, 191-192)',
      },
      {
        id: 'lm-read-c3-oob',
        title: 'BMC Polls Log C3h/CAh OOB via NVMe-MI During Host Stall',
        explanation:
          'When in-band I/O queues are stalled, the BMC tunnels Get Log Page (C3h and CAh) over MCTP SMBus/I2C or PCIe VDM (NMIMT=2h) through nvme-mi-endpoint to capture Active/Static outlier histograms and CAh debug telemetry out-of-band, then clears Log CAh via tunneled Set Features C5h (LMDS-9=02h) if desired.',
        focusEntityId: 'host-bmc',
        activeEntityIds: [
          'host-bmc',
          'nvme-mi-mctp-transport',
          'nvme-mi-endpoint',
          'nvme-controller',
          'ocp-latency-monitor',
          'ocp-latency-active-buckets',
          'ocp-latency-static-buckets',
          'ocp-log-pages-suite',
        ],
        activeLinkIds: [
          'bus-bmc-to-nvme-mi',
          'bus-mctp-to-mi',
          'bus-mi-to-ctrl',
          'bus-ctrl-to-latmon',
          'bus-latmon-to-active',
          'bus-active-to-static',
          'bus-latmon-static-to-logs',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-bmc',
            kind: 'MappingTable',
            summary: 'BMC extracts Log C3h/CAh tail latency evidence OOB over MCTP',
            mappingUpdates: [
              {
                entryId: 'bmc-mi-target-1',
                targetValue: 'Tunneled GetLog C3h / CAh',
                targetHex: 'NMIMT=2h',
                meta: 'B3 Write=265ms CAh captured (OOB)',
                status: 'hit',
              },
            ],
          },
          {
            targetEntityId: 'ocp-log-pages-suite',
            kind: 'MappingTable',
            summary: 'Log C3h/CAh retrieved via OOB NVMe-MI tunnel',
            mappingUpdates: [
              {
                entryId: 'log-c3-ca',
                targetValue: 'OOB Log C3h + Log CAh Retrieved',
                status: 'hit',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['oob-mi-c3-poll'],
        specOverlays: [
          {
            specName: 'NVM Express Management Interface Specification, Revision 2.2',
            sectionRef: 'Section 6 Figure 137 (OOB Get Log Page) & OCP DSSD v2.8 Sec 11.3',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'OOB Tunneled Get Log Page (C3h / CAh)',
                value: 'NMIMT=2h, OPC=02h',
                description: 'Retrieves controller-scoped C3h and subsystem-scoped CAh independently of host NVMe queues.',
              },
            ],
            notes: 'Critical when debugging host-perceived I/O hangs where in-band Admin commands may time out.',
            sourceCitation: 'NVMe-MI Rev 2.2, Sec 6 Fig. 137 (pp. 140-145); OCP DSSD v2.8 FINAL, Sec 11.3 (pp. 245-248)',
          },
        ],
        sourceCitation: 'NVMe-MI Rev 2.2, Sec 6 (pp. 140-145); OCP DSSD v2.8 FINAL, Sec 4.8.9 & 11.3 (pp. 55-69, 245-248)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sec 4.8.8-4.8.9, 4.8.16, 4.15.11 & 22 (pp. 54-69, 92-94, 190-193, 287-296); OCP DSSD v2.7, Sec 4.8.8-4.8.9 & 22 (pp. 50-65, 243-253); Recent Advancements in OCP Telemetry for SSDs',
  },

  {
    id: 'flow-ocp-error-recovery-panic',
    title: 'OCP DSSD Error Recovery Workflow, Panic Log C1h & Event Injection',
    domain: 'ocp-dssd-telemetry-health',
    summary:
      'Feature C0h fault injection or FW panic trigger, Log C1h Reset Action inspection, and Admin/I/O Recovery Test sequence.',
    triggerPaths: ['aen-inband-recovery', 'csts-cfs-recovery', 'feature-c0h-injection'],
    parameters: [
      {
        id: 'injectedEvent',
        label: 'Fault Source / Feature C0h Injection',
        type: 'enum',
        defaultValue: '0001h-hang',
        options: [
          {
            value: 'none',
            label: 'Real FW Watchdog / Assert (<2s)',
            description: 'Firmware hang/assert triggers watchdog (<2s per CRASH-5) and populates Log C1h + Log 08h.',
          },
          {
            value: '0001h-hang',
            label: 'Inject 0001h CPU Hang (Recov 1, Notif 2)',
            description: 'Feature C0h EVTDEF-2: simulates controller hang -> CSTS.CFS + AEN C1h, Recovery Type 1.',
          },
          {
            value: '0003h-plp',
            label: 'Inject 0003h PLP Defect (Recov 3, Notif 3)',
            description: 'Feature C0h EVTDEF-4: simulates PLP failure -> SMART 02h AEN, continuous Recovery Type 3.',
          },
          {
            value: '0007h-nand',
            label: 'Inject 0007h NAND Corrupt (Recov 2, Notif 0)',
            description: 'Feature C0h EVTDEF-8: single-shot UECC on target LBA range after NRTDE reads, Recovery Type 2.',
          },
        ],
      },
      {
        id: 'runShortSelfTest',
        label: 'Run Short Self-Test in EREC-FUNC-2',
        type: 'boolean',
        defaultValue: true,
      },
      {
        id: 'recoveryAction1',
        label: 'Log C1h Device Recovery Action 1',
        type: 'enum',
        defaultValue: '01h-none',
        options: [
          {
            value: '01h-none',
            label: '01h No Action Required',
            description: 'Controller recovered cleanly after Error Reset Action.',
          },
          {
            value: '02h-format',
            label: '02h Format NVM Required',
            description: 'Host must execute Format NVM followed by Device Recovery Action 2 reset loop.',
          },
          {
            value: '40h-dataloss',
            label: '40h User Data Loss (Log 0Eh)',
            description: 'Device sets Log C1h B3 bit 6, populates LBA Status Log 0Eh, and raises SMART Critical Warning bit 2.',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'erec-boot-cache',
        title: 'Boot-Time Log C1h Parameter Cache & AER Pre-Arming',
        explanation:
          'During boot-time controller initialization (Step 1 of both AEN and CFS Error Recovery workflows), the host reads Error Recovery Log Page C1h (v0004h in v2.8 vs v0003h in v2.7, GUID 5A1983BA3DFD4DABAE3430FE2131D944h), caches Error Reset Wait Time (bytes 1:0 in ms), Error Reset Action bitmask (byte 2), and Device Capabilities (bytes 15:12: Error Reporting AEN & CFS Supported), and posts >=4 outstanding AER commands (NVMe-AD-24).',
        focusEntityId: 'ocp-error-recovery-c1',
        activeEntityIds: ['host-nvme-driver', 'nvme-bar0-registers', 'nvme-controller', 'ocp-error-recovery-c1', 'nvme-aer-cdq'],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-ctrl-to-erec-c1', 'bus-ctrl-to-aer-cdq'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-error-recovery-c1',
            kind: 'BitfieldStrip',
            summary: 'Boot read caches Device Caps (AEN + CFS) & Reset Action mask',
            bitfieldUpdates: [
              { fieldId: 'erec-caps', valueHex: '0x3', valueBin: '11' },
              { fieldId: 'erec-reset-action', valueHex: '0x07', valueBin: '000111' },
            ],
          },
        ],
        branches: [
          {
            label: 'Inject Fault via Feature C0h',
            condition: 'injectedEvent != none',
            targetStepId: 'erec-inject-c0h',
          },
        ],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.7.1 Pre-Failure Parameter Exchange (pp. 43, 47) & 4.8.7.2 EREC-1..5 (pp. 50-52)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'EREC-1 / EREC-2 / EREC-5',
                offset: 'Log C1h Bytes 1:0, 2, 15:12',
                description: 'Wait Time (ms), Reset Action bits (b0 CLR..b5 Hot Reset), Capabilities (b0 AEN, b1 CFS).',
              },
            ],
            notes: 'Error Recovery Log C1h version bumped from 0003h (v2.7 p. 46) to 0004h (v2.8 p. 54).',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.7 (pp. 43-54); OCP DSSD v2.7, Sec 4.8.7 (p. 46)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.7 (pp. 43-54); OCP DSSD v2.7, Sec 4.8.7 (p. 46)',
      },
      {
        id: 'erec-inject-c0h',
        title: 'Inject Fault via Set Features C0h (4096B ERRIE-1..4)',
        explanation:
          'For validation, host submits Set Features FID C0h (non-saveable per SERRI-10; NUME=1 per SERRI-14) with a 4096B PRP buffer encoding Event Flags=11b, Event Injection Type (0001h CPU Hang, 0003h PLP Defect, or 0007h NAND Corruption), type-specific parameters (LBA range / NSID), and NRTDE (bytes 5:4) Read count. Once NRTDE Read commands complete (or immediately if 0), the event transitions from Pending (01b) to Active (10b) without corrupting real FTL metadata (ERRI-6).',
        focusEntityId: 'ocp-event-injection',
        activeEntityIds: ['host-nvme-driver', 'nvme-bar0-registers', 'nvme-controller', 'nvme-admin-sq', 'ocp-event-injection'],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-ctrl-to-asq', 'bus-evtinj-to-ctrl'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-event-injection',
            kind: 'BitfieldStrip',
            summary: 'Feature C0h transitions Pending (01b) -> Active (10b) for injected event',
            bitfieldUpdates: [
              { fieldId: 'evtinj-state', valueHex: '0x2', valueBin: '10' },
              { fieldId: 'evtinj-nume', valueHex: '0x01' },
              { fieldId: 'evtinj-type', valueHex: '0x0001' },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['feature-c0h-injection'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.15.3 Event Injection Feature C0h (SERRI-10/14, ERRIE-1..4, EVTREC-1..4, pp. 166-184)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'ERRIE-1..4',
                offset: '4096B PRP Bytes 31:0',
                description: 'Flags (0: b1:0=11b, b3:2 State), Type (3:2), NRTDE (5:4), Event Parameters (31:6).',
              },
            ],
            notes: 'Log C4h DCLP-14 (bytes 273:146, bits 0..38) advertises which Event Injection Types are supported.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.15.3 (pp. 166-184) & Sec 4.8.10 DCLP-14 (pp. 74-76)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.10 & 4.15.3 (pp. 74-76, 166-184)',
      },
      {
        id: 'erec-panic-save',
        title: 'Watchdog (<2s) / Assert Latches Error ID & Log 08h Debug Data',
        explanation:
          'If transparent internal recovery fails (EREC-FUNC-1), a firmware hang/panic expires the watchdog timer in <2 seconds (CRASH-5). Before signaling the host, the device latches a non-zero Error ID into Log C1h bytes 11:4 (00000000_00000001h reserved for PLP flush data loss per EREC-4), sets Device Recovery Action 1 & 2, and saves core-dump debug data into Telemetry Controller-Initiated Log 08h (TCDA=1). OOB NVMe-MI servicing should continue if possible (Step 4).',
        focusEntityId: 'ocp-error-recovery-c1',
        activeEntityIds: [
          'nvme-controller',
          'ocp-error-recovery-c1',
          'ocp-telemetry-engine',
          'ocp-telemetry-event-fifo',
        ],
        activeLinkIds: ['bus-ctrl-to-erec-c1', 'bus-ctrl-to-telemetry', 'bus-telemetry-to-fifo'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-error-recovery-c1',
            kind: 'BitfieldStrip',
            summary: 'Error ID, Error Reset Action & Device Recovery Actions latched in Log C1h',
            bitfieldUpdates: [
              { fieldId: 'erec-reset-action', valueHex: '0x07', valueBin: '000111' },
              { fieldId: 'erec-action-1', valueHex: '0x01', valueBin: '0000001' },
              { fieldId: 'erec-action-2', valueHex: '0x00', valueBin: '000000' },
            ],
          },
          {
            targetEntityId: 'ocp-telemetry-engine',
            kind: 'CellMatrix',
            summary: 'Log 08h core dump captured with non-zero TELRI-1 Error ID',
            cellUpdates: [
              { cellId: 'tel-hdr', hex: 'ERR_ID!=0', state: 'header' },
              { cellId: 'tel-da2', hex: 'Assert Dump', state: 'da2' },
            ],
          },
        ],
        branches: [
          {
            label: 'AEN Delivered (ACQ Usable)',
            condition: 'injectedEvent != 0001h-hang',
            targetStepId: 'erec-notify-aen',
          },
          {
            label: 'ACQ Dead -> Assert CSTS.CFS',
            condition: 'injectedEvent == 0001h-hang',
            targetStepId: 'erec-notify-cfs',
          },
        ],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '7.4 CRASH-5 (p. 223) & 4.8.7.1 Steps 2-3 (pp. 44, 47)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CRASH-5 Watchdog Interval',
                value: '< 2 seconds',
                description: 'Firmware hang must be caught by watchdog in <2s so host error recovery starts promptly.',
              },
              {
                name: 'EREC-4 Error ID',
                offset: 'Log C1h Bytes 11:4',
                value: '00000000_00000001h = PLP flush loss',
                description: 'Persists until cleared by EREC-FUNC-5 post-recovery RAE=0b read.',
              },
            ],
            notes: 'Per SDAEC-14, the device reports a single fault via either DSSD-AEN-1 OR CSTS.CFS, unless AEN delivery fails.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.7 (pp. 44, 47, 52) & Sec 7.4 CRASH-5 (p. 223)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.7 & 7.4 (pp. 44, 47, 52, 223)',
      },
      {
        id: 'erec-notify-aen',
        title: 'Device Raises DSSD-AEN-1 (LID C1h) & Host Waits Reset Wait Time',
        explanation:
          'When Admin CQ is still operational, the controller completes an outstanding AER with DSSD-AEN-1 (CQE DW0: AET=111b Vendor-Specific, AEI=01h, LID=C1h). The host services the AEN, logs the error event, and waits Error Reset Wait Time (cached from Log C1h bytes 1:0) before initiating resets. If AEN delivery fails because ACQ is unusable, the device falls back to asserting CSTS.CFS=1b.',
        focusEntityId: 'ocp-dssd-platform',
        activeEntityIds: ['nvme-controller', 'ocp-error-recovery-c1', 'ocp-dssd-platform', 'nvme-aer-cdq', 'nvme-admin-cq'],
        activeLinkIds: ['bus-ctrl-to-erec-c1', 'bus-ctrl-to-aer-cdq', 'bus-ctrl-to-acq'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-dssd-platform',
            kind: 'MappingTable',
            summary: 'DSSD-AEN-1 (AET=111b AEI=01h LID=C1h) active',
            mappingUpdates: [
              {
                entryId: 'ocp-aen-err',
                targetValue: 'DSSD-AEN-1 Fired -> Wait Reset Wait Time -> Reset Loop',
                status: 'hit',
              },
            ],
          },
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: 'DSSD Error AEN (C1h) posted to ACQ',
            slotUpdates: [
              {
                index: 2,
                label: 'DSSD Err (C1h)',
                hex: '0xC10107',
                state: 'error',
                meta: 'DSSD-AEN-1: AET=111b AEI=01h LID=C1h',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['aen-inband-recovery'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.4.4 DSSD-AEN-1 (pp. 15-16) & 4.8.7.1 AEN Workflow Steps 4-6 (p. 44)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'DSSD-AEN-1 CQE DW0',
                bits: '23:16=C1h, 15:8=01h, 2:0=111b',
                description: 'Signals host to wait Error Reset Wait Time and execute Error Reset Action loop.',
              },
            ],
            notes: 'Error Reporting AEN is enabled by default via Feature C9h (SDAEC-14).',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.4.4 (pp. 15-16) & Sec 4.8.7.1 (p. 44)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.4.4 & 4.8.7.1 (pp. 15-16, 44)',
      },
      {
        id: 'erec-notify-cfs',
        title: 'CSTS.CFS=1b Timeout -> Cached Error Reset Action Loop',
        explanation:
          'When ASQ/ACQ is unresponsive (or on EVTNOT-3 hang injection), the controller sets CSTS.CFS=1b. On the first command timeout, the driver checks CSTS.CFS, waits Error Reset Wait Time, performs an NVMe Controller Reset (CC.EN 1b->0b), and if controller initialization (TTR-1/TTR-2) fails, loops through cached Error Reset Action bits in preferred order (b0 Controller Reset -> b1 NSSR -> b2 PCIe FLR -> b5 PCIe Hot Reset -> b3 PERST# -> b4 Main Power Cycle per EREC-2). If all bits fail, host executes NVMe Base Device Recovery (EREC-FUNC-4).',
        focusEntityId: 'nvme-controller',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-pcie-config-space',
          'ocp-error-recovery-c1',
        ],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-nvme-cfg-to-ctrl', 'bus-ctrl-to-erec-c1'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-controller',
            kind: 'BitfieldStrip',
            summary: 'CC.EN toggled 1b->0b->1b during Controller Reset & Re-Init',
            bitfieldUpdates: [
              { fieldId: 'cc-en', valueHex: '0x0', valueBin: '0', description: 'Controller Reset asserted after CSTS.CFS=1b timeout' },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['csts-cfs-recovery', 'feature-c0h-injection'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.7.1 CFS Workflow Steps 4-10 (pp. 47-48) & EREC-2 / EREC-FUNC-4 (pp. 42, 50)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'EREC-2 Reset Preference Order',
                offset: 'Log C1h Byte 2',
                value: 'b0 Ctrl Reset -> b1 NSSR -> b2 FLR -> b5 Hot Reset -> b3 PERST# -> b4 Power Cycle',
                description: 'Host executes lowest-disruption reset bits set to 1b until CSTS.RDY=1b succeeds.',
              },
            ],
            notes: 'Once recovered by reset, before setting CSTS.RDY=1b the device sets Action 1 = 01h and clears Action 2 = 0h if no further action is needed.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.7 (pp. 42, 47-48, 50)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Section 4.8.7 (pp. 42, 47-48, 50)',
      },
      {
        id: 'erec-func2-admin-test',
        title: 'Run Admin Command Recovery Test (EREC-FUNC-2)',
        explanation:
          'After CSTS.RDY transitions to 1b, the host executes EREC-FUNC-2 (formalized in v2.8) by submitting: (1) Identify Controller (CNS=01h), (2) Get Log Page 03h (Firmware Slot Info), (3) Firmware Commit (CA=011b on active slot to reactivate without reset), (4) short Device Self-test (STC=1h, if appropriate without delaying user boot), and (5) Get Log Page C1h. If Log C1h itself fails, host loops back to the next Error Reset Action.',
        focusEntityId: 'nvme-admin-sq',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
          'ocp-firmware-boot-slot',
          'ocp-error-recovery-c1',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-fw-slot',
          'bus-ctrl-to-erec-c1',
          'bus-ctrl-to-acq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-controller',
            kind: 'BitfieldStrip',
            summary: 'CC.EN=1b & CSTS.RDY=1b restored; Admin Recovery Test running',
            bitfieldUpdates: [{ fieldId: 'cc-en', valueHex: '0x1', valueBin: '1' }],
          },
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'EREC-FUNC-2 sequence (Identify, Log 03h, FW CA=011b, DST, Log C1h) queued',
            pointerUpdates: [{ pointerId: 'asq-tail', index: 7 }],
            slotUpdates: [
              {
                index: 5,
                label: 'FW CA=011b',
                hex: '0x10',
                state: 'completed',
                meta: 'EREC-FUNC-2 active slot reactivate',
              },
              {
                index: 6,
                label: 'GetLog (C1h)',
                hex: '0x02',
                state: 'active',
                meta: 'EREC-FUNC-2 verify Admin path',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.7.1 EREC-FUNC-2 Admin Command Recovery Test (p. 42)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'EREC-FUNC-2 Command Sequence',
                value: 'Identify(CNS=1) -> Log 03h -> FW Commit(CA=011b) -> DST(STC=1h) -> Log C1h',
                description: 'Verifies controller Admin command and firmware reactivation health post-reset.',
              },
            ],
            notes: 'EREC-FUNC-2..5 were newly codified as explicit numbered requirements in OCP DSSD v2.8 (p. 276).',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.7.1 EREC-FUNC-2 (p. 42) & Sec 19 (p. 276)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.7.1 & 19 (pp. 42, 276)',
      },
      {
        id: 'erec-func3-io-test',
        title: 'Run I/O Recovery Test (EREC-FUNC-3), Pull Log 08h & Action 1/2',
        explanation:
          'Host submits I/O commands to verify data-plane health (EREC-FUNC-3): if the device remains in error mode, it aborts all I/O with SCT=00h, SC=06h (Internal Error). Host reads Log C1h (with RAE=1b) and pulls Log 08h (Controller-Initiated Telemetry) for root cause. If Device Recovery Action 1 (byte 3) requests Format NVM (02h), VU Recovery Cmd (04h), Sanitize (20h), or flags User Data Loss (40h -> LBA Status Log 0Eh + SMART Critical Warning bit 2 per EREC-FUNC-6), host executes Action 1 + Action 2 (byte 29) reset loop.',
        focusEntityId: 'ocp-error-recovery-c1',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
          'nvme-io-cq',
          'ocp-error-recovery-c1',
          'ocp-telemetry-engine',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-iocq',
          'bus-ctrl-to-erec-c1',
          'bus-ctrl-to-telemetry',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-error-recovery-c1',
            kind: 'BitfieldStrip',
            summary: 'Log C1h RAE=1b & Log 08h inspected; Device Recovery Action 1 checked',
            bitfieldUpdates: [
              { fieldId: 'erec-action-1', valueHex: '0x01', valueBin: '0000001' },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'EREC-FUNC-3 probes I/O CQ for SC=06h/SCT=00h error mode vs healthy CQE',
            slotUpdates: [
              {
                index: 2,
                label: 'EREC-FUNC-3',
                hex: 'SC=00h',
                state: 'completed',
                meta: 'No Internal Error (SC=06h) -> I/O path healthy',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Action 1 = Format / Data Loss',
            condition: 'recoveryAction1 != 01h-none',
            targetStepId: 'erec-notify-cfs',
          },
        ],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.7.1 EREC-FUNC-3 / EREC-FUNC-6 (pp. 42-43) & Steps 12-19 (pp. 45-49)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'EREC-FUNC-3 Error Mode Status',
                value: 'SCT=00h (Generic), SC=06h (Internal Error)',
                description: 'Distinguishes media-unavailable/error-mode state from healthy I/O execution.',
              },
              {
                name: 'EREC-FUNC-6 User Data Loss Actions',
                value: 'Log C1h B3 b6=1b + LBA Status Log 0Eh + SMART CW b2=1b + SMART AEN',
                description: 'Mandatory reporting contract whenever an unrecovered error loses user data.',
              },
            ],
            notes: 'Bits 3 (VU Physical Analysis) or 4 (Replace Device) in Action 1 terminate automated host recovery.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.7.1 (pp. 42-49)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Section 4.8.7.1 (pp. 42-49)',
      },
      {
        id: 'erec-clear-id',
        title: 'Clear Error ID via Log C1h (RAE=0b) & Exit Event Injection',
        explanation:
          'Once EREC-FUNC-2 and EREC-FUNC-3 both pass, host issues Get Log Page C1h with RAE=0b (EREC-FUNC-5). In strict order, the device shifts Previous Error IDs (N-3->N-4, N-2->N-3, N-1->N-2), copies Error ID to N-1 (bytes 39:32), sets Device Recovery Action 1 = 01h, and clears Error ID and Action 2 to 0h. For active Recovery Type 1/3 Feature C0h injections, host sends Set Features C0h with NUME=0 followed by NSSR or Power Cycle (EVTREC-3) to restore pre-injection state (ERRI-9).',
        focusEntityId: 'ocp-error-recovery-c1',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'ocp-error-recovery-c1',
          'ocp-event-injection',
        ],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-ctrl-to-erec-c1', 'bus-evtinj-to-ctrl'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-error-recovery-c1',
            kind: 'BitfieldStrip',
            summary: 'EREC-FUNC-5 shifts Error ID -> N-1 and clears Error ID / Action 2',
            bitfieldUpdates: [
              { fieldId: 'erec-action-1', valueHex: '0x01', valueBin: '0000001' },
              { fieldId: 'erec-action-2', valueHex: '0x00', valueBin: '000000' },
            ],
          },
          {
            targetEntityId: 'ocp-event-injection',
            kind: 'BitfieldStrip',
            summary: 'Feature C0h NUME=0 + NSSR exits injection & restores prior state (ERRI-9)',
            bitfieldUpdates: [
              { fieldId: 'evtinj-state', valueHex: '0x0', valueBin: '00' },
              { fieldId: 'evtinj-nume', valueHex: '0x00' },
              { fieldId: 'evtinj-type', valueHex: '0x0000' },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.7.1 EREC-FUNC-5 (p. 43) & 4.15.3 ERRI-9 / EVTREC-3 (pp. 168, 173)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'EREC-FUNC-5 (RAE=0b Clear Sequence)',
                offset: 'Log C1h Bytes 63:32',
                description: 'Preserves Error Reset Action & Wait Time while shifting Error ID into 4-deep N-1..N-4 history.',
              },
            ],
            notes: 'Error ID is NOT cleared if the device remains in error mode or Action 1/Action 2 is still pending.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.7.1 EREC-FUNC-5 (p. 43) & Sec 4.15.3 (pp. 168, 173)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.7.1 & 4.15.3 (pp. 43, 168, 173)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sec 4.4.4, 4.8.7, 4.15.3 & 7.4 (pp. 15-16, 41-54, 166-184, 223); OCP DSSD v2.7, Sec 4.8.7 & 4.15.3 (pp. 37-46, 141-149)',
  },

  {
    id: 'flow-ocp-plp-thermal-fw',
    title: 'OCP PLP 15-Min Health Check, Thermal Throttling & Hitless FW Update',
    domain: 'ocp-dssd-telemetry-health',
    summary:
      'Capacitor margin test (C2h/C6h) with WTM/ROM fallback, TMT1/TMT2 thermal throttle FSM, and dual-slot Firmware Commit.',
    triggerPaths: ['plp-health-check', 'thermal-excursion', 'hitless-fw-commit'],
    parameters: [
      {
        id: 'plpFailureMode',
        label: 'Feature C2h PLP Failure Mode',
        type: 'enum',
        defaultValue: 'rom',
        options: [
          {
            value: 'rom',
            label: '01b Read-Only Mode (ROM Default)',
            description: 'SROWTM-13=01b (factory default ROWTM-1): flush volatile data and transition to Read-Only Mode.',
          },
          {
            value: 'wtm',
            label: '10b Write-Through Mode (WTM)',
            description: 'SROWTM-13=10b: flush volatile cache and disable write caching on PLP failure; ROM at EOL.',
          },
          {
            value: 'normal',
            label: '11b Continue Normal until EOL',
            description: 'SROWTM-13=11b: emit SMART AEN and keep operating normally on PLP failure; ROM at EOL.',
          },
        ],
      },
      {
        id: 'thermalTemp',
        label: 'Composite Temperature Excursion',
        type: 'enum',
        defaultValue: '77c-throttle',
        options: [
          {
            value: '77c-throttle',
            label: '77°C WCTEMP (Throttling FSM)',
            description: 'Triggers TTHROTTLE-5 multi-level throttling without entering Read-Only Mode; exits <75°C.',
          },
          {
            value: '85c-shutdown',
            label: '85°C CCTEMP (Thermal Shutdown)',
            description: 'Triggers THRMS-1 data-preserving shutdown halting NVM I/O until power cycle or PWRDIS.',
          },
        ],
      },
      {
        id: 'fwCommitAction',
        label: 'Firmware Commit Action (10h)',
        type: 'enum',
        defaultValue: 'ca-011b-hitless',
        options: [
          {
            value: 'ca-011b-hitless',
            label: 'CA=011b Hitless Activate (MTFA<=1s)',
            description: 'FWUP-7/11: seamless immediate activation preserving queues, Opal, Features, MCTP & PCIe.',
          },
          {
            value: 'ca-010b-reset',
            label: 'CA=010b Activate Upon Reset',
            description: 'Stages Slot 2 as NAFS to activate on next Controller/Subsystem Reset.',
          },
          {
            value: 'rollback-fail',
            label: 'SVN Anti-Rollback Reject (SC=13h)',
            description: 'FWUP-8: rejects firmware image with Security Firmware Revision < active SVN.',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'plp-poweron-self-test',
        title: 'Power-On & 15-Min PLP True-Margin Health Check (Feature C6h)',
        explanation:
          'At power-on before accepting writes (PLP-3) and periodically per Feature C6h PLP Health Check Interval (SPLPI-13 CDW11[31:16], factory default 000Fh = 15 minutes per PLP-7), the controller tests capacitor true holdup energy margin—not merely open/short faults (PLP-6)—with zero I/O latency impact (PLP-2), sufficient reserve to survive an abrupt power cut mid-test (PLP-4), and glitch-debouncing (PLP-5), updating SMART-19 Capacitor Health in Log C0h bytes 129:128.',
        focusEntityId: 'ocp-plp-capacitor-ctrl',
        activeEntityIds: [
          'ocp-reliability-power-thermal',
          'ocp-plp-capacitor-ctrl',
          'nvme-controller',
          'ocp-smart-extended-c0',
        ],
        activeLinkIds: ['bus-plp-to-ctrl', 'bus-ctrl-to-smart-c0'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-plp-capacitor-ctrl',
            kind: 'BitfieldStrip',
            summary: '15-min C6h timer triggers true-margin capacitor check (SMART-19)',
            bitfieldUpdates: [
              { fieldId: 'plp-health-interval', valueHex: '0x000F' },
              { fieldId: 'plp-cap-margin', valueHex: '0x0064', description: 'SMART-19 holdup margin 100% -> testing degradation' },
            ],
          },
        ],
        branches: [
          {
            label: 'PLP Margin Degraded (<1%)',
            condition: 'plpFailureMode != normal',
            targetStepId: 'plp-fail-flush-c2h',
          },
        ],
        whenTriggerPaths: ['plp-health-check'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '7.8 PLP-1..9 (pp. 225-226) & 4.15.13-4.15.14 Feature C6h (pp. 193-195)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SPLPI-13 (Feature C6h CDW11[31:16])',
                offset: 'CDW11[31:16]',
                value: '000Fh (15 min default, SV=1b)',
                description: 'Clearing to 0000h disables periodic check; GPLPI-2 reports 000Fh default.',
              },
              {
                name: 'SMART-19 Capacitor Health',
                offset: 'Log C0h Bytes 129:128',
                value: '>=100% factory, 1% min reliable',
                description: 'Measures true holdup energy margin.',
              },
            ],
            notes: 'Because PLP makes write caching non-volatile, disabling Volatile Write Cache via Feature 06h must fail (NVMe-IO-3).',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.5 NVMe-IO-3 (p. 16), Sec 4.8.6 (p. 34), Sec 4.15.13-14 (pp. 193-195) & Sec 7.8 (pp. 225-226)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.8.6, 4.15.13-4.15.14 & 7.8 (pp. 34, 193-195, 225-226)',
      },
      {
        id: 'plp-fail-flush-c2h',
        title: 'PLP Failure Flush to NAND, SMART AEN & Feature C2h Mode Entry',
        explanation:
          'Upon confirmed PLP health failure (PLP-9) or abrupt supply voltage drop (incrementing SMART-24 PLP Start Count), holdup energy drains acknowledged volatile DRAM write-buffer data and FTL journal/L2P metadata to NAND (PLP-1). The controller raises a SMART/Health Status AEN (Log 02h) and transitions per Feature C2h (SROWTM-13 CDW11[31:30]): 01b Read-Only Mode (ROM factory default ROWTM-1), 10b Write-Through Mode (WTM), or 11b Continue Normal until NAND spare EOL.',
        focusEntityId: 'ssd-dram-write-buffer',
        activeEntityIds: [
          'ssd-dram-write-buffer',
          'ocp-plp-capacitor-ctrl',
          'nvme-controller',
          'ocp-smart-extended-c0',
          'nvme-aer-cdq',
        ],
        activeLinkIds: ['bus-plp-to-dram', 'bus-plp-to-ctrl', 'bus-ctrl-to-smart-c0', 'bus-ctrl-to-aer-cdq'],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-dram-write-buffer',
            kind: 'CellMatrix',
            summary: 'PLP holdup flushes dirty DRAM write buffers & FTL journal to NAND',
            cellUpdates: [
              { cellId: 'dram-slot-0', state: 'flushing', tooltip: 'Emergency PLP flush to NAND' },
              { cellId: 'dram-slot-1', state: 'flushing', tooltip: 'Emergency PLP flush to NAND' },
              { cellId: 'dram-slot-12', state: 'flushing', tooltip: 'FTL journal delta flushed to NVM' },
            ],
          },
          {
            targetEntityId: 'ocp-plp-capacitor-ctrl',
            kind: 'BitfieldStrip',
            summary: 'Cap Health = 0% -> Feature C2h failure mode engaged + SMART AEN',
            bitfieldUpdates: [
              { fieldId: 'plp-cap-margin', valueHex: '0x0000' },
              { fieldId: 'plp-failure-mode', valueHex: '0x1', valueBin: '01' },
            ],
          },
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'SMART-19 Cap Health=0% & SMART-24 PLP Start Count updated',
            mappingUpdates: [
              {
                entryId: 'c0-plp-cap',
                targetValue: 'Cap Health=0% | PLP Start Count +1 | C2h Mode Active',
                status: 'invalidated',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['plp-health-check'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '7.8 PLP-9 Workflow (p. 226) & 4.15.5-4.15.6 Feature C2h (pp. 184-186)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SROWTM-13 (Feature C2h CDW11[31:30])',
                offset: 'CDW11[31:30]',
                value: '01b ROM (default), 10b WTM, 11b Normal',
                description: 'All three modes enter ROM at NAND spare exhaustion EOL.',
              },
            ],
            notes: 'If volatile flush fails during power loss, SMART-15 Incomplete Shutdowns increments and Log C1h sets Error ID 00000000_00000001h.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.6-4.8.7 (pp. 34, 52), Sec 4.15.5-4.15.6 (pp. 184-186) & Sec 7.8 (pp. 225-226)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.8.6-4.8.7, 4.15.5-4.15.6 & 7.8 (pp. 34, 52, 184-186, 225-226)',
      },
      {
        id: 'therm-sample-throttle',
        title: 'Composite Sensor (>=1 Hz) Hits 77°C WCTEMP -> Throttling FSM',
        explanation:
          'Composite temperature (+/-1°C accuracy across SoC, DRAM, NAND, PMIC per TRPT-2/5) is sampled at >=1 Hz with slew-rate immunity (TTHROTTLE-1/4/6). At WCTEMP = 015Eh (77°C, TTHROTTLE-5/9), the controller sets SMART 02h Critical Warning bit 1, triggers a SMART/Health Status AEN (TTHROTTLE-2), logs Warning Composite Temp Time once per minute (TTHROTTLE-11), updates Log C0h byte 97/96 (SMART-12 Level 1-3 & Count), and reduces I/O power without ever entering Read-Only Mode (TTHROTTLE-13). Throttling clears below 75°C hysteresis (TTHROTTLE-7).',
        focusEntityId: 'ocp-thermal-throttle-ctrl',
        activeEntityIds: [
          'ocp-thermal-throttle-ctrl',
          'nvme-controller',
          'ocp-smart-extended-c0',
          'nvme-aer-cdq',
        ],
        activeLinkIds: ['bus-thermal-to-ctrl', 'bus-ctrl-to-smart-c0', 'bus-ctrl-to-aer-cdq'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-thermal-throttle-ctrl',
            kind: 'BitfieldStrip',
            summary: '77°C (015Eh) WCTEMP reached -> Throttle Level 1, CW.Temp=1b',
            bitfieldUpdates: [
              { fieldId: 'therm-throttle-cnt', valueHex: '0x01' },
              { fieldId: 'therm-throttle-lvl', valueHex: '0x01', valueBin: '00000001' },
              { fieldId: 'therm-cw-bit1', valueHex: '0x1', valueBin: '1' },
              { fieldId: 'therm-comp-k', valueHex: '0x015E' },
            ],
          },
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'SMART-12 Thermal Throttling Status=01h, Count=01h in Log C0h',
            mappingUpdates: [
              {
                entryId: 'c0-therm-pcie',
                targetValue: 'Throttle Level 01h (77°C) | Count=1 | No ROM',
                status: 'remapped',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Escalate to 85°C CCTEMP Shutdown',
            condition: 'thermalTemp == 85c-shutdown',
            targetStepId: 'therm-critical-shutdown',
          },
        ],
        whenTriggerPaths: ['thermal-excursion'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '9.2 Thermal Throttling (TTHROTTLE-1..14, pp. 229-231) & 9.3 TRPT-1..6 (pp. 231-232)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'WCTEMP / Hysteresis / CCTEMP',
                value: '77°C (015Eh) / <75°C / 85°C (0166h)',
                description: 'Throttling maintains read/write capability (TTHROTTLE-13) and <1% POH above WCTEMP (REL-5).',
              },
            ],
            notes: 'Form-factor touch limits cap M.2 (FFM2-15) and E2 (FFE2-12) at 80°C.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.6 SMART-12 (p. 33) & Sec 9.2-9.3 (pp. 229-232)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.6 & 9.2-9.3 (pp. 33, 229-232)',
      },
      {
        id: 'therm-critical-shutdown',
        title: '85°C CCTEMP Data-Preserving Thermal Shutdown (THRMS-1..3)',
        explanation:
          'If Composite Temperature reaches CCTEMP = 0166h (85°C, TTHROTTLE-10 / THRMS-1), the device completes a Temperature Threshold AEN if an AER is armed (TTHROTTLE-8) and enters data-preserving Thermal Shutdown: it halts all NVM I/O commands while continuing to service safe Admin (in-band/OOB), NVMe-MI, and PCIe commands (THRMS-2). Recovery requires a main power cycle or PWRDIS power toggle (THRMS-3).',
        focusEntityId: 'ocp-thermal-throttle-ctrl',
        activeEntityIds: [
          'ocp-reliability-power-thermal',
          'ocp-thermal-throttle-ctrl',
          'nvme-controller',
          'nvme-mi-endpoint',
          'nvme-mi-mctp-transport',
          'host-bmc',
        ],
        activeLinkIds: ['bus-thermal-to-ctrl', 'bus-mi-to-ctrl', 'bus-mctp-to-mi', 'bus-bmc-to-nvme-mi'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-thermal-throttle-ctrl',
            kind: 'BitfieldStrip',
            summary: '85°C (0166h) CCTEMP -> ThermShdn=1b; NVM I/O halted until power cycle',
            bitfieldUpdates: [
              { fieldId: 'therm-throttle-lvl', valueHex: '0x03', valueBin: '00000011' },
              { fieldId: 'therm-shutdown', valueHex: '0x1', valueBin: '1' },
              { fieldId: 'therm-comp-k', valueHex: '0x0166' },
            ],
          },
          {
            targetEntityId: 'ocp-reliability-power-thermal',
            kind: 'MappingTable',
            summary: 'Thermal Shutdown active -> NVM I/O stopped, user data preserved',
            mappingUpdates: [
              {
                entryId: 'rel-ttr-shn',
                targetValue: '85°C Thermal Shutdown (Data Safe; Await PWRDIS/Cycle)',
                status: 'invalidated',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['thermal-excursion'],
        whenParams: { thermalTemp: '85c-shutdown' },
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '9.4 Thermal Shutdown (THRMS-1..3, p. 232)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'THRMS-1 / THRMS-2 / THRMS-3',
                value: '85°C (185°F) Latch',
                description: 'Preserves all user data; ceases NVM I/O; exits solely on main power cycle or PWRDIS cycling.',
              },
            ],
            notes: 'OOB NVMe-MI Health Status Poll remains useful during Thermal Shutdown for chassis fan/cooling remediation.',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 9.4 (p. 232) & Sec 9.2 TTHROTTLE-8 (p. 230)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 9.2 & 9.4 (pp. 230, 232)',
      },
      {
        id: 'fw-download-verify',
        title: 'Firmware Image Download (11h) & DICE / CNSA 2.0 Signature Check',
        explanation:
          'Host streams the firmware image (covering all NVMe & management controllers plus VPD/FRU per FWUP-12/13) via Firmware Image Download (opcode 11h) into inactive Slot 2 (>=2 R/W slots with multi-copy physical NVM redundancy per FWUP-6/9) with zero I/O performance impact (FWUP-4). On Firmware Commit (10h), immutable ROM RoT / DICE verifies dual CNSA 1.0 + CNSA 2.0 (ML-DSA-87) signatures (SBT-1..5) and checks Security Firmware Revision (FWUP-8).',
        focusEntityId: 'spdm-dice-rot',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'ocp-firmware-boot-slot',
          'spdm-dice-rot',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-fw-slot',
          'bus-fw-to-spdm',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-firmware-boot-slot',
            kind: 'RingBuffer',
            summary: 'Firmware Image 1.5.0 downloaded to Slot 2 & queued for Commit',
            slotUpdates: [
              {
                index: 1,
                label: 'Slot 2 (1.5.0)',
                hex: 'Staged | SVN=3',
                state: 'queued',
                meta: 'Multi-copy NVM redundancy (FWUP-9)',
              },
            ],
          },
          {
            targetEntityId: 'spdm-dice-rot',
            kind: 'CellMatrix',
            summary: 'Dual CNSA 1.0 + CNSA 2.0 (ML-DSA-87) signature & SVN verified',
            cellUpdates: [
              { cellId: 'spdm-bank1-cert', state: 'verified', hex: 'ML-DSA-87 OK' },
              { cellId: 'spdm-meas-08', state: 'verified', hex: 'SVN>=Active' },
            ],
          },
        ],
        branches: [
          {
            label: 'SVN < Active SVN (Anti-Rollback)',
            condition: 'fwCommitAction == rollback-fail',
            targetStepId: 'fw-anti-rollback',
          },
          {
            label: 'Hitless Commit (CA=011b)',
            condition: 'fwCommitAction == ca-011b-hitless',
            targetStepId: 'fw-hitless-activate',
          },
        ],
        whenTriggerPaths: ['hitless-fw-commit'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.11 FWUP-3..13 (pp. 158-159) & 12.2 Secure Boot SBT-1..5 (pp. 254-255)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'FWUP-6 / FWUP-9 / SBT-4',
                value: '>=2 R/W Slots | Multi-Copy NVM | CNSA 1.0 + 2.0 (ML-DSA-87)',
                description: 'Invalid signature aborts commit without impairing active firmware (FWUP-32).',
              },
            ],
            notes: 'No restriction on number of firmware downloads prior to media EOL (FWUP-2).',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.11 (pp. 158-162) & Sec 12.2 (pp. 254-255)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.11 & 12.2 (pp. 158-162, 254-255)',
      },
      {
        id: 'fw-anti-rollback',
        title: 'Anti-Rollback Enforces SVN -> Aborts Commit (SC=13h)',
        explanation:
          'When Firmware Commit (10h) targets an image whose Security Firmware Revision (SMART-22, Log C0h bytes 151:144 / 215:208) is lower than the currently running firmware SVN, FWUP-8 and SEC-3 require the controller to abort the command with Status Code 13h (Firmware Activation Prohibited) while leaving the active slot and running I/O unaffected and logging the failed attempt in Persistent Event Log 0Dh Event 02h.',
        focusEntityId: 'ocp-firmware-boot-slot',
        activeEntityIds: ['spdm-dice-rot', 'ocp-firmware-boot-slot', 'nvme-controller', 'nvme-admin-cq'],
        activeLinkIds: ['bus-fw-to-spdm', 'bus-ctrl-to-fw-slot', 'bus-ctrl-to-acq'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-firmware-boot-slot',
            kind: 'RingBuffer',
            summary: 'Anti-rollback rejects downgrade (SC=13h) & logs PEL 0Dh Event 02h',
            slotUpdates: [
              {
                index: 3,
                label: 'PEL 02h #2',
                hex: 'SC=13h (Reject)',
                state: 'error',
                meta: 'FWUP-8 Anti-Rollback: Candidate SVN < Active SVN',
              },
            ],
          },
          {
            targetEntityId: 'spdm-dice-rot',
            kind: 'CellMatrix',
            summary: 'Anti-rollback SVN check blocks downgrade',
            cellUpdates: [{ cellId: 'spdm-meas-08', state: 'revoked', hex: 'SVN Rollback!' }],
          },
        ],
        branches: [],
        whenTriggerPaths: ['hitless-fw-commit'],
        whenParams: { fwCommitAction: 'rollback-fail' },
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.11 FWUP-8 (p. 159) & 4.8.6 SMART-22 (p. 35)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Status Code 13h (FW Activation Prohibited)',
                offset: 'ACQ CQE DW3[24:17]',
                value: 'SC=13h',
                description: 'Returned when candidate image SVN < active SVN.',
              },
            ],
            notes: 'Lowest Permitted Firmware Revision is exposed in Log C0h bytes 215:208 (SMART-29).',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.8.6 (pp. 35-36) & Sec 4.11 FWUP-8 (p. 159)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.6 & 4.11 (pp. 35-36, 159)',
      },
      {
        id: 'fw-hitless-activate',
        title: 'Hitless Firmware Commit (CA=011b) Within MTFA <= 1s',
        explanation:
          'Upon Firmware Commit with CA=011b (activate immediately without reset, FWUP-3), the controller completes hitless activation onto Slot 2 within MTFA <= 0Ah (1.0 second per FWUP-7/FWUP-30). Per FWUP-11, it preserves all active I/O SQ/CQ queues, Opal locking state, Features, Timestamp, NVMe-MI/MCTP EID & MTU, LBA format, and PCIe link state, and immediately refreshes SPDM measurement blocks 01h/08h without requiring a reset (SFM-2).',
        focusEntityId: 'ocp-firmware-boot-slot',
        activeEntityIds: [
          'spdm-dice-rot',
          'ocp-firmware-boot-slot',
          'nvme-controller',
          'nvme-admin-cq',
        ],
        activeLinkIds: ['bus-fw-to-spdm', 'bus-ctrl-to-fw-slot', 'bus-ctrl-to-acq'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-firmware-boot-slot',
            kind: 'RingBuffer',
            summary: 'CAFS switches seamlessly to Slot 2 (1.5.0) within MTFA <= 1s',
            pointerUpdates: [
              { pointerId: 'fw-active-slot', index: 1 },
              { pointerId: 'fw-next-slot', index: 0 },
            ],
            slotUpdates: [
              { index: 0, label: 'Slot 1 (1.4.2)', hex: 'Standby | SVN=2', state: 'completed' },
              { index: 1, label: 'Slot 2 (1.5.0)', hex: 'CAFS=2h | SVN=3', state: 'active', meta: 'Hitless CA=011b (<1s)' },
            ],
          },
          {
            targetEntityId: 'spdm-dice-rot',
            kind: 'CellMatrix',
            summary: 'SFM-2 updates SPDM measurement [01h] without reset',
            cellUpdates: [
              { cellId: 'spdm-meas-01', state: 'verified', hex: 'FW 1.5.0' },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['hitless-fw-commit'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.11 FWUP-3, FWUP-7, FWUP-11 (pp. 158-159) & 12.3 SFM-2 (p. 259)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'MTFA <= 0Ah (1s) & FWUP-11 State Preservation',
                value: 'CA=011b',
                description: 'Preserves I/O queues, Opal, Features, MCTP EID/MTU, and PCIe link state.',
              },
            ],
            notes: 'No user data or log page contents may be lost during firmware activation (FWUP-10).',
            sourceCitation: 'OCP DSSD v2.8 FINAL, Sec 4.11 (pp. 158-159) & Sec 12.3 SFM-2 (p. 259)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.11 & 12.3 (pp. 158-159, 259)',
      },
      {
        id: 'fw-history-pel-0dh',
        title: 'Audit History in PEL 0Dh (Event 02h) & Log 03h (Log C2h Obsolete)',
        explanation:
          'Controller records the activation in Persistent Event Log 0Dh as a Firmware Commit Event (Event Type 02h: Old FW Rev, New FW Rev, Commit Action, Firmware Slot, SCT, SC) and updates Log 03h (AFI/FRS1..7) and Log C0h (SMART-49..51). Note that legacy OCP Firmware Activation History Log Page C2h is Obsolete in both OCP DSSD v2.7 (p. 26) and v2.8 (p. 29, Sec 18.2.2 p. 275), replaced by PEL 0Dh Event 02h + Log 03h.',
        focusEntityId: 'ocp-log-pages-suite',
        activeEntityIds: [
          'ocp-firmware-boot-slot',
          'nvme-controller',
          'ocp-smart-extended-c0',
          'ocp-log-pages-suite',
        ],
        activeLinkIds: ['bus-ctrl-to-fw-slot', 'bus-ctrl-to-smart-c0'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-firmware-boot-slot',
            kind: 'RingBuffer',
            summary: 'PEL 0Dh Event 02h records 1.4.2 -> 1.5.0 activation',
            slotUpdates: [
              {
                index: 2,
                label: 'PEL 02h #1',
                hex: '1.4.2->1.5.0',
                state: 'completed',
                meta: 'Log 0Dh Event 02h: CA=011b Slot 2 SC=00h',
              },
              {
                index: 5,
                label: 'Boot Part 1',
                hex: 'Log C2h Obs',
                state: 'reserved',
                meta: 'C2h Obsolete in v2.7/v2.8 -> Use PEL 0Dh + Log 03h',
              },
            ],
          },
          {
            targetEntityId: 'ocp-log-pages-suite',
            kind: 'MappingTable',
            summary: 'Log C2h marked Obsolete; PEL 0Dh Event 02h & Log 03h canonical',
            mappingUpdates: [
              {
                entryId: 'log-c2-obs',
                targetValue: 'Obsolete in v2.7/v2.8 -> Audited via PEL 0Dh Event 02h + Log 03h',
                status: 'invalidated',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.13.1.4 Log 03h (p. 251) & Section 5.2.13.1.14.2.2 PEL 0Dh Event 02h (p. 278)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'PEL 0Dh Firmware Commit Event (02h)',
                offset: 'Event Data Bytes 21:0',
                description: 'OFR (7:0), NFR (15:8), FCA (16), FSLT (17), STCTFCC (18), SRFCC (19), VAFCRC (21:20).',
              },
            ],
            notes: 'OCP DSSD v2.8 Sec 4.8.4 (p. 29) & Sec 18.2.2 (p. 275) mark Log C2h and UTIL-FWHST-1..15 Obsolete.',
            sourceCitation:
              'NVMe Base Rev 2.4, Sec 5.2.13.1.4 (p. 251) & 5.2.13.1.14.2.2 (p. 278); OCP DSSD v2.8 FINAL, Sec 4.8.4 (p. 29) & Sec 18.2.2 (p. 275)',
          },
        ],
        sourceCitation:
          'NVMe Base Rev 2.4, Sec 5.2.13.1.4 & 5.2.13.1.14.2.2 (pp. 251, 278); OCP DSSD v2.8 FINAL, Sec 4.8.4 & 18.2.2 (pp. 29, 275); OCP DSSD v2.7, Sec 4.8.4 (p. 26)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sec 4.8.4, 4.11, 4.15.5-6, 4.15.13-14, 7.8, 9.2-9.4 & 18.2.2 (pp. 29, 158-162, 184-186, 193-195, 225-226, 229-232, 275); NVMe Base 2.4, Sec 5.2.13.1.14.2.2 (p. 278)',
  },
];
