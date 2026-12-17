import type { BusLink } from '../../schema/atlas';

export const buses: BusLink[] = [
  {
    id: 'bus-pcie-tl-to-bar0',
    fromEntityId: 'pcie-transaction-layer',
    toEntityId: 'nvme-bar0-registers',
    plane: 'control-admin',
    label: 'BAR0 MMIO Property & Doorbell Writes',
    protocolLayers: ['PCIe MWr/MRd TLP', 'BAR0/BAR1 MMIO', 'NVMe Controller Properties'],
    summary:
      'Routes uncacheable PCIe Memory Read/Write TLPs targeting MLBAR/MUBAR (BAR0/BAR1) controller properties (00h..E18h) and SQyTDBL/CQyHDBL doorbells (1000h+).',
    specOverlays: [
      {
        specName: 'NVMe over PCIe Transport Specification, Rev 1.4',
        sectionRef: 'Section 3.1.2 & Section 3.8.1.10–3.8.1.11',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'MLBAR / MUBAR (BAR0/BAR1)',
            offset: 'PCI Cfg 10h..17h',
            access: 'RW',
            description: '64-bit non-prefetchable MMIO base address mapping NVMe Controller Properties.',
          },
          {
            name: 'SQyTDBL / CQyHDBL',
            offset: 'BAR0 + 1000h+',
            bits: '15:0',
            access: 'RW',
            description: '32-bit doorbell writes separated by (4 << CAP.DSTRD) bytes; host reads return vendor-specific values.',
          },
        ],
        notes: 'Host accesses must use native property width or aligned 32-bit accesses; locked accesses and multi-register spanning accesses are unsupported.',
        sourceCitation: 'nvme-pcie-transport, Section 3.1.2 & 3.8.1.10-11, pp. 9-11, 19',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8 / v2.7',
        sectionRef: 'Section 4.3 NVMe-CFG-9/10 & Section 5 PCI-36/43',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'PCI-36 (BAR0/BAR1 Accesses)',
            offset: 'BAR0/BAR1',
            description: 'Aligned 2B, 4B, and 8B (single-register) accesses succeed without FW hang; invalid accesses return UR or CA.',
          },
        ],
        notes: 'Doorbells must align to 4096B boundary with CAP.DSTRD=0h.',
        sourceCitation: 'ocp-dssd-2.8, pp. 9, 214-215 (NVMe-CFG-9/10, PCI-36, PCI-43); ocp-dssd-2.7, pp. 8, 174',
      },
    ],
    sourceCitation: 'nvme-pcie-transport, Section 3.1.2, pp. 9-11; nvme-base-2.4, Section 3.1.4, pp. 78-80',
  },
  {
    id: 'bus-pcie-cfg-to-nvme-cfg',
    fromEntityId: 'pcie-config-space',
    toEntityId: 'nvme-pcie-config-space',
    plane: 'control-admin',
    label: 'NVMe PCIe Transport 1.4 Header, MSICAP/PXCAP & FLR',
    protocolLayers: ['PCIe CfgRd/CfgWr0', 'Type 0 Header', 'PXCAP / MSIXCAP / AERCAP'],
    summary:
      'Binds generic PCIe Type 0 configuration space transactions to NVMe-specific PCI Header, PMCAP, MSICAP/MSIXCAP, PXCAP (FLR), AERCAP, and TDISP structures.',
    specOverlays: [
      {
        specName: 'NVMe over PCIe Transport Specification, Rev 1.4',
        sectionRef: 'Section 3.1.1 Figure 3 & Section 3.8',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'CC (Class Code)',
            offset: '09h..0Bh',
            value: 'BCC=01h, SCC=08h, PI=02h/03h',
            description: 'Mass Storage (01h), NVM (08h), NVMe I/O (02h) or Administrative (03h) controller.',
          },
          {
            name: 'PXCAP.PXDCAP.FLRC',
            offset: 'PXCAP+4h',
            bits: '28',
            value: '1b',
            description: 'Function Level Reset Capability mandatory for all NVMe PCIe controllers.',
          },
        ],
        notes: 'Supports single interrupt until I/O Queue count is negotiated via Set Features 07h.',
        sourceCitation: 'nvme-pcie-transport, Section 3.1.1 & 3.8, pp. 9, 16-38',
      },
    ],
    sourceCitation: 'nvme-pcie-transport, Section 3.1.1 & 3.8, pp. 9, 16-38',
  },
  {
    id: 'bus-nvme-cfg-to-ctrl',
    fromEntityId: 'nvme-pcie-config-space',
    toEntityId: 'nvme-controller',
    plane: 'control-admin',
    label: 'Bus Master Enable, PM D0/D3 & FLR Reset Control',
    protocolLayers: ['PCI CMD.BME/MSE', 'PMCS.PS', 'PXDC.IFLR / Conventional Reset'],
    summary:
      'Delivers Bus Master Enable (CMD.BME), Memory Space Enable (CMD.MSE), PCI PM D0/D3hot state transitions, and Function Level Reset / PERST# signals to the controller.',
    specOverlays: [
      {
        specName: 'NVMe over PCIe Transport Specification, Rev 1.4',
        sectionRef: 'Section 3.3.1, 3.6 & 3.8.1.2 / 3.8.2.3 / 3.8.5.4',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'CMD.BME / CMD.MSE', offset: '04h', bits: '2, 1', access: 'RW', description: 'Enables controller DMA bus mastering and BAR0/BAR1 MMIO decoding.' },
          { name: 'PMCS.PS / NSFRST', offset: 'PMCAP+4h', bits: '1:0, 3', access: 'RW / RO', description: 'D0 (00b) <-> D3hot (11b) transitions with No_Soft_Reset=1b.' },
          { name: 'PXDC.IFLR', offset: 'PXCAP+8h', bits: '15', access: 'RW', description: 'Initiate Function Level Reset triggering Controller Level Reset.' },
        ],
        notes: 'In D3hot, configuration space remains accessible while BAR MMIO and interrupts are blocked.',
        sourceCitation: 'nvme-pcie-transport, Section 3.3.1, 3.6, 3.8.1-3.8.5, pp. 11, 16-28',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8 / v2.7',
        sectionRef: 'Section 5 PCI-5, PCI-6, PCI-19, PCI-30, PCI-33, PCI-39',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'PCI-5 / PCI-39', offset: 'PERST# / Hot Reset', description: 'Hardware reset executes even if firmware is hung; non-fundamental resets preserve bus/MCTP EID (PCI-30).' },
        ],
        notes: 'PERST# maps to TCG Hardware Reset rather than Power Cycle (PCI-33).',
        sourceCitation: 'ocp-dssd-2.8, pp. 212-215 (PCI-5/6/19/30/33/39); ocp-dssd-2.7, pp. 172-175',
      },
    ],
    sourceCitation: 'nvme-pcie-transport, Section 3.3.1 & 3.8, pp. 11, 17-28; ocp-dssd-2.8, pp. 212-215',
  },
  {
    id: 'bus-pcie-tl-to-cmb',
    fromEntityId: 'pcie-transaction-layer',
    toEntityId: 'nvme-cmb-pmr',
    plane: 'in-band-data',
    label: 'PCIe BAR Direct SQE / PRP / PMR Memory Writes',
    protocolLayers: ['PCIe MWr/MRd TLP', 'CMB / PMR BAR2..BAR5'],
    summary:
      'Streams host-initiated PCIe Memory Write/Read TLPs directly into Controller Memory Buffer (CMB) SQ/PRP/Data regions or Persistent Memory Region (PMR) BAR apertures.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 8.2.1 (CMB) & Section 8.2.5 (PMR)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          { name: 'CMBLOC.BIR / CMBLOC.OFST', offset: 'BAR0+38h', bits: '2:0, 31:12', description: 'Identifies PCI BAR and offset hosting CMB; must support burst TLPs up to MPS.' },
          { name: 'PMRCAP.BIR / PMRCTL.EN', offset: 'BAR0+E00h / E04h', description: 'Identifies PMR BAR and enables PMR PCIe memory reads/writes once PMRSTS.NRDY=0b.' },
        ],
        notes: 'Host must flush all CMB writes before writing SQyTDBL without Relaxed Ordering.',
        sourceCitation: 'nvme-base-2.4, Section 8.2.1 & 8.2.5, pp. 768-772',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 8.2.1 & 8.2.5, pp. 768-772',
  },
  {
    id: 'bus-cmb-to-iosq',
    fromEntityId: 'nvme-cmb-pmr',
    toEntityId: 'nvme-io-sq',
    plane: 'in-band-data',
    label: 'CMB-Resident I/O Submission Queue Fetch',
    protocolLayers: ['Controller Internal SRAM/DRAM', 'NVMe SQE'],
    summary:
      'Reads 64-byte I/O Submission Queue Entries directly from controller-resident CMB memory (when CMBSZ.SQS=1b and CMBMSC.CMSE=1b) without PCIe upstream MRd round trips.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 3.1.4 (CMBSZ/CMBMSC) & Section 8.2.1',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          { name: 'CMBSZ.SQS', offset: 'BAR0+3Ch', bits: '0', value: '1b', description: 'Enables placement of Admin and I/O SQs inside CMB controller address space.' },
          { name: 'CMBLOC.CQPDS / CQMMS', offset: 'BAR0+38h', bits: '4, 3', description: 'Governs physical contiguity and mixed host/CMB memory restrictions for CMB queues.' },
        ],
        notes: 'Violations of CMB queue placement rules abort Create I/O SQ with Invalid Use of Controller Memory Buffer (12h).',
        sourceCitation: 'nvme-base-2.4, Section 3.1.4, 5.3.2 & 8.2.1, pp. 93-95, 556, 768-769',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 8.2.1, pp. 768-769',
  },
  {
    id: 'bus-bar0-to-ctrl',
    fromEntityId: 'nvme-bar0-registers',
    toEntityId: 'nvme-controller',
    plane: 'control-admin',
    label: 'CC.EN / SHN / NSSR / SQxTDBL Trigger Signals',
    protocolLayers: ['BAR0 Property Decode', 'Reset / Shutdown / Doorbell Triggers'],
    summary:
      'Propagates BAR0 property writes (CC.EN enable/reset, CC.SHN/NSSD shutdown, NSSR reset, AQA/ASQ/ACQ config, and SQxTDBL/CQxHDBL updates) to controller state machines.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 3.1.4 & Section 3.5–3.7',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'CC.EN -> CSTS.RDY', offset: '14h -> 1Ch', bits: '0', description: '0->1 enables controller within CAP.TO/CRTO; 1->0 executes Controller Reset.' },
          { name: 'CC.SHN / NSSD.NSSC', offset: '14h / 64h', description: 'Initiates controller or NVM subsystem shutdown (CSTS.SHST 00b->01b->10b).' },
          { name: 'NSSR.NSSRC', offset: '20h', value: '4E564D65h', description: 'Initiates NVM Subsystem Reset (sets CSTS.NSSRO=1b).' },
        ],
        notes: 'Writing SQyTDBL triggers queue arbitration and SQE fetch; writing CQyHDBL retires CQE slots and de-asserts pin/MSI IRQ.',
        sourceCitation: 'nvme-base-2.4, Section 3.1.4, 3.6, 3.7, pp. 85-92; nvme-pcie-transport, Section 3.1.2, pp. 10-11',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 3.1.4, pp. 85-92; nvme-pcie-transport, Section 3.1.2, pp. 10-11',
  },
  {
    id: 'bus-bar0-to-boot',
    fromEntityId: 'nvme-bar0-registers',
    toEntityId: 'nvme-boot-partition',
    plane: 'control-admin',
    label: 'BPRSEL -> BPMBL Boot Partition DMA Read',
    protocolLayers: ['BAR0 BPINFO/BPRSEL/BPMBL', 'Pre-OS DMA Engine'],
    summary:
      'Triggers pre-OS Boot Partition read operations upon host write to BPRSEL (44h), copying 4 KiB-indexed boot data to host BPMBL (48h) and updating BPINFO.BRS (40h).',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 3.1.4 (40h-48h) & Section 8.1.3.1',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          { name: 'BPRSEL (BPID/BPROF/BPRSZ)', offset: 'BAR0+44h', bits: '31, 29:10, 9:0', access: 'RW', description: 'Selects BP0/BP1, 4 KiB offset, and 4 KiB transfer size.' },
          { name: 'BPMBL.BMBBA', offset: 'BAR0+48h', bits: '63:12', access: 'RW', description: '4 KiB-aligned destination physical address in host RAM.' },
          { name: 'BPINFO.BRS', offset: 'BAR0+40h', bits: '25:24', access: 'RO', description: '01b In Progress -> 10b Completed / 11b Error.' },
        ],
        notes: 'Operates independently of CC.EN and Admin/I/O queues whenever subsystem power is applied.',
        sourceCitation: 'nvme-base-2.4, Section 3.1.4 & 8.1.3.1, Figures 49-51, 679, pp. 95-96, 612-613',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 8.1.3.1, pp. 612-613',
  },
  {
    id: 'bus-ctrl-to-asq',
    fromEntityId: 'nvme-controller',
    toEntityId: 'nvme-admin-sq',
    plane: 'control-admin',
    label: 'Admin SQE Fetch (64B Command)',
    protocolLayers: ['PCIe MRd TLP', 'NVMe Admin SQE (64B)'],
    summary:
      'Controller fetches 64-byte Admin Submission Queue Entries from ASQ.ASQB (host DRAM or CMB) when SQ0TDBL advances past internal ASQ Head.',
    specOverlays: [
      {
        specName: 'NVMe over PCIe Transport Specification, Rev 1.4',
        sectionRef: 'Section 3.4.1 Command Processing & Figure 8',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'Admin SQE', size: '64 B', description: 'CDW0 (PSDT=00b PRP only), NSID, MPTR, PRP1, PRP2, CDW10..CDW15.' },
        ],
        notes: 'OCP NVMe-CFG-22 prohibits the controller from writing to any SQ memory.',
        sourceCitation: 'nvme-pcie-transport, Section 3.4.1, pp. 12-13; nvme-base-2.4, Section 4.1.1, pp. 165-168',
      },
    ],
    sourceCitation: 'nvme-pcie-transport, Section 3.4.1, pp. 12-13; nvme-base-2.4, Section 4.1.1, pp. 165-168',
  },
  {
    id: 'bus-ctrl-to-acq',
    fromEntityId: 'nvme-controller',
    toEntityId: 'nvme-admin-cq',
    plane: 'control-admin',
    label: 'Admin CQE Post (16B Completion + Phase)',
    protocolLayers: ['PCIe MWr TLP (RO=0)', 'NVMe Admin CQE (16B)'],
    summary:
      'Controller DMA-writes 16-byte Admin Completion Queue Entries to ACQ.ACQB with updated ASQ Head (SQHD), CID, Status, and inverted Phase Tag (P).',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 4.2.1–4.2.4',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'Admin CQE', size: '16 B', description: 'DW0/DW1 command specific, DW2 (SQID=0, SQHD), DW3 (CID, P, Status).' },
        ],
        notes: 'Phase Tag bit must be updated in the final write if CQE is written in multiple transactions; ACQ interrupts (Vector 0) are not coalesced.',
        sourceCitation: 'nvme-base-2.4, Section 4.2.1-4.2.4, pp. 170-172; ocp-dssd-2.8, pp. 10, 212 (NVMe-CFG-23, PCI-15)',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 4.2.1-4.2.4, pp. 170-172',
  },
  {
    id: 'bus-dram-to-shadow-db',
    fromEntityId: 'host-dram-memory',
    toEntityId: 'nvme-shadow-doorbell',
    plane: 'control-admin',
    label: 'Host Shadow Doorbell & EventIdx DMA Sync',
    protocolLayers: ['Host Memory Coherent Write', 'PCIe MRd/MWr (Shadow/EventIdx)'],
    summary:
      'Host writes SQ Tail / CQ Head values to the page-aligned Shadow Doorbell buffer (PRP1) in DRAM while the controller updates/reads EventIdx (PRP2) via DMA.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 5.3.5 Doorbell Buffer Config & Annex B.5',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          { name: 'Shadow Doorbell Buffer (PRP1)', offset: '2y*(4<<DSTRD) / (2y+1)*(4<<DSTRD)', size: '4 B / entry', description: 'Host-written shadow tail/head values.' },
          { name: 'EventIdx Buffer (PRP2)', offset: '2y*(4<<DSTRD) / (2y+1)*(4<<DSTRD)', size: '4 B / entry', description: 'Controller-written doorbell threshold index.' },
        ],
        notes: 'Avoids MMIO VM exits on para-virtualized/emulated PCIe controllers.',
        sourceCitation: 'nvme-base-2.4, Section 5.3.5 & Annex B.5, pp. 558-559, 864',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 5.3.5 & Annex B.5, pp. 558-559, 864',
  },
  {
    id: 'bus-shadow-db-to-iosq',
    fromEntityId: 'nvme-shadow-doorbell',
    toEntityId: 'nvme-io-sq',
    plane: 'control-admin',
    label: 'EventIdx Coalesced SQ Tail Update',
    protocolLayers: ['Shadow Doorbell Algorithm', 'SQyTDBL Fallback'],
    summary:
      'Propagates coalesced SQ Tail pointer updates to the active I/O SQ; MMIO SQyTDBL is only written when (New - EventIdx) mod QD <= (New - Old) mod QD.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Annex B.5.1–B.5.2 Shadow Doorbell Update Algorithm',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          { name: 'Modular Threshold Check', description: 'X = (New - EventIdx) mod QD; Y = (New - Old) mod QD; write MMIO doorbell if X <= Y.' },
        ],
        notes: 'Controller may poll Shadow Doorbell and advance EventIdx proactively before MMIO write.',
        sourceCitation: 'nvme-base-2.4, Annex B.5, p. 864',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Annex B.5, p. 864',
  },
  {
    id: 'bus-ctrl-to-iosq',
    fromEntityId: 'nvme-controller',
    toEntityId: 'nvme-io-sq',
    plane: 'in-band-data',
    label: 'I/O SQE Arbitrated Fetch (RR / WRR)',
    protocolLayers: ['PCIe MRd TLP', 'SQ Arbitration (RR / WRRUPC)', 'NVMe I/O SQE (64B)'],
    summary:
      'Controller arbitration engine selects candidate I/O SQs (Round Robin or Weighted Round Robin with Urgent Priority Class) and DMA-fetches 64-byte SQEs.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 3.4.4 Command Arbitration & Section 5.3.2',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'CC.AMS / Create IOSQ QPRIO', offset: 'BAR0+14h [13:11] / CDW11 [2:1]', description: 'Selects RR or WRRUPC (Urgent > High > Medium > Low with Arbitration Burst).' },
        ],
        notes: 'OCP NVMe-CFG-1 requires Round-Robin default and WRRUPC support; NVMe-CFG-24 benchmarks RAB=3 (8 cmds) @ QD 1024.',
        sourceCitation: 'nvme-base-2.4, Section 3.4.4 & 5.3.2, pp. 555-556; ocp-dssd-2.8, pp. 8-10',
      },
    ],
    sourceCitation: 'nvme-pcie-transport, Section 3.4.1, pp. 12-13; ocp-dssd-2.8, pp. 8-10',
  },
  {
    id: 'bus-ctrl-to-iocq',
    fromEntityId: 'nvme-controller',
    toEntityId: 'nvme-io-cq',
    plane: 'in-band-data',
    label: 'I/O CQE Post & Phase Tag Inversion',
    protocolLayers: ['PCIe MWr TLP (RO=0)', 'NVMe I/O CQE (16B)'],
    summary:
      'Posts 16-byte I/O Completion Queue Entries to the CQID bound to the originating I/O SQ, updating SQHD, SQID, CID, Status, and inverting Phase Tag (P) on wrap.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 4.2.1–4.2.4 & Section 3.3.1',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'I/O CQE (DW0..DW3)', size: '16 B', description: 'DW2.SQID + DW3.CID identify completed I/O across N:1 shared CQs; DW3.P signals new entry.' },
        ],
        notes: 'OCP PCI-15 forbids Relaxed Ordering on CQE MWr TLPs so data DMA MWr TLPs are always visible before the CQE.',
        sourceCitation: 'nvme-base-2.4, Section 4.2, pp. 170-172; ocp-dssd-2.8, p. 212 (PCI-15)',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 4.2, pp. 170-172; ocp-dssd-2.8, p. 212',
  },
  {
    id: 'bus-iocq-to-coalescing',
    fromEntityId: 'nvme-io-cq',
    toEntityId: 'nvme-msix-coalescing',
    plane: 'control-admin',
    label: 'CQE Aggregation Timer (TIME) & Threshold (THR)',
    protocolLayers: ['Interrupt Coalescing (Feat 08h/09h)', 'Per-Vector Aggregation'],
    summary:
      'Tracks newly posted I/O CQEs with IEN=1b against per-vector Aggregation Threshold (THR) and Aggregation Time (TIME, 100 us units) unless CD=1b or error CQE.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 5.2.30.2.1 (Feature 08h) & 5.2.30.2.2 (Feature 09h)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'THR / TIME', offset: 'Feature 08h CDW11', bits: '7:0 / 15:8', description: 'Signals vector interrupt once THR+1 CQEs accumulate or TIME * 100 us expires.' },
          { name: 'CD (Coalescing Disable)', offset: 'Feature 09h CDW11', bits: '16', description: 'Per-vector bypass of coalescing settings.' },
        ],
        notes: 'CQyHDBL updates indicate active host processing and may restart the coalescing timer/threshold.',
        sourceCitation: 'nvme-base-2.4, Section 5.2.30.2.1-5.2.30.2.2, pp. 540-541; nvme-pcie-transport, Section 3.5, pp. 13-14',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 5.2.30.2.1, pp. 540-541; nvme-pcie-transport, Section 3.5, pp. 13-14',
  },
  {
    id: 'bus-coalescing-to-msix',
    fromEntityId: 'nvme-msix-coalescing',
    toEntityId: 'pcie-msix-table',
    plane: 'control-admin',
    label: 'Vector Interrupt Trigger (MSI-X / INTMS Masked)',
    protocolLayers: ['MSI-X Table Lookup (BAR0)', 'PCIe MWr TLP (RO=0)'],
    summary:
      'Issues a 64-bit MSI-X Memory Write TLP (or pin/MSI assertion gated by INTMS/INTMC) using the CQ Interrupt Vector (IV) entry in the BAR0 MSI-X Table.',
    specOverlays: [
      {
        specName: 'NVMe over PCIe Transport Specification, Rev 1.4',
        sectionRef: 'Section 3.5.1–3.5.2 & Section 3.8.4',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'MSIXCAP (MXC / MTAB / MPBA)', offset: 'MSIXCAP+2h..Bh', description: 'Up to 2,048 MSI-X vectors; per-vector Mask bit & Pending Bit Array (PBA).' },
        ],
        notes: 'OCP PCI-9/PCI-10 mandate MSI-X support with MSI-X table in BAR0; PCI-15 clears Relaxed Ordering on MSI/MSI-X writes.',
        sourceCitation: 'nvme-pcie-transport, Section 3.5 & 3.8.4, pp. 13-16, 24-25; ocp-dssd-2.8, p. 212',
      },
    ],
    sourceCitation: 'nvme-pcie-transport, Section 3.5 & 3.8.4, pp. 13-16, 24-25',
  },
  {
    id: 'bus-ctrl-to-prp-dma',
    fromEntityId: 'nvme-controller',
    toEntityId: 'nvme-prp-sgl-dma',
    plane: 'in-band-data',
    label: 'Host Data Buffer PRP/SGL DMA Transfer',
    protocolLayers: ['NVMe DPTR/MPTR', 'PRP List / SGL Segment Walk'],
    summary:
      'Dispatches SQE Data Pointer (PRP1/PRP2 or SGL1) and Metadata Pointer (MPTR) descriptors to the controller DMA parser for host payload scatter/gather.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 4.1.1 & Section 4.3',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'CDW0.PSDT', offset: 'SQE 03:00', bits: '15:14', description: '00b=PRPs, 01b=SGL + contiguous MPTR, 10b=SGL + MPTR SGL segment.' },
        ],
        notes: 'Controller validates PRP offset alignment (error 13h) and SGL descriptor types/lengths (errors 0Dh-11h) prior to DMA.',
        sourceCitation: 'nvme-base-2.4, Section 4.1.1 & 4.3, pp. 165-168, 174, 184-191',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 4.3, pp. 184-191',
  },
  {
    id: 'bus-prp-dma-to-pcie-tl',
    fromEntityId: 'nvme-prp-sgl-dma',
    toEntityId: 'pcie-transaction-layer',
    plane: 'in-band-data',
    label: 'Controller-Initiated PCIe MRd/MWr Data TLPs',
    protocolLayers: ['PCIe 64-bit MRd/MWr TLP', 'PXDC.MPS / ERO'],
    summary:
      'Emits 64-bit PCIe Memory Read (host-to-controller Write payload / PRP List / SGL Segment) and Memory Write (controller-to-host Read payload) TLPs up to PXDC.MPS.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8 / v2.7',
        sectionRef: 'Section 5 PCI-1, PCI-14, PCI-16, PCI-24, PCI-40',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'PCI-1 / PCI-24', offset: 'PXDC.MPS / DMA', description: 'MPS >= 512B; uniform full 64-bit DMA address space; ERO=1b allowed on data DMAs (PCI-16).' },
          { name: 'PCI-40', offset: 'PRP MWr TLPs', description: 'Support TLP writes to PRP memory addresses with 64B alignment and 64B granularity.' },
        ],
        notes: 'Non-posted MRd TLPs consume PCIe Extended Tags (PXDC.ETFE) and are tracked against Completion Timeout.',
        sourceCitation: 'ocp-dssd-2.8, pp. 212-215 (PCI-1, PCI-14, PCI-16, PCI-24, PCI-40); ocp-dssd-2.7, pp. 172-175',
      },
    ],
    sourceCitation: 'ocp-dssd-2.8, pp. 212-215; nvme-pcie-transport, Section 3.4.1 & 3.8.5, pp. 12, 26-30',
  },
  {
    id: 'bus-ctrl-to-aer-cdq',
    fromEntityId: 'nvme-controller',
    toEntityId: 'nvme-aer-cdq',
    plane: 'oob-management',
    label: 'Async Event Notification & CDQ Entry Push',
    protocolLayers: ['NVMe AER (Opcode 0Ch)', 'CDQ (Opcode 07h / Feat 21h)', 'DSSD AENs'],
    summary:
      'Delivers Asynchronous Event Notifications (SMART, Error, Namespace, FDP, Firmware, OCP DSSD C1h/Media Ready) and pushes circular CDQ entries with CDQP toggle.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 5.2.2 (AER) & Section 8.1.7 (CDQ)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          { name: 'AER DW0 (AET/AEI/LID)', offset: 'ACQ CQE DW0', bits: '23:0', description: 'Identifies async event type, info code, and log page to read with RAE=0b.' },
          { name: 'CDQ Tail Pointer Trigger', offset: 'Feature 21h', description: 'Fires One-Shot AEN (AEI=00h/01h) when CDQ tail reaches TPT or CDQ becomes full.' },
        ],
        notes: 'OCP NVMe-AD-24 mandates >= 4 outstanding AERs; DSSD-AEN-1/2 use Vendor-Specific AET=111b.',
        sourceCitation: 'nvme-base-2.4, Section 5.2.2 & 8.1.7, pp. 210-217, 638-640; ocp-dssd-2.8, pp. 12-16',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 5.2.2 & 8.1.7, pp. 210-217, 638-640; ocp-dssd-2.8, pp. 12-16',
  },
];
