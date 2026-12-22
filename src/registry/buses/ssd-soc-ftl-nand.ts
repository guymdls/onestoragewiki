import type { BusLink } from '../../schema/atlas';

export const buses: BusLink[] = [
  {
    id: 'bus-pi-to-ftl',
    fromEntityId: 'nvme-pi-engine',
    toEntityId: 'ssd-ftl-engine',
    plane: 'in-band-data',
    label: 'Validated 4K+Meta I/O -> FTL Write/Read Path',
    protocolLayers: ['NVMe NVM Command Set', 'T10 DIF/DIX PI', 'FTL I/O Request'],
    interconnectType: 'AXI4-Stream T10 PI Datapath',
    bandwidth: '32 GB/s',
    lanesOrWidth: '512b + 64b Metadata',
    medium: 'on-die-crossbar',
    summary:
      'Delivers logical block payloads and verified 8B/16B/64B Protection Information metadata (Guard CRC, App Tag, Ref/Storage Tag) to the FTL.',
    specOverlays: [
      {
        specName: 'NVMe NVM Command Set 1.3',
        sectionRef: 'Sec. 5.3.1',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: '16b / 32b / 64b Guard PI',
            value: 'Guard + App Tag + Ref/Storage Tag',
            description:
              'Contiguous (DIF) or separate-buffer (DIX) protection metadata verified/inserted before FTL placement.',
          },
        ],
        notes:
          'Invalid Protection Information returns status code 81h.',
        sourceCitation:
          'NVMe NVM Command Set Specification 1.3, Sec. 5.3.1 pp. 130-132',
      },
    ],
    sourceCitation:
      'NVMe NVM Command Set Specification 1.3, Sec. 5.3.1 (pp. 130-132); Inside Solid State Drives (2nd Ed.) Sec. 9.1.3.1 (p. 253)',
  },
  {
    id: 'bus-fdp-to-ftl',
    fromEntityId: 'nvme-fdp-reclaim-unit',
    toEntityId: 'ssd-ftl-engine',
    plane: 'control-admin',
    label: 'FDP Reclaim Unit -> Physical Block Allocation Constraint',
    protocolLayers: ['NVMe Base 2.4 FDP', 'RUH / Placement Handle', 'FTL Allocator'],
    interconnectType: 'FTL Placement Control Bus',
    bandwidth: '10M Cmds/s',
    lanesOrWidth: '64-bit RUH Descriptor',
    medium: 'on-die-crossbar',
    summary:
      'Constrains FTL physical block allocation so writes targeting a Placement Handle (DSPEC PID) land inside the assigned Reclaim Unit.',
    specOverlays: [
      {
        specName: 'NVMe Base Specification 2.4',
        sectionRef: 'Sec. 3.2.4',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'RUH -> RU Binding',
            description:
              'A Reclaim Unit may be referenced by at most one Reclaim Unit Handle; on RU exhaustion, the controller rotates to an empty erased RU.',
          },
        ],
        notes:
          'Isolates host write streams physically by erase unit to minimize cross-stream garbage collection write amplification.',
        sourceCitation:
          'NVMe Base Specification 2.4, Sec. 3.2.4 pp. 84-85',
      },
    ],
    sourceCitation:
      'NVMe Base Specification 2.4, Sec. 3.2.4 (pp. 84-85)',
  },
  {
    id: 'bus-ftl-to-l2p',
    fromEntityId: 'ssd-ftl-engine',
    toEntityId: 'ssd-l2p-mapping-table',
    plane: 'in-band-data',
    label: 'LBA -> Physical Block/Page Lookup & Update',
    protocolLayers: ['FTL Firmware', 'L2P Indirection Table', 'Bad Block Table'],
    interconnectType: 'TCM / MPECC L2P Lookup Bus',
    bandwidth: '51.2 GB/s',
    lanesOrWidth: '64-bit Dual-Ch Lookup',
    medium: 'memory-bus',
    summary:
      'Resolves host NSID+LBA to physical Channel/Die/Plane/Block/Page on reads and atomically updates L2P + invalidates old pages on out-of-place writes.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 9.1.3.2, Sec. 9.1.3.9',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'LBA -> PBA Indirection Lookup',
            description:
              'Translates LBA to physical page address; remaps OBB/GBB addresses to same-plane reserved blocks.',
          },
        ],
        notes:
          'OCP DSSD NVMe-IO-11 requires Write Uncorrectable to mark single-LBA granularity even when FTL IU > 4 KiB.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.2 p. 254 & Sec. 9.1.3.9 p. 260',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.2 (p. 254) & Sec. 9.1.3.9 (p. 260)',
  },
  {
    id: 'bus-ftl-to-dram',
    fromEntityId: 'ssd-ftl-engine',
    toEntityId: 'ssd-dram-write-buffer',
    plane: 'in-band-data',
    label: 'Write Coalescing & L2P Indirection Cache Access',
    protocolLayers: ['FTL Firmware', 'DRAM Manager', 'MPECC Protected DRAM'],
    interconnectType: 'LPDDR5-6400 Controller Bus',
    bandwidth: '51.2 GB/s',
    lanesOrWidth: '64-bit Dual-Ch ECC',
    medium: 'memory-bus',
    summary:
      'Stages coalesced host write buffers, hot L2P table entries, and FTL journal deltas in PLP-backed, MPECC-protected controller DRAM.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 7.3, Sec. 9.1.3.8 (Fig. 9.3)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'MPECC Data & Metadata Path',
            description:
              'Protects both buffered user payload and FTL L2P metadata residing in DRAM against soft/hard bit errors.',
          },
        ],
        notes:
          'Coalescing writes in DRAM allows full superpage stripes and preserves FUA latency under OCP PLP-1.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 7.3 pp. 208-209 & Sec. 9.1.3.8 pp. 258-259',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 7.3 (pp. 208-209) & Sec. 9.1.3.8 (pp. 258-259)',
  },
  {
    id: 'bus-gc-to-ftl',
    fromEntityId: 'ssd-gc-wear-leveling',
    toEntityId: 'ssd-ftl-engine',
    plane: 'mutation-fault',
    label: 'Victim Block Relocation, Wear Leveling & Refresh',
    protocolLayers: ['GC Compaction', 'Dual-Pool WL', 'Background Refresh'],
    interconnectType: 'FTL Background Relocation IPC',
    bandwidth: '8 GB/s Internal',
    lanesOrWidth: 'Superblock Descriptor Q',
    medium: 'on-die-crossbar',
    summary:
      'Issues valid-page migration, block erase reclamation, cold-data wear-leveling swaps, and temperature-adaptive retention/read-disturb refresh to the FTL.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 9.1.3.3, Sec. 9.4.3, Ch. 10 Sec. 10.3',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'GC & Dual-Pool Migration',
            description:
              'Migrates valid pages from fragmented victim blocks or cold blocks (when Hot/Cold ec delta > TH) and updates L2P.',
          },
        ],
        notes:
          'Continuous powered-on background refresh is mandated by OCP DSSD v2.8 BKGND-1..3.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.3 pp. 255-256, Sec. 9.4.3 p. 291, Ch. 10 Sec. 10.3 pp. 365-372',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.3 (pp. 255-256) & Ch. 10 Sec. 10.3 (pp. 365-372); OCP DSSD v2.8 Sec. 7.6 (p. 225)',
  },
  {
    id: 'bus-dram-to-crypto',
    fromEntityId: 'ssd-dram-write-buffer',
    toEntityId: 'crypto-xts-aes-engine',
    plane: 'security-crypto',
    label: 'Inline AES-XTS-256 Encryption/Decryption Stream',
    protocolLayers: ['MPECC Check', 'LFSR Scrambler', 'AES-XTS-256 SED'],
    interconnectType: 'AES-XTS-512 Inline Cipher Pipe',
    bandwidth: '32 GB/s Line-Rate',
    lanesOrWidth: '512-bit Keystream',
    medium: 'on-die-crossbar',
    summary:
      'Streams MPECC-verified plaintext/scrambled pages from DRAM to inline AES-XTS-256 hardware for per-band or Key-Per-I/O encryption.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 9.1.3.6, Sec. 9.1.3.8, Sec. 13.4',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Inline AES-XTS-256 Pipeline',
            description:
              'Encrypts write data transparently before ECC encoding and decrypts read data after ECC decoding.',
          },
        ],
        notes:
          'Zeroizing the Media Encryption Key (MEK) renders all encrypted NAND blocks cryptographically unreadable.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.6 p. 257, Sec. 9.1.3.8 p. 259, Sec. 13.4 pp. 486-487',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.6 (p. 257) & Sec. 13.4 (pp. 486-487)',
  },
  {
    id: 'bus-crypto-to-ldpc',
    fromEntityId: 'crypto-xts-aes-engine',
    toEntityId: 'ssd-ecc-ldpc-engine',
    plane: 'in-band-data',
    label: 'Ciphertext <-> LDPC/BCH Parity Encode & Decode',
    protocolLayers: ['AES-XTS Ciphertext', 'Systematic QC-LDPC', 'Superpage XOR Parity'],
    interconnectType: 'AXI4-Stream Cipher-to-ECC Pipe',
    bandwidth: '32 GB/s Line-Rate',
    lanesOrWidth: '512-bit Codeword Stream',
    medium: 'on-die-crossbar',
    summary:
      'Passes encrypted payload chunks to systematic LDPC/BCH encoding (appending n-k parity bits) on writes, and returns ECC-corrected ciphertext on reads.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 9.1.3.7, Sec. 9.1.3.10, Sec. 9.5.1',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Systematic Codeword Framing',
            description:
              'Encodes k-bit ciphertext chunk into n-bit codeword c = m * G and computes superpage XOR parity across sibling dies.',
          },
        ],
        notes:
          'Applying ECC after encryption ensures ECC corrects raw NAND bit errors before AES diffusion could amplify a single-bit error.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.7 p. 257, Sec. 9.1.3.10 pp. 260-261, Sec. 9.5.1 p. 309',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.7 (p. 257) & Sec. 9.5.1 (p. 309)',
  },
  {
    id: 'bus-ldpc-to-nandctrl',
    fromEntityId: 'ssd-ecc-ldpc-engine',
    toEntityId: 'ssd-nand-channel-ctrl',
    plane: 'in-band-data',
    label: 'Codeword Transfer & Soft-Read Retry LLR Feedback',
    protocolLayers: ['NAND FIFO CRC', 'LDPC Hard/Soft Control', 'Read-Retry Vref Loop'],
    interconnectType: 'NAND FIFO Codeword & LLR Bus',
    bandwidth: '25.6 GB/s',
    lanesOrWidth: '16-Ch Codeword + CRC',
    medium: 'on-die-crossbar',
    summary:
      'Transfers CRC-checked codewords to the DDR flash channel on program, and triggers Read-Retry / multi-level Vref shifts on decode failure to gather soft LLR bins.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 9.1.3.8, Sec. 9.4.4, Sec. 9.5.2 (Alg. 1)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Soft-Read LLR Feedback',
            description:
              'When Stage 1 hard decoding fails, LDPC directs the channel controller to re-read with shifted Vref levels for R0..R3 LLR binning.',
          },
        ],
        notes:
          'Each additional soft-read level maximizes mutual information and cuts superpage XOR invocations.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.8 p. 259, Sec. 9.4.4 p. 292, Sec. 9.5.2 pp. 315-318',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.5.2 (pp. 315-318) & Sec. 9.4.4 (p. 292)',
  },
  {
    id: 'bus-nandctrl-to-die',
    fromEntityId: 'ssd-nand-channel-ctrl',
    toEntityId: 'nand-die',
    plane: 'in-band-data',
    label: 'ONFI / Toggle DDR Channel Bus (CLE/ALE/DQ)',
    protocolLayers: ['ONFI / Toggle DDR PHY', 'CE# Die Interleave', 'CLE/ALE/DQS'],
    interconnectType: 'ONFI 5.1 / Toggle 5.0 Flash Bus',
    bandwidth: '19.2 GB/s Agg',
    lanesOrWidth: '8-Ch × 2400 MT/s',
    medium: 'flash-channel',
    summary:
      'Transmits commands, addresses, and double-data-rate payloads over 8-bit/16-bit DQ[7:0] + DQS channels to CE#-selected NAND dies.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 1.4.2, Sec. 1.6, Sec. 6.3.1, Sec. 9.1.2',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Channel Control & DDR Strobes',
            value: 'CE#, CLE, ALE, WP#, R/B#, CLK/WE#, W/R#/RE#, DQS, DQ[7:0]',
            description:
              'Shared channel bus broadcasts CLE/ALE/DQ while individual CE# selects the target NAND die and DQS captures DDR data.',
          },
        ],
        notes:
          'Die interleaving overlaps bus transfers to one CE# target with tPROG/tR execution on another.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 1.4.2 pp. 24-26, Sec. 1.6 pp. 31-32, Sec. 6.3.1 pp. 158-159, Sec. 9.1.2 p. 252',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 6.3.1 (pp. 158-159) & Sec. 9.1.2 (p. 252)',
  },
  {
    id: 'bus-die-to-plane',
    fromEntityId: 'nand-die',
    toEntityId: 'nand-plane',
    plane: 'in-band-data',
    label: 'Multi-Plane Page Register Transfer',
    protocolLayers: ['Die Command Interface', 'DP_UP/DP_DW Pipeline', 'Plane Page/Cache Reg'],
    interconnectType: 'On-Die Pipelined Page Bus',
    bandwidth: '4.8 GB/s / Die',
    lanesOrWidth: '4-Plane DP_UP/DP_DW',
    medium: 'flash-channel',
    summary:
      'Routes pipelined die datapath transfers into per-plane Page Buffers and Cache Registers for concurrent multi-plane read/program/erase.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 6.1, Sec. 6.2.3, Sec. 9.1.1',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Multi-Plane Pipelined Issue',
            description:
              'Planes within a die share one internal data/control bus and can launch operations in consecutive cycles.',
          },
        ],
        notes:
          'Pipelined latches in DP_UP/DP_DW and IO CONTROL feed column decoders addressing each plane page buffer.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 6.1-6.2.3 pp. 150-155 & Sec. 9.1.1 pp. 250-251',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 6.1-6.2.3 (pp. 150-155) & Sec. 9.1.1 (pp. 250-251)',
  },
  {
    id: 'bus-plane-to-block',
    fromEntityId: 'nand-plane',
    toEntityId: 'nand-block',
    plane: 'in-band-data',
    label: 'Block Erase & Wordline String Selection',
    protocolLayers: ['Plane Row/Col Control', 'HV P-Well Erase', 'SSL/GSL String Select'],
    interconnectType: 'HV Bitline & P-Well Array Bus',
    bandwidth: '16 KiB × 4 Planes',
    lanesOrWidth: '131K Bitlines + 23V P-Well',
    medium: 'flash-channel',
    summary:
      'Drives block-wide p-well Verase pulses (~23 V) and selects target NAND blocks and vertical bitline strings via SSL/BLS and GSL/SLS gates.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 6.7, Sec. 9.2.2',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Common Substrate Block Erase',
            value: 'Verase up to 23 V / WLs = 0 V',
            description:
              'All cells in a block share a common body/p-well, forcing erase at full-block granularity.',
          },
        ],
        notes:
          'SSL and GSL transistors enable the vertical bitline string during read and self-boost inhibit during program.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 6.7 pp. 181-182 & Sec. 9.2.2 pp. 266-267',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 6.7 (pp. 181-182) & Sec. 9.2.2 (pp. 266-267)',
  },
  {
    id: 'bus-block-to-page',
    fromEntityId: 'nand-block',
    toEntityId: 'nand-page',
    plane: 'in-band-data',
    label: 'Wordline Decoder & Sense Amplifier Vt Read/Program',
    protocolLayers: ['WL Row Decoder', 'ISPP / Foggy-Fine Bias', 'ABL Sense Amplifier'],
    interconnectType: 'Wordline Row & ABL Sense Bus',
    bandwidth: 'tR 45 µs / tPROG 650 µs',
    lanesOrWidth: '16 KiB + 2 KiB OOB SA',
    medium: 'flash-channel',
    summary:
      'Applies VREAD/VPASS or ISPP Vprogram/Vverify onto the selected wordline and senses cell Vth states across all bitlines in the page.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 6.5-6.6, Sec. 6.10, Sec. 9.2.3-9.2.4',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'GWL -> WL HV Pass-Transistor Bias',
            description:
              'Precharges pass-transistor gates to VPRECH and boosts VBLC to pass VREAD, VPASS, and Vprogram without oxide breakdown.',
          },
          {
            name: 'ABL Sense & ISPP Verify',
            description:
              'Integrates bitline current on CSO to discriminate TLC ER..P7 Vth windows; ISPP inhibits cells once Vth >= Vverify.',
          },
        ],
        notes:
          'Temperature-compensated read/verify regulators track the ~-1.5 mV/degC Vth shift.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 6.5-6.6 pp. 167-181, Sec. 6.10 pp. 190-192, Sec. 9.2.3-9.2.4 pp. 267-270',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 6.5-6.6 (pp. 167-181), Sec. 6.10 (pp. 190-192), & Sec. 9.2.3-9.2.4 (pp. 267-270)',
  },
  {
    id: 'bus-prp-dma-to-hfe',
    fromEntityId: 'nvme-prp-sgl-dma',
    toEntityId: 'ssd-host-frontend',
    plane: 'in-band-data',
    label: 'PRP/SGL Scatter-Gather Payload -> Host Front-End HFIFO',
    protocolLayers: ['NVMe PRP1/PRP2 & SGL', 'T10 DIF/DIX Strip/Insert', 'HFIFO SRAM Parity'],
    interconnectType: 'AXI4 512-bit Host DMA Ingress',
    bandwidth: '32 GB/s',
    lanesOrWidth: '512-bit + HFIFO Parity',
    medium: 'on-die-crossbar',
    summary:
      'Streams scatter-gather DMA data beats from the NVMe PRP/SGL engine into the SoC Host Front-End (HFE), appending HFIFO SRAM parity and DRAM MPECC tags.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 1.5 & Sec. 9.1.3.8 (Fig. 9.3)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Host Interface -> HFIFO Ingress',
            description:
              'Protects incoming DMA beats with HFIFO SRAM parity and MPECC check bits before crossbar traversal.',
          },
        ],
        notes: 'Logged under OCP DSSD Log C0h SMART-8 end-to-end correction counters.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 1.5 p. 27 & Sec. 9.1.3.8 pp. 258-259',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 1.5 (p. 27) & Sec. 9.1.3.8 (pp. 258-259)',
  },
  {
    id: 'bus-hfe-to-axi-noc',
    fromEntityId: 'ssd-host-frontend',
    toEntityId: 'ssd-axi-noc-crossbar',
    plane: 'in-band-data',
    label: 'HFE Parity-Checked DMA Beats <-> Coherent AXI4/NoC Matrix',
    protocolLayers: ['HFIFO Parity Verify', '512-bit AXI4 Read/Write', 'QoS Ingress Arbiter'],
    interconnectType: 'AXI4 512-bit SoC Crossbar',
    bandwidth: '64 GB/s',
    lanesOrWidth: '512-bit Multi-Master',
    medium: 'on-die-crossbar',
    summary:
      'Connects the Host Front-End (HFE) scatter-gather DMA bridge to the central 512-bit AXI4/NoC crossbar for full-duplex host read completions and write buffering.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 9.1.3.8 (Fig. 9.3)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'HFIFO Parity Check & AXI4 Burst',
            description:
              'Verifies and strips HFIFO parity at FIFO head while preserving MPECC tags across the AXI4 crossbar.',
          },
        ],
        notes: 'Urgent QoS class guarantees low tail latency on host read CplD completions.',
        sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.8 pp. 258-259',
      },
    ],
    sourceCitation: 'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.8 (pp. 258-259)',
  },
  {
    id: 'bus-cores-to-axi-noc',
    fromEntityId: 'ssd-embedded-cores',
    toEntityId: 'ssd-axi-noc-crossbar',
    plane: 'control-admin',
    label: 'FE/FTL/BE Firmware Core Control & Metadata NoC Port',
    protocolLayers: ['ARM/RISC-V AXI4 Master', 'MPECC Metadata Access', 'Per-Die TCQ Dispatch'],
    interconnectType: 'AXI4 256-bit Coherent Control Port',
    bandwidth: '16 GB/s',
    lanesOrWidth: '256-bit CPU Cluster Port',
    medium: 'on-die-crossbar',
    summary:
      'Links the multi-core FE/FTL/BE firmware processors to the SoC AXI4/NoC matrix for MPECC-protected DRAM L2P lookups, crypto/LDPC CSR control, and per-die TCQ scheduling.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 7.3.1 & Sec. 9.1.3.8',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Firmware Metadata Path (MPECC)',
            description:
              'All L2P indirection and block metadata transfers between firmware cores and DRAM carry MPECC protection.',
          },
        ],
        notes: 'Also carries CRASH-5 watchdog heartbeats and TCQ doorbell dispatches.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 7.3.1 p. 205 & Sec. 9.1.3.8 p. 259',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 7.3.1 (p. 205) & Sec. 9.1.3.8 (p. 259)',
  },
  {
    id: 'bus-axi-noc-to-dram',
    fromEntityId: 'ssd-axi-noc-crossbar',
    toEntityId: 'ssd-dram-write-buffer',
    plane: 'in-band-data',
    label: 'AXI4/NoC <-> LPDDR5-6400 Write Buffer & L2P Cache',
    protocolLayers: ['AXI4 Memory Port', 'DRAM Manager & MPECC', 'LPDDR5-6400 Dual-Ch PHY'],
    interconnectType: 'LPDDR5-6400 Controller Bus',
    bandwidth: '51.2 GB/s',
    lanesOrWidth: '64-bit Dual-Ch ECC',
    medium: 'memory-bus',
    summary:
      'High-bandwidth LPDDR5-6400 memory interface connecting the SoC AXI4/NoC crossbar to PLP-backed DRAM write coalescing slots, hot L2P tables, and FTL journals.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 7.3 (Tables 7.2-7.3) & Sec. 9.1.3.8',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'LPDDR5 MPECC Dual-Channel Bus',
            description:
              'Sustains concurrent host write buffering, superpage drain to XTS/LDPC, and low-latency FTL L2P lookups.',
          },
        ],
        notes: 'DRAM/SRAM bit errors detected/corrected by MPECC increment OCP Log C0h SMART-8.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 7.3 pp. 208-209 & Sec. 9.1.3.8 pp. 258-259',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 7.3 (pp. 208-209) & Sec. 9.1.3.8 (pp. 258-259)',
  },
  {
    id: 'bus-axi-noc-to-ldpc',
    fromEntityId: 'ssd-axi-noc-crossbar',
    toEntityId: 'ssd-ecc-ldpc-engine',
    plane: 'in-band-data',
    label: 'AXI4/NoC <-> QC-LDPC Codec & Superpage XOR Engine',
    protocolLayers: ['512-bit AXI4-Stream', 'QC-LDPC Min-Sum Codec', 'Superpage XOR RAID'],
    interconnectType: 'AXI4 512-bit SoC Crossbar',
    bandwidth: '64 GB/s',
    lanesOrWidth: '512-bit Multi-Master',
    medium: 'on-die-crossbar',
    summary:
      'Routes high-priority read codewords, superpage XOR parity stripes, and GC relocation blocks between the 512-bit AXI4/NoC matrix and the hardware QC-LDPC engine.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 9.1.3.8, Sec. 9.1.3.10 & Sec. 9.5',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Codeword & XOR Parity NoC Port',
            description:
              'Feeds systematic LDPC encode/decode pipelines and accumulates cross-die superpage XOR parity without stalling host reads.',
          },
        ],
        notes: 'Supports UBER < 1e-18 under OCP DSSD v2.8 UBER-1.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.10 pp. 260-261 & Sec. 9.5 pp. 308-318',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 9.1.3.10 (pp. 260-261) & Sec. 9.5 (pp. 308-318)',
  },
  {
    id: 'bus-axi-noc-to-nandctrl',
    fromEntityId: 'ssd-axi-noc-crossbar',
    toEntityId: 'ssd-nand-channel-ctrl',
    plane: 'in-band-data',
    label: 'AXI4/NoC <-> Multi-Channel ONFI/Toggle Backend DMA',
    protocolLayers: ['AXI4 Backend DMA', 'Per-Die TCQ Sequencer', 'NAND FIFO CRC'],
    interconnectType: 'AXI4 512-bit SoC Crossbar',
    bandwidth: '32 GB/s',
    lanesOrWidth: '512-bit 8/16-Ch Mux',
    medium: 'on-die-crossbar',
    summary:
      'Multiplexes per-die Target Command Queue (TCQ) descriptors, read-retry Vref commands, and CRC-protected NAND FIFO transfers between the SoC crossbar and 8–16 ONFI/Toggle channel controllers.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 7.3.1, Sec. 9.1.2 & Sec. 9.1.3.8',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'NFIFO CRC & Multi-Channel DMA',
            description:
              'Verifies codeword CRC at NAND FIFO head before dispatching interleaved DDR bursts across parallel flash channels.',
          },
        ],
        notes: 'Maximizes parallel die utilization across Nc channels x Nd dies.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 7.3.1 p. 205, Sec. 9.1.2 p. 252, Sec. 9.1.3.8 p. 259',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 7.3.1 (p. 205) & Sec. 9.1.3.8 (p. 259)',
  },
  {
    id: 'bus-pmic-plp-to-dram',
    fromEntityId: 'ssd-pmic-plp-hw',
    toEntityId: 'ssd-dram-write-buffer',
    plane: 'mutation-fault',
    label: '35V Tantalum PLP Hold-Up Buck Rail & PWRBRK# Flush Trigger',
    protocolLayers: ['35V -> 1.2V/2.5V Hold-Up Buck', 'PFAIL_N / PWRBRK# Monitor', 'Emergency SLC Flush'],
    interconnectType: 'PLP 35V->1.2V Hold-Up Power & IRQ',
    bandwidth: '~60 mJ Hold-Up (< 15 ms)',
    lanesOrWidth: 'Multi-Phase Buck + PFAIL_N',
    medium: 'sideband-oob',
    summary:
      'Delivers regulated hold-up power from the 35V Polymer Tantalum capacitor array on 12V UVLO and asserts PFAIL_N / PWRBRK# triggers to flush volatile LPDDR5 write buffers and FTL metadata to NAND.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: 'Sec. 4.8.6 (SMART-19/24) & Sec. 7.8 (PLP-1..9)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'PLP-1 Hold-Up & SMART-24 Trigger',
            offset: 'Log C0h Bytes 129:128 & 175:160',
            description:
              'Guarantees 100% flush of acknowledged volatile data/metadata during abrupt power loss; increments SMART-24 PLP Start Count.',
          },
        ],
        notes: '15-minute ADC discharge check updates SMART-19 Capacitor Health %.',
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sec. 4.8.6 (pp. 34-36) & Sec. 7.8 (pp. 225-226)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sec. 4.8.6 & 7.8 (pp. 34-36, 225-226); PCIe Base 6.0 Sec. 6.24 (pp. 812-815)',
  },
  {
    id: 'bus-nor-spi-to-cores',
    fromEntityId: 'ssd-nor-spi-boot',
    toEntityId: 'ssd-embedded-cores',
    plane: 'security-crypto',
    label: 'QSPI NOR Stage-1 Bootloader, Signed FW & Panic Header Fetch',
    protocolLayers: ['x4 Quad-SPI 133 MHz', 'Mask ROM CRTM Verify', 'CNSA 2.0 / ML-DSA-87'],
    interconnectType: 'QSPI 133 MHz Firmware Bus',
    bandwidth: '66 MB/s',
    lanesOrWidth: 'x4 Quad-SPI',
    medium: 'sideband-oob',
    summary:
      'Streams stage-1 signed bootloader slots (CNSA 1.0 + ML-DSA-87), DICE identity manifests, and CRASH-2 safe-mode rescue headers from on-board QSPI NOR flash into the embedded processor cluster.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: 'Sec. 4.11 (FWUP-8), Sec. 7.3 (TTR-1), Sec. 7.4 (CRASH-2) & Sec. 12.2 (SBT-1..5)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'QSPI CRTM Boot & Anti-Rollback',
            value: 'Identify <= 1 s | SVN Enforced',
            description:
              'Enables instant-on ROM verification prior to NAND FTL mount and safe-mode Log C1h readout after firmware panic.',
          },
        ],
        notes: 'Rejects tampered or rolled-back images with SC=13h without bricking active slot.',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 4.11 (p. 159), Sec. 7.3-7.4 (pp. 222-223), Sec. 12.2 (pp. 254-255)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sec. 4.11, 7.3-7.4 & 12.2 (pp. 159, 222-223, 254-255)',
  },
  {
    id: 'bus-cores-to-ftl',
    fromEntityId: 'ssd-embedded-cores',
    toEntityId: 'ssd-ftl-engine',
    plane: 'control-admin',
    label: 'FE/FTL/BE Embedded Core Execution & Scheduling Control',
    protocolLayers: ['ARM/RISC-V Firmware', 'FTL L2P / RRL Policy', 'GC Preemption Control'],
    interconnectType: 'SoC Firmware Execution Binding',
    bandwidth: '16 GB/s Internal',
    lanesOrWidth: 'Multi-Core FTL Runtime',
    medium: 'on-die-crossbar',
    summary:
      'Firmware execution and control binding where SSD embedded FE/FTL/BE processor cores execute FTL indirection lookups, write coalescing alignment checks, Read Recovery Level (RRL) selection, and GC/refresh preemption.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 7.3.1 & Sec. 9.1.3',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Embedded Core -> FTL Runtime',
            description: 'Multi-core ARM/RISC-V processors run front-end command parsing, FTL mapping/GC firmware, and backend per-die TCQ scheduling.',
          },
        ],
        notes: 'Links embedded processor cluster directly to the FTL firmware engine it executes.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 7.3.1 (p. 205) & Sec. 9.1.3 (pp. 253-259)',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 7.3.1 (p. 205) & Sec. 9.1.3 (pp. 253-259)',
  },
  {
    id: 'bus-ftl-to-nandctrl',
    fromEntityId: 'ssd-ftl-engine',
    toEntityId: 'ssd-nand-channel-ctrl',
    plane: 'control-admin',
    label: 'FTL / GC Per-Die TCQ Command Dispatch (Erase / Program / Retry)',
    protocolLayers: ['Per-Die TCQ Descriptors', 'Block Erase / Zone Reset', 'Adaptive Vopt / Read-Retry'],
    interconnectType: 'SoC FTL-to-Backend TCQ Control Bus',
    bandwidth: '10M Ops/s TCQ',
    lanesOrWidth: '8/16-Ch Per-Die TCQ',
    medium: 'on-die-crossbar',
    summary:
      'Dispatches per-die Target Command Queue (TCQ) operations—block erase (Verase), GC/wear-leveling relocations, sanitize/ZNS block erases, and adaptive Vinitial/Vopt read-retry parameters—from the FTL engine to the multi-channel ONFI/Toggle NAND controller.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 7.3.1, Sec. 9.1.2, Sec. 9.1.3.3 & Sec. 9.4.4–9.4.5',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Per-Die TCQ & Adaptive Vopt Dispatch',
            description: 'Schedules physical read, program, block-erase, and read-retry operations independently per channel and NAND die.',
          },
        ],
        notes: 'Enables GC, FDP whole-RU deallocate, ZNS zone reset, and sanitize block erase without routing through the data-path DRAM/AES pipeline.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 7.3.1 (p. 205), Sec. 9.1.2 (p. 252), Sec. 9.1.3.3 (pp. 255-256) & Sec. 9.4.4-9.4.5 (pp. 292-296)',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 7.3.1 (p. 205), Sec. 9.1.2 (p. 252), Sec. 9.1.3.3 (pp. 255-256) & Sec. 9.4.4-9.4.5 (pp. 292-296)',
  },
  {
    id: 'bus-nandctrl-to-pkg',
    fromEntityId: 'ssd-nand-channel-ctrl',
    toEntityId: 'nand-package',
    plane: 'in-band-data',
    label: 'ONFI / Toggle DDR Channel Bus -> Multi-Die Package (CE#)',
    protocolLayers: ['ONFI 5.1 / Toggle 5.0 DDR', 'Shared DQ[7:0] + DQS', 'Multi-CE# Package Select'],
    interconnectType: 'ONFI 5.1 / Toggle 5.0 Flash Channel',
    bandwidth: '19.2 GB/s Agg',
    lanesOrWidth: '8-Ch × 2400 MT/s (CE0#..7#)',
    medium: 'flash-channel',
    summary:
      'Physical DDR flash channel carrying CLE/ALE/DQ[7:0] + DQS bursts and chip-enable (CE#) signals from the NAND channel controller to multi-die 3D NAND packages for die interleaving and superpage XOR parity reads.',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 1.4.2, Sec. 1.6, Sec. 6.3.3 & Sec. 9.1.1–9.1.2',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Multi-Die Package Channel Attachment',
            description: 'Shares DQ/DQS/CLE/ALE pins across stacked dies inside a NAND package while individual CE# pins multiplex interleaved targets.',
          },
        ],
        notes: 'Superpage XOR RAID spans sibling dies across packages and channels.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 1.4.2 (pp. 24-26), Sec. 1.6 (pp. 31-32), Sec. 6.3.3 (p. 160) & Sec. 9.1.1-9.1.2 (pp. 250-252)',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 1.4.2 (pp. 24-26), Sec. 6.3.3 (p. 160) & Sec. 9.1.1-9.1.2 (pp. 250-252)',
  },
  {
    id: 'bus-pkg-to-die',
    fromEntityId: 'nand-package',
    toEntityId: 'nand-die',
    plane: 'in-band-data',
    label: 'Package Internal CE# Wirebond / TSV Die Fan-Out (LUN0..7)',
    protocolLayers: ['Internal Package Bus', 'CE# Target Select', 'Die Interleave (LUN0..7)'],
    interconnectType: 'NAND Package Internal Die Fan-Out',
    bandwidth: '2.4 GB/s / Die Burst',
    lanesOrWidth: '8-Hi Stacked LUN Fan-Out',
    medium: 'flash-channel',
    summary:
      'Routes shared DDR DQ/DQS signals and per-LUN CE# chip enables inside the 3D NAND flash package to individual stacked silicon dies (LUN0..LUN7).',
    specOverlays: [
      {
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Sec. 6.3.3 & Sec. 9.1.1',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Multi-LUN Package Stack',
            description: 'Allows independent concurrent tPROG/tR array execution across sibling dies while sharing one external channel bus.',
          },
        ],
        notes: 'Supports concurrent multi-die reads during Stage 3 Superpage XOR RAID reconstruction.',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Sec. 6.3.3 (p. 160) & Sec. 9.1.1 (p. 250)',
      },
    ],
    sourceCitation:
      'Inside Solid State Drives (2nd Ed.), Sec. 6.3.3 (p. 160) & Sec. 9.1.1 (p. 250)',
  },
];
