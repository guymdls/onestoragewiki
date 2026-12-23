import type { ParallelArrayArenaWorkbench } from '../../schema/atlas';

export const workbench: ParallelArrayArenaWorkbench = {
  id: 'nand-ftl-parallelism',
  kind: 'parallel-array-arena',
  order: 1,
  title: '3D NAND Parallel Array, L2P Bit-Slicer & Placement/WAF Arena',
  shortTitle: '3D NAND & FTL',
  teamPersona: 'device-nand',
  teamLabel: 'Device, ASIC, FTL & NAND Media',
  tagline:
    'Explore multi-channel/die/plane superpage striping, LBA-to-IU-to-PPA bit-slicing with RMW/SMART-21 penalties, and live Standard vs. NVMe FDP vs. ZNS GC & WAF isolation.',
  anchorEntityIds: [
    'nand-package',
    'nand-die',
    'nand-plane',
    'nand-block',
    'nand-page',
    'ssd-ftl-engine',
    'ssd-l2p-mapping-table',
    'ssd-gc-wear-leveling',
    'ssd-nand-channel-ctrl',
    'nvme-fdp-subsystem',
    'nvme-fdp-reclaim-unit',
    'nvme-zns-kv-extensions',
  ],
  relatedFlowIds: [
    'flow-ftl-l2p-write-amplification',
    'flow-ssd-gc-wear-level-refresh',
    'flow-fdp-placement-write-ruh',
    'flow-zns-kv-namespace-ops',
    'flow-nand-read-ldpc-recovery',
  ],
  stackSyncRules: [
    {
      layerId: 'command-set',
      optionId: 'nvm-standard',
      applyModeId: 'standard-mixed',
      syncNote:
        'Custom Stack selected Standard NVM (CSI 00h): arena synced to mixed-stream FTL superblock allocation and device-managed Garbage Collection.',
    },
    {
      layerId: 'command-set',
      optionId: 'nvm-fdp',
      applyModeId: 'nvme-fdp',
      syncNote:
        'Custom Stack selected NVM + FDP: arena synced to CDW12.DTYPE=02h / CDW13.DSPEC PID -> RUH -> isolated Reclaim Unit placement.',
    },
    {
      layerId: 'command-set',
      optionId: 'zns-zones',
      applyModeId: 'zns-sequential',
      syncNote:
        'Custom Stack selected ZNS (CSI 02h): arena synced to sequential Write Pointer zones with explicit host Zone Reset and zero device GC.',
    },
    {
      layerId: 'ssd-media',
      optionId: 'ocp-enterprise-tlc-plp',
      applyModeId: 'iu-4k-tlc',
      syncNote:
        'Custom Stack selected OCP Enterprise 3D TLC + PLP: synced to TLC cell timings and 4 KiB Indirection Unit (IU) L2P mapping.',
    },
    {
      layerId: 'ssd-media',
      optionId: 'high-density-qlc-16k-iu',
      applyModeId: 'iu-16k-qlc',
      syncNote:
        'Custom Stack selected High-Density 3D QLC + 16 KiB IU: synced to QLC timings and 16 KiB Coarse IU showing sub-IU RMW and SMART-21 penalties.',
    },
  ],
  firstPrinciples: {
    problem:
      'NVMe host queues demand multi-GB/s sustained bandwidth and sub-100 us read tail latency, yet a single 3D NAND die takes 80–300 us to read (tR), 3,000–15,000 us to program (tPROG), and ~10 ms to erase (tBERS) with no in-place page overwrite.',
    physicalBottleneck:
      'Long wordline ISPP program/erase intervals stall shared dies, coarse FTL Indirection Units (16 KiB IU) trigger Read-Modify-Write (RMW) on 4 KiB writes, and mixing hot/cold host streams inside shared erase blocks forces Garbage Collection to copy valid pages (WAF > 2.5x).',
    mechanism:
      'SSD ASICs hide NAND array latency via 3D multi-level parallelism (Channels x Dies/LUNs x Multi-Plane pipelining + die interleaving + Program/Erase Suspend) and collapse WAF toward 1.0x by isolating co-expiring data lifetimes onto separate erase boundaries.',
    specConstruct:
      'NVMe Base 2.4 FDP (Sec. 8.1.12, FID 1Dh, Logs 20h–23h, PID -> PHNDL -> RUH -> RG -> RU), NVM Cmd Set 1.3 (CDW12.DTYPE=02h, CDW13.DSPEC, NPWG/NPWA), ZNS (CSI 02h, Status B8h–BFh), and OCP DSSD v2.8 (Log C0h SMART-1/SMART-21, NVMe-OPT-7/22, FDPSRG/FDPDP).',
  },
  provenance: {
    status: 'normative-spec',
    requirementLevel: 'conditional',
    specName: 'NVMe Base 2.4, NVM Cmd Set 1.3 & OCP DSSD v2.8',
    sectionRef:
      'NVMe Base 2.4 Sec. 8.1.12 & Logs 20h–23h; NVM Cmd Set 1.3 Sec. 3.3.6 & 5.2.2.2; OCP DSSD v2.8 Sec. 4.6, 4.8.6 & 6.1',
    sourceCitation:
      'NVM Express Base Specification, Rev. 2.4, Sec. 3.2.4, Sec. 5.2.13.1.29–32, Sec. 5.2.30.1.21, Sec. 8.1.12; NVM Express NVM Command Set Specification, Rev. 1.3, Sec. 3.3.6 Figs. 71–72 & Sec. 5.2.2.2 Fig. 123; OCP Datacenter NVMe SSD Specification v2.8, Sec. 4.6 (NVMe-OPT-7/22), Sec. 4.8.6 (SMART-1/SMART-21) & Sec. 6.1 (FDPSRG/FDPDP)',
  },
  geometry: {
    channels: 8,
    diesPerChannel: 2,
    planesPerDie: 2,
    blocksPerPlaneShown: 4,
    pagesPerBlockShown: 8,
    provenance: {
      status: 'implementation-example',
      specName: 'Inside Solid State Drives (2nd Ed.)',
      sectionRef: 'Ch. 1 Sec. 1.4.1 (Fig. 1.5) & Ch. 9 Sec. 9.1.1 (Figs. 9.1–9.2)',
      sourceCitation:
        'Inside Solid State Drives (2nd Ed.), Ch. 1 Sec. 1.4.1 (Fig. 1.5) & Ch. 9 Sec. 9.1.1 (Figs. 9.1–9.2, pp. 250–251)',
      implementationNote:
        'Illustrative 8 Channels x 2 Dies/Channel x 2 Planes/Die (32 concurrent planes, 4 blocks/plane & 8 pages/block visualized) representing enterprise multi-channel superpage striping. Production SSDs vary widely (4–16 channels, up to 16 dies/package, 1–4 planes/die, 256–1,024 wordlines/block) by controller ASIC and 3D NAND die generation.',
    },
  },
  cellModes: [
    {
      id: 'slc',
      label: 'SLC (1b/cell · Cache)',
      bitsPerCell: 1,
      pageTypes: ['Single Page (1b/cell)'],
      tReadUs: 25,
      tProgUs: 200,
      tEraseMs: 10,
      suspendNote:
        'Binary 2-state sensing completes tR in ~25 us and single-pass tPROG in ~200 us. Pausing background GC erase cycles (tBERS ~10 ms) or invoking vendor die-level Erase Suspend lets incoming host reads preempt long erase windows.',
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Ch. 3 Table 3.1 & Ch. 9 Sec. 9.1.3.3',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 3 Table 3.1 ("SLC, MLC, TLC and QLC specifications", p. 53) & Ch. 9 Sec. 9.1.3.3 (p. 255)',
        implementationNote:
          'Textbook illustrative SLC timings (tR=25 us, tPROG=200 us, tBERS=10 ms, ~50k P/E). Actual pseudo-SLC/SLC timings and die-level Erase/Program Suspend pulse-boundary preemption depend on NAND vendor silicon and controller QoS firmware.',
      },
    },
    {
      id: 'tlc',
      label: 'TLC (3b/cell · Main)',
      bitsPerCell: 3,
      pageTypes: ['Lower (LSB)', 'Center (CSB)', 'Upper (MSB)'],
      tReadUs: 85,
      tProgUs: 3000,
      tEraseMs: 10,
      suspendNote:
        '8-state Gray-coded TLC wordlines store Lower (LSB), Center (CSB), and Upper (MSB) pages via 3-stage foggy-fine ISPP (~3,000 us tPROG). Die-level Program Suspend and FTL GC pause (ISSD Sec. 9.1.3.3) preempt ISPP pulses so host reads finish in ~85 us instead of stalling behind full tPROG.',
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Ch. 3 Table 3.1, Ch. 8 Fig. 8.6 & Ch. 9 Sec. 9.1.3.3 / 9.2.4',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 3 Table 3.1 (p. 53), Ch. 8 Fig. 8.6 (Lower/Center/Upper TLC pages), Ch. 9 Sec. 9.1.3.3 (p. 255) & Sec. 9.2.4 (Foggy-Fine TLC programming, p. 270)',
        implementationNote:
          'Textbook representative TLC timings (tR=80–90 us shown as 85 us, tPROG=3,000 us, tBERS=10 ms). Modern 200+ layer enterprise 3D TLC dies exhibit vendor-specific tR/tPROG/tBERS and proprietary Program/Erase Suspend latencies.',
      },
    },
    {
      id: 'qlc',
      label: 'QLC (4b/cell · Dense)',
      bitsPerCell: 4,
      pageTypes: ['Lower', 'Center', 'Upper', 'Top (4th Bit)'],
      tReadUs: 300,
      tProgUs: 15000,
      tEraseMs: 10,
      suspendNote:
        '16 narrow Vth distributions require slow multi-pass ISPP (~15,000 us tPROG) and deeper sensing (~300 us tR). Without aggressive die interleaving across channels and Program/Erase Suspend read preemption, a single QLC program blocks reads on that die for 15 ms.',
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Ch. 3 Table 3.1 & Ch. 9 Sec. 9.1.3.3',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 3 Table 3.1 ("SLC, MLC, TLC and QLC specifications", p. 53) & Ch. 9 Sec. 9.1.3.3 (p. 255)',
        implementationNote:
          'Textbook illustrative QLC timings (tR=300 us, tPROG=15,000 us, tBERS=10 ms, ~1k P/E). Vendor QLC generations vary significantly in 4th-page naming, foggy-fine pass latencies, and Program Suspend granularity.',
      },
    },
  ],
  iuConfigs: [
    {
      id: 'iu-4k-tlc',
      label: '4 KiB Fine IU (TLC)',
      iuBytes: 4096,
      lbaBytes: 4096,
      rmwPenaltyNote:
        '1:1 LBA-to-IU alignment (Identify Namespace NPWG = 0 -> 4 KiB per OCP NVMe-OPT-7). Every 4 KiB host write maps to one complete L2P entry with zero intra-IU Read-Modify-Write penalty, trading higher controller DRAM capacity (~4 B L2P per 4 KiB IU) for unthrottled 4 KiB random write IOPS.',
      ocpCounterRef:
        'OCP DSSD v2.8 Log C0h SMART-21 (Bytes 143:136 Unaligned I/O = 0 for 4 KiB LBAs) & NVMe-OPT-7 (NPWG)',
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.) & OCP DSSD v2.8',
        sectionRef:
          'ISSD Ch. 9 Sec. 9.1.3.2 & Ch. 10 Sec. 10.3.2.3; OCP DSSD v2.8 Sec. 4.6 (NVMe-OPT-7) & Sec. 4.8.6 (SMART-21)',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 9 Sec. 9.1.3.2 (p. 254) & Ch. 10 Sec. 10.3.2.3; OCP Datacenter NVMe SSD Spec v2.8, Sec. 4.6 NVMe-OPT-7 & Sec. 4.8.6 SMART-21 (Bytes 143:136)',
        implementationNote:
          'FTL Indirection Unit (IU) granularity and DRAM L2P sizing are controller microarchitecture choices. OCP DSSD v2.8 normatively requires advertising the chosen IU in Identify Namespace NPWG (NVMe-OPT-7) and tracking IU-unaligned write starts in Log C0h SMART-21 (Bytes 143:136).',
      },
    },
    {
      id: 'iu-16k-qlc',
      label: '16 KiB Coarse IU (QLC)',
      iuBytes: 16384,
      lbaBytes: 4096,
      rmwPenaltyNote:
        '4x smaller DRAM L2P table than 4 KiB IU, but any 4 KiB host write (smaller than NPWG) or IU-unaligned start triggers an FTL Read-Modify-Write (RMW): read the full 16 KiB physical IU from NAND, merge the modified 4 KiB sector in DRAM, and program a new 16 KiB page out-of-place (4x immediate write amplification before GC). OCP NVMe-OPT-22 recommends coalescing adjacent sub-NPWG ranges to avoid RMW.',
      ocpCounterRef:
        'OCP DSSD v2.8 Log C0h SMART-21 (Bytes 143:136 Unaligned I/O — counts IU-unaligned write starts; resets on power cycle) & SMART-1 (Bytes 15:0 Physical Media Units Written)',
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.) & OCP DSSD v2.8',
        sectionRef:
          'ISSD Ch. 9 Sec. 9.1.3.2; OCP DSSD v2.8 Sec. 4.6 (NVMe-OPT-7, NVMe-OPT-22) & Sec. 4.8.6 (SMART-1, SMART-21)',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 9 Sec. 9.1.3.2 (p. 254); OCP Datacenter NVMe SSD Spec v2.8, Sec. 4.6 NVMe-OPT-7/NVMe-OPT-22 & Sec. 4.8.6 SMART-1 (Bytes 15:0) & SMART-21 (Bytes 143:136)',
        implementationNote:
          'Illustrative 16 KiB Coarse IU typical of high-density QLC SSDs (ultra-capacity QLC drives may also use 32 KiB IU to stay within DRAM budgets). Exact IU size is vendor-defined and exposed to hosts via Identify Namespace NPWG (OCP NVMe-OPT-7).',
      },
    },
  ],
  addressSlices: [
    {
      id: 'ppa-block',
      field: 'BLOCK',
      shortLabel: 'BLK',
      bitWidth: 14,
      color: '#7C3AED',
      mapsToAxis: 'block',
      meaning:
        'Physical erase block index within the selected plane (14 bits = up to 16,384 blocks/plane; mapped modulo 4 visible blocks per plane in the 3D array).',
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Ch. 9 Sec. 9.1.1 & Sec. 9.1.3.2',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 9 Sec. 9.1.1 (pp. 250–251) & Sec. 9.1.3.2 (p. 254)',
        implementationNote:
          'Physical Page Address (PPA) bit positions and field widths are internal vendor FTL/ASIC structures not standardized by NVMe; this 32-bit decomposition illustrates typical enterprise superpage striping.',
      },
    },
    {
      id: 'ppa-page',
      field: 'WORDLINE / PAGE',
      shortLabel: 'WL/PG',
      bitWidth: 11,
      color: '#0891B2',
      mapsToAxis: 'page',
      meaning:
        'Sequential wordline & page offset inside the open erase block (11 bits = up to 2,048 pages/block across Lower/Center/Upper TLC/QLC wordlines).',
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Ch. 1 Sec. 1.4.1 & Ch. 9 Sec. 9.1.1',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 1 Sec. 1.4.1 (Fig. 1.5) & Ch. 9 Sec. 9.1.1 (pp. 250–251)',
        implementationNote:
          'Wordline and page bit widths depend on 3D NAND layer count and bits-per-cell (SLC/TLC/QLC); pages within an open block must be programmed in strict wordline order.',
      },
    },
    {
      id: 'ppa-die',
      field: 'DIE / LUN',
      shortLabel: 'DIE',
      bitWidth: 1,
      color: '#D97706',
      mapsToAxis: 'die',
      meaning:
        'Target silicon die / Logical Unit (CE0# / CE1#) on the channel (1 bit = 2 dies/channel), interleaved to overlap ONFI bus transfers with array tPROG.',
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Ch. 9 Sec. 9.1.1 (Figs. 9.1–9.2)',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 9 Sec. 9.1.1 (Figs. 9.1–9.2, pp. 250–251)',
        implementationNote:
          '1-bit Die/LUN slice matches the 2-die/channel visual arena; high-capacity enterprise SSDs use 2–4 bits (4–16 dies per channel/package).',
      },
    },
    {
      id: 'ppa-plane',
      field: 'PLANE',
      shortLabel: 'PLN',
      bitWidth: 1,
      color: '#059669',
      mapsToAxis: 'plane',
      meaning:
        'Target plane inside the selected die (1 bit = 2 planes/die), enabling pipelined multi-plane concurrent read/program/erase operations.',
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Ch. 6 Sec. 6.1 & Ch. 9 Sec. 9.1.1',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 6 Sec. 6.1 (p. 150) & Ch. 9 Sec. 9.1.1 (p. 250)',
        implementationNote:
          '1-bit Plane slice matches 2 planes/die in the arena; modern 3D NAND dies commonly feature 2 or 4 independent planes.',
      },
    },
    {
      id: 'ppa-channel',
      field: 'CHANNEL',
      shortLabel: 'CH',
      bitWidth: 3,
      color: '#2563EB',
      mapsToAxis: 'channel',
      meaning:
        'Dedicated unshared ONFI/Toggle flash bus channel (3 bits = CH 0..7); placing channel bits near the LSB stripes sequential bursts immediately across all 8 buses.',
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Ch. 9 Sec. 9.1.1 (Fig. 9.1)',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 9 Sec. 9.1.1 (Fig. 9.1, p. 250)',
        implementationNote:
          '3-bit Channel slice matches the 8-channel visual array; datacenter ASICs commonly implement 8 or 16 independent flash channels.',
      },
    },
    {
      id: 'ppa-sector',
      field: 'PAGE CHUNK (4K)',
      shortLabel: '4K',
      bitWidth: 2,
      color: '#E11D48',
      mapsToAxis: 'sector',
      meaning:
        'Intra-page 4 KiB codeword chunk selector inside a 16 KiB physical NAND page (2 bits = chunks 0..3; paired with intra-IU offset under 16 KiB Coarse IU).',
      provenance: {
        status: 'implementation-example',
        specName: 'Inside Solid State Drives (2nd Ed.)',
        sectionRef: 'Ch. 1 Sec. 1.4.1 & Ch. 9 Sec. 9.1.3.10',
        sourceCitation:
          'Inside Solid State Drives (2nd Ed.), Ch. 1 Sec. 1.4.1 (16 KiB physical page main + OOB spare) & Ch. 9 Sec. 9.1.3.10 (LDPC codeword chunks)',
        implementationNote:
          'Illustrative 4 x 4 KiB sector framing inside a 16 KiB physical NAND page; exact ECC codeword and column offset framing are controller-specific.',
      },
    },
  ],
  placementModes: [
    {
      id: 'standard-mixed',
      label: 'Standard NVM (Mixed LBA)',
      badge: 'CSI 00h · Device GC',
      wafTypical: '2.2x – 3.5x (Mixed Hot/Cold)',
      tailLatencyNote:
        'Valid Cold pages trapped inside partially-invalidated Hot/Cold superblocks force GC copy-forward cycles that steal NAND channel bandwidth and spike p99/p999 read latency.',
      gcBehavior: 'mixed-swiss-cheese',
      specSummary:
        'Standard NVM Command Set (CSI 00h) exposes a flat random-overwrite LBA space with no host lifetime directives. Device WAF is computed from OCP DSSD v2.8 Log C0h SMART-1 (Bytes 15:0 Physical Media Units Written) divided by NVMe SMART Log 02h Data Units Written.',
      streamMappingNote:
        'Hot and Cold writes stream into the same shared open Superblock (SB 0 / SB 1). Overwriting or trimming Hot LBAs leaves surviving Cold pages scattered ("swiss cheese"), forcing Greedy GC to relocate every valid Cold page before erasing the victim block.',
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'mandatory',
        specName: 'NVM Express NVM Command Set 1.3 & OCP DSSD v2.8',
        sectionRef:
          'NVM Cmd Set 1.3 Sec. 3.3.6 & Sec. 4.1.4.2 (Log 02h); OCP DSSD v2.8 Sec. 4.8.6 SMART-1',
        sourceCitation:
          'NVM Express NVM Command Set Specification, Rev. 1.3, Sec. 3.3.6 (Write) & Sec. 4.1.4.2 (SMART Log 02h Data Units Written); OCP Datacenter NVMe SSD Spec v2.8, Sec. 4.8.6 SMART-1 (Bytes 15:0 Physical Media Units Written)',
      },
    },
    {
      id: 'nvme-fdp',
      label: 'NVMe FDP (Reclaim Units)',
      badge: 'NVMe 2.4 FDP · WAF ~1.0x',
      wafTypical: '1.00x – 1.15x (Isolated RUs)',
      tailLatencyNote:
        'Co-expiring streams invalidate whole Reclaim Units together, avoiding cross-stream GC valid-page migrations and tightening read p999 tail latency.',
      gcBehavior: 'fdp-ru-isolated',
      specSummary:
        'NVMe Base 2.4 Flexible Data Placement (Sec. 8.1.12, FID 1Dh, Logs 20h–23h, I/O Mgmt Recv/Send MO=01h) + NVM Cmd Set 1.3 Write (CDW12.DTYPE=02h, CDW13.DSPEC 16-bit PID = RGID || PHNDL). OCP DSSD v2.8 Sec. 6.1 defines FDPSRG-1..8 (NRG=1, >=8 RUHs), FDPSRG2-1..2 (>=8 Persistently Isolated RUHs), and FDPDP-1..2 (NRG = flash dies). Log 22h reports HBMW, MBMW & MBE directly.',
      streamMappingNote:
        'Hot Stream writes tag DTYPE=02h, PID 0 -> PHNDL 0 -> RUH 0 (RUHT=2h Persistently Isolated) -> RG 0 / RU 0. Cold Stream tags PID 1 -> PHNDL 1 -> RUH 1 -> RG 0 / RU 1. When Hot LBAs are overwritten/deallocated, RU 0 becomes 100% stale and reclaims with 0 valid-page copies (WAF = 1.00x)!',
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'optional',
        specName: 'NVM Express Base 2.4, NVM Cmd Set 1.3 & OCP DSSD v2.8',
        sectionRef:
          'NVMe Base 2.4 Sec. 8.1.12, FID 1Dh, Logs 20h–23h; NVM Cmd Set 1.3 Figs. 71–72; OCP DSSD v2.8 Sec. 6.1 (FDPSRG / FDPSRG2 / FDPDP)',
        sourceCitation:
          'NVM Express Base Specification, Rev. 2.4, Sec. 3.2.4, Sec. 5.2.13.1.29–32 (Logs 20h–23h), Sec. 5.2.30.1.21 (FID 1Dh), Sec. 8.1.12 (pp. 319–327, 506–508, 673–678); NVM Cmd Set 1.3 Sec. 3.3.6 Figs. 71–72; OCP DSSD v2.8 Sec. 6.1 (FDPSRG-1..8, FDPSRG2-1..2, FDPDP-1..2, pp. 216–217)',
      },
    },
    {
      id: 'zns-sequential',
      label: 'ZNS Zones (CSI 02h)',
      badge: 'CSI 02h · Zero Device GC',
      wafTypical: '1.00x Device WAF (Host Reset)',
      tailLatencyNote:
        'Eliminates device-side block Garbage Collection entirely and shrinks L2P mapping metadata, shifting compaction scheduling and explicit Zone Reset to host software.',
      gcBehavior: 'zns-host-sequential',
      specSummary:
        'Zoned Namespace Command Set (CSI 02h, NVMe Base 2.4 Fig. 5, Fig. 337 & Fig. 355 bit 2 ZNSCS; Log BFh Changed Zone List; AEN EFh; Status Codes B8h–BFh including B9h Zone Is Full and BCh Zone Invalid Write). Every zone enforces a strictly sequential Write Pointer (WP) or Zone Append, reclaimed only via explicit host Zone Reset.',
      streamMappingNote:
        'Hot Stream appends sequentially to Zone 0 (advancing WP 0 monotonically); Cold Stream appends to Zone 1 (WP 1). Any out-of-order overwrite below WP aborts with Status BCh (Zone Invalid Write). Host compaction copies live records to a new zone and issues explicit Zone Reset on Zone 0 (0 device GC copies).',
      provenance: {
        status: 'normative-spec',
        requirementLevel: 'conditional',
        specName: 'NVM Express Base 2.4 & ZNS Command Set (CSI 02h)',
        sectionRef:
          'NVMe Base 2.4 Fig. 5, Fig. 31 (Log BFh), Fig. 105 (Status B8h–BFh), Fig. 153 (AEN EFh), Fig. 337 (CSI 02h) & Fig. 355 (ZNSCS)',
        sourceCitation:
          'NVM Express Base Specification, Rev. 2.4, Sec. 2.3.2 Fig. 5, Fig. 31 (Changed Zone List Log BFh), Fig. 105 (ZNS Status Codes B8h–BFh), Fig. 153 (AEN EFh), Fig. 337 (CSI=02h) & Fig. 355 (ZNSCS bit 2)',
      },
    },
  ],
};
