import React from 'react';
import { ZoomIn } from 'lucide-react';
import type { IsoLayoutNode } from '../../layout/elkIsoLayout';
import type { CompareRole } from './IsoBlock';
import { IsoHardwareSculpture } from './IsoHardwareSculpture';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  LOD_SUBTITLE_MIN_SCALE,
  VERIFIED_MUTATION_COLOR,
  hexToRgba,
  lodLabelFactor,
  pointsToSvgPath,
  shadeHexColor,
  toIso,
  truncateText,
} from './isoMath';

export interface IsoZoneProps {
  node: IsoLayoutNode;
  theme: 'light' | 'dark';
  isActive: boolean;
  isFocused: boolean;
  isSelected: boolean;
  isHovered: boolean;
  isMutated: boolean;
  isDimmed: boolean;
  compareRole?: CompareRole | null;
  renderPart?: 'both' | 'mat' | 'pill';
  /** Current camera scale; keeps zone title pills legible >= 11px on screen. */
  zoomScale?: number;
  onSelect: (entityId: string) => void;
  onDrillDown: (entityId: string) => void;
  onHoverChange: (entityId: string | null) => void;
}

const ZONE_SLAB_DEPTH = 6;

export const IsoZone: React.FC<IsoZoneProps> = ({
  node,
  theme,
  isActive,
  isFocused,
  isSelected,
  isHovered,
  isMutated,
  isDimmed,
  compareRole = null,
  renderPart = 'both',
  zoomScale = 1,
  onSelect,
  onDrillDown,
  onHoverChange,
}) => {
  const {
    entity,
    topPath,
    rect,
    totalDescendantCount,
    hasVisibleChildren,
    centerIso,
    previewChildren,
  } = node;
  const palette = CANVAS_PALETTE[theme];

  const baseColor = compareRole
    ? COMPARE_THEME[compareRole]
    : entity.zoneColor || '#3B82F6';

  const isHighlighted = isActive || isFocused || isSelected || isHovered || Boolean(compareRole);

  const fillAlpha =
    theme === 'dark'
      ? isHighlighted
        ? 0.24
        : node.depth === 1
          ? 0.14
          : 0.18
      : isHighlighted
        ? 0.18
        : node.depth === 1
          ? 0.1
          : 0.14;

  const strokeColor =
    isFocused || isSelected
      ? baseColor
      : theme === 'dark'
        ? shadeHexColor(baseColor, isHighlighted ? 0.22 : 0.02)
        : shadeHexColor(baseColor, isHighlighted ? -0.18 : -0.04);

  const mutationColor = entity.planeTags.includes('mutation-fault')
    ? '#E11D48'
    : VERIFIED_MUTATION_COLOR;

  // Thin 3D PCB board rim extrusion on front-left and front-right edges of the zone slab
  const slabDepth = node.depth === 1 ? ZONE_SLAB_DEPTH : 4;
  const leftRimPath = pointsToSvgPath(
    [
      toIso(rect.x, rect.y + rect.height, 0),
      toIso(rect.x + rect.width, rect.y + rect.height, 0),
      toIso(rect.x + rect.width, rect.y + rect.height, -slabDepth),
      toIso(rect.x, rect.y + rect.height, -slabDepth),
    ],
    true,
  );
  const rightRimPath = pointsToSvgPath(
    [
      toIso(rect.x + rect.width, rect.y + rect.height, 0),
      toIso(rect.x + rect.width, rect.y, 0),
      toIso(rect.x + rect.width, rect.y, -slabDepth),
      toIso(rect.x + rect.width, rect.y + rect.height, -slabDepth),
    ],
    true,
  );

  // Subtle inner silkscreen trace border inside expanded zone boards
  const inset = 6;
  const innerSilkscreenPath =
    hasVisibleChildren && rect.width > 40 && rect.height > 40
      ? pointsToSvgPath(
          [
            toIso(rect.x + inset, rect.y + inset, 0),
            toIso(rect.x + rect.width - inset, rect.y + inset, 0),
            toIso(rect.x + rect.width - inset, rect.y + rect.height - inset, 0),
            toIso(rect.x + inset, rect.y + rect.height - inset, 0),
          ],
          true,
        )
      : '';

  // Position top-edge title pill cleanly above the North-West upper lip of the isometric diamond
  const topEdgeMid = toIso(rect.x + Math.min(rect.width * 0.22, 52), rect.y, 0);
  const rawLabel = entity.shortLabel || entity.name;
  const pillLabel = truncateText(rawLabel, 22);
  // Only show primarySpec on wide Root overview domain zones (never bloat compact drilled sub-zone pills!)
  const primarySpec =
    node.isOverviewZone && zoomScale >= 0.52 && entity.specs && entity.specs.length > 0
      ? truncateText(entity.specs[0].value, 14)
      : '';
  const countBadgeText = totalDescendantCount > 0 ? `+${totalDescendantCount}` : '';

  const pillFontPx = 11.2;
  const maxPillScale = node.isOverviewZone ? 1.72 : 1.32;
  const pillFactor = lodLabelFactor(zoomScale, pillFontPx, maxPillScale, node.isOverviewZone ? 11.0 : 9.8);
  const pillLiftY = (node.isOverviewZone ? 13 : 8) * pillFactor + (pillFactor > 1.35 ? 9 * (pillFactor - 1.35) : 0);

  // Generous width for bold Space Grotesk titles so text never touches the +N badge (>= 8px gap)
  const labelWidth = Math.min(192, Math.max(58, Math.ceil(pillLabel.length * 6.85) + 18));
  const specWidth = primarySpec ? Math.min(104, Math.ceil(primarySpec.length * 5.3) + 12) : 0;
  const countWidth = countBadgeText ? Math.max(25, Math.ceil(countBadgeText.length * 6.2) + 10) : 0;
  const zoomBtnWidth = totalDescendantCount > 0 ? 19 : 0;
  const totalPillWidth =
    10 + labelWidth + (specWidth > 0 ? specWidth + 5 : 0) + countWidth + zoomBtnWidth + 7;
  const pillHeight = 22;

  const showMat = renderPart === 'both' || renderPart === 'mat';
  const showPill = renderPart === 'both' || renderPart === 'pill';
  const showCollapsedChrome = zoomScale >= LOD_SUBTITLE_MIN_SCALE;

  return (
    <g
      data-zone-id={showMat ? entity.id : undefined}
      data-zone-pill-id={showPill ? entity.id : undefined}
      style={{
        cursor: 'pointer',
        // Keep dimmed non-active zones clearly legible during flow playback
        opacity: isDimmed ? 0.6 : 1,
        transition: 'opacity 220ms ease',
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(entity.id);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (totalDescendantCount > 0) {
          onDrillDown(entity.id);
        }
      }}
      onMouseEnter={() => onHoverChange(entity.id)}
      onMouseLeave={() => onHoverChange(null)}
    >
      {showMat && (
        <>
          {/* 3D extruded PCB board front-left & front-right bevel rims */}
          <path
            d={leftRimPath}
            fill={hexToRgba(shadeHexColor(baseColor, -0.35), theme === 'dark' ? 0.48 : 0.32)}
            stroke={hexToRgba(strokeColor, 0.7)}
            strokeWidth={1}
            strokeLinejoin="round"
          />
          <path
            d={rightRimPath}
            fill={hexToRgba(shadeHexColor(baseColor, -0.55), theme === 'dark' ? 0.56 : 0.38)}
            stroke={hexToRgba(strokeColor, 0.7)}
            strokeWidth={1}
            strokeLinejoin="round"
          />

          {/* Translucent Cloudcraft board top surface */}
          <path
            d={topPath}
            fill={hexToRgba(baseColor, fillAlpha)}
            stroke={strokeColor}
            strokeWidth={isFocused || isSelected ? 2.4 : isHovered ? 2 : 1.5}
            strokeLinejoin="round"
            style={{
              filter:
                isFocused || isSelected
                  ? `drop-shadow(0 0 10px ${hexToRgba(baseColor, 0.35)})`
                  : undefined,
              transition: 'fill 200ms ease, stroke-width 200ms ease',
            }}
          />

          {/* Inner PCB silkscreen dashed guide rail */}
          {innerSilkscreenPath && (
            <path
              d={innerSilkscreenPath}
              fill="none"
              stroke={hexToRgba(baseColor, theme === 'dark' ? 0.25 : 0.2)}
              strokeWidth={0.85}
              strokeDasharray="5 4"
              pointerEvents="none"
            />
          )}

          {/* Mutated highlight border */}
          {isMutated && (
            <path
              d={topPath}
              fill="none"
              stroke={mutationColor}
              strokeWidth={2.5}
              strokeLinejoin="round"
              className="iso-mutation-ring"
            />
          )}

          {/* Fallback inside-zone preview if a zone is ever rendered without expanded children */}
          {!hasVisibleChildren && (
            <g transform={`translate(${centerIso.x}, ${centerIso.y})`} pointerEvents="none">
              {showCollapsedChrome && (
                <>
                  <g transform="translate(0, -18)">
                    <IsoHardwareSculpture
                      entity={entity}
                      accentColor={baseColor}
                      theme={theme}
                      scale={0.95}
                      isHighlighted={isHighlighted}
                    />
                  </g>
                  <text
                    x={0}
                    y={8}
                    textAnchor="middle"
                    fill={palette.text}
                    fontSize={11.5}
                    fontWeight={700}
                    fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
                  >
                    {truncateText(rawLabel, 18)}
                  </text>
                  {previewChildren.slice(0, 3).map((ch, idx) => (
                    <text
                      key={ch.id}
                      x={0}
                      y={20 + idx * 10}
                      textAnchor="middle"
                      fill={palette.mutedText}
                      fontSize={8}
                      fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                    >
                      · {truncateText(ch.label, 18)}
                    </text>
                  ))}
                </>
              )}
            </g>
          )}
        </>
      )}

      {/* Crisp top-edge Cloudcraft zone nameplate pill */}
      {showPill && (
        <g
          transform={`translate(${topEdgeMid.x.toFixed(1)}, ${(topEdgeMid.y - pillLiftY).toFixed(1)}) scale(${pillFactor.toFixed(3)}) translate(${(-totalPillWidth * 0.5).toFixed(1)}, ${(-pillHeight * 0.5).toFixed(1)})`}
        >
          <rect
            x={0}
            y={0}
            width={totalPillWidth}
            height={pillHeight}
            rx={pillHeight * 0.5}
            fill={palette.pillBg}
            stroke={strokeColor}
            strokeWidth={isHovered || isSelected || isFocused ? 1.85 : 1.35}
            style={{
              filter: `drop-shadow(0 2px 5px ${palette.shadow})`,
            }}
          />

          {/* Color indicator LED */}
          <circle cx={10} cy={pillHeight * 0.5} r={3.8} fill={baseColor} />

          {/* Zone title */}
          <text
            x={18}
            y={pillHeight * 0.5 + 3.8}
            fill={palette.text}
            fontSize={pillFontPx}
            fontWeight={700}
            fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
          >
            {pillLabel}
          </text>

          {/* Primary hardware spec chip on zone header */}
          {specWidth > 0 && (
            <g transform={`translate(${10 + labelWidth}, 3.5)`}>
              <rect
                x={0}
                y={0}
                width={specWidth}
                height={15}
                rx={7.5}
                fill={
                  theme === 'dark'
                    ? 'rgba(30, 41, 59, 0.9)'
                    : 'rgba(241, 245, 249, 0.95)'
                }
                stroke={hexToRgba(baseColor, 0.35)}
                strokeWidth={0.75}
              />
              <text
                x={specWidth * 0.5}
                y={10.5}
                textAnchor="middle"
                fill={theme === 'dark' ? '#93C5FD' : shadeHexColor(baseColor, -0.4)}
                fontSize={8.5}
                fontWeight={600}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {primarySpec}
              </text>
            </g>
          )}

          {/* +N descendant count badge */}
          {countBadgeText && (
            <g
              transform={`translate(${10 + labelWidth + (specWidth > 0 ? specWidth + 4 : 0)}, 3)`}
            >
              <rect
                x={0}
                y={0}
                width={countWidth}
                height={16}
                rx={8}
                fill={hexToRgba(baseColor, theme === 'dark' ? 0.28 : 0.14)}
              />
              <text
                x={countWidth * 0.5}
                y={11.2}
                textAnchor="middle"
                fill={theme === 'dark' ? '#E2E8F0' : shadeHexColor(baseColor, -0.35)}
                fontSize={9}
                fontWeight={700}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {countBadgeText}
              </text>
            </g>
          )}

          {/* Drill-in zoom button */}
          {totalDescendantCount > 0 && (
            <g
              transform={`translate(${10 + labelWidth + (specWidth > 0 ? specWidth + 4 : 0) + countWidth + 3}, 2.5)`}
              onClick={(e) => {
                e.stopPropagation();
                onDrillDown(entity.id);
              }}
              style={{ cursor: 'zoom-in' }}
            >
              <title>{`Drill inside ${entity.name}`}</title>
              <circle
                cx={8.5}
                cy={8.5}
                r={8.2}
                fill={hexToRgba(baseColor, theme === 'dark' ? 0.28 : 0.14)}
              />
              <g transform="translate(3, 3)">
                <ZoomIn
                  size={11}
                  strokeWidth={2.2}
                  color={theme === 'dark' ? '#F1F5F9' : shadeHexColor(baseColor, -0.3)}
                />
              </g>
            </g>
          )}
        </g>
      )}
    </g>
  );
};
