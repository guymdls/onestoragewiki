import type { BusLink } from '../../schema/atlas';

export const buses: BusLink[] = [
  {
    id: 'bus-app-to-vfs',
    fromEntityId: 'host-user-app',
    toEntityId: 'host-vfs-page-cache',
    plane: 'in-band-data',
    label: 'POSIX / VFS Buffered I/O & Page Cache',
    protocolLayers: ['POSIX Syscall (read/write/fsync/mmap)', 'VFS Inode/Extent', 'Linux Page Cache'],
    interconnectType: 'POSIX Syscall / VFS Buffered IPC',
    bandwidth: '64 GB/s Memcpy',
    lanesOrWidth: '64-bit User/Kernel VA',
    medium: 'software-ipc',
    summary:
      'User-space buffered reads/writes, mmap(2) page faults, and fsync(2) commits traverse VFS into the 4 KiB unified Page Cache.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 8, Sections 8.3.7-8.3.10 (Synchronous, Direct, Non-Blocking, mmap)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'read(2) / write(2) / fsync(2) / mmap(2)',
            description:
              'Buffered I/O populates or hits Page Cache frames; fsync(2) and O_SYNC flush dirty pages and file system metadata to storage.',
          },
        ],
        notes:
          'Page Cache hits return data from DRAM without generating physical NVMe disk I/O.',
        sourceCitation: 'book-systems-perf-2e Ch. 8 Sec. 8.3.7-8.3.10 (pp. 405-408)',
      },
    ],
    sourceCitation: 'book-systems-perf-2e Ch. 8 Sec. 8.3.7-8.3.10 (pp. 405-408)',
  },
  {
    id: 'bus-app-to-iouring-blkmq',
    fromEntityId: 'host-user-app',
    toEntityId: 'host-blk-mq',
    plane: 'in-band-data',
    label: 'io_uring O_DIRECT / Passthrough Ring Submit',
    protocolLayers: ['io_uring mmap SQ/CQ Ring', 'io_uring_enter(2)', 'O_DIRECT / IORING_OP_URING_CMD'],
    interconnectType: 'Linux io_uring Shared Ring IPC',
    bandwidth: '10M+ IOPS Zero-Copy',
    lanesOrWidth: 'Shared mmap SQ/CQ Rings',
    medium: 'software-ipc',
    summary:
      'Async user-space io_uring SQEs bypass the Page Cache via O_DIRECT or NVMe passthrough directly into blk-mq / NVMe command queues.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 5 Sec. 5.2.6 & Chapter 8 Sec. 8.3.8-8.3.9',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'io_uring SQ/CQ + O_DIRECT',
            description:
              'Shared ring submission avoids per-I/O syscall overhead while O_DIRECT skips read caching and write-back buffering.',
          },
        ],
        notes:
          'O_DIRECT still resolves file offsets to block LBAs unless using raw block device or NVMe char passthrough.',
        sourceCitation:
          'book-systems-perf-2e Ch. 5 Sec. 5.2.6 (pp. 217-220), Ch. 8 Sec. 8.3.8-8.3.9 (pp. 405-406)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 5 Sec. 5.2.6 (p. 220), Ch. 8 Sec. 8.3.8-8.3.9 (pp. 405-406)',
  },
  {
    id: 'bus-vfs-to-blkmq',
    fromEntityId: 'host-vfs-page-cache',
    toEntityId: 'host-blk-mq',
    plane: 'in-band-data',
    label: 'bio Request Submission to blk-mq',
    protocolLayers: ['File System Extent Map', 'Linux struct bio', 'blk-mq Software Queue (ctx)'],
    interconnectType: 'Linux Kernel struct bio Pipe',
    bandwidth: '128 GB/s Block Vector',
    lanesOrWidth: 'bvec Scatter-Gather Array',
    medium: 'software-ipc',
    summary:
      'Page Cache misses, dirty write-back flushes, journal commits, and O_DIRECT mappings construct struct bio segments submitted to blk-mq.',
    specOverlays: [
      {
        specName: 'Operating Systems: Three Easy Pieces (OSTEP)',
        sectionRef: 'Chapter 36, Section 36.7 (Generic Block Interface)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Generic Block Interface (bio)',
            description:
              'Device-neutral block read/write vector connecting file systems to the generic multi-queue block layer.',
          },
        ],
        notes:
          'File system metadata, journaling, and prefetch can inflate or coalesce logical I/O into physical bio requests.',
        sourceCitation:
          'book-ostep Ch. 36 Sec. 36.7 Fig. 36.3 (pp. 416-417); book-systems-perf-2e Ch. 8 Sec. 8.3.12 (pp. 407-409)',
      },
    ],
    sourceCitation:
      'book-ostep Ch. 36 Sec. 36.7 (pp. 416-417); book-systems-perf-2e Ch. 8 Sec. 8.3.12 (pp. 407-409)',
  },
  {
    id: 'bus-blkmq-to-nvme-drv',
    fromEntityId: 'host-blk-mq',
    toEntityId: 'host-nvme-driver',
    plane: 'in-band-data',
    label: 'blk-mq Hardware Queue Dispatch to nvme.ko',
    protocolLayers: ['blk-mq Hardware Queue (hctx)', 'sbitmap Request Tag', 'nvme_queue_rq'],
    interconnectType: 'blk-mq Lockless hctx Dispatch',
    bandwidth: 'Per-CPU Multi-Queue',
    lanesOrWidth: '1:1 hctx <-> NVMe SQID',
    medium: 'software-ipc',
    summary:
      'blk-mq maps per-CPU software queues to hardware dispatch queues and passes tagged struct requests into the NVMe PCIe driver.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 9, Section 9.4.3 (blk-mq Multi-Queue Dispatch)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'hctx Hardware Dispatch Queue',
            description:
              'Per-NVMe-queue dispatch context executing parallel lockless submission on the originating CPU.',
          },
        ],
        notes:
          'Eliminates single-lock request queue contention for high-IOPS NVMe flash devices.',
        sourceCitation: 'book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489)',
      },
    ],
    sourceCitation: 'book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489)',
  },
  {
    id: 'bus-cpu-to-tlb',
    fromEntityId: 'host-cpu-core',
    toEntityId: 'host-mmu-tlb',
    plane: 'in-band-data',
    label: 'VA -> PA Translation & Cache Coherency',
    protocolLayers: ['Virtual Address (48/57-bit VA)', 'L1/L2 TLB Lookup', 'CR3 Page Table Walk'],
    interconnectType: 'On-Core AGU / Multi-Level TLB Pipe',
    bandwidth: '3 Loads + 2 Stores / clk',
    lanesOrWidth: '48/57-bit VA -> 52-bit HPA',
    medium: 'on-die-crossbar',
    summary:
      'CPU load/store and store-buffer drains send virtual addresses through the MMU/TLB to resolve physical page numbers.',
    specOverlays: [
      {
        specName: "Computer Systems: A Programmer's Perspective, 3rd Ed.",
        sectionRef: 'Chapter 9, Section 9.7.1 (Core i7 Address Translation)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'VPN -> PPN Translation',
            bits: 'VPN[47:12] + VPO[11:0]',
            description:
              'Probes 4-way L1 d-TLB / L2 u-TLB; misses trigger 4-level CR3-rooted page table walk.',
          },
        ],
        notes:
          'Physically indexed/tagged L1, L2, and L3 caches consume the resulting PPN+PPO physical address.',
        sourceCitation:
          'book-csapp-3e Ch. 9 Sec. 9.7.1 Fig. 9.22 (pp. 862-863); book-ostep Ch. 19 (p. 213)',
      },
    ],
    sourceCitation:
      'book-csapp-3e Ch. 9 Sec. 9.7.1 (pp. 862-863); book-ostep Ch. 19 (pp. 209-213)',
  },
  {
    id: 'bus-tlb-to-dram',
    fromEntityId: 'host-mmu-tlb',
    toEntityId: 'host-dram-memory',
    plane: 'in-band-data',
    label: 'Host Physical Memory Access (PTEs / Page Walk)',
    protocolLayers: ['Host Physical Address (HPA)', 'CR3 4/5-Level Radix Walk', 'DDR5 Memory Bus'],
    interconnectType: 'DDR5-6400 8-Ch Memory Bus',
    bandwidth: '409.6 GB/s',
    lanesOrWidth: '64B PTE Cache-Line Fetch',
    medium: 'memory-bus',
    summary:
      'MMU page-table walkers fetch 4/5-level PTE entries from physical DDR5 DRAM pages on TLB misses.',
    specOverlays: [
      {
        specName: "Computer Systems: A Programmer's Perspective, 3rd Ed.",
        sectionRef: 'Chapter 9, Section 9.7 (Memory Controller & Page Tables)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Physical Address (PA) & PTE Fetch',
            description:
              'Integrated DDR5 memory controller services LLC misses and 4-level page-table entry reads from DRAM.',
          },
        ],
        notes:
          'Cached PTEs in L1/L2/LLC accelerate hardware page-table walks before hitting DDR5.',
        sourceCitation:
          'book-csapp-3e Ch. 9 Sec. 9.7 (pp. 862-863); book-hennessy-patterson-5e Ch. 5 Sec. 5.2 (pp. 381-382)',
      },
    ],
    sourceCitation:
      'book-csapp-3e Ch. 9 Sec. 9.7 (pp. 862-863); book-hennessy-patterson-5e Ch. 5 Sec. 5.2 (pp. 381-382)',
  },
  {
    id: 'bus-cpu-core-to-llc',
    fromEntityId: 'host-cpu-core',
    toEntityId: 'host-cpu-cache-llc',
    plane: 'in-band-data',
    label: 'Coherent L1/L2 <-> Shared LLC Mesh & Directory Probe',
    protocolLayers: ['2D Coherent Mesh / Ring', 'MESIF / MOESI Directory', '64B Cache Line'],
    interconnectType: 'UPI / Coherent Mesh Interconnect',
    bandwidth: '512 GB/s',
    lanesOrWidth: '512-bit Bi-Dir Mesh',
    medium: 'on-die-crossbar',
    summary:
      'Drains core Store Buffers and L1/L2 evictions into distributed LLC slices while servicing core reads from MESIF/MOESI directory or DDIO-injected ways.',
    specOverlays: [
      {
        specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
        sectionRef: 'Chapter 5, Section 5.4 (Distributed Shared-Memory & Directory Coherence, pp. 378-385)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: '64B Cache Block & Directory Sharer Vector',
            size: '64 bytes',
            description:
              'Maintains write serialization and targeted invalidation/forwarding between private L1/L2 caches and shared LLC slices.',
          },
        ],
        notes:
          'Allows an ISR core waking on MSI-X to hit directly on a 16B CQE injected into LLC via DDIO.',
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 5 Sec. 5.2 & 5.4 (pp. 355-385); book-csapp-3e Ch. 9 Sec. 9.7 (p. 862)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 5 Sec. 5.4 (pp. 378-385); book-csapp-3e Ch. 9 Sec. 9.7 (p. 862)',
  },
  {
    id: 'bus-llc-to-imc-ddr5',
    fromEntityId: 'host-cpu-cache-llc',
    toEntityId: 'host-imc-ddr5',
    plane: 'in-band-data',
    label: 'LLC Miss Fill / Dirty Writeback to DDR5 IMC',
    protocolLayers: ['Coherent Home Agent / CHA', '52-bit HPA Decode', '64B Line Fill/Evict'],
    interconnectType: 'UPI / Coherent Mesh Interconnect',
    bandwidth: '512 GB/s',
    lanesOrWidth: '64B Cache-Line Channel Hash',
    medium: 'on-die-crossbar',
    summary:
      'Routes LLC read misses, dirty cache-line evictions, and non-allocating PCIe DMA writes across the coherent mesh to the 8-channel DDR5-6400 IMC.',
    specOverlays: [
      {
        specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
        sectionRef: 'Chapter 2 Sec. 2.3 & Chapter 5 Sec. 5.4 (Home Node / Memory Controller)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Home Agent Channel Interleave',
            description:
              'Hashes 64B physical cache-line addresses evenly across 8 DDR5 memory controller channels to prevent bank hotspots.',
          },
        ],
        notes:
          'DDIO cache hits bypass this hop completely for hot NVMe completion queues.',
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (p. 98), Ch. 5 Sec. 5.4 (pp. 378-382)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (p. 98), Ch. 5 Sec. 5.4 (pp. 378-382)',
  },
  {
    id: 'bus-imc-to-dram-ddr5',
    fromEntityId: 'host-imc-ddr5',
    toEntityId: 'host-dram-memory',
    plane: 'in-band-data',
    label: '8-Channel DDR5-6400 Sub-Channel & SECDED ECC Bus',
    protocolLayers: ['JEDEC DDR5-6400 CA/DQ', 'Dual 40-bit Sub-Ch (BL16)', 'SECDED / Chipkill ECC'],
    interconnectType: 'DDR5-6400 8-Ch Memory Bus',
    bandwidth: '409.6 GB/s',
    lanesOrWidth: '8-Ch × 2×40-bit ECC',
    medium: 'memory-bus',
    summary:
      'Transfers 64-byte BL16 cache lines across 8× dual-sub-channel DDR5-6400 RDIMM links with inline SECDED/Chipkill ECC and Same-Bank Refresh.',
    specOverlays: [
      {
        specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
        sectionRef: 'Chapter 2, Section 2.3 (DRAM Organization, Banks & Chipkill ECC, pp. 98-105)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'ACT / RD / WR / PRE / REFsb Commands',
            description:
              'Synchronized DDR5 command/address and BL16 data bursts across 32 banks (8 Bank Groups × 4 Banks) with 8 ECC bits per 32-bit sub-channel.',
          },
        ],
        notes:
          '8 channels × 8 B × 6400 MT/s delivers 409.6 GB/s per CPU socket.',
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 Fig. 2.12-2.13 (pp. 98-105)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (pp. 98-105)',
  },
  {
    id: 'bus-nvme-drv-to-dram',
    fromEntityId: 'host-nvme-driver',
    toEntityId: 'host-dram-memory',
    plane: 'in-band-data',
    label: 'SQE, Shadow Doorbell & PRP/SGL Ring Buffers',
    protocolLayers: ['64B NVMe SQE', '16B NVMe CQE', 'PRP1/PRP2 / SGL Segment', 'Shadow Doorbell / EventIdx'],
    interconnectType: 'DDR5-6400 8-Ch Memory Bus',
    bandwidth: '409.6 GB/s',
    lanesOrWidth: '64B SQE / 16B CQE / PRP',
    medium: 'memory-bus',
    summary:
      'Host NVMe driver writes 64-byte SQEs, PRP/SGL descriptor pages, and Shadow Doorbell updates into host DRAM and reads 16-byte CQEs.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 4.1-4.3 (SQE/CQE/PRP/SGL) & Section 5.3.5 (Doorbell Buffer Config)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: '64B SQE & 16B CQE',
            description:
              'Driver writes 64B SQE into ASQ/IOSQ and polls or IRQ-consumes 16B CQE with Phase Tag (P) bit.',
          },
          {
            name: 'PRP List / SGL Segment / Shadow Doorbell',
            description:
              'Page-aligned host DRAM structures referenced by physical/IOVA pointers inside SQEs or Doorbell Buffer Config.',
          },
        ],
        notes:
          'A memory write barrier orders SQE and descriptor writes to coherent memory before MMIO doorbell notification.',
        sourceCitation:
          'nvme-base-2.4 Sec. 4.1.1 (pp. 165-167), Sec. 4.2.1 (pp. 170-171), Sec. 4.3 (pp. 184-189), Sec. 5.3.5 (pp. 558-559)',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 4.1-4.3 (pp. 165-189), Sec. 5.3.5 (pp. 558-559)',
  },
  {
    id: 'bus-llc-to-rc-host-bridge',
    fromEntityId: 'host-cpu-cache-llc',
    toEntityId: 'rc-host-bridge',
    plane: 'in-band-data',
    label: 'Coherent Mesh <-> RC Host Bridge (DDIO & Snoop Filter)',
    protocolLayers: ['UPI / Coherent Mesh Protocol', 'DDIO / PCIe TPH Steering', '64B Snoop/Inject'],
    interconnectType: 'UPI / Coherent Mesh Interconnect',
    bandwidth: '512 GB/s',
    lanesOrWidth: '64B DDIO / Directory Snoop',
    medium: 'on-die-crossbar',
    summary:
      'Connects the Root Complex Host Bridge directly to the shared LLC coherency directory for inbound DMA snoop probes and DDIO/TPH cache-way allocation.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 2.2.6.5 (No Snoop) & Section 6.17 (TPH Steering Tags)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'Coherent DMA Snoop & DDIO LLC Allocation',
            description:
              'Snoops LLC directory on NS=0b DMA reads/writes and allocates hot DWHR (PH=10b) TLPs directly into target LLC ways.',
          },
        ],
        notes:
          'Eliminates DDR5 DRAM round-trip latency for SQE fetches, CQE posts, and small metadata reads.',
        sourceCitation:
          'pcie-base-6.0 Sec. 2.2.6.5 (p. 161), Sec. 6.17 (pp. 778-780); book-hennessy-patterson-5e Ch. 2 Sec. 2.6 (p. 142)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 2.2.6.5 & 6.17 (pp. 161, 778-780); book-hennessy-patterson-5e Ch. 2 Sec. 2.6 (p. 142)',
  },
  {
    id: 'bus-rc-host-bridge-to-iommu',
    fromEntityId: 'rc-host-bridge',
    toEntityId: 'host-iommu',
    plane: 'in-band-data',
    label: 'Host Bridge <-> IOMMU Translated Coherent DMA Pipe',
    protocolLayers: ['52-bit Translated HPA', 'Posted RO=0 Drain Fence', 'Credit-Managed RC Pipe'],
    interconnectType: 'PCIe 6.0 x16 Internal RC Fabric',
    bandwidth: '128 GB/s',
    lanesOrWidth: '512-bit Internal RC Pipe',
    medium: 'on-die-crossbar',
    summary:
      'Streams IOMMU-translated 52-bit HPA DMA transactions into the Host Bridge coherent credit queues and enforces RO=0 write-buffer ordering fences.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 2.4.1 (Ordering Rules) & Section 10.1 (Translated HPA)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Translated HPA & Producer-Consumer Fence',
            description:
              'Carries validated HPA reads/writes between IOMMU and Host Bridge while preserving Posted-before-Posted ordering.',
          },
        ],
        notes:
          'Ensures bulk DMA payloads commit ahead of completion CQE writes.',
        sourceCitation: 'pcie-base-6.0 Sec. 2.4.1 (pp. 222-223), Sec. 10.1 (p. 1469)',
      },
    ],
    sourceCitation: 'pcie-base-6.0 Sec. 2.4.1 & 10.1 (pp. 222-223, 1469)',
  },
  {
    id: 'bus-iommu-to-rc-root-ports',
    fromEntityId: 'host-iommu',
    toEntityId: 'rc-root-ports',
    plane: 'in-band-data',
    label: 'Root Port <-> IOMMU IOVA/ATS & ACS Redirect Bus',
    protocolLayers: ['PCIe 6.0 TLP + BDF/PASID', 'ATS Req/Cpl (AT[1:0])', 'ACS P2P Redirect'],
    interconnectType: 'PCIe 6.0 x16 Internal RC Fabric',
    bandwidth: '128 GB/s',
    lanesOrWidth: '4× x16 Root Port Crossbar',
    medium: 'on-die-crossbar',
    summary:
      'Routes upstream Root Port DMA TLPs and ACS-redirected P2P requests through the IOMMU IOTLB and returns ATS Translation Completions downstream.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.12 (ACS P2P Redirect) & Section 10.1.1 (ATS Translation)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'ACS P2P Request Redirect & ATS AT[1:0]',
            description:
              'When ACS_RR=1b, Root Ports steer P2P requests upstream to IOMMU validation before re-egressing; AT=10b with ACS_DT=1b routes directly.',
          },
        ],
        notes:
          'Unifies per-Root-Port BDF source verification with centralized IOTLB translation.',
        sourceCitation: 'pcie-base-6.0 Sec. 6.12 (pp. 751-754), Sec. 10.1.1 (pp. 1470-1474)',
      },
    ],
    sourceCitation: 'pcie-base-6.0 Sec. 6.12 & 10.1.1 (pp. 751-754, 1470-1474)',
  },
  {
    id: 'bus-iommu-to-dram',
    fromEntityId: 'host-iommu',
    toEntityId: 'host-dram-memory',
    plane: 'in-band-data',
    label: 'IOVA-Translated DMA & ATPT Page Walk to DDR5',
    protocolLayers: ['Translated 52-bit HPA', 'Multi-Level ATPT Walk', 'DDR5 Memory Bus'],
    interconnectType: 'DDR5-6400 8-Ch Memory Bus',
    bandwidth: '128 GB/s DMA',
    lanesOrWidth: '52-bit HPA × 64B Line',
    medium: 'memory-bus',
    summary:
      'Walks multi-level IOMMU I/O page tables (ATPT) on IOTLB misses and delivers IOVA-translated DMA reads/writes to Host DDR5 DRAM.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Chapter 10, Section 10.1 (ATS & DMA Address Translation)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Translated Host Physical Address',
            description:
              'IOMMU resolves device DMA address handle into HPA and enforces read/write page permissions before DRAM/LLC access.',
          },
        ],
        notes:
          'IOMMU page-table walks also reside in host DRAM when IOTLB/ATS misses occur.',
        sourceCitation: 'pcie-base-6.0 Sec. 10.1 (p. 1469); book-ostep Ch. 36 Sec. 36.5 (p. 415)',
      },
    ],
    sourceCitation: 'pcie-base-6.0 Sec. 10.1 (p. 1469); book-ostep Ch. 36 Sec. 36.5 (p. 415)',
  },
  {
    id: 'bus-dma-to-iommu',
    fromEntityId: 'host-dma-engine',
    toEntityId: 'host-iommu',
    plane: 'in-band-data',
    label: 'Inbound PCIe DMA IOVA/PASID Lookup',
    protocolLayers: ['PCIe MRd/MWr TLP', 'Requester BDF + PASID', 'IOTLB / ATS Lookup'],
    interconnectType: 'PCIe 6.0 x16 Internal RC Fabric',
    bandwidth: '128 GB/s',
    lanesOrWidth: '512-bit TLP + 20b PASID',
    medium: 'on-die-crossbar',
    summary:
      'Root Port DMA engine forwards inbound endpoint MRd/MWr TLPs (with Requester ID and optional PASID) to IOMMU for IOVA->HPA translation.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.20 (PASID) & Section 10.1 (ATS Architectural Overview)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Requester ID + PASID + Address Type (AT)',
            description:
              'Untranslated (AT=00b) requests are translated by the IOMMU; ATS-translated (AT=10b) requests bypass table walk via endpoint ATC.',
          },
        ],
        notes:
          'Protects host memory from misprogrammed or unauthorized bus-mastering PCIe functions.',
        sourceCitation: 'pcie-base-6.0 Sec. 6.20 (pp. 791-793), Sec. 10.1 (p. 1469)',
      },
    ],
    sourceCitation: 'pcie-base-6.0 Sec. 6.20 (pp. 791-793), Sec. 10.1 (p. 1469)',
  },
  {
    id: 'bus-rc-ports-to-msix-router',
    fromEntityId: 'rc-root-ports',
    toEntityId: 'rc-msix-router',
    plane: 'control-admin',
    label: 'Inbound 0xFEE0_xxxx MSI-X & RCEC Error Capture',
    protocolLayers: ['1-DW Posted MWr (RO=0, NS=0)', '0xFEE0_xxxx Decode', 'RCEC ExtCap 0007h'],
    interconnectType: 'MSI-X Posted Write 0xFEE0_xxxx',
    bandwidth: '1-DW Posted TLP',
    lanesOrWidth: '64-bit Addr + 32-bit Data',
    medium: 'on-die-crossbar',
    summary:
      'Decodes upstream Posted DWORD Memory Writes targeting the 0xFEE0_xxxx interrupt range and routes them with Requester BDF to the IRTE/RCEC unit.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.1.4.4 (MSI-X) & Section 7.9.10 (RCEC)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'MSI-X Address Aperture (0xFEE0_0000..0xFEEF_FFFF)',
            size: '1 MiB Interrupt Window',
            description:
              'Intercepted by Root Complex before DRAM decode and checked against IRTE Source-ID validation entries.',
          },
        ],
        notes:
          'Requires Attr RO=0b and NS=0b so completion interrupts never overtake CQE memory writes.',
        sourceCitation:
          'pcie-base-6.0 Sec. 2.2.6.5 (p. 161), Sec. 6.1.4.4 (p. 664); book-pcie-tech Ch. 17 (p. 800)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 6.1.4.4 & 7.9.10 (pp. 664, 1227-1229); book-pcie-tech Ch. 17 (p. 800)',
  },
  {
    id: 'bus-msix-router-to-cpu-core',
    fromEntityId: 'rc-msix-router',
    toEntityId: 'host-cpu-core',
    plane: 'control-admin',
    label: 'IRTE-Validated x2APIC Interrupt Vector Delivery',
    protocolLayers: ['IRTE Handle -> Vector', 'Coherent Mesh Interrupt Msg', 'Local x2APIC ISR'],
    interconnectType: 'MSI-X Posted Write 0xFEE0_xxxx',
    bandwidth: 'Sub-100ns Edge IRQ',
    lanesOrWidth: '32-bit x2APIC ID + Vector',
    medium: 'on-die-crossbar',
    summary:
      'Delivers Source-ID-verified IRTE interrupt vectors across the coherent mesh directly to the target CPU core Local x2APIC.',
    specOverlays: [
      {
        specName: 'PCI Express Technology (MindShare)',
        sectionRef: 'Chapter 17, Figure 17-4 (APIC Model for Interrupt Delivery, p. 799)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Local x2APIC Vector Injection',
            description:
              'Wakes the exact CPU core affine to the interrupting NVMe Completion Queue without global I/O APIC pin sharing.',
          },
        ],
        notes:
          'Pairs with per-vector TPH Steering Tags so the awakened core finds the 16B CQE hot in its local LLC slice.',
        sourceCitation:
          'book-pcie-tech Ch. 17 Fig. 17-4 (pp. 799-801); nvme-pcie-transport Sec. 3.5.2 (pp. 15-16)',
      },
    ],
    sourceCitation:
      'book-pcie-tech Ch. 17 (pp. 799-801); nvme-pcie-transport Sec. 3.5.2 (pp. 15-16)',
  },
  {
    id: 'bus-dma-to-cpu-irq',
    fromEntityId: 'host-dma-engine',
    toEntityId: 'host-cpu-core',
    plane: 'control-admin',
    label: 'MSI-X Vector Interrupt Delivery',
    protocolLayers: ['PCIe MWr MSI-X TLP', 'IOMMU Interrupt Remap', 'Local APIC / CPU Core ISR'],
    interconnectType: 'MSI-X Posted Write 0xFEE0_xxxx',
    bandwidth: 'Low-Latency Edge IRQ',
    lanesOrWidth: '32-bit Addr/Data Vector',
    medium: 'on-die-crossbar',
    summary:
      'Root Complex intercepts inbound MSI-X DWORD Memory Write TLPs and delivers edge-triggered per-CQ interrupts to target CPU cores.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.1.4.4 (MSI-X Sending Messages)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'MSI-X DWORD Memory Write',
            size: '32-bit Message Data',
            description:
              'Targets per-vector Message Address/Data programmed by OS so each NVMe Completion Queue wakes its bound CPU core.',
          },
        ],
        notes:
          'NVMe PCIe Transport 1.4 prefers MSI-X (up to 2KiB vectors) over legacy INTx or MSI.',
        sourceCitation:
          'pcie-base-6.0 Sec. 6.1.4.4 (p. 664); nvme-pcie-transport Sec. 3.5.1.1 & Annex A (pp. 15, 47-48)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 6.1.4.4 (p. 664); nvme-pcie-transport Sec. 3.5.1.1 (p. 15); book-ostep Ch. 36 Sec. 36.4 (pp. 413-414)',
  },
  {
    id: 'bus-nvme-drv-to-rc',
    fromEntityId: 'host-nvme-driver',
    toEntityId: 'host-root-complex',
    plane: 'control-admin',
    label: 'MMIO Doorbell Write (SQxTDBL / CQxHDBL)',
    protocolLayers: ['Uncacheable MMIO Store', 'Root Complex Posted MWr', 'BAR0 Offset 1000h+'],
    interconnectType: 'PCIe 6.0 Posted MMIO Doorbell',
    bandwidth: '32-bit Posted MWr',
    lanesOrWidth: 'BAR0 + 1000h (PCD=1)',
    medium: 'on-die-crossbar',
    summary:
      'Host NVMe driver executes uncacheable 32-bit MMIO writes to BAR0 registers and SQxTDBL/CQyHDBL doorbells via the PCIe Root Complex.',
    specOverlays: [
      {
        specName: 'NVM Express over PCIe Transport Specification, Revision 1.4',
        sectionRef: 'Section 3.1 (Transport Specific Controller Properties) & Annex A',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SQyTDBL / CQyHDBL',
            offset: 'BAR0 + 1000h + (2y / 2y+1) * (4 << CAP.DSTRD)',
            size: '32-bit aligned',
            access: 'WO (Write Only)',
            description:
              'SQyTDBL notifies controller of new SQEs; CQyHDBL releases processed CQE slots and clears vector interrupt state.',
          },
        ],
        notes:
          'Controller properties in MLBAR/MUBAR (BAR0/BAR1) must be mapped uncacheable for in-order non-locked MMIO access.',
        sourceCitation:
          'nvme-pcie-transport Sec. 3.1 Fig. 4-5 (pp. 9-10), Annex A (pp. 47-48); book-ostep Ch. 36 Sec. 36.6 (p. 416)',
      },
    ],
    sourceCitation:
      'nvme-pcie-transport Sec. 3.1 (pp. 9-10), Annex A (pp. 47-48); book-ostep Ch. 36 Sec. 36.6 (p. 416)',
  },
  {
    id: 'bus-gpu-sm-to-hbm3e',
    fromEntityId: 'gpu-sm-tensor-cores',
    toEntityId: 'gpu-hbm3e-stacks',
    plane: 'in-band-data',
    label: '2.5D CoWoS 5120-bit HBM3e Tensor Memory Fabric',
    protocolLayers: ['SM TMA / 60MB Unified L2', '2.5D CoWoS Silicon Interposer', '96× HBM3e Pseudo-Ch + TSV'],
    interconnectType: '2.5D CoWoS HBM3e Bus',
    bandwidth: '4.8 TB/s',
    lanesOrWidth: '5120-bit (6× 1024-bit)',
    medium: 'die-interposer',
    summary:
      'Streams FP8/BF16 model weights, KV caches, and GPUDirect-loaded tensor tiles between 8-Hi HBM3e stacks and GPU SMs at 4.8 TB/s over a 2.5D CoWoS interposer.',
    specOverlays: [
      {
        specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
        sectionRef: 'Chapter 4, Section 4.3-4.4 (Roofline Memory Bandwidth & GPU L2/DRAM, pp. 286-305)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: '5120-bit 2.5D Interposer & 3D TSV Channels',
            size: '6 Stacks × 16 Channels',
            description:
              'Provides ultra-wide low-energy parallel access across 8-Hi HBM3e stacks to keep Tensor Core MMA pipelines saturated.',
          },
        ],
        notes:
          'Tensor Memory Accelerator (TMA) hardware copies multi-dimensional tiles asynchronously from HBM3e into per-SM shared memory.',
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 4 Sec. 4.3-4.4 Fig. 4.11 & 4.15 (pp. 287, 293-305)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 4 Sec. 4.3-4.4 (pp. 287, 293-305)',
  },
  {
    id: 'bus-gpu-hbm3e-to-gds',
    fromEntityId: 'gpu-hbm3e-stacks',
    toEntityId: 'gpu-dma-p2p-gds',
    plane: 'in-band-data',
    label: 'GPU Internal Crossbar (HBM3e <-> BAR1 P2P & Copy Engine)',
    protocolLayers: ['GPU L2 / Hub Crossbar', 'BAR1 MMU Page Table', 'Async Copy Engines CE0/CE1'],
    interconnectType: 'NVLink / GPU Internal Crossbar',
    bandwidth: '900 GB/s',
    lanesOrWidth: 'Coherent L2 / BAR1 Crossbar',
    medium: 'on-die-crossbar',
    summary:
      'Bridges the GPUDirect Storage BAR1 P2P PCIe aperture and dual Copy Engines across the on-die GPU crossbar into 60 MiB Unified L2 and 8-Hi HBM3e stacks.',
    specOverlays: [
      {
        specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
        sectionRef: 'Chapter 4, Section 4.4 (GPU Unified L2 Cache & DMA Copy Engines, pp. 301-305)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'BAR1 Aperture -> L2 / HBM3e Write Path',
            description:
              'Translates inbound PCIe BAR1 physical offsets through the GPU MMU directly into HBM3e pseudo-channel rows without SM thread intervention.',
          },
        ],
        notes:
          'Allows SM Tensor Cores to keep computing concurrently while GDS streams next-batch checkpoints into HBM3e.',
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 4 Sec. 4.4 (pp. 301-305)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 4 Sec. 4.4 (pp. 301-305)',
  },
  {
    id: 'bus-gpu-gds-to-rc-ports',
    fromEntityId: 'gpu-dma-p2p-gds',
    toEntityId: 'rc-root-ports',
    plane: 'in-band-data',
    label: 'PCIe 6.0 x16 GPU BAR1 P2P <-> Root Port Link',
    protocolLayers: ['PCIe 6.0 256B Flit (64.0 GT/s)', '64-bit Prefetchable BAR1 MWr', 'ACS Direct Translated P2P'],
    interconnectType: 'PCIe 6.0 x16 P2P / GPUDirect',
    bandwidth: '128 GB/s',
    lanesOrWidth: 'x16 PAM4 64.0 GT/s',
    medium: 'serdes-lanes',
    summary:
      'Full-duplex PCIe 6.0 x16 link connecting the AI GPU BAR1 P2P aperture to Root Port RP2 for zero-copy GPUDirect Storage NVMe DMA transfers.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 4.2.3 (256B Flit 64.0 GT/s) & Section 6.12 (ACS Direct Translated P2P)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'PCIe 6.0 x16 BAR1 P2P Link',
            value: '64.0 GT/s PAM4 (128 GB/s per dir)',
            description:
              'Carries NVMe-initiated 64-bit Posted MWr64 payload Flits directly into GPU BAR1 under ACS Direct Translated P2P or Root Port forwarding.',
          },
        ],
        notes:
          'Eliminates 2× PCIe and 2× DDR5 bounce-buffer traversals during large AI checkpoint/dataset reads.',
        sourceCitation:
          'pcie-base-6.0 Sec. 4.2.3 (pp. 340-352), Sec. 6.12 (pp. 751-754), Appendix A.1 (p. 1521)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 4.2.3, 6.12 & Appendix A.1 (pp. 340-352, 751-754, 1521)',
  },
  {
    id: 'bus-app-cufile-to-gds',
    fromEntityId: 'host-user-app',
    toEntityId: 'gpu-dma-p2p-gds',
    plane: 'control-admin',
    label: 'cuFileRegisterBuffer / cuFileRead Zero-Copy P2P Control',
    protocolLayers: ['CUDA cuFile API', 'nvidia-fs Kernel Module', 'PCI P2PDMA BAR1 Pin'],
    interconnectType: 'CUDA cuFile / nvidia-fs P2P IPC',
    bandwidth: 'Zero-Copy Control',
    lanesOrWidth: 'CUdeviceptr -> BAR1 SGL',
    medium: 'software-ipc',
    summary:
      'Registers GPU HBM3e virtual buffers (`CUdeviceptr`) in the PCIe BAR1 aperture via cuFile / nvidia-fs and hands 64-bit BAR1 bus addresses to nvme.ko SGL builders.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 4.3.2 (SGL Data Block Descriptor — 64-bit PCIe Bus Address)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'SGL Data Block ADDR[63:0] -> GPU BAR1',
            size: '16-byte SGL Descriptor',
            description:
              'Encodes the pinned 64-bit PCIe BAR1 physical address directly as the NVMe Read/Write DMA target.',
          },
        ],
        notes:
          'Bypasses Linux Unified Page Cache and Host DDR5 bounce buffers while preserving file-system extent resolution.',
        sourceCitation:
          'nvme-base-2.4 Sec. 4.3.2 (pp. 185-189); book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 405)',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 4.3.2 (pp. 185-189); pcie-base-6.0 Appendix A.1 (p. 1521)',
  },
  {
    id: 'bus-rc-bridge-to-pch',
    fromEntityId: 'rc-host-bridge',
    toEntityId: 'rc-pch-southbridge',
    plane: 'control-admin',
    label: 'DMI 4.0 x8 Root Complex <-> PCH Southbridge Uplink',
    protocolLayers: ['Direct Media Interface (DMI 4.0)', 'SPI BIOS Fetch / ACPI', 'OOB Alert Tunnel'],
    interconnectType: 'DMI 4.0 x8 Southbridge Link',
    bandwidth: '16 GB/s',
    lanesOrWidth: 'x8 SerDes Link',
    medium: 'serdes-lanes',
    summary:
      'Connects the Root Complex Host Bridge to the PCH Southbridge for UEFI SPI boot flash execution, SMBus/GPIO sideband control, and BMC eSPI tunneling.',
    specOverlays: [
      {
        specName: 'PCI Express Technology (MindShare)',
        sectionRef: 'Chapter 2 (Root Complex & South Bridge / PCH Topology, pp. 106-110)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Chipset Uplink (DMI)',
            description:
              'PCIe-derived point-to-point link funneling PCH southbridge peripherals, SPI boot flash, and management sideband into Bus 0.',
          },
        ],
        notes:
          'Isolates low-speed platform management traffic from 64.0 GT/s NVMe and GPU Root Ports.',
        sourceCitation: 'book-pcie-tech Ch. 2 Fig. 2-6..2-8 (pp. 106-110)',
      },
    ],
    sourceCitation: 'book-pcie-tech Ch. 2 (pp. 106-110)',
  },
  {
    id: 'bus-pch-to-bmc-espi',
    fromEntityId: 'rc-pch-southbridge',
    toEntityId: 'host-bmc',
    plane: 'oob-management',
    label: 'eSPI 66 MHz & SMBus 400 kHz PCH <-> BMC Sideband',
    protocolLayers: ['Enhanced SPI (eSPI 66 MHz)', 'Virtual Wire & OOB MCTP', 'SMBus 400 kHz PEC'],
    interconnectType: 'eSPI / SMBus 400 kHz',
    bandwidth: '66 MHz eSPI / 400 kHz',
    lanesOrWidth: 'Quad-I/O eSPI + 2-Wire SMBus',
    medium: 'sideband-oob',
    summary:
      'Multiplexes host-to-BMC Virtual Wires, OOB MCTP packets, SPI BIOS RoT verification, and platform fault telemetry between the PCH Southbridge and BMC.',
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 1.3.1 (Out-of-Band Management Architecture) & Section 3.2 (MCTP)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'eSPI OOB Tunnel & 2-Wire SMBus Arbitration',
            description:
              'Relays platform reset state, RCEC/PCH fault alerts, and MCTP management frames to the Baseboard Management Controller.',
          },
        ],
        notes:
          'Remains operational across host OS crashes and warm resets via standby power rails.',
        sourceCitation:
          'nvme-mi Sec. 1.3.1 (pp. 14-16), Sec. 3.2 (pp. 45-48); book-pcie-tech Ch. 2 (p. 108)',
      },
    ],
    sourceCitation:
      'nvme-mi Sec. 1.3.1 & 3.2 (pp. 14-16, 45-48); book-pcie-tech Ch. 2 (p. 108)',
  },
  {
    id: 'bus-bmc-to-nvme-mi',
    fromEntityId: 'host-bmc',
    toEntityId: 'nvme-mi-mctp-transport',
    plane: 'oob-management',
    label: 'MCTP over SMBus/I2C (100/400kHz) & PCIe VDM',
    protocolLayers: ['SMBus/I2C/I3C or PCIe VDM', 'MCTP Packet Header', 'NVMe-MI Message + CRC-32C'],
    interconnectType: 'eSPI / SMBus 400 kHz & PCIe VDM',
    bandwidth: '400 kHz / VDM In-Band',
    lanesOrWidth: '2-Wire I2C/I3C + Type 1 Msg',
    medium: 'sideband-oob',
    summary:
      'BMC sends out-of-band NVMe-MI Request Messages and receives Responses/AEMs over MCTP bound to 2-Wire (SMBus/I2C/I3C) or PCIe VDM.',
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 1.3.1 (Out-of-Band) & Section 3.2 (MCTP Packet / CRC-32C)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'MCTP Packet Header & NVMe-MI MIC',
            description:
              'MCTP header carries Dest/Src EID, Msg Tag, SOM/EOM, Pkt Seq; NVMe-MI appends 32-bit CRC-32C (1EDC6F41h).',
          },
        ],
        notes:
          'Independent of host OS and works even across 2-Wire when PCIe link is down.',
        sourceCitation:
          'nvme-mi Sec. 1.3.1 (pp. 14-16), Sec. 3.2 Fig. 23-25 (pp. 45-48)',
      },
    ],
    sourceCitation: 'nvme-mi Sec. 1.3.1 (pp. 14-16), Sec. 3.2 (pp. 45-48)',
  },
  {
    id: 'bus-bmc-to-vpd',
    fromEntityId: 'host-bmc',
    toEntityId: 'nvme-mi-vpd-fru',
    plane: 'oob-management',
    label: 'SMBus Appendix A Basic Mgmt & VPD FRU Read',
    protocolLayers: ['SMBus/I2C Addr D4h (App A)', 'NVMe-MI VPD Read/Write', 'FRU Information Device'],
    interconnectType: 'SMBus / I2C 400 kHz Basic Mgmt',
    bandwidth: '400 kHz',
    lanesOrWidth: '2-Wire Addr D4h / FRU',
    medium: 'sideband-oob',
    summary:
      'BMC polls legacy SMBus Appendix A Basic Management health registers (D4h) and reads/writes Vital Product Data on the FRU EEPROM.',
    specOverlays: [
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 5 (VPD Read/Write, pp. 137-138) & Appendix A (pp. 198-199)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'VPD Read (DOFST / DLEN)',
            description:
              'Reads Vital Product Data bytes from the FRU Information Device at offset DOFST for length DLEN.',
          },
          {
            name: 'SMBus Basic Management (Default Addr D4h)',
            offset: 'Cmd 00h (Status) / 08h (VID/SN)',
            description:
              'Block read returning Status Flags, SMART Warnings, Composite Temp, PDLU, VID, and Serial Number.',
          },
        ],
        notes:
          'Appendix A Basic Management coexists interleaved with MCTP traffic on the 2-Wire SMBus port.',
        sourceCitation:
          'nvme-mi Sec. 1.3.1 (p. 15), Sec. 5 VPD Read/Write (pp. 137-138), Appendix A (pp. 198-199)',
      },
    ],
    sourceCitation: 'nvme-mi Sec. 5 (pp. 137-138), Appendix A (pp. 198-199)',
  },
];
