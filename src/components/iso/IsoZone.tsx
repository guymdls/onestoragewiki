import React from 'react';
import { ZoomIn } from 'lucide-react';
import type { IsoLayoutNode } from '../../layout/elkIsoLayout';
import { resolveEntityIcon, type CompareRole } from './IsoBlock';
import {
  CANVAS_PALETTE,
  COMPARE_THEME,
  LOD_SUBTITLE_MIN_SCALE,
  VERIFIED_MUTATION_COLOR,
  hexToRgba,
  lodLabelFactor,
  shadeHexColor,
  toIso,
  truncateText,
  wrapLabel,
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
  const { entity, topPath, rect, totalDescendantCount, hasVisibleChildren, centerIso } = node;
  const palette = CANVAS_PALETTE[theme];
  const Icon = resolveEntityIcon(entity.iconType);

  const baseColor = compareRole
    ? COMPARE_THEME[compareRole]
    : entity.zoneColor || '#3B82F6';

  const isHighlighted = isActive || isFocused || isSelected || isHovered || Boolean(compareRole);

  // Translucent pastel / tinted isometric diamond mat
  const fillAlpha =
    theme === 'dark'
      ? isHighlighted
        ? 0.24
        : node.depth === 1
          ? 0.13
          : 0.17
      : isHighlighted
        ? 0.19
        : node.depth === 1
          ? 0.1
          : 0.14;

  const strokeColor =
    isFocused || isSelected
      ? baseColor
      : theme === 'dark'
        ? shadeHexColor(baseColor, isHighlighted ? 0.18 : -0.05)
        : shadeHexColor(baseColor, isHighlighted ? -0.15 : 0);

  const mutationColor = entity.planeTags.includes('mutation-fault')
    ? '#E11D48'
    : VERIFIED_MUTATION_COLOR;

  // Position top-edge title pill cleanly along the upper lip of the isometric diamond
  const topEdgeMid = toIso(rect.x + Math.min(rect.width * 0.32, 74), rect.y, 0);
  const rawLabel = entity.shortLabel || entity.name;
  const pillLabel = truncateText(rawLabel, 22);
  const countBadgeText = totalDescendantCount > 0 ? `+${totalDescendantCount}` : '';

  // Scale pill gently when zoomed out so zone titles stay >= 11px on screen without ballooning
  const pillFontPx = 11.2;
  const pillFactor = lodLabelFactor(zoomScale, pillFontPx, 2.1, 11.2);
  const pillLiftY = 6 * pillFactor + (pillFactor > 1.45 ? 10 * (pillFactor - 1.45) : 0);

  const labelWidth = Math.min(160, Math.max(54, Math.ceil(pillLabel.length * 5.75) + 14));
  const countWidth = countBadgeText ? Math.max(23, Math.ceil(countBadgeText.length * 6.0) + 9) : 0;
  const zoomBtnWidth = totalDescendantCount > 0 ? 19 : 0;
  const totalPillWidth = 10 + labelWidth + countWidth + zoomBtnWidth + 5;
  const pillHeight = 22;

  const showMat = renderPart === 'both' || renderPart === 'mat';
  const showPill = renderPart === 'both' || renderPart === 'pill';

  // LOD for collapsed zone body labels (detailed mode below maxDepth)
  const showCollapsedChrome = zoomScale >= LOD_SUBTITLE_MIN_SCALE;
  const collapsedFontPx = Math.min(22, Math.max(12, Math.ceil(11.5 / Math.max(0.25, zoomScale))));
  const collapsedLines = wrapLabel(rawLabel, collapsedFontPx >= 18 ? 13 : 16, 2);
  const collapsedLineHeight = collapsedFontPx * 1.15;

  return (
    <g
      data-zone-id={showMat ? entity.id : undefined}
      data-zone-pill-id={showPill ? entity.id : undefined}
      style={{
        cursor: 'pointer',
        opacity: isDimmed ? 0.32 : 1,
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
          {/* Translucent diamond mat */}
          <path
            d={topPath}
            fill={hexToRgba(baseColor, fillAlpha)}
            stroke={strokeColor}
            strokeWidth={isFocused || isSelected ? 2.4 : isHovered ? 2 : 1.5}
            strokeDasharray={hasVisibleChildren ? undefined : '5 3'}
            strokeLinejoin="round"
            style={{
              filter:
                isFocused || isSelected
                  ? `drop-shadow(0 0 10px ${hexToRgba(baseColor, 0.35)})`
                  : undefined,
              transition: 'fill 200ms ease, stroke-width 200ms ease',
            }}
          />

          {/* Mutated highlight border when a patch targets this zone or collapsed child */}
          {isMutated && (
            <path
              d={topPath}
              fill="none"
              stroke={mutationColor}
              strokeWidth={2.4}
              strokeLinejoin="round"
              className="iso-mutation-ring"
            />
          )}

          {/* Collapsed zone body summary when children are hidden below maxDepth */}
          {!hasVisibleChildren && (
            <g transform={`translate(${centerIso.x}, ${centerIso.y})`} pointerEvents="none">
              {showCollapsedChrome ? (
                <>
                  <circle
                    cx={0}
                    cy={-8}
                    r={14}
                    fill={hexToRgba(baseColor, theme === 'dark' ? 0.28 : 0.16)}
                    stroke={hexToRgba(baseColor, 0.65)}
                    strokeWidth={1}
                  />
                  <g transform="translate(-8, -16)">
                    <Icon
                      size={16}
                      strokeWidth={2}
                      color={theme === 'dark' ? '#F8FAFC' : shadeHexColor(baseColor, -0.35)}
                    />
                  </g>
                  <text
                    x={0}
                    y={15}
                    textAnchor="middle"
                    fill={palette.text}
                    fontSize={11}
                    fontWeight={600}
                    fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
                  >
                    {truncateText(rawLabel, 18)}
                  </text>
                  <text
                    x={0}
                    y={27}
                    textAnchor="middle"
                    fill={palette.mutedText}
                    fontSize={8.5}
                    fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                  >
                    {truncateText(entity.category, 18)}
                  </text>
                </>
              ) : (
                <text
                  x={0}
                  y={collapsedLines.length === 1 ? 4 : -collapsedLineHeight * 0.18}
                  textAnchor="middle"
                  fill={palette.text}
                  fontSize={collapsedFontPx}
                  fontWeight={700}
                  fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
                >
                  {collapsedLines.map((line, i) => (
                    <tspan key={i} x={0} dy={i === 0 ? 0 : collapsedLineHeight}>
                      {line}
                    </tspan>
                  ))}
                </text>
              )}
            </g>
          )}
        </>
      )}

      {/* Crisp top-edge zone title pill (LOD-scaled for screen legibility) */}
      {showPill && (
        <g
          transform={`translate(${topEdgeMid.x}, ${topEdgeMid.y - pillLiftY}) scale(${pillFactor.toFixed(3)}) translate(${-totalPillWidth * 0.5}, ${-pillHeight * 0.5})`}
        >
          <rect
            x={0}
            y={0}
            width={totalPillWidth}
            height={pillHeight}
            rx={pillHeight * 0.5}
            fill={palette.pillBg}
            stroke={strokeColor}
            strokeWidth={isHovered || isSelected || isFocused ? 1.8 : 1.3}
            style={{
              filter: `drop-shadow(0 2px 5px ${palette.shadow})`,
            }}
          />

          {/* Color dot */}
          <circle cx={10} cy={pillHeight * 0.5} r={3.8} fill={baseColor} />

          {/* Zone title */}
          <text
            x={18}
            y={pillHeight * 0.5 + 3.8}
            fill={palette.text}
            fontSize={pillFontPx}
            fontWeight={600}
            fontFamily="var(--font-display, 'Space Grotesk', sans-serif)"
          >
            {pillLabel}
          </text>

          {/* +N descendant count badge */}
          {countBadgeText && (
            <g transform={`translate(${10 + labelWidth}, 3.5)`}>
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
                y={11}
                textAnchor="middle"
                fill={theme === 'dark' ? '#E2E8F0' : shadeHexColor(baseColor, -0.35)}
                fontSize={9}
                fontWeight={600}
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
              transform={`translate(${10 + labelWidth + countWidth + 3}, 2.5)`}
              onClick={(e) => {
                e.stopPropagation();
                onDrillDown(entity.id);
              }}
              style={{ cursor: 'zoom-in' }}
            >
              <title>{`Drill into ${entity.name}`}</title>
              <circle
                cx={9}
                cy={9}
                r={8.5}
                fill={hexToRgba(baseColor, theme === 'dark' ? 0.25 : 0.12)}
              />
              <g transform="translate(3.5, 3.5)">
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
