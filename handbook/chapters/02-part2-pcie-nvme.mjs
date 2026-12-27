/**
 * Part II — Transport & Core Storage Protocol
 * Covers:
 *   - Part II Big-Picture Domain Banner
 *   - Ch 4. PCIe 6.0 Interconnect, Transaction/Data-Link/PHY Layers & DMA
 *   - Ch 5. NVMe 2.4 Protocol, Queues, Descriptors & Placement Models
 *   - Standalone Hierarchy Plate H3 (NVMe 2.4 Logical Storage, FDP/ZNS/KV & Queue Hierarchy)
 *
 * Normative references verified against PCIe Base Specification 6.0,
 * NVMe over PCIe Transport Specification 1.4, NVMe Base Specification 2.4,
 * NVM Command Set Specification 1.3, and OCP DSSD v2.8.
 */

export function render(assets) {
  return /* html */ `
<!-- =========================================================================
     PART II — TRANSPORT & CORE STORAGE PROTOCOL
     ========================================================================= -->
<div class="part-banner indigo">
  <div class="part-eyebrow">Part II · Transport Fabric &amp; Core Memory-Based Storage Protocol</div>
  <h2 class="part-title">PCIe 6.0 Interconnect Fabric &amp; NVMe 2.4 Queues, Descriptors &amp; Placement</h2>
  <p class="part-desc">
    High-speed local storage binds two orthogonal specifications:
    <strong>PCIe 6.0</strong> (64.0 GT/s PAM4 PHY, mandatory 256-Byte Flit Mode with 3-way FEC, Data Link Replay, and Transaction Layer DMA)
    carries <strong>NVMe 2.4</strong> (BAR0 register plane, memory-based SQ/CQ rings, 64B SQE / 16B CQE formats, PRP/SGL scatter-gather DMA, and media-aware FDP / ZNS / KV placement).
  </p>
</div>

<!-- ========================= CHAPTER 4 ========================= -->
<section class="chapter" id="ch-4">
  <header class="ch-header indigo">
    <h2 class="ch-title">Ch 4. PCIe 6.0 Interconnect, Transaction/Data-Link/PHY Layers &amp; DMA</h2>
    <span class="ch-spec-pill">PCIe 6.0 §1.2 / §2.2 / §2.6 / §4.2 / §6.2 / §7.5 · NVMe PCIe 1.4 §3.3 / §3.8</span>
  </header>

  <div class="motivation-box">
    <strong>Why PCIe 6.0 Changes eSSD Fabric Engineering [PCIe 6.0 Table 1-1; §4.2.3.3, p. 351]:</strong>
    Jumping from PCIe 5.0 (32.0 GT/s NRZ, <code>128b/130b</code>) to PCIe 6.0 (<strong>64.0 GT/s PAM4</strong>, <code>1b/1b</code>, mandatory <strong>256-Byte Flit Mode</strong> with lightweight 3-way interleaved FEC)
    doubles raw bandwidth to <strong>32.0 GB/s</strong> unidirectional on an EDSFF <code>&times;4</code> drive.
    Sustaining ~28 GB/s payload without starving DMA pipelines requires tuned <code>MPS</code>/<code>MRRS</code>, <code>10-bit</code>/<code>14-bit</code> Extended Tags, Relaxed Ordering (<code>RO</code>),
    sufficient Flow-Control credits, and clean LTSSM/AER signal integrity across retimers and switches.
  </div>

  <div class="sec-h">4.1 PCIe 6.0 Fabric 4-Layer Architectural Hierarchy <span class="hint">Topology · TLP · DLLP/Flit · PHY/LTSSM · AER</span></div>
  <div class="card" style="padding:4.5pt 6.5pt;">
    <div class="tree" style="font-size:7.2pt;line-height:1.22;">
      <div class="l0"><span class="tag-mini t-proto">PCIE</span>PCIe 6.0 Storage Interconnect Fabric [PCIe 6.0 Base Specification]</div>
      <div class="l1"><span class="tag-mini t-hw">TOPO</span>Topology &amp; EDSFF Interconnect: RC &rarr; Switch (ACS <code>§6.12; §7.7.11 pp. 1083&ndash;1088</code>) &rarr; Retimers &rarr; <code>SFF-TA-1002</code></div>
      <div class="l2">Backplanes wire drives <code>1&times;4</code> single-port (max BW) or <code>2&times;2</code> dual-port HA; ACS governs switch P2PDMA isolation.</div>
      <div class="l1"><span class="tag-mini t-proto">TLP</span>Transaction Layer (Split-Transaction DMA, Credits, Extended Tags &amp; IDE)</div>
      <div class="l2">TLPs: <code>MRd</code>, <code>MWr</code>, <code>CplD</code> [§2.2.1 T2-2/2-3/2-5/2-41]; Device Ctrl <code>08h</code> [§7.5.3.4 p. 958; <code>PXDC</code> Fig. 51]: <code>RO</code>(b4), <code>MPS</code>(7:5), ExtTag(b8), <code>MRRS</code>(14:12)</div>
      <div class="l3">Tags: 8b/10b/14b [Table 2-11]; FC Credits <code>PH/PD/NPH/NPD/CplH/CplD</code> [§2.6 T2-44/45; §3.4 T3-2]; Inline <code>IDE</code> AES-GCM [§6.33 pp. 862&ndash;898; §7.9.26].</div>
      <div class="l1"><span class="tag-mini t-proto">DLL</span>Data Link Layer (256B Flit DLP, Ack/Nak Replay &amp; 8B CRC)</div>
      <div class="l2">Embeds <code>6B DLP</code> (<code>236&ndash;241</code>: Ack/Nak + FC) &amp; <code>8B CRC</code> (<code>242&ndash;249</code> over 242B TLP+DLP) [§4.2.3.3 p. 351; Fig. 4-34]; CRC fail triggers Retry replay.</div>
      <div class="l1"><span class="tag-mini t-hw">PHY</span>Physical Layer (64.0 GT/s PAM4, 1b/1b Flit FEC &amp; LTSSM)</div>
      <div class="l2">PAM4 2b/UI (<code>-400/-133/+133/+400 mV</code>, Gray <code>00b/01b/11b/10b</code>) [§4.2.3.1.1 T4-6] + <code>6B</code> 3-way <code>GF(2<sup>8</sup>)</code> FEC [§4.2.3.3 p. 351]</div>
      <div class="l3">LTSSM: <code>Detect</code> &rarr; <code>Polling</code> &rarr; <code>Configuration</code> &rarr; <code>L0</code> / <code>L0s</code> / <code>L0p</code> / <code>Recovery</code> / <code>L2</code> / <code>Disabled</code> [§4.2.6&ndash;4.2.7 pp. 445, 520&ndash;521; Table 4-48].</div>
      <div class="l1"><span class="tag-mini t-log">ERR</span>Error Reporting &amp; Reset Plane (AER &amp; FLR)</div>
      <div class="l2"><code>AER</code> logs Corr/Uncorr faults [§6.2, §7.8.4; NVMe PCIe 1.4 §3.8.6 Fig. 58&ndash;65] &rarr; OCP <code>SMART-14</code>/<code>SMART-53</code>; <code>FLR</code> resets Admin Q/PMR, keeps <code>CMBMSC</code> [NVMe 2.4 §3.7.2].</div>
    </div>
  </div>

  <div class="sec-h">4.2 PCIe 6.0 Switch Fabric, 256-Byte Flit Anatomy &amp; NVMe DMA Sequence <span class="hint">Hardware Plate · Flit Layout · TLP Flow</span></div>
  <div class="grid-2">
    <div class="fig-box">
      <div style="position:relative;display:inline-block;width:100%;max-width:230pt;aspect-ratio:3/2;margin:0 auto;">
        <img src="${assets.pcieSwitch}" alt="PCIe 6.0 switch fabric board with upstream x16 slot, PAM4 retimers, switch ASIC heatsink, and downstream EDSFF connector" style="width:100%;height:100%;max-height:none;display:block;object-fit:fill;" />
        <svg viewBox="0 0 960 640" style="position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;">
          <!-- Callout 1: J1 Upstream Slot -->
          <line x1="252" y1="168" x2="145" y2="108" stroke="#0f172a" stroke-width="3.2" />
          <circle cx="252" cy="168" r="7" fill="#0369a1" stroke="#ffffff" stroke-width="2.5" />
          <circle cx="126" cy="96" r="22" fill="#0369a1" stroke="#ffffff" stroke-width="3" />
          <text x="126" y="105" text-anchor="middle" fill="#ffffff" font-family="-apple-system,Inter,sans-serif" font-size="25" font-weight="800">1</text>
          <!-- Callout 2: RT0/RT1 Upstream Retimers -->
          <line x1="415" y1="215" x2="555" y2="112" stroke="#0f172a" stroke-width="3.2" />
          <circle cx="415" cy="215" r="7" fill="#0f766e" stroke="#ffffff" stroke-width="2.5" />
          <circle cx="574" cy="98" r="22" fill="#0f766e" stroke="#ffffff" stroke-width="3" />
          <text x="574" y="107" text-anchor="middle" fill="#ffffff" font-family="-apple-system,Inter,sans-serif" font-size="25" font-weight="800">2</text>
          <!-- Callout 3: PCIe 6.0 Switch ASIC -->
          <line x1="478" y1="318" x2="255" y2="478" stroke="#0f172a" stroke-width="3.2" />
          <circle cx="478" cy="318" r="7" fill="#3730a3" stroke="#ffffff" stroke-width="2.5" />
          <circle cx="236" cy="492" r="22" fill="#3730a3" stroke="#ffffff" stroke-width="3" />
          <text x="236" y="501" text-anchor="middle" fill="#ffffff" font-family="-apple-system,Inter,sans-serif" font-size="25" font-weight="800">3</text>
          <!-- Callout 4: RT2/RT3 Downstream Retimers -->
          <line x1="680" y1="378" x2="835" y2="305" stroke="#0f172a" stroke-width="3.2" />
          <circle cx="680" cy="378" r="7" fill="#b45309" stroke="#ffffff" stroke-width="2.5" />
          <circle cx="854" cy="294" r="22" fill="#b45309" stroke="#ffffff" stroke-width="3" />
          <text x="854" y="303" text-anchor="middle" fill="#ffffff" font-family="-apple-system,Inter,sans-serif" font-size="25" font-weight="800">4</text>
          <!-- Callout 5: J2 EDSFF Downstream Bay -->
          <line x1="708" y1="466" x2="838" y2="545" stroke="#0f172a" stroke-width="3.2" />
          <circle cx="708" cy="466" r="7" fill="#0f172a" stroke="#ffffff" stroke-width="2.5" />
          <circle cx="858" cy="558" r="22" fill="#0f172a" stroke="#ffffff" stroke-width="3" />
          <text x="858" y="567" text-anchor="middle" fill="#ffffff" font-family="-apple-system,Inter,sans-serif" font-size="25" font-weight="800">5</text>
        </svg>
      </div>
      <div class="fig-cap">
        <strong>Fig 4.1 — PCIe 6.0 Switch &amp; Retimer Backplane:</strong>
        <strong>&#9312;</strong> J1 Upstream PCIe 6.0 &times;16 Host Link;
        <strong>&#9313;</strong> RT0/RT1 Upstream PAM4 Retimers (64 GT/s Eq.);
        <strong>&#9314;</strong> PCIe 6.0 Switch ASIC (ACS, Shared FC, P2P);
        <strong>&#9315;</strong> RT2/RT3 Downstream Retimers;
        <strong>&#9316;</strong> J2 EDSFF Bay (<code>1&times;4</code> / <code>2&times;2</code>).
      </div>
    </div>

    <div class="fig-box">
      <svg viewBox="0 0 380 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="PCIe 6.0 256-Byte Flit layout and NVMe MRd MWr CplD DMA sequence">
        <defs>
          <marker id="p4-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f172a" />
          </marker>
          <marker id="p4-ind" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#3730a3" />
          </marker>
          <marker id="p4-teal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f766e" />
          </marker>
        </defs>

        <!-- TOP HALF: 256-Byte Flit Layout -->
        <rect x="2" y="2" width="376" height="94" rx="3" fill="#f8fafc" stroke="#0f172a" stroke-width="1" />
        <text x="190" y="15" text-anchor="middle" font-size="8.4" font-weight="800" fill="#0f172a">PCIe 6.0 256-Byte Flit Layout [PCIe 6.0 §4.2.3.3, p. 351]</text>

        <!-- Proportional-ish Flit Blocks (visual widths tuned for readability) -->
        <rect x="8" y="22" width="218" height="32" rx="2" fill="#e0f2fe" stroke="#0369a1" stroke-width="1.2" />
        <text x="117" y="36" text-anchor="middle" font-size="8.4" font-weight="800" fill="#0c4a6e">236 B TLP Payload (92.19%)</text>
        <text x="117" y="48" text-anchor="middle" font-family="Menlo,monospace" font-size="6.9" fill="#0369a1">Bytes 0&ndash;235 · Packed TLPs</text>

        <rect x="228" y="22" width="46" height="32" rx="2" fill="#eef2ff" stroke="#3730a3" stroke-width="1.2" />
        <text x="251" y="36" text-anchor="middle" font-size="7.8" font-weight="800" fill="#312e81">6 B DLP</text>
        <text x="251" y="48" text-anchor="middle" font-family="Menlo,monospace" font-size="6.5" fill="#4338ca">236&ndash;241</text>

        <rect x="276" y="22" width="48" height="32" rx="2" fill="#fef3c7" stroke="#b45309" stroke-width="1.2" />
        <text x="300" y="36" text-anchor="middle" font-size="7.8" font-weight="800" fill="#78350f">8 B CRC</text>
        <text x="300" y="48" text-anchor="middle" font-family="Menlo,monospace" font-size="6.5" fill="#b45309">242&ndash;249</text>

        <rect x="326" y="22" width="46" height="32" rx="2" fill="#ccfbf1" stroke="#0f766e" stroke-width="1.2" />
        <text x="349" y="36" text-anchor="middle" font-size="7.8" font-weight="800" fill="#134e4a">6 B FEC</text>
        <text x="349" y="48" text-anchor="middle" font-family="Menlo,monospace" font-size="6.5" fill="#0f766e">250&ndash;255</text>

        <!-- Coverage Brackets -->
        <path d="M 8 58 L 8 64 L 274 64 L 274 58" fill="none" stroke="#b45309" stroke-width="1" />
        <text x="141" y="73" text-anchor="middle" font-size="6.8" font-weight="700" fill="#78350f">CRC0..7 Protects 242 B (TLP + DLP) [Fig. 4-34]</text>
        <path d="M 8 77 L 8 83 L 372 83 L 372 77" fill="none" stroke="#0f766e" stroke-width="1.1" />
        <text x="190" y="92" text-anchor="middle" font-size="6.8" font-weight="700" fill="#115e59">3-Way Interleaved GF(2^8) FEC (ECC0..2[0:1]) Protects Entire 256 B Flit</text>

        <!-- BOTTOM HALF: NVMe DMA TLP Sequence -->
        <rect x="2" y="102" width="376" height="146" rx="3" fill="#ffffff" stroke="#0f172a" stroke-width="1" />
        <text x="190" y="114" text-anchor="middle" font-size="8.2" font-weight="800" fill="#0f172a">NVMe I/O Transaction Sequence over PCIe DMA TLPs</text>

        <!-- Endpoints -->
        <rect x="10" y="120" width="84" height="22" rx="2.5" fill="#0f172a" />
        <text x="52" y="134" text-anchor="middle" font-size="7.6" font-weight="800" fill="#ffffff">Host RC / DDR5</text>
        <rect x="286" y="120" width="84" height="22" rx="2.5" fill="#3730a3" />
        <text x="328" y="134" text-anchor="middle" font-size="7.6" font-weight="800" fill="#ffffff">NVMe eSSD Ctrl</text>

        <line x1="52" y1="142" x2="52" y2="243" stroke="#94a3b8" stroke-width="1.1" stroke-dasharray="3,2" />
        <line x1="328" y1="142" x2="328" y2="243" stroke="#94a3b8" stroke-width="1.1" stroke-dasharray="3,2" />

        <!-- Step 1: Doorbell MWr -->
        <line x1="54" y1="154" x2="324" y2="154" stroke="#0f172a" stroke-width="1.2" marker-end="url(#p4-arr)" />
        <text x="190" y="150.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="700" fill="#0f172a">1. MWr (Posted, 4B) &rarr; BAR0 SQyTDBL (1000h+)</text>

        <!-- Step 2: SQE Fetch MRd / CplD -->
        <line x1="326" y1="172" x2="56" y2="172" stroke="#3730a3" stroke-width="1.2" marker-end="url(#p4-ind)" />
        <text x="190" y="168.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="700" fill="#3730a3">2a. MRd (Non-Posted, 64B SQE from Host SQ)</text>
        <line x1="54" y1="186" x2="324" y2="186" stroke="#3730a3" stroke-width="1.1" stroke-dasharray="3,1.5" marker-end="url(#p4-ind)" />
        <text x="190" y="182.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.7" fill="#4338ca">2b. CplD (64B SQE returns w/ matching Tag)</text>

        <!-- Step 3: Data DMA -->
        <line x1="326" y1="205" x2="56" y2="205" stroke="#0f766e" stroke-width="1.4" marker-end="url(#p4-teal)" />
        <text x="190" y="201" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="800" fill="#0f766e">3. Write: MRd&rarr;CplD (MRRS, Ext Tags) | Read: MWr (MPS)</text>

        <!-- Step 4: CQE + MSI-X -->
        <line x1="326" y1="224" x2="56" y2="224" stroke="#b45309" stroke-width="1.2" marker-end="url(#p4-arr)" />
        <text x="190" y="220.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="700" fill="#78350f">4a. MWr (16B CQE to Host CQ, flips Phase Tag P)</text>
        <line x1="326" y1="239" x2="56" y2="239" stroke="#0f172a" stroke-width="1.1" stroke-dasharray="2.5,1.5" marker-end="url(#p4-arr)" />
        <text x="190" y="235.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.7" fill="#334155">4b. MWr (4B MSI-X IRQ, or omitted in Busy-Poll)</text>
      </svg>
      <div class="fig-cap">
        <strong>Fig 4.2 — PCIe 6.0 Flit Framing &amp; NVMe DMA Protocol:</strong>
        64 GT/s Flits pack TLPs into <code>236 B</code> with fixed <code>6B DLP + 8B CRC + 6B FEC</code>.
        NVMe controllers are PCIe bus masters initiating all SQE/data/CQE DMA transfers.
      </div>
    </div>
  </div>

  <div class="sec-h">4.3 Host vs. Target PCIe Configuration Trade-Off Matrix <span class="hint">Signaling · Framing · Tags · Ordering · Power</span></div>
  <table class="dense">
    <thead>
      <tr>
        <th style="width:16%;">PCIe Knob</th>
        <th style="width:19%;">Baseline / Legacy</th>
        <th style="width:21%;">Gen6 Enterprise Target</th>
        <th style="width:22%;">Link &amp; Host Effect</th>
        <th style="width:14%;">eSSD Impact</th>
        <th style="width:8%;">Ref.</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">Gen &amp; Framing</td>
        <td>Gen4/5 NRZ (<code>128b/130b</code>)</td>
        <td>Gen6 <code>64 GT/s PAM4</code>, <code>1b/1b</code> 256B Flit</td>
        <td>Doubles raw rate (32 GB/s &times;4); FEC corrects PAM4 BER</td>
        <td>Requires retimers; 20B/256B Flit overhead</td>
        <td class="mono">§1.2 T1-1<br/>§4.2.3.3</td>
      </tr>
      <tr>
        <td class="k">MPS &amp; MRRS</td>
        <td><code>MPS=128B</code>, <code>MRRS=512B</code></td>
        <td><code>MPS=256B/512B</code>, <code>MRRS=2048&ndash;4096B</code></td>
        <td>Larger <code>MPS</code> cuts TLP header %; larger <code>MRRS</code> cuts outstanding tags</td>
        <td>Higher seq read/write efficiency; fewer CplDs</td>
        <td class="mono">§7.5.3.4<br/>p. 958</td>
      </tr>
      <tr>
        <td class="k">Extended Tags</td>
        <td><code>8-bit</code> (256 in-flight <code>MRd</code>)</td>
        <td><code>10-bit</code> (1,024) or <code>14-bit</code> (16,384)</td>
        <td>Covers high Gen6 BDP across switches &amp; deep host RAM RTT</td>
        <td>Eliminates NVMe Write <code>MRd</code> starvation</td>
        <td class="mono">Table 2-11<br/>§7.5.3.4</td>
      </tr>
      <tr>
        <td class="k">Relaxed Ord.</td>
        <td><code>RO=0</code> (Strict producer-consumer)</td>
        <td><code>RO=1</code> on data payload TLPs (CQE stays strict!)</td>
        <td>Allows data <code>MWr</code>/<code>CplD</code> to pass stalled requests in RC/switch</td>
        <td>Boosts mixed R/W BW; CQE strictly ordered last</td>
        <td class="mono">§2.4 / §2.4.3<br/>08h Bit 4</td>
      </tr>
      <tr>
        <td class="k">ASPM / L0p</td>
        <td><code>ASPM L0s</code> / <code>L1.2</code> enabled</td>
        <td>ASPM Disabled (<code>L0</code>); optional <code>L0p</code> width scale</td>
        <td><code>L1.2</code> adds 10s&ndash;100s &mu;s wake penalty; <code>L0p</code> trims idle power in L0</td>
        <td>Zero link-wake tail-latency spikes</td>
        <td class="mono">§4.2.6.5&ndash;7<br/>p. 445</td>
      </tr>
      <tr>
        <td class="k">Port Topology</td>
        <td>Dual-Port <code>2&times;2</code> HA EDSFF</td>
        <td>Single-Port <code>1&times;4</code> (compute) vs <code>2&times;2</code> (HA SAN)</td>
        <td><code>2&times;2</code> halves per-host BW to 16 GB/s (Gen6) for active-active HA</td>
        <td>Pairs with NVMe ANA (<code>Log 0Ch</code>) failover</td>
        <td class="mono">SFF-TA-1002<br/>NVMe §8.1.1</td>
      </tr>
      <tr>
        <td class="k">ACS &amp; P2PDMA</td>
        <td>ACS strict upstream redirect</td>
        <td>Controlled ACS + CMB P2P (GPU&harr;SSD)</td>
        <td>Strict ACS isolates IOMMU groups; P2P bypasses Host RC/DDR5</td>
        <td>Cuts host DRAM BW for AI data ingestion</td>
        <td class="mono">§6.12<br/>§7.7.11</td>
      </tr>
    </tbody>
  </table>

  <div class="sec-h">4.4 Worked Engineering Calculations <span class="hint">Gen4/5/6 Payload Efficiency · Extended Tags BDP</span></div>
  <div class="grid-2">
    <div class="math-box">
      <div class="math-title">Calc 4.1 — PCIe Gen4 vs. Gen5 vs. Gen6 &times;4 Payload BW [PCIe 6.0 Table 1-1; §4.2.3.3]</div>
      Unidirectional effective payload bandwidth for an EDSFF <code>&times;4</code> eSSD (Non-Flit ~24B TLP/DLL overhead vs. Flit 236/256 + 16B TLP hdr):
      <div class="eq-line">Gen4 &times;4 (16 GT/s, 128/130): 8.00&times;(128/130)&times;(256/280) = <strong>7.20 GB/s</strong> (@MPS=256B)</div>
      <div class="eq-line">Gen5 &times;4 (32 GT/s, 128/130): 15.75&times;(256/280) = <strong>14.40 GB/s</strong> | @512B: <strong>15.05 GB/s</strong></div>
      <div class="eq-line">Gen6 &times;4 (64 GT/s, 236/256): 32.00&times;(236/256) = 29.50 GB/s TLP stream</div>
      <div class="eq-line">Gen6 Payload: @MPS=256B: 29.50&times;(256/272) = <strong>27.76 GB/s</strong> | @512B: <strong>28.61 GB/s</strong></div>
      <strong>Takeaway:</strong> Raising <code>MPS</code> from <code>256B</code> to <code>512B</code> unlocks <code>+0.85 GB/s</code> free payload on Gen6 &times;4.
    </div>
    <div class="math-box">
      <div class="math-title">Calc 4.2 — Extended Tags Bandwidth-Delay Product (BDP) [PCIe 6.0 Table 2-11]</div>
      An eSSD pulling NVMe Write payload via <code>MRd&rarr;CplD</code> at <code>BW = 28.0 GB/s</code> across a switch fabric with <code>RTT = 6.0 &mu;s</code> and <code>MRRS = 512 B</code>:
      <div class="eq-line">BDP = 28.0 &times; 10<sup>9</sup> B/s &times; 6.0 &times; 10<sup>-6</sup> s = <strong>168,000 B (168 KB in flight)</strong></div>
      <div class="eq-line">Tags<sub>needed</sub> = &lceil;168,000 / 512&rceil; = <strong>329 outstanding non-posted tags</strong></div>
      <div class="eq-line">8-bit Limit (256 tags): BW<sub>cap</sub> = (256/329)&times;28.0 = <strong>21.8 GB/s (&minus;22% starved!)</strong></div>
      <strong>Fix:</strong> Enabling <strong>10-bit Extended Tags (1,024 tags)</strong>&mdash;or setting <code>MRRS = 2048 B</code> (needs 83 tags)&mdash;fully saturates the Gen6 &times;4 link.
    </div>
  </div>

  <div class="impact-strip">
    <div class="impact-col fw">
      <strong>Firmware Impact</strong>
      Controller Host Front-End (HFE) must size outstanding tag tables for 10b/14b Extended Tags, log AER counts to OCP <code>SMART-14</code>/<code>SMART-53</code>, and honor <code>FLR</code> vs. <code>CC.EN</code> reset state rules.
    </div>
    <div class="impact-col nand">
      <strong>NAND / Media Impact</strong>
      PAM4 SI-induced <code>L0&rarr;Recovery</code> storms or 8-bit tag starvation throttle write-buffer ingress below multi-channel ONFI striping rates, reducing effective NAND parallelism.
    </div>
    <div class="impact-col spec">
      <strong>Normative Spec Pointers</strong>
      <code>PCIe 6.0 Table 1-1; §4.2.3.3 (p. 351); Table 4-6; §7.5.3.4 (p. 958); Table 2-11; §2.6 Table 2-44; §4.2.6&ndash;4.2.7; §6.2; §6.12; §6.33</code>; <code>NVMe PCIe 1.4 §3.3, §3.8.5&ndash;6</code>.
    </div>
  </div>
</section>

<!-- ========================= CHAPTER 5 ========================= -->
<section class="chapter" id="ch-5">
  <header class="ch-header amber">
    <h2 class="ch-title">Ch 5. NVMe 2.4 Protocol, Queues, Descriptors &amp; Placement Models</h2>
    <span class="ch-spec-pill">NVMe 2.4 §2.2&ndash;§4.3 / §5.2 / §8.1 · NVM 1.3 §2.1 / §3.3 / §5.3 · NVMe PCIe 1.4 §3.1</span>
  </header>

  <div class="motivation-box">
    <strong>Why NVMe 2.4 Scales to Millions of IOPS &amp; Media-Aware Placement [NVMe 2.4 §2.2&ndash;§4.2]:</strong>
    NVMe eliminates legacy serialized storage queues via lock-free, memory-mapped Submission/Completion Queue pairs (<code>SQ</code>/<code>CQ</code>), fixed <strong>64-byte SQEs</strong> and <strong>16-byte CQEs</strong>,
    direct scatter-gather DMA (<code>PRP</code>/<code>SGL</code>), and explicit media placement constructs&mdash;led by <strong>Flexible Data Placement (FDP)</strong>&mdash;so host applications separate hot/cold data lifetimes onto erase-aligned NAND Reclaim Units without modifying legacy block semantics.
  </div>

  <div class="sec-h">5.1 NVMe 2.4 Subsystem 4-Layer Architectural Hierarchy <span class="hint">Controller · Queues · Entities · Command Sets</span></div>
  <div class="card">
    <div class="tree">
      <div class="l0"><span class="tag-mini t-proto">NVME</span>NVM Subsystem (PCIe Memory-Based Transport) [NVMe Base 2.4 &amp; NVMe PCIe 1.4]</div>
      <div class="l1"><span class="tag-mini t-fw">CTRL</span>Controller &amp; BAR0 Property Plane (<code>MLBAR</code> Offset 10h [NVMe PCIe 1.4 §3.8.1.10 Fig. 20])</div>
      <div class="l2">Core Properties [NVMe 2.4 Fig. 33&ndash;46]: <code>CAP</code>(<code>0h</code>), <code>VS</code>(<code>8h</code>), <code>CC</code>(<code>14h</code>), <code>CSTS</code>(<code>1Ch</code>), <code>NSSR</code>(<code>20h</code>: write <code>4E564D65h</code>), <code>AQA</code>(<code>24h</code>), <code>ASQ</code>(<code>28h</code>), <code>ACQ</code>(<code>30h</code>)</div>
      <div class="l3">Readiness Modes: <code>CRTO</code> (<code>68h</code>, Fig. 57 p. 73) advertises <code>CRWMT</code> (With Media) vs. <code>CRIMT</code> (Independent of Media, enabled via <code>CC.CRIME</code> Fig. 41 p. 60, §3.5.3&ndash;3.5.4); Controller Data Queue (<code>CDQ</code>, <code>FID 21h</code>, §5.2.5/§8.1.7 p. 608).</div>
      <div class="l1"><span class="tag-mini t-mem">QUE</span>Queues, Doorbells, Arbitration &amp; Controller Buffers</div>
      <div class="l2">Admin QID 0 + I/O SQ/CQ Rings; Doorbell <code>SQyTDBL</code> at <code>1000h + ((2y)*(4&lt;&lt;CAP.DSTRD))</code> [NVMe PCIe 1.4 §3.1.2.1; Base 2.4 Fig. 36]</div>
      <div class="l3">Arbitration [§3.4.4 p. 102]: Mandatory <code>RR</code> (Fig. 80) vs. Optional <code>WRR+Urgent</code> (Fig. 81, <code>FID 01h</code> <code>HPW/MPW/LPW/AB</code> Fig. 467 p. 458, <code>RAB</code> Fig. 338); <code>PRP</code> (§4.3.1) vs. <code>SGL</code> (§4.3.2); <code>CMB</code> (<code>38h&ndash;60h</code>, §8.2.1) &amp; <code>PMR</code> (<code>E00h&ndash;E18h</code>, §8.2.5).</div>
      <div class="l1"><span class="tag-mini t-log">ENT</span>Logical Storage Entities &amp; Placement Plane [NVMe 2.4 §2.3 &amp; §3.2]</div>
      <div class="l2">Domain (§3.2.5) &rarr; Endurance Group (§3.2.3, Log <code>09h</code>) &rarr; <strong>NVM Set + PLM</strong> (<code>DTWIN</code>/<code>NDWIN</code> §8.1.21 p. 678, Logs <code>0Ah/0Bh</code>) <em>OR</em> <strong>FDP</strong> (RG/RUH/RU §3.2.4 Fig. 70) &rarr; Namespace (<code>NSID</code>)</div>
      <div class="l3">FDP Routes writes via <code>CDW12.DTYPE=02h</code> &amp; <code>CDW13.DSPEC=PID (RGID|PHNDL)</code> [Fig. 296&ndash;297 p. 294; §8.1.12 Fig. 730&ndash;732 pp. 645&ndash;646]; multi-path failover uses ANA [§8.1.1 p. 574, Log <code>0Ch</code>].</div>
      <div class="l1"><span class="tag-mini t-spec">CMD</span>I/O Command Sets, T10 Protection, Atomicity &amp; Media Lifecycle</div>
      <div class="l2">CSIs [Fig. 337 p. 338]: <code>00h</code> NVM (<code>Write 01h</code>, <code>Read 02h</code>, <code>Compare 05h</code>, <code>Write Zeroes 08h</code>, <code>DSM/Deallocate 09h</code>, <code>Copy 19h</code> [NVM 1.3 Fig. 22]), <code>01h</code> KV, <code>02h</code> ZNS</div>
      <div class="l3">T10 DIF/DIX [NVM 1.3 §5.3]: Types 1/2/3, <code>PRACT</code>/<code>PRCHK</code> (Fig. 11 p. 21), Guard <code>CRC-16</code>/<code>CRC-32C (1EDC6F41h)</code>/<code>CRC-64</code>, <code>LBSTM</code>; Atomicity: <code>AWUN</code>(<code>527:526</code>)/<code>AWUPF</code>(<code>529:528</code>), Fused [§2.1.4]; <code>Format NVM (SES)</code> &amp; <code>Sanitize (Block/Overwrite/Crypto)</code> [§8.1.27].</div>
    </div>
  </div>

  <div class="sec-h">5.2 64-Byte Common SQE &amp; 16-Byte Common CQE Bitfield Map <span class="hint">NVMe 2.4 Fig. 92&ndash;101 · NVM 1.3 Fig. 71&ndash;72</span></div>
  <div class="fig-box">
    <svg viewBox="0 0 720 274" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="64-Byte NVMe Submission Queue Entry and 16-Byte Completion Queue Entry bitfield map with FDP CDW12 and CDW13">
      <!-- ==================== TOP: 64-BYTE SQE ==================== -->
      <rect x="2" y="2" width="716" height="162" rx="3.5" fill="#f8fafc" stroke="#0f172a" stroke-width="1.1" />
      <rect x="2" y="2" width="716" height="18" rx="3.5" fill="#0f172a" />
      <text x="10" y="14" font-size="8.0" font-weight="800" fill="#ffffff">64-BYTE SUBMISSION QUEUE ENTRY (SQE) — Common Format + Write FDP Overlay</text>
      <text x="710" y="14" text-anchor="end" font-family="Menlo,monospace" font-size="6.9" fill="#fde68a">NVMe 2.4 Fig. 92&ndash;93 (pp. 139&ndash;140) · NVM 1.3 Fig. 71&ndash;72 (p. 54)</text>

      <!-- Bit Ruler -->
      <text x="68" y="30" font-family="Menlo,monospace" font-size="6.7" font-weight="700" fill="#64748b">31</text>
      <text x="230" y="30" font-family="Menlo,monospace" font-size="6.7" font-weight="700" fill="#64748b">24 23</text>
      <text x="394" y="30" font-family="Menlo,monospace" font-size="6.7" font-weight="700" fill="#64748b">16 15</text>
      <text x="556" y="30" font-family="Menlo,monospace" font-size="6.7" font-weight="700" fill="#64748b">8 7</text>
      <text x="702" y="30" font-family="Menlo,monospace" font-size="6.7" font-weight="700" fill="#64748b">0</text>

      <!-- Row 1: CDW0 (Bytes 03:00) -->
      <text x="8" y="46" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#0f172a">CDW0 (03:00)</text>
      <rect x="68" y="34" width="322" height="19" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.9" />
      <text x="229" y="46.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.2" font-weight="700" fill="#0c4a6e">CID [31:16] — Command Identifier (matches CQE)</text>
      <rect x="390" y="34" width="60" height="19" fill="#ccfbf1" stroke="#0f766e" stroke-width="0.9" />
      <text x="420" y="46.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="800" fill="#134e4a">PSDT[15:14]</text>
      <rect x="450" y="34" width="54" height="19" fill="#f1f5f9" stroke="#64748b" stroke-width="0.8" />
      <text x="477" y="46.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.6" fill="#64748b">Rsvd[13:10]</text>
      <rect x="504" y="34" width="52" height="19" fill="#eef2ff" stroke="#3730a3" stroke-width="0.9" />
      <text x="530" y="46.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="700" fill="#312e81">FUSE[9:8]</text>
      <rect x="556" y="34" width="154" height="19" fill="#fef3c7" stroke="#b45309" stroke-width="0.9" />
      <text x="633" y="46.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.0" font-weight="800" fill="#78350f">OPC [7:0] = FN[7:2] | DTD[1:0]</text>

      <!-- Row 2: CDW1-CDW5 -->
      <text x="8" y="69" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#0f172a">CDW1..5</text>
      <rect x="68" y="56" width="160" height="20" fill="#ffffff" stroke="#0f172a" stroke-width="0.8" />
      <text x="148" y="69" text-anchor="middle" font-family="Menlo,monospace" font-size="7.1" font-weight="700" fill="#0f172a">CDW1 (07:04): NSID</text>
      <rect x="228" y="56" width="162" height="20" fill="#f1f5f9" stroke="#64748b" stroke-width="0.8" />
      <text x="309" y="69" text-anchor="middle" font-family="Menlo,monospace" font-size="7.0" fill="#475569">CDW2&ndash;3 (15:08): Rsvd / Cmd Spec</text>
      <rect x="390" y="56" width="320" height="20" fill="#eef2ff" stroke="#3730a3" stroke-width="0.9" />
      <text x="550" y="69" text-anchor="middle" font-family="Menlo,monospace" font-size="7.1" font-weight="700" fill="#312e81">CDW4&ndash;5 (23:16): MPTR (64-bit Metadata Ptr or SGL Seg if PSDT=10b)</text>

      <!-- Row 3: CDW6-CDW9 DPTR -->
      <text x="8" y="92" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#0f766e">DPTR (39:24)</text>
      <rect x="68" y="79" width="322" height="21" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.1" />
      <text x="229" y="88.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#115e59">PRP1 (Bytes 31:24) [PSDT=00b]</text>
      <text x="229" y="97.5" text-anchor="middle" font-size="6.4" fill="#0f766e">First 4K Page Base Addr (+ Offset) OR SGL1 Low 64b</text>
      <rect x="390" y="79" width="320" height="21" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.1" />
      <text x="550" y="88.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#115e59">PRP2 (Bytes 39:32) OR SGL1 High 64b [PSDT=01b/10b]</text>
      <text x="550" y="97.5" text-anchor="middle" font-size="6.4" fill="#0f766e">2nd Page Addr / PRP List Ptr &mdash; OR 16B SGL Data Block / Segment Desc</text>

      <!-- Row 4: CDW10-11 & CDW12 (Write FDP DTYPE) -->
      <text x="8" y="116" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#0f172a">CDW10..12</text>
      <rect x="68" y="103" width="218" height="21" fill="#ffffff" stroke="#0f172a" stroke-width="0.8" />
      <text x="177" y="116" text-anchor="middle" font-family="Menlo,monospace" font-size="7.1" font-weight="700" fill="#0f172a">CDW10&ndash;11 (47:40): SLBA [63:0]</text>
      <rect x="286" y="103" width="118" height="21" fill="#f1f5f9" stroke="#64748b" stroke-width="0.8" />
      <text x="345" y="116" text-anchor="middle" font-family="Menlo,monospace" font-size="6.7" fill="#334155">CDW12: LR/FUA/PRINFO</text>
      <rect x="404" y="103" width="166" height="21" fill="#fef3c7" stroke="#b45309" stroke-width="1.2" />
      <text x="487" y="112.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#78350f">CDW12.DTYPE [23:20] = 02h</text>
      <text x="487" y="121.5" text-anchor="middle" font-size="6.3" fill="#b45309">Data Placement (FDP) [NVM 1.3 Fig. 71]</text>
      <rect x="570" y="103" width="140" height="21" fill="#ffffff" stroke="#0f172a" stroke-width="0.8" />
      <text x="640" y="116" text-anchor="middle" font-family="Menlo,monospace" font-size="7.0" font-weight="700" fill="#0f172a">NLB [15:0] (0&rsquo;s-based)</text>

      <!-- Row 5: CDW13 (Write FDP DSPEC=PID) & CDW14-15 -->
      <text x="8" y="141" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#b45309">CDW13..15</text>
      <rect x="68" y="127" width="322" height="21" fill="#fffbeb" stroke="#b45309" stroke-width="1.2" />
      <text x="229" y="136.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#78350f">CDW13.DSPEC [31:16] = PID (RGID | PHNDL)</text>
      <text x="229" y="145.5" text-anchor="middle" font-size="6.3" fill="#b45309">When CETYPE=0h &amp; DTYPE=02h [NVMe 2.4 Fig. 296&ndash;297; NVM 1.3 Fig. 72]</text>
      <rect x="390" y="127" width="104" height="21" fill="#f1f5f9" stroke="#64748b" stroke-width="0.8" />
      <text x="442" y="140" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" fill="#334155">CDW13: DSM [7:0]</text>
      <rect x="494" y="127" width="216" height="21" fill="#ffffff" stroke="#0f172a" stroke-width="0.8" />
      <text x="602" y="140" text-anchor="middle" font-family="Menlo,monospace" font-size="6.9" fill="#334155">CDW14&ndash;15 (63:56): ILBRT / LBAT / LBATM (PI)</text>

      <!-- Footnote inside SQE box -->
      <text x="10" y="158.5" font-size="6.7" fill="#475569">
        <tspan font-weight="800" fill="#0f172a">PSDT:</tspan> 00b=PRP (Mandatory for PCIe Admin Cmds [§2.2]), 01b=SGL (MPTR Addr), 10b=SGL (MPTR Seg) ·
        <tspan font-weight="800" fill="#0f172a">DTD:</tspan> 00b=None, 01b=H2C, 10b=C2H, 11b=Bi-Dir
      </text>

      <!-- ==================== BOTTOM: 16-BYTE CQE ==================== -->
      <rect x="2" y="170" width="716" height="102" rx="3.5" fill="#f8fafc" stroke="#0f172a" stroke-width="1.1" />
      <rect x="2" y="170" width="716" height="18" rx="3.5" fill="#3730a3" />
      <text x="10" y="182" font-size="8.0" font-weight="800" fill="#ffffff">16-BYTE COMPLETION QUEUE ENTRY (CQE) — Common Layout + Status Breakdown</text>
      <text x="710" y="182" text-anchor="end" font-family="Menlo,monospace" font-size="6.9" fill="#c7d2fe">NVMe 2.4 §4.2.1&ndash;4.2.3, Fig. 97&ndash;101 (pp. 144&ndash;145)</text>

      <!-- DW0..DW1 -->
      <text x="8" y="203" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#0f172a">DW0&ndash;DW1</text>
      <rect x="68" y="191" width="322" height="18" fill="#ffffff" stroke="#64748b" stroke-width="0.8" />
      <text x="229" y="203" text-anchor="middle" font-family="Menlo,monospace" font-size="7.0" fill="#334155">DW0 (Bytes 03:00): Command Specific</text>
      <rect x="390" y="191" width="320" height="18" fill="#f1f5f9" stroke="#64748b" stroke-width="0.8" />
      <text x="550" y="203" text-anchor="middle" font-family="Menlo,monospace" font-size="7.0" fill="#475569">DW1 (Bytes 07:04): Reserved / Command Specific</text>

      <!-- DW2 (Fig. 98) & DW3 (Fig. 99) -->
      <text x="8" y="224" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#0f172a">DW2 / DW3</text>
      <rect x="68" y="212" width="160" height="19" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.9" />
      <text x="148" y="224.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.0" font-weight="700" fill="#0c4a6e">DW2: SQID [31:16]</text>
      <rect x="228" y="212" width="162" height="19" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.9" />
      <text x="309" y="224.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.0" font-weight="700" fill="#0c4a6e">DW2: SQHD [15:00] (SQ Head)</text>

      <rect x="390" y="212" width="174" height="19" fill="#ffe4e6" stroke="#be123c" stroke-width="1" />
      <text x="477" y="224.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.0" font-weight="800" fill="#881337">DW3: STATUS [31:17] (15b)</text>
      <rect x="564" y="212" width="44" height="19" fill="#ccfbf1" stroke="#0f766e" stroke-width="1.2" />
      <text x="586" y="224.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.2" font-weight="800" fill="#134e4a">P [16]</text>
      <rect x="608" y="212" width="102" height="19" fill="#eef2ff" stroke="#3730a3" stroke-width="0.9" />
      <text x="659" y="224.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.0" font-weight="700" fill="#312e81">CID [15:00]</text>

      <!-- Exploded STATUS Field (Fig. 101) -->
      <line x1="390" y1="231" x2="68" y2="242" stroke="#be123c" stroke-width="0.8" stroke-dasharray="2,1.5" />
      <line x1="564" y1="231" x2="548" y2="242" stroke="#be123c" stroke-width="0.8" stroke-dasharray="2,1.5" />
      <text x="8" y="255" font-family="Menlo,monospace" font-size="6.9" font-weight="800" fill="#881337">STATUS Fig101</text>
      <rect x="68" y="242" width="66" height="22" fill="#fff1f2" stroke="#be123c" stroke-width="0.9" />
      <text x="101" y="252" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="800" fill="#881337">DNR [31]</text>
      <text x="101" y="261" text-anchor="middle" font-size="6.0" fill="#475569">Do Not Retry</text>

      <rect x="134" y="242" width="54" height="22" fill="#fff1f2" stroke="#be123c" stroke-width="0.9" />
      <text x="161" y="252" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="800" fill="#881337">M [30]</text>
      <text x="161" y="261" text-anchor="middle" font-size="6.0" fill="#475569">More Log</text>

      <rect x="188" y="242" width="82" height="22" fill="#fff1f2" stroke="#be123c" stroke-width="0.9" />
      <text x="229" y="252" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="800" fill="#881337">CRD [29:28]</text>
      <text x="229" y="261" text-anchor="middle" font-size="6.0" fill="#475569">Cmd Retry Delay</text>

      <rect x="270" y="242" width="114" height="22" fill="#fff1f2" stroke="#be123c" stroke-width="0.9" />
      <text x="327" y="252" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="800" fill="#881337">SCT [27:25]</text>
      <text x="327" y="261" text-anchor="middle" font-size="6.0" fill="#475569">Status Code Type (Fig. 102)</text>

      <rect x="384" y="242" width="164" height="22" fill="#fff1f2" stroke="#be123c" stroke-width="0.9" />
      <text x="466" y="252" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="800" fill="#881337">SC [24:17] (8-bit Status Code)</text>
      <text x="466" y="261" text-anchor="middle" font-size="6.0" fill="#475569">00h=Success · Generic Codes (Fig. 103)</text>

      <rect x="556" y="242" width="154" height="22" rx="2" fill="#f0fdfa" stroke="#0f766e" stroke-width="0.9" />
      <text x="633" y="252" text-anchor="middle" font-size="6.8" font-weight="800" fill="#115e59">Phase Tag P (Bit 16)</text>
      <text x="633" y="261" text-anchor="middle" font-size="6.1" fill="#0f766e">Inverts each CQ wrap; signals new CQE</text>
    </svg>
    <div class="fig-cap">
      <strong>Fig 5.1 — NVMe 2.4 Command &amp; Completion Wire Formats:</strong>
      Every PCIe NVMe command fits in one 64B cacheline (SQE); completions return in 16B (CQE) updating <code>SQHD</code> flow control and flipping Phase Tag <code>P</code>.
    </div>
  </div>

  <div class="sec-h" style="break-before:page;page-break-before:always;margin-top:0;">5.3 Host vs. Target NVMe Configuration Trade-Off Matrix <span class="hint">Descriptors · Placement · Arbitration · Lifecycle</span></div>
  <table class="dense">
    <thead>
      <tr>
        <th style="width:16%;">NVMe Feature</th>
        <th style="width:20%;">Baseline / Default</th>
        <th style="width:22%;">Enterprise / Hyperscale</th>
        <th style="width:24%;">Host &amp; Target Trade-Off</th>
        <th style="width:18%;">Spec Pointer</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">PRP vs. SGL</td>
        <td><code>PRP</code> (<code>PSDT=00b</code>, 4K page-aligned list)</td>
        <td><code>SGL</code> (<code>PSDT=01b/10b</code>) for I/O on HugePages</td>
        <td>PRPs <strong>mandatory</strong> for Admin cmds on PCIe; SGLs allow arbitrary byte lengths &amp; zero extra <code>MRd</code> on large contiguous I/O</td>
        <td class="mono">NVMe 2.4 §2.2, §4.3<br/>Fig. 92, 119&ndash;122</td>
      </tr>
      <tr>
        <td class="k">Metadata &amp; T10 PI</td>
        <td>No PI (<code>4096B</code> LBA) or separate <code>MPTR</code></td>
        <td>Extended LBA (<code>4096+64B</code>) + <code>CRC-32C</code> / <code>CRC-64</code> PI</td>
        <td>Extended LBA delivers inline end-to-end guard/app/ref tag in 1 DMA; <code>PRACT=1</code> offloads strip/insert to SSD ASIC</td>
        <td class="mono">NVM 1.3 §5.3<br/>Fig. 11, 155&ndash;164</td>
      </tr>
      <tr>
        <td class="k">Placement Model</td>
        <td>Standard unhinted LBA (<code>CSI 00h</code>)</td>
        <td><strong>FDP</strong> (<code>DTYPE=02h</code>) vs. <strong>ZNS</strong> (<code>02h</code>) vs. <strong>KV</strong> (<code>01h</code>)</td>
        <td>FDP cuts WAF to ~1.05&times; while keeping random-read block API; ZNS shifts GC to host; KV removes LBA mapping</td>
        <td class="mono">NVMe 2.4 §8.1.12<br/>Fig. 337, 730&ndash;732</td>
      </tr>
      <tr>
        <td class="k">Arbitration</td>
        <td>Round Robin (<code>RR</code>, mandatory)</td>
        <td><code>WRR + Urgent</code> (<code>FID 01h</code>: <code>HPW/MPW/LPW/AB</code>)</td>
        <td>Isolates latency-critical DB logs (Urgent/High) from bulk compaction/GC traffic (Low) across SQs</td>
        <td class="mono">NVMe 2.4 §3.4.4<br/>Fig. 80&ndash;81, 467</td>
      </tr>
      <tr>
        <td class="k">Readiness &amp; CDQ</td>
        <td><code>CRWMT</code> (wait for full FTL media load)</td>
        <td><code>CRIMT</code> (<code>CC.CRIME=1</code>) + <code>CDQ</code> (<code>FID 21h</code>)</td>
        <td><code>CRIMT</code> brings Admin Queue online fast during unclean FTL rebuild so host can pull telemetry/boot logs</td>
        <td class="mono">NVMe 2.4 §3.5.3&ndash;4<br/>Fig. 41, 57, §8.1.7</td>
      </tr>
      <tr>
        <td class="k">Durability &amp; Offload</td>
        <td>Plain <code>Write (01h)</code> + periodic <code>Flush</code></td>
        <td><code>FUA</code>, <code>Write Zeroes (08h)</code>, <code>Deallocate (09h)</code>, <code>Copy (19h)</code></td>
        <td><code>08h</code>/<code>09h</code> unmap LBAs without NAND writes; <code>Copy 19h</code> offloads GC/compaction inside SSD; <code>AWUPF</code> guarantees power-fail atomicity</td>
        <td class="mono">NVM 1.3 Fig. 22<br/>§2.1.4, §3.3.2&ndash;8</td>
      </tr>
    </tbody>
  </table>

  <div class="sec-h">5.4 Worked Engineering Calculations <span class="hint">PRP vs. SGL Descriptor DMA · Audited FDP WAF (Log 22h)</span></div>
  <div class="grid-2">
    <div class="math-box">
      <div class="math-title">Calc 5.1 — 128 KiB I/O: PRP List vs. SGL1 Overhead [NVMe 2.4 §4.3, Fig. 93 &amp; 119]</div>
      Transferring <code>128 KiB</code> with <code>4 KiB</code> memory pages requires <code>128 KiB / 4 KiB = 32 pages</code>:
      <div class="eq-line"><strong>PRP (PSDT=00b):</strong> PRP1 = Page 0; PRP2 &rarr; <strong>PRP List</strong> (31 &times; 8B = <strong>248 B</strong> in RAM)</div>
      <div class="eq-line">&rArr; Controller incurs <strong>+1 extra PCIe MRd/CplD RTT</strong> (~1&ndash;2 &mu;s) before data DMA!</div>
      <div class="eq-line"><strong>SGL (PSDT=01b, 2 MiB HugePage):</strong> Entire 128 KiB fits in <strong>1&times; 16B SGL Data Block</strong> inside SQE <code>SGL1</code> (Bytes <code>39:24</code>) &rArr; <strong>0 extra PCIe descriptor fetches!</strong></div>
      <strong>Takeaway:</strong> Pairing <code>SGL</code> with <code>2 MiB</code> HugePages removes descriptor-walk RTT on every multi-page I/O.
    </div>
    <div class="math-box">
      <div class="math-title">Calc 5.2 — Audited FDP WAF from Log Page 22h [NVMe 2.4 Fig. 300, p. 295]</div>
      FDP Statistics Log Page <code>22h</code> reports 16B counters <code>HBMW</code> (Bytes <code>15:00</code>) and <code>MBMW</code> (Bytes <code>31:16</code>) [NVM 1.3 §4.1.4.6]:
      <div class="eq-line">WAF<sub>FDP</sub> = &Delta;MBMW / &Delta;HBMW (Over 100 TiB Mixed Hot WAL + Cold SSTable Writes)</div>
      <div class="eq-line">Standard LBA NS: &Delta;MBMW = 285 TiB / 100 TiB &rArr; <strong>WAF = 2.85&times;</strong> (185 TiB GC churn)</div>
      <div class="eq-line">FDP (RUH 0 Hot / RUH 1 Cold): 108 TiB / 100 TiB &rArr; <strong>WAF = 1.08&times;</strong></div>
      <strong>Result:</strong> Isolating lifetimes cuts NAND P/E writes by <strong>62%</strong>, delivering <strong>2.64&times; longer SSD lifetime</strong> and lower GC read tail latency.
    </div>
  </div>

  <div class="impact-strip">
    <div class="impact-col fw">
      <strong>Firmware Impact</strong>
      Implements PRP-list walk vs. SGL1 fast-path, <code>WRR+Urgent</code> scheduler, FDP <code>RUH&rarr;RU</code> open-block routing &amp; Log <code>20h&ndash;23h</code> accounting, plus <code>CRIMT</code> fast-admin boot.
    </div>
    <div class="impact-col nand">
      <strong>NAND / Media Impact</strong>
      FDP aligns stream invalidations to erase-block boundaries; <code>Deallocate (09h)</code> frees valid bitmaps before GC; <code>Format NVM (SES)</code> vs. <code>Sanitize (Block/Overwrite/Crypto)</code> govern physical media erasure.
    </div>
    <div class="impact-col spec">
      <strong>Normative Spec Pointers</strong>
      <code>NVMe 2.4 Fig. 33&ndash;64; §4.1&ndash;4.3 (Fig. 92&ndash;122); §3.4.4 (Fig. 80&ndash;81); §5.2.13.1.29&ndash;32 (Logs 20h&ndash;23h, pp. 291&ndash;297); §8.1.27</code>; <code>NVM 1.3 Fig. 22, 71&ndash;72, §2.1.4, §5.3</code>.
    </div>
  </div>
</section>

<!-- ========================= HIERARCHY PLATE H3 ========================= -->
<section class="hierarchy-plate" id="plate-h3">
  <header class="ch-header amber">
    <h2 class="ch-title">Plate H3 · NVMe 2.4 Logical Storage, Placement (FDP/ZNS/KV) &amp; Queue Hierarchy</h2>
    <span class="ch-spec-pill">NVMe 2.4 §2.3 / §3.2 / §3.4 / §8.1.12 / §8.1.21 · CSI 00h (NVM+FDP) · 02h (ZNS) · 01h (KV)</span>
  </header>

  <div class="fig-box">
    <svg viewBox="0 0 720 402" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Nested NVMe 2.4 logical storage hierarchy showing Domain, Endurance Group, NVM Set with PLM, FDP Reclaim Groups and RUHs, ZNS and KV namespaces, plus Queue and Arbitration hierarchy">
      <defs>
        <marker id="h3-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.8" markerHeight="4.8" orient="auto">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f172a" />
        </marker>
        <marker id="h3-amb" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#b45309" />
        </marker>
      </defs>

      <!-- ================= TOP HALF: LOGICAL STORAGE & PLACEMENT ================= -->
      <!-- Outer Container: NVM Subsystem -->
      <rect x="4" y="4" width="712" height="270" rx="4" fill="#f8fafc" stroke="#0f172a" stroke-width="1.3" />
      <rect x="4" y="4" width="712" height="18" rx="4" fill="#0f172a" />
      <text x="12" y="16" font-size="8.0" font-weight="800" fill="#ffffff">NVM SUBSYSTEM [NVMe 2.4 §2.3, Fig. 14&ndash;18] — Controllers, Ports, Shared Media &amp; ANA Groups (Log 0Ch)</text>

      <!-- Domain Container -->
      <rect x="12" y="26" width="696" height="242" rx="3.5" fill="#ffffff" stroke="#475569" stroke-width="1" />
      <text x="20" y="37.5" font-size="7.6" font-weight="800" fill="#334155">DOMAIN [§3.2.5] — Independent Power / Failure / Capacity Isolation Boundary (Divisions)</text>

      <!-- Endurance Group Container -->
      <rect x="20" y="43" width="680" height="219" rx="3" fill="#f8fafc" stroke="#0369a1" stroke-width="1.1" />
      <rect x="20" y="43" width="680" height="17" rx="3" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.9" />
      <text x="28" y="54.5" font-size="7.7" font-weight="800" fill="#0c4a6e">ENDURANCE GROUP (EG) [§3.2.3, Log 09h Fig. 224&ndash;225] — Shared Wear-Leveling &amp; Over-Provisioning Pool</text>

      <!-- PATH A: NVM Set + PLM (Left) -->
      <rect x="28" y="66" width="194" height="189" rx="3" fill="#ffffff" stroke="#0369a1" stroke-width="1.1" />
      <rect x="28" y="66" width="194" height="18" rx="3" fill="#0369a1" />
      <text x="125" y="78" text-anchor="middle" font-size="7.6" font-weight="800" fill="#ffffff">PATH A · NVM Set + PLM</text>

      <rect x="36" y="90" width="178" height="36" rx="2.5" fill="#f0f9ff" stroke="#0369a1" stroke-width="0.9" />
      <text x="125" y="102" text-anchor="middle" font-size="7.4" font-weight="800" fill="#0c4a6e">NVM Set [§3.2.2, Fig. 67&ndash;69]</text>
      <text x="125" y="112" text-anchor="middle" font-size="6.6" fill="#334155">Die/Channel isolation unit</text>
      <text x="125" y="121.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.4" fill="#0369a1">NVM Set List (Fig. 344&ndash;345)</text>

      <line x1="125" y1="126" x2="125" y2="136" stroke="#0f172a" stroke-width="1" marker-end="url(#h3-arr)" />

      <rect x="36" y="138" width="178" height="46" rx="2.5" fill="#eef2ff" stroke="#3730a3" stroke-width="0.9" />
      <text x="125" y="150" text-anchor="middle" font-size="7.4" font-weight="800" fill="#312e81">Predictable Latency Mode (PLM)</text>
      <text x="125" y="160.5" text-anchor="middle" font-size="6.6" fill="#334155">DTWIN (Deterministic: 0 GC/Refresh)</text>
      <text x="125" y="170" text-anchor="middle" font-size="6.6" fill="#334155">NDWIN (Non-Det.: BG Maintenance)</text>
      <text x="125" y="179.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.3" fill="#4338ca">§8.1.21 Fig. 751 · Logs 0Ah/0Bh</text>

      <line x1="125" y1="184" x2="125" y2="194" stroke="#0f172a" stroke-width="1" marker-end="url(#h3-arr)" />

      <rect x="36" y="196" width="178" height="51" rx="2.5" fill="#f8fafc" stroke="#0f172a" stroke-width="1" />
      <text x="125" y="208" text-anchor="middle" font-size="7.4" font-weight="800" fill="#0f172a">Namespaces (NSID · CSI 00h)</text>
      <text x="125" y="218.5" text-anchor="middle" font-size="6.6" fill="#334155">Std LBA Blocks (512B / 4 KiB + PI)</text>
      <text x="125" y="229" text-anchor="middle" font-size="6.5" fill="#475569">Shared / Private NS [§3.2.1 Fig. 65]</text>
      <text x="125" y="239.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.3" fill="#0369a1">ANA State: Optimized/Non-Opt (0Ch)</text>

      <!-- PATH B: FDP Reclaim Groups / RUHs / RUs (Center, Emphasized) -->
      <rect x="230" y="66" width="272" height="189" rx="3" fill="#fffbeb" stroke="#b45309" stroke-width="1.3" />
      <rect x="230" y="66" width="272" height="18" rx="3" fill="#b45309" />
      <text x="366" y="78" text-anchor="middle" font-size="7.6" font-weight="800" fill="#ffffff">PATH B · Flexible Data Placement (FDP) [§3.2.4 / §8.1.12]</text>

      <!-- Host Write PID Injection Pill -->
      <rect x="238" y="89" width="256" height="28" rx="2.5" fill="#ffffff" stroke="#b45309" stroke-width="1" />
      <text x="366" y="100.5" text-anchor="middle" font-size="7.1" font-weight="800" fill="#78350f">Host Write (01h): CDW12.DTYPE=02h · CDW13.DSPEC=PID</text>
      <text x="366" y="111" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#b45309">PID=[RGID|PHNDL] (Fig. 296&ndash;297, p. 294) &rarr; NS Placement Handle</text>

      <line x1="305" y1="117" x2="305" y2="127" stroke="#b45309" stroke-width="1.2" marker-end="url(#h3-amb)" />
      <line x1="427" y1="117" x2="427" y2="127" stroke="#b45309" stroke-width="1.2" marker-end="url(#h3-amb)" />

      <!-- Two RUH Boxes -->
      <rect x="238" y="129" width="124" height="36" rx="2.5" fill="#fef3c7" stroke="#b45309" stroke-width="0.9" />
      <text x="300" y="140.5" text-anchor="middle" font-size="7.2" font-weight="800" fill="#78350f">RUH: Initially Isolated</text>
      <text x="300" y="150.5" text-anchor="middle" font-size="6.4" fill="#334155">Written to clean RU; GC may</text>
      <text x="300" y="159.5" text-anchor="middle" font-size="6.4" fill="#334155">mix later [Fig. 731, p. 646]</text>

      <rect x="370" y="129" width="124" height="36" rx="2.5" fill="#fef3c7" stroke="#b45309" stroke-width="0.9" />
      <text x="432" y="140.5" text-anchor="middle" font-size="7.2" font-weight="800" fill="#78350f">RUH: Persistently Isol.</text>
      <text x="432" y="150.5" text-anchor="middle" font-size="6.4" fill="#334155">Strict lifetime isolation even</text>
      <text x="432" y="159.5" text-anchor="middle" font-size="6.4" fill="#334155">across GC [Fig. 732, p. 646]</text>

      <line x1="300" y1="165" x2="300" y2="175" stroke="#b45309" stroke-width="1.1" marker-end="url(#h3-amb)" />
      <line x1="432" y1="165" x2="432" y2="175" stroke="#b45309" stroke-width="1.1" marker-end="url(#h3-amb)" />

      <!-- Reclaim Groups & Reclaim Units -->
      <rect x="238" y="177" width="256" height="48" rx="2.5" fill="#ffffff" stroke="#0f766e" stroke-width="1.1" />
      <text x="366" y="188.5" text-anchor="middle" font-size="7.4" font-weight="800" fill="#115e59">Reclaim Groups (RG 0..N) &rarr; Reclaim Units (RUs)</text>
      <rect x="246" y="193" width="76" height="25" rx="2" fill="#ccfbf1" stroke="#0f766e" stroke-width="0.8" />
      <text x="284" y="204" text-anchor="middle" font-size="6.7" font-weight="800" fill="#134e4a">RU 0 (Hot WAL)</text>
      <text x="284" y="213.5" text-anchor="middle" font-size="6.0" fill="#0f766e">Erase-Aligned SB</text>
      <rect x="328" y="193" width="76" height="25" rx="2" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.8" />
      <text x="366" y="204" text-anchor="middle" font-size="6.7" font-weight="800" fill="#0c4a6e">RU 1 (Cold Data)</text>
      <text x="366" y="213.5" text-anchor="middle" font-size="6.0" fill="#0369a1">Zero Hot Churn</text>
      <rect x="410" y="193" width="76" height="25" rx="2" fill="#f1f5f9" stroke="#475569" stroke-width="0.8" />
      <text x="448" y="204" text-anchor="middle" font-size="6.7" font-weight="800" fill="#1e293b">RU k (Media)</text>
      <text x="448" y="213.5" text-anchor="middle" font-size="6.0" fill="#475569">Fig. 70 / Fig. 730</text>

      <!-- FDP Audit Logs Strip -->
      <rect x="238" y="229" width="256" height="19" rx="2" fill="#0f172a" />
      <text x="366" y="241" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" font-weight="700" fill="#fde68a">Logs: 20h Cfg · 21h RUH Use · 22h Stats (HBMW/MBMW) · 23h Events</text>

      <!-- PATH C: ZNS & KV (Right) -->
      <rect x="510" y="66" width="182" height="189" rx="3" fill="#ffffff" stroke="#0f766e" stroke-width="1.1" />
      <rect x="510" y="66" width="182" height="18" rx="3" fill="#0f766e" />
      <text x="601" y="78" text-anchor="middle" font-size="7.6" font-weight="800" fill="#ffffff">PATH C · ZNS &amp; KV CSIs</text>

      <rect x="518" y="90" width="166" height="74" rx="2.5" fill="#f0fdfa" stroke="#0f766e" stroke-width="1" />
      <text x="601" y="102" text-anchor="middle" font-size="7.5" font-weight="800" fill="#115e59">Zoned Namespaces (CSI 02h)</text>
      <text x="601" y="113" text-anchor="middle" font-size="6.6" fill="#334155">Exposes sequential append Zones</text>
      <text x="601" y="123" text-anchor="middle" font-family="Menlo,monospace" font-size="6.4" fill="#0f766e">Zone 0 [SLBA .. Write Ptr]</text>
      <text x="601" y="133" text-anchor="middle" font-family="Menlo,monospace" font-size="6.4" fill="#0f766e">Zone N [Explicit Reset/Finish]</text>
      <text x="601" y="145" text-anchor="middle" font-size="6.5" fill="#334155">Host owns GC &amp; zone lifecycle;</text>
      <text x="601" y="155" text-anchor="middle" font-size="6.5" fill="#334155">shrinks SSD DRAM &amp; OP (~0% GC)</text>

      <rect x="518" y="172" width="166" height="75" rx="2.5" fill="#f5f3ff" stroke="#6d28d9" stroke-width="1" />
      <text x="601" y="184" text-anchor="middle" font-size="7.5" font-weight="800" fill="#4c1d95">Key Value Store (CSI 01h)</text>
      <text x="601" y="195.5" text-anchor="middle" font-size="6.6" fill="#334155">Variable-length Key &rarr; Value objects</text>
      <text x="601" y="206" text-anchor="middle" font-family="Menlo,monospace" font-size="6.4" fill="#6d28d9">Store / Retrieve / Exist / Delete</text>
      <text x="601" y="217.5" text-anchor="middle" font-size="6.5" fill="#334155">Eliminates LBA block translation</text>
      <text x="601" y="227.5" text-anchor="middle" font-size="6.5" fill="#334155">layer inside host DB / object store</text>
      <text x="601" y="239" text-anchor="middle" font-family="Menlo,monospace" font-size="6.3" fill="#6d28d9">[NVMe 2.4 Fig. 5 &amp; Fig. 337, p. 338]</text>

      <!-- ================= BOTTOM HALF: QUEUE, ARBITRATION & DMA ================= -->
      <rect x="4" y="280" width="712" height="118" rx="4" fill="#f8fafc" stroke="#0f172a" stroke-width="1.2" />
      <rect x="4" y="280" width="712" height="17" rx="4" fill="#3730a3" />
      <text x="12" y="291.5" font-size="7.8" font-weight="800" fill="#ffffff">QUEUE, ARBITRATION &amp; DMA DESCRIPTOR HIERARCHY [NVMe 2.4 §3.4.4, §4.1&ndash;4.3 · NVMe PCIe 1.4 §3.1]</text>

      <!-- Box 1: Queue Topology -->
      <rect x="12" y="303" width="224" height="88" rx="3" fill="#ffffff" stroke="#0369a1" stroke-width="1" />
      <text x="124" y="315" text-anchor="middle" font-size="7.5" font-weight="800" fill="#0c4a6e">1. Admin &amp; I/O Queue Rings</text>
      <text x="18" y="327" font-size="6.8" fill="#1e293b"><tspan font-weight="800">Admin QID 0:</tspan> ASQ/ACQ (BAR0 28h/30h),</text>
      <text x="18" y="337" font-size="6.7" fill="#334155">PRPs mandatory on PCIe [§2.2, §4.1.1].</text>
      <text x="18" y="349" font-size="6.8" fill="#1e293b"><tspan font-weight="800">I/O QID 1..65,535:</tspan> Up to 64K entries/Q.</text>
      <text x="18" y="359" font-size="6.7" fill="#334155">• <tspan font-weight="700">1:1 SQ:CQ</tspan> — Lock-free per-core affinity.</text>
      <text x="18" y="369" font-size="6.7" fill="#334155">• <tspan font-weight="700">N:1 SQ&rarr;CQ</tspan> — Priority SQs share 1 CQ.</text>
      <text x="18" y="382" font-family="Menlo,monospace" font-size="6.4" fill="#0369a1">CDQ (FID 21h): Ctrl&rarr;Host async data ring</text>

      <!-- Box 2: Arbitration -->
      <rect x="244" y="303" width="232" height="88" rx="3" fill="#eef2ff" stroke="#3730a3" stroke-width="1" />
      <text x="360" y="315" text-anchor="middle" font-size="7.5" font-weight="800" fill="#312e81">2. Command Arbitration [§3.4.4, p. 102]</text>
      <text x="250" y="327" font-size="6.8" fill="#1e293b"><tspan font-weight="800">Round Robin (Fig. 80):</tspan> Equal burst (AB) all SQs.</text>
      <text x="250" y="339" font-size="6.8" fill="#1e293b"><tspan font-weight="800">WRR + Urgent (Fig. 81, FID 01h):</tspan></text>
      <rect x="252" y="344" width="216" height="17" rx="2" fill="#ffffff" stroke="#4338ca" stroke-width="0.8" />
      <text x="360" y="355" text-anchor="middle" font-family="Menlo,monospace" font-size="6.5" font-weight="800" fill="#312e81">Admin &gt; Urgent &gt; High(HPW) &gt; Med(MPW) &gt; Low(LPW)</text>
      <text x="250" y="372" font-size="6.6" fill="#334155">Burst size tuned to Identify Ctrl <tspan font-family="Menlo,monospace" font-weight="700">RAB</tspan> [Fig. 338];</text>
      <text x="250" y="382" font-size="6.6" fill="#334155">weights configured in CDW11 [Fig. 467, p. 458].</text>

      <!-- Box 3: Descriptors & Doorbells -->
      <rect x="484" y="303" width="224" height="88" rx="3" fill="#f0fdfa" stroke="#0f766e" stroke-width="1" />
      <text x="596" y="315" text-anchor="middle" font-size="7.5" font-weight="800" fill="#115e59">3. DMA Pointers &amp; BAR0 Doorbells</text>
      <text x="490" y="327" font-size="6.8" fill="#1e293b"><tspan font-weight="800">PRP (PSDT=00b):</tspan> 4K-aligned page ptrs/lists;</text>
      <text x="490" y="337" font-size="6.7" fill="#334155">simple HW walk, extra MRd if &gt;2 pages.</text>
      <text x="490" y="349" font-size="6.8" fill="#1e293b"><tspan font-weight="800">SGL (PSDT=01b/10b):</tspan> Byte-granular blocks</text>
      <text x="490" y="359" font-size="6.7" fill="#334155">(Data/Bit Bucket/Seg, Fig. 119&ndash;122; <tspan font-family="Menlo,monospace">SGLS</tspan>).</text>
      <text x="490" y="372" font-family="Menlo,monospace" font-size="6.5" font-weight="700" fill="#0f766e">SQyTDBL = 1000h + 2y*(4&lt;&lt;DSTRD)</text>
      <text x="490" y="382" font-size="6.5" fill="#334155">Shadow DB (Opcode 7Ch) offloads VF MMIO.</text>
    </svg>
  </div>

  <div class="sec-h">NVMe 2.4 Logical Entity, Placement &amp; Queue Reference Table <span class="hint">Scope · Primary Control · Normative Spec</span></div>
  <table class="dense">
    <thead>
      <tr>
        <th style="width:18%;">Hierarchy Tier</th>
        <th style="width:14%;">Scope / Unit</th>
        <th style="width:26%;">Key Control Mechanism &amp; Semantics</th>
        <th style="width:22%;">Operational / NAND Benefit</th>
        <th style="width:20%;">Verified Spec Pointer</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">Domain &amp; EG</td>
        <td>Power / Wear Pool</td>
        <td>Domain isolates failure/power; Endurance Group tracks shared wear &amp; spare pool (Log <code>09h</code>)</td>
        <td>Prevents one tenant&rsquo;s heavy writes from exhausting another&rsquo;s endurance</td>
        <td class="mono">NVMe 2.4 §3.2.3, §3.2.5<br/>Fig. 224&ndash;225</td>
      </tr>
      <tr>
        <td class="k">NVM Set + PLM</td>
        <td>Die / Channel Set</td>
        <td>Switches NVM Set between <code>DTWIN</code> (deterministic read) &amp; <code>NDWIN</code> (BG GC/refresh)</td>
        <td>Caps read p99.99 jitter in multi-drive RAID / read-replica arrays</td>
        <td class="mono">NVMe 2.4 §3.2.2, §8.1.21<br/>Fig. 751; Logs 0Ah/0Bh</td>
      </tr>
      <tr>
        <td class="k">FDP (RG/RUH/RU)</td>
        <td>Erase-Aligned RU</td>
        <td>Write <code>DTYPE=02h</code> + <code>PID(RGID|PHNDL)</code> steers hot/cold streams to Initially or Persistently Isolated RUs</td>
        <td>Drops mixed-workload WAF from ~3.0&times; to ~1.05&times;; audited by Log <code>22h</code></td>
        <td class="mono">NVMe 2.4 §3.2.4, §8.1.12<br/>Fig. 70, 293&ndash;303, 730&ndash;732</td>
      </tr>
      <tr>
        <td class="k">ZNS &amp; KV CSIs</td>
        <td>Zone / Object</td>
        <td><code>CSI 02h</code> ZNS enforces sequential zone append; <code>CSI 01h</code> KV indexes variable keys directly</td>
        <td>ZNS removes device GC &amp; cuts L2P DRAM; KV eliminates host block FS</td>
        <td class="mono">NVMe 2.4 Fig. 5, Fig. 337<br/>(p. 338)</td>
      </tr>
      <tr>
        <td class="k">Queues &amp; Arb.</td>
        <td>64K Q &times; 64K Depth</td>
        <td>Admin QID 0 + I/O SQ/CQ pairs; <code>RR</code> or <code>WRR+Urgent</code> (<code>FID 01h</code> <code>HPW/MPW/LPW/AB</code>)</td>
        <td>Lock-free per-core IOPS scaling with strict QoS priority classes</td>
        <td class="mono">NVMe 2.4 §3.4.4, Fig. 80&ndash;81<br/>FID 01h Fig. 467 (p. 458)</td>
      </tr>
      <tr>
        <td class="k">Reset &amp; Format</td>
        <td>NS / Ctrl / Subsys</td>
        <td><code>CC.EN 1&rarr;0</code> (CLR) keeps Admin Q/PMR/CMBMSC; <code>FLR</code> resets Admin Q/PMR; <code>NSSR</code> resets all; <code>Sanitize</code> erases media</td>
        <td>Granular fault recovery without tearing down peer controllers or links</td>
        <td class="mono">NVMe 2.4 §3.7, §5.2.11<br/>§5.2.26&ndash;27, §8.1.27</td>
      </tr>
    </tbody>
  </table>

  <div class="card tint-amber" style="margin-top:3.5pt;margin-bottom:0;">
    <strong>Media-Placement Selection Rule [NVMe 2.4 §8.1.12 &amp; §8.1.21]:</strong>
    Use <strong>FDP (<code>CSI 00h, DTYPE=02h</code>)</strong> for general hyperscale databases/caches wanting ~1.05&times; WAF with zero random-read API breakage;
    use <strong>PLM (<code>DTWIN/NDWIN</code>)</strong> when distributed storage can schedule maintenance windows across replicas;
    use <strong>ZNS (<code>CSI 02h</code>)</strong> only when host software owns end-to-end log-structured compaction and zone lifecycle.
  </div>
</section>
`;
}
