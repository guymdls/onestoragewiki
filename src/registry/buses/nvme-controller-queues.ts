import type { BusLink } from '../../schema/atlas';

export const buses: BusLink[] = [
  {
    id: 'bus-pcie-tl-to-bar0',
    fromEntityId: 'pcie-transaction-layer',
    toEntityId: 'nvme-bar0-registers',
    plane: 'control-admin',
    label: 'BAR0 MMIO Property & Doorbell Writes',
    protocolLayers: ['PCIe MWr/MRd TLP', 'BAR0/BAR1 MMIO', 'NVMe Controller Properties'],
    interconnectType: 'PCIe 6.0 Posted MMIO (BAR0 Doorbell)',
    bandwidth: '32-bit MWr TLP',
    lanesOrWidth: 'BAR0 + 1000h (4B Stride)',
    medium: 'serdes-lanes',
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
    interconnectType: 'PCIe 6.0 Type 0 Config ECAM (CfgRd0/Wr0)',
    bandwidth: '32-bit Non-Posted Cfg',
    lanesOrWidth: '4 KiB PCI/PCIe Cap Map',
    medium: 'on-die-crossbar',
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
    interconnectType: 'Controller Config & FLR/PERST# Wire',
    bandwidth: 'Hardware Control Signals',
    lanesOrWidth: 'BME/MSE · D0/D3 · IFLR',
    medium: 'on-die-crossbar',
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
    interconnectType: 'PCIe 6.0 BAR2/BAR4 Direct Memory Write',
    bandwidth: '32 GB/s',
    lanesOrWidth: 'x4 PAM4 Burst up to MPS',
    medium: 'serdes-lanes',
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
    interconnectType: 'Controller AXI4-Stream Command Pipe',
    bandwidth: '64 GB/s',
    lanesOrWidth: '512-bit Internal (64B SQE)',
    medium: 'on-die-crossbar',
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
    interconnectType: 'Controller Register & Doorbell Wake Bus',
    bandwidth: 'Single-Cycle Trigger',
    lanesOrWidth: '32-bit CC / 16-bit DBL',
    medium: 'on-die-crossbar',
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
    interconnectType: 'Pre-OS Boot Partition DMA Channel',
    bandwidth: '4 GB/s',
    lanesOrWidth: '4 KiB Chunk DMA (BPMBL)',
    medium: 'on-die-crossbar',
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
    interconnectType: 'PCIe 6.0 DMA MRd/CplD (SQE & PRP/SGL)',
    bandwidth: '32 GB/s',
    lanesOrWidth: '64B Admin SQE (PRP Only)',
    medium: 'serdes-lanes',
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
    interconnectType: 'PCIe 6.0 Posted MWr (16B CQE & MSI-X)',
    bandwidth: '16B CQE + Vector 0',
    lanesOrWidth: 'Coherent Write (RO=0b)',
    medium: 'serdes-lanes',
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
    interconnectType: 'Host DRAM Shadow Doorbell & EventIdx DMA',
    bandwidth: '32 GB/s Coherent',
    lanesOrWidth: '2 × 4 KiB Pages (PRP1/PRP2)',
    medium: 'memory-bus',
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
    interconnectType: 'Shadow Doorbell EventIdx Coalesce Pipe',
    bandwidth: 'Zero-VM-Exit Poll',
    lanesOrWidth: '16-bit Modular Tail/EventIdx',
    medium: 'software-ipc',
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
    interconnectType: 'PCIe 6.0 DMA MRd/CplD (SQE & PRP/SGL)',
    bandwidth: '32 GB/s',
    lanesOrWidth: '64B SQE / 4KiB Pages',
    medium: 'serdes-lanes',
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
    interconnectType: 'PCIe 6.0 Posted MWr (16B CQE & MSI-X)',
    bandwidth: '16B CQE + Vector',
    lanesOrWidth: 'Coherent Write (RO=0b)',
    medium: 'serdes-lanes',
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
    interconnectType: 'Controller IRQ Coalescing Aggregator',
    bandwidth: 'Per-Vector Counter/Timer',
    lanesOrWidth: '8-bit THR + 100µs TIME',
    medium: 'on-die-crossbar',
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
    interconnectType: 'PCIe 6.0 Posted MWr (16B CQE & MSI-X)',
    bandwidth: '1-DW Vector Trigger',
    lanesOrWidth: 'Up to 2,048 Vectors (BAR0)',
    medium: 'on-die-crossbar',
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
    interconnectType: 'Controller AXI4-Stream Command Pipe',
    bandwidth: '64 GB/s',
    lanesOrWidth: '512-bit Internal',
    medium: 'on-die-crossbar',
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
    interconnectType: 'PCIe 6.0 DMA MRd/CplD (SQE & PRP/SGL)',
    bandwidth: '32 GB/s – 128 GB/s',
    lanesOrWidth: '64B SQE / 4KiB Pages',
    medium: 'serdes-lanes',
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
    interconnectType: 'NVMe AEN & CDQ Event DMA Stream',
    bandwidth: 'Async Notice / Circular DMA',
    lanesOrWidth: '16B AER CQE / CDQ Entry',
    medium: 'on-die-crossbar',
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
  {
    id: 'bus-sriov-to-nvme-ctrl',
    fromEntityId: 'pcie-sriov-vf-array',
    toEntityId: 'nvme-controller',
    plane: 'control-admin',
    label: 'Primary PF0 & Secondary VF1..64 VQ/VI Controller Binding',
    protocolLayers: ['SR-IOV VF BAR0 Doorbells', 'NVMe Virt Mgmt (1Ch)', 'Secondary Ctrl List (CNS 15h)'],
    interconnectType: 'SR-IOV Secondary Controller VQ/VI Fabric',
    bandwidth: '64 GB/s',
    lanesOrWidth: 'PF0 + 64 Secondary Ctrls',
    medium: 'on-die-crossbar',
    summary:
      'Binds SR-IOV Physical Function 0 (Primary Controller) and Virtual Functions VF1..VF64 (Secondary Controllers) to dedicated Virtual Queue (VQ) and Virtual Interrupt (VI) slices inside the NVMe controller.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 5.3.6 (Opcode 1Ch), Section 5.2.14.3.2 (CNS 15h) & Section 8.2.7',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'Secondary Controller Entry (Identify CNS 15h, Figure 362)',
            size: '32 B / entry',
            description:
              'Reports SCID (01:00), PCID (03:02), SCS.OLS (Byte 04[0] Offline/Online), VFN (09:08 Virtual Function Number), NVQ (11:10), and NVI (13:12).',
          },
        ],
        notes:
          'PF0 assigns flexible VQ/VI resources via Virtualization Management (1Ch, ACT=8h) before VF FLR and transitioning each VF Secondary Controller Online (ACT=9h).',
        sourceCitation: 'nvme-base-2.4, Section 5.2.14.3.2 (p. 401), Section 5.3.6 (pp. 530-532) & Section 8.2.7 (pp. 750-754)',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 5.2.14.3.2 (p. 401), Section 5.3.6 (pp. 530-532) & Section 8.2.7 (pp. 750-754)',
  },
  {
    id: 'bus-iosq-to-arbiter',
    fromEntityId: 'nvme-io-sq',
    toEntityId: 'nvme-cmd-arbiter',
    plane: 'in-band-data',
    label: 'Urgent / High / Med / Low Candidate SQE Burst Fetch',
    protocolLayers: ['WRRUPC Service Classes', 'Feature 01h (AB / HPW / MPW / LPW)', '64B SQE'],
    interconnectType: 'Controller AXI4-Stream Command Pipe',
    bandwidth: '64 GB/s',
    lanesOrWidth: '512-bit Internal (AB=2^n)',
    medium: 'on-die-crossbar',
    summary:
      'Feeds candidate 64-byte I/O Submission Queue Entries (up to min(2^AB, remaining WRR credits) per queue, plus atomic Fused Compare+Write pairs) into the WRR + Urgent Priority command arbiter.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 3.4.4 (Figure 81) & Section 5.2.30.1.1 (Feature 01h)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'QPRIO & Arbitration Burst (AB)',
            bits: 'CDW11[2:1] / Feat 01h[2:0]',
            description:
              'Schedules Urgent (00b) strictly ahead of WRR High (01b) / Medium (10b) / Low (11b) rings while respecting 2^AB burst limits.',
          },
        ],
        notes: 'OCP NVMe-CFG-24 validates full throughput with AB=011b (8 commands) at QD 1024.',
        sourceCitation: 'nvme-base-2.4, Section 3.4.4 & 5.2.30.1.1, pp. 128-130, 486; ocp-dssd-2.8, p. 10',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 3.4.4 & 5.2.30.1.1, pp. 128-130, 486',
  },
  {
    id: 'bus-arbiter-to-prp-dma',
    fromEntityId: 'nvme-cmd-arbiter',
    toEntityId: 'nvme-prp-sgl-dma',
    plane: 'in-band-data',
    label: 'Winning Arbitrated SQE -> PRP/SGL DMA Descriptor Walker',
    protocolLayers: ['512-bit Command Pipe', 'SQE DPTR (PRP1/2 or SGL1)', 'MPTR'],
    interconnectType: 'Controller AXI4-Stream Command Pipe',
    bandwidth: '64 GB/s',
    lanesOrWidth: '512-bit Internal',
    medium: 'on-die-crossbar',
    summary:
      'Streams winning 64-byte SQEs selected by the RR / WRRUPC arbiter directly into the hardware PRP/SGL pointer parser and PCIe scatter-gather DMA engine.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 3.4.4 & Section 4.3 (PRP & SGL)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Arbitrated SQE DPTR / MPTR Dispatch',
            offset: 'SQE Bytes 39:16',
            size: '24 B',
            description:
              'Hands CDW0.PSDT, MPTR, and PRP1/PRP2 or 16B SGL1 descriptor to hardware DMA walkers for 64-bit PCIe MRd/MWr burst generation.',
          },
        ],
        notes: 'Decouples multi-queue priority arbitration from out-of-order PCIe split-transaction DMA execution.',
        sourceCitation: 'nvme-base-2.4, Section 3.4.4 & 4.3, pp. 128-130, 184-191',
      },
    ],
    sourceCitation: 'nvme-base-2.4, Section 3.4.4 & 4.3, pp. 128-130, 184-191',
  },
  {
    id: 'bus-sriov-pf-to-primary-ctrl',
    fromEntityId: 'pcie-sriov-vf-array',
    toEntityId: 'nvme-primary-controller',
    plane: 'control-admin',
    label: 'SR-IOV PF0 <-> NVMe Primary Controller Binding',
    protocolLayers: ['PCIe PF0 BAR0/MMIO', 'Identify CNS 14h / 15h', 'NVMe Virt Mgmt (1Ch)'],
    interconnectType: 'SR-IOV PF0 Primary Controller Control Fabric',
    bandwidth: '32 GB/s',
    lanesOrWidth: 'PF0 Type 0 BAR0 + Admin Q',
    medium: 'on-die-crossbar',
    summary:
      'Binds SR-IOV Physical Function 0 (PF0) MMIO/Admin queues to the NVMe Primary Controller for privileged operations, CNS 14h/15h discovery, and Virtualization Management.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 8.2.7.4 (SR-IOV) & Section 5.2.14.3.1 (CNS 14h)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'PF -> Primary Controller Rule',
            description:
              'In an NVM subsystem supporting both Virtualization Enhancements and SR-IOV, all SR-IOV PFs shall be primary controllers.',
          },
        ],
        notes: 'Disabling, resetting (CLR), or shutting down the PF primary controller implicitly transitions all associated VF secondary controllers Offline.',
        sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 8.2.7.3-8.2.7.4 (pp. 751-754) & Figure 22 (p. 37)',
      },
    ],
    sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 8.2.7.4 (pp. 753-754) & Figure 22 (p. 37)',
  },
  {
    id: 'bus-sriov-vf-to-secondary-ctrl',
    fromEntityId: 'pcie-sriov-vf-array',
    toEntityId: 'nvme-secondary-controller',
    plane: 'in-band-data',
    label: 'SR-IOV VF1..VFn <-> NVMe Secondary Controller Direct I/O',
    protocolLayers: ['VF BAR0 Doorbells', 'ARI Function RID', 'VF FLR (PXDC.IFLR)'],
    interconnectType: 'SR-IOV VF Secondary Controller Datapath',
    bandwidth: '32 GB/s – 128 GB/s',
    lanesOrWidth: 'Per-VF BAR0 + ARI RID',
    medium: 'on-die-crossbar',
    summary:
      'Maps each SR-IOV Virtual Function (VFN > 0 <= TotalVFs) directly onto its NVMe Secondary Controller so guest VM drivers ring VF BAR0 doorbells with zero VMM traps.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 5.2.14.3.2 (Figure 362 VFN) & Section 8.2.7.4',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'VFN (Virtual Function Number)',
            offset: 'SC Entry Bytes 09:08',
            size: '2 B',
            description: 'Binds each VF (1..TotalVFs) to its secondary controller SCID; VF FLR updates MSIXCAP.MXC.TS while Offline.',
          },
        ],
        notes: 'Clearing SR-IOV Control.VF MSE hides VF controller properties without resetting the secondary controller; clearing VF Enable transitions VFs Offline.',
        sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.2 (p. 401) & Section 8.2.7.3-8.2.7.4 (pp. 751-754)',
      },
    ],
    sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 8.2.7.4 (pp. 753-754); NVMe over PCIe Transport 1.4, Section 3.3',
  },
  {
    id: 'bus-primary-ctrl-to-virt-mgmt',
    fromEntityId: 'nvme-primary-controller',
    toEntityId: 'nvme-virt-mgmt-cmd',
    plane: 'control-admin',
    label: 'Primary Admin Queue -> Virtualization Management (1Ch)',
    protocolLayers: ['NVMe Admin SQE (Opcode 1Ch)', 'CDW10 (CNTLID/RT/ACT)', 'CDW11 (NR)'],
    interconnectType: 'Primary Controller Admin Command Pipe',
    bandwidth: '64B SQE / 16B CQE',
    lanesOrWidth: 'Admin QID 0 (OACS.VMS=1b)',
    medium: 'on-die-crossbar',
    summary:
      'Dispatches Virtualization Management Admin commands (Opcode 1Ch) submitted to the Primary Controller Admin Queue and returns CQE DW0.NRM and status codes.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 5.3.6 (Figures 587–590)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Opcode 1Ch / CDW10 / CDW11 / CQE DW0',
            description: 'Executes Primary Flexible Allocation (1h), Secondary Offline (7h), Secondary Assign (8h), and Secondary Online (9h) on primary controllers.',
          },
        ],
        notes: 'Only primary controllers with Identify Controller OACS[7] (VMS) set to 1b process Virtualization Management commands.',
        sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 5.3.6 (Figures 587-590, pp. 530-532)',
      },
    ],
    sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 5.3.6 (pp. 530-532)',
  },
  {
    id: 'bus-virt-mgmt-to-flex-vqvi',
    fromEntityId: 'nvme-virt-mgmt-cmd',
    toEntityId: 'nvme-flex-resources-vqvi',
    plane: 'control-admin',
    label: 'ACT=1h/7h/8h Flexible VQ/VI Pool Allocation & Reclamation',
    protocolLayers: ['CDW10.RT (VQ=000b / VI=001b)', 'CDW11.NR', 'CQE DW0.NRM'],
    interconnectType: 'Controller Resource Pool Allocator',
    bandwidth: 'Atomic Pool Update',
    lanesOrWidth: 'VQGRAN / VIGRAN Aligned',
    medium: 'on-die-crossbar',
    summary:
      'Mutates the Primary Controller Flexible VQ and VI resource pools in response to ACT=1h (Primary Alloc), ACT=8h (Secondary Assign), and ACT=7h (Secondary Offline reclaim).',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 5.3.6 & Section 8.2.7 (Figure 796)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'ACT=1h / 7h / 8h & Status 21h / 22h',
            description: 'Validates NR against VQFRT/VQFRSM (or VIFRT/VIFRSM) and available flexible resources, returning NRM in CQE DW0.',
          },
        ],
        notes: 'ACT=1h updates take effect after the next Controller Level Reset other than a Controller Reset and persist across power cycles.',
        sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 5.3.6 (pp. 530-532) & Section 8.2.7 (Figure 796, pp. 750-752)',
      },
    ],
    sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 5.3.6 (pp. 530-532) & Section 8.2.7 (pp. 750-752)',
  },
  {
    id: 'bus-virt-mgmt-to-secondary-ctrl',
    fromEntityId: 'nvme-virt-mgmt-cmd',
    toEntityId: 'nvme-secondary-controller',
    plane: 'control-admin',
    label: 'Secondary Controller Online (9h) / Offline (7h) State Transition',
    protocolLayers: ['Opcode 1Ch ACT=7h/9h', 'SCS.OLS (CNS 15h)', 'CSTS.CFS / CSTS.RDY'],
    interconnectType: 'Secondary Controller State Machine Control',
    bandwidth: 'State Transition Signal',
    lanesOrWidth: 'SCID State Gate (OLS)',
    medium: 'on-die-crossbar',
    summary:
      'Applies Virtualization Management ACT=7h (Secondary Offline, clearing flexible resources and asserting CSTS.CFS=1b) and ACT=9h (Secondary Online, enabling host CC.EN=1b).',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 5.3.6 & Section 8.2.7.3',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'SCS.OLS & Status 20h / 38h',
            description: 'ACT=9h transitions SCS.OLS 0b->1b once >=2 VQ and >=1 VI resources are assigned; invalid state transitions abort with status 20h.',
          },
        ],
        notes: 'Recommended flow runs VF FLR between ACT=8h resource assignment and ACT=9h Online transition.',
        sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 5.3.6 (pp. 530-532) & Section 8.2.7.3 (pp. 751-753)',
      },
    ],
    sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 5.3.6 (pp. 530-532) & Section 8.2.7.3 (pp. 751-753)',
  },
  {
    id: 'bus-primary-ctrl-to-flex-vqvi',
    fromEntityId: 'nvme-primary-controller',
    toEntityId: 'nvme-flex-resources-vqvi',
    plane: 'control-admin',
    label: 'Primary Controller Flexible Pool Ownership & CNS 14h Accounting',
    protocolLayers: ['Identify CNS 14h (VQFRT/VIFRT)', 'Private VQPRT/VIPRT', 'Primary VQRFAP/VIRFAP'],
    interconnectType: 'Controller Resource Pool Ownership Bus',
    bandwidth: 'Telemetry / Accounting',
    lanesOrWidth: '1 Primary -> 1 Pool Scope',
    medium: 'on-die-crossbar',
    summary:
      'Links the Primary Controller to its exclusively owned VQ and VI Private + Flexible Resource pools, exposing live VQFRT/VQRFA/VQRFAP and VIFRT/VIRFA/VIRFAP counts via CNS 14h.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 5.2.14.3.1 (Figure 360) & Section 8.2.7 (Figure 796)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Exclusive Primary Pool Ownership',
            description: 'Each Flexible Resource supports assignment and removal by exactly one primary controller and assignment to at most one controller at a time.',
          },
        ],
        notes: 'Primary controllers retain at least 2 Private VQ pairs and 1 Private VI (Vector 0) regardless of flexible pool assignments.',
        sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.1 (Figure 360, p. 400) & Section 8.2.7 (pp. 750-752)',
      },
    ],
    sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.1 (p. 400) & Section 8.2.7 (pp. 750-752)',
  },
  {
    id: 'bus-flex-vqvi-to-secondary-ctrl',
    fromEntityId: 'nvme-flex-resources-vqvi',
    toEntityId: 'nvme-secondary-controller',
    plane: 'control-admin',
    label: 'Assigned Contiguous VQ (SQ/CQ) & VI (MSI-X) Resource Slice',
    protocolLayers: ['VQ Resource (QID 0..NVQ-1)', 'VI Resource (Vec 0..NVI-1)', 'MSIXCAP.MXC.TS'],
    interconnectType: 'Secondary Controller VQ/VI Slice Binding',
    bandwidth: 'Dynamic Resource Slice',
    lanesOrWidth: 'NVQ QPs + NVI MSI-X Vecs',
    medium: 'on-die-crossbar',
    summary:
      'Binds contiguous zero-based VQ (SQ/CQ pairs) and VI (MSI-X interrupt vectors) Flexible Resource slices to an Offline Secondary Controller, updating CNS 15h NVQ/NVI and MSIXCAP.MXC.TS.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 8.2.7.1, 8.2.7.2 & Section 5.2.14.3.2 (Figure 362)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Contiguous Resource Assignment (NVQ / NVI)',
            description: 'Secondary controllers receive contiguous IDs starting at 0 with no gaps; requires >=2 VQs and >=1 VI (Vector 0) to go Online.',
          },
        ],
        notes: 'MSIXCAP.MXC.TS indicates the assigned VI count for the secondary controller and is updated only while Offline.',
        sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 8.2.7.1-8.2.7.2 (pp. 751-752) & Figure 362 (p. 401)',
      },
    ],
    sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 8.2.7.1-8.2.7.2 (pp. 751-752) & Figure 362 (p. 401)',
  },
  {
    id: 'bus-secondary-ctrl-to-nvme-ctrl',
    fromEntityId: 'nvme-secondary-controller',
    toEntityId: 'nvme-controller',
    plane: 'in-band-data',
    label: 'Online Secondary Controller Queue & DMA Engine Execution',
    protocolLayers: ['Tenant Admin/I/O SQ/CQ', 'WRR / RR Arbitration', 'PRP/SGL DMA Engine'],
    interconnectType: 'Controller AXI4-Stream Command Pipe',
    bandwidth: '32 GB/s – 128 GB/s',
    lanesOrWidth: 'Isolated VF Queue Slice',
    medium: 'on-die-crossbar',
    summary:
      'Connects Online VF Secondary Controller instances into the NVMe controller queue-fetch, command arbitration, PRP/SGL DMA, and CQE/MSI-X completion datapaths.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Rev 2.4',
        sectionRef: 'Section 8.2.7.3 & Section 8.2.7.4',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Online Secondary Controller Execution',
            description: 'When SCS.OLS=1b and host sets CC.EN=1b (CSTS.RDY=1b), the secondary controller operates as a full NVMe controller over its assigned VQ/VI resources.',
          },
        ],
        notes: 'Privileged subsystem-wide actions remain restricted to the primary controller per Section 3.10.',
        sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 3.10 & Section 8.2.7.3-8.2.7.4 (pp. 751-754)',
      },
    ],
    sourceCitation: 'NVM Express Base Specification, Rev 2.4, Section 8.2.7.3-8.2.7.4 (pp. 751-754)',
  },
  {
    id: 'bus-ctrl-to-eg',
    fromEntityId: 'nvme-controller',
    toEntityId: 'nvme-endurance-group',
    plane: 'control-admin',
    label: 'Endurance Group Config, FDP Enable (1Dh) & Logs 09h/20h–23h',
    protocolLayers: ['NVMe Admin Feature 1Dh/1Eh', 'Log Pages 09h / 20h–23h', 'CDW11.ENDGID'],
    interconnectType: 'Controller Logical Endurance Group Control',
    bandwidth: 'Admin Control Plane',
    lanesOrWidth: '16-bit ENDGID Scope',
    medium: 'on-die-crossbar',
    summary:
      'Logical control-plane association linking the NVMe controller to target Endurance Groups (CDW11.ENDGID) for Endurance Group Log 09h, FDP configuration/enablement (Feature 1Dh, Logs 20h–23h), and namespace capacity allocation.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.2.3, Section 5.2.13.1.10, Sections 5.2.13.1.29–32 & Section 5.2.30.1.21',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Set Features 1Dh (ENDGID / FDPCIDX / FDPE)',
            offset: 'CDW11 / CDW12',
            description: 'Enables or disables FDP on the target Endurance Group when zero namespaces exist in that Endurance Group.',
          },
          {
            name: 'Log Pages 09h & 20h–23h (LSI = ENDGID)',
            offset: 'CDW11[31:16]',
            description: 'Queries Endurance Group health/wear (09h) and FDP Configurations, RUH Usage, Statistics, and Events (20h–23h).',
          },
        ],
        notes: 'Logical association between controller Admin command processing and the Endurance Group storage model scope.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2.3 (pp. 82-84), Section 5.2.13.1.10, Sections 5.2.13.1.29-32 (pp. 292-297) & Section 5.2.30.1.21 (Figs. 499-500, p. 478)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.2.3 (pp. 82-84), Sections 5.2.13.1.29-32 (pp. 292-297) & Section 5.2.30.1.21 (p. 478)',
  },
  {
    id: 'bus-ctrl-to-ftl',
    fromEntityId: 'nvme-controller',
    toEntityId: 'ssd-ftl-engine',
    plane: 'control-admin',
    label: 'Controller Front-End <-> FTL Dispatch, PLP Ack & Media Telemetry',
    protocolLayers: ['NVMe Front-End FW', 'FTL I/O & Admin Control', 'SMART / Log C0h Counters'],
    interconnectType: 'SoC Front-End to FTL Control & Telemetry IPC',
    bandwidth: '64 GB/s Control/Meta',
    lanesOrWidth: 'FE <-> FTL Internal IPC',
    medium: 'on-die-crossbar',
    summary:
      'Logical-to-physical control and telemetry interface between the NVMe controller front-end and the SSD SoC FTL engine carrying command dispatch, PLP early-completion acks, FDP/sanitize/GC events, and media wear/ECC counters for SMART and OCP Log C0h.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Section 1.5, Section 7.3.1 & Section 9.1.3.1–9.1.3.3',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Front-End <-> FTL Dispatch & Telemetry',
            description: 'Bridges protocol-layer NVMe command/completion state machines with FTL L2P mapping, GC/wear-leveling, and ECC/SMART telemetry aggregation.',
          },
        ],
        notes: 'Also reports PLP-1 early write completion readiness and unrecovered media errors (SCT=02h SC=81h) back to controller CQE queues.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Section 1.5 (p. 27), Section 7.3.1 (p. 205) & Sections 9.1.3.1-9.1.3.3 (pp. 253-256); OCP DSSD v2.8, Section 4.8.6 (pp. 31-36)',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Section 1.5 (p. 27), Section 7.3.1 (p. 205) & Section 9.1.3 (pp. 253-256); NVMe Base 2.4, Section 3.2.1 (pp. 78-79); OCP DSSD v2.8, Section 4.8.6 (pp. 31-36)',
  },
  {
    id: 'bus-ctrl-to-crypto',
    fromEntityId: 'nvme-controller',
    toEntityId: 'crypto-xts-aes-engine',
    plane: 'security-crypto',
    label: 'Cryptographic Erase (Format SES=010b / Sanitize 100b) & Key Control',
    protocolLayers: ['Format NVM (80h SES=010b)', 'Sanitize Crypto Erase (84h)', 'MEK Zeroization'],
    interconnectType: 'Controller Security Key-Management Control Bus',
    bandwidth: 'Atomic MEK Zeroize',
    lanesOrWidth: '256-bit Keyslot Control',
    medium: 'on-die-crossbar',
    summary:
      'Delivers controller-initiated cryptographic erase key-zeroization commands (Format NVM SES=010b, Sanitize SANACT=100b) and keyslot selection to the inline AES-XTS-256 hardware encryption engine.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.2.11 (Format NVM SES=010b) & Section 8.1.27 (Sanitize Operations)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'SES=010b / SANACT=100b MEK Zeroization',
            description: 'Destroys media encryption keys in hardware keyslots so all encrypted user data becomes cryptographically unrecoverable.',
          },
        ],
        notes: 'OCP DSSD v2.8 NVMe-AD-5 and NVMe-AD-7 mandate Cryptographic Erase support.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.11 (pp. 206-209) & Section 8.1.27 (p. 707+); Inside Solid State Drives (2nd Ed.), Section 13.4 (pp. 486-487)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 5.2.11 (pp. 206-209) & Section 8.1.27 (p. 707+); Inside Solid State Drives (2nd Ed.), Section 13.4 (pp. 486-487)',
  },
  {
    id: 'bus-acq-to-msix',
    fromEntityId: 'nvme-admin-cq',
    toEntityId: 'pcie-msix-table',
    plane: 'control-admin',
    label: 'Admin CQ Vector 0 Uncoalesced MSI-X Trigger',
    protocolLayers: ['Admin CQ (QID 0)', 'MSI-X Vector 0 (Uncoalesced)', 'PCIe MWr TLP (RO=0)'],
    interconnectType: 'PCIe 6.0 Posted MWr (Admin Vector 0 MSI-X)',
    bandwidth: '1-DW Immediate Vector 0',
    lanesOrWidth: 'Interrupt Vector 0 (BAR0)',
    medium: 'on-die-crossbar',
    summary:
      'Triggers Interrupt Vector 0 in the BAR0 MSI-X Table immediately upon posting an Admin Completion Queue Entry (including AER completions), bypassing I/O interrupt coalescing.',
    specOverlays: [
      {
        specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
        sectionRef: 'Section 3.5 (Interrupts) & Section 3.8.4 (MSI-X)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Admin CQ Vector 0 (No Coalescing)',
            description: 'ACQ is implicitly bound to Interrupt Vector 0 and should not be delayed by Interrupt Coalescing (Feature 08h).',
          },
        ],
        notes: 'OCP PCI-15 requires Relaxed Ordering (RO=0b) on both CQE and MSI-X MWr TLPs.',
        sourceCitation:
          'NVMe over PCIe Transport Specification, Revision 1.4, Section 3.5 (p. 13) & Section 3.8.4 (pp. 24-25); NVM Express Base Specification, Revision 2.4, Section 3.1.4 & Section 4.2 (p. 144)',
      },
    ],
    sourceCitation:
      'NVMe over PCIe Transport Specification, Revision 1.4, Section 3.5 (p. 13) & Section 3.8.4 (pp. 24-25); NVMe Base 2.4, Section 3.1.4 & Section 4.2 (p. 144)',
  },
  {
    id: 'bus-ctrl-to-coalescing',
    fromEntityId: 'nvme-controller',
    toEntityId: 'nvme-msix-coalescing',
    plane: 'control-admin',
    label: 'Interrupt Coalescing Configuration (Features 08h / 09h)',
    protocolLayers: ['Set Features 08h (THR / TIME)', 'Set Features 09h (IV / CD)'],
    interconnectType: 'Controller Interrupt Configuration Bus',
    bandwidth: 'Admin Config Register',
    lanesOrWidth: 'THR/TIME + Per-Vector CD',
    medium: 'on-die-crossbar',
    summary:
      'Configures global Interrupt Coalescing thresholds (Feature 08h THR/TIME) and per-vector Coalescing Disable overrides (Feature 09h IV/CD) from the NVMe controller Admin engine.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.2.30.2.1 (Feature 08h) & Section 5.2.30.2.2 (Feature 09h)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Feature 08h (THR/TIME) & Feature 09h (IV/CD)',
            offset: 'CDW11',
            description: 'Sets global CQE aggregation count/timer and per-vector coalescing bypass.',
          },
        ],
        notes: 'Applied after Number of Queues (Feature 07h) and MSI-X Table programming.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Sections 5.2.30.2.1-5.2.30.2.2 (Figs. 543-544, p. 512); NVMe over PCIe Transport Specification, Revision 1.4, Section 3.5 (pp. 13-16)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Sections 5.2.30.2.1-5.2.30.2.2 (p. 512); NVMe PCIe Transport 1.4, Section 3.5 (pp. 13-16)',
  },
  {
    id: 'bus-bar0-to-cmb',
    fromEntityId: 'nvme-bar0-registers',
    toEntityId: 'nvme-cmb-pmr',
    plane: 'control-admin',
    label: 'BAR0 CMBMSC / PMRCTL Aperture Control & Status',
    protocolLayers: ['CMBLOC / CMBSZ / CMBMSC / CMBSTS', 'PMRCAP / PMRCTL / PMRSTS'],
    interconnectType: 'BAR0 Memory Aperture Control Register Bus',
    bandwidth: 'Register Control Signal',
    lanesOrWidth: 'BAR0+38h..60h & E00h..E18h',
    medium: 'on-die-crossbar',
    summary:
      'Propagates BAR0 property writes for CMB (CMBMSC.CRE/CMSE/CBA) and PMR (PMRCTL.EN) aperture reveal, address validation (CMBSTS.CBAI), readiness (PMRSTS.NRDY), and PMR write barriers.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.1.4 (38h–60h, E00h–E18h) & Sections 8.2.1 / 8.2.5',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'CMBMSC (50h) & PMRCTL (E04h)',
            offset: 'BAR0+50h / E04h',
            description: 'Controls TP4054 default-disabled CMB reveal/enable and PMR enable/barrier readiness.',
          },
        ],
        notes: 'OCP DSSD v2.8 NVMe-CFG-11 mandates TP4054 disabled-by-default compliance.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.1.4 (Figs. 54-55, 58-64, pp. 71-77) & Sections 8.2.1 (p. 738) & 8.2.5; OCP DSSD v2.8, Section 4.3 NVMe-CFG-11 (p. 9)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.1.4 (pp. 71-77) & Sections 8.2.1 (p. 738), 8.2.5; OCP DSSD v2.8, p. 9',
  },
  {
    id: 'bus-bar0-to-subsystem',
    fromEntityId: 'nvme-bar0-registers',
    toEntityId: 'nvme-subsystem',
    plane: 'mutation-fault',
    label: 'NSSR (4E564D65h) Subsystem-Wide Reset Trigger',
    protocolLayers: ['BAR0+20h NSSR.NSSRC', 'NVM Subsystem Reset', 'CSTS.NSSRO'],
    interconnectType: 'Subsystem Reset Control Wire',
    bandwidth: 'Hardware Reset Signal',
    lanesOrWidth: '32-bit Magic 4E564D65h',
    medium: 'on-die-crossbar',
    summary:
      'Propagates an NVM Subsystem Reset triggered by writing 4E564D65h ("NVMe") to NSSR.NSSRC (BAR0+20h), resetting all controllers, ports, and PMRs across the NVM subsystem and asserting CSTS.NSSRO=1b.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.1.4 (NSSR 20h) & Section 3.7.1 (NVM Subsystem Reset)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'NSSR.NSSRC -> CSTS.NSSRO',
            offset: 'BAR0+20h -> BAR0+1Ch[4]',
            value: '4E564D65h',
            description: 'Resets the entire NVM subsystem and transitions PCIe links through LTSSM Detect.',
          },
        ],
        notes: 'Mandatory on PCIe enterprise SSDs per OCP DSSD v2.8 NVMeR-1.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.1.4 (NSSR 20h) & Section 3.7.1 (pp. 120-122); NVMe over PCIe Transport Specification, Revision 1.4, Section 3.3.2 (p. 11)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.7.1 (pp. 120-122); NVMe PCIe Transport 1.4, Section 3.3.2 (p. 11); OCP DSSD v2.8, p. 8',
  },
  {
    id: 'bus-ctrl-to-fw-slot',
    fromEntityId: 'nvme-controller',
    toEntityId: 'ocp-firmware-boot-slot',
    plane: 'control-admin',
    label: 'Firmware Image Download (11h) / Commit (10h) & Log 03h / PEL 0Dh',
    protocolLayers: ['FW Image Download (11h)', 'FW Commit (10h CA=0..3)', 'Log 03h / PEL 0Dh Event 02h'],
    interconnectType: 'Controller Firmware Update & Slot Control Pipe',
    bandwidth: 'Admin FW Transfer / Hitless',
    lanesOrWidth: '2–7 Redundant Slots · MTFA <= 1s',
    medium: 'on-die-crossbar',
    summary:
      'Dispatches Admin Firmware Image Download (11h) and Firmware Commit (10h, CA=000b..011b including hitless activation) commands to dual/multi-slot firmware management and reports active/next slots via Log 03h and Persistent Event Log 0Dh Event 02h.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.2.9 (FW Commit), Section 5.2.10 (FW Image Download), Section 5.2.13.1.4 (Log 03h) & Section 5.2.13.1.14.2.2 (PEL Event 02h)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'FW Image Download (11h) / FW Commit (10h)',
            offset: 'CDW10 (CA[5:3] / FS[2:0])',
            description: 'Downloads firmware chunks and commits with CA=000b..011b (011b hitless immediate activation without reset).',
          },
          {
            name: 'Log 03h (AFI/FRS1..7) & PEL 0Dh Event 02h',
            description: 'Reports active/next firmware slot revisions and records firmware commit history.',
          },
        ],
        notes: 'OCP DSSD v2.8 FWUP-3..13/30/32 enforce >=2 redundant R/W slots, hitless CA=011b within MTFA <= 1.0 s, and SVN anti-rollback (SC=13h).',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.9 (pp. 202-205), Section 5.2.10 (pp. 205-206), Section 5.2.13.1.4 & Section 5.2.13.1.14.2.2 (Fig. 238, p. 251); OCP DSSD v2.8, Sections 4.8.4, 4.11 & 18.2.2 (pp. 29, 158-162, 275)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Sections 5.2.9-5.2.10 (pp. 202-206), Section 5.2.13.1.4 & Section 5.2.13.1.14.2.2 (Fig. 238, p. 251); OCP DSSD v2.8, Sections 4.8.4, 4.11 & 18.2.2 (pp. 29, 158-162, 275)',
  },
];
