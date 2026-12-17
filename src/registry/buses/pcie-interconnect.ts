import type { BusLink } from '../../schema/atlas';

export const buses: BusLink[] = [
  {
    id: 'bus-rc-to-pcie-switch',
    fromEntityId: 'host-root-complex',
    toEntityId: 'pcie-switch-domain',
    plane: 'in-band-data',
    label: 'PCIe 6.0 Root Port <-> Switch Fabric',
    protocolLayers: ['PCIe 6.0 Flit Mode', 'TLP Routing (ID / 64b Addr)', 'ACS'],
    interconnectType: 'PCIe 6.0 x16 Flit Fabric',
    bandwidth: '128 GB/s',
    lanesOrWidth: 'x16 PAM4 64 GT/s',
    medium: 'serdes-lanes',
    summary:
      'Root Port to Switch Upstream Port PCIe 6.0 link carrying downstream Configuration/MMIO TLPs and upstream DMA MRd/MWr/MSI-X TLPs subject to ACS policies.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '2.2.4 & 6.12',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Address / ID / Implicit Routing',
            description:
              'Routes Memory Requests by 32/64-bit address, Configuration/Completions by Requester/Completer BDF, and Messages by r[2:0].',
          },
          {
            name: 'ACS Controls (Root Port / Switch DSP)',
            description:
              'Enforces P2P Request Redirect, P2P Completion Redirect, and P2P Egress Control across hierarchy domains.',
          },
        ],
        notes:
          'Root Ports and Switches translate between Non-Flit Mode and Flit Mode headers only if an egress segment operates in Non-Flit Mode.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 2.2 & 6.12, pp. 119, 751-754',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 2.2 & 6.12, pp. 119, 751-754',
  },
  {
    id: 'bus-switch-to-phy',
    fromEntityId: 'pcie-switch-domain',
    toEntityId: 'pcie-phy-flit-64gt',
    plane: 'in-band-data',
    label: '64.0 GT/s PAM4 256B Flit SerDes Link',
    protocolLayers: ['1b/1b PAM4 SerDes', '256B Flit Interleave', 'Retimer Pseudo-Ports'],
    interconnectType: 'PCIe 6.0 x4 EDSFF E3.S Link',
    bandwidth: '32 GB/s',
    lanesOrWidth: 'x4 PAM4 64 GT/s',
    medium: 'serdes-lanes',
    summary:
      'High-speed 64.0 GT/s PAM4 physical lanes (x1/x2/x4/x8/x16) traversing optional L0/L1-capable Retimers to deliver byte-interleaved 256B Flits and Ordered Sets.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '4.2.3.1 & 4.3.1',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'PAM4 1b/1b Symbol Interleave',
            size: '8-bit Symbol / 2 bits per UI',
            description:
              'Each 8-bit Symbol S7..S0 is transmitted as S1S0..S7S6 Gray-coded PAM4 voltage levels with scrambling and precoding.',
          },
          {
            name: 'Ordered Set Framing (SKP / EIOS / EIEOS)',
            description:
              'Data Stream uses periodic Control SKP Ordered Sets, EIOS for L0p/L1 entry, and EIEOS for Recovery entry (no EDS token).',
          },
        ],
        notes:
          'Retimers capture the Flit Mode Supported bit during Polling/Configuration and execute independent equalization per Link segment.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3.1-4.2.3.2 & 4.3.1, pp. 340-350, 565-566',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 4.2.3.1 & 4.3.1, pp. 340-350, 565-566',
  },
  {
    id: 'bus-phy-to-dll',
    fromEntityId: 'pcie-phy-flit-64gt',
    toEntityId: 'pcie-data-link-layer',
    plane: 'in-band-data',
    label: 'Flit / Symbol Framing & LTSSM Link Up',
    protocolLayers: ['FEC ECC0..2 Decode', '8B Flit CRC Check', 'LTSSM DL_Active'],
    interconnectType: 'PCIe 6.0 PIPE 6.x Flit Datapath',
    bandwidth: '32 GB/s – 128 GB/s',
    lanesOrWidth: '256B Flit / 1024-bit PIPE',
    medium: 'on-die-crossbar',
    summary:
      'Transfers FEC-corrected, CRC-verified 256-byte Flits (236B TLP + 6B DLP) and LTSSM LinkUp/Recovery state transitions between Physical and Data Link Layers.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '4.2.3.3 & 4.2.3.4.2',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: '3-Way Interleaved ECC + 8B CRC Pipeline',
            size: '6B ECC + 8B CRC',
            description:
              'RX PHY applies 3-way ECC correction first, then verifies 8B Flit CRC over Bytes 0..241 before declaring a valid Flit.',
          },
          {
            name: 'FEC Uncorrectable Error Indication',
            description:
              'Uncorrectable ECC or post-FEC CRC mismatch triggers Standard/Selective Nak Flit and LLRB replay.',
          },
        ],
        notes:
          'DLP Bytes 236..241 are passed directly to Data Link Layer Ack/Nak and Flow Control processing.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3.3 & 4.2.3.4.2, pp. 351-352, 359',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 4.2.3.3 & 4.2.3.4.2, pp. 351-352, 359',
  },
  {
    id: 'bus-dll-to-tl',
    fromEntityId: 'pcie-data-link-layer',
    toEntityId: 'pcie-transaction-layer',
    plane: 'in-band-data',
    label: 'Ack/Nak Checked TLPs & FC Credit Updates',
    protocolLayers: ['236B TLP Stream', 'Optimized_Update_FC', 'Shared/Merged FC'],
    interconnectType: 'PCIe 6.0 Ack/Nak TLP & FC Pipe',
    bandwidth: '128 GB/s',
    lanesOrWidth: '236B TLP + 4B Opt_FC',
    medium: 'on-die-crossbar',
    summary:
      'Delivers in-sequence Ack/Nak-verified TLPs from the 236-byte Flit TLP payload region and exchanges InitFC/UpdateFC/Optimized_Update_FC credit releases.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '2.6 & 4.2.3.4.1 & 4.2.3.4.2',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'TLP Bytes [0..235] Framing',
            description:
              'Up to 8 non-NOP TLPs per Flit half; NOP TLPs pad gaps to 4DW/Flit boundaries without consuming credits.',
          },
          {
            name: 'Optimized_Update_FC / Flit_Marker',
            description:
              'Releases NPRH/PRH/PRD credits in 4 bytes of DLP2..5 and propagates Nullified/Poisoned Flit_Status for the last TLP ending in the Flit.',
          },
        ],
        notes:
          'Nullified TLPs via Flit_Marker (Flit_Status=10b) are discarded by RX Transaction Layer with Flow Control credits released.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 2.6 & 4.2.3.4.1-4.2.3.4.2, pp. 235-236, 357-362',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 2.6 & 4.2.3.4, pp. 235-236, 357-362',
  },
  {
    id: 'bus-tl-to-ide',
    fromEntityId: 'pcie-transaction-layer',
    toEntityId: 'pcie-ide-engine',
    plane: 'security-crypto',
    label: 'IDE Stream AES-GCM TLP Encryption/MAC',
    protocolLayers: ['PCIe OHC-C / IDE Prefix', 'AES-GCM-256', '96-bit MAC + PCRC'],
    interconnectType: 'PCIe 6.0 DOE / IDE Selective Stream',
    bandwidth: 'AES-GCM-256 Line-Rate',
    lanesOrWidth: '96b MAC TLP (OHC-C)',
    medium: 'serdes-lanes',
    summary:
      'Routes TLPs matching Link or Selective IDE Streams through inline AES-GCM-256 payload encryption, header AAD authentication, and 96-bit MAC verification.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '6.33.4 & 6.33.5',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'IDE TLP Authentication & Encryption',
            description:
              'Data payload encrypted as AES-GCM Plaintext; TLP Header + OHC + End-End Prefixes authenticated as AAD with 3DW (96-bit) MAC trailer.',
          },
          {
            name: 'Key Set Toggle (K Bit) & Sub-Streams',
            description:
              'Per-TLP K bit selects active key/IV slot across Posted, Non-Posted, and Completion Sub-Streams.',
          },
        ],
        notes:
          'Supports optional TLP aggregation (2, 4, or 8 TLPs per MAC) and optional 1DW PCRC trailer (TS=110b).',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.33.4, pp. 881-883',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 6.33.4, pp. 881-883',
  },
  {
    id: 'bus-tl-to-config',
    fromEntityId: 'pcie-transaction-layer',
    toEntityId: 'pcie-config-space',
    plane: 'control-admin',
    label: 'CfgRd/CfgWr0 Configuration Transactions',
    protocolLayers: ['CfgRd0 / CfgWr0', 'Cpl / CplD', 'OHC-A3'],
    interconnectType: 'PCIe 6.0 Type 0 Config ECAM (CfgRd0/Wr0)',
    bandwidth: 'Non-Posted 1-DW TLP',
    lanesOrWidth: '32-bit DW + OHC-A3',
    medium: 'serdes-lanes',
    summary:
      'Carries Non-Posted Type 0 Configuration Read/Write TLPs (Type 04h/24h in Flit Mode with OHC-A3 Byte Enables) to enumerate BARs and Extended Capabilities.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '2.2.1.2 & 2.2.7',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'CfgRd0 / CfgWr0 with OHC-A3',
            description:
              'ID-routed Non-Posted Configuration transactions targeting Function 4 KiB Configuration Space (Register Number + Extended Register Number).',
          },
        ],
        notes:
          'Configuration Requests always target TC0 and complete with Cpl (CfgWr0) or CplD (CfgRd0).',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 2.2.1.2 & Table 2-5 & Table 2-6, pp. 123, 131-132',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 2.2.1.2 & Table 2-5, pp. 123, 131-132',
  },
  {
    id: 'bus-tl-to-msix',
    fromEntityId: 'pcie-transaction-layer',
    toEntityId: 'pcie-msix-table',
    plane: 'control-admin',
    label: 'Outbound MSI-X Memory Write IRQ TLP',
    protocolLayers: ['MWr32 / MWr64 Posted TLP', 'MSI-X Vector Table', 'PBA'],
    interconnectType: 'PCIe 6.0 Posted MWr (16B CQE & MSI-X)',
    bandwidth: '1-DW IRQ Write TLP',
    lanesOrWidth: '32-bit Data @ 0xFEE0_xxxx',
    medium: 'serdes-lanes',
    summary:
      'Reads unmasked MSI-X Table entries (Message Address/Upper Address/Data) to emit Posted 1-DW Memory Write TLPs toward host APIC/ITS interrupt controllers.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '6.1.4 & 7.7.2',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: '1-DW Posted Memory Write TLP',
            size: '1 DW',
            description:
              'Uses Entry[k] Message Upper Address + Message Address and Message Data with all 4 First DW Byte Enables set (1111b).',
          },
        ],
        notes:
          'If Vector Control Mask Bit[0] or Function Mask is set, the Function sets Pending Bit k in the PBA instead of transmitting the MWr.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 7.7.2, pp. 1019, 1025-1026',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 7.7.2, pp. 1019, 1025-1026; NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.5.2, pp. 15-16',
  },
  {
    id: 'bus-tl-to-aer',
    fromEntityId: 'pcie-transaction-layer',
    toEntityId: 'pcie-aer-engine',
    plane: 'mutation-fault',
    label: 'Malformed/Poisoned/CTO AER Fault Reporting',
    protocolLayers: ['AER Status/Header Log', 'ERR_COR / ERR_NONFATAL / ERR_FATAL Msg'],
    interconnectType: 'PCIe 6.0 AER Fault & Header Log Bus',
    bandwidth: 'Event-Driven Msg TLP',
    lanesOrWidth: '14-DW Flit Header Log',
    medium: 'on-die-crossbar',
    summary:
      'Signals transaction-layer and link-layer faults (Poisoned TLP, Malformed TLP, ECRC, CTO, UR, IDE Check Failed) into AER Status/Header Log and generates Root Error Messages.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '6.2 & 7.8.4',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'AER Error Classification & Header Log Capture',
            description:
              'Logs unmasked error bit in AER Uncorrectable/Correctable Status, captures up to 14 DW Flit TLP header in Header Log, and sends ERR_COR/ERR_NONFATAL/ERR_FATAL Msg to Root Complex.',
          },
        ],
        notes:
          'Role-Based Error Reporting (mandatory for NVMe PCIe controllers) classifies Advisory Non-Fatal errors as Correctable when appropriate.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 7.8.4, pp. 1109-1119; NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.8.5.3 & 3.8.6, pp. 27, 31-33',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 7.8.4, pp. 1109-1119',
  },
  {
    id: 'bus-config-to-doe',
    fromEntityId: 'pcie-config-space',
    toEntityId: 'pcie-doe-mailbox',
    plane: 'security-crypto',
    label: 'DOE Extended Cap Object Exchange (SPDM/IDE_KM)',
    protocolLayers: ['DOE Extended Cap (002Eh)', 'CMA / SPDM', 'IDE_KM'],
    interconnectType: 'PCIe 6.0 DOE / IDE Selective Stream',
    bandwidth: '32-bit DW Mailbox Stream',
    lanesOrWidth: 'ExtCap 002Eh (+10h/+14h)',
    medium: 'serdes-lanes',
    summary:
      'Dispatches Config-Space CfgRd0/CfgWr0 accesses targeting DOE Extended Capability (002Eh) mailboxes (+10h/+14h) to exchange SPDM attestation and IDE_KM key objects.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '6.30 & 6.33.3 & 7.9.24',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'DOE Mailbox Streaming Protocol',
            offset: '+08h..+14h',
            description:
              'Host writes Data Object DWs to +10h and sets DOE Go (+08h[31]); device sets Data Object Ready (+0Ch[31]) for DW reads via +14h.',
          },
        ],
        notes:
          'DOE depends on Configuration Requests and is not usable directly for peer-to-peer between Functions without host software relay.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.30, 6.33 & 7.9.24, pp. 843-847, 863, 1295-1299',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 6.30 & 7.9.24, pp. 843-847, 1295-1299',
  },
  {
    id: 'bus-rc-ports-to-switch',
    fromEntityId: 'rc-root-ports',
    toEntityId: 'pcie-switch-domain',
    plane: 'in-band-data',
    label: 'PCIe 6.0 x16 Root Ports (RP0..RP3) -> Switch USP',
    protocolLayers: ['PCIe 6.0 Flit Mode', 'Type 1 Bridge Routing', 'ACS P2P Control'],
    interconnectType: 'PCIe 6.0 x16 Flit Fabric',
    bandwidth: '128 GB/s',
    lanesOrWidth: 'x16 PAM4 64 GT/s',
    medium: 'serdes-lanes',
    summary:
      'Connects Root Complex PCIe 6.0 Root Ports (RP0..RP3) to the PCIe Switch Upstream Port, carrying 256-byte Flits across x16 64.0 GT/s PAM4 differential lanes with Secondary/Subordinate bus and ACS policies.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '2.2.4, 4.2.3 & 6.12',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Type 1 Bridge Bus Numbering & Memory Windows',
            description:
              'Forwards downstream BAR0 MMIO / Type 1->0 Config TLPs and upstream 64-bit DMA / MSI-X TLPs between Root Ports and Switch hierarchy.',
          },
        ],
        notes:
          'Operates in mandatory 256B Flit Mode at 64.0 GT/s with Shared/Merged Flow Control credits.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 2.2.4, 4.2.3 & 6.12, pp. 119, 340-352, 751-754',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 2.2.4 & 4.2.3, pp. 119, 340-352',
  },
  {
    id: 'bus-gpu-p2p-to-pcie-switch',
    fromEntityId: 'gpu-dma-p2p-gds',
    toEntityId: 'pcie-switch-domain',
    plane: 'in-band-data',
    label: 'GPUDirect Storage BAR1 P2P DMA <-> PCIe 6.0 Switch',
    protocolLayers: ['PCIe 6.0 Flit Mode', 'ACS Direct Translated P2P', '64-bit BAR1 Aperture'],
    interconnectType: 'PCIe 6.0 x16 P2P / GPUDirect',
    bandwidth: '128 GB/s',
    lanesOrWidth: 'x16 PAM4',
    medium: 'serdes-lanes',
    summary:
      'Zero-copy Peer-to-Peer PCIe 6.0 x16 fabric link allowing NVMe SSD PRP/SGL DMA engines and GPU BAR1 apertures (GPUDirect Storage / cuFile) to transfer payloads directly across Switch Downstream Ports without host DRAM bounce buffers.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '6.12 (ACS P2P Direct Translated & Redirect Controls)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'ACS Direct Translated P2P (Offset 06h[6])',
            description:
              'Allows Translated (AT=10b) or unredirected 64-bit Memory Read/Write TLPs to route directly between NVMe DSP and GPU DSP at 128 GB/s.',
          },
        ],
        notes:
          'Eliminates CPU DRAM bounce copies and Root Complex Host Bridge traversal on AI training/checkpointing reads and writes.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.12, pp. 751-754; PCI Express Technology (MindShare), Ch. 19',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 6.12, pp. 751-754',
  },
  {
    id: 'bus-switch-to-retimer',
    fromEntityId: 'pcie-switch-domain',
    toEntityId: 'pcie-retimer-phy',
    plane: 'in-band-data',
    label: 'Switch DSP -> 64 GT/s PAM4 Retimer Segment A',
    protocolLayers: ['64.0 GT/s PAM4 1b/1b', 'LTSSM Phase 2/3 EQ', '256B Flit Stream'],
    interconnectType: 'PCIe 6.0 x16 Flit Fabric',
    bandwidth: '128 GB/s',
    lanesOrWidth: 'x16 PAM4 64 GT/s',
    medium: 'serdes-lanes',
    summary:
      'First physical PCB/riser differential Link segment from PCIe Switch Downstream Port to Retimer Upstream Pseudo Port with independent 64.0 GT/s Phase 2/3 Link Equalization.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '4.3.1 & 4.3.2 (Supported Retimer Topologies)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Upstream Link Segment Equalization',
            description:
              'Retimer Upstream Pseudo Port terminates Segment A ISI loss, recovers CDR clock, and re-transmits clean PAM4 symbols onto Segment B.',
          },
        ],
        notes:
          'Control SKP Ordered Sets with Margin Payload (ExtCap 0027h) address Retimer Pseudo-Port Receivers in-band.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.3.1-4.3.2, pp. 564-567',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 4.3.1-4.3.2, pp. 564-567',
  },
  {
    id: 'bus-retimer-to-edsff',
    fromEntityId: 'pcie-retimer-phy',
    toEntityId: 'pcie-edsff-connector',
    plane: 'in-band-data',
    label: 'Retimer Segment B -> EDSFF E3.S SFF-TA-1002 Bay',
    protocolLayers: ['64.0 GT/s PAM4 Precoded', '16-Tap DFE Reach Ext', 'SFF-TA-1002 Stripline'],
    interconnectType: 'PCIe 6.0 x4 EDSFF E3.S Link',
    bandwidth: '32 GB/s',
    lanesOrWidth: 'x4 PAM4 64 GT/s (1C)',
    medium: 'serdes-lanes',
    summary:
      'Re-timed and equalized 64.0 GT/s PAM4 backplane differential trace driving the SFF-TA-1002 EDSFF E3.S / E1.S hot-swap drive bay within the 36 dB end-to-end channel loss budget.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '4.3.2 & 8.4.1.10',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Downstream Pseudo Port -> EDSFF Backplane Segment',
            description:
              'Compensates backplane + orthogonal connector insertion loss with TX Precoding and 3-tap FIR pre/post-cursor equalization.',
          },
        ],
        notes:
          'Supports x4 (1C, 32 GB/s), x8 (2C, 64 GB/s), or x16 (4C, 128 GB/s) EDSFF backplane bays.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.3.2 & 8.4.1.10, pp. 566-567, 1374-1375',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 4.3.2 & 8.4.1.10, pp. 566-567, 1374-1375',
  },
  {
    id: 'bus-edsff-to-endpoint',
    fromEntityId: 'pcie-edsff-connector',
    toEntityId: 'pcie-endpoint-interface',
    plane: 'in-band-data',
    label: 'SFF-TA-1002 Card-Edge Fingers + PERST#/REFCLK/PWRBRK#',
    protocolLayers: ['SFF-TA-1002 / SFF-TA-1009', '64.0 GT/s PAM4 + 100MHz SRIS', '12V + Sideband'],
    interconnectType: 'PCIe 6.0 x4 EDSFF E3.S Link',
    bandwidth: '32 GB/s',
    lanesOrWidth: 'x4 PAM4 64 GT/s + Pins',
    medium: 'serdes-lanes',
    summary:
      'Mates the EDSFF E3.S / E1.S SSD paddle-card gold fingers to the PCIe Endpoint Upstream Port, delivering x4/x8/x16 64 GT/s PAM4 lanes, 100 MHz REFCLK (Common/SRIS), PERST#, PWRBRK#, and 12V/3.3Vaux.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: 'Section 10.1 (GFF-3..5) & Section 10.7 (FFE3-1..6)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SFF-TA-1009 Pin & Signal Interface',
            description:
              'Delivers high-speed PETp/n & PERp/n pairs with full/partial lane reversal plus PERST#, PWRDIS, PWRBRK#, and 3.3V SMBus v3.2.',
          },
        ],
        notes:
          'SRIS vs Common Clock mode switches cleanly on power cycle or PERST# assertion (FFE3-3).',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8, Section 10.1 & 10.7, pp. 232, 237-238',
      },
    ],
    sourceCitation:
      'OCP Datacenter NVMe SSD Specification v2.8, Section 10.1 & 10.7, pp. 232, 237-238',
  },
  {
    id: 'bus-endpoint-to-sriov',
    fromEntityId: 'pcie-endpoint-interface',
    toEntityId: 'pcie-sriov-vf-array',
    plane: 'control-admin',
    label: 'SR-IOV PF0 / VF1..VF64 ARI RID & VFBAR0 Demux',
    protocolLayers: ['SR-IOV ExtCap (0010h)', 'ARI 8-bit Function ID', 'VF BAR0 Stride'],
    interconnectType: 'SR-IOV PF/VF RID & BAR Demux',
    bandwidth: '32 GB/s – 128 GB/s',
    lanesOrWidth: 'PF0 + 64 VFs (ARI)',
    medium: 'on-die-crossbar',
    summary:
      'Demultiplexes inbound MMIO/Config TLPs and tags outbound DMA/MSI-X TLPs across PF0 and VF1..VF64 using ARI 8-bit Function numbers and strided VF BAR0/1 apertures.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '9.3.3.3 & 9.3.3.9–9.3.3.14',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'VF Enable, VF MSE & VF BAR0 Aperture',
            offset: 'SR-IOV + 08h / +24h',
            description:
              'Routes MMIO address VFBAR0 + (v - 1) * PageSize and ARI RID FirstVFOffset + (v - 1) * VFStride to VFv.',
          },
        ],
        notes:
          'Supports isolated per-VF Function Level Reset (PXDC.IFLR) and 14-bit Extended Tag Requester IDs.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 9.3.3, pp. 1450-1463',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 9.3.3, pp. 1450-1463',
  },
];
