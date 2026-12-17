import React from 'react';
import { ArrowLeftRight, ArrowRight, Cpu, Layers, X } from 'lucide-react';
import type { IsoLayoutEdge, IsoLayoutNode } from '../../layout/elkIsoLayout';
import type { Entity, PlaneId } from '../../schema/atlas';
import {
  CANVAS_PALETTE,
  INTERCONNECT_MEDIUM_LABELS,
  PLANE_THEME,
  hexToRgba,
  resolveBusMedium,
} from './isoMath';

interface AnchorPos {
  x: number;
  y: number;
}

function clampOverlayPosition(
  anchor: AnchorPos,
  viewport: { width: number; height: number },
  boxW: number,
  boxH: number,
  offset = 14,
): { left: number; top: number } {
  const margin = 12;
  let left = anchor.x + offset;
  if (left + boxW > viewport.width - margin) {
    left = anchor.x - boxW - offset;
  }
  left = Math.max(margin, Math.min(viewport.width - boxW - margin, left));

  let top = anchor.y + offset;
  if (top + boxH > viewport.height - margin) {
    top = anchor.y - boxH - offset;
  }
  top = Math.max(margin, Math.min(viewport.height - boxH - margin, top));
  return { left, top };
}

export interface IsoNodeTooltipProps {
  node: IsoLayoutNode;
  anchor: AnchorPos;
  viewport: { width: number; height: number };
  theme: 'light' | 'dark';
}

export const IsoNodeTooltip: React.FC<IsoNodeTooltipProps> = ({
  node,
  anchor,
  viewport,
  theme,
}) => {
  const {
    entity,
    directChildCount,
    totalDescendantCount,
    internalLinkCount,
    previewChildren,
  } = node;
  const palette = CANVAS_PALETTE[theme];
  const accent = entity.zoneColor || '#3B82F6';
  const specs = (entity.specs ?? []).slice(0, 4);
  const shownChildren = previewChildren.slice(0, 6);
  const extraChildren = Math.max(0, previewChildren.length - shownChildren.length);
  const estH =
    152 +
    (specs.length > 0 ? Math.ceil(specs.length / 2) * 28 : 0) +
    (shownChildren.length > 0 ? 54 : 0);
  const pos = clampOverlayPosition(anchor, viewport, 304, estH);

  return (
    <div
      data-iso-ui="tooltip"
      className="pointer-events-none absolute z-20 w-[304px] rounded-xl border px-3 py-2.5 shadow-xl backdrop-blur-md"
      style={{
        left: pos.left,
        top: pos.top,
        backgroundColor: palette.pillBg,
        borderColor: palette.surfaceBorder,
        color: palette.text,
      }}
    >
      <div className="flex items-start gap-2">
        <span
          className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: accent }}
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold leading-snug">{entity.name}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] leading-none">
            <span
              className="rounded px-1.5 py-0.5"
              style={{
                backgroundColor: hexToRgba(accent, theme === 'dark' ? 0.2 : 0.12),
                color: palette.mutedText,
              }}
            >
              {entity.category}
            </span>
            {totalDescendantCount > 0 && (
              <span
                className="tabular-nums opacity-85"
                style={{ color: palette.mutedText }}
              >
                {directChildCount === totalDescendantCount
                  ? `${totalDescendantCount} ${totalDescendantCount === 1 ? 'child' : 'children'}`
                  : `${directChildCount} direct · ${totalDescendantCount} total`}
              </span>
            )}
            {internalLinkCount > 0 && (
              <span className="tabular-nums opacity-75" style={{ color: palette.mutedText }}>
                · {internalLinkCount} internal
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Hardware specs 2-col quick sheet */}
      {specs.length > 0 && (
        <div
          className="mt-2 grid grid-cols-2 gap-1 rounded-lg border p-1.5 font-mono text-[9.5px]"
          style={{
            borderColor: palette.surfaceBorder,
            backgroundColor:
              theme === 'dark' ? 'rgba(15, 23, 42, 0.55)' : 'rgba(241, 245, 249, 0.75)',
          }}
        >
          {specs.map((sp, idx) => (
            <div key={idx} className="min-w-0">
              <div className="truncate text-[8.5px] uppercase opacity-65">{sp.label}</div>
              <div className="truncate font-semibold tabular-nums">{sp.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Inside This Block preview chips */}
      {shownChildren.length > 0 && (
        <div className="mt-2 border-t pt-1.5" style={{ borderColor: palette.surfaceBorder }}>
          <div
            className="mb-1 flex items-center gap-1 font-mono text-[9px] font-semibold uppercase tracking-wider"
            style={{ color: palette.mutedText }}
          >
            <Cpu size={10} />
            <span>Inside This Block ({previewChildren.length})</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {shownChildren.map((ch) => (
              <span
                key={ch.id}
                className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px]"
                style={{
                  borderColor: hexToRgba(ch.color || accent, 0.45),
                  backgroundColor: hexToRgba(
                    ch.color || accent,
                    theme === 'dark' ? 0.16 : 0.08,
                  ),
                }}
              >
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: ch.color || accent }}
                />
                <span className="max-w-[116px] truncate">{ch.label}</span>
              </span>
            ))}
            {extraChildren > 0 && (
              <span
                className="rounded px-1.5 py-0.5 font-mono text-[9.5px]"
                style={{ color: palette.mutedText }}
              >
                +{extraChildren} more
              </span>
            )}
          </div>
        </div>
      )}

      {entity.planeTags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {entity.planeTags.map((plane) => {
            const info = PLANE_THEME[plane];
            return (
              <span
                key={plane}
                className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[9.5px] font-medium"
                style={{
                  borderColor: hexToRgba(info.color, 0.45),
                  backgroundColor: hexToRgba(info.color, theme === 'dark' ? 0.18 : 0.09),
                  color: theme === 'dark' ? '#E2E8F0' : info.color,
                }}
              >
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: info.color }}
                />
                {info.label}
              </span>
            );
          })}
        </div>
      )}

      {entity.summary && (
        <p
          className="mt-1.5 line-clamp-2 text-[11px] leading-snug"
          style={{ color: palette.mutedText }}
        >
          {entity.summary}
        </p>
      )}

      {totalDescendantCount > 0 && (
        <div
          className="mt-1.5 flex items-center gap-1 border-t pt-1 font-mono text-[9.5px]"
          style={{ borderColor: palette.surfaceBorder, color: palette.mutedText }}
        >
          <Layers size={10} />
          <span>Double-click to drill into 3D hardware chassis</span>
        </div>
      )}
    </div>
  );
};

