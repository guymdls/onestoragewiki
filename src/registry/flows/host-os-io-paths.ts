import type { Flow } from '../../schema/atlas';

export const flows: Flow[] = [
  {
    id: 'flow-io-uring-nvme-read',
    title: 'io_uring -> blk-mq -> NVMe Read & Completion Path',
    domain: 'host-os-compute',
    summary:
      'End-to-end host I/O submission comparing O_DIRECT/io_uring vs buffered Page Cache and MSI-X IRQ vs iopoll completion.',
    triggerPaths: ['o-direct-io-uring', 'buffered-page-cache'],
    parameters: [
      {
        id: 'completionMode',
        label: 'Completion',
        type: 'enum',
        defaultValue: 'msix',
        options: [
          {
            value: 'msix',
            label: 'MSI-X IRQ',
            description: 'Controller emits 1-DW Posted MSI-X MWr after CQE post',
          },
          {
            value: 'iopoll',
            label: 'IOPOLL',
            description: 'Host polls CQ Phase Tag bit in DRAM with IEN=0b',
          },
        ],
      },
      {
        id: 'useSgl',
        label: 'SGL Descriptor',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    steps: [
      {
        id: 'step-iouring-sqe-enqueue',
        title: 'User-Space Enqueues io_uring SQE',
        explanation:
          'The application writes an IORING_OP_READ Submission Queue Entry into the mmap-shared io_uring SQ ring buffer in user/kernel memory, advances the SQ Tail pointer from 4 to 5, and invokes io_uring_enter(2) (or wakes an SQPOLL kernel thread) to batch-submit without per-I/O syscall overhead.',
        focusEntityId: 'host-user-app',
        activeEntityIds: ['host-user-app', 'host-os-kernel', 'host-blk-mq'],
        activeLinkIds: ['bus-app-to-iouring-blkmq'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-user-app',
            kind: 'RingBuffer',
            summary: 'io_uring SQ Tail advances to 5; slot 4 queued with IORING_OP_READ 4K',
            pointerUpdates: [{ pointerId: 'iouring-sq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQE Read 4K',
                hex: '0x04',
                state: 'queued',
                meta: 'IORING_OP_READ fd=5 len=4096',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'O_DIRECT Path',
            condition: 'triggerPath == o-direct-io-uring',
            targetStepId: 'step-odirect-bypass',
          },
          {
            label: 'Buffered Page Cache Path',
            condition: 'triggerPath == buffered-page-cache',
            targetStepId: 'step-page-cache-lookup',
          },
        ],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 5 Sec. 5.2.6 & Chapter 8 Sec. 8.3.9',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'io_uring Shared SQ/CQ Ring',
                size: 'Page-aligned mmap',
                description:
                  'Shared submission/completion rings between user space and kernel submitted via io_uring_enter(2).',
              },
            ],
            notes:
              'Amortizes or eliminates system call and context-switch overhead for high-IOPS NVMe workloads.',
            sourceCitation:
              'book-systems-perf-2e Ch. 5 Sec. 5.2.6 (pp. 217-220), Ch. 8 Sec. 8.3.9 (p. 406)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 5 Sec. 5.2.6 (p. 220), Ch. 8 Sec. 8.3.9 (p. 406)',
      },
      {
        id: 'step-page-cache-lookup',
        title: 'VFS & Unified Page Cache Miss Lookup',
        explanation:
          'On buffered I/O, VFS probes the 4 KiB Unified Page Cache for the target inode/offset. On a cache miss, the kernel allocates a page frame (P10) in the Page Cache, resolves file-to-LBA extent mappings, and builds a struct bio request for the generic block layer.',
        focusEntityId: 'host-vfs-page-cache',
        activeEntityIds: ['host-user-app', 'host-vfs-page-cache', 'host-blk-mq'],
        activeLinkIds: ['bus-app-to-vfs', 'bus-vfs-to-blkmq'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-vfs-page-cache',
            kind: 'CellMatrix',
            summary: 'Page Cache frame P10 allocated for buffered read miss bio',
            cellUpdates: [
              {
                cellId: 'page-cache-frame-2-2',
                state: 'writeback',
                label: 'P10 (Miss)',
                hex: '0xA000',
                tooltip: 'Page Cache miss: bio allocated for NVMe LBA read',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Proceed to blk-mq',
            condition: 'Page Cache miss builds bio',
            targetStepId: 'step-blkmq-dispatch',
          },
        ],
        whenTriggerPaths: ['buffered-page-cache'],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 3 Sec. 3.2.13 & Chapter 8 Sec. 8.3.12',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Linux Unified Page Cache',
                size: '4 KiB page frames',
                description:
                  'Caches file system pages in RAM; cache misses allocate frames and dispatch struct bio requests.',
              },
            ],
            notes:
              'Page Cache hits return immediately from DRAM without triggering NVMe controller I/O.',
            sourceCitation:
              'book-systems-perf-2e Ch. 3 Sec. 3.2.13 (p. 149), Ch. 8 Sec. 8.3.12 (pp. 407-409)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.2.13 (p. 149), Ch. 8 Sec. 8.3.12 (pp. 407-409); book-ostep Ch. 36 Sec. 36.7 (pp. 416-417)',
      },
      {
        id: 'step-odirect-bypass',
        title: 'O_DIRECT Bypasses Page Cache',
        explanation:
          'With O_DIRECT (or raw block/passthru io_uring), the kernel skips Page Cache read caching and prefetch, pins the aligned user-space DMA buffer pages, resolves extent offsets to device LBAs, and forwards the bio directly into blk-mq.',
        focusEntityId: 'host-vfs-page-cache',
        activeEntityIds: ['host-user-app', 'host-vfs-page-cache', 'host-blk-mq'],
        activeLinkIds: ['bus-app-to-iouring-blkmq', 'bus-vfs-to-blkmq'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-vfs-page-cache',
            kind: 'CellMatrix',
            summary: 'O_DIRECT slots DIR0/DIR1 bypass Page Cache buffering into blk-mq',
            cellUpdates: [
              {
                cellId: 'page-cache-frame-2-0',
                state: 'direct-bypass',
                label: 'DIR0',
                hex: 'BYPASS',
                tooltip: 'O_DIRECT io_uring read bypasses Page Cache',
                mutated: true,
              },
              {
                cellId: 'page-cache-frame-2-1',
                state: 'direct-bypass',
                label: 'DIR1',
                hex: 'BYPASS',
                tooltip: 'Extent-mapped bio dispatched directly to blk-mq',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Dispatch to blk-mq',
            condition: 'Extent LBA resolved',
            targetStepId: 'step-blkmq-dispatch',
          },
        ],
        whenTriggerPaths: ['o-direct-io-uring'],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 8, Section 8.3.8 (Raw and Direct I/O)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'O_DIRECT Flag',
                description:
                  'Disables read caching, write buffering, and prefetch while preserving file-to-LBA extent mapping.',
              },
            ],
            notes:
              'Requires alignment to file system / logical block size or returns EINVAL.',
            sourceCitation: 'book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 405)',
          },
        ],
        sourceCitation: 'book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 405)',
      },
      {
        id: 'step-blkmq-dispatch',
        title: 'blk-mq Per-CPU Queue & Tag Allocation',
        explanation:
          'Linux blk-mq enqueues the bio into the originating CPU software staging queue (ctx), bypasses or applies minimal scheduling (none/kyber), allocates sbitmap request Tag 5 on Hardware Dispatch Queue hctx0 (mapped 1:1 to NVMe SQ1), and invokes nvme_queue_rq().',
        focusEntityId: 'host-blk-mq',
        activeEntityIds: ['host-blk-mq', 'host-nvme-driver'],
        activeLinkIds: ['bus-blkmq-to-nvme-drv'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-blk-mq',
            kind: 'RingBuffer',
            summary: 'blk-mq allocates sbitmap Tag 5 on hctx0 and advances Dispatch Tail to 6',
            pointerUpdates: [{ pointerId: 'blkmq-tag-tail', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'Tag 5 Active',
                hex: '0x05',
                state: 'active',
                meta: 'hctx0 READ 4K -> nvme.ko',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'PRP Descriptor Mode',
            condition: 'useSgl == false',
            targetStepId: 'step-nvme-drv-sqe-prp',
          },
          {
            label: 'SGL Descriptor Mode',
            condition: 'useSgl == true',
            targetStepId: 'step-nvme-drv-sqe-sgl',
          },
        ],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 9, Section 9.4.3 (blk-mq Multi-Queue)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'blk-mq ctx -> hctx Mapping',
                description:
                  'Lockless per-CPU software submission queues mapped to per-NVMe-SQ hardware dispatch queues.',
              },
            ],
            notes:
              'NVMe devices typically use scheduler=none to avoid lock contention across multi-core queues.',
            sourceCitation: 'book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489)',
          },
        ],
        sourceCitation: 'book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489)',
      },
      {
        id: 'step-nvme-drv-sqe-prp',
        title: 'NVMe Driver Builds 64B Read SQE (PRPs)',
        explanation:
          'nvme.ko constructs a 64-byte NVM Read SQE (CDW0.OPC=02h, CDW0.PSDT=00b for PRPs, CDW0.CID=0x0106) in Host DRAM IOSQ1, populates SLBA (CDW10-11) and NLB (CDW12), and writes 4 KiB page pointers into PRP1/PRP2 (PRPL0).',
        focusEntityId: 'host-nvme-driver',
        activeEntityIds: ['host-nvme-driver', 'host-dram-memory'],
        activeLinkIds: ['bus-nvme-drv-to-dram'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-nvme-driver',
            kind: 'BitfieldStrip',
            summary: 'SQE CDW0 built with OPC=0x02 (Read), PSDT=00b (PRPs), CID=0x0106',
            bitfieldUpdates: [
              {
                fieldId: 'nvme-drv-cdw0-cid',
                valueHex: '0x0106',
                mutated: true,
              },
              {
                fieldId: 'nvme-drv-cdw0-psdt',
                valueHex: '0x0',
                valueBin: '00',
                mutated: true,
              },
              {
                fieldId: 'nvme-drv-cdw0-opc',
                valueHex: '0x02',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: '64B SQE written to IOSQ1 and PRP pointers staged in PRPL0',
            cellUpdates: [
              {
                cellId: 'dram-page-0-2',
                state: 'queue',
                label: 'IOSQ1',
                hex: '0x80010',
                tooltip: 'New 64B Read SQE (CID=0x0106) written at Tail 6',
                mutated: true,
              },
              {
                cellId: 'dram-page-1-0',
                state: 'descriptor',
                label: 'PRPL0',
                hex: '0x81000',
                tooltip: 'PRP1/PRP List page pointing to DMA0/DMA1',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { useSgl: false },
        specOverlays: [
          {
            specName: 'NVM Express NVM Command Set Specification, Revision 1.3',
            sectionRef: 'Section 3.3.4 Read Command (Opcode 02h)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CDW0 (OPC=02h, PSDT=00b, CID)',
                offset: 'SQE 03:00',
                bits: '31:00',
                value: 'OPC=02h (C2H Read)',
                description:
                  'Read command opcode (02h), PRP data transfer mode (00b), and unique Command ID.',
              },
              {
                name: 'PRP1 / PRP2',
                offset: 'SQE 39:24',
                size: '16 B',
                description:
                  '64-bit physical/IOVA page base addresses sized by CC.MPS (dword-aligned offset in PRP1).',
              },
            ],
            notes:
              'PRP entries inside a PRP List must have memory page offset 0h.',
            sourceCitation:
              'nvm-command-set Sec. 3.3.4 (pp. 48-51); nvme-base-2.4 Sec. 4.1.1 (pp. 165-167), Sec. 4.3.1 (pp. 184-185)',
          },
        ],
        sourceCitation:
          'nvm-command-set Sec. 3.3.4 (pp. 48-51); nvme-base-2.4 Sec. 4.1.1 & 4.3.1 (pp. 165-167, 184-185)',
      },
      {
        id: 'step-nvme-drv-sqe-sgl',
        title: 'NVMe Driver Builds 64B Read SQE (SGLs)',
        explanation:
          'With SGL mode active, nvme.ko constructs the 64-byte NVM Read SQE with CDW0.PSDT=01b (SGLs with contiguous MPTR) and places a 16-byte SGL Data Block / Segment descriptor in DPTR referencing SGLS0 in Host DRAM.',
        focusEntityId: 'host-nvme-driver',
        activeEntityIds: ['host-nvme-driver', 'host-dram-memory'],
        activeLinkIds: ['bus-nvme-drv-to-dram'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-nvme-driver',
            kind: 'BitfieldStrip',
            summary: 'SQE CDW0 built with OPC=0x02 (Read), PSDT=01b (SGL), CID=0x0106',
            bitfieldUpdates: [
              {
                fieldId: 'nvme-drv-cdw0-cid',
                valueHex: '0x0106',
                mutated: true,
              },
              {
                fieldId: 'nvme-drv-cdw0-psdt',
                valueHex: '0x1',
                valueBin: '01',
                mutated: true,
              },
              {
                fieldId: 'nvme-drv-cdw0-opc',
                valueHex: '0x02',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: '64B SQE written to IOSQ1 and 16B SGL descriptors staged in SGLS0',
            cellUpdates: [
              {
                cellId: 'dram-page-0-2',
                state: 'queue',
                label: 'IOSQ1',
                hex: '0x80010',
                tooltip: 'New 64B Read SQE (CID=0x0106, PSDT=01b)',
                mutated: true,
              },
              {
                cellId: 'dram-page-1-1',
                state: 'descriptor',
                label: 'SGLS0',
                hex: '0x81001',
                tooltip: '16-byte SGL Data Block / Segment descriptors',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { useSgl: true },
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.3.2 Scatter Gather List (SGL)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SGL1 (DPTR) & SGL Data Block (Type 0h)',
                offset: 'SQE 39:24',
                size: '16 B',
                description:
                  '64-bit ADDR, 32-bit LEN, and SGLID byte [Type 0h=Data Block, 2h=Segment, 3h=Last Segment].',
              },
            ],
            notes:
              'I/O commands on PCIe may use PRPs or SGLs (SGLs are mandatory on OCP DSSD I/O queues).',
            sourceCitation:
              'nvme-base-2.4 Sec. 4.3.2 (pp. 185-189); nvm-command-set Sec. 3.3.4 (p. 49)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 4.3.2 (pp. 185-189); nvm-command-set Sec. 3.3.4 (p. 49)',
      },
      {
        id: 'step-doorbell-mmio',
        title: 'Driver Rings SQ1TDBL via Uncacheable MMIO',
        explanation:
          'After a write memory barrier ensures the 64B SQE is globally visible in DRAM, the driver performs a 32-bit uncacheable MMIO store to SQ1TDBL (BAR0+1008h when CAP.DSTRD=0h). The Root Complex converts this into a Posted 64-bit Memory Write TLP across the PCIe fabric.',
        focusEntityId: 'nvme-io-sq',
        activeEntityIds: [
          'host-nvme-driver',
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
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'Outbound Posted MWr64 TLP (Type=60h, Length=1DW) targeting BAR0+1008h',
            bitfieldUpdates: [
              { fieldId: 'tlp-type', valueHex: '0x60', mutated: true },
              { fieldId: 'tlp-length-lo', valueHex: '0x01', mutated: true },
              { fieldId: 'tlp-attr', valueHex: '0x0', valueBin: '000', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1TDBL written with Tail=7; slot 6 queued with Read (02h) CID=0106',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 7 }],
            slotUpdates: [
              {
                index: 6,
                label: 'Read (02h)',
                hex: '0x02',
                state: 'queued',
                meta: 'CID=0106 NSID=1 4K',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
            sectionRef: 'Section 3.1.2 Figure 5 (SQyTDBL) & Section 3.4.1',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SQ1TDBL',
                offset: 'BAR0 + 1000h + (2*1 * (4 << CAP.DSTRD))',
                bits: '15:0',
                access: 'RW',
                value: '0x0007',
                description:
                  'Submission Queue 1 Tail Doorbell updated by host after placing SQEs in DRAM.',
              },
            ],
            notes:
              'Controller begins arbitration and SQE fetch upon observing SQyTDBL advance past internal Head.',
            sourceCitation:
              'nvme-pcie-transport Sec. 3.1.2 Fig. 5 (p. 10), Sec. 3.4.1 (p. 12)',
          },
        ],
        sourceCitation:
          'nvme-pcie-transport Sec. 3.1.2 (pp. 9-10), Sec. 3.4.1 (p. 12); book-ostep Ch. 36 Sec. 36.6 (p. 416)',
      },
      {
        id: 'step-ctrl-fetch-dma-read',
        title: 'Controller Fetches SQE & DMAs Read Payload',
        explanation:
          'The NVMe controller arbitrates SQ1, issues a Non-Posted PCIe MRd64 to fetch the 64B SQE, reads the 4 KiB LBA data from media, walks PRP1/SGL1, and emits Posted PCIe MWr64 TLPs through the IOMMU to write the 4 KiB payload directly into Host DRAM buffer DMA0.',
        focusEntityId: 'nvme-prp-sgl-dma',
        activeEntityIds: [
          'nvme-io-sq',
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
          'bus-ctrl-to-iosq',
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
            summary: 'SQ1 slot 6 fetched and active inside controller',
            slotUpdates: [
              {
                index: 6,
                label: 'Read (02h)',
                hex: '0x02',
                state: 'active',
                meta: 'CID=0106 Executing DMA',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-prp-sgl-dma',
            kind: 'MappingTable',
            summary: 'Controller DMA engine resolves PRP1/SGL target span',
            mappingUpdates: [
              {
                entryId: 'prp1-entry',
                status: 'hit',
                meta: 'DMA MWr64 4 KiB Read Payload -> DMA0',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: '4 KiB NVMe Read payload DMA-written to DMA0 in Host DRAM',
            cellUpdates: [
              {
                cellId: 'dram-page-2-0',
                state: 'payload',
                label: 'DMA0 (4K)',
                hex: '0x104000',
                tooltip: 'Controller-to-Host Read payload landed via PCIe MWr64',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 3.4.1 & Section 4.3 (PRP/SGL DMA)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Controller-to-Host Data DMA',
                description:
                  'Controller writes Read payload to host physical/IOVA pages via Posted PCIe MWr64 TLPs up to PXDC.MPS.',
              },
            ],
            notes:
              'Direct Memory Access transfers bulk data directly between controller and main memory without CPU copy.',
            sourceCitation:
              'nvme-base-2.4 Sec. 4.3 (pp. 184-189); nvme-pcie-transport Sec. 3.4.1 (p. 12); book-ostep Ch. 36 Sec. 36.5 (p. 415)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 4.3 (pp. 184-189); nvme-pcie-transport Sec. 3.4.1 (p. 12); book-ostep Ch. 36 Sec. 36.5 (p. 415)',
      },
      {
        id: 'step-cqe-post-phase-tag',
        title: 'Controller Posts 16B CQE & Flips Phase Tag',
        explanation:
          'Once all payload MWr64 TLPs are issued, the controller posts a 16-byte CQE (DW2.SQID=1, DW2.SQHD=7, DW3.CID=0x0106, DW3.STATUS=00h) to CQ1 with Relaxed Ordering cleared (RO=0) and updates the Phase Tag bit (P=1) in the final write.',
        focusEntityId: 'nvme-io-cq',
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
          'bus-iommu-to-rc-root-ports',
          'bus-iommu-to-dram',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1 Head advances to 7; slot 6 retired as completed',
            pointerUpdates: [{ pointerId: 'iosq-head', index: 7 }],
            slotUpdates: [
              {
                index: 6,
                label: 'Read (02h)',
                hex: '0x02',
                state: 'completed',
                meta: 'CID=0106 SQHD=7',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'CQ1 Tail advances to 5; slot 4 posted with P=1 Status=00h',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQ1 CID=0106',
                hex: '0x0000',
                state: 'active',
                meta: 'P=1 SQHD=7 Status=00h',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'MSI-X Interrupt Delivery',
            condition: 'completionMode == msix',
            targetStepId: 'step-msix-irq-deliver',
          },
          {
            label: 'IOPOLL Spin Reap',
            condition: 'completionMode == iopoll',
            targetStepId: 'step-iopoll-reap',
          },
        ],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.2.1 (Common CQE) & Section 4.2.4 (Phase Tag)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CQE DW3.P (Phase Tag)',
                offset: 'CQE Bytes 15:12',
                bits: '16',
                value: '1b',
                description:
                  'Inverts per wrap around CQ so host detects newly posted CQEs without reading CQ memory from controller.',
              },
            ],
            notes:
              'If a CQE is written in multiple writes, the Phase Tag bit shall be updated in the last write.',
            sourceCitation:
              'nvme-base-2.4 Sec. 4.2.1 & 4.2.4 Fig. 97-99, 109 (pp. 170-172, 182)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 4.2.1 & 4.2.4 (pp. 170-172, 182); nvme-pcie-transport Sec. 3.4.1 (p. 13)',
      },
      {
        id: 'step-msix-irq-deliver',
        title: 'MSI-X Interrupt Coalescing & CQ1HDBL Update',
        explanation:
          'After checking Interrupt Coalescing (Feature 08h THR/TIME), the controller reads MSI-X Table Vector 1 and emits a 1-DW Posted Memory Write TLP (RO=0) to CPU Core 1. The NVMe ISR masks Vector 1, harvests CQE slot 4, rings CQ1HDBL (BAR0+100Ch) to 5, and unmasks the vector.',
        focusEntityId: 'pcie-msix-table',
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
          'host-cpu-core',
          'host-kernel-irq-msix',
          'host-nvme-driver',
          'nvme-bar0-registers',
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
          'bus-msix-router-to-cpu-core',
          'bus-msix-router-to-irq-kernel',
          'bus-irq-kernel-to-nvme-drv',
          'bus-nvme-drv-to-bar0',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-msix-table',
            kind: 'MappingTable',
            summary: 'MSI-X Vector 1 (CQ1 -> Core 1) fires 1-DW MWr TLP',
            mappingUpdates: [
              {
                entryId: 'msix-vec-1',
                status: 'hit',
                meta: 'IRQ Delivered -> ISR Harvested -> Unmasked',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'Driver rings CQ1HDBL=5; slot 4 marked completed',
            pointerUpdates: [{ pointerId: 'iocq-head', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQ1 CID=0106',
                hex: '0x0000',
                state: 'completed',
                meta: 'P=1 ACK via CQ1HDBL=5',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { completionMode: 'msix' },
        specOverlays: [
          {
            specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
            sectionRef: 'Section 3.5.2 (MSI-X Based Behavior) & Section 3.1.2 (CQyHDBL)',
            requirementLevel: 'recommended',
            fieldsOrRegisters: [
              {
                name: 'CQ1HDBL',
                offset: 'BAR0 + 1000h + (3 * (4 << CAP.DSTRD))',
                bits: '15:0',
                value: '0x0005',
                description: 'Completion Queue 1 Head Doorbell releasing consumed CQE slots.',
              },
            ],
            notes:
              'Masking the MSI-X vector in the MSI-X Table during CQ harvesting avoids spurious or lost interrupts.',
            sourceCitation:
              'nvme-pcie-transport Sec. 3.1.2 Fig. 6 (p. 11), Sec. 3.5.2 (pp. 15-16)',
          },
        ],
        sourceCitation:
          'nvme-pcie-transport Sec. 3.1.2 & 3.5.2 (pp. 11, 15-16); book-ostep Ch. 36 Sec. 36.4 (pp. 413-414)',
      },
      {
        id: 'step-iopoll-reap',
        title: 'IOPOLL Polls Phase Tag Directly in DRAM',
        explanation:
          'With IORING_SETUP_IOPOLL (CQ created with IEN=0b), the host skips MSI-X interrupt overhead and polls CQE slot 4 in coherent LLC/DRAM until Phase Tag P flips to 1, then immediately writes CQ1HDBL=5 to release the slot.',
        focusEntityId: 'nvme-io-cq',
        activeEntityIds: [
          'host-user-app',
          'host-blk-mq',
          'host-nvme-driver',
          'host-dram-memory',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-cq',
          'nvme-msix-coalescing',
        ],
        activeLinkIds: [
          'bus-app-to-iouring-blkmq',
          'bus-blkmq-to-nvme-drv',
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-bar0',
          'bus-bar0-to-ctrl',
          'bus-ctrl-to-iocq',
          'bus-iocq-to-coalescing',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-msix-coalescing',
            kind: 'BitfieldStrip',
            summary: 'CQ polling active (IEN=0b); interrupt coalescing bypassed',
            bitfieldUpdates: [
              { fieldId: 'coal-thr', valueHex: '0x00', valueBin: '00000000', mutated: true },
              { fieldId: 'coal-time', valueHex: '0x00', valueBin: '00000000', mutated: true },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'Polled Phase Tag P=1 observed; CQ1HDBL updated to 5',
            pointerUpdates: [{ pointerId: 'iocq-head', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQ1 CID=0106',
                hex: '0x0000',
                state: 'completed',
                meta: 'P=1 Polled -> CQ1HDBL=5',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { completionMode: 'iopoll' },
        specOverlays: [
          {
            specName: 'Operating Systems: Three Easy Pieces (OSTEP)',
            sectionRef: 'Chapter 36, Section 36.4 (Polling vs Interrupts)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'CQ Phase Tag Polling (IEN=0b)',
                description:
                  'Avoids interrupt context-switch latency on ultra-fast NVMe devices when CPU core stays dedicated to polling.',
              },
            ],
            notes:
              'When devices complete rapidly, polling avoids interrupt overhead and livelock.',
            sourceCitation:
              'book-ostep Ch. 36 Sec. 36.4 (pp. 413-414); nvme-base-2.4 Sec. 5.3.1 (p. 554)',
          },
        ],
        sourceCitation:
          'book-ostep Ch. 36 Sec. 36.4 (pp. 413-414); nvme-base-2.4 Sec. 4.2.4 & 5.3.1 (pp. 182, 554)',
      },
      {
        id: 'step-iouring-cqe-reap',
        title: 'blk-mq Tag Freed & User App Reaps io_uring CQE',
        explanation:
          'nvme.ko frees blk-mq sbitmap Tag 5 and completes the bio/kiocb, posting a CQE (res=4096) into the shared io_uring Completion Queue ring. The user application reads the CQE directly from user memory with zero extra copy under O_DIRECT.',
        focusEntityId: 'host-user-app',
        activeEntityIds: ['host-nvme-driver', 'host-blk-mq', 'host-user-app'],
        activeLinkIds: ['bus-blkmq-to-nvme-drv', 'bus-app-to-iouring-blkmq'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-blk-mq',
            kind: 'RingBuffer',
            summary: 'blk-mq Tag Complete Head advances to 6; Tag 5 freed',
            pointerUpdates: [{ pointerId: 'blkmq-tag-head', index: 6 }],
            slotUpdates: [
              {
                index: 5,
                label: 'Tag 5 Done',
                hex: '0x05',
                state: 'completed',
                meta: 'CPU0 READ 4K freed',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-user-app',
            kind: 'RingBuffer',
            summary: 'io_uring SQ Head->5, CQ Tail->1; slot 4 CQE res=4096 ready in user space',
            pointerUpdates: [
              { pointerId: 'iouring-sq-head', index: 5 },
              { pointerId: 'iouring-cq-tail', index: 1 },
            ],
            slotUpdates: [
              {
                index: 4,
                label: 'CQE Read 4K',
                hex: '0x04',
                state: 'completed',
                meta: 'fd=5 res=4096',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 5 Sec. 5.2.6 & Chapter 9 Sec. 9.4.3',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'io_uring CQE Ring Tail & blk-mq Tag Release',
                description:
                  'User space consumes CQEs from shared memory while blk-mq recycles the hardware tag.',
              },
            ],
            notes:
              'Completes the lockless per-CPU submission and completion loop.',
            sourceCitation:
              'book-systems-perf-2e Ch. 5 Sec. 5.2.6 (p. 220), Ch. 9 Sec. 9.4.3 (pp. 488-489)',
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 5 Sec. 5.2.6 (p. 220), Ch. 9 Sec. 9.4.3 (pp. 488-489)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 5 Sec. 5.2.6 (p. 220), Ch. 8 Sec. 8.3.8-8.3.12 (pp. 405-408), Ch. 9 Sec. 9.4.3 (pp. 488-489); nvme-base-2.4 Sec. 4.1-4.3 (pp. 165-189); nvm-command-set Sec. 3.3.4 (pp. 48-51)',
  },
  {
    id: 'flow-iommu-dma-translation',
    title: 'Host VA/IOVA Remapping, IOMMU & MSI-X Delivery',
    domain: 'host-os-compute',
    summary:
      'Virtual address translation through CPU MMU/TLB, IOMMU IOVA/PASID DMA remapping with ATS, fault blocking, and MSI-X delivery.',
    triggerPaths: ['untranslated-iotlb', 'ats-pasid-svm'],
    parameters: [
      {
        id: 'atsHit',
        label: 'Translation Cache Hit',
        type: 'boolean',
        defaultValue: true,
      },
      {
        id: 'faultInjection',
        label: 'DMA Fault Isolation',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    steps: [
      {
        id: 'step-cpu-va-tlb-walk',
        title: 'CPU MMU TLB Lookup & 4-Level Page Table Walk',
        explanation:
          'Before submitting I/O, the CPU MMU splits the user buffer Virtual Address (VA 0x7F8A_9000) into 36-bit VPN and 12-bit VPO. On an L1 d-TLB miss, hardware walks the 4-level page table rooted at CR3 (VPN1..VPN4) in Host DRAM to resolve Host Physical Address (HPA 0x1_0400_4000).',
        focusEntityId: 'host-mmu-tlb',
        activeEntityIds: ['host-cpu-core', 'host-mmu-tlb', 'host-dram-memory'],
        activeLinkIds: ['bus-cpu-to-tlb', 'bus-tlb-to-dram'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-mmu-tlb',
            kind: 'MappingTable',
            summary: '4-level CR3 page table walk resolves VA 0x7F8A_9000 -> HPA 0x1_0400_4000',
            mappingUpdates: [
              {
                entryId: 'mmu-tlb-entry-4',
                targetValue: 'HPA 0x1_0400_4000',
                targetHex: 'PPN 0x104004',
                meta: 'CR3->L4 Walk Complete -> Cached in L1 d-TLB',
                status: 'hit',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: "Computer Systems: A Programmer's Perspective, 3rd Ed.",
            sectionRef: 'Chapter 9, Section 9.7.1 (Core i7 Address Translation)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'CR3 -> 4-Level Page Table (VPN1..VPN4)',
                bits: 'VA[47:12] -> PA[51:12]',
                description:
                  'Four 9-bit VPN indices locate the 4 KiB PTE and populate L1/L2 TLB entries.',
              },
            ],
            notes:
              'If PTE Present=0, an OS page fault allocates/pins the physical page before DMA.',
            sourceCitation:
              'book-csapp-3e Ch. 9 Sec. 9.7.1 Fig. 9.22 (pp. 862-863); book-ostep Ch. 19-20 (pp. 209-226)',
          },
        ],
        sourceCitation:
          'book-csapp-3e Ch. 9 Sec. 9.7.1 (pp. 862-863); book-ostep Ch. 19-20 (pp. 209-226)',
      },
      {
        id: 'step-driver-iova-map',
        title: 'Kernel Programs IOMMU IOVA / PASID Mapping',
        explanation:
          'The kernel DMA-mapping layer pins the resolved physical pages and populates the IOMMU I/O Page Table (ATPT) mapping device IOVA (or Shared Virtual Memory PASID 0x0012 + VA) to HPA, writing the resulting DMA handles into the NVMe SQE PRP/SGL entries.',
        focusEntityId: 'host-iommu',
        activeEntityIds: ['host-nvme-driver', 'host-dram-memory', 'host-iommu'],
        activeLinkIds: ['bus-nvme-drv-to-dram', 'bus-iommu-to-dram'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'DMA page pinned and PRP/IOVA pointers staged in PRPL0',
            cellUpdates: [
              {
                cellId: 'dram-page-1-0',
                state: 'descriptor',
                label: 'PRPL0',
                hex: '0x81000',
                tooltip: 'IOVA DMA descriptors programmed for NVMe controller',
                mutated: true,
              },
              {
                cellId: 'dram-page-2-0',
                state: 'payload',
                label: 'DMA0',
                hex: '0x104000',
                tooltip: 'Pinned target DMA buffer mapped in IOMMU ATPT',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-iommu',
            kind: 'MappingTable',
            summary: 'IOMMU IOVA/PASID table updated with RW permissions for BDF 03:00.0',
            mappingUpdates: [
              {
                entryId: 'iommu-iotlb-entry-2',
                status: 'remapped',
                meta: 'RW ATPT Mapping Armed (BDF 03:00.0 PASID 0x0012)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'ATS + PASID Path',
            condition: 'triggerPath == ats-pasid-svm',
            targetStepId: 'step-ats-translation-req',
          },
          {
            label: 'Untranslated IOTLB Path',
            condition: 'triggerPath == untranslated-iotlb',
            targetStepId: 'step-untranslated-iotlb-hit',
          },
          {
            label: 'Fault Injection Test',
            condition: 'faultInjection == true',
            targetStepId: 'step-iommu-dma-fault',
          },
        ],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 6.20 (PASID) & Section 10.1 (TA / ATPT)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Address Translation and Protection Table (ATPT)',
                description:
                  'IOMMU table keyed by Requester ID (BDF) and optional 20-bit PASID enforcing DMA address isolation.',
              },
            ],
            notes:
              'Prevents misprogrammed endpoints from overwriting arbitrary host memory.',
            sourceCitation:
              'pcie-base-6.0 Sec. 6.20 (pp. 791-793), Sec. 10.1 (pp. 1469-1470)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 6.20 (pp. 791-793), Sec. 10.1 (pp. 1469-1470)',
      },
      {
        id: 'step-ats-translation-req',
        title: 'Endpoint Issues ATS Translation Request (AT=01b)',
        explanation:
          'On an ATS/PASID-enabled endpoint, the PCIe Function misses in its local Address Translation Cache (ATC) and sends an upstream ATS Translation Request (AT=01b) with End-End PASID TLP Prefix (0x91, PASID=0x0012) to the Root Complex Translation Agent.',
        focusEntityId: 'host-dma-engine',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-root-complex',
          'host-dma-engine',
          'host-iommu',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-dma-engine',
            kind: 'BitfieldStrip',
            summary: 'PASID TLP Prefix (Type=0x91, PASID=0x00012) attached to ATS request',
            bitfieldUpdates: [
              { fieldId: 'dma-pasid-type', valueHex: '0x91', valueBin: '10010001', mutated: true },
              { fieldId: 'dma-pasid-val', valueHex: '0x00012', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'MRd64 ATS Translation Request (OHC-A1 PASID, Type=0x20) sent upstream',
            bitfieldUpdates: [
              { fieldId: 'tlp-type', valueHex: '0x20', mutated: true },
              { fieldId: 'tlp-ohc', valueHex: '0x01', valueBin: '00001', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'ATS Cache / ATPT Hit',
            condition: 'atsHit == true',
            targetStepId: 'step-ats-completion-atc',
          },
          {
            label: 'ATPT Walk on Miss',
            condition: 'atsHit == false',
            targetStepId: 'step-iommu-pt-walk-miss',
          },
        ],
        whenTriggerPaths: ['ats-pasid-svm'],
        whenParams: { faultInjection: false },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 6.20.2.1 (PASID Prefix) & Section 10.1.1 (ATS Request)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'PASID TLP Prefix / OHC-A1',
                bits: '19:0 (PASID), 22 (EXE), 23 (PMR)',
                value: '0x00012',
                description:
                  'Qualifies the ATS Translation Request with process address space ID and privilege flags.',
              },
              {
                name: 'TLP AT Field (AT=01b)',
                bits: '2 bits',
                value: '01b = Translation Request',
                description:
                  'Requests translated physical address and R/W rights from the Root Complex TA.',
              },
            ],
            notes:
              'Multiple ATS Translation Requests may be pipelined across Traffic Classes.',
            sourceCitation:
              'pcie-base-6.0 Sec. 6.20.2.1 Fig. 6-20 (pp. 792-793), Sec. 10.1.1 Fig. 10-2 (pp. 1470-1472)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 6.20.2.1 (pp. 792-793), Sec. 10.1.1 (pp. 1470-1472)',
      },
      {
        id: 'step-ats-completion-atc',
        title: 'ATS Translation Completion Populates Device ATC',
        explanation:
          'The IOMMU Translation Agent validates BDF 03:00.0 + PASID 0x0012 permissions and returns an ATS Translation Completion containing HPA 0x1_0400_0000. The endpoint caches it in its ATC and issues subsequent DMA TLPs marked Translated (AT=10b), allowing ACS Direct Translated P2P when enabled.',
        focusEntityId: 'host-iommu',
        activeEntityIds: [
          'host-dram-memory',
          'host-iommu',
          'host-dma-engine',
          'rc-root-ports',
          'pcie-switch-domain',
        ],
        activeLinkIds: [
          'bus-iommu-to-dram',
          'bus-dma-to-iommu',
          'bus-iommu-to-rc-root-ports',
          'bus-rc-ports-to-switch',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-iommu',
            kind: 'MappingTable',
            summary: 'ATS Translation Completion returned; AT=10b (Translated) active in ATC',
            mappingUpdates: [
              {
                entryId: 'iommu-iotlb-entry-2',
                targetValue: 'HPA 0x1_0400_0000',
                targetHex: '0x104000000',
                meta: 'RW Translated (AT=10b) ATC Cached [DMA0]',
                status: 'hit',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'pcie-switch-domain',
            kind: 'MappingTable',
            summary: 'Switch ACS checks AT=10b Translated DMA forwarding policy',
            mappingUpdates: [
              {
                entryId: 'sw-acs-p2p',
                status: 'valid',
                meta: 'ATS AT=10b Validated by TA',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['ats-pasid-svm'],
        whenParams: { atsHit: true, faultInjection: false },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 10.1.1 (ATS Completion) & Section 6.12 (ACS)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'ATS AT=10b (Translated)',
                bits: '2 bits',
                value: '10b',
                description:
                  'Indicates the TLP carries a pre-translated HPA obtained via ATS Completion.',
              },
            ],
            notes:
              'TA issues ATS Invalidate Request / Invalidate Completion before OS frees or remaps pages.',
            sourceCitation:
              'pcie-base-6.0 Sec. 6.12 (pp. 751-754), Sec. 10.1.1 (pp. 1471-1474)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 6.12 (pp. 751-754), Sec. 10.1.1 (pp. 1471-1474)',
      },
      {
        id: 'step-untranslated-iotlb-hit',
        title: 'Untranslated DMA (AT=00b) Hits IOMMU IOTLB',
        explanation:
          'In standard DMA mode, the NVMe endpoint emits Untranslated (AT=00b) PCIe MRd/MWr TLPs using IOVA handles (0xFFFF_0000 / 0xFFFF_1000). The Root Port routes them to the IOMMU, which hits in its IOTLB, verifies RW permissions, and forwards the translated HPA to Host DRAM.',
        focusEntityId: 'host-iommu',
        activeEntityIds: [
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
            targetEntityId: 'host-iommu',
            kind: 'MappingTable',
            summary: 'IOTLB Hit translates BDF 03:00.0 IOVA -> HPA for IOSQ1 & IOCQ1',
            mappingUpdates: [
              {
                entryId: 'iommu-iotlb-entry-0',
                status: 'hit',
                meta: 'RW Untranslated (AT=00b) IOTLB Hit [IOSQ1]',
                mutated: true,
              },
              {
                entryId: 'iommu-iotlb-entry-1',
                status: 'hit',
                meta: 'RW Untranslated (AT=00b) IOTLB Hit [IOCQ1]',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenTriggerPaths: ['untranslated-iotlb'],
        whenParams: { atsHit: true, faultInjection: false },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 10.1 (Untranslated AT=00b & IOMMU Remapping)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'AT=00b (Untranslated Request)',
                value: '00b',
                description:
                  'Mandatory default when ATS is not enabled on the Function; translated centrally by Root Complex IOMMU.',
              },
            ],
            notes:
              'Centralized IOTLB avoids ATS round-trips for pinned kernel queue rings.',
            sourceCitation: 'pcie-base-6.0 Sec. 10.1 (pp. 1469-1472)',
          },
        ],
        sourceCitation: 'pcie-base-6.0 Sec. 10.1 (pp. 1469-1472)',
      },
      {
        id: 'step-iommu-pt-walk-miss',
        title: 'IOMMU Walks I/O Page Tables in DRAM on Miss',
        explanation:
          'When the IOTLB misses for a newly mapped IOVA, the IOMMU hardware walks the multi-level ATPT in Host DRAM, checks domain/BDF context and RW bits, installs the HPA entry into the IOTLB, and allows the DMA transaction to proceed.',
        focusEntityId: 'host-iommu',
        activeEntityIds: ['host-dma-engine', 'host-iommu', 'host-dram-memory'],
        activeLinkIds: ['bus-dma-to-iommu', 'bus-iommu-to-dram'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-iommu',
            kind: 'MappingTable',
            summary: 'IOTLB miss resolved via DRAM ATPT walk; entry refilled as valid',
            mappingUpdates: [
              {
                entryId: 'iommu-iotlb-entry-0',
                status: 'remapped',
                meta: 'IOTLB Miss -> ATPT Walk in DRAM -> Refilled',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { atsHit: false, faultInjection: false },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 10.1 (TA & ATPT Lookup)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'IOTLB Refill on ATPT Walk',
                description:
                  'Translation Agent reads ATPT levels in main memory when IOTLB lacks the BDF+IOVA entry.',
              },
            ],
            notes:
              'Distributing translations to device ATCs via ATS reduces central TA thrashing.',
            sourceCitation: 'pcie-base-6.0 Sec. 10.1 (pp. 1469-1471)',
          },
        ],
        sourceCitation: 'pcie-base-6.0 Sec. 10.1 (pp. 1469-1471)',
      },
      {
        id: 'step-iommu-dma-fault',
        title: 'IOMMU Blocks Unauthorized DMA & Enforces Isolation',
        explanation:
          'If a misprogrammed or rogue endpoint issues a DMA request to an unmapped IOVA (0xDEAD_0000) or violates ACS P2P isolation, the IOMMU finds no valid PTE, blocks the transaction from reaching Host DRAM, and raises a DMA Remapping Fault.',
        focusEntityId: 'host-iommu',
        activeEntityIds: ['pcie-switch-domain', 'rc-root-ports', 'host-dma-engine', 'host-iommu'],
        activeLinkIds: ['bus-rc-ports-to-switch', 'bus-rc-ports-to-dma', 'bus-dma-to-iommu'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-iommu',
            kind: 'MappingTable',
            summary: 'Unmapped IOVA 0xDEAD_0000 blocked by IOMMU; DRAM protected',
            mappingUpdates: [
              {
                entryId: 'iommu-iotlb-entry-3',
                targetValue: 'BLOCKED (Fault Logged)',
                targetHex: '0x0',
                meta: 'DMA Remap Fault — Isolation Enforced',
                status: 'invalidated',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'pcie-switch-domain',
            kind: 'MappingTable',
            summary: 'ACS P2P Redirect enforces IOMMU validation across Switch Ports',
            mappingUpdates: [
              {
                entryId: 'sw-acs-p2p',
                status: 'invalidated',
                meta: 'ACS Redirect -> RC IOMMU Fault',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { faultInjection: true },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 6.12 (ACS) & Section 10.1 (Protection)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'ACS P2P Request Redirect & IOMMU Fault',
                description:
                  'Forces peer-to-peer requests upstream through Root Complex IOMMU validation and blocks unmapped IOVAs.',
              },
            ],
            notes:
              'Bounds the blast radius of buggy or compromised PCIe bus-mastering endpoints.',
            sourceCitation:
              'pcie-base-6.0 Sec. 6.12 (pp. 751-754), Sec. 10.1 (pp. 1469-1471)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 6.12 (pp. 751-754), Sec. 10.1 (pp. 1469-1471)',
      },
      {
        id: 'step-msix-interrupt-remap',
        title: 'IOMMU Interrupt Remapping & Per-Core MSI-X Delivery',
        explanation:
          'Upon command completion, the endpoint emits a 1-DW Posted Memory Write TLP using MSI-X Vector 1 (0xFEE0_1000 | Data 0x4032, RO=0). The Root Complex / IOMMU validates the Interrupt Remapping Table Entry (IRTE) and injects the edge-triggered interrupt into CPU Core 1 Local APIC.',
        focusEntityId: 'pcie-msix-table',
        activeEntityIds: [
          'pcie-msix-table',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'host-cpu-core',
        ],
        activeLinkIds: [
          'bus-tl-to-msix',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-dma-to-cpu-irq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-msix-table',
            kind: 'MappingTable',
            summary: 'MSI-X Vector 1 (0xFEE0_1000 | Data 0x4032) remapped to CPU Core 1 APIC',
            mappingUpdates: [
              {
                entryId: 'msix-vec-1',
                status: 'hit',
                meta: 'Mask=0 | IRTE Valid -> Core 1 APIC',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { faultInjection: false },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 6.1.4.4 (MSI-X Sending Messages) & Section 7.7.2',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'MSI-X Table Entry (16B)',
                offset: 'Table + k*16',
                description:
                  'Message Address, Message Upper Address, Message Data, and Vector Control Mask Bit[0].',
              },
            ],
            notes:
              'Interrupt remapping prevents unauthorized endpoints from spoofing interrupts across VMs or cores.',
            sourceCitation:
              'pcie-base-6.0 Sec. 6.1.4.4 (p. 664), Sec. 7.7.2 (pp. 1018-1026); nvme-pcie-transport Sec. 3.5.2 (pp. 15-16)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 6.1.4.4 (p. 664), Sec. 7.7.2 (pp. 1018-1026); nvme-pcie-transport Sec. 3.5.2 (pp. 15-16)',
      },
    ],
    sourceCitation:
      'book-csapp-3e Ch. 9 Sec. 9.7.1 (pp. 862-863); book-ostep Ch. 19-20 (pp. 209-226); pcie-base-6.0 Sec. 6.1.4.4, 6.12, 6.20, 7.7.2, 10.1 (pp. 664, 751-754, 791-793, 1018-1026, 1469-1474)',
  },
  {
    id: 'flow-cpu-cache-coherence-dma',
    title: 'CPU Cache Coherency, Store Buffers & PCIe DMA Ordering',
    domain: 'host-os-compute',
    summary:
      'Interaction between CPU store buffers, L1/L2/LLC MESI/directory coherence protocols, uncacheable MMIO doorbell ordering, and PCIe DMA attributes.',
    triggerPaths: ['coherent-snoop-dma', 'relaxed-ordering-dma'],
    parameters: [
      {
        id: 'relaxedOrdering',
        label: 'Relaxed Ordering (Data)',
        type: 'boolean',
        defaultValue: true,
      },
      {
        id: 'noSnoopData',
        label: 'No Snoop (NS=1)',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    steps: [
      {
        id: 'step-cpu-store-buffer-sqe',
        title: 'CPU Writes SQE into Store Buffer (Write-Back Cache)',
        explanation:
          'When the NVMe driver constructs a 64-byte SQE in cacheable Host DRAM, stores first enter the CPU core Store Buffer (SB[0]) waiting to drain into the write-back L1/L2/LLC hierarchy. Without a barrier, an uncacheable MMIO write could otherwise race ahead of the buffered SQE.',
        focusEntityId: 'host-cpu-core',
        activeEntityIds: ['host-nvme-driver', 'host-dram-memory', 'host-mmu-tlb', 'host-cpu-core'],
        activeLinkIds: ['bus-nvme-drv-to-dram', 'bus-tlb-to-dram', 'bus-cpu-to-tlb'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: '64B SQE buffered in Store Buffer SB[0] (Modified) awaiting drain to LLC',
            cellUpdates: [
              {
                cellId: 'cpu-llc-line-0-0',
                state: 'modified',
                label: 'SB[0]',
                hex: 'SQE0',
                tooltip: '64B SQE held in core Store Buffer prior to wmb() drain',
                mutated: true,
              },
              {
                cellId: 'cpu-llc-line-1-2',
                state: 'shared',
                label: 'LLC5',
                hex: 'RING',
                tooltip: 'io_uring head/tail cache line Shared across cores',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
            sectionRef: 'Chapter 3 (Store Buffers, pp. 202-204)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'CPU Store Buffer',
                description:
                  'Holds effective address and store value until both are resolved and drained to the coherent cache hierarchy.',
              },
            ],
            notes:
              'Write-back caches keep modified lines inside CPU caches rather than writing DRAM immediately.',
            sourceCitation:
              'book-hennessy-patterson-5e Ch. 3 (pp. 202-204), Ch. 2 Sec. 2.6 (p. 142)',
          },
        ],
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 3 (pp. 202-204), Ch. 2 Sec. 2.6 (p. 142)',
      },
      {
        id: 'step-wmb-drain-before-mmio',
        title: 'Write Memory Barrier Drains SQE Before MMIO',
        explanation:
          'The driver executes a write memory barrier (wmb() / dma_wmb()), draining Store Buffer SB[0] into the coherent LLC in Exclusive/Modified state and ordering all descriptor writes (SQE0, PRP0) ahead of the subsequent MMIO doorbell write.',
        focusEntityId: 'host-cpu-core',
        activeEntityIds: ['host-cpu-core', 'host-mmu-tlb', 'host-dram-memory', 'host-nvme-driver'],
        activeLinkIds: ['bus-cpu-to-tlb', 'bus-tlb-to-dram', 'bus-nvme-drv-to-dram'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: 'wmb() drains SB[0] SQE0 into coherent LLC (Exclusive)',
            cellUpdates: [
              {
                cellId: 'cpu-llc-line-0-0',
                state: 'exclusive',
                label: 'LLC(SQE)',
                hex: 'SQE0',
                tooltip: 'SQE0 drained from Store Buffer into coherent LLC',
                mutated: true,
              },
              {
                cellId: 'cpu-llc-line-0-1',
                state: 'shared',
                label: 'LLC0',
                hex: 'PRP0',
                tooltip: 'PRP0 cache line globally visible before MMIO doorbell',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
            sectionRef: 'Chapter 5, Section 5.2 (Coherence & Write Serialization, pp. 381-383)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Write Serialization & Memory Ordering',
                description:
                  'Guarantees that if a core writes SQE (A) then Doorbell (B), any observer seeing B also observes A.',
              },
            ],
            notes:
              'Required before ringing SQyTDBL so controller DMA never fetches stale SQE bytes.',
            sourceCitation:
              'book-hennessy-patterson-5e Ch. 5 Sec. 5.2 (pp. 381-383)',
          },
        ],
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 5 Sec. 5.2 (pp. 381-383)',
      },
      {
        id: 'step-mmio-doorbell-uc-order',
        title: 'Uncacheable MMIO Doorbell Write (PCD=1, RO=0)',
        explanation:
          'The driver writes SQ1TDBL mapped with Page Cache Disable (PCD=1). Because MMIO is uncacheable, the Root Complex emits a strongly ordered Posted MWr64 TLP (RO=0, NS=0) to BAR0+1008h.',
        focusEntityId: 'host-mmu-tlb',
        activeEntityIds: [
          'host-cpu-core',
          'host-mmu-tlb',
          'host-dram-memory',
          'host-nvme-driver',
          'host-root-complex',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
        ],
        activeLinkIds: [
          'bus-cpu-to-tlb',
          'bus-tlb-to-dram',
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-pcie-tl-to-bar0',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-mmu-tlb',
            kind: 'MappingTable',
            summary: 'MMIO BAR0 PTE (PCD=1 Uncacheable) routes doorbell write to Root Complex',
            mappingUpdates: [
              {
                entryId: 'mmu-tlb-entry-3',
                status: 'hit',
                meta: 'UC MMIO P=1 RW=1 PCD=1 (SQ1TDBL Store)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'Strongly ordered Posted MWr64 (Type=60h, Attr=000b) to BAR0',
            bitfieldUpdates: [
              { fieldId: 'tlp-type', valueHex: '0x60', mutated: true },
              { fieldId: 'tlp-attr', valueHex: '0x0', valueBin: '000', mutated: true },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 2.2.6.4 (Default Ordering) & Section 2.4.1 (Table 2-42)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Attr[2:0] = 000b (Default Strongly Ordered)',
                bits: '12:10 (DW0)',
                value: '000b',
                description:
                  'Enforces PCI Producer-Consumer ordering (Posted cannot pass prior Posted).',
              },
            ],
            notes:
              'Uncacheable MMIO regions bypass CPU data caches completely.',
            sourceCitation:
              'pcie-base-6.0 Sec. 2.2.6.4 (p. 160), Sec. 2.4.1 Table 2-42 (pp. 222-223); book-ostep Ch. 36 Sec. 36.6 (p. 416)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 2.2.6.4 (p. 160), Sec. 2.4.1 (pp. 222-223); book-ostep Ch. 36 Sec. 36.6 (p. 416)',
      },
      {
        id: 'step-coherent-dma-mrd-snoop',
        title: 'Inbound PCIe DMA MRd64 Snoops CPU LLC',
        explanation:
          'The NVMe controller fetches the 64B SQE via Non-Posted PCIe MRd64 (NS=0). Because hardware cache coherency is active, the Root Complex snoops the CPU LLC/directory so the controller receives the latest SQE0 cache line even if not yet flushed to DDR.',
        focusEntityId: 'host-cpu-core',
        activeEntityIds: [
          'nvme-io-sq',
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
          'rc-host-bridge',
          'host-cpu-cache-llc',
          'host-cpu-core',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-iommu-to-dram',
          'bus-rc-host-bridge-to-iommu',
          'bus-llc-to-rc-host-bridge',
          'bus-cpu-core-to-llc',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: 'DMA MRd64 snoops LLC SQE0 line and returns coherent 64B SQE',
            cellUpdates: [
              {
                cellId: 'cpu-llc-line-0-0',
                state: 'dma-snoop',
                label: 'LLC(SQE)',
                hex: 'SQE0',
                tooltip: 'Coherent DMA snoop hit supplies 64B SQE to Root Complex',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Relaxed Ordering Data DMA',
            condition: 'triggerPath == relaxed-ordering-dma && relaxedOrdering == true',
            targetStepId: 'step-dma-data-mwr-ro',
          },
          {
            label: 'Strict Ordering Data DMA',
            condition: 'relaxedOrdering == false',
            targetStepId: 'step-dma-data-strict-ro0',
          },
        ],
        specOverlays: [
          {
            specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
            sectionRef: 'Chapter 2 Sec. 2.6 (I/O Cache Coherency, p. 142) & Chapter 5 Sec. 5.2 (pp. 383-384)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Hardware DMA Snoop / Directory Coherence',
                description:
                  'Checks CPU caches on I/O DMA reads/writes so device and processor never observe stale copies.',
              },
            ],
            notes:
              'Avoids software cache flushes on coherent x86/server Root Complex fabrics.',
            sourceCitation:
              'book-hennessy-patterson-5e Ch. 2 Sec. 2.6 (p. 142), Ch. 5 Sec. 5.2 (pp. 383-384)',
          },
        ],
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 2 Sec. 2.6 (p. 142), Ch. 5 Sec. 5.2 (pp. 383-384); pcie-base-6.0 Sec. 2.2.6.5 (p. 161)',
      },
      {
        id: 'step-dma-data-mwr-ro',
        title: 'Bulk Data DMA Uses Relaxed Ordering (RO=1)',
        explanation:
          'For bulk Read payload MWr64 TLPs (DMA0/DMA1), the NVMe controller sets Relaxed Ordering (Attr[1]=1b, per OCP PCI-16 when ERO is enabled). Switches may reorder these Posted data writes past earlier Posted TLPs to avoid head-of-line blocking.',
        focusEntityId: 'pcie-transaction-layer',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'host-root-complex',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-to-pcie-switch',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'Bulk data MWr64 sets Attr[1] Relaxed Ordering (Attr=010b = 0x2)',
            bitfieldUpdates: [
              { fieldId: 'tlp-type', valueHex: '0x60', mutated: true },
              { fieldId: 'tlp-attr', valueHex: '0x2', valueBin: '010', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Coherent Snoop (NS=0)',
            condition: 'noSnoopData == false',
            targetStepId: 'step-dma-snoop-invalidate-vs-nosnoop',
          },
          {
            label: 'No Snoop (NS=1)',
            condition: 'noSnoopData == true',
            targetStepId: 'step-dma-nosnoop-sw-flush',
          },
        ],
        whenTriggerPaths: ['relaxed-ordering-dma'],
        whenParams: { relaxedOrdering: true },
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 5 (PCI-14 & PCI-16)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'PCI-16 (Relaxed Ordering on Data DMAs)',
                bits: 'Attr[1] (RO=1b)',
                value: '1b',
                description:
                  'Device shall set the Relaxed Ordering bit in data DMAs when Relaxed Ordering is enabled.',
              },
            ],
            notes:
              'PCIe Rule A2b allows Posted Requests with RO=1b to pass other Posted Requests.',
            sourceCitation:
              'ocp-dssd-2.8 Sec. 5 (p. 212 PCI-14, PCI-16); pcie-base-6.0 Sec. 2.4.1 Table 2-42 Rule A2b (pp. 222-223)',
          },
        ],
        sourceCitation:
          'ocp-dssd-2.8 Sec. 5 (p. 212); pcie-base-6.0 Sec. 2.4.1 (pp. 222-223)',
      },
      {
        id: 'step-dma-data-strict-ro0',
        title: 'Bulk Data DMA Uses Strict Producer-Consumer (RO=0)',
        explanation:
          'With Relaxed Ordering disabled (Attr[1]=0b), every bulk data MWr64 TLP follows strict PCI Producer-Consumer Rule A2a: no Posted Request may pass an earlier Posted Request within the same Traffic Class.',
        focusEntityId: 'pcie-transaction-layer',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'host-root-complex',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-to-pcie-switch',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'Data MWr64 retains Attr[2:0]=000b (Strict Producer-Consumer Ordering)',
            bitfieldUpdates: [
              { fieldId: 'tlp-type', valueHex: '0x60', mutated: true },
              { fieldId: 'tlp-attr', valueHex: '0x0', valueBin: '000', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Coherent Snoop (NS=0)',
            condition: 'noSnoopData == false',
            targetStepId: 'step-dma-snoop-invalidate-vs-nosnoop',
          },
          {
            label: 'No Snoop (NS=1)',
            condition: 'noSnoopData == true',
            targetStepId: 'step-dma-nosnoop-sw-flush',
          },
        ],
        whenParams: { relaxedOrdering: false },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 2.4.1 Table 2-42 (Rule A2a)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'Rule A2a (Posted -> Posted)',
                value: 'No passing',
                description:
                  'A Posted Request with RO=0b must not pass another Posted Request in the same TC.',
              },
            ],
            notes:
              'Preserves strict write ordering across PCIe switches at potential fabric throughput cost.',
            sourceCitation: 'pcie-base-6.0 Sec. 2.4.1 Table 2-42 (pp. 222-223)',
          },
        ],
        sourceCitation: 'pcie-base-6.0 Sec. 2.4.1 Table 2-42 (pp. 222-223)',
      },
      {
        id: 'step-dma-snoop-invalidate-vs-nosnoop',
        title: 'Coherent DMA Write Snoops/Invalidates Stale CPU Lines',
        explanation:
          'When inbound payload MWr64 TLPs (NS=0) target buffer pages DMA0/DMA1, the Root Complex snoops CPU caches (invalidating stale cached copies of BUF0/BUF1 or injecting lines into LLC) so subsequent CPU reads see fresh NVMe data.',
        focusEntityId: 'host-cpu-core',
        activeEntityIds: [
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
          'rc-host-bridge',
          'host-cpu-cache-llc',
          'host-cpu-core',
        ],
        activeLinkIds: [
          'bus-dma-to-iommu',
          'bus-iommu-to-dram',
          'bus-rc-host-bridge-to-iommu',
          'bus-llc-to-rc-host-bridge',
          'bus-cpu-core-to-llc',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: 'DMA write snoops/invalidates stale CPU cache lines BUF0 & BUF1',
            cellUpdates: [
              {
                cellId: 'cpu-llc-line-0-3',
                state: 'dma-snoop',
                label: 'LLC2',
                hex: 'BUF0',
                tooltip: 'Coherent DMA write snoops/updates BUF0 cache line',
                mutated: true,
              },
              {
                cellId: 'cpu-llc-line-1-0',
                state: 'invalid',
                label: 'LLC3',
                hex: 'BUF1',
                tooltip: 'Stale CPU cache copy invalidated by inbound DMA MWr64',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'Payload pages DMA0 and DMA1 updated coherently in Host DRAM',
            cellUpdates: [
              {
                cellId: 'dram-page-2-0',
                state: 'payload',
                label: 'DMA0',
                hex: '0x104000',
                tooltip: 'Updated coherently via DMA MWr64',
                mutated: true,
              },
              {
                cellId: 'dram-page-2-1',
                state: 'payload',
                label: 'DMA1',
                hex: '0x104001',
                tooltip: 'Updated coherently via DMA MWr64',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { noSnoopData: false },
        specOverlays: [
          {
            specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
            sectionRef: 'Chapter 2 Sec. 2.6 (Hardware Input Invalidation, p. 142)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Hardware Snoop Invalidation on Input DMA',
                description:
                  'Matches inbound DMA addresses against CPU cache tags and invalidates or updates matching lines.',
              },
            ],
            notes:
              'Prevents the stale-data problem when CPU caches share physical memory with PCIe DMA.',
            sourceCitation:
              'book-hennessy-patterson-5e Ch. 2 Sec. 2.6 (p. 142); pcie-base-6.0 Sec. 2.2.6.5 Table 2-13 (p. 161)',
          },
        ],
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 2 Sec. 2.6 (p. 142); pcie-base-6.0 Sec. 2.2.6.5 (p. 161)',
      },
      {
        id: 'step-dma-nosnoop-sw-flush',
        title: 'No Snoop (NS=1) Requires OS Cache Flush/Invalidate',
        explanation:
          'When No Snoop (Attr[0]=1b) is set on data DMA TLPs, hardware skips snooping CPU caches to reduce coherence traffic. To avoid reading stale cache lines, the OS must mark DMA buffers noncacheable or explicitly flush/invalidate BUF0/BUF1 before CPU consumption.',
        focusEntityId: 'host-cpu-core',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
          'host-imc-ddr5',
          'host-cpu-cache-llc',
          'host-cpu-core',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-iommu',
          'bus-iommu-to-dram',
          'bus-imc-to-dram-ddr5',
          'bus-llc-to-imc-ddr5',
          'bus-cpu-core-to-llc',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'Data TLP sets No Snoop attribute bit (Attr[0]=1b)',
            bitfieldUpdates: [
              { fieldId: 'tlp-attr', valueHex: '0x1', valueBin: '001', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: 'OS explicitly invalidates BUF0 & BUF1 in CPU cache before DMA read-back',
            cellUpdates: [
              {
                cellId: 'cpu-llc-line-0-3',
                state: 'invalid',
                label: 'LLC2',
                hex: 'BUF0',
                tooltip: 'Software-invalidated cache line for NS=1b non-coherent DMA',
                mutated: true,
              },
              {
                cellId: 'cpu-llc-line-1-0',
                state: 'invalid',
                label: 'LLC3',
                hex: 'BUF1',
                tooltip: 'Software-invalidated cache line for NS=1b non-coherent DMA',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { noSnoopData: true },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 2.2.6.5 Table 2-13 (No Snoop Attribute)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Attr[0] (No Snoop = 1b)',
                bits: '10 (DW0)',
                value: '1b',
                description:
                  'Indicates hardware-enforced cache coherency is not expected for this TLP.',
              },
            ],
            notes:
              'Software must guarantee DMA buffers are not stale in CPU caches (e.g. noncacheable or clflush).',
            sourceCitation:
              'pcie-base-6.0 Sec. 2.2.6.5 Table 2-13 (p. 161); book-hennessy-patterson-5e Ch. 2 Sec. 2.6 (p. 142)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 2.2.6.5 (p. 161); book-hennessy-patterson-5e Ch. 2 Sec. 2.6 (p. 142)',
      },
      {
        id: 'step-cqe-msix-ro0-fence',
        title: 'CQE & MSI-X MWr Enforce RO=0 Ordering Fence',
        explanation:
          'Per OCP PCI-15 and PCIe Rule A2a, the NVMe controller clears Relaxed Ordering (RO=0) and No Snoop (NS=0) on both the 16B CQE MWr64 and the 1-DW MSI-X MWr TLP. Because a strongly ordered Posted write cannot pass any prior Posted write, payload DMA is guaranteed visible in DRAM/LLC before the CQE Phase Tag flips and before the MSI-X interrupt fires.',
        focusEntityId: 'pcie-transaction-layer',
        activeEntityIds: [
          'nvme-controller',
          'nvme-io-cq',
          'nvme-msix-coalescing',
          'pcie-msix-table',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-dma-engine',
          'host-cpu-core',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iocq',
          'bus-iocq-to-coalescing',
          'bus-coalescing-to-msix',
          'bus-tl-to-msix',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
          'bus-dma-to-cpu-irq',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'pcie-transaction-layer',
            kind: 'BitfieldStrip',
            summary: 'CQE & MSI-X MWr64 enforce Attr[2:0]=000b (RO=0, NS=0) fence',
            bitfieldUpdates: [
              { fieldId: 'tlp-type', valueHex: '0x60', mutated: true },
              { fieldId: 'tlp-attr', valueHex: '0x0', valueBin: '000', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: 'CQE0 cache line updated coherently after all payload writes land',
            cellUpdates: [
              {
                cellId: 'cpu-llc-line-0-2',
                state: 'dma-snoop',
                label: 'LLC1',
                hex: 'CQE0',
                tooltip: '16B CQE MWr (RO=0) snooped into LLC after payload MWr fence',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 5 (PCI-15: Strong Ordering on CQE & MSI-X)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'PCI-15 (RO=0b on CQE & MSI-X)',
                bits: 'Attr[1] = 0b',
                value: '0b',
                description:
                  'Controller shall clear Relaxed Ordering on MSI/MSI-X writes and CQE writes to prevent data/completion races.',
              },
            ],
            notes:
              'PCIe Base 6.0 §2.2.6.5 also prohibits No Snoop (NS=1b) on MSI/MSI-X Memory Requests.',
            sourceCitation:
              'ocp-dssd-2.8 Sec. 5 (p. 212 PCI-15); pcie-base-6.0 Sec. 2.2.6.4-2.2.6.5 & 2.4.1 (pp. 160-161, 222-223)',
          },
        ],
        sourceCitation:
          'ocp-dssd-2.8 Sec. 5 (p. 212); pcie-base-6.0 Sec. 2.2.6.4-2.2.6.5 & 2.4.1 (pp. 160-161, 222-223)',
      },
    ],
    sourceCitation:
      'book-hennessy-patterson-5e Ch. 2 Sec. 2.6 (p. 142), Ch. 3 (pp. 202-204), Ch. 5 Sec. 5.2 (pp. 381-384); pcie-base-6.0 Sec. 2.2.6.3-2.2.6.5 & 2.4.1 (pp. 159-161, 222-223); ocp-dssd-2.8 Sec. 5 (p. 212)',
  },
  {
    id: 'flow-gpudirect-p2p-nvme-read',
    title: 'AI GPU / GPUDirect Storage (GDS) Peer-to-Peer PCIe 6.0 DMA Read into HBM3e',
    domain: 'host-os-compute',
    summary:
      'End-to-end AI checkpoint/tensor load comparing zero-copy GPUDirect Storage (cuFile) PCIe 6.0 BAR1 P2P DMA directly into 8-Hi HBM3e against legacy CPU DDR5 bounce-buffer copies.',
    triggerPaths: ['p2p-bar1-zero-copy', 'cpu-dram-bounce-buffer'],
    parameters: [
      {
        id: 'acsDirectTranslated',
        label: 'ACS Direct Translated P2P (AT=10b)',
        type: 'boolean',
        defaultValue: true,
      },
      {
        id: 'sglBurstSize',
        label: 'NVMe SGL Payload Size',
        type: 'enum',
        defaultValue: '256k',
        options: [
          {
            value: '64k',
            label: '64 KiB SGL',
            description: 'Single 64 KiB SGL Data Block descriptor',
          },
          {
            value: '256k',
            label: '256 KiB MDTS',
            description: 'OCP DSSD minimum MDTS 256 KiB chained SGL burst',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'step-gds-cufile-register',
        title: 'AI App & cuFile Register HBM3e Buffer in PCIe BAR1 Aperture',
        explanation:
          'An AI training workload allocates a tensor buffer in 8-Hi HBM3e (CUptr 0x7F00_0080_0000) and invokes cuFileRegisterBuffer() / cuFileRead(). On the zero-copy GDS path, nvidia-fs pins the HBM3e pages into the GPU 64-bit Prefetchable PCIe BAR1 physical aperture (0x200_4080_0000) while SM Tensor Core CTAs wait on their hardware scoreboards.',
        focusEntityId: 'gpu-dma-p2p-gds',
        activeEntityIds: [
          'host-user-app',
          'host-gpu-complex',
          'gpu-dma-p2p-gds',
          'gpu-hbm3e-stacks',
          'gpu-sm-tensor-cores',
        ],
        activeLinkIds: [
          'bus-app-cufile-to-gds',
          'bus-gpu-hbm3e-to-gds',
          'bus-gpu-sm-to-hbm3e',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'gpu-dma-p2p-gds',
            kind: 'MappingTable',
            summary: 'cuFile pins CUptr 0x7F00_0080_0000 -> PCIe BAR1 0x200_4080_0000 (256 KiB)',
            mappingUpdates: [
              {
                entryId: 'gds-bar1-map-2',
                status: 'remapped',
                meta: 'cuFileRegisterBuffer Pinned -> BAR1 0x200_4080_0000',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-sm-tensor-cores',
            kind: 'CellMatrix',
            summary: 'SM2 Warps 0..1 marked waiting on scoreboard for GDS checkpoint tile',
            cellUpdates: [
              {
                cellId: 'gpu-sm-cta-1-0',
                state: 'hbm-wait',
                label: 'CTA2 W0',
                hex: 'GDS_W',
                tooltip: 'Scoreboard stalled awaiting 256 KiB FP8 checkpoint tensor in HBM3e',
                mutated: true,
              },
              {
                cellId: 'gpu-sm-cta-1-1',
                state: 'hbm-wait',
                label: 'CTA2 W1',
                hex: 'GDS_W',
                tooltip: 'Scoreboard stalled awaiting 256 KiB FP8 checkpoint tensor in HBM3e',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Zero-Copy BAR1 P2P Path',
            condition: 'triggerPath == p2p-bar1-zero-copy',
            targetStepId: 'step-gds-p2pdma-nvme-sgl',
          },
          {
            label: 'CPU DDR5 Bounce Buffer Path',
            condition: 'triggerPath == cpu-dram-bounce-buffer',
            targetStepId: 'step-bounce-dram-stage',
          },
        ],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 7.5.1.2 (64-bit Prefetchable BAR) & Appendix A.1 (Peer-to-Peer)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'GPU 64-bit Prefetchable BAR1 Aperture',
                offset: 'PCI Cfg 18h..1Fh',
                bits: '63:0',
                description:
                  'Exposes pinned HBM3e physical pages directly in 64-bit PCIe fabric memory space for peer-to-peer endpoint writes.',
              },
            ],
            notes:
              'Avoids allocating host DDR5 page frames or traversing the Linux Unified Page Cache.',
            sourceCitation:
              'pcie-base-6.0 Appendix A.1 Fig. A-1 (p. 1521); book-pcie-tech Ch. 1 Fig. 1-12 (p. 28)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Appendix A.1 (p. 1521); book-hennessy-patterson-5e Ch. 4 Sec. 4.4 (pp. 293-301)',
      },
      {
        id: 'step-gds-p2pdma-nvme-sgl',
        title: 'nvidia-fs & nvme.ko Build 64B Read SQE with BAR1 SGL Target',
        explanation:
          'Via Linux PCI P2PDMA, nvidia-fs passes the 64-bit GPU BAR1 bus address (0x200_4080_0000) directly into nvme.ko. The NVMe driver writes a 64-byte NVM Read SQE (OPC=02h, PSDT=01b SGL, CID=0x06D5) into IOSQ1 whose 16-byte SGL Data Block (Type 0h) points straight to GPU BAR1 rather than Host DDR5.',
        focusEntityId: 'host-nvme-driver',
        activeEntityIds: [
          'gpu-dma-p2p-gds',
          'host-user-app',
          'host-blk-mq',
          'host-nvme-driver',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-app-cufile-to-gds',
          'bus-app-to-iouring-blkmq',
          'bus-blkmq-to-nvme-drv',
          'bus-nvme-drv-to-dram',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-nvme-driver',
            kind: 'BitfieldStrip',
            summary: 'NVMe Read SQE CDW0 built with OPC=0x02, PSDT=01b (SGL P2P), CID=0x06D5',
            bitfieldUpdates: [
              { fieldId: 'nvme-drv-cdw0-cid', valueHex: '0x06D5', mutated: true },
              { fieldId: 'nvme-drv-cdw0-psdt', valueHex: '0x1', valueBin: '01', mutated: true },
              { fieldId: 'nvme-drv-cdw0-opc', valueHex: '0x02', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: '64B Read SQE queued in IOSQ1; SGLS0 points to GPU BAR1 0x200_4080_0000',
            cellUpdates: [
              {
                cellId: 'dram-page-0-2',
                state: 'queue',
                label: 'IOSQ1',
                hex: '0x80010',
                tooltip: 'GDS Read SQE (CID=0x06D5, PSDT=01b) enqueued',
                mutated: true,
              },
              {
                cellId: 'dram-page-1-1',
                state: 'descriptor',
                label: 'SGL_P2P',
                hex: '0x20040',
                tooltip: '16B SGL Data Block targeting GPU BAR1 0x200_4080_0000 (zero DDR5 payload)',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Ring SQ1TDBL Doorbell',
            condition: 'SGL P2P descriptor staged',
            targetStepId: 'step-gds-doorbell-sq-fetch',
          },
        ],
        whenTriggerPaths: ['p2p-bar1-zero-copy'],
        specOverlays: [
          {
            specName: 'NVM Express Base Specification, Revision 2.4',
            sectionRef: 'Section 4.3.2 (SGL Data Block Descriptor — Type 0h)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SGL Data Block (ADDR[63:0] + LEN[31:0])',
                offset: 'SQE 39:24',
                size: '16 B',
                description:
                  'Encodes 64-bit PCIe BAR1 address 0x200_4080_0000 and transfer byte length with SGLID Type 0h.',
              },
            ],
            notes:
              'OCP DSSD NVMe-IO-15/16 mandates SGL Data Block support on all I/O commands with MDTS >= 256 KiB.',
            sourceCitation:
              'nvme-base-2.4 Sec. 4.3.2 (pp. 185-189); ocp-dssd-2.8 Sec. 4.3 & 4.5 (pp. 9, 17)',
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 4.3.2 (pp. 185-189); ocp-dssd-2.8 Sec. 4.5 (p. 17)',
      },
      {
        id: 'step-bounce-dram-stage',
        title: 'Fallback Bounce Path: Pin Host DDR5 Buffer & Build PRP List',
        explanation:
          'Without GPUDirect Storage P2P, user space allocates an intermediate bounce buffer (DMA0) in Host DDR5 DRAM, submits a standard O_DIRECT read through blk-mq, and forces nvme.ko to target Host DDR5 first before scheduling a second CUDA H2D Copy Engine transfer.',
        focusEntityId: 'host-dram-memory',
        activeEntityIds: [
          'gpu-dma-p2p-gds',
          'host-user-app',
          'host-blk-mq',
          'host-nvme-driver',
          'host-dram-memory',
          'host-imc-ddr5',
        ],
        activeLinkIds: [
          'bus-app-cufile-to-gds',
          'bus-app-to-iouring-blkmq',
          'bus-blkmq-to-nvme-drv',
          'bus-nvme-drv-to-dram',
          'bus-imc-to-dram-ddr5',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'Host DDR5 bounce buffer DMA0 and PRPL0 allocated for two-hop staging',
            cellUpdates: [
              {
                cellId: 'dram-page-1-0',
                state: 'descriptor',
                label: 'PRPL0',
                hex: '0x81000',
                tooltip: 'PRP List pointing to Host DDR5 bounce pages',
                mutated: true,
              },
              {
                cellId: 'dram-page-2-0',
                state: 'payload',
                label: 'BOUNCE0',
                hex: '0x104000',
                tooltip: 'Pinned Host DDR5 staging buffer incurring extra memory & PCIe hops',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-dma-p2p-gds',
            kind: 'MappingTable',
            summary: 'Copy Engine CE0 armed to copy from Host DDR5 after NVMe read finishes',
            mappingUpdates: [
              {
                entryId: 'gds-bar1-map-3',
                status: 'pending',
                meta: 'Waiting on NVMe -> DDR5 Read before CE0 H2D DMA',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Ring SQ1TDBL Doorbell',
            condition: 'Bounce PRP staged',
            targetStepId: 'step-gds-doorbell-sq-fetch',
          },
        ],
        whenTriggerPaths: ['cpu-dram-bounce-buffer'],
        specOverlays: [
          {
            specName: 'Systems Performance, Second Edition',
            sectionRef: 'Chapter 8 Sec. 8.3.8 & Chapter 9 Sec. 9.4',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Host DRAM Bounce Buffer Staging',
                description:
                  'Stages storage payloads in CPU DRAM when PCIe P2P BAR apertures or ACS topology prevent direct device-to-device DMA.',
              },
            ],
            notes:
              'Doubles PCIe Root Complex traffic and consumes 2× DDR5 memory controller read/write bandwidth.',
            sourceCitation: 'book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 405), Ch. 9 Sec. 9.4 (p. 488)',
          },
        ],
        sourceCitation: 'book-systems-perf-2e Ch. 8 Sec. 8.3.8 (p. 405)',
      },
      {
        id: 'step-gds-doorbell-sq-fetch',
        title: 'Uncacheable BAR0 Doorbell & NVMe Controller SQE Fetch',
        explanation:
          'After a write memory barrier drains the 64B SQE, nvme.ko writes SQ1TDBL (BAR0+1008h). The NVMe controller arbitrates SQ1, fetches the 64B Read SQE (CID=0x06D5), reads the requested LBA range from flash, and prepares 64-bit Posted MWr64 data TLPs.',
        focusEntityId: 'nvme-io-sq',
        activeEntityIds: [
          'host-nvme-driver',
          'host-root-complex',
          'rc-root-ports',
          'pcie-switch-domain',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-controller',
          'nvme-io-sq',
        ],
        activeLinkIds: [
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
            targetEntityId: 'nvme-io-sq',
            kind: 'RingBuffer',
            summary: 'SQ1TDBL advances to 7; slot 6 active executing Read (02h) CID=06D5',
            pointerUpdates: [{ pointerId: 'iosq-tail', index: 7 }],
            slotUpdates: [
              {
                index: 6,
                label: 'Read GDS (02h)',
                hex: '0x02',
                state: 'active',
                meta: 'CID=06D5 SGL Burst Active',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'ACS Direct Translated P2P (AT=10b)',
            condition: 'triggerPath == p2p-bar1-zero-copy && acsDirectTranslated == true',
            targetStepId: 'step-gds-p2p-switch-direct',
          },
          {
            label: 'ACS P2P Redirect via RC IOMMU',
            condition: 'triggerPath == p2p-bar1-zero-copy && acsDirectTranslated == false',
            targetStepId: 'step-gds-p2p-rc-redirect',
          },
          {
            label: 'DDR5 Bounce + Copy Engine Hop',
            condition: 'triggerPath == cpu-dram-bounce-buffer',
            targetStepId: 'step-bounce-cpu-dram-copy',
          },
        ],
        specOverlays: [
          {
            specName: 'NVMe over PCIe Transport Specification, Revision 1.4',
            sectionRef: 'Section 3.1.2 (SQyTDBL) & Section 3.4.1 (Command Processing)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'SQ1TDBL',
                offset: 'BAR0 + 1008h',
                bits: '15:0',
                value: '0x0007',
                description: 'Triggers SQ1 arbitration and 64B SQE DMA fetch by the NVMe controller.',
              },
            ],
            notes:
              'Control plane (SQ/CQ/Doorbell) remains lightweight in Host DRAM while bulk 256 KiB data follows the P2P BAR1 path.',
            sourceCitation: 'nvme-pcie-transport Sec. 3.1.2 & 3.4.1 (pp. 10-12)',
          },
        ],
        sourceCitation: 'nvme-pcie-transport Sec. 3.1.2 & 3.4.1 (pp. 10-12)',
      },
      {
        id: 'step-gds-p2p-switch-direct',
        title: 'PCIe 6.0 ACS Direct Translated P2P Streams MWr64 Straight to GPU BAR1',
        explanation:
          'With ACS Direct Translated P2P enabled (ACS_DT=1b, AT=10b), the PCIe 6.0 Switch / Root Port routes the NVMe controller 512B Posted MWr64 Flits (RO=1) directly across the 128 GB/s x16 link into GPU BAR1 (0x200_4080_0000), completely bypassing the CPU Host Bridge, LLC, and DDR5 IMC.',
        focusEntityId: 'rc-root-ports',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'gpu-dma-p2p-gds',
          'rc-root-ports',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-gpu-p2p-to-pcie-switch',
          'bus-gpu-gds-to-rc-ports',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'nvme-prp-sgl-dma',
            kind: 'MappingTable',
            summary: 'NVMe DMA engine emits 64-bit MWr64 burst directly to GPU BAR1 0x200_4080_0000',
            mappingUpdates: [
              {
                entryId: 'sgl-data-block',
                targetValue: 'BAR1 0x200_4080_0000 + 256 KiB',
                status: 'hit',
                meta: 'Zero-Copy P2P MWr64 (RO=1, AT=10b)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'rc-root-ports',
            kind: 'BitfieldStrip',
            summary: 'ACS Direct Translated P2P (ACS_DT=1, ACS_RR=0) forwards P2P without CPU bounce',
            bitfieldUpdates: [
              { fieldId: 'rp-acs-dt', valueHex: '0x1', valueBin: '1', mutated: true },
              { fieldId: 'rp-acs-rr', valueHex: '0x0', valueBin: '0', mutated: true },
            ],
          },
          {
            targetEntityId: 'pcie-switch-domain',
            kind: 'MappingTable',
            summary: 'PCIe 6.0 Switch routes AT=10b P2P MWr64 directly to GPU endpoint port',
            mappingUpdates: [
              {
                entryId: 'sw-acs-p2p',
                targetValue: 'Direct P2P -> GPU BAR1 (AT=10b)',
                status: 'hit',
                meta: 'ACS Direct Translated P2P Bypass Active',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Commit into 8-Hi HBM3e',
            condition: 'P2P BAR1 MWr64 burst complete',
            targetStepId: 'step-gds-hbm3e-tensor-consume',
          },
        ],
        whenTriggerPaths: ['p2p-bar1-zero-copy'],
        whenParams: { acsDirectTranslated: true },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 6.12.3 & Section 7.7.11.2 (ACS Direct Translated P2P)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'ACS Direct Translated P2P Enable (ACS + 06h Bit 6)',
                bits: '6',
                value: '1b',
                description:
                  'Permits Peer-to-Peer Memory Requests with AT=10b (Translated) to route directly between Switch/Root Ports even when P2P Redirect is armed.',
              },
            ],
            notes:
              'Delivers full 128 GB/s PCIe 6.0 x16 line rate with minimal fabric latency and zero CPU memory traffic.',
            sourceCitation:
              'pcie-base-6.0 Sec. 6.12 (pp. 751-758), Sec. 7.7.11 Table 7-117/118 (pp. 1085-1086)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 6.12 & 7.7.11 (pp. 751-758, 1085-1086)',
      },
      {
        id: 'step-gds-p2p-rc-redirect',
        title: 'ACS P2P Request Redirect Validates BAR1 P2P Through Root Port IOMMU',
        explanation:
          'When untranslated P2P undergoes strict ACS P2P Request Redirect (ACS_RR=1b), the Switch / Root Port redirects the NVMe MWr64 upstream to the Root Complex IOMMU to verify BDF 03:00.0 -> GPU BAR1 permissions before re-egressing downstream to the GPU—still avoiding any DDR5 DRAM copy.',
        focusEntityId: 'rc-root-ports',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'host-iommu',
          'gpu-dma-p2p-gds',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-iommu-to-rc-root-ports',
          'bus-gpu-gds-to-rc-ports',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'rc-root-ports',
            kind: 'BitfieldStrip',
            summary: 'ACS_RR=1 & ACS_UF=1 redirect untranslated P2P upstream for IOMMU check',
            bitfieldUpdates: [
              { fieldId: 'rp-acs-dt', valueHex: '0x0', valueBin: '0', mutated: true },
              { fieldId: 'rp-acs-rr', valueHex: '0x1', valueBin: '1', mutated: true },
              { fieldId: 'rp-acs-uf', valueHex: '0x1', valueBin: '1', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-iommu',
            kind: 'MappingTable',
            summary: 'IOMMU validates redirected P2P IOVA -> GPU BAR1 0x200_4080_0000',
            mappingUpdates: [
              {
                entryId: 'iommu-iotlb-entry-2',
                targetValue: 'BAR1 0x200_4080_0000',
                status: 'hit',
                meta: 'ACS Redirect Validated -> Re-Egress to GPU RP',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Commit into 8-Hi HBM3e',
            condition: 'Redirected BAR1 P2P validated',
            targetStepId: 'step-gds-hbm3e-tensor-consume',
          },
        ],
        whenTriggerPaths: ['p2p-bar1-zero-copy'],
        whenParams: { acsDirectTranslated: false },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 6.12.2 (ACS P2P Request Redirect & Upstream Forwarding)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'ACS P2P Request Redirect (Bit 2) & Upstream Forwarding (Bit 4)',
                offset: 'ACS + 06h',
                bits: '4, 2',
                description:
                  'Forces peer-to-peer memory writes through Root Complex IOMMU permission checks before forwarding to target peer.',
              },
            ],
            notes:
              'Maintains zero DDR5 memory copy while enforcing hypervisor IOMMU access control.',
            sourceCitation: 'pcie-base-6.0 Sec. 6.12.2-6.12.3 (pp. 752-757)',
          },
        ],
        sourceCitation: 'pcie-base-6.0 Sec. 6.12.2-6.12.3 (pp. 752-757)',
      },
      {
        id: 'step-bounce-cpu-dram-copy',
        title: 'Bounce Penalty: NVMe Writes DDR5 DRAM, Then GPU CE0 Re-Reads DDR5',
        explanation:
          'On the fallback bounce path, NVMe DMA writes 256 KiB through the IOMMU and DDR5-6400 IMC into Host DRAM (BOUNCE0). Only after CQE completion can CUDA launch Copy Engine CE0 to issue PCIe MRd64 reads back from Host DDR5 across the Root Complex into GPU HBM3e—doubling PCIe and DDR5 traffic.',
        focusEntityId: 'host-imc-ddr5',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'gpu-dma-p2p-gds',
          'host-iommu',
          'host-dram-memory',
          'host-imc-ddr5',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-gpu-gds-to-rc-ports',
          'bus-iommu-to-rc-root-ports',
          'bus-iommu-to-dram',
          'bus-imc-to-dram-ddr5',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-imc-ddr5',
            kind: 'BitfieldStrip',
            summary: 'DDR5-6400 IMC taxed twice: NVMe WR_BL16 write followed by GPU CE0 RD_BL16 read',
            bitfieldUpdates: [
              { fieldId: 'imc-cmd-fsm', valueHex: '0x3', valueBin: '0011', mutated: true },
              { fieldId: 'imc-subch-sel', valueHex: '0x3', valueBin: '11', mutated: true },
            ],
          },
          {
            targetEntityId: 'gpu-dma-p2p-gds',
            kind: 'MappingTable',
            summary: 'GPU Copy Engine CE0 executes extra Host-to-Device DMA read from DDR5',
            mappingUpdates: [
              {
                entryId: 'gds-bar1-map-3',
                status: 'hit',
                meta: '2x PCIe + 2x DDR5 Tax: CE0 Copying BOUNCE0 -> HBM3e',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'Land in HBM3e',
            condition: 'CE0 H2D copy finished',
            targetStepId: 'step-gds-hbm3e-tensor-consume',
          },
        ],
        whenTriggerPaths: ['cpu-dram-bounce-buffer'],
        specOverlays: [
          {
            specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
            sectionRef: 'Chapter 2 Sec. 2.3 (DRAM Bandwidth) & Chapter 4 Sec. 4.4 (Host-Device Transfers)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'DDR5 Bounce Bandwidth Amplification (2× Memory + 2× PCIe)',
                description:
                  'Consumes 256 GB/s of DDR5 read+write bandwidth to feed a single 128 GB/s GPU stream.',
              },
            ],
            notes:
              'Explains why multi-GPU AI servers saturate CPU DDR5 channels unless GPUDirect Storage P2P is active.',
            sourceCitation:
              'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (pp. 98-101), Ch. 4 Sec. 4.4 (p. 288)',
          },
        ],
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 (pp. 98-101), Ch. 4 Sec. 4.4 (p. 288)',
      },
      {
        id: 'step-gds-hbm3e-tensor-consume',
        title: 'Tensor Lands in 8-Hi HBM3e (4.8 TB/s CoWoS) & Unblocks GPU Tensor Cores',
        explanation:
          'Once all payload MWr64 TLPs commit across the GPU crossbar into 8-Hi HBM3e Stack 2 and the NVMe controller posts its strongly ordered 16B CQE (RO=0), cuFile completes the async read. The SM Warp Scoreboard immediately transitions CTA2 Warps 0..1 to active FP8/BF16 Tensor Core MMA execution at 4.8 TB/s HBM3e bandwidth.',
        focusEntityId: 'gpu-hbm3e-stacks',
        activeEntityIds: [
          'nvme-io-cq',
          'nvme-controller',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'gpu-dma-p2p-gds',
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
          'bus-gpu-hbm3e-to-gds',
          'bus-gpu-sm-to-hbm3e',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'gpu-dma-p2p-gds',
            kind: 'MappingTable',
            summary: 'BAR1 P2P DMA transfer committed and ordered by RO=0 NVMe CQE',
            mappingUpdates: [
              {
                entryId: 'gds-bar1-map-2',
                status: 'hit',
                meta: 'Committed in HBM3e Stk2 PC1 (RO=0 Fence Verified)',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-hbm3e-stacks',
            kind: 'CellMatrix',
            summary: '8-Hi HBM3e Stack 2 Pseudo-Channels populated with checkpoint tensor tiles',
            cellUpdates: [
              {
                cellId: 'hbm3e-pch-1-0',
                state: 'gds-p2p-rx',
                label: 'STK2 PC0',
                hex: 'TENS_0',
                tooltip: 'GDS P2P tensor tile 0 ready on 5120-bit CoWoS interposer',
                mutated: true,
              },
              {
                cellId: 'hbm3e-pch-1-1',
                state: 'gds-p2p-rx',
                label: 'STK2 PC1',
                hex: 'TENS_1',
                tooltip: 'GDS P2P tensor tile 1 committed at 128 GB/s PCIe 6.0 -> 4.8 TB/s HBM3e',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'gpu-sm-tensor-cores',
            kind: 'CellMatrix',
            summary: 'SM2 Warps 0..1 unblocked on scoreboard -> executing FP8 Tensor Core MMA',
            cellUpdates: [
              {
                cellId: 'gpu-sm-cta-1-0',
                state: 'tensor-mma',
                label: 'CTA2 W0',
                hex: 'HMMA',
                tooltip: 'TMA loaded tile to 256KB SMEM -> Tensor Core WGMMA active',
                mutated: true,
              },
              {
                cellId: 'gpu-sm-cta-1-1',
                state: 'tensor-mma',
                label: 'CTA2 W1',
                hex: 'HMMA',
                tooltip: 'TMA loaded tile to 256KB SMEM -> Tensor Core WGMMA active',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'nvme-io-cq',
            kind: 'RingBuffer',
            summary: 'CQ1 slot 4 posted (CID=06D5, P=1, Status=00h) after BAR1 writes drain',
            pointerUpdates: [{ pointerId: 'iocq-tail', index: 5 }],
            slotUpdates: [
              {
                index: 4,
                label: 'SQ1 CID=06D5',
                hex: '0x0000',
                state: 'completed',
                meta: 'P=1 GDS Read Complete',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        specOverlays: [
          {
            specName: 'OCP Datacenter NVMe SSD Specification, Version 2.8',
            sectionRef: 'Section 5 (PCI-15: RO=0 on CQE Ordering Fence)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'CQE RO=0 Producer-Consumer Fence',
                bits: 'Attr[1] = 0b',
                value: '0b',
                description:
                  'Guarantees all prior P2P MWr64 payload Flits push ahead of the CQE write across PCIe switches and GPU BAR1 queues.',
              },
            ],
            notes:
              'Prevents GPU kernels from reading partially written HBM3e tensor tiles upon CQE notification.',
            sourceCitation:
              'ocp-dssd-2.8 Sec. 5 (p. 212 PCI-15); book-hennessy-patterson-5e Ch. 4 Sec. 4.4 (pp. 299-304)',
          },
        ],
        sourceCitation:
          'ocp-dssd-2.8 Sec. 5 (p. 212); book-hennessy-patterson-5e Ch. 4 Sec. 4.4 (pp. 299-304)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 6.12, 7.7.11 & Appendix A.1 (pp. 751-758, 1085-1086, 1521); nvme-base-2.4 Sec. 4.3.2 (pp. 185-189); book-hennessy-patterson-5e Ch. 4 Sec. 4.4 (pp. 288-305)',
  },
  {
    id: 'flow-root-complex-iommu-ats-msix',
    title: 'Root Complex Deep Path: Host Bridge DDIO Snoop, IOMMU IOTLB & MSI-X Interrupt Remapping',
    domain: 'host-os-compute',
    summary:
      'Internal silicon traversal across the 6-engine PCIe 6.0 Root Complex tracing Type 1 Root Port ACS Source Validation, IOMMU IOTLB lookup, Host Bridge DDIO/TPH cache-way allocation into the shared LLC directory, and IRTE-verified MSI-X delivery.',
    triggerPaths: ['ddio-tph-llc-inject', 'non-allocating-dram-write'],
    parameters: [
      {
        id: 'tphSteeringHit',
        label: 'PCIe TPH Steering Tag Match',
        type: 'boolean',
        defaultValue: true,
      },
      {
        id: 'irteSpoofCheck',
        label: 'Inject Spoofed MSI-X BDF',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    steps: [
      {
        id: 'step-rc-rp-acs-source-check',
        title: 'Root Port Type 1 Bridge & ACS Source Validation Check',
        explanation:
          'An upstream PCIe 6.0 Posted MWr64 TLP (carrying 16B NVMe CQE or 4 KiB metadata with PASID 0x0012 and optional TPH Steering Tag) enters Root Port RP0. RP0 checks its Type 1 Bridge bus window [SEC_BUS=01h..SUB_BUS=08h] under ACS Source Validation (ACS_SV=1b) to confirm Requester BDF 03:00.0 belongs to this hierarchy before forwarding internally.',
        focusEntityId: 'rc-root-ports',
        activeEntityIds: [
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'host-root-complex',
          'rc-root-ports',
          'host-dma-engine',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-dma',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'rc-root-ports',
            kind: 'BitfieldStrip',
            summary: 'RP0 ACS Source Validation confirms BDF 03:00.0 is inside [SEC=01h..SUB=08h]',
            bitfieldUpdates: [
              { fieldId: 'rp-sec-bus', valueHex: '0x01', mutated: true },
              { fieldId: 'rp-sub-bus', valueHex: '0x08', mutated: true },
              { fieldId: 'rp-acs-tb-sv', valueHex: '0x3', valueBin: '11', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-dma-engine',
            kind: 'BitfieldStrip',
            summary: 'RC DMA Engine extracts Requester BDF 03:00.0 + 20-bit PASID 0x00012',
            bitfieldUpdates: [
              { fieldId: 'dma-pasid-val', valueHex: '0x00012', mutated: true },
            ],
          },
        ],
        branches: [
          {
            label: 'Proceed to IOMMU IOTLB',
            condition: 'ACS Source Validation passed',
            targetStepId: 'step-rc-iommu-iotlb-lookup',
          },
        ],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 6.12.1 & Table 7-118 (ACS Source Validation Enable)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'ACS Source Validation Enable (ACS + 06h Bit 0)',
                bits: '0',
                value: '1b',
                description:
                  'Validates the Bus Number in the Requester ID of Upstream Requests against Type 1 Secondary/Subordinate Bus Numbers.',
              },
            ],
            notes:
              'Prevents downstream endpoints from spoofing another bus BDF to bypass IOMMU or IRTE domains.',
            sourceCitation:
              'pcie-base-6.0 Sec. 7.7.11.3 Table 7-118 (p. 1086); book-pcie-tech Ch. 1 Fig. 1-12 (p. 28)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 7.7.11.3 (p. 1086); book-pcie-tech Ch. 1 Fig. 1-12 (p. 28)',
      },
      {
        id: 'step-rc-iommu-iotlb-lookup',
        title: 'IOMMU IOTLB Translates BDF + IOVA to 52-bit HPA',
        explanation:
          'The Root Port forwards the validated TLP across the 128 GB/s internal RC fabric to the IOMMU. The IOMMU probes its associative IOTLB using BDF 03:00.0 + IOVA 0xFFFF_1000, hits with Read/Write permissions, and outputs Host Physical Address HPA 0x0_8001_1000 toward the Host Bridge.',
        focusEntityId: 'host-iommu',
        activeEntityIds: [
          'rc-root-ports',
          'host-dma-engine',
          'host-iommu',
          'rc-host-bridge',
        ],
        activeLinkIds: [
          'bus-iommu-to-rc-root-ports',
          'bus-dma-to-iommu',
          'bus-rc-host-bridge-to-iommu',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'host-iommu',
            kind: 'MappingTable',
            summary: 'IOTLB Hit translates 03:00.0 IOVA 0xFFFF_1000 -> HPA 0x0_8001_1000 [IOCQ1]',
            mappingUpdates: [
              {
                entryId: 'iommu-iotlb-entry-1',
                status: 'hit',
                meta: 'SVT Pass -> RW Coherent HPA 0x80011000 [IOCQ1]',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'DDIO / TPH Direct LLC Inject',
            condition: 'triggerPath == ddio-tph-llc-inject',
            targetStepId: 'step-rc-hb-ddio-llc-alloc',
          },
          {
            label: 'Non-Allocating Bulk DDR5 Stream',
            condition: 'triggerPath == non-allocating-dram-write',
            targetStepId: 'step-rc-hb-snoop-dram-drain',
          },
        ],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 10.1 (IOMMU Translation Agent & IOTLB)',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'Context Entry & IOTLB Translation',
                description:
                  'Maps per-BDF IOVA page numbers to 52-bit HPA while enforcing domain read/write permissions.',
              },
            ],
            notes:
              'Single-cycle IOTLB hits keep internal Root Complex translation latency under a few nanoseconds.',
            sourceCitation: 'pcie-base-6.0 Sec. 10.1 (pp. 1469-1471)',
          },
        ],
        sourceCitation: 'pcie-base-6.0 Sec. 10.1 (pp. 1469-1471)',
      },
      {
        id: 'step-rc-hb-ddio-llc-alloc',
        title: 'Host Bridge DDIO & TPH Steering Inject Directly into CPU LLC Ways',
        explanation:
          'Observing PCIe TPH Processing Hint PH=10b (Device-Writes-Host-Reads-Soon) and Steering Tag ST=0x01, the Host Bridge issues an Allocating Write onto the 512 GB/s coherent mesh. The Shared LLC Directory invalidates any stale core copies and allocates the 64B CQE cache line directly into DDIO Way 0 (W0 DDIO)—completely avoiding a DDR5 DRAM write!',
        focusEntityId: 'host-cpu-cache-llc',
        activeEntityIds: ['host-iommu', 'rc-host-bridge', 'host-cpu-cache-llc', 'host-cpu-core'],
        activeLinkIds: [
          'bus-rc-host-bridge-to-iommu',
          'bus-llc-to-rc-host-bridge',
          'bus-cpu-core-to-llc',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'rc-host-bridge',
            kind: 'BitfieldStrip',
            summary: 'Host Bridge enables TPH ST Hit (0x7) & Directory Allocating Write (0x3)',
            bitfieldUpdates: [
              { fieldId: 'hb-ddio-tph-mode', valueHex: '0x7', valueBin: '111', mutated: true },
              { fieldId: 'hb-snoop-state', valueHex: '0x3', valueBin: '011', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-cpu-cache-llc',
            kind: 'CellMatrix',
            summary: '64B CQE injected directly into LLC DDIO Way 0; stale BUF0 invalidated via directory',
            cellUpdates: [
              {
                cellId: 'llc-dir-way-0-0',
                state: 'ddio-alloc',
                label: 'W0 DDIO',
                hex: 'CQE1',
                tooltip: 'Allocated directly into Core 1 LLC slice via DDIO + TPH ST=0x01 (zero DDR5 write)',
                mutated: true,
              },
              {
                cellId: 'llc-dir-way-1-0',
                state: 'invalid',
                label: 'W4 [I]',
                hex: 'BUF0',
                tooltip: 'Directory bit-vector targeted snoop invalidated stale core copy',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'RO=0 Fence & MSI-X Remap',
            condition: 'DDIO LLC line coherent',
            targetStepId: 'step-rc-ro0-fence-irte-check',
          },
        ],
        whenTriggerPaths: ['ddio-tph-llc-inject'],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 6.17.1-6.17.2 (TPH PH=10b DWHR & MSI-X Steering Tags)',
            requirementLevel: 'optional',
            fieldsOrRegisters: [
              {
                name: 'TPH PH[1:0]=10b & Steering Tag (MSI-X Vector Control[31:16])',
                bits: 'PH[1:0] + 16-bit ST',
                description:
                  'Directs the Root Complex Host Bridge to inject the inbound TLP cache line into the target CPU LLC slice.',
              },
            ],
            notes:
              'Restricting untagged DDIO allocation to 2 associative ways prevents large scans from evicting hot CPU code/data.',
            sourceCitation:
              'pcie-base-6.0 Sec. 6.17 Table 6-13 (pp. 778-780); book-hennessy-patterson-5e Ch. 5 Sec. 5.4 (pp. 378-382)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 6.17 (pp. 778-780); book-hennessy-patterson-5e Ch. 5 Sec. 5.4 (pp. 378-382)',
      },
      {
        id: 'step-rc-hb-snoop-dram-drain',
        title: 'Non-Allocating Bulk DMA Snoops LLC Directory & Writes DDR5-6400 IMC',
        explanation:
          'For large streaming reads exceeding DDIO way capacity (or non-temporal hints), the Host Bridge probes the LLC Coherency Directory to invalidate any stale cached copies (W10 [I]) without allocating in LLC, streaming 64B BL16 bursts directly to the 8-channel DDR5-6400 IMC with SECDED ECC generation.',
        focusEntityId: 'rc-host-bridge',
        activeEntityIds: [
          'rc-host-bridge',
          'host-cpu-cache-llc',
          'host-imc-ddr5',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-llc-to-rc-host-bridge',
          'bus-llc-to-imc-ddr5',
          'bus-imc-to-dram-ddr5',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'rc-host-bridge',
            kind: 'BitfieldStrip',
            summary: 'Host Bridge selects Non-Allocating Stream (0x1) + Directory Invalidate Probe (0x2)',
            bitfieldUpdates: [
              { fieldId: 'hb-ddio-tph-mode', valueHex: '0x1', valueBin: '001', mutated: true },
              { fieldId: 'hb-snoop-state', valueHex: '0x2', valueBin: '010', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-cpu-cache-llc',
            kind: 'CellMatrix',
            summary: 'LLC Directory invalidates W10 stale sharers while preserving hot CPU ways',
            cellUpdates: [
              {
                cellId: 'llc-dir-way-2-2',
                state: 'invalid',
                label: 'W10 [I]',
                hex: 'DMA2',
                tooltip: 'Invalidated by directory snoop; payload bypasses LLC straight to DDR5',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-imc-ddr5',
            kind: 'BitfieldStrip',
            summary: 'DDR5-6400 IMC schedules WR_BL16 (0x2) with clean 8-bit SECDED ECC syndrome',
            bitfieldUpdates: [
              { fieldId: 'imc-cmd-fsm', valueHex: '0x2', valueBin: '0010', mutated: true },
              { fieldId: 'imc-ecc-syndrome', valueHex: '0x00', mutated: true },
            ],
          },
          {
            targetEntityId: 'host-dram-memory',
            kind: 'CellMatrix',
            summary: 'Bulk DMA payload committed to DDR5 page DMA2 (0x104002)',
            cellUpdates: [
              {
                cellId: 'dram-page-2-2',
                state: 'payload',
                label: 'DMA2',
                hex: '0x104002',
                tooltip: 'Written via 8-channel DDR5-6400 IMC with SECDED ECC',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'RO=0 Fence & MSI-X Remap',
            condition: 'DDR5 write committed',
            targetStepId: 'step-rc-ro0-fence-irte-check',
          },
        ],
        whenTriggerPaths: ['non-allocating-dram-write'],
        specOverlays: [
          {
            specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
            sectionRef: 'Chapter 2 Sec. 2.3 & Sec. 2.6 (DMA Input Invalidation & DRAM ECC)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'Non-Allocating Coherent Write + DDR5 SECDED',
                description:
                  'Invalidates stale cache copies via directory lookup and writes full 64B cache blocks to DDR5 with SECDED ECC.',
              },
            ],
            notes:
              'Avoids LLC thrashing on multi-megabyte sequential NVMe scans.',
            sourceCitation:
              'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 & 2.6 (pp. 98-105, 142)',
          },
        ],
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 2 Sec. 2.3 & 2.6 (pp. 98-105, 142)',
      },
      {
        id: 'step-rc-ro0-fence-irte-check',
        title: 'Host Bridge Flushes Posted Buffers & IRTE Verifies 0xFEE0_xxxx MSI-X',
        explanation:
          'Next, the NVMe endpoint emits a 1-DW Posted MSI-X MWr TLP (RO=0, NS=0) targeting 0xFEE0_1000 (Handle 0x0001). Per PCIe Rule A2a, the Host Bridge drains all prior Posted DMA writes to global coherence before the RCEC / MSI-X Interrupt Remapping Unit looks up IRTE Handle 0x0001 and checks Requester BDF against SVT.',
        focusEntityId: 'rc-msix-router',
        activeEntityIds: [
          'pcie-msix-table',
          'pcie-transaction-layer',
          'pcie-data-link-layer',
          'pcie-phy-flit-64gt',
          'pcie-switch-domain',
          'rc-root-ports',
          'rc-msix-router',
          'host-iommu',
          'rc-host-bridge',
        ],
        activeLinkIds: [
          'bus-tl-to-msix',
          'bus-dll-to-tl',
          'bus-phy-to-dll',
          'bus-switch-to-phy',
          'bus-rc-ports-to-switch',
          'bus-rc-ports-to-msix-router',
          'bus-iommu-to-rc-root-ports',
          'bus-rc-host-bridge-to-iommu',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'rc-host-bridge',
            kind: 'BitfieldStrip',
            summary: 'RO0_FENCE (0x0F) confirms all prior Posted CQE/payload writes are globally visible',
            bitfieldUpdates: [
              { fieldId: 'hb-cpl-drain', valueHex: '0x0F', mutated: true },
            ],
          },
          {
            targetEntityId: 'rc-msix-router',
            kind: 'MappingTable',
            summary: 'MSI-X 0xFEE0_1000 intercepted and probed against IRTE Handle 0x0001',
            mappingUpdates: [
              {
                entryId: 'irte-entry-1',
                status: 'hit',
                meta: 'RO=0 Fence OK · Checking SVT BDF 03:00.0',
                mutated: true,
              },
            ],
          },
        ],
        branches: [
          {
            label: 'SVT Verified -> x2APIC Delivery',
            condition: 'irteSpoofCheck == false',
            targetStepId: 'step-rc-lapic-core-wakeup',
          },
          {
            label: 'Spoofed BDF -> IRTE Drop & RCEC Alert',
            condition: 'irteSpoofCheck == true',
            targetStepId: 'step-rc-irte-spoof-blocked',
          },
        ],
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 2.4.1 (Rule A2a) & Section 6.1.4.4 (MSI-X)',
            requirementLevel: 'mandatory',
            fieldsOrRegisters: [
              {
                name: 'MSI-X Posted Write to 0xFEE0_xxxx (RO=0, NS=0)',
                size: '1 DWORD',
                description:
                  'Pushes all prior Posted DMA writes to visibility before triggering IRTE interrupt translation.',
              },
            ],
            notes:
              'Guarantees the CPU ISR never wakes up before the 16B CQE Phase Tag flip is observable.',
            sourceCitation:
              'pcie-base-6.0 Sec. 2.4.1 (pp. 222-223), Sec. 6.1.4.4 (p. 664); ocp-dssd-2.8 Sec. 5 (p. 212 PCI-15)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 2.4.1 & 6.1.4.4 (pp. 222-223, 664); ocp-dssd-2.8 Sec. 5 (p. 212)',
      },
      {
        id: 'step-rc-irte-spoof-blocked',
        title: 'IRTE Drops Spoofed MSI-X Write & PCH Relays Fault to BMC via eSPI',
        explanation:
          'When a rogue or misconfigured function (BDF 09:00.0) attempts to spoof MSI-X Handle 0x0001 owned by NVMe BDF 03:00.0, IRTE Source-ID Verification fails! The MSI-X Router drops the forged interrupt, logs an interrupt-remapping/RCEC fault, and signals an out-of-band eSPI platform alert through the PCH Southbridge to the Host BMC.',
        focusEntityId: 'rc-msix-router',
        activeEntityIds: [
          'rc-msix-router',
          'rc-root-ports',
          'host-iommu',
          'rc-host-bridge',
          'rc-pch-southbridge',
          'host-bmc',
        ],
        activeLinkIds: [
          'bus-rc-ports-to-msix-router',
          'bus-iommu-to-rc-root-ports',
          'bus-rc-host-bridge-to-iommu',
          'bus-rc-bridge-to-pch',
          'bus-pch-to-bmc-espi',
        ],
        stateVisualPatches: [
          {
            targetEntityId: 'rc-msix-router',
            kind: 'MappingTable',
            summary: 'Spoofed BDF 09:00.0 != SVT 03:00.0 blocked; RCEC fault logged',
            mappingUpdates: [
              {
                entryId: 'irte-entry-4',
                targetValue: 'DROPPED (IRTE SID Fault)',
                status: 'invalidated',
                meta: 'Spoof BDF 09:00.0 Blocked -> RCEC Alert',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'rc-pch-southbridge',
            kind: 'BitfieldStrip',
            summary: 'PCH Southbridge signals eSPI OOB Alert# channel (0x3F) to Host BMC',
            bitfieldUpdates: [
              { fieldId: 'pch-espi-ch-sts', valueHex: '0x3F', mutated: true },
            ],
          },
        ],
        branches: [],
        whenParams: { irteSpoofCheck: true },
        specOverlays: [
          {
            specName: 'PCI Express Base Specification, Revision 6.0',
            sectionRef: 'Section 7.9.10 (RCEC ExtCap 0007h) & Interrupt Remapping Isolation',
            requirementLevel: 'conditional',
            fieldsOrRegisters: [
              {
                name: 'IRTE Source Validation Type (SVT) & SID',
                description:
                  'Compares Requester BDF of inbound 0xFEE0_xxxx writes against the authorized BDF recorded in the IRTE.',
              },
            ],
            notes:
              'Prevents cross-VM or cross-device denial-of-service via spoofed APIC interrupts.',
            sourceCitation:
              'pcie-base-6.0 Sec. 7.9.10 (pp. 1227-1229); book-pcie-tech Ch. 17 (pp. 799-801)',
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Sec. 7.9.10 (pp. 1227-1229); book-pcie-tech Ch. 17 (pp. 799-801)',
      },
      {
        id: 'step-rc-lapic-core-wakeup',
        title: 'x2APIC Wakes CPU Core 1 & ISR Harvests Hot CQE from LLC (Zero DRAM Miss)',
        explanation:
          'With SVT verified, the MSI-X Router sends x2APIC Vector 0x32 across the coherent mesh to CPU Core 1. Core 1 enters nvme_irq() and reads IOCQ1: when DDIO injected the CQE into Way 0, the directory transitions W0 to MESIF Forward/Shared and serves the 16B CQE in ~12 ns directly from on-die LLC with zero DDR5 DRAM read!',
        focusEntityId: 'host-cpu-core',
        activeEntityIds: ['rc-msix-router', 'host-cpu-core', 'host-cpu-cache-llc'],
        activeLinkIds: ['bus-msix-router-to-cpu-core', 'bus-cpu-core-to-llc'],
        stateVisualPatches: [
          {
            targetEntityId: 'host-cpu-cache-llc',
            kind: 'CellMatrix',
            summary: 'LLC Way 0 serves hot CQE1 to Core 1 ISR and transitions to MESIF Forward (F)',
            cellUpdates: [
              {
                cellId: 'llc-dir-way-0-0',
                state: 'forward-owned',
                label: 'W0 [F]',
                hex: 'CQE1',
                tooltip: 'Zero-DDR5-miss LLC hit on DDIO-injected CQE1 [Dir=0x0002]',
                mutated: true,
              },
            ],
          },
          {
            targetEntityId: 'host-cpu-core',
            kind: 'CellMatrix',
            summary: 'Core 1 x2APIC Vec 0x32 ISR hits CQE1 hot in coherent cache',
            cellUpdates: [
              {
                cellId: 'cpu-llc-line-0-2',
                state: 'shared',
                label: 'LLC1(HIT)',
                hex: 'CQE1',
                tooltip: 'Harvested 16B CQE1 (P=1) from DDIO-warmed LLC without DRAM stall',
                mutated: true,
              },
            ],
          },
        ],
        branches: [],
        whenParams: { irteSpoofCheck: false },
        specOverlays: [
          {
            specName: 'Computer Architecture: A Quantitative Approach, 5th Ed.',
            sectionRef: 'Chapter 5 Sec. 5.4 (Directory Coherence) & PCIe 6.0 Sec. 6.17 (TPH)',
            requirementLevel: 'informative',
            fieldsOrRegisters: [
              {
                name: 'DDIO LLC Hit + x2APIC Core Affinity',
                description:
                  'Aligning MSI-X IRTE target core with TPH Steering Tag LLC slice eliminates off-chip DRAM latency on completion.',
              },
            ],
            notes:
              'Shaves ~70-90 ns of DDR5 access latency off every interrupt-driven NVMe I/O completion.',
            sourceCitation:
              'book-hennessy-patterson-5e Ch. 5 Sec. 5.4 (pp. 378-384); pcie-base-6.0 Sec. 6.17.2 (p. 779)',
          },
        ],
        sourceCitation:
          'book-hennessy-patterson-5e Ch. 5 Sec. 5.4 (pp. 378-384); pcie-base-6.0 Sec. 6.17.2 (p. 779)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 2.4.1, 6.1.4.4, 6.12, 6.17, 7.7.11, 7.9.10 & 10.1 (pp. 222-223, 664, 751-758, 778-780, 1083-1086, 1227-1229, 1469-1474); book-hennessy-patterson-5e Ch. 2 Sec. 2.3 & Ch. 5 Sec. 5.4 (pp. 98-105, 378-385); book-pcie-tech Ch. 1, 2 & 17 (pp. 28, 106-111, 799-801)',
  },
];
