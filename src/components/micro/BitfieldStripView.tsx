import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { SlidersHorizontal } from 'lucide-react';
import { BitfieldEntry, BitfieldStripVisual } from '../../schema/atlas';

export interface BitfieldStripViewProps {
  visual: BitfieldStripVisual;
  paramValues?: Record<string, string | boolean>;
  onParamChange?: (paramId: string, value: string | boolean) => void;
  compact?: boolean;
  className?: string;
}

function deriveBinaryString(field: BitfieldEntry): string {
  if (field.valueBin && field.valueBin.trim().length > 0) {
    return field.valueBin.trim();
  }
  const bitCount = Math.max(1, field.msb - field.lsb + 1);
  const cleaned = field.valueHex.trim().replace(/^0x/i, '');
  if (/^[0-9a-fA-F]+$/.test(cleaned)) {
    try {
      return BigInt(`0x${cleaned}`).toString(2).padStart(bitCount, '0');
    } catch {
      return '0'.repeat(bitCount);
    }
  }
  return field.valueHex;
}

function isTruthyHex(hex: string): boolean {
  const cleaned = hex.trim().replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]+$/.test(cleaned)) return false;
  try {
    return BigInt(`0x${cleaned}`) !== 0n;
  } catch {
    return false;
  }
}

export function BitfieldStripView({
  visual,
  paramValues,
  onParamChange,
  compact = false,
  className = '',
}: BitfieldStripViewProps) {
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [hoveredFieldId, setHoveredFieldId] = useState<string | null>(null);

  const sortedFields = useMemo(
    () => [...visual.fields].sort((a, b) => b.msb - a.msb || b.lsb - a.lsb),
    [visual.fields],
  );

  const activeField = useMemo(() => {
    const targetId = hoveredFieldId ?? selectedFieldId;
    if (targetId) {
      return sortedFields.find((f) => f.id === targetId) ?? null;
    }
    return sortedFields.find((f) => f.mutated) ?? sortedFields[0] ?? null;
  }, [hoveredFieldId, selectedFieldId, sortedFields]);

  const interactiveFields = useMemo(
    () => sortedFields.filter((f) => Boolean(f.interactiveParamId)),
    [sortedFields],
  );

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Bit Width & Interactive Summary Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 font-mono tabular-nums text-slate-600 dark:text-slate-300">
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
            [{visual.bitWidth - 1}:0]
          </span>
          <span>{visual.bitWidth}-bit register / word</span>
          <span className="text-slate-400">&bull;</span>
          <span>{sortedFields.length} fields</span>
        </div>

        {interactiveFields.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-medium text-cyan-700 dark:text-cyan-300">
            <SlidersHorizontal className="h-3 w-3" />
            <span>Interactive bits</span>
          </span>
        )}
      </div>

      {/* MSB -> LSB Proportional Bitfield Strip */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/90 p-2 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="flex min-w-full flex-wrap gap-1">
          {sortedFields.map((field) => {
            const bitSpan = Math.max(1, field.msb - field.lsb + 1);
            const pct = Math.max(compact ? 14 : 9, (bitSpan / Math.max(1, visual.bitWidth)) * 100);
            const binStr = deriveBinaryString(field);
            const isSelected = activeField?.id === field.id;
            const isInteractive = Boolean(field.interactiveParamId);
            const bitLabel = field.msb === field.lsb ? `[${field.lsb}]` : `[${field.msb}:${field.lsb}]`;

            return (
              <motion.button
                key={field.id}
                type="button"
                layout
                onMouseEnter={() => setHoveredFieldId(field.id)}
                onMouseLeave={() => setHoveredFieldId((p) => (p === field.id ? null : p))}
                onFocus={() => setHoveredFieldId(field.id)}
                onBlur={() => setHoveredFieldId((p) => (p === field.id ? null : p))}
                onClick={() => setSelectedFieldId(field.id)}
                style={{
                  flexGrow: bitSpan,
                  flexBasis: `${Math.min(pct, 100)}%`,
                }}
                animate={
                  field.mutated
                    ? {
                        boxShadow: [
                          '0 0 0 1.5px #0891B2',
                          '0 0 12px 2px rgba(8, 145, 178, 0.45)',
                          '0 0 0 1.5px #0891B2',
                        ],
                      }
                    : { boxShadow: '0 0 0 0px transparent' }
                }
                transition={
                  field.mutated ? { duration: 1.3, repeat: Infinity } : { duration: 0.2 }
                }
                className={`group relative flex min-w-[76px] flex-col justify-between rounded-md border p-2 text-left transition-colors ${
                  field.mutated
                    ? 'border-cyan-500 bg-cyan-500/12 dark:border-cyan-400 dark:bg-cyan-500/15'
                    : isSelected
                      ? 'border-blue-500 bg-blue-500/10 dark:border-blue-400 dark:bg-blue-500/15'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                    {bitLabel}
                  </span>
                  {isInteractive && (
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" title="Interactive field" />
                  )}
                </div>

                <p className="mt-1 truncate text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                  {field.name}
                </p>

                <div className="mt-1.5 flex flex-col gap-0.5 border-t border-slate-100 pt-1 dark:border-slate-800">
                  <span className="truncate font-mono text-[11px] font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                    {field.valueHex}
                  </span>
                  <span className="truncate font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    {binStr}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Interactive Toggle Controls for fields with interactiveParamId */}
      {interactiveFields.length > 0 && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white/90 p-2.5 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Interactive Bit / Enum Controls
          </div>
          <div className="flex flex-col gap-2">
            {interactiveFields.map((field) => {
              const paramId = field.interactiveParamId!;
              const currentParamVal =
                paramValues && paramId in paramValues ? paramValues[paramId] : undefined;

              if (field.enumOptions && field.enumOptions.length > 0) {
                return (
                  <div
                    key={field.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {field.name}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                        [{field.msb}:{field.lsb}]
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {field.enumOptions.map((opt) => {
                        const active =
                          currentParamVal !== undefined
                            ? String(currentParamVal) === opt.value
                            : field.valueHex.toLowerCase() === opt.hex.toLowerCase();

                        return (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={!onParamChange}
                            title={opt.notes ?? `${opt.label} (${opt.hex})`}
                            onClick={() => onParamChange?.(paramId, opt.value)}
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                              active
                                ? 'bg-blue-600 text-white shadow-sm'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>{opt.label}</span>
                            <span className="font-mono text-[10px] tabular-nums opacity-80">
                              {opt.hex}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              const boolState =
                typeof currentParamVal === 'boolean'
                  ? currentParamVal
                  : isTruthyHex(field.valueHex);

              return (
                <div
                  key={field.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {field.name}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                      {field.msb === field.lsb ? `[${field.lsb}]` : `[${field.msb}:${field.lsb}]`}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={!onParamChange}
                    onClick={() => onParamChange?.(paramId, !boolState)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                      boolState
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <span>{boolState ? '1 (ON)' : '0 (OFF)'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Field Inspector Panel */}
      {activeField && (
        <div className="rounded-lg border border-slate-200 bg-white/95 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {activeField.name}
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {activeField.msb === activeField.lsb
                  ? `bit ${activeField.lsb}`
                  : `bits ${activeField.msb}:${activeField.lsb}`}{' '}
                ({activeField.msb - activeField.lsb + 1}b)
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
              <span className="rounded bg-blue-50 px-1.5 py-0.5 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                {activeField.valueHex}
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                0b{deriveBinaryString(activeField)}
              </span>
            </div>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            {activeField.description}
          </p>
        </div>
      )}
    </div>
  );
}
