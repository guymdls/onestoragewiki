import type {
  CommandNegativeTesterWorkbench,
  SpecProvenance,
} from '../../schema/atlas';

const PROV_BASE_SQE: SpecProvenance = {
  status: 'normative-spec',
  requirementLevel: 'mandatory',
  specName: 'NVM Express Base Specification 2.4',
  sectionRef: 'Section 4.1.1, Figures 92–93 (Common Command Format)',
  sourceCitation:
    'NVM Express Base Specification, Revision 2.4 (Ratified 2026-07-31), Section 4.1.1, Figures 92–93',
};

const PROV_BASE_CQE: SpecProvenance = {
  status: 'normative-spec',
  requirementLevel: 'mandatory',
  specName: 'NVM Express Base Specification 2.4',
  sectionRef: 'Section 4.2.1 & 4.2.3, Figures 97–99, 101–103 (Common CQE & Status Field)',
  sourceCitation:
    'NVM Express Base Specification, Revision 2.4 (Ratified 2026-07-31), Sections 4.2.1 & 4.2.3, Figures 97–99 & 101–103',
};

const PROV_BASE_PRP: SpecProvenance = {
  status: 'normative-spec',
  requirementLevel: 'mandatory',
  specName: 'NVM Express Base Specification 2.4',
  sectionRef: 'Section 4.3.1, Figures 110–113 (PRP Entry & PRP List Alignment)',
  sourceCitation:
    'NVM Express Base Specification, Revision 2.4 (Ratified 2026-07-31), Section 4.3.1, Figures 110–113 & Section 4.2.3.1, Figure 103 (SC=13h)',
};

const PROV_NVM_WRITE: SpecProvenance = {
  status: 'normative-spec',
  requirementLevel: 'mandatory',
  specName: 'NVM Express NVM Command Set Specification 1.3',
  sectionRef: 'Section 3.3.6, Figures 69–75 (Write Command 01h)',
  sourceCitation:
    'NVM Express NVM Command Set Specification, Revision 1.3 (Ratified 2026-07-31), Section 3.3.6, Figures 69–75',
};

const PROV_NVM_WRITE_OPT: SpecProvenance = {
  status: 'normative-spec',
  requirementLevel: 'optional',
  specName: 'NVM Express NVM Command Set Specification 1.3',
  sectionRef: 'Section 3.3.6, Figures 69, 71–75 (PI / Directives / DSM)',
  sourceCitation:
    'NVM Express NVM Command Set Specification, Revision 1.3 (Ratified 2026-07-31), Section 3.3.6, Figures 69, 71–75 & Section 5.3.1.4.1, Figures 165–167',
};