export interface IsoEdgeTooltipProps {
  edge: IsoLayoutEdge;
  entityById: Map<string, Entity>;
  anchor: AnchorPos;
  viewport: { width: number; height: number };
  theme: 'light' | 'dark';
}

export const IsoEdgeTooltip: React.FC<IsoEdgeTooltipProps> = ({
  edge,
  entityById,
  anchor,
  viewport,
  theme,
}) => {
  const palette = CANVAS_PALETTE[theme];
  const dominant = PLANE_THEME[edge.dominantPlane] ?? PLANE_THEME[edge.bus.plane];
  const srcName = entityById.get(edge.sourceVisibleId)?.shortLabel ?? edge.sourceVisibleId;
  const tgtName = entityById.get(edge.targetVisibleId)?.shortLabel ?? edge.targetVisibleId;
  const primaryMedium = edge.medium ?? resolveBusMedium(edge.bus);
  const maxPreview = 5;
  const previewBuses = edge.buses.slice(0, maxPreview);
  const remaining = edge.count - previewBuses.length;
  const estH = edge.count > 1 ? 136 + previewBuses.length * 26 : 138;
  const pos = clampOverlayPosition(anchor, viewport, 312, estH);

  return (
    <div
      data-iso-ui="tooltip"
      className="pointer-events-none absolute z-20 w-[312px] rounded-xl border px-3 py-2.5 shadow-xl backdrop-blur-md"
      style={{
        left: pos.left,
        top: pos.top,
        backgroundColor: palette.pillBg,
        borderColor: palette.surfaceBorder,
        color: palette.text,
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
          <span
            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: dominant.color }}
          />
          <span className="truncate">
            {edge.bus.interconnectType ?? edge.bus.label}
          </span>
        </div>
        {edge.count > 1 && (
          <span
            className="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums"
            style={{ backgroundColor: dominant.color }}
          >
            +{edge.count - 1} more
          </span>
        )}
      </div>

      <div
        className="mt-1 flex items-center gap-1.5 font-mono text-[10px]"
        style={{ color: palette.mutedText }}
      >
        <span className="truncate font-medium">{srcName}</span>
        {edge.bidirectional ? (
          <ArrowLeftRight size={11} className="shrink-0 opacity-75" />
        ) : (
          <ArrowRight size={11} className="shrink-0 opacity-75" />
        )}
        <span className="truncate font-medium">{tgtName}</span>
      </div>

      {/* Explicit hardware medium, lanes/width, and bandwidth pills */}
      <div className="mt-1.5 flex flex-wrap items-center gap-1 font-mono text-[9.5px]">
        <span
          className="rounded border px-1.5 py-0.5 font-medium"
          style={{
            borderColor: hexToRgba(dominant.color, 0.45),
            backgroundColor: hexToRgba(dominant.color, theme === 'dark' ? 0.18 : 0.09),
            color: theme === 'dark' ? '#E2E8F0' : dominant.color,
          }}
        >
          {INTERCONNECT_MEDIUM_LABELS[primaryMedium]}
        </span>
        {edge.bus.lanesOrWidth && (
          <span
            className="rounded px-1.5 py-0.5 font-semibold"
            style={{
              backgroundColor:
                theme === 'dark' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.07)',
            }}
          >
            {edge.bus.lanesOrWidth}
          </span>
        )}
        {edge.bus.bandwidth && (
          <span
            className="rounded px-1.5 py-0.5 font-semibold"
            style={{
              backgroundColor:
                theme === 'dark' ? 'rgba(56, 189, 248, 0.16)' : 'rgba(37, 99, 235, 0.09)',
              color: theme === 'dark' ? '#7DD3FC' : '#1D4ED8',
            }}
          >
            {edge.bus.bandwidth}
          </span>
        )}
      </div>

      {edge.count === 1 ? (
        <>
          {edge.bus.protocolLayers.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {edge.bus.protocolLayers.slice(0, 3).map((layer) => (
                <span
                  key={layer}
                  className="rounded px-1.5 py-0.5 font-mono text-[9px]"
                  style={{
                    backgroundColor:
                      theme === 'dark'
                        ? 'rgba(148, 163, 184, 0.12)'
                        : 'rgba(15, 23, 42, 0.05)',
                    color: palette.mutedText,
                  }}
                >
                  {layer}
                </span>
              ))}
            </div>
          )}
          {edge.bus.summary && (
            <p
              className="mt-1.5 line-clamp-2 text-[11px] leading-snug"
              style={{ color: palette.mutedText }}
            >
              {edge.bus.summary}
            </p>
          )}
        </>
      ) : (
        <>
          {/* Plane count chips */}
          <div className="mt-1.5 flex flex-wrap gap-1">
            {(Object.keys(edge.planeCounts) as PlaneId[]).map((plane) => {
              const info = PLANE_THEME[plane];
              const n = edge.planeCounts[plane] ?? 0;
              return (
                <span
                  key={plane}
                  className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-medium tabular-nums"
                  style={{
                    borderColor: hexToRgba(info.color, 0.45),
                    backgroundColor: hexToRgba(info.color, theme === 'dark' ? 0.18 : 0.09),
                    color: theme === 'dark' ? '#E2E8F0' : info.color,
                  }}
                >
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: info.color }}
                  />
                  {info.label} ({n})
                </span>
              );
            })}
          </div>

          {/* Preview list of constituent buses with explicit interconnectType */}
          <ul
            className="mt-2 space-y-1 border-t pt-1.5 text-[11px]"
            style={{ borderColor: palette.surfaceBorder }}
          >
            {previewBuses.map((b) => {
              const p = PLANE_THEME[b.plane];
              const spec = b.bandwidth ?? b.lanesOrWidth;
              return (
                <li key={b.id} className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="truncate font-medium">
                      {b.interconnectType ?? b.label}
                    </span>
                  </div>
                  {spec && (
                    <span
                      className="shrink-0 font-mono text-[9.5px] tabular-nums"
                      style={{ color: palette.mutedText }}
                    >
                      {spec}
                    </span>
                  )}
                </li>
              );
            })}
            {remaining > 0 && (
              <li className="font-mono text-[10px]" style={{ color: palette.mutedText }}>
                +{remaining} more interconnects…
              </li>
            )}
          </ul>

          <div
            className="mt-1.5 border-t pt-1 font-mono text-[9.5px]"
            style={{ borderColor: palette.surfaceBorder, color: palette.mutedText }}
          >
            Click ribbon to inspect any individual interconnect
          </div>
        </>
      )}
    </div>
  );
};

