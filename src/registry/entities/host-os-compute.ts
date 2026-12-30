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
    layoutTier: 0,
    layerKind: 'physical-chassis',
    elevationTier: 0,
    visualArchetype: 'cpu-socket',
    specs: [
      { label: 'Tiered Stack', value: 'App -> User Space -> Virt -> Kernel -> HW' },
      { label: 'Compute Complex', value: 'Multi-Core xPU (VMX/EPT) + AI GPU (MIG/VF)' },
      { label: 'Memory Subsystem', value: '8-Ch DDR5-6400 + 8-Hi HBM3e' },
      { label: 'I/O Root Fabric', value: 'PCIe 6.0 x16 Flit · IOMMU Stage-2 · BMC' },
    ],
    metrics: [
      {
        label: 'DDR5 Bandwidth',
        shortLabel: '8Ch DDR5-6400',
        value: '409.6 GB/s (8-Ch DDR5-6400)',
        category: 'throughput',
        highlight: true,
        benchmarkNote: '8 channels × 6400 MT/s × 8 B per socket feeding coherent LLC and PCIe DMA',
        sourceCitation: 'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (pp. 98-105)',
      },
      {
        label: 'PCIe Root Fabric',
        shortLabel: 'PCIe 6.0 x16',
        value: '128 GB/s/dir (PCIe 6.0 x16 Flit)',
        category: 'throughput',
        highlight: true,
        benchmarkNote: '64.0 GT/s PAM4 full-duplex root hierarchy bridging CPU/GPU and NVMe endpoints',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 4.2.3 (pp. 340-352)',
      },
    ],
    summary:
      'Top-level datacenter server platform separated into five distinct architectural layers: Application Workloads, User-Space I/O & Bypass Engines, Virtualization & Tenancy, OS Kernel (Ring 0), and Physical Hardware Motherboard.',
    deepDetails:
      'Hierarchical compute-and-I/O datacenter server architecture spanning five cleanly separated architectural layers: (1) Application Workloads (O_DIRECT + fsync databases, PyTorch DataLoader/DCP AI runtimes), (2) User-Space I/O & Bypass Engines (io_uring / POSIX / cuFile shared rings and SPDK polled-mode user-space NVMe drivers over VFIO/UIO), (3) Virtualization & Tenancy isolation (bare-metal single-tenant, KVM/QEMU hardware VMs with virtio-blk/vhost or SR-IOV VF passthrough, OS containers with namespaces/cgroup v2, and 1:1/MIG/vGPU/AMD SR-IOV GPU tenancy), (4) Linux OS Kernel (Ring 0) storage, VFIO, DMA-API/IOMMU, and IRQ/MSI-X subsystems, and (5) Physical Hardware Board integrating directory-coherent xPU cores with VMX/EPT, DDR5-6400 memory, AI GPU + HBM3e + MIG slice array, PCIe 6.0 Root Complex with Stage-2 IOMMU tables, and out-of-band BMC.',
    specOverlays: [
      {
        specName: 'Operating Systems: Three Easy Pieces (OSTEP)',
        sectionRef: 'Chapter 36, Section 36.1 (System Architecture)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Memory Bus',
            description:
              'Short, high-bandwidth coherent memory interconnect linking CPU cores and IMC directly to system DDR5 DRAM.',
          },
          {
            name: 'General I/O Bus (PCI / PCIe)',
            description:
              'Hierarchical split-transaction PCIe fabric bridged by the Root Complex for high-throughput NVMe storage and peer-to-peer GPU endpoints.',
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
            name: 'Kernel-to-Device & P2P Stack',
            description:
              'User applications / CUDA cuFile -> VFS/Page Cache or io_uring -> blk-mq -> NVMe PCIe driver -> PCIe 6.0 Root Complex -> NVMe SSD.',
          },
        ],
        notes:
          'End-to-end host storage latency combines software submission overhead, virtual/IOVA address translation, and PCIe DMA transport.',
        sourceCitation: 'book-systems-perf-2e Ch. 3 Sec. 3.3 (p. 150), Ch. 9 Sec. 9.4 (pp. 481-488)',
      },
    ],
    sourceCitation: 'book-ostep Ch. 36 Sec. 36.1 (pp. 410-411); book-pcie-tech Ch. 2 (pp. 106-111)',
  },
  {
    id: 'host-tier-application',
    name: 'Application & Workload Tier',
    shortLabel: 'Workloads (Ring 3)',
    category: 'software-tier',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-system',
    zoneColor: '#0284C7',
    iconType: 'app',
    layoutTier: 0,
    layerKind: 'software-plane',
    elevationTier: 2,
    physicalAnchorIds: ['host-tier-hardware'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Execution Ring', value: 'Ring 3 · Application Workloads' },
      { label: 'Storage Patterns', value: 'WAL / LSM-Tree · AI Checkpoints' },
      { label: 'Caching Policy', value: 'Private Buffer Pool · O_DIRECT' },
      { label: 'Workloads', value: 'Databases · AI Training · KV Stores' },
    ],
    summary:
      'Top-level Ring-3 application workloads (transactional databases, LSM/KV engines, and PyTorch AI training/checkpoint runtimes) generating storage requests and durability barriers.',
    deepDetails:
      'Houses end-user and datacenter workload engines that define access patterns, transfer alignment, private buffer pools, WAL fsync/FUA durability boundaries, and AI dataset/checkpoint pipelines before handing I/O down to user-space I/O engines (io_uring, cuFile, or SPDK) or OS kernel interfaces.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 3 Sec. 3.2.1, Chapter 5 Sec. 5.2.4-5.2.6 & Chapter 8 Sec. 8.3.7-8.3.9',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Application Workload I/O Semantics',
            description:
              'Defines O_DIRECT buffer ownership, fsync(2) durability barriers, sequential vs. random geometry, and async tensor checkpointing.',
          },
        ],
        notes:
          'Separating application workload logic from user-space I/O submission libraries clarifies what generates I/O versus how it crosses privilege boundaries.',
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 8 Sec. 8.3.7-8.3.9 (pp. 365-367); book-csapp-3e Ch. 8 Sec. 8.2.4 (pp. 770-772)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 8 Sec. 8.3.7-8.3.9 (pp. 365-367); book-csapp-3e Ch. 8 Sec. 8.2.4 (pp. 770-772)',
  },
  {
    id: 'host-tier-userspace',
    name: 'User-Space I/O & Bypass Tier',
    shortLabel: 'I/O & Bypass (Ring 3)',
    category: 'userspace-tier',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-system',
    zoneColor: '#0D9488',
    iconType: 'terminal',
    layoutTier: 1,
    layerKind: 'software-plane',
    elevationTier: 2,
    physicalAnchorIds: ['host-tier-hardware'],
    visualArchetype: 'queue-ring',
    specs: [
      { label: 'Execution Ring', value: 'Ring 3 · I/O Libraries & PMDs' },
      { label: 'Async Rings', value: 'Linux io_uring · URING_CMD · cuFile' },
      { label: 'Kernel Bypass', value: 'SPDK Polled NVMe over VFIO / UIO' },
      { label: 'DMA Buffers', value: 'Fixed Buffers · 2M/1G HugePages' },
    ],
    metrics: [
      {
        label: 'Ring-3 Engines',
        shortLabel: 'io_uring / SPDK',
        value: 'io_uring shared rings & SPDK PMD',
        category: 'iops',
        highlight: true,
        benchmarkNote: 'Separates user-space submission libraries and polled-mode bypass drivers from application business logic and OS kernel',
        sourceCitation: 'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 5 Sec. 5.2.4-5.2.6 (pp. 177-220)',
      },
    ],
    summary:
      'Ring-3 user-space I/O submission libraries and kernel-bypass engines bridging applications to either Linux OS queues (POSIX / io_uring / cuFile) or direct VFIO-mmapped NVMe doorbells (SPDK).',
    deepDetails:
      'Separates the unprivileged I/O transport and driver runtime layer from both application business logic and Ring-0 OS kernel subsystems. Includes lockless io_uring shared mmap submission/completion rings, CUDA cuFile GPUDirect Storage buffer registration, and SPDK user-space polled-mode NVMe drivers pinned to hugepage DMA buffers and VFIO-mapped BAR0 doorbells.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 3 Sec. 3.2.1 (Kernel Bypass), Ch. 5 Sec. 5.2.4-5.2.6 (Polling & io_uring)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Shared User/Kernel Rings vs. User-Space PMD',
            description:
              'Contrasts io_uring shared mmap rings (amortized syscalls with Linux kernel observability) against SPDK VFIO/UIO polled-mode drivers (zero syscalls and zero IRQs).',
          },
        ],
        notes:
          'This layer is the primary architectural fork between kernel-mediated storage stacks and full user-space kernel bypass.',
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 5 Sec. 5.2.4-5.2.6 (pp. 177-220); SPDK NVMe Driver Documentation',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 5 Sec. 5.2.4-5.2.6 (pp. 177-220); SPDK NVMe Driver Documentation',
  },
  {
    id: 'host-user-app',
    name: 'User-Space I/O Engine (io_uring / POSIX / cuFile)',
    shortLabel: 'io_uring / cuFile',
    category: 'software-layer',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-tier-userspace',
    zoneColor: '#38BDF8',
    iconType: 'terminal',
    layerKind: 'software-plane',
    elevationTier: 2,
    physicalAnchorIds: ['host-tier-hardware'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Async Ring IPC', value: 'Linux io_uring SQ/CQ mmap' },
      { label: 'Direct I/O Modes', value: 'O_DIRECT / URING_CMD / GDS' },
      { label: 'Submission Model', value: 'io_uring_enter(2) / SQPOLL' },
      { label: 'Zero-Copy Path', value: 'Fixed Buffers & BAR1 P2P' },
    ],
    metrics: [
      {
        label: 'Queue Depth',
        shortLabel: 'QD 1–1024+',
        value: 'QD1–1024+ batched async rings',
        category: 'iops',
        highlight: true,
        benchmarkNote: 'Shared mmap SQ/CQ amortizes io_uring_enter(2) syscalls across batched SQEs',
        sourceCitation: 'book-systems-perf-2e Ch. 5 Sec. 5.2.6 (pp. 217-220), Ch. 8 Sec. 8.3.9 (p. 406)',
      },
      {
        label: 'Transfer Size',
        shortLabel: '4K–256K+ IO',
        value: '4 KiB – MDTS ≥ 256 KiB',
        category: 'throughput',
        highlight: true,
        benchmarkNote: '4 KiB random IOPS up to OCP-mandated MDTS ≥ 256 KiB sequential transfers',
        sourceCitation: 'OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.3 (pp. 8-10)',
      },
      {
        label: 'Direct I/O',
        shortLabel: 'O_DIRECT',
        value: 'O_DIRECT zero page-cache copy',
        category: 'efficiency',
        benchmarkNote: 'Bypasses Linux unified Page Cache while retaining filesystem extent mapping',
        sourceCitation: 'book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 366)',
      },
    ],
    summary:
      'User-space workload submitting buffered POSIX I/O, lockless async I/O via shared io_uring rings, or GPUDirect Storage cuFile P2P reads.',
    deepDetails:
      'Introduced in Linux 5.1, io_uring maps a pair of shared ring buffers (Submission Queue and Completion Queue) between user space and kernel space via mmap(2). Applications enqueue SQEs and reap CQEs in user memory, amortizing or eliminating per-I/O syscall and context-switch overhead via io_uring_enter(2) or kernel SQPOLL, and coordinate CUDA cuFile (GPUDirect Storage) zero-copy BAR1 P2P transfers for AI training and checkpoint workloads.',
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
    id: 'host-app-ai-framework',
    name: 'AI Training & Checkpoint Runtime (PyTorch DataLoader / DCP / cuFile)',
    shortLabel: 'AI Runtime / DCP',
    category: 'software-layer',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-tier-application',
    zoneColor: '#0EA5E9',
    iconType: 'app',
    layerKind: 'software-plane',
    elevationTier: 2,
    physicalAnchorIds: ['host-gpu-complex'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Dataset Ingest', value: 'PyTorch Multi-Worker DataLoader' },
      { label: 'Async Checkpoints', value: 'DCP dcp.async_save (2-Phase Future)' },
      { label: 'Zero-Copy GDS', value: 'torch.cuda.gds GdsFile / cuFile' },
      { label: 'Alignment Rule', value: '4 KiB O_DIRECT & BAR1 P2P Chunking' },
    ],
    metrics: [
      {
        label: 'GDS P2P Path',
        shortLabel: '128 GB/s GDS',
        value: 'Up to 128 GB/s PCIe 6.0 x16 BAR1 P2P',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'cuFile zero-copy DMA directly between NVMe SSD and GPU HBM3e without CPU bounce',
        sourceCitation: 'NVIDIA Magnum IO GPUDirect Storage Documentation, "cuFile API & BAR1 P2P Design Guide"',
      },
      {
        label: 'Transfer Align',
        shortLabel: '4 KiB Align',
        value: '4 KiB O_DIRECT aligned tensors',
        category: 'efficiency',
        benchmarkNote: 'Required for direct BAR1 P2P DMA path without host DDR5 compatibility fallback',
        sourceCitation: 'PyTorch Distributed Checkpoint (DCP) & torch.cuda.gds Documentation',
      },
    ],
    summary:
      'AI/ML user-space runtime running PyTorch DataLoader workers, Distributed Checkpoint (DCP) async_save staging, and GPUDirect Storage cuFile zero-copy tensor reads/writes directly to GPU HBM.',
    deepDetails:
      'Coordinates high-throughput training data pipelines and multi-gigabyte LLM/FSDP model checkpointing. PyTorch Distributed Checkpoint (DCP) exposes dcp.async_save() returning staging_completion (GPU-to-pinned-host copy complete so training resumes) and upload_completion (background storage persistence complete) futures. When backed by NVIDIA GPUDirect Storage via torch.cuda.gds.GdsFile and cuFileBufRegister(), aligned 4 KiB O_DIRECT checkpoint tensors stream directly between NVMe SSDs and GPU HBM3e through the PCIe BAR1 aperture, avoiding CPU bounce-buffer bandwidth bottlenecks.',
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'AI Runtime DataLoader & DCP Async Checkpoint Queue',
      subtitle: 'Concurrent training batch prefetch, DCP staging/upload futures & cuFile GDS ops',
      capacity: 8,
      circular: true,
      pointers: [
        { id: 'ai-q-head', label: 'Consume / Complete', index: 1, color: '#10B981' },
        { id: 'ai-q-tail', label: 'Enqueue Tail', index: 5, color: '#0EA5E9' },
      ],
      slots: [
        { index: 0, id: 'ai-slot-0', label: 'Batch #401', hex: 'GDS', state: 'completed', meta: 'cuFileRead 64 MiB -> HBM3e BAR1' },
        { index: 1, id: 'ai-slot-1', label: 'DCP Stage', hex: 'ASYNC', state: 'active', meta: 'dcp.async_save staging_completion' },
        { index: 2, id: 'ai-slot-2', label: 'DCP Flush', hex: 'O_DIR', state: 'active', meta: 'GdsFile save_storage 4K-aligned' },
        { index: 3, id: 'ai-slot-3', label: 'Batch #402', hex: 'PREF', state: 'queued', meta: 'DataLoader worker prefetch shard' },
        { index: 4, id: 'ai-slot-4', label: 'Batch #403', hex: 'PREF', state: 'queued', meta: 'DataLoader worker prefetch shard' },
        { index: 5, id: 'ai-slot-5', label: 'Free Slot', hex: '0x05', state: 'free', meta: 'Available async pipeline slot' },
        { index: 6, id: 'ai-slot-6', label: 'Free Slot', hex: '0x06', state: 'free', meta: 'Available async pipeline slot' },
        { index: 7, id: 'ai-slot-7', label: 'Free Slot', hex: '0x07', state: 'free', meta: 'Available async pipeline slot' },
      ],
    },
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'GPUDirect Storage (cuFile) Design Guide & PyTorch torch.cuda.gds / DCP',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'cuFileBufRegister / torch.cuda.gds.GdsFile',
            description:
              'Registers GPU HBM buffers into PCIe BAR1 for direct NVMe P2P DMA with 4 KiB O_DIRECT alignment and automatic BAR1 chunking.',
          },
          {
            name: 'dcp.async_save (staging_completion / upload_completion)',
            description:
              'Overlaps distributed checkpoint staging and background storage upload with GPU forward/backward training passes.',
          },
        ],
        notes:
          'Gracefully falls back to compatibility mode via host DDR5 bounce buffers if topology or alignment prevents direct BAR1 P2P.',
        sourceCitation:
          'NVIDIA Magnum IO GPUDirect Storage Documentation, "cuFile API & BAR1 P2P Design Guide"; PyTorch Distributed Checkpoint (DCP) & torch.cuda.gds Documentation',
      },
    ],
    sourceCitation:
      'NVIDIA Magnum IO GPUDirect Storage Documentation, "cuFile API & BAR1 P2P Design Guide"; PyTorch Distributed Checkpoint (DCP) Documentation; book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 366)',
  },
  {
    id: 'host-app-spdk-userspace',
    name: 'SPDK Polled-Mode User-Space NVMe Driver',
    shortLabel: 'SPDK User NVMe',
    category: 'software-layer',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-tier-userspace',
    zoneColor: '#0284C7',
    iconType: 'app',
    layerKind: 'software-plane',
    elevationTier: 2,
    physicalAnchorIds: ['host-iommu'],
    visualArchetype: 'queue-ring',
    specs: [
      { label: 'Driver Model', value: 'Ring-3 C Library · Lockless Reactor' },
      { label: 'Kernel Bypass', value: 'Unbind nvme.ko -> vfio-pci / UIO' },
      { label: 'Completion Mode', value: 'Continuous CQ Phase-Tag Polling' },
      { label: 'DMA Buffers', value: 'Pinned Hugepages (spdk_dma_malloc)' },
    ],
    metrics: [
      {
        label: 'IOPS / Core',
        shortLabel: '1–2M IOPS/c',
        value: '1–2M+ IOPS/core (polled)',
        category: 'iops',
        highlight: true,
        benchmarkNote: 'Lockless per-core reactor polling DDIO-warmed CQEs with zero syscalls or IRQs',
        sourceCitation: 'SPDK NVMe Driver Documentation (spdk.io/doc/nvme.html); book-systems-perf-2e Ch. 5 Sec. 5.2.4 (p. 177)',
      },
      {
        label: 'SW Latency',
        shortLabel: '0.5–2 µs SW',
        value: '~0.5–2 µs (zero-syscall)',
        category: 'latency',
        highlight: true,
        benchmarkNote: 'Direct VFIO-mmapped BAR0 doorbell write avoids Ring-3→Ring-0 trap & IRQ dispatch',
        sourceCitation: 'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 10 Sec. 10.4.3 (p. 523)',
      },
      {
        label: 'Interrupt Load',
        shortLabel: '0 IRQ Polled',
        value: '0 IRQs/s (CQ Phase-Tag poll)',
        category: 'efficiency',
        benchmarkNote: 'Dedicated polling core trades CPU cycles for deterministic microsecond tail latency',
        sourceCitation: 'book-systems-perf-2e Ch. 5 Sec. 5.2.4 (p. 177); SPDK NVMe Driver Documentation',
      },
    ],
    summary:
      'Storage Performance Development Kit (SPDK) user-space polled-mode NVMe driver bypassing the OS kernel via VFIO/UIO to mmap BAR0 doorbells and poll CQs directly with zero syscalls or interrupts.',
    deepDetails:
      'Eliminates kernel context switches, syscall transitions, and interrupt latency by unbinding the NVMe PCIe function from nvme.ko and binding it to vfio-pci (IOMMU-protected) or UIO. SPDK allocates physically contiguous pinned hugepage buffers via spdk_dma_malloc(), programs IOMMU IOVA mappings through VFIO, mmaps PCIe BAR0 directly into user virtual memory to write SQyTDBL doorbells with standard pointer stores, and runs lockless per-core reactor polling loops that watch DDIO-warmed CQ Phase Tags.',
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'SPDK Reactor Lockless User-Space NVMe Queue Pair (qpair)',
      subtitle: 'Pinned Hugepage SQ/CQ + Direct VFIO-mmapped BAR0 Doorbell (Zero Syscall / Zero IRQ)',
      capacity: 8,
      circular: true,
      pointers: [
        { id: 'spdk-poll-head', label: 'Reactor Poll Head', index: 2, color: '#10B981' },
        { id: 'spdk-submit-tail', label: 'Batch Submit Tail', index: 5, color: '#0284C7' },
      ],
      slots: [
        { index: 0, id: 'spdk-slot-0', label: 'Polled OK', hex: 'P=1', state: 'completed', meta: 'Reactor0 reaped CQE (0 IRQs)' },
        { index: 1, id: 'spdk-slot-1', label: 'Polled OK', hex: 'P=1', state: 'completed', meta: 'Reactor0 zero-copy hugepage hit' },
        { index: 2, id: 'spdk-slot-2', label: 'In-Flight', hex: 'RD4K', state: 'active', meta: 'SQE submitted -> BAR0 SQ1TDBL' },
        { index: 3, id: 'spdk-slot-3', label: 'In-Flight', hex: 'WR4K', state: 'active', meta: 'Hugepage IOVA pinned via VFIO' },
        { index: 4, id: 'spdk-slot-4', label: 'Batched', hex: 'RD8K', state: 'queued', meta: 'Coalesced before next doorbell write' },
        { index: 5, id: 'spdk-slot-5', label: 'Free Slot', hex: '0x05', state: 'free', meta: 'Lockless per-core qpair slot' },
        { index: 6, id: 'spdk-slot-6', label: 'Free Slot', hex: '0x06', state: 'free', meta: 'Lockless per-core qpair slot' },
        { index: 7, id: 'spdk-slot-7', label: 'Free Slot', hex: '0x07', state: 'free', meta: 'Lockless per-core qpair slot' },
      ],
    },
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 3 Sec. 3.2.1 (Kernel Bypass), Ch. 5 Sec. 5.2.4 (Polling) & Ch. 10 Sec. 10.4.3',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'User-Mode Kernel Bypass (VFIO / UIO)',
            description:
              'Allows user-mode programs to access device BAR memory and DMA rings directly via VFIO/UIO, skipping syscalls and kernel I/O stack copies.',
          },
          {
            name: 'Polled-Mode Event Loop',
            description:
              'Trades dedicated CPU core polling cycles for deterministic microsecond tail latency without hardware interrupt overhead.',
          },
        ],
        notes:
          'VFIO is preferred over UIO because it enforces hardware IOMMU isolation for user-space DMA.',
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 5 Sec. 5.2.4 (p. 177), Ch. 10 Sec. 10.4.3 (p. 523)',
      },
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'SPDK NVMe User-Space Driver & Linux VFIO Driver API',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'vfio-pci BAR0 mmap & Hugepage DMA',
            description:
              'Maps NVMe BAR0 doorbell aperture into Ring-3 VA and pins hugepage DMA regions through VFIO_IOMMU_MAP_DMA.',
          },
        ],
        notes:
          'Unbinding nvme.ko hands exclusive queue ownership to SPDK lockless reactor threads.',
        sourceCitation:
          'SPDK NVMe Driver Documentation (spdk.io/doc/nvme.html); Linux Kernel Documentation, "VFIO - Virtual Function I/O" (docs.kernel.org/driver-api/vfio.html)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 5 Sec. 5.2.4 (p. 177), Ch. 10 Sec. 10.4.3 (p. 523); SPDK NVMe Driver Documentation',
  },
  {
    id: 'host-app-database-engine',
    name: 'Database / KV Storage Engine (O_DIRECT + fsync / WAL)',
    shortLabel: 'DB / KV Engine',
    category: 'software-layer',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-tier-application',
    zoneColor: '#0369A1',
    iconType: 'database',
    layerKind: 'software-plane',
    elevationTier: 2,
    physicalAnchorIds: ['host-tier-hardware'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Cache Control', value: 'Private Buffer Pool + O_DIRECT' },
      { label: 'Durability', value: 'Write-Ahead Log (WAL) + fsync(2)' },
      { label: 'Alignment', value: 'Block-Aligned Buffers (No Double Cache)' },
      { label: 'Crash Recovery', value: 'Atomic TxE Commit & Redo Replay' },
    ],
    metrics: [
      {
        label: 'Direct I/O',
        shortLabel: 'No Dbl-Cache',
        value: 'O_DIRECT zero OS double-caching',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: 'Bypasses Linux Page Cache so DBMS private buffer pool owns page replacement',
        sourceCitation: 'book-systems-perf-2e Ch. 8 Sec. 8.3.8 & 8.5.6 (pp. 366, 389)',
      },
      {
        label: 'WAL Durability',
        shortLabel: 'WAL fsync/FUA',
        value: 'fsync(2) / FUA synchronous commit',
        category: 'reliability',
        benchmarkNote: 'Eliminates 5–30 s Page Cache write-back lag for crash-consistent TxE redo logs',
        sourceCitation: 'book-ostep Ch. 39 Sec. 39.6 (pp. 463-464), Ch. 42 Sec. 42.3 (pp. 513-522)',
      },
    ],
    summary:
      'Transactional DBMS / LSM-tree KV engine managing its own user-space buffer pool with O_DIRECT to prevent double caching and fsync(2) / FUA barriers for Write-Ahead Log crash consistency.',
    deepDetails:
      'Databases manage tailored page replacement and transaction ordering inside their own user-space buffer cache. Opening data and WAL files with O_DIRECT bypasses the Linux unified Page Cache (preventing double caching and write-back memory bloat while retaining file-system extent mapping), and issuing grouped writes followed by fsync(2) forces dirty WAL records and metadata durably onto non-volatile storage before acknowledging transaction commits.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'Database Engine User-Space Buffer Pool & WAL Commit Grid',
      subtitle: 'Private 4 KiB/16 KiB DB pages bypassing OS Page Cache via O_DIRECT + fsync(2)',
      columns: 4,
      rows: 2,
      legend: [
        { state: 'wal-committed', label: 'WAL fsync Committed', color: '#10B981' },
        { state: 'wal-inflight', label: 'WAL O_DIRECT Flush', color: '#F59E0B' },
        { state: 'buf-clean', label: 'Buffer Pool Clean', color: '#3B82F6' },
        { state: 'buf-dirty', label: 'Buffer Pool Dirty', color: '#8B5CF6' },
      ],
      cells: [
        { id: 'db-cell-0-0', row: 0, col: 0, label: 'WAL#90', hex: 'TxE', state: 'wal-committed', tooltip: 'WAL segment 90 durable via fsync(2) + NVMe Flush' },
        { id: 'db-cell-0-1', row: 0, col: 1, label: 'WAL#91', hex: 'SYNC', state: 'wal-inflight', tooltip: 'WAL segment 91 flushing via O_DIRECT + fsync(2)' },
        { id: 'db-cell-0-2', row: 0, col: 2, label: 'BTree0', hex: '0x10', state: 'buf-clean', tooltip: 'User-space B-Tree leaf page (cached in DB pool only)' },
        { id: 'db-cell-0-3', row: 0, col: 3, label: 'BTree1', hex: '0x11', state: 'buf-dirty', tooltip: 'Dirty DB page awaiting background checkpoint flush' },
        { id: 'db-cell-1-0', row: 1, col: 0, label: 'SST_L0', hex: 'LSM', state: 'buf-dirty', tooltip: 'LSM MemTable flushing sorted SSTable via O_DIRECT' },
        { id: 'db-cell-1-1', row: 1, col: 1, label: 'SST_L1', hex: 'LSM', state: 'buf-clean', tooltip: 'Compacted SSTable block cached in user pool' },
        { id: 'db-cell-1-2', row: 1, col: 2, label: 'CHKPT', hex: 'META', state: 'wal-committed', tooltip: 'Last crash-consistent checkpoint marker on disk' },
        { id: 'db-cell-1-3', row: 1, col: 3, label: 'DIR_FS', hex: 'SYNC', state: 'wal-committed', tooltip: 'Parent directory fsync(2) after atomic rename()' },
      ],
    },
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 8 Sec. 8.3.7 (Synchronous Writes), Sec. 8.3.8 (Direct I/O) & Sec. 8.5.6 (Cache Tuning)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'O_DIRECT (open(2))',
            description:
              'Bypasses file system Page Cache read caching and write buffering to avoid double caching against the DBMS buffer pool; requires block-aligned I/O.',
          },
          {
            name: 'fsync(2)',
            description:
              'Groups asynchronous writes and synchronously commits dirty file data and metadata at transaction checkpoints.',
          },
        ],
        notes:
          'O_DIRECT alone does not guarantee on-media persistence until paired with fsync(2) or O_SYNC/FUA.',
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Table 3.2 (p. 108), Ch. 8 Sec. 8.3.7-8.3.8 (pp. 365-366), Sec. 8.5.6 (p. 389)',
      },
      {
        specName: 'Operating Systems: Three Easy Pieces (OSTEP)',
        sectionRef: 'Chapter 39 Sec. 39.6-39.7, Chapter 40 Sec. 40.7 & Chapter 42 Sec. 42.3 (WAL / Journaling)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Write-Ahead Logging (TxB / Data / TxE) & fsync()',
            description:
              'Forces dirty WAL records and parent directory metadata durably to disk before checkpointing to enable crash-consistent redo recovery.',
          },
        ],
        notes:
          'Databases combine O_DIRECT with fsync(2) to achieve deterministic durability without Page Cache write-back lag (typically 5-30s).',
        sourceCitation:
          'book-ostep Ch. 39 Sec. 39.6-39.7 (pp. 463-464), Ch. 40 Sec. 40.7 (p. 490), Ch. 42 Sec. 42.3 (pp. 513-522)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 8 Sec. 8.3.7-8.3.8 & 8.5.6 (pp. 365-366, 389); book-ostep Ch. 39 Sec. 39.6 (pp. 463-464), Ch. 42 Sec. 42.3 (pp. 513-522)',
  },
  {
    id: 'host-os-kernel',
    name: 'OS Kernel Storage, VFIO, DMA & IRQ Tier',
    shortLabel: 'Storage & Drivers (Ring 0)',
    category: 'kernel-tier',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'host-system',
    zoneColor: '#0284C7',
    iconType: 'kernel',
    layoutTier: 3,
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-tier-hardware'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Storage Stack', value: 'VFS -> blk-mq -> nvme.ko' },
      { label: 'Device Isolation', value: 'VFIO / iommufd IOMMU Groups' },
      { label: 'DMA Subsystem', value: 'DMA-API (dma_map_sg) & P2PDMA' },
      { label: 'Interrupt Model', value: 'SMP IRQ Affinity & Posted IRQs' },
    ],
    metrics: [
      {
        label: 'HW Queue Map',
        shortLabel: '1:1 Core→SQ',
        value: '1:1 Core → hctx → NVMe SQ/CQ',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: 'Lockless per-CPU blk-mq submission queues aligned 1:1 with NVMe queue pairs',
        sourceCitation: 'book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489)',
      },
      {
        label: 'Syscall Cost',
        shortLabel: '8–15 µs POSIX',
        value: '~8–15 µs POSIX vs batched io_uring',
        category: 'latency',
        highlight: true,
        benchmarkNote: 'Per-I/O Ring-3→Ring-0 syscall + IRQ overhead amortized via io_uring batching or iopoll',
        sourceCitation: 'book-systems-perf-2e Ch. 3 Sec. 3.3 (p. 158), Ch. 5 Sec. 5.2.6 (pp. 217-220)',
      },
    ],
    summary:
      'Linux kernel tier integrating VFS/Page Cache, blk-mq multi-queue block layer, NVMe PCIe driver, VFIO passthrough framework, DMA mapping / IOMMU domains, and IRQ/MSI-X affinity + posted interrupts.',
    deepDetails:
      'Encapsulates privileged Ring-0 kernel device control, virtual memory and filesystem-to-block abstraction, VFIO/iommufd secure device passthrough to VMs and SPDK user-space drivers, bus-agnostic DMA-API scatterlist IOVA programming into hardware IOMMU domains, and per-core MSI-X IRQ affinity plus KVM APICv/AVIC posted-interrupt coordination.',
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
    layerKind: 'software-plane',
    physicalAnchorIds: ['host-cpu-core', 'host-dram-memory'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Cache Granularity', value: '4 KiB Page Frames (xarray)' },
      { label: 'Direct Bypass', value: 'O_DIRECT (Extent-Mapped)' },
      { label: 'Persistence Sync', value: 'fsync(2) / O_SYNC / FUA' },
      { label: 'Writeback Policy', value: 'Dirty Ratio / Background Flush' },
    ],
    metrics: [
      {
        label: 'Cache Frame',
        shortLabel: '4 KiB Frames',
        value: '4 KiB unified page granularity',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'Unified Linux Page Cache caches file data in 4 KiB frames unless bypassed by O_DIRECT',
        sourceCitation: 'book-systems-perf-2e Ch. 3 Sec. 3.2.13 (p. 149), Ch. 8 Sec. 8.3.8 (p. 406)',
      },
      {
        label: 'Writeback Window',
        shortLabel: '5–30s DirtyWB',
        value: '5–30 s deferred vs fsync(2) sync',
        category: 'latency',
        benchmarkNote: 'Dirty buffered pages flush asynchronously unless committed via fsync(2) / O_SYNC',
        sourceCitation: 'book-ostep Ch. 40 Sec. 40.7 (p. 490); book-systems-perf-2e Ch. 8 Sec. 8.3.7 (p. 365)',
      },
    ],
    summary:
      'Virtual File System, inode/extent/journal metadata, and unified Page Cache bypassed by O_DIRECT and GPUDirect Storage.',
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
    layerKind: 'software-plane',
    physicalAnchorIds: ['host-cpu-core', 'host-dram-memory'],
    visualArchetype: 'queue-ring',
    specs: [
      { label: 'Staging Queues', value: 'Per-CPU Lockless ctx' },
      { label: 'Hardware Queues', value: '1:1 hctx <-> NVMe I/O SQ' },
      { label: 'Tag Allocation', value: 'sbitmap Hardware Tag Ring' },
      { label: 'I/O Schedulers', value: 'none / kyber / mq-deadline' },
    ],
    metrics: [
      {
        label: 'HW Queue Map',
        shortLabel: '1:1 Core→SQ',
        value: '1:1 Core → hctx → NVMe SQ/CQ',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: 'Per-CPU lockless staging eliminates single request_queue spinlock contention',
        sourceCitation: 'book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489)',
      },
      {
        label: 'Syscall Cost',
        shortLabel: '8–15 µs POSIX',
        value: '~8–15 µs POSIX vs batched io_uring',
        category: 'latency',
        highlight: true,
        benchmarkNote: 'With scheduler=none, blk-mq dispatches directly to nvme.ko scaling to multi-million IOPS',
        sourceCitation: 'book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489)',
      },
    ],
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
    layerKind: 'software-plane',
    physicalAnchorIds: ['host-cpu-core', 'host-root-complex'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'SQE / CQE Format', value: '64B Command / 16B CQE' },
      { label: 'DMA Descriptors', value: 'PRP1/PRP2 Lists & 16B SGLs' },
      { label: 'Doorbell Aperture', value: 'BAR0 + 1000h (4B Stride)' },
      { label: 'P2P DMA Support', value: 'PCI P2PDMA & GPU BAR1 SGL' },
    ],
    metrics: [
      {
        label: 'SQE / CQE',
        shortLabel: '64B SQE/16B CQ',
        value: '64 B SQE / 16 B CQE',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: 'Common Command Format fits one 64B CPU cache line; 4 CQEs pack per 64B cache line',
        sourceCitation: 'NVM Express Base Specification, Revision 2.4, Sec. 4.1.1 & 4.2.1 (pp. 165-171)',
      },
      {
        label: 'Doorbell Write',
        shortLabel: '4B BAR0 DB',
        value: '4 B uncacheable MMIO (DSTRD=0)',
        category: 'latency',
        benchmarkNote: 'Single posted MWr32 to BAR0+1000h triggers controller SQE fetch (or Shadow Doorbell elision)',
        sourceCitation: 'NVMe over PCIe Transport Specification, Rev 1.4, Sec. 3.1.2 (pp. 9-11)',
      },
    ],
    summary:
      'Builds 64B SQEs, PRP/SGL descriptor chains (Host DRAM or GPU BAR1 P2P), writes SQ tail / Shadow Doorbells, and handles MSI-X IRQs or iopoll.',
    deepDetails:
      'The host NVMe PCIe driver (nvme.ko) translates blk-mq tagged requests and GPUDirect Storage P2P requests into 64-byte NVMe Submission Queue Entries (SQEs) in host DRAM, constructs Physical Region Page (PRP1/PRP2 + PRP Lists) or Scatter Gather List (SGL) DMA descriptors targeting either Host DRAM IOVAs or GPU BAR1 PCIe physical addresses, rings SQyTDBL (or updates Shadow Doorbell/EventIdx), and harvests 16-byte CQEs via MSI-X IRQ handlers or polling before advancing CQyHDBL.',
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
            { label: 'SGLs MPTR Addr', value: '01b', hex: '0x1', notes: 'Contiguous metadata / P2P SGL' },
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
            name: 'PRP Entry & SGL Data Block',
            bits: '63:00',
            size: '8B PRP / 16B SGL',
            description:
              'Page Base Address + Offset (PRPs) or arbitrary 64-bit PCIe DMA address + 32-bit length (SGL Type 0h).',
          },
        ],
        notes:
          'Host writes SQyTDBL at BAR0+1000h+(2y*(4<<CAP.DSTRD)) after placing SQEs in DRAM.',
        sourceCitation:
          'nvme-base-2.4 Sec. 4.1.1 Fig. 92-93 (pp. 165-167), Sec. 4.3.1-4.3.2 (pp. 184-189); nvme-pcie-transport Sec. 3.1.2 & Annex A (pp. 9-10, 47-48)',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 4.1.1 (pp. 165-167), Sec. 4.3 (pp. 184-189); nvme-pcie-transport Annex A (pp. 47-48)',
  },
  {
    id: 'host-kernel-vfio',
    name: 'Linux VFIO / iommufd Device Passthrough Framework',
    shortLabel: 'Kernel VFIO',
    category: 'kernel-subsystem',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'host-os-kernel',
    zoneColor: '#0369A1',
    iconType: 'kernel',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-iommu'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Isolation Unit', value: 'IOMMU Group (/dev/vfio/<grp>)' },
      { label: 'Address Space', value: 'VFIO Container / iommufd (/dev/iommu)' },
      { label: 'DMA Pinning', value: 'VFIO_IOMMU_MAP_DMA -> Stage-2 PTE' },
      { label: 'Direct Exposure', value: 'BAR0/BAR1 mmap + IRQ eventfd/irqfd' },
    ],
    summary:
      'IOMMU-enforced Linux kernel driver framework (vfio-pci / iommufd) exposing direct PCIe BAR MMIO, interrupts, and safe DMA remapping to unprivileged user-space drivers (SPDK) and VMMs (QEMU/KVM).',
    deepDetails:
      'Groups physical and SR-IOV Virtual Function PCIe devices into minimal hardware-isolatable IOMMU groups (/dev/vfio/$GROUP_ID) bound to a VFIO container (/dev/vfio/vfio) or modern unified iommufd (/dev/iommu). When QEMU or SPDK invokes VFIO_IOMMU_MAP_DMA, VFIO pins the target host physical pages and programs hardware IOMMU translation tables so directly assigned NVMe VFs, GPUs, or user-space polled devices can DMA safely into guest GPA or hugepage IOVA regions while exposing direct BAR mmap apertures and eventfd/irqfd MSI-X routing.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'VFIO IOMMU Groups, Containers & DMA Map Bindings',
      subtitle: 'vfio-pci / iommufd secure device assignment to VMs and SPDK user space',
      sourceColumnLabel: 'IOMMU Group / Device BDF',
      targetColumnLabel: 'VFIO Container / Tenant',
      metaColumnLabel: 'DMA Map & BAR Exposure',
      entries: [
        {
          id: 'vfio-bind-nvme-vf1',
          sourceKey: 'Group 14 · NVMe VF1 (03:00.1)',
          sourceHex: 'vfio-pci',
          targetValue: 'VM-A Container (iommufd #1)',
          targetHex: 'GPA->HPA',
          meta: 'VFIO_IOMMU_MAP_DMA pinned; VF BAR0 mmap',
          status: 'valid',
        },
        {
          id: 'vfio-bind-gpu-pf',
          sourceKey: 'Group 21 · GPU PF0 (05:00.0)',
          sourceHex: 'vfio-pci',
          targetValue: 'VM-B 1:1 GPU Container',
          targetHex: 'BAR1 256G',
          meta: 'Full PF0 passthrough + GDS P2P enabled',
          status: 'valid',
        },
        {
          id: 'vfio-bind-amd-vf',
          sourceKey: 'Group 24 · AMD GPU VF0 (06:02.0)',
          sourceHex: 'vfio-pci',
          targetValue: 'VM-C Container (iommufd #3)',
          targetHex: 'SR-IOV VF',
          meta: 'MxGPU VF isolated domain + VF FLR ready',
          status: 'valid',
        },
        {
          id: 'vfio-bind-spdk-pf',
          sourceKey: 'Group 18 · NVMe PF1 (04:00.0)',
          sourceHex: 'vfio-pci',
          targetValue: 'SPDK Reactor Process (Ring 3)',
          targetHex: 'Hugepage',
          meta: 'User-space BAR0 mmap; zero kernel I/O path',
          status: 'hit',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'VFIO - Virtual Function I/O (Documentation/driver-api/vfio.rst) & iommufd',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'IOMMU Group & Container (/dev/vfio/vfio, /dev/iommu)',
            description:
              'All devices in an IOMMU group bind together to VFIO; VFIO_GROUP_SET_CONTAINER attaches groups to a shared IOMMU address space.',
          },
          {
            name: 'VFIO_IOMMU_MAP_DMA / VFIO_IOMMU_UNMAP_DMA',
            description:
              'Pins user/guest RAM pages and programs hardware IOMMU tables to constrain device DMA strictly to authorized GPA/IOVA windows.',
          },
        ],
        notes:
          'Modern Linux kernels consolidate nested translation and PASID management into /dev/iommu (iommufd) while retaining VFIO Type1 compatibility.',
        sourceCitation:
          'Linux Kernel Documentation, "VFIO - Virtual Function I/O" (docs.kernel.org/driver-api/vfio.html); book-systems-perf-2e Ch. 10 Sec. 10.4.3 (p. 523), Ch. 11 Sec. 11.2.2 (p. 594)',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "VFIO - Virtual Function I/O" (docs.kernel.org/driver-api/vfio.html); book-systems-perf-2e Ch. 10 Sec. 10.4.3 (p. 523), Ch. 11 Sec. 11.2.2 (p. 594)',
  },
  {
    id: 'host-kernel-dma-api-iommu',
    name: 'Kernel DMA Mapping API & IOMMU Domain Driver',
    shortLabel: 'DMA-API & IOMMU Drv',
    category: 'kernel-subsystem',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'host-os-kernel',
    zoneColor: '#0D9488',
    iconType: 'kernel',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-iommu'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Core Interface', value: 'dma_map_sg() / dma_alloc_coherent()' },
      { label: 'Domain Types', value: 'IOMMU_DOMAIN_DMA / IDENTITY / UNMANAGED' },
      { label: 'Coherency', value: 'Hardware-Coherent PCIe + IOTLB Sync' },
      { label: 'P2P Support', value: 'pci_p2pdma_map_sg() BAR1 Mapping' },
    ],
    summary:
      'Linux kernel DMA mapping subsystem (<linux/dma-mapping.h>) and IOMMU driver core managing per-device iommu_domain isolation, scatter-gather IOVA allocation, and IOTLB invalidation.',
    deepDetails:
      'Provides a bus-agnostic DMA mapping layer between kernel drivers (nvme.ko, nvidia-fs) and hardware IOMMUs (Intel VT-d / AMD-Vi). Calling dma_map_sg() maps discontiguous physical bio scatterlists into contiguous I/O Virtual Address (IOVA) ranges inside the device struct iommu_domain, updates hardware I/O page tables, and flushes IOTLB/ATS caches on dma_unmap_sg(). Supports DMA domains for host drivers, UNMANAGED domains for VFIO/VM Stage-2 GPA mappings, and pci_p2pdma mappings for NVMe-to-GPU BAR1 transfers.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Kernel struct iommu_domain & dma_map_sg() Allocation Table',
      subtitle: 'Per-BDF IOMMU driver domains coordinating IOVA ranges and IOTLB invalidations',
      sourceColumnLabel: 'Domain / Kernel Caller',
      targetColumnLabel: 'Allocated IOVA Range',
      metaColumnLabel: 'Domain Type & Sync State',
      entries: [
        {
          id: 'dma-dom-nvme-pf0',
          sourceKey: 'IOMMU_DOMAIN_DMA · nvme.ko (03:00.0)',
          sourceHex: 'dma_map_sg',
          targetValue: 'IOVA 0xFFFF_0000..0xFFFF_FFFF',
          targetHex: '4K/2M',
          meta: 'Host kernel SQ/CQ & scatterlist bio mapped',
          status: 'valid',
        },
        {
          id: 'dma-dom-vfio-vm',
          sourceKey: 'IOMMU_DOMAIN_UNMANAGED · vfio (03:00.1)',
          sourceHex: 'Stage-2',
          targetValue: 'GPA 0x0000_0000..0x3_FFFF_FFFF',
          targetHex: 'Guest RAM',
          meta: 'Delegated to VFIO/iommufd for VM-A NVMe VF',
          status: 'valid',
        },
        {
          id: 'dma-dom-p2pdma',
          sourceKey: 'pci_p2pdma · nvidia-fs (05:00.0)',
          sourceHex: 'BAR1 P2P',
          targetValue: 'BusAddr 0x200_4000_0000',
          targetHex: 'GDS SGL',
          meta: 'Direct NVMe->GPU BAR1 P2P mapping',
          status: 'hit',
        },
        {
          id: 'dma-dom-unmap',
          sourceKey: 'dma_unmap_sg() · IOTLB Flush',
          sourceHex: 'INV_IOTLB',
          targetValue: 'IOVA 0xFFFE_8000 (Released)',
          targetHex: 'ATS Inval',
          meta: 'Strict IOTLB + ATS ATC invalidation sync',
          status: 'invalidated',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'Dynamic DMA Mapping Guide (Documentation/core-api/dma-api.html) & IOMMU Core',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'dma_map_sg() & struct iommu_domain',
            description:
              'Maps discontiguous scatterlist buffers into contiguous per-device IOVA space backed by hardware IOMMU page tables for DMA isolation.',
          },
        ],
        notes:
          'Separates DMA address programming from device drivers and enforces strict per-BDF isolation on unmap.',
        sourceCitation:
          'Linux Kernel Documentation, "Dynamic DMA Mapping Guide" (docs.kernel.org/core-api/dma-api.html); pcie-base-6.0 Sec. 10.1 (p. 1469)',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "Dynamic DMA Mapping Guide" (docs.kernel.org/core-api/dma-api.html); pcie-base-6.0 Sec. 10.1 (p. 1469)',
  },
  {
    id: 'host-kernel-irq-msix',
    name: 'Kernel IRQ Subsystem, SMP Affinity & Posted Interrupts',
    shortLabel: 'IRQ & Posted MSI-X',
    category: 'kernel-subsystem',
    planeTags: ['control-admin'],
    parentId: 'host-os-kernel',
    zoneColor: '#0891B2',
    iconType: 'radio',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['rc-msix-router'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'SMP Binding', value: '/proc/irq/<N>/smp_affinity (1:1 CQ)' },
      { label: 'VM Direct IRQ', value: 'irq_set_vcpu_affinity() -> APICv/AVIC' },
      { label: 'Bypass Mode', value: 'Posted Interrupt Descriptor (No Exit)' },
      { label: 'Coalescing', value: 'NVMe Feature 09h + NAPI / iopoll' },
    ],
    summary:
      'Linux generic IRQ layer managing per-CQ MSI-X vector allocation, SMP core affinity, irqbalance coordination, and KVM APICv/AVIC Posted Interrupts delivering VF completions straight to running vCPUs.',
    deepDetails:
      'Allocates per-queue MSI-X interrupt vectors via pci_alloc_irq_vectors() and aligns each NVMe Completion Queue interrupt with the submitting CPU core (/proc/irq/<N>/smp_affinity) to avoid cross-core cache bouncing and application affinity conflicts. For VFIO-assigned NVMe/GPU Virtual Functions, invokes irq_set_vcpu_affinity() to update the hardware IOMMU Interrupt Remapping Table Entry (IRTE) with a Posted Interrupt Descriptor (PID), allowing Intel APICv / AMD AVIC hardware to inject MSI-X notifications directly into a running guest vCPU without triggering a host VM-exit.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Kernel MSI-X Vector Affinity & KVM Posted Interrupt Table',
      subtitle: 'Host SMP IRQ affinity + VFIO/KVM APICv/AVIC direct vCPU posted-interrupt routing',
      sourceColumnLabel: 'IRQ Vector / Source Device',
      targetColumnLabel: 'Target CPU / vCPU (PID)',
      metaColumnLabel: 'Delivery Mode & Status',
      entries: [
        {
          id: 'irq-vec-host-cq1',
          sourceKey: 'IRQ 128 · NVMe PF0 CQ1',
          sourceHex: 'Vec 0x32',
          targetValue: 'Host Core 1 (smp_affinity=0x2)',
          targetHex: 'LAPIC 0x01',
          meta: 'Host nvme_irq() — 1:1 core-affine CQE reap',
          status: 'hit',
        },
        {
          id: 'irq-vec-vm-vf1',
          sourceKey: 'IRQ 142 · NVMe VF1 CQ1',
          sourceHex: 'Posted IRQ',
          targetValue: 'VM-A vCPU 2 (PID 0x8F4000)',
          targetHex: 'APICv/AVIC',
          meta: 'irq_set_vcpu_affinity() — zero VM-exit delivery',
          status: 'valid',
        },
        {
          id: 'irq-vec-virtio-irqfd',
          sourceKey: 'KVM irqfd · vhost-blk',
          sourceHex: 'eventfd',
          targetValue: 'VM-A vCPU 0 (vAPIC Vec 0x44)',
          targetHex: 'Virtual IRQ',
          meta: 'Synthetic guest MSI-X injected via KVM irqfd',
          status: 'valid',
        },
        {
          id: 'irq-vec-gpu-vf',
          sourceKey: 'IRQ 156 · GPU VF0 Copy Done',
          sourceHex: 'Posted IRQ',
          targetValue: 'VM-C vCPU 4 (PID 0x912000)',
          targetHex: 'APICv/AVIC',
          meta: 'Direct posted completion to running GPU tenant',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 5 Sec. 5.2.7 (Processor Binding), Ch. 10 Sec. 10.4.3 & Ch. 11 Sec. 11.2.2',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'IRQ CPU Affinity & Coalescing',
            description:
              'Binds hardware interrupt lines to specific CPUs (via irqbalance or explicit affinity) aligned with worker threads to preserve cache locality.',
          },
        ],
        notes:
          'Misaligned application CPU binding vs device IRQ affinity increases cross-core cache invalidations and tail latency.',
        sourceCitation:
          'book-systems-perf-2e Ch. 5 Sec. 5.2.7 (pp. 181-182), Ch. 10 Sec. 10.4.3 (pp. 522-524), Ch. 11 Sec. 11.2.2 (pp. 592-594)',
      },
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'SMP IRQ Affinity & KVM APICv / AVIC Posted Interrupts',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'irq_set_vcpu_affinity() & Posted Interrupt Descriptor',
            description:
              'Updates IOMMU Interrupt Remapping to write directly to a vCPU Posted Interrupt Descriptor and ring a notification vector without VM-exit.',
          },
        ],
        notes:
          'Essential for achieving bare-metal interrupt latency on SR-IOV NVMe and GPU Virtual Functions.',
        sourceCitation:
          'Linux Kernel Documentation, "SMP IRQ Affinity & KVM APICv/AVIC Posted Interrupts" (docs.kernel.org); nvme-pcie-transport Sec. 3.5.1.1 (p. 15)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 5 Sec. 5.2.7 (pp. 181-182), Ch. 10 Sec. 10.4.3 (pp. 522-524); Linux Kernel Documentation, "SMP IRQ Affinity & KVM APICv"',
  },
  {
    id: 'host-tier-hardware',
    name: 'Physical Silicon & Server Motherboard',
    shortLabel: 'Server Motherboard',
    category: 'hardware-tier',
    planeTags: ['in-band-data', 'control-admin', 'oob-management', 'security-crypto'],
    parentId: 'host-system',
    zoneColor: '#4F46E5',
    iconType: 'circuit-board',
    layoutTier: 4,
    layerKind: 'physical-chassis',
    elevationTier: 0,
    visualArchetype: 'cpu-socket',
    specs: [
      { label: 'CPU Silicon', value: 'xPU Cores · LLC/DDIO · VMX/EPT · DDR5' },
      { label: 'GPU Silicon', value: 'SMs · MIG Slice Array · HBM3e · GDS BAR1' },
      { label: 'I/O Silicon', value: 'PCIe 6.0 RC · Stage-2 IOMMU · IRTE' },
      { label: 'Management', value: 'Autonomous BMC (eSPI / SMBus / VDM)' },
    ],
    summary:
      'Ground-floor physical silicon chassis integrating the Host CPU/xPU Socket Complex (with VMX/EPT hardware virtualization), AI GPU & HBM3e Complex (with MIG hardware slice array), PCIe 6.0 Root Complex (with IOMMU Stage-2 tables), and out-of-band BMC.',
    deepDetails:
      'Physical board and silicon substrate beneath the OS Kernel, Virtualization, and Application tiers. Houses hardware acceleration for multi-tenant execution: CPU VMX root/non-root modes and EPT/NPT two-dimensional paging, GPU GPC/L2/HBM3e hardware partitioning slices, PCIe 6.0 Root Ports with ACS P2P control, IOMMU Stage-2 GPA/IOVA translation tables, IRTE posted-interrupt remapping, and an autonomous Baseboard Management Controller on standby power.',
    specOverlays: [
      {
        specName: 'Operating Systems: Three Easy Pieces (OSTEP)',
        sectionRef: 'Chapter 36, Section 36.1 (System Architecture)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Coherent Memory Fabric & PCIe I/O Hierarchy',
            description:
              'Physical separation between short, coherent CPU-DDR5 interconnects and split-transaction PCIe 6.0 storage/GPU links.',
          },
        ],
        notes:
          'Hardware virtualization extensions (VMX/EPT, IOMMU Stage-2, SR-IOV, GPU MIG) allow virtual tenants to execute directly on this silicon.',
        sourceCitation:
          'book-ostep Ch. 36 Sec. 36.1 (pp. 410-411); book-pcie-tech Ch. 2 (pp. 106-111); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 592-594)',
      },
    ],
    sourceCitation:
      'book-ostep Ch. 36 Sec. 36.1 (pp. 410-411); book-pcie-tech Ch. 2 (pp. 106-111); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 592-594)',
  },
  {
    id: 'host-cpu-complex',
    name: 'Host CPU / xPU Socket Complex',
    shortLabel: 'CPU Complex',
    category: 'compute-hardware',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-tier-hardware',
    zoneColor: '#6366F1',
    iconType: 'cpu',
    layerKind: 'physical-chassis',
    elevationTier: 0,
    visualArchetype: 'cpu-socket',
    specs: [
      { label: 'On-Die Mesh / UPI', value: '2D Coherent Mesh · 512 GB/s' },
      { label: 'Cache Hierarchy', value: 'L1d 48KB · L2 2MB · LLC 128MB' },
      { label: 'Memory Channels', value: '8-Ch DDR5-6400 (409.6 GB/s)' },
      { label: 'Direct Cache I/O', value: 'DDIO / DCA + PCIe TPH ST' },
    ],
    summary:
      'Server CPU socket complex integrating out-of-order cores, MMU/TLBs, MESIF/MOESI shared LLC coherency directory with DDIO, and 8-channel DDR5-6400 IMC.',
    deepDetails:
      'Connects superscalar execution cores, multi-level TLBs, distributed shared last-level cache (LLC) slices with directory-based coherence (MESIF/MOESI), and integrated DDR5-6400 memory controllers over a 512 GB/s 2D coherent mesh. Coordinates hardware cache snooping and Data Direct I/O (DDIO / PCIe TPH Steering Tag) cache-way allocation when PCIe 6.0 DMA writes/reads traverse the Root Complex.',
    specOverlays: [
      {
        specName: "Computer Systems: A Programmer's Perspective, 3rd Ed.",
        sectionRef: 'Chapter 9, Section 9.7 (Figure 9.21 Core i7 Memory System)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Shared L3 Cache & Integrated Memory Controller',
            description:
              '16-way set-associative 64B-line shared LLC and integrated DDR memory controller bridging cores and high-speed I/O bridge.',
          },
        ],
        notes:
          'All L1, L2, and L3 caches are physically addressed with 64-byte cache blocks.',
        sourceCitation: 'book-csapp-3e Ch. 9 Sec. 9.7 Fig. 9.21 (p. 862)',
      },
    ],
    sourceCitation:
      'book-csapp-3e Ch. 9 Sec. 9.7 Fig. 9.21 (p. 862); book-hennessy-patterson-5e Ch. 5 Sec. 5.1-5.4 (pp. 355-385)',
  },
  {
    id: 'host-cpu-core',
    name: 'CPU Core, Private L1/L2 Cache & Store Buffer',
    shortLabel: 'CPU Core & SB',
    category: 'processor-unit',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-cpu-complex',
    zoneColor: '#818CF8',
    iconType: 'microchip',
    visualArchetype: 'cpu-socket',
    specs: [
      { label: 'Execution Engine', value: 'Out-of-Order Superscalar + AVX' },
      { label: 'Private Caches', value: 'L1i 32KB · L1d 48KB · L2 2MiB' },
      { label: 'Store Buffer', value: 'FIFO Write-Buffer (wmb Drain)' },
      { label: 'Interrupt Target', value: 'Local x2APIC Vector ISR' },
    ],
    metrics: [
      {
        label: 'Cache Line',
        shortLabel: '64B = 1 SQE',
        value: '64 B (= 1 SQE / 4 CQEs)',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: 'All L1/L2/L3 cache blocks are 64 B; wmb/sfence drains Store Buffer before BAR0 doorbell',
        sourceCitation: 'book-csapp-3e Ch. 9 Sec. 9.7 (p. 862); book-hennessy-patterson-5e Ch. 3 (pp. 202-204)',
      },
      {
        label: 'Private L2',
        shortLabel: '2 MiB L2/Core',
        value: '32 KiB L1i · 48 KiB L1d · 2 MiB L2',
        category: 'capacity',
        benchmarkNote: 'Coherent per-core hierarchy holding hot SQ/CQ pointers and nvme.ko descriptors',
        sourceCitation: 'book-hennessy-patterson-5e Ch. 5 Sec. 5.2 (pp. 381-382)',
      },
    ],
    summary:
      'Execution pipeline, FIFO store buffer, Local x2APIC, and coherent L1/L2 cache hierarchy interacting with LLC and PCIe DMA.',
    deepDetails:
      'Stores buffer effective addresses and values in the per-core Store Buffer before committing to the L1 data cache and draining toward L2/LLC. Memory barriers (wmb/sfence) drain SQE/PRP descriptor writes ahead of uncacheable MMIO doorbells, while x2APIC vector delivery wakes per-core completion ISRs to harvest DDIO-warmed CQEs.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'CPU Store Buffer & Core Cache 64B Lines',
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
    id: 'host-cpu-cache-llc',
    name: 'L1/L2 Cache & Shared LLC Coherency Directory (MESIF/MOESI & DDIO)',
    shortLabel: 'LLC & Directory',
    category: 'cache-hierarchy',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-cpu-complex',
    zoneColor: '#6366F1',
    iconType: 'grid-3x3',
    visualArchetype: 'cpu-socket',
    specs: [
      { label: 'LLC Capacity', value: '128 MiB 16-Way (64B Lines)' },
      { label: 'Directory Protocol', value: 'MESIF / MOESI Sharer Vector' },
      { label: 'DDIO / DCA Ways', value: '2 Ways + PCIe TPH Steering' },
      { label: 'Mesh Bandwidth', value: '512 GB/s Non-Blocking Ring/2D' },
    ],
    metrics: [
      {
        label: 'Cache Line',
        shortLabel: '64B Line/DDIO',
        value: '64 B = 1 SQE / 4 CQEs (2 DDIO ways)',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: 'PCIe TPH (PH=10b DWHR) + DDIO lands inbound CQEs directly in LLC without DDR5 hop',
        sourceCitation: 'pcie-base-6.0 Sec. 6.17 (pp. 778-780); book-csapp-3e Ch. 9 Sec. 9.7 (p. 862)',
      },
      {
        label: 'Mesh Bandwidth',
        shortLabel: '512 GB/s Mesh',
        value: '512 GB/s coherent ring/mesh',
        category: 'throughput',
        highlight: true,
        benchmarkNote: 'Distributed MESIF/MOESI directory slices eliminate broadcast snoop bottlenecks',
        sourceCitation: 'book-hennessy-patterson-5e Ch. 5 Sec. 5.4 (pp. 378-385)',
      },
    ],
    summary:
      'Distributed shared Last-Level Cache (LLC) slices with MESIF/MOESI directory bit-vectors and PCIe DDIO/DCA direct cache-way injection.',
    deepDetails:
      'Eliminates broadcast snooping bottlenecks across high-core-count sockets by tracking per-64B-line sharer bit-vectors and exclusive/forward/owned states in distributed LLC slice directories. Implements Data Direct I/O (DDIO / Direct Cache Access) paired with PCIe 6.0 TLP Processing Hints (TPH PH=10b DWHR and 16-bit Steering Tags), allocating up to 2 associative LLC ways for inbound PCIe DMA writes (such as 16B NVMe CQEs and hot 4 KiB descriptors) so target CPU cores consume completions with zero DDR5 round-trip latency.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: '16-Way Shared LLC Slice, Coherency Directory & PCIe DDIO Ways',
      subtitle: 'Way [0..1] DDIO / TPH I/O Allocation · Way [2..15] MESIF/MOESI Core Sharer Directory',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'ddio-alloc', label: 'DDIO / TPH Way', color: '#06B6D4' },
        { state: 'modified', label: 'Modified (M)', color: '#F59E0B' },
        { state: 'forward-owned', label: 'Forward / Owned (F/O)', color: '#10B981' },
        { state: 'shared', label: 'Shared (S)', color: '#3B82F6' },
        { state: 'invalid', label: 'Invalid (I)', color: '#64748B' },
      ],
      cells: [
        { id: 'llc-dir-way-0-0', row: 0, col: 0, label: 'W0 DDIO', hex: 'CQE1', state: 'ddio-alloc', tooltip: 'Way 0 (DDIO/TPH ST=0x01): Inbound 16B NVMe CQE allocated directly in LLC' },
        { id: 'llc-dir-way-0-1', row: 0, col: 1, label: 'W1 DDIO', hex: 'META', state: 'ddio-alloc', tooltip: 'Way 1 (DDIO/TPH): Hot PCIe DMA descriptor cache line' },
        { id: 'llc-dir-way-0-2', row: 0, col: 2, label: 'W2 [M]', hex: 'SQE1', state: 'modified', tooltip: 'Way 2: Dirty 64B SQE owned by Core 1 [Dir=0x0002]' },
        { id: 'llc-dir-way-0-3', row: 0, col: 3, label: 'W3 [F]', hex: 'PRPL', state: 'forward-owned', tooltip: 'Way 3: MESIF Forward responder for clean shared PRP List [Dir=0x0006]' },
        { id: 'llc-dir-way-1-0', row: 1, col: 0, label: 'W4 [S]', hex: 'BUF0', state: 'shared', tooltip: 'Way 4: Clean shared user buffer line [Dir=0x0003]' },
        { id: 'llc-dir-way-1-1', row: 1, col: 1, label: 'W5 [O]', hex: 'SHDB', state: 'forward-owned', tooltip: 'Way 5: MOESI Owned dirty Shadow Doorbell shared without DRAM flush' },
        { id: 'llc-dir-way-1-2', row: 1, col: 2, label: 'W6 [S]', hex: 'RING', state: 'shared', tooltip: 'Way 6: io_uring SQ/CQ pointers [Dir=0x0005]' },
        { id: 'llc-dir-way-1-3', row: 1, col: 3, label: 'W7 [M]', hex: 'HCTX', state: 'modified', tooltip: 'Way 7: blk-mq hctx0 sbitmap tag word [Dir=0x0002]' },
        { id: 'llc-dir-way-2-0', row: 2, col: 0, label: 'W8 [S]', hex: 'PTE4', state: 'shared', tooltip: 'Way 8: Cached CR3 L4 PTE block [Dir=0x000F]' },
        { id: 'llc-dir-way-2-1', row: 2, col: 1, label: 'W9 [F]', hex: 'ATPT', state: 'forward-owned', tooltip: 'Way 9: IOMMU root/context table line cached in LLC' },
        { id: 'llc-dir-way-2-2', row: 2, col: 2, label: 'W10 [I]', hex: 'DMA2', state: 'invalid', tooltip: 'Way 10: Invalidated after non-allocating inbound bulk DMA write' },
        { id: 'llc-dir-way-2-3', row: 2, col: 3, label: 'W11 [S]', hex: 'CODE', state: 'shared', tooltip: 'Way 11: nvme_irq() text cache line [Dir=0x00FF]' },
        { id: 'llc-dir-way-3-0', row: 3, col: 0, label: 'W12 [M]', hex: 'BIO0', state: 'modified', tooltip: 'Way 12: Kernel struct bio slab object [Dir=0x0002]' },
        { id: 'llc-dir-way-3-1', row: 3, col: 1, label: 'W13 [S]', hex: 'INOD', state: 'shared', tooltip: 'Way 13: VFS extent status tree node' },
        { id: 'llc-dir-way-3-2', row: 3, col: 2, label: 'W14 [I]', hex: 'FREE', state: 'invalid', tooltip: 'Way 14: Evicted clean victim way' },
        { id: 'llc-dir-way-3-3', row: 3, col: 3, label: 'W15 [I]', hex: 'FREE', state: 'invalid', tooltip: 'Way 15: Available associative replacement way' },
      ],
    },
    specOverlays: [
      {
        specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
        sectionRef: 'Chapter 5, Section 5.4 (Directory-Based Coherence, pp. 378-385)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'LLC Directory Sharer Bit-Vector',
            size: '1 bit per core + state',
            description:
              'Tracks exact caching cores and owner for every 64B cache block to replace broadcast snoops with targeted invalidations/forwards.',
          },
        ],
        notes:
          'Scales cache coherence bandwidth across multi-core and multi-socket server meshes.',
        sourceCitation: 'book-hennessy-patterson-5e Ch. 5 Sec. 5.4 (pp. 378-385)',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.17 (TLP Processing Hints — TPH & Steering Tags)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: 'PH[1:0] = 10b (Target: DWHR) & Steering Tag (ST)',
            bits: 'PH[1:0] + 8/16-bit ST',
            description:
              'Signals Device-Writes-Host-Reads-Soon usage with per-MSI-X-vector Steering Tag so Root Complex DDIO injects TLPs into the target LLC slice.',
          },
        ],
        notes:
          'Caps non-temporal I/O allocation to dedicated DDIO ways (typically 2 ways) to prevent bulk storage reads from thrashing hot CPU working sets.',
        sourceCitation: 'pcie-base-6.0 Sec. 6.17.1-6.17.2 Table 6-13 (pp. 778-780)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 5 Sec. 5.4 (pp. 378-385); pcie-base-6.0 Sec. 6.17 (pp. 778-780); book-csapp-3e Ch. 9 Sec. 9.7 (p. 862)',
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
    visualArchetype: 'register-bank',
    specs: [
      { label: 'VA -> HPA Width', value: '48/57-bit VA -> 52-bit HPA' },
      { label: 'TLB Hierarchy', value: '64-Ent L1 d-TLB · 2K L2 sTLB' },
      { label: 'Page Granularity', value: '4 KiB / 2 MiB / 1 GiB' },
      { label: 'Hardware Walker', value: 'CR3 4/5-Level Radix Walk' },
    ],
    metrics: [
      {
        label: 'Page Size',
        shortLabel: '4K / 2M Pages',
        value: '4 KiB vs 2 MiB / 1 GiB HugePage',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: '2 MiB HugePages expand TLB reach 512× over 4 KiB pages, cutting page-walk latency',
        sourceCitation: 'book-csapp-3e Ch. 9 Sec. 9.7.1 Fig. 9.22 (pp. 862-863); book-ostep Ch. 19-20 (pp. 209-226)',
      },
      {
        label: 'TLB Entries',
        shortLabel: '2K L2 sTLB',
        value: '64-ent L1 dTLB · 2K-ent L2 sTLB',
        category: 'latency',
        benchmarkNote: 'Hardware 4/5-level CR3 radix walk resolves TLB misses without OS trap when P=1',
        sourceCitation: 'book-csapp-3e Ch. 9 Sec. 9.7.1 (pp. 862-863)',
      },
    ],
    summary:
      'Translates user/kernel virtual addresses (VA) to host physical addresses (HPA) via TLB lookups and multi-level page table walks.',
    deepDetails:
      'On every load/store, the MMU splits the 48-bit (or 57-bit LA57) VA into VPN and 12-bit VPO (for 4 KiB pages) and probes the L1 d-TLB / L2 unified TLB. On a TLB miss, hardware walks the 4/5-level page table rooted at CR3 to resolve the PPN and cache the PTE, enforcing Page Cache Disable (PCD=1) on uncacheable BAR0 MMIO mappings.',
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
    id: 'host-cpu-vmx-ept',
    name: 'CPU Hardware Virtualization (VMX / AMD-V & EPT / NPT)',
    shortLabel: 'VMX / EPT Engine',
    category: 'virtualization-hardware',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'host-cpu-complex',
    zoneColor: '#7C3AED',
    iconType: 'cpu',
    layerKind: 'physical-chassis',
    elevationTier: 0,
    visualArchetype: 'cpu-socket',
    specs: [
      { label: 'Execution Modes', value: 'VMX Root (VMM) / Non-Root (Guest)' },
      { label: '2D Page Walk', value: 'GVA -> GPA (gCR3) -> HPA (EPT/NPT)' },
      { label: 'TLB Tagging', value: 'VPID / ASID (Avoid Flush on Exit)' },
      { label: 'Exit Hardware', value: 'VMCS / VMCB + APICv / AVIC' },
    ],
    summary:
      'Hardware-assisted CPU and memory virtualization silicon providing VMX root/non-root privilege separation, VMCS/VMCB VM-exit controls, and EPT/NPT two-dimensional GVA->GPA->HPA address translation.',
    deepDetails:
      'Replaces costly software trap-and-emulate and shadow page table synchronization with native silicon virtualization. Guest kernels run directly at Ring 0 inside VMX Non-Root mode (or AMD SVM guest mode) while sensitive operations trap via hardware VM-exits into VMX Root mode (KVM). On a guest TLB miss, the hardware page-table walker traverses two-dimensional Extended Page Tables (Intel EPT) or Nested Page Tables (AMD NPT) to resolve Guest Virtual Address (GVA) -> Guest Physical Address (GPA) -> Host Physical Address (HPA), tagging TLB entries with VPID/ASID to avoid full TLB flushes across VM transitions.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Hardware Two-Dimensional Paging (Guest CR3 + EPT / NPT)',
      subtitle: 'GVA -> GPA -> HPA translation in VMX Non-Root mode with VPID/ASID tagging',
      sourceColumnLabel: 'Guest VA -> Guest PA (gCR3)',
      targetColumnLabel: 'Host PA (EPTP / nCR3)',
      metaColumnLabel: 'VMX / VPID / Permissions',
      entries: [
        {
          id: 'vmx-ept-entry-0',
          sourceKey: 'GVA 0xFFFF_8800_1000 -> GPA 0x1000_0000',
          sourceHex: 'VPID 0x01',
          targetValue: 'HPA 0x2_4000_0000',
          targetHex: 'EPT 2M',
          meta: 'Guest Kernel Virtio Ring (RWX, Non-Root)',
          status: 'hit',
        },
        {
          id: 'vmx-ept-entry-1',
          sourceKey: 'GVA 0xFFFF_C900_2000 -> GPA 0xFE00_1000',
          sourceHex: 'VPID 0x01',
          targetValue: 'HPA VF0 BAR0 0xFA00_1000',
          targetHex: 'UC MMIO',
          meta: 'Direct NVMe VF Doorbell (Zero VM-Exit)',
          status: 'valid',
        },
        {
          id: 'vmx-ept-entry-2',
          sourceKey: 'GVA 0xFFFF_C900_0000 -> GPA 0xFE00_0000',
          sourceHex: 'VPID 0x01',
          targetValue: 'EPT Misconfig -> VM-Exit',
          targetHex: 'ioeventfd',
          meta: 'Virtio-blk Notify MMIO -> KVM Kick',
          status: 'pending',
        },
        {
          id: 'vmx-ept-entry-3',
          sourceKey: 'GVA 0x7F10_4000 -> GPA 0x2004_0000',
          sourceHex: 'VPID 0x01',
          targetValue: 'HPA 0x2_5004_0000',
          targetHex: 'EPT 4K',
          meta: 'Guest User DMA Buffer (RW, Pinned)',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.2.2 (CPU Guest Exits & EPT/NPT Memory Mapping) & Sec. 11.6 Table 11.7',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Hardware VM-Exits & VMCS Handling',
            description:
              'Privileged guest instructions and unmapped MMIO regions trigger guest exits to the host kernel hypervisor (KVM) or user-space VMM (QEMU).',
          },
          {
            name: 'EPT (Extended Page Tables) / NPT (Nested Page Tables)',
            description:
              'Hardware-assisted two-level address translation from guest-virtual to guest-physical to host-physical memory, replacing shadow page tables.',
          },
        ],
        notes:
          'Guest exits handled inside the host kernel incur significantly lower latency than exits returning to a user-space VMM process (Figure 11.6).',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.2 Fig. 11.6 (pp. 589-593), Sec. 11.6 Table 11.7 (p. 635)',
      },
      {
        specName: 'Operating Systems: Three Easy Pieces (OSTEP)',
        sectionRef: 'Appendix B Sec. B.3 (Virtualizing CPU) & Sec. B.4 (Virtualizing Memory, Fig. B.1)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Three-Level Indirection (VPN -> PFN -> MFN)',
            description:
              'Guest OS maps VPN->PFN (GVA->GPA) while VMM controls PFN->MFN (GPA->HPA) to preserve strict cross-VM memory isolation.',
          },
        ],
        notes:
          'Hardware EPT/NPT eliminates the trap overhead of legacy software-managed shadow page tables.',
        sourceCitation:
          'book-ostep Appendix B Sec. B.3-B.4 Fig. B.1 (pp. 3-9), Sec. B.6 (pp. 10-11)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 589-593), Sec. 11.6 (p. 635); book-ostep Appendix B Sec. B.3-B.4 (pp. 3-9)',
  },
  {
    id: 'host-imc-ddr5',
    name: 'Integrated DDR5-6400 Memory Controller (IMC)',
    shortLabel: 'DDR5-6400 IMC',
    category: 'memory-controller',
    planeTags: ['in-band-data', 'control-admin', 'mutation-fault'],
    parentId: 'host-cpu-complex',
    zoneColor: '#4338CA',
    iconType: 'sliders',
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'Channels / Socket', value: '8-Ch × Dual 40b Sub-Ch' },
      { label: 'Transfer Rate', value: '6400 MT/s · 409.6 GB/s' },
      { label: 'Bank Parallelism', value: '8 Bank Groups × 4 Banks' },
      { label: 'Error Protection', value: 'SECDED / Chipkill ECC + Patrol' },
    ],
    summary:
      '8-channel DDR5-6400 memory scheduler managing dual 40-bit sub-channels, 32-bank FR-FCFS interleaving, Same-Bank Refresh, and SECDED/Chipkill ECC.',
    deepDetails:
      'Translates 52-bit Host Physical Addresses from LLC misses and non-allocating PCIe DMA streams into DDR5 channel, rank, bank-group, bank, row (ACT/RAS), and column (RD/WR/CAS) commands across 8 channels (409.6 GB/s peak per socket). Each DDR5 RDIMM splits into two independent 40-bit sub-channels (32-bit data + 8-bit ECC) operating at burst length BL16 (64B cache line per sub-channel burst) with SECDED/Chipkill syndrome checking and Same-Bank Refresh (REFsb) keeping refresh overhead below 5%.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'IMC DDR5-6400 Scheduler, Bank-Group Interleave & ECC Status Register',
      subtitle: '8-Channel FR-FCFS Command FSM, Dual 40b Sub-Channel Hash & SECDED Syndrome [31:00]',
      bitWidth: 32,
      fields: [
        {
          id: 'imc-ecc-syndrome',
          name: 'ECC_SYND',
          msb: 31,
          lsb: 24,
          valueHex: '0x00',
          description: '8-bit SECDED / Chipkill ECC syndrome across 40-bit DDR5 sub-channel burst (00h = Zero Error).',
        },
        {
          id: 'imc-subch-sel',
          name: 'SUB_CH',
          msb: 23,
          lsb: 22,
          valueHex: '0x2',
          valueBin: '10',
          description: 'Active 40-bit (32b+8b ECC) DDR5 Sub-Channel select: 01b=SubCh A, 10b=SubCh B, 11b=Dual-SubCh.',
        },
        {
          id: 'imc-bg-interleave',
          name: 'BG_HASH',
          msb: 21,
          lsb: 18,
          valueHex: '0x7',
          valueBin: '0111',
          description: 'XOR Bank-Group interleave index across BG0..BG7 hiding tCCD_L / tRRD_L latency.',
        },
        {
          id: 'imc-bank-act',
          name: 'BANK_ID',
          msb: 17,
          lsb: 14,
          valueHex: '0x3',
          valueBin: '0011',
          description: 'Open row-buffer bank index within Bank Group (32 banks total per DDR5 die).',
        },
        {
          id: 'imc-cmd-fsm',
          name: 'CMD_FSM',
          msb: 13,
          lsb: 10,
          valueHex: '0x1',
          valueBin: '0001',
          description: 'Scheduled JEDEC DDR5 bus command (0h=IDLE, 1h=RD_BL16, 2h=WR_BL16, 3h=RMW_BOUNCE, 4h=ACT, 5h=REFsb).',
          enumOptions: [
            { label: 'RD_BL16 (64B)', value: 'rd', hex: '0x1' },
            { label: 'WR_BL16 (64B)', value: 'wr', hex: '0x2' },
            { label: 'Bounce R+W', value: 'bounce', hex: '0x3' },
            { label: 'REFsb Refresh', value: 'refsb', hex: '0x5' },
          ],
        },
        {
          id: 'imc-cas-lat',
          name: 'CL_TIMING',
          msb: 9,
          lsb: 4,
          valueHex: '0x2E',
          description: 'Configured Column Address Strobe latency (0x2E = CL46 @ DDR5-6400, ~14.3 ns CAS).',
        },
        {
          id: 'imc-secded-en',
          name: 'ECC_MODE',
          msb: 3,
          lsb: 0,
          valueHex: '0x5',
          valueBin: '0101',
          description: 'Bit 0 Host SECDED/Chipkill Enable, Bit 2 Patrol Scrub Active, Bit 3 Link CRC Enable.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
        sectionRef: 'Chapter 2, Section 2.3 (DRAM Technology & Chipkill ECC, pp. 98-105)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'PRE / ACT (RAS) / RD-WR (CAS) & Periodic Refresh',
            description:
              'Multiplexed row activation into sense-amplifier row buffers followed by high-speed column bursts and <5% periodic row refresh.',
          },
          {
            name: 'SECDED & Chipkill Memory ECC',
            size: '8 ECC bits per 64b / 40b sub-ch',
            description:
              'Corrects single-bit/device symbol errors and detects double-bit errors across server RDIMMs.',
          },
        ],
        notes:
          'Multiple bank groups overlap precharge and row-rewrite intervals to sustain near-peak data bus utilization.',
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 Fig. 2.12-2.13 (pp. 98-105)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (pp. 98-105); book-csapp-3e Ch. 9 Sec. 9.7 (p. 862)',
  },
  {
    id: 'host-dram-memory',
    name: 'Host System DDR5-6400 ECC RDIMMs',
    shortLabel: 'DDR5 RDIMMs',
    category: 'memory-hardware',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-cpu-complex',
    zoneColor: '#4F46E5',
    iconType: 'memory-stick',
    visualArchetype: 'dram-dimm',
    specs: [
      { label: 'Module Type', value: 'DDR5-6400 ECC RDIMM (1.1V)' },
      { label: 'Sub-Channels', value: '2× 40-bit (BL16 = 64B Line)' },
      { label: 'Aggregate BW', value: '409.6 GB/s (8-Channel)' },
      { label: 'Resident Rings', value: 'ASQ/IOSQ, IOCQ, PRP/SGL, HMB' },
    ],
    metrics: [
      {
        label: 'DDR5 Bandwidth',
        shortLabel: '8Ch DDR5-6400',
        value: '8-Ch DDR5-6400 (409.6 GB/s)',
        category: 'throughput',
        highlight: true,
        benchmarkNote: '8-channel dual 40-bit sub-channels (BL16 = 64B cache line) with <5% Same-Bank Refresh overhead',
        sourceCitation: 'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (pp. 98-105)',
      },
      {
        label: 'ECC Protection',
        shortLabel: 'SECDED BL16',
        value: 'SECDED / Chipkill (8b ECC / 32b)',
        category: 'reliability',
        benchmarkNote: 'Protects resident NVMe SQ/CQ rings, PRP/SGL descriptors, DMA payloads, and HMB',
        sourceCitation: 'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (pp. 98-105); nvme-base-2.4 Sec. 5.2.30.2.3 (pp. 541-544)',
      },
    ],
    summary:
      '8-channel DDR5-6400 ECC RDIMMs hosting NVMe SQ/CQ ring buffers, Shadow Doorbell/EventIdx buffers, PRP/SGL lists, DMA payload buffers, and HMB.',
    deepDetails:
      'Physical host DDR5 RDIMMs back both CPU-visible structures (io_uring rings, Page Cache, kernel bio pages, 4/5-level page tables) and device-DMA-accessible NVMe structures: Admin/I/O Submission and Completion Queues, PRP Lists / SGL segments, Shadow Doorbell & EventIdx pages, user DMA payload/bounce buffers, and optional exclusive Host Memory Buffer (HMB) regions.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'Host Physical DDR5 DRAM NVMe & DMA Regions (4 KiB Pages)',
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
      'nvme-base-2.4 Sec. 4.3 (pp. 184-189), Sec. 5.2.30.2.3 (pp. 541-544), Sec. 5.3.5 (pp. 558-559); book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (pp. 98-105)',
  },
  {
    id: 'host-gpu-complex',
    name: 'AI GPU & HBM3e Accelerator Complex',
    shortLabel: 'AI GPU Complex',
    category: 'accelerator-complex',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-tier-hardware',
    zoneColor: '#10B981',
    iconType: 'cpu',
    layerKind: 'physical-chassis',
    elevationTier: 0,
    visualArchetype: 'gpu-accelerator',
    specs: [
      { label: 'Compute Engine', value: '132 SMs · FP8/BF16 Tensor Cores' },
      { label: 'Package Memory', value: '141 GiB 8-Hi HBM3e (4.8 TB/s)' },
      { label: 'PCIe Interface', value: 'PCIe 6.0 x16 (128 GB/s BAR1)' },
      { label: 'Direct Storage', value: 'GPUDirect Storage (cuFile P2P)' },
    ],
    summary:
      'PCIe 6.0 x16 AI GPU package integrating Streaming Multiprocessors (SMs), 6× 8-Hi HBM3e stacks on a 2.5D CoWoS interposer, and a GPUDirect Storage BAR1 P2P DMA aperture.',
    deepDetails:
      'Combines massive SIMT/Tensor Core data-level parallelism (thousands of concurrent warps across 132 Streaming Multiprocessors) with 4.8 TB/s of on-package 8-Hi HBM3e memory over a 5120-bit 2.5D silicon interposer. Exposes a 64-bit prefetchable PCIe BAR1 physical aperture so NVMe PCIe 6.0 SSDs can execute zero-copy Peer-to-Peer (P2P) DMA reads/writes directly into HBM3e via GPUDirect Storage (GDS / cuFile), eliminating CPU bounce buffers and DDR5 memory bottlenecks.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'AI GPU Host Interface, BAR1 P2P Aperture & Power Control Register',
      subtitle: 'PCIe 6.0 x16 Endpoint Function 0 — BAR1 GDS Window & L2/HBM3e Coherency State',
      bitWidth: 32,
      fields: [
        {
          id: 'gpu-p2p-bar1-en',
          name: 'BAR1_P2P',
          msb: 31,
          lsb: 28,
          valueHex: '0x9',
          valueBin: '1001',
          description: '64-bit Prefetchable BAR1 (256 GiB) P2P Aperture Enabled & ATS AT=10b Ready.',
        },
        {
          id: 'gpu-gds-mode',
          name: 'GDS_MODE',
          msb: 27,
          lsb: 24,
          valueHex: '0x3',
          valueBin: '0011',
          description: 'GPUDirect Storage mode: 0011b = Zero-Copy PCIe P2P SGL active (nvidia-fs + nvme.ko).',
        },
        {
          id: 'gpu-l2-persist',
          name: 'L2_PERSIST',
          msb: 23,
          lsb: 16,
          valueHex: '0x28',
          description: 'Unified L2 Cache persistence window (40 MiB of 60 MiB pinned for incoming GDS tensors).',
        },
        {
          id: 'gpu-active-sms',
          name: 'SM_ACTIVE',
          msb: 15,
          lsb: 8,
          valueHex: '0x84',
          description: 'Active Streaming Multiprocessors executing CUDA/Tensor Thread Blocks (0x84 = 132 SMs).',
        },
        {
          id: 'gpu-pstate-tdp',
          name: 'PSTATE',
          msb: 7,
          lsb: 0,
          valueHex: '0x00',
          description: 'Performance State P0 (Max Boost Clock & 4.8 TB/s HBM3e state active).',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
        sectionRef: 'Chapter 4, Section 4.4 (Graphics Processing Units, pp. 288-308)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'SIMT Grid / Thread Blocks & GPU Memory Hierarchy',
            description:
              'Partitions compute grids across multithreaded SIMD Processors (SMs) backed by shared L2 cache and high-bandwidth package DRAM/HBM.',
          },
        ],
        notes:
          'Shifting Roofline memory bandwidth upward to multi-TB/s HBM3e requires matching high-throughput PCIe 6.0 P2P storage ingest.',
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 4 Sec. 4.3-4.4 Fig. 4.11 (pp. 287-305)',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.12 (ACS Peer-to-Peer) & Appendix A.1 (Endpoint-to-Endpoint P2P)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Peer-to-Peer (Endpoint-to-Endpoint) Memory Write',
            description:
              'NVMe Endpoint issues 64-bit Posted MWr TLPs directly targeting the GPU 64-bit Prefetchable BAR1 address range.',
          },
        ],
        notes:
          'Permits direct NVMe-to-GPU payload transfers across PCIe switches or Root Ports under ACS Direct Translated P2P.',
        sourceCitation: 'pcie-base-6.0 Sec. 6.12 (pp. 751-754), Appendix A.1 Fig. A-1 (p. 1521)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 4 Sec. 4.4 (pp. 288-308); pcie-base-6.0 Sec. 6.12 & Appendix A.1 (pp. 751-754, 1521)',
  },
  {
    id: 'gpu-sm-tensor-cores',
    name: 'GPU Streaming Multiprocessors (SM) & Tensor Cores',
    shortLabel: 'GPU SMs & Tensor',
    category: 'accelerator-core',
    planeTags: ['in-band-data'],
    parentId: 'host-gpu-complex',
    zoneColor: '#059669',
    iconType: 'grid-3x3',
    visualArchetype: 'gpu-accelerator',
    specs: [
      { label: 'SIMT Warp Engine', value: '32-Thread Warps · 48-Warp Sched' },
      { label: 'Register File / SM', value: '65,536 × 32-bit (256 KiB)' },
      { label: 'Tensor / Shared', value: '4× Tensor Cores · 256 KiB SMEM' },
      { label: 'Unified L2 Cache', value: '60 MiB Coherent Crossbar L2' },
    ],
    summary:
      'SIMT Streaming Multiprocessors executing 32-thread warps, 48-warp hardware scoreboards, Tensor Memory Accelerator (TMA) loads, and FP8/BF16 matrix multiply-accumulate.',
    deepDetails:
      'Each Streaming Multiprocessor (multithreaded SIMD Processor) schedules Cooperative Thread Arrays (CTAs / Thread Blocks) partitioned into 32-thread warps. A hardware Warp Scheduler and Scoreboard track up to 48..64 resident warps per SM to hide HBM3e and PCIe GDS latency, feeding 4th/5th-generation Tensor Cores from a 256 KiB per-SM Scratchpad/Shared Memory and 60 MiB Unified L2 Cache.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'GPU SM Warp Scoreboard & Tensor Core CTA Execution Grid',
      subtitle: '32-Thread SIMT Warps, TMA Shared-Memory Async Loads & FP8/BF16 Tensor MMA Status',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'tensor-mma', label: 'Tensor MMA Active', color: '#10B981' },
        { state: 'smem-tma', label: 'TMA Async HBM->SMEM', color: '#06B6D4' },
        { state: 'ready-warp', label: 'Scoreboard Ready', color: '#3B82F6' },
        { state: 'hbm-wait', label: 'Waiting on GDS/HBM', color: '#F59E0B' },
        { state: 'idle', label: 'Free CTA Slot', color: '#64748B' },
      ],
      cells: [
        { id: 'gpu-sm-cta-0-0', row: 0, col: 0, label: 'CTA0 W0', hex: 'HMMA', state: 'tensor-mma', tooltip: 'SM0 Warp 0: Executing FP8/BF16 Tensor Core WGMMA' },
        { id: 'gpu-sm-cta-0-1', row: 0, col: 1, label: 'CTA0 W1', hex: 'HMMA', state: 'tensor-mma', tooltip: 'SM0 Warp 1: Executing FP8/BF16 Tensor Core WGMMA' },
        { id: 'gpu-sm-cta-0-2', row: 0, col: 2, label: 'CTA1 W0', hex: 'TMA0', state: 'smem-tma', tooltip: 'SM1 Warp 0: Tensor Memory Accelerator bulk copy HBM3e -> 256KB SMEM' },
        { id: 'gpu-sm-cta-0-3', row: 0, col: 3, label: 'CTA1 W1', hex: 'RDY', state: 'ready-warp', tooltip: 'SM1 Warp 1: Operands resident in 64K 32-bit registers; ready on scoreboard' },
        { id: 'gpu-sm-cta-1-0', row: 1, col: 0, label: 'CTA2 W0', hex: 'WAIT', state: 'hbm-wait', tooltip: 'SM2 Warp 0: Scoreboard stalled awaiting GPUDirect Storage checkpoint tensor' },
        { id: 'gpu-sm-cta-1-1', row: 1, col: 1, label: 'CTA2 W1', hex: 'WAIT', state: 'hbm-wait', tooltip: 'SM2 Warp 1: Scoreboard stalled awaiting GPUDirect Storage checkpoint tensor' },
        { id: 'gpu-sm-cta-1-2', row: 1, col: 2, label: 'CTA3 W0', hex: 'HMMA', state: 'tensor-mma', tooltip: 'SM3 Warp 0: Attention Q*K^T matrix multiply active' },
        { id: 'gpu-sm-cta-1-3', row: 1, col: 3, label: 'CTA3 W1', hex: 'SOFT', state: 'ready-warp', tooltip: 'SM3 Warp 1: Online Softmax SFU pipeline ready' },
        { id: 'gpu-sm-cta-2-0', row: 2, col: 0, label: 'CTA4 W0', hex: 'TMA1', state: 'smem-tma', tooltip: 'SM4 Warp 0: Prefetching next layer KV tile from HBM3e' },
        { id: 'gpu-sm-cta-2-1', row: 2, col: 1, label: 'CTA4 W1', hex: 'HMMA', state: 'tensor-mma', tooltip: 'SM4 Warp 1: MLP SwiGLU GEMM active' },
        { id: 'gpu-sm-cta-2-2', row: 2, col: 2, label: 'CTA5 W0', hex: 'RDY', state: 'ready-warp', tooltip: 'SM5 Warp 0: Zero-overhead warp switch candidate' },
        { id: 'gpu-sm-cta-2-3', row: 2, col: 3, label: 'CTA5 W1', hex: 'HMMA', state: 'tensor-mma', tooltip: 'SM5 Warp 1: FP8 Tensor Core accumulation' },
        { id: 'gpu-sm-cta-3-0', row: 3, col: 0, label: 'CTA6 W0', hex: 'TMA2', state: 'smem-tma', tooltip: 'SM6 Warp 0: Writing checkpoint gradient tile to HBM3e' },
        { id: 'gpu-sm-cta-3-1', row: 3, col: 1, label: 'CTA6 W1', hex: 'RDY', state: 'ready-warp', tooltip: 'SM6 Warp 1: Reduction barrier complete' },
        { id: 'gpu-sm-cta-3-2', row: 3, col: 2, label: 'SLOT7', hex: 'IDLE', state: 'idle', tooltip: 'Available CTA scheduling slot' },
        { id: 'gpu-sm-cta-3-3', row: 3, col: 3, label: 'SLOT8', hex: 'IDLE', state: 'idle', tooltip: 'Available CTA scheduling slot' },
      ],
    },
    specOverlays: [
      {
        specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
        sectionRef: 'Chapter 4, Section 4.4 (Multithreaded SIMD Processor & Warp Scheduler, pp. 293-304)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'SIMD Thread (32-Thread Warp) & Scoreboard',
            size: '32 threads / up to 48-64 warps',
            description:
              'Hardware warp scheduler uses a per-warp scoreboard to issue ready SIMD instructions out-of-order across independent warps.',
          },
          {
            name: 'Per-SM Register File & Local Shared Memory',
            size: '32K-64K × 32b regs + Scratchpad',
            description:
              'Partitioned across SIMD lanes to eliminate context-switch save/restore overhead while hiding external memory latency.',
          },
        ],
        notes:
          'Fast GPUDirect Storage fills into HBM3e directly reduce CTA stall cycles when streaming terabyte-scale LLM checkpoints and datasets.',
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 4 Sec. 4.4 Fig. 4.14-4.16 (pp. 293-304)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 4 Sec. 4.4 (pp. 289-304)',
  },
  {
    id: 'gpu-mig-slice-array',
    name: 'GPU Hardware Partitioning Array (GPCs, L2 & HBM Memory Slices)',
    shortLabel: 'GPU Slice Array',
    category: 'accelerator-partition-hw',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'host-gpu-complex',
    zoneColor: '#059669',
    iconType: 'gpu-slice',
    layerKind: 'physical-chassis',
    elevationTier: 0,
    visualArchetype: 'gpu-accelerator',
    specs: [
      { label: 'Compute Units', value: 'Isolated GPC / XCD Compute Slices' },
      { label: 'Memory Isolation', value: 'Dedicated HBM Controllers & L2 Banks' },
      { label: 'NVIDIA MIG', value: 'Up to 7 Hardware GPU Instances (GI/CI)' },
      { label: 'AMD Instinct', value: 'SPX / DPX / CPX Compute & NPS Memory' },
    ],
    summary:
      'Physical silicon partitioning fabric inside datacenter GPUs carving GPCs/SMs, L2 cache banks, memory controllers, and crossbar paths into hardware-isolated tenant slices (NVIDIA MIG & AMD Instinct partitions).',
    deepDetails:
      'Provides true hardware spatial partitioning across GPU compute and memory subsystems. On NVIDIA MIG-capable datacenter GPUs (Ampere/Hopper/Blackwell), the silicon divides into isolated Graphics Processing Clusters (GPCs), dedicated L2 cache slices, memory controllers, and copy engines bundled into GPU Instances (GIs) and Compute Instances (CIs) with strict fault and QoS isolation. On AMD Instinct accelerators (e.g., MI300X series), spatial compute/memory modes (SPX, DPX, CPX paired with NPS1/NPS2/NPS4) partition XCDs and HBM stacks across SR-IOV Virtual Functions.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'GPU Silicon Hardware Slice Matrix (GPCs + L2 Cache + HBM Slices)',
      subtitle: 'Spatial hardware partitioning across multi-tenant GPU Instances (zero L2/HBM thrashing)',
      columns: 4,
      rows: 2,
      legend: [
        { state: 'gi0-3g', label: 'GI0 (3g · Tenant A)', color: '#10B981' },
        { state: 'gi1-2g', label: 'GI1 (2g · Tenant B)', color: '#0EA5E9' },
        { state: 'gi2-1g', label: 'GI2 (1g · Tenant C)', color: '#8B5CF6' },
        { state: 'gi3-1g', label: 'GI3 (1g · Tenant D)', color: '#F59E0B' },
        { state: 'reserved', label: 'Mgmt / Shared Crossbar', color: '#64748B' },
      ],
      cells: [
        { id: 'mig-hw-slice-0', row: 0, col: 0, label: 'GPC0+L2', hex: 'GI0', state: 'gi0-3g', tooltip: 'Slice 0: GPC0 + L2 Bank 0 + HBM Ctrl 0 -> Tenant A (3g)' },
        { id: 'mig-hw-slice-1', row: 0, col: 1, label: 'GPC1+L2', hex: 'GI0', state: 'gi0-3g', tooltip: 'Slice 1: GPC1 + L2 Bank 1 + HBM Ctrl 1 -> Tenant A (3g)' },
        { id: 'mig-hw-slice-2', row: 0, col: 2, label: 'GPC2+L2', hex: 'GI0', state: 'gi0-3g', tooltip: 'Slice 2: GPC2 + L2 Bank 2 + HBM Ctrl 2 -> Tenant A (3g)' },
        { id: 'mig-hw-slice-3', row: 0, col: 3, label: 'GPC3+L2', hex: 'GI1', state: 'gi1-2g', tooltip: 'Slice 3: GPC3 + L2 Bank 3 + HBM Ctrl 3 -> Tenant B (2g)' },
        { id: 'mig-hw-slice-4', row: 1, col: 0, label: 'GPC4+L2', hex: 'GI1', state: 'gi1-2g', tooltip: 'Slice 4: GPC4 + L2 Bank 4 + HBM Ctrl 4 -> Tenant B (2g)' },
        { id: 'mig-hw-slice-5', row: 1, col: 1, label: 'GPC5+L2', hex: 'GI2', state: 'gi2-1g', tooltip: 'Slice 5: GPC5 + L2 Bank 5 + HBM Ctrl 5 -> Tenant C (1g)' },
        { id: 'mig-hw-slice-6', row: 1, col: 2, label: 'GPC6+L2', hex: 'GI3', state: 'gi3-1g', tooltip: 'Slice 6: GPC6 + L2 Bank 6 + HBM Ctrl 6 -> Tenant D (1g)' },
        { id: 'mig-hw-slice-7', row: 1, col: 3, label: 'MEM7/CE', hex: 'CTRL', state: 'reserved', tooltip: 'Slice 7: Memory controller parity / MIG management & Copy Engine partition' },
      ],
    },
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'MIG User Guide — Architectural Building Blocks (GPCs, Memory & L2 Slices)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'GPC + L2 Cache Slice + Memory Controller Partition',
            description:
              'Assigns distinct GPCs, L2 cache banks, and HBM memory slices uniquely to each GPU Instance (GI) so workloads run in parallel with strict QoS isolation.',
          },
        ],
        notes:
          'Hardware faults and memory bandwidth spikes inside one MIG instance are isolated from sibling instances.',
        sourceCitation:
          'NVIDIA MIG User Guide, "MIG Architecture" & "Supported MIG Profiles" (docs.nvidia.com/datacenter/tesla/mig-user-guide/index.html)',
      },
      {
        specName: 'AMD Instinct MxGPU Virtualization Guide',
        sectionRef: 'GPU Compute (SPX/DPX/CPX) & Memory (NPS) Partitioning for SR-IOV VFs',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Compute & Memory Partition Modes',
            description:
              'Partitions accelerator compute dies and HBM NUMA domains into isolated slices bound to SR-IOV Virtual Functions.',
          },
        ],
        notes:
          'Allows multi-tenant VMs to bind isolated compute and HBM slices over PCIe SR-IOV VFs.',
        sourceCitation:
          'AMD Instinct Virtualization & MxGPU SR-IOV Documentation (instinct.docs.amd.com)',
      },
    ],
    sourceCitation:
      'NVIDIA MIG User Guide, "MIG Architecture" & "Supported MIG Profiles"; AMD Instinct Virtualization & MxGPU SR-IOV Documentation',
  },
  {
    id: 'gpu-hbm3e-stacks',
    name: '8-Hi HBM3e 3D Memory Stacks & CoWoS Interposer',
    shortLabel: 'HBM3e 3D Stacks',
    category: 'accelerator-memory',
    planeTags: ['in-band-data'],
    parentId: 'host-gpu-complex',
    zoneColor: '#0D9488',
    iconType: 'layers',
    visualArchetype: 'hbf-cube',
    specs: [
      { label: '3D Stack Geometry', value: '6× 8-Hi TSV DRAM + Logic Base' },
      { label: 'Interposer Bus', value: '5120-bit 2.5D CoWoS (9.6 Gbps)' },
      { label: 'Aggregate BW', value: '4.8 TB/s (96 Pseudo-Channels)' },
      { label: 'Reliability', value: 'On-Die ECC + Sub-Ch Severing' },
    ],
    summary:
      '6× 8-Hi HBM3e 3D TSV-stacked memory cubes mounted on a 2.5D CoWoS silicon interposer delivering 4.8 TB/s across 5120 I/O pins.',
    deepDetails:
      'Vertically stacks eight HBM3e core DRAM dies atop a high-speed logic base die interconnected via thousands of Through-Silicon Vias (TSVs) and micro-bumps across a 2.5D Chip-on-Wafer-on-Substrate (CoWoS) silicon interposer. Each 1024-bit HBM3e stack divides into 16 independent 64-bit channels (32× 32-bit pseudo-channels), enabling concurrent 4.8 TB/s Tensor Core reads and inbound 128 GB/s PCIe 6.0 GPUDirect Storage BAR1 P2P DMA writes with on-die + link ECC.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: '8-Hi HBM3e Stack Pseudo-Channel & CoWoS Interposer Allocation Grid',
      subtitle: '5120-bit 2.5D Silicon Interposer (4.8 TB/s) — Tensor Weights, KV Cache & GDS BAR1 Buffers',
      columns: 4,
      rows: 4,
      legend: [
        { state: 'tensor-weights', label: 'FP8/BF16 Weights', color: '#3B82F6' },
        { state: 'gds-p2p-rx', label: 'GDS BAR1 P2P Rx', color: '#10B981' },
        { state: 'kv-cache', label: 'Attention KV Cache', color: '#8B5CF6' },
        { state: 'refresh-ecc', label: 'TSV Scrub / Refresh', color: '#F59E0B' },
        { state: 'free', label: 'Free HBM3e Region', color: '#64748B' },
      ],
      cells: [
        { id: 'hbm3e-pch-0-0', row: 0, col: 0, label: 'STK0 PC0', hex: 'W_L00', state: 'tensor-weights', tooltip: 'Stack 0 Pseudo-Ch 0: Transformer Layer 0 FP8 weights (800 GB/s stack)' },
        { id: 'hbm3e-pch-0-1', row: 0, col: 1, label: 'STK0 PC1', hex: 'W_L01', state: 'tensor-weights', tooltip: 'Stack 0 Pseudo-Ch 1: Transformer Layer 1 FP8 weights' },
        { id: 'hbm3e-pch-0-2', row: 0, col: 2, label: 'STK1 PC0', hex: 'W_L02', state: 'tensor-weights', tooltip: 'Stack 1 Pseudo-Ch 0: Transformer Layer 2 FP8 weights' },
        { id: 'hbm3e-pch-0-3', row: 0, col: 3, label: 'STK1 PC1', hex: 'W_L03', state: 'tensor-weights', tooltip: 'Stack 1 Pseudo-Ch 1: Transformer Layer 3 FP8 weights' },
        { id: 'hbm3e-pch-1-0', row: 1, col: 0, label: 'STK2 PC0', hex: 'BAR1_0', state: 'gds-p2p-rx', tooltip: 'Stack 2 Pseudo-Ch 0: Mapped into PCIe BAR1 for GPUDirect Storage DMA' },
        { id: 'hbm3e-pch-1-1', row: 1, col: 1, label: 'STK2 PC1', hex: 'BAR1_1', state: 'free', tooltip: 'Stack 2 Pseudo-Ch 1: Registered cuFile target page awaiting NVMe P2P MWr64' },
        { id: 'hbm3e-pch-1-2', row: 1, col: 2, label: 'STK3 PC0', hex: 'KV_00', state: 'kv-cache', tooltip: 'Stack 3 Pseudo-Ch 0: PagedAttention KV Cache block 0' },
        { id: 'hbm3e-pch-1-3', row: 1, col: 3, label: 'STK3 PC1', hex: 'KV_01', state: 'kv-cache', tooltip: 'Stack 3 Pseudo-Ch 1: PagedAttention KV Cache block 1' },
        { id: 'hbm3e-pch-2-0', row: 2, col: 0, label: 'STK4 PC0', hex: 'KV_02', state: 'kv-cache', tooltip: 'Stack 4 Pseudo-Ch 0: Context KV Cache offload window' },
        { id: 'hbm3e-pch-2-1', row: 2, col: 1, label: 'STK4 PC1', hex: 'ECC_SB', state: 'refresh-ecc', tooltip: 'Stack 4 Pseudo-Ch 1: Per-bank refresh & On-Die ECC scrub' },
        { id: 'hbm3e-pch-2-2', row: 2, col: 2, label: 'STK5 PC0', hex: 'GRAD0', state: 'tensor-weights', tooltip: 'Stack 5 Pseudo-Ch 0: Optimizer FP32 master weights / gradients' },
        { id: 'hbm3e-pch-2-3', row: 2, col: 3, label: 'STK5 PC1', hex: 'BAR1_2', state: 'gds-p2p-rx', tooltip: 'Stack 5 Pseudo-Ch 1: Outbound GDS checkpoint flush buffer' },
        { id: 'hbm3e-pch-3-0', row: 3, col: 0, label: 'BASE_D0', hex: 'PHY0', state: 'tensor-weights', tooltip: 'HBM3e Base Logic Die 0: 9.6 Gbps/pin CoWoS PHY active' },
        { id: 'hbm3e-pch-3-1', row: 3, col: 1, label: 'BASE_D1', hex: 'PHY1', state: 'gds-p2p-rx', tooltip: 'HBM3e Base Logic Die 1: Concurrent BAR1 DMA + SM read arbitration' },
        { id: 'hbm3e-pch-3-2', row: 3, col: 2, label: 'FREE_A', hex: '0x000', state: 'free', tooltip: 'Unallocated 2 MiB HBM3e physical page' },
        { id: 'hbm3e-pch-3-3', row: 3, col: 3, label: 'FREE_B', hex: '0x000', state: 'free', tooltip: 'Unallocated 2 MiB HBM3e physical page' },
      ],
    },
    specOverlays: [
      {
        specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
        sectionRef: 'Chapter 2 Sec. 2.3 (DRAM Banks/ECC) & Chapter 4 Sec. 4.3-4.4 (GPU Memory BW)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Wide Multi-Channel / Pseudo-Channel DRAM Interconnect',
            size: '5120-bit aggregate CoWoS bus',
            description:
              'Trades narrow high-voltage board traces for ultra-wide 2.5D silicon interposer wiring and 3D TSV bank parallelism to achieve 4.8 TB/s.',
          },
        ],
        notes:
          'At 4.8 TB/s internal HBM3e bandwidth, avoiding 2x DDR5 bounce copies via GPUDirect Storage preserves host memory bandwidth for CPU tasks.',
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (pp. 98-105), Ch. 4 Sec. 4.3-4.4 (pp. 286-305)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (pp. 98-105), Ch. 4 Sec. 4.3-4.4 (pp. 286-305)',
  },
  {
    id: 'gpu-dma-p2p-gds',
    name: 'GPUDirect Storage (GDS / cuFile) BAR1 P2P Aperture & Copy Engine',
    shortLabel: 'GDS BAR1 & Copy Eng',
    category: 'dma-engine',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-gpu-complex',
    zoneColor: '#14B8A6',
    iconType: 'arrow-left-right',
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'BAR1 P2P Window', value: '64-bit Prefetchable 256 GiB' },
      { label: 'GDS Software Bind', value: 'cuFileRegisterBuffer / nvidia-fs' },
      { label: 'Async Copy Engines', value: 'Dual Hardware CE0 / CE1 DMA' },
      { label: 'PCIe Link Rate', value: 'PCIe 6.0 x16 (128 GB/s P2P)' },
    ],
    summary:
      'Exposes GPU HBM3e virtual buffers as 64-bit PCIe BAR1 physical P2P DMA addresses for direct NVMe SGL transfers alongside async Copy Engines.',
    deepDetails:
      'Implements the GPU PCIe Bus Interface Unit, BAR1 Page Tables, and dual asynchronous Copy Engines (CE0/CE1). When an AI workload invokes cuFileRegisterBuffer() and cuFileRead(), nvidia-fs pins the target HBM3e pages in the GPU MMU BAR1 aperture and hands 64-bit PCIe BAR1 physical addresses to nvme.ko, which encodes them directly into NVMe SGL Data Block descriptors. The NVMe SSD then DMAs 64-bit Posted MWr TLPs straight into BAR1 -> HBM3e without touching CPU caches or DDR5.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'GPUDirect Storage (cuFile) GPU Virtual -> PCIe BAR1 P2P Mapping Table',
      subtitle: '64-bit Prefetchable BAR1 Aperture (0x200_4000_0000+) & Fallback Copy Engine Map',
      sourceColumnLabel: 'GPU HBM Virtual (CUdeviceptr)',
      targetColumnLabel: 'PCIe BAR1 Physical / Bus Addr',
      metaColumnLabel: 'GDS / NVMe SGL Status',
      entries: [
        {
          id: 'gds-bar1-map-0',
          sourceKey: 'CUptr 0x7F00_0000_0000',
          sourceHex: 'HBM Stk2 PC0',
          targetValue: 'BAR1 0x200_4000_0000',
          targetHex: 'LEN 64 KiB',
          meta: 'cuFile Registered -> NVMe SGL0 Ready',
          status: 'valid',
        },
        {
          id: 'gds-bar1-map-1',
          sourceKey: 'CUptr 0x7F00_0001_0000',
          sourceHex: 'HBM Stk2 PC0',
          targetValue: 'BAR1 0x200_4001_0000',
          targetHex: 'LEN 64 KiB',
          meta: 'cuFile Registered -> NVMe SGL1 Hit',
          status: 'hit',
        },
        {
          id: 'gds-bar1-map-2',
          sourceKey: 'CUptr 0x7F00_0080_0000',
          sourceHex: 'HBM Stk2 PC1',
          targetValue: 'BAR1 0x200_4080_0000',
          targetHex: 'LEN 256 KiB',
          meta: 'Checkpoint Tensor Tile (Awaiting Pin)',
          status: 'pending',
        },
        {
          id: 'gds-bar1-map-3',
          sourceKey: 'Bounce HPA 0x1_0400_0000',
          sourceHex: 'Host DDR5',
          targetValue: 'CE0 H2D -> HBM 0x7F00_0100',
          targetHex: '2x PCIe Hop',
          meta: 'Fallback CPU Bounce Buffer Copy Path',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.12 (ACS Direct Translated P2P) & Section 7.5.1.2 (64-bit Prefetchable BAR)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: '64-bit Prefetchable Memory BAR1',
            offset: 'PCI Cfg 18h..1Fh',
            bits: '63:0',
            description:
              'Maps GPU HBM3e pages into 64-bit host/fabric PCIe memory space without read side-effects.',
          },
          {
            name: 'ACS Direct Translated P2P (AT=10b)',
            offset: 'ACS ExtCap 000Dh + 06h',
            bits: '6',
            description:
              'Allows ATS-translated peer-to-peer NVMe MWr64 TLPs to route directly to GPU BAR1 without Root Complex bounce.',
          },
        ],
        notes:
          'NVMe Base 2.4 SGL Data Block descriptors (Type 0h) accept any 64-bit PCIe bus address in ADDR[63:0], enabling direct BAR1 targeting.',
        sourceCitation:
          'pcie-base-6.0 Sec. 6.12 (pp. 751-754), Sec. 7.7.11 (pp. 1085-1086); nvme-base-2.4 Sec. 4.3.2 (pp. 185-189)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 6.12 & 7.7.11 (pp. 751-754, 1085-1086); nvme-base-2.4 Sec. 4.3.2 (pp. 185-189); book-pcie-tech Ch. 1 Fig. 1-12 (p. 28)',
  },
  {
    id: 'host-root-complex',
    name: 'PCIe 6.0 Multi-Engine Root Complex',
    shortLabel: 'Root Complex',
    category: 'interconnect-root',
    planeTags: ['in-band-data', 'control-admin', 'oob-management', 'security-crypto'],
    parentId: 'host-tier-hardware',
    zoneColor: '#14B8A6',
    iconType: 'router',
    layerKind: 'physical-chassis',
    elevationTier: 0,
    visualArchetype: 'root-complex',
    specs: [
      { label: 'Silicon Engines', value: 'Host Bridge · IOMMU · 4× RPs' },
      { label: 'PCIe Fabric Rate', value: '64 Lanes PCIe 6.0 (64.0 GT/s)' },
      { label: 'Coherency & IRQ', value: 'DDIO/TPH + RCEC/IRTE MSI-X' },
      { label: 'Platform Sideband', value: 'PCH Southbridge (eSPI/SMBus)' },
    ],
    summary:
      '6-engine silicon I/O hub integrating Host Bridge, IOMMU/IOTLB, Root Port DMA Engine, PCIe 6.0 Root Ports with ACS P2P, RCEC/MSI-X Interrupt Remapping, and PCH Southbridge.',
    deepDetails:
      'Sits at the apex of the PCIe 6.0 inverted tree topology, bridging the 512 GB/s CPU coherent mesh to internal PCI Bus 0, Type 1 Root Ports (RP0..RP3), and platform sideband controllers. Converts CPU ECAM/MMIO stores (e.g., NVMe SQyTDBL doorbell writes) into outbound PCIe Flit TLPs, enforces IOMMU IOVA/PASID and ACS P2P policies, injects DDIO/TPH writes into CPU LLC ways, remaps MSI-X `0xFEE0_xxxx` writes via IRTE to Local x2APICs, and links OOB management via the PCH Southbridge.',
    specOverlays: [
      {
        specName: 'PCI Express Technology (MindShare)',
        sectionRef: 'Chapter 2 (Root Complex, Host Bridge, Internal Bus 0 & Root Ports)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Host Bridge, Internal Bus 0, RCEC & Root Ports',
            description:
              'Appears to enumeration software as PCI Bus 0 hosting RCiEPs, RCEC, and Type 1 PCI-to-PCI bridge Root Ports.',
          },
        ],
        notes:
          'Acts on behalf of the CPU to generate ECAM configuration cycles, BAR MMIO writes, coherent DMA snoops, and interrupt routing.',
        sourceCitation: 'book-pcie-tech Ch. 2 (pp. 106-111, Fig. 2-6 to 2-9)',
      },
    ],
    sourceCitation:
      'book-pcie-tech Ch. 2 (pp. 106-111); pcie-base-6.0 Sec. 1.3.2 & 1.3.4 (pp. 105-108)',
  },
  {
    id: 'rc-host-bridge',
    name: 'Host Bridge & Coherent Mesh-to-PCIe Adapter',
    shortLabel: 'RC Host Bridge',
    category: 'interconnect-bridge',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-root-complex',
    zoneColor: '#0D9488',
    iconType: 'git-branch',
    visualArchetype: 'root-complex',
    specs: [
      { label: 'Mesh Interface', value: '512 GB/s Coherent Snoop + DDIO' },
      { label: 'ECAM Aperture', value: '256 MiB MMCFG (Buses 00h..FFh)' },
      { label: 'Split Queues', value: 'Posted / Non-Posted / Cpl FIFOs' },
      { label: 'Ordering Engine', value: 'PCIe Rule A2a/A2b RO=0 Fence' },
    ],
    summary:
      'Adapts coherent CPU mesh transactions to PCIe Bus 0 split-transaction Posted/Non-Posted/Completion credit queues with DDIO/TPH snoop filtering.',
    deepDetails:
      'Translates uncacheable CPU MMIO and 256 MiB ECAM stores into PCIe Memory and Type 0/Type 1 Configuration TLPs on Internal Bus 0. On inbound endpoint DMA traffic, maintains Posted, Non-Posted, and Completion credit FIFOs, enforces PCIe Producer-Consumer write-buffer flushing (ensuring prior Posted payload writes drain to coherent visibility before RO=0 CQE or MSI-X writes), and steers TPH/DDIO cache-line writes directly into the CPU LLC directory.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Host Bridge Coherent Snoop, DDIO & Credit Queue Control Register',
      subtitle: 'Mesh-to-PCIe Split-Transaction Adapter & Producer-Consumer Ordering Fence [31:00]',
      bitWidth: 32,
      fields: [
        {
          id: 'hb-ecam-en',
          name: 'ECAM_BUS0',
          msb: 31,
          lsb: 30,
          valueHex: '0x3',
          valueBin: '11',
          description: '256 MiB ECAM MMCFG decode enabled & Internal Bus 00h enumeration active.',
        },
        {
          id: 'hb-ddio-tph-mode',
          name: 'DDIO_TPH',
          msb: 29,
          lsb: 27,
          valueHex: '0x5',
          valueBin: '101',
          description: 'TPH Completer & DDIO Policy: 101b = Allocate 2 LLC Ways on Inbound MWr, 111b = ST Hit, 001b = Non-Alloc.',
        },
        {
          id: 'hb-snoop-state',
          name: 'SNOOP_DIR',
          msb: 26,
          lsb: 24,
          valueHex: '0x2',
          valueBin: '010',
          description: 'Coherent Mesh Snoop Filter: 010b = Directory Probe, 011b = Allocating Write, 000b = NS=1 Bypass.',
        },
        {
          id: 'hb-pr-credits',
          name: 'PR_CREDITS',
          msb: 23,
          lsb: 16,
          valueHex: '0x40',
          description: 'Available Inbound Posted Request (MWr/Msg) queue credits (64 entries).',
        },
        {
          id: 'hb-npr-credits',
          name: 'NPR_CREDITS',
          msb: 15,
          lsb: 8,
          valueHex: '0x20',
          description: 'Available Inbound Non-Posted Request (MRd/ATS) queue credits (32 entries).',
        },
        {
          id: 'hb-cpl-drain',
          name: 'RO0_FENCE',
          msb: 7,
          lsb: 0,
          valueHex: '0x01',
          description: 'Posted Write-Buffer Drain Fence status (0x0F = Flushed ahead of RO=0 CQE/MSI-X).',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 1.3.2 (Root Complex), Section 2.4.1 (Ordering) & Section 6.17.4 (TPH Completer)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Posted / Non-Posted / Completion Ordering (Table 2-42)',
            description:
              'Host Bridge flushes prior Posted DMA payload buffers before allowing RO=0 CQE or MSI-X Posted writes to become globally visible.',
          },
          {
            name: 'TPH Completer Capability (PXDCAP2)',
            description:
              'Processes TLP Processing Hints (PH[1:0]) and Steering Tags to target specific CPU LLC slices via DDIO.',
          },
        ],
        notes:
          'Bridges the cache-coherent CPU mesh protocol to non-coherent/split-transaction PCIe 6.0 Flit domains.',
        sourceCitation:
          'pcie-base-6.0 Sec. 1.3.2 (p. 105), Sec. 2.4.1 (pp. 222-223), Sec. 6.17.4 (p. 780); book-pcie-tech Ch. 2 (pp. 106-111)',
      },
    ],
    sourceCitation:
      'book-pcie-tech Ch. 2 (pp. 106-111); pcie-base-6.0 Sec. 1.3.2, 2.4.1 & 6.17.4 (pp. 105, 222-223, 780)',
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
    visualArchetype: 'security-hsm',
    specs: [
      { label: 'Remap Architecture', value: '2-Stage ATPT (IOVA -> HPA)' },
      { label: 'PASID & ATS', value: '20-bit PASID + AT[1:0] TA' },
      { label: 'IOTLB Geometry', value: '4K / 2M / 1G Multi-Context' },
      { label: 'Protection Scope', value: 'Per-BDF Domain Isolation' },
    ],
    metrics: [
      {
        label: 'Page Size',
        shortLabel: '4K/2M IOTLB',
        value: '4 KiB vs 2 MiB / 1 GiB IOTLB reach',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: '2 MiB HugePage DMA mappings + endpoint ATS ATC cut IOMMU radix table walk stalls',
        sourceCitation: 'pcie-base-6.0 Sec. 10.1 (p. 1469), Sec. 6.20 (pp. 791-793)',
      },
      {
        label: 'PASID Width',
        shortLabel: '20-bit PASID',
        value: '20-bit PASID (1M address spaces)',
        category: 'capacity',
        benchmarkNote: 'Pairs with PCIe Requester BDF to isolate multi-tenant DMA and block rogue memory access',
        sourceCitation: 'pcie-base-6.0 Sec. 6.20 (pp. 791-793)',
      },
    ],
    summary:
      'Translates device IOVA/PASID DMA requests to HPA, services ATS Translation Requests, caches mappings in IOTLB, and blocks rogue DMA.',
    deepDetails:
      'Processes I/O device DMA addresses as handles/IOVAs (optionally qualified with a 20-bit PASID) to translate into host physical addresses (HPA) or validated P2P BAR apertures, enforce Read/Write access permissions, and isolate misprogrammed endpoints. Caches hot translations in a multi-page-size IOTLB and acts as the PCIe Address Translation Services (ATS) Translation Agent (TA).',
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
          'Limits destructiveness of misprogrammed DMA Functions, enables scatter/gather, virtualization, and P2P validation.',
        sourceCitation:
          'pcie-base-6.0 Sec. 10.1 (p. 1469), Sec. 6.20 (pp. 791-793); book-pcie-tech (p. 237)',
      },
    ],
    sourceCitation: 'pcie-base-6.0 Sec. 10.1 (p. 1469), Sec. 6.20 (pp. 791-793)',
  },
  {
    id: 'iommu-second-stage-tables',
    name: 'IOMMU Second-Stage Translation Tables (GPA->HPA / IOVA->HPA)',
    shortLabel: 'IOMMU Stage-2 Tables',
    category: 'translation-table',
    planeTags: ['in-band-data', 'security-crypto'],
    parentId: 'host-iommu',
    zoneColor: '#0F766E',
    iconType: 'table',
    layerKind: 'physical-chassis',
    elevationTier: 0,
    visualArchetype: 'register-bank',
    specs: [
      { label: 'Lookup Key', value: 'PCIe Requester BDF (PF/VF) + PASID' },
      { label: 'Stage-2 Map', value: 'Guest PA (GPA) / IOVA -> Host PA (HPA)' },
      { label: 'ATS Support', value: 'Translation Agent (TA) -> Endpoint ATC' },
      { label: 'ACS Enforced', value: 'Blocks Rogue GPA->HPA Peer MMIO' },
    ],
    summary:
      'Hardware IOMMU Translation Agent (TA) multi-level radix tables translating SR-IOV VF / passthrough Guest Physical Addresses (GPAs) and host IOVAs into validated Host Physical Addresses (HPAs).',
    deepDetails:
      'Indexed by PCIe Requester ID (Bus/Device/Function or ARI Function Number) and optional 20-bit PASID, Second-Stage (nested/S2) I/O page tables reside in host DDR5 and are programmed by Linux VFIO/iommufd or the DMA-API driver. When a directly assigned NVMe VF or GPU VF issues a DMA Memory Read/Write using a Guest Physical Address (GPA), ACS redirects untranslated upstream TLPs to the IOMMU Translation Agent, which walks these tables (or hits IOTLB / services ATS Translation Requests with AT=01b) to translate GPA->HPA and prevent any guest GPA from aliasing onto another tenant memory or peer HPA MMIO aperture.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'IOMMU Second-Stage DMA Remapping Tables (BDF + GPA/IOVA -> HPA)',
      subtitle: 'Hardware VT-d / AMD-Vi Stage-2 Context & Radix Translation Entries per PF/VF',
      sourceColumnLabel: 'BDF / Domain / GPA or IOVA',
      targetColumnLabel: 'Validated Host PA (HPA)',
      metaColumnLabel: 'Perms / ATS / Isolation',
      entries: [
        {
          id: 's2-iommu-vf1-sq',
          sourceKey: 'VF1 (03:00.1) GPA 0x1000_0000',
          sourceHex: 'VM-A S2',
          targetValue: 'HPA 0x2_4000_0000',
          targetHex: 'RW 4K',
          meta: 'Guest NVMe VF IOSQ/IOCQ (IOTLB Hit)',
          status: 'hit',
        },
        {
          id: 's2-iommu-vf1-dma',
          sourceKey: 'VF1 (03:00.1) GPA 0x2004_0000',
          sourceHex: 'ATS AT=10b',
          targetValue: 'HPA 0x2_5004_0000',
          targetHex: 'RW 2M',
          meta: 'Guest DMA payload (ATS Translated in ATC)',
          status: 'valid',
        },
        {
          id: 's2-iommu-gpu-p2p',
          sourceKey: 'VF1 (03:00.1) GPA 0x3800_0000',
          sourceHex: 'VM-B S2',
          targetValue: 'HPA GPU BAR1 0x200_4000_0000',
          targetHex: 'P2P RW',
          meta: 'VM-B NVMe VF -> 1:1 GPU BAR1 GDS P2P',
          status: 'valid',
        },
        {
          id: 's2-iommu-spdk',
          sourceKey: 'PF1 (04:00.0) IOVA 0x0_4000_0000',
          sourceHex: 'SPDK VFIO',
          targetValue: 'HPA 0x3_0000_0000',
          targetHex: 'RW 2M',
          meta: 'SPDK Ring-3 pinned hugepage DMA buffer',
          status: 'valid',
        },
        {
          id: 's2-iommu-fault',
          sourceKey: 'VF1 (03:00.1) GPA 0xFE00_9000',
          sourceHex: 'ACS REDIR',
          targetValue: 'BLOCKED (No Stage-2 PTE)',
          targetHex: 'FAULT',
          meta: 'Cross-tenant peer HPA MMIO access blocked',
          status: 'invalidated',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.12.4 (ACS Redirect & GPAs), Section 6.20 (PASID) & Chapter 10 Sec. 10.1-10.2 (ATS)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Translation Agent (TA) GPA -> HPA Translation',
            description:
              'Translates untranslated GPA/IOVA DMA requests from VM-assigned Functions into validated HPAs and services ATS Translation Requests (AT=01b).',
          },
          {
            name: 'ACS Redirect Isolation Boundary',
            description:
              'Forces untranslated upstream requests from assigned Functions through the TA so GPAs cannot inadvertently match peer HPA MMIO ranges.',
          },
        ],
        notes:
          'Combined with PCIe ACS, guarantees strict multi-tenant DMA memory isolation for SR-IOV NVMe and GPU Virtual Functions.',
        sourceCitation:
          'pcie-base-6.0 Sec. 6.12.3-6.12.4 (pp. 751-754), Sec. 6.20 (pp. 791-793), Sec. 10.1-10.2 (pp. 1469-1488)',
      },
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11, Section 11.2.2 (I/O — SR-IOV & Intel VT-d / AMD-Vi IOMMU)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Intel VT-d / AMD-Vi I/O MMU Virtualization',
            description:
              'Enables guest VMs to access SR-IOV and pass-through devices directly without a host software I/O proxy.',
          },
        ],
        notes:
          'Removes QEMU/hypervisor from the storage and GPU DMA data path.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 594)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 6.12.4 (pp. 753-754), Sec. 10.1-10.2 (pp. 1469-1488); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 594)',
  },
  {
    id: 'host-dma-engine',
    name: 'Root Port DMA & TLP Prefix Dispatcher',
    shortLabel: 'RC DMA Engine',
    category: 'interconnect-unit',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-root-complex',
    zoneColor: '#10B981',
    iconType: 'arrow-left-right',
    visualArchetype: 'controller-asic',
    specs: [
      { label: 'TLP Operations', value: '64b MRd / MWr / CplD / Msg' },
      { label: 'MPS / MRRS', value: '512B Payload / 4 KiB Read Req' },
      { label: 'Requester Tags', value: '10-bit / 14-bit Extended Tags' },
      { label: 'PASID Encoding', value: 'Prefix 0x91 / Flit OHC-A1' },
    ],
    summary:
      'Parses inbound DMA MRd/MWr/PASID TLPs from Root Ports toward IOMMU/LLC and dispatches MSI-X memory writes toward interrupt remapping.',
    deepDetails:
      'Handles upstream PCIe Memory Read (MRd), Memory Write (MWr), and optional PASID/TPH-qualified TLPs arriving from NVMe and GPU endpoints, extracts Requester BDF + 20-bit PASID metadata for IOMMU lookup, and steers `0xFEE0_xxxx` DWORD MSI-X writes to the interrupt remapping pipeline.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'PCIe Inbound DMA PASID TLP Prefix (Non-Flit / OHC-A1)',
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
    id: 'rc-msix-router',
    name: 'RCEC & MSI-X Interrupt Remapping Unit (IRTE -> LAPIC)',
    shortLabel: 'RCEC & MSI-X Router',
    category: 'interrupt-controller',
    planeTags: ['control-admin', 'security-crypto', 'mutation-fault'],
    parentId: 'host-root-complex',
    zoneColor: '#0891B2',
    iconType: 'radio',
    visualArchetype: 'register-bank',
    specs: [
      { label: 'MSI-X Window', value: 'Posted MWr to 0xFEE0_xxxx' },
      { label: 'IRTE Capacity', value: '64K Entries + SVT BDF Verify' },
      { label: 'Event Collector', value: 'RCEC ExtCap 0007h (AER / PME)' },
      { label: 'CPU Delivery', value: 'x2APIC Physical / Logical IRQ' },
    ],
    summary:
      'Intercepts PCIe Posted MWr TLPs to 0xFEE0_xxxx, verifies Source-ID against 64K IRTE entries, collects RCiEP AER/PME events via RCEC, and signals CPU Local x2APICs.',
    deepDetails:
      'Combines the Interrupt Remapping Unit (IRTE lookup + Source Validation Type checking on Requester BDF) with the PCIe Root Complex Event Collector (RCEC, Extended Capability ID 0007h). Translates inbound 1-DW Posted MSI-X writes (`0xFEE0_xxxx`, RO=0, NS=0) into target CPU core Local x2APIC interrupt vectors (or Posted-Interrupt descriptors for VMs), dropping spoofed BDF interrupt writes while aggregating RCiEP error/PME messages.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Interrupt Remapping Table (IRTE) & RCEC Event Collector Map',
      subtitle: 'Inbound PCIe MSI-X 0xFEE0_xxxx + RCEC ExtCap 0007h -> Validated CPU x2APIC Vectors',
      sourceColumnLabel: 'MSI-X Addr / Handle / RCEC',
      targetColumnLabel: 'Target LAPIC & Vector',
      metaColumnLabel: 'SVT BDF Verification',
      entries: [
        {
          id: 'irte-entry-0',
          sourceKey: '0xFEE0_0000 | Handle 0x0000',
          sourceHex: 'BDF 03:00.0',
          targetValue: 'LAPIC 0x00 · Vec 0x31',
          targetHex: 'Core 0 ISR',
          meta: 'SVT Exact Match (NVMe Admin CQ0)',
          status: 'valid',
        },
        {
          id: 'irte-entry-1',
          sourceKey: '0xFEE0_1000 | Handle 0x0001',
          sourceHex: 'BDF 03:00.0',
          targetValue: 'LAPIC 0x01 · Vec 0x32',
          targetHex: 'Core 1 ISR',
          meta: 'SVT Exact Match (NVMe I/O CQ1)',
          status: 'hit',
        },
        {
          id: 'irte-entry-2',
          sourceKey: '0xFEE0_2000 | Handle 0x0002',
          sourceHex: 'BDF 05:00.0',
          targetValue: 'LAPIC 0x08 · Vec 0x41',
          targetHex: 'Core 8 ISR',
          meta: 'SVT Exact Match (GPU GDS Copy Done)',
          status: 'valid',
        },
        {
          id: 'irte-entry-3',
          sourceKey: 'RCEC ExtCap 0007h (Bus 00h)',
          sourceHex: 'RCiEP Bitmap',
          targetValue: 'LAPIC 0x00 · Vec 0xE1',
          targetHex: 'AER / PME',
          meta: 'RCiEP ERR_COR / ERR_NONFATAL Collector',
          status: 'valid',
        },
        {
          id: 'irte-entry-4',
          sourceKey: '0xFEE0_1000 | Spoof 09:00.0',
          sourceHex: 'SID FAULT',
          targetValue: 'BLOCKED (IRTE SVT)',
          targetHex: 'Dropped',
          meta: 'BDF Mismatch != 03:00.0 — IRQ Blocked',
          status: 'invalidated',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 1.3.4, Section 6.1.4.4 (MSI-X) & Section 7.9.10 (RCEC ExtCap 0007h)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'MSI-X 1-DW Posted Memory Write (0xFEE0_xxxx)',
            size: '4 B Data, Byte Enables=1111b',
            description:
              'Carries interrupt handle/vector data with RO=0b and NS=0b to order strictly behind prior CQE and data DMA writes.',
          },
          {
            name: 'RCEC Endpoint Association (ExtCap 0007h)',
            offset: '04h..0Ch',
            description:
              'Associates Bus 0 RCiEPs (and RCEC Next/Last Bus ranges) for centralized AER error and PME interrupt delivery.',
          },
        ],
        notes:
          'Hardware Source-ID validation in IRTE prevents compromised PCIe endpoints from injecting forged APIC interrupts.',
        sourceCitation:
          'pcie-base-6.0 Sec. 1.3.4 (p. 108), Sec. 6.1.4.4 (p. 664), Sec. 7.9.10 Fig. 7-269..271 (pp. 1227-1229); book-pcie-tech Ch. 17 Fig. 17-4 (pp. 799-801)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 1.3.4, 6.1.4.4 & 7.9.10 (pp. 108, 664, 1227-1229); book-pcie-tech Ch. 17 (pp. 799-801)',
  },
  {
    id: 'rc-root-ports',
    name: 'PCIe 6.0 Root Ports (RP0..RP3) & ACS P2P Router',
    shortLabel: 'PCIe 6.0 Root Ports',
    category: 'interconnect-port',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto', 'mutation-fault'],
    parentId: 'host-root-complex',
    zoneColor: '#14B8A6',
    iconType: 'router',
    visualArchetype: 'switch-fabric',
    specs: [
      { label: 'Bridge Header', value: '4× x16 Type 1 PCI-PCI Bridges' },
      { label: 'Bus Routing', value: 'Pri=00h · Sec/Sub Bus Windows' },
      { label: 'ACS Capability', value: 'ExtCap 000Dh (SV/TB/RR/CR/DT)' },
      { label: 'Containment', value: 'Hot-Plug + DPC Fault Isolation' },
    ],
    summary:
      'Type 1 PCI-to-PCI bridge Root Ports (RP0..RP3) implementing Secondary/Subordinate bus routing, 64-bit BAR apertures, and ACS P2P Redirect/Direct control.',
    deepDetails:
      'Each Root Port instantiates a Type 1 PCI Configuration Space Header on Internal Bus 0 (Primary Bus = 00h), defining a downstream hierarchy segment bounded by Secondary and Subordinate Bus Numbers and Non-Prefetchable / 64-bit Prefetchable Memory Base-Limit windows. Implements Access Control Services (ACS Extended Capability 000Dh) to validate upstream Requester BDFs (Source Validation) and either redirect Peer-to-Peer requests through the IOMMU (`ACS_RR=1`) or permit high-speed Direct Translated P2P (`ACS_DT=1`, `AT=10b`) between NVMe SSDs and AI GPU BAR1.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'Root Port Type 1 Bus Numbers (18h) & ACS Control (ExtCap 000Dh + 06h)',
      subtitle: 'RP0 Hierarchy Window [Pri=00h, Sec=01h..Sub=08h] & Peer-to-Peer ACS Policy Bits',
      bitWidth: 32,
      fields: [
        {
          id: 'rp-sub-bus',
          name: 'SUB_BUS',
          msb: 31,
          lsb: 24,
          valueHex: '0x08',
          description: 'Type 1 Offset 1Ah: Highest downstream Subordinate Bus Number claimed by RP0 (08h).',
        },
        {
          id: 'rp-sec-bus',
          name: 'SEC_BUS',
          msb: 23,
          lsb: 16,
          valueHex: '0x01',
          description: 'Type 1 Offset 19h: Immediate downstream Secondary Bus Number below RP0 (01h).',
        },
        {
          id: 'rp-pri-bus',
          name: 'PRI_BUS',
          msb: 15,
          lsb: 8,
          valueHex: '0x00',
          description: 'Type 1 Offset 18h: Root Complex Internal Bus Number (00h).',
        },
        {
          id: 'rp-acs-rsvd',
          name: 'IO_BLK',
          msb: 7,
          lsb: 7,
          valueHex: '0x0',
          valueBin: '0',
          description: 'ACS Control[7]: ACS I/O Request Blocking Enable.',
        },
        {
          id: 'rp-acs-dt',
          name: 'ACS_DT',
          msb: 6,
          lsb: 6,
          valueHex: '0x1',
          valueBin: '1',
          description: 'ACS Control[6]: Direct Translated P2P Enable (1b routes AT=10b GDS P2P directly without IOMMU bounce).',
        },
        {
          id: 'rp-acs-ec',
          name: 'ACS_EC',
          msb: 5,
          lsb: 5,
          valueHex: '0x0',
          valueBin: '0',
          description: 'ACS Control[5]: P2P Egress Control Enable.',
        },
        {
          id: 'rp-acs-uf',
          name: 'ACS_UF',
          msb: 4,
          lsb: 4,
          valueHex: '0x1',
          valueBin: '1',
          description: 'ACS Control[4]: Upstream Forwarding Enable for redirected P2P validation.',
        },
        {
          id: 'rp-acs-cr',
          name: 'ACS_CR',
          msb: 3,
          lsb: 3,
          valueHex: '0x1',
          valueBin: '1',
          description: 'ACS Control[3]: P2P Completion Redirect Enable (prevents RO=0 Cpl passing redirected Req).',
        },
        {
          id: 'rp-acs-rr',
          name: 'ACS_RR',
          msb: 2,
          lsb: 2,
          valueHex: '0x0',
          valueBin: '0',
          description: 'ACS Control[2]: P2P Request Redirect Enable (0b = Direct P2P allowed, 1b = Force IOMMU Redirect).',
        },
        {
          id: 'rp-acs-tb-sv',
          name: 'TB_SV',
          msb: 1,
          lsb: 0,
          valueHex: '0x3',
          valueBin: '11',
          description: 'ACS Control[1:0]: Bit 1 Translation Blocking + Bit 0 Source Validation (checks BDF in [SEC..SUB]).',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Technology (MindShare)',
        sectionRef: 'Chapter 1, Figure 1-12 (PCI Configuration Header Type 1 — Bridge, p. 28)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Primary / Secondary / Subordinate Bus & Memory Base/Limit',
            offset: '18h..2Ch',
            description:
              'Defines ID-routing bus range [Secondary..Subordinate] and 32/64-bit Memory Base/Limit windows decoded by each Root Port.',
          },
        ],
        notes:
          'Converts Type 1 Configuration Requests into Type 0 Requests when target Bus == Secondary Bus.',
        sourceCitation: 'book-pcie-tech Ch. 1 Fig. 1-12 (pp. 27-28), Ch. 3 (pp. 100-104)',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.12 & Section 7.7.11 (ACS Extended Capability 000Dh)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'ACS Control Register (SV, TB, RR, CR, UF, EC, DT)',
            offset: 'ACS + 06h',
            bits: '6:0',
            access: 'RW',
            description:
              'Governs Root Port source bus verification, P2P request/completion redirection to IOMMU, and AT=10b Direct Translated P2P.',
          },
        ],
        notes:
          'Critical for balancing strict multi-tenant IOMMU security with full-rate 128 GB/s GPUDirect Storage P2P transfers.',
        sourceCitation: 'pcie-base-6.0 Sec. 6.12 (pp. 751-758), Sec. 7.7.11 Fig. 7-133..134 (pp. 1083-1086)',
      },
    ],
    sourceCitation:
      'book-pcie-tech Ch. 1 Fig. 1-12 (pp. 27-28); pcie-base-6.0 Sec. 6.12 & 7.7.11 (pp. 751-758, 1083-1086)',
  },
  {
    id: 'rc-pch-southbridge',
    name: 'Platform Controller Hub (PCH) / Southbridge Sideband I/O',
    shortLabel: 'PCH / Southbridge',
    category: 'sideband-hub',
    planeTags: ['oob-management', 'control-admin', 'security-crypto'],
    parentId: 'host-root-complex',
    zoneColor: '#F59E0B',
    iconType: 'circuit-board',
    visualArchetype: 'bmc-module',
    specs: [
      { label: 'RC Uplink', value: 'DMI 4.0 x8 (16 GB/s Internal)' },
      { label: '2-Wire Sideband', value: 'SMBus / I2C Master (400 kHz)' },
      { label: 'BMC Link', value: 'eSPI 66 MHz Quad-I/O + OOB' },
      { label: 'Boot Firmware', value: 'Dual-QSPI UEFI BIOS Flash' },
    ],
    summary:
      'Platform Southbridge / PCH integrating SMBus/I2C sideband master, Dual-SPI UEFI boot flash controller, slot PERST#/PWRBRK# GPIOs, and eSPI link to the BMC.',
    deepDetails:
      'Aggregates platform low-speed management, boot, and sideband interfaces off the Root Complex: a 66 MHz Enhanced SPI (eSPI) tunnel carrying Virtual Wires, OOB MCTP frames, and Flash Access to the Baseboard Management Controller (BMC); a 400 kHz 2-Wire SMBus/I2C master with CRC-8 PEC reaching NVMe SSD management endpoints; write-protected SPI NOR flash storing UEFI EDKII firmware; and platform PERST#/PWRBRK# reset/power-loss sequencing.',
    defaultStateVisual: {
      kind: 'BitfieldStrip',
      title: 'PCH Southbridge Sideband Status: SPI BIOS Lock, eSPI & SMBus Master',
      subtitle: 'Platform Controller Hub OOB Tunnel, SMBus PEC & Slot Reset Control [31:00]',
      bitWidth: 32,
      fields: [
        {
          id: 'pch-spi-bios-lock',
          name: 'BIOS_WP',
          msb: 31,
          lsb: 28,
          valueHex: '0x9',
          valueBin: '1001',
          description: 'SPI UEFI Flash Write-Protect & SMM BIOS Lock Enable (prevents unauthorized runtime flash writes).',
        },
        {
          id: 'pch-espi-ch-sts',
          name: 'ESPI_CH',
          msb: 27,
          lsb: 20,
          valueHex: '0x1F',
          description: 'Active 66 MHz eSPI channels to BMC (Peripheral, Virtual Wire, OOB MCTP, Flash Access, Alert#).',
        },
        {
          id: 'pch-smbus-clk',
          name: 'SMB_FREQ',
          msb: 19,
          lsb: 16,
          valueHex: '0x4',
          valueBin: '0100',
          description: '2-Wire SMBus / I2C Host Controller clock rate (4h = 400 kHz Fast Mode; 1h = 100 kHz).',
        },
        {
          id: 'pch-smbus-pec',
          name: 'SMB_PEC',
          msb: 15,
          lsb: 12,
          valueHex: '0x1',
          valueBin: '0001',
          description: 'Hardware SMBus CRC-8 Packet Error Checking (PEC) appended on MCTP/VPD frames.',
        },
        {
          id: 'pch-perst-gpio',
          name: 'PERST_N',
          msb: 11,
          lsb: 8,
          valueHex: '0xF',
          valueBin: '1111',
          description: 'EDSFF Bay PERST# Deasserted (1111b = Slots Active) & PWRBRK# emergency power-break armed.',
        },
        {
          id: 'pch-rtc-tco-wdt',
          name: 'TCO_WDT',
          msb: 7,
          lsb: 0,
          valueHex: '0x01',
          description: 'Total Cost of Ownership (TCO) hang watchdog & ACPI 24-bit PM timer active.',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'PCI Express Technology (MindShare)',
        sectionRef: 'Chapter 1 (South Bridge / ICH Evolution, pp. 12-14) & Chapter 2 (Root Complex, pp. 106-109)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'PCH / Southbridge Low-Speed I/O Aggregation',
            description:
              'Bridges SPI boot ROM, SMBus/I2C sideband, system management interrupts, and BMC management buses into the Root Complex.',
          },
        ],
        notes:
          'Decouples 3.3V/1.8V sideband and boot peripherals from the 64.0 GT/s PAM4 CPU Root Ports.',
        sourceCitation: 'book-pcie-tech Ch. 1 (pp. 12-14), Ch. 2 (pp. 106-109)',
      },
      {
        specName: 'NVM Express Management Interface Specification, Revision 2.2',
        sectionRef: 'Section 1.3.1 (Out-of-Band 2-Wire SMBus/I2C) & Section 3.2 (MCTP)',
        requirementLevel: 'optional',
        fieldsOrRegisters: [
          {
            name: '2-Wire SMBus / I2C Sideband Port (100/400 kHz)',
            description:
              'Carries MCTP-over-SMBus and Appendix A Basic Management frames to NVMe drive bays independently of PCIe link state.',
          },
        ],
        notes:
          'Coordinates SMBus arbitration and eSPI OOB tunneling with the Baseboard Management Controller.',
        sourceCitation: 'nvme-mi Sec. 1.3.1 (pp. 14-16), Sec. 3.2 (pp. 45-48)',
      },
    ],
    sourceCitation:
      'book-pcie-tech Ch. 1-2 (pp. 12-14, 106-109); nvme-mi Sec. 1.3.1 & 3.2 (pp. 14-16, 45-48)',
  },
  {
    id: 'host-bmc',
    name: 'Baseboard Management Controller (BMC)',
    shortLabel: 'Host BMC',
    category: 'management-controller',
    planeTags: ['oob-management', 'security-crypto'],
    parentId: 'host-tier-hardware',
    zoneColor: '#F59E0B',
    iconType: 'activity',
    layerKind: 'physical-chassis',
    elevationTier: 0,
    visualArchetype: 'bmc-module',
    specs: [
      { label: 'Service SoC', value: 'Autonomous ARM RoT + Dedicated NIC' },
      { label: 'MCTP Bindings', value: 'SMBus 400 kHz / I3C / PCIe VDM' },
      { label: 'PCH Uplink', value: 'eSPI 66 MHz Quad-I/O + Alert#' },
      { label: 'Fleet Protocols', value: 'NVMe-MI 2.2 · SPDM · Redfish' },
    ],
    summary:
      'Out-of-band server management controller connected to PCH via eSPI and to NVMe bays via SMBus/I2C & PCIe VDM for NVMe-MI telemetry, VPD, and SPDM.',
    deepDetails:
      'Operates independently of the host CPU and OS kernel on auxiliary standby power (3.3Vaux) as an NVMe-MI Management Controller and platform Root-of-Trust partner. Interfaces with the PCH Southbridge over 66 MHz eSPI, sends MCTP Request Messages over 2-Wire (SMBus/I2C/I3C) or PCIe VDM to NVMe Management Endpoints (ME), handles Asynchronous Event Messages (AEM), and reads SMBus Appendix A Basic Management health (address D4h) and VPD/FRU inventory.',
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
