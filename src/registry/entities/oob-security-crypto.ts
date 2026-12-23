import type { Entity } from '../../schema/atlas';

export const entities: Entity[] = [
  {
    id: 'oob-security-root',
    name: 'OOB Management & Cryptographic Security Subsystem',
    shortLabel: 'OOB & Security',
    category: 'security-root',
    planeTags: ['oob-management', 'security-crypto', 'mutation-fault'],
    parentId: null,
    zoneColor: '#7C3AED',
    iconType: 'shield-check',
    summary:
      'Unifies out-of-band NVMe-MI management, TCG Opal SED locking, inline AES-XTS encryption, and SPDM/DICE attestation',
    layoutTier: 4,
    layerKind: 'compliance-plane',
    elevationTier: 2,
    physicalAnchorIds: ['host-system', 'ssd-soc-platform'],
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'OOB Transports', value: 'SMBus 400 kHz + PCIe VDM' },
      { label: 'Attestation', value: 'SPDM 1.4.1 · DICE · ML-DSA-87' },
      { label: 'Inline Cipher', value: 'XTS-AES-256/512 · FIPS 140-3 L2' },
      { label: 'SED Governance', value: 'TCG Core 2.01 / Opal 2.30' },
    ],
    metrics: [
      {
        label: 'AES-256-XTS',
        shortLabel: 'AES-256 0-Cyc',
        value: 'Line-rate 0-cycle inline crypto',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Hardware NIST SP 800-38E XTS-AES-256 inside FIPS 140-3 Level 2 boundary (OCP SEC-2/7)',
        sourceCitation: 'OCP DSSD v2.8, Sec. 12.1 SEC-2/7 (p. 249); Inside SSDs (2nd Ed.), Ch. 13.3-13.4 (pp. 482-486)',
      },
      {
        label: 'SMBus / I3C',
        shortLabel: '400k / 12.5M',
        value: '400 kHz–1 MHz SMBus / 12.5 MHz I3C',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Out-of-band MCTP management remains active across host OS hang or PCIe link-down states',
        sourceCitation: 'NVMe-MI Rev 2.2, Sec. 2.1-2.2 & 5.1.1 (pp. 35-38, 98-100); OCP DSSD v2.8 Sec. 11.3 (pp. 245-248)',
      },
    ],
    deepDetails:
      'Root security and out-of-band management domain inside the NVMe SSD subsystem. Isolates BMC-facing MCTP/NVMe-MI Management Endpoints and auxiliary SMBus/I2C/I3C FRU paths from the host PCIe data plane, governs TCG Core 2.01 / Opal 2.30 Security Providers (Admin SP and Locking SP) over Security Send/Receive (81h/82h), feeds hardware media encryption keys into the inline XTS-AES-256 / Key-Per-I/O crypto engine, roots firmware identity in DICE/CNSA 2.0 Secure Boot with SPDM 1.4 dual-bank attestation, and enforces Command & Feature Lockdown (Log 14h) and multi-phase Sanitize (Opcode 84h / Log 81h).',
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 1.3–1.5, Figure 1–4 (OOB & In-Band Architectural Model)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Management Endpoint (ME)',
            bits: 'OOB + In-Band',
            description:
              'Processes NVMe-MI Control Primitives, MI Command Set, Tunneled Admin Commands, and PCIe Command Set independently of controller reset state.',
          },
          {
            name: 'MT = 4h (NVMe-MI)',
            bits: '[3:0] Byte 0',
            value: '0x4',
            description:
              'MCTP Message Type assigned to NVMe-MI messages (4,224-byte max OOB message payload with 32-bit CRC-32C MIC).',
          },
        ],
        notes:
          'OOB NVMe-MI servicing continues even when host PCIe links are down or NVMe controllers are disabled/reset.',
        sourceCitation:
          'NVMe-MI Rev 2.2, Sections 1.3–1.5 & 3.1 (pp. 14–19, 40)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 12 (Security: SEC-1..53, SBT-1..5, SPDM-1..23, TCG-*)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'FIPS 140-3 Level 2',
            value: 'SEC-7 / SEC-52',
            description:
              'Cryptographic module boundary capable of FIPS 140-3 Level 2 validation using NIST-approved algorithms and Security Protocol 00h/0002h descriptor.',
          },
          {
            name: 'CNSA 1.0 + CNSA 2.0',
            value: 'SEC-1 / SBT-4',
            description:
              'Dual classical + post-quantum (ML-DSA-87) firmware signing and SPDM dual-bank certificate chain enforcement.',
          },
        ],
        notes:
          'Integrates hardware DICE Root of Trust, SPDM 1.4.1 attestation, hardware XTS-AES-256/GCM-256 encryption, and TCG Opal 2.30 locking.',
        sourceCitation:
          'OCP DSSD v2.8, Section 12.1–12.5 (pp. 248–265)',
      },
    ],
    sourceCitation:
      'NVMe-MI Rev 2.2 Sec 1.3–1.5 (pp. 14–19); TCG Opal v2.30 Sec 2 (pp. 17–18); OCP DSSD v2.8 Sec 12 (pp. 248–265)',
  },
  {
    id: 'nvme-mi-endpoint',
    name: 'NVMe-MI Management Endpoint (ME)',
    shortLabel: 'NVMe-MI Endpoint',
    category: 'management-endpoint',
    planeTags: ['oob-management', 'control-admin'],
    parentId: 'oob-security-root',
    zoneColor: '#D97706',
    iconType: 'server',
    summary:
      'Executes NVMe-MI Control Primitives, MI Command Set, Tunneled NVMe Admin Commands, and PCIe Config Read',
    physicalAnchorIds: ['ssd-embedded-cores', 'ssd-soc-platform'],
    visualArchetype: 'bmc-module',
    specs: [
      { label: 'MCTP Msg Type', value: 'MT = 4h (NVMe-MI Rev 2.2)' },
      { label: 'Command Slots', value: '2 Slots (CSI 0/1) · 4,224B Max' },
      { label: 'Message Sets', value: 'Ctrl Prim · MI · Admin · PCIe · AEM' },
      { label: 'Integrity MIC', value: '32-bit CRC-32C (1EDC6F41h)' },
    ],
    deepDetails:
      'Two-slot (Command Slot 0 and Command Slot 1, selected via CSI bit) NVMe-MI responder implementing the Receive -> Process -> Transmit -> Idle servicing state machine. Dispatches NMIMT message types: 0h Control Primitives (Pause 00h, Resume 01h, Abort 02h, Get State 03h, Replay 04h), 1h Management Interface Command Set (opcodes 00h–0Fh), 2h Tunneled NVMe Admin Commands (Get Log Page 02h, Identify 06h, Get Features 0Ah, Lockdown 24h, Sanitize 84h, etc. over OOB only), 4h PCIe Command Set (Config/Memory/IO R/W), and 5h Asynchronous Event Messages (AEM).',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'NVMe-MI Message Header (DW0, Bytes 03:00)',
      subtitle: 'Common 32-bit header across OOB MCTP and in-band tunneling',
      bitWidth: 32,
      fields: [
        {
          id: 'nmh-rsvd-b3',
          name: 'Reserved (Byte 3)',
          msb: 31,
          lsb: 24,
          valueHex: '00h',
          valueBin: '00000000',
          description: 'Reserved Byte 3 of NVMe-MI Message Header; cleared to 00h.',
        },
        {
          id: 'nmh-rsvd-b2',
          name: 'Reserved [23:18]',
          msb: 23,
          lsb: 18,
          valueHex: '00h',
          valueBin: '000000',
          description: 'Reserved bits 7:2 of Byte 2.',
        },
        {
          id: 'nmh-ciap',
          name: 'CIAP',
          msb: 17,
          lsb: 17,
          valueHex: '0h',
          valueBin: '0',
          description:
            'Command Initiated Auto Pause (Byte 2 bit 1): 1b pauses ME automatically upon entering Process state (OOB Command Messages only).',
        },
        {
          id: 'nmh-meb',
          name: 'MEB',
          msb: 16,
          lsb: 16,
          valueHex: '0h',
          valueBin: '0',
          description:
            'Management Endpoint Buffer (Byte 2 bit 0): 0b payload inline in Message Data; 1b payload staged in ME Buffer.',
        },
        {
          id: 'nmh-ror',
          name: 'ROR',
          msb: 15,
          lsb: 15,
          valueHex: '0h',
          valueBin: '0',
          description:
            'Request or Response (Byte 1 bit 7): 0b Request / AEM, 1b Response Message.',
        },
        {
          id: 'nmh-nmimt',
          name: 'NMIMT',
          msb: 14,
          lsb: 11,
          valueHex: '1h',
          valueBin: '0001',
          description:
            'NVMe-MI Message Type (Byte 1 bits 6:3): 0h Control Primitive, 1h NVMe-MI Cmd, 2h NVMe Admin Cmd, 4h PCIe Cmd, 5h AEM.',
        },
        {
          id: 'nmh-rsvd-b1',
          name: 'Rsvd',
          msb: 10,
          lsb: 9,
          valueHex: '0h',
          valueBin: '00',
          description: 'Reserved bits 2:1 of Byte 1.',
        },
        {
          id: 'nmh-csi',
          name: 'CSI',
          msb: 8,
          lsb: 8,
          valueHex: '0h',
          valueBin: '0',
          description:
            'Command Slot Identifier (Byte 1 bit 0): 0b Command Slot 0, 1b Command Slot 1.',
        },
        {
          id: 'nmh-ic',
          name: 'IC',
          msb: 7,
          lsb: 7,
          valueHex: '1h',
          valueBin: '1',
          description:
            'Integrity Check (Byte 0 bit 7): 1b mandatory for OOB (32-bit CRC-32C MIC appended), 0b for in-band tunneling.',
        },
        {
          id: 'nmh-rsvd-b0',
          name: 'Rsvd',
          msb: 6,
          lsb: 4,
          valueHex: '0h',
          valueBin: '000',
          description: 'Reserved bits 6:4 of Byte 0 (MCTP Data).',
        },
        {
          id: 'nmh-mt',
          name: 'MT',
          msb: 3,
          lsb: 0,
          valueHex: '4h',
          valueBin: '0100',
          description:
            'MCTP Message Type (Byte 0 bits 3:0): fixed 4h for all NVMe-MI Messages.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 3.1.1, Figures 19–20; Section 4.2.1, Figure 38',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'NMIMT',
            offset: 'Byte 1',
            bits: '[6:3]',
            description:
              '0h=Control Primitive (OOB only), 1h=NVMe-MI Command (OOB & In-Band), 2h=NVMe Admin Command (OOB only), 4h=PCIe Command (OOB only), 5h=AEM (OOB only).',
          },
          {
            name: 'Control Primitive Opcodes (CPO)',
            offset: 'Byte 4',
            bits: '[7:0]',
            description:
              '00h=Pause (M), 01h=Resume (M), 02h=Abort (M), 03h=Get State (M), 04h=Replay (M).',
          },
          {
            name: 'MI Command Opcodes (OPC)',
            offset: 'Byte 4',
            bits: '[7:0]',
            description:
              '00h Read MI Data Struct (M), 01h Subsystem Health Poll (M), 02h Controller Health Poll (M), 03h Config Set (M), 04h Config Get (M), 05h VPD Read (M), 07h Reset (O), 0Ah/0Bh ME Buffer R/W (O), 0Ch Shutdown (O), 0Dh-0Fh PDA (O).',
          },
        ],
        notes:
          'Out-of-band NVMe Admin tunneling (NMIMT=2h) mandates Get Log Page (02h), Identify (06h), and Get Features (0Ah), and supports Lockdown (24h), Security Send/Recv (81h/82h), Format NVM (80h), and Sanitize (84h).',
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 3.1.1 Fig. 19–20 (pp. 40–44), Sec 4.2.1 Fig. 38 (p. 58), Sec 5 Fig. 68–69 (pp. 95–96), Sec 6 Fig. 137 (pp. 140–141)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 11.3 (NVMe-MI Requirements)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'NVMe-MI 2-Wire & PCIe VDM',
            value: 'OOB Mandatory',
            description:
              'OCP DSSD requires MCTP over SMBus/I2C (and PCIe VDM where supported) plus Subsystem/Controller Health Status Poll and VPD Read.',
          },
        ],
        notes:
          'Ensures datacenter BMC fleet telemetry and emergency OOB management even across host OS hangs or PCIe link down.',
        sourceCitation: 'OCP DSSD v2.8, Section 11.3 (pp. 245–248)',
      },
    ],
    sourceCitation:
      'NVMe-MI Rev 2.2, Sec 3.1.1 (pp. 40–44), Sec 4.2.1 (pp. 57–64), Sec 5 (pp. 94–138), Sec 6 (pp. 140–141)',
  },
  {
    id: 'nvme-mi-mctp-transport',
    name: 'MCTP Transport Engine (SMBus/I2C & PCIe VDM)',
    shortLabel: 'MCTP Transport',
    category: 'transport-engine',
    planeTags: ['oob-management'],
    parentId: 'nvme-mi-endpoint',
    zoneColor: '#D97706',
    iconType: 'network',
    summary:
      'Packetizes NVMe-MI/SPDM messages over MCTP (100/400kHz SMBus 250B MTU or PCIe VDM MPS) with CRC-32C MIC',
    physicalAnchorIds: ['ssd-host-frontend', 'pcie-edsff-connector'],
    visualArchetype: 'connector-phy',
    specs: [
      { label: '2-Wire Binding', value: 'SMBus 400 kHz / 1 MHz @ 3Ah' },
      { label: 'In-Band Sideband', value: 'MCTP over PCIe VDM (PF0)' },
      { label: 'Packet MTU', value: '64B Default -> 250B SMBus / MPS' },
      { label: 'Multiplexing', value: 'NVMe-MI (MT=4h) + SPDM (DSP0276)' },
    ],
    metrics: [
      {
        label: 'SMBus / I3C',
        shortLabel: '400kHz / I3C',
        value: '400 kHz–1 MHz SMBus / 12.5 MHz I3C',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'CID 01h configures 100 kHz / 400 kHz / 1 MHz SMBus; optional MIPI I3C (MDB AEh / DCR CCh)',
        sourceCitation: 'NVMe-MI Rev 2.2, Sec. 2.1-2.2 & 5.1.1 (pp. 35-38, 98-100)',
      },
      {
        label: 'OOB Message Cap',
        shortLabel: '4,224B MCTP',
        value: '4,224 B max (250 B SMBus MTU)',
        category: 'capacity',
        highlight: true,
        benchmarkNote: '4 KiB + 128 B NVMe-MI payload guarded by 32-bit CRC-32C MIC (poly 1EDC6F41h)',
        sourceCitation: 'NVMe-MI Rev 2.2, Sec. 3.1.1.1 Fig. 21 & Sec. 3.2.1 (pp. 44-47)',
      },
    ],
    deepDetails:
      'Implements DMTF MCTP Base (DSP0236) framing, multi-packet assembly/segmentation (SOM, EOM, Pkt Seq #, Msg tag, TO, Source/Destination EID), and transport bindings across 2-Wire SMBus/I2C (default 7-bit/8-bit address 3Ah, 100 kHz / 400 kHz / 1 MHz frequencies via Configuration Identifier 01h, up to 250-byte MTU with SMBus PEC; optional MIPI I3C with MDB AEh / DCR CCh and 64B default MTU) and PCIe Vendor Defined Messages (VDMs on Function 0). Computes and validates the 32-bit CRC-32C (Castagnoli poly 1EDC6F41h, Init FFFFFFFFh, RefIn/RefOut True, XorOut FFFFFFFFh) Message Integrity Check (MIC) over the NVMe-MI Message Body.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'MCTP Transport Packet Header (DSP0236, DWord N)',
      subtitle: 'Big-endian wire order (shown LSB-to-MSB in NVMe-MI Figure 23)',
      bitWidth: 32,
      fields: [
        {
          id: 'mctp-som',
          name: 'SOM',
          msb: 31,
          lsb: 31,
          valueHex: '1h',
          valueBin: '1',
          description: 'Start of Message: 1b on first MCTP packet of NVMe-MI/SPDM message.',
        },
        {
          id: 'mctp-eom',
          name: 'EOM',
          msb: 30,
          lsb: 30,
          valueHex: '1h',
          valueBin: '1',
          description: 'End of Message: 1b on final MCTP packet (contains 32-bit CRC-32C MIC).',
        },
        {
          id: 'mctp-pktseq',
          name: 'Pkt Seq #',
          msb: 29,
          lsb: 28,
          valueHex: '0h',
          valueBin: '00',
          description: '2-bit Packet Sequence Number (modulo 4) for multi-packet reassembly.',
        },
        {
          id: 'mctp-to',
          name: 'TO',
          msb: 27,
          lsb: 27,
          valueHex: '1h',
          valueBin: '1',
          description: 'Tag Owner: 1b when packet originates from the Msg tag owner (Requester or AEM).',
        },
        {
          id: 'mctp-msgtag',
          name: 'Msg tag',
          msb: 26,
          lsb: 24,
          valueHex: '2h',
          valueBin: '010',
          description: '3-bit Message Tag matching requests, responses, and fragmented packets.',
        },
        {
          id: 'mctp-srceid',
          name: 'Source EID',
          msb: 23,
          lsb: 16,
          valueHex: '0Ah',
          valueBin: '00001010',
          description: 'Source Endpoint ID (e.g., BMC Management Controller EID = 0Ah).',
        },
        {
          id: 'mctp-dsteid',
          name: 'Dest EID',
          msb: 15,
          lsb: 8,
          valueHex: '14h',
          valueBin: '00010100',
          description: 'Destination Endpoint ID (e.g., NVMe Storage Device ME EID = 14h).',
        },
        {
          id: 'mctp-rsvd',
          name: 'Rsvd',
          msb: 7,
          lsb: 4,
          valueHex: '0h',
          valueBin: '0000',
          description: 'Reserved 4 bits in MCTP Packet Header.',
        },
        {
          id: 'mctp-hdrver',
          name: 'Hdr Ver',
          msb: 3,
          lsb: 0,
          valueHex: '1h',
          valueBin: '0001',
          description: 'MCTP Header Version (1h per DSP0236).',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 2.1–2.2 (Figure 16), Section 3.1.1.1 (Figure 21), Section 3.2.1 (Figures 23–25), Section 5.1.1/5.1.3',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'CRC-32C MIC',
            bits: '32-bit trailer',
            value: 'Poly 1EDC6F41h',
            description:
              'Rocksoft CRC-32C (Init=FFFFFFFFh, RefIn=True, RefOut=True, XorOut=FFFFFFFFh, Check=E3069283h) over Message Body.',
          },
          {
            name: '2-Wire ME SMBus Addr',
            value: '3Ah (0011_101xb)',
            description:
              'Default 2-Wire Management Endpoint SMBus/I2C address (with PEC=1 in UDID; optional ARP & I3C MDB=AEh/DCR=CCh).',
          },
          {
            name: 'SMBus/I2C Frequency (CID 01h)',
            value: '1h=100kHz, 2h=400kHz, 3h=1MHz',
            description:
              'Configurable via Configuration Get/Set Identifier 01h; default MTUS = 64 bytes (reset) negotiable up to 250B SMBus MTU or PCIe MPS.',
          },
        ],
        notes:
          'Maximum NVMe-MI OOB message size is 4,224 bytes (4 KiB + 128 B). PCIe VDM MEs associate with Function 0 and never SR-IOV VFs.',
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 2.1–2.2 (pp. 35–38), Sec 3.1.1.1 Fig. 21 (p. 44), Sec 3.2.1 Fig. 23–25 (pp. 46–47), Sec 5.1.1 & 5.1.3 (pp. 98–100)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 12.3 (SPDM-3, SPDM-4, SPDM-7, SPDM-21)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SPDM over MCTP',
            value: 'DSP0276 v1.1.1+',
            description:
              'Multiplexes SPDM 1.4.1 attestation and Secured Messages over MCTP SMBus/I2C, I3C, and PCIe VDM alongside NVMe-MI.',
          },
        ],
        notes:
          'Shares the MCTP transport engine to carry both NVMe-MI management traffic and SPDM attestation messages.',
        sourceCitation: 'OCP DSSD v2.8, Section 12.3 SPDM-3/4/7/21 (pp. 255–257)',
      },
    ],
    sourceCitation:
      'NVMe-MI Rev 2.2, Sec 2.1–2.2 (pp. 35–38), Sec 3.1.1.1 (pp. 44–45), Sec 3.2.1 (pp. 45–47)',
  },
  {
    id: 'nvme-mi-vpd-fru',
    name: 'VPD / FRU EEPROM & NVMe Basic Mgmt (SMBus App A)',
    shortLabel: 'VPD / FRU & App A',
    category: 'management-store',
    planeTags: ['oob-management'],
    parentId: 'nvme-mi-endpoint',
    zoneColor: '#D97706',
    iconType: 'database',
    summary:
      'Exposes Vital Product Data (VPD) and 32B SMBus Appendix A status even when main PCIe link is down',
    physicalAnchorIds: ['ssd-nor-spi-boot', 'pcie-edsff-connector'],
    visualArchetype: 'register-bank',
    specs: [
      { label: 'FRU I2C Addr', value: 'A6h (SSD) / A4h (Carrier)' },
      { label: 'EEPROM Size', value: '256 B – 64 KiB IPMI MultiRecord' },
      { label: 'Basic Mgmt', value: 'SMBus D4h (32B Appendix A + PEC)' },
      { label: 'Standby Power', value: '3.3Vaux Active w/ Link Down' },
    ],
    deepDetails:
      'Provides auxiliary-power out-of-band inventory and health visibility. Houses the 256 B to 65,536 B IPMI-formatted FRU Information Device containing Common Header, Product Info Area, and NVMe MultiRecord / PCIe Port / Topology MultiRecord Areas accessible at SMBus/I2C address A6h (non-Carrier SSD) or A4h (Carrier) and via NVMe-MI VPD Read (05h) / VPD Write (06h). Also implements the legacy 32-byte NVMe Basic Management Command (Appendix A) at SMBus address D4h (Command Code 00h: Status Flags SFLGS, inverted SMART Warnings SMTW, Composite Temp CTemp, PDLU, COTWT, Current Power CPWR + PEC; Command Code 08h: 2B VID + 20B Serial Number + PEC; Send Byte FFh clears SARB arbitration bit).',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: '2-Wire FRU/VPD & SMBus Appendix A Register Map',
      subtitle: 'Auxiliary-power OOB inventory and health structures (NVMe-MI Rev 2.2)',
      sourceColumnLabel: '2-Wire Addr / Offset',
      targetColumnLabel: 'Data Structure / Payload',
      metaColumnLabel: 'Access & Spec',
      entries: [
        {
          id: 'vpd-fru-std',
          sourceKey: 'FRU EEPROM (Non-Carrier)',
          sourceHex: 'SMBus A6h',
          targetValue: 'Common Hdr + Product Info + NVMe MultiRecord',
          targetHex: '256B–64KiB',
          meta: 'I2C Read / MI VPD Read (05h)',
          status: 'valid',
        },
        {
          id: 'vpd-fru-carrier',
          sourceKey: 'FRU EEPROM (Carrier)',
          sourceHex: 'SMBus A4h',
          targetValue: 'Topology MultiRecord (Switch/Mux/Connectors)',
          targetHex: '256B–64KiB',
          meta: 'I2C Read / MI VPD Read (05h)',
          status: 'valid',
        },
        {
          id: 'vpd-appa-status',
          sourceKey: 'Basic Mgmt Status Block',
          sourceHex: 'D4h / Cmd 00h',
          targetValue: 'LOS=06h, SFLGS(SARB/DNR/DF/RNR/P0-1), SMTW, CTemp, PDLU, CPWR',
          targetHex: 'Bytes 00–07 (PEC)',
          meta: 'SMBus Block Read (App A)',
          status: 'hit',
        },
        {
          id: 'vpd-appa-id',
          sourceKey: 'Basic Mgmt Static ID',
          sourceHex: 'D4h / Cmd 08h',
          targetValue: 'LENID=16h, PCI-SIG VID (2B), Serial Number (20B)',
          targetHex: 'Bytes 08–31 (PEC)',
          meta: 'SMBus Block Read (App A)',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 2.2 Figure 16; Section 5.13–5.14; Section 8.2 Figure 170; Appendix A Figure 199',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'VPD FRU Addresses',
            value: 'A6h (SSD) / A4h (Carrier)',
            size: '256 B – 65,536 B',
            description:
              'Accessible via I2C Read on SMBus and mandatory VPD Read (05h) / optional VPD Write (06h) over NVMe-MI.',
          },
          {
            name: 'App A Cmd 00h SFLGS',
            offset: 'Byte 01',
            bits: '[7:0]',
            description:
              'Bit 7 SARB, Bit 6 DNR (0=ready), Bit 5 DF (1=functional), Bit 4 RNR (1=no reset req), Bits 3:2 P0/P1 PCIe Link Active, Bits 1:0=11b.',
          },
          {
            name: 'App A Cmd 00h SMTW/CTemp/PDLU/CPWR',
            offset: 'Bytes 02–07',
            description:
              'Inverted SMART Critical Warning (02h), Composite Temp in C (03h, 80h=stale >5s), PDLU (04h), COTWT (05h), CPWR NVMSI/Watts (06h), PEC (07h).',
          },
        ],
        notes:
          'Inverted logic levels in Appendix A bytes 01–02 ensure drives asserting alarms win SMBus multi-drop arbitration (0 bits dominate).',
        sourceCitation:
          'NVMe-MI Rev 2.2, Fig. 16 (p. 36), Sec 5.13–5.14 (pp. 137–138), Sec 8.2 (pp. 166–173), Appendix A Fig. 199 (pp. 198–202)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 11.1–11.2 & 11.4 (Appendix A & VPD Requirements)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'OCP VPD & Basic Mgmt',
            value: 'SMBus D4h + A6h',
            description:
              'Mandates accurate 32B SMBus Appendix A temperature/SMART warning reporting and IPMI-compliant VPD FRU contents.',
          },
        ],
        notes:
          'Allows out-of-band chassis fan and thermal controllers to poll drive temperature prior to host PCIe enumeration.',
        sourceCitation:
          'OCP DSSD v2.8, Sections 11.1–11.2 & 11.4 (pp. 239–245, 248)',
      },
    ],
    sourceCitation:
      'NVMe-MI Rev 2.2, Sec 2.2 Fig. 16 (p. 36), Sec 8.2 (pp. 166–173), App A Fig. 199 (pp. 198–202)',
  },
  {
    id: 'nvme-mi-aem-buffer',
    name: 'Management Endpoint Buffer, PDA & AEM Engine',
    shortLabel: 'ME Buffer & AEM',
    category: 'management-buffer',
    planeTags: ['oob-management'],
    parentId: 'nvme-mi-endpoint',
    zoneColor: '#D97706',
    iconType: 'activity',
    summary:
      'Manages ME Buffer Read/Write, Persistent Data Area (PDA), and Asynchronous Event Messages (AEM) to BMC',
    physicalAnchorIds: ['ssd-dram-write-buffer', 'nand-package'],
    visualArchetype: 'queue-ring',
    specs: [
      { label: 'ME Buffer Ops', value: 'Opcodes 0Ah Read / 0Bh Write' },
      { label: 'Persistent Area', value: 'PDA 0Dh–0Fh (4K/512B/Byte)' },
      { label: 'BMC Alert Push', value: 'NMIMT=5h AEM (<= 4 KiB List)' },
      { label: 'Sanitize Hook', value: 'Auto-Zeroed on Subsystem Sanitize' },
    ],
    deepDetails:
      'Houses three OOB state engines inside the Management Endpoint: (1) Management Endpoint Buffer (opcodes 0Ah Read / 0Bh Write, referenced by NMH.MEB=1b) for staging large command/response payloads and automatically zeroed upon NVM Subsystem Sanitize (returning Management Endpoint Buffer Cleared Due to Sanitize); (2) NVMe-MI Persistent Data Area (PDA, opcodes 0Dh Read / 0Eh Write / 0Fh Write Zeroes with DFORMAT 4KiB/512B/Byte) stored in non-volatile memory and cleared to 0h by sanitize; and (3) Asynchronous Event Message (AEM, NMIMT=5h) engine implementing AE Armed / AE Disarmed states, AEM Delay & Transmission Intervals, AE Occurrence List (up to 4 KiB, Overflow AEOLO bit), and AE Sync via Configuration Set/Get Identifier 04h.',
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'AEM Occurrence Queue & ME Buffer Staging Slots',
      subtitle: 'Armed AE Occurrence List (NMIMT=5h) + ME Buffer / PDA segments',
      capacity: 8,
      circular: true,
      pointers: [
        { id: 'aem-arm-ptr', label: 'AE_ARMED_HEAD', index: 0, color: '#D97706' },
        { id: 'aem-tx-ptr', label: 'AEM_TX_TAIL', index: 3, color: '#0891B2' },
      ],
      slots: [
        {
          index: 0,
          id: 'aem-slot-0',
          label: 'ME Buf [0x0000]',
          hex: 'MEB=0',
          state: 'completed',
          meta: 'Staging buffer ready (zeroed on Sanitize)',
        },
        {
          index: 1,
          id: 'aem-slot-1',
          label: 'PDA [DFMT=1h]',
          hex: '4KiB NV',
          state: 'active',
          meta: 'Persistent Data Area (0Dh/0Eh/0Fh)',
        },
        {
          index: 2,
          id: 'aem-slot-2',
          label: 'AE: Health Chg',
          hex: 'CHSCF',
          state: 'queued',
          meta: 'Controller Health Status Changed',
        },
        {
          index: 3,
          id: 'aem-slot-3',
          label: 'AE: Thermal',
          hex: 'CTEMP',
          state: 'free',
          meta: 'Composite Temp threshold event',
        },
        {
          index: 4,
          id: 'aem-slot-4',
          label: 'AE: Sanitize',
          hex: 'LOG81h',
          state: 'free',
          meta: 'Sanitize completion / MEB zeroed',
        },
        {
          index: 5,
          id: 'aem-slot-5',
          label: 'AE: FW Activate',
          hex: 'FWACT',
          state: 'free',
          meta: 'Firmware activation event',
        },
        {
          index: 6,
          id: 'aem-slot-6',
          label: 'AE: Link/Port',
          hex: 'PORT',
          state: 'free',
          meta: 'PCIe link state change',
        },
        {
          index: 7,
          id: 'aem-slot-7',
          label: 'AE: Overflow',
          hex: 'AEOLO=0',
          state: 'reserved',
          meta: '4 KiB AE Occurrence List guard',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 4.2.3 (ME Buffer), Section 4.4 (AEM Fig. 60–61), Section 5.4–5.5, 5.7 (PDA)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'ME Buffer R/W (0Ah / 0Bh)',
            offset: 'NMD0 DOFST / NMD1 DLEN',
            description:
              'Reads/writes ME Buffer at byte offset DOFST; sanitize zeros buffer and triggers Cleared Due to Sanitize status.',
          },
          {
            name: 'PDA (0Dh / 0Eh / 0Fh)',
            offset: 'Byte 05 DFORMAT',
            value: '1h=4KiB, 2h=512B, 3h=Byte',
            description:
              'Non-volatile Persistent Data Area; cleared to 0h after successful NVM Subsystem sanitize.',
          },
          {
            name: 'AEM Occurrence List',
            offset: 'Bytes 05:00 Header',
            bits: 'AEOLO [23], AEOLTL [22:0]',
            description:
              'Delivered unsolicited to last AE Arm Requester EID (NMIMT=5h, TO=1b); >4 KiB sets AEOLO=1b requiring AE Sync.',
          },
        ],
        notes:
          'AEM enables push-based BMC alerts without continuous SMBus polling; ME Buffer allows staging payloads larger than single MCTP transfers.',
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 4.2.3 (pp. 66–67), Sec 4.4 (pp. 81–86), Sec 5.4–5.5 (pp. 114–117), Sec 5.7 (pp. 121–124)',
      },
    ],
    sourceCitation:
      'NVMe-MI Rev 2.2, Sec 4.2.3 (pp. 66–67), Sec 4.4 Fig. 60–61 (pp. 81–86), Sec 5.4–5.7 (pp. 114–124)',
  },
  {
    id: 'tcg-tper-subsystem',
    name: 'TCG Trusted Peripheral (TPer) Subsystem',
    shortLabel: 'TCG TPer',
    category: 'security-processor',
    planeTags: ['security-crypto'],
    parentId: 'oob-security-root',
    zoneColor: '#7C3AED',
    iconType: 'shield',
    summary:
      'Implements TCG Core 2.01 / Opal 2.30 over NVMe Security Send/Receive (Protocols 01h/02h)',
    physicalAnchorIds: ['ssd-embedded-cores', 'crypto-xts-aes-engine'],
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'NVMe Opcodes', value: '81h Sec Send / 82h Sec Recv' },
      { label: 'Sec Protocols', value: '00h FIPS · 01h TCG · 02h Reset' },
      { label: 'SSC Profile', value: 'Opal v2.30 (0203h) + Single User' },
      { label: 'DataStore Size', value: '>= 10 MiB Non-Volatile Table' },
    ],
    deepDetails:
      'Cryptographic policy processor embedded inside the SSD controller implementing the TCG Storage Architecture Core 2.01 and Opal SSC 2.30 Trusted Peripheral (TPer) model. Terminates NVMe Admin Security Send (opcode 81h) and Security Receive (opcode 82h) commands carrying Security Protocols 00h (Supported Protocols / FIPS 140), 01h (TCG Storage Architecture / IF-SEND & IF-RECV), 02h (Stack Protocol Reset / TPER_RESET), and EAh (NVMe Security), and contains the Session Manager, Admin SP, and Locking SP.',
    specOverlays: [
      {
        specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
        sectionRef: 'Section 2 & 3.1–3.3 (Opal Overview, Protocols 00h/01h/02h)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Security Protocol 00h/01h/02h',
            bits: 'CDW10[31:24] SECP',
            value: '00h, 01h, 02h',
            description:
              'IF-RECV supports 00h/01h/02h; IF-SEND supports 01h (TCG Synchronous Protocol) and 02h (TPER_RESET on ComID 0004h).',
          },
          {
            name: 'Opal SSC V2 Feature (0x0203)',
            value: 'Feature Code 0x0203',
            description:
              'Level 0 Discovery (ComID 0x0001, SECP 01h) advertises TPer (0x0001), Locking (0x0002), Geometry (0x0003), Opal V2 (0x0203), and Data Removal (0x0404).',
          },
        ],
        notes:
          'Maps SCSI Security Protocol In/Out (SPC-5) semantics directly onto NVMe Admin opcodes 82h (Security Receive) and 81h (Security Send).',
        sourceCitation:
          'TCG Opal v2.30, Sec 3.1–3.3 (pp. 19–30); NVMe Base Rev 2.4, Sec 5.2.28–5.2.29 (pp. 480–482)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 12.1 (SEC-13) & Section 12.5 (TCG-FEATURE-1..9)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Opal 2.0+ & Single User Mode',
            value: 'TCG-FEATURE-1 / -2',
            description:
              'When TCG is supported, mandates Opal 2 (0203h), Single User Mode, Shadow MBR (disabled by default), >=10 MiB DataStore, PSID, and Block SID.',
          },
        ],
        notes: 'PSK Secure Messaging is strongly discouraged (TCG-FEATURE-9).',
        sourceCitation:
          'OCP DSSD v2.8, Section 12.1 SEC-13 (p. 249) & Section 12.5 (pp. 261–265)',
      },
    ],
    sourceCitation:
      'TCG Opal v2.30, Sec 2–3 (pp. 17–32); NVMe Base Rev 2.4, Sec 5.2.28–29 (pp. 480–482); OCP DSSD v2.8, Sec 12.5 (pp. 261–265)',
  },
  {
    id: 'tcg-session-manager',
    name: 'TCG Session Manager & ComID Dispatcher',
    shortLabel: 'TCG Session Mgr',
    category: 'session-engine',
    planeTags: ['security-crypto', 'control-admin'],
    parentId: 'tcg-tper-subsystem',
    zoneColor: '#7C3AED',
    iconType: 'workflow',
    summary:
      'Handles Level 0 Discovery, ComID allocation, Sync/Async packet framing, and SP session state machines',
    physicalAnchorIds: ['ssd-embedded-cores', 'ssd-dram-write-buffer'],
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'Static ComIDs', value: '0001h L0 Disc · 0004h TPER_RESET' },
      { label: 'Dynamic ComIDs', value: '1000h–FFFFh Sync Sessions' },
      { label: 'MaxComPacket', value: '>= 2,048 B (Token >= 1,992 B)' },
      { label: 'Packet Framing', value: 'ComPacket -> Packet (TSN:HSN)' },
    ],
    deepDetails:
      'Parses and emits TCG ComPacket / Packet / Data Subpacket frames (Minimum MaxComPacketSize 2048 B, MaxPacketSize 2028 B, MaxIndTokenSize 1992 B) and tokenized method byte streams (Tiny/Short/Medium/Long atoms, Start/End List, CALL, EOD, EOS). Routes static ComID 0x0001 (Level 0 Discovery), ComID 0x0004 (TPER_RESET on Protocol 0x02), and dynamic/static ComIDs 0x1000–0xFFFF to Session Manager methods: Properties, StartSession (HostSessionID, SPID, Write, HostChallenge, HostSigningAuthority), SyncSession (TSN:HSN), and CloseSession.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'TCG ComPacket Routing Header (ComID + Length)',
      subtitle: 'TCG Core 2.01 Table 17 (ComID, ComIDExt, Length) over IF-SEND/IF-RECV',
      bitWidth: 64,
      fields: [
        {
          id: 'tcg-cp-length',
          name: 'ComPacket Length',
          msb: 63,
          lsb: 32,
          valueHex: '00000040h',
          description:
            'Bytes 19:16 of ComPacket header: payload length in bytes containing Packet(s) and Data Subpacket(s).',
        },
        {
          id: 'tcg-cp-comidext',
          name: 'ComID Extension',
          msb: 31,
          lsb: 16,
          valueHex: '0000h',
          description:
            'Bytes 07:06 of ComPacket header: 0000h for all statically allocated ComIDs.',
        },
        {
          id: 'tcg-cp-comid',
          name: 'ComID',
          msb: 15,
          lsb: 0,
          valueHex: '0001h',
          description:
            'Bytes 05:04 of ComPacket header: 0001h=Level 0 Discovery, 0004h=TPER_RESET, 1000h..FFFFh=ComID Management.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'TCG Storage Architecture Core Specification, Version 2.01',
        sectionRef: 'Section 3.2.3.2–3.2.3.4 (Tables 17–20: ComPacket, Packet, Subpacket)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'ComPacket Header',
            offset: 'Bytes 00–19',
            description:
              'Reserved (0..3), ComID (4..5), ComID Extension (6..7), OutstandingData (8..11), MinTransfer (12..15), Length (16..19).',
          },
          {
            name: 'Packet Header',
            offset: 'Bytes 00–23 (payload)',
            description:
              'Session (TSN[0..3]:HSN[4..7]), SeqNumber (8..11), AckType (14..15: 0001h=ACK, 0002h=NAK), Acknowledgement (16..19), Length (20..23).',
          },
          {
            name: 'Subpacket Header',
            offset: 'Bytes 00–11',
            description:
              'Kind (6..7: 0000h=Data, 8001h=Credit Control), Length (8..11) + 4-byte alignment padding.',
          },
        ],
        notes:
          'One interface command payload holds at most one ComPacket; TPer returns RESPONSE_OVERFLOW if response exceeds MaxComPacketSize.',
        sourceCitation:
          'TCG Core v2.01, Section 3.2.3.1–3.2.3.4, Tables 17–20 (pp. 39–44)',
      },
      {
        specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
        sectionRef: 'Section 3.1.1, 3.2.3 (Table 13), 3.3.3 (Table 14), 4.1 (Table 17)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'ComID Table 14',
            value: '0001h / 0004h / 1000h–FFFFh',
            description:
              '0001h=Level 0 Discovery, 0004h=TPER_RESET (SECP 02h), 0800h–0FFFh=Vendor Unique, 1000h–FFFFh=ComID Management.',
          },
          {
            name: 'Properties (Table 17)',
            value: 'MaxComPacketSize >= 2048',
            description:
              'MaxPacketSize >= 2028, MaxIndTokenSize >= 1992, MaxSessions >= 1, MaxAuthentications >= 2.',
          },
        ],
        notes:
          'Supports Synchronous Protocol; StartSession opens authenticated SP sessions against Admin SP or Locking SP.',
        sourceCitation:
          'TCG Opal v2.30, Sec 3.1.1 (pp. 19–24), Sec 3.2.3–3.3.3 (pp. 28–30), Sec 4.1 (pp. 33–35)',
      },
    ],
    sourceCitation:
      'TCG Core v2.01, Sec 3.2.3 (pp. 39–44); TCG Opal v2.30, Sec 3.3.3 & 4.1 (pp. 29–35)',
  },
  {
    id: 'tcg-admin-sp',
    name: 'TCG Opal Admin SP (SID / PSID / Lifecycle)',
    shortLabel: 'TCG Admin SP',
    category: 'security-provider',
    planeTags: ['security-crypto', 'mutation-fault'],
    parentId: 'tcg-tper-subsystem',
    zoneColor: '#7C3AED',
    iconType: 'key',
    summary:
      'Owns SP lifecycle (Issued/Manufactured), SID/PSID authorities, Activate(LockingSP), and Revert/RevertSP',
    physicalAnchorIds: ['ssd-embedded-cores', 'ssd-nor-spi-boot'],
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'Admin SP UID', value: '00 00 02 05 00 00 00 01' },
      { label: 'Authorities', value: 'SID · MSID · Makers · PSID' },
      { label: 'PSID Entropy', value: '32-Char ASCII (>= 160-bit)' },
      { label: 'Brute-Force Guard', value: 'TryLimit=10 · 100–250 ms KDF' },
    ],
    deepDetails:
      'Primary governance Security Provider (UID 00 00 02 05 00 00 00 01) instantiated in the Manufactured state at factory. Manages the SP table (tracking Locking SP UID 00 00 02 05 00 00 00 02 from Manufactured-Inactive to Manufactured via Activate), TPerInfo, Authority table (Anybody, Admins, Makers, SID UID 00 00 00 09 00 00 00 06, Admin1), and C_PIN table (C_PIN_SID UID 00 00 00 0B 00 00 00 01, C_PIN_MSID UID 00 00 00 0B 00 00 84 02). Enforces OCP TryLimit=10, Persistence=FALSE, 100–250 ms cryptographic KDF auth delay, and Physical Presence SID (PSID: 32 ASCII chars, >=160-bit entropy) Revert to Original Factory State.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Admin SP Objects, Authorities & Lifecycle State',
      subtitle: 'TCG Opal 2.30 Admin SP tables (SP, Authority, C_PIN, PSID)',
      sourceColumnLabel: 'TCG Object / Authority',
      targetColumnLabel: 'Lifecycle / Policy State',
      metaColumnLabel: 'Constraints & Method',
      entries: [
        {
          id: 'admin-sp-obj',
          sourceKey: 'Admin SP (SP Table)',
          sourceHex: '00000205 00000001',
          targetValue: 'Manufactured (Active)',
          targetHex: 'Frozen=FALSE',
          meta: 'Revert -> Original Factory State',
          status: 'valid',
        },
        {
          id: 'locking-sp-obj',
          sourceKey: 'Locking SP (SP Table)',
          sourceHex: '00000205 00000002',
          targetValue: 'Manufactured-Inactive',
          targetHex: 'LockingEnabled=0',
          meta: 'SID invokes Activate()',
          status: 'pending',
        },
        {
          id: 'auth-sid',
          sourceKey: 'SID / C_PIN_SID',
          sourceHex: '0000000B 00000001',
          targetValue: 'Take Ownership Authority',
          targetHex: 'TryLimit=10',
          meta: 'Persistence=FALSE (OCP)',
          status: 'valid',
        },
        {
          id: 'auth-msid',
          sourceKey: 'MSID / C_PIN_MSID',
          sourceHex: '0000000B 00008402',
          targetValue: 'Initial Factory PIN Readout',
          targetHex: 'Anybody Get(PIN)',
          meta: 'Opal Take Ownership bootstrap',
          status: 'hit',
        },
        {
          id: 'auth-psid',
          sourceKey: 'PSID (Physical Label)',
          sourceHex: '32-char >=160b',
          targetValue: 'Factory Revert Armed',
          targetHex: 'Hashed/KDF verify',
          meta: 'AdminSP.Revert() -> Erase MEKs',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
        sectionRef: 'Section 4.2 (Tables 18, 24, 25, 29), Section 5.1.1–5.1.2, Section 5.2',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Admin SP UID',
            value: '00 00 02 05 00 00 00 01',
            description: 'SP table row representing Admin SP (LifeCycle = Manufactured).',
          },
          {
            name: 'Locking SP UID',
            value: '00 00 02 05 00 00 00 02',
            description:
              'Transitions from Manufactured-Inactive to Manufactured upon Activate() by SID.',
          },
          {
            name: 'C_PIN_SID / C_PIN_MSID',
            value: '0000000B 00000001 / 00008402',
            description:
              'MSID PIN readable by Anybody for automated ownership takeover; Revert restores Original Factory State and eradicates MEKs.',
          },
        ],
        notes:
          'ActiveDataRemovalMechanism (UID 00 00 00 05 00 00 04 20) selects Overwrite (0), Block Erase (1), or Cryptographic Erase (2).',
        sourceCitation:
          'TCG Opal v2.30, Sec 4.2 (pp. 35–51), Sec 5.1.1–5.1.2 (pp. 91–93), Sec 5.2 (pp. 95–98)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 12.5.5 (TCG-AUTH-3/5) & Section 12.5.8 (TCG-PSID-1..5)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'TCG-PSID-1 / -2 / -4',
            value: '32 ASCII chars (>=160b entropy)',
            description:
              'Excludes visually ambiguous I, l, O, o, 0, 1; stored only hashed/KDF-verified in firmware and printed on physical label.',
          },
          {
            name: 'TCG-AUTH-3 / -5',
            value: 'TryLimit=10, Persistence=FALSE',
            description:
              'Auth delay 100–250 ms enforced cryptographically without blocking normal I/O.',
          },
        ],
        notes:
          'Block SID Authentication (TCG-FEATURE-1) prevents unauthorized SID authentication after BIOS/pre-boot handoff.',
        sourceCitation:
          'OCP DSSD v2.8, Section 12.5.5 & 12.5.8 (pp. 263–265)',
      },
    ],
    sourceCitation:
      'TCG Opal v2.30, Sec 4.2 & 5.1–5.2 (pp. 35–51, 91–98); OCP DSSD v2.8, Sec 12.5.5 & 12.5.8 (pp. 263–265)',
  },
  {
    id: 'tcg-locking-sp',
    name: 'TCG Opal Locking SP & Band Access Control',
    shortLabel: 'TCG Locking SP',
    category: 'security-provider',
    planeTags: ['security-crypto', 'in-band-data'],
    parentId: 'tcg-tper-subsystem',
    zoneColor: '#7C3AED',
    iconType: 'lock',
    summary:
      'Enforces per-namespace Locking Ranges (16+ per NS), Read/WriteLockEnabled, MBR Shadow, and Cryptographic Erase',
    physicalAnchorIds: ['crypto-xts-aes-engine', 'ssd-embedded-cores'],
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'Locking SP UID', value: '00 00 02 05 00 00 00 02' },
      { label: 'Locking Bands', value: 'Global + >= 16 Ranges / NS' },
      { label: 'Shadow MBR', value: '>= 128 MiB Pre-Boot Region' },
      { label: 'Crypto Erase', value: 'GenKey (10h) / RevertSP (11h)' },
    ],
    metrics: [
      {
        label: 'Locking Bands',
        shortLabel: '≥ 16 Bands/NS',
        value: 'Global + ≥ 16 Ranges / Namespace',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'OCP TCG-LOCKING-1/7 mandate ≥ 16 locking ranges, ≥ 4 Admins, ≥ 16 Users, and K_AES_256 MEKs',
        sourceCitation: 'OCP DSSD v2.8, Sec. 12.5.7 TCG-LOCKING-1..7 (pp. 264-265); TCG Opal v2.30 Sec. 4.3.5 (pp. 85-90)',
      },
      {
        label: 'Crypto Erase',
        shortLabel: 'Instant CE',
        value: 'Instant MEK rotation (GenKey / RevertSP)',
        category: 'latency',
        benchmarkNote: 'Destroying per-band K_AES_256 MEKs renders encrypted NAND blocks instantaneously unreadable',
        sourceCitation: 'TCG Opal v2.30, Sec. 5.1.3 (pp. 94-95); Inside SSDs (2nd Ed.), Ch. 13.3-13.4 (pp. 482-486)',
      },
    ],
    deepDetails:
      'Governs LBA-range access control and per-band Media Encryption Keys (MEKs) once activated. Implements LockingInfo (UID 00 00 08 01 00 00 00 01, MaxRanges >= 8 in Opal / >= 16 per namespace in OCP DSSD 2.8), Locking table (GlobalRange 00 00 08 02 00 00 00 01 and Range1..RangeN 00 00 08 02 00 03 NN NN with RangeStart, RangeLength, ReadLockEnabled, WriteLockEnabled, ReadLocked, WriteLocked, LockOnReset {Power Cycle, Programmatic}, ActiveKey), MBRControl (00 00 08 03 00 00 00 01 Enable/Done/DoneOnReset) + >=128 MiB Shadow MBR byte table (00 00 08 04), K_AES_256 key objects (00 00 08 06 ...), >=10 MiB DataStore, and MethodIDs GenKey (00 00 00 06 00 00 00 10) and RevertSP (00 00 00 06 00 00 00 11).',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Locking SP Range Table & Shadow MBR Control',
      subtitle: 'LBA Ranges -> ActiveKey (K_AES_256) & LockOnReset state',
      sourceColumnLabel: 'Locking Object / UID',
      targetColumnLabel: 'Key / Range Policy',
      metaColumnLabel: 'Lock & Reset State',
      entries: [
        {
          id: 'lock-global-range',
          sourceKey: 'Locking_GlobalRange',
          sourceHex: '00000802 00000001',
          targetValue: 'K_AES_256_GlobalRange_Key',
          targetHex: '00000806 00000001',
          meta: 'RLockEn=F WLockEn=F | LOR={0}',
          status: 'valid',
        },
        {
          id: 'lock-range-1',
          sourceKey: 'Locking_Range1',
          sourceHex: '00000802 00030001',
          targetValue: 'K_AES_256_Range1_Key',
          targetHex: '00000806 00030001',
          meta: 'RLockEn=T WLockEn=T | Locked=F',
          status: 'hit',
        },
        {
          id: 'lock-range-2',
          sourceKey: 'Locking_Range2',
          sourceHex: '00000802 00030002',
          targetValue: 'K_AES_256_Range2_Key',
          targetHex: '00000806 00030002',
          meta: 'RLockEn=T WLockEn=T | LOR={0,3}',
          status: 'pending',
        },
        {
          id: 'lock-mbr-ctrl',
          sourceKey: 'MBRControl / Shadow MBR',
          sourceHex: '00000803 00000001',
          targetValue: 'MBR >=128 MiB (0x08000000)',
          targetHex: 'Enable=F, Done=F',
          meta: 'DoneOnReset={Power Cycle}',
          status: 'invalidated',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
        sectionRef: 'Section 4.3.1.5 (Table 37) & Section 4.3.5 (Tables 43–48) & Section 5.1.3',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Locking Table (0x00000802)',
            value: 'GlobalRange + Range1..RangeN',
            description:
              'Per-band RangeStart/RangeLength (Geometry Alignment check), ReadLockEnabled/WriteLockEnabled, ReadLocked/WriteLocked, LockOnReset, ActiveKey.',
          },
          {
            name: 'MBRControl (0x00000803) & MBR (0x00000804)',
            size: '>= 128 MiB (0x08000000)',
            description:
              'When Enable=TRUE and Done=FALSE, LBA 0..128 MiB reads redirect to pre-boot Shadow MBR until authenticated host sets Done=TRUE.',
          },
          {
            name: 'GenKey (0x00000006 00000010) / RevertSP (0x11)',
            value: 'K_AES_256 (0x00000806)',
            description:
              'GenKey rotates a band MEK (instant cryptographic band erase); RevertSP eradicates all band MEKs (optionally KeepGlobalRangeKey).',
          },
        ],
        notes:
          'When Range Crossing Behavior bit is 1, host I/O spanning multiple unlocked Locking ranges is terminated with Other Invalid Command Parameter.',
        sourceCitation:
          'TCG Opal v2.30, Sec 4.3.1.5 Table 37 (p. 55), Sec 4.3.5–4.3.8 (pp. 85–90), Sec 5.1.3 (pp. 94–95)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 12.5.7 (TCG-LOCKING-1..7) & Table 12.5 (TCG-FEATURE-7/8)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'MaxRanges >= 16 / NS',
            value: 'TCG-LOCKING-1 / -7',
            description:
              'Supports >=16 Locking Ranges per namespace, >=4 Admins, >=16 Users, mandatory K_AES_256 (never readable by host), and Power Cycle mandatory in LockOnReset.',
          },
        ],
        notes:
          'Shadow MBR is mandatory in OCP DSSD 2.8 and disabled by default (TCG-FEATURE-8).',
        sourceCitation:
          'OCP DSSD v2.8, Section 12.5 (p. 261) & Section 12.5.7 (pp. 264–265)',
      },
    ],
    sourceCitation:
      'TCG Opal v2.30, Sec 4.3.5–4.3.8 & 5.1.3 (pp. 85–95); OCP DSSD v2.8, Sec 12.5.7 (pp. 264–265)',
  },
  {
    id: 'crypto-xts-aes-engine',
    name: 'Inline Hardware AES-XTS-256 & Key-Per-I/O Engine',
    shortLabel: 'AES-XTS Engine',
    category: 'crypto-engine',
    planeTags: ['security-crypto', 'in-band-data'],
    parentId: 'oob-security-root',
    zoneColor: '#7C3AED',
    iconType: 'key-round',
    summary:
      'Encrypts/decrypts user data inline at wire speed using per-band MEK or NVMe Key-Per-I/O keys (FIPS 140)',
    physicalAnchorIds: ['ssd-axi-noc-crossbar', 'ssd-nand-channel-ctrl'],
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'Cipher Engine', value: 'XTS-AES-256/512 · AES-GCM-256' },
      { label: 'Line Throughput', value: '32–64 GB/s Zero-Stall Inline' },
      { label: 'Key Selection', value: 'Opal Band MEK + NVMe KPIOTAG' },
      { label: 'FIPS Boundary', value: 'FIPS 140-3 L2 · SP 800-90 DRNG' },
    ],
    metrics: [
      {
        label: 'AES-256-XTS',
        shortLabel: 'AES-256 0-Cyc',
        value: 'Line-rate 0-cycle (32–64 GB/s)',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Inline hardware XTS-AES-256 / Key-Per-I/O (16-bit KPIOTAG) runs at full datapath bandwidth',
        sourceCitation: 'OCP DSSD v2.8, Sec. 12.1 SEC-2/4/7/8 (p. 249); NVMe Base Rev 2.4 Sec. 8.1.15 (pp. 684-685)',
      },
      {
        label: 'FIPS Boundary',
        shortLabel: 'FIPS 140-3 L2',
        value: 'FIPS 140-3 Level 2 · SP 800-90 DRNG',
        category: 'reliability',
        highlight: true,
        benchmarkNote: 'Write-only K_AES_256 keyslots (TCG-LOCKING-4) support instant hardware zeroization on Sanitize',
        sourceCitation: 'OCP DSSD v2.8, Sec. 12.1 & 12.5.6-12.5.7 (pp. 249, 264)',
      },
    ],
    deepDetails:
      'Inline hardware cryptographic pipeline sitting in the datapath between host DMA and flash media. Implements NIST SP 800-38E / IEEE 1619 XTS-AES-256 (or AES-256-GCM per NIST SP 800-38D) inside a FIPS 140-3 Level 2 capable cryptographic boundary seeded by NIST SP 800-90A/B/C DRNG. Selects keyslot per LBA range from TCG Locking SP K_AES_256 MEKs or per-I/O command using NVMe Base 2.4 Key Per I/O (Identify Controller KPIOS, Namespace KPIOSNS/KPIOENS, Submission Queue Entry CETYPE=1h KPIOTAG & CEV=16-bit KEYTAG). Supports instant hardware zeroization for TCG GenKey/Revert and NVMe Sanitize Crypto Erase.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'Inline Hardware AES-XTS-256 Keyslot Matrix (16 Slots)',
      subtitle: 'Per-band MEK slots (Global + Range 1..11) & Key-Per-I/O KPIOTAG slots',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'active-xts256', label: 'Active AES-XTS-256', color: '#059669' },
        { state: 'locked', label: 'Locked (Key Masked)', color: '#7C3AED' },
        { state: 'kpio-tag', label: 'Key-Per-I/O Tag', color: '#2563EB' },
        { state: 'zeroized', label: 'Zeroized (Crypto Erase)', color: '#E11D48' },
      ],
      cells: [
        {
          id: 'mek-slot-00',
          row: 0,
          col: 0,
          label: 'Global MEK',
          hex: 'KS00',
          state: 'active-xts256',
          tooltip: 'K_AES_256_GlobalRange_Key (XTS-AES-256 active)',
        },
        {
          id: 'mek-slot-01',
          row: 0,
          col: 1,
          label: 'Range 1',
          hex: 'KS01',
          state: 'active-xts256',
          tooltip: 'K_AES_256_Range1_Key (unlocked R/W)',
        },
        {
          id: 'mek-slot-02',
          row: 0,
          col: 2,
          label: 'Range 2',
          hex: 'KS02',
          state: 'locked',
          tooltip: 'K_AES_256_Range2_Key (masked while Read/WriteLocked)',
        },
        {
          id: 'mek-slot-03',
          row: 0,
          col: 3,
          label: 'Range 3',
          hex: 'KS03',
          state: 'locked',
          tooltip: 'K_AES_256_Range3_Key (masked)',
        },
        {
          id: 'mek-slot-04',
          row: 1,
          col: 0,
          label: 'Range 4',
          hex: 'KS04',
          state: 'active-xts256',
          tooltip: 'K_AES_256_Range4_Key (active)',
        },
        {
          id: 'mek-slot-05',
          row: 1,
          col: 1,
          label: 'Range 5',
          hex: 'KS05',
          state: 'locked',
          tooltip: 'K_AES_256_Range5_Key',
        },
        {
          id: 'mek-slot-06',
          row: 1,
          col: 2,
          label: 'Range 6',
          hex: 'KS06',
          state: 'locked',
          tooltip: 'K_AES_256_Range6_Key',
        },
        {
          id: 'mek-slot-07',
          row: 1,
          col: 3,
          label: 'Range 7',
          hex: 'KS07',
          state: 'zeroized',
          tooltip: 'Erased via GenKey / Sanitize Crypto Erase',
        },
        {
          id: 'mek-slot-08',
          row: 2,
          col: 0,
          label: 'Range 8',
          hex: 'KS08',
          state: 'locked',
          tooltip: 'K_AES_256_Range8_Key',
        },
        {
          id: 'mek-slot-09',
          row: 2,
          col: 1,
          label: 'Range 9',
          hex: 'KS09',
          state: 'locked',
          tooltip: 'K_AES_256_Range9_Key',
        },
        {
          id: 'mek-slot-10',
          row: 2,
          col: 2,
          label: 'Range 10',
          hex: 'KS10',
          state: 'locked',
          tooltip: 'K_AES_256_Range10_Key',
        },
        {
          id: 'mek-slot-11',
          row: 2,
          col: 3,
          label: 'Range 11',
          hex: 'KS11',
          state: 'locked',
          tooltip: 'K_AES_256_Range11_Key',
        },
        {
          id: 'mek-slot-12',
          row: 3,
          col: 0,
          label: 'KPIO #1',
          hex: 'TAG:01',
          state: 'kpio-tag',
          tooltip: 'Key Per I/O CETYPE=1h (KPIOTAG), CEV=0001h',
        },
        {
          id: 'mek-slot-13',
          row: 3,
          col: 1,
          label: 'KPIO #2',
          hex: 'TAG:02',
          state: 'kpio-tag',
          tooltip: 'Key Per I/O CETYPE=1h (KPIOTAG), CEV=0002h',
        },
        {
          id: 'mek-slot-14',
          row: 3,
          col: 2,
          label: 'KPIO #3',
          hex: 'TAG:03',
          state: 'kpio-tag',
          tooltip: 'Key Per I/O CETYPE=1h (KPIOTAG), CEV=0003h',
        },
        {
          id: 'mek-slot-15',
          row: 3,
          col: 3,
          label: 'KPIO #4',
          hex: 'TAG:04',
          state: 'zeroized',
          tooltip: 'Unassigned / zeroized Key Per I/O tag slot',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 12.1 (SEC-2, SEC-4, SEC-7, SEC-8) & Section 12.5.6–12.5.7',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'XTS-AES-256 / AES-256-GCM',
            value: 'NIST SP 800-38E / 800-38D',
            description:
              'Mandatory hardware inline encryption; prevents firmware tampering and satisfies FIPS 140-3 Level 2 with NIST SP 800-90A/B/C DRNG.',
          },
          {
            name: 'TCG-LOCKING-4',
            value: 'Write-Only Keyslots',
            description:
              'K_AES_256 key columns are never readable by host or accessible outside the cryptographic module.',
          },
        ],
        notes:
          'User-supplied Opal passwords seed extra entropy into the DRNG (TCG-CRYPTO-1).',
        sourceCitation:
          'OCP DSSD v2.8, Sec 12.1 SEC-2/4/7/8 (p. 249), Sec 12.5.6–12.5.7 (p. 264)',
      },
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 8.1.15, Figure 734 (Key Per I/O CETYPE / CEV)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'CETYPE = 1h (KPIOTAG)',
            bits: 'SQE CDW3/12 CETYPE',
            value: '1h -> CEV = 16-bit KEYTAG',
            description:
              'Selects namespace-specific 16-bit encryption key tag for per-I/O encryption/decryption when KPIOENS=1.',
          },
        ],
        notes:
          'Does not apply to RPMBs or Boot Partitions; reserved CETYPE when KPIOENS=1 aborts with Invalid Field in Command.',
        sourceCitation:
          'NVMe Base Rev 2.4, Section 8.1.15, Figure 734 (pp. 684–685)',
      },
      {
        specName: 'Inside Solid State Drives (SSDs), Second Edition',
        sectionRef: 'Chapter 13 (Protecting SSD Data Against Attacks, Sec 13.3–13.4)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Inline Hardware AES Core',
            description:
              'Hardware AES key generator and encryption core integrated in the SSD controller datapath for wire-speed SED performance.',
          },
        ],
        notes:
          'Separates media data encryption from flash scrambling (Sec 9.1.3.6) so cryptographic key destruction renders all NAND blocks unreadable instantaneously.',
        sourceCitation:
          'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 9.1.3.6 (p. 257) & Ch. 13.3–13.4 (pp. 482–486)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8, Sec 12.1 & 12.5.6–7 (pp. 249, 264); NVMe Base Rev 2.4, Sec 8.1.15 (pp. 684–685); Inside SSDs 2e, Ch. 13 (pp. 482–486)',
  },
  {
    id: 'spdm-dice-rot',
    name: 'DICE Hardware RoT, Secure Boot & SPDM 1.4 Engine',
    shortLabel: 'DICE & SPDM 1.4',
    category: 'attestation-engine',
    planeTags: ['security-crypto', 'oob-management'],
    parentId: 'oob-security-root',
    zoneColor: '#7C3AED',
    iconType: 'cpu',
    summary:
      'CNSA 2.0 immutable ROM RoT, DICE measurement chain, and dual-bank SPDM 1.4 device/FW attestation over DOE/MCTP',
    physicalAnchorIds: ['ssd-nor-spi-boot', 'ssd-embedded-cores'],
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'Hardware RoT', value: 'Immutable ROM CRTM + TCG DICE' },
      { label: 'PQC Signatures', value: 'CNSA 1.0 + CNSA 2.0 (ML-DSA-87)' },
      { label: 'Attestation', value: 'SPDM 1.4.1 Dual-Bank + CoRIM' },
      { label: 'Bindings', value: 'PCIe DOE 1.1 · MCTP SMBus/VDM' },
    ],
    metrics: [
      {
        label: 'PQC Attestation',
        shortLabel: 'ML-DSA-87',
        value: 'CNSA 1.0 + CNSA 2.0 (ML-DSA-87)',
        category: 'reliability',
        highlight: true,
        benchmarkNote: 'Dual-bank SPDM 1.4.1 cert chains + signed DICE measurement blocks verified via COSE CoRIM',
        sourceCitation: 'OCP DSSD v2.8, Sec. 12.2-12.3 SBT-1..5 & SPDM-1..23 (pp. 254-260)',
      },
      {
        label: 'Key Revocation',
        shortLabel: '≥ 5 Root Keys',
        value: '≥ 4 key revocations (≥ 5 root keys)',
        category: 'reliability',
        benchmarkNote: 'Immutable ROM CRTM enforces anti-rollback SVN across dual classical + PQC signing keys',
        sourceCitation: 'OCP DSSD v2.8, Sec. 12.1-12.2 SEC-1/3/9 & SBT-4 (pp. 249, 254-255)',
      },
    ],
    deepDetails:
      'Establishes immutable hardware identity and remote attestation. At reset, immutable ROM Core Root of Trust for Measurement (CRTM) verifies dual CNSA 1.0 + CNSA 2.0 (ML-DSA-87) firmware signatures with anti-rollback Security Version Number (SVN) and >=4 key revocations (>=5 keys), deriving layered DICE AliasCert/DeviceCert identities. Serves DMTF SPDM 1.4.1 (backwards compatible to 1.1) and PCI-SIG CMA-SPDM over PCIe Data Object Exchange (DOE Rev 1.1), MCTP over SMBus/I2C, MCTP over I3C, and MCTP over PCIe VDM, exposing dual-bank certificate chains (classical + ML-DSA-87) and signed measurement blocks (00h ROM, 01h mutable FW, 02h HW straps/debug, 03h FW config, 08h HEM) matching vendor CoRIM/COSE Reference Integrity Manifests.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'SPDM 1.4 Dual-Bank Certs & DICE Measurement Slots',
      subtitle: 'OCP DSSD v2.8 Sec 12.2–12.3 (CERT-1..6, SFM-1..9, SPDM-1..23)',
      columns: 4,
      rows: 2,
      legend: [
        { state: 'verified', label: 'Verified / Signed', color: '#059669' },
        { state: 'measured', label: 'Measured (DICE/HEM)', color: '#7C3AED' },
        { state: 'active-bank', label: 'Attesting (SPDM 1.4)', color: '#2563EB' },
        { state: 'revoked', label: 'Revoked / Alert', color: '#E11D48' },
      ],
      cells: [
        {
          id: 'spdm-bank0-cert',
          row: 0,
          col: 0,
          label: 'Bank 0 AliasCert',
          hex: 'CNSA 1.0',
          state: 'verified',
          tooltip: 'Slot 0 classical ECDSA/RSA AliasCert chain + DMTF SAN OID',
        },
        {
          id: 'spdm-bank1-cert',
          row: 0,
          col: 1,
          label: 'Bank 1 PQC Cert',
          hex: 'ML-DSA-87',
          state: 'active-bank',
          tooltip: 'SPDM-20 dual-bank CNSA 2.0 post-quantum certificate chain',
        },
        {
          id: 'spdm-meas-00',
          row: 0,
          col: 2,
          label: 'Meas [00h]',
          hex: 'ROM CRTM',
          state: 'verified',
          tooltip: 'DMTFSpecMeasurementValueType 00h: immutable ROM digest',
        },
        {
          id: 'spdm-meas-01',
          row: 0,
          col: 3,
          label: 'Meas [01h]',
          hex: 'Mutable FW',
          state: 'measured',
          tooltip: 'DMTFSpecMeasurementValueType 01h: active firmware digest (Required)',
        },
        {
          id: 'spdm-meas-02',
          row: 1,
          col: 0,
          label: 'Meas [02h]',
          hex: 'HW Straps',
          state: 'measured',
          tooltip: '02h: hardware configuration, straps & debug port lock state',
        },
        {
          id: 'spdm-meas-03',
          row: 1,
          col: 1,
          label: 'Meas [03h]',
          hex: 'FW Policy',
          state: 'measured',
          tooltip: '03h: configurable firmware policy digest',
        },
        {
          id: 'spdm-meas-08',
          row: 1,
          col: 2,
          label: 'Meas [08h]',
          hex: 'HEM + SVN',
          state: 'verified',
          tooltip: '08h: Hash-Extend Measurement (Required) + anti-rollback SVN',
        },
        {
          id: 'spdm-corim',
          row: 1,
          col: 3,
          label: 'CoRIM / COSE',
          hex: 'RIM OK',
          state: 'verified',
          tooltip: 'SFM-4..9: COSE-signed CoRIM CoMID/CoSWID reference manifest',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 12.1 (SEC-1, SEC-3, SEC-9), Section 12.2 (SBT-1..5), Section 12.3 (SPDM-1..23, CERT-1..6, SFM-1..9)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SPDM Responder CAPABILITIES',
            offset: 'Bytes 0..3',
            description:
              'CERT_CAP=1, CHAL_CAP=1, MEAS_CAP=10b (signed), ENCRYPT_CAP=1, KEY_EX_CAP=1, HBEAT_CAP=1, KEY_UPD_CAP=1, CHUNK_CAP=1, MEL_CAP=1, EVENT_CAP=1; HANDSHAKE_IN_THE_CLEAR_CAP=0.',
          },
          {
            name: 'DICE & Dual-Bank Certs',
            value: 'SPDM-20 / CERT-1..6',
            description:
              'Slot 0 AliasCert/DeviceCert with DMTF SAN (Serial, Model, PCI VID); Bank 0 classical + Bank 1 CNSA 2.0 (ML-DSA-87).',
          },
          {
            name: 'Measurement Blocks (SFM-1..9)',
            value: '00h, 01h, 02h, 03h, 08h',
            description:
              'Signed measurement blocks verified against COSE-signed IETF CoRIM (CoMID/CoSWID) without requiring reset after FW activation.',
          },
        ],
        notes:
          'Out-of-order SPDM requests return ErrorCode=RequestResynch (43h) until GET_VERSION; busy responder returns Busy (3h).',
        sourceCitation:
          'OCP DSSD v2.8, Sec 12.1 SEC-1/3/9 (p. 249), Sec 12.2 SBT-1..5 (pp. 254–255), Sec 12.3 SPDM-1..23 / CERT-1..6 / SFM-1..9 (pp. 255–260)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8, Sec 12.1–12.3 (pp. 249, 254–260)',
  },
  {
    id: 'nvme-lockdown-sanitize',
    name: 'Command Lockdown (Log 14h) & Sanitize FSM',
    shortLabel: 'Lockdown/Sanitize',
    category: 'policy-engine',
    planeTags: ['security-crypto', 'mutation-fault', 'control-admin'],
    parentId: 'oob-security-root',
    zoneColor: '#E11D48',
    iconType: 'alert-triangle',
    summary:
      'Enforces OOB/In-band Command & Feature Lockdown and multi-phase Sanitize (Block/Crypto/Overwrite + Log 81h)',
    physicalAnchorIds: ['ssd-host-frontend', 'ssd-embedded-cores'],
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'Lockdown Cmd', value: 'Opcode 24h · Log Page 14h' },
      { label: 'Filter Scopes', value: 'Admin · FID · MI · PCIe (IFC 0–2)' },
      { label: 'Sanitize Cmd', value: 'Opcode 84h · Log Page 81h' },
      { label: 'Erase Modes', value: 'Crypto · Block · Overwrite + EMVS' },
    ],
    deepDetails:
      'Policy and eradication enforcement engine combining two NVMe Base 2.4 security mechanisms: (1) Command and Feature Lockdown (Admin opcode 24h, Log Page 14h) prohibiting or allowing specific Admin opcodes (SCP=0h), Set Features FIDs (SCP=2h), MI opcodes (SCP=3h), or PCIe MI opcodes (SCP=4h) across Admin SQ (IFC=00b), Admin SQ + OOB ME (IFC=01b), or OOB ME (IFC=10b), scoped via CSEL/CSS; and (2) NVM Subsystem / Namespace Sanitize State Machine (Admin opcodes 84h / 8Ch, Log Pages 81h / 7Fh) driving Idle -> Restricted/Unrestricted Processing -> Media Verification (EMVS) -> Post-Verification Deallocation -> Idle (or Restricted/Unrestricted Failure), updating SPROG, SSTAT (SOS/GDE/MVCNCLD/NDE/PRGD), and blocking conflicting Admin/I/O commands and zeroing ME Buffer & PDA.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Lockdown Command CDW10 (Opcode 24h)',
      subtitle: 'Controls OOB/In-Band opcode & Feature ID prohibition (NVMe Base 2.4 Fig. 365)',
      bitWidth: 32,
      fields: [
        {
          id: 'lkdn-rsvd-hi',
          name: 'Reserved [31:20]',
          msb: 31,
          lsb: 20,
          valueHex: '000h',
          description: 'Reserved bits 31:20 of Lockdown CDW10.',
        },
        {
          id: 'lkdn-csel',
          name: 'CSEL',
          msb: 19,
          lsb: 16,
          valueHex: '0h',
          valueBin: '0000',
          description:
            'Controller Select: 0h=NVM Subsystem (all controllers), 1h=Specific Controller (CDW14 CSS), 2h=Secondary Controllers of Primary.',
        },
        {
          id: 'lkdn-ofi',
          name: 'OFI',
          msb: 15,
          lsb: 8,
          valueHex: '84h',
          valueBin: '10000100',
          description:
            'Opcode or Feature Identifier targeted by SCP (e.g., 84h Sanitize, 80h Format NVM, 10h/11h FW Update).',
        },
        {
          id: 'lkdn-rsvd7',
          name: 'Rsvd',
          msb: 7,
          lsb: 7,
          valueHex: '0h',
          valueBin: '0',
          description: 'Reserved bit 7.',
        },
        {
          id: 'lkdn-ifc',
          name: 'IFC',
          msb: 6,
          lsb: 5,
          valueHex: '0h',
          valueBin: '00',
          description:
            'Affected Interfaces: 00b=Admin SQ only, 01b=Admin SQ & OOB ME, 10b=OOB ME only, 11b=Reserved.',
        },
        {
          id: 'lkdn-prhbt',
          name: 'PRHBT',
          msb: 4,
          lsb: 4,
          valueHex: '1h',
          valueBin: '1',
          description:
            'Prohibit bit: 1b prohibits execution of OFI on selected IFC; 0b allows execution.',
        },
        {
          id: 'lkdn-scp',
          name: 'SCP',
          msb: 3,
          lsb: 0,
          valueHex: '0h',
          valueBin: '0000',
          description:
            'Scope: 0h=Admin opcode, 2h=Set Features FID, 3h=MI Command opcode, 4h=PCIe Command opcode.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.2.13.1.20 (Log 14h), Section 5.2.16 (Opcode 24h), Section 8.1.5',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'Lockdown CDW10 (Opcode 24h)',
            bits: 'CSEL[19:16], OFI[15:8], IFC[6:5], PRHBT[4], SCP[3:0]',
            description:
              'Blocks or permits Admin, Set Features, NVMe-MI, or PCIe MI opcodes per interface (Admin SQ vs OOB ME).',
          },
          {
            name: 'Log Page 14h (CFILA)',
            offset: 'Byte 0 / ELPF[14]',
            description:
              'Reports prohibitable (CNTTS=00b), Admin-SQ-prohibited (01b), or OOB-ME-prohibited (10b) opcodes/FIDs.',
          },
        ],
        notes:
          'Lockdown Persistence Personality (FID 17h/25h) may persist or override prohibition across resets.',
        sourceCitation:
          'NVMe Base Rev 2.4, Sec 5.2.13.1.20 Fig. 274–276 (pp. 305–307), Sec 5.2.16 Fig. 365 (pp. 431–432), Sec 8.1.5 (pp. 623–624)',
      },
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.2.13.1.38 (Log 81h), Section 5.2.26–27 (Opcodes 84h/8Ch), Section 8.1.27.4',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'Sanitize CDW10 (Opcode 84h)',
            bits: 'PREQ[11], EMVS[10], NDAS[9], OIPBP[8], OWPASS[7:4], AUSE[3], SANACT[2:0]',
            description:
              'SANACT: 001b Exit Failure, 010b Block Erase, 011b Overwrite, 100b Crypto Erase, 101b Exit Media Verification.',
          },
          {
            name: 'Sanitize Status Log 81h',
            offset: 'Bytes 00–03',
            bits: 'SPROG[15:0], SSTAT (PRGD[11], NDE[10], MVCNCLD[9], GDE[8], SOS[2:0])',
            description:
              'Retained across power cycles; SPROG reports numerator/65536 (FFFFh outside Sanitizing).',
          },
        ],
        notes:
          'Aborts if any PMR is enabled (status 23h) or namespace is write-protected; restricted mode blocks in-band commands and zeros ME Buffer/PDA.',
        sourceCitation:
          'NVMe Base Rev 2.4, Sec 5.2.13.1.38 Fig. 312 (pp. 339–341), Sec 5.2.26 Fig. 451–453 (pp. 474–477), Sec 8.1.27.4 (pp. 745–747)',
      },
    ],
    sourceCitation:
      'NVMe Base Rev 2.4, Sec 5.2.13.1.20/38 (pp. 305–307, 339–341), Sec 5.2.16/26 (pp. 431–432, 474–477), Sec 8.1.5 & 8.1.27.4 (pp. 623–624, 745–747)',
  },
];
