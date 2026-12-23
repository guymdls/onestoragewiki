import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Binary,
  CheckCircle2,
  Cpu,
  Flame,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  IndirectionUnitConfig,
  NandAddressAxis,
  NandAddressSlice,
  NandCellModeConfig,
  NandPlacementMode,
  ParallelArrayArenaWorkbench,
  PlacementGcBehavior,
} from '../../schema/atlas';
import { SpecRichText } from '../shell/SpecRichText';
import { ProvenanceBadge, type WorkbenchViewProps } from './ProvenanceBadge';

// ============================================================================
// Helpers: Generic Formatting, Isometric Math, PPA Bit-Slicing & Arena Engine
// ============================================================================

const ACRONYMS = new Set([
  'nand',
  'ssd',
  'ftl',
  'l2p',
  'gc',
  'nvme',
  'fdp',
  'zns',
  'kv',
  'ldpc',
  'ocp',
  'iu',
  'ru',
  'ruh',
  'onfi',
]);

function formatIdentifierLabel(rawId: string): string {
  return rawId
    .replace(/^flow-/, '')
    .split('-')
    .map((part) => {
      if (ACRONYMS.has(part.toLowerCase())) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function toHex(value: number, minDigits = 2): string {
  return `0x${(value >>> 0).toString(16).toUpperCase().padStart(minDigits, '0')}`;
}

function toBin(value: number, width: number): string {
  const mask = width >= 32 ? 0xffffffff : (1 << width) - 1;
  return ((value >>> 0) & mask).toString(2).padStart(width, '0');
}

function formatLatencyUs(us: number): string {
  if (us >= 1000) {
    const ms = us / 1000;
    return `${Number.isInteger(ms) ? ms : ms.toFixed(1)} ms`;
  }
  return `${us} µs`;
}

function pickInitialCellModeId(modes: NandCellModeConfig[]): string {
  const threeBit = modes.find((m) => m.bitsPerCell === 3);
  return threeBit?.id ?? modes[0]?.id ?? '';
}

function inferCellModeForIu(
  iu: IndirectionUnitConfig,
  modes: NandCellModeConfig[],
): string | null {
  const haystack = `${iu.id} ${iu.label}`.toLowerCase();
  const matched = modes.find((m) => haystack.includes(m.id.toLowerCase()));
  if (matched) return matched.id;
  if (iu.iuBytes >= 16384) {
    const dense = modes.find((m) => m.bitsPerCell >= 4);
    if (dense) return dense.id;
  }
  return null;
}

interface DecodedPpaSlice {
  slice: NandAddressSlice;
  msb: number;
  lsb: number;
  value: number;
  binary: string;
  hex: string;
}

interface DecodedLbaTranslation {
  slba: number;
  transferBytes: number;
  transferLbas: number;
  lbasPerIu: number;
  iuIndex: number;
  intraIuLbaOffset: number;
  intraIuByteOffset: number;
  touchedIus: number;
  isStartUnaligned: boolean;
  isEndUnaligned: boolean;
  isSubIuWrite: boolean;
  hasRmwPenalty: boolean;
  mediaBytesWritten: number;
  rmwRatio: number;
  ppaWord: number;
  totalBits: number;
  slices: DecodedPpaSlice[];
  targetChannel: number;
  targetDie: number;
  targetPlane: number;
  targetBlockVisual: number;
  targetPageVisual: number;
  targetSector: number;
}

function computeLbaToPpa(
  slba: number,
  transferBytes: number,
  iu: IndirectionUnitConfig,
  workbench: ParallelArrayArenaWorkbench,
): DecodedLbaTranslation {
  const { geometry, addressSlices } = workbench;
  const lbaBytes = Math.max(512, iu.lbaBytes);
  const iuBytes = Math.max(lbaBytes, iu.iuBytes);
  const lbasPerIu = Math.max(1, Math.round(iuBytes / lbaBytes));
  const transferLbas = Math.max(1, Math.round(transferBytes / lbaBytes));

  const iuIndex = Math.floor(slba / lbasPerIu);
  const intraIuLbaOffset = slba % lbasPerIu;
  const intraIuByteOffset = intraIuLbaOffset * lbaBytes;

  const endLbaExclusive = slba + transferLbas;
  const endIuIndex = Math.floor((endLbaExclusive - 1) / lbasPerIu);
  const touchedIus = Math.max(1, endIuIndex - iuIndex + 1);

  const isStartUnaligned = intraIuLbaOffset !== 0;
  const isEndUnaligned = endLbaExclusive % lbasPerIu !== 0;
  const isSubIuWrite = transferBytes < iuBytes;
  const hasRmwPenalty = isStartUnaligned || isEndUnaligned || isSubIuWrite;
  const mediaBytesWritten = touchedIus * iuBytes;
  const rmwRatio = mediaBytesWritten / Math.max(1, transferBytes);

  // Deterministic enterprise superpage striping across Channel -> Plane -> Die -> Page -> Block
  const chCount = Math.max(1, geometry.channels);
  const plnCount = Math.max(1, geometry.planesPerDie);
  const dieCount = Math.max(1, geometry.diesPerChannel);
  const blkShown = Math.max(1, geometry.blocksPerPlaneShown);
  const pgShown = Math.max(1, geometry.pagesPerBlockShown);

  const targetChannel = iuIndex % chCount;
  const afterCh = Math.floor(iuIndex / chCount);
  const targetPlane = afterCh % plnCount;
  const afterPln = Math.floor(afterCh / plnCount);
  const targetDie = afterPln % dieCount;
  const afterDie = Math.floor(afterPln / dieCount);

  // Page & block coordinates (deterministic L2P allocation with realistic non-zero base block)
  const rawPage = afterDie % 2048;
  const rawBlock = (Math.floor(afterDie / 8) + 0x0048) & 0x3fff;
  const targetSector = lbasPerIu > 1 ? intraIuLbaOffset : slba % 4;
  const targetBlockVisual = rawBlock % blkShown;
  const targetPageVisual = rawPage % pgShown;

  const axisValues: Record<NandAddressAxis, number> = {
    channel: targetChannel,
    die: targetDie,
    plane: targetPlane,
    block: rawBlock,
    page: rawPage,
    sector: targetSector,
  };

  const totalBits = addressSlices.reduce((sum, s) => sum + s.bitWidth, 0);
  let cursorBit = totalBits;
  let ppaWord = 0;

  const slices: DecodedPpaSlice[] = addressSlices.map((slice) => {
    const msb = cursorBit - 1;
    const lsb = cursorBit - slice.bitWidth;
    cursorBit = lsb;
    const mask = slice.bitWidth >= 32 ? 0xffffffff : (1 << slice.bitWidth) - 1;
    const value = (axisValues[slice.mapsToAxis] ?? 0) & mask;
    if (lsb >= 0 && lsb < 32) {
      ppaWord = (ppaWord | ((value & mask) << lsb)) >>> 0;
    }
    const hexDigits = Math.max(1, Math.ceil(slice.bitWidth / 4));
    return {
      slice,
      msb,
      lsb,
      value,
      binary: toBin(value, slice.bitWidth),
      hex: toHex(value, hexDigits),
    };
  });

  return {
    slba,
    transferBytes,
    transferLbas,
    lbasPerIu,
    iuIndex,
    intraIuLbaOffset,
    intraIuByteOffset,
    touchedIus,
    isStartUnaligned,
    isEndUnaligned,
    isSubIuWrite,
    hasRmwPenalty,
    mediaBytesWritten,
    rmwRatio,
    ppaWord,
    totalBits,
    slices,
    targetChannel,
    targetDie,
    targetPlane,
    targetBlockVisual,
    targetPageVisual,
    targetSector,
  };
}

// ============================================================================
// Panel C: Placement, GC & WAF Arena Simulation Engine
// ============================================================================

type ArenaCellState = 'free' | 'hot' | 'cold' | 'stale' | 'gc-cold';

interface ArenaUnit {
  id: number;
  label: string;
  roleTag: string;
  streamBinding: 'mixed' | 'hot' | 'cold' | 'free';
  cells: ArenaCellState[];
  writePointer: number;
  eraseCount: number;
}

interface ArenaEvent {
  id: number;
  tone: 'info' | 'ok' | 'warn' | 'error';
  text: string;
}

interface ArenaState {
  units: ArenaUnit[];
  hostWrites: number;
  mediaWrites: number;
  gcCopies: number;
  erases: number;
  znsAlert: string | null;
  events: ArenaEvent[];
  nextEventId: number;
}

const PAGES_PER_ARENA_UNIT = 16;

function createSeededArena(behavior: PlacementGcBehavior): ArenaState {
  const emptyCells = (): ArenaCellState[] =>
    Array.from({ length: PAGES_PER_ARENA_UNIT }, () => 'free');

  if (behavior === 'fdp-ru-isolated') {
    const ru0 = emptyCells();
    const ru1 = emptyCells();
    for (let i = 0; i < 8; i += 1) {
      ru0[i] = 'hot';
      ru1[i] = 'cold';
    }
    return {
      units: [
        {
          id: 0,
          label: 'RU 0',
          roleTag: 'PID 0 → PH 0 → RUH 0 (Hot)',
          streamBinding: 'hot',
          cells: ru0,
          writePointer: 8,
          eraseCount: 0,
        },
        {
          id: 1,
          label: 'RU 1',
          roleTag: 'PID 1 → PH 1 → RUH 1 (Cold)',
          streamBinding: 'cold',
          cells: ru1,
          writePointer: 8,
          eraseCount: 0,
        },
        {
          id: 2,
          label: 'RU 2',
          roleTag: 'Erased RU Pool (Rollover)',
          streamBinding: 'free',
          cells: emptyCells(),
          writePointer: 0,
          eraseCount: 0,
        },
        {
          id: 3,
          label: 'RU 3',
          roleTag: 'Erased RU Pool (Spare)',
          streamBinding: 'free',
          cells: emptyCells(),
          writePointer: 0,
          eraseCount: 0,
        },
      ],
      hostWrites: 16,
      mediaWrites: 16,
      gcCopies: 0,
      erases: 0,
      znsAlert: null,
      events: [
        {
          id: 1,
          tone: 'ok',
          text: 'Seeded FDP Endurance Group: Hot writes (DTYPE=02h, PID 0) isolated in RU 0; Cold writes (PID 1) isolated in RU 1. Log 22h WAF = 1.00x.',
        },
      ],
      nextEventId: 2,
    };
  }

  if (behavior === 'zns-host-sequential') {
    const z0 = emptyCells();
    const z1 = emptyCells();
    for (let i = 0; i < 8; i += 1) {
      z0[i] = 'hot';
      z1[i] = 'cold';
    }
    return {
      units: [
        {
          id: 0,
          label: 'Zone 0',
          roleTag: 'Open Seq · Hot Stream',
          streamBinding: 'hot',
          cells: z0,
          writePointer: 8,
          eraseCount: 0,
        },
        {
          id: 1,
          label: 'Zone 1',
          roleTag: 'Open Seq · Cold Stream',
          streamBinding: 'cold',
          cells: z1,
          writePointer: 8,
          eraseCount: 0,
        },
        {
          id: 2,
          label: 'Zone 2',
          roleTag: 'Empty · WP = SLBA',
          streamBinding: 'free',
          cells: emptyCells(),
          writePointer: 0,
          eraseCount: 0,
        },
        {
          id: 3,
          label: 'Zone 3',
          roleTag: 'Empty · WP = SLBA',
          streamBinding: 'free',
          cells: emptyCells(),
          writePointer: 0,
          eraseCount: 0,
        },
      ],
      hostWrites: 16,
      mediaWrites: 16,
      gcCopies: 0,
      erases: 0,
      znsAlert: null,
      events: [
        {
          id: 1,
          tone: 'ok',
          text: 'Seeded ZNS (CSI 02h): Zone 0 (Hot WP=8) & Zone 1 (Cold WP=8) written strictly sequentially. Zero device GC active.',
        },
      ],
      nextEventId: 2,
    };
  }

  // Standard mixed LBA ('mixed-swiss-cheese')
  const sb0 = emptyCells();
  for (let i = 0; i < PAGES_PER_ARENA_UNIT; i += 1) {
    sb0[i] = i % 2 === 0 ? 'hot' : 'cold';
  }
  const sb1 = emptyCells();
  sb1[0] = 'hot';
  sb1[1] = 'cold';
  sb1[2] = 'hot';
  sb1[3] = 'cold';

  return {
    units: [
      {
        id: 0,
        label: 'Superblock 0',
        roleTag: 'Sealed · Mixed Hot + Cold',
        streamBinding: 'mixed',
        cells: sb0,
        writePointer: PAGES_PER_ARENA_UNIT,
        eraseCount: 0,
      },
      {
        id: 1,
        label: 'Superblock 1',
        roleTag: 'Open · Mixed Write Cursor',
        streamBinding: 'mixed',
        cells: sb1,
        writePointer: 4,
        eraseCount: 0,
      },
      {
        id: 2,
        label: 'Superblock 2',
        roleTag: 'Erased Spare (OP Pool)',
        streamBinding: 'free',
        cells: emptyCells(),
        writePointer: 0,
        eraseCount: 0,
      },
      {
        id: 3,
        label: 'Superblock 3',
        roleTag: 'Erased Spare (OP Pool)',
        streamBinding: 'free',
        cells: emptyCells(),
        writePointer: 0,
        eraseCount: 0,
      },
    ],
    hostWrites: 20,
    mediaWrites: 20,
    gcCopies: 0,
    erases: 0,
    znsAlert: null,
    events: [
      {
        id: 1,
        tone: 'info',
        text: 'Seeded Standard NVM (CSI 00h): Hot & Cold streams interleaved inside shared Superblocks 0 & 1. Overwrite Hot to see swiss-cheese fragmentation.',
      },
    ],
    nextEventId: 2,
  };
}

function appendPagesToUnit(
  unit: ArenaUnit,
  cellState: ArenaCellState,
  count: number,
): { unit: ArenaUnit; written: number } {
  const nextCells = [...unit.cells];
  let wp = unit.writePointer;
  let written = 0;
  while (written < count && wp < PAGES_PER_ARENA_UNIT) {
    nextCells[wp] = cellState;
    wp += 1;
    written += 1;
  }
  return {
    unit: { ...unit, cells: nextCells, writePointer: wp },
    written,
  };
}

function pushEvent(
  events: ArenaEvent[],
  nextId: number,
  tone: ArenaEvent['tone'],
  text: string,
): { events: ArenaEvent[]; nextEventId: number } {
  return {
    events: [{ id: nextId, tone, text }, ...events].slice(0, 5),
    nextEventId: nextId + 1,
  };
}

function stepWriteStream(
  prev: ArenaState,
  behavior: PlacementGcBehavior,
  stream: 'hot' | 'cold',
  count = 4,
): ArenaState {
  const units = prev.units.map((u) => ({ ...u, cells: [...u.cells] }));
  let remaining = count;
  let totalWritten = 0;

  const findTargetIndex = (): number => {
    if (behavior === 'mixed-swiss-cheese') {
      const openMixed = units.findIndex(
        (u) => u.streamBinding === 'mixed' && u.writePointer < PAGES_PER_ARENA_UNIT,
      );
      if (openMixed >= 0) return openMixed;
      const freeIdx = units.findIndex(
        (u) => u.streamBinding === 'free' && u.writePointer === 0,
      );
      if (freeIdx >= 0) {
        units[freeIdx] = {
          ...units[freeIdx],
          streamBinding: 'mixed',
          roleTag: 'Open · Mixed Write Cursor',
        };
        return freeIdx;
      }
      return -1;
    }

    // FDP or ZNS: isolated by stream
    const openBound = units.findIndex(
      (u) => u.streamBinding === stream && u.writePointer < PAGES_PER_ARENA_UNIT,
    );
    if (openBound >= 0) return openBound;
    const freeIdx = units.findIndex(
      (u) => u.streamBinding === 'free' && u.writePointer === 0,
    );
    if (freeIdx >= 0) {
      units[freeIdx] = {
        ...units[freeIdx],
        streamBinding: stream,
        roleTag:
          behavior === 'fdp-ru-isolated'
            ? stream === 'hot'
              ? 'PID 0 → PH 0 → RUH 0 (Hot · Rollover)'
              : 'PID 1 → PH 1 → RUH 1 (Cold · Rollover)'
            : stream === 'hot'
              ? 'Open Seq · Hot Stream'
              : 'Open Seq · Cold Stream',
      };
      return freeIdx;
    }
    return -1;
  };

  while (remaining > 0) {
    const idx = findTargetIndex();
    if (idx < 0) break;
    const res = appendPagesToUnit(units[idx], stream, remaining);
    units[idx] = res.unit;
    if (units[idx].writePointer >= PAGES_PER_ARENA_UNIT) {
      units[idx].roleTag =
        behavior === 'fdp-ru-isolated'
          ? `${stream === 'hot' ? 'RUH 0 Hot' : 'RUH 1 Cold'} · Sealed (RUAMW=0)`
          : behavior === 'zns-host-sequential'
            ? `Full Zone (${stream === 'hot' ? 'Hot' : 'Cold'} · B9h)`
            : 'Sealed · Mixed Hot + Cold';
    }
    totalWritten += res.written;
    remaining -= res.written;
  }

  if (totalWritten === 0) {
    const ev = pushEvent(
      prev.events,
      prev.nextEventId,
      'warn',
      behavior === 'zns-host-sequential'
        ? 'All ZNS zones full (Status B9h Zone Is Full). Issue Host Zone Reset to reclaim an expired zone.'
        : 'All free erase blocks consumed. Trigger Run GC / Reclaim to free spare blocks.',
    );
    return { ...prev, ...ev };
  }

  const label = stream === 'hot' ? 'Hot' : 'Cold';
  const msg =
    behavior === 'fdp-ru-isolated'
      ? `FDP Write +${totalWritten} ${label} pages (CDW12.DTYPE=02h, PID ${stream === 'hot' ? '0' : '1'} → RUH ${stream === 'hot' ? '0' : '1'}). Isolated from other streams.`
      : behavior === 'zns-host-sequential'
        ? `ZNS Zone Append +${totalWritten} ${label} pages strictly at sequential Write Pointer (WP).`
        : `Standard NVM Write +${totalWritten} ${label} pages appended into shared mixed Superblock.`;

  const ev = pushEvent(prev.events, prev.nextEventId, 'info', msg);
  return {
    ...prev,
    units,
    hostWrites: prev.hostWrites + totalWritten,
    mediaWrites: prev.mediaWrites + totalWritten,
    znsAlert: null,
    ...ev,
  };
}

function stepInvalidateHot(
  prev: ArenaState,
  behavior: PlacementGcBehavior,
): ArenaState {
  const units = prev.units.map((u) => ({ ...u, cells: [...u.cells] }));

  if (behavior === 'zns-host-sequential') {
    // Demonstrate ZNS BCh refusal on in-place overwrite + host-side logical expiration
    const hotUnitIdx = units.findIndex(
      (u) => u.streamBinding === 'hot' && u.cells.some((c) => c === 'hot'),
    );
    if (hotUnitIdx < 0) {
      const ev = pushEvent(
        prev.events,
        prev.nextEventId,
        'warn',
        'No live Hot pages to invalidate. Write Hot Stream first.',
      );
      return { ...prev, ...ev };
    }
    units[hotUnitIdx] = {
      ...units[hotUnitIdx],
      cells: units[hotUnitIdx].cells.map((c) => (c === 'hot' ? 'stale' : c)),
      roleTag: 'Host-Expired · Awaiting Zone Reset',
    };
    const ev = pushEvent(
      prev.events,
      prev.nextEventId,
      'error',
      `Status BCh (Zone Invalid Write) prevents in-place overwrite below WP in ${units[hotUnitIdx].label}. Host marked old Hot records obsolete; issue Zone Reset to reclaim with 0 device GC.`,
    );
    return {
      ...prev,
      units,
      znsAlert: `NVMe Status BCh (Zone Invalid Write): Direct overwrite below Write Pointer rejected in ${units[hotUnitIdx].label}. Host must append new Hot records to an open zone and issue explicit Zone Reset.`,
      ...ev,
    };
  }

  // Standard or FDP: mark existing Hot pages in the oldest Hot-bearing unit stale, then write fresh Hot replacements out-of-place
  let invalidated = 0;
  const targetIdx = units.findIndex((u) => u.cells.some((c) => c === 'hot'));
  if (targetIdx >= 0) {
    units[targetIdx].cells = units[targetIdx].cells.map((c) => {
      if (c === 'hot') {
        invalidated += 1;
        return 'stale';
      }
      return c;
    });
    if (behavior === 'fdp-ru-isolated') {
      const hasValid = units[targetIdx].cells.some(
        (c) => c === 'hot' || c === 'cold' || c === 'gc-cold',
      );
      if (!hasValid) {
        units[targetIdx].roleTag = '100% Stale RU · 0-Copy Reclaim Ready';
      }
    } else {
      units[targetIdx].roleTag = 'Fragmented ("Swiss Cheese") · GC Candidate';
    }
  }

  if (invalidated === 0) {
    const ev = pushEvent(
      prev.events,
      prev.nextEventId,
      'warn',
      'No active Hot pages to overwrite/deallocate. Click + Write Hot Stream first.',
    );
    return { ...prev, ...ev };
  }

  // Write 4 replacement Hot pages out-of-place (representing host overwrite)
  const replacedCount = Math.min(4, invalidated);
  const intermediate: ArenaState = {
    ...prev,
    units,
    znsAlert: null,
  };
  const afterRewrite = stepWriteStream(intermediate, behavior, 'hot', replacedCount);
  const detailMsg =
    behavior === 'fdp-ru-isolated'
      ? `Hot overwrite/deallocate invalidated ${invalidated} pages in ${units[targetIdx].label} (100% stale — Cold RU untouched!) and routed +${replacedCount} fresh Hot writes to active RUH 0.`
      : `Hot overwrite invalidated ${invalidated} Hot pages inside ${units[targetIdx].label}, stranding surviving Cold pages ("swiss cheese") while writing +${replacedCount} new Hot pages out-of-place.`;

  const ev = pushEvent(
    prev.events,
    afterRewrite.nextEventId,
    behavior === 'fdp-ru-isolated' ? 'ok' : 'warn',
    detailMsg,
  );
  return {
    ...afterRewrite,
    ...ev,
  };
}

function stepRunGcOrReset(
  prev: ArenaState,
  behavior: PlacementGcBehavior,
): ArenaState {
  const units = prev.units.map((u) => ({ ...u, cells: [...u.cells] }));

  // Pick unit with highest stale count
  let victimIdx = -1;
  let maxStale = 0;
  units.forEach((u, idx) => {
    const staleCount = u.cells.filter((c) => c === 'stale').length;
    if (staleCount > maxStale) {
      maxStale = staleCount;
      victimIdx = idx;
    }
  });

  if (victimIdx < 0) {
    const ev = pushEvent(
      prev.events,
      prev.nextEventId,
      'warn',
      behavior === 'zns-host-sequential'
        ? 'No expired ZNS zones to reset. Click Overwrite / Deallocate Hot first.'
        : 'No stale pages to reclaim yet. Click Overwrite / Deallocate Hot to create invalid pages.',
    );
    return { ...prev, ...ev };
  }

  const victim = units[victimIdx];
  const survivingValid = victim.cells.filter(
    (c) => c === 'cold' || c === 'hot' || c === 'gc-cold',
  );

  if (behavior === 'zns-host-sequential') {
    units[victimIdx] = {
      ...victim,
      streamBinding: 'free',
      roleTag: 'Reset Empty · WP = SLBA',
      cells: Array.from({ length: PAGES_PER_ARENA_UNIT }, () => 'free'),
      writePointer: 0,
      eraseCount: victim.eraseCount + 1,
    };
    const ev = pushEvent(
      prev.events,
      prev.nextEventId,
      'ok',
      `Host issued explicit ZNS Zone Reset on ${victim.label}: erased atomically with 0 device GC copies (Device WAF stays 1.00x).`,
    );
    return {
      ...prev,
      units,
      erases: prev.erases + 1,
      znsAlert: null,
      ...ev,
    };
  }

  // Migrate surviving valid pages (0 for pure FDP RU, >0 for Mixed Standard Superblock!)
  let copied = 0;
  if (survivingValid.length > 0) {
    let remainingToCopy = survivingValid.length;
    for (let i = 0; i < units.length && remainingToCopy > 0; i += 1) {
      if (i === victimIdx) continue;
      if (
        (behavior === 'mixed-swiss-cheese' &&
          (units[i].streamBinding === 'mixed' || units[i].streamBinding === 'free')) ||
        (behavior === 'fdp-ru-isolated' &&
          (units[i].streamBinding === victim.streamBinding ||
            units[i].streamBinding === 'free'))
      ) {
        if (units[i].writePointer < PAGES_PER_ARENA_UNIT) {
          if (units[i].streamBinding === 'free') {
            units[i].streamBinding =
              behavior === 'mixed-swiss-cheese' ? 'mixed' : victim.streamBinding;
            units[i].roleTag =
              behavior === 'mixed-swiss-cheese'
                ? 'Open · GC Destination'
                : 'RUH GC Target';
          }
          const res = appendPagesToUnit(units[i], 'gc-cold', remainingToCopy);
          units[i] = res.unit;
          copied += res.written;
          remainingToCopy -= res.written;
        }
      }
    }
  }

  // Erase victim unit
  units[victimIdx] = {
    ...victim,
    streamBinding: 'free',
    roleTag:
      behavior === 'fdp-ru-isolated'
        ? 'Reclaimed Erased RU (0-Copy)'
        : 'Erased Spare (Post-GC)',
    cells: Array.from({ length: PAGES_PER_ARENA_UNIT }, () => 'free'),
    writePointer: 0,
    eraseCount: victim.eraseCount + 1,
  };

  const nextMedia = prev.mediaWrites + copied;
  const nextWaf = prev.hostWrites > 0 ? nextMedia / prev.hostWrites : 1;

  const msg =
    copied === 0
      ? `Reclaimed ${victim.label} (100% stale): 0 valid pages copied, 1 erase. Log 22h WAF remains ${nextWaf.toFixed(2)}x!`
      : `Greedy GC reclaimed ${victim.label}: copied ${copied} surviving valid Cold pages (+${copied} internal media writes, SMART-1++) before erase → WAF climbed to ${nextWaf.toFixed(2)}x.`;

  const ev = pushEvent(
    prev.events,
    prev.nextEventId,
    copied === 0 ? 'ok' : 'warn',
    msg,
  );

  return {
    ...prev,
    units,
    mediaWrites: nextMedia,
    gcCopies: prev.gcCopies + copied,
    erases: prev.erases + 1,
    znsAlert: null,
    ...ev,
  };
}

// ============================================================================
// Main View Component
// ============================================================================

const TRANSFER_SIZES_BYTES = [4096, 16384, 65536] as const;

export function ParallelArrayArenaView({
  workbench,
  theme,
  stackProfile,
  onNavigateToEntity,
  onStartFlow,
}: WorkbenchViewProps<ParallelArrayArenaWorkbench>) {
  const isDark = theme === 'dark';
  const { geometry, cellModes, iuConfigs, addressSlices, placementModes } = workbench;

  // ---- Interactive State ----
  const [selectedCellModeId, setSelectedCellModeId] = useState<string>(() =>
    pickInitialCellModeId(cellModes),
  );
  const [selectedIuId, setSelectedIuId] = useState<string>(
    () => iuConfigs[0]?.id ?? '',
  );
  const [selectedPlacementId, setSelectedPlacementId] = useState<string>(
    () => placementModes[0]?.id ?? '',
  );

  // Panel A: 3D Matrix & Timing Waterfall state
  const [explodeRatio, setExplodeRatio] = useState<number>(0.42);
  const [burstTick, setBurstTick] = useState<number>(1);
  const [burstActive, setBurstActive] = useState<boolean>(true);
  const [suspendPreempt, setSuspendPreempt] = useState<boolean>(false);
  const [inspectedCoord, setInspectedCoord] = useState<{
    ch: number;
    die: number;
    plane: number;
    block: number;
  } | null>(null);

  // Panel B: LBA -> IU -> L2P -> PPA Bit-Slicer state
  const [slba, setSlba] = useState<number>(0x0011);
  const [slbaInput, setSlbaInput] = useState<string>('0011');
  const [transferBytes, setTransferBytes] = useState<number>(4096);
  const [selectedSliceId, setSelectedSliceId] = useState<string>(
    () => addressSlices[0]?.id ?? '',
  );

  // Panel C: Placement, GC & WAF Arena state
  const [arenaByBehavior, setArenaByBehavior] = useState<
    Record<PlacementGcBehavior, ArenaState>
  >(() => ({
    'mixed-swiss-cheese': createSeededArena('mixed-swiss-cheese'),
    'fdp-ru-isolated': createSeededArena('fdp-ru-isolated'),
    'zns-host-sequential': createSeededArena('zns-host-sequential'),
  }));

  // ---- Dynamic Custom Stack Sync (zero hardcoded IDs) ----
  const matchedSyncNotes = useMemo(() => {
    if (!stackProfile || !workbench.stackSyncRules?.length) return [];
    return workbench.stackSyncRules.filter(
      (rule) => stackProfile.selection[rule.layerId] === rule.optionId,
    );
  }, [stackProfile, workbench.stackSyncRules]);

  useEffect(() => {
    if (!matchedSyncNotes.length) return;
    for (const rule of matchedSyncNotes) {
      const matchedPlacement = placementModes.find((m) => m.id === rule.applyModeId);
      if (matchedPlacement) {
        setSelectedPlacementId(matchedPlacement.id);
      }
      const matchedIu = iuConfigs.find((u) => u.id === rule.applyModeId);
      if (matchedIu) {
        setSelectedIuId(matchedIu.id);
        const inferredCell = inferCellModeForIu(matchedIu, cellModes);
        if (inferredCell) setSelectedCellModeId(inferredCell);
      }
      const matchedCell = cellModes.find((c) => c.id === rule.applyModeId);
      if (matchedCell) {
        setSelectedCellModeId(matchedCell.id);
      }
    }
  }, [matchedSyncNotes, placementModes, iuConfigs, cellModes]);

  // ---- Derived Active Configs ----
  const activeCellMode: NandCellModeConfig =
    cellModes.find((c) => c.id === selectedCellModeId) ?? cellModes[0];
  const activeIu: IndirectionUnitConfig =
    iuConfigs.find((u) => u.id === selectedIuId) ?? iuConfigs[0];
  const activePlacement: NandPlacementMode =
    placementModes.find((p) => p.id === selectedPlacementId) ?? placementModes[0];
  const activeSlice: NandAddressSlice =
    addressSlices.find((s) => s.id === selectedSliceId) ?? addressSlices[0];

  const decoded = useMemo(
    () => computeLbaToPpa(slba, transferBytes, activeIu, workbench),
    [slba, transferBytes, activeIu, workbench],
  );

  const currentArena = arenaByBehavior[activePlacement.gcBehavior];
  const liveWaf =
    currentArena.hostWrites > 0
      ? currentArena.mediaWrites / currentArena.hostWrites
      : 1.0;

  // Superpage stripe indices derived from burstTick
  const stripeDie = burstTick % Math.max(1, geometry.diesPerChannel);
  const stripeBlock =
    Math.floor(burstTick / Math.max(1, geometry.diesPerChannel)) %
    Math.max(1, geometry.blocksPerPlaneShown);

  const activeFocusCoord = inspectedCoord ?? {
    ch: decoded.targetChannel,
    die: decoded.targetDie,
    plane: decoded.targetPlane,
    block: decoded.targetBlockVisual,
  };

  // ---- Handlers ----
  const handleSlbaChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(0xffff, Math.floor(nextVal)));
    setSlba(clamped);
    setSlbaInput(clamped.toString(16).toUpperCase().padStart(4, '0'));
    setInspectedCoord(null);
  };

  const handleSlbaHexInput = (raw: string) => {
    const cleaned = raw.replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '').slice(0, 4);
    setSlbaInput(cleaned.toUpperCase());
    if (cleaned.length > 0) {
      const parsed = Number.parseInt(cleaned, 16);
      if (!Number.isNaN(parsed)) {
        setSlba(Math.max(0, Math.min(0xffff, parsed)));
        setInspectedCoord(null);
      }
    }
  };

  const updateCurrentArena = (updater: (prev: ArenaState) => ArenaState) => {
    const behavior = activePlacement.gcBehavior;
    setArenaByBehavior((prev) => ({
      ...prev,
      [behavior]: updater(prev[behavior]),
    }));
  };

  // ---- True Isometric 3D Spatial Geometry Calculation (Panel A) ----
  const isoMetrics = useMemo(() => {
    const channels = geometry.channels;
    const dies = geometry.diesPerChannel;
    const planes = geometry.planesPerDie;
    const blocks = geometry.blocksPerPlaneShown;

    const originX = 315;
    const originY = 205;
    const chStepX = 64;
    const chStepY = 28;
    const chSlope = chStepY / chStepX;
    const busAngleDeg = (Math.atan2(chStepY, chStepX) * 180) / Math.PI;
    const dieStepX = -(98 + explodeRatio * 42);
    const dieStepY = 48 + explodeRatio * 20;
    const planeStepZ = 30 + explodeRatio * 38;

    const slabW = 46; // along channel axis
    const slabD = 62; // along die axis
    const slabH = 17; // vertical prism thickness

    // Unit isometric axes for slab footprint
    const uxX = 0.916;
    const uxY = 0.401;
    const uyX = -0.894;
    const uyY = 0.447;

    const projectCorner = (
      baseX: number,
      baseY: number,
      baseZ: number,
      dx: number,
      dy: number,
      dz = 0,
    ) => ({
      x: baseX + dx * uxX + dy * uyX,
      y: baseY + dx * uxY + dy * uyY - (baseZ + dz),
    });

    const prisms: Array<{
      key: string;
      ch: number;
      die: number;
      plane: number;
      topFace: string;
      leftFace: string;
      rightFace: string;
      centerTop: { x: number; y: number };
      busAnchor: { x: number; y: number };
      leftAnchor: { x: number; y: number };
      rightAnchor: { x: number; y: number };
      blockTiles: Array<{
        blockIdx: number;
        points: string;
        center: { x: number; y: number };
      }>;
    }> = [];

    // Painter's order: back-to-front (die 0 -> die N-1, ch 0 -> ch N-1, plane 0 -> plane N-1)
    for (let die = 0; die < dies; die += 1) {
      for (let ch = 0; ch < channels; ch += 1) {
        for (let plane = 0; plane < planes; plane += 1) {
          const baseX = originX + ch * chStepX + die * dieStepX;
          const baseY = originY + ch * chStepY + die * dieStepY;
          const baseZ = plane * planeStepZ;

          const t00 = projectCorner(baseX, baseY, baseZ, 0, 0, slabH);
          const t10 = projectCorner(baseX, baseY, baseZ, slabW, 0, slabH);
          const t11 = projectCorner(baseX, baseY, baseZ, slabW, slabD, slabH);
          const t01 = projectCorner(baseX, baseY, baseZ, 0, slabD, slabH);

          const b10 = projectCorner(baseX, baseY, baseZ, slabW, 0, 0);
          const b11 = projectCorner(baseX, baseY, baseZ, slabW, slabD, 0);
          const b01 = projectCorner(baseX, baseY, baseZ, 0, slabD, 0);

          const fmt = (pts: Array<{ x: number; y: number }>) =>
            pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

          const centerTop = projectCorner(
            baseX,
            baseY,
            baseZ,
            slabW * 0.5,
            slabD * 0.5,
            slabH,
          );
          const busAnchor = projectCorner(baseX, baseY, baseZ, slabW * 0.5, 0, slabH);
          const leftAnchor = t01;
          const rightAnchor = t10;

          // Subdivide top face into 2x2 (or Nx2) isometric erase block cells
          const cols = blocks >= 4 ? 2 : blocks;
          const rows = Math.max(1, Math.ceil(blocks / cols));
          const pad = 3.2;
          const cellW = (slabW - pad * (cols + 1)) / cols;
          const cellD = (slabD - pad * (rows + 1)) / rows;

          const blockTiles: Array<{
            blockIdx: number;
            points: string;
            center: { x: number; y: number };
          }> = [];

          for (let b = 0; b < blocks; b += 1) {
            const cIdx = b % cols;
            const rIdx = Math.floor(b / cols);
            const sx = pad + cIdx * (cellW + pad);
            const sy = pad + rIdx * (cellD + pad);

            const p00 = projectCorner(baseX, baseY, baseZ, sx, sy, slabH + 0.5);
            const p10 = projectCorner(baseX, baseY, baseZ, sx + cellW, sy, slabH + 0.5);
            const p11 = projectCorner(
              baseX,
              baseY,
              baseZ,
              sx + cellW,
              sy + cellD,
              slabH + 0.5,
            );
            const p01 = projectCorner(baseX, baseY, baseZ, sx, sy + cellD, slabH + 0.5);
            const c = projectCorner(
              baseX,
              baseY,
              baseZ,
              sx + cellW * 0.5,
              sy + cellD * 0.5,
              slabH + 0.5,
            );

            blockTiles.push({
              blockIdx: b,
              points: fmt([p00, p10, p11, p01]),
              center: c,
            });
          }

          prisms.push({
            key: `ch${ch}-d${die}-p${plane}`,
            ch,
            die,
            plane,
            topFace: fmt([t00, t10, t11, t01]),
            leftFace: fmt([t01, t11, b11, b01]),
            rightFace: fmt([t10, t11, b11, b10]),
            centerTop,
            busAnchor,
            leftAnchor,
            rightAnchor,
            blockTiles,
          });
        }
      }
    }

    // Channel Bus Bar angled strictly parallel to X (Channel) axis
    const barX0 = originX - 8;
    const barY0 = 32;
    const barSpanX = (channels - 1) * chStepX + 68;
    const barX1 = barX0 + barSpanX;
    const barY1 = barY0 + barSpanX * chSlope;
    const barThickY = 24;
    const barSkewX = -8;

    const busPolygon = `${barX0.toFixed(1)},${barY0.toFixed(1)} ${barX1.toFixed(1)},${barY1.toFixed(1)} ${(barX1 + barSkewX).toFixed(1)},${(barY1 + barThickY).toFixed(1)} ${(barX0 + barSkewX).toFixed(1)},${(barY0 + barThickY).toFixed(1)}`;
    const busTextCenter = {
      x: (barX0 + barX1) / 2 + barSkewX * 0.5,
      y: (barY0 + barY1) / 2 + barThickY * 0.5 + 3.5,
      angleDeg: busAngleDeg,
    };

    const channelTaps = Array.from({ length: channels }, (_, ch) => {
      const dxFromBarStart = 24 + ch * chStepX;
      const tapX = barX0 + dxFromBarStart;
      const tapY = barY0 + (dxFromBarStart - barSkewX) * chSlope + barThickY;
      const labelDx = 36 + ch * chStepX;
      const labelX = barX0 + labelDx;
      const labelY = barY0 + labelDx * chSlope - 16;
      const topDiePlane = prisms.find(
        (p) => p.ch === ch && p.die === 0 && p.plane === planes - 1,
      );
      return {
        ch,
        tapX,
        tapY,
        labelX,
        labelY,
        targetX: topDiePlane?.busAnchor.x ?? tapX,
        targetY: topDiePlane?.busAnchor.y ?? tapY + 60,
      };
    });

    // Left-gutter Die callouts (strictly clear of all 3D prisms at 0%..100% explode)
    const dieCallouts = Array.from({ length: dies }, (_, die) => {
      const anchorPlane = die === 0 ? planes - 1 : 0;
      const anchorPrism = prisms.find(
        (p) => p.ch === 0 && p.die === die && p.plane === anchorPlane,
      );
      const anchor = anchorPrism?.leftAnchor ?? {
        x: originX + die * dieStepX - 55,
        y: originY + die * dieStepY,
      };
      return {
        die,
        pillX: 12,
        pillW: 86,
        pillCenterY: anchor.y,
        anchorX: anchor.x,
        anchorY: anchor.y,
      };
    });

    // Right-edge Plane Z-stack callouts next to rightmost CH (die 0)
    const planeCallouts = Array.from({ length: planes }, (_, plane) => {
      const anchorPrism = prisms.find(
        (p) => p.ch === channels - 1 && p.die === 0 && p.plane === plane,
      );
      const anchor = anchorPrism?.rightAnchor ?? {
        x: originX + (channels - 1) * chStepX + 42,
        y: originY + (channels - 1) * chStepY - plane * planeStepZ,
      };
      return {
        plane,
        anchorX: anchor.x,
        anchorY: anchor.y,
        labelX: anchor.x + 26,
      };
    });

    return {
      prisms,
      busPolygon,
      busTextCenter,
      channelTaps,
      dieCallouts,
      planeCallouts,
      originX,
      originY,
      dieStepX,
      dieStepY,
      planeStepZ,
    };
  }, [geometry, explodeRatio]);

  // Surface styling tokens (Light Studio + Blueprint Dark)
  const cardSurface = isDark
    ? 'border-slate-800/90 bg-slate-900/75 text-slate-100'
    : 'border-slate-200/90 bg-white/95 text-slate-900 shadow-sm';
  const subPanelSurface = isDark
    ? 'border-slate-800 bg-slate-950/75'
    : 'border-slate-200/80 bg-slate-50/90';

  const totalConcurrentPlanes =
    geometry.channels * geometry.diesPerChannel * geometry.planesPerDie;

  return (
    <div className="space-y-5">
      {/* Custom Stack Sync Banner (shown when Custom Stack matched any rule) */}
      {matchedSyncNotes.length > 0 && (
        <div
          className={`flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            isDark
              ? 'border-cyan-500/30 bg-cyan-950/35 text-cyan-100'
              : 'border-sky-300/80 bg-sky-50/90 text-sky-950'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-500 dark:text-cyan-400" />
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-cyan-300">
            Custom Stack Sync Active
          </span>
          <div className="flex flex-wrap gap-1.5">
            {matchedSyncNotes.map((rule) => (
              <span
                key={`${rule.layerId}-${rule.optionId}`}
                className={`rounded-md border px-2 py-0.5 text-[11px] ${
                  isDark
                    ? 'border-cyan-400/25 bg-slate-900/80 text-slate-200'
                    : 'border-sky-200 bg-white text-slate-700'
                }`}
              >
                <SpecRichText text={rule.syncNote} />
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* PANEL A: True Isometric 3D Spatial Flash Matrix + Die-Interleaving   */}
      {/* ==================================================================== */}
      <section className={`overflow-hidden rounded-2xl border ${cardSurface}`}>
        <div
          className={`flex flex-col gap-3 border-b px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between ${
            isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-blue-600/15 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300">
                <Layers className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-display text-sm font-bold tracking-tight sm:text-base">
                Panel A · 3D Isometric NAND Parallel Matrix &amp; Die-Interleaving Waterfall
              </h2>
              <ProvenanceBadge provenance={geometry.provenance} compact />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {geometry.channels} Channels × {geometry.diesPerChannel} Dies/Ch ×{' '}
              {geometry.planesPerDie} Planes/Die ({totalConcurrentPlanes} concurrent planes) ·{' '}
              Click any 3D block to inspect or trigger parallel Superpage striping.
            </p>
          </div>

          {/* Cell Mode Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {cellModes.map((mode) => {
              const active = mode.id === activeCellMode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSelectedCellModeId(mode.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-left transition-all ${
                    active
                      ? 'border-blue-500 bg-blue-600 text-white shadow-sm dark:border-cyan-400 dark:bg-cyan-500/25 dark:text-cyan-100'
                      : isDark
                        ? 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-600 hover:text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-mono text-[11px] font-bold">{mode.label}</div>
                  <div
                    className={`font-mono text-[9.5px] ${
                      active
                        ? 'text-blue-100 dark:text-cyan-200/90'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    tR {formatLatencyUs(mode.tReadUs)} · tPROG {formatLatencyUs(mode.tProgUs)} ·
                    tBERS {mode.tEraseMs} ms
                  </div>
                </button>
              );
            })}
            <ProvenanceBadge provenance={activeCellMode.provenance} compact />
          </div>
        </div>

        {/* Interactive Toolbar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 ${
            isDark ? 'border-slate-800/80 bg-slate-950/40' : 'border-slate-200/70 bg-white'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBurstActive(true);
                setBurstTick((t) => t + 1);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 font-mono text-[11px] font-bold text-white shadow-sm transition-colors hover:bg-blue-500"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Write Superpage Burst</span>
            </button>

            <button
              type="button"
              onClick={() => setSuspendPreempt((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-[11px] font-bold transition-colors ${
                suspendPreempt
                  ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
                  : isDark
                    ? 'border-slate-700 bg-slate-900 text-slate-200 hover:border-emerald-500/60'
                    : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-emerald-500'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              <span>
                {suspendPreempt
                  ? 'Program Suspend: ON (Read Preempt)'
                  : 'Inject Host Read (Program Suspend)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setBurstActive(false);
                setSuspendPreempt(false);
                setInspectedCoord(null);
              }}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <RotateCcw className="h-3 w-3" />
              <span>Clear Pulse</span>
            </button>
          </div>

          {/* Explode Planes / Dies Slider */}
          <label className="flex items-center gap-2.5 text-xs">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Explode Dies/Planes
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(explodeRatio * 100)}
              onChange={(e) => setExplodeRatio(Number(e.target.value) / 100)}
              aria-label="Explode 3D NAND planes and dies"
              className="h-1.5 w-28 cursor-pointer accent-blue-600 dark:accent-cyan-400 sm:w-36"
            />
            <span className="w-9 text-right font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200">
              {Math.round(explodeRatio * 100)}%
            </span>
          </label>
        </div>

        {/* 3D Isometric Spatial Matrix SVG + Live Die Telemetry Side/Bottom Strip */}
        <div className="grid grid-cols-1 gap-4 p-4 xl:grid-cols-12">
          <div
            className={`relative overflow-hidden rounded-xl border xl:col-span-8 ${
              isDark
                ? 'border-slate-800 bg-[#080F1E]'
                : 'border-slate-200/90 bg-gradient-to-br from-slate-50 via-white to-sky-50/40'
            }`}
          >
            {/* Legend pill bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 px-3 py-2 text-[10.5px] dark:border-slate-800/80">
              <div className="flex flex-wrap items-center gap-3 font-mono">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-cyan-500 shadow-[0_0_8px_rgba(6,182,212,0.8)]" />
                  <span className="text-slate-700 dark:text-slate-200">
                    Panel B Target PPA
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-violet-500" />
                  <span className="text-slate-700 dark:text-slate-200">
                    Active Superpage Stripe (Die {stripeDie} · Blk {stripeBlock})
                  </span>
                </span>
                {suspendPreempt && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                      Read Preempt Active
                    </span>
                  </span>
                )}
              </div>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                X: Channels · Y: Dies (LUN) · Z: Multi-Plane Stack
              </span>
            </div>

            <div className="overflow-x-auto">
              <svg
                viewBox="0 0 960 545"
                className="mx-auto block h-auto w-full min-w-[560px] select-none"
                role="img"
                aria-label={`Isometric 3D NAND matrix with ${geometry.channels} channels, ${geometry.diesPerChannel} dies per channel, and ${geometry.planesPerDie} planes per die`}
              >
                <defs>
                  <pattern
                    id="nandIsoDots"
                    width="24"
                    height="24"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle
                      cx="2"
                      cy="2"
                      r="1"
                      fill={isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)'}
                    />
                  </pattern>
                  <filter id="cyanGlow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow
                      dx="0"
                      dy="0"
                      stdDeviation="4"
                      floodColor="#06B6D4"
                      floodOpacity="0.8"
                    />
                  </filter>
                  <filter id="emeraldGlow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow
                      dx="0"
                      dy="0"
                      stdDeviation="4.5"
                      floodColor="#10B981"
                      floodOpacity="0.85"
                    />
                  </filter>
                </defs>

                {/* Blueprint Dot Grid */}
                <rect x="0" y="0" width="960" height="545" fill="url(#nandIsoDots)" />

                {/* Axis Compass Legend (Bottom Left) */}
                <g transform="translate(24, 452)">
                  <rect
                    x="-10"
                    y="-18"
                    width="174"
                    height="90"
                    rx="10"
                    fill={isDark ? 'rgba(15,23,42,0.85)' : 'rgba(255,255,255,0.92)'}
                    stroke={isDark ? '#1E293B' : '#E2E8F0'}
                  />
                  <text
                    x="2"
                    y="-2"
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill={isDark ? '#94A3B8' : '#475569'}
                  >
                    3D SILICON AXES
                  </text>
                  {/* Z axis (Planes) */}
                  <line
                    x1="28"
                    y1="44"
                    x2="28"
                    y2="14"
                    stroke="#10B981"
                    strokeWidth="2"
                  />
                  <text
                    x="34"
                    y="20"
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="#10B981"
                  >
                    Z: Planes (0..{geometry.planesPerDie - 1})
                  </text>
                  {/* X axis (Channels) */}
                  <line
                    x1="28"
                    y1="44"
                    x2="66"
                    y2="60"
                    stroke="#3B82F6"
                    strokeWidth="2"
                  />
                  <text
                    x="70"
                    y="63"
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="#3B82F6"
                  >
                    X: CH 0..{geometry.channels - 1}
                  </text>
                  {/* Y axis (Dies) */}
                  <line
                    x1="28"
                    y1="44"
                    x2="2"
                    y2="57"
                    stroke="#F59E0B"
                    strokeWidth="2"
                  />
                  <text
                    x="2"
                    y="68"
                    fontSize="9"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="#D97706"
                  >
                    Y: Die/LUN
                  </text>
                </g>

                {/* Top Controller ONFI/Toggle Channel Bus Bar */}
                <g>
                  <polygon
                    points={isoMetrics.busPolygon}
                    fill={isDark ? '#1E293B' : '#0F172A'}
                    stroke={isDark ? '#38BDF8' : '#2563EB'}
                    strokeWidth="1.5"
                  />
                  <text
                    x={isoMetrics.busTextCenter.x}
                    y={isoMetrics.busTextCenter.y}
                    transform={`rotate(${isoMetrics.busTextCenter.angleDeg.toFixed(2)}, ${isoMetrics.busTextCenter.x.toFixed(1)}, ${isoMetrics.busTextCenter.y.toFixed(1)})`}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="#E0F2FE"
                  >
                    SSD CONTROLLER ASIC · {geometry.channels}-CH ONFI / TOGGLE DDR BUS
                  </text>

                  {/* Channel Bus Drop Traces & Above-Bar CH0..CH7 Pills (0 px overlap) */}
                  {isoMetrics.channelTaps.map((tap) => {
                    const isPpaCh = tap.ch === decoded.targetChannel;
                    const isActiveCh = burstActive || isPpaCh;
                    return (
                      <g key={`ch-bus-${tap.ch}`}>
                        <line
                          x1={tap.tapX}
                          y1={tap.tapY}
                          x2={tap.targetX}
                          y2={tap.targetY}
                          stroke={
                            isPpaCh
                              ? '#06B6D4'
                              : burstActive
                                ? '#8B5CF6'
                                : isDark
                                  ? '#334155'
                                  : '#CBD5E1'
                          }
                          strokeWidth={isPpaCh ? 2.5 : burstActive ? 2 : 1.2}
                          strokeDasharray={isActiveCh ? '6 4' : undefined}
                          className={isActiveCh ? 'iso-packet-pulse' : undefined}
                        />
                        <circle
                          cx={tap.tapX}
                          cy={tap.tapY}
                          r={3.5}
                          fill={isPpaCh ? '#06B6D4' : burstActive ? '#A78BFA' : '#64748B'}
                        />
                        <rect
                          x={tap.labelX - 17}
                          y={tap.labelY - 8}
                          width="34"
                          height="16"
                          rx="4"
                          fill={
                            isPpaCh
                              ? isDark
                                ? 'rgba(6,182,212,0.28)'
                                : 'rgba(14,165,233,0.16)'
                              : isDark
                                ? 'rgba(15,23,42,0.9)'
                                : 'rgba(255,255,255,0.95)'
                          }
                          stroke={
                            isPpaCh
                              ? '#06B6D4'
                              : isDark
                                ? '#334155'
                                : '#CBD5E1'
                          }
                          strokeWidth="1"
                        />
                        <text
                          x={tap.labelX}
                          y={tap.labelY + 3.2}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="700"
                          fontFamily="var(--font-mono)"
                          fill={
                            isPpaCh
                              ? isDark
                                ? '#67E8F9'
                                : '#0369A1'
                              : isDark
                                ? '#CBD5E1'
                                : '#334155'
                          }
                        >
                          CH{tap.ch}
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* 3D Isometric Die/Plane Prisms (Painter's Order) */}
                {isoMetrics.prisms.map((prism) => {
                  const isPpaPlane =
                    prism.ch === decoded.targetChannel &&
                    prism.die === decoded.targetDie &&
                    prism.plane === decoded.targetPlane;
                  const isStripePlane = burstActive && prism.die === stripeDie;
                  const isSuspendDie =
                    suspendPreempt &&
                    prism.ch === activeFocusCoord.ch &&
                    prism.die === activeFocusCoord.die;

                  const topFill = isPpaPlane
                    ? isDark
                      ? 'rgba(6, 182, 212, 0.36)'
                      : 'rgba(14, 165, 233, 0.28)'
                    : isSuspendDie
                      ? isDark
                        ? 'rgba(16, 185, 129, 0.34)'
                        : 'rgba(16, 185, 129, 0.24)'
                      : isStripePlane
                        ? isDark
                          ? 'rgba(139, 92, 246, 0.28)'
                          : 'rgba(124, 58, 237, 0.16)'
                        : isDark
                          ? 'rgba(30, 41, 59, 0.78)'
                          : 'rgba(255, 255, 255, 0.88)';

                  const leftFill = isPpaPlane
                    ? isDark
                      ? 'rgba(8, 145, 178, 0.65)'
                      : 'rgba(2, 132, 199, 0.45)'
                    : isStripePlane
                      ? isDark
                        ? 'rgba(109, 40, 217, 0.5)'
                        : 'rgba(124, 58, 237, 0.3)'
                      : isDark
                        ? 'rgba(15, 23, 42, 0.88)'
                        : 'rgba(226, 232, 240, 0.9)';

                  const rightFill = isPpaPlane
                    ? isDark
                      ? 'rgba(14, 116, 144, 0.78)'
                      : 'rgba(3, 105, 161, 0.58)'
                    : isStripePlane
                      ? isDark
                        ? 'rgba(91, 33, 182, 0.62)'
                        : 'rgba(109, 40, 217, 0.4)'
                      : isDark
                        ? 'rgba(15, 23, 42, 0.96)'
                        : 'rgba(203, 213, 225, 0.95)';

                  const strokeColor = isPpaPlane
                    ? '#06B6D4'
                    : isSuspendDie
                      ? '#10B981'
                      : isStripePlane
                        ? '#8B5CF6'
                        : isDark
                          ? '#334155'
                          : '#94A3B8';

                  return (
                    <g
                      key={prism.key}
                      filter={
                        isPpaPlane
                          ? 'url(#cyanGlow)'
                          : isSuspendDie
                            ? 'url(#emeraldGlow)'
                            : undefined
                      }
                    >
                      <polygon
                        points={prism.leftFace}
                        fill={leftFill}
                        stroke={strokeColor}
                        strokeWidth={isPpaPlane ? 1.5 : 0.9}
                      />
                      <polygon
                        points={prism.rightFace}
                        fill={rightFill}
                        stroke={strokeColor}
                        strokeWidth={isPpaPlane ? 1.5 : 0.9}
                      />
                      <polygon
                        points={prism.topFace}
                        fill={topFill}
                        stroke={strokeColor}
                        strokeWidth={isPpaPlane ? 1.8 : 1}
                      />

                      {/* Subdivided Erase Blocks inside each Plane */}
                      {prism.blockTiles.map((tile) => {
                        const isPpaBlock =
                          isPpaPlane && tile.blockIdx === decoded.targetBlockVisual;
                        const isInspectedBlock =
                          inspectedCoord !== null &&
                          inspectedCoord.ch === prism.ch &&
                          inspectedCoord.die === prism.die &&
                          inspectedCoord.plane === prism.plane &&
                          inspectedCoord.block === tile.blockIdx;
                        const isStripeBlock =
                          isStripePlane && tile.blockIdx === stripeBlock;

                        const tileFill = isPpaBlock
                          ? '#06B6D4'
                          : isSuspendDie && tile.blockIdx === activeFocusCoord.block
                            ? '#10B981'
                            : isStripeBlock
                              ? isDark
                                ? '#8B5CF6'
                                : '#7C3AED'
                              : isInspectedBlock
                                ? '#F59E0B'
                                : isDark
                                  ? 'rgba(51, 65, 85, 0.72)'
                                  : 'rgba(226, 232, 240, 0.85)';

                        return (
                          <polygon
                            key={`${prism.key}-b${tile.blockIdx}`}
                            points={tile.points}
                            fill={tileFill}
                            stroke={
                              isPpaBlock || isInspectedBlock
                                ? '#FFFFFF'
                                : isDark
                                  ? 'rgba(148,163,184,0.35)'
                                  : 'rgba(100,116,139,0.4)'
                            }
                            strokeWidth={isPpaBlock || isInspectedBlock ? 1.5 : 0.6}
                            className="cursor-pointer transition-opacity hover:opacity-85"
                            onClick={() =>
                              setInspectedCoord({
                                ch: prism.ch,
                                die: prism.die,
                                plane: prism.plane,
                                block: tile.blockIdx,
                              })
                            }
                          >
                            <title>
                              {`CH${prism.ch} · Die ${prism.die} · Plane ${prism.plane} · Block ${tile.blockIdx}`}
                            </title>
                          </polygon>
                        );
                      })}
                    </g>
                  );
                })}

                {/* Die Row Callouts (rendered AFTER prisms in open left gutter — 0 occlusion) */}
                {isoMetrics.dieCallouts.map((dc) => {
                  const isTargetDie = dc.die === decoded.targetDie;
                  const pillRightX = dc.pillX + dc.pillW;
                  return (
                    <g key={`die-label-${dc.die}`} pointerEvents="none">
                      <line
                        x1={pillRightX}
                        y1={dc.pillCenterY}
                        x2={dc.anchorX - 3}
                        y2={dc.anchorY}
                        stroke={
                          isTargetDie
                            ? '#06B6D4'
                            : isDark
                              ? '#475569'
                              : '#94A3B8'
                        }
                        strokeWidth="1.2"
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={dc.anchorX - 3}
                        cy={dc.anchorY}
                        r="2.5"
                        fill={isTargetDie ? '#06B6D4' : '#94A3B8'}
                      />
                      <rect
                        x={dc.pillX}
                        y={dc.pillCenterY - 11}
                        width={dc.pillW}
                        height="22"
                        rx="6"
                        fill={
                          isTargetDie
                            ? isDark
                              ? 'rgba(8,47,73,0.94)'
                              : 'rgba(224,242,254,0.98)'
                            : isDark
                              ? 'rgba(15,23,42,0.94)'
                              : 'rgba(255,255,255,0.96)'
                        }
                        stroke={
                          isTargetDie
                            ? '#06B6D4'
                            : isDark
                              ? '#475569'
                              : '#CBD5E1'
                        }
                        strokeWidth="1.2"
                      />
                      <text
                        x={dc.pillX + dc.pillW * 0.5}
                        y={dc.pillCenterY + 3.5}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                        fill={
                          isTargetDie
                            ? isDark
                              ? '#67E8F9'
                              : '#0369A1'
                            : isDark
                              ? '#E2E8F0'
                              : '#334155'
                        }
                      >
                        DIE {dc.die} (CE{dc.die}#)
                      </text>
                    </g>
                  );
                })}

                {/* Right-Edge Plane Z-Stack Callouts (rendered AFTER prisms — 0 occlusion) */}
                {isoMetrics.planeCallouts.map((pc) => {
                  const isTargetPlane = pc.plane === decoded.targetPlane;
                  return (
                    <g key={`plane-label-${pc.plane}`} pointerEvents="none">
                      <line
                        x1={pc.anchorX + 3}
                        y1={pc.anchorY}
                        x2={pc.labelX - 3}
                        y2={pc.anchorY}
                        stroke={isTargetPlane ? '#10B981' : isDark ? '#475569' : '#94A3B8'}
                        strokeWidth="1.2"
                        strokeDasharray="3 2"
                      />
                      <rect
                        x={pc.labelX - 2}
                        y={pc.anchorY - 9}
                        width="52"
                        height="18"
                        rx="5"
                        fill={
                          isTargetPlane
                            ? isDark
                              ? 'rgba(6,78,59,0.92)'
                              : 'rgba(209,250,229,0.98)'
                            : isDark
                              ? 'rgba(15,23,42,0.92)'
                              : 'rgba(255,255,255,0.96)'
                        }
                        stroke={
                          isTargetPlane
                            ? '#10B981'
                            : isDark
                              ? '#334155'
                              : '#CBD5E1'
                        }
                      />
                      <text
                        x={pc.labelX + 24}
                        y={pc.anchorY + 3.2}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                        fill={
                          isTargetPlane
                            ? isDark
                              ? '#6EE7B7'
                              : '#047857'
                            : isDark
                              ? '#CBD5E1'
                              : '#334155'
                        }
                      >
                        PLN {pc.plane}
                      </text>
                    </g>
                  );
                })}

                {/* Floating Target PPA Beacon Pin */}
                {(() => {
                  const targetPrism = isoMetrics.prisms.find(
                    (p) =>
                      p.ch === decoded.targetChannel &&
                      p.die === decoded.targetDie &&
                      p.plane === decoded.targetPlane,
                  );
                  const targetTile = targetPrism?.blockTiles[decoded.targetBlockVisual];
                  if (!targetTile) return null;
                  const bx = targetTile.center.x;
                  const by = targetTile.center.y;
                  const labelX = Math.min(745, Math.max(185, bx));
                  const labelY = Math.max(30, by - 46);
                  return (
                    <g pointerEvents="none">
                      <line
                        x1={bx}
                        y1={by}
                        x2={labelX}
                        y2={labelY + 12}
                        stroke="#06B6D4"
                        strokeWidth="1.8"
                        strokeDasharray="3 2"
                      />
                      <circle cx={bx} cy={by} r="4" fill="#FFFFFF" stroke="#06B6D4" strokeWidth="2" />
                      <rect
                        x={labelX - 78}
                        y={labelY - 12}
                        width="156"
                        height="24"
                        rx="6"
                        fill={isDark ? '#082F49' : '#0284C7'}
                        stroke="#22D3EE"
                        strokeWidth="1.2"
                      />
                      <text
                        x={labelX}
                        y={labelY + 3.5}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                        fill="#FFFFFF"
                      >
                        PPA: CH{decoded.targetChannel}·D{decoded.targetDie}·P
                        {decoded.targetPlane}·B{decoded.targetBlockVisual}
                      </text>
                    </g>
                  );
                })()}
              </svg>
            </div>
          </div>

          {/* Right Column: Selected 3D Silicon Coordinate Inspector + Cell Mode Details */}
          <div className="flex flex-col gap-3 xl:col-span-4">
            <div className={`rounded-xl border p-3.5 ${subPanelSurface}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-cyan-400">
                  {inspectedCoord ? 'Clicked 3D Prism Coordinate' : 'Synced PPA 3D Coordinate'}
                </div>
                {inspectedCoord && (
                  <button
                    type="button"
                    onClick={() => setInspectedCoord(null)}
                    className="cursor-pointer font-mono text-[10px] text-slate-500 underline hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    Follow PPA
                  </button>
                )}
              </div>

              <div className="mt-2 grid grid-cols-4 gap-1.5 font-mono">
                {[
                  { k: 'CH', v: `CH${activeFocusCoord.ch}`, c: 'text-blue-600 dark:text-blue-400' },
                  { k: 'DIE', v: `D${activeFocusCoord.die}`, c: 'text-amber-600 dark:text-amber-400' },
                  {
                    k: 'PLN',
                    v: `P${activeFocusCoord.plane}`,
                    c: 'text-emerald-600 dark:text-emerald-400',
                  },
                  {
                    k: 'BLK',
                    v: `B${activeFocusCoord.block}`,
                    c: 'text-violet-600 dark:text-violet-400',
                  },
                ].map((item) => (
                  <div
                    key={item.k}
                    className={`rounded-lg border px-2 py-1.5 text-center ${
                      isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="text-[9px] text-slate-500 dark:text-slate-400">
                      {item.k}
                    </div>
                    <div className={`text-xs font-bold ${item.c}`}>{item.v}</div>
                  </div>
                ))}
              </div>

              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Cell Mode</span>
                  <span className="font-mono font-bold">{activeCellMode.label}</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-slate-500 dark:text-slate-400">Wordline Pages</span>
                  <div className="flex flex-wrap justify-end gap-1">
                    {activeCellMode.pageTypes.map((pt) => (
                      <span
                        key={pt}
                        className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                          isDark
                            ? 'border-slate-700 bg-slate-900 text-slate-200'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {pt}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-1 font-mono text-center">
                  <div
                    className={`rounded-lg border p-1.5 ${
                      isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="text-[9px] text-slate-500">tR (Read)</div>
                    <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      {formatLatencyUs(activeCellMode.tReadUs)}
                    </div>
                  </div>
                  <div
                    className={`rounded-lg border p-1.5 ${
                      isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="text-[9px] text-slate-500">tPROG</div>
                    <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                      {formatLatencyUs(activeCellMode.tProgUs)}
                    </div>
                  </div>
                  <div
                    className={`rounded-lg border p-1.5 ${
                      isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="text-[9px] text-slate-500">tBERS</div>
                    <div className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                      {activeCellMode.tEraseMs} ms
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Suspend & Tail Latency Note */}
            <div className={`flex-1 rounded-xl border p-3.5 ${subPanelSurface}`}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Program/Erase Suspend &amp; QoS Preemption
                </span>
                <ProvenanceBadge provenance={activeCellMode.provenance} compact />
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                <SpecRichText text={activeCellMode.suspendNote} />
              </p>
              {suspendPreempt && (
                <div
                  className={`mt-2.5 rounded-lg border px-2.5 py-2 font-mono text-[11px] ${
                    isDark
                      ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  }`}
                >
                  Read preempted in ~{formatLatencyUs(activeCellMode.tReadUs)} vs.{' '}
                  {formatLatencyUs(activeCellMode.tProgUs + activeCellMode.tReadUs)} stalled (
                  {Math.max(
                    1,
                    Math.round(
                      (activeCellMode.tProgUs + activeCellMode.tReadUs) /
                        activeCellMode.tReadUs,
                    ),
                  )}
                  × tail-latency win!)
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Die-Interleaving Timing Waterfall SVG */}
        <div
          className={`border-t px-4 py-3.5 ${
            isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50/50'
          }`}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Die-Interleaving Timing Waterfall · Channel {activeFocusCoord.ch} (Pipelined ONFI Bus + Array Overlap)
              </span>
            </div>
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
              Non-linear visual scale — exact {activeCellMode.label} timings labeled
            </span>
          </div>

          <div className="overflow-x-auto">
            <svg
              viewBox="0 0 880 148"
              className="block h-auto w-full min-w-[600px]"
              role="img"
              aria-label="Die-interleaving ONFI bus and NAND array timing waterfall"
            >
              {/* Row Backgrounds */}
              {[
                { y: 12, label: `CH${activeFocusCoord.ch} ONFI Bus` },
                { y: 54, label: 'Die 0 (Pln 0+1)' },
                { y: 96, label: 'Die 1 (Pln 0+1)' },
              ].map((row, idx) => (
                <g key={row.label}>
                  <rect
                    x="130"
                    y={row.y}
                    width="738"
                    height="32"
                    rx="6"
                    fill={
                      isDark
                        ? idx === 0
                          ? 'rgba(30,41,59,0.65)'
                          : 'rgba(15,23,42,0.8)'
                        : idx === 0
                          ? '#EFF6FF'
                          : '#FFFFFF'
                    }
                    stroke={isDark ? '#1E293B' : '#E2E8F0'}
                  />
                  <text
                    x="122"
                    y={row.y + 20}
                    textAnchor="end"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill={isDark ? '#CBD5E1' : '#334155'}
                  >
                    {row.label}
                  </text>
                </g>
              ))}

              {/* Row 1: Shared ONFI Channel Bus Pipelined Transfers */}
              <g fontFamily="var(--font-mono)" fontSize="9.5" fontWeight="700">
                <rect x="140" y="17" width="84" height="22" rx="4" fill="#2563EB" />
                <text x="182" y="31" textAnchor="middle" fill="#FFFFFF">
                  D0 Xfer (~12µs)
                </text>

                <rect x="228" y="17" width="84" height="22" rx="4" fill="#7C3AED" />
                <text x="270" y="31" textAnchor="middle" fill="#FFFFFF">
                  D1 Xfer (~12µs)
                </text>

                {suspendPreempt && (
                  <>
                    <rect x="386" y="17" width="110" height="22" rx="4" fill="#10B981" />
                    <text x="441" y="31" textAnchor="middle" fill="#FFFFFF">
                      Host Read Out!
                    </text>
                  </>
                )}

                <rect
                  x={suspendPreempt ? 598 : 576}
                  y="17"
                  width={suspendPreempt ? 80 : 90}
                  height="22"
                  rx="4"
                  fill="#2563EB"
                />
                <text
                  x={suspendPreempt ? 638 : 621}
                  y="31"
                  textAnchor="middle"
                  fill="#FFFFFF"
                >
                  D0 Next Burst
                </text>

                <rect
                  x={suspendPreempt ? 682 : 672}
                  y="17"
                  width={suspendPreempt ? 80 : 90}
                  height="22"
                  rx="4"
                  fill="#7C3AED"
                />
                <text
                  x={suspendPreempt ? 722 : 717}
                  y="31"
                  textAnchor="middle"
                  fill="#FFFFFF"
                >
                  D1 Erase CMD
                </text>
              </g>

              {/* Row 2: Die 0 (Multi-Plane tPROG with optional Program Suspend Preemption) */}
              <g fontFamily="var(--font-mono)" fontSize="9.5" fontWeight="700">
                <rect
                  x="140"
                  y="59"
                  width="84"
                  height="22"
                  rx="4"
                  fill={isDark ? '#1D4ED8' : '#3B82F6'}
                  opacity="0.7"
                />
                <text x="182" y="73" textAnchor="middle" fill="#FFFFFF">
                  Latch Pln0+1
                </text>

                {suspendPreempt ? (
                  <>
                    <rect x="228" y="59" width="118" height="22" rx="4" fill="#D97706" />
                    <text x="287" y="73" textAnchor="middle" fill="#FFFFFF">
                      tPROG Part 1
                    </text>
                    <rect
                      x="350"
                      y="59"
                      width="146"
                      height="22"
                      rx="4"
                      fill="#10B981"
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                    <text x="423" y="73" textAnchor="middle" fill="#FFFFFF">
                      SUSPEND · tR {formatLatencyUs(activeCellMode.tReadUs)}
                    </text>
                    <rect x="500" y="59" width="94" height="22" rx="4" fill="#D97706" />
                    <text x="547" y="73" textAnchor="middle" fill="#FFFFFF">
                      tPROG Resume
                    </text>
                  </>
                ) : (
                  <>
                    <rect x="228" y="59" width="338" height="22" rx="4" fill="#D97706" />
                    <text x="397" y="73" textAnchor="middle" fill="#FFFFFF">
                      Multi-Plane ISPP tPROG ({formatLatencyUs(activeCellMode.tProgUs)} · R/B#=0)
                    </text>
                  </>
                )}

                <rect
                  x={suspendPreempt ? 682 : 668}
                  y="59"
                  width={suspendPreempt ? 176 : 190}
                  height="22"
                  rx="4"
                  fill="#0891B2"
                />
                <text
                  x={suspendPreempt ? 770 : 763}
                  y="73"
                  textAnchor="middle"
                  fill="#FFFFFF"
                >
                  Next Pipelined tR / tPROG
                </text>
              </g>

              {/* Row 3: Die 1 (Overlapped Interleaved Program + Erase) */}
              <g fontFamily="var(--font-mono)" fontSize="9.5" fontWeight="700">
                <rect
                  x="228"
                  y="101"
                  width="84"
                  height="22"
                  rx="4"
                  fill={isDark ? '#6D28D9' : '#7C3AED'}
                  opacity="0.75"
                />
                <text x="270" y="115" textAnchor="middle" fill="#FFFFFF">
                  Latch Pln0+1
                </text>

                <rect x="316" y="101" width="346" height="22" rx="4" fill="#B45309" />
                <text x="489" y="115" textAnchor="middle" fill="#FFFFFF">
                  Interleaved tPROG ({formatLatencyUs(activeCellMode.tProgUs)} overlapped with Die 0)
                </text>

                <rect x="766" y="101" width="94" height="22" rx="4" fill="#E11D48" />
                <text x="813" y="115" textAnchor="middle" fill="#FFFFFF">
                  tBERS {activeCellMode.tEraseMs}ms
                </text>
              </g>

              {/* Bottom Time Axis */}
              <line
                x1="130"
                y1="140"
                x2="868"
                y2="140"
                stroke={isDark ? '#334155' : '#CBD5E1'}
                strokeWidth="1"
              />
              <text
                x="134"
                y="147"
                fontSize="9"
                fontFamily="var(--font-mono)"
                fill={isDark ? '#64748B' : '#64748B'}
              >
                t = 0 µs (Bus Burst)
              </text>
              <text
                x="490"
                y="147"
                textAnchor="middle"
                fontSize="9"
                fontFamily="var(--font-mono)"
                fill={isDark ? '#64748B' : '#64748B'}
              >
                Array Busy Overlapped Across Interleaved Dies →
              </text>
              <text
                x="864"
                y="147"
                textAnchor="end"
                fontSize="9"
                fontFamily="var(--font-mono)"
                fill={isDark ? '#64748B' : '#64748B'}
              >
                tBERS ({activeCellMode.tEraseMs} ms)
              </text>
            </svg>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* PANEL B: Interactive Host LBA -> IU -> L2P -> PPA Bit-Slicer         */}
      {/* ==================================================================== */}
      <section className={`overflow-hidden rounded-2xl border ${cardSurface}`}>
        <div
          className={`flex flex-col gap-3 border-b px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between ${
            isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-cyan-600/15 text-cyan-600 dark:bg-cyan-500/20 dark:text-cyan-300">
                <Binary className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-display text-sm font-bold tracking-tight sm:text-base">
                Panel B · Host LBA → Indirection Unit (IU) → DRAM L2P → PPA Bit-Slicer
              </h2>
              <ProvenanceBadge provenance={activeIu.provenance} compact />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Sweep SLBA, transfer length, and IU granularity to inspect live PPA bit fields,
              light up the exact target 3D Die/Plane/Block above, and observe sub-IU RMW &amp; OCP
              Log C0h SMART-21 penalties.
            </p>
          </div>

          {/* IU Granularity Toggle */}
          <div className="flex flex-wrap items-center gap-1.5">
            {iuConfigs.map((cfg) => {
              const active = cfg.id === activeIu.id;
              return (
                <button
                  key={cfg.id}
                  type="button"
                  onClick={() => {
                    setSelectedIuId(cfg.id);
                    const inferredCell = inferCellModeForIu(cfg, cellModes);
                    if (inferredCell) setSelectedCellModeId(inferredCell);
                  }}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 font-mono text-[11px] font-bold transition-all ${
                    active
                      ? 'border-cyan-500 bg-cyan-600 text-white shadow-sm dark:border-cyan-400 dark:bg-cyan-500/25 dark:text-cyan-100'
                      : isDark
                        ? 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 p-4">
          {/* Controls Row: SLBA Hex/Slider + Quick Align Presets + Transfer Size */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* SLBA Input & Slider */}
            <div className={`rounded-xl border p-3 lg:col-span-7 ${subPanelSurface}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-mono text-xs font-bold">
                  <span className="text-slate-500 dark:text-slate-400">Host SLBA (4K LBA):</span>
                  <div
                    className={`inline-flex items-center rounded-lg border px-2 py-1 ${
                      isDark ? 'border-slate-700 bg-slate-900' : 'border-slate-300 bg-white'
                    }`}
                  >
                    <span className="text-slate-400">0x</span>
                    <input
                      type="text"
                      value={slbaInput}
                      onChange={(e) => handleSlbaHexInput(e.target.value)}
                      aria-label="Host SLBA hexadecimal value"
                      className="w-14 bg-transparent font-mono text-xs font-bold text-slate-900 focus:outline-none dark:text-cyan-200"
                    />
                  </div>
                  <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    (dec {slba})
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-1">
                  {[
                    { label: '-1', delta: -1 },
                    { label: '+1', delta: 1 },
                    { label: '+4', delta: 4 },
                  ].map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() => handleSlbaChange(slba + btn.delta)}
                      className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                        isDark
                          ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleSlbaChange(0x0010)}
                    className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      isDark
                        ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-950/70'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    Aligned 0x0010
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSlbaChange(0x0011)}
                    className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      isDark
                        ? 'border-amber-500/40 bg-amber-950/40 text-amber-300 hover:bg-amber-950/70'
                        : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    Unaligned 0x0011
                  </button>
                </div>
              </div>

              <div className="mt-2.5 flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={255}
                  value={Math.min(255, slba)}
                  onChange={(e) => handleSlbaChange(Number(e.target.value))}
                  aria-label="SLBA quick sweep slider"
                  className="h-1.5 flex-1 cursor-pointer accent-cyan-600 dark:accent-cyan-400"
                />
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  Sweep 0x0000..0x00FF
                </span>
              </div>
            </div>

            {/* Transfer Size Selector */}
            <div className={`rounded-xl border p-3 lg:col-span-5 ${subPanelSurface}`}>
              <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Host Write Transfer Size (NLB)
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {TRANSFER_SIZES_BYTES.map((sz) => {
                  const active = transferBytes === sz;
                  const kib = sz / 1024;
                  const lbas = Math.max(1, Math.round(sz / activeIu.lbaBytes));
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setTransferBytes(sz)}
                      className={`cursor-pointer rounded-lg border px-2 py-1.5 text-center font-mono transition-colors ${
                        active
                          ? 'border-blue-500 bg-blue-600 text-white shadow-sm'
                          : isDark
                            ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold">{kib} KiB</div>
                      <div
                        className={`text-[9.5px] ${
                          active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {lbas} LBA{lbas > 1 ? 's' : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3-Step Translation Strip: Host LBA -> IU Split -> DRAM L2P Lookup */}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            <div className={`rounded-xl border p-3 ${subPanelSurface}`}>
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                1. Host Write Request
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                SLBA {toHex(decoded.slba, 4)} · {decoded.transferBytes / 1024} KiB
              </div>
              <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                {decoded.transferLbas} × {activeIu.lbaBytes / 1024} KiB logical block
                {decoded.transferLbas > 1 ? 's' : ''} (NLB = {decoded.transferLbas - 1})
              </div>
            </div>

            <div className={`rounded-xl border p-3 ${subPanelSurface}`}>
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                2. FTL Indirection Unit Split ({activeIu.iuBytes / 1024} KiB IU)
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-2 font-mono text-sm font-bold">
                <span className="text-cyan-700 dark:text-cyan-300">
                  IU #{toHex(decoded.iuIndex, 4)}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10.5px] ${
                    decoded.isStartUnaligned
                      ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  Offset +{decoded.intraIuByteOffset / 1024} KiB
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                Touches {decoded.touchedIus} physical IU{decoded.touchedIus > 1 ? 's' : ''} (
                {decoded.mediaBytesWritten / 1024} KiB media footprint)
              </div>
            </div>

            <div className={`rounded-xl border p-3 ${subPanelSurface}`}>
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                3. DRAM L2P Lookup → 3D Flash Cube
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-blue-700 dark:text-sky-300">
                PPA {toHex(decoded.ppaWord, 8)}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                Lit in 3D Array ↑: CH{decoded.targetChannel} · D{decoded.targetDie} · P
                {decoded.targetPlane} · B{decoded.targetBlockVisual}
              </div>
            </div>
          </div>

          {/* RMW Penalty / Alignment Alert Banner */}
          {decoded.hasRmwPenalty ? (
            <div
              className={`rounded-xl border p-3.5 ${
                isDark
                  ? 'border-amber-500/50 bg-amber-950/40 text-amber-100'
                  : 'border-amber-400 bg-amber-50 text-amber-950'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        READ-MODIFY-WRITE (RMW) PENALTY · {decoded.rmwRatio.toFixed(1)}× MEDIA WRITE
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${
                          decoded.isStartUnaligned
                            ? 'border-rose-500/50 bg-rose-500/15 text-rose-800 dark:text-rose-200'
                            : 'border-amber-500/50 bg-amber-500/15 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        {decoded.isStartUnaligned
                          ? 'OCP Log C0h SMART-21 (Unaligned I/O): +1'
                          : 'Start Aligned (SMART-21 +0 · Sub-NPWG RMW)'}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed">
                      Writing {decoded.transferBytes / 1024} KiB at SLBA{' '}
                      <code className="font-mono font-bold">{toHex(decoded.slba, 4)}</code> onto a{' '}
                      {activeIu.iuBytes / 1024} KiB IU forces the FTL to read{' '}
                      {decoded.touchedIus} existing {activeIu.iuBytes / 1024} KiB IU
                      {decoded.touchedIus > 1 ? 's' : ''} from NAND (~
                      {formatLatencyUs(activeCellMode.tReadUs)}), merge modified sectors in DRAM,
                      and program {decoded.mediaBytesWritten / 1024} KiB out-of-place.
                    </p>
                    <p className="text-[11px] opacity-90">
                      <SpecRichText text={activeIu.ocpCounterRef} />
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                isDark
                  ? 'border-emerald-500/35 bg-emerald-950/30 text-emerald-100'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-950'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  <strong className="font-mono uppercase">Clean IU-Aligned Write (1.0×):</strong>{' '}
                  Full {activeIu.iuBytes / 1024} KiB IU boundary matched — zero RMW read stall and
                  zero OCP Log C0h SMART-21 unaligned increment.
                </span>
              </div>
              <span className="font-mono text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                NPWG-Aligned · Direct Program
              </span>
            </div>
          )}

          {/* Color-Coded PPA Bit-Slicer Bar (100% driven by workbench.addressSlices) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {decoded.totalBits}-Bit Physical Page Address (PPA) Bit-Slice Decomposition
                </span>
                <ProvenanceBadge provenance={activeSlice.provenance} compact />
              </div>
              <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                Click any bit-field slice to inspect mapping semantics
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
              {decoded.slices.map((item) => {
                const isSelected = item.slice.id === activeSlice.id;
                return (
                  <button
                    key={item.slice.id}
                    type="button"
                    onClick={() => setSelectedSliceId(item.slice.id)}
                    style={{
                      borderColor: isSelected ? item.slice.color : undefined,
                      boxShadow: isSelected ? `0 0 0 1px ${item.slice.color}` : undefined,
                    }}
                    className={`flex cursor-pointer flex-col rounded-xl border p-2.5 text-left transition-all ${
                      isDark
                        ? 'border-slate-800 bg-slate-950/80 hover:border-slate-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-white"
                        style={{ backgroundColor: item.slice.color }}
                      >
                        {item.slice.shortLabel}
                      </span>
                      <span className="font-mono text-[9.5px] text-slate-500 dark:text-slate-400">
                        [{item.msb}:{item.lsb}] ({item.slice.bitWidth}b)
                      </span>
                    </div>
                    <div className="mt-1.5 truncate font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {item.slice.field}
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-1 font-mono">
                      <span
                        className="text-sm font-extrabold"
                        style={{ color: item.slice.color }}
                      >
                        {item.hex}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        dec {item.value}
                      </span>
                    </div>
                    <div
                      className={`mt-1 truncate rounded px-1.5 py-0.5 font-mono text-[9.5px] ${
                        isDark ? 'bg-slate-900 text-slate-300' : 'bg-slate-100 text-slate-700'
                      }`}
                      title={`Binary: ${item.binary}`}
                    >
                      0b{item.binary}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Slice + IU Architecture Note */}
            <div className={`grid grid-cols-1 gap-3 rounded-xl border p-3 md:grid-cols-2 ${subPanelSurface}`}>
              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-2 font-mono text-[10.5px] font-bold">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: activeSlice.color }}
                  />
                  <span>
                    {activeSlice.field} ({activeSlice.bitWidth} bits · Axis:{' '}
                    {activeSlice.mapsToAxis.toUpperCase()})
                  </span>
                </div>
                <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                  <SpecRichText text={activeSlice.meaning} />
                </p>
              </div>
              <div className="space-y-1 text-xs md:border-l md:border-slate-200/80 md:pl-3 dark:md:border-slate-800">
                <div className="font-mono text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
                  {activeIu.label} · L2P &amp; RMW Mechanics
                </div>
                <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                  <SpecRichText text={activeIu.rmwPenaltyNote} />
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* PANEL C: Live Placement, GC & WAF Arena (Standard vs. FDP vs. ZNS)   */}
      {/* ==================================================================== */}
      <section className={`overflow-hidden rounded-2xl border ${cardSurface}`}>
        <div
          className={`flex flex-col gap-3 border-b px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between ${
            isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-600/15 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300">
                <Cpu className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-display text-sm font-bold tracking-tight sm:text-base">
                Panel C · Live Placement, Garbage Collection &amp; WAF Arena
              </h2>
              <ProvenanceBadge provenance={activePlacement.provenance} compact />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Drive Hot &amp; Cold write streams, overwrite Hot data, and trigger GC / Reclaim to
              watch Write Amplification diverge across Standard Mixed LBA, NVMe FDP, and ZNS.
            </p>
          </div>

          {/* Placement Mode Switcher (driven by workbench.placementModes) */}
          <div className="flex flex-wrap items-center gap-1.5">
            {placementModes.map((mode) => {
              const active = mode.id === activePlacement.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSelectedPlacementId(mode.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-left transition-all ${
                    active
                      ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm dark:border-emerald-400 dark:bg-emerald-500/25 dark:text-emerald-100'
                      : isDark
                        ? 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-mono text-[11px] font-bold">{mode.label}</div>
                  <div
                    className={`font-mono text-[9.5px] ${
                      active
                        ? 'text-emerald-100 dark:text-emerald-200/90'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {mode.badge}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 p-4">
          {/* Interactive Simulation Controls + Live WAF KPI Bar */}
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  updateCurrentArena((prev) =>
                    stepWriteStream(prev, activePlacement.gcBehavior, 'hot', 4),
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 font-mono text-[11px] font-bold text-white shadow-sm transition-colors hover:bg-rose-500"
              >
                <Flame className="h-3.5 w-3.5" />
                <span>+ Write Hot Stream</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  updateCurrentArena((prev) =>
                    stepWriteStream(prev, activePlacement.gcBehavior, 'cold', 4),
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 font-mono text-[11px] font-bold text-white shadow-sm transition-colors hover:bg-sky-500"
              >
                <Snowflake className="h-3.5 w-3.5" />
                <span>+ Write Cold Stream</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  updateCurrentArena((prev) =>
                    stepInvalidateHot(prev, activePlacement.gcBehavior),
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 font-mono text-[11px] font-bold text-white shadow-sm transition-colors hover:bg-amber-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Overwrite / Deallocate Hot</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  updateCurrentArena((prev) =>
                    stepRunGcOrReset(prev, activePlacement.gcBehavior),
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-mono text-[11px] font-bold text-white shadow-sm transition-colors hover:bg-emerald-500"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>
                  {activePlacement.gcBehavior === 'zns-host-sequential'
                    ? 'Host Zone Reset (ZNS)'
                    : 'Run GC / Reclaim'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  updateCurrentArena(() =>
                    createSeededArena(activePlacement.gcBehavior),
                  )
                }
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
                  isDark
                    ? 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Arena</span>
              </button>
            </div>

            {/* Live WAF Telemetry Strip */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {[
                { label: 'Host Writes', val: `${currentArena.hostWrites} pg` },
                { label: 'Media Writes', val: `${currentArena.mediaWrites} pg` },
                { label: 'GC Copies', val: `${currentArena.gcCopies} pg` },
                { label: 'Block Erases', val: `${currentArena.erases}` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`rounded-lg border px-2.5 py-1.5 text-center font-mono ${subPanelSurface}`}
                >
                  <div className="text-[9px] uppercase text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </div>
                  <div className="text-xs font-bold">{stat.val}</div>
                </div>
              ))}
              <div
                className={`col-span-2 rounded-lg border px-3 py-1.5 text-center font-mono sm:col-span-1 ${
                  liveWaf <= 1.05
                    ? isDark
                      ? 'border-emerald-500/45 bg-emerald-950/50 text-emerald-200'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : liveWaf < 1.5
                      ? isDark
                        ? 'border-amber-500/45 bg-amber-950/50 text-amber-200'
                        : 'border-amber-300 bg-amber-50 text-amber-900'
                      : isDark
                        ? 'border-rose-500/50 bg-rose-950/50 text-rose-200'
                        : 'border-rose-300 bg-rose-50 text-rose-900'
                }`}
              >
                <div className="text-[9px] uppercase opacity-80">Live WAF</div>
                <div className="text-sm font-extrabold">{liveWaf.toFixed(2)}×</div>
              </div>
            </div>
          </div>

          {/* ZNS Status BCh Callout if triggered */}
          {currentArena.znsAlert && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                isDark
                  ? 'border-rose-500/45 bg-rose-950/40 text-rose-100'
                  : 'border-rose-300 bg-rose-50 text-rose-950'
              }`}
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <SpecRichText text={currentArena.znsAlert} />
              </div>
            </div>
          )}

          {/* Visual Superblocks / Reclaim Units / Zones Matrix */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {currentArena.units.map((unit) => {
              const validCount = unit.cells.filter(
                (c) => c === 'hot' || c === 'cold' || c === 'gc-cold',
              ).length;
              const staleCount = unit.cells.filter((c) => c === 'stale').length;

              return (
                <div
                  key={unit.id}
                  className={`flex flex-col rounded-xl border p-3 ${subPanelSurface}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-extrabold">{unit.label}</span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      P/E: {unit.eraseCount}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[10px] font-semibold text-blue-700 dark:text-cyan-300">
                    {unit.roleTag}
                  </div>

                  {/* 4x4 Page Grid */}
                  <div className="mt-2.5 grid grid-cols-4 gap-1">
                    {unit.cells.map((cell, idx) => {
                      const isZnsWp =
                        activePlacement.gcBehavior === 'zns-host-sequential' &&
                        idx === unit.writePointer &&
                        unit.writePointer < PAGES_PER_ARENA_UNIT;

                      const cellStyle =
                        cell === 'hot'
                          ? 'border-rose-500/50 bg-rose-500/85 text-white'
                          : cell === 'cold'
                            ? 'border-sky-500/50 bg-sky-600/85 text-white'
                            : cell === 'gc-cold'
                              ? 'border-violet-500/60 bg-violet-600/85 text-white'
                              : cell === 'stale'
                                ? isDark
                                  ? 'border-amber-500/50 bg-amber-950/60 text-amber-300 line-through'
                                  : 'border-amber-400 bg-amber-100 text-amber-800 line-through'
                                : isZnsWp
                                  ? 'border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500'
                                  : isDark
                                    ? 'border-slate-800 bg-slate-900/70 text-slate-600'
                                    : 'border-slate-200 bg-white text-slate-400';

                      const cellLabel =
                        cell === 'hot'
                          ? 'HOT'
                          : cell === 'cold'
                            ? 'CLD'
                            : cell === 'gc-cold'
                              ? 'GC'
                              : cell === 'stale'
                                ? 'INV'
                                : isZnsWp
                                  ? 'WP▸'
                                  : '·';

                      return (
                        <div
                          key={`${unit.id}-p${idx}`}
                          className={`flex h-7 items-center justify-center rounded border font-mono text-[9.5px] font-bold ${cellStyle}`}
                          title={`${unit.label} Page ${idx}: ${cell}`}
                        >
                          {cellLabel}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    <span>Valid: {validCount}</span>
                    <span>Stale: {staleCount}</span>
                    <span>
                      {activePlacement.gcBehavior === 'zns-host-sequential'
                        ? `WP: ${unit.writePointer}/${PAGES_PER_ARENA_UNIT}`
                        : `Free: ${PAGES_PER_ARENA_UNIT - validCount - staleCount}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Page Legend */}
          <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> HOT Valid
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-600" /> CLD Valid
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-violet-600" /> GC Migrated Copy
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-amber-400 bg-amber-200 dark:bg-amber-900" />{' '}
              INV Stale (Overwritten / Trimmed)
            </span>
            {activePlacement.gcBehavior === 'zns-host-sequential' && (
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm border border-emerald-500 bg-emerald-500/20" />{' '}
                WP▸ Sequential Write Pointer
              </span>
            )}
          </div>

          {/* Mode Normative Spec & Stream Mapping Breakdown + Event Trace */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className={`space-y-2 rounded-xl border p-3.5 text-xs lg:col-span-7 ${subPanelSurface}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  {activePlacement.label} · Typical WAF: {activePlacement.wafTypical}
                </span>
                <ProvenanceBadge provenance={activePlacement.provenance} compact />
              </div>
              <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                <SpecRichText text={activePlacement.streamMappingNote} />
              </p>
              <p className="leading-relaxed text-slate-600 dark:text-slate-400">
                <SpecRichText text={activePlacement.specSummary} />
              </p>
              <div className="rounded-lg border border-slate-200/80 bg-white/80 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
                <strong className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Tail-Latency Impact:{' '}
                </strong>
                <SpecRichText text={activePlacement.tailLatencyNote} />
              </div>
            </div>

            <div className={`rounded-xl border p-3.5 lg:col-span-5 ${subPanelSurface}`}>
              <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Live Controller / Protocol Event Trace
              </div>
              <div className="space-y-1.5">
                {currentArena.events.map((ev) => (
                  <div
                    key={ev.id}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${
                      ev.tone === 'ok'
                        ? isDark
                          ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-200'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : ev.tone === 'warn'
                          ? isDark
                            ? 'border-amber-500/35 bg-amber-950/30 text-amber-200'
                            : 'border-amber-200 bg-amber-50 text-amber-900'
                          : ev.tone === 'error'
                            ? isDark
                              ? 'border-rose-500/40 bg-rose-950/35 text-rose-200'
                              : 'border-rose-200 bg-rose-50 text-rose-900'
                            : isDark
                              ? 'border-slate-800 bg-slate-900/80 text-slate-300'
                              : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <SpecRichText text={ev.text} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* Bottom Bridge: Jump to 3D Map Block & Animated Protocol Flows        */}
      {/* ==================================================================== */}
      <section className={`rounded-2xl border p-4 ${cardSurface}`}>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-7">
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Jump to 3D Map Block →
            </div>
            <div className="flex flex-wrap gap-1.5">
              {workbench.anchorEntityIds.map((entityId) => (
                <button
                  key={entityId}
                  type="button"
                  onClick={() => onNavigateToEntity(entityId)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                    isDark
                      ? 'border-slate-700 bg-slate-950/80 text-slate-200 hover:border-cyan-400 hover:text-cyan-200'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800'
                  }`}
                >
                  <span>{formatIdentifierLabel(entityId)}</span>
                  <ArrowRight className="h-3 w-3 opacity-70" />
                </button>
              ))}
            </div>
          </div>

          {workbench.relatedFlowIds && workbench.relatedFlowIds.length > 0 && (
            <div className="space-y-2 lg:col-span-5 lg:border-l lg:border-slate-200/80 lg:pl-4 dark:lg:border-slate-800">
              <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Launch Animated 3D Protocol Flow →
              </div>
              <div className="flex flex-wrap gap-1.5">
                {workbench.relatedFlowIds.map((flowId) => (
                  <button
                    key={flowId}
                    type="button"
                    onClick={() => onStartFlow(flowId)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                      isDark
                        ? 'border-blue-500/35 bg-blue-950/40 text-blue-200 hover:border-blue-400 hover:bg-blue-900/50'
                        : 'border-blue-200 bg-blue-50 text-blue-800 hover:border-blue-400 hover:bg-blue-100'
                    }`}
                  >
                    <Play className="h-2.5 w-2.5 fill-current" />
                    <span>{formatIdentifierLabel(flowId)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
