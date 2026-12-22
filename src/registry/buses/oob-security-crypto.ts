import type { BusLink } from '../../schema/atlas';

export const buses: BusLink[] = [
  {
    id: 'bus-mctp-to-mi',
    fromEntityId: 'nvme-mi-mctp-transport',
    toEntityId: 'nvme-mi-endpoint',
    plane: 'oob-management',
    label: 'MCTP Demux & MIC Verification -> MI Handler',
    protocolLayers: ['SMBus/I2C / I3C / PCIe VDM', 'MCTP (DSP0236)', 'NVMe-MI MT=4h + CRC-32C MIC'],
    interconnectType: 'MCTP Demux & CRC-32C Pipe',
    bandwidth: '4,224B Max Msg',
    lanesOrWidth: '2-Slot CSI 0/1 Demux',
    medium: 'sideband-oob',
    summary:
      'Reassembles multi-packet MCTP frames (SOM/EOM/PktSeq), verifies the 32-bit CRC-32C Message Integrity Check (when IC=1b), and dispatches NVMe-MI Control Primitives (NMIMT=0h) and Command Messages (NMIMT=1h/2h/4h) to Command Slot 0 or 1.',
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 3.1.1.1 (Figure 21) & Section 3.2.1 (Figures 23–25)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'CRC-32C MIC Verification',
            bits: '32-bit trailer',
            value: 'Poly 1EDC6F41h',
            description:
              'Drops/rejects corrupted OOB NVMe-MI messages failing CRC-32C check before Command Slot processing.',
          },
          {
            name: 'MT = 4h & CSI Demux',
            bits: 'MT[3:0]=4h, CSI[8]',
            description:
              'Routes MCTP Message Type 4h payloads into Command Slot 0 or Command Slot 1 of the target Management Endpoint.',
          },
        ],
        notes:
          'Max OOB NVMe-MI message is 4,224 bytes; Control Primitives can preempt or pause Command Slot transmission.',
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 3.1.1.1 Fig. 21 (pp. 44–45), Sec 3.2.1 Fig. 23–25 (pp. 46–47)',
      },
    ],
    sourceCitation:
      'NVMe-MI Rev 2.2, Sec 3.1.1.1 (pp. 44–45) & Sec 3.2.1 (pp. 45–47)',
  },
  {
    id: 'bus-mi-to-aem',
    fromEntityId: 'nvme-mi-endpoint',
    toEntityId: 'nvme-mi-aem-buffer',
    plane: 'oob-management',
    label: 'ME Buffer R/W, PDA & Async Event Msg (AEM)',
    protocolLayers: ['NVMe-MI Opcodes 0Ah–0Fh', 'NVMe-MI NMIMT=5h (AEM)'],
    interconnectType: 'ME Staging & AEM Push Bus',
    bandwidth: '4 KiB Buffer / PDA',
    lanesOrWidth: '32-bit Internal OOB Bus',
    medium: 'sideband-oob',
    summary:
      'Transfers staged payloads to/from the Management Endpoint Buffer (0Ah/0Bh, NMH.MEB=1b), reads/writes the non-volatile Persistent Data Area (0Dh/0Eh/0Fh), and emits armed Asynchronous Event Messages (NMIMT=5h) to the BMC.',
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 4.2.3, Section 4.4 (Figures 60–61), Section 5.4–5.5 & 5.7',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'ME Buffer & PDA Opcodes',
            value: '0Ah/0Bh (ME Buf), 0Dh/0Eh/0Fh (PDA)',
            description:
              'Direct byte-offset reads/writes; both regions are cleared to 0h upon NVM Subsystem Sanitize.',
          },
          {
            name: 'AEM (NMIMT = 5h)',
            value: 'AE Occurrence List <= 4 KiB',
            description:
              'Transmitted when AE Armed to last Arming Requester EID; overflow sets AEOLO=1b.',
          },
        ],
        notes:
          'AEM Delay Interval and AEM Transmission Interval throttle rapid event bursts on 2-Wire SMBus.',
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 4.2.3 (pp. 66–67), Sec 4.4 (pp. 81–86), Sec 5.4–5.7 (pp. 114–124)',
      },
    ],
    sourceCitation:
      'NVMe-MI Rev 2.2, Sec 4.2.3 (pp. 66–67), Sec 4.4 (pp. 81–86), Sec 5.4–5.7 (pp. 114–124)',
  },
  {
    id: 'bus-mi-to-ctrl',
    fromEntityId: 'nvme-mi-endpoint',
    toEntityId: 'nvme-controller',
    plane: 'oob-management',
    label: 'Tunneled NVMe Admin Commands & Health Status Poll',
    protocolLayers: ['NVMe-MI NMIMT=1h (01h/02h)', 'NVMe-MI NMIMT=2h (Admin Tunneling)'],
    interconnectType: 'MCTP over PCIe VDM',
    bandwidth: 'In-Band Sideband',
    lanesOrWidth: 'PCIe Type 1 Msg / OOB Mailbox',
    medium: 'sideband-oob',
    summary:
      'Bridges OOB Management Interface Health Status Polls (01h Subsystem, 02h Controller) and tunneled NVMe Admin Commands (NMIMT=2h: Get Log Page 02h, Identify 06h, Get Features 0Ah, FW Download/Commit 11h/10h, Format/Sanitize 80h/84h) into the NVMe controller.',
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 5.3, 5.6 & Section 6 (Figure 137: OOB Admin Commands)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Health Polls (01h / 02h)',
            value: 'NSHDS / CHDS + CHSCF',
            description:
              'Aggregates Controller Health Status Changed Flags (CWARNF, SPAREF, PDLUF, CTEMPF, CSF) across Non-SR-IOV, PF, and VF controllers.',
          },
          {
            name: 'Tunneled Admin Opcodes',
            value: '02h, 06h, 0Ah (M); 09h, 10h, 11h, 24h, 80h–84h (O)',
            description:
              'Controller I/O Queue, AER, Keep Alive, and Fabrics Admin opcodes are strictly Prohibited (P) over OOB.',
          },
        ],
        notes:
          'OOB MI commands remain operational even if a host resets or disables the NVMe controller.',
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 5.3 & 5.6 (pp. 108–121), Sec 6 Fig. 137 (pp. 140–145)',
      },
    ],
    sourceCitation:
      'NVMe-MI Rev 2.2, Sec 5.3 & 5.6 (pp. 108–121), Sec 6 Fig. 137 (pp. 140–145)',
  },
  {
    id: 'bus-mi-to-pcie-cfg',
    fromEntityId: 'nvme-mi-endpoint',
    toEntityId: 'pcie-config-space',
    plane: 'oob-management',
    label: 'NVMe-MI PCIe Configuration Read (OOB)',
    protocolLayers: ['NVMe-MI NMIMT=4h (PCIe Command Set)', 'Opcode 00h'],
    interconnectType: 'OOB PCIe Config Shadow Bus',
    bandwidth: '32-bit Cfg Read',
    lanesOrWidth: 'NMIMT 4h Type-0 Shadow',
    medium: 'sideband-oob',
    summary:
      'Executes out-of-band PCIe Configuration Read (opcode 00h, CTLID + Length + Config Offset) against the target NVMe controller Type 0 PCIe configuration space, enforcing Access Denied / PCIe Inaccessible guards.',
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 7 & 7.1 (Figures 150–155: PCIe Command Set)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'PCIe Config Read (OPC=00h)',
            offset: 'Byte 04 OPC / Bytes 07:06 CTLID',
            description:
              'Reads non-blocked PCIe configuration space offsets for CTLID; returns Access Denied for restricted ranges or PCIe Inaccessible during link-down.',
          },
        ],
        notes:
          'PCIe Command Set (NMIMT=4h) is permitted only over the out-of-band mechanism and prohibited via in-band tunneling.',
        sourceCitation:
          'NVMe-MI Rev 2.2, Section 7 & 7.1, Figures 150–155 (pp. 153–156)',
      },
    ],
    sourceCitation:
      'NVMe-MI Rev 2.2, Section 7 & 7.1 (pp. 153–156)',
  },
  {
    id: 'bus-ctrl-to-tcg-sess',
    fromEntityId: 'nvme-controller',
    toEntityId: 'tcg-session-manager',
    plane: 'security-crypto',
    label: 'Security Send/Receive (01h/02h) -> TCG ComID Stack',
    protocolLayers: ['NVMe Admin 81h/82h', 'Security Protocol 01h/02h', 'TCG ComPacket'],
    interconnectType: 'Security Send/Recv DMA Mailbox',
    bandwidth: '4 GB/s',
    lanesOrWidth: 'SECP 00h/01h/02h ComPacket',
    medium: 'on-die-crossbar',
    summary:
      'Forwards NVMe Admin Security Send (81h) and Security Receive (82h) commands (CDW10 SECP=01h/02h, SPSP1:SPSP0=ComID, CDW11 TL=Transfer Length) from the NVMe controller into the TCG Session Manager.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.2.28–5.2.29 (Figures 460–462: Security Receive/Send)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'CDW10 SECP / SPSP1:0',
            bits: '[31:24] SECP, [23:8] ComID',
            value: 'SECP=01h / 02h',
            description:
              'Carries TCG Security Protocol ID and 16-bit ComID in SPSP1:SPSP0 with byte Transfer Length in CDW11.',
          },
        ],
        notes:
          'Also supports Security Protocol 00h (Supported Security Protocols / FIPS 140 compliance descriptor 0002h per OCP SEC-52).',
        sourceCitation:
          'NVMe Base Rev 2.4, Sec 5.2.28–5.2.29 (pp. 480–482); TCG Opal v2.30, Sec 3.1–3.3 (pp. 19–30)',
      },
    ],
    sourceCitation:
      'NVMe Base Rev 2.4, Sec 5.2.28–5.2.29 (pp. 480–482); TCG Opal v2.30, Sec 3.1–3.3 (pp. 19–30)',
  },
  {
    id: 'bus-tcg-sess-to-admin',
    fromEntityId: 'tcg-session-manager',
    toEntityId: 'tcg-admin-sp',
    plane: 'security-crypto',
    label: 'Admin SP Auth (SID/PSID), Activate & Revert',
    protocolLayers: ['TCG Synchronous Protocol', 'Admin SP Methods'],
    interconnectType: 'TPer Enclave IPC (Admin SP)',
    bandwidth: '2 KiB Token Stream',
    lanesOrWidth: 'HSM Internal RPC',
    medium: 'on-die-crossbar',
    summary:
      'Dispatches authenticated Admin SP session calls (Get C_PIN_MSID, Authenticate SID/PSID, Set C_PIN_SID, Activate Locking SP, and TPer Revert) between the Session Manager and Admin SP.',
    specOverlays: [
      {
        specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
        sectionRef: 'Section 4.1–4.2 & Section 5.1.1–5.1.2',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Admin SP Session Target',
            value: 'SPID = 00 00 02 05 00 00 00 01',
            description:
              'StartSession targeting Admin SP authenticates SID or PSID authorities to activate Locking SP or revert TPer.',
          },
        ],
        notes:
          'Revert on Admin SP reverts all personalization and eradicates Locking SP MEKs unless Locking SP was Manufactured-Inactive.',
        sourceCitation:
          'TCG Opal v2.30, Sec 4.1–4.2 (pp. 33–51) & Sec 5.1.1–5.1.2 (pp. 91–93)',
      },
    ],
    sourceCitation:
      'TCG Opal v2.30, Sec 4.1–4.2 (pp. 33–51), Sec 5.1.1–5.1.2 (pp. 91–93)',
  },
  {
    id: 'bus-tcg-sess-to-locking',
    fromEntityId: 'tcg-session-manager',
    toEntityId: 'tcg-locking-sp',
    plane: 'security-crypto',
    label: 'Locking SP Range Config, Lock/Unlock & GenKey',
    protocolLayers: ['TCG Synchronous Protocol', 'Locking SP Methods'],
    interconnectType: 'TPer Enclave IPC (Locking SP)',
    bandwidth: '2 KiB Token Stream',
    lanesOrWidth: 'HSM Internal RPC',
    medium: 'on-die-crossbar',
    summary:
      'Routes authenticated Admin/User session invocations (Get/Set Locking Table ranges, ReadLocked/WriteLocked, MBRControl Enable/Done, GenKey band rotation, and RevertSP) from the Session Manager to Locking SP.',
    specOverlays: [
      {
        specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
        sectionRef: 'Section 4.3.1.5 (Table 37) & Section 4.3.5 (Tables 44–48) & Section 5.1.3',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Locking SP Session Target',
            value: 'SPID = 00 00 02 05 00 00 00 02',
            description:
              'Requires Locking SP lifecycle state = Manufactured (activated via Admin SP) before StartSession succeeds.',
          },
        ],
        notes:
          'Auth attempts enforce 100–250 ms cryptographic KDF delay and TryLimit=10 under OCP DSSD 2.8.',
        sourceCitation:
          'TCG Opal v2.30, Sec 4.3.1.5 & 4.3.5 (pp. 54–55, 85–89), Sec 5.1.3 (pp. 94–95)',
      },
    ],
    sourceCitation:
      'TCG Opal v2.30, Sec 4.3.1.5 & 4.3.5 (pp. 54–55, 85–89), Sec 5.1.3 (pp. 94–95)',
  },
  {
    id: 'bus-locking-to-xts',
    fromEntityId: 'tcg-locking-sp',
    toEntityId: 'crypto-xts-aes-engine',
    plane: 'security-crypto',
    label: 'Band MEK Keyslot Program & Crypto Erase Zeroize',
    protocolLayers: ['Internal Crypto Control', 'K_AES_256 Keyslot Bus'],
    interconnectType: 'AES-XTS-512 Inline Cipher Pipe',
    bandwidth: '32 GB/s Line-Rate',
    lanesOrWidth: '512-bit Keystream',
    medium: 'on-die-crossbar',
    summary:
      'Programs hardware AES-XTS-256 Media Encryption Keys (K_AES_256) and LBA range lock/unlock masks into inline crypto keyslots, and triggers instantaneous key zeroization on GenKey, RevertSP, or Crypto Erase.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 12.1 (SEC-2, SEC-4) & Section 12.5.7 (TCG-LOCKING-3/4)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Write-Only Keyslot Update',
            value: 'K_AES_256 -> XTS-AES-256',
            description:
              'Transfers DRNG-derived 256-bit keys directly into hardware keyslots without host readability; zeroizes keyslots on GenKey/Revert.',
          },
        ],
        notes:
          'Hardware enforces LBA range boundaries and lock masks inline so locked ranges cannot be read or written even if firmware is compromised.',
        sourceCitation:
          'OCP DSSD v2.8, Sec 12.1 SEC-2/4 (p. 249) & Sec 12.5.7 TCG-LOCKING-3/4 (p. 264)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8, Sec 12.1 & 12.5.7 (pp. 249, 264); TCG Opal v2.30, Sec 4.3.5.5 (p. 89)',
  },
  {
    id: 'bus-doe-to-spdm',
    fromEntityId: 'pcie-doe-mailbox',
    toEntityId: 'spdm-dice-rot',
    plane: 'security-crypto',
    label: 'SPDM 1.4 Attestation over PCIe DOE / MCTP',
    protocolLayers: ['PCI-SIG DOE Rev 1.1', 'CMA-SPDM ECN', 'DMTF SPDM 1.4.1'],
    interconnectType: 'PCIe DOE / MCTP over PCIe VDM',
    bandwidth: 'In-Band Sideband',
    lanesOrWidth: 'PCIe ExtCap DOE / Type 1 Msg',
    medium: 'sideband-oob',
    summary:
      'Delivers PCI-SIG CMA/SPDM 1.4.1 attestation exchanges (GET_VERSION, GET_CAPABILITIES, NEGOTIATE_ALGORITHMS, GET_DIGESTS, GET_CERTIFICATE, CHALLENGE, GET_MEASUREMENTS, KEY_EXCHANGE) from PCIe DOE (and MCTP) to the DICE/SPDM engine.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 12.3 (SPDM-1..5, SPDM-7, SPDM-20..23)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'PCIe DOE & MCTP SPDM Bindings',
            value: 'DOE Rev 1.1 + DSP0276 v1.1.1',
            description:
              'Supports SPDM 1.4.1 dual-bank certificates (classical + ML-DSA-87) and signed measurements over PCIe DOE, MCTP/SMBus, MCTP/I3C, and MCTP/PCIe-VDM.',
          },
        ],
        notes:
          'HANDSHAKE_IN_THE_CLEAR_CAP is prohibited (0b); secure sessions require KEY_EX_CAP=1 and ENCRYPT_CAP=1.',
        sourceCitation:
          'OCP DSSD v2.8, Section 12.3 SPDM-1..5, SPDM-7, SPDM-20..23 (pp. 255–258)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8, Section 12.3 (pp. 255–259)',
  },
  {
    id: 'bus-mi-to-lockdown',
    fromEntityId: 'nvme-mi-endpoint',
    toEntityId: 'nvme-lockdown-sanitize',
    plane: 'security-crypto',
    label: 'OOB Command/Feature Lockdown & Sanitize Trigger',
    protocolLayers: ['NVMe-MI NMIMT=2h (Admin Tunneling)', 'Admin Opcodes 24h & 84h'],
    interconnectType: 'OOB Security Policy Mailbox',
    bandwidth: 'Atomic Policy Latch',
    lanesOrWidth: 'Opcodes 24h / 84h Gate',
    medium: 'sideband-oob',
    summary:
      'Submits out-of-band tunneled Lockdown (opcode 24h) and Sanitize (opcode 84h) commands from the Management Endpoint to the Lockdown & Sanitize policy FSM, and coordinates ME Buffer / PDA zeroization.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.2.16 (Lockdown 24h), Section 5.2.26 (Sanitize 84h), Section 8.1.5',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'OOB Lockdown & Sanitize',
            value: 'Opcodes 24h & 84h over NMIMT=2h',
            description:
              'Allows BMC to prohibit dangerous in-band Admin opcodes/features (IFC=00b/01b) or trigger emergency OOB Crypto/Block Erase Sanitize.',
          },
        ],
        notes:
          'Sanitize transitions clear ME Buffer (4.2.3.1) and PDA (5.7) to 0h; Lockdown itself can prohibit future MI opcodes (SCP=3h).',
        sourceCitation:
          'NVMe Base Rev 2.4, Sec 5.2.16 & 5.2.26 (pp. 431–432, 474–477); NVMe-MI Rev 2.2, Sec 4.2.3.1 & 6 Fig. 137 (pp. 67, 140–141)',
      },
    ],
    sourceCitation:
      'NVMe Base Rev 2.4, Sec 5.2.16 & 5.2.26 (pp. 431–432, 474–477); NVMe-MI Rev 2.2, Sec 4.2.3.1 & 6 (pp. 67, 140–141)',
  },
  {
    id: 'bus-lockdown-to-ctrl',
    fromEntityId: 'nvme-lockdown-sanitize',
    toEntityId: 'nvme-controller',
    plane: 'mutation-fault',
    label: 'In-Band Opcode Block & Sanitize Restricted Mode',
    protocolLayers: ['Controller Policy Gate', 'Log 14h / Log 81h Enforcement'],
    interconnectType: 'Hardware Opcode Filter Gate',
    bandwidth: 'Line-Rate SQ Filter',
    lanesOrWidth: '256-Opcode Lock Bitmap',
    medium: 'on-die-crossbar',
    summary:
      'Enforces active Command & Feature Lockdown prohibitions (returning Command Prohibited by Command and Feature Lockdown) and Sanitize Restricted Processing mode (blocking Admin/I/O commands and posting Sanitize Status Log 81h updates) on the NVMe controller.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.1.1, Section 8.1.5 (Lockdown), Section 8.1.27.4–8.1.27.5 (Sanitize Restrictions)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Lockdown Enforcement',
            value: 'Log 14h Prohibited List',
            description:
              'Aborts prohibited in-band Admin commands or Set Features FIDs per CSEL/IFC/PRHBT policy.',
          },
          {
            name: 'Sanitize Restricted Processing',
            value: 'Log 81h SSTAT.SOS = 010b',
            description:
              'While sanitizing in restricted mode (AUSE=0), controller aborts prohibited Admin/I/O commands with Sanitize In Progress.',
          },
        ],
        notes:
          'Upon sanitize completion, controller updates Log 81h (GDE=1, SPROG=FFFFh) and posts Asynchronous Event Type 110b.',
        sourceCitation:
          'NVMe Base Rev 2.4, Sec 5.1.1 (p. 204), Sec 8.1.5 (pp. 623–624), Sec 8.1.27.4–5 (pp. 745–757)',
      },
    ],
    sourceCitation:
      'NVMe Base Rev 2.4, Sec 5.1.1 (p. 204), Sec 8.1.5 (pp. 623–624), Sec 8.1.27.4–5 (pp. 745–757)',
  },
  {
    id: 'bus-pch-smbus-to-mi',
    fromEntityId: 'rc-pch-southbridge',
    toEntityId: 'nvme-mi-mctp-transport',
    plane: 'oob-management',
    label: 'PCH Southbridge SMBus/I2C Master -> NVMe-MI MCTP Sideband',
    protocolLayers: [
      'SMBus 3.2 / I2C 2-Wire (Target Addr 3Ah + PEC)',
      'DMTF MCTP over SMBus/I2C Binding (DSP0237)',
      'NVMe-MI Rev 2.2 (MT=4h) & SPDM 1.4.1 (DSP0276)',
    ],
    interconnectType: 'MCTP over SMBus / I2C',
    bandwidth: '400 kHz',
    lanesOrWidth: '2-Wire Sideband',
    medium: 'sideband-oob',
    summary:
      'Connects the host Platform Controller Hub (PCH) / Southbridge SMBus/I2C master controller across the 2-wire chassis management sideband (default target address 3Ah, 100/400 kHz / 1 MHz, up to 250B MTU) to the SSD MCTP Transport Engine.',
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 2.1–2.2 (Figure 16) & Section 3.2.1 (MCTP over 2-Wire)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: '2-Wire ME SMBus Target Address',
            value: '3Ah (Default) + SMBus PEC',
            description:
              'Carries MCTP-packetized NVMe-MI Health Polls, VPD reads, and SPDM attestation independent of host PCIe link state.',
          },
          {
            name: 'SMBus Frequency (CID 01h)',
            value: '100 kHz / 400 kHz / 1 MHz',
            description:
              'Negotiable 2-wire clock rate and up to 250-byte MCTP transmission unit.',
          },
        ],
        notes: 'Complies with SMBus 3.2 and 3.3V logic signaling per SFF-TA-1009 / OCP DSSD Sec. 10.4–10.6.',
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 2.1–2.2 (pp. 35–38) & Sec 3.2.1 (pp. 45–47); OCP DSSD v2.8 Sec 10.5 & 11.3 (pp. 236, 245–248)',
      },
    ],
    sourceCitation:
      'NVMe-MI Rev 2.2, Sec 2.1–2.2 (pp. 35–38) & Sec 3.2.1 (pp. 45–47); OCP DSSD v2.8 Sec 11.3 (pp. 245–248)',
  },
  {
    id: 'bus-mctp-to-spdm',
    fromEntityId: 'nvme-mi-mctp-transport',
    toEntityId: 'spdm-dice-rot',
    plane: 'security-crypto',
    label: 'SPDM 1.4.1 & Secured Messages over MCTP (DSP0275 / DSP0276 / DSP0277)',
    protocolLayers: ['MCTP SMBus/I2C / I3C / PCIe VDM', 'DMTF DSP0275 (SPDM over MCTP)', 'DMTF DSP0276 / DSP0277 (Secured Msg)'],
    interconnectType: 'MCTP-to-SPDM Security Multiplexer',
    bandwidth: '>= 16 KiB DataTransferSize',
    lanesOrWidth: 'MCTP MT=05h/06h Demux',
    medium: 'sideband-oob',
    summary:
      'Demultiplexes DMTF SPDM 1.4.1 attestation packets (DSP0275 SPDM-over-MCTP binding, MT=05h) and Secured Messages over MCTP (DSP0276 binding / DSP0277 transport-independent protocol, MT=06h) carried over MCTP SMBus/I2C, MIPI I3C, or PCIe VDM into the DICE/SPDM Root-of-Trust engine with < 40 ms interpacket delay.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 12.3 (SPDM-3, SPDM-4, SPDM-7, SPDM-8, SPDM-9, SPDM-12, SPDM-14, SPDM-21)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SPDM & Secured Messages over MCTP Bindings',
            value: 'DSP0275 v1.0.2+ (MT=05h), DSP0276 v1.1.1+ (MT=06h), DSP0277 v1.1.1+ | <40 ms delay',
            description:
              'DSP0275 (SPDM-9) binds SPDM over MCTP (MT=05h), DSP0276 (SPDM-7) binds Secured Messages using SPDM over MCTP (MT=06h), and DSP0277 (SPDM-8) defines transport-independent Secured Messages for GET_VERSION, GET_CAPABILITIES, dual-bank GET_CERTIFICATE (CNSA 1.0 + ML-DSA-87), CHALLENGE, GET_MEASUREMENTS, and KEY_EXCHANGE out-of-band.',
          },
        ],
        notes:
          'Shares the physical MCTP transport engine alongside NVMe-MI (MT=4h), enabling OOB BMC attestation independent of host OS state.',
        sourceCitation:
          'OCP DSSD v2.8, Section 12.3 SPDM-3/4/7/8/9/12/14/21 (pp. 255–257); PCIe Base 6.0 Fig. 6-43',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8, Section 12.3 SPDM-3/4/7/8/9/12/14/21 (pp. 255–257); PCIe Base 6.0 Fig. 6-43',
  },
  {
    id: 'bus-admin-to-xts',
    fromEntityId: 'tcg-admin-sp',
    toEntityId: 'crypto-xts-aes-engine',
    plane: 'security-crypto',
    label: 'Admin SP Revert / PSID Factory Reset MEK Eradication',
    protocolLayers: ['TCG Opal Admin SP Revert()', 'PSID Authority Verify', 'ActiveDataRemovalMechanism'],
    interconnectType: 'HSM Global Key Zeroization Trigger',
    bandwidth: 'Atomic All-Slot Zeroize',
    lanesOrWidth: 'Global + Band MEK Wipe',
    medium: 'on-die-crossbar',
    summary:
      'Executes AdminSP.Revert() (authenticated via SID or physical-label 32-character PSID) to run ActiveDataRemovalMechanism and cryptographically zeroize all hardware AES-XTS-256 MEK keyslots including GlobalRange, restoring Original Factory State.',
    specOverlays: [
      {
        specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
        sectionRef: 'Section 5.1.2 (Admin SP Revert) & OCP DSSD v2.8 Section 12.1 (SEC-51) / 12.5.8 (TCG-PSID-1..5)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'AdminSP.Revert() / PSID Zeroization',
            value: '32-char PSID (>=160b entropy) -> Zeroize All MEKs',
            description:
              'Eradicates GlobalRange and all band K_AES_256 keys, reverts Locking SP to Manufactured-Inactive, and re-enables Security Protocol EEh.',
          },
        ],
        notes:
          'PSID is never stored in recoverable plaintext in firmware; verified solely via stored KDF/hash prior to hardware keyslot eradication.',
        sourceCitation:
          'TCG Opal v2.30, Sec 5.1.2 (pp. 93–94); OCP DSSD v2.8, Sec 12.1 SEC-51 (p. 254) & Sec 12.5.8 TCG-PSID-1..5 (p. 265)',
      },
    ],
    sourceCitation:
      'TCG Opal v2.30, Sec 5.1.2 (pp. 93–94); OCP DSSD v2.8, Sec 12.1 & 12.5.8 (pp. 254, 265)',
  },
];
