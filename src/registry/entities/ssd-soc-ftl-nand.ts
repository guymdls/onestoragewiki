import type { Entity } from '../../schema/atlas';

export const entities: Entity[] = [
  {
    id: 'ssd-soc-platform',
    name: 'SSD Controller SoC & 3D NAND Media',
    shortLabel: 'SSD SoC & NAND',
    category: 'soc-root',
    planeTags: [
      'in-band-data',
      'control-admin',
      'oob-management',
      'security-crypto',
      'mutation-fault',
    ],
    parentId: null,
    zoneColor: '#0F766E',
    iconType: 'circuit-board',
    summary:
      'Complete internal SSD hardware/firmware data path from PCIe front-end through FTL/LDPC to 3D NAND dies.',
    layoutTier: 3,
    layerKind: 'physical-chassis',
    elevationTier: 0,
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'Flash Channels', value: '2400 MT/s · 8–16 Ch ONFI 5.1' },
      { label: 'SoC Interconnect', value: '512-bit AXI4 / NoC (64 GB/s)' },
      { label: 'Buffer & Hold-Up', value: 'LPDDR5-6400 MPECC + 35V PLP' },
      { label: 'Reliability Target', value: 'UBER < 1e-18 · QC-LDPC + XOR' },
    ],
    metrics: [
      {
        label: 'SoC Crossbar BW',
        shortLabel: '64 GB/s NoC',
        value: '64 GB/s (512-bit AXI4 NoC)',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Sustained bandwidth Bcont = Σ((Nd,i − ni)·Bd) scales across 8–16 parallel ONFI/Toggle channels',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Ch. 1 Sec. 1.5-1.6 (pp. 26-32), Ch. 7 Sec. 7.3 (pp. 203-205)',
      },
      {
        label: 'UBER Target',
        shortLabel: 'UBER <1e-18',
        value: '< 1e-18 (< 1 sector / 10^18 bits)',
        category: 'reliability',
        highlight: true,
        benchmarkNote: 'OCP UBER-1 target achieved via QC-LDPC soft-decode + superpage XOR parity + HFIFO/MPECC',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 7.1 UBER-1 (p. 219)',
      },
      {
        label: 'Lifetime Formula',
        shortLabel: 'OP & WAF Life',
        value: 'PEC×(1+OP)/(365×DWPD×WAF)',
        category: 'endurance',
        benchmarkNote: 'OP = (PBA − LBA) / LBA; balances reserved flash over-provisioning against write amplification',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Ch. 1 Sec. 1.5 (pp. 20-32), Ch. 9 Sec. 9.1.4 (pp. 262-263)',
      },
    ],
    deepDetails:
      'The SSD Controller SoC bridges the NVMe over PCIe host interface to Nc parallel 8-bit/16-bit Toggle or ONFI DDR flash channels (each hosting Nd NAND dies). Actual sustained controller bandwidth degrades from ideal Sum(Nd,i * Bd) as dies become busy with reads, writes, read-retries, and garbage collection: Bcont(PE, T, RD, WAF) = Sum((Nd,i - ni(PE, T, RD, WAF)) * Bd). Internal end-to-end data-path protection guards every stage using Host FIFO (HFIFO) SRAM parity, DRAM Memory Protection ECC (MPECC), LFSR data scrambling seeded by LBA, inline AES-XTS-256 encryption, systematic BCH/LDPC ECC + NAND FIFO CRC, and superpage-level XOR RAID parity. Drive lifetime is governed by PEC * (1 + OP) / (365 * DWPD * WA * Rcompress), balancing overprovisioning OP = (PBA - LBA) / LBA against ECC coding rate and write amplification (WA).',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Ch. 1 (Sec. 1.2, 1.5-1.6), Ch. 7 (Sec. 7.3), Ch. 9 (Sec. 9.1)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Nc / Nd Channel-Die Topology',
            size: 'Nc channels x Nd dies',
            description:
              'Parallel flash channels (8-bit/16-bit DDR) interleaving command/data transfers across multiple dies per channel to hide tPROG (~200 us) latency.',
          },
          {
            name: 'OP (Overprovisioning Factor)',
            value: '(PBA - LBA) / LBA',
            description:
              'Physical flash capacity reserved above advertised LBA space to sustain GC, bad-block replacement (<2% OBB), superpage parity, and lower WA.',
          },
          {
            name: 'HFIFO / MPECC / NAND-CRC',
            description:
              'Three-domain internal data-path protection across Host FIFO SRAM, DRAM buffers/metadata, and NAND FIFO codewords.',
          },
        ],
        notes:
          'Controller bandwidth scales with channel count Nc and DDR frequency once die interleaving overlaps page program/read array busy intervals.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 1 pp. 20-32, Ch. 7 pp. 203-204, Ch. 9 Sec. 9.1.3-9.1.4 pp. 250-263',
      },
      {
        specName: 'OCP Datacenter NVMe SSD v2.8',
        sectionRef: 'Sec. 4.8.6, Sec. 7.1, Sec. 7.8',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'UBER-1 Target',
            value: '< 1 sector / 10^18 bits',
            description:
              'Uncorrectable Bit Error Rate requirement across NAND ECC, read-retry, and superpage XOR parity recovery.',
          },
          {
            name: 'PLP-1 Holdup Guarantee',
            value: '100% acknowledged data/meta',
            description:
              'All acknowledged host writes and FTL metadata in DRAM/SRAM must flush safely to non-volatile NAND on abrupt power loss.',
          },
        ],
        notes:
          'OCP DSSD v2.8 binds physical SSD SoC endurance, PLP margin, and ECC recovery telemetry into Log C0h.',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.8.6 pp. 31-36, Sec. 7.1 p. 219, Sec. 7.8 p. 225',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Ch. 1 Sec. 1.2 & 1.5-1.6 (pp. 20-32) and Ch. 9 Sec. 9.1 (pp. 250-263)',
  },
  {
    id: 'ssd-host-frontend',
    name: 'Host Front-End (HFE) TLP/NVMe Command & DMA Bridge',
    shortLabel: 'Host Front-End',
    category: 'frontend-hardware',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'ssd-soc-platform',
    zoneColor: '#0284C7',
    iconType: 'cpu',
    summary:
      'Hardware PRP/SGL scatter-gather DMA walker, T10 DIF/DIX strip/insert pipeline, and HFIFO parity-protected SoC ingress FIFO.',
    deepDetails:
      'Hardware front-end bridge sitting between the NVMe/PCIe controller queue logic and the internal 512-bit SoC AXI4/NoC crossbar. Walks multi-page PRP1/PRP2 lists and chained SGL Data Block/Segment descriptors autonomously at wire speed, validates or strips/inserts 8B/16B/64B T10 DIF/DIX Protection Information (Guard CRC-16/CRC-64, Application Tag, Reference/Storage Tag), and stages 512-bit payload beats in on-die Host FIFO (HFIFO) SRAM. Prior to entering HFIFO, hardware appends HFIFO SRAM parity and DRAM Memory Protection ECC (MPECC) check bits so end-to-end internal datapath corruption is caught and logged in OCP SMART-8 (Log C0h Bytes 79:72).',
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'DMA Walker', value: 'HW PRP1/PRP2 & Chained SGL' },
      { label: 'Ingress Rate', value: '32–64 GB/s Line-Rate FIFO' },
      { label: 'Integrity Pipe', value: 'T10 DIF/DIX + HFIFO Parity' },
      { label: 'Queue Contexts', value: 'Up to 64K SQ/CQ Descriptors' },
    ],
    metrics: [
      {
        label: 'Ingress Rate',
        shortLabel: '32–64 GB/s FE',
        value: '32–64 GB/s line-rate HFIFO',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Wire-speed hardware PRP/SGL scatter-gather walker feeding 512-bit AXI4 crossbar',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 1.5 (p. 27) & Sec. 9.1.3.8 (pp. 258-259)',
      },
      {
        label: 'Inline Integrity',
        shortLabel: 'DIF + Parity',
        value: 'T10 DIF/DIX + HFIFO SRAM Parity',
        category: 'reliability',
        benchmarkNote: 'Appends HFIFO parity + MPECC on ingress; internal errors logged in OCP SMART-8 (Log C0h 79:72)',
        sourceCitation: 'OCP DSSD v2.8 Sec. 4.8.6 SMART-8 (p. 32); NVMe NVM Command Set 1.3 Sec. 5.3.1 (pp. 130-132)',
      },
    ],
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'Host Front-End (HFE) DMA Walker & HFIFO Ingress Ring',
      subtitle: 'Hardware PRP/SGL scatter-gather, T10 DIF verify/strip, and HFIFO parity + MPECC append',
      capacity: 8,
      circular: true,
      pointers: [
        { id: 'hfe-dma-head', label: 'DMA Ingress', index: 0, color: '#0284C7' },
        { id: 'hfe-axi-tail', label: 'AXI4 Drain', index: 4, color: '#0D9488' },
      ],
      slots: [
        {
          index: 0,
          id: 'hfe-slot-0',
          label: 'PRP1/PRP2 Walk',
          hex: 'CID:0x01A4',
          state: 'active',
          meta: '4 KiB Page Scatter-Gather MRd/CplD',
        },
        {
          index: 1,
          id: 'hfe-slot-1',
          label: 'SGL Seg Chain',
          hex: 'CID:0x01A5',
          state: 'queued',
          meta: '64 KiB Data Block Descriptor Burst',
        },
        {
          index: 2,
          id: 'hfe-slot-2',
          label: 'T10 DIF Check',
          hex: 'CRC16:OK',
          state: 'active',
          meta: 'Guard + Ref Tag Verified (PRCHK=111b)',
        },
        {
          index: 3,
          id: 'hfe-slot-3',
          label: 'HFIFO + MPECC',
          hex: 'PAR:VALID',
          state: 'queued',
          meta: 'HFIFO SRAM Parity + MPECC Appended',
        },
        {
          index: 4,
          id: 'hfe-slot-4',
          label: 'AXI4 Master Out',
          hex: '512b BEAT',
          state: 'completed',
          meta: 'HFIFO Parity Checked -> AXI4 Crossbar',
        },
        {
          index: 5,
          id: 'hfe-slot-5',
          label: 'CQE + MSI-X',
          hex: '16B CQE',
          state: 'completed',
          meta: 'Posted MWr Completion + Phase Flip',
        },
        {
          index: 6,
          id: 'hfe-slot-6',
          label: 'Free HFIFO Slot',
          hex: 'CRED:OK',
          state: 'free',
          meta: 'Available 4 KiB Ingress SRAM Credit',
        },
        {
          index: 7,
          id: 'hfe-slot-7',
          label: 'Free HFIFO Slot',
          hex: 'CRED:OK',
          state: 'free',
          meta: 'Available 4 KiB Ingress SRAM Credit',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 1.5 (Fig. 1.9), Sec. 9.1.3.1 & Sec. 9.1.3.8 (Fig. 9.3)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'HFIFO Parity & MPECC Generator',
            description:
              'Appends HFIFO SRAM parity and DRAM MPECC check bits on ingress before buffering host writes; verifies HFIFO parity on egress.',
          },
          {
            name: 'Host Interface Command Queue',
            description:
              'Hardware DMA front-end buffers incoming host payloads and dispatches decoded NVMe requests to FE/FTL schedulers.',
          },
        ],
        notes:
          'Separates wire-speed scatter-gather DMA and T10 PI checking from FTL logical-to-physical translation.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 1.5 pp. 26-27, Sec. 9.1.3.1 pp. 253-254, Sec. 9.1.3.8 pp. 258-259',
      },
      {
        specName: 'NVMe NVM Command Set 1.3 & OCP DSSD v2.8',
        sectionRef: 'NVM Cmd Set 1.3 Sec. 5.3.1; OCP DSSD v2.8 Sec. 4.8.6 SMART-8',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'PRACT / PRCHK T10 PI Pipeline',
            value: '16b / 32b / 64b Guard + Tag',
            description:
              'Inline T10 DIF/DIX Guard CRC and Reference/Storage Tag verification or strip/insert at line rate.',
          },
          {
            name: 'SMART-8 Internal SRAM/DRAM E2E Count',
            offset: 'Log C0h Bytes 79:72',
            size: '8 B',
            description:
              'Records internal HFIFO SRAM parity and DRAM MPECC detected/corrected bit errors.',
          },
        ],
        notes: 'Failed T10 Protection Information aborts with status code 81h before FTL allocation.',
        sourceCitation:
          'NVMe NVM Command Set 1.3 Sec. 5.3.1 (pp. 130-132); OCP DSSD v2.8 Sec. 4.8.6 (p. 32)',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 1.5 (p. 27) & Sec. 9.1.3.8 (pp. 258-259); NVMe NVM Command Set 1.3 Sec. 5.3.1 (pp. 130-132)',
  },
  {
    id: 'ssd-axi-noc-crossbar',
    name: '512-bit Coherent AXI4 / NoC SoC Interconnect Matrix',
    shortLabel: 'AXI4 / NoC Matrix',
    category: 'soc-interconnect',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'ssd-soc-platform',
    zoneColor: '#0D9488',
    iconType: 'network',
    summary:
      'Non-blocking 512-bit multi-master AXI4/NoC crossbar linking HFE, LPDDR5 DRAM, AES-XTS Crypto, LDPC ECC, and ONFI Channels with QoS arbitration.',
    deepDetails:
      'Central on-die 512-bit AXI4 / Network-on-Chip (NoC) switching fabric delivering 64 GB/s sustained internal bandwidth across concurrent read, write, metadata, and background GC streams. Arbitrates multi-master transactions from Host Front-End DMA, FE/FTL/BE Firmware Cores, Inline AES-XTS-256/512 Crypto, and QC-LDPC Decoders toward LPDDR5-6400 DRAM controllers and 8–16 ONFI/Toggle NAND channel FIFOs. Multi-tier QoS weights prioritize host read completions and emergency PLP DRAM-to-NAND flushes ahead of background garbage collection and wear-leveling traffic while preserving end-to-end parity/MPECC across every hop.',
    visualArchetype: 'switch-fabric',
    specs: [
      { label: 'Fabric Width', value: '512-bit @ 1.0 GHz (64 GB/s)' },
      { label: 'Topology', value: 'Non-Blocking Multi-Master NoC' },
      { label: 'QoS Priority', value: 'Host Read & PLP > Host Wr > GC' },
      { label: 'Data Integrity', value: 'AXI Parity + Passthrough MPECC' },
    ],
    metrics: [
      {
        label: 'SoC Crossbar BW',
        shortLabel: '64 GB/s NoC',
        value: '64 GB/s (512-bit @ 1.0 GHz AXI4)',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'QoS prioritizes Host Read & PLP flush above Host Write and background GC copy',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 1.5 (pp. 26-27) & Sec. 9.1.3.8 (pp. 258-259)',
      },
      {
        label: 'Beat Width',
        shortLabel: '512b (64B)',
        value: '64 B (= 1 SQE / 1 LPDDR5 burst)',
        category: 'efficiency',
        benchmarkNote: 'Preserves end-to-end AXI parity and passthrough MPECC across all internal hops',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.8 Fig. 9.3 (pp. 258-259)',
      },
    ],
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: '512-bit SoC AXI4 / NoC Crossbar Arbitration Matrix',
      subtitle: 'Masters (Rows: HFE, FW Cores, Crypto, LDPC) × Targets (Cols: LPDDR5, AES-XTS, LDPC, ONFI NFIFO)',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'qos-urgent', label: 'QoS Urgent (Read / PLP)', color: '#0284C7' },
        { state: 'qos-active', label: 'Active 512b Burst', color: '#059669' },
        { state: 'qos-meta', label: 'FTL Metadata MPECC', color: '#0D9488' },
        { state: 'idle-link', label: 'Crosspoint Idle', color: '#475569' },
      ],
      cells: [
        {
          id: 'noc-m0-s0',
          row: 0,
          col: 0,
          label: 'HFE->DRAM',
          hex: '32 GB/s',
          state: 'qos-active',
          tooltip: 'HFE DMA writing MPECC-tagged host write pages to LPDDR5 buffer',
        },
        {
          id: 'noc-m0-s1',
          row: 0,
          col: 1,
          label: 'HFE->XTS',
          hex: 'BYPASS',
          state: 'idle-link',
          tooltip: 'Direct write-through crypto path (standby while DRAM coalescing active)',
        },
        {
          id: 'noc-m0-s2',
          row: 0,
          col: 2,
          label: 'HFE<-LDPC',
          hex: 'READ',
          state: 'qos-urgent',
          tooltip: 'Urgent QoS host read completion returning from LDPC/XTS to HFE',
        },
        {
          id: 'noc-m0-s3',
          row: 0,
          col: 3,
          label: 'HFE--ONFI',
          hex: 'ISOL',
          state: 'idle-link',
          tooltip: 'Isolated: all flash traffic traverses XTS & LDPC stages',
        },
        {
          id: 'noc-m1-s0',
          row: 1,
          col: 0,
          label: 'CPU<->DRAM',
          hex: 'L2P/MPECC',
          state: 'qos-meta',
          tooltip: 'FE/FTL/BE cores accessing MPECC-protected L2P cache & journal in LPDDR5',
        },
        {
          id: 'noc-m1-s1',
          row: 1,
          col: 1,
          label: 'CPU->XTS',
          hex: 'KEYTAG',
          state: 'qos-meta',
          tooltip: 'Descriptor keyslot/KPIOTAG control tagging',
        },
        {
          id: 'noc-m1-s2',
          row: 1,
          col: 2,
          label: 'CPU->LDPC',
          hex: 'RRL/LLR',
          state: 'qos-meta',
          tooltip: 'Soft-decode LLR & superpage XOR recovery control CSRs',
        },
        {
          id: 'noc-m1-s3',
          row: 1,
          col: 3,
          label: 'CPU->ONFI',
          hex: 'TCQ DISP',
          state: 'qos-active',
          tooltip: 'Back-End core dispatching per-die TCQ descriptors to ONFI channels',
        },
        {
          id: 'noc-m2-s0',
          row: 2,
          col: 0,
          label: 'DRAM->XTS',
          hex: '32 GB/s',
          state: 'qos-active',
          tooltip: 'Coalesced superpage draining from LPDDR5 into inline AES-XTS-256/512',
        },
        {
          id: 'noc-m2-s1',
          row: 2,
          col: 1,
          label: 'XTS SELF',
          hex: 'LOOP',
          state: 'idle-link',
          tooltip: 'Internal keystream pipeline',
        },
        {
          id: 'noc-m2-s2',
          row: 2,
          col: 2,
          label: 'XTS<->LDPC',
          hex: '32 GB/s',
          state: 'qos-active',
          tooltip: 'Encrypted 512b beats streaming directly into systematic QC-LDPC encoder',
        },
        {
          id: 'noc-m2-s3',
          row: 2,
          col: 3,
          label: 'XTS--ONFI',
          hex: 'ISOL',
          state: 'idle-link',
          tooltip: 'Ciphertext always framed by LDPC + CRC prior to ONFI bus',
        },
        {
          id: 'noc-m3-s0',
          row: 3,
          col: 0,
          label: 'LDPC->DRAM',
          hex: 'GC/XOR',
          state: 'qos-meta',
          tooltip: 'Decoded GC relocation & XOR parity reconstruction buffer access',
        },
        {
          id: 'noc-m3-s1',
          row: 3,
          col: 1,
          label: 'LDPC->XTS',
          hex: 'DECRYPT',
          state: 'qos-urgent',
          tooltip: 'ECC-corrected read codewords streaming into AES-XTS decryption',
        },
        {
          id: 'noc-m3-s2',
          row: 3,
          col: 2,
          label: 'XOR RAID',
          hex: 'PARITY',
          state: 'qos-meta',
          tooltip: 'On-die superpage XOR parity accumulator slice',
        },
        {
          id: 'noc-m3-s3',
          row: 3,
          col: 3,
          label: 'LDPC<->ONFI',
          hex: '25.6 GB/s',
          state: 'qos-urgent',
          tooltip: 'CRC-checked codewords streaming between LDPC codec and 8/16-Ch NFIFOs',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 1.5, Sec. 7.3.1 & Sec. 9.1.3.8 (Fig. 9.3 Internal Data Paths)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Three Protected SoC Data Paths',
            description:
              'Concurrently routes (1) host write path (HFIFO -> DRAM -> ECC -> NFIFO), (2) host read path (NFIFO -> ECC -> DRAM/HFIFO), and (3) FTL metadata path (Processors <-> MPECC DRAM).',
          },
          {
            name: 'QoS Multi-Master Arbitration',
            description:
              'Prevents background GC copy traffic or slow read-retry channels from head-of-line blocking foreground host reads and PLP emergency flushes.',
          },
        ],
        notes:
          '512-bit (64B) beat width matches PCIe 6.0 / NVMe SQE size (64B) and LPDDR5 burst length.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 1.5 pp. 26-27, Sec. 7.3.1 p. 205, Sec. 9.1.3.8 pp. 258-259',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 1.5 (pp. 26-27) & Sec. 9.1.3.8 (pp. 258-259); OCP DSSD v2.8 Sec. 4.8.6 SMART-8 (p. 32)',
  },
  {
    id: 'ssd-embedded-cores',
    name: 'SSD Multi-Core Firmware Processors (FE/FTL/BE)',
    shortLabel: 'FE/FTL/BE Cores',
    category: 'processor-unit',
    planeTags: ['in-band-data', 'control-admin', 'oob-management', 'mutation-fault'],
    parentId: 'ssd-soc-platform',
    zoneColor: '#0284C7',
    iconType: 'cpu',
    summary:
      'Embedded ARM/RISC-V cores executing NVMe front-end parsing, FTL translation, and NAND channel scheduling.',
    visualArchetype: 'cpu-socket',
    specs: [
      { label: 'Core Partition', value: 'Multi-Core ARM/RISC-V (FE/FTL/BE)' },
      { label: 'Queue Hierarchy', value: 'Host CQ -> Per-Die TCQ' },
      { label: 'Hang Watchdog', value: '< 2.0 s Timeout (CRASH-5)' },
      { label: 'Local Memory', value: 'TCM SRAM + MPECC DRAM' },
    ],
    metrics: [
      {
        label: 'CRASH-5 Watchdog',
        shortLabel: 'WDT < 2.0 s',
        value: '< 2.0 s HW/FW hang timeout',
        category: 'reliability',
        highlight: true,
        benchmarkNote: 'Mandatory OCP CRASH-5 watchdog detects CPU/controller hang while keeping Admin/C1h logs readable',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 7.4 CRASH-2/5 (p. 223)',
      },
      {
        label: 'Queue Scheduling',
        shortLabel: 'Per-Die TCQ',
        value: 'Host CQ → per-die Target CQ',
        category: 'efficiency',
        benchmarkNote: 'Two-level FE/BE queuing minimizes die-busy head-of-line collisions across flash channels',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 7.3.1 (p. 205)',
      },
    ],
    deepDetails:
      'Embedded firmware processors partition controller work across Front-End (FE) host command queue (CQ) scheduling, Flash Translation Layer (FTL) L2P/GC/wear-leveling execution, and Back-End (BE) per-die Target Command Queue (TCQ) dispatch. By maintaining a small dedicated TCQ per NAND die below the shared host CQ, the BE scheduler reduces die-busy collisions across channels. Under OCP DSSD v2.8 CRASH-5, a hardware/firmware watchdog timer (< 2 s timeout) guards against CPU/controller hangs, while Boot Sequence Debug Class (05h) records FTL Load Complete (0001h), FTL Rebuild Started (0002h), FTL Rebuild Complete (0003h), and Main FW Boot Complete (0000h).',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'SoC Firmware Processor & TCQ Scheduler Control Register',
      subtitle: 'FE/FTL/BE core dispatch, TCQ arbitration, and CRASH-5 watchdog status',
      bitWidth: 32,
      fields: [
        {
          id: 'core-fe-state',
          name: 'FE_SQ_SCHED',
          msb: 31,
          lsb: 28,
          valueHex: '0x3',
          valueBin: '0011',
          description:
            'Front-End NVMe SQ/CQ parser state (active fetching 64B SQEs into Host CQ).',
          enumOptions: [
            { label: 'Idle', value: 'idle', hex: '0x0' },
            { label: 'Init/Boot', value: 'init', hex: '0x1' },
            { label: 'Active I/O', value: 'active', hex: '0x3' },
            { label: 'Hang/Panic', value: 'panic', hex: '0xF' },
          ],
        },
        {
          id: 'core-ftl-state',
          name: 'FTL_REBUILD_ST',
          msb: 27,
          lsb: 24,
          valueHex: '0x0',
          valueBin: '0000',
          description:
            'OCP DSSD Boot Sequence Class 05h state: 0000h Main Boot Complete, 0001h FTL Load, 0002h Rebuild Started, 0003h Rebuild Complete.',
          enumOptions: [
            { label: '0000h Main Boot Complete', value: 'main-complete', hex: '0x0' },
            { label: '0001h FTL Load Complete', value: 'ftl-loaded', hex: '0x1' },
            { label: '0002h FTL Rebuild Started', value: 'ftl-rebuilding', hex: '0x2' },
            { label: '0003h FTL Rebuild Complete', value: 'ftl-rebuilt', hex: '0x3' },
          ],
        },
        {
          id: 'core-be-tcq-depth',
          name: 'BE_TCQ_ACTIVE',
          msb: 23,
          lsb: 16,
          valueHex: '0x20',
          description:
            'Active Target Command Queue (TCQ) entries queued across per-die back-end schedulers.',
        },
        {
          id: 'core-rrl-policy',
          name: 'RRL_LEVEL',
          msb: 15,
          lsb: 12,
          valueHex: '0x0',
          description:
            'NVMe 2.4 Read Recovery Level (RRLS) limiting read-retry/soft-LDPC escalation for latency-sensitive reads.',
        },
        {
          id: 'core-wdt-armed',
          name: 'WDT_ARMED',
          msb: 11,
          lsb: 11,
          valueHex: '0x1',
          valueBin: '1',
          description:
            'OCP DSSD CRASH-5 watchdog timer enabled with timeout < 2 seconds.',
        },
        {
          id: 'core-wdt-ms',
          name: 'WDT_REMAIN_MS',
          msb: 10,
          lsb: 0,
          valueHex: '0x7D0',
          description:
            'Remaining watchdog countdown (2000 ms max per OCP DSSD CRASH-5).',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 1.5, Sec. 7.3.1, Sec. 9.1.3',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Host CQ -> Per-Die TCQ',
            description:
              'Two-level queuing hierarchy: shared Host Command Queue feeds per-die Target Command Queues (TCQs) to maximize parallel die utilization.',
          },
          {
            name: 'Firmware Processor MPECC Bus',
            description:
              'Metadata read/written between firmware processors and DRAM is protected end-to-end by Memory Protection ECC (MPECC).',
          },
        ],
        notes:
          'Separating FE/FTL/BE firmware execution prevents host-interface parsing stalls from starving back-end die interleaving.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 1.5 pp. 26-27, Sec. 7.3.1 p. 205, Sec. 9.1.3 pp. 253-259',
      },
      {
        specName: 'OCP Datacenter NVMe SSD v2.8',
        sectionRef: 'Sec. 7.4 (CRASH-5), Sec. 4.9.15.2.6, Sec. 4.15.3.4 (EVTDEF-2)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'CRASH-5 Watchdog Timer',
            value: '< 2 seconds',
            description:
              'Mandatory HW/FW hang detection mechanism; CPU/Controller Hang fault injection maps to EVTDEF-2 (00h).',
          },
          {
            name: 'Boot Sequence Debug Class (05h)',
            value: '0000h..0003h',
            description:
              'Telemetry event codes tracking FTL load from NVM and journal-based FTL rebuild completion.',
          },
        ],
        notes:
          'On FW crash/assert (non-controller failure), Admin commands and failure logs (C1h/Telemetry) must remain readable (CRASH-2).',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8, Sec. 7.4 p. 223, Sec. 4.15.3.4 p. 76',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 7.3.1 (p. 205) & Sec. 9.1.3 (pp. 253-259); OCP DSSD v2.8 Sec. 7.4 (p. 223)',
  },
  {
    id: 'ssd-dram-write-buffer',
    name: 'Controller DRAM Buffer & On-Die SRAM',
    shortLabel: 'DRAM Write Buffer',
    category: 'memory-hardware',
    planeTags: ['in-band-data', 'security-crypto', 'mutation-fault'],
    parentId: 'ssd-soc-platform',
    zoneColor: '#0891B2',
    iconType: 'memory-stick',
    summary:
      'Holds coalesced host write buffers, L2P mapping cache, and volatile metadata protected by PLP capacitors.',
    visualArchetype: 'dram-dimm',
    specs: [
      { label: 'DRAM Interface', value: 'LPDDR5-6400 64b Dual-Ch' },
      { label: 'L2P Ratio', value: '1 GiB DRAM / 1 TiB NAND' },
      { label: 'Error Protection', value: 'HFIFO Parity + Inline MPECC' },
      { label: 'Hold-Up Flush', value: '100% PLP Acknowledged Data' },
    ],
    metrics: [
      {
        label: 'DRAM:NAND Ratio',
        shortLabel: '1GB/TB DRAM',
        value: '1 GiB / 1 TiB @ 4 KiB IU',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'Caches full 4B/4K L2P table + coalesced write buffers; larger DRAM cuts read L2P miss latency',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 7.3 Tables 7.2-7.3 (pp. 208-209)',
      },
      {
        label: 'MPECC',
        shortLabel: 'Inline MPECC',
        value: 'Inline SECDED (OCP SMART-8)',
        category: 'reliability',
        highlight: true,
        benchmarkNote: 'Protects buffered host writes and FTL L2P metadata; errors tracked in Log C0h Bytes 79:72',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.8 (pp. 258-259); OCP DSSD v2.8 SMART-8 (p. 32)',
      },
      {
        label: 'PLP Backing',
        shortLabel: 'PLP 100%',
        value: '100% acknowledged DRAM + FTL flush',
        category: 'power',
        benchmarkNote: 'OCP PLP-1 & NVMe-IO-3 guarantee zero FUA latency penalty via capacitor-backed non-volatile cache',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.5 NVMe-IO-3 & Sec. 7.8 PLP-1 (pp. 16, 225)',
      },
    ],
    deepDetails:
      'The controller pairs on-die Host FIFO (HFIFO) SRAM with external controller DRAM managed by the DRAM Manager. Incoming host writes pass through HFIFO (protected by HFIFO parity) into DRAM slots protected by Memory Protection ECC (MPECC) before encoding into NAND ECC codewords and NAND FIFO CRC. DRAM also caches hot L2P indirection entries (e.g., 50:1 or 15:1 NAND/DRAM ratio) to eliminate flash reads on lookup. Under OCP DSSD v2.8, SMART-8 (Log C0h Bytes 79:72) counts end-to-end DRAM/SRAM ECC detected/corrected errors, and PLP-1..PLP-9 require 100% holdup protection for all acknowledged DRAM/SRAM data and metadata, checked at power-on and every 15 minutes via SMART-19 Capacitor Health (>1% holdup margin).',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'PLP-Protected DRAM Write Buffer & MPECC/L2P Cache Slots',
      subtitle: '4x4 buffer bank: Host Write Coalescing, L2P Cache, MPECC Metadata, PLP Flush Ready',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'write-dirty', label: 'Dirty Write (PLP)', color: '#0284C7' },
        { state: 'l2p-cache', label: 'L2P Cache (MPECC)', color: '#0D9488' },
        { state: 'flushing', label: 'Draining to XTS/ECC', color: '#D97706' },
        { state: 'free', label: 'Free Slot', color: '#475569' },
        { state: 'ecc-corr', label: 'MPECC Corrected', color: '#7C3AED' },
      ],
      cells: [
        {
          id: 'dram-slot-0',
          row: 0,
          col: 0,
          label: 'WB0',
          hex: '0x4K',
          state: 'write-dirty',
          tooltip: 'Coalesced 4 KiB write payload (MPECC protected, PLP backed)',
        },
        {
          id: 'dram-slot-1',
          row: 0,
          col: 1,
          label: 'WB1',
          hex: '0x4K',
          state: 'write-dirty',
          tooltip: 'Coalesced 4 KiB write payload (MPECC protected, PLP backed)',
        },
        {
          id: 'dram-slot-2',
          row: 0,
          col: 2,
          label: 'WB2',
          hex: '0x4K',
          state: 'flushing',
          tooltip: 'Draining from DRAM Manager -> AES-XTS -> LDPC Encoder',
        },
        {
          id: 'dram-slot-3',
          row: 0,
          col: 3,
          label: 'WB3',
          hex: '0x4K',
          state: 'flushing',
          tooltip: 'Draining from DRAM Manager -> AES-XTS -> LDPC Encoder',
        },
        {
          id: 'dram-slot-4',
          row: 1,
          col: 0,
          label: 'WB4',
          hex: '0x4K',
          state: 'write-dirty',
          tooltip: 'Coalesced write page awaiting superpage stripe completion',
        },
        {
          id: 'dram-slot-5',
          row: 1,
          col: 1,
          label: 'WB5',
          hex: '0x00',
          state: 'free',
          tooltip: 'Free DRAM write buffer slot',
        },
        {
          id: 'dram-slot-6',
          row: 1,
          col: 2,
          label: 'WB6',
          hex: '0x00',
          state: 'free',
          tooltip: 'Free DRAM write buffer slot',
        },
        {
          id: 'dram-slot-7',
          row: 1,
          col: 3,
          label: 'WB7',
          hex: '0x00',
          state: 'free',
          tooltip: 'Free DRAM write buffer slot',
        },
        {
          id: 'dram-slot-8',
          row: 2,
          col: 0,
          label: 'L2P0',
          hex: '0xC0',
          state: 'l2p-cache',
          tooltip: 'Hot L2P indirection table page (MPECC protected)',
        },
        {
          id: 'dram-slot-9',
          row: 2,
          col: 1,
          label: 'L2P1',
          hex: '0xC1',
          state: 'l2p-cache',
          tooltip: 'Hot L2P indirection table page (MPECC protected)',
        },
        {
          id: 'dram-slot-10',
          row: 2,
          col: 2,
          label: 'L2P2',
          hex: '0xC2',
          state: 'ecc-corr',
          tooltip: 'L2P metadata page with single-bit MPECC correction logged in SMART-8',
        },
        {
          id: 'dram-slot-11',
          row: 2,
          col: 3,
          label: 'L2P3',
          hex: '0xC3',
          state: 'l2p-cache',
          tooltip: 'Hot L2P indirection table page (MPECC protected)',
        },
        {
          id: 'dram-slot-12',
          row: 3,
          col: 0,
          label: 'JRN0',
          hex: '0xA0',
          state: 'l2p-cache',
          tooltip: 'FTL journal delta log (PLP flush target)',
        },
        {
          id: 'dram-slot-13',
          row: 3,
          col: 1,
          label: 'VTH0',
          hex: '0xB0',
          state: 'l2p-cache',
          tooltip: 'Cached per-block Read-Retry Vopt/Vinitial table',
        },
        {
          id: 'dram-slot-14',
          row: 3,
          col: 2,
          label: 'HFIFO',
          hex: '0xF0',
          state: 'flushing',
          tooltip: 'On-die SRAM Host FIFO with HFIFO parity',
        },
        {
          id: 'dram-slot-15',
          row: 3,
          col: 3,
          label: 'NFIFO',
          hex: '0xF1',
          state: 'free',
          tooltip: 'On-die SRAM NAND FIFO with codeword CRC check',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 7.3 (Tables 7.2-7.3), Sec. 9.1.3.8 (Fig. 9.3)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'HFIFO Parity / MPECC / CRC',
            description:
              'Host FIFO uses HFIFO parity; DRAM Manager protects buffered payload and FTL metadata with MPECC; NAND FIFO checks codeword CRC.',
          },
          {
            name: 'NAND / DRAM Size Ratio',
            value: '256:1 / 50:1 / 15:1',
            description:
              'Increasing DRAM cache from 50:1 to 15:1 on localized LBA workloads raises cache hit rate from 15.3% to 42.1% and reduces average read latency.',
          },
        ],
        notes:
          'Write coalescing in DRAM avoids partial-page flash programming and allows FUA writes without latency penalty when backed by PLP.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 7.3 pp. 208-209, Sec. 9.1.3.8 pp. 258-259',
      },
      {
        specName: 'OCP Datacenter NVMe SSD v2.8',
        sectionRef: 'Sec. 4.8.6 (SMART-8, SMART-19, SMART-24), Sec. 7.8 (PLP-1..PLP-9)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SMART-8 End-to-End Correction',
            offset: 'Log C0h Bytes 79:72',
            bits: '63:0',
            size: '8 B',
            access: 'RO',
            description:
              'Bytes 75:72 Detected Errors, Bytes 79:76 Corrected Errors for DRAM, SRAM, and internal storage elements (excluding NAND ECC).',
          },
          {
            name: 'SMART-19 Capacitor Health',
            offset: 'Log C0h Bytes 129:128',
            bits: '15:0',
            size: '2 B',
            access: 'RO',
            description:
              'True available PLP holdup energy margin (>100% factory exit; 1% minimum required for reliable flush). Tested at power-on and every 15 minutes.',
          },
          {
            name: 'Feature C2h PLP Failure Mode',
            offset: 'FID C2h',
            value: '01b=ROM / 10b=WTM',
            access: 'RW',
            description:
              'Configures controller fallback to Write-Through Mode (WTM) or Read-Only Mode (ROM) if PLP health check fails.',
          },
        ],
        notes:
          'NVMe-IO-3 requires FUA writes not to degrade performance because acknowledged data is PLP-protected.',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.8.6 pp. 32 & 35, Sec. 7.8 pp. 225-226',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.8 (pp. 258-259); OCP DSSD v2.8 Sec. 4.8.6 & 7.8 (pp. 32, 35, 225-226)',
  },
  {
    id: 'ssd-ftl-engine',
    name: 'Flash Translation Layer (FTL) Engine',
    shortLabel: 'FTL Engine',
    category: 'firmware-engine',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'ssd-soc-platform',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['ssd-embedded-cores', 'ssd-dram-write-buffer'],
    zoneColor: '#0D9488',
    iconType: 'workflow',
    summary:
      'Orchestrates out-of-place flash writes, block allocation, trim invalidation, wear-leveling, and crash recovery.',
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Indirection Unit', value: '4 KiB IU Out-of-Place Map' },
      { label: 'Stripe Topology', value: 'Superblock / Superpage RAID' },
      { label: 'Stream Isolation', value: 'NVMe FDP Reclaim Unit (RU)' },
      { label: 'Scrambler', value: 'LBA-Seeded LFSR (2^n - 1)' },
    ],
    metrics: [
      {
        label: 'Indirection Unit',
        shortLabel: '4K–64K IU',
        value: '4 KiB TLC / 16–64 KiB QLC',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: 'Coarser IU reduces L2P DRAM footprint (4B/IU) at the expense of read-modify-write on small random writes',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.2 (p. 254); OCP DSSD v2.8 SMART-21 (p. 36)',
      },
      {
        label: 'Unaligned RMW',
        shortLabel: 'Sub-IU RMW',
        value: 'WAF penalty on sub-IU write (SMART-21)',
        category: 'endurance',
        highlight: true,
        benchmarkNote: 'Writes not aligned to FTL Indirection Unit trigger RMW amplification and increment Log C0h Bytes 143:136',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.8.6 SMART-21 (p. 36)',
      },
      {
        label: 'Write Zeroes',
        shortLabel: 'Dealloc <60s',
        value: '< 60 s full-device FTL map dealloc',
        category: 'latency',
        benchmarkNote: 'OCP NVMe-IO-6 mandates < 1 min full-drive Write Zeroes (DEAC=1, FUA=0) metadata invalidation',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.5 NVMe-IO-6 (p. 16)',
      },
    ],
    deepDetails:
      'Because NAND flash cells cannot be overwritten in place without erasing an entire block, the FTL executes out-of-place writes: new host data is directed to the next sequential page in an open superblock (striping across channels, dies, and planes) while the prior physical page is marked invalid. Before writing to NAND, an n-bit LFSR scrambler seeded with the logical address randomizes bit patterns (generating 2^n - 1 pseudo-random bits) so GC page migrations do not require descrambling/rescrambling. When NVMe FDP is active, the FTL constrains physical block allocation to the target Reclaim Unit (RU) referenced by the Placement Handle (RUH). OCP DSSD v2.8 mandates single-LBA Write Uncorrectable granularity regardless of FTL Indirection Unit (IU) size (NVMe-IO-11) and < 1 minute full-device Write Zeroes deallocation (NVMe-IO-6).',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'FTL Superblock Allocator & Data-Path Pipeline State',
      subtitle: 'Open superblock cursor, FDP RU binding, LFSR scrambler, and IU alignment telemetry',
      bitWidth: 32,
      fields: [
        {
          id: 'ftl-open-sb',
          name: 'OPEN_SUPERBLOCK_ID',
          msb: 31,
          lsb: 20,
          valueHex: '0x04A',
          description:
            'Currently open superblock striped across channels/dies/planes for sequential page allocation.',
        },
        {
          id: 'ftl-next-spg',
          name: 'NEXT_SUPERPAGE',
          msb: 19,
          lsb: 10,
          valueHex: '0x064',
          description:
            'Next sequential superpage offset inside the open superblock (out-of-place write cursor).',
        },
        {
          id: 'ftl-fdp-mode',
          name: 'FDP_RU_ISOLATION',
          msb: 9,
          lsb: 8,
          valueHex: '0x1',
          valueBin: '01',
          description:
            'FDP Reclaim Unit allocation constraint active (routes DSPEC PID writes into isolated RU blocks).',
          enumOptions: [
            { label: 'Non-FDP Shared Pool', value: 'shared', hex: '0x0' },
            { label: 'FDP RU Isolated', value: 'fdp-ru', hex: '0x1' },
          ],
        },
        {
          id: 'ftl-lfsr-en',
          name: 'LFSR_SCRAMBLE_EN',
          msb: 7,
          lsb: 7,
          valueHex: '0x1',
          valueBin: '1',
          description:
            'LBA-seeded LFSR scrambler enabled to equalize 0/1 density and reduce data-dependent Vth disturb.',
        },
        {
          id: 'ftl-iu-shift',
          name: 'IU_ALIGN_4K',
          msb: 6,
          lsb: 4,
          valueHex: '0x0',
          description:
            'Indirection Unit alignment mode; unaligned write starts increment OCP SMART-21 (Log C0h Bytes 143:136).',
        },
        {
          id: 'ftl-journal-seq',
          name: 'JOURNAL_EPOCH',
          msb: 3,
          lsb: 0,
          valueHex: '0x9',
          description:
            'Crash-consistency journal epoch flushed on PLP/shutdown for FTL rebuild.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 9.1.1, Sec. 9.1.3.2, Sec. 9.1.3.6, Sec. 9.1.4',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Superblock / Superpage Striping',
            description:
              'Groups same-ID blocks across multiple chips and planes into a superblock written sequentially page by page.',
          },
          {
            name: 'LBA-Seeded LFSR Scrambler',
            description:
              'XORs data with a 2^n - 1 pseudo-random sequence seeded by LBA so GC migrations preserve scrambling without re-seeding.',
          },
        ],
        notes:
          'Write amplification WA = (NAND data written by controller) / (host data written) directly scales SSD lifetime.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 9.1.1 p. 251, Sec. 9.1.3.2 p. 254, Sec. 9.1.3.6 pp. 256-257, Sec. 9.1.4 pp. 262-263',
      },
      {
        specName: 'NVMe Base 2.4 & OCP DSSD v2.8',
        sectionRef: 'NVMe 2.4 Sec. 3.2.4; OCP DSSD v2.8 NVMe-IO-6, NVMe-IO-11, SMART-21',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'FDP Reclaim Unit Placement',
            description:
              'When FDP is enabled on an Endurance Group, each Reclaim Unit Handle points to an active erase-aligned RU per Reclaim Group.',
          },
          {
            name: 'SMART-21 Unaligned I/O',
            offset: 'Log C0h Bytes 143:136',
            size: '8 B',
            access: 'RO',
            description:
              'Counts write I/Os whose starting LBA is not aligned to the FTL Indirection Unit (IU) size.',
          },
        ],
        notes:
          'NVMe-IO-6 requires full-device Write Zeroes (DEAC=1, FUA=0) FTL map update in < 1 minute.',
        sourceCitation:
          'NVMe Base 2.4 Sec. 3.2.4 pp. 84-85; OCP DSSD v2.8 Sec. 4.8.6 p. 36',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.2 & 9.1.3.6 (pp. 254-257); NVMe Base 2.4 Sec. 3.2.4 (p. 84)',
  },
  {
    id: 'ssd-l2p-mapping-table',
    name: 'Logical-to-Physical (L2P) Indirection Table',
    shortLabel: 'L2P Table',
    category: 'mapping-table',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'ssd-ftl-engine',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['ssd-dram-write-buffer', 'nand-package'],
    zoneColor: '#059669',
    iconType: 'table',
    summary:
      'Maps host NSID+LBA to physical Channel/Die/Plane/Block/Page addresses with valid/invalid bitmap tracking.',
    visualArchetype: 'register-bank',
    specs: [
      { label: 'Pointer Width', value: '32–36b PBA per 4 KiB LBA' },
      { label: 'Cache Residency', value: 'LPDDR5 Hot + NAND Checkpoint' },
      { label: 'Bad Block Pool', value: 'OBB < 2% + Same-Plane GBB' },
      { label: 'Zeroes Dealloc', value: '< 60 s Full-Device Map Update' },
    ],
    metrics: [
      {
        label: 'Mapping Entry',
        shortLabel: '4B / 4K LBA',
        value: '32–36 b PBA per 4 KiB LBA (~0.1% cap)',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'Direct flat L2P lookup translates NSID+LBA to Ch/Die/Plane/Block/Page in O(1) DRAM hit',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 1.5 (p. 28) & Sec. 9.1.3.2 (p. 254)',
      },
      {
        label: 'Bad Block Pool',
        shortLabel: 'OBB < 2%',
        value: 'OBB < 2% factory + same-plane GBB',
        category: 'reliability',
        benchmarkNote: 'Same-plane bad-block remapping preserves full multi-plane superpage parallelism (SMART-3/4)',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.9 (pp. 259-260); OCP DSSD v2.8 SMART-3/4 (pp. 31-32)',
      },
    ],
    deepDetails:
      'The L2P indirection table translates each host logical block address (NSID + LBA, typically 4 KiB per Indirection Unit) to its current physical block address (PBA: Channel / Die / Plane / Block / Page) in NAND flash, backed by a DRAM cache and persistent NAND system-area checkpoints. On host overwrites or Deallocate/Trim, the previous PBA entry is invalidated in the block valid-page bitmap and the LBA is remapped to a freshly allocated page. A companion Bad Block Table records factory Original Bad Blocks (OBBs, <2% of blocks, marked non-0xFF in the block status byte) and runtime Growth Bad Blocks (GBBs, detected via program/erase status failure) remapping them to reserved blocks in the same plane to preserve superpage parallelism.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'L2P Indirection & Bad-Block Remap Table',
      subtitle: 'NSID+LBA (4 KiB IU) -> Physical NAND Address (Ch/Die/Pln/Blk/Pg)',
      sourceColumnLabel: 'NSID + LBA',
      targetColumnLabel: 'Physical Address (PBA)',
      metaColumnLabel: 'Validity / State',
      entries: [
        {
          id: 'l2p-entry-0',
          sourceKey: 'NS1:LBA 0x0000',
          sourceHex: '0x0000',
          targetValue: 'Ch0/Die0/Pln0/Blk4/Pg0',
          targetHex: '0x000400',
          meta: 'Valid | Hot | Scanned',
          status: 'valid',
        },
        {
          id: 'l2p-entry-1',
          sourceKey: 'NS1:LBA 0x0001',
          sourceHex: '0x0001',
          targetValue: 'Ch1/Die0/Pln0/Blk4/Pg0',
          targetHex: '0x100400',
          meta: 'Valid | Superpage 0',
          status: 'valid',
        },
        {
          id: 'l2p-entry-2',
          sourceKey: 'NS1:LBA 0x0002',
          sourceHex: '0x0002',
          targetValue: 'Ch2/Die0/Pln0/Blk4/Pg0',
          targetHex: '0x200400',
          meta: 'Remapped (Out-of-Place)',
          status: 'remapped',
        },
        {
          id: 'l2p-entry-3',
          sourceKey: 'NS1:LBA 0x0003',
          sourceHex: '0x0003',
          targetValue: 'Ch3/Die0/Pln0/Blk4/Pg0',
          targetHex: '0x300400',
          meta: 'DRAM L2P Cache Hit',
          status: 'hit',
        },
        {
          id: 'l2p-entry-4',
          sourceKey: 'NS1:LBA 0x0004',
          sourceHex: '0x0004',
          targetValue: 'Ch0/Die0/Pln1/Blk12/Pg7',
          targetHex: '0x010C07',
          meta: 'Invalidated (Overwritten)',
          status: 'invalidated',
        },
        {
          id: 'l2p-entry-5',
          sourceKey: 'NS1:LBA 0x0005',
          sourceHex: '0x0005',
          targetValue: 'Ch1/Die1/Pln0/Blk88/Pg3',
          targetHex: '0x145803',
          meta: 'Cold Pool | DRAM Miss',
          status: 'miss',
        },
        {
          id: 'l2p-entry-6',
          sourceKey: 'NS1:LBA 0x0006',
          sourceHex: '0x0006',
          targetValue: 'Ch2/Die1/Pln1/Blk1F/Pg12',
          targetHex: '0x251F0C',
          meta: 'FDP RUH#1 Target',
          status: 'pending',
        },
        {
          id: 'l2p-entry-7',
          sourceKey: 'BBM:Blk0x07',
          sourceHex: '0x0007',
          targetValue: 'Ch0/Die0/Pln0/RsvBlk7F',
          targetHex: '0x007F00',
          meta: 'Same-Plane Reserved Remap',
          status: 'remapped',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 1.5, Sec. 1.5.3, Sec. 9.1.3.2, Sec. 9.1.3.9',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'L2P Indirection Entry',
            description:
              'Maps logical page address (LBA) to physical (Channel, Die, Plane, Block, Page) tuple; persisted to NAND system area.',
          },
          {
            name: 'Bad Block Table (OBB / GBB)',
            value: 'OBB < 2% of blocks',
            description:
              'Remaps factory Original Bad Blocks (non-0xFF status byte) and runtime Growth Bad Blocks to same-plane reserved blocks.',
          },
        ],
        notes:
          'Remapping a bad block to a reserved block within the same plane preserves superpage channel/die/plane parallelism.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 1.5 p. 28, Sec. 9.1.3.2 p. 254, Sec. 9.1.3.9 pp. 259-260',
      },
      {
        specName: 'OCP Datacenter NVMe SSD v2.8',
        sectionRef: 'Sec. 4.8.6 (SMART-3, SMART-4, SMART-21), Sec. 4.15.3.4 (EVTDEF-13)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SMART-3 / SMART-4 Bad NAND Blocks',
            offset: 'Log C0h Bytes 39:32 & 47:40',
            size: '8 B each',
            access: 'RO',
            description:
              '2B normalized % spare remaining (64h at factory exit) + 6B raw count of retired User and System NAND blocks.',
          },
          {
            name: 'EVTDEF-13 Metadata Corruption',
            value: '000Ch',
            description:
              'Event Injection code simulating unrepairable FTL/L2P metadata corruption.',
          },
        ],
        notes:
          'OCP DSSD SMART-23 (Bytes 159:152) tracks Total NUSE reflecting mapped logical blocks across all namespaces.',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.8.6 pp. 31-32 & 36, Sec. 4.15.3.4 p. 177',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.2 & 9.1.3.9 (pp. 254, 259-260); OCP DSSD v2.8 Sec. 4.8.6 (pp. 31-32)',
  },
  {
    id: 'ssd-gc-wear-leveling',
    name: 'Garbage Collection, Wear Leveling & Refresh',
    shortLabel: 'GC & Wear Level',
    category: 'background-engine',
    planeTags: ['mutation-fault', 'control-admin', 'oob-management'],
    parentId: 'ssd-ftl-engine',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['ssd-embedded-cores', 'nand-block'],
    zoneColor: '#D97706',
    iconType: 'activity',
    summary:
      'Greedy/cost-benefit GC victim block compaction, dual-pool wear leveling, and background read-disturb/retention refresh.',
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Wear Leveling', value: 'Dual-Pool Hot/Cold (TH=16)' },
      { label: 'Victim Policy', value: 'Greedy / Cost-Benefit Valid %' },
      { label: 'Refresh Model', value: 'Arrhenius Temp-Scaled BKGND' },
      { label: 'Spare Monitor', value: 'SMART-17 % Free Block Guard' },
    ],
    metrics: [
      {
        label: 'WAF (Write Amp)',
        shortLabel: 'WAF 1.05–4×',
        value: '1.05× seq / 2.0–4.0× random',
        category: 'endurance',
        highlight: true,
        benchmarkNote: 'WA = NAND Bytes Written / Host Bytes Written (Log C0h SMART-1 & Log 09h MUW/DUW)',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.3 & 9.1.4 (pp. 255-256, 262-263); OCP DSSD v2.8 (pp. 31, 225)',
      },
      {
        label: 'Over-Provisioning (OP)',
        shortLabel: 'OP 7%–28%',
        value: '7% RI / 28% WI; (PBA−LBA)/LBA',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: 'OP = (PBA − LBA) / LBA; higher OP reserves erased blocks to slash random-write GC WAF',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Ch. 1 Sec. 1.5 (pp. 28-30) & Sec. 9.1.4 (pp. 262-263)',
      },
      {
        label: 'Lifetime',
        shortLabel: 'Life Formula',
        value: 'PEC×(1+OP)/(365×DWPD×WAF)',
        category: 'endurance',
        benchmarkNote: 'Years = PEC × (1 + OP) / (365 × DWPD × WAF × Rcompress) across Endurance Group (OCP WRL-1)',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Ch. 1 Sec. 1.5 (pp. 28-30); OCP DSSD v2.8 WRL-1 (p. 225)',
      },
      {
        label: 'Wear-Level Delta',
        shortLabel: 'WL TH = 16',
        value: 'TH = 16 P/E (hot adjust at 2×TH = 32)',
        category: 'reliability',
        benchmarkNote: 'Dual-Pool WL triggers cold-data relocation when max_hot(ec) − min_cold(ec) > TH',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Ch. 10 Sec. 10.3 (pp. 365-372)',
      },
    ],
    deepDetails:
      'Garbage Collection (GC) reclaims fragmented flash blocks by selecting victim blocks with the highest invalid page count, migrating remaining valid pages to a new open block (updating L2P and incrementing Write Amplification WA), erasing the victim block, and returning it to the free block list. To balance P/E wear evenly across blocks (~1,000 P/E for 1x-nm TLC, ~3,000 for 1x-nm MLC), the Dual-Pool Wear Leveling algorithm partitions blocks into Hot and Cold pools tracking erase count (ec) and recent erase count (rec) with threshold TH (e.g., TH=16): when max_hot(ec) - min_cold(ec) > TH, cold data is migrated to the old block and protected from immediate re-selection. Background data refresh (OCP DSSD BKGND-1..3) and read reclaim continuously rewrite blocks approaching retention or read-disturb limits using an Arrhenius temperature-scaled schedule.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'FTL GC, Dual-Pool Wear-Leveling & Refresh Threshold Register',
      subtitle: 'SMART-17 % Free Blocks, Dual-Pool TH=16 delta, BKGND refresh, and EVTDEF-14 Critical GC',
      bitWidth: 32,
      fields: [
        {
          id: 'gc-free-pct',
          name: 'SMART17_FREE_BLKS_PCT',
          msb: 31,
          lsb: 24,
          valueHex: '0x14',
          description:
            'OCP SMART-17 % Free Blocks = erased_spare / (erased_spare + waiting_to_erase) = 20% (0x14). Critical GC triggers when below threshold.',
        },
        {
          id: 'gc-wl-pool-delta',
          name: 'DUAL_POOL_EC_DELTA',
          msb: 23,
          lsb: 16,
          valueHex: '0x0E',
          description:
            'Erase-cycle gap (max_hot ec - min_cold ec = 14) compared against Dual-Pool Wear-Leveling threshold TH=16 (hot-pool adjust at 2*TH=32).',
        },
        {
          id: 'gc-state-mode',
          name: 'GC_RECLAIM_MODE',
          msb: 15,
          lsb: 12,
          valueHex: '0x1',
          valueBin: '0001',
          description:
            'Current GC execution priority (Idle Background, Active Greedy, Preempted by Host I/O, or Critical GC EVTDEF-14).',
          enumOptions: [
            { label: 'Idle Background', value: 'bg-idle', hex: '0x1' },
            { label: 'Active Greedy Compact', value: 'greedy', hex: '0x2' },
            { label: 'Paused for Host I/O', value: 'paused', hex: '0x3' },
            { label: 'Critical GC (EVTDEF-14)', value: 'critical', hex: '0xF' },
          ],
        },
        {
          id: 'gc-bkgnd-refresh',
          name: 'BKGND_REFRESH_ACTIVE',
          msb: 11,
          lsb: 11,
          valueHex: '0x1',
          valueBin: '1',
          description:
            'OCP BKGND-1..3 continuous powered-on data refresh active (tracked separately in SMART-10).',
        },
        {
          id: 'gc-read-reclaim',
          name: 'READ_RECLAIM_ARMED',
          msb: 10,
          lsb: 10,
          valueHex: '0x1',
          valueBin: '1',
          description:
            'Triggers block relocation when read disturb count exceeds P/E-scaled block limit.',
        },
        {
          id: 'gc-waf-q8',
          name: 'WAF_FIXED_Q4_4',
          msb: 9,
          lsb: 0,
          valueHex: '0x018',
          description:
            'Current Write Amplification Factor (1.50x in Q4.4 fixed-point), derived from SMART-1 / DUW & MUW.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 9.1.3.3, Sec. 9.4.3, Ch. 10 (Sec. 10.3)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Dual-Pool Wear Leveling (TH)',
            value: 'TH = 16 / 2*TH = 32',
            description:
              'Maintains Hot Pool and Cold Pool with ec and rec counters; triggers cold-data migration at >TH and hot-pool adjustment at >2*TH.',
          },
          {
            name: 'Adaptive Refresh & Read Reclaim',
            description:
              'Scales refresh rate by P/E cycle count and temperature via Arrhenius equation; triggers read reclaim when read count exceeds block tolerance.',
          },
        ],
        notes:
          'GC can pause copy/erase steps to service incoming host requests immediately, reducing tail-latency spikes.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.3 pp. 255-256, Sec. 9.4.3 p. 291, Ch. 10 Sec. 10.3 pp. 365-372',
      },
      {
        specName: 'OCP Datacenter NVMe SSD v2.8',
        sectionRef: 'Sec. 4.8.6, Sec. 7.6 (BKGND-1..3), Sec. 7.7 (WRL-1), Sec. 8.4 (EOL-5)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SMART-10 / SMART-11 / SMART-41',
            offset: 'Log C0h Bytes 87:81, 95:88, 231:224',
            access: 'RO',
            description:
              'Refresh Counts (excluding GC/WL), 4B Max/4B Min User Data Erase Counts, and NAND Average Erase Count.',
          },
          {
            name: 'SMART-17 % Free Blocks',
            offset: 'Log C0h Byte 120',
            size: '1 B',
            access: 'RO',
            description:
              'Ratio of erased spare blocks to (erased + waiting-to-erase) spare blocks; EVTDEF-14 (000Dh) injects Critical GC.',
          },
          {
            name: 'WRL-1 & BKGND-1..3',
            description:
              'Wear-leveling must span the entire Endurance Group; background refresh must run continuously while powered on.',
          },
        ],
        notes:
          'Endurance Group Log 09h separates Data Units Written (DUW) from Media Units Written (MUW) for WAF calculation.',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.8.6 pp. 33-37, Sec. 7.6-7.7 p. 225, Sec. 8.4 p. 228',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.3 (p. 255), Sec. 9.4.3 (p. 291), Ch. 10 Sec. 10.3 (pp. 365-372); OCP DSSD v2.8 Sec. 7.6-7.7 (p. 225)',
  },
  {
    id: 'ssd-ecc-ldpc-engine',
    name: 'ECC / LDPC Soft-Decision & BCH Engine',
    shortLabel: 'LDPC / ECC Engine',
    category: 'ecc-hardware',
    planeTags: ['in-band-data', 'mutation-fault'],
    parentId: 'ssd-soc-platform',
    zoneColor: '#4F46E5',
    iconType: 'shield-check',
    summary:
      'Appends parity on program and performs hard-decision/LLR soft-decision Belief Propagation LDPC + RAID/XOR recovery.',
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'Code Framing', value: 'Systematic QC-LDPC (Rate ~0.90)' },
      { label: 'Decode Latency', value: '~80 µs Hard -> +80 µs/Lvl LLR' },
      { label: 'Codeword Floor', value: 'CWER < 1e-15 (Min-Sum BP)' },
      { label: 'Outer Parity', value: 'Superpage XOR RAID (~10 ms)' },
    ],
    metrics: [
      {
        label: 'Hard/Soft LDPC',
        shortLabel: 'LDPC + RAIN',
        value: '~2–5 µs hard / ~40–120 µs soft',
        category: 'latency',
        highlight: true,
        benchmarkNote: 'Hard Min-Sum BP (~80 µs w/ tR) → multi-read LLR soft-decode → ~10 ms superpage XOR RAID',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.5 Alg. 1 (pp. 308-318) & Ch. 12 (pp. 431-437)',
      },
      {
        label: 'UBER',
        shortLabel: 'UBER <1e-18',
        value: '< 1e-18 (CWER < 1e-15 + XOR)',
        category: 'reliability',
        highlight: true,
        benchmarkNote: 'OCP UBER-1 (< 1 uncorrectable sector / 10^18 bits); SMART-5/6/7 track XOR, UECC & Soft ECC',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.8.6 SMART-5..7 & Sec. 7.1 UBER-1 (pp. 32, 219)',
      },
      {
        label: 'Code Rate',
        shortLabel: 'Rate 0.84–.93',
        value: '0.84–0.93 adaptive QC-LDPC',
        category: 'efficiency',
        benchmarkNote: 'Multi-rate ECC (0.90 → 0.84) extends NAND lifetime by +15% to +31.2% as blocks wear',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.5 (pp. 308-318) & Ch. 12 Sec. 12.4.3 (p. 436)',
      },
    ],
    deepDetails:
      'Modern SSDs encode 512 B to 2 KiB chunks into systematic n-bit QC-LDPC (or BCH) codewords (coding rates ~0.84-0.93) so k data bits sit verbatim alongside (n-k) parity bits defined by sparse parity-check matrix H (valid iff H * c^T = 0). On read, Stage 1 performs Hard-Decision LDPC Belief Propagation (Min-Sum algorithm across Tanner graph check/bit nodes, ~80 us). If syndrome check fails after max iterations, Stage 2 invokes Soft-Decision LDPC (Levels 1..N, ~80 us/level), reading the page with shifted Vref thresholds to bin cells into R0..R3 intervals and assign precomputed Log-Likelihood Ratios (LLRs). If all soft levels fail to keep the error floor below 10^-15 CWER, Stage 3 triggers Superpage-Level XOR RAID Parity recovery (~10 ms) across sibling dies in the same plane. OCP DSSD v2.8 tracks Soft ECC (SMART-7), XOR Recovery (SMART-5), and Uncorrectable Read Errors (SMART-6) toward UBER-1 (< 1 sector per 10^18 bits).',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'LDPC Systematic Codeword, Syndrome & Soft-Decode LLR Pipeline',
      subtitle: 'n-bit Codeword [k Data | (n-k) Parity], H*c^T syndrome, Soft LLR level, & XOR RAID status',
      bitWidth: 64,
      fields: [
        {
          id: 'ldpc-cw-data',
          name: 'SYS_DATA_CHUNK_K',
          msb: 63,
          lsb: 32,
          valueHex: '0xA55A_3C1E',
          description:
            'Systematic k-bit payload message embedded verbatim in the n-bit LDPC codeword (typical 512 B - 2 KiB chunk).',
        },
        {
          id: 'ldpc-cw-parity',
          name: 'LDPC_PARITY_NK',
          msb: 31,
          lsb: 16,
          valueHex: '0x4E29',
          description:
            'Sparse QC-LDPC (n-k) check bits computed by generator matrix G = [Ik, A^T]; coding rate typically 0.84-0.93.',
        },
        {
          id: 'ldpc-syndrome',
          name: 'SYNDROME_HCT',
          msb: 15,
          lsb: 8,
          valueHex: '0x00',
          description:
            'Syndrome vector S = H * c^T. Zero (0x00) confirms a valid codeword; non-zero triggers Min-Sum BP iterations or soft-read retry.',
        },
        {
          id: 'ldpc-stage',
          name: 'DECODE_STAGE',
          msb: 7,
          lsb: 5,
          valueHex: '0x0',
          valueBin: '000',
          description:
            'Active error-correction stage per Inside SSDs Algorithm 1: Hard LDPC -> Soft LLR Levels 1..N -> Superpage XOR Parity.',
          enumOptions: [
            { label: 'Stage 1: Hard LDPC (80 us)', value: 'hard', hex: '0x0' },
            { label: 'Stage 2: Soft LLR L1 (+80 us)', value: 'soft-l1', hex: '0x1' },
            { label: 'Stage 2: Soft LLR L2 (+160 us)', value: 'soft-l2', hex: '0x2' },
            { label: 'Stage 3: Superpage XOR (10 ms)', value: 'xor-raid', hex: '0x4' },
            { label: 'Uncorrectable (UECC)', value: 'uecc', hex: '0x7' },
          ],
        },
        {
          id: 'ldpc-llr-bins',
          name: 'LLR_BIN_MODE',
          msb: 4,
          lsb: 2,
          valueHex: '0x1',
          valueBin: '001',
          description:
            'Threshold-voltage bin quantization: 2 bins (Hard), 3 bins (Soft L1), 4 bins R0-R3 (Soft L2).',
        },
        {
          id: 'ldpc-xor-invoked',
          name: 'XOR_PARITY_EN',
          msb: 1,
          lsb: 0,
          valueHex: '0x1',
          valueBin: '01',
          description:
            'Superpage-level RAID parity die armed for single-die/plane codeword failure reconstruction.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 9.1.3.7, Sec. 9.1.3.10 (Fig. 9.4), Sec. 9.5 (Alg. 1, Fig. 9.38-9.39), Ch. 12',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'QC-LDPC Parity Check (H * c^T = 0)',
            value: 'Error floor < 10^-15 CWER',
            description:
              'Min-Sum Belief Propagation exchanges check-node (Rij) and bit-node (Qji) LLR messages over Tanner graph; trapping sets govern error floor.',
          },
          {
            name: '3-Stage Recovery Flow',
            value: '80 us Hard -> 80 us/lvl Soft -> 10 ms XOR',
            description:
              'Escalates from single-read Hard LDPC to multi-read Soft LLR bins (R0..R3) and finally superpage-level XOR parity.',
          },
        ],
        notes:
          'Multi-rate ECC (0.90 -> 0.88 -> 0.86 -> 0.84) trades lower parity overhead early in life for +15% to +31.2% lifetime extension.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.10 pp. 260-261, Sec. 9.5 pp. 308-318, Ch. 12 Sec. 12.4.3 p. 436',
      },
      {
        specName: 'OCP Datacenter NVMe SSD v2.8',
        sectionRef: 'Sec. 4.8.6 (SMART-5, SMART-6, SMART-7), Sec. 7.1 (UBER-1)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SMART-5 XOR Recovery Count',
            offset: 'Log C0h Bytes 55:48',
            size: '8 B',
            access: 'RO',
            description:
              'Total NAND reads invoking superpage XOR parity recovery.',
          },
          {
            name: 'SMART-6 Uncorrectable Read Error Count',
            offset: 'Log C0h Bytes 63:56',
            size: '8 B',
            access: 'RO',
            description:
              'Total NAND reads uncorrectable by read-retries, all ECC levels, and XOR recovery.',
          },
          {
            name: 'SMART-7 Soft ECC Error Count',
            offset: 'Log C0h Bytes 71:64',
            size: '8 B',
            access: 'RO',
            description:
              'Total NAND reads failing first-level hard ECC and escalating to soft recovery (once per recovery action).',
          },
        ],
        notes:
          'UBER-1 requires < 1 uncorrectable sector per 10^18 bits read.',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.8.6 p. 32, Sec. 7.1 p. 219',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.5 (pp. 308-318) & Ch. 12 (pp. 431-437); OCP DSSD v2.8 Sec. 4.8.6 (p. 32)',
  },
  {
    id: 'ssd-nand-channel-ctrl',
    name: 'Multi-Channel Toggle / ONFI DDR NAND Controller',
    shortLabel: 'ONFI/Toggle Ctrl',
    category: 'nand-interface',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'ssd-soc-platform',
    zoneColor: '#2563EB',
    iconType: 'sliders',
    summary:
      'Drives parallel 8-bit/16-bit DDR flash channels with command/address/data timing, die interleaving, and read-retry Vth stepping.',
    visualArchetype: 'connector-phy',
    specs: [
      { label: 'Flash Bus Rate', value: '2400 MT/s · 8-Ch ONFI 5.1' },
      { label: 'Channel Pinout', value: '8-bit DQ + DQS + CE0#..CE7#' },
      { label: 'I/O Signalling', value: '1.2V Low-Swing DDR Strobe' },
      { label: 'Vth Calibration', value: 'Adaptive Vopt & Disparity Retry' },
    ],
    metrics: [
      {
        label: 'Flash Bus Rate',
        shortLabel: '8-16Ch 2.4GT/s',
        value: '2400–3600 MT/s · 8–16 Ch ONFI 5.1',
        category: 'throughput',
        highlight: true,
        benchmarkNote: '8-bit bidirectional DQ + DQS DDR channels interleave CE# dies to hide array tPROG/tR busy time',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 1.6 (pp. 31-32), Sec. 6.3 (pp. 158-160), Sec. 9.1.2 (p. 252)',
      },
      {
        label: 'Adaptive Vopt',
        shortLabel: 'Adaptive Vopt',
        value: '-10% retry lat / +64% P/E cycles',
        category: 'endurance',
        benchmarkNote: 'Per-block Vopt read-retry tracking & dynamic Vpass tuning reduce read-disturb and retry overhead',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.4.4-9.4.5 (pp. 292-297)',
      },
    ],
    deepDetails:
      'Each flash channel connects the SoC to multiple NAND packages over a shared 8-bit or 16-bit bidirectional DQ[7:0] bus with per-die CE# chip enables, CLE/ALE latch strobes, WP#, R/B#, and bidirectional DQS data strobe sampling on both clock edges (ONFI uses CLK + W/R#; Toggle-Mode uses RE# + WE# + DQS). Because I/O power scales as P = 9 * eta * f * C * V^2, modern DDR channels scale I/O voltage from 3 V to 1.8 V and below while interleaving transfers across dies so the channel bus stays busy during 200 us page program intervals. When hard ECC fails, the channel controller executes Read-Retry by shifting read reference voltages (Vth) using per-block Sampling-Based Adaptive Vopt tables or Disparity-Based Vinitial binary search (Vb -> Va/Vc) to minimize read-retry latency.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Read-Retry Vth Reference Table & ONFI/Toggle Channel Targets',
      subtitle: 'Per-retry Vref shifts (mV) and disparity/adaptive Vopt entries issued over CLE/ALE/DQ',
      sourceColumnLabel: 'Retry Stage / Voltage',
      targetColumnLabel: 'Vref Shift / Target',
      metaColumnLabel: 'Channel / Decode Effect',
      entries: [
        {
          id: 'vth-retry-0',
          sourceKey: 'R0: Vinitial (Adaptive Vopt)',
          sourceHex: '0x00',
          targetValue: 'Vopt_blk (0 mV offset)',
          targetHex: '0x0000',
          meta: 'Hard Decode (1st Read)',
          status: 'valid',
        },
        {
          id: 'vth-retry-1',
          sourceKey: 'R1: Retention Left-Shift (-1dV)',
          sourceHex: '0x01',
          targetValue: 'Vinitial - 1*dV',
          targetHex: '0xFFF0',
          meta: 'Lower Vref (SILC charge loss)',
          status: 'remapped',
        },
        {
          id: 'vth-retry-2',
          sourceKey: 'R2: Retention Left-Shift (-2dV)',
          sourceHex: '0x02',
          targetValue: 'Vinitial - 2*dV',
          targetHex: '0xFFE0',
          meta: 'Deep Retention Recovery',
          status: 'remapped',
        },
        {
          id: 'vth-retry-3',
          sourceKey: 'R3: Read-Disturb Right-Shift (+1dV)',
          sourceHex: '0x03',
          targetValue: 'Vinitial + 1*dV',
          targetHex: '0x0010',
          meta: 'Higher Vref (ER/P1 disturb)',
          status: 'pending',
        },
        {
          id: 'vth-retry-4',
          sourceKey: 'S1: LDPC Soft Level 1 (Vref1)',
          sourceHex: '0x11',
          targetValue: 'Vref +/- dV_LLR1',
          targetHex: '0x0024',
          meta: '3 Vth Bins (R0..R2) -> LLR',
          status: 'hit',
        },
        {
          id: 'vth-retry-5',
          sourceKey: 'S2: LDPC Soft Level 2 (Vref2)',
          sourceHex: '0x12',
          targetValue: 'Vref +/- dV_LLR2',
          targetHex: '0x0038',
          meta: '4 Vth Bins (R0..R3) -> LLR',
          status: 'hit',
        },
        {
          id: 'vth-retry-6',
          sourceKey: 'Disp: Binary Search (Vb/Va/Vc)',
          sourceHex: '0x20',
          targetValue: '50% LSB / 25% ER,P3',
          targetHex: '0x0050',
          meta: 'Disparity Vinitial Calibration',
          status: 'valid',
        },
        {
          id: 'vth-retry-7',
          sourceKey: 'Vpass: Adaptive Read-Disturb',
          sourceHex: '0x30',
          targetValue: 'Vpass_min(Block Age)',
          targetHex: '0x0065',
          meta: 'Lowers Vpass - Vth stress',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 1.4.2, Sec. 1.6, Sec. 6.3, Sec. 9.1.2, Sec. 9.4.4-9.4.5',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'ONFI / Toggle DDR Pinout',
            value: 'DQ[7:0], DQS, CE#, CLE, ALE, WP#, R/B#',
            description:
              'ONFI uses CLK + W/R#; Toggle-Mode uses RE# + WE# + bidirectional DQS strobing data on both edges.',
          },
          {
            name: 'Adaptive Vopt & Disparity Vinitial',
            description:
              'Disparity search locates Vb (50% LSB=0) then Va/Vc (25% cells); adaptive sampling tracks last-programmed page Vopt (-dV/+dV) to cut retry latency by 10% and raise P/E endurance by 64%.',
          },
          {
            name: 'Dynamic Vpass Tuning',
            description:
              'Lowers unselected-wordline Vpass aggressively at low retention age where ECC has unused margin, reducing read-disturb errors.',
          },
        ],
        notes:
          'Channel die interleaving pipelines command/data phases across multiple CE# targets while active dies execute tPROG/tR.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 1.6 pp. 31-32, Sec. 6.3 pp. 158-160, Sec. 9.4.4-9.4.5 pp. 292-297',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 6.3 (pp. 158-160), Sec. 9.1.2 (p. 252), and Sec. 9.4.4-9.4.5 (pp. 292-297)',
  },
  {
    id: 'ssd-pmic-plp-hw',
    name: 'Enterprise PMIC & Tantalum PLP Hold-Up Capacitor Array',
    shortLabel: 'PMIC & PLP Caps',
    category: 'power-hardware',
    planeTags: ['mutation-fault', 'oob-management', 'control-admin'],
    parentId: 'ssd-soc-platform',
    zoneColor: '#F59E0B',
    iconType: 'battery-charging',
    summary:
      '12V->0.8V/1.2V/2.5V multi-phase buck PMIC, PCIe PWRBRK# emergency monitor, and 35V Polymer Tantalum bank storing ~60 mJ hold-up energy for DRAM->NAND flush.',
    deepDetails:
      'Board-level Enterprise Power Management IC (PMIC, OCP Log C6h CITYPE-5 = 0004h) paired with a boosted 35V Polymer Tantalum hold-up capacitor array (CITYPE-7 = 0006h). Under normal operation, synchronous buck regulators step the 12V EDSFF/U.3 main rail down to 0.8V SoC Core, 1.2V LPDDR5/ONFI I/O, and 2.5V/3.3V NAND VCC while trickle-charging the 35V tantalum bank (~60–120 mJ usable energy: E = 0.5 * C * (Vinit^2 - Vmin^2)). Monitors input UVLO (`PFAIL_N`), EDSFF `PWRDIS`, and PCIe `PWRBRK#` (Emergency Power Reduction State per PCIe 6.0 Sec. 6.24): on sudden 12V loss, the PMIC seamlessly reverses its boost converter into a 35V->12V/sub-rail hold-up buck, asserts `PFAIL_N` IRQ to the SoC, sheds host PCIe PHY load, and sustains LPDDR5 + NAND rails for 10–25 ms so 100% of acknowledged dirty DRAM buffers and FTL journals flush to non-volatile SLC NAND. Every 15 minutes (OCP Feature C6h), an integrated discharge-slope ADC measures true capacitance and ESR health without degrading I/O, updating SMART-19 Capacitor Health %.',
    visualArchetype: 'capacitor-pmic',
    specs: [
      { label: 'Buck Rails', value: '12V -> 0.8V Core / 1.2V / 2.5V' },
      { label: 'Hold-Up Bank', value: '35V Polymer Tantalum (~60 mJ)' },
      { label: 'Control Signals', value: 'PWRBRK# · PFAIL_N · PWRDIS' },
      { label: 'Health Telemetry', value: '15-Min ESR/Cap ADC (SMART-19)' },
    ],
    metrics: [
      {
        label: 'PLP Hold-Up',
        shortLabel: 'PLP 100%',
        value: '100% DRAM + FTL flush (10–25 ms)',
        category: 'power',
        highlight: true,
        benchmarkNote: 'E = 0.5·C·(Vinit² − Vmin²), ~60–120 mJ @ 35V Tantalum sustains emergency SLC flush (OCP PLP-1)',
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sec. 7.8 PLP-1..9 (pp. 225-226); PCIe Base 6.0 Sec. 6.24 (pp. 812-815)',
      },
      {
        label: 'Cap Margin',
        shortLabel: 'Cap >1% / 15m',
        value: '> 1% min margin (15-min SMART-19)',
        category: 'reliability',
        highlight: true,
        benchmarkNote: 'Periodic discharge-slope ADC verifies true energy margin every 15 min without I/O penalty (PLP-6/7)',
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sec. 4.8.6 SMART-19 & Sec. 7.8 PLP-4..7 (pp. 35, 225-226)',
      },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Enterprise PMIC Rail, PWRBRK# & 35V Tantalum PLP Telemetry Register',
      subtitle: '35V Boost Bank Voltage, Buck Power-Good Mask, PCIe PWRBRK# State, and PLP Emergency Flush Trigger',
      bitWidth: 32,
      fields: [
        {
          id: 'pmic-vcap-mv',
          name: 'VCAP_BOOST_100MV',
          msb: 31,
          lsb: 20,
          valueHex: '0x15E',
          description:
            'Polymer Tantalum PLP capacitor bank voltage in 100 mV units (0x15E = 350 -> 35.0 V nominal charged hold-up rail).',
        },
        {
          id: 'pmic-energy-mj',
          name: 'HOLDUP_MARGIN_PCT',
          msb: 19,
          lsb: 12,
          valueHex: '0x6E',
          description:
            'Measured usable hold-up energy margin (~66 mJ vs 60 mJ flush budget = 110% / 0x6E exported to Log C0h SMART-19).',
        },
        {
          id: 'pmic-rail-pg',
          name: 'BUCK_PG_MASK',
          msb: 11,
          lsb: 8,
          valueHex: '0xF',
          valueBin: '1111',
          description:
            'Multi-phase buck Power-Good bitmap: b0=0.8V SoC, b1=1.2V LPDDR5, b2=1.2V ONFI VCCQ, b3=2.5V NAND VCC.',
        },
        {
          id: 'pmic-pwrbrk-n',
          name: 'PWRBRK_N_PIN',
          msb: 7,
          lsb: 6,
          valueHex: '0x1',
          valueBin: '01',
          description:
            'PCIe 6.0 Sec. 6.24 PWRBRK# Emergency Power Reduction input: 01b=Deasserted (Normal), 00b=Asserted (Immediate Throttle).',
          enumOptions: [
            { label: '00b PWRBRK# Asserted (Emergency Throttle)', value: 'emergency', hex: '0x0' },
            { label: '01b PWRBRK# Deasserted (Nominal)', value: 'nominal', hex: '0x1' },
          ],
        },
        {
          id: 'pmic-plp-state',
          name: 'PLP_SWITCHOVER_FSM',
          msb: 5,
          lsb: 2,
          valueHex: '0x1',
          valueBin: '0001',
          description:
            'PMIC hold-up state machine: 0x1 Charged Armed, 0x2 15-Min Margin Test, 0x4 Hold-Up Discharging (DRAM->NAND Flush), 0x8 Fault.',
          enumOptions: [
            { label: '0x1 Armed (35V Charged)', value: 'armed', hex: '0x1' },
            { label: '0x2 15-Min ADC Health Check', value: 'health-test', hex: '0x2' },
            { label: '0x4 Hold-Up Emergency Flush', value: 'discharging', hex: '0x4' },
            { label: '0x8 Cap Fault -> ROM/WTM', value: 'fault', hex: '0x8' },
          ],
        },
        {
          id: 'pmic-pfail-irq',
          name: 'PFAIL_FLUSH_IRQ',
          msb: 1,
          lsb: 0,
          valueHex: '0x0',
          valueBin: '00',
          description:
            'Bit 1: 12V UVLO detected (<10.4V); Bit 0: Emergency DRAM->SLC NAND flush NMI asserted (increments SMART-24).',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: 'Sec. 4.8.6 (SMART-19/24), Sec. 4.8.13 (Log C6h CITYPE-5/7) & Sec. 7.8 (PLP-1..9)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'CITYPE-5 PMIC (0004h) & CITYPE-7 Capacitor (0006h)',
            offset: 'Log C6h Byte 64+',
            description:
              'Hardware Component Log C6h mandates vendor, revision, and lot traceability descriptors for all on-board PMICs and PLP capacitors (HWCOMP-3).',
          },
          {
            name: 'PLP-1 / PLP-4 / PLP-6 Energy Margin',
            offset: 'Log C0h Bytes 129:128 & 175:160',
            description:
              'Measures true capacitor discharge energy margin every 15 min while keeping reserve energy to survive a power loss mid-test.',
          },
        ],
        notes: 'EDSFF E1.S/E1.L/E3/E2 also mandate `PWRDIS` support independent of 3.3Vaux LEDs (FFE1S-7/9).',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 4.8.6 (pp. 34-36), Sec. 4.8.13 (pp. 79-81), Sec. 7.8 (pp. 225-226), Sec. 10.5 (p. 236)',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.24 Emergency Power Reduction State (Table 6-16, Fig. 6-27)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'PWRBRK# Emergency Power Reduction',
            value: 'Form-Factor Signal / Power Budgeting Cap',
            description:
              'Hardware fail-safe signal commanding immediate device power reduction to prevent chassis PSU overload before UVLO trip.',
          },
        ],
        notes: 'Overrides software slot power limits when asserted on EDSFF / CEM connectors.',
        sourceCitation: 'PCIe Base Specification Rev. 6.0, Section 6.24 (pp. 812-815)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sec. 4.8.13 & 7.8 (pp. 79-81, 225-226); PCIe Base 6.0 Sec. 6.24 (pp. 812-815)',
  },
  {
    id: 'ssd-nor-spi-boot',
    name: 'Dual-Slot QSPI NOR Boot & Secure Recovery Flash',
    shortLabel: 'QSPI NOR Boot',
    category: 'boot-hardware',
    planeTags: ['control-admin', 'security-crypto', 'mutation-fault'],
    parentId: 'ssd-soc-platform',
    zoneColor: '#8B5CF6',
    iconType: 'disc',
    summary:
      'On-board Quad-SPI NOR flash hosting stage-1 bootloader images, CNSA 2.0 signed active/backup FW headers, DICE fuse manifests, and panic rescue logs.',
    deepDetails:
      'Dedicated on-board 64–128 Mb x4 Quad-SPI (133 MHz DDR/SDR) NOR flash chip coupled to the SoC immutable Mask ROM Bootloader (CRTM). Because main 3D TLC NAND arrays require complex ONFI training, Vth calibration, and FTL bad-block discovery before reliable reads, QSPI NOR provides deterministic instant-on XIP/DMA boot access within milliseconds of power-good so PCIe link training and Identify Controller complete well inside OCP TTR-1 (<= 1 s). Partitioned into redundant signed Stage-1 Bootloader Slots A & B (dual CNSA 1.0 ECDSA/RSA + CNSA 2.0 ML-DSA-87 signatures with hardware SVN anti-rollback), DICE/SPDM certificate & hardware component lot manifests (Log C6h), and an emergency Panic/Assert Rescue Header allowing Admin Queue and Log C1h/08h readout even when main NAND FTL fails to mount (OCP CRASH-2).',
    visualArchetype: 'register-bank',
    specs: [
      { label: 'SPI Interface', value: 'x4 QSPI @ 133 MHz (66 MB/s)' },
      { label: 'NOR Capacity', value: '128 Mb (16 MiB) SECDED ECC' },
      { label: 'Partitions', value: 'CRTM Hdr · Slot A/B · Panic Log' },
      { label: 'Crypto Root', value: 'CNSA 1.0 + ML-DSA-87 + SVN' },
    ],
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'QSPI NOR Flash Partition & Secure Boot Slot Map',
      subtitle: '16 MiB QSPI NOR Layout | Mask ROM CRTM -> Signed Boot Slots A/B + Panic Rescue Region',
      sourceColumnLabel: 'NOR Offset / Region',
      targetColumnLabel: 'Image / Security Payload',
      metaColumnLabel: 'Auth / Status',
      entries: [
        {
          id: 'nor-region-rom-vec',
          sourceKey: '0x0000_0000 (64 KiB)',
          sourceHex: 'WP:LOCKED',
          targetValue: 'Stage-0 CRTM Descriptor & Key Revocation Fuse Mirror',
          targetHex: '5+ Keys',
          meta: 'Immutable RoT (SBT-5)',
          status: 'valid',
        },
        {
          id: 'nor-region-slot-a',
          sourceKey: '0x0001_0000 (4 MiB)',
          sourceHex: 'SLOT_A',
          targetValue: 'Active Stage-1 FW Bootloader v1.4.2 (ML-DSA-87 Signed)',
          targetHex: 'SVN=0x03',
          meta: 'Verified Active Boot',
          status: 'hit',
        },
        {
          id: 'nor-region-slot-b',
          sourceKey: '0x0041_0000 (4 MiB)',
          sourceHex: 'SLOT_B',
          targetValue: 'Staged / Backup Recovery Bootloader v1.5.0',
          targetHex: 'SVN=0x03',
          meta: 'Fallback / Hitless Ready',
          status: 'valid',
        },
        {
          id: 'nor-region-dice-c6',
          sourceKey: '0x0081_0000 (1 MiB)',
          sourceHex: 'MFG_DATA',
          targetValue: 'DICE DeviceCert + Log C6h HW Component Lot Table',
          targetHex: 'CRC32:OK',
          meta: 'Factory Provisioned',
          status: 'valid',
        },
        {
          id: 'nor-region-panic-c1',
          sourceKey: '0x0091_0000 (2 MiB)',
          sourceHex: 'PANIC_HDR',
          targetValue: 'CRASH-2 Safe-Mode Stub & Log C1h / TELRI Panic Header',
          targetHex: 'ERR:0x00',
          meta: 'Clean (Armed for Dump)',
          status: 'pending',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: 'Sec. 4.11 (FWUP-6..9), Sec. 7.3 (TTR-1), Sec. 7.4 (CRASH-2) & Sec. 12.2 (SBT-1..5)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SBT-1..5 Hardware Secure Boot',
            value: 'CNSA 1.0 + CNSA 2.0 (ML-DSA-87)',
            description:
              'Immutable hardware boot flow verifies NOR/NAND firmware signatures against immutable root keys and enforces SVN anti-rollback (FWUP-8).',
          },
          {
            name: 'TTR-1 & CRASH-2 Safe-Mode Boot',
            value: 'Identify <= 1 s | Safe Admin Access',
            description:
              'Enables sub-second PCIe/Identify bring-up before full FTL mount and preserves Admin/Log C1h readout if main NAND FTL panics.',
          },
        ],
        notes: 'Redundant physical copies (FWUP-9) protect boot firmware against single-sector NOR/NAND corruption.',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 4.11 (pp. 158-160), Sec. 7.3-7.4 (pp. 222-223), Sec. 12.2 (pp. 254-255)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sec. 4.11, 7.3-7.4 & 12.2 (pp. 158-160, 222-223, 254-255); Inside Solid State Drives (2nd Ed.) Sec. 1.5 (p. 27)',
  },
  {
    id: 'nand-package',
    name: '3D NAND Flash Package',
    shortLabel: '3D NAND Pkg',
    category: 'media-package',
    planeTags: ['in-band-data', 'oob-management'],
    parentId: 'ssd-soc-platform',
    zoneColor: '#7C3AED',
    iconType: 'package',
    summary:
      'Multi-die 3D Charge-Trap / Floating-Gate NAND package attached to a controller flash channel.',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'Die Stacking', value: '8–16 Dies / BGA Package' },
      { label: '3D Cell Array', value: '200+ WL Layer BiCS Charge-Trap' },
      { label: 'Signal Integrity', value: 'TSV / Interface Chip Low-SSN' },
      { label: 'Chip Enables', value: 'CE0#–CE7# Interleaved LUNs' },
    ],
    metrics: [
      {
        label: 'Die Stack',
        shortLabel: '4–16 Dies/Pkg',
        value: '4–16 Stacked Dies / BGA Package',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'Enterprise SSDs deploy 4–16 packages; TSV Local Interconnect curbs VSSN = N·L·dI/dt noise',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.3.3-6.4.2 (pp. 160-163), Sec. 9.1.1 (p. 250)',
      },
      {
        label: '3D Wordlines',
        shortLabel: '200+ WL 3D',
        value: '200+ WL BiCS Charge-Trap vertical stack',
        category: 'capacity',
        benchmarkNote: 'Vertical Macaroni-channel Charge-Trap strings replace planar lithography scaling',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Ch. 5 Sec. 5.1 (pp. 121-126)',
      },
    ],
    deepDetails:
      'A TSOP or BGA 3D NAND flash package encapsulates one or more stacked silicon dies (commonly 4-16 packages per SSD, up to 16 dies per package) bonded to a flash channel. Inside 3D NAND, vertical polysilicon-channel strings (BiCS / P-BiCS with Macaroni Body dielectric filler to curb grain-boundary trap variation) pass through stacked Control Gate wordline layers, replacing planar lithography scaling. Package bond-wire inductance (5-10 nH) and 50-100 pF output capacitance create Simultaneous Switching Noise (VSSN = N * L * dI/dt), motivating controlled slew-rate push-pull drivers, lowered I/O supply voltages, and TSV Local Interconnect Bus architectures with an Interface Chip.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: '3D NAND Package Stacked Die & TSV Channel Topology',
      subtitle: '4x2 Die Stack inside BGA Package (CE0#..CE7# targets)',
      columns: 4,
      rows: 2,
      legend: [
        { state: 'active-die', label: 'Selected (CE#=0)', color: '#7C3AED' },
        { state: 'busy-prog', label: 'Busy (R/B#=0)', color: '#D97706' },
        { state: 'standby', label: 'Standby (CE#=1)', color: '#475569' },
      ],
      cells: [
        {
          id: 'pkg-die-0',
          row: 0,
          col: 0,
          label: 'LUN0',
          hex: 'CE0#',
          state: 'active-die',
          tooltip: 'Die 0 active on DQ[7:0]/DQS channel bus',
        },
        {
          id: 'pkg-die-1',
          row: 0,
          col: 1,
          label: 'LUN1',
          hex: 'CE1#',
          state: 'busy-prog',
          tooltip: 'Die 1 executing interleaved tPROG (~200 us)',
        },
        {
          id: 'pkg-die-2',
          row: 0,
          col: 2,
          label: 'LUN2',
          hex: 'CE2#',
          state: 'standby',
          tooltip: 'Die 2 standby',
        },
        {
          id: 'pkg-die-3',
          row: 0,
          col: 3,
          label: 'LUN3',
          hex: 'CE3#',
          state: 'standby',
          tooltip: 'Die 3 standby',
        },
        {
          id: 'pkg-die-4',
          row: 1,
          col: 0,
          label: 'LUN4',
          hex: 'CE4#',
          state: 'busy-prog',
          tooltip: 'Die 4 executing interleaved erase/program',
        },
        {
          id: 'pkg-die-5',
          row: 1,
          col: 1,
          label: 'LUN5',
          hex: 'CE5#',
          state: 'standby',
          tooltip: 'Die 5 standby',
        },
        {
          id: 'pkg-die-6',
          row: 1,
          col: 2,
          label: 'LUN6',
          hex: 'CE6#',
          state: 'standby',
          tooltip: 'Die 6 standby',
        },
        {
          id: 'pkg-die-7',
          row: 1,
          col: 3,
          label: 'LUN7',
          hex: 'CE7#',
          state: 'standby',
          tooltip: 'Die 7 (Parity Die option in superpage RAID)',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Ch. 5 (Sec. 5.1, pp. 121-126), Sec. 6.3.3-6.4.2, Sec. 9.1.1',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: '3D BiCS / P-BiCS Macaroni Channel',
            description:
              'Vertical gate-all-around Charge Trap strings; P-BiCS U-shaped strings improve tunnel oxide retention and top source-line resistance.',
          },
          {
            name: 'TSV Local Interconnect & SSN',
            value: 'VSSN = N * L * dI/dt',
            description:
              'Through-Silicon Via die stacking with an Interface Chip isolates heavy channel capacitance from inner NAND dies.',
          },
        ],
        notes:
          'Typical enterprise SSDs pack 4-16 NAND packages with up to 16 dies per package.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 5 pp. 121-126, Sec. 6.3.3-6.4.2 pp. 160-163, Sec. 9.1.1 p. 250',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Ch. 5 Sec. 5.1 (pp. 121-126), Sec. 6.3.3 (p. 160), & Sec. 9.1.1 (p. 250)',
  },
  {
    id: 'nand-die',
    name: '3D NAND Silicon Die (LUN)',
    shortLabel: 'NAND Die (LUN)',
    category: 'media-die',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'nand-package',
    zoneColor: '#6D28D9',
    iconType: 'microchip',
    summary:
      'Independent NAND execution unit supporting multi-plane concurrent read/program/erase and die-interleaved ops.',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'Die Density', value: '1 Tb (128 GiB) 3D TLC LUN' },
      { label: 'Plane Count', value: '4 Concurrent Planes / Die' },
      { label: 'Array Timings', value: 'tR 45 µs / tPROG 650 µs' },
      { label: 'Die Telemetry', value: 'SMART-36..38 Health & Offline' },
    ],
    metrics: [
      {
        label: 'Endurance (PEC)',
        shortLabel: '3K–10K PEC',
        value: 'TLC 3K–10K / QLC 1K–3K P/E cycles',
        category: 'endurance',
        highlight: true,
        benchmarkNote: 'Enterprise 3D TLC/QLC endurance range; fleet die health tracked in OCP SMART-30 & SMART-36..38',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.3 (p. 271); OCP DSSD v2.8 SMART-36..38 (pp. 36-37)',
      },
      {
        label: 'Die Interleave',
        shortLabel: '4–8 LUNs/Ch',
        value: '4–8 LUNs / Channel (independent CE#)',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Independent LUN execution overlaps array tR/tPROG across CE# targets to saturate channel DQ bus',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.1-6.2 (pp. 150-155), Sec. 9.1.1 (p. 250)',
      },
      {
        label: 'Die Density',
        shortLabel: '1 Tb / LUN',
        value: '1 Tb (128 GiB) 3D TLC LUN',
        category: 'capacity',
        benchmarkNote: 'Independent execution unit housing 4 planes, Command Interface FSM, and HV charge pumps',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.1-6.2 (pp. 150-155)',
      },
    ],
    deepDetails:
      'A NAND silicon die (Logical Unit, LUN) operates independently of other dies on the channel when selected via CE#. Internally, its periphery integrates a Command Interface (CI) FSM clocked by WE# and driven by CLE/ALE/CE#/RE#/WP#/DQ[7:0], an internal microcontroller executing read/program/erase algorithms from ROM/Code RAM, a Test Interface (TI), high-voltage charge pumps/regulators, and a pipelined high-speed datapath (DP_UP/DP_DW latches) serving 1 to 4 planes. OCP DSSD v2.8 monitors die-level fleet health via SMART-36 (Total Media Dies), SMART-37 (Media Die Failure Tolerance), SMART-38 (Media Dies Offline), and SMART-30 (Proactive Bad Die Retirement).',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'NAND Die (LUN) Multi-Plane & Periphery Array',
      subtitle: '4-Plane Die Floorplan (Planes 0-3 + CI/Micro/HV Periphery)',
      columns: 2,
      rows: 2,
      legend: [
        { state: 'plane-read', label: 'Plane Reading', color: '#0284C7' },
        { state: 'plane-prog', label: 'Plane Programming', color: '#7C3AED' },
        { state: 'plane-idle', label: 'Plane Idle', color: '#475569' },
      ],
      cells: [
        {
          id: 'die-pln-0',
          row: 0,
          col: 0,
          label: 'Plane 0',
          hex: '0x0',
          state: 'plane-read',
          tooltip: 'Plane 0 executing multi-plane pipelined read',
        },
        {
          id: 'die-pln-1',
          row: 0,
          col: 1,
          label: 'Plane 1',
          hex: '0x1',
          state: 'plane-read',
          tooltip: 'Plane 1 executing concurrent multi-plane read',
        },
        {
          id: 'die-pln-2',
          row: 1,
          col: 0,
          label: 'Plane 2',
          hex: '0x2',
          state: 'plane-prog',
          tooltip: 'Plane 2 ISPP program active',
        },
        {
          id: 'die-pln-3',
          row: 1,
          col: 1,
          label: 'Plane 3',
          hex: '0x3',
          state: 'plane-idle',
          tooltip: 'Plane 3 idle / ready for next command',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 6.1-6.2 (Fig. 6.1-6.7), Sec. 9.1.1',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Command Interface (CI) & Micro',
            description:
              'Decodes CLE/ALE/WE#/RE# sequences; when busy (R/B#=0), accepts only reset or testmode entry commands.',
          },
          {
            name: '1-4 Planes per Die',
            description:
              'Planes share the die I/O bus in pipelined cycles and execute array read/program/erase concurrently.',
          },
        ],
        notes:
          'Pipelined DP_UP/DP_DW and IO CONTROL latches overcome >10 mm die propagation delays during high-speed DDR transfers.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 6.1-6.2 pp. 150-155, Sec. 9.1.1 pp. 250-251',
      },
      {
        specName: 'OCP Datacenter NVMe SSD v2.8',
        sectionRef: 'Sec. 4.8.6 (SMART-30, SMART-36..38), Sec. 4.15.3.4 (EVTDEF-3)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SMART-36..38 Die Health Counters',
            offset: 'Log C0h Bytes 221:216',
            size: '6 B',
            access: 'RO',
            description:
              'Total Media Dies (217:216), Media Die Failure Tolerance (219:218), and Media Dies Offline (221:220).',
          },
          {
            name: 'SMART-30 Proactive Bad Die Retirement',
            offset: 'Log C0h Bytes 135:134',
            size: '2 B',
            access: 'RO',
            description:
              'Saturating count of dies proactively retired offline upon predicted failure.',
          },
        ],
        notes:
          'NAND Hang event injection maps to EVTDEF-3 (01h).',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.8.6 pp. 36-37, Sec. 4.15.3.4 p. 76',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 6.1-6.2 (pp. 150-155) & Sec. 9.1.1 (p. 250); OCP DSSD v2.8 Sec. 4.8.6 (pp. 36-37)',
  },
  {
    id: 'nand-plane',
    name: 'NAND Plane & Page/Cache Data Registers',
    shortLabel: 'NAND Plane',
    category: 'media-plane',
    planeTags: ['in-band-data', 'mutation-fault'],
    parentId: 'nand-die',
    zoneColor: '#9333EA',
    iconType: 'layers',
    summary:
      'Contains independent sense-amp page buffer & cache register enabling multi-plane pipelined transfers.',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'Data Latches', value: '16 KiB + OOB Page & Cache Reg' },
      { label: 'Concurrency', value: '4-Plane Pipelined R/W/Erase' },
      { label: 'Spare Remap', value: 'Same-Plane OBB/GBB Pool' },
      { label: 'TLC Staging', value: 'Plane-Local SLC Foggy-Fine Buf' },
    ],
    metrics: [
      {
        label: 'Planes / Die',
        shortLabel: '4-Plane IPR',
        value: '2–6 Planes · Independent Plane Read (IPR)',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Multi-plane pipelining overlaps array sensing across planes over the shared die I/O bus',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.1-6.2.3 (pp. 150-155) & Sec. 9.1.1 (p. 250)',
      },
      {
        label: 'Latch Registers',
        shortLabel: '16K Cache Reg',
        value: '16 KiB + OOB Page & Cache Register',
        category: 'efficiency',
        benchmarkNote: 'Dedicated per-plane Page Buffer + Cache Register allows simultaneous DQ bus transfer and array op',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.2.3 Fig. 6.6 (pp. 153-155)',
      },
    ],
    deepDetails:
      'Each plane inside a NAND die comprises hundreds to thousands of flash blocks coupled to a dedicated bank of Sense Amplifiers and Page Buffer / Cache Register latches (one per bitline, tens of thousands in parallel). Planes execute flash operations in parallel and pipeline data transfers over the shared die I/O bus every cycle. Each plane reserves a small pool of spare blocks for same-plane Original Bad Block (OBB) and Growth Bad Block (GBB) remapping so superpage striping never loses plane-level parallelism, and holds plane-local SLC buffers for multi-step TLC foggy-fine programming.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'Plane Page Buffer / Cache Register & Block Pool',
      subtitle: 'Top row: Page Buffer & Cache Latches; Bottom rows: Active, Reserved & Bad Blocks',
      columns: 4,
      rows: 3,
      legend: [
        { state: 'page-buf', label: 'Page Buffer / Cache', color: '#0891B2' },
        { state: 'active-blk', label: 'Active Data Block', color: '#7C3AED' },
        { state: 'slc-buf', label: 'SLC Foggy-Fine Buf', color: '#0D9488' },
        { state: 'reserved', label: 'Reserved Spare Blk', color: '#2563EB' },
        { state: 'gbb', label: 'Bad Block (OBB/GBB)', color: '#E11D48' },
      ],
      cells: [
        {
          id: 'pln-reg-0',
          row: 0,
          col: 0,
          label: 'PB[0:3K]',
          hex: '0x4K',
          state: 'page-buf',
          tooltip: 'Sense-amp Page Buffer latch slice 0',
        },
        {
          id: 'pln-reg-1',
          row: 0,
          col: 1,
          label: 'PB[4K:7K]',
          hex: '0x4K',
          state: 'page-buf',
          tooltip: 'Sense-amp Page Buffer latch slice 1',
        },
        {
          id: 'pln-reg-2',
          row: 0,
          col: 2,
          label: 'CR[0:3K]',
          hex: '0x4K',
          state: 'page-buf',
          tooltip: 'Pipelined Cache Register slice 0 for DQ bus overlap',
        },
        {
          id: 'pln-reg-3',
          row: 0,
          col: 3,
          label: 'CR[4K:7K]',
          hex: '0x4K',
          state: 'page-buf',
          tooltip: 'Pipelined Cache Register slice 1 for DQ bus overlap',
        },
        {
          id: 'pln-blk-0',
          row: 1,
          col: 0,
          label: 'Blk 04',
          hex: 'OPEN',
          state: 'active-blk',
          tooltip: 'Open TLC data block in superblock',
        },
        {
          id: 'pln-blk-1',
          row: 1,
          col: 1,
          label: 'Blk 05',
          hex: 'FULL',
          state: 'active-blk',
          tooltip: 'Closed TLC data block',
        },
        {
          id: 'pln-blk-2',
          row: 1,
          col: 2,
          label: 'Blk 06',
          hex: 'SLC',
          state: 'slc-buf',
          tooltip: 'Plane-local SLC buffer for TLC foggy-fine program',
        },
        {
          id: 'pln-blk-3',
          row: 1,
          col: 3,
          label: 'Blk 07',
          hex: 'OBB',
          state: 'gbb',
          tooltip: 'Original Bad Block (status != 0xFF) remapped to Rsv7F',
        },
        {
          id: 'pln-blk-4',
          row: 2,
          col: 0,
          label: 'Blk 08',
          hex: 'FULL',
          state: 'active-blk',
          tooltip: 'Closed data block',
        },
        {
          id: 'pln-blk-5',
          row: 2,
          col: 1,
          label: 'Blk 09',
          hex: 'GBB',
          state: 'gbb',
          tooltip: 'Runtime Growth Bad Block recovered via superpage XOR',
        },
        {
          id: 'pln-blk-6',
          row: 2,
          col: 2,
          label: 'Rsv 7E',
          hex: 'FREE',
          state: 'reserved',
          tooltip: 'Same-plane reserved spare block',
        },
        {
          id: 'pln-blk-7',
          row: 2,
          col: 3,
          label: 'Rsv 7F',
          hex: 'REMAP',
          state: 'reserved',
          tooltip: 'Same-plane reserved block replacing Blk 07',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 6.1 (Fig. 6.1), Sec. 6.2.3 (Fig. 6.6), Sec. 9.1.1, Sec. 9.1.3.9, Sec. 9.2.4',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Page Buffer & Column Decoder',
            description:
              'Latches data from I/O CONTROL write pulses into per-bitline page buffers for concurrent all-bitline programming.',
          },
          {
            name: 'Same-Plane Reserved Block Pool',
            description:
              'Remaps bad blocks within the same plane so multi-plane superpage bandwidth stays balanced.',
          },
        ],
        notes:
          'Plane-local SLC buffers store intermediate bits during TLC binary -> foggy -> fine programming.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 6.1-6.2.3 pp. 150-155, Sec. 9.1.1 p. 250, Sec. 9.1.3.9 p. 260, Sec. 9.2.4 p. 270',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 6.1-6.2.3 (pp. 150-155), Sec. 9.1.1 (p. 250), & Sec. 9.1.3.9 (p. 260)',
  },
  {
    id: 'nand-block',
    name: '3D NAND Erase Block (Wordline String Matrix)',
    shortLabel: 'NAND Block',
    category: 'media-block',
    planeTags: ['in-band-data', 'mutation-fault'],
    parentId: 'nand-plane',
    zoneColor: '#A855F7',
    iconType: 'blocks',
    summary:
      'Minimum erase unit composed of 3D vertical NAND strings, wordline layers, and P/E cycle wear counters.',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'Erase Timing', value: 'tBERS ~3.5 ms (Verase ~23 V)' },
      { label: 'Block Geometry', value: '256–1024 Pages (128–512 WLs)' },
      { label: 'P/E Endurance', value: '~3,000–5,000 Enterprise TLC' },
      { label: 'Program Order', value: 'Strict Sequential WL Cursor' },
    ],
    metrics: [
      {
        label: 'Erase Time (tBERS)',
        shortLabel: 'tBERS 3–15ms',
        value: '3–15 ms (Verase ~23 V staircase)',
        category: 'latency',
        highlight: true,
        benchmarkNote: 'Minimum erase unit: up to 4 Fowler-Nordheim tunnel pulses + erase verify across shared p-well',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.7 Tables 6.1-6.2 (pp. 181-182), Sec. 9.2.2 (pp. 266-267)',
      },
      {
        label: 'Block Size',
        shortLabel: '16–64 MiB Blk',
        value: '16–64+ MiB (256–1,024 Pages)',
        category: 'capacity',
        highlight: true,
        benchmarkNote: '128–512 wordlines × 32K–64K cells per WL; pages must be programmed strictly sequentially',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.2.2 (pp. 266-267) & Sec. 9.3 (p. 271)',
      },
    ],
    deepDetails:
      'A NAND flash block is the minimum unit of erasure because all cell transistors in the block share a common substrate/p-well biased up to Verase (~23 V staircase, ~1 ms) with wordlines at 0 V to eject electrons back into the ER state via Fowler-Nordheim tunneling (up to 4 erase pulses + erase verify). Structurally, a block contains 128-512 wordline rows (each spanning 32K-64K cells along vertical bitline strings gated by SSL/BLS and GSL/SLS select transistors), yielding 256-1,024 pages per MLC/TLC block. Pages must be programmed sequentially within an open block; worn or read-hot blocks can be dynamically downgraded from TLC (8 states) to MLC (4 states: ER, P3, P5, P7) or SLC to widen Vth margins.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: '3D NAND Block Wordline x Page Matrix (P/E Wear & Validity)',
      subtitle: 'Wordlines WL0..WL3 x Bitline/Sub-pages (Valid, Invalid, Erased, SLC Buffer)',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'valid', label: 'Valid Page', color: '#059669' },
        { state: 'invalid', label: 'Invalid (Stale)', color: '#D97706' },
        { state: 'open-next', label: 'Next Sequential WL', color: '#2563EB' },
        { state: 'erased', label: 'Erased (ER / 0xFF)', color: '#475569' },
        { state: 'slc-mode', label: 'Downgraded SLC/MLC', color: '#0891B2' },
      ],
      cells: [
        {
          id: 'blk-cell-0',
          row: 0,
          col: 0,
          label: 'WL0.L',
          hex: 'PG0',
          state: 'invalid',
          tooltip: 'WL0 LSB page invalidated by host overwrite',
        },
        {
          id: 'blk-cell-1',
          row: 0,
          col: 1,
          label: 'WL0.C',
          hex: 'PG1',
          state: 'valid',
          tooltip: 'WL0 CSB page valid',
        },
        {
          id: 'blk-cell-2',
          row: 0,
          col: 2,
          label: 'WL0.M',
          hex: 'PG2',
          state: 'valid',
          tooltip: 'WL0 MSB page valid',
        },
        {
          id: 'blk-cell-3',
          row: 0,
          col: 3,
          label: 'WL1.L',
          hex: 'PG3',
          state: 'invalid',
          tooltip: 'WL1 LSB page invalidated',
        },
        {
          id: 'blk-cell-4',
          row: 1,
          col: 0,
          label: 'WL1.C',
          hex: 'PG4',
          state: 'invalid',
          tooltip: 'WL1 CSB page invalidated',
        },
        {
          id: 'blk-cell-5',
          row: 1,
          col: 1,
          label: 'WL1.M',
          hex: 'PG5',
          state: 'valid',
          tooltip: 'WL1 MSB page valid',
        },
        {
          id: 'blk-cell-6',
          row: 1,
          col: 2,
          label: 'WL2.L',
          hex: 'PG6',
          state: 'valid',
          tooltip: 'WL2 LSB page valid',
        },
        {
          id: 'blk-cell-7',
          row: 1,
          col: 3,
          label: 'WL2.C',
          hex: 'PG7',
          state: 'open-next',
          tooltip: 'Next sequential page cursor for ISPP program',
        },
        {
          id: 'blk-cell-8',
          row: 2,
          col: 0,
          label: 'WL2.M',
          hex: '0xFF',
          state: 'erased',
          tooltip: 'Erased page awaiting sequential program',
        },
        {
          id: 'blk-cell-9',
          row: 2,
          col: 1,
          label: 'WL3.L',
          hex: '0xFF',
          state: 'erased',
          tooltip: 'Erased page',
        },
        {
          id: 'blk-cell-10',
          row: 2,
          col: 2,
          label: 'WL3.C',
          hex: '0xFF',
          state: 'erased',
          tooltip: 'Erased page',
        },
        {
          id: 'blk-cell-11',
          row: 2,
          col: 3,
          label: 'WL3.M',
          hex: '0xFF',
          state: 'erased',
          tooltip: 'Erased page',
        },
        {
          id: 'blk-cell-12',
          row: 3,
          col: 0,
          label: 'SSL/GSL',
          hex: 'GATE',
          state: 'slc-mode',
          tooltip: 'String Select (SSL) & Ground Select (GSL) vertical string gates',
        },
        {
          id: 'blk-cell-13',
          row: 3,
          col: 1,
          label: 'PE:412',
          hex: '0x19C',
          state: 'valid',
          tooltip: 'Block P/E cycle count (412 of ~1000 TLC nominal)',
        },
        {
          id: 'blk-cell-14',
          row: 3,
          col: 2,
          label: 'RD:8.2K',
          hex: '0x2008',
          state: 'valid',
          tooltip: 'Block read-disturb counter toward read-reclaim limit',
        },
        {
          id: 'blk-cell-15',
          row: 3,
          col: 3,
          label: 'VERASE',
          hex: '23V',
          state: 'slc-mode',
          tooltip: 'Shared p-well Verase up to 23 V with WLs=0 V',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 6.7 (Tables 6.1-6.2), Sec. 9.2.2 (Fig. 9.8), Sec. 9.3, Sec. 9.4.6',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Verase Staircase & Erase Verify',
            value: 'up to 23 V (max 4 pulses)',
            description:
              'Biases common matrix p-well to Verase with WLs=0 V, then verifies Vth <= 0 V across all columns.',
          },
          {
            name: 'P/E Endurance & Cell Downgrade',
            value: '~100k SLC / ~3k MLC / ~1k TLC',
            description:
              'Blocks with high wearout or read-hot traffic can be downgraded from 8-state TLC to 4-state (ER, P3, P5, P7) or 2-state.',
          },
        ],
        notes:
          'Each block spans 128-512 wordlines and 32K-64K cells per wordline.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 6.7 pp. 181-182, Sec. 9.2.2 pp. 266-267, Sec. 9.3 p. 271, Sec. 9.4.6 p. 302',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 6.7 (pp. 181-182), Sec. 9.2.2 (pp. 266-267), & Sec. 9.3 (p. 271)',
  },
  {
    id: 'nand-page',
    name: 'NAND Page, Wordline Decoder & Sense Amplifier',
    shortLabel: 'NAND Page & SA',
    category: 'media-page',
    planeTags: ['in-band-data', 'mutation-fault'],
    parentId: 'nand-block',
    zoneColor: '#C026D3',
    iconType: 'grid-3x3',
    summary:
      'Minimum read/program unit (16 KiB + OOB spare) sensing SLC/TLC/QLC threshold-voltage (Vt) distributions.',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'Page Size', value: '16 KiB Main + ~2 KiB OOB ECC' },
      { label: 'TLC Vth States', value: '8 Gray States (1/2/4 Vread)' },
      { label: 'Program Pulses', value: 'ISPP 16–19 V (dV ~250 mV)' },
      { label: 'Temp Tracking', value: '-1.5 mV/°C Vth Compensation' },
    ],
    metrics: [
      {
        label: 'Read Time (tR)',
        shortLabel: 'tR 35–90µs',
        value: '35–90 µs TLC (1/2/4 Vread cycles)',
        category: 'latency',
        highlight: true,
        benchmarkNote: 'ABL Sense Amp integrates string current across 1 (LSB), 2 (CSB), or 4 (MSB) Vread thresholds',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.5-6.6 (pp. 167-179) & Sec. 9.2.1-9.2.4 (pp. 265-270)',
      },
      {
        label: 'Program (tPROG)',
        shortLabel: 'tPROG 0.3–3ms',
        value: '300 µs–3 ms (ISPP Foggy-Fine)',
        category: 'latency',
        highlight: true,
        benchmarkNote: 'Stepped ISPP pulses (16–19 V, dV ~250 mV) + Vverify across 3-stage TLC foggy-fine sequence',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.8 (pp. 183-188) & Sec. 9.2.4 (p. 270)',
      },
      {
        label: 'Page Geometry',
        shortLabel: '16 KiB + OOB',
        value: '16 KiB Main + ~2 KiB OOB ECC',
        category: 'capacity',
        benchmarkNote: 'Atomic read/program unit holding 4 × 4 KiB logical sectors plus systematic LDPC parity & metadata',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 1.4.1 (p. 24) & Sec. 9.2.1 (p. 265)',
      },
    ],
    deepDetails:
      'A NAND page (4, 8, or 16 KiB main area plus hundreds of bytes of OOB spare per 4 KiB for LDPC/ECC and metadata) is the atomic read and program unit. During read, the Wordline Row Decoder precharges HV NMOS pass-transistor gates (VPRECH -> VBLC boost) to route VPASS (> Vth_max) onto unselected wordlines and VREAD onto the selected wordline while the All-BitLine (ABL) Sense Amplifier integrates string current (tens of nA) on capacitor CSO against comparator VTHSA. Reading TLC cells requires 1 reference voltage (Vd) for LSB, 2 for CSB, and 4 for MSB across 8 Vth states (ER, P1-P7), with temperature-tracking regulators compensating ~-1.5 mV/degC Vth drift. During program, ISPP applies stepped Vprogram pulses (~16-19 V, dV ~250 mV) + Vverify with self-boosted SSL program inhibit and 3-stage TLC foggy-fine programming backed by SLC buffers.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'NAND Page 16 KiB + OOB Spare & TLC Vth Sense-Amp Cells',
      subtitle: 'Row 0-2: 4 KiB User Data Chunks + LDPC Parity + CRC; Row 3: TLC Vth State Distribution',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'user-chunk', label: '4 KiB Main + LDPC', color: '#059669' },
        { state: 'oob-spare', label: 'OOB Parity / Meta', color: '#4F46E5' },
        { state: 'vth-er-p3', label: 'TLC Low Vth (ER..P3)', color: '#0891B2' },
        { state: 'vth-p4-p7', label: 'TLC High Vth (P4..P7)', color: '#9333EA' },
        { state: 'ispp-verify', label: 'ISPP Vverify / Inhibit', color: '#D97706' },
      ],
      cells: [
        {
          id: 'page-cell-0',
          row: 0,
          col: 0,
          label: 'LB0 (4K)',
          hex: 'CW0',
          state: 'user-chunk',
          tooltip: 'Logical Block 0 + systematic LDPC codeword 0-1',
        },
        {
          id: 'page-cell-1',
          row: 0,
          col: 1,
          label: 'LB1 (4K)',
          hex: 'CW1',
          state: 'user-chunk',
          tooltip: 'Logical Block 1 + systematic LDPC codeword 2-3',
        },
        {
          id: 'page-cell-2',
          row: 0,
          col: 2,
          label: 'LB2 (4K)',
          hex: 'CW2',
          state: 'user-chunk',
          tooltip: 'Logical Block 2 + systematic LDPC codeword 4-5',
        },
        {
          id: 'page-cell-3',
          row: 0,
          col: 3,
          label: 'LB3 (4K)',
          hex: 'CW3',
          state: 'user-chunk',
          tooltip: 'Logical Block 3 + systematic LDPC codeword 6-7',
        },
        {
          id: 'page-cell-4',
          row: 1,
          col: 0,
          label: 'OOB:ECC0',
          hex: 'n-k',
          state: 'oob-spare',
          tooltip: 'OOB spare area holding LDPC parity bits for LB0-LB1',
        },
        {
          id: 'page-cell-5',
          row: 1,
          col: 1,
          label: 'OOB:ECC1',
          hex: 'n-k',
          state: 'oob-spare',
          tooltip: 'OOB spare area holding LDPC parity bits for LB2-LB3',
        },
        {
          id: 'page-cell-6',
          row: 1,
          col: 2,
          label: 'OOB:PI',
          hex: '64B',
          state: 'oob-spare',
          tooltip: 'End-to-End DIX/DIF Protection Info & LBA metadata',
        },
        {
          id: 'page-cell-7',
          row: 1,
          col: 3,
          label: 'OOB:CRC',
          hex: 'CRC',
          state: 'oob-spare',
          tooltip: 'NAND FIFO codeword CRC & bad-block status byte (0xFF)',
        },
        {
          id: 'page-cell-8',
          row: 2,
          col: 0,
          label: 'ER (111)',
          hex: 'Va',
          state: 'vth-er-p3',
          tooltip: 'Erased Vth distribution (< Va)',
        },
        {
          id: 'page-cell-9',
          row: 2,
          col: 1,
          label: 'P1 (011)',
          hex: 'Vb',
          state: 'vth-er-p3',
          tooltip: 'TLC state P1 between Va and Vb',
        },
        {
          id: 'page-cell-10',
          row: 2,
          col: 2,
          label: 'P2 (001)',
          hex: 'Vc',
          state: 'vth-er-p3',
          tooltip: 'TLC state P2 between Vb and Vc',
        },
        {
          id: 'page-cell-11',
          row: 2,
          col: 3,
          label: 'P3 (101)',
          hex: 'Vd',
          state: 'vth-er-p3',
          tooltip: 'TLC state P3 between Vc and Vd (LSB boundary)',
        },
        {
          id: 'page-cell-12',
          row: 3,
          col: 0,
          label: 'P4 (100)',
          hex: 'Ve',
          state: 'vth-p4-p7',
          tooltip: 'TLC state P4 between Vd and Ve',
        },
        {
          id: 'page-cell-13',
          row: 3,
          col: 1,
          label: 'P5 (000)',
          hex: 'Vf',
          state: 'vth-p4-p7',
          tooltip: 'TLC state P5 between Ve and Vf',
        },
        {
          id: 'page-cell-14',
          row: 3,
          col: 2,
          label: 'P6 (010)',
          hex: 'Vg',
          state: 'vth-p4-p7',
          tooltip: 'TLC state P6 between Vf and Vg',
        },
        {
          id: 'page-cell-15',
          row: 3,
          col: 3,
          label: 'P7 (110)',
          hex: 'ISPP',
          state: 'ispp-verify',
          tooltip: 'TLC highest state P7 (< Vpass) programmed via Foggy-Fine ISPP',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 1.4.1, Sec. 6.5-6.6, Sec. 6.8, Sec. 6.10, Sec. 9.2.1-9.2.4',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Page Geometry (Main + Spare)',
            value: '4 / 8 / 16 KiB + OOB ECC',
            description:
              'Smallest addressable read/program unit; holds multiple ECC codewords and OOB spare bytes.',
          },
          {
            name: 'ABL Sense Amplifier & WL Decoder',
            value: '-1.5 mV/degC Vth tracking',
            description:
              'HV NMOS pass-transistors transfer GWL voltages to WL; ABL SA integrates string current on CSO and compares against VTHSA.',
          },
          {
            name: 'ISPP & TLC Foggy-Fine Program',
            value: 'VPGM ~16-19 V, dISPP ~250 mV',
            description:
              'Binary -> Foggy -> Fine stepped pulses with Vverify and self-boosted SSL channel inhibit.',
          },
        ],
        notes:
          'TLC reads require 1 Vread (LSB), 2 Vread (CSB), and 4 Vread (MSB) sense cycles across 8 Gray-coded Vth windows.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 1.4.1 p. 24, Sec. 6.5-6.10 pp. 167-192, Sec. 9.2.1-9.2.4 pp. 265-270',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 6.5-6.10 (pp. 167-192) & Sec. 9.2.1-9.2.4 (pp. 265-270)',
  },
];
