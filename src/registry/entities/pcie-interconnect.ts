import type { CellMatrixCell, Entity } from '../../schema/atlas';

function buildFlit256ByteCells(): CellMatrixCell[] {
  const cells: CellMatrixCell[] = [];
  const eccGroupLabels = ['ECC0', 'ECC1', 'ECC2'] as const;

  for (let byteIdx = 0; byteIdx < 256; byteIdx++) {
    const row = Math.floor(byteIdx / 16);
    const col = byteIdx % 16;
    const eccGroup = eccGroupLabels[byteIdx % 3];

    if (byteIdx < 236) {
      let label = `T${byteIdx}`;
      let state = 'tlp-payload';
      let hex = '0x00';
      let tooltip = `Flit Byte ${byteIdx} (Lane ${col} UI ${row}): TLP stream space (${eccGroup})`;

      if (byteIdx < 4) {
        label = `H0.${byteIdx}`;
        state = 'tlp-header';
        hex = byteIdx === 0 ? '0x20' : byteIdx === 1 ? '0x01' : byteIdx === 2 ? '0x00' : '0x10';
        tooltip = `Flit Byte ${byteIdx}: TLP0 Header Base DW0 (MRd64 / Payload Flit), ${eccGroup}`;
      } else if (byteIdx < 16) {
        label = `H0.${byteIdx}`;
        state = 'tlp-header';
        hex = '0x00';
        tooltip = `Flit Byte ${byteIdx}: TLP0 Header Base DW1-DW3 (ReqID/Tag/Addr64), ${eccGroup}`;
      } else if (byteIdx < 20) {
        label = `OHC${byteIdx - 16}`;
        state = 'tlp-header';
        hex = '0x0F';
        tooltip = `Flit Byte ${byteIdx}: OHC-A1 (Byte Enables / PASID), ${eccGroup}`;
      } else if (byteIdx < 36) {
        label = `D${byteIdx - 20}`;
        state = 'tlp-payload';
        hex = '0xA5';
        tooltip = `Flit Byte ${byteIdx}: TLP Data Payload byte ${byteIdx - 20}, ${eccGroup}`;
      } else {
        label = `NOP`;
        state = 'tlp-nop';
        hex = '0x00';
        tooltip = `Flit Byte ${byteIdx}: TLP stream / NOP TLP padding (4DW aligned), ${eccGroup}`;
      }

      cells.push({
        id: `flit-b${byteIdx.toString().padStart(3, '0')}`,
        row,
        col,
        label,
        hex,
        state,
        tooltip,
      });
    } else if (byteIdx < 242) {
      const dlpIdx = byteIdx - 236;
      const dlpHex = ['0x40', '0x01', '0x00', '0x10', '0x20', '0x40'][dlpIdx] ?? '0x00';
      const dlpDesc =
        dlpIdx === 0
          ? 'DLP0: Flit Usage[7:6]=01b (Payload), PriorPayload[5], PayloadType[4], ReplayCmd[3:2], SeqNum[9:8]'
          : dlpIdx === 1
            ? 'DLP1: Flit Sequence Number[7:0]'
            : `DLP${dlpIdx}: DLLP / Optimized_Update_FC / Flit_Marker byte ${dlpIdx - 2}`;

      cells.push({
        id: `flit-b${byteIdx.toString().padStart(3, '0')}`,
        row,
        col,
        label: `DLP${dlpIdx}`,
        hex: dlpHex,
        state: 'dlp-control',
        tooltip: `Flit Byte ${byteIdx}: ${dlpDesc} (${eccGroup})`,
      });
    } else if (byteIdx < 250) {
      const crcIdx = byteIdx - 242;
      cells.push({
        id: `flit-b${byteIdx.toString().padStart(3, '0')}`,
        row,
        col,
        label: `CRC${crcIdx}`,
        hex: '0xC6',
        state: 'flit-crc',
        tooltip: `Flit Byte ${byteIdx}: 8-Byte Flit CRC[${crcIdx}] covering Bytes 0..241 (${eccGroup})`,
      });
    } else {
      // Bytes 250..255 in Table 4-10: ECC1[0], ECC2[0], ECC0[0], ECC1[1], ECC2[1], ECC0[1]
      const eccOrder = ['ECC1[0]', 'ECC2[0]', 'ECC0[0]', 'ECC1[1]', 'ECC2[1]', 'ECC0[1]'] as const;
      const eccIdx = byteIdx - 250;
      const label = eccOrder[eccIdx] ?? `ECC${eccIdx}`;
      cells.push({
        id: `flit-b${byteIdx.toString().padStart(3, '0')}`,
        row,
        col,
        label,
        hex: '0xE3',
        state: 'flit-fec',
        tooltip: `Flit Byte ${byteIdx}: 3-way interleaved FEC parity (${label}) correcting 1B error per ECC group`,
      });
    }
  }

  return cells;
}

