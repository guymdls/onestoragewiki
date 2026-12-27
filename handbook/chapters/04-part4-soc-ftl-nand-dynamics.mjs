/**
 * Part IV — Target Silicon, Firmware Dynamics & 3D NAND Media
 *   - Part IV Domain Banner
 *   - Chapter 8: SSD Controller SoC, FTL Internals, ECC & 3D NAND Flash Physics
 *   - Standalone Hierarchy Plate H5: Physical SSD Silicon & 3D NAND Flash Geometry (1 A4 page)
 *   - Chapter 9: End-to-End Host-to-Firmware Dynamics & Live Workload Translation
 */

export function render(assets) {
  return `
<!-- ========================================================================
     PART IV BIG-PICTURE DOMAIN BANNER
     ======================================================================== -->
<div class="part-banner teal">
  <div class="part-eyebrow">PART IV · CHAPTERS 8–9 · HIERARCHY PLATE H5 · TARGET DOMAIN</div>
  <h1 class="part-title">Target Silicon, Firmware Dynamics &amp; 3D NAND Media</h1>
  <p class="part-desc">
    Bridges the physical enterprise SSD hardware platform (<strong>Controller ASIC + LPDDR5 MPECC + PLP Rail + 8–16 Ch 3D NAND</strong>),
    embedded real-time firmware (<strong>FE / FTL / BE · L2P Checkpoint/Journal · GC · Dual-Pool WL · 4-Tier LDPC/RAIN</strong>),
    and <strong>live Host-to-Firmware dynamic coupling</strong>—explaining how host submission queues, I/O patterns, and abrupt power events
    translate directly into ASIC FIFO credits, DRAM coalescing watermarks, FTL state transitions, and per-die NAND media timing.
  </p>
  <div class="badge-row" style="margin-top:4pt;">
    <span class="badge hw">Target Silicon &amp; 3D NAND</span>
    <span class="badge spec">NVMe 2.4 · NVM 1.3 · NVMe PCIe 1.4</span>
    <span class="badge ocp">OCP DSSD v2.8 §4.8 / §7.1 / §7.8</span>
    <span class="badge sec">AES-XTS-256 · PLP-1..9 · UBER &lt; 10⁻¹⁸</span>
    <span class="badge dashed">SSD Architecture Ref.</span>
  </div>
</div>

<!-- ========================================================================
     CHAPTER 8 — SSD CONTROLLER SoC, FTL INTERNALS, ECC & 3D NAND PHYSICS
     ======================================================================== -->
<section class="chapter" id="ch8-soc-ftl-nand">
  <div class="ch-header teal">
    <h2 class="ch-title">Ch 8. SSD Controller SoC, FTL Internals, ECC &amp; 3D NAND Flash Physics</h2>
    <span class="ch-spec-pill">SSD Architecture Ref. · NVMe 2.4 · OCP v2.8 §4.8.6 / §7.1 / §7.8</span>
  </div>

  <!-- 8.1 Motivation + 5-Layer Deep Tree -->
  <div class="motivation-box">
    <strong>Why Target Silicon &amp; FTL Complexity Exists:</strong> 3D NAND flash violates every assumption of traditional random-access block storage—pages (<code>16 KiB</code>) cannot be overwritten in place, blocks (<code>4–32 MiB</code>) must be erased wholesale before reuse (<code>tBERS ~3–10 ms</code> vs. <code>tR ~50 µs</code>), each erase increments oxide wear (<code>PEC</code>), and trapped charge drifts over time and read stress. The SSD Controller ASIC and Flash Translation Layer (FTL) hide these physical asymmetries behind flat 4 KiB LBA semantics while sustaining multi-GB/s line rate, <code>&lt; 1 sector / 10¹⁸ bits</code> UBER [OCP v2.8 §7.1 <code>UBER-1</code>], and zero acknowledged data loss on power cut [OCP v2.8 §7.8 <code>PLP-1</code>].
  </div>

  <div class="sec-h">8.1 Five-Layer Target Hardware, Firmware &amp; 3D NAND Architecture Tree <span class="hint">L0 Form Factor → L4 Charge-Trap Cell</span></div>
  <div class="card tint-teal">
    <div class="tree">
      <div class="l0"><span class="tag-mini t-hw">HW</span>NVMe Enterprise SSD (EDSFF E3.S / E1.S / U.2 · PCIe Gen5/6 x4 or Dual-Port 2×2 · 12V Rail + PMIC + 35V Tantalum PLP Bank) <span class="mono" style="font-weight:400;color:#475569;">[OCP v2.8 §7.8]</span></div>
      <div class="l1"><span class="tag-mini t-hw">ASIC</span>Controller SoC (4–7 nm Monolithic Silicon · 15–25 W TDP Envelope) <span class="mono" style="font-weight:400;color:#475569;">[SSD Architecture Ref.]</span></div>
      <div class="l2"><span class="tag-mini t-hw">HFE</span>Host Front-End: PCIe Gen6 PHY/MAC, Doorbell Capture, PRP/SGL DMA Engine, Ingress/Egress <code>HFIFO</code> SRAM, MSI-X Table</div>
      <div class="l2"><span class="tag-mini t-hw">NoC</span>512-bit AXI4 Interconnect &amp; QoS Fabric: Non-blocking datapath linking HFE, Crypto, DRAM Ctrl, CPU Clusters, LDPC/RAIN, and BE</div>
      <div class="l2"><span class="tag-mini t-mem">DRAM</span>LPDDR5 / DDR5 Memory Controller (<code>MPECC</code>): Inline ECC + End-to-End Parity/CRC protecting L2P table, dirty write cache &amp; journal [OCP v2.8 §4.8.6 <code>SMART-8</code>]</div>
      <div class="l2"><span class="tag-mini t-fw">CPU</span>Heterogeneous ARM / RISC-V Real-Time Cores (<code>FE</code> / <code>FTL</code> / <code>BE</code> clusters) + Tightly Coupled Memory (<code>TCM</code> SRAM) for deterministic dispatch</div>
      <div class="l2"><span class="tag-mini t-hw">ACC</span>Inline HW Engines: Line-rate <code>AES-256-XTS</code> / KPIO Crypto, T10 PI CRC-16/32/64, <code>QC-LDPC</code> Hard/Soft Decoder, <code>RAIN</code> XOR Parity Engine</div>
      <div class="l2"><span class="tag-mini t-hw">BE</span>8–16 Channel <code>ONFI 5.1</code> / Toggle 5.0 Back-End: 2400–3600 MT/s DDR PHYs, Per-Die Command Queues (<code>TCQ</code>), <code>NFIFO</code>, Suspend Scheduler</div>
      <div class="l1"><span class="tag-mini t-fw">FW</span>Flash Translation Layer (FTL) &amp; Media Management Firmware <span class="mono" style="font-weight:400;color:#475569;">[SSD Architecture Ref.]</span></div>
      <div class="l2"><span class="tag-mini t-fw">MAP</span>L2P Indirection Table (<code>4 B/IU</code> entry): Maps logical IU (<code>4K/16K</code>) → physical <code>{Ch, Die, Plane, Block, Page}</code>; ~1 GiB DRAM/TiB @ 4K IU</div>
      <div class="l2"><span class="tag-mini t-fw">REC</span>FTL Checkpoint &amp; Delta Journal: Periodic L2P snapshots + append-only mapping delta logs flushed on PLP for fast crash rebuild [OCP v2.8 §4.9.15.2.6 <code>Class 05h</code>]</div>
      <div class="l2"><span class="tag-mini t-fw">ALC</span>Superblock Allocator &amp; Stream/FDP Router: Stripes open blocks across Ch×Die×Plane; aligns FDP Reclaim Units (<code>RU</code>) to erase blocks [NVMe 2.4 §8.1.12, p.645]</div>
      <div class="l2"><span class="tag-mini t-fw">GC</span>Garbage Collection Engine: Victim selection via <code>Greedy</code> (min valid pages) or <code>Cost-Benefit</code> <code>((1-u)·age / 2u)</code>; throttled by <code>% Free Blocks</code> [OCP v2.8 <code>SMART-17</code>]</div>
      <div class="l2"><span class="tag-mini t-fw">WL</span>Dual-Pool Hot/Cold Wear Leveling &amp; Read Scrub: Dynamic + Static WL swaps cold low-PEC with hot high-PEC blocks; retention/read-disturb patrol [<code>SMART-10/11</code>]</div>
      <div class="l2"><span class="tag-mini t-fw">BBM</span>Same-Plane Bad-Block Remapping (<code>OBB</code> + <code>GBB</code>): Retires factory &amp; runtime failing blocks within the identical plane to preserve multi-plane striping [<code>SMART-3/4/52</code>]</div>
      <div class="l1"><span class="tag-mini t-hw">NAND</span>3D Charge-Trap NAND Media Stack <span class="mono" style="font-weight:400;color:#475569;">[SSD Architecture Ref.]</span></div>
      <div class="l2"><span class="tag-mini t-hw">GEO</span>Channel (8–16) → Package (<code>CE#</code>) → Die / <code>LUN</code> (2–8/pkg) → Plane (2–4/die) + Dedicated <code>16 KiB</code> Page &amp; Cache Registers</div>
      <div class="l3"><span class="tag-mini t-hw">BLK</span>Erase Block (<code>4–32 MiB</code>, 256–2048 WLs) → Wordline / Physical Page (<code>16 KiB + ~2 KiB OOB</code>) → <code>1–4 KiB</code> QC-LDPC ECC Codeword</div>
      <div class="l4"><span class="tag-mini t-hw">CELL</span>3D Cylindrical Silicon-Nitride (<code>Si₃N₄</code>) Charge-Trap Cell: <code>SLC</code> (1b, 2 states) · <code>MLC</code> (2b, 4) · <code>TLC</code> (3b, 8) · <code>QLC</code> (4b, 16) via Fowler-Nordheim tunneling</div>
    </div>
  </div>

  <!-- 8.2 Target Hardware Figures + 4-Panel 3D NAND Physics Strip -->
  <div class="sec-h">8.2 Target Silicon PCB, Controller DRAM &amp; 3D NAND Operations <span class="hint">Blender Studio Hardware &amp; Cell Physics</span></div>
  <div class="grid-2-uneven">
    <div class="fig-box">
      <div style="position:relative;display:inline-block;width:100%;max-width:305pt;margin:0 auto;">
        <img src="${assets.ssdBoard}" alt="Enterprise E3.S NVMe SSD PCB Layout" style="width:100%;height:auto;max-height:152pt;display:block;margin:0 auto;" />
        <svg viewBox="0 0 600 400" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;">
          <!-- Callout 1: EDSFF SFF-TA-1002 Edge Connector -->
          <line x1="104" y1="68" x2="152" y2="112" stroke="#0f172a" stroke-width="2.2"/>
          <circle cx="152" cy="112" r="3.5" fill="#0369a1"/>
          <circle cx="96" cy="60" r="14" fill="#0f172a" stroke="#ffffff" stroke-width="2"/>
          <text x="96" y="65" text-anchor="middle" fill="#ffffff" font-family="Inter,sans-serif" font-size="14" font-weight="800">1</text>

          <!-- Callout 2: Controller ASIC -->
          <line x1="232" y1="68" x2="262" y2="148" stroke="#0f172a" stroke-width="2.2"/>
          <circle cx="262" cy="148" r="3.5" fill="#0f766e"/>
          <circle cx="228" cy="56" r="14" fill="#0f766e" stroke="#ffffff" stroke-width="2"/>
          <text x="228" y="61" text-anchor="middle" fill="#ffffff" font-family="Inter,sans-serif" font-size="14" font-weight="800">2</text>

          <!-- Callout 3: LPDDR5 MPECC DRAM -->
          <line x1="102" y1="262" x2="184" y2="226" stroke="#0f172a" stroke-width="2.2"/>
          <circle cx="184" cy="226" r="3.5" fill="#3730a3"/>
          <circle cx="90" cy="268" r="14" fill="#3730a3" stroke="#ffffff" stroke-width="2"/>
          <text x="90" y="273" text-anchor="middle" fill="#ffffff" font-family="Inter,sans-serif" font-size="14" font-weight="800">3</text>

          <!-- Callout 4: Tantalum PLP Capacitors -->
          <line x1="464" y1="74" x2="408" y2="132" stroke="#0f172a" stroke-width="2.2"/>
          <circle cx="408" cy="132" r="3.5" fill="#b45309"/>
          <circle cx="474" cy="64" r="14" fill="#b45309" stroke="#ffffff" stroke-width="2"/>
          <text x="474" y="69" text-anchor="middle" fill="#ffffff" font-family="Inter,sans-serif" font-size="14" font-weight="800">4</text>

          <!-- Callout 5: 3D NAND Array -->
          <line x1="514" y1="296" x2="452" y2="254" stroke="#0f172a" stroke-width="2.2"/>
          <circle cx="452" cy="254" r="3.5" fill="#6d28d9"/>
          <circle cx="526" cy="304" r="14" fill="#6d28d9" stroke="#ffffff" stroke-width="2"/>
          <text x="526" y="309" text-anchor="middle" fill="#ffffff" font-family="Inter,sans-serif" font-size="14" font-weight="800">5</text>
        </svg>
      </div>
      <div class="fig-cap">
        <strong>Fig 8.1 — Enterprise E3.S NVMe SSD PCB Anatomy:</strong>
        <strong>①</strong> EDSFF SFF-TA-1002 PCIe Gen6 x4 edge fingers ·
        <strong>②</strong> 16-Ch Gen6 Controller ASIC (HFE + AXI4 NoC + LDPC + AES-XTS-256) ·
        <strong>③</strong> Dual LPDDR5 MPECC DRAM packages (L2P + dirty cache) ·
        <strong>④</strong> 35V Tantalum PLP hold-up capacitor bank [OCP v2.8 §7.8] ·
        <strong>⑤</strong> 232-Layer 3D TLC NAND packages (2400 MT/s ONFI 5.1).
      </div>
    </div>

    <div class="fig-box">
      <img src="${assets.dramDimm}" alt="Controller LPDDR5 MPECC DRAM Module" style="max-height:92pt;margin-bottom:3pt;" />
      <div class="fig-cap" style="border-top:0.5pt solid #cbd5e1;padding-top:3pt;">
        <strong>Fig 8.2 — Controller LPDDR5/DDR5 Memory Residency &amp; PLP Budget:</strong>
        <ul style="margin:2pt 0 0 0;padding-left:10pt;">
          <li><strong>L2P Indirection Table (~75–85%):</strong> Full 4 B/IU table guarantees single-cycle lookup (zero NAND read penalty on L2P hit).</li>
          <li><strong>Dirty Write-Coalescing Ring (~10–15%):</strong> Absorbs random 4K writes into <code>16 KiB</code> multi-plane superpages; bounded strictly by PLP capacitor energy [OCP v2.8 <code>PLP-1/6</code>].</li>
          <li><strong>Journal, Bitmaps &amp; Read-Ahead (~5–10%):</strong> L2P delta log, valid-page bitmaps, PEC counters, sequential prefetch cache.</li>
          <li><strong>MPECC Protection:</strong> Inline DRAM ECC + end-to-end CRC across internal SRAM/DRAM paths tracked by <code>SMART-8</code> [OCP v2.8 §4.8.6, p.31].</li>
        </ul>
      </div>
    </div>
  </div>

  <!-- 4-Panel 3D NAND Physics Strip (2x2 Grid) -->
  <div class="avoid-break" style="margin-top:3pt;">
    <div class="grid-2" style="gap:4.5pt;margin-bottom:4.5pt;">
      <div class="fig-box" style="border-top:2.2pt solid #0284c7;">
        <img src="${assets.nandProgram}" alt="3D NAND Program Operation" style="width:100%;max-height:84pt;object-fit:contain;" />
        <div class="fig-cap">
          <strong>Fig 8.3a — Program (<code>tPROG ~500–900 µs</code> TLC):</strong> Active ONFI channels stream <code>16 KiB</code> page into Plane 0 Page Reg; ISPP staircase pulses (<code>18–24 V</code>) tunnel electrons from vertical poly-Si pillar into <code>Si₃N₄</code> charge trap on target wordline (blue). Always out-of-place into erased pages.
        </div>
      </div>
      <div class="fig-box" style="border-top:2.2pt solid #0f766e;">
        <img src="${assets.nandRead}" alt="3D NAND Read Operation" style="width:100%;max-height:84pt;object-fit:contain;" />
        <div class="fig-cap">
          <strong>Fig 8.3b — Read (<code>tR ~40–65 µs</code> TLC):</strong> Target wordline (emerald) stepped across <code>Vref1..Vref7</code> while unselected WLs pass <code>Vread (~6–7 V)</code>. Bitline sense amps latch cell states into <code>16 KiB</code> Page Reg, then ONFI DMA bursts codeword to Hard-LDPC decoder (<code>~7.7 µs</code> @ 2400 MT/s).
        </div>
      </div>
      <div class="fig-box" style="border-top:2.2pt solid #d97706;">
        <img src="${assets.nandGc}" alt="3D NAND Garbage Collection Relocation" style="width:100%;max-height:84pt;object-fit:contain;" />
        <div class="fig-cap">
          <strong>Fig 8.3c — GC Relocation (<code>WAF &gt; 1.0×</code>):</strong> Victim block (left) holds mostly crimson stale pages plus surviving amber valid pages. FTL reads valid pages, relocates them (amber arc) into fresh target block (right), updates L2P &amp; delta journal atomically, and queues victim block for erase.
        </div>
      </div>
      <div class="fig-box" style="border-top:2.2pt solid #7c3aed;">
        <img src="${assets.nandErase}" alt="3D NAND Block Erase Operation" style="width:100%;max-height:84pt;object-fit:contain;" />
        <div class="fig-cap">
          <strong>Fig 8.3d — Block Erase (<code>tBERS ~3–10 ms</code>):</strong> High-voltage well/substrate pulse (<code>~20 V</code>) simultaneously detraps electrons from <em>every</em> wordline in the entire erase block (violet) back to <code>ER (111b)</code>. Increments <code>PEC +1</code> (<code>SMART-11</code>) and wears tunnel oxide.
        </div>
      </div>
    </div>
  </div>

  <!-- 8.3 Inline SVG: TLC 8-State Vth Distribution & 4-Tier ECC Recovery Escalation -->
  <div class="sec-h"><span>8.3 TLC 8-State <code>Vth</code> Distribution &amp; 4-Tier ECC Recovery Escalation</span> <span class="hint">RBER Physics → Hard/Soft LDPC → RAIN XOR</span></div>
  <div class="fig-box">
    <svg viewBox="0 0 920 222" width="100%" aria-label="TLC 8-State Vth Distribution and 4-Tier ECC Escalation">
      <defs>
        <marker id="arr-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155"/>
        </marker>
        <marker id="arr-rose" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#be123c"/>
        </marker>
        <marker id="arr-teal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f766e"/>
        </marker>
      </defs>

      <!-- Left Panel: TLC 8-State Vth Distribution -->
      <rect x="4" y="4" width="538" height="214" rx="5" fill="#ffffff" stroke="#94a3b8" stroke-width="1"/>
      <rect x="4" y="4" width="538" height="20" rx="4" fill="#f1f5f9"/>
      <text x="14" y="17.5" font-family="Inter,sans-serif" font-size="9.4" font-weight="800" fill="#0f172a">TLC 3-Bit/Cell Threshold Voltage (Vth) Distribution — 8 Gray-Coded States [SSD Architecture Ref.]</text>

      <!-- Axes -->
      <line x1="34" y1="168" x2="526" y2="168" stroke="#0f172a" stroke-width="1.3" marker-end="url(#arr-slate)"/>
      <line x1="34" y1="168" x2="34" y2="34" stroke="#0f172a" stroke-width="1.2" marker-end="url(#arr-slate)"/>
      <text x="19" y="102" transform="rotate(-90 19 102)" text-anchor="middle" font-family="Inter,sans-serif" font-size="8.2" font-weight="700" fill="#475569">Cell Count (log)</text>
      <text x="526" y="183" text-anchor="end" font-family="Inter,sans-serif" font-size="8.2" font-weight="800" fill="#0f172a">Threshold Voltage Vth →</text>

      <!-- Overlap RBER shaded zones (high wear / retention drift) -->
      <path d="M 335 168 Q 345 145 355 168 Z" fill="#fda4af" opacity="0.78"/>
      <path d="M 393 168 Q 403 140 413 168 Z" fill="#fda4af" opacity="0.78"/>
      <path d="M 451 168 Q 461 136 471 168 Z" fill="#fda4af" opacity="0.82"/>

      <!-- 8 Gaussian Lobes: ER, P1..P7 -->
      <path d="M 42 168 C 52 168, 56 68, 72 68 C 88 68, 92 168, 102 168" fill="#e0f2fe" fill-opacity="0.78" stroke="#0369a1" stroke-width="1.6"/>
      <path d="M 104 168 C 114 168, 118 70, 134 70 C 150 70, 154 168, 164 168" fill="#f0fdfa" fill-opacity="0.82" stroke="#0f766e" stroke-width="1.6"/>
      <path d="M 164 168 C 174 168, 178 70, 194 70 C 210 70, 214 168, 224 168" fill="#f0fdfa" fill-opacity="0.82" stroke="#0f766e" stroke-width="1.6"/>
      <path d="M 224 168 C 234 168, 238 70, 254 70 C 270 70, 274 168, 284 168" fill="#f0fdfa" fill-opacity="0.82" stroke="#0f766e" stroke-width="1.6"/>
      <path d="M 284 168 C 294 168, 298 70, 314 70 C 330 70, 336 168, 348 168" fill="#eef2ff" fill-opacity="0.82" stroke="#3730a3" stroke-width="1.6"/>
      <path d="M 340 168 C 350 168, 356 74, 374 74 C 392 74, 398 168, 410 168" fill="#eef2ff" fill-opacity="0.80" stroke="#3730a3" stroke-width="1.6"/>
      <path d="M 398 168 C 408 168, 414 78, 432 78 C 450 78, 456 168, 468 168" fill="#fffbeb" fill-opacity="0.84" stroke="#b45309" stroke-width="1.6"/>
      <path d="M 454 168 C 464 168, 470 82, 488 82 C 506 82, 512 168, 522 168" fill="#fff1f2" fill-opacity="0.84" stroke="#be123c" stroke-width="1.6"/>

      <!-- State Labels (top) + Gray Codes (cleanly seated inside each lobe base) -->
      <g font-family="JetBrains Mono,monospace" font-size="7.6" text-anchor="middle" font-weight="800">
        <text x="72" y="61" fill="#0369a1">ER</text><text x="72" y="162" fill="#0c4a6e" font-size="6.9">111</text>
        <text x="134" y="63" fill="#0f766e">P1</text><text x="134" y="162" fill="#115e59" font-size="6.9">110</text>
        <text x="194" y="63" fill="#0f766e">P2</text><text x="194" y="162" fill="#115e59" font-size="6.9">100</text>
        <text x="254" y="63" fill="#0f766e">P3</text><text x="254" y="162" fill="#115e59" font-size="6.9">000</text>
        <text x="314" y="63" fill="#3730a3">P4</text><text x="314" y="162" fill="#312e81" font-size="6.9">010</text>
        <text x="374" y="67" fill="#3730a3">P5</text><text x="374" y="162" fill="#312e81" font-size="6.9">011</text>
        <text x="432" y="71" fill="#b45309">P6</text><text x="432" y="162" fill="#78350f" font-size="6.9">001</text>
        <text x="488" y="75" fill="#be123c">P7</text><text x="488" y="162" fill="#881337" font-size="6.9">101</text>
      </g>

      <!-- Vref vertical dashed dividers -->
      <g stroke="#64748b" stroke-width="0.9" stroke-dasharray="3,2">
        <line x1="103" y1="54" x2="103" y2="168"/>
        <line x1="164" y1="54" x2="164" y2="168"/>
        <line x1="224" y1="54" x2="224" y2="168"/>
        <line x1="284" y1="54" x2="284" y2="168"/>
        <line x1="344" y1="54" x2="344" y2="168"/>
        <line x1="403" y1="54" x2="403" y2="168"/>
        <line x1="461" y1="54" x2="461" y2="168"/>
      </g>
      <g font-family="JetBrains Mono,monospace" font-size="6.5" fill="#475569" text-anchor="middle">
        <text x="103" y="50">Vr1</text><text x="164" y="50">Vr2</text><text x="224" y="50">Vr3</text>
        <text x="284" y="50">Vr4</text><text x="344" y="50">Vr5</text><text x="403" y="50">Vr6</text>
        <text x="461" y="50">Vr7</text>
      </g>

      <!-- Soft-LDPC Multi-Read LLR bracket around Vr6 -->
      <line x1="395" y1="126" x2="395" y2="168" stroke="#be123c" stroke-width="1" stroke-dasharray="2,1.5"/>
      <line x1="411" y1="126" x2="411" y2="168" stroke="#be123c" stroke-width="1" stroke-dasharray="2,1.5"/>
      <rect x="352" y="106" width="102" height="16" rx="2.5" fill="#fff1f2" stroke="#be123c" stroke-width="0.8"/>
      <text x="403" y="117" text-anchor="middle" font-family="Inter,sans-serif" font-size="7.1" font-weight="800" fill="#9f1239">Soft-LDPC Vref±ΔV (LLR)</text>

      <!-- Physical Drift Annotations (clean upper band) -->
      <line x1="56" y1="40" x2="112" y2="40" stroke="#0f766e" stroke-width="1.3" marker-end="url(#arr-teal)"/>
      <text x="84" y="35" text-anchor="middle" font-family="Inter,sans-serif" font-size="7" font-weight="700" fill="#0f766e">Read Disturb →</text>

      <line x1="510" y1="40" x2="446" y2="40" stroke="#be123c" stroke-width="1.3" marker-end="url(#arr-rose)"/>
      <text x="478" y="35" text-anchor="middle" font-family="Inter,sans-serif" font-size="7" font-weight="700" fill="#be123c">← Retention Loss</text>

      <!-- Bottom Legend inside Left Panel (PURE SVG tspan — NO HTML tags!) -->
      <rect x="16" y="191" width="514" height="20" rx="3" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.7"/>
      <text x="24" y="204" font-family="Inter,sans-serif" font-size="7.2" fill="#334155">
        <tspan font-weight="800" fill="#be123c">Pink tail overlap = RBER:</tspan> P/E wear widens tails, high-temp retention shifts P5–P7 left, reads shift ER right → Read Scrub (<tspan font-family="JetBrains Mono,monospace" font-weight="700" fill="#0f172a">SMART-10</tspan>).
      </text>

      <!-- Right Panel: 4-Tier ECC Recovery Escalation -->
      <rect x="550" y="4" width="366" height="214" rx="5" fill="#ffffff" stroke="#0f172a" stroke-width="1.1"/>
      <rect x="550" y="4" width="366" height="20" rx="4" fill="#0f172a"/>
      <text x="560" y="17.5" font-family="Inter,sans-serif" font-size="9.1" font-weight="800" fill="#ffffff">4-Tier ECC Recovery Escalation (UBER &lt; 10⁻¹⁸ [OCP v2.8 §7.1])</text>

      <!-- Tier 1 -->
      <rect x="560" y="31" width="346" height="37" rx="3.5" fill="#f0fdfa" stroke="#0f766e" stroke-width="1"/>
      <text x="568" y="43.5" font-family="Inter,sans-serif" font-size="8.2" font-weight="800" fill="#115e59">Tier 1 · Hard-Decision QC-LDPC (Normal Path)</text>
      <text x="899" y="43.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.4" font-weight="800" fill="#0f766e">~1–2 µs</text>
      <text x="568" y="58" font-family="Inter,sans-serif" font-size="7.1" fill="#334155">Single 1× tR sense; corrects ~100–140 bits / 4 KiB codeword on-the-fly.</text>

      <line x1="733" y1="68" x2="733" y2="76" stroke="#475569" stroke-width="1.2" marker-end="url(#arr-slate)"/>
      <text x="742" y="74.5" font-family="JetBrains Mono,monospace" font-size="6.4" fill="#64748b">Hard-LDPC Uncorrectable</text>

      <!-- Tier 2 -->
      <rect x="560" y="78" width="346" height="37" rx="3.5" fill="#eef2ff" stroke="#3730a3" stroke-width="1"/>
      <text x="568" y="90.5" font-family="Inter,sans-serif" font-size="8.2" font-weight="800" fill="#312e81">Tier 2 · Read-Retry Optimal Vth Table Shift</text>
      <text x="899" y="90.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.4" font-weight="800" fill="#3730a3">+50–250 µs</text>
      <text x="568" y="105" font-family="Inter,sans-serif" font-size="7.1" fill="#334155">Re-reads page using vendor Vref offset table tuned for retention/wear valley shift.</text>

      <line x1="733" y1="115" x2="733" y2="123" stroke="#475569" stroke-width="1.2" marker-end="url(#arr-slate)"/>
      <text x="742" y="121.5" font-family="JetBrains Mono,monospace" font-size="6.4" fill="#64748b">Retry Exhausted</text>

      <!-- Tier 3 -->
      <rect x="560" y="125" width="346" height="37" rx="3.5" fill="#fffbeb" stroke="#b45309" stroke-width="1"/>
      <text x="568" y="137.5" font-family="Inter,sans-serif" font-size="8.2" font-weight="800" fill="#78350f">Tier 3 · Soft-Decision LDPC (Multi-Read LLR)</text>
      <text x="899" y="137.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.4" font-weight="800" fill="#b45309">+200–600 µs</text>
      <text x="568" y="152" font-family="Inter,sans-serif" font-size="7.1" fill="#334155">3–7 shifted Vref reads compute LLRs; increments SMART-7 Soft ECC [OCP §4.8.6].</text>

      <line x1="733" y1="162" x2="733" y2="170" stroke="#be123c" stroke-width="1.2" marker-end="url(#arr-rose)"/>
      <text x="742" y="168.5" font-family="JetBrains Mono,monospace" font-size="6.4" fill="#be123c">Soft-LDPC Fail → Die/Page Reconstruction</text>

      <!-- Tier 4 -->
      <rect x="560" y="172" width="346" height="39" rx="3.5" fill="#fff1f2" stroke="#be123c" stroke-width="1.1"/>
      <text x="568" y="184" font-family="Inter,sans-serif" font-size="8.2" font-weight="800" fill="#9f1239">Tier 4 · RAIN / Die-Level XOR Parity Rebuild</text>
      <text x="899" y="184" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.4" font-weight="800" fill="#be123c">+1–3 ms</text>
      <text x="568" y="197" font-family="Inter,sans-serif" font-size="7.1" fill="#334155">Reads N-1 sibling dies in stripe to XOR-recover page (SMART-5);</text>
      <text x="568" y="206.5" font-family="Inter,sans-serif" font-size="6.95" font-weight="700" fill="#9f1239">if unrecoverable → SMART-6 UECC returned to Host &amp; block retired (SMART-3).</text>
    </svg>
    <div class="fig-cap">
      <strong>Fig 8.4 — 3D TLC Threshold-Voltage Physics &amp; Recovery Escalation:</strong> As P/E cycles accumulate, tail-latency spikes stem directly from escalating from Tier 1 (<code>~50 µs</code> total read) through Tier 2–4 (<code>300 µs – 3 ms</code>), immediately visible in OCP Latency Monitor buckets (<code>Log C3h/CAh</code>) and <code>Log C0h</code> counters <code>SMART-5/6/7/10</code> [OCP v2.8 §4.8.6, p.31].
    </div>
  </div>

  <!-- 8.4 Target Configuration Trade-Off Matrix -->
  <div class="sec-h">8.4 Target Controller, FTL &amp; Media Configuration Trade-Off Matrix <span class="hint">BOM vs. Tail Latency vs. Endurance</span></div>
  <table class="dense">
    <thead>
      <tr>
        <th style="width:18%;">Design Axis</th>
        <th style="width:27%;">Option A (Low-Latency / High-Endurance)</th>
        <th style="width:27%;">Option B (Density / BOM Optimized)</th>
        <th style="width:28%;">Engineering Trade-Off &amp; OCP / NVMe Coupling</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">FTL Indirection Unit (IU)</td>
        <td><strong>4 KiB IU:</strong> Matches 4K host random writes 1:1; zero RMW penalty.</td>
        <td><strong>16 KiB / 64 KiB IU:</strong> Shrinks L2P DRAM 4×–16× (mandatory for 64–128 TB QLC).</td>
        <td>Sub-IU 4K writes trigger RMW + increment <code>SMART-21</code> Unaligned I/O [OCP v2.8 §4.8.6, bytes 143:136]; align host I/O to <code>NPWA/NPWG</code>.</td>
      </tr>
      <tr>
        <td class="k">L2P Mapping Residency</td>
        <td><strong>Full DRAM L2P (1 GiB/TiB @ 4K):</strong> 100% RAM hit, deterministic p99.9 read latency.</td>
        <td><strong>DRAM-less / HMB / Partial Cache:</strong> Cuts BOM &amp; PLP capacitor count; cache miss adds extra <code>tR</code>.</td>
        <td>Enterprise OCP drives mandate full DRAM L2P + full PLP (<code>PLP-1</code>); HMB (<code>FID 0Dh</code>) targets client SSDs [NVMe 2.4 §8.2.4].</td>
      </tr>
      <tr>
        <td class="k">pSLC Write Buffering</td>
        <td><strong>No pSLC / Static Small pSLC:</strong> Predictable steady-state write QoS; zero folding cliff.</td>
        <td><strong>Dynamic pSLC Cache:</strong> Absorbs bursts at <code>tPROG ~80 µs</code>, then folds to TLC/QLC.</td>
        <td>Sustained writes exhaust dynamic pSLC, triggering simultaneous GC + folding storms that double WAF and inflate tail latency.</td>
      </tr>
      <tr>
        <td class="k">FTL Checkpoint Cadence</td>
        <td><strong>Frequent Checkpoints:</strong> Short delta journal → rapid unclean boot rebuild.</td>
        <td><strong>Sparse Checkpoints / Long Journal:</strong> Lower system-area write wear (<code>SMART-9</code>).</td>
        <td>Impacts unclean-boot time tracked by Boot Debug Class <code>05h</code> (<code>0001h→0002h→0003h</code>) [OCP v2.8 §4.9.15.2.6] and <code>CRWMT</code> timeout.</td>
      </tr>
      <tr>
        <td class="k">Prog/Erase Suspend + IPR</td>
        <td><strong>Enabled (Suspend + Indep. Plane Read):</strong> Preempts <code>tPROG/tBERS</code> for urgent 4K reads; cuts p99.99 5–10×.</td>
        <td><strong>Disabled (Run-to-Completion):</strong> Maximum sequential write BW, simpler voltage scheduling.</td>
        <td>Excessive suspends stretch write latency and increase partial-program disturb; FW caps max suspends per <code>tPROG</code>/<code>tBERS</code> pulse.</td>
      </tr>
      <tr>
        <td class="k">3D NAND Cell Density</td>
        <td><strong>3D TLC (3 b/cell, 8 states):</strong> <code>3K–10K PEC</code>, <code>tR ~50 µs</code>, <code>tPROG ~700 µs</code>; balanced eSSD workhorse.</td>
        <td><strong>3D QLC (4 b/cell, 16 states):</strong> <code>1K–3K PEC</code>, <code>tR ~110 µs</code>, <code>tPROG ~2 ms</code>; 33% higher $/GB density.</td>
        <td>QLC tightens <code>Vth</code> windows sharply; pairing QLC with 16K/64K IU + FDP (<code>DTYPE=02h</code>) is essential to keep WAF near 1.1×.</td>
      </tr>
      <tr>
        <td class="k">Over-Provisioning (OP)</td>
        <td><strong>28% OP (Write-Intensive, e.g., 6.4 TB):</strong> Steady random WAF ~1.4–1.8×; 3 DWPD endurance.</td>
        <td><strong>7% OP (Read-Intensive, e.g., 7.68 TB):</strong> Max user TB per raw NAND; random WAF ~3.0–4.0×.</td>
        <td>Higher OP expands spare erased pool (<code>SMART-17</code>), slashing GC relocation overhead exponentially [SSD Architecture Ref.].</td>
      </tr>
    </tbody>
  </table>

  <!-- 8.5 Worked Calculations 8.1 & 8.2 -->
  <div class="sec-h">8.5 Worked Silicon, Endurance &amp; Interleaving Calculations <span class="hint">SSD Architecture Ref. · OCP v2.8 §7.1</span></div>
  <div class="grid-2">
    <div class="math-box">
      <div class="math-title">Calc 8.1 — L2P DRAM Sizing, Over-Provisioning &amp; Drive Lifetime [SSD Architecture Ref.]</div>
      <p style="margin-bottom:2pt;"><strong>(a) L2P DRAM Footprint</strong> for an <code>8 TiB</code> (<code>2⁴³ B</code>) logical drive at <code>4 B</code> per L2P entry:</p>
      <div class="eq-line">4 KiB IU: (2⁴³ / 2¹²) × 4 B = 2³¹ × 4 B = <strong>8.0 GiB</strong> L2P (~10–12 GiB total DRAM w/ cache)</div>
      <div class="eq-line">16 KiB IU: (2⁴³ / 2¹⁴) × 4 B = 2²⁹ × 4 B = <strong>2.0 GiB</strong> L2P (<strong>4× smaller</strong> DRAM, 4K writes → RMW)</div>
      <p style="margin:3pt 0 2pt 0;"><strong>(b) Over-Provisioning &amp; Endurance Lifetime</strong> (<code>PEC = 3,000</code>, <code>DWPD = 1.0</code>):</p>
      <div class="eq-line">OP = (PBA_raw − LBA_user) / LBA_user  ·  Years = [PEC × (1 + OP)] / (365 × DWPD × WAF)</div>
      <div class="eq-line">7% OP Random (WAF = 3.0×): (3000 × 1.07) / (365 × 1.0 × 3.0) = <strong>2.93 yrs</strong> (misses 5-yr SLA)</div>
      <div class="eq-line">28% OP + FDP (WAF = 1.2×): (3000 × 1.28) / (365 × 1.0 × 1.2) = <strong>8.77 yrs</strong> (<strong>3.0× lifetime</strong>)</div>
    </div>

    <div class="math-box">
      <div class="math-title">Calc 8.2 — Channel × Die Interleaving BW &amp; LDPC/UBER Margin [SSD Arch. Ref. / OCP §7.1]</div>
      <p style="margin-bottom:2pt;"><strong>(a) 16-Ch ONFI 5.1 (2400 MT/s) Bus Ceiling vs. Array Interleaving:</strong></p>
      <div class="eq-line">Raw Bus = 16 Ch × 2.4 GB/s = <strong>38.4 GB/s</strong> (~32 GB/s net user after ECC/cmd overhead)</div>
      <div class="eq-line">1-Page DMA (16K + 2K ECC = 18 KiB): t_DMA = 18,432 B / 2.4 GB/s ≈ <strong>7.7 µs</strong> (4-plane = 30.7 µs)</div>
      <div class="eq-line">Read Interleave (tR=50 µs): ⌈50/7.7⌉+1 = <strong>8</strong> page ops/ch (2 dies × 4 planes saturates bus!)</div>
      <div class="eq-line">Write Ceiling (tPROG=800 µs, 4 dies/ch × 4 planes): (16×4×4×16 KiB)/800 µs = <strong>5.12 GB/s</strong></div>
      <p style="margin:2.5pt 0 0 0;"><strong>(b) UBER Margin:</strong> <code>OCP v2.8 §7.1 UBER-1</code> mandates <code>&lt; 1 sector / 10¹⁸ bits</code> (physical test <code>&lt; 10⁻¹⁷</code> per JESD218B). End-of-life <code>RBER ~10⁻²</code> → Hard+Soft LDPC <code>&lt;10⁻¹³</code> → 15+1 RAIN XOR stripe pushes residual failure <code>&lt; 10⁻¹⁸</code>.</p>
    </div>
  </div>

  <!-- 8.6 Impact Strip -->
  <div class="impact-strip">
    <div class="impact-col fw">
      <strong>Firmware Impact</strong>
      L2P lock contention under high QD, checkpoint flush spikes, GC foreground throttle cliff, Program/Erase Suspend budgeting, and same-plane bad-block remap table maintenance.
    </div>
    <div class="impact-col nand">
      <strong>NAND Media Impact</strong>
      Tunnel-oxide wear per <code>PEC</code>, charge-trap <code>Vth</code> broadening, read-disturb on neighboring WLs, high-temperature retention shift, and multi-plane row-address symmetry constraints.
    </div>
    <div class="impact-col spec">
      <strong>Spec &amp; Telemetry Pointers</strong>
      OCP v2.8 §4.8.6 <code>Log C0h</code>: <code>SMART-1</code> (15:0), <code>SMART-3/4/52</code> (Bad Blks), <code>SMART-5/6/7</code> (XOR/UECC/Soft), <code>SMART-8</code> (E2E ECC), <code>SMART-17</code> (% Free), <code>SMART-19</code> (PLP Cap), <code>SMART-21</code> (Unaligned); §7.1 <code>UBER-1</code>; §4.9.15.2.6 Boot <code>Class 05h</code>.
    </div>
  </div>
</section>

<!-- ========================================================================
     STANDALONE HIERARCHY PLATE H5 (EXACTLY 1 A4 PAGE!)
     ======================================================================== -->
<section class="hierarchy-plate" id="plate-h5-nand-geometry">
  <div class="ch-header indigo" style="margin-bottom:4pt;padding:4.5pt 7pt;">
    <h2 class="ch-title" style="font-size:10.4pt;">Hierarchy Plate H5 · Physical SSD Silicon &amp; 3D NAND Flash Geometry</h2>
    <span class="ch-spec-pill">Form Factor → Cell Electrons · 1-Page Reference · SSD Architecture Ref.</span>
  </div>

  <!-- Top Half: 10-Tier Visual Ladder SVG + Blender 3D NAND Die Stack -->
  <div class="grid-2-uneven" style="gap:5pt;margin-bottom:4.5pt;align-items:stretch;">
    <div class="fig-box" style="margin:0;padding:4pt 5pt;display:flex;align-items:center;">
      <svg viewBox="0 0 560 364" width="100%" aria-label="10-Tier Physical SSD Silicon and 3D NAND Geometry Ladder">
        <!-- Vertical spine -->
        <line x1="18" y1="18" x2="18" y2="346" stroke="#94a3b8" stroke-width="1.6"/>

        <!-- Tier 1 -->
        <circle cx="18" cy="19" r="7.5" fill="#0f172a"/><text x="18" y="22" text-anchor="middle" fill="#fff" font-family="JetBrains Mono,monospace" font-size="7.8" font-weight="800">1</text>
        <rect x="31" y="4" width="525" height="30" rx="3" fill="#f8fafc" stroke="#0f172a" stroke-width="1"/>
        <text x="39" y="16.5" font-family="Inter,sans-serif" font-size="9.2" font-weight="800" fill="#0f172a">EDSFF Form Factor (E3.S / E1.S / U.2)</text>
        <text x="549" y="16.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.7" font-weight="700" fill="#0369a1">PCIe Gen5/6 x4 · 12V + PLP</text>
        <text x="39" y="28.5" font-family="Inter,sans-serif" font-size="7.5" fill="#475569">Thermal/power envelope (15–40 W), SFF-TA-1002 edge connector, SMBus/I3C OOB sideband</text>

        <!-- Tier 2 -->
        <circle cx="18" cy="55" r="7.5" fill="#0369a1"/><text x="18" y="58" text-anchor="middle" fill="#fff" font-family="JetBrains Mono,monospace" font-size="7.8" font-weight="800">2</text>
        <rect x="40" y="40" width="516" height="30" rx="3" fill="#f0f9ff" stroke="#0369a1" stroke-width="0.9"/>
        <text x="48" y="52.5" font-family="Inter,sans-serif" font-size="9.1" font-weight="800" fill="#0c4a6e">Controller ASIC SoC + LPDDR5 MPECC</text>
        <text x="549" y="52.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.7" font-weight="700" fill="#0c4a6e">FE / FTL / BE · AES-XTS · LDPC</text>
        <text x="48" y="64.5" font-family="Inter,sans-serif" font-size="7.5" fill="#334155">AXI4 NoC, PRP/SGL DMA, L2P DRAM cache, RAIN XOR parity, 8–16 independent NAND controllers</text>

        <!-- Tier 3 -->
        <circle cx="18" cy="91" r="7.5" fill="#0f766e"/><text x="18" y="94" text-anchor="middle" fill="#fff" font-family="JetBrains Mono,monospace" font-size="7.8" font-weight="800">3</text>
        <rect x="49" y="76" width="507" height="30" rx="3" fill="#f0fdfa" stroke="#0f766e" stroke-width="0.9"/>
        <text x="57" y="88.5" font-family="Inter,sans-serif" font-size="9.1" font-weight="800" fill="#115e59">ONFI 5.1 / Toggle 5.0 NAND Channel</text>
        <text x="549" y="88.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.7" font-weight="700" fill="#0f766e">8–16 Ch · 2400–3600 MT/s</text>
        <text x="57" y="100.5" font-family="Inter,sans-serif" font-size="7.5" fill="#334155">8-bit DDR bus (DQ[7:0] + DQS); full independent command &amp; data transfer parallelism across channels</text>

        <!-- Tier 4 -->
        <circle cx="18" cy="127" r="7.5" fill="#0f766e"/><text x="18" y="130" text-anchor="middle" fill="#fff" font-family="JetBrains Mono,monospace" font-size="7.8" font-weight="800">4</text>
        <rect x="58" y="112" width="498" height="30" rx="3" fill="#f0fdfa" stroke="#0f766e" stroke-width="0.9"/>
        <text x="66" y="124.5" font-family="Inter,sans-serif" font-size="9.1" font-weight="800" fill="#115e59">BGA NAND Package (CE# Chip-Enable Target)</text>
        <text x="549" y="124.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.7" font-weight="700" fill="#0f766e">1–2 Pkg/Ch · 4–16 Dies/Pkg</text>
        <text x="66" y="136.5" font-family="Inter,sans-serif" font-size="7.5" fill="#334155">Stacked silicon dies bonded via TSV/wirebond; shares channel DQ bus via CE# arbitration</text>

        <!-- Tier 5 -->
        <circle cx="18" cy="163" r="7.5" fill="#3730a3"/><text x="18" y="166" text-anchor="middle" fill="#fff" font-family="JetBrains Mono,monospace" font-size="7.8" font-weight="800">5</text>
        <rect x="67" y="148" width="489" height="30" rx="3" fill="#eef2ff" stroke="#3730a3" stroke-width="0.9"/>
        <text x="75" y="160.5" font-family="Inter,sans-serif" font-size="9.1" font-weight="800" fill="#312e81">NAND Die / Logical Unit (LUN)</text>
        <text x="549" y="160.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.7" font-weight="700" fill="#3730a3">512 Gb – 2 Tb / Die</text>
        <text x="75" y="172.5" font-family="Inter,sans-serif" font-size="7.5" fill="#334155">Smallest unit executing independent Read/Program/Erase concurrently; 1 RB# ready/busy pin</text>

        <!-- Tier 6 -->
        <circle cx="18" cy="199" r="7.5" fill="#3730a3"/><text x="18" y="202" text-anchor="middle" fill="#fff" font-family="JetBrains Mono,monospace" font-size="7.8" font-weight="800">6</text>
        <rect x="76" y="184" width="480" height="30" rx="3" fill="#eef2ff" stroke="#3730a3" stroke-width="0.9"/>
        <text x="84" y="196.5" font-family="Inter,sans-serif" font-size="9.1" font-weight="800" fill="#312e81">Plane + 16 KiB Page &amp; Cache Registers</text>
        <text x="549" y="196.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.7" font-weight="700" fill="#3730a3">2–4 Planes / Die (6-Plane Gen)</text>
        <text x="84" y="208.5" font-family="Inter,sans-serif" font-size="7.5" fill="#334155">Multi-plane simultaneous ops (same-row aligned) or Independent Plane Read (IPR) on 3D NAND</text>

        <!-- Tier 7 -->
        <circle cx="18" cy="235" r="7.5" fill="#b45309"/><text x="18" y="238" text-anchor="middle" fill="#fff" font-family="JetBrains Mono,monospace" font-size="7.8" font-weight="800">7</text>
        <rect x="85" y="220" width="471" height="30" rx="3" fill="#fffbeb" stroke="#b45309" stroke-width="0.9"/>
        <text x="93" y="232.5" font-family="Inter,sans-serif" font-size="9.1" font-weight="800" fill="#78350f">Superblock (FTL Stripe) / Physical Erase Block</text>
        <text x="549" y="232.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.7" font-weight="700" fill="#b45309">4–32 MiB/Blk · tBERS 3–10 ms</text>
        <text x="93" y="244.5" font-family="Inter,sans-serif" font-size="7.5" fill="#334155">Minimum Erase unit; FTL stripes 1 block/plane across all Ch×Die into a GB-scale Superblock / RU</text>

        <!-- Tier 8 -->
        <circle cx="18" cy="271" r="7.5" fill="#b45309"/><text x="18" y="274" text-anchor="middle" fill="#fff" font-family="JetBrains Mono,monospace" font-size="7.8" font-weight="800">8</text>
        <rect x="94" y="256" width="462" height="30" rx="3" fill="#fffbeb" stroke="#b45309" stroke-width="0.9"/>
        <text x="102" y="268.5" font-family="Inter,sans-serif" font-size="9.1" font-weight="800" fill="#78350f">Wordline (WL) / Physical Page (L · M · U)</text>
        <text x="549" y="268.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.7" font-weight="700" fill="#b45309">16 KiB + ~2 KiB OOB</text>
        <text x="102" y="280.5" font-family="Inter,sans-serif" font-size="7.5" fill="#334155">Minimum Program (tPROG ~500–900 µs) &amp; Read (tR ~40–65 µs); 176–300+ vertical WL layers</text>

        <!-- Tier 9 -->
        <circle cx="18" cy="307" r="7.5" fill="#6d28d9"/><text x="18" y="310" text-anchor="middle" fill="#fff" font-family="JetBrains Mono,monospace" font-size="7.8" font-weight="800">9</text>
        <rect x="103" y="292" width="453" height="30" rx="3" fill="#f5f3ff" stroke="#6d28d9" stroke-width="0.9"/>
        <text x="111" y="304.5" font-family="Inter,sans-serif" font-size="9.1" font-weight="800" fill="#4c1d95">ECC Codeword Frame (QC-LDPC + Meta + CRC)</text>
        <text x="549" y="304.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.7" font-weight="700" fill="#6d28d9">1–4 KiB Data + ~12–16% Parity</text>
        <text x="111" y="316.5" font-family="Inter,sans-serif" font-size="7.5" fill="#334155">4× 4 KiB codewords packed per 16 KiB physical page; Hard/Soft LLR decode guarantees UBER &lt; 10⁻¹⁸</text>

        <!-- Tier 10 -->
        <circle cx="18" cy="344" r="7.5" fill="#be123c"/><text x="18" y="347" text-anchor="middle" fill="#fff" font-family="JetBrains Mono,monospace" font-size="7.8" font-weight="800">10</text>
        <rect x="112" y="328" width="444" height="32" rx="3" fill="#fff1f2" stroke="#be123c" stroke-width="1"/>
        <text x="120" y="340.5" font-family="Inter,sans-serif" font-size="9.1" font-weight="800" fill="#881337">3D Charge-Trap Flash Cell (Si₃N₄ Electron Well)</text>
        <text x="549" y="340.5" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="7.7" font-weight="700" fill="#be123c">SLC 1b · MLC 2b · TLC 3b · QLC 4b</text>
        <text x="120" y="353" font-family="Inter,sans-serif" font-size="7.5" fill="#334155">Cylindrical gate-all-around pillar; trapped electrons shift Vth across 2ᵇ analog states (~1K–100K PEC)</text>
      </svg>
    </div>

    <div class="card" style="margin:0;display:flex;flex-direction:column;justify-content:space-between;padding:4.5pt 6pt;">
      <div>
        <img src="${assets.nandStack}" alt="3D Stacked NAND Die and 4-Plane Geometry" style="max-height:112pt;margin:0 auto 4pt auto;" />
        <div style="font-weight:800;font-size:7.6pt;color:#0f172a;border-bottom:0.6pt solid #cbd5e1;padding-bottom:2pt;margin-bottom:3pt;">
          3D NAND Physical Laws (Invariant Rules)
        </div>
        <ul style="margin:0;padding-left:10pt;font-size:6.95pt;line-height:1.25;">
          <li><strong>Asymmetric Granularity:</strong> Read &amp; Program operate at <em>Page</em> (<code>16 KiB</code>); Erase operates at <em>Block</em> (<code>4–32 MiB</code>).</li>
          <li><strong>No In-Place Overwrite:</strong> Bits transition <code>1→0</code> on Program only; returning <code>0→1</code> requires full Block Erase.</li>
          <li><strong>Sequential WL Order:</strong> Pages inside an open block must be programmed sequentially (low WL → high WL) to avoid program disturb.</li>
          <li><strong>Multi-Plane Alignment:</strong> Simultaneous 4-plane Program/Erase requires matching page/block offsets across planes; modern dies add <em>IPR</em> for independent reads.</li>
          <li><strong>Cache-Reg Pipelining:</strong> Dual Page/Cache registers overlap ONFI DMA transfer of page <em>N</em> with array sensing of page <em>N+1</em>.</li>
        </ul>
      </div>
      <div style="margin-top:4pt;padding:3.5pt 5pt;background:#eef2ff;border:0.6pt solid #a5b4fc;border-radius:2.5pt;font-family:var(--font-mono);font-size:6.55pt;line-height:1.28;color:#312e81;">
        <strong>Geometry Scaling Formula:</strong><br/>
        Raw_Cap = N_ch × N_die/ch × Die_Gb / 8<br/>
        Max_Ops = N_ch × N_die/ch × N_plane<br/>
        Superblock = Max_Ops × Block_Size
      </div>
    </div>
  </div>

  <!-- Bottom Half: Complete 10-Tier Physical Geometry Reference Table -->
  <table class="dense" style="margin:0 0 4pt 0;">
    <thead>
      <tr>
        <th style="width:16%;">Physical Tier</th>
        <th style="width:17%;">Typical Scale / Size</th>
        <th style="width:19%;">Timing / Endurance</th>
        <th style="width:24%;">Parallelism &amp; Access Rule</th>
        <th style="width:24%;">FTL / Firmware &amp; OCP Coupling</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">1. EDSFF SSD</td>
        <td>E3.S / E1.S; 3.84–61.44 TB</td>
        <td>15–40 W; 77°C WCTEMP / 85°C CCTEMP</td>
        <td>1×4 Gen5/6 or Dual-Port 2×2 HA</td>
        <td>FID <code>C7h</code> Power State, <code>TTHROTTLE-1..14</code> [OCP §9.2], <code>PLP-1..9</code> [§7.8]</td>
      </tr>
      <tr>
        <td class="k">2. Controller ASIC</td>
        <td>4–7 nm; 8–16 Ch; 8–64 GiB DRAM</td>
        <td>~5–12 µs FW/DMA path; MPECC inline</td>
        <td>Full AXI4 concurrency across FE/FTL/BE</td>
        <td><code>SMART-8</code> E2E ECC, <code>CRASH-5</code> &lt;2s watchdog, <code>FWUP-7</code> ≤1s live commit</td>
      </tr>
      <tr>
        <td class="k">3. ONFI Channel</td>
        <td>8–16 independent 8-bit buses</td>
        <td>2400–3600 MT/s (~2.4–3.6 GB/s/Ch)</td>
        <td>Independent bus per channel; shared by CE#s</td>
        <td>Channel striping prevents hot-spots; bus bottleneck if <code>tDMA &gt; tR/Nd</code></td>
      </tr>
      <tr>
        <td class="k">4. NAND Package</td>
        <td>4–16 stacked dies (QDP/ODP/HDP)</td>
        <td>Share I/O pins; capacitive load caps MHz</td>
        <td>CE# selects active die for bus DMA burst</td>
        <td>Thermal sensor / package layout constrains peak simultaneous die power</td>
      </tr>
      <tr>
        <td class="k">5. Die (LUN)</td>
        <td>512 Gb, 1 Tb, or 2 Tb monolithic</td>
        <td>1 independent state machine per die</td>
        <td>True concurrent Read / Prog / Erase across dies</td>
        <td>Per-die <code>TCQ</code> scheduler; die offline event <code>EVTDEF-23 (0016h)</code> [OCP §4.15.3]</td>
      </tr>
      <tr>
        <td class="k">6. Plane + Regs</td>
        <td>2, 4, or 6 planes/die; 16 KiB regs</td>
        <td>Cache Read hides ~7.7 µs bus DMA</td>
        <td>Same-row multi-plane op or 4-plane IPR read</td>
        <td>Same-plane bad-block remap preserves stripe symmetry (<code>SMART-3/52</code>)</td>
      </tr>
      <tr>
        <td class="k">7. Erase Block</td>
        <td>4–32 MiB; 256–2048 WLs/block</td>
        <td><code>tBERS ~3–10 ms</code>; 1× <code>PEC</code> per erase</td>
        <td>Minimum Erase unit; Superblock spans all dies</td>
        <td>GC victim unit; FDP Reclaim Unit (<code>RU</code>) aligns to Superblock [NVMe §8.1.12]</td>
      </tr>
      <tr>
        <td class="k">8. Wordline / Page</td>
        <td>16 KiB user + ~2 KiB OOB/ECC</td>
        <td>TLC <code>tR 40–65 µs</code>, <code>tPROG 500–900 µs</code></td>
        <td>Minimum Program &amp; Read unit; seq WL prog</td>
        <td>3 pages/WL (TLC L/M/U), 4 pages/WL (QLC); Program Suspend cuts read tail</td>
      </tr>
      <tr>
        <td class="k">9. ECC Codeword</td>
        <td>1–4 KiB user + ~12–16% parity</td>
        <td>Hard-LDPC ~1–2 µs; Soft LLR +200–600 µs</td>
        <td>4 codewords/16K page; 4K random reads 1 CW</td>
        <td><code>SMART-5</code> XOR, <code>SMART-6</code> UECC, <code>SMART-7</code> Soft ECC; <code>UBER-1 &lt; 10⁻¹⁸</code> [§7.1]</td>
      </tr>
      <tr>
        <td class="k">10. 3D Cell</td>
        <td>1–4 bits/cell (2–16 Vth levels)</td>
        <td>SLC 100K · MLC 10K · TLC 3–10K · QLC 1–3K PEC</td>
        <td>Charge-trap <code>Si₃N₄</code> on vertical 3D pillar</td>
        <td><code>SMART-10</code> Read Scrub Refresh, <code>SMART-11</code> Min/Max Erase Counts [OCP §4.8.6]</td>
      </tr>
    </tbody>
  </table>

  <div class="card tint-blue" style="margin:0;padding:3.5pt 6pt;font-size:6.85pt;line-height:1.22;">
    <strong>Canonical 8 TiB Enterprise TLC Drive Example:</strong> <code>16 Channels × 4 Dies/Ch (1 Tb TLC die = 128 GiB) = 64 Dies = 8,192 GiB raw NAND</code> → <code>64 Dies × 4 Planes = 256 Parallel Planes</code> → <code>7.68 TB</code> RI user capacity (<code>~7% OP</code>) or <code>6.40 TB</code> WI user capacity (<code>~28% OP</code>). Single 16-Ch × 4-Die × 4-Plane Superblock (at 16 MiB/block) = <code>4 GiB</code> erase stripe.
  </div>
</section>

<!-- ========================================================================
     CHAPTER 9 — END-TO-END HOST-TO-FIRMWARE DYNAMICS & LIVE WORKLOAD TRANSLATION
     ======================================================================== -->
<section class="chapter" id="ch9-host-fw-dynamics">
  <div class="ch-header violet">
    <h2 class="ch-title">Ch 9. End-to-End Host-to-Firmware Dynamics &amp; Live Workload Translation</h2>
    <span class="ch-spec-pill">NVMe 2.4 §4.1–4.2 / §8.1.12 · NVMe PCIe 1.4 §3.1.2 · OCP v2.8 §4.8.6–4.8.8 / §7.8</span>
  </div>

  <div class="motivation-box">
    <strong>Why Dynamics Matter More Than Static Specs:</strong> Two servers pushing the exact same 200K IOPS to the same SSD can exhibit a <strong>10× gap in p99.99 latency</strong> and a <strong>3× gap in wear life</strong>. Host I/O patterns dynamically excite coupled queues, pointer rings, ingress credits, DRAM dirty watermarks, FTL garbage-collection feedback loops, and per-die NAND command queues. When any downstream resource saturates, backpressure propagates upstream all the way into Host Submission Queue stalls.
  </div>

  <!-- 9.1 Circular Buffer & FIFO Coupling SVG -->
  <div class="sec-h"><span>9.1 Circular Buffer, FIFO Credit &amp; Backpressure Coupling</span> <span class="hint">SQ/CQ ↔ Doorbell ↔ HFIFO ↔ DRAM ↔ FTL ↔ Die TCQ</span></div>
  <div class="fig-box">
    <svg viewBox="0 0 920 262" width="100%" aria-label="Multi-Queue Backpressure and Flow-Control Coupling from Host SQ/CQ to Per-Die NAND TCQ">
      <defs>
        <marker id="c9-fwd" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#0369a1"/>
        </marker>
        <marker id="c9-ret" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f766e"/>
        </marker>
        <marker id="c9-bp" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#be123c"/>
        </marker>
      </defs>

      <!-- Domain Header Bands -->
      <rect x="6" y="4" width="246" height="16" rx="2.5" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.7"/>
      <text x="129" y="15" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="7.5" font-weight="800" fill="#0c4a6e">HOST DDR5 &amp; PCIe BAR0 MMIO</text>

      <rect x="260" y="4" width="460" height="16" rx="2.5" fill="#fef3c7" stroke="#b45309" stroke-width="0.7"/>
      <text x="490" y="15" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="7.5" font-weight="800" fill="#78350f">SSD CONTROLLER ASIC · LPDDR5 · FTL FIRMWARE</text>

      <rect x="728" y="4" width="186" height="16" rx="2.5" fill="#f0fdfa" stroke="#0f766e" stroke-width="0.7"/>
      <text x="821" y="15" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="7.5" font-weight="800" fill="#115e59">ONFI 5.1 &amp; 3D NAND DIES</text>

      <!-- Stage 1: Host SQ/CQ Ring -->
      <rect x="6" y="26" width="136" height="132" rx="4" fill="#ffffff" stroke="#0369a1" stroke-width="1.2"/>
      <rect x="6" y="26" width="136" height="18" rx="3" fill="#0369a1"/>
      <text x="74" y="38" text-anchor="middle" font-family="Inter,sans-serif" font-size="8" font-weight="800" fill="#ffffff">1. Host SQ / CQ Rings</text>
      <!-- Mini SQ ring cells -->
      <text x="13" y="55" font-family="JetBrains Mono,monospace" font-size="6.9" font-weight="800" fill="#0c4a6e">SQ Ring (64B SQEs)</text>
      <g stroke="#0369a1" stroke-width="0.7">
        <rect x="13" y="59" width="19" height="13" fill="#e0f2fe"/><rect x="32" y="59" width="19" height="13" fill="#0369a1"/>
        <rect x="51" y="59" width="19" height="13" fill="#0369a1"/><rect x="70" y="59" width="19" height="13" fill="#bae6fd"/>
        <rect x="89" y="59" width="19" height="13" fill="#f8fafc"/><rect x="108" y="59" width="26" height="13" fill="#f8fafc"/>
      </g>
      <text x="41" y="68" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="6.3" fill="#fff">H</text>
      <text x="79" y="68" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="6.3" fill="#0f172a">T</text>
      <text x="13" y="83" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Host writes SQE → Tail++</text>
      <text x="13" y="92" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Ctrl advances SQHD in CQE</text>
      <!-- Mini CQ ring cells -->
      <text x="13" y="106" font-family="JetBrains Mono,monospace" font-size="6.9" font-weight="800" fill="#0f766e">CQ Ring (16B CQEs)</text>
      <g stroke="#0f766e" stroke-width="0.7">
        <rect x="13" y="110" width="24" height="13" fill="#ccfbf1"/><rect x="37" y="110" width="24" height="13" fill="#0f766e"/>
        <rect x="61" y="110" width="24" height="13" fill="#0f766e"/><rect x="85" y="110" width="24" height="13" fill="#f8fafc"/>
        <rect x="109" y="110" width="25" height="13" fill="#f8fafc"/>
      </g>
      <text x="49" y="119" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="6.2" fill="#fff">P=1</text>
      <text x="73" y="119" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="6.2" fill="#fff">P=1</text>
      <text x="97" y="119" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="6.2" fill="#64748b">P=0</text>
      <text x="13" y="134" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Phase Tag P flips per wrap</text>
      <text x="13" y="143" font-family="JetBrains Mono,monospace" font-size="6.2" fill="#475569">[NVMe 2.4 Fig.97–99, p.144]</text>
      <text x="13" y="152" font-family="Inter,sans-serif" font-size="6.6" font-weight="700" fill="#be123c">SQ Full if (Tail+1)==SQHD!</text>

      <!-- Stage 2: BAR0 Doorbell -->
      <rect x="156" y="26" width="96" height="132" rx="4" fill="#ffffff" stroke="#0369a1" stroke-width="1.1"/>
      <rect x="156" y="26" width="96" height="18" rx="3" fill="#0284c7"/>
      <text x="204" y="38" text-anchor="middle" font-family="Inter,sans-serif" font-size="7.9" font-weight="800" fill="#ffffff">2. BAR0 Doorbell</text>
      <text x="163" y="56" font-family="JetBrains Mono,monospace" font-size="6.8" font-weight="800" fill="#0f172a">Offset 1000h+</text>
      <text x="163" y="67" font-family="JetBrains Mono,monospace" font-size="6.4" fill="#0369a1">SQyTDBL (MWr)</text>
      <text x="163" y="77" font-family="JetBrains Mono,monospace" font-size="6.4" fill="#0f766e">CQyHDBL (MWr)</text>
      <line x1="162" y1="84" x2="246" y2="84" stroke="#cbd5e1" stroke-width="0.7"/>
      <text x="163" y="95" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Stride: 4&lt;&lt;DSTRD</text>
      <text x="163" y="105" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Shadow DB (7Ch)</text>
      <text x="163" y="114" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">avoids VM-Exits</text>
      <line x1="162" y1="121" x2="246" y2="121" stroke="#cbd5e1" stroke-width="0.7"/>
      <text x="163" y="132" font-family="Inter,sans-serif" font-size="6.7" font-weight="700" fill="#0f766e">MSI-X Vector /</text>
      <text x="163" y="141" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">THR+TIME coal.</text>
      <text x="163" y="152" font-family="JetBrains Mono,monospace" font-size="6.1" fill="#475569">[NVMe PCIe §3.1.2]</text>

      <!-- Stage 3: ASIC HFE & HFIFO -->
      <rect x="266" y="26" width="136" height="132" rx="4" fill="#ffffff" stroke="#b45309" stroke-width="1.2"/>
      <rect x="266" y="26" width="136" height="18" rx="3" fill="#b45309"/>
      <text x="334" y="38" text-anchor="middle" font-family="Inter,sans-serif" font-size="8" font-weight="800" fill="#ffffff">3. ASIC HFE &amp; HFIFO</text>
      <text x="273" y="55" font-family="Inter,sans-serif" font-size="6.9" font-weight="700" fill="#78350f">Arbitration (RR / WRR)</text>
      <text x="273" y="65" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Fetches SQE via PCIe MRd</text>
      <text x="273" y="74" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Walks PRP List / SGL segs</text>
      <!-- HFIFO Credit Bar -->
      <text x="273" y="88" font-family="JetBrains Mono,monospace" font-size="6.7" font-weight="800" fill="#0f172a">HFIFO Credits (SRAM)</text>
      <rect x="273" y="92" width="122" height="11" rx="2" fill="#f1f5f9" stroke="#94a3b8" stroke-width="0.7"/>
      <rect x="273" y="92" width="84" height="11" rx="2" fill="#f59e0b"/>
      <text x="334" y="100" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="6.2" font-weight="800" fill="#0f172a">68% USED · TAGS</text>
      <text x="273" y="114" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Inline AES-256-XTS / KPIO</text>
      <text x="273" y="123" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">T10 PI Guard CRC check</text>
      <text x="273" y="135" font-family="Inter,sans-serif" font-size="6.7" font-weight="700" fill="#be123c">If credits=0: pauses MRd</text>
      <text x="273" y="144" font-family="Inter,sans-serif" font-size="6.7" font-weight="700" fill="#be123c">SQE fetch &amp; CQE post</text>
      <text x="273" y="153" font-family="JetBrains Mono,monospace" font-size="6.1" fill="#475569">[NVMe 2.4 §3.4.4, p.102]</text>

      <!-- Stage 4: DRAM Coalescing Buffer -->
      <rect x="416" y="26" width="142" height="132" rx="4" fill="#ffffff" stroke="#3730a3" stroke-width="1.2"/>
      <rect x="416" y="26" width="142" height="18" rx="3" fill="#3730a3"/>
      <text x="487" y="38" text-anchor="middle" font-family="Inter,sans-serif" font-size="8" font-weight="800" fill="#ffffff">4. LPDDR5 Cache &amp; L2P</text>
      <text x="423" y="55" font-family="Inter,sans-serif" font-size="6.9" font-weight="700" fill="#312e81">Dirty Write Buffer (PLP)</text>
      <!-- Watermark gauge -->
      <rect x="423" y="60" width="128" height="14" rx="2" fill="#f1f5f9" stroke="#64748b" stroke-width="0.7"/>
      <rect x="423" y="60" width="96" height="14" rx="2" fill="#6366f1"/>
      <line x1="523" y1="58" x2="523" y2="76" stroke="#be123c" stroke-width="1.4"/>
      <text x="470" y="69.5" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="6.2" font-weight="800" fill="#ffffff">DIRTY PAGES</text>
      <text x="537" y="69.5" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="6" font-weight="800" fill="#be123c">HWM</text>
      <text x="423" y="85" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Packs 4K writes → 16K pages</text>
      <text x="423" y="94" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Early write ack once in PLP</text>
      <text x="423" y="103" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">DRAM + L2P delta logged</text>
      <line x1="422" y1="109" x2="552" y2="109" stroke="#cbd5e1" stroke-width="0.7"/>
      <text x="423" y="120" font-family="Inter,sans-serif" font-size="6.8" font-weight="700" fill="#312e81">L2P Table + Read-Ahead</text>
      <text x="423" y="130" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Seq read hit: &lt;15 µs bypass</text>
      <text x="423" y="140" font-family="Inter,sans-serif" font-size="6.7" font-weight="700" fill="#be123c">Dirty ≥ HWM: throttles HFE</text>
      <text x="423" y="152" font-family="JetBrains Mono,monospace" font-size="6.1" fill="#475569">[OCP §4.8.6 SMART-8/19]</text>

      <!-- Stage 5: FTL Superblock & GC -->
      <rect x="572" y="26" width="142" height="132" rx="4" fill="#ffffff" stroke="#6d28d9" stroke-width="1.2"/>
      <rect x="572" y="26" width="142" height="18" rx="3" fill="#6d28d9"/>
      <text x="643" y="38" text-anchor="middle" font-family="Inter,sans-serif" font-size="8" font-weight="800" fill="#ffffff">5. FTL Allocator &amp; GC</text>
      <text x="579" y="55" font-family="Inter,sans-serif" font-size="6.9" font-weight="700" fill="#4c1d95">Open Superblocks / RUHs</text>
      <text x="579" y="65" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">• Std LBA: 1 mixed stripe</text>
      <text x="579" y="74" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">• FDP PID → isolated RUH</text>
      <text x="579" y="84" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Invalidates old PBA bitmap</text>
      <line x1="578" y1="90" x2="708" y2="90" stroke="#cbd5e1" stroke-width="0.7"/>
      <text x="579" y="101" font-family="Inter,sans-serif" font-size="6.9" font-weight="700" fill="#be123c">GC Feedback Controller</text>
      <text x="579" y="111" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Monitors SMART-17 % Free</text>
      <text x="579" y="120" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">BG GC → FG GC throttle</text>
      <text x="579" y="129" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">Injects internal Rd+Prog+Ers</text>
      <text x="579" y="140" font-family="Inter,sans-serif" font-size="6.7" font-weight="700" fill="#4c1d95">Checkpoint + Journal sync</text>
      <text x="579" y="152" font-family="JetBrains Mono,monospace" font-size="6.1" fill="#475569">[NVMe §8.1.12 / SMART-17]</text>

      <!-- Stage 6: Per-Die TCQ & ONFI -->
      <rect x="728" y="26" width="186" height="132" rx="4" fill="#ffffff" stroke="#0f766e" stroke-width="1.2"/>
      <rect x="728" y="26" width="186" height="18" rx="3" fill="#0f766e"/>
      <text x="821" y="38" text-anchor="middle" font-family="Inter,sans-serif" font-size="8" font-weight="800" fill="#ffffff">6. Per-Die TCQ &amp; ONFI 5.1</text>
      <text x="735" y="55" font-family="JetBrains Mono,monospace" font-size="6.7" font-weight="800" fill="#115e59">Die 0..63 Queues (NFIFO)</text>
      <!-- Die queue bars -->
      <g font-family="JetBrains Mono,monospace" font-size="6.1">
        <rect x="735" y="59" width="44" height="11" rx="1.5" fill="#ccfbf1" stroke="#0f766e" stroke-width="0.6"/><text x="757" y="67" text-anchor="middle" fill="#115e59">Die0: tR</text>
        <rect x="782" y="59" width="60" height="11" rx="1.5" fill="#dbeafe" stroke="#0369a1" stroke-width="0.6"/><text x="812" y="67" text-anchor="middle" fill="#0c4a6e">Die1: tPROG</text>
        <rect x="845" y="59" width="62" height="11" rx="1.5" fill="#f3e8ff" stroke="#7c3aed" stroke-width="0.6"/><text x="876" y="67" text-anchor="middle" fill="#4c1d95">Die2: tBERS</text>
      </g>
      <text x="735" y="82" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">• Prioritizes host Read &gt; GC</text>
      <text x="735" y="91" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">• Prog/Erase Suspend for 4K Rd</text>
      <text x="735" y="100" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">• 4-Plane striping &amp; IPR</text>
      <text x="735" y="109" font-family="Inter,sans-serif" font-size="6.7" fill="#334155">• Hard/Soft LDPC + RAIN XOR</text>
      <line x1="734" y1="115" x2="908" y2="115" stroke="#cbd5e1" stroke-width="0.7"/>
      <text x="735" y="126" font-family="Inter,sans-serif" font-size="6.8" font-weight="700" fill="#be123c">Die-Busy Collision Cause:</text>
      <text x="735" y="136" font-family="Inter,sans-serif" font-size="6.6" fill="#334155">Host 4K Rd hits Die in tPROG (800µs)</text>
      <text x="735" y="145" font-family="Inter,sans-serif" font-size="6.6" fill="#334155">or tBERS (5ms) → p99.99 spike!</text>
      <text x="735" y="153" font-family="JetBrains Mono,monospace" font-size="6.1" fill="#475569">[OCP Log C3h / CAh Buckets]</text>

      <!-- Forward Arrows between stages 1→2→3→4→5→6 -->
      <line x1="142" y1="74" x2="154" y2="74" stroke="#0369a1" stroke-width="1.8" marker-end="url(#c9-fwd)"/>
      <line x1="252" y1="74" x2="264" y2="74" stroke="#0369a1" stroke-width="1.8" marker-end="url(#c9-fwd)"/>
      <line x1="402" y1="74" x2="414" y2="74" stroke="#0369a1" stroke-width="1.8" marker-end="url(#c9-fwd)"/>
      <line x1="558" y1="74" x2="570" y2="74" stroke="#0369a1" stroke-width="1.8" marker-end="url(#c9-fwd)"/>
      <line x1="714" y1="74" x2="726" y2="74" stroke="#0369a1" stroke-width="1.8" marker-end="url(#c9-fwd)"/>

      <!-- Normal Completion Return Path (Teal — PURE SVG tspan!) -->
      <rect x="6" y="168" width="908" height="36" rx="3.5" fill="#f0fdfa" stroke="#0f766e" stroke-width="0.9"/>
      <text x="14" y="180" font-family="JetBrains Mono,monospace" font-size="7.3" font-weight="800" fill="#115e59">COMPLETION &amp; CREDIT RETURN PATH (CQE MWr + MSI-X / Poll):</text>
      <path d="M 885 158 L 885 186 L 145 186" fill="none" stroke="#0f766e" stroke-width="1.5" marker-end="url(#c9-ret)"/>
      <text x="490" y="198" text-anchor="middle" font-family="Inter,sans-serif" font-size="7.2" fill="#134e4a">
        NAND Read/ECC Done (or Write Buffered in PLP DRAM) → HFE posts 16B CQE (updated <tspan font-family="JetBrains Mono,monospace" font-weight="800" fill="#0f172a">SQHD</tspan> + flipped <tspan font-family="JetBrains Mono,monospace" font-weight="800" fill="#0f172a">P</tspan> bit) → MSI-X/Poll → Host writes <tspan font-family="JetBrains Mono,monospace" font-weight="800" fill="#0f172a">CQyHDBL</tspan>
      </text>

      <!-- Backpressure Stall Propagation Path (Crimson Dashed) -->
      <rect x="6" y="211" width="908" height="46" rx="3.5" fill="#fff1f2" stroke="#be123c" stroke-width="1.1"/>
      <text x="14" y="224" font-family="JetBrains Mono,monospace" font-size="7.4" font-weight="800" fill="#9f1239">BACKPRESSURE PROPAGATION CHAIN (RIGHT → LEFT STALL RIPPLE):</text>

      <rect x="742" y="230" width="164" height="20" rx="2.5" fill="#ffffff" stroke="#be123c" stroke-width="0.8"/>
      <text x="824" y="243" text-anchor="middle" font-family="Inter,sans-serif" font-size="7" font-weight="700" fill="#881337">① Die TCQ Full / GC tBERS</text>

      <line x1="742" y1="240" x2="718" y2="240" stroke="#be123c" stroke-width="1.5" stroke-dasharray="3,2" marker-end="url(#c9-bp)"/>

      <rect x="556" y="230" width="160" height="20" rx="2.5" fill="#ffffff" stroke="#be123c" stroke-width="0.8"/>
      <text x="636" y="243" text-anchor="middle" font-family="Inter,sans-serif" font-size="7" font-weight="700" fill="#881337">② FTL Free Pool Low (FG GC)</text>

      <line x1="556" y1="240" x2="532" y2="240" stroke="#be123c" stroke-width="1.5" stroke-dasharray="3,2" marker-end="url(#c9-bp)"/>

      <rect x="372" y="230" width="158" height="20" rx="2.5" fill="#ffffff" stroke="#be123c" stroke-width="0.8"/>
      <text x="451" y="243" text-anchor="middle" font-family="Inter,sans-serif" font-size="7" font-weight="700" fill="#881337">③ DRAM Dirty HWM Reached</text>

      <line x1="372" y1="240" x2="348" y2="240" stroke="#be123c" stroke-width="1.5" stroke-dasharray="3,2" marker-end="url(#c9-bp)"/>

      <rect x="190" y="230" width="156" height="20" rx="2.5" fill="#ffffff" stroke="#be123c" stroke-width="0.8"/>
      <text x="268" y="243" text-anchor="middle" font-family="Inter,sans-serif" font-size="7" font-weight="700" fill="#881337">④ HFIFO Credits = 0 (No Ack)</text>

      <line x1="190" y1="240" x2="166" y2="240" stroke="#be123c" stroke-width="1.5" stroke-dasharray="3,2" marker-end="url(#c9-bp)"/>

      <rect x="14" y="230" width="150" height="20" rx="2.5" fill="#be123c"/>
      <text x="89" y="243" text-anchor="middle" font-family="Inter,sans-serif" font-size="7" font-weight="800" fill="#ffffff">⑤ Host SQ Full / blk-mq Stall</text>
    </svg>
    <div class="fig-cap">
      <strong>Fig 9.1 — End-to-End Multi-Queue Coupling &amp; Backpressure Ripple:</strong> Every NVMe I/O traverses six coupled queues. When NAND media stalls (GC bursts, <code>tBERS</code>, or Soft-LDPC retries), backpressure walks backward ①→⑤ until delayed <code>CQE.SQHD</code> advancement freezes the Host Submission Queue.
    </div>
  </div>

  <div class="grid-3">
    <div class="card">
      <h4>Lockless Ring &amp; Phase-Tag Ownership</h4>
      <p>Host owns SQ Tail &amp; CQ Head; Controller owns SQ Head (<code>SQHD</code>) &amp; CQ Tail. Each wrap flips CQE <code>DW3.P</code> (Bit 16) [NVMe 2.4 Fig.99, p.145] so SPDK / <code>nvme-pci</code> detects new completions with a single cache-line read—zero MMIO reads.</p>
    </div>
    <div class="card">
      <h4>DRAM Dirty High-Water Mark (HWM)</h4>
      <p>Enterprise SSDs acknowledge writes once safely inside PLP-backed DRAM + delta journal. If NAND flush bandwidth drops below host ingress, dirty pages hit the PLP energy cap (HWM), forcing HFE to withhold write CQEs until media drains.</p>
    </div>
    <div class="card">
      <h4>Per-Die TCQ &amp; Tail-Latency Fan-In</h4>
      <p>Random 4K reads hash across dies; if a read lands on a die executing <code>tPROG</code> (800 µs) or <code>tBERS</code> (5 ms), it waits behind the array op unless preempted by Program/Erase Suspend. One straggler die dictates application p99.99 latency.</p>
    </div>
  </div>

  <!-- 9.2 Dynamic Workload Translation Matrix (Scenarios A-E) -->
  <div class="sec-h"><span>9.2 Live Workload Translation Matrix — 5 Real-World Scenarios</span> <span class="hint">Host → HFE/DRAM → FTL → NAND → Telemetry</span></div>
  <table class="dense">
    <thead>
      <tr>
        <th style="width:14%;">Scenario</th>
        <th style="width:17%;">Host SQ / HFE DMA</th>
        <th style="width:17%;">DRAM Coalescing &amp; L2P</th>
        <th style="width:19%;">FTL Superblock &amp; GC</th>
        <th style="width:17%;">Back-End &amp; 3D NAND</th>
        <th style="width:16%;">Net Metrics &amp; Telemetry</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">A · Sequential<br/>128 KiB Write</td>
        <td>Contiguous SQEs; large <code>MDTS</code> transfer; single <code>PRP List</code> or 1-seg <code>SGL1</code>; zero DMA fragmentation.</td>
        <td>Packs full <code>16 KiB</code> multi-plane superpages without partial RMW; batched L2P updates, tiny journal delta.</td>
        <td>Appends linearly to 1 open superblock; sequential overwrite invalidates whole prior blocks simultaneously → near-zero GC.</td>
        <td>ONFI stripes evenly across all <code>Ch×Die×Plane</code>; maximum multi-plane <code>tPROG</code> parallelism.</td>
        <td><strong>WAF ~1.02–1.05×</strong>; peak sustained write BW; steady <code>SMART-17</code>; low p99 latency.</td>
      </tr>
      <tr>
        <td class="k">B · Random 4K /<br/>Sub-IU Overwrite</td>
        <td>Scattered LBAs at high IOPS; heavy SQE fetch &amp; PRP walks; high doorbell/interrupt rate unless polled.</td>
        <td>Coalesces scattered 4K pages; if <code>IU=16K</code>, 4K overwrite forces <strong>Read-Modify-Write (RMW)</strong>!</td>
        <td>Invalidates scattered PBAs across dozens of closed blocks; fragments valid bitmaps; triggers checkpoint pressure &amp; Greedy/Cost-Benefit GC.</td>
        <td>GC relocation injects extra <code>tR + tPROG + tBERS</code> across dies, colliding with host reads &amp; writes.</td>
        <td><strong>WAF 2.5–4.0×</strong>; <code>SMART-21</code> spikes if sub-IU; <code>SMART-17</code> drops; severe p99.9 write/read jitter.</td>
      </tr>
      <tr>
        <td class="k">C · Seq Read vs.<br/>High-QD Rnd 4K Rd</td>
        <td><em>Seq:</em> Large contiguous MRd bursts.<br/><em>Rnd 4K:</em> High SQ tag fan-out; benefits from 10-bit PCIe Ext Tags.</td>
        <td><em>Seq:</em> FW detects stream → prefetches ahead into DRAM (<code>&lt;15 µs</code> hit!).<br/><em>Rnd:</em> Pure DRAM L2P hit (or NAND miss if DRAM-less).</td>
        <td>Read-only path skips allocator/GC, but heavy hot reads trigger read-disturb counter increments &amp; background Read Scrub (<code>SMART-10</code>).</td>
        <td><em>Seq:</em> Striped cache-read.<br/><em>Rnd:</em> Single-die TCQ collisions behind <code>tPROG/tBERS</code> → triggers <strong>Suspend</strong>, <strong>Read-Retry</strong>, <strong>Soft-LDPC</strong>.</td>
        <td><em>Seq:</em> Line-rate PCIe BW.<br/><em>Rnd:</em> p50 ~65 µs, p99.99 jumps to 300 µs–3 ms in <code>Log C3h/CAh</code> &amp; <code>SMART-7</code>.</td>
      </tr>
      <tr>
        <td class="k">D · Mixed Hot/Cold:<br/>Std LBA vs. FDP</td>
        <td><em>Std:</em> Untagged Writes.<br/><em>FDP:</em> <code>CDW12.DTYPE=02h</code>, <code>CDW13.DSPEC=PID</code> (<code>RGID|PHNDL</code>) [NVM 1.3 Fig.71–72, p.54].</td>
        <td><em>Std:</em> Mixes hot WAL &amp; cold SSTables in same write ring.<br/><em>FDP:</em> Per-<code>RUH</code> coalescing buffers keep streams segregated.</td>
        <td><em>Std:</em> Hot+cold land in same superblock → GC repeatedly copies valid cold pages.<br/><em>FDP:</em> Routes WAL→<code>RUH 0</code>, SSTables→<code>RUH 1</code> in isolated erase-aligned RUs [NVMe §8.1.12].</td>
        <td><em>Std:</em> Heavy GC write churn burns <code>PEC</code>.<br/><em>FDP:</em> Hot RUs reach 0% valid → instant erase with zero valid-page relocation.</td>
        <td><em>Std:</em> WAF ~2.8–3.5×.<br/><em>FDP:</em> <strong>WAF ~1.05×</strong> audited via <code>Log 22h</code> (<code>MBMW/HBMW</code>) [NVMe Fig.300, p.295].</td>
      </tr>
      <tr>
        <td class="k">E · Abrupt Power<br/>Loss → Unclean Boot</td>
        <td><code>t=0 ms</code>: PMIC senses 12V droop (<code>PLP-5</code>); HFE immediately halts new SQE acknowledgments.</td>
        <td><code>t=0.1–35 ms</code>: Switches to 35V tantalum PLP rail (<code>PLP-1/6</code>); drains ALL dirty write cache + L2P delta journal.</td>
        <td>Writes dirty buffers to pre-erased dedicated pSLC/NAND flush blocks; on next power-on loads Checkpoint + replays delta journal &amp; open OOB tags.</td>
        <td>High-speed parallel pSLC/multi-plane emergency flush across all channels before cap rail hits <code>V_min</code>.</td>
        <td><code>SMART-24</code> PLP Starts++, <code>SMART-15</code> Inc. Shutdown, Boot <code>Class 05h</code>: <code>0001h→0002h→0003h→0000h</code> [OCP §4.9.15.2.6].</td>
      </tr>
    </tbody>
  </table>

  <!-- Mini Visual Callout for Scenario D (Std LBA vs FDP Isolation) -->
  <div class="grid-2" style="margin-bottom:5pt;">
    <div class="card tint-amber" style="padding:4.5pt 6.5pt;">
      <h4 style="color:#78350f;">Scenario D Contrast — Standard LBA (Mixed Superblock)</h4>
      <p style="font-size:7.15pt;">
        <code>[Hot WAL | Cold SST | Hot WAL | Cold SST]</code> share one erase block. When hot WAL overwrites, 50% of pages stay valid (cold), forcing GC to read &amp; rewrite cold data on every reclaim cycle → <strong>WAF 3.0×</strong>, elevated tail latency, 3× faster PEC burn.
      </p>
    </div>
    <div class="card tint-teal" style="padding:4.5pt 6.5pt;">
      <h4 style="color:#115e59;">Scenario D Contrast — NVMe 2.4 FDP (<code>DTYPE=02h, PID</code>)</h4>
      <p style="font-size:7.15pt;">
        <code>RUH 0 [Hot WAL | Hot WAL | Hot WAL]</code> and <code>RUH 1 [Cold SST | Cold SST | Cold SST]</code> write to separate erase-aligned Reclaim Units. When WAL rotates, <code>RUH 0</code> drops to 0% valid → zero-copy erase! Verified via <code>Log 22h: MBMW / HBMW ≈ 1.05×</code> [NVMe 2.4 Fig.300, p.295].
      </p>
    </div>
  </div>

  <!-- 9.3 Worked Calculation Box 9.1 -->
  <div class="sec-h">9.3 End-to-End Queue-to-Die Concurrency Sizing <span class="hint">Matching Host Core × QD to Physical NAND Parallelism</span></div>
  <div class="math-box">
    <div class="math-title">Calc 9.1 — Matching Host Submission Depth (<code>Cores × QD_per_SQ</code>) to Target <code>Ch × Die × Plane</code> Concurrency [SSD Architecture Ref.]</div>
    <p style="margin-bottom:2pt;">Consider an enterprise 16-Channel SSD with <code>4 Dies/Ch</code> and <code>4 Planes/Die</code> supporting Independent Plane Read (IPR), average 4 KiB read media service time <code>t_svc ≈ 65 µs</code> (unloaded) to <code>85 µs</code> (saturated):</p>
    <div class="eq-line">Physical Parallel Slots:  N_dies = 16 × 4 = <strong>64 Dies</strong>  |  N_planes = 16 × 4 × 4 = <strong>256 parallel page ops</strong></div>
    <div class="eq-line">Host Supply:              QD_total = N_cores × QD_per_SQ   (Little's Law: IOPS = QD_total / Avg_Latency)</div>
    <div class="eq-line">① Under-Utilized (QD=16):   16 / 256 = <strong>6.25%</strong> plane fill (25% die fill) → IOPS ≈ 16 / 65 µs = <strong>246K IOPS</strong> (75%+ silicon idle)</div>
    <div class="eq-line">② Sweet Spot (16C × QD16 = 256): Fills all 256 planes (avg 4 ops/die) → IOPS ≈ 256 / 85 µs ≈ <strong>3.01M IOPS</strong>, tight p99 latency</div>
    <div class="eq-line">③ Over-Subscribed (QD=2048): 2048 / 256 = <strong>8× queue backlog</strong> in HFIFO/TCQ → 0% extra IOPS, Avg Latency inflates <strong>8× (~680 µs)</strong>!</div>
    <p style="margin-top:2.5pt;"><strong>Key Design Takeaway:</strong> Provision Host <code>QD_total ≈ 1.0×–1.5× N_parallel</code> (accounting for Poisson hash collisions across dies) to achieve ≥95% peak throughput without bloating per-die TCQ wait times or triggering DRAM dirty HWM stalls on mixed write workloads.</p>
  </div>

  <!-- 9.4 Impact & Validation Triage Strip -->
  <div class="impact-strip">
    <div class="impact-col fw">
      <strong>Firmware Dynamic Bottlenecks</strong>
      HFIFO ingress credit starvation, DRAM dirty HWM write-ack throttling, FTL checkpoint serialization locks, foreground GC cliff when <code>SMART-17</code> plunges, and PLP capacitor flush energy ceiling.
    </div>
    <div class="impact-col nand">
      <strong>NAND Dynamic Bottlenecks</strong>
      Per-die TCQ read-behind-program/erase serialization, sub-IU 4K RMW write amplification, aged-block Read-Retry / Soft-LDPC tail spikes, and dynamic pSLC cache-folding storms.
    </div>
    <div class="impact-col spec">
      <strong>Validation &amp; Triage Playbook (OCP v2.8)</strong>
      Check <code>SMART-1</code> (WAF), <code>SMART-8</code> (DRAM/SRAM ECC), <code>SMART-17</code> (% Free Blks), <code>SMART-21</code> (Unaligned I/O), <code>Log 22h</code> (FDP <code>MBMW/HBMW</code>), <code>Log C3h/CAh</code> + <code>FID C5h</code> (Latency Buckets), and validate resilience via <code>FID C0h</code> Event Injection (<code>0003h</code> PLP Defect, <code>000Dh</code> Crit GC, <code>000Eh</code> Lat Spike, <code>0016h</code> Die Offline) [OCP §4.15.3.4].
    </div>
  </div>
</section>
`;
}
