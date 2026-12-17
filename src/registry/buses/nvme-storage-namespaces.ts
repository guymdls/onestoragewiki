import { BusLink } from '../../schema/atlas';

export const buses: BusLink[] = [
  {
    id: 'bus-ctrl-to-ns',
    fromEntityId: 'nvme-controller',
    toEntityId: 'nvme-namespace',
    plane: 'in-band-data',
    label: 'NSID Command Dispatch & LBA Translation',
    protocolLayers: ['NVMe SQE (CDW1.NSID)', 'I/O Command Set (CSI)', 'Namespace Routing'],
    interconnectType: 'Controller AXI4-Stream Command Pipe',
    bandwidth: '64 GB/s',
    lanesOrWidth: '32-bit NSID + 64-bit SLBA',
    medium: 'on-die-crossbar',
    summary:
      'Routes I/O Submission Queue commands from the NVMe controller to the target attached namespace identified by NSID and its bound I/O Command Set.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.2.1 (Namespaces) & Section 5.2.24 (Namespace Attachment)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SQE CDW1 (NSID)',
            bits: '31:0',
            size: '4B',
            description:
              'Target Namespace Identifier; determines the associated I/O Command Set and namespace instance.',
          },
          {
            name: 'Identify CNS 02h / 07h / 08h',
            description:
              'Active Namespace ID list, CSI-specific Active NSID list, and I/O Command Set Independent Identify Namespace.',
          },
        ],
        notes:
          'The controller supports access to any attached namespace from any I/O Submission Queue; NSID=0h or unattached NSID aborts with Invalid Namespace or Format.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2.1 (p. 106) & Figure 336 (p. 364)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.2.1 (p. 106) & Section 5.2.24 (pp. 469-471)',
  },
  {
    id: 'bus-ns-to-pi',
    fromEntityId: 'nvme-namespace',
    toEntityId: 'nvme-pi-engine',
    plane: 'in-band-data',
    label: 'DIF/DIX 4K+64 Metadata & Guard/Ref Check',
    protocolLayers: ['NVM Command Set 1.3', 'LBAF (MTELBA / MS)', 'T10 PI (PRINFO / STC)'],
    interconnectType: 'Inline T10 DIF/DIX CRC-16/32C/64 Pipe',
    bandwidth: '64 GB/s Line-Rate',
    lanesOrWidth: '4 KiB LBA + 8B/16B/64B PI',
    medium: 'on-die-crossbar',
    summary:
      'Passes logical block data and metadata (extended LBA DIF or separate MPTR buffer DIX) through Guard CRC, Application Tag, and Reference/Storage Tag checking.',
    specOverlays: [
      {
        specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
        sectionRef: 'Section 2.1.5 (Figure 11/12) & Section 5.3 (End-to-end Data Protection)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Write/Read CDW12.PRINFO',
            bits: '29:26',
            size: '4b',
            description: 'PRACT (bit 29) and PRCHK [GRDCHK, ATCHK, RTCHK] (bits 28:26).',
          },
          {
            name: 'CDW2/3 & CDW14/15 Tags',
            description: 'LBTU/LBTL (LBST + ILBRT) and LBATM/LBAT.',
          },
        ],
        notes:
          'OCP DSSD v2.8 DIX-1 specifies 4K+64 (MSET=0b, PI=011b Type 3, GRDCHK=1b); DIF-1 specifies 512+8 (MSET=1b, PI=010b Type 2).',
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Section 2.1.5 (pp. 21-22) & Section 5.3 (pp. 130-151); OCP DSSD v2.8, Sections 6.2-6.3 (pp. 217-218)',
      },
    ],
    sourceCitation:
      'NVM Express NVM Command Set Specification, Revision 1.3, Section 5.3 (pp. 130-151); OCP Datacenter NVMe SSD Specification, Version 2.8, Sections 6.2-6.3 (pp. 217-218)',
  },
  {
    id: 'bus-ns-to-fdp-ruh',
    fromEntityId: 'nvme-namespace',
    toEntityId: 'nvme-fdp-ruh',
    plane: 'in-band-data',
    label: 'DSPEC Placement Handle -> Reclaim Unit Handle',
    protocolLayers: ['Data Placement Directive (02h)', 'Write CDW12/13 (DSPEC)', 'NS PHNDL Table'],
    interconnectType: 'FDP DSPEC Placement ID Lookup Bus',
    bandwidth: 'Line-Rate Cmd Dispatch',
    lanesOrWidth: '16-bit PID (RGID : PHNDL)',
    medium: 'on-die-crossbar',
    summary:
      'Translates a Write or Copy command Placement Identifier (CDW13.DSPEC = RGID + PHNDL) via the namespace Placement Handle List to the target Endurance Group RUH.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 8.1.9.4 (Data Placement Directive) & Section 8.1.12 (FDP)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'CDW12.DTYPE & CDW13.DSPEC',
            bits: '23:20 / 31:16',
            description:
              'DTYPE=02h enables Data Placement; DSPEC carries 16-bit PID (RGID[15:(16-RGIF)] + PHNDL[(15-RGIF):0]).',
          },
        ],
        notes:
          'If DTYPE=00h or ignored, Placement Handle 0h is used; if DSPEC PID is invalid, controller selects a valid RG/RUH and logs FDP Event 03h.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Figures 296-297 (pp. 321-322) & Section 8.1.12 (pp. 674-678)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 8.1.12 (pp. 674-678) & Figures 296-297 (pp. 321-322)',
  },
  {
    id: 'bus-fdp-ruh-to-ru',
    fromEntityId: 'nvme-fdp-ruh',
    toEntityId: 'nvme-fdp-reclaim-unit',
    plane: 'in-band-data',
    label: 'RU Allocation, Capacity Decrement & RU Rollover',
    protocolLayers: ['FDP RUH Binding', 'I/O Mgmt Send/Receive (MO=01h)', 'RUAMW Tracking'],
    interconnectType: 'FDP Superblock Stream Append Channel',
    bandwidth: '32 GB/s Sequential',
    lanesOrWidth: 'Multi-Plane Erase RU Stream',
    medium: 'flash-channel',
    summary:
      'Directs incoming write payload to the active Reclaim Unit referenced by the RUH, decrements RUAMW, and swaps to a fresh empty RU on capacity exhaustion or I/O Management Send.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.2.4, Section 7.3-7.4 (I/O Mgmt Receive/Send), Section 5.2.13.1.32',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'RUAMW (I/O Mgmt Receive Descriptor)',
            offset: '15:08',
            size: '8B',
            description: 'Remaining logical blocks writable in the bound Reclaim Unit.',
          },
          {
            name: 'I/O Mgmt Send MO=01h (RUH Update)',
            bits: '31:0',
            description:
              'Updates listed PIDs to reference fresh empty Reclaim Units; emits FDP Event 0h if previous RU was not full.',
          },
        ],
        notes:
          'A Reclaim Unit may only be referenced by at most one RUH at a time; overflow writes trigger implicit RUH rollover and FDP Event 81h.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2.4 (p. 110), Sections 7.3-7.4 (pp. 594-597), Section 5.2.13.1.32 (pp. 324-327)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.2.4 (p. 110), Sections 7.3-7.4 (pp. 594-597); NVM Command Set 1.3, Figure 21 (p. 26)',
  },
  {
    id: 'bus-fdp-to-eg',
    fromEntityId: 'nvme-fdp-subsystem',
    toEntityId: 'nvme-endurance-group',
    plane: 'control-admin',
    label: 'FDP Mode Config & Endurance Group Event Log',
    protocolLayers: ['Feature 1Dh / 1Eh', 'FDP Logs 20h-23h', 'Endurance Group Scope'],
    interconnectType: 'Endurance Group FDP Config & WAF Telemetry',
    bandwidth: 'Admin / Log Bus',
    lanesOrWidth: '16-bit ENDGID · 128-bit Stats',
    medium: 'on-die-crossbar',
    summary:
      'Applies Endurance-Group-wide FDP enablement and configuration index (Feature 1Dh) and feeds media wear/event metrics across FDP Logs 20h-23h and Endurance Group Log 09h.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.2.30.1.21-22 (Features 1Dh-1Eh) & Section 8.1.12',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Feature 1Dh (CDW11.ENDGID / CDW12.FDPCIDX, FDPE)',
            bits: '15:0',
            description:
              'Enables/disables FDP on ENDGID (requires zero namespaces in Endurance Group; clears Logs 22h & 23h on transition).',
          },
          {
            name: 'Log Pages 20h / 21h / 22h / 23h',
            description:
              'Targeted at Endurance Group via Command Dword 11 Log Specific Identifier (ENDGID).',
          },
        ],
        notes:
          'Log 22h tracks HBMW vs MBMW vs MBE across all namespaces in the Endurance Group.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Sections 5.2.13.1.29-32 (pp. 319-327) & Section 5.2.30.1.21 (pp. 506-507)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 5.2.30.1.21 (pp. 506-507) & Section 8.1.12 (pp. 673-674)',
  },
  {
    id: 'bus-eg-to-domain',
    fromEntityId: 'nvme-endurance-group',
    toEntityId: 'nvme-domain',
    plane: 'control-admin',
    label: 'Capacity Management & Endurance Boundary',
    protocolLayers: ['Capacity Management (20h)', 'Identify CNS 18h / 19h', 'Domain Scope'],
    interconnectType: 'Domain Capacity & Wear Isolation Bus',
    bandwidth: 'Admin Control Plane',
    lanesOrWidth: '16-bit DID · 128-bit Cap',
    medium: 'on-die-crossbar',
    summary:
      'Binds each Endurance Group to a single Domain (DID) and enforces MEGDC / Unallocated Domain Capacity limits during Create/Delete Endurance Group operations.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.2.3, Section 3.2.5 & Section 5.2.3 (Capacity Management)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Capacity Management CDW10 (OPER=1h/2h)',
            bits: '31:0',
            description:
              'OPER=1h Create Endurance Group within ELID=DID; OPER=2h Delete Endurance Group specified by ELID=ENDGID.',
          },
          {
            name: 'Log 09h Byte 07:06 (DID)',
            offset: '07:06',
            size: '2B',
            description: 'Reports the containing Domain Identifier for the Endurance Group.',
          },
        ],
        notes:
          'Domain division events restrict subsystem-wide format/sanitize operations and require capacity awareness per Domain.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2.3 (p. 108), Section 3.2.5 (pp. 111-114), Section 5.2.3 (pp. 217-220)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.2.5 (pp. 111-114) & Section 5.2.3 (pp. 217-220)',
  },
  {
    id: 'bus-ns-to-zns-kv',
    fromEntityId: 'nvme-namespace',
    toEntityId: 'nvme-zns-kv-extensions',
    plane: 'in-band-data',
    label: 'ZNS Zone State / KV Key Routing / Rate Limiter',
    protocolLayers: ['CSI 01h (KV) / 02h (ZNS)', 'Copy (19h) / DSM (09h)', 'Rate Limiting (28h)'],
    interconnectType: 'CSI Command Set & Rate-Limiter Pipe',
    bandwidth: '64 GB/s QoS-Gated',
    lanesOrWidth: 'CSI 00h/01h/02h + Feat 28h',
    medium: 'on-die-crossbar',
    summary:
      'Dispatches Zoned Namespace sequential/zone state operations, Key-Value namespace requests, NVM Copy/Dataset Management ranges, Directives, and Rate Limiting enforcement.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Figure 105 (ZNS Status B8h-BFh), Section 5.2.7-5.2.8 (Directives), Figure 337 (CSI)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'CSI Routing (00h / 01h / 02h)',
            description:
              'Associates namespace with NVM, Key Value (Feature 20h), or Zoned Namespace (Log BFh) command processing.',
          },
          {
            name: 'Feature 28h (Rate Limiting)',
            description: 'Enforces Hard (0h) or Soft (1h) BW and IOPS caps per target.',
          },
        ],
        notes:
          'ZNS commands violating zone write pointers or open/active zone limits abort with status codes B8h-BFh.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Figure 105 (p. 179) & Figure 337 (p. 366); NVM Command Set 1.3, Sections 3.3.2-3.3.3 & 4.1.3.9 (pp. 30-45, 73-74)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Figure 105 (p. 179) & Section 8.1.9 (pp. 642-653); NVM Express NVM Command Set Specification, Revision 1.3, Section 4.1.3.9 (pp. 73-74)',
  },
  {
    id: 'bus-ns-to-resv',
    fromEntityId: 'nvme-namespace',
    toEntityId: 'nvme-reservation-engine',
    plane: 'control-admin',
    label: 'Persistent Reservation & Exported NS Lock',
    protocolLayers: ['Reservation Acquire/Register/Release/Report', 'Log 80h / Features 82h-83h', 'Host ID'],
    interconnectType: 'Multi-Host Reservation Key Filter',
    bandwidth: 'Zero-Wait Key Match',
    lanesOrWidth: '128-bit HostID + 64-bit RKEY',
    medium: 'on-die-crossbar',
    summary:
      'Checks incoming namespace commands against registered Host Identifier keys and active Reservation Type, returning Reservation Conflict when unauthorized and logging unmasked events to Log 80h.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Sections 7.5-7.8 & Section 8.1.25 (Reservations)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'Reservation Commands (81h-84h)',
            description:
              '81h Reservation Register, 82h Reservation Report, 83h Reservation Acquire, 84h Reservation Release.',
          },
          {
            name: 'Log Page 80h (Reservation Notification)',
            description:
              'Queued notifications for Reservation Preempted (RESPRE), Released (RESREL), or Registration Preempted (REGPRE) unless masked by Feature 82h.',
          },
        ],
        notes:
          'Exported Namespaces and Dispersed Namespaces synchronize reservation keys across participating controllers and domains (DISNSRS bit 4).',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Sections 7.5-7.8 (pp. 597-601), Log 80h (pp. 338-339), Section 8.1.25 (pp. 727-735)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Sections 7.5-7.8 (pp. 597-601) & Section 8.1.25 (pp. 727-735)',
  },
];
