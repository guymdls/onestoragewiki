import React from 'react';
import type { FlowPathNodeLayout } from '../../layout/flowPathLayout';
import { ENTITY_TYPE_BADGE_STYLES } from '../iso/IsoBlock';
import { IsoHardwareSculpture } from '../iso/IsoHardwareSculpture';
import {
  VERIFIED_MUTATION_COLOR,
  hexToRgba,
  shadeHexColor,
  truncateText,
  wrapLabel,
} from '../iso/isoMath';

export type FlowNodeStepRole = 'active' | 'prev' | 'next' | 'calm';

export interface FlowPathNodeProps {
  node: FlowPathNodeLayout;
  theme: 'light' | 'dark';
  role: FlowNodeStepRole;
  isFocus: boolean;
  isInitiator: boolean;
  isMutated: boolean;
  isOrphan: boolean;
  isSelected: boolean;
  isHovered: boolean;
  /** Current viewport camera scale so titles (>=12px) & breadcrumbs (>=9.8px) counter-scale cleanly at wide step zoom. */
  cameraScale?: number;
  isAnchorTargetOnCanvas: (anchorId: string) => boolean;
  onSelect: (entityId: string) => void;
  onShowInMap: (entityId: string) => void;
  onAnchorClick: (anchorId: string) => void;
  onHoverChange: (entityId: string | null) => void;
}

