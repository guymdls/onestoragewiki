import { Entity } from '../../schema/atlas';

export const entities: Entity[] = [
  {
    id: 'nvme-storage-hierarchy',
    name: 'NVMe Storage Model Hierarchy',
    shortLabel: 'NVMe Storage Hierarchy',
    category: 'storage-root',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: null,
    zoneColor: '#2563EB',
    iconType: 'Layers',
    summary:
      'Hierarchical media and namespace organization: Domains -> Endurance Groups -> NVM Sets / Reclaim Groups -> Namespaces',
    deepDetails:
      'Top-level logical storage container in an NVM Express subsystem partitioning physical non-volatile media across failure/communication Domains, wear-leveling Endurance Groups, deterministic NVM Sets, Flexible Data Placement (FDP) Reclaim Groups/RUHs/RUs, and I/O Command Set Namespaces (CSI 00h NVM, 01h Key Value, 02h Zoned Namespace).',
    layoutTier: 3,
    layerKind: 'logical-plane',
    elevationTier: 1,
    physicalAnchorIds: ['ssd-soc-platform'],
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'Hierarchy', value: 'Domain -> EG -> NVM Set / RG -> NS' },
      { label: 'Command Sets', value: 'CSI 00h NVM · 01h KV · 02h ZNS' },
      { label: 'LBA Formats', value: '512B / 4 KiB + 0B, 8B, 64B Metadata' },
      { label: 'Factory Config', value: '1 Active NS @ SFF-8447 Max Cap' },
    ],
    metrics: [
      {
        label: 'LBA Format',
        shortLabel: '512B / 4K LBA',
        value: '512 B / 4 KiB IU aligned',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'OCP SECTOR-4 mandates 512 B and 4 KiB logical block sizes with SFF-8447 LBA counts',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification, Version 2.8, Sec. 4.14 SECTOR-3/4/5 (pp. 163-164)',
      },
      {
        label: 'MDTS',
        shortLabel: 'MDTS ≥ 256K',
        value: '≥ 256 KiB max transfer (OCP)',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Single-command maximum data transfer size mandated across active datacenter namespaces',
        sourceCitation: 'NVM Express Base Specification, Revision 2.4, Sec. 3.2 (pp. 106-114); OCP DSSD v2.8 Sec. 4.3 (p. 9)',
      },
    ],
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.2, 3.2.2-3.2.5 (Storage Model, NVM Sets, Endurance Groups, FDP, Domains)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'CSI (Command Set Identifier)',
            bits: '7:0',
            size: '1B',
            description:
              '00h = NVM Command Set; 01h = Key Value Command Set; 02h = Zoned Namespace Command Set; 03h = Subsystem Local Memory; 04h = Computational Programs.',
          },
          {
            name: 'I/O Command Set Vector (CNS 1Ch)',
            bits: '63:0',
            size: '8B',
            description:
              'Bit 0 NVMCS, Bit 1 KVCS, Bit 2 ZNSCS, Bit 3 SLMCS, Bit 4 CPNCS indicating simultaneously supported I/O Command Sets.',
          },
        ],
        notes:
          'A namespace is associated with exactly one I/O Command Set (determined by NSID) and, when containing formatted storage, is wholly contained within a single NVM Set and Endurance Group.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2 (pp. 106-114) & Figure 337 / Figure 355 (pp. 366, 425)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 4.14 (Sector Size and Namespace Support)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SECTOR-4',
            description: 'The device shall support 512 byte and 4096 byte logical block sizes.',
          },
          {
            name: 'SECTOR-3',
            description:
              'A new device shipped from the factory shall have one active Namespace whose size and capacity consume the maximum label capacity (SFF-8447).',
          },
        ],
        notes:
          'OCP DSSD v2.8 mandates SFF-8447 LBA count compliance across all supported LBA Formats.',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification, Version 2.8, Section 4.14 SECTOR-3/4/5 (pp. 163-164)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.2 (pp. 106-114); OCP Datacenter NVMe SSD Specification, Version 2.8, Section 4.14 (pp. 163-164)',
  },
  {
    id: 'nvme-domain',
    name: 'NVMe Domain & Capacity Management Unit',
    shortLabel: 'Domain (DID)',
    category: 'storage-domain',
    planeTags: ['control-admin', 'mutation-fault'],
    parentId: 'nvme-storage-hierarchy',
    physicalAnchorIds: ['ssd-soc-platform', 'nand-package'],
    zoneColor: '#0891B2',
    iconType: 'FolderTree',
    summary:
      'Power/wear isolation domain partitioning NVM subsystem capacity into Endurance Groups',
    deepDetails:
      'Smallest indivisible unit in an NVM subsystem sharing state (power, capacity, fault/communication boundaries). Multiple-domain subsystems set CTRATT.MDS=1, support Asymmetric Namespace Access (ANA) reporting, and report Domain Attributes Entries (DID, TDC, UDC, MEGDC) via Identify CNS 18h. Divisions occur when communication between domains is interrupted.',
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'Domain ID', value: '16-Bit DID (Identify CNS 18h)' },
      { label: 'Capacity Vec', value: '128-Bit TDC · UDC · Max EG (MEGDC)' },
      { label: 'Admin Opcode', value: 'Capacity Mgmt 20h (OPER 0h–5h)' },
      { label: 'Isolation', value: 'Power/Fault Boundary + ANA State' },
    ],
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Domain List & Capacity Partitioning (Identify CNS 18h)',
      subtitle: 'Domain Attributes Entries (Figure 351) & Capacity Management',
      sourceColumnLabel: 'Domain ID (DID)',
      targetColumnLabel: 'Total / Unalloc Capacity',
      metaColumnLabel: 'MEGDC / Division State',
      entries: [
        {
          id: 'dom-1',
          sourceKey: 'DID 0001h (Primary Domain)',
          sourceHex: '0x0001',
          targetValue: 'TDC 128 TB / UDC 8 TB',
          targetHex: '0x0001',
          meta: 'MEGDC 120 TB | Cooperating (MDS=1)',
          status: 'valid',
        },
        {
          id: 'dom-2',
          sourceKey: 'DID 0002h (Secondary Domain)',
          sourceHex: '0x0002',
          targetValue: 'TDC 64 TB / UDC 64 TB',
          targetHex: '0x0002',
          meta: 'MEGDC 64 TB | Cooperating (MDS=1)',
          status: 'valid',
        },
        {
          id: 'dom-ctrl-only',
          sourceKey: 'DID 0003h (Controller-Only)',
          sourceHex: '0x0003',
          targetValue: 'TDC 0 B / UDC 0 B',
          targetHex: '0x0000',
          meta: 'No Endurance Groups | Active',
          status: 'pending',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.2.5 (Domains and Divisions) & Section 5.2.14.2.15 (Domain List CNS 18h)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'DID (Domain Identifier)',
            offset: '01:00',
            size: '2B',
            description:
              'Unique 16-bit Domain Identifier within the NVM subsystem (0h when multiple domains are not supported).',
          },
          {
            name: 'TDC (Total Domain Capacity)',
            offset: '31:16',
            size: '16B',
            description: 'Total NVM capacity in this Domain in bytes.',
          },
          {
            name: 'UDC (Unallocated Domain Capacity)',
            offset: '47:32',
            size: '16B',
            description: 'Unallocated NVM capacity in this Domain in bytes.',
          },
          {
            name: 'MEGDC (Max Endurance Group Domain Capacity)',
            offset: '63:48',
            size: '16B',
            description: 'Maximum capacity of a single Endurance Group in this Domain in bytes.',
          },
        ],
        notes:
          'Capacity Management command (Opcode 20h) supports Select Capacity Configuration (OPER=0h), Create/Delete Endurance Group (OPER=1h/2h), Create/Delete NVM Set (OPER=3h/4h), and Restore Default (OPER=5h).',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2.5 (pp. 111-114), Figure 162 (pp. 217-218), Figure 351 (p. 423)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.2.5 (pp. 111-114) & Section 5.2.14.2.15 (pp. 422-423)',
  },
  {
    id: 'nvme-endurance-group',
    name: 'NVMe Endurance Group (EGID)',
    shortLabel: 'Endurance Group',
    category: 'storage-group',
    planeTags: ['control-admin', 'mutation-fault'],
    parentId: 'nvme-domain',
    physicalAnchorIds: ['ssd-ftl-engine', 'ssd-gc-wear-leveling', 'nand-package'],
    zoneColor: '#0284C7',
    iconType: 'HardDrive',
    summary:
      'Media wear-leveling boundary reporting Endurance Group Event Log and enabling FDP configurations',
    deepDetails:
      '16-bit identified (ENDGID != 0h) wear-management boundary residing wholly inside one Domain. Reports lifetime endurance telemetry via Log Page 09h (Endurance Group Information: EGCW, AVSP, AVSPT, PUSED, EE, DUR, DUW, MUW, MDIE, TEGCAP, UEGCAP) and aggregates async warnings into Log Page 0Fh when enabled by Feature 18h. Also serves as the scope for Flexible Data Placement (Feature 1Dh).',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'Group ID', value: '16-Bit ENDGID (CNS 19h · <= 2,047)' },
      { label: 'Wear Telemetry', value: 'Log 09h: AVSP/PUSED · DUW vs MUW' },
      { label: 'Critical Bits', value: 'EGCW: Spare Below · Degraded · RO' },
      { label: 'FDP Scope', value: 'Governs Feature 1Dh & Logs 20h–23h' },
    ],
    metrics: [
      {
        label: 'WAF Telemetry',
        shortLabel: 'WAF = MUW/DUW',
        value: 'Log 09h MUW / DUW ratio',
        category: 'endurance',
        highlight: true,
        benchmarkNote: 'Endurance Group Information Log 09h separates Media Units Written (MUW) from host Data Units Written (DUW)',
        sourceCitation: 'NVM Express Base Specification, Revision 2.4, Sec. 5.2.13.1.10 Fig. 225 (pp. 264-265)',
      },
      {
        label: 'Endurance Scale',
        shortLabel: '≤ 2,047 EGs',
        value: 'Up to 2,047 Endurance Groups (CNS 19h)',
        category: 'capacity',
        benchmarkNote: 'Reports normalized Percentage Used (PUSED) and Available Spare (AVSP) per JEDEC JESD218B-02',
        sourceCitation: 'NVM Express Base Specification, Revision 2.4, Sec. 3.2.3 & Fig. 225 (pp. 108-110, 264-265)',
      },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Endurance Group Critical Warning (Log Page 09h, Byte 00)',
      subtitle: 'Figure 225: Endurance Group Information Log Page (ENDGID = 0001h)',
      bitWidth: 8,
      fields: [
        {
          id: 'egcw-rsvd-hi',
          name: 'Reserved',
          msb: 7,
          lsb: 4,
          valueHex: '0x0',
          valueBin: '0000',
          description: 'Reserved bits (cleared to 0b).',
        },
        {
          id: 'egcw-egro',
          name: 'EGRO',
          msb: 3,
          lsb: 3,
          valueHex: '0x0',
          valueBin: '0',
          description:
            'Endurance Group Read-Only: 1b indicates all namespaces in Endurance Group placed in read-only mode (excluding write protect state).',
        },
        {
          id: 'egcw-egdr',
          name: 'EGDR',
          msb: 2,
          lsb: 2,
          valueHex: '0x0',
          valueBin: '0',
          description:
            'Endurance Group Degraded Reliability: 1b indicates reliability degraded due to significant media errors.',
        },
        {
          id: 'egcw-rsvd-1',
          name: 'Rsvd',
          msb: 1,
          lsb: 1,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Reserved bit.',
        },
        {
          id: 'egcw-egasb',
          name: 'EGASB',
          msb: 0,
          lsb: 0,
          valueHex: '0x0',
          valueBin: '0',
          description:
            'Endurance Group Available Spare Below: 1b indicates Available Spare (AVSP) has fallen below AVSPT threshold.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.2.3 & Section 5.2.13.1.10 (Endurance Group Information Log Page 09h)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'EGCW (Endurance Group Critical Warning)',
            offset: '00',
            bits: '7:0',
            size: '1B',
            description: 'Bit 0 EGASB, Bit 2 EGDR, Bit 3 EGRO.',
          },
          {
            name: 'AVSP / AVSPT / PUSED',
            offset: '05:03',
            size: '3B',
            description:
              'Normalized Available Spare (0-100%), Threshold (0-100%), and Percentage Used (JEDEC JESD218B-02).',
          },
          {
            name: 'DID (Domain Identifier)',
            offset: '07:06',
            size: '2B',
            description: 'Identifier of the Domain containing this Endurance Group.',
          },
          {
            name: 'DUW / MUW (Data / Media Units Written)',
            offset: '95:64',
            size: '32B',
            description:
              'Host data bytes written vs total media bytes written (including GC) in billions.',
          },
          {
            name: 'TEGCAP / UEGCAP',
            offset: '191:160',
            size: '32B',
            description: 'Total and Unallocated Endurance Group Capacity in bytes.',
          },
        ],
        notes:
          'Controller lists Endurance Group IDs via Identify CNS 19h (up to 2,047 entries) and configures async events via Feature 18h + Log 0Fh.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2.3 (pp. 108-110), Figure 225 (pp. 264-265), Section 5.2.30.1.17 (p. 504)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.2.3 (pp. 108-110) & Section 5.2.13.1.10 (pp. 263-265)',
  },
  {
    id: 'nvme-nvm-set',
    name: 'NVMe NVM Set & Predictable Latency Window',
    shortLabel: 'NVM Set / PLM',
    category: 'storage-group',
    planeTags: ['control-admin', 'in-band-data'],
    parentId: 'nvme-endurance-group',
    physicalAnchorIds: ['ssd-ftl-engine', 'nand-die'],
    zoneColor: '#0D9488',
    iconType: 'Sliders',
    summary:
      'Deterministic I/O isolation container supporting Predictable Latency Mode (DTWIN/NDWIN)',
    deepDetails:
      '16-bit identified (NVMSETID != 0h) logical/physical NVM partition inside a single Endurance Group. Namespaces created within an NVM Set inherit attributes such as Optimal Write Size (OWS) and Random 4 KiB Read Typical (R4KRT) reported in Identify CNS 04h. Supports Predictable Latency Mode (Features 13h/14h, Logs 0Ah/0Bh) alternating between Deterministic Window (DTWIN) and Non-Deterministic maintenance Window (NDWIN).',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'Set ID', value: '16-Bit NVMSETID (Identify CNS 04h)' },
      { label: 'Write Unit', value: 'Optimal Write Size (OWS -> NOWS)' },
      { label: 'PLM Windows', value: 'DTWIN Deterministic <-> NDWIN GC' },
      { label: 'PLM Controls', value: 'Features 13h/14h & Logs 0Ah/0Bh' },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Predictable Latency Per NVM Set Status & Events (Log 0Ah, Bytes 03:00)',
      subtitle: 'Figure 227: STSNVMS (00h) + Event Type ETYP (03:02h)',
      bitWidth: 32,
      fields: [
        {
          id: 'plm-deat',
          name: 'ETYP.DEAT',
          msb: 31,
          lsb: 31,
          valueHex: '0x0',
          valueBin: '0',
          description:
            'Deterministic Excursion Autonomous Transition (Bit 15 of ETYP): autonomous DTWIN->NDWIN transition due to excursion.',
        },
        {
          id: 'plm-mveat',
          name: 'ETYP.MVEAT',
          msb: 30,
          lsb: 30,
          valueHex: '0x0',
          valueBin: '0',
          description:
            'Max Value Exceeded Autonomous Transition (Bit 14 of ETYP): typical/maximum DTWIN reads, writes, or time exceeded.',
        },
        {
          id: 'plm-etyp-rsvd',
          name: 'ETYP.Rsvd',
          msb: 29,
          lsb: 19,
          valueHex: '0x0',
          description: 'Reserved Event Type bits (13:3 of ETYP).',
        },
        {
          id: 'plm-dttw',
          name: 'DTTW',
          msb: 18,
          lsb: 18,
          valueHex: '0x0',
          valueBin: '0',
          description: 'DTWIN Time Warning (Bit 2 of ETYP).',
        },
        {
          id: 'plm-dtww',
          name: 'DTWW',
          msb: 17,
          lsb: 17,
          valueHex: '0x0',
          valueBin: '0',
          description: 'DTWIN Writes Warning (Bit 1 of ETYP).',
        },
        {
          id: 'plm-dtrw',
          name: 'DTRW',
          msb: 16,
          lsb: 16,
          valueHex: '0x0',
          valueBin: '0',
          description: 'DTWIN Reads Warning (Bit 0 of ETYP).',
        },
        {
          id: 'plm-byte1-rsvd',
          name: 'Rsvd (Byte 01)',
          msb: 15,
          lsb: 8,
          valueHex: '0x00',
          description: 'Reserved byte 01 of Log Page 0Ah.',
        },
        {
          id: 'plm-sts-rsvd',
          name: 'STSNVMS.Rsvd',
          msb: 7,
          lsb: 3,
          valueHex: '0x0',
          description: 'Reserved bits 7:3 of STSNVMS.',
        },
        {
          id: 'plm-window',
          name: 'STSNVMS.PLMW',
          msb: 2,
          lsb: 0,
          valueHex: '0x1',
          valueBin: '001',
          description:
            'Predictable Latency Mode Window: 000b=Not used, 001b=Deterministic Window (DTWIN), 010b=Non-Deterministic Window (NDWIN).',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.2.2 (NVM Sets), Section 5.2.13.1.11 (Log 0Ah), Section 8.1.21 (PLM)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'NSETID / ENDGID (Identify CNS 04h)',
            offset: '03:00',
            size: '4B',
            description: 'NVM Set Identifier and parent Endurance Group Identifier.',
          },
          {
            name: 'OWS (Optimal Write Size)',
            offset: '15:12',
            size: '4B',
            description: 'Optimal write size in bytes inherited by created namespaces (NOWS).',
          },
          {
            name: 'DTWRT / DTWWT / DTWTM',
            offset: '55:32',
            size: '24B',
            description:
              'Typical 4 KiB random reads, Optimal Write Size writes, and max DTWIN duration (ms) in Log Page 0Ah.',
          },
          {
            name: 'DTWRE / DTWWE / DTWTE',
            offset: '151:128',
            size: '24B',
            description:
              'Monotonically decreasing reliable estimates remaining in current DTWIN.',
          },
        ],
        notes:
          'Features 13h (PLM Config) and 14h (PLM Window) switch the NVM Set between DTWIN and NDWIN (waiting at least NTWTML / NTWTMH ms for background GC/maintenance).',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2.2 (pp. 106-108), Figure 227 (pp. 266-267), Figure 345 (p. 415), Section 8.1.21 (pp. 708-711)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.2.2 (pp. 106-108), Section 5.2.13.1.11 (pp. 265-267), Section 8.1.21 (pp. 708-711)',
  },
  {
    id: 'nvme-namespace',
    name: 'NVM Namespace (NSID / NGUID / LBAF)',
    shortLabel: 'Namespace (NSID)',
    category: 'namespace-unit',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'nvme-nvm-set',
    physicalAnchorIds: ['ssd-ftl-engine', 'ssd-l2p-mapping-table', 'ssd-dram-write-buffer'],
    zoneColor: '#2563EB',
    iconType: 'Database',
    summary:
      'LBA-addressed namespace with formatted LBA size (512B/4K/4K+64), ANA state, and Write Protection',
    deepDetails:
      'Logically formatted NVM capacity identified by 32-bit NSID and persistent 128-bit NGUID / 64-bit EUI-64 / RFC 9562 UUID (Identify CNS 03h). Reports NSZE, NCAP, NUSE, FLBAS (Format Index + MTELBA), MC, DPC, DPS, DLFEAT (Deallocate Read Behavior), NAWUN/NAWUPF, and LBA Formats (512+0, 512+8, 4096+0, 4096+64). Managed via Namespace Management (0Dh), Namespace Attachment (15h), Format NVM (80h), and Write Protection Config (Feature 84h).',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'Identifiers', value: '32-Bit NSID + 128-Bit NGUID / UUID' },
      { label: 'LBA Formats', value: 'Up to 64 LBAFs (512+0/8 · 4K+0/64)' },
      { label: 'Trim Read', value: 'DLFEAT.DRB = 001b (Deterministic 00h)' },
      { label: 'Admin Ops', value: 'NS Mgmt 0Dh · Attach 15h · Format 80h' },
    ],
    metrics: [
      {
        label: 'LBA Format',
        shortLabel: '512B / 4K IU',
        value: '512 B / 4 KiB IU aligned (≤ 64 LBAFs)',
        category: 'capacity',
        highlight: true,
        benchmarkNote: '4 KiB LBA format aligns 1:1 with FTL Indirection Unit to avoid sub-IU RMW write amplification',
        sourceCitation: 'NVM Express NVM Command Set Specification, Revision 1.3, Fig. 123 & 125 (pp. 85-94)',
      },
      {
        label: 'MDTS',
        shortLabel: 'MDTS ≥ 256K',
        value: '≥ 256 KiB max transfer (OCP)',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Supports deterministic zeroed reads on deallocated blocks (DLFEAT.DRB=001b, OCP TRIM-2)',
        sourceCitation: 'NVM Express NVM Command Set Specification, Revision 1.3, Fig. 123 (pp. 85-93); OCP DSSD v2.8 (pp. 9, 163)',
      },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Format NVM Command Dword 10 (Opcode 80h, Figure 195)',
      subtitle: 'User Data Format (LBAF), Secure Erase Settings (SES), and PI/MSET Selection',
      bitWidth: 32,
      fields: [
        {
          id: 'fmt-rsvd',
          name: 'Reserved',
          msb: 31,
          lsb: 14,
          valueHex: '0x00000',
          description: 'Reserved bits 31:14 (cleared to 0h).',
        },
        {
          id: 'fmt-lbafu',
          name: 'LBAFU',
          msb: 13,
          lsb: 12,
          valueHex: '0x0',
          valueBin: '00',
          description:
            'LBA Format Upper: most significant 2 bits of Format Index (active when Host Behavior Support LBAFEE=1h for up to 64 formats).',
        },
        {
          id: 'fmt-ses',
          name: 'SES',
          msb: 11,
          lsb: 9,
          valueHex: '0x0',
          valueBin: '000',
          description:
            'Secure Erase Settings: 000b=None, 001b=User Data Erase, 010b=Cryptographic Erase.',
          enumOptions: [
            { label: '000b No Secure Erase', value: 'none', hex: '0x0' },
            { label: '001b User Data Erase', value: 'user-data-erase', hex: '0x1' },
            { label: '010b Cryptographic Erase', value: 'crypto-erase', hex: '0x2' },
          ],
        },
        {
          id: 'fmt-pil',
          name: 'PIL',
          msb: 8,
          lsb: 8,
          valueHex: '0x0',
          valueBin: '0',
          description:
            'Protection Information Location: 0b = PI transferred as last bytes of metadata (mandatory in NVMe 1.0+ / OCP DSSD).',
        },
        {
          id: 'fmt-pi',
          name: 'PI',
          msb: 7,
          lsb: 5,
          valueHex: '0x3',
          valueBin: '011',
          description:
            'Protection Information Type: 000b=Disabled, 001b=Type 1, 010b=Type 2 (DIF-1), 011b=Type 3 (DIX-1).',
          enumOptions: [
            { label: '000b PI Disabled', value: 'none', hex: '0x0' },
            { label: '001b Type 1', value: 'type1', hex: '0x1' },
            { label: '010b Type 2 (DIF)', value: 'type2', hex: '0x2' },
            { label: '011b Type 3 (DIX)', value: 'type3', hex: '0x3' },
          ],
        },
        {
          id: 'fmt-mset',
          name: 'MSET',
          msb: 4,
          lsb: 4,
          valueHex: '0x0',
          valueBin: '0',
          description:
            'Metadata Settings: 0b = Separate metadata buffer via MPTR (DIX), 1b = Extended LBA contiguous metadata (DIF).',
          enumOptions: [
            { label: '0b Separate Buffer (DIX)', value: 'dix', hex: '0x0' },
            { label: '1b Extended LBA (DIF)', value: 'dif', hex: '0x1' },
          ],
        },
        {
          id: 'fmt-lbafl',
          name: 'LBAFL',
          msb: 3,
          lsb: 0,
          valueHex: '0x2',
          valueBin: '0010',
          description:
            'LBA Format Lower: least significant 4 bits of Format Index (e.g., 0=512+0, 1=4096+0, 2=4096+64).',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
        sectionRef: 'Section 4.1.5.1 (Identify Namespace CNS 00h, Figure 123) & Section 5.6 (LBAF)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'NSZE / NCAP / NUSE',
            offset: '23:00',
            size: '24B',
            description:
              'Namespace Size, Capacity, and current Utilization in logical blocks.',
          },
          {
            name: 'FLBAS (Formatted LBA Size)',
            offset: '26',
            bits: '7:0',
            size: '1B',
            description:
              'Bits 6:5 FIDXU, Bit 4 MTELBA (1=Extended LBA, 0=Separate MPTR), Bits 3:0 FIDXL.',
          },
          {
            name: 'DLFEAT (Deallocate LBA Features)',
            offset: '33',
            bits: '7:0',
            size: '1B',
            description:
              'Bit 4 GDS, Bit 3 WZDS, Bits 2:0 DRB (001b = deallocated LBA reads return 00h per OCP TRIM-2).',
          },
          {
            name: 'LBAF Data Structure (RP / LBADS / MS)',
            bits: '31:0',
            size: '4B',
            description:
              'Bits 25:24 Relative Performance, Bits 23:16 LBADS (2^n, e.g., 9=512B, 12=4KiB), Bits 15:0 MS (e.g., 0, 8, 64B).',
          },
        ],
        notes:
          'Supports up to 16 LBA Formats when LBAFEE=0h or 64 LBA Formats when LBAFEE=1h across NLBAF + NULBAF.',
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Figure 123 (pp. 85-93), Figure 125 (p. 94), Section 5.6 (pp. 160-162)',
      },
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.2.11 (Format NVM), Section 5.2.25 (NS Mgmt), Section 5.2.30.1.38 (Write Protect)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Format NVM CDW10',
            bits: '31:0',
            size: '4B',
            description:
              'LBAFU[13:12], SES[11:9], PIL[8], PI[7:5], MSET[4], LBAFL[3:0].',
          },
          {
            name: 'Write Protection State (Feature 84h CDW11)',
            bits: '2:0',
            size: '4B',
            description:
              '000b=No Write Protect, 001b=Write Protect, 010b=Write Protect Until Power Cycle, 011b=Permanent Write Protect.',
          },
        ],
        notes:
          'Namespace Write Protection Config Feature 84h transitions namespaces to read-only states; Format NVM respects FNS/SENS scope and aborts if write protected.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Figure 195 (pp. 234-235), Section 5.2.25 (pp. 472-473), Figure 541 (p. 538)',
      },
    ],
    sourceCitation:
      'NVM Express NVM Command Set Specification, Revision 1.3, Figure 123 & 125 (pp. 85-94); NVM Express Base Specification, Revision 2.4, Section 5.2.11 (pp. 232-235)',
  },
  {
    id: 'nvme-pi-engine',
    name: 'End-to-End Data Protection Engine (DIF / DIX)',
    shortLabel: 'PI Engine (DIF/DIX)',
    category: 'integrity-engine',
    planeTags: ['in-band-data', 'mutation-fault'],
    parentId: 'nvme-namespace',
    physicalAnchorIds: ['ssd-host-frontend', 'ssd-dram-write-buffer'],
    zoneColor: '#4F46E5',
    iconType: 'ShieldCheck',
    summary:
      'Validates/inserts 8B/16B/64B Protection Information (Guard CRC-16, App Tag, Ref/Storage Tag) per PRACT/PRCHK',
    deepDetails:
      'Hardware/firmware pipeline enforcing T10 DIF (contiguous Extended LBA, MSET=1b) and DIX (separate Metadata Pointer MPTR buffer, MSET=0b) across Read, Write, Compare, Copy, and Verify commands. Supports 16b Guard (CRC-16, 8B PI), 32b Guard (CRC-32C Castagnoli 1EDC6F41h, 16B PI for >=4KiB LBA), and 64b Guard formats, plus Type 1/2/3 Reference Tag checking and PRACT strip/insert mode.',
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'Guard CRCs', value: 'CRC-16 / CRC-32C / CRC-64 (8B–16B PI)' },
      { label: 'OCP Profiles', value: 'DIX-1 (4K+64 MPTR) · DIF-1 (512+8)' },
      { label: 'Inline Action', value: 'CDW12.PRINFO (PRACT Strip/Insert)' },
      { label: 'Tag Checks', value: '16b App Tag + Ref/Storage Tag (ILBRT)' },
    ],
    metrics: [
      {
        label: 'PI Overhead',
        shortLabel: '8/16/64B PI',
        value: '8 B / 16 B / 64 B metadata per LBA',
        category: 'reliability',
        highlight: true,
        benchmarkNote: 'OCP DIX-1 uses 4 KiB + 64 B MPTR metadata; DIF-1 uses 512 B + 8 B contiguous Extended LBA',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification, Version 2.8, Sec. 6.2-6.3 (pp. 217-218)',
      },
      {
        label: 'Guard CRC',
        shortLabel: 'CRC-16/32/64',
        value: 'CRC-16 / CRC-32C / CRC-64 inline',
        category: 'reliability',
        highlight: true,
        benchmarkNote: 'End-to-end Guard + App Tag + Ref/Storage Tag verified at wire speed; mismatch aborts SC 81h',
        sourceCitation: 'NVM Express NVM Command Set Specification, Revision 1.3, Sec. 5.3 (pp. 130-151)',
      },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: '16b Guard Protection Information Tuple (8B PI, Figure 155)',
      subtitle: 'Last 8 Bytes of 4K+64 DIX Metadata (Bytes 56..63) or 512+8 DIF Extended LBA',
      bitWidth: 64,
      fields: [
        {
          id: 'pi-guard',
          name: 'Guard (CRC-16)',
          msb: 63,
          lsb: 48,
          valueHex: '0xA4F2',
          description:
            'Bytes 00:01 (MSB..LSB): T10 SBC-4 CRC-16 computed over logical block data (and preceding metadata when PIP=0b and MS > PI size). Checked when PRCHK.GRDCHK=1.',
        },
        {
          id: 'pi-apptag',
          name: 'Application Tag (LBAT)',
          msb: 47,
          lsb: 32,
          valueHex: '0x1234',
          description:
            'Bytes 02:03: Opaque 16-bit tag compared against CDW15.LBAT masked by CDW15.LBATM when PRCHK.ATCHK=1 (0xFFFF disables checking).',
        },
        {
          id: 'pi-reftag',
          name: 'Reference Tag (ILBRT)',
          msb: 31,
          lsb: 0,
          valueHex: '0x00001000',
          description:
            'Bytes 04:07: 32-bit LBA-associated Reference Tag (or split Storage Tag + Reference Tag when LBAF STS>0). Incremented per block in Type 1/2.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
        sectionRef: 'Section 2.1.5 (Figure 11/12) & Section 5.3 (End-to-end Data Protection)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'PRINFO (CDW12[29:26])',
            bits: '29:26',
            size: '4b',
            description:
              'Bit 29 PRACT (1=strip on Read / insert on Write for 8B/16B PI), Bit 28 GRDCHK, Bit 27 ATCHK, Bit 26 RTCHK.',
          },
          {
            name: 'STC (CDW12[24])',
            bits: '24',
            size: '1b',
            description: 'Storage Tag Check enable against CDW2/3/14 LBST and Identify LBSTM.',
          },
          {
            name: '32b Guard PI Format (Figure 157)',
            offset: '15:00',
            size: '16B',
            description:
              'Bytes 03:00 Guard (CRC-32C poly 1EDC6F41h), Bytes 05:04 App Tag, Bytes 15:06 Storage & Reference Space (requires LBA >= 4 KiB & ELBAS=1).',
          },
        ],
        notes:
          'Mismatch in Guard, Application Tag, Reference Tag, or invalid PRINFO/ILBRT aborts with Command Specific status 81h (Invalid Protection Information) or Media Error 02h/04h.',
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Figure 11/12 (pp. 21-22) & Section 5.3 (pp. 130-137, 151)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 6.2 (DIX Requirements) & Section 6.3 (DIF Requirements)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'DIX-1 Profile',
            value: 'PIL=0b, PI=011b (Type 3), MSET=0b, LBAF=4K+64, LBAFEE=0b, GRDCHK=1b',
            description:
              '4 KiB blocks + 64B separate metadata buffer; PRACT=0b and 1b supported; ATCHK=0b, RTCHK=0b, STC=0b.',
          },
          {
            name: 'DIF-1 Profile',
            value: 'PIL=0b, PI=010b (Type 2), MSET=1b, LBAF=512+8, LBAFEE=0b',
            description:
              '512B+8B extended LBA; PRACT=0b/1b and PRCHK bits 2:0 configurable 0b/1b.',
          },
        ],
        notes:
          'OCP DSSD v2.8 FDP Single Reclaim Group configurations require supporting SECTOR-4 and DIX-1 together.',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification, Version 2.8, Section 6.2 DIX-1 & Section 6.3 DIF-1 (pp. 217-218)',
      },
    ],
    sourceCitation:
      'NVM Express NVM Command Set Specification, Revision 1.3, Section 5.3 (pp. 130-151); OCP Datacenter NVMe SSD Specification, Version 2.8, Sections 6.2-6.3 (pp. 217-218)',
  },
  {
    id: 'nvme-fdp-subsystem',
    name: 'Flexible Data Placement (FDP) Engine',
    shortLabel: 'FDP Engine',
    category: 'placement-subsystem',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'nvme-endurance-group',
    physicalAnchorIds: ['ssd-ftl-engine', 'ssd-embedded-cores', 'ssd-dram-write-buffer'],
    zoneColor: '#059669',
    iconType: 'Workflow',
    summary:
      'Host-directed data placement framework (realized by SSD SoC FTL firmware and DRAM state tables) isolating streams into Reclaim Groups and Reclaim Units',
    deepDetails:
      'Endurance-Group-scoped placement architecture eliminating mixed-lifetime write amplification. Enabled via Set Features 1Dh (FDPE=1, FDPCIDX=config index) with no namespaces present, followed by Namespace Management Create supplying a Placement Handle List and Directive Send (DTYPE=00h/02h, ENDIR=1) to enable Data Placement Directive on Write/Copy commands (DTYPE=02h, CDW13.DSPEC=PID). Exposes Logs 20h (Configs), 21h (RUH Usage), 22h (Stats: HBMW/MBMW/MBE), and 23h (Events).',
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'Enablement', value: 'Feature 1Dh (FDPE=1) + Directive 02h' },
      { label: 'Write Tagging', value: 'CDW12.DTYPE=02h + CDW13.DSPEC PID' },
      { label: 'WAF Telemetry', value: 'Log 22h: MBMW / HBMW (Near-1.0 WAF)' },
      { label: 'OCP Configs', value: 'FDPSRG (>=8 RUHs) & FDPDP (NRG=Dies)' },
    ],
    metrics: [
      {
        label: 'WAF (FDP)',
        shortLabel: 'WAF 1.0–1.1×',
        value: '1.0–1.1× (FDP) vs 2.5–4.0× random',
        category: 'endurance',
        highlight: true,
        benchmarkNote: 'Log 22h WAF = MBMW / HBMW; isolating write lifetimes into erase-aligned RUs eliminates mixed-data GC',
        sourceCitation: 'NVM Express Base Specification, Revision 2.4, Sec. 5.2.13.1.31 & 8.1.12 (pp. 324, 673-678)',
      },
      {
        label: 'RUH Handles',
        shortLabel: '8–128+ RUHs',
        value: 'Up to 128+ RUHs (OCP ≥ 8 per RG)',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'OCP FDPSRG mandates ≥ 8 isolated RUHs; FDPDP enables NRG × 8 simultaneous Placement IDs',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification, Version 2.8, Sec. 6.1.1-6.1.4 (pp. 216-217)',
      },
      {
        label: 'PID Width',
        shortLabel: '16-bit PID',
        value: '16-bit CDW13.DSPEC (RGID + PHNDL)',
        category: 'efficiency',
        benchmarkNote: 'Upper RGIF bits select Reclaim Group; lower (16 − RGIF) bits select namespace Placement Handle',
        sourceCitation: 'NVM Express Base Specification, Revision 2.4, Fig. 294 & 297 (pp. 319-321)',
      },
    ],
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Write Command Dword 13 (DSPEC Placement ID + DSM, Figure 72 / 297)',
      subtitle: 'FDP Write Routing when CDW12.DTYPE = 02h (Data Placement) and RGIF = 4 bits',
      bitWidth: 32,
      fields: [
        {
          id: 'fdp-cdw13-rgid',
          name: 'DSPEC.RGID',
          msb: 31,
          lsb: 28,
          valueHex: '0x1',
          valueBin: '0001',
          description:
            'Reclaim Group Identifier (top RGIF=4 bits of 16-bit PID in CDW13[31:16]; Figure 297). Ignored if NRG=1.',
        },
        {
          id: 'fdp-cdw13-phndl',
          name: 'DSPEC.PHNDL',
          msb: 27,
          lsb: 16,
          valueHex: '0x002',
          valueBin: '000000000010',
          description:
            'Placement Handle (16-RGIF=12 bits of PID): mapped per-namespace to an Endurance Group Reclaim Unit Handle (RUH).',
        },
        {
          id: 'fdp-cdw13-rsvd',
          name: 'Reserved',
          msb: 15,
          lsb: 8,
          valueHex: '0x00',
          description: 'Reserved bits 15:8 when CETYPE=0h.',
        },
        {
          id: 'fdp-cdw13-incprs',
          name: 'DSM.INCPRS',
          msb: 7,
          lsb: 7,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Incompressible hint bit.',
        },
        {
          id: 'fdp-cdw13-seqreq',
          name: 'DSM.SEQREQ',
          msb: 6,
          lsb: 6,
          valueHex: '0x1',
          valueBin: '1',
          description: 'Sequential Request hint bit.',
        },
        {
          id: 'fdp-cdw13-al',
          name: 'DSM.AL',
          msb: 5,
          lsb: 4,
          valueHex: '0x2',
          valueBin: '10',
          description: 'Access Latency hint (10b = Normal).',
        },
        {
          id: 'fdp-cdw13-af',
          name: 'DSM.AF',
          msb: 3,
          lsb: 0,
          valueHex: '0x4',
          valueBin: '0100',
          description: 'Access Frequency hint.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef:
          'Section 5.2.13.1.29-32 (Logs 20h-23h), Section 5.2.30.1.21-22 (Features 1Dh-1Eh), Section 8.1.12',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'Feature 1Dh CDW11 / CDW12',
            bits: '15:0',
            size: '4B',
            description:
              'CDW11[15:0] ENDGID; CDW12[15:8] FDPCIDX, CDW12[0] FDPE (saveable; requires SV=1 if SSFS=1).',
          },
          {
            name: 'Log 22h (FDP Statistics)',
            offset: '47:00',
            size: '48B',
            description:
              'HBMW (Bytes 15:00), MBMW (Bytes 31:16), MBE (Bytes 47:32) measuring WAF = MBMW / HBMW.',
          },
          {
            name: 'Log 23h (FDP Events)',
            offset: '63:00',
            size: '64B/event',
            description:
              'Host Events (0h-3h: Not Fully Written, Time Limit Exceeded, CLR Modified RUH, Invalid PID) & Controller Events (80h Media Reallocated, 81h Implicitly Modified RUH).',
          },
        ],
        notes:
          'All namespaces in an FDP-enabled Endurance Group must use CSI 00h (NVM Command Set). Writes without DTYPE=02h default to Placement Handle 0h.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Figures 293-303 (pp. 319-327), Figures 499-506 (pp. 506-508), Section 8.1.12 (pp. 673-678)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 6.1 (Flexible Data Placement Requirements)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'FDPSRG-1..8 / FDPSRG2-1..2',
            description:
              'Single Reclaim Group Config 1 (NRG=1, >=8 Initially Isolated RUHs, VWCP=0, >=8 NS, immutable RUNS) & Config 2 (>=8 Persistently Isolated RUHs).',
          },
          {
            name: 'FDPDP-1..2 (Die Placement)',
            description:
              'NRG matches number of flash dies in NVM subsystem; >=8 RUHs per RG enabling (NRG x 8) simultaneous PIDs.',
          },
        ],
        notes:
          'OCP DSSD v2.8 defines three standard FDP configurations and requires telemetry FDP Context Descriptor (Statistic ID 71h).',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification, Version 2.8, Section 6.1.1-6.1.4 (pp. 216-217)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 8.1.12 (pp. 673-678); OCP Datacenter NVMe SSD Specification, Version 2.8, Section 6.1 (pp. 216-217)',
  },
  {
    id: 'nvme-fdp-reclaim-group',
    name: 'FDP Reclaim Group (RGID)',
    shortLabel: 'Reclaim Group (RG)',
    category: 'placement-group',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'nvme-fdp-subsystem',
    physicalAnchorIds: ['nand-die', 'ssd-ftl-engine'],
    zoneColor: '#10B981',
    iconType: 'Grid',
    summary:
      'Physical failure/erase isolation domain (1 group in SRG or N groups aligned to NAND dies in FDPDP)',
    deepDetails:
      'Partition of non-volatile storage capacity within an FDP-enabled Endurance Group, numbered 0 to NRG-1. Each Reclaim Group contains a pool of Reclaim Units and serves as the isolation domain for garbage collection relocation. In OCP Single Reclaim Group (FDPSRG) NRG=1 and RGIF=0; in OCP Die Placement (FDPDP) NRG equals the flash die count and RGIF>0 encodes RGID in the upper bits of the 16-bit PID.',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'PID Upper Bits', value: 'RGIF (0..4b) of 16-Bit DSPEC PID' },
      { label: 'Group Count', value: 'NRG = 1 (SRG) or N Flash Dies (FDPDP)' },
      { label: 'GC Boundary', value: 'Zero Cross-RG Garbage Collection' },
      { label: 'RU Size', value: 'RUNS 128 MiB – 4 GiB Superblocks' },
    ],
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'FDP Reclaim Group Topology (FDP Config Descriptor, Figure 294)',
      subtitle: 'Die-Aligned Failure & GC Relocation Isolation Domains (NRG=4, RGIF=4)',
      sourceColumnLabel: 'Reclaim Group (RGID)',
      targetColumnLabel: 'Physical Media Domain',
      metaColumnLabel: 'Active RUHs / RUNS',
      entries: [
        {
          id: 'rg-0',
          sourceKey: 'RGID 0',
          sourceHex: '0x0',
          targetValue: 'Die Plane Set 0 (Channel 0-3)',
          targetHex: '0x00',
          meta: '8 RUHs | RUNS 4 GiB',
          status: 'valid',
        },
        {
          id: 'rg-1',
          sourceKey: 'RGID 1',
          sourceHex: '0x1',
          targetValue: 'Die Plane Set 1 (Channel 4-7)',
          targetHex: '0x01',
          meta: '8 RUHs | RUNS 4 GiB',
          status: 'valid',
        },
        {
          id: 'rg-2',
          sourceKey: 'RGID 2',
          sourceHex: '0x2',
          targetValue: 'Die Plane Set 2 (Channel 8-11)',
          targetHex: '0x02',
          meta: '8 RUHs | RUNS 4 GiB',
          status: 'valid',
        },
        {
          id: 'rg-3',
          sourceKey: 'RGID 3',
          sourceHex: '0x3',
          targetValue: 'Die Plane Set 3 (Channel 12-15)',
          targetHex: '0x03',
          meta: '8 RUHs | RUNS 4 GiB',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.2.4 & Figure 294 (FDP Configuration Descriptor, Log 20h)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'RGIF (Reclaim Group Identifier Format)',
            offset: '02',
            bits: '3:0',
            size: '4b',
            description:
              'Number of most-significant bits in 16-bit PID holding RGID (0h allowed when NRG=1; non-zero when NRG>1).',
          },
          {
            name: 'NRG (Number of Reclaim Groups)',
            offset: '07:04',
            size: '4B',
            description: 'Total Reclaim Groups (P) in this FDP configuration (non-zero).',
          },
          {
            name: 'RUNS (Reclaim Unit Nominal Size)',
            offset: '23:16',
            size: '8B',
            description:
              'Nominal size in bytes of each Reclaim Unit in each Reclaim Group (immutable over device lifetime per FDPSRG-8).',
          },
        ],
        notes:
          'User data moved by internal controller GC must stay within the same Reclaim Group.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2.4 (p. 110) & Figure 294 (pp. 319-320)',
      },
      {
        specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
        sectionRef: 'Section 6.1.2-6.1.4 (FDPSRG & FDPDP)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'FDPSRG-1 / FDPDP-1',
            description:
              'FDPSRG-1: NRG=1; FDPDP-1: NRG matches number of flash dies in the NVM subsystem.',
          },
        ],
        notes: 'FDPDP-2 allows (NRG x 8) Placement Identifiers to be utilized simultaneously.',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification, Version 2.8, Sections 6.1.2 & 6.1.4 (p. 217)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.2.4 (p. 110) & Figure 294 (pp. 319-320); OCP Datacenter NVMe SSD Specification, Version 2.8, Section 6.1 (p. 217)',
  },
  {
    id: 'nvme-fdp-ruh',
    name: 'FDP Reclaim Unit Handle (RUH) & Placement Map',
    shortLabel: 'FDP RUH Map',
    category: 'placement-handle',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'nvme-fdp-reclaim-group',
    physicalAnchorIds: ['ssd-ftl-engine', 'ssd-dram-write-buffer'],
    zoneColor: '#059669',
    iconType: 'Map',
    summary:
      'Maps Namespace Placement Handle + DSPEC PID to active Reclaim Unit (Initially or Persistently Isolated)',
    deepDetails:
      'Indirection handle numbered 0 to NRUH-1 in an FDP Endurance Group. A Namespace binds Placement Handles (PHNDL 0..N-1) to RUH IDs at creation (reported in Log 21h RUHA: 0h Unused, 1h Host Specified, 2h Controller Specified). Each RUH references one active empty/open Reclaim Unit per Reclaim Group, queried via I/O Management Receive (MO=01h) and rotated via I/O Management Send (MO=01h). RUHT=1h (Initially Isolated) allows GC co-mingling with same-type RUHs; RUHT=2h (Persistently Isolated) forbids cross-RUH GC mixing.',
    visualArchetype: 'register-bank',
    specs: [
      { label: 'Stream Count', value: 'PHNDL 0..127 -> NRUH (>= 8 / RG)' },
      { label: 'Isolation Mode', value: 'RUHT 1h Initially · 2h Persistently' },
      { label: 'I/O Mgmt Ops', value: 'Recv (RUAMW) & Send (MO=01h Rotate)' },
      { label: 'Handle Audit', value: 'Log 21h RUHA (Host vs Ctrl Bound)' },
    ],
    metrics: [
      {
        label: 'RUH Handles',
        shortLabel: '≤ 128+ RUHs',
        value: 'Up to 128+ RUHs (≥ 8 per RG)',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'RUHT 2h (Persistently Isolated) forbids cross-RUH GC co-mingling across handle lifetimes',
        sourceCitation: 'NVM Express Base Specification, Revision 2.4, Fig. 295 & 299 (pp. 321-323); OCP DSSD v2.8 Sec. 6.1 (p. 217)',
      },
      {
        label: 'PID Width',
        shortLabel: '16-bit DSPEC',
        value: '16-bit DSPEC (RGID : PHNDL)',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: 'I/O Management Receive (MO=01h) exposes RUAMW blocks & EARUTR time remaining per PID',
        sourceCitation: 'NVM Express NVM Command Set Specification, Revision 1.3, Sec. 3.2.1.1 Fig. 21 (p. 26)',
      },
    ],
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'PID -> RUH -> Reclaim Group -> Active RU Placement Map',
      subtitle: 'I/O Management Receive (MO=01h) Status Descriptors (Figure 21)',
      sourceColumnLabel: 'PID (RGID : PHNDL)',
      targetColumnLabel: 'RUH -> Active RU',
      metaColumnLabel: 'RUHT / RUAMW (Blocks)',
      entries: [
        {
          id: 'ruh-map-0',
          sourceKey: 'PID 0x0000 (RG0 : PH0)',
          sourceHex: '0x0000',
          targetValue: 'RUH 0 -> RG0 / RU #0',
          targetHex: '0x0000',
          meta: 'Persistently Isolated (2h) | RUAMW: 768K',
          status: 'valid',
        },
        {
          id: 'ruh-map-1',
          sourceKey: 'PID 0x0001 (RG0 : PH1)',
          sourceHex: '0x0001',
          targetValue: 'RUH 1 -> RG0 / RU #1',
          targetHex: '0x0001',
          meta: 'Persistently Isolated (2h) | RUAMW: 512K',
          status: 'valid',
        },
        {
          id: 'ruh-map-2',
          sourceKey: 'PID 0x1002 (RG1 : PH2)',
          sourceHex: '0x1002',
          targetValue: 'RUH 2 -> RG1 / RU #4',
          targetHex: '0x0002',
          meta: 'Initially Isolated (1h) | RUAMW: 960K',
          status: 'valid',
        },
        {
          id: 'ruh-map-3',
          sourceKey: 'PID 0x2003 (RG2 : PH3)',
          sourceHex: '0x2003',
          targetValue: 'RUH 3 -> RG2 / RU #8',
          targetHex: '0x0003',
          meta: 'Persistently Isolated (2h) | RUAMW: 128K',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef:
          'Section 5.2.13.1.29-30 (Figure 295, 299) & Section 7.3-7.4 (I/O Mgmt Receive/Send)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'RUHT (Reclaim Unit Handle Type)',
            offset: '00',
            size: '1B',
            description:
              '1h = Initially Isolated (GC may combine across Initially Isolated RUHs in same RG); 2h = Persistently Isolated (GC must stay isolated per RUH).',
          },
          {
            name: 'RUHA (RUH Attributes, Log 21h)',
            offset: '00',
            size: '1B',
            description:
              '0h = Not used by NS; 1h = Host Specified (NS Create PHNDL list); 2h = Controller Specified (at most one).',
          },
          {
            name: 'I/O Mgmt Send MO=01h (RUH Update)',
            bits: '31:0',
            size: '4B',
            description:
              'CDW10.MOS = NPID (0-based up to MAXPIDS); rotates listed PIDs to fresh empty Reclaim Units.',
          },
        ],
        notes:
          'Invalid PID in Write DSPEC triggers controller fallback placement and generates FDP Event Type 03h if enabled in Feature 1Eh.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Figure 295 (p. 321), Figure 299 (pp. 322-323), Sections 7.3-7.4 (pp. 594-597)',
      },
      {
        specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
        sectionRef: 'Section 3.2.1.1 (Reclaim Unit Handle Status Descriptor, Figure 21)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'PID / RUHID',
            offset: '03:00',
            size: '4B',
            description: 'Placement Identifier (1:0) and Reclaim Unit Handle Identifier (3:2).',
          },
          {
            name: 'EARUTR (Estimated Active RU Time Remaining)',
            offset: '07:04',
            size: '4B',
            description:
              'Remaining seconds before controller may reassign RUH (ERUTL expiry triggers FDP Event Type 1h).',
          },
          {
            name: 'RUAMW (Reclaim Unit Available Media Writes)',
            offset: '15:08',
            size: '8B',
            description:
              'Number of logical blocks currently able to be written to the referenced Reclaim Unit.',
          },
        ],
        notes:
          'RUAMW * LBA Size may differ from RUNS due to defect management or over-provisioning.',
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Section 3.2.1.1 Figure 21 (p. 26)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Sections 7.3-7.4 (pp. 594-597); NVM Express NVM Command Set Specification, Revision 1.3, Figure 21 (p. 26)',
  },
  {
    id: 'nvme-fdp-reclaim-unit',
    name: 'FDP Reclaim Unit (RU / RUNS)',
    shortLabel: 'FDP Reclaim Unit',
    category: 'placement-unit',
    planeTags: ['in-band-data', 'mutation-fault'],
    parentId: 'nvme-fdp-ruh',
    physicalAnchorIds: ['nand-block', 'ssd-ftl-engine'],
    zoneColor: '#10B981',
    iconType: 'Box',
    summary:
      'Erase-aligned physical allocation unit tracked by Remaining Capacity (RUAMW) and FDP Events',
    deepDetails:
      'Physical erase-unit-aligned non-volatile storage pool (nominal size RUNS bytes) inside a Reclaim Group. A Reclaim Unit is referenced by at most one RUH while active. Host writes decrement RUAMW; when written to capacity (or rotated via I/O Mgmt Send / ERUTL expiry / CLR), the RUH switches to an empty erased RU. Host deallocates an entire RU cleanly via Dataset Management (AD=1) to reclaim flash blocks with near-1.0 WAF.',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'RU Size', value: '128 MiB – 4 GiB Erase Superblock' },
      { label: 'Write Budget', value: 'RUAMW Blocks & EARUTR Time Limit' },
      { label: 'Exclusivity', value: 'At Most 1 Active RUH per Open RU' },
      { label: 'Event Codes', value: 'Log 23h: 00h Unfilled · 81h Rollover' },
    ],
    metrics: [
      {
        label: 'WAF (FDP)',
        shortLabel: 'WAF 1.0–1.1×',
        value: '1.0–1.1× erase-aligned reclaim',
        category: 'endurance',
        highlight: true,
        benchmarkNote: 'Host DSM Deallocate (AD=1) reclaims entire closed RU superblock with near-zero valid-page copy',
        sourceCitation: 'NVM Express Base Specification, Revision 2.4, Sec. 3.2.4 & 8.1.12 (pp. 110, 675-678)',
      },
      {
        label: 'RU Size (RUNS)',
        shortLabel: 'RUNS 128M–4G',
        value: '128 MiB – 4 GiB immutable superblock',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'RUNS reported in Log 20h is immutable over device lifetime per OCP FDPSRG-8',
        sourceCitation: 'NVM Express Base Specification, Revision 2.4, Fig. 294 (pp. 319-320); OCP DSSD v2.8 Sec. 6.1 (p. 217)',
      },
    ],
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'FDP Reclaim Units (RU) Matrix across Reclaim Groups (RG0..RG3)',
      subtitle: 'RUNS = 4 GiB | Each Active RU Referenced by At Most One RUH',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'active', label: 'Active (Bound to RUH)', color: '#2563EB' },
        { state: 'full', label: 'Written to Capacity', color: '#D97706' },
        { state: 'erased', label: 'Empty / Erased Pool', color: '#059669' },
        { state: 'gc', label: 'GC / Deallocating', color: '#E11D48' },
      ],
      cells: [
        {
          id: 'ru-rg0-0',
          row: 0,
          col: 0,
          label: 'RU0 (RUH0)',
          hex: '75%',
          state: 'active',
          tooltip: 'RG0 RU #0 | Bound to RUH 0 (Persistently Isolated) | RUAMW: 768K blocks',
        },
        {
          id: 'ru-rg1-0',
          row: 0,
          col: 1,
          label: 'RU4 (RUH2)',
          hex: '94%',
          state: 'active',
          tooltip: 'RG1 RU #4 | Bound to RUH 2 (Initially Isolated) | RUAMW: 960K blocks',
        },
        {
          id: 'ru-rg2-0',
          row: 0,
          col: 2,
          label: 'RU8 (RUH3)',
          hex: '12%',
          state: 'active',
          tooltip: 'RG2 RU #8 | Bound to RUH 3 (Persistently Isolated) | RUAMW: 128K blocks',
        },
        {
          id: 'ru-rg3-0',
          row: 0,
          col: 3,
          label: 'RU12',
          hex: '100%',
          state: 'erased',
          tooltip: 'RG3 RU #12 | Empty Erased RU | Ready for RUH allocation',
        },
        {
          id: 'ru-rg0-1',
          row: 1,
          col: 0,
          label: 'RU1 (RUH1)',
          hex: '50%',
          state: 'active',
          tooltip: 'RG0 RU #1 | Bound to RUH 1 (Persistently Isolated) | RUAMW: 512K blocks',
        },
        {
          id: 'ru-rg1-1',
          row: 1,
          col: 1,
          label: 'RU5',
          hex: '0%',
          state: 'full',
          tooltip: 'RG1 RU #5 | Sealed / Written to Capacity (RUAMW = 0)',
        },
        {
          id: 'ru-rg2-1',
          row: 1,
          col: 2,
          label: 'RU9',
          hex: '0%',
          state: 'full',
          tooltip: 'RG2 RU #9 | Sealed / Written to Capacity (RUAMW = 0)',
        },
        {
          id: 'ru-rg3-1',
          row: 1,
          col: 3,
          label: 'RU13',
          hex: '100%',
          state: 'erased',
          tooltip: 'RG3 RU #13 | Empty Erased RU | Ready for RUH allocation',
        },
        {
          id: 'ru-rg0-2',
          row: 2,
          col: 0,
          label: 'RU2',
          hex: '0%',
          state: 'full',
          tooltip: 'RG0 RU #2 | Sealed / Written to Capacity',
        },
        {
          id: 'ru-rg1-2',
          row: 2,
          col: 1,
          label: 'RU6',
          hex: 'GC',
          state: 'gc',
          tooltip: 'RG1 RU #6 | Media Reallocation / Erase Pending',
        },
        {
          id: 'ru-rg2-2',
          row: 2,
          col: 2,
          label: 'RU10',
          hex: '100%',
          state: 'erased',
          tooltip: 'RG2 RU #10 | Empty Erased RU',
        },
        {
          id: 'ru-rg3-2',
          row: 2,
          col: 3,
          label: 'RU14',
          hex: '0%',
          state: 'full',
          tooltip: 'RG3 RU #14 | Sealed / Written to Capacity',
        },
        {
          id: 'ru-rg0-3',
          row: 3,
          col: 0,
          label: 'RU3',
          hex: '100%',
          state: 'erased',
          tooltip: 'RG0 RU #3 | Empty Erased RU | Next free target for RG0 rollover',
        },
        {
          id: 'ru-rg1-3',
          row: 3,
          col: 1,
          label: 'RU7',
          hex: '100%',
          state: 'erased',
          tooltip: 'RG1 RU #7 | Empty Erased RU',
        },
        {
          id: 'ru-rg2-3',
          row: 3,
          col: 2,
          label: 'RU11',
          hex: '100%',
          state: 'erased',
          tooltip: 'RG2 RU #11 | Empty Erased RU',
        },
        {
          id: 'ru-rg3-3',
          row: 3,
          col: 3,
          label: 'RU15',
          hex: 'GC',
          state: 'gc',
          tooltip: 'RG3 RU #15 | Dataset Mgmt Deallocate Erase in Progress',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 3.2.4, Section 5.2.13.1.32 (FDP Events) & Section 8.1.12',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'RUNS (Reclaim Unit Nominal Size)',
            offset: '23:16',
            size: '8B',
            description: 'Nominal capacity in bytes of each Reclaim Unit in Log Page 20h.',
          },
          {
            name: 'ERUTL (Estimated RU Time Limit)',
            offset: '27:24',
            size: '4B',
            description:
              'Max estimated seconds an RU may remain bound to an RUH before controller reassignment.',
          },
          {
            name: 'FDP Event Types 0h / 1h / 80h / 81h',
            offset: '00',
            size: '1B',
            description:
              '0h RU Not Fully Written, 1h RU Time Limit Exceeded, 80h Media Reallocated (Initially Isolated), 81h Implicitly Modified RUH.',
          },
        ],
        notes:
          'When a write exceeds remaining RUAMW, the controller switches the RUH to another empty RU and logs FDP Event 81h (Implicitly Modified RUH).',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2.4 (p. 110), Figure 303 (pp. 325-327), Section 8.1.12 (pp. 675-678)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Section 3.2.4 (p. 110) & Section 8.1.12 (pp. 675-678)',
  },
  {
    id: 'nvme-zns-kv-extensions',
    name: 'ZNS Zones, KV Store & Directives Engine',
    shortLabel: 'ZNS / KV / Directives',
    category: 'command-extension',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'nvme-namespace',
    physicalAnchorIds: ['ssd-ftl-engine', 'ssd-l2p-mapping-table', 'nand-block'],
    zoneColor: '#7C3AED',
    iconType: 'Cpu',
    summary:
      'Zoned Namespaces (Zone Append/State Machine), Key-Value Command Set, Copy/Dataset Mgmt/Rate Limiting',
    deepDetails:
      'Command-set and directive extension layer covering Zoned Namespace Command Set (CSI 02h, Changed Zone List Log BFh, ZNS status codes B8h-BFh), Key Value Command Set (CSI 01h, Feature 20h Key Value Configuration), NVM Copy (Opcode 19h), Dataset Management Deallocate (Opcode 09h, AD/IDW/IDR), Directives (Opcodes 19h/1Ah: Identify 00h, Streams 01h SWS/SGS, Data Placement 02h), and Rate Limiting (Feature 28h Hard/Soft BW & IOPS caps).',
    visualArchetype: 'nand-3d-stack',
    specs: [
      { label: 'Command Sets', value: 'CSI 02h ZNS Zones · CSI 01h KV Store' },
      { label: 'Zone Status', value: 'Codes B8h–BFh + Log BFh Changed List' },
      { label: 'Copy & Trim', value: 'Copy (19h) · DSM Deallocate (09h)' },
      { label: 'Rate Limiter', value: 'Feature 28h Hard/Soft BW & IOPS Caps' },
    ],
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'ZNS Zone Array & Write Pointers (CSI 02h)',
      subtitle: 'Sequential-Write Zones with Write Pointer (WP) & ZNS Status Codes (B8h-BFh)',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'empty', label: 'Empty (WP=SLBA)', color: '#059669' },
        { state: 'open', label: 'Open (Active WP)', color: '#2563EB' },
        { state: 'closed', label: 'Closed', color: '#0891B2' },
        { state: 'full', label: 'Full (B9h)', color: '#D97706' },
        { state: 'readonly', label: 'Read-Only / Offline', color: '#E11D48' },
      ],
      cells: [
        {
          id: 'zone-0',
          row: 0,
          col: 0,
          label: 'Z0 [FULL]',
          hex: '100%',
          state: 'full',
          tooltip: 'Zone 0 | State: Full | WP = SLBA + ZCAP | Writes return B9h Zone Is Full',
        },
        {
          id: 'zone-1',
          row: 0,
          col: 1,
          label: 'Z1 [OPEN]',
          hex: '62%',
          state: 'open',
          tooltip: 'Zone 1 | State: Explicit Open | Active sequential WP advancing',
        },
        {
          id: 'zone-2',
          row: 0,
          col: 2,
          label: 'Z2 [OPEN]',
          hex: '28%',
          state: 'open',
          tooltip: 'Zone 2 | State: Implicit Open | Active sequential WP advancing',
        },
        {
          id: 'zone-3',
          row: 0,
          col: 3,
          label: 'Z3 [CLSD]',
          hex: '45%',
          state: 'closed',
          tooltip: 'Zone 3 | State: Closed | Preserves partial WP without consuming Open Zone quota',
        },
        {
          id: 'zone-4',
          row: 1,
          col: 0,
          label: 'Z4 [EMPT]',
          hex: '0%',
          state: 'empty',
          tooltip: 'Zone 4 | State: Empty | WP == Zone SLBA (ready for Write / Append)',
        },
        {
          id: 'zone-5',
          row: 1,
          col: 1,
          label: 'Z5 [EMPT]',
          hex: '0%',
          state: 'empty',
          tooltip: 'Zone 5 | State: Empty | WP == Zone SLBA',
        },
        {
          id: 'zone-6',
          row: 1,
          col: 2,
          label: 'Z6 [FULL]',
          hex: '100%',
          state: 'full',
          tooltip: 'Zone 6 | State: Full | Eligible for Zone Reset',
        },
        {
          id: 'zone-7',
          row: 1,
          col: 3,
          label: 'Z7 [OPEN]',
          hex: '81%',
          state: 'open',
          tooltip: 'Zone 7 | State: Explicit Open | Active sequential WP',
        },
        {
          id: 'zone-8',
          row: 2,
          col: 0,
          label: 'Z8 [EMPT]',
          hex: '0%',
          state: 'empty',
          tooltip: 'Zone 8 | State: Empty | WP == Zone SLBA',
        },
        {
          id: 'zone-9',
          row: 2,
          col: 1,
          label: 'Z9 [RO]',
          hex: '70%',
          state: 'readonly',
          tooltip: 'Zone 9 | State: Read-Only (BAh) | Changed Zone List Log BFh notified',
        },
        {
          id: 'zone-10',
          row: 2,
          col: 2,
          label: 'Z10 [EMPT]',
          hex: '0%',
          state: 'empty',
          tooltip: 'Zone 10 | State: Empty | WP == Zone SLBA',
        },
        {
          id: 'zone-11',
          row: 2,
          col: 3,
          label: 'Z11 [CLSD]',
          hex: '15%',
          state: 'closed',
          tooltip: 'Zone 11 | State: Closed | Partial WP saved',
        },
        {
          id: 'zone-12',
          row: 3,
          col: 0,
          label: 'Z12 [EMPT]',
          hex: '0%',
          state: 'empty',
          tooltip: 'Zone 12 | State: Empty | WP == Zone SLBA',
        },
        {
          id: 'zone-13',
          row: 3,
          col: 1,
          label: 'Z13 [EMPT]',
          hex: '0%',
          state: 'empty',
          tooltip: 'Zone 13 | State: Empty | WP == Zone SLBA',
        },
        {
          id: 'zone-14',
          row: 3,
          col: 2,
          label: 'Z14 [FULL]',
          hex: '100%',
          state: 'full',
          tooltip: 'Zone 14 | State: Full',
        },
        {
          id: 'zone-15',
          row: 3,
          col: 3,
          label: 'Z15 [OFFL]',
          hex: 'ERR',
          state: 'readonly',
          tooltip: 'Zone 15 | State: Offline (BBh) | Media failure isolated to zone',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef:
          'Figure 105 (ZNS Status Codes B8h-BFh), Figure 209 (Log BFh), Section 5.2.7-5.2.8 (Directives), Figure 337 (CSI)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'ZNS Command Specific Status Codes',
            value: 'B8h-BFh',
            description:
              'B8h Zoned Boundary Error, B9h Zone Is Full, BAh Zone Is Read Only, BBh Zone Is Offline, BCh Zone Invalid Write, BDh Too Many Active Zones, BEh Too Many Open Zones, BFh Invalid Zone State Transition.',
          },
          {
            name: 'Log Page BFh / Feature 20h',
            description:
              'Changed Zone List (Log BFh, ZNSCS) and Key Value Configuration (Feature 20h, KVCS, CSI=01h).',
          },
          {
            name: 'Directive Send (19h) / Receive (1Ah)',
            description:
              'DTYPE 00h Identify, 01h Streams (SWS/SGS alignment), 02h Data Placement (FDP).',
          },
        ],
        notes:
          'I/O Command Set Profile Feature 19h selects simultaneously active CSI combinations when CC.CSS=110b.',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Figure 105 (p. 179), Section 5.2.14.2.19 / Figure 355 (p. 425), Section 8.1.9 (pp. 642-653)',
      },
      {
        specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
        sectionRef:
          'Section 3.3.2 (Copy 19h), Section 3.3.3 (Dataset Mgmt 09h), Section 4.1.3.9 (Rate Limiting 28h)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'Dataset Management (09h) CDW10/11',
            bits: '31:0',
            size: '4B',
            description:
              'CDW10.NR[7:0] (0-based up to 256 16B ranges); CDW11.AD[2] Deallocate, IDW[1], IDR[0].',
          },
          {
            name: 'Copy (19h) CDW12',
            bits: '31:0',
            size: '4B',
            description:
              'PRINFOW[29:26], DTYPE[23:20], PRINFOR[15:12], DESFMT[11:8], NR[7:0].',
          },
          {
            name: 'Rate Limiting (Feature 28h)',
            description:
              'RLC.RLE[15], RLC.RLM[3:0] (0h Hard / 1h Soft), TBWV, WBWV, TIOPS, WIOPS, WRIOPSR.',
          },
        ],
        notes:
          'OCP TRIM-1/TRIM-2 mandate Dataset Management Deallocate returning deterministic zeroes (DLFEAT.DRB=001b).',
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Sections 3.3.2-3.3.3 (pp. 30-45) & Section 4.1.3.9 (pp. 73-74)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Figure 105 (p. 179) & Section 8.1.9 (pp. 642-653); NVM Express NVM Command Set Specification, Revision 1.3, Sections 3.3.2-3.3.3 & 4.1.3.9 (pp. 30-45, 73-74)',
  },
  {
    id: 'nvme-reservation-engine',
    name: 'NVMe Persistent Reservations & Exported NS',
    shortLabel: 'Reservations / Access',
    category: 'coordination-engine',
    planeTags: ['control-admin', 'mutation-fault'],
    parentId: 'nvme-namespace',
    physicalAnchorIds: ['ssd-embedded-cores', 'ssd-dram-write-buffer'],
    zoneColor: '#D97706',
    iconType: 'Lock',
    summary:
      'Multi-host reservation keys (Acquire/Register/Release/Report), Dispersed & Exported Namespace access control',
    deepDetails:
      'Coordinates shared-namespace access across multiple Host Identifiers using 64-bit Reservation Keys (CRKEY/NRKEY/PRKEY), Reservation Register (81h), Reservation Acquire (83h: Acquire, Preempt, Preempt & Abort), Reservation Release (84h: Release, Clear), and Reservation Report (82h). Supports 6 Reservation Types (1h-6h), Persist Through Power Loss (PTPL, Feature 83h), Reservation Notification Mask (Feature 82h) + Log 80h, and Dispersed/Exported Namespace state synchronization across Domains.',
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'Key Format', value: '64-Bit RKEY per 64/128-Bit Host ID' },
      { label: 'I/O Opcodes', value: '81h Reg · 82h Rpt · 83h Acq · 84h Rel' },
      { label: 'Lock Modes', value: 'RTYPE 1h–6h (Write Excl / Excl Acc)' },
      { label: 'Persistence', value: 'PTPL Across Power Loss (Feat 83h)' },
    ],
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Namespace Persistent Reservation Registrants & Access Table',
      subtitle: 'Reservation Report (Opcode 82h) | RTYPE=3h (Write Exclusive - Registrants Only) | PTPL=1',
      sourceColumnLabel: 'Host ID / Controller',
      targetColumnLabel: 'Reservation Key & Role',
      metaColumnLabel: 'Capabilities / Access',
      entries: [
        {
          id: 'resv-reg-0',
          sourceKey: 'Host A (CNTID 0x0001)',
          sourceHex: '0x0001',
          targetValue: 'CRKEY 0xA1B2C3D4 | Holder',
          targetHex: '0xA1B2C3D4',
          meta: 'RTYPE 3h (WE-RO) | Read/Write Allowed',
          status: 'valid',
        },
        {
          id: 'resv-reg-1',
          sourceKey: 'Host A (CNTID 0x0002)',
          sourceHex: '0x0002',
          targetValue: 'CRKEY 0xA1B2C3D4 | Registrant',
          targetHex: '0xA1B2C3D4',
          meta: 'Multipath Shared Host ID | R/W Allowed',
          status: 'valid',
        },
        {
          id: 'resv-reg-2',
          sourceKey: 'Host B (CNTID 0x0003)',
          sourceHex: '0x0003',
          targetValue: 'CRKEY 0xBEEF0002 | Registrant',
          targetHex: '0xBEEF0002',
          meta: 'Registered | Write Allowed (RO)',
          status: 'valid',
        },
        {
          id: 'resv-reg-3',
          sourceKey: 'Host C (CNTID 0x0004)',
          sourceHex: '0x0004',
          targetValue: 'Unregistered (0x0)',
          targetHex: '0x0000',
          meta: 'Read Allowed | Write -> Reservation Conflict',
          status: 'invalidated',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef:
          'Sections 7.5-7.8 (Reservation Commands), Section 5.2.30.1.36-37 (Features 82h-83h), Section 8.1.25',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'RESCAP (Identify CNS 08h Byte 02)',
            bits: '7:0',
            size: '1B',
            description:
              'Bit 7 IEKS, Bit 6 EAARS, Bit 5 WEARS, Bit 4 EAROS, Bit 3 WEROS, Bit 2 EAS, Bit 1 WES, Bit 0 PTPLS.',
          },
          {
            name: 'RTYPE (Reservation Type Encoding, Fig 661)',
            bits: '15:8',
            size: '1B',
            description:
              '1h Write Exclusive, 2h Exclusive Access, 3h WE-Registrants Only, 4h EA-Registrants Only, 5h WE-All Registrants, 6h EA-All Registrants.',
          },
          {
            name: 'PTPL (Feature 83h / Register CPTPL)',
            bits: '0',
            size: '1b',
            description:
              '1b = Reservations and registrants persist across power loss; 0b = cleared on power loss.',
          },
          {
            name: 'DISNSRS (Dispersed NS Reservation Support)',
            bits: '4',
            size: '1b',
            description:
              'CDW10 bit 4 in Acquire/Register/Release allowing CNTID=FFFDh for dispersed namespaces.',
          },
        ],
        notes:
          'After a Domain division event resolves, reservation state across domains must synchronize or the ANA Group stays Inaccessible / transitions to Persistent Loss (Section 3.2.5.2).',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2.5.2 (p. 113), Sections 7.5-7.8 (pp. 597-601), Features 82h-83h (pp. 537-538), Section 8.1.25 (pp. 727-735)',
      },
    ],
    sourceCitation:
      'NVM Express Base Specification, Revision 2.4, Sections 7.5-7.8 (pp. 597-601) & Section 8.1.25 (pp. 727-735)',
  },
];
