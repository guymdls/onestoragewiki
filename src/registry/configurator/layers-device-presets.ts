import type { StackLayerDefinition, StackPreset } from '../../schema/atlas';

/**
 * Root domains outside the PCIe NVMe storage stack configurator focus.
 * They cleanly dim or hide when any PCIe NVMe preset/custom stack is active,
 * while remaining 100% visible in "Show All" mode.
 */
export const excludedEntityIds: string[] = ['hbf-cube-device'];

/**
 * Core PCIe NVMe platform leaf entities always active across every valid
 * Layers 1–9 configuration. Ancestor container entities are promoted
 * automatically by resolveActiveStackProfile(), keeping optional siblings
 * cleanly governed by layer options.
 */
export const baseActiveEntityIds: string[] = [
  // Host CPU, DDR5 memory, and Root Complex core silicon
  'host-cpu-core',
  'host-cpu-cache-llc',
  'host-mmu-tlb',
  'host-imc-ddr5',
  'host-dram-memory',
  'rc-host-bridge',
  'host-dma-engine',
  'rc-root-ports',
  'rc-pch-southbridge',

  // PCIe 6.0 transport core fabric & endpoint layers
  'pcie-switch-domain',
  'pcie-retimer-phy',
  'pcie-edsff-connector',
  'pcie-config-space',
  'pcie-aer-engine',
  'pcie-transaction-layer',
  'pcie-data-link-layer',
  'pcie-phy-flit-64gt',

  // NVMe PCIe controller, admin/IO queues & DMA descriptor engine
  'nvme-bar0-registers',
  'nvme-pcie-config-space',
  'nvme-admin-sq',
  'nvme-admin-cq',
  'nvme-io-sq',
  'nvme-cmd-arbiter',
  'nvme-io-cq',
  'nvme-prp-sgl-dma',
  'nvme-aer-cdq',

  // NVMe storage hierarchy core leaf (promotes NVM Set -> Endurance Group -> Domain)
  'nvme-namespace',

  // SSD controller SoC, FTL L2P mapping, LDPC ECC & 3D NAND hierarchy
  'ssd-host-frontend',
  'ssd-axi-noc-crossbar',
  'ssd-embedded-cores',
  'ssd-l2p-mapping-table',
  'ssd-ecc-ldpc-engine',
  'ssd-nand-channel-ctrl',
  'ssd-nor-spi-boot',
  'nand-page',

  // Inline AES-XTS-256 data-at-rest crypto & TCG Opal TPer baseline
  'crypto-xts-aes-engine',
  'tcg-session-manager',
  'tcg-admin-sp',
  'tcg-locking-sp',
];

/**
 * Core buses always active whenever their endpoints are active and not
 * explicitly bypassed by a selected option.
 */
export const baseActiveBusIds: string[] = [
  // Host CPU <-> Cache <-> DDR5 <-> Root Complex
  'bus-cpu-to-tlb',
  'bus-tlb-to-dram',
  'bus-cpu-core-to-llc',
  'bus-llc-to-imc-ddr5',
  'bus-imc-to-dram-ddr5',
  'bus-llc-to-rc-host-bridge',
  'bus-rc-ports-to-dma',
  'bus-rc-bridge-to-pch',

  // PCIe 6.0 Root Port -> Link -> Endpoint Transaction Layer
  'bus-rc-to-pcie-switch',
  'bus-rc-ports-to-switch',
  'bus-switch-to-phy',
  'bus-switch-to-retimer',
  'bus-retimer-to-edsff',
  'bus-edsff-to-endpoint',
  'bus-phy-to-dll',
  'bus-dll-to-tl',
  'bus-tl-to-config',
  'bus-tl-to-aer',

  // NVMe Controller <-> Queues <-> Namespace Hierarchy
  'bus-pcie-tl-to-bar0',
  'bus-pcie-cfg-to-nvme-cfg',
  'bus-nvme-cfg-to-ctrl',
  'bus-bar0-to-ctrl',
  'bus-bar0-to-subsystem',
  'bus-ctrl-to-asq',
  'bus-ctrl-to-acq',
  'bus-ctrl-to-iosq',
  'bus-ctrl-to-iocq',
  'bus-iosq-to-arbiter',
  'bus-arbiter-to-prp-dma',
  'bus-ctrl-to-prp-dma',
  'bus-prp-dma-to-pcie-tl',
  'bus-ctrl-to-aer-cdq',
  'bus-ctrl-to-eg',
  'bus-ctrl-to-ftl',
  'bus-ctrl-to-crypto',
  'bus-ctrl-to-ns',
  'bus-eg-to-domain',
  'bus-eg-to-nvmset',
  'bus-nvmset-to-ns',

  // SSD SoC Front-End <-> AXI NoC <-> LDPC <-> 3D NAND
  'bus-prp-dma-to-hfe',
  'bus-hfe-to-axi-noc',
  'bus-cores-to-axi-noc',
  'bus-cores-to-ftl',
  'bus-ftl-to-l2p',
  'bus-ftl-to-nandctrl',
  'bus-axi-noc-to-ldpc',
  'bus-axi-noc-to-nandctrl',
  'bus-ldpc-to-nandctrl',
  'bus-nandctrl-to-pkg',
  'bus-pkg-to-die',
  'bus-nandctrl-to-die',
  'bus-die-to-plane',
  'bus-plane-to-block',
  'bus-block-to-page',
  'bus-nor-spi-to-cores',
  'bus-crypto-to-ldpc',

  // TCG Opal & AES-XTS-256 key control
  'bus-ctrl-to-tcg-sess',
  'bus-tcg-sess-to-admin',
  'bus-tcg-sess-to-locking',
  'bus-locking-to-xts',
  'bus-admin-to-xts',
];

