import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Cable,
  ChevronDown,
  ChevronUp,
  Cpu,
  ExternalLink,
  Layers,
  MapPin,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  IsoBoundaryPort,
  IsoLayoutEdge,
  IsoLayoutNode,
} from '../../layout/elkIsoLayout';
import {
  getEntityLocation,
  type AtlasGraphIndex,
  type EntityLocationInfo,
} from '../../lib/flowPath';
import type { BusLink, Entity, FlowStep, PlaneId } from '../../schema/atlas';
import { SpecRichText } from '../shell/SpecRichText';
import {
  CANVAS_PALETTE,
  INTERCONNECT_MEDIUM_LABELS,
  PLANE_THEME,
  hexToRgba,
  resolveBusMedium,
  resolveWireStyleFamily,
  truncateText,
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
  safeBottom = 104,
): { left: number; top: number } {
  const marginX = 12;
  const safeTop = 58;
  let left = anchor.x + offset;
  if (left + boxW > viewport.width - marginX) {
    left = anchor.x - boxW - offset;
  }
  left = Math.max(marginX, Math.min(viewport.width - boxW - marginX, left));

  const maxBottom = Math.max(safeTop + 80, viewport.height - safeBottom);
  let top = anchor.y + offset;
  if (top + boxH > maxBottom) {
    top = anchor.y - boxH - offset;
  }
  top = Math.max(safeTop, Math.min(Math.max(safeTop, maxBottom - boxH), top));
  return { left, top };
}

export interface IsoNodeTooltipProps {
  node: IsoLayoutNode;
  location?: EntityLocationInfo | null;
  anchor: AnchorPos;
  viewport: { width: number; height: number };
  theme: 'light' | 'dark';
}

