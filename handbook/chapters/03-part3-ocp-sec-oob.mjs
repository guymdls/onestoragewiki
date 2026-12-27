/**
 * Part III — Governance, Security & Out-of-Band Management
 *  - Part III Big-Picture Domain Banner
 *  - Ch 6: OCP Datacenter NVMe SSD v2.8 / v2.7 — Governance, Telemetry & PLP
 *  - Ch 7: Security (TCG Opal / AES-XTS / SPDM / IDE) & Out-of-Band Management (NVMe-MI 2.2)
 *  - Standalone Hierarchy Plate H4: Security Trust Chain, Erasure Ladder & OOB / Telemetry Hierarchy
 */

export function render(assets = {}) {
  const pmicPlpSrc = assets.pmicPlp || '';
  const ssdBoardSrc = assets.ssdBoard || '';

  return /* html */ `
<!-- =========================================================================
     PART III — GOVERNANCE, SECURITY & OUT-OF-BAND MANAGEMENT
     ========================================================================= -->
<section class="chapter" id="ch6-ocp-dssd">
  <div class="part-banner amber">
    <div class="part-eyebrow">Part III · Governance, Security &amp; Out-of-Band Management</div>
    <h1 class="part-title">Enterprise Fleet Control, Cryptographic Trust &amp; Sideband Observability</h1>
    <p class="part-desc">
      Raw PCIe NVMe I/O queues deliver throughput, but hyperscale production fleets require three orthogonal control planes wrapped around the datapath: uniform health/fault observability (<strong>OCP DSSD v2.8</strong>), multi-tier silicon-to-media cryptography (<strong>TCG Opal 2.30 / SPDM 1.4 / PCIe 6.0 IDE / TDISP / KPIO</strong>), and OS-independent sideband management (<strong>NVMe-MI 2.2</strong>).
    </p>
  </div>

  <!-- 3-Pillar Domain Classification -->
  <div class="grid-3">
    <div class="card tint-amber">
      <h3><span class="tag-mini t-spec">Pillar 1</span> Datacenter Governance &amp; Telemetry</h3>
      <p><strong>OCP DSSD v2.8 / v2.7</strong> enforces fleet predictability across multi-vendor eSSDs: standardized Extended SMART (<code>C0h</code>), panic/watchdog triage (<code>C1h</code>, <code>CRASH-5 &lt;2 s</code>), 4-area Telemetry (<code>07h/08h/C9h</code>), Latency Monitor (<code>C3h/CAh</code>), Event Injection (<code>FID C0h</code>), true-energy PLP (<code>PLP-1..9</code>), and hitless live FW updates (<code>CA 011b &le; 1 s</code>).</p>
    </div>
    <div class="card tint-violet">
      <h3><span class="tag-mini t-proto">Pillar 2</span> Cryptographic Security &amp; Sanitization</h3>
      <p><strong>TCG Opal 2.30 · AES-256-XTS / KPIO · SPDM 1.4 / DICE · PCIe IDE / TDISP</strong> establish defense-in-depth across boot (HW RoT &amp; anti-rollback SVN), wire &amp; VF isolation (SPDM attestation, IDE AES-GCM, TDISP config lock), access policy (TPer/Locking SP + NVMe Lockdown <code>24h</code>), and zero-wear Cryptographic Erase.</p>
    </div>
    <div class="card tint-teal">
      <h3><span class="tag-mini t-hw">Pillar 3</span> Out-of-Band Management</h3>
      <p><strong>NVMe-MI 2.2 over MCTP / 2-Wire SMBus·I3C / PCIe VDM</strong> grants the server BMC CPU- and OS-independent visibility into drive thermals, health polls (<code>Op 01h/02h</code>), FRU/VPD EEPROM (<code>Op 05h/06h</code>), async fault alerts (<code>AEM</code>), and tunneled Admin recovery/Lockdown—even if the host OS hangs.</p>
    </div>
  </div>

  <!-- =======================================================================
       CHAPTER 6 — OCP DATACENTER NVME SSD v2.8 / v2.7
       ======================================================================= -->
  <div class="ch-header amber">
    <h2 class="ch-title">Ch 6. OCP Datacenter NVMe SSD v2.8 / v2.7 — Governance, Telemetry &amp; PLP</h2>
    <span class="ch-spec-pill">OCP DSSD v2.8 / v2.7 · Log C0h–CBh · FID C0h–CCh</span>
  </div>

  <div class="motivation-box">
    <strong>Why OCP DSSD Exists Beyond Base NVMe 2.4:</strong> Base NVMe defines generic SMART (<code>02h</code>) and vendor-defined telemetry, leaving hyperscale failure modes—silent capacitor degradation, unattributed p99.99 latency spikes, indefinite FW hangs, inconsistent crash dumps, and disruptive FW resets—underspecified. <strong>OCP DSSD v2.8</strong> closes those gaps with fixed-offset health telemetry (<code>C0h</code>), deterministic <code>&lt; 2 s</code> watchdog recovery (<code>C1h</code> / <code>CRASH-5</code>), active latency bucketing (<code>C3h</code> / <code>CAh</code>), standardized fault injection (<code>FID C0h</code>), true hold-up energy testing (<code>PLP-6</code>), and <code>&le; 1 s</code> hitless FW activation (<code>CA 011b</code>).
  </div>

  <!-- 6.1 Four-Layer Hierarchy Tree -->
  <div class="sec-h">
    <span>6.1 OCP DSSD v2.8 / v2.7 Four-Layer Governance &amp; Observability Hierarchy</span>
    <span class="hint">OCP v2.8 §4.6, §4.8–4.11, §4.15, §7, §9.2</span>
  </div>

  <div class="card">
    <div class="tree">
      <div class="l0"><span class="tag-mini t-spec">OCP v2.8</span> 6.1A — Extended SMART, Crash Watchdog &amp; Multi-Area Telemetry Engine</div>
      <div class="l1"><span class="tag-mini t-log">Log C0h/C1h</span> Extended SMART &amp; Error Recovery / Watchdog Subsystem</div>
      <div class="l2"><strong>Extended SMART (<code>Log C0h</code>, 512 B, §4.8.6 p.31):</strong> <code>SMART-1..53</code> (ver <code>0007h</code>, GUID <code>AFD514C9...</code>) &mdash; Physical Media W/R (<code>1–2</code>), Bad User/Sys/Die Blocks (<code>3/4/52</code>), XOR/UECC/Soft-ECC/E2E (<code>5–8</code>), Refresh &amp; Erase Min/Max (<code>10–11</code>), Thermal Throttle (<code>12</code>), PCIe Corr/Uncorr (<code>14</code>, <code>53</code> <em>v2.8</em>), % Free Blocks (<code>17</code>), Cap Health (<code>19</code>), Unaligned I/O (<code>21</code>), Anti-Rollback SVN (<code>22</code>), PLP Starts (<code>24</code>).</div>
      <div class="l2"><strong>Error Recovery (<code>Log C1h</code>, 512 B, §4.8.7 p.41) &amp; Watchdog (§7.4):</strong> <code>EREC-1..17</code> (ver <code>0004h</code>) dictates Reset Wait/Action (<code>EREC-1/2</code>), Recovery Action 1/2 (<code>EREC-3/14</code>), Error ID + 4-deep history (<code>EREC-4/17</code>). <code>CRASH-1..3</code> govern safe failed-state reads &amp; Admin log access; <code>CRASH-5</code> mandates WDT hang recovery <strong>&lt; 2 s</strong>; <code>CRASH-6</code> (<em>v2.8</em>) forbids altered Identify data on assert.</div>
      <div class="l1"><span class="tag-mini t-fw">Telemetry</span> Multi-Area Telemetry Engine, Context Attribution &amp; Boot Debug</div>
      <div class="l2"><strong>Data Areas 1–4 (§4.9.7 <code>TEL-5..28</code>, §4.9.17.1 <code>TELDF-1..77</code>):</strong> Standard NVMe <code>Log 07h</code> (Host) / <code>08h</code> (Ctrl) structured with OCP Major <code>0004h</code>/Minor <code>0001h</code> header + v2.8 human-readable vendor IDs (<code>TELDF-69..77</code>). <strong>Area 1</strong> = periodic (Profile 0 = <code>32,768 B</code>, Last Block <code>040h</code>, I/O impact <strong>&lt; 1 ms typ / &lt; 5 ms max</strong>); <strong>Area 2</strong> = latency-impacting debug; <strong>Area 3/4</strong> = optional VU (Area 4 requires <code>LPA.DA4S=1b</code> &amp; Host Behavior <code>ETDAS=1b</code>).</div>
      <div class="l2"><strong>Profiles, Strings &amp; Admin History:</strong> <code>FID C8h</code> (§4.15.17 p.197, Saved, Subsys) selects Telemetry Profile <code>TPS</code> (v2.8 adds <code>TDFHRSF</code>/<code>TDFHRSFV</code>/Profile Disable). <code>Log C9h</code> (§4.8.15 p.85) supplies self-describing Telemetry Strings (<code>SLPS</code>). <code>Log CBh</code> (§4.8.17, <em>new v2.8</em>, <code>FID CCh</code>, 4 KiB default) logs Admin Command History (<code>ADML-1..8</code>, <code>ACLD-1..9</code>).</div>
      <div class="l3"><strong>Context Statistic Descriptors (§4.9.12.1–2 <code>STAT-CSD-1..4</code>):</strong> <code>6Dh</code> Namespace ID (<code>CTX-NS</code>), <code>6Eh</code> Controller ID (<code>CTX-CTLR</code>), <code>6Fh</code> Queue ID (<code>CTX-QUEUE</code>), <strong><code>71h</code> FDP Context</strong> (<code>CTX-FDP</code>, <em>new v2.8</em>).</div>
      <div class="l3"><strong>Boot Sequence Debug Class <code>05h</code> (§4.9.15.2.6 <code>EVC-BS-1..5</code>):</strong> Event IDs <code>0000h</code> Main FW Boot Complete, <code>0001h</code> FTL Load from NVM Complete, <code>0002h</code> FTL Rebuild Started, <code>0003h</code> FTL Rebuild Complete.</div>
    </div>
  </div>

  <div class="card">
    <div class="tree">
      <div class="l0"><span class="tag-mini t-spec">OCP v2.8</span> 6.1B — Latency Monitor, Fault Injection, Power/PLP, Thermal, UBER &amp; Live FW</div>
      <div class="l1"><span class="tag-mini t-log">Log C3h/CAh</span> Latency Monitor &amp; Automated Spike Telemetry Capture</div>
      <div class="l2"><strong><code>FID C5h</code> Config (§4.15.11 p.190, 4 KiB <code>LMDS-1..12</code>):</strong> Active Thresholds <code>A &lt; B &lt; C &lt; D</code> (<code>LMLOG-11</code>), Active Bucket Timer, Min Window, Debug Log Trigger Enable, Discard (<code>00h/01h/02h</code>), v2.8 <code>LMDS-12</code> Extended Config.</div>
      <div class="l2"><strong><code>Log C3h</code> (4 KiB, §4.8.8–9 pp.54–55) &amp; <code>Log CAh</code> (§4.8.16):</strong> Tracks Active Buckets 0–3 R/W/Dealloc (<code>95:32</code>), Stamps (<code>191:96</code>), Measured Latencies (<code>215:192</code>), Static Lifetime Buckets (<code>303:272</code>), and Debug Trigger Metadata (<code>447:436..463:462</code>, ptr <code>CAh</code>). Exceeding trigger freezes <code>Log CAh</code> (Telemetry format if <code>LMDPHRE=1b</code> or <code>LMDFHRE=1b</code>, ignoring Telemetry Profiles per <code>LMDLOG-5</code>).</div>
      <div class="l1"><span class="tag-mini t-fw">FID C0h</span> Standardized Error / Event Injection Validation Harness (§4.15.3)</div>
      <div class="l2">32-B <code>ERRIE-1..4</code> entries, Recovery Types <code>EVTREC-1..4</code> (<code>1</code>=AEN/CFS+<code>C1h</code>, <code>2</code>=1-shot, <code>3</code>=continuous until zero-inject+reset, <code>4</code>=exit-cond) &amp; v2.8 Notification Types <code>EVTNOT-1..4</code> (<code>0</code>=None, <code>1</code>=Err AEN, <code>2</code>=CFS/WDT+AEN, <code>3</code>=SMART AEN).</div>
      <div class="l3">Key <code>EVTDEF</code> codes: <code>0001h</code> CPU Hang, <code>0002h</code> NAND Hang, <code>0003h</code> PLP Defect, <code>0004h</code> FW Assert, <code>0005h–0008h</code> DRAM/NAND/SRAM Corrupt, <code>000Ah</code> No Spares, <code>000Dh</code> Crit GC, <code>000Eh/001Eh</code> Latency Spike(s), <code>0013h/0015h</code> Thermal/Crit Temp, <code>001Ah/001Bh</code> PCIe Corr/Uncorr; <em>v2.8 new</em>: <code>0023h</code> Retire Blocks, <code>0024h</code> Abort FW Commit, <code>0026h</code> Link Retrain, <code>0027h/0028h</code> Secure Boot Fail Commit/Load, <code>0029h</code> Ctrl Telemetry Avail.</div>
      <div class="l1"><span class="tag-mini t-hw">Power/PLP</span> Power Loss Protection, Thermal Throttling, UBER &amp; Hitless FW Update</div>
      <div class="l2"><strong>PLP (<code>PLP-1..9</code> §7.8, <code>FID C2h</code> §4.15.5, <code>FID C6h</code> §4.15.13):</strong> Protects all acked data+meta (<code>PLP-1</code>), zero I/O impact (<code>PLP-2</code>), power-on + periodic true-energy test for <code>SMART-19</code> (<code>PLP-3/4/6</code>, 15-min default <code>PLP-7</code>, <code>FID C6h</code>). Failure policy via <code>FID C2h</code> <code>SROWTM-13</code>: <code>01b</code>=ROM (default), <code>10b</code>=WTM on PLP fail / ROM at EOL, <code>11b</code>=Normal on PLP fail / ROM at EOL.</div>
      <div class="l2"><strong>Power/Thermal, UBER &amp; Live FW:</strong> <code>FID C7h</code> DSSD Power State in Watts (§4.15.15 p.195); NVMe <code>FID 23h</code> <strong>prohibited</strong> (<code>NVMe-OPT-21</code> §4.6 p.18 &mdash; use <code>FID 24h/25h</code>). Thermal (§9.2 <code>TTHROTTLE-1..14</code>): poll &ge;1/s, throttle at <strong>77&deg;C</strong> (<code>WCTEMP 015Eh</code>), exit &lt;<strong>75&deg;C</strong> (<em>v2.8</em>), shutdown at <strong>85&deg;C</strong> (<code>CCTEMP 0166h</code>). <code>UBER-1</code> (§7.1): <strong>&lt; 1 sector / 10<sup>18</sup> bits</strong> (&lt; 10<sup>17</sup> physical per JESD218B). Live FW Commit Action <strong><code>011b</code> &le; 1 s</strong> (<code>FWUP-3/7/30</code>, <code>MTFA &le; Ah</code>), preserving Opal/Queues/Features/MI/PCIe (<code>FWUP-11</code>); reset activation &le; 5 s (<code>FWUP-26</code>).</div>
    </div>
  </div>

  <!-- 6.2 Visuals: Observability Loop SVG (1.32fr) + PMIC/PLP Hardware Plate (1fr) -->
  <div class="sec-h">
    <span>6.2 OCP Observability &amp; Fault-Triage Closed Loop + PLP Hold-Up Hardware</span>
    <span class="hint">Control / Triage Datapath &amp; Physical Capacitor Bank</span>
  </div>

  <div class="grid-2-uneven">
    <div class="fig-box">
      <svg viewBox="0 0 540 242" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="OCP Observability and Fault-Triage Closed Loop">
        <defs>
          <marker id="arr6-dark" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#0f172a"/>
          </marker>
          <marker id="arr6-amber" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#b45309"/>
          </marker>
          <marker id="arr6-teal" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#0f766e"/>
          </marker>
        </defs>

        <!-- Outer subtle frame -->
        <rect x="2" y="2" width="536" height="238" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
        <text x="12" y="16" font-family="-apple-system,Inter,sans-serif" font-size="8.5" font-weight="800" fill="#0f172a">OCP DSSD v2.8 OBSERVABILITY, FAULT INJECTION &amp; AUTOMATED TRIAGE LOOP</text>

        <!-- Stage 1: Host / Validation Tool -->
        <rect x="12" y="26" width="122" height="142" rx="5" fill="#f0f9ff" stroke="#0369a1" stroke-width="1.3"/>
        <rect x="12" y="26" width="122" height="18" rx="5" fill="#0369a1"/>
        <text x="73" y="38" text-anchor="middle" font-family="Menlo,monospace" font-size="7.5" font-weight="800" fill="#ffffff">1. HOST / FLEET TOOL</text>
        <text x="19" y="57" font-family="-apple-system,sans-serif" font-size="7.3" font-weight="700" fill="#0c4a6e">Set Features (Policy)</text>
        <rect x="18" y="62" width="110" height="19" rx="3" fill="#ffffff" stroke="#7dd3fc" stroke-width="0.9"/>
        <text x="23" y="74" font-family="Menlo,monospace" font-size="6.8" fill="#0f172a">FID C0h: Event Inject</text>
        <rect x="18" y="84" width="110" height="19" rx="3" fill="#ffffff" stroke="#7dd3fc" stroke-width="0.9"/>
        <text x="23" y="96" font-family="Menlo,monospace" font-size="6.8" fill="#0f172a">FID C5h: Lat Buckets</text>
        <rect x="18" y="106" width="110" height="19" rx="3" fill="#ffffff" stroke="#7dd3fc" stroke-width="0.9"/>
        <text x="23" y="118" font-family="Menlo,monospace" font-size="6.8" fill="#0f172a">FID C8h: Tel Profile</text>
        <rect x="18" y="128" width="110" height="19" rx="3" fill="#ffffff" stroke="#7dd3fc" stroke-width="0.9"/>
        <text x="23" y="140" font-family="Menlo,monospace" font-size="6.8" fill="#0f172a">FID C2h/C6h/C7h: PLP/W</text>
        <text x="73" y="160" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="6.7" fill="#475569">Arm AEN + Live FW CA 011b</text>

        <!-- Stage 2: Controller ASIC / FW Runtime -->
        <rect x="156" y="26" width="188" height="142" rx="5" fill="#fffbeb" stroke="#b45309" stroke-width="1.3"/>
        <rect x="156" y="26" width="188" height="18" rx="5" fill="#b45309"/>
        <text x="250" y="38" text-anchor="middle" font-family="Menlo,monospace" font-size="7.5" font-weight="800" fill="#ffffff">2. CONTROLLER ASIC &amp; FW ENGINE</text>

        <rect x="163" y="50" width="84" height="34" rx="3" fill="#ffffff" stroke="#f59e0b" stroke-width="1"/>
        <text x="205" y="61" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.2" font-weight="800" fill="#78350f">Watchdog (CRASH-5)</text>
        <text x="205" y="71" text-anchor="middle" font-family="Menlo,monospace" font-size="6.6" fill="#0f172a">&lt; 2 s Hang Detect</text>
        <text x="205" y="80" text-anchor="middle" font-family="Menlo,monospace" font-size="6.3" fill="#64748b">AEN / CSTS.CFS</text>

        <rect x="253" y="50" width="84" height="34" rx="3" fill="#ffffff" stroke="#f59e0b" stroke-width="1"/>
        <text x="295" y="61" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.2" font-weight="800" fill="#78350f">Latency Monitor</text>
        <text x="295" y="71" text-anchor="middle" font-family="Menlo,monospace" font-size="6.6" fill="#0f172a">Active B0–B3 (A..D)</text>
        <text x="295" y="80" text-anchor="middle" font-family="Menlo,monospace" font-size="6.3" fill="#64748b">Auto-Freeze CAh</text>

        <rect x="163" y="89" width="84" height="34" rx="3" fill="#ffffff" stroke="#f59e0b" stroke-width="1"/>
        <text x="205" y="100" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.2" font-weight="800" fill="#78350f">PLP &amp; Thermal Mon</text>
        <text x="205" y="110" text-anchor="middle" font-family="Menlo,monospace" font-size="6.6" fill="#0f172a">PLP-6 (15m) SMART-19</text>
        <text x="205" y="119" text-anchor="middle" font-family="Menlo,monospace" font-size="6.3" fill="#64748b">77°C/75°C/85°C</text>

        <rect x="253" y="89" width="84" height="34" rx="3" fill="#ffffff" stroke="#f59e0b" stroke-width="1"/>
        <text x="295" y="100" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.2" font-weight="800" fill="#78350f">Telemetry Ring</text>
        <text x="295" y="110" text-anchor="middle" font-family="Menlo,monospace" font-size="6.6" fill="#0f172a">Area 1 (&lt;1ms) .. 4</text>
        <text x="295" y="119" text-anchor="middle" font-family="Menlo,monospace" font-size="6.3" fill="#64748b">Boot 05h + Ctx 6D–71h</text>

        <rect x="163" y="128" width="174" height="33" rx="3" fill="#fef3c7" stroke="#b45309" stroke-width="0.9" stroke-dasharray="3,2"/>
        <text x="250" y="140" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7" font-weight="800" fill="#78350f">Fault Injection Interceptor (EVTDEF-2..43)</text>
        <text x="250" y="152" text-anchor="middle" font-family="Menlo,monospace" font-size="6.4" fill="#334155">CPU/NAND Hang · PLP · DRAM · GC · SecBoot</text>

        <!-- Stage 3: OCP Log Surface -->
        <rect x="366" y="26" width="162" height="142" rx="5" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.3"/>
        <rect x="366" y="26" width="162" height="18" rx="5" fill="#0f766e"/>
        <text x="447" y="38" text-anchor="middle" font-family="Menlo,monospace" font-size="7.5" font-weight="800" fill="#ffffff">3. OCP LOG PAGE SURFACE</text>

        <rect x="373" y="50" width="148" height="20" rx="3" fill="#ffffff" stroke="#5eead4" stroke-width="0.9"/>
        <text x="378" y="63" font-family="Menlo,monospace" font-size="6.8" fill="#0f172a">C0h: Ext SMART (512B)</text>
        <rect x="373" y="73" width="148" height="20" rx="3" fill="#ffffff" stroke="#5eead4" stroke-width="0.9"/>
        <text x="378" y="86" font-family="Menlo,monospace" font-size="6.8" fill="#0f172a">C1h: Error Recovery (512B)</text>
        <rect x="373" y="96" width="148" height="20" rx="3" fill="#ffffff" stroke="#5eead4" stroke-width="0.9"/>
        <text x="378" y="109" font-family="Menlo,monospace" font-size="6.8" fill="#0f172a">C3h / CAh: Lat &amp; Debug Tel</text>
        <rect x="373" y="119" width="148" height="20" rx="3" fill="#ffffff" stroke="#5eead4" stroke-width="0.9"/>
        <text x="378" y="132" font-family="Menlo,monospace" font-size="6.8" fill="#0f172a">07h / 08h / C9h: Areas 1–4</text>
        <rect x="373" y="142" width="148" height="20" rx="3" fill="#ffffff" stroke="#5eead4" stroke-width="0.9"/>
        <text x="378" y="155" font-family="Menlo,monospace" font-size="6.8" fill="#0f172a">CBh: Admin Cmd Hist (v2.8)</text>

        <!-- Stage 4: Fleet Analytics & Remediation (Bottom feedback bar) -->
        <rect x="12" y="184" width="516" height="46" rx="5" fill="#f8fafc" stroke="#0f172a" stroke-width="1.2"/>
        <rect x="12" y="184" width="118" height="46" rx="4" fill="#0f172a"/>
        <text x="71" y="203" text-anchor="middle" font-family="Menlo,monospace" font-size="7.4" font-weight="800" fill="#ffffff">4. FLEET ANALYTICS</text>
        <text x="71" y="216" text-anchor="middle" font-family="Menlo,monospace" font-size="6.6" fill="#94a3b8">&amp; REMEDIATION</text>

        <text x="140" y="198" font-family="-apple-system,sans-serif" font-size="7.2" font-weight="700" fill="#0f172a">Automated Triage &amp; Closed-Loop Fleet Action:</text>
        <text x="140" y="210" font-family="-apple-system,sans-serif" font-size="6.45" fill="#334155">&bull; WAF/UBER/SMART-19 trending &rarr; preemptive drain before ROM/EOL &nbsp;&bull; C3h/CAh latency &rarr; tune FDP/GC</text>
        <text x="140" y="222" font-family="-apple-system,sans-serif" font-size="6.45" fill="#334155">&bull; C1h EREC-2/3 reset ladder (Ctrl Reset &rarr; NSSR &rarr; FLR &rarr; PERST# &rarr; RMA) &nbsp;&bull; Hitless CA 011b rollout</text>

        <!-- Arrows -->
        <line x1="134" y1="95" x2="154" y2="95" stroke="#b45309" stroke-width="1.6" marker-end="url(#arr6-amber)"/>
        <line x1="344" y1="95" x2="364" y2="95" stroke="#0f766e" stroke-width="1.6" marker-end="url(#arr6-teal)"/>
        <!-- Stage 3 down to Stage 4 -->
        <path d="M 447 168 L 447 182" fill="none" stroke="#0f172a" stroke-width="1.5" marker-end="url(#arr6-dark)"/>
        <!-- Stage 4 back up to Stage 1 -->
        <path d="M 71 184 L 71 170" fill="none" stroke="#0f172a" stroke-width="1.5" marker-end="url(#arr6-dark)"/>
      </svg>
      <div class="fig-cap">
        <strong>Fig 6.1 — OCP DSSD v2.8 Closed-Loop Observability &amp; Fault Triage:</strong> Fleet controllers arm fault injection (<code>FID C0h</code>), latency buckets (<code>FID C5h</code>), and telemetry profiles (<code>FID C8h</code>); controller FW monitors hangs (<code>&lt;2 s</code>), PLP energy, and latency excursions, publishing uniform logs (<code>C0h/C1h/C3h/CAh/07h/08h/CBh</code>) that drive automated remediation.
      </div>
    </div>

    <div class="fig-box">
      ${pmicPlpSrc ? `<img src="${pmicPlpSrc}" alt="PMIC and Polymer Tantalum PLP Capacitor Hold-Up Bank" style="max-height: 145pt;"/>` : ''}
      <div class="fig-cap">
        <strong>Fig 6.2 — Enterprise PMIC &amp; Tantalum PLP Hold-Up Bank:</strong> Five polymer-tantalum storage capacitors feed a copper busbar paired with a multi-rail PMIC and shielded buck-boost inductors. On 12 V supply droop, the PMIC isolates the host rail, boosts/regulates capacitor energy to sustain DRAM + NAND flush (<code>PLP-1</code>), and runs zero-impact periodic capacitance/ESR checks (<code>PLP-2..7</code>, 15 min default via <code>FID C6h</code>) reporting true energy margin in <code>SMART-19</code>.
      </div>
    </div>
  </div>

  <!-- 6.3 Packed Reference Tables -->
  <div class="sec-h">
    <span>6.3 OCP DSSD v2.8 Log Pages (C0h–CBh) &amp; Extended SMART (C0h) Reference</span>
    <span class="hint">Verified Byte Offsets &amp; Requirement IDs · OCP v2.8 §4.8.4–4.8.17</span>
  </div>

  <div class="grid-2">
    <div class="avoid-break">
      <table class="dense">
        <thead>
          <tr>
            <th>Log ID</th>
            <th>Scope</th>
            <th>Log Page Name &amp; Size (OCP v2.8 / v2.7)</th>
            <th>Section (v2.8 / v2.7)</th>
          </tr>
        </thead>
        <tbody>
          <tr><td class="k">C0h</td><td>Ctrl</td><td><strong>SMART / Health Extended</strong> (<code>512 B</code>; adds <code>SMART-53</code> v2.8)</td><td class="mono">§4.8.6 (p.31/28)</td></tr>
          <tr><td class="k">C1h</td><td>Subsys</td><td><strong>Error Recovery</strong> (<code>512 B</code>; ver <code>0004h</code>, <code>EREC-1..17</code>)</td><td class="mono">§4.8.7 (p.41/39)</td></tr>
          <tr><td class="k">C2h</td><td>—</td><td><em>Obsolete</em></td><td class="mono">—</td></tr>
          <tr><td class="k">C3h</td><td>Ctrl</td><td><strong>Latency Monitor</strong> (<code>4,096 B</code>, <code>LMLOG-13</code>; v2.8 adds <code>LMDPHRE</code>)</td><td class="mono">§4.8.8–9 (p.54/46)</td></tr>
          <tr><td class="k">C4h</td><td>Subsys</td><td><strong>Device Capabilities</strong> (<code>4,096 B</code>)</td><td class="mono">§4.8.10 (p.69/61)</td></tr>
          <tr><td class="k">C5h</td><td>Subsys</td><td><strong>Unsupported Requirements</strong> (<code>4,096 B</code>, <code>URLP-6</code>)</td><td class="mono">§4.8.12 (p.77/66)</td></tr>
          <tr><td class="k">C6h</td><td>Subsys</td><td><strong>Hardware Component</strong> (Var, <code>HWCLOG-4</code> 47:32; desc @64)</td><td class="mono">§4.8.13 (p.78/67)</td></tr>
          <tr><td class="k">C7h</td><td>Subsys</td><td><strong>TCG Configuration</strong> (<code>512 B</code>; <code>TCGL-21</code> ver <code>0003h</code> v2.8)</td><td class="mono">§4.8.14 (p.81/70)</td></tr>
          <tr><td class="k">C8h</td><td>—</td><td><em>Reserved for future use</em></td><td class="mono">—</td></tr>
          <tr><td class="k">C9h</td><td>Subsys</td><td><strong>Telemetry String</strong> (Var, <code>SLPS</code> Dwords 39:32; tbl @432)</td><td class="mono">§4.8.15 (p.85/74)</td></tr>
          <tr><td class="k">CAh</td><td>Subsys</td><td><strong>Latency Monitor Debug Telemetry</strong> (Var; NVMe Tel fmt if <code>LMDPHRE</code>/<code>LMDFHRE</code>=1b)</td><td class="mono">§4.8.16 (v2.7 §4.8.8)</td></tr>
          <tr><td class="k">CBh</td><td>Subsys</td><td><strong>Admin Cmd History</strong> (<em>New v2.8</em>; Var, default <code>400h</code> DW = 4 KiB; <code>FID CCh</code>)</td><td class="mono">§4.8.17 (New v2.8)</td></tr>
        </tbody>
      </table>
    </div>

    <div class="avoid-break">
      <table class="dense">
        <thead>
          <tr>
            <th>Req ID</th>
            <th>Bytes</th>
            <th>Sz</th>
            <th>Extended SMART <code>C0h</code> Field (512 B, Ver <code>0007h</code>)</th>
          </tr>
        </thead>
        <tbody>
          <tr><td class="k">SMART-1/2</td><td class="mono">15:0 / 31:16</td><td>16B</td><td><strong>Physical Media Units Written / Read</strong> (user+sys; WAF numerator)</td></tr>
          <tr><td class="k">SMART-3/4</td><td class="mono">39:32 / 47:40</td><td>8B</td><td><strong>Bad User / Sys NAND Blocks</strong> (Norm % [factory <code>64h</code>] + Raw retired)</td></tr>
          <tr><td class="k">SMART-5/6</td><td class="mono">55:48 / 63:56</td><td>8B</td><td><strong>XOR Recovery Count</strong> / <strong>Uncorrectable Read Error (UECC)</strong></td></tr>
          <tr><td class="k">SMART-7/8</td><td class="mono">71:64 / 79:72</td><td>8B</td><td><strong>Soft ECC Count</strong> / <strong>E2E Correction</strong> (<code>79:76</code> Corr, <code>75:72</code> Det)</td></tr>
          <tr><td class="k">SMART-9/10</td><td class="mono">80 / 87:81</td><td>1/7B</td><td><strong>System Data % Used</strong> (<code>64h</code>=100%) / <strong>Refresh Counts</strong></td></tr>
          <tr><td class="k">SMART-11/12</td><td class="mono">95:88 / 97:96</td><td>8/2B</td><td><strong>Erase Counts</strong> (Min <code>95:92</code>, Max <code>91:88</code>) / <strong>Thermal Throttle</strong> (Stat/Cnt)</td></tr>
          <tr><td class="k">SMART-14/15</td><td class="mono">111:104 / 115:112</td><td>8/4B</td><td><strong>PCIe Correctable Err</strong> (<code>CC.EN=1b</code>) / <strong>Incomplete Shutdowns</strong></td></tr>
          <tr><td class="k">SMART-17/19</td><td class="mono">120 / 129:128</td><td>1/2B</td><td><strong>% Free Blocks</strong> (<code>A/(A+B)</code>) / <strong>Capacitor Health</strong> (holdup margin %)</td></tr>
          <tr><td class="k">SMART-21/22</td><td class="mono">143:136 / 151:144</td><td>8B</td><td><strong>Unaligned I/O</strong> (non-IU writes) / <strong>Security Version Number</strong> (anti-rollback)</td></tr>
          <tr><td class="k">SMART-23/24</td><td class="mono">159:152 / 175:160</td><td>8/16B</td><td><strong>Total NUSE</strong> / <strong>PLP Start Count</strong> (voltage drops; excl. health checks)</td></tr>
          <tr><td class="k">SMART-25</td><td class="mono">191:176</td><td>16B</td><td><strong>Endurance Estimate</strong> (bytes assuming WA = 1)</td></tr>
          <tr><td class="k">SMART-52/53</td><td class="mono">365:358 / 373:366</td><td>8B</td><td><strong>Dies In Use Bad Blocks</strong> / <strong>PCIe Uncorrectable Err</strong> (<em>New v2.8</em>)</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- 6.4 Host vs Target Configuration & Validation Matrix -->
  <div class="sec-h">
    <span>6.4 Host vs. Target Configuration &amp; Validation Matrix</span>
    <span class="hint">Fleet Policy Knobs vs. Controller Firmware Behavior</span>
  </div>

  <table class="dense">
    <thead>
      <tr>
        <th style="width:17%;">Governance Mechanism</th>
        <th style="width:24%;">Host / Fleet Policy Options</th>
        <th style="width:31%;">Target Controller / FW Behavior</th>
        <th style="width:28%;">Operational Trade-Off &amp; Triage Hook</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">PLP Failure Mode<br/><span class="mono">FID C2h (SROWTM-13)</span></td>
        <td><code>01b</code> = ROM (factory default)<br/><code>10b</code> = WTM on PLP fail / ROM at EOL<br/><code>11b</code> = Normal on PLP fail / ROM at EOL</td>
        <td>On <code>PLP-6</code> cap margin fail: <code>01b</code> blocks writes immediately; <code>10b</code> bypasses volatile DRAM write cache (sync NAND commit); <code>11b</code> keeps caching at user risk.</td>
        <td><code>01b</code> guarantees zero silent data loss; <code>10b</code> keeps app writes alive at severe write-latency penalty while host drains replica. Track <code>SMART-19</code> &amp; <code>FID C6h</code>.</td>
      </tr>
      <tr>
        <td class="k">Watchdog &amp; Panic<br/><span class="mono">CRASH-5, Log C1h</span></td>
        <td>Monitor Error Reporting AEN &amp; <code>CSTS.CFS</code>; follow <code>EREC-1</code> wait &amp; <code>EREC-2</code> reset bitmask automatically.</td>
        <td>HW/FW WDT trips in <strong>&lt; 2 s</strong> (<code>CRASH-5</code>), logs panic ID + 4 prior IDs (<code>EREC-4/17</code>), keeps Admin logs readable (<code>CRASH-2</code>) &amp; Identify intact (<code>CRASH-6</code>).</td>
        <td>Eliminates 30 s+ OS I/O hang blackouts; <code>EREC-3</code> tells orchestrator cleanly whether reset recovers drive (<code>0</code>) or RMA replacement (<code>4</code>) is mandatory.</td>
      </tr>
      <tr>
        <td class="k">Firmware Activation<br/><span class="mono">FWUP-3/7/11/26/30</span></td>
        <td><strong>Hitless Live Commit (<code>CA 011b</code>)</strong> vs. Reset-Based Commit (<code>CA 001b/010b</code> via CLR).</td>
        <td><code>011b</code> swaps FW image in RAM in <strong>&le; 1 s</strong> (<code>MTFA &le; Ah</code>) on empty/AER-only Admin Q while preserving Opal locks, I/O queues, Features, PCIe &amp; MI state (<code>FWUP-11</code>).</td>
        <td>Zero VM/DB downtime for fleet security patching. Aborted <code>011b</code> or reset-required commits complete within <strong>&le; 5 s</strong> of CLR start (<code>FWUP-26</code>).</td>
      </tr>
      <tr>
        <td class="k">Latency Monitor<br/><span class="mono">FID C5h, Log C3h/CAh</span></td>
        <td>Program Active thresholds <code>A &lt; B &lt; C &lt; D</code> + Debug Trigger Enable; poll <code>C3h</code> &amp; dump <code>CAh</code> on excursion.</td>
        <td>Maintains R/W/Dealloc Active (windowed) &amp; Static (lifetime) histograms + timestamps; latches <code>LMDATA-29..32</code> &amp; freezes <code>CAh</code> debug dump on spike.</td>
        <td>Isolates transient NAND Read-Retry / GC write stalls in production without enabling heavy Area 2/3 debug overhead continuously.</td>
      </tr>
      <tr>
        <td class="k">Event Injection<br/><span class="mono">FID C0h (EVTDEF)</span></td>
        <td>Qual harness injects 32-B <code>ERRIE</code> faults across Recovery (<code>1–4</code>) &amp; v2.8 Notification (<code>0–3</code>) classes.</td>
        <td>Deterministically emulates hangs (<code>0001h/0002h</code>), PLP defect (<code>0003h</code>), DRAM/NAND corrupt (<code>0005h–0008h</code>), retired blocks (<code>0023h</code>), Secure Boot fail (<code>0027h/0028h</code>).</td>
        <td>Verifies host Linux/BMC error handlers &amp; <code>C1h</code> recovery scripts pre-deployment without physically destroying drives or inducing real crashes.</td>
      </tr>
      <tr>
        <td class="k">Power &amp; Thermal<br/><span class="mono">FID C7h, §9.2</span></td>
        <td>Set Watt cap via <strong><code>FID C7h</code></strong> (<code>SDSSDPS-14</code>); use <code>FID 24h/25h</code> for power threshold/measure (<strong><code>FID 23h</code> prohibited</strong>!).</td>
        <td>Samples temp &ge; 1/s (<code>TTHROTTLE-1</code>); throttles at <strong>77&deg;C</strong> (<code>015Eh</code>), releases &lt; <strong>75&deg;C</strong> (hysteresis), critical shutdown at <strong>85&deg;C</strong> (<code>0166h</code>).</td>
        <td>Prevents chassis thermal runaway &amp; oscillation; track <code>SMART-12</code> throttle count/status alongside <code>Log C4h</code> power-state capabilities.</td>
      </tr>
    </tbody>
  </table>

  <!-- 6.5 Fault Injection (FID C0h) & Error Recovery / Boot Telemetry Quick Reference -->
  <div class="sec-h">
    <span>6.5 Fault Injection (<code>FID C0h</code> <code>EVTDEF</code>), Error Recovery (<code>C1h</code>) &amp; Boot Debug Reference</span>
    <span class="hint">OCP v2.8 §4.8.7, §4.9.12/15, §4.15.3</span>
  </div>

  <div class="grid-2-uneven" style="margin-bottom:5pt;">
    <div class="avoid-break">
      <table class="dense" style="margin:0; font-size:6.95pt; line-height:1.2;">
        <thead>
          <tr>
            <th>Code (Req ID)</th>
            <th>Injected Fault (<code>FID C0h</code>, 32-B <code>ERRIE</code>)</th>
            <th>Rec / Notif</th>
          </tr>
        </thead>
        <tbody>
          <tr><td class="k">0001h / 0002h</td><td>CPU/Ctrl Hang (<code>EVTDEF-2</code>) / NAND Hang (<code>EVTDEF-3</code>)</td><td class="mono">1 / 2 (CFS)</td></tr>
          <tr><td class="k">0003h / 0004h</td><td>PLP Defect (<code>EVTDEF-4</code>, Rec 3/Notif 3) / Logical FW Err (<code>-5</code>)</td><td class="mono">3/3 · 1/2</td></tr>
          <tr><td class="k">0005h–0008h</td><td>DRAM Crit/Non-Crit (<code>-6/7</code>), NAND (<code>-8</code>), SRAM Corrupt (<code>-9</code>)</td><td class="mono">1(3) / 1</td></tr>
          <tr><td class="k">000Ah / 000Dh</td><td>No NAND Spares (<code>-11</code>, Notif 3) / Critical GC (<code>-14</code>, Notif 0)</td><td class="mono">3 / 3 · 0</td></tr>
          <tr><td class="k">000Eh / 001Eh</td><td>Single Latency Spike (<code>-15</code>, Rec 2) / Random Spikes (<code>-31</code>, Rec 3)</td><td class="mono">2·3 / 0</td></tr>
          <tr><td class="k">0013h / 0015h</td><td>Thermal Throttle (<code>-20</code>) / Critical Temperature Event (<code>-22</code>)</td><td class="mono">4 / 3</td></tr>
          <tr><td class="k">0016h / 001A–Bh</td><td>NAND Die Offline (<code>-23</code>) / PCIe Corr &amp; Uncorr Errs (<code>-27/28</code>)</td><td class="mono">3 / 0</td></tr>
          <tr><td class="k">0020h / 0021h</td><td>Supply Voltage Drop (<code>-33</code>, Rec 2) / Avail Spare Thresh (<code>-34</code>)</td><td class="mono">2·3 / 3</td></tr>
          <tr><td class="k">0023h–0029h</td><td><em>New v2.8:</em> Retire Blks (<code>23h</code>), Abort FW (<code>24h</code>), Link Retrain (<code>26h</code>), SecBoot Fail Commit/Load (<code>27h/28h</code>), Ctrl Tel Avail (<code>29h</code>)</td><td class="mono">2–4 / 0</td></tr>
        </tbody>
      </table>
    </div>

    <div class="avoid-break">
      <table class="dense" style="margin:0; font-size:6.95pt; line-height:1.2;">
        <thead>
          <tr>
            <th>Structure</th>
            <th>Byte / ID</th>
            <th>Field &amp; Recovery Semantics</th>
          </tr>
        </thead>
        <tbody>
          <tr><td class="k">C1h EREC-1/2</td><td class="mono">1:0 / 2</td><td>Reset Wait (ms) / Action bits <code>0..5</code>: Ctrl Rst, NSSR, FLR, PERST#, Power Cycle, Hot Rst</td></tr>
          <tr><td class="k">C1h EREC-3</td><td class="mono">3</td><td>Action 1 bits <code>0..6</code>: <code>0</code> None, <code>1</code> Format, <code>2</code> VS Cmd, <code>3</code> Phys Anal, <code>4</code> Replace, <code>5</code> Sanitize, <code>6</code> Data Loss</td></tr>
          <tr><td class="k">C1h EREC-4/17</td><td class="mono">11:4 / 63:32</td><td>Error ID (<code>0..01h</code> = PLP flush fail) &amp; 4 Prev IDs (<code>N-1..N-4</code>); <code>EREC-16</code> (<code>31</code>) Assert Cnt</td></tr>
          <tr><td class="k">EVTREC / NOT</td><td class="mono">§4.15.3.2–3</td><td>Rec <code>1</code>=AEN/CFS, <code>2</code>=1-shot, <code>3</code>=persist+rst, <code>4</code>=exit; Notif (<em>v2.8</em>) <code>0</code>=None, <code>1</code>=Err, <code>2</code>=CFS, <code>3</code>=SMART</td></tr>
          <tr><td class="k">Boot Class 05h</td><td class="mono">§4.9.15.2.6</td><td><code>0000h</code> Main FW Boot, <code>0001h</code> FTL Load, <code>0002h</code> FTL Rebuild Start, <code>0003h</code> Complete</td></tr>
          <tr><td class="k">Context Desc</td><td class="mono">§4.9.12.2</td><td><code>6Dh</code> NSID, <code>6Eh</code> Ctrl ID, <code>6Fh</code> Queue ID, <strong><code>71h</code> FDP Context</strong> (<em>New v2.8</em>)</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- 6.6 Two Worked Calculation Boxes -->
  <div class="grid-2">
    <div class="math-box">
      <div class="math-title">Worked Calc 6.1 — PLP Hold-Up Capacitor Energy &amp; SMART-19 Flush Margin</div>
      <p><strong>Given:</strong> 5&times; polymer tantalum array (derated total <i>C</i> = 4.0 mF), boost rail <i>V</i><sub>init</sub> = 30 V, buck cutoff <i>V</i><sub>min</sub> = 5 V, regulator efficiency &eta; = 0.85. Dirty DRAM cache + L2P delta journal = 128 MiB, emergency pSLC NAND flush BW = 3,200 MiB/s, detect/commit overhead = 5 ms, flush power <i>P</i><sub>flush</sub> = 18 W.</p>
      <div class="eq-line">E_usable = 0.5 &times; C &times; (V_init&sup2; &minus; V_min&sup2;) &times; &eta; = 0.5 &times; 0.004 &times; (900 &minus; 25) &times; 0.85 = <strong>1.4875 J</strong></div>
      <div class="eq-line">t_flush  = (128 MiB / 3,200 MiB/s) + 5 ms = 40 ms + 5 ms = <strong>45 ms (0.045 s)</strong></div>
      <div class="eq-line">E_req    = P_flush &times; t_flush = 18 W &times; 0.045 s = <strong>0.81 J</strong> &nbsp;&rArr;&nbsp; Margin = 1.4875 / 0.81 = <strong>1.84&times; (+84%)</strong></div>
      <p><strong>Aging Check (<code>PLP-6</code> / <code>SMART-19</code>):</strong> If elevated 70&deg;C fleet operation degrades capacitance by 45% (<i>C</i>&prime; = 2.2 mF), <i>E</i>&prime;<sub>usable</sub> = 0.818 J &approx; <i>E</i><sub>req</sub> (zero safety margin!). Because <code>PLP-6</code> measures <em>true energy margin</em> every 15 min (<code>FID C6h</code>)&mdash;not mere open/short checks&mdash;FW detects decay early and triggers <code>FID C2h</code> (<code>01b</code> ROM or <code>10b</code> WTM) before power-loss corruption occurs.</p>
    </div>

    <div class="math-box">
      <div class="math-title">Worked Calc 6.2 — Latency Monitor Bucket Triage &amp; Watchdog / Live-FW SLA Math</div>
      <p><strong>Bucket Setup (<code>FID C5h</code>, <code>A &lt; B &lt; C &lt; D</code>):</strong> Set <i>A</i> = 5 ms, <i>B</i> = 20 ms, <i>C</i> = 50 ms, <i>D</i> = 100 ms (Active Buckets: <code>B0 &lt;5 ms</code>, <code>B1 5–20 ms</code>, <code>B2 20–50 ms</code>, <code>B3 &ge;50 ms</code>; Debug Trigger armed at <code>D = 100 ms</code>).</p>
      <div class="eq-line">Read shift &rarr; B1 (5–20 ms) + SMART-7/5 &uarr; &rArr; NAND Read-Retry Vth / Soft-LDPC / Prog-Suspend</div>
      <div class="eq-line">Write shift &rarr; B2 (20–50 ms) + SMART-17 &darr; &rArr; Critical GC / pSLC Folding Stall</div>
      <div class="eq-line">Any I/O &ge; D (100 ms) &rArr; Latch LMDATA-29..32 (C3h 451:450..463:462) &amp; Freeze Log CAh</div>
      <p><strong>Governance SLA Budget (vs. 30,000 ms Host I/O Timeout):</strong></p>
      <div class="eq-line">Area 1 Telemetry (&lt;1 ms typ / &lt;5 ms max, stays in B0) &ll; Live FW CA 011b (&le;1,000 ms, FWUP-7)</div>
      <div class="eq-line">Watchdog Detect (&lt;2,000 ms, CRASH-5) + Reset FW/CLR (&le;5,000 ms, FWUP-26) = <strong>&lt; 7 s (&lt;24% of 30 s)</strong></div>
    </div>
  </div>

  <!-- 6.6 Impact Strip -->
  <div class="impact-strip">
    <div class="impact-col fw">
      <span class="impact-head">Firmware Impact</span>
      Area 1 telemetry must execute lock-free (&lt;1 ms typ); CA <code>011b</code> requires shadow-bank DRAM image swap + full state preservation (<code>FWUP-11</code>); WDT ISR must flush <code>C1h</code> deterministically under 2 s; <code>PLP-2</code> schedules cap discharge probes between NAND bursts with zero tail-latency jitter.
    </div>
    <div class="impact-col nand">
      <span class="impact-head">NAND Media Impact</span>
      <code>SMART-1/3/5/7/10/17/52</code> expose true physical WAF, ECC escalation, retention refresh, and die-level bad-block growth; PLP reserves high-speed pSLC/SLC flush blocks to bound <i>t</i><sub>flush</sub> across EOL media; <code>UBER-1 &lt; 10<sup>&minus;18</sup></code> drives LDPC + RAIN XOR parity provisioning.
    </div>
    <div class="impact-col spec">
      <span class="impact-head">Spec Pointers (Verified)</span>
      <strong>OCP DSSD v2.8:</strong> §4.6 p.18 (<code>NVMe-OPT-18..21</code>), §4.8.4 p.29 (<code>C0h–CBh</code>), §4.8.6 p.31 (<code>C0h</code>), §4.8.7 p.41 (<code>C1h</code>), §4.8.8–17 pp.54–85 (<code>C3h–CBh</code>), §4.9.7/12/15/17 (Tel/Ctx/Boot <code>05h</code>), §4.11 (<code>FWUP</code>), §4.15.3/5/11/13/15/17 pp.190–197, §7.1/7.4/7.8 (<code>UBER</code>/<code>CRASH</code>/<code>PLP</code>), §9.2 (<code>TTHROTTLE</code>).
    </div>
  </div>
</section>

<!-- =========================================================================
     CHAPTER 7 — SECURITY (TCG / SPDM / IDE) & OUT-OF-BAND MANAGEMENT (NVMe-MI)
     ========================================================================= -->
<section class="chapter" id="ch7-security-oob">
  <div class="ch-header violet">
    <h2 class="ch-title">Ch 7. Security (TCG Opal / AES-XTS / SPDM / IDE) &amp; Out-of-Band Management (NVMe-MI 2.2)</h2>
    <span class="ch-spec-pill">TCG Core 2.01 · Opal 2.30 · SPDM 1.4 · PCIe 6.0 IDE · NVMe-MI 2.2</span>
  </div>

  <div class="motivation-box">
    <strong>Why Zero-Trust Security &amp; Out-of-Band Control Are Co-Designed:</strong> In multi-tenant cloud racks, drives are physically removable FRUs sharing PCIe switches across untrusted VMs. Security must protect <strong>boot silicon</strong> (HW RoT/DICE), <strong>data in transit</strong> (SPDM 1.4 + PCIe 6.0 IDE + TDISP), <strong>host access policy</strong> (TCG Opal 2.30 + NVMe Lockdown), and <strong>data at rest</strong> (AES-256-XTS / KPIO + instant Crypto Erase). Simultaneously, rack BMCs require an <strong>out-of-band sideband plane</strong> (NVMe-MI 2.2 over MCTP/SMBus/PCIe VDM) to attest SPDM certificates, read FRU/thermals, enforce OOB Lockdown, and triage dead hosts without touching the host CPU.
  </div>

  <!-- =======================================================================
       SECTION 7A — CRYPTOGRAPHIC SECURITY & SANITIZATION
       ======================================================================= -->
  <div class="sec-h">
    <span>7A. Cryptographic Security, Confidential I/O &amp; Sanitization Hierarchy</span>
    <span class="hint">HW RoT/DICE &rarr; SPDM/IDE/TDISP &rarr; TCG Opal 2.30 &rarr; AES-XTS / KPIO</span>
  </div>

  <div class="card tint-violet">
    <div class="tree">
      <div class="l0"><span class="tag-mini t-spec">Security</span> End-to-End Storage Trust Chain — Boot, Wire, Access Policy &amp; Inline Media Crypto</div>
      <div class="l1"><span class="tag-mini t-hw">Silicon RoT</span> Hardware Root of Trust, Secure Boot, Anti-Rollback &amp; DICE Identity</div>
      <div class="l2"><strong>Immutable RoT &amp; CRTM (<code>OCP v2.8 §12.1–12.2</code>, <code>SEC-5/6/25/26</code>):</strong> On-die ROM/OTP keys validate signed firmware images before execution; hardware anti-rollback counter exposed in <code>Log C0h</code> <code>SMART-22</code> (Security Version Number, bytes <code>151:144</code>, initial <code>0h</code>).</div>
      <div class="l2"><strong>DICE Identity Derivation (<code>OCP v2.8 §12.2</code>):</strong> Derives unique cryptographic Compound Device Identifiers (CDI) across boot stages (<em>TCG DICE / Implicit Identity Attestation / RIoT</em>) binding firmware hashes directly into device attestation keys.</div>
      <div class="l1"><span class="tag-mini t-proto">Link/Virt</span> SPDM 1.4 Attestation, PCIe 6.0 IDE (AES-GCM) &amp; TDISP VF Locking</div>
      <div class="l2"><strong>SPDM 1.4 Attestation (<code>OCP v2.8 §12.3</code>, <code>SPDM-1..15</code>, <code>SFM-2..9</code>; <code>PCIe 6.0 Fig 6-43</code>):</strong> SPDM v1.4.1+ (backwards-compat v1.1+), dual-bank cert slots, PCI-SIG CMA-SPDM over <strong>MCTP/SMBus</strong>, <strong>MCTP/PCIe VDM</strong>, or <strong>PCI-SIG DOE Rev 1.1</strong>; signs runtime measurements + CoRIM/CoSWID manifests.</div>
      <div class="l2"><strong>PCIe 6.0 IDE (<code>§2.2.8.11 Table 2-36</code>, <code>§6.33 Fig 6-48..71</code>, <code>Table 2-51</code>):</strong> Protects PCIe TLPs on the wire via <strong>AES-GCM</strong> (Link &amp; Selective IDE streams). <code>IDE_KM</code> manages keys (<code>KEY_PROG</code> Fig 6-54, <code>KP_ACK</code> Fig 6-55, <code>K_SET_STOP</code> Fig 6-57); IDE TLP Prefix (<code>NFM</code> Fig 6-60) wraps Partial Header Encryption (Fig 6-70) + PCRC integrity (Fig 6-71).</div>
      <div class="l2"><strong>TDISP VF Config Locking (<code>NVMe-PCIe 1.4 Fig 69</code>):</strong> Device Security Module locks &amp; measures Trusted Device Interface (SR-IOV VF) configuration; <code>GET_DEVICE_INTERFACE_REPORT</code> attests <code>CONFIG_LOCKED</code> or <code>RUN</code> state; unauthorized register writes force <code>TDISP ERROR</code>.</div>
      <div class="l1"><span class="tag-mini t-fw">TCG Opal</span> TCG Core 2.01 &amp; Opal SSC 2.30 Access Control + NVMe Lockdown</div>
      <div class="l2"><strong>NVMe Transport &amp; Level 0 Discovery:</strong> <code>Security Send (81h)</code> (<code>NVMe 2.4 Fig 460–461</code>) &amp; <code>Security Receive (82h)</code> (<code>§5.2.28 Fig 457–458</code>; capability <code>OACS.SSRS</code> bit 0 Fig 338) carry Protocols <code>01h–06h</code> (<code>Fig 516–517</code>, <code>OCP SEC-46/51</code>). Level 0 Discovery (<code>Prot 01h</code>, <code>ComID 0x0001</code>) enumerates <code>TPer (0x0001)</code>, <code>Locking (0x0002)</code>, <code>Opal V2 (0x0203)</code>, and Data Removal (<code>Opal Table 10</code>).</div>
      <div class="l2"><strong>ComID Framing &amp; Session Manager (<code>TCG Core 2.01</code>):</strong> <code>ComIDs 0x1000–0xFFFF</code> (<code>Prot 01h/02h</code>, <code>Core Table 26</code> / <code>Opal Table 14</code>) wrap <strong>ComPacket</strong> (<code>Table 17 p.23</code>) &rarr; <strong>Packet</strong> (<code>Table 18 p.24</code>) &rarr; <strong>Subpacket</strong> (<code>Tables 19–20 p.26</code>) into the <strong>TPer Session Manager</strong> (<code>SMUID 0x00000000000000FF</code>, Control Session <code>0x0</code>, <code>Properties</code>, <code>StartSession</code>, <code>SyncSession</code> / <code>SyncTrustedSession</code>).</div>
      <div class="l3"><strong>Admin SP (<code>SPID 00..0205..01</code>, <code>Opal Table 18/21/23</code>):</strong> Owns <code>SID</code>/<code>MSID</code>, factory physical <code>PSID</code> (<code>Opal §2.10</code>, <code>OCP §12.5.8 TCG-PSID-1..5</code>), <code>Activate</code> (<code>00..06..0203</code>), and <code>Revert</code> (<code>00..06..0202</code>).</div>
      <div class="l3"><strong>Locking SP (<code>Opal Tables 34–46 pp.52–54</code>):</strong> Enforces &ge;8 LBA Locking Ranges (<code>GlobalRange</code>, <code>Range1..NNNN</code>, <code>LockOnReset</code>), <strong>MBR Shadow</strong> (&ge;128 MB pre-boot auth image, <code>MBRControl</code>/<code>DoneOnReset</code>, <code>Core Table 229 p.260</code>), <code>GenKey</code> (<code>00..06..0010</code>), &amp; <code>RevertSP</code> (<code>00..06..0011</code>, <code>KeepGlobalRangeKey</code>).</div>
      <div class="l2"><strong>NVMe Command &amp; Feature Lockdown (<code>NVMe 2.4 §5.2.16 Op 24h</code>, <code>Log 14h</code> §5.2.13.1.20):</strong> Prohibits targeted Admin opcodes/Features (<code>OACS.CFLS/CCFLS</code>, <code>Fig 518 LDPE</code>); auditable via <code>Log 14h</code> (<code>OCP STD-LOG-14</code>) and triggerable OOB (<code>OCP NVMe-MI-14</code>).</div>
      <div class="l1"><span class="tag-mini t-hw">Media Crypto</span> Inline AES-256-XTS Engine, Key Per I/O (KPIO) &amp; Sanitization</div>
      <div class="l2"><strong>AES-256-XTS (<code>K_AES_256</code>, <code>Core §5.7.2.4 p.260</code>):</strong> Always-on hardware inline datapath encrypts/decrypts NAND sectors at full Gen5/Gen6 wire rate using per-range MEKs/DEKs; rotating a key (<code>GenKey</code> / <code>Sanitize Crypto</code>) renders ciphertext permanently unrecoverable in &lt; 1 s.</div>
      <div class="l2"><strong>Key Per I/O (<code>KPIO</code>, <code>NVMe 2.4 §8.1.15</code>):</strong> Advertised in Identify Controller Byte <code>358</code> <code>KPIOC</code> (<code>KPIOS</code> bit 0, <code>KPIOSC</code> bit 1, <code>Fig 338</code>); Write commands pass <code>CETYPE = 1h</code> (<code>KPIOTAG</code>) + <code>KEYTAG</code> in <code>CEV</code> (<code>Fig 734</code>, <code>NVM 1.3 Fig 73</code>) to select an encryption key per individual I/O (<code>KPIOSNS</code> / <code>Max Key Tag</code>, <code>Fig 346</code>).</div>
    </div>
  </div>

  <!-- =======================================================================
       SECTION 7B — OUT-OF-BAND MANAGEMENT (NVMe-MI 2.2)
       ======================================================================= -->
  <div class="sec-h">
    <span>7B. Out-of-Band Management Architecture (NVMe-MI 2.2 over MCTP)</span>
    <span class="hint">BMC &rarr; 2-Wire SMBus/I3C or PCIe VDM &rarr; MCTP &rarr; ME Endpoint &amp; In-Band Tunnel</span>
  </div>

  <div class="card tint-teal">
    <div class="tree">
      <div class="l0"><span class="tag-mini t-proto">NVMe-MI 2.2</span> OS-Independent Sideband &amp; In-Band Management Plane (<code>NVMe-MI 2.2</code>, <code>OCP §11</code>)</div>
      <div class="l1"><span class="tag-mini t-hw">Server BMC</span> Management Controller Initiator (Standby &amp; Main Power Independent)</div>
      <div class="l2">Runs chassis cooling loops, FRU inventory, SPDM attestation, and dead-host triage completely decoupled from host CPU, OS driver, or PCIe link-up state (<code>MI §1.3.1 Fig 5–6</code>).</div>
      <div class="l1"><span class="tag-mini t-proto">Transports</span> Physical Sideband Bindings &amp; In-Band Admin Tunnel</div>
      <div class="l2"><strong>2-Wire SMBus / I2C / I3C Basic v1.1.1:</strong> Default <strong>64-byte MCTP MTU</strong>, SMBus Element UDID (<code>Fig 17</code>), I3C MDB <code>AEh</code> / DCR <code>CCh</code> / In-Band Interrupts (<code>IBI</code>, <code>Fig 119</code>). Also supports legacy <strong>Basic Management Command</strong> (<code>App A Fig 199</code>, <code>OCP §11.1 SMBUS-1..11</code>): single-byte-indexed SMBus block read with <strong>PEC</strong> (bytes <code>07</code> &amp; <code>31</code>) returning <code>CTemp</code> (<code>03</code>), <code>PDLU</code> (<code>04</code>), <code>COTWT</code> (<code>05</code>), <code>CPWR</code> (<code>06</code>), <code>VID</code> (<code>10:09</code>), <code>SN</code> (<code>30:11</code>).</div>
      <div class="l2"><strong>PCIe VDM (Vendor-Defined Messages):</strong> High-bandwidth MCTP binding over PCIe root/switch fabric (<code>Fig 176</code> <code>MCTPPCIEVS</code>) suited for multi-MiB Telemetry dumps &amp; SPDM certificate chains.</div>
      <div class="l2"><strong>In-Band Tunneling (<code>MI §1.3.2, §4.3 Fig 53/58 p.80, Fig 70 p.96</code>):</strong> Host sends NVMe-MI messages over the Admin SQ via <code>NVMe-MI Send</code> / <code>NVMe-MI Receive</code> (<code>OCP NVMe-AD-6</code>); supported commands advertised in <code>Log 13h</code> (<code>NVMe 2.4 §5.2.13.1.19 Fig 272–273</code>, <code>OCP STD-LOG-27</code>).</div>
      <div class="l1"><span class="tag-mini t-proto">MCTP</span> DMTF Management Component Transport Protocol Framing (<code>MI Fig 2</code>)</div>
      <div class="l2">Segments/reassembles NVMe-MI payloads across physical MTUs, routes by Endpoint ID (<code>EID</code>), verifies message integrity (CRC-32C), and tags Message Type <code>NMIMT</code> (e.g., <code>5h</code> = AEM, <code>Fig 20</code>).</div>
      <div class="l1"><span class="tag-mini t-fw">ME Endpoint</span> NVMe-MI 2.2 Management Endpoint Services &amp; FRU/VPD Device</div>
      <div class="l2"><strong>Health Status Polls:</strong> <code>NVM Subsystem Health Poll</code> (<code>Op 01h</code>, <code>Fig 68/104/105</code> <code>NSHDS</code>, <code>CCF</code> bit 31, <code>ATF</code> bit 7) &amp; <code>Controller Health Poll</code> (<code>Op 02h</code>, <code>Fig 68/94–97</code> <code>CHSCF</code> flags, §5.3.1 selection criteria).</div>
      <div class="l2"><strong>VPD / FRU Information Device (<code>§1.3.1/§8.2</code>):</strong> Dedicated I2C EEPROM or ME-served VPD (<code>Op 05h</code> Read / <code>Op 06h</code> Write, <code>Fig 131–133/176/194</code>) accessible even on auxiliary standby power.</div>
      <div class="l2"><strong>Async Event Messages (<code>AEM</code>) &amp; Admin Tunnel:</strong> Push alerts (<code>§4.1.3</code>, <code>§4.4.4 Fig 59–61 pp.83–84</code>, Config ID <code>04h</code> <code>Fig 75/81–82</code>) avoid BMC polling storms; Tunneled Admin Cmds execute Log Reads, Security Send/Recv (<code>Fig 137</code>), OOB Lockdown (<code>NVMe-MI-14</code>), CLR (<code>§8.3.2</code>), &amp; ME Reset (<code>§8.3.3</code>).</div>
    </div>
  </div>

  <!-- 7.2 Dual Architecture Inline SVG Diagram -->
  <div class="sec-h">
    <span>7.1 Dual Protocol Stack: In-Band Security (TCG/SPDM/IDE) vs. OOB Management (NVMe-MI 2.2)</span>
    <span class="hint">Datapath &amp; Sideband Control Plane Architecture</span>
  </div>

  <div class="fig-box" style="padding:4pt 5pt; margin-bottom:4.5pt;">
    <svg viewBox="0 0 740 242" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Dual Architecture Diagram: In-Band Security and TCG Opal Stack vs Out-of-Band NVMe-MI Stack">
      <defs>
        <marker id="arr7-v" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#6d28d9"/>
        </marker>
        <marker id="arr7-t" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#0f766e"/>
        </marker>
        <marker id="arr7-k" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#0f172a"/>
        </marker>
      </defs>

      <!-- LEFT PANEL: IN-BAND SECURITY & TCG OPAL -->
      <rect x="4" y="4" width="362" height="240" rx="6" fill="#faf5ff" stroke="#6d28d9" stroke-width="1.3"/>
      <rect x="4" y="4" width="362" height="20" rx="6" fill="#6d28d9"/>
      <text x="185" y="17.5" text-anchor="middle" font-family="Menlo,monospace" font-size="8" font-weight="800" fill="#ffffff">LEFT: IN-BAND SECURITY &amp; TCG OPAL 2.30 PROTOCOL STACK</text>

      <!-- Host App / Security Client -->
      <rect x="16" y="31" width="234" height="26" rx="4" fill="#ffffff" stroke="#6d28d9" stroke-width="1"/>
      <text x="133" y="42" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.5" font-weight="800" fill="#4c1d95">Host Security Agent / KMS / Pre-Boot Auth</text>
      <text x="133" y="52.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.0" fill="#475569">Admin: Sec Send (81h) / Recv (82h) · Lockdown (24h)</text>

      <!-- Side Silicon/Wire Trust Pillar -->
      <rect x="260" y="31" width="96" height="204" rx="4" fill="#eef2ff" stroke="#3730a3" stroke-width="1.1" stroke-dasharray="3,2"/>
      <text x="308" y="44" text-anchor="middle" font-family="Menlo,monospace" font-size="7" font-weight="800" fill="#312e81">SILICON &amp; WIRE</text>
      <rect x="266" y="51" width="84" height="36" rx="3" fill="#ffffff" stroke="#818cf8" stroke-width="0.9"/>
      <text x="308" y="63" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7" font-weight="800" fill="#312e81">HW RoT + DICE</text>
      <text x="308" y="73" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">Secure Boot / CRTM</text>
      <text x="308" y="82" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">SVN (SMART-22)</text>

      <rect x="266" y="93" width="84" height="40" rx="3" fill="#ffffff" stroke="#818cf8" stroke-width="0.9"/>
      <text x="308" y="105" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7" font-weight="800" fill="#312e81">SPDM 1.4</text>
      <text x="308" y="115" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">Dual-Bank Certs</text>
      <text x="308" y="124" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">CoRIM/CoSWID</text>

      <rect x="266" y="139" width="84" height="42" rx="3" fill="#ffffff" stroke="#818cf8" stroke-width="0.9"/>
      <text x="308" y="151" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7" font-weight="800" fill="#312e81">PCIe 6.0 IDE</text>
      <text x="308" y="161" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">AES-GCM + PCRC</text>
      <text x="308" y="171" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">IDE_KM (KEY_PROG)</text>

      <rect x="266" y="187" width="84" height="42" rx="3" fill="#ffffff" stroke="#818cf8" stroke-width="0.9"/>
      <text x="308" y="199" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7" font-weight="800" fill="#312e81">TDISP VF Lock</text>
      <text x="308" y="209" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">CONFIG_LOCKED</text>
      <text x="308" y="219" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">Tamper &rarr; ERROR</text>

      <!-- ComPacket Framing -->
      <rect x="16" y="67" width="234" height="27" rx="4" fill="#ffffff" stroke="#a78bfa" stroke-width="1"/>
      <text x="133" y="78" text-anchor="middle" font-family="Menlo,monospace" font-size="6.8" font-weight="700" fill="#0f172a">Prot 01h / 02h &rarr; ComID (0x0001 / 0x1000–FFFF)</text>
      <text x="133" y="89" text-anchor="middle" font-family="Menlo,monospace" font-size="5.95" fill="#475569">ComPacket (Tbl 17) &rarr; Packet (Tbl 18) &rarr; Subpacket (Tbl 19–20)</text>

      <!-- TPer & Session Manager -->
      <rect x="16" y="104" width="234" height="25" rx="4" fill="#f3e8ff" stroke="#6d28d9" stroke-width="1.1"/>
      <text x="133" y="115" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.5" font-weight="800" fill="#4c1d95">TPer &amp; Session Manager (SMUID 0x00..00FF)</text>
      <text x="133" y="125" text-anchor="middle" font-family="Menlo,monospace" font-size="6.3" fill="#5b21b6">Control Session 0x0 · Properties · StartSession · SyncSession</text>

      <!-- Admin SP & Locking SP -->
      <rect x="16" y="139" width="111" height="44" rx="4" fill="#ffffff" stroke="#7c3aed" stroke-width="1"/>
      <text x="71.5" y="150.5" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.3" font-weight="800" fill="#4c1d95">Admin SP</text>
      <text x="71.5" y="160.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.2" fill="#334155">SID / MSID / PSID</text>
      <text x="71.5" y="170.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.2" fill="#334155">Activate / Revert</text>
      <text x="71.5" y="179" text-anchor="middle" font-family="Menlo,monospace" font-size="5.8" fill="#64748b">SPID 00..0205..01</text>

      <rect x="139" y="139" width="111" height="44" rx="4" fill="#ffffff" stroke="#7c3aed" stroke-width="1"/>
      <text x="194.5" y="150.5" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.3" font-weight="800" fill="#4c1d95">Locking SP</text>
      <text x="194.5" y="160.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.2" fill="#334155">&ge;8 Ranges (Global..N)</text>
      <text x="194.5" y="170.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.2" fill="#334155">MBR Shadow (&ge;128 MB)</text>
      <text x="194.5" y="179" text-anchor="middle" font-family="Menlo,monospace" font-size="5.8" fill="#64748b">GenKey / RevertSP</text>

      <!-- Inline AES-XTS Engine -->
      <rect x="16" y="194" width="234" height="41" rx="4" fill="#0f172a" stroke="#0f172a" stroke-width="1"/>
      <text x="133" y="206.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#e9d5ff">INLINE AES-256-XTS + KPIO ENGINE (ASIC)</text>
      <text x="133" y="217.5" text-anchor="middle" font-family="Menlo,monospace" font-size="5.95" fill="#ffffff">Range DEKs/MEKs (K_AES_256) + Per-I/O KEYTAG (CDW13 CEV)</text>
      <text x="133" y="228.5" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="6.2" fill="#cbd5e1">Host DMA &harr; Wire-Speed XTS Cipher &harr; 3D NAND Channels</text>

      <!-- Left Arrows -->
      <line x1="133" y1="57" x2="133" y2="65" stroke="#6d28d9" stroke-width="1.3" marker-end="url(#arr7-v)"/>
      <line x1="133" y1="94" x2="133" y2="102" stroke="#6d28d9" stroke-width="1.3" marker-end="url(#arr7-v)"/>
      <path d="M 105 129 L 72 137" fill="none" stroke="#6d28d9" stroke-width="1.3" marker-end="url(#arr7-v)"/>
      <path d="M 161 129 L 194 137" fill="none" stroke="#6d28d9" stroke-width="1.3" marker-end="url(#arr7-v)"/>
      <line x1="72" y1="183" x2="72" y2="192" stroke="#6d28d9" stroke-width="1.2" marker-end="url(#arr7-v)"/>
      <line x1="194" y1="183" x2="194" y2="192" stroke="#6d28d9" stroke-width="1.2" marker-end="url(#arr7-v)"/>

      <!-- RIGHT PANEL: OOB MANAGEMENT (NVMe-MI 2.2) -->
      <rect x="374" y="4" width="362" height="240" rx="6" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.3"/>
      <rect x="374" y="4" width="362" height="20" rx="6" fill="#0f766e"/>
      <text x="555" y="17.5" text-anchor="middle" font-family="Menlo,monospace" font-size="8" font-weight="800" fill="#ffffff">RIGHT: OUT-OF-BAND MANAGEMENT STACK (NVMe-MI 2.2)</text>

      <!-- Server BMC & Host In-Band -->
      <rect x="386" y="31" width="222" height="26" rx="4" fill="#ffffff" stroke="#0f766e" stroke-width="1.1"/>
      <text x="497" y="42" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.6" font-weight="800" fill="#115e59">Server BMC (Aux Standby / Main Independent)</text>
      <text x="497" y="52.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.4" fill="#475569">Redfish / Thermal Fan Loop / SPDM / Dead-Host Recovery</text>

      <rect x="616" y="31" width="110" height="26" rx="4" fill="#ffffff" stroke="#475569" stroke-width="1" stroke-dasharray="3,2"/>
      <text x="671" y="42" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.1" font-weight="800" fill="#0f172a">Host In-Band Tunnel</text>
      <text x="671" y="52.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">MI Send/Recv · Log 13h</text>

      <!-- Physical Transports -->
      <rect x="386" y="68" width="144" height="35" rx="4" fill="#ffffff" stroke="#14b8a6" stroke-width="1"/>
      <text x="458" y="79" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.2" font-weight="800" fill="#115e59">2-Wire SMBus / I2C / I3C</text>
      <text x="458" y="89" text-anchor="middle" font-family="Menlo,monospace" font-size="6.2" fill="#334155">64 B MTU · I3C MDB AEh / IBI</text>
      <text x="458" y="98.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6" fill="#0f766e">+ Basic Mgmt Poll (PEC, App A)</text>

      <rect x="538" y="68" width="102" height="35" rx="4" fill="#ffffff" stroke="#14b8a6" stroke-width="1"/>
      <text x="589" y="79" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.2" font-weight="800" fill="#115e59">PCIe VDM</text>
      <text x="589" y="89" text-anchor="middle" font-family="Menlo,monospace" font-size="6.2" fill="#334155">High-BW Sideband</text>
      <text x="589" y="98.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6" fill="#0f766e">MCTPPCIEVS (Fig 176)</text>

      <rect x="648" y="68" width="78" height="35" rx="4" fill="#f8fafc" stroke="#64748b" stroke-width="0.9" stroke-dasharray="3,2"/>
      <text x="687" y="81" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="6.9" font-weight="800" fill="#334155">Admin SQ</text>
      <text x="687" y="91" text-anchor="middle" font-family="Menlo,monospace" font-size="6" fill="#475569">NVMe-AD-6</text>
      <text x="687" y="99" text-anchor="middle" font-family="Menlo,monospace" font-size="5.8" fill="#64748b">MI §4.3</text>

      <!-- MCTP Framing -->
      <rect x="386" y="113" width="254" height="26" rx="4" fill="#ccfbf1" stroke="#0f766e" stroke-width="1.1"/>
      <text x="513" y="124" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.4" font-weight="800" fill="#134e4a">MCTP Framing &amp; Routing Layer (MI Fig 2)</text>
      <text x="513" y="134.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.3" fill="#0f766e">EID Routing · Multi-Packet Reassembly · CRC-32C · NMIMT=5h (AEM)</text>

      <!-- NVMe-MI Management Endpoint -->
      <rect x="386" y="149" width="340" height="27" rx="4" fill="#0f172a" stroke="#0f172a" stroke-width="1"/>
      <text x="556" y="161" text-anchor="middle" font-family="Menlo,monospace" font-size="7.5" font-weight="800" fill="#5eead4">NVMe-MI 2.2 MANAGEMENT ENDPOINT (SUBSYSTEM ME)</text>
      <text x="556" y="171.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.3" fill="#e2e8f0">Servicing Model · OOB + In-Band Queue Arbitration · ME Reset (§8.3.3)</text>

      <!-- 3 Endpoint Target Services -->
      <rect x="386" y="187" width="108" height="48" rx="4" fill="#ffffff" stroke="#0f766e" stroke-width="1"/>
      <text x="440" y="198.5" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.2" font-weight="800" fill="#115e59">VPD / FRU Device</text>
      <text x="440" y="208.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.2" fill="#334155">Op 05h Read / 06h Wr</text>
      <text x="440" y="218.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">I2C EEPROM (§8.2)</text>
      <text x="440" y="228.5" text-anchor="middle" font-family="Menlo,monospace" font-size="5.9" fill="#64748b">Standby Readable</text>

      <rect x="502" y="187" width="108" height="48" rx="4" fill="#ffffff" stroke="#0f766e" stroke-width="1"/>
      <text x="556" y="198.5" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.2" font-weight="800" fill="#115e59">Health &amp; AEM</text>
      <text x="556" y="208.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.2" fill="#334155">Op 01h Subsys (NSHDS)</text>
      <text x="556" y="218.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">Op 02h Ctrl (CHSCF)</text>
      <text x="556" y="228.5" text-anchor="middle" font-family="Menlo,monospace" font-size="5.9" fill="#64748b">AEM Push (Cfg 04h)</text>

      <rect x="618" y="187" width="108" height="48" rx="4" fill="#ffffff" stroke="#0f766e" stroke-width="1"/>
      <text x="672" y="198.5" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="7.2" font-weight="800" fill="#115e59">Admin Cmd Tunnel</text>
      <text x="672" y="208.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.2" fill="#334155">Logs C0h/C1h/07h</text>
      <text x="672" y="218.5" text-anchor="middle" font-family="Menlo,monospace" font-size="6.1" fill="#475569">Sec Send/Recv (Fig 137)</text>
      <text x="672" y="228.5" text-anchor="middle" font-family="Menlo,monospace" font-size="5.9" fill="#64748b">Lockdown &amp; CLR (§8.3.2)</text>

      <!-- Right Arrows -->
      <path d="M 468 57 L 458 66" fill="none" stroke="#0f766e" stroke-width="1.3" marker-end="url(#arr7-t)"/>
      <path d="M 555 57 L 589 66" fill="none" stroke="#0f766e" stroke-width="1.3" marker-end="url(#arr7-t)"/>
      <line x1="687" y1="57" x2="687" y2="66" stroke="#475569" stroke-width="1.2" stroke-dasharray="3,2" marker-end="url(#arr7-k)"/>
      <line x1="458" y1="103" x2="458" y2="111" stroke="#0f766e" stroke-width="1.3" marker-end="url(#arr7-t)"/>
      <line x1="589" y1="103" x2="589" y2="111" stroke="#0f766e" stroke-width="1.3" marker-end="url(#arr7-t)"/>
      <line x1="513" y1="139" x2="513" y2="147" stroke="#0f766e" stroke-width="1.4" marker-end="url(#arr7-t)"/>
      <line x1="687" y1="103" x2="687" y2="147" stroke="#475569" stroke-width="1.2" stroke-dasharray="3,2" marker-end="url(#arr7-k)"/>
      <line x1="440" y1="176" x2="440" y2="185" stroke="#0f766e" stroke-width="1.2" marker-end="url(#arr7-t)"/>
      <line x1="556" y1="176" x2="556" y2="185" stroke="#0f766e" stroke-width="1.2" marker-end="url(#arr7-t)"/>
      <line x1="672" y1="176" x2="672" y2="185" stroke="#0f766e" stroke-width="1.2" marker-end="url(#arr7-t)"/>
    </svg>
    <div class="fig-cap">
      <strong>Fig 7.1 — Dual Control Architecture:</strong> <em>Left:</em> In-band security flows through NVMe <code>81h/82h</code> &rarr; TCG ComPackets &rarr; TPer/Admin/Locking SPs to control inline AES-256-XTS/KPIO keys, reinforced by HW RoT/DICE, SPDM 1.4, PCIe 6.0 IDE, and TDISP VF locking. <em>Right:</em> Out-of-band BMC management traverses 2-wire SMBus/I3C or PCIe VDM &rarr; MCTP &rarr; NVMe-MI 2.2 Endpoint (with Host Admin SQ In-Band Tunnel via <code>Log 13h</code>) to service VPD/FRU, Health Polls/AEM, and tunneled Admin commands.
    </div>
  </div>

  <!-- 7.2 Quick Reference: Basic Mgmt Byte Map + Board Placement -->
  <div class="grid-2-uneven" style="margin-bottom:4pt;">
    <div class="avoid-break">
      <table class="dense" style="margin:0; font-size:7pt; line-height:1.2;">
        <thead>
          <tr>
            <th>NVMe-MI / Security Structure</th>
            <th>Exact Offsets / Codes (Verified)</th>
            <th>Key Fields &amp; Spec Reference</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="k">Basic Mgmt Poll<br/><span class="mono">SMBus PEC (App A)</span></td>
            <td class="mono">03–08, 10:09, 30:11, 31</td>
            <td><code>CTemp</code>(03), <code>PDLU</code>(04), <code>COTWT</code>(05), <code>CPWR</code>(06), <strong>PEC</strong>(07), <code>LENID</code>(08), <code>VID</code>(10:09), <code>SN</code>(30:11), <strong>PEC</strong>(31), <code>VS</code>(255:32) (<code>MI Fig 199</code>, <code>OCP §11.1</code>).</td>
          </tr>
          <tr>
            <td class="k">NVMe-MI Opcodes<br/><span class="mono">MI Fig 68</span></td>
            <td class="mono">01h, 02h, 05h, 06h, Cfg 04h</td>
            <td><code>01h</code> Subsys Health (<code>NSHDS</code>, <code>CCF</code>/<code>ATF</code>), <code>02h</code> Ctrl Health (<code>CHSCF</code>), <code>05h/06h</code> VPD Read/Write, <code>Cfg 04h</code> AEM Enable (<code>NMIMT=5h</code>).</td>
          </tr>
          <tr>
            <td class="k">TCG Opal UIDs<br/><span class="mono">Opal Tbl 18/21/37</span></td>
            <td class="mono">Prot 01h/02h · ComID 0x0001 / 0x1000+</td>
            <td><code>SMUID 00..FF</code>, Admin SP <code>00..0205..01</code>, <code>Revert ..0202</code>, <code>Activate ..0203</code>, <code>GenKey ..0010</code>, <code>RevertSP ..0011</code>.</td>
          </tr>
          <tr>
            <td class="k">KPIO &amp; Lockdown<br/><span class="mono">NVMe 2.4</span></td>
            <td class="mono">Byte 358 KPIOC · Op 24h · Log 13h/14h</td>
            <td><code>CETYPE=1h</code> (<code>KPIOTAG</code>) + <code>KEYTAG</code> in Write <code>CDW13</code> (<code>§8.1.15</code>); Lockdown <code>Op 24h</code> / <code>Log 14h</code>; MI Tunnel <code>Log 13h</code>.</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="fig-box" style="padding:3.5pt 4.5pt;">
      ${ssdBoardSrc ? `<img src="${ssdBoardSrc}" alt="E3.S Enterprise SSD PCB showing Controller ASIC AES-XTS Engine, FRU EEPROM and Edge Connector Sideband Pins" style="max-height: 82pt;"/>` : ''}
      <div class="fig-cap" style="margin-top:2.5pt; padding-top:2pt; font-size:6.65pt; line-height:1.2;">
        <strong>Fig 7.2 — Security &amp; OOB Domains on E3.S PCB:</strong> ASIC integrates HW RoT, inline AES-256-XTS/KPIO &amp; NVMe-MI ME; SFF-TA-1008 edge pins pair PCIe lanes (IDE/VDM) with 2-wire SMBus traces to FRU/VPD EEPROM.
      </div>
    </div>
  </div>

  <!-- 7.3 Host / BMC vs Target Configuration Trade-Off Matrix -->
  <div class="sec-h" style="margin-top:5pt; margin-bottom:3pt;">
    <span>7.2 Host / BMC vs. Target Security &amp; Management Trade-Off Matrix</span>
    <span class="hint">Granularity, Sanitization Cost, Wire Overhead &amp; Sideband Selection</span>
  </div>

  <table class="dense" style="margin-bottom:4pt; font-size:7pt; line-height:1.2;">
    <thead>
      <tr>
        <th style="width:17%;">Architectural Choice</th>
        <th style="width:27%;">Option A (Baseline / Legacy)</th>
        <th style="width:29%;">Option B (Advanced / Cloud-Native)</th>
        <th style="width:27%;">Engineering Trade-Off &amp; Selection Rule</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">Data-at-Rest Scope<br/><span class="mono">TCG vs. KPIO</span></td>
        <td><strong>TCG Opal Locking Ranges</strong> (<code>Opal Tbl 44–45</code>): &ge;8 contiguous LBA ranges mapped to per-range MEKs via <code>81h/82h</code>.</td>
        <td><strong>Key Per I/O (<code>KPIO</code>)</strong> (<code>NVMe 2.4 §8.1.15</code>): Tag each Write/Read SQE (<code>CDW13</code> <code>KEYTAG</code>) dynamically across thousands of tenants.</td>
        <td>Opal fits static OS/boot volumes + pre-boot <strong>MBR Shadow</strong> (&ge;128 MB); KPIO eliminates LBA-range fragmentation in dense multi-tenant containers/namespaces.</td>
      </tr>
      <tr>
        <td class="k">Data Sanitization<br/><span class="mono">Format / Sanitize / TCG</span></td>
        <td><strong>Format NVM (<code>SES=1/2</code>)</strong> (NS-scoped) or <strong>Sanitize Block Erase / Overwrite</strong> (subsystem-wide, physical NAND erase/write).</td>
        <td><strong>Crypto Erase</strong> (<code>Sanitize Crypto</code> or <code>TCG GenKey / Revert / RevertSP</code>, <code>Opal Tbl 10</code> Bit 2): destroys 256-bit DEK/MEK instantaneously.</td>
        <td>Crypto Erase takes <strong>&lt; 1 s</strong> with <strong>0 PEC wear</strong>; Block Erase takes ~tens of seconds (+1 PEC); Overwrite burns ~1 hr &amp; 1 full DWPD. Always prefer Crypto Erase when validated SED is active.</td>
      </tr>
      <tr>
        <td class="k">Wire &amp; VF Trust<br/><span class="mono">Plaintext vs. IDE+TDISP</span></td>
        <td><strong>Plaintext PCIe Link</strong>: Relies on physical chassis security &amp; IOMMU alone; zero TLP framing overhead.</td>
        <td><strong>PCIe 6.0 IDE (AES-GCM) + SPDM 1.4 + TDISP</strong> (<code>PCIe 6.0 §6.33</code>, <code>NVMe-PCIe 1.4 Fig 69</code>): wire encryption, integrity MAC &amp; locked SR-IOV VFs.</td>
        <td>IDE adds modest TLP prefix/MAC framing &amp; AES-GCM pipeline latency, but neutralizes interposer probing, DMA spoofing, and hypervisor tampering in Confidential Compute.</td>
      </tr>
      <tr>
        <td class="k">Management Plane<br/><span class="mono">SMBus vs. VDM vs. IB</span></td>
        <td><strong>SMBus Basic Mgmt (PEC)</strong> (temp/status only) or <strong>MCTP over 2-Wire SMBus/I3C</strong> (64 B MTU, ~38 KB/s @ 400 kHz).</td>
        <td><strong>MCTP over PCIe VDM</strong> (multi-GB/s class fabric) or <strong>In-Band Admin Tunnel</strong> (<code>NVMe-MI Send/Recv</code>, <code>Log 13h</code>).</td>
        <td>Use 2-Wire SMBus for standby FRU/thermal/health polling &amp; <code>AEM</code> (works when PCIe/CPU dead); use PCIe VDM or In-Band for multi-MiB Telemetry &amp; SPDM bulk transfers.</td>
      </tr>
    </tbody>
  </table>

  <!-- 7.4 Two Worked Calculation Boxes -->
  <div class="grid-2" style="margin-bottom:4pt;">
    <div class="math-box" style="padding:4pt 6pt; font-size:7.15pt; line-height:1.22;">
      <div class="math-title" style="font-size:7.45pt; margin-bottom:2pt;">Worked Calc 7.1 — Sanitization Time &amp; Wear Comparison (16 TB Enterprise SSD)</div>
      <p style="margin-bottom:2.5pt;"><strong>Geometry:</strong> 16,000 GB user (~17.6 TB raw @ 10% OP), 64 dies (256 GiB/die), 4 planes/die, 16 MiB block &rArr; 4,096 multi-plane erases/die; <i>t</i><sub>BERS</sub> = 5 ms; 32 dies concurrent (2 waves); seq write = 4 GB/s.</p>
      <div class="eq-line" style="padding:1.6pt 4pt; margin:1.8pt 0; font-size:6.85pt;">1. Crypto Erase (GenKey / Sanitize Crypto): Rotate 256b DEK + unmap &rArr; <strong>&lt; 1 s</strong>, <strong>0 PEC</strong>!</div>
      <div class="eq-line" style="padding:1.6pt 4pt; margin:1.8pt 0; font-size:6.85pt;">2. Sanitize Block Erase: 2 waves &times; 4,096 ops &times; 5 ms = <strong>40.96 s (~41 s)</strong>, <strong>+1 PEC</strong>!</div>
      <div class="eq-line" style="padding:1.6pt 4pt; margin:1.8pt 0; font-size:6.85pt;">3. Sanitize Overwrite (1-Pass): 16,000 GB / 4 GB/s = <strong>4,000 s (&approx; 66.7 min)</strong>, <strong>1.0 DWPD</strong>!</div>
      <p><strong>Fleet Insight:</strong> Cloud reprovisioning mandates <strong>Crypto Erase</strong> (<code>Opal Table 10</code> Bit 2 / Sanitize Crypto): &gt;4,000&times; faster than Overwrite, 0 flash wear, covers hidden OP &amp; retired blocks.</p>
    </div>

    <div class="math-box" style="padding:4pt 6pt; font-size:7.15pt; line-height:1.22;">
      <div class="math-title" style="font-size:7.45pt; margin-bottom:2pt;">Worked Calc 7.2 — OOB Telemetry Bandwidth (SMBus 400 kHz / 1 MHz vs. PCIe VDM)</div>
      <p style="margin-bottom:2.5pt;"><strong>Wire Math:</strong> 400 kHz SMBus &divide; 9 clk/B = 44.4 KB/s raw; minus ~11 B SMBus/MCTP/PEC per 64-B default MTU (<code>NVMe-MI 2.2</code>) &amp; turnaround &rArr; <strong>~38 KB/s eff.</strong> (1 MHz / I3C: <strong>~95 KB/s eff.</strong>).</p>
      <div class="eq-line" style="padding:1.6pt 4pt; margin:1.8pt 0; font-size:6.85pt;">Health Poll (Op 01h/02h, 64 B): ~2 ms/drive &rArr; 24 drives @ 1 Hz = 48 ms/s (<strong>4.8% bus</strong>)</div>
      <div class="eq-line" style="padding:1.6pt 4pt; margin:1.8pt 0; font-size:6.85pt;">1 MiB Telemetry (16,384 pkts) @ 400 kHz SMBus: 1,048,576 / 38,000 = <strong>27.6 s</strong>!</div>
      <div class="eq-line" style="padding:1.6pt 4pt; margin:1.8pt 0; font-size:6.85pt;">1 MiB @ 1 MHz SMBus: <strong>11.0 s</strong> &nbsp;|&nbsp; @ PCIe VDM / In-Band Tunnel: <strong>&lt; 1 ms</strong> (&gt;25,000&times;!)</div>
      <p><strong>Design Rule:</strong> Never pull multi-MiB Telemetry over 400 kHz SMBus (starves fan loops!). Keep SMBus for <code>Basic Mgmt</code>/<code>Op 01h/02h</code>/<code>AEM</code>/VPD; route bulk logs over <strong>PCIe VDM</strong> or <strong>In-Band</strong>.</p>
    </div>
  </div>

  <!-- 7.5 Impact Strip -->
  <div class="impact-strip" style="margin:3.5pt 0 0 0; font-size:6.95pt; line-height:1.21;">
    <div class="impact-col fw">
      <span class="impact-head">Firmware Impact</span>
      Security co-processor offloads RoT/DICE/SPDM/IDE_KM handshakes so I/O cores remain stall-free; TPer validates LBA range permissions &amp; KPIO <code>KEYTAG</code> slots per SQE; NVMe-MI ME runs isolated watchdog/polling handlers servicing BMC requests even during host controller assert.
    </div>
    <div class="impact-col nand">
      <span class="impact-head">NAND Media Impact</span>
      Inline hardware AES-256-XTS runs transparently before LDPC/NAND with 0% write amplification penalty; Crypto Erase eliminates +1 PEC / full-DWPD sanitization wear; TCG tables &amp; &ge;128 MB MBR Shadow persist in protected System NAND outside user LBA space.
    </div>
    <div class="impact-col spec">
      <span class="impact-head">Spec Pointers (Verified)</span>
      <strong>TCG Core 2.01:</strong> §2.2, §3.2.3 pp.23–26, §3.3.2–7, §5.2–5.7 pp.260–261. <strong>TCG Opal 2.30:</strong> §2.2/2.10, §3.1.1 Tbls 2–10, §4.1–4.3 Tbls 14–46 pp.52–54, §5.1. <strong>NVMe 2.4:</strong> §5.2.13.1.19–20, §5.2.16, §5.2.28, §8.1.5, §8.1.15. <strong>PCIe 6.0:</strong> §2.2.8.11, §6.33 Fig 6-43..71. <strong>NVMe-PCIe 1.4:</strong> Fig 69. <strong>NVMe-MI 2.2:</strong> §1.3, §4.1/4.3/4.4 pp.80–84, §5.3.1, §8.2–8.3, App A Fig 199. <strong>OCP v2.8:</strong> §11.1–11.2, §12.1–12.5.
    </div>
  </div>
</section>

<!-- =========================================================================
     STANDALONE HIERARCHY PLATE H4 (FITS CLEANLY ON 1 SINGLE A4 PAGE)
     ========================================================================= -->
<section class="hierarchy-plate" id="plate-h4-security-oob">
  <div class="ch-header violet" style="margin-bottom:5pt; padding:5pt 8pt;">
    <h2 class="ch-title" style="font-size:10.6pt;">Hierarchy Reference Plate H4 · Security Trust Chain, Erasure Ladder &amp; OOB / Telemetry Hierarchy</h2>
    <span class="ch-spec-pill">Part III Poster · TCG Opal 2.30 · SPDM/IDE · NVMe-MI 2.2 · OCP v2.8</span>
  </div>

  <!-- Visual Dual 5-Tier Poster SVG (generous right margins inside every box; fills ~88% A4 cleanly!) -->
  <div class="fig-box" style="margin:0 0 5.5pt 0; padding:4pt 4.5pt;">
    <svg viewBox="0 0 740 536" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Plate H4: 5-Tier Security and Sanitization Hierarchy vs 5-Tier Management and Observability Hierarchy">
      <defs>
        <marker id="h4-av" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
          <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#6d28d9"/>
        </marker>
        <marker id="h4-at" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
          <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#0f766e"/>
        </marker>
      </defs>

      <!-- LEFT COLUMN FRAME: 5-TIER SECURITY & SANITIZATION HIERARCHY -->
      <rect x="2" y="2" width="364" height="476" rx="6" fill="#faf5ff" stroke="#6d28d9" stroke-width="1.3"/>
      <rect x="2" y="2" width="364" height="23" rx="6" fill="#4c1d95"/>
      <text x="184" y="16.5" text-anchor="middle" font-family="Menlo,monospace" font-size="8.2" font-weight="800" fill="#ffffff">5-TIER SECURITY TRUST CHAIN &amp; ERASURE LADDER</text>

      <!-- Tier 1: Silicon RoT -->
      <rect x="11" y="33" width="346" height="64" rx="4" fill="#ffffff" stroke="#6d28d9" stroke-width="1.1"/>
      <rect x="11" y="33" width="54" height="64" rx="4" fill="#ede9fe"/>
      <text x="38" y="57" text-anchor="middle" font-family="Menlo,monospace" font-size="7.3" font-weight="800" fill="#4c1d95">TIER 1</text>
      <text x="38" y="69" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="6.7" font-weight="700" fill="#5b21b6">Silicon RoT</text>
      <text x="38" y="81" text-anchor="middle" font-family="Menlo,monospace" font-size="5.8" fill="#6d28d9">OTP / ROM</text>
      <text x="72" y="47.5" font-family="-apple-system,sans-serif" font-size="7.6" font-weight="800" fill="#0f172a">Hardware Root of Trust, Secure Boot &amp; DICE</text>
      <text x="72" y="60" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; Immutable HW RoT + CRTM validates signed FW (OCP §12.1–12.2, SEC-5/6)</text>
      <text x="72" y="72" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; Anti-rollback Security Version Number in Log C0h SMART-22 (151:144)</text>
      <text x="72" y="84" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; TCG DICE / RIoT binds layered boot measurements to attestation keys</text>

      <!-- Arrow 1->2 -->
      <line x1="184" y1="97" x2="184" y2="108" stroke="#6d28d9" stroke-width="1.5" marker-end="url(#h4-av)"/>

      <!-- Tier 2: Link & VF Trust -->
      <rect x="11" y="110" width="346" height="68" rx="4" fill="#ffffff" stroke="#6d28d9" stroke-width="1.1"/>
      <rect x="11" y="110" width="54" height="68" rx="4" fill="#e0e7ff"/>
      <text x="38" y="135" text-anchor="middle" font-family="Menlo,monospace" font-size="7.3" font-weight="800" fill="#312e81">TIER 2</text>
      <text x="38" y="147" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="6.7" font-weight="700" fill="#3730a3">Link &amp; VF</text>
      <text x="38" y="159" text-anchor="middle" font-family="Menlo,monospace" font-size="5.8" fill="#4338ca">SPDM/IDE</text>
      <text x="72" y="124.5" font-family="-apple-system,sans-serif" font-size="7.6" font-weight="800" fill="#0f172a">Link Attestation &amp; Confidential I/O (SPDM / IDE / TDISP)</text>
      <text x="72" y="137" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; SPDM 1.4.1+ dual-bank certs + CoRIM/CoSWID via SMBus/VDM/DOE (§12.3)</text>
      <text x="72" y="149" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; PCIe 6.0 IDE (§6.33): AES-GCM wire crypto + PCRC + IDE_KM (KEY_PROG)</text>
      <text x="72" y="161" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; TDISP (NVMe-PCIe 1.4 Fig 69): locks/attests SR-IOV VF (CONFIG_LOCKED)</text>

      <!-- Arrow 2->3 -->
      <line x1="184" y1="178" x2="184" y2="189" stroke="#6d28d9" stroke-width="1.5" marker-end="url(#h4-av)"/>

      <!-- Tier 3: Access Policy -->
      <rect x="11" y="191" width="346" height="68" rx="4" fill="#ffffff" stroke="#6d28d9" stroke-width="1.1"/>
      <rect x="11" y="191" width="54" height="68" rx="4" fill="#f3e8ff"/>
      <text x="38" y="216" text-anchor="middle" font-family="Menlo,monospace" font-size="7.3" font-weight="800" fill="#581c87">TIER 3</text>
      <text x="38" y="228" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="6.7" font-weight="700" fill="#6b21a8">Policy</text>
      <text x="38" y="240" text-anchor="middle" font-family="Menlo,monospace" font-size="5.8" fill="#7e22ce">TCG / 24h</text>
      <text x="72" y="205.5" font-family="-apple-system,sans-serif" font-size="7.6" font-weight="800" fill="#0f172a">TCG Opal 2.30 Access Control &amp; NVMe Lockdown</text>
      <text x="72" y="218" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; Op 81h/82h (Prot 01h/02h) &rarr; ComID/ComPacket &rarr; Session Mgr (SMUID)</text>
      <text x="72" y="230" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; Admin SP (SID/PSID, Activate/Revert) + Locking SP (&ge;8 Ranges, 128 MB MBR)</text>
      <text x="72" y="242" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; NVMe Command/Feature Lockdown (Op 24h, Log 14h, OOB NVMe-MI-14)</text>

      <!-- Arrow 3->4 -->
      <line x1="184" y1="259" x2="184" y2="270" stroke="#6d28d9" stroke-width="1.5" marker-end="url(#h4-av)"/>

      <!-- Tier 4: Media Crypto -->
      <rect x="11" y="272" width="346" height="54" rx="4" fill="#ffffff" stroke="#6d28d9" stroke-width="1.1"/>
      <rect x="11" y="272" width="54" height="54" rx="4" fill="#fef3c7"/>
      <text x="38" y="293" text-anchor="middle" font-family="Menlo,monospace" font-size="7.3" font-weight="800" fill="#78350f">TIER 4</text>
      <text x="38" y="305" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="6.7" font-weight="700" fill="#b45309">Media</text>
      <text x="38" y="316" text-anchor="middle" font-family="Menlo,monospace" font-size="5.8" fill="#92400e">XTS/KPIO</text>
      <text x="72" y="286.5" font-family="-apple-system,sans-serif" font-size="7.6" font-weight="800" fill="#0f172a">Inline AES-256-XTS &amp; Key Per I/O (KPIO)</text>
      <text x="72" y="299" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; Wire-speed ASIC AES-256-XTS (K_AES_256) per-range MEK/DEK; 0% WAF</text>
      <text x="72" y="311" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; KPIO (NVMe 2.4 §8.1.15, KPIOC Byte 358): CDW13 CETYPE=1h + KEYTAG</text>

      <!-- Arrow 4->5 -->
      <line x1="184" y1="326" x2="184" y2="337" stroke="#6d28d9" stroke-width="1.5" marker-end="url(#h4-av)"/>

      <!-- Tier 5: 5-Rung Erasure Ladder -->
      <rect x="11" y="339" width="346" height="131" rx="4" fill="#ffffff" stroke="#0f172a" stroke-width="1.2"/>
      <rect x="11" y="339" width="346" height="19" rx="4" fill="#0f172a"/>
      <text x="184" y="351.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#e9d5ff">TIER 5 · ERASURE LADDER (LOGICAL UNMAP &rarr; CRYPTO/MEDIA DESTRUCTION)</text>

      <!-- 5 progressive rungs -->
      <rect x="17" y="363" width="334" height="18" rx="2.5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.7"/>
      <text x="22" y="374.5" font-family="Menlo,monospace" font-size="6.2" font-weight="800" fill="#475569">1. DSM TRIM</text>
      <text x="114" y="374.5" font-family="-apple-system,sans-serif" font-size="6.2" fill="#334155">Logical L2P unmap only; stale NAND persists until GC (Not security!)</text>

      <rect x="17" y="384" width="334" height="18" rx="2.5" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="0.7"/>
      <text x="22" y="395.5" font-family="Menlo,monospace" font-size="6.2" font-weight="800" fill="#334155">2. Write Zeroes</text>
      <text x="114" y="395.5" font-family="-apple-system,sans-serif" font-size="6.2" fill="#334155">Zeros logical LBAs; old out-of-place pages persist in OP &amp; retired blks</text>

      <rect x="17" y="405" width="334" height="18" rx="2.5" fill="#fef3c7" stroke="#f59e0b" stroke-width="0.7"/>
      <text x="22" y="416.5" font-family="Menlo,monospace" font-size="6.2" font-weight="800" fill="#78350f">3. Format (SES)</text>
      <text x="114" y="416.5" font-family="-apple-system,sans-serif" font-size="6.2" fill="#334155">Namespace-scoped User Data Erase (SES=1) or Crypto Erase (SES=2)</text>

      <rect x="17" y="426" width="334" height="18" rx="2.5" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.8"/>
      <text x="22" y="437.5" font-family="Menlo,monospace" font-size="6.2" font-weight="800" fill="#0c4a6e">4. Sanitize</text>
      <text x="114" y="437.5" font-family="-apple-system,sans-serif" font-size="6.2" fill="#0f172a">Subsys + OP: Crypto (&lt;1s, 0 PEC) | Block (~41s, +1) | Ovr (~67m, 1 DWPD)</text>

      <rect x="17" y="447" width="334" height="18" rx="2.5" fill="#ede9fe" stroke="#6d28d9" stroke-width="0.9"/>
      <text x="22" y="458.5" font-family="Menlo,monospace" font-size="6.2" font-weight="800" fill="#4c1d95">5. TCG Revert</text>
      <text x="114" y="458.5" font-family="-apple-system,sans-serif" font-size="6.2" font-weight="700" fill="#4c1d95">GenKey / RevertSP / PSID: instant DEK/MEK zeroize + TPer factory reset</text>

      <!-- RIGHT COLUMN FRAME: 5-TIER MANAGEMENT & OBSERVABILITY HIERARCHY -->
      <rect x="374" y="2" width="364" height="476" rx="6" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.3"/>
      <rect x="374" y="2" width="364" height="23" rx="6" fill="#115e59"/>
      <text x="556" y="16.5" text-anchor="middle" font-family="Menlo,monospace" font-size="8.2" font-weight="800" fill="#ffffff">5-TIER OOB MANAGEMENT &amp; OCP OBSERVABILITY HIERARCHY</text>

      <!-- Tier 1: Initiators -->
      <rect x="383" y="33" width="346" height="64" rx="4" fill="#ffffff" stroke="#0f766e" stroke-width="1.1"/>
      <rect x="383" y="33" width="54" height="64" rx="4" fill="#ccfbf1"/>
      <text x="410" y="57" text-anchor="middle" font-family="Menlo,monospace" font-size="7.3" font-weight="800" fill="#134e4a">TIER 1</text>
      <text x="410" y="69" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="6.7" font-weight="700" fill="#0f766e">Initiator</text>
      <text x="410" y="81" text-anchor="middle" font-family="Menlo,monospace" font-size="5.8" fill="#115e59">BMC/Host</text>
      <text x="444" y="47.5" font-family="-apple-system,sans-serif" font-size="7.6" font-weight="800" fill="#0f172a">Server BMC &amp; Fleet Storage Orchestrator</text>
      <text x="444" y="60" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; OOB BMC runs on aux/standby rail independent of CPU, OS, or PCIe link</text>
      <text x="444" y="72" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; Runs fan curves, FRU inventory, SPDM attestation, &amp; dead-host triage</text>
      <text x="444" y="84" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; In-Band Fleet Agent tunes OCP policies (FID C0h/C2h/C5h/C6h/C7h/C8h)</text>

      <!-- Arrow 1->2 -->
      <line x1="556" y1="97" x2="556" y2="108" stroke="#0f766e" stroke-width="1.5" marker-end="url(#h4-at)"/>

      <!-- Tier 2: Transports -->
      <rect x="383" y="110" width="346" height="68" rx="4" fill="#ffffff" stroke="#0f766e" stroke-width="1.1"/>
      <rect x="383" y="110" width="54" height="68" rx="4" fill="#e0f2fe"/>
      <text x="410" y="135" text-anchor="middle" font-family="Menlo,monospace" font-size="7.3" font-weight="800" fill="#0c4a6e">TIER 2</text>
      <text x="410" y="147" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="6.7" font-weight="700" fill="#0369a1">Transport</text>
      <text x="410" y="159" text-anchor="middle" font-family="Menlo,monospace" font-size="5.8" fill="#0284c7">Wire / IB</text>
      <text x="444" y="124.5" font-family="-apple-system,sans-serif" font-size="7.6" font-weight="800" fill="#0f172a">Physical Sideband Bindings &amp; In-Band Tunnel</text>
      <text x="444" y="137" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; 2-Wire SMBus/I2C/I3C: 64 B MTU (~38 KB/s), MDB AEh/IBI, Basic Mgmt PEC</text>
      <text x="444" y="149" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; PCIe VDM (MCTPPCIEVS Fig 176): high-BW sideband for Telemetry &amp; SPDM</text>
      <text x="444" y="161" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; In-Band Tunnel: NVMe-MI Send/Recv + Log 13h (OCP NVMe-AD-6 / STD-27)</text>

      <!-- Arrow 2->3 -->
      <line x1="556" y1="178" x2="556" y2="189" stroke="#0f766e" stroke-width="1.5" marker-end="url(#h4-at)"/>

      <!-- Tier 3: MCTP Framing -->
      <rect x="383" y="191" width="346" height="54" rx="4" fill="#ffffff" stroke="#0f766e" stroke-width="1.1"/>
      <rect x="383" y="191" width="54" height="54" rx="4" fill="#d1fae5"/>
      <text x="410" y="212" text-anchor="middle" font-family="Menlo,monospace" font-size="7.3" font-weight="800" fill="#065f46">TIER 3</text>
      <text x="410" y="224" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="6.7" font-weight="700" fill="#047857">Framing</text>
      <text x="410" y="235" text-anchor="middle" font-family="Menlo,monospace" font-size="5.8" fill="#059669">MCTP</text>
      <text x="444" y="205.5" font-family="-apple-system,sans-serif" font-size="7.6" font-weight="800" fill="#0f172a">DMTF MCTP Packetization &amp; Routing (MI Fig 2)</text>
      <text x="444" y="218" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; Transport-agnostic segmentation/reassembly across SMBus, I3C &amp; VDM</text>
      <text x="444" y="230" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; Endpoint ID (EID) routing, CRC-32C integrity, NMIMT=5h AEM tagging</text>

      <!-- Arrow 3->4 -->
      <line x1="556" y1="245" x2="556" y2="256" stroke="#0f766e" stroke-width="1.5" marker-end="url(#h4-at)"/>

      <!-- Tier 4: NVMe-MI 2.2 Endpoint -->
      <rect x="383" y="258" width="346" height="68" rx="4" fill="#ffffff" stroke="#0f766e" stroke-width="1.1"/>
      <rect x="383" y="258" width="54" height="68" rx="4" fill="#ccfbf1"/>
      <text x="410" y="283" text-anchor="middle" font-family="Menlo,monospace" font-size="7.3" font-weight="800" fill="#134e4a">TIER 4</text>
      <text x="410" y="295" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="6.7" font-weight="700" fill="#0f766e">Endpoint</text>
      <text x="410" y="307" text-anchor="middle" font-family="Menlo,monospace" font-size="5.8" fill="#115e59">NVMe-MI</text>
      <text x="444" y="272.5" font-family="-apple-system,sans-serif" font-size="7.6" font-weight="800" fill="#0f172a">NVMe-MI 2.2 Management Endpoint Services</text>
      <text x="444" y="285" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; Op 01h Subsys Health (NSHDS, CCF/ATF) &amp; Op 02h Ctrl Health (CHSCF)</text>
      <text x="444" y="297" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; Op 05h/06h VPD/FRU EEPROM (§8.2) &amp; AEM Push (Cfg 04h, Fig 59–61)</text>
      <text x="444" y="309" font-family="-apple-system,sans-serif" font-size="6.35" fill="#334155">&bull; Admin Tunnel: Logs, Security 81h/82h (Fig 137), OOB Lockdown, CLR</text>

      <!-- Arrow 4->5 -->
      <line x1="556" y1="326" x2="556" y2="337" stroke="#0f766e" stroke-width="1.5" marker-end="url(#h4-at)"/>

      <!-- Tier 5: OCP DSSD v2.8 Observability Pyramid -->
      <rect x="383" y="339" width="346" height="131" rx="4" fill="#ffffff" stroke="#0f172a" stroke-width="1.2"/>
      <rect x="383" y="339" width="346" height="19" rx="4" fill="#0f172a"/>
      <text x="556" y="351.5" text-anchor="middle" font-family="Menlo,monospace" font-size="7.1" font-weight="800" fill="#fcd34d">TIER 5 · OCP DSSD v2.8 OBSERVABILITY PYRAMID (512 B &rarr; MULTI-MiB)</text>

      <!-- 4 stepped pyramid tiers -->
      <rect x="442" y="363" width="228" height="23" rx="3" fill="#fffbeb" stroke="#b45309" stroke-width="0.9"/>
      <text x="556" y="373" text-anchor="middle" font-family="Menlo,monospace" font-size="6.45" font-weight="800" fill="#78350f">L1 · Log C0h Ext SMART (512 B) + Basic Mgmt</text>
      <text x="556" y="382" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="5.95" fill="#334155">WAF, Bad Blks, ECC, SMART-19 Cap %, SMART-53 PCIe</text>

      <rect x="422" y="389" width="268" height="23" rx="3" fill="#fef3c7" stroke="#b45309" stroke-width="0.9"/>
      <text x="556" y="399" text-anchor="middle" font-family="Menlo,monospace" font-size="6.45" font-weight="800" fill="#78350f">L2 · Log C1h Error Recovery (512 B) + CBh Admin Hist</text>
      <text x="556" y="408" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="5.95" fill="#334155">CRASH-5 (&lt;2 s WDT), EREC-1..17 Reset Ladder, v2.8 CBh</text>

      <rect x="403" y="415" width="306" height="23" rx="3" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.9"/>
      <text x="556" y="425" text-anchor="middle" font-family="Menlo,monospace" font-size="6.45" font-weight="800" fill="#0c4a6e">L3 · Log C3h Latency Monitor (4 KiB) &rarr; Log CAh Debug</text>
      <text x="556" y="434" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="5.95" fill="#334155">FID C5h Active/Static Buckets (A&lt;B&lt;C&lt;D) auto-latching CAh</text>

      <rect x="389" y="441" width="334" height="24" rx="3" fill="#ccfbf1" stroke="#0f766e" stroke-width="1"/>
      <text x="556" y="451" text-anchor="middle" font-family="Menlo,monospace" font-size="6.45" font-weight="800" fill="#134e4a">L4 · Log 07h/08h Telemetry Areas 1–4 + C9h Strings + FID C8h</text>
      <text x="556" y="460.5" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="5.95" fill="#0f172a">Area 1 (32 KiB, &lt;1 ms) .. Area 4 · Contexts 6Dh–71h (FDP) · Boot 05h</text>

      <!-- BOTTOM CROSS-PLANE COUPLING BAR INSIDE SVG -->
      <rect x="2" y="486" width="736" height="48" rx="5" fill="#f8fafc" stroke="#0f172a" stroke-width="1.2"/>
      <rect x="2" y="486" width="136" height="48" rx="4" fill="#0f172a"/>
      <text x="70" y="506" text-anchor="middle" font-family="Menlo,monospace" font-size="7.3" font-weight="800" fill="#ffffff">CROSS-PLANE</text>
      <text x="70" y="519" text-anchor="middle" font-family="Menlo,monospace" font-size="6.7" fill="#fcd34d">INTERSECTIONS</text>
      <text x="148" y="500" font-family="-apple-system,sans-serif" font-size="6.85" fill="#0f172a"><tspan font-weight="800">1. OOB Attestation:</tspan> BMC runs SPDM 1.4 over MCTP (SMBus / PCIe VDM) to verify DICE / CoRIM certs before host OS boots (OCP §12.3).</text>
      <text x="148" y="513" font-family="-apple-system,sans-serif" font-size="6.85" fill="#0f172a"><tspan font-weight="800">2. OOB Policy Lockdown:</tspan> BMC locks Admin/Features via NVMe-MI Tunnel (OCP NVMe-MI-14), audited via Log 14h &amp; TCG Log C7h (ver 0003h).</text>
      <text x="148" y="526" font-family="-apple-system,sans-serif" font-size="6.85" fill="#0f172a"><tspan font-weight="800">3. Hitless Security Continuity:</tspan> OCP Live FW Commit CA 011b (&le;1 s, FWUP-11) preserves Opal locking state, NVMe-MI/MCTP state, &amp; SVN (SMART-22).</text>
    </svg>
  </div>

  <!-- Compact Bottom Quick-Reference Strip (keeps Plate H4 tightly on 1 A4 page) -->
  <table class="dense" style="margin:0;">
    <thead>
      <tr>
        <th style="width:18%;">Domain Plane</th>
        <th style="width:30%;">Normative Protocol / Feature IDs</th>
        <th style="width:27%;">Critical SLA / Thresholds</th>
        <th style="width:25%;">Primary Failure / Audit Signal</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">OCP Health &amp; PLP</td>
        <td class="mono">Log C0h/C4h/C6h · FID C2h/C6h/C7h/24h/25h</td>
        <td>PLP check 15 min (<code>PLP-7</code>); 77&deg;C/75&deg;C/85&deg;C; <code>UBER &lt; 10<sup>&minus;18</sup></code></td>
        <td><code>SMART-19</code> Cap %, <code>SMART-3/52</code> Bad Blks, <code>SMART-53</code> PCIe Uncorr</td>
      </tr>
      <tr>
        <td class="k">OCP Fault &amp; Live FW</td>
        <td class="mono">Log C1h/C3h/CAh/CBh/07h/08h/C9h · FID C0h/C5h/C8h</td>
        <td>WDT <strong>&lt; 2 s</strong> (<code>CRASH-5</code>); Live FW <code>011b</code> <strong>&le; 1 s</strong>; Area 1 <strong>&lt; 1 ms</strong></td>
        <td><code>C1h</code> <code>EREC-2/3/4</code>, <code>CSTS.CFS</code>, <code>CAh</code> trigger latch, Boot Class <code>05h</code></td>
      </tr>
      <tr>
        <td class="k">Security &amp; Crypto</td>
        <td class="mono">Op 81h/82h/24h · Prot 01h/02h · Log 14h/C7h · KPIO</td>
        <td>Crypto Erase <strong>&lt; 1 s</strong> (0 PEC); &ge;8 Opal Ranges; &ge;128 MB MBR</td>
        <td><code>SMART-22</code> SVN, <code>Log 14h</code> Lockdown, <code>Log C7h</code> TCG, <code>TDISP ERROR</code></td>
      </tr>
      <tr>
        <td class="k">OOB Management</td>
        <td class="mono">MI Op 01h/02h/05h/06h · Cfg 04h · Log 13h · PEC</td>
        <td>SMBus 64 B MTU (~38 KB/s @400 kHz); VDM &lt;1 ms/MiB</td>
        <td><code>NSHDS</code> (<code>CCF/ATF</code>), <code>CHSCF</code>, <code>AEM</code> (<code>NMIMT=5h</code>), <code>CTemp/PDLU</code></td>
      </tr>
    </tbody>
  </table>
</section>
`;
}
