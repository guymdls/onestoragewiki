import type { CellMatrixCell, Entity } from '../../schema/atlas';

const SPEC_NAME = 'OCP High Bandwidth Flash (HBF) Specification v0.7.0';

function buildNandDieBankCells(): CellMatrixCell[] {
  const cells: CellMatrixCell[] = [];
  for (let die = 0; die < 16; die++) {
    for (let bank = 0; bank < 16; bank++) {
      let state: string = 'ready';
      let note = 'Idle 4 KiB page bank (2x Base Die cache buffers available)';

      if (die === 0 && bank < 4) {
        state = 'cached';
        note = '4 KiB page resident in Base Die Bank Cache Buffer (NCBB=0x01: 2 buffers/bank)';
      } else if (die === 1 && bank >= 4 && bank < 8) {
        state = 'sensing';
        note = 'Active 4 KiB Core Die sense read (64B-aligned AXI AR burst)';
      } else if (die === 2 && bank >= 8 && bank < 12) {
        state = 'programming';
        note = '4 KiB accumulated write program (auto-erase on page-0 WL-0 Str-0)';
      } else if (die === 5 && bank === 11) {
        state = 'refresh';
        note = 'CECC / Read-Count > Max_Read_Threshold: host data refresh recommended';
      } else if (die === 12 && bank === 14) {
        state = 'retired';
        note = 'NAND block retired in Reduced Capacity bitmap (Opcode 0x0A, REDCAP bit 0=1)';
      }

      const hexCode = `0x${((die << 4) | bank).toString(16).toUpperCase().padStart(2, '0')}`;
      cells.push({
        id: `hbf-nand-d${die}-b${bank}`,
        row: die,
        col: bank,
        label: `D${die}:B${bank}`,
        hex: hexCode,
        state,
        tooltip: `Core Die ${die}, Bank ${bank} (${hexCode}) — ${note}`,
      });
    }
  }
  return cells;
}

function buildSramChannelCells(): CellMatrixCell[] {
  const cells: CellMatrixCell[] = [];
  for (let ch = 0; ch < 16; ch++) {
    const row = Math.floor(ch / 4);
    const col = ch % 4;
    let state = 'ready';
    let role = 'Available L3-latency scratchpad SRAM segment (64B-granular R/W)';

    if (ch < 4) {
      state = 'active-rw';
      role = 'LLM intermediate activation & layer-to-layer buffer (high-priority Scratchpad IO)';
    } else if (ch >= 4 && ch < 6) {
      state = 'kv-scratch';
      role = 'Temporary attention / scratchpad state (volatile until power cycle)';
    } else if (ch === 15) {
      state = 'reserved';
      role = 'Host-managed scratchpad boundary (SMEMSA + SMEMSZ range)';
    }

    cells.push({
      id: `hbf-sram-ch-${ch}`,
      row,
      col,
      label: `CH${ch} SRAM`,
      hex: `0x${ch.toString(16).toUpperCase().padStart(2, '0')}`,
      state,
      tooltip: `UCIe Channel ${ch} Scratchpad SRAM — ${role}`,
    });
  }
  return cells;
}

function buildTsvChannelCells(): CellMatrixCell[] {
  const cells: CellMatrixCell[] = [];
  for (let ch = 0; ch < 16; ch++) {
    const row = Math.floor(ch / 4);
    const col = ch % 4;
    let state = 'active';
    let note = 'TSV vertical bus active between Base Die controller and Core NAND stack';

    if (ch === 3 || ch === 10) {
      state = 'repaired';
      note = 'Redundant TSV / WSO lane mapped via SELF_REP (0x1A) / H_RM[1:0]';
    } else if (ch === 14) {
      state = 'spare';
      note = 'Redundancy capacity verified via HS_REP_CAP (0x19)';
    }

    cells.push({
      id: `hbf-tsv-ch-${ch}`,
      row,
      col,
      label: `TSV-CH${ch}`,
      hex: `0x${ch.toString(16).toUpperCase().padStart(2, '0')}`,
      state,
      tooltip: `TSV Bundle Channel ${ch} — ${note}`,
    });
  }
  return cells;
}

