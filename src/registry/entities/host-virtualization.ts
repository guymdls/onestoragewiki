import type { Entity } from '../../schema/atlas';

export const entities: Entity[] = [
  {
    id: 'host-tier-virtualization',
    name: 'Virtualization & Tenancy Isolation Tier',
    shortLabel: 'Virt & Tenancy Tier',
    category: 'virtualization-tier',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'host-system',
    zoneColor: '#8B5CF6',
    iconType: 'hypervisor',
    layoutTier: 1,
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-tier-hardware'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Tenancy Spectrum', value: 'Bare Metal · VM · Container · GPU' },
      { label: 'Hypervisor Stack', value: 'KVM (Config B) + QEMU + vhost' },
      { label: 'OS Virtualization', value: 'Namespaces + cgroup v2 + OverlayFS' },
      { label: 'GPU Partitioning', value: '1:1 VFIO · MIG · vGPU · AMD SR-IOV' },
    ],
    metrics: [
      {
        label: 'VM-Exit Overhead',
        shortLabel: '0 Exit BM/VF',
        value: '0 exits (BM/VF) vs trapped MMIO',
        category: 'latency',
        highlight: true,
        benchmarkNote: 'Bare-metal and SR-IOV VF passthrough bypass hypervisor traps; emulated/virtio traps exit to KVM/QEMU',
        sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.2.2 Fig. 11.6 & Sec. 11.6 Table 11.7 (pp. 589-595, 634-635)',
      },
      {
        label: 'VF Isolation',
        shortLabel: 'Up to 64 VFs',
        value: 'Up to 64 SR-IOV VFs / PF',
        category: 'capacity',
        highlight: true,
        benchmarkNote: 'Hardware IOMMU Stage-2 + ACS isolates per-VF DMA and VF BAR0 doorbells across tenants',
        sourceCitation: 'PCI Express Base Specification, Revision 6.0, Sec. 9.3.3 (pp. 1450-1463)',
      },
    ],
    summary:
      'Multi-tenant isolation tier spanning bare-metal single-tenancy, KVM/QEMU hardware-virtualized VMs (virtio-blk/vhost & NVMe SR-IOV VF), Linux OS containers (namespaces & cgroup v2), and multi-tenant GPU partitioning.',
    deepDetails:
      'Captures the full cloud and datacenter tenancy taxonomy on a modern host server. Contrasts bare-metal exclusive hardware access (zero hypervisor tax), hardware virtualization (KVM kernel module + QEMU VMM + Guest VM with either paravirtualized virtio-blk/vhost or direct SR-IOV NVMe VF passthrough), lightweight OS virtualization (Linux containers sharing a single host kernel via namespaces, OverlayFS, and cgroup v2 io.max/io.weight throttling), and datacenter GPU virtualization models (1:1 VFIO passthrough, NVIDIA MIG hardware slices, NVIDIA vGPU time-slicing, and AMD Instinct MxGPU SR-IOV VFs).',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.2 (Hardware Virtualization), Sec. 11.3 (OS Virtualization) & Sec. 11.6 (Comparisons)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Hardware VMs vs OS Containers vs Bare Metal',
            description:
              'Compares full guest kernel isolation (KVM/QEMU + EPT/NPT + SR-IOV/IOMMU) against shared-kernel container isolation (namespaces + cgroups + OverlayFS).',
          },
        ],
        notes:
          'Table 11.7 summarizes isolation, startup time, memory/page-cache sharing, and I/O overhead trade-offs across tenancy models.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2-11.3 (pp. 587-617), Sec. 11.6 Table 11.7 (pp. 634-635)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2-11.3 & 11.6 (pp. 587-635); book-ostep Appendix B Sec. B.1-B.2 (pp. 1-3)',
  },
  {
    id: 'virt-bare-metal-tenant',
    name: 'Bare-Metal Single-Tenant Profile',
    shortLabel: 'Bare Metal Tenant',
    category: 'bare-metal-tenant',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-tier-virtualization',
    zoneColor: '#6366F1',
    iconType: 'server',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-tier-hardware'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Hypervisor Layer', value: 'None (Zero VM-Exit / EPT Tax)' },
      { label: 'Storage Access', value: 'Direct PF0 (nvme.ko / SPDK VFIO)' },
      { label: 'GPU Access', value: 'Full Physical Multi-GPU + GDS P2P' },
      { label: 'Isolation Scope', value: 'Single Physical Host Boundary' },
    ],
    metrics: [
      {
        label: 'VM-Exit Overhead',
        shortLabel: '0 VM-Exits',
        value: '0 exits · 1-stage VA → HPA',
        category: 'latency',
        highlight: true,
        benchmarkNote: 'Native baseline with zero hypervisor exits, zero EPT 2D page walks, and direct PF0 BAR0 access',
        sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.2 & 11.6 Table 11.7 (pp. 587-595, 634-635)',
      },
      {
        label: 'P2P Bandwidth',
        shortLabel: '128 GB/s P2P',
        value: '128 GB/s PCIe 6.0 x16 GDS P2P',
        category: 'throughput',
        benchmarkNote: 'Direct zero-copy NVMe-to-GPU BAR1 DMA without hypervisor mediation',
        sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.2 (pp. 587-595)',
      },
    ],
    summary:
      'Single-tenant bare-metal deployment granting host applications and OS kernel direct unvirtualized ownership of physical CPUs, DDR5 NUMA, NVMe PF0 controllers, and AI GPUs.',
    deepDetails:
      'Eliminates hypervisor VM-exits, two-dimensional EPT/NPT page walks, and virtualized device emulation. Workloads execute natively on physical CPU sockets with direct host kernel (io_uring/blk-mq/nvme.ko) or Ring-3 SPDK polled-mode control of NVMe Physical Functions and full-bandwidth PCIe 6.0 GPUDirect Storage P2P transfers into HBM3e, at the cost of coarser physical-machine provisioning granularity.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Bare-Metal Exclusive Physical Resource Ownership Map',
      subtitle: '1:1 unvirtualized host ownership — zero VMM proxy or EPT indirection',
      sourceColumnLabel: 'Logical Host Resource',
      targetColumnLabel: 'Physical Hardware Owner',
      metaColumnLabel: 'Virtualization Overhead',
      entries: [
        {
          id: 'bm-own-cpu',
          sourceKey: 'Host OS Scheduler (All Cores)',
          sourceHex: 'Ring 0/3',
          targetValue: 'Physical CPU Socket (Native CR3)',
          targetHex: '1-Stage VA->PA',
          meta: 'Zero VM-exits; zero EPT 2D page walk',
          status: 'valid',
        },
        {
          id: 'bm-own-nvme',
          sourceKey: 'nvme.ko / SPDK Polled Driver',
          sourceHex: 'PF0 Direct',
          targetValue: 'NVMe Primary PF0 (03:00.0)',
          targetHex: 'Full Queues',
          meta: 'Direct BAR0 doorbells & 1:1 MSI-X / iopoll',
          status: 'hit',
        },
        {
          id: 'bm-own-gpu',
          sourceKey: 'CUDA Runtime + cuFile GDS',
          sourceHex: 'PF0 Direct',
          targetValue: 'Full AI GPU + 141 GiB HBM3e',
          targetHex: '256G BAR1',
          meta: 'Zero-copy NVMe -> GPU BAR1 P2P @ 128 GB/s',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.2 (Bare-Metal Baseline) & Sec. 11.6 Table 11.7',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Unvirtualized Native Execution Baseline',
            description:
              'Reference performance baseline against which hardware virtualization (VMs) and OS virtualization (containers) overheads are measured.',
          },
        ],
        notes:
          'Provides maximum deterministic IOPS and direct hardware observability via iostat(1), perf(1), and nvme-cli.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588-595), Sec. 11.6 Table 11.7 (pp. 634-635)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2 & 11.6 (pp. 587-595, 634-635)',
  },
  {
    id: 'virt-kvm-hypervisor',
    name: 'Linux KVM Hypervisor Module (kvm.ko)',
    shortLabel: 'KVM Hypervisor',
    category: 'hypervisor',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'host-tier-virtualization',
    zoneColor: '#7C3AED',
    iconType: 'hypervisor',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-cpu-vmx-ept'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Architecture', value: 'Config B Host Kernel Module (kvm.ko)' },
      { label: 'vCPU Scheduling', value: 'Host Linux Scheduler (Per-vCPU Thread)' },
      { label: 'Fast Exit Paths', value: 'In-Kernel VM-Exit + ioeventfd / irqfd' },
      { label: 'Hardware Hooks', value: 'VMX/SVM · EPT/NPT · APICv/AVIC' },
    ],
    metrics: [
      {
        label: 'VM-Exit Handling',
        shortLabel: 'In-Kern Exit',
        value: 'In-kernel ioeventfd vs QEMU exit',
        category: 'latency',
        highlight: true,
        benchmarkNote: 'Fast Ring-0 KVM handlers avoid expensive user-space QEMU VMM round-trips (Fig. 11.6)',
        sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.2.2 Fig. 11.6 (pp. 589-594)',
      },
      {
        label: 'Posted IRQ',
        shortLabel: '0-Exit IRQ',
        value: '0 VM-exits via APICv / AVIC',
        category: 'efficiency',
        benchmarkNote: 'Silicon posted interrupts deliver VFIO NVMe completions directly into running vCPUs',
        sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 592-594)',
      },
    ],
    summary:
      'Linux Kernel-based Virtual Machine (kvm.ko) hypervisor managing VMX/AMD-V transitions, EPT/NPT guest memory slots, fast in-kernel VM-exit handlers (ioeventfd), and virtual/posted interrupt injection (irqfd/APICv).',
    deepDetails:
      'Operates as a Config B hypervisor inside the host Linux kernel (kvm.ko + kvm-intel/kvm-amd), turning Linux into a hardware-assisted hypervisor where guest vCPUs are scheduled as host threads. Handles frequent guest exits directly inside Ring-0 kernel handlers (such as kvm_vcpu_halt, EPT page faults, and virtio MMIO kicks routed to ioeventfd) to avoid expensive transitions out to user-space QEMU, while coordinating irqfd virtual interrupts and APICv/AVIC Posted Interrupts for VFIO-assigned devices.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'KVM vCPU Execution, VM-Exit Routing & Interrupt State',
      subtitle: 'Config B kernel hypervisor bridging VMX/EPT hardware and QEMU/vhost/VFIO',
      sourceColumnLabel: 'vCPU / Exit Event',
      targetColumnLabel: 'KVM In-Kernel Action',
      metaColumnLabel: 'Latency & Path Class',
      entries: [
        {
          id: 'kvm-state-run',
          sourceKey: 'VM-A vCPU 0 (VMX Non-Root)',
          sourceHex: 'KVM_RUN',
          targetValue: 'Direct Execution on Core 2',
          targetHex: 'EPTP 0x2400',
          meta: 'Near bare-metal speed; host kernel scheduled',
          status: 'hit',
        },
        {
          id: 'kvm-state-ioeventfd',
          sourceKey: 'Exit: Virtio-blk Notify MMIO',
          sourceHex: 'ioeventfd',
          targetValue: 'In-Kernel Kick -> vhost-blk',
          targetHex: 'No QEMU Exit',
          meta: 'Fast kernel exit avoids user-space VMM bounce',
          status: 'valid',
        },
        {
          id: 'kvm-state-irqfd',
          sourceKey: 'Host Completion -> KVM irqfd',
          sourceHex: 'vMSI-X',
          targetValue: 'Inject Virtual IRQ -> vAPIC',
          targetHex: 'Vec 0x44',
          meta: 'Signals guest virtio-blk completion handler',
          status: 'valid',
        },
        {
          id: 'kvm-state-posted',
          sourceKey: 'NVMe VF1 MSI-X (APICv/AVIC)',
          sourceHex: 'PID Direct',
          targetValue: 'Hardware Posted IRQ -> vCPU 2',
          targetHex: '0 VM-Exits',
          meta: 'Direct silicon interrupt injection into guest',
          status: 'hit',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.2.1 (KVM Config B, Fig. 11.5), Sec. 11.2.2 (Guest Exits, Fig. 11.6) & Sec. 11.2.4',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Config B Hypervisor Kernel Module (KVM)',
            description:
              'Executes inside the host Linux kernel with hardware-assisted virtualization extensions and schedules VM vCPUs as host kernel threads.',
          },
          {
            name: 'In-Kernel vs User-Space Guest Exit Path (Fig. 11.6)',
            description:
              'Exits resolved inside KVM kernel handlers (traceable via kvm:kvm_exit) avoid returning to the user-space QEMU process.',
          },
        ],
        notes:
          'Can be combined with paravirtualized drivers or SR-IOV/VFIO passthrough to minimize I/O virtualization overhead.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 Fig. 11.5-11.6 (pp. 587-594), Sec. 11.2.4 (pp. 597-605)',
      },
      {
        specName: 'Operating Systems: Three Easy Pieces (OSTEP)',
        sectionRef: 'Appendix B Sec. B.1-B.3 (Virtual Machine Monitor & Machine Switch)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'VMM Control & Transparent Multiplexing',
            description:
              'Multiplexes physical CPUs and memory across isolated guest operating systems while intercepting sensitive state transitions.',
          },
        ],
        notes:
          'Hardware virtualization extensions accelerate the VMM machine-switch and trap boundaries.',
        sourceCitation:
          'book-ostep Appendix B Sec. B.1-B.3 (pp. 1-5)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.4 (pp. 587-605); book-ostep Appendix B Sec. B.1-B.3 (pp. 1-5)',
  },
  {
    id: 'virt-qemu-vmm',
    name: 'QEMU User-Space VMM & Device Model (q35)',
    shortLabel: 'QEMU VMM',
    category: 'vmm-process',
    planeTags: ['control-admin', 'in-band-data'],
    parentId: 'host-tier-virtualization',
    zoneColor: '#8B5CF6',
    iconType: 'hypervisor',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-tier-hardware'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Machine Model', value: 'QEMU q35 PCIe Root + UEFI/OVMF' },
      { label: 'Control Plane', value: 'ioctl(KVM_RUN) · PCI Config Emul' },
      { label: 'Data Offload', value: 'Delegates Hot Path to vhost / VFIO' },
      { label: 'Lifecycle', value: 'VM Provision · Hotplug · Live Migrate' },
    ],
    summary:
      'User-space Virtual Machine Monitor process paired with KVM that builds the guest PCIe q35 machine topology, binds VFIO passthrough devices, negotiates vhost/vhost-user rings, and handles fallback device emulation.',
    deepDetails:
      'Creates and orchestrates each VM instance via /dev/kvm ioctls, allocates guest physical RAM (backed by host mmap/hugepages), exposes virtual PCIe root ports (q35) and ACPI/BIOS firmware, and acts as the control-plane coordinator. While legacy QEMU acted as a user-space I/O proxy adding VM-exit latency, modern datacenter configurations delegate the I/O hot path out of QEMU to either vhost/vhost-user shared-memory virtqueue backends or direct VFIO SR-IOV VF passthrough.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'QEMU q35 Guest PCIe Topology & Host Backend Bindings',
      subtitle: 'Control-plane device wiring delegating data paths to vhost and VFIO',
      sourceColumnLabel: 'Guest Virtual PCIe Slot',
      targetColumnLabel: 'Host Kernel / User Backend',
      metaColumnLabel: 'Data-Path Mode',
      entries: [
        {
          id: 'qemu-dev-virtio',
          sourceKey: 'Guest 00:04.0 · virtio-blk-pci',
          sourceHex: 'ID 0x0002',
          targetValue: 'vhost-blk / vhost-user UNIX sock',
          targetHex: 'Shared Mem',
          meta: 'QEMU configures rings; vhost runs hot path',
          status: 'valid',
        },
        {
          id: 'qemu-dev-nvme-vf',
          sourceKey: 'Guest 00:05.0 · vfio-pci (NVMe VF1)',
          sourceHex: 'Passthru',
          targetValue: '/dev/vfio/14 -> Host 03:00.1',
          targetHex: 'Direct BAR0',
          meta: 'Zero QEMU involvement in I/O submissions',
          status: 'hit',
        },
        {
          id: 'qemu-dev-gpu',
          sourceKey: 'Guest 00:06.0 · vfio-pci (GPU PF/VF)',
          sourceHex: 'Passthru',
          targetValue: '/dev/vfio/21 -> GPU BAR1 / VF',
          targetHex: 'DMA Mapped',
          meta: 'Guest native CUDA / ROCm driver binds directly',
          status: 'valid',
        },
        {
          id: 'qemu-dev-emul',
          sourceKey: 'Guest Legacy Console / Config Trap',
          sourceHex: 'VM-Exit',
          targetValue: 'QEMU User-Space I/O Emulation',
          targetHex: 'Slow Path',
          meta: 'Handled in Ring-3 VMM control loop',
          status: 'pending',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.2.1 (QEMU VMM & I/O Proxy) & Sec. 11.2.2 (Fig. 11.6)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'QEMU User-Space VMM & I/O Proxy',
            description:
              'Paired with KVM to create and manage VMs; acts as control-plane VMM and fallback I/O proxy mitigated by shared-memory vhost or SR-IOV passthrough.',
          },
        ],
        notes:
          'Eliminating QEMU from the data path via vhost or SR-IOV/VFIO brings storage latency close to bare metal.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 Fig. 11.6 (pp. 588-595)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588-595); Linux Kernel Documentation, "VFIO - Virtual Function I/O"',
  },
  {
    id: 'virt-guest-vm',
    name: 'Hardware-Virtualized Guest VM Instance',
    shortLabel: 'Guest VM',
    category: 'virtual-machine',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'host-tier-virtualization',
    zoneColor: '#A855F7',
    iconType: 'vm',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-cpu-vmx-ept', 'host-iommu'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Isolation Boundary', value: 'Dedicated Guest OS Kernel + EPT/IOMMU' },
      { label: 'CPU Execution', value: 'VMX Non-Root vCPUs (Ring 0/3)' },
      { label: 'Storage Paths', value: 'Paravirt virtio-blk OR SR-IOV NVMe VF' },
      { label: 'GPU Binding', value: '1:1 PF · MIG vGPU · AMD SR-IOV VF' },
    ],
    summary:
      'Isolated virtual machine running its own complete guest operating system kernel, page tables, and storage/GPU device drivers inside VMX Non-Root mode and dedicated IOMMU domains.',
    deepDetails:
      'Encapsulates an entire independent OS kernel and guest user-space processes with strong multi-tenant security boundaries enforced in hardware by CPU VMX/EPT and PCIe IOMMU/ACS. Depending on cloud instance configuration, guest block I/O exits either through a paravirtualized virtio-blk driver (shared virtqueues to host vhost/blk-mq) or directly through a native guest NVMe driver writing an SR-IOV Virtual Function BAR0 doorbell without hypervisor data-path mediation.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.2 (Hardware Virtualization) & Sec. 11.6 Table 11.7',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Full Guest OS Isolation',
            description:
              'Runs an independent kernel, page cache, and device driver stack isolated from sibling tenants by hypervisor and hardware virtualization boundaries.',
          },
        ],
        notes:
          'Provides stronger kernel-bug isolation than OS containers at the cost of extra guest kernel memory and double-caching unless using O_DIRECT/passthrough.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2 (pp. 587-595), Sec. 11.6 Table 11.7 (pp. 634-635); book-ostep Appendix B Sec. B.1 (p. 1)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.2 & 11.6 (pp. 587-595, 634-635); book-ostep Appendix B Sec. B.1 (p. 1)',
  },
  {
    id: 'virt-guest-kernel',
    name: 'Guest OS Kernel (VMX Non-Root Ring 0)',
    shortLabel: 'Guest Kernel',
    category: 'guest-kernel',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'virt-guest-vm',
    zoneColor: '#9333EA',
    iconType: 'kernel',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-cpu-vmx-ept'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Privilege Level', value: 'VMX Non-Root Ring 0 (Guest OS)' },
      { label: 'Address Space', value: 'Guest VA -> Guest PA (gCR3 Tables)' },
      { label: 'Storage Layer', value: 'Guest VFS / Page Cache / blk-mq' },
      { label: 'IRQ Handling', value: 'Virtual APIC (irqfd / Posted IRQ)' },
    ],
    summary:
      'Guest operating system kernel executing inside VMX Non-Root mode with its own VFS, Page Cache, blk-mq queues, and GVA->GPA page tables dispatching to virtio-blk or native NVMe VF drivers.',
    deepDetails:
      'Believes it owns physical memory (Guest Physical Addresses, GPAs) and PCIe devices. Translates guest application virtual addresses to GPAs via guest CR3 page tables (while CPU EPT/NPT transparently maps GPA->HPA underneath) and dispatches guest blk-mq bio requests to either the paravirtualized virtio-blk driver or the native Linux NVMe driver attached to an SR-IOV Virtual Function.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Guest OS Kernel Page Table (GVA -> GPA) & Block Driver Dispatch',
      subtitle: 'Guest-local memory and storage view inside VMX Non-Root mode',
      sourceColumnLabel: 'Guest Resource / GVA',
      targetColumnLabel: 'Guest Physical Addr (GPA)',
      metaColumnLabel: 'Dispatch Target',
      entries: [
        {
          id: 'gkernel-map-buf',
          sourceKey: 'Guest App Buf GVA 0x7F10_4000',
          sourceHex: 'gCR3 4K',
          targetValue: 'GPA 0x2004_0000',
          targetHex: 'Guest RAM',
          meta: 'Passed as GPA scatterlist to virtio/NVMe VF',
          status: 'hit',
        },
        {
          id: 'gkernel-map-vq',
          sourceKey: 'Guest VQ Ring GVA 0xFFFF_8800_1000',
          sourceHex: 'gCR3 4K',
          targetValue: 'GPA 0x1000_0000',
          targetHex: 'Virtqueue',
          meta: 'Shared with host vhost-blk backend',
          status: 'valid',
        },
        {
          id: 'gkernel-map-vfbar',
          sourceKey: 'Guest VF BAR0 GVA 0xFFFF_C900_2000',
          sourceHex: 'ioremap UC',
          targetValue: 'GPA 0xFE00_1000 (VF Doorbell)',
          targetHex: 'Passthru',
          meta: 'EPT maps straight to physical VF BAR0',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Operating Systems: Three Easy Pieces (OSTEP)',
        sectionRef: 'Appendix B Sec. B.3-B.4 (Guest OS View of CPU & VPN->PFN Memory)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Guest Page Tables (VPN -> PFN / GVA -> GPA)',
            description:
              'Guest kernel maintains standard per-process page tables against its virtualized physical address space without modifying user applications.',
          },
        ],
        notes:
          'Double caching occurs if both guest kernel Page Cache and host kernel Page Cache buffer the same virtual disk unless the host uses O_DIRECT/passthrough.',
        sourceCitation:
          'book-ostep Appendix B Sec. B.3-B.4 Fig. B.1 (pp. 3-9); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 592-594)',
      },
    ],
    sourceCitation:
      'book-ostep Appendix B Sec. B.3-B.4 (pp. 3-9); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 592-594)',
  },
  {
    id: 'virt-guest-virtio-blk-driver',
    name: 'Guest virtio-blk Paravirtualized Block Driver',
    shortLabel: 'virtio-blk Driver',
    category: 'guest-driver',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'virt-guest-vm',
    zoneColor: '#A855F7',
    iconType: 'vm',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-dram-memory'],
    visualArchetype: 'queue-ring',
    specs: [
      { label: 'VIRTIO Device ID', value: 'Device ID 2 (virtio-blk, Multi-Q)' },
      { label: 'Ring Layout', value: 'Split Virtqueue (Desc / Avail / Used)' },
      { label: 'Request Chain', value: 'virtio_blk_outhdr + Data + 1B Status' },
      { label: 'Notification', value: 'Doorbell Kick -> KVM ioeventfd' },
    ],
    metrics: [
      {
        label: 'Ring Coalesce',
        shortLabel: 'Shared VirtQ',
        value: 'Shared-memory Split Virtqueue',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: 'Batches scatter-gather chains in guest RAM, avoiding legacy register-by-register emulation traps',
        sourceCitation: 'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7 & 5.2; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 593-594)',
      },
      {
        label: 'VM-Exit Kick',
        shortLabel: 'MMIO Trap Kick',
        value: 'Trapped MMIO notify → ioeventfd',
        category: 'latency',
        benchmarkNote: 'In-kernel KVM ioeventfd wakes vhost-blk without bouncing to user-space QEMU',
        sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 593-594)',
      },
    ],
    summary:
      'Paravirtualized guest block driver (OASIS VIRTIO 1.2 Device ID 2) queuing scatter-gather read/write descriptor chains into shared-memory Split Virtqueues (Descriptor Table, Available Ring, Used Ring).',
    deepDetails:
      'Cooperates with the hypervisor via VIRTIO 1.2 paravirtualized rings instead of emulating legacy IDE/SATA/NVMe register traps. For each block request, the guest driver populates a 3-part descriptor chain in guest memory—device-read-only header (struct virtio_blk_outhdr with sector and type), data payload GPAs, and a 1-byte device-write-only status byte (VIRTIO_BLK_S_OK)—advances the Available Ring idx, and kicks the virtqueue notify register (trapping via KVM ioeventfd to wake vhost, or eliding kicks under polling/event-index).',
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'VIRTIO 1.2 Split Virtqueue (Available Ring & Used Ring)',
      subtitle: 'virtio-blk requestq0 descriptor chains shared between guest driver and host vhost backend',
      capacity: 8,
      circular: true,
      pointers: [
        { id: 'virtq-used-idx', label: 'Used idx (Host)', index: 1, color: '#10B981' },
        { id: 'virtq-avail-idx', label: 'Avail idx (Guest)', index: 4, color: '#A855F7' },
      ],
      slots: [
        { index: 0, id: 'virtq-slot-0', label: 'Used OK', hex: 'S_OK', state: 'completed', meta: 'Desc[0..2] READ sec=0x100 len=4096' },
        { index: 1, id: 'virtq-slot-1', label: 'In-Flight', hex: 'RD4K', state: 'active', meta: 'Desc[3..5] READ sec=0x108 (vhost active)' },
        { index: 2, id: 'virtq-slot-2', label: 'Avail WR', hex: 'WR8K', state: 'queued', meta: 'Desc[6..8] WRITE sec=0x200 outhdr+buf' },
        { index: 3, id: 'virtq-slot-3', label: 'Avail FL', hex: 'FLUSH', state: 'queued', meta: 'Desc[9..10] VIRTIO_BLK_T_FLUSH' },
        { index: 4, id: 'virtq-slot-4', label: 'Free Desc', hex: '0x04', state: 'free', meta: 'Available guest descriptor chain' },
        { index: 5, id: 'virtq-slot-5', label: 'Free Desc', hex: '0x05', state: 'free', meta: 'Available guest descriptor chain' },
        { index: 6, id: 'virtq-slot-6', label: 'Free Desc', hex: '0x06', state: 'free', meta: 'Available guest descriptor chain' },
        { index: 7, id: 'virtq-slot-7', label: 'Free Desc', hex: '0x07', state: 'free', meta: 'Available guest descriptor chain' },
      ],
    },
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'OASIS VIRTIO Version 1.2 Sec. 2.7 (Split Virtqueues) & Sec. 5.2 (Block Device)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Split Virtqueue (Descriptor Table, Available Ring, Used Ring)',
            description:
              'Driver writes buffer descriptor chains and advances Available Ring idx; backend returns completed descriptor heads and byte counts via Used Ring.',
          },
          {
            name: 'virtio_blk_outhdr + Data + 1B Status (Device ID 2)',
            description:
              'Encodes request type, priority, sector offset, scatter-gather payload buffers, and completion status (VIRTIO_BLK_S_OK/IOERR/UNSUPP).',
          },
        ],
        notes:
          'Coalesces I/O in shared memory to drastically reduce hypervisor VM-exit and interrupt overhead compared to full hardware emulation.',
        sourceCitation:
          'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7 & Sec. 5.2 (docs.oasis-open.org/virtio/virtio/v1.2/cs01/virtio-v1.2-cs01.html); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 593-594)',
      },
    ],
    sourceCitation:
      'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7 & Sec. 5.2; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (pp. 593-594); book-ostep Appendix B Sec. B.5 (p. 10)',
  },
  {
    id: 'virt-guest-nvme-vf-driver',
    name: 'Guest Native NVMe SR-IOV VF Driver',
    shortLabel: 'Guest NVMe VF Drv',
    category: 'guest-driver',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'virt-guest-vm',
    zoneColor: '#7C3AED',
    iconType: 'vm',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['pcie-sriov-vf-array'],
    visualArchetype: 'queue-ring',
    specs: [
      { label: 'PCIe Function', value: 'Direct SR-IOV Virtual Function (VF)' },
      { label: 'Doorbell Path', value: 'Direct VF BAR0 MMIO (0 VM-Exits)' },
      { label: 'DMA Addresses', value: 'Guest PA (GPA) -> IOMMU Stage-2' },
      { label: 'Interrupts', value: 'VF MSI-X -> APICv/AVIC Posted IRQ' },
    ],
    metrics: [
      {
        label: 'VM-Exit Overhead',
        shortLabel: '0-Exit VF BAR',
        value: '0 exits (direct EPT VF BAR0)',
        category: 'latency',
        highlight: true,
        benchmarkNote: 'Unmodified guest nvme.ko rings VF BAR0 doorbells directly with zero hypervisor mediation',
        sourceCitation: 'nvme-base-2.4 Sec. 8.2.7.4 (pp. 775-777); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 594)',
      },
      {
        label: 'VF Isolation',
        shortLabel: '64 VFs · S2',
        value: 'Up to 64 VFs/PF (IOMMU Stage-2)',
        category: 'reliability',
        highlight: true,
        benchmarkNote: 'Hardware IOMMU Translation Agent + ACS translates GPA→HPA per VF with independent BME/FLR',
        sourceCitation: 'pcie-base-6.0 Sec. 6.12.4 (pp. 753-754), Sec. 7.5.1.1-7.5.1.2 (pp. 942-947)',
      },
    ],
    summary:
      'Unmodified guest NVMe PCIe driver talking directly to an SR-IOV Virtual Function secondary controller: writes 64B SQEs in guest memory and rings VF BAR0 doorbells directly with zero hypervisor data-path involvement.',
    deepDetails:
      'Because every NVMe SR-IOV Virtual Function implements a fully compliant NVMe Secondary Controller (NVMe Base 2.4 Sec. 8.2.7.4), the guest OS loads its standard unmodified nvme.ko driver. Guest SQ/CQ rings and PRP/SGL buffers contain Guest Physical Addresses (GPAs); VFIO maps the VF BAR0 doorbell region directly through EPT so doorbell writes reach the SSD without triggering a VM-exit, the SSD fetches SQEs and DMAs payloads through hardware IOMMU Stage-2 (GPA->HPA) translation, and MSI-X completions arrive via Posted Interrupts.',
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'Guest NVMe VF I/O Submission / Completion Ring (Zero-VMM Path)',
      subtitle: '64B SQEs with GPA PRP/SGL pointers + direct EPT-mapped VF BAR0 doorbell writes',
      capacity: 8,
      circular: true,
      pointers: [
        { id: 'gvf-sq-head', label: 'VF SQ Head (CQE)', index: 2, color: '#10B981' },
        { id: 'gvf-sq-tail', label: 'VF BAR0 Tail', index: 5, color: '#7C3AED' },
      ],
      slots: [
        { index: 0, id: 'gvf-slot-0', label: 'CQE Posted', hex: 'P=1', state: 'completed', meta: 'VF1 RD 4K done via APICv Posted IRQ' },
        { index: 1, id: 'gvf-slot-1', label: 'CQE Posted', hex: 'P=1', state: 'completed', meta: 'VF1 WR 4K done (0 VM-exits)' },
        { index: 2, id: 'gvf-slot-2', label: 'SQE Active', hex: '0x02', state: 'active', meta: 'NVM Read GPA=0x20040000 -> IOMMU S2' },
        { index: 3, id: 'gvf-slot-3', label: 'SQE Active', hex: '0x01', state: 'active', meta: 'NVM Write GPA=0x20041000 (ATS Hit)' },
        { index: 4, id: 'gvf-slot-4', label: 'SQE Queued', hex: '0x02', state: 'queued', meta: 'Direct VF BAR0+1008h doorbell rung' },
        { index: 5, id: 'gvf-slot-5', label: 'Free Slot', hex: '0x05', state: 'free', meta: 'Available VF1 SQ entry' },
        { index: 6, id: 'gvf-slot-6', label: 'Free Slot', hex: '0x06', state: 'free', meta: 'Available VF1 SQ entry' },
        { index: 7, id: 'gvf-slot-7', label: 'Free Slot', hex: '0x07', state: 'free', meta: 'Available VF1 SQ entry' },
      ],
    },
    specOverlays: [
      {
        specName: 'NVM Express Base Specification, Revision 2.4',
        sectionRef: 'Section 8.2.7.4 (SR-IOV Secondary Controllers & VF BAR0/VF BAR2)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'SR-IOV VF Direct System Image Access',
            description:
              'Eliminates hypervisor participation in I/O operations by exposing a compliant NVMe Secondary Controller per VF with isolated VF BAR0 doorbells and VF BAR2/3 MSI-X.',
          },
        ],
        notes:
          'Requires SR-IOV Control.VF MSE=1 and VF Bus Master Enable=1; guest I/O bypasses host blk-mq and host iostat(1).',
        sourceCitation:
          'nvme-base-2.4 Sec. 8.2.7.4 (pp. 775-777); book-systems-perf-2e Ch. 11 Sec. 11.2.2 & 11.2.4 (pp. 594, 598)',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.12.4 (Guest Physical Addresses & TA) & Section 7.5.1.1-7.5.1.2 (VF Command/BARs)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'VF Bus Master Enable & GPA DMA',
            description:
              'Each VF independently controls DMA and MSI-X via Bus Master Enable (Offset 04h bit 2) while IOMMU TA translates its GPA requests to HPA.',
          },
        ],
        notes:
          'Delivers near bare-metal NVMe IOPS and latency while retaining multi-VM SR-IOV hardware isolation.',
        sourceCitation:
          'pcie-base-6.0 Sec. 6.12.4 (pp. 753-754), Sec. 7.5.1.1-7.5.1.2 (pp. 942-947)',
      },
    ],
    sourceCitation:
      'nvme-base-2.4 Sec. 8.2.7.4; pcie-base-6.0 Sec. 6.12.4 & 7.5.1; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 594)',
  },
  {
    id: 'virt-vhost-backend',
    name: 'vhost / vhost-user Shared-Memory Virtqueue Backend',
    shortLabel: 'vhost Backend',
    category: 'virtio-backend',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'host-tier-virtualization',
    zoneColor: '#6D28D9',
    iconType: 'hypervisor',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-os-kernel'],
    visualArchetype: 'queue-ring',
    specs: [
      { label: 'Backend Modes', value: 'In-Kernel vhost OR User vhost-user' },
      { label: 'Ring Access', value: 'Zero-Copy mmap of Guest Virtqueues' },
      { label: 'Kick / Notify', value: 'KVM ioeventfd In · KVM irqfd Out' },
      { label: 'Host Dispatch', value: 'Submits to Host blk-mq / SPDK' },
    ],
    summary:
      'High-speed virtqueue data-plane worker (in-kernel vhost or user-space vhost-user such as SPDK/qemu-storage-daemon) bypassing QEMU to poll guest Available Rings, issue host block I/O, and write Used Rings + irqfd.',
    deepDetails:
      'Eliminates the user-space QEMU I/O proxy bottleneck for paravirtualized VMs. After QEMU passes guest memory mmap file descriptors and ring addresses over ioctl (vhost) or a UNIX domain socket (vhost-user), the vhost backend directly reads VIRTIO 1.2 Available Ring descriptors woken by KVM ioeventfd (or continuous polling), translates guest GPAs to host memory addresses, submits zero-copy requests into host blk-mq (or SPDK user-space NVMe), writes completion status into the guest Used Ring, and signals KVM irqfd to inject a guest virtual interrupt.',
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'vhost / vhost-user Backend Worker Dispatch Ring',
      subtitle: 'Consuming Guest Avail Ring via ioeventfd -> Host blk-mq/SPDK -> Guest Used Ring + irqfd',
      capacity: 8,
      circular: true,
      pointers: [
        { id: 'vhost-done-head', label: 'irqfd Notify Head', index: 1, color: '#10B981' },
        { id: 'vhost-rx-tail', label: 'ioeventfd Rx Tail', index: 4, color: '#6D28D9' },
      ],
      slots: [
        { index: 0, id: 'vhost-slot-0', label: 'irqfd Sent', hex: 'DONE', state: 'completed', meta: 'Used Ring updated; guest vMSI-X raised' },
        { index: 1, id: 'vhost-slot-1', label: 'blk-mq I/O', hex: 'RD4K', state: 'active', meta: 'Dispatched GPA->HVA bio to host blk-mq' },
        { index: 2, id: 'vhost-slot-2', label: 'Parsed VQ', hex: 'WR8K', state: 'queued', meta: 'Read Avail Ring idx=2 (0 QEMU exits)' },
        { index: 3, id: 'vhost-slot-3', label: 'Parsed VQ', hex: 'FLUSH', state: 'queued', meta: 'Queued host blk-mq REQ_OP_FLUSH' },
        { index: 4, id: 'vhost-slot-4', label: 'Idle Slot', hex: '0x04', state: 'free', meta: 'Waiting on KVM ioeventfd kick' },
        { index: 5, id: 'vhost-slot-5', label: 'Idle Slot', hex: '0x05', state: 'free', meta: 'Waiting on KVM ioeventfd kick' },
        { index: 6, id: 'vhost-slot-6', label: 'Idle Slot', hex: '0x06', state: 'free', meta: 'Waiting on KVM ioeventfd kick' },
        { index: 7, id: 'vhost-slot-7', label: 'Idle Slot', hex: '0x07', state: 'free', meta: 'Waiting on KVM ioeventfd kick' },
      ],
    },
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'OASIS VIRTIO 1.2 Split Virtqueues & vhost / vhost-user Protocol',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Shared-Memory Virtqueue Polling & ioeventfd / irqfd',
            description:
              'Maps guest Descriptor/Available/Used rings directly into vhost/vhost-user memory to process virtio-blk requests outside the QEMU process.',
          },
        ],
        notes:
          'Allows live migration and software-defined host storage features (encryption, replication, snapshots) without SR-IOV hardware lock-in.',
        sourceCitation:
          'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7 & Sec. 5.2; book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588-594)',
      },
    ],
    sourceCitation:
      'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7 & Sec. 5.2; book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588-594)',
  },
  {
    id: 'virt-container-runtime',
    name: 'OS Container Runtime (OCI / containerd / OverlayFS)',
    shortLabel: 'Container Runtime',
    category: 'container-runtime',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'host-tier-virtualization',
    zoneColor: '#06B6D4',
    iconType: 'container',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-os-kernel'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Kernel Model', value: 'Single Shared Host Linux Kernel' },
      { label: 'Startup Latency', value: 'Milliseconds (No Guest Kernel Boot)' },
      { label: 'Image Storage', value: 'OverlayFS Union Mount (Shared Cache)' },
      { label: 'Primitives', value: 'Linux Namespaces + cgroup v2' },
    ],
    summary:
      'Lightweight OS-level virtualization runtime launching isolated user-space containers atop the shared host Linux kernel using Namespaces, OverlayFS union mounts, and cgroup v2 resource controls.',
    deepDetails:
      'Avoids booting a separate guest kernel or hypervisor layer. Containers start in milliseconds, share the host unified Page Cache across read-only OverlayFS base layers (saving DRAM and avoiding VM double caching), and run native host syscalls directly into host VFS/blk-mq while relying on Linux Namespaces for view isolation and cgroup v2 for CPU, memory, and block I/O QoS limits.',
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.3 (OS Virtualization), Sec. 11.3.2 (OverlayFS) & Sec. 11.6 Table 11.7',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Shared-Kernel OS Virtualization & OverlayFS',
            description:
              'Runs multiple isolated virtual OS environments over one Linux kernel; OverlayFS (Linux 3.18+) layers writable dirs over shared base images while sharing Page Cache.',
          },
        ],
        notes:
          'OverlayFS adds an extra kernel VFS layer (ovl_write_iter) above the backing filesystem (e.g., XFS/ext4) on writes.',
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.3 (p. 117), Ch. 11 Sec. 11.3 & 11.3.2 (pp. 605-612), Sec. 11.6 Table 11.7 (pp. 634-635)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.3-11.3.2 & 11.6 (pp. 605-612, 634-635)',
  },
  {
    id: 'virt-linux-namespaces',
    name: 'Linux Kernel Namespaces (pid, mnt, net, ipc, uts, user, cgroup)',
    shortLabel: 'Linux Namespaces',
    category: 'container-isolation',
    planeTags: ['control-admin', 'security-crypto', 'in-band-data'],
    parentId: 'virt-container-runtime',
    zoneColor: '#0891B2',
    iconType: 'container',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-os-kernel'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Kernel Struct', value: 'struct nsproxy (/proc/PID/ns)' },
      { label: 'FS Isolation', value: 'mnt Namespace + OverlayFS Root' },
      { label: 'Process / ID', value: 'pid (NSpid) · user · uts · ipc' },
      { label: 'Net / Time', value: 'net Stack · cgroup View · time' },
    ],
    summary:
      'Kernel visibility-filtering boundaries (struct nsproxy) isolating what processes, filesystem mounts, network interfaces, IPC channels, UIDs, and cgroup hierarchies each container can see and administer.',
    deepDetails:
      'Implemented inside the shared host Linux kernel via clone(2)/unshare(2) and tracked per task in struct nsproxy (inspectable via lsns(8) and /proc/PID/ns). The mnt namespace confines container filesystem paths (typically an OverlayFS rootfs) while still traversing the shared host VFS and Page Cache, pid isolates process trees (mapped via NSpid), net creates per-container interfaces/routes, and user/ipc/uts/cgroup/time isolate credentials, IPC, hostnames, cgroup roots, and clocks.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'Linux Container Namespace Isolation Map (struct nsproxy)',
      subtitle: 'Systems Performance 2e Table 11.1 — per-container kernel visibility filters',
      sourceColumnLabel: 'Namespace Type',
      targetColumnLabel: 'Container-Scoped View',
      metaColumnLabel: 'Host Kernel Backing',
      entries: [
        {
          id: 'ns-mnt',
          sourceKey: 'mnt (Mount Namespace)',
          sourceHex: 'CLONE_NEWNS',
          targetValue: '/ (OverlayFS Upper + Lower)',
          targetHex: 'VFS Shared',
          meta: 'Host /proc/PID/root; shared host Page Cache',
          status: 'hit',
        },
        {
          id: 'ns-pid',
          sourceKey: 'pid (Process ID Namespace)',
          sourceHex: 'CLONE_NEWPID',
          targetValue: 'Container PID 1 (/proc filtered)',
          targetHex: 'NSpid Map',
          meta: 'Maps to Host PID 48210 in root PID ns',
          status: 'valid',
        },
        {
          id: 'ns-net-ipc',
          sourceKey: 'net + ipc + uts + time',
          sourceHex: 'Isolated',
          targetValue: 'Private veth0, sockets, SHM, clock',
          targetHex: 'nsproxy',
          meta: 'Independent network & IPC endpoints',
          status: 'valid',
        },
        {
          id: 'ns-user-cgroup',
          sourceKey: 'user + cgroup Namespaces',
          sourceHex: 'Unpriv Root',
          targetValue: 'UID 0 -> Host UID 100000; /cgroup',
          targetHex: 'Isolated',
          meta: 'Prevents host privilege escalation & cgroup leak',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.3.1 (Namespaces, Table 11.1) & Sec. 11.3.4 (Namespace Mapping)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: '8 Linux Namespace Types (Table 11.1)',
            description:
              'cgroup, ipc, mnt, net, pid, time, user, and uts filter visibility per container via struct nsproxy (/proc/PID/ns, lsns(8)).',
          },
        ],
        notes:
          'Namespaces provide visibility isolation only; quantitative CPU, memory, and NVMe I/O limits require cgroups.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.3.1 Table 11.1 (pp. 608-609), Sec. 11.3.4 (pp. 623-624)',
      },
    ],
    sourceCitation:
      'book-systems-perf-2e Ch. 11 Sec. 11.3.1 Table 11.1 (pp. 608-609), Sec. 11.3.4 (pp. 623-624)',
  },
  {
    id: 'virt-cgroup-v2-io',
    name: 'Linux cgroup v2 Unified I/O Controller (io.max / io.weight)',
    shortLabel: 'cgroup v2 IO Ctrl',
    category: 'resource-controller',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'virt-container-runtime',
    zoneColor: '#0E7490',
    iconType: 'container',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-blk-mq'],
    visualArchetype: 'software-stack',
    specs: [
      { label: 'Hierarchy', value: 'Unified cgroup v2 (Linux 4.5+)' },
      { label: 'Hard Caps', value: 'io.max (rbps/wbps/riops/wiops · blk-throttle)' },
      { label: 'Fair Share', value: 'io.weight [1..10000] (blk-iocost)' },
      { label: 'Block Integration', value: 'Native blk-mq + Writeback Accounting' },
    ],
    metrics: [
      {
        label: 'QoS Weight',
        shortLabel: 'Wt 1..10000',
        value: 'io.weight [1..10000] (default 100)',
        category: 'efficiency',
        highlight: true,
        benchmarkNote: 'Work-conserving blk-iocost proportional share on multi-queue NVMe devices',
        sourceCitation: 'Linux Kernel Documentation, "Control Group v2 — IO Controller" (docs.kernel.org/admin-guide/cgroup-v2.html)',
      },
      {
        label: 'Hard Caps',
        shortLabel: 'io.max Caps',
        value: 'Per-device rbps/wbps/riops/wiops',
        category: 'iops',
        benchmarkNote: 'blk-throttle enforces hard per-container bandwidth & IOPS ceilings on host blk-mq',
        sourceCitation: 'book-systems-perf-2e Ch. 11 Sec. 11.3.3 Table 11.5 (pp. 616-617)',
      },
    ],
    summary:
      'Unified Linux cgroup v2 I/O resource controller enforcing hard per-device throughput/IOPS limits (io.max via blk-throttle) and proportional work-conserving fairness (io.weight via blk-iocost) across containers on host blk-mq.',
    deepDetails:
      'Replaces fragmented cgroup v1 blkio controllers with a single unified hierarchy supporting buffered writeback accounting and modern multi-queue NVMe devices (blk-mq). Administrators configure absolute byte-rate and IOPS ceilings per major:minor block device in io.max (enforced by blk-throttle) and proportional weights [1..10000] (default 100) in io.weight (enforced by CONFIG_BLK_CGROUP_IOCOST using a lightweight NVMe cost model or BFQ), preventing noisy-neighbor container I/O starvation on shared host NVMe drives.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'cgroup v2 Unified I/O Controller Policy & Budget Table',
      subtitle: 'Per-container io.max (blk-throttle) & io.weight (blk-iocost) on host blk-mq nvme0n1 (259:0)',
      sourceColumnLabel: 'Container cgroup v2 Path',
      targetColumnLabel: 'io.max / io.weight Policy',
      metaColumnLabel: 'Enforcement & Throttle State',
      entries: [
        {
          id: 'cg-io-tenant-a',
          sourceKey: '/sys/fs/cgroup/pod-db-a',
          sourceHex: '259:0',
          targetValue: 'io.weight=500 · rbps=2G wbps=1G',
          targetHex: 'io.max',
          meta: 'blk-iocost priority; 0% throttled (within SLA)',
          status: 'hit',
        },
        {
          id: 'cg-io-tenant-b',
          sourceKey: '/sys/fs/cgroup/pod-batch-b',
          sourceHex: '259:0',
          targetValue: 'io.weight=100 · wbps=256M wiops=20K',
          targetHex: 'THROTTLED',
          meta: 'blk-throttle delaying excess bios on blk-mq',
          status: 'pending',
        },
        {
          id: 'cg-io-tenant-c',
          sourceKey: '/sys/fs/cgroup/pod-ai-loader',
          sourceHex: '259:0',
          targetValue: 'io.weight=400 · rbps=max wbps=512M',
          targetHex: 'io.max',
          meta: 'Uncapped reads; writeback tracked in unified v2',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'Linux Kernel Virtualization Documentation',
        sectionRef: 'Control Group v2 Administration Guide (Documentation/admin-guide/cgroup-v2.html — IO Controller)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'io.max (rbps, wbps, riops, wiops)',
            description:
              'Per-device hard bandwidth and IOPS throttling enforced universally across block devices by blk-throttle.',
          },
          {
            name: 'io.weight [1..10000] (default 100)',
            description:
              'Work-conserving proportional I/O share enforced on fast multi-queue NVMe devices by blk-iocost (CONFIG_BLK_CGROUP_IOCOST) or BFQ.',
          },
        ],
        notes:
          'Unified cgroup v2 integrates page-cache writeback accounting with blk-mq throttling, solving legacy cgroup v1 blkio limitations.',
        sourceCitation:
          'Linux Kernel Documentation, "Control Group v2 — IO Controller" (docs.kernel.org/admin-guide/cgroup-v2.html)',
      },
      {
        specName: 'Systems Performance, Second Edition',
        sectionRef: 'Chapter 11 Sec. 11.3.1 (Control Groups, Table 11.2), Sec. 11.3.3 (Disk I/O, Table 11.5) & Sec. 11.3.4',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'cgroups v2 Unified Hierarchy (Linux 4.5+) & Disk Throttling',
            description:
              'Regulates container disk BPS/IOPS limits and proportional shares; throttling observable via blkthrot(8) and cgroup io.stat.',
          },
        ],
        notes:
          'Contrasts with VM SR-IOV hardware queue isolation by enforcing software QoS in the shared host kernel block layer.',
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.3.1 Table 11.2 (pp. 609-610), Sec. 11.3.3 Table 11.5 (pp. 616-617), Sec. 11.3.4 (pp. 628-630)',
      },
    ],
    sourceCitation:
      'Linux Kernel Documentation, "Control Group v2 — IO Controller" (docs.kernel.org/admin-guide/cgroup-v2.html); book-systems-perf-2e Ch. 11 Sec. 11.3.1-11.3.4 (pp. 609-630)',
  },
  {
    id: 'virt-gpu-tenancy',
    name: 'Multi-Tenant GPU Virtualization & Partitioning Layer',
    shortLabel: 'GPU Tenancy Models',
    category: 'gpu-tenancy',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'host-tier-virtualization',
    zoneColor: '#10B981',
    iconType: 'gpu-slice',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-gpu-complex'],
    visualArchetype: 'gpu-accelerator',
    specs: [
      { label: '1:1 Dedicated', value: 'Whole-GPU VFIO PCIe Passthrough' },
      { label: 'HW Partitioning', value: 'NVIDIA MIG (Up to 7 Isolated GIs)' },
      { label: 'Time Sharing', value: 'NVIDIA vGPU Time-Sliced Scheduler' },
      { label: 'SR-IOV GPU', value: 'AMD Instinct MxGPU VFs (gim Driver)' },
    ],
    summary:
      'Accelerator tenancy abstraction covering four datacenter GPU virtualization patterns: 1:1 VFIO passthrough, NVIDIA MIG hardware slices, NVIDIA vGPU time-slicing, and AMD Instinct MxGPU SR-IOV Virtual Functions.',
    deepDetails:
      'Maps physical datacenter GPUs onto multi-tenant VM and container workloads across the isolation-vs-density spectrum: full 1:1 PCIe passthrough for monolithic LLM training, NVIDIA MIG hardware spatial slicing (dedicated GPCs/L2/HBM controllers, standalone or MIG-backed vGPU over SR-IOV), NVIDIA vGPU time-slicing (Best Effort / Equal Share / Fixed Share over shared SMs), and AMD Instinct MxGPU hardware SR-IOV VFs managed by the host GIM kernel module.',
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'NVIDIA Virtual GPU Software User Guide (Passthrough, Time-Slicing, SR-IOV & MIG-Backed vGPUs)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'GPU Virtualization Modes',
            description:
              'Contrasts 1:1 passthrough, software time-sliced vGPUs, and hardware-isolated MIG/MIG-backed vGPUs across isolation, QoS, and VM density.',
          },
        ],
        notes:
          'Hardware-isolated modes (1:1 passthrough, MIG, AMD SR-IOV) deliver deterministic multi-tenant QoS for AI inference and training.',
        sourceCitation:
          'NVIDIA Virtual GPU Software User Guide (docs.nvidia.com/vgpu/); NVIDIA MIG User Guide (docs.nvidia.com/datacenter/tesla/mig-user-guide/index.html); AMD Instinct Virtualization Documentation',
      },
    ],
    sourceCitation:
      'NVIDIA Virtual GPU Software User Guide; NVIDIA MIG User Guide; AMD Instinct Virtualization & MxGPU SR-IOV Documentation',
  },
  {
    id: 'virt-gpu-passthrough-1to1',
    name: '1:1 Direct GPU Passthrough (VM <-> Physical GPU VFIO)',
    shortLabel: '1:1 GPU Passthrough',
    category: 'gpu-partition',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'virt-gpu-tenancy',
    zoneColor: '#059669',
    iconType: 'gpu-slice',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-gpu-complex'],
    visualArchetype: 'gpu-accelerator',
    specs: [
      { label: 'Sharing Ratio', value: '1 Physical GPU = 1 Guest VM (Exclusive)' },
      { label: 'Host Mechanism', value: 'vfio-pci Whole-PF IOMMU Group' },
      { label: 'Guest Stack', value: 'Unmodified Native CUDA / ROCm + GDS' },
      { label: 'PCIe P2P DMA', value: 'Full 256 GiB BAR1 + NVMe VF GDS' },
    ],
    summary:
      'Assigns an entire physical GPU PCIe Physical Function directly to one VM via VFIO/IOMMU, bypassing host vGPU managers to deliver bare-metal compute, full HBM3e, and zero-copy GDS P2P.',
    deepDetails:
      'Unbinds the entire physical GPU (and any devices in its IOMMU group) from host graphics drivers, binds it to vfio-pci, and attaches the physical PCIe device directly into one guest VM via QEMU. The guest OS loads the unmodified bare-metal GPU driver with exclusive control of all SMs, 100% of HBM3e, and the full 64-bit BAR1 aperture—supporting direct GPUDirect Storage P2P DMA from an SR-IOV NVMe VF assigned to the same VM—at the trade-off of zero multi-VM GPU sharing and live-migration complexity.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: '1:1 Direct GPU Passthrough (VFIO Whole-Device Binding)',
      subtitle: 'Single-VM exclusive ownership of physical GPU PF0, all SMs, HBM3e & BAR1',
      sourceColumnLabel: 'Guest VM Resource',
      targetColumnLabel: 'Physical GPU Assignment',
      metaColumnLabel: 'Isolation & P2P Status',
      entries: [
        {
          id: 'gpu-p1to1-pf0',
          sourceKey: 'VM-B Guest 00:06.0 (Native Driver)',
          sourceHex: '1:1 PF0',
          targetValue: 'Physical GPU 05:00.0 (132 SMs)',
          targetHex: '100% GPU',
          meta: 'Bypasses host vGPU Manager completely',
          status: 'hit',
        },
        {
          id: 'gpu-p1to1-bar1',
          sourceKey: 'VM-B BAR1 GPA Window',
          sourceHex: '256 GiB',
          targetValue: 'HPA 0x200_4000_0000 (Full HBM3e)',
          targetHex: 'IOMMU S2',
          meta: 'Allows NVMe VF -> GPU BAR1 GDS P2P DMA',
          status: 'valid',
        },
        {
          id: 'gpu-p1to1-share',
          sourceKey: 'Multi-VM Sharing Policy',
          sourceHex: 'EXCLUSIVE',
          targetValue: 'Disabled (1 GPU : 1 VM)',
          targetHex: 'Full Iso',
          meta: 'Maximum LLM training throughput; strict isolation',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'NVIDIA Virtual GPU Software User Guide — GPU Pass-Through',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Direct PCIe GPU Passthrough (1:1)',
            description:
              'Assigns an entire physical GPU to one VM via hypervisor IOMMU/VFIO, bypassing NVIDIA vGPU Manager for native bare-metal behavior.',
          },
        ],
        notes:
          'Optimal for monolithic AI training workloads requiring full GPU memory and compute without sharing.',
        sourceCitation:
          'NVIDIA Virtual GPU Software User Guide, "GPU Pass-Through" (docs.nvidia.com/vgpu/); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 594)',
      },
    ],
    sourceCitation:
      'NVIDIA Virtual GPU Software User Guide, "GPU Pass-Through"; book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 594)',
  },
  {
    id: 'virt-gpu-nvidia-mig',
    name: 'NVIDIA Multi-Instance GPU (MIG) & MIG-Backed vGPU',
    shortLabel: 'NVIDIA MIG Instances',
    category: 'gpu-partition',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'virt-gpu-tenancy',
    zoneColor: '#10B981',
    iconType: 'gpu-slice',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['gpu-mig-slice-array'],
    visualArchetype: 'gpu-accelerator',
    specs: [
      { label: 'Hardware Slices', value: 'Up to 7 Isolated GPU Instances (GI)' },
      { label: 'Profile Syntax', value: '1g.10gb · 2g.20gb · 3g.40gb · 7g.80gb' },
      { label: 'Sub-Allocation', value: 'Compute Instances (CI) Inside GI' },
      { label: 'VM Transport', value: 'SR-IOV VF + MIG-Backed vGPU / K8s' },
    ],
    summary:
      'Hardware-isolated NVIDIA GPU partitioning carving one physical GPU into up to 7 parallel GPU Instances (GIs) and Compute Instances (CIs) with dedicated GPCs, L2 cache slices, and HBM memory controllers.',
    deepDetails:
      'Supported on NVIDIA Ampere (A100/A30), Hopper (H100/H200), and Blackwell datacenter GPUs. Each MIG GPU Instance (profile format <slices>g.<mem>gb, e.g., 1g.10gb, 2g.20gb, 3g.40gb, 7g.80gb, optionally subdivided into Compute Instances like 1c.3g.20gb) receives dedicated physical GPCs/SMs, isolated L2 cache slices, dedicated HBM memory controllers, and dedicated copy/decode engines so tenants execute in parallel with strict fault isolation and deterministic QoS. Can be assigned directly to Kubernetes containers or wrapped as MIG-backed vGPUs over PCIe SR-IOV VFs for VMs.',
    defaultStateVisual: {
      kind: 'CellMatrix',
      title: 'NVIDIA MIG GPU Instance (GI) & Compute Instance (CI) Profile Layout',
      subtitle: 'Hardware-isolated multi-tenant profiles mapped onto dedicated GPC + L2 + HBM slices',
      columns: 4,
      rows: 2,
      legend: [
        { state: 'mig-3g', label: 'GI0: 3g.40gb (LLM Inf)', color: '#10B981' },
        { state: 'mig-2g', label: 'GI1: 2g.20gb (Fine-Tune)', color: '#0EA5E9' },
        { state: 'mig-1g-a', label: 'GI2: 1g.10gb (Tenant C)', color: '#8B5CF6' },
        { state: 'mig-1g-b', label: 'GI3: 1g.10gb (Tenant D)', color: '#F59E0B' },
        { state: 'mig-ci', label: 'CI Sub-Slice / SR-IOV VF', color: '#14B8A6' },
      ],
      cells: [
        { id: 'mig-gi-0', row: 0, col: 0, label: 'GI0 3g', hex: 'CI0', state: 'mig-3g', tooltip: 'GI0 (3g.40gb): 3 GPCs + 3 L2/HBM slices -> VM-1 / Pod-1' },
        { id: 'mig-gi-1', row: 0, col: 1, label: 'GI0 3g', hex: 'CI0', state: 'mig-3g', tooltip: 'GI0 dedicated HBM3e bandwidth + isolated fault domain' },
        { id: 'mig-gi-2', row: 0, col: 2, label: 'GI0 3g', hex: 'VF1', state: 'mig-ci', tooltip: 'GI0 MIG-backed vGPU exposed via SR-IOV VF1' },
        { id: 'mig-gi-3', row: 0, col: 3, label: 'GI1 2g', hex: 'CI1', state: 'mig-2g', tooltip: 'GI1 (2g.20gb): 2 GPCs + 2 L2/HBM slices -> VM-2 / Pod-2' },
        { id: 'mig-gi-4', row: 1, col: 0, label: 'GI1 2g', hex: 'VF2', state: 'mig-ci', tooltip: 'GI1 MIG-backed vGPU exposed via SR-IOV VF2' },
        { id: 'mig-gi-5', row: 1, col: 1, label: 'GI2 1g', hex: '10GB', state: 'mig-1g-a', tooltip: 'GI2 (1g.10gb): 1 GPC + dedicated L2/HBM slice -> Tenant C' },
        { id: 'mig-gi-6', row: 1, col: 2, label: 'GI3 1g', hex: '10GB', state: 'mig-1g-b', tooltip: 'GI3 (1g.10gb): 1 GPC + dedicated L2/HBM slice -> Tenant D' },
        { id: 'mig-gi-7', row: 1, col: 3, label: 'SR-IOV', hex: 'IOMMU', state: 'mig-ci', tooltip: 'Per-MIG-instance IOMMU Stage-2 protection & GDS BAR1 slice' },
      ],
    },
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'NVIDIA MIG User Guide ("Supported MIG Profiles") & vGPU Guide ("MIG-Backed vGPUs")',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'GPU Instance (GI) & Compute Instance (CI) Profiles',
            description:
              'Partitions GPU into isolated <slices>g.<mem>gb GIs (up to 7 per GPU) with dedicated GPCs, memory controllers, and L2 cache slices, optionally subdivided into CIs.',
          },
          {
            name: 'MIG-Backed vGPUs (SR-IOV)',
            description:
              'Combines hardware MIG partitioning with NVIDIA vGPU SR-IOV Virtual Functions for VM isolation, security, and lifecycle management.',
          },
        ],
        notes:
          'Unlike time-slicing, MIG workloads execute simultaneously on separate silicon slices with deterministic latency.',
        sourceCitation:
          'NVIDIA MIG User Guide, "Supported MIG Profiles" (docs.nvidia.com/datacenter/tesla/mig-user-guide/index.html); NVIDIA Virtual GPU Software User Guide, "MIG-Backed vGPUs"',
      },
    ],
    sourceCitation:
      'NVIDIA MIG User Guide, "Supported MIG Profiles"; NVIDIA Virtual GPU Software User Guide, "MIG-Backed vGPUs"',
  },
  {
    id: 'virt-gpu-nvidia-vgpu-timeslice',
    name: 'NVIDIA vGPU Time-Sliced Multi-VM Sharing',
    shortLabel: 'NVIDIA vGPU Slice',
    category: 'gpu-partition',
    planeTags: ['in-band-data', 'control-admin'],
    parentId: 'virt-gpu-tenancy',
    zoneColor: '#14B8A6',
    iconType: 'gpu-slice',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-gpu-complex'],
    visualArchetype: 'gpu-accelerator',
    specs: [
      { label: 'Compute Sharing', value: 'Temporal Time-Slicing Across All SMs' },
      { label: 'Schedulers', value: 'Best Effort · Equal Share · Fixed Share' },
      { label: 'Memory Isolation', value: 'Partitioned Dedicated Framebuffer' },
      { label: 'VM Interface', value: 'SR-IOV VF / Mediated vGPU Manager' },
    ],
    summary:
      'Temporal GPU virtualization sharing all physical SMs across multiple VMs via round-robin time-sliced scheduling (Best Effort, Equal Share, or Fixed Share) with isolated per-vGPU framebuffer allocations.',
    deepDetails:
      'Managed by the host NVIDIA Virtual GPU Manager using PCIe SR-IOV Virtual Functions (on Ampere/Ada/Blackwell) or mediated devices with IOMMU protection. While each vGPU receives a dedicated framebuffer memory partition, compute execution cycles on the GPU SMs are multiplexed temporally: Best Effort (default) lets active VMs burst into idle cycles; Equal Share divides cycles equally among active vGPUs; Fixed Share enforces a strict 1/N cap regardless of sibling idleness to prevent noisy-neighbor jitter.',
    defaultStateVisual: {
      kind: 'RingBuffer',
      title: 'NVIDIA vGPU Time-Sliced Compute Scheduler Quanta Ring',
      subtitle: 'Temporal round-robin SM scheduling (Best Effort / Equal Share / Fixed Share) over SR-IOV VFs',
      capacity: 8,
      circular: true,
      pointers: [
        { id: 'vgpu-sched-active', label: 'Active SM Quantum', index: 1, color: '#14B8A6' },
        { id: 'vgpu-sched-next', label: 'Next Context Switch', index: 2, color: '#F59E0B' },
      ],
      slots: [
        { index: 0, id: 'vgpu-q-0', label: 'VM0 Done', hex: 'Q0', state: 'completed', meta: 'vGPU-0 completed SM quantum (FB0 isolated)' },
        { index: 1, id: 'vgpu-q-1', label: 'VM1 Run', hex: 'Q1', state: 'active', meta: 'vGPU-1 occupying physical SMs (Equal Share)' },
        { index: 2, id: 'vgpu-q-2', label: 'VM2 Wait', hex: 'Q2', state: 'queued', meta: 'vGPU-2 ready for GPU context switch' },
        { index: 3, id: 'vgpu-q-3', label: 'VM3 Wait', hex: 'Q3', state: 'queued', meta: 'vGPU-3 ready (Fixed Share 1/4 cap)' },
        { index: 4, id: 'vgpu-q-4', label: 'VM0 Next', hex: 'Q4', state: 'queued', meta: 'Next round-robin quantum for vGPU-0' },
        { index: 5, id: 'vgpu-q-5', label: 'VM1 Next', hex: 'Q5', state: 'queued', meta: 'Next round-robin quantum for vGPU-1' },
        { index: 6, id: 'vgpu-q-6', label: 'Burst Slot', hex: 'BE', state: 'free', meta: 'Best-Effort surplus slot when VM idle' },
        { index: 7, id: 'vgpu-q-7', label: 'Burst Slot', hex: 'BE', state: 'free', meta: 'Best-Effort surplus slot when VM idle' },
      ],
    },
    specOverlays: [
      {
        specName: 'NVIDIA MIG / vGPU User Guides',
        sectionRef: 'NVIDIA Virtual GPU Software User Guide — Time-Sliced Scheduling & SR-IOV',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'Best Effort / Equal Share / Fixed Share Schedulers',
            description:
              'Multiplexes physical GPU compute cycles temporally across multiple vGPUs backed by SR-IOV VFs and IOMMU protection.',
          },
        ],
        notes:
          'Maximizes VM density for bursty VDI and light inference workloads; lacks the physical L2/SM spatial isolation of MIG.',
        sourceCitation:
          'NVIDIA Virtual GPU Software User Guide, "Time-Sliced Scheduling" & "SR-IOV" (docs.nvidia.com/vgpu/)',
      },
    ],
    sourceCitation:
      'NVIDIA Virtual GPU Software User Guide, "Time-Sliced Scheduling" & "SR-IOV"',
  },
  {
    id: 'virt-gpu-amd-sriov-vf',
    name: 'AMD Instinct MxGPU SR-IOV Virtual Function (gim Driver)',
    shortLabel: 'AMD SR-IOV GPU VF',
    category: 'gpu-partition',
    planeTags: ['in-band-data', 'control-admin', 'security-crypto'],
    parentId: 'virt-gpu-tenancy',
    zoneColor: '#0D9488',
    iconType: 'gpu-slice',
    layerKind: 'software-plane',
    elevationTier: 1,
    physicalAnchorIds: ['host-gpu-complex', 'rc-root-ports'],
    visualArchetype: 'gpu-accelerator',
    specs: [
      { label: 'Virtualization Std', value: 'Hardware PCIe SR-IOV (MxGPU)' },
      { label: 'Host Kernel Mod', value: 'AMD GIM (GPU-IOV Module) PF Driver' },
      { label: 'Partition Modes', value: 'SPX / DPX / CPX + NPS1/2/4 HBM' },
      { label: 'Guest & Reset', value: 'VFIO VF -> Guest AMDGPU/ROCm + VF FLR' },
    ],
    summary:
      'Hardware-based AMD Instinct GPU virtualization using PCIe SR-IOV Virtual Functions orchestrated by the host GIM (GPU-IOV Module) PF driver with compute/memory partitioning, world switching, and isolated VF FLR.',
    deepDetails:
      'Divides an AMD Instinct physical accelerator (e.g., MI210, MI300X, MI325X, MI350X series) into multiple independent PCIe SR-IOV Virtual Functions (VFs) exposed directly to KVM/QEMU guest VMs via VFIO and IOMMU/ACS isolation. The host Linux GIM (GPU-IOV Module) PF driver manages PF/VF handshakes, spatial compute/memory partitioning (SPX/DPX/CPX and NPS memory modes), XGMI topology setup, GPU world switching, hang detection, and per-tenant Virtual Function Level Reset (FLR), while guest VMs run standard AMDGPU/ROCm stacks directly against their assigned VF.',
    defaultStateVisual: {
      kind: 'MappingTable',
      title: 'AMD Instinct MxGPU SR-IOV PF (GIM) -> Virtual Function Allocation Table',
      subtitle: 'PCIe SR-IOV VF partitioning, SPX/DPX/CPX slices, IOMMU isolation & VF FLR status',
      sourceColumnLabel: 'AMD GPU SR-IOV VF (BDF)',
      targetColumnLabel: 'Guest VM / Partition Mode',
      metaColumnLabel: 'GIM Lifecycle & Isolation',
      entries: [
        {
          id: 'amd-vf-0',
          sourceKey: 'GPU VF0 (06:02.0 · MxGPU)',
          sourceHex: 'CPX/NPS4',
          targetValue: 'VM-C (ROCm Guest · XCD0-1 + HBM)',
          targetHex: 'VFIO Grp24',
          meta: 'GIM PF active; hardware IOMMU & ACS isolated',
          status: 'hit',
        },
        {
          id: 'amd-vf-1',
          sourceKey: 'GPU VF1 (06:02.1 · MxGPU)',
          sourceHex: 'CPX/NPS4',
          targetValue: 'VM-D (ROCm Guest · XCD2-3 + HBM)',
          targetHex: 'VFIO Grp25',
          meta: 'Direct PCIe VF BAR + world-switch / FLR ready',
          status: 'valid',
        },
        {
          id: 'amd-vf-2',
          sourceKey: 'GPU VF2 (06:02.2 · MxGPU)',
          sourceHex: 'CPX/NPS4',
          targetValue: 'VM-E (ROCm Guest · XCD4-5 + HBM)',
          targetHex: 'VFIO Grp26',
          meta: 'Independent VF FLR clears tenant state on hang',
          status: 'valid',
        },
        {
          id: 'amd-vf-pf',
          sourceKey: 'GPU PF0 (06:00.0 · GIM Host)',
          sourceHex: 'SR-IOV PF',
          targetValue: 'Host Linux GIM PF Controller',
          targetHex: 'PF Mgmt',
          meta: 'Manages VF enable, XGMI mode & hang recovery',
          status: 'valid',
        },
      ],
    },
    specOverlays: [
      {
        specName: 'AMD Instinct MxGPU Virtualization Guide',
        sectionRef: 'AMD Instinct Virtualization Driver Guide (KVM/QEMU SR-IOV, GIM Module & Compute/Memory Partitioning)',
        requirementLevel: 'informative',
        fieldsOrRegisters: [
          {
            name: 'GIM (GPU-IOV Module) PF Driver & SR-IOV VFs',
            description:
              'Initializes PCIe SR-IOV VFs, configures compute/memory partitions (SPX/DPX/CPX, NPS1/2/4) and XGMI modes, and manages world switching and VF FLR.',
          },
          {
            name: 'KVM/QEMU VFIO VF Assignment',
            description:
              'Attaches each hardware SR-IOV VF into a guest q35 VM running native AMDGPU/ROCm drivers with IOMMU memory protection.',
          },
        ],
        notes:
          'Open-source GIM host driver architecture is documented in AMD Instinct docs and the AMD MxGPU-Virtualization repository.',
        sourceCitation:
          'AMD Instinct Virtualization & MxGPU SR-IOV Documentation (instinct.docs.amd.com; github.com/amd/MxGPU-Virtualization)',
      },
      {
        specName: 'PCI Express Base Specification, Revision 6.0',
        sectionRef: 'Section 6.6.2 (FLR), Section 6.12 (ACS) & Section 9.3.3 (SR-IOV Extended Capability)',
        requirementLevel: 'conditional',
        fieldsOrRegisters: [
          {
            name: 'SR-IOV VF Enable, VF BARs & Mandatory VF FLR',
            description:
              'Provides hardware PCIe function virtualization with independent Bus Master Enable, isolated VF BAR apertures, and <=100 ms per-VF Function Level Reset.',
          },
        ],
        notes:
          'ACS on Root Ports/Switches forces untranslated VF peer traffic through the host IOMMU Translation Agent.',
        sourceCitation:
          'pcie-base-6.0 Sec. 6.6.2, Sec. 6.12 (pp. 751-754), Sec. 7.5.3.4, Sec. 9.3.3 (pp. 1452-1462)',
      },
    ],
    sourceCitation:
      'AMD Instinct Virtualization & MxGPU SR-IOV Documentation (instinct.docs.amd.com); pcie-base-6.0 Sec. 6.6.2, 6.12 & 9.3.3',
  },
];
