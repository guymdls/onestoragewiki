import type { Entity } from '../../schema/atlas';

export const entities: Entity[] = [
  {
    id: 'host-system',
    name: 'Host Server Compute Platform',
    shortLabel: 'Host Server',
    category: 'system-root',
    planeTags: ['in-band-data', 'control-admin', 'oob-management'],
    parentId: null,
    zoneColor: '#0EA5E9',
    iconType: 'server',
    summary:
      'Top-level datacenter server platform hosting user-space applications, OS storage stack, xPU/CPU cores, DRAM, PCIe Root Complex, and BMC.',
    deepDetails:
      'Hierarchical compute-and-I/O server architecture integrating high-speed processor-memory interconnects with a PCIe Root Complex for NVMe storage endpoints and an out-of-band Management Controller (BMC) connected via 2-Wire (SMBus/I2C/I3C) and PCIe VDM MCTP links.',
    specOverlays: [
      {
        specName: 'Operating Systems: Three Easy Pieces (OSTEP)',
        sectionRef: 'Chapter 36, Section 36.1 (System Architecture)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Memory Bus',
            description:
              'Short, high-bandwidth proprietary interconnect linking CPU cores directly to system DRAM.',
          },
          {
            name: 'General I/O Bus (PCI / PCIe)',
            description:
              'Hierarchical I/O fabric bridged by the Root Complex for high-throughput NVMe storage endpoints.',
          },
        ],
        notes:
          'Separating the fast processor-memory fabric from the PCIe I/O hierarchy balances signal integrity, physical distance, and device fan-out.',
        sourceCitation: 'book-ostep Ch. 36 Sec. 36.1 (pp. 410-411)',
      },
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 3 (Operating Systems) & Chapter 9 (Disks)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Kernel-to-Device Stack',
            description:
              'User applications -> VFS/Page Cache or io_uring -> blk-mq -> NVMe PCIe driver -> PCIe Root Complex -> NVMe SSD.',
          },
        ],
        notes:
          'End-to-end host storage latency combines software submission overhead, memory translation, and PCIe DMA transport.',
        sourceCitation: 'book-systems-perf-2e Ch. 3 Sec. 3.3 (p. 150), Ch. 9 Sec. 9.4 (pp. 481-488)',
      },
    ],
    sourceCitation: 'book-ostep Ch. 36 Sec. 36.1 (pp. 410-411); book-pcie-tech Ch. 2 (pp. 106-111)',
  },
  {
    id: 'host-user-app',
    name: 'User-Space Application & io_uring Engine',
    shortLabel: 'User App / io_uring',
    category: 'software-layer',
    planeTags: ['in-band-data'],
    parentId: 'host-system',
    zoneColor: '#38BDF8',
    iconType: 'terminal',
    summary:
      'User-space workload submitting buffered POSIX I/O or lockless async I/O via shared io_uring Submission/Completion ring buffers.',
    deepDetails:
      'Introduced in Linux 5.1, io_uring maps a pair of shared ring buffers (Submission Queue and Completion Queue) between user space and kernel space via mmap(2). Applications enqueue SQEs and reap CQEs in user memory, amortizing or eliminating per-I/O syscall and context-switch overhead via io_uring_enter(2) or kernel SQPOLL.',
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'io_uring Shared Submission / Completion Ring',
      subtitle: 'User/Kernel mmap shared ring (Linux 5.1+) — 8 visible slots',
      capacity: 8,
      circular: true,
      pointers: [
        {
          id: 'iouring-sq-head',
          label: 'SQ Head (Kernel)',
          index: 1,
          color: '#10B981',
        },
        {
          id: 'iouring-sq-tail',
          label: 'SQ Tail (User)',
          index: 4,
          color: '#38BDF8',
        },
        {
          id: 'iouring-cq-tail',
          label: 'CQ Tail (Kernel)',
          index: 0,
          color: '#F59E0B',
        },
      ],
      slots: [
        {
          index: 0,
          id: 'iouring-sq-slot-0',
          label: 'CQE Read 4K',
          hex: '0x00',
          state: 'completed',
          meta: 'fd=5 off=0x1000 res=4096',
        },
        {
          index: 1,
          id: 'iouring-sq-slot-1',
          label: 'SQE Read 4K',
          hex: '0x01',
          state: 'active',
          meta: 'IORING_OP_READ O_DIRECT',
        },
        {
          index: 2,
          id: 'iouring-sq-slot-2',
          label: 'SQE Write 8K',
          hex: '0x02',
          state: 'queued',
          meta: 'IORING_OP_WRITE fixed-buf',
        },
        {
          index: 3,
          id: 'iouring-sq-slot-3',
          label: 'SQE Passthru',
          hex: '0x03',
          state: 'queued',
          meta: 'IORING_OP_URING_CMD nvme0',
        },
        {
          index: 4,
          id: 'iouring-sq-slot-4',
          label: 'Free Slot',
          hex: '0x04',
          state: 'free',
          meta: 'Available for user SQE',
        },
        {
          index: 5,
          id: 'iouring-sq-slot-5',
          label: 'Free Slot',
          hex: '0x05',
          state: 'free',
          meta: 'Available for user SQE',
        },
        {
          index: 6,
          id: 'iouring-sq-slot-6',
          label: 'Free Slot',
          hex: '0x06',
          state: 'free',
          meta: 'Available for user SQE',
        },
        {
          index: 7,
          id: 'iouring-sq-slot-7',
          label: 'Free Slot',
          hex: '0x07',
          state: 'free',
          meta: 'Available for user SQE',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 5 Sec. 5.2.6 & Chapter 8 Sec. 8.3.9',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'io_uring Shared Ring Buffers',
            size: 'Page-aligned mmap regions',
            description:
              'Shared SQ/CQ ring buffers between user space and kernel allowing batch async submission and completion polling.',
          },
          {
            name: 'io_uring_enter(2)',
            description:
              'System call used to submit queued SQEs and optionally wait for CQE completions without per-I/O syscall roundtrips.',
          },
        ],
        notes:
          'Primary uses include fast disk and network I/O, bypassing legacy aio_read(3)/aio_write(3) limitations.',
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.3 (p. 158), Ch. 5 Sec. 5.2.6 (pp. 217-220), Ch. 8 Sec. 8.3.9 (p. 406)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 3 Sec. 3.3 (p. 158), Ch. 5 Sec. 5.2.6 (p. 220), Ch. 8 Sec. 8.3.9 (p. 406)',
  },
  {
    id: 'host-os-kernel',
    name: 'OS Kernel Storage & VM Subsystem',
    shortLabel: 'OS Kernel Stack',
    category: 'software-layer',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-system',
    zoneColor: '#0284C7',
    iconType: 'layers',
    summary:
      'Linux kernel virtual memory, VFS/file system, blk-mq multi-queue block layer, and NVMe PCIe host driver stack.',
    deepDetails:
      'Encapsulates privileged device control, filesystem-to-block abstraction, virtual memory page management, and protocol-specific NVMe submission/completion handling. Keeps higher OS layers device-neutral above the generic block layer while exposing O_DIRECT and io_uring fast paths.',
    specOverlays: [
      {
        specName: 'Operating Systems: Three Easy Pieces (OSTEP)',
        sectionRef: 'Chapter 36, Section 36.7 (Fitting Into The OS: The Device Driver)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'File System -> Generic Block Layer -> Device Driver',
            description:
              'Three-tier kernel storage abstraction isolating VFS/filesystems from NVMe/PCIe protocol specifics.',
          },
        ],
        notes:
          'Device drivers account for over 70% of Linux kernel code to encapsulate hardware register and DMA protocols.',
        sourceCitation: 'book-ostep Ch. 36 Sec. 36.7 (pp. 416-417, Fig. 36.3)',
      },
    ],
    sourceCitation: 'book-ostep Ch. 36 Sec. 36.7 (pp. 416-417); book-systems-perf-2e Ch. 8-9 (pp. 405-488)',
  },
  {
    id: 'host-vfs-page-cache',
    name: 'VFS, File System & Page Cache',
    shortLabel: 'VFS & Page Cache',
    category: 'kernel-subsystem',
    planeTags: ['in-band-data'],
    parentId: 'host-os-kernel',
    zoneColor: '#06B6D4',
    iconType: 'folder',
    summary:
      'Virtual File System, inode/extent/journal metadata, and unified Page Cache bypassed by O_DIRECT.',
    deepDetails:
      'In Linux, the unified Page Cache absorbs the legacy block buffer cache and caches file data in 4 KiB pages. Reads hit RAM when cached; buffered writes mark pages dirty for deferred write-back flushing or synchronous commit via fsync(2)/O_SYNC. Opening with O_DIRECT bypasses page caching and write buffering while still resolving file-to-disk extent mappings.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'Linux Unified Page Cache (4 KiB Page Frames)',
      subtitle: 'Buffered read/write-back pages vs O_DIRECT bypass slots',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'clean', label: 'Clean Cached', color: '#10B981' },
        { state: 'dirty', label: 'Dirty Writeback', color: '#F59E0B' },
        { state: 'writeback', label: 'Flushing I/O', color: '#3B82F6' },
        { state: 'direct-bypass', label: 'O_DIRECT Bypass', color: '#8B5CF6' },
        { state: 'free', label: 'Free Frame', color: '#64748B' },
      ],
      cells: [
        { id: 'page-cache-frame-0-0', row: 0, col: 0, label: 'P00', hex: '0x0000', state: 'clean', tooltip: 'inode 4021 off 0K (Clean)' },
        { id: 'page-cache-frame-0-1', row: 0, col: 1, label: 'P01', hex: '0x1000', state: 'clean', tooltip: 'inode 4021 off 4K (Clean)' },
        { id: 'page-cache-frame-0-2', row: 0, col: 2, label: 'P02', hex: '0x2000', state: 'dirty', tooltip: 'inode 4021 off 8K (Dirty)' },
        { id: 'page-cache-frame-0-3', row: 0, col: 3, label: 'P03', hex: '0x3000', state: 'dirty', tooltip: 'inode 4021 off 12K (Dirty)' },
        { id: 'page-cache-frame-1-0', row: 1, col: 0, label: 'P04', hex: '0x4000', state: 'writeback', tooltip: 'jbd2 journal commit flushing' },
        { id: 'page-cache-frame-1-1', row: 1, col: 1, label: 'P05', hex: '0x5000', state: 'writeback', tooltip: 'writeback bio in-flight' },
        { id: 'page-cache-frame-1-2', row: 1, col: 2, label: 'P06', hex: '0x6000', state: 'clean', tooltip: 'mmap(2) file-backed clean page' },
        { id: 'page-cache-frame-1-3', row: 1, col: 3, label: 'P07', hex: '0x7000', state: 'clean', tooltip: 'Readahead prefetched page' },
        { id: 'page-cache-frame-2-0', row: 2, col: 0, label: 'DIR0', hex: 'BYPASS', state: 'direct-bypass', tooltip: 'O_DIRECT skips Page Cache' },
        { id: 'page-cache-frame-2-1', row: 2, col: 1, label: 'DIR1', hex: 'BYPASS', state: 'direct-bypass', tooltip: 'O_DIRECT extent-mapped bio' },
        { id: 'page-cache-frame-2-2', row: 2, col: 2, label: 'P10', hex: '0xA000', state: 'free', tooltip: 'Reclaimed page frame' },
        { id: 'page-cache-frame-2-3', row: 2, col: 3, label: 'P11', hex: '0xB000', state: 'free', tooltip: 'Reclaimed page frame' },
        { id: 'page-cache-frame-3-0', row: 3, col: 0, label: 'META0', hex: 'INODE', state: 'clean', tooltip: 'VFS inode cache entry' },
        { id: 'page-cache-frame-3-1', row: 3, col: 1, label: 'META1', hex: 'EXT4', state: 'dirty', tooltip: 'Extent tree metadata dirty' },
        { id: 'page-cache-frame-3-2', row: 3, col: 2, label: 'P14', hex: '0xE000', state: 'free', tooltip: 'Available page frame' },
        { id: 'page-cache-frame-3-3', row: 3, col: 3, label: 'P15', hex: '0xF000', state: 'free', tooltip: 'Available page frame' },
      ],
    },
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 3 Sec. 3.2.13, Chapter 7 Sec. 7.2, Chapter 8 Sec. 8.3.7-8.3.12',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Unified Page Cache',
            size: '4 KiB page granularity',
            description:
              'Primary file system cache in Linux absorbing the block buffer cache; tuned by vm.swappiness.',
          },
          {
            name: 'O_DIRECT / O_SYNC / fsync(2)',
            description:
              'O_DIRECT bypasses read caching and write buffering while preserving extent mapping; O_SYNC/fsync(2) force persistent commit.',
          },
        ],
        notes:
          'Logical application writes may deflate via caching/coalescing or inflate on disk due to metadata and journaling.',
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.2.13 (p. 149), Ch. 7 (pp. 354-355), Ch. 8 Sec. 8.3.7-8.3.12 (pp. 405-408)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 3 Sec. 3.2.13 (p. 149), Ch. 8 Sec. 8.3.7-8.3.12 (pp. 405-408)',
  },
  {
    id: 'host-blk-mq',
    name: 'Linux blk-mq Multi-Queue Block Layer',
    shortLabel: 'blk-mq Layer',
    category: 'kernel-subsystem',
    planeTags: ['in-band-data'],
    parentId: 'host-os-kernel',
    zoneColor: '#0EA5E9',
    iconType: 'list-ordered',
    summary:
      'Per-CPU software staging queues mapped to hardware dispatch queues with tag allocation and I/O merging.',
    deepDetails:
      'Added in Linux 3.13 (and the sole default since Linux 5.0), blk-mq eliminates single-request-queue lock contention by assigning lockless per-CPU software submission queues (ctx) that merge/schedule bios and dispatch tagged requests to device hardware queues (hctx) aligned 1:1 with NVMe I/O Submission Queues.',
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'blk-mq Hardware Dispatch Queue (hctx) Tag Ring',
      subtitle: 'Per-CPU staging -> hctx tag allocation (scheduler: none/kyber/mq-deadline)',
      capacity: 8,
      circular: true,
      pointers: [
        {
          id: 'blkmq-tag-head',
          label: 'Tag Complete Head',
          index: 1,
          color: '#10B981',
        },
        {
          id: 'blkmq-tag-tail',
          label: 'Tag Dispatch Tail',
          index: 5,
          color: '#0EA5E9',
        },
      ],
      slots: [
        { index: 0, id: 'blkmq-tag-0', label: 'Tag 0 Done', hex: '0x00', state: 'completed', meta: 'CPU0 READ 4K freed' },
        { index: 1, id: 'blkmq-tag-1', label: 'Tag 1 Active', hex: '0x01', state: 'active', meta: 'CPU0 WRITE 16K merged' },
        { index: 2, id: 'blkmq-tag-2', label: 'Tag 2 Active', hex: '0x02', state: 'active', meta: 'CPU0 READ 4K in-flight' },
        { index: 3, id: 'blkmq-tag-3', label: 'Tag 3 Queued', hex: '0x03', state: 'queued', meta: 'hctx0 pending -> nvme.ko' },
        { index: 4, id: 'blkmq-tag-4', label: 'Tag 4 Queued', hex: '0x04', state: 'queued', meta: 'hctx0 pending -> nvme.ko' },
        { index: 5, id: 'blkmq-tag-5', label: 'Tag 5 Free', hex: '0x05', state: 'free', meta: 'Available sbitmap tag' },
        { index: 6, id: 'blkmq-tag-6', label: 'Tag 6 Free', hex: '0x06', state: 'free', meta: 'Available sbitmap tag' },
        { index: 7, id: 'blkmq-tag-7', label: 'Tag 7 Free', hex: '0x07', state: 'free', meta: 'Available sbitmap tag' },
      ],
    },
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 9, Section 9.4.3 (I/O Schedulers — blk-mq)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Per-CPU Submission Queues & Hardware Dispatch Queues',
            description:
              'Separate software submission queues per CPU mapped to multiple hardware dispatch queues so I/O runs locklessly on the originating CPU.',
          },
          {
            name: 'Multi-Queue Schedulers',
            description:
              'none (bypass for NVMe), mq-deadline, kyber (read_lat_nsec / write_lat_nsec), and BFQ.',
          },
        ],
        notes:
          'Designed to scale Linux block I/O to millions of IOPS on flash-based NVMe devices.',
        sourceCitation: 'book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489)',
      },
    ],
    sourceCitation: 'book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489)',
  },
  {
    id: 'host-nvme-driver',
    name: 'NVMe PCIe Host Kernel Driver',
    shortLabel: 'NVMe Driver',
    category: 'kernel-driver',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-os-kernel',
    zoneColor: '#2563EB',
    iconType: 'file-code',
    summary:
      'Builds 64B SQEs, PRP/SGL descriptor chains, writes SQ tail / Shadow Doorbells, and handles MSI-X IRQs or iopoll.',
    deepDetails:
      'The host NVMe PCIe driver (nvme.ko) translates blk-mq tagged requests into 64-byte NVMe Submission Queue Entries (SQEs) in host DRAM, constructs Physical Region Page (PRP1/PRP2 + PRP Lists) or Scatter Gather List (SGL) DMA descriptors, rings SQyTDBL (or updates Shadow Doorbell/EventIdx), and harvests 16-byte CQEs via MSI-X IRQ handlers or polling before advancing CQyHDBL.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'NVMe SQE Command Dword 0 (CDW0) Builder',
      subtitle: '64-byte Common Command Format DW0 [31:00] constructed by host driver',
      bitWidth: 32,
      fields: [
        {
          id: 'nvme-drv-cdw0-cid',
          name: 'CID',
          msb: 31,
          lsb: 16,
          valueHex: '0x002A',
          description: 'Command Identifier uniquely identifying command within SQID (FFFFh reserved).',
        },
        {
          id: 'nvme-drv-cdw0-psdt',
          name: 'PSDT',
          msb: 15,
          lsb: 14,
          valueHex: '0x0',
          valueBin: '00',
          description: 'PRP or SGL for Data Transfer (00b=PRPs, 01b=SGLs MPTR Addr, 10b=SGLs MPTR Segment).',
          enumOptions: [
            { label: 'PRPs Used', value: '00b', hex: '0x0', notes: 'Mandatory for Admin commands over PCIe' },
            { label: 'SGLs MPTR Addr', value: '01b', hex: '0x1', notes: 'Contiguous metadata buffer' },
            { label: 'SGLs MPTR Seg', value: '10b', hex: '0x2', notes: 'Qword-aligned single SGL segment' },
          ],
        },
        {
          id: 'nvme-drv-cdw0-rsvd',
          name: 'R',
          msb: 13,
          lsb: 10,
          valueHex: '0x0',
          valueBin: '0000',
          description: 'Reserved bits cleared to 0h.',
        },
        {
          id: 'nvme-drv-cdw0-fuse',
          name: 'FUSE',
          msb: 9,
          lsb: 8,
          valueHex: '0x0',
          valueBin: '00',
          description: 'Fused Operation (00b=Normal, 01b=First of Fused pair, 10b=Second of Fused pair).',
          enumOptions: [
            { label: 'Normal', value: '00b', hex: '0x0' },
            { label: 'Fused First', value: '01b', hex: '0x1' },
            { label: 'Fused Second', value: '10b', hex: '0x2' },
          ],
        },
        {
          id: 'nvme-drv-cdw0-opc',
          name: 'OPC',
          msb: 7,
          lsb: 0,
          valueHex: '0x02',
          description: 'Command Opcode (bits 7:2 Function, bits 1:0 Data Transfer Direction: 01b H2C, 10b C2H).',
          enumOptions: [
            { label: 'NVM Read', value: '02h', hex: '0x02', notes: 'DTD=10b Controller-to-Host' },
            { label: 'NVM Write', value: '01h', hex: '0x01', notes: 'DTD=01b Host-to-Controller' },
            { label: 'NVM Flush', value: '00h', hex: '0x00', notes: 'DTD=00b No Data Transfer' },
          ],
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 4.1.1 (Figure 92-93) & Section 4.3 (PRPs and SGLs)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Common Command Format (SQE)',
            offset: 'Bytes 00..63',
            size: '64 bytes',
            description:
              'CDW0 (OPC/FUSE/PSDT/CID), NSID, CDW2-3, MPTR, PRP1/PRP2 or SGL1 (Bytes 24..39), CDW10..CDW15.',
          },
          {
            name: 'PRP Entry & PRP List',
            bits: '63:00',
            size: '8 bytes per entry',
            description:
              'Page Base Address + Offset (sized by CC.MPS, dword aligned); PRPs mandatory for Admin commands on PCIe.',
          },
        ],
        notes:
          'Host writes SQyTDBL at BAR0+1000h+(2y*(4<<CAP.DSTRD)) after placing SQEs in DRAM.',
        sourceCitation:
          'nvme-base-2.4 Sec. 4.1.1 Fig. 92-93 (pp. 165-167), Sec. 4.3.1 (pp. 184-185); nvme-pcie-transport Sec. 3.1.2 & Annex A (pp. 9-10, 47-48)',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 4.1.1 (pp. 165-167), Sec. 4.3 (pp. 184-189); nvme-pcie-transport Annex A (pp. 47-48)',
  },
  {
    id: 'host-cpu-complex',
    name: 'Host CPU / xPU Complex',
    shortLabel: 'CPU Complex',
    category: 'compute-hardware',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-system',
    zoneColor: '#6366F1',
    iconType: 'cpu',
    summary:
      'Multi-core processor / xPU complex with coherent L1/L2/L3 cache hierarchy, MMU/TLBs, and memory controllers.',
    deepDetails:
      'Connects execution cores, translation lookaside buffers, shared last-level cache (LLC), and DRAM memory controllers via high-speed point-to-point coherent interconnects. Coordinates snooping/directory coherence when PCIe Root Complex DMA writes/reads DRAM or injects directly into LLC.',
    specOverlays: [
      {
        specName: "Computer Systems: A Programmer's Perspective, 3rd Ed.",
        sectionRef: 'Chapter 9, Section 9.7 (Figure 9.21 Core i7 Memory System)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Shared L3 Cache & Memory Controller',
            description:
              '16-way set-associative 64B-line shared LLC and integrated DDR memory controller bridging cores and I/O bridge.',
          },
        ],
        notes:
          'All L1, L2, and L3 caches are physically addressed with 64-byte cache blocks.',
        sourceCitation: 'book-csapp-3e Ch. 9 Sec. 9.7 Fig. 9.21 (p. 862)',
      },
    ],
    sourceCitation:
      'book-csapp-3e Ch. 9 Sec. 9.7 Fig. 9.21 (p. 862); book-hennessy-patterson-5e Ch. 5 Sec. 5.1-5.2 (pp. 378-382)',
  },
  {
    id: 'host-cpu-core',
    name: 'CPU Core, L1/L2/L3 Cache & Store Buffer',
    shortLabel: 'CPU Core & LLC',
    category: 'processor-unit',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-cpu-complex',
    zoneColor: '#818CF8',
    iconType: 'microchip',
    summary:
      'Execution pipeline, store buffer, and MESI/directory-coherent L1/L2/LLC hierarchy interacting with PCIe DMA.',
    deepDetails:
      'Stores buffer effective addresses and values in the store buffer before committing to the L1 data cache and draining toward L2/LLC. Cache coherence protocols serialize writes per cache line so DMA completions, CQE phase-tag polling, and MSI-X ISR reads observe consistent memory.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'CPU Store Buffer & Coherent LLC 64B Cache Lines',
      subtitle: 'MESI/Directory coherence state across SQE/CQE/DMA cache lines',
      columns: 4,
      rows: 2,
      legend: [
        { state: 'modified', label: 'Modified (M)', color: '#F59E0B' },
        { state: 'exclusive', label: 'Exclusive (E)', color: '#10B981' },
        { state: 'shared', label: 'Shared (S)', color: '#3B82F6' },
        { state: 'invalid', label: 'Invalid (I)', color: '#64748B' },
        { state: 'dma-snoop', label: 'DMA Snoop', color: '#8B5CF6' },
      ],
      cells: [
        { id: 'cpu-llc-line-0-0', row: 0, col: 0, label: 'SB[0]', hex: 'SQE0', state: 'modified', tooltip: 'Store Buffer draining 64B SQE to LLC before MMIO doorbell' },
        { id: 'cpu-llc-line-0-1', row: 0, col: 1, label: 'LLC0', hex: 'PRP0', state: 'shared', tooltip: 'PRP List cache line in Shared state' },
        { id: 'cpu-llc-line-0-2', row: 0, col: 2, label: 'LLC1', hex: 'CQE0', state: 'dma-snoop', tooltip: 'CQE 64B line invalidated/updated via PCIe DMA MWr snoop' },
        { id: 'cpu-llc-line-0-3', row: 0, col: 3, label: 'LLC2', hex: 'BUF0', state: 'exclusive', tooltip: 'User buffer cache line Exclusive prior to DMA' },
        { id: 'cpu-llc-line-1-0', row: 1, col: 0, label: 'LLC3', hex: 'BUF1', state: 'invalid', tooltip: 'Invalidated on inbound DMA write from NVMe controller' },
        { id: 'cpu-llc-line-1-1', row: 1, col: 1, label: 'LLC4', hex: 'SHDB', state: 'modified', tooltip: 'Shadow Doorbell line dirty in LLC' },
        { id: 'cpu-llc-line-1-2', row: 1, col: 2, label: 'LLC5', hex: 'RING', state: 'shared', tooltip: 'io_uring head/tail cache line' },
        { id: 'cpu-llc-line-1-3', row: 1, col: 3, label: 'LLC6', hex: 'IDLE', state: 'invalid', tooltip: 'Unallocated 64B cache line' },
      ],
    },
    specOverlays: [
      {
        specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
        sectionRef: 'Chapter 3 (Store Buffers, p. 203) & Chapter 5 Sec. 5.2 (Coherence, pp. 381-382)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Store Buffer',
            description:
              'Holds effective address and store value until memory unit drains write to coherent cache hierarchy.',
          },
          {
            name: 'Cache Coherence Invariants',
            description:
              'Program-order read-after-write, coherent view across cores, and write serialization per 64B block.',
          },
        ],
        notes:
          'Driver memory barriers ensure SQEs leave the store buffer and become visible to controller DMA before ringing BAR0 doorbells.',
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 3 (pp. 202-204), Ch. 5 Sec. 5.2 (pp. 381-382); book-csapp-3e Ch. 6 Sec. 6.3 (p. 650)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 3 (pp. 202-204), Ch. 5 Sec. 5.2 (pp. 381-382); book-csapp-3e Ch. 9 Sec. 9.7 (p. 862)',
  },
  {
    id: 'host-mmu-tlb',
    name: 'CPU MMU & Multi-Level TLB',
    shortLabel: 'MMU & TLB',
    category: 'memory-hardware',
    planeTags: ['in-band-data'],
    parentId: 'host-cpu-complex',
    zoneColor: '#7C3AED',
    iconType: 'table',
    summary:
      'Translates user/kernel virtual addresses (VA) to host physical addresses (HPA) via TLB lookups and multi-level page table walks.',
    deepDetails:
      'On every load/store, the MMU splits the 48-bit VA into 36-bit VPN and 12-bit VPO (for 4 KiB pages) and probes the L1 d-TLB / L2 unified TLB. On a TLB miss, hardware walks the 4-level page table rooted at CR3 (VPN1..VPN4) to resolve the PPN and cache the PTE.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'CPU MMU TLB & 4-Level Page Table Translations',
      subtitle: 'CR3-rooted VA -> HPA (4 KiB page frames)',
      sourceColumnLabel: 'Virtual Page (VPN)',
      targetColumnLabel: 'Physical Frame (PPN)',
      metaColumnLabel: 'PTE Flags / Level',
      entries: [
        {
          id: 'mmu-tlb-entry-0',
          sourceKey: 'VA 0x7F8A_1000',
          sourceHex: 'VPN 0x7F8A1',
          targetValue: 'HPA 0x1_0400_0000',
          targetHex: 'PPN 0x104000',
          meta: 'L1 d-TLB P=1 RW=1 US=1 (User Buf)',
          status: 'hit',
        },
        {
          id: 'mmu-tlb-entry-1',
          sourceKey: 'VA 0x7F8A_2000',
          sourceHex: 'VPN 0x7F8A2',
          targetValue: 'HPA 0x1_0400_1000',
          targetHex: 'PPN 0x104001',
          meta: 'L1 d-TLB P=1 RW=1 US=1 (io_uring)',
          status: 'hit',
        },
        {
          id: 'mmu-tlb-entry-2',
          sourceKey: 'VA 0xFFFF_8880_0100',
          sourceHex: 'VPN 0xFFFF888001',
          targetValue: 'HPA 0x0_8010_0000',
          targetHex: 'PPN 0x080100',
          meta: 'L2 u-TLB P=1 RW=1 K (NVMe SQ)',
          status: 'valid',
        },
        {
          id: 'mmu-tlb-entry-3',
          sourceKey: 'VA 0xFFFF_C900_0000',
          sourceHex: 'VPN 0xFFFFC90000',
          targetValue: 'BAR0 0xFE00_1000',
          targetHex: 'PPN 0x0FE001',
          meta: 'UC MMIO P=1 RW=1 PCD=1 (Doorbell)',
          status: 'valid',
        },
        {
          id: 'mmu-tlb-entry-4',
          sourceKey: 'VA 0x7F8A_9000',
          sourceHex: 'VPN 0x7F8A9',
          targetValue: 'Page Walk CR3->L4',
          targetHex: 'MISS',
          meta: '4-level walk pending in MMU',
          status: 'miss',
        },
      ],
    },
    specOverlays: [
      {
        specName: "Computer Systems: A Programmer's Perspective, 3rd Ed.",
        sectionRef: 'Chapter 9, Section 9.7.1 (Figure 9.22 Core i7 Address Translation)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'CR3 Page-Table Base Register',
            description:
              'Holds the physical address of the level-1 (PML4) page table for the active process context.',
          },
          {
            name: '48-bit VA -> 52-bit PA (4 KiB Pages)',
            bits: 'VPN[47:12] + VPO[11:0]',
            description:
              'Split across four 9-bit VPN indices (VPN1..VPN4) indexed through 4-way L1/L2 TLBs.',
          },
        ],
        notes:
          'Hardware-managed TLBs perform the multi-level page walk on miss without OS trap unless PTE.Present=0.',
        sourceCitation:
          'book-csapp-3e Ch. 9 Sec. 9.7.1 Fig. 9.22 (pp. 862-863); book-ostep Ch. 19 (p. 213)',
      },
    ],
    sourceCitation:
      'book-csapp-3e Ch. 9 Sec. 9.7.1 Fig. 9.22 (pp. 862-863); book-ostep Ch. 19-20 (pp. 209-226)',
  },
  {
    id: 'host-dram-memory',
    name: 'Host System DRAM',
    shortLabel: 'Host DRAM',
    category: 'memory-hardware',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-cpu-complex',
    zoneColor: '#4F46E5',
    iconType: 'memory-stick',
    summary:
      'Hosts NVMe SQ/CQ ring buffers, Shadow Doorbell/EventIdx buffers, PRP/SGL lists, DMA payload buffers, and HMB.',
    deepDetails:
      'Physical host DRAM backs both CPU-visible structures (io_uring rings, Page Cache, kernel bio pages) and device-DMA-accessible NVMe structures: Admin/I/O Submission and Completion Queues, PRP Lists / SGL segments, Shadow Doorbell & EventIdx pages, user DMA payload buffers, and optional exclusive Host Memory Buffer (HMB) regions.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'Host Physical DRAM NVMe & DMA Regions (4 KiB Pages)',
      subtitle: 'Coherent physical memory backing queues, descriptors, payloads, and HMB',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'queue', label: 'SQ/CQ Ring', color: '#3B82F6' },
        { state: 'descriptor', label: 'PRP/SGL/Shadow', color: '#8B5CF6' },
        { state: 'payload', label: 'DMA Payload', color: '#10B981' },
        { state: 'hmb', label: 'HMB Exclusive', color: '#F59E0B' },
        { state: 'free', label: 'Free Page', color: '#64748B' },
      ],
      cells: [
        { id: 'dram-page-0-0', row: 0, col: 0, label: 'ASQ', hex: '0x80000', state: 'queue', tooltip: 'Admin Submission Queue (4 KiB, 64x 64B SQEs)' },
        { id: 'dram-page-0-1', row: 0, col: 1, label: 'ACQ', hex: '0x80001', state: 'queue', tooltip: 'Admin Completion Queue (4 KiB, 256x 16B CQEs)' },
        { id: 'dram-page-0-2', row: 0, col: 2, label: 'IOSQ1', hex: '0x80010', state: 'queue', tooltip: 'I/O Submission Queue 1 ring buffer' },
        { id: 'dram-page-0-3', row: 0, col: 3, label: 'IOCQ1', hex: '0x80011', state: 'queue', tooltip: 'I/O Completion Queue 1 ring buffer' },
        { id: 'dram-page-1-0', row: 1, col: 0, label: 'PRPL0', hex: '0x81000', state: 'descriptor', tooltip: 'PRP List page (up to 512x 8B page pointers)' },
        { id: 'dram-page-1-1', row: 1, col: 1, label: 'SGLS0', hex: '0x81001', state: 'descriptor', tooltip: 'SGL Segment page (16B Data/Segment descriptors)' },
        { id: 'dram-page-1-2', row: 1, col: 2, label: 'SHDB', hex: '0x81002', state: 'descriptor', tooltip: 'Doorbell Buffer Config PRP1: Shadow Doorbell page' },
        { id: 'dram-page-1-3', row: 1, col: 3, label: 'EVIDX', hex: '0x81003', state: 'descriptor', tooltip: 'Doorbell Buffer Config PRP2: EventIdx page' },
        { id: 'dram-page-2-0', row: 2, col: 0, label: 'DMA0', hex: '0x104000', state: 'payload', tooltip: 'User I/O DMA data page 0 (4 KiB)' },
        { id: 'dram-page-2-1', row: 2, col: 1, label: 'DMA1', hex: '0x104001', state: 'payload', tooltip: 'User I/O DMA data page 1 (4 KiB)' },
        { id: 'dram-page-2-2', row: 2, col: 2, label: 'DMA2', hex: '0x104002', state: 'payload', tooltip: 'User I/O DMA data page 2 (4 KiB)' },
        { id: 'dram-page-2-3', row: 2, col: 3, label: 'META0', hex: '0x104003', state: 'payload', tooltip: 'DIX contiguous metadata buffer (MPTR)' },
        { id: 'dram-page-3-0', row: 3, col: 0, label: 'HMB0', hex: '0x200000', state: 'hmb', tooltip: 'Host Memory Buffer segment 0 (Feature 0Dh EHM=1)' },
        { id: 'dram-page-3-1', row: 3, col: 1, label: 'HMB1', hex: '0x200001', state: 'hmb', tooltip: 'Host Memory Buffer segment 1 (Controller L2P cache)' },
        { id: 'dram-page-3-2', row: 3, col: 2, label: 'HMDL', hex: '0x200002', state: 'descriptor', tooltip: '16B-aligned Host Memory Descriptor List' },
        { id: 'dram-page-3-3', row: 3, col: 3, label: 'FREE', hex: '0x200003', state: 'free', tooltip: 'Unpinned host DRAM page' },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.2.30.2.3 (HMB Feature 0Dh) & Section 5.3.5 (Doorbell Buffer Config)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'Host Memory Buffer (Feature 0Dh)',
            description:
              'CDW11 (EHM/MR/HMNARE), CDW12 (HSIZE in CC.MPS units), CDW13-14 (16B-aligned HMDLLA/HMDLUA), CDW15 (HMDLEC).',
          },
          {
            name: 'Shadow Doorbell & EventIdx Buffers',
            description:
              'Memory-page-aligned PRP1 (Shadow Doorbell) and PRP2 (EventIdx) buffers reducing MMIO writes.',
          },
        ],
        notes:
          'While HMB is enabled (EHM=1), the host shall not write to the HMDL or its associated DRAM regions.',
        sourceCitation:
          'nvme-base-2.4 Sec. 5.2.30.2.3 Fig. 545-550 (pp. 541-544), Sec. 5.3.5 Fig. 584-586 (pp. 558-559), Sec. 8.2.4 (p. 770)',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 4.3 (pp. 184-189), Sec. 5.2.30.2.3 (pp. 541-544), Sec. 5.3.5 (pp. 558-559)',
  },
  {
    id: 'host-root-complex',
    name: 'PCIe Root Complex',
    shortLabel: 'Root Complex',
    category: 'interconnect-root',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-system',
    zoneColor: '#14B8A6',
    iconType: 'router',
    summary:
      'Bridges CPU/DRAM coherent fabric to PCIe 6.0 Root Ports, routing MMIO/Config downstream and DMA/MSI-X upstream.',
    deepDetails:
      'Sits at the root of the PCIe inverted tree topology, integrating host bridges, internal bus 0, PCI-to-PCI bridge Root Ports, and coherent memory interfaces. Converts CPU MMIO stores (e.g., NVMe SQxTDBL doorbell writes) into outbound PCIe MWr TLPs and routes inbound endpoint DMA MRd/MWr and MSI-X TLPs.',
    specOverlays: [
      {
        specName: 'PCI Express Technology (MindShare)',
        sectionRef: 'Chapter 2 (Root Complex & Topology Example)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Internal Bus 0 & Root Ports',
            description:
              'Appears to enumeration software as PCI bus 0 containing PCI-to-PCI bridge Root Ports.',
          },
        ],
        notes:
          'Acts on behalf of the CPU to generate configuration cycles, MMIO writes, and inbound DMA routing.',
        sourceCitation: 'book-pcie-tech Ch. 2 (pp. 106-111, Fig. 2-6 to 2-9)',
      },
    ],
    sourceCitation: 'book-pcie-tech Ch. 2 (pp. 106-111); pcie-base-6.0 Sec. 6.20.1 (p. 792)',
  },
  {
    id: 'host-iommu',
    name: 'IOMMU / DMA Remapping Unit',
    shortLabel: 'IOMMU / IOTLB',
    category: 'translation-hardware',
    planeTags: ['in-band-data', 'security-crypto'],
    parentId: 'host-root-complex',
    zoneColor: '#0D9488',
    iconType: 'shield',
    summary:
      'Translates device IOVA/PASID DMA requests to HPA, caches translations in IOTLB/ATS, and enforces device isolation.',
    deepDetails:
      'Processes I/O device DMA addresses as handles/IOVAs (optionally qualified with a 20-bit PASID) to translate into host physical addresses (HPA), enforce Read/Write access permissions, isolate misprogrammed endpoints, and redirect MSI-X interrupts. Caches mappings in an IOTLB and supports PCIe Address Translation Services (ATS).',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'IOMMU / IOTLB & PASID DMA Remapping Table',
      subtitle: 'Requester BDF + PASID + IOVA -> Host Physical Address (HPA)',
      sourceColumnLabel: 'BDF / PASID / IOVA',
      targetColumnLabel: 'Translated HPA',
      metaColumnLabel: 'Perms & ATS State',
      entries: [
        {
          id: 'iommu-iotlb-entry-0',
          sourceKey: '03:00.0 IOVA 0xFFFF_0000',
          sourceHex: 'BDF 03:00.0',
          targetValue: 'HPA 0x0_8001_0000',
          targetHex: '0x80010000',
          meta: 'RW Untranslated (AT=00b) IOTLB Hit [IOSQ1]',
          status: 'hit',
        },
        {
          id: 'iommu-iotlb-entry-1',
          sourceKey: '03:00.0 IOVA 0xFFFF_1000',
          sourceHex: 'BDF 03:00.0',
          targetValue: 'HPA 0x0_8001_1000',
          targetHex: '0x80011000',
          meta: 'RW Untranslated (AT=00b) IOTLB Hit [IOCQ1]',
          status: 'hit',
        },
        {
          id: 'iommu-iotlb-entry-2',
          sourceKey: '03:00.0 P:0012 IOVA 0x7F8A_1000',
          sourceHex: 'PASID 0x0012',
          targetValue: 'HPA 0x1_0400_0000',
          targetHex: '0x104000000',
          meta: 'RW Translated (AT=10b) ATS Cached [DMA0]',
          status: 'valid',
        },
        {
          id: 'iommu-iotlb-entry-3',
          sourceKey: '03:00.0 IOVA 0xDEAD_0000',
          sourceHex: 'FAULT',
          targetValue: 'BLOCKED (No PTE)',
          targetHex: '0x0',
          meta: 'DMA Remap Fault — Isolation Enforced',
          status: 'invalidated',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Chapter 10, Section 10.1 (ATS Architectural Overview) & Section 6.20 (PASID)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'ATS Address Type (AT)',
            bits: '2 bits in TLP',
            description:
              '00b=Untranslated, 01b=Translation Request, 10b=Translated, 11b=Reserved.',
          },
          {
            name: 'PASID Value',
            bits: '19:0',
            description:
              '20-bit Process Address Space ID paired with Requester ID to scope device DMA translations.',
          },
        ],
        notes:
          'Limits destructiveness of misprogrammed DMA Functions, enables scatter/gather, virtualization, and MSI-X interrupt remapping.',
        sourceCitation:
          'pcie-base-6.0 Sec. 10.1 (p. 1469), Sec. 6.20 (pp. 791-793); book-pcie-tech (p. 237)',
      },
    ],
    sourceCitation: 'pcie-base-6.0 Sec. 10.1 (p. 1469), Sec. 6.20 (pp. 791-793)',
  },
  {
    id: 'host-dma-engine',
    name: 'Root Port DMA & MSI-X Interrupt Dispatcher',
    shortLabel: 'RC DMA & MSI-X',
    category: 'interconnect-unit',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-root-complex',
    zoneColor: '#10B981',
    iconType: 'arrow-left-right',
    summary:
      'Routes inbound DMA MRd/MWr TLPs to DRAM/LLC after IOMMU translation and dispatches MSI-X interrupts to target APIC/CPU cores.',
    deepDetails:
      'Handles upstream PCIe Memory Read (MRd), Memory Write (MWr), and optional PASID-prefixed TLPs from NVMe endpoints, coordinates coherent LLC/DRAM transactions, and intercepts MSI-X DWORD Memory Write TLPs destined for APIC/CPU interrupt vectors.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'PCIe Inbound DMA PASID TLP Prefix (Non-Flit Mode)',
      subtitle: 'PCIe 6.0 Figure 6-20 / Table 6-15 End-End TLP Prefix [31:00]',
      bitWidth: 32,
      fields: [
        {
          id: 'dma-pasid-type',
          name: 'Prefix Type',
          msb: 31,
          lsb: 24,
          valueHex: '0x91',
          valueBin: '10010001',
          description: 'Bits [31:29]=100b (TLP Prefix), [28]=1b (End-End), [27:24]=0001b (PASID Prefix).',
        },
        {
          id: 'dma-pasid-pmr',
          name: 'PMR',
          msb: 23,
          lsb: 23,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Privileged Mode Requested (0=Non-Privileged, 1=Privileged Mode).',
        },
        {
          id: 'dma-pasid-exe',
          name: 'EXE',
          msb: 22,
          lsb: 22,
          valueHex: '0x0',
          valueBin: '0',
          description: 'Execute Requested (0=Data Read/Write DMA, 1=Execute).',
        },
        {
          id: 'dma-pasid-rsvd',
          name: 'R',
          msb: 21,
          lsb: 20,
          valueHex: '0x0',
          valueBin: '00',
          description: 'Reserved bits cleared to 00b.',
        },
        {
          id: 'dma-pasid-val',
          name: 'PASID',
          msb: 19,
          lsb: 0,
          valueHex: '0x00012',
          description: '20-bit Process Address Space Identifier routed to IOMMU/APIC.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.1.4.4 (MSI-X Sending Messages) & Section 6.20.2.1 (PASID TLP Prefix)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'MSI-X Memory Write TLP',
            size: '1 DWORD payload',
            description:
              'Function issues DWORD Memory Write to Message Address/Upper Address with 32-bit Message Data from MSI-X Table entry.',
          },
          {
            name: 'PASID TLP Prefix / OHC-A1',
            bits: '31:00',
            description:
              'Carries 20-bit PASID, PMR, and EXE bits in Non-Flit Mode (or OHC-A1 in Flit Mode).',
          },
        ],
        notes:
          'DMA engines offload bulk memory transfers from the CPU and signal completion via MSI-X edge-triggered writes.',
        sourceCitation:
          'pcie-base-6.0 Sec. 6.1.4.4 (p. 664), Sec. 6.20.2.1 Fig. 6-20 & Table 6-15 (pp. 792-793); book-ostep Ch. 36 Sec. 36.5 (p. 415)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 6.1.4.4 (p. 664), Sec. 6.20.2.1 (pp. 792-793); book-ostep Ch. 36 Sec. 36.5 (p. 415)',
  },
  {
    id: 'host-bmc',
    name: 'Baseboard Management Controller (BMC)',
    shortLabel: 'Host BMC',
    category: 'management-controller',
    planeTags: ['oob-management', 'security-crypto'],
    parentId: 'host-system',
    zoneColor: '#F59E0B',
    iconType: 'activity',
    summary:
      'Out-of-band server management controller polling NVMe-MI / SMBus / PCIe VDM / VPD telemetry and health.',
    deepDetails:
      'Operates independently of the host CPU and OS kernel as an NVMe-MI Management Controller. Sends MCTP Request Messages over 2-Wire (SMBus/I2C/I3C) or PCIe VDM to NVMe Management Endpoints (ME), handles Asynchronous Event Messages (AEM), and reads SMBus Appendix A Basic Management health (address D4h) and VPD/FRU inventory.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'BMC Out-of-Band NVMe-MI & SMBus Polling Table',
      subtitle: 'Management Controller -> NVMe Storage Device Management Endpoints',
      sourceColumnLabel: 'Transport / Address',
      targetColumnLabel: 'NVMe-MI Target / Command',
      metaColumnLabel: 'Telemetry / Status',
      entries: [
        {
          id: 'bmc-mi-target-0',
          sourceKey: '2-Wire SMBus MCTP',
          sourceHex: 'EID 0x1D (400kHz)',
          targetValue: 'MI Health Status Poll',
          targetHex: 'CRC-32C',
          meta: 'CTemp=38C Life=2% PCIe Gen6 Link Up',
          status: 'valid',
        },
        {
          id: 'bmc-mi-target-1',
          sourceKey: 'PCIe VDM MCTP',
          sourceHex: 'BDF 03:00.0 EID 0x1E',
          targetValue: 'Tunneled Admin GetLog',
          targetHex: 'Log C0h',
          meta: 'OCP SMART Extended & SPDM Attestation',
          status: 'hit',
        },
        {
          id: 'bmc-mi-target-2',
          sourceKey: 'SMBus Appendix A',
          sourceHex: 'Addr 0xD4 (Cmd 0x00)',
          targetValue: 'Basic Mgmt Status Block',
          targetHex: 'PEC OK',
          meta: 'Flags=BFh Temp=30C PDLU=1% VID=1234h',
          status: 'valid',
        },
        {
          id: 'bmc-mi-target-3',
          sourceKey: '2-Wire / VDM VPD',
          sourceHex: 'DOFST=0 DLEN=256',
          targetValue: 'VPD Read (FRU EEPROM)',
          targetHex: 'FRU',
          meta: 'Serial # & Asset Tag Inventory',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 1.3.1 (Out-of-Band), Section 3.2 (MCTP), Section 5 (VPD Read) & Appendix A',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'MCTP Transport (SMBus/I2C/I3C & PCIe VDM)',
            description:
              'Carries NVMe-MI Request/Response/AEM messages with 32-bit CRC-32C (1EDC6F41h) Message Integrity Check.',
          },
          {
            name: 'NVMe Basic Management (SMBus Addr D4h)',
            offset: 'Cmd 00h / 08h',
            description:
              'Informative SMBus block read returning Status Flags, SMART Warnings, Composite Temp, PDLU, VID, and Serial #.',
          },
        ],
        notes:
          'Provides OS-agnostic out-of-band health monitoring and VPD FRU access even when the PCIe link or host OS is down.',
        sourceCitation:
          'nvme-mi Sec. 1.3.1 (pp. 14-16), Sec. 3.2 (pp. 45-48), Sec. 5 VPD Read (p. 137), Appendix A (pp. 198-199)',
      },
    ],
    sourceCitation:
      'nvme-mi Sec. 1.3.1 (pp. 14-16), Sec. 3.2 (pp. 45-48), Sec. 5 (p. 137), Appendix A (pp. 198-199)',
  },
];
