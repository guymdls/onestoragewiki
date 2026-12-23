import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, GitBranch, Layers, Search, Sliders, Sparkles, X } from 'lucide-react';
import type { Entity, Flow } from '../../schema/atlas';
import { SpecRichText } from './SpecRichText';

export type FlowLayerChipId = 'App' | 'Virt' | 'Kernel' | 'HW' | 'Device';

const LAYER_ORDER: FlowLayerChipId[] = ['App', 'Virt', 'Kernel', 'HW', 'Device'];

const LAYER_CHIP_STYLES: Record<
  FlowLayerChipId,
  { badge: string; activeFilter: string; dot: string; title: string }
> = {
  App: {
    badge:
      'border-sky-500/35 bg-sky-500/10 text-sky-800 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200',
    activeFilter: 'bg-sky-600 text-white border-sky-600',
    dot: '#0284C7',
    title: 'Touches Application / User-Space layer',
  },
  Virt: {
    badge:
      'border-violet-500/35 bg-violet-500/10 text-violet-800 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-200',
    activeFilter: 'bg-violet-600 text-white border-violet-600',
    dot: '#7C3AED',
    title: 'Touches Virtualization / Tenancy / SR-IOV / Containers layer',
  },
  Kernel: {
    badge:
      'border-cyan-500/35 bg-cyan-500/10 text-cyan-800 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-200',
    activeFilter: 'bg-cyan-600 text-white border-cyan-600',
    dot: '#0891B2',
    title: 'Touches OS Kernel / Driver / Block layer',
  },
  HW: {
    badge:
      'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200',
    activeFilter: 'bg-amber-600 text-white border-amber-600',
    dot: '#D97706',
    title: 'Touches Host Hardware / CPU / DRAM / GPU / PCIe Fabric layer',
  },
  Device: {
    badge:
      'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200',
    activeFilter: 'bg-emerald-600 text-white border-emerald-600',
    dot: '#059669',
    title: 'Touches Storage Device / NVMe / SSD / NAND / OOB / Security layer',
  },
};

const ACRONYMS = new Set([
  'os',
  'io',
  'pcie',
  'nvme',
  'ssd',
  'soc',
  'ftl',
  'nand',
  'ocp',
  'dssd',
  'hbf',
  'oob',
  'mi',
  'vm',
  'gpu',
  'cpu',
  'ai',
  'fdp',
  'spdm',
  'tcg',
  'sriov',
  'iommu',
]);

function formatDomainTitle(slug: string): string {
  return slug
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((tok) => {
      const lower = tok.toLowerCase();
      if (lower === 'pcie') return 'PCIe';
      if (lower === 'nvme') return 'NVMe';
      if (lower === 'sriov') return 'SR-IOV';
      if (ACRONYMS.has(lower)) return lower.toUpperCase();
      return tok.charAt(0).toUpperCase() + tok.slice(1);
    })
    .join(' ');
}

const VIRT_DIRECT_TOKEN_RE =
  /\b(virtualization|virtualization-tier|guest[-_\s]?vm|guest[-_\s]?kernel|guest[-_\s]?virtio|guest[-_\s]?nvme|hypervisor|kvm|qemu|vmm|vhost|container|cgroup|linux[-_\s]+namespaces?|tenant|tenancy|bare[-_\s]?metal|sr[-_\s]?iov|sriov|sriov[-_\s]?vf[-_\s]?array|mig|vgpu|gpu[-_\s]?slice|gpu[-_\s]?tenancy|secondary[-_\s]?controller|vfio|vmx|ept|virt[-_\s]?mgmt|flex[-_\s]?resources|ats[-_\s]?pri|pcie[-_\s]?acs|pcie[-_\s]?pasid)\b/i;
const VIRT_ICON_TYPES = new Set([
  'vm',
  'container',
  'hypervisor',
  'gpu-slice',
  'sriov-vf-array',
  'secondary-controller',
]);
const APP_TOKEN_RE =
  /\b(software-tier|app|application|user[-_\s]?space|ai[-_\s]?framework|spdk|database[-_\s]?engine|workload|client[-_\s]?app)\b/i;
const KERNEL_TOKEN_RE =
  /\b(kernel|kernel-tier|os[-_\s]?kernel|vfs|page[-_\s]?cache|blk[-_\s]?mq|block[-_\s]?layer|nvme[-_\s]?driver|driver|vfio|dma[-_\s]?api|irq[-_\s]?msix|syscall)\b/i;
const DEVICE_TOKEN_RE =
  /\b(nvme|ssd|ftl|nand|flash|hbf|storage|l2p|ldpc|plp|oob|mctp|spdm|opal|tcg|dice|ocp|dssd|telemetry|endurance|reclaim|namespace|bar0|submission[-_\s]?queue|completion[-_\s]?queue|controller|media|die|base[-_\s]?die|tsv|ucie)\b/i;
