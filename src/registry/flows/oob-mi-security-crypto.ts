import type { Flow } from '../../schema/atlas';

export const flows: Flow[] = [
  {
    id: 'flow-nvme-mi-oob-health-tunnel',
    title: 'NVMe-MI OOB Health Poll, Config & Admin Tunneling over MCTP',
    domain: 'oob-security-crypto',
    summary:
      'BMC MCTP packetization over SMBus/I2C or PCIe VDM, CRC-32C MIC validation, Control Primitives, Subsystem/Controller Health Poll, AEM push events, and OOB Tunneled Admin/PCIe commands.',
    triggerPaths: ['mctp-smbus-i2c', 'mctp-pcie-vdm'],
    parameters: [
      {
        id: 'aemEnabled',
        label: 'AEM Push Events Armed',
        type: 'boolean',
        defaultValue: true,
      },
      {
        id: 'tunnelMode',
        label: 'OOB Operation Mode',
        type: 'enum',
        defaultValue: 'admin-log',
        options: [
          {
            value: 'admin-log',
            label: 'Tunneled Admin Log/Identify',
            description: 'NMIMT=2h Get Log Page (02h/C0h), Identify (06h), Get Features (0Ah)',
          },
          {
            value: 'pcie-cfg',
            label: 'OOB PCIe Config Read',
            description: 'NMIMT=4h PCIe Config Read (OPC=00h) on CTLID Type 0 Config Space',
          },
          {
            value: 'ctrl-primitive',
            label: 'Control Primitive Pause/Replay',
            description: 'NMIMT=0h Pause (00h), Get State (03h), and Replay (04h) on Command Slot',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'mi-step-1-smbus-frame',
        title: 'BMC Frames MCTP over 2-Wire SMBus/I2C & Reads FRU/App A',
        explanation:
          'When operating over the 2-Wire auxiliary-power port, the BMC targets the Management Endpoint at default SMBus address 3Ah (100 kHz, 400 kHz, or 1 MHz via Config ID 01h) with MCTP MTU up to 250 bytes (CID 03h) and SMBus PEC. In parallel, chassis thermal/inventory polling can read IPMI VPD FRU EEPROM (SMBus A6h non-Carrier / A4h Carrier) and legacy 32B SMBus Appendix A Basic Management health registers (D4h Cmd 00h/08h) even when the main PCIe link is down.',
        focusEntityId: 'nvme-mi-mctp-transport',
        activeEntityIds: ['host-bmc', 'nvme-mi-mctp-transport', 'nvme-mi-vpd-fru'],
        activeLinkIds: ['bus-bmc-to-nvme-mi', 'bus-bmc-to-vpd'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-mi-mctp-transport',
            kind: 'BitfieldStrip',
            summary: 'MCTP SMBus packet header framed (Src EID 0Ah -> Dst EID 14h, SOM=1, EOM=1, TO=1)',
            bitfieldUpdates: [
              { fieldId: 'mctp-som', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'mctp-eom', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'mctp-to', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'mctp-srceid', valueHex: '0Ah', valueBin: '00001010', mutated: true },
              { fieldId: 'mctp-dsteid', valueHex: '14h', valueBin: '00010100', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-mi-vpd-fru',
            kind: 'MappingTable',
            summary: 'SMBus Appendix A (D4h) & VPD FRU (A6h) polled on 2-Wire bus',
            mappingUpdates: [
              {
                entryId: 'vpd-appa-status',
                status: 'hit',
                meta: 'SMBus D4h Cmd 00h polled (SFLGS/CTemp/SMTW + PEC)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Reassemble MCTP & Check CRC-32C MIC',
            condition: 'triggerPath == mctp-smbus-i2c',
            targetStepId: 'mi-step-2-mic-slot',
          },
        ],
        whenTriggerPaths: ['mctp-smbus-i2c'],
        specOverlays: [
          {
            specName: 'NVM Express Management Interface Specification, Revision 2.2',
            sectionRef: 'Section 2.2 (Figure 16), Section 3.2.1 (Figures 23–25) & Appendix A',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: '2-Wire ME / FRU / Basic Mgmt Addresses',
                value: '3Ah (ME), A6h/A4h (FRU), D4h (App A)',
                description:
                  '2-Wire ME defaults to SMBus 3Ah (100/400 kHz mandatory per OCP NVMe-MI-17; up to 250B MTU per NVMe-MI-18).',
              },
            ],
            notes:
              'NVMe-MI over SMBus remains operational when the host PCIe link is inactive (OCP NVMe-MI-2).',
            sourceCitation:
              'NVMe-MI Rev 2.2, Sec 2.2 Fig. 16 (pp. 35–38), Sec 3.2.1 Fig. 23–25 (pp. 45–47), App A (pp. 198–202); OCP DSSD v2.8 Sec 11.3 NVMe-MI-2/17/18 (pp. 245–246)',
          },
        ],
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 2.2 Fig. 16 (pp. 35–38), Sec 3.2.1 (pp. 45–47); OCP DSSD v2.8 Sec 11.3 (pp. 245–246)',
      },
      {
        id: 'mi-step-1-pcie-vdm-frame',
        title: 'BMC/Root Complex Sends MCTP over PCIe VDM to Function 0',
        explanation:
          'Over PCI Express, the Management Controller encapsulates NVMe-MI requests inside MCTP over PCIe Vendor Defined Messages (VDMs) routed to the NVMe Storage Device Management Endpoint on PCIe Function 0 (never an SR-IOV VF). Multi-packet MCTP segmentation supports MTUS up to the PCIe Max Payload Size (sustaining >= 50 MiB/s for >= 1 MiB transfers per OCP NVMe-MI-20) using SOM, EOM, 2-bit Pkt Seq #, and 3-bit Msg Tag.',
        focusEntityId: 'nvme-mi-mctp-transport',
        activeEntityIds: ['host-bmc', 'nvme-mi-mctp-transport'],
        activeLinkIds: ['bus-bmc-to-nvme-mi'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-mi-mctp-transport',
            kind: 'BitfieldStrip',
            summary: 'MCTP PCIe VDM packet header framed (SOM=1, EOM=0 first fragment, Msg tag=2h)',
            bitfieldUpdates: [
              { fieldId: 'mctp-som', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'mctp-eom', valueHex: '0h', valueBin: '0', mutated: true },
              { fieldId: 'mctp-pktseq', valueHex: '0h', valueBin: '00', mutated: true },
              { fieldId: 'mctp-msgtag', valueHex: '2h', valueBin: '010', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Reassemble MCTP & Check CRC-32C MIC',
            condition: 'triggerPath == mctp-pcie-vdm',
            targetStepId: 'mi-step-2-mic-slot',
          },
        ],
        whenTriggerPaths: ['mctp-pcie-vdm'],
        specOverlays: [
          {
            specName: 'NVM Express Management Interface Specification, Revision 2.2',
            sectionRef: 'Section 2.1 (PCI Express) & Section 3.2.1 (Figure 25)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'PCIe VDM Function Binding',
                value: 'Function 0 (No SR-IOV VF)',
                description:
                  'Management Endpoint associates with Function 0 on the upstream PCIe bus; MTUS scales up to PCIe MPS.',
              },
            ],
            notes:
              'All packets in a multi-packet Response Message except EOM use the negotiated MTUS.',
            sourceCitation:
              'NVMe-MI Rev 2.2, Sec 2.1 (p. 35), Sec 3.2.1 Fig. 25 (pp. 47–48); OCP DSSD v2.8 Sec 11.3 NVMe-MI-3/19/20 (pp. 245–246)',
          },
        ],
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 2.1 (p. 35), Sec 3.2.1 (pp. 47–48); OCP DSSD v2.8 Sec 11.3 (pp. 245–246)',
      },
      {
        id: 'mi-step-2-mic-slot',
        title: 'MCTP Demux, CRC-32C MIC Check & Command Slot Dispatch',
        explanation:
          'Once EOM arrives (up to 4,224 bytes max OOB message), the Management Endpoint validates the trailing 32-bit CRC-32C Message Integrity Check (IC=1b, polynomial 1EDC6F41h) over the NVMe-MI Message Body; corrupt payloads are silently discarded. For valid messages (MT=4h, ROR=0b), NMIMT selects Control Primitive (0h), MI Command Set (1h), Tunneled NVMe Admin Command (2h), or PCIe Command Set (4h), while CSI selects Command Slot 0 or Command Slot 1 in the Receive -> Process -> Transmit -> Idle servicing FSM.',
        focusEntityId: 'nvme-mi-endpoint',
        activeEntityIds: ['nvme-mi-mctp-transport', 'nvme-mi-endpoint'],
        activeLinkIds: ['bus-mctp-to-mi'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-mi-mctp-transport',
            kind: 'BitfieldStrip',
            summary: 'EOM packet received and CRC-32C MIC verified',
            bitfieldUpdates: [
              { fieldId: 'mctp-eom', valueHex: '1h', valueBin: '1', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-mi-endpoint',
            kind: 'BitfieldStrip',
            summary: 'NVMe-MI Message Header decoded: MT=4h, IC=1b, CSI=0b (Slot 0), NMIMT=1h',
            bitfieldUpdates: [
              { fieldId: 'nmh-ic', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'nmh-ror', valueHex: '0h', valueBin: '0', mutated: true },
              { fieldId: 'nmh-nmimt', valueHex: '1h', valueBin: '0001', mutated: true },
              { fieldId: 'nmh-csi', valueHex: '0h', valueBin: '0', mutated: true },
              { fieldId: 'nmh-mt', valueHex: '4h', valueBin: '0100', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Control Primitive Preemption',
            condition: 'tunnelMode == ctrl-primitive',
            targetStepId: 'mi-step-3-ctrl-primitive',
          },
          {
            label: 'Execute MI Health Poll (01h/02h)',
            condition: 'tunnelMode != ctrl-primitive',
            targetStepId: 'mi-step-4-health-poll',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Management Interface Specification, Revision 2.2',
            sectionRef: 'Section 3.1.1 (Figures 19–21) & Section 4.2 (Command Slots)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CRC-32C MIC & Max OOB Size',
                value: '4,224 B max | IC=1b | Poly 1EDC6F41h',
                description:
                  'Messages failing CRC-32C or exceeding 4,224 bytes are discarded prior to slot servicing.',
              },
              {
                name: 'Command Slot Identifier (CSI)',
                bits: 'Byte 1[0]',
                description: 'Selects independent Command Slot 0 or Command Slot 1.',
              },
            ],
            notes:
              'Setting CIAP=1b automatically pauses the Management Endpoint when the Command Message enters Process state.',
            sourceCitation:
              'NVMe-MI Rev 2.2, Sec 3.1–3.1.1.1 Fig. 19–21 (pp. 40–45), Sec 4.2 (pp. 55–57)',
          },
        ],
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 3.1.1 Fig. 19–21 (pp. 40–45), Sec 4.2 (pp. 55–57)',
      },
      {
        id: 'mi-step-3-ctrl-primitive',
        title: 'Control Primitive (NMIMT=0h) Pause, Get State & Replay Recovery',
        explanation:
          'If a Command Slot stalls or an MCTP response packet is lost on SMBus, the BMC issues an NVMe-MI Control Primitive (NMIMT=0h, ROR=0b) targeting the slot CSI: Pause (00h) halts transmission, Resume (01h) restarts it, Abort (02h) terminates processing, Get State (03h) reports Command Slot state & dropped-packet flags, and Replay (04h) retransmits the cached Response Message starting at packet offset RRO while preserving the peer slot.',
        focusEntityId: 'nvme-mi-endpoint',
        activeEntityIds: ['host-bmc', 'nvme-mi-mctp-transport', 'nvme-mi-endpoint'],
        activeLinkIds: ['bus-bmc-to-nvme-mi', 'bus-mctp-to-mi'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-mi-endpoint',
            kind: 'BitfieldStrip',
            summary: 'Control Primitive Replay (NMIMT=0h, CPO=04h) retransmits Slot 0 response',
            bitfieldUpdates: [
              { fieldId: 'nmh-nmimt', valueHex: '0h', valueBin: '0000', mutated: true },
              { fieldId: 'nmh-ror', valueHex: '0h', valueBin: '0', mutated: true },
              { fieldId: 'nmh-ciap', valueHex: '1h', valueBin: '1', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Proceed to Health Status Poll',
            condition: 'slot resumed',
            targetStepId: 'mi-step-4-health-poll',
          },
        ],
        whenParams: { tunnelMode: 'ctrl-primitive' },
        specOverlays: [
          {
            specName: 'NVM Express Management Interface Specification, Revision 2.2',
            sectionRef: 'Section 4.2.1 (Figures 38–47: Control Primitives)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CPO (Control Primitive Opcode)',
                offset: 'Byte 04',
                value: '00h=Pause, 01h=Resume, 02h=Abort, 03h=Get State, 04h=Replay',
                description:
                  'Replay (04h) retransmits the last Response Message starting from Response Replay Offset (RRO).',
              },
            ],
            notes:
              'Control Primitives are valid only in the out-of-band mechanism and return a Control Primitive Response (ROR=1b).',
            sourceCitation:
              'NVMe-MI Rev 2.2, Sec 4.2.1 Fig. 38–47 (pp. 57–65)',
          },
        ],
        sourceCitation: 'NVMe-MI Rev 2.2, Sec 4.2.1 Fig. 38–47 (pp. 57–65)',
      },
      {
        id: 'mi-step-4-health-poll',
        title: 'Subsystem (01h) & Controller (02h) Health Status Poll',
        explanation:
          'Using the Management Interface Command Set (NMIMT=1h), the BMC executes NVM Subsystem Health Status Poll (OPC=01h) to read NSHDS (NSS bits ATF/SFM/DF, inverted SMART Warnings, Composite Temp, PDLU, and CCSF) and Controller Health Status Poll (OPC=02h, NMD0 ALL/INCVF/INCPF/INCF/MAXRENT/SCTLID) for per-controller 16B CHDS and CHSCF flags (CWARNF, SPAREF, PDLUF, CTEMPF, CSF, FAF, NSSROF, TCIDAF) with Clear Change Flags (CCF=1b). Each Responder maintains independent CHSCF/CCSF instances and continues responding across controller resets.',
        focusEntityId: 'nvme-mi-endpoint',
        activeEntityIds: ['host-bmc', 'nvme-mi-mctp-transport', 'nvme-mi-endpoint', 'nvme-controller', 'nvme-mi-aem-buffer'],
        activeLinkIds: ['bus-bmc-to-nvme-mi', 'bus-mctp-to-mi', 'bus-mi-to-ctrl', 'bus-mi-to-aem'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-mi-endpoint',
            kind: 'BitfieldStrip',
            summary: 'MI Response Message emitted (ROR=1b, NMIMT=1h Health Poll Success)',
            bitfieldUpdates: [
              { fieldId: 'nmh-ror', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'nmh-nmimt', valueHex: '1h', valueBin: '0001', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-mi-aem-buffer',
            kind: 'RingBuffer',
            summary: 'CHSCF Health Change slot sampled and cleared via CCF=1b',
            slotUpdates: [
              {
                index: 2,
                label: 'AE: Health Chg',
                hex: 'CHSCF=0',
                state: 'completed',
                meta: 'Cleared by Health Poll CCF=1b',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Push Armed AEM Event',
            condition: 'aemEnabled == true',
            targetStepId: 'mi-step-5-aem-push',
          },
          {
            label: 'Tunnel Admin Command (NMIMT=2h)',
            condition: 'tunnelMode == admin-log',
            targetStepId: 'mi-step-6-admin-tunnel',
          },
          {
            label: 'OOB PCIe Config Read (NMIMT=4h)',
            condition: 'tunnelMode == pcie-cfg',
            targetStepId: 'mi-step-6-pcie-cfg-read',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Management Interface Specification, Revision 2.2',
            sectionRef: 'Section 5.3 (Figures 93–97) & Section 5.6 (Figures 104–105)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CHSCF / CCSF Change Flags',
                bits: '13:0',
                description:
                  'TCIDAF[13], CWARNF[12], SPAREF[11], PDLUF[10], CTEMPF[9], CSF[8], FAF[7], NACF[6], CECOF[5], NSSROF[4], SHSTF[2], CFSF[1], RDYF[0].',
              },
            ],
            notes:
              'Setting CCF=1b atomically snapshots and clears only that Responder instance of CHSCF/CCSF.',
            sourceCitation:
              'NVMe-MI Rev 2.2, Sec 5.3 Fig. 93–97 (pp. 108–113), Sec 5.6 Fig. 104–105 (pp. 117–121)',
          },
        ],
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 5.3 (pp. 108–113), Sec 5.6 (pp. 117–121)',
      },
      {
        id: 'mi-step-5-aem-push',
        title: 'Asynchronous Event Message (NMIMT=5h) Push & AE Sync',
        explanation:
          'When armed via Configuration Set (CID 04h), the Management Endpoint transitions to AE Armed State and pushes unsolicited Asynchronous Event Messages (NMIMT=5h, MCTP TO=1b) containing an AE Occurrence List (<= 4 KiB) for enabled events (Health Change, Composite Temp, FW Activated, Sanitize Failure, Link Active). AEM Delay and Transmission Intervals rate-limit bursts on 2-Wire SMBus (where a 2-Wire Mux must select the downstream channel to deliver AEMs); if occurrences exceed 4 KiB, AEOLO=1b is set requiring AE Sync.',
        focusEntityId: 'nvme-mi-aem-buffer',
        activeEntityIds: ['nvme-mi-aem-buffer', 'nvme-mi-endpoint', 'nvme-mi-mctp-transport', 'host-bmc'],
        activeLinkIds: ['bus-mi-to-aem', 'bus-mctp-to-mi', 'bus-bmc-to-nvme-mi'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-mi-aem-buffer',
            kind: 'RingBuffer',
            summary: 'AEM Occurrence List pushed (NMIMT=5h) and TX tail advanced',
            pointerUpdates: [
              { pointerId: 'aem-arm-ptr', index: 0 },
              { pointerId: 'aem-tx-ptr', index: 4 },
            ],
            slotUpdates: [
              {
                index: 3,
                label: 'AE: Thermal',
                hex: 'AEOI=06h',
                state: 'active',
                meta: 'AEM pushed (TO=1b, GenNum++) -> BMC Ack pending',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-mi-endpoint',
            kind: 'BitfieldStrip',
            summary: 'NMIMT=5h Asynchronous Event Message emitted toward Arming Requester EID',
            bitfieldUpdates: [
              { fieldId: 'nmh-nmimt', valueHex: '5h', valueBin: '0101', mutated: true },
              { fieldId: 'nmh-ror', valueHex: '0h', valueBin: '0', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Tunnel Admin Command (NMIMT=2h)',
            condition: 'tunnelMode == admin-log',
            targetStepId: 'mi-step-6-admin-tunnel',
          },
          {
            label: 'OOB PCIe Config Read (NMIMT=4h)',
            condition: 'tunnelMode == pcie-cfg',
            targetStepId: 'mi-step-6-pcie-cfg-read',
          },
        ],
        whenParams: { aemEnabled: true },
        specOverlays: [
          {
            specName: 'NVM Express Management Interface Specification, Revision 2.2',
            sectionRef: 'Section 4.4 (Figures 60–65) & Section 5.2.4 (Config ID 04h)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'AE Occurrence List Header',
                offset: 'Bytes 05:00',
                bits: 'AEOLO [23], AEOLTL [22:0]',
                description:
                  'Lists AE Occurrence descriptors (AELHLEN=9h, AEOI, AEOCIDI, AESS scope); AEOLO=1b indicates >4 KiB overflow.',
              },
            ],
            notes:
              'OCP DSSD v2.8 NVMe-MI-23 enumerates supported AE IDs 00h..0Ch including Firmware Activated (05h), Composite Temp (06h), and Sanitize Failure (0Ch).',
            sourceCitation:
              'NVMe-MI Rev 2.2, Sec 4.4 Fig. 60–65 (pp. 81–89), Sec 5.2.4 (pp. 104–108); OCP DSSD v2.8 Sec 11.3 NVMe-MI-23 (pp. 246–247)',
          },
        ],
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 4.4 (pp. 81–89), Sec 5.2.4 (pp. 104–108); OCP DSSD v2.8 Sec 11.3 (pp. 246–247)',
      },
      {
        id: 'mi-step-6-admin-tunnel',
        title: 'Tunneled NVMe Admin Command (NMIMT=2h) Log & Identify Read',
        explanation:
          'The BMC sends an NVMe Admin Command Request Message (NMIMT=2h) specifying Target CTLID, Admin Opcode (mandatory 02h Get Log Page, 06h Identify, 0Ah Get Features; OCP-mandated optional 10h/11h FW Update, 24h Lockdown, 80h Format, 81h/82h Security, 84h Sanitize), SQEDW1..15, and DOFST/DLEN windowing (<= 4,096 bytes per OOB response). The ME ignores Get Log Page RAE (treating RAE=1b so host AEN state is undisturbed), forwards the command to the controller, and returns NVMe-MI Byte 4 status plus 16-bit CQE DW3 Status, while rejecting I/O Queue, AER, Keep Alive, and In-Band Tunneling opcodes as Invalid Command Opcode.',
        focusEntityId: 'nvme-controller',
        activeEntityIds: ['host-bmc', 'nvme-mi-mctp-transport', 'nvme-mi-endpoint', 'nvme-controller', 'ocp-smart-extended-c0'],
        activeLinkIds: ['bus-bmc-to-nvme-mi', 'bus-mctp-to-mi', 'bus-mi-to-ctrl', 'bus-ctrl-to-smart-c0'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-mi-endpoint',
            kind: 'BitfieldStrip',
            summary: 'NMIMT=2h Tunneled Admin Get Log Page (LID=C0h, DLEN=512B)',
            bitfieldUpdates: [
              { fieldId: 'nmh-nmimt', valueHex: '2h', valueBin: '0010', mutated: true },
              { fieldId: 'nmh-ror', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'nmh-meb', valueHex: '0h', valueBin: '0', mutated: true },
            ],
          },
          {
            targetEntityId: 'ocp-smart-extended-c0',
            kind: 'MappingTable',
            summary: 'OCP SMART Extended Log C0h (512B) returned OOB via DOFST=0, DLEN=512',
            mappingUpdates: [
              {
                entryId: 'c0-therm-pcie',
                status: 'hit',
                meta: 'Read via OOB Tunneled Get Log Page (02h)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { tunnelMode: 'admin-log' },
        specOverlays: [
          {
            specName: 'NVM Express Management Interface Specification, Revision 2.2',
            sectionRef: 'Section 6 (Figures 137–144: OOB NVMe Admin Command Set)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'DOFST / DLEN Response Slicing',
                offset: 'Bytes 31:28 / 35:32',
                description:
                  'Dword-aligned offset and <= 4,096B length extracting Admin completion data into NVMe Response Data.',
              },
              {
                name: 'OOB Admin Command Policy (Fig. 137)',
                value: 'M: 02h, 06h, 0Ah | P: 00h/01h/04h/05h/0Ch/18h/1Dh/1Eh/7Fh',
                description:
                  'Prohibits I/O queue creation, AER, Keep Alive, and recursive NVMe-MI Send/Receive over OOB.',
              },
            ],
            notes:
              'OCP DSSD v2.8 NVMe-MI-10/11/16 mandates OOB support for Logs C0h, 0Dh, 14h, 81h and prohibits all user data access via OOB.',
            sourceCitation:
              'NVMe-MI Rev 2.2, Sec 6 Fig. 137–144 (pp. 140–149); OCP DSSD v2.8 Sec 11.3 NVMe-MI-10/11/16 (pp. 245–246)',
          },
        ],
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 6 Fig. 137–144 (pp. 140–149); OCP DSSD v2.8 Sec 11.3 (pp. 245–246)',
      },
      {
        id: 'mi-step-6-pcie-cfg-read',
        title: 'OOB PCIe Command Set (NMIMT=4h) Config Space Inspection',
        explanation:
          'When diagnosing PCIe state out-of-band, the BMC transmits an NVMe-MI PCIe Command Request (NMIMT=4h, OPC=00h PCIe Configuration Read) targeting CTLID Type 0 Configuration Space. The Management Endpoint enforces register bounds (returning Access Denied for restricted registers and PCIe Inaccessible if link is down). Per OCP NVMe-MI-15 and NVMe-MI-28, OOB PCIe Memory/IO R/W are prohibited while single-byte PCIe Config Write is restricted solely to PMCSR offset 04h.',
        focusEntityId: 'pcie-config-space',
        activeEntityIds: ['host-bmc', 'nvme-mi-mctp-transport', 'nvme-mi-endpoint', 'pcie-config-space'],
        activeLinkIds: ['bus-bmc-to-nvme-mi', 'bus-mctp-to-mi', 'bus-mi-to-pcie-cfg'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-mi-endpoint',
            kind: 'BitfieldStrip',
            summary: 'NMIMT=4h PCIe Config Read (OPC=00h) completed',
            bitfieldUpdates: [
              { fieldId: 'nmh-nmimt', valueHex: '4h', valueBin: '0100', mutated: true },
              { fieldId: 'nmh-ror', valueHex: '1h', valueBin: '1', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-config-space',
            kind: 'MappingTable',
            summary: 'VID/DID/CMD/STS & AER Extended Cap read via OOB PCIe Config Read',
            mappingUpdates: [
              {
                entryId: 'cfg-id-cmd-sts',
                status: 'hit',
                meta: 'Read OOB via NMIMT=4h OPC=00h',
                mutated: true,
              },
              {
                entryId: 'cfg-ext-aer',
                status: 'hit',
                meta: 'AER Status inspected OOB',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { tunnelMode: 'pcie-cfg' },
        specOverlays: [
          {
            specName: 'NVM Express Management Interface Specification, Revision 2.2',
            sectionRef: 'Section 7 & 7.1 (Figures 150–155: PCIe Command Set)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'PCIe Config Read (NMIMT=4h, OPC=00h)',
                offset: 'Byte 04 OPC, Bytes 07:06 CTLID',
                description:
                  'Permitted only over out-of-band mechanism; prohibited via in-band tunneling.',
              },
            ],
            notes:
              'OCP NVMe-MI-15 prohibits PCIe Memory/IO R/W; NVMe-MI-28 allows 1-byte Config Write only to PMCSR offset 04h.',
            sourceCitation:
              'NVMe-MI Rev 2.2, Sec 7 & 7.1 Fig. 150–155 (pp. 153–156); OCP DSSD v2.8 Sec 11.3 NVMe-MI-15/28 (pp. 246–247)',
          },
        ],
        sourceCitation:
          'NVMe-MI Rev 2.2, Sec 7 & 7.1 (pp. 153–156); OCP DSSD v2.8 Sec 11.3 (pp. 246–247)',
      },
    ],
    sourceCitation:
      'NVMe-MI Rev 2.2, Sec 2–7 (pp. 35–160); OCP DSSD v2.8, Sec 11.3–11.4 (pp. 245–248)',
  },

  {
    id: 'flow-tcg-opal-locking-erase',
    title: 'TCG Opal 2.30 Discovery, Session Auth, Locking Ranges & Revert',
    domain: 'oob-security-crypto',
    summary:
      'Security Send/Receive (81h/82h) Level 0 Discovery, Admin SP Activate, Locking SP range policy, Shadow MBR, GenKey/RevertSP crypto erase, and PSID Revert.',
    triggerPaths: ['in-band-admin-sq', 'oob-mi-tunneled'],
    parameters: [
      {
        id: 'eraseAction',
        label: 'Key Rotation / Revert Path',
        type: 'enum',
        defaultValue: 'genkey',
        options: [
          {
            value: 'genkey',
            label: 'Locking SP GenKey (Band Erase)',
            description: 'Rotates K_AES_256_Range1_Key to instantaneously erase Range 1',
          },
          {
            value: 'revert-sp',
            label: 'Locking SP RevertSP',
            description: 'Reverts Locking SP to Manufactured-Inactive and eradicates band MEKs',
          },
          {
            value: 'psid-revert',
            label: 'Admin SP PSID Revert',
            description: 'Physical-label 32-char PSID factory reset eradicating all MEKs',
          },
        ],
      },
      {
        id: 'shadowMbrEnabled',
        label: 'Pre-Boot Shadow MBR Active',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    steps: [
      {
        id: 'tcg-step-1-discovery',
        title: 'Security Receive (82h) Level 0 Discovery on ComID 0001h',
        explanation:
          'Host software (via Admin SQ PRP, PSDT=00b) or the BMC (via OOB tunneled NVMe-MI NMIMT=2h) issues Security Receive (opcode 82h, CDW10 SECP=01h, SPSP1:0=0001h) to retrieve the Level 0 Discovery header and Feature Descriptors: TPer (0001h: Sync=1, Streaming=1, ComID Mgmt), Locking (0002h: Media Encryption=1, LockingSupported=1, LockingEnabled, Locked, MBR Done/Enabled), Geometry (0003h), Opal SSC V2 (0203h), and Supported Data Removal Mechanism (0404h).',
        focusEntityId: 'tcg-session-manager',
        activeEntityIds: ['host-nvme-driver', 'nvme-bar0-registers', 'nvme-controller', 'tcg-session-manager'],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-ctrl-to-tcg-sess'],
        stateVisualPatches: [
          {
            targetEntityId: 'tcg-session-manager',
            kind: 'BitfieldStrip',
            summary: 'ComID 0x0001 Level 0 Discovery parsed over Security Protocol 01h',
            bitfieldUpdates: [
              { fieldId: 'tcg-cp-comid', valueHex: '0001h', mutated: true },
              { fieldId: 'tcg-cp-comidext', valueHex: '0000h', mutated: true },
              { fieldId: 'tcg-cp-length', valueHex: '00000060h', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Open Admin SP Session & Activate',
            condition: 'LockingEnabled == 0 or Admin SP take-ownership',
            targetStepId: 'tcg-step-2-session-admin',
          },
        ],
        specOverlays: [
          {
            specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
            sectionRef: 'Section 3.1.1 (Tables 2–8: Level 0 Discovery)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Opal Level 0 Features',
                value: '0001h TPer, 0002h Locking, 0003h Geometry, 0203h Opal V2, 0404h Data Removal',
                description:
                  'Security Receive (82h) with SECP=01h, ComID=0001h returns TPer capabilities and active Locking/MBR state.',
              },
            ],
            notes:
              'Security Receive with SECP=00h returns Supported Security Protocols (00h, 01h, 02h) and FIPS 140 descriptor 0002h per OCP SEC-52.',
            sourceCitation:
              'TCG Opal v2.30, Sec 3.1.1 Tables 2–8 (pp. 19–28); NVMe Base Rev 2.4, Sec 5.2.28 (pp. 480–482)',
          },
        ],
        sourceCitation:
          'TCG Opal v2.30, Sec 3.1.1 (pp. 19–28); NVMe Base Rev 2.4, Sec 5.2.28–5.2.29 (pp. 480–482)',
      },
      {
        id: 'tcg-step-2-session-admin',
        title: 'Admin SP StartSession, SID Auth & Activate(Locking SP)',
        explanation:
          'Using Security Send (81h) + Security Receive (82h) synchronous ComPacket/Packet/Subpacket pairs (MaxComPacketSize >= 2048 B) on a dynamic ComID (1000h–FFFFh), the host reads C_PIN_MSID (0000000B 00008402) as Anybody, opens a StartSession to Admin SP (00000205 00000001) authenticating SID (enforcing OCP TryLimit=10, Persistence=FALSE, and 100–250 ms cryptographic KDF delay without blocking I/O), rotates C_PIN_SID, and calls LockingSP.Activate() to transition Locking SP (00000205 00000002) from Manufactured-Inactive to Manufactured.',
        focusEntityId: 'tcg-admin-sp',
        activeEntityIds: ['host-nvme-driver', 'nvme-bar0-registers', 'nvme-controller', 'tcg-session-manager', 'tcg-admin-sp'],
        activeLinkIds: ['bus-nvme-drv-to-bar0', 'bus-bar0-to-ctrl', 'bus-ctrl-to-tcg-sess', 'bus-tcg-sess-to-admin'],
        stateVisualPatches: [
          {
            targetEntityId: 'tcg-session-manager',
            kind: 'BitfieldStrip',
            summary: 'ComPacket assigned dynamic ComID 0x1001 for Admin SP StartSession',
            bitfieldUpdates: [
              { fieldId: 'tcg-cp-comid', valueHex: '1001h', mutated: true },
              { fieldId: 'tcg-cp-length', valueHex: '00000120h', mutated: true },
            ],
          },
          {
            targetEntityId: 'tcg-admin-sp',
            kind: 'MappingTable',
            summary: 'SID authenticated; Locking SP transitioned to Manufactured (LockingEnabled=1)',
            mappingUpdates: [
              {
                entryId: 'locking-sp-obj',
                targetValue: 'Manufactured (Activated)',
                targetHex: 'LockingEnabled=1',
                status: 'valid',
                mutated: true,
              },
              {
                entryId: 'auth-sid',
                targetValue: 'SID Authenticated (PIN Rotated)',
                meta: 'TryLimit=10, 100-250ms KDF delay',
                status: 'hit',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Configure Locking SP Ranges & MEKs',
            condition: 'Locking SP == Manufactured',
            targetStepId: 'tcg-step-3-locking-ranges',
          },
        ],
        specOverlays: [
          {
            specName: 'TCG Storage Architecture Core Specification, Version 2.01',
            sectionRef: 'Section 3.2.3.2–3.2.3.4 (Tables 17–20: ComPacket, Packet, Subpacket)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'ComPacket / Packet / Subpacket Framing',
                offset: 'ComID [5:4], TSN:HSN, Kind [7:6]',
                description:
                  'Single ComPacket per IF-SEND/IF-RECV command carrying tokenized method calls (Call, InvokingID, MethodID, StartList, EOD).',
              },
            ],
            notes:
              'OCP DSSD v2.8 TCG-AUTH-3/5 mandates TryLimit=10, Persistence=FALSE, and 100–250 ms cryptographic auth delay.',
            sourceCitation:
              'TCG Core v2.01, Sec 3.2.3 Tables 17–20 (pp. 39–44); TCG Opal v2.30, Sec 5.1.1 (pp. 91–93); OCP DSSD v2.8 Sec 12.5.5 (pp. 263–264)',
          },
        ],
        sourceCitation:
          'TCG Core v2.01, Sec 3.2.3 (pp. 39–44); TCG Opal v2.30, Sec 4.2 & 5.1.1 (pp. 35–51, 91–93); OCP DSSD v2.8 Sec 12.5.5 (pp. 263–264)',
      },
      {
        id: 'tcg-step-3-locking-ranges',
        title: 'Configure Locking Ranges, LockOnReset & Inline XTS-AES-256 Keyslots',
        explanation:
          'In an authenticated Locking SP session (Admin1 or User1..16), the host configures Locking_Range1..N (00000802 0003NNNN) with AlignmentGranularity-aligned RangeStart/RangeLength, sets ReadLockEnabled/WriteLockEnabled, mandates Power Cycle in LockOnReset (OCP TCG-LOCKING-5 rejects removing Power Cycle), and binds write-only K_AES_256 keys (00000806 ...). Hardware loads the band MEKs into the inline XTS-AES-256 engine and masks locked range keyslots so unauthorized LBAs fail immediately.',
        focusEntityId: 'tcg-locking-sp',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'tcg-session-manager',
          'tcg-locking-sp',
          'crypto-xts-aes-engine',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-tcg-sess',
          'bus-tcg-sess-to-locking',
          'bus-locking-to-xts',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'tcg-locking-sp',
            kind: 'MappingTable',
            summary: 'Range 1 unlocked for R/W; Range 2 armed with ReadLocked=T, WriteLocked=T',
            mappingUpdates: [
              {
                entryId: 'lock-range-1',
                meta: 'RLockEn=T WLockEn=T | RLocked=F WLocked=F',
                status: 'valid',
                mutated: true,
              },
              {
                entryId: 'lock-range-2',
                meta: 'RLockEn=T WLockEn=T | RLocked=T WLocked=T LOR={0,3}',
                status: 'invalidated',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'crypto-xts-aes-engine',
            kind: 'CellMatrix',
            summary: 'Range 1 keyslot active XTS-AES-256; Range 2 keyslot masked while locked',
            cellUpdates: [
              {
                cellId: 'mek-slot-01',
                state: 'active-xts256',
                tooltip: 'K_AES_256_Range1_Key unlocked for inline XTS-AES-256',
                mutated: true,
              },
              {
                cellId: 'mek-slot-02',
                state: 'locked',
                tooltip: 'K_AES_256_Range2_Key masked (Read/WriteLocked=TRUE)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Enable Pre-Boot Shadow MBR',
            condition: 'shadowMbrEnabled == true',
            targetStepId: 'tcg-step-4-shadow-mbr',
          },
          {
            label: 'Band Cryptographic Erase (GenKey)',
            condition: 'eraseAction == genkey',
            targetStepId: 'tcg-step-5-genkey',
          },
          {
            label: 'Revert Locking SP (RevertSP)',
            condition: 'eraseAction == revert-sp',
            targetStepId: 'tcg-step-5-revert-sp',
          },
          {
            label: 'Factory PSID Revert',
            condition: 'eraseAction == psid-revert',
            targetStepId: 'tcg-step-5-psid-revert',
          },
        ],
        specOverlays: [
          {
            specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
            sectionRef: 'Section 4.3.5.2 (Locking Table) & Section 4.3.5.5 (K_AES_256)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'MaxRanges & Key Protection',
                value: '>=16 Ranges/NS | K_AES_256 Write-Only',
                description:
                  'OCP DSSD v2.8 TCG-LOCKING-1/4/7 mandates >=16 Locking Ranges per namespace and prohibits host reads of K_AES_256 key columns.',
              },
            ],
            notes:
              'I/O commands spanning multiple unlocked Locking ranges abort with Other Invalid Command Parameter if Range Crossing Behavior bit is 1.',
            sourceCitation:
              'TCG Opal v2.30, Sec 4.3.5 & 4.3.7 (pp. 85–90); OCP DSSD v2.8 Sec 12.5.7 (pp. 264–265)',
          },
        ],
        sourceCitation:
          'TCG Opal v2.30, Sec 4.3.5 & 4.3.7 (pp. 85–90); OCP DSSD v2.8 Sec 12.5.7 (pp. 264–265)',
      },
      {
        id: 'tcg-step-4-shadow-mbr',
        title: 'Pre-Boot Shadow MBR Redirect (LBA 0..128 MiB) & Done Handshake',
        explanation:
          'When MBRControl (00000803 00000001) has Enable=TRUE and Done=FALSE after Power Cycle (or Programmatic reset per DoneOnReset), reads to LBA 0..128 MiB transparently redirect to the >= 128 MiB Shadow MBR byte table (00000804) containing the pre-boot authentication environment. Once the user authenticates, the pre-boot agent unlocks the OS Locking Range and sets MBRControl.Done=TRUE to expose real user LBAs.',
        focusEntityId: 'tcg-locking-sp',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'tcg-session-manager',
          'tcg-locking-sp',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-tcg-sess',
          'bus-tcg-sess-to-locking',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'tcg-locking-sp',
            kind: 'MappingTable',
            summary: 'MBRControl Enable=T, Done=T after pre-boot auth handoff',
            mappingUpdates: [
              {
                entryId: 'lock-mbr-ctrl',
                targetHex: 'Enable=T, Done=T',
                meta: 'Pre-boot auth complete; real LBAs exposed',
                status: 'hit',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Band Cryptographic Erase (GenKey)',
            condition: 'eraseAction == genkey',
            targetStepId: 'tcg-step-5-genkey',
          },
          {
            label: 'Revert Locking SP (RevertSP)',
            condition: 'eraseAction == revert-sp',
            targetStepId: 'tcg-step-5-revert-sp',
          },
          {
            label: 'Factory PSID Revert',
            condition: 'eraseAction == psid-revert',
            targetStepId: 'tcg-step-5-psid-revert',
          },
        ],
        whenParams: { shadowMbrEnabled: true },
        specOverlays: [
          {
            specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
            sectionRef: 'Section 4.3.5.3 (MBRControl Table 46) & Section 4.3.5.4 (MBR)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'MBRControl & MBR (>= 128 MiB)',
                value: '00000803 00000001 / 00000804 (0x08000000)',
                description:
                  'Shadow MBR is mandatory in OCP DSSD v2.8 (disabled by default per TCG-FEATURE-8).',
              },
            ],
            notes:
              'DoneOnReset supports {Power Cycle} and {Power Cycle, Programmatic}.',
            sourceCitation:
              'TCG Opal v2.30, Sec 4.3.5.3–4.3.5.4 (pp. 88–89); OCP DSSD v2.8 Sec 12.5 (p. 261)',
          },
        ],
        sourceCitation:
          'TCG Opal v2.30, Sec 4.3.5.3–4.3.5.4 (pp. 88–89); OCP DSSD v2.8 Sec 12.5 (p. 261)',
      },
      {
        id: 'tcg-step-5-genkey',
        title: 'Locking SP GenKey Method Rotates Band MEK (Instant Crypto Erase)',
        explanation:
          'To cryptographically erase a single tenant band without disturbing adjacent Locking Ranges, an authorized Admin/User invokes GenKey (00000006 00000010) on K_AES_256_Range1_Key (00000806 00030001). The NIST SP 800-90A/B/C DRNG (seeded with authority password entropy per TCG-CRYPTO-1) generates a fresh 256-bit key and zeroizes the prior keyslot in hardware, rendering all prior Range 1 ciphertext permanently unrecoverable.',
        focusEntityId: 'crypto-xts-aes-engine',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'tcg-session-manager',
          'tcg-locking-sp',
          'crypto-xts-aes-engine',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-tcg-sess',
          'bus-tcg-sess-to-locking',
          'bus-locking-to-xts',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'tcg-locking-sp',
            kind: 'MappingTable',
            summary: 'GenKey rotated ActiveKey K_AES_256_Range1_Key',
            mappingUpdates: [
              {
                entryId: 'lock-range-1',
                status: 'remapped',
                meta: 'GenKey rotated MEK (old ciphertext erased)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'crypto-xts-aes-engine',
            kind: 'CellMatrix',
            summary: 'Range 1 keyslot zeroized and reprovisioned with fresh DRNG key',
            cellUpdates: [
              {
                cellId: 'mek-slot-01',
                state: 'zeroized',
                label: 'Range 1*',
                tooltip: 'Old MEK zeroized via GenKey; fresh 256-bit XTS key armed',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Reset / Lock Session via TPER_RESET',
            condition: 'session cleanup or reset',
            targetStepId: 'tcg-step-6-tper-reset',
          },
        ],
        whenParams: { eraseAction: 'genkey' },
        specOverlays: [
          {
            specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
            sectionRef: 'Section 4.3.1.5 (Table 37) & Section 4.3.5.5 (Table 48)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'GenKey MethodID',
                value: '00 00 00 06 00 00 00 10',
                description:
                  'Indirectly writes K_AES_256 Key column via DRNG without exposing key material to host.',
              },
            ],
            notes:
              'OCP DSSD v2.8 TCG-CRYPTO-1 mixes user authority password entropy into the DRNG via KDF.',
            sourceCitation:
              'TCG Opal v2.30, Sec 4.3.1.5 Table 37 (p. 55), Sec 4.3.5.5 Table 48 (p. 89); OCP DSSD v2.8 Sec 12.5.6 (p. 264)',
          },
        ],
        sourceCitation:
          'TCG Opal v2.30, Sec 4.3.1.5 & 4.3.5.5 (pp. 55, 89); OCP DSSD v2.8 Sec 12.5.6 (p. 264)',
      },
      {
        id: 'tcg-step-5-revert-sp',
        title: 'Locking SP RevertSP Eradicates Personalization & Band MEKs',
        explanation:
          'Invoking RevertSP (00000006 00000011) within an authenticated Locking SP session runs the ActiveDataRemovalMechanism (Crypto Erase / Block Erase / Overwrite), zeroizes all band MEKs (optionally preserving K_AES_256_GlobalRange_Key only when KeepGlobalRangeKey=TRUE and GlobalRange is unlocked), erases Locking SP personalization, and returns Locking SP to Manufactured-Inactive.',
        focusEntityId: 'tcg-locking-sp',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'tcg-session-manager',
          'tcg-admin-sp',
          'tcg-locking-sp',
          'crypto-xts-aes-engine',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-tcg-sess',
          'bus-tcg-sess-to-admin',
          'bus-tcg-sess-to-locking',
          'bus-locking-to-xts',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'tcg-admin-sp',
            kind: 'MappingTable',
            summary: 'Locking SP reverted to Manufactured-Inactive',
            mappingUpdates: [
              {
                entryId: 'locking-sp-obj',
                targetValue: 'Manufactured-Inactive',
                targetHex: 'LockingEnabled=0',
                status: 'pending',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'tcg-locking-sp',
            kind: 'MappingTable',
            summary: 'Locking Range 1 & 2 personalization cleared via RevertSP',
            mappingUpdates: [
              {
                entryId: 'lock-range-1',
                meta: 'Reverted to Original Factory State',
                status: 'invalidated',
                mutated: true,
              },
              {
                entryId: 'lock-global-range',
                meta: 'Unlocked | KeepGlobalRangeKey policy evaluated',
                status: 'valid',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'crypto-xts-aes-engine',
            kind: 'CellMatrix',
            summary: 'Band MEK keyslots zeroized on RevertSP',
            cellUpdates: [
              { cellId: 'mek-slot-01', state: 'zeroized', mutated: true },
              { cellId: 'mek-slot-02', state: 'zeroized', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Complete Protocol Reset via TPER_RESET',
            condition: 'cleanup',
            targetStepId: 'tcg-step-6-tper-reset',
          },
        ],
        whenParams: { eraseAction: 'revert-sp' },
        specOverlays: [
          {
            specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
            sectionRef: 'Section 5.1.3 (RevertSP – Base Template SP Method)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'RevertSP & KeepGlobalRangeKey',
                value: 'Method 00000006 00000011 | Param 0x060000',
                description:
                  'Fails with FAIL if KeepGlobalRangeKey=TRUE while GlobalRange is both ReadLocked and WriteLocked.',
              },
            ],
            notes:
              'If interrupted by reset/power loss, Supported Data Removal Mechanism sets Data Removal Operation Interrupted.',
            sourceCitation: 'TCG Opal v2.30, Sec 5.1.3 (pp. 94–95)',
          },
        ],
        sourceCitation: 'TCG Opal v2.30, Sec 5.1.3 (pp. 94–95)',
      },
      {
        id: 'tcg-step-5-psid-revert',
        title: 'Admin SP PSID Revert Restores Original Factory State',
        explanation:
          'When SID credentials are lost, the administrator reads the 32-character PSID (>=160-bit entropy excluding ambiguous I, l, O, o, 0, 1 per OCP TCG-PSID-1..5) from the physical drive label and invokes AdminSP.Revert() authenticated as PSID (verified against the stored KDF hash). The TPer executes ActiveDataRemovalMechanism, zeroizes every hardware MEK including GlobalRange, clears all personalization, and re-enables Security Protocol EEh if previously locked out.',
        focusEntityId: 'tcg-admin-sp',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'tcg-session-manager',
          'tcg-admin-sp',
          'crypto-xts-aes-engine',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-tcg-sess',
          'bus-tcg-sess-to-admin',
          'bus-admin-to-xts',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'tcg-admin-sp',
            kind: 'MappingTable',
            summary: 'PSID verified via KDF; Admin SP & Locking SP reverted to Original Factory State',
            mappingUpdates: [
              {
                entryId: 'auth-psid',
                targetValue: 'PSID Revert Executed',
                status: 'hit',
                mutated: true,
              },
              {
                entryId: 'locking-sp-obj',
                targetValue: 'Manufactured-Inactive',
                targetHex: 'LockingEnabled=0',
                status: 'pending',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'crypto-xts-aes-engine',
            kind: 'CellMatrix',
            summary: 'All hardware AES-XTS-256 MEK keyslots zeroized',
            cellUpdates: [
              { cellId: 'mek-slot-00', state: 'zeroized', mutated: true },
              { cellId: 'mek-slot-01', state: 'zeroized', mutated: true },
              { cellId: 'mek-slot-04', state: 'zeroized', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Complete Protocol Reset via TPER_RESET',
            condition: 'cleanup',
            targetStepId: 'tcg-step-6-tper-reset',
          },
        ],
        whenParams: { eraseAction: 'psid-revert' },
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 12.1 (SEC-51) & Section 12.5.8 (TCG-PSID-1..5)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'PSID Entropy & Storage',
                value: '32 ASCII chars (>=160b entropy), Hash/KDF only',
                description:
                  'PSID never stored in recoverable form in firmware; AdminSP.Revert eradicates all MEKs and restores Original Factory State.',
              },
            ],
            notes:
              'Per OCP SEC-51 (p. 254), Revert also restores Security Protocol EEh if previously disabled.',
            sourceCitation:
              'TCG Opal v2.30, Sec 5.1.2 (pp. 93–94); OCP DSSD v2.8, Sec 12.1 SEC-51 (p. 254) & Sec 12.5.8 (p. 265)',
          },
        ],
        sourceCitation:
          'TCG Opal v2.30, Sec 5.1.2 (pp. 93–94); OCP DSSD v2.8, Sec 12.1 & 12.5.8 (pp. 254, 265)',
      },
      {
        id: 'tcg-step-6-tper-reset',
        title: 'TPER_RESET (SECP 02h / ComID 0004h) & LockOnReset Enforcement',
        explanation:
          'Issuing IF-SEND with Security Protocol 02h, ComID 0x0004, and non-zero Transfer Length executes TPER_RESET (with no IF-RECV response): all dynamic ComIDs return Inactive, all open sessions/uncommitted transactions abort, and Locking objects containing Programmatic in LockOnReset re-assert ReadLocked=TRUE and WriteLocked=TRUE (while Power Cycle / PERST# enforces Power Cycle / Hardware Reset LockOnReset policies).',
        focusEntityId: 'tcg-session-manager',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-bar0-registers',
          'nvme-controller',
          'tcg-session-manager',
          'tcg-locking-sp',
          'crypto-xts-aes-engine',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-tcg-sess',
          'bus-tcg-sess-to-locking',
          'bus-locking-to-xts',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'tcg-session-manager',
            kind: 'BitfieldStrip',
            summary: 'TPER_RESET (SECP=02h, ComID=0004h) reset synchronous protocol stacks',
            bitfieldUpdates: [
              { fieldId: 'tcg-cp-comid', valueHex: '0004h', mutated: true },
              { fieldId: 'tcg-cp-length', valueHex: '00000000h', mutated: true },
            ],
          },
          {
            targetEntityId: 'tcg-locking-sp',
            kind: 'MappingTable',
            summary: 'Programmatic LockOnReset & DoneOnReset enforced across bands',
            mappingUpdates: [
              {
                entryId: 'lock-mbr-ctrl',
                targetHex: 'Enable=F, Done=F',
                status: 'invalidated',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'TCG Storage Security Subsystem Class (SSC): Opal, Version 2.30',
            sectionRef: 'Section 3.2.3 (Table 13: TPER_RESET Command)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'TPER_RESET (SECP 02h)',
                value: 'IF-SEND | Protocol ID=0x02 | ComID=0x0004 | TL > 0',
                description:
                  'Aborts all open sessions, invalidates TCG buffers, and enforces Programmatic LockOnReset/DoneOnReset.',
              },
            ],
            notes:
              'If TPER_RESET is disabled by configuration, the TPer aborts it with Other Invalid Command Parameter.',
            sourceCitation: 'TCG Opal v2.30, Sec 3.2.3 Table 13 (pp. 28–29)',
          },
        ],
        sourceCitation: 'TCG Opal v2.30, Sec 3.2.3 Table 13 (pp. 28–29)',
      },
    ],
    sourceCitation:
      'TCG Opal v2.30, Sec 3–5 (pp. 19–98); TCG Core v2.01, Sec 3.2.3 (pp. 39–44); NVMe Base Rev 2.4, Sec 5.2.28–29 (pp. 480–482); OCP DSSD v2.8, Sec 12.5 (pp. 261–265)',
  },

  {
    id: 'flow-spdm-secure-boot-lockdown',
    title: 'DICE Secure Boot, SPDM 1.4 Attestation & Command Lockdown',
    domain: 'oob-security-crypto',
    summary:
      'Immutable ROM CRTM & CNSA 1.0/2.0 (ML-DSA-87) Secure Boot, SPDM 1.4.1 dual-bank cert/measurement attestation over PCIe DOE or MCTP, hitless FW measurement update, and OOB Command/Feature Lockdown (Log 14h).',
    triggerPaths: ['pcie-doe-mailbox', 'mctp-oob'],
    parameters: [
      {
        id: 'certBank',
        label: 'SPDM Dual-Bank Cert Slot',
        type: 'enum',
        defaultValue: 'cnsa2-pqc',
        options: [
          {
            value: 'cnsa2-pqc',
            label: 'Bank 1: CNSA 2.0 (ML-DSA-87)',
            description: 'Post-quantum ML-DSA-87 certificate chain & signed measurements (SPDM-20)',
          },
          {
            value: 'cnsa1-classical',
            label: 'Bank 0: CNSA 1.0 (ECDSA/RSA)',
            description: 'Classical ECDSA/RSA AliasCert chain with big-endian r||s signatures',
          },
        ],
      },
      {
        id: 'lockdownScope',
        label: 'Lockdown Interface Policy',
        type: 'enum',
        defaultValue: 'inband-sanitize-fw',
        options: [
          {
            value: 'inband-sanitize-fw',
            label: 'Lockdown In-Band Admin SQ (IFC=00b)',
            description: 'Blocks in-band Sanitize (84h)/FW Commit (10h) while preserving OOB ME',
          },
          {
            value: 'oob-mi-also',
            label: 'Lockdown Admin SQ + OOB ME (IFC=01b)',
            description: 'Freezes prohibited opcodes on both Admin SQ and OOB ME until power cycle',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'spdm-step-1-crtm-boot',
        title: 'Immutable ROM CRTM, CNSA 1.0/2.0 Verify & DICE Measurements',
        explanation:
          'At power-on, the immutable ROM Core Root of Trust for Measurement (CRTM) verifies mutable firmware signatures using immutable public keys compliant with both CNSA 1.0 (SBT-1) and post-quantum CNSA 2.0 ML-DSA-87 (SBT-4), enforcing Security Version Number (SVN) anti-rollback (FWUP-8). The DICE engine derives layered AliasCert/DeviceCert identities and latches measurement digests for 00h (ROM), 01h (mutable FW), 02h (HW straps/debug), 03h (FW policy), and 08h (Hash-Extend Measurement HEM), becoming SPDM-ready within <= 2 seconds (SPDM-11).',
        focusEntityId: 'spdm-dice-rot',
        activeEntityIds: ['spdm-dice-rot', 'ocp-firmware-boot-slot'],
        activeLinkIds: ['bus-fw-to-spdm'],
        stateVisualPatches: [
          {
            targetEntityId: 'spdm-dice-rot',
            kind: 'CellMatrix',
            summary: 'DICE CRTM latched ROM (00h), FW (01h), Straps (02h), Policy (03h) & HEM (08h)',
            cellUpdates: [
              { cellId: 'spdm-meas-00', state: 'verified', mutated: true },
              { cellId: 'spdm-meas-01', state: 'measured', mutated: true },
              { cellId: 'spdm-meas-02', state: 'measured', mutated: true },
              { cellId: 'spdm-meas-03', state: 'measured', mutated: true },
              { cellId: 'spdm-meas-08', state: 'verified', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Attest In-Band via PCIe DOE (002Eh)',
            condition: 'triggerPath == pcie-doe-mailbox',
            targetStepId: 'spdm-step-2-doe-transport',
          },
          {
            label: 'Attest OOB via MCTP (SMBus/I3C/VDM)',
            condition: 'triggerPath == mctp-oob',
            targetStepId: 'spdm-step-2-mctp-transport',
          },
        ],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 12.2 (SBT-1..5) & Section 12.3 (SPDM-11, SFM-1)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SBT-1..5 Secure Boot & DICE',
                value: 'CNSA 1.0 + CNSA 2.0 | TCG DICE v1.0 R0.91+',
                description:
                  'Immutable ROM CRTM with immutable public keys, SVN anti-rollback, and SPDM readiness <= 2 s after main power.',
              },
            ],
            notes:
              'SFM-1 requires Digest measurements 01h (mutable firmware) and 08h (HEM), alongside recommended 00h, 02h, and 03h.',
            sourceCitation:
              'OCP DSSD v2.8, Sec 12.2 SBT-1..5 (pp. 254–255), Sec 12.3 SPDM-11 (p. 255) & SFM-1 (pp. 259–260)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8, Sec 12.2–12.3 (pp. 254–260)',
      },
      {
        id: 'spdm-step-2-doe-transport',
        title: 'PCIe DOE Extended Cap (002Eh) Streams CMA/SPDM Objects',
        explanation:
          'For host-side attestation, system firmware or the OS driver writes PCI-SIG CMA/SPDM Data Objects (Vendor ID 0001h) DW-by-DW into the DOE Write Data Mailbox (+10h) of PCIe Extended Capability 002Eh, sets DOE Go (+08h[31]), waits for DOE Busy (+0Ch[0]) to clear and Data Object Ready (+0Ch[31]) or MSI-X interrupt, and drains the SPDM response via DOE Read Data Mailbox (+14h).',
        focusEntityId: 'pcie-doe-mailbox',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-config-space',
          'pcie-doe-mailbox',
          'spdm-dice-rot',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-tl-to-config',
          'bus-config-to-doe',
          'bus-doe-to-spdm',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-doe-mailbox',
            kind: 'BitfieldStrip',
            summary: 'DOE Mailbox (Ext Cap 002Eh) active for CMA/SPDM Data Object exchange',
            bitfieldUpdates: [
              { fieldId: 'doe-ctl-go', valueHex: '0x1', valueBin: '1', mutated: true },
              { fieldId: 'doe-busy', valueHex: '0x0', valueBin: '0', mutated: true },
              { fieldId: 'doe-ready', valueHex: '0x1', valueBin: '1', mutated: true },
              { fieldId: 'doe-proto-type', valueHex: '0x001', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-config-space',
            kind: 'MappingTable',
            summary: 'CfgRd0/CfgWr0 targeting DOE Extended Cap 002Eh',
            mappingUpdates: [
              {
                entryId: 'cfg-ext-doe',
                status: 'hit',
                meta: 'CMA-SPDM Data Object streaming (+10h/+14h)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Run SPDM 1.4.1 Handshake',
            condition: 'triggerPath == pcie-doe-mailbox',
            targetStepId: 'spdm-step-3-spdm-handshake',
          },
        ],
        whenTriggerPaths: ['pcie-doe-mailbox'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 12.3 (SPDM-2, SPDM-5) & PCIe Base 6.0 Section 6.30 / 7.9.24',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'PCIe DOE Rev 1.1 (Ext Cap 002Eh)',
                offset: '+08h Control, +0Ch Status, +10h/+14h Mailboxes',
                description:
                  'Carries PCI-SIG CMA/SPDM attestation objects in-band over Config Space CfgRd0/CfgWr0.',
              },
            ],
            notes:
              'DOE handles 2 DW..256K DW objects; DataTransferSize must be >= 16 KiB per SPDM-14.',
            sourceCitation:
              'OCP DSSD v2.8, Sec 12.3 SPDM-2/5/14 (pp. 255–256); PCIe Base 6.0, Sec 6.30 & 7.9.24 (pp. 843–847, 1295–1299)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8, Sec 12.3 (pp. 255–256); PCIe Base 6.0, Sec 6.30 & 7.9.24 (pp. 843–847, 1295–1299)',
      },
      {
        id: 'spdm-step-2-mctp-transport',
        title: 'MCTP (SMBus/I3C/PCIe VDM) Streams SPDM 1.4.1 & Secured Messages',
        explanation:
          'Out-of-band, the BMC exchanges DMTF SPDM 1.4.1 messages (DSP0276 v1.0.2+) and Secured Messages (DSP0277 v1.1.1+) over MCTP bound to 2-Wire SMBus/I2C, MIPI I3C (12.5 MHz SDR), or PCIe VDM, enforcing < 40 ms SPDM MCTP interpacket delay (SPDM-12) and >= 16 KiB DataTransferSize (SPDM-14).',
        focusEntityId: 'nvme-mi-mctp-transport',
        activeEntityIds: ['host-bmc', 'nvme-mi-mctp-transport', 'spdm-dice-rot'],
        activeLinkIds: ['bus-bmc-to-nvme-mi', 'bus-mctp-to-spdm'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-mi-mctp-transport',
            kind: 'BitfieldStrip',
            summary: 'MCTP carrying SPDM / Secured Message packets (<40ms interpacket delay)',
            bitfieldUpdates: [
              { fieldId: 'mctp-som', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'mctp-eom', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'mctp-msgtag', valueHex: '3h', valueBin: '011', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Run SPDM 1.4.1 Handshake',
            condition: 'triggerPath == mctp-oob',
            targetStepId: 'spdm-step-3-spdm-handshake',
          },
        ],
        whenTriggerPaths: ['mctp-oob'],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 12.3 (SPDM-3, SPDM-4, SPDM-7, SPDM-9, SPDM-12, SPDM-21)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SPDM over MCTP Bindings',
                value: 'DSP0276 v1.0.2+ & DSP0277 v1.1.1+',
                description:
                  'Supports SPDM over MCTP SMBus/I2C, I3C, and PCIe VDM with < 40 ms interpacket delay.',
              },
            ],
            notes:
              'If the device is busy it returns ERROR Busy (3h) rather than silently dropping the request (SPDM-18).',
            sourceCitation:
              'OCP DSSD v2.8, Sec 12.3 SPDM-3/4/7/9/12/18/21 (pp. 255–257)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8, Sec 12.3 (pp. 255–257)',
      },
      {
        id: 'spdm-step-3-spdm-handshake',
        title: 'SPDM GET_VERSION, GET_CAPABILITIES & NEGOTIATE_ALGORITHMS',
        explanation:
          'The Requester executes GET_VERSION (negotiating SPDM 1.4.1, backwards-compatible to 1.1+; out-of-order messages return ERROR RequestResynch 43h), GET_CAPABILITIES (requiring CERT_CAP=1, CHAL_CAP=1, MEAS_CAP=10b, ENCRYPT_CAP=1, KEY_EX_CAP=1, HBEAT_CAP=1, KEY_UPD_CAP=1, CHUNK_CAP=1, MEL_CAP=1, EVENT_CAP=1, while prohibiting HANDSHAKE_IN_THE_CLEAR_CAP=0b and PUB_KEY_ID_CAP=0b), and NEGOTIATE_ALGORITHMS.',
        focusEntityId: 'spdm-dice-rot',
        activeEntityIds: ['pcie-doe-mailbox', 'spdm-dice-rot', 'nvme-mi-mctp-transport'],
        activeLinkIds: ['bus-doe-to-spdm', 'bus-mctp-to-spdm'],
        stateVisualPatches: [
          {
            targetEntityId: 'spdm-dice-rot',
            kind: 'CellMatrix',
            summary: 'SPDM 1.4.1 capabilities & classical/PQC algorithms negotiated',
            cellUpdates: [
              { cellId: 'spdm-bank0-cert', state: 'active-bank', mutated: true },
              { cellId: 'spdm-bank1-cert', state: 'active-bank', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Verify CNSA 2.0 ML-DSA-87 Bank 1',
            condition: 'certBank == cnsa2-pqc',
            targetStepId: 'spdm-step-4-cert-pqc',
          },
          {
            label: 'Verify CNSA 1.0 Classical Bank 0',
            condition: 'certBank == cnsa1-classical',
            targetStepId: 'spdm-step-4-cert-classical',
          },
        ],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 12.3 (SPDM-1, SPDM-15, SPDM-19, SPDM-22)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Mandatory SPDM Capabilities (SPDM-22)',
                value: 'CERT/CHAL/ENCRYPT/KEY_EX/CHUNK/MEL/EVENT=1; MEAS=10b',
                description:
                  'Prohibits HANDSHAKE_IN_THE_CLEAR_CAP (0b), PUB_KEY_ID_CAP (0b), and ENDPOINT_INFO (07h).',
              },
            ],
            notes:
              'Out-of-order SPDM requests trigger ERROR RequestResynch (43h) until GET_VERSION re-synchronizes state.',
            sourceCitation:
              'OCP DSSD v2.8, Sec 12.3 SPDM-1/15/19/22 (pp. 255–258)',
          },
        ],
        sourceCitation: 'OCP DSSD v2.8, Sec 12.3 (pp. 255–258)',
      },
      {
        id: 'spdm-step-4-cert-pqc',
        title: 'Bank 1 CNSA 2.0 (ML-DSA-87) Cert Chain, Challenge & CoRIM Verify',
        explanation:
          'Selecting SPDM dual-bank slot Bank 1 (SPDM-20), the Requester retrieves GET_DIGESTS and GET_CERTIFICATE carrying the post-quantum CNSA 2.0 ML-DSA-87 chain rooted in the Vendor Root CA (CERT-2), checking immutable hardware identity OID (CERT-5), mutable cert OID (CERT-6), and DMTF SAN otherName matching Identify Serial/Model and PCI VID (CERT-1). It then verifies signed CHALLENGE_AUTH and GET_MEASUREMENTS (00h..08h) against the COSE-signed IETF CoRIM (CoMID/CoSWID per SFM-4..9), optionally establishing a KEY_EXCHANGE/FINISH encrypted session.',
        focusEntityId: 'spdm-dice-rot',
        activeEntityIds: ['spdm-dice-rot', 'pcie-doe-mailbox'],
        activeLinkIds: ['bus-doe-to-spdm'],
        stateVisualPatches: [
          {
            targetEntityId: 'spdm-dice-rot',
            kind: 'CellMatrix',
            summary: 'Bank 1 CNSA 2.0 (ML-DSA-87) cert chain & CoRIM measurements verified',
            cellUpdates: [
              {
                cellId: 'spdm-bank1-cert',
                state: 'verified',
                tooltip: 'SPDM-20 Bank 1 CNSA 2.0 ML-DSA-87 chain verified to Vendor Root CA',
                mutated: true,
              },
              {
                cellId: 'spdm-corim',
                state: 'verified',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Hitless FW Activation & Measurement Refresh',
            condition: 'firmware updated via CA=011b',
            targetStepId: 'spdm-step-5-fw-hitless-measure',
          },
        ],
        whenParams: { certBank: 'cnsa2-pqc' },
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 12.3 (SPDM-20), Section 12.3.1 (CERT-1..6) & Section 12.3.2 (SFM-1..9)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Dual-Bank PQC Chain & DMTF SAN OID (SPDM-20 / CERT-1)',
                value: 'Bank 1 ML-DSA-87 + DMTF-serialNumber/product/manufacturer',
                description:
                  'Leaf cert SAN matches Identify Serial/Model & PCI VID; self-signed certs prohibited (CERT-3).',
              },
              {
                name: 'IETF CoRIM / COSE Reference Integrity Manifest',
                value: 'CoMID / CoSWID (RFC 9052 / 9053)',
                description:
                  'Product-family RIM signed by vendor Root CA chain with no instance-specific Serial/UUID.',
              },
            ],
            notes:
              'SPDM-20 mandates dual-bank certificate slots supporting both classical and CNSA 2.0 ML-DSA-87 chains.',
            sourceCitation:
              'OCP DSSD v2.8, Sec 12.3 SPDM-20 (p. 257), Sec 12.3.1 CERT-1..6 (p. 259), Sec 12.3.2 SFM-1..9 (pp. 259–260)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8, Sec 12.3, 12.3.1 & 12.3.2 (pp. 257–260)',
      },
      {
        id: 'spdm-step-4-cert-classical',
        title: 'Bank 0 CNSA 1.0 (ECDSA/RSA) Cert Chain, Challenge & CoRIM Verify',
        explanation:
          'Selecting SPDM dual-bank slot Bank 0 (SPDM-20), the Requester retrieves GET_DIGESTS and GET_CERTIFICATE carrying the classical CNSA 1.0 ECDSA/RSA AliasCert/DeviceCert chain rooted in the Vendor Root CA (CERT-2), verifying DMTF SAN fields (CERT-1) and big-endian ECDSA r||s signature order (SPDM-17). It then verifies CHALLENGE_AUTH and signed GET_MEASUREMENTS (00h..08h) against the COSE-signed IETF CoRIM (SFM-4..9), optionally establishing a KEY_EXCHANGE/FINISH session.',
        focusEntityId: 'spdm-dice-rot',
        activeEntityIds: ['spdm-dice-rot', 'pcie-doe-mailbox'],
        activeLinkIds: ['bus-doe-to-spdm'],
        stateVisualPatches: [
          {
            targetEntityId: 'spdm-dice-rot',
            kind: 'CellMatrix',
            summary: 'Bank 0 CNSA 1.0 (ECDSA/RSA) AliasCert & CoRIM measurements verified',
            cellUpdates: [
              {
                cellId: 'spdm-bank0-cert',
                state: 'verified',
                tooltip: 'Bank 0 classical ECDSA/RSA AliasCert verified (big-endian r||s)',
                mutated: true,
              },
              {
                cellId: 'spdm-corim',
                state: 'verified',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Hitless FW Activation & Measurement Refresh',
            condition: 'firmware updated via CA=011b',
            targetStepId: 'spdm-step-5-fw-hitless-measure',
          },
        ],
        whenParams: { certBank: 'cnsa1-classical' },
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 12.3 (SPDM-17, SPDM-20), Section 12.3.1 (CERT-1..6) & Section 12.3.2 (SFM-1..9)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'AliasCert / DeviceCert (CERT-1..6, SPDM-17)',
                value: 'Slot 0 Bank 0 ECDSA/RSA (Big-Endian r||s)',
                description:
                  'Slot 0 AliasCert/DeviceCert carries hardware identity OID (CERT-5) and mutable cert OID (CERT-6).',
              },
            ],
            notes:
              'ECDSA signatures follow SPDM 1.2.2+ big-endian r followed by s byte ordering even on SPDM 1.1 links (SPDM-17).',
            sourceCitation:
              'OCP DSSD v2.8, Sec 12.3 SPDM-17/20 (p. 257), Sec 12.3.1 CERT-1..6 (p. 259), Sec 12.3.2 SFM-1..9 (pp. 259–260)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8, Sec 12.3, 12.3.1 & 12.3.2 (pp. 257–260)',
      },
      {
        id: 'spdm-step-5-fw-hitless-measure',
        title: 'Hitless Firmware Activation (CA=011b) & Live SPDM Measurement Update',
        explanation:
          'When an operator commits a signed firmware slot with Commit Action CA=011b (activate immediately without reset, MTFA <= 1 s per OCP FWUP-3/7/11), the device validates the CNSA 1.0/2.0 signature and SVN anti-rollback (rejecting downgrades with SC=13h), records Persistent Event Log 0Dh Event 02h, and immediately updates SPDM Measurement Blocks 01h (mutable firmware) and 08h (HEM) without requiring a power cycle or reset (SFM-2).',
        focusEntityId: 'ocp-firmware-boot-slot',
        activeEntityIds: ['nvme-controller', 'ocp-firmware-boot-slot', 'spdm-dice-rot'],
        activeLinkIds: ['bus-ctrl-to-fw-slot', 'bus-fw-to-spdm'],
        stateVisualPatches: [
          {
            targetEntityId: 'ocp-firmware-boot-slot',
            kind: 'RingBuffer',
            summary: 'Hitless activation switched active slot to Slot 2 (1.5.0, SVN=3)',
            pointerUpdates: [
              { pointerId: 'fw-active-slot', index: 1 },
              { pointerId: 'fw-next-slot', index: 0 },
            ],
            slotUpdates: [
              {
                index: 1,
                label: 'Slot 2 (1.5.0)',
                hex: 'CAFS=2h | SVN=3',
                state: 'active',
                meta: 'Hitless active (CA=011b, MTFA<=1s)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'spdm-dice-rot',
            kind: 'CellMatrix',
            summary: 'Mutable FW (01h) & HEM (08h) measurements refreshed without reset (SFM-2)',
            cellUpdates: [
              {
                cellId: 'spdm-meas-01',
                state: 'active-bank',
                tooltip: '01h updated immediately to FW 1.5.0 digest (SFM-2)',
                mutated: true,
              },
              {
                cellId: 'spdm-meas-08',
                state: 'active-bank',
                tooltip: '08h Hash-Extend Measurement extended for FW 1.5.0',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Lockdown In-Band Admin SQ Only (IFC=00b)',
            condition: 'lockdownScope == inband-sanitize-fw',
            targetStepId: 'spdm-step-6-lockdown-inband',
          },
          {
            label: 'Lockdown Admin SQ + OOB ME (IFC=01b)',
            condition: 'lockdownScope == oob-mi-also',
            targetStepId: 'spdm-step-6-lockdown-both',
          },
        ],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 4.11 (FWUP-3/7/8/11/32) & Section 12.3.2 (SFM-2)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SFM-2 Live Measurement Update',
                value: 'CA=011b -> Immediate Meas 01h/08h Refresh',
                description:
                  'Measurements reflect the newly activated firmware immediately without reset; invalid signatures abort without disrupting active FW (FWUP-32).',
              },
            ],
            notes:
              'Firmware activation history is recorded in Persistent Event Log 0Dh Event 02h and Firmware Slot Log 03h.',
            sourceCitation:
              'OCP DSSD v2.8, Sec 4.11 (pp. 158–162) & Sec 12.3.2 SFM-2 (p. 260)',
          },
        ],
        sourceCitation:
          'OCP DSSD v2.8, Sec 4.11 (pp. 158–162) & Sec 12.3.2 (p. 260)',
      },
      {
        id: 'spdm-step-6-lockdown-inband',
        title: 'OOB Lockdown (Opcode 24h, IFC=00b) Prohibits In-Band Sanitize/FW',
        explanation:
          'After attestation succeeds, the BMC issues an out-of-band tunneled Lockdown command (Admin opcode 24h, CDW10 CSEL=0h NVM Subsystem, OFI=84h Sanitize / 10h FW Commit, IFC=00b Admin Submission Queue only, PRHBT=1b, SCP=0h Admin opcode). The controller records the prohibition in Command and Feature Lockdown Log Page 14h (CFILA.CS=01b) and aborts any host in-band Admin SQ attempt with status 23h (Command Prohibited by Command and Feature Lockdown), while the OOB Management Endpoint retains authority.',
        focusEntityId: 'nvme-lockdown-sanitize',
        activeEntityIds: [
          'host-bmc',
          'nvme-mi-mctp-transport',
          'nvme-mi-endpoint',
          'nvme-lockdown-sanitize',
          'nvme-controller',
          'nvme-admin-sq',
          'nvme-admin-cq',
        ],
        activeLinkIds: [
          'bus-bmc-to-nvme-mi',
          'bus-mctp-to-mi',
          'bus-mi-to-lockdown',
          'bus-lockdown-to-ctrl',
          'bus-ctrl-to-asq',
          'bus-ctrl-to-acq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-lockdown-sanitize',
            kind: 'BitfieldStrip',
            summary: 'Lockdown CDW10 armed: CSEL=0h, OFI=84h (Sanitize), IFC=00b (Admin SQ), PRHBT=1b, SCP=0h',
            bitfieldUpdates: [
              { fieldId: 'lkdn-csel', valueHex: '0h', valueBin: '0000', mutated: true },
              { fieldId: 'lkdn-ofi', valueHex: '84h', valueBin: '10000100', mutated: true },
              { fieldId: 'lkdn-ifc', valueHex: '0h', valueBin: '00', mutated: true },
              { fieldId: 'lkdn-prhbt', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'lkdn-scp', valueHex: '0h', valueBin: '0000', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'In-band Sanitize (84h) submitted on ASQ blocked by Lockdown policy',
            slotUpdates: [
              {
                index: 5,
                label: 'Sanitize (84h)',
                hex: '0x84',
                state: 'error',
                meta: 'Blocked by Lockdown (IFC=00b)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'ACQ CQE posted with SC=23h (Command Prohibited by Command and Feature Lockdown)',
            slotUpdates: [
              {
                index: 4,
                label: 'SC=23h Blocked',
                hex: '0x0023',
                state: 'error',
                meta: 'P=1 SCT=0 SC=23h Lockdown Abort',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { lockdownScope: 'inband-sanitize-fw' },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.16 (Figure 365), Section 5.2.13.1.20 (Log 14h) & Section 8.1.5',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'Lockdown CDW10 (Opcode 24h)',
                bits: 'CSEL[19:16]=0h, OFI[15:8]=84h, IFC[6:5]=00b, PRHBT[4]=1b, SCP[3:0]=0h',
                description:
                  'Prohibits opcode 84h on Admin SQ until power cycle or PRHBT=0b; Log 14h CS=01b lists Admin SQ prohibited opcodes.',
              },
            ],
            notes:
              'OCP DSSD v2.8 NVMe-MI-14 mandates OOB lockdown capability for all supported Admin commands and Features (including Lockdown itself).',
            sourceCitation:
              'NVMe Base Rev 2.4, Sec 5.2.13.1.20 Fig. 274–276 (pp. 305–307), Sec 5.2.16 Fig. 365 (pp. 431–432), Sec 8.1.5 (pp. 623–624); OCP DSSD v2.8 Sec 11.3 NVMe-MI-14 (p. 246)',
          },
        ],
        sourceCitation:
          'NVMe Base Rev 2.4, Sec 5.2.13.1.20 (pp. 305–307), Sec 5.2.16 (pp. 431–432), Sec 8.1.5 (pp. 623–624); OCP DSSD v2.8 Sec 11.3 (p. 246)',
      },
      {
        id: 'spdm-step-6-lockdown-both',
        title: 'Dual-Interface Lockdown (IFC=01b) Freezes Both Admin SQ & OOB ME',
        explanation:
          'When strict fleet freeze is required, Lockdown (Opcode 24h) is issued with IFC=01b (Admin Submission Queue and out-of-band Management Endpoint), PRHBT=1b, and SCP=0h/2h/3h (including locking down Lockdown 24h itself per OCP NVMe-MI-14). Log Page 14h reflects the entry in both CS=01b (Admin SQ) and CS=10b (OOB ME). Subsequent prohibited commands abort with SC=23h in-band and Access Denied out-of-band until NVM subsystem power cycle (or Lockdown Persistence Personality override).',
        focusEntityId: 'nvme-lockdown-sanitize',
        activeEntityIds: ['host-bmc', 'nvme-mi-mctp-transport', 'nvme-mi-endpoint', 'nvme-lockdown-sanitize', 'nvme-controller'],
        activeLinkIds: ['bus-bmc-to-nvme-mi', 'bus-mctp-to-mi', 'bus-mi-to-lockdown', 'bus-lockdown-to-ctrl'],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-lockdown-sanitize',
            kind: 'BitfieldStrip',
            summary: 'Lockdown CDW10 armed: CSEL=0h, OFI=24h, IFC=01b (Admin SQ + OOB ME), PRHBT=1b',
            bitfieldUpdates: [
              { fieldId: 'lkdn-csel', valueHex: '0h', valueBin: '0000', mutated: true },
              { fieldId: 'lkdn-ofi', valueHex: '24h', valueBin: '00100100', mutated: true },
              { fieldId: 'lkdn-ifc', valueHex: '1h', valueBin: '01', mutated: true },
              { fieldId: 'lkdn-prhbt', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'lkdn-scp', valueHex: '0h', valueBin: '0000', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-mi-endpoint',
            kind: 'BitfieldStrip',
            summary: 'OOB ME returns Access Denied Error Response for prohibited Admin/MI opcodes',
            bitfieldUpdates: [
              { fieldId: 'nmh-ror', valueHex: '1h', valueBin: '1', mutated: true },
              { fieldId: 'nmh-nmimt', valueHex: '2h', valueBin: '0010', mutated: true },
            ],
          },
        ],
        branches: [],
        whenParams: { lockdownScope: 'oob-mi-also' },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.16 (IFC=01b), Section 5.2.13.1.20 (Log 14h CS=10b) & Section 8.1.5',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'Dual-Interface Lockdown (IFC=01b)',
                bits: 'IFC[6:5]=01b, PRHBT[4]=1b',
                description:
                  'Prohibits target opcode/FID on both Admin SQ (SC=23h) and OOB ME (NVMe-MI Access Denied) until power cycle.',
              },
            ],
            notes:
              'If Lockdown itself (OFI=24h) is prohibited with IFC=01b, only an NVM subsystem power cycle (or persistent personality policy) lifts the freeze.',
            sourceCitation:
              'NVMe Base Rev 2.4, Sec 5.2.13.1.20 (pp. 305–307), Sec 5.2.16 (pp. 431–432), Sec 8.1.5 (pp. 623–624); NVMe-MI Rev 2.2 Sec 6.2 (p. 147)',
          },
        ],
        sourceCitation:
          'NVMe Base Rev 2.4, Sec 5.2.13.1.20 (pp. 305–307), Sec 5.2.16 (pp. 431–432), Sec 8.1.5 (pp. 623–624); NVMe-MI Rev 2.2 Sec 6.2 (p. 147)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8, Sec 4.11 & 12.1–12.3 (pp. 158–162, 249–260); PCIe Base 6.0, Sec 6.30 & 7.9.24 (pp. 843–847, 1295–1299); NVMe Base Rev 2.4, Sec 5.2.13.1.20, 5.2.16 & 8.1.5 (pp. 305–307, 431–432, 623–624)',
  },
];