export interface IsoEdgeBundlePopoverProps {
  edge: IsoLayoutEdge;
  entityById: Map<string, Entity>;
  selectedLinkId: string | null;
  anchor: AnchorPos;
  viewport: { width: number; height: number };
  theme: 'light' | 'dark';
  onSelectBus: (busId: string) => void;
  onClose: () => void;
}

export const IsoEdgeBundlePopover: React.FC<IsoEdgeBundlePopoverProps> = ({
  edge,
  entityById,
  selectedLinkId,
  anchor,
  viewport,
  theme,
  onSelectBus,
  onClose,
}) => {
  const palette = CANVAS_PALETTE[theme];
  const dominant = PLANE_THEME[edge.dominantPlane] ?? PLANE_THEME[edge.bus.plane];
  const srcName = entityById.get(edge.sourceVisibleId)?.shortLabel ?? edge.sourceVisibleId;
  const tgtName = entityById.get(edge.targetVisibleId)?.shortLabel ?? edge.targetVisibleId;

  const estH = Math.min(340, 80 + edge.buses.length * 56);
  const pos = clampOverlayPosition(anchor, viewport, 340, estH, 10);

  return (
    <div
      data-iso-ui="bundle-popover"
      className="pointer-events-auto absolute z-30 flex w-[340px] flex-col overflow-hidden rounded-xl border shadow-2xl backdrop-blur-md"
      style={{
        left: pos.left,
        top: pos.top,
        maxHeight: Math.min(360, Math.max(180, viewport.height - 32)),
        backgroundColor: palette.surface,
        borderColor: palette.surfaceBorder,
        color: palette.text,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div
        className="flex items-center justify-between gap-2 border-b px-3 py-2"
        style={{ borderColor: palette.surfaceBorder }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <span
              className="rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums"
              style={{ backgroundColor: dominant.color }}
            >
              {edge.count}
            </span>
            <span className="truncate">Parallel Interconnects</span>
          </div>
          <div
            className="mt-0.5 flex items-center gap-1 font-mono text-[10px]"
            style={{ color: palette.mutedText }}
          >
            <span className="truncate">{srcName}</span>
            {edge.bidirectional ? (
              <ArrowLeftRight size={10} className="shrink-0" />
            ) : (
              <ArrowRight size={10} className="shrink-0" />
            )}
            <span className="truncate">{tgtName}</span>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close bus list"
          onClick={onClose}
          className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
        >
          <X size={14} />
        </button>
      </div>

      <div className="overflow-y-auto p-1.5">
        {edge.buses.map((b) => {
          const p = PLANE_THEME[b.plane];
          const isSel = selectedLinkId === b.id;
          const fromLabel = entityById.get(b.fromEntityId)?.shortLabel ?? b.fromEntityId;
          const toLabel = entityById.get(b.toEntityId)?.shortLabel ?? b.toEntityId;
          const med = resolveBusMedium(b);

          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onSelectBus(b.id)}
              className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                backgroundColor: isSel
                  ? hexToRgba(p.color, theme === 'dark' ? 0.22 : 0.12)
                  : undefined,
                boxShadow: isSel ? `inset 0 0 0 1px ${hexToRgba(p.color, 0.55)}` : undefined,
              }}
            >
              <span
                className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: p.color }}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold leading-snug">
                  {b.interconnectType ?? b.label}
                </div>
                {b.interconnectType && b.interconnectType !== b.label && (
                  <div
                    className="truncate text-[10.5px] leading-tight"
                    style={{ color: palette.mutedText }}
                  >
                    {b.label}
                  </div>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-1 font-mono text-[9.5px]">
                  <span
                    className="rounded px-1 py-0.5"
                    style={{
                      backgroundColor: hexToRgba(p.color, theme === 'dark' ? 0.2 : 0.1),
                      color: theme === 'dark' ? '#E2E8F0' : p.color,
                    }}
                  >
                    {INTERCONNECT_MEDIUM_LABELS[med]}
                  </span>
                  {b.lanesOrWidth && (
                    <span
                      className="rounded px-1 py-0.5"
                      style={{
                        backgroundColor:
                          theme === 'dark'
                            ? 'rgba(148, 163, 184, 0.14)'
                            : 'rgba(15, 23, 42, 0.06)',
                        color: palette.mutedText,
                      }}
                    >
                      {b.lanesOrWidth}
                    </span>
                  )}
                  {b.bandwidth && (
                    <span
                      className="rounded px-1 py-0.5 font-semibold"
                      style={{
                        backgroundColor:
                          theme === 'dark'
                            ? 'rgba(56, 189, 248, 0.14)'
                            : 'rgba(37, 99, 235, 0.08)',
                        color: theme === 'dark' ? '#7DD3FC' : '#1D4ED8',
                      }}
                    >
                      {b.bandwidth}
                    </span>
                  )}
                </div>
                <div
                  className="mt-0.5 flex items-center gap-1 font-mono text-[9.5px]"
                  style={{ color: palette.mutedText }}
                >
                  <span className="truncate">{fromLabel}</span>
                  <ArrowRight size={9} className="shrink-0 opacity-70" />
                  <span className="truncate">{toLabel}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
