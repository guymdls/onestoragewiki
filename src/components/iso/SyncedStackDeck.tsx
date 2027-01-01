import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Layers, Sparkles } from 'lucide-react';
import {
  buildStackMatrixModel,
  resolvePhysicalHardwareAnchors,
  type MatrixColKey,
  type MatrixNodeItem,
} from '../../lib/matrixModel';
import type { ResolvedStackProfile } from '../../lib/stackConfigurator';
import type {
  BusLink,
  Entity,
  FlowStep,
  PlaneId,
  StackDisplayMode,
} from '../../schema/atlas';
import { ENTITY_TYPE_BADGE_STYLES } from './IsoBlock';
import { hexToRgba } from './isoMath';

export interface SyncedStackDeckProps {
  entities: Entity[];
  buses: BusLink[];
  activePlanes: PlaneId[];
  stackProfile: ResolvedStackProfile | null;
  stackDisplayMode: StackDisplayMode;
  selectedEntityId: string | null;
  hoveredCanvasEntityId: string | null;
  activeStep: FlowStep | null;
  mutatedEntityIds: string[];
  leftPanelWidth: number;
  isOpen: boolean;
  onToggleOpen: () => void;
  theme: 'light' | 'dark';
  onSelectEntity: (entityId: string) => void;
  onHoverDeckEntity: (
    entityId: string | null,
    physicalAnchorIds: string[],
  ) => void;
  onOpenFtlLab?: () => void;
}

const COL_ORDER: MatrixColKey[] = ['hostCol', 'fabricCol', 'deviceCol', 'mediaCol'];