const HW_TOKEN_RE =
  /\b(hardware-tier|cpu|core|dram|dimm|gpu|hbm|tensor|mmu|tlb|iommu|root[-_\s]?complex|host[-_\s]?bridge|dma[-_\s]?engine|pcie|switch|retimer|serdes|phy|slot|connector|bmc|compute|fabric)\b/i;

function classifyEntityLayers(
  entity: Entity,
  entityById: Map<string, Entity>,
): FlowLayerChipId[] {
  const out = new Set<FlowLayerChipId>();

  // Walk entity + its ancestor chain so classification derives 100% from layerKind, category, iconType & ancestors
  const chain: Entity[] = [];
  let cur: Entity | undefined = entity;
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.push(cur);
    cur = cur.parentId ? entityById.get(cur.parentId) : undefined;
  }

  // 1. Virtualization / Tenancy tag: check explicit virtualization tier/icon on ancestors, or direct virt signals on the entity itself
  const selfTokens = [
    entity.category,
    entity.iconType,
    entity.visualArchetype,
    entity.shortLabel,
    entity.name,
  ]
    .filter(Boolean)
    .join(' ');
  const isDirectVirt =
    VIRT_ICON_TYPES.has(entity.iconType.trim().toLowerCase()) ||
    VIRT_DIRECT_TOKEN_RE.test(selfTokens);
  const hasVirtAncestor = chain.some(
    (node) =>
      node.category.trim().toLowerCase() === 'virtualization-tier' ||
      VIRT_ICON_TYPES.has(node.iconType.trim().toLowerCase()),
  );
  if (isDirectVirt || hasVirtAncestor) {
    out.add('Virt');
  }

  // 2. Primary architectural layer (most specific entity first, then climbing ancestors)
  for (const node of chain) {
    const tokens = [
      node.category,
      node.iconType,
      node.visualArchetype,
      node.shortLabel,
      node.name,
    ]
      .filter(Boolean)
      .join(' ');

    if (KERNEL_TOKEN_RE.test(tokens)) {
      out.add('Kernel');
      break;
    }
    if (APP_TOKEN_RE.test(tokens) && !KERNEL_TOKEN_RE.test(tokens)) {
      out.add('App');
      break;
    }
    if (
      node.layerKind === 'protocol-plane' ||
      node.layerKind === 'logical-plane' ||
      node.layerKind === 'compliance-plane'
    ) {
      out.add('Device');
      break;
    }
    if (node.layerKind === 'physical-interconnect') {
      out.add('HW');
      break;
    }
    if (HW_TOKEN_RE.test(tokens) && !DEVICE_TOKEN_RE.test(tokens)) {
      out.add('HW');
      break;
    }
    if (DEVICE_TOKEN_RE.test(tokens)) {
      out.add('Device');
      break;
    }
    if (node.layerKind === 'software-plane') {
      out.add(out.has('Virt') ? 'Virt' : 'Kernel');
      break;
    }
  }

  return LAYER_ORDER.filter((l) => out.has(l));
}

export interface FlowPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  flows: Flow[];
  entities?: Entity[];
  activeFlowId: string | null;
  compareFlowId?: string | null;
  mode?: 'primary' | 'compare';
  /** Flow IDs recommended for the currently active stack configuration. */
  recommendedFlowIds?: string[];
  /** Display label of the currently active stack (when stack filter is enabled). */
  activeStackLabel?: string | null;
  onSelectFlow: (flowId: string | null) => void;
}