export const entities: Entity[] = [
  {
    id: 'pcie-interconnect-root',
    name: 'PCIe 6.0 Interconnect Fabric',
    shortLabel: 'PCIe 6.0 Fabric',
    category: 'fabric-root',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto', 'mutation-fault'],
    parentId: null,
    zoneColor: '#0284c7',
    iconType: 'network',
    summary:
      'High-speed PCI Express 6.0 serial interconnect fabric connecting Root Complex to NVMe PCIe SSD endpoints',
    deepDetails:
      'Layered point-to-point full-duplex serial interconnect operating up to 64.0 GT/s per lane using PAM4 signaling, 1b/1b encoding, and fixed 256-byte Flit Mode framing. Enforces split-transaction ordering, credit-based flow control, link-level Ack/Nak replay, AER fault containment, SR-IOV virtualization, DOE object exchange, and IDE TLP cryptography.',
    layoutTier: 1,
    layerKind: 'physical-interconnect',
    elevationTier: 0,
    visualArchetype: 'switch-fabric',
    specs: [
      { label: 'Line Rate', value: '64.0 GT/s PAM4 (1b/1b)' },
      { label: 'Encoding', value: '256B Flit + 3-Way FEC' },
      { label: 'Peak x16 BW', value: '128 GB/s / dir (256 GB/s Duplex)' },
      { label: 'Active PM', value: 'L0p Width Scale · L1 Substates' },
    ],
    metrics: [
      {
        label: 'Link Rate',
        shortLabel: '64 GT/s x4',
        value: '64 GT/s PAM4 · x4 ≈ 30.2 GB/s/dir',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Raw x4 = 32 GB/s/dir; effective TLP payload ≈ 30.2 GB/s/dir after 236/256B Flit + DLP/CRC/FEC framing',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 4.2.3 & 4.2.3.3 (pp. 340-352)',
      },
      {
        label: 'FLIT Mode',
        shortLabel: '256B Flit+FEC',
        value: '256 B fixed + 3-way L0 FEC',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: '236B TLP + 6B DLP + 8B CRC + 6B 3-way interleaved FEC mandatory at 64.0 GT/s',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 4.2.3.1 & 4.2.3.3 (pp. 340-356)',
      },
      {
        label: 'Peak x16 BW',
        shortLabel: '128 GB/s x16',
        value: '128 GB/s/dir (256 GB/s duplex)',
        category: 'throughput',
        benchmarkNote: '16 lanes × 64.0 GT/s PAM4 (1b/1b encoding) for GPU/switch root links',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 4.2.3 (pp. 340-352)',
      },
    ],
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '1.1 & 2.1 & 4.2.3',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Flit Size (64.0 GT/s & Flit Mode)',
            size: '256 B',
            value: '236B TLP + 6B DLP + 8B CRC + 6B FEC',
            description:
              'Fixed 256-byte Flit layout interleaved byte-by-byte across active lanes (x1/x2/x4/x8/x16).',
          },
          {
            name: 'Data Rate (Gen6)',
            size: 'per Lane',
            value: '64.0 GT/s PAM4 (1b/1b)',
            description:
              '2-bit per UI PAM4 Gray-coded symbol transmission (256 GB/s raw x16 bidirectional).',
          },
        ],
        notes:
          'Flit Mode is mandatory when operating at 64.0 GT/s and uses fixed TLP/DLP byte offsets without STP/END/EDS framing tokens.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3 & 4.2.3.3, pp. 340-352',
      },
      {
        specName: 'NVM Express over PCIe Transport Specification, Revision 1.4',
        sectionRef: '2 & 3.1.1',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'PCIe Split-Transaction Transport',
            description:
              'Binds NVMe Submission/Completion Queue memory transfers and BAR0/BAR1 MMIO doorbells to PCIe Memory Read, Memory Write, and Completion TLPs.',
          },
        ],
        notes:
          'NVMe endpoints attach as PCI Express Endpoints exposing Type 0 Configuration Space and 64-bit BAR0/BAR1 controller registers.',
        sourceCitation:
          'NVM Express over PCIe Transport Specification, Revision 1.4, Section 2 & 3.1.1, pp. 8-9',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Chapter 1 & Section 4.2.3, pp. 99, 340-352',
  },
  {
    id: 'pcie-switch-domain',
    name: 'PCIe 6.0 Switch & Retimer Topology',
    shortLabel: 'Switch & Retimers',
    category: 'fabric-switch',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto', 'mutation-fault'],
    parentId: 'pcie-interconnect-root',
    zoneColor: '#0369a1',
    iconType: 'git-fork',
    summary:
      'PCIe Root Port, Downstream/Upstream Switch Ports, P2P routing, ACS, and L0/L1 retimers',
    deepDetails:
      'Routes TLPs across PCIe hierarchy domains using Bus/Device/Function (ID routing) for Configuration and Completion TLPs and 32/64-bit BAR memory apertures for Memory TLPs. Access Control Services (ACS) enforces peer-to-peer isolation, Request/Completion redirection, and egress blocking. Retimers instantiate two Pseudo Ports (Upstream/Downstream) that recover clock/data, execute independent Link Equalization per segment, and remain transparent to Data Link and Transaction Layers while forbidding L0s.',
    visualArchetype: 'switch-fabric',
    specs: [
      { label: 'Port Topology', value: 'x16 USP <-> Multi-Port x4/x16 DSP' },
      { label: 'TLP Routing', value: '64-bit BAR Addr & BDF ID Routing' },
      { label: 'P2P Isolation', value: 'ACS ExtCap 000Dh (Redirect / Direct)' },
      { label: 'IDE Security', value: 'Flow-Through Selective IDE Streams' },
    ],
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Switch Routing, ACS Policy & Retimer Segment Table',
      subtitle: 'Downstream Port forwarding, ACS Extended Cap (000Dh), and Retimer Pseudo Ports',
      sourceColumnLabel: 'Fabric Rule / Port',
      targetColumnLabel: 'Action / Route',
      metaColumnLabel: 'Spec Mechanism',
      entries: [
        {
          id: 'sw-route-bdf',
          sourceKey: 'CfgRd0 / CplD (BDF 02:00.0)',
          sourceHex: '0x0200',
          targetValue: 'DSP 1 -> Endpoint Port',
          targetHex: 'SecBus=02h',
          meta: 'ID-Routed Type 1->0 Conversion',
          status: 'valid',
        },
        {
          id: 'sw-route-bar0',
          sourceKey: 'MWr64 (NVMe BAR0 Aperture)',
          sourceHex: '0xF800_0000',
          targetValue: 'DSP 1 -> BAR0/BAR1',
          targetHex: 'MemBase/Lim',
          meta: '64-bit Address Routing',
          status: 'valid',
        },
        {
          id: 'sw-acs-p2p',
          sourceKey: 'ACS P2P Request Redirect',
          sourceHex: 'Bit[2]=1',
          targetValue: 'Redirect P2P Req -> Root Port',
          targetHex: 'ACS Cap 000Dh',
          meta: 'IOMMU Validation / ACS Isolation',
          status: 'valid',
        },
        {
          id: 'sw-acs-cpl',
          sourceKey: 'ACS P2P Cpl Redirect (RO=0)',
          sourceHex: 'Bit[3]=1',
          targetValue: 'Redirect Upstream -> RC',
          targetHex: 'Order Safe',
          meta: 'Prevents Cpl passing Redirected Req',
          status: 'valid',
        },
        {
          id: 'sw-retimer-seg',
          sourceKey: 'Retimer Pseudo Ports (USP<->DSP)',
          sourceHex: 'L0s=Dis',
          targetValue: 'Fwd Ordered Sets / Flits',
          targetHex: '64.0 GT/s EQ',
          meta: 'Transparent to DLL/TL; L0p/L1 OK',
          status: 'valid',
        },
        {
          id: 'sw-ide-flowthru',
          sourceKey: 'Flow-Through Selective IDE',
          sourceHex: 'CapBit[2]=1',
          targetValue: 'Pass Encrypted IDE TLPs',
          targetHex: 'End-to-End MAC',
          meta: 'Protects against Switch Reprogram',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '6.12',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'ACS P2P Request Redirect',
            description:
              'Redirects peer-to-peer Requests upstream to the Root Complex for validation; Completions are never redirected by this control.',
          },
          {
            name: 'ACS P2P Completion Redirect',
            description:
              'Redirects peer-to-peer Completions with Relaxed Ordering (RO) clear upstream toward RC to prevent ordering violations.',
          },
          {
            name: 'ACS P2P Egress Control',
            description:
              'Selectively blocks peer-to-peer Requests between Switch Downstream Ports and logs ACS Violation (AER bit 21).',
          },
          {
            name: 'ACS Direct Translated P2P',
            description:
              'Permits peer-to-peer Memory Requests with AT=Translated (10b) to route directly even when redirect/egress controls are active.',
          },
        ],
        notes:
          'ACS guarantees isolation and IOMMU enforcement across Switch Downstream Ports and Root Ports.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.12, pp. 751-754',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '4.3 & 4.3.1',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Retimer Pseudo Ports (Upstream / Downstream)',
            description:
              'Independent 100 MHz Refclk TX, dynamic Port orientation, per-segment Link Equalization at 8.0-64.0 GT/s, and dynamic Flit Mode capture.',
          },
          {
            name: 'L0s Prohibition with Retimers',
            value: 'Disabled',
            description:
              'System software must not enable L0s on any Link containing a Retimer; L1 and L0p remain supported.',
          },
        ],
        notes:
          'Retimers are protocol-transparent to the Data Link and Transaction Layers while adding Link segment latency accounted for in Retry/Ack timers.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.3 & 4.3.1, pp. 564-566',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 4.3 & 6.12, pp. 564-566, 751-754',
  },
  {
    id: 'pcie-retimer-phy',
    name: 'PCIe 6.0 64 GT/s PAM4 Signal Retimer',
    shortLabel: 'PAM4 Retimer',
    category: 'phy-retimer',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'pcie-interconnect-root',
    zoneColor: '#0284c7',
    iconType: 'radio',
    summary:
      'Protocol-transparent 64.0 GT/s PAM4 SerDes retimer with dual Pseudo Ports, 6-pole CTLE + 16-tap DFE equalization, and 36 dB reach extension',
    deepDetails:
      'Extends PCIe 6.0 physical channel reach across server motherboards, risers, and EDSFF backplanes up to a 36 dB total two-segment loss budget at 16 GHz Nyquist. Implements dynamic Upstream and Downstream Pseudo Ports that participate in LTSSM Execution Mode during Phase 2/3 Link Equalization and Polling.Compliance, then switch to low-latency Forwarding Mode for 256B Flits and 1b/1b Control SKP Ordered Sets (including Lane Margining payloads via ExtCap 0027h and 64.0 GT/s PHY ExtCap 0031h). Incorporates 6-pole/3-zero CTLE (-5 to -15 dB ADC), PAM4 Precoding, and a 16-tap Decision Feedback Equalizer (|d1/h0| < 0.55) while forbidding L0s.',
    visualArchetype: 'connector-phy',
    specs: [
      { label: 'SerDes EQ', value: '6-Pole CTLE + 16-Tap PAM4 DFE' },
      { label: 'Reach Budget', value: 'Up to 36 dB Loss @ 16 GHz Nyquist' },
      { label: 'Pseudo-Ports', value: 'Dual USP/DSP LTSSM Exec & Fwd' },
      { label: 'Margining', value: 'ExtCap 0027h & 64 GT/s Cap 0031h' },
    ],
    metrics: [
      {
        label: 'Channel Reach',
        shortLabel: '36 dB Reach',
        value: 'Up to 36 dB @ 16 GHz Nyquist',
        category: 'reliability',
        highlight: true,
        benchmarkNote: 'Two-segment retimer equalization budget across backplanes and EDSFF risers',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 4.3 & 8.4.1.9-8.4.1.10 (pp. 564-567, 1372-1375)',
      },
      {
        label: 'SerDes EQ',
        shortLabel: '16-Tap DFE',
        value: '6-Pole CTLE (-5..-15 dB) + 16-Tap DFE',
        category: 'efficiency',
        benchmarkNote: 'PAM4 precoding bounds burst errors with |d1/h0| < 0.55 and weighted sum < 0.85',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 8.4.1.10 (pp. 1372-1375)',
      },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Retimer Lane Margining (0027h) & 64.0 GT/s EQ Control (0031h)',
      subtitle: 'Per-lane PAM4 eye margining, TX precoding & 16-tap DFE status across Segment A/B',
      bitWidth: 32,
      fields: [
        {
          id: 'rt-rx-num',
          name: 'Rx Number[2:0]',
          msb: 2,
          lsb: 0,
          valueHex: '0x3',
          valueBin: '011',
          description: 'Margining Lane Control[2:0]: 010b/011b targets Retimer Upstream/Downstream Pseudo Port Receiver',
        },
        {
          id: 'rt-margin-type',
          name: 'Margin Type[2:0]',
          msb: 5,
          lsb: 3,
          valueHex: '0x4',
          valueBin: '100',
          description: 'Bits[5:3]: 011b Timing Margining, 100b Voltage Margining (3 PAM4 vertical eyes)',
        },
        {
          id: 'rt-usage-model',
          name: 'Usage Model',
          msb: 6,
          lsb: 6,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Bit[6]: 0b Precise Eye Margin Reporting via 1b/1b Control SKP Margin Payload',
        },
        {
          id: 'rt-precode-on',
          name: 'TX Precode On',
          msb: 7,
          lsb: 7,
          valueHex: '0x1',
          valueBin: '1',
          description: ' PAM4 2-bit Gray/Precoding enabled to bound DFE burst errors to single symbol edges',
        },
        {
          id: 'rt-margin-payload',
          name: 'Margin Payload[7:0]',
          msb: 15,
          lsb: 8,
          valueHex: '0x24',
          description: 'Margining step offset & error-count threshold in UI / mV increments',
        },
        {
          id: 'rt-eq-p123',
          name: 'G6 EQ Complete',
          msb: 19,
          lsb: 16,
          valueHex: '0xF',
          valueBin: '1111',
          description: '64.0 GT/s Status (0031h +0Ch): EQ 64 GT/s Complete, Phase 1/2/3 Successful',
        },
        {
          id: 'rt-ctle-adc',
          name: 'CTLE DC Gain',
          msb: 23,
          lsb: 20,
          valueHex: '0x9',
          valueBin: '1001',
          description: '6-Pole/3-Zero CTLE ADC step (-9 dB selected across -5 to -15 dB range)',
        },
        {
          id: 'rt-dfe-taps',
          name: '16-Tap DFE Ratio',
          msb: 31,
          lsb: 24,
          valueHex: '0x3A',
          description: 'Weighted 16-tap PAM4 DFE sum < 0.85 and |d1/h0| < 0.55 locked in Forwarding Mode',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '4.3, 4.3.2 & 8.4.1.9–8.4.1.10',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Retimer Pseudo Ports (Execution vs Forwarding Mode)',
            description:
              'Executes Phase 2/3 Link Equalization independently on each Link segment, captures Flit Mode Supported during Polling/Configuration, and forwards 256B Flits and SKP Ordered Sets.',
          },
          {
            name: '64.0 GT/s Behavioral CTLE & 16-Tap PAM4 DFE',
            value: '|d1/h0| < 0.55, Weighted Sum < 0.85',
            description:
              '6-pole/3-zero CTLE (-5 to -15 dB in 1 dB steps) paired with 16-tap PAM4 DFE (-1, -1/3, +1/3, +1 levels) and TX/RX Precoding.',
          },
        ],
        notes:
          'Up to two Retimers may sit on a PCIe 6.0 Link; L0s must remain disabled while L0p and L1/L1 PM Substates are supported.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.3.1-4.3.2 & 8.4.1.9-8.4.1.10, pp. 564-567, 1372-1375',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '7.7.7 (0031h) & 7.7.10 (0027h)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Physical Layer 64.0 GT/s Extended Capability (0031h)',
            offset: '+00h..+20h',
            description:
              '64.0 GT/s Capabilities, Control, Status (EQ Complete, Phase 1/2/3 Success), and Per-Lane Equalization Control (TX Preset / RX Preset Hint).',
          },
          {
            name: 'Lane Margining at the Receiver Extended Capability (0027h)',
            offset: '+08h / +0Ah per Lane',
            description:
              'Per-lane Margining Lane Control and Status registers addressing End Ports and Retimer Pseudo-Port Receivers via Control SKP Margin Payloads.',
          },
        ],
        notes:
          'Mandatory on all Ports supporting >= 16.0 GT/s including Retimer-connected 64.0 GT/s links.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 7.7.7 & 7.7.10, pp. 1056-1061, 1080-1083',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 4.3, 7.7.7, 7.7.10 & 8.4.1.10, pp. 564-567, 1056-1083, 1372-1375',
  },
  {
    id: 'pcie-edsff-connector',
    name: 'EDSFF E3.S / SFF-TA-1002 x4/x8/x16 Edge Connector',
    shortLabel: 'EDSFF SFF-TA-1002',
    category: 'physical-connector',
    planeTags: ['in-band-data', 'control-admin', 'oob-management', 'mutation-fault'],
    parentId: 'pcie-interconnect-root',
    zoneColor: '#0e7490',
    iconType: 'plug',
    summary:
      'Hot-swappable SFF-TA-1002 (1C/2C/4C) card-edge bay carrying 64 GT/s differential lanes, 12V/3.3Vaux rails, PERST#, 100 MHz REFCLK, PWRBRK#, and SMBus',
    deepDetails:
      'Enterprise & Datacenter Standard Form Factor (EDSFF E3.S / E1.S per SFF-TA-1008, SFF-TA-1006, and SFF-TA-1009 pinout over SFF-TA-1002 high-speed orthogonal/straddle connectors). Scales modularly across 1C (x4, 56-pin), 2C (x8, 84-pin), and 4C (x16, 140-pin) bays with staggered hot-plug pre-charge grounds, 12V main power (up to 70W) + 3.3Vaux, 100 MHz differential REFCLK (Common Clock or SRIS per FFE3-3), PERST# fundamental reset, PWRDIS power cycle, PWRBRK# emergency power-brake notification, 3.3V SMBus 3.2 (SMCLK/SMDAT for NVMe-MI MCTP), and DualPortEn#.',
    visualArchetype: 'connector-phy',
    specs: [
      { label: 'Connector Std', value: 'SFF-TA-1002 1C (x4) / 2C (x8) / 4C (x16)' },
      { label: 'Diff Impedance', value: '85 Ohm High-Speed Pairs @ 64.0 GT/s' },
      { label: 'Power Delivery', value: '12V Main (25W–70W) + 3.3Vaux + PWRDIS' },
      { label: 'Control & OOB', value: 'PERST# · 100MHz SRIS · PWRBRK# · SMBus' },
    ],
    metrics: [
      {
        label: 'EDSFF Power',
        shortLabel: 'E3.S 40–70W',
        value: 'E1.S 25W / E3.S 40–70W (12V rail)',
        category: 'power',
        highlight: true,
        benchmarkNote: 'Sustained Max Average Power (MAP) over 1 s window (≤ 2 ms sampling) per OCP PCM-1..3',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 10.1-10.7 (FFE3-1..6, PCM-1..4, pp. 232-238)',
      },
      {
        label: 'Peak Power Cap',
        shortLabel: '1.5× 100µs Pk',
        value: '≤ 1.3–1.5× MAP (100 µs window)',
        category: 'power',
        benchmarkNote: '100 µs transient peak power cap bounded by OCP PCM-2/3 alongside PWRBRK# throttle',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 10.1-10.7 (pp. 232-238)',
      },
    ],
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'SFF-TA-1002 / SFF-TA-1009 EDSFF E3.S Edge Connector Pin Bay Map',
      subtitle: 'Modular Power/Sideband Bay + 1C (x4) / 2C (x8) / 4C (x16) 64 GT/s Differential Bays',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'power', label: '12V / 3.3Vaux / PWRDIS', color: '#d97706' },
        { state: 'clock-rst', label: '100MHz REFCLK / PERST#', color: '#0284c7' },
        { state: 'sideband', label: 'SMBus / PWRBRK# / LED', color: '#7c3aed' },
        { state: 'serdes', label: '64 GT/s PAM4 Diff Lanes', color: '#059669' },
      ],
      cells: [
        {
          id: 'edsff-p12v',
          row: 0,
          col: 0,
          label: '12V Rail',
          hex: '12.0V',
          state: 'power',
          tooltip: '12V Main Power Pins + Pre-charge GND: supplies up to 70W sustained MAP (OCP PCM-1)',
        },
        {
          id: 'edsff-vaux',
          row: 0,
          col: 1,
          label: '3.3Vaux',
          hex: '3.3V',
          state: 'power',
          tooltip: '3.3Vaux Standby Rail powering BMC/FRU VPD & Amber Fault LED independent of 12V/PWRDIS',
        },
        {
          id: 'edsff-pwrdis',
          row: 0,
          col: 2,
          label: 'PWRDIS',
          hex: '0b (On)',
          state: 'power',
          tooltip: 'Power Disable Pin (FFE3-2 / FFE1S-9): asserting High cycles internal SSD power domain',
        },
        {
          id: 'edsff-pwrbrk',
          row: 0,
          col: 3,
          label: 'PWRBRK#',
          hex: '1b (Idle)',
          state: 'sideband',
          tooltip: 'Emergency Power Brake (Active Low): triggers immediate throttling / PLP prepare on PSU fault',
        },
        {
          id: 'edsff-refclk0',
          row: 1,
          col: 0,
          label: 'REFCLK0±',
          hex: '100MHz',
          state: 'clock-rst',
          tooltip: '100 MHz Differential Reference Clock Port 0 (supports Common Clock & SRIS per FFE3-3)',
        },
        {
          id: 'edsff-perst0',
          row: 1,
          col: 1,
          label: 'PERST0#',
          hex: '1b (Run)',
          state: 'clock-rst',
          tooltip: 'PCIe Fundamental Hardware Reset (Active Low): recovers even hung controller FW (OCP PCI-5)',
        },
        {
          id: 'edsff-smbus',
          row: 1,
          col: 2,
          label: 'SMCLK/DAT',
          hex: '400kHz',
          state: 'sideband',
          tooltip: '3.3V SMBus v3.2 2-wire OOB bus carrying MCTP / NVMe-MI health & thermal polling',
        },
        {
          id: 'edsff-prsnt-led',
          row: 1,
          col: 3,
          label: 'PRSNT#/LED',
          hex: '1C/2C',
          state: 'sideband',
          tooltip: 'PRSNT0# hot-plug detect, DUALPORTEN#, Green Activity LED & Amber Fault LED',
        },
        {
          id: 'edsff-lane-0-1',
          row: 2,
          col: 0,
          label: 'PET/R 0..1',
          hex: '1C Bay',
          state: 'serdes',
          tooltip: '1C Connector Lanes 0..1 (PETp0/n0, PERp0/n0..1): 64.0 GT/s PAM4 Port A primary lanes',
        },
        {
          id: 'edsff-lane-2-3',
          row: 2,
          col: 1,
          label: 'PET/R 2..3',
          hex: '1C (x4)',
          state: 'serdes',
          tooltip: '1C Connector Lanes 2..3: completes x4 32 GB/s EDSFF E3.S / E1.S link (or 2x2 Dual-Port)',
        },
        {
          id: 'edsff-lane-4-5',
          row: 2,
          col: 2,
          label: 'PET/R 4..5',
          hex: '2C Bay',
          state: 'serdes',
          tooltip: '2C Extension Bay Lanes 4..5 + REFCLK1± / PERST1# for x8 or Dual-Port 2x4 configurations',
        },
        {
          id: 'edsff-lane-6-7',
          row: 2,
          col: 3,
          label: 'PET/R 6..7',
          hex: '2C (x8)',
          state: 'serdes',
          tooltip: '2C Extension Bay Lanes 6..7: completes x8 64 GB/s link bandwidth',
        },
        {
          id: 'edsff-lane-8-9',
          row: 3,
          col: 0,
          label: 'PET/R 8..9',
          hex: '4C Bay',
          state: 'serdes',
          tooltip: '4C Orthogonal Bay Lanes 8..9 for high-bandwidth x16 AI/HBF storage endpoints',
        },
        {
          id: 'edsff-lane-10-11',
          row: 3,
          col: 1,
          label: 'PET/R 10..11',
          hex: '4C Bay',
          state: 'serdes',
          tooltip: '4C Orthogonal Bay Lanes 10..11 (85-Ohm differential stripline)',
        },
        {
          id: 'edsff-lane-12-13',
          row: 3,
          col: 2,
          label: 'PET/R 12..13',
          hex: '4C Bay',
          state: 'serdes',
          tooltip: '4C Orthogonal Bay Lanes 12..13 (64.0 GT/s PAM4)',
        },
        {
          id: 'edsff-lane-14-15',
          row: 3,
          col: 3,
          label: 'PET/R 14..15',
          hex: '4C (x16)',
          state: 'serdes',
          tooltip: '4C Orthogonal Bay Lanes 14..15: completes full x16 128 GB/s unidirectional link',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: 'Section 10.1–10.7 (GFF-3..5, PCM-1..3, FFE1S-1..12, FFE3-1..6)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SFF-TA-1002 / SFF-TA-1008 / SFF-TA-1009 Compliance',
            value: '1C (x4) / 2C (x8) / 4C (x16)',
            description:
              'Adheres to EDSFF E3/E1 mechanical & pin specifications with hot-swap (GFF-5), full/partial lane reversal (GFF-3), and x1/x2/x4 negotiation (GFF-4).',
          },
          {
            name: 'SRIS & PERST# / PWRDIS / SMBus v3.2',
            description:
              'Supports Common Clock <-> SRIS switching on PERST# or power cycle (FFE3-3), PWRDIS cycling, 3.3V SMBus v3.2 (Vih max 3.465V), and Amber LED independence from 12V/PWRDIS.',
          },
        ],
        notes:
          'OCP PCM-1..3 bound sustained Max Average Power over 1 s windows (<= 2 ms sampling) and 100 us peak power windows (<= 1.3x–1.5x MAP).',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8, Section 10.1-10.7, pp. 232-238',
      },
    ],
    sourceCitation:
      'OCP Datacenter NVMe SSD Specification v2.8, Section 10.1-10.7 (FFE3-1..6, PCM-1..4), pp. 232-238; SFF-TA-1002 & SFF-TA-1009',
  },
  {
    id: 'pcie-endpoint-interface',
    name: 'PCIe Endpoint Function Interface (PF/VF)',
    shortLabel: 'Endpoint PF/VF',
    category: 'endpoint-interface',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto', 'mutation-fault'],
    parentId: 'pcie-interconnect-root',
    zoneColor: '#0ea5e9',
    iconType: 'cpu',
    summary:
      'Physical/Virtual Function PCIe device interface exposing BAR0/BAR2, SR-IOV, and MSI-X',
    deepDetails:
      'Top-level PCI Express Endpoint Upstream Port container hosting Physical Functions (PFs) and SR-IOV Virtual Functions (VFs). Integrates Type 0 Configuration Space, 64-bit BAR0/BAR1 register windows, MSI-X Interrupt Table/PBA, AER fault logging, Transaction/Data Link/Physical Flit layers, DOE mailbox, and IDE encryption engine. Supports Function Level Reset (FLR) and up to 14-bit Tag Requester IDs.',
    visualArchetype: 'connector-phy',
    specs: [
      { label: 'Link Width', value: 'PCIe 6.0 x4 (32 GB/s) / x16 (128 GB/s)' },
      { label: 'Function Scale', value: 'PF0 + Up to 64 SR-IOV VFs (ARI)' },
      { label: 'Requester Tags', value: '10-Bit / 14-Bit Extended Tags' },
      { label: 'Reset & RBER', value: 'PXDCAP.FLRC=1b · RER=1b Mandatory' },
    ],
    metrics: [
      {
        label: 'Extended Tags',
        shortLabel: '14b 16K Tags',
        value: '10-bit (1,024) / 14-bit (16K MRd)',
        category: 'iops',
        highlight: true,
        benchmarkNote: 'High outstanding Non-Posted MRd tag depth sustains full PCIe 6.0 bandwidth-delay product',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 9.3.3 & 7.5.3 (pp. 1450-1463)',
      },
      {
        label: 'VF Scaling',
        shortLabel: 'Up to 64 VFs',
        value: 'PF0 + up to 64 SR-IOV VFs (ARI)',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'SR-IOV ExtCap 0010h + ARI enables >8 Functions per bus with isolated VF BAR0 windows',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 9.3.3.3 (pp. 1452-1456)',
      },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Endpoint Link Status & SR-IOV Control Summary',
      subtitle: 'PXLS (PXCAP+12h) & SR-IOV Control (Offset 08h, Cap ID 0010h)',
      bitWidth: 32,
      fields: [
        {
          id: 'ep-cls',
          name: 'CLS (Link Speed)',
          msb: 3,
          lsb: 0,
          valueHex: '0x6',
          valueBin: '0110',
          description: 'Current Link Speed: 6h = 64.0 GT/s (PCIe 6.0 PAM4)',
          enumOptions: [
            { label: '16.0 GT/s (Gen4)', value: '4', hex: '0x4' },
            { label: '32.0 GT/s (Gen5)', value: '5', hex: '0x5' },
            { label: '64.0 GT/s (Gen6)', value: '6', hex: '0x6' },
          ],
        },
        {
          id: 'ep-nlw',
          name: 'NLW (Link Width)',
          msb: 9,
          lsb: 4,
          valueHex: '0x4',
          valueBin: '000100',
          description: 'Negotiated Link Width: 04h = x4 (08h = x8, 10h = x16)',
        },
        {
          id: 'ep-flit-active',
          name: 'Flit Mode Active',
          msb: 10,
          lsb: 10,
          valueHex: '0x1',
          valueBin: '1',
          description: 'Data Stream operating in 256B Flit Mode (mandatory at 64.0 GT/s)',
        },
        {
          id: 'ep-flr-cap',
          name: 'FLRC (PXDCAP[28])',
          msb: 11,
          lsb: 11,
          valueHex: '0x1',
          valueBin: '1',
          description: 'Function Level Reset Capability (mandatory for NVMe controllers)',
        },
        {
          id: 'ep-sriov-vfe',
          name: 'VF Enable',
          msb: 16,
          lsb: 16,
          valueHex: '0x1',
          valueBin: '1',
          description: 'SR-IOV Control[0]: Enables VFs associated with PF in PCIe fabric',
        },
        {
          id: 'ep-sriov-mse',
          name: 'VF MSE',
          msb: 17,
          lsb: 17,
          valueHex: '0x1',
          valueBin: '1',
          description: 'SR-IOV Control[3]: Enables Memory Space for enabled VFs',
        },
        {
          id: 'ep-sriov-ari',
          name: 'ARI Hierarchy',
          msb: 18,
          lsb: 18,
          valueHex: '0x1',
          valueBin: '1',
          description: 'SR-IOV Control[4]: ARI Capable Hierarchy for >8 Functions per Bus',
        },
        {
          id: 'ep-vf-14btag',
          name: 'VF 14b Tag En',
          msb: 19,
          lsb: 19,
          valueHex: '0x1',
          valueBin: '1',
          description: 'SR-IOV Control[6]: VF 14-Bit Tag Requester Enable',
        },
        {
          id: 'ep-rsvd',
          name: 'Reserved / Platform Bits',
          msb: 31,
          lsb: 20,
          valueHex: '0x000',
          description: 'Reserved / remaining status summary bits',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '9.3.3 & 9.3.3.3',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'SR-IOV Extended Capability ID',
            offset: '00h',
            bits: '15:0',
            value: '0010h',
            access: 'RO',
            description: 'Identifies the Single Root I/O Virtualization Extended Capability.',
          },
          {
            name: 'SR-IOV Control (VF Enable)',
            offset: '08h',
            bits: '0',
            access: 'RW',
            description:
              'When Set, VFs respond to and issue PCIe transactions; clearing destroys all VF state.',
          },
          {
            name: 'TotalVFs / InitialVFs / NumVFs',
            offset: '0Ch-10h',
            access: 'RO / RW',
            description:
              'Total and initial VF counts supported by PF, and active NumVFs programmed by system software.',
          },
          {
            name: 'VF BAR0..VF BAR5',
            offset: '24h-38h',
            access: 'RW',
            description:
              'Base Address Registers shared as a template aperture across all enabled VFs (stride * NumVFs).',
          },
        ],
        notes:
          'SR-IOV must only be present in Type 0 Configuration Space Headers (PFs) and never in Type 1 Headers.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 9.3.3 & 9.3.3.3, pp. 1450-1456',
      },
      {
        specName: 'NVM Express over PCIe Transport Specification, Revision 1.4',
        sectionRef: '3.8.5.3 & 3.8.5.4',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'PXDCAP.FLRC (Function Level Reset Capability)',
            offset: 'PXCAP + 04h',
            bits: '28',
            value: '1b',
            access: 'RO',
            description: 'NVM Express controllers shall support Function Level Reset.',
          },
          {
            name: 'PXDC.IFLR (Initiate Function Level Reset)',
            offset: 'PXCAP + 08h',
            bits: '15',
            access: 'RW',
            description: 'Writing 1b initiates Function Level Reset; always reads 0b.',
          },
        ],
        notes:
          'NVMe over PCIe mandates FLR and Role-Based Error Reporting (PXDCAP.RER = 1b).',
        sourceCitation:
          'NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.8.5.3 & 3.8.5.4, pp. 26-27',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 9.3.3, pp. 1450-1456; NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.8.5, pp. 25-27',
  },
  {
    id: 'pcie-sriov-vf-array',
    name: 'SR-IOV Physical & Virtual Functions (PF0 + VF1..VF64)',
    shortLabel: 'SR-IOV PF0/VF1..64',
    category: 'virtualization-fabric',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#2563eb',
    iconType: 'sriov-vf-array',
    layerKind: 'protocol-plane',
    summary:
      'Hardware SR-IOV PF0 + VF1..VF64 demultiplexer mapping ARI Requester IDs and strided VF BAR0 doorbell apertures to NVMe Primary/Secondary controllers',
    deepDetails:
      'Governed by the SR-IOV Extended Capability (ID 0010h, Section 9.3.3) in PF0 Type 0 Configuration Space. Programs TotalVFs/InitialVFs (+0Eh/+0Ch), NumVFs (+10h), System Page Size (+20h), and VF BAR0..VF BAR5 (+24h..+38h), allocating each VFv an isolated MMIO aperture and an ARI 8-bit Function ID (First VF Offset +14h and VF Stride +16h). Pairs directly with NVMe Virtualization Enhancements (Admin Opcode 1Ch Section 5.3.6, Identify CNS 15h Secondary Controller List Section 5.2.14.3.2) to assign Flexible Resources—Virtual Queues (VQ) and Virtual Interrupts (VI)—before VF FLR and transitioning Secondary Controllers Online.',
    visualArchetype: 'switch-fabric',
    specs: [
      { label: 'ExtCap ID', value: '0010h (SR-IOV v1 · ARI Hierarchy)' },
      { label: 'VF Scaling', value: 'PF0 + VF1..VF64 (Offset=1, Stride=1)' },
      { label: 'VF BAR0 Slice', value: 'VFBAR0 + (v-1) * PageSize Doorbells' },
      { label: 'NVMe Binding', value: 'Opcode 1Ch Secondary Ctrl VQ/VI' },
    ],
    metrics: [
      {
        label: 'VF Isolation',
        shortLabel: '64 VFs / PF',
        value: 'Up to 64 VFs/PF (ARI RID + VFBAR0)',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'Page-aligned VF BAR0 stride enables zero-trap EPT passthrough per tenant VM',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 9.3.3 (pp. 1450-1463)',
      },
      {
        label: 'VF FLR Reset',
        shortLabel: 'FLR ≤ 100ms',
        value: '≤ 100 ms independent per-VF FLR',
        category: 'latency',
        benchmarkNote: 'Resets a single VF Secondary Controller without impacting PF0 or sibling VFs',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 6.6.2 & 9.3.3 (pp. 1450-1463)',
      },
    ],
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'SR-IOV PF0 / VF1..VF64 Requester ID, VF BAR0 & NVMe VQ/VI Map',
      subtitle: 'ExtCap 0010h (NumVFs=64, ARI=1b) + NVMe Secondary Controller List (CNS 15h)',
      sourceColumnLabel: 'PCIe Function (ARI RID)',
      targetColumnLabel: 'BAR0 Aperture & NVMe Ctrl',
      metaColumnLabel: 'Assigned VQ / VI & State',
      entries: [
        {
          id: 'sriov-pf0',
          sourceKey: 'PF0 (BDF 03:00.0)',
          sourceHex: '0x0300',
          targetValue: 'MLBAR 0xF800_0000 -> Primary CNTLID 0001h',
          targetHex: '16 KiB',
          meta: 'Virt Mgmt (1Ch) · VQ/VI Pool Owner',
          status: 'valid',
        },
        {
          id: 'sriov-vf1',
          sourceKey: 'VF1 (ARI 03:00.1)',
          sourceHex: '0x0301',
          targetValue: 'VFBAR0 + 0x00_0000 -> Sec CNTLID 0011h',
          targetHex: '16 KiB',
          meta: '16 VQs / 16 VIs · Online (Guest VM 1)',
          status: 'valid',
        },
        {
          id: 'sriov-vf2',
          sourceKey: 'VF2 (ARI 03:00.2)',
          sourceHex: '0x0302',
          targetValue: 'VFBAR0 + 0x00_4000 -> Sec CNTLID 0012h',
          targetHex: '16 KiB',
          meta: '16 VQs / 16 VIs · Online (Guest VM 2)',
          status: 'valid',
        },
        {
          id: 'sriov-vf3',
          sourceKey: 'VF3 (ARI 03:00.3)',
          sourceHex: '0x0303',
          targetValue: 'VFBAR0 + 0x00_8000 -> Sec CNTLID 0013h',
          targetHex: '16 KiB',
          meta: '8 VQs / 8 VIs · Online (Container Pod)',
          status: 'valid',
        },
        {
          id: 'sriov-vf64',
          sourceKey: 'VF64 (ARI 03:08.0)',
          sourceHex: '0x0340',
          targetValue: 'VFBAR0 + 0x0F_C000 -> Sec CNTLID 0050h',
          targetHex: '16 KiB',
          meta: '4 VQs / 4 VIs · Offline (Provisioned)',
          status: 'pending',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '9.3.3.1–9.3.3.14 (SR-IOV Extended Capability 0010h)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'InitialVFs / TotalVFs / NumVFs',
            offset: '0Ch / 0Eh / 10h',
            bits: '15:0',
            access: 'RO / RW',
            description: 'Configures active VF count <= TotalVFs while VF Enable (08h[0]) is 0b.',
          },
          {
            name: 'First VF Offset / VF Stride',
            offset: '14h / 16h',
            bits: '15:0',
            access: 'RO',
            description: 'Computes 16-bit Routing ID for each VFv relative to PF0 Routing ID.',
          },
          {
            name: 'System Page Size & VF BAR0..VF BAR5',
            offset: '20h & 24h..38h',
            access: 'RW',
            description: 'Aligns per-VF BAR apertures to host page boundaries for zero-trap guest MMIO doorbells.',
          },
        ],
        notes:
          'Each VF supports independent Function Level Reset (FLR) without disturbing PF0 or sibling VFs.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 9.3.3, pp. 1450-1463',
      },
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.3.6 Virtualization Management (Opcode 1Ch) & Section 8.2.7',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'Virtualization Management CDW10 (CNTLID / RT / ACT)',
            bits: '31:16 / 10:8 / 3:0',
            description:
              'ACT=1h Primary Flexible Alloc, 7h Secondary Offline, 8h Secondary VQ/VI Assign, 9h Secondary Online; RT=000b VQ, 001b VI.',
          },
        ],
        notes:
          'Secondary controllers bound to VFs remain Offline until PF0 assigns VQ/VI resources, runs VF FLR, and enables Online state.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.3.6 (pp. 530-532) & Section 8.2.7 (pp. 750-754)',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 9.3.3 (pp. 1450-1463); NVM Express Base Specification, Revision 2.4, Section 8.2.7 (pp. 750-754)',
  },
  {
    id: 'pcie-config-space',
    name: 'PCIe Type 0 Config Space & Extended Caps',
    shortLabel: 'Config Space',
    category: 'register-space',
    planeTags: ['control-admin', 'security-crypto', 'mutation-fault'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#6366f1',
    iconType: 'sliders',
    layerKind: 'protocol-plane',
    summary:
      '4 KiB PCIe config space: Device/Command/Status, PM, MSI-X, PCIe Cap, AER, SR-IOV, PASID, DOE, IDE',
    deepDetails:
      '4 KiB per-Function Configuration Space partitioned into PCI-compatible Type 0 Header (00h–3Fh), PCI Capabilities linked list (40h–FFh via CAP at 34h: PM 01h, MSI 05h, PCIe 10h, MSI-X 11h), and PCIe Extended Capabilities (100h–FFFh: AER 0001h, ACS 000Dh, SR-IOV 0010h, PASID 001Bh, DOE 002Eh, IDE 0030h). Defines MLBAR/MUBAR (BAR0/BAR1 at 10h–17h) mapping the NVMe Controller Properties and Doorbells as non-prefetchable 64-bit MMIO.',
    visualArchetype: 'register-bank',
    specs: [
      { label: 'Space Size', value: '4 KiB ECAM / Function (000h–FFFh)' },
      { label: 'BAR0 / BAR1', value: 'MLBAR/MUBAR 10h–17h (64-bit NP)' },
      { label: 'Class Code', value: '01h / 08h / 02h (NVMe PCIe)' },
      { label: 'ExtCap Chain', value: 'AER 0001h · SR-IOV 0010h · DOE 002Eh · IDE 0030h' },
    ],
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'PCIe Type 0 Config Space & Extended Capability Map (000h–FFFh)',
      subtitle: 'Common Header, BAR0/BAR1, PCI Capabilities, and Extended Capability Linked List',
      sourceColumnLabel: 'Offset / Cap ID',
      targetColumnLabel: 'Register / Structure',
      metaColumnLabel: 'Key Fields & Rules',
      entries: [
        {
          id: 'cfg-id-cmd-sts',
          sourceKey: '00h–07h',
          sourceHex: '0x0000',
          targetValue: 'ID (VID/DID) | CMD | STS',
          targetHex: 'BME / MSE',
          meta: 'Bus Master En, Memory Space En, Int Disable',
          status: 'valid',
        },
        {
          id: 'cfg-class',
          sourceKey: '08h–0Bh',
          sourceHex: '0x0008',
          targetValue: 'RID | CC (01h/08h/02h)',
          targetHex: 'NVMe Class',
          meta: 'Mass Storage / Non-Volatile Memory / NVMe',
          status: 'valid',
        },
        {
          id: 'cfg-bar01',
          sourceKey: '10h–17h',
          sourceHex: '0x0010',
          targetValue: 'MLBAR (BAR0) + MUBAR (BAR1)',
          targetHex: '64b Mem NP',
          meta: 'RTE=0b, TP=10b (64b), PF=0b (Non-Prefetch)',
          status: 'valid',
        },
        {
          id: 'cfg-bar2-5',
          sourceKey: '18h–27h',
          sourceHex: '0x0018',
          targetValue: 'BAR2 (Idx/Data I/O or VS) .. BAR5',
          targetHex: 'Optional',
          meta: 'Optional I/O Index/Data Pair or MSI-X BIR4-5',
          status: 'valid',
        },
        {
          id: 'cfg-cap-pcie',
          sourceKey: 'PCI Cap 10h',
          sourceHex: '0x0070',
          targetValue: 'PCI Express Capability (PXCAP)',
          targetHex: 'VER=2h',
          meta: 'PXDCAP (FLRC=1, RER=1), PXDC, PXLC, PXLS',
          status: 'valid',
        },
        {
          id: 'cfg-cap-msix',
          sourceKey: 'PCI Cap 11h',
          sourceHex: '0x00B0',
          targetValue: 'MSI-X Capability (MSIXCAP)',
          targetHex: 'MXE / FM',
          meta: 'Table Offset/BIR (MTAB) + PBA Offset/BIR',
          status: 'valid',
        },
        {
          id: 'cfg-ext-aer',
          sourceKey: 'Ext Cap 0001h',
          sourceHex: '0x0100',
          targetValue: 'AER Extended Capability',
          targetHex: 'Ver=3h',
          meta: 'Uncorrectable/Correctable Status, Header Log',
          status: 'valid',
        },
        {
          id: 'cfg-ext-sriov',
          sourceKey: 'Ext Cap 0010h',
          sourceHex: '0x0160',
          targetValue: 'SR-IOV Extended Capability',
          targetHex: 'Ver=1h',
          meta: 'TotalVFs, NumVFs, VF Stride, VF BAR0..5',
          status: 'valid',
        },
        {
          id: 'cfg-ext-doe',
          sourceKey: 'Ext Cap 002Eh',
          sourceHex: '0x01C0',
          targetValue: 'DOE Extended Capability',
          targetHex: 'Ver=1h',
          meta: 'Control/Status + Write/Read Data Mailboxes',
          status: 'valid',
        },
        {
          id: 'cfg-ext-ide',
          sourceKey: 'Ext Cap 0030h',
          sourceHex: '0x01E0',
          targetValue: 'IDE Extended Capability',
          targetHex: 'Ver=1h',
          meta: 'AES-GCM-256 Link & Selective IDE Streams',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express over PCIe Transport Specification, Revision 1.4',
        sectionRef: '3.8.1 & 3.8.1.10-3.8.1.12',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'MLBAR (BAR0) - Memory Register Base Address, lower 32-bits',
            offset: '10h',
            bits: '31:00',
            access: 'RW / RO',
            description:
              'Bits [31:14] RW Base Address (>=16 KiB window); bits [2:1] TP (64-bit recommended), bit [3] PF=0b, bit [0] RTE=0b.',
          },
          {
            name: 'MUBAR (BAR1) - Memory Register Base Address, upper 32-bits',
            offset: '14h',
            bits: '31:00',
            access: 'RW',
            description: 'Upper 32-bits (bits 63:32) of controller properties MMIO base address.',
          },
          {
            name: 'BAR2 - Index/Data Pair or Vendor Specific',
            offset: '18h',
            bits: '31:00',
            access: 'RW / RO',
            description:
              'When configured as I/O space (RTE=1b), maps 8-byte Index/Data Pair registers.',
          },
          {
            name: 'CAP - Capabilities Pointer',
            offset: '34h',
            bits: '7:0',
            access: 'RO',
            description: 'Points to first PCI Capability structure (e.g., PM, MSI-X, PCIe Cap).',
          },
        ],
        notes:
          'BAR0/BAR1 maps NVMe Controller Properties (CAP, VS, INTMS, CC, CSTS, AQA, ASQ, ACQ) and Submission/Completion Queue Doorbells.',
        sourceCitation:
          'NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.8.1, pp. 16-21',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '7.6.3 & 7.9.24 & 7.9.26',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'PCIe Extended Capability Header',
            offset: '100h+',
            bits: '31:0',
            access: 'RO',
            description:
              'Bits [15:0] Extended Capability ID, [19:16] Capability Version, [31:20] Next Capability Offset (>0FFh or 000h).',
          },
        ],
        notes:
          'Extended Capabilities reside in offsets 100h..FFFh accessed via Enhanced Configuration Access Mechanism (ECAM) or Flit CfgRd0/CfgWr0.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 7.8.4.1 & 7.9.24.1 & 7.9.26.1, pp. 1112, 1295, 1304',
      },
    ],
    sourceCitation:
      'NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.8.1, pp. 16-21; PCI Express Base Specification, Revision 6.0, Chapter 7, pp. 1112, 1295, 1304, 1451',
  },
  {
    id: 'pcie-msix-table',
    name: 'MSI-X Vector Table & Pending Bit Array',
    shortLabel: 'MSI-X Table/PBA',
    category: 'interrupt-table',
    planeTags: ['control-admin', 'in-band-data'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#4f46e5',
    iconType: 'bell-ring',
    layerKind: 'protocol-plane',
    summary:
      'Per-CQ interrupt address/data/mask entries and PBA enabling lockless per-core completion signaling',
    deepDetails:
      'Discovered via MSI-X Capability (Capability ID 11h) which specifies Table Size N-1 (up to 2048 vectors), MSI-X Enable (bit 15), Function Mask (bit 14), Table BIR/Offset (MTAB +04h), and PBA BIR/Offset (MPBA +08h). Each 16-byte Table Entry k at Table_base + k*16 holds Message Address (32b), Message Upper Address (32b), Message Data (32b), and Vector Control (bit 0 = Mask Bit, plus optional TPH Steering Tag). Pending Bit k sits at PBA_base + (k div 64)*8 bit (k mod 64).',
    visualArchetype: 'register-bank',
    specs: [
      { label: 'Capability ID', value: 'MSIXCAP 11h (Table & PBA in BAR0)' },
      { label: 'Max Vectors', value: 'Up to 2,048 Vectors (16B / Entry)' },
      { label: 'Interrupt TLP', value: '1-DW Posted MWr (BE=1111b, RO=0b)' },
      { label: 'ISR Masking', value: 'Per-Vector Mask[0] + 64-bit PBA' },
    ],
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'MSI-X Vector Table (16B/Entry) & Pending Bit Array (PBA)',
      subtitle: 'MSIXCAP (Cap ID 11h): Table BIR=0 (BAR0/1) & PBA QWORD0',
      sourceColumnLabel: 'Vector / Offset',
      targetColumnLabel: 'Target Addr / Msg Data',
      metaColumnLabel: 'Mask & PBA State',
      entries: [
        {
          id: 'msix-vec-0',
          sourceKey: 'Vector 0 (Admin CQ)',
          sourceHex: 'Table+000h',
          targetValue: '0xFEE0_0000 | Data 0x4031',
          targetHex: 'CPU Core 0',
          meta: 'Mask=0 (Unmasked) | PBA[0]=0',
          status: 'valid',
        },
        {
          id: 'msix-vec-1',
          sourceKey: 'Vector 1 (I/O CQ 1)',
          sourceHex: 'Table+010h',
          targetValue: '0xFEE0_1000 | Data 0x4032',
          targetHex: 'CPU Core 1',
          meta: 'Mask=0 (Unmasked) | PBA[1]=0',
          status: 'valid',
        },
        {
          id: 'msix-vec-2',
          sourceKey: 'Vector 2 (I/O CQ 2)',
          sourceHex: 'Table+020h',
          targetValue: '0xFEE0_2000 | Data 0x4033',
          targetHex: 'CPU Core 2',
          meta: 'Mask=1 (Masked in ISR) | PBA[2]=1',
          status: 'pending',
        },
        {
          id: 'msix-vec-3',
          sourceKey: 'Vector 3 (I/O CQ 3)',
          sourceHex: 'Table+030h',
          targetValue: '0xFEE0_3000 | Data 0x4034',
          targetHex: 'CPU Core 3',
          meta: 'Mask=0 (Unmasked) | PBA[3]=0',
          status: 'valid',
        },
        {
          id: 'msix-vec-doe',
          sourceKey: 'Vector 4 (DOE / AER)',
          sourceHex: 'Table+040h',
          targetValue: '0xFEE0_0000 | Data 0x4035',
          targetHex: 'Mgmt Vector',
          meta: 'Mask=0 (Unmasked) | PBA[4]=0',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '7.7.2 & 7.7.2.1-7.7.2.8',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'MXID (MSI-X Capability ID)',
            offset: 'MSIXCAP + 00h',
            bits: '7:0',
            value: '11h',
            access: 'RO',
            description: 'Identifies MSI-X Capability structure in PCI Capabilities list.',
          },
          {
            name: 'Message Control (MXC)',
            offset: 'MSIXCAP + 02h',
            bits: '15, 14, 10:0',
            access: 'RW / RO',
            description:
              'Bit 15 MSI-X Enable, Bit 14 Function Mask, Bits [10:0] Table Size encoded as N-1.',
          },
          {
            name: 'Table Offset / Table BIR (MTAB)',
            offset: 'MSIXCAP + 04h',
            bits: '31:3 / 2:0',
            access: 'RO',
            description:
              'QWORD-aligned BAR offset and BIR (0..5) locating the MSI-X Vector Table.',
          },
          {
            name: 'PBA Offset / PBA BIR (MPBA)',
            offset: 'MSIXCAP + 08h',
            bits: '31:3 / 2:0',
            access: 'RO',
            description:
              'QWORD-aligned BAR offset and BIR locating the Pending Bit Array.',
          },
          {
            name: 'Vector Control (Entry k + 0Ch)',
            offset: 'Table + k*16 + 0Ch',
            bits: '0',
            access: 'RW',
            description:
              'Bit 0 Mask Bit (default 1b = masked); bits [31:16] optional TPH Steering Tag.',
          },
        ],
        notes:
          'To signal vector k, the Function issues a DWORD Memory Write TLP with all 4 Byte Enables set to {Message Upper Address, Message Address} carrying Message Data.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 7.7.2, pp. 1018-1026',
      },
      {
        specName: 'NVM Express over PCIe Transport Specification, Revision 1.4',
        sectionRef: '3.5.2 & 3.8.4',
        requirementLevel: 'recommended',
        fieldsOrRegisters: [
          {
            name: 'Per-CQ Vector Allocation',
            description:
              'Recommended that the host allocate a unique MSI-X vector for each Completion Queue and map Table/PBA 4 KiB aligned in BAR0-1 or BAR4-5.',
          },
        ],
        notes:
          'Host masks the MSI-X vector during CQ completion harvesting to avoid spurious/lost interrupts.',
        sourceCitation:
          'NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.5.2 & 3.8.4, pp. 15-16, 24-25',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 7.7.2, pp. 1018-1026; NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.8.4, pp. 24-25',
  },
  {
    id: 'pcie-aer-engine',
    name: 'PCIe AER Error Status & Logging Registers',
    shortLabel: 'AER Engine',
    category: 'error-engine',
    planeTags: ['mutation-fault', 'control-admin'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#dc2626',
    iconType: 'alert-triangle',
    layerKind: 'protocol-plane',
    summary:
      'Correctable (RxErr, Bad TLP/DLLP, Replay) and Uncorrectable (CTO, Poisoned TLP, ECRC) AER registers',
    deepDetails:
      'Advanced Error Reporting Extended Capability (ID 0001h, Capability Version 3h for Flit Mode). Separates Correctable errors (offset +10h: Receiver Error [0], Bad TLP [6], Bad DLLP [7], REPLAY_NUM Rollover [8], Replay Timer Timeout [12], Advisory Non-Fatal [13], Corrected Internal [14], Header Log Overflow [15]) from Uncorrectable errors (offset +04h: Data Link Protocol [4], Surprise Down [5], Poisoned TLP [12], FC Protocol [13], Completion Timeout [14], Completer Abort [15], Unexpected Cpl [16], Rx Overflow [17], Malformed TLP [18], ECRC [19], Unsupported Request [20], ACS Violation [21], IDE Check Failed [28], Misrouted IDE [29], PCRC Check Failed [30], TLP Translation Blocked [31]). Captures up to 14 DWs of Header Log in Flit Mode.',
    visualArchetype: 'register-bank',
    specs: [
      { label: 'ExtCap ID', value: '0001h Version 3h (Flit Mode AER)' },
      { label: 'Header Log', value: '14-DW TLP + OHC Capture (1Ch–5Ch)' },
      { label: 'Sticky Masks', value: 'RW1CS Status · Survives FLR/Hot Reset' },
      { label: 'OCP Mapping', value: 'Feeds Log C0h SMART-14 & SMART-53' },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'AER Uncorrectable Error Status Register (AERCAP + 04h)',
      subtitle: 'Extended Cap ID 0001h (Ver 3h Flit Mode) — RW1CS sticky status bits',
      bitWidth: 32,
      fields: [
        {
          id: 'aer-rsvd0',
          name: 'Undef / RsvdZ',
          msb: 3,
          lsb: 0,
          valueHex: '0x0',
          description: 'Bit 0 Undefined (legacy Link Training); Bits [3:1] RsvdZ',
        },
        {
          id: 'aer-dlpes',
          name: 'DLPES',
          msb: 4,
          lsb: 4,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Data Link Protocol Error Status (default Fatal severity)',
        },
        {
          id: 'aer-sdes',
          name: 'SDES',
          msb: 5,
          lsb: 5,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Surprise Down Error Status (Optional)',
        },
        {
          id: 'aer-rsvd1',
          name: 'RsvdZ',
          msb: 11,
          lsb: 6,
          valueHex: '0x00',
          description: 'Reserved Zero [11:6]',
        },
        {
          id: 'aer-pts',
          name: 'PTS (Poisoned)',
          msb: 12,
          lsb: 12,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Poisoned TLP Received Status (EP=1 or Flit_Status=10b)',
        },
        {
          id: 'aer-fcpes',
          name: 'FCPES',
          msb: 13,
          lsb: 13,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Flow Control Protocol Error Status (default Fatal severity)',
        },
        {
          id: 'aer-cts',
          name: 'CTS (CTO)',
          msb: 14,
          lsb: 14,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Completion Timeout Status (Requester Non-Posted timeout)',
        },
        {
          id: 'aer-cas',
          name: 'CAS',
          msb: 15,
          lsb: 15,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Completer Abort Status',
        },
        {
          id: 'aer-ucs',
          name: 'UCS',
          msb: 16,
          lsb: 16,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Unexpected Completion Status',
        },
        {
          id: 'aer-ros',
          name: 'ROS',
          msb: 17,
          lsb: 17,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Receiver Overflow Status (default Fatal severity)',
        },
        {
          id: 'aer-mts',
          name: 'MTS (Malformed)',
          msb: 18,
          lsb: 18,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Malformed TLP Status (default Fatal severity)',
        },
        {
          id: 'aer-ecrces',
          name: 'ECRCES',
          msb: 19,
          lsb: 19,
          valueHex: '0x0',
          valueBin: '0',
          description: 'ECRC Error Status',
        },
        {
          id: 'aer-ures',
          name: 'URES',
          msb: 20,
          lsb: 20,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Unsupported Request Error Status',
        },
        {
          id: 'aer-acsvs',
          name: 'ACSVS',
          msb: 21,
          lsb: 21,
          valueHex: '0x0',
          valueBin: '0',
          description: 'ACS Violation Status',
        },
        {
          id: 'aer-uies',
          name: 'UIES',
          msb: 22,
          lsb: 22,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Uncorrectable Internal Error Status',
        },
        {
          id: 'aer-egress-blk',
          name: 'MC/AO/Pref/Psn/DM',
          msb: 27,
          lsb: 23,
          valueHex: '0x00',
          description:
            'MC Blocked [23], AtomicOp Egress Blocked [24], TLP Prefix Blocked [25], Poisoned TLP Egress Blocked [26], DMWr Request Egress Blocked [27]',
        },
        {
          id: 'aer-ide-chk',
          name: 'IDE Check Fail',
          msb: 28,
          lsb: 28,
          valueHex: '0x0',
          valueBin: '0',
          description: 'IDE Check Failed Status (MAC/integrity failure; default Fatal)',
        },
        {
          id: 'aer-ide-misroute',
          name: 'Misrouted IDE',
          msb: 29,
          lsb: 29,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Misrouted IDE TLP Status',
        },
        {
          id: 'aer-pcrc-fail',
          name: 'PCRC Fail',
          msb: 30,
          lsb: 30,
          valueHex: '0x0',
          valueBin: '0',
          description: 'PCRC Check Failed Status',
        },
        {
          id: 'aer-tlp-xlat-blk',
          name: 'TLP Xlat Blk',
          msb: 31,
          lsb: 31,
          valueHex: '0x0',
          valueBin: '0',
          description: 'TLP Translation Egress Blocked Status (Flit<->NFM)',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '7.8.4 & 7.8.4.2-7.8.4.5',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'AER Extended Capability Header',
            offset: '00h',
            bits: '19:16 / 15:0',
            value: 'Ver=3h / ID=0001h',
            access: 'RO',
            description:
              'Capability Version must be 3h when Flit Mode Supported is Set (provides DW1-14 Header Log).',
          },
          {
            name: 'Uncorrectable Error Status / Mask / Severity',
            offset: '04h / 08h / 0Ch',
            bits: '31:0',
            access: 'RW1CS / RWS',
            description:
              'Tracks DLPES[4], PTS[12], FCPES[13], CTS[14], CAS[15], UCS[16], MTS[18], ECRCES[19], URES[20], IDE Check Failed[28], etc.',
          },
          {
            name: 'Correctable Error Status / Mask',
            offset: '10h / 14h',
            bits: '15:0',
            access: 'RW1CS / RWS',
            description:
              'Tracks Receiver Error[0], Bad TLP[6], Bad DLLP[7], REPLAY_NUM Rollover[8], Replay Timer Timeout[12], Advisory Non-Fatal[13], Corrected Internal[14], Header Log Overflow[15].',
          },
          {
            name: 'Header Log Register (DW1-4 & DW5-14)',
            offset: '1Ch-28h, 38h-5Ch',
            access: 'RO',
            description:
              'Captures offending TLP header (plus OHC in Flit Mode) pointed to by First Error Pointer.',
          },
        ],
        notes:
          'In SR-IOV devices, non-Function-specific errors must be logged only in PFs (VFROZ on VFs).',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 7.8.4, pp. 1109-1119',
      },
      {
        specName: 'NVM Express over PCIe Transport Specification, Revision 1.4',
        sectionRef: '3.7 & 3.8.6',
        requirementLevel: 'recommended',
        fieldsOrRegisters: [
          {
            name: 'AER Capability Support',
            description:
              'Recommended for NVMe PCIe controllers to report CTO, Poisoned TLP, Malformed TLP, Bad TLP/DLLP, and Replay errors.',
          },
        ],
        notes: 'AER Mask and Severity bits are sticky across Hot Reset and FLR.',
        sourceCitation:
          'NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.7 & 3.8.6, pp. 16, 31-33',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 7.8.4, pp. 1109-1119; NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.8.6, pp. 31-33',
  },
  {
    id: 'pcie-transaction-layer',
    name: 'PCIe Transaction Layer (TLP & VC/FC)',
    shortLabel: 'Transaction Layer',
    category: 'protocol-layer',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#0284c7',
    iconType: 'layers',
    layerKind: 'protocol-plane',
    summary:
      'Generates/parses MRd/MWr/CplD/Msg TLPs, enforces Producer-Consumer ordering and Posted/Non-Posted/Cpl FC credits',
    deepDetails:
      'Constructs and consumes Transaction Layer Packets (TLPs) for Memory (MRd/MWr/DMWr/AtomicOp), I/O, Configuration (CfgRd0/CfgWr0), Messages (Msg/MsgD), and Completions (Cpl/CplD). In Flit Mode, TLPs use a 1DW-aligned Header Base with Type[7:0], TC[2:0], OHC[4:0] (consolidating Byte Enables, PASID, Steering Tags, IDE OHC-C), TS[2:0] (Trailer Size for ECRC/IDE MAC/PCRC), Attr[2:0], and Length[9:0] (up to 1024 DW). Gates transmissions on point-to-point Posted (PR), Non-Posted (NPR), and Completion (CPL) Flow Control credits, including Flit Mode Shared/Merged FC.',
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'Header Layout', value: '1DW-Aligned Flit Base + OHC-A/B/C/E' },
      { label: 'Max Payload', value: 'MPS 512B – 4096B (Up to 1024 DW)' },
      { label: 'Flow Control', value: 'Shared & Merged VC Credits (PR/NPR/CPL)' },
      { label: 'Ordering', value: 'Producer-Consumer · RO=0b CQE/MSI-X' },
    ],
    metrics: [
      {
        label: 'Max Payload (MPS)',
        shortLabel: 'MPS 512B/4K',
        value: '256–512 B (OCP ≥ 512B) / MRRS ≤ 4 KiB',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'OCP PCI-1 mandates MPS ≥ 512 B; larger MPS raises wire payload-to-header efficiency',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 2.2.1.2 (pp. 122-131); OCP DSSD v2.8 PCI-1 (p. 212)',
      },
      {
        label: 'TLP Length Cap',
        shortLabel: '≤ 1024 DW TLP',
        value: 'Up to 1,024 DW (4 KiB) per TLP',
        category: 'efficiency',
        benchmarkNote: '10-bit Length field in Flit Header Base DW0 with Shared/Merged Flow Control credits',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 2.2.1.2 & 2.6 (pp. 122-131, 235-236)',
      },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Flit Mode TLP Header Base DW0 (Byte 0..3)',
      subtitle: 'Common 32-bit Flit TLP DW0 (Figure 2-6) — MRd64 Example (Type=20h, OHC-A1)',
      bitWidth: 32,
      fields: [
        {
          id: 'tlp-length-lo',
          name: 'Length[7:0]',
          msb: 7,
          lsb: 0,
          valueHex: '0x10',
          description: 'Byte 3 [7:0]: Lower 8 bits of payload/read length in DW (010h = 16 DW / 64B SQE)',
        },
        {
          id: 'tlp-length-hi',
          name: 'Length[9:8]',
          msb: 9,
          lsb: 8,
          valueHex: '0x0',
          valueBin: '00',
          description: 'Byte 2 [1:0]: Upper 2 bits of 10-bit Length (000h = 1024 DW)',
        },
        {
          id: 'tlp-attr',
          name: 'Attr[2:0]',
          msb: 12,
          lsb: 10,
          valueHex: '0x0',
          valueBin: '000',
          description: 'Byte 2 [4:2]: ID-Based Ordering (IDO), Relaxed Ordering (RO), No Snoop (NS)',
        },
        {
          id: 'tlp-ts',
          name: 'TS[2:0] (Trailer)',
          msb: 15,
          lsb: 13,
          valueHex: '0x0',
          valueBin: '000',
          description:
            'Byte 2 [7:5]: Trailer Size (000b=None, 001b=ECRC 1DW, 101b=IDE MAC 3DW, 110b=IDE MAC+PCRC 4DW)',
          enumOptions: [
            { label: 'No Trailer', value: '000', hex: '0x0' },
            { label: '1DW ECRC', value: '001', hex: '0x1' },
            { label: '3DW IDE MAC', value: '101', hex: '0x5' },
            { label: '4DW IDE MAC + PCRC', value: '110', hex: '0x6' },
          ],
        },
        {
          id: 'tlp-ohc',
          name: 'OHC[4:0]',
          msb: 20,
          lsb: 16,
          valueHex: '0x01',
          valueBin: '00001',
          description:
            'Byte 1 [4:0]: Orthogonal Header Content bitmap (00001b=OHC-A, xxx1xb=OHC-B, xx1xxb=OHC-C IDE, OHC-E)',
        },
        {
          id: 'tlp-tc',
          name: 'TC[2:0]',
          msb: 23,
          lsb: 21,
          valueHex: '0x0',
          valueBin: '000',
          description: 'Byte 1 [7:5]: Traffic Class (TC0..TC7) mapped to Virtual Channel',
        },
        {
          id: 'tlp-type',
          name: 'Type[7:0]',
          msb: 31,
          lsb: 24,
          valueHex: '0x20',
          description:
            'Byte 0 [7:0]: Flit Mode TLP Type (00h=NOP, 03h=MRd32, 04h=CfgRd0, 0Ah=Cpl, 20h=MRd64, 40h=MWr32, 60h=MWr64, 4Ah=CplD)',
          enumOptions: [
            { label: 'NOP (1DW)', value: '00', hex: '0x00' },
            { label: 'CfgRd0 (NPR)', value: '04', hex: '0x04' },
            { label: 'Cpl (CPL)', value: '0A', hex: '0x0A' },
            { label: 'MRd 64b (NPR)', value: '20', hex: '0x20' },
            { label: 'MWr 64b (PR)', value: '60', hex: '0x60' },
            { label: 'CplD (CPL)', value: '4A', hex: '0x4A' },
          ],
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '2.2.1.2 & Table 2-5',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Type[7:0]',
            offset: 'Byte 0',
            bits: '7:0',
            description:
              '00h=NOP, 03h=MRd32, 04h=CfgRd0, 0Ah=Cpl, 20h=MRd64, 7Bh=DMWr64; determines Header Base DW count and FC Type.',
          },
          {
            name: 'TC[2:0] & OHC[4:0]',
            offset: 'Byte 1',
            bits: '7:5 / 4:0',
            description:
              'Traffic Class and Orthogonal Header Content presence flags (OHC-A/B/C/E in A-B-C-E order).',
          },
          {
            name: 'TS[2:0], Attr[2:0], Length[9:0]',
            offset: 'Bytes 2-3',
            bits: '7:5 / 4:2 / 9:0',
            description:
              'Trailer Size (ECRC/IDE MAC/PCRC), Transaction Attributes (IDO/RO/NS), and Data Payload Length in DWs.',
          },
        ],
        notes:
          'Flit Mode requires NOP TLPs (Type 00h) to pad idle TLP stream bytes up to 4DW/Flit boundaries; NOP TLPs consume zero Flow Control credits.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 2.2.1.2 & Table 2-5, pp. 122-131',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '2.6 & 2.6.1',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Shared & Merged Flow Control (Flit Mode)',
            description:
              'Combines small dedicated per-VC/FC credit pools with a shared credit pool across VCs (and optional Merged PR/CPL credits) to prevent deadlock and minimize RX buffer size.',
          },
        ],
        notes:
          'Flow Control is strictly link-by-link (point-to-point across a single Link) and gates TLP dispatch before Data Link Layer framing.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 2.6, pp. 235-236',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 2.2.1.2 & 2.6, pp. 122-131, 235-236',
  },
  {
    id: 'pcie-data-link-layer',
    name: 'PCIe Data Link Layer (DLLP & Ack/Nak)',
    shortLabel: 'Data Link Layer',
    category: 'protocol-layer',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#0ea5e9',
    iconType: 'repeat',
    layerKind: 'protocol-plane',
    summary:
      'Manages DL_Init, UpdateFC DLLPs, sequence numbers, LCRC, and Ack/Nak replay buffer',
    deepDetails:
      'Ensures reliable link-level packet delivery between adjacent PCIe Ports. In Flit Mode, DLLP payloads and Flit-level Ack/Nak are packed directly into the 6-byte DLP field (DLP0..DLP5) of each 256B Flit: DLP0[7:6] Flit Usage, DLP0[3:2] Replay Command (00b=Explicit SeqNum, 01b=Ack, 10b=Standard Nak, 11b=Selective Nak), 10-bit Flit Sequence Number across DLP0[1:0]+DLP1[7:0], and 32-bit DLP2..5 carrying either regular DLLPs (InitFC1/2, UpdateFC, PM, Link Management L0p), Optimized_Update_FC (shared NPRH+PRH+PRD credits), or Flit_Marker (Nullified/Poisoned Flit_Status & PTM). Tracks TX Retry Buffer (LLRB) for Standard/Selective Replay; DLP bytes themselves are never replayed from LLRB.',
    visualArchetype: 'queue-ring',
    specs: [
      { label: 'DLP Field', value: '6 Bytes / Flit (Flit Bytes 236..241)' },
      { label: 'Sequence Space', value: '10-Bit Flit SeqNum (1..1023) in LLRB' },
      { label: 'Nak Replay', value: 'Selective Nak (11b) & Standard Nak (10b)' },
      { label: 'DLP2..5 Modes', value: 'DLLP · Optimized_Update_FC · Flit_Marker' },
    ],
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'Flit Mode TX Link Layer Retry Buffer (LLRB)',
      subtitle: '10-bit Flit Sequence Numbers (DLP0[1:0]:DLP1[7:0]) & Ack/Nak Replay Pointers',
      capacity: 8,
      circular: true,
      pointers: [
        { id: 'llrb-acked', label: 'ACKD_SEQ', index: 1, color: '#10b981' },
        { id: 'llrb-replay', label: 'TX_REPLAY', index: 2, color: '#f59e0b' },
        { id: 'llrb-next-tx', label: 'NEXT_TX', index: 5, color: '#3b82f6' },
      ],
      slots: [
        {
          index: 0,
          id: 'flit-slot-0',
          label: 'Seq 0x001',
          hex: 'Acked',
          state: 'completed',
          meta: 'MWr64 (SQ1TDBL)',
        },
        {
          index: 1,
          id: 'flit-slot-1',
          label: 'Seq 0x002',
          hex: 'Acked',
          state: 'completed',
          meta: 'MRd64 (SQE Fetch)',
        },
        {
          index: 2,
          id: 'flit-slot-2',
          label: 'Seq 0x003',
          hex: 'In-Flight',
          state: 'active',
          meta: 'CplD (64B SQE)',
        },
        {
          index: 3,
          id: 'flit-slot-3',
          label: 'Seq 0x004',
          hex: 'In-Flight',
          state: 'queued',
          meta: 'MRd64 (PRP Data)',
        },
        {
          index: 4,
          id: 'flit-slot-4',
          label: 'Seq 0x005',
          hex: 'In-Flight',
          state: 'queued',
          meta: 'MWr64 (DMA Read)',
        },
        {
          index: 5,
          id: 'flit-slot-5',
          label: 'Seq 0x006',
          hex: 'Free',
          state: 'free',
          meta: 'Next Explicit/Implicit Seq',
        },
        {
          index: 6,
          id: 'flit-slot-6',
          label: 'Seq 0x007',
          hex: 'Free',
          state: 'free',
        },
        {
          index: 7,
          id: 'flit-slot-7',
          label: 'Seq 0x008',
          hex: 'Free',
          state: 'free',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '4.2.3.4.2 & 4.2.3.4.2.1',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Flit Usage',
            offset: 'DLP0',
            bits: '7:6',
            description: '00b = IDLE Flit or NOP Flit, 01b = Payload Flit (non-NOP TLP present).',
          },
          {
            name: 'Replay Command[1:0]',
            offset: 'DLP0',
            bits: '3:2',
            description:
              '00b = Explicit Flit SeqNum, 01b = Ack Flit, 10b = Standard Nak (replay all unacked), 11b = Selective Nak (replay single Flit SeqNum+1).',
          },
          {
            name: 'Flit Sequence Number[9:0]',
            offset: 'DLP0[1:0] : DLP1[7:0]',
            bits: '9:0',
            description:
              '10-bit sequence number (NOP Flits do not consume a sequence number).',
          },
          {
            name: 'Optimized_Update_FC',
            offset: 'DLP2..DLP5',
            bits: '31:0',
            description:
              'Bit[31]=0b, [30:28]=VC, [27:20]=Shared NPRH, [19:12]=Shared PRH, [11:0]=Shared PRD.',
          },
          {
            name: 'Flit_Marker',
            offset: 'DLP2..DLP5',
            bits: '31:0',
            description:
              'Bit[31]=1b, [30:29]=Flit_Status (10b=Last TLP Nullified, 11b=Last TLP Poisoned), [28]=PTM.',
          },
        ],
        notes:
          'On Link Layer Replay, only TLPs are replayed from the TX Retry Buffer; DLP bytes are regenerated fresh with current Ack/Nak and FC credits.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3.4.2 & 4.2.3.4.2.1, pp. 359-365',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '3.5.1 & Table 3-4 & 3.6.3',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'DLLP Type Encodings',
            offset: 'Byte 0',
            bits: '7:0',
            description:
              '02h=Data Link Feature, 20h-24h=PM (Enter_L1/L23/AS_Req_L1/Ack), 28h=Link Mgmt (L0p), 31h=NOP, 40h/50h/60h=InitFC1, C0h/D0h/E0h=InitFC2, 80h/90h/A0h=UpdateFC.',
          },
        ],
        notes:
          'Non-Flit Mode DLLPs add a 16-bit CRC (poly 100Bh, seed FFFFh); Flit Mode omits the 16-bit DLLP CRC because the 8-byte Flit CRC covers DLP0..5.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 3.5.1 & 3.5.1 Table 3-4, pp. 278-286',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 3.5 & 4.2.3.4.2, pp. 278-286, 359-365',
  },
  {
    id: 'pcie-phy-flit-64gt',
    name: 'PCIe 6.0 Physical Layer (256B Flit & PAM4 64GT/s)',
    shortLabel: 'PHY 64GT/s Flit',
    category: 'phy-layer',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#06b6d4',
    iconType: 'activity',
    summary:
      'LTSSM state machine, 64.0 GT/s PAM4 signaling, 256-byte Flit framing, lightweight FEC, and ASPM L1',
    deepDetails:
      'Implements 1b/1b encoding at 64.0 GT/s using Gray-coded 4-level Pulse Amplitude Modulation (PAM4, 2 bits per UI) with precoding and scrambling. Frames fixed 256-byte Flits containing 236B TLP payload, 6B DLP, 8B CRC (covering Bytes 0..241), and 6B 3-way interleaved FEC ECC (Bytes 250..255: ECC0/ECC1/ECC2, each correcting 1-byte errors across 3 interleaved groups to survive up to 16-bit burst errors per lane). Runs the LTSSM (Detect, Polling, Configuration, Recovery, L0, L0p dynamic width scaling via Link Management DLLP, L1/L1 PM Substates; L0s forbidden in Flit Mode).',
    visualArchetype: 'connector-phy',
    specs: [
      { label: 'Modulation', value: '64.0 GT/s Gray-Coded PAM4 (2b/UI)' },
      { label: 'Flit Integrity', value: '8B Flit CRC + 6B 3-Way Interleaved FEC' },
      { label: 'FEC Tolerance', value: '1B/Group ECC (16-bit Lane Burst Safe)' },
      { label: 'LTSSM States', value: 'L0 · L0p Dynamic Width · L1 Substates' },
    ],
    metrics: [
      {
        label: 'Link Rate',
        shortLabel: '64 GT/s PAM4',
        value: '64.0 GT/s PAM4 (2 b/UI · x4 ≈ 30.2 GB/s)',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Gray-coded 4-level PAM4 with 1b/1b encoding and L0p dynamic width scaling',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 4.2.3 & 4.2.6 (pp. 340-356, 444-450)',
      },
      {
        label: 'FLIT Mode',
        shortLabel: '256B Flit+FEC',
        value: '256 B fixed + 8B CRC + 6B L0 FEC',
        category: 'reliability',
        highlight: true,
        benchmarkNote: '3-way interleaved FEC corrects 1 B per group, surviving 16-bit lane burst errors at ultra-low latency',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 4.2.3.1 & 4.2.3.3 (pp. 340-356)',
      },
    ],
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'PCIe 6.0 256-Byte Flit Layout (x16 Interleaved View, Table 4-10)',
      subtitle: 'Bytes 0..235 TLP | 236..241 DLP0..5 | 242..249 CRC0..7 | 250..255 3-Way FEC ECC',
      columns: 16,
      rows: 16,
      legend: [
        { state: 'tlp-header', label: 'TLP Header / OHC', color: '#0284c7' },
        { state: 'tlp-payload', label: 'TLP Data Payload', color: '#38bdf8' },
        { state: 'tlp-nop', label: 'NOP TLP Padding', color: '#334155' },
        { state: 'dlp-control', label: 'DLP0..5 (6B)', color: '#8b5cf6' },
        { state: 'flit-crc', label: 'Flit CRC0..7 (8B)', color: '#f59e0b' },
        { state: 'flit-fec', label: '3-Way FEC ECC (6B)', color: '#10b981' },
      ],
      cells: buildFlit256ByteCells(),
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '4.2.3.1 & 4.2.3.3',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'TLP Bytes',
            offset: 'Flit Bytes 0..235',
            size: '236 B',
            description:
              'Carries up to 8 non-NOP TLPs per Flit half (Bytes 0..127 and 128..235); padded with 1DW NOP TLPs.',
          },
          {
            name: 'DLP Bytes (DLP0..DLP5)',
            offset: 'Flit Bytes 236..241',
            size: '6 B',
            description:
              'Data Link Layer Payload carrying Flit Usage, Replay Command, 10-bit Flit SeqNum, and 32-bit DLLP/Optimized_Update_FC/Flit_Marker.',
          },
          {
            name: 'Flit CRC (CRC0..CRC7)',
            offset: 'Flit Bytes 242..249',
            size: '8 B',
            description: '8-byte CRC protecting Bytes 0..241 (TLP + DLP bytes).',
          },
          {
            name: '3-Way Interleaved FEC (ECC0..2[0:1])',
            offset: 'Flit Bytes 250..255',
            size: '6 B',
            description:
              'Three interleaved ECC groups (mod 3 byte stride); each corrects a single-byte error (resilient to 16-bit lane burst errors).',
          },
        ],
        notes:
          'At 64.0 GT/s, Symbols (8 bits) are mapped S1S0..S7S6 onto PAM4 2-bit UI intervals with Scrambling and Gray Coding.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3.1 & 4.2.3.3, pp. 340-356',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '4.2.6 & 4.2.6.6 & 4.2.6.7',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'LTSSM States',
            description:
              'Detect -> Polling -> Configuration -> L0 (or Recovery / L0p / L1 / L2 / Loopback / Disabled / Hot Reset).',
          },
          {
            name: 'L0p Dynamic Width Scaling',
            description:
              'Flit-Mode-only power state scaling active lanes across x1/x2/x4/x8/x16 via Link Management DLLP (Type 28h) and SKP/EIOS/EIEOS transitions.',
          },
        ],
        notes:
          'L0s is prohibited in Flit Mode; L0p replaces L0s for active-state power savings without full Link Recovery.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.6, pp. 444-450',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 4.2.3 & 4.2.6, pp. 340-356, 444-450',
  },
  {
    id: 'pcie-doe-mailbox',
    name: 'PCIe Data Object Exchange (DOE) Mailbox',
    shortLabel: 'DOE Mailbox',
    category: 'security-interface',
    planeTags: ['security-crypto', 'control-admin'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#7c3aed',
    iconType: 'mail',
    layerKind: 'protocol-plane',
    summary:
      'Config-space DOE protocol mailbox carrying CMA/SPDM attestation and IDE_KM key-management objects',
    deepDetails:
      'PCIe Extended Capability (ID 002Eh, Version 1h) providing a config-space request/response mailbox over CfgRd0/CfgWr0 transactions. System firmware/software writes 2DW..256KDW Data Objects (Header DW0: Vendor ID [15:0] + Data Object Type [23:16]; Header DW1: Length [17:0]) DW-by-DW into DOE Write Data Mailbox (+10h), sets DOE Go (+08h[31]), monitors DOE Busy (+0Ch[0]) and Data Object Ready (+0Ch[31]) or optional MSI/MSI-X interrupt, and drains responses via DOE Read Data Mailbox (+14h). Carries DOE Discovery, CMA/SPDM attestation, and IDE_KM key-programming payloads.',
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'ExtCap ID', value: '002Eh Version 1h (Config Mailbox)' },
      { label: 'Object Size', value: '2 DW – 256K DW (Up to 1 MiB)' },
      { label: 'Mailbox Ports', value: 'Write Data +10h · Read Data +14h' },
      { label: 'Payloads', value: 'DOE Discovery · CMA/SPDM · IDE_KM' },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'DOE Status (+0Ch) & Control (+08h) Mailbox State (Ext Cap 002Eh)',
      subtitle: 'Config-space CMA/SPDM & IDE_KM Data Object Exchange Handshake',
      bitWidth: 32,
      fields: [
        {
          id: 'doe-busy',
          name: 'DOE Busy (+0Ch[0])',
          msb: 0,
          lsb: 0,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Status[0] RO: Set while DOE instance processes incoming Data Object',
        },
        {
          id: 'doe-int-sts',
          name: 'DOE Int Sts (+0Ch[1])',
          msb: 1,
          lsb: 1,
          valueHex: '0x1',
          valueBin: '1',
          description: 'Status[1] RW1C: Set when interrupt raised for Ready/Error/Busy clear',
        },
        {
          id: 'doe-err',
          name: 'DOE Error (+0Ch[2])',
          msb: 2,
          lsb: 2,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Status[2] RO: Internal/protocol error; cleared only by writing DOE Abort=1b',
        },
        {
          id: 'doe-rsvdz',
          name: 'Status RsvdZ',
          msb: 15,
          lsb: 3,
          valueHex: '0x0000',
          description: 'Status[15:3] Reserved Zero',
        },
        {
          id: 'doe-ctl-abort',
          name: 'DOE Abort (+08h[0])',
          msb: 16,
          lsb: 16,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Control[0] RW (reads 0): Write 1b aborts transfer & clears DOE Error/Ready',
        },
        {
          id: 'doe-ctl-ie',
          name: 'DOE Int En (+08h[1])',
          msb: 17,
          lsb: 17,
          valueHex: '0x1',
          valueBin: '1',
          description: 'Control[1] RW: Enables MSI/MSI-X interrupt signaling via DOE Capabilities[11:1]',
        },
        {
          id: 'doe-ctl-go',
          name: 'DOE Go (+08h[31])',
          msb: 18,
          lsb: 18,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Control[31] RW (reads 0): Write 1b after final DW written to +10h Mailbox',
        },
        {
          id: 'doe-proto-type',
          name: 'Object Proto (SPDM/IDE_KM)',
          msb: 30,
          lsb: 19,
          valueHex: '0x002',
          description: 'Active PCI-SIG Vendor ID 0001h Object Type (Discovery / CMA-SPDM / IDE_KM)',
        },
        {
          id: 'doe-ready',
          name: 'Data Object Ready (+0Ch[31])',
          msb: 31,
          lsb: 31,
          valueHex: '0x1',
          valueBin: '1',
          description: 'Status[31] RO: Response DW available in DOE Read Data Mailbox (+14h)',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '6.30 & 6.30.1 & 7.9.24',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'DOE Extended Capability Header',
            offset: '00h',
            bits: '19:16 / 15:0',
            value: 'Ver=1h / ID=002Eh',
            access: 'RO',
            description: 'Identifies DOE Extended Capability; multiple instances permitted per Function.',
          },
          {
            name: 'DOE Capabilities Register',
            offset: '04h',
            bits: '11:1 / 0',
            access: 'RO / HwInit',
            description: 'Bit 0 DOE Interrupt Support; bits [11:1] DOE Interrupt Message Number.',
          },
          {
            name: 'DOE Control Register',
            offset: '08h',
            bits: '31, 1, 0',
            access: 'RW',
            description: 'Bit 31 DOE Go, Bit 1 DOE Interrupt Enable, Bit 0 DOE Abort.',
          },
          {
            name: 'DOE Status Register',
            offset: '0Ch',
            bits: '31, 2, 1, 0',
            access: 'RO / RW1C',
            description:
              'Bit 31 Data Object Ready, Bit 2 DOE Error, Bit 1 DOE Interrupt Status, Bit 0 DOE Busy.',
          },
          {
            name: 'DOE Write / Read Data Mailbox Registers',
            offset: '10h / 14h',
            bits: '31:0',
            access: 'RW',
            description:
              '32-bit DW streaming ports for 2DW..256KDW Data Objects (DW0=VendorID/Type, DW1=Length).',
          },
        ],
        notes:
          'Prerequisite Extended Capability for in-band Component Measurement and Authentication (CMA/SPDM) and DOE-based IDE_KM.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.30, 6.30.1 & 7.9.24, pp. 843-847, 1295-1299',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 6.30 & 7.9.24, pp. 843-847, 1295-1299',
  },
  {
    id: 'pcie-ide-engine',
    name: 'PCIe Integrity & Data Encryption (IDE) Engine',
    shortLabel: 'IDE Crypto Engine',
    category: 'crypto-engine',
    planeTags: ['security-crypto', 'in-band-data', 'mutation-fault'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#9333ea',
    iconType: 'shield-check',
    layerKind: 'protocol-plane',
    summary:
      'AES-GCM link/selective stream encryption and MAC integrity protection on PCIe TLP/Flit traffic',
    deepDetails:
      'PCIe Extended Capability (ID 0030h, Version 1h) providing inline AES-GCM-256 confidentiality, integrity, and replay protection over Link IDE Streams (0..8 per-TC) and Selective IDE Streams (0..255 RID/Address-associated, traversing Switches). Secures TLP Data Payloads as AES-GCM plaintext, authenticates TLP Header/prefixes as Additional Authenticated Data (AAD), and appends a 96-bit (3DW) MAC trailer (plus optional 1DW PCRC). In Flit Mode, IDE metadata (K key-set bit, T TEE bit, Stream_ID, Sub-Stream, PR_Sent_Counter) is carried in OHC-C with Trailer Size TS=101b/110b; keys are provisioned and rotated via IDE_KM over DOE or Secured MCTP.',
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'ExtCap ID', value: '0030h Version 1h (Link & Selective)' },
      { label: 'Cipher Suite', value: 'AES-GCM-256 + Header AAD' },
      { label: 'Auth Trailer', value: '96-Bit (3DW) MAC + Optional 1DW PCRC' },
      { label: 'Flit Prefix', value: 'OHC-C (Key Toggle K · Anti-Replay)' },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Selective IDE Stream Control Register (Ext Cap 0030h)',
      subtitle: 'AES-GCM-256 / 96-bit MAC Stream Configuration (Figure 7-377)',
      bitWidth: 32,
      fields: [
        {
          id: 'ide-en',
          name: 'Stream En',
          msb: 0,
          lsb: 0,
          valueHex: '0x1',
          valueBin: '1',
          description: 'Bit[0]: Selective IDE Stream Enable (0=Insecure, 1=Armed for IDE_KM)',
        },
        {
          id: 'ide-rsvd0',
          name: 'RsvdP',
          msb: 1,
          lsb: 1,
          valueHex: '0x0',
          description: 'Bit[1]: Reserved Preserved',
        },
        {
          id: 'ide-agg-npr',
          name: 'Tx Agg NPR',
          msb: 3,
          lsb: 2,
          valueHex: '0x0',
          valueBin: '00',
          description: 'Bits[3:2]: Tx Aggregation Mode NPR (00=None, 01=2, 10=4, 11=8 TLPs)',
        },
        {
          id: 'ide-agg-pr',
          name: 'Tx Agg PR',
          msb: 5,
          lsb: 4,
          valueHex: '0x1',
          valueBin: '01',
          description: 'Bits[5:4]: Tx Aggregation Mode PR (01=Up to 2 Posted Requests per MAC)',
        },
        {
          id: 'ide-agg-cpl',
          name: 'Tx Agg CPL',
          msb: 7,
          lsb: 6,
          valueHex: '0x0',
          valueBin: '00',
          description: 'Bits[7:6]: Tx Aggregation Mode CPL (00=No aggregation)',
        },
        {
          id: 'ide-pcrc',
          name: 'PCRC En',
          msb: 8,
          lsb: 8,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Bit[8]: Enables 1DW Prefix/Header CRC trailer (TS=110b in Flit Mode)',
        },
        {
          id: 'ide-cfg-en',
          name: 'Sel IDE Cfg',
          msb: 9,
          lsb: 9,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Bit[9]: Selective IDE for Configuration Requests Enable',
        },
        {
          id: 'ide-phe',
          name: 'Partial Hdr Enc',
          msb: 13,
          lsb: 10,
          valueHex: '0x0',
          description: 'Bits[13:10]: Partial Header Encryption Mode',
        },
        {
          id: 'ide-alg',
          name: 'Algorithm',
          msb: 18,
          lsb: 14,
          valueHex: '0x00',
          valueBin: '00000',
          description: 'Bits[18:14]: Selected Algorithm (00000b = AES-GCM 256-bit key, 96-bit MAC)',
        },
        {
          id: 'ide-def-stream',
          name: 'Default',
          msb: 19,
          lsb: 19,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Bit[19]: Default Stream',
        },
        {
          id: 'ide-rsvd1',
          name: 'RsvdP',
          msb: 20,
          lsb: 20,
          valueHex: '0x0',
          description: 'Bit[20]: Reserved Preserved',
        },
        {
          id: 'ide-tc',
          name: 'TC[2:0]',
          msb: 23,
          lsb: 21,
          valueHex: '0x0',
          valueBin: '000',
          description: 'Bits[23:21]: Traffic Class bound to this Selective IDE Stream',
        },
        {
          id: 'ide-stream-id',
          name: 'Stream ID[7:0]',
          msb: 31,
          lsb: 24,
          valueHex: '0x01',
          description: 'Bits[31:24]: Stream Identifier matching OHC-C / IDE Prefix Stream_ID',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '6.33 & 6.33.4',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Cryptographic Suite (AES-GCM-256 + 96b MAC)',
            size: '256-bit Key / 96-bit MAC',
            description:
              'TLP Data Payload forms Plaintext (P), TLP Header + End-End Prefixes form AAD (A), producing a 96-bit (3DW) MAC trailer.',
          },
          {
            name: 'OHC-C (Flit Mode) / IDE Prefix (NFM)',
            bits: 'K, T, P, M, Sub-Stream, Stream_ID, PR_Sent_Counter',
            description:
              'Carries key-set toggle K bit (zero-downtime key rotation per Sub-Stream), TEE T bit, and anti-replay PR_Sent_Counter.',
          },
        ],
        notes:
          'Protects against physical Link interposers and malicious Switch reprogramming via Selective IDE Streams.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.33 & 6.33.4, pp. 862-863, 881-883',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: '7.9.26 & 7.9.26.1-7.9.26.5',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'IDE Extended Capability Header',
            offset: '00h',
            bits: '19:16 / 15:0',
            value: 'Ver=1h / ID=0030h',
            access: 'HwInit',
            description: 'Identifies IDE Extended Capability structure.',
          },
          {
            name: 'IDE Capability Register',
            offset: '04h',
            bits: '23:0',
            access: 'HwInit',
            description:
              'Bit[0] Link IDE, Bit[1] Selective IDE, Bit[4] Aggregation, Bit[5] PCRC, Bit[6] IDE_KM Responder, [12:8] Supported Algorithms (00000b=AES-GCM-256).',
          },
          {
            name: 'Link / Selective IDE Stream Status',
            bits: '31, 3:0',
            access: 'RO / RW1C',
            description:
              'Bits[3:0] Stream State (0000b=Insecure, 0010b=Secure); Bit[31] Received Integrity Check Fail Message.',
          },
        ],
        notes:
          'MAC verification failures assert AER Uncorrectable Error bit 28 (IDE Check Failed Status) and transition the stream.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 7.9.26, pp. 1303-1312',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 6.33 & 7.9.26, pp. 862-863, 881-883, 1303-1312',
  },
  {
    id: 'pcie-sriov-capability',
    name: 'SR-IOV Extended Capability Structure (ExtCap 0010h)',
    shortLabel: 'SR-IOV ExtCap',
    category: 'register-space',
    planeTags: ['control-admin'],
    parentId: 'pcie-sriov-vf-array',
    zoneColor: '#4f46e5',
    iconType: 'sliders',
    summary:
      'PF Type 0 SR-IOV Extended Capability (Section 9.3.3) governing VF Enable, VF MSE, TotalVFs, NumVFs, First VF Offset, VF Stride, Page Sizes, and VF BAR0..5.',
    deepDetails:
      'Located exclusively in a Physical Function Type 0 Extended Configuration Space (Section 9.3.3, pp. 1450–1463). Exposes SR-IOV Capabilities (+04h), SR-IOV Control (+08h: VF Enable, VF MSE, ARI Capable Hierarchy, VF 10-Bit/14-Bit Tag Requester Enables), SR-IOV Status (+0Ah), InitialVFs (+0Ch), TotalVFs (+0Eh), NumVFs (+10h), Function Dependency Link (+12h), First VF Offset (+14h), VF Stride (+16h), VF Device ID (+1Ah), Supported/System Page Sizes (+1Ch/+20h), and VF BAR0..VF BAR5 (+24h..+38h). Per Section 6.22.2 and Section 5.10.1, after software sets VF Enable, VF internal initialization must complete within 1.0 s (or upon responding without RRS / sending FRS), and VFs enter D0active once VF Bus Master Enable or SR-IOV VF MSE is set (VF Command MSE/IOSE bits are ROZ per Table 7-4). Enabling ARI Forwarding (Device Control 2 bit 5 in the upstream Downstream Port, Section 6.13 / Table 7-34) expands each bus from 8 to 256 Functions.',
    layerKind: 'protocol-plane',
    elevationTier: 0,
    visualArchetype: 'register-bank',
    specs: [
      { label: 'ExtCap ID', value: '0010h (PF Type 0 · Offsets 00h–3Ch)' },
      { label: 'VF Counts', value: 'InitialVFs +0Ch · TotalVFs +0Eh · NumVFs +10h' },
      { label: 'RID Stride', value: 'First VF Offset +14h · VF Stride +16h (ARI)' },
      { label: 'VF BAR Map', value: 'Sys Page +20h · VF BAR0..5 (+24h..38h)' },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'SR-IOV Extended Capability Key Control & VF Count Registers (Section 9.3.3)',
      subtitle: 'SR-IOV Control (+08h[15:0]) | TotalVFs (+0Eh) | NumVFs (+10h) | First VF Offset (+14h)',
      bitWidth: 64,
      fields: [
        {
          id: 'sriov-vfe',
          name: 'VF Enable (+08h[0])',
          msb: 0,
          lsb: 0,
          valueHex: '0x1',
          valueBin: '1',
          description:
            'SR-IOV Control[0] (Section 9.3.3.3.1): Set to instantiate NumVFs VFs (1.0 s init window per Section 6.22.2); clearing destroys VF context.',
          enumOptions: [
            { label: 'VFs Disabled', value: '0', hex: '0x0', notes: 'Allows programming NumVFs (+10h)' },
            { label: 'VFs Enabled', value: '1', hex: '0x1', notes: 'Instantiates VF1..NumVFs in fabric' },
          ],
        },
        {
          id: 'sriov-ctl-rsvd1',
          name: 'Ctrl[2:1]',
          msb: 2,
          lsb: 1,
          valueHex: '0x0',
          valueBin: '00',
          description: 'SR-IOV Control (+08h) bits [2:1] (Section 9.3.3.3, Table 9-4).',
        },
        {
          id: 'sriov-vf-mse',
          name: 'VF MSE (+08h[3])',
          msb: 3,
          lsb: 3,
          valueHex: '0x1',
          valueBin: '1',
          description:
            'SR-IOV Control[3]: Controls Memory Space Enable across enabled VFs (VF Command MSE bit is ROZ per Section 7.5.1.1.3 Table 7-4).',
        },
        {
          id: 'sriov-ari',
          name: 'ARI Hier (+08h[4])',
          msb: 4,
          lsb: 4,
          valueHex: '0x1',
          valueBin: '1',
          description:
            'SR-IOV Control[4]: ARI Capable Hierarchy enabling 8-bit Function Numbers (0..255 per bus, Section 6.13) with upstream ARI Forwarding Enable.',
        },
        {
          id: 'sriov-ctl-rsvd2',
          name: 'VF 10b Tag (+08h[5])',
          msb: 5,
          lsb: 5,
          valueHex: '0x0',
          valueBin: '0',
          description:
            'SR-IOV Control[5]: VF 10-Bit Tag Requester Enable (governs VF DevCtl2[12] per Section 7.5.3.16 Table 7-34). Must be Clear (0b) whenever VF 14-Bit Tag Requester Enable (+08h[6]) is Set (PCIe 6.0 Section 9.3.3.3 Table 9-4, p. 1455).',
        },
        {
          id: 'sriov-vf-14btag',
          name: 'VF 14b Tag (+08h[6])',
          msb: 6,
          lsb: 6,
          valueHex: '0x1',
          valueBin: '1',
          description:
            'SR-IOV Control[6]: VF 14-Bit Tag Requester Enable for Flit Mode high-concurrency DMA (mutually exclusive with VF 10-Bit Tag Requester Enable at bit 5 per Section 9.3.3.3 Table 9-4).',
        },
        {
          id: 'sriov-ctl-hi',
          name: 'Ctrl[15:7]',
          msb: 15,
          lsb: 7,
          valueHex: '0x000',
          description: 'Upper SR-IOV Control (+08h) bits [15:7] (Section 9.3.3.3, Table 9-4).',
        },
        {
          id: 'sriov-totalvfs',
          name: 'TotalVFs (+0Eh)',
          msb: 31,
          lsb: 16,
          valueHex: '0x0040',
          description: 'TotalVFs (16-bit RO, Offset 0Eh, Section 9.3.3.6): Maximum number of VFs supported by PF0 (0040h = 64 VFs).',
        },
        {
          id: 'sriov-numvfs',
          name: 'NumVFs (+10h)',
          msb: 47,
          lsb: 32,
          valueHex: '0x0004',
          description:
            'NumVFs (16-bit RW, Offset 10h, Section 9.3.3.7): Number of VFs made visible when VF Enable=1b (written only while VF Enable=0b).',
        },
        {
          id: 'sriov-first-vf-offset',
          name: 'First VF Off (+14h)',
          msb: 63,
          lsb: 48,
          valueHex: '0x0001',
          description:
            'First VF Offset (16-bit RO, Offset 14h, Section 9.3.3.9): Routing ID delta from PF0 to VF1 (paired with VF Stride at Offset 16h, Section 9.3.3.10).',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 9.3.3 (9.3.3.1–9.3.3.15, Tables 9-1..9-8) & Sections 5.10, 6.13, 6.22.2, 7.5',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'SR-IOV Header / Capabilities / Control / Status',
            offset: '00h / 04h / 08h / 0Ah',
            description:
              'ExtCap ID 0010h (9.3.3.1), Capabilities (9.3.3.2: ARI Preserved, VF Larger-Tag Support), Control (9.3.3.3: VF Enable, VF MSE), Status (9.3.3.4).',
          },
          {
            name: 'InitialVFs / TotalVFs / NumVFs / FDL',
            offset: '0Ch / 0Eh / 10h / 12h',
            size: '2 B each',
            description: 'Advertises max/initial VF capacity and programs active NumVFs while VF Enable is Clear (Sections 9.3.3.5–9.3.3.8).',
          },
          {
            name: 'First VF Offset / VF Stride / VF Device ID',
            offset: '14h / 16h / 1Ah',
            size: '2 B each',
            description: 'Defines VF Routing ID algorithm (Table 9-1, p. 1447) and shared VF Device ID (Sections 9.3.3.9–9.3.3.11).',
          },
          {
            name: 'Supported Page Sizes / System Page Size / VF BAR0..5',
            offset: '1Ch / 20h / 24h..38h',
            description: 'Aligns per-VF BAR apertures to host OS/hypervisor page granularity (Sections 9.3.3.12–9.3.3.14).',
          },
          {
            name: 'ARI Forwarding Enable & VF Command ROZ Rules',
            offset: 'Upstream DevCtl2 +28h[5] / VF Cmd +04h[1:0]',
            description:
              'Upstream Downstream Port enables 256-Function ARI routing (Table 7-34); VF Command MSE/IOSE are ROZ (Table 7-4) and controlled by PF VF MSE.',
          },
        ],
        notes:
          'PF D3hot->D0 transition with No_Soft_Reset Clear resets VF Enable and destroys VF state (Section 5.10.2); Phantom Functions and BIST are prohibited while VF Enable is Set.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 5.10.1-5.10.2, 6.13, 6.22.2, 7.5.1.1.3, 7.5.3.16 & 9.3.3 (pp. 1447, 1450-1463)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: 'Section 5 PCI-22 & PCI-25',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'PCI-22 / PCI-25 (SR-IOV PF & VF Rules)',
            description:
              'Sum of Memory BAR sizes for a PF without CMB/PMR <= 1 MiB (PCI-22); Device Serial Number Extended Capability supported on PFs and excluded on VFs (PCI-25).',
          },
        ],
        notes: 'Ensures predictable MMIO aperture sizing and consistent device serial number reporting across PF/VF hierarchies.',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Section 5 (PCI-22, PCI-25)',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 5.10, 6.13, 6.22.2, 7.5 & 9.3.3 (pp. 1447, 1450-1463); OCP DSSD v2.8 Section 5 (PCI-22, PCI-25)',
  },
  {
    id: 'pcie-ats-pri',
    name: 'PCIe Address Translation Services (ATS / ATC) & PRI',
    shortLabel: 'ATS / ATC & PRI',
    category: 'translation-cache',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#0891b2',
    iconType: 'table',
    summary:
      'Endpoint Address Translation Cache (ATC) issuing ATS Translation Requests (AT=01b), Translated DMAs (AT=10b), ATC Invalidations, and PRI Page Requests.',
    deepDetails:
      'Implements PCIe 6.0 Chapter 10 Address Translation Services (Section 10.2–10.3 & 10.5.1) and Page Request Services (Section 10.4 & 10.5.2), mandated for datacenter NVMe SSDs by OCP DSSD v2.8 PCI-28. When an Endpoint misses in its local Address Translation Cache (ATC), it issues an ATS Translation Request (Memory Read with AT=01b per Section 6.20, p. 791; using Flit OHC-A1 NW bit per Table 2-6 / Figure 2-7, pp. 131–132) to the Root Complex Translation Agent (`host-iommu`) and caches the returned Translated HPA. Subsequent DMA Memory Reads/Writes carry AT=10b (located in DW0 Byte 2[3:2] in Non-Flit Mode or DW3 Byte 15[1:0] / DW2 Byte 11[1:0] in Flit Mode per Figures 2-16..2-19, pp. 145–146) to bypass IOMMU page walks and enable ACS Direct Translated P2P. Coherency with IOMMU page-table unmaps is maintained via ATS Invalidate Request / Invalidate Completion Messages (Section 10.3), while demand-paged unmapped buffers trigger PRI Page Request and PRG Response Messages (Section 10.4).',
    layerKind: 'protocol-plane',
    elevationTier: 0,
    visualArchetype: 'register-bank',
    specs: [
      { label: 'ATS ExtCap', value: 'Sec 10.5.1 (+00h Hdr · +04h Cap · +06h Ctl)' },
      { label: 'TLP AT[1:0]', value: '00b Untrans · 01b XlatReq · 10b Translated' },
      { label: 'PRI ExtCap', value: 'Sec 10.5.2 (+04h Ctl · +06h Sts · +08h/+0Ch)' },
      { label: 'OCP DSSD', value: 'PCI-28 Mandatory ATS Support' },
    ],
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Endpoint Address Translation Cache (ATC) & PRI Request State',
      subtitle: 'IOVA / GPA (+ Optional PASID) -> Cached Translated HPA (AT=10b) · ATS Invalidate & PRI Lifecycle',
      sourceColumnLabel: 'ATC Lookup (IOVA / PASID)',
      targetColumnLabel: 'Translated HPA & AT Mode',
      metaColumnLabel: 'Permissions / PRI / Invalidation State',
      entries: [
        {
          id: 'atc-vf1-hit',
          sourceKey: 'VF1 IOVA 0x0001_A000',
          sourceHex: 'AT=10b',
          targetValue: 'HPA 0x0008_4000_0000',
          targetHex: 'Hit',
          meta: 'R=1 W=1 U=0 · Direct DMA / AtomicOp Safe',
          status: 'hit',
        },
        {
          id: 'atc-vf2-hit',
          sourceKey: 'VF2 GPA 0x0004_2000 (PASID 0042h)',
          sourceHex: 'AT=10b',
          targetValue: 'HPA 0x000C_1200_0000',
          targetHex: 'Hit',
          meta: 'PASID-Qualified ATC · Direct Translated P2P',
          status: 'hit',
        },
        {
          id: 'atc-pri-miss',
          sourceKey: 'VF2 VA 0x7F00_9000 (PASID 0042h)',
          sourceHex: 'PRI Req',
          targetValue: 'Pending PRG Response (Sec 10.4.2)',
          targetHex: 'Fault',
          meta: 'Page Request Msg sent -> OS faults page in',
          status: 'pending',
        },
        {
          id: 'atc-inval-sync',
          sourceKey: 'VF1 IOVA 0x0001_B000',
          sourceHex: 'Inval',
          targetValue: 'Evicted -> Invalidate Completion (10.3.2)',
          targetHex: 'Flushed',
          meta: 'IOMMU unmap ack (DSV=1b in Flit Mode)',
          status: 'invalidated',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 2.2.4.1–2.2.4.2, Section 6.15.2, Section 6.20 & Chapter 10 (10.2–10.5)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'AT[1:0] Address Type Field',
            offset: 'Non-Flit DW0 Byte 2[3:2] · Flit DW3 Byte 15[1:0] (64b) / DW2 Byte 11[1:0] (32b)',
            bits: '1:0',
            description:
              '00b Untranslated (default), 01b Translation Request (MRd per Sec 6.20; uses OHC-A1 NW bit in Flit Mode), 10b Translated address (Table 10-1, p. 1480).',
          },
          {
            name: 'ATS Extended Capability Structure',
            offset: '+00h Header / +04h Cap / +06h Control',
            description: 'ATS Extended Capability Header (Table 10-9), Capability (Table 10-10), and Control (Table 10-11) in Section 10.5.1 (pp. 1513–1515).',
          },
          {
            name: 'ATS Invalidate Request / Completion Messages',
            description:
              'Invalidates stale ATC translations (Sections 10.3.1–10.3.8, pp. 1497–1505); requires Destination Segment (DSV=1b) in Flit Mode when Segment Captured is Set (Sec 2.2.4.2).',
          },
          {
            name: 'Page Request Interface (PRI) Extended Capability & Messages',
            offset: '+00h Hdr / +04h Ctl / +06h Sts / +08h Cap / +0Ch Alloc',
            description:
              'Page Request Messages (Table 10-6, p. 1507), PRG Response Messages (Tables 10-7/10-8, p. 1512), and PRI capability registers (Section 10.5.2, pp. 1516–1520).',
          },
        ],
        notes:
          'ATS Translation Request Memory Reads are exempt from matching requested payload length (Section 2.3.1.1, p. 216); AtomicOp Translated Requests require R=1, W=1, U=0 (Section 6.15.2).',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 2.2.4.1-2.2.4.2 (pp. 145-146), 2.3.1.1 (p. 216), 6.15.2, 6.20 (p. 791) & Sections 10.2-10.5 (pp. 1478-1520)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: 'Section 5 PCI-28',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'PCI-28 (Address Translation Services)',
            description: 'The device shall support Address Translation Services (ATS).',
          },
        ],
        notes: 'Enables low-latency virtualized DMA by caching IOMMU second-stage translations inside the SSD endpoint.',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Section 5 (PCI-28)',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 2.2.4.1-2.2.4.2 (pp. 145-146), 6.20 (p. 791) & Sections 10.2-10.5 (pp. 1478-1520); OCP DSSD v2.8 Section 5 (PCI-28)',
  },
  {
    id: 'pcie-pasid',
    name: 'PCIe Process Address Space ID (PASID) TLP Tagging',
    shortLabel: 'PASID Prefix / OHC',
    category: 'protocol-extension',
    planeTags: ['control-admin', 'in-band-data'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#7c3aed',
    iconType: 'sliders',
    summary:
      '20-bit Process Address Space ID carried in Flit Mode OHC-A1/A4 or Non-Flit End-End PASID TLP Prefix with PV, PMR, and ER attributes.',
    deepDetails:
      'Defined in PCIe 6.0 Section 6.20 (pp. 791–795) and configured via the PASID Extended Capability (Section 7.8.9, pp. 1148–1151: +00h Header, +04h Capability [Max PASID Width, Execute Permission Supported, Privileged Mode Supported], +06h Control [PASID Enable, Translated Requests with PASID Enable, Execute Permission Enable, Privileged Mode Enable]). Combined with the Function Requester ID, the 20-bit PASID identifies a distinct process virtual address space per Function (values are unrelated across Functions) and is permitted only on Untranslated/Translated Memory & AtomicOp Requests, ATS Translation Requests (MRd AT=01b), ATS Invalidation Requests, Page Request Messages, and PRG Response Messages. In Flit Mode, PASID is encoded in 1-DW OHC-A1 (Figure 2-7, p. 132) for Memory/Translation Requests or OHC-A4 (Figure 2-10) for ID-Routed Messages; in Non-Flit Mode, it uses a 1-DW End-End PASID TLP Prefix (Figure 6-20 / Table 6-15, p. 792). Endpoints receiving a PASID TLP while PASID Enable is Clear must signal Unsupported Request (UR).',
    layerKind: 'protocol-plane',
    elevationTier: 0,
    visualArchetype: 'register-bank',
    specs: [
      { label: 'PASID Width', value: '20-Bit Process Space (< 2^MaxWidth)' },
      { label: 'Flit Layout', value: 'OHC-A1 (NW/PV/PMR/ER/PASID/BEs · Fig 2-7)' },
      { label: 'NFM Prefix', value: 'End-End Prefix 100_1_0001b (Fig 6-20)' },
      { label: 'ExtCap Map', value: 'Sec 7.8.9 (+00h Hdr · +04h Cap · +06h Ctl)' },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Flit Mode OHC-A1 PASID & Byte Enables Header (Figure 2-7, p. 132)',
      subtitle: '1-DW Orthogonal Header Content for Memory Requests, Translation Requests & Addr-Routed Msgs with PASID',
      bitWidth: 32,
      fields: [
        {
          id: 'ohca1-first-be',
          name: '1st DW BE',
          msb: 3,
          lsb: 0,
          valueHex: '0xF',
          valueBin: '1111',
          description: 'Byte 3 [3:0]: First DW Byte Enables (explicit when OHC-A1 is present).',
        },
        {
          id: 'ohca1-last-be',
          name: 'Last DW BE',
          msb: 7,
          lsb: 4,
          valueHex: '0xF',
          valueBin: '1111',
          description: 'Byte 3 [7:4]: Last DW Byte Enables.',
        },
        {
          id: 'ohca1-pasid',
          name: 'PASID[19:0]',
          msb: 27,
          lsb: 8,
          valueHex: '0x00042',
          description:
            'Byte 0 [3:0] + Byte 1 [7:0] + Byte 2 [7:0]: 20-bit Process Address Space ID (Section 6.20.2.2); valid if and only if PV is Set.',
        },
        {
          id: 'ohca1-er',
          name: 'ER',
          msb: 28,
          lsb: 28,
          valueHex: '0x0',
          valueBin: '0',
          description:
            'Byte 0 [4]: Execute Requested (Section 6.20.2.3) — Reserved if PV=0b; requires Execute Permission Supported & Enable.',
        },
        {
          id: 'ohca1-pmr',
          name: 'PMR',
          msb: 29,
          lsb: 29,
          valueHex: '0x0',
          valueBin: '0',
          description:
            'Byte 0 [5]: Privileged Mode Requested (Section 6.20.2.4) — 0b Non-Privileged, 1b Privileged; Reserved if PV=0b.',
        },
        {
          id: 'ohca1-pv',
          name: 'PV',
          msb: 30,
          lsb: 30,
          valueHex: '0x1',
          valueBin: '1',
          description:
            'Byte 0 [6]: PASID Valid — must be Clear if PASID is unknown/unassigned; gates validity of PASID, PMR, and ER.',
          enumOptions: [
            { label: 'No PASID (BEs only)', value: '0', hex: '0x0' },
            { label: 'PASID Valid', value: '1', hex: '0x1' },
          ],
        },
        {
          id: 'ohca1-nw',
          name: 'NW',
          msb: 31,
          lsb: 31,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Byte 0 [7]: No Write — defined exclusively for ATS Translation Requests; otherwise Reserved.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 2.2.1.2 (Table 2-6, Figures 2-7 & 2-10) & Section 6.20 (Figure 6-20, Table 6-15)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'Flit Mode OHC-A1 (Figure 2-7, p. 132)',
            size: '1 DW',
            bits: 'Byte0[7]=NW, [6]=PV, [5]=PMR, [4]=ER, Byte0[3:0]..Byte2[7:0]=PASID[19:0], Byte3=Last/1st BE',
            description: 'Required for Memory Requests with explicit BEs and/or PASID, Translation Requests, and Address-Routed Messages with PASID.',
          },
          {
            name: 'Flit Mode OHC-A4 (Figure 2-10)',
            size: '1 DW',
            bits: 'Byte0=DestSeg, Byte1=PASID[15:8], Byte2[7:4]=DSV/PV/PMR/R, Byte2[3:0]=PASID[19:16], Byte3=PASID[7:0]',
            description: 'Required for ID-Routed Messages carrying Destination Segment and/or PASID (e.g., ATS Invalidate Request / PRG Response).',
          },
          {
            name: 'Non-Flit PASID TLP Prefix (Figure 6-20 & Table 6-15, p. 792)',
            size: '1 DW',
            bits: 'Byte0[7:5]=100b, [4]=1b (End-End), [3:0]=0001b; Byte1[7]=PMR, [6]=ER, [5:4]=R; Byte1[3:0]..Byte3[7:0]=PASID[19:0]',
            description: 'At most one End-End PASID TLP Prefix per Non-Flit TLP; requires DevCap2[21] End-End TLP Prefix Supported.',
          },
          {
            name: 'PASID Extended Capability (Section 7.8.9, pp. 1148–1151)',
            offset: '+00h Header / +04h Capability / +06h Control',
            description:
              'Capability exposes Max PASID Width, Execute Permission Supported, Privileged Mode Supported; Control gates PASID Enable, Translated Requests with PASID Enable, Execute/Privileged Enables.',
          },
        ],
        notes:
          'Graceful PASID stop requests (Section 6.20.1) must flush Posted writes, complete Non-Posted requests, and honor Chapter 10 ATS/PRI rules without impacting sibling PASIDs or Functions.',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 2.2.1.2 (Table 2-6, Figures 2-7 & 2-10, pp. 131-132), Section 6.20 (Figure 6-20, Table 6-15, pp. 791-795) & Section 7.8.9 (pp. 1148-1151)',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 2.2.1.2 (pp. 131-132), Section 6.20 (pp. 791-795) & Section 7.8.9 (pp. 1148-1151)',
  },
  {
    id: 'pcie-acs',
    name: 'PCIe Access Control Services (ACS) Switch Isolation',
    shortLabel: 'ACS Isolation',
    category: 'security-policy',
    planeTags: ['security-crypto', 'control-admin', 'mutation-fault'],
    parentId: 'pcie-switch-domain',
    zoneColor: '#dc2626',
    iconType: 'shield-check',
    summary:
      'Switch Downstream Port & SR-IOV ACS enforcement: Source Validation, Translation Blocking, P2P Request/Completion Redirect, Egress Control, and Direct Translated P2P.',
    deepDetails:
      'Defined in PCIe 6.0 Section 6.12 (pp. 751–761) and configured via the ACS Extended Capability (Section 7.7.11, pp. 1083–1088: +00h Header, +04h Capability, +06h Control, +08h Egress Control Vector). Prevents VM-assigned Functions from spoofing Requester IDs (Source Validation checks Bus Number against Secondary..Subordinate Bus aperture or FPB), forging Translated addresses (Translation Blocking checks AT != default with precedence over P2P rules), or silently bypassing IOMMU inspection via Switch peer-to-peer routing (P2P Request Redirect + P2P Completion Redirect for RO=0b Completions + Upstream Forwarding + per-port P2P Egress Control governed by Table 6-11). ACS Direct Translated P2P exempts IOMMU-translated (AT=10b) Memory Requests so verified NVMe<->GPU P2P routes directly across the Switch. ACS Enhanced Capability (Section 6.12.4) adds I/O Request Blocking, DSP/USP Memory Target Access, and Unclaimed Request Redirect. Single-Function SR-IOV devices follow Multi-Function ACS rules (Section 6.12.1.2). Violations return Completer Abort (CA) on Non-Posted Requests, log AER ACS Violation (instead of CA), and set Signaled/Received Target Abort (Section 6.12.5).',
    layerKind: 'protocol-plane',
    elevationTier: 0,
    visualArchetype: 'register-bank',
    specs: [
      { label: 'ACS ExtCap', value: 'Sec 7.7.11 (+00h/+04h/+06h/+08h Vec)' },
      { label: 'Core Guards', value: 'Source Valid · Trans Block · P2P Redir' },
      { label: 'P2P Matrix', value: 'Table 6-11 (E / R / Egress Vector)' },
      { label: 'Fault Action', value: 'AER ACS Violation + CA + Target Abort' },
    ],
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Access Control Services (ACS) Enforcement & Table 6-11 P2P Matrix',
      subtitle: 'Switch Downstream Port & SR-IOV Device Isolation Rules (PCIe 6.0 Section 6.12, pp. 751–761)',
      sourceColumnLabel: 'ACS Mechanism (Sec 6.12)',
      targetColumnLabel: 'Enforcement Action',
      metaColumnLabel: 'Scope & Error / Interaction Rule',
      entries: [
        {
          id: 'acs-src-val',
          sourceKey: 'ACS Source Validation',
          sourceHex: 'Sec 6.12.1.1',
          targetValue: 'Check ReqID Bus in Sec..Sub Bus / FPB',
          targetHex: 'Active',
          meta: 'DSP Mandatory · Out-of-aperture -> ACS Violation',
          status: 'valid',
        },
        {
          id: 'acs-trans-blk',
          sourceKey: 'ACS Translation Blocking',
          sourceHex: 'Sec 6.12.1.1',
          targetValue: 'Block Upstream MemReq if AT != 00b',
          targetHex: 'Policy',
          meta: 'Disabled for ATS-enabled VFs · Precedence over P2P',
          status: 'pending',
        },
        {
          id: 'acs-p2p-req-redir',
          sourceKey: 'ACS P2P Request Redirect (R=1b)',
          sourceHex: 'Table 6-11',
          targetValue: 'Redirect P2P Req Upstream -> RC/IOMMU',
          targetHex: 'Redirect',
          meta: 'Untranslated P2P validated by RC (E=0,R=1 or E=1,R=1,Vec=1)',
          status: 'valid',
        },
        {
          id: 'acs-p2p-cpl-redir',
          sourceKey: 'ACS P2P Completion Redirect',
          sourceHex: 'Sec 6.12.6',
          targetValue: 'Redirect P2P Cpl (RO=0b) Upstream -> RC',
          targetHex: 'Order Safe',
          meta: 'Prevents Cpl passing Redirected Req; RO=1b direct',
          status: 'valid',
        },
        {
          id: 'acs-up-fwd',
          sourceKey: 'ACS Upstream Forwarding',
          sourceHex: 'Sec 6.12.1.1',
          targetValue: 'Forward self-targeted Req/Cpl -> RC',
          targetHex: 'Active',
          meta: 'DSP Mandatory · Prevents loopback bypass',
          status: 'valid',
        },
        {
          id: 'acs-p2p-egress',
          sourceKey: 'ACS P2P Egress Control (E, Vec)',
          sourceHex: 'Table 6-11',
          targetValue: 'E=1,R=0,Vec=1 -> ACS Violation; Vec=0 -> Direct',
          targetHex: 'Per-Port',
          meta: 'Selective per-DSP / per-VF P2P allowlist (Offset +08h)',
          status: 'valid',
        },
        {
          id: 'acs-direct-trans-p2p',
          sourceKey: 'ACS Direct Translated P2P',
          sourceHex: 'Sec 6.12.3',
          targetValue: 'Route AT=10b Translated P2P Direct',
          targetHex: 'GDS / P2P',
          meta: 'Overrides E/R redirect for IOMMU-translated NVMe<->GPU DMA',
          status: 'hit',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.12 (6.12.1–6.12.6, Table 6-11) & Section 7.7.11',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'ACS Extended Capability Registers',
            offset: '+00h Header / +04h Capability / +06h Control / +08h Egress Control Vector',
            description: 'Configuration interface for ACS policies on Root Ports, Switch Downstream Ports, and Multi-Function / SR-IOV devices (Section 7.7.11, pp. 1083–1088).',
          },
          {
            name: 'Table 6-11 (P2P Control Interactions: E, R, Egress Vector)',
            description:
              'E=0,R=0: Direct; E=1,R=0,Vec=1: ACS Violation (Vec=0 Direct); E=1,R=1,Vec=1: Redirect Upstream (Vec=0 Direct); E=0,R=1: Redirect Upstream.',
          },
          {
            name: 'ACS Enhanced Capability (Section 6.12.4, p. 758)',
            description:
              'Adds ACS I/O Request Blocking, ACS DSP Memory Target Access, ACS USP Memory Target Access, and ACS Unclaimed Request Redirect.',
          },
          {
            name: 'ACS Violation Handling (Section 6.12.5, p. 759)',
            description:
              'Returns Completer Abort (CA) for Non-Posted Requests, logs AER ACS Violation (not CA; Advisory Non-Fatal if non-fatal + CA), and sets Signaled/Received Target Abort.',
          },
        ],
        notes:
          'Single-Function SR-IOV-capable devices must be treated as Multi-Function Devices for ACS; ACS Redirect ensures VM-assigned DMA Requests carrying GPAs reach the host Translation Agent (IOMMU).',
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.12 (6.12.1-6.12.6, Table 6-11, pp. 751-761) & Section 7.7.11 (pp. 1083-1088)',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 6.12 (Table 6-11, pp. 751-761) & Section 7.7.11 (pp. 1083-1088)',
  },
];