export const workbench: CommandNegativeTesterWorkbench = {
  id: 'host-workload-tester',
  order: 2,
  title: 'NVMe 64B SQE Frame & Negative Test Workbench',
  shortTitle: 'Workload & FW Test',
  teamPersona: 'workload-test',
  teamLabel: 'Host Workload & FW Test',
  tagline:
    'Inspect bit-exact 64-byte NVMe Submission Queue Entries (CDW0–CDW15), inject boundary/DMA/FDP/ZNS/OCP faults, and trace exact 16-byte CQE status codes and silent firmware side-effects.',
  anchorEntityIds: [
    'host-user-app',
    'host-app-spdk-userspace',
    'host-nvme-driver',
    'nvme-io-sq',
    'nvme-io-cq',
    'nvme-admin-sq',
    'nvme-prp-sgl-dma',
    'nvme-controller',
    'ocp-event-injection',
  ],
  relatedFlowIds: [
    'flow-nvme-io-sq-cq-doorbell',
    'flow-fdp-placement-write-ruh',
    'flow-zns-kv-namespace-ops',
    'flow-nvme-admin-cmd-lifecycle',
    'flow-io-uring-nvme-read',
  ],
  stackSyncRules: [
    {
      layerId: 'nvme-descriptors',
      optionId: 'prp-host-dram',
      applyModeId: 'tv-prp2-nonzero-offset',
      syncNote:
        'Custom Stack uses Host DRAM PRPs (CDW0.PSDT=00b) — highlighting PRP2 direct page-offset boundary gate (SCT=0h, SC=13h).',
    },
    {
      layerId: 'nvme-descriptors',
      optionId: 'sgl-host-dram',
      applyModeId: 'psdt:sgl',
      syncNote:
        'Custom Stack uses Host DRAM SGLs — switching interactive SQE bit-grid to CDW0.PSDT=01b (CDW6–CDW9 carry 128-bit SGL1).',
    },
    {
      layerId: 'command-set',
      optionId: 'nvm-fdp',
      applyModeId: 'tv-fdp-invalid-pid',
      syncNote:
        'Custom Stack selected Flexible Data Placement (FDP) — focusing on DTYPE=02h / CDW13.DSPEC invalid PID silent fallback + Log 23h Event 03h.',
    },
    {
      layerId: 'command-set',
      optionId: 'zns-zones',
      applyModeId: 'tv-zns-out-of-order-write',
      syncNote:
        'Custom Stack selected Zoned Namespaces (CSI 02h) — focusing on SLBA != Write Pointer (WP) negative test (SCT=1h, SC=BCh Zone Invalid Write).',
    },
    {
      layerId: 'io-engine',
      optionId: 'spdk-pmd',
      applyModeId: 'harness:spdk-pmd',
      syncNote:
        'Custom Stack selected SPDK Userspace PMD — raw 64B SQE packing bypasses kernel block limits, making host-side MDTS & PRP offset checks essential.',
    },
    {
      layerId: 'io-engine',
      optionId: 'io-uring-cmd',
      applyModeId: 'harness:io-uring-cmd',
      syncNote:
        'Custom Stack selected io_uring_cmd NVMe Passthrough (/dev/ngXnY) — enables direct 64B SQE opcode & CDW10–CDW15 negative testing from user space.',
    },
    {
      layerId: 'ssd-media',
      optionId: 'high-density-qlc-16k-iu',
      applyModeId: 'tv-unaligned-4k-16k-iu',
      syncNote:
        'Custom Stack selected 16 KiB Coarse IU QLC media — focusing on unaligned 4 KiB write RMW penalty & OCP Log C0h SMART-21 tracking.',
    },
  ],
  firstPrinciples: {
    problem:
      'OS block layers sanitize lengths, align buffers, and mask illegal fields — hiding controller firmware parser bugs, DMA descriptor vulnerabilities, and silent write-amplification traps until production workloads hit edge cases.',
    physicalBottleneck:
      'Every NVMe command is a tightly packed 64-byte DMA frame (16 dwords) parsed at millions of IOPS in controller silicon and firmware; malformed PRPs corrupt host/controller DMA engines, while legal-but-unaligned or invalid-PID writes silently trigger internal NAND RMW or fallback placement without ever failing a CQE.',
    mechanism:
      'Workload generators and FW test harnesses (nvme-cli passthrough, io_uring_cmd, SPDK raw SQE submission, and OCP FID C0h Event Injection) craft deterministic positive and negative 64B SQEs to verify exact parser abort gates, 16B CQE status fields (SCT, SC, DNR, P), and non-aborting log/telemetry side-effects.',
    specConstruct:
      'NVMe Base 2.4 Common SQE/CQE (Figs. 92–93, 97–105), PRP Alignment (Sec. 4.3.1), MDTS (Fig. 338), FDP Feature 1Dh/1Eh & Log 23h (Sec. 8.1.12), NVM Cmd Set 1.3 Write (Sec. 3.3.6) & NPWG/NPWA (Sec. 5.2.2), and OCP DSSD v2.8 Log C0h (SMART-21) & Event Injection FID C0h (Sec. 4.15.3).',
  },
  provenance: {
    status: 'normative-spec',
    requirementLevel: 'mandatory',
    specName: 'NVMe Base 2.4 · NVM Cmd Set 1.3 · OCP DSSD v2.8',
    sectionRef: 'Base Sec. 4.1–4.3, 8.1.12; NVM Sec. 3.3.6, 5.2.2; OCP Sec. 4.8.6, 4.15.3',
    sourceCitation:
      'NVM Express Base 2.4 (2026-07-31), NVM Command Set 1.3 (2026-07-31), & OCP Datacenter NVMe SSD v2.8 FINAL',
  },
  kind: 'command-negative-tester',

  commandDwords: [
    {
      dwordIndex: 0,
      label: 'CDW0 · CID, PSDT, FUSE & Opcode (Bytes 03:00)',
      fields: [
        {
          id: 'cdw0-cid',
          name: 'CID',
          msb: 31,
          lsb: 16,
          defaultHex: '0x0042',
          description:
            'Command Identifier uniquely identifying the command within its Submission Queue; echoed verbatim in CQE DW3[15:00]. Value FFFFh should not be used.',
          provenance: PROV_BASE_SQE,
        },
        {
          id: 'cdw0-psdt',
          name: 'PSDT',
          msb: 15,
          lsb: 14,
          defaultHex: '0x0',
          description:
            'PRP or SGL for Data Transfer: 00b = PRPs Used (PRP1/PRP2); 01b = SGLs Used with contiguous MPTR address; 10b = SGLs Used with MPTR pointing to 1 qword-aligned SGL descriptor; 11b = Reserved.',
          provenance: PROV_BASE_SQE,
        },
        {
          id: 'cdw0-rsvd',
          name: 'Rsvd',
          msb: 13,
          lsb: 10,
          defaultHex: '0x0',
          description: 'Reserved bits in CDW0; host shall clear to 0h.',
          provenance: PROV_BASE_SQE,
        },
        {
          id: 'cdw0-fuse',
          name: 'FUSE',
          msb: 9,
          lsb: 8,
          defaultHex: '0x0',
          description:
            'Fused Operation: 00b = Normal operation; 01b = First command of fused pair (e.g. Compare); 10b = Second command (e.g. Write); 11b = Reserved.',
          provenance: PROV_BASE_SQE,
        },
        {
          id: 'cdw0-opc',
          name: 'OPC',
          msb: 7,
          lsb: 0,
          defaultHex: '0x01',
          description:
            'Combined Opcode (bits [7:2] Function + bits [1:0] Data Transfer Direction): 01h = NVM/ZNS Write, 02h = NVM Read, 09h = Admin Set Features.',
          provenance: PROV_BASE_SQE,
        },
      ],
    },
    {
      dwordIndex: 1,
      label: 'CDW1 · Namespace Identifier (Bytes 07:04)',
      fields: [
        {
          id: 'cdw1-nsid',
          name: 'NSID',
          msb: 31,
          lsb: 0,
          defaultHex: '0x00000001',
          description:
            'Target Namespace Identifier (1..NN). Set to 00000000h for Endurance-Group or Subsystem-scoped Admin commands such as Set Features FID 1Dh/C0h; invalid NSID aborts with SCT=0h, SC=0Bh (Invalid Namespace or Format).',
          provenance: PROV_BASE_SQE,
        },
      ],
    },
    {
      dwordIndex: 2,
      label: 'CDW2 · Command Specific / LBTU High (Bytes 11:08)',
      fields: [
        {
          id: 'cdw2-rsvd',
          name: 'Reserved',
          msb: 31,
          lsb: 16,
          defaultHex: '0x0000',
          description:
            'Reserved bits [63:48] of the CDW2–CDW3 pair for NVM Read (02h) and Write (01h) commands.',
          provenance: PROV_NVM_WRITE_OPT,
        },
        {
          id: 'cdw2-lbtu-hi',
          name: 'LBTU[47:32]',
          msb: 15,
          lsb: 0,
          defaultHex: '0x0000',
          description:
            'Logical Block Tags Upper bits [47:32] (MSB of LBST for 32b Guard Protection Information; ignored for 16b/64b Guard PI or when namespace has no PI).',
          provenance: PROV_NVM_WRITE_OPT,
        },
      ],
    },
    {
      dwordIndex: 3,
      label: 'CDW3 · Command Specific / LBTU Low (Bytes 15:12)',
      fields: [
        {
          id: 'cdw3-lbtu-lo',
          name: 'LBTU[31:0]',
          msb: 31,
          lsb: 0,
          defaultHex: '0x00000000',
          description:
            'Logical Block Tags Upper bits [31:00], combined with CDW14 (LBTL) for variable-sized LBST/ILBRT under 32b or 64b Guard Protection Information; ignored when PI is not formatted.',
          provenance: PROV_NVM_WRITE_OPT,
        },
      ],
    },
    {
      dwordIndex: 4,
      label: 'CDW4 · Metadata Pointer Low (Bytes 19:16)',
      fields: [
        {
          id: 'cdw4-mptr-lo',
          name: 'MPTR[31:2]',
          msb: 31,
          lsb: 2,
          defaultHex: '0x00000000',
          description:
            'Lower address bits of 64-bit Metadata Pointer (MPTR) for separate (DIX) metadata buffers; unused (0h) when metadata size is 0 or interleaved (DIF).',
          provenance: PROV_BASE_SQE,
        },
        {
          id: 'cdw4-mptr-align',
          name: 'Align',
          msb: 1,
          lsb: 0,
          defaultHex: '0x0',
          description:
            'MPTR alignment bits: dword-aligned (00b) when PSDT=00b; qword-aligned ([2:0]=000b) when PSDT=10b (MPTR points to SGL segment).',
          provenance: PROV_BASE_SQE,
        },
      ],
    },
    {
      dwordIndex: 5,
      label: 'CDW5 · Metadata Pointer High (Bytes 23:20)',
      fields: [
        {
          id: 'cdw5-mptr-hi',
          name: 'MPTR[63:32]',
          msb: 31,
          lsb: 0,
          defaultHex: '0x00000000',
          description: 'Upper 32 bits of 64-bit Metadata Pointer (MPTR).',
          provenance: PROV_BASE_SQE,
        },
      ],
    },
    {
      dwordIndex: 6,
      label: 'CDW6 · DPTR PRP1 Low / SGL1 Addr Low (Bytes 27:24)',
      fields: [
        {
          id: 'cdw6-prp1-pba-lo',
          name: 'PRP1 PBA[31:12]',
          msb: 31,
          lsb: 12,
          defaultHex: '0x10400',
          description:
            'Lower 20 bits of 4 KiB Page Base Address for PRP Entry 1 (assuming CC.MPS=0 -> 4 KiB page). When CDW0.PSDT=01b/10b, CDW6–CDW7 instead carry SGL1 Address[63:00].',
          provenance: PROV_BASE_PRP,
        },
        {
          id: 'cdw6-prp1-offset',
          name: 'PRP1 Off[11:2]',
          msb: 11,
          lsb: 2,
          defaultHex: '0x000',
          description:
            'Byte offset (dword index) inside the first 4 KiB host memory page. Per NVMe Base 2.4 Sec. 4.3.1, PRP1 MAY carry a non-zero offset depending on command definition.',
          provenance: PROV_BASE_PRP,
        },
        {
          id: 'cdw6-prp1-align',
          name: 'Align',
          msb: 1,
          lsb: 0,
          defaultHex: '0x0',
          description:
            'PRP1 dword alignment bits [1:0] shall be cleared to 00b; controller may abort with SC=13h (PRP Offset Invalid) if non-zero or treat as 00b.',
          provenance: PROV_BASE_PRP,
        },
      ],
    },
    {
      dwordIndex: 7,
      label: 'CDW7 · DPTR PRP1 High / SGL1 Addr High (Bytes 31:28)',
      fields: [
        {
          id: 'cdw7-prp1-pba-hi',
          name: 'PRP1 PBA[63:32]',
          msb: 31,
          lsb: 0,
          defaultHex: '0x00000002',
          description:
            'Upper 32 bits of 64-bit host physical/IOVA address for PRP Entry 1 (or SGL1 Address[63:32] when PSDT=01b/10b).',
          provenance: PROV_BASE_PRP,
        },
      ],
    },
    {
      dwordIndex: 8,
      label: 'CDW8 · DPTR PRP2 Low / SGL1 Len (Bytes 35:32)',
      fields: [
        {
          id: 'cdw8-prp2-pba-lo',
          name: 'PRP2 PBA[31:12]',
          msb: 31,
          lsb: 12,
          defaultHex: '0x00000',
          description:
            'Lower Page Base Address bits of PRP Entry 2 (reserved if transfer <= 1 page; 2nd data page PBA if crossing 1 page boundary; PRP List pointer if crossing > 1 boundary; or SGL1 Length when PSDT != 00b).',
          provenance: PROV_BASE_PRP,
        },
        {
          id: 'cdw8-prp2-offset',
          name: 'PRP2 Off[11:2]',
          msb: 11,
          lsb: 2,
          defaultHex: '0x000',
          description:
            'CRITICAL DMA GATE: When PRP2 is a direct 2nd data page (not a PRP List pointer), Offset [11:00] SHALL be cleared to 0h. Any non-zero offset aborts with SCT=0h, SC=13h (PRP Offset Invalid).',
          provenance: PROV_BASE_PRP,
        },
        {
          id: 'cdw8-prp2-align',
          name: 'Align',
          msb: 1,
          lsb: 0,
          defaultHex: '0x0',
          description:
            'PRP2 alignment bits [1:0] shall be 00b (and [2:0]=000b qword-aligned if PRP2 is a PRP List pointer).',
          provenance: PROV_BASE_PRP,
        },
      ],
    },
    {
      dwordIndex: 9,
      label: 'CDW9 · DPTR PRP2 High / SGL1 Type (Bytes 39:36)',
      fields: [
        {
          id: 'cdw9-prp2-pba-hi',
          name: 'PRP2 PBA[63:32]',
          msb: 31,
          lsb: 0,
          defaultHex: '0x00000000',
          description:
            'Upper 32 bits of 64-bit PRP Entry 2 address (or SGL1 Reserved [23:0] + SGL Descriptor Type/SubType [31:24] when PSDT=01b/10b).',
          provenance: PROV_BASE_PRP,
        },
      ],
    },
    {
      dwordIndex: 10,
      label: 'CDW10 · Starting LBA Low / Set Features FID (Bytes 43:40)',
      fields: [
        {
          id: 'cdw10-slba-lo',
          name: 'SLBA[31:0]',
          msb: 31,
          lsb: 0,
          defaultHex: '0x00000100',
          description:
            'Lower 32 bits of 64-bit Starting LBA for NVM/ZNS Read & Write (Fig. 70). For Admin Set Features (OPC=09h, Fig. 464), bit [31]=SV (Save) and bits [07:00]=FID (Feature Identifier).',
          provenance: PROV_NVM_WRITE,
        },
      ],
    },
    {
      dwordIndex: 11,
      label: 'CDW11 · Starting LBA High / Feature Attr (Bytes 47:44)',
      fields: [
        {
          id: 'cdw11-slba-hi',
          name: 'SLBA[63:32]',
          msb: 31,
          lsb: 0,
          defaultHex: '0x00000000',
          description:
            'Upper 32 bits of 64-bit Starting LBA for NVM/ZNS Read & Write (Fig. 70). For Set Features FID=1Dh (Fig. 499), bits [15:00]=ENDGID; for OCP FID=C0h, bits [6:0]=Number of Event Injections.',
          provenance: PROV_NVM_WRITE,
        },
      ],
    },
    {
      dwordIndex: 12,
      label: 'CDW12 · LR, FUA, PRINFO, STC, DTYPE, CETYPE & NLB (Bytes 51:48)',
      fields: [
        {
          id: 'cdw12-lr',
          name: 'LR',
          msb: 31,
          lsb: 31,
          defaultHex: '0x0',
          description:
            'Limited Retry: 1b instructs the controller to apply limited retry efforts during media error recovery.',
          provenance: PROV_NVM_WRITE,
        },
        {
          id: 'cdw12-fua',
          name: 'FUA',
          msb: 30,
          lsb: 30,
          defaultHex: '0x0',
          description:
            'Force Unit Access: 1b requires user data and metadata to be written to non-volatile media before command completion is posted.',
          provenance: PROV_NVM_WRITE,
        },
        {
          id: 'cdw12-prinfo',
          name: 'PRINFO',
          msb: 29,
          lsb: 26,
          defaultHex: '0x0',
          description:
            'Protection Information field (PRCHK [28:26] Guard/AppTag/RefTag checks + PRACT [29] action bit).',
          provenance: PROV_NVM_WRITE_OPT,
        },
        {
          id: 'cdw12-rsvd',
          name: 'R',
          msb: 25,
          lsb: 25,
          defaultHex: '0x0',
          description: 'Reserved bit in Write/Read CDW12; cleared to 0b.',
          provenance: PROV_NVM_WRITE,
        },
        {
          id: 'cdw12-stc',
          name: 'STC',
          msb: 24,
          lsb: 24,
          defaultHex: '0x0',
          description:
            'Storage Tag Check: 1b enables Storage Tag verification for namespaces formatted with end-to-end Protection Information.',
          provenance: PROV_NVM_WRITE_OPT,
        },
        {
          id: 'cdw12-dtype',
          name: 'DTYPE',
          msb: 23,
          lsb: 20,
          defaultHex: '0x0',
          description:
            'Directive Type for Write (01h): 0h = No Directive, 1h = Streams Directive, 2h = Data Placement Directive (FDP). If any directive is enabled and DTYPE is unsupported/disabled, aborts with SC=02h.',
          provenance: PROV_NVM_WRITE_OPT,
        },
        {
          id: 'cdw12-cetype',
          name: 'CETYPE',
          msb: 19,
          lsb: 16,
          defaultHex: '0x0',
          description:
            'Command Extension Type: 0h selects standard CDW13 DSM layout (Fig. 72); non-zero selects Command Extension Value (CEV) in CDW13[15:00] (Fig. 73).',
          provenance: PROV_NVM_WRITE_OPT,
        },
        {
          id: 'cdw12-nlb',
          name: 'NLB',
          msb: 15,
          lsb: 0,
          defaultHex: '0x0000',
          description:
            "Number of Logical Blocks (0's-based: 0x0000 = 1 LBA = 4 KiB; 0x0003 = 4 LBAs = 16 KiB). Exceeding Identify Controller MDTS aborts with SCT=0h, SC=02h. For Set Features FID=1Dh (Fig. 500), [15:8]=FDPCIDX and [0]=FDPE.",
          provenance: PROV_NVM_WRITE,
        },
      ],
    },
    {
      dwordIndex: 13,
      label: 'CDW13 · DSPEC (FDP PID) & Dataset Mgmt Hints (Bytes 55:52)',
      fields: [
        {
          id: 'cdw13-dspec',
          name: 'DSPEC',
          msb: 31,
          lsb: 16,
          defaultHex: '0x0000',
          description:
            'Directive Specific (Write CDW13[31:16]): carries 16-bit FDP Placement Identifier (PID = {RGID, PHNDL} per Base 2.4 Figs. 296–297) when DTYPE=2h.',
          provenance: PROV_NVM_WRITE_OPT,
        },
        {
          id: 'cdw13-rsvd',
          name: 'Reserved',
          msb: 15,
          lsb: 8,
          defaultHex: '0x00',
          description: 'Reserved byte when CETYPE=0h (cleared to 00h).',
          provenance: PROV_NVM_WRITE_OPT,
        },
        {
          id: 'cdw13-incprs',
          name: 'INC',
          msb: 7,
          lsb: 7,
          defaultHex: '0x0',
          description: 'DSM Incompressible (INCPRS): 1b hints that the payload is not compressible.',
          provenance: PROV_NVM_WRITE_OPT,
        },
        {
          id: 'cdw13-seqreq',
          name: 'SEQ',
          msb: 6,
          lsb: 6,
          defaultHex: '0x0',
          description:
            'DSM Sequential Request (SEQREQ): 1b hints that the command is part of a sequential read or write stream.',
          provenance: PROV_NVM_WRITE_OPT,
        },
        {
          id: 'cdw13-al',
          name: 'AL',
          msb: 5,
          lsb: 4,
          defaultHex: '0x0',
          description:
            'DSM Access Latency: 00b = None, 01b = Idle (longer latency acceptable), 10b = Normal, 11b = Low.',
          provenance: PROV_NVM_WRITE_OPT,
        },
        {
          id: 'cdw13-af',
          name: 'AF',
          msb: 3,
          lsb: 0,
          defaultHex: '0x0',
          description:
            'DSM Access Frequency hint (0h = no frequency information provided).',
          provenance: PROV_NVM_WRITE_OPT,
        },
      ],
    },
    {
      dwordIndex: 14,
      label: 'CDW14 · Logical Block Tags Lower (Bytes 59:56)',
      fields: [
        {
          id: 'cdw14-lbtl',
          name: 'LBTL',
          msb: 31,
          lsb: 0,
          defaultHex: '0x00000000',
          description:
            'Logical Block Tags Lower (variable-sized LBST / ILBRT for 16b/32b/64b Guard Protection Information; ignored if PI is disabled).',
          provenance: PROV_NVM_WRITE_OPT,
        },
      ],
    },
    {
      dwordIndex: 15,
      label: 'CDW15 · Logical Block Application Tag & Mask (Bytes 63:60)',
      fields: [
        {
          id: 'cdw15-lbatm',
          name: 'LBATM',
          msb: 31,
          lsb: 16,
          defaultHex: '0x0000',
          description:
            'Logical Block Application Tag Mask (bitmask selecting Application Tag bits verified during PI check).',
          provenance: PROV_NVM_WRITE_OPT,
        },
        {
          id: 'cdw15-lbat',
          name: 'LBAT',
          msb: 15,
          lsb: 0,
          defaultHex: '0x0000',
          description:
            'Logical Block Application Tag written/verified in protection metadata when PI is enabled.',
          provenance: PROV_NVM_WRITE_OPT,
        },
      ],
    },
  ],

  completionFields: [
    {
      id: 'cqe-dw0-cs',
      dwordIndex: 0,
      name: 'Command Specific (DW0)',
      msb: 31,
      lsb: 0,
      description:
        'Command-specific 32-bit completion result (e.g., Get Features attribute or Zone Append allocated LBA low); reserved (00000000h) for standard NVM Write.',
      provenance: PROV_BASE_CQE,
    },
    {
      id: 'cqe-dw1-cs',
      dwordIndex: 1,
      name: 'Command Specific / Rsvd (DW1)',
      msb: 31,
      lsb: 0,
      description:
        'Command-specific upper 32-bit result (or reserved 00000000h when unused by the command).',
      provenance: PROV_BASE_CQE,
    },
    {
      id: 'cqe-dw2-sqid',
      dwordIndex: 2,
      name: 'SQID',
      msb: 31,
      lsb: 16,
      description:
        'Submission Queue Identifier (0h = Admin SQ; 1h..FFFFh = I/O SQ) from which the completed command was fetched on the NVMe over PCIe transport.',
      provenance: PROV_BASE_CQE,
    },
    {
      id: 'cqe-dw2-sqhd',
      dwordIndex: 2,
      name: 'SQHD',
      msb: 15,
      lsb: 0,
      description:
        'Current Submission Queue Head Pointer indicating which SQ slots have been consumed by the controller and may be recycled by the host.',
      provenance: PROV_BASE_CQE,
    },
    {
      id: 'cqe-dw3-dnr',
      dwordIndex: 3,
      name: 'DNR',
      msb: 31,
      lsb: 31,
      description:
        'Do Not Retry: 1b indicates re-submitting the identical command to any controller in the NVM subsystem is expected to fail; 0b indicates retry may succeed (cleared to 0b when SCT=0h and SC=00h).',
      provenance: PROV_BASE_CQE,
    },
    {
      id: 'cqe-dw3-m',
      dwordIndex: 3,
      name: 'M',
      msb: 30,
      lsb: 30,
      description:
        'More: 1b indicates additional diagnostic information for this command is logged in the Error Information Log Page (LID 01h).',
      provenance: PROV_BASE_CQE,
    },
    {
      id: 'cqe-dw3-crd',
      dwordIndex: 3,
      name: 'CRD',
      msb: 29,
      lsb: 28,
      description:
        'Command Retry Delay: 00b = no delay specified; 01b/10b/11b selects Identify Controller CRDT1/CRDT2/CRDT3 backoff timer before retry.',
      provenance: PROV_BASE_CQE,
    },
    {
      id: 'cqe-dw3-sct',
      dwordIndex: 3,
      name: 'SCT',
      msb: 27,
      lsb: 25,
      description:
        'Status Code Type: 0h = Generic Command Status, 1h = Command Specific Status, 2h = Media & Data Integrity Errors, 3h = Path Related Status, 7h = Vendor Specific.',
      provenance: PROV_BASE_CQE,
    },
    {
      id: 'cqe-dw3-sc',
      dwordIndex: 3,
      name: 'SC',
      msb: 24,
      lsb: 17,
      description:
        '8-bit Status Code qualified by SCT (e.g., SCT=0h: 00h Success, 02h Invalid Field, 0Ch Command Sequence Error, 13h PRP Offset Invalid; SCT=1h: B9h Zone Is Full, BCh Zone Invalid Write).',
      provenance: PROV_BASE_CQE,
    },
    {
      id: 'cqe-dw3-p',
      dwordIndex: 3,
      name: 'P',
      msb: 16,
      lsb: 16,
      description:
        'Phase Tag: inverted on every wrap of the Completion Queue ring. Controller shall update the Phase Tag in the last write of the CQE so host polling observes an atomic entry.',
      provenance: PROV_BASE_CQE,
    },
    {
      id: 'cqe-dw3-cid',
      dwordIndex: 3,
      name: 'CID',
      msb: 15,
      lsb: 0,
      description:
        'Command Identifier echoed from SQE CDW0[31:16] so the host driver/harness completes the exact outstanding I/O context.',
      provenance: PROV_BASE_CQE,
    },
  ],

  testVectors: [
    {
      id: 'tv-valid-aligned-4k-write',
      title: 'Valid Aligned 4 KiB NVM Write (Opcode 01h, PRP)',
      category: 'valid-baseline',
      outcome: 'pass',
      sqeOverrides: {
        'cdw0-opc': '0x01',
        'cdw0-psdt': '0x0',
        'cdw0-cid': '0x0042',
        'cdw1-nsid': '0x00000001',
        'cdw6-prp1-pba-lo': '0x10400',
        'cdw6-prp1-offset': '0x000',
        'cdw8-prp2-pba-lo': '0x00000',
        'cdw8-prp2-offset': '0x000',
        'cdw10-slba-lo': '0x00000100',
        'cdw12-nlb': '0x0000',
      },
      pipelineStages: [
        {
          stage: 'Host Test Harness',
          detail:
            'Packs 64B NVM Write SQE (OPC=01h, PSDT=00b PRP, SLBA=0x100, NLB=0 -> 1 × 4 KiB LBA) into I/O SQ and writes SQ1TDBL.',
          status: 'ok',
        },
        {
          stage: 'PCIe TLP / DMA Fetch',
          detail:
            'Controller fetches 64B SQE via PCIe MRd TLP, validates 4 KiB-aligned PRP1 (Off=0x000, Align=00b; PRP2 unused for single-page transfer), and pulls 4 KiB payload.',
          status: 'ok',
        },
        {
          stage: 'Controller Command Parser',
          detail:
            'Verifies OPC=01h, active NSID=1, transfer length 4 KiB <= MDTS, and SLBA + 1 <= NSZE.',
          status: 'ok',
        },
        {
          stage: 'Namespace / Placement / Media Gate',
          detail:
            'SLBA 0x100 is aligned to both 4 KiB and 16 KiB IU boundaries; FTL commits write into open DRAM write cache / SLC buffer without RMW.',
          status: 'ok',
        },
        {
          stage: '16B CQE Response',
          detail:
            'Posts CQE to I/O CQ with CID=0x0042, inverted Phase Tag P=1, SCT=0h (Generic), SC=00h (Successful Completion), DNR=0.',
          status: 'ok',
        },
      ],
      expectedCqe: {
        sctHex: '0x0',
        sctName: 'Generic Command Status',
        scHex: '0x00',
        scName: 'Successful Completion',
        dnr: 0,
        phaseBit: 1,
      },
      sideEffects: [
        'Single-page PRP1 DMA transfer completes without reading PRP2 (PRP2 is reserved when data does not cross a host page boundary per NVMe Base 2.4 Fig. 93).',
        'CQE DW2.SQHD advances by 1 slot, releasing the SQE slot for host reuse once host rings CQ1HDBL.',
        'OCP Log Page C0h SMART-21 (Unaligned I/O, Bytes 143:136) does not increment because SLBA 0x100 is IU-aligned.',
      ],
      cliHint:
        'nvme write /dev/nvme0n1 --start-block=0x100 --block-count=0 --data-size=4096 --data=payload_4k.bin',
      activeEntityIds: [
        'host-user-app',
        'host-nvme-driver',
        'nvme-io-sq',
        'nvme-prp-sgl-dma',
        'nvme-controller',
        'nvme-namespace',
        'nvme-io-cq',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'NVMe Base 2.4 & NVM Command Set 1.3',
        sectionRef: 'Base Sec. 4.1.1, 4.2.3.1 (Figs. 92–93, 101–103); NVM Sec. 3.3.6 (Figs. 69–75)',
        sourceCitation:
          'NVMe Base 2.4 (2026-07-31), Sec. 4.1.1 & 4.2.3.1; NVM Command Set 1.3 (2026-07-31), Sec. 3.3.6',
      },
    },
    {
      id: 'tv-valid-fdp-placement-write',
      title: 'Valid FDP Placement Write (DTYPE=02h, Valid CDW13.DSPEC PID)',
      category: 'valid-baseline',
      outcome: 'pass',
      sqeOverrides: {
        'cdw0-opc': '0x01',
        'cdw0-cid': '0x0043',
        'cdw1-nsid': '0x00000001',
        'cdw6-prp1-pba-lo': '0x10400',
        'cdw8-prp2-pba-lo': '0x10500',
        'cdw10-slba-lo': '0x00000200',
        'cdw12-dtype': '0x2',
        'cdw12-nlb': '0x0003',
        'cdw13-dspec': '0x0002',
      },
      pipelineStages: [
        {
          stage: 'Host Test Harness',
          detail:
            'Packs 16 KiB FDP Write (NLB=0x0003 -> 4 LBAs, CDW12.DTYPE=2h Data Placement, CDW13.DSPEC=0x0002 valid Placement Identifier PID).',
          status: 'ok',
        },
        {
          stage: 'PCIe TLP / DMA Fetch',
          detail:
            'Controller fetches SQE and transfers 4 contiguous 4 KiB pages via PRP1 + PRP List pointer in PRP2 (qword-aligned).',
          status: 'ok',
        },
        {
          stage: 'Controller Command Parser',
          detail:
            'Confirms Data Placement Directive (DTYPE=02h) is enabled on NSID 1 and Endurance Group FDP is active (FDPE=1b).',
          status: 'ok',
        },
        {
          stage: 'Namespace / Placement / Media Gate',
          detail:
            'Decodes PID 0x0002 via namespace Placement Handle List -> maps to target Reclaim Unit Handle (RUH) and writes into its dedicated open Reclaim Unit (RU).',
          status: 'ok',
        },
        {
          stage: '16B CQE Response',
          detail:
            'Completes cleanly with CID=0x0043, P=1, SCT=0h (Generic), SC=00h (Successful Completion), DNR=0.',
          status: 'ok',
        },
      ],
      expectedCqe: {
        sctHex: '0x0',
        sctName: 'Generic Command Status',
        scHex: '0x00',
        scName: 'Successful Completion',
        dnr: 0,
        phaseBit: 1,
      },
      sideEffects: [
        'User data isolated into the open Reclaim Unit (RU) referenced by the target RUH, preventing mixed-lifetime garbage collection amplification.',
        'FDP Statistics Log Page (LID 22h) increments Host Bytes with Media Written (HBMW) and Media Bytes with Media Written (MBMW) in lockstep (WAF ~ 1.0x).',
        'Reclaim Unit Handle Usage Log Page (LID 21h) decrements Remaining Capacity (RUAMW) for the target RUH; no FDP Event is recorded in Log 23h.',
      ],
      cliHint:
        'nvme write /dev/nvme0n1 --start-block=0x200 --block-count=3 --data-size=16384 --dir-type=2 --dir-spec=0x0002 --data=stream_16k.bin',
      activeEntityIds: [
        'host-app-spdk-userspace',
        'nvme-io-sq',
        'nvme-controller',
        'nvme-fdp-subsystem',
        'nvme-fdp-ruh',
        'nvme-io-cq',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'optional',
        specName: 'NVMe Base 2.4 & NVM Command Set 1.3',
        sectionRef: 'Base Sec. 8.1.9.4, 8.1.12 (Figs. 296–297); NVM Sec. 3.3.6 (Figs. 71–72)',
        sourceCitation:
          'NVMe Base 2.4 (2026-07-31), Sec. 8.1.9.4 & 8.1.12; NVM Command Set 1.3 (2026-07-31), Sec. 3.3.6, Figs. 71–72',
      },
    },
    {
      id: 'tv-boundary-mdts-exceeded',
      title: 'Boundary Violation: Transfer Exceeds MDTS (NLB > Controller Max)',
      category: 'boundary-violation',
      outcome: 'abort-cqe',
      sqeOverrides: {
        'cdw0-opc': '0x01',
        'cdw0-cid': '0x0044',
        'cdw1-nsid': '0x00000001',
        'cdw6-prp1-pba-lo': '0x10400',
        'cdw8-prp2-pba-lo': '0x10800',
        'cdw10-slba-lo': '0x00000400',
        'cdw12-nlb': '0x0080',
      },
      pipelineStages: [
        {
          stage: 'Host Test Harness',
          detail:
            'Bypasses kernel max_hw_sectors splitting via io_uring_cmd / SPDK raw SQE, setting CDW12.NLB=0x0080 (129 × 4 KiB = 516 KiB) against a controller reporting MDTS=7 (2^7 × 4 KiB = 512 KiB).',
          status: 'ok',
        },
        {
          stage: 'PCIe TLP / DMA Fetch',
          detail:
            'Controller fetches the 64B SQE from I/O SQ over PCIe; payload DMA is deferred until parser length validation passes.',
          status: 'ok',
        },
        {
          stage: 'Controller Command Parser',
          detail:
            'ABORT GATE: (NLB + 1) × LBA_size = 516 KiB > 2^MDTS × CAP.MPSMIN (512 KiB). Per NVMe Base 2.4 Fig. 338 Byte 77, command is aborted with Invalid Field in Command.',
          status: 'fail',
        },
        {
          stage: 'Namespace / Placement / Media Gate',
          detail:
            'Skipped — zero payload DMA transfers initiated, zero PRP List pages fetched, and zero FTL/DRAM write buffers allocated.',
          status: 'fail',
        },
        {
          stage: '16B CQE Response',
          detail:
            'Posts abort CQE with CID=0x0044, P=1, SCT=0h (Generic Command Status), SC=02h (Invalid Field in Command), DNR=1b.',
          status: 'fail',
        },
      ],
      expectedCqe: {
        sctHex: '0x0',
        sctName: 'Generic Command Status',
        scHex: '0x02',
        scName: 'Invalid Field in Command',
        dnr: 1,
        phaseBit: 1,
      },
      sideEffects: [
        'Controller aborts cleanly before walking host PRP List or issuing payload PCIe MRd TLPs — validating that oversized SQEs cannot overflow internal DMA scatter-gather tables.',
        'DNR=1b indicates re-submitting the identical oversized SQE will fail again; host workload generator must split transfer to <= MDTS.',
        'Note per Fig. 338 Byte 77: MDTS does not apply to non-data-transfer commands such as Write Zeroes (08h), Verify (0Ch), or Write Uncorrectable (04h).',
      ],
      cliHint:
        'nvme io-passthru /dev/nvme0n1 --opcode=0x01 --namespace-id=1 --cdw10=0x400 --cdw12=0x00000080 --data-len=528384 --write',
      activeEntityIds: [
        'host-user-app',
        'host-nvme-driver',
        'nvme-io-sq',
        'nvme-controller',
        'nvme-cmd-arbiter',
        'nvme-io-cq',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'NVM Express Base Specification 2.4',
        sectionRef: 'Section 5.2.14.2.1 (Fig. 338, Byte 77 MDTS) & Section 4.2.3.1 (Figs. 101–103, SC=02h)',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4 (Ratified 2026-07-31), Section 5.2.14.2.1 Figure 338 (Byte 77) & Section 4.2.3.1 Figure 103',
      },
    },
    {
      id: 'tv-prp2-nonzero-offset',
      title: 'DMA Violation: Non-Zero Direct PRP2 Page Offset (PRP2[11:2] != 0)',
      category: 'boundary-violation',
      outcome: 'abort-cqe',
      sqeOverrides: {
        'cdw0-opc': '0x01',
        'cdw0-psdt': '0x0',
        'cdw0-cid': '0x0045',
        'cdw1-nsid': '0x00000001',
        'cdw6-prp1-pba-lo': '0x10400',
        'cdw6-prp1-offset': '0x000',
        'cdw8-prp2-pba-lo': '0x10500',
        'cdw8-prp2-offset': '0x010',
        'cdw8-prp2-align': '0x0',
        'cdw10-slba-lo': '0x00000500',
        'cdw12-nlb': '0x0001',
      },
      pipelineStages: [
        {
          stage: 'Host Test Harness',
          detail:
            'Crafts an 8 KiB (2 × 4 KiB) PRP Write (PSDT=00b, NLB=0x0001) where PRP1 is page-aligned (Off=0x000), but direct 2nd-page pointer PRP2 injects a non-zero offset of 0x040 bytes (PRP2[11:2]=0x010).',
          status: 'ok',
        },
        {
          stage: 'PCIe TLP / DMA Fetch',
          detail:
            'ABORT GATE: Because 8 KiB crosses exactly 1 memory page boundary (with PRP1 Off=0), PRP2 is a direct 2nd data page entry (not a PRP List pointer). Per Sec. 4.3.1 Fig. 111, its Offset [11:00] SHALL be 0h!',
          status: 'fail',
        },
        {
          stage: 'Controller Command Parser',
          detail:
            'DMA descriptor checker traps the illegal non-zero PRP2 offset before generating PCIe MRd TLPs for the second page, preventing out-of-bounds host memory reads.',
          status: 'fail',
        },
        {
          stage: 'Namespace / Placement / Media Gate',
          detail:
            'Skipped — no partial payload is committed to the namespace LBA range.',
          status: 'fail',
        },
        {
          stage: '16B CQE Response',
          detail:
            'Posts abort CQE with CID=0x0045, P=1, SCT=0h (Generic Command Status), SC=13h (PRP Offset Invalid), DNR=1b.',
          status: 'fail',
        },
      ],
      expectedCqe: {
        sctHex: '0x0',
        sctName: 'Generic Command Status',
        scHex: '0x13',
        scName: 'PRP Offset Invalid',
        dnr: 1,
        phaseBit: 1,
      },
      sideEffects: [
        'Validates controller hardware PRP parser catches illegal non-zero offsets on direct PRP2 data pages (and interior PRP List entries) rather than silently masking bits [11:00].',
        'Contrast rule (Sec. 4.3.1): PRP1 MAY carry a non-zero dword-aligned offset, and a PRP2 PRP List pointer (>2 pages) MAY carry a non-zero qword-aligned offset — ONLY direct 2nd data pages and PRP List entries mandate Offset == 0h.',
        'Also note bits [1:0] != 00b: controller is permitted to report SC=13h or operate as if bits [1:0] were cleared to 00b; setting bits [11:2] != 0 isolates the mandatory SC=13h gate.',
      ],
      cliHint:
        'spdk_nvme_ctrlr_cmd_io_raw(ctrlr, qpair, &sqe /* prp2 |= 0x040, nlb=1 */, buf_8k, 8192, cb, ctx)',
      activeEntityIds: [
        'host-app-spdk-userspace',
        'nvme-io-sq',
        'nvme-prp-sgl-dma',
        'nvme-controller',
        'nvme-io-cq',
      ],
      provenance: PROV_BASE_PRP,
    },
    {
      id: 'tv-unaligned-4k-16k-iu',
      title: 'Alignment Edge Case: Unaligned 4 KiB Write on 16 KiB Coarse IU',
      category: 'alignment-rmw',
      outcome: 'pass-with-warning',
      sqeOverrides: {
        'cdw0-opc': '0x01',
        'cdw0-cid': '0x0046',
        'cdw1-nsid': '0x00000001',
        'cdw6-prp1-pba-lo': '0x10400',
        'cdw10-slba-lo': '0x00000101',
        'cdw12-nlb': '0x0000',
      },
      pipelineStages: [
        {
          stage: 'Host Test Harness',
          detail:
            'Issues a 4 KiB Write (NLB=0x0000) to SLBA=0x00000101 (decimal 257; 257 mod 4 = 1 != 0) on a namespace advertising 16 KiB Indirection Unit via NPWG/NPWA = 4 LBAs.',
          status: 'ok',
        },
        {
          stage: 'PCIe TLP / DMA Fetch',
          detail:
            'Host 4 KiB page transfers cleanly over PCIe via aligned PRP1; transport layer sees zero protocol error.',
          status: 'ok',
        },
        {
          stage: 'Controller Command Parser',
          detail:
            'Legal command: per NVM Cmd Set 1.3 Sec. 5.2.2 (Fig. 149), NPWG/NPWA are performance/endurance hints — controller shall function correctly even on non-conformant writes.',
          status: 'ok',
        },
        {
          stage: 'Namespace / Placement / Media Gate',
          detail:
            'WARNING · FTL RMW PENALTY: Start LBA 0x101 is not aligned to the 16 KiB IU. FTL reads the enclosing 16 KiB IU from NAND, merges the 4 KiB overwrite, programs a full 16 KiB IU, and increments OCP Log C0h SMART-21 (Unaligned I/O).',
          status: 'warn',
        },
        {
          stage: '16B CQE Response',
          detail:
            'Returns PASS (SCT=0h, SC=00h, DNR=0) — silent WAF & tail-latency trap unless workload validation monitors OCP Log C0h Bytes 143:136!',
          status: 'warn',
        },
      ],
      expectedCqe: {
        sctHex: '0x0',
        sctName: 'Generic Command Status',
        scHex: '0x00',
        scName: 'Successful Completion',
        dnr: 0,
        phaseBit: 1,
      },
      sideEffects: [
        'OCP Log Page C0h SMART-21 (Bytes 143:136, 8B little-endian Unaligned I/O) increments by +1 (start-LBA alignment check only; saturating counter per SLOG-2; resets on power cycle).',
        'Internal FTL Read-Modify-Write (RMW) reads 16 KiB + writes 16 KiB for a single 4 KiB random overwrite when adjacent writes cannot coalesce (OCP NVMe-OPT-22), inflating OCP SMART-1 Physical Media Units Written.',
        'Validation takeaway: always query Identify Namespace NPWG/NPWA (OCP NVMe-OPT-7) and assert delta(Log C0h SMART-21) == 0 during aligned workload certification.',
      ],
      cliHint:
        'nvme write /dev/nvme0n1 -s 0x101 -c 0 -z 4096 -d p4k.bin && nvme ocp smart-add-log /dev/nvme0 # check Unaligned I/O (Bytes 143:136)',
      activeEntityIds: [
        'host-user-app',
        'nvme-io-sq',
        'nvme-controller',
        'ssd-ftl-engine',
        'ocp-smart-extended-c0',
        'nvme-io-cq',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'OCP DSSD v2.8 & NVM Command Set 1.3',
        sectionRef:
          'OCP Sec. 4.8.6 (SMART-21, Bytes 143:136) & NVMe-OPT-7/22; NVM Sec. 5.2.2 (Figs. 123, 147, 149)',
        sourceCitation:
          'OCP Datacenter NVMe SSD v2.8 FINAL, Sec. 4.8.6 (SMART-21) & NVMe-OPT-7/22; NVMe NVM Command Set 1.3, Sec. 5.2.2 (Figs. 123, 147, 149)',
      },
    },
    {
      id: 'tv-fdp-invalid-pid',
      title: 'FDP Negative Test: Write With Invalid Placement Identifier (PID)',
      category: 'placement-error',
      outcome: 'pass-with-warning',
      sqeOverrides: {
        'cdw0-opc': '0x01',
        'cdw0-cid': '0x0047',
        'cdw1-nsid': '0x00000001',
        'cdw6-prp1-pba-lo': '0x10400',
        'cdw8-prp2-pba-lo': '0x10500',
        'cdw10-slba-lo': '0x00000300',
        'cdw12-dtype': '0x2',
        'cdw12-nlb': '0x0003',
        'cdw13-dspec': '0x00FF',
      },
      pipelineStages: [
        {
          stage: 'Host Test Harness',
          detail:
            'Submits FDP Write (DTYPE=02h) with out-of-range CDW13.DSPEC PID=0x00FF (PHNDL >= namespace Placement Handle count or RGID >= NRG) to an FDP-enabled namespace.',
          status: 'ok',
        },
        {
          stage: 'PCIe TLP / DMA Fetch',
          detail:
            'SQE and 16 KiB host payload transfer normally over PCIe DMA.',
          status: 'ok',
        },
        {
          stage: 'Controller Command Parser',
          detail:
            'Data Placement Directive (DTYPE=02h) is enabled on NSID 1 so DTYPE itself is valid (contrast: unsupported/disabled DTYPE when another directive is enabled aborts with SC=02h).',
          status: 'ok',
        },
        {
          stage: 'Namespace / Placement / Media Gate',
          detail:
            'NORMATIVE SILENT FALLBACK (NVMe Base 2.4 Sec. 8.1.12): Controller MUST NOT abort the Write! It selects an accessible RG & RUH for NSID 1, places user data, and logs FDP Event Type 03h (Invalid PID) in Log 23h if enabled (FID 1Eh) on that chosen RUH.',
          status: 'warn',
        },
        {
          stage: '16B CQE Response',
          detail:
            'Completes with PASS (SCT=0h, SC=00h, DNR=0)! FW test suites expecting CQE abort on bad PID are wrong — they must verify SC=00h + Log 23h Event 03h.',
          status: 'warn',
        },
      ],
      expectedCqe: {
        sctHex: '0x0',
        sctName: 'Generic Command Status',
        scHex: '0x00',
        scName: 'Successful Completion',
        dnr: 0,
        phaseBit: 1,
      },
      sideEffects: [
        'Write command succeeds (SCT=0h, SC=00h) and controller redirects data into a controller-selected RG & RUH accessible by NSID 1 (potentially mixing data lifetimes!).',
        'Records FDP Event Type ETYP=03h (Invalid Placement Identifier, Host Event) in Log Page 23h (Fig. 303: Bytes 03:02 PID=0x00FF, Bytes 33:32 RGICD, Bytes 35:34 RUHID) ONLY if Event 03h is enabled via Set Features FID 1Eh (FDPEE=1b) on the controller-selected RUH.',
        'Spec guidance (Sec. 8.1.12): because the controller chooses the fallback RUH, hosts/testers should enable FDP Event 03h across ALL RUHs via FID 1Eh to guarantee capture.',
      ],
      cliHint:
        'nvme write /dev/nvme0n1 -s 0x300 -c 3 -z 16384 --dir-type=2 --dir-spec=0x00FF -d p16k.bin && nvme fdp events /dev/nvme0 -e 1 -E',
      activeEntityIds: [
        'host-app-spdk-userspace',
        'nvme-io-sq',
        'nvme-controller',
        'nvme-fdp-subsystem',
        'nvme-fdp-ruh',
        'nvme-io-cq',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'NVM Express Base Specification 2.4',
        sectionRef:
          'Sec. 8.1.12, Sec. 5.2.13.1.32.1.4 (Figs. 302–303, Event 03h) & Sec. 5.2.30.1.22 (FID 1Eh, Figs. 503–504)',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4 (Ratified 2026-07-31), Sec. 8.1.12, Sec. 5.2.13.1.32.1.4 & Sec. 5.2.30.1.22',
      },
    },
    {
      id: 'tv-fdp-enable-with-ns-sequence-err',
      title: 'State-Sequence Negative Test: Enable FDP (FID 1Dh) While Namespaces Exist',
      category: 'state-sequence-error',
      outcome: 'abort-cqe',
      sqeOverrides: {
        'cdw0-opc': '0x09',
        'cdw0-cid': '0x0048',
        'cdw1-nsid': '0x00000000',
        'cdw6-prp1-pba-lo': '0x00000',
        'cdw7-prp1-pba-hi': '0x00000000',
        'cdw10-slba-lo': '0x8000001D',
        'cdw11-slba-hi': '0x00000001',
        'cdw12-nlb': '0x0001',
      },
      pipelineStages: [
        {
          stage: 'Host Test Harness',
          detail:
            'Issues Admin Set Features (OPC=09h, NSID=0, CDW10: SV=1b & FID=1Dh, CDW11: ENDGID=1h, CDW12: FDPCIDX=00h & FDPE=1b) on Admin SQ while NSID 1 still exists in Endurance Group 1.',
          status: 'ok',
        },
        {
          stage: 'PCIe TLP / DMA Fetch',
          detail:
            'Controller fetches 64B Admin SQE from Admin SQ (ASQ); Set Features FID 1Dh carries all attributes in CDW11–CDW12 (no data buffer).',
          status: 'ok',
        },
        {
          stage: 'Controller Command Parser',
          detail:
            'Admin decoder verifies OPC=09h, FID=1Dh, valid Endurance Group ID (ENDGID=1h), and supported FDP Configuration Index (FDPCIDX=00h).',
          status: 'ok',
        },
        {
          stage: 'Namespace / Placement / Media Gate',
          detail:
            'ABORT GATE (NVMe Base 2.4 Sec. 8.1.12): Endurance Group 1 contains >= 1 existing namespace and requested FDPE=1b differs from current 0b. Host MUST delete all namespaces in ENDGID 1 first!',
          status: 'fail',
        },
        {
          stage: '16B CQE Response',
          detail:
            'Posts Admin CQE to ACQ with CID=0x0048, P=1, SCT=0h (Generic Command Status), SC=0Ch (Command Sequence Error), DNR=1b.',
          status: 'fail',
        },
      ],
      expectedCqe: {
        sctHex: '0x0',
        sctName: 'Generic Command Status',
        scHex: '0x0C',
        scName: 'Command Sequence Error',
        dnr: 1,
        phaseBit: 1,
      },
      sideEffects: [
        'Endurance Group 1 retains FDPE=0b; existing namespaces and user data remain completely unmodified.',
        'FDP Statistics (Log 22h) and FDP Events (Log 23h) are NOT cleared — clearing occurs only when Set Features FID 1Dh succeeds and changes the feature value (Sec. 8.1.12).',
        'Correct sequence: Namespace Management Delete (all NSIDs in ENDGID 1) -> Set Features FID 1Dh (FDPE=1, SV=1) -> Namespace Management Create with Placement Handle List.',
      ],
      cliHint:
        'nvme set-feature /dev/nvme0 --feature-id=0x1d --save --cdw11=0x0001 --value=0x0001 # fails 0x0C if NSIDs exist in ENDGID 1',
      activeEntityIds: [
        'host-user-app',
        'host-nvme-driver',
        'nvme-admin-sq',
        'nvme-controller',
        'nvme-endurance-group',
        'nvme-fdp-subsystem',
        'nvme-admin-cq',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'NVM Express Base Specification 2.4',
        sectionRef:
          'Sec. 8.1.12, Sec. 5.2.30 (Fig. 464), Sec. 5.2.30.1.21 (Figs. 499–500) & Sec. 4.2.3.1 (Fig. 103, SC=0Ch)',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4 (Ratified 2026-07-31), Sec. 8.1.12, Sec. 5.2.30.1.21 (Figs. 499–500) & Fig. 103 (SC=0Ch)',
      },
    },
    {
      id: 'tv-zns-out-of-order-write',
      title: 'ZNS Negative Test: Out-of-Order Write (SLBA != Write Pointer WP)',
      category: 'state-sequence-error',
      outcome: 'abort-cqe',
      sqeOverrides: {
        'cdw0-opc': '0x01',
        'cdw0-cid': '0x0049',
        'cdw1-nsid': '0x00000002',
        'cdw6-prp1-pba-lo': '0x10400',
        'cdw10-slba-lo': '0x00000010',
        'cdw12-nlb': '0x0000',
      },
      pipelineStages: [
        {
          stage: 'Host Test Harness',
          detail:
            'Submits Write (OPC=01h) to ZNS Namespace (NSID=2, CSI 02h) at SLBA=0x00000010 when Zone 0 current Write Pointer is WP=0x00000004 (out-of-order jump ahead of WP).',
          status: 'ok',
        },
        {
          stage: 'PCIe TLP / DMA Fetch',
          detail:
            'Controller fetches 64B SQE from I/O SQ; PRP1 (4 KiB aligned) passes transport descriptor check.',
          status: 'ok',
        },
        {
          stage: 'Controller Command Parser',
          detail:
            'NSID=2 resolves to CSI 02h (Zoned Namespace Command Set); transfer length <= MDTS and SLBA falls within Zone 0 capacity.',
          status: 'ok',
        },
        {
          stage: 'Namespace / Placement / Media Gate',
          detail:
            'ABORT GATE: ZNS sequential-write-required zone enforces strict SLBA == WP ordering. Because SLBA (0x10) != WP (0x04), controller rejects the write (related: writing when WP == ZSLBA + ZCAP returns SC=B9h Zone Is Full).',
          status: 'fail',
        },
        {
          stage: '16B CQE Response',
          detail:
            'Posts Command-Specific abort CQE with CID=0x0049, P=1, SCT=1h (Command Specific Status), SC=BCh (Zone Invalid Write), DNR=1b.',
          status: 'fail',
        },
      ],
      expectedCqe: {
        sctHex: '0x1',
        sctName: 'Command Specific Status',
        scHex: '0xBC',
        scName: 'Zone Invalid Write',
        dnr: 1,
        phaseBit: 1,
      },
      sideEffects: [
        'Zone 0 Write Pointer remains frozen at WP=0x00000004 — guarantees strict sequential NAND wordline programming without hidden FTL random-write indirection.',
        'Companion ZNS boundary codes in NVMe Base 2.4 Fig. 105 (SCT=1h): B8h Zoned Boundary Error, B9h Zone Is Full, BAh Zone Is Read Only, BBh Zone Is Offline, BDh Too Many Active Zones, BEh Too Many Open Zones.',
        'Host multi-queue workload generators avoid QD>1 Write Pointer races either by serializing per-zone Writes or using Zone Append (Opcode 7Dh) where the controller assigns LBA in CQE DW0–DW1.',
      ],
      cliHint:
        'nvme write /dev/nvme0n2 --start-block=0x10 --block-count=0 --data-size=4096 --data=zns_4k.bin # Zone WP=0x04 -> SCT=1h SC=BCh',
      activeEntityIds: [
        'host-app-spdk-userspace',
        'nvme-io-sq',
        'nvme-controller',
        'nvme-zns-kv-extensions',
        'nvme-io-cq',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'NVMe Base 2.4 & ZNS Command Set (CSI 02h)',
        sectionRef:
          'Base Sec. 4.2.3.2, Figs. 101–102 & 105 (SCT=1h, SC=BCh Zone Invalid Write / B9h Zone Is Full)',
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4 (Ratified 2026-07-31), Section 4.2.3.2, Figures 101–102 & 105; ZNS Command Set (CSI 02h)',
      },
    },
    {
      id: 'tv-ocp-fid-c0-event-injection',
      title: 'OCP Fault Injection: Set Features FID C0h (Arm 000Fh I/O Failure)',
      category: 'fault-injection',
      outcome: 'pass-with-warning',
      sqeOverrides: {
        'cdw0-opc': '0x09',
        'cdw0-cid': '0x004A',
        'cdw1-nsid': '0x00000000',
        'cdw6-prp1-pba-lo': '0x10C00',
        'cdw10-slba-lo': '0x000000C0',
        'cdw11-slba-hi': '0x00000001',
        'cdw12-nlb': '0x0000',
      },
      pipelineStages: [
        {
          stage: 'Host Test Harness',
          detail:
            'Submits Admin Set Features (OPC=09h, NSID=0, CDW10: SV=0b & FID=C0h per SERRI-10/12, CDW11[6:0]=01h = 1 Event per SERRI-14 with CDW11[31:7]=0h per SERRI-13) with 4096B PRP1 buffer carrying 32B Entry (Byte 0=03h Enable+Single, Bytes 3:2=000Fh I/O Cmd Failure).',
          status: 'ok',
        },
        {
          stage: 'PCIe TLP / DMA Fetch',
          detail:
            'Controller fetches 64B Admin SQE and transfers the physically contiguous 4096B Event Injection Data Structure via PRP1 (SERRI-9).',
          status: 'ok',
        },
        {
          stage: 'Controller Command Parser',
          detail:
            'Validates SV=0b (setting SV=1b aborts with Feature Identifier Not Saveable per SERRI-10), NUM=01h (max 1 entry per ERRI-1), and Event ID 000Fh in Event Definition Table (ERRIE-3).',
          status: 'ok',
        },
        {
          stage: 'Namespace / Placement / Media Gate',
          detail:
            'FAULT ARMED (PENDING): OCP Event Injection Engine latches 000Fh non-destructively (ERRI-6) — device does not physically corrupt NAND, but next matching I/O will fail & emit configured recovery/AEN behavior.',
          status: 'warn',
        },
        {
          stage: '16B CQE Response',
          detail:
            'Admin Set Features completes PASS (SCT=0h, SC=00h, DNR=0); injected fault is now Pending until triggered or cleared via CDW11=00h.',
          status: 'warn',
        },
      ],
      expectedCqe: {
        sctHex: '0x0',
        sctName: 'Generic Command Status',
        scHex: '0x00',
        scName: 'Successful Completion',
        dnr: 0,
        phaseBit: 1,
      },
      sideEffects: [
        'Arms 1 deterministic Pending Event Injection Entry (ERRI-1); Get Features FID C0h reports Event Flags bits [3:2]=01b (Pending) then 10b (Active) upon trigger (ERRIE-1, GERRI-2).',
        'Enables repeatable validation of OCP Error Recovery Log C1h, SMART Log 02h/C0h, CSTS.CFS, and AEN notification types (EVTNOT-1..4) without damaging physical NAND/FTL state (ERRI-6).',
        'Clean teardown (ERRI-9): issuing Set Features FID C0h with CDW11[6:0]=00h clears Pending/Type 1/3 injected events and restores pre-injection log/feature state.',
      ],
      cliHint:
        'nvme set-feature /dev/nvme0 --feature-id=0xc0 --cdw11=0x01 --data-len=4096 --data=ocp_errie_000f.bin # SV must be 0b (SERRI-10)',
      activeEntityIds: [
        'host-user-app',
        'nvme-admin-sq',
        'nvme-prp-sgl-dma',
        'nvme-controller',
        'ocp-event-injection',
        'nvme-admin-cq',
      ],
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: 'Sections 4.15.2–4.15.4 (FID C0h: SERRI-5..14, ERRI-1/6/9, ERRIE-1..4, EVTREC/EVTNOT)',
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8 FINAL, Sections 4.15.2–4.15.4 (Event Injection Feature Identifier C0h)',
      },
    },
  ],
};
