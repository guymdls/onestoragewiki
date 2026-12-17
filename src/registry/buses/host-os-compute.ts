import type { BusLink } from '../../schema/atlas';

export const buses: BusLink[] = [
  {
    id: 'bus-app-to-vfs',
    fromEntityId: 'host-user-app',
    toEntityId: 'host-vfs-page-cache',
    plane: 'in-band-data',
    label: 'POSIX / VFS Buffered I/O & Page Cache',
    protocolLayers: ['POSIX Syscall (read/write/fsync/mmap)', 'VFS Inode/Extent', 'Linux Page Cache'],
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
    protocolLayers: ['Virtual Address (48-bit VA)', 'L1/L2 TLB Lookup', 'CR3 Page Table Walk'],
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
    label: 'Host Physical Memory Access (SQ/CQ/Buffers)',
    protocolLayers: ['Host Physical Address (HPA)', 'LLC Miss / Writeback', 'DDR Memory Bus'],
    summary:
      'MMU page-table walks and CPU cache-line fills/evictions access physical DRAM pages storing user buffers, page tables, and queues.',
    specOverlays: [
      {
        specName: "Computer Systems: A Programmer's Perspective, 3rd Ed.",
        sectionRef: 'Chapter 9, Section 9.7 (Memory Controller & Page Tables)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Physical Address (PA) & PTE Fetch',
            description:
              'Shared DDR memory controller services LLC misses and 4-level page-table entry reads from DRAM.',
          },
        ],
        notes:
          'Write-back cache lines drain through store buffers and LLC to DRAM under hardware coherence.',
        sourceCitation:
          'book-csapp-3e Ch. 9 Sec. 9.7 (pp. 862-863); book-hennessy-patterson-5e Ch. 5 Sec. 5.2 (pp. 381-382)',
      },
    ],
    sourceCitation:
      'book-csapp-3e Ch. 9 Sec. 9.7 (pp. 862-863); book-hennessy-patterson-5e Ch. 5 Sec. 5.2 (pp. 381-382)',
  },
  {
    id: 'bus-nvme-drv-to-dram',
    fromEntityId: 'host-nvme-driver',
    toEntityId: 'host-dram-memory',
    plane: 'in-band-data',
    label: 'SQE, Shadow Doorbell & PRP/SGL Ring Buffers',
    protocolLayers: ['64B NVMe SQE', '16B NVMe CQE', 'PRP1/PRP2 / SGL Segment', 'Shadow Doorbell / EventIdx'],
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
    id: 'bus-iommu-to-dram',
    fromEntityId: 'host-iommu',
    toEntityId: 'host-dram-memory',
    plane: 'in-band-data',
    label: 'IOVA-Translated DMA Read/Write to Host RAM',
    protocolLayers: ['Translated HPA', 'Coherent Root Complex Fabric', 'DDR Memory Controller'],
    summary:
      'After IOVA/PASID permission check and translation, inbound PCIe DMA reads/writes target Host DRAM (snooping CPU LLC for coherence).',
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
    id: 'bus-dma-to-cpu-irq',
    fromEntityId: 'host-dma-engine',
    toEntityId: 'host-cpu-core',
    plane: 'control-admin',
    label: 'MSI-X Vector Interrupt Delivery',
    protocolLayers: ['PCIe MWr MSI-X TLP', 'IOMMU Interrupt Remap', 'Local APIC / CPU Core ISR'],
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
    id: 'bus-bmc-to-nvme-mi',
    fromEntityId: 'host-bmc',
    toEntityId: 'nvme-mi-mctp-transport',
    plane: 'oob-management',
    label: 'MCTP over SMBus/I2C (100/400kHz) & PCIe VDM',
    protocolLayers: ['SMBus/I2C/I3C or PCIe VDM', 'MCTP Packet Header', 'NVMe-MI Message + CRC-32C'],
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
