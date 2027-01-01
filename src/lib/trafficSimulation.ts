/**
 * Live Traffic, Packet & FTL/GC Simulation Engine (domain-agnostic).
 *
 * Pure deterministic model driving:
 *  - Animated packet capsules across the 4-pillar system matrix and corridors
 *  - Live FTL/GC Studio workbench (PLP write coalescing buffer, L2P map, 5-step GC machine,
 *    Victim vs. Open 8-page matrix, Standard LBA vs. FDP isolation comparison)
 *  - Bottom floating TrafficControlDock telemetry ticker & Packet Anatomy popover
 *
 * NOTE: All latency, throughput, and WAF figures are illustrative / typical vendor ranges
 * (never claimed as fixed specification mandates). Contains ZERO hardcoded registry IDs.
 */

export type TrafficWorkloadId =
  | 'wl-rand-write-gc'
  | 'wl-fdp-isolated'
  | 'wl-read-suspend'
  | 'wl-oob-health'
  | 'wl-quiet';

export type TrafficNandOp = 'idle' | 'program' | 'read' | 'gc' | 'erase';
export type TrafficGcMode = 'standard' | 'fdp';
export type TrafficGcStage = 'quiescent' | 'select-victim' | 'relocate-valid' | 'update-l2p' | 'erase-free';
export type TrafficPacketPlane = 'data' | 'control' | 'oob' | 'gc';
export type TrafficPageKind = 'valid' | 'stale' | 'free' | 'program' | 'read' | 'gc' | 'erase';

export type TrafficColIndex = 0 | 1 | 2 | 3;

export interface TrafficWorkloadMeta {
  id: TrafficWorkloadId;
  shortLabel: string;
  label: string;
  description: string;
  accentColor: string;
  defaultGcMode: TrafficGcMode;
  plane: TrafficPacketPlane;
  tickCount: number;
}

export interface TrafficPacketSpec {
  id: string;
  /** Short capsule badge displayed flying along the wire (<= 14 chars). */
  badge: string;
  plane: TrafficPacketPlane;
  /** Source column index (0 = Host, 1 = PCIe, 2 = SSD & FTL, 3 = NAND). */
  fromCol: TrafficColIndex;
  /** Destination column index (0..3). */
  toCol: TrafficColIndex;
  /** True when packet travels across the bottom OOB & Power rail. */
  isOobRail?: boolean;
  /** 0..1 progress offset within the tick loop. */
  phaseOffset: number;
  /** Visual color hex. */
  color: string;
}

export interface TrafficPacketAnatomyField {
  label: string;
  value: string;
  note: string;
}

export interface TrafficPacketAnatomy {
  headerTitle: string;
  planeLabel: string;
  protocolSummary: string;
  fields: ReadonlyArray<TrafficPacketAnatomyField>;
}

export interface TrafficL2pRow {
  lbaHex: string;
  tagLabel: string;
  lifetimeColor: string;
  oldPba: string;
  newPba: string;
  status: 'steady' | 'written' | 'relocated' | 'invalidated' | 'read';
}

export interface TrafficTelemetrySnapshot {
  iopsLabel: string;
  bwLabel: string;
  latencyLabel: string;
  wafValue: number;
  wafLabel: string;
  opFreePct: number;
  programSuspendActive: boolean;
  rangeNote: string;
}

export interface TrafficTickSnapshot {
  workloadId: TrafficWorkloadId;
  tickIndex: number;
  tickCount: number;
  stageHeadline: string;
  stageCaption: string;
  nandOp: TrafficNandOp;
  gcMode: TrafficGcMode;
  gcStage: TrafficGcStage;
  packets: ReadonlyArray<TrafficPacketSpec>;
  activePacketAnatomy: TrafficPacketAnatomy;
  writeBufferFillPct: number;
  writeBufferHint: string;
  l2pRows: ReadonlyArray<TrafficL2pRow>;
  /** 8-page Victim Block matrix (P0..P7) */
  victimBlockPages: ReadonlyArray<TrafficPageKind>;
  /** 8-page Open Block matrix (P0..P7) */
  openBlockPages: ReadonlyArray<TrafficPageKind>;
  /** Indices of pages currently relocating from Victim -> Open (when active). */
  relocatingPairs: ReadonlyArray<{ from: number; to: number }>;
  /** Highlighted pillar column indices during this tick. */
  activeCols: ReadonlyArray<TrafficColIndex>;
  /** True when the OOB bottom rail carries active frames this tick. */
  oobRailActive: boolean;
  telemetry: TrafficTelemetrySnapshot;
}

export interface TrafficWorkloadSummary {
  workloadId: TrafficWorkloadId;
  peakWaf: number;
  relocatedPerBlock: number;
  stalePerBlock: number;
  hostFreedPerBlock: number;
  summaryLine: string;
}

export const TRAFFIC_WORKLOAD_LIST: ReadonlyArray<TrafficWorkloadMeta> = [
  {
    id: 'wl-rand-write-gc',
    shortLabel: 'Rand GC',
    label: 'Random Write & GC Storm',
    description: 'Mixed-lifetime overwrites fragment erase blocks, triggering background relocation and higher WAF.',
    accentColor: '#F59E0B',
    defaultGcMode: 'standard',
    plane: 'gc',
    tickCount: 8,
  },
  {
    id: 'wl-fdp-isolated',
    shortLabel: 'FDP',
    label: 'FDP Lifetime-Isolated Writes',
    description: 'Placement tags group same-lifetime pages into dedicated reclaim units so GC drops to ~1.0x WAF.',
    accentColor: '#059669',
    defaultGcMode: 'fdp',
    plane: 'data',
    tickCount: 8,
  },
  {
    id: 'wl-read-suspend',
    shortLabel: 'Read+Susp',
    label: 'Read Preempts Write (Suspend)',
    description: 'Urgent host read triggers Program Suspend on an active NAND die to protect tail read latency.',
    accentColor: '#0891B2',
    defaultGcMode: 'standard',
    plane: 'data',
    tickCount: 8,
  },
  {
    id: 'wl-oob-health',
    shortLabel: 'OOB',
    label: 'Out-of-Band Telemetry Poll',
    description: 'BMC polls thermal, power, and extended SMART health metrics over SMBus/I2C & MCTP sideband.',
    accentColor: '#D97706',
    defaultGcMode: 'standard',
    plane: 'oob',
    tickCount: 8,
  },
  {
    id: 'wl-quiet',
    shortLabel: 'Quiet',
    label: 'Quiescent / Idle Array',
    description: 'Zero active commands or background compaction. Baseline view for calm inspection.',
    accentColor: '#64748B',
    defaultGcMode: 'standard',
    plane: 'control',
    tickCount: 8,
  },
];

