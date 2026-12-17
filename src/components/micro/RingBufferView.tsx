import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RingBufferSlot, RingBufferSlotState, RingBufferVisual } from '../../schema/atlas';

export interface RingBufferViewProps {
  visual: RingBufferVisual;
  compact?: boolean;
  className?: string;
}

const SLOT_STATE_STYLES: Record<
  RingBufferSlotState,
  { color: string; bg: string; border: string; label: string }
> = {
  free: {
    color: '#64748B',
    bg: 'rgba(100, 116, 139, 0.08)',
    border: 'rgba(100, 116, 139, 0.30)',
    label: 'free',
  },
  queued: {
    color: '#2563EB',
    bg: 'rgba(37, 99, 235, 0.14)',
    border: 'rgba(37, 99, 235, 0.48)',
    label: 'queued',
  },
  active: {
    color: '#0891B2',
    bg: 'rgba(8, 145, 178, 0.16)',
    border: 'rgba(8, 145, 178, 0.55)',
    label: 'active',
  },
  completed: {
    color: '#059669',
    bg: 'rgba(5, 150, 105, 0.14)',
    border: 'rgba(5, 150, 105, 0.48)',
    label: 'completed',
  },
  error: {
    color: '#E11D48',
    bg: 'rgba(225, 29, 72, 0.15)',
    border: 'rgba(225, 29, 72, 0.55)',
    label: 'error',
  },
  reserved: {
    color: '#D97706',
    bg: 'rgba(217, 119, 6, 0.14)',
    border: 'rgba(217, 119, 6, 0.48)',
    label: 'reserved',
  },
};