export const SyncedStackDeck: React.FC<SyncedStackDeckProps> = ({
  entities,
  buses,
  activePlanes,
  stackProfile,
  stackDisplayMode,
  selectedEntityId,
  hoveredCanvasEntityId,
  activeStep,
  mutatedEntityIds,
  leftPanelWidth,
  isOpen,
  onToggleOpen,
  theme,
  onSelectEntity,
  onHoverDeckEntity,
  onOpenFtlLab,
}) => {
  const isDark = theme === 'dark';
  const [expandedCols, setExpandedCols] = useState<Record<string, boolean>>({});
  const [localHoverId, setLocalHoverId] = useState<string | null>(null);

  const activePlaneSet = useMemo(() => new Set<PlaneId>(activePlanes), [activePlanes]);

  const matrix = useMemo(
    () =>
      buildStackMatrixModel({
        dataset: { entities, buses, flows: [] },
        stackProfile,
        stackDisplayMode,
        expandedCellIds: ['*'],
        activePlanes: activePlaneSet,
        activeEntityIds: activeStep?.activeEntityIds,
        activeLinkIds: activeStep?.activeLinkIds,
        focusEntityId: activeStep?.focusEntityId ?? null,
        mutatedEntityIds,
        theme,
      }),
    [
      entities,
      buses,
      stackProfile,
      stackDisplayMode,
      activePlaneSet,
      activeStep,
      mutatedEntityIds,
      theme,
    ],
  );

  // Map each non-physical deck item to its physical hardware anchors (and ancestor roots) on the 3D Bench
  const anchorsByDeckId = useMemo(() => {
    const byId = new Map(entities.map((e) => [e.id, e]));
    const map = new Map<string, Set<string>>();

    for (const cell of matrix.cells) {
      if (cell.rowKey === 'siliconRow') continue;
      for (const item of cell.allNodes) {
        if (!item.isNonPhysical) continue;
        const directAnchors = resolvePhysicalHardwareAnchors(
          item.id,
          entities,
          buses,
        );
        const fullSet = new Set<string>(directAnchors);
        // Include ancestor hardware zones so hovering/clicking a folded 3D PCB board also lights up its stack!
        for (const aid of directAnchors) {
          let cur = byId.get(aid)?.parentId ?? null;
          const seen = new Set<string>([aid]);
          while (cur && !seen.has(cur)) {
            seen.add(cur);
            fullSet.add(cur);
            cur = byId.get(cur)?.parentId ?? null;
          }
        }
        map.set(item.id, fullSet);
      }
    }
    return map;
  }, [matrix.cells, entities, buses]);

  // Group non-physical stack + compliance/OOB items into 4 columns aligned under the 4 3D hardware assemblies
  const deckColumns = useMemo(() => {
    return COL_ORDER.map((colKey, idx) => {
      const colMeta = matrix.columns[idx]!;
      const stackCell = matrix.cells.find(
        (c) => c.colKey === colKey && c.rowKey === 'stackRow',
      );
      const oobCell = matrix.cells.find(
        (c) => c.colKey === colKey && c.rowKey === 'oobRow',
      );
      const combined: MatrixNodeItem[] = [
        ...(stackCell?.allNodes.filter((n) => n.isNonPhysical) ?? []),
        ...(oobCell?.allNodes.filter((n) => n.isNonPhysical) ?? []),
      ];
      return {
        colKey,
        meta: colMeta,
        items: combined,
      };
    });
  }, [matrix.columns, matrix.cells]);

  const totalLayerCount = useMemo(
    () => deckColumns.reduce((s, c) => s + c.items.length, 0),
    [deckColumns],
  );

  // Determine which deck items are synced-lit from a hovered/selected physical chip on the Upper 3D Bench
  const activeHardwareFocusId = hoveredCanvasEntityId ?? selectedEntityId;
  const litFromHardwareSet = useMemo(() => {
    const out = new Set<string>();
    if (!activeHardwareFocusId) return out;
    for (const [deckId, anchorSet] of anchorsByDeckId.entries()) {
      if (anchorSet.has(activeHardwareFocusId)) {
        out.add(deckId);
      }
    }
    return out;
  }, [activeHardwareFocusId, anchorsByDeckId]);

  return (
    <section
      data-iso-ui="synced-stack-deck"
      data-synced-deck-open={isOpen ? 'true' : 'false'}
      aria-label="Synchronized 2D Software, Queues and Spec Drawer"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{ left: `${Math.max(0, leftPanelWidth) + 12}px` }}
      className="pointer-events-auto absolute right-[364px] bottom-3 z-20 hidden flex-col overflow-hidden rounded-2xl border border-slate-200/95 bg-white/95 shadow-xl backdrop-blur-md transition-all lg:flex dark:border-slate-700/90 dark:bg-slate-900/95"
    >
      {/* Compact Deck Header Strip */}
      <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/90 px-3 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="flex min-w-0 items-center gap-2">
          <Layers className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
          <span className="truncate font-mono text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Lower Deck · Synced 2D Software, Queues &amp; Specs ({totalLayerCount})
          </span>
          <span className="hidden truncate text-[10px] text-slate-500 xl:inline dark:text-slate-400">
            — Aligned under 3D hardware boards · Hover or click any layer to light up its silicon above
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onOpenFtlLab && (
            <button
              type="button"
              data-iso-ui="open-ftl-lab"
              onClick={onOpenFtlLab}
              title="Jump to Live FTL, GC & 3D NAND Cell Studio"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-amber-400/70 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800 transition hover:bg-amber-500/25 dark:border-amber-500/60 dark:bg-amber-500/20 dark:text-amber-200"
            >
              <Sparkles size={11} />
              <span>FTL &amp; GC Lab</span>
            </button>
          )}
          <button
            type="button"
            data-iso-ui="synced-stack-toggle"
            aria-expanded={isOpen}
            onClick={onToggleOpen}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-200/90 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <span>{isOpen ? 'Fold Deck' : 'Expand Deck'}</span>
            {isOpen ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
          </button>
        </div>
      </div>

      {/* 4 Aligned Columns Matching the 4 Physical Assemblies Above */}
      {isOpen && (
        <div className="grid max-h-[162px] grid-cols-4 gap-2 overflow-y-auto p-2.5">
          {deckColumns.map((col) => {
            const isColExpanded = Boolean(expandedCols[col.colKey]);
            const mustShow = col.items.filter(
              (it) =>
                it.id === selectedEntityId ||
                it.isFlowFocus ||
                it.isFlowActive ||
                litFromHardwareSet.has(it.id),
            );
            const cap = 4;
            let visible: MatrixNodeItem[];
            if (isColExpanded || col.items.length <= cap) {
              visible = col.items;
            } else {
              const picked = new Set<string>(mustShow.slice(0, cap).map((m) => m.id));
              for (const it of col.items) {
                if (picked.size >= cap) break;
                picked.add(it.id);
              }
              visible = col.items.filter((it) => picked.has(it.id));
            }
            const hiddenCount = Math.max(0, col.items.length - visible.length);

            return (
              <div
                key={col.colKey}
                data-synced-deck-col={col.colKey}
                className="flex min-w-0 flex-col gap-1 rounded-xl border border-dashed border-slate-200/90 bg-slate-50/60 p-1.5 dark:border-slate-800 dark:bg-slate-950/45"
              >
                {/* Vertical Alignment Caption */}
                <div className="flex items-center justify-between gap-1 px-1 pb-0.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded font-mono text-[9px] font-bold text-white"
                      style={{ backgroundColor: col.meta.accentColor }}
                    >
                      {col.meta.stepNumber}
                    </span>
                    <span className="truncate font-display text-[10.5px] font-bold text-slate-800 dark:text-slate-100">
                      {col.meta.title}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[9px] text-slate-400">
                    {col.items.length}
                  </span>
                </div>

                {/* Compact Non-Physical Chips — 1-column full width eliminates mid-word truncation */}
                <div className="grid grid-cols-1 gap-1">
                  {visible.map((item) => {
                    const st = ENTITY_TYPE_BADGE_STYLES[item.typeBadge];
                    const isSel = selectedEntityId === item.id;
                    const isHov = localHoverId === item.id;
                    const isSynced =
                      litFromHardwareSet.has(item.id) ||
                      item.isFlowFocus ||
                      item.isFlowActive;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-synced-deck-item={item.id}
                        onClick={() => onSelectEntity(item.id)}
                        onMouseEnter={() => {
                          setLocalHoverId(item.id);
                          const anchors = Array.from(
                            anchorsByDeckId.get(item.id) ?? [],
                          );
                          onHoverDeckEntity(item.id, anchors);
                        }}
                        onMouseLeave={() => {
                          setLocalHoverId(null);
                          onHoverDeckEntity(null, []);
                        }}
                        className={`flex min-w-0 cursor-pointer items-center justify-between gap-1 rounded-lg border border-dashed px-1.5 py-1 text-left transition ${
                          item.isBypassed ? 'opacity-40 grayscale' : ''
                        } ${
                          isSel || item.isFlowFocus
                            ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-500/35 dark:border-sky-400 dark:bg-sky-950/60'
                            : isHov || isSynced
                              ? 'border-cyan-500 bg-white shadow-xs dark:border-cyan-400 dark:bg-slate-800'
                              : 'border-slate-200/95 bg-white/90 hover:border-cyan-400 dark:border-slate-700/85 dark:bg-slate-900/90 dark:hover:border-cyan-500'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            title={item.typeBadge}
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full border"
                            style={{
                              backgroundColor: isDark ? st.darkText : st.lightText,
                              borderColor: isDark ? st.darkBorder : st.lightBorder,
                            }}
                          />
                          <span className="truncate text-[10.5px] font-semibold text-slate-800 dark:text-slate-100">
                            {item.title}
                          </span>
                        </div>
                        {item.primarySpecBadge && (
                          <span
                            className="hidden shrink-0 rounded px-1 py-px font-mono text-[8px] font-semibold 2xl:inline"
                            style={{
                              backgroundColor: hexToRgba(
                                item.primarySpecBadge.color,
                                isDark ? 0.2 : 0.1,
                              ),
                              color: isDark
                                ? '#E2E8F0'
                                : item.primarySpecBadge.color,
                            }}
                          >
                            {item.primarySpecBadge.shortTag}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {(hiddenCount > 0 || isColExpanded) && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCols((prev) => ({
                        ...prev,
                        [col.colKey]: !prev[col.colKey],
                      }))
                    }
                    className="mt-0.5 flex w-full cursor-pointer items-center justify-center gap-0.5 rounded-md py-0.5 font-mono text-[9px] font-semibold text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-slate-800"
                  >
                    <span>
                      {isColExpanded ? 'Show fewer' : `+${hiddenCount} more`}
                    </span>
                    {isColExpanded ? (
                      <ChevronUp size={10} />
                    ) : (
                      <ChevronDown size={10} />
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
