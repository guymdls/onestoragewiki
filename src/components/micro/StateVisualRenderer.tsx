import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Sparkles } from 'lucide-react';
import { StateVisual } from '../../schema/atlas';
import { BitfieldStripView } from './BitfieldStripView';
import { CellMatrixView } from './CellMatrixView';
import { MappingTableView } from './MappingTableView';
import { RingBufferView } from './RingBufferView';

export interface StateVisualRendererProps {
  visual: StateVisual | null;
  title?: string;
  activePatchSummary?: string;
  isPatchedThisStep?: boolean;
  sourceCitation?: string;
  paramValues?: Record<string, string | boolean>;
  onParamChange?: (paramId: string, value: string | boolean) => void;
  compact?: boolean;
  className?: string;
}

export function StateVisualRenderer({
  visual,
  title,
  activePatchSummary,
  isPatchedThisStep = false,
  sourceCitation,
  paramValues,
  onParamChange,
  compact = false,
  className = '',
}: StateVisualRendererProps) {
  if (!visual) {
    return (
      <div
        className={`rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400 ${className}`}
      >
        No micro-state visualizer defined for this selection.
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border bg-white/95 p-3.5 shadow-sm transition-colors dark:bg-slate-900/85 ${
        isPatchedThisStep
          ? 'border-blue-500/70 ring-1 ring-blue-500/20 dark:border-blue-400/70'
          : 'border-slate-200 dark:border-slate-800'
      } ${className}`}
    >
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {visual.title || title}
            </h3>
            <span className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {visual.kind}
            </span>
          </div>
          {visual.subtitle && (
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {visual.subtitle}
            </p>
          )}
        </div>

        {sourceCitation && (
          <span
            className="inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
            title={sourceCitation}
          >
            <BookOpen className="h-3 w-3 shrink-0 text-slate-400" />
            <span className="truncate max-w-[210px]">{sourceCitation}</span>
          </span>
        )}
      </div>

      {/* Live Patch Summary Banner */}
      <AnimatePresence initial={false}>
        {isPatchedThisStep && activePatchSummary && (
          <motion.div
            key={activePatchSummary}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="mb-3 flex items-start gap-2 rounded-lg border border-blue-500/35 bg-blue-500/10 px-2.5 py-2 text-xs text-blue-900 dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-100"
          >
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
            <span className="leading-snug">{activePatchSummary}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Discriminated Visualizer Switch */}
      {visual.kind === 'CellMatrix' && (
        <CellMatrixView visual={visual} compact={compact} />
      )}
      {visual.kind === 'RingBuffer' && (
        <RingBufferView visual={visual} compact={compact} />
      )}
      {visual.kind === 'BitfieldStrip' && (
        <BitfieldStripView
          visual={visual}
          paramValues={paramValues}
          onParamChange={onParamChange}
          compact={compact}
        />
      )}
      {visual.kind === 'MappingTable' && (
        <MappingTableView visual={visual} compact={compact} />
      )}
    </div>
  );
}