export function FlowPickerModal({
  isOpen,
  onClose,
  flows,
  entities = [],
  activeFlowId,
  compareFlowId,
  mode = 'primary',
  recommendedFlowIds,
  activeStackLabel = null,
  onSelectFlow,
}: FlowPickerModalProps) {
  const [filterText, setFilterText] = useState('');
  const [selectedDomain, setSelectedDomain] = useState<string>('all');
  const [selectedLayer, setSelectedLayer] = useState<FlowLayerChipId | 'all'>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setFilterText('');
      setSelectedDomain('all');
      setSelectedLayer('all');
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

  const entityById = useMemo(
    () => new Map(entities.map((e) => [e.id, e])),
    [entities],
  );

  // Derive which architectural layers (App / Virt / Kernel / HW / Device) each flow touches
  const layersByFlowId = useMemo(() => {
    const map = new Map<string, FlowLayerChipId[]>();
    if (entityById.size === 0) return map;

    const entityLayerCache = new Map<string, FlowLayerChipId[]>();
    const getEntityLayers = (eid: string): FlowLayerChipId[] => {
      const cached = entityLayerCache.get(eid);
      if (cached) return cached;
      const ent = entityById.get(eid);
      const res = ent ? classifyEntityLayers(ent, entityById) : [];
      entityLayerCache.set(eid, res);
      return res;
    };

    for (const flow of flows) {
      const touched = new Set<FlowLayerChipId>();
      for (const step of flow.steps) {
        for (const l of getEntityLayers(step.focusEntityId)) touched.add(l);
        for (const eid of step.activeEntityIds) {
          for (const l of getEntityLayers(eid)) touched.add(l);
        }
        for (const patch of step.stateVisualPatches) {
          for (const l of getEntityLayers(patch.targetEntityId)) touched.add(l);
        }
      }
      map.set(
        flow.id,
        LAYER_ORDER.filter((l) => touched.has(l)),
      );
    }
    return map;
  }, [flows, entityById]);

  const availableLayerCounts = useMemo(() => {
    const counts = new Map<FlowLayerChipId, number>();
    for (const flow of flows) {
      if (mode === 'compare' && flow.id === activeFlowId) continue;
      for (const l of layersByFlowId.get(flow.id) ?? []) {
        counts.set(l, (counts.get(l) ?? 0) + 1);
      }
    }
    return counts;
  }, [flows, layersByFlowId, mode, activeFlowId]);

  const domains = useMemo(() => {
    const set = new Set<string>();
    for (const flow of flows) {
      set.add(flow.domain);
    }
    return Array.from(set).sort();
  }, [flows]);

  const recommendedRankById = useMemo(() => {
    const map = new Map<string, number>();
    if (!recommendedFlowIds) return map;
    recommendedFlowIds.forEach((id, idx) => {
      if (!map.has(id)) map.set(id, idx);
    });
    return map;
  }, [recommendedFlowIds]);

  const { recommendedFlows, groupedFlows } = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const rec: Flow[] = [];
    const groups = new Map<string, Flow[]>();

    for (const flow of flows) {
      if (selectedDomain !== 'all' && flow.domain !== selectedDomain) continue;
      if (mode === 'compare' && flow.id === activeFlowId) continue;
      const flowLayers = layersByFlowId.get(flow.id) ?? [];
      if (selectedLayer !== 'all' && !flowLayers.includes(selectedLayer)) continue;
      if (q) {
        const match =
          flow.title.toLowerCase().includes(q) ||
          flow.domain.toLowerCase().includes(q) ||
          formatDomainTitle(flow.domain).toLowerCase().includes(q) ||
          flow.summary.toLowerCase().includes(q) ||
          flow.sourceCitation.toLowerCase().includes(q) ||
          flowLayers.some((l) => l.toLowerCase().includes(q));
        if (!match) continue;
      }

      if (recommendedRankById.has(flow.id)) {
        rec.push(flow);
      } else {
        const list = groups.get(flow.domain) ?? [];
        list.push(flow);
        groups.set(flow.domain, list);
      }
    }

    rec.sort(
      (a, b) =>
        (recommendedRankById.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
        (recommendedRankById.get(b.id) ?? Number.MAX_SAFE_INTEGER),
    );

    return {
      recommendedFlows: rec,
      groupedFlows: Array.from(groups.entries()).sort(([a], [b]) =>
        a.localeCompare(b),
      ),
    };
  }, [
    flows,
    filterText,
    selectedDomain,
    selectedLayer,
    layersByFlowId,
    mode,
    activeFlowId,
    recommendedRankById,
  ]);

  if (!isOpen) return null;

  const selectedId = mode === 'compare' ? compareFlowId : activeFlowId;
  const hasAnyMatches = recommendedFlows.length > 0 || groupedFlows.length > 0;

  const renderFlowCard = (flow: Flow, isRecommended: boolean) => {
    const isSelected = selectedId === flow.id;
    const flowLayers = layersByFlowId.get(flow.id) ?? [];
    return (
      <button
        key={flow.id}
        type="button"
        data-flow-card-id={flow.id}
        data-flow-recommended={isRecommended ? 'true' : 'false'}
        onClick={() => {
          onSelectFlow(flow.id);
          onClose();
        }}
        className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
          isSelected
            ? 'border-blue-500 bg-blue-50/80 ring-1 ring-blue-500/30 dark:border-blue-400 dark:bg-blue-950/40'
            : isRecommended
              ? 'border-indigo-400/55 bg-indigo-50/35 hover:border-indigo-500 hover:bg-indigo-50/70 dark:border-indigo-500/45 dark:bg-indigo-950/25 dark:hover:border-indigo-400 dark:hover:bg-indigo-950/45'
              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700 dark:hover:bg-slate-900'
        }`}
      >
        <div>
          {isRecommended && (
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/35 bg-indigo-100/90 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-indigo-800 dark:border-indigo-400/35 dark:bg-indigo-500/20 dark:text-indigo-200">
                <Sparkles className="h-2.5 w-2.5" />
                <span>Recommended for your Stack</span>
              </span>
              <span className="font-mono text-[9.5px] text-slate-400 dark:text-slate-500">
                {formatDomainTitle(flow.domain)}
              </span>
            </div>
          )}

          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {flow.title}
            </h3>
            {isSelected && (
              <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            )}
          </div>
          <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
            <SpecRichText text={flow.summary} hoverOnly />
          </p>

          {/* Layer Chips touched by this flow */}
          {flowLayers.length > 0 && (
            <div
              data-flow-layers={flowLayers.join(',')}
              className="mt-2 flex flex-wrap items-center gap-1"
            >
              {flowLayers.map((layer) => {
                const style = LAYER_CHIP_STYLES[layer];
                return (
                  <span
                    key={layer}
                    title={style.title}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${style.badge}`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: style.dot }}
                    />
                    <span>{layer}</span>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[10px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <div className="flex items-center gap-2 font-mono tabular-nums">
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {flow.steps.length} steps
            </span>
            {flow.parameters.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Sliders className="h-2.5 w-2.5" />
                {flow.parameters.length} params
              </span>
            )}
          </div>

          <span
            className="inline-flex max-w-[175px] items-center gap-1 truncate font-mono"
            title={flow.sourceCitation}
          >
            <BookOpen className="h-2.5 w-2.5 shrink-0" />
            <span className="truncate">{flow.sourceCitation}</span>
          </span>
        </div>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 px-4 pt-12 backdrop-blur-sm"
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
                {mode === 'compare' ? 'Compare with Flow B' : 'Protocol & Architecture Flows'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {mode === 'compare'
                  ? 'Select a second flow to overlay A-only, B-only, and shared topology impacts.'
                  : `${flows.length} interactive multi-step flows grouped by domain & architectural layers`}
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

        {/* Search + Dynamic Domain Tabs + Layer Chips */}
        <div className="space-y-2.5 border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Search flows by title, domain, layer (App, Virt, Kernel, HW, Device), or spec..."
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
            />
            {filterText && (
              <button
                type="button"
                onClick={() => setFilterText('')}
                aria-label="Clear flow search"
                className="rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Domain Filter Pills */}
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
                {formatDomainTitle(domain)}
              </button>
            ))}
          </div>

          {/* Layer Filter Chips (App / Virt / Kernel / HW / Device) */}
          {entityById.size > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Layers className="h-3 w-3" />
                <span>Layers</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedLayer('all')}
                className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                  selectedLayer === 'all'
                    ? 'border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                Any
              </button>
              {LAYER_ORDER.map((layer) => {
                const count = availableLayerCounts.get(layer) ?? 0;
                const style = LAYER_CHIP_STYLES[layer];
                const isActive = selectedLayer === layer;
                return (
                  <button
                    key={layer}
                    type="button"
                    disabled={count === 0}
                    onClick={() => setSelectedLayer(isActive ? 'all' : layer)}
                    title={style.title}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors disabled:opacity-35 ${
                      isActive ? style.activeFilter : style.badge
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: isActive ? '#FFFFFF' : style.dot }}
                    />
                    <span>{layer}</span>
                    <span className="tabular-nums opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Grouped Flows List */}
        <div className="max-h-[56vh] space-y-5 overflow-y-auto p-5">
          {!hasAnyMatches ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No flows match the current filter.
            </div>
          ) : (
            <>
              {recommendedFlows.length > 0 && (
                <div
                  data-flow-recommended-section="true"
                  className="space-y-2"
                >
                  <div className="flex items-center justify-between border-b border-indigo-200/80 pb-1 dark:border-indigo-900/70">
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        Recommended for your Stack
                        {activeStackLabel ? ` · ${activeStackLabel}` : ''}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-indigo-600 dark:text-indigo-300">
                      {recommendedFlows.length}{' '}
                      {recommendedFlows.length === 1 ? 'flow' : 'flows'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {recommendedFlows.map((flow) => renderFlowCard(flow, true))}
                  </div>
                </div>
              )}

              {groupedFlows.map(([domain, domainFlows]) => (
                <div key={domain} className="space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-1 dark:border-slate-800">
                    <span className="font-display text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {formatDomainTitle(domain)}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {domainFlows.length}{' '}
                      {domainFlows.length === 1 ? 'flow' : 'flows'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {domainFlows.map((flow) => renderFlowCard(flow, false))}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
