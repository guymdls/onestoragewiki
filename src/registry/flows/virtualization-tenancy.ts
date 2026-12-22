import type { Flow } from '../../schema/atlas';

export const flows: Flow[] = [
  // =========================================================================
  // 1. Bare-Metal Application -> Kernel Storage Stack vs. SPDK Polled Driver
  // =========================================================================
  {
    id: 'flow-baremetal-app-nvme',
    title: 'Bare-Metal I/O: Kernel Stack (io_uring/blk-mq/nvme.ko) vs. SPDK Polled Driver',
    domain: 'host-virtualization',
    summary:
      'Traces a single 4 KiB bare-metal NVMe Read/Write from a dedicated tenant workload with zero hypervisor layer, comparing the standard Linux io_uring/blk-mq/nvme.ko interrupt path against an SPDK user-space VFIO polled-mode driver.',
    triggerPaths: ['bare-metal-io'],
    parameters: [
      {
        id: 'ioStackMode',
        label: 'I/O Stack Mode',
        type: 'enum',
        defaultValue: 'kernel-iouring',
        options: [
          {
            value: 'kernel-iouring',
            label: 'Kernel Stack (io_uring / blk-mq / nvme.ko)',
            description:
              'Standard Linux kernel submission through blk-mq, DMA mapping API, and MSI-X interrupt completion',
          },
          {
            value: 'spdk-polled',
            label: 'SPDK User-Space Polled (VFIO / Direct BAR0)',
            description:
              'Kernel-bypass Ring 3 NVMe driver via vfio-pci writing BAR0 doorbells directly and busy-polling CQE Phase Tags',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'step-bm-tenant-entry',
        title: 'Bare-Metal Tenant Dispatches Native Storage I/O (No Hypervisor)',
        explanation:
          'On a bare-metal host, a single tenant owns the physical CPU cores, native CR3 page tables, and PCIe NVMe controller directly—eliminating VM-exits, EPT second-level paging, and hypervisor I/O proxies. Depending on the selected stack, the workload either submits through Linux io_uring/blk-mq or bypasses the kernel entirely via an SPDK user-space reactor.',
        focusEntityId: 'virt-bare-metal-tenant',
        activeEntityIds: [
          'virt-bare-metal-tenant',
          'host-user-app',
          'host-app-spdk-userspace',
        ],
        activeLinkIds: ['bus-baremetal-to-user-app', 'bus-baremetal-to-spdk'],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-bare-metal-tenant',
            kind: 'MappingTable',
            summary: 'Bare-metal tenant holds exclusive physical CPU & NVMe PF ownership (0 VM-exits)',
            mappingUpdates: [
              {
                entryId: 'bm-own-cpu',
                status: 'hit',
                meta: 'Native Ring 3/0 Execution · No VMX Non-Root Layer',
                mutated: true,
              },
              {
                entryId: 'bm-own-nvme',
                status: 'hit',
                meta: 'Exclusive NVMe PF Access (nvme.ko or SPDK VFIO)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Kernel Stack (io_uring / blk-mq)',
            condition: 'ioStackMode == kernel-iouring',
            targetStepId: 'step-bm-kernel-iouring-blkmq',
          },
          {
            label: 'SPDK User-Space Polled (VFIO)',
            condition: 'ioStackMode == spdk-polled',
            targetStepId: 'step-bm-spdk-vfio-sqe',
          },
        ],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 11, Section 11.6 (Table 11.7 Virtualization Comparisons)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Bare-Metal Execution Baseline',
                description:
                  'Single kernel owns all CPU, DRAM, and PCIe storage resources with zero hypervisor translation or guest-exit overhead.',
              },
            ],
            notes:
              'Serves as the low-latency performance baseline against which OS containers and hardware VMs are measured.',
            sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.6 Table 11.7 (pp. 634-636)',
          },
        ],
        sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.6 Table 11.7 (pp. 634-636)',
      },
      {
        id: 'step-bm-kernel-iouring-blkmq',
        title: 'App Enqueues io_uring SQE & Kernel blk-mq Allocates Per-CPU Tag',
        explanation:
          'The bare-metal application places an O_DIRECT 4 KiB I/O request into its mmap-shared io_uring submission ring (Tail 4->5) and crosses into Linux blk-mq. Skipping Page Cache buffering, blk-mq stages the bio on the local CPU software queue (ctx), allocates lockless sbitmap Tag 5 on hardware dispatch queue hctx0, and hands it to nvme.ko.',
        focusEntityId: 'host-blk-mq',
        activeEntityIds: [
          'virt-bare-metal-tenant',
          'host-user-app',
          'host-blk-mq',
          'host-nvme-driver',
        ],
        activeLinkIds: [
          'bus-baremetal-to-user-app',
          'bus-app-to-iouring-blkmq',
          'bus-blkmq-to-nvme-drv',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-user-app',
            kind: 'RingBuffer',
            summary: 'io_uring SQ Tail advances to 5 with 4 KiB O_DIRECT NVMe Read SQE',
            pointerUpdates: [{ pointerId: 'iouring-sq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQE 4K Direct',
                hex: '0x04',
                state: 'queued',
                meta: 'IORING_OP_READ O_DIRECT bare-metal',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-blk-mq',
            kind: 'RingBuffer',
            summary: 'blk-mq allocates lockless sbitmap Tag 5 on hctx0 -> nvme.ko',
            pointerUpdates: [{ pointerId: 'blkmq-tag-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'Tag 5 hctx0',
                hex: '0x05',
                state: 'active',
                meta: 'scheduler=none -> nvme_queue_rq()',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Map DMA & Ring Doorbell',
            condition: 'blk-mq request tagged for nvme.ko',
            targetStepId: 'step-bm-kernel-dma-doorbell',
          },
        ],
        whenParams: { ioStackMode: 'kernel-iouring' },
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 8 Sec. 8.3.8-8.3.9 & Chapter 9 Sec. 9.4.3 (blk-mq)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'io_uring + blk-mq Per-CPU Queueing',
                description:
                  'Shared user/kernel rings feed lockless per-CPU ctx queues mapped 1:1 to NVMe hardware I/O queues.',
              },
            ],
            notes:
              'NVMe devices typically run with blk-mq scheduler=none because hardware handles up to 64K queues without shared lock contention.',
            sourceCitation:
              'book-systems-perf-2e Ch. 8 Sec. 8.3.8-8.3.9 (pp. 405-406), Ch. 9 Sec. 9.4.3 (pp. 488-489)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 8 Sec. 8.3.8-8.3.9 (pp. 405-406), Ch. 9 Sec. 9.4.3 (pp. 488-489)',
      },
      {
        id: 'step-bm-kernel-dma-doorbell',
        title: 'nvme.ko Maps IOVA via DMA API, Stages 64B SQE & Rings BAR0 SQ1TDBL',
        explanation:
          'The kernel NVMe driver calls the Linux DMA Mapping API (dma_map_sg()) to obtain an IOMMU-mapped IOVA for the pinned user buffer, writes a 64-byte Read SQE (OPC=02h, PSDT=00b PRP, CID=0x0205) into IOSQ1 in Host DRAM, issues a write memory barrier, and rings uncacheable MMIO doorbell SQ1TDBL (BAR0+1008h) over PCIe 6.0.',
        focusEntityId: 'host-nvme-driver',
        activeEntityIds: [
          'host-iommu',
          'host-kernel-dma-api-iommu',
          'host-nvme-driver',
          'host-dram-memory',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
        ],
        activeLinkIds: [
          'bus-dma-api-to-iommu',
          'bus-nvme-drv-to-dma-api',
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iosq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-kernel-dma-api-iommu',
            kind: 'MappingTable',
            summary: 'DMA API programs IOMMU_DOMAIN_DMA IOVA mapping for NVMe PF0 (03:00.0)',
            mappingUpdates: [
              {
                entryId: 'dma-dom-nvme-pf0',
                status: 'hit',
                meta: 'dma_map_sg() Armed -> 4 KiB IOVA for PF0',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-nvme-driver',
            kind: 'BitfieldStrip',
            summary: 'nvme.ko builds 64B Read SQE CDW0 (OPC=0x02, PSDT=00b, CID=0x0205)',
            bitfieldUpdates: [
              { fieldId: 'nvme-drv-cdw0-opc', valueHex: '0x02', mutated: true },
              { fieldId: 'nvme-drv-cdw0-psdt', valueHex: '0x0', valueBin: '00', mutated: true },
              { fieldId: 'nvme-drv-cdw0-cid', valueHex: '0x0205', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: '64B Read SQE written to IOSQ1 and PRP1 staged in Host DRAM',
            cellUpdates: [
              {
                cellId: 'dram-page-0-2',
                state: 'queue',
                label: 'IOSQ1',
                hex: '0x80010',
                tooltip: 'Kernel nvme.ko 64B Read SQE CID=0x0205',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1TDBL MMIO store advances SQ1 Tail to 7 (slot 6 queued)',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 7 }],
            slotUpdates: [
              {
                index: 6,
                label: 'Read (02h)',
                hex: '0x02',
                state: 'queued',
                meta: 'CID=0205 Kernel SQ1TDBL',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Controller Fetches SQE & DMAs',
            condition: 'SQ1TDBL observed by NVMe controller',
            targetStepId: 'step-bm-nvme-dma-cqe',
          },
        ],
        whenParams: { ioStackMode: 'kernel-iouring' },
        specOverlays: [
          {
            specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
            sectionRef: 'Section 3.1.2 (SQyTDBL) & Section 3.4.1 (Command Processing)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SQ1TDBL (Submission Queue 1 Tail Doorbell)',
                offset: 'BAR0 + 1000h + (2 * (4 << CAP.DSTRD))',
                bits: '15:0',
                access: 'RW',
                value: '0x0007',
                description: 'Host MMIO store notifying controller of new SQEs in DRAM.',
              },
            ],
            notes:
              'Linux DMA API ensures scatter-gather IOVAs are valid in the IOMMU before the doorbell is rung.',
            sourceCitation:
              'nvme-pcie-transport Sec. 3.1.2 Fig. 5 & Sec. 3.4.1 (pp. 10-12); links-gpu-virtualization (Linux Dynamic DMA Mapping Guide)',
          },
        ],
        sourceCitation:
          'nvme-pcie-transport Sec. 3.1.2 & 3.4.1 (pp. 10-12); nvm-command-set Sec. 3.3.4 (pp. 48-51); links-gpu-virtualization (Linux Dynamic DMA Mapping Guide)',
      },
      {
        id: 'step-bm-spdk-vfio-sqe',
        title: 'SPDK Reactor Maps Hugepages via VFIO & Writes 64B SQE in User Space',
        explanation:
          'In SPDK kernel-bypass mode, the NVMe PF is unbound from nvme.ko and bound to vfio-pci. At startup, SPDK pins 2 MiB/1 GiB hugepages and registers their IOVA->HPA mappings through VFIO into the IOMMU. On each I/O, the lockless Ring 3 reactor writes the 64B Read SQE directly into user-space hugepage IOSQ memory with zero syscalls and zero VFS/blk-mq traversal.',
        focusEntityId: 'host-app-spdk-userspace',
        activeEntityIds: [
          'virt-bare-metal-tenant',
          'host-app-spdk-userspace',
          'host-kernel-vfio',
          'iommu-second-stage-tables',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-baremetal-to-spdk',
          'bus-spdk-to-dram',
          'bus-spdk-to-vfio',
          'bus-vfio-to-iommu-stage2',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-app-spdk-userspace',
            kind: 'RingBuffer',
            summary: 'SPDK user-space reactor stages lockless 64B SQE in slot 5 (Tail -> 6)',
            pointerUpdates: [{ pointerId: 'spdk-submit-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'SPDK RD 4K',
                hex: '0x02',
                state: 'queued',
                meta: 'Ring 3 Hugepage QPair · Zero Syscall',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-kernel-vfio',
            kind: 'MappingTable',
            summary: 'VFIO Group 18 exposes NVMe PF1 safely to Ring 3 SPDK reactor via IOMMU',
            mappingUpdates: [
              {
                entryId: 'vfio-bind-spdk-pf',
                status: 'hit',
                meta: 'Hugepage DMA Pinned · BAR0 mmap Active',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'iommu-second-stage-tables',
            kind: 'MappingTable',
            summary: 'IOMMU pins SPDK PF1 IOVA 0x0_4000_0000 -> HPA 0x3_0000_0000',
            mappingUpdates: [
              {
                entryId: 's2-iommu-spdk',
                status: 'hit',
                meta: 'VFIO Unmanaged IOMMU Domain Active for SPDK',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'SPDK writes 64B Read SQE directly into hugepage IOSQ1',
            cellUpdates: [
              {
                cellId: 'dram-page-0-2',
                state: 'queue',
                label: 'SPDK_SQ',
                hex: '0x80010',
                tooltip: 'User-space hugepage 64B Read SQE (CID=0x0205)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Write Direct BAR0 Doorbell',
            condition: 'User-space SQE written to hugepage DRAM',
            targetStepId: 'step-bm-spdk-bar0-doorbell',
          },
        ],
        whenParams: { ioStackMode: 'spdk-polled' },
        specOverlays: [
          {
            specName: 'Linux Kernel VFIO & SPDK NVMe Driver Architecture',
            sectionRef: 'Documentation/driver-api/vfio.rst & SPDK NVMe Driver Guide',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'VFIO_IOMMU_MAP_DMA + Hugepage QPair',
                description:
                  'Pins contiguous user-space hugepages in the IOMMU so Ring 3 SPDK reactors construct SQEs and PRP/SGL buffers without entering the kernel.',
              },
            ],
            notes:
              'VFIO enforces IOMMU isolation even when the NVMe driver runs unprivileged in Ring 3.',
            sourceCitation:
              'links-gpu-virtualization (Linux Kernel VFIO Driver API & SPDK NVMe Driver); book-ostep Ch. 36 Sec. 36.6 (pp. 410-411)',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (Linux Kernel VFIO Driver API & SPDK NVMe Driver); book-ostep Ch. 36 Sec. 36.6 (pp. 410-411)',
      },
      {
        id: 'step-bm-spdk-bar0-doorbell',
        title: 'SPDK Writes MMIO BAR0 SQ1TDBL Directly from Ring 3 (Zero Syscall)',
        explanation:
          'Because VFIO mmap()ed the NVMe PCIe BAR0 register space into the SPDK process virtual address space, the reactor issues a single uncacheable user-space MMIO store straight to SQ1TDBL (BAR0+1008h). The PCIe Root Complex emits the 1-DW Posted MWr64 TLP to the controller without a single Ring 3->0 mode switch.',
        focusEntityId: 'nvme-bar0-registers',
        activeEntityIds: [
          'host-app-spdk-userspace',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
        ],
        activeLinkIds: [
          'bus-spdk-to-nvme-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iosq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-app-spdk-userspace',
            kind: 'RingBuffer',
            summary: 'SPDK reactor rings mmap BAR0 SQ1TDBL directly; slot 5 active',
            slotUpdates: [
              {
                index: 5,
                label: 'SPDK In-Flight',
                hex: '0x02',
                state: 'active',
                meta: 'Direct Ring 3 MMIO -> SQ1TDBL=7',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1TDBL advanced to 7 by Ring 3 SPDK MMIO store',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 7 }],
            slotUpdates: [
              {
                index: 6,
                label: 'Read (02h)',
                hex: '0x02',
                state: 'queued',
                meta: 'CID=0205 SPDK Direct BAR0',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Controller Fetches SQE & DMAs',
            condition: 'SQ1TDBL observed by NVMe controller',
            targetStepId: 'step-bm-nvme-dma-cqe',
          },
        ],
        whenParams: { ioStackMode: 'spdk-polled' },
        specOverlays: [
          {
            specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
            sectionRef: 'Section 3.1.2 (SQyTDBL) & OSTEP Section 36.6 (Memory-Mapped I/O)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'User-Space mmap() BAR0 SQ1TDBL',
                offset: 'BAR0 + 1008h (CAP.DSTRD=0h)',
                bits: '15:0',
                value: '0x0007',
                description:
                  'Standard CPU store instruction routed by hardware directly to the NVMe BAR0 doorbell aperture.',
              },
            ],
            notes:
              'Eliminates syscall entry/exit, VFS, and blk-mq overhead for microsecond-scale flash I/O.',
            sourceCitation:
              'nvme-pcie-transport Sec. 3.1.2 (p. 10); book-ostep Ch. 36 Sec. 36.6 (pp. 410-411); links-gpu-virtualization (SPDK NVMe Driver)',
          },
        ],
        sourceCitation:
          'nvme-pcie-transport Sec. 3.1.2 (p. 10); book-ostep Ch. 36 Sec. 36.6 (pp. 410-411); links-gpu-virtualization (SPDK NVMe Driver)',
      },
      {
        id: 'step-bm-nvme-dma-cqe',
        title: 'NVMe Controller Fetches SQE, DMAs 4 KiB Payload via IOMMU & Posts CQE',
        explanation:
          'From the controller hardware perspective both bare-metal stacks look identical: the controller fetches the 64B SQE via PCIe MRd64, reads the target LBA from NAND/cache, streams 4 KiB Posted MWr64 TLPs through the IOMMU into Host DRAM DMA0, and posts a 16-byte CQE (RO=0, Phase Tag P=1, Status=00h) into CQ1.',
        focusEntityId: 'nvme-prp-sgl-dma',
        activeEntityIds: [
          'nvme-io-sq',
          'nvme-controller',
          'nvme-io-cq',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-iocq',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-iommu-to-dram',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1 Head advances to 7 after SQE fetch and DMA completion',
            pointerUpdates: [{ pointerId: 'iosq-head', index: 7 }],
            slotUpdates: [
              {
                index: 6,
                label: 'Read (02h)',
                hex: '0x02',
                state: 'completed',
                meta: 'CID=0205 SQHD=7',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-prp-sgl-dma',
            kind: 'MappingTable',
            summary: 'PRP1 DMA engine streams 4 KiB Read payload via MWr64 through IOMMU',
            mappingUpdates: [
              {
                entryId: 'prp1-entry',
                status: 'hit',
                meta: '4 KiB MWr64 -> Host DRAM DMA0 Complete',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: '4 KiB Read payload landed in DMA0 via coherent PCIe DMA',
            cellUpdates: [
              {
                cellId: 'dram-page-2-0',
                state: 'payload',
                label: 'DMA0 (4K)',
                hex: '0x104000',
                tooltip: 'NVMe Read payload written directly into bare-metal DRAM buffer',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'Controller posts 16B CQE at slot 4 with Phase Tag P=1 (Tail -> 5)',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQ1 CID=0205',
                hex: '0x0000',
                state: 'active',
                meta: 'P=1 RO=0 Status=00h',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Kernel MSI-X Interrupt Completion',
            condition: 'ioStackMode == kernel-iouring',
            targetStepId: 'step-bm-kernel-msix-complete',
          },
          {
            label: 'SPDK User-Space Phase-Tag Poll',
            condition: 'ioStackMode == spdk-polled',
            targetStepId: 'step-bm-spdk-poll-complete',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.2.1 (CQE), Section 4.2.4 (Phase Tag) & Section 4.3 (PRP/SGL)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CQE DW3.P (Phase Tag)',
                offset: 'CQE Bytes 15:12',
                bits: '16',
                value: '1b',
                description:
                  'Updated in the final write of the 16B CQE so host IRQ or polling threads observe an atomic completion.',
              },
            ],
            notes:
              'Direct Memory Access transfers payload without CPU involvement (OSTEP Ch. 36 Sec. 36.5).',
            sourceCitation:
              'nvme-base-2.4 Sec. 4.2.1, 4.2.4 & 4.3 (pp. 170-172, 182-189); book-ostep Ch. 36 Sec. 36.5 (pp. 409-410)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 4.2.1, 4.2.4 & 4.3 (pp. 170-172, 182-189); book-ostep Ch. 36 Sec. 36.5 (pp. 409-410)',
      },
      {
        id: 'step-bm-kernel-msix-complete',
        title: 'MSI-X Interrupt Wakes Core 1 nvme.ko ISR, Reaps CQE & Rings CQ1HDBL',
        explanation:
          'After checking interrupt coalescing, the controller fires a 1-DW Posted MSI-X MWr TLP (RO=0) for Vector 1. The Root Complex MSI-X router verifies the IRTE and raises IRQ 128 on host Core 1; nvme.ko harvests CQE slot 4, writes CQ1HDBL=5 to release the entry, and wakes the io_uring waiter so CPU cores can overlap other tasks during I/O.',
        focusEntityId: 'host-kernel-irq-msix',
        activeEntityIds: [
          'nvme-io-cq',
          'nvme-msix-coalescing',
          'pcie-msix-table',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'rc-msix-router',
          'host-kernel-irq-msix',
          'host-nvme-driver',
        ],
        activeLinkIds: [
          'bus-iocq-to-coalescing',
          'bus-coalescing-to-msix',
          'bus-tl-to-msix',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-irq-kernel',
          'bus-irq-kernel-to-nvme-drv',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-msix-table',
            kind: 'MappingTable',
            summary: 'MSI-X Vector 1 emits 1-DW Posted MWr to Host Core 1',
            mappingUpdates: [
              {
                entryId: 'msix-vec-1',
                status: 'hit',
                meta: '1-DW MWr (RO=0) -> Core 1 IRQ 128',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-kernel-irq-msix',
            kind: 'MappingTable',
            summary: 'Host IRQ 128 dispatched to Core 1 affinity nvme_irq() ISR',
            mappingUpdates: [
              {
                entryId: 'irq-vec-host-cq1',
                status: 'hit',
                meta: 'nvme_irq() Harvested CQE Slot 4 -> CQ1HDBL=5',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'nvme.ko rings CQ1HDBL=5; slot 4 marked completed',
            pointerUpdates: [{ pointerId: 'iocq-head', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQ1 CID=0205',
                hex: '0x0000',
                state: 'completed',
                meta: 'P=1 Harvested via MSI-X IRQ 128',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { ioStackMode: 'kernel-iouring' },
        specOverlays: [
          {
            specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
            sectionRef: 'Section 3.1.2 (CQyHDBL) & Section 3.5.2 (MSI-X Based Behavior)',
            requirementLevel: 'recommended',
            fieldsOrRegisters: [
              {
                name: 'CQ1HDBL (Completion Queue 1 Head Doorbell)',
                offset: 'BAR0 + 100Ch (CAP.DSTRD=0h)',
                bits: '15:0',
                value: '0x0005',
                description: 'Advances CQ1 Head after harvesting CQE in the host interrupt handler.',
              },
            ],
            notes:
              'OSTEP Sec. 36.4 notes interrupts allow CPU/I/O overlap when threads sleep waiting on completion.',
            sourceCitation:
              'nvme-pcie-transport Sec. 3.1.2 & 3.5.2 (pp. 11, 15-16); book-ostep Ch. 36 Sec. 36.4 (pp. 408-409)',
          },
        ],
        sourceCitation:
          'nvme-pcie-transport Sec. 3.1.2 & 3.5.2 (pp. 11, 15-16); book-ostep Ch. 36 Sec. 36.4 (pp. 408-409)',
      },
      {
        id: 'step-bm-spdk-poll-complete',
        title: 'SPDK Reactor Busy-Polls CQE Phase Tag in DRAM (Zero IRQ / Zero Switch)',
        explanation:
          'With interrupts disabled (CQ created with IEN=0b), the pinned SPDK reactor core continuously polls the next CQE cache line in coherent LLC/DRAM. The instant Phase Tag P flips to 1, the reactor completes the user callback and updates BAR0 CQ1HDBL=5 directly—eliminating interrupt latency, context switches, and IRQ livelock at sub-20 us NVMe latencies.',
        focusEntityId: 'host-app-spdk-userspace',
        activeEntityIds: [
          'host-dram-memory',
          'host-app-spdk-userspace',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-cq',
        ],
        activeLinkIds: [
          'bus-spdk-to-dram',
          'bus-spdk-to-nvme-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iocq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'SPDK reactor observes Phase Tag P=1 and rings CQ1HDBL=5 directly',
            pointerUpdates: [{ pointerId: 'iocq-head', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQ1 CID=0205',
                hex: '0x0000',
                state: 'completed',
                meta: 'P=1 Polled in Ring 3 (IEN=0b)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-app-spdk-userspace',
            kind: 'RingBuffer',
            summary: 'SPDK Poll Head advances to 6; slot 5 completed with zero IRQ overhead',
            pointerUpdates: [{ pointerId: 'spdk-poll-head', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'Polled OK',
                hex: '0x00',
                state: 'completed',
                meta: 'Zero IRQ · Zero Context Switch · CQ1HDBL=5',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { ioStackMode: 'spdk-polled' },
        specOverlays: [
          {
            specName: 'Operating Systems: Three Easy Pieces (OSTEP)',
            sectionRef: 'Chapter 36, Section 36.4 (Tip: Interrupts Not Always Better Than Polling)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Polled-Mode CQE Phase Tag Reap (IEN=0b)',
                description:
                  'For ultra-fast NVMe devices (<20 us), polling avoids costly ISR entry, context-switching, and interrupt-flood livelock.',
              },
            ],
            notes:
              'Trades 100% dedicated CPU core utilization for deterministic single-digit microsecond tail latency and millions of IOPS.',
            sourceCitation:
              'book-ostep Ch. 36 Sec. 36.4 (pp. 408-409); book-systems-perf-2e Ch. 9 Sec. 9.4 (p. 440); links-gpu-virtualization (SPDK NVMe Driver)',
          },
        ],
        sourceCitation:
          'book-ostep Ch. 36 Sec. 36.4 (pp. 408-409); nvme-base-2.4 Sec. 4.2.4 (p. 182); links-gpu-virtualization (SPDK NVMe Driver)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 8, 9 & 11 (pp. 405-406, 440, 488-489, 634-636); book-ostep Ch. 36 (pp. 408-411); nvme-base-2.4 Sec. 4.2-4.3 (pp. 170-189); nvme-pcie-transport Sec. 3.1.2, 3.4.1 & 3.5.2 (pp. 10-16); links-gpu-virtualization (Linux Kernel VFIO Driver API, Linux Dynamic DMA Mapping Guide & SPDK NVMe Driver)',
  },

  // =========================================================================
  // 2. Guest VM Paravirtualized virtio-blk I/O via KVM Exit & vhost / QEMU
  // =========================================================================
  {
    id: 'flow-vm-virtio-blk-io',
    title: 'Guest VM Paravirtualized virtio-blk I/O: Virtqueue Kick -> KVM Exit -> vhost/QEMU -> NVMe',
    domain: 'host-virtualization',
    summary:
      'Follows a single block I/O from a guest VM application through the guest virtio-blk split virtqueue, VMX VM-Exit notification, vhost-blk kernel offload vs. QEMU user-space proxy, host blk-mq/NVMe execution, and virtual interrupt injection back to the guest vCPU.',
    triggerPaths: ['virtio-blk-io'],
    parameters: [
      {
        id: 'backendMode',
        label: 'Virtio Backend',
        type: 'enum',
        defaultValue: 'vhost-kernel',
        options: [
          {
            value: 'vhost-kernel',
            label: 'vhost Kernel Offload (ioeventfd / irqfd)',
            description:
              'KVM handles the Queue Notify VM-exit inside the host kernel and wakes vhost-blk directly, avoiding a user-space QEMU transition',
          },
          {
            value: 'qemu-userspace',
            label: 'QEMU User-Space I/O Proxy (KVM -> ioctl)',
            description:
              'KVM exits back to the user-space QEMU VMM process to parse the virtqueue and proxy block I/O, adding extra context-switch overhead',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'step-virtio-guest-vq-enqueue',
        title: 'Guest Kernel & virtio-blk Stage Split Virtqueue Descriptor Chain',
        explanation:
          'A workload inside VM-A issues a 4 KiB block read/write. The guest OS kernel translates the guest buffer GVA to Guest Physical Address (GPA 0x2004_0000), and the guest virtio-blk driver populates a 3-descriptor chain in the Split Virtqueue Descriptor Table (virtio_blk_outhdr + data GPA + 1-byte status), writes the head index into the Available Ring, and advances avail.idx from 4 to 5.',
        focusEntityId: 'virt-guest-virtio-blk-driver',
        activeEntityIds: [
          'virt-guest-vm',
          'virt-guest-kernel',
          'virt-guest-virtio-blk-driver',
        ],
        activeLinkIds: ['bus-guest-kernel-to-virtio-blk'],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-guest-kernel',
            kind: 'MappingTable',
            summary: 'Guest kernel resolves app GVA 0x7F10_4000 -> GPA 0x2004_0000 for virtio-blk',
            mappingUpdates: [
              {
                entryId: 'gkernel-map-buf',
                status: 'hit',
                meta: 'Guest blk-mq -> virtio_blk Descriptor Chain (GPA)',
                mutated: true,
              },
              {
                entryId: 'gkernel-map-vq',
                status: 'hit',
                meta: 'Split Virtqueue Desc/Avail Ring Updated in Guest RAM',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-guest-virtio-blk-driver',
            kind: 'RingBuffer',
            summary: 'Split Virtqueue Avail Index advances to 5 (slot 4 queued with 3-desc chain)',
            pointerUpdates: [{ pointerId: 'virtq-avail-idx', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'Avail RD 4K',
                hex: '0x04',
                state: 'queued',
                meta: 'Desc Chain: hdr + GPA 0x2004_0000 + sts',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Kick Queue Notify (VM-Exit)',
            condition: 'avail.idx updated in shared guest RAM',
            targetStepId: 'step-virtio-kick-kvm-exit',
          },
        ],
        specOverlays: [
          {
            specName: 'OASIS Virtual I/O Device (VIRTIO) Specification, Version 1.2',
            sectionRef: 'Section 2.7 (Split Virtqueues) & Section 5.2 (Block Device)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Split Virtqueue (Descriptor Table + Available Ring + Used Ring)',
                description:
                  'Shared guest-memory rings decouple guest driver submission from host backend consumption, coalescing I/O without data copies.',
              },
            ],
            notes:
              'Systems Performance 2e Ch. 11 Sec. 11.2.2 highlights paravirtualized shared-memory rings as the key way VMs reduce hypervisor I/O overhead.',
            sourceCitation:
              'links-gpu-virtualization (OASIS VIRTIO 1.2 Sec. 2.7 & 5.2); book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588, 593-594)',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (OASIS VIRTIO 1.2 Sec. 2.7 & 5.2); book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588, 593-594)',
      },
      {
        id: 'step-virtio-kick-kvm-exit',
        title: 'virtio-blk Writes Queue Notify MMIO Triggering VMX Non-Root -> Root VM-Exit',
        explanation:
          'Unless notification suppression (VIRTIO_F_EVENT_IDX) defers the kick, the guest virtio-blk driver writes to the emulated virtio-pci Queue Notify MMIO register. Because that GPA maps to an unbacked MMIO slot in Intel EPT / AMD NPT, hardware triggers an EPT_MISCONFIG / MMIO VM-Exit, saving vCPU state and transitioning the CPU core from VMX Non-Root into KVM hypervisor root mode.',
        focusEntityId: 'host-cpu-vmx-ept',
        activeEntityIds: [
          'virt-guest-virtio-blk-driver',
          'virt-kvm-hypervisor',
          'host-cpu-vmx-ept',
          'host-cpu-core',
        ],
        activeLinkIds: [
          'bus-virtio-blk-to-kvm-exit',
          'bus-kvm-to-vmx-ept',
          'bus-cpu-core-to-vmx-ept',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-cpu-vmx-ept',
            kind: 'MappingTable',
            summary: 'Guest Queue Notify MMIO GPA hits EPT Misconfig -> hardware VM-Exit to KVM',
            mappingUpdates: [
              {
                entryId: 'vmx-ept-entry-2',
                status: 'hit',
                meta: 'virtio-pci Queue Notify -> VMX Non-Root to Root Exit',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-kvm-hypervisor',
            kind: 'MappingTable',
            summary: 'KVM traps virtio-blk Queue Notify VM-Exit in host kernel',
            mappingUpdates: [
              {
                entryId: 'kvm-state-ioeventfd',
                status: 'hit',
                meta: 'VM-Exit Captured -> Dispatching Queue Notify Kick',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'In-Kernel vhost (ioeventfd)',
            condition: 'backendMode == vhost-kernel',
            targetStepId: 'step-virtio-vhost-ioeventfd',
          },
          {
            label: 'User-Space QEMU I/O Proxy',
            condition: 'backendMode == qemu-userspace',
            targetStepId: 'step-virtio-qemu-proxy',
          },
        ],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 11, Section 11.2.2 (Overhead — Guest Exits, Fig. 11.6)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'VM-Exit (VMX Non-Root -> Root)',
                description:
                  'Pauses guest vCPU execution so the hypervisor can emulate or route a trapped I/O kick; direct CPU virtualization overhead.',
              },
            ],
            notes:
              'In KVM, exits handled entirely inside the host kernel (via ioeventfd) cost far less than exits returning to userland QEMU via ioctl(2).',
            sourceCitation:
              'book-systems-perf-2e Ch. 11 Sec. 11.2.2 Fig. 11.6 (pp. 590-591); book-ostep Appendix B Sec. B.3 (pp. 2-5)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.2 Fig. 11.6 (pp. 590-591); book-ostep Appendix B Sec. B.3 (pp. 2-5)',
      },
      {
        id: 'step-virtio-vhost-ioeventfd',
        title: 'KVM ioeventfd Wakes In-Kernel vhost Backend Directly (Zero QEMU Hop)',
        explanation:
          'With vhost offload enabled, KVM matches the Queue Notify MMIO address to a registered ioeventfd directly inside the host kernel—immediately resuming the guest vCPU without ever entering user-space QEMU. The vhost worker thread reads the guest Available Ring directly via GPA->HVA memory slots and submits a host struct bio into host blk-mq.',
        focusEntityId: 'virt-vhost-backend',
        activeEntityIds: [
          'virt-guest-virtio-blk-driver',
          'virt-kvm-hypervisor',
          'virt-vhost-backend',
          'host-blk-mq',
        ],
        activeLinkIds: [
          'bus-virtio-blk-to-kvm-exit',
          'bus-virtio-blk-to-vhost',
          'bus-vhost-to-blkmq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-vhost-backend',
            kind: 'RingBuffer',
            summary: 'vhost-blk consumes Avail slot 4 directly via ioeventfd -> submits to host blk-mq',
            pointerUpdates: [{ pointerId: 'vhost-rx-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'vhost->blk-mq',
                hex: '0x04',
                state: 'active',
                meta: 'In-Kernel ioeventfd Kick (QEMU Bypassed)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-blk-mq',
            kind: 'RingBuffer',
            summary: 'Host blk-mq queues translated guest block bio in Tag 5 (Tail -> 6)',
            pointerUpdates: [{ pointerId: 'blkmq-tag-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'VM-A vhost IO',
                hex: '0x05',
                state: 'queued',
                meta: 'Translated GPA -> Host HVA/HPA bio',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Dispatch to Host nvme.ko',
            condition: 'Host bio enqueued in blk-mq',
            targetStepId: 'step-virtio-host-blkmq-nvme',
          },
        ],
        whenParams: { backendMode: 'vhost-kernel' },
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 11, Section 11.2.1-11.2.2 (In-Kernel KVM Exits vs. QEMU Proxy)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'KVM ioeventfd -> vhost Data Plane',
                description:
                  'Handles virtqueue kicks inside the host kernel (or dedicated polling vhost-user daemon), eliminating user-space QEMU transitions.',
              },
            ],
            notes:
              'Reduces VM-exit round-trip overhead compared to user-space QEMU emulation while keeping the hypervisor in full control of storage policy and live migration.',
            sourceCitation:
              'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 587-591); links-gpu-virtualization (OASIS VIRTIO 1.2)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 587-591); links-gpu-virtualization (OASIS VIRTIO 1.2)',
      },
      {
        id: 'step-virtio-qemu-proxy',
        title: 'KVM Returns via ioctl(2) to User-Space QEMU I/O Proxy Before Host blk-mq',
        explanation:
          'Without kernel vhost offload, KVM must return from KVM_RUN ioctl(2) into the user-space QEMU VMM process. QEMU parses the guest virtqueue descriptor chain, translates guest LBA offsets against the virtual disk image (raw/qcow2), and submits a host syscall/io_uring request down into host blk-mq—incurring extra kernel/user context switches and potential host+guest double caching.',
        focusEntityId: 'virt-qemu-vmm',
        activeEntityIds: [
          'virt-kvm-hypervisor',
          'virt-qemu-vmm',
          'virt-vhost-backend',
          'host-blk-mq',
        ],
        activeLinkIds: [
          'bus-kvm-to-qemu-vmm',
          'bus-qemu-to-vhost',
          'bus-vhost-to-blkmq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-qemu-vmm',
            kind: 'MappingTable',
            summary: 'QEMU user-space VMM intercepts KVM_RUN exit for virtio-blk-pci (00:04.0)',
            mappingUpdates: [
              {
                entryId: 'qemu-dev-virtio',
                status: 'hit',
                meta: 'User-Space Proxy Parsing Desc Chain -> Host Block I/O',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-vhost-backend',
            kind: 'RingBuffer',
            summary: 'QEMU VMM forwards translated block request toward host blk-mq',
            pointerUpdates: [{ pointerId: 'vhost-rx-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'QEMU Proxy',
                hex: '0x04',
                state: 'active',
                meta: 'Userspace ioctl(2) Exit -> Extra Latency',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-blk-mq',
            kind: 'RingBuffer',
            summary: 'Host blk-mq queues QEMU-proxied bio in Tag 5 (Tail -> 6)',
            pointerUpdates: [{ pointerId: 'blkmq-tag-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'QEMU blk-mq',
                hex: '0x05',
                state: 'queued',
                meta: 'Proxied VM-A Block Read via QEMU',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Dispatch to Host nvme.ko',
            condition: 'Host bio enqueued in blk-mq',
            targetStepId: 'step-virtio-host-blkmq-nvme',
          },
        ],
        whenParams: { backendMode: 'qemu-userspace' },
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 11, Section 11.2.1-11.2.2 (QEMU I/O Proxy Overhead & Double Caching)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'QEMU User-Space I/O Proxy',
                description:
                  'Per-VM userland process serving guest disk I/O via KVM ioctl(2) exits; adds context-switch latency and risks host+guest Page Cache double caching unless cache=none (O_DIRECT) is set.',
              },
            ],
            notes:
              'Systems Performance 2e p. 589 notes cloud platforms eliminate the QEMU proxy via kernel offload or hardware SR-IOV to recover bare-metal I/O latency.',
            sourceCitation:
              'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 587-593), Table 11.7 (p. 635)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 587-593), Table 11.7 (p. 635)',
      },
      {
        id: 'step-virtio-host-blkmq-nvme',
        title: 'Host blk-mq & nvme.ko Build Physical NVMe SQE & Ring BAR0 SQ1TDBL',
        explanation:
          'Now inside the host kernel storage stack, blk-mq dispatches the request to host nvme.ko. The host NVMe driver maps the guest-backed HPA pages through the host IOMMU domain, writes a 64B Read SQE (OPC=02h) into host IOSQ1, and rings the physical NVMe PF BAR0 SQ1TDBL doorbell across PCIe 6.0.',
        focusEntityId: 'host-nvme-driver',
        activeEntityIds: [
          'host-blk-mq',
          'host-nvme-driver',
          'host-dram-memory',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
        ],
        activeLinkIds: [
          'bus-blkmq-to-nvme-drv',
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iosq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-blk-mq',
            kind: 'RingBuffer',
            summary: 'Host blk-mq Tag 5 dispatched to host nvme.ko',
            slotUpdates: [
              {
                index: 5,
                label: 'Tag 5 Active',
                hex: '0x05',
                state: 'active',
                meta: 'Host nvme_queue_rq() for VM-A',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-nvme-driver',
            kind: 'BitfieldStrip',
            summary: 'Host nvme.ko constructs physical 64B Read SQE (OPC=02h, CID=0x0311)',
            bitfieldUpdates: [
              { fieldId: 'nvme-drv-cdw0-opc', valueHex: '0x02', mutated: true },
              { fieldId: 'nvme-drv-cdw0-cid', valueHex: '0x0311', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'Physical NVMe PF SQ1 Tail advances to 7 (slot 6 queued)',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 7 }],
            slotUpdates: [
              {
                index: 6,
                label: 'Host RD (02h)',
                hex: '0x02',
                state: 'queued',
                meta: 'CID=0311 Serving VM-A virtio-blk',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'NVMe Executes Physical DMA',
            condition: 'Physical PF SQ1TDBL rung by host nvme.ko',
            targetStepId: 'step-virtio-nvme-dma-complete',
          },
        ],
        specOverlays: [
          {
            specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
            sectionRef: 'Section 3.1.2 (SQyTDBL) & Section 3.4.1',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Host PF SQ1TDBL',
                offset: 'BAR0 + 1008h',
                bits: '15:0',
                value: '0x0007',
                description:
                  'Host kernel owns the physical NVMe controller and multiplexes multiple VMs onto shared PF I/O queues.',
              },
            ],
            notes:
              'Because host blk-mq/nvme.ko stays in the data path, host observability tools like iostat(1) see all guest I/O.',
            sourceCitation:
              'nvme-pcie-transport Sec. 3.1.2 & 3.4.1 (pp. 10-12); book-systems-perf-2e Ch. 11 Sec. 11.2.4 (p. 598)',
          },
        ],
        sourceCitation:
          'nvme-pcie-transport Sec. 3.1.2 & 3.4.1 (pp. 10-12); book-systems-perf-2e Ch. 9 Sec. 9.4.3 (p. 488) & Ch. 11 Sec. 11.2.4 (p. 598)',
      },
      {
        id: 'step-virtio-nvme-dma-complete',
        title: 'Physical NVMe DMAs Payload into Guest-Backed HPA & Fires Host MSI-X',
        explanation:
          'The physical NVMe controller fetches the host SQE, reads 4 KiB from flash, DMAs the payload via Posted MWr64 TLPs through the host IOMMU straight into the HPA backing VM-A GPA 0x2004_0000, posts a 16B CQE to host CQ1, and triggers host MSI-X Vector 1 to complete the host bio.',
        focusEntityId: 'nvme-io-cq',
        activeEntityIds: [
          'nvme-io-cq',
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
          'rc-msix-router',
          'host-kernel-irq-msix',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iocq',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-iommu-to-dram',
          'bus-iommu-to-rc-root-ports',
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-irq-kernel',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-prp-sgl-dma',
            kind: 'MappingTable',
            summary: 'NVMe DMA writes 4 KiB payload directly into HPA backing guest GPA 0x2004_0000',
            mappingUpdates: [
              {
                entryId: 'prp1-entry',
                status: 'hit',
                meta: '4 KiB MWr64 -> Guest-Backed HPA 0x2_5004_0000',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: '4 KiB payload lands in host DRAM page backing VM-A buffer',
            cellUpdates: [
              {
                cellId: 'dram-page-2-0',
                state: 'payload',
                label: 'VM_BUF0',
                hex: '0x250040',
                tooltip: 'Guest GPA 0x2004_0000 (HPA 0x2_5004_0000) filled by NVMe DMA',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'Physical CQ1 slot 4 posted (P=1) and harvested by host nvme_irq()',
            pointerUpdates: [
              { pointerId: 'iocq-tail', index: 5 },
              { pointerId: 'iocq-head', index: 5 },
            ],
            slotUpdates: [
              {
                index: 4,
                label: 'SQ1 CID=0311',
                hex: '0x0000',
                state: 'completed',
                meta: 'Host MSI-X Completed -> Callback to vhost',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Update Used Ring & Inject Guest IRQ',
            condition: 'Host bio completion callback fires',
            targetStepId: 'step-virtio-used-ring-irqfd',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.2.1 (CQE) & Section 4.3.1 (PRP Data Transfer)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Zero-Copy Guest-Backed HPA DMA',
                description:
                  'Host NVMe DMA writes directly into the pinned host physical page mapped into the guest EPT address space.',
              },
            ],
            notes:
              'Avoids copying bulk data between host and guest memory even though control notification crossed the hypervisor.',
            sourceCitation:
              'nvme-base-2.4 Sec. 4.2.1 & 4.3.1 (pp. 170-172, 184-185); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 593-594)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 4.2.1 & 4.3.1 (pp. 170-172, 184-185); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 593-594)',
      },
      {
        id: 'step-virtio-used-ring-irqfd',
        title: 'vhost Advances Virtqueue Used Ring & KVM irqfd Injects Guest Interrupt',
        explanation:
          'Upon host bio completion, vhost writes status byte VIRTIO_BLK_S_OK (0x00) to the chain status descriptor, appends the completed descriptor ID into the Split Virtqueue Used Ring (used.idx 1->2), and signals KVM irqfd. KVM injects virtual interrupt vector 0x44 into VM-A vAPIC on the next VM-entry (causing a host->guest interrupt injection).',
        focusEntityId: 'virt-kvm-hypervisor',
        activeEntityIds: [
          'virt-vhost-backend',
          'host-kernel-irq-msix',
          'virt-kvm-hypervisor',
          'host-cpu-vmx-ept',
          'virt-guest-kernel',
        ],
        activeLinkIds: [
          'bus-vhost-to-kvm-irqfd',
          'bus-irq-kernel-to-kvm-posted',
          'bus-kvm-to-vmx-ept',
          'bus-kvm-to-guest-kernel',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-vhost-backend',
            kind: 'RingBuffer',
            summary: 'vhost writes VIRTIO_BLK_S_OK, updates Used Ring & triggers KVM irqfd',
            pointerUpdates: [{ pointerId: 'vhost-done-head', index: 2 }],
            slotUpdates: [
              {
                index: 4,
                label: 'irqfd Sent',
                hex: '0x00',
                state: 'completed',
                meta: 'Used Ring Updated -> KVM irqfd Signaled',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-kernel-irq-msix',
            kind: 'MappingTable',
            summary: 'KVM irqfd routes vhost-blk completion to VM-A vCPU 0 (vAPIC Vec 0x44)',
            mappingUpdates: [
              {
                entryId: 'irq-vec-virtio-irqfd',
                status: 'hit',
                meta: 'Injecting Virtual IRQ Vec 0x44 into VM-A vAPIC',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-kvm-hypervisor',
            kind: 'MappingTable',
            summary: 'KVM queues virtual interrupt for VM-A vCPU 0 on VM-Entry',
            mappingUpdates: [
              {
                entryId: 'kvm-state-irqfd',
                status: 'hit',
                meta: 'vAPIC vIRR Bit 0x44 Set -> VM-Entry Injection',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Guest ISR Reaps Used Ring',
            condition: 'Virtual IRQ delivered to guest vCPU',
            targetStepId: 'step-virtio-guest-reap-complete',
          },
        ],
        specOverlays: [
          {
            specName: 'OASIS VIRTIO 1.2 & Systems Performance, Second Edition',
            sectionRef: 'VIRTIO 1.2 Sec. 2.7.8 (Used Ring) & Systems Perf 2e Ch. 11 Sec. 11.2.4',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'vring_used_elem + KVM irqfd Virtual IRQ',
                description:
                  'Backend records completed descriptor ID + byte length in Used Ring and injects a virtual MSI-X interrupt via KVM irqfd.',
              },
            ],
            notes:
              'Every virtio completion traverses two interrupt domains (physical NVMe MSI-X on host, then virtual IRQ injection into guest).',
            sourceCitation:
              'links-gpu-virtualization (OASIS VIRTIO 1.2 Sec. 2.7.8); book-systems-perf-2e Ch. 11 Sec. 11.2.2 & 11.2.4 (pp. 590-591, 604)',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (OASIS VIRTIO 1.2 Sec. 2.7.8); book-systems-perf-2e Ch. 11 Sec. 11.2.2 & 11.2.4 (pp. 590-591, 604)',
      },
      {
        id: 'step-virtio-guest-reap-complete',
        title: 'Guest virtio-blk ISR Reaps Used Ring Entry & Completes Guest App I/O',
        explanation:
          'VM-A vCPU 0 enters the guest virtio-blk interrupt handler, reads the advanced Used Ring index (used.idx=2), verifies status byte VIRTIO_BLK_S_OK, frees the 3-descriptor chain, and wakes the waiting guest user process with the 4 KiB payload already resident in guest RAM.',
        focusEntityId: 'virt-guest-virtio-blk-driver',
        activeEntityIds: [
          'virt-kvm-hypervisor',
          'virt-guest-vm',
          'virt-guest-kernel',
          'virt-guest-virtio-blk-driver',
        ],
        activeLinkIds: ['bus-kvm-to-guest-kernel', 'bus-guest-kernel-to-virtio-blk'],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-guest-virtio-blk-driver',
            kind: 'RingBuffer',
            summary: 'Guest virtio-blk ISR advances Used Head to 2; slot 4 retired VIRTIO_BLK_S_OK',
            pointerUpdates: [{ pointerId: 'virtq-used-idx', index: 2 }],
            slotUpdates: [
              {
                index: 4,
                label: 'Used OK',
                hex: '0x00',
                state: 'completed',
                meta: 'VIRTIO_BLK_S_OK -> Guest App Awakened',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-guest-kernel',
            kind: 'MappingTable',
            summary: 'Guest blk-mq completes request for GVA 0x7F10_4000',
            mappingUpdates: [
              {
                entryId: 'gkernel-map-buf',
                status: 'valid',
                meta: '4 KiB Payload Ready in Guest Buffer',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OASIS Virtual I/O Device (VIRTIO) Specification, Version 1.2',
            sectionRef: 'Section 5.2.6 (virtio-blk Device Operation — Status Byte)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'VIRTIO_BLK_S_OK (0x00)',
                size: '1 Byte',
                value: '0x00',
                description:
                  'Final device-writable descriptor status byte signaling successful block read/write completion.',
              },
            ],
            notes:
              'Preserves full live-migration portability and storage backend abstraction at the cost of hypervisor VM-exits and dual interrupt hops.',
            sourceCitation:
              'links-gpu-virtualization (OASIS VIRTIO 1.2 Sec. 5.2.6); book-systems-perf-2e Ch. 11 Sec. 11.6 Table 11.7 (pp. 634-635)',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (OASIS VIRTIO 1.2 Sec. 5.2.6); book-systems-perf-2e Ch. 11 Sec. 11.6 Table 11.7 (pp. 634-635)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2 & 11.6 (pp. 587-594, 604, 634-636); book-ostep Appendix B Sec. B.3-B.4 (pp. 2-8); nvme-base-2.4 Sec. 4.2-4.3 (pp. 170-185); nvme-pcie-transport Sec. 3.1.2 (p. 10); links-gpu-virtualization (OASIS VIRTIO 1.2)',
  },

  // =========================================================================
  // 3. Guest VM Direct SR-IOV NVMe VF I/O (Zero VMM in Data Path)
  // =========================================================================
  {
    id: 'flow-vm-nvme-sriov-vf-io',
    title: 'Guest VM Direct SR-IOV NVMe VF I/O: Bypass VMM -> IOMMU Stage-2 / ATS -> Posted IRQ',
    domain: 'host-virtualization',
    summary:
      'Demonstrates near-bare-metal VM storage I/O over an SR-IOV NVMe Virtual Function (VF1) assigned via VFIO: the guest native NVMe driver rings VF BAR0 directly with zero VM-exits, the secondary controller DMAs via IOMMU second-stage GPA->HPA translation (with optional PCIe ATS), and hardware Posted Interrupts wake the guest vCPU without trapping to KVM.',
    triggerPaths: ['vm-sriov-vf-io'],
    parameters: [
      {
        id: 'atsMode',
        label: 'IOMMU Translation Mode',
        type: 'enum',
        defaultValue: 'ats-enabled',
        options: [
          {
            value: 'ats-enabled',
            label: 'PCIe ATS Device ATC (AT=01b -> AT=10b)',
            description:
              'VF1 caches GPA->HPA translations inside its endpoint ATC via ATS Translation Requests and emits pre-translated DMA TLPs',
          },
          {
            value: 'stage2-untranslated',
            label: 'Untranslated Stage-2 IOTLB (AT=00b)',
            description:
              'VF1 emits untranslated GPA DMA TLPs tagged by Requester ID (03:00.1) translated on-the-fly by the Root Complex IOMMU Stage-2 tables',
          },
        ],
      },
      {
        id: 'postedIrq',
        label: 'VT-d / AVIC Hardware Posted Interrupts',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    steps: [
      {
        id: 'step-vf-guest-sqe-stage',
        title: 'Guest Native NVMe Driver Stages 64B SQE in Guest RAM (GPA via EPT)',
        explanation:
          'Inside VM-A, the unmodified guest OS nvme.ko driver owns VF1 (exposed as guest PCI device 00:05.0). It constructs a 64B NVM Read SQE (OPC=02h) containing Guest Physical Addresses (GPA 0x2004_0000) in PRP1 inside guest IOSQ memory (GPA 0x1000_0000). CPU hardware EPT translates guest accesses to HPA 0x2_4000_0000 transparently without trapping to KVM.',
        focusEntityId: 'virt-guest-nvme-vf-driver',
        activeEntityIds: [
          'virt-guest-vm',
          'virt-guest-nvme-vf-driver',
          'virt-guest-kernel',
          'virt-kvm-hypervisor',
          'host-cpu-vmx-ept',
          'host-cpu-core',
        ],
        activeLinkIds: [
          'bus-guest-kernel-to-nvme-vf',
          'bus-kvm-to-guest-kernel',
          'bus-kvm-to-vmx-ept',
          'bus-cpu-core-to-vmx-ept',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-guest-kernel',
            kind: 'MappingTable',
            summary: 'Guest kernel passes buffer GPA 0x2004_0000 & VF BAR0 GPA 0xFE00_1000 to guest nvme.ko',
            mappingUpdates: [
              {
                entryId: 'gkernel-map-vfbar',
                status: 'hit',
                meta: 'Guest VF BAR0 Mapped Direct-Passthrough via EPT',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-guest-nvme-vf-driver',
            kind: 'RingBuffer',
            summary: 'Guest NVMe VF driver writes 64B Read SQE into slot 5 (Tail -> 6) using GPA PRP1',
            pointerUpdates: [{ pointerId: 'gvf-sq-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'VF1 RD 4K',
                hex: '0x02',
                state: 'queued',
                meta: 'PRP1=GPA 0x2004_0000 · Native Guest NVMe',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-cpu-vmx-ept',
            kind: 'MappingTable',
            summary: 'Hardware EPT maps Guest IOSQ GPA 0x1000_0000 -> HPA 0x2_4000_0000 & VF BAR0 direct',
            mappingUpdates: [
              {
                entryId: 'vmx-ept-entry-0',
                status: 'hit',
                meta: 'Direct EPT Translation · Zero VM-Exit',
                mutated: true,
              },
              {
                entryId: 'vmx-ept-entry-1',
                status: 'hit',
                meta: 'EPT Maps VF BAR0 Direct -> Physical VF BAR0 HPA',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Ring VF BAR0 Doorbell Directly',
            condition: '64B SQE globally visible in guest RAM',
            targetStepId: 'step-vf-direct-doorbell',
          },
        ],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 11, Section 11.2.1-11.2.2 (SR-IOV Direct Access) & OSTEP Appendix B.4',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Two-Level Address Translation (GVA -> GPA -> HPA)',
                description:
                  'Guest OS maps GVA->GPA while hardware EPT maps GPA->HPA, allowing native guest drivers to build NVMe queues without hypervisor traps.',
              },
            ],
            notes:
              'SR-IOV lets multiple VMs run native NVMe drivers directly against isolated hardware Virtual Functions.',
            sourceCitation:
              'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588, 593-594); book-ostep Appendix B Sec. B.4 (pp. 5-8)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588, 593-594); book-ostep Appendix B Sec. B.4 (pp. 5-8)',
      },
      {
        id: 'step-vf-direct-doorbell',
        title: 'Guest Writes VF1 BAR0 SQ1TDBL Directly — Zero VMM / Zero VM-Exit in Data Path',
        explanation:
          'Because VFIO mapped VF1 physical MMIO BAR0 directly into VM-A EPT space, the guest NVMe driver 32-bit store to SQ1TDBL routes straight from the CPU core across PCIe to VF1 (BDF 03:00.1 / Secondary Controller SCID 0011h). Neither QEMU nor KVM executes a single instruction on the submission path—eliminating all hypervisor I/O proxy overhead.',
        focusEntityId: 'nvme-secondary-controller',
        activeEntityIds: [
          'virt-guest-nvme-vf-driver',
          'nvme-secondary-controller',
          'nvme-controller',
          'nvme-io-sq',
        ],
        activeLinkIds: [
          'bus-guest-nvme-vf-to-secondary-ctrl',
          'bus-secondary-ctrl-to-nvme-ctrl',
          'bus-ctrl-to-iosq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-guest-nvme-vf-driver',
            kind: 'RingBuffer',
            summary: 'Guest driver rings VF1 BAR0 SQ1TDBL directly with zero VM-Exit',
            slotUpdates: [
              {
                index: 5,
                label: 'VF1 Active',
                hex: '0x02',
                state: 'active',
                meta: 'Direct MMIO Store -> VF1 BAR0+1008h (0 Exits)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-secondary-controller',
            kind: 'MappingTable',
            summary: 'Secondary Controller SCID 0011h (VFN 1) observes direct guest SQ1TDBL write',
            mappingUpdates: [
              {
                entryId: 'sc-entry-vf1',
                status: 'hit',
                meta: 'VFN 1 Direct Guest Doorbell -> Arbitrating Assigned VQ',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'VF1 assigned VQ SQ1 Tail advances to 7 (slot 6 queued)',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 7 }],
            slotUpdates: [
              {
                index: 6,
                label: 'VF1 RD (02h)',
                hex: '0x02',
                state: 'queued',
                meta: 'SCID=0011h Direct VMM-Bypass Doorbell',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'PCIe ATS Device ATC Translation',
            condition: 'atsMode == ats-enabled',
            targetStepId: 'step-vf-ats-atc-lookup',
          },
          {
            label: 'Untranslated Stage-2 IOTLB Walk',
            condition: 'atsMode == stage2-untranslated',
            targetStepId: 'step-vf-iommu-stage2-walk',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 8.2.7 (Virtualization Enhancements & SR-IOV Secondary Controllers)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'VF Secondary Controller Direct BAR0 Doorbell',
                offset: 'VF BAR0 + 1008h',
                bits: '15:0',
                value: '0x0007',
                description:
                  'Each SR-IOV VF exposes an isolated NVMe secondary controller BAR0 aperture directly mapped into its guest VM.',
              },
            ],
            notes:
              'Systems Performance 2e Ch. 11 Sec. 11.2.4 (p. 598) notes the observability trade-off: bypassing the hypervisor hides guest I/O from host iostat(1).',
            sourceCitation:
              'nvme-base-2.4 Sec. 8.2.7 (pp. 744-749); nvme-pcie-transport Sec. 3.1.2 (p. 10); book-systems-perf-2e Ch. 11 Sec. 11.2.2 & 11.2.4 (pp. 593-594, 598)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 8.2.7 (pp. 744-749); nvme-pcie-transport Sec. 3.1.2 (p. 10); book-systems-perf-2e Ch. 11 Sec. 11.2.2 & 11.2.4 (pp. 593-594, 598)',
      },
      {
        id: 'step-vf-ats-atc-lookup',
        title: 'VF1 Queries IOMMU Stage-2 via PCIe ATS (AT=01b) & Caches GPA->HPA in ATC',
        explanation:
          'With PCIe Address Translation Services (ATS) enabled, VF1 (Requester ID 03:00.1) sends an upstream MRd Translation Request (AT=01b) for guest GPA 0x2004_0000 to the Root Complex Translation Agent. The IOMMU looks up VF1 Stage-2 tables (GPA->HPA 0x2_5004_0000), returns an ATS Translation Completion, and VF1 caches it in its endpoint ATC so subsequent DMA TLPs run pre-translated (AT=10b).',
        focusEntityId: 'pcie-ats-pri',
        activeEntityIds: [
          'nvme-secondary-controller',
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-ats-pri',
          'host-iommu',
          'iommu-second-stage-tables',
        ],
        activeLinkIds: [
          'bus-secondary-ctrl-to-nvme-ctrl',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-ats-pri-to-tl',
          'bus-ats-pri-to-iommu',
          'bus-iommu-to-stage2-tables',
          'bus-iommu-stage2-to-ats',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-ats-pri',
            kind: 'MappingTable',
            summary: 'VF1 ATC caches ATS Translation Completion (GPA 0x2004_0000 -> HPA 0x2_5004_0000)',
            mappingUpdates: [
              {
                entryId: 'atc-vf1-hit',
                targetValue: 'HPA 0x2_5004_0000 (AT=10b)',
                status: 'hit',
                meta: 'ATS Translation Request (AT=01b) -> ATC Cached',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'iommu-second-stage-tables',
            kind: 'MappingTable',
            summary: 'IOMMU Stage-2 validates VF1 (03:00.1) GPA 0x2004_0000 -> HPA 0x2_5004_0000',
            mappingUpdates: [
              {
                entryId: 's2-iommu-vf1-dma',
                status: 'hit',
                meta: 'ATS Completion Returned to VF1 ATC (RW Verified)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Execute Translated DMA & Post CQE',
            condition: 'HPA cached in VF1 endpoint ATC',
            targetStepId: 'step-vf-dma-payload-cqe',
          },
        ],
        whenParams: { atsMode: 'ats-enabled' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Chapter 10, Sections 10.1.1, 10.2.2-10.2.3 & 10.3 (ATS & Invalidation)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'ATS Translation Request (MRd with AT=01b)',
                description:
                  'Endpoint requests GPA/IOVA->HPA translation and R/W rights from the Root Complex TA to populate its local ATC.',
              },
            ],
            notes:
              'Relieves Root Complex IOTLB pressure when many SR-IOV VFs concurrently stream high-IOPS DMA; IOMMU sends ATS Invalidate Requests before unmapping guest pages.',
            sourceCitation:
              'pcie-base-6.0 Sec. 10.1.1, 10.2.2-10.2.3 & 10.3 (pp. 1470, 1480-1483, 1497-1501)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 10.1.1, 10.2.2-10.2.3 & 10.3 (pp. 1470, 1480-1483, 1497-1501)',
      },
      {
        id: 'step-vf-iommu-stage2-walk',
        title: 'VF1 Emits Untranslated DMA (AT=00b) Translated by IOMMU Stage-2 Tables',
        explanation:
          'Without ATS, VF1 emits Untranslated PCIe Memory Requests (AT=00b) carrying guest GPA 0x2004_0000 and its hardware-enforced Requester ID (BDF 03:00.1). The Root Complex IOMMU (Intel VT-d / AMD-Vi) indexes VM-A second-stage translation tables by BDF 03:00.1, translates GPA->HPA 0x2_5004_0000, and blocks any stray DMA targeting host or sibling-VM memory.',
        focusEntityId: 'iommu-second-stage-tables',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'iommu-second-stage-tables',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-iommu-to-stage2-tables',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'iommu-second-stage-tables',
            kind: 'MappingTable',
            summary: 'IOMMU Stage-2 translates VF1 (03:00.1) Untranslated GPA 0x2004_0000 -> HPA 0x2_5004_0000',
            mappingUpdates: [
              {
                entryId: 's2-iommu-vf1-sq',
                status: 'hit',
                meta: 'VF1 SQE Fetch GPA -> HPA Verified',
                mutated: true,
              },
              {
                entryId: 's2-iommu-vf1-dma',
                status: 'hit',
                meta: 'AT=00b Untranslated GPA -> HPA 0x2_5004_0000',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-iommu',
            kind: 'MappingTable',
            summary: 'Root Complex IOTLB hits on VF1 Requester ID domain (cross-VM DMA isolated)',
            mappingUpdates: [
              {
                entryId: 'iommu-iotlb-entry-0',
                status: 'hit',
                meta: 'VF1 03:00.1 Stage-2 Remap Enforced',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Complete DMA Payload & Post CQE',
            condition: 'Stage-2 GPA->HPA verified by IOMMU',
            targetStepId: 'step-vf-dma-payload-cqe',
          },
        ],
        whenParams: { atsMode: 'stage2-untranslated' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0 & Systems Performance 2e',
            sectionRef: 'PCIe 6.0 Sec. 10.1 (TA/ATPT) & Systems Perf 2e Ch. 11 Sec. 11.2.2 (VT-d / AMD-Vi)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Stage-2 IOMMU Context Entry (VF Requester ID -> GPA->HPA)',
                description:
                  'Hardware IOMMU enforces strict per-VF memory isolation so a compromised guest OS cannot program VF DMA outside its own HPA allocation.',
              },
            ],
            notes:
              'Every SR-IOV VF receives a unique PCIe Requester ID (PF BDF + First VF Offset + (N-1)*VF Stride), giving each VM an independent IOMMU domain.',
            sourceCitation:
              'pcie-base-6.0 Sec. 9.3.3.9-9.3.3.10 & 10.1 (pp. 1461, 1469-1470); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 593)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 9.3.3.9-9.3.3.10 & 10.1 (pp. 1461, 1469-1470); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 593)',
      },
      {
        id: 'step-vf-dma-payload-cqe',
        title: 'VF1 Secondary Controller DMAs Payload to Guest HPA & Posts 16B CQE',
        explanation:
          'Using the IOMMU-verified HPA 0x2_5004_0000, VF1 streams 4 KiB Posted MWr64 payload TLPs directly into VM-A guest DRAM and posts a 16-byte CQE (RO=0, Phase Tag P=1, Status=00h) into VM-A CQ1 at HPA 0x2_4001_0000.',
        focusEntityId: 'nvme-prp-sgl-dma',
        activeEntityIds: [
          'nvme-secondary-controller',
          'nvme-controller',
          'nvme-io-cq',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-secondary-ctrl-to-nvme-ctrl',
          'bus-ctrl-to-iocq',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-iommu-to-dram',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-prp-sgl-dma',
            kind: 'MappingTable',
            summary: 'VF1 DMA engine streams 4 KiB payload directly into VM-A HPA 0x2_5004_0000',
            mappingUpdates: [
              {
                entryId: 'prp1-entry',
                status: 'hit',
                meta: 'VF1 MWr64 -> Guest HPA 0x2_5004_0000 Complete',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: '4 KiB NVMe Read payload committed to VM-A guest DRAM page',
            cellUpdates: [
              {
                cellId: 'dram-page-2-0',
                state: 'payload',
                label: 'VM_DMA0',
                hex: '0x250040',
                tooltip: 'Direct SR-IOV VF1 DMA into VM-A guest HPA (zero host copy)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'VF1 posts 16B CQE into guest CQ1 slot 4 with Phase Tag P=1 (Tail -> 5)',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'VF1 CID=0401',
                hex: '0x0000',
                state: 'active',
                meta: 'SCID=0011h P=1 RO=0 Status=00h',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Hardware Posted Interrupt (Zero Exit)',
            condition: 'postedIrq == true',
            targetStepId: 'step-vf-posted-irq-deliver',
          },
          {
            label: 'Host Remapped IRQ -> KVM Inject',
            condition: 'postedIrq == false',
            targetStepId: 'step-vf-remapped-kvm-irq',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.2.1 (CQE), Section 4.2.4 (Phase Tag) & Section 8.2.7',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Secondary Controller CQE Post (RO=0)',
                description:
                  'Enforces PCIe ordering so guest drivers never observe CQE Phase Tag flip before payload writes are coherent.',
              },
            ],
            notes:
              'VF1 uses its dedicated assigned VQ and VI flexible resources without contending with sibling VFs.',
            sourceCitation:
              'nvme-base-2.4 Sec. 4.2.1, 4.2.4 & 8.2.7 (pp. 170-172, 182, 744-749); pcie-base-6.0 Sec. 2.4.1 (pp. 222-223)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 4.2.1, 4.2.4 & 8.2.7 (pp. 170-172, 182, 744-749); pcie-base-6.0 Sec. 2.4.1 (pp. 222-223)',
      },
      {
        id: 'step-vf-posted-irq-deliver',
        title: 'VF1 MSI-X Posted Interrupt Sets vCPU PIR Bit Directly in Hardware (Zero VM-Exit)',
        explanation:
          'VF1 fires its assigned VI MSI-X 1-DW Posted Write (RO=0). The Root Complex IOMMU Interrupt Remapping Table Entry (IRTE) verifies VF1 Requester ID 03:00.1, sees Posted Mode enabled, atomically sets the target guest vector bit in VM-A 64-byte Posted-Interrupt Descriptor (PIR) + ON bit, and signals the physical Notification Vector—delivering the virtual interrupt directly to running vCPU 2 in hardware with zero VM-Exit.',
        focusEntityId: 'rc-msix-router',
        activeEntityIds: [
          'nvme-io-cq',
          'nvme-msix-coalescing',
          'pcie-msix-table',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'rc-msix-router',
          'host-kernel-irq-msix',
          'virt-kvm-hypervisor',
          'host-cpu-vmx-ept',
        ],
        activeLinkIds: [
          'bus-iocq-to-coalescing',
          'bus-coalescing-to-msix',
          'bus-tl-to-msix',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-irq-kernel',
          'bus-irq-kernel-to-kvm-posted',
          'bus-kvm-to-vmx-ept',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'rc-msix-router',
            kind: 'MappingTable',
            summary: 'IRTE verifies BDF 03:00.1 & posts vector atomically into VM-A PID.PIR (ON=1)',
            mappingUpdates: [
              {
                entryId: 'irte-entry-2',
                status: 'hit',
                meta: 'VT-d Posted Mode -> PID 0x8F4000 PIR Bit Set (0 VM-Exit)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-kernel-irq-msix',
            kind: 'MappingTable',
            summary: 'IRQ 142 bypasses host ISR via hardware Posted Interrupt Descriptor 0x8F4000',
            mappingUpdates: [
              {
                entryId: 'irq-vec-vm-vf1',
                status: 'hit',
                meta: 'Posted Direct -> VM-A vCPU 2 (No Host Trap)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-kvm-hypervisor',
            kind: 'MappingTable',
            summary: 'APICv/AVIC syncs PIR -> vIRR directly inside running vCPU 2',
            mappingUpdates: [
              {
                entryId: 'kvm-state-posted',
                status: 'hit',
                meta: 'Hardware Posted IRQ Delivered · 0 VM-Exits',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Guest Reaps CQE & Rings CQ1HDBL',
            condition: 'Posted interrupt delivered to running vCPU 2',
            targetStepId: 'step-vf-guest-reap-ack',
          },
        ],
        whenParams: { postedIrq: true },
        specOverlays: [
          {
            specName: 'PCIe Base 6.0 & Linux KVM Posted Interrupts (VT-d / AVIC)',
            sectionRef: 'PCIe 6.0 Sec. 6.1.4.4 (MSI-X) & Linux KVM/VFIO Posted Interrupt Architecture',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'Posted-Interrupt Descriptor (PIR[255:0], ON, NV, NDST)',
                size: '64 B',
                description:
                  'IOMMU IRTE atomically updates PIR and fires Notification Vector so CPU VMX merges PIR into vIRR without exiting guest non-root mode.',
              },
            ],
            notes:
              'Completes a true zero-VM-exit end-to-end I/O cycle from doorbell write through completion interrupt.',
            sourceCitation:
              'pcie-base-6.0 Sec. 6.1.4.4 (p. 664); links-gpu-virtualization (Linux Kernel VFIO Driver API); book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588-589, 593)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 6.1.4.4 (p. 664); links-gpu-virtualization (Linux Kernel VFIO Driver API); book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588-589, 593)',
      },
      {
        id: 'step-vf-remapped-kvm-irq',
        title: 'Remapped VF1 MSI-X Wakes Host IRQ Handler -> KVM Injects Virtual IRQ',
        explanation:
          'Without hardware Posted Interrupts (or if vCPU 2 is currently descheduled), the remapped VF1 MSI-X interrupts a host CPU core. VFIO triggers the VM KVM irqfd handler, causing KVM to wake vCPU 2 and inject the virtual MSI-X vector into VM-A vAPIC on VM-Entry.',
        focusEntityId: 'host-kernel-irq-msix',
        activeEntityIds: [
          'pcie-msix-table',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'rc-msix-router',
          'host-kernel-irq-msix',
          'virt-kvm-hypervisor',
          'virt-guest-kernel',
        ],
        activeLinkIds: [
          'bus-tl-to-msix',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-irq-kernel',
          'bus-irq-kernel-to-kvm-posted',
          'bus-kvm-to-guest-kernel',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-kernel-irq-msix',
            kind: 'MappingTable',
            summary: 'Host IRQ 142 catches VF1 MSI-X and signals VFIO -> KVM irqfd',
            mappingUpdates: [
              {
                entryId: 'irq-vec-vm-vf1',
                status: 'remapped',
                meta: 'Host ISR -> VFIO irqfd -> KVM vCPU 2 Wakeup',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-kvm-hypervisor',
            kind: 'MappingTable',
            summary: 'KVM performs VM-Exit/Entry injection of VF1 virtual MSI-X vector',
            mappingUpdates: [
              {
                entryId: 'kvm-state-irqfd',
                status: 'hit',
                meta: 'Software Virtual IRQ Injected (Posted Mode Disabled)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Guest Reaps CQE & Rings CQ1HDBL',
            condition: 'Virtual IRQ delivered to guest vCPU',
            targetStepId: 'step-vf-guest-reap-ack',
          },
        ],
        whenParams: { postedIrq: false },
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 11, Section 11.2.2 & 11.2.4 (Guest Exits & Injected Interrupts)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'VFIO irqfd Fallback Injection',
                description:
                  'Host kernel handles physical VF MSI-X and injects the corresponding virtual vector into KVM vAPIC.',
              },
            ],
            notes:
              'Adds one host interrupt + VM-entry transition compared to hardware Posted Interrupts while preserving direct submission and DMA.',
            sourceCitation:
              'book-systems-perf-2e Ch. 11 Sec. 11.2.2 & 11.2.4 (pp. 590-591, 604); links-gpu-virtualization (Linux Kernel VFIO Driver API)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.2 & 11.2.4 (pp. 590-591, 604); links-gpu-virtualization (Linux Kernel VFIO Driver API)',
      },
      {
        id: 'step-vf-guest-reap-ack',
        title: 'Guest NVMe Driver Harvests CQE & Rings VF1 BAR0 CQ1HDBL Directly',
        explanation:
          'VM-A guest nvme.ko reads the newly posted CQE (Phase Tag P=1, Status=00h) directly from guest CQ1 memory, updates VF1 BAR0 CQ1HDBL=5 via uncacheable passthrough MMIO (zero VM-Exit), and returns the completed 4 KiB read buffer to the guest application at bare-metal latency.',
        focusEntityId: 'virt-guest-nvme-vf-driver',
        activeEntityIds: [
          'virt-guest-vm',
          'virt-guest-kernel',
          'virt-guest-nvme-vf-driver',
          'nvme-secondary-controller',
          'nvme-controller',
          'nvme-io-cq',
        ],
        activeLinkIds: [
          'bus-guest-kernel-to-nvme-vf',
          'bus-guest-nvme-vf-to-secondary-ctrl',
          'bus-secondary-ctrl-to-nvme-ctrl',
          'bus-ctrl-to-iocq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-guest-nvme-vf-driver',
            kind: 'RingBuffer',
            summary: 'Guest nvme.ko advances SQ Head to 6, harvests CQE & writes VF1 CQ1HDBL=5',
            pointerUpdates: [{ pointerId: 'gvf-sq-head', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'CQE Posted',
                hex: '0x00',
                state: 'completed',
                meta: 'VF1 Direct CQ1HDBL=5 · Bare-Metal Latency',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'VF1 CQ1 Head advances to 5; slot 4 retired',
            pointerUpdates: [{ pointerId: 'iocq-head', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'VF1 CID=0401',
                hex: '0x0000',
                state: 'completed',
                meta: 'P=1 ACK via Guest Direct VF1 CQ1HDBL=5',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
            sectionRef: 'Section 3.1.2 (CQyHDBL) & Systems Perf 2e Table 11.7',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'VF1 CQ1HDBL',
                offset: 'VF BAR0 + 100Ch',
                bits: '15:0',
                value: '0x0005',
                description: 'Guest driver releases consumed CQE slot directly in VF1 hardware.',
              },
            ],
            notes:
              'Delivers bare-metal throughput and microsecond latency inside a hardware-isolated VM, trading off live-migration simplicity (Systems Perf 2e p. 593).',
            sourceCitation:
              'nvme-pcie-transport Sec. 3.1.2 Fig. 6 (p. 11); book-systems-perf-2e Ch. 11 Sec. 11.2.2 & 11.6 Table 11.7 (pp. 593-594, 635)',
          },
        ],
        sourceCitation:
          'nvme-pcie-transport Sec. 3.1.2 Fig. 6 (p. 11); book-systems-perf-2e Ch. 11 Sec. 11.2.2 & 11.6 Table 11.7 (pp. 593-594, 635)',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 4.2 & 8.2.7 (pp. 170-182, 744-749); nvme-pcie-transport Sec. 3.1.2 (pp. 10-11); pcie-base-6.0 Sec. 6.1.4.4, 9.3.3 & Ch. 10 (pp. 664, 1450-1462, 1469-1501); book-systems-perf-2e Ch. 11 Sec. 11.2 & 11.6 (pp. 587-598, 634-636); links-gpu-virtualization (Linux Kernel VFIO Driver API)',
  },

  // =========================================================================
  // 4. Container Storage I/O: Namespaces + cgroup v2 io.max / io.weight -> NVMe
  // =========================================================================
  {
    id: 'flow-container-cgroup-io',
    title: 'Container Storage I/O: Namespaces -> Shared VFS -> cgroup v2 io.max / io.weight -> NVMe',
    domain: 'host-virtualization',
    summary:
      'Traces a single I/O inside an OS container across Linux namespaces, the shared host VFS/Page Cache, cgroup v2 io.max hard caps vs. io.weight proportional sharing at blk-mq, and native NVMe execution—contrasting container density and zero-hypervisor speed against VM kernel isolation.',
    triggerPaths: ['container-cgroup-io'],
    parameters: [
      {
        id: 'cgroupPolicy',
        label: 'cgroup v2 IO Control',
        type: 'enum',
        defaultValue: 'io-max-cap',
        options: [
          {
            value: 'io-max-cap',
            label: 'io.max Hard Ceiling (rbps / wbps / wiops)',
            description:
              'Enforces strict per-device bandwidth and IOPS caps via blk-throttle even when the NVMe drive has spare capacity',
          },
          {
            value: 'io-weight-share',
            label: 'io.weight Proportional Share (iocost / BFQ)',
            description:
              'Work-conserving proportional sharing (1..10000) that partitions NVMe bandwidth across pods only under device contention',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'step-ctr-ns-syscall',
        title: 'Container Process Issues I/O Inside Isolated Linux Namespaces',
        explanation:
          'A containerized microservice issues a standard read/write syscall (or io_uring SQE) directly into the shared host Linux kernel—there is no guest kernel and no VM-exit. Linux namespaces filter its view: the mnt namespace scopes its root filesystem (e.g., OverlayFS upper/lower mount), pid isolates /proc visibility, and the cgroup namespace scopes its resource hierarchy.',
        focusEntityId: 'virt-linux-namespaces',
        activeEntityIds: [
          'host-user-app',
          'virt-container-runtime',
          'virt-linux-namespaces',
          'host-vfs-page-cache',
        ],
        activeLinkIds: [
          'bus-user-app-to-container',
          'bus-container-to-namespaces',
          'bus-namespaces-to-vfs',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-user-app',
            kind: 'RingBuffer',
            summary: 'Container process submits 4 KiB write directly to host kernel (0 VM-exits)',
            pointerUpdates: [{ pointerId: 'iouring-sq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'Pod WR 4K',
                hex: '0x04',
                state: 'queued',
                meta: 'Container PID 1 -> Shared Host Kernel',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-linux-namespaces',
            kind: 'MappingTable',
            summary: 'mnt & cgroup namespaces scope path resolution and attach pod cgroup tag',
            mappingUpdates: [
              {
                entryId: 'ns-mnt',
                status: 'hit',
                meta: 'OverlayFS Upper/Lower Mount View Filtered',
                mutated: true,
              },
              {
                entryId: 'ns-user-cgroup',
                status: 'hit',
                meta: 'Attached to /sys/fs/cgroup/pod-batch-b',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Enter Shared Host VFS & Page Cache',
            condition: 'Namespace mount path resolved',
            targetStepId: 'step-ctr-shared-vfs-pagecache',
          },
        ],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 11, Section 11.3.1 (OS Virtualization — Namespaces, Table 11.1)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Linux Namespaces (mnt, pid, net, ipc, uts, user, cgroup, time)',
                description:
                  'Filters a container process view of mounts, PIDs, and cgroup trees while sharing the single underlying host OS kernel.',
              },
            ],
            notes:
              'Containers pair namespaces + cgroups + seccomp-bpf rather than running a hypervisor and separate guest OS.',
            sourceCitation:
              'book-systems-perf-2e Ch. 11 Sec. 11.3 & 11.3.1 Table 11.1 (pp. 605-609)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.3 & 11.3.1 Table 11.1 (pp. 605-609)',
      },
      {
        id: 'step-ctr-shared-vfs-pagecache',
        title: 'Shared Host VFS & Unified Page Cache (No Guest Kernel, No Double Caching)',
        explanation:
          'Unlike a hardware VM (which incurs separate guest kernel RAM and risks host+guest double caching), the container traverses the single host VFS and unified Page Cache (with OverlayFS able to share read-only lower-layer page frames across pods). On a cache miss or direct/writeback bio, VFS tags the struct bio with the container cgroup ID and passes it to the cgroup v2 IO controller.',
        focusEntityId: 'host-vfs-page-cache',
        activeEntityIds: [
          'virt-linux-namespaces',
          'host-vfs-page-cache',
          'virt-cgroup-v2-io',
        ],
        activeLinkIds: ['bus-namespaces-to-vfs', 'bus-vfs-to-cgroup-io'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-vfs-page-cache',
            kind: 'CellMatrix',
            summary: 'Shared host Page Cache builds cgroup-tagged bio (P10) without VM double caching',
            cellUpdates: [
              {
                cellId: 'page-cache-frame-2-2',
                state: 'writeback',
                label: 'P10 (Pod)',
                hex: '0xA000',
                tooltip: 'Single unified host Page Cache frame tagged for pod-batch-b cgroup IO',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'cgroup v2 io.max Hard Ceiling',
            condition: 'cgroupPolicy == io-max-cap',
            targetStepId: 'step-ctr-cgroup-iomax-throttle',
          },
          {
            label: 'cgroup v2 io.weight Proportional Share',
            condition: 'cgroupPolicy == io-weight-share',
            targetStepId: 'step-ctr-cgroup-ioweight-share',
          },
        ],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 11, Section 11.3.2 (OverlayFS) & Table 11.7 (Container vs. VM)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Unified Host Page Cache & OverlayFS',
                description:
                  'Avoids VM double caching and shares identical lower-layer pages across containers, though OverlayFS adds VFS wrapper calls (ovl_write_iter) at high IOPS.',
              },
            ],
            notes:
              'Shared kernel memory structures (e.g., dcache, Page Cache) boost density but introduce noisy-neighbor kernel contention absent in hardware VMs.',
            sourceCitation:
              'book-systems-perf-2e Ch. 11 Sec. 11.3.2 (pp. 611-613) & Sec. 11.6 Table 11.7 (pp. 634-635)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.3.2 (pp. 611-613) & Sec. 11.6 Table 11.7 (pp. 634-635)',
      },
      {
        id: 'step-ctr-cgroup-iomax-throttle',
        title: 'cgroup v2 io.max Enforces Hard BPS/IOPS Cap via blk-throttle',
        explanation:
          'Before the bio reaches blk-mq hardware dispatch queues, the cgroup v2 IO controller inspects /sys/fs/cgroup/pod-batch-b/io.max (e.g., wbps=256M wiops=20K for the target NVMe major:minor). Because io.max enforces a strict non-work-conserving ceiling via blk-throttle, bursts exceeding the pod token budget are queued/delayed even if the underlying NVMe drive is otherwise idle.',
        focusEntityId: 'virt-cgroup-v2-io',
        activeEntityIds: [
          'virt-container-runtime',
          'virt-cgroup-v2-io',
          'host-blk-mq',
        ],
        activeLinkIds: ['bus-container-to-cgroup-io', 'bus-cgroup-io-to-blkmq'],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-cgroup-v2-io',
            kind: 'MappingTable',
            summary: 'cgroup v2 io.max (wbps=256M, wiops=20K) throttles pod-batch-b burst via blk-throttle',
            mappingUpdates: [
              {
                entryId: 'cg-io-tenant-b',
                status: 'remapped',
                meta: 'io.max Cap Enforced -> Token Budget Checked Before blk-mq',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-blk-mq',
            kind: 'RingBuffer',
            summary: 'Throttled bio admitted to blk-mq Tag 5 once io.max token bucket refills',
            pointerUpdates: [{ pointerId: 'blkmq-tag-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'io.max OK',
                hex: '0x05',
                state: 'queued',
                meta: 'pod-batch-b Admitted Under 256 MB/s Cap',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Dispatch to Shared blk-mq & nvme.ko',
            condition: 'bio passes io.max token check',
            targetStepId: 'step-ctr-blkmq-nvme-submit',
          },
        ],
        whenParams: { cgroupPolicy: 'io-max-cap' },
        specOverlays: [
          {
            specName: 'Linux Kernel cgroup v2 IO Controller & Systems Performance 2e',
            sectionRef: 'Documentation/admin-guide/cgroup-v2.rst (io.max) & Systems Perf 2e Sec. 11.3.3',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'io.max ($MAJ:$MIN rbps= wbps= riops= wiops=)',
                description:
                  'Hard absolute bandwidth/IOPS ceiling enforced per block device via blk-throttle (replaces cgroup v1 blkio.throttle.* controls).',
              },
            ],
            notes:
              'Prevents a noisy-neighbor container from saturating NVMe write bandwidth, though hard caps can leave idle device throughput unused.',
            sourceCitation:
              'links-gpu-virtualization (Linux cgroup v2 IO Controller); book-systems-perf-2e Ch. 11 Sec. 11.3.1 & 11.3.3 Table 11.5 (pp. 609-610, 616-617)',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (Linux cgroup v2 IO Controller); book-systems-perf-2e Ch. 11 Sec. 11.3.1 & 11.3.3 Table 11.5 (pp. 609-610, 616-617)',
      },
      {
        id: 'step-ctr-cgroup-ioweight-share',
        title: 'cgroup v2 io.weight Arbitrates Proportional Share Under Contention (iocost/BFQ)',
        explanation:
          'With proportional weight control enabled (/sys/fs/cgroup/*/io.weight in range 1..10000, default 100), blk-mq uses iocost (or BFQ) cost models to divide NVMe bandwidth dynamically when pods compete—granting pod-db-a (weight 500) 5x the congested I/O share of pod-batch-b (weight 100), while remaining work-conserving so idle capacity can still be consumed.',
        focusEntityId: 'virt-cgroup-v2-io',
        activeEntityIds: [
          'virt-container-runtime',
          'virt-cgroup-v2-io',
          'host-blk-mq',
        ],
        activeLinkIds: ['bus-container-to-cgroup-io', 'bus-cgroup-io-to-blkmq'],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-cgroup-v2-io',
            kind: 'MappingTable',
            summary: 'io.weight (500 vs 100) schedules proportional work-conserving share across pods',
            mappingUpdates: [
              {
                entryId: 'cg-io-tenant-a',
                status: 'hit',
                meta: 'io.weight=500 -> 5:1 Priority Share Under Contention',
                mutated: true,
              },
              {
                entryId: 'cg-io-tenant-b',
                status: 'valid',
                meta: 'io.weight=100 -> Work-Conserving Share Scheduled',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-blk-mq',
            kind: 'RingBuffer',
            summary: 'blk-mq dispatches weighted pod bio into Tag 5 via iocost/BFQ policy',
            pointerUpdates: [{ pointerId: 'blkmq-tag-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'io.weight',
                hex: '0x05',
                state: 'queued',
                meta: 'Weighted Proportional Dispatch -> hctx0',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Dispatch to Shared blk-mq & nvme.ko',
            condition: 'Weighted share granted by iocost/BFQ',
            targetStepId: 'step-ctr-blkmq-nvme-submit',
          },
        ],
        whenParams: { cgroupPolicy: 'io-weight-share' },
        specOverlays: [
          {
            specName: 'Linux Kernel cgroup v2 IO Controller & Systems Performance 2e',
            sectionRef: 'Documentation/admin-guide/cgroup-v2.rst (io.weight) & Systems Perf 2e Ch. 9 Sec. 9.9',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'io.weight (1..10000, default 100)',
                description:
                  'Work-conserving proportional I/O priority across cgroups on congested blk-mq NVMe queues via iocost or BFQ.',
              },
            ],
            notes:
              'Systems Performance 2e Ch. 11 Sec. 11.3.3 distinguishes priorities (weights) from hard limits (caps); both are often combined in multi-tenant clusters.',
            sourceCitation:
              'links-gpu-virtualization (Linux cgroup v2 IO Controller); book-systems-perf-2e Ch. 9 Sec. 9.9 (p. 494) & Ch. 11 Sec. 11.3.3 (pp. 613, 616-617)',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (Linux cgroup v2 IO Controller); book-systems-perf-2e Ch. 9 Sec. 9.9 (p. 494) & Ch. 11 Sec. 11.3.3 (pp. 613, 616-617)',
      },
      {
        id: 'step-ctr-blkmq-nvme-submit',
        title: 'Shared Host blk-mq & nvme.ko Submit Native 64B SQE & Ring BAR0 Doorbell',
        explanation:
          'Once admitted by the cgroup v2 IO controller, the request traverses the exact same bare-metal host blk-mq and nvme.ko fast path: nvme.ko writes a 64B Write SQE (OPC=01h, CID=0x0502) into host IOSQ1 and rings physical BAR0 SQ1TDBL over PCIe 6.0—incurring zero virtualization or hypervisor I/O overhead.',
        focusEntityId: 'host-blk-mq',
        activeEntityIds: [
          'virt-cgroup-v2-io',
          'host-blk-mq',
          'host-nvme-driver',
          'host-dram-memory',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
        ],
        activeLinkIds: [
          'bus-cgroup-io-to-blkmq',
          'bus-blkmq-to-nvme-drv',
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iosq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-blk-mq',
            kind: 'RingBuffer',
            summary: 'blk-mq dispatches Tag 5 directly to shared host nvme.ko',
            slotUpdates: [
              {
                index: 5,
                label: 'Tag 5 Active',
                hex: '0x05',
                state: 'active',
                meta: 'Zero Hypervisor Overhead -> nvme.ko',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-nvme-driver',
            kind: 'BitfieldStrip',
            summary: 'nvme.ko builds 64B Write SQE (OPC=01h, CID=0x0502) on shared PF queue',
            bitfieldUpdates: [
              { fieldId: 'nvme-drv-cdw0-opc', valueHex: '0x01', mutated: true },
              { fieldId: 'nvme-drv-cdw0-cid', valueHex: '0x0502', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'Physical PF SQ1 Tail advances to 7 (slot 6 queued with Write 01h)',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 7 }],
            slotUpdates: [
              {
                index: 6,
                label: 'Write (01h)',
                hex: '0x01',
                state: 'queued',
                meta: 'CID=0502 Shared Host PF Queue',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'NVMe DMAs Payload & Posts CQE',
            condition: 'Physical BAR0 SQ1TDBL rung',
            targetStepId: 'step-ctr-nvme-dma-host-dram',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 3.3.6 Write Command (Opcode 01h) & Systems Perf 2e Table 11.7',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'NVMe Write SQE (OPC=01h)',
                offset: 'SQE 03:00',
                value: '01h (H2C Write)',
                description:
                  'Host nvme.ko submits container block writes natively on the shared physical controller.',
              },
            ],
            notes:
              'Because all containers share one host nvme.ko and PF queues, per-tenant hardware queue isolation (unlike SR-IOV VFs) is absent—relying on cgroup v2 software QoS.',
            sourceCitation:
              'nvm-command-set Sec. 3.3.6 (pp. 55-58); book-systems-perf-2e Ch. 11 Sec. 11.6 Table 11.7 (p. 635)',
          },
        ],
        sourceCitation:
          'nvm-command-set Sec. 3.3.6 (pp. 55-58); nvme-pcie-transport Sec. 3.1.2 (p. 10); book-systems-perf-2e Ch. 11 Sec. 11.6 Table 11.7 (p. 635)',
      },
      {
        id: 'step-ctr-nvme-dma-host-dram',
        title: 'NVMe Controller Fetches Write Payload from Shared Host DRAM & Posts CQE',
        explanation:
          'The NVMe controller fetches the 64B Write SQE, reads the 4 KiB write payload from shared Host DRAM DMA0 via PCIe MRd64 through the host IOMMU, commits it to SSD write buffer/media, and posts a 16B CQE (Phase Tag P=1, Status=00h) to host CQ1.',
        focusEntityId: 'nvme-prp-sgl-dma',
        activeEntityIds: [
          'nvme-io-cq',
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iocq',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-iommu-to-dram',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-prp-sgl-dma',
            kind: 'MappingTable',
            summary: 'NVMe DMA engine reads 4 KiB write payload from shared Host DRAM via MRd64',
            mappingUpdates: [
              {
                entryId: 'prp1-entry',
                status: 'hit',
                meta: 'H2C 4 KiB Write Payload Fetched via Host IOMMU',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'CQ1 slot 4 posted (P=1, Status=00h); Tail advances to 5',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQ1 CID=0502',
                hex: '0x0000',
                state: 'active',
                meta: 'P=1 Write Committed · Shared Host CQ1',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Complete via Host MSI-X',
            condition: 'CQE posted to shared host CQ1',
            targetStepId: 'step-ctr-msix-wakeup-tradeoff',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.2.1 (CQE) & Section 4.3.1 (PRP DMA)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Host-to-Controller Write DMA + CQE',
                description:
                  'Single IOMMU domain serves the shared host NVMe driver; isolation between containers is enforced in OS software rather than per-VF PCIe hardware.',
              },
            ],
            notes:
              'Contrasts sharply with SR-IOV VF passthrough where each VM receives an independent PCIe Requester ID and hardware IOMMU domain.',
            sourceCitation:
              'nvme-base-2.4 Sec. 4.2.1 & 4.3.1 (pp. 170-172, 184-185); book-systems-perf-2e Ch. 11 Sec. 11.3 (pp. 606-607)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 4.2.1 & 4.3.1 (pp. 170-172, 184-185); book-systems-perf-2e Ch. 11 Sec. 11.3 (pp. 606-607)',
      },
      {
        id: 'step-ctr-msix-wakeup-tradeoff',
        title: 'Host MSI-X Wakes Container Thread — Isolation Contrast vs. Hardware VMs',
        explanation:
          'Host MSI-X Vector 1 fires nvme_irq() directly on Core 1, completes the bio, updates cgroup v2 io.stat counters, and wakes the container thread—achieving bare-metal latency and superior host observability. Trade-off vs. VMs: because all pods share one kernel, containers carry weaker security isolation, shared kernel-panic fate, and shared-cache/dcache noisy-neighbor risk.',
        focusEntityId: 'host-kernel-irq-msix',
        activeEntityIds: [
          'rc-root-ports',
          'rc-msix-router',
          'host-kernel-irq-msix',
          'host-nvme-driver',
          'host-blk-mq',
          'virt-cgroup-v2-io',
          'virt-container-runtime',
          'host-user-app',
        ],
        activeLinkIds: [
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-irq-kernel',
          'bus-irq-kernel-to-nvme-drv',
          'bus-blkmq-to-nvme-drv',
          'bus-cgroup-io-to-blkmq',
          'bus-container-to-cgroup-io',
          'bus-user-app-to-container',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-kernel-irq-msix',
            kind: 'MappingTable',
            summary: 'Single native host MSI-X IRQ 128 completes container I/O (no guest IRQ hop)',
            mappingUpdates: [
              {
                entryId: 'irq-vec-host-cq1',
                status: 'hit',
                meta: 'Native Host IRQ -> Container Thread Awakened',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-user-app',
            kind: 'RingBuffer',
            summary: 'Container I/O completes with near-bare-metal latency; CQ Tail -> 1',
            pointerUpdates: [{ pointerId: 'iouring-cq-tail', index: 1 }],
            slotUpdates: [
              {
                index: 4,
                label: 'Pod WR Done',
                hex: '0x00',
                state: 'completed',
                meta: 'Shared Kernel Fast Path · io.stat Accounted',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-cgroup-v2-io',
            kind: 'MappingTable',
            summary: 'cgroup v2 io.stat records completed bytes/IOPS for host observability',
            mappingUpdates: [
              {
                entryId: 'cg-io-tenant-b',
                status: 'valid',
                meta: 'io.stat Updated · Shared Kernel Isolation Boundary',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 11, Section 11.3 (pp. 606-607, 612-613) & Section 11.6 Table 11.7',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Container vs. VM Isolation Trade-Off',
                description:
                  'Containers deliver near-bare-metal I/O throughput, zero double caching, and host observability, whereas VMs provide stronger kernel/hardware fault isolation.',
              },
            ],
            notes:
              'Lightweight microVMs (e.g., Firecracker, Sec. 11.4 pp. 630-632) bridge the gap by pairing dedicated guest kernels with container-like startup density.',
            sourceCitation:
              'book-systems-perf-2e Ch. 11 Sec. 11.3, 11.4 & 11.6 Table 11.7 (pp. 606-607, 612-613, 630-636)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.3, 11.4 & 11.6 Table 11.7 (pp. 606-607, 612-613, 630-636)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 9 Sec. 9.9 (p. 494) & Ch. 11 Sec. 11.3-11.6 (pp. 605-636); nvm-command-set Sec. 3.3.6 (pp. 55-58); nvme-base-2.4 Sec. 4.2-4.3 (pp. 170-185); links-gpu-virtualization (Linux cgroup v2 IO Controller)',
  },

  // =========================================================================
  // 5. GPU Tenancy Models & NVMe-to-HBM GPUDirect Storage / P2P DMA
  // =========================================================================
  {
    id: 'flow-gpu-tenancy-models',
    title: 'GPU Tenancy Models (1:1 Passthrough, NVIDIA MIG, vGPU Time-Slice, AMD SR-IOV) & NVMe->HBM P2P DMA',
    domain: 'host-virtualization',
    summary:
      'Compares hardware and scheduler isolation across four multi-tenant GPU deployment models—1:1 VFIO passthrough, NVIDIA MIG hardware slices, NVIDIA vGPU time-slicing, and AMD Instinct SR-IOV/MxGPU VFs—and traces how GPUDirect Storage / PCIe P2P DMA from NVMe lands safely inside that tenant HBM allocation.',
    triggerPaths: ['gpu-tenant-io'],
    parameters: [
      {
        id: 'gpuTenancy',
        label: 'GPU Tenancy Model',
        type: 'enum',
        defaultValue: 'nvidia-mig',
        options: [
          {
            value: 'passthrough-1to1',
            label: '1:1 Whole-GPU Passthrough (VFIO)',
            description:
              'Entire physical GPU, all SMs, full HBM3e, and exclusive IOMMU domain assigned to one VM',
          },
          {
            value: 'nvidia-mig',
            label: 'NVIDIA MIG Hardware Instance',
            description:
              'Hardware-partitioned GPC/SM slices, dedicated L2 cache banks, memory controllers, and isolated HBM slices',
          },
          {
            value: 'nvidia-vgpu-timeslice',
            label: 'NVIDIA vGPU Time-Slice',
            description:
              'Hypervisor scheduler context-switches shared SMs across VMs (Best-Effort / Equal / Fixed Share) with partitioned VRAM',
          },
          {
            value: 'amd-sriov-vf',
            label: 'AMD Instinct SR-IOV / MxGPU VF',
            description:
              'Hardware PCIe SR-IOV VF managed by host GIM driver with per-VF BDF/IOMMU domain and partitioned compute/HBM slices',
          },
        ],
      },
      {
        id: 'p2pMode',
        label: 'NVMe -> GPU Data Path',
        type: 'enum',
        defaultValue: 'direct-gds-p2p',
        options: [
          {
            value: 'direct-gds-p2p',
            label: 'Direct PCIe P2P DMA (GDS / dma-buf)',
            description:
              'NVMe streams MWr64 directly across PCIe switch into tenant GPU BAR1 HBM aperture via ACS Direct Translated P2P',
          },
          {
            value: 'host-dram-bounce',
            label: 'ACS Redirect / Host DDR5 Bounce',
            description:
              'Switch ACS redirects P2P upstream through IOMMU into Host DDR5 bounce buffer before GPU Copy Engine H2D transfer',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'step-gpu-tenant-io-request',
        title: 'AI Framework Requests Checkpoint Load into Assigned GPU Tenant HBM',
        explanation:
          'A tenant AI workload (PyTorch Distributed Checkpoint / cuFile or ROCm dma-buf loader) allocates a tensor destination buffer in its assigned GPU HBM space and registers that buffer for direct storage ingress. The GPU BAR1 / peer-memory layer maps the tenant HBM pages into a 64-bit Prefetchable PCIe aperture scoped strictly to that tenant.',
        focusEntityId: 'host-app-ai-framework',
        activeEntityIds: [
          'host-app-ai-framework',
          'virt-gpu-tenancy',
          'gpu-dma-p2p-gds',
        ],
        activeLinkIds: ['bus-ai-framework-to-gpu-tenancy', 'bus-ai-framework-to-gds'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-app-ai-framework',
            kind: 'RingBuffer',
            summary: 'AI framework queues 256 KiB checkpoint tensor read in slot 5 (Tail -> 6)',
            pointerUpdates: [{ pointerId: 'ai-q-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'DCP GDS RD',
                hex: '0x05',
                state: 'queued',
                meta: 'cuFileRead / dma-buf -> Tenant HBM Tensor',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-dma-p2p-gds',
            kind: 'MappingTable',
            summary: 'Tenant HBM tensor buffer pinned into GPU BAR1 PCIe P2P aperture',
            mappingUpdates: [
              {
                entryId: 'gds-bar1-map-2',
                status: 'remapped',
                meta: 'Tenant HBM Aperture Pinned -> BAR1 0x200_4080_0000',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: '1:1 Whole-GPU Passthrough',
            condition: 'gpuTenancy == passthrough-1to1',
            targetStepId: 'step-gpu-iso-passthrough-1to1',
          },
          {
            label: 'NVIDIA MIG Hardware Slices',
            condition: 'gpuTenancy == nvidia-mig',
            targetStepId: 'step-gpu-iso-nvidia-mig',
          },
          {
            label: 'NVIDIA vGPU Time-Slice',
            condition: 'gpuTenancy == nvidia-vgpu-timeslice',
            targetStepId: 'step-gpu-iso-nvidia-vgpu',
          },
          {
            label: 'AMD Instinct SR-IOV VF',
            condition: 'gpuTenancy == amd-sriov-vf',
            targetStepId: 'step-gpu-iso-amd-sriov-vf',
          },
        ],
        specOverlays: [
          {
            specName: 'NVIDIA Magnum IO GPUDirect Storage & PCIe Base 6.0',
            sectionRef: 'cuFile Buffer Registration & PCIe 6.0 Sec. 7.5.1.2 (64-bit Prefetchable BAR)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'cuFileRegisterBuffer / Linux dma-buf BAR1 Pin',
                description:
                  'Exposes tenant-owned GPU HBM pages as PCIe bus addresses so an NVMe controller can DMA tensors straight into GPU memory.',
              },
            ],
            notes:
              'Isolation guarantees depend on how the underlying GPU silicon and IOMMU partition SMs, L2, HBM controllers, and PCIe BAR1 ranges.',
            sourceCitation:
              'links-gpu-virtualization (NVIDIA Magnum IO GPUDirect Storage cuFile Guide & PyTorch DCP); pcie-base-6.0 Appendix A.1 (p. 1521)',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (NVIDIA Magnum IO GPUDirect Storage cuFile Guide & PyTorch DCP); pcie-base-6.0 Appendix A.1 (p. 1521)',
      },
      {
        id: 'step-gpu-iso-passthrough-1to1',
        title: '1:1 Passthrough: Whole GPU Silicon, Full HBM3e & Exclusive VFIO IOMMU Domain',
        explanation:
          'In 1:1 VFIO passthrough, the entire physical GPU PF (BDF 05:00.0) is bound to vfio-pci and handed exclusively to VM-B. Isolation boundary: 100% of SMs, L2 cache, HBM3e stacks, Copy Engines, and the full PCIe BAR1 window belong to one VM inside an exclusive IOMMU Stage-2 domain—zero noisy-neighbor interference, but zero GPU sharing across VMs.',
        focusEntityId: 'virt-gpu-passthrough-1to1',
        activeEntityIds: [
          'virt-gpu-passthrough-1to1',
          'host-kernel-vfio',
          'iommu-second-stage-tables',
          'host-gpu-complex',
          'gpu-sm-tensor-cores',
          'gpu-hbm3e-stacks',
        ],
        activeLinkIds: [
          'bus-gpu-p1to1-to-gpu-complex',
          'bus-gpu-p1to1-to-vfio',
          'bus-vfio-to-iommu-stage2',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-gpu-passthrough-1to1',
            kind: 'MappingTable',
            summary: 'VM-B owns whole GPU PF 05:00.0 (all SMs + full HBM3e + full BAR1)',
            mappingUpdates: [
              {
                entryId: 'gpu-p1to1-pf0',
                status: 'hit',
                meta: '100% Dedicated Silicon & Native Guest CUDA/ROCm Driver',
                mutated: true,
              },
              {
                entryId: 'gpu-p1to1-bar1',
                status: 'hit',
                meta: 'Full BAR1 Window Mapped Direct via VFIO + EPT',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-kernel-vfio',
            kind: 'MappingTable',
            summary: 'VFIO Group 21 isolates GPU PF0 inside VM-B exclusive IOMMU container',
            mappingUpdates: [
              {
                entryId: 'vfio-bind-gpu-pf',
                status: 'hit',
                meta: 'Dedicated IOMMU Domain for 1:1 GPU Passthrough',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'iommu-second-stage-tables',
            kind: 'MappingTable',
            summary: 'Stage-2 IOMMU maps VM-B P2P GPA -> GPU BAR1 HPA 0x200_4000_0000',
            mappingUpdates: [
              {
                entryId: 's2-iommu-gpu-p2p',
                status: 'hit',
                meta: 'Exclusive VM-B IOMMU P2P Mapping Armed',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-gpu-complex',
            kind: 'BitfieldStrip',
            summary: 'Whole GPU BAR1 P2P enabled exclusively for VM-B',
            bitfieldUpdates: [
              { fieldId: 'gpu-p2p-bar1-en', valueHex: '0x1', valueBin: '1', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Stage NVMe SGL Read to BAR1',
            condition: '1:1 GPU BAR1 aperture verified in VFIO IOMMU domain',
            targetStepId: 'step-gpu-nvme-sgl-submit',
          },
        ],
        whenParams: { gpuTenancy: 'passthrough-1to1' },
        specOverlays: [
          {
            specName: 'Linux Kernel VFIO API & Systems Performance, Second Edition',
            sectionRef: 'Documentation/driver-api/vfio.rst & Systems Perf 2e Ch. 11 Sec. 11.2.2',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: '1:1 VFIO PCIe Passthrough Domain',
                description:
                  'Assigns the entire physical PCIe GPU function and its IOMMU group to a single VM for native performance and complete hardware fault isolation.',
              },
            ],
            notes:
              'Provides the simplest GDS/P2P path when an NVMe VF or PF sits in the same VM IOMMU domain, at the cost of dedicating a whole GPU per tenant.',
            sourceCitation:
              'links-gpu-virtualization (Linux Kernel VFIO Driver API); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 593)',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (Linux Kernel VFIO Driver API); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 593)',
      },
      {
        id: 'step-gpu-iso-nvidia-mig',
        title: 'NVIDIA MIG: Hardware-Isolated GPCs, L2 Banks, Memory Controllers & HBM Slices',
        explanation:
          'With NVIDIA Multi-Instance GPU (MIG), physical silicon is spatially partitioned into independent GPU Instances (GI) and Compute Instances (CI)—e.g., GI0 owning GPC0..2, dedicated crossbar ports, dedicated L2 cache banks, dedicated HBM controllers, and isolated HBM slices. Hardware enforces deterministic QoS and fault isolation so a neighboring MIG slice cannot snoop, starve, or crash GI0.',
        focusEntityId: 'gpu-mig-slice-array',
        activeEntityIds: [
          'virt-gpu-nvidia-mig',
          'gpu-mig-slice-array',
          'gpu-sm-tensor-cores',
          'gpu-hbm3e-stacks',
        ],
        activeLinkIds: [
          'bus-gpu-mig-to-slice-array',
          'bus-mig-slice-to-sm',
          'bus-mig-slice-to-hbm3e',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-gpu-nvidia-mig',
            kind: 'CellMatrix',
            summary: 'MIG GPU Instance GI0 (3g slice) active; GI1/GI2/GI3 remain hardware-isolated',
            cellUpdates: [
              {
                cellId: 'mig-gi-0',
                state: 'mig-3g',
                label: 'GI0 (ACT)',
                hex: '3g.40gb',
                tooltip: 'Active MIG tenant owning dedicated GPCs, L2 banks, and HBM controllers',
                mutated: true,
              },
              {
                cellId: 'mig-gi-1',
                state: 'mig-3g',
                label: 'GI0 (HBM)',
                hex: 'ISO_MEM',
                tooltip: 'Dedicated HBM memory slice reachable only by GI0 GDS/DMA path',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-mig-slice-array',
            kind: 'CellMatrix',
            summary: 'Hardware crossbar locks GPC0-2 + L2 + HBM controllers exclusively to GI0',
            cellUpdates: [
              {
                cellId: 'mig-hw-slice-0',
                state: 'gi0-3g',
                label: 'GPC0+L2*',
                hex: 'GI0',
                tooltip: 'Hardware-isolated compute + L2 + HBM path for GI0 tenant',
                mutated: true,
              },
              {
                cellId: 'mig-hw-slice-1',
                state: 'gi0-3g',
                label: 'GPC1+L2*',
                hex: 'GI0',
                tooltip: 'Hardware-isolated compute + L2 + HBM path for GI0 tenant',
                mutated: true,
              },
              {
                cellId: 'mig-hw-slice-2',
                state: 'gi0-3g',
                label: 'GPC2+L2*',
                hex: 'GI0',
                tooltip: 'Hardware-isolated compute + L2 + HBM path for GI0 tenant',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Stage NVMe SGL Read to MIG HBM Slice',
            condition: 'MIG GI0 memory controller & HBM boundary locked',
            targetStepId: 'step-gpu-nvme-sgl-submit',
          },
        ],
        whenParams: { gpuTenancy: 'nvidia-mig' },
        specOverlays: [
          {
            specName: 'NVIDIA Multi-Instance GPU (MIG) User Guide',
            sectionRef: 'MIG Architecture, Hardware Isolation & GPU/Compute Instances',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'MIG GPU Instance (GI) & Compute Instance (CI)',
                description:
                  'Hard-partitions SM/GPC slices, on-chip crossbar ports, L2 cache banks, memory controllers, and HBM address ranges per tenant.',
              },
            ],
            notes:
              'Unlike time-slicing, MIG delivers guaranteed hardware QoS and fault containment; GDS cuFile transfers target only the HBM memory slice bound to that GI.',
            sourceCitation:
              'links-gpu-virtualization (NVIDIA MIG User Guide, "MIG Architecture & Profiles" & NVIDIA Magnum IO GPUDirect Storage cuFile Guide)',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (NVIDIA MIG User Guide, "MIG Architecture & Profiles" & NVIDIA Magnum IO GPUDirect Storage cuFile Guide)',
      },
      {
        id: 'step-gpu-iso-nvidia-vgpu',
        title: 'NVIDIA vGPU Time-Slice: Shared SMs Context-Switched by Hypervisor Scheduler',
        explanation:
          'In time-sliced NVIDIA vGPU mode, multiple VMs share the same physical GPU compute engines (SMs) while receiving statically partitioned framebuffer (HBM/VRAM) allocations. The host NVIDIA Virtual GPU Manager switches context between active vGPUs round-robin using Best-Effort, Equal Share, or Fixed Share scheduling—trading strict SM hardware isolation for higher utilization across bursty tenants.',
        focusEntityId: 'virt-gpu-nvidia-vgpu-timeslice',
        activeEntityIds: [
          'virt-kvm-hypervisor',
          'virt-gpu-nvidia-vgpu-timeslice',
          'host-gpu-complex',
          'gpu-sm-tensor-cores',
          'gpu-hbm3e-stacks',
        ],
        activeLinkIds: ['bus-kvm-to-vgpu-timeslice', 'bus-gpu-vgpu-to-gpu-complex'],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-gpu-nvidia-vgpu-timeslice',
            kind: 'RingBuffer',
            summary: 'vGPU hypervisor scheduler advances active time-slice quantum to VM2 (slot 2)',
            pointerUpdates: [
              { pointerId: 'vgpu-sched-active', index: 2 },
              { pointerId: 'vgpu-sched-next', index: 3 },
            ],
            slotUpdates: [
              {
                index: 1,
                label: 'VM1 Slice',
                hex: '0x01',
                state: 'completed',
                meta: 'Context Saved -> Preempted on Quantum Expiry',
                mutated: true,
              },
              {
                index: 2,
                label: 'VM2 Run',
                hex: '0x02',
                state: 'active',
                meta: 'Shared SMs Context-Switched (Fixed/Equal/Best-Effort)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-sm-tensor-cores',
            kind: 'CellMatrix',
            summary: 'Shared SMs wait on HBM tensor load during VM2 active scheduling quantum',
            cellUpdates: [
              {
                cellId: 'gpu-sm-cta-1-0',
                state: 'hbm-wait',
                label: 'VM2 W0',
                hex: 'VGPU',
                tooltip: 'Shared SM executing VM2 time-slice; isolated VRAM partition targeted',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Stage NVMe SGL Read to vGPU Framebuffer',
            condition: 'vGPU framebuffer slice mapped for active VM',
            targetStepId: 'step-gpu-nvme-sgl-submit',
          },
        ],
        whenParams: { gpuTenancy: 'nvidia-vgpu-timeslice' },
        specOverlays: [
          {
            specName: 'NVIDIA Virtual GPU (vGPU) Software User Guide',
            sectionRef: 'Time-Sliced vGPU Scheduling Policies (Best-Effort, Equal Share, Fixed Share)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'vGPU Hypervisor Time-Slice Scheduler',
                description:
                  'Rapidly context-switches physical GPU compute engines across VMs while isolating each vGPU framebuffer slice via VFIO/IOMMU.',
              },
            ],
            notes:
              'One vGPU executes on the shared pGPU compute array at a time; MIG-backed vGPUs can be used instead when hardware compute isolation is mandatory.',
            sourceCitation:
              'links-gpu-virtualization (NVIDIA Virtual GPU Software User Guide, "Time-Sliced Scheduling Policies")',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (NVIDIA Virtual GPU Software User Guide, "Time-Sliced Scheduling Policies")',
      },
      {
        id: 'step-gpu-iso-amd-sriov-vf',
        title: 'AMD Instinct SR-IOV (MxGPU): Hardware PCIe VF, Per-VF IOMMU Domain & Sliced HBM',
        explanation:
          'AMD Instinct virtualization uses standard PCIe SR-IOV (MxGPU) controlled by the open-source host GIM (GPU-IOV Module) PF driver. Each tenant VM receives a hardware PCIe Virtual Function (e.g., VF0 BDF 06:02.0) bound through vfio-pci into its own IOMMU Stage-2 domain, with hardware-enforced VRAM/HBM boundaries, compute partitioning (e.g., XCD/SPX/CPX slices), and isolated VF FLR fault recovery.',
        focusEntityId: 'virt-gpu-amd-sriov-vf',
        activeEntityIds: [
          'virt-gpu-amd-sriov-vf',
          'host-kernel-vfio',
          'iommu-second-stage-tables',
          'rc-root-ports',
          'gpu-mig-slice-array',
          'gpu-hbm3e-stacks',
        ],
        activeLinkIds: [
          'bus-vfio-to-iommu-stage2',
          'bus-gpu-amd-vf-to-vfio',
          'bus-gpu-amd-vf-to-rc-ports',
          'bus-gpu-amd-vf-to-slice-array',
          'bus-mig-slice-to-hbm3e',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'virt-gpu-amd-sriov-vf',
            kind: 'MappingTable',
            summary: 'AMD MxGPU VF0 (06:02.0) active for VM-C with hardware XCD/HBM isolation',
            mappingUpdates: [
              {
                entryId: 'amd-vf-0',
                status: 'hit',
                meta: 'SR-IOV VF0 BDF 06:02.0 · Dedicated XCD + HBM Slice + dma-buf',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-kernel-vfio',
            kind: 'MappingTable',
            summary: 'VFIO Group 24 binds AMD GPU VF0 (06:02.0) to VM-C IOMMU container',
            mappingUpdates: [
              {
                entryId: 'vfio-bind-amd-vf',
                status: 'hit',
                meta: 'Per-VF Requester ID Isolated in IOMMU Stage-2',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-mig-slice-array',
            kind: 'CellMatrix',
            summary: 'Hardware compute/HBM partition locked to AMD SR-IOV VF0',
            cellUpdates: [
              {
                cellId: 'mig-hw-slice-3',
                state: 'gi1-2g',
                label: 'XCD0+HBM',
                hex: 'VF0',
                tooltip: 'AMD Instinct VF0 isolated compute & HBM slice',
                mutated: true,
              },
              {
                cellId: 'mig-hw-slice-4',
                state: 'gi1-2g',
                label: 'XCD1+HBM',
                hex: 'VF0',
                tooltip: 'AMD Instinct VF0 isolated compute & HBM slice',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Stage NVMe SGL Read to VF0 HBM',
            condition: 'AMD VF0 PCIe BAR & IOMMU domain verified',
            targetStepId: 'step-gpu-nvme-sgl-submit',
          },
        ],
        whenParams: { gpuTenancy: 'amd-sriov-vf' },
        specOverlays: [
          {
            specName: 'AMD Instinct Virtualization / MxGPU SR-IOV & PCIe Base 6.0',
            sectionRef: 'AMD GIM Driver / SR-IOV Partitioning & PCIe 6.0 Sec. 9.3.3',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'AMD MxGPU SR-IOV VF + Linux dma-buf',
                description:
                  'Hardware PCIe VF exposes an isolated GPU compute/HBM slice and unique Requester ID to each VM while host GIM manages VF lifecycle and FLR.',
              },
            ],
            notes:
              'Modern Linux kernels use upstream dma-buf for P2P DMA registration between SR-IOV GPU HBM slices and peer PCIe storage/NIC endpoints.',
            sourceCitation:
              'links-gpu-virtualization (AMD Instinct Virtualization & MxGPU SR-IOV Docs); pcie-base-6.0 Sec. 9.3.3 (pp. 1450-1462)',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (AMD Instinct Virtualization & MxGPU SR-IOV Docs); pcie-base-6.0 Sec. 9.3.3 (pp. 1450-1462)',
      },
      {
        id: 'step-gpu-nvme-sgl-submit',
        title: 'Storage Driver Stages NVMe Read SQE with SGL Targeting Tenant BAR1 / Bounce',
        explanation:
          'Via Linux PCI P2PDMA (nvidia-fs / dma-buf), nvme.ko places the 64-bit destination address (tenant GPU BAR1 0x200_4080_0000 in direct P2P mode, or pinned Host DDR5 bounce address in fallback mode) into a 16-byte NVMe SGL Data Block descriptor (Type 0h, PSDT=01b) inside the 64B Read SQE and rings SQ1TDBL.',
        focusEntityId: 'nvme-io-sq',
        activeEntityIds: [
          'host-kernel-dma-api-iommu',
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
          'nvme-prp-sgl-dma',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-dma-api',
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-prp-dma',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-kernel-dma-api-iommu',
            kind: 'MappingTable',
            summary: 'pci_p2pdma validates peer bus address 0x200_4080_0000 for tenant GPU BAR1',
            mappingUpdates: [
              {
                entryId: 'dma-dom-p2pdma',
                status: 'hit',
                meta: 'P2PDMA Verified -> Tenant GPU BAR1 Aperture',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1 Tail advances to 7 with 256 KiB SGL Read SQE targeting tenant GPU',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 7 }],
            slotUpdates: [
              {
                index: 6,
                label: 'SGL GDS RD',
                hex: '0x02',
                state: 'active',
                meta: 'PSDT=01b SGL -> Tenant GPU BAR1',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-prp-sgl-dma',
            kind: 'MappingTable',
            summary: 'SGL Data Block (Type 0h) armed with 64-bit tenant GPU destination',
            mappingUpdates: [
              {
                entryId: 'sgl-data-block',
                status: 'hit',
                meta: '256 KiB Burst -> BAR1 0x200_4080_0000',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Direct PCIe P2P DMA (ACS Direct Translated)',
            condition: 'p2pMode == direct-gds-p2p',
            targetStepId: 'step-gpu-p2p-direct-hbm-dma',
          },
          {
            label: 'ACS Redirect & Host DDR5 Bounce',
            condition: 'p2pMode == host-dram-bounce',
            targetStepId: 'step-gpu-acs-bounce-hbm-dma',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.3.2 (SGL Data Block Descriptor — Type 0h)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SGL Data Block (ADDR[63:0], LEN[31:0], Type 0h)',
                offset: 'SQE 39:24',
                size: '16 B',
                description:
                  'Addresses arbitrary 64-bit GPU BAR1 or host bounce spans in a single compact descriptor.',
              },
            ],
            notes:
              'Control queues (SQ/CQ/Doorbell) remain in host memory while bulk 256 KiB tensor data flows directly between NVMe and GPU.',
            sourceCitation:
              'nvme-base-2.4 Sec. 4.3.2 (pp. 185-189); ocp-dssd-2.8 Sec. 4.5 (p. 17)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 4.3.2 (pp. 185-189); ocp-dssd-2.8 Sec. 4.5 (p. 17); links-gpu-virtualization (Linux Dynamic DMA Mapping Guide)',
      },
      {
        id: 'step-gpu-p2p-direct-hbm-dma',
        title: 'PCIe 6.0 ACS Direct Translated P2P Streams NVMe DMA Straight into Tenant HBM Slice',
        explanation:
          'With PCIe 6.0 ACS Direct Translated P2P enabled (AT=10b pre-validated by the IOMMU TA), the PCIe switch routes the NVMe controller Posted MWr64 TLPs directly across peer ports into the GPU BAR1 engine—landing the 256 KiB tensor strictly inside that tenant isolated HBM slice (bypassing CPU, LLC, and Host DDR5 entirely).',
        focusEntityId: 'pcie-acs',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'pcie-acs',
          'gpu-dma-p2p-gds',
          'gpu-mig-slice-array',
          'gpu-hbm3e-stacks',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-switch-to-acs',
          'bus-gpu-p2p-to-pcie-switch',
          'bus-gds-to-mig-slice',
          'bus-mig-slice-to-hbm3e',
          'bus-gpu-hbm3e-to-gds',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-acs',
            kind: 'MappingTable',
            summary: 'Switch ACS Direct Translated P2P routes AT=10b MWr64 directly to peer GPU port',
            mappingUpdates: [
              {
                entryId: 'acs-direct-trans-p2p',
                status: 'hit',
                meta: 'AT=10b Translated P2P Routed Direct (Untranslated Still Redirected)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-dma-p2p-gds',
            kind: 'MappingTable',
            summary: 'GPU BAR1 GDS engine steers inbound P2P MWr64 straight into tenant HBM slice',
            mappingUpdates: [
              {
                entryId: 'gds-bar1-map-2',
                status: 'hit',
                meta: 'Zero-Copy P2P DMA Landed in Tenant Isolated HBM',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-hbm3e-stacks',
            kind: 'CellMatrix',
            summary: '256 KiB tensor payload written directly to tenant HBM3e pseudo-channel',
            cellUpdates: [
              {
                cellId: 'hbm3e-pch-1-0',
                state: 'gds-p2p-rx',
                label: 'TEN_HBM',
                hex: '256K',
                tooltip: 'Direct NVMe->GPU P2P DMA landed inside tenant-isolated HBM slice',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Complete I/O & Unblock Tenant SMs',
            condition: 'Tensor payload resident in tenant HBM slice',
            targetStepId: 'step-gpu-tenant-compute-ready',
          },
        ],
        whenParams: { p2pMode: 'direct-gds-p2p' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 6.12.1.1-6.12.3 (ACS Direct Translated P2P) & Table 6-11',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'ACS Direct Translated P2P (ACS + 06h)',
                description:
                  'Routes AT=Translated P2P Memory Requests directly to the peer switch egress port while keeping all Untranslated P2P requests subject to ACS P2P Request Redirect.',
              },
            ],
            notes:
              'Combines multi-tenant IOMMU access control with full peer-to-peer PCIe bandwidth and zero DDR5 bounce overhead.',
            sourceCitation:
              'pcie-base-6.0 Sec. 6.12.1-6.12.4 Table 6-11 & Sec. 7.7.11 (pp. 751-758, 1083-1086)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 6.12.1-6.12.4 Table 6-11 & Sec. 7.7.11 (pp. 751-758, 1083-1086); links-gpu-virtualization (NVIDIA Magnum IO GPUDirect Storage cuFile Guide)',
      },
      {
        id: 'step-gpu-acs-bounce-hbm-dma',
        title: 'ACS P2P Redirect Enforces Isolation via IOMMU & Host DDR5 Bounce Copy',
        explanation:
          'When ACS Direct Translated P2P is disabled (or topology requires strict multi-tenant upstream validation), Switch ACS P2P Request Redirect (R=1b) forces NVMe DMA upstream to the Root Complex IOMMU. The payload stages in Host DDR5 bounce memory first, after which the GPU Copy Engine pulls it via H2D DMA into the tenant HBM slice—preserving tenant isolation at 2x PCIe/DDR5 traffic cost.',
        focusEntityId: 'pcie-acs',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'pcie-acs',
          'host-iommu',
          'host-dram-memory',
          'rc-root-ports',
          'gpu-dma-p2p-gds',
          'gpu-hbm3e-stacks',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-switch-to-acs',
          'bus-acs-redirect-to-iommu',
          'bus-iommu-to-dram',
          'bus-iommu-to-rc-root-ports',
          'bus-gpu-gds-to-rc-ports',
          'bus-gpu-hbm3e-to-gds',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-acs',
            kind: 'MappingTable',
            summary: 'Switch ACS P2P Request Redirect (R=1b) sends DMA upstream to RC IOMMU',
            mappingUpdates: [
              {
                entryId: 'acs-p2p-req-redir',
                status: 'hit',
                meta: 'P2P Redirected Upstream -> IOMMU Multi-Tenant Check',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'Payload staged in Host DDR5 bounce page prior to GPU Copy Engine H2D DMA',
            cellUpdates: [
              {
                cellId: 'dram-page-2-2',
                state: 'payload',
                label: 'BOUNCE',
                hex: '0x104002',
                tooltip: 'Host DDR5 bounce staging buffer (2x PCIe/DDR5 hops)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-dma-p2p-gds',
            kind: 'MappingTable',
            summary: 'GPU Copy Engine pulls staged tensor from Host DDR5 bounce into tenant HBM',
            mappingUpdates: [
              {
                entryId: 'gds-bar1-map-3',
                status: 'hit',
                meta: 'CE0 H2D Bounce Copy -> Tenant HBM Complete',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-hbm3e-stacks',
            kind: 'CellMatrix',
            summary: 'Tensor lands in tenant HBM3e slice via 2-hop Host DDR5 bounce',
            cellUpdates: [
              {
                cellId: 'hbm3e-pch-1-0',
                state: 'gds-p2p-rx',
                label: 'H2D_HBM',
                hex: '256K',
                tooltip: 'Arrived in tenant HBM via ACS redirect + DDR5 bounce + Copy Engine',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Complete I/O & Unblock Tenant SMs',
            condition: 'Copy Engine H2D transfer finished into tenant HBM',
            targetStepId: 'step-gpu-tenant-compute-ready',
          },
        ],
        whenParams: { p2pMode: 'host-dram-bounce' },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 6.12.1 & 6.12.4 (ACS P2P Request Redirect & GPA/HPA Isolation)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'ACS P2P Request Redirect (R=1b) + Upstream Forwarding',
                offset: 'ACS + 06h',
                description:
                  'Forces peer-to-peer requests upstream to the Root Complex IOMMU so GPA/HPA overlap cannot misroute DMA across tenants.',
              },
            ],
            notes:
              'Guarantees strict multi-tenant IOMMU inspection on switches without ATS/Direct Translated P2P, trading away direct P2P bandwidth.',
            sourceCitation:
              'pcie-base-6.0 Sec. 6.12.1 & 6.12.4 (pp. 751-758); book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 405)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 6.12.1 & 6.12.4 (pp. 751-758); book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 405)',
      },
      {
        id: 'step-gpu-tenant-compute-ready',
        title: 'NVMe CQE Completes & Tenant SMs Resume Compute on Isolated HBM Tensor',
        explanation:
          'The NVMe controller posts its 16B CQE (RO=0) confirming all payload writes are globally visible in tenant HBM. The AI framework signals the CUDA/ROCm stream, releasing scoreboard-stalled warps inside the tenant SMs/Tensor Cores to execute matrix compute directly on the newly loaded tensor without leaking data to any neighbor tenant.',
        focusEntityId: 'gpu-sm-tensor-cores',
        activeEntityIds: [
          'nvme-io-cq',
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'gpu-dma-p2p-gds',
          'host-app-ai-framework',
          'gpu-hbm3e-stacks',
          'gpu-sm-tensor-cores',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iocq',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-gpu-p2p-to-pcie-switch',
          'bus-ai-framework-to-gds',
          'bus-gpu-hbm3e-to-gds',
          'bus-gpu-sm-to-hbm3e',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'NVMe CQ1 posts & retires CQE confirming tenant HBM payload visibility',
            pointerUpdates: [
              { pointerId: 'iocq-tail', index: 5 },
              { pointerId: 'iocq-head', index: 5 },
            ],
            slotUpdates: [
              {
                index: 4,
                label: 'GDS CQE OK',
                hex: '0x0000',
                state: 'completed',
                meta: 'RO=0 Fence -> Tenant HBM Tensor Ready',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-sm-tensor-cores',
            kind: 'CellMatrix',
            summary: 'Tenant SM warps transition from hbm-wait to tensor-mma on isolated HBM tensor',
            cellUpdates: [
              {
                cellId: 'gpu-sm-cta-1-0',
                state: 'tensor-mma',
                label: 'CTA2 MMA',
                hex: 'FP8',
                tooltip: 'Tenant SMs executing Tensor Core MMA on newly loaded isolated HBM slice',
                mutated: true,
              },
              {
                cellId: 'gpu-sm-cta-1-1',
                state: 'tensor-mma',
                label: 'CTA2 MMA',
                hex: 'FP8',
                tooltip: 'Zero cross-tenant HBM interference verified',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-app-ai-framework',
            kind: 'RingBuffer',
            summary: 'AI framework completes slot 5 tensor load (Head -> 2)',
            pointerUpdates: [{ pointerId: 'ai-q-head', index: 2 }],
            slotUpdates: [
              {
                index: 5,
                label: 'Tensor OK',
                hex: '0x00',
                state: 'completed',
                meta: 'Tenant Compute Unblocked on Isolated HBM',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'PCIe Base 6.0 & Hennessy-Patterson 5e',
            sectionRef: 'PCIe 6.0 Sec. 2.4.1 (Rule A2a) & H&P 5e Ch. 4 Sec. 4.4 (GPU Architecture)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'RO=0 CQE Fence -> Tenant SM Scoreboard Release',
                description:
                  'Ensures all preceding Posted P2P/H2D payload writes have landed in HBM before tenant SMs read tensor weights.',
              },
            ],
            notes:
              'Each tenancy model trades isolation granularity (1:1 > MIG/SR-IOV > vGPU time-slice) against fleet packing density.',
            sourceCitation:
              'pcie-base-6.0 Sec. 2.4.1 (pp. 222-223); book-hennessy-patterson-5e Ch. 4 Sec. 4.4 (pp. 293-301); links-gpu-virtualization (NVIDIA MIG User Guide & AMD Instinct Virtualization)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 2.4.1 (pp. 222-223); book-hennessy-patterson-5e Ch. 4 Sec. 4.4 (pp. 293-301); links-gpu-virtualization (NVIDIA MIG User Guide, NVIDIA vGPU Software User Guide & AMD Instinct Virtualization)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 2.4.1, 6.12, 7.7.11, 9.3.3 & Appendix A.1 (pp. 222-223, 751-758, 1083-1086, 1450-1462, 1521); nvme-base-2.4 Sec. 4.3.2 (pp. 185-189); book-hennessy-patterson-5e Ch. 4 Sec. 4.4 (pp. 293-301); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 593); links-gpu-virtualization (NVIDIA MIG User Guide, NVIDIA vGPU Software User Guide, NVIDIA Magnum IO GPUDirect Storage cuFile Guide, AMD Instinct Virtualization & MxGPU SR-IOV Docs, Linux Kernel VFIO Driver API)',
  },

  // =========================================================================
  // 6. NVMe Virtualization Management Provisioning & VFIO Handoff to Guest VM
  // =========================================================================
  {
    id: 'flow-nvme-virt-mgmt-provision',
    title: 'NVMe Virtualization Management (Opcode 1Ch): VQ/VI Assignment, SR-IOV Enable & VFIO Handoff',
    domain: 'host-virtualization',
    summary:
      'Walks through the exact NVMe Base 2.4 Sec. 8.2.7 + PCIe 6.0 Sec. 9.3.3 control-plane sequence by which a host admin discovers Primary/Secondary Controller capabilities (Identify CNS 14h/15h), enables SR-IOV VFs (NumVFs / VF Enable), assigns flexible VQ/VI resources via Virtualization Management (Opcode 1Ch), issues VF FLR, brings SCID 0014h Online, and hands the VF to a VM via VFIO.',
    triggerPaths: ['nvme-virt-mgmt-admin'],
    parameters: [
      {
        id: 'provisionAction',
        label: 'Admin Operation',
        type: 'enum',
        defaultValue: 'provision-vf4',
        options: [
          {
            value: 'provision-vf4',
            label: 'Provision & Bring Online VF4 (SCID 0014h)',
            description:
              'Assign flexible VQ & VI resources (ACT=8h), run VF FLR, transition SCID 0014h Online (ACT=9h), and bind VF4 to a VM via VFIO',
          },
          {
            value: 'reclaim-vf3',
            label: 'Set VF3 Offline (ACT=7h) & Reclaim Pool',
            description:
              'Transition SCID 0013h (VF3) Offline via Virtualization Management ACT=7h, stripping all assigned VQ/VI flexible resources back to the free pool',
          },
        ],
      },
      {
        id: 'issueVfFlr',
        label: 'Issue VF FLR Before Online (Updates MSIXCAP.MXC.TS)',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    steps: [
      {
        id: 'step-nvme-vm-identify-caps',
        title: 'Host Admin Queries Primary Capabilities (CNS 14h) & Secondary List (CNS 15h)',
        explanation:
          'On the PF-hosted primary controller (CNTLID 0001h, advertising OACS.VMS[7]=1b), host admin submits Identify CNS 14h (Primary Controller Capabilities) to inspect VQ/VI flexible pool totals (VQFRT=128, VQRFA=40, VQGRAN=2; VIFRT=128, VIRFA=40) and Identify CNS 15h (Secondary Controller List) to discover SCID 0014h (VFN 4) currently Offline (SCS.OLS=0b, NVQ=0, NVI=0).',
        focusEntityId: 'nvme-primary-controller',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-primary-controller',
          'nvme-flex-resources-vqvi',
          'nvme-secondary-controller',
          'nvme-controller',
          'nvme-admin-sq',
        ],
        activeLinkIds: [
          'bus-host-nvme-to-primary-ctrl',
          'bus-primary-ctrl-to-flex-vqvi',
          'bus-flex-vqvi-to-secondary-ctrl',
          'bus-secondary-ctrl-to-nvme-ctrl',
          'bus-ctrl-to-asq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-admin-sq',
            kind: 'RingBuffer',
            summary: 'Admin SQ queues Identify CNS 14h & CNS 15h discovery commands (Tail -> 6)',
            pointerUpdates: [{ pointerId: 'asq-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'ID CNS 14h/15h',
                hex: '0x06',
                state: 'active',
                meta: 'Discover VQ/VI Pool & Secondary Controller List',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-primary-controller',
            kind: 'MappingTable',
            summary: 'CNS 14h reports VQFRT=128 (40 assigned), VIFRT=128 (40 assigned), VQRS=1, VIRS=1',
            mappingUpdates: [
              {
                entryId: 'pcc-vq-pool',
                status: 'hit',
                meta: '72 Free Flexible VQ Slots Available for Assignment',
                mutated: true,
              },
              {
                entryId: 'pcc-vi-pool',
                status: 'hit',
                meta: '72 Free Flexible VI Slots Available for Assignment',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-secondary-controller',
            kind: 'MappingTable',
            summary: 'CNS 15h shows SCID 0014h (VFN 4) Offline (OLS=0b, NVQ=0, NVI=0)',
            mappingUpdates: [
              {
                entryId: 'sc-entry-vf4',
                status: 'pending',
                meta: 'OLS=0b Offline · CSTS.CFS=1b · Ready for Assignment',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Configure PCIe SR-IOV VFs',
            condition: 'Primary capabilities & SCID list discovered',
            targetStepId: 'step-nvme-vm-sriov-enable',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.2.14.3.1 (CNS 14h Fig. 360) & Section 5.2.14.3.2 (CNS 15h Fig. 361-362)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Primary Controller Capabilities (CNS 14h)',
                offset: 'Bytes 35:32..79:78',
                description:
                  'Reports VQFRT/VQRFA/VQRFAP/VQPRT/VQFRSM/VQGRAN and VIFRT/VIRFA/VIRFAP/VIPRT/VIFRSM/VIGRAN resource pools.',
              },
              {
                name: 'Secondary Controller List Entry (CNS 15h)',
                offset: 'Entry Bytes 00..13',
                description:
                  'Reports SCID (01:00), PCID (03:02), SCS.OLS (04[0]), VFN (09:08), NVQ (11:10), and NVI (13:12).',
              },
            ],
            notes:
              'Offline secondary controllers set CSTS.CFS=1b until required VQ and VI resources are assigned and ACT=9h succeeds.',
            sourceCitation: 'nvme-base-2.4 Sec. 5.2.14.3.1-5.2.14.3.2 Fig. 360-362 (pp. 400-401)',
          },
        ],
        sourceCitation: 'nvme-base-2.4 Sec. 5.2.14.3.1-5.2.14.3.2 Fig. 360-362 (pp. 400-401)',
      },
      {
        id: 'step-nvme-vm-sriov-enable',
        title: 'Host Configures PCIe SR-IOV Extended Capability (NumVFs=4, VF Enable=1b)',
        explanation:
          'Per NVMe Base 2.4 Sec. 8.2.7.4, all SR-IOV VFs are secondary controllers of their PF and remain implicitly Offline unless enabled in SR-IOV Config Space. Host software writes NumVFs=4 (Offset 10h), sets SR-IOV Control.VF Enable=1b and VF MSE=1b (Offset 08h), and waits >=1.0 s (or FRS VF Enabled) so VFN 1..4 become addressable on the PCIe fabric via First VF Offset + VF Stride.',
        focusEntityId: 'pcie-sriov-capability',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-config-space',
          'pcie-sriov-capability',
          'pcie-sriov-vf-array',
          'nvme-primary-controller',
          'nvme-secondary-controller',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-tl-to-config',
          'bus-config-to-sriov-cap',
          'bus-sriov-cap-to-vf-array',
          'bus-sriov-pf-to-primary-ctrl',
          'bus-sriov-vf-to-secondary-ctrl',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-sriov-capability',
            kind: 'BitfieldStrip',
            summary: 'SR-IOV Extended Cap armed: NumVFs=0x0004 (+10h), VF Enable=1b, VF MSE=1b (+08h)',
            bitfieldUpdates: [
              { fieldId: 'sriov-numvfs', valueHex: '0x0004', mutated: true },
              { fieldId: 'sriov-vfe', valueHex: '0x1', valueBin: '1', mutated: true },
              { fieldId: 'sriov-vf-mse', valueHex: '0x1', valueBin: '1', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-sriov-vf-array',
            kind: 'MappingTable',
            summary: 'PCIe fabric exposes VFN 1..4 with distinct ARI Requester IDs (VF BAR0..5 active)',
            mappingUpdates: [
              {
                entryId: 'sriov-vf3',
                status: 'valid',
                meta: 'VF3 (ARI 03:00.3) Enabled by NumVFs=4',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Assign VQ/VI to VF4 (ACT=8h)',
            condition: 'provisionAction == provision-vf4',
            targetStepId: 'step-nvme-vm-assign-vqvi',
          },
          {
            label: 'Set VF3 Offline & Reclaim (ACT=7h)',
            condition: 'provisionAction == reclaim-vf3',
            targetStepId: 'step-nvme-vm-offline-reclaim',
          },
        ],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 9.3.3 (SR-IOV Extended Capability Offsets 08h, 0Eh, 10h, 14h, 16h, 24h..38h)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SR-IOV Control (Offset 08h): VF Enable & VF MSE',
                offset: 'SR-IOV + 08h',
                description:
                  'Enables NumVFs virtual functions on the PCIe hierarchy and controls VF memory space decoding (VF Command.MSE is hardwired 0b).',
              },
              {
                name: 'NumVFs (Offset 10h)',
                offset: 'SR-IOV + 10h',
                value: '0x0004',
                description:
                  'Number of VFs made visible (<= TotalVFs at Offset 0Eh); clearing VF Enable or reducing NumVFs forces disabled NVMe secondary controllers Offline.',
              },
            ],
            notes:
              'NVMe Base 2.4 Sec. 8.2.7.4 mandates that SR-IOV PFs are primary controllers and SR-IOV VFs are secondary controllers.',
            sourceCitation:
              'pcie-base-6.0 Sec. 9.3.3.3-9.3.3.14 (pp. 1454-1462); nvme-base-2.4 Sec. 8.2.7.4 (p. 749)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 9.3.3.3-9.3.3.14 (pp. 1454-1462); nvme-base-2.4 Sec. 8.2.7.4 (p. 749)',
      },
      {
        id: 'step-nvme-vm-assign-vqvi',
        title: 'Virtualization Management (Opcode 1Ch, ACT=8h) Assigns VQ & VI Resources to VF4',
        explanation:
          'While SCID 0014h (VF4) is Offline, host admin submits two Virtualization Management commands (Opcode 1Ch) on the Primary Admin Queue: (1) CDW10.CNTLID=0014h, RT=000b (VQ), ACT=8h (Secondary Controller Assign), CDW11.NR=8 (meeting the >=2 VQ minimum for Admin+I/O queues), and (2) RT=001b (VI), ACT=8h, CDW11.NR=8 (meeting the >=1 VI minimum for Vector 0). Free pool cells vq-12..15 & vi-12..15 allocate to SCID 0014h.',
        focusEntityId: 'nvme-virt-mgmt-cmd',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-primary-controller',
          'nvme-virt-mgmt-cmd',
          'nvme-flex-resources-vqvi',
          'nvme-secondary-controller',
        ],
        activeLinkIds: [
          'bus-host-nvme-to-primary-ctrl',
          'bus-primary-ctrl-to-virt-mgmt',
          'bus-virt-mgmt-to-flex-vqvi',
          'bus-flex-vqvi-to-secondary-ctrl',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-virt-mgmt-cmd',
            kind: 'BitfieldStrip',
            summary: 'Opcode 1Ch CDW10: CNTLID=0x0014, RT=000b(VQ)/001b(VI), ACT=8h (Assign)',
            bitfieldUpdates: [
              { fieldId: 'vm-cntlid', valueHex: '0x0014', mutated: true },
              { fieldId: 'vm-rt', valueHex: '0x0', valueBin: '000', mutated: true },
              { fieldId: 'vm-act', valueHex: '0x8', valueBin: '1000', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-flex-resources-vqvi',
            kind: 'CellMatrix',
            summary: 'Free flexible slots VQ12..15 & VI12..15 assigned to SCID 0014h (VF4)',
            cellUpdates: [
              { cellId: 'vq-12', state: 'secondary-assigned', label: 'VQ12(VF4)', mutated: true },
              { cellId: 'vq-13', state: 'secondary-assigned', label: 'VQ13(VF4)', mutated: true },
              { cellId: 'vq-14', state: 'secondary-assigned', label: 'VQ14(VF4)', mutated: true },
              { cellId: 'vq-15', state: 'secondary-assigned', label: 'VQ15(VF4)', mutated: true },
              { cellId: 'vi-12', state: 'secondary-assigned', label: 'VI12(VF4)', mutated: true },
              { cellId: 'vi-13', state: 'secondary-assigned', label: 'VI13(VF4)', mutated: true },
              { cellId: 'vi-14', state: 'secondary-assigned', label: 'VI14(VF4)', mutated: true },
              { cellId: 'vi-15', state: 'secondary-assigned', label: 'VI15(VF4)', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-primary-controller',
            kind: 'MappingTable',
            summary: 'Primary Controller VQRFA & VIRFA advance from 40 -> 48 assigned',
            mappingUpdates: [
              {
                entryId: 'pcc-vq-pool',
                targetValue: 'Total 128 · Assigned 48 · Primary 16',
                status: 'remapped',
                meta: 'CQE DW0.NRM=8 VQs Assigned to SCID 0014h',
                mutated: true,
              },
              {
                entryId: 'pcc-vi-pool',
                targetValue: 'Total 128 · Assigned 48 · Primary 16',
                status: 'remapped',
                meta: 'CQE DW0.NRM=8 VIs Assigned to SCID 0014h',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-secondary-controller',
            kind: 'MappingTable',
            summary: 'SCID 0014h (VFN 4) updated with NVQ=8, NVI=8 (still Offline OLS=0b)',
            mappingUpdates: [
              {
                entryId: 'sc-entry-vf4',
                targetValue: 'NVQ=8 · NVI=8 · Offline',
                status: 'remapped',
                meta: 'Resources Assigned While Offline · Ready for VF FLR',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Issue Spec-Recommended VF FLR',
            condition: 'issueVfFlr == true',
            targetStepId: 'step-nvme-vm-vf-flr',
          },
          {
            label: 'Skip FLR -> Direct ACT=9h Online',
            condition: 'issueVfFlr == false',
            targetStepId: 'step-nvme-vm-set-online',
          },
        ],
        whenParams: { provisionAction: 'provision-vf4' },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.3.6 (Opcode 1Ch, Fig. 587-590) & Section 8.2.7.1-8.2.7.3',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Virtualization Management CDW10 (Opcode 1Ch)',
                offset: 'SQE CDW10',
                bits: '31:16 CNTLID, 10:08 RT, 03:00 ACT',
                value: 'CNTLID=0014h, RT=000b/001b, ACT=8h',
                description:
                  'ACT=8h (Secondary Controller Assign) assigns CDW11.NR[15:0] flexible VQ or VI resources; aborts with Status 20h if secondary controller is not Offline.',
              },
              {
                name: 'CQE DW0.NRM (Number of Resources Modified)',
                offset: 'CQE DW0',
                bits: '15:00',
                value: '0x0008',
                description: 'Reports actual number of VQ/VI resources assigned (respecting VQGRAN/VIGRAN).',
              },
            ],
            notes:
              'A secondary controller requires >=2 VQ Resources (1 Admin Queue + >=1 I/O Queue) and >=1 VI Resource (Vector 0) before it can go Online.',
            sourceCitation:
              'nvme-base-2.4 Sec. 5.3.6 Fig. 587-590 (pp. 530-532) & Sec. 8.2.7.1-8.2.7.3 (pp. 744-748)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 5.3.6 Fig. 587-590 (pp. 530-532) & Sec. 8.2.7.1-8.2.7.3 (pp. 744-748)',
      },
      {
        id: 'step-nvme-vm-offline-reclaim',
        title: 'Teardown: Virtualization Management (ACT=7h) Sets VF3 Offline & Reclaims VQ/VI Pool',
        explanation:
          'When decommissioning a tenant VM, host admin submits Virtualization Management (Opcode 1Ch) with CNTLID=0013h (VF3) and ACT=7h (Secondary Controller Offline). Transitioning Online->Offline atomically sets SCS.OLS=0b (CSTS.CFS=1b) and strips all 8 assigned VQ and 8 assigned VI flexible resources back into the primary controller free pool (VQRFA/VIRFA 40->32).',
        focusEntityId: 'nvme-virt-mgmt-cmd',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-primary-controller',
          'nvme-virt-mgmt-cmd',
          'nvme-secondary-controller',
          'nvme-flex-resources-vqvi',
        ],
        activeLinkIds: [
          'bus-host-nvme-to-primary-ctrl',
          'bus-primary-ctrl-to-virt-mgmt',
          'bus-virt-mgmt-to-secondary-ctrl',
          'bus-virt-mgmt-to-flex-vqvi',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-virt-mgmt-cmd',
            kind: 'BitfieldStrip',
            summary: 'Opcode 1Ch CDW10: CNTLID=0x0013 (VF3), ACT=7h (Secondary Controller Offline)',
            bitfieldUpdates: [
              { fieldId: 'vm-cntlid', valueHex: '0x0013', mutated: true },
              { fieldId: 'vm-act', valueHex: '0x7', valueBin: '0111', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-secondary-controller',
            kind: 'MappingTable',
            summary: 'SCID 0013h (VFN 3) transitions Offline (OLS=0b, NVQ=0, NVI=0, CSTS.CFS=1b)',
            mappingUpdates: [
              {
                entryId: 'sc-entry-vf3',
                targetValue: 'NVQ=0 · NVI=0 · Offline',
                status: 'invalidated',
                meta: 'ACT=7h Stripped All VQ/VI Resources -> CSTS.CFS=1b',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-flex-resources-vqvi',
            kind: 'CellMatrix',
            summary: 'VF3 VQ8..11 & VI8..11 flexible cells reclaimed back to Free pool',
            cellUpdates: [
              { cellId: 'vq-8', state: 'free', label: 'VQ8', mutated: true },
              { cellId: 'vq-9', state: 'free', label: 'VQ9', mutated: true },
              { cellId: 'vq-10', state: 'free', label: 'VQ10', mutated: true },
              { cellId: 'vq-11', state: 'free', label: 'VQ11', mutated: true },
              { cellId: 'vi-8', state: 'free', label: 'VI8', mutated: true },
              { cellId: 'vi-9', state: 'free', label: 'VI9', mutated: true },
              { cellId: 'vi-10', state: 'free', label: 'VI10', mutated: true },
              { cellId: 'vi-11', state: 'free', label: 'VI11', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-primary-controller',
            kind: 'MappingTable',
            summary: 'Primary Controller VQRFA & VIRFA drop from 40 -> 32 assigned',
            mappingUpdates: [
              {
                entryId: 'pcc-vq-pool',
                targetValue: 'Total 128 · Assigned 32 · Primary 16',
                status: 'remapped',
                meta: '8 VQ Flexible Resources Returned to Free Pool',
                mutated: true,
              },
              {
                entryId: 'pcc-vi-pool',
                targetValue: 'Total 128 · Assigned 32 · Primary 16',
                status: 'remapped',
                meta: '8 VI Flexible Resources Returned to Free Pool',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { provisionAction: 'reclaim-vf3' },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.3.6 (ACT=7h) & Section 8.2.7.3 (Offline State Transition)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Virtualization Management ACT=7h (Secondary Controller Offline)',
                offset: 'SQE CDW10[03:00]',
                value: '7h',
                description:
                  'Places the target secondary controller Offline (CSTS.CFS=1b) and removes all assigned Flexible Resources.',
              },
            ],
            notes:
              'Reclaiming resources via ACT=7h is non-destructive to sibling VFs and allows dynamic reallocation across tenants.',
            sourceCitation:
              'nvme-base-2.4 Sec. 5.3.6 Fig. 587 (p. 530) & Sec. 8.2.7.3 (pp. 746-748)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 5.3.6 Fig. 587 (p. 530) & Sec. 8.2.7.3 (pp. 746-748)',
      },
      {
        id: 'step-nvme-vm-vf-flr',
        title: 'Host Triggers VF4 Function Level Reset (PXDC.IFLR=1b) to Refresh MSIXCAP.MXC.TS',
        explanation:
          'Following the NVMe Base 2.4 Sec. 8.2.7.3 bring-up procedure, the host issues a VF Function Level Reset (PXDC.IFLR[15]=1b, completing within 100 ms) to VF4 while SCID 0014h is still Offline. Because PCIe MSIXCAP.MXC.TS (MSI-X Table Size = NVI-1 = 7) is read-only, hardware updates TS and resets VF4 MSI-X table entries only while Offline—without disturbing PF0 or sibling VFs 1..3.',
        focusEntityId: 'nvme-pcie-config-space',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-config-space',
          'nvme-pcie-config-space',
          'pcie-sriov-capability',
          'pcie-sriov-vf-array',
          'nvme-secondary-controller',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-tl-to-config',
          'bus-pcie-cfg-to-nvme-cfg',
          'bus-config-to-sriov-cap',
          'bus-sriov-cap-to-vf-array',
          'bus-sriov-vf-to-secondary-ctrl',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-pcie-config-space',
            kind: 'BitfieldStrip',
            summary: 'VF4 quiesced & isolated VF FLR executed (PXDC.IFLR=1b, 100 ms); MSIXCAP.MXC.TS updated to 7',
            bitfieldUpdates: [
              { fieldId: 'cfg-cmd-bme', valueHex: '0x0', valueBin: '0', mutated: true },
              { fieldId: 'cfg-cmd-mse', valueHex: '0x0', valueBin: '0', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-secondary-controller',
            kind: 'MappingTable',
            summary: 'VF4 isolated FLR refreshes read-only MSIXCAP.MXC.TS=7 (8 VI vectors) while Offline',
            mappingUpdates: [
              {
                entryId: 'sc-entry-vf4',
                targetValue: 'NVQ=8 · NVI=8 · Offline (FLR OK)',
                status: 'remapped',
                meta: 'MSIXCAP.MXC.TS=7 Updated · Sibling VFs 1..3 Unaffected',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Bring SCID 0014h Online (ACT=9h)',
            condition: 'VF4 FLR finished & MSIXCAP.MXC.TS updated',
            targetStepId: 'step-nvme-vm-set-online',
          },
        ],
        whenParams: { provisionAction: 'provision-vf4', issueVfFlr: true },
        specOverlays: [
          {
            specName: 'NVMe Base 2.4, NVMe PCIe Transport 1.4 & PCIe Base 6.0',
            sectionRef: 'NVMe 2.4 Sec. 8.2.7.3, NVMe PCIe 1.4 Sec. 3.8.4.2 & 3.8.5.4, PCIe 6.0 Sec. 6.6.2 & 9.2.2.2',
            requirementLevel: 'recommended',
            fieldsOrRegisters: [
              {
                name: 'PXDC.IFLR (Initiate FLR) & MSIXCAP.MXC.TS',
                offset: 'PXCAP+08h[15] / MSIXCAP+02h[10:00]',
                value: 'IFLR=1b -> TS=0x007 (8 vectors)',
                description:
                  'VF FLR resets only VF4 within 100 ms so the host/guest reads the newly updated read-only MSI-X Table Size reflecting NVI=8.',
              },
            ],
            notes:
              'Per PCIe 6.0 Sec. 9.2.2.2, a VF FLR preserves PF SR-IOV VF Enable, VFBAR0..5, link state, and all sibling VFs.',
            sourceCitation:
              'nvme-base-2.4 Sec. 8.2.7.3 (pp. 746-748); nvme-pcie-transport Sec. 3.8.4.2 & 3.8.5.4 Fig. 44 & 51 (pp. 23, 27); pcie-base-6.0 Sec. 6.6.2 & 9.2.2.2 (pp. 724-726, 1449)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 8.2.7.3 (pp. 746-748); nvme-pcie-transport Sec. 3.8.4.2 & 3.8.5.4 (pp. 23, 27); pcie-base-6.0 Sec. 6.6.2 & 9.2.2.2 (pp. 724-726, 1449)',
      },
      {
        id: 'step-nvme-vm-set-online',
        title: 'Primary Controller Sets Secondary Controller SCID 0014h Online (ACT=9h)',
        explanation:
          'Host admin issues Virtualization Management (Opcode 1Ch) with CNTLID=0014h and ACT=9h (Secondary Controller Online). Because the primary controller is enabled (CC.EN=1b) and SCID 0014h owns >=2 VQs (8) and >=1 VI (8), the controller transitions SCS.OLS from 0b->1b (Online), clears CSTS.CFS, and posts a success CQE to the Primary Admin Completion Queue.',
        focusEntityId: 'nvme-secondary-controller',
        activeEntityIds: [
          'host-nvme-driver',
          'nvme-primary-controller',
          'nvme-virt-mgmt-cmd',
          'nvme-secondary-controller',
          'nvme-controller',
          'nvme-admin-cq',
        ],
        activeLinkIds: [
          'bus-host-nvme-to-primary-ctrl',
          'bus-primary-ctrl-to-virt-mgmt',
          'bus-virt-mgmt-to-secondary-ctrl',
          'bus-secondary-ctrl-to-nvme-ctrl',
          'bus-ctrl-to-acq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-virt-mgmt-cmd',
            kind: 'BitfieldStrip',
            summary: 'Opcode 1Ch CDW10: CNTLID=0x0014, ACT=9h (Secondary Controller Online)',
            bitfieldUpdates: [
              { fieldId: 'vm-cntlid', valueHex: '0x0014', mutated: true },
              { fieldId: 'vm-act', valueHex: '0x9', valueBin: '1001', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-secondary-controller',
            kind: 'MappingTable',
            summary: 'SCID 0014h (VFN 4) transitions to Online (SCS.OLS=1b, NVQ=8, NVI=8)',
            mappingUpdates: [
              {
                entryId: 'sc-entry-vf4',
                targetValue: 'NVQ=8 · NVI=8 · Online',
                status: 'valid',
                meta: 'ACT=9h Complete · OLS=1b Online · Ready for Guest CC.EN=1b',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-admin-cq',
            kind: 'RingBuffer',
            summary: 'Primary Admin CQ posts Status=00h confirming SCID 0014h Online (Tail -> 5)',
            pointerUpdates: [{ pointerId: 'acq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'VM ACT=9h OK',
                hex: '0x0000',
                state: 'completed',
                meta: 'SCID 0014h Online (NVQ=8, NVI=8)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Bind VF4 to VFIO & Attach to VM',
            condition: 'SCID 0014h Online (SCS.OLS=1b)',
            targetStepId: 'step-nvme-vm-vfio-handoff',
          },
        ],
        whenParams: { provisionAction: 'provision-vf4' },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 5.3.6 (ACT=9h, Fig. 587 & 589) & Section 8.2.7.3',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Virtualization Management ACT=9h (Secondary Controller Online)',
                offset: 'SQE CDW10[03:00]',
                value: '9h',
                description:
                  'Transitions secondary controller to Online (SCS.OLS=1b); aborts with Status 20h (Invalid Secondary Controller State) if minimum VQ/VI resources are missing or primary controller is disabled.',
              },
            ],
            notes:
              'After ACT=9h succeeds, the secondary controller can be enabled (CC.EN=1b -> CSTS.RDY=1b) by whichever host or guest VM receives the VF.',
            sourceCitation:
              'nvme-base-2.4 Sec. 5.3.6 Fig. 587 & 589 (pp. 530-532) & Sec. 8.2.7.3 (pp. 746-748)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 5.3.6 Fig. 587 & 589 (pp. 530-532) & Sec. 8.2.7.3 (pp. 746-748)',
      },
      {
        id: 'step-nvme-vm-vfio-handoff',
        title: 'Host Binds VF4 to vfio-pci, Arms IOMMU Stage-2 Domain & Hands VF to VM',
        explanation:
          'Finally, the host unbinds VF4 from host nvme.ko, binds VF4 PCIe device into its isolated VFIO IOMMU group (vfio-pci / iommufd), pins guest RAM into IOMMU second-stage GPA->HPA tables for VF4 Requester ID, and attaches VF4 via QEMU/KVM (-device vfio-pci) to the tenant VM. The guest OS native NVMe driver discovers VF4, sets CC.EN=1b, and runs direct VMM-bypass I/O.',
        focusEntityId: 'host-kernel-vfio',
        activeEntityIds: [
          'virt-qemu-vmm',
          'host-kernel-vfio',
          'iommu-second-stage-tables',
          'pcie-sriov-vf-array',
          'nvme-secondary-controller',
          'virt-guest-vm',
          'virt-guest-nvme-vf-driver',
        ],
        activeLinkIds: [
          'bus-qemu-to-vfio',
          'bus-vfio-to-iommu-stage2',
          'bus-guest-nvme-vf-to-vfio',
          'bus-vfio-to-sriov-vf',
          'bus-sriov-vf-to-secondary-ctrl',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-kernel-vfio',
            kind: 'MappingTable',
            summary: 'VFIO binds Online NVMe VF into isolated IOMMU group & hands file descriptor to QEMU',
            mappingUpdates: [
              {
                entryId: 'vfio-bind-nvme-vf1',
                status: 'hit',
                meta: 'VF Bound to vfio-pci -> IOMMU Group Assigned to Tenant VM',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'iommu-second-stage-tables',
            kind: 'MappingTable',
            summary: 'VFIO programs Stage-2 GPA->HPA translation tables scoped strictly to VF Requester ID',
            mappingUpdates: [
              {
                entryId: 's2-iommu-vf1-sq',
                status: 'hit',
                meta: 'Stage-2 GPA->HPA Armed for Newly Provisioned VF',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-qemu-vmm',
            kind: 'MappingTable',
            summary: 'QEMU attaches VFIO PCIe device to guest bus & maps VF BAR0 into guest EPT',
            mappingUpdates: [
              {
                entryId: 'qemu-dev-nvme-vf',
                status: 'hit',
                meta: 'VF BAR0 Mapped in EPT · Zero VMM in Data Path',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'virt-guest-nvme-vf-driver',
            kind: 'RingBuffer',
            summary: 'Guest native NVMe driver probes VF, enables CC.EN=1b & initializes 8 assigned VQs',
            pointerUpdates: [{ pointerId: 'gvf-sq-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'VF Ready',
                hex: '0x01',
                state: 'active',
                meta: 'CC.EN=1b -> CSTS.RDY=1b · 8 VQ / 8 VI Ready',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { provisionAction: 'provision-vf4' },
        specOverlays: [
          {
            specName: 'Linux Kernel VFIO Driver API & NVMe Base Specification 2.4',
            sectionRef: 'Documentation/driver-api/vfio.rst & NVMe 2.4 Sec. 8.2.7',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'vfio-pci Device Assignment + Stage-2 IOMMU Binding',
                description:
                  'Guarantees that guest-assigned SR-IOV VF DMA and interrupts remain confined to the owning VM physical memory and vCPUs.',
              },
            ],
            notes:
              'Completes the control-plane lifecycle from raw physical NVMe flexible pools to a fully isolated, tenant-owned virtual NVMe controller.',
            sourceCitation:
              'links-gpu-virtualization (Linux Kernel VFIO Driver API); nvme-base-2.4 Sec. 8.2.7 (pp. 744-749); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 593-594)',
          },
        ],
        sourceCitation:
          'links-gpu-virtualization (Linux Kernel VFIO Driver API); nvme-base-2.4 Sec. 8.2.7 (pp. 744-749); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 593-594)',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 5.2.14.3, 5.3.6 & 8.2.7 (pp. 400-401, 530-532, 744-749); nvme-pcie-transport Sec. 3.8.4.2 & 3.8.5.4 (pp. 23, 27); pcie-base-6.0 Sec. 6.6.2, 9.2.2.2 & 9.3.3 (pp. 724-726, 1449-1462); links-gpu-virtualization (Linux Kernel VFIO Driver API)',
  },
];
