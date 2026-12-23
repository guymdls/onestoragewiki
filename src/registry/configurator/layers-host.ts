import type { StackLayerDefinition } from '../../schema/atlas';

const CORE_HOST_HW_ENTITIES = [
  'host-cpu-core',
  'host-cpu-cache-llc',
  'host-mmu-tlb',
  'host-imc-ddr5',
  'host-dram-memory',
  'rc-host-bridge',
  'host-iommu',
  'host-dma-engine',
  'rc-root-ports',
];

export const layers: StackLayerDefinition[] = [
  {
    id: 'tenancy',
    order: 1,
    title: 'Deployment & Tenancy Model',
    shortTitle: 'Tenancy',
    layerGroup: 'host-sw',
    summary:
      'Defines how workloads own or share host CPU cores, DDR5 memory, GPU accelerators, and PCIe NVMe functions—trading bare-metal latency against multi-tenant VM or container isolation.',
    question: 'How is this host shared across workloads or tenants?',
    whyItMatters:
      'Your tenancy boundary determines whether I/O runs directly on bare-metal silicon, shares a Linux kernel via cgroup v2, traverses a KVM hypervisor, or bypasses the CPU straight into GPU HBM3e. It sets the ceiling on hardware tenant isolation and unlocks or restricts downstream drivers, IOMMU translation, and PCIe topologies.',
    options: [
      {
        id: 'bare-metal',
        label: 'Bare-Metal Single Tenant',
        shortLabel: 'Bare Metal',
        tagline:
          'Direct exclusive ownership of host CPU cores, DDR5 memory, and NVMe PF0 with zero hypervisor overhead.',
        pros: [
          'Zero VM-exit, hypervisor scheduling, or container namespace indirection on every I/O submission and completion.',
          'Unlocks kernel-bypass SPDK polled drivers, io_uring_cmd (/dev/ngXnY), and deterministic NUMA/core pinning.',
          'Direct host control over NVMe Physical Function (PF0) Admin queues, SMART/OCP telemetry, and FDP directives.',
        ],
        cons: [
          'No hypervisor or hardware tenant boundary between co-located applications sharing the same OS kernel.',
          'Lower fleet utilization when a single workload cannot saturate modern multi-core CPUs and PCIe 6.0 NVMe bandwidth.',
          'Provisioning and lifecycle isolation operate at physical server granularity rather than rapid VM or container slices.',
        ],
        tradeoffNote:
          'Delivers lowest tail latency and peak IOPS per watt, sacrificing multi-tenant workload consolidation and blast-radius isolation.',
        impactTags: ['Zero Hypervisor', 'Direct PF0', 'Lowest Jitter'],
        metrics: {
          latency: 5,
          iops: 5,
          cpuEfficiency: 5,
          isolation: 1,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          'virt-bare-metal-tenant',
          'host-user-app',
          'host-app-database-engine',
        ],
        bypassesEntityIds: [
          'virt-kvm-hypervisor',
          'virt-qemu-vmm',
          'virt-guest-vm',
          'virt-guest-kernel',
          'virt-guest-virtio-blk-driver',
          'virt-guest-nvme-vf-driver',
          'virt-vhost-backend',
          'virt-container-runtime',
          'virt-linux-namespaces',
          'virt-cgroup-v2-io',
          'virt-gpu-tenancy',
          'virt-gpu-passthrough-1to1',
          'virt-gpu-nvidia-mig',
          'virt-gpu-nvidia-vgpu-timeslice',
          'virt-gpu-amd-sriov-vf',
          'host-cpu-vmx-ept',
          'host-gpu-complex',
          'gpu-sm-tensor-cores',
          'gpu-mig-slice-array',
          'gpu-hbm3e-stacks',
          'gpu-dma-p2p-gds',
          'host-app-ai-framework',
        ],
        bypassReason:
          'Bare-metal single-tenant execution runs directly on host silicon with no KVM/QEMU hypervisor, guest VM, container cgroups, or GPU P2P accelerator stack in the storage path.',
        activatesBusIds: ['bus-baremetal-to-user-app'],
        bypassesBusIds: [
          'bus-user-app-to-container',
          'bus-virtio-blk-to-vhost',
          'bus-virtio-blk-to-kvm-exit',
          'bus-kvm-to-qemu-vmm',
          'bus-vhost-to-blkmq',
          'bus-guest-nvme-vf-to-vfio',
          'bus-guest-nvme-vf-to-secondary-ctrl',
          'bus-kvm-to-vmx-ept',
          'bus-cpu-core-to-vmx-ept',
          'bus-ai-framework-to-gds',
          'bus-ai-framework-to-gpu-tenancy',
          'bus-gpu-gds-to-rc-ports',
          'bus-gpu-p2p-to-pcie-switch',
        ],
        recommendedFlowIds: ['flow-baremetal-app-nvme'],
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588-595), Sec. 11.6 Table 11.7 (pp. 634-635)',
      },
      {
        id: 'container-cgroup',
        label: 'OS Containers + cgroup v2',
        shortLabel: 'Containers (cgroup v2)',
        tagline:
          'Shared host Linux kernel with namespace isolation and cgroup v2 io.max / io.weight QoS throttling at blk-mq.',
        pros: [
          'Near bare-metal I/O latency because containerized processes invoke the host kernel directly with zero VM-exits.',
          'Enforces per-tenant bandwidth/IOPS caps (io.max) and proportional weight sharing (io.weight) via unified cgroup v2.',
          'High microservice packing density and rapid OCI startup while preserving shared Page Cache hits when enabled.',
        ],
        cons: [
          'Shared host kernel widens the security blast radius and allows dirty-page writeback interference unless O_DIRECT is used.',
          'Requires traffic to pass through Linux blk-mq so cgroup v2 accounting applies—blocking SPDK and io_uring_cmd passthrough.',
          'OverlayFS copy-up metadata layers add extra VFS lookups and write amplification unless persistent volumes bypass overlay.',
        ],
        tradeoffNote:
          'High consolidation density with near-native speed and kernel I/O QoS, at the cost of a shared kernel boundary and mandatory blk-mq traversal.',
        impactTags: ['Shared Kernel', 'cgroup v2 QoS', 'High Density'],
        metrics: {
          latency: 4,
          iops: 4,
          cpuEfficiency: 4,
          isolation: 3,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          'virt-container-runtime',
          'virt-linux-namespaces',
          'virt-cgroup-v2-io',
          'host-user-app',
          'host-app-database-engine',
          'host-blk-mq',
        ],
        bypassesEntityIds: [
          'virt-bare-metal-tenant',
          'virt-kvm-hypervisor',
          'virt-qemu-vmm',
          'virt-guest-vm',
          'virt-guest-kernel',
          'virt-guest-virtio-blk-driver',
          'virt-guest-nvme-vf-driver',
          'virt-vhost-backend',
          'virt-gpu-tenancy',
          'virt-gpu-passthrough-1to1',
          'virt-gpu-nvidia-mig',
          'virt-gpu-nvidia-vgpu-timeslice',
          'virt-gpu-amd-sriov-vf',
          'host-cpu-vmx-ept',
          'host-gpu-complex',
          'gpu-sm-tensor-cores',
          'gpu-mig-slice-array',
          'gpu-hbm3e-stacks',
          'gpu-dma-p2p-gds',
          'host-app-ai-framework',
          'host-app-spdk-userspace',
        ],
        bypassReason:
          'OS containers share the host Linux kernel through namespaces and cgroup v2 io.max/io.weight without KVM/QEMU hypervisors, guest VMs, SPDK kernel-bypass, or GPU P2P hardware.',
        activatesBusIds: [
          'bus-user-app-to-container',
          'bus-container-to-namespaces',
          'bus-namespaces-to-vfs',
          'bus-container-to-cgroup-io',
          'bus-vfs-to-cgroup-io',
          'bus-cgroup-io-to-blkmq',
        ],
        bypassesBusIds: [
          'bus-baremetal-to-user-app',
          'bus-baremetal-to-spdk',
          'bus-spdk-to-vfio',
          'bus-spdk-to-nvme-bar0',
          'bus-virtio-blk-to-vhost',
          'bus-virtio-blk-to-kvm-exit',
          'bus-guest-nvme-vf-to-vfio',
          'bus-kvm-to-vmx-ept',
          'bus-cpu-core-to-vmx-ept',
          'bus-ai-framework-to-gds',
          'bus-gpu-gds-to-rc-ports',
        ],
        recommendedFlowIds: ['flow-container-cgroup-io'],
        flowParamOverrides: {
          'flow-container-cgroup-io': { cgroupPolicy: 'io-max-cap' },
        },
        sourceCitation:
          'book-systems-perf-2e Ch. 11 Sec. 11.3 & 11.3.1 Table 11.1 (pp. 605-609); Linux Kernel Documentation, "Control Group v2 — IO Controller"',
      },
      {
        id: 'vm-virtio',
        label: 'Guest VM — Paravirtualized virtio-blk / vhost',
        shortLabel: 'VM (virtio-blk)',
        tagline:
          'Hardware-virtualized Guest VM submitting shared-memory virtqueues via KVM ioeventfd and vhost into host blk-mq.',
        pros: [
          'Strong hypervisor isolation with seamless live VM migration, snapshots, thin provisioning, and hardware-agnostic guest drivers.',
          'vhost / vhost-user drains shared virtqueues outside QEMU to reduce user-space VMM context switches.',
          'Host hypervisor retains full storage-plane visibility for QoS rate-limiting, replication, and virtual disk encryption.',
        ],
        cons: [
          'Double storage stack traversal: Guest blk-mq → virtio-blk → KVM/vhost → Host blk-mq → Host nvme.ko.',
          'Virtqueue notify kicks and irqfd virtual interrupts incur VM-exits, scheduling jitter, and elevated p99 latency.',
          'Hides native NVMe protocol features (FDP, ZNS, direct VF BAR0) behind a generic paravirtualized block abstraction.',
        ],
        tradeoffNote:
          'Maximizes cloud operability (live migration, snapshots, storage overcommit) at the expense of double-stack CPU overhead and VM-exit latency.',
        impactTags: ['Live Migration', 'Double Stack', 'KVM + vhost'],
        metrics: {
          latency: 2,
          iops: 2,
          cpuEfficiency: 2,
          isolation: 4,
          wafEndurance: 3,
        },
        activatesEntityIds: [
          'virt-kvm-hypervisor',
          'virt-qemu-vmm',
          'virt-guest-kernel',
          'virt-guest-virtio-blk-driver',
          'virt-vhost-backend',
          'host-cpu-vmx-ept',
          'host-blk-mq',
          'host-nvme-driver',
        ],
        bypassesEntityIds: [
          'virt-bare-metal-tenant',
          'virt-guest-nvme-vf-driver',
          'virt-container-runtime',
          'virt-linux-namespaces',
          'virt-cgroup-v2-io',
          'virt-gpu-tenancy',
          'virt-gpu-passthrough-1to1',
          'virt-gpu-nvidia-mig',
          'virt-gpu-nvidia-vgpu-timeslice',
          'virt-gpu-amd-sriov-vf',
          'host-gpu-complex',
          'gpu-sm-tensor-cores',
          'gpu-mig-slice-array',
          'gpu-hbm3e-stacks',
          'gpu-dma-p2p-gds',
          'host-app-ai-framework',
          'host-app-spdk-userspace',
        ],
        bypassReason:
          'Paravirtualized virtio-blk routes guest block requests through KVM/QEMU and vhost into host blk-mq, bypassing direct SR-IOV VF passthrough, container cgroups, SPDK, and GPU P2P.',
        activatesBusIds: [
          'bus-guest-kernel-to-virtio-blk',
          'bus-virtio-blk-to-vhost',
          'bus-virtio-blk-to-kvm-exit',
          'bus-kvm-to-qemu-vmm',
          'bus-qemu-to-vhost',
          'bus-vhost-to-blkmq',
          'bus-vhost-to-kvm-irqfd',
          'bus-kvm-to-guest-kernel',
          'bus-kvm-to-vmx-ept',
          'bus-cpu-core-to-vmx-ept',
        ],
        bypassesBusIds: [
          'bus-baremetal-to-user-app',
          'bus-baremetal-to-spdk',
          'bus-spdk-to-vfio',
          'bus-spdk-to-nvme-bar0',
          'bus-guest-kernel-to-nvme-vf',
          'bus-guest-nvme-vf-to-vfio',
          'bus-guest-nvme-vf-to-secondary-ctrl',
          'bus-user-app-to-container',
          'bus-ai-framework-to-gds',
          'bus-gpu-gds-to-rc-ports',
        ],
        recommendedFlowIds: ['flow-vm-virtio-blk-io'],
        flowParamOverrides: {
          'flow-vm-virtio-blk-io': { backendMode: 'vhost-kernel' },
        },
        sourceCitation:
          'OASIS VIRTIO Version 1.2 Specification, Sec. 2.7 & Sec. 5.2; book-systems-perf-2e Ch. 11 Sec. 11.2.1-11.2.2 (pp. 588-595)',
      },
      {
        id: 'vm-sriov-vf',
        label: 'Guest VM — Direct NVMe SR-IOV VF via VFIO',
        shortLabel: 'VM (SR-IOV VF)',
        tagline:
          'Hardware-assigned NVMe Secondary Controller VF mapped directly into the Guest VM via VFIO—zero-VMM hot path and IOMMU Stage-2 isolation.',
        pros: [
          'Removes KVM/QEMU and host blk-mq from the I/O hot path so guest nvme.ko drives VF BAR0 at near bare-metal latency.',
          'Hardware IOMMU Stage-2 (GPA→HPA) translation and PCIe RID/ACS isolation prevent cross-tenant DMA snooping.',
          'Dedicated NVMe VQ/VI flexible resource slices and independent VF Function Level Reset (FLR) contain tenant faults.',
        ],
        cons: [
          'Live VM migration requires specialized VF state/dirty-page tracking or failover bonding compared to virtio-blk.',
          'Scale is bounded by the SSD controller hardware SR-IOV VF count and VQ/VI pools (NVMe Virt Mgmt Opcode 1Ch).',
          'Host OS storage software cannot intercept guest direct-to-VF DMA for host-side caching, snapshots, or software QoS.',
        ],
        tradeoffNote:
          'Combines strict hardware multi-tenant isolation with near-bare-metal NVMe performance, trading away simple live migration and host-side virtual disks.',
        impactTags: ['Zero-VMM Hot Path', 'SR-IOV VF + VFIO', 'Stage-2 IOMMU'],
        metrics: {
          latency: 4,
          iops: 5,
          cpuEfficiency: 4,
          isolation: 5,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          'virt-kvm-hypervisor',
          'virt-qemu-vmm',
          'virt-guest-kernel',
          'virt-guest-nvme-vf-driver',
          'host-kernel-vfio',
          'host-cpu-vmx-ept',
          'iommu-second-stage-tables',
          'pcie-sriov-vf-array',
          'pcie-sriov-capability',
          'nvme-primary-controller',
          'nvme-secondary-controller',
          'nvme-flex-resources-vqvi',
          'nvme-virt-mgmt-cmd',
        ],
        bypassesEntityIds: [
          'virt-bare-metal-tenant',
          'virt-guest-virtio-blk-driver',
          'virt-vhost-backend',
          'virt-container-runtime',
          'virt-linux-namespaces',
          'virt-cgroup-v2-io',
          'virt-gpu-tenancy',
          'virt-gpu-passthrough-1to1',
          'virt-gpu-nvidia-mig',
          'virt-gpu-nvidia-vgpu-timeslice',
          'virt-gpu-amd-sriov-vf',
          'host-gpu-complex',
          'gpu-sm-tensor-cores',
          'gpu-mig-slice-array',
          'gpu-hbm3e-stacks',
          'gpu-dma-p2p-gds',
          'host-app-ai-framework',
          'host-app-spdk-userspace',
          'host-vfs-page-cache',
          'host-blk-mq',
        ],
        bypassReason:
          'Direct SR-IOV VF assignment passes an NVMe Secondary Controller into the Guest VM via VFIO, bypassing host VFS, host blk-mq, virtio-blk/vhost emulation, container cgroups, and GPU P2P.',
        activatesBusIds: [
          'bus-guest-kernel-to-nvme-vf',
          'bus-guest-nvme-vf-to-vfio',
          'bus-guest-nvme-vf-to-secondary-ctrl',
          'bus-kvm-to-qemu-vmm',
          'bus-qemu-to-vfio',
          'bus-vfio-to-sriov-vf',
          'bus-kvm-to-vmx-ept',
          'bus-cpu-core-to-vmx-ept',
          'bus-kvm-to-guest-kernel',
          'bus-sriov-vf-to-secondary-ctrl',
        ],
        bypassesBusIds: [
          'bus-baremetal-to-user-app',
          'bus-baremetal-to-spdk',
          'bus-app-to-vfs',
          'bus-app-to-iouring-blkmq',
          'bus-vfs-to-blkmq',
          'bus-blkmq-to-nvme-drv',
          'bus-virtio-blk-to-vhost',
          'bus-virtio-blk-to-kvm-exit',
          'bus-vhost-to-blkmq',
          'bus-spdk-to-vfio',
          'bus-spdk-to-nvme-bar0',
          'bus-user-app-to-container',
          'bus-ai-framework-to-gds',
          'bus-gpu-gds-to-rc-ports',
        ],
        recommendedFlowIds: [
          'flow-vm-nvme-sriov-vf-io',
          'flow-nvme-virt-mgmt-provision',
          'flow-pcie-sriov-vf-assignment',
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 8.2.7.4 (pp. 775-777) & Sec. 5.2.14.3 (pp. 400-401); book-systems-perf-2e Ch. 11 Sec. 11.2.2 (p. 594)',
      },
      {
        id: 'gpu-gds-p2p',
        label: 'AI GPU Direct Storage (cuFile / BAR1 P2P)',
        shortLabel: 'AI GPU GDS P2P',
        tagline:
          'Direct PCIe Peer-to-Peer DMA from NVMe SSDs straight into GPU HBM3e via BAR1 across 1:1 passthrough, NVIDIA MIG, vGPU, or AMD SR-IOV VF.',
        pros: [
          'Eliminates CPU DDR5 bounce copies and extra PCIe root-port hops, multiplying NVMe-to-HBM3e AI checkpoint throughput.',
          'Frees host CPU cores and DDR5 memory channels from PyTorch DataLoader / DCP tensor staging bottlenecks.',
          'Supports multi-tenant GPU isolation models: 1:1 VFIO passthrough, NVIDIA MIG hardware slices, vGPU, and AMD MxGPU SR-IOV VFs.',
        ],
        cons: [
          'Requires P2P-friendly PCIe switch topology or ACS Direct Translated P2P—Root Complex bounce severely degrades bandwidth.',
          'GPU BAR1 aperture registration and cuFile-aware storage/filesystem drivers add deployment complexity.',
          'Optimized for large tensor/checkpoint bursts (64 KiB–4 MiB+) rather than tiny 4 KiB random transactional I/O.',
        ],
        tradeoffNote:
          'Maximizes AI training and checkpoint bandwidth directly into HBM3e with minimal CPU/DDR5 tax, requiring P2P-capable PCIe topology and cuFile integration.',
        impactTags: ['NVMe → HBM3e P2P', 'Zero CPU Bounce', '1:1 / MIG / AMD VF'],
        metrics: {
          latency: 4,
          iops: 4,
          cpuEfficiency: 5,
          isolation: 4,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          'virt-gpu-tenancy',
          'virt-gpu-passthrough-1to1',
          'virt-gpu-nvidia-mig',
          'virt-gpu-nvidia-vgpu-timeslice',
          'virt-gpu-amd-sriov-vf',
          'host-app-ai-framework',
          'host-user-app',
          'gpu-sm-tensor-cores',
          'gpu-mig-slice-array',
          'gpu-hbm3e-stacks',
          'gpu-dma-p2p-gds',
          'host-kernel-vfio',
        ],
        bypassesEntityIds: [
          'virt-bare-metal-tenant',
          'virt-guest-virtio-blk-driver',
          'virt-guest-nvme-vf-driver',
          'virt-vhost-backend',
          'virt-container-runtime',
          'virt-linux-namespaces',
          'virt-cgroup-v2-io',
          'host-app-spdk-userspace',
          'host-app-database-engine',
          'host-vfs-page-cache',
        ],
        bypassReason:
          'GPUDirect Storage (GDS) streams NVMe DMA payloads directly into GPU BAR1 HBM3e, bypassing host Page Cache bounce buffers, virtio-blk emulation, container cgroup storage paths, and SPDK CPU rings.',
        activatesBusIds: [
          'bus-ai-framework-to-gds',
          'bus-ai-framework-to-gpu-tenancy',
          'bus-app-cufile-to-gds',
          'bus-gpu-sm-to-hbm3e',
          'bus-gpu-hbm3e-to-gds',
          'bus-gpu-gds-to-rc-ports',
          'bus-gpu-p2p-to-pcie-switch',
          'bus-mig-slice-to-hbm3e',
          'bus-mig-slice-to-sm',
          'bus-gds-to-mig-slice',
          'bus-gpu-p1to1-to-vfio',
          'bus-gpu-p1to1-to-gpu-complex',
          'bus-gpu-mig-to-slice-array',
          'bus-gpu-vgpu-to-gpu-complex',
          'bus-gpu-amd-vf-to-vfio',
          'bus-gpu-amd-vf-to-rc-ports',
          'bus-gpu-amd-vf-to-slice-array',
        ],
        bypassesBusIds: [
          'bus-baremetal-to-user-app',
          'bus-baremetal-to-spdk',
          'bus-spdk-to-nvme-bar0',
          'bus-app-to-vfs',
          'bus-vfs-to-blkmq',
          'bus-db-to-vfs-odirect',
          'bus-db-to-blkmq-odirect',
          'bus-virtio-blk-to-vhost',
          'bus-vhost-to-blkmq',
          'bus-user-app-to-container',
        ],
        recommendedFlowIds: ['flow-gpudirect-p2p-nvme-read', 'flow-gpu-tenancy-models'],
        flowParamOverrides: {
          'flow-gpudirect-p2p-nvme-read': { acsDirectTranslated: true, sglBurstSize: '256k' },
          'flow-gpu-tenancy-models': { p2pMode: 'direct-gds-p2p' },
        },
        sourceCitation:
          'NVIDIA Magnum IO GPUDirect Storage Documentation, "cuFile API & BAR1 P2P Design Guide"; NVIDIA MIG User Guide; AMD Instinct Virtualization & MxGPU SR-IOV Documentation; pcie-base-6.0 Appendix A.1 (p. 1521)',
      },
    ],
  },
  {
    id: 'io-engine',
    order: 2,
    title: 'Host I/O Engine & Driver Path',
    shortTitle: 'I/O Engine',
    layerGroup: 'host-sw',
    summary:
      'Selects the software submission API and NVMe driver architecture—from portable POSIX syscalls and Linux io_uring rings to kernel-bypass SPDK, guest VF drivers, and cuFile GDS.',
    question: 'How does your application submit I/O requests to the NVMe drive?',
    whyItMatters:
      'The submission engine controls how many syscalls, context switches, and kernel queues sit between your application and the NVMe BAR0 doorbell register. Moving from synchronous POSIX calls to io_uring, io_uring_cmd, or user-space SPDK trades OS portability and cgroup accounting for millions of extra IOPS per core.',
    options: [
      {
        id: 'posix-sync',
        label: 'POSIX pread / pwrite via VFS & Filesystem',
        shortLabel: 'POSIX VFS',
        tagline:
          'Standard synchronous system calls traversing Linux VFS, filesystem metadata, blk-mq, and nvme.ko.',
        pros: [
          'Universal portability across every POSIX application, scripting runtime, and Linux filesystem (ext4, XFS).',
          'Integrates seamlessly with OS Page Cache read-ahead, writeback coalescing, permissions, and cgroup v2 QoS.',
          'Simplest programming model—standard blocking file descriptors with zero ring-buffer lifecycle code.',
        ],
        cons: [
          'Pays a full user↔kernel syscall context switch and thread blocking cost on every single I/O operation.',
          'Scales poorly to multi-million NVMe IOPS without large thread pools that trigger lock contention and cache thrashing.',
          'Cannot issue raw NVMe command-set directives (FDP placement IDs, ZNS Zone Append, or IOPOLL).',
        ],
        tradeoffNote:
          'Maximum software portability and operational simplicity, constrained in IOPS and tail latency by per-I/O syscall transitions.',
        impactTags: ['1 Syscall / IO', 'Full POSIX', 'VFS + blk-mq'],
        metrics: {
          latency: 2,
          iops: 1,
          cpuEfficiency: 2,
          isolation: 4,
          wafEndurance: 3,
        },
        activatesEntityIds: [
          'host-user-app',
          'host-app-database-engine',
          'host-vfs-page-cache',
          'host-blk-mq',
          'host-nvme-driver',
          'nvme-bar0-registers',
        ],
        bypassesEntityIds: [
          'host-app-spdk-userspace',
          'host-kernel-vfio',
          'virt-guest-nvme-vf-driver',
        ],
        bypassReason:
          'Synchronous POSIX pread/pwrite routes through Linux VFS, blk-mq, and nvme.ko, bypassing user-space SPDK drivers, VFIO passthrough, and guest NVMe VF drivers.',
        activatesBusIds: [
          'bus-app-to-vfs',
          'bus-vfs-to-blkmq',
          'bus-blkmq-to-nvme-drv',
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-rc',
          'bus-nvme-drv-to-bar0',
        ],
        bypassesBusIds: [
          'bus-app-to-iouring-blkmq',
          'bus-spdk-to-vfio',
          'bus-spdk-to-dram',
          'bus-spdk-to-nvme-bar0',
          'bus-app-cufile-to-gds',
          'bus-ai-framework-to-gds',
        ],
        flowParamOverrides: {
          'flow-baremetal-app-nvme': { ioStackMode: 'kernel-iouring' },
        },
        disabledWhen: [
          {
            when: { tenancy: ['gpu-gds-p2p'] },
            reason:
              'GPUDirect Storage requires cuFile BAR1 P2P DMA straight into GPU HBM3e; POSIX pread/pwrite targets host CPU buffers only.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { tenancy: ['vm-sriov-vf'] },
            reason:
              'Direct SR-IOV VF passthrough bypasses the host OS storage stack; I/O is driven inside the guest VM by its native nvme.ko VF driver.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.2.1 (p. 94), Ch. 8 Sec. 8.3.7 (p. 365); book-ostep Ch. 39 Sec. 39.2-39.6 (pp. 458-464)',
      },
      {
        id: 'io-uring',
        label: 'io_uring Block / FS Shared Rings',
        shortLabel: 'io_uring',
        tagline:
          'Asynchronous shared-memory SQ/CQ rings batching block or filesystem I/O with optional SQPOLL and IOPOLL.',
        pros: [
          'Batches many I/Os per io_uring_enter(2) call (or zero syscalls via SQPOLL) while retaining kernel memory protection.',
          'Supports pre-registered buffers (IORING_REGISTER_BUFFERS) and fixed files to remove per-I/O pinning overhead.',
          'Works seamlessly across bare-metal hosts, cgroup v2 containers, and host-side backends for virtio-blk VMs.',
        ],
        cons: [
          'Still traverses Linux blk-mq request allocation and filesystem extent lookup unless paired with io_uring_cmd.',
          'SQPOLL kernel worker threads consume extra CPU cores during bursty workloads if aggressively configured.',
          'Requires asynchronous event-loop application architecture instead of simple blocking threads.',
        ],
        tradeoffNote:
          'Best general-purpose Linux engine: amortizes syscall cost via shared rings while keeping filesystems, cgroup v2 QoS, and kernel safety.',
        impactTags: ['Shared Rings', 'SQPOLL / IOPOLL', 'Kernel Safe'],
        metrics: {
          latency: 4,
          iops: 4,
          cpuEfficiency: 4,
          isolation: 4,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          'host-user-app',
          'host-app-database-engine',
          'host-blk-mq',
          'host-nvme-driver',
          'nvme-bar0-registers',
        ],
        bypassesEntityIds: [
          'host-app-spdk-userspace',
          'host-kernel-vfio',
          'virt-guest-nvme-vf-driver',
        ],
        bypassReason:
          'Linux io_uring submits batched async requests through kernel shared rings into blk-mq and nvme.ko, bypassing user-space SPDK, VFIO passthrough, and guest SR-IOV VF drivers.',
        activatesBusIds: [
          'bus-app-to-iouring-blkmq',
          'bus-blkmq-to-nvme-drv',
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-rc',
          'bus-nvme-drv-to-bar0',
        ],
        bypassesBusIds: [
          'bus-spdk-to-vfio',
          'bus-spdk-to-dram',
          'bus-spdk-to-nvme-bar0',
          'bus-app-cufile-to-gds',
          'bus-ai-framework-to-gds',
        ],
        recommendedFlowIds: ['flow-io-uring-nvme-read'],
        flowParamOverrides: {
          'flow-baremetal-app-nvme': { ioStackMode: 'kernel-iouring' },
        },
        disabledWhen: [
          {
            when: { tenancy: ['vm-sriov-vf'] },
            reason:
              'Under SR-IOV VF passthrough, the host kernel io_uring path is bypassed in favor of the guest VM native NVMe VF driver.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { tenancy: ['gpu-gds-p2p'] },
            reason:
              'GPUDirect Storage requires cuFile BAR1 P2P registration rather than host-memory io_uring submission rings.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 5 Sec. 5.2.6 (pp. 217-220), Ch. 8 Sec. 8.3.9 (p. 406); Linux Kernel Documentation, io_uring_setup(2)',
      },
      {
        id: 'io-uring-cmd',
        label: 'io_uring_cmd /dev/ngXnY Passthrough',
        shortLabel: 'io_uring_cmd',
        tagline:
          'Async NVMe generic char-device passthrough (/dev/ngXnY) skipping VFS and blk-mq straight into nvme-core.',
        pros: [
          'Bypasses VFS, filesystems, and blk-mq bio/request translation while preserving Linux kernel IOMMU isolation and multi-process access.',
          'Submits native 64B NVMe commands and directives (FDP Placement IDs, ZNS Zone Append, KV Store/Retrieve) directly from user space.',
          'Approaches SPDK efficiency with fixed buffers and IOPOLL without unbinding the SSD from nvme.ko.',
        ],
        cons: [
          'Skipping blk-mq disables Linux cgroup v2 io.max / io.weight container I/O accounting and POSIX filesystems.',
          'Application must manage raw namespace LBA/zone/key allocation, sector alignment, and crash consistency itself.',
          'Requires Linux 5.19+ NVMe generic character device (/dev/ngXnY) and privileged or ACL-scoped access.',
        ],
        tradeoffNote:
          'Near-SPDK throughput and native NVMe command-set control inside the Linux kernel, sacrificing POSIX filesystems and blk-mq cgroup v2 throttling.',
        impactTags: ['Skips VFS & blk-mq', '/dev/ngXnY', 'Native NVMe Ops'],
        metrics: {
          latency: 5,
          iops: 5,
          cpuEfficiency: 4,
          isolation: 3,
          wafEndurance: 5,
        },
        activatesEntityIds: [
          'host-user-app',
          'host-app-database-engine',
          'host-nvme-driver',
          'nvme-bar0-registers',
        ],
        bypassesEntityIds: [
          'host-vfs-page-cache',
          'host-blk-mq',
          'host-app-spdk-userspace',
          'host-kernel-vfio',
          'virt-guest-nvme-vf-driver',
        ],
        bypassReason:
          'io_uring_cmd (/dev/ngXnY) dispatches raw NVMe commands straight to nvme-core, bypassing VFS, Page Cache, blk-mq, SPDK user-space drivers, and VFIO passthrough.',
        activatesBusIds: ['bus-nvme-drv-to-dram', 'bus-nvme-drv-to-rc', 'bus-nvme-drv-to-bar0'],
        bypassesBusIds: [
          'bus-app-to-vfs',
          'bus-vfs-to-blkmq',
          'bus-blkmq-to-nvme-drv',
          'bus-db-to-vfs-odirect',
          'bus-db-to-blkmq-odirect',
          'bus-spdk-to-vfio',
          'bus-spdk-to-dram',
          'bus-spdk-to-nvme-bar0',
        ],
        recommendedFlowIds: ['flow-baremetal-app-nvme'],
        flowParamOverrides: {
          'flow-baremetal-app-nvme': { ioStackMode: 'kernel-iouring' },
          'flow-io-uring-nvme-read': { completionMode: 'iopoll' },
        },
        disabledWhen: [
          {
            when: { tenancy: ['container-cgroup'] },
            reason:
              'io_uring_cmd (/dev/ngXnY) bypasses blk-mq, which disables Linux cgroup v2 io.max / io.weight container I/O enforcement.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { tenancy: ['vm-virtio'] },
            reason:
              'Paravirtualized virtio-blk relies on host blk-mq and vhost block backends rather than raw /dev/ngXnY NVMe passthrough.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { tenancy: ['vm-sriov-vf'] },
            reason:
              'Under SR-IOV VF passthrough, the host kernel is bypassed on the data path; commands are issued by the guest native NVMe VF driver.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { tenancy: ['gpu-gds-p2p'] },
            reason:
              'GPUDirect Storage uses cuFile BAR1 P2P registration to DMA into GPU HBM3e rather than host-memory io_uring_cmd rings.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
        ],
        sourceCitation:
          'Linux Kernel Documentation, "io_uring passthrough (IORING_OP_URING_CMD / /dev/ngXnY)"; book-systems-perf-2e Ch. 8 Sec. 8.3.9 (p. 406)',
      },
      {
        id: 'spdk-pmd',
        label: 'SPDK User-Space Polled-Mode Driver (VFIO)',
        shortLabel: 'SPDK PMD',
        tagline:
          'Zero-syscall user-space NVMe driver bound via VFIO, ringing BAR0 doorbells directly from pinned reactor cores.',
        pros: [
          'Bypasses the entire OS kernel storage path (syscalls, VFS, blk-mq, nvme.ko, and IRQ handlers) for sub-10 µs latency.',
          'Scales linearly to 10M+ IOPS per CPU core with lockless per-core SQ/CQ pairs and pinned huge-page DMA pools.',
          'Direct user-space control over CMB SQ push, SGL descriptors, FDP placement IDs, and custom I/O scheduling.',
        ],
        cons: [
          'Dedicates pinned reactor CPU cores at 100% busy-poll utilization even during idle periods, hurting power efficiency.',
          'Unbinding the SSD from nvme.ko to vfio-pci removes Linux filesystems, Page Cache, and cgroup v2 visibility.',
          'Requires IOMMU-enabled VFIO binding, pre-allocated hugetlbfs memory, and SPDK library integration.',
        ],
        tradeoffNote:
          'Absolute peak IOPS and lowest tail latency via complete kernel bypass, paid for with 100%-polled CPU cores and loss of OS storage services.',
        impactTags: ['Zero Kernel Path', 'Direct BAR0', 'Peak IOPS'],
        metrics: {
          latency: 5,
          iops: 5,
          cpuEfficiency: 1,
          isolation: 2,
          wafEndurance: 5,
        },
        activatesEntityIds: [
          'host-app-spdk-userspace',
          'host-kernel-vfio',
          'nvme-bar0-registers',
        ],
        bypassesEntityIds: [
          'host-vfs-page-cache',
          'host-blk-mq',
          'host-nvme-driver',
          'host-kernel-dma-api-iommu',
          'host-kernel-irq-msix',
          'virt-guest-nvme-vf-driver',
        ],
        bypassReason:
          'SPDK binds the NVMe PCIe device via VFIO straight into user space, bypassing Linux VFS, Page Cache, blk-mq, nvme.ko, kernel DMA API, and kernel MSI-X IRQ handlers.',
        activatesBusIds: [
          'bus-baremetal-to-spdk',
          'bus-spdk-to-vfio',
          'bus-spdk-to-dram',
          'bus-spdk-to-nvme-bar0',
        ],
        bypassesBusIds: [
          'bus-app-to-vfs',
          'bus-app-to-iouring-blkmq',
          'bus-vfs-to-blkmq',
          'bus-blkmq-to-nvme-drv',
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-rc',
          'bus-nvme-drv-to-bar0',
          'bus-nvme-drv-to-dma-api',
          'bus-dma-api-to-iommu',
          'bus-irq-kernel-to-nvme-drv',
          'bus-msix-router-to-irq-kernel',
          'bus-db-to-vfs-odirect',
          'bus-db-to-blkmq-odirect',
        ],
        recommendedFlowIds: ['flow-baremetal-app-nvme'],
        flowParamOverrides: {
          'flow-baremetal-app-nvme': { ioStackMode: 'spdk-polled' },
        },
        disabledWhen: [
          {
            when: { tenancy: ['container-cgroup'] },
            reason:
              'SPDK unbinds the NVMe drive via VFIO and skips blk-mq, preventing Linux cgroup v2 container I/O quotas from governing traffic.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { tenancy: ['vm-virtio'] },
            reason:
              'Paravirtualized virtio-blk VMs submit guest virtqueues into KVM/vhost rather than direct host SPDK reactor ownership.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { tenancy: ['vm-sriov-vf'] },
            reason:
              'Under SR-IOV VF passthrough, the NVMe VF is bound directly into the Guest VM for its native guest nvme.ko driver.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { tenancy: ['gpu-gds-p2p'] },
            reason:
              'GPUDirect Storage requires the cuFile P2P engine to register GPU BAR1 HBM3e DMA targets rather than host-DRAM SPDK buffers.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
        ],
        sourceCitation:
          'SPDK NVMe Driver Documentation (spdk.io/doc/nvme.html); Linux Kernel Documentation, "VFIO - Virtual Function I/O"; book-systems-perf-2e Ch. 5 Sec. 5.2.4 (p. 177)',
      },
      {
        id: 'guest-native-vf',
        label: 'Guest Native nvme.ko VF Driver',
        shortLabel: 'Guest nvme.ko VF',
        tagline:
          'Unmodified NVMe driver inside the Guest VM directly ringing an assigned SR-IOV VF BAR0 with zero hypervisor hot-path exits.',
        pros: [
          'Runs standard upstream Guest OS NVMe drivers with native multi-queue SQ/CQ parallelism and namespace isolation.',
          'Zero KVM VM-exit on SQ/CQ ring updates and Shadow Doorbell writes; IOMMU Stage-2 enforces hardware DMA boundaries.',
          'Offloads nearly 100% of guest I/O CPU cycles from the host hypervisor.',
        ],
        cons: [
          'Requires a hardware-provisioned PCIe SR-IOV Virtual Function (NVMe Secondary Controller) bound via VFIO.',
          'Guest Admin privileges are scoped strictly to the assigned VF—firmware updates and SR-IOV management stay on PF0.',
          'Requires VF FLR quiescing and NVMe Secondary Controller offline/online transitions during VM lifecycle changes.',
        ],
        tradeoffNote:
          'Delivers native NVMe throughput inside a hardware-isolated Guest VM, exclusively available under SR-IOV VF passthrough tenancy.',
        impactTags: ['Guest Direct BAR0', 'Zero VMM Exit', 'SR-IOV VF Only'],
        metrics: {
          latency: 4,
          iops: 5,
          cpuEfficiency: 4,
          isolation: 5,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          'virt-guest-kernel',
          'virt-guest-nvme-vf-driver',
          'host-kernel-vfio',
          'nvme-bar0-registers',
          'nvme-secondary-controller',
          'pcie-sriov-vf-array',
        ],
        bypassesEntityIds: [
          'host-vfs-page-cache',
          'host-blk-mq',
          'host-app-spdk-userspace',
          'virt-guest-virtio-blk-driver',
          'virt-vhost-backend',
        ],
        bypassReason:
          'Guest native nvme.ko drives an assigned NVMe SR-IOV VF directly through VFIO, bypassing host VFS, host blk-mq, virtio-blk/vhost emulation, and host SPDK.',
        activatesBusIds: [
          'bus-guest-kernel-to-nvme-vf',
          'bus-guest-nvme-vf-to-vfio',
          'bus-guest-nvme-vf-to-secondary-ctrl',
          'bus-vfio-to-sriov-vf',
        ],
        bypassesBusIds: [
          'bus-app-to-vfs',
          'bus-app-to-iouring-blkmq',
          'bus-vfs-to-blkmq',
          'bus-blkmq-to-nvme-drv',
          'bus-spdk-to-vfio',
          'bus-spdk-to-nvme-bar0',
          'bus-virtio-blk-to-vhost',
          'bus-vhost-to-blkmq',
        ],
        recommendedFlowIds: ['flow-vm-nvme-sriov-vf-io', 'flow-nvme-virt-mgmt-provision'],
        disabledWhen: [
          {
            when: { tenancy: ['bare-metal', 'container-cgroup', 'vm-virtio', 'gpu-gds-p2p'] },
            reason:
              'Guest native nvme.ko VF driver runs inside a Guest VM and requires Direct NVMe SR-IOV VF passthrough tenancy.',
            reconcileTo: { tenancy: 'vm-sriov-vf' },
          },
        ],
        sourceCitation:
          'nvme-base-2.4 Sec. 8.2.7.4 (pp. 775-777); pcie-base-6.0 Sec. 9.3.3; book-systems-perf-2e Ch. 11 Sec. 11.2.2 & 11.2.4 (pp. 594, 598)',
      },
      {
        id: 'cufile-gds',
        label: 'cuFile / GPUDirect Storage P2P Engine',
        shortLabel: 'cuFile GDS',
        tagline:
          'GPU-aware storage engine (libcufile + nvidia-fs) programming NVMe SGLs directly to GPU BAR1 HBM3e physical addresses.',
        pros: [
          'Streams AI training datasets and multi-terabyte model checkpoints straight between NVMe SSDs and GPU HBM3e.',
          'Integrates cleanly with PyTorch Distributed Checkpoint (DCP / torch.cuda.gds) while keeping filesystem metadata intact.',
          'Saturates multiple PCIe 6.0 NVMe drives per GPU without saturating host DDR5 channels or CPU cores.',
        ],
        cons: [
          'Exclusive to AI GPU Direct Storage deployments with BAR1-mapped GPUs and cuFile-capable storage stacks.',
          'Falls back to slower host-DRAM compatibility bounce copies if PCIe topology or ACS blocks direct P2P.',
          'Requires explicit GPU buffer registration (cuFileBufRegister) prior to zero-copy I/O submission.',
        ],
        tradeoffNote:
          'Purpose-built zero-bounce NVMe-to-HBM3e streaming engine for AI clusters, strictly coupled to GPU GDS tenancy.',
        impactTags: ['libcufile + BAR1', 'HBM3e DMA', 'AI Checkpoints'],
        metrics: {
          latency: 4,
          iops: 4,
          cpuEfficiency: 5,
          isolation: 4,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          'host-app-ai-framework',
          'host-user-app',
          'gpu-dma-p2p-gds',
          'gpu-hbm3e-stacks',
          'host-nvme-driver',
          'nvme-bar0-registers',
        ],
        bypassesEntityIds: [
          'host-vfs-page-cache',
          'host-app-spdk-userspace',
          'host-app-database-engine',
          'virt-guest-nvme-vf-driver',
        ],
        bypassReason:
          'cuFile GPUDirect Storage programs NVMe DMA straight into GPU BAR1 HBM3e memory, bypassing host OS Page Cache buffers, SPDK user-space CPU rings, and guest NVMe VF drivers.',
        activatesBusIds: [
          'bus-ai-framework-to-gds',
          'bus-app-cufile-to-gds',
          'bus-gpu-hbm3e-to-gds',
          'bus-gpu-gds-to-rc-ports',
          'bus-gpu-p2p-to-pcie-switch',
          'bus-nvme-drv-to-dram',
          'bus-nvme-drv-to-rc',
          'bus-nvme-drv-to-bar0',
        ],
        bypassesBusIds: [
          'bus-app-to-vfs',
          'bus-vfs-to-blkmq',
          'bus-spdk-to-vfio',
          'bus-spdk-to-dram',
          'bus-spdk-to-nvme-bar0',
        ],
        recommendedFlowIds: ['flow-gpudirect-p2p-nvme-read', 'flow-gpu-tenancy-models'],
        flowParamOverrides: {
          'flow-gpudirect-p2p-nvme-read': { acsDirectTranslated: true, sglBurstSize: '256k' },
        },
        disabledWhen: [
          {
            when: { tenancy: ['bare-metal', 'container-cgroup', 'vm-virtio', 'vm-sriov-vf'] },
            reason:
              'cuFile / GPUDirect Storage requires the AI GPU Direct Storage (BAR1 P2P) tenancy model to register GPU HBM3e targets.',
            reconcileTo: { tenancy: 'gpu-gds-p2p' },
          },
        ],
        sourceCitation:
          'NVIDIA Magnum IO GPUDirect Storage Documentation, "cuFile API & BAR1 P2P Design Guide"; PyTorch Distributed Checkpoint (DCP) Documentation; pcie-base-6.0 Appendix A.1 (p. 1521)',
      },
    ],
  },
  {
    id: 'buffer-mode',
    order: 3,
    title: 'App Buffer & Caching Mode',
    shortTitle: 'Buffer Mode',
    layerGroup: 'host-sw',
    summary:
      'Determines whether application payloads copy through the OS Page Cache, bypass it via aligned O_DIRECT, or stream from pre-registered pinned DMA pools.',
    question: 'How are data buffers cached and pinned in host or GPU memory?',
    whyItMatters:
      'Choosing between the OS Page Cache, O_DIRECT, and pre-registered pinned DMA pools decides whether every I/O copies through kernel DRAM or streams zero-copy to the controller. It directly shapes cache-hit latency, tail-latency predictability, and compatibility with ZNS or kernel-bypass engines.',
    options: [
      {
        id: 'page-cache',
        label: 'OS Buffered Page Cache',
        shortLabel: 'Page Cache',
        tagline:
          'Kernel DRAM page cache offering sub-microsecond read hits, sequential read-ahead, and dirty-page writeback coalescing.',
        pros: [
          'Serves hot working sets directly from host DDR5/LLC without touching PCIe or NAND media.',
          'Automatically coalesces small unaligned writes and performs kernel read-ahead for sequential scans.',
          'Removes strict sector/IU alignment requirements from application buffer code.',
        ],
        cons: [
          'Extra kernel↔user memory copy burns CPU cycles, pollutes LLC, and doubles DRAM footprint alongside app caches.',
          'Asynchronous dirty-page writeback bursts cause unpredictable tail-latency spikes unless bounded by fsync(2).',
          'Incompatible with kernel-bypass engines (SPDK, io_uring_cmd, cuFile GDS) and non-LBA/sequential command sets (ZNS, KV).',
        ],
        tradeoffNote:
          'Ideal for hot read-heavy POSIX workloads and unaligned small I/O, trading away zero-copy efficiency and deterministic write latency.',
        impactTags: ['RAM Read Hits', 'Kernel Copy', 'Writeback Jitter'],
        metrics: {
          latency: 3,
          iops: 2,
          cpuEfficiency: 2,
          isolation: 3,
          wafEndurance: 3,
        },
        activatesEntityIds: ['host-vfs-page-cache'],
        activatesBusIds: ['bus-app-to-vfs', 'bus-vfs-to-blkmq'],
        recommendedFlowIds: ['flow-cpu-cache-coherence-dma'],
        disabledWhen: [
          {
            when: { 'io-engine': ['spdk-pmd'] },
            reason:
              'SPDK runs entirely in user space via VFIO and cannot use the Linux kernel OS Page Cache.',
            reconcileTo: { 'io-engine': 'posix-sync' },
          },
          {
            when: { 'io-engine': ['io-uring-cmd'] },
            reason:
              'io_uring_cmd (/dev/ngXnY) bypasses VFS and the OS Page Cache to deliver raw NVMe commands straight to nvme-core.',
            reconcileTo: { 'io-engine': 'io-uring' },
          },
          {
            when: { 'io-engine': ['cufile-gds'] },
            reason:
              'cuFile GPUDirect Storage transfers data directly between NVMe and GPU BAR1 HBM3e, explicitly bypassing host OS Page Cache bounce buffers.',
            reconcileTo: { tenancy: 'bare-metal', 'io-engine': 'posix-sync' },
          },
          {
            when: { 'command-set': ['zns-zones'] },
            reason:
              'Zoned Namespaces (ZNS) enforce strict sequential zone write pointers incompatible with out-of-order OS Page Cache dirty writeback.',
            reconcileTo: { 'command-set': 'nvm-standard' },
          },
          {
            when: { 'command-set': ['kv-store'] },
            reason:
              'NVMe Key-Value (CSI 01h) addresses variable-length keys rather than fixed-size 4 KiB LBA pages managed by the OS Page Cache.',
            reconcileTo: { 'command-set': 'nvm-standard' },
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 3 Sec. 3.2.13 (p. 149), Ch. 8 Sec. 8.3.7-8.3.12 (pp. 405-408); book-ostep Ch. 40 (pp. 475-485)',
      },
      {
        id: 'o-direct',
        label: 'O_DIRECT Unbuffered Direct I/O',
        shortLabel: 'O_DIRECT',
        tagline:
          'Bypasses OS Page Cache to DMA straight between sector/IU-aligned application buffers (e.g., DB buffer pool) and NVMe storage.',
        pros: [
          'Eliminates double buffering and prevents bulk scans from evicting hot database or application caches.',
          'Delivers deterministic write ordering and predictable p99 latency without kernel dirty-page flush stalls.',
          'Compatible with cgroup v2 containers, Guest VMs, and ZNS/FDP-aware storage engines.',
        ],
        cons: [
          'Still invokes per-I/O get_user_pages() (GUP) pinning and scatterlist DMA mapping unless paired with registered buffers.',
          'Requires strict buffer address, file offset, and transfer length alignment to LBA sector / SSD Indirection Unit boundaries.',
          'Disables OS sequential read-ahead—applications must manage their own async prefetching.',
        ],
        tradeoffNote:
          'Predictable zero-cache-pollution I/O for databases and ZNS/FDP engines, paying strict alignment rules and per-I/O page pinning.',
        impactTags: ['No Page Cache', 'Sector / IU Aligned', 'Predictable p99'],
        metrics: {
          latency: 4,
          iops: 4,
          cpuEfficiency: 3,
          isolation: 4,
          wafEndurance: 4,
        },
        activatesEntityIds: ['host-dram-memory'],
        bypassesEntityIds: ['host-vfs-page-cache'],
        bypassReason:
          'O_DIRECT unbuffered I/O bypasses the Linux OS Page Cache to avoid double-buffering copies and unpredictable dirty-page writeback.',
        activatesBusIds: ['bus-db-to-blkmq-odirect'],
        bypassesBusIds: ['bus-app-to-vfs', 'bus-vfs-to-blkmq'],
        recommendedFlowIds: ['flow-cpu-cache-coherence-dma'],
        disabledWhen: [
          {
            when: { 'io-engine': ['spdk-pmd'] },
            reason:
              'SPDK operates on pre-allocated huge-page DMA pools (spdk_dma_malloc) rather than Linux kernel O_DIRECT file descriptors.',
            reconcileTo: { 'io-engine': 'io-uring' },
          },
          {
            when: { 'io-engine': ['cufile-gds'] },
            reason:
              'cuFile GPUDirect Storage requires pre-registered pinned GPU BAR1 VRAM buffers (cuFileBufRegister) rather than host O_DIRECT buffers.',
            reconcileTo: { tenancy: 'bare-metal', 'io-engine': 'io-uring' },
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 8 Sec. 8.3.8 (pp. 366-367) & Sec. 8.4.1 (p. 372); Linux Kernel Documentation, open(2) O_DIRECT',
      },
      {
        id: 'pinned-zero-copy',
        label: 'Pre-Registered / Pinned Zero-Copy DMA',
        shortLabel: 'Pinned Zero-Copy',
        tagline:
          'Long-lived pinned DMA pools (IORING_REGISTER_BUFFERS, spdk_dma_malloc huge-pages, or GPU BAR1 VRAM) eliminating per-I/O page pinning.',
        pros: [
          'Removes per-I/O get_user_pages() (GUP), kernel copies, and repeated DMA map/unmap overhead from the hot path.',
          'Keeps persistent IOMMU and BAR1 mappings resident for minimal IOTLB misses and peak PCIe 6.0 throughput.',
          'Essential zero-copy foundation for SPDK huge-page rings, io_uring_cmd fixed buffers, and GPU BAR1 Direct Storage.',
        ],
        cons: [
          'Pinned pages cannot be swapped or dynamically reclaimed by the OS VM subsystem, requiring upfront RAM/VRAM budgeting.',
          'Requires explicit buffer-pool registration, alignment, and ownership management inside the application runtime.',
          'Unsupported by legacy synchronous POSIX pread/pwrite syscalls.',
        ],
        tradeoffNote:
          'Lowest CPU cost per I/O and true zero-copy DMA via upfront memory pinning, sacrificing dynamic OS memory elasticity.',
        impactTags: ['Zero Per-IO GUP', 'Pinned DMA Pool', 'Max Throughput'],
        metrics: {
          latency: 5,
          iops: 5,
          cpuEfficiency: 5,
          isolation: 4,
          wafEndurance: 5,
        },
        activatesEntityIds: ['host-dram-memory'],
        bypassesEntityIds: ['host-vfs-page-cache'],
        bypassReason:
          'Pre-registered pinned zero-copy DMA pools bypass the OS Page Cache and per-I/O page pinning, streaming payloads straight between registered memory and the NVMe DMA engine.',
        bypassesBusIds: ['bus-app-to-vfs', 'bus-vfs-to-blkmq', 'bus-db-to-vfs-odirect'],
        recommendedFlowIds: ['flow-cpu-cache-coherence-dma'],
        disabledWhen: [
          {
            when: { 'io-engine': ['posix-sync'] },
            reason:
              'Synchronous POSIX pread/pwrite cannot leverage pre-registered pinned DMA pools; switch to io_uring, io_uring_cmd, SPDK, Guest VF, or cuFile GDS.',
            reconcileTo: { 'io-engine': 'io-uring' },
          },
        ],
        sourceCitation:
          'Linux Kernel Documentation, io_uring_register(2) (IORING_REGISTER_BUFFERS); SPDK Memory Management (spdk.io/doc/memory.html); NVIDIA GDS cuFileBufRegister Guide',
      },
    ],
  },
  {
    id: 'memory-iommu',
    order: 4,
    title: 'Page Size & IOMMU DMA Translation',
    shortTitle: 'Memory & IOMMU',
    layerGroup: 'host-hw',
    summary:
      'Configures CPU/IOMMU page granularity (4 KiB vs. 2 MiB Huge Pages) and DMA remapping isolation—from strict per-I/O unmaps to identity passthrough, VFIO domains, and Stage-2 + ATS.',
    question: 'What page size and IOMMU DMA translation isolate device memory access?',
    whyItMatters:
      'Every PCIe DMA transfer from the SSD must resolve virtual or guest addresses to physical RAM through the host IOMMU and TLB hierarchy. Larger 2 MiB huge pages, persistent VFIO domains, or PCIe ATS caches sharply cut page-walk overhead while balancing strict per-I/O hardware DMA containment.',
    options: [
      {
        id: '4k-iommu-strict',
        label: '4 KiB Base Pages + Strict IOMMU',
        shortLabel: '4K + Strict IOMMU',
        tagline:
          'Default 4 KiB OS pages with strict per-I/O kernel IOMMU IOVA map/unmap and synchronous IOTLB invalidation.',
        pros: [
          'Strongest host-kernel DMA isolation: synchronously revokes device IOVA access on completion to prevent rogue DMA.',
          'Zero huge-page reservation or fragmentation overhead—works out of the box on standard Linux distributions.',
          'Matches 4 KiB NVMe PRP page granularity naturally without wasting memory on small buffers.',
        ],
        cons: [
          'Per-I/O IOMMU page-table teardown and synchronous IOTLB invalidation can cut high-IOPS NVMe performance by 20–40%.',
          'Small 4 KiB TLB/IOTLB reach causes heavy radix page-table walks across multi-GB storage buffer pools.',
          'Unsuitable for SPDK huge-page VFIO domains, SR-IOV Stage-2 guest DMA, or large GPU BAR1 GDS apertures.',
        ],
        tradeoffNote:
          'Default defense-in-depth host DMA safety with zero pre-allocation, paying the highest IOTLB/TLB walk and map/unmap CPU cost.',
        impactTags: ['Strict DMA Unmap', 'High IOTLB Cost', '4 KiB Pages'],
        metrics: {
          latency: 2,
          iops: 2,
          cpuEfficiency: 2,
          isolation: 5,
          wafEndurance: 3,
        },
        activatesEntityIds: [...CORE_HOST_HW_ENTITIES, 'host-kernel-dma-api-iommu'],
        bypassesEntityIds: ['iommu-second-stage-tables', 'pcie-ats-pri'],
        bypassReason:
          'Host 4 KiB strict IOMMU relies on dynamic first-stage kernel DMA API IOVA mappings without Stage-2 guest translation tables or endpoint PCIe ATS caches.',
        activatesBusIds: ['bus-nvme-drv-to-dma-api', 'bus-dma-api-to-iommu'],
        bypassesBusIds: [
          'bus-vfio-to-iommu-stage2',
          'bus-iommu-to-stage2-tables',
          'bus-iommu-stage2-to-ats',
          'bus-ats-pri-to-iommu',
        ],
        recommendedFlowIds: ['flow-iommu-dma-translation'],
        flowParamOverrides: {
          'flow-iommu-dma-translation': { atsHit: false },
        },
        disabledWhen: [
          {
            when: { 'io-engine': ['spdk-pmd'] },
            reason:
              'SPDK pins 2 MiB huge-page DMA pools into a persistent VFIO IOMMU domain rather than using dynamic 4 KiB kernel DMA API maps.',
            reconcileTo: { 'io-engine': 'io-uring' },
          },
          {
            when: { tenancy: ['vm-sriov-vf'] },
            reason:
              'Direct SR-IOV VF guest passthrough requires IOMMU Stage-2 (GPA→HPA) translation tables rather than host-only 4 KiB strict mappings.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { tenancy: ['gpu-gds-p2p'] },
            reason:
              'GPUDirect Storage maps large contiguous GPU BAR1 P2P apertures requiring huge-page VFIO IOMMU or Stage-2 ATS mappings rather than 4 KiB per-I/O unmaps.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
        ],
        sourceCitation:
          'book-csapp-3e Ch. 9 Sec. 9.7.1 Fig. 9.22 (pp. 862-863); Linux Kernel Documentation, "Dynamic DMA Mapping Guide"; pcie-base-6.0 Sec. 10.1 (p. 1469)',
      },
      {
        id: '2m-huge-iommu-pt',
        label: '2 MiB Huge Pages + iommu=pt Identity',
        shortLabel: '2M Huge + iommu=pt',
        tagline:
          '512× larger TLB/IOTLB coverage with identity-mapped DMA passthrough (iommu=pt) removing per-I/O IOTLB invalidations.',
        pros: [
          'Dramatically cuts CPU TLB misses and eliminates per-I/O IOMMU map/unmap lock contention at multi-million IOPS.',
          'Lets Linux io_uring, io_uring_cmd, and container workloads saturate PCIe 6.0 NVMe bandwidth with minimal CPU tax.',
          'Reduces scatterlist fragmentation by keeping 2 MiB physically contiguous buffer spans.',
        ],
        cons: [
          'Identity passthrough (iommu=pt) disables per-device hardware DMA address filtering—a rogue endpoint can reach any host RAM.',
          'Incompatible with VFIO user-space SPDK or SR-IOV VM passthrough, which require enforced IOMMU domains.',
          'Requires 2 MiB huge-page provisioning and raises minimum memory allocation granularity.',
        ],
        tradeoffNote:
          'Huge TLB and DMA-mapping performance boost for trusted bare-metal and container hosts, trading away per-device hardware DMA containment.',
        impactTags: ['512x TLB Reach', 'Zero IOTLB Flush', 'Identity DMA'],
        metrics: {
          latency: 5,
          iops: 5,
          cpuEfficiency: 5,
          isolation: 2,
          wafEndurance: 4,
        },
        activatesEntityIds: [...CORE_HOST_HW_ENTITIES],
        bypassesEntityIds: [
          'host-kernel-dma-api-iommu',
          'iommu-second-stage-tables',
          'pcie-ats-pri',
        ],
        bypassReason:
          'Identity-mapped iommu=pt passes host physical addresses directly through the Root Complex without dynamic per-I/O IOMMU page-table updates, Stage-2 guest tables, or endpoint ATS lookups.',
        bypassesBusIds: [
          'bus-nvme-drv-to-dma-api',
          'bus-dma-api-to-iommu',
          'bus-vfio-to-iommu-stage2',
          'bus-iommu-to-stage2-tables',
          'bus-iommu-stage2-to-ats',
          'bus-ats-pri-to-iommu',
        ],
        recommendedFlowIds: ['flow-cpu-cache-coherence-dma'],
        disabledWhen: [
          {
            when: { 'io-engine': ['spdk-pmd'] },
            reason:
              'SPDK binds NVMe devices via VFIO, which requires an active VFIO IOMMU domain rather than kernel iommu=pt identity passthrough.',
            reconcileTo: { 'io-engine': 'io-uring-cmd' },
          },
          {
            when: { tenancy: ['vm-sriov-vf'] },
            reason:
              'Direct SR-IOV VF guest passthrough requires hardware IOMMU Stage-2 (GPA→HPA) isolation and cannot run under host iommu=pt identity mode.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
        ],
        sourceCitation:
          'book-systems-perf-2e Ch. 7 Sec. 7.2.4 (pp. 308-310); Linux Kernel Documentation, "Intel VT-d / AMD-Vi iommu=pt"; pcie-base-6.0 Sec. 10.1 (p. 1469)',
      },
      {
        id: '2m-huge-vfio-iommu',
        label: '2 MiB Huge Pages + VFIO IOMMU Domain',
        shortLabel: '2M Huge + VFIO',
        tagline:
          'Pinned hugetlbfs or GPU BAR1 pools pre-mapped once into a hardware-isolated VFIO IOMMU domain—ideal for SPDK & GDS.',
        pros: [
          'Combines full hardware IOMMU DMA isolation with zero hot-path map/unmap overhead via upfront VFIO_IOMMU_MAP_DMA.',
          '2 MiB superpage entries collapse multi-GB SPDK buffer pools and GPU BAR1 apertures into tiny IOTLB footprints.',
          'Prevents user-space drivers from crafting arbitrary physical-address DMA outside explicitly pinned pools.',
        ],
        cons: [
          'Requires upfront hugetlbfs huge-page pool allocation or BAR1 aperture pinning before I/O begins.',
          'Dynamic pool expansion or memory hot-unplug requires heavyweight VFIO remap ioctls.',
          'Unavailable for legacy synchronous POSIX pread/pwrite file I/O.',
        ],
        tradeoffNote:
          'Optimal balance for SPDK and GPUDirect Storage: static upfront VFIO pinning gives full hardware DMA containment with zero hot-path translation tax.',
        impactTags: ['VFIO IOMMU', 'Zero Hot Unmap', '2M Superpages'],
        metrics: {
          latency: 5,
          iops: 5,
          cpuEfficiency: 4,
          isolation: 5,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          ...CORE_HOST_HW_ENTITIES,
          'iommu-second-stage-tables',
          'host-kernel-vfio',
        ],
        bypassesEntityIds: ['host-kernel-dma-api-iommu'],
        bypassReason:
          'VFIO programs persistent 2 MiB huge-page DMA mappings directly into IOMMU translation tables at setup time, bypassing per-I/O Linux kernel DMA API map/unmap calls.',
        activatesBusIds: ['bus-vfio-to-iommu-stage2', 'bus-iommu-to-stage2-tables'],
        bypassesBusIds: ['bus-nvme-drv-to-dma-api', 'bus-dma-api-to-iommu'],
        recommendedFlowIds: ['flow-iommu-dma-translation'],
        flowParamOverrides: {
          'flow-iommu-dma-translation': { atsHit: true },
        },
        disabledWhen: [
          {
            when: { 'io-engine': ['posix-sync'] },
            reason:
              'Synchronous POSIX pread/pwrite relies on dynamic kernel DMA API mappings rather than static VFIO huge-page IOMMU domains.',
            reconcileTo: { 'io-engine': 'spdk-pmd' },
          },
        ],
        sourceCitation:
          'Linux Kernel Documentation, "VFIO - Virtual Function I/O" (VFIO_IOMMU_MAP_DMA); pcie-base-6.0 Sec. 10.1 (pp. 1469-1474)',
      },
      {
        id: '2m-guest-stage2-ats',
        label: '2 MiB Guest Huge Pages + EPT & IOMMU Stage-2 + ATS',
        shortLabel: 'Guest Stage-2 + ATS',
        tagline:
          'Hardware-nested CPU EPT/NPT and IOMMU Stage-2 (GPA→HPA) DMA translation accelerated by endpoint PCIe ATS caching.',
        pros: [
          'Allows direct Guest-to-NVMe/GPU DMA using Guest Physical Addresses (GPA) with hardware Stage-2 containment and zero VMM bounce.',
          'PCIe ATS caches translated HPAs inside the endpoint ATC, cutting Root Complex IOMMU page-table walks on hot queues.',
          '2 MiB guest huge pages shrink 2D nested EPT × Stage-2 page-walk penalties dramatically.',
        ],
        cons: [
          'Only applies to virtualized VM or virtualized GPU P2P topologies using guest address spaces.',
          'Requires ATS Invalidation Request/Completion broadcasts whenever guest memory is unmapped or ballooned.',
          'Depends on endpoint PCIe ATS/PASID support and switch ACS Direct Translated P2P enablement.',
        ],
        tradeoffNote:
          'Essential hardware virtualization acceleration for SR-IOV VMs and translated P2P, minimizing nested page-walk cost via 2 MiB pages and ATS.',
        impactTags: ['EPT + Stage-2', 'PCIe ATS / ATC', 'GPA → HPA HW'],
        metrics: {
          latency: 4,
          iops: 5,
          cpuEfficiency: 4,
          isolation: 5,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          ...CORE_HOST_HW_ENTITIES,
          'host-cpu-vmx-ept',
          'iommu-second-stage-tables',
          'pcie-ats-pri',
          'pcie-pasid',
        ],
        bypassesEntityIds: ['host-kernel-dma-api-iommu'],
        bypassReason:
          'Hardware-virtualized Stage-2 translation uses CPU EPT/NPT, IOMMU Stage-2 tables, and endpoint PCIe ATS caches rather than host first-stage kernel DMA API maps.',
        activatesBusIds: [
          'bus-vfio-to-iommu-stage2',
          'bus-iommu-to-stage2-tables',
          'bus-iommu-stage2-to-ats',
          'bus-ats-pri-to-iommu',
          'bus-ats-pri-to-tl',
          'bus-pasid-to-tl',
          'bus-pasid-to-ats-pri',
        ],
        bypassesBusIds: ['bus-nvme-drv-to-dma-api', 'bus-dma-api-to-iommu'],
        recommendedFlowIds: ['flow-iommu-dma-translation'],
        flowParamOverrides: {
          'flow-vm-nvme-sriov-vf-io': { atsMode: 'ats-enabled' },
          'flow-iommu-dma-translation': { atsHit: true },
        },
        disabledWhen: [
          {
            when: { tenancy: ['bare-metal', 'container-cgroup'] },
            reason:
              'Guest EPT/NPT and IOMMU Stage-2 GPA→HPA translation only apply to virtualized VMs or virtualized GPU P2P topologies.',
            reconcileTo: { tenancy: 'vm-sriov-vf' },
          },
        ],
        sourceCitation:
          'pcie-base-6.0 Ch. 10 Sec. 10.1-10.3 (pp. 1469-1498), Sec. 6.12.4 (pp. 753-754); book-systems-perf-2e Ch. 11 Sec. 11.2.2 Fig. 11.6 (pp. 589-594)',
      },
    ],
  },
  {
    id: 'completion',
    order: 5,
    title: 'Completion Notification Mode',
    shortTitle: 'Completion',
    layerGroup: 'host-hw',
    summary:
      'Controls how host CPUs detect completed 16B NVMe CQEs—balancing idle power efficiency (MSI-X) against sub-microsecond polled tail latency and zero-exit Posted VF interrupts.',
    question: 'How should the CPU detect completed NVMe commands?',
    whyItMatters:
      'Completion delivery trades idle CPU power against single-I/O tail latency across MSI-X interrupts, adaptive hybrid IOPOLL, CQE Phase-Tag busy polling, and zero-exit Posted VF interrupts. Interrupts let idle cores sleep at the cost of a few microseconds per wakeup, whereas polling burns CPU cycles for sub-10 µs jitter.',
    options: [
      {
        id: 'msix-irq',
        label: 'MSI-X Interrupts + OS SoftIRQ',
        shortLabel: 'MSI-X IRQ',
        tagline:
          'Controller posts MSI-X memory-write interrupts (with optional THR/TIME coalescing) routed through IRTE to core-affine kernel ISRs.',
        pros: [
          'Lowest idle CPU utilization and server power draw—cores enter deep C-states until the SSD signals completed CQEs.',
          'NVMe Interrupt Coalescing (Features 08h/09h: THR & TIME) amortizes ISR entry cost under heavy burst throughput.',
          'Per-queue MSI-X vector affinity routes each NVMe CQ interrupt back to the submitting CPU core for cache warmth.',
        ],
        cons: [
          'MSI-X TLP traversal, IRTE validation, APIC delivery, and kernel ISR wakeup add ~3–8 µs to single-I/O latency.',
          'High-IOPS uncoalesced traffic can trigger interrupt storms, whereas aggressive coalescing widens tail latency.',
          'Incompatible with SPDK user-space polled-mode reactors.',
        ],
        tradeoffNote:
          'Best idle CPU efficiency and power profile for general-purpose workloads, paying interrupt-delivery latency on the hot path.',
        impactTags: ['Zero Idle Burn', 'THR/TIME Coalesce', 'Core-Affine ISR'],
        metrics: {
          latency: 2,
          iops: 3,
          cpuEfficiency: 5,
          isolation: 4,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          'nvme-io-cq',
          'nvme-msix-coalescing',
          'pcie-msix-table',
          'rc-msix-router',
          'host-kernel-irq-msix',
        ],
        activatesBusIds: [
          'bus-iocq-to-coalescing',
          'bus-coalescing-to-msix',
          'bus-tl-to-msix',
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-irq-kernel',
          'bus-msix-router-to-cpu-core',
          'bus-irq-kernel-to-nvme-drv',
        ],
        recommendedFlowIds: [
          'flow-nvme-io-sq-cq-doorbell',
          'flow-root-complex-iommu-ats-msix',
        ],
        flowParamOverrides: {
          'flow-io-uring-nvme-read': { completionMode: 'msix' },
          'flow-nvme-io-sq-cq-doorbell': { coalescingMode: 'coalesced' },
        },
        disabledWhen: [
          {
            when: { 'io-engine': ['spdk-pmd'] },
            reason:
              'SPDK user-space polled-mode drivers mask MSI-X interrupts and poll CQE Phase Tags directly in user space.',
            reconcileTo: { 'io-engine': 'io-uring' },
          },
        ],
        sourceCitation:
          'nvme-pcie-transport Sec. 3.5.1.1 (p. 15); nvme-base-2.4 Sec. 5.2.26.1.7 (Feature 08h); pcie-base-6.0 Sec. 6.1.4 & 7.9.10 (pp. 664, 1227-1229)',
      },
      {
        id: 'hybrid-iopoll',
        label: 'Hybrid blk-mq / io_uring IOPOLL',
        shortLabel: 'Hybrid IOPOLL',
        tagline:
          'Adaptive completion polling (IORING_SETUP_IOPOLL / blk-mq hybrid poll) reaping CQEs without IRQ entry while sleeping when idle.',
        pros: [
          'Eliminates MSI-X ISR entry and scheduler wakeup latency (~3–6 µs saved) on active poll queues.',
          'Backs off and sleeps when queues drain—avoiding 100% idle CPU burn of dedicated SPDK busy-poll cores.',
          'Operates cleanly inside Linux kernel boundaries with io_uring, io_uring_cmd, containers, and cuFile GDS.',
        ],
        cons: [
          'Consumes higher active CPU cycles during sustained polling bursts than coalesced MSI-X interrupts.',
          'Requires configuring dedicated NVMe poll queues (nvme.poll_queues) separate from IRQ-backed queues.',
          'Not supported by synchronous POSIX pread/pwrite, SPDK reactors, or paravirtualized virtio-blk VMs.',
        ],
        tradeoffNote:
          'Practical low-latency middle ground: trims interrupt overhead under load without permanently burning CPU cores at idle.',
        impactTags: ['No Hot-Path IRQ', 'Adaptive Sleep', 'Low p99 Latency'],
        metrics: {
          latency: 4,
          iops: 4,
          cpuEfficiency: 3,
          isolation: 4,
          wafEndurance: 4,
        },
        activatesEntityIds: ['nvme-io-cq'],
        bypassesEntityIds: ['nvme-msix-coalescing', 'rc-msix-router', 'host-kernel-irq-msix'],
        bypassReason:
          'Hybrid IOPOLL assigns poll-mode NVMe Completion Queues that detect CQE Phase Tags in cache-coherent memory without triggering MSI-X coalescing timers, IRTE routing, or kernel IRQ handlers.',
        bypassesBusIds: [
          'bus-iocq-to-coalescing',
          'bus-coalescing-to-msix',
          'bus-tl-to-msix',
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-irq-kernel',
          'bus-irq-kernel-to-nvme-drv',
          'bus-dma-to-cpu-irq',
        ],
        flowParamOverrides: {
          'flow-io-uring-nvme-read': { completionMode: 'iopoll' },
        },
        disabledWhen: [
          {
            when: { 'io-engine': ['posix-sync'] },
            reason:
              'Synchronous POSIX pread/pwrite blocks waiting for kernel IRQ wakeup and cannot use io_uring / blk-mq IOPOLL.',
            reconcileTo: { 'io-engine': 'io-uring' },
          },
          {
            when: { 'io-engine': ['spdk-pmd'] },
            reason:
              'SPDK runs continuous user-space CQE Phase-Tag busy polling rather than kernel blk-mq / io_uring hybrid IOPOLL.',
            reconcileTo: { 'io-engine': 'io-uring-cmd' },
          },
          {
            when: { tenancy: ['vm-virtio'] },
            reason:
              'Paravirtualized virtio-blk delivers completions via KVM irqfd virtual interrupts rather than direct NVMe poll queues.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
        ],
        sourceCitation:
          'Linux Kernel Documentation, io_uring_setup(2) (IORING_SETUP_IOPOLL) & blk-mq Hybrid Polling; book-systems-perf-2e Ch. 9 Sec. 9.4.3 (pp. 488-489)',
      },
      {
        id: 'phase-tag-poll',
        label: 'Pure CQE Phase-Tag (P) Busy Poll',
        shortLabel: 'Phase-Tag Poll',
        tagline:
          'Tight CPU spin-loop checking CQE DW3 Bit 16 (Phase Tag P) in LLC/DRAM with zero interrupts for minimum tail latency.',
        pros: [
          'Absolute lowest latency and tightest p99.99 jitter—detects DMA-posted CQEs via DDIO LLC hits in nanoseconds.',
          'Zero MSI-X, IRTE, or x2APIC interrupt overhead and zero ISR cache-line eviction.',
          'Ideal match for lockless SPDK reactor cores sustaining multi-million IOPS per core.',
        ],
        cons: [
          'Burns 100% of pinned CPU cores even when no I/O is in flight, severely hurting energy efficiency and multi-tenancy.',
          'Incompatible with blocking POSIX syscalls, cuFile GDS completion workflows, and virtio-blk VMs.',
          'Requires NUMA-local DDIO placement so controller CQE DMA lands in the polling core’s socket LLC.',
        ],
        tradeoffNote:
          'Unmatched sub-10 µs tail latency via direct CQE Phase-Tag polling, traded for 100% dedicated CPU core utilization.',
        impactTags: ['CQE DW3.P Bit', 'Zero IRQs', '100% Core Burn'],
        metrics: {
          latency: 5,
          iops: 5,
          cpuEfficiency: 1,
          isolation: 3,
          wafEndurance: 4,
        },
        activatesEntityIds: ['nvme-io-cq'],
        bypassesEntityIds: [
          'nvme-msix-coalescing',
          'pcie-msix-table',
          'rc-msix-router',
          'host-kernel-irq-msix',
        ],
        bypassReason:
          'Pure Phase-Tag busy polling masks MSI-X interrupts entirely and reaps completed 16B CQEs by inspecting CQE DW3 Bit 16 (P) directly in cache-coherent memory.',
        bypassesBusIds: [
          'bus-iocq-to-coalescing',
          'bus-coalescing-to-msix',
          'bus-tl-to-msix',
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-irq-kernel',
          'bus-msix-router-to-cpu-core',
          'bus-irq-kernel-to-nvme-drv',
          'bus-dma-to-cpu-irq',
        ],
        flowParamOverrides: {
          'flow-baremetal-app-nvme': { ioStackMode: 'spdk-polled' },
        },
        disabledWhen: [
          {
            when: { 'io-engine': ['posix-sync'] },
            reason:
              'Synchronous POSIX pread/pwrite blocks in kernel space and cannot run a pure CQE Phase-Tag busy-poll loop.',
            reconcileTo: { 'io-engine': 'spdk-pmd' },
          },
          {
            when: { 'io-engine': ['cufile-gds'] },
            reason:
              'cuFile GPUDirect Storage coordinates NVMe-to-GPU BAR1 completions via kernel/hybrid paths rather than CPU user-space Phase-Tag busy loops.',
            reconcileTo: { tenancy: 'bare-metal', 'io-engine': 'spdk-pmd' },
          },
          {
            when: { tenancy: ['vm-virtio'] },
            reason:
              'Paravirtualized virtio-blk VMs do not expose hardware NVMe Completion Queue Phase-Tag rings directly to guest CPUs.',
            reconcileTo: { tenancy: 'bare-metal', 'io-engine': 'spdk-pmd' },
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Rev 2.4, Sec. 4.2.1 Fig. 99 (p. 145) & Sec. 4.2.4; SPDK NVMe Polled-Mode Documentation',
      },
      {
        id: 'posted-vf-msix',
        label: 'Posted VF MSI-X (APICv / AVIC)',
        shortLabel: 'Posted VF MSI-X',
        tagline:
          'IOMMU Interrupt Remapping injects SR-IOV VF MSI-X straight into a running Guest vCPU Posted-Interrupt Request (PIR) bitmap with zero VM-exit.',
        pros: [
          'Eliminates hypervisor VM-exits on every VF completion interrupt—bringing virtualized completion latency near bare-metal.',
          'Preserves idle CPU power efficiency inside Guest VMs while scaling cleanly across dozens of isolated SR-IOV VFs.',
          'Hardware IRTE validation blocks guest interrupt spoofing across multi-tenant VFs.',
        ],
        cons: [
          'Exclusively available for directly assigned SR-IOV Virtual Functions (vm-sriov-vf) on APICv/AVIC-capable CPUs.',
          'If the target Guest vCPU is preempted or halted, KVM still wakes it via a host notification vector.',
          'Requires irq_set_vcpu_affinity() synchronization across VFIO, KVM, and IOMMU Posted-Interrupt Descriptors.',
        ],
        tradeoffNote:
          'Near-bare-metal, low-power completion delivery for multi-tenant SR-IOV VMs by delivering VF MSI-X directly to guest vCPUs with zero VM-exit.',
        impactTags: ['Zero VM-Exit IRQ', 'APICv / AVIC', 'IRTE Validated'],
        metrics: {
          latency: 4,
          iops: 4,
          cpuEfficiency: 5,
          isolation: 5,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          'nvme-io-cq',
          'nvme-msix-coalescing',
          'pcie-msix-table',
          'rc-msix-router',
          'host-kernel-irq-msix',
          'virt-kvm-hypervisor',
          'host-cpu-vmx-ept',
        ],
        activatesBusIds: [
          'bus-iocq-to-coalescing',
          'bus-coalescing-to-msix',
          'bus-tl-to-msix',
          'bus-rc-ports-to-msix-router',
          'bus-msix-router-to-irq-kernel',
          'bus-irq-kernel-to-kvm-posted',
        ],
        bypassesBusIds: ['bus-irq-kernel-to-nvme-drv', 'bus-vhost-to-kvm-irqfd'],
        recommendedFlowIds: [
          'flow-vm-nvme-sriov-vf-io',
          'flow-root-complex-iommu-ats-msix',
        ],
        flowParamOverrides: {
          'flow-vm-nvme-sriov-vf-io': { postedIrq: true },
        },
        disabledWhen: [
          {
            when: { tenancy: ['bare-metal', 'container-cgroup', 'vm-virtio', 'gpu-gds-p2p'] },
            reason:
              'Posted VF MSI-X (APICv / AVIC) delivers hardware SR-IOV VF interrupts straight into a Guest vCPU and requires the Direct NVMe SR-IOV VF VM tenancy model.',
            reconcileTo: { tenancy: 'vm-sriov-vf' },
          },
        ],
        sourceCitation:
          'Intel VT-d Architecture (Posted Interrupts / PIR); AMD AVIC; Linux Kernel Documentation, "SMP IRQ Affinity & KVM APICv/AVIC"; pcie-base-6.0 Sec. 6.1.4.4 (p. 664)',
      },
    ],
  },
];
