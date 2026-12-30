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
  {
    id: 'bus-ai-framework-to-vfs',
    fromEntityId: 'host-app-ai-framework',
    toEntityId: 'host-vfs-page-cache',
    plane: 'in-band-data',
    label: 'PyTorch DataLoader & DCP Async File I/O',
    protocolLayers: ['PyTorch DataLoader / DCP FileSystemWriter', 'POSIX read/write / O_DIRECT', 'VFS Extent Map'],
    interconnectType: 'POSIX / O_DIRECT AI Checkpoint IPC',
    bandwidth: '64 GB/s Multi-Worker',
    lanesOrWidth: 'Multi-Worker Async Staging',
    medium: 'software-ipc',
    summary:
      'PyTorch DataLoader worker processes and Distributed Checkpoint (dcp.async_save) background writers issue staged dataset reads and checkpoint uploads through VFS.',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'PyTorch Distributed Checkpoint (DCP) async_save & FileSystemWriter',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'dcp.async_save Background Storage Write',
            description:
              'Copies model/optimizer tensors to host pinned staging memory and writes shards asynchronously to file system storage without blocking GPU steps.',
          },
        ],
        notes:
          'Avoids synchronous GPU badput while background CPU threads persist checkpoint shards.',
        sourceCitation:
          'PyTorch Distributed Checkpoint (DCP) Documentation; book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 366)',
      },
    ],
    sourceCitation:
      'PyTorch Distributed Checkpoint (DCP) Documentation; book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 366)',
  },
  {
    id: 'bus-ai-framework-to-gds',
    fromEntityId: 'host-app-ai-framework',
    toEntityId: 'gpu-dma-p2p-gds',
    plane: 'control-admin',
    label: 'torch.cuda.gds / cuFile BAR1 Zero-Copy Checkpoint Control',
    protocolLayers: ['torch.cuda.gds GdsFile', 'CUDA cuFileBufRegister / cuFileRead', 'nvidia-fs P2PDMA'],
    interconnectType: 'CUDA cuFile / nvidia-fs P2P IPC',
    bandwidth: 'Zero-Copy GDS Control',
    lanesOrWidth: '4 KiB Aligned BAR1 SGL',
    medium: 'software-ipc',
    summary:
      'PyTorch GdsFile invokes cuFile APIs to register GPU HBM3e tensor storage in PCIe BAR1 and stream checkpoints directly between NVMe and GPU without host DDR5 bounce buffers.',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'NVIDIA GPUDirect Storage (cuFile) & PyTorch torch.cuda.gds',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'GdsFile.save_storage / load_storage (cuFile)',
            description:
              'Opens files with O_DIRECT and maps target GPU untyped storage via BAR1 for direct NVMe P2P DMA transfers.',
          },
        ],
        notes:
          'Automatically chunks transfers exceeding the available BAR1 aperture window.',
        sourceCitation:
          'NVIDIA Magnum IO GPUDirect Storage Documentation, "cuFile API & BAR1 P2P Design Guide"; PyTorch torch.cuda.gds Documentation',
      },
    ],
    sourceCitation:
      'NVIDIA Magnum IO GPUDirect Storage Documentation; PyTorch torch.cuda.gds Documentation',
  },
  {
    id: 'bus-db-to-vfs-odirect',
    fromEntityId: 'host-app-database-engine',
    toEntityId: 'host-vfs-page-cache',
    plane: 'in-band-data',
    label: 'Database O_DIRECT Extent Resolve & fsync(2) WAL Commit',
    protocolLayers: ['open(O_DIRECT)', 'VFS Extent Lookup (Page Cache Bypass)', 'fsync(2) Durability Barrier'],
    interconnectType: 'POSIX O_DIRECT + fsync IPC',
    bandwidth: 'Aligned Block Direct I/O',
    lanesOrWidth: '4 KiB / 16 KiB DB Pages',
    medium: 'software-ipc',
    summary:
      'Database engines resolve file-to-LBA extents through VFS with O_DIRECT (skipping Page Cache double-buffering) and issue fsync(2) barriers to guarantee WAL crash consistency.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 8 Sec. 8.3.7-8.3.8 (Synchronous & Direct I/O) & Sec. 8.5.6',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'O_DIRECT + fsync(2)',
            description:
              'Skips OS read/write caching to avoid double caching against the DBMS buffer pool while preserving file-system extent resolution and crash-safe commits.',
          },
        ],
        notes:
          'Requires I/O sizes aligned to the underlying file system block size.',
        sourceCitation:
          'book-systems-perf-2e Ch. 8 Sec. 8.3.7-8.3.8 (pp. 365-366), Sec. 8.5.6 (p. 389); book-ostep Ch. 39 Sec. 39.6 (pp. 463-464)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 8 Sec. 8.3.7-8.3.8 (pp. 365-366); book-ostep Ch. 39 Sec. 39.6 (pp. 463-464)',
  },
  {
    id: 'bus-db-to-blkmq-odirect',
    fromEntityId: 'host-app-database-engine',
    toEntityId: 'host-blk-mq',
    plane: 'in-band-data',
    label: 'Database O_DIRECT / Raw Block Bypass to blk-mq',
    protocolLayers: ['O_DIRECT / Raw Block Device', 'Zero Page-Cache Copy', 'blk-mq Direct bio Submit'],
    interconnectType: 'Linux Direct Block I/O IPC',
    bandwidth: 'Zero-Bounce Block I/O',
    lanesOrWidth: 'Aligned DB Page Vector',
    medium: 'software-ipc',
    summary:
      'Submits block-aligned database reads, WAL writes, and FUA commits straight into blk-mq without allocating or copying Linux Page Cache frames.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 8 Sec. 8.3.8 (Raw & Direct I/O) & Chapter 9 Sec. 9.4.3 (blk-mq)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Direct / Raw Block Submission',
            description:
              'Bypasses file system buffering so DBMS controls eviction, write ordering, and WAL flush durability directly.',
          },
        ],
        notes:
          'Pairs with blk-mq per-CPU staging queues for scalable multi-core OLTP/LSM throughput.',
        sourceCitation:
          'book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 366), Ch. 9 Sec. 9.4 & 9.4.3 (pp. 447, 488-489); book-ostep Ch. 40 Sec. 40.7 (p. 490)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 366), Ch. 9 Sec. 9.4.3 (pp. 488-489); book-ostep Ch. 40 Sec. 40.7 (p. 490)',
  },
  {
    id: 'bus-spdk-to-vfio',
    fromEntityId: 'host-app-spdk-userspace',
    toEntityId: 'host-kernel-vfio',
    plane: 'control-admin',
    label: 'SPDK VFIO Device Bind, BAR0 mmap & Hugepage DMA Map',
    protocolLayers: ['vfio-pci / /dev/vfio/vfio', 'VFIO_IOMMU_MAP_DMA', 'PCIe BAR0 User mmap'],
    interconnectType: 'Linux VFIO Control ioctl IPC',
    bandwidth: 'Control-Plane Setup',
    lanesOrWidth: 'IOMMU Group + Hugepage Map',
    medium: 'software-ipc',
    summary:
      'SPDK binds the NVMe PCIe function through vfio-pci, maps pinned user-space hugepage buffers into the IOMMU via VFIO_IOMMU_MAP_DMA, and mmaps BAR0 into Ring-3 memory.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'VFIO Driver API (vfio.rst) & SPDK NVMe User-Space Driver',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'VFIO_GROUP_SET_CONTAINER & VFIO_IOMMU_MAP_DMA',
            description:
              'Establishes an IOMMU-isolated DMA address space for Ring-3 SPDK hugepages and exposes BAR0 registers without kernel data-path syscalls.',
          },
        ],
        notes:
          'Once initialized via VFIO control ioctls, the kernel is completely absent from the SPDK I/O data path.',
        sourceCitation:
          'Linux Kernel Documentation, "VFIO - Virtual Function I/O" (docs.kernel.org/driver-api/vfio.html); SPDK NVMe Driver Documentation; book-systems-perf-2e Ch. 10 Sec. 10.4.3 (p. 523)',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "VFIO - Virtual Function I/O"; SPDK NVMe Driver Documentation; book-systems-perf-2e Ch. 10 Sec. 10.4.3 (p. 523)',
  },
  {
    id: 'bus-spdk-to-dram',
    fromEntityId: 'host-app-spdk-userspace',
    toEntityId: 'host-dram-memory',
    plane: 'in-band-data',
    label: 'SPDK Pinned Hugepage SQ/CQ Rings & Zero-Copy DMA Buffers',
    protocolLayers: ['spdk_dma_malloc Hugepages', '64B NVMe SQE / 16B CQE', 'User-Space CQ Phase Poll'],
    interconnectType: 'DDR5-6400 8-Ch Memory Bus',
    bandwidth: '409.6 GB/s Zero-Copy',
    lanesOrWidth: '2 MiB Pinned Hugepages',
    medium: 'memory-bus',
    summary:
      'SPDK writes 64-byte NVMe SQEs and payload buffers directly in pinned user-space hugepages and polls 16-byte CQ Phase Tags in coherent LLC/DDR5 without kernel copies.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 4.1-4.3 (SQE/CQE/PRP/SGL) & SPDK Polled-Mode Driver',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'User-Resident SQ/CQ & Hugepage PRP/SGL Buffers',
            description:
              'Physically contiguous pinned hugepages minimize TLB/IOTLB misses and let the NVMe controller DMA directly into application memory.',
          },
        ],
        notes:
          'DDIO cache injection lets SPDK polling loops observe newly posted CQEs directly in CPU LLC.',
        sourceCitation:
          'nvme-base-2.4 Sec. 4.1-4.3 (pp. 165-189); SPDK NVMe Driver Documentation',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 4.1-4.3 (pp. 165-189); SPDK NVMe Driver Documentation',
  },
  {
    id: 'bus-spdk-to-nvme-bar0',
    fromEntityId: 'host-app-spdk-userspace',
    toEntityId: 'nvme-bar0-registers',
    plane: 'control-admin',
    label: 'Direct User-Space BAR0 Doorbell Write (Zero Kernel Bypass)',
    protocolLayers: ['Ring-3 UC MMIO Store', 'VFIO-mmapped BAR0 + 1000h', 'SQyTDBL / CQyHDBL'],
    interconnectType: 'PCIe 6.0 Posted MMIO Doorbell',
    bandwidth: '32-bit Posted MWr (Zero Syscall)',
    lanesOrWidth: 'Direct Ring-3 BAR0 mmap',
    medium: 'on-die-crossbar',
    summary:
      'SPDK reactor threads execute uncacheable 32-bit MMIO pointer stores straight to VFIO-mapped NVMe BAR0 SQyTDBL/CQyHDBL doorbells, bypassing the OS kernel entirely.',
    specOverlays: [
      {
        specName: 'NVM Express over PCIe Transport Specification, Revision 1.4',
        sectionRef: 'Section 3.1.2 (Doorbells at BAR0 + 1000h)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SQyTDBL / CQyHDBL Direct User-Space Write',
            offset: 'BAR0 + 1000h + (2y / 2y+1) * (4 << CAP.DSTRD)',
            size: '32-bit aligned',
            description:
              'Batched SQ tail and CQ head doorbell updates written directly from user space over PCIe Posted MWr TLPs.',
          },
        ],
        notes:
          'Eliminates ring-transition and syscall overhead on every I/O submission batch.',
        sourceCitation:
          'nvme-pcie-transport Sec. 3.1.2 (pp. 9-11); SPDK NVMe Driver Documentation; book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94)',
      },
    ],
    sourceCitation:
      'nvme-pcie-transport Sec. 3.1.2 (pp. 9-11); SPDK NVMe Driver Documentation; book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94)',
  },
  {
    id: 'bus-nvme-drv-to-dma-api',
    fromEntityId: 'host-nvme-driver',
    toEntityId: 'host-kernel-dma-api-iommu',
    plane: 'control-admin',
    label: 'nvme.ko dma_map_sg() Scatterlist IOVA Mapping',
    protocolLayers: ['Linux DMA-API (<linux/dma-mapping.h>)', 'dma_map_sg() / pci_p2pdma', 'IOVA Allocation'],
    interconnectType: 'Linux Kernel DMA-API Call',
    bandwidth: 'Per-Request IOVA Map',
    lanesOrWidth: 'Scatterlist -> PRP/SGL IOVA',
    medium: 'software-ipc',
    summary:
      'The host NVMe kernel driver invokes dma_map_sg() to map bio scatterlists into per-device IOVA addresses before encoding PRP/SGL descriptors into 64B SQEs.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'Dynamic DMA Mapping Guide (dma_map_sg / dma_unmap_sg)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'dma_map_sg() -> IOVA Handle',
            description:
              'Coalesces discontiguous physical pages into device-visible IOVA segments within the NVMe controller iommu_domain.',
          },
        ],
        notes:
          'Keeps nvme.ko independent of underlying VT-d / AMD-Vi IOMMU hardware registers.',
        sourceCitation:
          'Linux Kernel Documentation, "Dynamic DMA Mapping Guide" (docs.kernel.org/core-api/dma-api.html)',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "Dynamic DMA Mapping Guide" (docs.kernel.org/core-api/dma-api.html)',
  },
  {
    id: 'bus-dma-api-to-iommu',
    fromEntityId: 'host-kernel-dma-api-iommu',
    toEntityId: 'host-iommu',
    plane: 'control-admin',
    label: 'IOMMU Domain Page-Table Update & IOTLB Invalidation',
    protocolLayers: ['IOMMU Driver (intel-iommu / amd_iommu)', 'I/O PTE Program', 'IOTLB / ATS Invalidation'],
    interconnectType: 'IOMMU Control & Invalidation Queue',
    bandwidth: 'MMIO Queue Invalidation',
    lanesOrWidth: 'Domain PTE + IOTLB Sync',
    medium: 'on-die-crossbar',
    summary:
      'Programs hardware IOMMU domain page tables on DMA map/unmap and dispatches queued IOTLB and PCIe ATS Device-TLB invalidations.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 10.3.7-10.3.8 (ATS Invalidation Request & Completion)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'IOTLB & ATS Invalidation Synchronization',
            description:
              'Ensures stale translated entries are evicted from both host IOTLB and endpoint ATC before physical pages are freed.',
          },
        ],
        notes:
          'Prevents use-after-free DMA access after dma_unmap_sg() completes.',
        sourceCitation:
          'pcie-base-6.0 Sec. 10.3.7-10.3.8 (pp. 1504-1505); Linux Kernel Documentation, "Dynamic DMA Mapping Guide"',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 10.3.7-10.3.8 (pp. 1504-1505); Linux Kernel Documentation, "Dynamic DMA Mapping Guide"',
  },
  {
    id: 'bus-vfio-to-iommu-stage2',
    fromEntityId: 'host-kernel-vfio',
    toEntityId: 'iommu-second-stage-tables',
    plane: 'control-admin',
    label: 'VFIO_IOMMU_MAP_DMA -> Stage-2 GPA/IOVA Table Program',
    protocolLayers: ['VFIO Type1 / iommufd', 'Pin Host RAM Pages', 'Stage-2 IOMMU PTE Write'],
    interconnectType: 'VFIO / iommufd Stage-2 Control IPC',
    bandwidth: 'Guest Memory Pin & Map',
    lanesOrWidth: 'GPA/IOVA -> HPA Radix PTEs',
    medium: 'software-ipc',
    summary:
      'VFIO pins guest RAM or SPDK hugepages and populates the hardware IOMMU Second-Stage translation tables mapping each VF/device GPA or IOVA range to validated Host Physical Addresses.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'VFIO Driver API (VFIO_IOMMU_MAP_DMA) & iommufd',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Stage-2 GPA -> HPA Hardware Table Binding',
            description:
              'Grants directly assigned VFs hardware-enforced DMA access strictly within the owning VM memory slots.',
          },
        ],
        notes:
          'Hardware IOMMU rejects any VF DMA targeting unmapped HPAs outside the VM Stage-2 table.',
        sourceCitation:
          'Linux Kernel Documentation, "VFIO - Virtual Function I/O" (docs.kernel.org/driver-api/vfio.html); pcie-base-6.0 Sec. 6.12.4 (pp. 753-754)',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "VFIO - Virtual Function I/O"; pcie-base-6.0 Sec. 6.12.4 (pp. 753-754)',
  },
  {
    id: 'bus-iommu-to-stage2-tables',
    fromEntityId: 'host-iommu',
    toEntityId: 'iommu-second-stage-tables',
    plane: 'in-band-data',
    label: 'IOMMU Translation Agent Stage-2 Radix Walk (GPA/IOVA->HPA)',
    protocolLayers: ['Requester BDF + PASID', 'Stage-2 Context & Page Walk', 'IOTLB Fill / Fault Block'],
    interconnectType: 'IOMMU Hardware Page-Walker Bus',
    bandwidth: '128 GB/s Translation Pipe',
    lanesOrWidth: 'BDF/PASID -> 52-bit HPA',
    medium: 'on-die-crossbar',
    summary:
      'On an IOTLB miss or ATS Translation Request, the hardware IOMMU Translation Agent walks the Second-Stage radix tables to resolve GPA/IOVA to HPA and verify RW permissions.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.12.4 (GPA Translation) & Chapter 10 Sec. 10.1-10.2 (ATS TA)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Stage-2 Context & PTE Resolution',
            description:
              'Resolves Untranslated (AT=00b) DMA requests and ATS Translation Requests (AT=01b) from assigned VFs into validated HPAs.',
          },
        ],
        notes:
          'Blocks unauthorized cross-tenant DMA writes before they reach the coherent Host Bridge.',
        sourceCitation:
          'pcie-base-6.0 Sec. 6.12.4 (pp. 753-754), Sec. 10.1-10.2 (pp. 1469-1488)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 6.12.4 & 10.1-10.2 (pp. 753-754, 1469-1488)',
  },
  {
    id: 'bus-msix-router-to-irq-kernel',
    fromEntityId: 'rc-msix-router',
    toEntityId: 'host-kernel-irq-msix',
    plane: 'control-admin',
    label: 'IRTE-Validated MSI-X Vector & Posted-Interrupt Dispatch',
    protocolLayers: ['IRTE Source-ID Check', 'x2APIC Vector / Posted IRQ PID', 'Linux Generic IRQ Layer'],
    interconnectType: 'MSI-X Posted Write 0xFEE0_xxxx',
    bandwidth: 'Sub-100ns Edge / Posted IRQ',
    lanesOrWidth: 'IRTE Handle -> Vector / PID',
    medium: 'on-die-crossbar',
    summary:
      'Delivers IRTE-validated MSI-X interrupts to the host Linux IRQ subsystem for bare-metal ISR dispatch or updates KVM APICv/AVIC Posted Interrupt Descriptors for assigned VFs.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.1.4.4-6.1.4.6 (MSI-X Ordering & Message Delivery)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'MSI-X Posted MWr (RO=0b, NS=0b) -> IRTE',
            description:
              'Guarantees prior DMA payloads and CQEs are globally visible before the host ISR or guest posted interrupt runs.',
          },
        ],
        notes:
          'Per-vector MSI-X routing enables 1:1 queue-to-core affinity and exit-free VF guest interrupts.',
        sourceCitation:
          'pcie-base-6.0 Sec. 6.1.4.4-6.1.4.6 (p. 664); nvme-pcie-transport Sec. 3.5.1.1 (p. 15); Linux Kernel Documentation, "SMP IRQ Affinity & KVM APICv"',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 6.1.4 (p. 664); nvme-pcie-transport Sec. 3.5.1.1 (p. 15); Linux Kernel Documentation, "SMP IRQ Affinity & KVM APICv"',
  },
  {
    id: 'bus-irq-kernel-to-nvme-drv',
    fromEntityId: 'host-kernel-irq-msix',
    toEntityId: 'host-nvme-driver',
    plane: 'control-admin',
    label: 'Core-Affine MSI-X ISR Callback (nvme_irq -> CQE Reap)',
    protocolLayers: ['Linux Generic IRQ Dispatch', 'SMP Core Affinity', 'nvme_irq() CQE Phase Check'],
    interconnectType: 'Linux Kernel IRQ ISR Dispatch',
    bandwidth: 'Per-Core Lockless ISR',
    lanesOrWidth: '1:1 Vector <-> I/O CQ',
    medium: 'software-ipc',
    summary:
      'Invokes nvme.ko per-queue MSI-X completion handler on the affine CPU core to reap 16B CQEs and advance CQyHDBL.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 5 Sec. 5.2.7 & Chapter 9 Sec. 9.4.3',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Core-Affine nvme_irq() Completion',
            description:
              'Completes blk-mq tags on the same CPU core that submitted the I/O, hitting LLC-warmed CQE and request structures.',
          },
        ],
        notes:
          'Avoided completely when io_uring IOPOLL or SPDK user-space polling is active.',
        sourceCitation:
          'book-systems-perf-2e Ch. 5 Sec. 5.2.7 (pp. 181-182), Ch. 9 Sec. 9.4.3 (pp. 488-489); book-ostep Ch. 36 Sec. 36.4 (pp. 408-409)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 5 Sec. 5.2.7 (pp. 181-182); book-ostep Ch. 36 Sec. 36.4 (pp. 408-409)',
  },
  {
    id: 'bus-cpu-core-to-vmx-ept',
    fromEntityId: 'host-cpu-core',
    toEntityId: 'host-cpu-vmx-ept',
    plane: 'in-band-data',
    label: 'vCPU Non-Root Execution, VM-Exit & EPT/NPT Walk',
    protocolLayers: ['VMX Root / Non-Root Mode', 'Hardware 2D Page Walk (EPT/NPT)', 'VPID/ASID TLB Lookup'],
    interconnectType: 'On-Core Hardware Virtualization Pipe',
    bandwidth: 'Native Core Clock Speed',
    lanesOrWidth: 'GVA -> GPA -> 52-bit HPA',
    medium: 'on-die-crossbar',
    summary:
      'Executes guest VM instructions natively on CPU cores in VMX Non-Root mode, resolving GVA->GPA->HPA translations via EPT/NPT and trapping privileged ops via VM-exits.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11, Section 11.2.2 (CPU Guest Exits & EPT/NPT Memory Mapping)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Direct Execution + Hardware 2D Paging',
            description:
              'Runs guest compute at near bare-metal speed until a privileged instruction, EPT violation, or intercepted MMIO triggers a VM-exit.',
          },
        ],
        notes:
          'VPID/ASID tagging prevents flushing host and sibling guest TLB entries on VM-entry/VM-exit.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 589-593); book-ostep Appendix B Sec. B.3-B.4 (pp. 3-9)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 589-593); book-ostep Appendix B Sec. B.3-B.4 (pp. 3-9)',
  },
  {
    id: 'bus-mig-slice-to-hbm3e',
    fromEntityId: 'gpu-mig-slice-array',
    toEntityId: 'gpu-hbm3e-stacks',
    plane: 'in-band-data',
    label: 'Isolated MIG / Partition HBM3e Memory Controller Channels',
    protocolLayers: ['Dedicated L2 Slice', 'Isolated HBM Memory Controller', '2.5D CoWoS TSV Channels'],
    interconnectType: '2.5D CoWoS HBM3e Partition Bus',
    bandwidth: 'Dedicated Per-Slice HBM BW',
    lanesOrWidth: 'Isolated HBM Pseudo-Channels',
    medium: 'die-interposer',
    summary:
      'Binds each hardware GPU partition (MIG GPU Instance or AMD NPS memory slice) exclusively to dedicated L2 cache banks and HBM3e memory controllers with zero cross-tenant bandwidth interference.',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'MIG User Guide — Memory & L2 Cache Slice Isolation',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Dedicated Memory & L2 Slice Paths',
            description:
              'Each GPU Instance receives isolated address buses, L2 banks, and HBM slices preventing cache thrashing across tenants.',
          },
        ],
        notes:
          'Delivers deterministic memory bandwidth and fault containment per hardware slice.',
        sourceCitation:
          'NVIDIA MIG User Guide, "MIG Architecture" & "Supported MIG Profiles"; AMD Instinct Virtualization Documentation',
      },
    ],
    sourceCitation:
      'NVIDIA MIG User Guide, "MIG Architecture"; AMD Instinct Virtualization Documentation',
  },
  {
    id: 'bus-mig-slice-to-sm',
    fromEntityId: 'gpu-mig-slice-array',
    toEntityId: 'gpu-sm-tensor-cores',
    plane: 'in-band-data',
    label: 'Dedicated GPC / SM Compute Instance Allocation',
    protocolLayers: ['MIG GPU Instance (GI)', 'Compute Instance (CI) / XCD Slice', 'Dedicated SM Warp Schedulers'],
    interconnectType: 'GPU Internal Compute Partition Crossbar',
    bandwidth: 'Hardware-Isolated SM Compute',
    lanesOrWidth: '1g / 2g / 3g / 7g GPC Slices',
    medium: 'on-die-crossbar',
    summary:
      'Maps hardware Compute Instances (CIs) or AMD XCD partitions onto dedicated Streaming Multiprocessors and Tensor Cores for concurrent parallel multi-tenant execution.',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'MIG User Guide — GPU Instances & Compute Instances',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Dedicated GPC / SM Compute Partitioning',
            description:
              'Unlike time-sliced vGPU, MIG slices execute tenant kernels truly in parallel on separate physical GPCs/SMs.',
          },
        ],
        notes:
          'Multiple Compute Instances can further subdivide compute within a single GPU Instance.',
        sourceCitation:
          'NVIDIA MIG User Guide, "MIG Architecture" & "Supported MIG Profiles"',
      },
    ],
    sourceCitation:
      'NVIDIA MIG User Guide, "MIG Architecture" & "Supported MIG Profiles"',
  },
  {
    id: 'bus-gds-to-mig-slice',
    fromEntityId: 'gpu-dma-p2p-gds',
    toEntityId: 'gpu-mig-slice-array',
    plane: 'in-band-data',
    label: 'GPU BAR1 P2P DMA -> Isolated Tenant Memory Slice',
    protocolLayers: ['PCIe 6.0 BAR1 MWr64', 'GPU MMU Partition Gate', 'Slice-Scoped L2/HBM Route'],
    interconnectType: 'GPU Internal Crossbar (BAR1->Slice)',
    bandwidth: '128 GB/s Partitioned BAR1',
    lanesOrWidth: 'Tenant-Scoped BAR1 Aperture',
    medium: 'on-die-crossbar',
    summary:
      'Routes GPUDirect Storage PCIe BAR1 P2P DMA transfers through GPU MMU partition checks directly into the owning tenant hardware memory and L2 slices.',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'GPUDirect Storage BAR1 P2P & MIG Hardware Memory Isolation',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Partition-Enforced BAR1 MMU Translation',
            description:
              'Translates tenant-scoped BAR1 offsets exclusively into the HBM physical slices assigned to that GPU Instance or SR-IOV VF.',
          },
        ],
        notes:
          'Enforces hardware memory isolation between tenants sharing one physical GPU package.',
        sourceCitation:
          'NVIDIA Magnum IO GPUDirect Storage Documentation; NVIDIA MIG User Guide, "MIG Architecture"; AMD Instinct Virtualization Documentation',
      },
    ],
    sourceCitation:
      'NVIDIA Magnum IO GPUDirect Storage Documentation; NVIDIA MIG User Guide; AMD Instinct Virtualization Documentation',
  },
  {
    id: 'bus-nvme-drv-to-bar0',
    fromEntityId: 'host-nvme-driver',
    toEntityId: 'nvme-bar0-registers',
    plane: 'control-admin',
    label: 'Host NVMe Driver BAR0 MMIO Property & Doorbell Access',
    protocolLayers: ['Uncacheable MMIO Store', 'PCIe BAR0 + 0000h..1000h+', 'CC / AQA / SQyTDBL / CQyHDBL'],
    interconnectType: 'PCIe 6.0 Posted MMIO Doorbell & Properties',
    bandwidth: '32/64-bit UC MMIO',
    lanesOrWidth: 'BAR0 MLBAR/MUBAR (PCD=1)',
    medium: 'serdes-lanes',
    summary:
      'Host kernel NVMe driver executes uncacheable MMIO reads/writes to NVMe BAR0 controller properties (CAP, CC, CSTS, AQA, ASQ, ACQ, NSSR) and write-only uncacheable MMIO stores to SQyTDBL/CQyHDBL doorbell registers over PCIe (NVMe/PCIe 1.4 Sec. 3.1.2 discourages reading doorbells).',
    specOverlays: [
      {
        specName: 'NVM Express over PCIe Transport Specification, Revision 1.4',
        sectionRef: 'Section 3.1.2 (Doorbells at BAR0 + 1000h, Sec. 3.1.2.1-3.1.2.2) & Annex A',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'BAR0 Controller Properties & SQyTDBL / CQyHDBL',
            offset: 'BAR0 + 0000h..0FFFh (Properties); BAR0 + 1000h+ (Doorbells)',
            size: '32-bit / 64-bit aligned',
            access: 'RW / WO',
            description:
              'Host driver configures controller properties and rings Submission Queue Tail and Completion Queue Head doorbells via uncacheable PCIe Posted Memory Writes.',
          },
        ],
        notes:
          'Kernel-driver counterpart to direct user-space VFIO BAR0 doorbell writes for in-band NVMe Admin and I/O command initiation.',
        sourceCitation:
          'nvme-pcie-transport Sec. 3.1.2 (pp. 9-11), Annex A (pp. 47-48); nvme-base-2.4 Sec. 3.1.4 & 3.3',
      },
    ],
    sourceCitation:
      'nvme-pcie-transport Sec. 3.1.2 (pp. 9-11), Annex A (pp. 47-48); nvme-base-2.4 Sec. 3.1.4 & 3.3',
  },
  {
    id: 'bus-xpu-to-hbf-debug',
    fromEntityId: 'host-cpu-core',
    toEntityId: 'hbf-debug-test-ports',
    plane: 'oob-management',
    label: 'xPU <-> HBF IEEE 1500 Test & Signed FW Port (100 MHz)',
    protocolLayers: ['IEEE 1500 Wrapper (14-bit WIR)', 'H_WRCK / H_WSI / H_WSO[15:0]', 'FW Download (0x30-0x32) & SW BIST'],
    interconnectType: 'IEEE 1500 On-Package Sideband Test Bus',
    bandwidth: '100 MHz · 16-bit WSO',
    lanesOrWidth: 'H_WRST_n/WRCK/WSI/WSO[15:0]',
    medium: 'sideband-oob',
    summary:
      'Internal 100 MHz xPU-connected IEEE 1500 maintenance interface operating while UCIe mission clocks are stopped for HBF signed firmware download (0x30-0x32), broadcast SW BIST (0x33/0x35/0x36), TSV self-repair (0x19-0x1B), and config register access.',
    specOverlays: [
      {
        specName: 'OCP High Bandwidth Flash (HBF) Specification, Revision 0.7.0',
        sectionRef: 'Section 4.5.3 Table 7 (IEEE 1500 Pin List) & Sections 8.4-8.9 Tables 27-32',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'IEEE 1500 14-bit WIR[13:0] & H_WSO[15:0]',
            size: '14-bit Instruction / 16-bit Data Out',
            description:
              'Drives single-channel or broadcast (0x3F) IEEE 1500 maintenance instructions when UCIe link clocks are gated.',
          },
        ],
        notes:
          'Operates while UCIe mission clocks are stopped; per Section 8.3.4 & Table 31 (p. 98), setting LOCKOUT=ENABLE disables the Direct Access (DA) port while IEEE 1500 maintenance runs.',
        sourceCitation:
          'OCP HBF Specification v0.7.0, Section 4.5.3 Table 7 (pp. 20-22), Section 8.3.4 (p. 88) & Sections 8.4-8.9 Tables 27-32 (pp. 89-99)',
      },
    ],
    sourceCitation:
      'OCP HBF Specification v0.7.0, Section 4.5.3 Table 7 (pp. 20-22), Section 8.3.4 (p. 88) & Sections 8.4-8.9 Tables 27-32 (pp. 89-99)',
  },
  {
    id: 'bus-rc-ports-to-dma',
    fromEntityId: 'rc-root-ports',
    toEntityId: 'host-dma-engine',
    plane: 'in-band-data',
    label: 'Root Port Inbound DMA TLP -> RC DMA & Coherency Engine',
    protocolLayers: ['PCIe 6.0 Inbound MRd/MWr TLP', 'Root Port Ingress Decode', 'RC Internal DMA Fabric'],
    interconnectType: 'Root Complex Internal DMA Crossbar',
    bandwidth: '128 GB/s per x16 Root Port',
    lanesOrWidth: '512-bit Internal RC Data Path',
    medium: 'on-die-crossbar',
    summary:
      'Routes inbound endpoint-initiated PCIe Memory Read/Write DMA TLPs and ATS requests arriving at the Root Port ingress into the Root Complex DMA engine for IOMMU translation and coherent memory access.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 1.3.1 (Root Complex) & Section 2.2 (TLP Address Routing)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Inbound DMA TLP Ingress (MRd / MWr / ATS)',
            description:
              'Root Port validates Requester ID / ACS policy and forwards inbound DMA memory transactions into the Root Complex DMA & translation pipeline.',
          },
        ],
        notes:
          'Bridges PCIe Switch/Root Port physical ingress to internal Root Complex DMA and IOMMU translation hardware.',
        sourceCitation:
          'pcie-base-6.0 Sec. 1.3.1 (pp. 42-45), Sec. 2.2 (pp. 121-130); book-ostep Ch. 36 Sec. 36.5 (p. 415)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 1.3.1 (pp. 42-45), Sec. 2.2 (pp. 121-130); book-ostep Ch. 36 Sec. 36.5 (p. 415)',
  },
  {
    id: 'bus-ai-framework-to-gpu-tenancy',
    fromEntityId: 'host-app-ai-framework',
    toEntityId: 'virt-gpu-tenancy',
    plane: 'control-admin',
    label: 'AI Workload GPU Tenant Allocation & Isolation Context',
    protocolLayers: ['CUDA / ROCm Runtime Context', 'Container / VM GPU Device Binding', 'Tenant Slice / VF Handle'],
    interconnectType: 'GPU Virtualization Runtime Control IPC',
    bandwidth: 'Control-Plane Binding',
    lanesOrWidth: 'Scoped GPU Tenant Handle',
    medium: 'software-ipc',
    summary:
      'Binds a tenant AI framework process to its assigned GPU virtualization isolation boundary (1:1 VFIO passthrough, NVIDIA MIG slice, NVIDIA vGPU time-slice, or AMD MxGPU SR-IOV VF).',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU & AMD MxGPU Virtualization Guides',
        sectionRef: 'Multi-Tenant GPU Device Assignment & Partition Scoping',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Tenant GPU Device Handle (MIG GI / vGPU / VF)',
            description:
              'Scopes AI framework HBM allocations and BAR1 peer-memory registration strictly within the tenant GPU partition.',
          },
        ],
        notes:
          'Ensures cuFile / dma-buf tensor buffers map only into the tenant-authorized HBM aperture.',
        sourceCitation:
          'NVIDIA MIG User Guide, "MIG Architecture"; NVIDIA Virtual GPU Software User Guide; AMD Instinct Virtualization Documentation',
      },
    ],
    sourceCitation:
      'NVIDIA MIG User Guide; NVIDIA Virtual GPU Software User Guide; AMD Instinct Virtualization Documentation',
  },
  {
    id: 'bus-db-to-iouring-engine',
    fromEntityId: 'host-app-database-engine',
    toEntityId: 'host-user-app',
    plane: 'in-band-data',
    label: 'DB / KV Engine -> io_uring / POSIX Async I/O Submit',
    protocolLayers: ['liburing / POSIX API', 'User-Space SQE Ring Enqueue', 'Fixed O_DIRECT Buffer'],
    interconnectType: 'Ring-3 User-Space Library Call',
    bandwidth: 'User-Space Memory Ring',
    lanesOrWidth: '64B SQE / 16B CQE',
    medium: 'software-ipc',
    summary:
      'Database or KV storage engine submits aligned O_DIRECT WAL writes and page reads into the user-space io_uring or POSIX I/O runtime layer.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 5 Sec. 5.2.6 (io_uring) & Chapter 8 Sec. 8.3.8 (Direct I/O)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'io_uring_prep_read / io_uring_prep_write (O_DIRECT)',
            description:
              'Enqueues block-aligned application buffer pointers into shared Ring-3/Ring-0 submission rings without kernel double-caching.',
          },
        ],
        notes:
          'Separates application transaction/buffer management from the underlying user-space I/O submission library.',
        sourceCitation:
          'book-systems-perf-2e Ch. 5 Sec. 5.2.6 (pp. 217-220), Ch. 8 Sec. 8.3.8 (p. 366)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 5 Sec. 5.2.6 (pp. 217-220), Ch. 8 Sec. 8.3.8 (p. 366)',
  },
  {
    id: 'bus-db-to-spdk-engine',
    fromEntityId: 'host-app-database-engine',
    toEntityId: 'host-app-spdk-userspace',
    plane: 'in-band-data',
    label: 'DB / KV Engine -> SPDK Polled bdev / NVMe Queue Submit',
    protocolLayers: ['SPDK bdev / libnvme C API', 'Lockless Per-Core Reactor', 'Pinned HugePage Buffer'],
    interconnectType: 'Ring-3 Zero-Syscall Library Call',
    bandwidth: '1–2M+ IOPS/core',
    lanesOrWidth: 'Lockless qpair Ring',
    medium: 'software-ipc',
    summary:
      'Database or storage engine invokes SPDK user-space C APIs directly on pinned hugepage buffers, bypassing POSIX syscalls and the Linux kernel I/O stack.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 3 Sec. 3.2.1 (Kernel Bypass) & Chapter 5 Sec. 5.2.4 (Polling)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'spdk_nvme_ns_cmd_read / spdk_nvme_ns_cmd_write',
            description:
              'Submits NVMe commands straight into user-space hugepage SQs and rings VFIO-mapped BAR0 doorbells with zero Ring-0 transition.',
          },
        ],
        notes:
          'Enables deterministic microsecond tail latency for storage engines and validation workload generators.',
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 5 Sec. 5.2.4 (p. 177); SPDK NVMe Driver Documentation',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 5 Sec. 5.2.4 (p. 177); SPDK NVMe Driver Documentation',
  },
  {
    id: 'bus-ai-to-iouring-cufile',
    fromEntityId: 'host-app-ai-framework',
    toEntityId: 'host-user-app',
    plane: 'in-band-data',
    label: 'PyTorch DataLoader / DCP -> io_uring / cuFile I/O Engine',
    protocolLayers: ['PyTorch DCP Async Worker', 'cuFile / io_uring Submission', '4 KiB Aligned Tensor I/O'],
    interconnectType: 'Ring-3 Async Runtime Call',
    bandwidth: 'Up to 128 GB/s GDS / Async Staging',
    lanesOrWidth: '4 KiB Aligned Tensor Shards',
    medium: 'software-ipc',
    summary:
      'AI training and distributed checkpoint runtime dispatches sharded dataset prefetches and checkpoint flushes into user-space io_uring or cuFile GDS submission engines.',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'GPUDirect Storage (cuFile) Design Guide & PyTorch DCP',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'cuFileRead / cuFileWrite & Async DataLoader Prefetch',
            description:
              'Coordinates Ring-3 async I/O dispatch between AI framework workers and cuFile/io_uring submission queues.',
          },
        ],
        notes:
          'Overlaps GPU compute steps with background NVMe checkpoint staging and dataset reads.',
        sourceCitation:
          'NVIDIA Magnum IO GPUDirect Storage Documentation; PyTorch Distributed Checkpoint (DCP) Documentation',
      },
    ],
    sourceCitation:
      'NVIDIA Magnum IO GPUDirect Storage Documentation; PyTorch Distributed Checkpoint (DCP) Documentation',
  },
];
