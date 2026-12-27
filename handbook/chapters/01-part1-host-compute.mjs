/**
 * Part I — Host Computing, Memory & I/O Submission
 * Covers:
 *   - Part I Big-Picture Domain Banner
 *   - Ch 2. Host Compute, Memory Hierarchy, MMU/IOMMU & Virtualization
 *   - Standalone Hierarchy Plate H1 (Memory, Cache & Buffer Residency Hierarchy)
 *   - Standalone Hierarchy Plate H2 (Virtualization, Translation & Completion Signaling)
 *   - Ch 3. Host OS Storage Stack, io_uring, SPDK & Completion Modes
 *
 * Normative references verified against PCIe Base 6.0, NVMe Base 2.4,
 * NVMe over PCIe Transport 1.4, NVM Command Set 1.3, and OCP DSSD v2.8.
 * Non-normative OS/CPU/RAM/SPDK material explicitly tagged [Host Systems Eng.].
 */

export function render(assets) {
  return /* html */ `
<!-- =========================================================================
     PART I — HOST COMPUTING, MEMORY & I/O SUBMISSION
     ========================================================================= -->
<div class="part-banner teal">
  <div class="part-eyebrow">Part I · Host Platform &amp; Software Submission Plane</div>
  <h2 class="part-title">Host Compute, Memory Hierarchy, Virtualization &amp; OS / Bypass I/O Stack</h2>
  <p class="part-desc">
    Before a single PCIe TLP leaves the Root Complex, host architecture dictates IOPS scalability, tail latency, and DMA efficiency:
    <strong>Compute, Cache &amp; DDR5 Memory (DDIO / NUMA / HugePages)</strong> &rarr;
    <strong>Address Translation &amp; Multi-Tenant Isolation (MMU / IOMMU / ATS / SR-IOV)</strong> &rarr;
    <strong>OS &amp; Kernel-Bypass Submission Engines (VFS / blk-mq / io_uring / SPDK)</strong>.
  </p>
</div>

<!-- ========================= CHAPTER 2 ========================= -->
<section class="chapter" id="ch-2">
  <header class="ch-header">
    <h2 class="ch-title">Ch 2. Host Compute, Memory Hierarchy, MMU/IOMMU &amp; Virtualization</h2>
    <span class="ch-spec-pill">Host Systems Eng. · PCIe 6.0 §9.3 / Ch.10 · NVMe 2.4 §5.3.5</span>
  </header>

  <div class="motivation-box">
    <strong>Why Host Silicon Bottlenecks Modern eSSDs [Host Systems Eng.]:</strong>
    PCIe Gen5/Gen6 enterprise SSDs sustain 14&ndash;28 GB/s and 3&ndash;5M IOPS per drive, shrinking target media response to 40&ndash;80 &mu;s.
    At this rate, host-side overhead&mdash;cross-socket NUMA fabric hops, 4-level IOMMU page-table walks from 4 KiB IOTLB thrashing,
    LLC DDIO way eviction, deep C-state wakeups, and hypervisor VM-exits on MMIO doorbell writes&mdash;frequently exceeds SSD media latency.
  </div>

  <div class="sec-h">2.1 Host Platform 4-Layer Architectural Hierarchy <span class="hint">Hardware · Memory · Isolation · Virtualization</span></div>
  <div class="card">
    <div class="tree">
      <div class="l0"><span class="tag-mini t-hw">HW</span>Host Compute Platform (Dual-Socket x86-64 / ARM64 Enterprise Server) [Host Systems Eng.]</div>
      <div class="l1"><span class="tag-mini t-hw">CPU</span>CPU Socket Complex (Cores, Private/Shared Caches, Interconnect &amp; Power States)</div>
      <div class="l2">Core Execution Pipelines &rarr; L1i/L1d (32&ndash;64 KiB, ~1 ns) &rarr; Private L2 (1&ndash;2 MiB, ~3&ndash;5 ns) &rarr; Shared LLC (64&ndash;384 MiB, ~12&ndash;25 ns)</div>
      <div class="l3">DDIO (Data Direct I/O) injects inbound PCIe DMA writes directly into a subset of LLC ways (~10&ndash;20% capacity), avoiding DDR5 round-trips unless high QD causes leaky-DMA LLC eviction.</div>
      <div class="l2">Multi-Socket NUMA Interconnect (UPI / xGMI) &amp; CPU C-States (<code>C0</code> Active, <code>C1/C1E</code> Halt, <code>C6</code> Deep Sleep)</div>
      <div class="l3">Pinning I/O threads, buffers, and MSI-X IRQs to the SSD&rsquo;s local PCIe Root Complex NUMA node avoids +60&ndash;100 ns cross-socket snoops; disabling <code>C6</code> removes 10&ndash;80 &mu;s wakeup jitter.</div>
      <div class="l1"><span class="tag-mini t-mem">MEM</span>Host Main Memory Subsystem (8&ndash;12 Channel DDR5-4800/6400 ECC)</div>
      <div class="l2">DIMM Reliability (On-Die ECC + Channel SECDED / Chipkill) &amp; Virtual Memory Page Granularity (<code>4 KiB</code> / <code>2 MiB</code> / <code>1 GiB</code>)</div>
      <div class="l3">Holds OS Page Cache, NVMe SQ/CQ ring buffers, PRP lists / SGL segments, and DMA payload buffers; <code>2 MiB</code> HugePages collapse 4-level radix walks to 3 levels and expand TLB/IOTLB reach 512&times;.</div>
      <div class="l1"><span class="tag-mini t-virt">IOMMU</span>Address Translation &amp; DMA Isolation Plane (MMU + IOMMU / VT-d / AMD-Vi)</div>
      <div class="l2">CPU MMU + L1/L2 TLB (<code>VA &rarr; HPA</code>) &amp; Platform IOMMU + IOTLB (<code>Device IOVA &rarr; HPA</code> DMA Remapping)</div>
      <div class="l3"><code>PCIe ATS</code> (Address Translation Services), Device-side <code>DevTLB</code>, <code>PRI</code> (Page Request Interface), and 20-bit <code>PASID</code> offload translations onto endpoints [PCIe 6.0 Ch. 10, pp. 1469&ndash;1516; §6.20].</div>
      <div class="l1"><span class="tag-mini t-virt">VIRT</span>Virtualization &amp; Multi-Tenancy Plane</div>
      <div class="l2">Bare Metal &rarr; Containers (cgroups/namespaces) &rarr; KVM/QEMU (Emulated NVMe / <code>virtio-blk</code>) &rarr; VFIO Direct Assign &rarr; SR-IOV PF&rarr;VF</div>
      <div class="l3">SR-IOV exposes hardware VFs with independent BAR0&ndash;BAR5 [PCIe 6.0 §9.3.1&ndash;9.3.3, pp. 1450&ndash;1462]; NVMe Shadow Doorbell Buffer Config (<code>Opcode 7Ch</code>) eliminates MMIO VM-exit traps [NVMe 2.4 §5.3.5, Fig. 584&ndash;586].</div>
    </div>
  </div>

  <div class="sec-h">2.2 Host Server Topology &amp; Dual Address Translation Mechanics <span class="hint">Hardware Plate · VA/IOVA &rarr; HPA &amp; DDIO</span></div>
  <div class="grid-2">
    <div class="fig-box">
      <div style="position:relative;display:inline-block;width:100%;max-width:230pt;aspect-ratio:3/2;margin:0 auto;">
        <img src="${assets.hostBoard}" alt="Host server system board with CPU socket, DDR5 ECC DIMMs, PCIe 6.0 slot, and Root Complex IOMMU" style="width:100%;height:100%;max-height:none;display:block;object-fit:fill;" />
        <svg viewBox="0 0 960 640" style="position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;">
          <!-- Callout 1: CPU LGA Socket -->
          <line x1="470" y1="265" x2="545" y2="128" stroke="#0f172a" stroke-width="3.2" />
          <circle cx="470" cy="265" r="7" fill="#0369a1" stroke="#ffffff" stroke-width="2.5" />
          <circle cx="555" cy="112" r="22" fill="#0f172a" stroke="#ffffff" stroke-width="3" />
          <text x="555" y="121" text-anchor="middle" fill="#ffffff" font-family="-apple-system,Inter,sans-serif" font-size="25" font-weight="800">1</text>
          <!-- Callout 2: DDR5 ECC DIMMs -->
          <line x1="720" y1="360" x2="848" y2="270" stroke="#0f172a" stroke-width="3.2" />
          <circle cx="720" cy="360" r="7" fill="#0f766e" stroke="#ffffff" stroke-width="2.5" />
          <circle cx="866" cy="256" r="22" fill="#0f766e" stroke="#ffffff" stroke-width="3" />
          <text x="866" y="265" text-anchor="middle" fill="#ffffff" font-family="-apple-system,Inter,sans-serif" font-size="25" font-weight="800">2</text>
          <!-- Callout 3: RC / IOMMU -->
          <line x1="505" y1="470" x2="365" y2="570" stroke="#0f172a" stroke-width="3.2" />
          <circle cx="505" cy="470" r="7" fill="#3730a3" stroke="#ffffff" stroke-width="2.5" />
          <circle cx="344" cy="582" r="22" fill="#3730a3" stroke="#ffffff" stroke-width="3" />
          <text x="344" y="591" text-anchor="middle" fill="#ffffff" font-family="-apple-system,Inter,sans-serif" font-size="25" font-weight="800">3</text>
          <!-- Callout 4: PCIe 6.0 x16 Slot -->
          <line x1="295" y1="368" x2="148" y2="452" stroke="#0f172a" stroke-width="3.2" />
          <circle cx="295" cy="368" r="7" fill="#b45309" stroke="#ffffff" stroke-width="2.5" />
          <circle cx="128" cy="464" r="22" fill="#b45309" stroke="#ffffff" stroke-width="3" />
          <text x="128" y="473" text-anchor="middle" fill="#ffffff" font-family="-apple-system,Inter,sans-serif" font-size="25" font-weight="800">4</text>
          <!-- Callout 5: VRM Power Delivery -->
          <line x1="275" y1="228" x2="160" y2="148" stroke="#0f172a" stroke-width="3.2" />
          <circle cx="275" cy="228" r="7" fill="#475569" stroke="#ffffff" stroke-width="2.5" />
          <circle cx="140" cy="134" r="22" fill="#475569" stroke="#ffffff" stroke-width="3" />
          <text x="140" y="143" text-anchor="middle" fill="#ffffff" font-family="-apple-system,Inter,sans-serif" font-size="25" font-weight="800">5</text>
        </svg>
      </div>
      <div class="fig-cap">
        <strong>Fig 2.1 — Host Platform Physical Spine [Host Systems Eng.]:</strong>
        <strong>&#9312;</strong> Host CPU Socket (Cores, L1/L2, Shared LLC + DDIO);
        <strong>&#9313;</strong> 8-Ch DDR5-6400 ECC DIMMs (SQ/CQ Rings, PRPs, Page Cache);
        <strong>&#9314;</strong> Root Complex &amp; IOMMU / VT-d Engine;
        <strong>&#9315;</strong> PCIe 6.0 &times;16 Slot (DMA &amp; BAR0 MMIO);
        <strong>&#9316;</strong> Multi-Phase VRM Rail (C-State Load Transients).
      </div>
    </div>

    <div class="fig-box">
      <svg viewBox="0 0 380 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Dual address translation from CPU VA and Device IOVA to HPA with HugePage collapse and DDIO LLC injection">
        <defs>
          <marker id="arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f172a" />
          </marker>
          <marker id="arr-t" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f766e" />
          </marker>
          <marker id="arr-i" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#3730a3" />
          </marker>
        </defs>
        <!-- Title Bar -->
        <rect x="2" y="2" width="376" height="20" rx="3" fill="#f1f5f9" stroke="#0f172a" stroke-width="1" />
        <text x="190" y="15" text-anchor="middle" font-family="-apple-system,Inter,sans-serif" font-size="9.2" font-weight="800" fill="#0f172a">Dual Translation: CPU VA &amp; Device IOVA &rarr; HPA (+ DDIO LLC Bypass)</text>

        <!-- Left Column: CPU Side -->
        <rect x="6" y="28" width="112" height="34" rx="3" fill="#eff6ff" stroke="#0369a1" stroke-width="1.2" />
        <text x="62" y="42" text-anchor="middle" font-size="8.8" font-weight="800" fill="#0c4a6e">User / Kernel App</text>
        <text x="62" y="54" text-anchor="middle" font-family="Menlo,monospace" font-size="7.8" fill="#0369a1">Virtual Addr (VA)</text>

        <line x1="62" y1="62" x2="62" y2="78" stroke="#0f172a" stroke-width="1.3" marker-end="url(#arr-b)" />

        <rect x="6" y="80" width="112" height="58" rx="3" fill="#ffffff" stroke="#0f172a" stroke-width="1.2" />
        <text x="62" y="93" text-anchor="middle" font-size="8.6" font-weight="800" fill="#0f172a">CPU MMU &amp; TLB</text>
        <text x="62" y="104" text-anchor="middle" font-size="7.4" fill="#334155">4 KiB: 4-Lvl Radix Walk</text>
        <text x="62" y="114" text-anchor="middle" font-family="Menlo,monospace" font-size="7.0" fill="#64748b">PML4&rarr;PDPT&rarr;PD&rarr;PT</text>
        <rect x="10" y="118" width="104" height="15" rx="2" fill="#dcfce7" stroke="#15803d" stroke-width="0.8" />
        <text x="62" y="128" text-anchor="middle" font-size="6.8" font-weight="700" fill="#14532d">2 MiB HugePage: Drop PT!</text>

        <!-- Center Column: Physical Memory & LLC DDIO -->
        <rect x="134" y="28" width="112" height="56" rx="3" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.3" />
        <text x="190" y="41" text-anchor="middle" font-size="8.8" font-weight="800" fill="#115e59">CPU Shared LLC</text>
        <text x="190" y="53" text-anchor="middle" font-size="7.6" font-weight="700" fill="#0f766e">DDIO Way Subset</text>
        <text x="190" y="64" text-anchor="middle" font-size="7.1" fill="#334155">Direct PCIe DMA Inject</text>
        <text x="190" y="75" text-anchor="middle" font-family="Menlo,monospace" font-size="7.0" fill="#0f766e">~15 ns (Skips DDR5!)</text>

        <rect x="134" y="160" width="112" height="50" rx="3" fill="#fffbeb" stroke="#b45309" stroke-width="1.3" />
        <text x="190" y="174" text-anchor="middle" font-size="8.8" font-weight="800" fill="#78350f">Host DDR5 ECC</text>
        <text x="190" y="186" text-anchor="middle" font-family="Menlo,monospace" font-size="7.8" font-weight="700" fill="#b45309">Host Phys Addr (HPA)</text>
        <text x="190" y="198" text-anchor="middle" font-size="7.2" fill="#334155">SQ/CQ · PRPs · Buffers</text>
        <text x="190" y="207" text-anchor="middle" font-family="Menlo,monospace" font-size="6.9" fill="#64748b">~75&ndash;100 ns local NUMA</text>

        <!-- Right Column: PCIe Device & IOMMU -->
        <rect x="262" y="28" width="112" height="44" rx="3" fill="#eef2ff" stroke="#3730a3" stroke-width="1.2" />
        <text x="318" y="41" text-anchor="middle" font-size="8.6" font-weight="800" fill="#312e81">NVMe eSSD DMA</text>
        <text x="318" y="53" text-anchor="middle" font-family="Menlo,monospace" font-size="7.4" fill="#3730a3">IOVA + 20b PASID</text>
        <text x="318" y="65" text-anchor="middle" font-size="7.0" fill="#475569">ATS DevTLB (Optional)</text>

        <line x1="318" y1="72" x2="318" y2="88" stroke="#3730a3" stroke-width="1.3" marker-end="url(#arr-i)" />

        <rect x="262" y="90" width="112" height="58" rx="3" fill="#ffffff" stroke="#3730a3" stroke-width="1.2" />
        <text x="318" y="103" text-anchor="middle" font-size="8.6" font-weight="800" fill="#312e81">IOMMU / IOTLB</text>
        <text x="318" y="114" text-anchor="middle" font-size="7.3" fill="#334155">VT-d / AMD-Vi Remap</text>
        <text x="318" y="124" text-anchor="middle" font-size="7.1" fill="#475569">4K Miss: 150&ndash;300 ns walk</text>
        <rect x="268" y="129" width="100" height="14" rx="2" fill="#eef2ff" stroke="#6366f1" stroke-width="0.8" />
        <text x="318" y="139" text-anchor="middle" font-size="7.0" font-weight="700" fill="#312e81">2M Pages: 512&times; Reach</text>

        <!-- Arrows to HPA & DDIO -->
        <!-- MMU -> HPA -->
        <path d="M 62 138 L 62 185 L 132 185" fill="none" stroke="#0f172a" stroke-width="1.3" marker-end="url(#arr-b)" />
        <text x="95" y="179" text-anchor="middle" font-family="Menlo,monospace" font-size="7.2" font-weight="700" fill="#0f172a">HPA</text>
        <!-- MMU <-> LLC -->
        <path d="M 118 95 L 154 95 L 154 86" fill="none" stroke="#0f766e" stroke-width="1.1" stroke-dasharray="3,2" marker-end="url(#arr-t)" />
        <!-- IOMMU -> HPA -->
        <path d="M 318 148 L 318 185 L 248 185" fill="none" stroke="#3730a3" stroke-width="1.3" marker-end="url(#arr-i)" />
        <text x="284" y="179" text-anchor="middle" font-family="Menlo,monospace" font-size="7.2" font-weight="700" fill="#3730a3">HPA</text>
        <!-- IOMMU -> DDIO LLC Injection -->
        <path d="M 262 106 L 222 106 L 222 86" fill="none" stroke="#0f766e" stroke-width="1.5" marker-end="url(#arr-t)" />
        <text x="242" y="102" text-anchor="middle" font-size="7.0" font-weight="800" fill="#0f766e">DDIO</text>
        <!-- LLC <-> DDR5 -->
        <line x1="190" y1="84" x2="190" y2="158" stroke="#64748b" stroke-width="1.1" stroke-dasharray="3,2" marker-end="url(#arr-b)" />
        <rect x="164" y="119" width="52" height="12" rx="2" fill="#ffffff" />
        <text x="190" y="128" text-anchor="middle" font-size="6.9" fill="#475569">Evict / Fill</text>

        <!-- Footer Legend Strip -->
        <rect x="6" y="220" width="368" height="24" rx="2.5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.9" />
        <text x="190" y="231" text-anchor="middle" font-size="7.2" font-weight="700" fill="#0f172a">Virtualization: Guest VA &rarr; Guest PA (gPA) &rarr; Host PA (HPA) via EPT/NPT (2-Stage)</text>
        <text x="190" y="240" text-anchor="middle" font-size="6.9" fill="#475569">ATS/PRI/PASID [PCIe 6.0 Ch. 10, p. 1469; §6.20] · Shadow Doorbell Opcode 7Ch [NVMe 2.4 §5.3.5]</text>
      </svg>
      <div class="fig-cap">
        <strong>Fig 2.2 — Host MMU &amp; IOMMU Translation Paths:</strong>
        CPU threads resolve <code>VA&rarr;HPA</code> while NVMe DMA resolves <code>IOVA&rarr;HPA</code>.
        <code>2 MiB</code> HugePages drop the PT radix level; DDIO injects inbound CQE/read DMA straight into LLC.
      </div>
    </div>
  </div>

  <div class="sec-h">2.3 Host vs. Target Configuration Trade-Off Matrix <span class="hint">Tuning Knobs · Latency &amp; Throughput Effects</span></div>
  <table class="dense">
    <thead>
      <tr>
        <th style="width:16%;">Config Knob</th>
        <th style="width:18%;">Baseline / Default</th>
        <th style="width:20%;">Enterprise Target</th>
        <th style="width:22%;">Host CPU &amp; Memory Effect</th>
        <th style="width:16%;">Target SSD Impact</th>
        <th style="width:8%;">Ref.</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">NUMA Affinity</td>
        <td>Unpinned threads; cross-socket DMA allowed</td>
        <td>Pin app, HugePages &amp; IRQs to local RC node</td>
        <td>Eliminates +60&ndash;100 ns UPI/xGMI hop &amp; remote snoop traffic</td>
        <td>Higher sustained BW; tighter p99.9 latency</td>
        <td class="mono">Host Eng.</td>
      </tr>
      <tr>
        <td class="k">Page Granularity</td>
        <td><code>4 KiB</code> base pages (4-level walk)</td>
        <td><code>2 MiB</code> HugePages / <code>1 GiB</code> (SPDK pools)</td>
        <td>512&times; TLB/IOTLB reach; eliminates IOTLB walk stalls</td>
        <td>Enables 0-overhead single-SGL DMA</td>
        <td class="mono">Host Eng.</td>
      </tr>
      <tr>
        <td class="k">IOMMU Mode</td>
        <td>Strict VT-d / AMD-Vi (4 KiB remap)</td>
        <td><code>iommu=pt</code> (bare metal) or Strict + ATS/DevTLB</td>
        <td><code>pt</code> bypasses remap; ATS caches translations in SSD DevTLB</td>
        <td>Prevents DMA stall under high-QD scatter</td>
        <td class="mono">PCIe 6.0 Ch.10</td>
      </tr>
      <tr>
        <td class="k">LLC DDIO Mode</td>
        <td>Default (~2 LLC ways allocated to I/O)</td>
        <td>Right-sized DDIO ways or non-temporal DMA</td>
        <td>Hits LLC (~15 ns) for CQEs/small I/O; avoids leaky-DMA thrash</td>
        <td>Cuts PCIe write completion backpressure</td>
        <td class="mono">Host Eng.</td>
      </tr>
      <tr>
        <td class="k">CPU C-States</td>
        <td><code>C6</code> deep sleep enabled on idle cores</td>
        <td>Cap at <code>C0/C1</code> on latency-critical cores</td>
        <td>Higher idle power; eliminates 10&ndash;80 &mu;s core wake latency</td>
        <td>Prevents artificial p99.99 read spikes</td>
        <td class="mono">Host Eng.</td>
      </tr>
      <tr>
        <td class="k">Virtualization</td>
        <td>QEMU emulated NVMe / <code>virtio-blk</code></td>
        <td>VFIO or SR-IOV VF + Shadow Doorbell (<code>7Ch</code>)</td>
        <td>Eliminates virtqueue copy &amp; MMIO doorbell VM-exit traps (&gt;95%)</td>
        <td>Per-VF HW isolation &amp; line-rate IOPS</td>
        <td class="mono">PCIe 6.0 §9.3<br/>NVMe §5.3.5</td>
      </tr>
    </tbody>
  </table>

  <div class="sec-h">2.4 Worked Engineering Calculations <span class="hint">IOTLB Reach · NUMA &amp; VM-Exit Budgets</span></div>
  <div class="grid-2">
    <div class="math-box">
      <div class="math-title">Calc 2.1 — 4 KiB vs. 2 MiB HugePage IOTLB Reach [Host Systems Eng.]</div>
      Assume a platform IOMMU with <strong>1,024 IOTLB entries</strong> serving an NVMe drive at <code>QD = 256</code> with <code>64 KiB</code> buffers (active DMA working set = <code>16 MiB</code>):
      <div class="eq-line">Reach<sub>4K</sub> = 1,024 &times; 4 KiB = <strong>4 MiB</strong> (4,096 active pages &rArr; <strong>4&times; overflow</strong>)</div>
      <div class="eq-line">Reach<sub>2M</sub> = 1,024 &times; 2 MiB = <strong>2,048 MiB = 2 GiB</strong> (<strong>512&times; reach!</strong>)</div>
      <strong>Takeaway:</strong> At <code>4 KiB</code>, every DMA burst thrashes the IOTLB, incurring 150&ndash;300 ns 4-level page-table walks per miss. With <code>2 MiB</code> HugePages, the entire <code>16 MiB</code> ring occupies only <strong>8 entries (0.8%)</strong>, achieving ~100% IOTLB hit rate and dropping one radix walk level.
    </div>
    <div class="math-box">
      <div class="math-title">Calc 2.2 — Cross-NUMA &amp; Shadow Doorbell VM-Exit Cost [Host Eng. · NVMe 2.4 §5.3.5]</div>
      <strong>(A) Cross-NUMA DMA:</strong> 1 remote NVMe I/O touches &ge;3 cachelines (SQE, data, CQE) + MMIO doorbell (~80 ns hop each &rArr; +0.4&ndash;1.0 &mu;s jitter) and steals <code>14&ndash;28 GB/s</code> of cross-socket coherent interconnect BW.<br/>
      <strong>(B) Virtualized Doorbell Trap:</strong> Without Shadow Doorbell (<code>Opcode 7Ch</code>), each guest <code>SQyTDBL</code> MMIO write triggers a ~<code>2.0 &mu;s</code> VM-exit at <code>500K IOPS/VF</code>:
      <div class="eq-line">CPU<sub>trap</sub> = 500,000 IOPS &times; 2.0 &mu;s = <strong>1.00 full CPU core</strong> lost to VM-exits!</div>
      Enabling <strong>Shadow Doorbell + EventIdx</strong> (<code>PRP1/PRP2</code>, NVMe 2.4 Fig. 584&ndash;586) keeps guest updates in RAM, cutting VM-exits &gt;95% (<strong>&lt;0.05 cores</strong>).
    </div>
  </div>

  <div class="impact-strip">
    <div class="impact-col fw">
      <strong>Firmware Impact</strong>
      Controller implements Shadow Doorbell polling (<code>Opcode 7Ch</code>, §B.5.2), SR-IOV Secondary Controller VQ/VI resource partitioning, and ATS DevTLB invalidation responses.
    </div>
    <div class="impact-col nand">
      <strong>NAND / Media Impact</strong>
      Host NUMA stalls, IOTLB misses, and VM-exit bursts starve write-coalescing queues, lowering effective NAND die/plane parallelism and inflating p99.9 latency.
    </div>
    <div class="impact-col spec">
      <strong>Normative Spec Pointers</strong>
      <code>PCIe 6.0 §9.3.1&ndash;9.3.3 (pp. 1450&ndash;1462)</code> SR-IOV; <code>PCIe 6.0 Ch. 10 (pp. 1469&ndash;1516) &amp; §6.20</code> ATS/PRI/PASID; <code>NVMe 2.4 §5.3.5 (Fig. 584&ndash;586)</code> Shadow Doorbell.
    </div>
  </div>
</section>

<!-- ========================= HIERARCHY PLATE H1 ========================= -->
<section class="hierarchy-plate" id="plate-h1">
  <header class="ch-header teal">
    <h2 class="ch-title">Plate H1 · Complete Memory, Cache &amp; Buffer Residency Hierarchy</h2>
    <span class="ch-spec-pill">Host &rarr; PCIe BAR &rarr; Controller &rarr; 3D NAND · NVMe 2.4 §8.2 · OCP v2.8 §7.8</span>
  </header>

  <div class="fig-box">
    <svg viewBox="0 0 720 272" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="8-tier memory, cache, and buffer residency hierarchy from CPU L1/LLC down to 3D NAND media">
      <!-- Domain Group Brackets (Left) -->
      <rect x="4" y="6" width="16" height="96" rx="2.5" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.9" />
      <text x="12" y="54" text-anchor="middle" font-size="7.4" font-weight="800" fill="#0c4a6e" transform="rotate(-90 12 54)">HOST DOMAIN</text>

      <rect x="4" y="106" width="16" height="63" rx="2.5" fill="#eef2ff" stroke="#3730a3" stroke-width="0.9" />
      <text x="12" y="138" text-anchor="middle" font-size="7.1" font-weight="800" fill="#312e81" transform="rotate(-90 12 138)">PCIE BAR</text>

      <rect x="4" y="173" width="16" height="94" rx="2.5" fill="#fef3c7" stroke="#b45309" stroke-width="0.9" />
      <text x="12" y="220" text-anchor="middle" font-size="7.3" font-weight="800" fill="#78350f" transform="rotate(-90 12 220)">TARGET eSSD</text>

      <!-- Column Headers -->
      <text x="200" y="13" text-anchor="middle" font-size="8.0" font-weight="800" fill="#0f172a">RESIDENCY TIER &amp; PRIMARY STORAGE STRUCTURES</text>
      <text x="488" y="13" text-anchor="middle" font-size="8.0" font-weight="800" fill="#0f172a">TYPICAL ACCESS LATENCY (LOG SCALE)</text>
      <text x="664" y="13" text-anchor="middle" font-size="8.0" font-weight="800" fill="#0f172a">PERSISTENCE</text>

      <!-- Tier 1: CPU L1/L2/LLC DDIO -->
      <rect x="26" y="18" width="352" height="27" rx="3" fill="#f0f9ff" stroke="#0369a1" stroke-width="1" />
      <text x="33" y="29.5" font-size="8.2" font-weight="800" fill="#0c4a6e">T1. CPU L1 / L2 / Shared LLC (DDIO Ways)</text>
      <text x="33" y="40" font-size="7.1" fill="#334155">Hot SQ/CQ cachelines, kernel structs, inbound PCIe DMA writes via DDIO</text>
      <rect x="388" y="23" width="28" height="17" rx="2" fill="#0369a1" />
      <text x="422" y="34.5" font-family="Menlo,monospace" font-size="7.4" font-weight="700" fill="#0f172a">1&ndash;20 ns</text>
      <rect x="618" y="23" width="96" height="17" rx="2" fill="#f1f5f9" stroke="#64748b" stroke-width="0.7" />
      <text x="666" y="34" text-anchor="middle" font-size="7.1" font-weight="700" fill="#475569">Volatile (CPU)</text>

      <!-- Tier 2: Host DDR5 DRAM -->
      <rect x="26" y="48" width="352" height="27" rx="3" fill="#f0f9ff" stroke="#0284c7" stroke-width="1" />
      <text x="33" y="59.5" font-size="8.2" font-weight="800" fill="#0c4a6e">T2. Host DDR5 ECC DRAM (Page Cache / SQ-CQ / PRPs)</text>
      <text x="33" y="70" font-size="7.1" fill="#334155">OS Page Cache, SQ/CQ rings, PRP lists, SGL segments, HugePage DMA buffers</text>
      <rect x="388" y="53" width="52" height="17" rx="2" fill="#0284c7" />
      <text x="446" y="64.5" font-family="Menlo,monospace" font-size="7.4" font-weight="700" fill="#0f172a">75&ndash;110 ns</text>
      <rect x="618" y="53" width="96" height="17" rx="2" fill="#f1f5f9" stroke="#64748b" stroke-width="0.7" />
      <text x="666" y="64" text-anchor="middle" font-size="7.1" font-weight="700" fill="#475569">Volatile (ECC)</text>

      <!-- Tier 3: HMB -->
      <rect x="26" y="78" width="352" height="24" rx="3" fill="#fff1f2" stroke="#be123c" stroke-width="0.9" stroke-dasharray="3,2" />
      <text x="33" y="89" font-size="8.0" font-weight="800" fill="#881337">T3. Host Memory Buffer (HMB · FID 0Dh)</text>
      <text x="33" y="98.5" font-size="6.9" fill="#475569">Client DRAM-less SSD L2P borrow [NVMe 2.4 §8.2.4] &mdash; DISABLED on OCP eSSDs</text>
      <rect x="388" y="82" width="78" height="16" rx="2" fill="#be123c" />
      <text x="472" y="93" font-family="Menlo,monospace" font-size="7.3" font-weight="700" fill="#881337">~0.5&ndash;1.5 &mu;s</text>
      <rect x="618" y="82" width="96" height="16" rx="2" fill="#ffe4e6" stroke="#be123c" stroke-width="0.7" />
      <text x="666" y="92.5" text-anchor="middle" font-size="6.9" font-weight="700" fill="#881337">Volatile (No PLP)</text>

      <!-- Tier 4: PCIe BAR0/BAR2 MMIO -->
      <rect x="26" y="106" width="352" height="28" rx="3" fill="#eef2ff" stroke="#3730a3" stroke-width="1" />
      <text x="33" y="117.5" font-size="8.2" font-weight="800" fill="#312e81">T4. PCIe BAR0 / BAR2 MMIO (MLBAR Registers &amp; Doorbells)</text>
      <text x="33" y="128.5" font-size="7.1" fill="#334155">Uncacheable regs (CAP/CC/CSTS) &amp; Doorbells 1000h+ [NVMe PCIe 1.4 §3.1.2.1]</text>
      <rect x="388" y="111" width="90" height="17" rx="2" fill="#4338ca" />
      <text x="484" y="122.5" font-family="Menlo,monospace" font-size="7.4" font-weight="700" fill="#0f172a">0.4&ndash;1.2 &mu;s (UC)</text>
      <rect x="618" y="111" width="96" height="17" rx="2" fill="#eef2ff" stroke="#4338ca" stroke-width="0.7" />
      <text x="666" y="122" text-anchor="middle" font-size="7.0" font-weight="700" fill="#312e81">Ctrl Register Space</text>

      <!-- Tier 5: CMB & PMR -->
      <rect x="26" y="138" width="352" height="30" rx="3" fill="#eef2ff" stroke="#4f46e5" stroke-width="1" />
      <text x="33" y="149.5" font-size="8.2" font-weight="800" fill="#312e81">T5. Controller Memory Buffer (CMB) &amp; Persistent Memory Region (PMR)</text>
      <text x="33" y="160.5" font-size="7.0" fill="#334155">PCIe-exposed SSD RAM: SQ/PRP/P2P staging (CMB 38h) or PLP byte-persist (PMR E00h)</text>
      <rect x="388" y="144" width="96" height="17" rx="2" fill="#6366f1" />
      <text x="490" y="155.5" font-family="Menlo,monospace" font-size="7.4" font-weight="700" fill="#0f172a">0.5&ndash;1.5 &mu;s</text>
      <rect x="618" y="144" width="96" height="17" rx="2" fill="#e0e7ff" stroke="#4338ca" stroke-width="0.7" />
      <text x="666" y="155" text-anchor="middle" font-size="6.9" font-weight="700" fill="#312e81">CMB Vol / PMR PLP</text>

      <!-- Tier 6: SSD On-Die SRAM & TCM -->
      <rect x="26" y="173" width="352" height="27" rx="3" fill="#fffbeb" stroke="#d97706" stroke-width="1" />
      <text x="33" y="184.5" font-size="8.2" font-weight="800" fill="#78350f">T6. SSD On-Die HFIFO / NFIFO SRAM &amp; Core TCM</text>
      <text x="33" y="195" font-size="7.1" fill="#334155">ASIC ingress/egress DMA FIFOs, FW hot code/stack, LDPC parity &amp; XOR buffers</text>
      <rect x="388" y="178" width="36" height="17" rx="2" fill="#d97706" />
      <text x="430" y="189.5" font-family="Menlo,monospace" font-size="7.4" font-weight="700" fill="#0f172a">2&ndash;15 ns (ASIC)</text>
      <rect x="618" y="178" width="96" height="17" rx="2" fill="#fef3c7" stroke="#b45309" stroke-width="0.7" />
      <text x="666" y="189" text-anchor="middle" font-size="7.0" font-weight="700" fill="#78350f">SRAM ECC + PLP</text>

      <!-- Persistence Boundary Line -->
      <line x1="24" y1="203" x2="716" y2="203" stroke="#0f766e" stroke-width="1.4" stroke-dasharray="5,3" />
      <rect x="212" y="196.5" width="304" height="12.5" rx="2" fill="#0f766e" />
      <text x="364" y="205.5" text-anchor="middle" font-size="6.8" font-weight="800" fill="#ffffff">ENTERPRISE POWER-LOSS PERSISTENCE BOUNDARY (OCP PLP-1)</text>

      <!-- Tier 7: SSD External LPDDR5 DRAM -->
      <rect x="26" y="209" width="352" height="27" rx="3" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.2" />
      <text x="33" y="220.5" font-size="8.2" font-weight="800" fill="#115e59">T7. SSD External LPDDR5/DDR4 DRAM (Write Buffer + L2P + Journal)</text>
      <text x="33" y="231" font-size="7.1" fill="#334155">Write coalescing, full L2P table (~1 GiB/TiB @ 4K IU), delta journal; MPECC + PLP</text>
      <rect x="388" y="214" width="60" height="17" rx="2" fill="#0f766e" />
      <text x="454" y="225.5" font-family="Menlo,monospace" font-size="7.4" font-weight="700" fill="#0f172a">40&ndash;80 ns (ASIC)</text>
      <rect x="618" y="214" width="96" height="17" rx="2" fill="#ccfbf1" stroke="#0f766e" stroke-width="0.8" />
      <text x="666" y="225" text-anchor="middle" font-size="7.0" font-weight="800" fill="#134e4a">PLP-Backed DRAM</text>

      <!-- Tier 8: 3D NAND Media -->
      <rect x="26" y="239" width="352" height="28" rx="3" fill="#0f172a" stroke="#0f172a" stroke-width="1.2" />
      <text x="33" y="250.5" font-size="8.2" font-weight="800" fill="#ffffff">T8. 3D Charge-Trap NAND Flash Media (pSLC / TLC / QLC Dies)</text>
      <text x="33" y="261.5" font-size="7.1" fill="#cbd5e1">Non-volatile pages (16 KiB) &amp; erase blocks; LDPC + RAIN XOR protected</text>
      <rect x="388" y="244" width="142" height="17" rx="2" fill="#0f172a" />
      <text x="536" y="255.5" font-family="Menlo,monospace" font-size="7.3" font-weight="700" fill="#0f172a">35&ndash;1,500+ &mu;s</text>
      <rect x="618" y="244" width="96" height="17" rx="2" fill="#0f172a" />
      <text x="666" y="255" text-anchor="middle" font-size="7.0" font-weight="800" fill="#5eead4">Non-Volatile Media</text>
    </svg>
  </div>

  <div class="sec-h">Memory &amp; Buffer Residency Specification Matrix <span class="hint">Latency · Bandwidth · Volatility · NVMe / OCP Governance</span></div>
  <table class="dense">
    <thead>
      <tr>
        <th style="width:17%;">Memory / Buffer Tier</th>
        <th style="width:11%;">Latency</th>
        <th style="width:12%;">Bandwidth</th>
        <th style="width:14%;">Volatility &amp; ECC</th>
        <th style="width:20%;">Owner &amp; Primary Role</th>
        <th style="width:26%;">NVMe 2.4 / OCP v2.8 Normative Rule</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">CPU L1/L2/LLC DDIO</td>
        <td class="mono">1&ndash;20 ns</td>
        <td class="mono">1&ndash;10+ TB/s</td>
        <td>Volatile · SRAM ECC</td>
        <td>Host CPU · Hot code, SQ/CQ cachelines, DDIO DMA</td>
        <td>[Host Systems Eng.] PCIe writes allocate into LLC ways; avoid oversized DMA bursts evicting app working sets.</td>
      </tr>
      <tr>
        <td class="k">Host DDR5 DRAM</td>
        <td class="mono">75&ndash;110 ns</td>
        <td class="mono">300&ndash;500 GB/s</td>
        <td>Volatile · Channel ECC</td>
        <td>Host OS / App · Page Cache, SQ/CQ rings, PRPs/SGLs</td>
        <td>Holds memory-based SQ/CQ &amp; DMA targets [NVMe 2.4 §2.2]; <code>O_DIRECT</code> / SPDK HugePages bypass Page Cache.</td>
      </tr>
      <tr>
        <td class="k">Host Memory Buf (HMB)</td>
        <td class="mono">0.5&ndash;1.5 &mu;s</td>
        <td class="mono">PCIe link BW</td>
        <td>Volatile · Host ECC</td>
        <td>Client SSD borrows Host DDR5 for FTL L2P cache</td>
        <td><code>NVMe 2.4 §8.2.4, FID 0Dh (Fig. 545&ndash;553, pp. 513&ndash;515)</code>. <strong>Disabled on OCP enterprise SSDs</strong> (mandate on-drive PLP DRAM).</td>
      </tr>
      <tr>
        <td class="k">PCIe BAR0/BAR2 MMIO</td>
        <td class="mono">0.4&ndash;1.2 &mu;s</td>
        <td class="mono">Low (4B&ndash;8B)</td>
        <td>Ctrl Regs (UC MMIO)</td>
        <td>Host writes Doorbells (<code>1000h+</code>) &amp; ctrl props</td>
        <td><code>NVMe PCIe 1.4 §3.8.1.10 (MLBAR), §3.1.2.1</code>; stride <code>2^(2+DSTRD)</code> [NVMe 2.4 Fig. 36]; uncacheable writes stall CPU if unbatched.</td>
      </tr>
      <tr>
        <td class="k">CMB &amp; PMR</td>
        <td class="mono">0.5&ndash;1.5 &mu;s</td>
        <td class="mono">PCIe link BW</td>
        <td>CMB: Vol · PMR: PLP</td>
        <td>PCIe-mapped SSD memory for SQ/PRP/P2P or byte-persist</td>
        <td>CMB: <code>NVMe 2.4 §8.2.1 (p. 738), Fig. 47&ndash;55</code> (<code>38h&ndash;60h</code>). PMR: <code>§8.2.5, Fig. 58&ndash;64</code> (<code>E00h&ndash;E18h</code>); <code>CMBMSC</code> survives FLR [§3.7.2].</td>
      </tr>
      <tr>
        <td class="k">SSD SRAM &amp; TCM</td>
        <td class="mono">2&ndash;15 ns</td>
        <td class="mono">100s GB/s</td>
        <td>Volatile · On-die ECC</td>
        <td>SSD ASIC · HFIFO/NFIFO DMA staging, FW TCM, XOR</td>
        <td>Protected by E2E datapath ECC tracked in <code>SMART-8</code> (Bytes <code>79:72</code>) [OCP v2.8 §4.8.6, p. 31]; drained by PLP on power drop.</td>
      </tr>
      <tr>
        <td class="k">SSD LPDDR5 DRAM</td>
        <td class="mono">40&ndash;80 ns</td>
        <td class="mono">25&ndash;64 GB/s</td>
        <td>PLP-Backed · MPECC</td>
        <td>SSD FTL · Write coalescing, full L2P table, delta journal</td>
        <td>OCP <code>PLP-1..9</code> (§7.8) mandates holdup energy to flush all acknowledged dirty DRAM + journal to NAND; monitored via <code>SMART-19</code> (<code>129:128</code>).</td>
      </tr>
      <tr>
        <td class="k">3D NAND Media</td>
        <td class="mono">35&ndash;1500 &mu;s</td>
        <td class="mono">14&ndash;28 GB/s agg.</td>
        <td>Non-Volatile · LDPC+RAIN</td>
        <td>Target Media · Persistent user data, FTL ckpts, FW slots</td>
        <td><code>UBER &lt; 10<sup>-18</sup></code> [OCP v2.8 §7.1 <code>UBER-1</code>]; media wear &amp; bad blocks audited via <code>SMART-1/3/4/52</code> &amp; FDP Log <code>22h</code> [NVMe 2.4 Fig. 300].</td>
      </tr>
    </tbody>
  </table>

  <div class="impact-strip" style="margin-top:4pt;margin-bottom:0;">
    <div class="impact-col fw">
      <strong>Persistence &amp; Flush Boundary</strong>
      Host DRAM is volatile (lost on host crash). Once an OCP eSSD acknowledges a write CQE, on-drive DRAM + SRAM are protected by tantalum PLP capacitors (<code>PLP-1</code>) until flushed to 3D NAND.
    </div>
    <div class="impact-col nand">
      <strong>Coalescing &amp; Sizing Rule</strong>
      Full-DRAM L2P requires ~<code>1 GiB DRAM / TiB NAND</code> at 4 KiB IU (4&times; less at 16 KiB IU). Dirty write-buffer capacity is bounded by PLP capacitor energy budget (~15&ndash;50 ms holdup).
    </div>
    <div class="impact-col spec">
      <strong>Key Spec Cross-Checks</strong>
      <code>NVMe 2.4 §8.2.1/8.2.4/8.2.5</code> (CMB/HMB/PMR); <code>NVMe PCIe 1.4 §3.1.2.1</code> (Doorbells); <code>OCP v2.8 §4.8.6 &amp; §7.8</code> (<code>SMART-8/19</code>, <code>PLP-1..9</code>).
    </div>
  </div>
</section>

<!-- ========================= HIERARCHY PLATE H2 ========================= -->
<section class="hierarchy-plate" id="plate-h2">
  <header class="ch-header indigo">
    <h2 class="ch-title">Plate H2 · Host Virtualization, Address Translation &amp; Completion Signaling</h2>
    <span class="ch-spec-pill">PCIe 6.0 §9.3 / Ch.10 · NVMe PCIe 1.4 §3.5 / §3.8.4 · NVMe 2.4 §4.2 / §5.2.30</span>
  </header>

  <div class="fig-box">
    <svg viewBox="0 0 720 296" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Parallel architectural ladders comparing Host Tenancy and Translation tiers versus Completion Signaling modes">
      <defs>
        <marker id="h2-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
        </marker>
      </defs>

      <!-- LEFT PANEL: Tenancy & Translation Ladder -->
      <rect x="4" y="4" width="350" height="288" rx="4" fill="#f8fafc" stroke="#0f172a" stroke-width="1.1" />
      <rect x="4" y="4" width="350" height="22" rx="4" fill="#0f172a" />
      <text x="179" y="18.5" text-anchor="middle" font-size="8.4" font-weight="800" fill="#ffffff">A. TENANCY, ISOLATION &amp; TRANSLATION LADDER</text>

      <!-- Tier A1: Bare Metal -->
      <rect x="14" y="34" width="330" height="40" rx="3" fill="#ffffff" stroke="#0369a1" stroke-width="1.1" />
      <text x="22" y="47" font-size="8.2" font-weight="800" fill="#0c4a6e">1. Bare Metal (Direct Host OS / SPDK)</text>
      <text x="22" y="58" font-size="7.1" fill="#334155">Single-stage VA&rarr;HPA; optional <tspan font-family="Menlo,monospace" font-weight="700">iommu=pt</tspan> bypasses DMA remap.</text>
      <text x="22" y="68" font-family="Menlo,monospace" font-size="6.8" fill="#0369a1">Traps: 0 · Multi-Tenant Isolation: None (single host trust domain)</text>
      <line x1="179" y1="74" x2="179" y2="83" stroke="#475569" stroke-width="1.1" marker-end="url(#h2-arr)" />

      <!-- Tier A2: Containers -->
      <rect x="14" y="85" width="330" height="40" rx="3" fill="#ffffff" stroke="#0f766e" stroke-width="1.1" />
      <text x="22" y="98" font-size="8.2" font-weight="800" fill="#115e59">2. Containers (Linux cgroups v2 / Namespaces)</text>
      <text x="22" y="109" font-size="7.1" fill="#334155">Shared host kernel <tspan font-family="Menlo,monospace" font-weight="700">blk-mq</tspan> &amp; <tspan font-family="Menlo,monospace" font-weight="700">nvme-pci</tspan>; IOPS throttled via cgroup blkio.</text>
      <text x="22" y="119" font-family="Menlo,monospace" font-size="6.8" fill="#0f766e">Traps: 0 VM-exits · Isolation: SW kernel boundary (shared NVMe ctrl)</text>
      <line x1="179" y1="125" x2="179" y2="134" stroke="#475569" stroke-width="1.1" marker-end="url(#h2-arr)" />

      <!-- Tier A3: KVM/QEMU virtio-blk -->
      <rect x="14" y="136" width="330" height="42" rx="3" fill="#fffbeb" stroke="#b45309" stroke-width="1.1" />
      <text x="22" y="149" font-size="8.2" font-weight="800" fill="#78350f">3. KVM / QEMU (Emulated NVMe &amp; Paravirtual virtio-blk)</text>
      <text x="22" y="160" font-size="7.1" fill="#334155">2-stage EPT/NPT (gVA&rarr;gPA&rarr;HPA); hypervisor mediates virtqueues/traps.</text>
      <text x="22" y="171" font-family="Menlo,monospace" font-size="6.8" fill="#b45309">Traps: High (kick/emulation) · Live migration easy; +15&ndash;40 &mu;s overhead</text>
      <line x1="179" y1="178" x2="179" y2="187" stroke="#475569" stroke-width="1.1" marker-end="url(#h2-arr)" />

      <!-- Tier A4: VFIO Passthrough -->
      <rect x="14" y="189" width="330" height="42" rx="3" fill="#f0f9ff" stroke="#0284c7" stroke-width="1.1" />
      <text x="22" y="202" font-size="8.2" font-weight="800" fill="#0c4a6e">4. VFIO Whole-Device Direct Assignment</text>
      <text x="22" y="213" font-size="7.1" fill="#334155">Dedicated physical SSD bound to 1 VM/SPDK; IOMMU maps gPA/IOVA&rarr;HPA.</text>
      <text x="22" y="224" font-family="Menlo,monospace" font-size="6.8" fill="#0369a1">Traps: 0 on data path (direct BAR0) · Density: 1 tenant per drive</text>
      <line x1="179" y1="231" x2="179" y2="240" stroke="#475569" stroke-width="1.1" marker-end="url(#h2-arr)" />

      <!-- Tier A5: SR-IOV PF -> VF -->
      <rect x="14" y="242" width="330" height="44" rx="3" fill="#eef2ff" stroke="#3730a3" stroke-width="1.3" />
      <text x="22" y="255" font-size="8.2" font-weight="800" fill="#312e81">5. SR-IOV PF &rarr; VFs + NVMe Secondary Controllers</text>
      <text x="22" y="266" font-size="7.0" fill="#334155">PF partitions HW VFs (<tspan font-family="Menlo,monospace" font-weight="700">PCIe 6.0 §9.3</tspan>) w/ private BAR0, ATS/PASID &amp; VQ/VI.</text>
      <text x="22" y="277" font-family="Menlo,monospace" font-size="6.8" fill="#3730a3">Shadow Doorbell (Opcode 7Ch) kills VM-exits · HW QoS for 16&ndash;128 VMs</text>

      <!-- RIGHT PANEL: Completion Signaling Ladder -->
      <rect x="366" y="4" width="350" height="288" rx="4" fill="#f8fafc" stroke="#0f172a" stroke-width="1.1" />
      <rect x="366" y="4" width="350" height="22" rx="4" fill="#3730a3" />
      <text x="541" y="18.5" text-anchor="middle" font-size="8.4" font-weight="800" fill="#ffffff">B. COMPLETION SIGNALING &amp; POLLING LADDER</text>

      <!-- Tier B1: INTx -->
      <rect x="376" y="34" width="330" height="33" rx="3" fill="#fff1f2" stroke="#be123c" stroke-width="0.9" />
      <text x="384" y="46.5" font-size="8.0" font-weight="800" fill="#881337">1. Pin-Based Legacy INTx [NVMe PCIe 1.4 §3.5]</text>
      <text x="384" y="58.5" font-size="7.0" fill="#475569">Shared wire/message emulation; serializes all CQs; unusable for high-IOPS.</text>
      <line x1="541" y1="67" x2="541" y2="74" stroke="#475569" stroke-width="1" marker-end="url(#h2-arr)" />

      <!-- Tier B2: MSI -->
      <rect x="376" y="76" width="330" height="33" rx="3" fill="#ffffff" stroke="#64748b" stroke-width="1" />
      <text x="384" y="88.5" font-size="8.0" font-weight="800" fill="#1e293b">2. Single / Multi-Message MSI (Up to 32 Vectors)</text>
      <text x="384" y="100.5" font-size="7.0" fill="#475569">In-band PCIe MWr IRQ; insufficient vectors for 64&ndash;256 core enterprise hosts.</text>
      <line x1="541" y1="109" x2="541" y2="116" stroke="#475569" stroke-width="1" marker-end="url(#h2-arr)" />

      <!-- Tier B3: MSI-X + Coalescing -->
      <rect x="376" y="118" width="330" height="38" rx="3" fill="#f0f9ff" stroke="#0369a1" stroke-width="1.1" />
      <text x="384" y="130.5" font-size="8.0" font-weight="800" fill="#0c4a6e">3. MSI-X (Up to 2,048 Vectors) + Coalescing (FID 08h)</text>
      <text x="384" y="141.5" font-size="7.0" fill="#334155">1:1 CQ-to-CPU-core affinity [NVMe PCIe 1.4 Fig. 7]; FID 08h batches by</text>
      <text x="384" y="151" font-family="Menlo,monospace" font-size="6.8" fill="#0369a1">THR (0&rsquo;s-based) &amp; TIME (100 &mu;s units) [NVMe 2.4 Fig. 543]; FID 09h per-vec.</text>
      <line x1="541" y1="156" x2="541" y2="163" stroke="#475569" stroke-width="1" marker-end="url(#h2-arr)" />

      <!-- Tier B4: Posted VF MSI-X -->
      <rect x="376" y="165" width="330" height="34" rx="3" fill="#eef2ff" stroke="#4f46e5" stroke-width="1.1" />
      <text x="384" y="177.5" font-size="8.0" font-weight="800" fill="#312e81">4. Virtualized Posted MSI-X (SR-IOV / IOMMU IRQ Remap)</text>
      <text x="384" y="189.5" font-size="7.0" fill="#334155">Hardware delivers VF interrupts directly to running vCPU without VM-exit.</text>
      <line x1="541" y1="199" x2="541" y2="206" stroke="#475569" stroke-width="1" marker-end="url(#h2-arr)" />

      <!-- Tier B5: Hybrid IOPOLL -->
      <rect x="376" y="208" width="330" height="34" rx="3" fill="#fffbeb" stroke="#b45309" stroke-width="1.1" />
      <text x="384" y="220.5" font-size="8.0" font-weight="800" fill="#78350f">5. Hybrid Interrupt / blk-mq Classic &amp; Hybrid IOPOLL</text>
      <text x="384" y="232.5" font-size="7.0" fill="#334155">Sleeps ~half estimated I/O time, then polls CQE; saves CPU at low QD.</text>
      <line x1="541" y1="242" x2="541" y2="249" stroke="#475569" stroke-width="1" marker-end="url(#h2-arr)" />

      <!-- Tier B6: Pure Phase-Tag Busy-Poll -->
      <rect x="376" y="251" width="330" height="35" rx="3" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.3" />
      <text x="384" y="263.5" font-size="8.1" font-weight="800" fill="#115e59">6. Pure Phase-Tag (P) Busy-Poll (SPDK / io_uring IOPOLL)</text>
      <text x="384" y="275.5" font-size="7.0" fill="#134e4a">Spins on CQE DW3 Bit 16 (<tspan font-family="Menlo,monospace" font-weight="700">P</tspan>) [NVMe 2.4 Fig. 99]; 0 IRQs, ~1&ndash;2 &mu;s host path.</text>
    </svg>
  </div>

  <div class="grid-2" style="margin-top:4pt;">
    <div>
      <div class="sec-h" style="margin-top:2pt;">Tenancy &amp; Translation Matrix <span class="hint">Isolation vs. Overhead</span></div>
      <table class="dense">
        <thead>
          <tr>
            <th>Tier</th>
            <th>DMA Path</th>
            <th>VM-Exits</th>
            <th>Best Use Case</th>
          </tr>
        </thead>
        <tbody>
          <tr><td class="k">Bare Metal</td><td>Direct / <code>pt</code></td><td class="mono">0</td><td>Max IOPS DB / AI cache</td></tr>
          <tr><td class="k">Containers</td><td>Host <code>blk-mq</code></td><td class="mono">0</td><td>Trusted microservices</td></tr>
          <tr><td class="k">virtio-blk</td><td>Hypervisor</td><td class="mono">High</td><td>Live-migratable cloud VMs</td></tr>
          <tr><td class="k">VFIO</td><td>IOMMU remap</td><td class="mono">0 data</td><td>Dedicated NVMe VM / SPDK</td></tr>
          <tr><td class="k">SR-IOV VF</td><td>IOMMU + ATS</td><td class="mono">~0 (7Ch)</td><td>Multi-tenant bare-metal speed</td></tr>
        </tbody>
      </table>
    </div>
    <div>
      <div class="sec-h" style="margin-top:2pt;">Completion Signaling Matrix <span class="hint">Latency vs. CPU Cost</span></div>
      <table class="dense">
        <thead>
          <tr>
            <th>Mode</th>
            <th>Vectors</th>
            <th>Host Lat.</th>
            <th>CPU Cost &amp; Trade-Off</th>
          </tr>
        </thead>
        <tbody>
          <tr><td class="k">INTx / MSI</td><td class="mono">1&ndash;32</td><td class="mono">High</td><td>Legacy; IRQ lock contention</td></tr>
          <tr><td class="k">MSI-X Raw</td><td class="mono">&le;2,048</td><td class="mono">~4&ndash;8 &mu;s</td><td>Scales 1:1/core; IRQ storm &gt;1M IOPS</td></tr>
          <tr><td class="k">Coalesced</td><td class="mono">&le;2,048</td><td class="mono">+TIME</td><td><code>FID 08h</code>: cuts IRQs, adds tail lat.</td></tr>
          <tr><td class="k">Hybrid Poll</td><td class="mono">Poll+IRQ</td><td class="mono">~3&ndash;5 &mu;s</td><td>Balanced CPU vs p99 latency</td></tr>
          <tr><td class="k">Phase Poll</td><td class="mono">0 IRQ</td><td class="mono">~1&ndash;2 &mu;s</td><td>100% core burn; 2.5M+ IOPS/core</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <div class="card tint-blue" style="margin-top:4pt;margin-bottom:0;">
    <strong>Architectural Selection Rule [PCIe 6.0 §9.3 / Ch.10 · NVMe 2.4 §4.2.1 &amp; §5.3.5]:</strong>
    Combine <strong>SR-IOV VFs + 2 MiB HugePages + ATS/DevTLB + Shadow Doorbell (<code>Opcode 7Ch</code>)</strong> when sharing one 32&ndash;64 TB Gen6 eSSD across 16&ndash;64 cloud tenants without sacrificing p99.9 latency.
    Switch from <strong>MSI-X</strong> to <strong>Phase-Tag <code>P</code> polling</strong> once per-core IOPS exceeds ~<code>150K&ndash;250K IOPS/core</code>, where interrupt entry/exit cycles surpass polling spin cost.
  </div>
</section>

<!-- ========================= CHAPTER 3 ========================= -->
<section class="chapter" id="ch-3">
  <header class="ch-header teal">
    <h2 class="ch-title">Ch 3. Host OS Storage Stack, <code>io_uring</code>, SPDK &amp; Completion Modes</h2>
    <span class="ch-spec-pill">Host Systems Eng. · NVMe 2.4 §4.2 / §5.2.30 · NVM 1.3 Fig. 123 · OCP SMART-21</span>
  </header>

  <div class="motivation-box">
    <strong>Why Kernel Bypass &amp; Queue Alignment Matter [Host Systems Eng.]:</strong>
    Traditional POSIX buffered I/O crosses syscalls, VFS locks, page-cache copies, block-layer schedulers, and hardware interrupts&mdash;burning ~15,000 CPU cycles per I/O (capping a 3.0 GHz core at ~200K IOPS).
    Modern storage engines bypass redundant layers via <code>O_DIRECT</code>, <code>io_uring</code> (<code>SQPOLL</code>+<code>IOPOLL</code>), <code>io_uring_cmd</code> passthrough (<code>/dev/ngXnY</code>), or user-space SPDK PMD, while aligning writes to namespace <code>NPWG</code>/<code>NPWA</code> and SSD FTL Indirection Units (IUs).
  </div>

  <div class="sec-h">3.1 Host OS &amp; Bypass Storage Stack 4-Layer Hierarchy <span class="hint">App &rarr; Buffer &rarr; Engine &rarr; Kernel &rarr; IRQ/Poll</span></div>
  <div class="card">
    <div class="tree">
      <div class="l0"><span class="tag-mini t-sw">SW</span>Host Storage Submission &amp; Completion Stack [Host Systems Eng.]</div>
      <div class="l1"><span class="tag-mini t-sw">APP</span>User Application Workload Profile</div>
      <div class="l2">Access Pattern (Seq vs. Rand), Transfer Size (&le; Controller <code>MDTS</code> [NVMe 2.4 Fig. 338]), Queue Depth (<code>QD</code>), Alignment</div>
      <div class="l3">Align writes to Identify Namespace <code>NPWG</code> / <code>NPWA</code> / <code>NPDG</code> / <code>NPDA</code> (<code>NPDAL</code>) [NVM 1.3 Fig. 123] &amp; FTL IU (4 KiB / 16 KiB); misaligned writes increment OCP <code>SMART-21</code> (Bytes <code>143:136</code>) [OCP v2.8 §4.8.6, p. 31].</div>
      <div class="l1"><span class="tag-mini t-mem">BUF</span>Memory &amp; Buffer Residency Mode</div>
      <div class="l2">OS Page Cache (Buffered double-copy) &rarr; <code>O_DIRECT</code> (Zero-copy user DMA) &rarr; Pre-Registered Fixed Buffers (<code>IORING_REGISTER_BUFFERS</code> / SPDK HugePage mempool)</div>
      <div class="l3">Pre-pinned DMA buffers eliminate per-I/O <code>get_user_pages()</code> pinning, page-table walk setup, and IOMMU map/unmap teardown.</div>
      <div class="l1"><span class="tag-mini t-sw">ENG</span>I/O Submission Engine &amp; Kernel-Bypass Plane</div>
      <div class="l2">Sync POSIX (<code>pread/pwrite</code>) &rarr; Linux <code>libaio</code> &rarr; <code>io_uring</code> (Shared SQ/CQ Rings, <code>SQPOLL</code>+<code>IOPOLL</code>) &rarr; <code>io_uring_cmd</code> (<code>/dev/ngXnY</code>) &rarr; SPDK PMD</div>
      <div class="l3"><code>io_uring_cmd</code> bypasses VFS, filesystem, and <code>blk-mq</code> directly into <code>nvme-pci</code> (enabling FDP/ZNS/raw 64B SQEs); SPDK runs 100% in user space over VFIO with zero syscalls and zero IRQs.</div>
      <div class="l1"><span class="tag-mini t-sw">KERN</span>Kernel Block &amp; NVMe Driver Subsystem</div>
      <div class="l2">VFS &rarr; Filesystem (<code>XFS</code>/<code>ext4</code>) &rarr; Multi-Queue Block Layer (<code>blk-mq</code>: per-CPU <code>sw_ctx</code> &rarr; hardware <code>hw_ctx</code>) &rarr; <code>nvme-pci</code> Driver</div>
      <div class="l3"><code>blk-mq</code> maps <code>hw_ctx</code> 1:1 to NVMe SQ/CQ pairs with dedicated <code>read</code>/<code>default</code>/<code>poll</code> queue sets, eliminating global spinlocks; <code>nvme-pci</code> builds PRPs/SGLs and rings BAR0 <code>SQyTDBL</code>.</div>
      <div class="l1"><span class="tag-mini t-proto">SIG</span>Completion Signaling &amp; Interrupt Plane</div>
      <div class="l2">MSI-X per-core IRQ [NVMe PCIe 1.4 §3.5] &rarr; Coalescing <code>FID 08h</code> (<code>THR</code>/<code>TIME</code>) [NVMe 2.4 Fig. 543] &rarr; Vector Config <code>FID 09h</code> [Fig. 544] &rarr; Phase-Tag <code>P</code> Poll [Fig. 99]</div>
      <div class="l3">Polling monitors CQE <code>DW3 Bit 16 (P)</code> in host DDR5/LLC without entering kernel interrupt handlers, cutting host completion overhead to ~1&ndash;2 &mu;s.</div>
    </div>
  </div>

  <div class="sec-h">3.2 Five Submission &amp; Completion Paths Compared <span class="hint">Layer Bypass Map · blk-mq 1:1 SQ/CQ Binding</span></div>
  <div class="fig-box">
    <svg viewBox="0 0 720 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Comparison of five host storage I/O paths from POSIX buffered to SPDK PMD showing bypassed kernel layers">
      <defs>
        <marker id="p3-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.8" markerHeight="4.8" orient="auto">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f172a" />
        </marker>
        <marker id="p3-grn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f766e" />
        </marker>
      </defs>

      <!-- Horizontal Layer Bands (Background Reference) -->
      <rect x="4" y="22" width="552" height="32" rx="2" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.7" />
      <text x="10" y="41" font-size="7.1" font-weight="800" fill="#475569">USER SPACE</text>

      <line x1="4" y1="57" x2="556" y2="57" stroke="#be123c" stroke-width="1" stroke-dasharray="4,2" />
      <text x="553" y="54.5" text-anchor="end" font-size="6.4" font-weight="800" fill="#be123c">SYSCALL / KERNEL BOUNDARY</text>

      <rect x="4" y="60" width="552" height="132" rx="2" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.7" />
      <text x="10" y="73" font-size="7.0" font-weight="800" fill="#475569">VFS / FS</text>
      <text x="10" y="106" font-size="7.0" font-weight="800" fill="#475569">PAGE CACHE</text>
      <text x="10" y="139" font-size="7.0" font-weight="800" fill="#475569">blk-mq</text>
      <text x="10" y="172" font-size="7.0" font-weight="800" fill="#475569">nvme-pci</text>

      <rect x="4" y="196" width="552" height="48" rx="2.5" fill="#0f172a" />
      <text x="280" y="213" text-anchor="middle" font-size="8.2" font-weight="800" fill="#ffffff">NVMe CONTROLLER HARDWARE (PCIe 6.0 BAR0 Doorbells + Host RAM SQ/CQ Rings)</text>
      <text x="280" y="227" text-anchor="middle" font-family="Menlo,monospace" font-size="7.1" fill="#7dd3fc">SQyTDBL (1000h+) &larr; Host MWr · CQE DW3 Bit 16 (Phase Tag P) &rarr; MSI-X IRQ or Busy-Poll</text>
      <text x="280" y="239" text-anchor="middle" font-size="6.8" fill="#cbd5e1">Zero kernel locks in hardware ring plane · Up to 64K I/O SQ/CQ pairs</text>

      <!-- Path Headers -->
      <text x="115" y="14" text-anchor="middle" font-size="7.8" font-weight="800" fill="#0f172a">1. POSIX Buffered</text>
      <text x="213" y="14" text-anchor="middle" font-size="7.8" font-weight="800" fill="#0369a1">2. libaio (O_DIRECT)</text>
      <text x="311" y="14" text-anchor="middle" font-size="7.8" font-weight="800" fill="#3730a3">3. io_uring (SQ+IO)</text>
      <text x="409" y="14" text-anchor="middle" font-size="7.8" font-weight="800" fill="#b45309">4. io_uring_cmd</text>
      <text x="507" y="14" text-anchor="middle" font-size="7.8" font-weight="800" fill="#0f766e">5. SPDK PMD</text>

      <!-- COL 1: POSIX Buffered -->
      <rect x="74" y="26" width="82" height="22" rx="2.5" fill="#e2e8f0" stroke="#475569" stroke-width="0.9" />
      <text x="115" y="40" text-anchor="middle" font-size="7.1" font-weight="700" fill="#0f172a">pread / pwrite</text>
      <rect x="74" y="64" width="82" height="22" rx="2.5" fill="#f1f5f9" stroke="#64748b" stroke-width="0.9" />
      <text x="115" y="78" text-anchor="middle" font-size="7.0" fill="#1e293b">VFS + XFS/ext4</text>
      <rect x="74" y="96" width="82" height="22" rx="2.5" fill="#fef3c7" stroke="#b45309" stroke-width="0.9" />
      <text x="115" y="110" text-anchor="middle" font-size="7.0" font-weight="700" fill="#78350f">Page Cache Copy</text>
      <rect x="74" y="128" width="82" height="22" rx="2.5" fill="#f1f5f9" stroke="#64748b" stroke-width="0.9" />
      <text x="115" y="142" text-anchor="middle" font-size="7.0" fill="#1e293b">blk-mq sw&rarr;hw</text>
      <rect x="74" y="160" width="82" height="22" rx="2.5" fill="#f1f5f9" stroke="#64748b" stroke-width="0.9" />
      <text x="115" y="174" text-anchor="middle" font-size="7.0" fill="#1e293b">nvme-pci + IRQ</text>
      <line x1="115" y1="48" x2="115" y2="62" stroke="#0f172a" stroke-width="1" marker-end="url(#p3-arr)" />
      <line x1="115" y1="86" x2="115" y2="94" stroke="#0f172a" stroke-width="1" marker-end="url(#p3-arr)" />
      <line x1="115" y1="118" x2="115" y2="126" stroke="#0f172a" stroke-width="1" marker-end="url(#p3-arr)" />
      <line x1="115" y1="150" x2="115" y2="158" stroke="#0f172a" stroke-width="1" marker-end="url(#p3-arr)" />
      <line x1="115" y1="182" x2="115" y2="194" stroke="#0f172a" stroke-width="1" marker-end="url(#p3-arr)" />

      <!-- COL 2: libaio O_DIRECT -->
      <line x1="213" y1="86" x2="213" y2="126" stroke="#0369a1" stroke-width="1.2" marker-end="url(#p3-arr)" />
      <rect x="172" y="26" width="82" height="22" rx="2.5" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.9" />
      <text x="213" y="40" text-anchor="middle" font-size="7.0" font-weight="700" fill="#0c4a6e">io_submit/events</text>
      <rect x="172" y="64" width="82" height="22" rx="2.5" fill="#f0f9ff" stroke="#0369a1" stroke-width="0.9" />
      <text x="213" y="78" text-anchor="middle" font-size="7.0" fill="#0c4a6e">VFS + FS Direct</text>
      <rect x="172" y="96" width="82" height="22" rx="2.5" fill="#ffffff" stroke="#94a3b8" stroke-width="0.8" stroke-dasharray="2.5,2" />
      <text x="213" y="110" text-anchor="middle" font-size="6.8" fill="#64748b">BYPASSED</text>
      <rect x="172" y="128" width="82" height="22" rx="2.5" fill="#f0f9ff" stroke="#0369a1" stroke-width="0.9" />
      <text x="213" y="142" text-anchor="middle" font-size="7.0" fill="#0c4a6e">blk-mq sw&rarr;hw</text>
      <rect x="172" y="160" width="82" height="22" rx="2.5" fill="#f0f9ff" stroke="#0369a1" stroke-width="0.9" />
      <text x="213" y="174" text-anchor="middle" font-size="7.0" fill="#0c4a6e">nvme-pci + IRQ</text>
      <line x1="213" y1="48" x2="213" y2="62" stroke="#0f172a" stroke-width="1" marker-end="url(#p3-arr)" />
      <line x1="213" y1="150" x2="213" y2="158" stroke="#0f172a" stroke-width="1" marker-end="url(#p3-arr)" />
      <line x1="213" y1="182" x2="213" y2="194" stroke="#0f172a" stroke-width="1" marker-end="url(#p3-arr)" />

      <!-- COL 3: io_uring SQPOLL+IOPOLL -->
      <line x1="311" y1="86" x2="311" y2="126" stroke="#3730a3" stroke-width="1.2" marker-end="url(#p3-arr)" />
      <rect x="270" y="26" width="82" height="22" rx="2.5" fill="#eef2ff" stroke="#3730a3" stroke-width="1" />
      <text x="311" y="36.5" text-anchor="middle" font-size="6.9" font-weight="800" fill="#312e81">Shared SQ/CQ Ring</text>
      <text x="311" y="45" text-anchor="middle" font-size="6.3" fill="#4338ca">0 Syscall (SQPOLL)</text>
      <rect x="270" y="64" width="82" height="22" rx="2.5" fill="#eef2ff" stroke="#3730a3" stroke-width="0.9" />
      <text x="311" y="78" text-anchor="middle" font-size="7.0" fill="#312e81">FS Direct / Fixed</text>
      <rect x="270" y="96" width="82" height="22" rx="2.5" fill="#ffffff" stroke="#94a3b8" stroke-width="0.8" stroke-dasharray="2.5,2" />
      <text x="311" y="110" text-anchor="middle" font-size="6.8" fill="#64748b">BYPASSED</text>
      <rect x="270" y="128" width="82" height="22" rx="2.5" fill="#eef2ff" stroke="#3730a3" stroke-width="0.9" />
      <text x="311" y="142" text-anchor="middle" font-size="7.0" fill="#312e81">blk-mq Poll Queue</text>
      <rect x="270" y="160" width="82" height="22" rx="2.5" fill="#eef2ff" stroke="#3730a3" stroke-width="0.9" />
      <text x="311" y="174" text-anchor="middle" font-size="7.0" fill="#312e81">nvme-pci IOPOLL</text>
      <line x1="311" y1="48" x2="311" y2="62" stroke="#3730a3" stroke-width="1.2" marker-end="url(#p3-arr)" />
      <line x1="311" y1="150" x2="311" y2="158" stroke="#3730a3" stroke-width="1.2" marker-end="url(#p3-arr)" />
      <line x1="311" y1="182" x2="311" y2="194" stroke="#3730a3" stroke-width="1.2" marker-end="url(#p3-arr)" />

      <!-- COL 4: io_uring_cmd (/dev/ngXnY) -->
      <line x1="409" y1="48" x2="409" y2="158" stroke="#b45309" stroke-width="1.4" marker-end="url(#p3-arr)" />
      <rect x="368" y="26" width="82" height="22" rx="2.5" fill="#fffbeb" stroke="#b45309" stroke-width="1" />
      <text x="409" y="36.5" text-anchor="middle" font-size="6.9" font-weight="800" fill="#78350f">uring_cmd 64B SQE</text>
      <text x="409" y="45" text-anchor="middle" font-size="6.3" fill="#b45309">/dev/ngXnY Passthru</text>
      <rect x="368" y="64" width="82" height="86" rx="2.5" fill="#fffbeb" stroke="#d97706" stroke-width="0.9" stroke-dasharray="3,2" />
      <text x="409" y="102" text-anchor="middle" font-size="7.2" font-weight="800" fill="#b45309">VFS, FS &amp;</text>
      <text x="409" y="113" text-anchor="middle" font-size="7.2" font-weight="800" fill="#b45309">blk-mq</text>
      <text x="409" y="124" text-anchor="middle" font-size="7.0" font-weight="700" fill="#b45309">BYPASSED!</text>
      <rect x="368" y="160" width="82" height="22" rx="2.5" fill="#fef3c7" stroke="#b45309" stroke-width="1" />
      <text x="409" y="174" text-anchor="middle" font-size="7.0" font-weight="700" fill="#78350f">nvme-pci Direct</text>
      <line x1="409" y1="182" x2="409" y2="194" stroke="#b45309" stroke-width="1.4" marker-end="url(#p3-arr)" />

      <!-- COL 5: SPDK PMD -->
      <line x1="507" y1="48" x2="507" y2="193" stroke="#0f766e" stroke-width="1.8" marker-end="url(#p3-grn)" />
      <rect x="466" y="26" width="82" height="22" rx="2.5" fill="#ccfbf1" stroke="#0f766e" stroke-width="1.2" />
      <text x="507" y="36.5" text-anchor="middle" font-size="7.0" font-weight="800" fill="#134e4a">SPDK NVMe PMD</text>
      <text x="507" y="45" text-anchor="middle" font-size="6.3" fill="#0f766e">VFIO + 2M HugePages</text>
      <rect x="466" y="64" width="82" height="118" rx="2.5" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.1" stroke-dasharray="3,2" />
      <text x="507" y="112" text-anchor="middle" font-size="7.5" font-weight="800" fill="#0f766e">100% KERNEL</text>
      <text x="507" y="124" text-anchor="middle" font-size="7.5" font-weight="800" fill="#0f766e">BYPASS</text>
      <text x="507" y="137" text-anchor="middle" font-size="6.6" fill="#115e59">0 Syscalls · 0 IRQs</text>
      <text x="507" y="147" text-anchor="middle" font-size="6.6" fill="#115e59">Phase-Tag P Poll</text>

      <!-- Right Inset Box: blk-mq 1:1 Mapping -->
      <rect x="564" y="22" width="152" height="222" rx="3.5" fill="#f8fafc" stroke="#0f172a" stroke-width="1.1" />
      <rect x="564" y="22" width="152" height="20" rx="3.5" fill="#0f766e" />
      <text x="640" y="35" text-anchor="middle" font-size="7.6" font-weight="800" fill="#ffffff">blk-mq 1:1 SQ/CQ MAP</text>

      <rect x="574" y="50" width="132" height="32" rx="2.5" fill="#ffffff" stroke="#0369a1" stroke-width="0.9" />
      <text x="640" y="62.5" text-anchor="middle" font-size="7.3" font-weight="800" fill="#0c4a6e">Per-CPU sw_ctx</text>
      <text x="640" y="74" text-anchor="middle" font-family="Menlo,monospace" font-size="6.6" fill="#475569">Core 0 | Core 1 | ... | N</text>

      <line x1="600" y1="82" x2="600" y2="96" stroke="#0f172a" stroke-width="1" marker-end="url(#p3-arr)" />
      <line x1="640" y1="82" x2="640" y2="96" stroke="#0f172a" stroke-width="1" marker-end="url(#p3-arr)" />
      <line x1="680" y1="82" x2="680" y2="96" stroke="#0f172a" stroke-width="1" marker-end="url(#p3-arr)" />

      <rect x="574" y="98" width="132" height="36" rx="2.5" fill="#eef2ff" stroke="#3730a3" stroke-width="0.9" />
      <text x="640" y="110.5" text-anchor="middle" font-size="7.3" font-weight="800" fill="#312e81">Hardware hw_ctx</text>
      <text x="640" y="121" text-anchor="middle" font-size="6.7" fill="#334155">Dedicated Read / Default</text>
      <text x="640" y="130" text-anchor="middle" font-size="6.7" fill="#334155">&amp; Poll Queue Sets</text>

      <line x1="600" y1="134" x2="600" y2="148" stroke="#0f766e" stroke-width="1.1" marker-end="url(#p3-grn)" />
      <line x1="640" y1="134" x2="640" y2="148" stroke="#0f766e" stroke-width="1.1" marker-end="url(#p3-grn)" />
      <line x1="680" y1="134" x2="680" y2="148" stroke="#0f766e" stroke-width="1.1" marker-end="url(#p3-grn)" />

      <rect x="574" y="150" width="132" height="38" rx="2.5" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.1" />
      <text x="640" y="162.5" text-anchor="middle" font-size="7.3" font-weight="800" fill="#115e59">NVMe I/O SQ/CQ Pairs</text>
      <text x="640" y="173.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.7" fill="#0f766e">QID 1 .. QID N (Lock-Free)</text>
      <text x="640" y="183" text-anchor="middle" font-size="6.6" fill="#334155">1:1 MSI-X Vec / Core</text>

      <rect x="574" y="196" width="132" height="40" rx="2.5" fill="#fffbeb" stroke="#b45309" stroke-width="0.9" />
      <text x="640" y="208" text-anchor="middle" font-size="7.0" font-weight="800" fill="#78350f">Alignment Guard</text>
      <text x="640" y="218.5" text-anchor="middle" font-size="6.5" fill="#334155">Align LBAs to NPWA/NPWG</text>
      <text x="640" y="228.5" text-anchor="middle" font-size="6.5" fill="#334155">&amp; FTL IU; Cap I/O &le; MDTS</text>
    </svg>
    <div class="fig-cap">
      <strong>Fig 3.1 — Five Host I/O Paths &amp; <code>blk-mq</code> Queue Binding [Host Systems Eng.]:</strong>
      Moving left-to-right strips kernel software overhead: <code>io_uring_cmd</code> (<code>/dev/ngXnY</code>) eliminates VFS/block translation for native NVMe commands (FDP, ZNS), while SPDK eliminates the entire kernel path.
    </div>
  </div>

  <div class="sec-h">3.3 Host vs. Target Configuration Trade-Off Matrix <span class="hint">Engine · Buffering · Completion · Alignment</span></div>
  <table class="dense">
    <thead>
      <tr>
        <th style="width:17%;">Stack Dimension</th>
        <th style="width:20%;">Legacy / Default</th>
        <th style="width:22%;">High-Performance Target</th>
        <th style="width:23%;">Host CPU / Latency Trade-Off</th>
        <th style="width:18%;">Target SSD &amp; Spec Impact</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">I/O Engine</td>
        <td>POSIX sync / <code>libaio</code></td>
        <td><code>io_uring</code> (<code>SQPOLL+IOPOLL</code>), <code>io_uring_cmd</code>, or SPDK PMD</td>
        <td>Drops CPU cost from ~15K to ~1.2K cycles/IOPS; zero syscalls &amp; lock-free rings</td>
        <td>Sustains 2&ndash;5M IOPS; <code>io_uring_cmd</code> passes raw FDP <code>PID</code> / 64B SQEs</td>
      </tr>
      <tr>
        <td class="k">Buffer Mode</td>
        <td>OS Page Cache (buffered)</td>
        <td><code>O_DIRECT</code> + Fixed Registered Buffers / HugePages</td>
        <td>Avoids RAM double-copy &amp; per-I/O <code>get_user_pages()</code> pin/unpin cost</td>
        <td>Deterministic DMA bursts; eliminates dirty-page writeback storms</td>
      </tr>
      <tr>
        <td class="k">Completion Mode</td>
        <td>Raw MSI-X per I/O</td>
        <td>Coalesced MSI-X (<code>FID 08h</code>) or Phase-Tag <code>P</code> Busy-Poll</td>
        <td>Coalescing cuts IRQ rate but adds up to <code>TIME&times;100 &mu;s</code>; polling gives ~1&ndash;2 &mu;s</td>
        <td><code>NVMe 2.4 Fig. 99 (P bit 16)</code>; <code>Fig. 543 (THR/TIME)</code>; <code>Fig. 544 (FID 09h)</code></td>
      </tr>
      <tr>
        <td class="k">LBA Alignment</td>
        <td>Unaligned 512B / 4K writes</td>
        <td>Aligned to <code>NPWA</code> / <code>NPWG</code> / FTL IU (4K or 16K), &le; <code>MDTS</code></td>
        <td>Zero host extra work when filesystem stripe matches drive geometry</td>
        <td>Avoids SSD RMW &amp; WAF; misaligned writes trip OCP <code>SMART-21</code> (<code>143:136</code>)</td>
      </tr>
      <tr>
        <td class="k">Queue Topology</td>
        <td>Fewer queues than CPU cores</td>
        <td>1:1 per-core <code>hw_ctx</code> &harr; NVMe SQ/CQ + IRQ affinity</td>
        <td>Eliminates cross-core lock bouncing &amp; remote cacheline invalidation</td>
        <td>Matches controller multi-queue doorbell arbitration (<code>RR</code> / <code>WRR</code>)</td>
      </tr>
    </tbody>
  </table>

  <div class="sec-h">3.4 Worked Engineering Calculations <span class="hint">Little&rsquo;s Law Concurrency · Cycles/IOPS Core Budget</span></div>
  <div class="grid-2">
    <div class="math-box">
      <div class="math-title">Calc 3.1 — Little&rsquo;s Law Queue Depth &amp; Saturation [Host Systems Eng.]</div>
      Required aggregate Queue Depth to hit <strong>1,000,000 IOPS</strong> across 16 NVMe queues:
      <div class="eq-line">QD<sub>total</sub> = IOPS &times; Latency<sub>avg</sub></div>
      <div class="eq-line">@ 80 &mu;s (clean read): QD = 10<sup>6</sup> &times; 80&times;10<sup>-6</sup> = <strong>80</strong> (<code>5/queue</code>)</div>
      <div class="eq-line">@ 400 &mu;s (mixed GC): QD = 10<sup>6</sup> &times; 400&times;10<sup>-6</sup> = <strong>400</strong> (<code>25/queue</code>)</div>
      <strong>Engineering Limit:</strong> If total host QD exceeds physical NAND concurrency (<code>Channels &times; Dies &times; Planes</code>, e.g., 256), extra commands only queue in DRAM/HFIFO&mdash;inflating tail latency linearly with zero IOPS gain.
    </div>
    <div class="math-box">
      <div class="math-title">Calc 3.2 — CPU Cycles/IOPS Core Budget (@ 3.0 GHz Core) [Host Systems Eng.]</div>
      A single <code>3.0 GHz</code> core supplies <code>3.0 &times; 10<sup>9</sup> cycles/s</code>. Dividing by per-I/O stack cost yields max single-core IOPS:
      <div class="eq-line">POSIX (~15,000 cyc/IO): 3.0&times;10<sup>9</sup> / 15,000 = <strong>200K IOPS/core</strong> (15 cores/3M)</div>
      <div class="eq-line">io_uring (~4,000 cyc/IO): 3.0&times;10<sup>9</sup> / 4,000 = <strong>750K IOPS/core</strong> (4 cores/3M)</div>
      <div class="eq-line">SPDK PMD (~1,200 cyc/IO): 3.0&times;10<sup>9</sup> / 1,200 = <strong>2.50M IOPS/core</strong> (1.2 cores/3M)</div>
      <strong>Takeaway:</strong> SPDK achieves a <strong>12.5&times; CPU efficiency gain</strong> over POSIX, freeing host cores for database/AI compute.
    </div>
  </div>

  <div class="impact-strip">
    <div class="impact-col fw">
      <strong>Firmware Impact</strong>
      Batched doorbell rings reduce BAR0 MMIO write rate; interrupt coalescing (<code>FID 08h/09h</code>) shapes CQE batching; transfers &gt;<code>MDTS</code> force host driver splits and extra SQE overhead.
    </div>
    <div class="impact-col nand">
      <strong>NAND / Media Impact</strong>
      Sub-IU or misaligned writes below <code>NPWG</code>/<code>NPWA</code> force Read-Modify-Write (RMW) in controller DRAM, inflating WAF and incrementing OCP <code>SMART-21</code> (Unaligned I/O).
    </div>
    <div class="impact-col spec">
      <strong>Normative Spec Pointers</strong>
      <code>NVM 1.3 Fig. 123</code> (<code>NPWG</code>/<code>NPWA</code>/<code>NPDG</code>/<code>NPDA</code>/<code>NPDAL</code>); <code>NVMe 2.4 Fig. 338</code> (<code>MDTS</code>); <code>NVMe 2.4 §5.2.30.2.1&ndash;2 (Fig. 543&ndash;544)</code>; <code>NVMe 2.4 Fig. 99 (p. 145)</code> Phase Tag <code>P</code>; <code>OCP v2.8 §4.8.6</code>.
    </div>
  </div>
</section>
`;
}
