import type { Flow } from '../../schema/atlas';

export const flows: Flow[] = [
  {
    id: 'flow-ftl-l2p-write-amplification',
    title: 'SSD Write Coalescing, L2P Indirection & Out-of-Place Program',
    domain: 'ssd-soc-ftl-nand',
    summary:
      'DRAM write buffer coalescing, L2P table update, old physical page invalidation, and multi-plane NAND programming.',
    triggerPaths: ['host-write-coalesce', 'fdp-placed-write', 'slc-to-tlc-program'],
    parameters: [
      {
        id: 'fdpEnabled',
        label: 'FDP Placement',
        type: 'boolean',
        defaultValue: false,
      },
      {
        id: 'programMode',
        label: 'Program Path',
        type: 'enum',
        defaultValue: 'tlc-foggy-fine',
        options: [
          {
            value: 'slc-cache',
            label: 'SLC Cache',
            description: 'Fast binary SLC cache burst before background TLC folding',
          },
          {
            value: 'tlc-foggy-fine',
            label: 'TLC Foggy-Fine',
            description: '3-stage Binary -> Foggy -> Fine ISPP via plane-local SLC buffer',
          },
        ],
      },
      {
        id: 'iuAligned',
        label: '4K IU Aligned',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    steps: [
      {
        id: 'step-write-sqe-dma-pi',
        title: 'SQE Fetch, PRP/SGL DMA & DIF/DIX PI Check',
        explanation:
          'Front-End firmware fetches the 64-byte NVMe Write SQE from I/O SQ1, parses PRP1/PRP2 or SGL Data Block descriptors via the controller DMA engine, and validates T10 Protection Information (Guard CRC-16, Application Tag, Reference Tag) before passing 4 KiB user blocks and metadata to the FTL.',
        focusEntityId: 'nvme-controller',
        activeEntityIds: [
          'nvme-io-sq',
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'nvme-namespace',
          'nvme-pi-engine',
          'ssd-ftl-engine',
        ],
        activeLinkIds: ['bus-ctrl-to-iosq', 'bus-ctrl-to-prp-dma', 'bus-ctrl-to-ns', 'bus-ns-to-pi', 'bus-pi-to-ftl'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1 fetches Write SQE (CID=0102) into Front-End pipeline',
            pointerUpdates: [{ pointerId: 'iosq-head', index: 3 }],
            slotUpdates: [
              {
                index: 2,
                label: 'Write (01h)',
                hex: '0x01',
                state: 'active',
                meta: 'CID=0102 NSID=1 4K+PI',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-pi-engine',
            kind: 'BitfieldStrip',
            summary: 'Guard CRC-16 and Reference Tag verified on inbound 4K+64 DIX payload',
            bitfieldUpdates: [
              {
                fieldId: 'pi-guard',
                valueHex: '0xA4F2',
                mutated: true,
              },
              {
                fieldId: 'pi-reftag',
                valueHex: '0x00001002',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['host-write-coalesce', 'fdp-placed-write', 'slc-to-tlc-program'],
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
            sectionRef: 'Section 3.2.4 (Write) & Section 5.3 (End-to-End Data Protection)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Write CDW12.PRINFO',
                bits: '29:26',
                description: 'PRACT and PRCHK [GRDCHK, ATCHK, RTCHK] verify or insert Guard/App/Ref tags.',
              },
            ],
            notes: 'OCP DSSD v2.8 DIX-1 checks Guard CRC-16 across 4 KiB user data + 56B metadata.',
            sourceCitation: 'NVM Command Set 1.3, Sec. 3.2.4 & 5.3, pp. 42, 130-137',
          },
        ],
        sourceCitation: 'NVMe Base 2.4 Sec. 4.3 (pp. 184-191); NVM Command Set 1.3 Sec. 5.3 (pp. 130-137)',
      },
      {
        id: 'step-write-dram-coalesce-aligned',
        title: 'HFIFO Parity & MPECC DRAM Superpage Coalescing',
        explanation:
          'Host write data passes through on-die SRAM Host FIFO (protected by HFIFO parity) into PLP-backed controller DRAM (protected by Memory Protection ECC, MPECC). Because the starting LBA is aligned to the 4 KiB FTL Indirection Unit (IU), the FTL coalesces full 4 KiB pages into a superpage stripe without read-modify-write penalty.',
        focusEntityId: 'ssd-dram-write-buffer',
        activeEntityIds: ['nvme-pi-engine', 'ssd-embedded-cores', 'ssd-ftl-engine', 'ssd-dram-write-buffer'],
        activeLinkIds: ['bus-pi-to-ftl', 'bus-cores-to-ftl', 'bus-ftl-to-dram'],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-dram-write-buffer',
            kind: 'CellMatrix',
            summary: 'HFIFO parity checked; WB5 & WB6 coalesced in MPECC-protected PLP DRAM',
            cellUpdates: [
              {
                cellId: 'dram-slot-14',
                state: 'flushing',
                hex: 'PAR:OK',
                tooltip: 'On-die SRAM HFIFO parity verified before DRAM Manager enqueue',
              },
              {
                cellId: 'dram-slot-5',
                label: 'WB5',
                hex: '0x4K',
                state: 'write-dirty',
                tooltip: 'Coalesced 4 KiB IU-aligned write buffered in PLP DRAM (MPECC)',
              },
              {
                cellId: 'dram-slot-6',
                label: 'WB6',
                hex: '0x4K',
                state: 'write-dirty',
                tooltip: 'Coalesced 4 KiB IU-aligned write awaiting superpage flush',
              },
            ],
          },
          {
            targetEntityId: 'ssd-ftl-engine',
            kind: 'BitfieldStrip',
            summary: 'FTL confirms 4 KiB IU alignment (SMART-21 Unaligned I/O = 0)',
            bitfieldUpdates: [
              {
                fieldId: 'ftl-iu-shift',
                valueHex: '0x0',
                description: 'Aligned to FTL Indirection Unit; no RMW padding required.',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Unaligned IU Write',
            condition: 'iuAligned == false',
            targetStepId: 'step-write-dram-coalesce-unaligned',
          },
          {
            label: 'FDP Placement Active',
            condition: 'fdpEnabled == true',
            targetStepId: 'step-write-fdp-placement',
          },
        ],
        whenParams: { iuAligned: true },
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.1.3.8 (Data Path Protection, Fig. 9.3)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'HFIFO Parity -> DRAM MPECC',
                description:
                  'HFIFO parity guards SRAM against soft errors; MPECC protects buffered data and L2P metadata while staged in controller DRAM.',
              },
            ],
            notes: 'Write coalescing packs multiple 4 KiB chunks to program full 16 KiB NAND pages across channels.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.8 pp. 258-259 (book p. 244-245)',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.8 pp. 258-259; OCP DSSD v2.8 PLP-1 p. 225',
      },
      {
        id: 'step-write-dram-coalesce-unaligned',
        title: 'Unaligned IU Write RMW Padding & SMART-21 Increment',
        explanation:
          'When a write I/O starting LBA is unaligned to the FTL Indirection Unit (IU) size, the FTL must stage a read-modify-write merge in MPECC-protected DRAM and increment OCP DSSD SMART-21 (Unaligned I/O, Log C0h Bytes 143:136), increasing internal media bytes written.',
        focusEntityId: 'ssd-ftl-engine',
        activeEntityIds: ['ssd-dram-write-buffer', 'ssd-ftl-engine', 'nvme-controller', 'ocp-smart-extended-c0'],
        activeLinkIds: ['bus-ftl-to-dram', 'bus-ctrl-to-ftl', 'bus-ctrl-to-smart-c0'],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-ftl-engine',
            kind: 'BitfieldStrip',
            summary: 'IU misalignment flagged; RMW padding triggered in DRAM',
            bitfieldUpdates: [
              {
                fieldId: 'ftl-iu-shift',
                valueHex: '0x1',
                description: 'Unaligned starting LBA detected; SMART-21 Unaligned I/O counter incremented.',
              },
            ],
          },
          {
            targetEntityId: 'ssd-dram-write-buffer',
            kind: 'CellMatrix',
            summary: 'WB5 holds read-modify-write merged IU page in MPECC DRAM',
            cellUpdates: [
              {
                cellId: 'dram-slot-5',
                label: 'WB5:RMW',
                hex: 'UNALN',
                state: 'ecc-corr',
                tooltip: 'Read-modify-write merged IU buffer from unaligned host write',
              },
            ],
          },
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'Log C0h Bytes 143:136 (SMART-21) tracks unaligned write start',
            mappingUpdates: [
              {
                entryId: 'c0-media-units',
                meta: 'SMART-1 MUW + SMART-21 Unaligned++',
                status: 'remapped',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'FDP Placement Active',
            condition: 'fdpEnabled == true',
            targetStepId: 'step-write-fdp-placement',
          },
        ],
        whenParams: { iuAligned: false },
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD v2.8',
            sectionRef: 'Sec. 4.8.6 (SMART-21 Unaligned I/O, Bytes 143:136)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SMART-21 Unaligned I/O',
                offset: 'Log C0h Bytes 143:136',
                size: '8 B',
                access: 'RO',
                description: 'Counts write I/Os whose starting LBA is unaligned to FTL IU size (resets on power cycle).',
              },
            ],
            notes: 'Unaligned writes force extra read/merge overhead and elevate Write Amplification.',
            sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.8.6 p. 36',
          },
        ],
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.8.6 SMART-21 (p. 36)',
      },
      {
        id: 'step-write-fdp-placement',
        title: 'FDP DSPEC PID -> RUH -> Isolated Reclaim Unit Routing',
        explanation:
          'Because Flexible Data Placement (FDP) is active on the Endurance Group, the FTL routes the Write (DTYPE=02h, CDW13.DSPEC PID) through the Reclaim Unit Handle (RUH) into its dedicated erase-aligned Reclaim Unit (RU), decrementing RUAMW and preventing mixed-lifetime streams from co-mingling in the same erase block.',
        focusEntityId: 'nvme-fdp-reclaim-unit',
        activeEntityIds: ['nvme-namespace', 'nvme-fdp-ruh', 'nvme-fdp-reclaim-unit', 'ssd-ftl-engine'],
        activeLinkIds: ['bus-ns-to-fdp-ruh', 'bus-fdp-ruh-to-ru', 'bus-fdp-to-ftl'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-fdp-ruh',
            kind: 'MappingTable',
            summary: 'PID 0x0001 maps to RUH 1 -> RG0 / RU #1 with decremented RUAMW',
            mappingUpdates: [
              {
                entryId: 'ruh-map-1',
                meta: 'Persistently Isolated (2h) | RUAMW: 511K',
                status: 'hit',
              },
            ],
          },
          {
            targetEntityId: 'nvme-fdp-reclaim-unit',
            kind: 'CellMatrix',
            summary: 'RU0 / RUH0 receives stream-isolated allocation without cross-stream mixing',
            cellUpdates: [
              {
                cellId: 'ru-rg0-0',
                hex: '76%',
                state: 'active',
                tooltip: 'RG0 RU #0 bound to RUH 0; RUAMW decremented by write blocks',
              },
            ],
          },
          {
            targetEntityId: 'ssd-ftl-engine',
            kind: 'BitfieldStrip',
            summary: 'FTL superblock allocator locked to FDP Reclaim Unit boundary',
            bitfieldUpdates: [
              {
                fieldId: 'ftl-fdp-mode',
                valueHex: '0x1',
                valueBin: '01',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['fdp-placed-write', 'host-write-coalesce', 'slc-to-tlc-program'],
        whenParams: { fdpEnabled: true },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Rev 2.4',
            sectionRef: 'Section 3.2.4 & Section 8.1.12 (Flexible Data Placement)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'CDW13.DSPEC (PID) & RUAMW',
                description:
                  'Routes stream writes to an isolated Reclaim Unit and tracks Host vs Media Bytes Written in Log 22h.',
              },
            ],
            notes: 'Stream isolation drives Write Amplification (MBMW / HBMW) toward 1.0.',
            sourceCitation: 'NVMe Base 2.4, Sec. 3.2.4 p. 110, Sec. 5.2.13.1.31 p. 324, Sec. 8.1.12 pp. 673-678',
          },
        ],
        sourceCitation: 'NVMe Base 2.4 Sec. 3.2.4 & 8.1.12 (pp. 110, 673-678); OCP DSSD v2.8 Sec. 6.1 (pp. 216-217)',
      },
      {
        id: 'step-write-l2p-out-of-place',
        title: 'Out-of-Place Superpage Allocation, L2P Remap & Old Page Invalidation',
        explanation:
          'Because NAND flash cells cannot be overwritten in place without erasing an entire block, the FTL allocates the next sequential superpage inside open Superblock 0x04A, marks the previous physical page invalid in the block metadata bitmap, updates the L2P indirection table (NS1:LBA 0x0002 -> Ch2/Die0/Pln0/Blk4/Pg7), and advances the crash-recovery journal epoch.',
        focusEntityId: 'ssd-l2p-mapping-table',
        activeEntityIds: ['ssd-ftl-engine', 'ssd-l2p-mapping-table', 'ssd-dram-write-buffer', 'nvme-controller', 'nvme-io-cq'],
        activeLinkIds: ['bus-ftl-to-l2p', 'bus-ftl-to-dram', 'bus-ctrl-to-ftl', 'bus-ctrl-to-iocq'],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-l2p-mapping-table',
            kind: 'MappingTable',
            summary: 'LBA 0x0002 remapped out-of-place; stale PBA entry invalidated',
            mappingUpdates: [
              {
                entryId: 'l2p-entry-2',
                targetValue: 'Ch2/Die0/Pln0/Blk4/Pg7',
                targetHex: '0x200407',
                meta: 'Remapped (Out-of-Place Superpage)',
                status: 'remapped',
              },
              {
                entryId: 'l2p-entry-4',
                meta: 'Invalidated -> Pending GC Reclaim',
                status: 'invalidated',
              },
            ],
          },
          {
            targetEntityId: 'ssd-ftl-engine',
            kind: 'BitfieldStrip',
            summary: 'Open superblock cursor advanced (0x064 -> 0x065) and journal epoch bumped',
            bitfieldUpdates: [
              {
                fieldId: 'ftl-next-spg',
                valueHex: '0x065',
              },
              {
                fieldId: 'ftl-journal-seq',
                valueHex: '0xA',
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'PLP-1 backed early CQE posted to CQ1 once data & L2P journal are in PLP DRAM',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQ1 CID=0102',
                hex: '0x0000',
                state: 'completed',
                meta: 'P=1 SQHD=3 PLP-Acked',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.1.1 (Superblock Striping) & Sec. 9.1.3.2 (FTL Out-of-Place Write)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'L2P Out-of-Place Remap',
                description:
                  'Old physical page is marked invalid; new data appends sequentially to open superblock page cursor.',
              },
            ],
            notes: 'OCP DSSD PLP-1 allows host CQE completion as soon as payload and FTL journal delta are protected by holdup capacitors.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.1 pp. 250-252 & Sec. 9.1.3.2 p. 254',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.2 (p. 254); OCP DSSD v2.8 PLP-1 (p. 225)',
      },
      {
        id: 'step-write-lfsr-aes-ldpc',
        title: 'LBA-Seeded LFSR Scramble, AES-XTS-256 Encrypt & QC-LDPC Encode',
        explanation:
          'Draining from DRAM (checking MPECC), the pipeline XORs each page with an n-bit LFSR scrambler seeded by LBA (equalizing 0/1 density without needing re-scrambling during future GC moves), encrypts via inline AES-XTS-256, appends systematic QC-LDPC (n-k) parity bits plus codeword CRC and superpage XOR RAID parity.',
        focusEntityId: 'ssd-ecc-ldpc-engine',
        activeEntityIds: ['ssd-dram-write-buffer', 'crypto-xts-aes-engine', 'ssd-ecc-ldpc-engine'],
        activeLinkIds: ['bus-dram-to-crypto', 'bus-crypto-to-ldpc'],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-dram-write-buffer',
            kind: 'CellMatrix',
            summary: 'WB5 draining through MPECC check to LFSR + AES-XTS + LDPC pipeline',
            cellUpdates: [
              {
                cellId: 'dram-slot-5',
                state: 'flushing',
                tooltip: 'Draining MPECC-verified page to LFSR/AES-XTS/LDPC encoder',
              },
            ],
          },
          {
            targetEntityId: 'crypto-xts-aes-engine',
            kind: 'CellMatrix',
            summary: 'Range 1 AES-XTS-256 keyslot KS01 encrypts scrambled payload inline',
            cellUpdates: [
              {
                cellId: 'mek-slot-01',
                state: 'active-xts256',
                hex: 'ENC',
                tooltip: 'Inline XTS-AES-256 encrypting Range 1 write stream',
              },
            ],
          },
          {
            targetEntityId: 'ssd-ecc-ldpc-engine',
            kind: 'BitfieldStrip',
            summary: 'Systematic QC-LDPC codeword c = m*G generated with superpage XOR parity',
            bitfieldUpdates: [
              {
                fieldId: 'ldpc-cw-data',
                valueHex: '0xD41B_902F',
              },
              {
                fieldId: 'ldpc-cw-parity',
                valueHex: '0x6B14',
              },
              {
                fieldId: 'ldpc-syndrome',
                valueHex: '0x00',
              },
              {
                fieldId: 'ldpc-xor-invoked',
                valueHex: '0x1',
                valueBin: '01',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.1.3.6 (LFSR & AES), Sec. 9.1.3.7 (ECC), Sec. 9.1.3.10 (Superpage Parity)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'LBA-Seeded LFSR + AES-XTS + LDPC',
                description:
                  'LFSR ensures 50/50 0/1 distribution; ECC encodes ciphertext so raw NAND errors are corrected before AES decryption.',
              },
            ],
            notes: 'Codeword CRC stored in NAND FIFO and OOB spare guards against ECC miscorrection.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.6-9.1.3.10 pp. 256-262',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.6-9.1.3.10 (pp. 256-262)',
      },
      {
        id: 'step-write-channel-die-interleave',
        title: 'ONFI/Toggle DDR Channel Interleave & Multi-Plane Buffer Load',
        explanation:
          'The NAND Channel Controller asserts CE# and streams CLE/ALE/DQ[7:0] + bidirectional DQS transfers across parallel channels, pipelining codewords into per-plane Page Buffers and Cache Registers so multiple planes and interleaved dies overlap ~200 us tPROG array busy intervals.',
        focusEntityId: 'nand-plane',
        activeEntityIds: ['ssd-ecc-ldpc-engine', 'ssd-nand-channel-ctrl', 'nand-package', 'nand-die', 'nand-plane'],
        activeLinkIds: ['bus-ldpc-to-nandctrl', 'bus-nandctrl-to-pkg', 'bus-pkg-to-die', 'bus-die-to-plane'],
        stateVisualPatches: [
          {
            targetEntityId: 'nand-package',
            kind: 'CellMatrix',
            summary: 'CE0# active on DQ bus while CE1#/CE4# execute interleaved tPROG',
            cellUpdates: [
              {
                cellId: 'pkg-die-0',
                state: 'active-die',
                tooltip: 'LUN0 receiving CLE/ALE/DQ codeword over DDR bus',
              },
              {
                cellId: 'pkg-die-1',
                state: 'busy-prog',
                tooltip: 'LUN1 overlapped tPROG (~200 us)',
              },
            ],
          },
          {
            targetEntityId: 'nand-die',
            kind: 'CellMatrix',
            summary: 'Planes 0 and 1 transition to concurrent multi-plane program',
            cellUpdates: [
              {
                cellId: 'die-pln-0',
                state: 'plane-prog',
                tooltip: 'Plane 0 programming pipelined page buffer',
              },
              {
                cellId: 'die-pln-1',
                state: 'plane-prog',
                tooltip: 'Plane 1 executing concurrent multi-plane program',
              },
            ],
          },
          {
            targetEntityId: 'nand-plane',
            kind: 'CellMatrix',
            summary: 'Page Buffers PB[0:7K] and Cache Registers CR[0:7K] latched with codeword',
            cellUpdates: [
              {
                cellId: 'pln-reg-0',
                state: 'page-buf',
                hex: 'LOAD',
              },
              {
                cellId: 'pln-reg-2',
                state: 'page-buf',
                hex: 'PIPE',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'SLC Cache Burst',
            condition: 'programMode == slc-cache',
            targetStepId: 'step-write-slc-cache-program',
          },
          {
            label: 'TLC Foggy-Fine ISPP',
            condition: 'programMode == tlc-foggy-fine',
            targetStepId: 'step-write-tlc-foggy-fine-ispp',
          },
        ],
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 1.6 (Multi-Channel), Sec. 6.1-6.3 (Die/Plane & DDR Bus)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Die Interleaving & Cache Register Pipeline',
                description:
                  'Separates shared DQ[7:0] bus bursts from internal tPROG via per-plane Cache Registers and CE# multiplexing.',
              },
            ],
            notes: 'Sustained controller BW scales across channels Nc and dies Nd minus busy dies ni.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 1.6 pp. 31-32 & Sec. 6.2-6.3 pp. 150-160',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 1.6 (pp. 31-32) & Sec. 6.2-6.3 (pp. 150-160)',
      },
      {
        id: 'step-write-slc-cache-program',
        title: 'SLC Cache One-Shot Programming & Background Fold Queueing',
        explanation:
          'In SLC Cache mode, the controller applies one-shot binary ISPP pulses to program 1 bit per cell into plane-local SLC buffer blocks (Blk 06), achieving low program latency before asynchronously folding closed SLC blocks into dense 3-bit/cell TLC blocks during idle windows (which adds internal folding writes to WAF).',
        focusEntityId: 'nand-plane',
        activeEntityIds: [
          'ocp-smart-extended-c0',
          'nvme-controller',
          'ssd-ftl-engine',
          'ssd-nand-channel-ctrl',
          'nand-die',
          'nand-plane',
          'nand-block',
          'nand-page',
        ],
        activeLinkIds: [
          'bus-ctrl-to-smart-c0',
          'bus-ctrl-to-ftl',
          'bus-ftl-to-nandctrl',
          'bus-nandctrl-to-die',
          'bus-die-to-plane',
          'bus-plane-to-block',
          'bus-block-to-page',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nand-plane',
            kind: 'CellMatrix',
            summary: 'Plane-local SLC buffer Blk 06 absorbs burst write in 1-bit/cell mode',
            cellUpdates: [
              {
                cellId: 'pln-blk-2',
                label: 'Blk 06',
                hex: 'SLC:WR',
                state: 'slc-buf',
                tooltip: 'One-shot SLC cache burst complete; queued for TLC fold',
              },
            ],
          },
          {
            targetEntityId: 'nand-block',
            kind: 'CellMatrix',
            summary: 'WL2.C programmed in fast SLC mode; cursor advances to WL2.M',
            cellUpdates: [
              {
                cellId: 'blk-cell-7',
                state: 'slc-mode',
                tooltip: 'Programmed in fast 1-bit/cell SLC burst mode',
              },
              {
                cellId: 'blk-cell-8',
                state: 'open-next',
              },
            ],
          },
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'SMART-1 Physical Media Units Written updated (includes SLC + fold writes)',
            mappingUpdates: [
              {
                entryId: 'c0-media-units',
                meta: '16B | SLC Burst + Pending Fold',
                status: 'remapped',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['slc-to-tlc-program', 'host-write-coalesce', 'fdp-placed-write'],
        whenParams: { programMode: 'slc-cache' },
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.2.4 (One-Shot SLC Program) & OCP DSSD SMART-1 / SMART-9',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'SLC One-Shot ISPP & SMART-9',
                description:
                  'One-shot binary ISPP skips multi-step interference mitigation; OCP SMART-9 tracks wear across both SLC and TLC media.',
              },
            ],
            notes: 'Folding SLC cache into TLC adds 1x internal write amplification unless host overwrites before fold.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.2.4 p. 269; OCP DSSD v2.8 SMART-1/9 pp. 31-32',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.2.4 (p. 269); OCP DSSD v2.8 (pp. 31-32)',
      },
      {
        id: 'step-write-tlc-foggy-fine-ispp',
        title: 'TLC 3-Stage Foggy-Fine ISPP & SSL Channel Inhibit',
        explanation:
          'To suppress cell-to-cell program interference across tight 8-state TLC Vth windows (ER, P1..P7), the NAND die executes 3-stage Foggy-Fine Incremental Step-Pulse Programming (Binary -> Foggy -> Fine, Vprogram ~16-19 V, dV ~250 mV + Vverify), buffering intermediate bits in plane-local SLC buffers and inhibiting bitlines via SSL once cells pass Vverify.',
        focusEntityId: 'nand-page',
        activeEntityIds: [
          'ocp-smart-extended-c0',
          'nvme-controller',
          'ssd-ftl-engine',
          'ssd-nand-channel-ctrl',
          'nand-die',
          'nand-plane',
          'nand-block',
          'nand-page',
        ],
        activeLinkIds: [
          'bus-ctrl-to-smart-c0',
          'bus-ctrl-to-ftl',
          'bus-ftl-to-nandctrl',
          'bus-nandctrl-to-die',
          'bus-die-to-plane',
          'bus-plane-to-block',
          'bus-block-to-page',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nand-block',
            kind: 'CellMatrix',
            summary: 'WL2.C committed valid after Foggy-Fine ISPP; sequential cursor moves to WL2.M',
            cellUpdates: [
              {
                cellId: 'blk-cell-7',
                state: 'valid',
                tooltip: 'WL2.C fine-programmed and Vverify passed',
              },
              {
                cellId: 'blk-cell-8',
                state: 'open-next',
                tooltip: 'Next sequential page cursor for ISPP',
              },
              {
                cellId: 'blk-cell-12',
                state: 'slc-mode',
                tooltip: 'SSL turned off per-bitline to inhibit cells >= Vverify',
              },
            ],
          },
          {
            targetEntityId: 'nand-page',
            kind: 'CellMatrix',
            summary: '16 KiB main + OOB LDPC/PI/CRC latched; TLC Vth states tightened into ER..P7',
            cellUpdates: [
              {
                cellId: 'page-cell-0',
                state: 'user-chunk',
                hex: 'PROG',
              },
              {
                cellId: 'page-cell-4',
                state: 'oob-spare',
                hex: 'LDPC',
              },
              {
                cellId: 'page-cell-15',
                state: 'ispp-verify',
                hex: 'FINE',
                tooltip: 'Fine ISPP tightened P7 (< Vpass) with Vverify pass',
              },
            ],
          },
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'SMART-1 Physical Media Units Written updated for WAF accounting',
            mappingUpdates: [
              {
                entryId: 'c0-media-units',
                meta: '16B | User+Meta TLC Commit',
                status: 'valid',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['slc-to-tlc-program', 'host-write-coalesce', 'fdp-placed-write'],
        whenParams: { programMode: 'tlc-foggy-fine' },
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 6.6 (ISPP), Sec. 9.2.4 (Fig. 9.11 Foggy-Fine Program)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Foggy-Fine ISPP',
                value: 'VPGM ~16-19 V, dISPP ~250 mV',
                description:
                  'Binary -> Foggy -> Fine pulses with intermediate SLC buffer and SSL self-boosted inhibit.',
              },
            ],
            notes: 'Fine programming tightens ER..P7 Vth distributions after adjacent wordline foggy writes.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.6 pp. 179-181 & Sec. 9.2.4 pp. 269-270',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.6 (pp. 179-181) & Sec. 9.2.4 (pp. 269-270)',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.1.1-9.1.4 & 9.2.4 (pp. 250-270); NVMe Base 2.4 Sec. 3.2.4 & 8.1.12; OCP DSSD v2.8 Sec. 4.8.6 & 7.8',
  },
  {
    id: 'flow-ssd-gc-wear-level-refresh',
    title: 'SSD Garbage Collection, Dual-Pool Wear Leveling & Background Refresh',
    domain: 'ssd-soc-ftl-nand',
    summary:
      'Victim block selection, valid page migration, erase cycle balancing across hot/cold pools, and retention refresh.',
    triggerPaths: ['greedy-gc', 'dual-pool-wl', 'retention-refresh'],
    parameters: [
      {
        id: 'gcUrgency',
        label: 'GC Priority',
        type: 'enum',
        defaultValue: 'bg-idle',
        options: [
          {
            value: 'bg-idle',
            label: 'Background Idle',
            description: 'Opportunistic background compaction preemptible by host I/O',
          },
          {
            value: 'critical-gc',
            label: 'Critical (EVTDEF-14)',
            description: 'Low erased spare blocks force urgent foreground GC + erase',
          },
        ],
      },
      {
        id: 'refreshStrategy',
        label: 'Refresh Mode',
        type: 'enum',
        defaultValue: 'hybrid-vispp',
        options: [
          {
            value: 'remapping',
            label: 'Remapping Refresh',
            description: 'ECC-correct and copy valid pages to a fresh free block',
          },
          {
            value: 'hybrid-vispp',
            label: 'Hybrid V-ISPP',
            description: 'Replenish lost charge in-place via Verify-ISPP when right-shifts are low',
          },
        ],
      },
      {
        id: 'highTemp',
        label: 'High Temp (Arrhenius)',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    steps: [
      {
        id: 'step-gc-victim-selection',
        title: 'SMART-17 Free-Block Check & Greedy Victim Block Selection',
        explanation:
          'As out-of-place writes fragment NAND blocks, erased spare capacity drops relative to overprovisioning OP = (PBA - LBA) / LBA. The GC engine checks SMART-17 % Free Blocks (erased / (erased + waiting-to-erase)) and selects the fragmented victim block with the highest invalid page count to minimize valid-page copy amplification.',
        focusEntityId: 'ssd-gc-wear-leveling',
        activeEntityIds: [
          'ocp-smart-extended-c0',
          'nvme-controller',
          'ssd-ftl-engine',
          'ssd-gc-wear-leveling',
          'ssd-nand-channel-ctrl',
          'nand-die',
          'nand-plane',
          'nand-block',
        ],
        activeLinkIds: [
          'bus-ctrl-to-smart-c0',
          'bus-ctrl-to-ftl',
          'bus-gc-to-ftl',
          'bus-ftl-to-nandctrl',
          'bus-nandctrl-to-die',
          'bus-die-to-plane',
          'bus-plane-to-block',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-gc-wear-leveling',
            kind: 'BitfieldStrip',
            summary: 'GC selects fragmented victim block (3/6 pages invalid); SMART-17 at 20%',
            bitfieldUpdates: [
              {
                fieldId: 'gc-free-pct',
                valueHex: '0x14',
              },
              {
                fieldId: 'gc-state-mode',
                valueHex: '0x2',
                valueBin: '0010',
              },
            ],
          },
          {
            targetEntityId: 'nand-block',
            kind: 'CellMatrix',
            summary: 'Victim block shows stale invalidated pages (WL0.L, WL1.L, WL1.C) mixed with valid pages',
            cellUpdates: [
              {
                cellId: 'blk-cell-0',
                state: 'invalid',
                tooltip: 'Invalidated page — no migration needed',
              },
              {
                cellId: 'blk-cell-3',
                state: 'invalid',
                tooltip: 'Invalidated page — no migration needed',
              },
              {
                cellId: 'blk-cell-4',
                state: 'invalid',
                tooltip: 'Invalidated page — no migration needed',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Critical GC Trigger',
            condition: 'gcUrgency == critical-gc',
            targetStepId: 'step-gc-critical-escalation',
          },
        ],
        whenParams: { gcUrgency: 'bg-idle' },
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.1.3.3 (Garbage Collection) & Sec. 9.1.4 (WA vs OP, Fig. 9.5)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Greedy Victim Selection',
                description:
                  'Selects block with maximum invalid pages to reduce valid-page copies and Write Amplification.',
              },
            ],
            notes: 'Higher overprovisioning OP lowers WA by letting blocks age and accumulate more invalid pages.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.3 pp. 255-256 & Sec. 9.1.4 pp. 262-263',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.3 & 9.1.4 (pp. 255-263); OCP DSSD v2.8 SMART-17 (p. 34)',
      },
      {
        id: 'step-gc-critical-escalation',
        title: 'Critical GC Threshold (EVTDEF-14) Foreground Prioritization',
        explanation:
          'When erased usable NAND drops below the critical free-block threshold (or OCP Feature C0h EVTDEF-14 000Dh is injected), SMART-17 falls sharply and the controller preempts background pacing to prioritize foreground GC compaction and block erasure so host writes do not stall.',
        focusEntityId: 'ssd-gc-wear-leveling',
        activeEntityIds: ['ssd-gc-wear-leveling', 'ssd-ftl-engine', 'nvme-controller', 'ocp-smart-extended-c0'],
        activeLinkIds: ['bus-gc-to-ftl', 'bus-ctrl-to-ftl', 'bus-ctrl-to-smart-c0'],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-gc-wear-leveling',
            kind: 'BitfieldStrip',
            summary: 'SMART-17 drops to 5% (0x05); GC mode escalates to Critical GC (0xF)',
            bitfieldUpdates: [
              {
                fieldId: 'gc-free-pct',
                valueHex: '0x05',
              },
              {
                fieldId: 'gc-state-mode',
                valueHex: '0xF',
                valueBin: '1111',
              },
            ],
          },
        ],
        branches: [],
        whenParams: { gcUrgency: 'critical-gc' },
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD v2.8',
            sectionRef: 'Sec. 4.15.3.4 (EVTDEF-14 Critical Garbage Collection, Event ID 000Dh)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'EVTDEF-14 (000Dh)',
                value: 'Critical GC Priority',
                description:
                  'Forces device to prioritize GC and NAND erasure to prevent write rejection when erased NAND is scarce.',
              },
            ],
            notes: 'Recovery Type 3, Notification Type 0 per OCP Event Injection table.',
            sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.15.3.4 p. 177',
          },
        ],
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.15.3.4 EVTDEF-14 (p. 177)',
      },
      {
        id: 'step-gc-valid-migrate-l2p',
        title: 'Valid Page ECC Scrub, Migration & Atomic L2P Remap',
        explanation:
          'Remaining valid pages in the victim block (WL0.C, WL0.M, WL1.M, WL2.L) are read through the LDPC decoder into DRAM to scrub accumulated bit errors. Because the LFSR scrambler is seeded by logical address (LBA), migrated pages skip descramble/rescramble, write to a fresh destination block, atomically update L2P entries, and increment Write Amplification (WAF).',
        focusEntityId: 'ssd-l2p-mapping-table',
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
          'ssd-l2p-mapping-table',
          'ssd-gc-wear-leveling',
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
          'bus-ftl-to-l2p',
          'bus-gc-to-ftl',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-l2p-mapping-table',
            kind: 'MappingTable',
            summary: 'Valid LBAs migrated to Ch1/Die1/Pln0/Blk24; L2P pointers atomically remapped',
            mappingUpdates: [
              {
                entryId: 'l2p-entry-0',
                targetValue: 'Ch1/Die1/Pln0/Blk24/Pg0',
                targetHex: '0x141800',
                meta: 'GC Migrated | Valid',
                status: 'remapped',
              },
              {
                entryId: 'l2p-entry-1',
                targetValue: 'Ch1/Die1/Pln0/Blk24/Pg1',
                targetHex: '0x141801',
                meta: 'GC Migrated | Valid',
                status: 'remapped',
              },
            ],
          },
          {
            targetEntityId: 'ssd-gc-wear-leveling',
            kind: 'BitfieldStrip',
            summary: 'Valid page migration increments WAF (1.50x -> 1.62x in Q4.4)',
            bitfieldUpdates: [
              {
                fieldId: 'gc-waf-q8',
                valueHex: '0x01A',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.1.3.3 & Sec. 9.1.3.6 (LBA-Seeded LFSR during GC)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'LBA-Seeded Scrambler Preservation',
                description:
                  'Since LBA does not change on GC relocation, scrambled data need not be descrambled and rescrambled.',
              },
            ],
            notes: 'Endurance Group Log 09h exposes Data Units Written (DUW) vs Media Units Written (MUW) for WAF.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.3 pp. 255-256 & Sec. 9.1.3.6 p. 257',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.3 & 9.1.3.6 (pp. 255-257); NVMe Base 2.4 Log 09h (p. 264)',
      },
      {
        id: 'step-gc-block-erase-free-list',
        title: 'Common P-Well Verase Staircase (~23V), Erase Verify & Free List Return',
        explanation:
          'Once all valid pages are evacuated, the plane row/well controller biases the shared p-well up to Verase (~23 V staircase, max 4 pulses, ~1 ms) with wordlines at 0 V to eject charge via Fowler-Nordheim tunneling, verifies Vth <= 0 V across all columns (0xFF), increments the block P/E counter, and returns the block to the erased spare pool (raising SMART-17).',
        focusEntityId: 'nand-block',
        activeEntityIds: [
          'ocp-smart-extended-c0',
          'nvme-controller',
          'ssd-ftl-engine',
          'ssd-gc-wear-leveling',
          'ssd-nand-channel-ctrl',
          'nand-die',
          'nand-plane',
          'nand-block',
        ],
        activeLinkIds: [
          'bus-ctrl-to-smart-c0',
          'bus-ctrl-to-ftl',
          'bus-gc-to-ftl',
          'bus-ftl-to-nandctrl',
          'bus-nandctrl-to-die',
          'bus-die-to-plane',
          'bus-plane-to-block',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nand-block',
            kind: 'CellMatrix',
            summary: 'Victim block erased (0xFF) via 23V p-well pulse; P/E count incremented 412 -> 413',
            cellUpdates: [
              { cellId: 'blk-cell-0', hex: '0xFF', state: 'erased' },
              { cellId: 'blk-cell-1', hex: '0xFF', state: 'erased' },
              { cellId: 'blk-cell-2', hex: '0xFF', state: 'erased' },
              { cellId: 'blk-cell-3', hex: '0xFF', state: 'erased' },
              { cellId: 'blk-cell-4', hex: '0xFF', state: 'erased' },
              { cellId: 'blk-cell-5', hex: '0xFF', state: 'erased' },
              { cellId: 'blk-cell-6', hex: '0xFF', state: 'erased' },
              { cellId: 'blk-cell-13', label: 'PE:413', hex: '0x19D', state: 'valid' },
              { cellId: 'blk-cell-15', label: 'VERASE', hex: '23V', state: 'slc-mode' },
            ],
          },
          {
            targetEntityId: 'ssd-gc-wear-leveling',
            kind: 'BitfieldStrip',
            summary: 'Reclaimed block restores SMART-17 % Free Blocks to 24% (0x18)',
            bitfieldUpdates: [
              {
                fieldId: 'gc-free-pct',
                valueHex: '0x18',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 6.7 (Block Erase, Tables 6.1-6.2) & Sec. 9.2.4 (Fig. 9.9c)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Verase Staircase & Erase Verify',
                value: 'Up to 23 V, max 4 pulses',
                description:
                  'Common p-well biased high with all wordlines grounded; erase verify checks Vth <= 0 V across all bitlines.',
              },
            ],
            notes: 'Failure to pass erase verify after max pulses flags a Growth Bad Block (GBB).',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.7 pp. 181-182 & Sec. 9.2.4 p. 268',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.7 (pp. 181-182) & Sec. 9.2.4 (p. 268)',
      },
      {
        id: 'step-wl-dual-pool-swap',
        title: 'Dual-Pool Wear Leveling (TH=16) Cold-Data Migration Across Endurance Group',
        explanation:
          'When erase-cycle gap (max_hot ec - min_cold ec) exceeds Dual-Pool threshold TH=16, the wear-leveling engine migrates static cold data onto the heavily worn hot-pool block and swaps pool memberships (protecting it until hot-pool adjustment at 2*TH=32). Per OCP WRL-1, wear leveling spans the full Endurance Group capacity and updates SMART-11 Min/Max Erase Counts.',
        focusEntityId: 'ssd-gc-wear-leveling',
        activeEntityIds: [
          'ocp-smart-extended-c0',
          'nvme-controller',
          'ssd-ftl-engine',
          'ssd-gc-wear-leveling',
          'ssd-nand-channel-ctrl',
          'nand-die',
          'nand-plane',
        ],
        activeLinkIds: [
          'bus-ctrl-to-smart-c0',
          'bus-ctrl-to-ftl',
          'bus-gc-to-ftl',
          'bus-ftl-to-nandctrl',
          'bus-nandctrl-to-die',
          'bus-die-to-plane',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-gc-wear-leveling',
            kind: 'BitfieldStrip',
            summary: 'Dual-Pool ec delta crossed TH=16 (0x12=18) -> cold data swapped onto worn block',
            bitfieldUpdates: [
              {
                fieldId: 'gc-wl-pool-delta',
                valueHex: '0x12',
              },
            ],
          },
          {
            targetEntityId: 'nand-plane',
            kind: 'CellMatrix',
            summary: 'Cold data from young Blk 08 swapped into worn Blk 05; Blk 08 joins Hot Pool',
            cellUpdates: [
              {
                cellId: 'pln-blk-1',
                label: 'Blk 05',
                hex: 'COLD*',
                state: 'active-blk',
                tooltip: 'Old hot-pool block now holding cold data (shielded from erases)',
              },
              {
                cellId: 'pln-blk-4',
                label: 'Blk 08',
                hex: 'HOT*',
                state: 'active-blk',
                tooltip: 'Young cold-pool block moved to Hot Pool for future allocations',
              },
            ],
          },
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'SMART-11 User Data Erase Min/Max & SMART-41 Avg Erase Count balanced',
            mappingUpdates: [
              {
                entryId: 'c0-nand-ecc',
                meta: 'SMART-11 Min/Max Gap <= TH',
                status: 'valid',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['dual-pool-wl', 'greedy-gc', 'retention-refresh'],
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Ch. 10 Sec. 10.3 (Dual-Pool Algorithm, Fig. 10.3)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Dual-Pool TH & 2*TH Rules',
                value: 'TH = 16 / 2*TH = 32',
                description:
                  'Tracks ec and rec across Hot/Cold pools; cold-data migration fires at >TH while hot-pool adjustment uses 2*TH to prevent ping-pong.',
              },
            ],
            notes: 'OCP DSSD v2.8 WRL-1 requires wear leveling across the entire Endurance Group capacity.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Ch. 10 Sec. 10.3 pp. 365-372; OCP DSSD v2.8 WRL-1 p. 225',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Ch. 10 Sec. 10.3 (pp. 365-372); OCP DSSD v2.8 WRL-1 (p. 225)',
      },
      {
        id: 'step-bkgnd-arrhenius-refresh-trigger',
        title: 'Arrhenius Retention & Read-Reclaim Continuous Background Scan',
        explanation:
          'Under OCP DSSD BKGND-1..3, the controller continuously refreshes valid blocks while powered on (not only at idle) and tracks read-disturb counters. Temperature sensors sampled every few milliseconds drive an Arrhenius acceleration model alongside block P/E age to shorten refresh deadlines when operating hot, logging non-GC/non-WL reallocations in SMART-10.',
        focusEntityId: 'ssd-gc-wear-leveling',
        activeEntityIds: [
          'ocp-smart-extended-c0',
          'nvme-controller',
          'ssd-ftl-engine',
          'ssd-gc-wear-leveling',
          'ssd-nand-channel-ctrl',
          'nand-die',
          'nand-plane',
          'nand-block',
        ],
        activeLinkIds: [
          'bus-ctrl-to-smart-c0',
          'bus-ctrl-to-ftl',
          'bus-gc-to-ftl',
          'bus-ftl-to-nandctrl',
          'bus-nandctrl-to-die',
          'bus-die-to-plane',
          'bus-plane-to-block',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-gc-wear-leveling',
            kind: 'BitfieldStrip',
            summary: 'BKGND continuous retention refresh and read-reclaim monitors active',
            bitfieldUpdates: [
              {
                fieldId: 'gc-bkgnd-refresh',
                valueHex: '0x1',
                valueBin: '1',
              },
              {
                fieldId: 'gc-read-reclaim',
                valueHex: '0x1',
                valueBin: '1',
              },
            ],
          },
          {
            targetEntityId: 'nand-block',
            kind: 'CellMatrix',
            summary: 'Read-disturb counter RD:8.2K evaluated against P/E-scaled read-reclaim limit',
            cellUpdates: [
              {
                cellId: 'blk-cell-14',
                label: 'RD:8.5K',
                hex: '0x2134',
                state: 'slc-mode',
                tooltip: 'High read count triggers read-reclaim check under Arrhenius/PE schedule',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Hybrid V-ISPP In-Place',
            condition: 'refreshStrategy == hybrid-vispp',
            targetStepId: 'step-refresh-hybrid-vispp',
          },
          {
            label: 'Remapping Refresh',
            condition: 'refreshStrategy == remapping',
            targetStepId: 'step-refresh-remapping',
          },
        ],
        whenTriggerPaths: ['retention-refresh', 'greedy-gc', 'dual-pool-wl'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD v2.8 & Inside SSDs 2e',
            sectionRef: 'OCP BKGND-1..3 (p. 225), SMART-10 (p. 33); Inside SSDs Sec. 9.4.3 (p. 291)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'BKGND-1..3 & SMART-10',
                offset: 'Log C0h Bytes 87:81',
                description:
                  'Continuous power-on data refresh; SMART-10 counts integrity reallocations excluding GC and WL.',
              },
            ],
            notes: 'High temperature accelerates SILC charge loss exponentially per Arrhenius law.',
            sourceCitation: 'OCP DSSD v2.8 Sec. 4.8.6 p. 33 & Sec. 7.6 p. 225; Inside SSDs 2e Sec. 9.4.3 p. 291',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.4.3 (p. 291); OCP DSSD v2.8 Sec. 7.6 (p. 225)',
      },
      {
        id: 'step-refresh-hybrid-vispp',
        title: 'Hybrid In-Place V-ISPP Charge Replenishment (Low Right-Shift Errors)',
        explanation:
          'To avoid remapping write amplification when retention SILC shifts cells left, the controller reads the wordline, ECC-corrects bit errors, checks that right-shift error count is below threshold, and applies Verify-ISPP (V-ISPP) pulses only to the <1% of cells whose Vth fell below target—restoring charge in place without erasing the block.',
        focusEntityId: 'nand-page',
        activeEntityIds: ['ssd-ecc-ldpc-engine', 'ssd-nand-channel-ctrl', 'nand-die', 'nand-plane', 'nand-block', 'nand-page'],
        activeLinkIds: ['bus-ldpc-to-nandctrl', 'bus-nandctrl-to-die', 'bus-die-to-plane', 'bus-plane-to-block', 'bus-block-to-page'],
        stateVisualPatches: [
          {
            targetEntityId: 'nand-page',
            kind: 'CellMatrix',
            summary: 'V-ISPP verifies current cell Vth and pulses <1% charge-depleted cells back to target',
            cellUpdates: [
              {
                cellId: 'page-cell-15',
                label: 'V-ISPP',
                hex: 'REPL',
                state: 'ispp-verify',
                tooltip: 'Verify-ISPP replenishes left-shifted cells in-place while inhibiting >= target cells',
              },
            ],
          },
        ],
        branches: [],
        whenParams: { refreshStrategy: 'hybrid-vispp' },
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.4.3 (In-Place Refresh & V-ISPP, Fig. 9.26)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Hybrid V-ISPP',
                description:
                  'Uses in-place V-ISPP when right-shift errors stay within ECC margin; falls back to remapping when exceeded.',
              },
            ],
            notes: 'Reported in literature to extend flash lifetime substantially by avoiding extra P/E erases.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.4.3 pp. 289-291 (book pp. 275-277)',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.4.3 (pp. 289-291)',
      },
      {
        id: 'step-refresh-remapping',
        title: 'Remapping-Based Refresh & Host I/O Preemption / GBB Retirement',
        explanation:
          'When right-shift/read-disturb errors exceed in-place tolerance (or in remapping-refresh mode), the controller reads and ECC-corrects the block, writes clean pages to a fresh block (incrementing SMART-10), retires any erase/program-failed Growth Bad Block (GBB) to a same-plane reserved block (updating SMART-3/4/52), and yields immediately to incoming host I/O.',
        focusEntityId: 'nand-plane',
        activeEntityIds: [
          'ocp-smart-extended-c0',
          'nvme-controller',
          'ssd-embedded-cores',
          'ssd-ftl-engine',
          'ssd-l2p-mapping-table',
          'ssd-nand-channel-ctrl',
          'nand-die',
          'nand-plane',
        ],
        activeLinkIds: [
          'bus-ctrl-to-smart-c0',
          'bus-ctrl-to-ftl',
          'bus-cores-to-ftl',
          'bus-ftl-to-l2p',
          'bus-ftl-to-nandctrl',
          'bus-nandctrl-to-die',
          'bus-die-to-plane',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nand-plane',
            kind: 'CellMatrix',
            summary: 'Same-plane reserved spare Rsv 7E absorbs GBB retirement without losing superpage parallelism',
            cellUpdates: [
              {
                cellId: 'pln-blk-5',
                state: 'gbb',
                hex: 'GBB',
              },
              {
                cellId: 'pln-blk-6',
                label: 'Rsv 7E',
                hex: 'REMAP',
                state: 'reserved',
                tooltip: 'Same-plane spare block mapped for retired Growth Bad Block',
              },
            ],
          },
          {
            targetEntityId: 'ssd-gc-wear-leveling',
            kind: 'BitfieldStrip',
            summary: 'GC/Refresh pauses for incoming host I/O to preserve tail latency',
            bitfieldUpdates: [
              {
                fieldId: 'gc-state-mode',
                valueHex: '0x3',
                valueBin: '0011',
              },
            ],
          },
        ],
        branches: [],
        whenParams: { refreshStrategy: 'remapping' },
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.) & OCP DSSD v2.8',
            sectionRef: 'Inside SSDs Sec. 9.1.3.9 & 9.4.3; OCP DSSD SMART-3, SMART-4, SMART-10, EOL-5',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Same-Plane GBB Remap & EOL-5',
                description:
                  'Retires bad blocks to same-plane spares; switches drive to Read Only Mode (ROM) if Available Spare hits 0%.',
              },
            ],
            notes: 'Pausing GC copy/erase between pages minimizes host read/write tail latency.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.9 p. 260 & Sec. 9.4.3 p. 289; OCP DSSD v2.8 p. 228',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.9 & 9.4.3 (pp. 260, 289); OCP DSSD v2.8 EOL-5 (p. 228)',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.3, 9.4.3 & Ch. 10 Sec. 10.3 (pp. 255-256, 289-291, 365-372); OCP DSSD v2.8 Sec. 4.8.6, 7.6-7.7 & 8.4',
  },
  {
    id: 'flow-nand-read-ldpc-recovery',
    title: '3D NAND Sense-Amp Read, LDPC Belief Propagation & Read-Retry',
    domain: 'ssd-soc-ftl-nand',
    summary:
      'Wordline Vt sensing, hard-decision BCH/LDPC decode failure escalation to soft-decision LLR retry and XOR RAID recovery.',
    triggerPaths: ['hard-ldpc-hit', 'soft-llr-retry', 'xor-raid-recovery'],
    parameters: [
      {
        id: 'rrlPolicy',
        label: 'NVMe RRL Policy',
        type: 'enum',
        defaultValue: 'rrl-4',
        options: [
          {
            value: 'rrl-4',
            label: 'RRL 4 (Default)',
            description: 'Mandatory nominal recovery balancing latency and retries',
          },
          {
            value: 'rrl-0',
            label: 'RRL 0 (Max)',
            description: 'Full Read-Retry, multi-level Soft LDPC, and Superpage XOR recovery',
          },
          {
            value: 'rrl-15',
            label: 'RRL 15 (Fast Fail)',
            description: 'Mandatory Fast Fail limiting recovery depth for strict tail-latency SLA',
          },
        ],
      },
      {
        id: 'shiftCause',
        label: 'Vth Shift Cause',
        type: 'enum',
        defaultValue: 'retention',
        options: [
          {
            value: 'retention',
            label: 'Retention (-dV)',
            description: 'SILC charge loss shifts Vth distributions left to lower voltages',
          },
          {
            value: 'read-disturb',
            label: 'Read Disturb (+dV)',
            description: 'Vpass stress shifts lower states (ER/P1) right to higher voltages',
          },
        ],
      },
      {
        id: 'allowXor',
        label: 'XOR Parity Recovery',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    steps: [
      {
        id: 'step-read-l2p-rrl-vopt',
        title: 'Read SQE, L2P Indirection Lookup & Vinitial / RRL Policy Fetch',
        explanation:
          'Upon fetching an NVMe Read SQE from SQ1, the FTL resolves NSID+LBA via the DRAM-cached L2P table (or falls back to NAND L2P load on miss), retrieves the block per-block adaptive Vinitial voltage table (VTH0) and NVM Set Read Recovery Level (Feature 12h: RRL 0..15 / Limited Retry LR bit), and dispatches a per-die TCQ read request.',
        focusEntityId: 'ssd-l2p-mapping-table',
        activeEntityIds: [
          'nvme-io-sq',
          'nvme-controller',
          'nvme-namespace',
          'nvme-pi-engine',
          'ssd-embedded-cores',
          'ssd-ftl-engine',
          'ssd-l2p-mapping-table',
          'ssd-dram-write-buffer',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-ns',
          'bus-ns-to-pi',
          'bus-pi-to-ftl',
          'bus-cores-to-ftl',
          'bus-ftl-to-l2p',
          'bus-ftl-to-dram',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-l2p-mapping-table',
            kind: 'MappingTable',
            summary: 'DRAM L2P cache hits NS1:LBA 0x0003 -> Ch3/Die0/Pln0/Blk4/Pg0',
            mappingUpdates: [
              {
                entryId: 'l2p-entry-3',
                meta: 'DRAM L2P Cache Hit -> TCQ Dispatch',
                status: 'hit',
              },
            ],
          },
          {
            targetEntityId: 'ssd-dram-write-buffer',
            kind: 'CellMatrix',
            summary: 'Cached per-block VTH0 Vinitial/Vopt table loaded for target block',
            cellUpdates: [
              {
                cellId: 'dram-slot-13',
                state: 'l2p-cache',
                hex: 'VOPT',
                tooltip: 'Per-block adaptive Vinitial/Vopt entry read from MPECC DRAM',
              },
            ],
          },
          {
            targetEntityId: 'ssd-embedded-cores',
            kind: 'BitfieldStrip',
            summary: 'BE TCQ depth incremented and Feature 12h Read Recovery Level applied',
            bitfieldUpdates: [
              {
                fieldId: 'core-be-tcq-depth',
                valueHex: '0x21',
              },
              {
                fieldId: 'core-rrl-policy',
                valueHex: '0x4',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['hard-ldpc-hit', 'soft-llr-retry', 'xor-raid-recovery'],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Rev 2.4',
            sectionRef: 'Section 5.2.30.1.12 (Feature 12h) & Section 8.1.23 (Read Recovery Level)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Feature 12h RRL (CDW12[3:0])',
                value: '0h Max / 4h Default / Fh Fast Fail',
                description:
                  'Balances read completion latency vs error recovery depth across an NVM Set.',
              },
            ],
            notes: 'Level 4 (default) and Level 15 (Fast Fail) are mandatory whenever Read Recovery Levels are supported.',
            sourceCitation: 'NVMe Base 2.4, Sec. 5.2.30.1.12 pp. 499 & Sec. 8.1.23 pp. 715-716',
          },
        ],
        sourceCitation: 'NVMe Base 2.4 Sec. 8.1.23 (pp. 715-716); Inside SSDs 2e Sec. 7.3.1 & 9.4.5 (pp. 205, 293-295)',
      },
      {
        id: 'step-read-wl-sense-amp',
        title: 'Wordline HV Pass-Gate Bias (VREAD / Dynamic Vpass) & ABL Sense Amp',
        explanation:
          'The NAND channel controller issues the page read command over CLE/ALE/DQ. On the selected die, the Wordline Row Decoder precharges HV NMOS pass gates (VPRECH -> VBLC), drives VREAD (1 Vref for TLC LSB, 2 for CSB, 4 for MSB across 8 Gray-coded states) onto the target WL and dynamic age-tuned Vpass onto unselected WLs while the All-BitLine Sense Amplifier integrates string current on CSO against VTHSA.',
        focusEntityId: 'nand-page',
        activeEntityIds: ['ssd-nand-channel-ctrl', 'nand-die', 'nand-plane', 'nand-block', 'nand-page'],
        activeLinkIds: ['bus-nandctrl-to-die', 'bus-die-to-plane', 'bus-plane-to-block', 'bus-block-to-page'],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-nand-channel-ctrl',
            kind: 'MappingTable',
            summary: '1st read issued at adaptive Vopt/Vinitial with age-tuned dynamic Vpass',
            mappingUpdates: [
              {
                entryId: 'vth-retry-0',
                meta: 'Active 1st Read (Hard Vinitial)',
                status: 'hit',
              },
              {
                entryId: 'vth-retry-7',
                meta: 'Dynamic Vpass_min lowers disturb',
                status: 'valid',
              },
            ],
          },
          {
            targetEntityId: 'nand-die',
            kind: 'CellMatrix',
            summary: 'Plane 0 & Plane 1 executing pipelined multi-plane sense-amp read',
            cellUpdates: [
              { cellId: 'die-pln-0', state: 'plane-read' },
              { cellId: 'die-pln-1', state: 'plane-read' },
            ],
          },
          {
            targetEntityId: 'nand-page',
            kind: 'CellMatrix',
            summary: 'ABL Sense Amplifiers discriminate TLC ER..P7 states and latch codeword into Page Buffer',
            cellUpdates: [
              { cellId: 'page-cell-8', state: 'vth-er-p3' },
              { cellId: 'page-cell-11', state: 'vth-er-p3', hex: 'Vd:LSB' },
              { cellId: 'page-cell-12', state: 'vth-p4-p7' },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 6.5 (ABL Sense Amp), Sec. 6.10 (WL Decoder), Sec. 9.2.3 & 9.4.5 (Dynamic Vpass)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Dynamic Vpass & -1.5 mV/degC Tracking',
                description:
                  'Lowering Vpass on young blocks uses spare ECC margin to curb (Vpass - Vth) read-disturb stress.',
              },
            ],
            notes: 'Reading TLC MSB requires sensing 4 threshold boundaries across the 8 Vth distributions.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.5 pp. 167-178, Sec. 6.10 pp. 190-192, Sec. 9.2.3 p. 267, Sec. 9.4.5 p. 296',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 6.5, 6.10, 9.2.3 & 9.4.5 (pp. 167-192, 267, 296)',
      },
      {
        id: 'step-read-ldpc-hard-decode',
        title: 'Stage 1: Hard-Decision QC-LDPC Min-Sum Belief Propagation (~80 us)',
        explanation:
          'The raw codeword passes NAND FIFO CRC check and enters Stage 1 Hard-Decision QC-LDPC decoding (~80 us): bit nodes initialize 2-level hard LLRs from the single Vinitial read and exchange R_ij / Q_ji messages with check nodes over the Tanner graph via Min-Sum Belief Propagation. If syndrome S = H * c^T = 0x00 and CRC passes, the k-bit message is extracted verbatim; otherwise decoding escalates.',
        focusEntityId: 'ssd-ecc-ldpc-engine',
        activeEntityIds: ['ssd-nand-channel-ctrl', 'ssd-ecc-ldpc-engine'],
        activeLinkIds: ['bus-ldpc-to-nandctrl'],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-ecc-ldpc-engine',
            kind: 'BitfieldStrip',
            summary: 'Stage 1 Hard LDPC Min-Sum BP runs (2-bin hard LLR); non-zero syndrome escalates',
            bitfieldUpdates: [
              {
                fieldId: 'ldpc-stage',
                valueHex: '0x0',
                valueBin: '000',
              },
              {
                fieldId: 'ldpc-llr-bins',
                valueHex: '0x1',
                valueBin: '001',
              },
              {
                fieldId: 'ldpc-syndrome',
                valueHex: '0x00',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Hard LDPC Passed',
            condition: 'triggerPath == hard-ldpc-hit',
            targetStepId: 'step-read-decrypt-complete',
          },
          {
            label: 'RRL 15 Fast Fail',
            condition: 'rrlPolicy == rrl-15',
            targetStepId: 'step-read-uecc-abort',
          },
          {
            label: 'Retention Shift Retry',
            condition: 'shiftCause == retention',
            targetStepId: 'step-read-retry-retention-shift',
          },
          {
            label: 'Read-Disturb Shift Retry',
            condition: 'shiftCause == read-disturb',
            targetStepId: 'step-read-retry-disturb-shift',
          },
        ],
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.5.1.2 (Fig. 9.36-9.37), Sec. 9.5.2 (Alg. 1, Fig. 9.38)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Hard-Decision LDPC (~80 us)',
                value: 'H * c^T = 0 check',
                description:
                  'Min-Sum Belief Propagation iterates check/bit nodes on Tanner graph; systematic G=[Ik, A^T] preserves k data bits verbatim.',
              },
            ],
            notes: 'When Hard LDPC fails, OCP DSSD SMART-7 (Soft ECC Error Count) increments once per recovery action.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.5.1.2-9.5.2 pp. 308-318 (book pp. 294-304)',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.5.1.2-9.5.2 (pp. 308-318)',
      },
      {
        id: 'step-read-retry-retention-shift',
        title: 'Read-Retry Left-Shift (-dV) & Disparity Binary Search Vinitial Calibration',
        explanation:
          'When hard decoding fails due to retention SILC charge loss, Vth distributions have shifted left to lower voltages. The channel controller steps Vref downward (-1*dV, -2*dV) from the block Vinitial upper bound—or invokes Disparity-Based Binary Search (locating 50% LSB=0 at Vb then 25% ER/P3 at Va/Vc) to bring raw BER back inside ECC range—and updates the block Vopt cache.',
        focusEntityId: 'ssd-nand-channel-ctrl',
        activeEntityIds: [
          'nand-page',
          'nand-block',
          'nand-plane',
          'nand-die',
          'ssd-nand-channel-ctrl',
          'ssd-ecc-ldpc-engine',
          'ssd-ftl-engine',
          'nvme-controller',
          'ocp-smart-extended-c0',
        ],
        activeLinkIds: [
          'bus-block-to-page',
          'bus-plane-to-block',
          'bus-die-to-plane',
          'bus-nandctrl-to-die',
          'bus-ldpc-to-nandctrl',
          'bus-ftl-to-nandctrl',
          'bus-ctrl-to-ftl',
          'bus-ctrl-to-smart-c0',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-nand-channel-ctrl',
            kind: 'MappingTable',
            summary: 'Read-Retry steps Vref left (-1dV / -2dV) and runs Disparity Vb/Va/Vc calibration',
            mappingUpdates: [
              {
                entryId: 'vth-retry-1',
                meta: 'Active Retention Shift (-1dV)',
                status: 'remapped',
              },
              {
                entryId: 'vth-retry-2',
                meta: 'Deep Retention Shift (-2dV)',
                status: 'remapped',
              },
              {
                entryId: 'vth-retry-6',
                meta: 'Disparity Vb/Va/Vc Calibrated',
                status: 'hit',
              },
            ],
          },
          {
            targetEntityId: 'ssd-ecc-ldpc-engine',
            kind: 'BitfieldStrip',
            summary: 'Syndrome non-zero (0x5A) triggers Stage 2 Soft-Read escalation & SMART-7++',
            bitfieldUpdates: [
              {
                fieldId: 'ldpc-syndrome',
                valueHex: '0x5A',
              },
            ],
          },
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'SMART-7 Soft ECC Error Count (Log C0h Bytes 71:64) incremented once for recovery',
            mappingUpdates: [
              {
                entryId: 'c0-nand-ecc',
                meta: 'SMART-7 Soft ECC++ (Log C0h)',
                status: 'remapped',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['soft-llr-retry', 'xor-raid-recovery'],
        whenParams: { shiftCause: 'retention' },
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.4.4 (Read-Retry) & Sec. 9.4.5 (Adaptive Vopt & Disparity Search, Fig. 9.27-9.28)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Sampling Vopt & Disparity Binary Search',
                value: '+64% endurance / -10% retry latency',
                description:
                  'Uses scrambled 50/50 bit balance to locate Vb/Va/Vc and tracks last-programmed page Vopt as upper bound.',
              },
            ],
            notes: 'Because retention shifts Vth downward, adaptive Vinitial eliminates wasted positive-voltage retries.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.4.4-9.4.5 pp. 292-296 (book pp. 278-282)',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.4.4-9.4.5 (pp. 292-296); OCP DSSD v2.8 SMART-7 (p. 32)',
      },
      {
        id: 'step-read-retry-disturb-shift',
        title: 'Read-Retry Right-Shift (+dV) for Read-Disturb ER/P1 Widening',
        explanation:
          'When intense read traffic causes Vpass read-disturb errors (shifting low-voltage ER and P1 cells upward to higher Vth), the channel controller applies a positive Read-Retry offset (+1*dV) to re-center the lower state intersection and flags the block for read-reclaim mitigation.',
        focusEntityId: 'ssd-nand-channel-ctrl',
        activeEntityIds: [
          'ssd-ecc-ldpc-engine',
          'ssd-nand-channel-ctrl',
          'ssd-ftl-engine',
          'ssd-gc-wear-leveling',
          'nvme-controller',
          'ocp-smart-extended-c0',
        ],
        activeLinkIds: [
          'bus-ldpc-to-nandctrl',
          'bus-ftl-to-nandctrl',
          'bus-gc-to-ftl',
          'bus-ctrl-to-ftl',
          'bus-ctrl-to-smart-c0',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-nand-channel-ctrl',
            kind: 'MappingTable',
            summary: 'Read-Retry steps Vref right (+1dV) to counter ER/P1 read-disturb shift',
            mappingUpdates: [
              {
                entryId: 'vth-retry-3',
                meta: 'Active Read-Disturb (+1dV)',
                status: 'remapped',
              },
            ],
          },
          {
            targetEntityId: 'ssd-ecc-ldpc-engine',
            kind: 'BitfieldStrip',
            summary: 'Syndrome non-zero (0x3C) escalates to Soft LLR & arms read reclaim',
            bitfieldUpdates: [
              {
                fieldId: 'ldpc-syndrome',
                valueHex: '0x3C',
              },
            ],
          },
          {
            targetEntityId: 'ssd-gc-wear-leveling',
            kind: 'BitfieldStrip',
            summary: 'Read-reclaim flag armed to relocate disturb-heavy block',
            bitfieldUpdates: [
              {
                fieldId: 'gc-read-reclaim',
                valueHex: '0x1',
                valueBin: '1',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['soft-llr-retry', 'xor-raid-recovery'],
        whenParams: { shiftCause: 'read-disturb' },
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.3.5 (Read Disturb) & Sec. 9.4.3-9.4.4 (Read Reclaim & Read-Retry)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'ER/P1 Right-Shift Recovery',
                description:
                  'Unselected cells under (Vpass - Vth) bias trap electrons, requiring +dV Vref shift and eventual block read-reclaim.',
              },
            ],
            notes: 'High P/E cycle wear reduces the tolerable read count before read reclaim triggers.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.4.3-9.4.4 pp. 291-292 (book pp. 277-278)',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.4.3-9.4.4 (pp. 291-292)',
      },
      {
        id: 'step-read-ldpc-soft-llr',
        title: 'Stage 2: Multi-Level Soft-Decision LDPC (Vref1..Vref2 -> R0..R3 LLR Bins)',
        explanation:
          'Unlike BCH (which jumps to NAC or XOR after hard retries), LDPC degrades gracefully via Soft-Decision Levels 1..N (~80 us/level). Reading the page at mutual-information-optimized Vref offsets divides the Vth region into finer bins (R0..R2 at Level 1, R0..R3 at Level 2), assigning manufacturer-calibrated Log-Likelihood Ratios (LLR) so Belief Propagation converges below 10^-9 CWER.',
        focusEntityId: 'ssd-ecc-ldpc-engine',
        activeEntityIds: ['nand-page', 'nand-block', 'nand-plane', 'nand-die', 'ssd-nand-channel-ctrl', 'ssd-ecc-ldpc-engine'],
        activeLinkIds: ['bus-block-to-page', 'bus-plane-to-block', 'bus-die-to-plane', 'bus-nandctrl-to-die', 'bus-ldpc-to-nandctrl'],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-nand-channel-ctrl',
            kind: 'MappingTable',
            summary: 'Soft Level 1 & Level 2 Vref reads quantize cells into R0..R3 Vth bins',
            mappingUpdates: [
              {
                entryId: 'vth-retry-4',
                meta: 'Soft L1: 3 Vth Bins (R0..R2)',
                status: 'hit',
              },
              {
                entryId: 'vth-retry-5',
                meta: 'Soft L2: 4 Vth Bins (R0..R3)',
                status: 'hit',
              },
            ],
          },
          {
            targetEntityId: 'ssd-ecc-ldpc-engine',
            kind: 'BitfieldStrip',
            summary: 'Stage 2 Soft LLR L2 (+160 us) feeds 4-bin R0-R3 LLRs into Min-Sum BP',
            bitfieldUpdates: [
              {
                fieldId: 'ldpc-stage',
                valueHex: '0x2',
                valueBin: '010',
              },
              {
                fieldId: 'ldpc-llr-bins',
                valueHex: '0x3',
                valueBin: '011',
              },
              {
                fieldId: 'ldpc-syndrome',
                valueHex: '0x00',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Soft LDPC Converged',
            condition: 'triggerPath == soft-llr-retry',
            targetStepId: 'step-read-decrypt-complete',
          },
          {
            label: 'Escalate to Superpage XOR',
            condition: 'allowXor == true',
            targetStepId: 'step-read-superpage-xor-raid',
          },
          {
            label: 'XOR Disabled -> UECC',
            condition: 'allowXor == false',
            targetStepId: 'step-read-uecc-abort',
          },
        ],
        whenTriggerPaths: ['soft-llr-retry', 'xor-raid-recovery'],
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.5.2.2 (Soft Decoding Levels 1..N, Fig. 9.38-9.39)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Soft-Decision LLR Quantization',
                value: '~80 us/level, R0..R3 bins',
                description:
                  'Each soft read level bisects an ambiguity window to supply multi-bit confidence LLRs, reducing superpage XOR frequency.',
              },
            ],
            notes: 'Trapping sets dominate the LDPC error floor (~10^-9 at Level N before XOR drops to 10^-15).',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.5.2.2 pp. 317-318 (book pp. 303-304)',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.5.2.2 (pp. 317-318)',
      },
      {
        id: 'step-read-superpage-xor-raid',
        title: 'Stage 3: Superpage-Level XOR RAID Parity Reconstruction (~10 ms)',
        explanation:
          'When all soft LDPC levels fail (CWER trapping-set or severe GBB failure), Stage 3 invokes Superpage-Level Parity Recovery (~10 ms): the controller reads the sibling pages in plane p across all (c * d) - 1 dies of the superpage including the parity die (LUN7), XOR-reconstructs the failed codeword, increments OCP SMART-5 (XOR Recovery Count), and schedules block relocation.',
        focusEntityId: 'nand-package',
        activeEntityIds: [
          'nand-die',
          'nand-package',
          'ssd-nand-channel-ctrl',
          'ssd-ecc-ldpc-engine',
          'ssd-ftl-engine',
          'nvme-controller',
          'ocp-smart-extended-c0',
        ],
        activeLinkIds: [
          'bus-pkg-to-die',
          'bus-nandctrl-to-pkg',
          'bus-ldpc-to-nandctrl',
          'bus-ftl-to-nandctrl',
          'bus-ctrl-to-ftl',
          'bus-ctrl-to-smart-c0',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nand-package',
            kind: 'CellMatrix',
            summary: 'LUN0..LUN6 + Parity Die LUN7 read concurrently across superpage plane p for XOR',
            cellUpdates: [
              { cellId: 'pkg-die-0', state: 'active-die' },
              { cellId: 'pkg-die-1', state: 'active-die' },
              { cellId: 'pkg-die-7', state: 'active-die', tooltip: 'Superpage XOR RAID parity die read for reconstruction' },
            ],
          },
          {
            targetEntityId: 'ssd-ecc-ldpc-engine',
            kind: 'BitfieldStrip',
            summary: 'Stage 3 Superpage XOR (10 ms) reconstructs failed die codeword',
            bitfieldUpdates: [
              {
                fieldId: 'ldpc-stage',
                valueHex: '0x4',
                valueBin: '100',
              },
              {
                fieldId: 'ldpc-xor-invoked',
                valueHex: '0x1',
                valueBin: '01',
              },
              {
                fieldId: 'ldpc-syndrome',
                valueHex: '0x00',
              },
            ],
          },
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'SMART-5 XOR Recovery Count (Log C0h Bytes 55:48) incremented',
            mappingUpdates: [
              {
                entryId: 'c0-nand-ecc',
                meta: 'SMART-5 XOR++ & SMART-7 Soft++',
                status: 'remapped',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['xor-raid-recovery', 'soft-llr-retry'],
        whenParams: { allowXor: true },
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.) & OCP DSSD v2.8',
            sectionRef: 'Inside SSDs Sec. 9.1.3.10 (Eq. 9.3, p. 262) & Alg. 1 (p. 315); OCP DSSD SMART-5 (p. 32)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Superpage XOR & SMART-5',
                offset: 'Log C0h Bytes 55:48',
                description:
                  'Reads (c*d)-1 sibling pages + parity die (~10 ms) to tolerate single-die failure; logs every invocation in SMART-5.',
              },
            ],
            notes: 'Recovered data is reprogrammed into a healthy physical page and bad block retired if needed.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.10 p. 262 & Sec. 9.5.2 p. 315; OCP DSSD v2.8 SMART-5 p. 32',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.10 & 9.5.2 (pp. 262, 315); OCP DSSD v2.8 SMART-5 (p. 32)',
      },
      {
        id: 'step-read-uecc-abort',
        title: 'Uncorrectable Read Error (UECC) & SMART-6 / Unrecovered Read CQE',
        explanation:
          'If RRL=15 Fast Fail aborts retries early, or if XOR parity is disabled / multiple dies in the same superpage fail simultaneously, the controller increments OCP SMART-6 (Uncorrectable Read Error Count, Log C0h Bytes 63:56), logs Error Information (Log 01h), and completes the NVMe Read CQE with Media Error: Unrecovered Read Error (SCT=02h, SC=81h).',
        focusEntityId: 'ssd-ecc-ldpc-engine',
        activeEntityIds: [
          'ssd-ecc-ldpc-engine',
          'ssd-nand-channel-ctrl',
          'ssd-ftl-engine',
          'nvme-controller',
          'ocp-smart-extended-c0',
          'nvme-io-cq',
        ],
        activeLinkIds: [
          'bus-ldpc-to-nandctrl',
          'bus-ftl-to-nandctrl',
          'bus-ctrl-to-ftl',
          'bus-ctrl-to-smart-c0',
          'bus-ctrl-to-iocq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ssd-ecc-ldpc-engine',
            kind: 'BitfieldStrip',
            summary: 'DECODE_STAGE = 0x7 (UECC) — uncorrectable after retry/ECC limits',
            bitfieldUpdates: [
              {
                fieldId: 'ldpc-stage',
                valueHex: '0x7',
                valueBin: '111',
              },
              {
                fieldId: 'ldpc-syndrome',
                valueHex: '0xFF',
              },
            ],
          },
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'SMART-6 Uncorrectable Read Error Count (Bytes 63:56) incremented toward UBER-1',
            mappingUpdates: [
              {
                entryId: 'c0-nand-ecc',
                meta: 'SMART-6 UECC++ (UBER < 10^-18)',
                status: 'invalidated',
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'CQ1 posts Media Error CQE (SCT=02h, SC=81h Unrecovered Read Error)',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'Read UECC (81h)',
                hex: '0x8102',
                state: 'error',
                meta: 'P=1 SCT=02h SC=81h',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { allowXor: false },
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD v2.8',
            sectionRef: 'Sec. 4.8.6 (SMART-6, Bytes 63:56) & Sec. 7.1 (UBER-1 < 1 sector / 10^18 bits)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SMART-6 & UBER-1',
                offset: 'Log C0h Bytes 63:56',
                description:
                  'Counts NAND reads uncorrectable by read-retries, all ECC tiers, and XOR; returns Media Error 81h to host.',
              },
            ],
            notes: 'When RRL=15 (Fast Fail) aborts recovery early, host sees fast failure without 10 ms XOR stall.',
            sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.8.6 p. 32 & Sec. 7.1 p. 219',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8 Sec. 4.8.6 SMART-6 & Sec. 7.1 UBER-1 (pp. 32, 219); NVMe Base 2.4 Sec. 8.1.23 (p. 715)',
      },
      {
        id: 'step-read-decrypt-complete',
        title: 'AES-XTS-256 Decrypt, LFSR Descramble, Re-Program Refresh & Host CQE',
        explanation:
          'Once Hard LDPC, Soft LLR, or Superpage XOR recovers the clean codeword, hardware checks codeword CRC, decrypts ciphertext via inline AES-XTS-256, reverses the LBA-seeded LFSR scrambler, validates MPECC/PI/HFIFO parity back to host DMA, schedules degraded pages for background relocation, and posts a successful 16B CQE to CQ1.',
        focusEntityId: 'nvme-io-cq',
        activeEntityIds: [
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
            targetEntityId: 'crypto-xts-aes-engine',
            kind: 'CellMatrix',
            summary: 'Inline AES-XTS-256 decrypts ECC-corrected ciphertext using Range 1 keyslot KS01',
            cellUpdates: [
              {
                cellId: 'mek-slot-01',
                state: 'active-xts256',
                hex: 'DEC',
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'Host DMA payload visible; CQ1 posts CQE (Status=00h, Phase=1) before MSI-X',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQ1 Read OK',
                hex: '0x0000',
                state: 'completed',
                meta: 'P=1 SCT=00h SC=00h',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['hard-ldpc-hit', 'soft-llr-retry', 'xor-raid-recovery'],
        specOverlays: [
          {
            specName: 'Inside Solid State Drives (2nd Ed.)',
            sectionRef: 'Sec. 9.1.3.8 (Reverse Read Path, Fig. 9.3) & Sec. 9.5.2 (Reprogram Recovered Page)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Reverse Data-Path Protection & Reprogram',
                description:
                  'CRC -> LDPC -> AES-XTS -> LFSR -> MPECC -> HFIFO -> PI -> PCIe DMA; pages recovered via Soft/XOR are reprogrammed to a fresh block.',
              },
            ],
            notes: 'OCP PCI-15 clears Relaxed Ordering on the CQE MWr so host sees Read DMA payload prior to Phase Tag flip.',
            sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.8 p. 259 & Sec. 9.5.2 p. 316; OCP DSSD v2.8 p. 212',
          },
        ],
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.8 & 9.5.2 (pp. 259, 316); OCP DSSD v2.8 PCI-15 (p. 212)',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 6.5, 9.4.4-9.4.5 & 9.5 (pp. 167-178, 292-297, 308-318); NVMe Base 2.4 Sec. 8.1.23; OCP DSSD v2.8 Sec. 4.8.6 & 7.1',
  },
];
