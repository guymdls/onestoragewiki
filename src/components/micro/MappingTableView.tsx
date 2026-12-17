import { motion } from 'framer-motion';
import { MappingEntryStatus, MappingTableVisual } from '../../schema/atlas';

export interface MappingTableViewProps {
  visual: MappingTableVisual;
  compact?: boolean;
  className?: string;
}

const STATUS_META: Record<
  MappingEntryStatus,
  { color: string; bg: string; label: string }
> = {
  valid: { color: '#059669', bg: 'rgba(5, 150, 105, 0.14)', label: 'valid' },
  hit: { color: '#2563EB', bg: 'rgba(37, 99, 235, 0.14)', label: 'hit' },
  remapped: { color: '#D97706', bg: 'rgba(217, 119, 6, 0.15)', label: 'remapped' },
  miss: { color: '#E11D48', bg: 'rgba(225, 29, 72, 0.15)', label: 'miss' },
  invalidated: { color: '#64748B', bg: 'rgba(100, 116, 139, 0.15)', label: 'invalidated' },
  pending: { color: '#0891B2', bg: 'rgba(8, 145, 178, 0.14)', label: 'pending' },
};

export function MappingTableView({
  visual,
  compact = false,
  className = '',
}: MappingTableViewProps) {
  const showMetaColumn =
    Boolean(visual.metaColumnLabel) || visual.entries.some((e) => Boolean(e.meta));

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Column Headers */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white/95 dark:border-slate-800 dark:bg-slate-900/85">
        <div className="min-w-[420px]">
          <div
            className={`grid items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400 ${
              showMetaColumn
                ? 'grid-cols-[minmax(0,1.2fr)_44px_minmax(0,1.3fr)_minmax(0,1fr)_88px]'
                : 'grid-cols-[minmax(0,1.3fr)_44px_minmax(0,1.4fr)_88px]'
            }`}
          >
            <span className="truncate">{visual.sourceColumnLabel}</span>
            <span className="text-center">Map</span>
            <span className="truncate">{visual.targetColumnLabel}</span>
            {showMetaColumn && (
              <span className="truncate">{visual.metaColumnLabel ?? 'Metadata'}</span>
            )}
            <span className="text-right">Status</span>
          </div>

          {/* Rows */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {visual.entries.map((entry) => {
              const meta = STATUS_META[entry.status];
              const isInvalidated = entry.status === 'invalidated';

              return (
                <motion.div
                  key={entry.id}
                  layout
                  animate={
                    entry.mutated
                      ? {
                          backgroundColor: [
                            'rgba(37, 99, 235, 0.04)',
                            `${meta.color}22`,
                            'rgba(37, 99, 235, 0.04)',
                          ],
                        }
                      : { backgroundColor: 'transparent' }
                  }
                  transition={
                    entry.mutated ? { duration: 1.4, repeat: Infinity } : { duration: 0.2 }
                  }
                  className={`grid items-center gap-2 px-3 ${
                    compact ? 'py-2' : 'py-2.5'
                  } text-xs ${
                    showMetaColumn
                      ? 'grid-cols-[minmax(0,1.2fr)_44px_minmax(0,1.3fr)_minmax(0,1fr)_88px]'
                      : 'grid-cols-[minmax(0,1.3fr)_44px_minmax(0,1.4fr)_88px]'
                  } ${
                    entry.mutated ? 'ring-1 ring-inset' : ''
                  }`}
                  style={
                    entry.mutated
                      ? { boxShadow: `inset 3px 0 0 0 ${meta.color}` }
                      : undefined
                  }
                >
                  {/* Source Key */}
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {entry.sourceKey}
                    </div>
                    {entry.sourceHex && (
                      <div className="truncate font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                        {entry.sourceHex}
                      </div>
                    )}
                  </div>

                  {/* Animated Directional Connector Arrow */}
                  <div className="flex items-center justify-center">
                    <svg
                      viewBox="0 0 40 16"
                      className="h-4 w-10 overflow-visible"
                      aria-hidden="true"
                    >
                      <line
                        x1={2}
                        y1={8}
                        x2={31}
                        y2={8}
                        stroke={meta.color}
                        strokeWidth={entry.mutated ? 2 : 1.5}
                        strokeDasharray={isInvalidated ? '3 3' : '4 3'}
                        strokeOpacity={isInvalidated ? 0.55 : 0.9}
                      >
                        {!isInvalidated && (entry.mutated || entry.status === 'hit' || entry.status === 'remapped') && (
                          <animate
                            attributeName="stroke-dashoffset"
                            from="14"
                            to="0"
                            dur="0.9s"
                            repeatCount="indefinite"
                          />
                        )}
                      </line>
                      <polygon
                        points="30,4 38,8 30,12"
                        fill={meta.color}
                        fillOpacity={isInvalidated ? 0.45 : 0.95}
                      />
                    </svg>
                  </div>

                  {/* Target Value */}
                  <div className="min-w-0">
                    <div
                      className={`truncate font-medium ${
                        isInvalidated
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {entry.targetValue}
                    </div>
                    {entry.targetHex && (
                      <div
                        className={`truncate font-mono text-[10px] tabular-nums ${
                          isInvalidated
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {entry.targetHex}
                      </div>
                    )}
                  </div>

                  {/* Optional Meta */}
                  {showMetaColumn && (
                    <div className="min-w-0 truncate font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {entry.meta ?? '—'}
                    </div>
                  )}

                  {/* Status Pill */}
                  <div className="flex justify-end">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                      style={{
                        backgroundColor: meta.bg,
                        color: meta.color,
                      }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: meta.color }}
                      />
                      <span>{meta.label}</span>
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
