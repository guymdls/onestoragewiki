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
        activeEntityIds: ['host-user-app', 'host-os-kernel'],
        activeLinkIds: [],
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
          'pcie-transaction-layer',
          'nvme-bar0-registers',
          'nvme-io-sq',
        ],
        activeLinkIds: [
          'bus-nvme-drv-to-rc',
          'bus-rc-to-pcie-switch',
          'bus-pcie-tl-to-bar0',
          'bus-bar0-to-ctrl',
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
          'nvme-controller',
          'nvme-io-sq',
          'nvme-prp-sgl-dma',
          'pcie-transaction-layer',
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
        ],
        activeLinkIds: [
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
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
          'nvme-controller',
          'nvme-io-cq',
          'nvme-io-sq',
          'host-dram-memory',
        ],
        activeLinkIds: ['bus-ctrl-to-iocq'],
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
          'host-dma-engine',
          'host-cpu-core',
          'host-nvme-driver',
        ],
        activeLinkIds: [
          'bus-iocq-to-coalescing',
          'bus-coalescing-to-msix',
          'bus-tl-to-msix',
          'bus-dma-to-cpu-irq',
          'bus-nvme-drv-to-rc',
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
          'host-nvme-driver',
          'host-dram-memory',
          'nvme-io-cq',
          'nvme-msix-coalescing',
        ],
        activeLinkIds: ['bus-nvme-drv-to-dram', 'bus-nvme-drv-to-rc'],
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
        activeLinkIds: ['bus-blkmq-to-nvme-drv'],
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
          'pcie-switch-domain',
          'host-root-complex',
          'host-dma-engine',
          'host-iommu',
        ],
        activeLinkIds: [
          'bus-prp-dma-to-pcie-tl',
          'bus-rc-to-pcie-switch',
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
        activeEntityIds: ['host-iommu', 'host-dma-engine', 'pcie-switch-domain', 'host-dram-memory'],
        activeLinkIds: ['bus-dma-to-iommu', 'bus-iommu-to-dram', 'bus-rc-to-pcie-switch'],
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
          'host-dma-engine',
          'host-iommu',
          'host-dram-memory',
        ],
        activeLinkIds: ['bus-prp-dma-to-pcie-tl', 'bus-dma-to-iommu', 'bus-iommu-to-dram'],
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
        activeEntityIds: ['pcie-switch-domain', 'host-dma-engine', 'host-iommu'],
        activeLinkIds: ['bus-rc-to-pcie-switch', 'bus-dma-to-iommu'],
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
          'host-dma-engine',
          'host-iommu',
          'host-cpu-core',
        ],
        activeLinkIds: ['bus-tl-to-msix', 'bus-dma-to-iommu', 'bus-dma-to-cpu-irq'],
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
        activeEntityIds: ['host-nvme-driver', 'host-cpu-core', 'host-mmu-tlb'],
        activeLinkIds: ['bus-cpu-to-tlb'],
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
        activeEntityIds: ['host-nvme-driver', 'host-cpu-core', 'host-dram-memory'],
        activeLinkIds: ['bus-nvme-drv-to-dram', 'bus-tlb-to-dram'],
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
          'host-nvme-driver',
          'host-mmu-tlb',
          'host-root-complex',
          'pcie-transaction-layer',
          'nvme-bar0-registers',
        ],
        activeLinkIds: ['bus-nvme-drv-to-rc', 'bus-pcie-tl-to-bar0'],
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
          'nvme-controller',
          'nvme-io-sq',
          'host-dma-engine',
          'host-iommu',
          'host-cpu-core',
          'host-dram-memory',
        ],
        activeLinkIds: ['bus-ctrl-to-iosq', 'bus-dma-to-iommu', 'bus-iommu-to-dram'],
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
          'pcie-switch-domain',
          'host-root-complex',
        ],
        activeLinkIds: ['bus-prp-dma-to-pcie-tl', 'bus-rc-to-pcie-switch'],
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
        activeEntityIds: ['nvme-prp-sgl-dma', 'pcie-transaction-layer', 'pcie-switch-domain'],
        activeLinkIds: ['bus-prp-dma-to-pcie-tl', 'bus-rc-to-pcie-switch'],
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
        activeEntityIds: ['host-dma-engine', 'host-iommu', 'host-cpu-core', 'host-dram-memory'],
        activeLinkIds: ['bus-dma-to-iommu', 'bus-iommu-to-dram'],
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
          'pcie-transaction-layer',
          'host-dma-engine',
          'host-cpu-core',
          'host-dram-memory',
        ],
        activeLinkIds: ['bus-prp-dma-to-pcie-tl', 'bus-iommu-to-dram'],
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
          'pcie-transaction-layer',
          'pcie-msix-table',
          'host-dma-engine',
          'host-cpu-core',
        ],
        activeLinkIds: ['bus-ctrl-to-iocq', 'bus-tl-to-msix', 'bus-dma-to-cpu-irq'],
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
];
