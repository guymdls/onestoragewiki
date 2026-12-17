import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, GitBranch, Search, Sliders, X } from 'lucide-react';
import { Flow } from '../../schema/atlas';

export interface FlowPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  flows: Flow[];
  activeFlowId: string | null;
  compareFlowId?: string | null;
  mode?: 'primary' | 'compare';
  onSelectFlow: (flowId: string | null) => void;
}

export function FlowPickerModal({
  isOpen,
  onClose,
  flows,
  activeFlowId,
  compareFlowId,
  mode = 'primary',
  onSelectFlow,
}: FlowPickerModalProps) {
  const [filterText, setFilterText] = useState('');
  const [selectedDomain, setSelectedDomain] = useState<string>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setFilterText('');
      setSelectedDomain('all');
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const domains = useMemo(() => {
    const set = new Set<string>();
    for (const flow of flows) {
      set.add(flow.domain);
    }
    return Array.from(set).sort();
  }, [flows]);

  const groupedFlows = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const groups = new Map<string, Flow[]>();

    for (const flow of flows) {
      if (selectedDomain !== 'all' && flow.domain !== selectedDomain) continue;
      if (mode === 'compare' && flow.id === activeFlowId) continue;
      if (q) {
        const match =
          flow.title.toLowerCase().includes(q) ||
          flow.domain.toLowerCase().includes(q) ||
          flow.summary.toLowerCase().includes(q) ||
          flow.sourceCitation.toLowerCase().includes(q);
        if (!match) continue;
      }

      const list = groups.get(flow.domain) ?? [];
      list.push(flow);
      groups.set(flow.domain, list);
    }

    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [flows, filterText, selectedDomain, mode, activeFlowId]);

  if (!isOpen) return null;

  const selectedId = mode === 'compare' ? compareFlowId : activeFlowId;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 px-4 pt-14 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'compare' ? 'Select comparison flow' : 'Select protocol flow'}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-[#0F172A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <GitBranch className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {mode === 'compare' ? 'Compare with Flow B' : 'Protocol & State Flows'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {mode === 'compare'
                  ? 'Select a second flow to overlay A-only, B-only, and shared topology impacts.'
                  : `${flows.length} interactive multi-step flows grouped by domain`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {selectedId && (
              <button
                type="button"
                onClick={() => {
                  onSelectFlow(null);
                  onClose();
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Clear Selection
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Close flow picker"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search + Dynamic Domain Tabs */}
        <div className="space-y-2.5 border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter flows by title, domain, summary, or citation..."
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDomain('all')}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                selectedDomain === 'all'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              All Domains ({flows.length})
            </button>
            {domains.map((domain) => (
              <button
                key={domain}
                type="button"
                onClick={() => setSelectedDomain(domain)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  selectedDomain === domain
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {domain}
              </button>
            ))}
          </div>
        </div>

        {/* Grouped Flows List */}
        <div className="max-h-[58vh] space-y-5 overflow-y-auto p-5">
          {groupedFlows.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No flows match the current filter.
            </div>
          ) : (
            groupedFlows.map(([domain, domainFlows]) => (
              <div key={domain} className="space-y-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-1 dark:border-slate-800">
                  <span className="font-display text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {domain}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-400">
                    {domainFlows.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {domainFlows.map((flow) => {
                    const isSelected = selectedId === flow.id;
                    return (
                      <button
                        key={flow.id}
                        type="button"
                        onClick={() => {
                          onSelectFlow(flow.id);
                          onClose();
                        }}
                        className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50/80 ring-1 ring-blue-500/30 dark:border-blue-400 dark:bg-blue-950/40'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700 dark:hover:bg-slate-900'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {flow.title}
                            </h3>
                            {isSelected && (
                              <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                            )}
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                            {flow.summary}
                          </p>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[10px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          <div className="flex items-center gap-2 font-mono tabular-nums">
                            <span>{flow.steps.length} steps</span>
                            {flow.parameters.length > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <Sliders className="h-2.5 w-2.5" />
                                {flow.parameters.length} params
                              </span>
                            )}
                          </div>

                          <span
                            className="inline-flex max-w-[180px] items-center gap-1 truncate font-mono"
                            title={flow.sourceCitation}
                          >
                            <BookOpen className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{flow.sourceCitation}</span>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