export const layers: StackLayerDefinition[] = [
  {
    id: 'pcie-security',
    order: 6,
    title: 'PCIe 6.0 Transport, Topology & Security',
    shortTitle: 'PCIe & Security',
    layerGroup: 'interconnect',
    summary:
      'Choose how PCIe 6.0 lanes connect the Host Root Complex to the EDSFF NVMe drive—direct endpoint link, PCIe Switch ACS peer-to-peer DMA, or confidential SR-IOV + IDE + SPDM/DICE attestation.',
    defaultOptionId: 'pcie-standard-x4',
    options: [
      {
        id: 'pcie-standard-x4',
        label: 'PCIe Gen5/6 x4 Direct Endpoint',
        shortLabel: 'Gen6 x4 Direct',
        tagline: 'Standard direct-attached E1.S/E3.S link with 256B Flit FEC and AER error logging.',
        pros: [
          'Lowest wire-to-wire hop latency by avoiding PCIe switch forwarding stages and cryptographic TLP wrapping',
          'Hardware 3-way interleaved FEC and 8-byte Flit CRC keep 64 GT/s PAM4 links reliable with selective Nak replay',
          'Full AER v3 Flit 14-DW header logging and Role-Based Error Reporting simplify fleet diagnostics',
        ],
        cons: [
          'No hardware SR-IOV Virtual Function partitioning for direct multi-tenant VM passthrough',
          'No PCIe switch fabric for direct NVMe-to-GPU BAR1 peer-to-peer DMA without host traversal',
          'Link traffic travels in cleartext across the physical PCIe trace without IDE AES-GCM protection',
        ],
        tradeoffNote:
          'Direct-attached PCIe 6.0 x4 delivers up to ~32 GB/s per direction via 256B Flit framing, lightweight FEC, and AER fault escalation with minimum silicon hop latency. It omits switch-level ACS peer routing, SR-IOV VF demuxing, IDE link encryption, and DOE/SPDM cryptographic attestation—ideal for trusted single-tenant hosts.',
        impactTags: ['64 GT/s PAM4', '256B Flit FEC', 'Lowest Hop Latency'],
        metrics: {
          latency: 5,
          iops: 4,
          cpuEfficiency: 4,
          isolation: 3,
          wafEndurance: 3,
        },
        activatesEntityIds: [
          'pcie-switch-domain',
          'pcie-retimer-phy',
          'pcie-edsff-connector',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-config-space',
          'pcie-aer-engine',
        ],
        bypassesEntityIds: [
          'pcie-acs',
          'pcie-sriov-vf-array',
          'pcie-sriov-capability',
          'pcie-ide-engine',
          'pcie-doe-mailbox',
          'pcie-pasid',
          'nvme-primary-controller',
          'nvme-secondary-controller',
          'nvme-flex-resources-vqvi',
          'nvme-virt-mgmt-cmd',
          'nvme-lockdown-sanitize',
        ],
        bypassReason:
          'Direct PCIe Gen5/6 x4 endpoint mode bypasses switch ACS P2P redirection, SR-IOV VF partitioning, IDE AES-GCM link encryption, and DOE/SPDM attestation.',
        activatesBusIds: [
          'bus-rc-to-pcie-switch',
          'bus-rc-ports-to-switch',
          'bus-switch-to-phy',
          'bus-phy-to-dll',
          'bus-dll-to-tl',
          'bus-tl-to-config',
          'bus-tl-to-aer',
        ],
        bypassesBusIds: [
          'bus-gpu-p2p-to-pcie-switch',
          'bus-switch-to-acs',
          'bus-acs-redirect-to-iommu',
          'bus-tl-to-ide',
          'bus-config-to-doe',
          'bus-doe-to-spdm',
          'bus-mctp-to-spdm',
          'bus-endpoint-to-sriov',
          'bus-config-to-sriov-cap',
          'bus-sriov-cap-to-vf-array',
          'bus-sriov-to-nvme-ctrl',
          'bus-sriov-pf-to-primary-ctrl',
          'bus-sriov-vf-to-secondary-ctrl',
        ],
        recommendedFlowIds: ['flow-pcie6-flit-tlp-acknak', 'flow-pcie-aer-error-escalation'],
        flowParamOverrides: {
          'flow-pcie6-flit-tlp-acknak': { replayMode: 'selective', sharedFc: true },
          'flow-pcie-aer-error-escalation': { flitModeAer: true, rberEnabled: true },
        },
        disabledWhen: [
          {
            when: { tenancy: ['vm-sriov-vf'] },
            reason:
              'Direct SR-IOV VF guest assignment requires SR-IOV PF/VF hardware capabilities and isolated ARI/VF BARs enabled by PCIe 6.0 SR-IOV + IDE + SPDM.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { tenancy: ['gpu-gds-p2p'] },
            reason:
              'GPUDirect Storage (GDS) P2P DMA straight into GPU BAR1 HBM3e requires a PCIe Switch + ACS Direct P2P (or SR-IOV/IDE switch fabric) topology rather than a standalone direct endpoint.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Sections 4.2.3, 4.2.6, 6.2 & 7.8.4 (pp. 340–356, 444–450, 1109–1119); OCP Datacenter NVMe SSD Specification v2.8, Section 5 & Section 10.1–10.7 (pp. 212–216, 232–238)',
      },
      {
        id: 'pcie-p2p-switch-acs',
        label: 'PCIe 6.0 Switch + ACS Direct P2P',
        shortLabel: 'Switch + ACS P2P',
        tagline:
          'Routes NVMe DMA TLPs directly into GPU BAR1 HBM3e across a PCIe switch without CPU DDR5 bounce.',
        pros: [
          'Streams NVMe payloads straight to GPU BAR1 via ACS Direct Translated P2P (AT=10b), freeing Host DDR5 bandwidth and CPU cores',
          'Scales high-fanout NVMe JBOG / AI HGX trays behind a shared PCIe 6.0 switch fabric with PAM4 signal retimers',
          'Supports ATS Address Translation Cache lookups so switch downstream ports forward pre-translated P2P TLPs safely',
        ],
        cons: [
          'Adds ~150–250 ns PCIe switch cut-through latency and retimer power/BOM cost vs. direct CPU lanes',
          'Misconfigured ACS P2P Request Redirect bits silently force traffic upstream through Host IOMMU/DDR5 bounce',
          'Does not enable per-VM SR-IOV VF hardware partitioning or IDE link encryption on its own',
        ],
        tradeoffNote:
          'Placing NVMe drives and AI GPUs beneath a PCIe 6.0 switch with ACS Direct Translated P2P (ACS Control Direct Translated P2P Enable + ATS AT=10b) allows controller MWr64 TLPs to land straight inside GPU BAR1 apertures. You trade switch latency and topology complexity for multi-hundred-GB/s aggregate AI checkpoint throughput with near-zero CPU memory traffic.',
        impactTags: ['NVMe ↔ GPU BAR1', 'ACS AT=10b P2P', 'Zero DDR5 Bounce'],
        metrics: {
          latency: 4,
          iops: 5,
          cpuEfficiency: 5,
          isolation: 3,
          wafEndurance: 3,
        },
        activatesEntityIds: [
          'pcie-switch-domain',
          'pcie-acs',
          'pcie-retimer-phy',
          'pcie-edsff-connector',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-config-space',
          'pcie-aer-engine',
          'pcie-ats-pri',
        ],
        bypassesEntityIds: [
          'pcie-sriov-vf-array',
          'pcie-sriov-capability',
          'pcie-ide-engine',
          'pcie-doe-mailbox',
          'pcie-pasid',
          'nvme-primary-controller',
          'nvme-secondary-controller',
          'nvme-flex-resources-vqvi',
          'nvme-virt-mgmt-cmd',
          'nvme-lockdown-sanitize',
        ],
        bypassReason:
          'PCIe Switch + ACS P2P focuses on high-throughput peer-to-peer DMA without SR-IOV VF multi-tenancy, IDE TLP encryption, or SPDM/DOE hardware attestation.',
        activatesBusIds: [
          'bus-rc-ports-to-switch',
          'bus-gpu-p2p-to-pcie-switch',
          'bus-switch-to-acs',
          'bus-acs-redirect-to-iommu',
          'bus-ats-pri-to-iommu',
          'bus-ats-pri-to-tl',
          'bus-switch-to-retimer',
          'bus-retimer-to-edsff',
          'bus-edsff-to-endpoint',
          'bus-switch-to-phy',
        ],
        bypassesBusIds: [
          'bus-tl-to-ide',
          'bus-config-to-doe',
          'bus-doe-to-spdm',
          'bus-mctp-to-spdm',
          'bus-endpoint-to-sriov',
          'bus-config-to-sriov-cap',
          'bus-sriov-cap-to-vf-array',
          'bus-sriov-to-nvme-ctrl',
          'bus-sriov-pf-to-primary-ctrl',
          'bus-sriov-vf-to-secondary-ctrl',
        ],
        recommendedFlowIds: ['flow-gpudirect-p2p-nvme-read', 'flow-pcie6-flit-tlp-acknak'],
        flowParamOverrides: {
          'flow-gpudirect-p2p-nvme-read': { acsDirectTranslated: true, sglBurstSize: '256k' },
          'flow-gpu-tenancy-models': { p2pMode: 'direct-gds-p2p' },
        },
        disabledWhen: [
          {
            when: { tenancy: ['vm-sriov-vf'] },
            reason:
              'Multi-tenant SR-IOV VF guest assignment requires SR-IOV Extended Capabilities, VF BARs, and NVMe Secondary Controllers enabled in the PCIe 6.0 SR-IOV + IDE + SPDM profile.',
            reconcileTo: { tenancy: 'gpu-gds-p2p' },
          },
          {
            when: { tenancy: ['vm-virtio'] },
            reason:
              'Paravirtualized virtio-blk proxies guest I/O through host KVM/vhost software bounce buffers, making direct PCIe Switch ACS P2P bypass inapplicable.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
        ],
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.12 ACS (Table 6-11, pp. 751–761) & Section 7.7.11 (pp. 1083–1088); PCI Express Base Specification, Revision 6.0, Section 10.2 ATS',
      },
      {
        id: 'pcie-sriov-ide-spdm',
        label: 'PCIe 6.0 SR-IOV + IDE + SPDM/DICE',
        shortLabel: 'SR-IOV + IDE/SPDM',
        tagline:
          'Hardware VF isolation (PF0 + VF1..64), AES-GCM IDE link encryption, and DICE/SPDM 1.4 attestation.',
        pros: [
          'Hardware SR-IOV PF0 + Secondary VF controllers with isolated VFBAR0, ARI Requester IDs, PASID, and independent VF FLR',
          'PCIe IDE AES-GCM-256 encrypts and authenticates every TLP in flight across the PCIe link against physical interposer tapping',
          'DICE Hardware RoT + SPDM 1.4 over PCIe DOE/MCTP attest firmware identity (including CNSA 2.0 ML-DSA-87) and enforce Command Lockdown',
        ],
        cons: [
          'IDE encryption/MAC pipeline adds modest serialization latency and requires IDE_KM key-management orchestration over DOE',
          'SR-IOV provisioning requires NVMe Virtualization Management (Opcode 1Ch) to assign flexible VQ/VI pools before VF online',
          'Higher SSD controller silicon area and firmware verification complexity during boot and hitless firmware activation',
        ],
        tradeoffNote:
          'The zero-trust enterprise interconnect profile combines SR-IOV (ExtCap 0010h + NVMe Primary/Secondary Controllers) for hardware tenant isolation, ACS + ATS/PASID for IOMMU-enforced DMA boundaries, IDE (Sec. 6.33) for line-rate AES-GCM TLP confidentiality/integrity, and SPDM 1.4/DICE over DOE to prove authentic drive firmware before unlocking data.',
        impactTags: ['SR-IOV VF Isolation', 'AES-GCM IDE', 'SPDM 1.4 / DICE'],
        metrics: {
          latency: 4,
          iops: 4,
          cpuEfficiency: 4,
          isolation: 5,
          wafEndurance: 3,
        },
        activatesEntityIds: [
          'pcie-switch-domain',
          'pcie-acs',
          'pcie-retimer-phy',
          'pcie-edsff-connector',
          'pcie-phy-flit-64gt',
          'pcie-data-link-layer',
          'pcie-transaction-layer',
          'pcie-config-space',
          'pcie-aer-engine',
          'pcie-sriov-vf-array',
          'pcie-sriov-capability',
          'pcie-ide-engine',
          'pcie-doe-mailbox',
          'pcie-ats-pri',
          'pcie-pasid',
          'nvme-primary-controller',
          'nvme-secondary-controller',
          'nvme-flex-resources-vqvi',
          'nvme-virt-mgmt-cmd',
          'spdm-dice-rot',
          'nvme-lockdown-sanitize',
        ],
        activatesBusIds: [
          'bus-tl-to-ide',
          'bus-config-to-doe',
          'bus-doe-to-spdm',
          'bus-mctp-to-spdm',
          'bus-endpoint-to-sriov',
          'bus-config-to-sriov-cap',
          'bus-sriov-cap-to-vf-array',
          'bus-sriov-to-nvme-ctrl',
          'bus-sriov-pf-to-primary-ctrl',
          'bus-sriov-vf-to-secondary-ctrl',
          'bus-primary-ctrl-to-virt-mgmt',
          'bus-virt-mgmt-to-flex-vqvi',
          'bus-virt-mgmt-to-secondary-ctrl',
          'bus-primary-ctrl-to-flex-vqvi',
          'bus-flex-vqvi-to-secondary-ctrl',
          'bus-secondary-ctrl-to-nvme-ctrl',
          'bus-ats-pri-to-iommu',
          'bus-ats-pri-to-tl',
          'bus-pasid-to-tl',
          'bus-pasid-to-ats-pri',
          'bus-switch-to-acs',
          'bus-acs-redirect-to-iommu',
          'bus-mi-to-lockdown',
          'bus-lockdown-to-ctrl',
          'bus-fw-to-spdm',
        ],
        recommendedFlowIds: [
          'flow-pcie-sriov-vf-assignment',
          'flow-nvme-virt-mgmt-provision',
          'flow-spdm-secure-boot-lockdown',
        ],
        flowParamOverrides: {
          'flow-pcie-sriov-vf-assignment': {
            ariEnabled: true,
            pasidAtsMode: 'pasid-ats',
            resetScope: 'vf-flr',
          },
          'flow-spdm-secure-boot-lockdown': {
            certBank: 'cnsa2-pqc',
            lockdownScope: 'inband-sanitize-fw',
          },
        },
        sourceCitation:
          'PCI Express Base Specification, Revision 6.0, Section 6.30 DOE, Section 6.33 IDE & Section 9.3.3 SR-IOV (pp. 843–847, 862–898, 1450–1463); NVM Express Base Specification, Revision 2.4, Section 8.2.7 (pp. 750–754); OCP Datacenter NVMe SSD Specification v2.8, Section 12.1–12.3 (pp. 249–260)',
      },
    ],
  },
  {
    id: 'nvme-descriptors',
    order: 7,
    title: 'NVMe Data Descriptors & Queue Memory',
    shortTitle: 'Descriptors & Queues',
    layerGroup: 'nvme-protocol',
    summary:
      'Select how NVMe 64-byte Submission Queue Entries (SQEs) describe host/GPU memory buffers (PRP vs. SGL) and where submission queues or doorbells live (Host DRAM, Controller Memory Buffer, or Shadow Doorbells).',
    defaultOptionId: 'prp-host-dram',
    options: [
      {
        id: 'prp-host-dram',
        label: 'PRP Page Pointers + Host DRAM Queues',
        shortLabel: 'PRP + Host DRAM',
        tagline: 'Universal 4 KiB page pointers (PSDT=00b) with Host DDR5 SQ/CQ rings and BAR0 doorbells.',
        pros: [
          'Mandatory across 100% of PCIe NVMe controllers with minimal 8-byte descriptor overhead per 4 KiB page',
          'Zero extra controller SRAM/DRAM BAR allocation—SQ/CQ rings scale effortlessly across dozens of CPU cores in Host DDR5',
          'Matches OS kernel 4 KiB folio allocations cleanly without descriptor segmentation overhead',
        ],
        cons: [
          'Every interior PRP entry after PRP1 must have a zero page offset, forcing bounce copies for unaligned scatter-gather segments',
          'Host doorbell MWr triggers an extra PCIe MRd round-trip by the SSD controller to fetch the 64B SQE from Host DRAM',
          'Large multi-megabyte transfers require chained PRP Lists, multiplying controller metadata fetches',
        ],
        tradeoffNote:
          'Physical Region Pages (PRP, CDW0.PSDT=00b) are the universal NVMe PCIe workhorse: PRP1 carries an arbitrary byte offset within the first memory page, while PRP2 and chained PRP List entries must be strictly CC.MPS-aligned (typically 4 KiB). Queues sit in Host DRAM, trading one PCIe read round-trip per SQE fetch for total universality.',
        impactTags: ['PSDT=00b (4K Pages)', 'Host DRAM SQ/CQ', 'Universal Default'],
        metrics: {
          latency: 3,
          iops: 4,
          cpuEfficiency: 4,
          isolation: 4,
          wafEndurance: 3,
        },
        activatesEntityIds: [
          'nvme-prp-sgl-dma',
          'nvme-io-sq',
          'nvme-io-cq',
          'nvme-bar0-registers',
        ],
        bypassesEntityIds: ['nvme-cmb-pmr', 'nvme-shadow-doorbell'],
        bypassReason:
          'Standard Host DRAM queues with PRP (PSDT=00b) pointers keep SQ/CQ rings in Host DDR5 and ring BAR0 doorbells directly, bypassing Controller Memory Buffer (CMB) and Shadow Doorbell buffers.',
        activatesBusIds: [
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-iocq',
        ],
        bypassesBusIds: [
          'bus-pcie-tl-to-cmb',
          'bus-cmb-to-iosq',
          'bus-bar0-to-cmb',
          'bus-dram-to-shadow-db',
          'bus-shadow-db-to-iosq',
        ],
        recommendedFlowIds: ['flow-nvme-io-sq-cq-doorbell', 'flow-nvme-ctrl-init-queues'],
        flowParamOverrides: {
          'flow-nvme-io-sq-cq-doorbell': { dmaFormat: 'prp' },
          'flow-io-uring-nvme-read': { useSgl: false },
        },
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 4.3.1 Figures 110–111 (pp. 158, 184–186); NVM Express over PCIe Transport Specification, Revision 1.4, Section 3.1.2 (pp. 9–11)',
      },
      {
        id: 'sgl-host-dram',
        label: 'SGL Scatter-Gather Lists',
        shortLabel: 'SGL Scatter-Gather',
        tagline: 'Arbitrary byte-length 16B SGL descriptors (PSDT=01b/10b) ideal for huge pages and GPU BAR1.',
        pros: [
          'Describes arbitrary byte-aligned extents of any length in a single 16B SGL Data Block—one descriptor can cover an entire 2 MiB huge page or GPU BAR1 tensor slice',
          'Eliminates PRP zero-offset interior restrictions, avoiding CPU bounce copies on misaligned database records or Bit Bucket metadata skips',
          'Required by OCP Datacenter NVMe SSD profiles for high-throughput 256 KiB+ MDTS bursts and GPUDirect Storage DMA',
        ],
        cons: [
          'Each SGL descriptor is 16 bytes (2x wider than an 8B PRP pointer), slightly increasing descriptor footprint for fragmented 4 KiB random I/O',
          'Host SQEs still live in Host DRAM, so controller fetch still incurs one PCIe MRd round-trip after the BAR0 doorbell write',
          'Not used by legacy buffered POSIX Page Cache paths that naturally emit 4 KiB-aligned page lists',
        ],
        tradeoffNote:
          'Scatter Gather Lists (SGL, CDW0.PSDT=01b/10b) replace fixed 4 KiB page pointers with typed 16-byte descriptors (Data Block, Bit Bucket, Segment, Last Segment). For 2 MiB huge pages, io_uring registered buffers, or GPU BAR1 tensors, a single inline SGL descriptor inside the 64B SQE describes an entire large transfer with zero secondary pointer-list PCIe reads.',
        impactTags: ['PSDT=01b/10b', 'Arbitrary Lengths', 'GPU BAR1 Ready'],
        metrics: {
          latency: 4,
          iops: 5,
          cpuEfficiency: 4,
          isolation: 4,
          wafEndurance: 3,
        },
        activatesEntityIds: [
          'nvme-prp-sgl-dma',
          'nvme-io-sq',
          'nvme-io-cq',
          'nvme-bar0-registers',
        ],
        bypassesEntityIds: ['nvme-cmb-pmr', 'nvme-shadow-doorbell'],
        bypassReason:
          'Host DRAM queues with SGL descriptors ring BAR0 doorbells directly and hold SGL segments in Host/GPU memory, bypassing CMB BAR queues and hypervisor Shadow Doorbell mirrors.',
        activatesBusIds: [
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
          'bus-ctrl-to-iosq',
          'bus-ctrl-to-iocq',
        ],
        bypassesBusIds: [
          'bus-pcie-tl-to-cmb',
          'bus-cmb-to-iosq',
          'bus-bar0-to-cmb',
          'bus-dram-to-shadow-db',
          'bus-shadow-db-to-iosq',
        ],
        recommendedFlowIds: ['flow-nvme-io-sq-cq-doorbell'],
        flowParamOverrides: {
          'flow-nvme-io-sq-cq-doorbell': { dmaFormat: 'sgl' },
          'flow-io-uring-nvme-read': { useSgl: true },
        },
        disabledWhen: [
          {
            when: { 'io-engine': ['posix-sync'] },
            reason:
              'Standard POSIX synchronous VFS Page Cache I/O dispatches 4 KiB kernel folios using compact PRP page lists; SGL scatter-gather requires io_uring, io_uring_cmd, SPDK, VF, or cuFile GDS.',
            reconcileTo: { 'io-engine': 'io-uring' },
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Figure 93 & Section 4.3.2 Figures 115–119 (pp. 140, 159–162, 187–191); OCP Datacenter NVMe SSD Specification v2.8, Section 4.6 NVMe-CFG-13 (pp. 17–18)',
      },
      {
        id: 'cmb-sq-push',
        label: 'CMB Controller Memory Buffer SQ Push',
        shortLabel: 'CMB SQ Push',
        tagline:
          'Host writes 64B SQEs straight into SSD BAR memory via posted PCIe MWr, eliminating the SQE MRd round-trip.',
        pros: [
          'Cuts an entire PCIe non-posted MRd round-trip (~400–800 ns) from every submission because SQEs arrive in SSD-local BAR memory via posted MWr',
          'Pairs naturally with SPDK user-space reactors and write-combining MMIO bursts for peak low-queue-depth IOPS',
          'Optionally hosts PRP/SGL descriptor lists inside CMB (CMBSZ.LISTS=1b), eliminating descriptor fetch latency too',
        ],
        cons: [
          'Consumes scarce controller-side DRAM BAR aperture (CMBSZ.SQS=1b), limiting maximum queue count and queue depth',
          'Unavailable on DRAM-less client HMB drives and incompatible with paravirtualized virtio-blk guest queues',
          'Requires careful PCIe write-combining + ordering fences (SFENCE) before ringing SQxTDBL',
        ],
        tradeoffNote:
          'With Controller Memory Buffer (CMB, CAP.CMBS=1b, CMBSZ.SQS=1b), the host maps an SSD-backed PCIe BAR aperture and pushes 64-byte SQEs directly onto the device via posted Memory Writes. Once the host rings the SQxTDBL doorbell, the NVMe arbiter executes immediately from local controller SRAM/DRAM without issuing a PCIe MRd back to Host DDR5.',
        impactTags: ['Posted MWr SQ Push', 'Skips SQE MRd RTT', 'Lowest Tail Latency'],
        metrics: {
          latency: 5,
          iops: 5,
          cpuEfficiency: 5,
          isolation: 3,
          wafEndurance: 3,
        },
        activatesEntityIds: [
          'nvme-cmb-pmr',
          'nvme-prp-sgl-dma',
          'nvme-io-sq',
          'nvme-io-cq',
          'nvme-bar0-registers',
        ],
        bypassReason:
          'CMB SQ Push writes SQEs directly into the controller BAR aperture on direct hosts, bypassing virtualized Shadow Doorbell & EventIdx mirrors.',
        activatesBusIds: [
          'bus-pcie-tl-to-cmb',
          'bus-cmb-to-iosq',
          'bus-bar0-to-cmb',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
        ],
        bypassesBusIds: ['bus-dram-to-shadow-db', 'bus-shadow-db-to-iosq'],
        recommendedFlowIds: ['flow-nvme-pcie-cmb-shadow-db', 'flow-nvme-io-sq-cq-doorbell'],
        flowParamOverrides: {
          'flow-nvme-pcie-cmb-shadow-db': { cmbPlacement: 'sq-and-lists' },
        },
        disabledWhen: [
          {
            when: { tenancy: ['vm-virtio'] },
            reason:
              'Paravirtualized virtio-blk guests only write to emulated guest-RAM virtqueues and cannot mmap the physical NVMe controller CMB BAR aperture.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { 'ssd-media': ['client-dramless-hmb-noplp'] },
            reason:
              'Client DRAM-less HMB SSDs lack dedicated controller DRAM and therefore do not expose a Controller Memory Buffer (CAP.CMBS=0b).',
            reconcileTo: { 'ssd-media': 'ocp-enterprise-tlc-plp' },
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.1.4 Figures 47–48 & 52–55, Section 8.2.1 (pp. 67–72, 93–103, 768–772); OCP Datacenter NVMe SSD Specification v2.8, Section 4.3 (p. 9)',
      },
      {
        id: 'shadow-doorbell-vf',
        label: 'Shadow Doorbell + EventIdx + VF Queues',
        shortLabel: 'Shadow DB + EventIdx',
        tagline:
          'Cacheable RAM doorbell mirror + EventIdx coalescing that eliminates hypervisor VM-exit MMIO traps.',
        pros: [
          'Avoids thousands of costly VM-exit traps per second by letting the guest update a cacheable Shadow Doorbell page in RAM',
          'EventIdx (Doorbell Buffer Config Opcode 7Ch) suppresses redundant BAR0 MMIO writes whenever the controller is already actively draining the queue',
          'Preserves deterministic per-VF queue isolation across high-density cloud VM fleets',
        ],
        cons: [
          'Adds slight controller polling/DMA overhead to read Shadow Doorbell values from guest/host DRAM',
          'Offers zero benefit on bare-metal or container hosts where direct MMIO BAR0 writes never trigger VM-exits',
          'Requires guest driver and controller firmware support for Opcode 7Ch (OACS bit 8)',
        ],
        tradeoffNote:
          'In virtualized environments where emulated or mediated BAR0 doorbell writes trap into KVM/QEMU, NVMe Doorbell Buffer Config (Opcode 7Ch) installs two cacheable RAM pages: Shadow Doorbell and EventIdx. The guest writes its new tail to Shadow Doorbell and only rings the trapping MMIO register when the new index crosses EventIdx—slashing VM-exits under bursty queue depths.',
        impactTags: ['Zero VM-Exit Traps', 'EventIdx Coalescing', 'Cacheable RAM Mirror'],
        metrics: {
          latency: 4,
          iops: 4,
          cpuEfficiency: 5,
          isolation: 5,
          wafEndurance: 3,
        },
        activatesEntityIds: [
          'nvme-shadow-doorbell',
          'nvme-prp-sgl-dma',
          'nvme-io-sq',
          'nvme-io-cq',
          'nvme-bar0-registers',
        ],
        bypassReason:
          'Shadow Doorbell + EventIdx optimizes virtualized guest queue notifications in cacheable RAM rather than mapping controller-resident CMB BAR apertures.',
        activatesBusIds: [
          'bus-dram-to-shadow-db',
          'bus-shadow-db-to-iosq',
          'bus-ctrl-to-prp-dma',
          'bus-prp-dma-to-pcie-tl',
        ],
        bypassesBusIds: ['bus-pcie-tl-to-cmb', 'bus-cmb-to-iosq', 'bus-bar0-to-cmb'],
        recommendedFlowIds: ['flow-nvme-pcie-cmb-shadow-db'],
        flowParamOverrides: {
          'flow-nvme-pcie-cmb-shadow-db': { shadowDbMode: 'coalesced-skip' },
        },
        disabledWhen: [
          {
            when: { tenancy: ['bare-metal', 'container-cgroup', 'gpu-gds-p2p'] },
            reason:
              'Shadow Doorbell & EventIdx exist specifically to avoid hypervisor VM-exit traps on mediated/emulated MMIO writes; bare-metal, container, and GDS hosts write hardware BAR0 doorbells directly.',
            reconcileTo: { tenancy: 'vm-sriov-vf' },
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.3.5 Doorbell Buffer Config (Opcode 7Ch) Figures 584–586 & Annex B.5 (pp. 529, 558–559, 864)',
      },
    ],
  },
  {
    id: 'command-set',
    order: 8,
    title: 'NVMe Command Set & Data Placement',
    shortTitle: 'Command Set / FDP',
    layerGroup: 'nvme-protocol',
    summary:
      'Define how host writes map onto 3D NAND erase blocks: classic random-overwrite NVM (CSI 00h), Flexible Data Placement (FDP), host-managed Zoned Namespaces (ZNS, CSI 02h), or native Key-Value (KV, CSI 01h).',
    defaultOptionId: 'nvm-standard',
    options: [
      {
        id: 'nvm-standard',
        label: 'Standard NVM (CSI 00h)',
        shortLabel: 'NVM Standard',
        tagline: 'Classic random LBA block overwrite with 100% device-managed FTL indirection and GC.',
        pros: [
          'Works out of the box with every OS filesystem (ext4, XFS, NTFS), hypervisor image, and legacy database',
          'Zero host software changes—controller FTL handles all out-of-place programming, L2P indirection, and wear leveling transparently',
          'Supports arbitrary random 4 KiB overwrites without sequential write pointer restrictions',
        ],
        cons: [
          'Mixed hot/cold host streams land in the same NAND erase blocks, driving Write Amplification Factor (WAF) to 2.5x–4x+',
          'Heavy background/foreground Garbage Collection steals NAND channel bandwidth and spikes p99/p999 read tail latency',
          'Requires ~7%–28% over-provisioning (OP) and large 4 KiB L2P DRAM tables (~1 GB DRAM per 1 TB NAND)',
        ],
        tradeoffNote:
          'The Standard NVM Command Set (CSI 00h) presents a flat, randomly overwritable LBA address space. Because 3D NAND cannot overwrite in place, the SSD FTL mixes unrelated hot WAL logs and cold SSTables into shared erase blocks—maximizing compatibility at the cost of higher WAF, over-provisioning, and GC tail-latency jitter.',
        impactTags: ['CSI 00h Block LBA', '100% Device FTL/GC', 'Drop-In Compatible'],
        metrics: {
          latency: 3,
          iops: 3,
          cpuEfficiency: 4,
          isolation: 3,
          wafEndurance: 2,
        },
        activatesEntityIds: [
          'nvme-namespace',
          'ssd-ftl-engine',
          'ssd-l2p-mapping-table',
          'ssd-gc-wear-leveling',
        ],
        bypassesEntityIds: ['nvme-fdp-subsystem', 'nvme-zns-kv-extensions'],
        bypassReason:
          'Standard NVM (CSI 00h) delegates block placement entirely to device FTL and Garbage Collection, bypassing FDP Reclaim Unit Handles and ZNS/KV command-set extensions.',
        activatesBusIds: ['bus-ctrl-to-ns', 'bus-gc-to-ftl', 'bus-ftl-to-l2p'],
        bypassesBusIds: [
          'bus-ns-to-fdp-ruh',
          'bus-fdp-ruh-to-ru',
          'bus-fdp-to-eg',
          'bus-fdp-subsys-to-rg',
          'bus-fdp-rg-to-ruh',
          'bus-fdp-subsys-to-ftl',
          'bus-fdp-to-ftl',
          'bus-ns-to-zns-kv',
          'bus-zns-kv-to-ftl',
        ],
        recommendedFlowIds: [
          'flow-ftl-l2p-write-amplification',
          'flow-ssd-gc-wear-level-refresh',
        ],
        flowParamOverrides: {
          'flow-ftl-l2p-write-amplification': { fdpEnabled: false },
          'flow-zns-kv-namespace-ops': { csiMode: 'nvm-csi-00h' },
        },
        sourceCitation:
          'NVM Express NVM Command Set Specification, Revision 1.3, Figures 123 & 125 (pp. 85–94); NVM Express Base Specification, Revision 2.4, Figure 337 CSI=00h (pp. 338, 366)',
      },
      {
        id: 'nvm-fdp',
        label: 'NVM + FDP (Flexible Data Placement)',
        shortLabel: 'NVM + FDP',
        tagline:
          'Host tags writes with CDW13.DSPEC PID → RUH → isolated Reclaim Units for WAF ≈ 1.0x while keeping random LBA support.',
        pros: [
          'Drives device Write Amplification Factor down to ~1.0x–1.1x by isolating hot, warm, and cold data streams into separate Reclaim Units (RUs)',
          'Preserves full NVM (CSI 00h) random LBA overwrite semantics—far easier to adopt in RocksDB, AI caches, and hyperscale filesystems than ZNS',
          'Eliminates cross-stream GC interference, dramatically tightening p999 read latency and extending TLC/QLC endurance',
        ],
        cons: [
          'Requires host I/O path (e.g., io_uring_cmd, SPDK, or FDP-aware filesystem) to classify lifetimes and populate CDW13.DSPEC Placement IDs (DTYPE=02h)',
          'Controller still maintains a full L2P table and fallback GC for Persistently/Initially Isolated RUHs (RUHT=2h/1h)',
          'Requires enterprise OCP DSSD v2.8 FDP firmware (Feature 1Dh, Logs 20h–23h); unavailable on client DRAM-less drives',
        ],
        tradeoffNote:
          'Flexible Data Placement (FDP, NVMe 2.4 Sec. 8.1.12 & OCP DSSD v2.8 Sec. 6.1) bridges classic NVM and ZNS: the host sends a 16-bit Placement ID (PID = RGID || PHNDL) in CDW13.DSPEC to steer writes into dedicated Reclaim Unit Handles (RUHs) and NAND Reclaim Units (RUs). Co-expiring blocks invalidate together—delivering WAF ≈ 1.0x without sacrificing random LBA compatibility.',
        impactTags: ['WAF ≈ 1.0x', 'PID → RUH → RU', 'LBA Compatible'],
        metrics: {
          latency: 5,
          iops: 5,
          cpuEfficiency: 4,
          isolation: 4,
          wafEndurance: 5,
        },
        activatesEntityIds: [
          'nvme-namespace',
          'nvme-fdp-subsystem',
          'nvme-fdp-reclaim-group',
          'nvme-fdp-ruh',
          'nvme-fdp-reclaim-unit',
          'ssd-ftl-engine',
          'ssd-l2p-mapping-table',
          'ssd-gc-wear-leveling',
        ],
        bypassesEntityIds: ['nvme-zns-kv-extensions'],
        bypassReason:
          'FDP extends standard NVM namespaces with host-guided Reclaim Unit placement handles, bypassing ZNS sequential-zone and KV command-set engines.',
        activatesBusIds: [
          'bus-ctrl-to-ns',
          'bus-ns-to-fdp-ruh',
          'bus-fdp-ruh-to-ru',
          'bus-fdp-to-eg',
          'bus-fdp-subsys-to-rg',
          'bus-fdp-rg-to-ruh',
          'bus-fdp-subsys-to-ftl',
          'bus-fdp-to-ftl',
          'bus-gc-to-ftl',
        ],
        bypassesBusIds: ['bus-ns-to-zns-kv', 'bus-zns-kv-to-ftl'],
        recommendedFlowIds: ['flow-fdp-placement-write-ruh', 'flow-ftl-l2p-write-amplification'],
        flowParamOverrides: {
          'flow-ftl-l2p-write-amplification': { fdpEnabled: true },
          'flow-fdp-placement-write-ruh': { ruhType: 'persistently-isolated', validPid: true },
        },
        disabledWhen: [
          {
            when: { 'ssd-media': ['client-dramless-hmb-noplp'] },
            reason:
              'Client DRAM-less HMB SSDs do not implement OCP Datacenter NVMe FDP Reclaim Groups, RUH placement maps, or Endurance Group FDP logs (Feature 1Dh / Logs 20h–23h).',
            reconcileTo: { 'ssd-media': 'ocp-enterprise-tlc-plp' },
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 3.2.4 & Section 8.1.12 (pp. 643, 673–678); OCP Datacenter NVMe SSD Specification v2.8, Section 6.1 FDPDP / FDPSRG2 (pp. 216–217)',
      },
      {
        id: 'zns-zones',
        label: 'ZNS Zoned Namespaces (CSI 02h)',
        shortLabel: 'ZNS (CSI 02h)',
        tagline:
          'Strict sequential Zone Write/Append with host-driven zone reset—eliminates device block-GC and shrinks SSD DRAM.',
        pros: [
          'Completely eliminates device-side block Garbage Collection, achieving deterministic latency and minimal flash wear on QLC/TLC',
          'Cuts SSD controller DRAM L2P requirements drastically because mapping tracks coarse zones instead of every 4 KiB LBA',
          'Reclaims over-provisioning capacity for user data and aligns naturally with log-structured merge trees (LSM) and object stores',
        ],
        cons: [
          'Host software MUST write strictly at each zone Write Pointer (or issue Zone Append) and handle compaction/Zone Reset explicitly',
          'Incompatible with OS buffered Page Cache writeback reordering and legacy synchronous POSIX filesystems',
          'Host CPU takes on compaction scheduling and zone state management (Max Open / Max Active Zone limits)',
        ],
        tradeoffNote:
          'Zoned Namespaces (ZNS, CSI 02h) expose the sequential erase-block physics of 3D NAND directly to the host. Out-of-order writes abort with Status BCh (Zone Invalid Write), and host software issues Zone Append + Zone Reset instead of relying on SSD Garbage Collection—unlocking massive QLC density and low TCO at the cost of deeper host-stack engineering.',
        impactTags: ['CSI 02h Sequential', 'Zero Device GC', 'Tiny L2P DRAM'],
        metrics: {
          latency: 4,
          iops: 4,
          cpuEfficiency: 3,
          isolation: 4,
          wafEndurance: 5,
        },
        activatesEntityIds: [
          'nvme-namespace',
          'nvme-zns-kv-extensions',
          'ssd-ftl-engine',
          'ssd-l2p-mapping-table',
        ],
        bypassesEntityIds: ['nvme-fdp-subsystem', 'ssd-gc-wear-leveling'],
        bypassReason:
          'ZNS (CSI 02h) shifts compaction and explicit Zone Reset to host software, eliminating device-side block Garbage Collection and bypassing FDP Reclaim Unit placement.',
        activatesBusIds: ['bus-ctrl-to-ns', 'bus-ns-to-zns-kv', 'bus-zns-kv-to-ftl'],
        bypassesBusIds: [
          'bus-ns-to-fdp-ruh',
          'bus-fdp-ruh-to-ru',
          'bus-fdp-to-eg',
          'bus-fdp-subsys-to-rg',
          'bus-fdp-rg-to-ruh',
          'bus-fdp-subsys-to-ftl',
          'bus-fdp-to-ftl',
          'bus-gc-to-ftl',
        ],
        recommendedFlowIds: ['flow-zns-kv-namespace-ops', 'flow-ftl-l2p-write-amplification'],
        flowParamOverrides: {
          'flow-zns-kv-namespace-ops': { csiMode: 'zns-csi-02h', zoneError: false },
          'flow-ftl-l2p-write-amplification': { fdpEnabled: false, iuAligned: true },
        },
        disabledWhen: [
          {
            when: { 'buffer-mode': ['page-cache'] },
            reason:
              'OS buffered Page Cache reorders dirty writeback pages out of sequential LBA order, violating ZNS Write Pointer rules (Status BCh Zone Invalid Write); switch to O_DIRECT or pinned zero-copy buffers.',
            reconcileTo: { 'buffer-mode': 'o-direct' },
          },
          {
            when: { 'io-engine': ['posix-sync'] },
            reason:
              'Standard POSIX sync file writes lack zone-append and strict sequential write-pointer coordination required by ZNS (CSI 02h); use io_uring, io_uring_cmd, or SPDK.',
            reconcileTo: { 'io-engine': 'io-uring', 'buffer-mode': 'o-direct' },
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 2.3.2 Figure 5, Figure 337 CSI=02h & Figure 355 (pp. 338, 366, 425); Inside Solid State Drives (2nd Ed.), Ch. 9',
      },
      {
        id: 'kv-store',
        label: 'KV Key-Value Command Set (CSI 01h)',
        shortLabel: 'KV Store (CSI 01h)',
        tagline:
          'Native variable-length key→value Store/Retrieve directly on the SSD, eliminating the block LBA translation layer.',
        pros: [
          'Eliminates double log-structured mapping (Host LSM-tree on top of SSD block FTL), cutting host CPU and write amplification',
          'Addresses variable-length opaque keys natively via KV Store/Retrieve/Exist/Delete/List without fixed 4 KiB sector padding',
          'Bypasses POSIX VFS, filesystem metadata journaling, and block-layer LBA fragmentation',
        ],
        cons: [
          'Requires specialized KV-native applications and drivers—incompatible with standard block filesystems and OS Page Cache',
          'Device controller assumes hash/index management complexity and variable-size internal compaction',
          'Smaller hardware ecosystem compared to standard NVM + FDP drives',
        ],
        tradeoffNote:
          'The NVMe Key-Value Command Set (CSI 01h, Feature 20h) removes the fixed-size block LBA abstraction altogether: host applications pass variable-length keys straight to the SSD controller index. You eliminate redundant filesystem + block-FTL translation layers at the expense of adopting a bespoke KV storage API.',
        impactTags: ['CSI 01h Native KV', 'Zero Block/LBA Layer', 'Variable Key→Value'],
        metrics: {
          latency: 4,
          iops: 4,
          cpuEfficiency: 5,
          isolation: 3,
          wafEndurance: 4,
        },
        activatesEntityIds: [
          'nvme-namespace',
          'nvme-zns-kv-extensions',
          'ssd-ftl-engine',
          'ssd-l2p-mapping-table',
          'ssd-gc-wear-leveling',
        ],
        bypassesEntityIds: ['host-vfs-page-cache', 'nvme-fdp-subsystem'],
        bypassReason:
          'NVMe Key-Value (CSI 01h) addresses variable-length opaque keys natively without fixed-size block LBAs, bypassing VFS/OS Page Cache block layers and block-based FDP handles.',
        activatesBusIds: ['bus-ctrl-to-ns', 'bus-ns-to-zns-kv', 'bus-zns-kv-to-ftl', 'bus-gc-to-ftl'],
        bypassesBusIds: [
          'bus-app-to-vfs',
          'bus-vfs-to-blkmq',
          'bus-ns-to-fdp-ruh',
          'bus-fdp-ruh-to-ru',
          'bus-fdp-to-eg',
          'bus-fdp-subsys-to-rg',
          'bus-fdp-rg-to-ruh',
          'bus-fdp-subsys-to-ftl',
          'bus-fdp-to-ftl',
        ],
        recommendedFlowIds: ['flow-zns-kv-namespace-ops'],
        flowParamOverrides: {
          'flow-zns-kv-namespace-ops': { csiMode: 'kv-csi-01h' },
        },
        disabledWhen: [
          {
            when: { 'buffer-mode': ['page-cache'] },
            reason:
              'NVMe Key-Value (CSI 01h) operates on variable-length opaque keys rather than fixed 4 KiB block LBAs, so the OS block Page Cache cannot buffer KV payloads.',
            reconcileTo: { 'buffer-mode': 'o-direct' },
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 2.3.2 Figure 5, Figure 337 CSI=01h, Feature 20h & Figure 355 (pp. 338, 366, 425)',
      },
    ],
  },
  {
    id: 'ssd-media',
    order: 9,
    title: 'SSD Controller, FTL, PLP & 3D NAND Media',
    shortTitle: 'SSD Media & PLP',
    layerGroup: 'ssd-media',
    summary:
      'Select the physical SSD class, DRAM/L2P Indirection Unit (IU) granularity, hardware Power Loss Protection (PLP) hold-up array, OCP Datacenter telemetry suite, and 3D NAND cell type (TLC vs. QLC).',
    defaultOptionId: 'ocp-enterprise-tlc-plp',
    options: [
      {
        id: 'ocp-enterprise-tlc-plp',
        label: 'OCP Enterprise 3D TLC + Full DRAM + PLP',
        shortLabel: 'OCP TLC + PLP',
        tagline:
          'Full LPDDR5 4 KiB IU L2P table, tantalum PLP hold-up capacitors, zero-penalty FUA/Flush, and OCP v2.8 telemetry.',
        pros: [
          'Full onboard LPDDR5 caches 100% of the 4 KiB Indirection Unit (IU) L2P table for single-hop random read latency (~50–70 µs)',
          'Hardware tantalum PLP capacitors guarantee flush of in-flight DRAM buffers on power loss—making Flush/FUA commits instantaneous',
          'Full OCP DSSD v2.8 observability: SMART Extended (Log C0h), Error Recovery/Panic (Log C1h), Latency Monitor (Log C3h), hitless FW activation, and BMC NVMe-MI OOB management',
        ],
        cons: [
          'Highest $/TB cost due to 3-bit/cell TLC NAND density, large onboard LPDDR5 DRAM (~1 GB/TB), and enterprise PLP capacitors',
          'Higher idle and active power envelope (15–25 W EDSFF E1.S/E3.S) than DRAM-less client M.2 drives',
        ],
        tradeoffNote:
          'An OCP Datacenter v2.8 Enterprise 3D TLC SSD is engineered for sustained mixed random I/O and strict tail-latency SLAs. Full 4 KiB IU DRAM L2P avoids flash-read L2P misses, hardware PLP eliminates volatile write-cache Flush/FUA stalls, and Logs C0h/C1h/C3h plus NVMe-MI OOB provide hyperscale fleet health telemetry.',
        impactTags: ['4 KiB IU L2P', 'Hardware PLP', 'OCP Logs C0h/C1h/C3h'],
        metrics: {
          latency: 5,
          iops: 5,
          cpuEfficiency: 4,
          isolation: 5,
          wafEndurance: 5,
        },
        activatesEntityIds: [
          'ssd-dram-write-buffer',
          'ssd-pmic-plp-hw',
          'nvme-pi-engine',
          'nvme-reservation-engine',
          'nvme-boot-partition',
          'ocp-dssd-platform',
          'ocp-telemetry-engine',
          'ocp-telemetry-stats-area',
          'ocp-telemetry-event-fifo',
          'ocp-latency-monitor',
          'ocp-latency-active-buckets',
          'ocp-latency-static-buckets',
          'ocp-log-pages-suite',
          'ocp-smart-extended-c0',
          'ocp-error-recovery-c1',
          'ocp-caps-hwcomp-logs',
          'ocp-reliability-power-thermal',
          'ocp-plp-capacitor-ctrl',
          'ocp-thermal-throttle-ctrl',
          'ocp-event-injection',
          'ocp-firmware-boot-slot',
          'host-bmc',
          'nvme-mi-endpoint',
          'nvme-mi-mctp-transport',
          'nvme-mi-vpd-fru',
          'nvme-mi-aem-buffer',
        ],
        activatesBusIds: [
          'bus-ftl-to-dram',
          'bus-axi-noc-to-dram',
          'bus-dram-to-crypto',
          'bus-pmic-plp-to-dram',
          'bus-plp-to-dram',
          'bus-plp-to-ctrl',
          'bus-ns-to-pi',
          'bus-pi-to-ftl',
          'bus-ns-to-resv',
          'bus-bar0-to-boot',
          'bus-ctrl-to-telemetry',
          'bus-telemetry-to-stats',
          'bus-telemetry-to-fifo',
          'bus-telemetry-to-string-log-c9',
          'bus-ctrl-to-latmon',
          'bus-latmon-to-active',
          'bus-active-to-static',
          'bus-latmon-static-to-logs',
          'bus-ctrl-to-smart-c0',
          'bus-ctrl-to-erec-c1',
          'bus-ctrl-to-hwcomp',
          'bus-thermal-to-ctrl',
          'bus-evtinj-to-ctrl',
          'bus-ctrl-to-fw-slot',
          'bus-pch-to-bmc-espi',
          'bus-bmc-to-nvme-mi',
          'bus-bmc-to-vpd',
          'bus-pch-smbus-to-mi',
          'bus-mctp-to-mi',
          'bus-mi-to-aem',
          'bus-mi-to-ctrl',
          'bus-mi-to-pcie-cfg',
        ],
        recommendedFlowIds: [
          'flow-ocp-plp-thermal-fw',
          'flow-ocp-latency-monitor',
          'flow-ocp-telemetry-pull',
          'flow-ocp-error-recovery-panic',
          'flow-nvme-mi-oob-health-tunnel',
          'flow-nvm-dix-dif-write-verify',
        ],
        flowParamOverrides: {
          'flow-ftl-l2p-write-amplification': { programMode: 'tlc-foggy-fine', iuAligned: true },
          'flow-ocp-plp-thermal-fw': { plpFailureMode: 'rom', fwCommitAction: 'ca-011b-hitless' },
        },
        sourceCitation:
          'OCP Datacenter NVMe SSD Specification v2.8, Sections 4.8.6–4.8.9 (Logs C0h/C1h/C3h), 4.15.11 & 7.8 PLP (pp. 31–69, 190–193, 225–226); Inside Solid State Drives (2nd Ed.), Ch. 3 Table 3.1 & Ch. 8–9 (pp. 53, 208–221, 254–267)',
      },
      {
        id: 'high-density-qlc-16k-iu',
        label: 'High-Density 3D QLC + 16 KiB IU + PLP',
        shortLabel: 'QLC 16K IU + PLP',
        tagline:
          'Ultra-dense 4-bit/cell QLC with 16 KiB coarse Indirection Unit, foggy-fine ISPP, and hardware PLP.',
        pros: [
          'Massive TB/slot density (61–122+ TB per EDSFF drive) with 4x smaller L2P DRAM footprint via 16 KiB Indirection Unit (IU)',
          'Hardware PLP and full OCP DSSD v2.8 telemetry/error-recovery plane preserve datacenter durability for read-heavy AI data lakes and object archives',
          'Pairs exceptionally well with ZNS or FDP to eliminate random sub-IU writes and keep WAF near 1.0x',
        ],
        cons: [
          'Sub-16 KiB unaligned random writes trigger expensive Read-Modify-Write (RMW) cycles inside the FTL, exploding WAF and tail latency',
          '16 tight Vth levels (4 bits/cell) require slower foggy-fine ISPP programming and more frequent LDPC soft-decision read-retry under retention shift',
          'Lower Program/Erase endurance (~1,000–1,500 P/E cycles) makes unaligned random overwrite workloads unsuitable without FDP or ZNS',
        ],
        tradeoffNote:
          'Enterprise 3D QLC SSDs trade 4 KiB random-write agility for extraordinary $/TB and W/TB efficiency. Coarsening the FTL Indirection Unit (IU) to 16 KiB quarters controller DRAM size, but host workloads MUST align writes to 16 KiB+ boundaries—ideally using ZNS sequential zones or FDP placement—to avoid RMW amplification on 16-level QLC cells.',
        impactTags: ['16 KiB Coarse IU', '4-Bit/Cell QLC', 'Hardware PLP'],
        metrics: {
          latency: 3,
          iops: 3,
          cpuEfficiency: 4,
          isolation: 5,
          wafEndurance: 3,
        },
        activatesEntityIds: [
          'ssd-dram-write-buffer',
          'ssd-pmic-plp-hw',
          'nvme-pi-engine',
          'nvme-reservation-engine',
          'nvme-boot-partition',
          'ocp-dssd-platform',
          'ocp-telemetry-engine',
          'ocp-telemetry-stats-area',
          'ocp-telemetry-event-fifo',
          'ocp-latency-monitor',
          'ocp-latency-active-buckets',
          'ocp-latency-static-buckets',
          'ocp-log-pages-suite',
          'ocp-smart-extended-c0',
          'ocp-error-recovery-c1',
          'ocp-caps-hwcomp-logs',
          'ocp-reliability-power-thermal',
          'ocp-plp-capacitor-ctrl',
          'ocp-thermal-throttle-ctrl',
          'ocp-event-injection',
          'ocp-firmware-boot-slot',
          'host-bmc',
          'nvme-mi-endpoint',
          'nvme-mi-mctp-transport',
          'nvme-mi-vpd-fru',
          'nvme-mi-aem-buffer',
        ],
        activatesBusIds: [
          'bus-ftl-to-dram',
          'bus-axi-noc-to-dram',
          'bus-dram-to-crypto',
          'bus-pmic-plp-to-dram',
          'bus-plp-to-dram',
          'bus-plp-to-ctrl',
          'bus-ns-to-pi',
          'bus-pi-to-ftl',
          'bus-ns-to-resv',
          'bus-bar0-to-boot',
          'bus-ctrl-to-telemetry',
          'bus-telemetry-to-stats',
          'bus-telemetry-to-fifo',
          'bus-telemetry-to-string-log-c9',
          'bus-ctrl-to-latmon',
          'bus-latmon-to-active',
          'bus-active-to-static',
          'bus-latmon-static-to-logs',
          'bus-ctrl-to-smart-c0',
          'bus-ctrl-to-erec-c1',
          'bus-ctrl-to-hwcomp',
          'bus-thermal-to-ctrl',
          'bus-evtinj-to-ctrl',
          'bus-ctrl-to-fw-slot',
          'bus-pch-to-bmc-espi',
          'bus-bmc-to-nvme-mi',
          'bus-bmc-to-vpd',
          'bus-pch-smbus-to-mi',
          'bus-mctp-to-mi',
          'bus-mi-to-aem',
          'bus-mi-to-ctrl',
          'bus-mi-to-pcie-cfg',
        ],
        recommendedFlowIds: [
          'flow-ftl-l2p-write-amplification',
          'flow-nand-read-ldpc-recovery',
          'flow-ocp-plp-thermal-fw',
        ],
        flowParamOverrides: {
          'flow-ftl-l2p-write-amplification': { programMode: 'tlc-foggy-fine', iuAligned: true },
          'flow-nand-read-ldpc-recovery': { rrlPolicy: 'rrl-4', allowXor: true },
        },
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 3 Table 3.1, Ch. 6–7 & Ch. 9 Sec. 9.1.3.2 (pp. 53, 167–192, 240–260); OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.6 NVMe-OPT-7, Sec. 4.8.6 SMART-21 & Sec. 7.8 PLP (pp. 18, 31–36, 225–226)',
      },
      {
        id: 'client-dramless-hmb-noplp',
        label: 'Client DRAM-less TLC + HMB (No PLP)',
        shortLabel: 'Client HMB (No PLP)',
        tagline:
          'Caches hot L2P slices in Host DRAM (Feature 0Dh) with SLC burst cache and Flush/FUA durability barriers.',
        pros: [
          'Lowest BOM cost and ultra-low idle power (L1.2 sub-milliwatt) by removing onboard LPDDR5 DRAM and PLP capacitor arrays',
          'Host Memory Buffer (HMB, Feature 0Dh) borrows 32–64 MiB of Host DDR5 over PCIe to cache hot L2P entries for snappy client bursts',
          'Pseudo-SLC write cache absorbs short desktop/boot bursts rapidly before background TLC folding',
        ],
        cons: [
          'No hardware PLP: every fsync/Flush/FUA forces synchronous NAND media programming, collapsing durable database commit IOPS',
          'L2P misses beyond the small HMB working set incur an extra NAND flash read before fetching user data, degrading random read p99',
          'Omits OCP Datacenter compliance telemetry (Logs C0h/C1h/C3h), DIF/DIX protection, FDP, CMB, and BMC NVMe-MI OOB management',
        ],
        tradeoffNote:
          'Client DRAM-less NVMe SSDs eliminate controller LPDDR5 and tantalum PLP capacitors to minimize cost and laptop power, borrowing a small Host Memory Buffer (HMB, Feature 0Dh) in Host DDR5 for partial L2P caching. Because write buffers are volatile, durable commits must pay full NAND Flush/FUA latency—and sustained writes slow sharply once the SLC cache fills.',
        impactTags: ['HMB Feature 0Dh', 'No Controller DRAM', 'Flush/FUA Barriers'],
        metrics: {
          latency: 2,
          iops: 2,
          cpuEfficiency: 3,
          isolation: 2,
          wafEndurance: 2,
        },
        activatesEntityIds: [
          'host-dram-memory',
          'ssd-l2p-mapping-table',
          'ssd-ftl-engine',
          'nand-page',
        ],
        bypassesEntityIds: [
          'ssd-dram-write-buffer',
          'ssd-pmic-plp-hw',
          'ocp-dssd-platform',
          'nvme-pi-engine',
          'nvme-reservation-engine',
          'nvme-boot-partition',
          'host-bmc',
          'nvme-mi-endpoint',
        ],
        bypassReason:
          'Client DRAM-less HMB SSDs replace onboard LPDDR5 DRAM with Host Memory Buffer (Feature 0Dh), omit hardware PLP hold-up capacitors, and bypass the OCP Datacenter NVMe SSD compliance plane and BMC OOB management.',
        bypassesBusIds: [
          'bus-ftl-to-dram',
          'bus-axi-noc-to-dram',
          'bus-dram-to-crypto',
          'bus-pmic-plp-to-dram',
          'bus-plp-to-dram',
          'bus-plp-to-ctrl',
          'bus-ns-to-pi',
          'bus-pi-to-ftl',
          'bus-ns-to-resv',
          'bus-bar0-to-boot',
          'bus-pch-to-bmc-espi',
          'bus-bmc-to-nvme-mi',
          'bus-bmc-to-vpd',
          'bus-pch-smbus-to-mi',
        ],
        recommendedFlowIds: ['flow-nand-read-ldpc-recovery'],
        flowParamOverrides: {
          'flow-ftl-l2p-write-amplification': { programMode: 'slc-cache', fdpEnabled: false },
        },
        disabledWhen: [
          {
            when: { tenancy: ['vm-sriov-vf'] },
            reason:
              'Client DRAM-less HMB SSDs lack multi-tenant SR-IOV Secondary Controllers and hardware PLP isolation needed to expose per-VM virtual functions safely.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { tenancy: ['gpu-gds-p2p'] },
            reason:
              'GPUDirect Storage AI training requires enterprise OCP NVMe SSDs with full DRAM L2P, sustained bandwidth, and hardware PLP rather than client HMB drives.',
            reconcileTo: { tenancy: 'bare-metal' },
          },
          {
            when: { 'command-set': ['nvm-fdp'] },
            reason:
              'Flexible Data Placement (FDP) requires enterprise OCP SSD firmware with multi-RUH Endurance Group tracking and PLP-backed coalescing, unsupported on client DRAM-less HMB drives.',
            reconcileTo: { 'command-set': 'nvm-standard' },
          },
          {
            when: { 'nvme-descriptors': ['cmb-sq-push'] },
            reason:
              'Controller Memory Buffer (CMB) requires dedicated onboard controller DRAM; DRAM-less HMB SSDs borrow Host DRAM (Feature 0Dh) instead of exposing a CMB BAR.',
            reconcileTo: { 'nvme-descriptors': 'prp-host-dram' },
          },
        ],
        sourceCitation:
          'NVM Express Base Specification, Revision 2.4, Section 5.2.30.2.3 Host Memory Buffer (Feature 0Dh) Figures 545–553 & Section 8.2.4 (pp. 513–515, 740); NVM Command Set Specification, Revision 1.3, Volatile Write Cache / FUA Figures 54 & 71 (pp. 49, 54)',
      },
    ],
  },
];

export const presets: StackPreset[] = [
  {
    id: 'standard-os-server',
    name: 'Standard OS / Client NVMe',
    shortName: 'Standard OS',
    badge: 'Baseline / Client',
    tagline: 'Classic POSIX VFS + Page Cache + MSI-X onto a DRAM-less HMB NVMe SSD.',
    workloadSummary:
      'Everyday workstation, developer host, or general-purpose Linux server using standard buffered POSIX file I/O, 4 KiB strict IOMMU protection, PRP queues, and a cost-optimized client DRAM-less HMB SSD without OCP PLP.',
    highlights: [
      'Full Linux VFS Page Cache + blk-mq + nvme.ko + MSI-X interrupt completion path',
      '4 KiB base pages with strict IOMMU DMA isolation and universal PRP (PSDT=00b) pointers',
      'Client DRAM-less HMB (Feature 0Dh) SSD—clearly dims OCP DSSD telemetry & PLP capacitors vs. enterprise presets',
    ],
    selection: {
      tenancy: 'bare-metal',
      'io-engine': 'posix-sync',
      'buffer-mode': 'page-cache',
      'memory-iommu': '4k-iommu-strict',
      completion: 'msix-irq',
      'pcie-security': 'pcie-standard-x4',
      'nvme-descriptors': 'prp-host-dram',
      'command-set': 'nvm-standard',
      'ssd-media': 'client-dramless-hmb-noplp',
    },
    recommendedFlowIds: [
      'flow-baremetal-app-nvme',
      'flow-nvme-io-sq-cq-doorbell',
      'flow-iommu-dma-translation',
      'flow-ssd-gc-wear-level-refresh',
    ],
    defaultDisplayMode: 'dim-bypassed',
  },
  {
    id: 'linux-highperf-db-fdp',
    name: 'High-Perf Linux DB / AI Cache (FDP)',
    shortName: 'Linux DB + FDP',
    badge: 'Low-WAF DB',
    tagline:
      'io_uring_cmd /dev/ngXnY passthrough + pinned zero-copy + SGL + FDP on OCP Enterprise TLC.',
    workloadSummary:
      'Production LSM database (RocksDB / CacheLib) or AI feature store staying inside Linux while bypassing VFS and blk-mq via io_uring_cmd, tagging writes with FDP Placement IDs for WAF ≈ 1.0x on PLP-protected OCP TLC.',
    highlights: [
      'io_uring_cmd (/dev/ngXnY) skips VFS & blk-mq directly to nvme.ko with pre-registered zero-copy buffers',
      '2 MiB huge pages + iommu=pt + hybrid IOPOLL slash syscall, IOTLB, and IRQ latency without burning 100% CPU',
      'FDP (PID → RUH → RU) + SGL + OCP Enterprise TLC + PLP deliver WAF ≈ 1.0x and instant Flush/FUA durability',
    ],
    selection: {
      tenancy: 'bare-metal',
      'io-engine': 'io-uring-cmd',
      'buffer-mode': 'pinned-zero-copy',
      'memory-iommu': '2m-huge-iommu-pt',
      completion: 'hybrid-iopoll',
      'pcie-security': 'pcie-standard-x4',
      'nvme-descriptors': 'sgl-host-dram',
      'command-set': 'nvm-fdp',
      'ssd-media': 'ocp-enterprise-tlc-plp',
    },
    recommendedFlowIds: [
      'flow-fdp-placement-write-ruh',
      'flow-ftl-l2p-write-amplification',
      'flow-ocp-latency-monitor',
      'flow-ocp-plp-thermal-fw',
    ],
    defaultDisplayMode: 'dim-bypassed',
  },
  {
    id: 'peak-iops-spdk',
    name: 'Peak-IOPS Bare-Metal SPDK',
    shortName: 'Peak-IOPS SPDK',
    badge: 'Kernel Bypass',
    tagline:
      'Full Ring-3 SPDK polled-mode bypass via VFIO + CMB SQ Push + CQE Phase-Tag busy poll + FDP.',
    workloadSummary:
      'Ultra-low-latency storage appliance or HFT/AI serving node squeezing maximum single-core IOPS by bypassing the entire OS storage kernel, pushing SQEs straight into controller CMB BARs, and busy-polling CQE Phase Tags.',
    highlights: [
      'SPDK user-space driver binds via VFIO + 2 MiB hugepages, completely bypassing VFS, blk-mq, nvme.ko, and MSI-X IRQs',
      'CMB SQ Push writes 64B SQEs directly to SSD BAR memory via posted MWr, skipping a PCIe MRd round-trip',
      'CQE Phase-Tag (P) busy polling + FDP + OCP Enterprise TLC hit single-digit microsecond software overhead',
    ],
    selection: {
      tenancy: 'bare-metal',
      'io-engine': 'spdk-pmd',
      'buffer-mode': 'pinned-zero-copy',
      'memory-iommu': '2m-huge-vfio-iommu',
      completion: 'phase-tag-poll',
      'pcie-security': 'pcie-standard-x4',
      'nvme-descriptors': 'cmb-sq-push',
      'command-set': 'nvm-fdp',
      'ssd-media': 'ocp-enterprise-tlc-plp',
    },
    recommendedFlowIds: [
      'flow-baremetal-app-nvme',
      'flow-nvme-pcie-cmb-shadow-db',
      'flow-fdp-placement-write-ruh',
      'flow-pcie6-flit-tlp-acknak',
    ],
    defaultDisplayMode: 'dim-bypassed',
  },
  {
    id: 'confidential-cloud-vm',
    name: 'Multi-Tenant Confidential Cloud VM',
    shortName: 'Cloud SR-IOV VM',
    badge: 'Zero-Trust VM',
    tagline:
      'Direct NVMe SR-IOV VF + Guest native driver + IOMMU Stage-2 ATS + Posted IRQ + IDE & SPDM.',
    workloadSummary:
      'Public cloud confidential compute VM achieving near-bare-metal storage speed with strict hardware isolation: dedicated SR-IOV Secondary Controller VF, Stage-2 IOMMU/ATS translation, Shadow Doorbell EventIdx, Posted MSI-X, and PCIe IDE + SPDM/DICE attestation.',
    highlights: [
      'Zero-VMM hot path: guest native nvme.ko drives VF BAR0 directly, bypassing QEMU/vhost software emulation',
      'PCIe 6.0 SR-IOV + IDE AES-GCM link encryption + DICE/SPDM 1.4 attestation protect multi-tenant data in flight and firmware integrity',
      'Shadow Doorbell + EventIdx + APICv/AVIC Posted VF MSI-X eliminate VM-exit traps on submission and completion',
    ],
    selection: {
      tenancy: 'vm-sriov-vf',
      'io-engine': 'guest-native-vf',
      'buffer-mode': 'o-direct',
      'memory-iommu': '2m-guest-stage2-ats',
      completion: 'posted-vf-msix',
      'pcie-security': 'pcie-sriov-ide-spdm',
      'nvme-descriptors': 'shadow-doorbell-vf',
      'command-set': 'nvm-standard',
      'ssd-media': 'ocp-enterprise-tlc-plp',
    },
    recommendedFlowIds: [
      'flow-vm-nvme-sriov-vf-io',
      'flow-pcie-sriov-vf-assignment',
      'flow-nvme-virt-mgmt-provision',
      'flow-spdm-secure-boot-lockdown',
    ],
    defaultDisplayMode: 'dim-bypassed',
  },
  {
    id: 'gpu-direct-ai-training',
    name: 'GPU-Direct AI Training / Checkpointing',
    shortName: 'GPU-Direct AI',
    badge: 'AI / HBM3e P2P',
    tagline:
      'cuFile GPUDirect Storage + PCIe 6.0 Switch ACS Direct P2P + SGL + FDP straight into GPU HBM3e.',
    workloadSummary:
      'Large-scale LLM training & checkpointing cluster streaming multi-hundred-GB/s tensors directly between OCP NVMe drives and GPU BAR1 HBM3e across a PCIe 6.0 switch without bouncing through CPU DDR5 or OS Page Cache.',
    highlights: [
      'cuFile / GPUDirect Storage + pinned GPU BAR1 VRAM skip VFS Page Cache and Host DDR5 bounce copies',
      'PCIe 6.0 Switch + ACS Direct Translated P2P (AT=10b) + 256 KiB SGL bursts stream directly NVMe ↔ HBM3e',
      'FDP separates checkpoint snapshots from dataset streams for sustained peak write bandwidth on OCP Enterprise TLC',
    ],
    selection: {
      tenancy: 'gpu-gds-p2p',
      'io-engine': 'cufile-gds',
      'buffer-mode': 'pinned-zero-copy',
      'memory-iommu': '2m-huge-vfio-iommu',
      completion: 'hybrid-iopoll',
      'pcie-security': 'pcie-p2p-switch-acs',
      'nvme-descriptors': 'sgl-host-dram',
      'command-set': 'nvm-fdp',
      'ssd-media': 'ocp-enterprise-tlc-plp',
    },
    recommendedFlowIds: [
      'flow-gpudirect-p2p-nvme-read',
      'flow-gpu-tenancy-models',
      'flow-fdp-placement-write-ruh',
      'flow-ocp-telemetry-pull',
    ],
    defaultDisplayMode: 'dim-bypassed',
  },
  {
    id: 'hyperscale-zns-qlc',
    name: 'Hyperscale Archival ZNS QLC',
    shortName: 'ZNS QLC Archive',
    badge: 'High-Density QLC',
    tagline:
      'Containerized io_uring + O_DIRECT + ZNS sequential zones on 16 KiB IU High-Density 3D QLC.',
    workloadSummary:
      'Cloud object store, warm AI dataset tier, or log-structured archival service running in cgroup v2 containers using sequential ZNS (CSI 02h) Zone Append to unlock ultra-dense 16 KiB IU QLC SSDs with zero device-side block GC.',
    highlights: [
      'OS Containers + Linux cgroup v2 (io.max / io.weight) enforce fair multi-pod QoS over shared host io_uring + O_DIRECT',
      'ZNS (CSI 02h) sequential writes eliminate device Garbage Collection and align cleanly to 16 KiB QLC Indirection Units',
      'High-Density 3D QLC + hardware PLP + OCP telemetry deliver maximum TB/rack and lowest $/TB at datacenter reliability',
    ],
    selection: {
      tenancy: 'container-cgroup',
      'io-engine': 'io-uring',
      'buffer-mode': 'o-direct',
      'memory-iommu': '2m-huge-iommu-pt',
      completion: 'hybrid-iopoll',
      'pcie-security': 'pcie-standard-x4',
      'nvme-descriptors': 'prp-host-dram',
      'command-set': 'zns-zones',
      'ssd-media': 'high-density-qlc-16k-iu',
    },
    recommendedFlowIds: [
      'flow-zns-kv-namespace-ops',
      'flow-ftl-l2p-write-amplification',
      'flow-nand-read-ldpc-recovery',
      'flow-ocp-plp-thermal-fw',
    ],
    defaultDisplayMode: 'dim-bypassed',
  },
];
