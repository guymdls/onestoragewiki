import type { BusLink } from '../../schema/atlas';

export const buses: BusLink[] = [
  {
    id: 'bus-baremetal-to-user-app',
    fromEntityId: 'virt-bare-metal-tenant',
    toEntityId: 'host-user-app',
    plane: 'control-admin',
    label: 'Bare-Metal Direct Execution Context (Zero Hypervisor)',
    protocolLayers: ['Native Ring-3 Process', 'Direct Host Syscalls / io_uring', 'Full Physical Hardware'],
    interconnectType: 'Bare-Metal Native Execution Context',
    bandwidth: 'Native CPU / Memory Speed',
    lanesOrWidth: '1-Stage Host VA -> PA',
    medium: 'software-ipc',
    summary:
      'Runs bare-metal workloads directly above the host OS kernel without VM-exits, EPT page walks, or hypervisor I/O proxies.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.2 & Sec. 11.6 Table 11.7 (Bare Metal vs Virtualization)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Direct Native Execution Baseline',
            description:
              'Eliminates guest kernel overhead and VM-exit penalties for single-tenant datacenter hosts.',
          },
        ],
        notes:
          'Baseline reference for comparing VM and container I/O latency.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2 (pp. 587-595), Sec. 11.6 Table 11.7 (pp. 634-635)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2 & 11.6 (pp. 587-595, 634-635)',
  },
  {
    id: 'bus-baremetal-to-spdk',
    fromEntityId: 'virt-bare-metal-tenant',
    toEntityId: 'host-app-spdk-userspace',
    plane: 'control-admin',
    label: 'Bare-Metal Exclusive Reactor Core Pinning -> SPDK',
    protocolLayers: ['Dedicated CPU Core Affinity', 'vfio-pci Exclusive NVMe PF', 'Polled-Mode Reactor'],
    interconnectType: 'Bare-Metal Dedicated Core Binding',
    bandwidth: '10M+ IOPS Polled',
    lanesOrWidth: 'Isolated Pinned Cores',
    medium: 'software-ipc',
    summary:
      'Grants SPDK polled-mode user-space NVMe reactors dedicated bare-metal CPU cores and exclusive NVMe Physical Function ownership via VFIO.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 3 Sec. 3.2.1 (Kernel Bypass) & Chapter 5 Sec. 5.2.4 & 5.2.7 (Polling & CPU Binding)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Pinned Polled-Mode Core Isolation',
            description:
              'Avoids OS scheduler preemption and interrupt jitter on dedicated user-space I/O polling threads.',
          },
        ],
        notes:
          'Combines bare-metal core exclusivity with Ring-3 VFIO kernel bypass for lowest tail latency.',
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 5 Sec. 5.2.4 & 5.2.7 (pp. 177, 181-182); SPDK NVMe Driver Documentation',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 5 Sec. 5.2.4 & 5.2.7 (pp. 177, 181-182); SPDK NVMe Driver Documentation',
  },
  {
    id: 'bus-user-app-to-container',
    fromEntityId: 'host-user-app',
    toEntityId: 'virt-container-runtime',
    plane: 'control-admin',
    label: 'Containerized Application Process Execution (OCI)',
    protocolLayers: ['OCI Container Process', 'Shared Host Linux ABI', 'Namespaces + cgroup v2'],
    interconnectType: 'OCI Container Execution Context',
    bandwidth: 'Native Host Syscall Rate',
    lanesOrWidth: 'Shared Host Kernel ABI',
    medium: 'software-ipc',
    summary:
      'Executes user-space applications inside an OCI container boundary sharing the host Linux kernel while scoped by namespaces and cgroup v2 limits.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.3 (OS Virtualization)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Shared-Kernel Container Process Execution',
            description:
              'Containerized processes issue standard Linux syscalls directly to the shared host kernel without hypervisor mediation.',
          },
        ],
        notes:
          'Provides millisecond startup and shared Page Cache across co-located containers.',
        sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.3 (pp. 605-607)',
      },
    ],
    sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.3 (pp. 605-607)',
  },
  {
    id: 'bus-guest-kernel-to-virtio-blk',
    fromEntityId: 'virt-guest-kernel',
    toEntityId: 'virt-guest-virtio-blk-driver',
    plane: 'in-band-data',
    label: 'Guest blk-mq Request -> virtio-blk Paravirt Driver',
    protocolLayers: ['Guest struct bio / blk-mq', 'VIRTIO 1.2 virtio_blk_outhdr', 'Guest GPA Scatterlist'],
    interconnectType: 'Guest Kernel blk-mq -> virtio-blk IPC',
    bandwidth: 'Multi-Queue Paravirt Ring',
    lanesOrWidth: 'requestq0..N Descriptor Chains',
    medium: 'software-ipc',
    summary:
      'Guest kernel blk-mq dispatches tagged block requests to the guest virtio-blk driver to build VIRTIO 1.2 header/data/status descriptor chains.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'OASIS VIRTIO Version 1.2 Sec. 5.2 (Block Device Request Queues)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'virtio-blk Request Queue Dispatch',
            description:
              'Packages sector offset, request type, guest GPA data segments, and status byte into a Split Virtqueue descriptor chain.',
          },
        ],
        notes:
          'Supports multi-queue virtio-blk aligned to guest vCPUs.',
        sourceCitation:
          'OASIS VIRTIO Version 1.2 Specification, Sec. 5.2; book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489), Ch. 11 Sec. 11.2.2 (pp. 593-594)',
      },
    ],
    sourceCitation:
      'OASIS VIRTIO Version 1.2 Specification, Sec. 5.2; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 593-594)',
  },
  {
    id: 'bus-virtio-blk-to-vhost',
    fromEntityId: 'virt-guest-virtio-blk-driver',
    toEntityId: 'virt-vhost-backend',
    plane: 'in-band-data',
    label: 'VIRTIO 1.2 Split Virtqueue Shared-Memory Ring (Avail <-> Used)',
    protocolLayers: ['Descriptor Table (Guest GPA)', 'Available Ring (Guest->Host)', 'Used Ring (Host->Guest)'],
    interconnectType: 'VIRTIO 1.2 Shared-Memory Virtqueue',
    bandwidth: 'Zero-Copy Shared RAM Ring',
    lanesOrWidth: 'Desc / Avail / Used Rings',
    medium: 'software-ipc',
    summary:
      'Zero-copy shared-memory Split Virtqueue ring connecting guest virtio-blk to the host vhost/vhost-user backend across mapped guest RAM.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'OASIS VIRTIO Version 1.2 Sec. 2.7 (Split Virtqueues) & vhost-user Shared Memory',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Available Ring idx & Used Ring idx',
            description:
              'Guest advances Available Ring idx to expose request chains; vhost backend consumes descriptors and returns status in Used Ring.',
          },
        ],
        notes:
          'Coalesced shared-memory buffers avoid data copies between guest RAM and host vhost workers.',
        sourceCitation:
          'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 593-594)',
      },
    ],
    sourceCitation:
      'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 593-594)',
  },
  {
    id: 'bus-virtio-blk-to-kvm-exit',
    fromEntityId: 'virt-guest-virtio-blk-driver',
    toEntityId: 'virt-kvm-hypervisor',
    plane: 'control-admin',
    label: 'Virtqueue Notify Doorbell Kick -> KVM VM-Exit (ioeventfd)',
    protocolLayers: ['Guest MMIO Notify Write', 'EPT Misconfig VM-Exit', 'KVM In-Kernel ioeventfd'],
    interconnectType: 'KVM VM-Exit ioeventfd Kick',
    bandwidth: 'Lightweight Kernel VM-Exit',
    lanesOrWidth: 'Single MMIO Doorbell Kick',
    medium: 'software-ipc',
    summary:
      'Guest virtio-blk kicks its notify MMIO register, triggering a fast in-kernel KVM VM-exit that signals ioeventfd directly to wake vhost without exiting to QEMU.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.2.2 (Guest Exits, Fig. 11.6)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'In-Kernel Guest Exit Handling',
            description:
              'Handling the virtqueue kick inside the host KVM module via ioeventfd avoids expensive transitions to user-space QEMU.',
          },
        ],
        notes:
          'Observable on the host via the kvm:kvm_exit tracepoint.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.2 Fig. 11.6 (pp. 590-592), Sec. 11.2.4 (p. 603)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2.2 Fig. 11.6 (pp. 590-592), Sec. 11.2.4 (p. 603)',
  },
  {
    id: 'bus-kvm-to-qemu-vmm',
    fromEntityId: 'virt-kvm-hypervisor',
    toEntityId: 'virt-qemu-vmm',
    plane: 'control-admin',
    label: 'KVM <-> QEMU VMM Control Plane (/dev/kvm ioctl & Fallback Exit)',
    protocolLayers: ['/dev/kvm ioctl(KVM_RUN)', 'PCIe Config / Emulated Exit', 'Guest Memory Slot Setup'],
    interconnectType: 'Linux /dev/kvm Control ioctl IPC',
    bandwidth: 'Control Plane / Slow-Path Exit',
    lanesOrWidth: 'Per-vCPU ioctl Context',
    medium: 'software-ipc',
    summary:
      'Connects KVM kernel vCPU threads with the QEMU user-space VMM for VM creation, guest RAM slot registration, PCIe config space emulation, and non-offloaded I/O exits.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.2.1-11.2.2 (KVM + QEMU Config B, Fig. 11.5-11.6)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'User-Space VMM Exit Path',
            description:
              'Exits requiring QEMU user-space handling cross the kernel-to-user boundary, incurring higher latency than in-kernel KVM exits.',
          },
        ],
        notes:
          'Modern cloud deployments keep storage hot paths off this user-space exit path via vhost or SR-IOV.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 Fig. 11.5-11.6 (pp. 587-592)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 587-592)',
  },
  {
    id: 'bus-qemu-to-vhost',
    fromEntityId: 'virt-qemu-vmm',
    toEntityId: 'virt-vhost-backend',
    plane: 'control-admin',
    label: 'QEMU vhost / vhost-user Control Socket & Guest RAM mmap',
    protocolLayers: ['vhost ioctl / vhost-user UNIX Socket', 'Guest RAM fd Sharing', 'ioeventfd / irqfd Wire-Up'],
    interconnectType: 'vhost / vhost-user Control IPC',
    bandwidth: 'Control-Plane Negotiation',
    lanesOrWidth: 'Shared Memory Table + fds',
    medium: 'software-ipc',
    summary:
      'QEMU negotiates VIRTIO features, passes guest RAM file descriptors for zero-copy mmap, and binds KVM ioeventfd/irqfd channels to the vhost or vhost-user backend.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'OASIS VIRTIO 1.2 & vhost-user Control Protocol',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Memory Region & Virtqueue Ring Handshake',
            description:
              'Transfers guest memory mapping fds and ring base GPAs over a UNIX domain socket (vhost-user) or ioctl (vhost) so QEMU exits the data path.',
          },
        ],
        notes:
          'Enables external storage daemons (SPDK / qemu-storage-daemon) to drive guest virtio-blk rings directly.',
        sourceCitation:
          'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7 & Sec. 5.2; book-systems-perf-2e Ch. 11 Sec. 11.2.1 (pp. 588-589)',
      },
    ],
    sourceCitation:
      'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7 & Sec. 5.2; book-systems-perf-2e Ch. 11 Sec. 11.2.1 (pp. 588-589)',
  },
  {
    id: 'bus-qemu-to-vfio',
    fromEntityId: 'virt-qemu-vmm',
    toEntityId: 'host-kernel-vfio',
    plane: 'control-admin',
    label: 'QEMU VFIO Group Bind, Guest RAM DMA Map & BAR Setup',
    protocolLayers: ['/dev/vfio/vfio or /dev/iommu', 'VFIO_GROUP_SET_CONTAINER', 'VFIO_IOMMU_MAP_DMA'],
    interconnectType: 'Linux VFIO Passthrough Control IPC',
    bandwidth: 'Control-Plane Provisioning',
    lanesOrWidth: 'Guest RAM -> Stage-2 Map',
    medium: 'software-ipc',
    summary:
      'QEMU opens VFIO IOMMU group descriptors for SR-IOV NVMe/GPU VFs or 1:1 GPUs, maps all guest GPA RAM slots into Stage-2 IOMMU tables, and maps VF BARs directly into guest EPT.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'VFIO Driver API (vfio.rst) & iommufd',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'VFIO_GROUP_SET_CONTAINER & VFIO_IOMMU_MAP_DMA',
            description:
              'Pins guest memory pages and configures hardware IOMMU mappings and VF BAR mmap regions for zero-VMM device assignment.',
          },
        ],
        notes:
          'Used identically for NVMe SR-IOV VFs, 1:1 NVIDIA GPUs, and AMD MxGPU SR-IOV VFs.',
        sourceCitation:
          'Linux Kernel Documentation, "VFIO - Virtual Function I/O" (docs.kernel.org/driver-api/vfio.html); AMD Instinct Virtualization Documentation',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "VFIO - Virtual Function I/O" (docs.kernel.org/driver-api/vfio.html)',
  },
  {
    id: 'bus-vhost-to-blkmq',
    fromEntityId: 'virt-vhost-backend',
    toEntityId: 'host-blk-mq',
    plane: 'in-band-data',
    label: 'vhost Backend -> Host blk-mq Block I/O Submission',
    protocolLayers: ['Translated Host VA/Pages', 'Host struct bio / io_uring', 'Host blk-mq Multi-Queue'],
    interconnectType: 'Host Kernel Block Submission IPC',
    bandwidth: 'Multi-Queue Host Block I/O',
    lanesOrWidth: 'Zero-Copy Host bio Vector',
    medium: 'software-ipc',
    summary:
      'After translating guest GPA descriptor buffers to host memory, the vhost backend submits read/write/flush requests directly into the host Linux blk-mq block layer.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 9 Sec. 9.4.3 (blk-mq) & Chapter 11 Sec. 11.2.2 (Virtualization I/O)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Host blk-mq Dispatch for Paravirt Guest I/O',
            description:
              'Preserves host-side block visibility (iostat(1), blk-mq schedulers, and storage tiering) while servicing guest virtio-blk requests.',
          },
        ],
        notes:
          'Unlike SR-IOV VF passthrough, vhost-to-blk-mq I/O remains observable to host storage tools.',
        sourceCitation:
          'book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489), Ch. 11 Sec. 11.2.2 & 11.2.4 (pp. 593-598)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489), Ch. 11 Sec. 11.2.2 & 11.2.4 (pp. 593-598)',
  },
  {
    id: 'bus-vhost-to-kvm-irqfd',
    fromEntityId: 'virt-vhost-backend',
    toEntityId: 'virt-kvm-hypervisor',
    plane: 'control-admin',
    label: 'vhost Completion -> KVM irqfd Virtual Interrupt Trigger',
    protocolLayers: ['Used Ring idx Advance', 'Linux eventfd / KVM irqfd', 'Guest Virtual MSI-X Trigger'],
    interconnectType: 'KVM irqfd Completion Signal',
    bandwidth: 'In-Kernel Interrupt Injection',
    lanesOrWidth: 'Per-Virtqueue irqfd',
    medium: 'software-ipc',
    summary:
      'Once host NVMe completes the I/O and vhost writes the VIRTIO Used Ring status, vhost signals KVM irqfd to inject a virtual MSI-X completion interrupt into the guest VM.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'OASIS VIRTIO 1.2 Used Ring Notification & KVM irqfd',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Used Ring Commit + KVM irqfd Signal',
            description:
              'Signals guest virtio-blk completion without waking QEMU user space.',
          },
        ],
        notes:
          'Pairs with virtqueue event suppression to coalesce guest interrupts under heavy IOPS.',
        sourceCitation:
          'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 592-594)',
      },
    ],
    sourceCitation:
      'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 592-594)',
  },
  {
    id: 'bus-kvm-to-guest-kernel',
    fromEntityId: 'virt-kvm-hypervisor',
    toEntityId: 'virt-guest-kernel',
    plane: 'control-admin',
    label: 'VM-Entry & Virtual / Posted Interrupt Injection to Guest vCPU',
    protocolLayers: ['VMRESUME / VMRUN Entry', 'Virtual APIC / Posted IRQ PID', 'Guest Kernel ISR Wake'],
    interconnectType: 'KVM vCPU Virtual Interrupt Injection',
    bandwidth: 'Hardware-Assisted vIRQ',
    lanesOrWidth: 'Per-vCPU vAPIC Vector',
    medium: 'software-ipc',
    summary:
      'Resumes guest vCPU execution and delivers virtual interrupts (from vhost irqfd) or hardware Posted Interrupts (from assigned SR-IOV VFs) into the guest kernel ISR.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.2.2 (Interrupt Virtualization) & OSTEP Appendix B Sec. B.3',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Virtual / Posted Interrupt Delivery',
            description:
              'Injects device completion vectors into the guest OS interrupt descriptor table so guest drivers reap virtio Used Rings or NVMe VF CQEs.',
          },
        ],
        notes:
          'With APICv/AVIC Posted Interrupts, SR-IOV VF MSI-X arrives in the guest vCPU without triggering a host VM-exit.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 592-594); book-ostep Appendix B Sec. B.3 (pp. 3-5); Linux Kernel Documentation, "KVM APICv"',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 592-594); Linux Kernel Documentation, "KVM APICv"',
  },
  {
    id: 'bus-kvm-to-vmx-ept',
    fromEntityId: 'virt-kvm-hypervisor',
    toEntityId: 'host-cpu-vmx-ept',
    plane: 'control-admin',
    label: 'KVM <-> CPU VMX/SVM Root Control & EPT/NPT Table Sync',
    protocolLayers: ['VMCS / VMCB Control Fields', 'VMLAUNCH / VMRESUME / VM-Exit', 'EPTP / nCR3 2D Page Tables'],
    interconnectType: 'Hardware VMX / EPT Control Interface',
    bandwidth: 'Hardware Silicon Transition',
    lanesOrWidth: 'VMCS + 4-Level EPT/NPT',
    medium: 'on-die-crossbar',
    summary:
      'KVM programs CPU VMCS/VMCB controls and EPT/NPT GPA->HPA tables (including direct VF BAR0 EPT entries), launches vCPUs into Non-Root mode, and dispatches hardware VM-exits.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.2.2 (CPU Guest Exits & EPT/NPT Memory Mapping)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'VMX Exit Controls & EPT/NPT Pointer',
            description:
              'Configures which guest events exit to KVM and maps guest physical RAM and passthrough BAR apertures into Host Physical Addresses.',
          },
        ],
        notes:
          'Direct EPT mapping of VF BAR0 lets guest NVMe VF drivers ring hardware doorbells with zero VM-exits.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 589-593); book-ostep Appendix B Sec. B.3-B.4 (pp. 3-9)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 589-593); book-ostep Appendix B Sec. B.3-B.4 (pp. 3-9)',
  },
  {
    id: 'bus-guest-kernel-to-nvme-vf',
    fromEntityId: 'virt-guest-kernel',
    toEntityId: 'virt-guest-nvme-vf-driver',
    plane: 'in-band-data',
    label: 'Guest blk-mq Request -> Native Guest NVMe VF Driver',
    protocolLayers: ['Guest struct bio / blk-mq', 'Guest nvme.ko SQE Builder', 'Guest GPA PRP/SGL List'],
    interconnectType: 'Guest Kernel blk-mq -> nvme.ko IPC',
    bandwidth: 'Per-vCPU Multi-Queue',
    lanesOrWidth: '1:1 Guest hctx <-> VF SQ',
    medium: 'software-ipc',
    summary:
      'Guest kernel blk-mq dispatches block I/O directly to the unmodified guest NVMe driver controlling an assigned SR-IOV Virtual Function.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 8.2.7.4 (SR-IOV VF Compliant NVMe Controller)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Standard NVMe Driver Stack Inside Guest',
            description:
              'Each SR-IOV VF exposes a full NVMe Secondary Controller interface requiring no paravirtualized guest driver modifications.',
          },
        ],
        notes:
          'Guest driver constructs standard 64B SQEs with GPA data pointers.',
        sourceCitation:
          'nvme-base-2.4 Sec. 8.2.7.4; book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489), Ch. 11 Sec. 11.2.2 (p. 594)',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 8.2.7.4; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 594)',
  },
  {
    id: 'bus-guest-nvme-vf-to-vfio',
    fromEntityId: 'virt-guest-nvme-vf-driver',
    toEntityId: 'host-kernel-vfio',
    plane: 'in-band-data',
    label: 'Direct VF BAR0 MMIO Doorbell & VFIO IOMMU Domain Binding',
    protocolLayers: ['EPT-Mapped VF BAR0 Doorbell', 'VFIO Stage-2 GPA Domain', 'Zero-VMM Data Path'],
    interconnectType: 'VFIO Direct-Assigned VF Aperture',
    bandwidth: 'Zero-Exit Posted MMIO',
    lanesOrWidth: 'Direct VF BAR0 +1000h',
    medium: 'software-ipc',
    summary:
      'Through VFIO BAR0 mmap and Stage-2 IOMMU mappings, the guest NVMe VF driver rings its VF Submission Queue doorbell directly without trapping into KVM or QEMU.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'VFIO Driver API (vfio.rst) & NVMe SR-IOV VF Direct Assignment',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Direct-Mapped VF BAR0 + Stage-2 GPA Isolation',
            description:
              'VFIO exposes the VF BAR0 MMIO page straight into guest EPT while isolating all VF DMA via the hardware IOMMU.',
          },
        ],
        notes:
          'Completely removes host blk-mq, vhost, and QEMU from the VM storage data path.',
        sourceCitation:
          'Linux Kernel Documentation, "VFIO - Virtual Function I/O"; nvme-base-2.4 Sec. 8.2.7.4; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 594)',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "VFIO - Virtual Function I/O"; nvme-base-2.4 Sec. 8.2.7.4',
  },
  {
    id: 'bus-vfio-to-sriov-vf',
    fromEntityId: 'host-kernel-vfio',
    toEntityId: 'pcie-sriov-vf-array',
    plane: 'control-admin',
    label: 'VFIO PCIe SR-IOV VF Binding, VF BARs & VF FLR Lifecycle',
    protocolLayers: ['vfio-pci Driver Bind', 'PCIe SR-IOV VF BAR0 / VF BAR2', 'VF Function Level Reset (FLR)'],
    interconnectType: 'PCIe 6.0 SR-IOV VF Control & FLR',
    bandwidth: 'VF Control & <=100ms FLR',
    lanesOrWidth: 'ARI RID VF1..VF64',
    medium: 'serdes-lanes',
    summary:
      'Binds individual PCIe SR-IOV Virtual Functions to vfio-pci IOMMU groups, exposes strided VF BAR0/VF BAR2 regions, and executes mandatory VF Function Level Reset on VM attach/detach.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.6.2 (FLR), Section 7.5.1.2 (VF BARs) & Section 9.3.3 (SR-IOV)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'VF Bus Master Enable, VF BAR0..5 & Mandatory VF FLR',
            description:
              'Enables per-VF DMA/MSI-X independently and scrubs tenant device state via <=100 ms Function Level Reset between VM assignments.',
          },
        ],
        notes:
          'Mandatory FLR prevents data or state leakage when reassigning a VF from one tenant VM to another.',
        sourceCitation:
          'pcie-base-6.0 Sec. 6.6.2, Sec. 7.5.1.1-7.5.1.2, Sec. 7.5.3.4, Sec. 9.3.3 (pp. 1452-1462); nvme-base-2.4 Sec. 8.2.7.3-8.2.7.4',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 6.6.2, 7.5.1 & 9.3.3; nvme-base-2.4 Sec. 8.2.7.3-8.2.7.4',
  },
  {
    id: 'bus-irq-kernel-to-kvm-posted',
    fromEntityId: 'host-kernel-irq-msix',
    toEntityId: 'virt-kvm-hypervisor',
    plane: 'control-admin',
    label: 'irq_set_vcpu_affinity() -> KVM APICv/AVIC Posted Interrupts',
    protocolLayers: ['Linux Generic IRQ Subsystem', 'irq_set_vcpu_affinity()', 'Posted Interrupt Descriptor (PID)'],
    interconnectType: 'KVM APICv / AVIC Posted IRQ Pipe',
    bandwidth: 'Zero VM-Exit Direct vIRQ',
    lanesOrWidth: 'IRTE -> vCPU PID Vector',
    medium: 'software-ipc',
    summary:
      'Coordinates Linux IRQ affinity changes with KVM and the IOMMU IRTE so VFIO-assigned NVMe/GPU VF MSI-X interrupts post directly into running vCPUs without host VM-exits.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'SMP IRQ Affinity & KVM APICv / AVIC Posted Interrupts',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'irq_set_vcpu_affinity() -> Posted Interrupt Descriptor',
            description:
              'Keeps hardware IOMMU Interrupt Remapping synchronized as vCPUs migrate across physical cores.',
          },
        ],
        notes:
          'Delivers bare-metal completion interrupt latency for SR-IOV NVMe and GPU Virtual Functions.',
        sourceCitation:
          'Linux Kernel Documentation, "SMP IRQ Affinity & KVM APICv/AVIC Posted Interrupts" (docs.kernel.org)',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "SMP IRQ Affinity & KVM APICv/AVIC Posted Interrupts" (docs.kernel.org)',
  },
  {
    id: 'bus-container-to-namespaces',
    fromEntityId: 'virt-container-runtime',
    toEntityId: 'virt-linux-namespaces',
    plane: 'control-admin',
    label: 'OCI Runtime clone(2) / unshare(2) Namespace Isolation',
    protocolLayers: ['clone(2) / unshare(2)', 'struct nsproxy Binding', 'pid / mnt / net / user / cgroup'],
    interconnectType: 'Linux Namespace Control IPC',
    bandwidth: 'Millisecond Container Setup',
    lanesOrWidth: '8 Kernel Namespace Filters',
    medium: 'software-ipc',
    summary:
      'Container runtime creates and binds Linux Namespaces (mnt, pid, net, ipc, uts, user, cgroup, time) to isolate container visibility atop the shared host kernel.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.3.1 (Namespaces, Table 11.1)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'struct nsproxy Per-Container View',
            description:
              'Filters process trees, mount tables, network stacks, and UIDs without duplicating kernel instances.',
          },
        ],
        notes:
          'Inspectable from the host via lsns(8) and /proc/PID/ns.',
        sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.3.1 Table 11.1 (pp. 608-609)',
      },
    ],
    sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.3.1 Table 11.1 (pp. 608-609)',
  },
  {
    id: 'bus-namespaces-to-vfs',
    fromEntityId: 'virt-linux-namespaces',
    toEntityId: 'host-vfs-page-cache',
    plane: 'in-band-data',
    label: 'Container mnt Namespace / OverlayFS -> Shared Host VFS & Page Cache',
    protocolLayers: ['mnt Namespace Root', 'OverlayFS (ovl_write_iter)', 'Shared Host VFS & Page Cache'],
    interconnectType: 'OverlayFS / Shared VFS IPC',
    bandwidth: 'Shared Host Page Cache BW',
    lanesOrWidth: '4 KiB Shared Page Frames',
    medium: 'software-ipc',
    summary:
      'Routes container file reads/writes through the container mnt namespace and OverlayFS union layers directly into the shared host VFS and unified Page Cache.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 3 Sec. 3.3 (p. 117) & Chapter 11 Sec. 11.3.2 (OverlayFS Memory & I/O Overhead)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'OverlayFS Shared Page Cache & ovl_write_iter()',
            description:
              'Co-located containers share clean Page Cache frames for common base-image files while writes pass through OverlayFS onto the backing filesystem.',
          },
        ],
        notes:
          'Avoids the double Page Cache memory footprint inherent to hardware VMs.',
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.3 (p. 117), Ch. 11 Sec. 11.3.2 (pp. 611-612)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 3 Sec. 3.3 (p. 117), Ch. 11 Sec. 11.3.2 (pp. 611-612)',
  },
  {
    id: 'bus-vfs-to-cgroup-io',
    fromEntityId: 'host-vfs-page-cache',
    toEntityId: 'virt-cgroup-v2-io',
    plane: 'in-band-data',
    label: 'Unified cgroup v2 Writeback & Direct-I/O Bio Attribution',
    protocolLayers: ['Page Cache Dirty Writeback', 'struct bio cgroup_subsys_state', 'Unified v2 Accounting'],
    interconnectType: 'cgroup v2 Writeback Attribution IPC',
    bandwidth: 'Per-Cgroup Tagged bios',
    lanesOrWidth: 'Buffered + Direct I/O Unified',
    medium: 'software-ipc',
    summary:
      'Tags both direct I/O and asynchronous Page Cache writeback bios with the originating container cgroup v2 identity so io.max and io.weight accurately govern buffered writes.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'Control Group v2 Administration Guide (Writeback & IO Controller)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Unified Writeback Bio Attribution',
            description:
              'Associates dirty Page Cache flushes with the writing cgroup v2 so io.max limits cannot be bypassed by buffered writes.',
          },
        ],
        notes:
          'Key architectural advantage of cgroup v2 over legacy cgroup v1 blkio.',
        sourceCitation:
          'Linux Kernel Documentation, "Control Group v2 — IO Controller" (docs.kernel.org/admin-guide/cgroup-v2.html)',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "Control Group v2 — IO Controller" (docs.kernel.org/admin-guide/cgroup-v2.html)',
  },
  {
    id: 'bus-container-to-cgroup-io',
    fromEntityId: 'virt-container-runtime',
    toEntityId: 'virt-cgroup-v2-io',
    plane: 'control-admin',
    label: 'OCI Runtime cgroup v2 Policy Assignment (io.max / io.weight)',
    protocolLayers: ['cgroup.procs Enrollment', 'io.max (rbps/wbps/iops)', 'io.weight [1..10000]'],
    interconnectType: 'cgroup v2 Control Hierarchy IPC',
    bandwidth: 'Control-Plane QoS Policy',
    lanesOrWidth: 'Per-Device Major:Minor Caps',
    medium: 'software-ipc',
    summary:
      'Enrolls container processes into a unified cgroup v2 leaf node and programs per-NVMe-device io.max BPS/IOPS caps and io.weight proportional shares.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'Control Group v2 Administration Guide (io.max & io.weight)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'io.max & io.weight Interface Files',
            description:
              'Configures absolute BPS/IOPS ceilings and proportional work-conserving weights per block device.',
          },
        ],
        notes:
          'Enforces multi-tenant storage QoS across containers sharing one host NVMe namespace.',
        sourceCitation:
          'Linux Kernel Documentation, "Control Group v2 — IO Controller" (docs.kernel.org/admin-guide/cgroup-v2.html); book-systems-perf-2e Ch. 11 Sec. 11.3.3 (pp. 616-617)',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "Control Group v2 — IO Controller"; book-systems-perf-2e Ch. 11 Sec. 11.3.3 (pp. 616-617)',
  },
  {
    id: 'bus-cgroup-io-to-blkmq',
    fromEntityId: 'virt-cgroup-v2-io',
    toEntityId: 'host-blk-mq',
    plane: 'in-band-data',
    label: 'cgroup v2 blk-throttle (io.max) & blk-iocost (io.weight) -> blk-mq',
    protocolLayers: ['blk-throttle BPS/IOPS Gate', 'blk-iocost Cost-Model Queue', 'Host blk-mq hctx Dispatch'],
    interconnectType: 'Linux blk-mq QoS Throttling Gate',
    bandwidth: 'QoS-Regulated Block Dispatch',
    lanesOrWidth: 'Per-Cgroup Throttled bios',
    medium: 'software-ipc',
    summary:
      'Enforces container io.max hard rate limits (via blk-throttle) and io.weight proportional fairness (via blk-iocost) before releasing tagged requests into host blk-mq hardware queues.',
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'Control Group v2 Administration Guide (blk-throttle & blk-iocost on blk-mq)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'blk-throttle & CONFIG_BLK_CGROUP_IOCOST',
            description:
              'Delays or paces container bios exceeding io.max caps or proportional iocost budgets without introducing legacy single-queue lock contention.',
          },
        ],
        notes:
          'Throttling activity is observable via /sys/fs/cgroup io.stat and BPF blkthrot(8).',
        sourceCitation:
          'Linux Kernel Documentation, "Control Group v2 — IO Controller" (docs.kernel.org/admin-guide/cgroup-v2.html); book-systems-perf-2e Ch. 11 Sec. 11.3.3-11.3.4 (pp. 616-617, 628-629)',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "Control Group v2 — IO Controller"; book-systems-perf-2e Ch. 11 Sec. 11.3.3-11.3.4 (pp. 616-617, 628-629)',
  },
  {
    id: 'bus-gpu-p1to1-to-vfio',
    fromEntityId: 'virt-gpu-passthrough-1to1',
    toEntityId: 'host-kernel-vfio',
    plane: 'control-admin',
    label: '1:1 GPU VFIO Whole-PF Bind & Full BAR1 Stage-2 Map',
    protocolLayers: ['vfio-pci Whole GPU PF0', 'VFIO_IOMMU_MAP_DMA (Guest RAM)', 'Full 256 GiB BAR1 EPT Map'],
    interconnectType: 'VFIO 1:1 GPU Passthrough Control',
    bandwidth: 'Exclusive Whole-GPU Assign',
    lanesOrWidth: 'PF0 IOMMU Group + BAR1',
    medium: 'software-ipc',
    summary:
      'Binds the entire physical GPU PCIe Physical Function through vfio-pci to a single VM IOMMU container with full BAR1 aperture mapping for native driver and GDS P2P access.',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'NVIDIA Virtual GPU Software User Guide — GPU Pass-Through',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: '1:1 VFIO Whole-GPU Passthrough',
            description:
              'Assigns the complete physical GPU PF via IOMMU/VFIO directly to one VM without host vGPU mediation.',
          },
        ],
        notes:
          'Enables full GPUDirect Storage P2P DMA when paired with an NVMe VF in the same VM IOMMU domain.',
        sourceCitation:
          'NVIDIA Virtual GPU Software User Guide, "GPU Pass-Through"; Linux Kernel Documentation, "VFIO - Virtual Function I/O"',
      },
    ],
    sourceCitation:
      'NVIDIA Virtual GPU Software User Guide, "GPU Pass-Through"; Linux Kernel Documentation, "VFIO - Virtual Function I/O"',
  },
  {
    id: 'bus-gpu-p1to1-to-gpu-complex',
    fromEntityId: 'virt-gpu-passthrough-1to1',
    toEntityId: 'host-gpu-complex',
    plane: 'in-band-data',
    label: 'Exclusive Single-VM Ownership of All GPU SMs, HBM3e & GDS BAR1',
    protocolLayers: ['Native Guest CUDA / ROCm', 'Direct PCIe 6.0 x16 PF0', 'Full 132 SMs + 141 GiB HBM3e'],
    interconnectType: 'PCIe 6.0 x16 Direct GPU PF0',
    bandwidth: '128 GB/s Host / 4.8 TB/s HBM',
    lanesOrWidth: 'x16 Full Physical GPU',
    medium: 'serdes-lanes',
    summary:
      'Provides one guest VM direct, unshared access to every Streaming Multiprocessor, HBM3e stack, and BAR1 P2P Copy Engine on the physical GPU.',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'NVIDIA Virtual GPU Software User Guide — GPU Pass-Through Architecture',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Unshared 1:1 Physical GPU Assignment',
            description:
              'Delivers bare-metal GPU compute throughput and full BAR1 P2P bandwidth to a single tenant VM.',
          },
        ],
        notes:
          'Zero hardware slicing or time-slicing overhead.',
        sourceCitation:
          'NVIDIA Virtual GPU Software User Guide, "GPU Pass-Through" (docs.nvidia.com/vgpu/)',
      },
    ],
    sourceCitation:
      'NVIDIA Virtual GPU Software User Guide, "GPU Pass-Through" (docs.nvidia.com/vgpu/)',
  },
  {
    id: 'bus-gpu-mig-to-slice-array',
    fromEntityId: 'virt-gpu-nvidia-mig',
    toEntityId: 'gpu-mig-slice-array',
    plane: 'control-admin',
    label: 'MIG Profile Binding (GI / CI -> Dedicated GPC, L2 & HBM Slices)',
    protocolLayers: ['MIG Profile (1g/2g/3g/7g)', 'GPU Instance (GI) / Compute Instance (CI)', 'Hardware Slice Crossbar Gate'],
    interconnectType: 'GPU Hardware MIG Partition Control',
    bandwidth: 'Spatial Silicon Partition',
    lanesOrWidth: 'Up to 7 Isolated MIG Slices',
    medium: 'on-die-crossbar',
    summary:
      'Configures the physical GPU slice array into isolated GPU Instances and Compute Instances with dedicated GPCs, L2 cache banks, and HBM memory controllers.',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'NVIDIA MIG User Guide — Supported MIG Profiles & Hardware Partitioning',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'GI / CI -> Physical GPC + Memory + L2 Slice Map',
            description:
              'Enforces parallel multi-tenant execution with hardware memory, cache, and fault isolation.',
          },
        ],
        notes:
          'Exposed to containers directly or to VMs via SR-IOV MIG-backed vGPUs.',
        sourceCitation:
          'NVIDIA MIG User Guide, "MIG Architecture" & "Supported MIG Profiles" (docs.nvidia.com/datacenter/tesla/mig-user-guide/index.html)',
      },
    ],
    sourceCitation:
      'NVIDIA MIG User Guide, "MIG Architecture" & "Supported MIG Profiles"',
  },
  {
    id: 'bus-gpu-vgpu-to-gpu-complex',
    fromEntityId: 'virt-gpu-nvidia-vgpu-timeslice',
    toEntityId: 'host-gpu-complex',
    plane: 'control-admin',
    label: 'vGPU Manager Time-Sliced Context Switch & Framebuffer Partition',
    protocolLayers: ['NVIDIA vGPU Manager', 'Best Effort / Equal / Fixed Scheduler', 'SR-IOV VF Context Switch'],
    interconnectType: 'vGPU Time-Sliced Scheduler IPC',
    bandwidth: 'Time-Multiplexed SM Quanta',
    lanesOrWidth: 'Shared SMs + Partitioned FB',
    medium: 'software-ipc',
    summary:
      'Host vGPU Manager multiplexes physical GPU compute engines across multiple vGPU VMs via time-sliced quanta while enforcing per-vGPU framebuffer memory boundaries.',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'NVIDIA Virtual GPU Software User Guide — Time-Sliced Scheduling',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Time-Sliced GPU Execution Engine Scheduling',
            description:
              'Switches active VM GPU contexts across shared SMs under Best Effort, Equal Share, or Fixed Share policies.',
          },
        ],
        notes:
          'Backed by SR-IOV VFs and IOMMU protection on Ampere and newer architectures.',
        sourceCitation:
          'NVIDIA Virtual GPU Software User Guide, "Time-Sliced Scheduling" (docs.nvidia.com/vgpu/)',
      },
    ],
    sourceCitation:
      'NVIDIA Virtual GPU Software User Guide, "Time-Sliced Scheduling" (docs.nvidia.com/vgpu/)',
  },
  {
    id: 'bus-gpu-amd-vf-to-vfio',
    fromEntityId: 'virt-gpu-amd-sriov-vf',
    toEntityId: 'host-kernel-vfio',
    plane: 'control-admin',
    label: 'AMD GIM PF -> VFIO SR-IOV GPU VF Assignment & FLR',
    protocolLayers: ['AMD GIM PF Driver', 'vfio-pci SR-IOV GPU VF', 'IOMMU Stage-2 Domain + VF FLR'],
    interconnectType: 'VFIO AMD MxGPU SR-IOV Control IPC',
    bandwidth: 'SR-IOV VF Control & FLR',
    lanesOrWidth: 'Isolated VF IOMMU Group',
    medium: 'software-ipc',
    summary:
      'AMD host GIM PF driver provisions SR-IOV GPU Virtual Functions and binds each VF through Linux vfio-pci to its owning KVM/QEMU guest IOMMU domain with per-VF FLR recovery.',
    specOverlays: [
      {
        specName: 'AMD Instinct MxGPU Virtualization Guide',
        sectionRef: 'AMD Instinct Virtualization Driver Guide (GIM PF + KVM/QEMU VFIO VF Setup)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'GIM PF Lifecycle & VFIO VF Binding',
            description:
              'Coordinates VF enablement, IOMMU group isolation, world switching, and Virtual Function Level Reset (FLR).',
          },
        ],
        notes:
          'Guest VMs attach the VF on a q35 PCIe slot and run standard ROCm/AMDGPU drivers.',
        sourceCitation:
          'AMD Instinct Virtualization & MxGPU SR-IOV Documentation (instinct.docs.amd.com; github.com/amd/MxGPU-Virtualization); Linux Kernel Documentation, "VFIO"',
      },
    ],
    sourceCitation:
      'AMD Instinct Virtualization & MxGPU SR-IOV Documentation; Linux Kernel Documentation, "VFIO"',
  },
  {
    id: 'bus-gpu-amd-vf-to-rc-ports',
    fromEntityId: 'virt-gpu-amd-sriov-vf',
    toEntityId: 'rc-root-ports',
    plane: 'in-band-data',
    label: 'AMD SR-IOV GPU VF <-> PCIe 6.0 Root Port (ACS Isolated)',
    protocolLayers: ['PCIe 6.0 SR-IOV VF TLP', 'ARI Function Requester ID', 'Root Port ACS Validation'],
    interconnectType: 'PCIe 6.0 x16 SR-IOV GPU VF Link',
    bandwidth: '128 GB/s Shared x16 Fabric',
    lanesOrWidth: 'x16 PAM4 · Per-VF ARI RID',
    medium: 'serdes-lanes',
    summary:
      'Carries AMD MxGPU SR-IOV Virtual Function DMA and peer-to-peer memory transactions across the PCIe 6.0 Root Port with hardware Requester-ID Source Validation and ACS isolation.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.12 (ACS P2P Isolation), Section 6.13 (ARI) & Section 9.3.3 (SR-IOV)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Per-VF ARI Requester ID & Root Port ACS Check',
            description:
              'Root Port validates VF Requester IDs and routes untranslated VF DMA/P2P requests through the IOMMU Translation Agent.',
          },
        ],
        notes:
          'Prevents cross-tenant GPU VF DMA spoofing or unauthorized P2P memory reads.',
        sourceCitation:
          'pcie-base-6.0 Sec. 6.12-6.13 (pp. 751-760), Sec. 9.3.3 (pp. 1452-1462); AMD Instinct Virtualization Documentation',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 6.12-6.13 & 9.3.3; AMD Instinct Virtualization Documentation',
  },
  {
    id: 'bus-gpu-amd-vf-to-slice-array',
    fromEntityId: 'virt-gpu-amd-sriov-vf',
    toEntityId: 'gpu-mig-slice-array',
    plane: 'control-admin',
    label: 'AMD MxGPU Compute (SPX/DPX/CPX) & Memory (NPS) Slice Binding',
    protocolLayers: ['GIM Partition Config', 'SPX / DPX / CPX Compute Mode', 'NPS1 / NPS2 / NPS4 HBM Slice'],
    interconnectType: 'GPU Hardware Compute/Memory Partition Bus',
    bandwidth: 'Hardware-Partitioned XCD/HBM',
    lanesOrWidth: 'Isolated VF Compute & HBM Slices',
    medium: 'on-die-crossbar',
    summary:
      'Binds each AMD Instinct SR-IOV Virtual Function to its configured compute (SPX/DPX/CPX) and HBM NUMA memory (NPS1/NPS2/NPS4) silicon slices inside the physical GPU package.',
    specOverlays: [
      {
        specName: 'AMD Instinct MxGPU Virtualization Guide',
        sectionRef: 'AMD Instinct GPU Partitioning (SPX/DPX/CPX & NPS Memory Modes)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Spatial Compute & HBM Partition Modes',
            description:
              'Maps each SR-IOV VF onto dedicated logical compute/memory partitions for deterministic multi-tenant AI workloads.',
          },
        ],
        notes:
          'Partition topology is configured on the physical GPU prior to binding VFs to guest VMs.',
        sourceCitation:
          'AMD Instinct Virtualization & MxGPU SR-IOV Documentation (instinct.docs.amd.com)',
      },
    ],
    sourceCitation:
      'AMD Instinct Virtualization & MxGPU SR-IOV Documentation (instinct.docs.amd.com)',
  },
  {
    id: 'bus-host-nvme-to-primary-ctrl',
    fromEntityId: 'host-nvme-driver',
    toEntityId: 'nvme-primary-controller',
    plane: 'control-admin',
    label: 'Host Admin PF -> NVMe Primary Controller (Virt Mgmt & CNS 14h/15h)',
    protocolLayers: ['NVMe Admin SQ (PF0)', 'Virtualization Management Cmd', 'Identify CNS 14h / 15h'],
    interconnectType: 'PCIe 6.0 PF0 Admin Virtualization Control',
    bandwidth: 'Admin Control Plane',
    lanesOrWidth: 'PF0 ASQ/ACQ -> VQ/VI Pool',
    medium: 'serdes-lanes',
    summary:
      'Host PF0 NVMe driver queries Primary Controller Capabilities (CNS 14h) and Secondary Controller List (CNS 15h), and issues Virtualization Management commands to allocate VQ/VI flexible resources and online secondary controllers.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 5.2.14.3.1-5.2.14.3.2 (CNS 14h/15h), Section 5.3.6 & Section 8.2.7',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Virtualization Management Command (Primary PF0)',
            description:
              'Allocates Flexible VQ and VI Resources to offline secondary controllers and transitions them Online after Controller Level Reset (VF FLR).',
          },
        ],
        notes:
          'Only the PF-hosted primary controller (OACS.VMS=1) may execute Virtualization Management.',
        sourceCitation:
          'nvme-base-2.4 Sec. 5.2.14.3.1-5.2.14.3.2 Fig. 360-362, Sec. 5.3.6 Fig. 588-589, Sec. 8.2.7.1-8.2.7.4',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 5.2.14.3.1-5.2.14.3.2, Sec. 5.3.6 & Sec. 8.2.7',
  },
  {
    id: 'bus-guest-nvme-vf-to-secondary-ctrl',
    fromEntityId: 'virt-guest-nvme-vf-driver',
    toEntityId: 'nvme-secondary-controller',
    plane: 'in-band-data',
    label: 'Guest NVMe VF Driver <-> NVMe Secondary Controller (Direct VF BAR0)',
    protocolLayers: ['Direct VF BAR0 SQyTDBL', 'SR-IOV VF Secondary Controller', 'Allocated VQ/VI Queues'],
    interconnectType: 'PCIe 6.0 SR-IOV VF Direct NVMe Path',
    bandwidth: 'Bare-Metal VF IOPS (Zero VMM)',
    lanesOrWidth: 'VF BAR0 + Assigned VQ/VI',
    medium: 'serdes-lanes',
    summary:
      'Direct zero-VMM data path between an unmodified guest NVMe driver and its SR-IOV VF-hosted NVMe Secondary Controller using guest-resident queues, VF BAR0 doorbells, and assigned VQ/VI resources.',
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 8.2.7.3-8.2.7.4 (Online Secondary Controller & SR-IOV VF Access)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Secondary Controller Direct VF Operation',
            description:
              'Once assigned >=2 VQ and >=1 VI resources and brought Online after VF FLR, the VF operates as a full NVMe controller directly for the guest VM.',
          },
        ],
        notes:
          'Completely eliminates hypervisor participation in guest NVMe I/O submissions and completions.',
        sourceCitation:
          'nvme-base-2.4 Sec. 8.2.7.1-8.2.7.4; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 594)',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 8.2.7.1-8.2.7.4; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 594)',
  },
  {
    id: 'bus-iommu-stage2-to-ats',
    fromEntityId: 'iommu-second-stage-tables',
    toEntityId: 'pcie-ats-pri',
    plane: 'control-admin',
    label: 'IOMMU Stage-2 TA <-> Endpoint ATS ATC Translation & Invalidation',
    protocolLayers: ['ATS Translation Req (AT=01b)', 'Stage-2 GPA->HPA Resolution', 'ATS Completion & Inval Sync'],
    interconnectType: 'PCIe 6.0 ATS / PRI Translation Protocol',
    bandwidth: 'Low-Latency ATC Prefetch',
    lanesOrWidth: 'AT=01b/10b + PASID + Inval',
    medium: 'serdes-lanes',
    summary:
      'Services endpoint PCIe ATS Translation Requests (AT=01b) from IOMMU Second-Stage GPA->HPA tables, populates endpoint Address Translation Caches (ATCs), and synchronizes ATS invalidations.',
    specOverlays: [
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Chapter 10 Sec. 10.1-10.2 (ATS Req/Cpl) & Sec. 10.3.7-10.3.8 (Invalidation)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'Translation Agent (TA) -> Endpoint ATC',
            description:
              'Returns Translated Host Physical Addresses, Range Size (S), and permissions so VF endpoints can issue Translated (AT=10b) DMA & Direct P2P.',
          },
        ],
        notes:
          'Reduces IOTLB contention at the Root Complex for high-IOPS SR-IOV NVMe and GPU workloads.',
        sourceCitation:
          'pcie-base-6.0 Sec. 10.1-10.2 (pp. 1469-1488), Sec. 10.3.7-10.3.8 (pp. 1504-1505)',
      },
    ],
    sourceCitation:
      'pcie-base-6.0 Sec. 10.1-10.2 & 10.3.7-10.3.8 (pp. 1469-1488, 1504-1505)',
  },
  {
    id: 'bus-kvm-to-vgpu-timeslice',
    fromEntityId: 'virt-kvm-hypervisor',
    toEntityId: 'virt-gpu-nvidia-vgpu-timeslice',
    plane: 'control-admin',
    label: 'KVM Hypervisor VFIO-mdev -> NVIDIA vGPU Time-Slice Manager',
    protocolLayers: ['Linux VFIO / mdev Control', 'NVIDIA vGPU Manager Host Module', 'Time-Slice Scheduler Quantum'],
    interconnectType: 'Hypervisor vGPU Control IPC',
    bandwidth: 'Control-Plane Scheduling',
    lanesOrWidth: 'Host Kernel Module / mdev',
    medium: 'software-ipc',
    summary:
      'KVM hypervisor coordinates vGPU mediated/VF device lifecycle and scheduling quanta with the host NVIDIA Virtual GPU Manager across co-resident guest VMs.',
    specOverlays: [
      {
        specName: 'NVIDIA Virtual GPU (vGPU) Software User Guide',
        sectionRef: 'Time-Sliced vGPU Scheduling Policies & Linux KVM Host Integration',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'vGPU Manager Host Scheduler (Best-Effort / Equal / Fixed)',
            description:
              'Dispatches guest VM GPU contexts onto shared physical SMs while enforcing per-VM framebuffer isolation.',
          },
        ],
        notes:
          'Operates in the host hypervisor kernel space alongside KVM and VFIO.',
        sourceCitation:
          'NVIDIA Virtual GPU Software User Guide, "Time-Sliced Scheduling"; Linux Kernel Documentation, "VFIO Mediated devices"',
      },
    ],
    sourceCitation:
      'NVIDIA Virtual GPU Software User Guide, "Time-Sliced Scheduling"; Linux Kernel Documentation, "VFIO Mediated devices"',
  },
];
