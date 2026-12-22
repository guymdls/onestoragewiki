import type { BusLink } from '../../schema/atlas';

export const buses: BusLink[] = [
  {
    id: 'bus-ctrl-to-telemetry',
    fromEntityId: 'nvme-controller',
    toEntityId: 'ocp-telemetry-engine',
    plane: 'oob-management',
    label: 'Log 07h/08h & Feature C8h Telemetry Snapshot',
    protocolLayers: ['NVMe Admin Get Log Page (07h/08h)', 'Set Features C8h', 'OCP Data Areas 1–4'],
    interconnectType: 'SoC Telemetry DMA Ring',
    bandwidth: '16 GB/s',
    lanesOrWidth: '256-bit AXI4 Snapshot',
    medium: 'on-die-crossbar',
    summary:
      'Captures host-initiated (Log 07h, CTHID/MCDA) or controller-initiated (Log 08h, TCDA/TCDGN) telemetry state formatted per Feature C8h profile and TVDFHR/TVDPHR settings.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '4.9.7–4.9.17 Telemetry Data Format & 4.15.17 Feature C8h',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Log 07h / 08h Header + Data Area 1',
            offset: 'Bytes 511:0 (Header) + 512+ (DA1)',
            value: 'DA1=32,768B (040h), GUID BA560A9C3043424CBC73719D87E64EFAh',
            description: 'CTHID=1b snapshots internal state; DA1 capture incurs <1 ms typical / <5 ms max I/O impact.',
          },
          {
            name: 'Feature C8h (Telemetry Management)',
            offset: 'CDW11[10:0]',
            description: 'Selects Telemetry Profile (TPS bits 7:0) and v2.8 DA3/DA4 human-readable mode (TDFHRSF/TDFHRSFV bits 10:9).',
          },
        ],
        notes: 'Updating Error ID in TELRI-1 triggers a Telemetry Log Changed asynchronous event (TEL-12).',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.9.7–4.9.17 (pp. 99–102, 144–156) & 4.15.17 (pp. 197–200); NVMe Base 2.4, Sec 5.2.13.1.8 (pp. 258–261)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sections 4.9.7–4.9.17 & 4.15.17 (pp. 99–102, 144–156, 197–200); NVMe Base 2.4 Sec 5.2.13.1.8 (pp. 258–261)',
  },

  {
    id: 'bus-telemetry-to-stats',
    fromEntityId: 'ocp-telemetry-engine',
    toEntityId: 'ocp-telemetry-stats-area',
    plane: 'oob-management',
    label: 'STATI & Context Descriptor Serialization',
    protocolLayers: ['OCP Telemetry Data Area 1–4', 'Statistic Descriptor (STATF)', 'Context Descriptor (6Dh–71h)'],
    interconnectType: 'Telemetry STATI Buffer Bus',
    bandwidth: '8 GB/s',
    lanesOrWidth: '64-bit STATF Stream',
    medium: 'on-die-crossbar',
    summary:
      'Serializes fixed-offset Statistic Buffers in Data Areas 1–4 using 8-byte STATF headers, STATI-2..134 payloads, and scoped Context Descriptors.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '4.9.10–4.9.14 Statistic Descriptors & 4.9.17.1 TELDF-13..17, 70..72',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Data Area 1–4 Statistic Start / Size',
            offset: 'DA1 Bytes 159:96',
            size: '64 bytes (4 x Start/Size pairs)',
            description: 'Dword offset and size of Statistic Buffers in Data Areas 1–4.',
          },
          {
            name: 'Context Statistic Descriptors',
            value: '6Dh (NSID), 6Eh (CTLR), 6Fh (Queue), 71h (FDP RUH)',
            description: 'Encapsulate child Statistic Descriptors per namespace, controller, queue, or FDP reclaim unit handle.',
          },
        ],
        notes: 'Statistic Area 1 must not cross from Data Area 1 into Data Area 2 (SDL-1).',
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.9.10–4.9.14 (pp. 103–124) & 4.9.17.1 (pp. 146–148)',
      },
    ],
    sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.9.10–4.9.14 & 4.9.17.1 (pp. 103–124, 146–148)',
  },

  {
    id: 'bus-telemetry-to-fifo',
    fromEntityId: 'ocp-telemetry-engine',
    toEntityId: 'ocp-telemetry-event-fifo',
    plane: 'oob-management',
    label: 'Event FIFO Append & String Log C9h Mapping',
    protocolLayers: ['OCP Event FIFO 1–16', 'Event Descriptor (EVENTD)', 'Telemetry String Log C9h'],
    interconnectType: 'Telemetry Event FIFO Bus',
    bandwidth: '8 GB/s',
    lanesOrWidth: '16× Event Ring Mux',
    medium: 'on-die-crossbar',
    summary:
      'Routes ordered Event Descriptors into Event FIFOs 1–16 across Data Areas 1–4 and binds vendor-unique IDs to ASCII strings in Log C9h.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '4.9.15–4.9.17 Event FIFOs & 4.8.15 Telemetry String Log (C9h)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Event FIFO 1–16 Location Table',
            offset: 'DA1 Bytes 431:160',
            description: 'Data Area selector (01h–04h) plus Start/Size Dwords for each of up to 16 Event FIFOs.',
          },
          {
            name: 'Log C9h String Tables',
            offset: 'SITS=6Ch, ESTS, VUETS, ASCTS',
            value: 'GUID B13A83691A8F408B9EA495940057AA44h',
            description: 'Decodes FIFO names, vendor-unique STATI IDs, and Debug Event Class/Event ID pairs to ASCII.',
          },
        ],
        notes: 'Event FIFOs must hold complete descriptors with no gaps and never cross Data Area boundaries (EVF-2, EVF-3, EVF-5).',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.8.15 (pp. 85–92), 4.9.15–4.9.16 (pp. 124–144) & 4.9.17.1 (pp. 148–155)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sections 4.8.15 & 4.9.15–4.9.17 (pp. 85–92, 124–155)',
  },

  {
    id: 'bus-ctrl-to-latmon',
    fromEntityId: 'nvme-controller',
    toEntityId: 'ocp-latency-monitor',
    plane: 'oob-management',
    label: 'SQ-Fetch-to-CQ-Post Latency Sample Hook',
    protocolLayers: ['NVMe Command Execution', 'Feature C5h Config', 'Timestamp Feature 0Eh'],
    interconnectType: 'HW Command Timestamp Tap',
    bandwidth: '10M IOPS Line-Rate',
    lanesOrWidth: '64-bit ns Timer Tap',
    medium: 'on-die-crossbar',
    summary:
      'Samples elapsed command duration from Submission Queue fetch to Completion Queue post for Read (02h), Write (01h), and Deallocate (09h AD=1) commands.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '4.15.11 Feature C5h & 22.2.2 Active Bucket Description',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Measured Command Opcodes',
            value: 'Read (02h), Write (01h), Dataset Mgmt Deallocate (09h, AD=1)',
            description: 'Duration measured from SQ fetch to CQ post; timestamped at CQ completion (LMLOG-9).',
          },
          {
            name: 'Timestamp Baseline (LMLOG-8)',
            offset: 'NVMe Feature 0Eh / Power-On Hours',
            description: 'Uses Feature 0Eh wall-clock baseline + ms offset when set, else Power-On Hours.',
          },
        ],
        notes: 'Latency Monitoring Feature is disabled at factory (LMFE=0b) and configured via 4096B PRP payload on Feature C5h.',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.8.8 (pp. 54–55), 4.15.11 (pp. 190–193) & 22.2.2 (pp. 288–291)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sections 4.8.8, 4.15.11 & 22.2.2 (pp. 54–55, 190–193, 288–291)',
  },

  {
    id: 'bus-latmon-to-active',
    fromEntityId: 'ocp-latency-monitor',
    toEntityId: 'ocp-latency-active-buckets',
    plane: 'oob-management',
    label: 'Bucket Threshold Counter Increment',
    protocolLayers: ['Latency Monitor Threshold Comparator (A<B<C<D)', 'Active Buckets 0–3'],
    interconnectType: 'Atomic Counter Compare Bus',
    bandwidth: '10M Ops/s',
    lanesOrWidth: '4× Threshold Comparators',
    medium: 'on-die-crossbar',
    summary:
      'Compares measured command latency against Thresholds A–D and atomically increments the matching Active Bucket counter, Measured Latency, and Timestamp.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '22.2.2.2 Active Bucket Thresholds & 22.2.2.5–22.2.2.6 Atomic Updates',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Active Thresholds A, B, C, D (LMDATA-5..8)',
            offset: 'Log C3h Bytes 9:6',
            value: 'Defaults 05h, 13h, 1Eh, 2Eh (5 ms increments, 00h=5 ms)',
            description: 'Classifies [A,B)->B0, [B,C)->B1, [C,D)->B2, >=D->B3; below A is not counted.',
          },
          {
            name: 'Active Latency Minimum Window (LMDATA-10)',
            offset: 'Log C3h Byte 12',
            value: 'Default 0Ah (10 x 100 ms = 1 s)',
            description: 'Rate-limits Measured Latency & Stamp updates when ALCALM1S=1b without suppressing counter increments.',
          },
        ],
        notes: 'Counters saturate rather than wrap (LMLOG-2); Measured Latency and Latency Stamp update atomically.',
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.9 (pp. 58–62) & 22.2.2.1–22.2.2.6 (pp. 289–291)',
      },
    ],
    sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.9 & 22.2.2 (pp. 58–62, 289–291)',
  },

  {
    id: 'bus-active-to-static',
    fromEntityId: 'ocp-latency-active-buckets',
    toEntityId: 'ocp-latency-static-buckets',
    plane: 'oob-management',
    label: 'Timer Expiry Snapshot Move -> Log C3h/CAh',
    protocolLayers: ['Active Bucket Timer Rollover', 'Log Page C3h Static Buckets', 'Log Page CAh Debug Telemetry'],
    interconnectType: 'Latching Snapshot Bus',
    bandwidth: '4 KiB Atomic Copy',
    lanesOrWidth: '128-bit Register Latch',
    medium: 'on-die-crossbar',
    summary:
      'Transfers Active Buckets 0–3, Stamps, and Measured Latencies to Static Buckets when Active Bucket Timer reaches Threshold, and triggers Log CAh debug capture.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '22.2.2.3 Active Bucket Timer Behavior & 4.8.16 Log CAh',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Active Bucket Timer / Threshold (LMDATA-3..4)',
            offset: 'Log C3h Bytes 5:2',
            value: '5-min units; default threshold 07E0h',
            description: 'On match, copies 16B-aligned Active arrays to Static arrays, clears Active counters/timer, sets Active Stamps to FFFF...FFFFh.',
          },
          {
            name: 'Debug Trigger & Log Page CAh (LMDATA-28..32)',
            offset: 'Log C3h Bytes 463:448',
            value: 'Debug Log Pointer = CAh',
            description: 'First hit on an enabled bit captures Log CAh (formatted per Telemetry DA1–4 in v2.8 when LMDPHRE/LMDFHRE=1b).',
          },
        ],
        notes: 'Cleared via Feature C5h Discard Debug Log (LMDS-9 = 01h or 02h).',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.8.9 (pp. 57–58, 63–69), 4.8.16 (pp. 92–94) & 22.2.2.3 (p. 290)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sections 4.8.9, 4.8.16 & 22.2.2.3 (pp. 57–58, 63–69, 92–94, 290)',
  },

  {
    id: 'bus-ctrl-to-smart-c0',
    fromEntityId: 'nvme-controller',
    toEntityId: 'ocp-smart-extended-c0',
    plane: 'oob-management',
    label: 'Get Log Page C0h SMART Extended Read',
    protocolLayers: ['NVMe Admin Get Log Page (LID C0h)', 'UUID Index (UUID-5)', '512B OCP SMART Extended'],
    interconnectType: 'SoC Health CSR Read Bus',
    bandwidth: '4 GB/s',
    lanesOrWidth: '64-bit CSR APB/AXI',
    medium: 'on-die-crossbar',
    summary:
      'Reads the 512-byte background-updated OCP SMART/Health Extended Log C0h (<=5 ms I/O impact, accessible during Sanitize/Format).',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '4.8.5 SLOG-6..15 & 4.8.6 SMART / Health Extended (C0h)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Get Log Page C0h (Controller Scope)',
            offset: 'Bytes 511:0',
            value: 'Version 0007h, GUID AFD514C97C6F4F9CA4F2BFEA2810AFC5h',
            description: 'Background refresh <=10 min (SLOG-7); non-blocking read <=5 ms additional I/O latency (SLOG-6, SLOG-15).',
          },
        ],
        notes: 'Accessible during Format NVM and Sanitize operations under GLP-ACC-1.',
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.4–4.8.6 (pp. 29–41)',
      },
    ],
    sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.4–4.8.6 (pp. 29–41)',
  },

  {
    id: 'bus-ctrl-to-erec-c1',
    fromEntityId: 'nvme-controller',
    toEntityId: 'ocp-error-recovery-c1',
    plane: 'mutation-fault',
    label: 'Panic/Assert Watchdog -> Log C1h Recovery Flow',
    protocolLayers: ['Watchdog (<2s)', 'DSSD-AEN-1 / CSTS.CFS', 'Get Log Page C1h (RAE=1/0)'],
    interconnectType: 'Watchdog & Panic Trap Bus',
    bandwidth: '< 2 s Hang Trap',
    lanesOrWidth: 'NMI / Panic Vector',
    medium: 'on-die-crossbar',
    summary:
      'Signals firmware hang/assert via DSSD-AEN-1 (LID C1h) or CSTS.CFS, saves Error ID + Log 08h, and executes host-driven Reset & Recovery Actions.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '4.4.4 DSSD-AEN-1, 4.8.7 Error Recovery Workflows & 7.4 CRASH-5',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'AEN vs CFS Trigger (EREC-5 & SDAEC-14)',
            value: 'DSSD-AEN-1 (LID=C1h, AEI=01h, AET=111b) or CSTS.CFS=1b',
            description: 'Watchdog fires in <2s (CRASH-5); host waits Error Reset Wait Time (bytes 1:0), applies Error Reset Action (byte 2), runs EREC-FUNC-2/3 tests, and clears Error ID via RAE=0.',
          },
        ],
        notes: 'Accessible during Format NVM / Sanitize (GLP-ACC-1); Error ID 00000000_00000001h indicates PLP flush failure.',
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.4.4 (pp. 15–16), 4.8.7 (pp. 41–54) & 7.4 (p. 223)',
      },
    ],
    sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.4.4, 4.8.7 & 7.4 (pp. 15–16, 41–54, 223)',
  },

  {
    id: 'bus-ctrl-to-hwcomp',
    fromEntityId: 'nvme-controller',
    toEntityId: 'ocp-caps-hwcomp-logs',
    plane: 'oob-management',
    label: 'Log C4h/C5h/C6h/C7h/CBh Diagnostic & Audit Read',
    protocolLayers: ['NVMe Admin Get Log Page (C4h–C7h, CBh)', 'Feature CCh Config', 'UUID Index (UUID-5)'],
    interconnectType: 'Diagnostic & Audit CSR Bus',
    bandwidth: '4 GB/s',
    lanesOrWidth: '64-bit APB/AXI4-Lite',
    medium: 'on-die-crossbar',
    summary:
      'Exposes NVM-subsystem capabilities (C4h), unsupported IDs (C5h), hardware component lot traceability (C6h), TCG state (C7h), and Admin Command History (CBh).',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '4.8.4 & 4.8.10–4.8.17 Diagnostic Log Pages + 4.15.25 Feature CCh',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Diagnostic Log Set (C4h, C5h, C6h, C7h, CBh)',
            description: 'C4h–C7h remain readable during Sanitize/Format (GLP-ACC-1); CBh records in-band Admin commands only (ADMR-3).',
          },
        ],
        notes: 'Component Manufacturer Codes in Log C6h must be documented to the customer (HWCOMP-2).',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.8.4 (p. 29), 4.8.10–4.8.14 (pp. 69–85), 4.8.17 (pp. 94–97) & 4.15.25 (pp. 209–210)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sections 4.8.4, 4.8.10–4.8.14, 4.8.17 & 4.15.25 (pp. 29, 69–85, 94–97, 209–210)',
  },

  {
    id: 'bus-plp-to-dram',
    fromEntityId: 'ocp-plp-capacitor-ctrl',
    toEntityId: 'ssd-dram-write-buffer',
    plane: 'mutation-fault',
    label: 'PLP Holdup Power & Emergency Volatile Flush',
    protocolLayers: ['PLP Capacitor Bank', 'Supply Voltage Drop Detect', 'Emergency DRAM-to-NAND Flush'],
    interconnectType: 'PLP Hold-Up Rail & Flush Trigger',
    bandwidth: '35V -> 1.2V / ~60 mJ',
    lanesOrWidth: 'Power Rail + PFAIL_N',
    medium: 'sideband-oob',
    summary:
      'Supplies capacitor holdup energy on main supply drop to flush acknowledged volatile DRAM write-buffer user data and metadata to NAND, or triggers Feature C2h fallback on capacitor health check failure.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '7.2.2 Incomplete Shutdown, 7.8 PLP & 4.15.5 Feature C2h',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'PLP-1, PLP-4, PLP-9 & SMART-24',
            description:
              'On supply drop, increments SMART-24 PLP Start Count and flushes volatile cache; on 15-min health check failure, flushes cache, sends SMART AEN, and enters Feature C2h mode (ROM/WTM/Normal).',
          },
        ],
        notes: 'If flush fails or data is lost during power loss, Error ID 00000000_00000001h (EREC-4) and SMART-15 Incomplete Shutdowns increment.',
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.6–4.8.7 (pp. 34, 36, 52), 7.2.2 (p. 220) & 7.8 (pp. 225–226)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sections 4.8.6–4.8.7, 7.2.2 & 7.8 (pp. 34, 36, 52, 220, 225–226)',
  },

  {
    id: 'bus-thermal-to-ctrl',
    fromEntityId: 'ocp-thermal-throttle-ctrl',
    toEntityId: 'nvme-controller',
    plane: 'control-admin',
    label: 'TMT1/TMT2 Thermal Throttling & Shutdown Signal',
    protocolLayers: ['Composite Thermal Sensor (>=1 Hz)', 'SMART 02h/C0h + AEN', 'Thermal Shutdown FSM'],
    interconnectType: 'I2C / On-Die Temp Sensor Bus',
    bandwidth: '1 MHz (>= 1 Hz Poll)',
    lanesOrWidth: '4-Zone Thermal Mux',
    medium: 'sideband-oob',
    summary:
      'Signals composite temperature excursions to engage multi-stage throttling at 77°C (WCTEMP), clear hysteresis below 75°C, or execute data-preserving thermal shutdown at 85°C (CCTEMP).',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '9.2 Thermal Throttling & 9.4 Thermal Shutdown',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'TTHROTTLE-2, 5, 7, 9, 10 & THRMS-1..3',
            value: 'WCTEMP=015Eh (77°C), Exit <75°C, CCTEMP=0166h (85°C)',
            description:
              'Sets SMART 02h Critical Warning bit 1 and Log C0h byte 97/96; never forces Read-Only Mode during throttling; halts NVM I/O at 85°C until power cycle/PWRDIS.',
          },
        ],
        notes: 'Must sample temperature >=1 Hz without rate-of-rise false triggers (TTHROTTLE-1, 4, 6).',
        sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 9.2–9.4 (pp. 229–232) & 4.8.6 SMART-12 (p. 33)',
      },
    ],
    sourceCitation: 'OCP DSSD v2.8 FINAL, Sections 4.8.6 & 9.2–9.4 (pp. 33, 229–232)',
  },

  {
    id: 'bus-evtinj-to-ctrl',
    fromEntityId: 'ocp-event-injection',
    toEntityId: 'nvme-controller',
    plane: 'mutation-fault',
    label: 'Feature C0h Fault Injection (Media/PCIe/Panic/PLP)',
    protocolLayers: ['Set Features FID C0h (4096B PRP)', 'Event Recovery Type 1–4', 'Notification Type 0–3'],
    interconnectType: 'SoC Fault Injection Trigger Bus',
    bandwidth: '4 KiB PRP Descriptor',
    lanesOrWidth: '39-Bit Fault Vector',
    medium: 'on-die-crossbar',
    summary:
      'Injects simulated controller hangs, NAND/DRAM/SRAM corruption, latency spikes, thermal excursions, PCIe AER errors, PLP defects, and Secure Boot failures into the controller.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '4.15.3–4.15.4 Event Injection (Feature C0h)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Event Injection Entry (ERRIE-1..4)',
            offset: '4096B PRP Bytes 31:0',
            value: 'Event IDs 0001h–0029h (EVTDEF-2..43)',
            description:
              'Pending -> Active transition triggers simulated error response, AEN/CSTS.CFS/SMART Critical Warning until exited per EVTREC-1..4.',
          },
        ],
        notes: 'Exiting event injection restores pre-injection configuration and logs while preserving real hardware events (ERRI-9).',
        sourceCitation: 'OCP DSSD v2.8 FINAL, Section 4.15.3–4.15.4 (pp. 166–184)',
      },
    ],
    sourceCitation: 'OCP DSSD v2.8 FINAL, Section 4.15.3–4.15.4 (pp. 166–184)',
  },

  {
    id: 'bus-fw-to-spdm',
    fromEntityId: 'ocp-firmware-boot-slot',
    toEntityId: 'spdm-dice-rot',
    plane: 'security-crypto',
    label: 'Dual-Slot Firmware Signature & DICE Verify',
    protocolLayers: ['OCP Secure Boot (CNSA 1.0/2.0)', 'TCG DICE Root of Trust', 'DMTF SPDM 1.4.1 / CoRIM'],
    interconnectType: 'Secure Boot Hash & DICE Bus',
    bandwidth: '8 GB/s SHA-512/ML-DSA',
    lanesOrWidth: '256-bit Crypto Mailbox',
    medium: 'on-die-crossbar',
    summary:
      'Verifies firmware slot signatures with immutable hardware root keys (SBT-1..5), enforces SVN anti-rollback (FWUP-8), and extends SPDM/DICE mutable firmware measurements without reset.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '4.11 FWUP-8/32, 12.2 Secure Boot & 12.3 SPDM Measurements',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SBT-1..5 & SFM-1..2',
            value: 'DICE v1.0 R0.91+ | SPDM 1.4.1 (1.1+ compat) | CoRIM RIM',
            description:
              'Measures immutable ROM (00h), mutable firmware (01h), hash-extend HEM (08h), and updates measurements immediately upon CA=011b activation without reset (SFM-2).',
          },
        ],
        notes: 'Invalid firmware signature is rejected without impairing active operation (FWUP-32); Event ID 0027h/0028h tests Secure Boot failure.',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.11 (pp. 159, 162), 12.2–12.3 (pp. 254–260) & 4.15.3.4 EVTDEF-41/42 (pp. 182–183)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sections 4.11, 4.15.3.4 & 12.2–12.3 (pp. 159, 162, 182–183, 254–260)',
  },

  {
    id: 'bus-telemetry-to-string-log-c9',
    fromEntityId: 'ocp-telemetry-engine',
    toEntityId: 'ocp-log-pages-suite',
    plane: 'oob-management',
    label: 'Telemetry String Log C9h & OCP Log Page Correlation',
    protocolLayers: ['OCP Telemetry Data Area 1 (SLPS)', 'Telemetry String Log Page C9h', 'nvme-cli OCP Plugin'],
    interconnectType: 'Telemetry String & Log Lookup Bus',
    bandwidth: '4 GB/s',
    lanesOrWidth: 'SITS / ESTS / VUETS / ASCTS',
    medium: 'on-die-crossbar',
    summary:
      'Links Telemetry Data Areas 1–4 (String Log Size SLPS, VU STATI IDs 8000h–FFFFh, Event FIFO 1–16 names, and Debug Event Classes) to Telemetry String Log Page C9h inside the OCP Log Pages Suite for human-readable ASCII decoding.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '4.8.15 Telemetry String Log Page (C9h) & 4.9.15–4.9.17 Telemetry Data Format',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Telemetry String Log Page C9h (TELSTR-LOG-1..34)',
            offset: 'SITS=6Ch, ESTS, VUETS, ASCTS',
            value: 'Version 01h, GUID B13A83691A8F408B9EA495940057AA44h',
            description:
              'Resolves Event FIFO 1–16 names (bytes 383:128), vendor-unique Statistic IDs, and Debug Event IDs into ASCII strings; sized by DA1 SLPS.',
          },
        ],
        notes: 'TEL-20 prohibits repurposing or removing VU STATI or Event ID string mappings across firmware updates.',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.8.15 (pp. 85–92), 4.9.7 TEL-20 (p. 101) & 4.9.15–4.9.17 (pp. 124–156)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sections 4.8.15 & 4.9.15–4.9.17 (pp. 85–92, 124–156)',
  },

  {
    id: 'bus-latmon-static-to-logs',
    fromEntityId: 'ocp-latency-static-buckets',
    toEntityId: 'ocp-log-pages-suite',
    plane: 'oob-management',
    label: 'Latency Monitor Log C3h & Debug Telemetry Log CAh Export',
    protocolLayers: ['NVMe Admin Get Log Page (C3h / CAh)', 'OCP Log C3h v0006h', 'Log CAh v2.8 TELDF'],
    interconnectType: 'Latency Log Page Export Bus',
    bandwidth: '4 GB/s',
    lanesOrWidth: '4 KiB C3h / Var CAh',
    medium: 'on-die-crossbar',
    summary:
      'Publishes timer-latched Active/Static latency buckets, timestamps, and Debug Log Pointer into Latency Monitor Log Page C3h (4096B, v0006h) and Telemetry-structured Debug Log Page CAh within the OCP Log Pages Suite.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '4.8.8–4.8.9 Latency Monitor Log (C3h) & 4.8.16 Debug Telemetry Log (CAh)',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'Log Page C3h & Log Page CAh (LMDATA-20..36, LMDLOG-1..10)',
            offset: 'C3h Bytes 511:0 (4096B) / CAh TELDF DA1–4',
            value: 'C3h v0006h GUID 85D45E58D4E643709C6C84D08CC07A92h | Debug Pointer=CAh',
            description:
              'Non-blocking read (LMLOG-4) refreshed <=10 min (LMLOG-5); in v2.8 Log CAh uses Telemetry Data Areas 1–4 when LMDFHRE or LMDPHRE is enabled.',
          },
        ],
        notes: 'Cleared via Set Features C5h Discard Debug Log = 02h (preserving Active/Static buckets) or 01h.',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.8.8–4.8.9 (pp. 54–69), 4.8.16 (pp. 92–94) & 4.15.11.1 (pp. 191–192)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sections 4.8.8–4.8.9 & 4.8.16 (pp. 54–69, 92–94)',
  },

  {
    id: 'bus-plp-to-ctrl',
    fromEntityId: 'ocp-plp-capacitor-ctrl',
    toEntityId: 'nvme-controller',
    plane: 'mutation-fault',
    label: 'PLP Margin Health Status (C6h), SMART AEN & Mode C2h Signal',
    protocolLayers: ['Feature C6h 15-Min Health Check', 'SMART-19 / SMART-24', 'Feature C2h ROM/WTM Policy'],
    interconnectType: 'PMIC / PLP Telemetry & Fault Bus',
    bandwidth: '15-Min Margin Poll + Async PFAIL',
    lanesOrWidth: 'I2C / ADC Margin + Fault IRQ',
    medium: 'sideband-oob',
    summary:
      'Reports periodic Feature C6h true capacitor holdup energy margin (SMART-19) and supply-drop PLP Start Count (SMART-24) to the NVMe controller, triggering SMART/Health Status AEN and Feature C2h (ROM/WTM/Normal) transitions on confirmed PLP degradation.',
    specOverlays: [
      {
        specName: 'OCP Datacenter NVMe SSD Specification v2.8',
        sectionRef: '7.8 Power Loss Protection (PLP-1..9), 4.15.5 Feature C2h & 4.15.13 Feature C6h',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [
          {
            name: 'SMART-19 Capacitor Health & Feature C6h (SPLPI-13)',
            offset: 'Log C0h Bytes 129:128 / C6h CDW11[31:16]',
            value: 'Default 000Fh (15 min), >=100% factory, 1% min reliable',
            description:
              'Runs true holdup margin test at power-on and every 15 min without I/O latency impact (PLP-2/6/7).',
          },
          {
            name: 'PLP-9 & Feature C2h (SROWTM-13)',
            offset: 'C2h CDW11[31:30]',
            value: '01b ROM (default), 10b WTM, 11b Normal',
            description:
              'On confirmed PLP failure, flushes volatile cache, issues SMART AEN, and transitions controller to configured Feature C2h mode.',
          },
        ],
        notes: 'Volatile Write Cache Disable (Feature 06h) is rejected because PLP makes write caching non-volatile (NVMe-IO-3).',
        sourceCitation:
          'OCP DSSD v2.8 FINAL, Sections 4.8.6 (pp. 34–36), 4.15.5–4.15.6 (pp. 184–186), 4.15.13–4.15.14 (pp. 193–195) & 7.8 (pp. 225–226)',
      },
    ],
    sourceCitation:
      'OCP DSSD v2.8 FINAL, Sections 4.8.6, 4.15.5–4.15.6, 4.15.13–4.15.14 & 7.8 (pp. 34–36, 184–186, 193–195, 225–226)',
  },
];