export const TRAFFIC_GC_STAGES: ReadonlyArray<{
  id: TrafficGcStage;
  step: number;
  label: string;
  shortDesc: string;
}> = [
  { id: 'quiescent', step: 1, label: 'Monitor OP', shortDesc: 'Watch free block pool' },
  { id: 'select-victim', step: 2, label: 'Pick Victim', shortDesc: 'Most stale pages wins' },
  { id: 'relocate-valid', step: 3, label: 'Copy Valid', shortDesc: 'Read & rewrite live data' },
  { id: 'update-l2p', step: 4, label: 'Patch L2P', shortDesc: 'Atomic DRAM map swap' },
  { id: 'erase-free', step: 5, label: 'Erase Block', shortDesc: 'Return to free pool' },
];

const RANGE_NOTE = 'illustrative typical range (vendor-specific)';

export function getTrafficWorkloadMeta(workloadId: TrafficWorkloadId): TrafficWorkloadMeta {
  return TRAFFIC_WORKLOAD_LIST.find((w) => w.id === workloadId) ?? TRAFFIC_WORKLOAD_LIST[0];
}

function buildRandWriteGcTick(tick: number): TrafficTickSnapshot {
  const ticks: TrafficTickSnapshot[] = [
    {
      workloadId: 'wl-rand-write-gc',
      tickIndex: 0,
      tickCount: 8,
      stageHeadline: 'Host issues 4 KiB random overwrite batch',
      stageCaption: '64B Write SQEs + doorbell write cross PCIe; mixed hot & cold LBAs enter the write pipeline.',
      nandOp: 'idle',
      gcMode: 'standard',
      gcStage: 'quiescent',
      packets: [
        { id: 'rw0-sq', badge: 'WR SQE 64B', plane: 'control', fromCol: 0, toCol: 1, phaseOffset: 0.0, color: '#2563EB' },
        { id: 'rw0-db', badge: 'SQ DB MMIO', plane: 'control', fromCol: 1, toCol: 2, phaseOffset: 0.35, color: '#0891B2' },
      ],
      activePacketAnatomy: {
        headerTitle: '64B Write Submission Queue Entry',
        planeLabel: 'In-Band Data / Control',
        protocolSummary: 'PCIe MWr TLP rings Tail Doorbell; Controller fetches 64B SQE via DMA.',
        fields: [
          { label: 'CDW0.OPC', value: '0x01', note: 'Write command opcode' },
          { label: 'CDW10..11', value: 'SLBA 0x0048A0', note: 'Random 4 KiB target LBA' },
          { label: 'CDW12.NLB', value: '0 (1 block)', note: '4 KiB transfer length' },
          { label: 'PRP1 / SGL', value: '0x7F10_2000', note: 'Host pinned DMA page pointer' },
        ],
      },
      writeBufferFillPct: 58,
      writeBufferHint: 'PLP-backed coalescing DRAM buffer filling with mixed hot/cold updates',
      l2pRows: [
        { lbaHex: '0x0048A0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P0', newPba: 'WB:01', status: 'written' },
        { lbaHex: '0x019C20', tagLabel: 'COLD', lifetimeColor: '#3B82F6', oldPba: 'B0:P1', newPba: 'B0:P1', status: 'steady' },
        { lbaHex: '0x0021E0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P2', newPba: 'WB:02', status: 'invalidated' },
        { lbaHex: '0x031100', tagLabel: 'WARM', lifetimeColor: '#F59E0B', oldPba: 'B0:P3', newPba: 'B0:P3', status: 'steady' },
      ],
      victimBlockPages: ['valid', 'valid', 'stale', 'valid', 'stale', 'valid', 'stale', 'stale'],
      openBlockPages: ['free', 'free', 'free', 'free', 'free', 'free', 'free', 'free'],
      relocatingPairs: [],
      activeCols: [0, 1, 2],
      oobRailActive: false,
      telemetry: {
        iopsLabel: '245K IOPS',
        bwLabel: '1.0 GB/s',
        latencyLabel: '~85 µs',
        wafValue: 1.9,
        wafLabel: '1.9×',
        opFreePct: 14,
        programSuspendActive: false,
        rangeNote: RANGE_NOTE,
      },
    },
    {
      workloadId: 'wl-rand-write-gc',
      tickIndex: 1,
      tickCount: 8,
      stageHeadline: 'DMA payload lands in PLP write buffer',
      stageCaption: 'Controller pulls 4 KiB pages into battery/cap-backed DRAM; old LBA copies become stale.',
      nandOp: 'program',
      gcMode: 'standard',
      gcStage: 'quiescent',
      packets: [
        { id: 'rw1-dma', badge: 'DMA 4KiB', plane: 'data', fromCol: 0, toCol: 2, phaseOffset: 0.1, color: '#2563EB' },
        { id: 'rw1-onfi', badge: 'ONFI PROG', plane: 'data', fromCol: 2, toCol: 3, phaseOffset: 0.45, color: '#3B82F6' },
      ],
      activePacketAnatomy: {
        headerTitle: 'PCIe Completion TLP (DMA Read Data)',
        planeLabel: 'In-Band Data Path',
        protocolSummary: '4 KiB host data streamed in 256B/512B MPS TLPs into controller write buffer.',
        fields: [
          { label: 'TLP Type', value: 'CplD', note: 'Completion with data payload' },
          { label: 'MPS Chunk', value: '512 B × 8', note: 'Segmented across link credits' },
          { label: 'Integrity', value: 'CRC-16 + LDPC', note: 'Inline PI guard check + parity prep' },
          { label: 'Buffer', value: 'PLP DRAM', note: 'Hold-up caps protect dirty data' },
        ],
      },
      writeBufferFillPct: 82,
      writeBufferHint: 'Write buffer nearing flush watermark — triggering NAND page program',
      l2pRows: [
        { lbaHex: '0x0048A0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P0', newPba: 'B2:P4', status: 'written' },
        { lbaHex: '0x019C20', tagLabel: 'COLD', lifetimeColor: '#3B82F6', oldPba: 'B0:P1', newPba: 'B0:P1', status: 'steady' },
        { lbaHex: '0x0021E0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P2', newPba: 'B2:P5', status: 'written' },
        { lbaHex: '0x031100', tagLabel: 'WARM', lifetimeColor: '#F59E0B', oldPba: 'B0:P3', newPba: 'B0:P3', status: 'steady' },
      ],
      victimBlockPages: ['stale', 'valid', 'stale', 'valid', 'stale', 'stale', 'stale', 'stale'],
      openBlockPages: ['program', 'free', 'free', 'free', 'free', 'free', 'free', 'free'],
      relocatingPairs: [],
      activeCols: [1, 2, 3],
      oobRailActive: false,
      telemetry: {
        iopsLabel: '238K IOPS',
        bwLabel: '1.0 GB/s',
        latencyLabel: '~92 µs',
        wafValue: 2.0,
        wafLabel: '2.0×',
        opFreePct: 11,
        programSuspendActive: false,
        rangeNote: RANGE_NOTE,
      },
    },
    {
      workloadId: 'wl-rand-write-gc',
      tickIndex: 2,
      tickCount: 8,
      stageHeadline: 'Free pool dips low — FTL picks Victim Block 0',
      stageCaption: '4 of 8 pages are stale, and 4 live pages (P1, P3, P5, P7) are trapped inside Block 0 (marginal WAF = 8/4 = 2.00×).',
      nandOp: 'gc',
      gcMode: 'standard',
      gcStage: 'select-victim',
      packets: [
        { id: 'rw2-ftl', badge: 'GC SCAN', plane: 'gc', fromCol: 2, toCol: 3, phaseOffset: 0.2, color: '#F59E0B' },
      ],
      activePacketAnatomy: {
        headerTitle: 'FTL Victim Selection Descriptor',
        planeLabel: 'Internal FTL / GC',
        protocolSummary: 'Greedy / cost-benefit scan ranks erase blocks by invalidation ratio & age.',
        fields: [
          { label: 'Victim SB', value: 'Block 0', note: '4/8 stale pages (50% invalid)' },
          { label: 'Live Trapped', value: '4 pages', note: 'P1, P3, P5, P7 must relocate' },
          { label: 'Free Pool', value: '9% OP', note: 'Below background GC threshold' },
          { label: 'Marginal WAF', value: '8 / 4 = 2.00×', note: 'Host freed = 4, moved = 4' },
        ],
      },
      writeBufferFillPct: 76,
      writeBufferHint: 'Host writes throttled briefly as GC reserves Open Block 1 write bandwidth (PLP caps OK)',
      l2pRows: [
        { lbaHex: '0x0048A0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P0', newPba: 'B2:P4', status: 'invalidated' },
        { lbaHex: '0x019C20', tagLabel: 'COLD', lifetimeColor: '#3B82F6', oldPba: 'B0:P1', newPba: 'PENDING', status: 'steady' },
        { lbaHex: '0x0021E0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P2', newPba: 'B2:P5', status: 'invalidated' },
        { lbaHex: '0x031100', tagLabel: 'WARM', lifetimeColor: '#F59E0B', oldPba: 'B0:P3', newPba: 'PENDING', status: 'steady' },
      ],
      victimBlockPages: ['stale', 'gc', 'stale', 'gc', 'stale', 'gc', 'stale', 'gc'],
      openBlockPages: ['free', 'free', 'free', 'free', 'free', 'free', 'free', 'free'],
      relocatingPairs: [{ from: 1, to: 0 }, { from: 3, to: 1 }, { from: 5, to: 2 }, { from: 7, to: 3 }],
      activeCols: [2, 3],
      oobRailActive: false,
      telemetry: {
        iopsLabel: '185K IOPS',
        bwLabel: '0.8 GB/s',
        latencyLabel: '~140 µs',
        wafValue: 2.0,
        wafLabel: '2.00×',
        opFreePct: 9,
        programSuspendActive: false,
        rangeNote: RANGE_NOTE,
      },
    },
    {
      workloadId: 'wl-rand-write-gc',
      tickIndex: 3,
      tickCount: 8,
      stageHeadline: 'GC relocates 4 live pages → Open Block 1 (WAF 2.00×)',
      stageCaption: 'With 4/8 stale and 4/8 valid pages, reclaiming Block 0 writes 8 NAND pages to free 4 host pages (8/4 = 2.00×).',
      nandOp: 'gc',
      gcMode: 'standard',
      gcStage: 'relocate-valid',
      packets: [
        { id: 'rw3-rd', badge: 'GC RD P1,3,5,7', plane: 'gc', fromCol: 3, toCol: 2, phaseOffset: 0.0, color: '#F59E0B' },
        { id: 'rw3-wr', badge: 'GC REWRITE', plane: 'gc', fromCol: 2, toCol: 3, phaseOffset: 0.45, color: '#D97706' },
        { id: 'rw3-h', badge: 'WR SQE 64B', plane: 'data', fromCol: 0, toCol: 1, phaseOffset: 0.25, color: '#2563EB' },
      ],
      activePacketAnatomy: {
        headerTitle: 'Internal GC Relocation Copyback',
        planeLabel: 'Internal FTL / GC',
        protocolSummary: '4 live pages are sensed through LDPC ECC and re-programmed into Open Block 1.',
        fields: [
          { label: 'Source', value: 'B0:P1,3,5,7', note: '4 live pages in victim block' },
          { label: 'Target', value: 'B1:P0–P3', note: 'Sequential rewrite to open block' },
          { label: 'ECC Pass', value: 'Hard LDPC OK', note: 'Corrected before rewrite' },
          { label: 'Marginal WAF', value: '8 / 4 = 2.00×', note: 'Exact (host + GC) / host' },
        ],
      },
      writeBufferFillPct: 89,
      writeBufferHint: 'Contention peak: GC rewrites share ONFI channels with incoming DRAM writes (PLP caps OK)',
      l2pRows: [
        { lbaHex: '0x0048A0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P0', newPba: 'B2:P4', status: 'invalidated' },
        { lbaHex: '0x019C20', tagLabel: 'COLD', lifetimeColor: '#3B82F6', oldPba: 'B0:P1', newPba: 'B1:P0', status: 'relocated' },
        { lbaHex: '0x0021E0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P2', newPba: 'B2:P5', status: 'invalidated' },
        { lbaHex: '0x031100', tagLabel: 'WARM', lifetimeColor: '#F59E0B', oldPba: 'B0:P3', newPba: 'B1:P1', status: 'relocated' },
        { lbaHex: '0x041200', tagLabel: 'COLD', lifetimeColor: '#3B82F6', oldPba: 'B0:P5', newPba: 'B1:P2', status: 'relocated' },
        { lbaHex: '0x052400', tagLabel: 'WARM', lifetimeColor: '#F59E0B', oldPba: 'B0:P7', newPba: 'B1:P3', status: 'relocated' },
      ],
      victimBlockPages: ['stale', 'gc', 'stale', 'gc', 'stale', 'gc', 'stale', 'gc'],
      openBlockPages: ['gc', 'gc', 'gc', 'gc', 'free', 'free', 'free', 'free'],
      relocatingPairs: [{ from: 1, to: 0 }, { from: 3, to: 1 }, { from: 5, to: 2 }, { from: 7, to: 3 }],
      activeCols: [0, 1, 2, 3],
      oobRailActive: false,
      telemetry: {
        iopsLabel: '142K IOPS',
        bwLabel: '0.6 GB/s',
        latencyLabel: '~260 µs',
        wafValue: 2.0,
        wafLabel: '2.00×',
        opFreePct: 8,
        programSuspendActive: false,
        rangeNote: RANGE_NOTE,
      },
    },
    {
      workloadId: 'wl-rand-write-gc',
      tickIndex: 4,
      tickCount: 8,
      stageHeadline: 'FTL atomically swaps L2P entries to Open Block 1',
      stageCaption: 'Both moved LBAs now point to B1:P0 / B1:P1 in LPDDR5 DRAM and journal checkpoint.',
      nandOp: 'gc',
      gcMode: 'standard',
      gcStage: 'update-l2p',
      packets: [
        { id: 'rw4-l2p', badge: 'L2P COMMIT', plane: 'control', fromCol: 2, toCol: 2, phaseOffset: 0.15, color: '#0891B2' },
        { id: 'rw4-cq', badge: 'CQE 16B', plane: 'control', fromCol: 2, toCol: 0, phaseOffset: 0.5, color: '#059669' },
      ],
      activePacketAnatomy: {
        headerTitle: 'Atomic L2P Indirection Table Swap',
        planeLabel: 'FTL Control Plane',
        protocolSummary: 'Updates DRAM L2P slots & logs delta to PLP-protected metadata journal.',
        fields: [
          { label: '0x019C20', value: 'B0:P1 → B1:P0', note: 'Cold page relocated safely' },
          { label: '0x031100', value: 'B0:P3 → B1:P1', note: 'Warm page relocated safely' },
          { label: 'Victim State', value: '0 live pages', note: 'Safe for whole-block erase' },
          { label: 'Durability', value: 'Journal + PLP', note: 'Crash-consistent mapping' },
        ],
      },
      writeBufferFillPct: 68,
      writeBufferHint: 'L2P swap committed; draining buffered writes after relocation completes',
      l2pRows: [
        { lbaHex: '0x0048A0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P0', newPba: 'B2:P4', status: 'steady' },
        { lbaHex: '0x019C20', tagLabel: 'COLD', lifetimeColor: '#3B82F6', oldPba: 'B0:P1', newPba: 'B1:P0', status: 'relocated' },
        { lbaHex: '0x0021E0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P2', newPba: 'B2:P5', status: 'steady' },
        { lbaHex: '0x031100', tagLabel: 'WARM', lifetimeColor: '#F59E0B', oldPba: 'B0:P3', newPba: 'B1:P1', status: 'relocated' },
      ],
      victimBlockPages: ['stale', 'stale', 'stale', 'stale', 'stale', 'stale', 'stale', 'stale'],
      openBlockPages: ['valid', 'valid', 'free', 'free', 'free', 'free', 'free', 'free'],
      relocatingPairs: [],
      activeCols: [1, 2, 3],
      oobRailActive: false,
      telemetry: {
        iopsLabel: '168K IOPS',
        bwLabel: '0.7 GB/s',
        latencyLabel: '~190 µs',
        wafValue: 2.3,
        wafLabel: '2.3×',
        opFreePct: 9,
        programSuspendActive: false,
        rangeNote: RANGE_NOTE,
      },
    },
    {
      workloadId: 'wl-rand-write-gc',
      tickIndex: 5,
      tickCount: 8,
      stageHeadline: 'Whole-Block Erase (tBERS ~3–15 ms) clears Block 0',
      stageCaption: 'All 8 pages discharge back to ER state simultaneously — NAND never erases a single page.',
      nandOp: 'erase',
      gcMode: 'standard',
      gcStage: 'erase-free',
      packets: [
        { id: 'rw5-er', badge: 'BLK ERASE', plane: 'gc', fromCol: 2, toCol: 3, phaseOffset: 0.2, color: '#8B5CF6' },
      ],
      activePacketAnatomy: {
        headerTitle: 'ONFI Block Erase Command Sequence',
        planeLabel: 'NAND Physical Media',
        protocolSummary: 'High erase pulse pulls trapped electrons out of the nitride layer across Block 0.',
        fields: [
          { label: 'Duration', value: '~3–15 ms', note: 'Typical TLC tBERS range' },
          { label: 'Granularity', value: 'Whole block', note: 'Cannot erase individual pages' },
          { label: 'Wear Cost', value: '+1 P/E cycle', note: 'TLC endurance ~3K–10K P/E' },
          { label: 'Outcome', value: '8 free pages', note: 'Block returns to free pool' },
        ],
      },
      writeBufferFillPct: 52,
      writeBufferHint: 'Block 0 erasing — free block headroom rebounding immediately afterward',
      l2pRows: [
        { lbaHex: '0x0048A0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P0', newPba: 'B2:P4', status: 'steady' },
        { lbaHex: '0x019C20', tagLabel: 'COLD', lifetimeColor: '#3B82F6', oldPba: 'B0:P1', newPba: 'B1:P0', status: 'steady' },
        { lbaHex: '0x0021E0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P2', newPba: 'B2:P5', status: 'steady' },
        { lbaHex: '0x031100', tagLabel: 'WARM', lifetimeColor: '#F59E0B', oldPba: 'B0:P3', newPba: 'B1:P1', status: 'steady' },
      ],
      victimBlockPages: ['erase', 'erase', 'erase', 'erase', 'erase', 'erase', 'erase', 'erase'],
      openBlockPages: ['valid', 'valid', 'free', 'free', 'free', 'free', 'free', 'free'],
      relocatingPairs: [],
      activeCols: [2, 3],
      oobRailActive: false,
      telemetry: {
        iopsLabel: '198K IOPS',
        bwLabel: '0.8 GB/s',
        latencyLabel: '~130 µs',
        wafValue: 1.9,
        wafLabel: '1.9×',
        opFreePct: 16,
        programSuspendActive: false,
        rangeNote: RANGE_NOTE,
      },
    },
    {
      workloadId: 'wl-rand-write-gc',
      tickIndex: 6,
      tickCount: 8,
      stageHeadline: 'Erased Block 0 rejoins free pool; host burst resumes',
      stageCaption: 'OP rises back toward 18%; controller resumes full-speed write coalescing & CQE posts.',
      nandOp: 'program',
      gcMode: 'standard',
      gcStage: 'quiescent',
      packets: [
        { id: 'rw6-dma', badge: 'DMA 4KiB', plane: 'data', fromCol: 0, toCol: 2, phaseOffset: 0.05, color: '#2563EB' },
        { id: 'rw6-onfi', badge: 'ONFI PROG', plane: 'data', fromCol: 2, toCol: 3, phaseOffset: 0.35, color: '#3B82F6' },
        { id: 'rw6-cq', badge: 'CQE 16B', plane: 'control', fromCol: 2, toCol: 0, phaseOffset: 0.65, color: '#059669' },
      ],
      activePacketAnatomy: {
        headerTitle: '16B Completion Queue Entry (CQE)',
        planeLabel: 'Control Completion',
        protocolSummary: 'Controller writes 16B CQE into host DRAM & flips Phase Tag (P) bit.',
        fields: [
          { label: 'DW2.SQHD', value: '0x001A', note: 'Updated submission queue head' },
          { label: 'DW3.CID', value: '0x0042', note: 'Matches host command ID' },
          { label: 'DW3.P', value: '1 (flipped)', note: 'Phase tag signals valid CQE' },
          { label: 'Status', value: '0x0000 OK', note: 'No media or timeout errors' },
        ],
      },
      writeBufferFillPct: 44,
      writeBufferHint: 'Write buffer draining cleanly into freshly reclaimed NAND pages',
      l2pRows: [
        { lbaHex: '0x0048A0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B2:P4', newPba: 'B1:P2', status: 'written' },
        { lbaHex: '0x019C20', tagLabel: 'COLD', lifetimeColor: '#3B82F6', oldPba: 'B1:P0', newPba: 'B1:P0', status: 'steady' },
        { lbaHex: '0x0021E0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B2:P5', newPba: 'B2:P5', status: 'steady' },
        { lbaHex: '0x031100', tagLabel: 'WARM', lifetimeColor: '#F59E0B', oldPba: 'B1:P1', newPba: 'B1:P1', status: 'steady' },
      ],
      victimBlockPages: ['free', 'free', 'free', 'free', 'free', 'free', 'free', 'free'],
      openBlockPages: ['valid', 'valid', 'program', 'free', 'free', 'free', 'free', 'free'],
      relocatingPairs: [],
      activeCols: [0, 1, 2, 3],
      oobRailActive: false,
      telemetry: {
        iopsLabel: '262K IOPS',
        bwLabel: '1.1 GB/s',
        latencyLabel: '~78 µs',
        wafValue: 1.7,
        wafLabel: '1.7×',
        opFreePct: 18,
        programSuspendActive: false,
        rangeNote: RANGE_NOTE,
      },
    },
    {
      workloadId: 'wl-rand-write-gc',
      tickIndex: 7,
      tickCount: 8,
      stageHeadline: 'Cycle repeats — mixed hot/cold data re-fragments blocks',
      stageCaption: 'Without placement hints, hot overwrites trap cold pages again, sustaining ~1.6–2.6× WAF.',
      nandOp: 'read',
      gcMode: 'standard',
      gcStage: 'quiescent',
      packets: [
        { id: 'rw7-rd', badge: 'RD CplD', plane: 'data', fromCol: 3, toCol: 0, phaseOffset: 0.15, color: '#059669' },
        { id: 'rw7-wr', badge: 'WR SQE 64B', plane: 'control', fromCol: 0, toCol: 2, phaseOffset: 0.5, color: '#2563EB' },
      ],
      activePacketAnatomy: {
        headerTitle: 'WAF Penalty Summary (Mixed Lifetimes)',
        planeLabel: 'FTL Endurance Metric',
        protocolSummary: 'Every relocated page consumes both flash endurance (P/E) and write bandwidth.',
        fields: [
          { label: 'WAF Formula', value: '(Host + GC) / Host', note: '1.0× is ideal zero-relocation' },
          { label: 'Standard LBA', value: '~1.6–2.6×', note: 'Typical mixed random overwrite' },
          { label: 'Mitigation', value: 'Try FDP Mode', note: 'Separates lifetimes per RUH' },
          { label: 'OCP Metric', value: 'Log C0h WAF', note: 'Compare host vs. media writes' },
        ],
      },
      writeBufferFillPct: 50,
      writeBufferHint: 'Balanced read/write phase before next GC reclaim window',
      l2pRows: [
        { lbaHex: '0x0048A0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B1:P2', newPba: 'B1:P2', status: 'steady' },
        { lbaHex: '0x019C20', tagLabel: 'COLD', lifetimeColor: '#3B82F6', oldPba: 'B1:P0', newPba: 'B1:P0', status: 'read' },
        { lbaHex: '0x0021E0', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B2:P5', newPba: 'B2:P5', status: 'steady' },
        { lbaHex: '0x031100', tagLabel: 'WARM', lifetimeColor: '#F59E0B', oldPba: 'B1:P1', newPba: 'B1:P1', status: 'steady' },
      ],
      victimBlockPages: ['free', 'free', 'free', 'free', 'free', 'free', 'free', 'free'],
      openBlockPages: ['read', 'valid', 'valid', 'free', 'free', 'free', 'free', 'free'],
      relocatingPairs: [],
      activeCols: [0, 1, 2, 3],
      oobRailActive: false,
      telemetry: {
        iopsLabel: '250K IOPS',
        bwLabel: '1.0 GB/s',
        latencyLabel: '~82 µs',
        wafValue: 1.6,
        wafLabel: '1.6×',
        opFreePct: 17,
        programSuspendActive: false,
        rangeNote: RANGE_NOTE,
      },
    },
  ];
  return ticks[tick % ticks.length]!;
}

function buildFdpIsolatedTick(tick: number): TrafficTickSnapshot {
  const stageMap: TrafficGcStage[] = [
    'quiescent',
    'quiescent',
    'select-victim',
    'select-victim',
    'update-l2p',
    'erase-free',
    'quiescent',
    'quiescent',
  ];
  const ops: TrafficNandOp[] = ['program', 'program', 'gc', 'gc', 'idle', 'erase', 'program', 'read'];
  const idx = tick % 8;
  const isErase = idx === 5;
  const isReclaim = idx === 2 || idx === 3;
  const headlines = [
    'Host tags writes with FDP Placement ID (PID → RUH 0)',
    'Same-lifetime HOT pages stream into dedicated Reclaim Unit 0',
    'RU 0 fills & invalidates together — 8/8 pages stale',
    'Zero valid pages trapped — 0 relocations required!',
    'L2P pointers already updated; RU 0 marked ready for erase',
    'Whole-Block Erase clears RU 0 cleanly (WAF ≈ 1.00×)',
    'Fresh RU returns to pool; full bandwidth stays on host I/O',
    'Read hits clean COLD reclaim unit with zero GC contention',
  ];
  const captions = [
    'CDW12.DTYPE=02h + CDW13.DSPEC carries the Placement Identifier directing data to its RUH.',
    'Because COLD data goes to RUH 1, HOT overwrites never mix with long-lived records.',
    'Application rotates/overwrites the entire hot segment; all 8 pages invalidate together.',
    'Unlike standard LBA writes, FDP skips copying live pages completely (WAF stays ~1.00–1.04×).',
    'No relocation writes or extra DRAM L2P churn needed during reclaim.',
    'Erase pulse (tBERS ~3–15 ms) restores a full clean block directly to the free pool.',
    'SSD sustains near-peak write IOPS and lower P/E wear across the device lifetime.',
    'Host read latency remains deterministic because background GC is nearly idle.',
  ];
  const victimPages: TrafficPageKind[] = isErase
    ? ['erase', 'erase', 'erase', 'erase', 'erase', 'erase', 'erase', 'erase']
    : idx <= 1
      ? ['valid', 'valid', 'program', 'stale', 'stale', 'stale', 'stale', 'stale']
      : idx >= 6
        ? ['free', 'free', 'free', 'free', 'free', 'free', 'free', 'free']
        : ['stale', 'stale', 'stale', 'stale', 'stale', 'stale', 'stale', 'stale'];

  const openPages: TrafficPageKind[] =
    idx === 7
      ? ['read', 'valid', 'valid', 'free', 'free', 'free', 'free', 'free']
      : idx >= 5
        ? ['valid', 'valid', 'program', 'free', 'free', 'free', 'free', 'free']
        : ['valid', 'valid', 'free', 'free', 'free', 'free', 'free', 'free'];

  const packets: TrafficPacketSpec[] =
    idx === 5
      ? [{ id: `fdp-${idx}-er`, badge: 'RU ERASE', plane: 'gc', fromCol: 2, toCol: 3, phaseOffset: 0.2, color: '#8B5CF6' }]
      : idx === 7
        ? [
            { id: `fdp-${idx}-rd`, badge: 'RD RUH1', plane: 'data', fromCol: 3, toCol: 0, phaseOffset: 0.1, color: '#059669' },
            { id: `fdp-${idx}-cq`, badge: 'CQE 16B', plane: 'control', fromCol: 2, toCol: 0, phaseOffset: 0.55, color: '#0891B2' },
          ]
        : [
            { id: `fdp-${idx}-sq`, badge: 'WR PID=0', plane: 'data', fromCol: 0, toCol: 2, phaseOffset: 0.05, color: '#059669' },
            { id: `fdp-${idx}-onfi`, badge: 'RUH0 STREAM', plane: 'data', fromCol: 2, toCol: 3, phaseOffset: 0.4, color: '#10B981' },
          ];

  return {
    workloadId: 'wl-fdp-isolated',
    tickIndex: idx,
    tickCount: 8,
    stageHeadline: headlines[idx]!,
    stageCaption: captions[idx]!,
    nandOp: ops[idx]!,
    gcMode: 'fdp',
    gcStage: stageMap[idx]!,
    packets,
    activePacketAnatomy: {
      headerTitle: 'NVMe Write SQE with FDP Placement Directive',
      planeLabel: 'In-Band Data + FDP Hint',
      protocolSummary: 'CDW12.DTYPE=02h routes data to the Reclaim Unit Handle selected by CDW13.DSPEC.',
      fields: [
        { label: 'CDW12.DTYPE', value: '02h (PID)', note: 'Placement Directive enabled' },
        { label: 'CDW13.DSPEC', value: 'PID 0x0000', note: 'Maps to HOT Reclaim Unit Handle' },
        { label: 'Relocated', value: isReclaim ? '0 / 8 pages' : '0 pages', note: 'All pages share same lifetime' },
        { label: 'Est. WAF', value: '1.00–1.04×', note: 'Near-ideal zero-GC amplification' },
      ],
    },
    writeBufferFillPct: idx === 5 ? 36 : 54,
    writeBufferHint: 'Dedicated stream buffer per RUH keeps hot & cold pages physically isolated',
    l2pRows: [
      { lbaHex: '0x0048A0', tagLabel: 'RUH0', lifetimeColor: '#059669', oldPba: 'RU0:P0', newPba: idx >= 2 ? 'STALE' : 'RU0:P0', status: idx >= 2 ? 'invalidated' : 'written' },
      { lbaHex: '0x0048A8', tagLabel: 'RUH0', lifetimeColor: '#059669', oldPba: 'RU0:P1', newPba: idx >= 2 ? 'STALE' : 'RU0:P1', status: idx >= 2 ? 'invalidated' : 'written' },
      { lbaHex: '0x091000', tagLabel: 'RUH1', lifetimeColor: '#3B82F6', oldPba: 'RU1:P0', newPba: 'RU1:P0', status: idx === 7 ? 'read' : 'steady' },
      { lbaHex: '0x091008', tagLabel: 'RUH1', lifetimeColor: '#3B82F6', oldPba: 'RU1:P1', newPba: 'RU1:P1', status: 'steady' },
    ],
    victimBlockPages: victimPages,
    openBlockPages: openPages,
    relocatingPairs: [],
    activeCols: idx === 5 ? [2, 3] : [0, 1, 2, 3],
    oobRailActive: false,
    telemetry: {
      iopsLabel: '410K IOPS',
      bwLabel: '1.7 GB/s',
      latencyLabel: '~58 µs',
      wafValue: idx === 2 || idx === 3 ? 1.0 : 1.02,
      wafLabel: idx === 2 || idx === 3 ? '1.00×' : '1.02×',
      opFreePct: isErase ? 24 : 21,
      programSuspendActive: false,
      rangeNote: RANGE_NOTE,
    },
  };
}

function buildReadSuspendTick(tick: number): TrafficTickSnapshot {
  const idx = tick % 8;
  const suspended = idx >= 2 && idx <= 5;
  const headlines = [
    'Background program running on die (tPROG ~0.3–3 ms)',
    'Urgent 4 KiB host Read SQE arrives on PCIe',
    'Controller asserts Program Suspend to preempt write!',
    'High-priority Read senses WL1 (~55 µs tR)',
    'Read data streams via ONFI + PCIe DMA to host',
    'Program Resume finishes paused write cell pulses',
    'Host receives Read CQE with flat tail latency',
    'Steady pipeline resumes with zero stall',
  ];
  const captions = [
    'Without preemption, an incoming read behind a ~1.5 ms write suffers severe p99.9 tail latency.',
    'Front-end QoS arbiter flags the read as latency-critical ahead of background programming.',
    'NAND die pauses ISPP programming mid-loop and saves internal pulse voltage state.',
    'Sense amplifiers read WL1 immediately while the write stays frozen in the die cache.',
    'LDPC ECC decodes the page and returns DMA completion TLPs directly to host LLC/DRAM.',
    'Suspended page program resumes seamlessly from its saved step-pulse count.',
    'Tail read latency drops from milliseconds down to typical ~35–90 µs tR range.',
    'Normal concurrent multi-plane read/write scheduling continues across channels.',
  ];
  const nandOps: TrafficNandOp[] = ['program', 'program', 'read', 'read', 'read', 'program', 'read', 'idle'];

  return {
    workloadId: 'wl-read-suspend',
    tickIndex: idx,
    tickCount: 8,
    stageHeadline: headlines[idx]!,
    stageCaption: captions[idx]!,
    nandOp: nandOps[idx]!,
    gcMode: 'standard',
    gcStage: 'quiescent',
    packets: suspended
      ? [
          { id: `rs-${idx}-pre`, badge: 'PROG SUSP', plane: 'control', fromCol: 2, toCol: 3, phaseOffset: 0.0, color: '#0891B2' },
          { id: `rs-${idx}-rd`, badge: 'RD ~55µs', plane: 'data', fromCol: 3, toCol: 0, phaseOffset: 0.35, color: '#059669' },
        ]
      : [
          { id: `rs-${idx}-wr`, badge: 'PROG tPROG', plane: 'data', fromCol: 2, toCol: 3, phaseOffset: 0.15, color: '#3B82F6' },
          { id: `rs-${idx}-sq`, badge: 'RD SQE 64B', plane: 'control', fromCol: 0, toCol: 2, phaseOffset: 0.55, color: '#0891B2' },
        ],
    activePacketAnatomy: {
      headerTitle: suspended ? 'ONFI Program Suspend + Priority Read' : 'Latency-Sensitive Read SQE (0x02)',
      planeLabel: 'Control / QoS Preemption',
      protocolSummary: suspended
        ? 'Die pauses in-flight tPROG (~0.3–3 ms) to serve an urgent tR (~35–90 µs) read.'
        : 'Read command bypasses deep write buffers for minimum host tail latency.',
      fields: [
        { label: 'Preemption', value: suspended ? 'SUSPENDED' : 'Armed', note: 'Program Suspend active on Die 0' },
        { label: 'Read tR', value: '~55 µs', note: 'Typical range ~35–90 µs' },
        { label: 'Avoided tPROG', value: '~0.3–3 ms', note: 'Saved tail-latency spike' },
        { label: 'ECC Path', value: 'Hard LDPC', note: 'Fast single-read decode' },
      ],
    },
    writeBufferFillPct: 48,
    writeBufferHint: suspended
      ? 'Write paused in die register — host read owns the ONFI channel'
      : 'Normal write coalescing while monitoring urgent read arrivals',
    l2pRows: [
      { lbaHex: '0x00AA10', tagLabel: 'READ', lifetimeColor: '#059669', oldPba: 'B0:P1', newPba: 'B0:P1', status: suspended ? 'read' : 'steady' },
      { lbaHex: '0x00F120', tagLabel: 'WRITE', lifetimeColor: '#3B82F6', oldPba: 'WB:04', newPba: 'B0:P4', status: suspended ? 'steady' : 'written' },
      { lbaHex: '0x012040', tagLabel: 'COLD', lifetimeColor: '#64748B', oldPba: 'B0:P3', newPba: 'B0:P3', status: 'steady' },
      { lbaHex: '0x022880', tagLabel: 'HOT', lifetimeColor: '#EF4444', oldPba: 'B0:P2', newPba: 'STALE', status: 'invalidated' },
    ],
    victimBlockPages: suspended
      ? ['valid', 'read', 'stale', 'valid', 'program', 'free', 'free', 'free']
      : ['valid', 'valid', 'stale', 'valid', 'program', 'free', 'free', 'free'],
    openBlockPages: ['free', 'free', 'free', 'free', 'free', 'free', 'free', 'free'],
    relocatingPairs: [],
    activeCols: suspended ? [0, 1, 2, 3] : [0, 1, 2],
    oobRailActive: false,
    telemetry: {
      iopsLabel: suspended ? '385K IOPS' : '290K IOPS',
      bwLabel: '1.5 GB/s',
      latencyLabel: suspended ? '~55 µs tR' : '~95 µs',
      wafValue: 1.15,
      wafLabel: '1.15×',
      opFreePct: 19,
      programSuspendActive: suspended,
      rangeNote: RANGE_NOTE,
    },
  };
}

function buildOobHealthTick(tick: number): TrafficTickSnapshot {
  const idx = tick % 8;
  const headlines = [
    'BMC sends SMBus / I2C health poll (addr 0x6A)',
    'MCTP packet encapsulates NVMe-MI request header',
    'PCIe VDM sideband forwards query to SSD ME',
    'Controller collects SMART (02h) & OCP Log C0h',
    'Thermal, PLP cap health & WAF counters packed',
    'MCTP response rides OOB Rail back to Host BMC',
    'Redfish telemetry updates chassis dashboard',
    'Idle OOB interval — zero impact on main data path',
  ];
  const captions = [
    'Out-of-band polling works even when the host OS is hung, rebooting, or powered to 3.3V aux.',
    'Standard MCTP framing carries NVMe-MI messages over 2-wire SMBus/I2C or PCIe VDM.',
    'Management Endpoint (ME) handles commands independently of host I/O queues.',
    'Samples bad die count, IU unaligned writes, PLP cap check, and NAND avg erase count.',
    'No host PCIe data bandwidth consumed — zero jitter on NVMe I/O queues.',
    'PEC CRC verifies integrity along the sideband wire back to the BMC.',
    'Fleet monitoring triggers proactive alerts before media wear or thermal throttle hits.',
    'Next periodic health check scheduled after telemetry interval expires.',
  ];
  return {
    workloadId: 'wl-oob-health',
    tickIndex: idx,
    tickCount: 8,
    stageHeadline: headlines[idx]!,
    stageCaption: captions[idx]!,
    nandOp: 'idle',
    gcMode: 'standard',
    gcStage: 'quiescent',
    packets:
      idx === 7
        ? []
        : [
            {
              id: `oob-${idx}-mctp`,
              badge: idx >= 3 && idx <= 4 ? 'OCP LOG C0h' : 'MCTP/SMBus',
              plane: 'oob',
              fromCol: idx >= 4 ? 2 : 0,
              toCol: idx >= 4 ? 0 : 2,
              isOobRail: true,
              phaseOffset: 0.15,
              color: '#D97706',
            },
          ],
    activePacketAnatomy: {
      headerTitle: 'NVMe-MI / MCTP Telemetry Frame',
      planeLabel: 'OOB Sideband Rail',
      protocolSummary: 'OS-independent management polling via SMBus/I2C or PCIe VDM.',
      fields: [
        { label: 'Transport', value: 'MCTP / SMBus', note: 'Powered via 3.3V aux rail' },
        { label: 'Log Page', value: '02h / C0h', note: 'Standard SMART + OCP Extended' },
        { label: 'Checks', value: 'Temp, PLP, WAF', note: 'Health & endurance counters' },
        { label: 'Data Path', value: '0% overhead', note: 'Zero I/O queue interference' },
      ],
    },
    writeBufferFillPct: 22,
    writeBufferHint: 'Data path idle/unaffected while OOB sideband rail polls health',
    l2pRows: [
      { lbaHex: 'LOG 02h', tagLabel: 'SMART', lifetimeColor: '#D97706', oldPba: 'TEMP', newPba: '42 °C', status: 'read' },
      { lbaHex: 'LOG C0h', tagLabel: 'OCP', lifetimeColor: '#D97706', oldPba: 'PLP', newPba: 'HEALTHY', status: 'read' },
      { lbaHex: 'LOG C0h', tagLabel: 'OCP', lifetimeColor: '#D97706', oldPba: 'WAF', newPba: '1.18×', status: 'steady' },
      { lbaHex: 'LOG C0h', tagLabel: 'OCP', lifetimeColor: '#D97706', oldPba: 'PEC', newPba: '340 avg', status: 'steady' },
    ],
    victimBlockPages: ['valid', 'valid', 'stale', 'valid', 'free', 'free', 'free', 'free'],
    openBlockPages: ['free', 'free', 'free', 'free', 'free', 'free', 'free', 'free'],
    relocatingPairs: [],
    activeCols: [0, 2],
    oobRailActive: true,
    telemetry: {
      iopsLabel: '0 host stall',
      bwLabel: 'SMBus 100k–1MHz',
      latencyLabel: 'OOB sideband',
      wafValue: 1.18,
      wafLabel: '1.18×',
      opFreePct: 20,
      programSuspendActive: false,
      rangeNote: RANGE_NOTE,
    },
  };
}

function buildQuietTick(tick: number): TrafficTickSnapshot {
  return {
    workloadId: 'wl-quiet',
    tickIndex: tick % 8,
    tickCount: 8,
    stageHeadline: 'System quiescent — ready to explore architecture',
    stageCaption: 'Select a live workload below or click any pillar to zoom in and inspect sub-components.',
    nandOp: 'idle',
    gcMode: 'standard',
    gcStage: 'quiescent',
    packets: [],
    activePacketAnatomy: {
      headerTitle: 'Idle Bus — No Active Traffic',
      planeLabel: 'Quiet Baseline',
      protocolSummary: 'Pick a workload pill (Rand Write + GC, FDP Isolated, Read + Suspend, or OOB Health) to animate packets.',
      fields: [
        { label: 'Active I/O', value: '0 cmds', note: 'Queues empty' },
        { label: 'NAND State', value: 'Idle', note: 'Block 0 valid, Block 1 erased' },
        { label: 'GC Engine', value: 'Standby', note: 'OP headroom healthy' },
        { label: 'OOB Rail', value: 'Standby', note: '3.3V aux ready' },
      ],
    },
    writeBufferFillPct: 12,
    writeBufferHint: 'Clean standby state — minimal dirty cache metadata',
    l2pRows: [
      { lbaHex: '0x001000', tagLabel: 'DATA', lifetimeColor: '#10B981', oldPba: 'B0:P0', newPba: 'B0:P0', status: 'steady' },
      { lbaHex: '0x001008', tagLabel: 'DATA', lifetimeColor: '#10B981', oldPba: 'B0:P1', newPba: 'B0:P1', status: 'steady' },
      { lbaHex: '0x001010', tagLabel: 'STALE', lifetimeColor: '#EF4444', oldPba: 'B0:P2', newPba: '—', status: 'invalidated' },
      { lbaHex: '0x001018', tagLabel: 'DATA', lifetimeColor: '#10B981', oldPba: 'B0:P3', newPba: 'B0:P3', status: 'steady' },
    ],
    victimBlockPages: ['valid', 'valid', 'stale', 'valid', 'free', 'free', 'free', 'free'],
    openBlockPages: ['free', 'free', 'free', 'free', 'free', 'free', 'free', 'free'],
    relocatingPairs: [],
    activeCols: [],
    oobRailActive: false,
    telemetry: {
      iopsLabel: 'Idle',
      bwLabel: '0.0 GB/s',
      latencyLabel: '—',
      wafValue: 1.0,
      wafLabel: '1.00×',
      opFreePct: 22,
      programSuspendActive: false,
      rangeNote: RANGE_NOTE,
    },
  };
}

export function getTrafficTick(
  workloadId: TrafficWorkloadId,
  tickIndex: number,
): TrafficTickSnapshot {
  switch (workloadId) {
    case 'wl-rand-write-gc':
      return buildRandWriteGcTick(tickIndex);
    case 'wl-fdp-isolated':
      return buildFdpIsolatedTick(tickIndex);
    case 'wl-read-suspend':
      return buildReadSuspendTick(tickIndex);
    case 'wl-oob-health':
      return buildOobHealthTick(tickIndex);
    case 'wl-quiet':
    default:
      return buildQuietTick(tickIndex);
  }
}

export function computeTrafficSummary(workloadId: TrafficWorkloadId): TrafficWorkloadSummary {
  if (workloadId === 'wl-fdp-isolated') {
    return {
      workloadId,
      peakWaf: 1.02,
      relocatedPerBlock: 0,
      stalePerBlock: 8,
      hostFreedPerBlock: 8,
      summaryLine: 'FDP isolates lifetimes → 0 live pages relocated, WAF ~1.00–1.04×.',
    };
  }
  if (workloadId === 'wl-rand-write-gc') {
    return {
      workloadId,
      peakWaf: 2.0,
      relocatedPerBlock: 4,
      stalePerBlock: 4,
      hostFreedPerBlock: 4,
      summaryLine: 'Mixed lifetimes trap 4/8 live pages → marginal GC WAF = 8/4 = 2.00×.',
    };
  }
  if (workloadId === 'wl-read-suspend') {
    return {
      workloadId,
      peakWaf: 1.15,
      relocatedPerBlock: 0,
      stalePerBlock: 1,
      hostFreedPerBlock: 7,
      summaryLine: 'Program Suspend preempts ~0.3–3 ms tPROG to serve ~35–90 µs host reads.',
    };
  }
  if (workloadId === 'wl-oob-health') {
    return {
      workloadId,
      peakWaf: 1.18,
      relocatedPerBlock: 0,
      stalePerBlock: 0,
      hostFreedPerBlock: 8,
      summaryLine: 'OOB MCTP/SMBus polls SMART (02h) & OCP Log C0h with zero data-path stall.',
    };
  }
  return {
    workloadId: 'wl-quiet',
    peakWaf: 1.0,
    relocatedPerBlock: 0,
    stalePerBlock: 1,
    hostFreedPerBlock: 7,
    summaryLine: 'Quiescent baseline — pick a workload to observe live packets & NAND ops.',
  };
}
