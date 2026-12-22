import type { Flow } from '../../schema/atlas';

export const flows: Flow[] = [
  {
    id: 'flow-pcie6-flit-tlp-acknak',
    title: 'PCIe 6.0 256B Flit TLP Framing, Flow Control & Ack/Nak Replay',
    domain: 'pcie-interconnect',
    summary:
      'TLP serialization into 256B Flits over 64 GT/s PAM4 with VC credit checks and link-layer replay on CRC error',
    triggerPaths: ['flit-tlp-tx', 'shared-fc-credits', 'crc-nak-replay'],
    parameters: [
      {
        id: 'replayMode',
        label: 'Nak Replay Mode',
        type: 'enum',
        defaultValue: 'selective',
        options: [
          {
            value: 'selective',
            label: 'Selective Nak (11b)',
            description: 'Replays only the single failed Flit (SeqNum+1) while buffering subsequent valid Flits in RX Retry Buffer',
          },
          {
            value: 'standard',
            label: 'Standard Nak (10b)',
            description: 'Replays all unacknowledged Flits starting from ACKD_FLIT_SEQ_NUM + 1 in TX LLRB',
          },
        ],
      },
      {
        id: 'sharedFc',
        label: 'Shared/Merged FC',
        type: 'boolean',
        defaultValue: true,
      },
      {
        id: 'flitErrorBurst',
        label: 'Channel Error Injection',
        type: 'enum',
        defaultValue: 'correctable-fec',
        options: [
          {
            value: 'none',
            label: 'Clean Channel',
            description: 'Zero PAM4 symbol errors; 8B Flit CRC passes directly',
          },
          {
            value: 'correctable-fec',
            label: '<=16b Burst (FEC Fixed)',
            description: '3-way interleaved FEC corrects 1B per ECC group without triggering Nak',
          },
          {
            value: 'uncorrectable-crc',
            label: 'Post-FEC CRC Fail',
            description: 'Multi-byte burst overwhelms ECC; 8B Flit CRC detects corruption and triggers Nak replay',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'step-flit-tlp-construct',
        title: 'Construct Flit-Mode TLP Header Base & OHC',
        explanation:
          'The NVMe controller DMA engine or Root Complex constructs a 1DW-aligned Flit Mode TLP Header Base in the Transaction Layer. Byte 0 encodes Type[7:0] (e.g., 20h for MRd64 or 60h for MWr64), Byte 1 carries TC[2:0] and the 5-bit OHC bitmap (OHC-A1 for Byte Enables/PASID, OHC-C for IDE), and Bytes 2-3 carry Trailer Size TS[2:0], Attr[2:0], and 10-bit Length[9:0].',
        focusEntityId: 'pcie-transaction-layer',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
        ],
        activeLinkIds: ['bus-prp-dma-to-pcie-tl', 'bus-pcie-tl-to-bar0'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'Flit TLP DW0 armed for MWr64 (Type=60h, OHC-A1, 16 DW payload)',
            bitfieldUpdates: [
              {
                fieldId: 'tlp-type',
                valueHex: '0x60',
                description: 'Byte 0 [7:0]: 60h = MWr64 Posted Memory Write TLP in Flit Mode',
              },
              {
                fieldId: 'tlp-ohc',
                valueHex: '0x01',
                valueBin: '00001',
                description: 'Byte 1 [4:0]: OHC-A1 present (First/Last DW Byte Enables + optional PASID)',
              },
              {
                fieldId: 'tlp-length-lo',
                valueHex: '0x10',
                description: 'Byte 3 [7:0]: 010h = 16 DW (64-byte payload write)',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '2.2.1.2 & Table 2-5',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Type[7:0]',
                offset: 'TLP Byte 0',
                bits: '7:0',
                value: '60h (MWr64) / 20h (MRd64)',
                description: 'Flit Mode TLP Type determines Header Base length (3DW or 4DW) and FC credit class.',
              },
              {
                name: 'OHC[4:0] (Orthogonal Header Content)',
                offset: 'TLP Byte 1',
                bits: '4:0',
                description: 'Appends OHC-A, OHC-B, OHC-C (IDE), and OHC-E in fixed A-B-C-E order without legacy TLP prefixes.',
              },
              {
                name: 'TS[2:0] (Trailer Size)',
                offset: 'TLP Byte 2',
                bits: '7:5',
                description: '000b=None, 001b=1DW ECRC, 101b=3DW IDE MAC, 110b=4DW IDE MAC + PCRC.',
              },
            ],
            notes: 'Flit Mode eliminates legacy 3-bit Fmt + 5-bit Type splitting and uses 4DW-aligned NOP TLPs (Type 00h) to pad gaps.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 2.2.1.2 & Table 2-5, pp. 122-131',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 2.2.1.2 & Table 2-5, pp. 122-131',
      },
      {
        id: 'step-flit-fc-shared',
        title: 'Gate TLP on Shared/Merged Flow Control Credits',
        explanation:
          'Before handing the TLP to the Data Link Layer, the Transaction Layer checks point-to-point Posted (PH/PD), Non-Posted (NPH/NPD), or Completion (CplH/CplD) credit limits. In Flit Mode Shared FC, each VC combines a small dedicated credit pool with a shared pool across VCs (and optional Merged PR/CPL credits); credits are replenished via 4-byte Optimized_Update_FC payloads in DLP2..5.',
        focusEntityId: 'pcie-transaction-layer',
        activeEntityIds: ['pcie-transaction-layer', 'pcie-data-link-layer'],
        activeLinkIds: ['bus-dll-to-tl'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'Shared FC credit gate passed (1 PH + 4 PD units for 16 DW MWr64)',
            bitfieldUpdates: [
              {
                fieldId: 'tlp-tc',
                valueHex: '0x0',
                valueBin: '000',
                description: 'TC0 mapped to VC0 using Shared FC credit pool (PH + PD)',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Dedicated FC Mode',
            condition: 'sharedFc == false',
            targetStepId: 'step-flit-fc-dedicated',
          },
        ],
        whenParams: { sharedFc: true },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '2.6.1 & 4.2.3.4.2 (Table 4-18)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Shared & Merged FC Credits',
                description: 'Each VC holds dedicated credits plus shared pool; dedicated usage signaled via Flit Mode Local TLP Prefix.',
              },
              {
                name: 'Optimized_Update_FC (DLP2..5)',
                offset: 'Flit Bytes 238..241',
                bits: '31:0',
                description: 'Bit[31]=0b, [30:28]=VC, [27:20]=Shared NPRH, [19:12]=Shared PRH, [11:0]=Shared PRD (4DW units).',
              },
            ],
            notes: 'NOP TLPs (Type 00h) consume zero Flow Control credits; devices must still send at least one Update_FC DLLP per VC every 10 us.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 2.6.1 & 4.2.3.4.2 Table 4-18, pp. 236-237, 361-362',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 2.6.1 & 4.2.3.4.2, pp. 236-237, 361-362',
      },
      {
        id: 'step-flit-fc-dedicated',
        title: 'Gate TLP on Dedicated Per-VC Flow Control Credits',
        explanation:
          'With Shared/Merged FC disabled, each Virtual Channel maintains independent dedicated PH, PD, NPH, NPD, CplH, and CplD credit counters. The Transmitter deducts 1 PH + 4 PD units (4DW per PD unit) and relies on standard UpdateFC DLLPs (Type 80h/90h/A0h) carried inside DLP2..5.',
        focusEntityId: 'pcie-transaction-layer',
        activeEntityIds: ['pcie-transaction-layer', 'pcie-data-link-layer'],
        activeLinkIds: ['bus-dll-to-tl'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'Dedicated per-VC FC credit check passed (1 PH + 4 PD units)',
            bitfieldUpdates: [
              {
                fieldId: 'tlp-tc',
                valueHex: '0x0',
                valueBin: '000',
                description: 'TC0/VC0 dedicated PH/PD credit gate cleared',
              },
            ],
          },
        ],
        branches: [],
        whenParams: { sharedFc: false },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '2.6.1 Table 2-44 & 3.5.1 Table 3-4',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'UpdateFC DLLP Types',
                offset: 'DLP2',
                bits: '7:0',
                value: '80h (P) / 90h (NP) / A0h (Cpl)',
                description: 'Carried in DLP2..5 when DLP0[4] Type of DLLP Payload = 0b.',
              },
            ],
            notes: 'Flow Control is strictly point-to-point across each Link and is unaware of Data Link Layer replays.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 2.6.1 & 3.5.1 Table 3-4, pp. 236-237, 278-281',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 2.6.1 & 3.5.1, pp. 236-237, 278-281',
      },
      {
        id: 'step-flit-pack-256b',
        title: 'Assemble 256B Flit: 236B TLP, 6B DLP, 8B CRC & 6B FEC',
        explanation:
          'The Data Link and Physical Layers pack TLPs (up to 8 non-NOP TLPs per Flit half, padded with 1DW NOP TLPs to 4DW boundaries) into Bytes 0..235 and append 6B DLP (Bytes 236..241) with 10-bit Flit Sequence Number 0x006. Only TLP Bytes are stored in the TX Link Layer Retry Buffer (LLRB); DLP Bytes are never stored in LLRB. An 8-byte Flit CRC (Bytes 242..249) protects Bytes 0..241, followed by 6 bytes of 3-way interleaved FEC ECC (Bytes 250..255).',
        focusEntityId: 'pcie-phy-flit-64gt',
        activeEntityIds: ['pcie-data-link-layer', 'pcie-phy-flit-64gt'],
        activeLinkIds: ['bus-phy-to-dll'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-data-link-layer',
            kind: 'RingBuffer',
            summary: 'Payload Flit Seq 0x006 stored in TX LLRB; NEXT_TX_FLIT_SEQ_NUM -> 6',
            pointerUpdates: [{ pointerId: 'llrb-next-tx', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'Seq 0x006',
                hex: 'In-Flight',
                state: 'active',
                meta: 'MWr64 (Flit Usage=01b)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'pcie-phy-flit-64gt',
            kind: 'CellMatrix',
            summary: '256B Flit populated: TLP0 MWr64 (B0..19), DLP0..5 (Seq 006), CRC0..7, ECC0..2',
            cellUpdates: [
              {
                cellId: 'flit-b000',
                label: 'H0.0',
                hex: '0x60',
                state: 'tlp-header',
                tooltip: 'Flit Byte 0: TLP0 Type=60h (MWr64 Posted)',
              },
              {
                cellId: 'flit-b236',
                label: 'DLP0',
                hex: '0x50',
                state: 'dlp-control',
                tooltip: 'DLP0: Flit Usage=01b (Payload), PriorPayload=1b, ReplayCmd=00b (Explicit SeqNum)',
              },
              {
                cellId: 'flit-b237',
                label: 'DLP1',
                hex: '0x06',
                state: 'dlp-control',
                tooltip: 'DLP1: Flit Sequence Number[7:0] = 0x06',
              },
              {
                cellId: 'flit-b242',
                label: 'CRC0',
                hex: '0xA9',
                state: 'flit-crc',
                tooltip: '8B Flit CRC protecting TLP Bytes 0..235 and DLP0..5',
              },
              {
                cellId: 'flit-b250',
                label: 'ECC1[0]',
                hex: '0xE3',
                state: 'flit-fec',
                tooltip: '3-way interleaved FEC ECC protecting entire 256B Flit',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '4.2.3.3 & 4.2.3.4.1–4.2.3.4.2',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Flit Usage / ReplayCmd / SeqNum',
                offset: 'DLP0..DLP1 (Bytes 236..237)',
                bits: 'DLP0[7:6], [3:2], {DLP0[1:0],DLP1}',
                value: '01b / 00b / 006h',
                description: 'Payload Flit with Explicit 10-bit Sequence Number (valid range 1..1023; 0 reserved for IDLE Flits).',
              },
              {
                name: '8B Flit CRC + 6B 3-Way FEC',
                offset: 'Bytes 242..255',
                size: '14 B',
                description: '8B CRC covers Bytes 0..241; 3 interleaved ECC groups (mod 3 byte stride) cover all 256B.',
              },
            ],
            notes: 'On Link Layer Replay, DLP bytes are regenerated fresh with current Ack/Nak and FC credits rather than replayed from LLRB.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 4.2.3.3 & 4.2.3.4.1-4.2.3.4.2, pp. 351-361',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3.3 & 4.2.3.4, pp. 351-362',
      },
      {
        id: 'step-flit-pam4-tx',
        title: 'Transmit Byte-Interleaved 64.0 GT/s PAM4 Stream Across Retimers',
        explanation:
          'At 64.0 GT/s (1b/1b encoding), each Flit Byte is transmitted as an 8-bit Symbol interleaved byte-by-byte across active Lanes (x1/x2/x4/x8/x16). Each Symbol is scrambled, Gray-coded onto 2-bit PAM4 UI voltage intervals (S1S0..S7S6), and precoded. Optional Retimer Pseudo Ports equalize per segment transparently to DLL/TL while L0s remains prohibited and L0p dynamic width scaling uses Link Management DLLP (Type 28h).',
        focusEntityId: 'pcie-retimer-phy',
        activeEntityIds: [
          'pcie-phy-flit-64gt',
          'pcie-edsff-connector',
          'pcie-retimer-phy',
          'pcie-switch-domain',
          'host-root-complex',
        ],
        activeLinkIds: [
          'bus-edsff-to-endpoint',
          'bus-retimer-to-edsff',
          'bus-switch-to-retimer',
          'bus-switch-to-phy',
          'bus-rc-to-pcie-switch',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-switch-domain',
            kind: 'MappingTable',
            summary: 'Retimer pseudo-ports forwarding 64.0 GT/s PAM4 Flit stream (L0s disabled)',
            mappingUpdates: [
              {
                entryId: 'sw-retimer-seg',
                status: 'hit',
                meta: '64.0 GT/s PAM4 1b/1b Active | L0p/L1 OK',
              },
            ],
          },
          {
            targetEntityId: 'pcie-retimer-phy',
            kind: 'BitfieldStrip',
            summary: 'Retimer Pseudo Ports locked in 64.0 GT/s Forwarding Mode (TX Precode + 16-tap DFE)',
            bitfieldUpdates: [
              {
                fieldId: 'rt-precode-on',
                valueHex: '0x1',
                valueBin: '1',
                mutated: true,
              },
              {
                fieldId: 'rt-eq-p123',
                valueHex: '0xF',
                valueBin: '1111',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'pcie-edsff-connector',
            kind: 'CellMatrix',
            summary: 'SFF-TA-1002 1C x4 differential lanes streaming 64.0 GT/s PAM4 symbols',
            cellUpdates: [
              {
                cellId: 'edsff-lane-0-1',
                hex: '64GT/s',
                state: 'serdes',
                mutated: true,
              },
              {
                cellId: 'edsff-lane-2-3',
                hex: '64GT/s',
                state: 'serdes',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '4.2.3.1, 4.2.3.2 & 4.3.1',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: '1b/1b PAM4 Symbol Mapping',
                size: '2 bits / UI (4 UI / Symbol)',
                description: 'Transmitted S1S0 -> S3S2 -> S5S4 -> S7S6 with Scrambling, Gray Coding, and Precoding.',
              },
              {
                name: 'Retimer Transparency & L0s Ban',
                description: 'Retimers forward Ordered Sets/Flits between Pseudo Ports and add segment delay to Ack/Nak latency timers.',
              },
            ],
            notes: 'OCP DSSD v2.8 PCI-42 mandates L0p support on PCIe Gen6 devices.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 4.2.3.1 & 4.3.1, pp. 340-350, 565-566; OCP DSSD v2.8 Section 5 PCI-42, p. 215',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3.1 & 4.3.1, pp. 340-350, 565-566',
      },
      {
        id: 'step-flit-rx-fec-crc',
        title: 'RX 3-Way Interleaved FEC Correction & 8B Flit CRC Verification',
        explanation:
          'On the Receive side, the PHY first runs the 3-way interleaved FEC decoder (ECC0, ECC1, ECC2), correcting up to one corrupted byte per ECC group (surviving a 16-bit burst error on a single lane). Next, the Receiver checks the 8-byte Flit CRC over Bytes 0..241. If FEC heals the burst and the 8B CRC matches, the Flit is valid; if post-FEC CRC fails, the Receiver discards the Flit TLP Bytes and schedules a Nak.',
        focusEntityId: 'pcie-phy-flit-64gt',
        activeEntityIds: ['pcie-phy-flit-64gt', 'pcie-data-link-layer'],
        activeLinkIds: ['bus-phy-to-dll'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-phy-flit-64gt',
            kind: 'CellMatrix',
            summary: 'RX 3-way FEC pipeline evaluated over Bytes 0..255 prior to 8B CRC check',
            cellUpdates: [
              {
                cellId: 'flit-b250',
                label: 'ECC1[0]',
                hex: '0xOK',
                state: 'flit-fec',
                tooltip: 'ECC1[0] decoded 1-byte PAM4 burst error on Lane 10 before CRC check',
              },
              {
                cellId: 'flit-b242',
                label: 'CRC0',
                hex: '0xCHK',
                state: 'flit-crc',
                tooltip: '8B Flit CRC verified after FEC correction',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Post-FEC CRC Error -> Nak Replay',
            condition: 'flitErrorBurst == uncorrectable-crc',
            targetStepId: 'step-flit-nak-schedule',
          },
          {
            label: 'CRC Valid -> Ack & Deliver',
            condition: 'flitErrorBurst != uncorrectable-crc',
            targetStepId: 'step-flit-ack-deliver',
          },
        ],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '4.2.3.1 & 4.2.3.3',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'ECC0 / ECC1 / ECC2 Groups',
                offset: 'Flit Bytes 250..255',
                size: '2 B per group',
                description: 'Byte i belongs to group (i mod 3); corrects 1B error per group before 8B CRC check.',
              },
            ],
            notes: 'FEC is applied at all link speeds when operating in Flit Mode for architectural consistency, though required by PAM4 FBER at 64.0 GT/s.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 4.2.3.1 & 4.2.3.3, pp. 341-343, 351-352',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3.1 & 4.2.3.3, pp. 341-343, 351-352',
      },
      {
        id: 'step-flit-nak-schedule',
        title: 'Post-FEC CRC Failure Schedules Nak Flit (Standard or Selective)',
        explanation:
          'When the 8-byte Flit CRC fails after FEC decoding, the Receiver discards the corrupted TLP bytes, keeps NEXT_EXPECTED_RX_FLIT_SEQ_NUM unchanged (0x006), sets TX_ACKNAK_FLIT_SEQ_NUM = 0x005, and sets NAK_SCHEDULED=1b (with NAK_SCHEDULED_TYPE = 1b for Selective Nak or 0b for Standard Nak). Under Selective Nak, subsequent valid Flits are buffered in the RX Retry Buffer.',
        focusEntityId: 'pcie-data-link-layer',
        activeEntityIds: [
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-aer-engine',
        ],
        activeLinkIds: ['bus-phy-to-dll', 'bus-dll-to-tl', 'bus-tl-to-aer'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-data-link-layer',
            kind: 'RingBuffer',
            summary: 'CRC mismatch on Seq 0x006: NAK_SCHEDULED=1b, TX_ACKNAK_FLIT_SEQ_NUM=0x005',
            pointerUpdates: [{ pointerId: 'llrb-replay', index: 5 }],
            slotUpdates: [
              {
                index: 5,
                label: 'Seq 0x006',
                hex: 'Nak Req',
                state: 'error',
                meta: 'Post-FEC CRC fail -> ReplayCmd=10b/11b',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'pcie-phy-flit-64gt',
            kind: 'CellMatrix',
            summary: '8B Flit CRC mismatch flagged at Byte 242',
            cellUpdates: [
              {
                cellId: 'flit-b242',
                label: 'CRC ERR',
                hex: '0xBAD',
                state: 'flit-crc',
                tooltip: 'Post-FEC 8B CRC mismatch triggers Standard/Selective Nak',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Selective Replay (11b)',
            condition: 'replayMode == selective',
            targetStepId: 'step-flit-selective-replay',
          },
          {
            label: 'Standard Replay (10b)',
            condition: 'replayMode == standard',
            targetStepId: 'step-flit-standard-replay',
          },
        ],
        whenTriggerPaths: ['crc-nak-replay'],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '4.2.3.4.2.1.3 & 4.2.3.4.2.1.5',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Replay Command = 10b / 11b',
                offset: 'DLP0[3:2]',
                value: '10b (Standard Nak) / 11b (Selective Nak)',
                description: 'Sent in at least three consecutive Nak Flits (CONSECUTIVE_TX_NAK_FLITS) in Normal Flit Exchange Phase.',
              },
              {
                name: 'NAK_WITHDRAWAL_ALLOWED',
                description: 'Prevents false Nak if the invalid Flit turns out to be a NOP Flit (Prior Flit was Payload = 0b on next Flit).',
              },
            ],
            notes: 'A Receiver may convert a Selective Nak to Standard Nak if the RX Retry Buffer overflows (Nak Schedule 4/5/7).',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 4.2.3.4.2.1.3-4.2.3.4.2.1.5, pp. 365-377',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3.4.2.1.5, pp. 371-377',
      },
      {
        id: 'step-flit-selective-replay',
        title: 'Selective Replay (11b): Re-Send Single Flit N+1 from TX LLRB',
        explanation:
          'Upon receiving Selective Nak Flit with Sequence Number N=0x005, the Transmitter sets REPLAY_SCHEDULED=1b, REPLAY_SCHEDULED_TYPE=SELECTIVE_REPLAY, TX_REPLAY_FLIT_SEQ_NUM=0x006, and starts the Nak Ignore Window (<=300 ns). It transmits three consecutive Explicit Sequence Number Flits replaying only Flit 0x006 from the TX LLRB with freshly generated DLP bytes and increments FLIT_REPLAY_NUM.',
        focusEntityId: 'pcie-data-link-layer',
        activeEntityIds: ['pcie-data-link-layer', 'pcie-phy-flit-64gt'],
        activeLinkIds: ['bus-phy-to-dll'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-data-link-layer',
            kind: 'RingBuffer',
            summary: 'Selective Replay active for single Flit Seq 0x006 (FLIT_REPLAY_NUM += 1)',
            pointerUpdates: [{ pointerId: 'llrb-replay', index: 5 }],
            slotUpdates: [
              {
                index: 5,
                label: 'Seq 0x006',
                hex: 'Replaying',
                state: 'active',
                meta: 'Selective Replay (11b) single-Flit resend',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['crc-nak-replay'],
        whenParams: { replayMode: 'selective' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '4.2.3.4.2.1.6 (Rule 1) & 4.2.3.4.2.1.7 (Rule 1)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Selective Replay',
                description: 'Replays only the TX Retry Buffer entry matching TX_REPLAY_FLIT_SEQ_NUM (N+1) without flushing valid later Flits.',
              },
              {
                name: 'Nak Ignore Window',
                value: 'min(AckNak_Latency + max SKP + 2 Flits, 300 ns)',
                description: 'Suppresses duplicate Naks already in flight while replay takes effect.',
              },
            ],
            notes: 'Reduces bandwidth penalty at 64.0 GT/s compared to replaying the entire unacknowledged window.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 4.2.3.4.2.1.6-4.2.3.4.2.1.7, pp. 363, 366, 379-380',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3.4.2.1.6-4.2.3.4.2.1.7, pp. 379-380',
      },
      {
        id: 'step-flit-standard-replay',
        title: 'Standard Replay (10b): Re-Send All Unacked Flits & Rollover Guard',
        explanation:
          'Upon Standard Nak (or REPLAY_TIMEOUT_FLIT_COUNT >= 1500), the Transmitter sets REPLAY_SCHEDULED_TYPE=STANDARD_REPLAY and replays all unacknowledged Flits from TX_REPLAY_FLIT_SEQ_NUM onward. At 64.0 GT/s, FLIT_REPLAY_NUM increments by 1 (by 2 at <=32.0 GT/s); if FLIT_REPLAY_NUM reaches 111b (7 retries without forward progress), it rolls over, logs AER REPLAY_NUM Rollover (bit 8), and enters LTSSM Recovery.',
        focusEntityId: 'pcie-data-link-layer',
        activeEntityIds: [
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-aer-engine',
        ],
        activeLinkIds: ['bus-phy-to-dll', 'bus-dll-to-tl', 'bus-tl-to-aer'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-data-link-layer',
            kind: 'RingBuffer',
            summary: 'Standard Replay of all unacked Flits from ACKD_FLIT_SEQ_NUM+1 (Slot 2..5)',
            pointerUpdates: [{ pointerId: 'llrb-replay', index: 2 }],
            slotUpdates: [
              {
                index: 2,
                label: 'Seq 0x003',
                hex: 'Replaying',
                state: 'active',
                meta: 'Standard Replay start (ACKD+1)',
                mutated: true,
              },
              {
                index: 5,
                label: 'Seq 0x006',
                hex: 'Replaying',
                state: 'queued',
                meta: 'Queued behind Seq 0x003..0x005',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['crc-nak-replay'],
        whenParams: { replayMode: 'standard' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '4.2.3.4.2.1.6 (Rule 0/1) & 4.2.3.4.2.1.7 (Rule 0/2)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'REPLAY_TIMEOUT_FLIT_COUNT',
                bits: '10:0',
                value: '>= 1500 Flits',
                description: 'Triggers Standard Replay and logs AER Replay Timer Timeout (bit 12) when exceeded.',
              },
              {
                name: 'FLIT_REPLAY_NUM Rollover',
                bits: '2:0',
                value: '111b @ 64.0 GT/s (>=110b @ <=32.0 GT/s)',
                description: 'Logs AER REPLAY_NUM Rollover (bit 8) and forces Port into LTSSM Recovery.',
              },
            ],
            notes: 'Standard Replay also triggers if RX Retry Buffer overflows during Selective Nak.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 4.2.3.4.2.1.6-4.2.3.4.2.1.7, pp. 378-381',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3.4.2.1.6-4.2.3.4.2.1.7, pp. 378-381',
      },
      {
        id: 'step-flit-ack-deliver',
        title: 'Ack Flit (01b) Retires TX LLRB & Transaction Layer Delivers TLP',
        explanation:
          'Once the Receiver validates Flit 0x006 (either directly or after replay), it schedules an Ack Flit (DLP0[3:2]=01b, Sequence Number 0x006) which advances ACKD_FLIT_SEQ_NUM and frees the TX LLRB slots. The RX Transaction Layer checks Flit_Marker (DLP2[31]=1b, Flit_Status) to confirm the TLP is neither Nullified (10b) nor Poisoned (11b) and delivers the MWr64/MRd64 TLP to the NVMe Controller.',
        focusEntityId: 'pcie-data-link-layer',
        activeEntityIds: [
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
        ],
        activeLinkIds: ['bus-dll-to-tl', 'bus-pcie-tl-to-bar0'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-data-link-layer',
            kind: 'RingBuffer',
            summary: 'Ack Flit 0x006 processed: ACKD_FLIT_SEQ_NUM=5, TX LLRB slots retired',
            pointerUpdates: [
              { pointerId: 'llrb-acked', index: 5 },
              { pointerId: 'llrb-replay', index: 6 },
            ],
            slotUpdates: [
              {
                index: 2,
                label: 'Seq 0x003',
                hex: 'Acked',
                state: 'completed',
                meta: 'Retired by Ack 0x006',
              },
              {
                index: 3,
                label: 'Seq 0x004',
                hex: 'Acked',
                state: 'completed',
                meta: 'Retired by Ack 0x006',
              },
              {
                index: 4,
                label: 'Seq 0x005',
                hex: 'Acked',
                state: 'completed',
                meta: 'Retired by Ack 0x006',
              },
              {
                index: 5,
                label: 'Seq 0x006',
                hex: 'Acked',
                state: 'completed',
                meta: 'Ack Flit (01b) received; TLP delivered',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '4.2.3.4.2 Table 4-19 & 4.2.3.4.2.1.4',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Ack Flit (Replay Command 01b)',
                offset: 'DLP0[3:2]',
                value: '01b',
                description: 'Acknowledges all transmitted Payload Flits up through Sequence Number 0x006 and clears FLIT_REPLAY_NUM.',
              },
              {
                name: 'Flit_Marker (Flit_Status)',
                offset: 'DLP2[31:29]',
                value: 'Bit[31]=1b, Status[30:29]=00b',
                description: '00b=Valid, 10b=Last TLP Nullified (replaces EDB; release credits), 11b=Last TLP Poisoned.',
              },
            ],
            notes: 'Nullified TLPs are discarded by RX Transaction Layer with Flow Control credits released immediately.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 4.2.3.4.2 Table 4-19, pp. 361-362, 371-372',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 4.2.3.4.2, pp. 360-362, 371-372',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 2.2.1.2, 2.6.1, 4.2.3.1–4.2.3.4, pp. 122-131, 236-237, 340-381; PCI Express Technology (MindShare), Ch. 10',
  },

  {
    id: 'flow-pcie-aer-error-escalation',
    title: 'PCIe AER Error Detection, Logging & Root Port Escalation',
    domain: 'pcie-interconnect',
    summary:
      'Correctable vs Uncorrectable Non-Fatal/Fatal AER capture, OCP C0h error counter increment, and recovery',
    triggerPaths: ['correctable-aer', 'advisory-nonfatal-aer', 'fatal-aer-escalation'],
    parameters: [
      {
        id: 'errorSeverity',
        label: 'Error Class',
        type: 'enum',
        defaultValue: 'advisory-nonfatal',
        options: [
          {
            value: 'correctable',
            label: 'Correctable',
            description: 'Link/PHY recoverable errors (Bad TLP/DLLP, Receiver Error, Replay Timeout/Rollover)',
          },
          {
            value: 'advisory-nonfatal',
            label: 'Advisory Non-Fatal',
            description: 'Non-Fatal TLP errors (Poisoned TLP, UR, CA, CTO) eligible for Role-Based ERR_COR',
          },
          {
            value: 'fatal',
            label: 'Uncorrectable Fatal',
            description: 'Fatal link/protocol errors (Malformed TLP, FC Protocol, DLP, IDE Check Failed)',
          },
        ],
      },
      {
        id: 'flitModeAer',
        label: 'AER v3 Flit 14DW Log',
        type: 'boolean',
        defaultValue: true,
      },
      {
        id: 'rberEnabled',
        label: 'Role-Based Error Rpt',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    steps: [
      {
        id: 'step-aer-fault-detect',
        title: 'Detect Link/Transaction Fault & Suppress Error Pollution',
        explanation:
          'When an error occurs on a PCIe packet, lower protocol layers suppress upper-layer duplicate reporting to avoid error pollution (a Physical Layer Receiver Error prevents DLL/TL reporting for that packet). Within the Transaction Layer, at most one error is logged per received TLP using strict precedence: Uncorrectable Internal > Receiver Overflow > Malformed TLP > IDE Check Failed > ECRC > ACS Violation > UR/CA/UC > Poisoned TLP.',
        focusEntityId: 'pcie-transaction-layer',
        activeEntityIds: [
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-aer-engine',
        ],
        activeLinkIds: ['bus-phy-to-dll', 'bus-dll-to-tl', 'bus-tl-to-aer'],
        stateVisualPatches: [],
        branches: [
          {
            label: 'Correctable Error Path',
            condition: 'errorSeverity == correctable',
            targetStepId: 'step-aer-correctable-capture',
          },
          {
            label: 'Advisory Non-Fatal Path',
            condition: 'errorSeverity == advisory-nonfatal',
            targetStepId: 'step-aer-uncorrectable-capture',
          },
          {
            label: 'Uncorrectable Fatal Path',
            condition: 'errorSeverity == fatal',
            targetStepId: 'step-aer-fatal-capture',
          },
        ],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '6.2.3.2.3 Error Pollution',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Transaction Layer Error Precedence',
                description: 'UIE > Receiver Overflow > Malformed TLP > IDE Check Failed > ECRC > ACS > UR/CA/UC > PCRC > Poisoned TLP; CTO is asynchronous.',
              },
            ],
            notes: 'Corrected Internal Errors are reported independently because their effect is masked by hardware.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 6.2.3.2.3, pp. 673-674',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.2.3.2.3, pp. 673-674',
      },
      {
        id: 'step-aer-correctable-capture',
        title: 'Latch Correctable Error Status (AERCAP+10h) & Check Mask (+14h)',
        explanation:
          'Hardware sets the sticky RW1CS bit in AER Correctable Error Status (AERCAP+10h): Receiver Error [0], Bad TLP [6], Bad DLLP [7], REPLAY_NUM Rollover [8], Replay Timer Timeout [12], or Advisory Non-Fatal [13]. If unmasked in AERCEM (+14h) and PXDC.CERE=1b, the Function schedules an ERR_COR Message.',
        focusEntityId: 'pcie-aer-engine',
        activeEntityIds: ['pcie-data-link-layer', 'pcie-transaction-layer', 'pcie-aer-engine'],
        activeLinkIds: ['bus-dll-to-tl', 'bus-tl-to-aer'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-data-link-layer',
            kind: 'RingBuffer',
            summary: 'Correctable Bad TLP / Replay Event detected at Data Link Layer',
            slotUpdates: [
              {
                index: 3,
                label: 'Seq 0x004',
                hex: 'Bad TLP',
                state: 'error',
                meta: 'AERCES[6] BTS=1b (Corrected by Replay)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { errorSeverity: 'correctable' },
        specOverlays: [
          {
            specName: 'NVM Express over PCIe Transport Specification, Revision 1.4',
            sectionRef: '3.8.6.5 & 3.8.6.6 (AERCES / AERCEM)',
            requirementLevel: 'recommended',
            fieldsOrRegisters: [
              {
                name: 'AERCES (Correctable Error Status)',
                offset: 'AERCAP + 10h',
                bits: '15:0',
                access: 'RWC (Sticky)',
                description: 'RES[0], BTS[6], BDS[7], RRS[8], RTS[12], ANFES[13], CIES[14], HLOS[15].',
              },
              {
                name: 'AERCEM (Correctable Error Mask)',
                offset: 'AERCAP + 14h',
                bits: '15:0',
                access: 'RW (Sticky)',
                description: 'Default 1b on ANFEM[13], CIEM[14], HLOM[15]; 0b on link errors.',
              },
            ],
            notes: 'AER status, mask, and severity registers are sticky and survive Hot Reset and FLR.',
            sourceCitation:
              'NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.8.6.5-3.8.6.6, pp. 33-34; PCI Express Base Specification, Revision 6.0, Section 7.8.4.5-7.8.4.6, pp. 1118-1120',
          },
        ],
        sourceCitation:
          'NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.8.6.5-3.8.6.6, pp. 33-34',
      },
      {
        id: 'step-aer-uncorrectable-capture',
        title: 'Latch Uncorrectable Error Status (AERCAP+04h) — Poisoned TLP / CTO',
        explanation:
          'An uncorrectable Non-Fatal fault (such as Poisoned TLP Received PTS[12] with EP=1b/Flit_Status=11b, Completion Timeout CTS[14], or Unsupported Request URES[20]) latches its sticky RW1CS status bit in AER Uncorrectable Error Status (AERCAP+04h). For SR-IOV devices, non-Function-specific link/header errors are logged only in the PF (VFROZ on VFs).',
        focusEntityId: 'pcie-aer-engine',
        activeEntityIds: ['pcie-transaction-layer', 'pcie-aer-engine'],
        activeLinkIds: ['bus-tl-to-aer'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-aer-engine',
            kind: 'BitfieldStrip',
            summary: 'AERUCES[12] PTS (Poisoned TLP) and AERUCES[14] CTS evaluated',
            bitfieldUpdates: [
              {
                fieldId: 'aer-pts',
                valueHex: '0x1',
                valueBin: '1',
                description: 'PTS[12]=1b: Poisoned TLP Received (default Non-Fatal severity)',
              },
            ],
          },
        ],
        branches: [],
        whenParams: { errorSeverity: 'advisory-nonfatal' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '7.8.4.2 & 7.8.4.3',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'AERUCES (Uncorrectable Error Status)',
                offset: 'AERCAP + 04h',
                bits: '31:0',
                access: 'RW1CS',
                description: 'PTS[12], CTS[14], CAS[15], UCS[16], ECRCES[19], URES[20], ACSVS[21].',
              },
            ],
            notes: 'NVMe PCIe Transport 1.4 (§3.8.5) specifies NVMe controllers should return NVMe CQE command error status rather than poisoning Read Completion TLPs.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 7.8.4.2-7.8.4.3, pp. 1112-1114; NVMe over PCIe Transport 1.4, Section 3.8.5, p. 26',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 7.8.4.2, pp. 1112-1114',
      },
      {
        id: 'step-aer-fatal-capture',
        title: 'Latch Fatal Uncorrectable Error (AERCAP+04h & Severity +0Ch)',
        explanation:
          'A Fatal error (such as Malformed TLP MTS[18], Data Link Protocol DLPES[4], Flow Control Protocol FCPES[13], Receiver Overflow ROS[17], or IDE Check Failed[28]) has its corresponding bit Set in Uncorrectable Error Severity (AERCAP+0Ch). Fatal errors cannot be downgraded to Advisory Non-Fatal and force ERR_FATAL escalation when PXDC.FERE=1b or CMD.SEE=1b.',
        focusEntityId: 'pcie-aer-engine',
        activeEntityIds: ['pcie-transaction-layer', 'pcie-aer-engine'],
        activeLinkIds: ['bus-tl-to-aer'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-aer-engine',
            kind: 'BitfieldStrip',
            summary: 'AERUCES[18] MTS (Malformed TLP) latched with Fatal severity (AERUESV[18]=1b)',
            bitfieldUpdates: [
              {
                fieldId: 'aer-mts',
                valueHex: '0x1',
                valueBin: '1',
                description: 'MTS[18]=1b: Malformed TLP Status (default Fatal severity in AERUESV)',
              },
            ],
          },
        ],
        branches: [],
        whenParams: { errorSeverity: 'fatal' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '6.2.3.2.1 & 7.8.4.2–7.8.4.4',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Uncorrectable Error Severity Register',
                offset: 'AERCAP + 0Ch',
                bits: '31:0',
                access: 'RWS',
                description: 'Default 1b (Fatal) for DLPES[4], SDES[5], FCPES[13], ROS[17], MTS[18], UIES[22], IDE Check Failed[28].',
              },
            ],
            notes: 'Software can escalate normally Non-Fatal bits (e.g. CTS[14], PTS[12]) to Fatal by setting their Severity bit to 1b.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 6.2.3.2.1 & 7.8.4.4, pp. 673, 1113-1117',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.2.3.2.1 & 7.8.4.4, pp. 673, 1113-1117',
      },
      {
        id: 'step-aer-header-log-capture',
        title: 'Capture First Error Pointer & Flit 14-DW Header Log (+18h..5Ch)',
        explanation:
          'If the uncorrectable error is unmasked in AERUEM (+08h), hardware records its bit position in sticky AERCC.First Error Pointer ([4:0] at AERCAP+18h) and latches the offending TLP header into AERHL (+1Ch). Under AER Capability Version 3h in Flit Mode, AERCC indicates Logged TLP was Flit Mode and Header Log Size, extending Header Log up to 14 DWs (+1Ch..5Ch) to capture Flit Base Header + OHC-A/B/C/E.',
        focusEntityId: 'pcie-aer-engine',
        activeEntityIds: ['pcie-aer-engine', 'pcie-transaction-layer', 'pcie-config-space'],
        activeLinkIds: ['bus-tl-to-aer', 'bus-tl-to-config'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-config-space',
            kind: 'MappingTable',
            summary: 'AER Extended Cap (0001h Ver 3h) Header Log DW1..14 populated',
            mappingUpdates: [
              {
                entryId: 'cfg-ext-aer',
                status: 'hit',
                meta: 'Ver=3h | FEP Valid | Flit Header Log Latched',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '7.8.4.7 & 7.8.4.8',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'AERCC (Capabilities & Control)',
                offset: 'AERCAP + 18h',
                bits: '4:0, 17:13, 18, 23:19',
                description: 'First Error Pointer [4:0], Header Log Size [17:13], Logged TLP was Flit Mode [18], Logged TLP Size [23:19].',
              },
              {
                name: 'Header Log Register (DW1..14)',
                offset: 'AERCAP + 1Ch..5Ch',
                size: 'Up to 14 DW (56 B)',
                access: 'ROS',
                description: 'Sticky capture of offending TLP header + OHC in Flit Mode (replaces Non-Flit TLP Prefix Log at +38h).',
              },
            ],
            notes: 'Software parses Type and OHC fields in DW1 to decode Flit Header Log layout.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 7.8.4.7-7.8.4.8, pp. 1109, 1121-1123, 1127',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 7.8.4.7-7.8.4.8, pp. 1121-1123, 1127',
      },
      {
        id: 'step-aer-rber-role-check',
        title: 'Evaluate Role-Based Error Reporting (PXDCAP.RER=1b) & Advisory Case',
        explanation:
          'NVMe over PCIe Transport 1.4 mandates Role-Based Error Reporting (PXDCAP.RER=1b at PXCAP+04h[15]). When an intermediate Switch receives a Poisoned TLP or a Completer returns a UR/CA Completion for a Non-Posted request, it is not the ultimate agent to determine recovery; if severity is Non-Fatal, it converts the event to Advisory Non-Fatal (AERCES[13]=1b) and sends ERR_COR (if ANFEM[13]=0b) instead of ERR_NONFATAL.',
        focusEntityId: 'nvme-pcie-config-space',
        activeEntityIds: [
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-aer-engine',
          'pcie-config-space',
          'nvme-pcie-config-space',
        ],
        activeLinkIds: [
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-tl-to-aer',
          'bus-tl-to-config',
          'bus-pcie-cfg-to-nvme-cfg',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-pcie-config-space',
            kind: 'BitfieldStrip',
            summary: 'PXDCAP.RER=1b active; PCI STS[14] SSE updated if Fatal/System Error signaled',
            bitfieldUpdates: [
              {
                fieldId: 'cfg-sts-sse',
                valueHex: '0x1',
                valueBin: '1',
                description: 'STS[14]: Signaled System Error when unmasked Fatal/Non-Fatal Msg emitted with CMD.SEE=1b',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '6.2.3.2.4 Advisory Non-Fatal Error Cases',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'PXDCAP.RER (Role-Based Error Reporting)',
                offset: 'PXCAP + 04h',
                bits: '15',
                value: '1b (Mandatory in NVMe PCIe)',
                description: 'Routes non-ultimate Non-Fatal errors to ERR_COR (ANFES[13]) unless escalated to Fatal in Severity register.',
              },
            ],
            notes: 'Prevents Switches from triggering OS Non-Fatal disruption during normal PCI configuration probing (UR) or intermediate poisoned TLP forwarding.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 6.2.3.2.4, pp. 672-675; NVMe over PCIe Transport 1.4, Section 3.8.5.3, p. 27; PCI Express Technology (MindShare), Ch. 15, pp. 729-731',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.2.3.2.4, pp. 672-675; NVMe over PCIe Transport 1.4, Section 3.8.5.3, p. 27',
      },
      {
        id: 'step-aer-root-port-escalation',
        title: 'Escalate ERR_COR / ERR_NONFATAL / ERR_FATAL Msg to Root Port',
        explanation:
          'Enabled by Device Control (PXDC bits [2:0] CERE/NFERE/FERE) or Command.SERR# Enable, the Endpoint or Switch transmits an implicit-routed ERR_COR, ERR_NONFATAL, or ERR_FATAL Message TLP upstream to the Root Port. The Root Port latches Root Error Status (AERCAP+30h), captures the Requester BDF in Error Source Identification (+34h), and fires the Advanced Error Interrupt MSI-X vector when Root Error Command (+2Ch) enables are set.',
        focusEntityId: 'host-root-complex',
        activeEntityIds: [
          'pcie-msix-table',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'host-root-complex',
          'rc-root-ports',
          'host-dma-engine',
          'host-cpu-core',
        ],
        activeLinkIds: [
          'bus-tl-to-msix',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-cpu-irq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-msix-table',
            kind: 'MappingTable',
            summary: 'Root Port / Endpoint AER interrupt dispatched on MSI-X Management Vector 4',
            mappingUpdates: [
              {
                entryId: 'msix-vec-doe',
                status: 'hit',
                meta: 'AER Root Error Interrupt Fired (Vec 4)',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '6.2.3.2 & 7.8.4.9–7.8.4.11',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Root Error Command / Status',
                offset: 'Root Port AERCAP + 2Ch / 30h',
                bits: '2:0 / 8:0, 31:27',
                description: 'Enables AER interrupts; tracks ERR_COR [0], ERR_FATAL/NONFATAL [2], First Uncorr Fatal [4], Non-Fatal [5], Fatal [6].',
              },
              {
                name: 'Error Source Identification',
                offset: 'Root Port AERCAP + 34h',
                bits: '31:16 / 15:0',
                description: 'Records Requester ID (BDF) of first ERR_COR [15:0] and first ERR_FATAL/NONFATAL [31:16].',
              },
            ],
            notes: 'Multiple errors of the same severity from the same Requester ID may be merged into one Message.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 6.2.3.2 & 7.8.4.9-7.8.4.11, pp. 672, 1123-1126',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.2.3.2 & 7.8.4.9-7.8.4.11, pp. 672, 1123-1126',
      },
      {
        id: 'step-aer-ocp-c0h-recovery',
        title: 'Increment OCP Log C0h PCIERR Counters & Execute Recovery',
        explanation:
          'While CC.EN=1b, OCP Datacenter NVMe SSDs individually log PCIERR-1..10 (Uncorrectable AER bits -> SMART-53 Bytes 373:366) and PCIERR-11..16 (Correctable AER bits -> SMART-14 Bytes 111:104) in Extended SMART Log C0h (cleared via Features C3h/CDh). OS AER recovery clears sticky RW1CS bits in AERUCES/AERCES; for Fatal link/protocol errors, the Root Port/OS executes Secondary Bus Reset (Hot Reset) or Function Level Reset (FLR) while sticky AER logs remain intact.',
        focusEntityId: 'ocp-smart-extended-c0',
        activeEntityIds: [
          'pcie-aer-engine',
          'pcie-transaction-layer',
          'pcie-config-space',
          'nvme-pcie-config-space',
          'nvme-controller',
          'ocp-smart-extended-c0',
        ],
        activeLinkIds: [
          'bus-tl-to-aer',
          'bus-tl-to-config',
          'bus-pcie-cfg-to-nvme-cfg',
          'bus-nvme-cfg-to-ctrl',
          'bus-ctrl-to-smart-c0',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'SMART-14 (PCIe Corr) / SMART-53 (PCIe Uncorr) incremented in Log Page C0h',
            mappingUpdates: [
              {
                entryId: 'c0-therm-pcie',
                targetValue: 'PCIe Corr/Uncorr Counters Updated (PCIERR-1..16)',
                targetHex: 'SMART-14/53',
                meta: 'CC.EN=1b active | Clear via Feat C3h/CDh',
                status: 'remapped',
              },
            ],
          },
          {
            targetEntityId: 'pcie-aer-engine',
            kind: 'BitfieldStrip',
            summary: 'AER RW1CS status bits cleared by host software after diagnostic capture',
            bitfieldUpdates: [
              {
                fieldId: 'aer-pts',
                valueHex: '0x0',
                valueBin: '0',
                description: 'RW1CS cleared by host AER service routine',
              },
              {
                fieldId: 'aer-mts',
                valueHex: '0x0',
                valueBin: '0',
                description: 'RW1CS cleared after Fatal Link/FLR recovery',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification v2.8',
            sectionRef: '4.8.6 (SMART-14/53) & 5.2 (PCIERR-1..16)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SMART-14 & SMART-53 (Log C0h)',
                offset: 'Bytes 111:104 & 373:366',
                size: '8 B + 8 B',
                description: 'Aggregated PCIe Correctable (PCIERR-11..16) and Uncorrectable (PCIERR-1..10) error counts; active only when CC.EN=1b.',
              },
            ],
            notes: 'Individual per-cause counters are tracked alongside aggregated SMART-14/SMART-53 and Telemetry STATI-120..133.',
            sourceCitation:
              'OCP Datacenter NVMe SSD Specification v2.8, Section 4.8.6 & 5.2, pp. 34, 40, 215-216',
          },
        ],
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8, Section 4.8.6 & 5.2, pp. 34, 40, 215-216; NVMe over PCIe Transport 1.4, Section 3.8.6, pp. 31-34',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 6.2 & 7.8.4, pp. 672-676, 1109-1127; NVMe over PCIe Transport 1.4, Section 3.7 & 3.8.6, pp. 16, 31-34; OCP DSSD v2.8 Section 5.2, pp. 215-216',
  },

  {
    id: 'flow-pcie-sriov-vf-assignment',
    title: 'PCIe SR-IOV PF/VF Provisioning & Function Level Reset',
    domain: 'pcie-interconnect',
    summary:
      'Enabling Virtual Functions, BAR/MSI-X partitioning, IOMMU PASID binding, and isolated VF FLR',
    triggerPaths: ['vf-provisioning', 'iommu-pasid-dma', 'vf-flr-reset'],
    parameters: [
      {
        id: 'ariEnabled',
        label: 'ARI Capable Hierarchy',
        type: 'boolean',
        defaultValue: true,
      },
      {
        id: 'pasidAtsMode',
        label: 'IOMMU PASID + ATS',
        type: 'enum',
        defaultValue: 'pasid-ats',
        options: [
          {
            value: 'pasid-ats',
            label: 'PASID + ATS (OHC-A1)',
            description: '20-bit PASID in Flit OHC-A1 with ATS Address Translation Requests and ATC caching',
          },
          {
            value: 'iova-only',
            label: 'IOVA Untranslated',
            description: 'Standard Requester BDF IOVA->HPA translation in IOMMU without PASID prefix',
          },
        ],
      },
      {
        id: 'resetScope',
        label: 'Reset Target',
        type: 'enum',
        defaultValue: 'vf-flr',
        options: [
          {
            value: 'vf-flr',
            label: 'Isolated VF FLR',
            description: 'Resets target VF internal NVMe/PCIe state while preserving VFBARn, VF MSE, and sibling VFs',
          },
          {
            value: 'pf-flr',
            label: 'PF FLR (Destroys VFs)',
            description: 'Resets PF and clears SR-IOV VF Enable, destroying all associated VFs',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'step-sriov-discover-cap',
        title: 'Discover SR-IOV Extended Cap (0010h) & ARI Capabilities on PF0',
        explanation:
          'During PCIe enumeration, system software (SR-PCIM) reads the Physical Function Type 0 Configuration Space via CfgRd0 TLPs and locates the SR-IOV Extended Capability (ID 0010h, Ver 1h). It inspects TotalVFs (+0Eh), InitialVFs (+0Ch), Function Dependency Link (+12h), Supported Page Sizes (+1Ch), and verifies whether ARI Forwarding is active on the upstream Root Port / Switch DSP.',
        focusEntityId: 'pcie-config-space',
        activeEntityIds: [
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-config-space',
          'pcie-endpoint-interface',
        ],
        activeLinkIds: [
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-tl-to-config',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-config-space',
            kind: 'MappingTable',
            summary: 'Enumerated SR-IOV Extended Capability (0010h) on PF0',
            mappingUpdates: [
              {
                entryId: 'cfg-ext-sriov',
                status: 'hit',
                meta: 'TotalVFs=16 | InitialVFs=16 | ARI Capable',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '9.2.1 & 9.3.3.1–9.3.3.8',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'SR-IOV Extended Capability Header',
                offset: '00h',
                bits: '19:16 / 15:0',
                value: 'Ver=1h / ID=0010h',
                access: 'RO',
                description: 'Must only appear in Type 0 Headers (PFs), never in Type 1 Headers.',
              },
              {
                name: 'TotalVFs / InitialVFs / Fcn Dep Link',
                offset: '0Eh / 0Ch / 12h',
                access: 'HwInit / RO',
                description: 'Declares max/initial VFs per PF and cross-PF assignment dependencies.',
              },
            ],
            notes: 'Reading First VF Offset (+14h) and VF Stride (+16h) after programming NumVFs and ARI determines whether VFs span additional Bus Numbers.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 9.2.1 & 9.3.3, pp. 1445-1461',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 9.2.1 & 9.3.3, pp. 1445-1461',
      },
      {
        id: 'step-sriov-program-vfbar',
        title: 'Program System Page Size, VF BAR0..5, NumVFs & ARI Hierarchy',
        explanation:
          'While VF Enable (SR-IOV Control[0]) is Clear, software sets ARI Capable Hierarchy (bit 4 on lowest-numbered PF), writes System Page Size (+20h), probes and assigns 64-bit VF BAR0/BAR1 (+24h/+28h) for VF NVMe Controller Properties, writes NumVFs (+10h <= TotalVFs), and sets VF MSE (bit 3). Each VFv BARb base is computed automatically as VFBARb + (v - 1) * aperture_size.',
        focusEntityId: 'pcie-endpoint-interface',
        activeEntityIds: [
          'pcie-config-space',
          'pcie-endpoint-interface',
          'nvme-bar0-registers',
        ],
        activeLinkIds: ['bus-tl-to-config', 'bus-pcie-tl-to-bar0'],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-endpoint-interface',
            kind: 'BitfieldStrip',
            summary: 'VF BARs & NumVFs programmed with VF Enable=0, VF MSE=1, ARI=1',
            bitfieldUpdates: [
              {
                fieldId: 'ep-sriov-vfe',
                valueHex: '0x0',
                valueBin: '0',
                description: 'VF Enable=0b while NumVFs, System Page Size, and VFBAR0..5 are programmed',
              },
              {
                fieldId: 'ep-sriov-mse',
                valueHex: '0x1',
                valueBin: '1',
                description: 'VF MSE=1b arms memory decoding once VF Enable is asserted',
              },
              {
                fieldId: 'ep-sriov-ari',
                valueHex: '0x1',
                valueBin: '1',
                description: 'ARI Capable Hierarchy=1b places VFs in Function Numbers 8..255 on captured Bus',
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '9.2.1.1.1 & 9.3.3.3.4–9.3.3.14',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'VF BARb Aperture Formula',
                offset: 'SR-IOV + 24h..38h',
                description: 'BARb VFv starting address = VFBARb + (v - 1) * (VFBARb aperture size); VFs forbid I/O Space.',
              },
              {
                name: 'NumVFs & ARI Capable Hierarchy',
                offset: '+10h & +08h[4]',
                description: 'Changing NumVFs or ARI Capable Hierarchy is undefined if VF Enable is Set.',
              },
            ],
            notes: 'Switch Secondary/Subordinate Bus Numbers must cover any extra Bus Numbers implied by First VF Offset + (NumVFs - 1) * VF Stride.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 9.2.1.1.1 & 9.3.3.3, pp. 1445-1448, 1454-1461',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 9.2.1.1.1 & 9.3.3.3, pp. 1445-1448, 1454-1461',
      },
      {
        id: 'step-sriov-enable-vfs',
        title: 'Set VF Enable (08h[0]=1b) & Partition VF MSI-X Vector Tables',
        explanation:
          'Setting VF Enable=1b instantiates VF1..VFn in D0uninitialized state across the PCIe fabric (with optional 14-Bit Tag Requester Enable at bit 6). Each VF exposes its own Type 0-like Configuration Space, NVMe BAR0/BAR1 aperture, and isolated MSI-X Table/PBA (VFs shall not implement INTx). Hypervisor assigns VF1 (BDF 03:01.0) to a Guest System Image (SI).',
        focusEntityId: 'pcie-sriov-vf-array',
        activeEntityIds: [
          'virt-kvm-hypervisor',
          'virt-qemu-vmm',
          'host-kernel-vfio',
          'pcie-endpoint-interface',
          'pcie-sriov-vf-array',
          'nvme-controller',
          'nvme-io-cq',
          'nvme-msix-coalescing',
          'pcie-msix-table',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
        ],
        activeLinkIds: [
          'bus-kvm-to-qemu-vmm',
          'bus-qemu-to-vfio',
          'bus-vfio-to-sriov-vf',
          'bus-endpoint-to-sriov',
          'bus-sriov-to-nvme-ctrl',
          'bus-ctrl-to-iocq',
          'bus-iocq-to-coalescing',
          'bus-coalescing-to-msix',
          'bus-tl-to-msix',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-endpoint-interface',
            kind: 'BitfieldStrip',
            summary: 'VF Enable=1b instantiates VFs in PCIe fabric with 14-bit Tag Requester enabled',
            bitfieldUpdates: [
              {
                fieldId: 'ep-sriov-vfe',
                valueHex: '0x1',
                valueBin: '1',
                description: 'SR-IOV Control[0] VF Enable=1b: VFs respond to Cfg/MMIO and issue DMA TLPs',
              },
              {
                fieldId: 'ep-vf-14btag',
                valueHex: '0x1',
                valueBin: '1',
                description: 'SR-IOV Control[6] VF 14-Bit Tag Requester Enable=1b',
              },
            ],
          },
          {
            targetEntityId: 'pcie-sriov-vf-array',
            kind: 'MappingTable',
            summary: 'VF1 (ARI 03:00.1) Secondary Controller CNTLID 0011h brought Online with 16 VQs / 16 VIs',
            mappingUpdates: [
              {
                entryId: 'sriov-vf1',
                status: 'hit',
                meta: '16 VQs / 16 VIs · Online (Assigned to Guest)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'pcie-msix-table',
            kind: 'MappingTable',
            summary: 'Dedicated VF1 MSI-X Table entry mapped to Guest vCPU APIC',
            mappingUpdates: [
              {
                entryId: 'msix-vec-1',
                targetValue: '0xFEE0_1000 | Data 0x4032 (VF1 CQ1)',
                meta: 'VF1 Isolated MSI-X BAR Page | Unmasked',
                status: 'remapped',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'PASID + ATS DMA Path',
            condition: 'pasidAtsMode == pasid-ats',
            targetStepId: 'step-sriov-iommu-pasid-ats',
          },
          {
            label: 'Untranslated IOVA Path',
            condition: 'pasidAtsMode == iova-only',
            targetStepId: 'step-sriov-iommu-iova-only',
          },
        ],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '9.2.1.4 & 9.3.3.3.1 & 9.3.3.3.7',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'VF Enable (Offset 08h[0])',
                offset: 'SR-IOV + 08h',
                bits: '0',
                value: '1b',
                description: 'Makes VFn,1..VFn,m (m = min(InitialVFs, NumVFs)) visible on PCIe.',
              },
              {
                name: 'VF MSI-X Isolation',
                description: 'VFs shall not implement INTx; MSI-X Table/PBA must align on isolated MMIO ranges.',
              },
            ],
            notes: 'VF 10-Bit and 14-Bit Tag Requester Enable bits (08h[5], 08h[6]) are mutually exclusive.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 9.2.1.4 & 9.3.3.3, pp. 1449, 1454-1457',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 9.2.1.4 & 9.3.3.3, pp. 1449, 1454-1457',
      },
      {
        id: 'step-sriov-iommu-pasid-ats',
        title: 'Bind VF Requester ID + 20-bit PASID & ATS in IOMMU/IOTLB',
        explanation:
          'To isolate guest DMA, the IOMMU binds VF1 Requester ID (BDF 03:01.0) and optional 20-bit PASID to guest physical address tables. When PASID Enable and Translated Requests with PASID Enable are set, VF1 issues ATS Translation Requests (AT=01b) and subsequent DMA TLPs carry PASID in Flit OHC-A1 (or PASID TLP Prefix in NFM) with AT=Translated (10b). Switch ACS (000Dh) redirects P2P requests upstream unless Direct Translated P2P is permitted.',
        focusEntityId: 'host-iommu',
        activeEntityIds: [
          'host-dram-memory',
          'host-iommu',
          'host-dma-engine',
          'rc-root-ports',
          'pcie-switch-domain',
        ],
        activeLinkIds: [
          'bus-iommu-to-dram',
          'bus-dma-to-iommu',
          'bus-iommu-to-rc-root-ports',
          'bus-rc-ports-to-switch',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-iommu',
            kind: 'MappingTable',
            summary: 'VF1 (03:01.0) + PASID 0x0012 bound to Guest DMA HPA in IOTLB',
            mappingUpdates: [
              {
                entryId: 'iommu-iotlb-entry-2',
                targetValue: 'HPA 0x1_0400_0000 (VF1 Guest)',
                targetHex: '0x104000000',
                meta: 'VF1 03:01.0 PASID 0x12 Translated (AT=10b) ATC Hit',
                status: 'hit',
              },
            ],
          },
          {
            targetEntityId: 'host-dma-engine',
            kind: 'BitfieldStrip',
            summary: 'Inbound VF1 DMA TLP carries PASID 0x00012',
            bitfieldUpdates: [
              {
                fieldId: 'dma-pasid-val',
                valueHex: '0x00012',
                description: '20-bit PASID paired with VF1 Requester ID (03:01.0) for IOMMU lookup',
              },
            ],
          },
        ],
        branches: [],
        whenParams: { pasidAtsMode: 'pasid-ats' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '6.12 (ACS) & 6.20 (PASID) & 10.1 (ATS)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'PASID (OHC-A1 in Flit Mode)',
                bits: '19:0 (+ PMR, EXE)',
                description: 'Scoped per Function (Requester ID + PASID); prohibited unless PASID Enable is Set.',
              },
              {
                name: 'ACS P2P Request / Completion Redirect',
                offset: 'ACS + 06h',
                bits: '2, 3',
                description: 'Forces Switch P2P traffic upstream through Root Port/IOMMU for VM isolation.',
              },
            ],
            notes: 'A PASID stop request in one Function must not affect any other Function or non-PASID traffic.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 6.12, 6.20 & 10.1, pp. 751-754, 791-793, 1469',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.12, 6.20 & 10.1, pp. 751-754, 791-793, 1469',
      },
      {
        id: 'step-sriov-iommu-iova-only',
        title: 'Bind VF Requester ID IOVA->HPA Remapping & ACS P2P Redirect',
        explanation:
          'Without PASID/ATS, VF1 issues Untranslated Memory Requests (AT=00b) tagged solely with its unique 16-bit Requester ID (BDF 03:01.0). The IOMMU translates Guest IOVAs to Host Physical Addresses (HPA) via IOTLB/page tables and enforces ACS P2P Request/Completion Redirect across Switch Downstream Ports so peer VFs cannot bypass IOMMU isolation.',
        focusEntityId: 'host-iommu',
        activeEntityIds: [
          'host-dram-memory',
          'host-iommu',
          'host-dma-engine',
          'rc-root-ports',
          'pcie-switch-domain',
        ],
        activeLinkIds: [
          'bus-iommu-to-dram',
          'bus-dma-to-iommu',
          'bus-iommu-to-rc-root-ports',
          'bus-rc-ports-to-switch',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-iommu',
            kind: 'MappingTable',
            summary: 'VF1 (03:01.0) Untranslated IOVA (AT=00b) remapped via IOTLB',
            mappingUpdates: [
              {
                entryId: 'iommu-iotlb-entry-0',
                targetValue: 'HPA 0x0_8001_0000 (VF1)',
                meta: 'RW Untranslated (AT=00b) VF1 IOTLB Hit',
                status: 'hit',
              },
            ],
          },
        ],
        branches: [],
        whenParams: { pasidAtsMode: 'iova-only' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '6.12 & 10.1',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Untranslated DMA (AT=00b)',
                description: 'IOMMU keys translation solely on VF Requester ID (BDF) + IOVA.',
              },
            ],
            notes: 'VF Stride and First VF Offset ensure every active VF owns a distinct Requester ID for IOMMU isolation.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 6.12 & 10.1, pp. 751-754, 1469',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.12 & 10.1, pp. 751-754, 1469',
      },
      {
        id: 'step-sriov-vf-flr-quiesce',
        title: 'Quiesce Target VF, Drain Transactions Pending & Initiate FLR',
        explanation:
          'When migrating or recovering a guest VM, software clears the target VF Command register (BME=0b, MSE=0b) to halt new requests, waits for PXDS.Transactions Pending (PXCAP+0Ah[5]) to clear (or waits Completion Timeout), and writes 1b to PXDC.IFLR (PXCAP+08h[15]). The VF returns the Cpl for the CfgWr0 first, then executes FLR within 100 ms—terminating internal NVMe queues and clearing/randomizing internal VF memory.',
        focusEntityId: 'nvme-pcie-config-space',
        activeEntityIds: [
          'nvme-pcie-config-space',
          'pcie-endpoint-interface',
          'nvme-controller',
        ],
        activeLinkIds: ['bus-pcie-cfg-to-nvme-cfg', 'bus-nvme-cfg-to-ctrl'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-pcie-config-space',
            kind: 'BitfieldStrip',
            summary: 'VF Command.BME/MSE cleared prior to PXDC.IFLR=1b (100 ms FLR window)',
            bitfieldUpdates: [
              {
                fieldId: 'cfg-cmd-bme',
                valueHex: '0x0',
                valueBin: '0',
                description: 'CMD[2] BME=0b: VF quiesced before initiating FLR',
              },
              {
                fieldId: 'cfg-cmd-mse',
                valueHex: '0x0',
                valueBin: '0',
                description: 'CMD[1] MSE=0b: VF MMIO aperture quiesced during FLR',
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Isolated VF FLR',
            condition: 'resetScope == vf-flr',
            targetStepId: 'step-sriov-vf-flr-preserved',
          },
          {
            label: 'PF FLR (Destroys VFs)',
            condition: 'resetScope == pf-flr',
            targetStepId: 'step-sriov-pf-teardown',
          },
        ],
        whenTriggerPaths: ['vf-flr-reset'],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '6.6.2 Function Level Reset (FLR)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'PXDC.IFLR (Initiate FLR)',
                offset: 'PXCAP + 08h',
                bits: '15',
                access: 'RW (reads 0b)',
                description: 'Mandatory on all SR-IOV PFs/VFs and all NVMe controllers; completes within 100 ms.',
              },
              {
                name: 'PXDS.TP (Transactions Pending)',
                offset: 'PXCAP + 0Ah',
                bits: '5',
                access: 'RO',
                description: 'Software drains TP=0b before FLR so stale split completions never collide post-reset.',
              },
            ],
            notes: 'Requests arriving at the VF during FLR may be silently discarded (after updating FC credits); if extra init time is needed after 100 ms, the VF returns Request Retry Status (RRS).',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 6.6.2, pp. 724-726; PCI Express Technology (MindShare), Ch. 18, pp. 900-904; NVMe over PCIe Transport 1.4, Section 3.3.1 & 3.8.5.4, pp. 11, 27',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.6.2, pp. 724-726; NVMe over PCIe Transport 1.4, Section 3.8.5.4, p. 27',
      },
      {
        id: 'step-sriov-vf-flr-preserved',
        title: 'VF FLR Preserves VF Existence, VFBARn, Link & Sibling VFs',
        explanation:
          'Per PCIe 6.0 §9.2.2.2, an FLR targeting a single VF resets only that VF internal NVMe controller/queue state and clears non-sticky VF registers—leaving Link state, PF SR-IOV VF Enable, VFBAR0..5, VF MSE, sticky AER registers, and all sibling VFs completely unaffected. The next guest driver re-enables VF CMD.BME/MSE and re-initializes ASQ/ACQ.',
        focusEntityId: 'pcie-endpoint-interface',
        activeEntityIds: [
          'pcie-endpoint-interface',
          'nvme-pcie-config-space',
          'pcie-config-space',
        ],
        activeLinkIds: ['bus-pcie-cfg-to-nvme-cfg', 'bus-nvme-cfg-to-ctrl'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-pcie-config-space',
            kind: 'BitfieldStrip',
            summary: 'VF1 re-enabled after isolated FLR (CMD.BME=1, CMD.MSE=1); VFBARn & sibling VFs intact',
            bitfieldUpdates: [
              {
                fieldId: 'cfg-cmd-bme',
                valueHex: '0x1',
                valueBin: '1',
                description: 'CMD[2] BME=1b restored by next guest OS driver after 100 ms FLR',
              },
              {
                fieldId: 'cfg-cmd-mse',
                valueHex: '0x1',
                valueBin: '1',
                description: 'CMD[1] MSE=1b restored; VFBAR0 aperture preserved by PF SR-IOV Cap',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['vf-flr-reset'],
        whenParams: { resetScope: 'vf-flr' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '9.2.2.2 FLR That Targets a VF',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'VF FLR Isolation Boundary',
                description: 'VFs must support FLR; VFBARn, VF MSE, ARI Capable Hierarchy, and Link state are unaffected by VF FLR.',
              },
            ],
            notes: 'NVMe over PCIe Transport §3.3.1 maps VF FLR to an isolated NVMe Controller Level Reset of that VF controller.',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 9.2.2.2, p. 1449; NVMe over PCIe Transport 1.4, Section 3.3.1, p. 11',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 9.2.2.2, p. 1449; NVMe over PCIe Transport 1.4, Section 3.3.1, p. 11',
      },
      {
        id: 'step-sriov-pf-teardown',
        title: 'PF FLR or Clear VF Enable=0b Destroys All Associated VFs',
        explanation:
          'By contrast, issuing an FLR to the PF (§9.2.2.3), a Conventional Reset (§9.2.2.1), or clearing SR-IOV Control.VF Enable (08h[0]=0b) destroys all VFs associated with that PF—discarding all VF state including sticky bits. Software must wait 1.0 s (or receive an FRS Message with Reason VF Disabled) before re-accessing SR-IOV registers; any request to destroyed VFs returns Unsupported Request (UR).',
        focusEntityId: 'pcie-endpoint-interface',
        activeEntityIds: [
          'pcie-endpoint-interface',
          'pcie-config-space',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
        ],
        activeLinkIds: [
          'bus-tl-to-config',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-endpoint-interface',
            kind: 'BitfieldStrip',
            summary: 'PF FLR / VF Enable=0b destroys all VFs in PCIe fabric',
            bitfieldUpdates: [
              {
                fieldId: 'ep-sriov-vfe',
                valueHex: '0x0',
                valueBin: '0',
                description: 'VF Enable cleared to 0b: all associated VFs cease to exist',
              },
              {
                fieldId: 'ep-sriov-mse',
                valueHex: '0x0',
                valueBin: '0',
                description: 'VF MSE cleared to 0b across destroyed VF BAR apertures',
              },
            ],
          },
          {
            targetEntityId: 'host-iommu',
            kind: 'MappingTable',
            summary: 'IOMMU invalidates VF1 PASID/IOTLB translations after PF teardown',
            mappingUpdates: [
              {
                entryId: 'iommu-iotlb-entry-2',
                targetValue: 'UNMAPPED (VF Destroyed)',
                meta: 'VF1 Teardown -> IOTLB & ATS Invalidated',
                status: 'invalidated',
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['vf-flr-reset'],
        whenParams: { resetScope: 'pf-flr' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: '9.2.2.3, 9.2.3 & 9.3.3.3.1',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'PF FLR / VF Enable Clear',
                offset: 'PXCAP+08h[15] / SR-IOV+08h[0]',
                description: 'Destroys all associated VFs; requires 1.0 s wait (or FRS VF Disabled) before touching SR-IOV Cap.',
              },
            ],
            notes: 'Once VF Enable is cleared, addressing any former VF BDF or BAR triggers Unsupported Request (UR).',
            sourceCitation:
              'PCI Express Base Specification, Revision 6.0, Section 9.2.2.3, 9.2.3 & 9.3.3.3.1, pp. 1449-1450, 1456-1457',
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 9.2.2.3, 9.2.3 & 9.3.3.3.1, pp. 1449-1450, 1456-1457',
      },
    ],
    sourceCitation:
      'PCI Express Base Specification, Revision 6.0, Section 6.6.2, 6.12, 6.20, 9.2–9.3, pp. 724-726, 751-754, 791-793, 1445-1461; NVMe over PCIe Transport 1.4, Section 3.3.1 & 3.8.5.4, pp. 11, 27',
  },
];