export const entities: Entity[] = [
  {
    id: 'hbf-cube-device',
    name: 'OCP HBF 512 GiB 3D-Stacked Cube Device',
    shortLabel: 'HBF 512GiB Cube',
    category: 'hbf-root',
    planeTags: ['in-band-data', 'control-admin', 'oob-management', 'mutation-fault'],
    parentId: null,
    zoneColor: '#0284C7',
    iconType: 'layers',
    summary:
      'High Bandwidth Flash cube (16 NAND dies, 16 host channels, 3072 GB/s effective BW) for AI/LLM weight & KV serving.',
    layoutTier: 2,
    layerKind: 'physical-chassis',
    elevationTier: 0,
    visualArchetype: 'hbf-cube',
    specs: [
      { label: 'Host Interface', value: '32 GT/s · 16-Ch UCIe-A' },
      { label: 'Bandwidth & Cap', value: '3072 GB/s · 512 GiB' },
      { label: '3D Stack Array', value: '16 NAND Dies · 16 Banks/Ch' },
      { label: 'Cube Footprint', value: '16 × 10.975 mm × 775 µm' },
    ],
    deepDetails:
      'The OCP High Bandwidth Flash (HBF) v0.7.0 3D-stacked cube is tightly coupled to a host xPU compute die across an on-package UCIe interconnect (<2 mm reach). It comprises a CMOS Logic Base Die beneath a 16-die Core NAND stack interconnected via Through-Silicon Vias (TSVs). At Speed Grade 3 (16x 64-bit UCIe-A channels at 32 GT/s, 75% AXI link-layer efficiency), a single 512 GiB cube delivers 4096 GB/s raw link bandwidth and 3072 GB/s effective user read bandwidth across 16 independent host channels (16 banks per channel, 4096B NAND page size) with an approximate package footprint of 10.975 mm x 16 mm x 775 um. Reliability targets 10-year lifespan (until endurance reaches 100%), 24-hour power-on data retention at 85 C, UBER 1e-16, and 20M hours MTBF / 0.04% AFR.',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.1, 4.2 & 4.3, Tables 2-4 (pp.15-18); Section 9 & 10.3 (pp.106, 111)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Total Host Channels',
            value: '16 units',
            description: 'Independent, asynchronously clocked host channels; no cross-channel data access.',
          },
          {
            name: 'UCIe-A Line Rate (Speed Grade 3)',
            value: '32 GT/s (64-bit / channel)',
            description: '256 GB/s raw per channel; 4096 GB/s raw cube link BW; 3072 GB/s effective BW at 75% efficiency.',
          },
          {
            name: 'Core Die Stack & Density',
            value: '16 dies/cube, 16 banks/channel, 512 GiB',
            description: '4096-byte NAND page size; optional per-channel L3-latency Scratchpad SRAM.',
          },
          {
            name: 'Package Footprint & Reliability',
            value: '16 mm x 10.975 mm x 775 um',
            description: '24 hr power-on retention @ 85 C, UBER 1e-16, MTBF 20M hr / AFR 0.04%, 0-105 C Tj.',
          },
        ],
        notes:
          'Each host channel accesses an isolated pool of Core NAND dies; requests on one UCIe channel never access data attached to another UCIe channel.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.1-4.3 & Tables 2-4 (pp.15-18), Section 9 (p.106), Section 10.3 (p.111)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.1-4.3, Tables 2-4 (pp.15-18)',
  },
  {
    id: 'hbf-base-die',
    name: 'HBF Logic Base Die',
    shortLabel: 'Logic Base Die',
    category: 'logic-die',
    planeTags: ['in-band-data', 'control-admin', 'oob-management', 'mutation-fault'],
    parentId: 'hbf-cube-device',
    zoneColor: '#0891B2',
    iconType: 'cpu',
    summary:
      'CMOS base die integrating 16 independent UCIe-A channels, AXI protocol engines, Base Die controllers, SRAM, and debug.',
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'Silicon Tier', value: 'CMOS Logic Base Die' },
      { label: 'Channel Domains', value: '16 Async Isolated Modules' },
      { label: 'Per-Bank Cache', value: '2 × 4 KiB Buffers / Bank' },
      { label: 'Test & Repair', value: 'IEEE 1500 · DA[39:0] · JTAG' },
    ],
    deepDetails:
      'Sitting beneath the Core NAND die stack, the HBF CMOS Base Die integrates four primary subsystems per channel alongside shared test/debug logic: (1) UCIe Controller & PHY (D2D Adapter + UCIe Streaming Protocol Layer), (2) AXI Link Layer & ALL Adapter, (3) Base Die Controller (host/NAND command scheduling, global-to-local address mapping, 2x 4 KiB page cache buffers per bank, ECC encode/decode, read-refresh counters, TSV redundancy mapping, and wear-leveling/zone remapping), and (4) Admin/Debug Management (IEEE 1500, IEEE 1149.1 JTAG, and DA[39:0] port).',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.3 & 4.4, Figure 1 (pp.17-19)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'UCIe Controller & PHY',
            value: '16 independent modules',
            description: 'Host-side x64 UCIe-A PHY, D2D Adapter, and Streaming Protocol Layer.',
          },
          {
            name: 'Base Die Controller',
            value: 'Per-channel engine',
            description: 'Command management, 4 KiB write accumulation, 2x 4 KiB cache buffers/bank, ECC, POR, TSV repair, read refresh counter.',
          },
          {
            name: 'Admin / Debug Management',
            value: 'Shared across 16 channels',
            description: 'IEEE 1500 port, DA Port MUXing, IEEE 1149.1 JTAG, and TSV repair control.',
          },
        ],
        notes:
          'Channel bring-up occurs independently via UCIe sideband and global signals (RESETSB_n, RESETBD_n, REFCLK+/-, READY, CATTRIP).',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.3-4.5 (pp.17-21)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.3-4.4, Figure 1 (pp.17-19)',
  },
  {
    id: 'hbf-ucie-phy-ctrl',
    name: 'HBF UCIe-A PHY & D2D Adapter (16x 64-bit @ 32GT/s)',
    shortLabel: 'UCIe-A PHY / D2D',
    category: 'phy-controller',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'hbf-base-die',
    zoneColor: '#2563EB',
    iconType: 'cable',
    summary:
      'Full-duplex 64-bit UCIe-A host interface per channel (256 GB/s raw each) with sideband message support.',
    visualArchetype: 'connector-phy',
    specs: [
      { label: 'Mainband Rate', value: '32 GT/s (256 GB/s Raw/Ch)' },
      { label: 'Data Lanes', value: '64 Data + 4 Redundant Tx/Rx' },
      { label: 'Flit Framing', value: 'UCIe 3.0 Fmt-6 256B Flit' },
      { label: 'Sideband / Pitch', value: '800 MHz 1+1b · 45 µm Bump' },
    ],
    deepDetails:
      'Each of the 16 host channels implements a self-contained UCIe-A Advanced Package module (<2 mm channel reach, 45 um bump pitch, raw BER 1e-15 at >=16 GT/s or 1e-27 at 12 GT/s). The Physical Layer carries 64 single-ended mainband lanes + 4 redundant data lanes, differential clocks + redundant clock, valid + redundant valid, and track in each direction (IM_DATA[63:0]/OM_DATA[63:0]), plus an 800 MHz 1-bit (+1 redundant) sideband bus (IS_DATA/IS_CLK, OS_DATA/OS_CLK) for link training, parameter exchange, and register accesses. The Die-to-Die (D2D) Adapter connects via RDI to the PHY and FDI to the Protocol Layer, negotiating UCIe v3.0 Streaming Protocol with Format 6 Latency-Optimized 256B Flits with Optional Bytes (header + per-128B CRC).',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'UCIe Channel Configuration (UCONFIG @ Always-On 0x0058)',
      subtitle: 'UCIe-A Speed Grade 3 (32 GT/s) & Virtual AXI Port Count',
      bitWidth: 32,
      fields: [
        {
          id: 'hbf-ucie-uconfig-rsvd1',
          name: 'RSVD',
          msb: 31,
          lsb: 16,
          valueHex: '0x0000',
          description: 'Reserved (RO 0x0).',
        },
        {
          id: 'hbf-ucie-uconfig-speed',
          name: 'MAX_UCIE_SPEED',
          msb: 15,
          lsb: 8,
          valueHex: '0x04',
          valueBin: '00000100',
          description: 'Maximum Supported UCIe Speed: 0x0=4 GT/s, 0x1=8 GT/s, 0x2=16 GT/s, 0x3=24 GT/s, 0x4=32 GT/s, 0x5=40 GT/s, 0x6=64 GT/s.',
          enumOptions: [
            { label: 'Speed Grade 1 (8 GT/s)', value: '0x01', hex: '0x01', notes: '64 GB/s raw/ch, max 8 modules' },
            { label: 'Speed Grade 2 (16 GT/s)', value: '0x02', hex: '0x02', notes: '128 GB/s raw/ch, max 16 modules' },
            { label: 'Speed Grade 3 (32 GT/s)', value: '0x04', hex: '0x04', notes: '256 GB/s raw/ch, 3072 GB/s cube' },
          ],
        },
        {
          id: 'hbf-ucie-uconfig-rsvd0',
          name: 'RSVD',
          msb: 7,
          lsb: 2,
          valueHex: '0x00',
          description: 'Reserved (RO 0x0).',
        },
        {
          id: 'hbf-ucie-uconfig-axiports',
          name: 'NUM_AXI_PORTS',
          msb: 1,
          lsb: 0,
          valueHex: '0x2',
          valueBin: '10',
          description: 'Number of virtual AXI ports per UCIe channel: 00b=1 AXI Port (~4 GHz), 01b=2 AXI Ports (~2 GHz), 10b=4 AXI Ports (~1 GHz).',
          enumOptions: [
            { label: '1 AXI Port', value: '00b', hex: '0x0', notes: '256 GB/s raw @ ~4000 MHz' },
            { label: '2 AXI Ports', value: '01b', hex: '0x1', notes: '128 GB/s each @ ~2000 MHz' },
            { label: '4 AXI Ports', value: '10b', hex: '0x2', notes: '64 GB/s each @ ~1000 MHz' },
          ],
        },
      ],
    },
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.5.1, Table 5 (pp.19-20); Section 5.1, 5.8 & 5.9.1.6 (pp.25-37, 63-67)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Mainband Lanes (per channel)',
            bits: '64 + 4 redundant Tx/Rx',
            description: 'IM_DATA[63:0], OM_DATA[63:0], differential CLK+/- + redundant, VALID + redundant, TRACK.',
          },
          {
            name: 'Sideband Bus (800 MHz)',
            bits: '1 + 1 redundant Tx/Rx',
            description: 'IS_DATA/IS_CLK, OS_DATA/OS_CLK carrying 5-bit opcode (CFG/MMIO/LM/PE/HBF Vendor Specific 10011b).',
          },
          {
            name: 'Flit Format',
            value: 'Format 6 (256B Latency-Optimized)',
            description: 'Streaming Protocol over FDI/RDI with Flit header and per-128B CRC.',
          },
          {
            name: 'UCONFIG',
            offset: '0x0058 (Always-On)',
            bits: '[15:8] Speed, [1:0] AXI Ports',
            size: '64B region',
            access: 'RO',
            description: 'Reports max UCIe transfer speed (0x04 = 32 GT/s) and virtual AXI port count (1, 2, or 4).',
          },
        ],
        notes:
          'Link initialization proceeds in 4 stages: (1) sideband init, (2) training parameter exchange & lane repair, (3) HBF protocol parameter exchange, (4) HBF configuration parameter exchange.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.1.1-5.1.2, 5.8 & 5.9.1.6 (pp.25-37, 63-67)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Section 4.5.1 (pp.19-20) & Section 5.1 (pp.25-37)',
  },
  {
    id: 'hbf-axi-link-layer',
    name: 'HBF Virtual AXI Protocol & Link Layer',
    shortLabel: 'Virtual AXI Layer',
    category: 'protocol-layer',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'hbf-base-die',
    zoneColor: '#2563EB',
    iconType: 'arrow-left-right',
    summary:
      'Up to 16 virtual AXI interfaces per UCIe channel with 64B-granularity address interleaving and 75% link efficiency.',
    physicalAnchorIds: ['hbf-base-die', 'hbf-ucie-phy-ctrl'],
    visualArchetype: 'queue-ring',
    specs: [
      { label: 'Link Profile', value: 'AXI over UCIe (AoU v0.8)' },
      { label: 'Channel Widths', value: '512b Data · 36b Addr · 14b ID' },
      { label: 'Virtual Ports', value: '1–4 AXI Ports/Ch (64B Intlv)' },
      { label: 'Link Efficiency', value: '75% (192 GB/s Eff / Ch)' },
    ],
    deepDetails:
      'Implements the AXI over UCIe (AoU v0.8 HBF Profile) Link Layer and AXI Link Layer (ALL) Adapter over UCIe Streaming Protocol. Supports 5 AXI channels (AR, AW, W, R, B) with 36-bit addresses, 512-bit data (64B beat), 14-bit AXI IDs (allowing out-of-order completion across different IDs and strict in-order per ID), 8-bit burst length, 8-bit SYNC field, and 9-bit USER signals. ARUSER[1:0]/AWUSER[1:0] classify packets into Flash IO CMD (2b00), Scratchpad IO CMD (2b01), or CSR/ADMIN CMD (2b10); ARUSER[2] selects Regular Read (0) vs Batch Read (1); RUSER[5:2]/BUSER[5:2] return HBF status codes (0x0-0xF) and RUSER[8:6]/BUSER[8:6] carry ErrorInfo/Retry Stage.',
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'Virtual AXI Link-Layer & ALL Adapter Queue',
      subtitle: 'AoU HBF Profile (512b WDATA/RDATA, 14b AXI ID, 9b USER, FIFO Credit Flow Control)',
      capacity: 8,
      circular: true,
      pointers: [
        { id: 'hbf-axi-head', label: 'AR/AW Issue', index: 0, color: '#2563EB' },
        { id: 'hbf-axi-tail', label: 'R/B Resp', index: 5, color: '#059669' },
        { id: 'hbf-axi-credit', label: 'FIFO Credit', index: 6, color: '#0891B2' },
      ],
      slots: [
        {
          index: 0,
          id: 'hbf-axi-slot-0',
          label: 'AR Flash IO (Batch)',
          hex: 'ID:0x0041',
          state: 'active',
          meta: 'ARUSER[2:0]=3b100 | 64B Read | Regular/Batch',
        },
        {
          index: 1,
          id: 'hbf-axi-slot-1',
          label: 'AR Flash IO (Regular)',
          hex: 'ID:0x0042',
          state: 'queued',
          meta: 'ARUSER[2:0]=3b000 | 64B-4KiB aligned',
        },
        {
          index: 2,
          id: 'hbf-axi-slot-2',
          label: 'AW/W Scratchpad IO',
          hex: 'ID:0x0108',
          state: 'active',
          meta: 'AWUSER[1:0]=2b01 | L3-latency SRAM write',
        },
        {
          index: 3,
          id: 'hbf-axi-slot-3',
          label: 'AW/W Flash 4KiB Acc',
          hex: 'ID:0x0210',
          state: 'queued',
          meta: 'AWUSER[1:0]=2b00 | 4KiB Core Die write beat',
        },
        {
          index: 4,
          id: 'hbf-axi-slot-4',
          label: 'AW CSR Zone Remap',
          hex: 'OP:0x08',
          state: 'reserved',
          meta: 'AWUSER[1:0]=2b10 | Same AXI ID for CSR order',
        },
        {
          index: 5,
          id: 'hbf-axi-slot-5',
          label: 'R Resp (Data Valid)',
          hex: 'STS:0x0',
          state: 'completed',
          meta: 'RUSER[5:2]=0x0 | 512b RDATA + RLAST',
        },
        {
          index: 6,
          id: 'hbf-axi-slot-6',
          label: 'Free Credit Slot',
          hex: 'CRED:OK',
          state: 'free',
          meta: 'Available link-layer FIFO credit advertised in Flit',
        },
        {
          index: 7,
          id: 'hbf-axi-slot-7',
          label: 'Free Credit Slot',
          hex: 'CRED:OK',
          state: 'free',
          meta: 'Available link-layer FIFO credit advertised in Flit',
        },
      ],
    },
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 5.2.1-5.2.4.10, Tables 8-11 (pp.38-56); Section 6 (p.78)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'ARUSER / AWUSER [1:0]',
            bits: '[1:0]',
            description: 'Cmd_packet_type: 2b00=Flash IO CMD, 2b01=Scratchpad IO CMD, 2b10=CSR/ADMIN, 2b11=Reserved.',
          },
          {
            name: 'ARUSER [2] & [8:6]',
            bits: '[2], [8:6]',
            description: 'ARUSER[2]: 0=Regular Read, 1=Batch Read (immediate schedule). ARUSER[8:6]: Read Retry Stage.',
          },
          {
            name: 'CSR/ADMIN Opcodes (Table 9)',
            bits: 'ADDR[7:0]',
            description: '0x01 Set Feature (AW), 0x02 Get Feature (AR), 0x03 Secure Erase (AW), 0x04 Get Log Page (AR), 0x07 BIST (AW), 0x08 Zone Remap (AW), 0x09 Read UCIe Errors (AR), 0x0A Reduced Capacity (AR), 0x20 Reg R/W (AR/AW).',
          },
          {
            name: 'AXI Interface Widths (Tables 10-11)',
            value: 'ADDR=36b, DATA=512b, ID=14b, LEN=8b, USER=9b',
            description: 'HBF AoU Profile adds 8b SYNC, 9b USER, 14b ID, Sync msg, and Error msg.',
          },
        ],
        notes:
          'Virtual AXI ports (1, 2, or 4 per UCIe channel; up to 16 virtual interfaces per Speed Grade 2/3 channel) share fixed UCIe channel capacity interleaved at multiples of 64B.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Section 4.2 (p.16), Section 5.2 (pp.38-56), Section 6 (p.78)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.2 (pp.38-56) & Section 6 (p.78)',
  },
  {
    id: 'hbf-base-die-ctrl',
    name: 'HBF Base Die Controller & Address Mapper',
    shortLabel: 'Base Die Ctrl',
    category: 'memory-controller',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'hbf-base-die',
    zoneColor: '#0891B2',
    iconType: 'network',
    summary:
      'Translates host global -> local UCIe channel address (4b bank, 2b die) and schedules read-optimized Core Die accesses.',
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'Address Decode', value: 'DLU = Addr >> 6 (4b Bnk, 2b Die)' },
      { label: 'Transfer Sizes', value: '64B–4 KiB Read · 4 KiB Write' },
      { label: 'Wear Leveling', value: 'Host Zone Remap (0x08 · 0 GC)' },
      { label: 'Queue Depth', value: 'Up to 16K Cmds (BUCC.MOCS)' },
    ],
    deepDetails:
      'Processes decoded AXI Flash IO, Scratchpad, and CSR/ADMIN commands, translating each UCIe local channel address into Core Die physical coordinates: Device Logical Unit = Local Addr >> 6 (4 KiB granularity), with the lowest 4 bits encoding the Bank number (16 banks/die) and the next 2 bits encoding the Die number (4 dies per group / 16 dies total). Maintains 2x 4 KiB Cache Buffers per Bank (BUCCAP.NCBB=0x01) to serve cache-hit reads immediately, enforces 64B read-after-write coherency during mixed workloads, accumulates full 4 KiB sequential writes before Core Die program (auto-erasing on page-0 WL-0 Str-0), executes ECC encode/decode + host-driven or Base-Die read retry, tracks per-block read counts and PECs, and executes Host-Controlled Zone Remapping (Opcode 0x08) with zero background Garbage Collection.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'HBF Local Address Decode & Zone Remap Table',
      subtitle: 'Device Logical Unit = Local Addr >> 6 (4b Bank, 2b Die) | Zone Remap (Opcode 0x08, Zero GC)',
      sourceColumnLabel: 'Local Addr / Zone',
      targetColumnLabel: 'Core Die / Bank / Block',
      metaColumnLabel: 'Cache / PEC / Action',
      entries: [
        {
          id: 'hbf-map-entry-0',
          sourceKey: 'LA 0x0000_0000 (Zone 0)',
          sourceHex: 'DLU:0x00',
          targetValue: 'Die 0 / Bank 0 / Blk 0x004',
          targetHex: 'B:0 D:0',
          meta: '2x 4KiB Cache Hit | PEC 142',
          status: 'hit',
        },
        {
          id: 'hbf-map-entry-1',
          sourceKey: 'LA 0x0000_0040 (Zone 0)',
          sourceHex: 'DLU:0x01',
          targetValue: 'Die 0 / Bank 1 / Blk 0x004',
          targetHex: 'B:1 D:0',
          meta: '4KiB Bank Striped Read | PEC 140',
          status: 'valid',
        },
        {
          id: 'hbf-map-entry-2',
          sourceKey: 'LA 0x0000_0400 (Zone 1)',
          sourceHex: 'DLU:0x10',
          targetValue: 'Die 1 / Bank 0 / Blk 0x012',
          targetHex: 'B:0 D:1',
          meta: '4KiB Write Accumulating | Pending',
          status: 'pending',
        },
        {
          id: 'hbf-map-entry-3',
          sourceKey: 'Zone 2 (Hot -> Swap)',
          sourceHex: 'ZID:0x02',
          targetValue: 'Die 4 / Bank 2 / Blk 0x1A0',
          targetHex: 'SWAPPED',
          meta: 'PEC 8,940 <-> Cold Zone 14 (PEC 112)',
          status: 'remapped',
        },
        {
          id: 'hbf-map-entry-4',
          sourceKey: 'Zone 14 (Cold -> Swap)',
          sourceHex: 'ZID:0x0E',
          targetValue: 'Die 2 / Bank 2 / Blk 0x038',
          targetHex: 'SWAPPED',
          meta: 'Host must rewrite data after 0x08',
          status: 'remapped',
        },
        {
          id: 'hbf-map-entry-5',
          sourceKey: 'LA 0x0C80_E000 (Retired)',
          sourceHex: 'BLK:0x32E',
          targetValue: 'Die 12 / Bank 14 / Retired',
          targetHex: 'BAD:0x0A',
          meta: 'Bitmap bit=1 -> RUSER 0x1 Invalid Addr',
          status: 'invalidated',
        },
      ],
    },
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.6, 5.2.4.6, 5.3, 5.4, 5.7 & 11.4 (pp.22-24, 48-49, 56-63, 117-118)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Local Address Decode (Sec 4.6)',
            bits: '[3:0] Bank, [5:4] Die',
            description: 'Device Logical Unit (4 KiB) = HBF UCIe local channel address >> 6.',
          },
          {
            name: 'Zone Remapping Command (Opcode 0x08)',
            bits: 'AWADDR[15:8]=0x00 Swap',
            value: 'WDATA[511:0] up to 16 Source/Dest pairs',
            description: 'Valid when BUCC.WLS=10b. Swaps Hot Zone (High PEC) and Cold Zone (Low PEC) physical mapping without copying user data (zero GC).',
          },
          {
            name: 'Read Error Status (Table 12, RUSER[5:2])',
            bits: 'RUSER[5:2] / RUSER[8:6]',
            description: '0x1 Invalid Addr, 0x2 Temp Restricted, 0x3 Invalid User, 0x4 UECC Refresh, 0x5 CECC Refresh, 0x6 UECC Read Retry, 0x7 ErasePage, 0x8 Mark Unusable, 0x9 Die Temp Block, 0xA Pending Write.',
          },
          {
            name: 'Write Error Status (Table 13, BUSER[5:2])',
            bits: 'BUSER[5:2] / BUSER[8:6]',
            description: '0x1 Invalid Addr, 0x2 Overlap Addr, 0x3 Invalid User, 0x4 Max Pending 4KiB Limit, 0x5 4KiB Accum Timeout, 0x6 Write Order Violation, 0x7 Program Fail (Replay from page-0), 0x8 Mark Unusable, 0x9 Die Temp Block.',
          },
        ],
        notes:
          'Page-0 calculation on Program Fail / Refresh (Sec 5.7): L1 = QUOTIENT(A1, R4), B1 = QUOTIENT(L1, R1*R2*R3), Bank_Num = Remainder(Remainder(L1, R1*R2*R3), R1*R2), L2 = B1*R1*R2*R3 + Bank_Num.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.6, 5.2.4.6, 5.3-5.7 & 11.4 (pp.22-24, 48-49, 56-63, 117-118)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.4, 4.6, 5.3-5.7 & 11.4 (pp.18-24, 56-63, 117)',
  },
  {
    id: 'hbf-scratchpad-sram',
    name: 'HBF Per-Channel Scratchpad SRAM',
    shortLabel: 'Scratchpad SRAM',
    category: 'sram-buffer',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'hbf-base-die',
    zoneColor: '#059669',
    iconType: 'memory-stick',
    summary:
      'Optional L3-cache-latency volatile SRAM per UCIe channel prioritized for LLM intermediate activations and layer buffers.',
    visualArchetype: 'dram-dimm',
    specs: [
      { label: 'Access Latency', value: 'L3-Cache Class Volatile SRAM' },
      { label: 'Granularity', value: '64B R/W (USER[1:0]=2b01)' },
      { label: 'MMIO Aperture', value: 'SMEMSA (0x1C) + SMEMSZ (0x24)' },
      { label: 'Target Workload', value: 'LLM Activations & Layer Buf' },
    ],
    deepDetails:
      'Optional per-channel volatile SRAM inside the Base Die, discovered via BUCCAP.SMEMS (bit 4), SMEMSA (MMIO 0x001C, 64B-aligned start address), and SMEMSZ (MMIO 0x0024, per-AXI-port size in 64B multiples). Accessed via AXI ARUSER[1:0]=2b01 / AWUSER[1:0]=2b01 (Scratchpad IO CMD) at 64B granularity without requiring 4 KiB NAND page alignment. Scratchpad reads/writes are serviced at highest priority with L3-cache-order latency and full UCIe channel bandwidth. Contents remain valid until power cycle (or Secure Erase with Capacity Type 11b), and host software manages all contents and validity.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'Per-Channel Scratchpad SRAM Map (16 UCIe Channels)',
      subtitle: '64B-Granular Volatile SRAM (ARUSER/AWUSER[1:0]=2b01, L3-Cache Latency)',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'active-rw', label: 'LLM Activation R/W', color: '#059669' },
        { state: 'kv-scratch', label: 'Layer Buffer', color: '#2563EB' },
        { state: 'ready', label: 'Free (64B Granular)', color: '#64748B' },
        { state: 'reserved', label: 'Boundary / Range End', color: '#D97706' },
      ],
      cells: buildSramChannelCells(),
    },
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.1 (p.16); Section 5.3.3 & 5.4.2 (pp.57-58); Section 5.9.2.7-8 (pp.73-74); Section 11.3 (p.116)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'SMEMSA',
            offset: '0x001C',
            bits: '[63:6]',
            size: '8B',
            access: 'RO',
            description: '58 MSBs of 64-bit Scratchpad Memory Start Address (64B-aligned).',
          },
          {
            name: 'SMEMSZ',
            offset: '0x0024',
            bits: '[127:0] (4x 32b)',
            size: '16B',
            access: 'RO',
            description: 'SMEMSZA1..SMEMSZA4: per-AXI-channel scratchpad capacity in multiples of 64B.',
          },
          {
            name: 'Scratchpad IO Command',
            bits: 'ARUSER/AWUSER[1:0]=2b01',
            description: 'High-priority 64B-granular R/W; batch read hint is ignored.',
          },
        ],
        notes:
          'Volatile SRAM loses contents on power cycle and can be erased independently via Secure Erase (Opcode 0x03, CT=11b).',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.3.3, 5.4.2, 5.9.2.7-5.9.2.8 & 11.3 (pp.57-58, 73-74, 116)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.3.3, 5.4.2 & 11.3 (pp.57-58, 116)',
  },
  {
    id: 'hbf-config-registers',
    name: 'HBF MMIO Configuration & Error Status Registers',
    shortLabel: 'MMIO Config/Status',
    category: 'register-space',
    planeTags: ['control-admin', 'oob-management', 'mutation-fault'],
    parentId: 'hbf-base-die',
    zoneColor: '#0891B2',
    iconType: 'sliders',
    summary:
      'Device config, voltage format, thermal throttling, zone remapping tables, and HBF-to-Host error status registers.',
    physicalAnchorIds: ['hbf-base-die'],
    visualArchetype: 'register-bank',
    specs: [
      { label: 'Register Banks', value: 'Always-On 0x000 + MMIO 0x000' },
      { label: 'Access Paths', value: 'UCIe Sideband & AXI Op 0x20' },
      { label: 'Thermal Control', value: 'TMON / TTTEMP + CATTRIP' },
      { label: 'Endurance CSRs', value: 'MAXPEC · AVGPEC · REDCAP' },
    ],
    deepDetails:
      'Each UCIe channel exposes Protocol-Specific Always-On Configuration Registers (Table 15: ID 0x0000, STS 0x0004, RID 0x0008, MADDR 0x0010, PWR 0x0018, UCONFIG 0x0058, CAP 0x0098, VPR 0x0200) and Protocol-Specific MMIO Registers (Table 16: BUCCAP 0x0000, VS 0x0008, BUCC 0x000C, BUCSTS 0x0010, BUCR 0x0014, TMON 0x0018, SMEMSA/Z 0x001C-0x0033, FIOSA/Z 0x0034-0x004B, SMSZ 0x004C, VSTSZ 0x0054, ESZ 0x005C, ENC 0x0064, TMR 0x0100, LOCKOUT 0x0140, MAXPEC 0x0144, AVGPEC 0x0148, REDCAP 0x014C, TTTEMP 0x0150). Accessible both via UCIe Sideband packets and via Mainband AXI Register Read/Write commands (Opcode 0x20, ARUSER[2]/AWUSER[2]: 0=Always-On, 1=MMIO).',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'BUCC – Base Die UCIe Channel Configuration (MMIO 0x000C)',
      subtitle: 'Channel Enable, Wear-Leveling Policy (WLS), Speed Grade (SSG), & Max Outstanding (MOCS)',
      bitWidth: 32,
      fields: [
        {
          id: 'hbf-bucc-rsvd1',
          name: 'RSVD',
          msb: 31,
          lsb: 28,
          valueHex: '0x0',
          description: 'Reserved (RO).',
        },
        {
          id: 'hbf-bucc-mocs',
          name: 'MOCS',
          msb: 27,
          lsb: 24,
          valueHex: '0xA',
          valueBin: '1010',
          description: 'Maximum Outstanding Commands Selected: 0x00=1, 0x07=256, 0x08=512, 0x09=1024, 0x0A=2048, 0x0B=4096, 0x0C=8192, 0x0D=16384.',
        },
        {
          id: 'hbf-bucc-ssg',
          name: 'SSG',
          msb: 23,
          lsb: 16,
          valueHex: '0x04',
          valueBin: '00000100',
          description: 'Selected Speed Grade: Bit[16]=SG1 (8 GT/s), Bit[17]=SG2 (16 GT/s), Bit[18]=SG3 (32 GT/s).',
        },
        {
          id: 'hbf-bucc-rsvd0',
          name: 'RSVD',
          msb: 15,
          lsb: 8,
          valueHex: '0x00',
          description: 'Reserved (RO).',
        },
        {
          id: 'hbf-bucc-wls',
          name: 'WLS',
          msb: 7,
          lsb: 6,
          valueHex: '0x2',
          valueBin: '10',
          description: 'Wear Leveling Selected: 01b=Base Die-driven automatic wear leveling, 10b=Host-controlled wear leveling (enables Opcode 0x08 Zone Remapping).',
          enumOptions: [
            { label: '01b Base-Die Auto WL', value: '01b', hex: '0x1', notes: 'Automatic internal wear leveling' },
            { label: '10b Host Zone Remap', value: '10b', hex: '0x2', notes: 'Enables Opcode 0x08 Zone Remap' },
          ],
        },
        {
          id: 'hbf-bucc-rsvd-low',
          name: 'RSVD',
          msb: 5,
          lsb: 1,
          valueHex: '0x00',
          description: 'Reserved (bits [3:1] RO 0x0; bits [5:4] unallocated in v0.7.0).',
        },
        {
          id: 'hbf-bucc-en',
          name: 'EN',
          msb: 0,
          lsb: 0,
          valueHex: '0x1',
          valueBin: '1',
          description: 'Channel Enable: 1=Base Die UCIe Channel accepts IO commands; 0=IO commands rejected.',
        },
      ],
    },
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 5.9.1 & 5.9.2, Tables 15-16 (pp.65-77); Section 9.2 (pp.106-108)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'BUCCAP / BUCC / BUCSTS / BUCR',
            offset: '0x0000 - 0x0017',
            size: '8B / 4B / 4B / 4B',
            access: 'RO / RW',
            description: 'Channel Capabilities (NCDU, NCBB, MOCS, TO, SSG, BCS, WLS, SECS, SMEMS), Configuration (EN, WLS, SSG, MOCS), Status (RDY, BUCFS, SHST), and Reset (write 0x484246 "HBF" + UCRST[1:0]).',
          },
          {
            name: 'TMON & TTTEMP',
            offset: '0x0018 & 0x0150',
            bits: 'TMON[1]=LTMS, [0]=CES; TTTEMP[23:0]',
            access: 'RW',
            description: 'Light Throttling / sticky CATTRIP Event Status and programmable RTT/LTT/STT thresholds (60 C + val*0.5 C).',
          },
          {
            name: 'MAXPEC / AVGPEC / REDCAP',
            offset: '0x0144 - 0x014F',
            size: '4B each',
            access: 'RO',
            description: 'Max and channel-average Program/Erase cycles plus REDCAP[0] reduced-capacity indicator.',
          },
          {
            name: 'LOCKOUT',
            offset: '0x0140',
            size: '4B',
            access: 'RO',
            description: 'IEEE 1500 / DA lockout control (ENABLE in Mission Mode to block unintended test access).',
          },
        ],
        notes:
          'When STT temperature threshold is exceeded, CATTRIP drives HIGH, TMON.CES latches sticky, and the Base Die deasserts AXI Ready after draining/completing in-flight commands (status 0x9).',
        sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.9 (pp.65-77) & Section 9.2 (pp.106-108)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.9, Tables 15-16 (pp.65-77)',
  },
  {
    id: 'hbf-debug-test-ports',
    name: 'HBF DA Port, IEEE 1149.1 & IEEE 1500 Test Ports',
    shortLabel: 'IEEE 1500 / DA / JTAG',
    category: 'debug-interface',
    planeTags: ['oob-management', 'control-admin', 'mutation-fault'],
    parentId: 'hbf-base-die',
    zoneColor: '#D97706',
    iconType: 'terminal',
    summary:
      'Direct Access (DA) out-of-band register port, JTAG, and IEEE 1500 test port for FW download and SW BIST.',
    visualArchetype: 'bmc-module',
    specs: [
      { label: 'IEEE 1500 Port', value: '100 MHz · 14b WIR · WSO[15:0]' },
      { label: 'Direct Access', value: 'DA[39:0] @ 30 MHz Core Bypass' },
      { label: 'Maintenance Ops', value: '0x30–0x32 Signed FW · 0x33 BIST' },
      { label: 'Mission Lockout', value: 'LOCKOUT (0x0140) Enforced' },
    ],
    deepDetails:
      'Integrates three mutually gated test & debug ports (Table 25 & Table 31): (1) Direct Access (DA[39:0]) 30 MHz port bypassing the Base Die Controller for physical Core NAND / PHY defect isolation (DA[12]=1 & LOCKOUT=DISABLE); (2) IEEE 1149.1 (JTAG) external debugger port for firmware debug; and (3) IEEE 1500 100 MHz internal xPU-connected port (H_WRST_n, H_WRCK, H_SelectWIR, H_ShiftWR, H_CaptureWR, H_UpdateWR, H_WSI, H_WSO[15:0], plus H_RM[1:0] redundant WSO lanes) driven by a 14-bit WIR[13:0] (WIR[13:8] selects single channel, channel group, or 0x3F broadcast; WIR[7:0] opcode) for TSV self-repair (0x19/0x1A/0x1B), Config/MMIO register R/W (0x20-0x23), Firmware Download (0x30-0x32 with ECDSA/RSA signature & CRC check), and SW-Based BIST (0x33/0x35/0x36).',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'HBF IEEE 1500 14-bit Wrapper Instruction Register (WIR[13:0])',
      subtitle: 'Single/Multi/Broadcast Channel Selector (WIR[13:8]) + Instruction Opcode (WIR[7:0])',
      bitWidth: 14,
      fields: [
        {
          id: 'hbf-wir-mode',
          name: 'MODE_SEL',
          msb: 13,
          lsb: 13,
          valueHex: '0x1',
          valueBin: '1',
          description: 'WIR[13]: 0=Single Channel Selection (WIR[11:8] = ch 0..15), 1=Multi/All Channels Selection.',
        },
        {
          id: 'hbf-wir-group',
          name: 'GRP_MODE',
          msb: 12,
          lsb: 12,
          valueHex: '0x1',
          valueBin: '1',
          description: 'WIR[12]: 1 when Multi-Channel (0x8-0xD) or All-Channel Broadcast (0xF) is selected.',
        },
        {
          id: 'hbf-wir-chsel',
          name: 'CH_OR_GRP',
          msb: 11,
          lsb: 8,
          valueHex: '0xF',
          valueBin: '1111',
          description: 'WIR[11:8]: 0x0-0xF single channel (when WIR[13]=0); 0x8/0x9 half, 0xA-0xD quadrant, 0xF all 16 channels (WIR[13:8]=0x3F).',
        },
        {
          id: 'hbf-wir-opcode',
          name: 'WIR_OPCODE',
          msb: 7,
          lsb: 0,
          valueHex: '0x33',
          valueBin: '00110011',
          description: 'IEEE 1500 Opcode: 0x00 BYPASS, 0x05 HBF_RESET, 0x1A SELF_REP, 0x30 FW_DOWNLOAD_START, 0x31 FW_DOWNLOAD_DATA, 0x32 FW_DOWNLOAD_COMMIT, 0x33 SW_BIST_EXECUTE, 0x35 GET_RESULT, 0x36 GET_STATUS.',
          enumOptions: [
            { label: '0x30 FW_DOWNLOAD_START', value: '0x30', hex: '0x30', notes: '36-bit WDR target address' },
            { label: '0x31 FW_DOWNLOAD_DATA', value: '0x31', hex: '0x31', notes: 'MPS-aligned firmware payload' },
            { label: '0x32 FW_DOWNLOAD_COMMIT', value: '0x32', hex: '0x32', notes: 'ECDSA/RSA + CRC verify -> NVM' },
            { label: '0x33 SW_BIST_EXECUTE', value: '0x33', hex: '0x33', notes: 'Run SW BIST -> poll 0x36/0x35' },
            { label: '0x1A SELF_REP', value: '0x1A', hex: '0x1A', notes: 'Self-repair internal TSVs' },
          ],
        },
      ],
    },
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.5.2-4.5.3 (pp.20-22); Section 8.1-8.9, Tables 25-32 (pp.86-105)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'IEEE 1500 Port Signals (Table 7)',
            bits: '100 MHz, H_WSO[15:0], H_RM[1:0]',
            description: 'H_WRST_n, H_WRCK, H_SelectWIR, H_ShiftWR, H_CaptureWR, H_UpdateWR, H_WSI, H_WSO[15:0], redundant H_RM[1:0].',
          },
          {
            name: 'Direct Access (DA[39:0]) Port (Table 26)',
            bits: 'DA[19:12] P2P (8), DA[39:20],DA[11:0] Multi-Drop (32)',
            description: '30 MHz out-of-band Core NAND/PHY access bypassing Base Die Controller when DA[12]=1 and LOCKOUT=DISABLE.',
          },
          {
            name: 'FW Download & SW BIST (Sec 8.8-8.9)',
            value: 'Opcodes 0x30/0x31/0x32 & 0x33/0x35/0x36',
            description: 'Segmented MPS-aligned binary upload with ECDSA/RSA signature & CRC-16/32 verification; SW BIST polls GET_STATUS (0x36) and reads GET_RESULT (0x35).',
          },
        ],
        notes:
          'Mission Mode enforces WRST_N=LOW, DA[12]=LOW, and LOCKOUT=ENABLE; UCIe clocks should be stopped prior to entering IEEE 1500 or DA mode.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.5.2-4.5.3 & 8.1-8.9, Tables 25-32 (pp.20-22, 86-105)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Section 8, Tables 25-32 (pp.86-105)',
  },
  {
    id: 'hbf-tsv-channel-fabric',
    name: 'HBF TSV Inter-Die Channel & Repair Fabric',
    shortLabel: 'TSV Channel Fabric',
    category: 'interconnect-tsv',
    planeTags: ['in-band-data', 'oob-management', 'mutation-fault'],
    parentId: 'hbf-cube-device',
    zoneColor: '#4F46E5',
    iconType: 'git-branch',
    summary:
      'Through-Silicon Via vertical interconnect with redundant WSO/TSV repair lanes linking Base Die to Core Die stack.',
    visualArchetype: 'switch-fabric',
    specs: [
      { label: 'Vertical Fabric', value: '16 Isolated TSV Channel Buses' },
      { label: 'Aggregate BW', value: '3072 GB/s Base <-> Core Stack' },
      { label: 'TSV Self-Repair', value: 'WIR 0x19 CAP · 0x1A SELF_REP' },
      { label: 'WSO Redundancy', value: 'H_RM[1:0] Lane Remap (0x12/13)' },
    ],
    deepDetails:
      'Vertical Through-Silicon Via (TSV) bus routing command, address, clock, and data signals between the CMOS Base Die and the 16 stacked Core NAND dies across 16 isolated channel domains. Supports built-in failure detection and redundancy remapping controlled by the Base Die Controller and IEEE 1500 test instructions: HS_REP_CAP (0x19) queries Core TSV repair source availability, SELF_REP (0x1A) triggers internal TSV self-repair, SELF_REP_RESULTS (0x1B) reads repair outcome, and SOFT_LANE_REPAIR (0x12) / HARD_LANE_REPAIR (0x13) remap damaged WSO lanes onto H_RM[1:0].',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'TSV Vertical Channel & Redundancy Repair Map (16 Channels)',
      subtitle: 'Base-to-Core TSV Bundles | HS_REP_CAP (0x19), SELF_REP (0x1A), H_RM[1:0] WSO Repair',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'active', label: 'Nominal TSV Link', color: '#4F46E5' },
        { state: 'repaired', label: 'Redundant TSV Mapped', color: '#D97706' },
        { state: 'spare', label: 'Spare Repair Available', color: '#059669' },
        { state: 'fault', label: 'Unrecoverable TSV Fault', color: '#E11D48' },
      ],
      cells: buildTsvChannelCells(),
    },
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.1, 4.3, 4.4 & 4.5.3 (pp.15-22); Section 8.7, Table 32 (pp.99-100)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'HS_REP_CAP',
            offset: 'WIR 0x19',
            access: 'RO',
            description: 'Returns whether Core NAND dies have available TSV repair resources.',
          },
          {
            name: 'SELF_REP / SELF_REP_RESULTS',
            offset: 'WIR 0x1A / 0x1B',
            access: 'R/W / R',
            description: 'Executes internal Base-to-Core TSV self-repair and returns repair pass/fail map.',
          },
          {
            name: 'SOFT_LANE_REPAIR / HARD_LANE_REPAIR',
            offset: 'WIR 0x12 / 0x13',
            bits: 'H_RM[1:0]',
            description: 'Remaps damaged IEEE 1500 H_WSO[15:0] lanes to redundant H_RM[1:0] microbumps.',
          },
        ],
        notes:
          'TSV channels maintain strict physical isolation between the 16 host channels; power bumps require external TVS ESD protection on interposer/PCB (Sec 9.3).',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.1-4.5.3 & Table 32 (pp.15-22, 99-100)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.1, 4.3, 4.4 & Table 32 (pp.15-19, 99-100)',
  },
  {
    id: 'hbf-core-nand-stack',
    name: 'HBF Core Die Stack (16 Independent NAND Dies)',
    shortLabel: 'Core NAND Stack',
    category: 'nand-stack',
    planeTags: ['in-band-data', 'oob-management', 'mutation-fault'],
    parentId: 'hbf-cube-device',
    zoneColor: '#7C3AED',
    iconType: 'boxes',
    summary:
      'Vertical stack of 16 high-speed NAND dies partitioned into 16 independent host channels.',
    visualArchetype: 'hbf-cube',
    specs: [
      { label: 'Stack Height', value: '16 High-Speed NAND Dies (SG3)' },
      { label: 'Cube Density', value: '512 GiB (32 GiB / Channel)' },
      { label: 'Reliability', value: 'UBER 1e-16 · 24h @ 85°C Ret' },
      { label: 'Thermal / Vmon', value: '0–105°C Tj · Vmon <= 12V' },
    ],
    deepDetails:
      'The HBF Core Die stack comprises up to 16 high-speed NAND flash dies stacked vertically above the CMOS Base Die (Speed Grade 1 supports up to 8 dies Die-0..Die-7; Speed Grades 2 & 3 support up to 16 dies, 512 GiB cube density). Dies are partitioned across the 16 independent host UCIe channels so each channel accesses its own discrete pool of NAND capacity. Core dies incorporate temperature sensors read by firmware (reported via IEEE 1500 0x0F/0x15 and able to trigger CATTRIP), voltage monitoring test outputs (Vmon up to 12V for VPGM/VERA with Core-side ESD), and optional Power-on Erase obfuscation (Sec 12.1) and HBF Sanitize (Sec 12.2).',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.2-4.3, Table 3-4 (pp.16-18); Section 4.5.2 (pp.20-21); Section 12 (p.124)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Stack Height (Speed Grade 1 / 2 / 3)',
            value: 'Max 8 dies (SG1) / 16 dies (SG2, SG3)',
            description: 'BUCCAP.NCDU reports Core Dies per UCIe Channel as 2^0..2^4.',
          },
          {
            name: 'Total Cube Capacity',
            value: '512 GiB (16 dies, 16 banks/ch, 4096B pages)',
            description: 'Address space managed separately from HBM due to capacity asymmetry (Sec 11.1.2).',
          },
          {
            name: 'Core Die Sensors & Security',
            value: 'Vmon (<=12V), Tj (0-105 C), Optional Power-on Erase',
            description: 'Optional Power-on Erase obfuscates NAND data on power-up until rewritten.',
          },
        ],
        notes:
          'All Core Die reads/writes are mediated by the Base Die Controller over TSVs unless the Direct Access (DA) manufacturing/debug test port is explicitly enabled.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.2-4.5.2 (pp.16-21) & Section 12 (p.124)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.2-4.3, Tables 3-4 (pp.16-18)',
  },
  {
    id: 'hbf-nand-channel-bank',
    name: 'HBF Channel 16-Bank NAND Array (4 KiB Pages)',
    shortLabel: '16-Die x 16-Bank NAND',
    category: 'nand-array',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'hbf-core-nand-stack',
    zoneColor: '#7C3AED',
    iconType: 'grid-3x3',
    summary:
      '16 independent banks per channel (4096B pages); supports host-controlled zone remapping with zero background GC.',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'Bank Geometry', value: '16 Banks/Ch · 4096B Page' },
      { label: 'Erase Trigger', value: 'Auto-Erase on Page-0 WL0/Str0' },
      { label: 'LLM Interleave', value: '4 KiB × N × 16-Ch Parallel' },
      { label: 'Bad Block Map', value: '1024-Bit Bitmap (Opcode 0x0A)' },
    ],
    deepDetails:
      'Physical NAND array organized across 16 Core Dies and 16 independent Banks per channel with 4096-byte (4 KiB) page granularity. Reads operate at 64B-aligned granularity (64B to 4 KiB without crossing a 4 KiB page boundary), backed by 2x 4 KiB Base Die cache buffers per bank (BUCCAP.NCBB=0x01) and strict per-bank sense ordering. Writes must accumulate a full 4 KiB page consecutively within a NAND block (no skipping/jumping; page-0 WL-0 Str-0 triggers internal auto-erase). Maximum bandwidth is achieved by interleaving 4 KiB * N * 16 channels in parallel (e.g., QKV/Output/Gate-Up/Down LLM weights). Bad blocks and retired capacity are tracked in a 1024-entry Per-Block Bitmap queried via Reduced Capacity (Opcode 0x0A), and wear-leveling uses host-controlled Zone Remapping (Opcode 0x08) with zero internal Garbage Collection.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'HBF Core Die Array: 16 Dies × 16 Banks (4 KiB Pages)',
      subtitle: '512 GiB Cube Matrix | 2x 4 KiB Base Die Cache Buffers/Bank | Zero-GC Zone Remapping',
      columns: 16,
      rows: 16,
      legend: [
        { state: 'ready', label: 'Ready (4 KiB)', color: '#64748B' },
        { state: 'cached', label: 'Base Die Cache Hit', color: '#059669' },
        { state: 'sensing', label: 'Sense Read (64B-4K)', color: '#2563EB' },
        { state: 'programming', label: '4K Program / Auto-Erase', color: '#0891B2' },
        { state: 'refresh', label: 'CECC Refresh Needed', color: '#D97706' },
        { state: 'retired', label: 'Retired Block (0x0A)', color: '#E11D48' },
      ],
      cells: buildNandDieBankCells(),
    },
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.1-4.2 (pp.15-16); Section 5.2.4.7, 5.3-5.4, 11.1-11.5 & 13 (pp.50-59, 112-129)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Page & Bank Geometry',
            value: '4096 B page, 16 banks/channel, 16 dies/cube',
            description: 'Host read burst: 64B-4 KiB (64B aligned, single page); Host write burst: 4 KiB aligned, sequential within block.',
          },
          {
            name: 'Per-Bank Cache Buffers (NCBB)',
            bits: 'BUCCAP[39:36]=0x01',
            value: '2 x 4 KiB buffers per bank',
            description: 'Read full first 4 KiB page before issuing a 3rd 4 KiB address that evicts buffer 1 (Sec 5.3.1 #7).',
          },
          {
            name: 'Reduced Capacity Bitmap (Opcode 0x0A)',
            bits: 'ARADDR[15:8]=0x00',
            value: '1 bit per NAND block',
            description: 'Bit=1 marks block unusable; Bit=0 usable. Host reads after power cycle/init to avoid retired blocks.',
          },
          {
            name: 'LLM Serving Interleave (Sec 13)',
            value: '4 KiB * N * 16 Channels',
            description: 'Splits QKV, Output, Gate-Up, and Down projection weights across all 16 UCIe channels and N parallel banks/planes.',
          },
        ],
        notes:
          'Periodic data refresh every 24-48 hours (or when Base Die reports CECC 0x5 / UECC 0x4 with Read Count > Max_Read_Threshold) maintains data integrity without background GC.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.1-4.2, 5.2.4.7, 5.3-5.4, 11.1-11.5 & 13 (pp.15-16, 50-59, 112-129)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.2, 5.3-5.4, 11.2-11.5 & 13 (pp.16, 56-59, 115-129)',
  },
];