export const FlowPathNode: React.FC<FlowPathNodeProps> = React.memo(
  ({
    node,
    theme,
    role,
    isFocus,
    isInitiator,
    isMutated,
    isOrphan,
    isSelected,
    isHovered,
    cameraScale = 1,
    isAnchorTargetOnCanvas,
    onSelect,
    onShowInMap,
    onAnchorClick,
    onHoverChange,
  }) => {
    const isDark = theme === 'dark';
    const { entity, rect, typeBadge, ancestorBreadcrumb, physicalAnchors, isLogicalOrVirtual } =
      node;
    const { x, y, width: w, height: h } = rect;
    const accent = entity.zoneColor || '#0284C7';
    const badgeStyle = ENTITY_TYPE_BADGE_STYLES[typeBadge];

    const isActive = role === 'active';
    const isPrev = role === 'prev';
    const isNext = role === 'next';
    const isEmphasized = isActive || isSelected || isHovered;

    const nodeOpacity = isEmphasized
      ? 1
      : isPrev
        ? 0.74
        : isNext
          ? 0.72
          : 0.58;

    const liftY = isActive && isFocus ? -3 : isActive || isHovered ? -1.5 : 0;
    const bevel = isLogicalOrVirtual ? 3.5 : 5;

    const cardBg = isLogicalOrVirtual
      ? isDark
        ? isActive
          ? '#13223A'
          : '#0F1A2E'
        : isActive
          ? '#F8FCFF'
          : '#F4F9FD'
      : isDark
        ? isActive
          ? '#141E30'
          : '#0F172A'
        : '#FFFFFF';

    const cardTintOverlay = isLogicalOrVirtual
      ? hexToRgba(accent, isDark ? (isActive ? 0.16 : 0.09) : isActive ? 0.1 : 0.05)
      : 'transparent';

    const borderColor = isFocus && isActive
      ? '#F59E0B'
      : isSelected
        ? '#2563EB'
        : isOrphan && isActive
          ? '#D97706'
          : isActive
            ? accent
            : isHovered
              ? shadeHexColor(accent, isDark ? 0.2 : -0.1)
              : isPrev
                ? hexToRgba(accent, isDark ? 0.55 : 0.45)
                : isNext
                  ? hexToRgba(accent, isDark ? 0.45 : 0.36)
                  : isDark
                    ? '#334155'
                    : '#CBD5E1';

    const borderWidth = isFocus && isActive
      ? 2.5
      : isSelected
        ? 2.3
        : isActive
          ? 2.0
          : isHovered
            ? 1.7
            : 1.2;

    const borderDash = isPrev
      ? '5 3'
      : isNext
        ? '2.5 3.5'
        : isLogicalOrVirtual && !isActive && !isSelected
          ? '5 3'
          : undefined;

    const bevelBottomFill = isDark
      ? shadeHexColor(accent, -0.62)
      : isLogicalOrVirtual
        ? hexToRgba(accent, 0.24)
        : '#CBD5E1';

    const bevelRightFill = isDark
      ? shadeHexColor(accent, -0.72)
      : isLogicalOrVirtual
        ? hexToRgba(accent, 0.32)
        : '#94A3B8';

    const titleColor = isDark ? '#F1F5F9' : '#0F172A';
    const mutedColor = isDark ? '#94A3B8' : '#475569';
    const subtleDivider = isDark ? 'rgba(71, 85, 105, 0.55)' : 'rgba(203, 213, 225, 0.85)';

    const hasAnchorFooter = physicalAnchors.length > 0;
    const primaryAnchor = physicalAnchors[0] ?? null;
    const extraAnchors = Math.max(0, physicalAnchors.length - 1);

    // Counter-scale typography gracefully at wider multi-lane step zooms so
    // rendered titles stay >= 12px and breadcrumbs >= 9.5px on 1440x900 even on 8-col steps!
    const effectiveScale = Math.max(0.35, cameraScale);
    const titleFontSize = Math.min(27.0, Math.max(17.2, 12.6 / effectiveScale));
    const crumbFontSize = Math.min(20.8, Math.max(12.2, 9.8 / effectiveScale));

    // Top bar geometry
    const topBarH = crumbFontSize > 18 ? 29 : 27;
    const mapBtnW = 40;
    const mapBtnH = 18;
    const mapBtnX = w - mapBtnW - 6;
    const mapBtnY = 4.5;

    const badgeW = typeBadge === 'VIRT' ? 35 : 30;
    const badgeH = 17;
    const badgeX = mapBtnX - badgeW - 4;
    const badgeY = 5;

    // Keep generous margin before type badge + hard SVG clipPath so zero overlap is possible
    const crumbAvailW = Math.max(46, badgeX - 16);
    const crumbMaxChars = Math.max(7, Math.floor(crumbAvailW / (crumbFontSize * 0.62)));
    const safeDomId = entity.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    const crumbClipId = `crumb-clip-${safeDomId}`;
    const titleClipId = `title-clip-${safeDomId}`;
    const crumbText = (() => {
      if (ancestorBreadcrumb.length <= crumbMaxChars) return ancestorBreadcrumb;
      // Prefer keeping the deepest parent segment clear (e.g. "… › Endurance Group")
      const parts = ancestorBreadcrumb.split(' › ');
      if (parts.length >= 2) {
        const tail = parts[parts.length - 1];
        if (tail.length + 5 <= crumbMaxChars) {
          const leadBudget = crumbMaxChars - tail.length - 5;
          const lead = parts[0].slice(0, Math.max(2, leadBudget)).trimEnd();
          return `${lead}… › ${tail}`;
        }
        return truncateText(tail, crumbMaxChars);
      }
      return truncateText(ancestorBreadcrumb, crumbMaxChars);
    })();

    // Main body geometry (sculpture plinth on left + counter-scaled bold title + role chips on right)
    const bodyTop = topBarH + 2;
    const footerH = hasAnchorFooter ? 22 : 0;
    const bodyBottom = h - footerH - 3;
    const bodyMidY = (bodyTop + bodyBottom) * 0.5;

    const compactWell = titleFontSize > 19.5;
    const wellX = 8;
    const wellW = compactWell ? 38 : 42;
    const wellH = Math.min(44, Math.max(36, bodyBottom - bodyTop - 6));
    const wellY = bodyMidY - wellH * 0.5;
    const sculpCx = wellX + wellW * 0.5;
    const sculpCy = wellY + wellH * 0.54;
    const sculpScale = compactWell ? 0.66 : 0.74;

    const textX = wellX + wellW + 8;
    const textAvailW = w - textX - 7;
    const maxTitleChars = Math.max(8, Math.floor(textAvailW / (titleFontSize * 0.55)));
    const titleLines = wrapLabel(entity.shortLabel || entity.name, maxTitleChars, 2);

    // Role chips below title
    const roleChips: Array<{
      label: string;
      bg: string;
      text: string;
      border: string;
    }> = [];
    if (isInitiator && isActive) {
      roleChips.push({
        label: 'START',
        bg: isDark ? 'rgba(14, 165, 233, 0.26)' : '#E0F2FE',
        text: isDark ? '#7DD3FC' : '#0369A1',
        border: isDark ? 'rgba(56, 189, 248, 0.55)' : '#7DD3FC',
      });
    }
    if (isFocus && isActive) {
      roleChips.push({
        label: 'FOCUS',
        bg: isDark ? 'rgba(245, 158, 11, 0.26)' : '#FEF3C7',
        text: isDark ? '#FDE68A' : '#B45309',
        border: isDark ? 'rgba(251, 191, 36, 0.55)' : '#FCD34D',
      });
    }
    if (isMutated && isActive && roleChips.length < 2) {
      roleChips.push({
        label: 'UPDATED',
        bg: isDark ? 'rgba(16, 185, 129, 0.24)' : '#D1FAE5',
        text: isDark ? '#6EE7B7' : '#065F46',
        border: isDark ? 'rgba(52, 211, 153, 0.5)' : '#6EE7B7',
      });
    }
    if (isOrphan && isActive && roleChips.length < 2) {
      roleChips.push({
        label: 'UNLINKED',
        bg: isDark ? 'rgba(245, 158, 11, 0.24)' : '#FEF3C7',
        text: isDark ? '#FCD34D' : '#92400E',
        border: isDark ? 'rgba(245, 158, 11, 0.55)' : '#F59E0B',
      });
    }

    const glowShadow = isFocus && isActive
      ? `drop-shadow(0 0 10px ${hexToRgba('#F59E0B', isDark ? 0.58 : 0.36)})`
      : isActive
        ? `drop-shadow(0 4px 10px ${hexToRgba(accent, isDark ? 0.42 : 0.24)})`
        : isSelected
          ? `drop-shadow(0 3px 8px ${hexToRgba('#2563EB', isDark ? 0.46 : 0.26)})`
          : isHovered
            ? `drop-shadow(0 3px 7px rgba(15, 23, 42, ${isDark ? 0.48 : 0.14}))`
            : undefined;

    const anchorLabelRaw = primaryAnchor
      ? `${primaryAnchor.entity.shortLabel || primaryAnchor.entity.name}${extraAnchors > 0 ? ` +${extraAnchors}` : ''}`
      : '';
    const anchorDisplay = truncateText(
      anchorLabelRaw,
      Math.max(10, Math.floor((w - 108) / 6.1)),
    );
    const anchorOnCanvas = primaryAnchor
      ? isAnchorTargetOnCanvas(primaryAnchor.id)
      : false;

    return (
      <g
        data-flow-node={entity.id}
        data-flow-node-role={role}
        data-flow-focus={isFocus ? 'true' : undefined}
        transform={`translate(${x.toFixed(1)}, ${(y + liftY).toFixed(1)})`}
        opacity={nodeOpacity}
        style={{
          cursor: 'pointer',
          transition: 'opacity 180ms ease, transform 180ms ease',
          filter: glowShadow,
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(entity.id);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onShowInMap(entity.id);
        }}
        onMouseEnter={() => onHoverChange(entity.id)}
        onMouseLeave={() => onHoverChange(null)}
      >
        {/* 2.5D Isometric Extruded Plinth Bevel */}
        <path
          d={`M 8 ${h} L ${w - 4} ${h} L ${w - 4 + bevel} ${h + bevel} L ${8 + bevel} ${h + bevel} Z`}
          fill={bevelBottomFill}
          opacity={isDark ? 0.85 : 0.72}
          pointerEvents="none"
        />
        <path
          d={`M ${w} 8 L ${w + bevel} ${8 + bevel} L ${w + bevel} ${h - 4 + bevel} L ${w} ${h - 4} Z`}
          fill={bevelRightFill}
          opacity={isDark ? 0.82 : 0.68}
          pointerEvents="none"
        />

        {/* Card Base Surface */}
        <rect
          x={0}
          y={0}
          width={w}
          height={h}
          rx={10}
          ry={10}
          fill={cardBg}
          stroke={borderColor}
          strokeWidth={borderWidth}
          strokeDasharray={borderDash}
        />

        {isLogicalOrVirtual && (
          <rect
            x={1}
            y={1}
            width={w - 2}
            height={h - 2}
            rx={9}
            ry={9}
            fill={cardTintOverlay}
            pointerEvents="none"
          />
        )}

        {/* Left Architectural Accent Spine */}
        <rect
          x={1}
          y={8}
          width={3.5}
          height={h - 16}
          rx={1.75}
          fill={isFocus && isActive ? '#F59E0B' : accent}
          opacity={isActive ? 1 : 0.65}
          pointerEvents="none"
        />

        {/* Top Bar Separator */}
        <line
          x1={8}
          y1={topBarH}
          x2={w - 8}
          y2={topBarH}
          stroke={subtleDivider}
          strokeWidth={0.8}
          pointerEvents="none"
        />

        {/* Hard clip regions guarantee breadcrumb never touches badges and title never overflows card or hits role chips */}
        <defs>
          <clipPath id={crumbClipId}>
            <rect x={8} y={0} width={Math.max(36, badgeX - 13)} height={topBarH} />
          </clipPath>
          <clipPath id={titleClipId}>
            <rect
              x={textX - 1}
              y={bodyTop}
              width={textAvailW + 3}
              height={Math.max(24, (roleChips.length > 0 ? bodyBottom - 16 : bodyBottom) - bodyTop)}
            />
          </clipPath>
        </defs>

        {/* Ancestor Location Breadcrumb (counter-scaled -> >=9.8px rendered!) */}
        <g clipPath={`url(#${crumbClipId})`}>
          <text
            data-flow-node-crumb="true"
            x={10}
            y={topBarH * 0.5 + crumbFontSize * 0.34}
            fill={mutedColor}
            fontSize={Number(crumbFontSize.toFixed(2))}
            fontWeight={600}
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            pointerEvents="none"
          >
            {crumbText}
          </text>
        </g>

        {/* HW / MEM / SW / VIRT Type Badge */}
        <g pointerEvents="none" transform={`translate(${badgeX.toFixed(1)}, ${badgeY.toFixed(1)})`}>
          <rect
            x={0}
            y={0}
            width={badgeW}
            height={badgeH}
            rx={badgeH * 0.5}
            fill={isDark ? badgeStyle.darkBg : badgeStyle.lightBg}
            stroke={isDark ? badgeStyle.darkBorder : badgeStyle.lightBorder}
            strokeWidth={0.9}
          />
          <text
            x={badgeW * 0.5}
            y={11.8}
            textAnchor="middle"
            fill={isDark ? badgeStyle.darkText : badgeStyle.lightText}
            fontSize={9.2}
            fontWeight={800}
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
          >
            {typeBadge}
          </text>
        </g>

        {/* Interactive "Show in Map" Corner Button */}
        <g
          data-flow-action="show-in-map"
          data-flow-entity-id={entity.id}
          role="button"
          aria-label={`Show ${entity.name} in Map`}
          transform={`translate(${mapBtnX.toFixed(1)}, ${mapBtnY.toFixed(1)})`}
          style={{ cursor: 'pointer' }}
          onClick={(e) => {
            e.stopPropagation();
            onShowInMap(entity.id);
          }}
        >
          <title>Show {entity.name} in hierarchical 3D Map</title>
          <rect
            x={0}
            y={0}
            width={mapBtnW}
            height={mapBtnH}
            rx={5}
            fill={
              isHovered || isSelected
                ? isDark
                  ? 'rgba(56, 189, 248, 0.24)'
                  : '#E0F2FE'
                : isDark
                  ? 'rgba(30, 41, 59, 0.85)'
                  : '#F1F5F9'
            }
            stroke={
              isHovered || isSelected
                ? isDark
                  ? '#38BDF8'
                  : '#0284C7'
                : isDark
                  ? '#475569'
                  : '#CBD5E1'
            }
            strokeWidth={0.9}
          />
          <text
            x={mapBtnW * 0.5}
            y={12.4}
            textAnchor="middle"
            fill={
              isHovered || isSelected
                ? isDark
                  ? '#BAE6FD'
                  : '#0369A1'
                : isDark
                  ? '#CBD5E1'
                  : '#334155'
            }
            fontSize={9.2}
            fontWeight={700}
            fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
          >
            Map↗
          </text>
        </g>

        {/* Left Isometric Pedestal Well + Real 3D Hardware Sculpture */}
        <g pointerEvents="none">
          <rect
            x={wellX}
            y={wellY}
            width={wellW}
            height={wellH}
            rx={7}
            fill={
              isDark
                ? hexToRgba(accent, isActive ? 0.14 : 0.08)
                : hexToRgba(accent, isActive ? 0.09 : 0.05)
            }
            stroke={hexToRgba(accent, isDark ? 0.34 : 0.24)}
            strokeWidth={0.85}
          />
          <polygon
            points={`${sculpCx},${sculpCy - 10} ${sculpCx + 16},${sculpCy - 1} ${sculpCx},${sculpCy + 8} ${sculpCx - 16},${sculpCy - 1}`}
            fill={hexToRgba(accent, isDark ? 0.18 : 0.11)}
            stroke={hexToRgba(accent, isDark ? 0.35 : 0.22)}
            strokeWidth={0.6}
          />
          <g transform={`translate(${sculpCx.toFixed(1)}, ${(sculpCy + 2.5).toFixed(1)})`}>
            <IsoHardwareSculpture
              entity={entity}
              accentColor={accent}
              theme={theme}
              scale={sculpScale}
              isHighlighted={isActive || isSelected || isHovered}
            />
          </g>
        </g>

        {/* Entity Name (counter-scaled bold -> >=12px rendered at any step zoom!) + Active Role Chips */}
        <g pointerEvents="none">
          <g clipPath={`url(#${titleClipId})`}>
            {(() => {
              const titleZoneH = Math.max(
                24,
                (roleChips.length > 0 ? bodyBottom - 16 : bodyBottom) - bodyTop,
              );
              const lineStep = Math.min(titleFontSize * 1.05, Math.max(16, (titleZoneH - 4) * 0.48));
              const singleY =
                roleChips.length > 0
                  ? bodyTop + Math.min(titleZoneH * 0.68, titleFontSize * 1.15)
                  : titleFontSize > 19.5
                    ? bodyTop + titleZoneH * 0.5 + titleFontSize * 0.34
                    : bodyTop + Math.min(28, titleFontSize * 1.25);
              const multiStartY = bodyTop + Math.min(titleFontSize * 0.94, titleZoneH * 0.42);

              return titleLines.map((line, lIdx) => (
                <text
                  key={lIdx}
                  data-flow-node-title="true"
                  x={textX}
                  y={titleLines.length === 1 ? singleY : multiStartY + lIdx * lineStep}
                  fill={titleColor}
                  fontSize={Number(titleFontSize.toFixed(2))}
                  fontWeight={700}
                  fontFamily="var(--font-display, 'Space Grotesk', system-ui, sans-serif)"
                >
                  {line}
                </text>
              ));
            })()}
          </g>

          {roleChips.length > 0 ? (
            <g transform={`translate(${textX.toFixed(1)}, ${(bodyBottom - 15).toFixed(1)})`}>
              {(() => {
                let cursorX = 0;
                return roleChips.map((chip) => {
                  const chipW = Math.max(38, chip.label.length * 5.6 + 11);
                  const chipX = cursorX;
                  cursorX += chipW + 4;
                  return (
                    <g key={chip.label} transform={`translate(${chipX.toFixed(1)}, 0)`}>
                      <rect
                        x={0}
                        y={0}
                        width={chipW}
                        height={14}
                        rx={4}
                        fill={chip.bg}
                        stroke={chip.border}
                        strokeWidth={0.85}
                      />
                      <text
                        x={chipW * 0.5}
                        y={9.8}
                        textAnchor="middle"
                        fill={chip.text}
                        fontSize={8.2}
                        fontWeight={800}
                        fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                      >
                        {chip.label}
                      </text>
                    </g>
                  );
                });
              })()}
            </g>
          ) : (
            titleLines.length === 1 &&
            titleFontSize <= 19.5 && (
              <text
                x={textX}
                y={bodyTop + 46}
                fill={mutedColor}
                fontSize={10.0}
                fontWeight={500}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                opacity={0.88}
              >
                {truncateText(entity.category.replace(/-/g, ' '), 20)}
              </text>
            )
          )}
        </g>

        {/* Mutated State Pulse Ring Indicator */}
        {isMutated && isActive && (
          <circle
            cx={wellX + wellW - 5}
            cy={wellY + 5}
            r={3.8}
            fill={VERIFIED_MUTATION_COLOR}
            stroke={isDark ? '#0F172A' : '#FFFFFF'}
            strokeWidth={1.2}
            className="iso-mutation-ring"
            pointerEvents="none"
          />
        )}

        {/* Focus Corner Accent Pips */}
        {isFocus && isActive && (
          <g pointerEvents="none">
            {[
              [0, 0],
              [w, 0],
              [w, h],
              [0, h],
            ].map(([cx, cy], ci) => (
              <circle
                key={ci}
                cx={cx}
                cy={cy}
                r={3.4}
                fill="#F59E0B"
                stroke={isDark ? '#0F172A' : '#FFFFFF'}
                strokeWidth={1.3}
              />
            ))}
          </g>
        )}

        {/* Bottom Dotted "realized by -> <physical anchor>" Footer Strip (10.5px mono) */}
        {hasAnchorFooter && primaryAnchor && (
          <g
            data-flow-action="anchor-chip"
            data-flow-anchor-id={primaryAnchor.id}
            style={{ cursor: 'pointer' }}
            onClick={(e) => {
              e.stopPropagation();
              onAnchorClick(primaryAnchor.id);
            }}
          >
            <title>
              Realized by {primaryAnchor.entity.name} ({primaryAnchor.breadcrumb}) —{' '}
              {anchorOnCanvas ? 'click to select' : 'click to view in Map'}
            </title>
            <line
              x1={8}
              y1={h - 23.5}
              x2={w - 8}
              y2={h - 23.5}
              stroke={isDark ? 'rgba(52, 211, 153, 0.38)' : 'rgba(5, 150, 105, 0.38)'}
              strokeWidth={0.95}
              strokeDasharray="2.5 2.5"
            />
            <rect
              x={6}
              y={h - 21}
              width={w - 12}
              height={17.5}
              rx={4.5}
              fill={
                isDark
                  ? 'rgba(16, 185, 129, 0.14)'
                  : 'rgba(16, 185, 129, 0.08)'
              }
            />
            <text
              x={11}
              y={h - 9.0}
              fill={isDark ? '#6EE7B7' : '#047857'}
              fontSize={10.2}
              fontWeight={600}
              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            >
              ⇢ realized by → {anchorDisplay}
            </text>
          </g>
        )}
      </g>
    );
  },
);

FlowPathNode.displayName = 'FlowPathNode';
