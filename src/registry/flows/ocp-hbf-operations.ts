import type { Flow } from '../../schema/atlas';

const SPEC_NAME = 'OCP High Bandwidth Flash (HBF) Specification v0.7.0';

export const flows: Flow[] = [
  {
    id: 'flow-hbf-ucie-axi-host-read',
    title: 'HBF UCIe-A / Virtual AXI Host Read & Multi-Channel Address Map',
    domain: 'ocp-hbf-architecture',
    summary:
      '64B-interleaved global-to-local UCIe channel mapping, Base Die scheduling, TSV transfer, and 16-bank NAND page read',
    triggerPaths: ['llm-weight-interleaved', 'single-channel-64b-read', 'read-retry-recovery'],
    parameters: [
      {
        id: 'readMode',
        label: 'AXI Read Scheduling Hint (ARUSER[2])',
        type: 'enum',
        defaultValue: 'batch',
        options: [
          {
            value: 'batch',
            label: 'Batch Read (ARUSER[2]=1)',
            description: 'Base Die skips accumulation timer and schedules immediately until trailing Regular Read',
          },
          {
            value: 'regular',
            label: 'Regular Read (ARUSER[2]=0)',
            description: 'Base Die accumulates reads up to timer expiry to optimize multi-bank Core Die scheduling',
          },
        ],
      },
      {
        id: 'cacheHit',
        label: 'Base Die 2x 4 KiB Bank Cache Buffer Hit (NCBB=0x01)',
        type: 'boolean',
        defaultValue: false,
      },
      {
        id: 'virtualAxiPorts',
        label: 'Virtual AXI Ports per UCIe Channel (UCONFIG[1:0])',
        type: 'enum',
        defaultValue: '4-ports',
        options: [
          {
            value: '4-ports',
            label: '4 AXI Ports (~1 GHz, 4 KiB Interleave)',
            description: 'UCONFIG.NUM_AXI_PORTS=10b; 64 GB/s raw per virtual AXI port',
          },
          {
            value: '1-port',
            label: '1 AXI Port (~4 GHz)',
            description: 'UCONFIG.NUM_AXI_PORTS=00b; single 256 GB/s raw interface per UCIe channel',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'hbf-read-step-1-global-map',
        title: 'xPU Global-to-Local 64B Channel Interleaving',
        explanation:
          'The host xPU splits an AI/LLM weight or KV tensor across all 16 independent UCIe-A channels in 64B increments (4 KiB * N * 16 channels total parallel read window), ensuring the 64x 64B global addresses within each 4 KiB unit are linearly complete with no duplicates or gaps. Host reads Always-On UCONFIG (0x0058) to confirm Speed Grade 3 (0x04 = 32 GT/s) and configured virtual AXI port count (NUM_AXI_PORTS).',
        focusEntityId: 'host-cpu-core',
        activeEntityIds: ['host-dram-memory', 'host-mmu-tlb', 'host-cpu-core', 'hbf-ucie-phy-ctrl'],
        activeLinkIds: ['bus-tlb-to-dram', 'bus-cpu-to-tlb', 'bus-xpu-to-hbf-ucie'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: 'xPU core prepares 64B-interleaved read descriptors across 16 UCIe channels',
            cellUpdates: [
              {
                cellId: 'cpu-llc-line-0-3',
                state: 'shared',
                label: 'WT64B',
                hex: 'GA->LA',
                tooltip: '64B-interleaved global-to-local HBF read address map',
              },
            ],
          },
          {
            targetEntityId: 'hbf-ucie-phy-ctrl',
            kind: 'BitfieldStrip',
            summary: 'UCONFIG (0x0058): MAX_UCIE_SPEED=0x04 (32 GT/s), NUM_AXI_PORTS=10b (4 ports)',
            bitfieldUpdates: [
              {
                fieldId: 'hbf-ucie-uconfig-speed',
                valueHex: '0x04',
                valueBin: '00000100',
              },
              {
                fieldId: 'hbf-ucie-uconfig-axiports',
                valueHex: '0x2',
                valueBin: '10',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 4.6 & 4.6.1 (pp.22-24); Section 5.9.1.6 (p.67); Section 11.1 (pp.112-114)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'UCONFIG (Always-On 0x0058)',
                offset: '0x0058',
                bits: '[15:8] MAX_UCIE_SPEED, [1:0] NUM_AXI_PORTS',
                access: 'RO',
                description: '0x04 = 32 GT/s (256 GB/s raw/ch); 00b=1 AXI port, 01b=2 ports, 10b=4 ports.',
              },
              {
                name: '64B Interleave Rule (Sec 11.1.2)',
                value: '64 x 64B global addresses = 4 KiB local unit',
                description: '64B offsets inside a 4 KiB unit may arrive non-contiguously but must form a complete linear 4 KiB set.',
              },
            ],
            notes: 'Each of the 16 UCIe channels operates an isolated linear local address space with no cross-channel access.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.6, 5.9.1.6 & 11.1 (pp.22-24, 67, 112-114)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.6, 5.9.1.6 & 11.1 (pp.22-24, 67, 112-114)',
      },
      {
        id: 'hbf-read-step-2-ucie-flit-tx',
        title: 'UCIe-A Format 6 Flit & Virtual AXI AR Issue',
        explanation:
          'The xPU AMLL Adapter converts read descriptors into Virtual AXI AR beats: 36-bit 64B-aligned ARADDR, 14-bit ARID (unique per outstanding 64B read for out-of-order completion), ARLEN (0 for 64B or 0..63 burst), ARUSER[1:0]=2b00 (Flash IO CMD), and ARUSER[2] (Batch vs Regular). The D2D Adapter frames Format 6 Latency-Optimized 256B Flits with per-128B CRC across 64+4 redundant IM_DATA lanes at 32 GT/s (<2 mm reach), and the Base Die ALL Adapter unpacks them into FIFO-credit-controlled AXI queues.',
        focusEntityId: 'hbf-ucie-phy-ctrl',
        activeEntityIds: ['host-cpu-core', 'hbf-ucie-phy-ctrl', 'hbf-axi-link-layer'],
        activeLinkIds: ['bus-xpu-to-hbf-ucie', 'bus-hbf-ucie-to-axi'],
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: 'ALL Adapter enqueues AR Flash IO beats (ARUSER[1:0]=2b00) using link-layer FIFO credits',
            pointerUpdates: [
              { pointerId: 'hbf-axi-head', index: 2 },
              { pointerId: 'hbf-axi-credit', index: 7 },
            ],
            slotUpdates: [
              {
                index: 0,
                label: 'AR Flash IO (Batch)',
                hex: 'ID:0x0041',
                state: 'active',
                meta: 'ARUSER[2:0]=3b100 | 64B Read | LA 0x0000_0000',
              },
              {
                index: 1,
                label: 'AR Flash IO (Reg)',
                hex: 'ID:0x0042',
                state: 'queued',
                meta: 'ARUSER[2:0]=3b000 | 64B Read | LA 0x0000_0040',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.1.1.3 (pp.26-27); Section 5.2.1-5.2.4, Tables 8 & 10-11 (pp.38-42, 54-56)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'ARADDR / ARID / ARLEN',
                bits: '36b ADDR, 14b ID, 8b LEN',
                description: '64B-aligned read address; distinct ARIDs permit out-of-order R responses.',
              },
              {
                name: 'ARUSER[8:0]',
                bits: '[1:0]=2b00, [2]=Batch, [8:6]=Retry',
                description: 'Flash IO CMD packet type, Regular (0) vs Batch (1) read hint, and Retry Stage.',
              },
            ],
            notes: 'Format 6 Latency-Optimized 256B Flits carry link-layer FIFO credit updates in every inflow/outflow header.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.1.1.3 & 5.2.1-5.2.4, Tables 8, 10-11 (pp.26-27, 38-42, 54-56)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.1.1.3 & 5.2.1-5.2.4 (pp.26-27, 38-42, 54-56)',
      },
      {
        id: 'hbf-read-step-3-local-addr-decode',
        title: 'Base Die Local Address Decode & RAW Coherency Check',
        explanation:
          'The Base Die Controller computes Device Logical Unit = HBF UCIe local channel address >> 6 (4 KiB granularity), decoding the lowest 4 bits [3:0] as Bank 0..15 and next 2 bits [5:4] as Die 0..3. Before sensing NAND, it enforces 64B-granularity read-after-write ordering against any pending 4 KiB write accumulator (returning RUSER[5:2]=0xA if a read hits an unaccumulated pending beat) and probes the 2x 4 KiB Cache Buffers per Bank (BUCCAP.NCBB=0x01).',
        focusEntityId: 'hbf-base-die-ctrl',
        activeEntityIds: ['hbf-axi-link-layer', 'hbf-base-die-ctrl'],
        activeLinkIds: ['bus-hbf-axi-to-basedie'],
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-base-die-ctrl',
            kind: 'MappingTable',
            summary: 'Decoded DLU = LA >> 6 into Bank [3:0] and Die [5:4]; checked 2x 4 KiB Bank Cache Buffers',
            mappingUpdates: [
              {
                entryId: 'hbf-map-entry-0',
                meta: 'DLU 0x00 -> Die 0 Bank 0 | Cache Probe',
                status: 'hit',
              },
              {
                entryId: 'hbf-map-entry-1',
                meta: 'DLU 0x01 -> Die 0 Bank 1 | Sense Queue',
                status: 'pending',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Bank Cache Hit',
            condition: 'cacheHit == true (NCBB 2x 4 KiB hit)',
            targetStepId: 'hbf-read-step-4a-cache-hit',
          },
          {
            label: 'Bank Cache Miss',
            condition: 'cacheHit == false (Core Die sense required)',
            targetStepId: 'hbf-read-step-4b-batch-or-reg-sched',
          },
        ],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 4.6 (pp.22-23); Section 5.3.1 (pp.56-57); Section 5.4.3 (p.59)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Device Logical Unit Formula',
                value: 'DLU = Local Addr >> 6',
                description: '4 KiB page unit; bits [3:0] = Bank (16/die), bits [5:4] = Die (4 per group).',
              },
              {
                name: 'Mixed R/W 64B Coherency (Sec 5.4.3)',
                value: 'RUSER[5:2]=0xA on unaccumulated beat',
                description: 'Reads hitting accumulated 64B beats return staged data; hitting missing beats returns 0xA.',
              },
            ],
            notes: '2x 4 KiB cache buffers per bank allow one page to stream to the host while the next senses.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.6, 5.3.1 & 5.4.3 (pp.22-23, 56-57, 59)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.6, 5.3.1 & 5.4.3 (pp.22-23, 56-57, 59)',
      },
      {
        id: 'hbf-read-step-4a-cache-hit',
        title: 'Base Die Bank Cache Hit (Immediate 64B R Beat)',
        explanation:
          'Because the target 4 KiB page is already resident in one of the bank’s 2x 4 KiB Base Die Cache Buffers (BUCCAP.NCBB=0x01) with no 64B RAW hazard, the Base Die skips Core Die sensing and serves the 64B beat immediately. Host software should consume all 64x 64B beats of the first 4 KiB page before issuing a 3rd 4 KiB address to that bank to avoid evicting the first buffer.',
        focusEntityId: 'hbf-base-die-ctrl',
        activeEntityIds: ['hbf-axi-link-layer', 'hbf-base-die-ctrl'],
        activeLinkIds: ['bus-hbf-axi-to-basedie'],
        whenParams: { cacheHit: true },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-base-die-ctrl',
            kind: 'MappingTable',
            summary: 'Base Die 2x 4 KiB Cache Hit on DLU 0x00 (D0:B0) — Core Die sense bypassed',
            mappingUpdates: [
              {
                entryId: 'hbf-map-entry-0',
                meta: 'NCBB=0x01 Base Die 2x 4 KiB Cache Hit — Core Die Sense Bypassed (Immediate 64B RDATA)',
                status: 'hit',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Return AXI R Data',
            condition: 'Cache hit -> skip TSV/NAND sense',
            targetStepId: 'hbf-read-step-7-axi-r-resp',
          },
        ],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.3.1 #5a, #7 & #8 (p.57); Section 5.9.2.1 BUCCAP.NCBB (p.70)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'BUCCAP.NCBB',
                offset: 'MMIO 0x0000',
                bits: '[39:36]',
                value: '0x01 (2 Cache Buffers/Bank)',
                description: 'Each Cache Buffer holds one 4 KiB NAND page in the Base Die.',
              },
            ],
            notes: 'Reading the complete first 4 KiB page before opening a 3rd page prevents thrashing the 2-entry bank cache.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.3.1 (p.57) & Section 5.9.2.1 (p.70)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.3.1 (p.57) & Section 5.9.2.1 (p.70)',
      },
      {
        id: 'hbf-read-step-4b-batch-or-reg-sched',
        title: 'Batch Read Immediate Schedule vs Regular Timer Accumulation',
        explanation:
          'On a cache miss, the Base Die enforces strict per-bank sense ordering so prior Core Die reads on that bank finish first. With Batch Read (ARUSER[2]=1), the Base Die bypasses the accumulation timer and dispatches all queued batch reads together immediately upon seeing a trailing Regular Read (ARUSER[2]=0); Regular Reads accumulate up to timer expiry to coalesce Core Die bank accesses.',
        focusEntityId: 'hbf-base-die-ctrl',
        activeEntityIds: ['hbf-axi-link-layer', 'hbf-base-die-ctrl', 'hbf-tsv-channel-fabric'],
        activeLinkIds: ['bus-hbf-axi-to-basedie', 'bus-hbf-basedie-to-tsv'],
        whenParams: { cacheHit: false },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-tsv-channel-fabric',
            kind: 'CellMatrix',
            summary: 'Channel 0..15 TSV bundles scheduled for Core Die sense',
            cellUpdates: [
              {
                cellId: 'hbf-tsv-ch-0',
                state: 'active',
                tooltip: 'TSV-CH0 — Active scheduled Core Die sense burst',
              },
              {
                cellId: 'hbf-tsv-ch-1',
                state: 'active',
                tooltip: 'TSV-CH1 — Parallel channel Core Die sense burst',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.3.1 #5b-#6 & Section 5.3.2 (p.57)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Batch Read vs Regular Read',
                bits: 'ARUSER[2]',
                description: '1=Batch Read (immediate schedule on trailing Regular Read); 0=Regular Read (timer-accumulated).',
              },
            ],
            notes: 'Sense ordering is strictly preserved within each bank, while independent banks and channels run concurrently.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.3.1-5.3.2 (p.57)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.3.1-5.3.2 (p.57)',
      },
      {
        id: 'hbf-read-step-5-tsv-nand-sense',
        title: 'TSV Vertical Sense & 16-Die / 16-Bank Core NAND Read',
        explanation:
          'The Base Die Controller sends the 4 KiB sense command over the vertical TSV bus (with active TSV redundancy mapping) into the target Core Die and 16-bank NAND array. Across 16 UCIe channels in parallel, 4 KiB * N * 16 pages are sensed in one HBF read latency into the Base Die bank cache buffers while per-block Read-Refresh Counters increment.',
        focusEntityId: 'hbf-nand-channel-bank',
        activeEntityIds: ['hbf-base-die-ctrl', 'hbf-tsv-channel-fabric', 'hbf-core-nand-stack', 'hbf-nand-channel-bank'],
        activeLinkIds: ['bus-hbf-basedie-to-tsv', 'bus-hbf-tsv-to-core'],
        whenParams: { cacheHit: false },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-nand-channel-bank',
            kind: 'CellMatrix',
            summary: 'Die 1 Banks 4..7 actively sensing 4 KiB NAND pages in parallel',
            cellUpdates: [
              {
                cellId: 'hbf-nand-d1-b4',
                state: 'sensing',
                tooltip: 'D1:B4 — Parallel 4 KiB Core Die sense active',
              },
              {
                cellId: 'hbf-nand-d1-b5',
                state: 'sensing',
                tooltip: 'D1:B5 — Parallel 4 KiB Core Die sense active',
              },
              {
                cellId: 'hbf-nand-d1-b6',
                state: 'sensing',
                tooltip: 'D1:B6 — Parallel 4 KiB Core Die sense active',
              },
              {
                cellId: 'hbf-nand-d1-b7',
                state: 'sensing',
                tooltip: 'D1:B7 — Parallel 4 KiB Core Die sense active',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 4.3-4.4 (pp.17-19); Section 11.1.1 (p.112); Section 13.1.1 (p.125)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Parallel LLM Weight Read',
                value: '4 KiB * N * 16 Channels',
                description: 'All 16 UCIe channels and N parallel banks/planes sense QKV/Output/Gate-Up/Down pages concurrently.',
              },
            ],
            notes: 'No TSV traffic crosses between the 16 independent host channels.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.3-4.4, 11.1.1 & 13.1.1 (pp.17-19, 112, 125)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.3-4.4, 11.1.1 & 13.1.1 (pp.17-19, 112, 125)',
      },
      {
        id: 'hbf-read-step-6-ecc-and-retry',
        title: 'Base Die ECC Decode, CECC Refresh Warning & Read-Retry',
        explanation:
          'The Base Die ECC engine validates each 4 KiB page. If correctable errors cross threshold (CECC), data returns valid with RUSER[5:2]=0x5 and RUSER[8:6]=0x1 (Read Count > Max_Read_Threshold) or 0x2 (block health), signaling the host to refresh the block. If UECC requires host-driven read retry, Base Die returns RUSER[5:2]=0x6 with the retry stage in RUSER[8:6], and the host reissues the read copying RUSER[8:6] into ARUSER[8:6].',
        focusEntityId: 'hbf-base-die-ctrl',
        activeEntityIds: [
          'hbf-nand-channel-bank',
          'hbf-tsv-channel-fabric',
          'hbf-base-die-ctrl',
          'hbf-axi-link-layer',
          'hbf-ucie-phy-ctrl',
          'host-cpu-core',
        ],
        activeLinkIds: [
          'bus-hbf-tsv-to-core',
          'bus-hbf-basedie-to-tsv',
          'bus-hbf-axi-to-basedie',
          'bus-hbf-ucie-to-axi',
          'bus-xpu-to-hbf-ucie',
        ],
        whenTriggerPaths: ['read-retry-recovery'],
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-nand-channel-bank',
            kind: 'CellMatrix',
            summary: 'D5:B11 flagged for CECC/UECC data refresh or host-driven Read Retry',
            cellUpdates: [
              {
                cellId: 'hbf-nand-d5-b11',
                state: 'refresh',
                tooltip: 'D5:B11 — CECC (0x5) or UECC Read Retry (0x6) reported to host',
              },
            ],
          },
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: 'R channel reports RUSER[5:2]=0x6 and RUSER[8:6] Retry Stage',
            slotUpdates: [
              {
                index: 5,
                label: 'R Retry Req (0x6)',
                hex: 'STS:0x6',
                state: 'error',
                meta: 'RUSER[5:2]=0x6 | Copy RUSER[8:6] -> ARUSER[8:6]',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.5 Table 12 (pp.59-60); Section 11.5.1.4-11.5.1.6 (pp.119-120)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CECC (RUSER[5:2]=0x5)',
                bits: 'RUSER[8:6]: 0x1 ReadCnt, 0x2 Health',
                description: 'Data is valid; host schedules NAND block data refresh ASAP.',
              },
              {
                name: 'UECC Read Retry (RUSER[5:2]=0x6)',
                bits: 'RUSER[8:6] -> ARUSER[8:6]',
                description: 'Data is invalid; host retries same address with RUSER[8:6] copied into ARUSER[8:6].',
              },
            ],
            notes: 'Unrecoverable UECC requiring refresh returns RUSER[5:2]=0x4; reading an erased page returns 0x7.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.5 Table 12 & Sections 11.5.1.4-11.5.1.6 (pp.59-60, 119-120)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.5 Table 12 & Sections 11.5.1.4-11.5.1.6 (pp.59-60, 119-120)',
      },
      {
        id: 'hbf-read-step-7-axi-r-resp',
        title: 'AXI R-Channel 512-bit Beat Return & xPU Delivery',
        explanation:
          'The Base Die streams 64B RDATA[511:0] beats onto the Virtual AXI R channel with RID matching ARID (out-of-order across distinct ARIDs, strictly in-order per ARID), RUSER[1:0]=2b00, RUSER[5:2]=0x0 (Success), and RLAST=1. The ALL Adapter packs Format 6 256B flits with FIFO credit updates over OM_DATA[63:0] at 32 GT/s (75% AXI link efficiency = 3072 GB/s cube read bandwidth) to the xPU.',
        focusEntityId: 'hbf-axi-link-layer',
        activeEntityIds: ['hbf-base-die-ctrl', 'hbf-axi-link-layer', 'hbf-ucie-phy-ctrl', 'host-cpu-core'],
        activeLinkIds: ['bus-hbf-axi-to-basedie', 'bus-hbf-ucie-to-axi', 'bus-xpu-to-hbf-ucie'],
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: 'R response completed with RUSER[5:2]=0x0 and RLAST=1; FIFO credit returned',
            pointerUpdates: [{ pointerId: 'hbf-axi-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'R Resp (Data Valid)',
                hex: 'STS:0x0',
                state: 'completed',
                meta: 'RUSER[5:2]=0x0 | 512b RDATA + RLAST=1',
              },
            ],
          },
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: 'xPU receives 64B tensor weights into compute buffers',
            cellUpdates: [
              {
                cellId: 'cpu-llc-line-0-3',
                state: 'exclusive',
                label: 'WT_OK',
                hex: '3072GB/s',
                tooltip: '512b RDATA delivered over UCIe-A Speed Grade 3',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 4.2 Table 2 & 4 (p.16); Section 5.2.4 Table 8 (p.42); Section 5.3.1 #5 (p.57)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'RDATA / RID / RLAST / RUSER',
                bits: '512b RDATA, 14b RID, 9b RUSER',
                description: 'RUSER[1:0]=2b00 (Flash IO), RUSER[5:2]=0x0 (Success), RLAST=1 on final beat.',
              },
              {
                name: 'Effective Cube Bandwidth',
                value: '3072 GB/s (75% of 4096 GB/s raw)',
                description: '16x 64-bit UCIe-A channels @ 32 GT/s (192 GB/s effective each).',
              },
            ],
            notes: 'Different ARIDs may complete out-of-order across banks/channels while preserving per-ARID order.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.2, 5.2.4 & 5.3.1 (pp.16, 42, 57)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.2, 5.2.4 & 5.3.1 (pp.16, 42, 57)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.2, 4.6, 5.1-5.3, 5.5, 11.1 & 13.1 (pp.16, 22-27, 38-60, 112-115, 125)',
  },
  {
    id: 'flow-hbf-host-write-scratchpad',
    title: 'HBF Multi-Bank Write & Scratchpad SRAM LLM Activation Flow',
    domain: 'ocp-hbf-architecture',
    summary:
      'Parallel same-page multi-bank writes vs ultra-low-latency per-channel Scratchpad SRAM activation buffering for LLM serving',
    triggerPaths: ['flash-4kib-multi-bank-write', 'scratchpad-sram-llm-activation', 'mixed-rw-coherency'],
    parameters: [
      {
        id: 'writeTarget',
        label: 'AXI Write Destination (AWUSER[1:0])',
        type: 'enum',
        defaultValue: 'flash-nand',
        options: [
          {
            value: 'flash-nand',
            label: 'Flash IO CMD (AWUSER[1:0]=2b00)',
            description: '4 KiB accumulated sequential NAND block write with non-posted completion',
          },
          {
            value: 'scratchpad-sram',
            label: 'Scratchpad IO CMD (AWUSER[1:0]=2b01)',
            description: '64B-granular volatile Base Die SRAM at L3-cache latency for LLM activations',
          },
        ],
      },
      {
        id: 'isPageZeroAutoErase',
        label: 'Page-0 Write Auto-Erase (WL-0, Str-0)',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    steps: [
      {
        id: 'hbf-write-step-1-discover-caps',
        title: 'Discover FIOSA/FIOSZ, SMEMSA/SMEMSZ & TMR Timers',
        explanation:
          'Before issuing writes, the xPU reads Always-On STS (ISR bit 5, SPR bit 7) and CAP (min/max IO and Scratchpad transaction sizes), plus MMIO BUCCAP (SMEMS bit 4), FIOSA/FIOSZ (0x0034/0x003C, 4 KiB-aligned Flash IO space), SMEMSA/SMEMSZ (0x001C/0x0024, 64B-aligned per-AXI-port Scratchpad SRAM window), and TMR (0x0100, 4 KiB write accumulation timeout).',
        focusEntityId: 'hbf-config-registers',
        activeEntityIds: ['host-cpu-core', 'hbf-ucie-phy-ctrl', 'hbf-config-registers'],
        activeLinkIds: ['bus-xpu-to-hbf-ucie', 'bus-hbf-ucie-sb-to-cfg'],
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-config-registers',
            kind: 'BitfieldStrip',
            summary: 'BUCC.EN=1 and MOCS=0xA (2048 outstanding commands) confirmed for IO/Scratchpad traffic',
            bitfieldUpdates: [
              { fieldId: 'hbf-bucc-en', valueHex: '0x1', valueBin: '1' },
              { fieldId: 'hbf-bucc-mocs', valueHex: '0xA', valueBin: '1010' },
            ],
          },
        ],
        branches: [
          {
            label: 'Scratchpad SRAM Path',
            condition: 'writeTarget == scratchpad-sram (AWUSER[1:0]=2b01)',
            targetStepId: 'hbf-write-step-2a-scratchpad-aw',
          },
          {
            label: 'Flash 4 KiB Accumulate Path',
            condition: 'writeTarget == flash-nand (AWUSER[1:0]=2b00)',
            targetStepId: 'hbf-write-step-3-flash-4k-accum',
          },
        ],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.9.1.2 & 5.9.1.7 (pp.66-68); Section 5.9.2.1 & 5.9.2.7-15 (pp.69-75)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SMEMSA / SMEMSZ',
                offset: 'MMIO 0x001C / 0x0024',
                bits: 'SMEMSA[63:6], SMEMSZA1..4',
                access: 'RO',
                description: '64B-aligned Scratchpad start address and per-AXI-port capacity in 64B multiples.',
              },
              {
                name: 'FIOSA / FIOSZ & TMR',
                offset: 'MMIO 0x0034 / 0x003C / 0x0100',
                bits: 'FIOSA[63:12], TMR[31:0]',
                access: 'RO / RW',
                description: '4 KiB-aligned Flash IO start/size and programmable 4 KiB accumulation timeout.',
              },
            ],
            notes: 'Scratchpad SRAM is optional and advertised via BUCCAP.SMEMS (bit 4) and STS.SPR (bit 7).',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.9.1-5.9.2 (pp.66-75)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.9.1-5.9.2 (pp.66-75)',
      },
      {
        id: 'hbf-write-step-2a-scratchpad-aw',
        title: 'Scratchpad SRAM 64B Write (AWUSER[1:0]=2b01)',
        explanation:
          'For intermediate LLM activations or layer-to-layer buffers, the xPU writes at 64B granularity into [SMEMSA, SMEMSA + SMEMSZ) using AWUSER[1:0]=2b01 (Scratchpad IO CMD). Unlike Flash IO, Scratchpad writes do not require 4 KiB accumulation or sequential block order; the ALL Adapter dispatches them at highest priority into Base Die SRAM and returns BUSER[5:2]=0x0 in a few cycles.',
        focusEntityId: 'hbf-scratchpad-sram',
        activeEntityIds: ['host-cpu-core', 'hbf-ucie-phy-ctrl', 'hbf-axi-link-layer', 'hbf-scratchpad-sram'],
        activeLinkIds: ['bus-xpu-to-hbf-ucie', 'bus-hbf-ucie-to-axi', 'bus-hbf-axi-to-sram'],
        whenTriggerPaths: ['scratchpad-sram-llm-activation'],
        whenParams: { writeTarget: 'scratchpad-sram' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-scratchpad-sram',
            kind: 'CellMatrix',
            summary: 'CH0/CH1/CH4 Scratchpad SRAM updated with 64B-granular LLM layer activations',
            cellUpdates: [
              {
                cellId: 'hbf-sram-ch-0',
                state: 'active-rw',
                tooltip: 'CH0 SRAM — 64B activation tensor written at L3 latency',
              },
              {
                cellId: 'hbf-sram-ch-1',
                state: 'active-rw',
                tooltip: 'CH1 SRAM — 64B activation tensor written at L3 latency',
              },
              {
                cellId: 'hbf-sram-ch-4',
                state: 'kv-scratch',
                tooltip: 'CH4 SRAM — Temporary attention state buffered',
              },
            ],
          },
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: 'AW/W Scratchpad IO completed immediately on B channel',
            slotUpdates: [
              {
                index: 2,
                label: 'AW/W Scratchpad OK',
                hex: 'BSTS:0x0',
                state: 'completed',
                meta: 'AWUSER[1:0]=2b01 | 64B SRAM commit (few cycles)',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.4.2 (p.58); Section 11.3 (p.116)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'Scratchpad Write (AWUSER[1:0]=2b01)',
                value: '64B granularity, volatile SRAM',
                description: 'High-priority write bypassing 4 KiB NAND page alignment; valid until power cycle.',
              },
            ],
            notes: 'HBF is unaware of scratchpad semantics; host software manages allocation and validity.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.4.2 (p.58) & Section 11.3 (p.116)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.4.2 (p.58) & Section 11.3 (p.116)',
      },
      {
        id: 'hbf-write-step-2b-scratchpad-read',
        title: 'Scratchpad SRAM High-Priority Read (ARUSER[1:0]=2b01)',
        explanation:
          'Subsequent transformer layers fetch buffered activations via ARUSER[1:0]=2b01 (Scratchpad IO CMD). All Scratchpad reads are serviced as high-priority regular reads (the batch read hint ARUSER[2] is ignored), returning data within L3-cache-order latency at full UCIe channel bandwidth. Contents stay valid until power-off or Secure Erase (Opcode 0x03, CT=11b).',
        focusEntityId: 'hbf-scratchpad-sram',
        activeEntityIds: ['hbf-scratchpad-sram', 'hbf-axi-link-layer', 'hbf-ucie-phy-ctrl', 'host-cpu-core'],
        activeLinkIds: ['bus-hbf-axi-to-sram', 'bus-hbf-ucie-to-axi', 'bus-xpu-to-hbf-ucie'],
        whenTriggerPaths: ['scratchpad-sram-llm-activation'],
        whenParams: { writeTarget: 'scratchpad-sram' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-scratchpad-sram',
            kind: 'CellMatrix',
            summary: 'CH0 and CH2 Scratchpad SRAM serving high-priority LLM activation reads',
            cellUpdates: [
              {
                cellId: 'hbf-sram-ch-0',
                state: 'active-rw',
                tooltip: 'CH0 SRAM — High-priority readback at full UCIe BW',
              },
              {
                cellId: 'hbf-sram-ch-2',
                state: 'active-rw',
                tooltip: 'CH2 SRAM — Layer-to-layer activation readback',
              },
            ],
          },
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: 'xPU consumes L3-latency activation buffer from Base Die SRAM',
            cellUpdates: [
              {
                cellId: 'cpu-llc-line-0-3',
                state: 'modified',
                label: 'ACT_64B',
                hex: 'SRAM_RD',
                tooltip: 'LLM activation read from HBF Scratchpad SRAM',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.3.3 (pp.57-58); Section 5.2.4.3 (p.45); Section 11.3 (p.116)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'Scratchpad Read (ARUSER[1:0]=2b01)',
                description: 'High-priority L3-latency read; batch read bit is ignored.',
              },
              {
                name: 'Secure Erase Scratchpad (Opcode 0x03)',
                bits: 'AWADDR[9:8]=11b (CT=Only Scratchpad RAM)',
                description: 'Explicitly erases Scratchpad SRAM independently of Core NAND capacity.',
              },
            ],
            notes: 'Separates ephemeral layer activations from endurance-limited Core NAND.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4.3, 5.3.3 & 11.3 (pp.45, 57-58, 116)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4.3, 5.3.3 & 11.3 (pp.45, 57-58, 116)',
      },
      {
        id: 'hbf-write-step-3-flash-4k-accum',
        title: 'Flash IO 4 KiB Accumulation & Sequential Block Order',
        explanation:
          'For KV cache or model parameter stores (AWUSER[1:0]=2b00), the Base Die accumulates 64B write beats into a full 4 KiB Device Logical Unit within the configured TMR (0x0100) time limit. Host software must write sequentially within each NAND block without skipping or jumping 4 KiB addresses (violations return BUSER[5:2]=0x6), stay under the max pending 4 KiB unit limit (0x4), and avoid duplicate pending addresses (0x2).',
        focusEntityId: 'hbf-base-die-ctrl',
        activeEntityIds: ['host-cpu-core', 'hbf-ucie-phy-ctrl', 'hbf-axi-link-layer', 'hbf-base-die-ctrl'],
        activeLinkIds: ['bus-xpu-to-hbf-ucie', 'bus-hbf-ucie-to-axi', 'bus-hbf-axi-to-basedie'],
        whenParams: { writeTarget: 'flash-nand' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: '4 KiB Flash write beats accumulating in ALL Adapter & Base Die buffer',
            pointerUpdates: [{ pointerId: 'hbf-axi-head', index: 4 }],
            slotUpdates: [
              {
                index: 3,
                label: 'AW/W Flash 4KiB Acc',
                hex: 'ID:0x0210',
                state: 'active',
                meta: 'AWUSER[1:0]=2b00 | Accumulating 64x 64B beats < TMR',
              },
            ],
          },
          {
            targetEntityId: 'hbf-base-die-ctrl',
            kind: 'MappingTable',
            summary: 'LA 0x0000_0400 (DLU 0x10) staged in 4 KiB write accumulator',
            mappingUpdates: [
              {
                entryId: 'hbf-map-entry-2',
                meta: 'Accumulating 4 KiB Sequential Page | TMR Active',
                status: 'pending',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Mixed R/W Hazard Check',
            condition: 'Concurrent read arrives before all 64B beats accumulate',
            targetStepId: 'hbf-write-step-4-mixed-rw-order',
          },
          {
            label: 'Complete 4 KiB -> Core Program',
            condition: 'All 64x 64B beats received within TMR',
            targetStepId: 'hbf-write-step-5-auto-erase-program',
          },
        ],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.4.1 (p.58); Section 5.6 Table 13 (pp.61-62)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: '4 KiB Write Accumulation',
                value: '64 x 64B beats within TMR (0x0100)',
                description: 'Timeout returns BUSER[5:2]=0x5; exceeding max pending 4 KiB units returns 0x4; skipping pages returns 0x6.',
              },
            ],
            notes: 'Multiple random NAND blocks can be written concurrently as long as pages within each block remain sequential.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.4.1 & 5.6 Table 13 (pp.58, 61-62)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.4.1 & 5.6 Table 13 (pp.58, 61-62)',
      },
      {
        id: 'hbf-write-step-4-mixed-rw-order',
        title: 'Mixed Read/Write 64B Coherency & Pending Write Error (0xA)',
        explanation:
          'During mixed workloads (Sec 5.4.3), the Base Die enforces write-to-read ordering at 64B granularity even across distinct AXI IDs. If a host read targets a 64B chunk already accumulated in the Base Die write buffer, it returns the staged data; if it hits a 64B chunk still pending from the host for that 4 KiB page, Base Die completes the read with error status RUSER[5:2]=0xA (Read from a pending Write).',
        focusEntityId: 'hbf-base-die-ctrl',
        activeEntityIds: ['hbf-axi-link-layer', 'hbf-base-die-ctrl'],
        activeLinkIds: ['bus-hbf-axi-to-basedie'],
        whenTriggerPaths: ['mixed-rw-coherency'],
        whenParams: { writeTarget: 'flash-nand' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: 'Read hitting unaccumulated 64B write offset fails with RUSER[5:2]=0xA',
            slotUpdates: [
              {
                index: 1,
                label: 'AR Pending Write Err',
                hex: 'RSTS:0xA',
                state: 'error',
                meta: 'RUSER[5:2]=0xA | 64B RAW hazard on incomplete 4 KiB page',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.4.3 (p.59); Section 5.5 Table 12 (p.60)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Read from Pending Write',
                bits: 'RUSER[5:2]=0xA, RUSER[8:6]=0',
                description: 'Returned when a read hits an unaccumulated 64B portion of an in-progress 4 KiB write.',
              },
            ],
            notes: 'Reads hitting already-accumulated 64B beats of the same 4 KiB unit succeed coherently.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.4.3 & 5.5 Table 12 (pp.59-60)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.4.3 & 5.5 Table 12 (pp.59-60)',
      },
      {
        id: 'hbf-write-step-5-auto-erase-program',
        title: 'Page-0 Auto-Erase & Multi-Bank Same-Page Core NAND Program',
        explanation:
          'Upon collecting all 4 KiB, the Base Die transfers the ECC-encoded page over vertical TSVs to the Core NAND stack. When a write targets Page-0 (WL-0, Str-0) of a NAND block, HBF automatically performs an internal block erase before programming (Sec 5.4.1 #5). For peak write throughput, the host stripes matching page numbers across all 16 banks within a die and across all 16 UCIe channels (Sec 11.2.2).',
        focusEntityId: 'hbf-nand-channel-bank',
        activeEntityIds: ['hbf-base-die-ctrl', 'hbf-tsv-channel-fabric', 'hbf-core-nand-stack', 'hbf-nand-channel-bank'],
        activeLinkIds: ['bus-hbf-basedie-to-tsv', 'bus-hbf-tsv-to-core'],
        whenParams: { writeTarget: 'flash-nand', isPageZeroAutoErase: true },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-nand-channel-bank',
            kind: 'CellMatrix',
            summary: 'Die 2 Banks 8..11 executing Page-0 auto-erase and parallel 4 KiB NAND program',
            cellUpdates: [
              {
                cellId: 'hbf-nand-d2-b8',
                state: 'programming',
                tooltip: 'D2:B8 — Page-0 (WL-0 Str-0) Auto-Erase + 4 KiB Program',
              },
              {
                cellId: 'hbf-nand-d2-b9',
                state: 'programming',
                tooltip: 'D2:B9 — Same-page multi-bank parallel 4 KiB Program',
              },
              {
                cellId: 'hbf-nand-d2-b10',
                state: 'programming',
                tooltip: 'D2:B10 — Same-page multi-bank parallel 4 KiB Program',
              },
              {
                cellId: 'hbf-nand-d2-b11',
                state: 'programming',
                tooltip: 'D2:B11 — Same-page multi-bank parallel 4 KiB Program',
              },
            ],
          },
          {
            targetEntityId: 'hbf-tsv-channel-fabric',
            kind: 'CellMatrix',
            summary: 'TSV-CH2 carrying ECC-encoded 4 KiB write payload to Core Die',
            cellUpdates: [
              {
                cellId: 'hbf-tsv-ch-2',
                state: 'active',
                tooltip: 'TSV-CH2 — Active 4 KiB ECC write payload transfer',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.4.1 #5 (p.58); Section 11.2.2 (pp.115-116)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Auto-Erase on Page-0',
                value: 'WL-0, Str-0 of NAND Block-X',
                description: 'Internal block erase is triggered automatically when Page-0 is written.',
              },
              {
                name: 'Write Optimization (Sec 11.2.2)',
                description: 'Matching page numbers across all banks in the same die yield maximum parallel write bandwidth.',
              },
            ],
            notes: 'No separate host Erase command is needed in Mission Mode Flash IO.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.4.1 & 11.2.2 (pp.58, 115-116)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.4.1 & 11.2.2 (pp.58, 115-116)',
      },
      {
        id: 'hbf-write-step-6-nonposted-bresp',
        title: 'Non-Posted Core NAND Commit & Single AXI B-Channel Response',
        explanation:
          'Because all HBF writes are non-posted (Sec 5.4.1 #1-#2), the Base Die emits the single AXI B-channel response (BID matching AWID, BUSER[1:0]=2b00, BUSER[5:2]=0x0 Success) only after the 4 KiB page has physically committed to the Core NAND die—regardless of burst length.',
        focusEntityId: 'hbf-axi-link-layer',
        activeEntityIds: [
          'hbf-nand-channel-bank',
          'hbf-tsv-channel-fabric',
          'hbf-base-die-ctrl',
          'hbf-axi-link-layer',
          'hbf-ucie-phy-ctrl',
          'host-cpu-core',
        ],
        activeLinkIds: ['bus-hbf-tsv-to-core', 'bus-hbf-basedie-to-tsv', 'bus-hbf-axi-to-basedie', 'bus-hbf-ucie-to-axi', 'bus-xpu-to-hbf-ucie'],
        whenParams: { writeTarget: 'flash-nand' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: 'Single non-posted B response (BUSER[5:2]=0x0) returned after Core Die commit',
            slotUpdates: [
              {
                index: 3,
                label: 'B Resp Flash Commit',
                hex: 'BSTS:0x0',
                state: 'completed',
                meta: 'BUSER[1:0]=2b00 | BUSER[5:2]=0x0 | Core Die Written',
              },
            ],
          },
          {
            targetEntityId: 'hbf-base-die-ctrl',
            kind: 'MappingTable',
            summary: 'DLU 0x10 committed on Die 1 Bank 0',
            mappingUpdates: [
              {
                entryId: 'hbf-map-entry-2',
                meta: '4 KiB Committed to Core NAND | PEC +1',
                status: 'valid',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.4.1 #1-#2 (p.58); Section 5.2.4 Table 8 (p.42)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Non-Posted B Channel Response',
                bits: 'BID[13:0], BUSER[1:0]=2b00, BUSER[5:2]=0x0',
                description: 'Issued once per write transaction only after data is programmed to Core Die.',
              },
            ],
            notes: 'Ensures host software knows KV cache or weight pages are persisted in Core NAND upon BVALID.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4 & 5.4.1 (pp.42, 58)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4 & 5.4.1 (pp.42, 58)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4, 5.3.3, 5.4, 5.6, 5.9.2, 11.2-11.3 & 13.3 (pp.42, 57-62, 69-75, 115-116, 128-129)',
  },
  {
    id: 'flow-hbf-zone-remap-wear-level',
    title: 'HBF Host-Controlled Zone Remapping & Zero-GC Wear Leveling',
    domain: 'ocp-hbf-architecture',
    summary:
      'Dividing each UCIe channel into N equal zones and remapping local addresses across physical NAND blocks without GC',
    triggerPaths: ['host-zone-remap-0x08', 'base-die-auto-wl', 'reduced-capacity-audit'],
    parameters: [
      {
        id: 'wlPolicy',
        label: 'Wear-Leveling Control Mode (BUCC.WLS)',
        type: 'enum',
        defaultValue: 'host-controlled',
        options: [
          {
            value: 'host-controlled',
            label: '10b: Host-Controlled Zone Remap (Opcode 0x08)',
            description: 'Host software tracks zone PECs and issues CSR 0x08 Swap commands',
          },
          {
            value: 'base-die-auto',
            label: '01b: Base-Die Automatic Wear Leveling',
            description: 'Base Die Controller manages internal wear leveling without Opcode 0x08',
          },
        ],
      },
      {
        id: 'auditReducedCapacity',
        label: 'Audit Reduced Capacity Bitmap (Opcode 0x0A)',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    steps: [
      {
        id: 'hbf-wl-step-1-check-wls-pec',
        title: 'Configure BUCC.WLS & Read MAXPEC / AVGPEC Endurance Counters',
        explanation:
          'Host reads MMIO BUCCAP (0x0000, bits [7:6] WLS) via UCIe Sideband or Mainband Register Read (Opcode 0x20, ARUSER[2]=1) and sets BUCC.WLS (0x000C[7:6]) to 10b (Host-Controlled) or 01b (Base-Die Auto). Host compares MAXPEC (0x0144) and AVGPEC (0x0148) plus per-zone PEC counts (Get Log Page 0x04) to identify hot/cold wear imbalance.',
        focusEntityId: 'hbf-config-registers',
        activeEntityIds: ['host-cpu-core', 'hbf-ucie-phy-ctrl', 'hbf-config-registers'],
        activeLinkIds: ['bus-xpu-to-hbf-ucie', 'bus-hbf-ucie-sb-to-cfg'],
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-config-registers',
            kind: 'BitfieldStrip',
            summary: 'BUCC (0x000C): WLS=10b (Host-Controlled Zone Remap enabled)',
            bitfieldUpdates: [
              {
                fieldId: 'hbf-bucc-wls',
                valueHex: '0x2',
                valueBin: '10',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Audit Bad Blocks (0x0A)',
            condition: 'auditReducedCapacity == true',
            targetStepId: 'hbf-wl-step-2-reduced-cap-0x0a',
          },
          {
            label: 'Base-Die Auto Mode',
            condition: 'wlPolicy == base-die-auto',
            targetStepId: 'hbf-wl-step-7-base-die-auto-mode',
          },
        ],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.9.2.1, 5.9.2.3, 5.9.2.17-18 (pp.71-72, 76); Section 9 Table 33 Note 2 (p.106)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'BUCC.WLS',
                offset: 'MMIO 0x000C',
                bits: '[7:6]',
                access: 'RW',
                description: '01b=Base-Die automatic wear leveling; 10b=Host-controlled wear leveling (enables Opcode 0x08).',
              },
              {
                name: 'MAXPEC / AVGPEC',
                offset: 'MMIO 0x0144 / 0x0148',
                access: 'RO',
                description: 'Maximum rated PEC limit and current channel-average PEC across all NAND blocks.',
              },
            ],
            notes: 'Host tracks remaining endurance by comparing dynamic AVGPEC against MAXPEC.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.9.2.1, 5.9.2.3, 5.9.2.17-18 & 9 (pp.71-72, 76, 106)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.9.2.1, 5.9.2.3, 5.9.2.17-18 & 9 (pp.71-72, 76, 106)',
      },
      {
        id: 'hbf-wl-step-2-reduced-cap-0x0a',
        title: 'Read Reduced Capacity Bitmap (Opcode 0x0A) & REDCAP (0x014C)',
        explanation:
          'When REDCAP[0] (0x014C) indicates reduced capacity (or after initialization/power cycle), the host issues CSR/ADMIN AR Opcode 0x0A (ARUSER[1:0]=2b10, ARADDR[15:8]=0x00 Per-Block Bitmap). The Base Die returns the 1024-bit Per-Block Bitmap (bit=1 marks a NAND block unusable, bit=0 usable) so the host excludes retired blocks such as Die 12 Bank 14 from zone mapping.',
        focusEntityId: 'hbf-base-die-ctrl',
        activeEntityIds: [
          'host-cpu-core',
          'hbf-ucie-phy-ctrl',
          'hbf-axi-link-layer',
          'hbf-base-die-ctrl',
          'hbf-config-registers',
          'hbf-tsv-channel-fabric',
          'hbf-nand-channel-bank',
        ],
        activeLinkIds: [
          'bus-xpu-to-hbf-ucie',
          'bus-hbf-ucie-to-axi',
          'bus-hbf-axi-to-basedie',
          'bus-hbf-cfg-to-basedie',
          'bus-hbf-basedie-to-tsv',
          'bus-hbf-tsv-to-core',
        ],
        whenParams: { auditReducedCapacity: true },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-base-die-ctrl',
            kind: 'MappingTable',
            summary: 'Opcode 0x0A bitmap identifies retired block on Die 12 Bank 14',
            mappingUpdates: [
              {
                entryId: 'hbf-map-entry-5',
                meta: 'REDCAP=1 | Bitmap bit=1 (Unusable Block Retired)',
                status: 'invalidated',
              },
            ],
          },
          {
            targetEntityId: 'hbf-nand-channel-bank',
            kind: 'CellMatrix',
            summary: 'D12:B14 marked retired per Reduced Capacity bitmap',
            cellUpdates: [
              {
                cellId: 'hbf-nand-d12-b14',
                state: 'retired',
                tooltip: 'D12:B14 — Retired NAND block (Opcode 0x0A bit=1)',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Proceed to Host Zone Swap',
            condition: 'wlPolicy == host-controlled',
            targetStepId: 'hbf-wl-step-3-partition-zones',
          },
          {
            label: 'Base-Die Auto WL',
            condition: 'wlPolicy == base-die-auto',
            targetStepId: 'hbf-wl-step-7-base-die-auto-mode',
          },
        ],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.2.4.7 (pp.50-51); Section 5.9.2.19 (p.76); Section 11.5.1.8 (p.120)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Reduced Capacity (Opcode 0x0A)',
                bits: 'ARADDR[7:0]=0x0A, [15:8]=0x00, [31:16]=64B Offset',
                description: 'Returns Per-Block Bitmap (1024-bit CSR, 1/2/4 MiB block granularity); LSB = block 0; 1 = unusable.',
              },
              {
                name: 'REDCAP (MMIO 0x014C)',
                bits: 'Bit [0]',
                access: 'RO',
                description: '1 = AXI Port operating at reduced capacity; 0 = full capacity.',
              },
            ],
            notes: 'Accessing a retired logical address returns RUSER/BUSER[5:2]=0x1 (Invalid Address).',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4.7, 5.9.2.19 & 11.5.1.8 (pp.50-51, 76, 120)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4.7, 5.9.2.19 & 11.5.1.8 (pp.50-51, 76, 120)',
      },
      {
        id: 'hbf-wl-step-3-partition-zones',
        title: 'Partition Equal Zones & Quiesce Hot/Cold Candidates',
        explanation:
          'Host software divides each UCIe channel into N equal-sized zones (each an exact multiple of the Core Die NAND block size, e.g., separating high-churn KV-cache zones from static model-weight zones, Sec 11.4.1 & 13.3.3). Before swapping Hot Zone 2 (PEC 8,940) with Cold Zone 14 (PEC 112), the host marks both zones’ data invalid, stages active tensors in host memory, and halts all IO reads/writes to those zones.',
        focusEntityId: 'hbf-base-die-ctrl',
        activeEntityIds: ['host-dram-memory', 'host-mmu-tlb', 'host-cpu-core', 'hbf-ucie-phy-ctrl', 'hbf-axi-link-layer', 'hbf-base-die-ctrl'],
        activeLinkIds: ['bus-tlb-to-dram', 'bus-cpu-to-tlb', 'bus-xpu-to-hbf-ucie', 'bus-hbf-ucie-to-axi', 'bus-hbf-axi-to-basedie'],
        whenParams: { wlPolicy: 'host-controlled' },
        stateVisualPatches: [
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'Host stages active weight/KV copy in DRAM prior to zero-GC Zone Swap',
            cellUpdates: [
              {
                cellId: 'dram-page-2-0',
                state: 'payload',
                tooltip: 'Host DRAM copy of Zone 2 / Zone 14 data before rewrite',
              },
            ],
          },
          {
            targetEntityId: 'hbf-base-die-ctrl',
            kind: 'MappingTable',
            summary: 'Zone 2 (Hot) and Zone 14 (Cold) quiesced and marked pending swap',
            mappingUpdates: [
              {
                entryId: 'hbf-map-entry-3',
                meta: 'Quiesced Hot Zone (PEC 8,940) -> Pending Swap',
                status: 'pending',
              },
              {
                entryId: 'hbf-map-entry-4',
                meta: 'Quiesced Cold Zone (PEC 112) -> Pending Swap',
                status: 'pending',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 11.4.1 (pp.117-118); Section 13.3.3 (p.129)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Zone Sizing & Quiesce Rules (Sec 11.4.1)',
                value: 'Zone Size = k * NAND Block Size',
                description: 'All N zones per channel share identical capacity; host must invalidate and stop IO before swap.',
              },
            ],
            notes: 'Products may enforce a maximum allowed average PEC delta between zones.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 11.4.1 & 13.3.3 (pp.117-118, 129)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 11.4.1 & 13.3.3 (pp.117-118, 129)',
      },
      {
        id: 'hbf-wl-step-4-issue-remap-0x08',
        title: 'Issue CSR Zone Remapping Swap Command (Opcode 0x08)',
        explanation:
          'Host issues an AXI AW/W CSR/ADMIN command using a single consistent AWID (recommended to serialize CSR execution, Sec 5.2.4.6): AWUSER[1:0]=2b10, AWADDR[7:0]=0x08 (Zone Remapping), and AWADDR[15:8]=0x00 (Swap). The 512-bit WDATA payload encodes up to 16 unique Source/Destination Zone ID pairs (WDATA[15:0]=Hot Zone 0x0002, WDATA[31:16]=Cold Zone 0x000E).',
        focusEntityId: 'hbf-axi-link-layer',
        activeEntityIds: ['host-cpu-core', 'hbf-ucie-phy-ctrl', 'hbf-axi-link-layer', 'hbf-base-die-ctrl'],
        activeLinkIds: ['bus-xpu-to-hbf-ucie', 'bus-hbf-ucie-to-axi', 'bus-hbf-axi-to-basedie'],
        whenParams: { wlPolicy: 'host-controlled' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: 'CSR AW/W Opcode 0x08 (Swap Zone 0x0002 <-> 0x000E) issued on same AXI ID',
            pointerUpdates: [{ pointerId: 'hbf-axi-head', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'AW CSR Zone Remap',
                hex: 'OP:0x08',
                state: 'active',
                meta: 'AWUSER[1:0]=2b10 | Remap=0x00 Swap | Src:0x0002 Dst:0x000E',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.2.4.6 (pp.48-49)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Zone Remapping (Opcode 0x08)',
                bits: 'AWADDR[7:0]=0x08, [15:8]=0x00 Swap',
                description: 'WDATA[511:0] packs up to 16 non-repeating (Source Zone ID, Dest Zone ID) 16-bit pairs.',
              },
            ],
            notes: 'Each Zone ID may appear only once within a single WDATA payload.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.2.4.6 (pp.48-49)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.2.4.6 (pp.48-49)',
      },
      {
        id: 'hbf-wl-step-5-atomic-l2p-swap',
        title: 'Atomic Base Die L2P Zone Swap (Zero Data Copy / Zero GC)',
        explanation:
          'The Base Die Controller validates the Zone IDs (returning BUSER[5:2]=0x1 for Invalid ZoneID or 0x2 for Invalid Remap Type) and atomically swaps the logical-to-physical mapping tables inside Base Die SRAM. HBF performs zero background Garbage Collection and copies zero user data between physical NAND blocks, completing BVALID with BUSER[5:2]=0x0 (Success).',
        focusEntityId: 'hbf-base-die-ctrl',
        activeEntityIds: ['hbf-axi-link-layer', 'hbf-base-die-ctrl', 'hbf-tsv-channel-fabric', 'hbf-nand-channel-bank'],
        activeLinkIds: ['bus-hbf-axi-to-basedie', 'bus-hbf-basedie-to-tsv', 'bus-hbf-tsv-to-core'],
        whenParams: { wlPolicy: 'host-controlled' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-base-die-ctrl',
            kind: 'MappingTable',
            summary: 'Zone 2 and Zone 14 physical block pointers swapped atomically with zero GC',
            mappingUpdates: [
              {
                entryId: 'hbf-map-entry-3',
                targetValue: 'Die 4 / Bank 2 / Blk 0x1A0',
                targetHex: 'SWAPPED',
                meta: 'Zone 2 now backed by Cold Blk 0x1A0 (PEC 112) — Zero Data Copy',
                status: 'remapped',
              },
              {
                entryId: 'hbf-map-entry-4',
                targetValue: 'Die 2 / Bank 2 / Blk 0x038',
                targetHex: 'SWAPPED',
                meta: 'Zone 14 now backed by Blk 0x038 (PEC 8,940) — Host must rewrite',
                status: 'remapped',
              },
            ],
          },
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: 'CSR 0x08 completed with BUSER[5:2]=0x0',
            slotUpdates: [
              {
                index: 4,
                label: 'B CSR Zone Remap OK',
                hex: 'BSTS:0x0',
                state: 'completed',
                meta: 'BUSER[1:0]=2b10 | BUSER[5:2]=0x0 | Zero-GC Swap Done',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.2.4.6 (pp.48-49); Section 11.4 (p.117)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'BUSER[5:2] Zone Remap Status',
                bits: '0x0=Success, 0x1=Invalid ZoneID, 0x2=Invalid Remap Type, 0x4=Internal Err',
                description: 'Confirms logical-to-physical zone pointer swap without physical NAND migration.',
              },
            ],
            notes: 'Eliminating internal GC avoids write-amplification jitter during latency-sensitive LLM serving.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4.6 & 11.4 (pp.48-49, 117)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4.6 & 11.4 (pp.48-49, 117)',
      },
      {
        id: 'hbf-wl-step-6-host-rewrite',
        title: 'Host Rewrites Data from Page-0 onto Newly Mapped Cold Blocks',
        explanation:
          'Because Opcode 0x08 updates only the logical-to-physical zone table without migrating NAND payloads, the host software sequentially rewrites active weights or KV cache from Page-0 (WL-0, Str-0) onto Zone 2’s newly assigned low-PEC physical blocks (Die 4 / Bank 2 / Blk 0x1A0), auto-erasing the target blocks and balancing wear across the channel.',
        focusEntityId: 'hbf-nand-channel-bank',
        activeEntityIds: [
          'host-dram-memory',
          'host-mmu-tlb',
          'host-cpu-core',
          'hbf-ucie-phy-ctrl',
          'hbf-axi-link-layer',
          'hbf-base-die-ctrl',
          'hbf-tsv-channel-fabric',
          'hbf-nand-channel-bank',
        ],
        activeLinkIds: [
          'bus-tlb-to-dram',
          'bus-cpu-to-tlb',
          'bus-xpu-to-hbf-ucie',
          'bus-hbf-ucie-to-axi',
          'bus-hbf-axi-to-basedie',
          'bus-hbf-basedie-to-tsv',
          'bus-hbf-tsv-to-core',
        ],
        whenParams: { wlPolicy: 'host-controlled' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-nand-channel-bank',
            kind: 'CellMatrix',
            summary: 'Host rewrites Zone 2 payload onto Cold Die 4 Bank 2 starting at Page-0',
            cellUpdates: [
              {
                cellId: 'hbf-nand-d4-b2',
                state: 'programming',
                tooltip: 'D4:B2 — Rewriting remapped Zone 2 from Page-0 (Cold Blk 0x1A0)',
              },
              {
                cellId: 'hbf-nand-d2-b2',
                state: 'ready',
                tooltip: 'D2:B2 — Hot Blk 0x038 retired from hot traffic onto Cold Zone 14',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.2.4.6 (p.48); Section 5.4.1 #5 (p.58); Section 11.4.1 (p.117)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Post-Swap Host Rewrite Obligation',
                value: 'Write sequentially from Page-0 (WL-0 Str-0)',
                description: 'Host is responsible for rewriting source data to the newly remapped physical zone.',
              },
            ],
            notes: 'Periodic 24-48 hr refresh cycles can be paired with Zone Remap swaps to equalize PECs cleanly.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4.6, 5.4.1 & 11.4.1 (pp.48, 58, 117)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4.6, 5.4.1 & 11.4.1 (pp.48, 58, 117)',
      },
      {
        id: 'hbf-wl-step-7-base-die-auto-mode',
        title: 'Base-Die-Driven Automatic Wear Leveling (BUCC.WLS=01b)',
        explanation:
          'Alternatively, when BUCC.WLS is configured to 01b (Base-Die-driven automatic wear leveling, Sec 5.9.2.3 & 11.4), the Base Die Controller manages vendor-specific block wear balancing internally without host Zone Remapping (Opcode 0x08 is only valid when WLS=10b). Host software continues to monitor MAXPEC/AVGPEC and schedule periodic 24-48 hour data refresh operations.',
        focusEntityId: 'hbf-config-registers',
        activeEntityIds: ['hbf-ucie-phy-ctrl', 'hbf-config-registers', 'hbf-base-die-ctrl', 'hbf-tsv-channel-fabric', 'hbf-nand-channel-bank'],
        activeLinkIds: ['bus-hbf-ucie-sb-to-cfg', 'bus-hbf-cfg-to-basedie', 'bus-hbf-basedie-to-tsv', 'bus-hbf-tsv-to-core'],
        whenParams: { wlPolicy: 'base-die-auto' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-config-registers',
            kind: 'BitfieldStrip',
            summary: 'BUCC.WLS=01b selects Base-Die-driven automatic wear leveling',
            bitfieldUpdates: [
              {
                fieldId: 'hbf-bucc-wls',
                valueHex: '0x1',
                valueBin: '01',
              },
            ],
          },
          {
            targetEntityId: 'hbf-base-die-ctrl',
            kind: 'MappingTable',
            summary: 'Base Die manages physical block wear leveling internally (0x08 disabled)',
            mappingUpdates: [
              {
                entryId: 'hbf-map-entry-3',
                meta: 'Base-Die Auto WL Active (BUCC.WLS=01b)',
                status: 'valid',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.2.4.6 (p.48); Section 5.9.2.3 (p.72); Section 11.4-11.5 (pp.117-118)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'BUCC.WLS=01b',
                offset: 'MMIO 0x000C[7:6]',
                description: 'Enables Base-Die-driven automatic wear leveling; Opcode 0x08 Zone Remapping is disabled.',
              },
            ],
            notes: 'Even with Base-Die auto WL, HBF performs zero background GC and requires host-initiated 24-48 hr refresh.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4.6, 5.9.2.3 & 11.4-11.5 (pp.48, 72, 117-118)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4.6, 5.9.2.3 & 11.4-11.5 (pp.48, 72, 117-118)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.4.6-5.2.4.7, 5.9.2, 9, 11.4-11.5 & 13.3.3 (pp.48-51, 71-76, 106, 117-120, 129)',
  },
  {
    id: 'flow-hbf-fw-bist-error-recovery',
    title: 'HBF IEEE 1500 / DA Port Firmware Download, SW BIST & Error Actions',
    domain: 'ocp-hbf-architecture',
    summary:
      'Downloading Base Die firmware over IEEE 1500/DA ports, running SW BIST, and interpreting HBF-to-Host error status',
    triggerPaths: ['ieee1500-fw-download-bist', 'da-port-fault-isolation', 'host-error-cattrip-recovery'],
    parameters: [
      {
        id: 'maintenanceMode',
        label: 'Test & Debug Port Mode (Table 31)',
        type: 'enum',
        defaultValue: 'ieee1500',
        options: [
          {
            value: 'ieee1500',
            label: 'IEEE 1500 Port (WRST_N=1, DA[12]=0, LOCKOUT=1)',
            description: '100 MHz internal xPU port for FW Download (0x30-0x32), SW BIST (0x33-0x36), and TSV Self-Repair (0x1A)',
          },
          {
            value: 'direct-access',
            label: 'Direct Access DA[39:0] (WRST_N=0, DA[12]=1, LOCKOUT=0)',
            description: '30 MHz external port bypassing Base Die Controller for Core NAND / PHY defect isolation',
          },
        ],
      },
      {
        id: 'faultScenario',
        label: 'Runtime Error Recovery Scenario (Sec 9.2 & 11.5)',
        type: 'enum',
        defaultValue: 'program-fail-replay',
        options: [
          {
            value: 'program-fail-replay',
            label: 'Program Fail (BUSER=0x7) -> Sec 5.7 Page-0 Block Replay',
            description: 'Core Die program fail triggers cascaded 0x6 Write Order Violation and Page-0 rewrite',
          },
          {
            value: 'thermal-cattrip',
            label: 'Severe Thermal Throttling -> CATTRIP & Status 0x9',
            description: 'Junction temp exceeds TTTEMP.STT -> CATTRIP HIGH, TMON.CES sticky, AXI Ready deasserted',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'hbf-dbg-step-1-mode-gate',
        title: 'Stop UCIe Clocks & Apply Mutually-Exclusive Test Mode Gating',
        explanation:
          'Before exiting Mission Mode (WRST_N=LOW, DA[12]=LOW, LOCKOUT=ENABLE), the host clears BUCC.EN=0 and stops UCIe clocks to eliminate bus contention (Table 31, Sec 8.6). IEEE 1500 mode drives WRST_N=HIGH and DA[12]=LOW with 100 MHz WRCK; Direct Access mode requires WRST_N=LOW, DA[12]=HIGH, and LOCKOUT=DISABLE (note: writing 0x01 to byte 0 of LOCKOUT 0x0140 keeps DA locked out until power-off).',
        focusEntityId: 'hbf-debug-test-ports',
        activeEntityIds: ['host-cpu-core', 'hbf-ucie-phy-ctrl', 'hbf-config-registers', 'hbf-debug-test-ports'],
        activeLinkIds: ['bus-xpu-to-hbf-ucie', 'bus-hbf-ucie-sb-to-cfg', 'bus-hbf-debug-to-cfg'],
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-config-registers',
            kind: 'BitfieldStrip',
            summary: 'BUCC.EN=0 disables Mission Mode IO prior to Test Mode entry',
            bitfieldUpdates: [
              { fieldId: 'hbf-bucc-en', valueHex: '0x0', valueBin: '0' },
            ],
          },
          {
            targetEntityId: 'hbf-debug-test-ports',
            kind: 'BitfieldStrip',
            summary: '14-bit WIR[13:8]=0x3F configured for All-Channel Broadcast',
            bitfieldUpdates: [
              { fieldId: 'hbf-wir-mode', valueHex: '0x1', valueBin: '1' },
              { fieldId: 'hbf-wir-group', valueHex: '0x1', valueBin: '1' },
              { fieldId: 'hbf-wir-chsel', valueHex: '0xF', valueBin: '1111' },
            ],
          },
        ],
        branches: [
          {
            label: 'IEEE 1500 FW Download',
            condition: 'maintenanceMode == ieee1500',
            targetStepId: 'hbf-dbg-step-2a-ieee1500-fw-dl',
          },
          {
            label: 'Direct Access (DA) Isolation',
            condition: 'maintenanceMode == direct-access',
            targetStepId: 'hbf-dbg-step-2b-da-port-isolate',
          },
        ],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.9.2.16 (p.76); Section 8.3.3-8.3.4 (pp.88-89); Section 8.5.3-8.6 Table 31 (pp.91, 98-99)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Table 31 Mode Gating',
                bits: 'WRST_N, DA[12], LOCKOUT (0x0140)',
                description: 'Mission: 0/0/EN; IEEE 1500: 1/0/EN; IEEE 1149.1: 1/0/EN; DA Mode: 0/1/DISABLE.',
              },
            ],
            notes: 'LOCKOUT=ENABLE persists across RESET_n and HBF_RESET until full power-off.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.9.2.16 & 8.3-8.6 Table 31 (pp.76, 88-91, 98-99)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.9.2.16 & 8.3-8.6 Table 31 (pp.76, 88-91, 98-99)',
      },
      {
        id: 'hbf-dbg-step-2a-ieee1500-fw-dl',
        title: 'IEEE 1500 Signed Firmware Download (0x30 -> 0x31 -> 0x32)',
        explanation:
          'Host issues HBF_RESET (WIR=0x05), loads FW_DOWNLOAD_START (0x30, 36-bit target address in WDR), shifts MPS-aligned firmware binary chunks via FW_DOWNLOAD_DATA (0x31) using SelectWIR -> ShiftWR -> UpdateWR, and triggers FW_DOWNLOAD_COMMIT (0x32). Across tFWCOM, the Base Die verifies the image header, ECDSA/RSA digital signature, and CRC-16/32 (polled via GET_STATUS 0x36), atomically writing NVM while retaining the previous valid firmware on any verification error.',
        focusEntityId: 'hbf-debug-test-ports',
        activeEntityIds: ['host-cpu-core', 'hbf-debug-test-ports', 'hbf-config-registers', 'hbf-base-die-ctrl'],
        activeLinkIds: ['bus-xpu-to-hbf-debug', 'bus-hbf-debug-to-cfg', 'bus-hbf-cfg-to-basedie'],
        whenParams: { maintenanceMode: 'ieee1500' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-debug-test-ports',
            kind: 'BitfieldStrip',
            summary: 'WIR[7:0]=0x32 (FW_DOWNLOAD_COMMIT) verifies ECDSA/RSA + CRC before NVM write',
            bitfieldUpdates: [
              {
                fieldId: 'hbf-wir-opcode',
                valueHex: '0x32',
                valueBin: '00110010',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Execute SW BIST & TSV Repair',
            condition: 'Run diagnostic SW BIST after FW download',
            targetStepId: 'hbf-dbg-step-3-sw-bist-tsv',
          },
          {
            label: 'Boot New FW via HBF_RESET',
            condition: 'Skip BIST and activate Mission Mode FW',
            targetStepId: 'hbf-dbg-step-4-activate-mission',
          },
        ],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 8.7 Table 32 (p.100); Section 8.8 (pp.101-103)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'FW_DOWNLOAD_START / DATA / COMMIT',
                offset: 'WIR 0x30 / 0x31 / 0x32',
                bits: '36b Addr / MPS Payload / 36b Commit',
                description: 'Segmented MPS-aligned binary upload with ECDSA/RSA signature and CRC-16/32 authentication.',
              },
            ],
            notes: 'Host must maintain stable power and issue no reset during the tFWCOM NVM commit phase.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 8.7-8.8 (pp.100-103)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 8.7-8.8 (pp.100-103)',
      },
      {
        id: 'hbf-dbg-step-2b-da-port-isolate',
        title: 'Direct Access (DA[39:0]) Bypass for Core Die / PHY Fault Isolation',
        explanation:
          'With DA[12]=HIGH and LOCKOUT=DISABLE (Sec 8.3), the 30 MHz DA[39:0] port (DA[19:12] point-to-point, DA[39:20],DA[11:0] multi-drop) explicitly bypasses the Base Die Controller and firmware to directly probe Core NAND cell threshold voltages (Vt), read disturb, and PHY lanes. Passing DA tests when UCIe/IEEE 1500 fail isolates the defect to the Base Die Controller; failing DA tests confirms a Core NAND or PHY physical fault.',
        focusEntityId: 'hbf-debug-test-ports',
        activeEntityIds: ['hbf-debug-test-ports', 'hbf-core-nand-stack', 'hbf-nand-channel-bank'],
        activeLinkIds: ['bus-hbf-debug-da-to-nand'],
        whenParams: { maintenanceMode: 'direct-access' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-nand-channel-bank',
            kind: 'CellMatrix',
            summary: 'DA[39:0] directly characterizes Core NAND cell Vt on Die 5 Bank 11',
            cellUpdates: [
              {
                cellId: 'hbf-nand-d5-b11',
                state: 'refresh',
                tooltip: 'D5:B11 — Direct Access (DA) Vt / read-disturb characterization',
              },
            ],
          },
          {
            targetEntityId: 'hbf-debug-test-ports',
            kind: 'BitfieldStrip',
            summary: 'IEEE 1500 forced to BYPASS (0x00) while DA[12]=1 owns Core NAND access',
            bitfieldUpdates: [
              {
                fieldId: 'hbf-wir-opcode',
                valueHex: '0x00',
                valueBin: '00000000',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 8.3 Table 26 (pp.87-89)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'DA[39:0] Port Pin Groups',
                bits: 'DA[19:12] P2P (8), DA[39:20],DA[11:0] Multi-Drop (32)',
                description: '30 MHz direct NAND/PHY test access bypassing Base Die Controller when DA[12]=1 & LOCKOUT=0.',
              },
            ],
            notes: 'External pull-up is required if DA mode is used because DA[12] has an internal pull-down.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Section 8.3 Table 26 (pp.87-89)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Section 8.3 Table 26 (pp.87-89)',
      },
      {
        id: 'hbf-dbg-step-3-sw-bist-tsv',
        title: 'Broadcast SW BIST (0x33/0x36/0x35) & TSV Self-Repair (0x19/0x1A/0x1B)',
        explanation:
          'Targeting all 16 channels via WIR[13:8]=0x3F, the host executes SW_BIST_EXECUTE (0x33), monitors completion via GET_STATUS (0x36), and shifts out 16-channel parallel results on WSO[15:0] using GET_RESULT (0x35) (Sec 8.9.2). If assembly thermal stress damaged a TSV or WSO microbump, the host queries HS_REP_CAP (0x19), triggers SELF_REP (0x1A) + SELF_REP_RESULTS (0x1B), and remaps damaged WSO pins onto redundant H_RM[1:0] via SOFT/HARD_LANE_REPAIR (0x12/0x13).',
        focusEntityId: 'hbf-tsv-channel-fabric',
        activeEntityIds: [
          'host-cpu-core',
          'hbf-debug-test-ports',
          'hbf-config-registers',
          'hbf-base-die-ctrl',
          'hbf-tsv-channel-fabric',
          'hbf-nand-channel-bank',
        ],
        activeLinkIds: [
          'bus-xpu-to-hbf-debug',
          'bus-hbf-debug-to-cfg',
          'bus-hbf-cfg-to-basedie',
          'bus-hbf-basedie-to-tsv',
          'bus-hbf-tsv-to-core',
        ],
        whenParams: { maintenanceMode: 'ieee1500' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-debug-test-ports',
            kind: 'BitfieldStrip',
            summary: 'WIR[7:0]=0x33 (SW_BIST_EXECUTE) broadcast across 16 channels via WSO[15:0]',
            bitfieldUpdates: [
              {
                fieldId: 'hbf-wir-opcode',
                valueHex: '0x33',
                valueBin: '00110011',
              },
            ],
          },
          {
            targetEntityId: 'hbf-tsv-channel-fabric',
            kind: 'CellMatrix',
            summary: 'TSV-CH3 repaired via SELF_REP (0x1A); TSV-CH14 spare capacity confirmed via 0x19',
            cellUpdates: [
              {
                cellId: 'hbf-tsv-ch-3',
                state: 'repaired',
                tooltip: 'TSV-CH3 — Internal TSV / WSO lane repaired via 0x1A / H_RM[1:0]',
              },
              {
                cellId: 'hbf-tsv-ch-14',
                state: 'spare',
                tooltip: 'TSV-CH14 — Spare redundancy verified via HS_REP_CAP (0x19)',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 8.7 Table 32 (pp.99-101); Section 8.9 (pp.104-105)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SW BIST Sequence',
                offset: 'WIR 0x33 / 0x36 / 0x35',
                description: 'SW_BIST_EXECUTE -> poll GET_STATUS -> read 16-channel pass/fail via GET_RESULT on WSO[15:0].',
              },
              {
                name: 'TSV & WSO Repair Instructions',
                offset: 'WIR 0x19 / 0x1A / 0x1B / 0x12 / 0x13',
                description: 'HS_REP_CAP, SELF_REP, SELF_REP_RESULTS, and SOFT/HARD_LANE_REPAIR onto H_RM[1:0].',
              },
            ],
            notes: 'Upon HBF_RESET or power cycle after SW BIST, the device boots Mission Mode FW regardless of BIST result.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 8.7 & 8.9 (pp.99-105)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 8.7 & 8.9 (pp.99-105)',
      },
      {
        id: 'hbf-dbg-step-4-activate-mission',
        title: 'HBF_RESET Activation & Return to Mission Mode',
        explanation:
          'Host issues HBF_RESET (0x05) to boot the newly downloaded Mission Mode firmware (or exit SW BIST), pulls WRST_N=LOW and DA[12]=LOW, sets LOCKOUT=ENABLE, executes 4-stage UCIe link re-initialization (sideband init, lane repair, HBF protocol exchange, HBF config exchange), and writes BUCC.EN=1 so BUCSTS.RDY transitions HIGH.',
        focusEntityId: 'hbf-config-registers',
        activeEntityIds: ['host-cpu-core', 'hbf-debug-test-ports', 'hbf-config-registers', 'hbf-ucie-phy-ctrl'],
        activeLinkIds: ['bus-xpu-to-hbf-debug', 'bus-hbf-debug-to-cfg', 'bus-hbf-ucie-sb-to-cfg'],
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-debug-test-ports',
            kind: 'BitfieldStrip',
            summary: 'WIR[7:0]=0x05 (HBF_RESET) reboots Base Die into Mission Mode FW',
            bitfieldUpdates: [
              {
                fieldId: 'hbf-wir-opcode',
                valueHex: '0x05',
                valueBin: '00000101',
              },
            ],
          },
          {
            targetEntityId: 'hbf-config-registers',
            kind: 'BitfieldStrip',
            summary: 'BUCC.EN=1 re-enables mainband IO traffic in Mission Mode',
            bitfieldUpdates: [
              {
                fieldId: 'hbf-bucc-en',
                valueHex: '0x1',
                valueBin: '1',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Program Fail Replay (0x7/0x6)',
            condition: 'faultScenario == program-fail-replay',
            targetStepId: 'hbf-dbg-step-5-program-fail-0x7',
          },
          {
            label: 'Severe Thermal CATTRIP (0x9)',
            condition: 'faultScenario == thermal-cattrip',
            targetStepId: 'hbf-dbg-step-7-thermal-cattrip',
          },
        ],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.1.1.6 (p.28); Section 8.8.3 Step 5 (p.103); Section 8.9.3 (p.105)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'HBF_RESET (WIR 0x05)',
                description: 'Reboots Base Die Controller onto validated NVM firmware while leaving IEEE 1500 WSP in BYPASS.',
              },
            ],
            notes: 'WRST_N=LOW keeps all IEEE 1500 wrapper registers in BYPASS during Mission Mode.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.1.1.6, 8.8.3 & 8.9.3 (pp.28, 103, 105)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.1.1.6, 8.8.3 & 8.9.3 (pp.28, 103, 105)',
      },
      {
        id: 'hbf-dbg-step-5-program-fail-0x7',
        title: 'Write Error 0x7 (Program Fail) & Cascaded 0x6 (Write Order Violation)',
        explanation:
          'During Mission Mode writes, if the Core NAND die encounters a program failure on page P1 of a block, the Base Die completes that 4 KiB unit with BUSER[5:2]=0x7 (Program fail, replay NAND block data) and automatically completes all subsequent pending writes to that same bank-block with BUSER[5:2]=0x6, BUSER[8:6]=0x2 (Write Order Violation due to prior page program fail).',
        focusEntityId: 'hbf-base-die-ctrl',
        activeEntityIds: ['hbf-nand-channel-bank', 'hbf-tsv-channel-fabric', 'hbf-base-die-ctrl', 'hbf-axi-link-layer'],
        activeLinkIds: ['bus-hbf-tsv-to-core', 'bus-hbf-basedie-to-tsv', 'bus-hbf-axi-to-basedie'],
        whenParams: { faultScenario: 'program-fail-replay' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: 'B channel returns 0x7 (Program Fail) followed by cascaded 0x6 (Write Order Violation)',
            slotUpdates: [
              {
                index: 3,
                label: 'B Program Fail (0x7)',
                hex: 'BSTS:0x7',
                state: 'error',
                meta: 'BUSER[5:2]=0x7 | Replay NAND block from Page-0 (WL-0 Str-0)',
              },
              {
                index: 4,
                label: 'B Write Order Err (0x6)',
                hex: 'BSTS:0x6',
                state: 'error',
                meta: 'BUSER[5:2]=0x6, [8:6]=0x2 | Follow-up page blocked by prior fail',
              },
            ],
          },
          {
            targetEntityId: 'hbf-nand-channel-bank',
            kind: 'CellMatrix',
            summary: 'Die 2 Bank 8 requires Page-0 block replay after program fail',
            cellUpdates: [
              {
                cellId: 'hbf-nand-d2-b8',
                state: 'refresh',
                tooltip: 'D2:B8 — Program Fail (BUSER=0x7) requires Page-0 block replay',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.6 Table 13 (pp.61-62); Section 11.5.2.6-11.5.2.7 (p.122)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Program Fail (BUSER[5:2]=0x7)',
                description: 'All pending/follow-up pages on the same bank-block return BUSER[5:2]=0x6, [8:6]=0x2.',
              },
            ],
            notes: 'If no spare NAND blocks remain for allocation, Base Die escalates to 0x8 (Mark Capacity Unusable).',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.6 Table 13 & 11.5.2.6-11.5.2.7 (pp.61-62, 122)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.6 Table 13 & 11.5.2.6-11.5.2.7 (pp.61-62, 122)',
      },
      {
        id: 'hbf-dbg-step-6-page0-replay',
        title: 'Sec 5.7 Page-0 Block Address Calculation & Host Data Replay',
        explanation:
          'Using the Section 5.7 formula (L1=QUOTIENT(A1,R4), B1=QUOTIENT(L1,R1*R2*R3), Bank_Num=Remainder(Remainder(L1,R1*R2*R3),R1*R2), L2=B1*R1*R2*R3+Bank_Num), the host calculates the Page-0 UCIe local channel address (L2*R4, WL-0 Str-0) and replays L2, L2+R5, ... from its local DRAM copy up through the failed page (triggering auto-erase on Page-0) before continuing to subsequent pages.',
        focusEntityId: 'hbf-base-die-ctrl',
        activeEntityIds: [
          'host-dram-memory',
          'host-mmu-tlb',
          'host-cpu-core',
          'hbf-ucie-phy-ctrl',
          'hbf-axi-link-layer',
          'hbf-base-die-ctrl',
          'hbf-tsv-channel-fabric',
          'hbf-nand-channel-bank',
        ],
        activeLinkIds: [
          'bus-tlb-to-dram',
          'bus-cpu-to-tlb',
          'bus-xpu-to-hbf-ucie',
          'bus-hbf-ucie-to-axi',
          'bus-hbf-axi-to-basedie',
          'bus-hbf-basedie-to-tsv',
          'bus-hbf-tsv-to-core',
        ],
        whenParams: { faultScenario: 'program-fail-replay' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-nand-channel-bank',
            kind: 'CellMatrix',
            summary: 'D2:B8 replayed sequentially from Page-0 (L2*R4) using host DRAM copy',
            cellUpdates: [
              {
                cellId: 'hbf-nand-d2-b8',
                state: 'programming',
                tooltip: 'D2:B8 — Replaying L2, L2+R5... from Page-0 (WL-0 Str-0)',
              },
            ],
          },
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: 'Replayed NAND block write commits with BUSER[5:2]=0x0',
            slotUpdates: [
              {
                index: 3,
                label: 'B Replay Commit OK',
                hex: 'BSTS:0x0',
                state: 'completed',
                meta: 'Page-0..P1 replayed from host DRAM copy -> BUSER[5:2]=0x0',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.7 (pp.62-63); Section 11.5.2.7 (p.122)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Page-0 Address Formula (Sec 5.7)',
                value: 'L2 = B1*R1*R2*R3 + Bank_Num; Addr = L2*R4',
                description: 'R1=dies, R2=banks/die, R3=pages/block, R4=64B units/page, R5=stripe width in DLUs.',
              },
            ],
            notes: 'Host should use its local DRAM copy during replay rather than reading back from HBF.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.7 & 11.5.2.7 (pp.62-63, 122)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.7 & 11.5.2.7 (pp.62-63, 122)',
      },
      {
        id: 'hbf-dbg-step-7-thermal-cattrip',
        title: 'Severe Thermal Throttling -> CATTRIP High & Status 0x9 Backpressure',
        explanation:
          'When HBF junction temperature exceeds TTTEMP.LTT (0x0150, 60 C + val*0.5 C), TMON.LTMS (0x0018[1]) latches 1 and clocks throttle until cooling below RTT. If temperature crosses TTTEMP.STT, HBF asserts CATTRIP HIGH, latches sticky TMON.CES (0x0018[0], not cleared by HBF_RESET), completes in-flight IO with RUSER/BUSER[5:2]=0x9 & [8:6]=0x1 (Severe Throttling Error), withholds link-layer FIFO credits, and deasserts AXI Ready until temperature recovers (or enters thermal shutdown).',
        focusEntityId: 'hbf-config-registers',
        activeEntityIds: [
          'hbf-core-nand-stack',
          'hbf-nand-channel-bank',
          'hbf-tsv-channel-fabric',
          'hbf-base-die-ctrl',
          'hbf-axi-link-layer',
          'hbf-ucie-phy-ctrl',
          'hbf-config-registers',
          'host-cpu-core',
        ],
        activeLinkIds: [
          'bus-hbf-tsv-to-core',
          'bus-hbf-basedie-to-tsv',
          'bus-hbf-axi-to-basedie',
          'bus-hbf-ucie-to-axi',
          'bus-hbf-ucie-sb-to-cfg',
          'bus-xpu-to-hbf-ucie',
        ],
        whenParams: { faultScenario: 'thermal-cattrip' },
        stateVisualPatches: [
          {
            targetEntityId: 'hbf-axi-link-layer',
            kind: 'RingBuffer',
            summary: 'AXI Ready deasserted, FIFO credits withheld, in-flight IO drained with Status 0x9',
            pointerUpdates: [{ pointerId: 'hbf-axi-credit', index: 0 }],
            slotUpdates: [
              {
                index: 0,
                label: 'R/B Severe Throttle (0x9)',
                hex: 'STS:0x9',
                state: 'error',
                meta: 'RUSER/BUSER[5:2]=0x9, [8:6]=0x1 | CATTRIP=HIGH | Credits=0',
              },
            ],
          },
          {
            targetEntityId: 'hbf-config-registers',
            kind: 'BitfieldStrip',
            summary: 'TMON.CES=1 (CATTRIP sticky), IO halted while maintenance commands remain supported',
            bitfieldUpdates: [
              {
                fieldId: 'hbf-bucc-en',
                valueHex: '0x0',
                valueBin: '0',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: SPEC_NAME,
            sectionRef: 'Section 5.5 Table 12 (p.60); Section 5.6 Table 13 (p.62); Section 5.9.2.6 & 5.9.2.20 (pp.73, 76-77); Section 9.2 (pp.106-108)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'TMON (0x0018) & TTTEMP (0x0150)',
                bits: 'TMON[1]=LTMS, [0]=CES; TTTEMP[23:0] STT/LTT/RTT',
                description: 'Threshold = 60 C + Value*0.5 C (60-124 C); CES is sticky across HBF_RESET.',
              },
              {
                name: 'Severe Throttling Error (0x9)',
                bits: 'RUSER/BUSER[5:2]=0x9, [8:6]=0x1',
                description: 'In-flight commands drain with 0x9; AXI Ready deasserts and credits stop until CATTRIP clears.',
              },
            ],
            notes: 'During Severe Throttling only maintenance commands are supported; rising further triggers automatic shutdown.',
            sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.5-5.6, 5.9.2.6, 5.9.2.20 & 9.2 (pp.60, 62, 73, 76-77, 106-108)',
          },
        ],
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.5-5.6, 5.9.2.6, 5.9.2.20 & 9.2 (pp.60, 62, 73, 76-77, 106-108)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.5-5.7, 5.9.2, 8.3-8.9, 9.2 & 11.5 (pp.59-63, 73-77, 87-108, 118-123)',
  },
];