export const IsoNodeTooltip: React.FC<IsoNodeTooltipProps> = ({
  node,
  location = null,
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
  const anchorList = location?.effectivePhysicalAnchors ?? [];
  const estH =
    196 +
    (location ? 26 : 0) +
    (anchorList.length > 0 ? 22 : 0) +
    (specs.length > 0 ? Math.ceil(specs.length / 2) * 32 : 0) +
    (shownChildren.length > 0 ? Math.ceil(shownChildren.length / 2) * 24 + 34 : 0);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [measuredH, setMeasuredH] = useState(estH);

  useLayoutEffect(() => {
    const el = tooltipRef.current;
    if (!el) return;
    const h = Math.ceil(el.getBoundingClientRect().height);
    if (h > 20 && Math.abs(h - measuredH) > 2) {
      setMeasuredH(h);
    }
  }, [entity.id, estH, measuredH]);

  const pos = clampOverlayPosition(anchor, viewport, 316, Math.max(estH, measuredH));

  return (
    <div
      ref={tooltipRef}
      data-iso-ui="tooltip"
      className="pointer-events-none absolute z-20 w-[316px] rounded-xl border px-3 py-2.5 shadow-xl backdrop-blur-md"
      style={{
        left: pos.left,
        top: pos.top,
        backgroundColor: palette.pillBg,
        borderColor: palette.surfaceBorder,
        color: palette.text,
      }}
    >
      {/* Location Ancestor Breadcrumb + Level Header */}
      {location && (
        <div
          data-tooltip-location="true"
          className="mb-1.5 flex items-center gap-1.5 border-b pb-1.5 font-mono text-[9.5px]"
          style={{ borderColor: palette.surfaceBorder, color: palette.mutedText }}
        >
          <span
            className="shrink-0 rounded px-1 py-0.5 text-[9px] font-bold"
            style={{
              backgroundColor:
                theme === 'dark' ? 'rgba(56, 189, 248, 0.18)' : 'rgba(2, 132, 199, 0.12)',
              color: theme === 'dark' ? '#7DD3FC' : '#0369A1',
            }}
          >
            L{location.level}
          </span>
          <MapPin size={10} className="shrink-0 opacity-70" />
          <span className="min-w-0 flex-1 truncate">
            {location.parentBreadcrumb || 'Top-Level Domain'}
          </span>
          <span
            className="shrink-0 rounded border px-1 py-0.5 text-[8.5px] font-semibold uppercase"
            style={{
              borderColor: palette.surfaceBorder,
              backgroundColor:
                theme === 'dark' ? 'rgba(30, 41, 59, 0.7)' : 'rgba(241, 245, 249, 0.9)',
            }}
          >
            {location.planeLabel}
          </span>
        </div>
      )}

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

      {/* Physical Anchor realization line (for logical/protocol/SW blocks) */}
      {anchorList.length > 0 && (
        <div
          className="mt-1.5 flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[9.5px]"
          style={{
            borderColor: palette.surfaceBorder,
            backgroundColor:
              theme === 'dark' ? 'rgba(15, 23, 42, 0.5)' : 'rgba(241, 245, 249, 0.7)',
            color: palette.mutedText,
          }}
        >
          <Cpu size={10} className="shrink-0 opacity-75" />
          <span className="shrink-0 font-semibold">Realized by:</span>
          <span className="min-w-0 flex-1 truncate font-medium" style={{ color: palette.text }}>
            {anchorList.map((a) => a.breadcrumb).join(' · ')}
          </span>
        </div>
      )}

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
  graphIndex?: AtlasGraphIndex;
  anchor: AnchorPos;
  viewport: { width: number; height: number };
  theme: 'light' | 'dark';
}

export const IsoEdgeTooltip: React.FC<IsoEdgeTooltipProps> = ({
  edge,
  entityById,
  graphIndex,
  anchor,
  viewport,
  theme,
}) => {
  const palette = CANVAS_PALETTE[theme];
  const dominant = PLANE_THEME[edge.dominantPlane] ?? PLANE_THEME[edge.bus.plane];
  const srcLoc = graphIndex ? getEntityLocation(graphIndex, edge.bus.fromEntityId) : null;
  const tgtLoc = graphIndex ? getEntityLocation(graphIndex, edge.bus.toEntityId) : null;
  const srcName = entityById.get(edge.sourceVisibleId)?.shortLabel ?? edge.sourceVisibleId;
  const tgtName = entityById.get(edge.targetVisibleId)?.shortLabel ?? edge.targetVisibleId;
  const primaryMedium = edge.medium ?? resolveBusMedium(edge.bus);
  const maxPreview = 5;
  const previewBuses = edge.buses.slice(0, maxPreview);
  const remaining = edge.count - previewBuses.length;
  const estH = edge.count > 1 ? 156 + previewBuses.length * 28 : 158;
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [measuredH, setMeasuredH] = useState(estH);

  useLayoutEffect(() => {
    const el = tooltipRef.current;
    if (!el) return;
    const h = Math.ceil(el.getBoundingClientRect().height);
    if (h > 20 && Math.abs(h - measuredH) > 2) {
      setMeasuredH(h);
    }
  }, [edge.id, estH, measuredH]);

  const pos = clampOverlayPosition(anchor, viewport, 312, Math.max(estH, measuredH));

  return (
    <div
      ref={tooltipRef}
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

      {edge.count === 1 && srcLoc && tgtLoc && (srcLoc.level > 1 || tgtLoc.level > 1) && (
        <div
          className="mt-0.5 truncate font-mono text-[9px] opacity-80"
          style={{ color: palette.mutedText }}
        >
          L{srcLoc.level} {srcLoc.breadcrumb} → L{tgtLoc.level} {tgtLoc.breadcrumb}
        </div>
      )}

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

/* ------------------------------------------------------------------------- */
/* Clickable Boundary Port Bus Picker Popover (Drilled Chassis Rim Ports)    */
/* ------------------------------------------------------------------------- */

export interface IsoBoundaryPortPopoverProps {
  port: IsoBoundaryPort;
  graphIndex: AtlasGraphIndex;
  internalSubtreeIds: Set<string>;
  selectedLinkId: string | null;
  anchor: AnchorPos;
  viewport: { width: number; height: number };
  theme: 'light' | 'dark';
  onNavigateToEntity: (entityId: string) => void;
  onSelectBus: (busId: string) => void;
  onClose: () => void;
}

export const IsoBoundaryPortPopover: React.FC<IsoBoundaryPortPopoverProps> = ({
  port,
  graphIndex,
  internalSubtreeIds,
  selectedLinkId,
  anchor,
  viewport,
  theme,
  onNavigateToEntity,
  onSelectBus,
  onClose,
}) => {
  const palette = CANVAS_PALETTE[theme];
  const isDark = theme === 'dark';
  const extColor = port.externalEntity.zoneColor || '#0284C7';
  const extLoc = getEntityLocation(graphIndex, port.externalEntity.id);
  const boxW = Math.min(368, Math.max(280, viewport.width - 24));
  const estH = Math.min(380, 96 + port.buses.length * 72);
  const pos = clampOverlayPosition(anchor, viewport, boxW, estH, 10, 74);

  return (
    <div
      data-iso-ui="boundary-port-popover"
      data-port-id={port.id}
      role="dialog"
      aria-label={`External port buses to ${port.externalEntity.name}`}
      className="pointer-events-auto absolute z-30 flex flex-col overflow-hidden rounded-xl border shadow-2xl backdrop-blur-md"
      style={{
        left: pos.left,
        top: pos.top,
        width: boxW,
        maxHeight: Math.min(390, Math.max(200, viewport.height - 88)),
        backgroundColor: palette.surface,
        borderColor: palette.surfaceBorder,
        color: palette.text,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div
        className="flex items-start justify-between gap-2 border-b px-3 py-2.5"
        style={{ borderColor: palette.surfaceBorder }}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <span
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: extColor }}
            />
            <span className="truncate">{port.externalEntity.name}</span>
            <span
              className="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums"
              style={{ backgroundColor: extColor }}
            >
              ×{port.count}
            </span>
          </div>
          <div
            className="mt-0.5 flex items-center gap-1 font-mono text-[9.5px]"
            style={{ color: palette.mutedText }}
          >
            {extLoc && (
              <span className="shrink-0 rounded bg-slate-500/15 px-1 py-0.2 font-bold">
                L{extLoc.level}
              </span>
            )}
            <span className="truncate">
              Pick a bus below to jump to its far endpoint
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title={`Jump to ${port.externalEntity.name}`}
            onClick={() => {
              onNavigateToEntity(port.externalEntity.id);
              onClose();
            }}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[10px] font-semibold transition ${
              isDark
                ? 'border-slate-700 bg-slate-800/80 text-sky-300 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-50 text-sky-700 hover:bg-sky-50'
            }`}
          >
            <span>Open</span>
            <ExternalLink size={10} />
          </button>
          <button
            type="button"
            aria-label="Close port bus list"
            onClick={onClose}
            className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Underlying Bus List */}
      <div className="divide-y overflow-y-auto p-1.5" style={{ borderColor: palette.surfaceBorder }}>
        {port.buses.map((b) => {
          const fam = resolveWireStyleFamily(b, theme);
          const isOutbound = internalSubtreeIds.has(b.fromEntityId);
          const localId = isOutbound ? b.fromEntityId : b.toEntityId;
          const remoteId = isOutbound ? b.toEntityId : b.fromEntityId;
          const localEnt = graphIndex.entityById.get(localId);
          const remoteEnt = graphIndex.entityById.get(remoteId);
          const remoteLoc = getEntityLocation(graphIndex, remoteId);
          const isSel = selectedLinkId === b.id;

          return (
            <div
              key={b.id}
              data-port-bus-item={b.id}
              className="flex items-stretch gap-1 rounded-lg p-1 transition hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
              style={{
                backgroundColor: isSel
                  ? hexToRgba(fam.color, isDark ? 0.2 : 0.1)
                  : undefined,
                boxShadow: isSel
                  ? `inset 0 0 0 1px ${hexToRgba(fam.color, 0.55)}`
                  : undefined,
              }}
            >
              <button
                type="button"
                data-port-bus-jump={remoteId}
                onClick={() => {
                  onNavigateToEntity(remoteId);
                  onClose();
                }}
                className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 rounded-md px-1.5 py-1 text-left"
                title={`Go to far end: ${remoteEnt?.name ?? remoteId}${remoteLoc ? ` (${remoteLoc.breadcrumb})` : ''}`}
              >
                <span
                  aria-hidden
                  className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: fam.color }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.2 font-mono text-[9px] font-bold uppercase"
                      style={{
                        backgroundColor: hexToRgba(fam.color, isDark ? 0.22 : 0.12),
                        color: isDark ? '#F1F5F9' : fam.color,
                      }}
                    >
                      {isOutbound ? <ArrowRight size={9} /> : <ArrowLeft size={9} />}
                      <span>{isOutbound ? 'OUT' : 'IN'}</span>
                    </span>
                    <span className="truncate text-xs font-semibold leading-snug">
                      {b.interconnectType ?? b.label}
                    </span>
                  </div>

                  {/* Local <-> Far endpoint row */}
                  <div
                    className="mt-0.5 flex items-center gap-1 font-mono text-[10px]"
                    style={{ color: palette.text }}
                  >
                    <span className="truncate opacity-75">
                      {localEnt?.shortLabel ?? localId}
                    </span>
                    <ArrowRight size={9.5} className="shrink-0 opacity-65" />
                    <span className="truncate font-semibold" style={{ color: isDark ? '#7DD3FC' : '#0369A1' }}>
                      {remoteEnt?.shortLabel ?? remoteId}
                    </span>
                  </div>

                  {/* Far end location breadcrumb + wire family / rate */}
                  <div className="mt-1 flex flex-wrap items-center gap-1 font-mono text-[9px]">
                    {remoteLoc && (
                      <span
                        className="inline-flex max-w-full items-center gap-1 truncate rounded px-1 py-0.2"
                        style={{
                          backgroundColor: isDark
                            ? 'rgba(148, 163, 184, 0.14)'
                            : 'rgba(15, 23, 42, 0.06)',
                          color: palette.mutedText,
                        }}
                      >
                        <span className="font-bold">L{remoteLoc.level}</span>
                        <span className="truncate">
                          {remoteLoc.parentBreadcrumb || remoteLoc.rootEntity.shortLabel}
                        </span>
                      </span>
                    )}
                    {b.bandwidth && (
                      <span
                        className="rounded px-1 py-0.2 font-semibold tabular-nums"
                        style={{
                          backgroundColor: isDark
                            ? 'rgba(56, 189, 248, 0.14)'
                            : 'rgba(37, 99, 235, 0.08)',
                          color: isDark ? '#7DD3FC' : '#1D4ED8',
                        }}
                      >
                        {b.bandwidth}
                      </span>
                    )}
                  </div>
                </div>
              </button>

              <button
                type="button"
                title={`Inspect bus ${b.interconnectType ?? b.label} without leaving board`}
                onClick={() => {
                  onSelectBus(b.id);
                  onClose();
                }}
                className={`my-auto shrink-0 cursor-pointer rounded-md border px-1.5 py-1 font-mono text-[9.5px] font-semibold transition ${
                  isDark
                    ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-500 hover:text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-400 hover:text-sky-700'
                }`}
              >
                Bus
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------------- */
/* Step Focus Caption Card (anchored near focus entity with collision-avoid) */
/* ------------------------------------------------------------------------- */

export interface ScreenRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface IsoStepCaptionCardProps {
  step: FlowStep;
  stepDisplayNumber: number;
  totalVisibleSteps: number;
  entityById: Map<string, Entity>;
  busById: Map<string, BusLink>;
  focusScreenRect: ScreenRect;
  activeBlockRects: ScreenRect[];
  otherBlockRects: ScreenRect[];
  activeEdgePoints?: AnchorPos[];
  isFocusMode?: boolean;
  hudObstacles: ScreenRect[];
  safeBounds: ScreenRect;
  viewport: { width: number; height: number };
  theme: 'light' | 'dark';
  onSelectEntity?: (entityId: string) => void;
}

function rectOverlapArea(a: ScreenRect, b: ScreenRect): number {
  const ox = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
  if (ox <= 0) return 0;
  const oy = Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
  return ox * oy;
}

function extractOneLineWhy(explanation: string): string {
  const cleaned = explanation.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  // Take first sentence (ending in period/exclamation/question followed by space or end)
  const match = cleaned.match(/^.{18,165}?[.!?](?=\s|$)/);
  if (match) return match[0];
  return truncateText(cleaned, 148);
}

function closestBorderPoint(rect: ScreenRect, targetX: number, targetY: number): AnchorPos {
  const cx = Math.max(rect.minX, Math.min(rect.maxX, targetX));
  const cy = Math.max(rect.minY, Math.min(rect.maxY, targetY));
  return { x: cx, y: cy };
}

export const IsoStepCaptionCard: React.FC<IsoStepCaptionCardProps> = ({
  step,
  stepDisplayNumber,
  totalVisibleSteps,
  entityById,
  busById,
  focusScreenRect,
  activeBlockRects,
  otherBlockRects,
  activeEdgePoints = [],
  isFocusMode = true,
  hudObstacles,
  safeBounds,
  viewport,
  theme,
  onSelectEntity,
}) => {
  const palette = CANVAS_PALETTE[theme];
  const isDark = theme === 'dark';
  const cardRef = useRef<HTMLDivElement | null>(null);
  const isCompactViewport = viewport.height < 340 || viewport.width < 460;
  const [collapsed, setCollapsed] = useState(isCompactViewport);

  // Auto-reopen on desktop whenever stepping to a new step; stay compact on cramped mobile viewports
  useEffect(() => {
    setCollapsed(isCompactViewport);
  }, [step.id, isCompactViewport]);

  const cardW = Math.min(296, Math.max(216, Math.floor(viewport.width - 24)));
  const [measuredH, setMeasuredH] = useState(142);

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const h = Math.ceil(el.getBoundingClientRect().height);
    if (h > 20 && Math.abs(h - measuredH) > 2) {
      setMeasuredH(h);
    }
  }, [step.id, collapsed, cardW, measuredH]);

  const cardH = collapsed ? 36 : measuredH;

  // Derive From -> To, bus/protocol, and concise why (100% domain-agnostic)
  const meta = useMemo(() => {
    const validBuses: BusLink[] = [];
    for (const lid of step.activeLinkIds) {
      const b = busById.get(lid);
      if (b) validBuses.push(b);
    }

    let fromEntity: Entity | null = null;
    let toEntity: Entity | null = null;

    if (validBuses.length > 0) {
      fromEntity = entityById.get(validBuses[0].fromEntityId) ?? null;
      toEntity = entityById.get(validBuses[validBuses.length - 1].toEntityId) ?? null;
      if (fromEntity && toEntity && fromEntity.id === toEntity.id && validBuses.length > 1) {
        const distinct = validBuses
          .map((b) => entityById.get(b.toEntityId))
          .find((e) => e && e.id !== fromEntity!.id);
        if (distinct) toEntity = distinct;
      }
    } else if (step.activeEntityIds.length >= 2) {
      fromEntity = entityById.get(step.activeEntityIds[0]) ?? null;
      toEntity = entityById.get(step.activeEntityIds[step.activeEntityIds.length - 1]) ?? null;
    }

    const focusEntity = entityById.get(step.focusEntityId) ?? null;
    const primaryBus =
      validBuses.find(
        (b) => b.fromEntityId === step.focusEntityId || b.toEntityId === step.focusEntityId,
      ) ??
      validBuses[0] ??
      null;

    const wireFamily = primaryBus ? resolveWireStyleFamily(primaryBus, theme) : null;
    const protocolChips: string[] = [];
    const seenProto = new Set<string>();
    for (const b of validBuses) {
      for (const layer of b.protocolLayers) {
        const trimmed = layer.trim();
        if (trimmed && !seenProto.has(trimmed.toLowerCase())) {
          seenProto.add(trimmed.toLowerCase());
          protocolChips.push(trimmed);
          if (protocolChips.length >= 2) break;
        }
      }
      if (protocolChips.length >= 2) break;
    }

    const busLabel = primaryBus
      ? primaryBus.interconnectType ?? primaryBus.label
      : step.specOverlays[0]?.specName
        ? truncateText(step.specOverlays[0].specName, 26)
        : focusEntity?.category ?? 'Architecture Step';

    const bandwidthOrWidth = primaryBus?.bandwidth ?? primaryBus?.lanesOrWidth ?? null;
    const accentColor =
      wireFamily?.color ??
      (focusEntity?.planeTags[0] ? PLANE_THEME[focusEntity.planeTags[0]].color : null) ??
      focusEntity?.zoneColor ??
      '#0284C7';

    return {
      fromEntity,
      toEntity,
      focusEntity,
      validBuses,
      busLabel,
      bandwidthOrWidth,
      protocolChips,
      accentColor,
      why: extractOneLineWhy(step.explanation),
    };
  }, [step, entityById, busById, theme]);

  // Collision-avoiding anchor solver with side-flipping around focusScreenRect
  const placement = useMemo(() => {
    const effW = collapsed
      ? viewport.width < 460
        ? Math.min(206, Math.max(168, viewport.width - 168))
        : Math.min(230, cardW)
      : cardW;
    const effH = cardH;
    const safeMinX = safeBounds.minX;
    const safeMinY = safeBounds.minY;
    const safeMaxX = Math.max(safeMinX + effW, safeBounds.maxX);
    const safeMaxY = Math.max(safeMinY + effH, safeBounds.maxY);

    const clampRect = (left: number, top: number): ScreenRect => {
      const clampedLeft = Math.max(safeMinX, Math.min(safeMaxX - effW, left));
      const clampedTop = Math.max(safeMinY, Math.min(safeMaxY - effH, top));
      return {
        minX: clampedLeft,
        minY: clampedTop,
        maxX: clampedLeft + effW,
        maxY: clampedTop + effH,
      };
    };

    const fCx = (focusScreenRect.minX + focusScreenRect.maxX) * 0.5;
    const fCy = (focusScreenRect.minY + focusScreenRect.maxY) * 0.5;
    const gap = 18;

    const rawCandidates: Array<{ left: number; top: number; bias: number }> = [
      // Primary 4 cardinal sides (flip sides cleanly)
      { left: focusScreenRect.maxX + gap, top: fCy - effH * 0.5, bias: 0 }, // Right
      { left: focusScreenRect.minX - effW - gap, top: fCy - effH * 0.5, bias: 4 }, // Left
      { left: fCx - effW * 0.5, top: focusScreenRect.minY - effH - gap, bias: 6 }, // Top
      { left: fCx - effW * 0.5, top: focusScreenRect.maxY + gap, bias: 8 }, // Bottom
      // 4 diagonals
      { left: focusScreenRect.maxX + 14, top: focusScreenRect.minY - effH - 10, bias: 16 }, // Top-Right
      { left: focusScreenRect.minX - effW - 14, top: focusScreenRect.minY - effH - 10, bias: 18 }, // Top-Left
      { left: focusScreenRect.maxX + 14, top: focusScreenRect.maxY + 10, bias: 20 }, // Bottom-Right
      { left: focusScreenRect.minX - effW - 14, top: focusScreenRect.maxY + 10, bias: 22 }, // Bottom-Left
      // 4 HUD-safe corners as guaranteed fallbacks
      { left: safeMaxX - effW, top: safeMinY, bias: 42 },
      { left: safeMinX, top: safeMinY, bias: 46 },
      { left: safeMinX, top: safeMaxY - effH, bias: 48 },
      { left: safeMaxX - effW, top: safeMaxY - effH, bias: 50 },
    ];

    let bestRect = clampRect(rawCandidates[0].left, rawCandidates[0].top);
    let bestScore = Number.POSITIVE_INFINITY;

    for (const cand of rawCandidates) {
      const r = clampRect(cand.left, cand.top);
      let cost = cand.bias;

      // Never overlap the focus entity
      const focusOv = rectOverlapArea(r, {
        minX: focusScreenRect.minX - 10,
        minY: focusScreenRect.minY - 10,
        maxX: focusScreenRect.maxX + 10,
        maxY: focusScreenRect.maxY + 10,
      });
      if (focusOv > 0) {
        cost += 60000 + focusOv * 24;
      }

      // Strongly avoid active step blocks
      for (const blk of activeBlockRects) {
        const ov = rectOverlapArea(r, {
          minX: blk.minX - 10,
          minY: blk.minY - 10,
          maxX: blk.maxX + 10,
          maxY: blk.maxY + 10,
        });
        if (ov > 0) {
          cost += 20000 + ov * 16;
        }
      }

      // Never overlap HUD bars/buttons
      for (const hud of hudObstacles) {
        const ov = rectOverlapArea(r, hud);
        if (ov > 0) {
          cost += 28000 + ov * 20;
        }
      }

      // Avoid covering active hop lines & hop badges
      for (const pt of activeEdgePoints) {
        if (
          pt.x >= r.minX - 10 &&
          pt.x <= r.maxX + 10 &&
          pt.y >= r.minY - 10 &&
          pt.y <= r.maxY + 10
        ) {
          cost += 4200;
        }
      }

      // Gently avoid non-active blocks (much lighter weight in Focus mode where they are dimmed to 15%)
      const otherBase = isFocusMode ? 22 : 220;
      const otherAreaWeight = isFocusMode ? 0.03 : 0.45;
      for (const other of otherBlockRects) {
        const ov = rectOverlapArea(r, other);
        if (ov > 0) {
          cost += otherBase + ov * otherAreaWeight;
        }
      }

      const rCx = (r.minX + r.maxX) * 0.5;
      const rCy = (r.minY + r.maxY) * 0.5;
      cost += Math.hypot(rCx - fCx, rCy - fCy) * 0.75;

      if (cost < bestScore) {
        bestScore = cost;
        bestRect = r;
      }
    }

    const rCx = (bestRect.minX + bestRect.maxX) * 0.5;
    const rCy = (bestRect.minY + bestRect.maxY) * 0.5;
    const cardAnchor = closestBorderPoint(bestRect, fCx, fCy);
    const focusAnchor = closestBorderPoint(focusScreenRect, rCx, rCy);
    const tetherDist = Math.hypot(
      cardAnchor.x - focusAnchor.x,
      cardAnchor.y - focusAnchor.y,
    );

    return {
      rect: bestRect,
      width: effW,
      cardAnchor,
      focusAnchor,
      showTether: tetherDist >= 8 && tetherDist <= 380,
    };
  }, [
    collapsed,
    cardW,
    cardH,
    safeBounds,
    focusScreenRect,
    activeBlockRects,
    otherBlockRects,
    activeEdgePoints,
    isFocusMode,
    hudObstacles,
  ]);

  // On ultra-cramped mobile strips (390px with both Inspector sheet & StepScrubber open),
  // StepScrubber and Inspector already display the active step cleanly without covering the canvas.
  if (viewport.width < 460 && viewport.height < 260) {
    return null;
  }

  return (
    <>
      {/* Subtle CAD callout leader line linking caption card to the focus entity */}
      {placement.showTether && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[18] h-full w-full overflow-visible"
        >
          <line
            x1={placement.cardAnchor.x}
            y1={placement.cardAnchor.y}
            x2={placement.focusAnchor.x}
            y2={placement.focusAnchor.y}
            stroke={hexToRgba(meta.accentColor, isDark ? 0.72 : 0.62)}
            strokeWidth={1.6}
            strokeDasharray="4 3"
            strokeLinecap="round"
          />
          <circle
            cx={placement.focusAnchor.x}
            cy={placement.focusAnchor.y}
            r={3.5}
            fill={meta.accentColor}
            stroke={isDark ? '#0F172A' : '#FFFFFF'}
            strokeWidth={1.4}
          />
        </svg>
      )}

      <div
        ref={cardRef}
        data-iso-ui="step-caption-card"
        className="pointer-events-auto absolute z-[19] overflow-hidden rounded-xl border shadow-xl backdrop-blur-md transition-[left,top] duration-200 ease-out"
        style={{
          left: Math.round(placement.rect.minX),
          top: Math.round(placement.rect.minY),
          width: placement.width,
          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)',
          borderColor: hexToRgba(meta.accentColor, isDark ? 0.55 : 0.45),
          color: palette.text,
          boxShadow: isDark
            ? `0 12px 28px -8px rgba(2, 6, 23, 0.72), 0 0 0 1px ${hexToRgba(meta.accentColor, 0.2)}`
            : `0 12px 28px -8px rgba(15, 23, 42, 0.16), 0 0 0 1px ${hexToRgba(meta.accentColor, 0.14)}`,
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        {/* Top accent stripe */}
        <div className="h-[3px] w-full" style={{ backgroundColor: meta.accentColor }} />

        <div className="px-3 py-2">
          {/* Header Row: Step pill + Title + Collapse toggle */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wide text-white tabular-nums"
                  style={{ backgroundColor: meta.accentColor }}
                >
                  <Sparkles size={9} />
                  <span>
                    Step {stepDisplayNumber}/{totalVisibleSteps}
                  </span>
                </span>
                {meta.validBuses.length > 0 && (
                  <span
                    className="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums"
                    style={{
                      backgroundColor: isDark
                        ? 'rgba(148, 163, 184, 0.14)'
                        : 'rgba(15, 23, 42, 0.06)',
                      color: palette.mutedText,
                    }}
                  >
                    {meta.validBuses.length} {meta.validBuses.length === 1 ? 'hop' : 'hops'}
                  </span>
                )}
              </div>
              <div className="mt-1 line-clamp-2 font-display text-[12px] font-semibold leading-snug">
                <SpecRichText
                  text={step.title}
                  contextEntityId={step.focusEntityId}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'Expand step caption' : 'Collapse step caption'}
              title={collapsed ? 'Expand caption' : 'Minimize caption'}
              className="mt-0.5 shrink-0 rounded-md p-0.5 opacity-65 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
            >
              {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
            </button>
          </div>

          {!collapsed && (
            <>
              {/* From -> To Row */}
              <div
                className="mt-1.5 flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[10px]"
                style={{
                  borderColor: palette.surfaceBorder,
                  backgroundColor: isDark
                    ? 'rgba(30, 41, 59, 0.55)'
                    : 'rgba(241, 245, 249, 0.78)',
                }}
              >
                {meta.fromEntity && meta.toEntity && meta.fromEntity.id !== meta.toEntity.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectEntity?.(meta.fromEntity!.id)}
                      className="min-w-0 truncate font-semibold hover:underline"
                      title={meta.fromEntity.name}
                    >
                      {meta.fromEntity.shortLabel || meta.fromEntity.name}
                    </button>
                    <ArrowRight
                      size={11}
                      className="shrink-0"
                      style={{ color: meta.accentColor }}
                    />
                    <button
                      type="button"
                      onClick={() => onSelectEntity?.(meta.toEntity!.id)}
                      className="min-w-0 truncate font-semibold hover:underline"
                      title={meta.toEntity.name}
                    >
                      {meta.toEntity.shortLabel || meta.toEntity.name}
                    </button>
                  </>
                ) : meta.focusEntity ? (
                  <button
                    type="button"
                    onClick={() => onSelectEntity?.(meta.focusEntity!.id)}
                    className="flex min-w-0 items-center gap-1.5 font-semibold hover:underline"
                    title={meta.focusEntity.name}
                  >
                    <span
                      className="inline-block h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.focusEntity.zoneColor || meta.accentColor }}
                    />
                    <span className="truncate">
                      Focus: {meta.focusEntity.shortLabel || meta.focusEntity.name}
                    </span>
                  </button>
                ) : null}
              </div>

              {/* Bus / Protocol Row */}
              <div className="mt-1.5 flex flex-wrap items-center gap-1 font-mono text-[9.5px]">
                <span
                  className="inline-flex max-w-full items-center gap-1 rounded border px-1.5 py-0.5 font-semibold"
                  style={{
                    borderColor: hexToRgba(meta.accentColor, 0.45),
                    backgroundColor: hexToRgba(meta.accentColor, isDark ? 0.18 : 0.09),
                    color: isDark ? '#F1F5F9' : meta.accentColor,
                  }}
                >
                  <Cable size={9.5} className="shrink-0" />
                  <span className="truncate">{truncateText(meta.busLabel, 24)}</span>
                </span>
                {meta.bandwidthOrWidth && (
                  <span
                    className="rounded px-1.5 py-0.5 font-semibold tabular-nums"
                    style={{
                      backgroundColor: isDark
                        ? 'rgba(56, 189, 248, 0.16)'
                        : 'rgba(37, 99, 235, 0.09)',
                      color: isDark ? '#7DD3FC' : '#1D4ED8',
                    }}
                  >
                    {meta.bandwidthOrWidth}
                  </span>
                )}
                {meta.protocolChips.map((proto) => (
                  <span
                    key={proto}
                    className="rounded px-1.5 py-0.5"
                    style={{
                      backgroundColor: isDark
                        ? 'rgba(148, 163, 184, 0.13)'
                        : 'rgba(15, 23, 42, 0.05)',
                      color: palette.mutedText,
                    }}
                  >
                    {truncateText(proto, 18)}
                  </span>
                ))}
              </div>

              {/* Concise One-Line Why */}
              {meta.why && (
                <p
                  className="mt-1.5 line-clamp-2 text-[11px] leading-snug"
                  style={{ color: palette.mutedText }}
                >
                  <SpecRichText
                    text={meta.why}
                    contextEntityId={step.focusEntityId}
                  />
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};
