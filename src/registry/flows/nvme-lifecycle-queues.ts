import type { Flow } from '../../schema/atlas';

export const flows: Flow[] = [
  {
    id: 'flow-nvme-ctrl-init-queues',
    title: 'NVMe PCIe Controller Initialization & I/O Queue Creation',
    domain: 'nvme-controller-queues',
    summary:
      'End-to-end PCIe enumeration, CAP/VS/CRTO inspection, AQA/ASQ/ACQ allocation, CC.EN->CSTS.RDY handshake, Identify & Number of Queues negotiation, MSI-X vector mapping, and Create I/O CQ/SQ instantiation.',
    triggerPaths: ['cold-boot-init', 'd3hot-resume'],
    parameters: [
      {
        id: 'readyMode',
        label: 'Controller Ready Mode (CC.CRIME)',
        type: 'enum',
        defaultValue: 'crwm',
        options: [
          {
            value: 'crwm',
            label: 'Controller Ready With Media (CC.CRIME=0b)',
            description: 'Mandated by OCP NVMe-CFG-20 (CAP.CRMS.CRIMS=0b); all namespaces ready when CSTS.RDY=1b.',
          },
          {
            value: 'crim',
            label: 'Controller Ready Independent of Media (CC.CRIME=1b)',
            description: 'Allowed when CAP.CRMS=11b; controller sets CSTS.RDY=1b within CRTO.CRIMT while media finishes by CRTO.CRWMT.',
          },
        ],
      },
      {
        id: 'arbitration',
        label: 'Command Arbitration (CC.AMS)',
        type: 'enum',
        defaultValue: 'rr',
        options: [
          {
            value: 'rr',
            label: 'Round Robin (CC.AMS=000b)',
            description: 'Mandatory default arbitration across ASQ and all I/O SQs (OCP NVMe-CFG-1).',
          },
          {
            value: 'wrrupc',
            label: 'Weighted Round Robin + Urgent (CC.AMS=001b)',
            description: 'Strict Admin > Urgent > WRR High/Medium/Low service classes.',
          },
        ],
      },
      {
        id: 'msixEnabled',
        label: 'Enable MSI-X Per-CQ Vectors',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    steps: [
      {
        id: 'init-pcie-cfg-bar0',
        title: 'PCIe Type 0 Enumeration, BME/MSE & BAR0 Mapping',
        explanation:
          'Host enumerates the PCIe Type 0 Header (00h..3Fh), verifies NVMe Class Code (BCC=01h, SCC=08h, PI=02h I/O or 03h Administrative), programs 64-bit non-prefetchable MLBAR/MUBAR (BAR0/BAR1 at 10h..17h), sets CMD.MSE=1b and CMD.BME=1b, and sets CMD.ID=1b when using MSI-X. On D3hot->D0 exit (PMCS.PS=11b->00b), NSFRST=1b avoids an internal soft reset, while full NVMe controller initialization still executes.',
        focusEntityId: 'nvme-pcie-config-space',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-config-space',
          'nvme-pcie-config-space',
          'nvme-controller',
          'nvme-bar0-registers',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-tl-to-config',
          'bus-pcie-cfg-to-nvme-cfg',
          'bus-nvme-cfg-to-ctrl',
          'bus-bar0-to-ctrl',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-pcie-config-space',
            kind: 'BitfieldStrip',
            summary: 'Enable PCIe CMD.BME=1b, CMD.MSE=1b, and CMD.ID=1b for BAR0 MMIO & DMA',
            bitfieldUpdates: [
              { fieldId: 'cfg-cmd-bme', valueHex: '0x1', valueBin: '1', mutated: true },
              { fieldId: 'cfg-cmd-mse', valueHex: '0x1', valueBin: '1', mutated: true },
              { fieldId: 'cfg-cmd-id', valueHex: '0x1', valueBin: '1', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-config-space',
            kind: 'MappingTable',
            summary: 'Type 0 Header Command/Status and BAR0/BAR1 MLBAR/MUBAR programmed',
            mappingUpdates: [
              { entryId: 'cfg-id-cmd-sts', targetHex: 'BME=1 MSE=1', status: 'valid', mutated: true },
              { entryId: 'cfg-bar01', targetHex: '64b Mem UC', status: 'valid', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'D3hot -> D0 Resume',
            condition: 'triggerPath == d3hot-resume (PMCS.PS 11b->00b, NSFRST=1b)',
            targetStepId: 'init-cap-csts-poll',
          },
          {
            label: 'Cold Boot Init',
            condition: 'triggerPath == cold-boot-init',
            targetStepId: 'init-cap-csts-poll',
          },
        ],
        specOverlays: [
          {
            specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
            sectionRef: 'Section 3.1.1, 3.8.1.2, 3.8.1.5, 3.8.1.10-11 & 3.8.2.3',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CMD.BME / CMD.MSE / CMD.ID',
                offset: 'PCI Cfg 04h',
                bits: '2, 1, 10',
                access: 'RW',
                description: 'Enables PCIe DMA Bus Mastering, BAR0/BAR1 MMIO decoding, and disables INTx#.',
              },
              {
                name: 'MLBAR / MUBAR (BAR0 / BAR1)',
                offset: 'PCI Cfg 10h..17h',
                bits: '63:14 (BA)',
                access: 'RW',
                description: '64-bit non-prefetchable MMIO window mapping NVMe Controller Properties & Doorbells.',
              },
            ],
            notes: 'NVMe Base 2.4 §3.5.1 requires executing controller initialization steps upon D3 exit.',
            sourceCitation: 'nvme-pcie-transport, Section 3.1.1 & 3.8.1-3.8.2, pp. 9, 16-22; nvme-base-2.4, Section 3.5.1, p. 133',
          },
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: 'Section 5 PCI-18, PCI-19, PCI-20, PCI-21 & PCI-36',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'PCI-19 / PCI-20 / PCI-21 / PCI-36',
                offset: 'PMCS / BARs',
                description: 'No_Soft_Reset=1b; no I/O BARs; 64-bit Memory BARs; aligned 2B/4B/8B single-register BAR0 accesses supported.',
              },
            ],
            notes: 'No Device Specific Initialization (DSI=0b) is required.',
            sourceCitation: 'ocp-dssd-2.8, Section 5, pp. 212-214 (PCI-18..21, PCI-36)',
          },
        ],
        sourceCitation: 'nvme-pcie-transport, Section 3.1.1 & 3.8.1, pp. 9, 16-22; ocp-dssd-2.8, pp. 212-214',
      },
      {
        id: 'init-cap-csts-poll',
        title: 'Inspect BAR0 CAP/VS/CRTO & Wait for CSTS.RDY == 0b',
        explanation:
          'Driver maps BAR0/BAR1 as uncacheable in-order MMIO, reads CAP (00h), VS (08h), and CRTO (68h) to learn MQES, CQR, DSTRD (0h = 4B stride per OCP NVMe-CFG-9), MPSMIN/MAX, CSS, CRMS, and timeouts, and polls CSTS.RDY == 0b to confirm any prior reset has finished before touching AQA/ASQ/ACQ.',
        focusEntityId: 'nvme-bar0-registers',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-controller',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-bar0-registers',
            kind: 'BitfieldStrip',
            summary: 'Read CAP (00h): MQES=03FFh (1024), CQR=1b, DSTRD=0h (4B), MPSMIN=0h (4K), CRMS=01b',
            bitfieldUpdates: [
              { fieldId: 'cap-mqes', valueHex: '0x03FF', mutated: true },
              { fieldId: 'cap-cqr', valueHex: '0x1', valueBin: '1', mutated: true },
              { fieldId: 'cap-dstrd', valueHex: '0x0', valueBin: '0000', mutated: true },
              { fieldId: 'cap-crms', valueHex: '0x1', valueBin: '01', mutated: true },
              { fieldId: 'cap-to', valueHex: '0x14', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-controller',
            kind: 'BitfieldStrip',
            summary: 'Confirm CC.EN=0b before configuring Admin Queue properties',
            bitfieldUpdates: [
              { fieldId: 'cc-en', valueHex: '0x0', valueBin: '0', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.1.4 & Section 3.5.1 Step 1',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CAP (Controller Capabilities)',
                offset: 'BAR0+00h',
                size: '8 B',
                access: 'RO',
                description: 'MQES[15:0], CQR[16], AMS[18:17], TO[31:24], DSTRD[35:32], CSS[44:37], MPSMIN[51:48], CRMS[60:59].',
              },
              {
                name: 'CSTS.RDY',
                offset: 'BAR0+1Ch',
                bits: '0',
                access: 'RO',
                value: '0b',
                description: 'Host waits for CSTS.RDY == 0b before setting AQA/ASQ/ACQ or CC.EN=1b.',
              },
            ],
            notes: 'Reading CAP/CSTS must use native width or aligned 32-bit accesses without locked transactions.',
            sourceCitation: 'nvme-base-2.4, Section 3.1.4 & 3.5.1, pp. 78-82, 131',
          },
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: 'Section 4.3 NVMe-CFG-5, 9, 13, 16, 17, 20',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'NVMe-CFG-9 / CFG-16 / CFG-20',
                offset: 'BAR0+00h',
                description: 'CAP.DSTRD=0000b, CAP.MPSMIN=0h (4 KiB), CAP.MPSMAX>=1h, CAP.MQES>=03FFh, CAP.CRMS.CRIMS=0b.',
              },
            ],
            notes: 'Doorbells begin at 4096B boundary BAR0+1000h (NVMe-CFG-10).',
            sourceCitation: 'ocp-dssd-2.8, Section 4.3, pp. 9-10 (NVMe-CFG-5/9/10/13/16/17/20)',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.5.1, p. 131; nvme-pcie-transport, Section 3.1.2, p. 9; ocp-dssd-2.8, pp. 9-10',
      },
      {
        id: 'init-admin-queue-regs',
        title: 'Allocate ASQ/ACQ in DRAM & Write AQA, ASQ, ACQ Properties',
        explanation:
          'Host allocates physically contiguous, page-aligned Admin Submission Queue (64B SQEs) and Admin Completion Queue (16B CQEs) rings in DRAM, zeroes ACQ memory so all Phase Tag bits start at 0b, and writes AQA (24h: ASQS[11:0], ACQS[27:16], 0-based 2..4096 entries), ASQ (28h: ASQB[63:12]), and ACQ (30h: ACQB[63:12]) while CC.EN=0b.',
        focusEntityId: 'nvme-admin-sq',
        activeEntityIds: [
          'host-nvme-driver',
          'host-dram-memory',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'Pin contiguous page-aligned ASQ (0x80000) and zeroed ACQ (0x80001) pages in DRAM',
            cellUpdates: [
              { cellId: 'dram-page-0-0', state: 'queue', label: 'ASQ', hex: '0x80000', mutated: true },
              { cellId: 'dram-page-0-1', state: 'queue', label: 'ACQ (0)', hex: '0x80001', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Reset ASQ Head=0 and Tail=0 (64 entries via AQA.ASQS=03Fh)',
            pointerUpdates: [
              { pointerId: 'asq-head', index: 0 },
              { pointerId: 'asq-tail', index: 0 },
            ],
            slotUpdates: [
              { index: 0, label: 'Free', state: 'free', meta: 'Empty ASQ slot 0', mutated: true },
              { index: 1, label: 'Free', state: 'free', mutated: true },
              { index: 2, label: 'Free', state: 'free', mutated: true },
              { index: 3, label: 'Free', state: 'free', mutated: true },
              { index: 4, label: 'Free', state: 'free', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'Zero ACQ Phase Tags (P=0) and reset ACQ Head=0, Tail=0',
            pointerUpdates: [
              { pointerId: 'acq-head', index: 0 },
              { pointerId: 'acq-tail', index: 0 },
            ],
            slotUpdates: [
              { index: 0, label: 'Empty (P=0)', state: 'free', meta: 'Phase Tag initialized 0b', mutated: true },
              { index: 1, label: 'Empty (P=0)', state: 'free', mutated: true },
              { index: 2, label: 'Empty (P=0)', state: 'free', mutated: true },
              { index: 3, label: 'Empty (P=0)', state: 'free', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-bar0-registers',
            kind: 'BitfieldStrip',
            summary: 'AQA (BAR0+24h) configured with ACQS=03Fh (64) and ASQS=03Fh (64)',
            visualOverride: {
              kind: 'BitfieldStrip',
              title: 'Admin Queue Attributes (AQA — BAR0 + 24h)',
              subtitle: '0-based Admin CQ/SQ depths (2..4096 entries); ASQ/ACQ must be physically contiguous',
              bitWidth: 32,
              fields: [
                { id: 'aqa-rsvd-hi', name: 'RSVD', msb: 31, lsb: 28, valueHex: '0x0', valueBin: '0000', description: 'Reserved (0h).' },
                { id: 'aqa-acqs', name: 'ACQS', msb: 27, lsb: 16, valueHex: '0x03F', description: 'Admin CQ Size (0-based): 03Fh = 64 entries.', mutated: true },
                { id: 'aqa-rsvd-lo', name: 'RSVD', msb: 15, lsb: 12, valueHex: '0x0', valueBin: '0000', description: 'Reserved (0h).' },
                { id: 'aqa-asqs', name: 'ASQS', msb: 11, lsb: 0, valueHex: '0x03F', description: 'Admin SQ Size (0-based): 03Fh = 64 entries.', mutated: true },
              ],
            },
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.1.4 (AQA/ASQ/ACQ, Figures 44-46) & Section 3.5.1 Step 2',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'AQA.ACQS / AQA.ASQS', offset: 'BAR0+24h', bits: '27:16 / 11:0', access: 'RW', description: '0-based Admin CQ/SQ sizes (minimum 2, max 4096; 0h produces undefined results).' },
              { name: 'ASQ.ASQB / ACQ.ACQB', offset: 'BAR0+28h / 30h', bits: '63:12', access: 'RW', description: 'Page-aligned 64-bit physical base addresses of contiguous ASQ/ACQ.' },
            ],
            notes: 'AQA, ASQ, and ACQ may only be modified while CC.EN=0b; ACQ uses Interrupt Vector 0.',
            sourceCitation: 'nvme-base-2.4, Section 3.1.4 & 3.5.1, pp. 92-93, 131',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.1.4 & 3.5.1, pp. 92-93, 131',
      },
      {
        id: 'init-cc-enable-crwm',
        title: 'Write CC (CSS/MPS/AMS/IOSQES/IOCQES/CRIME=0b) & Enable CC.EN=1b',
        explanation:
          'Host programs CC (BAR0+14h) with CSS=000b (NVM Command Set), MPS=0h (4 KiB pages), AMS (000b RR or 001b WRRUPC), IOSQES=6h (64B), IOCQES=4h (16B), and CRIME=0b (Controller Ready With Media, mandated by OCP NVMe-CFG-20), setting EN=1b. Controller initializes media and asserts CSTS.RDY=1b within CRTO.CRWMT / CAP.TO.',
        focusEntityId: 'nvme-controller',
        activeEntityIds: ['host-nvme-driver', 'nvme-bar0-registers', 'nvme-controller'],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl'],
        whenParams: { readyMode: 'crwm' },
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-controller',
            kind: 'BitfieldStrip',
            summary: 'CC set to EN=1b, CRIME=0b, IOCQES=4h (16B), IOSQES=6h (64B), MPS=0h, CSS=000b',
            bitfieldUpdates: [
              { fieldId: 'cc-crime', valueHex: '0x0', valueBin: '0', mutated: true },
              { fieldId: 'cc-iocqes', valueHex: '0x4', valueBin: '0100', mutated: true },
              { fieldId: 'cc-iosqes', valueHex: '0x6', valueBin: '0110', mutated: true },
              { fieldId: 'cc-mps', valueHex: '0x0', valueBin: '0000', mutated: true },
              { fieldId: 'cc-css', valueHex: '0x0', valueBin: '000', mutated: true },
              { fieldId: 'cc-en', valueHex: '0x1', valueBin: '1', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-bar0-registers',
            kind: 'BitfieldStrip',
            summary: 'Controller asserts CSTS.RDY=1b with all attached namespaces & media ready',
            visualOverride: {
              kind: 'BitfieldStrip',
              title: 'Controller Status (CSTS — BAR0 + 1Ch)',
              subtitle: 'Controller Ready With Media mode complete (CSTS.RDY=1b, CFS=0b)',
              bitWidth: 32,
              fields: [
                { id: 'csts-rsvd', name: 'RSVD', msb: 31, lsb: 7, valueHex: '0x0000000', description: 'Reserved (0h).' },
                { id: 'csts-st', name: 'ST', msb: 6, lsb: 6, valueHex: '0x0', valueBin: '0', description: 'Shutdown Type (0b).' },
                { id: 'csts-pp', name: 'PP', msb: 5, lsb: 5, valueHex: '0x0', valueBin: '0', description: 'Processing Paused (0b).' },
                { id: 'csts-nssro', name: 'NSSRO', msb: 4, lsb: 4, valueHex: '0x0', valueBin: '0', description: 'NVM Subsystem Reset Occurred.' },
                { id: 'csts-shst', name: 'SHST', msb: 3, lsb: 2, valueHex: '0x0', valueBin: '00', description: 'Shutdown Status: 00b Normal.' },
                { id: 'csts-cfs', name: 'CFS', msb: 1, lsb: 1, valueHex: '0x0', valueBin: '0', description: 'Controller Fatal Status (0b = Healthy).' },
                { id: 'csts-rdy', name: 'RDY', msb: 0, lsb: 0, valueHex: '0x1', valueBin: '1', description: 'Ready=1b: controller & media ready to process all commands.', mutated: true },
              ],
            },
          },
        ],
        branches: [
          {
            label: 'CRIMS=1b Ready Independent of Media',
            condition: 'readyMode == crim',
            targetStepId: 'init-cc-enable-crim',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.1.4 (CC/CSTS), 3.5.1 Steps 3-6 & 3.5.3-3.5.4',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'CC (14h)', offset: 'BAR0+14h', bits: '24:0', access: 'RW', description: 'CRIME[24]=0b, IOCQES[23:20]=4h, IOSQES[19:16]=6h, AMS[13:11], MPS[10:7], CSS[6:4], EN[0]=1b.' },
              { name: 'CRTO.CRWMT', offset: 'BAR0+68h', bits: '15:0', access: 'RO', description: 'Worst-case timeout for Ready With Media (500 ms units).' },
            ],
            notes: 'Creating I/O queues before setting CC.IOSQES/IOCQES aborts with Invalid Queue Size (02h).',
            sourceCitation: 'nvme-base-2.4, Section 3.1.4 & 3.5.1-3.5.4, pp. 85-91, 131-138',
          },
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: 'Section 4.3 NVMe-CFG-1, 14, 15, 20',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'NVMe-CFG-20 (CRIMS=0b)', offset: 'CAP.CRMS[60]', value: '0b', description: 'Only Controller Ready With Media mode is supported; CC.CRIME is RO 0b.' },
            ],
            notes: 'CC.AMS defaults to 000b (Round Robin) with WRRUPC (001b) also supported.',
            sourceCitation: 'ocp-dssd-2.8, Section 4.3, pp. 8-10 (NVMe-CFG-1, 14, 15, 20)',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.5.1-3.5.4, pp. 131-138; ocp-dssd-2.8, pp. 8-10',
      },
      {
        id: 'init-cc-enable-crim',
        title: 'Write CC.CRIME=1b (Ready Independent of Media) & Poll CRTO.CRIMT',
        explanation:
          'When CAP.CRMS=11b, host may set CC.CRIME=1b alongside CC.EN=1b. Controller transitions CSTS.RDY=1b within CRTO.CRIMT so non-media Admin commands (Identify, Security Send/Receive) succeed immediately while namespace/media commands may return Admin Command Media Not Ready or Namespace Not Ready (DNR=0b) until CRTO.CRWMT expires.',
        focusEntityId: 'nvme-controller',
        activeEntityIds: ['host-nvme-driver', 'nvme-bar0-registers', 'nvme-controller', 'nvme-aer-cdq'],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-ctrl-to-aer-cdq'],
        whenParams: { readyMode: 'crim' },
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-controller',
            kind: 'BitfieldStrip',
            summary: 'CC.CRIME=1b enabled alongside CC.EN=1b',
            bitfieldUpdates: [
              { fieldId: 'cc-crime', valueHex: '0x1', valueBin: '1', mutated: true },
              { fieldId: 'cc-iocqes', valueHex: '0x4', valueBin: '0100', mutated: true },
              { fieldId: 'cc-iosqes', valueHex: '0x6', valueBin: '0110', mutated: true },
              { fieldId: 'cc-en', valueHex: '0x1', valueBin: '1', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-bar0-registers',
            kind: 'BitfieldStrip',
            summary: 'CSTS.RDY=1b reached within CRTO.CRIMT before media initialization completes',
            visualOverride: {
              kind: 'BitfieldStrip',
              title: 'Controller Status (CSTS — BAR0 + 1Ch)',
              subtitle: 'Controller Ready Independent of Media (CRTO.CRIMT ready; media ready by CRTO.CRWMT)',
              bitWidth: 32,
              fields: [
                { id: 'csts-rsvd', name: 'RSVD', msb: 31, lsb: 7, valueHex: '0x0000000', description: 'Reserved (0h).' },
                { id: 'csts-st', name: 'ST', msb: 6, lsb: 6, valueHex: '0x0', valueBin: '0', description: 'Shutdown Type (0b).' },
                { id: 'csts-pp', name: 'PP', msb: 5, lsb: 5, valueHex: '0x0', valueBin: '0', description: 'Processing Paused (0b).' },
                { id: 'csts-nssro', name: 'NSSRO', msb: 4, lsb: 4, valueHex: '0x0', valueBin: '0', description: 'NVM Subsystem Reset Occurred.' },
                { id: 'csts-shst', name: 'SHST', msb: 3, lsb: 2, valueHex: '0x0', valueBin: '00', description: 'Shutdown Status: 00b Normal.' },
                { id: 'csts-cfs', name: 'CFS', msb: 1, lsb: 1, valueHex: '0x0', valueBin: '0', description: 'Controller Fatal Status (0b).' },
                { id: 'csts-rdy', name: 'RDY', msb: 0, lsb: 0, valueHex: '0x1', valueBin: '1', description: 'Ready=1b (CRIM): non-media Admin cmds accepted; Figure 84 media cmds wait up to CRTO.CRWMT.', mutated: true },
              ],
            },
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.5.3 Figure 84 & Section 3.5.4',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              { name: 'CC.CRIME / CRTO.CRIMT', offset: 'BAR0+14h[24] / 68h[31:16]', description: 'Enables fast CSTS.RDY=1b prior to media readiness; Figure 84 lists Admin commands permitted to return Media Not Ready.' },
            ],
            notes: 'If media fails to become ready by CRTO.CRWMT, controller logs a Controller Ready Timeout Exceeded event in Persistent Event Log.',
            sourceCitation: 'nvme-base-2.4, Section 3.5.3-3.5.4, Figure 84, pp. 135-138',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.5.3-3.5.4, pp. 135-138',
      },
      {
        id: 'init-identify-numqueues-msix',
        title: 'Identify Ctrl/NS, Set Features Number of Queues (07h) & Configure MSI-X',
        explanation:
          'Host submits Identify Controller (OPC 06h, CNS 01h) and Active NS List (CNS 07h/02h) plus Set Features Number of Queues (OPC 09h, FID 07h, CDW11 NSQR[15:0]/NCQR[31:16]), learning allocated NSQA/NCQA in CQE DW0 (>=1,023 IQPs per OCP NVMe-CFG-6). Host then configures MSIXCAP (MXC.MXE=1b) and programs BAR0 MSI-X Table vectors 0..N.',
        focusEntityId: 'pcie-msix-table',
        activeEntityIds: [
          'host-nvme-driver',
          'host-dram-memory',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
          'nvme-msix-coalescing',
          'pcie-msix-table',
          'pcie-transaction-layer',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-coalescing',
          'bus-coalescing-to-msix',
          'bus-tl-to-msix',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Submit Identify (06h) and Set Features Number of Queues (09h, FID 07h)',
            pointerUpdates: [
              { pointerId: 'asq-head', index: 2 },
              { pointerId: 'asq-tail', index: 2 },
            ],
            slotUpdates: [
              { index: 0, label: 'Identify (06h)', hex: '0x06', state: 'completed', meta: 'CID=0001 CNS=01h', mutated: true },
              { index: 1, label: 'SetFeat (09h)', hex: '0x09', state: 'completed', meta: 'CID=0002 FID=07h', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'Receive Identify & Number of Queues CQE (NCQA/NSQA allocated)',
            pointerUpdates: [
              { pointerId: 'acq-head', index: 2 },
              { pointerId: 'acq-tail', index: 2 },
            ],
            slotUpdates: [
              { index: 0, label: 'CID=0001 OK', hex: '0x0000', state: 'completed', meta: 'P=1 SQHD=1 SCT=0 SC=0', mutated: true },
              { index: 1, label: 'CID=0002 OK', hex: '0x0000', state: 'completed', meta: 'P=1 DW0=NSQA/NCQA', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-msix-table',
            kind: 'MappingTable',
            summary: 'Program MSI-X Table entries in BAR0 for Admin CQ (Vec 0) and I/O CQs (Vec 1..N)',
            mappingUpdates: [
              { entryId: 'msix-vec-0', meta: 'Mask=0 (Unmasked) | PBA[0]=0', status: 'valid', mutated: true },
              { entryId: 'msix-vec-1', meta: 'Mask=0 (Unmasked) | PBA[1]=0', status: 'valid', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.3.1 & Section 3.5.1 Steps 7-9',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'Identify (CNS 01h / 07h)', offset: 'Opcode 06h', description: 'Discovers MDTS, SQES/CQES, AERL, ONCS, SGLS, and active NSIDs.' },
              { name: 'Set Features FID 07h', offset: 'Opcode 09h', description: 'Negotiates I/O SQ (NSQA) and I/O CQ (NCQA) counts before allocating MSI-X vectors.' },
            ],
            notes: 'Single interrupt should be used until Number of Queues (FID 07h) completes.',
            sourceCitation: 'nvme-base-2.4, Section 3.3.1 & 3.5.1, pp. 114, 132; nvme-pcie-transport, Section 3.1.1, p. 9',
          },
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: 'Section 4.3 NVMe-CFG-6 & Section 5 PCI-9, PCI-10',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'MSI-X Table in BAR0 & >=1,023 IQPs', offset: 'MSIXCAP / FID 07h', description: 'Supports at least 1,023 I/O queue pairs; MSI-X mandatory with table in BAR0.' },
            ],
            notes: 'MSIXCAP.MXC.TS encodes up to 2,048 MSI-X vectors (n-1).',
            sourceCitation: 'ocp-dssd-2.8, pp. 9, 212 (NVMe-CFG-6, PCI-9, PCI-10); nvme-pcie-transport, Section 3.8.4, pp. 24-25',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.5.1, p. 132; nvme-pcie-transport, Section 3.1.1 & 3.8.4, pp. 9, 24-25',
      },
      {
        id: 'init-create-io-cq-sq',
        title: 'Create I/O CQ (05h) Before I/O SQ (01h) & Arm >=4 AERs (0Ch)',
        explanation:
          'Host zeroes I/O CQ memory (Phase Tag=0b) and submits Create I/O Completion Queue (OPC 05h: CDW10 QID=1/QSIZE, CDW11 PC=1b/IEN=1b/IV=1). Only after CQ1 succeeds does host submit Create I/O Submission Queue (OPC 01h: CDW10 QID=1/QSIZE, CDW11 PC=1b/QPRIO/CQID=1; missing CQ aborts with Completion Queue Invalid 00h). Host then posts >=4 outstanding AERs (OCP NVMe-AD-24).',
        focusEntityId: 'nvme-io-cq',
        activeEntityIds: [
          'host-nvme-driver',
          'host-dram-memory',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
          'nvme-io-cq',
          'nvme-io-sq',
          'nvme-aer-cdq',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-iocq',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-aer-cdq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'Allocate and zero-initialize IOSQ1 (0x80010) and IOCQ1 (0x80011) pages in DRAM',
            cellUpdates: [
              { cellId: 'dram-page-0-2', state: 'queue', label: 'IOSQ1', hex: '0x80010', mutated: true },
              { cellId: 'dram-page-0-3', state: 'queue', label: 'IOCQ1', hex: '0x80011', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'I/O CQ1 instantiated (QID=1, Vector=1, IEN=1b, PC=1b, Phase Tag=0b)',
            pointerUpdates: [
              { pointerId: 'iocq-head', index: 0 },
              { pointerId: 'iocq-tail', index: 0 },
            ],
            slotUpdates: [
              { index: 0, label: 'Empty (P=0)', state: 'free', meta: 'CQ1 ready for first CQE', mutated: true },
              { index: 1, label: 'Empty (P=0)', state: 'free', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'I/O SQ1 instantiated (QID=1, CQID=1, PC=1b, depth >= 1024)',
            pointerUpdates: [
              { pointerId: 'iosq-head', index: 0 },
              { pointerId: 'iosq-tail', index: 0 },
            ],
            slotUpdates: [
              { index: 0, label: 'Free', state: 'free', meta: 'SQ1 ready for I/O SQEs', mutated: true },
              { index: 1, label: 'Free', state: 'free', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: '4 outstanding AER commands armed in controller event pool (OCP NVMe-AD-24)',
            slotUpdates: [
              { index: 4, label: 'AER Armed #1', hex: '0x000C', state: 'queued', meta: 'CID=0005 Armed', mutated: true },
              { index: 5, label: 'AER Armed #2', hex: '0x000C', state: 'queued', meta: 'CID=0006 Armed', mutated: true },
              { index: 6, label: 'AER Armed #3', hex: '0x000C', state: 'queued', meta: 'CID=0007 Armed', mutated: true },
              { index: 7, label: 'AER Armed #4', hex: '0x000C', state: 'queued', meta: 'CID=0008 Armed', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.3.1 (Opcode 05h), 5.3.2 (Opcode 01h) & 3.5.1 Steps 10-12',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'Create I/O CQ (05h)', offset: 'CDW10 / CDW11', description: 'QSIZE[31:16], QID[15:0]; IV[31:16], IEN[1], PC[0].' },
              { name: 'Create I/O SQ (01h)', offset: 'CDW10 / CDW11 / CDW12', description: 'QSIZE[31:16], QID[15:0]; CQID[31:16], QPRIO[2:1], PC[0]; NVMSETID[15:0].' },
            ],
            notes: 'CAP.CQR=1b requires PC=1b; non-zero PRP offset returns PRP Offset Invalid.',
            sourceCitation: 'nvme-base-2.4, Section 5.3.1-5.3.2 & 3.5.1, pp. 132, 553-557; nvme-pcie-transport, Section 3.2, p. 11',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 5.3.1-5.3.2, pp. 553-557; ocp-dssd-2.8, p. 12 (NVMe-AD-24)',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 3.3.1, 3.5.1, 5.3.1-5.3.2, pp. 114-115, 131-138, 553-557; nvme-pcie-transport, Section 3.1-3.2, pp. 9-11; ocp-dssd-2.8, pp. 8-12',
  },

  {
    id: 'flow-nvme-admin-cmd-lifecycle',
    title: 'NVMe Admin Command & Asynchronous Event Lifecycle',
    domain: 'nvme-controller-queues',
    summary:
      'Admin 64B SQE submission (PRPs mandatory on PCIe), SQ0TDBL doorbell, arbitration & PRP1/PRP2 DMA, uncoalesced Vector 0 ACQ completion, and Asynchronous Event Request (AER) arming, firing, and RAE=0b Get Log Page clearing.',
    triggerPaths: ['admin-identify-feature', 'async-event-notification'],
    parameters: [
      {
        id: 'adminOp',
        label: 'Admin Command Operation',
        type: 'enum',
        defaultValue: 'identify',
        options: [
          { value: 'identify', label: 'Identify / Set Features (4 KiB PRP1)' },
          { value: 'get-log-rae', label: 'Get Log Page with RAE=0b (Clear AEN)' },
        ],
      },
      {
        id: 'aenType',
        label: 'Asynchronous Event Type',
        type: 'enum',
        defaultValue: 'smart',
        options: [
          { value: 'smart', label: 'SMART / Health Status (AET=001b, LID=02h)' },
          { value: 'dssd-error', label: 'OCP DSSD Error Reporting (AET=111b, AEI=01h, LID=C1h)' },
          { value: 'cdq-oneshot', label: 'One-Shot CDQ Tail Trigger (AET=100b, AEI=00h)' },
        ],
      },
    ],
    steps: [
      {
        id: 'admin-build-sqe',
        title: 'Host Builds 64B Admin SQE (PSDT=00b PRP Only) & Writes SQ0TDBL',
        explanation:
          'Host driver writes a 64-byte Common Command Format SQE into ASQ in DRAM: CDW0 encodes OPC[7:0], FUSE=00b, PSDT=00b (PRPs are mandatory and SGLs are prohibited on PCIe Admin commands), and unique CID[31:16] (not FFFFh). Unused NSID must be 0h (OCP NVMe-AD-11). After a memory barrier, driver writes the new tail to SQ0TDBL at BAR0+1000h.',
        focusEntityId: 'host-nvme-driver',
        activeEntityIds: [
          'host-nvme-driver',
          'host-dram-memory',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-nvme-driver',
            kind: 'BitfieldStrip',
            summary: 'Construct 64B Admin SQE CDW0 with PSDT=00b (PRP mandatory) and CID=0x0010',
            bitfieldUpdates: [
              { fieldId: 'nvme-drv-cdw0-cid', valueHex: '0x0010', mutated: true },
              { fieldId: 'nvme-drv-cdw0-psdt', valueHex: '0x0', valueBin: '00', mutated: true },
              { fieldId: 'nvme-drv-cdw0-fuse', valueHex: '0x0', valueBin: '00', mutated: true },
              { fieldId: 'nvme-drv-cdw0-opc', valueHex: '0x06', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Advance SQ0TDBL to slot 6 after placing Admin SQE in slot 5',
            pointerUpdates: [{ pointerId: 'asq-tail', index: 6 }],
            slotUpdates: [
              { index: 5, label: 'Identify (06h)', hex: '0x06', state: 'queued', meta: 'CID=0010 PSDT=00b', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Asynchronous Event Path',
            condition: 'triggerPath == async-event-notification',
            targetStepId: 'admin-aer-post-wait',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.1.1 Figures 92-93 (Admin SQE) & PCIe Transport 3.1.2.1',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'CDW0.PSDT', offset: 'SQE 03:00', bits: '15:14', value: '00b', description: 'PRPs shall be used for all Admin commands on NVMe over PCIe; SGLs prohibited.' },
              { name: 'SQ0TDBL', offset: 'BAR0+1000h', bits: '15:0', access: 'WO', description: 'Admin Submission Queue Tail Doorbell.' },
            ],
            notes: 'OCP NVMe-AD-11 mandates aborting with Invalid Field in Command (02h) if NSID is non-zero when unused.',
            sourceCitation: 'nvme-base-2.4, Section 4.1.1, pp. 165-168; nvme-pcie-transport, Section 3.1.2, pp. 9-10; ocp-dssd-2.8, p. 11',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 4.1.1, pp. 165-168; ocp-dssd-2.8, p. 11 (NVMe-AD-11)',
      },
      {
        id: 'admin-fetch-prp-dma',
        title: 'Arbitrate ASQ, DMA-Fetch 64B SQE & Transfer Admin Data via PRP1/PRP2',
        explanation:
          'Controller arbitration selects ASQ (strict highest priority under WRRUPC; equal round under RR) and issues a 64-bit PCIe MRd TLP through the Root Complex and IOMMU to read the 64B SQE without ever writing to SQ memory (OCP NVMe-CFG-22). Controller parses PRP1/PRP2 (4 KiB page-aligned) and executes the Admin payload DMA.',
        focusEntityId: 'nvme-admin-sq',
        activeEntityIds: [
          'nvme-admin-sq',
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-ctrl-to-asq',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-iommu-to-dram',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Controller fetches Admin SQE in slot 5 for execution',
            slotUpdates: [
              { index: 5, label: 'Identify (06h)', hex: '0x06', state: 'active', meta: 'Fetched via PCIe MRd', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-prp-sgl-dma',
            kind: 'MappingTable',
            summary: 'Admin command uses PRP1 (4 KiB page) for host DMA transfer',
            mappingUpdates: [
              { entryId: 'prp1-entry', targetValue: '4 KiB Admin Data @ Page 0x1A000', status: 'hit', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.4.4 (Arbitration) & Section 4.3.1 (PRP Entry/List)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'Admin Arbitration Class', description: 'Highest strict priority under WRRUPC; equal priority under Round Robin.' },
              { name: 'PRP1 / PRP2', offset: 'SQE 39:24', size: '16 B', description: 'Page Base Address + Offset (dword aligned on PRP1; offset 0h on PRP2/Lists).' },
            ],
            notes: 'OCP NVMe-CFG-22 forbids controller writes to any Submission Queue memory.',
            sourceCitation: 'nvme-base-2.4, Section 3.4.4 & 4.3.1, pp. 128-130, 184-185; ocp-dssd-2.8, p. 10',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.4.4 & 4.3.1, pp. 128-130, 184-185',
      },
      {
        id: 'admin-post-acq-irq0',
        title: 'Post 16B Admin CQE (Phase Tag Invert, Vector 0) & Ring CQ0HDBL',
        explanation:
          'Controller DMA-writes a 16B CQE into ACQ with DW2.SQID=0, updated DW2.SQHD, DW3.CID=0010h, Status (SCT/SC/CRD/M/DNR), and inverted Phase Tag P in the final write (RO=0b per OCP PCI-15). Interrupts on Vector 0 are never coalesced; host harvests the CQE and updates CQ0HDBL (BAR0+1004h).',
        focusEntityId: 'nvme-admin-cq',
        activeEntityIds: [
          'nvme-controller',
          'nvme-admin-cq',
          'pcie-msix-table',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'rc-msix-router',
          'host-cpu-core',
          'host-kernel-irq-msix',
          'host-nvme-driver',
          'nvme-bar0-registers',
        ],
        activeLinkIds: [
          'bus-ctrl-to-acq',
          'bus-acq-to-msix',
          'bus-tl-to-msix',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-cpu-core',
          'bus-msix-router-to-irq-kernel',
          'bus-irq-kernel-to-nvme-drv',
          'bus-nvme-drv-to-bar0',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'Admin CQE posted to ACQ slot 4, consumed by host, and CQ0HDBL advanced to 5',
            pointerUpdates: [
              { pointerId: 'acq-head', index: 5 },
              { pointerId: 'acq-tail', index: 5 },
            ],
            slotUpdates: [
              { index: 4, label: 'CID=0010 OK', hex: '0x0000', state: 'completed', meta: 'P=1 SQHD=6 Vector 0', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'ASQ slot 5 retired via CQ0.SQHD=6',
            pointerUpdates: [{ pointerId: 'asq-head', index: 6 }],
            slotUpdates: [
              { index: 5, label: 'Identify (06h)', hex: '0x06', state: 'completed', meta: 'Retired by SQHD=6', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-msix-table',
            kind: 'MappingTable',
            summary: 'Vector 0 (Admin CQ) fires immediately without coalescing delay',
            mappingUpdates: [
              { entryId: 'msix-vec-0', status: 'hit', meta: 'Vector 0 Admin IRQ Delivered', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.2.1-4.2.4 & PCIe Transport Section 3.5',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'CQE DW3.P / Status', offset: 'CQE 15:12', bits: '31:16', description: 'Phase Tag[16] updated in final write; Status[31:17] encodes SCT/SC/CRD/M/DNR.' },
            ],
            notes: 'Interrupts associated with the Admin Completion Queue should not be delayed by coalescing.',
            sourceCitation: 'nvme-base-2.4, Section 4.2, pp. 170-172; nvme-pcie-transport, Section 3.5, p. 13; ocp-dssd-2.8, p. 212',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 4.2, pp. 170-172; nvme-pcie-transport, Section 3.5, p. 13',
      },
      {
        id: 'admin-aer-post-wait',
        title: 'Submit Outstanding AER Pool (OPC 0Ch, >=4 Deep) Without Timeout',
        explanation:
          'Host submits up to AERL+1 (at least 4 per OCP NVMe-AD-24) Asynchronous Event Request commands (OPC 0Ch, zero data transfer, no host timeout) to ASQ. Controller holds these outstanding AERs until an event enabled via Feature 0Bh (or OCP Feature C9h) occurs, retaining queued non-immediate events if no AER is currently pending (NVMe-AD-25).',
        focusEntityId: 'nvme-aer-cdq',
        activeEntityIds: ['host-nvme-driver', 'nvme-bar0-registers', 'nvme-controller', 'nvme-admin-sq', 'nvme-aer-cdq'],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-ctrl-to-asq', 'bus-ctrl-to-aer-cdq'],
        whenTriggerPaths: ['async-event-notification'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: '4 AER slots armed and waiting for asynchronous events',
            pointerUpdates: [{ pointerId: 'cdq-tail', index: 6 }],
            slotUpdates: [
              { index: 4, label: 'AER Armed #1', hex: '0x000C', state: 'queued', meta: 'CID=0005 Waiting (No Timeout)', mutated: true },
              { index: 5, label: 'AER Armed #2', hex: '0x000C', state: 'queued', meta: 'CID=0006 Waiting', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.2 (AER) & Annex B.4',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'AER (Opcode 0Ch)', offset: 'CDW0.OPC=0Ch', description: 'No data transfer; aborted without CQE on Controller Level Reset.' },
            ],
            notes: 'OCP NVMe-AD-24 mandates AERL >= 3 (4+ outstanding AERs); NVMe-AD-25 queues events when no AER is outstanding and coalesces duplicates.',
            sourceCitation: 'nvme-base-2.4, Section 5.2.2 & Annex B.4, pp. 209-210, 863; ocp-dssd-2.8, p. 12',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 5.2.2, pp. 209-210; ocp-dssd-2.8, p. 12 (NVMe-AD-24/25)',
      },
      {
        id: 'admin-aer-event-fire',
        title: 'Controller Fires AEN by Completing AER CQE (DW0: AET / AEI / LID)',
        explanation:
          'Upon event occurrence, controller completes an outstanding AER CQE encoding Asynchronous Event Type AET[2:0] (001b SMART, 010b Notice, 100b One-Shot CDQ, 111b Vendor-Specific DSSD AEN), AEI[15:8], and Log Page ID LID[23:16] in DW0. Except for Immediate and One-Shot events, subsequent events of that AET are masked until the host clears the log page.',
        focusEntityId: 'nvme-aer-cdq',
        activeEntityIds: [
          'nvme-aer-cdq',
          'nvme-controller',
          'nvme-admin-cq',
          'pcie-msix-table',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'rc-msix-router',
          'host-cpu-core',
        ],
        activeLinkIds: [
          'bus-ctrl-to-aer-cdq',
          'bus-ctrl-to-acq',
          'bus-acq-to-msix',
          'bus-tl-to-msix',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-cpu-core',
        ],
        whenTriggerPaths: ['async-event-notification'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: 'AER #1 completed with AET/AEI/LID; event type masked until log read',
            slotUpdates: [
              { index: 4, label: 'AEN Fired', hex: '0x020001', state: 'completed', meta: 'AET/AEI/LID posted -> Masked', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'ACQ receives AER completion on Vector 0',
            pointerUpdates: [{ pointerId: 'acq-tail', index: 6 }],
            slotUpdates: [
              { index: 5, label: 'AER CQE', hex: '0x020001', state: 'active', meta: 'DW0=LID/AEI/AET P=1', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.2 Figures 150-158',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'AER CQE DW0', offset: 'CQE 03:00', bits: '23:0', description: 'AET[2:0], AEI[15:8], LID[23:16].' },
            ],
            notes: 'OCP DSSD-AEN-1 uses AET=111b, AEI=01h, LID=C1h (Error Recovery); DSSD-AEN-2 uses AET=111b, AEI=01h, LID=00h (Media Ready One-Shot).',
            sourceCitation: 'nvme-base-2.4, Section 5.2.2, pp. 210-216; ocp-dssd-2.8, pp. 15-16 (DSSD-AEN-1/2)',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 5.2.2, pp. 210-216; ocp-dssd-2.8, pp. 15-16',
      },
      {
        id: 'admin-getlog-clear-rae',
        title: 'Host Reads Log Page with RAE=0b to Unmask Event Type & Re-Arms AER',
        explanation:
          'Host submits Get Log Page (OPC 02h) targeting the LID indicated in AER DW0 (e.g., 02h SMART or C1h OCP Error Recovery) with Retain Asynchronous Event (RAE) cleared to 0b. Completing this log read clears the masked AET so future events can report, and the host submits a fresh AER (0Ch) to replenish the pool.',
        focusEntityId: 'nvme-admin-cq',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-aer-cdq',
          'nvme-admin-cq',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-aer-cdq',
          'bus-ctrl-to-acq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-aer-cdq',
            kind: 'RingBuffer',
            summary: 'Event mask cleared via Get Log Page (RAE=0b) and replacement AER armed',
            slotUpdates: [
              { index: 4, label: 'AER Re-Armed', hex: '0x000C', state: 'queued', meta: 'RAE=0b cleared mask', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'Host consumes AER & Get Log Page CQEs and updates CQ0HDBL',
            pointerUpdates: [{ pointerId: 'acq-head', index: 6 }],
            slotUpdates: [
              { index: 5, label: 'AER Acked', hex: '0x0000', state: 'completed', meta: 'CQ0HDBL=6', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.2 (Clearing Events) & Section 5.2.13 (Get Log Page RAE)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'Get Log Page CDW10.RAE', offset: 'SQE 43:40', bits: '15', value: '0b', description: 'Clears the asynchronous event mask associated with the requested LID.' },
            ],
            notes: 'Reading with RAE=1b retains the mask so diagnostic tools can inspect logs without clearing host AEN state.',
            sourceCitation: 'nvme-base-2.4, Section 5.2.2, p. 209',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 5.2.2, p. 209',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 4.1-4.3, 5.2.2, pp. 165-172, 184-185, 209-216; ocp-dssd-2.8, pp. 10-16',
  },

  {
    id: 'flow-nvme-io-sq-cq-doorbell',
    title: 'NVMe I/O Submission, PRP/SGL DMA & MSI-X Coalescing Flow',
    domain: 'nvme-controller-queues',
    summary:
      '64B I/O SQE construction (including optional Fused pairs), SQyTDBL doorbell write, RR/WRRUPC arbitration, PRP1/PRP2 vs SGL scatter/gather DMA, CQE posting with Phase Tag inversion (RO=0b), and MSI-X interrupt coalescing (THR/TIME).',
    triggerPaths: ['prp-data-transfer', 'sgl-data-transfer'],
    parameters: [
      {
        id: 'dmaFormat',
        label: 'Data Pointer Layout (CDW0.PSDT)',
        type: 'enum',
        defaultValue: 'prp',
        options: [
          { value: 'prp', label: 'PRPs (PSDT=00b)', description: '4K/8K PRP1 + PRP2 / PRP List.' },
          { value: 'sgl', label: 'SGLs (PSDT=01b/10b)', description: '16B SGL Data Block, Segment & Bit Bucket descriptors.' },
        ],
      },
      {
        id: 'coalescingMode',
        label: 'Interrupt Coalescing (Feature 08h / 09h)',
        type: 'enum',
        defaultValue: 'coalesced',
        options: [
          { value: 'coalesced', label: 'Enabled (THR=7 / 8 CQEs, TIME=2 / 200 us)' },
          { value: 'immediate', label: 'Disabled (Feature 09h CD=1b or THR=0/TIME=0)' },
        ],
      },
      {
        id: 'fusedOp',
        label: 'Fused Operation (Compare+Write)',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    steps: [
      {
        id: 'io-sqe-enqueue',
        title: 'Host Writes 64B I/O SQE(s) to SQ1 & Rings SQ1TDBL (BAR0+1008h)',
        explanation:
          'Host driver writes 64B SQE(s) into I/O SQ1 (setting FUSE=01b/10b in adjacent slots updated in a single doorbell write if fused, PSDT=00b PRP or 01b/10b SGL, and unique CID), drains CPU store buffers with a write memory barrier, and writes the new Tail index to SQ1TDBL at BAR0 + 1000h + (2*1)*(4<<0) = BAR0+1008h.',
        focusEntityId: 'nvme-io-sq',
        activeEntityIds: [
          'host-cpu-core',
          'host-cpu-cache-llc',
          'host-imc-ddr5',
          'host-dram-memory',
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
        ],
        activeLinkIds: [
          'bus-cpu-core-to-llc',
          'bus-llc-to-imc-ddr5',
          'bus-imc-to-dram-ddr5',
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iosq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-nvme-driver',
            kind: 'BitfieldStrip',
            summary: 'Build I/O SQE CDW0 with OPC=02h (Read), CID=0106h',
            bitfieldUpdates: [
              { fieldId: 'nvme-drv-cdw0-cid', valueHex: '0x0106', mutated: true },
              { fieldId: 'nvme-drv-cdw0-opc', valueHex: '0x02', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: 'Store buffer drains SQE cache line to coherent LLC/DRAM prior to MMIO doorbell',
            cellUpdates: [
              { cellId: 'cpu-llc-line-0-0', state: 'shared', label: 'LLC0', hex: 'SQE6', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1TDBL advanced to 7 after enqueuing slot 6',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 7 }],
            slotUpdates: [
              { index: 6, label: 'Read (02h)', hex: '0x02', state: 'queued', meta: 'CID=0106 NSID=1', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
            sectionRef: 'Section 3.1.2.1 (SQyTDBL) & Section 3.4.1 Steps 1-2',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'SQ1TDBL', offset: 'BAR0+1008h', bits: '15:0', access: 'RW', description: 'Tail pointer write for QID 1 when CAP.DSTRD=0h; host must not read doorbells.' },
            ],
            notes: 'Fused pairs (Compare+Write) must sit in adjacent SQ slots and be submitted in one doorbell update (NVMe Base §3.4.2).',
            sourceCitation: 'nvme-pcie-transport, Section 3.1.2.1 & 3.4.1, pp. 10, 12; nvme-base-2.4, Section 3.4.2, p. 128',
          },
        ],
        sourceCitation: 'nvme-pcie-transport, Section 3.1.2.1 & 3.4.1, pp. 10, 12; nvme-base-2.4, Section 3.4.2, p. 128',
      },
      {
        id: 'io-arbitrate-fetch',
        title: 'Arbitrate SQ1..SQn (RR / WRRUPC) & Fetch 64B SQE via PCIe MRd64',
        explanation:
          'Controller arbitration selects SQ1 (up to Arbitration Burst AB commands per round; OCP NVMe-CFG-24 specifies RAB=3 / 8 commands at QD 1024) and issues a Non-Posted 64-bit PCIe MRd TLP (Type 20h, Length=16 DW) through the IOMMU to fetch the 64B SQE from DRAM.',
        focusEntityId: 'nvme-cmd-arbiter',
        activeEntityIds: [
          'nvme-controller',
          'nvme-io-sq',
          'nvme-cmd-arbiter',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iosq',
          'bus-iosq-to-arbiter',
          'bus-arbiter-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-iommu-to-dram',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-cmd-arbiter',
            kind: 'RingBuffer',
            summary: 'WRRUPC arbiter selects High-priority SQ1 (AB=8 burst) and forwards SQE to PRP/SGL DMA',
            pointerUpdates: [
              { pointerId: 'arb-winner', index: 2 },
              { pointerId: 'arb-wrr-cursor', index: 3 },
            ],
            slotUpdates: [
              { index: 2, label: 'High SQ1', hex: 'Winner', state: 'active', meta: 'Fetched CID=0106 (AB<=8)', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1 slot 6 fetched into controller execution pool',
            slotUpdates: [
              { index: 6, label: 'Read (02h)', hex: '0x02', state: 'active', meta: 'Fetched (Arbitrated)', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'MRd64 TLP (Type=20h, Length=16 DW / 64B) fetches SQE from DRAM',
            bitfieldUpdates: [
              { fieldId: 'tlp-type', valueHex: '0x20', mutated: true },
              { fieldId: 'tlp-length-lo', valueHex: '0x10', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'PRP Data Layout (PSDT=00b)',
            condition: 'dmaFormat == prp',
            targetStepId: 'io-dma-prp-path',
          },
          {
            label: 'SGL Data Layout (PSDT=01b/10b)',
            condition: 'dmaFormat == sgl',
            targetStepId: 'io-dma-sgl-path',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.4.4 (Command Arbitration) & PCIe Transport 3.4.1 Step 3',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'Arbitration Burst / WRRUPC', description: 'Selects candidate commands per SQ up to AB (8 cmds for RAB=3); commands may execute out of order.' },
            ],
            notes: 'Fused pairs are fetched and executed together as an atomic unit.',
            sourceCitation: 'nvme-base-2.4, Section 3.4.4, pp. 128-130; ocp-dssd-2.8, p. 10 (NVMe-CFG-24)',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.4.4, pp. 128-130; nvme-pcie-transport, Section 3.4.1, p. 12',
      },
      {
        id: 'io-dma-prp-path',
        title: 'Walk PRP1 / PRP2 / PRP List & Execute PCIe Data DMA (PSDT=00b)',
        explanation:
          'Controller DMA engine decodes PRP1 (CC.MPS page + dword-aligned offset) and PRP2 (second page or qword-aligned pointer to a 4 KiB PRP List holding 512 x 8B page pointers with offset 0h). Issues 64-bit PCIe MWr/MRd TLPs up to PXDC.MPS (>=512B per OCP PCI-1) with Relaxed Ordering enabled on data DMAs (PCI-16) and 64B-aligned/granular PRP writes (PCI-40).',
        focusEntityId: 'nvme-prp-sgl-dma',
        activeEntityIds: [
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-iommu-to-dram',
        ],
        whenTriggerPaths: ['prp-data-transfer'],
        whenParams: { dmaFormat: 'prp' },
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-prp-sgl-dma',
            kind: 'MappingTable',
            summary: 'PRP1 and chained PRP List resolved to host DMA pages',
            mappingUpdates: [
              { entryId: 'prp1-entry', status: 'hit', mutated: true },
              { entryId: 'prp2-list-entry', status: 'hit', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'DMA reads PRP List (PRPL0) and writes payload to DMA0',
            cellUpdates: [
              { cellId: 'dram-page-1-0', state: 'descriptor', label: 'PRPL0', mutated: true },
              { cellId: 'dram-page-2-0', state: 'payload', label: 'DMA0', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'Data DMA MWr64 TLP with Relaxed Ordering (ERO=1b per OCP PCI-16)',
            bitfieldUpdates: [
              { fieldId: 'tlp-type', valueHex: '0x60', mutated: true },
              { fieldId: 'tlp-attr', valueHex: '0x2', valueBin: '010', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.3.1 Figures 110-113',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'PRP Entry (PBAO)', bits: '63:0', size: '8 B', description: 'Page Base Address + Offset; PRP2 & PRP List entries must have offset 0h.' },
            ],
            notes: 'OCP PCI-40 requires 64B-aligned/64B-granular TLP writes to PRP addresses.',
            sourceCitation: 'nvme-base-2.4, Section 4.3.1, pp. 184-185; ocp-dssd-2.8, pp. 212-215 (PCI-1, 16, 40)',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 4.3.1, pp. 184-185; ocp-dssd-2.8, pp. 212-215',
      },
      {
        id: 'io-dma-sgl-path',
        title: 'Walk 16B SGL Descriptors (Data Block, Segment, Bit Bucket) (PSDT=01b/10b)',
        explanation:
          'Controller parses SGL1 in SQE bytes 39:24 (mandatory on all I/O commands per OCP NVMe-IO-15..18, plus MPTR SGL when PSDT=10b): Type 0h Data Block (byte-granular ADDR + LEN), Type 1h Bit Bucket (discards LEN bytes on Read without host DMA write), Type 2h Segment, and Type 3h Last Segment.',
        focusEntityId: 'nvme-prp-sgl-dma',
        activeEntityIds: [
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-iommu-to-dram',
        ],
        whenTriggerPaths: ['sgl-data-transfer'],
        whenParams: { dmaFormat: 'sgl' },
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-prp-sgl-dma',
            kind: 'MappingTable',
            summary: 'SGL Data Block, Bit Bucket, Segment & Last Segment descriptors resolved',
            mappingUpdates: [
              { entryId: 'sgl-data-block', status: 'hit', mutated: true },
              { entryId: 'sgl-bit-bucket', status: 'hit', mutated: true },
              { entryId: 'sgl-segment', status: 'hit', mutated: true },
              { entryId: 'sgl-last-segment', status: 'hit', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'DMA reads SGL Segment (SGLS0) and transfers payload to/from DMA1',
            cellUpdates: [
              { cellId: 'dram-page-1-1', state: 'descriptor', label: 'SGLS0', mutated: true },
              { cellId: 'dram-page-2-1', state: 'payload', label: 'DMA1', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.3.2 Figures 117-125',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'SGL Descriptors (Types 0h..3h)', size: '16 B', description: 'SGLID at byte 15 (SGLDT[7:4], SGLDST[3:0]); Bit Bucket Type 1h discards read bytes.' },
            ],
            notes: 'Invalid SGL lengths/types abort with Data SGL Length Invalid (0Fh) or SGL Descriptor Type Invalid (0Dh).',
            sourceCitation: 'nvme-base-2.4, Section 4.3.2, pp. 185-191; ocp-dssd-2.8, pp. 17-18 (NVMe-IO-15..18)',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 4.3.2, pp. 185-191; ocp-dssd-2.8, pp. 17-18',
      },
      {
        id: 'io-cqe-post-phase',
        title: 'Post 16B I/O CQE (RO=0b Strongly Ordered) & Flip Phase Tag (P)',
        explanation:
          'Controller checks CQ1 flow control (stalling only SQs bound to a full CQ), then issues a PCIe MWr64 TLP with Relaxed Ordering cleared (RO=0b, OCP PCI-15) so all Read payload DMAs are globally visible before the 16B CQE. CQE reports DW2.SQID=1, updated DW2.SQHD=7, DW3.CID=0106h, and inverts Phase Tag P in the final write.',
        focusEntityId: 'nvme-io-cq',
        activeEntityIds: [
          'nvme-io-cq',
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
          'bus-ctrl-to-iocq',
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
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'I/O CQE posted in CQ1 slot 4 with Phase Tag inverted (P=1) and SQHD=7',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 5 }],
            slotUpdates: [
              { index: 4, label: 'SQ1 CID=0106', hex: '0x0000', state: 'active', meta: 'P=1 SQHD=7 Status=00h', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1 slot 6 retired via CQ1.SQHD=7',
            pointerUpdates: [{ pointerId: 'iosq-head', index: 7 }],
            slotUpdates: [
              { index: 6, label: 'Read (02h)', hex: '0x02', state: 'completed', meta: 'Retired (SQHD=7)', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'CQE MWr64 TLP clears Relaxed Ordering (RO=0b) per PCIe Producer-Consumer & OCP PCI-15',
            bitfieldUpdates: [
              { fieldId: 'tlp-type', valueHex: '0x60', mutated: true },
              { fieldId: 'tlp-attr', valueHex: '0x0', valueBin: '000', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.3.1.2.1 (CQ Flow Control) & Section 4.2.1-4.2.4',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'I/O CQE (16 B)', description: 'DW2 (SQID[31:16], SQHD[15:0]); DW3 (Status[31:17], P[16], CID[15:0]).' },
            ],
            notes: 'OCP PCI-15 prohibits Relaxed Ordering on CQE writes; NVMe-CFG-23 forbids controller reads from CQ memory.',
            sourceCitation: 'nvme-base-2.4, Section 3.3.1.2.1 & 4.2, pp. 116, 170-172; ocp-dssd-2.8, pp. 10, 212',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 4.2, pp. 170-172; ocp-dssd-2.8, p. 212 (PCI-15)',
      },
      {
        id: 'io-msix-coalesce-ack',
        title: 'MSI-X Interrupt Coalescing (THR / TIME), Vector Delivery & CQ1HDBL Write',
        explanation:
          'Coalescing logic evaluates Feature 08h (THR[7:0], TIME[15:8] in 100 us units) unless bypassed by Feature 09h CD=1b or an error CQE. Once triggered (and MSIXCAP.MXC.FM=0b and Vector 1 Mask=0b), controller emits a 1-DW Posted MWr TLP (RO=0b) for Vector 1. Host masks Vector 1 while draining CQEs (PBA[1] latches any concurrent arrival), unmasks, and updates CQ1HDBL (BAR0+100Ch).',
        focusEntityId: 'nvme-msix-coalescing',
        activeEntityIds: [
          'nvme-io-cq',
          'nvme-msix-coalescing',
          'pcie-msix-table',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'rc-msix-router',
          'host-cpu-core',
          'host-kernel-irq-msix',
          'host-nvme-driver',
          'nvme-bar0-registers',
        ],
        activeLinkIds: [
          'bus-iocq-to-coalescing',
          'bus-coalescing-to-msix',
          'bus-tl-to-msix',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-cpu-core',
          'bus-msix-router-to-irq-kernel',
          'bus-irq-kernel-to-nvme-drv',
          'bus-nvme-drv-to-bar0',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-msix-coalescing',
            kind: 'BitfieldStrip',
            summary: 'Feature 08h coalescing window evaluates THR=07h (8 CQEs) / TIME=02h (200 us)',
            bitfieldUpdates: [
              { fieldId: 'coal-time', valueHex: '0x02', valueBin: '00000010', mutated: true },
              { fieldId: 'coal-thr', valueHex: '0x07', valueBin: '00000111', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-msix-table',
            kind: 'MappingTable',
            summary: 'MSI-X Vector 1 signals CPU Core 1 (RO=0b MWr TLP)',
            mappingUpdates: [
              { entryId: 'msix-vec-1', status: 'hit', meta: 'Masked in ISR -> Drained -> Unmasked', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'Host harvests CQE slot 4 and writes CQ1HDBL=5 (BAR0+100Ch)',
            pointerUpdates: [{ pointerId: 'iocq-head', index: 5 }],
            slotUpdates: [
              { index: 4, label: 'SQ1 CID=0106', hex: '0x0000', state: 'completed', meta: 'Acked via CQ1HDBL=5', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.30.2.1 (Feature 08h) & 5.2.30.2.2 (Feature 09h)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'Feature 08h THR / TIME', offset: 'CDW11[15:0]', description: 'THR+1 minimum CQEs or TIME * 100 us max delay; THR=0 or TIME=0 disables coalescing.' },
              { name: 'Feature 09h CD / IV', offset: 'CDW11[16:0]', description: 'Per-vector Coalescing Disable (CD=1b) for Interrupt Vector IV.' },
            ],
            notes: 'PCIe Transport §3.5.2 recommends masking the MSI-X vector while draining CQEs so PBA captures new arrivals without lost interrupts.',
            sourceCitation: 'nvme-base-2.4, Section 5.2.30.2.1-5.2.30.2.2, pp. 540-541; nvme-pcie-transport, Section 3.5.2, pp. 15-16',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 5.2.30.2.1-5.2.30.2.2, pp. 540-541; nvme-pcie-transport, Section 3.5.2, pp. 15-16',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 3.4.2-3.4.4, 4.1-4.3, 5.2.30.2.1, pp. 128-130, 165-191, 540-541; nvme-pcie-transport, Section 3.1.2, 3.4-3.5, pp. 9-16',
  },

  {
    id: 'flow-nvme-pcie-cmb-shadow-db',
    title: 'NVMe PCIe CMB/PMR Placement & Shadow Doorbell EventIdx Flow',
    domain: 'nvme-controller-queues',
    summary:
      'Enabling Controller Memory Buffer (CMBMSC.CRE/CMSE/CBA) for zero-MRd SQs/PRPs, Persistent Memory Region (PMRCTL/PMRSTS) barrier writes, and Doorbell Buffer Config (Opcode 7Ch) Shadow Doorbell + EventIdx modular MMIO elision.',
    triggerPaths: ['cmb-sq-prp-path', 'shadow-doorbell-vm-path', 'pmr-persistent-bar'],
    parameters: [
      {
        id: 'cmbPlacement',
        label: 'CMB Queue & List Placement',
        type: 'enum',
        defaultValue: 'sq-and-lists',
        options: [
          { value: 'sq-and-lists', label: 'SQ + PRP/SGL Lists in CMB (SQS=1b, LISTS=1b)' },
          { value: 'sq-only', label: 'SQ in CMB, PRP/Data in Host DRAM' },
        ],
      },
      {
        id: 'shadowDbMode',
        label: 'Shadow Doorbell Threshold Outcome',
        type: 'enum',
        defaultValue: 'coalesced-skip',
        options: [
          { value: 'coalesced-skip', label: 'X > Y (Skip MMIO Doorbell Write)' },
          { value: 'cross-mmio', label: 'X <= Y (Crosses EventIdx -> Write MMIO)' },
        ],
      },
    ],
    steps: [
      {
        id: 'cmb-enable-cmbmsc',
        title: 'Set CMBMSC.CRE=1b, Program Non-Overlapping CBA & Enable CMBMSC.CMSE=1b',
        explanation:
          'Per TP4054 (and OCP NVMe-CFG-11), CMB is disabled by default (CMBMSC.CRE=0b hides CMBLOC/CMBSZ as 0h). Host writes CMBMSC.CRE=1b (BAR0+50h[0]) to inspect CMBLOC (BAR BIR, OFST, CQPDS, CQMMS, CDPCILS) and CMBSZ (SQS, CQS, LISTS, RDS, WDS, SZ), sets a non-overlapping 64-bit CBA[63:12], and sets CMBMSC.CMSE=1b (verifying CMBSTS.CBAI=0b).',
        focusEntityId: 'nvme-cmb-pmr',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-config-space',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-cmb-pmr',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-tl-to-config',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-bar0-to-cmb',
        ],
        whenTriggerPaths: ['cmb-sq-prp-path'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-bar0-registers',
            kind: 'BitfieldStrip',
            summary: 'CAP.CMBS=1b discovered; CMBMSC (50h) CRE=1b & CMSE=1b active',
            bitfieldUpdates: [
              { fieldId: 'cap-cmbs', valueHex: '0x1', valueBin: '1', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-cmb-pmr',
            kind: 'BitfieldStrip',
            summary: 'CMBSZ (3Ch) revealed: 16 MiB CMB with SQS=1b, LISTS=1b, RDS=1b, WDS=1b',
            bitfieldUpdates: [
              { fieldId: 'cmbsz-sz', valueHex: '0x00010', mutated: true },
              { fieldId: 'cmbsz-sqs', valueHex: '0x1', valueBin: '1', mutated: true },
              { fieldId: 'cmbsz-lists', valueHex: '0x1', valueBin: '1', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Shadow Doorbell Config (VM/Emulated)',
            condition: 'triggerPath == shadow-doorbell-vm-path',
            targetStepId: 'shadow-db-config-cmd',
          },
          {
            label: 'Persistent Memory Region (PMR)',
            condition: 'triggerPath == pmr-persistent-bar',
            targetStepId: 'pmr-enable-barrier',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.1.4 (38h-60h) & Section 8.2.1 (CMB)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              { name: 'CMBMSC (50h)', offset: 'BAR0+50h', size: '8 B', access: 'RW', description: 'CRE[0] reveals CMBLOC/CMBSZ; CMSE[1] enables controller address matching against CBA[63:12].' },
              { name: 'CMBSTS.CBAI', offset: 'BAR0+58h', bits: '0', access: 'RO', description: 'Set to 1b if CMBMSC.CBA overlaps PMR or exceeds 2^64-1.' },
            ],
            notes: 'CMBMSC is preserved across Controller Reset and Function Level Reset; CMSE 0->1 leaves CMB contents undefined.',
            sourceCitation: 'nvme-base-2.4, Section 3.1.4 & 8.2.1, pp. 93-97, 768-769',
          },
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: 'Section 4.3 NVMe-CFG-11 & Section 5 PCI-8, PCI-22, PCI-43',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              { name: 'NVMe-CFG-11', offset: 'CMBMSC / PMRCTL', description: 'Both CMB and PMR must comply with TP4054 and be disabled by default.' },
            ],
            notes: 'Non-BAR0/1 NVMe BARs must comply with aligned 2B/4B/8B access rules (PCI-43).',
            sourceCitation: 'ocp-dssd-2.8, pp. 9, 212, 215 (NVMe-CFG-11, PCI-8/22/43)',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.1.4 & 8.2.1, pp. 93-97, 768-769; ocp-dssd-2.8, p. 9',
      },
      {
        id: 'cmb-create-sq-write-sqe',
        title: 'Place I/O SQ & PRP Lists in CMB BAR & Flush Writes Before SQ1TDBL (RO=0b)',
        explanation:
          'Host creates I/O SQ1 inside CMBMSC.CBA (satisfying CMBLOC.CQPDS/CQMMS/CDPCILS—violations return Invalid Use of CMB 12h). Host streams 64B SQEs (and PRP/SGL lists when CMBSZ.LISTS=1b) directly to CMB via posted PCIe MWr TLPs and rings SQ1TDBL with Relaxed Ordering=0b so CMB writes complete before controller reads local SRAM/DRAM.',
        focusEntityId: 'nvme-cmb-pmr',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-cmb-pmr',
          'nvme-io-sq',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
          'bus-pcie-tl-to-cmb',
          'bus-cmb-to-iosq',
        ],
        whenTriggerPaths: ['cmb-sq-prp-path'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'CMB-resident SQ1 receives posted SQE directly without upstream PCIe MRd round trip',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 7 }],
            slotUpdates: [
              { index: 6, label: 'CMB SQE (02h)', hex: '0x02', state: 'active', meta: 'Local CMB Read (0 MRd RTT)', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'SQ1TDBL MWr64 clears Relaxed Ordering (RO=0b) to fence prior CMB writes',
            bitfieldUpdates: [
              { fieldId: 'tlp-type', valueHex: '0x60', mutated: true },
              { fieldId: 'tlp-attr', valueHex: '0x0', valueBin: '000', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 8.2.1 (CMB Ordering & Placement Rules)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              { name: 'SQyTDBL RO=0b Rule', description: 'MWr to SQyTDBL shall not set Relaxed Ordering=1b so prior CMB MWr TLPs complete first.' },
            ],
            notes: 'CMBEBS/CMBSWTP report write elasticity buffer size and sustained write throughput.',
            sourceCitation: 'nvme-base-2.4, Section 8.2.1, pp. 768-770',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 8.2.1, pp. 768-770',
      },
      {
        id: 'pmr-enable-barrier',
        title: 'Enable PMR (PMRCTL.EN=1b), Poll PMRSTS.NRDY=0b & Issue Write Barrier',
        explanation:
          'When CAP.PMRS=1b, host inspects PMRCAP (E00h), writes PMRCTL.EN=1b (E04h[0], possible even with CC.EN=0b), and waits PMRCAP.PMRTO until PMRSTS.NRDY=0b. Host writes persistent byte-addressable data to the PMR BAR (SQ/CQ/PRP placement in PMR is disallowed) and issues a PMR write barrier (PMRSTS read or zero-length PMR read per PMRCAP.PMRWBM) to guarantee durability.',
        focusEntityId: 'nvme-cmb-pmr',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-cmb-pmr',
          'nvme-bar0-registers',
          'nvme-controller',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-cmb',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
        ],
        whenTriggerPaths: ['pmr-persistent-bar'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-bar0-registers',
            kind: 'BitfieldStrip',
            summary: 'CAP.PMRS=1b exposes PMR registers at BAR0+E00h..E18h',
            bitfieldUpdates: [
              { fieldId: 'cap-pmrs', valueHex: '0x1', valueBin: '1', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-cmb-pmr',
            kind: 'BitfieldStrip',
            summary: 'PMRCTL.EN=1b and PMRSTS.NRDY=0b after PMR write barrier confirms persistence',
            visualOverride: {
              kind: 'BitfieldStrip',
              title: 'Persistent Memory Region Status (PMRSTS — BAR0 + E08h)',
              subtitle: 'PMR ready (NRDY=0b), healthy (HSTS=000b), and write barrier error-free (ERR=0b)',
              bitWidth: 32,
              fields: [
                { id: 'pmrsts-rsvd', name: 'RSVD', msb: 31, lsb: 12, valueHex: '0x00000', description: 'Reserved (0h).' },
                { id: 'pmrsts-cbai', name: 'CBAI', msb: 11, lsb: 11, valueHex: '0x0', valueBin: '0', description: 'Controller Base Address Invalid (0b).' },
                { id: 'pmrsts-hsts', name: 'HSTS', msb: 10, lsb: 8, valueHex: '0x0', valueBin: '000', description: 'Health Status: 000b Normal Operation.' },
                { id: 'pmrsts-rsvd2', name: 'RSVD', msb: 7, lsb: 2, valueHex: '0x00', description: 'Reserved (0h).' },
                { id: 'pmrsts-nrdy', name: 'NRDY', msb: 1, lsb: 1, valueHex: '0x0', valueBin: '0', description: 'Not Ready: 0b = PMR ready for PCIe reads/writes.', mutated: true },
                { id: 'pmrsts-err', name: 'ERR', msb: 0, lsb: 0, valueHex: '0x0', valueBin: '0', description: 'Error: 0b = all barriered writes persistent without error.', mutated: true },
              ],
            },
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 8.2.5 (PMR) & Section 3.1.4 (E00h-E18h)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              { name: 'PMRCAP.PMRWBM / PMRCTL.EN / PMRSTS', offset: 'BAR0+E00h..E08h', description: 'Enumerates PMR write barriers (zero-length PMR read or PMRSTS read) and readiness/health.' },
            ],
            notes: 'PMR contents persist across power cycles, Controller Level Resets, and PMR disable; Sanitize purges PMR.',
            sourceCitation: 'nvme-base-2.4, Section 8.2.5, pp. 771-772',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 8.2.5, pp. 771-772',
      },
      {
        id: 'shadow-db-config-cmd',
        title: 'Submit Doorbell Buffer Config (Opcode 7Ch) with Shadow & EventIdx Pages',
        explanation:
          'For virtualized/emulated NVMe controllers, host allocates two CC.MPS-aligned DRAM pages (PRP1 = Shadow Doorbell buffer, PRP2 = EventIdx buffer) satisfying (4 << CAP.DSTRD) * (max(NSQA, NCQA) + 1) <= 2^(12 + CC.MPS) and submits Admin Opcode 7Ch. Settings are lost on Controller Level Reset.',
        focusEntityId: 'nvme-shadow-doorbell',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
          'nvme-io-sq',
          'nvme-shadow-doorbell',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-iosq',
          'bus-shadow-db-to-iosq',
          'bus-dram-to-shadow-db',
          'bus-nvme-drv-to-dram',
        ],
        whenTriggerPaths: ['shadow-doorbell-vm-path'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'Pin Shadow Doorbell (PRP1=0x81002) and EventIdx (PRP2=0x81003) pages in DRAM',
            cellUpdates: [
              { cellId: 'dram-page-1-2', state: 'descriptor', label: 'SHDB', hex: '0x81002', mutated: true },
              { cellId: 'dram-page-1-3', state: 'descriptor', label: 'EVIDX', hex: '0x81003', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-shadow-doorbell',
            kind: 'RingBuffer',
            summary: 'Doorbell Buffer Config (7Ch) active for SQ1/CQ1 mirror offsets',
            pointerUpdates: [
              { pointerId: 'sdb-shadow-tail', index: 2 },
              { pointerId: 'sdb-eventidx', index: 4 },
            ],
            slotUpdates: [
              { index: 2, label: 'Baseline', hex: '0x02', state: 'active', meta: 'Old=2, EventIdx=4', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Shadow Tail < EventIdx (Skip MMIO)',
            condition: 'shadowDbMode == coalesced-skip',
            targetStepId: 'shadow-db-skip-mmio',
          },
          {
            label: 'Shadow Tail Crosses EventIdx (MMIO)',
            condition: 'shadowDbMode == cross-mmio',
            targetStepId: 'shadow-db-cross-mmio',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.3.5 (Opcode 7Ch, Figures 584-586)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              { name: 'PRP1 (Shadow Doorbell) / PRP2 (EventIdx)', offset: 'SQE 39:24', size: '1 Page each', description: 'Mirrors BAR0 doorbell offsets (2y*(4<<DSTRD) for SQy, (2y+1)*(4<<DSTRD) for CQy).' },
            ],
            notes: 'No metadata or SGLs permitted; invalid buffer addresses abort with Invalid Field in Command (02h).',
            sourceCitation: 'nvme-base-2.4, Section 5.3.5, pp. 558-559',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 5.3.5, pp. 558-559',
      },
      {
        id: 'shadow-db-skip-mmio',
        title: 'Write Shadow Tail in DRAM: Modular Check X > Y Skips MMIO VM-Exit',
        explanation:
          'Host enqueues SQE into SQ1 and writes New=3 into Shadow Doorbell (PRP1) in coherent DRAM. Using Annex B.5.2 (QD=8, Old=2, EventIdx=4): X = (3 - 4) mod 8 = 7, Y = (3 - 2) mod 8 = 1. Since X > Y, host elides the MMIO SQ1TDBL write completely; controller polls Shadow Doorbell and advances EventIdx proactively.',
        focusEntityId: 'nvme-shadow-doorbell',
        activeEntityIds: [
          'host-cpu-core',
          'host-cpu-cache-llc',
          'host-imc-ddr5',
          'host-dram-memory',
          'host-nvme-driver',
          'nvme-shadow-doorbell',
          'nvme-io-sq',
        ],
        activeLinkIds: [
          'bus-cpu-core-to-llc',
          'bus-llc-to-imc-ddr5',
          'bus-imc-to-dram-ddr5',
          'bus-nvme-drv-to-dram',
          'bus-dram-to-shadow-db',
          'bus-shadow-db-to-iosq',
        ],
        whenTriggerPaths: ['shadow-doorbell-vm-path'],
        whenParams: { shadowDbMode: 'coalesced-skip' },
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-shadow-doorbell',
            kind: 'RingBuffer',
            summary: 'Shadow Tail=3 (< EventIdx=4): X=7 > Y=1 -> MMIO SQ1TDBL write skipped',
            pointerUpdates: [
              { pointerId: 'sdb-shadow-tail', index: 3 },
              { pointerId: 'sdb-eventidx', index: 4 },
            ],
            slotUpdates: [
              { index: 3, label: 'Shadow Write', hex: '0x03', state: 'queued', meta: 'X=7 > Y=1: NO MMIO', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: 'Shadow Doorbell cache line updated in coherent LLC without MMIO trap',
            cellUpdates: [
              { cellId: 'cpu-llc-line-1-1', state: 'modified', label: 'LLC4', hex: 'SHDB', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Annex B.5.1-B.5.2 (Shadow Doorbell Update Algorithm)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              { name: 'Modular Comparison', description: 'X = (New - EventIdx) mod QD; Y = (New - Old) mod QD; skip MMIO write when X > Y.' },
            ],
            notes: 'Eliminates per-command VM-exits under batch submission.',
            sourceCitation: 'nvme-base-2.4, Annex B.5, p. 864',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Annex B.5, p. 864',
      },
      {
        id: 'shadow-db-cross-mmio',
        title: 'Shadow Tail Crosses EventIdx (X <= Y): Ring MMIO SQ1TDBL Fallback',
        explanation:
          'Host updates Shadow Tail to New=5 (Old=3, EventIdx=4, QD=8): X = (5 - 4) mod 8 = 1 and Y = (5 - 3) mod 8 = 2. Because X <= Y, Shadow Tail crossed EventIdx, so host writes New=5 to MMIO SQ1TDBL (BAR0+1008h) to wake the controller and re-arm EventIdx.',
        focusEntityId: 'nvme-shadow-doorbell',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
          'nvme-shadow-doorbell',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iosq',
          'bus-shadow-db-to-iosq',
          'bus-dram-to-shadow-db',
          'bus-nvme-drv-to-dram',
        ],
        whenTriggerPaths: ['shadow-doorbell-vm-path'],
        whenParams: { shadowDbMode: 'cross-mmio' },
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-shadow-doorbell',
            kind: 'RingBuffer',
            summary: 'Shadow Tail=5 crossed EventIdx=4 (X=1 <= Y=2) -> MMIO SQ1TDBL rung & EventIdx=6',
            pointerUpdates: [
              { pointerId: 'sdb-shadow-tail', index: 5 },
              { pointerId: 'sdb-eventidx', index: 6 },
            ],
            slotUpdates: [
              { index: 4, label: 'EventIdx Cross', hex: '0x05', state: 'active', meta: 'X<=Y => Ring MMIO SQ1TDBL', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1 Tail synced to 5 via coalesced MMIO SQ1TDBL',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 5 }],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Annex B.5.2 (EventIdx Crossing)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              { name: 'MMIO Fallback Trigger', description: 'When (New - EventIdx) mod QD <= (New - Old) mod QD, host writes New to MMIO SQyTDBL.' },
            ],
            notes: 'Identical modular wrap-safe comparison applies to CQyHDBL updates.',
            sourceCitation: 'nvme-base-2.4, Annex B.5, p. 864',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Annex B.5, p. 864',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 3.1.4, 5.3.5, 8.2.1, 8.2.5 & Annex B.5, pp. 93-103, 558-559, 768-772, 864; ocp-dssd-2.8, pp. 9, 215',
  },

  {
    id: 'flow-nvme-reset-shutdown-recovery',
    title: 'NVMe PCIe Shutdown, Controller Reset, FLR & NSSR Recovery',
    domain: 'nvme-controller-queues',
    summary:
      'Normal & Abrupt CC.SHN / NSSD.NSSC shutdown state machines (CSTS.SHST 00b->01b->10b), CC.EN=0b Controller Reset preserving AQA/ASQ/ACQ/CMBMSC, PCIe Function Level Reset (PXDC.IFLR=1b), NVM Subsystem Reset (NSSR=4E564D65h / PERST#), and post-CLR ACQ zeroing & recovery.',
    triggerPaths: [
      'normal-abrupt-shutdown',
      'controller-reset-cc-en',
      'pcie-flr-reset',
      'nssr-subsystem-reset',
    ],
    parameters: [
      {
        id: 'shutdownMode',
        label: 'Shutdown Mechanism',
        type: 'enum',
        defaultValue: 'normal',
        options: [
          { value: 'normal', label: 'Normal Controller Shutdown (CC.SHN=01b)' },
          { value: 'abrupt', label: 'Abrupt Controller Shutdown (CC.SHN=10b)' },
          { value: 'nssd', label: 'NVM Subsystem Shutdown (NSSD.NSSC=4E726D6Ch)' },
        ],
      },
      {
        id: 'preserveAdminProps',
        label: 'Controller Reset Preserves AQA/ASQ/ACQ',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    steps: [
      {
        id: 'reset-quiesce-io-queues',
        title: 'Quiesce I/O & Delete I/O SQs (04h) Prior to I/O CQs (03h)',
        explanation:
          'For an orderly Normal Shutdown (NVMe Base §3.6.1), host stops submitting I/Os, drains in-flight commands, deletes all I/O SQs via Delete I/O Submission Queue (OPC 04h, implicitly aborting remaining commands), and then deletes all I/O CQs via Delete I/O Completion Queue (OPC 03h; deleting a CQ with active SQs aborts with Invalid Queue Deletion 0Ch). Abrupt shutdown skips queue deletion.',
        focusEntityId: 'nvme-io-sq',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
          'nvme-io-sq',
          'nvme-io-cq',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-iocq',
        ],
        whenTriggerPaths: ['normal-abrupt-shutdown'],
        whenParams: { shutdownMode: 'normal' },
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'All I/O Submission Queues drained and deleted via Admin opcode 04h',
            pointerUpdates: [
              { pointerId: 'iosq-head', index: 0 },
              { pointerId: 'iosq-tail', index: 0 },
            ],
            slotUpdates: [
              { index: 2, label: 'Free', state: 'free', meta: 'SQ1 deleted', mutated: true },
              { index: 3, label: 'Free', state: 'free', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'All I/O Completion Queues deleted via Admin opcode 03h after SQ deletion',
            pointerUpdates: [
              { pointerId: 'iocq-head', index: 0 },
              { pointerId: 'iocq-tail', index: 0 },
            ],
            slotUpdates: [
              { index: 2, label: 'Empty (P=0)', state: 'free', meta: 'CQ1 deleted', mutated: true },
              { index: 3, label: 'Empty (P=0)', state: 'free', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Proceed to CC.SHN / NSSD Write',
            condition: 'shutdownMode == normal',
            targetStepId: 'reset-shutdown-shn-shst',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.6.1 (Normal Shutdown) & Section 5.3.3-5.3.4',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'Delete I/O SQ (04h) / CQ (03h)', offset: 'CDW10.QID[15:0]', description: 'All associated SQs must be deleted before deleting a CQ; QID 0h (Admin) cannot be deleted.' },
            ],
            notes: 'Recommended before D3 entry or orderly power-off.',
            sourceCitation: 'nvme-base-2.4, Section 3.6.1 & 5.3.3-5.3.4, pp. 140, 557-558',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.6.1 & 5.3.3-5.3.4, pp. 140, 557-558',
      },
      {
        id: 'reset-shutdown-shn-shst',
        title: 'Write CC.SHN (01b/10b) or NSSD.NSSC & Wait for CSTS.SHST == 10b',
        explanation:
          'Host writes CC.SHN=01b (Normal) or 10b (Abrupt) at BAR0+14h (or NSSD.NSSC=4E726D6Ch "Nrml" at BAR0+64h when CAP.NSSS=1b, setting CSTS.ST=1b). CSTS.SHST transitions 00b -> 01b (in progress; in-flight cmds may abort with status 05h) -> 10b (shutdown complete). Host waits >= RTD3 Entry Latency (or >=1s if 0h) before power-off or RTD3.',
        focusEntityId: 'nvme-controller',
        activeEntityIds: ['host-nvme-driver', 'nvme-bar0-registers', 'nvme-controller', 'nvme-aer-cdq'],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-ctrl-to-aer-cdq'],
        whenTriggerPaths: ['normal-abrupt-shutdown'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-controller',
            kind: 'BitfieldStrip',
            summary: 'CC.SHN set to 01b (Normal Shutdown) to flush volatile state',
            bitfieldUpdates: [
              { fieldId: 'cc-shn', valueHex: '0x1', valueBin: '01', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-bar0-registers',
            kind: 'BitfieldStrip',
            summary: 'CSTS.SHST transitions 00b -> 01b -> 10b (Shutdown Processing Complete)',
            visualOverride: {
              kind: 'BitfieldStrip',
              title: 'Controller Status (CSTS — BAR0 + 1Ch)',
              subtitle: 'Shutdown processing complete (SHST=10b): controller & media ready to power off',
              bitWidth: 32,
              fields: [
                { id: 'csts-rsvd', name: 'RSVD', msb: 31, lsb: 7, valueHex: '0x0000000', description: 'Reserved (0h).' },
                { id: 'csts-st', name: 'ST', msb: 6, lsb: 6, valueHex: '0x0', valueBin: '0', description: 'Shutdown Type: 0b=Controller Shutdown (1b=Subsystem Shutdown).' },
                { id: 'csts-pp', name: 'PP', msb: 5, lsb: 5, valueHex: '0x0', valueBin: '0', description: 'Processing Paused (0b).' },
                { id: 'csts-nssro', name: 'NSSRO', msb: 4, lsb: 4, valueHex: '0x0', valueBin: '0', description: 'NVM Subsystem Reset Occurred (0b).' },
                { id: 'csts-shst', name: 'SHST', msb: 3, lsb: 2, valueHex: '0x2', valueBin: '10', description: 'Shutdown Status: 10b = Shutdown processing complete.', mutated: true },
                { id: 'csts-cfs', name: 'CFS', msb: 1, lsb: 1, valueHex: '0x0', valueBin: '0', description: 'Controller Fatal Status (0b).' },
                { id: 'csts-rdy', name: 'RDY', msb: 0, lsb: 0, valueHex: '0x1', valueBin: '1', description: 'RDY remains 1b until CLR; commands cannot be submitted while SHST=10b.' },
              ],
            },
          },
        ],
        branches: [
          {
            label: 'Restart via Controller Reset',
            condition: 'triggerPath == controller-reset-cc-en',
            targetStepId: 'reset-cc-en-clear',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.6 Figure 85, Section 3.6.1 & Section 3.6.3',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'CC.SHN / CSTS.SHST / CSTS.ST', offset: 'BAR0+14h / 1Ch', description: 'SHN 01b Normal / 10b Abrupt; SHST 00b->01b->10b; NSSD 4E726D6Ch/41627074h sets ST=1b.' },
            ],
            notes: 'To resume after CC.EN=1b & CSTS.SHST=10b, a Controller Level Reset (or NSSR when ST=1b) is mandatory.',
            sourceCitation: 'nvme-base-2.4, Section 3.6, pp. 139-144',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.6, pp. 139-144',
      },
      {
        id: 'reset-cc-en-clear',
        title: 'Controller Reset (CC.EN 1b -> 0b): Preserves AQA, ASQ, ACQ, CMBMSC & PCIe',
        explanation:
          'Host writes CC.EN=0b (mandatory per OCP NVMeR-2). Controller aborts outstanding Admin/I/O commands, deletes all I/O SQs/CQs, resets Admin SQ/CQ doorbells & internal pointers to 0h, clears non-persistent Features, and clears CSTS.RDY=0b. Unlike FLR/NSSR, CC.EN=0b preserves AQA, ASQ, ACQ, PMR registers, CMBMSC, and PCIe Config/MSI-X state.',
        focusEntityId: 'nvme-controller',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
          'nvme-io-sq',
          'nvme-io-cq',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-iocq',
        ],
        whenTriggerPaths: ['controller-reset-cc-en'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-controller',
            kind: 'BitfieldStrip',
            summary: 'CC.EN cleared 1b->0b triggering Controller Level Reset',
            bitfieldUpdates: [
              { fieldId: 'cc-en', valueHex: '0x0', valueBin: '0', mutated: true },
              { fieldId: 'cc-shn', valueHex: '0x0', valueBin: '00', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'ASQ Head & Tail doorbells cleared to 0h (AQA/ASQ base preserved)',
            pointerUpdates: [
              { pointerId: 'asq-head', index: 0 },
              { pointerId: 'asq-tail', index: 0 },
            ],
          },
          {
            targetEntityId: 'nvme-bar0-registers',
            kind: 'BitfieldStrip',
            summary: 'Controller idle: CSTS.RDY cleared to 0b',
            visualOverride: {
              kind: 'BitfieldStrip',
              title: 'Controller Status (CSTS — BAR0 + 1Ch)',
              subtitle: 'Controller Reset complete (RDY=0b); AQA/ASQ/ACQ, PMR, CMBMSC & PCIe preserved',
              bitWidth: 32,
              fields: [
                { id: 'csts-rsvd', name: 'RSVD', msb: 31, lsb: 7, valueHex: '0x0000000', description: 'Reserved (0h).' },
                { id: 'csts-st', name: 'ST', msb: 6, lsb: 6, valueHex: '0x0', valueBin: '0', description: 'Cleared unless NSSD in progress/complete with NSSES=1b.' },
                { id: 'csts-pp', name: 'PP', msb: 5, lsb: 5, valueHex: '0x0', valueBin: '0', description: 'Processing Paused (0b).' },
                { id: 'csts-nssro', name: 'NSSRO', msb: 4, lsb: 4, valueHex: '0x0', valueBin: '0', description: 'NSSRO (0b).' },
                { id: 'csts-shst', name: 'SHST', msb: 3, lsb: 2, valueHex: '0x0', valueBin: '00', description: 'Cleared to 00b (if ST=0b).' },
                { id: 'csts-cfs', name: 'CFS', msb: 1, lsb: 1, valueHex: '0x0', valueBin: '0', description: 'CFS cleared.' },
                { id: 'csts-rdy', name: 'RDY', msb: 0, lsb: 0, valueHex: '0x0', valueBin: '0', description: 'RDY=0b: ready for re-initialization.', mutated: true },
              ],
            },
          },
        ],
        branches: [
          {
            label: 'Zero ACQ & Re-Enable',
            condition: 'CSTS.RDY == 0b',
            targetStepId: 'reset-acq-zero-reenable',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.7.2 & Section 3.7.4 (Controller Reset & Admin Queue Reset)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'CC.EN (1b -> 0b)', offset: 'BAR0+14h', bits: '0', access: 'RW', description: 'Initiates CLR; preserves AQA, ASQ, ACQ, PMR*, CMBMSC, and PCIe regs; prior CQE results guaranteed intact.' },
            ],
            notes: 'OCP NVMeR-2 mandates CC.EN Controller Reset support.',
            sourceCitation: 'nvme-base-2.4, Section 3.7.2 & 3.7.4, pp. 148-150; ocp-dssd-2.8, p. 8 (NVMeR-2)',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.7.2 & 3.7.4, pp. 148-150; ocp-dssd-2.8, p. 8',
      },
      {
        id: 'reset-pcie-flr',
        title: 'PCIe Function Level Reset (PXDC.IFLR=1b): Resets PCIe & NVMe State',
        explanation:
          'Host waits for PXDS.TP=0b and writes 1b to PXDC.IFLR (PXCAP+8h[15], mandatory per PXDCAP.FLRC=1b & OCP PCI-6). FLR immediately drops host communication (no abort CQEs), resets PCIe config registers (except sticky AER Mask/Severity), resets AQA/ASQ/ACQ and CC, preserves CMBMSC (NVMe 1.4+ VM isolation), and leaves CSTS.RDY=0b.',
        focusEntityId: 'nvme-pcie-config-space',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-config-space',
          'nvme-pcie-config-space',
          'nvme-controller',
          'nvme-bar0-registers',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-tl-to-config',
          'bus-pcie-cfg-to-nvme-cfg',
          'bus-nvme-cfg-to-ctrl',
          'bus-bar0-to-ctrl',
        ],
        whenTriggerPaths: ['pcie-flr-reset'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-pcie-config-space',
            kind: 'BitfieldStrip',
            summary: 'FLR resets PCIe CMD.BME/MSE/ID and MSI-X enable to power-on defaults',
            bitfieldUpdates: [
              { fieldId: 'cfg-cmd-bme', valueHex: '0x0', valueBin: '0', mutated: true },
              { fieldId: 'cfg-cmd-mse', valueHex: '0x0', valueBin: '0', mutated: true },
              { fieldId: 'cfg-cmd-id', valueHex: '0x0', valueBin: '0', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-controller',
            kind: 'BitfieldStrip',
            summary: 'FLR executes CLR clearing CC (EN/IOSQES/IOCQES/MPS/AMS) to 0h',
            bitfieldUpdates: [
              { fieldId: 'cc-en', valueHex: '0x0', valueBin: '0', mutated: true },
              { fieldId: 'cc-iocqes', valueHex: '0x0', valueBin: '0000', mutated: true },
              { fieldId: 'cc-iosqes', valueHex: '0x0', valueBin: '0000', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Re-Enumerate, Zero ACQ & Re-Enable',
            condition: 'FLR complete',
            targetStepId: 'reset-acq-zero-reenable',
          },
        ],
        specOverlays: [
          {
            specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
            sectionRef: 'Section 3.3.1 & Section 3.8.5.3-3.8.5.5',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'PXDCAP.FLRC / PXDC.IFLR', offset: 'PXCAP+4h[28] / +8h[15]', description: 'Mandatory FLR initiates Controller Level Reset and resets PCIe registers (except sticky AER & CMBMSC).' },
            ],
            notes: 'OCP PCI-38 ensures FLR on a non-MCTP Function does not disrupt MCTP traffic on Function 0.',
            sourceCitation: 'nvme-pcie-transport, Section 3.3.1 & 3.8.5, pp. 11, 26-28; ocp-dssd-2.8, pp. 212, 214 (PCI-6, PCI-38)',
          },
        ],
        sourceCitation: 'nvme-pcie-transport, Section 3.3.1 & 3.8.5, pp. 11, 26-28; nvme-base-2.4, Section 3.7.2, p. 148',
      },
      {
        id: 'reset-nssr-nvme',
        title: 'NVM Subsystem Reset (NSSR=4E564D65h or PERST#): LTSSM Detect & CSTS.NSSRO=1b',
        explanation:
          'Host writes 4E564D65h ("NVMe") to NSSR.NSSRC (BAR0+20h, mandatory per OCP NVMeR-1) or asserts PERST#/Conventional Reset (OCP PCI-5/39 runs even if FW is hung). All controllers in the subsystem undergo CLR, PMRs are disabled, PCIe links transition to LTSSM Detect, and upon recovery CSTS.NSSRO (BAR0+1Ch[4], RWC) is set to 1b.',
        focusEntityId: 'nvme-subsystem',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-subsystem',
          'nvme-controller',
          'nvme-cmb-pmr',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-subsystem',
          'bus-bar0-to-ctrl',
          'bus-bar0-to-cmb',
        ],
        whenTriggerPaths: ['nssr-subsystem-reset'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-bar0-registers',
            kind: 'BitfieldStrip',
            summary: 'CSTS.NSSRO=1b (RWC) reports subsystem reset while power remained applied; RDY=0b, ST=0b',
            visualOverride: {
              kind: 'BitfieldStrip',
              title: 'Controller Status (CSTS — BAR0 + 1Ch)',
              subtitle: 'Post-NSSR status: NSSRO=1b indicates NVM Subsystem Reset occurred under power',
              bitWidth: 32,
              fields: [
                { id: 'csts-rsvd', name: 'RSVD', msb: 31, lsb: 7, valueHex: '0x0000000', description: 'Reserved (0h).' },
                { id: 'csts-st', name: 'ST', msb: 6, lsb: 6, valueHex: '0x0', valueBin: '0', description: 'NSSR clears CSTS.ST=0b.' },
                { id: 'csts-pp', name: 'PP', msb: 5, lsb: 5, valueHex: '0x0', valueBin: '0', description: 'Processing Paused (0b).' },
                { id: 'csts-nssro', name: 'NSSRO', msb: 4, lsb: 4, valueHex: '0x1', valueBin: '1', description: 'NSSRO=1b (RWC): NSSR occurred while power applied.', mutated: true },
                { id: 'csts-shst', name: 'SHST', msb: 3, lsb: 2, valueHex: '0x0', valueBin: '00', description: 'NSSR clears SHST=00b.' },
                { id: 'csts-cfs', name: 'CFS', msb: 1, lsb: 1, valueHex: '0x0', valueBin: '0', description: 'CFS cleared.' },
                { id: 'csts-rdy', name: 'RDY', msb: 0, lsb: 0, valueHex: '0x0', valueBin: '0', description: 'RDY=0b after NSSR.', mutated: true },
              ],
            },
          },
          {
            targetEntityId: 'nvme-subsystem',
            kind: 'MappingTable',
            summary: 'Subsystem-wide reset executed across all controllers, ports, and PMRs',
            mappingUpdates: [
              { entryId: 'subsys-domain-scope', targetHex: 'NSSR -> NSSRO=1b', status: 'remapped', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-controller',
            kind: 'BitfieldStrip',
            summary: 'All controller properties reset (CC=0h)',
            bitfieldUpdates: [
              { fieldId: 'cc-en', valueHex: '0x0', valueBin: '0', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Clear NSSRO & Recover',
            condition: 'Link re-trained to L0',
            targetStepId: 'reset-acq-zero-reenable',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.7.1 & NVMe PCIe Transport Section 3.3.2',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'NSSR.NSSRC / CSTS.NSSRO', offset: 'BAR0+20h / 1Ch[4]', value: '4E564D65h ("NVMe")', description: 'Resets entire NVM subsystem, transitions PCIe links to LTSSM Detect, and sets CSTS.NSSRO=1b (unless FW activation).' },
            ],
            notes: 'OCP PCI-5/39 require PERST# and Hot Reset to execute even if firmware is hung; PCI-34 preserves sticky AER status across PERST#.',
            sourceCitation: 'nvme-base-2.4, Section 3.7.1, pp. 146-148; nvme-pcie-transport, Section 3.3.2, p. 11; ocp-dssd-2.8, pp. 8, 212-215',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.7.1, pp. 146-148; nvme-pcie-transport, Section 3.3.2, p. 11; ocp-dssd-2.8, pp. 8, 212-215',
      },
      {
        id: 'reset-acq-zero-reenable',
        title: 'Post-CLR Recovery: Zero ACQ Phase Tags, Clear NSSRO & Re-Enable CC.EN=1b',
        explanation:
          'Before re-enabling after any CLR, host MUST clear ACQ Phase Tags to 0b (usually by zeroing ACQ memory, NVMe Base §3.7.4), write 1b to CSTS.NSSRO (RWC) if set, restore PCIe/AQA/ASQ/ACQ (if cleared by FLR/NSSR) and non-persistent Features/Doorbell Buffer Config, set CC.EN=1b, poll CSTS.RDY=1b, recreate I/O CQ/SQ pairs, and safely handle command retries (§9.6).',
        focusEntityId: 'nvme-admin-cq',
        activeEntityIds: [
          'host-nvme-driver',
          'host-dram-memory',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-admin-cq',
          'nvme-admin-sq',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-acq',
          'bus-ctrl-to-asq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'ACQ entries zeroed (Phase Tag=0b) prior to CC.EN=1b per NVMe Base §3.7.4',
            pointerUpdates: [
              { pointerId: 'acq-head', index: 0 },
              { pointerId: 'acq-tail', index: 0 },
            ],
            slotUpdates: [
              { index: 0, label: 'Empty (P=0)', state: 'free', meta: 'Zeroed post-CLR', mutated: true },
              { index: 1, label: 'Empty (P=0)', state: 'free', mutated: true },
              { index: 2, label: 'Empty (P=0)', state: 'free', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-controller',
            kind: 'BitfieldStrip',
            summary: 'Controller re-enabled (CC.EN=1b) after post-CLR state restoration',
            bitfieldUpdates: [
              { fieldId: 'cc-en', valueHex: '0x1', valueBin: '1', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-bar0-registers',
            kind: 'BitfieldStrip',
            summary: 'CSTS.NSSRO cleared (RWC) and CSTS.RDY=1b restored',
            visualOverride: {
              kind: 'BitfieldStrip',
              title: 'Controller Status (CSTS — BAR0 + 1Ch)',
              subtitle: 'Post-reset recovery complete: RDY=1b, NSSRO=0b, CFS=0b',
              bitWidth: 32,
              fields: [
                { id: 'csts-rsvd', name: 'RSVD', msb: 31, lsb: 7, valueHex: '0x0000000', description: 'Reserved (0h).' },
                { id: 'csts-st', name: 'ST', msb: 6, lsb: 6, valueHex: '0x0', valueBin: '0', description: 'Shutdown Type (0b).' },
                { id: 'csts-pp', name: 'PP', msb: 5, lsb: 5, valueHex: '0x0', valueBin: '0', description: 'Processing Paused (0b).' },
                { id: 'csts-nssro', name: 'NSSRO', msb: 4, lsb: 4, valueHex: '0x0', valueBin: '0', description: 'Cleared to 0b via RWC write.', mutated: true },
                { id: 'csts-shst', name: 'SHST', msb: 3, lsb: 2, valueHex: '0x0', valueBin: '00', description: 'Normal operation (00b).' },
                { id: 'csts-cfs', name: 'CFS', msb: 1, lsb: 1, valueHex: '0x0', valueBin: '0', description: 'Healthy (0b).' },
                { id: 'csts-rdy', name: 'RDY', msb: 0, lsb: 0, valueHex: '0x1', valueBin: '1', description: 'Ready=1b: Admin & recreated I/O queues operational.', mutated: true },
              ],
            },
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.7.2 & Section 3.7.4 (Post-CLR ACQ Phase Tag Requirement)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              { name: 'ACQ Phase Tag Zeroing', description: 'Host is required to initialize P=0b in every ACQ entry before setting CC.EN=1b after CLR.' },
            ],
            notes: 'Outstanding commands from before CLR cease processing once CSTS.RDY=0b or after FLR/NSSR; check §9.6 before retrying non-idempotent commands.',
            sourceCitation: 'nvme-base-2.4, Section 3.7.2 & 3.7.4, pp. 149-150',
          },
        ],
        sourceCitation: 'nvme-base-2.4, Section 3.7.2 & 3.7.4, pp. 149-150',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 3.6-3.7, pp. 139-151; nvme-pcie-transport, Section 3.3 & 3.8.5, pp. 11, 26-28; ocp-dssd-2.8, pp. 8, 212-215',
  },
];
