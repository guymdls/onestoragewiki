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
    id: 'pcie-config-space',
    name: 'PCIe Type 0 Config Space & Extended Caps',
    shortLabel: 'Config Space',
    category: 'register-space',
    planeTags: ['control-admin', 'security-crypto', 'mutation-fault'],
    parentId: 'pcie-endpoint-interface',
    zoneColor: '#6366f1',
    iconType: 'sliders',
    summary:
      '4 KiB PCIe config space: Device/Command/Status, PM, MSI-X, PCIe Cap, AER, SR-IOV, PASID, DOE, IDE',
    deepDetails:
      '4 KiB per-Function Configuration Space partitioned into PCI-compatible Type 0 Header (00h–3Fh), PCI Capabilities linked list (40h–FFh via CAP at 34h: PM 01h, MSI 05h, PCIe 10h, MSI-X 11h), and PCIe Extended Capabilities (100h–FFFh: AER 0001h, ACS 000Dh, SR-IOV 0010h, PASID 001Bh, DOE 002Eh, IDE 0030h). Defines MLBAR/MUBAR (BAR0/BAR1 at 10h–17h) mapping the NVMe Controller Properties and Doorbells as non-prefetchable 64-bit MMIO.',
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
    summary:
      'Per-CQ interrupt address/data/mask entries and PBA enabling lockless per-core completion signaling',
    deepDetails:
      'Discovered via MSI-X Capability (Capability ID 11h) which specifies Table Size N-1 (up to 2048 vectors), MSI-X Enable (bit 15), Function Mask (bit 14), Table BIR/Offset (MTAB +04h), and PBA BIR/Offset (MPBA +08h). Each 16-byte Table Entry k at Table_base + k*16 holds Message Address (32b), Message Upper Address (32b), Message Data (32b), and Vector Control (bit 0 = Mask Bit, plus optional TPH Steering Tag). Pending Bit k sits at PBA_base + (k div 64)*8 bit (k mod 64).',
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
    summary:
      'Correctable (RxErr, Bad TLP/DLLP, Replay) and Uncorrectable (CTO, Poisoned TLP, ECRC) AER registers',
    deepDetails:
      'Advanced Error Reporting Extended Capability (ID 0001h, Capability Version 3h for Flit Mode). Separates Correctable errors (offset +10h: Receiver Error [0], Bad TLP [6], Bad DLLP [7], REPLAY_NUM Rollover [8], Replay Timer Timeout [12], Advisory Non-Fatal [13], Corrected Internal [14], Header Log Overflow [15]) from Uncorrectable errors (offset +04h: Data Link Protocol [4], Surprise Down [5], Poisoned TLP [12], FC Protocol [13], Completion Timeout [14], Completer Abort [15], Unexpected Cpl [16], Rx Overflow [17], Malformed TLP [18], ECRC [19], Unsupported Request [20], ACS Violation [21], IDE Check Failed [28], Misrouted IDE [29], PCRC Check Failed [30], TLP Translation Blocked [31]). Captures up to 14 DWs of Header Log in Flit Mode.',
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
    summary:
      'Generates/parses MRd/MWr/CplD/Msg TLPs, enforces Producer-Consumer ordering and Posted/Non-Posted/Cpl FC credits',
    deepDetails:
      'Constructs and consumes Transaction Layer Packets (TLPs) for Memory (MRd/MWr/DMWr/AtomicOp), I/O, Configuration (CfgRd0/CfgWr0), Messages (Msg/MsgD), and Completions (Cpl/CplD). In Flit Mode, TLPs use a 1DW-aligned Header Base with Type[7:0], TC[2:0], OHC[4:0] (consolidating Byte Enables, PASID, Steering Tags, IDE OHC-C), TS[2:0] (Trailer Size for ECRC/IDE MAC/PCRC), Attr[2:0], and Length[9:0] (up to 1024 DW). Gates transmissions on point-to-point Posted (PR), Non-Posted (NPR), and Completion (CPL) Flow Control credits, including Flit Mode Shared/Merged FC.',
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
    summary:
      'Manages DL_Init, UpdateFC DLLPs, sequence numbers, LCRC, and Ack/Nak replay buffer',
    deepDetails:
      'Ensures reliable link-level packet delivery between adjacent PCIe Ports. In Flit Mode, DLLP payloads and Flit-level Ack/Nak are packed directly into the 6-byte DLP field (DLP0..DLP5) of each 256B Flit: DLP0[7:6] Flit Usage, DLP0[3:2] Replay Command (00b=Explicit SeqNum, 01b=Ack, 10b=Standard Nak, 11b=Selective Nak), 10-bit Flit Sequence Number across DLP0[1:0]+DLP1[7:0], and 32-bit DLP2..5 carrying either regular DLLPs (InitFC1/2, UpdateFC, PM, Link Management L0p), Optimized_Update_FC (shared NPRH+PRH+PRD credits), or Flit_Marker (Nullified/Poisoned Flit_Status & PTM). Tracks TX Retry Buffer (LLRB) for Standard/Selective Replay; DLP bytes themselves are never replayed from LLRB.',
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
    summary:
      'Config-space DOE protocol mailbox carrying CMA/SPDM attestation and IDE_KM key-management objects',
    deepDetails:
      'PCIe Extended Capability (ID 002Eh, Version 1h) providing a config-space request/response mailbox over CfgRd0/CfgWr0 transactions. System firmware/software writes 2DW..256KDW Data Objects (Header DW0: Vendor ID [15:0] + Data Object Type [23:16]; Header DW1: Length [17:0]) DW-by-DW into DOE Write Data Mailbox (+10h), sets DOE Go (+08h[31]), monitors DOE Busy (+0Ch[0]) and Data Object Ready (+0Ch[31]) or optional MSI/MSI-X interrupt, and drains responses via DOE Read Data Mailbox (+14h). Carries DOE Discovery, CMA/SPDM attestation, and IDE_KM key-programming payloads.',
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
    summary:
      'AES-GCM link/selective stream encryption and MAC integrity protection on PCIe TLP/Flit traffic',
    deepDetails:
      'PCIe Extended Capability (ID 0030h, Version 1h) providing inline AES-GCM-256 confidentiality, integrity, and replay protection over Link IDE Streams (0..8 per-TC) and Selective IDE Streams (0..255 RID/Address-associated, traversing Switches). Secures TLP Data Payloads as AES-GCM plaintext, authenticates TLP Header/prefixes as Additional Authenticated Data (AAD), and appends a 96-bit (3DW) MAC trailer (plus optional 1DW PCRC). In Flit Mode, IDE metadata (K key-set bit, T TEE bit, Stream_ID, Sub-Stream, PR_Sent_Counter) is carried in OHC-C with Trailer Size TS=101b/110b; keys are provisioned and rotated via IDE_KM over DOE or Secured MCTP.',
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
];
