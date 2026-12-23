import React, { useCallback, useRef } from 'react';
import { computeStackFloorLiftY, type IsoLayoutResult } from '../../layout/elkIsoLayout';
import { CANVAS_PALETTE, PLANE_THEME, hexToRgba } from './isoMath';
import { resolveStackBandMaterial } from './isoShaders';

export interface IsoMinimapCamera {
  x: number;
  y: number;
  scale: number;
}

export interface IsoMinimapProps {
  layout: IsoLayoutResult;
  camera: IsoMinimapCamera;
  viewport: { width: number; height: number };
  theme: 'light' | 'dark';
  selectedEntityId?: string | null;
  activeEntityIds?: Set<string>;
  onNavigate: (worldCenterX: number, worldCenterY: number) => void;
}

const MINIMAP_W = 168;
const MINIMAP_H = 112;
const MINIMAP_PAD = 8;

/**
 * Compact corner minimap rendered when the current camera view clips part of the
 * scene (i.e. when zoomed in or panned). Click or drag inside to pan the canvas.
 */
export const IsoMinimap: React.FC<IsoMinimapProps> = ({
  layout,
  camera,
  viewport,
  theme,
  selectedEntityId = null,
  activeEntityIds,
  onNavigate,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const { bounds } = layout;
  const palette = CANVAS_PALETTE[theme];

  // World-space rectangle currently visible in the main viewport
  const safeScale = Math.max(0.05, camera.scale);
  const viewMinX = -camera.x / safeScale;
  const viewMinY = -camera.y / safeScale;
  const viewW = viewport.width / safeScale;
  const viewH = viewport.height / safeScale;
  const viewMaxX = viewMinX + viewW;
  const viewMaxY = viewMinY + viewH;

  // Hide minimap when the entire scene already fits comfortably inside the viewport
  const marginX = bounds.width * 0.04;
  const marginY = bounds.height * 0.04;
  const fullyVisible =
    viewMinX <= bounds.minX + marginX &&
    viewMaxX >= bounds.maxX - marginX &&
    viewMinY <= bounds.minY + marginY &&
    viewMaxY >= bounds.maxY - marginY;

  const innerW = MINIMAP_W - MINIMAP_PAD * 2;
  const innerH = MINIMAP_H - MINIMAP_PAD * 2;
  const mapScale = Math.min(innerW / Math.max(1, bounds.width), innerH / Math.max(1, bounds.height));
  const offsetX = MINIMAP_PAD + (innerW - bounds.width * mapScale) * 0.5 - bounds.minX * mapScale;
  const offsetY = MINIMAP_PAD + (innerH - bounds.height * mapScale) * 0.5 - bounds.minY * mapScale;

  const pointerToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      return {
        x: (px - offsetX) / mapScale,
        y: (py - offsetY) / mapScale,
      };
    },
    [mapScale, offsetX, offsetY],
  );

  if (fullyVisible) return null;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.stopPropagation();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = pointerToWorld(e.clientX, e.clientY);
    if (pt) onNavigate(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    const pt = pointerToWorld(e.clientX, e.clientY);
    if (pt) onNavigate(pt.x, pt.y);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  // Clamp viewport indicator into minimap bounds so it stays visible even when panned far away
  const rawRectX = viewMinX * mapScale + offsetX;
  const rawRectY = viewMinY * mapScale + offsetY;
  const rawRectW = viewW * mapScale;
  const rawRectH = viewH * mapScale;
  const rectX = Math.max(2, Math.min(MINIMAP_W - 10, rawRectX));
  const rectY = Math.max(2, Math.min(MINIMAP_H - 10, rawRectY));
  const rectW = Math.max(8, Math.min(MINIMAP_W - 4, rawRectX + rawRectW) - rectX);
  const rectH = Math.max(8, Math.min(MINIMAP_H - 4, rawRectY + rawRectH) - rectY);

  return (
    <div
      data-iso-ui="minimap"
      className="pointer-events-auto absolute bottom-4 left-4 z-10 overflow-hidden rounded-xl border shadow-lg backdrop-blur-md"
      style={{
        width: MINIMAP_W,
        height: MINIMAP_H,
        backgroundColor: palette.pillBg,
        borderColor: palette.surfaceBorder,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <svg
        ref={svgRef}
        width={MINIMAP_W}
        height={MINIMAP_H}
        className="block cursor-crosshair"
        aria-label="Topology minimap — click or drag to pan"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <g transform={`translate(${offsetX.toFixed(2)}, ${offsetY.toFixed(2)}) scale(${mapScale.toFixed(5)})`}>
          {/* Drilled outer chassis frame (skip on stacked floors where Floor 0 is the solid base) */}
          {layout.chassis && !layout.chassis.isStackedFloorChassis && (
            <path
              d={layout.chassis.topPath}
              fill={hexToRgba(
                layout.chassis.entity.zoneColor || '#3B82F6',
                theme === 'dark' ? 0.16 : 0.12,
              )}
              stroke={hexToRgba(layout.chassis.entity.zoneColor || '#3B82F6', 0.8)}
              strokeWidth={1.6 / mapScale}
            />
          )}

          {/* Zone mats & stacked horizontal/Z-stacked tier bands */}
          {layout.zones.map((zone) => {
            const bandAccent =
              zone.isStackBand && zone.stackBandKind
                ? resolveStackBandMaterial(zone.stackBandKind, theme).accent
                : null;
            const color = bandAccent ?? zone.entity.zoneColor ?? '#3B82F6';
            const isSel = selectedEntityId === zone.entity.id;
            const ly = zone.isStackedFloor
              ? computeStackFloorLiftY(zone.stackFloorLevel, zone.stackFloorHeight, 0.35)
              : 0;
            return (
              <path
                key={`mm-z-${zone.entity.id}`}
                d={zone.topPath}
                transform={Math.abs(ly) > 0.05 ? `translate(0, ${ly.toFixed(1)})` : undefined}
                fill={hexToRgba(color, zone.isStackBand ? (theme === 'dark' ? 0.24 : 0.18) : theme === 'dark' ? 0.28 : 0.2)}
                stroke={isSel ? color : hexToRgba(color, zone.isStackBand ? 0.85 : 0.7)}
                strokeWidth={(isSel ? 2.2 : zone.isStackBand ? 1.3 : 1) / mapScale}
              />
            );
          })}

          {/* Edges (omit hidden spec-governance links on minimap to keep overview crisp) */}
          {(layout.isLayeredTierBoard && layout.tierTrunks ? layout.tierTrunks : layout.edges)
            .filter((edge) => edge.channelKind !== 'spec-governance')
            .map((edge) => {
              const color = (PLANE_THEME[edge.dominantPlane] ?? PLANE_THEME[edge.bus.plane]).color;
              return (
                <path
                  key={`mm-e-${edge.id}`}
                  d={edge.svgPath}
                  fill="none"
                  stroke={hexToRgba(color, 0.55)}
                  strokeWidth={1 / mapScale}
                />
              );
            })}

          {/* Dedicated 3D NAND Cutaway Bay */}
          {layout.nandCutawayBay && (
            <rect
              x={layout.nandCutawayBay.anchorX}
              y={layout.nandCutawayBay.anchorY}
              width={layout.nandCutawayBay.width}
              height={layout.nandCutawayBay.height}
              rx={16}
              fill={theme === 'dark' ? 'rgba(16, 185, 129, 0.26)' : 'rgba(13, 148, 136, 0.22)'}
              stroke="#0D9488"
              strokeWidth={1.6 / mapScale}
            />
          )}

          {/* Blocks */}
          {layout.blocks.map((block) => {
            const color = block.entity.zoneColor || '#3B82F6';
            const isSel = selectedEntityId === block.entity.id;
            const isAct = activeEntityIds?.has(block.entity.id) ?? false;
            const ly = block.isStackedFloor
              ? computeStackFloorLiftY(block.stackFloorLevel, block.stackFloorHeight, 0.35)
              : 0;
            return (
              <path
                key={`mm-b-${block.entity.id}`}
                d={block.topPath}
                transform={Math.abs(ly) > 0.05 ? `translate(0, ${ly.toFixed(1)})` : undefined}
                fill={hexToRgba(color, isSel || isAct ? 0.95 : 0.65)}
                stroke={isSel ? palette.text : 'none'}
                strokeWidth={isSel ? 1.5 / mapScale : 0}
              />
            );
          })}
        </g>

        {/* Current viewport rectangle */}
        <rect
          x={rectX}
          y={rectY}
          width={rectW}
          height={rectH}
          rx={3}
          fill={theme === 'dark' ? 'rgba(59, 130, 246, 0.16)' : 'rgba(37, 99, 235, 0.12)'}
          stroke={theme === 'dark' ? '#60A5FA' : '#2563EB'}
          strokeWidth={1.5}
          pointerEvents="none"
        />
      </svg>
    </div>
  );
};