export function RingBufferView({
  visual,
  compact = false,
  className = '',
}: RingBufferViewProps) {
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
  const [viewLayout, setViewLayout] = useState<'auto' | 'radial' | 'linear'>('auto');

  const resolvedSlots = useMemo<RingBufferSlot[]>(() => {
    const slotMap = new Map<number, RingBufferSlot>();
    for (const slot of visual.slots) {
      slotMap.set(slot.index, slot);
    }
    if (visual.capacity <= 64) {
      const result: RingBufferSlot[] = [];
      for (let i = 0; i < visual.capacity; i++) {
        result.push(
          slotMap.get(i) ?? {
            index: i,
            id: `slot-${i}`,
            label: `Slot ${i}`,
            state: 'free',
          },
        );
      }
      return result;
    }
    return [...visual.slots].sort((a, b) => a.index - b.index);
  }, [visual.slots, visual.capacity]);

  const pointersByIndex = useMemo(() => {
    const map = new Map<number, RingBufferVisual['pointers']>();
    for (const ptr of visual.pointers) {
      const idx = visual.capacity > 0 ? ptr.index % visual.capacity : ptr.index;
      const list = map.get(idx) ?? [];
      list.push(ptr);
      map.set(idx, list);
    }
    return map;
  }, [visual.pointers, visual.capacity]);

  const showRadial =
    viewLayout === 'radial' ||
    (viewLayout === 'auto' && visual.circular !== false && !compact && resolvedSlots.length <= 24);

  const selectedSlot = useMemo(() => {
    if (selectedSlotIdx !== null) {
      return resolvedSlots.find((s) => s.index === selectedSlotIdx) ?? null;
    }
    return resolvedSlots.find((s) => s.mutated) ?? null;
  }, [selectedSlotIdx, resolvedSlots]);

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Pointer Badges + Capacity Summary + Layout Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] tabular-nums text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
            cap={visual.capacity}
          </span>
          {visual.pointers.map((ptr) => (
            <motion.div
              key={ptr.id}
              layout
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
              style={{
                borderColor: ptr.color,
                backgroundColor: `${ptr.color}1A`,
                color: ptr.color,
              }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: ptr.color }}
              />
              <span>{ptr.label}</span>
              <span className="font-mono tabular-nums font-semibold">[{ptr.index}]</span>
            </motion.div>
          ))}
        </div>

        {resolvedSlots.length <= 24 && (
          <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px] dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewLayout('radial')}
              className={`rounded px-2 py-0.5 font-medium transition-colors ${
                showRadial
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Ring
            </button>
            <button
              type="button"
              onClick={() => setViewLayout('linear')}
              className={`rounded px-2 py-0.5 font-medium transition-colors ${
                !showRadial
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Queue
            </button>
          </div>
        )}
      </div>

      {/* Circular SVG Radial View */}
      {showRadial ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
          <svg
            viewBox="0 0 320 320"
            className="w-full max-w-[300px] select-none overflow-visible"
            role="img"
            aria-label={visual.title}
          >
            {/* Outer & Inner Ring Guides */}
            <circle
              cx={160}
              cy={160}
              r={112}
              fill="none"
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
            <circle
              cx={160}
              cy={160}
              r={68}
              fill="none"
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeWidth={1}
            />

            {/* Center Telemetry */}
            <text
              x={160}
              y={153}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px] uppercase tracking-wider"
            >
              RING CAPACITY
            </text>
            <text
              x={160}
              y={173}
              textAnchor="middle"
              className="fill-slate-900 dark:fill-slate-100 font-mono text-[18px] font-semibold"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {visual.capacity}
            </text>

            {/* Slots around circle */}
            {resolvedSlots.map((slot, idx) => {
              const total = Math.max(1, resolvedSlots.length);
              const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
              const r = 112;
              const cx = 160 + Math.cos(angle) * r;
              const cy = 160 + Math.sin(angle) * r;
              const style = SLOT_STATE_STYLES[slot.state];
              const isSelected = selectedSlot?.index === slot.index;
              const ptrs = pointersByIndex.get(slot.index) ?? [];

              return (
                <g
                  key={slot.id}
                  onClick={() =>
                    setSelectedSlotIdx((prev) => (prev === slot.index ? null : slot.index))
                  }
                  className="cursor-pointer"
                >
                  {slot.mutated && (
                    <motion.circle
                      cx={cx}
                      cy={cy}
                      r={17}
                      fill="none"
                      stroke={style.color}
                      strokeWidth={2}
                      initial={{ r: 17, opacity: 0.9 }}
                      animate={{ r: [17, 23, 17], opacity: [0.9, 0.2, 0.9] }}
                      transition={{ duration: 1.3, repeat: Infinity }}
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={16}
                    fill={style.bg}
                    stroke={isSelected ? '#0F172A' : style.color}
                    strokeWidth={isSelected || slot.mutated ? 2.25 : 1.5}
                    className={isSelected ? 'dark:stroke-white' : ''}
                  />
                  <text
                    x={cx}
                    y={cy - 1}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="fill-slate-900 dark:fill-slate-100 font-mono text-[10px] font-semibold"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {slot.index}
                  </text>

                  {/* Pointer marker dots on outer rim */}
                  {ptrs.map((ptr, pIdx) => {
                    const ptrR = 138 + pIdx * 13;
                    const px = 160 + Math.cos(angle) * ptrR;
                    const py = 160 + Math.sin(angle) * ptrR;
                    return (
                      <g key={ptr.id}>
                        <line
                          x1={cx + Math.cos(angle) * 16}
                          y1={cy + Math.sin(angle) * 16}
                          x2={px}
                          y2={py}
                          stroke={ptr.color}
                          strokeWidth={1.5}
                        />
                        <rect
                          x={px - 14}
                          y={py - 8}
                          width={28}
                          height={16}
                          rx={4}
                          fill={ptr.color}
                        />
                        <text
                          x={px}
                          y={py}
                          textAnchor="middle"
                          dominantBaseline="central"
                          className="fill-white font-mono text-[8px] font-bold"
                        >
                          {ptr.label.slice(0, 4).toUpperCase()}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        /* Structured Linear Queue View */
        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/60">
          {resolvedSlots.map((slot) => {
            const style = SLOT_STATE_STYLES[slot.state];
            const ptrs = pointersByIndex.get(slot.index) ?? [];
            const isSelected = selectedSlot?.index === slot.index;

            return (
              <motion.button
                key={slot.id}
                type="button"
                layout
                onClick={() =>
                  setSelectedSlotIdx((prev) => (prev === slot.index ? null : slot.index))
                }
                animate={
                  slot.mutated
                    ? {
                        boxShadow: [
                          `0 0 0 1.5px ${style.color}`,
                          `0 0 12px 2px ${style.color}66`,
                          `0 0 0 1.5px ${style.color}`,
                        ],
                      }
                    : { boxShadow: '0 0 0 0px transparent' }
                }
                transition={
                  slot.mutated
                    ? { duration: 1.3, repeat: Infinity }
                    : { duration: 0.2 }
                }
                className={`relative flex flex-col justify-between rounded-md border p-2 text-left transition-colors ${
                  isSelected ? 'ring-2 ring-slate-900/70 dark:ring-white/70' : ''
                }`}
                style={{
                  backgroundColor: style.bg,
                  borderColor: slot.mutated ? style.color : style.border,
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                    #{slot.index}
                  </span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white"
                    style={{ backgroundColor: style.color }}
                  >
                    {style.label}
                  </span>
                </div>

                <p className="mt-1 truncate text-[11px] font-medium text-slate-900 dark:text-slate-100">
                  {slot.label}
                </p>

                {slot.hex && (
                  <p className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-slate-700 dark:text-slate-300">
                    {slot.hex}
                  </p>
                )}

                {ptrs.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {ptrs.map((ptr) => (
                      <span
                        key={ptr.id}
                        className="rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white"
                        style={{ backgroundColor: ptr.color }}
                      >
                        {ptr.label}
                      </span>
                    ))}
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>
      )}

      {/* Slot Details Popover / Card */}
      <AnimatePresence mode="wait">
        {selectedSlot ? (
          <motion.div
            key={selectedSlot.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="rounded-lg border border-slate-200 bg-white/95 p-3 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  Slot #{selectedSlot.index}
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {selectedSlot.label}
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase text-white"
                  style={{ backgroundColor: SLOT_STATE_STYLES[selectedSlot.state].color }}
                >
                  {selectedSlot.state}
                </span>
              </div>

              {selectedSlot.hex && (
                <span className="font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300">
                  {selectedSlot.hex}
                </span>
              )}
            </div>

            {(selectedSlot.meta || (pointersByIndex.get(selectedSlot.index)?.length ?? 0) > 0) && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                {selectedSlot.meta && <span>{selectedSlot.meta}</span>}
                {(pointersByIndex.get(selectedSlot.index) ?? []).map((ptr) => (
                  <span
                    key={ptr.id}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium text-white"
                    style={{ backgroundColor: ptr.color }}
                  >
                    &larr; {ptr.label}
                  </span>
                ))}
              </div>
            )}
          </motion.div>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-white/70 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
            Click any ring slot to inspect command payload, state, and pointer positions.
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
