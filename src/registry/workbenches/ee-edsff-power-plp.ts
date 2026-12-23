import type { EeBoardPowerPlpWorkbench } from '../../schema/atlas';

export const workbench: EeBoardPowerPlpWorkbench = {
  id: 'ee-edsff-power-plp',
  order: 4,
  kind: 'ee-board-power-plp',
  title: 'EDSFF Power Tree, Sideband Signals & Hardware PLP Hold-Up Lab',
  shortTitle: 'Physical & EE PLP',
  teamPersona: 'physical-ee',
  teamLabel: 'Physical / Board / EE',
  tagline:
    'Interactive 2.5D EDSFF E3.S/E1.S board power-tree, SFF-TA-1002/SFF-TA-1009 edge-finger sidebands (PERST#, REFCLK, CLKREQ#, PWRDIS, PWRBRK#, SMBus), 3.3Vaux OOB isolation, thermal throttling (WCTEMP 77°C / CCTEMP 85°C), and hardware PLP hold-up capacitor discharge simulator.',
  anchorEntityIds: [
    'pcie-edsff-connector',
    'ssd-pmic-plp-hw',
    'ocp-plp-capacitor-ctrl',
    'ocp-thermal-throttle-ctrl',
    'ocp-reliability-power-thermal',
    'pcie-phy-flit-64gt',
    'pcie-retimer-phy',
    'nvme-mi-endpoint',
    'host-bmc',
  ],
  relatedFlowIds: [
    'flow-ocp-plp-thermal-fw',
    'flow-nvme-mi-oob-health-tunnel',
    'flow-pcie6-flit-tlp-acknak',
    'flow-nvme-reset-shutdown-recovery',
  ],
  stackSyncRules: [
    {
      layerId: 'ssd-media',
      optionId: 'ocp-enterprise-tlc-plp',
      applyModeId: 'surprise-12v-plp',
      syncNote:
        'Enterprise OCP 3D TLC + Hardware PLP active: board populates boosted polymer tantalum hold-up capacitors (PLP-1..9, FID C6h 15-min check) and isolated 3.3Vaux OOB BMC management.',
    },
    {
      layerId: 'ssd-media',
      optionId: 'high-density-qlc-16k-iu',
      applyModeId: 'surprise-12v-plp',
      syncNote:
        'Enterprise 3D QLC 16 KiB IU + Hardware PLP active: hold-up capacitor array protects coarse L2P tables and acknowledged volatile write buffers across surprise 12V removal (PLP-1).',
    },
    {
      layerId: 'ssd-media',
      optionId: 'client-dramless-hmb-noplp',
      applyModeId: 'ps0-active-peak',
      syncNote:
        'Client DRAM-less HMB (No PLP) selected: discrete hold-up capacitor array and OCP FID C6h/C2h PLP telemetry are omitted; write durability relies on synchronous Flush/FUA commits.',
    },
  ],
  firstPrinciples: {
    problem:
      'High-speed datacenter NVMe SSDs buffer acknowledged host writes and volatile L2P mapping tables in DRAM while operating inside tight chassis power, hot-plug, and thermal envelopes.',
    physicalBottleneck:
      'Removing 12V mid-program corrupts in-flight NAND pages and loses volatile DRAM state, while 64.0 GT/s PAM4 SerDes and 15–70 W active loads create acute thermal and out-of-band survivability boundaries.',
    mechanism:
      'An EDSFF board partitions 12V main power (through hot-swap eFuse, multi-phase PMIC bucks, and a boosted polymer tantalum hold-up bank) from an isolated 3.3Vaux SMBus OOB island, governed by hardware sidebands (PERST#, PWRDIS, PWRBRK#, SMRST#).',
    specConstruct:
      'OCP DSSD v2.8 (PLP-1..9, SPLPI-13 FID C6h, SROWTM-13 FID C2h, DSSDPSS-1 FID C7h, PCM-1..3, PWR-6, TTHROTTLE-1..14, THRMS-1..3), PCIe 6.0 (Sec. 4.2.3, 5.5, 6.6.1, 6.24), and NVMe-MI 2.2 (Sec. 8.1 Fig. 168 & Sec. 8.3.4) codify exact rail, signal, and failure contracts.',
  },
  provenance: {
    status: 'normative-spec',
    requirementLevel: 'mandatory',
    specName:
      'OCP Datacenter NVMe SSD v2.8 / PCI Express Base 6.0 / NVMe-MI Rev. 2.2',
    sectionRef:
      'OCP Sec. 4.15.5, 4.15.13–16, 7.8, 9.2–9.4, 10.1–10.7, 11.3; PCIe 6.0 Sec. 4.2.3, 5.5, 6.6.1, 6.24; NVMe-MI 2.2 Sec. 8.1 & 8.3.4',
    sourceCitation:
      'OCP DSSD v2.8 FINAL (pp. 31–36, 184–186, 193–196, 225–226, 229–238, 245–246); PCIe Base Rev. 6.0 (Sec. 4.2.3, 5.5, 6.6.1, 6.24, 7.5.3); NVMe-MI Rev. 2.2 (Sec. 2.2 Fig. 16, Sec. 8.1 Fig. 168–169, Sec. 8.1.2, Sec. 8.2, Sec. 8.3.4)',
  },
  formFactorTitle:
    'EDSFF E3.S / E1.S (SFF-TA-1008 / SFF-TA-1006 / SFF-TA-1009 over SFF-TA-1002 1C/2C Edge)',
  powerRails: [
    {
      id: 'rail-12v-main',
      name: '12V Main Power Rail (Edge Blades → Hot-Swap eFuse)',
      nominalVolts: '12.0 V DC',
      domain: 'main-inband',
      powersSummary:
        'Primary backplane power blades feeding the hot-swap eFuse/inrush limiter, multi-phase PMIC buck converters, and PLP capacitor charger. Bounded by OCP PCM-1..3 (1 s MAP <= MP; peak <= 1.5x for <= 25 W, <= 37.5 W for 25–29 W, <= 1.3x for > 29 W), PWR-6 (<= 5 W automatic idle per EU Lot 9 without wake latency impact), PWR-7 (PCIe Slot Power Limit), and FID C7h DSSD Power States (1..127 W).',
      relatedEntityIds: [
        'pcie-edsff-connector',
        'ssd-pmic-plp-hw',
        'ocp-reliability-power-thermal',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef:
          'Sec. 4.15.15–16 (FID C7h), Sec. 10.2 (PCM-1..3), Sec. 10.3 (PWR-1..9), Sec. 10.5 (FFE1S-7), Sec. 10.7 (FFE3-2)',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 4.15.15–16 DSSDPSS-1/SDSSDPS-14 (pp. 195–196), Sec. 10.2 PCM-1..3 (p. 233), Sec. 10.3 PWR-1..9 (p. 234), Sec. 10.5 FFE1S-7 (p. 235), Sec. 10.7 FFE3-2 (p. 237)',
      },
    },
    {
      id: 'rail-3v3-aux',
      name: '3.3Vaux Standby Rail (Isolated OOB BMC Domain)',
      nominalVolts: '3.3 V DC (Aux)',
      domain: 'aux-oob',
      powersSummary:
        'Isolated auxiliary power island supplying 2-Wire SMBus/I2C OOB inventory and management when 12V main power is off (NVMe-MI 2.2 Fig. 168 Auxiliary Power Only: 2-Wire VPD A6h/A4h & 2-Wire Mux E8h Supported <= 1 s per Fig. 169; 2-Wire MCTP at 3Ah Optional with VPD Read mandatory if subset supported; PCIe MCTP Not Supported; M3P3APSR reported in 10 mW units in Fig. 175). Per OCP NVMe-MI-26, devices remain fully functional including SMBus NVMe-MI on main power even if 3.3Vaux is absent.',
      relatedEntityIds: ['pcie-edsff-connector', 'nvme-mi-endpoint', 'host-bmc'],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'conditional',
        specName:
          'NVM Express Management Interface Rev. 2.2 & OCP DSSD v2.8',
        sectionRef:
          'NVMe-MI 2.2 Sec. 8.1 Fig. 168–169, Fig. 175 (M3P3APSR), Fig. 194 (TWCAP.M2WAS), Sec. 8.2; OCP DSSD v2.8 Sec. 11.3 NVMe-MI-26',
        sourceCitation:
          'NVMe-MI Rev. 2.2, Sec. 2.2 Fig. 16, Sec. 8.1 Fig. 168–169, Fig. 175 Byte 18 (M3P3APSR), Fig. 194 Byte 04 (TWCAP.M2WAS), Sec. 8.2 & 8.3.4; OCP DSSD v2.8 FINAL, Sec. 10.5 FFE1S-7 (p. 235) & Sec. 11.3 NVMe-MI-26 (p. 245)',
      },
    },
    {
      id: 'rail-plp-holdup',
      name: 'Boosted Polymer Tantalum PLP Hold-Up Capacitor Bank',
      nominalVolts: '35.0 V Boost (Example)',
      domain: 'plp-holdup',
      powersSummary:
        'Illustrative discrete Polymer Tantalum / Niobium Oxide hold-up capacitor array (solid polymer electrolyte rated to 85°C, avoiding wet-electrolyte supercapacitor 70°C wear-out per Inside Solid State Drives 2e Sec. 8.5.2) charged from 12V. On sudden 12V UVLO, reverse-blocking FETs isolate the backplane and the bank discharges into the PMIC to complete Sudden Power-Off Recovery (SPOR) flush of dirty DRAM buffers and L2P deltas to persistent NAND (PLP-1..9).',
      relatedEntityIds: ['ssd-pmic-plp-hw', 'ocp-plp-capacitor-ctrl'],
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.) & OCP DSSD v2.8',
        sectionRef:
          'ISSD 2e Ch. 8 Sec. 8.5.2 Fig. 8.13 (Hold-Up Circuit & Tantalum vs. Supercapacitor); OCP DSSD v2.8 Sec. 7.8 PLP-1..9 (pp. 225–226)',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 8 Sec. 8.5.2 "The Power-Loss Issue" & Fig. 8.13; OCP DSSD v2.8 FINAL, Sec. 7.8 PLP-1..9 (pp. 225–226) & Sec. 4.8.6 SMART-19/24 (p. 34)',
        implementationNote:
          'Non-normative EE sizing example: the 35.0 V boost bus voltage, discrete capacitance count, and bidirectional boost/buck topology are vendor- and board-specific. OCP DSSD v2.8 mandates zero loss of acknowledged data/metadata (PLP-1) and true hold-up energy-margin measurement (PLP-6 / SMART-19) without mandating a specific boost voltage or capacitor chemistry.',
      },
    },
    {
      id: 'rail-vcore-soc',
      name: 'PMIC Buck 1 — Controller ASIC Core (VDD_CORE)',
      nominalVolts: '0.85 V DC (Example)',
      domain: 'internal-pmic',
      powersSummary:
        'Illustrative multi-phase synchronous buck rail supplying SSD controller embedded cores, AXI NoC, FTL hardware accelerators, LDPC ECC, AES-XTS crypto, and PCIe 6.0 64 GT/s PHY core logic. Remains regulated during hardware PLP discharge while host PCIe SerDes lanes are shed to conserve hold-up energy.',
      relatedEntityIds: [
        'ssd-pmic-plp-hw',
        'pcie-phy-flit-64gt',
        'ocp-thermal-throttle-ctrl',
      ],
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.) & Board EE Practice',
        sectionRef: 'ISSD 2e Ch. 8 Sec. 8.5.2 Fig. 8.13 (Voltage Regulation System)',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 8 Sec. 8.5.2 Fig. 8.13 (Voltage Regulation System → SSD Controller); OCP DSSD v2.8 FINAL, Sec. 9.3 TRPT-5 (p. 231, SoC & PMIC thermal sensing)',
        implementationNote:
          'Non-normative board EE example: exact SoC core rail voltage (typically 0.75 V–0.90 V by foundry process node), buck phase count, and DVFS steps are vendor microarchitecture choices not dictated by NVMe or OCP DSSD.',
      },
    },
    {
      id: 'rail-vdd-dram',
      name: 'PMIC Buck 2 — LPDDR5 DRAM & ONFI I/O (VDDQ)',
      nominalVolts: '1.2 V DC (Example)',
      domain: 'internal-pmic',
      powersSummary:
        'Illustrative PMIC buck rail powering onboard volatile LPDDR5 write-buffer DRAM, L2P mapping tables, and NAND channel I/O (VCCQ). Sustained continuously throughout the PLP hold-up window until all acknowledged dirty write buffers and L2P journal deltas flush safely into NAND.',
      relatedEntityIds: ['ssd-pmic-plp-hw', 'ocp-plp-capacitor-ctrl'],
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.) & Board EE Practice',
        sectionRef: 'ISSD 2e Ch. 8 Sec. 8.5.2 (Volatile DRAM & L2P Flush)',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 8 Sec. 8.5.2 (DRAM L2P & host write buffer protection); OCP DSSD v2.8 FINAL, Sec. 7.8 PLP-1 (p. 225) & Sec. 9.3 TRPT-5 (p. 231)',
        implementationNote:
          'Non-normative board EE example: exact DRAM supply rails (e.g., LPDDR4X/LPDDR5 1.05 V–1.2 V) and NAND interface VCCQ (1.2 V / 1.8 V) vary by memory and flash vendor BOM.',
      },
    },
    {
      id: 'rail-vcc-nand',
      name: 'PMIC Buck 3 — 3D NAND Flash Array Core (VCC)',
      nominalVolts: '2.5 V DC (Example)',
      domain: 'internal-pmic',
      powersSummary:
        'Illustrative PMIC buck rail supplying 3D NAND die internal charge pumps and array programming voltages (VCC). Handles peak multi-die parallel program current during active writes and during the emergency parallel SLC flush window of a surprise 12V cut.',
      relatedEntityIds: [
        'ssd-pmic-plp-hw',
        'ocp-plp-capacitor-ctrl',
        'ocp-thermal-throttle-ctrl',
      ],
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.) & Board EE Practice',
        sectionRef: 'ISSD 2e Ch. 8 Sec. 8.5.2 Fig. 8.13 (NAND Flash VDD)',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 8 Sec. 8.5.2 Fig. 8.13 (Voltage Regulation System → NAND Flash VDD); OCP DSSD v2.8 FINAL, Sec. 9.3 TRPT-5 (p. 231)',
        implementationNote:
          'Non-normative board EE example: 3D NAND array VCC (commonly 2.5 V or 3.3 V depending on flash generation) and peak parallel program current limits are flash-vendor specific.',
      },
    },
    {
      id: 'rail-vaux-internal',
      name: 'PMIC Buck 4 — Analog PLL, NOR Boot & Sensors (1.8V)',
      nominalVolts: '1.8 V DC (Example)',
      domain: 'internal-pmic',
      powersSummary:
        'Illustrative low-noise buck/LDO rail powering SerDes reference PLLs, SPI NOR boot flash, DICE/RoT logic, and +/-1°C thermal sensor ADCs (TRPT-1..5) polled at >= 1 Hz (TTHROTTLE-1). Kept clean and isolated from the 3.3Vaux standby OOB island.',
      relatedEntityIds: [
        'ssd-pmic-plp-hw',
        'ocp-thermal-throttle-ctrl',
        'nvme-mi-endpoint',
      ],
      provenance: {
        status: 'implementation-example',
        specName: 'Board EE Practice & OCP DSSD v2.8',
        sectionRef: 'OCP DSSD v2.8 Sec. 9.2–9.3 (TTHROTTLE-1, TRPT-1..5)',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 9.2 TTHROTTLE-1 (p. 229) & Sec. 9.3 TRPT-1..5 (p. 231); Inside Solid State Drives (2nd Ed.), Ch. 8 Sec. 8.5.2 Fig. 8.13',
        implementationNote:
          'Non-normative board EE example: exact auxiliary analog/SPI/sensor rail voltage (1.8 V vs. 3.3 V LDO) and power-sequencing order are PMIC- and board-specific.',
      },
    },
  ],
  pinGroups: [
    {
      id: 'pg-pcie6-serdes',
      name: 'PCIe 6.0 x4/x8 High-Speed Differential SerDes',
      category: 'high-speed-serdes',
      signalNames: [
        'PETp0..3 / PETn0..3 (1C x4)',
        'PERp0..3 / PERn0..3 (1C x4)',
        'PET/PER 4..7 (2C x8 Opt.)',
      ],
      voltageDomain: '64.0 GT/s PAM4 (-400/-133/+133/+400 mV, AC-Coupled)',
      eeDesignNote:
        'Transmits 64.0 GT/s Gray-coded PAM4 (2 bits/UI, 3 eyes, 1b/1b encoding, mandatory 256B Flit: 236B TLP + 6B DLP + 8B CRC + 6B 3-way interleaved FEC, FBER < 10^-6 per PCIe 6.0 Sec. 4.2.3.1.1 & 4.2.3.3). OCP FFE1S-12 restricts x4 E1.S to a 1C connector; FFE3-6 mandates PCIe 6.4+ compliance for Gen6 E3 drives; GFF-3 mandates lane reversal support. Long server backplanes insert a PCIe 6.0 PAM4 retimer ahead of the EDSFF connector to preserve eye margin.',
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'PCI Express Base Specification Rev. 6.0 & OCP DSSD v2.8',
        sectionRef:
          'PCIe 6.0 Sec. 4.2.3.1.1 & 4.2.3.3; OCP DSSD v2.8 Sec. 10.1 GFF-3, Sec. 10.5 FFE1S-2/12, Sec. 10.7 FFE3-1/2/6',
        sourceCitation:
          'PCIe Base Rev. 6.0, Table 1-1, Sec. 4.2.3.1.1 (PAM4 levels & Gray coding) & Sec. 4.2.3.3 (256B Flit); OCP DSSD v2.8 FINAL, Sec. 10.1 GFF-3 (p. 232), Sec. 10.5 FFE1S-2/12 (p. 235), Sec. 10.7 FFE3-1/2/6 (p. 237)',
      },
    },
    {
      id: 'pg-clock-reset',
      name: 'Reference Clock, Clock Request & Fundamental Reset',
      category: 'clock-reset',
      signalNames: ['REFCLK+ / REFCLK- (100 MHz)', 'PERST#', 'CLKREQ#'],
      voltageDomain: '100 MHz HCSL Diff · 3.3V Sideband (Open-Drain CLKREQ#)',
      eeDesignNote:
        'PERST# (active-low, PCIe 6.0 Sec. 6.6.1 & 4.2.5.9.1) is the mandatory hardware Fundamental Reset and must stay asserted for Tperst-clk after REFCLK stabilizes; OCP TTR-20 mandates Config Space responsiveness <= 1 s after PERST# de-assertion. Per FFE3-3, EDSFF E3 drives support SRIS and Common Clock switching ONLY on power cycle or PERST# toggle. CLKREQ# is bidirectional open-drain (PCIe 6.0 Sec. 5.5) enabling L1.1/L1.2 REFCLK removal (TL1O_REFCLK_OFF 0..100 ns, Table 5-11).',
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'PCI Express Base Specification Rev. 6.0 & OCP DSSD v2.8',
        sectionRef:
          'PCIe 6.0 Sec. 5.5, Table 5-11, Sec. 6.6.1, Sec. 7.5.3.7; OCP DSSD v2.8 Sec. 7.2.1 TTR-20 & Sec. 10.7 FFE3-3',
        sourceCitation:
          'PCIe Base Rev. 6.0, Sec. 5.5 & Table 5-11 (CLKREQ#/REFCLK L1.2), Sec. 6.6.1 (PERST# & Tperst-clk), Sec. 7.5.3.7 (Link Control bits 6/8/12); OCP DSSD v2.8 FINAL, Sec. 7.2.1 TTR-20 & Sec. 10.7 FFE3-3 (p. 237)',
      },
    },
    {
      id: 'pg-power-rails-edge',
      name: 'Main 12V & Auxiliary 3.3Vaux Edge Power Bay',
      category: 'power-control',
      signalNames: [
        '12V Main Power Blades',
        '3.3Vaux Standby Pins',
        'Pre-Charge / Return GND',
      ],
      voltageDomain: '12.0 V Main + 3.3 V Aux (SFF-TA-1009 / SFF-TA-1002)',
      eeDesignNote:
        'High-current 12V edge blades feed the hot-swap eFuse and main power tree (enforced by OCP PCM-1..3, PWR-6 <= 5 W idle, PWR-7 Slot Power Limit, FID C7h watt caps), mated alongside staggered return ground contacts for safe live insertion. The dedicated 3.3Vaux standby rail powers the OOB 2-Wire VPD/Mux (and optional MCTP) domain independently whenever 12V is removed (NVMe-MI 2.2 Sec. 8.1 Fig. 168).',
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName:
          'OCP Datacenter NVMe SSD v2.8 & NVMe-MI Rev. 2.2 (SFF-TA-1009)',
        sectionRef:
          'OCP DSSD v2.8 Sec. 10.2–10.3, 10.5 (FFE1S-7), 10.7 (FFE3-2); NVMe-MI 2.2 Sec. 8.1 Fig. 168 & Fig. 175',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 10.2–10.3 (pp. 233–234), Sec. 10.5 FFE1S-7 (p. 235), Sec. 10.7 FFE3-2 (p. 237); NVMe-MI Rev. 2.2, Sec. 8.1 Fig. 168 & Fig. 175 Byte 18 (M3P3APSR)',
      },
    },
    {
      id: 'pg-pwr-ctrl-sideband',
      name: 'Power Disable, Emergency Brake & Dual-Port Sidebands',
      category: 'power-control',
      signalNames: ['PWRDIS', 'PWRBRK#', 'DUALPORTEN#'],
      voltageDomain: '3.3V Sideband Logic (SFF-TA-1009 / PCIe 6.0 Sec. 6.24)',
      eeDesignNote:
        'PWRDIS (mandatory per FFE1S-9 / FFE2-9) cleanly disables internal SSD power rails without cutting backplane 12V and is one of only two mandated recovery exits from 85°C Thermal Shutdown (THRMS-3). PWRBRK# (active-low, PCIe 6.0 Sec. 6.24 Fig. 6-27) invokes Emergency Power Reduction State as a fail-safe against PSU/thermal damage (latched in Device Status Bit 6, Sec. 7.5.3.5). DUALPORTEN# selects single-port vs. dual-port upstream PCIe bifurcation per SFF-TA-1009 / NVMe-MI 2.2.',
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'conditional',
        specName:
          'OCP DSSD v2.8, PCI Express Base 6.0 & NVMe-MI Rev. 2.2',
        sectionRef:
          'OCP Sec. 9.4 THRMS-3, Sec. 10.5 FFE1S-9, Sec. 10.7 FFE3-2; PCIe 6.0 Sec. 6.24 Fig. 6-27 & Sec. 7.5.3.5/15',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 9.4 THRMS-3 (p. 232), Sec. 10.5 FFE1S-9 (p. 235), Sec. 10.7 FFE3-2 (p. 237), Sec. 10.9 FFE2-9 (p. 238); PCIe Base Rev. 6.0, Sec. 6.24 Fig. 6-27 & Sec. 7.5.3.5 Table 7-22 (p. 965); NVMe-MI Rev. 2.2 Upstream Connector Descriptor',
      },
    },
    {
      id: 'pg-oob-smbus',
      name: '2-Wire SMBus / I2C Out-of-Band BMC Interface',
      category: 'oob-smbus',
      signalNames: [
        'SMBCLK (2-Wire Clock)',
        'SMBDAT (2-Wire Data)',
        'SMRST# (2-Wire Reset)',
      ],
      voltageDomain:
        '3.3V Logic Signaling (Vih1 max 3.465 V, SFF-TA-1009 / 3.3Vaux)',
      eeDesignNote:
        'Links the host BMC to the 2-Wire Management Endpoint (SMBus 3Ah, MCTP DSP0237 up to 250B MTU), FRU/VPD EEPROM (A6h non-Carrier / A4h Carrier), 2-Wire Mux (E8h), and Basic Mgmt (D4h). OCP FFE1S-10/11 mandate SMBus 3.2 and SFF-TA-1009 v4.1+ 3.3V DC electricals (Vih1 <= 3.465 V). NVMe-MI 2.2 Sec. 8.3.4 & OCP NVMe-MI-24/30 require clock-low recovery (tTIMEOUT,MIN) and SMRST# 2-Wire reset even if controller firmware is hung.',
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'OCP DSSD v2.8 & NVM Express Management Interface Rev. 2.2',
        sectionRef:
          'OCP Sec. 10.5 FFE1S-10/11, Sec. 11.3 NVMe-MI-2/17/18/24/26/30; NVMe-MI 2.2 Sec. 1.8.1, Sec. 2.2 Fig. 16 & Sec. 8.3.4',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 10.5 FFE1S-10/11 (p. 235) & Sec. 11.3 NVMe-MI-2/17/18/24/26/30 (pp. 245–246); NVMe-MI Rev. 2.2, Sec. 1.8.1, Sec. 2.2 Fig. 16 & Sec. 8.3.4 (SMRST# per SFF-TA-1009)',
      },
    },
    {
      id: 'pg-presence-led',
      name: 'Hot-Plug Presence Detect & Green / Amber Status LEDs',
      category: 'presence-led',
      signalNames: [
        'PRSNT# (Bay Presence)',
        'ACT_LED (Green Activity)',
        'FAULT_LED (Amber Error)',
      ],
      voltageDomain: '3.3V Chassis / Independent Amber LED (SFF-TA-1009)',
      eeDesignNote:
        'Presence detect signals physical seating to the backplane hot-plug controller. OCP FFE1S-3/4/14 & FFE3-5 mandate Green Activity and Amber Error LEDs only: Green stays lit solidly while powered and idle (GFF-8) and blinks during host-requested I/O or Admin commands > 1 s (GFF-7). Per FFE1S-7 and FFE2-8, Amber Error LED functioning must be completely independent of 12V, 3.3Vaux, and PWRDIS state.',
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef:
          'Sec. 10.1 (GFF-7/8), Sec. 10.5 (FFE1S-3/4/7/14), Sec. 10.7 (FFE3-2/5), Sec. 10.9 (FFE2-8)',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 10.1 GFF-7/8 (p. 232), Sec. 10.5 FFE1S-3/4/7/14 (p. 235), Sec. 10.7 FFE3-2/5 (p. 237), Sec. 10.9 FFE2-8 (p. 238)',
      },
    },
  ],
  operatingStates: [
    {
      id: 'ps0-active-peak',
      label: 'PS0 Active Peak I/O',
      badge: '12V + 3.3Vaux LIVE',
      kind: 'normal',
      activeRailIds: [
        'rail-12v-main',
        'rail-3v3-aux',
        'rail-plp-holdup',
        'rail-vcore-soc',
        'rail-vdd-dram',
        'rail-vcc-nand',
        'rail-vaux-internal',
      ],
      activePinGroupIds: [
        'pg-pcie6-serdes',
        'pg-clock-reset',
        'pg-power-rails-edge',
        'pg-pwr-ctrl-sideband',
        'pg-oob-smbus',
        'pg-presence-led',
      ],
      powerDrawLabel: '15–25 W MAP (<=1.5x Peak · <=5 W Idle)',
      hostLinkState: 'PCIe 6.0 L0 · 64.0 GT/s PAM4 · 256B Flit',
      oobLinkState: 'MCTP SMBus (3Ah) + VPD (A6h) + PCIe VDM Live',
      narrative:
        'Main 12V edge blades feed the hot-swap eFuse and all internal PMIC buck regulators while keeping the boosted polymer tantalum PLP bank charged and self-tested every 15 minutes (FID C6h SPLPI-13, PLP-3/6/7) with zero I/O latency impact (PLP-2). PCIe 6.0 lanes operate in L0 at 64.0 GT/s PAM4 (FFE3-6) with 100 MHz REFCLK (SRIS or Common Clock per FFE3-3) and PERST# de-asserted. Average power is bounded by FID C7h (DSSDPSS-1, PCM-1..3, PWR-7) and drops automatically to <= 5 W at idle (PWR-6). Green Activity LED blinks during host I/O (FFE1S-4, GFF-7).',
      requirementIds: [
        'PCM-1',
        'PCM-3',
        'PWR-6',
        'PWR-7',
        'DSSDPSS-1',
        'PLP-3',
        'SPLPI-13',
        'FFE3-3',
        'FFE3-6',
        'FFE1S-4',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'OCP DSSD v2.8 & PCI Express Base Specification Rev. 6.0',
        sectionRef:
          'OCP Sec. 4.15.13–16, 7.8, 10.2–10.3, 10.5, 10.7; PCIe 6.0 Sec. 4.2.3',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 4.15.13–16 (pp. 193–196), Sec. 7.8 PLP-1..7 (p. 225), Sec. 10.2–10.3 (pp. 233–234), Sec. 10.5/10.7 (pp. 235–237); PCIe Base Rev. 6.0 Sec. 4.2.3.1.1 & 4.2.3.3',
      },
    },
    {
      id: 'aux-standby-oob',
      label: '3.3Vaux Standby Only',
      badge: '12V OFF · OOB ALIVE',
      kind: 'standby-oob',
      activeRailIds: ['rail-3v3-aux'],
      activePinGroupIds: [
        'pg-power-rails-edge',
        'pg-oob-smbus',
        'pg-presence-led',
      ],
      powerDrawLabel: '<= M3P3APSR (3.3Vaux Island Only)',
      hostLinkState: 'Main 12V Off · Host SoC, DRAM & NAND Unpowered',
      oobLinkState: '2-Wire VPD (A6h) & Mux (E8h) Active · MCTP Optional',
      narrative:
        'Host chassis removes 12V main power while holding 3.3Vaux active (NVMe-MI 2.2 Sec. 8.1 Fig. 168 Auxiliary Power Only). The main eFuse, PMIC buck rails, Controller ASIC, LPDDR5 DRAM, 3D NAND, and PCIe 6.0 PHY are completely de-energized and PCIe MCTP is unavailable. Within <= 1 s (Fig. 169), the chassis BMC can still read IPMI FRU/VPD EEPROM (A6h/A4h) and access 2-Wire Mux (E8h) over SMBus/I2C (plus optional 2-Wire MCTP VPD Read at 3Ah if TWCAP.M2WAS=10b). Amber Error LED remains functional independent of 12V and 3.3Vaux (FFE1S-7).',
      requirementIds: [
        'NVMe-MI-2',
        'NVMe-MI-26',
        'FFE1S-7',
        'FFE1S-10',
        'FFE1S-11',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'conditional',
        specName:
          'NVM Express Management Interface Rev. 2.2 & OCP DSSD v2.8',
        sectionRef:
          'NVMe-MI 2.2 Sec. 8.1 Fig. 168–169, Fig. 175, Fig. 194, Sec. 8.2; OCP DSSD v2.8 Sec. 10.5 & 11.3',
        sourceCitation:
          'NVMe-MI Rev. 2.2, Sec. 8.1 Fig. 168–169, Fig. 175 Byte 18 (M3P3APSR), Fig. 194 Byte 04 (TWCAP.M2WAS), Sec. 8.2; OCP DSSD v2.8 FINAL, Sec. 10.5 FFE1S-7/10/11 (p. 235) & Sec. 11.3 NVMe-MI-2/26 (p. 245)',
      },
    },
    {
      id: 'pwrdis-asserted',
      label: 'PWRDIS Asserted',
      badge: 'POWER DISABLE HOLD-OFF',
      kind: 'reset-assert',
      activeRailIds: ['rail-12v-main', 'rail-3v3-aux'],
      activePinGroupIds: [
        'pg-power-rails-edge',
        'pg-pwr-ctrl-sideband',
        'pg-oob-smbus',
        'pg-presence-led',
      ],
      powerDrawLabel: 'eFuse Gate Open · Internal Bucks Off',
      hostLinkState: 'PCIe Link Down · Internal Drive Power Held Off',
      oobLinkState: '3.3Vaux VPD Alive · Amber LED Independent (FFE1S-7)',
      narrative:
        'Backplane asserts PWRDIS high (supported per FFE1S-9 / FFE2-9), holding open the onboard hot-swap eFuse/PMIC enable gate so internal buck rails, Controller ASIC, DRAM, and 3D NAND stay unpowered even while 12V remains present on the connector blades. Cycling PWRDIS performs a deterministic hardware power reset of hung controllers and is one of only two permitted recovery exits from 85°C Thermal Shutdown (THRMS-3). After PWRDIS releases and PERST# de-asserts, Config Space responds within <= 1 s (TTR-20) and SRIS/Common Clock mode re-evaluates cleanly (FFE3-3).',
      requirementIds: ['FFE1S-9', 'FFE1S-7', 'THRMS-3', 'TTR-20', 'FFE3-3'],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef:
          'Sec. 7.2.1 TTR-20, Sec. 9.4 THRMS-3, Sec. 10.5 FFE1S-7/9, Sec. 10.7 FFE3-2/3',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 7.2.1 TTR-20, Sec. 9.4 THRMS-3 (p. 232), Sec. 10.5 FFE1S-7/9 (p. 235), Sec. 10.7 FFE3-2/3 (p. 237), Sec. 10.9 FFE2-8/9 (p. 238)',
      },
    },
    {
      id: 'surprise-12v-plp',
      label: 'Surprise 12V Cut (PLP Flush)',
      badge: 'CAP BANK DISCHARGING',
      kind: 'plp-emergency',
      activeRailIds: [
        'rail-plp-holdup',
        'rail-vcore-soc',
        'rail-vdd-dram',
        'rail-vcc-nand',
        'rail-vaux-internal',
      ],
      activePinGroupIds: ['pg-presence-led'],
      powerDrawLabel: 'Hold-Up Drain (108 mJ Budget / 125.8 mJ Bank Ex.)',
      hostLinkState: '12V UVLO · Backplane Isolated · PCIe PHY Shed',
      oobLinkState: 'NVMe-MI Slots Implicitly Aborted During PLS (MI 8.1.2)',
      narrative:
        'Backplane 12V collapses abruptly below the input UVLO trip point. Reverse-blocking eFuse FETs isolate the dead backplane while the PMIC switches onto the boosted polymer tantalum PLP capacitor bank (ISSD 2e Fig. 8.13), increments Log C0h SMART-24 PLP Start Count, sheds PCIe 6.0 SerDes power, and sustains Controller ASIC, DRAM, and 3D NAND rails until 100% of acknowledged dirty user data and FTL L2P metadata flush into persistent SLC NAND before V_cap reaches V_min (PLP-1). Per NVMe-MI 2.2 Sec. 8.1.2, Management Endpoint Command Slots implicitly abort without transmitting responses during Power Loss Signaling. Any incomplete flush logs Error ID 01h in Log C1h (EREC-4).',
      requirementIds: [
        'PLP-1',
        'PLP-4',
        'PLP-6',
        'PLP-9',
        'SMART-19',
        'SMART-24',
        'SROWTM-13',
        'EREC-4',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName:
          'OCP DSSD v2.8 & NVM Express Management Interface Rev. 2.2',
        sectionRef:
          'OCP Sec. 4.8.6 SMART-19/24, Sec. 4.8.7 EREC-4, Sec. 4.15.5 SROWTM-13, Sec. 7.8 PLP-1..9; NVMe-MI 2.2 Sec. 8.1.2',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 4.8.6 SMART-19/24 (p. 34), Sec. 4.8.7 EREC-4 (p. 52), Sec. 4.15.5 SROWTM-13/ROWTM-1 (p. 184), Sec. 7.8 PLP-1..9 (pp. 225–226); NVMe-MI Rev. 2.2 Sec. 8.1.2 (p. 165)',
      },
    },
    {
      id: 'thermal-pwrbrk-excursion',
      label: 'Thermal & PWRBRK# Brake',
      badge: '77°C THROTTLE / 85°C CUTOFF',
      kind: 'thermal-throttle',
      activeRailIds: [
        'rail-12v-main',
        'rail-3v3-aux',
        'rail-plp-holdup',
        'rail-vcore-soc',
        'rail-vdd-dram',
        'rail-vcc-nand',
        'rail-vaux-internal',
      ],
      activePinGroupIds: [
        'pg-pcie6-serdes',
        'pg-clock-reset',
        'pg-power-rails-edge',
        'pg-pwr-ctrl-sideband',
        'pg-oob-smbus',
        'pg-presence-led',
      ],
      powerDrawLabel: 'Throttled Envelope (TMT1/TMT2 / PWRBRK#)',
      hostLinkState: 'L0 Throttled >= 77°C · NVM I/O Halted @ 85°C',
      oobLinkState: 'Admin, NVMe-MI & PCIe Preserved if Safe (THRMS-2)',
      narrative:
        'Internal +/-1°C thermal sensors across SoC, DRAM, NAND, and PMIC (TRPT-1..5) sampled >= 1 Hz (TTHROTTLE-1) cross WCTEMP = 77°C (015Eh, TTHROTTLE-5/9) or Host Controlled Thermal Management TMT1/TMT2 (NVMe Base 2.4 Feature 10h): controller sets SMART Log 02h Critical Warning bit 1, sends an AEN (TTHROTTLE-2), updates Log C0h SMART-12 throttling counters without entering Read-Only Mode (TTHROTTLE-13), and clears below 75°C hysteresis (TTHROTTLE-7). Independently, hardware PWRBRK# forces PCIe Emergency Power Reduction State (PCIe 6.0 Sec. 6.24, Device Status Bit 6). Reaching CCTEMP = 85°C (0166h) triggers data-preserving Thermal Shutdown (THRMS-1..3), halting NVM I/O while keeping Admin/NVMe-MI alive until a main power cycle or PWRDIS toggle.',
      requirementIds: [
        'TTHROTTLE-1',
        'TTHROTTLE-2',
        'TTHROTTLE-5',
        'TTHROTTLE-7',
        'TTHROTTLE-10',
        'TTHROTTLE-13',
        'TRPT-2',
        'TRPT-5',
        'THRMS-1',
        'THRMS-2',
        'THRMS-3',
        'SMART-12',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName:
          'OCP DSSD v2.8, NVMe Base Rev. 2.4 & PCI Express Base 6.0',
        sectionRef:
          'OCP Sec. 4.8.6 SMART-12, Sec. 9.2–9.4 (TTHROTTLE-1..14, TRPT-1..6, THRMS-1..3); NVMe 2.4 Feature 10h (TMT1/TMT2); PCIe 6.0 Sec. 6.24 & 7.5.3.5',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sec. 4.8.6 SMART-12 (p. 33) & Sec. 9.2–9.4 (pp. 229–232); NVMe Base Rev. 2.4 Sec. 5.2.30.1.10 & 8.1.19.5 (TMT1/TMT2); PCIe Base Rev. 6.0 Sec. 6.24 Fig. 6-27 & Sec. 7.5.3.5 Table 7-22 (p. 965)',
      },
    },
  ],
  plpProfile: {
    vNominal: 35.0,
    vTrip: 32.8,
    vMin: 9.0,
    capacitanceMfExample: 0.22,
    holdUpWindowMs: 18.0,
    energyBudgetMj: 108.0,
    healthCheckRef:
      'FID C6h (SPLPI-13 CDW11[31:16], default 000Fh = 15 min per PLP-7/GPLPI-2) · Log C0h SMART-19 Capacitor Health % & SMART-24 PLP Start Count · FID C2h (SROWTM-13: 01b ROM default ROWTM-1, 10b WTM, 11b Normal)',
    flushStages: [
      {
        id: 'stage-brownout-abort',
        startMs: 0.0,
        endMs: 1.5,
        label: '1. Brownout Detect & Host Abort',
        detail:
          '12V input drops below UVLO; reverse-blocking eFuse isolates the dead backplane and asserts early-warning PFAIL_N IRQ (ISSD 2e Fig. 8.13). PMIC reverses boost/buck energy flow from the tantalum array, controller sheds PCIe 6.0 SerDes load, stops accepting new host SQEs, increments Log C0h SMART-24 PLP Start Count, and implicitly aborts NVMe-MI Command Slots (NVMe-MI 2.2 Sec. 8.1.2).',
        provenance: {
          status: 'implementation-example',
          specName:
            'Inside Solid State Drives (2nd Ed.), OCP DSSD v2.8 & NVMe-MI 2.2',
          sectionRef:
            'ISSD 2e Ch. 8 Sec. 8.5.2 Fig. 8.13; OCP SMART-24 (p. 34); NVMe-MI 2.2 Sec. 8.1.2 (p. 165)',
          sourceCitation:
            'Inside Solid State Drives (2nd Ed.), Ch. 8 Sec. 8.5.2 Fig. 8.13; OCP DSSD v2.8 FINAL Sec. 4.8.6 SMART-24 (p. 34); NVMe-MI Rev. 2.2 Sec. 8.1.2 (p. 165)',
          implementationNote:
            'Illustrative 0.0–1.5 ms duration and 32.8 V handoff point represent typical board EE UVLO debounce + switchover behavior; exact µs/ms timing varies by PMIC comparator hysteresis and ASIC interrupt latency.',
        },
      },
      {
        id: 'stage-write-coalesce',
        startMs: 1.5,
        endMs: 4.0,
        label: '2. In-Flight Write Coalesce & Metadata Freeze',
        detail:
          'FTL halts background GC/wear-leveling, drains in-flight internal DMA pipelines, packages acknowledged volatile LPDDR5 write buffers into full NAND programming stripes, and snapshots dirty L2P delta journal records with parity/ECC headers ready for parallel flash programming.',
        provenance: {
          status: 'implementation-example',
          specName: 'Inside Solid State Drives (2nd Ed.) & OCP DSSD v2.8',
          sectionRef: 'ISSD 2e Ch. 8 Sec. 8.5.2 (SPOR); OCP Sec. 7.8 PLP-1 (p. 225)',
          sourceCitation:
            'Inside Solid State Drives (2nd Ed.), Ch. 8 Sec. 8.5.2 (Sudden Power-Off Recovery); OCP DSSD v2.8 FINAL Sec. 7.8 PLP-1 (p. 225)',
          implementationNote:
            'Illustrative 1.5–4.0 ms staging window; actual DRAM buffer coalesce latency scales with controller SRAM/DRAM bandwidth, active write-cache depth, and FTL journal design.',
        },
      },
      {
        id: 'stage-slc-parallel-flush',
        startMs: 4.0,
        endMs: 14.5,
        label: '3. Dirty DRAM + L2P Delta Parallel SLC Flush',
        detail:
          'Controller fans out acknowledged user write buffers and FTL L2P delta logs across all parallel NAND channels into pre-erased SLC emergency-flush blocks (fastest tProg, zero MLC/TLC multi-page wordline corruption risk per ISSD 2e Sec. 8.5.2). Represents the highest current draw segment of the capacitor discharge curve.',
        provenance: {
          status: 'implementation-example',
          specName: 'Inside Solid State Drives (2nd Ed.) & OCP DSSD v2.8',
          sectionRef: 'ISSD 2e Ch. 8 Sec. 8.5.2; OCP Sec. 7.8 PLP-1 (p. 225)',
          sourceCitation:
            'Inside Solid State Drives (2nd Ed.), Ch. 8 Sec. 8.5.2 (MLC wordline corruption & DRAM/L2P flush to NAND); OCP DSSD v2.8 FINAL Sec. 7.8 PLP-1 (p. 225)',
          implementationNote:
            'Illustrative 4.0–14.5 ms parallel SLC flush window consuming the majority of the 108 mJ budget; actual flush time depends on dirty write-cache MB cap, NAND channel count, and SLC tProg.',
        },
      },
      {
        id: 'stage-safe-shutdown',
        startMs: 14.5,
        endMs: 17.0,
        label: '4. Commit Marker & Safe Shutdown Before V_min',
        detail:
          'Final NAND program status bits confirm commit completion; controller writes an atomic SPOR footer marker and cleanly powers down NAND VCC, DRAM VDDQ, and ASIC VDD_CORE while V_cap remains safely above the 9.0 V PMIC buck UVLO floor (V_min), preserving end-of-life reserve margin. (If voltage hits V_min before completion, next boot records SMART-15 Incomplete Shutdowns and Log C1h Error ID 01h.)',
        provenance: {
          status: 'implementation-example',
          specName: 'OCP DSSD v2.8 & Board EE Practice',
          sectionRef:
            'OCP Sec. 4.8.6 SMART-15/19, Sec. 4.8.7 EREC-4 (Error ID 01h), Sec. 7.8 PLP-1/4/6/9',
          sourceCitation:
            'OCP DSSD v2.8 FINAL, Sec. 4.8.6 SMART-15/19 (p. 34), Sec. 4.8.7 EREC-4 (p. 52), Sec. 7.8 PLP-1/4/6/9 (pp. 225–226)',
          implementationNote:
            'Illustrative 14.5–17.0 ms safe-shutdown finish leaving ~17.8 mJ capacitor margin above V_min = 9.0 V before passive bleed to 18.0 ms; actual EoL derating margin is vendor-verified via periodic FID C6h tests.',
        },
      },
    ],
    normativeProvenance: {
      status: 'normative-spec',
      requirementLevel: 'mandatory',
      specName: 'OCP Datacenter NVMe SSD Specification v2.8',
      sectionRef:
        'Sec. 7.8 (PLP-1..9), Sec. 4.15.13–14 (FID C6h SPLPI-13 / GPLPI-2), Sec. 4.15.5 (FID C2h SROWTM-13 / ROWTM-1), Sec. 4.8.6 (SMART-19 / SMART-24)',
      sourceCitation:
        'OCP DSSD v2.8 FINAL, Sec. 4.8.6 SMART-19 & SMART-24 (p. 34), Sec. 4.15.5 ROWTM-1/SROWTM-13 (pp. 184–186), Sec. 4.15.13–14 SPLPI-13/GPLPI-2 (pp. 193–195), Sec. 7.8 PLP-1..9 (pp. 225–226)',
    },
    sizingExampleProvenance: {
      status: 'implementation-example',
      specName: 'Inside Solid State Drives (2nd Ed.) & Board EE Sizing Math',
      sectionRef:
        'ISSD 2e Ch. 8 Sec. 8.5.2 Fig. 8.13 & Capacitor Energy E = 1/2 * C * (V_boost^2 - V_min^2)',
      sourceCitation:
        'Inside Solid State Drives (2nd Ed.), Ch. 8 Sec. 8.5.2 "The Power-Loss Issue" & Fig. 8.13 (Polymer Tantalum / Niobium Oxide 85°C discrete hold-up bank); standard capacitor energy conservation E = 0.5 * C * (V_nom^2 - V_min^2)',
      implementationNote:
        'Non-normative illustrative EE sizing curve: V_boost = 35.0 V, V_trip = 32.8 V, V_min = 9.0 V, C_eff = 0.22 mF (220 uF effective derated bank -> 125.8 mJ usable energy vs. 108.0 mJ flush budget over 18.0 ms) and millisecond stage boundaries are engineering examples. Real SSDs size C, V_boost, and PMIC efficiency to their specific dirty DRAM cap, NAND channel parallelism, and 5-year 85°C EoL derating.',
    },
  },
};
