import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CellMatrixCell, CellMatrixVisual } from '../../schema/atlas';

export interface CellMatrixViewProps {
  visual: CellMatrixVisual;
  compact?: boolean;
  className?: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `rgba(100, 116, 139, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function CellMatrixView({
  visual,
  compact = false,
  className = '',
}: CellMatrixViewProps) {
  const [hoveredCell, setHoveredCell] = useState<CellMatrixCell | null>(null);
  const [pinnedCellId, setPinnedCellId] = useState<string | null>(null);

  const legendMap = useMemo(() => {
    const map = new Map<string, { label: string; color: string }>();
    for (const item of visual.legend) {
      map.set(item.state, { label: item.label, color: item.color });
    }
    return map;
  }, [visual.legend]);

  const cellGrid = useMemo(() => {
    const byCoord = new Map<string, CellMatrixCell>();
    for (const cell of visual.cells) {
      byCoord.set(`${cell.row}:${cell.col}`, cell);
    }
    const ordered: Array<{ row: number; col: number; cell: CellMatrixCell | null }> = [];
    for (let r = 0; r < visual.rows; r++) {
      for (let c = 0; c < visual.columns; c++) {
        ordered.push({ row: r, col: c, cell: byCoord.get(`${r}:${c}`) ?? null });
      }
    }
    return ordered;
  }, [visual.cells, visual.rows, visual.columns]);

  const inspectedCell = useMemo(() => {
    if (hoveredCell) return hoveredCell;
    if (pinnedCellId) return visual.cells.find((c) => c.id === pinnedCellId) ?? null;
    return visual.cells.find((c) => c.mutated) ?? null;
  }, [hoveredCell, pinnedCellId, visual.cells]);

  const minCellWidth = compact ? 52 : 68;

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Legend */}
      {visual.legend.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {visual.legend.map((item) => (
            <div
              key={item.state}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300"
            >
              <span
                className="h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      )}

      {/* Matrix Grid */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
        <div
          className="grid gap-1.5"
          style={{
            gridTemplateColumns: `repeat(${visual.columns}, minmax(${minCellWidth}px, 1fr))`,
          }}
        >
          {cellGrid.map(({ row, col, cell }) => {
            if (!cell) {
              return (
                <div
                  key={`empty-${row}-${col}`}
                  className="flex min-h-[46px] flex-col items-center justify-center rounded-md border border-dashed border-slate-200/80 bg-slate-100/40 px-1.5 py-1 text-[10px] font-mono tabular-nums text-slate-400 dark:border-slate-800/70 dark:bg-slate-900/30 dark:text-slate-600"
                >
                  <span>
                    {row}:{col}
                  </span>
                </div>
              );
            }

            const legendEntry = legendMap.get(cell.state);
            const color = legendEntry?.color ?? '#64748B';
            const isSelected = pinnedCellId === cell.id || hoveredCell?.id === cell.id;

            return (
              <motion.button
                key={cell.id}
                type="button"
                layout
                onMouseEnter={() => setHoveredCell(cell)}
                onMouseLeave={() => setHoveredCell((prev) => (prev?.id === cell.id ? null : prev))}
                onFocus={() => setHoveredCell(cell)}
                onBlur={() => setHoveredCell((prev) => (prev?.id === cell.id ? null : prev))}
                onClick={() => setPinnedCellId((prev) => (prev === cell.id ? null : cell.id))}
                title={cell.tooltip ?? `${cell.label} (${legendEntry?.label ?? cell.state})`}
                animate={
                  cell.mutated
                    ? {
                        scale: [1, 1.03, 1],
                        boxShadow: [
                          `0 0 0 2px ${color}`,
                          `0 0 14px 2px ${hexToRgba(color, 0.55)}`,
                          `0 0 0 2px ${color}`,
                        ],
                      }
                    : { scale: 1, boxShadow: '0 0 0 0px transparent' }
                }
                transition={
                  cell.mutated
                    ? { duration: 1.4, repeat: Infinity, ease: 'easeInOut' }
                    : { duration: 0.2 }
                }
                className={`group relative flex flex-col justify-between rounded-md border px-2 py-1.5 text-left transition-colors ${
                  compact ? 'min-h-[48px]' : 'min-h-[58px]'
                } ${
                  isSelected
                    ? 'ring-2 ring-slate-900/70 dark:ring-white/70'
                    : ''
                }`}
                style={{
                  backgroundColor: hexToRgba(color, 0.13),
                  borderColor: cell.mutated ? color : hexToRgba(color, 0.45),
                }}
              >
                {cell.mutated && (
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-white dark:border-slate-950"
                    style={{ backgroundColor: color }}
                    animate={{ scale: [1, 1.3, 1], opacity: [1, 0.7, 1] }}
                    transition={{ duration: 1.1, repeat: Infinity }}
                  />
                )}

                <div className="flex items-center justify-between gap-1 w-full">
                  <span className="truncate text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                    {cell.label}
                  </span>
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                </div>

                <div className="mt-1 flex items-center justify-between gap-1 w-full">
                  <span className="truncate font-mono text-[10px] tabular-nums text-slate-700 dark:text-slate-300">
                    {cell.hex ?? `R${cell.row}C${cell.col}`}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Tooltip / Cell Inspector Bar */}
      <div className="min-h-[42px] rounded-lg border border-slate-200 bg-white/90 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/80">
        {inspectedCell ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                style={{
                  backgroundColor: legendMap.get(inspectedCell.state)?.color ?? '#64748B',
                }}
              />
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {inspectedCell.label}
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                [{inspectedCell.row},{inspectedCell.col}]
              </span>
              {inspectedCell.hex && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  {inspectedCell.hex}
                </span>
              )}
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {legendMap.get(inspectedCell.state)?.label ?? inspectedCell.state}
              </span>
            </div>
            {inspectedCell.tooltip && (
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {inspectedCell.tooltip}
              </p>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Hover or click any cell ({visual.columns} &times; {visual.rows}) to inspect state and payload.
          </p>
        )}
      </div>
    </div>
  );
}
