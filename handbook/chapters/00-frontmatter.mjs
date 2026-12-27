/**
 * Handbook Module 00 — Frontmatter (Cover Hero + Master Structured TOC)
 * and Chapter 1 (System Big Picture & End-to-End I/O Architecture Map).
 *
 * Exports `render(assets)` returning semantic HTML formatted for handbook.css.
 */

export function render(_assets) {
  return `
<!-- ===================== COVER HERO & MASTER TOC ===================== -->
<section class="frontmatter">
  <div class="cover-hero">
    <div class="cover-kicker">
      <span>ONESTORAGEWIKI · SYSTEMS ENGINEERING REFERENCE</span>
      <span>PRINT-FIRST A4 · SPEC-GROUNDED EDITION</span>
    </div>
    <h1 class="cover-title">End-to-End NVMe &amp; Enterprise Storage Systems Engineering Handbook</h1>
    <p class="cover-subtitle">
      A dense, specification-grounded architectural reference tracing enterprise PCIe eSSD I/O from host CPU caches,
      virtual memory translation, and OS/userspace submission rings across PCIe 6.0 and NVMe 2.4 into OCP datacenter
      governance, hardware security, out-of-band BMC management, controller SoC firmware, and 3D NAND flash physics.
    </p>
    <div class="badge-row">
      <span class="badge spec">PCIe Base 6.0 (64 GT/s · 256B Flit)</span>
      <span class="badge spec">NVMe Base 2.4 · NVM 1.3 · PCIe Trans. 1.4</span>
      <span class="badge ocp">OCP Datacenter NVMe SSD v2.8 / v2.7</span>
      <span class="badge sec">TCG Core 2.01 · Opal 2.30 · SPDM / IDE</span>
      <span class="badge ocp">NVMe-MI 2.2 · MCTP / SMBus / VDM</span>
      <span class="badge hw">Controller ASIC · FTL · LDPC · 3D TLC/QLC</span>
    </div>
    <div class="cover-meta-grid">
      <div class="cover-meta-cell">
        <div class="cover-meta-label">Architecture Scope</div>
        <div class="cover-meta-val">4 Parts · 9 Chapters · 5 Plates · App. A</div>
      </div>
      <div class="cover-meta-cell">
        <div class="cover-meta-label">Target Hardware</div>
        <div class="cover-meta-val">PCIe Gen4–Gen6 eSSD (E1.S / E3.S / U.2)</div>
      </div>
      <div class="cover-meta-cell">
        <div class="cover-meta-label">Citation Discipline</div>
        <div class="cover-meta-val">Exact Spec §/Fig/Page + Systems Models</div>
      </div>
      <div class="cover-meta-cell">
        <div class="cover-meta-label">Notation Convention</div>
        <div class="cover-meta-val"><span class="mono">Hex h</span> · Tabular Units · Grayscale-Safe</div>
      </div>
    </div>
  </div>

  <div class="toc-shell">
    <div class="toc-header">
      <h2>Master Engineering Table of Contents</h2>
      <span>4 Parts · 9 Chapters · 5 Hierarchy Plates (H1–H5) · Appendix A · 34 Pages</span>
    </div>

    <div class="toc-grid">
      <!-- Orientation + Part I -->
      <div class="toc-part">
        <div class="toc-part-h">Orientation &amp; Part I — Host Computing, Memory &amp; I/O Submission</div>
        <ul class="toc-list">
          <li><span class="toc-pg">pp. 2–3</span><strong>Ch 1. System Big Picture &amp; End-to-End I/O Architecture Map</strong> — Physical hardware spine vs. non-physical software/protocol/governance/FW planes, 4-domain taxonomy, and 6 canonical production stack configs.</li>
          <li><span class="toc-pg">pp. 4–5</span><strong>Ch 2. Host Compute, Memory Hierarchy, MMU/IOMMU &amp; Virtualization</strong> — CPU L1/L2/LLC DDIO, NUMA, DDR5 HugePages (4K/2M/1G), VA→HPA/IOVA translation, ATS/PASID, KVM/virtio, VFIO, SR-IOV PF/VF &amp; Shadow Doorbells.</li>
          <li class="toc-plate"><span class="toc-pg">p. 6</span><strong>Plate H1 (1-Page Poster):</strong> Complete Memory, Cache &amp; Buffer Residency Hierarchy (CPU L1/LLC → DDR5 → HMB → BAR0 → CMB/PMR → ASIC SRAM → Target LPDDR5 → 3D NAND).</li>
          <li class="toc-plate"><span class="toc-pg">p. 7</span><strong>Plate H2 (1-Page Poster):</strong> Host Virtualization, Address Translation &amp; Completion Signaling Hierarchy (Tenancy Ladders &amp; INTx/MSI-X/IOPOLL/Phase-Tag Poll).</li>
          <li><span class="toc-pg">pp. 8–9</span><strong>Ch 3. Host OS Storage Stack, <span class="mono">io_uring</span>, SPDK &amp; Completion Modes</strong> — POSIX, <span class="mono">libaio</span>, <span class="mono">io_uring</span>/<span class="mono">io_uring_cmd</span>, SPDK PMD, <span class="mono">blk-mq</span> 1:1 queue affinity, LBA alignment (<span class="mono">NPWA</span>/<span class="mono">NPWG</span>), Little's Law &amp; CPU cycle budgets.</li>
        </ul>
      </div>

      <!-- Part II -->
      <div class="toc-part teal">
        <div class="toc-part-h">Part II — Transport &amp; Core Storage Protocol</div>
        <ul class="toc-list">
          <li><span class="toc-pg">pp. 10–11</span><strong>Ch 4. PCIe 6.0 Interconnect, Transaction/Data-Link/PHY Layers &amp; DMA</strong> — Root Complex, Switch/ACS/P2P, EDSFF SFF-TA-1002 (1×4 vs. 2×2 HA), 64 GT/s PAM4, 256B Flit + FEC, TLP MRd/MWr/CplD, MPS/MRRS &amp; Extended Tags BDP math.</li>
          <li><span class="toc-pg">pp. 12–13</span><strong>Ch 5. NVMe 2.4 Protocol, Queues, Descriptors &amp; Placement Models</strong> — BAR0 registers (<span class="mono">CAP</span>/<span class="mono">CC</span>/<span class="mono">CSTS</span>), 64B SQE &amp; 16B CQE bitfields, Doorbells, RR/WRR+Urgent, PRP vs. SGL, FDP (<span class="mono">RG</span>/<span class="mono">RUH</span>/<span class="mono">RU</span>), ZNS, KV, T10 DIF/DIX &amp; atomicity.</li>
          <li class="toc-plate"><span class="toc-pg">p. 14</span><strong>Plate H3 (1-Page Poster):</strong> NVMe 2.4 Logical Storage, Data Placement (FDP/ZNS/KV) &amp; Queue Hierarchy (Subsystem → Domain → EG → NVM Set/PLM, FDP PID/RUH &amp; QID Arbitration).</li>
        </ul>
      </div>

      <!-- Part III -->
      <div class="toc-part violet">
        <div class="toc-part-h">Part III — Governance, Security &amp; Out-of-Band Management</div>
        <ul class="toc-list">
          <li><span class="toc-pg">pp. 15–18</span><strong>Ch 6. OCP Datacenter NVMe SSD v2.8/v2.7 Governance, Telemetry &amp; PLP</strong> — Extended SMART (<span class="mono">C0h</span>), Error Recovery (<span class="mono">C1h</span>), Telemetry Data Areas 1–4 (<span class="mono">FID C8h</span>), Latency Monitor (<span class="mono">C3h</span>/<span class="mono">CAh</span>), Event Injection (<span class="mono">FID C0h</span>), PLP hold-up energy &amp; hitless live FW commit (&le;1 s).</li>
          <li><span class="toc-pg">pp. 19–21</span><strong>Ch 7. Security (TCG Opal / AES-XTS / SPDM / IDE) &amp; OOB Management (NVMe-MI)</strong> — <em>7A:</em> Silicon RoT/DICE, SPDM 1.4, PCIe IDE/TDISP, TCG Core 2.01 &amp; Opal 2.30 (TPer, Admin/Locking SP, AES-XTS/KPIO, Sanitize); <em>7B:</em> BMC, 2-wire SMBus/I2C &amp; PCIe VDM, MCTP, NVMe-MI 2.2 health/VPD/FRU.</li>
          <li class="toc-plate"><span class="toc-pg">p. 22</span><strong>Plate H4 (1-Page Poster):</strong> Security Trust Chain, Erasure Ladder &amp; Out-of-Band / Telemetry Hierarchy (5-Tier Trust &amp; Erasure vs. 5-Tier BMC/NVMe-MI/OCP Observability).</li>
        </ul>
      </div>

      <!-- Part IV + Appendix -->
      <div class="toc-part amber">
        <div class="toc-part-h">Part IV — Target Silicon, Firmware Dynamics, 3D NAND &amp; Appendix A</div>
        <ul class="toc-list">
          <li><span class="toc-pg">pp. 23–25</span><strong>Ch 8. SSD Controller SoC, FTL Internals, ECC &amp; 3D NAND Flash Physics</strong> — Controller ASIC (HFE/NoC/LPDDR5/AES/LDPC/ONFI), FTL L2P Checkpoint &amp; Journal, Superblock GC/WL, TLC 8-state <span class="mono">Vth</span> &amp; 4-tier ECC recovery, 4 light-studio 3D NAND plates.</li>
          <li class="toc-plate"><span class="toc-pg">p. 26</span><strong>Plate H5 (1-Page Poster):</strong> Physical SSD Silicon &amp; 3D NAND Flash Geometry Hierarchy (EDSFF Form Factor → ASIC → Channel → Package → Die/LUN → Plane → Block → Wordline/Page → Cell).</li>
          <li><span class="toc-pg">pp. 27–28</span><strong>Ch 9. End-to-End Host-to-Firmware Dynamics &amp; Live Workload Translation</strong> — Host SQ/CQ ↔ BAR0 ↔ HFIFO ↔ DRAM ↔ FTL ↔ Die TCQ backpressure, 5 live workload traces (Seq Write, Rand 4K, Read Tail, FDP Hot/Cold, PLP Rebuild) &amp; concurrency sizing.</li>
          <li><span class="toc-pg">pp. 29–34</span><strong>Appendix A. Master Acronym, Register, Log Page &amp; Spec Index</strong> — A.1 Complete A–Z Acronym Index; A.2 NVMe 2.4 &amp; OCP v2.8 Log Pages / Feature IDs; A.3 PCIe 6.0, BAR0, TCG Opal 2.30 &amp; NVMe-MI 2.2 Identifiers.</li>
        </ul>
      </div>
    </div>

    <div style="margin-top:5pt; padding-top:4pt; border-top:0.6pt solid #cbd5e1; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:4pt; font-size:6.85pt; color:#475569;">
      <div>
        <strong>Domain Tag Legend:</strong>
        <span class="tag-mini t-hw">HW</span>Physical Silicon/Bus
        <span class="tag-mini t-mem">MEM</span>Cache/DRAM/Buffer
        <span class="tag-mini t-sw">SW</span>OS/User Stack
        <span class="tag-mini t-virt">VIRT</span>Hypervisor/SR-IOV
        <span class="tag-mini t-proto">PROTO</span>PCIe/NVMe Wire
        <span class="tag-mini t-fw">FW</span>SoC/FTL Firmware
        <span class="tag-mini t-log">LOG</span>Telemetry/SMART
        <span class="tag-mini t-spec">SPEC</span>Normative Rule
      </div>
      <div class="mono" style="font-size:6.6pt; color:#334155;">
        Every chapter follows: Motivation &amp; Tree → Visuals → Config Matrix → Worked Math → FW/NAND/Spec Strip
      </div>
    </div>
  </div>
</section>

<!-- ===================== CHAPTER 1: SYSTEM BIG PICTURE ===================== -->
<section class="chapter">
  <div class="ch-header">
    <h1 class="ch-title">Ch 1. System Big Picture &amp; End-to-End I/O Architecture Map</h1>
    <span class="ch-spec-pill">PCIe 6.0 · NVMe 2.4 · OCP v2.8 · TCG 2.30 · NVMe-MI 2.2 · 3D NAND</span>
  </div>

  <div class="motivation-box">
    <strong>Why Start with Physical Spine vs. Non-Physical Planes?</strong> Enterprise storage failures and tail-latency spikes
    almost always occur at the boundary between <em>logical abstractions</em> (OS queues, virtualized namespaces, FDP placement handles,
    FTL indirection tables, security sessions) and <em>physical silicon constraints</em> (DDR5 NUMA locality, PCIe credits/tags,
    controller SRAM/LPDDR5 bandwidth, PLP capacitor energy, and 3D NAND die-busy <span class="mono">tPROG</span>/<span class="mono">tBERS</span> physics).
    Separating the <strong>Physical Hardware Spine</strong> from the four <strong>Non-Physical Architectural Planes</strong> anchored onto it
    gives firmware, kernel, validation, and systems architects a single distortion-free map of the entire PCIe eSSD stack.
  </div>

  <div class="sec-h">
    <span>1.1 End-to-End Architecture Map: Physical Spine vs. Non-Physical Planes</span>
    <span class="hint">Host → Fabric → Target Media + Sideband</span>
  </div>

  <div class="fig-box">
    <svg viewBox="0 0 760 282" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="End-to-End Physical Hardware Spine versus Non-Physical Planes">
      <defs>
        <marker id="arr-dark" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M 0 1 L 7 4 L 0 7 z" fill="#0f172a" />
        </marker>
        <marker id="arr-blue" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 7 4 L 0 7 z" fill="#0369a1" />
        </marker>
        <marker id="arr-violet" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 7 4 L 0 7 z" fill="#6d28d9" />
        </marker>
      </defs>

      <!-- Background Zone Bands -->
      <rect x="4" y="4" width="752" height="122" rx="5" fill="#f8fafc" stroke="#94a3b8" stroke-width="0.9" stroke-dasharray="4 2.5" />
      <text x="12" y="16" font-family="-apple-system, Inter, sans-serif" font-size="7.5" font-weight="800" fill="#334155" letter-spacing="0.4">NON-PHYSICAL ARCHITECTURAL PLANES (SOFTWARE · VIRTUALIZATION · PROTOCOL · GOVERNANCE · FIRMWARE — ANCHORED TO HARDWARE BELOW)</text>

      <!-- Plane 1: Host SW & Virtualization -->
      <rect x="12" y="23" width="182" height="95" rx="4" fill="#f0f9ff" stroke="#0369a1" stroke-width="1.1" stroke-dasharray="3.5 2" />
      <rect x="12" y="23" width="182" height="15" rx="3" fill="#0369a1" />
      <text x="18" y="33" font-family="Menlo, monospace" font-size="7" font-weight="800" fill="#ffffff">PART I · HOST SW &amp; VIRT PLANE</text>
      <text x="18" y="49" font-family="-apple-system, Inter, sans-serif" font-size="7.1" font-weight="700" fill="#0c4a6e">App / DB / AI Loader (QD, Align, Block Size)</text>
      <text x="18" y="60" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• Kernel: VFS → FS → blk-mq → nvme-pci</text>
      <text x="18" y="70" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• Bypass: io_uring_cmd / SPDK PMD</text>
      <text x="18" y="80" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• Virt: KVM/virtio, VFIO, SR-IOV PF/VF</text>
      <text x="18" y="90" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• Buffers: Page Cache vs. O_DIRECT / DMA</text>
      <text x="18" y="101" font-family="Menlo, monospace" font-size="6.4" font-weight="700" fill="#0369a1">Ch 2 · Ch 3 · Plates H1 &amp; H2</text>
      <text x="18" y="112" font-family="-apple-system, Inter, sans-serif" font-size="6.3" fill="#475569">Completion: MSI-X Coalesce | IOPOLL | Phase-Tag</text>

      <!-- Plane 2: Transport & Core Storage Protocol -->
      <rect x="204" y="23" width="176" height="95" rx="4" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.1" stroke-dasharray="3.5 2" />
      <rect x="204" y="23" width="176" height="15" rx="3" fill="#0f766e" />
      <text x="210" y="33" font-family="Menlo, monospace" font-size="7" font-weight="800" fill="#ffffff">PART II · PCIe 6.0 &amp; NVMe 2.4 PLANE</text>
      <text x="210" y="49" font-family="-apple-system, Inter, sans-serif" font-size="7.1" font-weight="700" fill="#115e59">PCIe 6.0 Fabric &amp; DMA Semantics</text>
      <text x="210" y="60" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• TLP (MRd/MWr/CplD), FC Credits, Ext Tags</text>
      <text x="210" y="70" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• DLLP Replay · 256B Flit + FEC (64 GT/s)</text>
      <text x="210" y="80" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• NVMe 2.4: 64B SQE, 16B CQE, BAR0 DBs</text>
      <text x="210" y="90" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• PRP/SGL · FDP (RUH/RU) · ZNS · KV · DIF</text>
      <text x="210" y="101" font-family="Menlo, monospace" font-size="6.4" font-weight="700" fill="#0f766e">Ch 4 · Ch 5 · Plate H3</text>
      <text x="210" y="112" font-family="-apple-system, Inter, sans-serif" font-size="6.3" fill="#475569">Arbitration: RR vs. WRR+Urgent · 1×4 / 2×2 HA</text>

      <!-- Plane 3: Governance, Security & OOB -->
      <rect x="390" y="23" width="176" height="95" rx="4" fill="#f5f3ff" stroke="#6d28d9" stroke-width="1.1" stroke-dasharray="3.5 2" />
      <rect x="390" y="23" width="176" height="15" rx="3" fill="#6d28d9" />
      <text x="396" y="33" font-family="Menlo, monospace" font-size="7" font-weight="800" fill="#ffffff">PART III · OCP · SECURITY · OOB</text>
      <text x="396" y="49" font-family="-apple-system, Inter, sans-serif" font-size="7.1" font-weight="700" fill="#4c1d95">Fleet Governance, Trust &amp; Telemetry</text>
      <text x="396" y="60" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• OCP v2.8: Log C0h/C1h/C3h, Telemetry 1–4</text>
      <text x="396" y="70" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• Event Inj. (FID C0h), PLP, Hitless FW &le;1s</text>
      <text x="396" y="80" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• Trust: RoT/DICE, SPDM/IDE, TCG Opal 2.30</text>
      <text x="396" y="90" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• OOB: BMC → MCTP (SMBus/VDM) → NVMe-MI</text>
      <text x="396" y="101" font-family="Menlo, monospace" font-size="6.4" font-weight="700" fill="#6d28d9">Ch 6 · Ch 7 · Plate H4</text>
      <text x="396" y="112" font-family="-apple-system, Inter, sans-serif" font-size="6.3" fill="#475569">Crypto: AES-256-XTS / KPIO · Sanitize Ladder</text>

      <!-- Plane 4: SSD Firmware & FTL -->
      <rect x="576" y="23" width="172" height="95" rx="4" fill="#fffbeb" stroke="#b45309" stroke-width="1.1" stroke-dasharray="3.5 2" />
      <rect x="576" y="23" width="172" height="15" rx="3" fill="#b45309" />
      <text x="582" y="33" font-family="Menlo, monospace" font-size="7" font-weight="800" fill="#ffffff">PART IV · SSD FW &amp; FTL DYNAMICS</text>
      <text x="582" y="49" font-family="-apple-system, Inter, sans-serif" font-size="7.1" font-weight="700" fill="#78350f">Real-Time Target Firmware Execution</text>
      <text x="582" y="60" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• FE: SQ Fetch, Cmd Parse, DMA Engine</text>
      <text x="582" y="70" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• FTL: L2P Map, Checkpoint &amp; Delta Journal</text>
      <text x="582" y="80" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• Alloc: Superblocks, GC, Hot/Cold WL, BBT</text>
      <text x="582" y="90" font-family="-apple-system, Inter, sans-serif" font-size="6.8" fill="#1e293b">• BE: Die TCQ, Prog-Suspend, 4-Tier ECC</text>
      <text x="582" y="101" font-family="Menlo, monospace" font-size="6.4" font-weight="700" fill="#b45309">Ch 8 · Ch 9 · Plate H5</text>
      <text x="582" y="112" font-family="-apple-system, Inter, sans-serif" font-size="6.3" fill="#475569">Coupling: Host SQ ↔ HFIFO ↔ DRAM ↔ Die TCQ</text>

      <!-- Horizontal logical coupling arrows between planes -->
      <line x1="194" y1="70" x2="203" y2="70" stroke="#0369a1" stroke-width="1.2" marker-end="url(#arr-blue)" />
      <line x1="380" y1="70" x2="389" y2="70" stroke="#0369a1" stroke-width="1.2" marker-end="url(#arr-blue)" />
      <line x1="566" y1="70" x2="575" y2="70" stroke="#0369a1" stroke-width="1.2" marker-end="url(#arr-blue)" />

      <!-- Anchor drop lines from Non-Physical Planes down to Physical Hardware Spine -->
      <line x1="85" y1="118" x2="85" y2="147" stroke="#0369a1" stroke-width="1" stroke-dasharray="2.2 2" marker-end="url(#arr-blue)" />
      <line x1="162" y1="118" x2="162" y2="147" stroke="#0369a1" stroke-width="1" stroke-dasharray="2.2 2" marker-end="url(#arr-blue)" />
      <line x1="292" y1="118" x2="292" y2="147" stroke="#0f766e" stroke-width="1" stroke-dasharray="2.2" marker-end="url(#arr-dark)" />
      <line x1="438" y1="118" x2="438" y2="225" stroke="#6d28d9" stroke-width="1" stroke-dasharray="2.2 2" marker-end="url(#arr-violet)" />
      <line x1="524" y1="118" x2="524" y2="147" stroke="#6d28d9" stroke-width="1" stroke-dasharray="2.2 2" marker-end="url(#arr-violet)" />
      <line x1="588" y1="118" x2="588" y2="147" stroke="#b45309" stroke-width="1" stroke-dasharray="2.2 2" marker-end="url(#arr-dark)" />
      <line x1="680" y1="118" x2="680" y2="147" stroke="#b45309" stroke-width="1" stroke-dasharray="2.2 2" marker-end="url(#arr-dark)" />

      <!-- Physical Hardware Spine Enclosure -->
      <rect x="4" y="136" width="752" height="123" rx="5" fill="#ffffff" stroke="#0f172a" stroke-width="1.4" />
      <text x="12" y="147" font-family="-apple-system, Inter, sans-serif" font-size="7.5" font-weight="800" fill="#0f172a" letter-spacing="0.4">PHYSICAL HARDWARE SPINE (SILICON · COPPER/PCB INTERCONNECT · POWER CAPACITORS · 3D CHARGE-TRAP MEDIA)</text>

      <!-- HW 1: Host CPU Complex -->
      <rect x="12" y="153" width="110" height="62" rx="3.5" fill="#f8fafc" stroke="#0f172a" stroke-width="1.2" />
      <text x="18" y="164" font-family="Menlo, monospace" font-size="6.8" font-weight="800" fill="#0c4a6e">[HW] HOST CPU SOC</text>
      <text x="18" y="175" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">Cores · L1 / L2 / LLC</text>
      <text x="18" y="185" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">DDIO Cache Injection</text>
      <text x="18" y="195" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">MMU/TLB · IOMMU</text>
      <text x="18" y="206" font-family="Menlo, monospace" font-size="6.2" fill="#475569">Root Complex (RC)</text>

      <!-- HW 2: Host DDR5 -->
      <rect x="134" y="153" width="94" height="62" rx="3.5" fill="#eef2ff" stroke="#3730a3" stroke-width="1.2" />
      <text x="140" y="164" font-family="Menlo, monospace" font-size="6.8" font-weight="800" fill="#312e81">[MEM] HOST DDR5</text>
      <text x="140" y="175" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">SQ / CQ Ring Buffers</text>
      <text x="140" y="185" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">PRP Lists / SGLs</text>
      <text x="140" y="195" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">Page Cache / Fixed</text>
      <text x="140" y="206" font-family="Menlo, monospace" font-size="6.2" fill="#475569">4K / 2M / 1G Pages</text>

      <!-- HW 3: PCIe Fabric / Switch / EDSFF -->
      <rect x="242" y="153" width="128" height="62" rx="3.5" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.2" />
      <text x="248" y="164" font-family="Menlo, monospace" font-size="6.8" font-weight="800" fill="#115e59">[BUS] PCIe 6.0 FABRIC</text>
      <text x="248" y="175" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">Switch (ACS/P2P) / Retimer</text>
      <text x="248" y="185" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">EDSFF SFF-TA-1002 Slot</text>
      <text x="248" y="195" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">1×4 Single or 2×2 Dual-Port</text>
      <text x="248" y="206" font-family="Menlo, monospace" font-size="6.2" fill="#0f766e">64 GT/s PAM4 · ~28 GB/s eff.</text>

      <!-- HW 4: SSD Controller ASIC -->
      <rect x="386" y="153" width="212" height="62" rx="3.5" fill="#fffbeb" stroke="#0f172a" stroke-width="1.3" />
      <text x="392" y="164" font-family="Menlo, monospace" font-size="6.8" font-weight="800" fill="#78350f">[HW] eSSD CONTROLLER ASIC + TARGET DRAM</text>
      <text x="392" y="175" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">• HFE (BAR0/HFIFO) · 512b AXI4 NoC · Multi-Core ARM</text>
      <text x="392" y="185" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">• Inline AES-256-XTS · QC-LDPC + RAIN XOR Parity</text>
      <text x="392" y="195" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">• Target LPDDR5 (MPECC): Write Coalesce + L2P Map</text>
      <text x="392" y="206" font-family="Menlo, monospace" font-size="6.2" fill="#b45309">8–16 Ch ONFI 5.1 / Toggle 5.0 (2400–3600 MT/s)</text>

      <!-- HW 5: 3D NAND Flash Array -->
      <rect x="614" y="153" width="134" height="62" rx="3.5" fill="#f0f9ff" stroke="#0f172a" stroke-width="1.3" />
      <text x="620" y="164" font-family="Menlo, monospace" font-size="6.8" font-weight="800" fill="#0c4a6e">[MEDIA] 3D NAND ARRAY</text>
      <text x="620" y="175" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">Packages → Dies (LUNs)</text>
      <text x="620" y="185" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">2–4 Planes + 16 KiB Regs</text>
      <text x="620" y="195" font-family="-apple-system, Inter, sans-serif" font-size="6.7" fill="#1e293b">Blocks → Wordlines/Pages</text>
      <text x="620" y="206" font-family="Menlo, monospace" font-size="6.2" fill="#0369a1">Charge-Trap TLC / QLC Cells</text>

      <!-- Primary Hardware Data-Path Bus Arrows -->
      <line x1="122" y1="184" x2="133" y2="184" stroke="#0f172a" stroke-width="1.4" marker-start="url(#arr-dark)" marker-end="url(#arr-dark)" />
      <line x1="228" y1="184" x2="241" y2="184" stroke="#0f172a" stroke-width="1.5" marker-start="url(#arr-dark)" marker-end="url(#arr-dark)" />
      <line x1="370" y1="184" x2="385" y2="184" stroke="#0f172a" stroke-width="1.5" marker-start="url(#arr-dark)" marker-end="url(#arr-dark)" />
      <line x1="598" y1="184" x2="613" y2="184" stroke="#0f172a" stroke-width="1.5" marker-start="url(#arr-dark)" marker-end="url(#arr-dark)" />

      <!-- Bottom Sideband / Power Hardware Strip inside Spine -->
      <rect x="242" y="226" width="234" height="25" rx="3" fill="#f5f3ff" stroke="#6d28d9" stroke-width="1" />
      <text x="249" y="237" font-family="Menlo, monospace" font-size="6.5" font-weight="800" fill="#4c1d95">[OOB HW] SERVER BMC ↔ 2-WIRE SMBus/I2C/I3C + VPD EEPROM</text>
      <text x="249" y="246" font-family="-apple-system, Inter, sans-serif" font-size="6.3" fill="#334155">Sideband MCTP / NVMe-MI 2.2 (OS-independent health, thermal, reset)</text>

      <rect x="488" y="226" width="260" height="25" rx="3" fill="#fff1f2" stroke="#be123c" stroke-width="1" />
      <text x="495" y="237" font-family="Menlo, monospace" font-size="6.5" font-weight="800" fill="#881337">[PWR HW] PMIC + 35V TANTALUM PLP CAPACITOR BANK</text>
      <text x="495" y="246" font-family="-apple-system, Inter, sans-serif" font-size="6.3" fill="#334155">Hold-up energy flushes dirty DRAM + L2P journal on 12V droop (OCP PLP-1..9)</text>

      <!-- Sideband / PLP links into Controller ASIC -->
      <line x1="418" y1="226" x2="418" y2="216" stroke="#6d28d9" stroke-width="1.1" marker-end="url(#arr-violet)" />
      <line x1="546" y1="226" x2="546" y2="216" stroke="#be123c" stroke-width="1.1" marker-end="url(#arr-dark)" />

      <!-- Compact Footer Legend inside SVG -->
      <rect x="12" y="264" width="12" height="8" rx="1.5" fill="#ffffff" stroke="#0f172a" stroke-width="1.2" />
      <text x="28" y="271" font-family="-apple-system, Inter, sans-serif" font-size="6.5" fill="#334155">Solid border = Physical silicon/wire/media</text>
      <rect x="182" y="264" width="12" height="8" rx="1.5" fill="#f8fafc" stroke="#0369a1" stroke-width="1" stroke-dasharray="2.5 1.5" />
      <text x="198" y="271" font-family="-apple-system, Inter, sans-serif" font-size="6.5" fill="#334155">Dashed border = Non-physical SW/Protocol/Governance/FW plane</text>
      <line x1="448" y1="268" x2="466" y2="268" stroke="#0f172a" stroke-width="1.4" marker-end="url(#arr-dark)" />
      <text x="470" y="271" font-family="-apple-system, Inter, sans-serif" font-size="6.5" fill="#334155">High-BW DMA / NAND datapath</text>
      <line x1="596" y1="268" x2="614" y2="268" stroke="#0369a1" stroke-width="1" stroke-dasharray="2.2 1.8" marker-end="url(#arr-blue)" />
      <text x="618" y="271" font-family="-apple-system, Inter, sans-serif" font-size="6.5" fill="#334155">Execution / control anchor</text>
    </svg>
    <div class="fig-cap">
      <strong>Figure 1.1 — End-to-End PCIe eSSD Architectural Separation:</strong> Every workload traverses the solid bottom
      <strong>Physical Hardware Spine</strong> while being scheduled, isolated, translated, encrypted, and audited by the four
      dashed <strong>Non-Physical Planes</strong> above it. Sideband BMC management (<span class="mono">SMBus/I2C</span>) and PLP hold-up
      capacitors operate independently of the host CPU OS state.
    </div>
  </div>

  <div class="sec-h">
    <span>1.2 Four-Domain Architectural Classification Matrix (Parts I–IV)</span>
    <span class="hint">Mental Model &amp; Handbook Navigation</span>
  </div>

  <div class="grid-2">
    <div class="card tint-blue">
      <h3>Part I · Host Computing, Memory &amp; I/O Submission <span class="mono" style="font-size:6.8pt; color:#0369a1;">(Ch 2–3 · H1–H2)</span></h3>
      <p>
        <span class="tag-mini t-hw">CPU/LLC</span><span class="tag-mini t-mem">DDR5</span><span class="tag-mini t-virt">SR-IOV</span><span class="tag-mini t-sw">io_uring/SPDK</span>
        Governs everything upstream of the PCIe Root Complex: CPU cache hierarchy (DDIO), NUMA memory affinity, 4 KiB vs. 2 MiB HugePages,
        MMU/IOMMU translation (<span class="mono">VA→HPA</span> &amp; <span class="mono">IOVA→HPA</span>, ATS/PASID), multi-tenant isolation
        (Bare Metal, Containers, KVM/virtio, VFIO, SR-IOV + Shadow Doorbells), and I/O engines (POSIX, <span class="mono">io_uring_cmd</span>, SPDK PMD).
      </p>
      <p style="font-size:7.1pt; color:#334155;"><strong>Primary engineering lever:</strong> Eliminate per-I/O CPU cycles, syscalls, IOTLB walks, VM-exits, and cross-NUMA hops.</p>
    </div>

    <div class="card tint-teal">
      <h3>Part II · Transport &amp; Core Storage Protocol <span class="mono" style="font-size:6.8pt; color:#0f766e;">(Ch 4–5 · H3)</span></h3>
      <p>
        <span class="tag-mini t-proto">PCIe 6.0</span><span class="tag-mini t-proto">NVMe 2.4</span><span class="tag-mini t-spec">FDP/ZNS/KV</span>
        Defines the wire contract and memory-based queue semantics bridging host DRAM and target silicon: PCIe 6.0 64 GT/s PAM4,
        256-Byte Flit + FEC, TLP <span class="mono">MRd/MWr/CplD</span>, MPS/MRRS &amp; Extended Tags; NVMe 2.4 BAR0 registers, 64B SQE / 16B CQE,
        PRP vs. SGL scatter-gather, WRR+Urgent arbitration, Endurance Groups, FDP Reclaim Units, ZNS Zones, KV, and T10 DIF/DIX.
      </p>
      <p style="font-size:7.1pt; color:#334155;"><strong>Primary engineering lever:</strong> Saturate link bandwidth-delay product while communicating data lifetime hints to media.</p>
    </div>

    <div class="card tint-violet">
      <h3>Part III · Governance, Security &amp; OOB Management <span class="mono" style="font-size:6.8pt; color:#6d28d9;">(Ch 6–7 · H4)</span></h3>
      <p>
        <span class="tag-mini t-log">OCP v2.8</span><span class="tag-mini t-spec">TCG/IDE</span><span class="tag-mini t-proto">NVMe-MI 2.2</span>
        Wraps the raw datapath in fleet-scale reliability, trust, and observability: OCP Datacenter NVMe SSD v2.8 Extended SMART (<span class="mono">C0h</span>),
        Error Recovery (<span class="mono">C1h</span>), Telemetry Areas 1–4, Latency Monitor (<span class="mono">C3h/CAh</span>), Event Injection (<span class="mono">FID C0h</span>),
        PLP verification, hitless FW update; Silicon RoT/SPDM/PCIe IDE/TDISP, TCG Opal 2.30 &amp; Sanitize; BMC sideband NVMe-MI 2.2 over MCTP.
      </p>
      <p style="font-size:7.1pt; color:#334155;"><strong>Primary engineering lever:</strong> Guarantee predictable fleet SLAs, cryptographic zero-trust, and sub-second failure triage.</p>
    </div>

    <div class="card tint-amber">
      <h3>Part IV · Target Silicon, FW Dynamics &amp; 3D NAND <span class="mono" style="font-size:6.8pt; color:#b45309;">(Ch 8–9 · H5)</span></h3>
      <p>
        <span class="tag-mini t-hw">ASIC</span><span class="tag-mini t-fw">FTL/GC/WL</span><span class="tag-mini t-mem">LPDDR5</span><span class="tag-mini t-hw">3D NAND</span>
        Reveals how host requests physically mutate silicon state: Controller ASIC (HFE, AXI4 NoC, AES-XTS, QC-LDPC + RAIN, ONFI 5.1),
        FTL indirection (L2P table, Checkpoint &amp; Delta Journal, Superblocks, Greedy/Cost-Benefit GC, Hot/Cold WL), 3D charge-trap
        <span class="mono">Vth</span> physics, and live Host-to-FW backpressure coupling across 5 real production workload traces.
      </p>
      <p style="font-size:7.1pt; color:#334155;"><strong>Primary engineering lever:</strong> Minimize WAF, hide <span class="mono">tPROG</span>/<span class="mono">tBERS</span> behind die interleaving, and prevent p99.99 cliffs.</p>
    </div>
  </div>

  <div class="sec-h">
    <span>1.3 Table 1.1 — Six Canonical Production Stack Configurations</span>
    <span class="hint">End-to-End Host, Protocol, OCP/Sec &amp; Media Map</span>
  </div>

  <table class="dense">
    <thead>
      <tr>
        <th style="width:16%;">Canonical Stack Profile</th>
        <th style="width:16%;">Tenancy &amp; Memory / IOMMU</th>
        <th style="width:17%;">Host I/O Engine &amp; Completion</th>
        <th style="width:17%;">PCIe &amp; NVMe Placement</th>
        <th style="width:16%;">OCP, Security &amp; OOB</th>
        <th style="width:18%;">SSD Media, OP &amp; Target KPI</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">1. Cloud OLTP / LSM-Tree DB (FDP)</td>
        <td>Bare Metal or Containers · Local NUMA · 2 MiB HugePages · <span class="mono">iommu=pt</span></td>
        <td><span class="mono">io_uring</span> (<span class="mono">O_DIRECT</span> + fixed buffers) or <span class="mono">io_uring_cmd</span> · Hybrid <span class="mono">IOPOLL</span></td>
        <td>PCIe Gen5/6 1×4 · PRP/SGL · <strong>FDP</strong> (<span class="mono">DTYPE=02h</span>, WAL vs. SSTable RUHs)</td>
        <td>OCP v2.8 Telemetry + Latency Mon (<span class="mono">C3h</span>) · TCG Opal · SMBus NVMe-MI</td>
        <td>3D TLC · 4K/16K IU · 7–14% OP · <strong>WAF &approx; 1.05–1.2&times;</strong> · tight p99.9 read tail</td>
      </tr>
      <tr>
        <td class="k">2. Ultra-Low-Latency Bare Metal (SPDK)</td>
        <td>Bare Metal · Isolated CPU cores · 2M/1G HugePages · VFIO pinned IOVA</td>
        <td><strong>SPDK PMD</strong> (zero syscall, zero copy) · Pure CQE Phase-Tag <span class="mono">P</span> Busy-Poll</td>
        <td>PCIe Gen5/6 1×4 · 10-bit Ext Tags · SGL1 zero-overhead · 1:1 SQ/CQ per core</td>
        <td>OCP v2.8 PLP + Live FW (<span class="mono">011b</span>) · AES-XTS · PCIe VDM NVMe-MI</td>
        <td>High-endurance TLC · 4K IU · 28% WI OP · <strong>&lt;15 &mu;s SW overhead</strong> · &gt;1M IOPS/core</td>
      </tr>
      <tr>
        <td class="k">3. Multi-Tenant Hypervisor Fleet</td>
        <td>KVM/QEMU · <strong>SR-IOV PF→VF</strong> + Strict VT-d/AMD-Vi + ATS/DevTLB</td>
        <td>Guest <span class="mono">blk-mq</span> + <span class="mono">nvme-pci</span> · <strong>Shadow Doorbells</strong> + Posted VF MSI-X</td>
        <td>PCIe Gen5/6 1×4 · Per-VF Secondary Ctrl · NVM Sets / PLM or per-VF NSIDs</td>
        <td>OCP v2.8 Crash/Boot Debug · TCG Opal per-range lock · BMC NVMe-MI</td>
        <td>3D TLC · 7–14% OP · Strict QoS isolation (WRR+Urgent) · zero VM-exit doorbells</td>
      </tr>
      <tr>
        <td class="k">4. AI/ML Training &amp; Checkpoint Tier</td>
        <td>Bare Metal · GPU-local PCIe Switch (ACS P2P) · 2 MiB HugePages</td>
        <td>Async <span class="mono">io_uring</span> / GDS P2PDMA · 128 KiB–1 MiB transfers · MSI-X coalescing</td>
        <td><strong>PCIe Gen6 1×4</strong> (64 GT/s) · MPS 512B / MRRS 4K · 10b/14b Tags · Std LBA</td>
        <td>OCP v2.8 Thermal/Power (<span class="mono">FID C7h</span>) · Telemetry Areas 1–3 · VDM OOB</td>
        <td>High-capacity TLC/QLC · 16K IU · Seq BW <strong>24–28 GB/s</strong> · near-1.0&times; seq WAF</td>
      </tr>
      <tr>
        <td class="k">5. Warm / Read-Intensive Capacity</td>
        <td>Bare Metal / Containers · Standard 4K/2M pages · <span class="mono">blk-mq</span> tuned</td>
        <td>POSIX / <span class="mono">io_uring</span> · Large aligned writes (&ge;<span class="mono">NPWG</span>) · Coalesced MSI-X</td>
        <td>PCIe Gen5 1×4 · PRP · ZNS Zones or FDP Sequential Append · Flush discipline</td>
        <td>OCP v2.8 <span class="mono">SMART-1..52</span> · Event Injection (<span class="mono">FID C0h</span>) · SMBus NVMe-MI</td>
        <td><strong>3D QLC</strong> · 16K–64K IU · 7% RI OP · Low DWPD (0.2–0.5) · max TB/Watt &amp; $/TB</td>
      </tr>
      <tr>
        <td class="k">6. Dual-Port HA &amp; Confidential Node</td>
        <td>Dual-Host Chassis · Confidential VM (TDX/SEV-SNP) · Strict IOMMU + TDISP</td>
        <td>Multipath <span class="mono">nvme-mpath</span> (ANA) · <span class="mono">io_uring</span> · Coalesced MSI-X</td>
        <td><strong>PCIe Gen5/6 2×2 Dual-Port</strong> (SFF-TA-1002) · Asymmetric Namespace Access</td>
        <td><strong>SPDM 1.4 + PCIe IDE (AES-GCM) + TDISP</strong> · TCG Opal 2.30 + KPIO · Dual BMC</td>
        <td>Enterprise TLC · 14–28% OP · Zero-trust wire + media crypto · HA failover &lt;1 s</td>
      </tr>
    </tbody>
  </table>

  <div class="sec-h">
    <span>1.4 Role-Based Fast Navigation Paths Across the Handbook</span>
    <span class="hint">Targeted Reference Jumps by Engineering Discipline</span>
  </div>

  <div class="grid-2">
    <div class="card">
      <h3>Host Kernel, Performance &amp; Virtualization Engineers</h3>
      <p>
        Start with <strong>Ch 2–3</strong> and <strong>Plates H1–H2</strong> for DDIO, HugePage IOTLB reach, SR-IOV Shadow Doorbells,
        <span class="mono">io_uring_cmd</span> vs. SPDK cycle budgets, and Little's Law sizing; jump to <strong>Ch 4</strong> (Extended Tags BDP)
        and <strong>Ch 9</strong> (Host SQ → HFIFO → Die TCQ backpressure).
      </p>
    </div>
    <div class="card">
      <h3>SSD Firmware, FTL &amp; Silicon Architects</h3>
      <p>
        Start with <strong>Ch 8–9</strong> and <strong>Plate H5</strong> for Controller ASIC datapaths, L2P DRAM sizing, FTL Checkpoint/Journal
        recovery, 4-tier LDPC/RAIN escalation, and live workload translation; cross-reference <strong>Ch 5 / Plate H3</strong> for FDP
        <span class="mono">RG/RUH/RU</span> and NVMe 2.4 descriptor rules.
      </p>
    </div>
    <div class="card">
      <h3>Hyperscale Validation, Fleet SRE &amp; OCP Qualification</h3>
      <p>
        Start with <strong>Ch 6</strong> and <strong>Appendix A.2</strong> for OCP DSSD v2.8 Extended SMART (<span class="mono">C0h</span>),
        Error Recovery (<span class="mono">C1h</span>), Telemetry Areas 1–4, Latency Monitor (<span class="mono">C3h/CAh</span>),
        Event Injection (<span class="mono">FID C0h</span>), PLP margin math, and hitless FW commit SLAs.
      </p>
    </div>
    <div class="card">
      <h3>Security, Confidential Compute &amp; BMC / OOB Engineers</h3>
      <p>
        Start with <strong>Ch 7</strong>, <strong>Plate H4</strong>, and <strong>Appendix A.3</strong> for Hardware RoT/DICE, SPDM 1.4,
        PCIe IDE (AES-GCM) + TDISP, TCG Opal 2.30 Admin/Locking SPs, sanitization timelines, and BMC MCTP/NVMe-MI 2.2 over
        SMBus vs. PCIe VDM bandwidth budgets.
      </p>
    </div>
  </div>

  <div class="impact-strip">
    <div class="impact-col fw">
      <strong>Firmware Architecture Takeaway</strong>
      Host choices (<span class="mono">QD</span>, transfer alignment, FDP/ZNS, polling vs. MSI-X) directly determine ASIC HFIFO occupancy,
      L2P DRAM cache hit rate, checkpoint journal pressure, and GC concurrency inside Controller FW (Ch 8–9).
    </div>
    <div class="impact-col nand">
      <strong>3D NAND Physics Takeaway</strong>
      Unaligned sub-IU random writes inflate WAF (2.5–4.0&times;) and burn PEC endurance; aligning host writes to <span class="mono">NPWA</span>/<span class="mono">NPWG</span>
      or isolating lifetimes via FDP keeps WAF near 1.05&times; and stabilizes p99.99 read latency.
    </div>
    <div class="impact-col spec">
      <strong>Normative Verification Pointer</strong>
      Every claim in Chapters 2–9 maps back to verifiable registers, log pages, and feature IDs across
      PCIe 6.0, NVMe 2.4 / NVM 1.3 / PCIe 1.4, OCP DSSD v2.8, TCG Opal 2.30, and NVMe-MI 2.2 (indexed in Appendix A).
    </div>
  </div>
</section>
`;
}
