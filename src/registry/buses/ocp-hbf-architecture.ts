import type { BusLink } from '../../schema/atlas';

const SPEC_NAME = 'OCP High Bandwidth Flash (HBF) Specification v0.7.0';

export const buses: BusLink[] = [
  {
    id: 'bus-xpu-to-hbf-ucie',
    fromEntityId: 'host-cpu-core',
    toEntityId: 'hbf-ucie-phy-ctrl',
    plane: 'in-band-data',
    label: '16x 64-bit UCIe-A Host Channels @ 32 GT/s',
    protocolLayers: [
      'UCIe-A x64 Mainband PHY (32 GT/s, <2 mm Reach, 45 um Pitch)',
      'UCIe Die-to-Die (D2D) Adapter (RDI / FDI)',
      'UCIe 3.0 Streaming Protocol (Format 6 256B Latency-Optimized Flits)',
    ],
    interconnectType: 'UCIe-A 32 GT/s Die-to-Die',
    bandwidth: '3072 GB/s Eff',
    lanesOrWidth: '16 Host Channels',
    medium: 'die-interposer',
    summary:
      '16 independent, non-synchronous 64-bit full-duplex UCIe-A Advanced Package channels connecting the xPU compute die to the HBF Base Die (256 GB/s raw/ch, 4096 GB/s raw cube, 3072 GB/s effective BW).',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.2, Table 2 & 4 (p.16); Section 4.5.1, Table 5 (pp.19-20); Section 5.1 (pp.25-37)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'IM_DATA[63:0] / OM_DATA[63:0]',
            bits: '64 + 4 redundant lanes each dir',
            description: 'Full-duplex single-ended UCIe-A mainband data lanes paired with differential clocks, valid, and track.',
          },
          {
            name: 'Format 6 Streaming Flit',
            size: '256B Latency-Optimized w/ Optional Bytes',
            description: 'Carries per-128B CRC and link-layer FIFO credit updates across <=2 mm advanced package reach (BER 1e-15 @ >=16 GT/s).',
          },
        ],
        notes:
          'Each channel operates independently without cross-channel data access; Speed Grade 3 runs at 32 GT/s across 16 UCIe modules.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.2, 4.5.1 & 5.1.1-5.1.2 (pp.16, 19-20, 25-37)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.2, 4.5.1 & 5.1 (pp.16, 19-20, 25-37)',
  },
  {
    id: 'bus-hbf-ucie-to-axi',
    fromEntityId: 'hbf-ucie-phy-ctrl',
    toEntityId: 'hbf-axi-link-layer',
    plane: 'in-band-data',
    label: 'D2D Adapter -> Virtual AXI Link Layer (64B Interleave)',
    protocolLayers: [
      'UCIe D2D Adapter FDI Interface (256B Format 6 Flit)',
      'AoU v0.8 HBF Profile Link Layer (8b SYNC, FIFO Flow Control)',
      'Virtual AXI AR/AW/W/R/B Channels (1, 2, or 4 Ports/Ch)',
    ],
    interconnectType: 'Virtual AXI4 64B Interleave',
    bandwidth: '4096 GB/s Raw',
    lanesOrWidth: '16× AXI4 Channels',
    medium: 'on-die-crossbar',
    summary:
      'Unpacks Format 6 UCIe flits from the D2D Adapter FDI into up to 16 virtual AXI interfaces per channel with 64B-granularity address interleaving and 75% AXI link-layer efficiency.',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.2 (p.16); Section 4.6.1 (pp.23-24); Section 5.2.1-5.2.3 (pp.38-40); Section 6 (p.78)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'ALL / AMLL Adapter',
            bits: '512b DATA, 36b ADDR, 14b ID, 9b USER',
            description: 'Packs/unpacks AXI valid/ready and link-layer FIFO credits across 5 AXI channels (AR, AW, W, R, B).',
          },
          {
            name: '64B Interleave & 75% Efficiency',
            value: '256 GB/s raw -> 188-192 GB/s effective per SG3 channel',
            description: 'Host interleaves capacity evenly at multiples of 64B across 1, 2, or 4 virtual AXI ports per UCIe module.',
          },
        ],
        notes:
          'HBF AoU Profile extends AoU Basic Profile with Sync messages, 8-bit SYNC field, 9-bit USER, 14-bit ID, and Error messages.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.2, 4.6.1, 5.2.1-5.2.3 & 6 (pp.16, 23-24, 38-40, 78)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.2.1-5.2.3 & 6 (pp.38-40, 78)',
  },
  {
    id: 'bus-hbf-axi-to-basedie',
    fromEntityId: 'hbf-axi-link-layer',
    toEntityId: 'hbf-base-die-ctrl',
    plane: 'in-band-data',
    label: 'Global -> Local Channel Address Decode & Queue',
    protocolLayers: [
      'AXI Flash IO (ARUSER/AWUSER[1:0]=2b00) & CSR/ADMIN (2b10)',
      '64B Read / 4 KiB Write Accumulation Queue',
      'Local Address Mapper (DLU = Addr >> 6: 4b Bank, 2b Die)',
    ],
    interconnectType: 'Base Die AXI4 Command Crossbar',
    bandwidth: '3072 GB/s',
    lanesOrWidth: '16× 512-bit Channel Pipes',
    medium: 'on-die-crossbar',
    summary:
      'Delivers decoded AXI Flash IO and CSR/ADMIN commands into the Base Die Controller, translating host local addresses to 4b Bank / 2b Die coordinates and enforcing 64B RAW ordering.',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.6 (pp.22-23); Section 5.2.4 (pp.40-53); Section 5.3-5.4 (pp.56-59)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Flash IO Read / Write Path',
            bits: 'ARUSER[2] Batch Read; 4 KiB Write Accumulator',
            description: 'Reads accept 64B-4 KiB (64B aligned, single page); writes accumulate a full 4 KiB page within TMR timeout before Core Die program.',
          },
          {
            name: 'CSR/ADMIN Opcodes (0x01-0x20)',
            bits: 'ARADDR/AWADDR[7:0]',
            description: 'Routes Zone Remapping (0x08), Reduced Capacity (0x0A), Get Log Page (0x04), BIST (0x07), Secure Erase (0x03), and Reg R/W (0x20).',
          },
        ],
        notes:
          'Mixed read/write workloads enforce 64B-granularity ordering; reading an unaccumulated part of a pending 4 KiB write returns RUSER[5:2]=0xA.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.6, 5.2.4 & 5.3-5.4 (pp.22-23, 40-59)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.6, 5.2.4 & 5.3-5.4 (pp.22-23, 40-59)',
  },
  {
    id: 'bus-hbf-axi-to-sram',
    fromEntityId: 'hbf-axi-link-layer',
    toEntityId: 'hbf-scratchpad-sram',
    plane: 'in-band-data',
    label: 'High-Priority L3-Latency Scratchpad SRAM R/W',
    protocolLayers: [
      'AXI Scratchpad IO CMD (ARUSER/AWUSER[1:0]=2b01)',
      '64B-Granular Volatile SRAM Access',
      'Priority Bypass Scheduler',
    ],
    interconnectType: 'L3-Latency Scratchpad SRAM Bus',
    bandwidth: '3072 GB/s Peak',
    lanesOrWidth: '16× 512-bit (64B Granular)',
    medium: 'on-die-crossbar',
    summary:
      'High-priority, 64B-granular path from the Virtual AXI Link Layer to per-channel Scratchpad SRAM (SMEMSA/SMEMSZ) delivering L3-cache-latency reads/writes for LLM activations.',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 5.3.3 & 5.4.2 (pp.57-58); Section 5.9.2.7-8 (pp.73-74); Section 11.3 (p.116)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'Scratchpad IO Command',
            bits: 'ARUSER[1:0]=2b01 / AWUSER[1:0]=2b01',
            description: 'Bypasses 4 KiB NAND page alignment; batch read hint is ignored; serviced immediately at full UCIe bandwidth.',
          },
          {
            name: 'SMEMSA / SMEMSZ Range',
            offset: '0x001C / 0x0024',
            description: 'Host-managed volatile address window valid until power cycle.',
          },
        ],
        notes:
          'Device Status bit 7 (SPR) indicates Scratchpad Ready; BUCCAP bit 4 (SMEMS) advertises hardware support.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.3.3, 5.4.2, 5.9.2.7-8 & 11.3 (pp.57-58, 73-74, 116)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.3.3, 5.4.2 & 11.3 (pp.57-58, 116)',
  },
  {
    id: 'bus-hbf-basedie-to-tsv',
    fromEntityId: 'hbf-base-die-ctrl',
    toEntityId: 'hbf-tsv-channel-fabric',
    plane: 'in-band-data',
    label: 'Base Die -> TSV Vertical Core Die Channel Bus',
    protocolLayers: [
      'NAND-Side Controller & ECC Engine',
      'TSV Redundancy & Repair Mapper',
      'Vertical Channel Bus (16 Isolated Channels)',
    ],
    interconnectType: '3D Silicon TSV Stack Array',
    bandwidth: '3072 GB/s',
    lanesOrWidth: '16-Die Vertical TSV',
    medium: 'die-interposer',
    summary:
      'Transfers 4 KiB ECC-protected page payloads and Core NAND commands from each Base Die channel controller onto the vertical TSV interconnect with active lane repair mapping.',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.3 & 4.4 (pp.17-19); Section 8.7 Table 32 (pp.99-100)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'TSV Redundancy Mapping',
            offset: 'WIR 0x19 / 0x1A / 0x1B',
            description: 'Base Die Controller manages TSV redundancy mapping across the Core-side interface (HS_REP_CAP / SELF_REP).',
          },
          {
            name: '4 KiB Page Scheduling',
            value: 'ECC + Read-Refresh Counter',
            description: 'Coordinates sense/program requests, power-on-reset NAND init, and read-count tracking per block.',
          },
        ],
        notes:
          'Strict channel isolation guarantees no TSV traffic crosses between the 16 independent host channels.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.3-4.4 & Table 32 (pp.17-19, 99-100)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.3-4.4 (pp.17-19)',
  },
  {
    id: 'bus-hbf-tsv-to-core',
    fromEntityId: 'hbf-tsv-channel-fabric',
    toEntityId: 'hbf-nand-channel-bank',
    plane: 'in-band-data',
    label: 'Per-Channel 16-Bank NAND Page Read/Program',
    protocolLayers: [
      'Through-Silicon Via (TSV) Inter-Die Vertical Link',
      'Core Die NAND-Side PHY',
      '16-Bank 4 KiB Page Sense / Auto-Erase Program',
    ],
    interconnectType: '3D Silicon TSV Bank Interconnect',
    bandwidth: '3072 GB/s',
    lanesOrWidth: '16-Die × 16-Bank TSV',
    medium: 'die-interposer',
    summary:
      'Routes vertical TSV transactions into the target Core Die and 16-bank NAND array at 4 KiB page granularity for parallel multi-bank reads and sequential block writes.',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 4.2, Table 3 (p.16); Section 4.3 (p.17); Section 5.3-5.4 (pp.56-59); Section 11.2 (pp.115-116)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Multi-Bank Interleaved Read/Program',
            value: '16 banks/channel, 4096B page',
            description: 'Strict per-bank sense ordering; parallel writes across banks on same die use matching page numbers (Sec 11.2.2).',
          },
          {
            name: 'Auto-Erase on Page-0',
            value: 'WL-0, Str-0 trigger',
            description: 'Receiving a page-0 write to a NAND block automatically triggers internal block erase prior to programming.',
          },
        ],
        notes:
          '2x 4 KiB Cache Buffers per bank in the Base Die absorb repeated reads while avoiding unnecessary Core Die sense operations.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.2-4.3, 5.3-5.4 & 11.2 (pp.16-17, 56-59, 115-116)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 4.2-4.3 & 5.3-5.4 (pp.16-17, 56-59)',
  },
  {
    id: 'bus-hbf-ucie-sb-to-cfg',
    fromEntityId: 'hbf-ucie-phy-ctrl',
    toEntityId: 'hbf-config-registers',
    plane: 'control-admin',
    label: 'UCIe Sideband & MMIO Config/Zone Remap Registers',
    protocolLayers: [
      'UCIe 800 MHz 1-bit Sideband (IS_DATA / OS_DATA)',
      'Mainband Register R/W (Opcode 0x20) & CSR/ADMIN',
      'Always-On Config (0x0000-0x03FF) & MMIO Registers (0x0000-0x02FF)',
    ],
    interconnectType: 'UCIe 800 MHz Sideband & CSR',
    bandwidth: '800 Mb/s / Ch',
    lanesOrWidth: '1+1b Sideband + AXI Op 0x20',
    medium: 'sideband-oob',
    summary:
      'Carries UCIe sideband register accesses (32b/64b CFG/MMIO packets, opcode 10011b HBF Vendor Specific) and mainband Opcode 0x20 CSR transactions to Always-On and MMIO configuration/status/error registers.',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 5.1.1.5 (pp.27-28); Section 5.2.4.8-9 (pp.51-53); Section 5.8-5.9 (pp.63-77)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Sideband Opcodes (Table 14)',
            bits: '5-bit Opcode, 3-bit srcid, 3-bit dstid',
            description: '00100b/00101b 32b CFG R/W, 00000b/00001b 32b Mem R/W, 01000b/01001b 64b Mem R/W, 10011b HBF Vendor Specific.',
          },
          {
            name: 'Register Address Selection',
            bits: 'addr[23:20]=0xF',
            description: 'Always-On Config uses addr[11:0]; MMIO-mapped uses addr[19:0]. Mainband Opcode 0x20 uses ARUSER/AWUSER[2].',
          },
        ],
        notes:
          'All Always-On configuration and MMIO protocol registers are shadowed in the adapter and accessible over both UCIe sideband and mainband.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.1.1.5, 5.2.4.8-9 & 5.8-5.9 (pp.27-28, 51-53, 63-77)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Sections 5.8-5.9 (pp.63-77)',
  },
  {
    id: 'bus-hbf-debug-to-cfg',
    fromEntityId: 'hbf-debug-test-ports',
    toEntityId: 'hbf-config-registers',
    plane: 'oob-management',
    label: 'DA / IEEE 1149.1 / IEEE 1500 Register & FW Download',
    protocolLayers: [
      'IEEE 1500 100 MHz Serial Port (14b WIR + WDR)',
      'Direct Access DA[39:0] 30 MHz Port & IEEE 1149.1 JTAG',
      'LOCKOUT (0x0140) & DA[12] Mode Gating',
    ],
    interconnectType: 'IEEE 1500 / DA[39:0] / JTAG',
    bandwidth: '100 MHz WIR / 30 MHz DA',
    lanesOrWidth: '16-Ch WSO + 40-Pin DA',
    medium: 'sideband-oob',
    summary:
      'Out-of-band test & maintenance bus enabling IEEE 1500 Config/MMIO R/W (0x20-0x23), signed Firmware Download (0x30-0x32), SW BIST (0x33/0x35/0x36), TSV Self-Repair (0x1A), and DA Core NAND debug when LOCKOUT allows.',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 5.9.2.16 (p.76); Section 8.3-8.9, Tables 25-32 (pp.86-105)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'IEEE 1500 Register & Maintenance Opcodes',
            bits: 'WIR[7:0]',
            description: '0x20-0x23 SET/GET Config & MMIO Register, 0x24 GET_DEVICE_INFORMATION, 0x30-0x32 FW Download, 0x33/0x35/0x36 SW BIST.',
          },
          {
            name: 'Mode Mutually-Exclusive Gating (Table 31)',
            bits: 'WRST_N, DA[12], LOCKOUT (0x0140)',
            description: 'IEEE 1500: WRST_N=HIGH, DA[12]=LOW, LOCKOUT=ENABLE. DA Mode: WRST_N=LOW, DA[12]=HIGH, LOCKOUT=DISABLE.',
          },
        ],
        notes:
          'Before entering IEEE 1500 or DA Mode, the host must disable the UCIe link and stop the UCIe clock to prevent bus contention.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Section 5.9.2.16 & Section 8.3-8.9 (pp.76, 86-105)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Section 8.3-8.9, Tables 25-32 (pp.86-105)',
  },
  {
    id: 'bus-hbf-cfg-to-basedie',
    fromEntityId: 'hbf-config-registers',
    toEntityId: 'hbf-base-die-ctrl',
    plane: 'control-admin',
    label: 'MMIO / Always-On Config, Wear-Level & Thermal Control Bus',
    protocolLayers: [
      'MMIO Control Registers (BUCC.EN/WLS/MOCS, TMR, TTTEMP, LOCKOUT)',
      'Status & Endurance Telemetry (BUCSTS, TMON, MAXPEC, AVGPEC, REDCAP)',
      'Base Die Firmware Config & Commit Control',
    ],
    interconnectType: 'Base Die APB / CSR Control Bus',
    bandwidth: '32/64-bit CSR',
    lanesOrWidth: '16-Ch Shadowed CSR Bank',
    medium: 'on-die-crossbar',
    summary:
      'Couples Always-On and MMIO configuration/status registers to the Base Die Controller to govern channel enable (BUCC.EN), wear-leveling mode (BUCC.WLS), 4 KiB accumulation timeout (TMR), thermal throttle/CATTRIP latching (TMON/TTTEMP), endurance counters (MAXPEC/AVGPEC/REDCAP), and IEEE 1500 firmware commit/BIST execution.',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 5.9, Tables 15-16 (pp.65-77); Section 8.8-8.9 (pp.101-105); Section 9.2 (pp.106-108)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'BUCC (0x000C) & BUCSTS (0x0010)',
            offset: 'MMIO 0x000C / 0x0010',
            bits: 'BUCC[0] EN, [7:6] WLS, [27:24] MOCS; BUCSTS[0] RDY',
            description:
              'Controls channel enablement, Base-Die Auto vs Host-Controlled wear leveling, and controller readiness.',
          },
          {
            name: 'TMON (0x0018), MAXPEC/AVGPEC/REDCAP (0x0144-0x014C) & TTTEMP (0x0150)',
            offset: 'MMIO 0x0018 / 0x0144–0x0150',
            description:
              'Links Base Die thermal monitor, CATTRIP sticky status, and per-channel PEC/bad-block state to host-readable CSRs.',
          },
        ],
        notes:
          'Registers shadowed across UCIe Sideband, mainband Opcode 0x20, and IEEE 1500 WIR 0x20-0x23 drive Base Die Controller behavior directly.',
        sourceCitation:
          'OCP HBF Specification v0.7.0, Section 5.9 Tables 15-16 (pp.65-77), Sections 8.8-8.9 (pp.101-105) & Section 9.2 (pp.106-108)',
      },
    ],
    sourceCitation:
      'OCP HBF Specification v0.7.0, Section 5.9 (pp.65-77), Sections 8.8-8.9 (pp.101-105) & Section 9.2 (pp.106-108)',
  },
  {
    id: 'bus-hbf-debug-da-to-nand',
    fromEntityId: 'hbf-debug-test-ports',
    toEntityId: 'hbf-nand-channel-bank',
    plane: 'oob-management',
    label: 'Direct Access DA[39:0] 30 MHz Core NAND / PHY Bypass',
    protocolLayers: [
      'Direct Access Port DA[39:0] @ 30 MHz',
      'DA[19:12] Point-to-Point + DA[39:20],DA[11:0] Multi-Drop',
      'Core NAND Cell Vt & PHY Fault Isolation Bypass',
    ],
    interconnectType: 'Direct Access DA[39:0] Bypass',
    bandwidth: '30 MHz Test Bus',
    lanesOrWidth: '40-Pin DA[39:0] (8 P2P + 32 MD)',
    medium: 'sideband-oob',
    summary:
      'Bypasses the Base Die Controller and firmware when WRST_N=LOW, DA[12]=HIGH, and LOCKOUT=DISABLE to give external testers direct 30 MHz access to the Core NAND dies/banks and PHY lanes for cell Vt and defect isolation.',
    specOverlays: [
      {
        specName: SPEC_NAME,
        sectionRef: 'Section 8.3 Table 26 (pp.87-89) & Section 8.6 Table 31 (pp.98-99)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'DA[39:0] Bypass Mode Gating',
            bits: 'WRST_N=0, DA[12]=1, LOCKOUT (0x0140)=DISABLE',
            description:
              'Directly probes Core NAND arrays and PHY lanes bypassing Base Die Controller logic while UCIe clocks are stopped.',
          },
        ],
        notes:
          'Passing DA tests when UCIe/IEEE 1500 fail isolates the defect to the Base Die Controller; failing DA tests isolates Core NAND or PHY.',
        sourceCitation: 'OCP HBF Specification v0.7.0, Section 8.3 Table 26 (pp.87-89) & Section 8.6 Table 31 (pp.98-99)',
      },
    ],
    sourceCitation: 'OCP HBF Specification v0.7.0, Section 8.3 Table 26 (pp.87-89) & Section 8.6 Table 31 (pp.98-99)',
  },
];
