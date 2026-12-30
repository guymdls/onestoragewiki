import React from 'react';
import { ZoomIn } from 'lucide-react';
import {
  computeStackFloorLiftY,
  resolveStackBandKind,
  type IsoLayoutNode,
} from '../../layout/elkIsoLayout';
import {
  METRIC_CATEGORY_COLORS,
  formatCompactMetricChip,
  type SpecAuthorityBadge,
} from '../../lib/specBadges';
import type { ArchitecturalLayerKind, Entity, EntityMetricItem } from '../../schema/atlas';
import type { CompareRole, StackPreviewState, StackVisualState } from './IsoBlock';
import { IsoHardwareSculpture } from './IsoHardwareSculpture';
import { resolveZoneCadSprite } from './cadHardwareSprites';
import {
  COMPARE_THEME,
  ISO_COS,
  ISO_SIN,
  LOD_SUBTITLE_MIN_SCALE,
  VERIFIED_MUTATION_COLOR,
  extrudeFrontVRidgePath,
  getCadCounterTransform,
  hexToRgba,
  lodLabelFactor,
  pointsToSvgPath,
  shadeHexColor,
  toIso,
  truncateText,
  wrapLabel,
  type CadViewPresetKind,
} from './isoMath';
import {
  ISO_SHADER_IDS,
  resolvePcbSubstrateMaterial,
  resolveStackBandMaterial,
} from './isoShaders';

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
  stepSequenceNumbers?: number[];
  /** Spec Lens & Directional I/O Trace overlays (driven 100% by specCatalog / traceHighlight). */
  specDotColors?: string[];
  showSpecDots?: boolean;
  /** Source-of-Truth spec badges aggregated for this zone (`getZoneSpecBadges`). */
  specBadges?: SpecAuthorityBadge[];
  onClickSpecBadge?: (badge: SpecAuthorityBadge) => void;
  /** Up to 2 headline KPI metrics displayed on calm folded domain pads. */
  headlineMetrics?: EntityMetricItem[];
  /** Toggle fold/expand in-place on the unified single-page schematic. */
  onToggleExpand?: (zoneId: string) => void;
  lensBadgeNumber?: number | null;
  lensGlowColor?: string | null;
  traceDimmed?: boolean;
  isTraceFocus?: boolean;
  /** Dynamic Stack Configurator visual state (`active` vs `bypassed` in Dim mode). */
  stackState?: StackVisualState;
  stackBypassReason?: string | null;
  /** Live hover preview overlay when hovering an option in the Stack Builder (`add` = green pulse +, `bypass` = amber dashed -). */
  stackPreviewState?: StackPreviewState;
  renderPart?: 'both' | 'mat' | 'pill';
  /** Current camera scale; keeps zone title pills legible >= 11px on screen. */
  zoomScale?: number;
  /** CAD Studio optional controls. */
  explodeFactor?: number;
  showHeatsink?: boolean;
  xrayMode?: boolean;
  showCalloutLabels?: boolean;
  showCadSprites?: boolean;
  showSpecLayers?: boolean;
  livePacketsActive?: boolean;
  cadViewPreset?: CadViewPresetKind;
  onSelect: (entityId: string) => void;
  onDrillDown: (entityId: string) => void;
  onHoverChange: (entityId: string | null) => void;
}

const OUTER_PCB_SLAB_DEPTH = 15;
const INNER_PCB_SLAB_DEPTH = 8.5;

interface NonPhysicalZoneGlassMaterial {
  tag: 'FIRMWARE' | 'VIRTUAL' | 'SOFTWARE' | 'PROTOCOL' | 'LOGICAL' | 'OOB / SEC' | 'SPEC';
  accent: string;
  badgeBg: string;
  badgeText: string;
  topFill: string;
  subZoneTopFill: string;
  leftWallFill: string;
  rightWallFill: string;
  wallStroke: string;
  rimHighlight: string;
  silkscreenStroke: string;
  innerFloorFill: string;
}

/**
 * Domain-agnostic translucent frosted-glass mat resolver for non-physical zones & subzones
 * (Firmware, Software, Virtualization, Protocol, Logical, Compliance/Spec).
 * Ensures ZERO green PCB solder mask, ZERO M3 screws, and ZERO copper laminate stripes ever
 * appear on non-physical containers at any depth.
 */
function resolveNonPhysicalZoneGlass(
  layerKind: ArchitecturalLayerKind | undefined,
  entity: Pick<Entity, 'category' | 'name'>,
  theme: 'light' | 'dark',
): NonPhysicalZoneGlassMaterial | null {
  if (
    layerKind !== 'software-plane' &&
    layerKind !== 'protocol-plane' &&
    layerKind !== 'logical-plane' &&
    layerKind !== 'compliance-plane'
  ) {
    return null;
  }
  const isDark = theme === 'dark';
  const cat = (entity.category || '').trim().toLowerCase().replace(/[\s_]+/g, '-');

  if (layerKind === 'software-plane') {
    if (cat === 'firmware-engine' || cat === 'background-engine' || cat === 'firmware-unit') {
      return isDark
        ? {
            tag: 'FIRMWARE',
            accent: '#22D3EE',
            badgeBg: 'rgba(6, 182, 212, 0.24)',
            badgeText: '#67E8F9',
            topFill: 'rgba(8, 145, 178, 0.18)',
            subZoneTopFill: 'rgba(6, 182, 212, 0.16)',
            leftWallFill: 'rgba(14, 116, 144, 0.36)',
            rightWallFill: 'rgba(21, 94, 117, 0.44)',
            wallStroke: '#22D3EE',
            rimHighlight: 'rgba(165, 243, 252, 0.48)',
            silkscreenStroke: 'rgba(103, 232, 249, 0.30)',
            innerFloorFill: 'rgba(6, 182, 212, 0.08)',
          }
        : {
            tag: 'FIRMWARE',
            accent: '#0891B2',
            badgeBg: '#CFFAFE',
            badgeText: '#155E75',
            topFill: 'rgba(207, 250, 254, 0.84)',
            subZoneTopFill: 'rgba(207, 250, 254, 0.78)',
            leftWallFill: '#67E8F9',
            rightWallFill: '#22D3EE',
            wallStroke: '#0891B2',
            rimHighlight: 'rgba(255, 255, 255, 0.92)',
            silkscreenStroke: 'rgba(8, 145, 178, 0.28)',
            innerFloorFill: 'rgba(6, 182, 212, 0.06)',
          };
    }

    if (
      /^(?:virtualization-|virtual-machine|hypervisor|vmm-|container|gpu-tenancy|gpu-partition|bare-metal-)/.test(
        cat,
      )
    ) {
      return isDark
        ? {
            tag: 'VIRTUAL',
            accent: '#A78BFA',
            badgeBg: 'rgba(167, 139, 250, 0.24)',
            badgeText: '#DDD6FE',
            topFill: 'rgba(139, 92, 246, 0.16)',
            subZoneTopFill: 'rgba(139, 92, 246, 0.15)',
            leftWallFill: 'rgba(109, 40, 217, 0.36)',
            rightWallFill: 'rgba(76, 29, 149, 0.44)',
            wallStroke: '#A78BFA',
            rimHighlight: 'rgba(221, 214, 254, 0.48)',
            silkscreenStroke: 'rgba(196, 181, 253, 0.28)',
            innerFloorFill: 'rgba(139, 92, 246, 0.08)',
          }
        : {
            tag: 'VIRTUAL',
            accent: '#7C3AED',
            badgeBg: '#EDE9FE',
            badgeText: '#5B21B6',
            topFill: 'rgba(237, 233, 254, 0.84)',
            subZoneTopFill: 'rgba(237, 233, 254, 0.80)',
            leftWallFill: '#C4B5FD',
            rightWallFill: '#A78BFA',
            wallStroke: '#7C3AED',
            rimHighlight: 'rgba(255, 255, 255, 0.92)',
            silkscreenStroke: 'rgba(124, 58, 237, 0.28)',
            innerFloorFill: 'rgba(124, 58, 237, 0.06)',
          };
    }

    return isDark
      ? {
          tag: 'SOFTWARE',
          accent: '#38BDF8',
          badgeBg: 'rgba(56, 189, 248, 0.24)',
          badgeText: '#BAE6FD',
          topFill: 'rgba(14, 165, 233, 0.16)',
          subZoneTopFill: 'rgba(14, 165, 233, 0.14)',
          leftWallFill: 'rgba(2, 132, 199, 0.34)',
          rightWallFill: 'rgba(7, 89, 133, 0.42)',
          wallStroke: '#38BDF8',
          rimHighlight: 'rgba(186, 230, 253, 0.50)',
          silkscreenStroke: 'rgba(125, 211, 252, 0.28)',
          innerFloorFill: 'rgba(14, 165, 233, 0.07)',
        }
      : {
          tag: 'SOFTWARE',
          accent: '#0284C7',
          badgeBg: '#E0F2FE',
          badgeText: '#0369A1',
          topFill: 'rgba(224, 242, 254, 0.84)',
          subZoneTopFill: 'rgba(224, 242, 254, 0.78)',
          leftWallFill: '#7DD3FC',
          rightWallFill: '#38BDF8',
          wallStroke: '#0284C7',
          rimHighlight: 'rgba(255, 255, 255, 0.92)',
          silkscreenStroke: 'rgba(2, 132, 199, 0.26)',
          innerFloorFill: 'rgba(14, 165, 233, 0.05)',
        };
  }

  if (layerKind === 'protocol-plane') {
    return isDark
      ? {
          tag: 'PROTOCOL',
          accent: '#60A5FA',
          badgeBg: 'rgba(59, 130, 246, 0.24)',
          badgeText: '#BFDBFE',
          topFill: 'rgba(37, 99, 235, 0.16)',
          subZoneTopFill: 'rgba(37, 99, 235, 0.14)',
          leftWallFill: 'rgba(29, 78, 216, 0.36)',
          rightWallFill: 'rgba(30, 64, 175, 0.44)',
          wallStroke: '#60A5FA',
          rimHighlight: 'rgba(191, 219, 254, 0.48)',
          silkscreenStroke: 'rgba(147, 197, 253, 0.28)',
          innerFloorFill: 'rgba(37, 99, 235, 0.07)',
        }
      : {
          tag: 'PROTOCOL',
          accent: '#2563EB',
          badgeBg: '#DBEAFE',
          badgeText: '#1D4ED8',
          topFill: 'rgba(219, 234, 254, 0.84)',
          subZoneTopFill: 'rgba(219, 234, 254, 0.78)',
          leftWallFill: '#93C5FD',
          rightWallFill: '#60A5FA',
          wallStroke: '#2563EB',
          rimHighlight: 'rgba(255, 255, 255, 0.92)',
          silkscreenStroke: 'rgba(37, 99, 235, 0.26)',
          innerFloorFill: 'rgba(37, 99, 235, 0.05)',
        };
  }

  if (layerKind === 'logical-plane') {
    return isDark
      ? {
          tag: 'LOGICAL',
          accent: '#2DD4BF',
          badgeBg: 'rgba(20, 184, 166, 0.24)',
          badgeText: '#5EEAD4',
          topFill: 'rgba(20, 184, 166, 0.16)',
          subZoneTopFill: 'rgba(20, 184, 166, 0.14)',
          leftWallFill: 'rgba(13, 148, 136, 0.36)',
          rightWallFill: 'rgba(15, 118, 110, 0.44)',
          wallStroke: '#2DD4BF',
          rimHighlight: 'rgba(153, 246, 228, 0.48)',
          silkscreenStroke: 'rgba(94, 234, 212, 0.28)',
          innerFloorFill: 'rgba(20, 184, 166, 0.07)',
        }
      : {
          tag: 'LOGICAL',
          accent: '#0D9488',
          badgeBg: '#CCFBF1',
          badgeText: '#115E59',
          topFill: 'rgba(204, 251, 241, 0.84)',
          subZoneTopFill: 'rgba(204, 251, 241, 0.78)',
          leftWallFill: '#5EEAD4',
          rightWallFill: '#2DD4BF',
          wallStroke: '#0D9488',
          rimHighlight: 'rgba(255, 255, 255, 0.92)',
          silkscreenStroke: 'rgba(13, 148, 136, 0.26)',
          innerFloorFill: 'rgba(13, 148, 136, 0.05)',
        };
  }

  // compliance-plane
  const isOobSec = /security|oob|mgmt|crypto/i.test(`${entity.category} ${entity.name}`);
  if (isOobSec) {
    return isDark
      ? {
          tag: 'OOB / SEC',
          accent: '#FBBF24',
          badgeBg: 'rgba(245, 158, 11, 0.22)',
          badgeText: '#FDE68A',
          topFill: 'rgba(245, 158, 11, 0.15)',
          subZoneTopFill: 'rgba(245, 158, 11, 0.13)',
          leftWallFill: 'rgba(217, 119, 6, 0.36)',
          rightWallFill: 'rgba(180, 83, 9, 0.44)',
          wallStroke: '#FBBF24',
          rimHighlight: 'rgba(253, 230, 138, 0.48)',
          silkscreenStroke: 'rgba(252, 211, 77, 0.28)',
          innerFloorFill: 'rgba(245, 158, 11, 0.06)',
        }
      : {
          tag: 'OOB / SEC',
          accent: '#D97706',
          badgeBg: '#FEF3C7',
          badgeText: '#92400E',
          topFill: 'rgba(254, 243, 199, 0.84)',
          subZoneTopFill: 'rgba(254, 243, 199, 0.78)',
          leftWallFill: '#FCD34D',
          rightWallFill: '#F59E0B',
          wallStroke: '#D97706',
          rimHighlight: 'rgba(255, 255, 255, 0.92)',
          silkscreenStroke: 'rgba(217, 119, 6, 0.26)',
          innerFloorFill: 'rgba(217, 119, 6, 0.05)',
        };
  }

  return isDark
    ? {
        tag: 'SPEC',
        accent: '#818CF8',
        badgeBg: 'rgba(99, 102, 241, 0.24)',
        badgeText: '#C7D2FE',
        topFill: 'rgba(79, 70, 229, 0.16)',
        subZoneTopFill: 'rgba(79, 70, 229, 0.14)',
        leftWallFill: 'rgba(67, 56, 202, 0.36)',
        rightWallFill: 'rgba(55, 48, 163, 0.44)',
        wallStroke: '#818CF8',
        rimHighlight: 'rgba(199, 210, 254, 0.48)',
        silkscreenStroke: 'rgba(165, 180, 252, 0.28)',
        innerFloorFill: 'rgba(79, 70, 229, 0.07)',
      }
    : {
        tag: 'SPEC',
        accent: '#4F46E5',
        badgeBg: '#E0E7FF',
        badgeText: '#3730A3',
        topFill: 'rgba(224, 231, 255, 0.84)',
        subZoneTopFill: 'rgba(224, 231, 255, 0.78)',
        leftWallFill: '#A5B4FC',
        rightWallFill: '#818CF8',
        wallStroke: '#4F46E5',
        rimHighlight: 'rgba(255, 255, 255, 0.92)',
        silkscreenStroke: 'rgba(79, 70, 229, 0.26)',
        innerFloorFill: 'rgba(79, 70, 229, 0.05)',
      };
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
  specDotColors,
  showSpecDots = false,
  specBadges = [],
  onClickSpecBadge,
  headlineMetrics = [],
  onToggleExpand,
  lensBadgeNumber = null,
  lensGlowColor = null,
  traceDimmed = false,
  isTraceFocus = false,
  stackState = 'none',
  stackBypassReason = null,
  stackPreviewState = 'none',
  renderPart = 'both',
  zoomScale = 1,
  explodeFactor = 0,
  xrayMode = false,
  showCalloutLabels = true,
  showCadSprites = true,
  cadViewPreset = 'isometric',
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
  const isDark = theme === 'dark';

  const isStackBand = Boolean(node.isStackBand);
  const isStackedFloor = Boolean(node.isStackedFloor);
  const stackBandKind = isStackBand
    ? (node.stackBandKind ?? resolveStackBandKind(entity).kind)
    : null;
  const bandMat = stackBandKind ? resolveStackBandMaterial(stackBandKind, theme) : null;
  const floorLiftY = isStackedFloor
    ? computeStackFloorLiftY(node.stackFloorLevel, node.stackFloorHeight, explodeFactor, cadViewPreset)
    : 0;

  const baseColor = compareRole
    ? COMPARE_THEME[compareRole]
    : bandMat
      ? bandMat.accent
      : entity.zoneColor || '#0EA5E9';

  const isHighlighted =
    isActive ||
    isFocused ||
    isSelected ||
    isHovered ||
    Boolean(compareRole) ||
    Boolean(lensGlowColor) ||
    isTraceFocus;
  const effectiveLayerKind: ArchitecturalLayerKind | undefined =
    node.layerKind ?? entity.layerKind;
  const nonPhysicalGlass = resolveNonPhysicalZoneGlass(effectiveLayerKind, entity, theme);
  const isNonPhysicalLayer = nonPhysicalGlass !== null;

  const isUnifiedZone = Boolean(node.isUnifiedZone);
  const isUnifiedFoldedPad = isUnifiedZone && Boolean(node.isFolded);
  const isUnifiedExpandable = isUnifiedZone && Boolean(node.isExpandable) && node.depth === 1;
  const isFramelessGroup = Boolean(node.isFramelessDomainGroup) && !isUnifiedFoldedPad;
  const isBlueprintBand = isUnifiedZone && node.sheetBand === 'model-spec';
  const zoneCadSprite =
    isUnifiedFoldedPad &&
    !hasVisibleChildren &&
    !isNonPhysicalLayer &&
    showCadSprites &&
    cadViewPreset === 'isometric'
      ? resolveZoneCadSprite(entity, { effectiveLayerKind })
      : null;
  const renderFoldedCadSprite = Boolean(zoneCadSprite && !xrayMode);
  const pcb = resolvePcbSubstrateMaterial({ ...entity, layerKind: effectiveLayerKind }, theme);
  const isGlassSubstrate =
    isBlueprintBand ||
    isNonPhysicalLayer ||
    (bandMat ? !bandMat.isSolidPcb : false) ||
    pcb.kind === 'virtual-glass' ||
    pcb.kind === 'software-glass';

  const rimStroke = lensGlowColor
    ? lensGlowColor
    : isFocused
      ? '#FBBF24'
      : isSelected || compareRole
        ? baseColor
        : isHovered || isActive
          ? shadeHexColor(baseColor, isDark ? 0.24 : -0.1)
          : bandMat
            ? bandMat.borderStroke
            : nonPhysicalGlass
              ? nonPhysicalGlass.wallStroke
              : pcb.wallStroke;

  const mutationColor = entity.planeTags.includes('mutation-fault')
    ? '#E11D48'
    : VERIFIED_MUTATION_COLOR;

  const slabDepth = bandMat
    ? isStackedFloor
      ? bandMat.isSolidPcb
        ? 15
        : 6.5
      : bandMat.slabDepth
    : isGlassSubstrate
      ? node.depth === 1
        ? 8
        : 6
      : node.depth === 1
        ? OUTER_PCB_SLAB_DEPTH
        : INNER_PCB_SLAB_DEPTH;
  const subZoneExplodeLift =
    !isStackedFloor && node.depth > 1 && explodeFactor > 0 ? explodeFactor * 14 : 0;
  const totalMatTranslateY = isStackedFloor ? floorLiftY : -subZoneExplodeLift;

  const ambientShadowPath = pointsToSvgPath(
    [
      toIso(rect.x + 2, rect.y + 2, -slabDepth - 6),
      toIso(rect.x + rect.width + 2, rect.y + 2, -slabDepth - 6),
      toIso(rect.x + rect.width + 2, rect.y + rect.height + 2, -slabDepth - 6),
      toIso(rect.x + 2, rect.y + rect.height + 2, -slabDepth - 6),
    ],
    true,
  );
  const contactShadowPath = pointsToSvgPath(
    [
      toIso(rect.x, rect.y, -slabDepth - 2),
      toIso(rect.x + rect.width, rect.y, -slabDepth - 2),
      toIso(rect.x + rect.width, rect.y + rect.height, -slabDepth - 2),
      toIso(rect.x, rect.y + rect.height, -slabDepth - 2),
    ],
    true,
  );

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

  const copperLayerPath = pointsToSvgPath(
    [
      toIso(rect.x, rect.y + rect.height, -slabDepth * 0.48),
      toIso(rect.x + rect.width, rect.y + rect.height, -slabDepth * 0.48),
      toIso(rect.x + rect.width, rect.y, -slabDepth * 0.48),
    ],
    false,
  );
  const frontCornerSpinePath = pointsToSvgPath(
    [
      toIso(rect.x + rect.width, rect.y + rect.height, 0),
      toIso(rect.x + rect.width, rect.y + rect.height, -slabDepth),
    ],
    false,
  );
  const topEdgeSpecularPath = extrudeFrontVRidgePath(rect, 0);

  // 4 Brushed Silver Cylindrical M3 Corner Mounting Screw Standoffs (only on solid physical PCB decks!)
  const screwInset = node.depth === 1 ? 13 : 9;
  const showCornerScrews = !isGlassSubstrate && rect.width >= 96 && rect.height >= 76;
  const cornerScrewPts = showCornerScrews
    ? [
        toIso(rect.x + screwInset, rect.y + screwInset, 0),
        toIso(rect.x + rect.width - screwInset, rect.y + screwInset, 0),
        toIso(rect.x + rect.width - screwInset, rect.y + rect.height - screwInset, 0),
        toIso(rect.x + screwInset, rect.y + rect.height - screwInset, 0),
      ]
    : [];

  // Colored West-edge tier stripe + subtle right-side etched watermark for stacked horizontal tier bands
  const bandWestRailPath = bandMat
    ? pointsToSvgPath(
        [
          toIso(rect.x + 2, rect.y + 3, 0.35),
          toIso(rect.x + 9.5, rect.y + 3, 0.35),
          toIso(rect.x + 9.5, rect.y + rect.height - 3, 0.35),
          toIso(rect.x + 2, rect.y + rect.height - 3, 0.35),
        ],
        true,
      )
    : '';
  const bandWatermarkIso = bandMat
    ? toIso(rect.x + rect.width - 68, rect.y + 18, 0.4)
    : null;
  const bandTierOrdinal =
    typeof node.stackBandIndex === 'number'
      ? String(node.stackBandIndex + 1).padStart(2, '0')
      : '';

  const silkInset = node.depth === 1 ? 7 : 5;
  const innerSilkscreenPath =
    hasVisibleChildren && rect.width > 56 && rect.height > 56
      ? pointsToSvgPath(
          [
            toIso(rect.x + silkInset, rect.y + silkInset, 0),
            toIso(rect.x + rect.width - silkInset, rect.y + silkInset, 0),
            toIso(rect.x + rect.width - silkInset, rect.y + rect.height - silkInset, 0),
            toIso(rect.x + silkInset, rect.y + rect.height - silkInset, 0),
          ],
          true,
        )
      : '';

  const goldEdgeFingers =
    node.depth === 1 && !isGlassSubstrate && pcb.hasEdgeGoldFingers && rect.height >= 90 && !xrayMode
      ? [0.22, 0.32, 0.42, 0.52, 0.62, 0.72].map((frac, idx) => {
          const fy = rect.y + rect.height * frac;
          const fh = Math.min(11, rect.height * 0.06);
          return {
            key: idx,
            path: pointsToSvgPath(
              [
                toIso(rect.x + 1, fy, 0.4),
                toIso(rect.x + 11, fy, 0.4),
                toIso(rect.x + 11, fy + fh, 0.4),
                toIso(rect.x + 1, fy + fh, 0.4),
              ],
              true,
            ),
          };
        })
      : [];

  // Architectural floor display title derived 100% from generic bandKind/entity metadata (0 hardcoded IDs)
  const stackedFloorTitle =
    stackBandKind === 'application'
      ? 'APPLICATION'
      : stackBandKind === 'userspace'
        ? 'USER SPACE I/O'
        : stackBandKind === 'virtualization'
          ? 'VIRT & TENANCY'
          : stackBandKind === 'kernel'
            ? 'KERNEL (RING 0)'
            : stackBandKind === 'hardware'
              ? 'PHYSICAL HW'
              : truncateText((entity.shortLabel || entity.name).toUpperCase(), 18);
  const floorHeaderLabel = bandTierOrdinal
    ? `${bandTierOrdinal} · ${stackedFloorTitle}`
    : stackedFloorTitle;
  // Anchor leader dot on the exposed West corner bevel of the floor slab (below/left of all block callout pills!)
  const westDeckEdgeIso = isStackedFloor
    ? toIso(rect.x, rect.y + rect.height, -slabDepth - 6)
    : null;
  const floorHeaderFactor = lodLabelFactor(zoomScale, 11.2, 1.62, 11.6);
  const floorLabelW = Math.max(92, Math.ceil(floorHeaderLabel.length * 6.95) + 12);
  const floorCountBadgeText = totalDescendantCount > 0 ? `+${totalDescendantCount}` : '';
  const floorCountW = floorCountBadgeText
    ? Math.max(24, Math.ceil(floorCountBadgeText.length * 5.8) + 8)
    : 0;
  const floorZoomW = totalDescendantCount > 0 ? 17 : 0;
  const floorCardW = 14 + floorLabelW + floorCountW + floorZoomW + 6;
  const floorCardH = 26;

  // Sleek Floating White `• LABEL` 3D Callout Pill (or full Unified Zone Header with Band Tag + Spec Pills)
  const topEdgeMid = isUnifiedZone
    ? cadViewPreset === 'top-down'
      ? toIso(rect.x + Math.min(rect.width * 0.5, 280), rect.y + 34, 0)
      : toIso(
          rect.x + Math.min(rect.width * 0.16, node.depth === 1 ? 56 : 44),
          rect.y + (node.depth === 1 ? 14 : 10),
          0,
        )
    : isStackBand
      ? toIso(rect.x + Math.min(rect.width * 0.2, 138), rect.y + 10, 0)
      : toIso(rect.x + Math.min(rect.width * 0.24, 56), rect.y, 0);
  const rawLabel = isUnifiedZone
    ? node.depth === 1
      ? entity.name
      : entity.shortLabel || entity.name
    : (entity.shortLabel || entity.name).toUpperCase();
  const pillLabel = isUnifiedZone
    ? rawLabel
    : truncateText(rawLabel, isStackBand ? 20 : 18);
  const countBadgeText = !isUnifiedZone && totalDescendantCount > 0 ? `+${totalDescendantCount}` : '';

  const pillFontPx = isUnifiedZone ? (node.depth === 1 ? 10.6 : 9.4) : 10.0;
  const maxPillScale = isUnifiedZone ? 1.42 : node.isOverviewZone ? 1.45 : isStackBand ? 1.44 : 1.26;
  const pillFactor = lodLabelFactor(
    zoomScale,
    pillFontPx,
    maxPillScale,
    isUnifiedZone ? (node.depth === 1 ? 10.8 : 9.6) : node.isOverviewZone ? 10.4 : isStackBand ? 10.2 : 9.4,
  );
  const pillLiftY =
    isUnifiedZone && cadViewPreset === 'top-down'
      ? 0
      : (isUnifiedZone ? (node.depth === 1 ? 26 : 14) : node.isOverviewZone ? 14 : isStackBand ? 8 : 9) *
          pillFactor +
        (pillFactor > 1.35 ? 6 * (pillFactor - 1.35) : 0) +
        subZoneExplodeLift;

  const nonPhysicalTag = nonPhysicalGlass?.tag ?? '';
  const unifiedBandTagText = isUnifiedZone
    ? nonPhysicalTag === 'FIRMWARE'
      ? 'FIRMWARE'
      : isNonPhysicalLayer
        ? node.bandTag && !/^(?:hw|physical|silicon)$/i.test(node.bandTag.trim())
          ? node.bandTag
          : nonPhysicalTag
        : (node.bandTag ?? '')
    : '';
  const bandBadgeText = isUnifiedZone
    ? unifiedBandTagText
    : bandMat
      ? nonPhysicalTag === 'FIRMWARE'
        ? 'FIRMWARE'
        : bandMat.badge
      : nonPhysicalTag;
  const bandBadgeW = bandBadgeText
    ? Math.max(30, Math.ceil(bandBadgeText.length * 5.3) + 12)
    : 0;
  const pillLeadX = bandBadgeText ? 7 + bandBadgeW + 7 : 18.5;
  const labelWidth = isUnifiedZone
    ? Math.max(64, Math.ceil(pillLabel.length * (node.depth === 1 ? 6.45 : 5.85)) + 10)
    : Math.min(192, Math.max(52, Math.ceil(pillLabel.length * 6.35) + 12));
  const countWidth = countBadgeText
    ? Math.max(23, Math.ceil(countBadgeText.length * 5.8) + 8)
    : 0;
  const zoomBtnWidth = !isUnifiedZone && totalDescendantCount > 0 ? 18 : 0;
  const ioFlagWidth = isFocused ? 54 : 0;
  const visibleZoneSpecBadges =
    isUnifiedZone && node.depth === 1 ? specBadges.slice(0, 2) : [];
  const zoneSpecBadgeLayouts = visibleZoneSpecBadges.map((b) => ({
    badge: b,
    width: Math.max(36, Math.ceil(b.shortTag.length * 5.2) + 12),
  }));
  const zoneSpecBadgesTotalW =
    zoneSpecBadgeLayouts.length > 0
      ? zoneSpecBadgeLayouts.reduce((s, item) => s + item.width + 4, 4)
      : 0;
  const foldBtnWidth = isUnifiedExpandable && !isUnifiedFoldedPad ? 52 : 0;
  const visibleSpecDots = showSpecDots ? (specDotColors ?? []).slice(0, 4) : [];
  const specDotsWidth = visibleSpecDots.length > 0 ? visibleSpecDots.length * 8.0 + 4 : 0;
  const totalPillWidth =
    pillLeadX +
    labelWidth +
    countWidth +
    zoomBtnWidth +
    zoneSpecBadgesTotalW +
    (foldBtnWidth > 0 ? foldBtnWidth + 5 : 0) +
    (ioFlagWidth > 0 ? ioFlagWidth + 5 : 0) +
    specDotsWidth +
    8;
  const pillHeight = isUnifiedZone ? (node.depth === 1 ? 24 : 20) : isStackBand ? 22 : 20.5;

  const isStackBypassed = stackState === 'bypassed';
  const isPreviewAdd = stackPreviewState === 'add';
  const isPreviewBypass = stackPreviewState === 'bypass';
  const hasStackPreview = isPreviewAdd || isPreviewBypass;
  const showMat = renderPart === 'both' || renderPart === 'mat';
  const showPill =
    (renderPart === 'both' || renderPart === 'pill') &&
    (showCalloutLabels || isHighlighted || hasStackPreview);
  const showCollapsedChrome = zoomScale >= LOD_SUBTITLE_MIN_SCALE;
  const matOpacity = isPreviewAdd
    ? 0.88
    : isPreviewBypass
      ? isStackBypassed
        ? 0.34
        : 0.78
      : isStackBypassed
        ? isSelected
          ? 0.48
          : isHovered
            ? 0.42
            : 0.18
        : traceDimmed
          ? 0.24
          : isDimmed
            ? 0.62
            : 1;
  const pillOpacity = hasStackPreview
    ? 1
    : isStackBypassed
      ? isSelected
        ? 0.86
        : isHovered
          ? 0.94
          : 0.24
      : traceDimmed
        ? 0.34
        : isDimmed
          ? 0.62
          : 1;
  const matFilter =
    isStackBypassed && !isPreviewAdd
      ? isHovered || isSelected
        ? 'saturate(0.38)'
        : 'saturate(0.14)'
      : undefined;

  return (
    <g
      data-zone-id={showMat ? entity.id : undefined}
      data-zone-pill-id={showPill ? entity.id : undefined}
      data-frameless-group={isFramelessGroup ? 'true' : undefined}
      data-pcb-kind={
        isFramelessGroup
          ? 'frameless-domain-group'
          : isGlassSubstrate && nonPhysicalGlass
            ? 'non-physical-glass'
            : pcb.kind
      }
      data-layer-kind={effectiveLayerKind}
      data-non-physical={isNonPhysicalLayer ? 'true' : undefined}
      data-glass-substrate={isGlassSubstrate ? 'true' : undefined}
      data-zone-plane-tag={bandBadgeText || undefined}
      data-stack-state={stackState !== 'none' ? stackState : undefined}
      data-stack-preview={hasStackPreview ? stackPreviewState : undefined}
      data-stack-band={bandMat ? bandMat.kind : undefined}
      data-stack-band-index={
        bandMat && typeof node.stackBandIndex === 'number' ? node.stackBandIndex : undefined
      }
      data-stack-floor-level={
        isStackedFloor && typeof node.stackFloorLevel === 'number' ? node.stackFloorLevel : undefined
      }
      data-lens-badge={lensBadgeNumber != null ? lensBadgeNumber : undefined}
      style={{
        cursor: 'pointer',
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(entity.id);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (isUnifiedExpandable && onToggleExpand) {
          onToggleExpand(entity.id);
        } else if (totalDescendantCount > 0) {
          onDrillDown(entity.id);
        }
      }}
      onMouseEnter={() => onHoverChange(entity.id)}
      onMouseLeave={() => onHoverChange(null)}
    >
      {showMat && (
        <g
          transform={
            Math.abs(totalMatTranslateY) > 0.05
              ? `translate(0, ${totalMatTranslateY.toFixed(1)})`
              : undefined
          }
          style={{
            opacity: matOpacity,
            filter: matFilter,
            transition: 'opacity 220ms ease, filter 220ms ease',
          }}
        >
          {isFramelessGroup ? (
            <g data-iso-ui="frameless-domain-group">
              {/* Airy frameless dashed domain boundary so detached Application / User Space / Virt / OS Kernel / Physical HW boards float independently over open grid */}
              <path
                d={topPath}
                fill={
                  isHighlighted
                    ? isDark
                      ? 'rgba(56, 189, 248, 0.04)'
                      : 'rgba(14, 165, 233, 0.03)'
                    : 'none'
                }
                stroke={
                  isFocused
                    ? '#FBBF24'
                    : isSelected || isHovered
                      ? baseColor
                      : isDark
                        ? 'rgba(148, 163, 184, 0.34)'
                        : 'rgba(100, 116, 139, 0.30)'
                }
                strokeWidth={isHighlighted ? 1.8 : 1.15}
                strokeDasharray="10 7"
                strokeLinejoin="round"
              />
            </g>
          ) : renderFoldedCadSprite && zoneCadSprite ? (() => {
            const isoSpanW = (rect.width + rect.height) * ISO_COS;
            const isoSpanH = (rect.width + rect.height) * ISO_SIN;
            const spriteW = isoSpanW * 1.12;
            const spriteH = isoSpanH * 1.38;
            const spriteX = centerIso.x - spriteW * 0.5;
            const spriteY = centerIso.y - 6 - spriteH * 0.5;
            return (
              <g data-iso-ui="folded-cad-hardware-pad">
                {/* Soft architectural studio shadow beneath floating Build123d hardware board */}
                <path
                  d={ambientShadowPath}
                  fill={isDark ? 'rgba(2, 6, 23, 0.36)' : 'rgba(15, 23, 42, 0.08)'}
                  pointerEvents="none"
                />
                {/* Crisp subtle isometric footprint plinth & interactive hit target */}
                <path
                  d={topPath}
                  fill={
                    isDark
                      ? 'rgba(15, 23, 42, 0.26)'
                      : 'rgba(241, 245, 249, 0.52)'
                  }
                  stroke={
                    isHighlighted
                      ? rimStroke
                      : hexToRgba(baseColor, isDark ? 0.34 : 0.26)
                  }
                  strokeWidth={isFocused ? 2.4 : isSelected ? 2.1 : isHovered ? 1.8 : 1.0}
                  strokeDasharray={isHighlighted ? undefined : '5 4'}
                  strokeLinejoin="round"
                  style={{
                    filter: isFocused
                      ? 'drop-shadow(0 0 12px rgba(245, 158, 11, 0.45))'
                      : isSelected
                        ? `drop-shadow(0 0 10px ${hexToRgba(baseColor, 0.38)})`
                        : undefined,
                  }}
                />
                {/* Full unobstructed 3D Build123d CAD hardware sprite */}
                <g
                  style={{
                    transform:
                      isHighlighted && !isStackBypassed
                        ? 'translateY(-4px)'
                        : 'translateY(0px)',
                    transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <image
                    data-cad-sprite={zoneCadSprite.key}
                    href={zoneCadSprite.href}
                    x={Number(spriteX.toFixed(1))}
                    y={Number(spriteY.toFixed(1))}
                    width={Number(spriteW.toFixed(1))}
                    height={Number(spriteH.toFixed(1))}
                    preserveAspectRatio="xMidYMid meet"
                    style={{
                      filter: isFocused
                        ? 'drop-shadow(0 8px 16px rgba(245, 158, 11, 0.42))'
                        : isSelected || isHovered
                          ? `drop-shadow(0 8px 14px ${hexToRgba(baseColor, 0.34)})`
                          : undefined,
                    }}
                  />
                </g>
              </g>
            );
          })() : (
            <>
              {/* Soft architectural studio shadows under 3D PCB slab (omitted on translucent upper glass decks) */}
              {(!isStackedFloor || !isGlassSubstrate) && (
                <>
                  <path
                    d={ambientShadowPath}
                    fill={isDark ? 'rgba(2, 6, 23, 0.45)' : 'rgba(15, 23, 42, 0.1)'}
                    opacity={xrayMode ? 0.14 : 1}
                    pointerEvents="none"
                  />
                  <path
                    d={contactShadowPath}
                    fill={isDark ? 'rgba(2, 6, 23, 0.62)' : 'rgba(15, 23, 42, 0.15)'}
                    opacity={xrayMode ? 0.16 : 1}
                    pointerEvents="none"
                  />
                </>
              )}

              {/* Thick 3D Extruded PCB / Frosted Band Left & Right Side-Wall Skirts */}
              <path
                d={leftRimPath}
                fill={
                  bandMat
                    ? bandMat.leftWallFill
                    : nonPhysicalGlass
                      ? nonPhysicalGlass.leftWallFill
                      : pcb.leftWallFill
                }
                fillOpacity={xrayMode ? 0.25 : isGlassSubstrate && !bandMat ? 0.82 : 1}
                stroke={
                  xrayMode
                    ? '#0284C7'
                    : bandMat
                      ? bandMat.borderStroke
                      : nonPhysicalGlass
                        ? nonPhysicalGlass.wallStroke
                        : pcb.wallStroke
                }
                strokeWidth={1.05}
                strokeDasharray={isGlassSubstrate && !xrayMode ? '5 3' : undefined}
                strokeLinejoin="round"
              />
              <path
                d={rightRimPath}
                fill={
                  bandMat
                    ? bandMat.rightWallFill
                    : nonPhysicalGlass
                      ? nonPhysicalGlass.rightWallFill
                      : pcb.rightWallFill
                }
                fillOpacity={xrayMode ? 0.25 : isGlassSubstrate && !bandMat ? 0.82 : 1}
                stroke={
                  xrayMode
                    ? '#0284C7'
                    : bandMat
                      ? bandMat.borderStroke
                      : nonPhysicalGlass
                        ? nonPhysicalGlass.wallStroke
                        : pcb.wallStroke
                }
                strokeWidth={1.05}
                strokeDasharray={isGlassSubstrate && !xrayMode ? '5 3' : undefined}
                strokeLinejoin="round"
              />

              {/* Internal multi-layer copper power/ground plane stripe along solid physical PCB edge */}
              {!xrayMode && !isGlassSubstrate && (
                <path
                  d={copperLayerPath}
                  fill="none"
                  stroke={pcb.copperPlaneColor}
                  strokeWidth={0.95}
                  opacity={0.76}
                  pointerEvents="none"
                />
              )}
              <path
                d={frontCornerSpinePath}
                fill="none"
                stroke={isDark ? 'rgba(255, 255, 255, 0.32)' : 'rgba(255, 255, 255, 0.8)'}
                strokeWidth={1}
                pointerEvents="none"
              />

              {/* Theme-Aware Multi-Layer PCB / Translucent Tier Band Top Surface */}
              <path
                d={topPath}
                fill={
                  xrayMode
                    ? isDark
                      ? 'rgba(15, 23, 42, 0.22)'
                      : 'rgba(224, 242, 254, 0.38)'
                    : bandMat
                      ? bandMat.topFill
                      : nonPhysicalGlass
                        ? node.depth > 1
                          ? nonPhysicalGlass.subZoneTopFill
                          : nonPhysicalGlass.topFill
                        : node.depth > 1
                          ? pcb.subZoneTopFill
                          : pcb.topFill
                }
                fillOpacity={
                  (isStackedFloor || isNonPhysicalLayer) && isGlassSubstrate && !xrayMode
                    ? isDark
                      ? 0.85
                      : 0.9
                    : 1
                }
                stroke={xrayMode ? '#0284C7' : rimStroke}
                strokeWidth={
                  isFocused
                    ? 2.5
                    : isSelected
                      ? 2.2
                      : isHovered
                        ? 1.9
                        : bandMat || isGlassSubstrate
                          ? 1.5
                          : 1.25
                }
                strokeDasharray={
                  xrayMode
                    ? '5 3.5'
                    : bandMat
                      ? bandMat.borderDashArray
                      : isGlassSubstrate
                        ? '6 3.5'
                        : undefined
                }
                strokeLinejoin="round"
                style={{
                  filter: isFocused
                    ? 'drop-shadow(0 0 12px rgba(245, 158, 11, 0.45))'
                    : isSelected
                      ? `drop-shadow(0 0 10px ${hexToRgba(baseColor, 0.35)})`
                      : undefined,
                }}
              />

              {!xrayMode && (
                <path
                  d={topPath}
                  fill={`url(#${isGlassSubstrate ? ISO_SHADER_IDS.glassSpecularSheen : ISO_SHADER_IDS.zoneBoardSheen})`}
                  pointerEvents="none"
                />
              )}

              {/* Crisp 1px top-edge specular V-ridge highlight */}
              <path
                d={topEdgeSpecularPath}
                fill="none"
                stroke={
                  isFocused
                    ? '#FEF08A'
                    : bandMat
                      ? bandMat.rimHighlight
                      : nonPhysicalGlass
                        ? nonPhysicalGlass.rimHighlight
                        : pcb.rimHighlight
                }
                strokeWidth={1.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                pointerEvents="none"
              />

              {/* Colored West-Edge Architectural Tier Rail Stripe & Etched Tier Watermark for Stack Bands */}
              {bandMat && !xrayMode && (
                <>
                  <path
                    d={bandWestRailPath}
                    fill={bandMat.railStripeFill}
                    opacity={isDark ? 0.78 : 0.85}
                    pointerEvents="none"
                  />
                  {bandWatermarkIso && (
                    <g
                      transform={`translate(${bandWatermarkIso.x.toFixed(1)}, ${bandWatermarkIso.y.toFixed(1)}) matrix(0.866, 0.5, -0.866, 0.5, 0, 0)`}
                      pointerEvents="none"
                    >
                      <text
                        x={0}
                        y={0}
                        textAnchor="end"
                        fill={bandMat.accent}
                        fontSize={9.5}
                        fontWeight={800}
                        letterSpacing="0.09em"
                        opacity={isDark ? 0.72 : 0.68}
                        fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                      >
                        {`${bandTierOrdinal} · ${bandMat.subBadge}`}
                      </text>
                    </g>
                  )}
                </>
              )}

              {/* 24K Gold edge-connector fingers on ingress edge of Storage PCBs */}
              {goldEdgeFingers.map((finger) => (
                <path
                  key={finger.key}
                  d={finger.path}
                  fill={`url(#${ISO_SHADER_IDS.goldTop}) #FBBF24`}
                  stroke="#B45309"
                  strokeWidth={0.35}
                  pointerEvents="none"
                />
              ))}

              {/* Subtle PCB / Band silkscreen perimeter guide */}
              {innerSilkscreenPath && (
                <path
                  d={innerSilkscreenPath}
                  fill={
                    bandMat
                      ? bandMat.innerFloorFill
                      : nonPhysicalGlass
                        ? nonPhysicalGlass.innerFloorFill
                        : 'none'
                  }
                  stroke={
                    xrayMode
                      ? 'rgba(2, 132, 199, 0.4)'
                      : bandMat
                        ? bandMat.silkscreenStroke
                        : nonPhysicalGlass
                          ? nonPhysicalGlass.silkscreenStroke
                          : pcb.silkscreenStroke
                  }
                  strokeWidth={0.8}
                  strokeDasharray={
                    (bandMat && !bandMat.isSolidPcb) || isGlassSubstrate ? '4 3' : undefined
                  }
                  pointerEvents="none"
                />
              )}

              {/* 4 Brushed Silver Cylindrical M3 Corner Mounting Screw Standoffs */}
              {cornerScrewPts.map((pt, idx) => {
                const rScale = node.depth === 1 ? 1 : 0.76;
                return (
                  <g
                    key={idx}
                    transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) scale(${rScale})`}
                    pointerEvents="none"
                  >
                    <ellipse
                      cx={0}
                      cy={0.4}
                      rx={5.5}
                      ry={3.2}
                      fill={isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(255, 255, 255, 0.65)'}
                      stroke={isDark ? 'rgba(203, 213, 225, 0.45)' : '#94A3B8'}
                      strokeWidth={0.65}
                    />
                    <ellipse cx={0} cy={0.3} rx={4.2} ry={2.45} fill={pcb.screwCollarFill} />
                    <ellipse
                      cx={0}
                      cy={-0.7}
                      rx={4.0}
                      ry={2.3}
                      fill={`url(#${ISO_SHADER_IDS.m3ScrewTop}) #CBD5E1`}
                      stroke={isDark ? '#CBD5E1' : '#94A3B8'}
                      strokeWidth={0.55}
                    />
                    <ellipse cx={0} cy={-0.7} rx={1.4} ry={0.82} fill="#475569" />
                  </g>
                );
              })}
            </>
          )}

          {isMutated && (
            <path
              d={topPath}
              fill="none"
              stroke={mutationColor}
              strokeWidth={2.6}
              strokeLinejoin="round"
              className="iso-mutation-ring"
            />
          )}

          {/* Vivid Spec Lens Glow Perimeter Outline */}
          {lensGlowColor && (
            <path
              d={topPath}
              fill="none"
              stroke={lensGlowColor}
              strokeWidth={2.6}
              strokeLinejoin="round"
              pointerEvents="none"
              style={{
                filter: `drop-shadow(0 0 8px ${hexToRgba(lensGlowColor, 0.72)})`,
              }}
            />
          )}

          {/* Crisp I/O Trace Focus Perimeter Outline */}
          {!lensGlowColor && isTraceFocus && (
            <path
              d={topPath}
              fill="none"
              stroke={isDark ? '#F8FAFC' : '#0F172A'}
              strokeWidth={2.5}
              strokeLinejoin="round"
              pointerEvents="none"
            />
          )}

          {!hasVisibleChildren && !isUnifiedFoldedPad && (
            <g transform={`translate(${centerIso.x}, ${centerIso.y})`} pointerEvents="none">
              {showCollapsedChrome && (
                <>
                  <g transform="translate(0, -14)">
                    <IsoHardwareSculpture
                      entity={entity}
                      accentColor={baseColor}
                      theme={theme}
                      scale={1.06}
                      isHighlighted={isHighlighted}
                    />
                  </g>
                  {previewChildren.slice(0, 2).map((ch, idx) => (
                    <text
                      key={ch.id}
                      x={0}
                      y={16 + idx * 9.5}
                      textAnchor="middle"
                      fill={isDark ? '#CBD5E1' : '#334155'}
                      fontSize={7.8}
                      fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                    >
                      · {truncateText(ch.label, 18)}
                    </text>
                  ))}
                </>
              )}
            </g>
          )}
        </g>
      )}

      {/* Soft dashed perimeter silhouette hint on bypassed zones/floors */}
      {showMat && isStackBypassed && !hasStackPreview && (
        <path
          data-iso-ui="bypassed-perimeter"
          d={topPath}
          transform={
            Math.abs(totalMatTranslateY) > 0.05
              ? `translate(0, ${totalMatTranslateY.toFixed(1)})`
              : undefined
          }
          fill="none"
          stroke={isHovered || isSelected ? '#F59E0B' : isDark ? '#94A3B8' : '#64748B'}
          strokeWidth={isHovered || isSelected ? 1.9 : 1.3}
          strokeDasharray="5 3.5"
          strokeLinejoin="round"
          opacity={isHovered || isSelected ? 0.9 : 0.36}
          pointerEvents="none"
        />
      )}

      {/* Live Stack Builder hover preview overlay on zones/floors */}
      {showMat && isPreviewAdd && (
        <g
          data-iso-ui="stack-preview-outline"
          data-stack-preview-kind="add"
          transform={
            Math.abs(totalMatTranslateY) > 0.05
              ? `translate(0, ${totalMatTranslateY.toFixed(1)})`
              : undefined
          }
          pointerEvents="none"
        >
          <path
            d={topPath}
            fill={isDark ? 'rgba(52, 211, 153, 0.08)' : 'rgba(16, 185, 129, 0.07)'}
            stroke={isDark ? '#34D399' : '#10B981'}
            strokeWidth={5.4}
            strokeLinejoin="round"
            opacity={0.26}
            className="iso-preview-add-pulse"
          />
          <path
            d={topPath}
            fill="none"
            stroke={isDark ? '#34D399' : '#059669'}
            strokeWidth={2.5}
            strokeLinejoin="round"
            className="iso-preview-add-pulse"
            style={{
              filter: `drop-shadow(0 0 8px ${hexToRgba(isDark ? '#34D399' : '#10B981', 0.62)})`,
            }}
          />
        </g>
      )}
      {showMat && isPreviewBypass && (
        <path
          data-iso-ui="stack-preview-outline"
          data-stack-preview-kind="bypass"
          d={topPath}
          transform={
            Math.abs(totalMatTranslateY) > 0.05
              ? `translate(0, ${totalMatTranslateY.toFixed(1)})`
              : undefined
          }
          fill={isDark ? 'rgba(251, 191, 36, 0.07)' : 'rgba(245, 158, 11, 0.06)'}
          stroke={isDark ? '#FBBF24' : '#D97706'}
          strokeWidth={2.35}
          strokeDasharray="6 3.5"
          strokeLinejoin="round"
          opacity={0.95}
          pointerEvents="none"
        />
      )}

      {/* Calm Folded Architectural Domain Pad Card (Unified Fold-by-Default Overview) */}
      {showPill && isUnifiedFoldedPad ? (() => {
        const compactBandTag =
          effectiveLayerKind === 'physical-interconnect'
            ? 'INTERCONNECT'
            : effectiveLayerKind === 'physical-chassis'
              ? 'PHYSICAL'
              : nonPhysicalGlass
                ? nonPhysicalGlass.tag
                : 'MODEL';
        const titleLines = wrapLabel(entity.name, 28, 2);
        const primarySpec = specBadges[0] ?? null;
        const kpiItems = headlineMetrics.slice(0, 2).map((metric) => ({
          metric,
          label: formatCompactMetricChip(metric),
          color: METRIC_CATEGORY_COLORS[metric.category] ?? baseColor,
        }));

        const bandTagW = Math.max(46, Math.ceil(compactBandTag.length * 5.3) + 12);
        const expandPillW = 64;
        const maxTitlePx = Math.max(...titleLines.map((l) => Math.ceil(l.length * 6.5) + 4), 130);
        const primarySpecW = primarySpec
          ? Math.max(44, Math.ceil(primarySpec.shortTag.length * 5.2) + 14)
          : 0;
        const kpiLayouts = kpiItems.map((k) => ({
          ...k,
          w: Math.max(48, Math.ceil(k.label.length * 4.9) + 16),
        }));
        const metaRowW =
          (primarySpecW > 0 ? primarySpecW + 5 : 0) +
          kpiLayouts.reduce((s, k) => s + k.w + 4, 0);
        const cardW = Math.max(216, Math.min(286, Math.max(bandTagW + expandPillW + 24, maxTitlePx + 24, metaRowW + 20)));
        const titleBlockH = titleLines.length * 14.5;
        const hasMetaRow = primarySpec !== null || kpiLayouts.length > 0;
        const cardH = 30 + titleBlockH + (hasMetaRow ? 24 : 8);
        const cardFactor = lodLabelFactor(zoomScale, 10.6, 1.36, 10.2);
        const sePt = renderFoldedCadSprite
          ? toIso(rect.x + rect.width, rect.y + rect.height, 0)
          : null;
        const leaderStart = renderFoldedCadSprite
          ? toIso(rect.x + rect.width * 0.78, rect.y + rect.height, 0)
          : null;
        const cardRightX = sePt ? sePt.x - 10 : 0;
        const cardTopY = sePt ? sePt.y + 8 : 0;
        const leaderAttachX = cardRightX - Math.min(cardW * cardFactor * 0.24, 54);
        const cardTransform = renderFoldedCadSprite
          ? `${getCadCounterTransform(cardRightX, cardTopY, cadViewPreset)} scale(${cardFactor.toFixed(3)}) translate(${(-cardW).toFixed(1)}, 0)`
          : `${getCadCounterTransform(centerIso.x, centerIso.y - 6, cadViewPreset)} scale(${cardFactor.toFixed(3)}) translate(${(-cardW * 0.5).toFixed(1)}, ${(-cardH * 0.5).toFixed(1)})`;
        const leaderStrokeColor = lensGlowColor
          ? lensGlowColor
          : isFocused
            ? '#FBBF24'
            : isSelected || isHovered
              ? baseColor
              : isDark
                ? '#64748B'
                : '#94A3B8';

        return (
          <g style={{ opacity: pillOpacity, transition: 'opacity 220ms ease' }}>
            {/* Subtle diagonal CAD callout leader tying the unobstructed hardware board to its SW info card */}
            {renderFoldedCadSprite && leaderStart && (
              <g data-iso-ui="folded-cad-leader" pointerEvents="none">
                <line
                  x1={Number(leaderStart.x.toFixed(1))}
                  y1={Number(leaderStart.y.toFixed(1))}
                  x2={Number(leaderAttachX.toFixed(1))}
                  y2={Number(cardTopY.toFixed(1))}
                  stroke={leaderStrokeColor}
                  strokeWidth={isHighlighted ? 1.6 : 1.15}
                  strokeLinecap="round"
                  opacity={isHighlighted ? 0.95 : 0.78}
                />
                <circle
                  cx={Number(leaderStart.x.toFixed(1))}
                  cy={Number(leaderStart.y.toFixed(1))}
                  r={2.7}
                  fill={lensGlowColor ?? baseColor}
                  stroke={isDark ? '#0F172A' : '#FFFFFF'}
                  strokeWidth={1.1}
                />
              </g>
            )}
            <g
              data-iso-ui="folded-domain-card"
              data-folded-zone-id={entity.id}
              data-folded-cad-callout={renderFoldedCadSprite ? 'true' : undefined}
              transform={cardTransform}
            >
            {lensBadgeNumber != null && lensGlowColor && (
              <g transform="translate(-22, 6)" pointerEvents="none">
                <rect
                  x={0}
                  y={0}
                  width={18}
                  height={18}
                  rx={4.5}
                  fill={lensGlowColor}
                  stroke="#FFFFFF"
                  strokeWidth={1.3}
                />
                <text
                  x={9}
                  y={12.6}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={10.2}
                  fontWeight={800}
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  {lensBadgeNumber}
                </text>
              </g>
            )}

            <rect
              x={0}
              y={0}
              width={cardW}
              height={cardH}
              rx={11}
              fill={isDark ? 'rgba(15, 23, 42, 0.96)' : 'rgba(255, 255, 255, 0.98)'}
              stroke={
                lensGlowColor
                  ? lensGlowColor
                  : isFocused
                    ? '#FBBF24'
                    : isSelected || isHovered
                      ? baseColor
                      : isBlueprintBand
                        ? hexToRgba(baseColor, isDark ? 0.55 : 0.45)
                        : isDark
                          ? '#334155'
                          : '#CBD5E1'
              }
              strokeWidth={lensGlowColor || isFocused || isSelected || isHovered ? 2.0 : 1.25}
              strokeDasharray={isBlueprintBand && !isSelected && !isHovered ? '5 3' : undefined}
              style={{
                filter: isDark
                  ? 'drop-shadow(0 6px 16px rgba(2, 6, 23, 0.6))'
                  : 'drop-shadow(0 5px 14px rgba(15, 23, 42, 0.14))',
              }}
            />

            {/* Top colored accent bar */}
            <rect
              x={10}
              y={0}
              width={cardW - 20}
              height={3}
              rx={1.5}
              fill={lensGlowColor ?? baseColor}
              opacity={0.9}
            />

            {/* Header Row: Band Tag + Clean Expand ▾ button */}
            <g transform="translate(10, 9)">
              <rect
                x={0}
                y={0}
                width={bandTagW}
                height={15}
                rx={7.5}
                fill={
                  isBlueprintBand
                    ? isDark
                      ? 'rgba(56, 189, 248, 0.2)'
                      : '#E0F2FE'
                    : isDark
                      ? 'rgba(16, 185, 129, 0.22)'
                      : '#ECFDF5'
                }
                stroke={hexToRgba(baseColor, isDark ? 0.52 : 0.4)}
                strokeWidth={0.75}
              />
              <text
                x={bandTagW * 0.5}
                y={10.4}
                textAnchor="middle"
                fill={
                  isBlueprintBand
                    ? isDark
                      ? '#7DD3FC'
                      : '#0369A1'
                    : isDark
                      ? '#6EE7B7'
                      : '#047857'
                }
                fontSize={7.2}
                fontWeight={800}
                letterSpacing="0.05em"
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {compactBandTag}
              </text>

              {isUnifiedExpandable && onToggleExpand && (
                <g
                  data-zone-expand-btn={entity.id}
                  transform={`translate(${(cardW - 20 - expandPillW).toFixed(1)}, -0.5)`}
                  style={{ cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleExpand(entity.id);
                  }}
                >
                  <title>{`Expand ${entity.name} in-place`}</title>
                  <rect
                    x={0}
                    y={0}
                    width={expandPillW}
                    height={16.5}
                    rx={8.25}
                    fill={hexToRgba('#0284C7', isDark ? 0.28 : 0.12)}
                    stroke={hexToRgba('#0284C7', isDark ? 0.65 : 0.45)}
                    strokeWidth={0.85}
                  />
                  <text
                    x={expandPillW * 0.5}
                    y={11.2}
                    textAnchor="middle"
                    fill={isDark ? '#7DD3FC' : '#0369A1'}
                    fontSize={8.0}
                    fontWeight={800}
                    fontFamily="var(--font-sans, Inter, system-ui, sans-serif)"
                  >
                    Expand ▾
                  </text>
                </g>
              )}
            </g>

            {/* Full Untruncated Domain Title (1-2 clean lines) */}
            <g transform="translate(11, 38)">
              {titleLines.map((line, lineIdx) => (
                <text
                  key={lineIdx}
                  x={0}
                  y={lineIdx * 14.5}
                  fill={isDark ? '#F8FAFC' : '#0F172A'}
                  fontSize={11.0}
                  fontWeight={750}
                  fontFamily="var(--font-display, 'Space Grotesk', system-ui, sans-serif)"
                >
                  {line}
                </text>
              ))}
            </g>

            {/* Bottom Row: 1 Primary Source-of-Truth Spec Pill + 1-2 Headline KPI Chips */}
            {hasMetaRow && (() => {
              let mx = 10;
              const my = 30 + titleBlockH + 2;
              return (
                <g transform={`translate(0, ${my.toFixed(1)})`}>
                  {primarySpec && (() => {
                    const sx = mx;
                    mx += primarySpecW + 5;
                    return (
                      <g
                        data-zone-spec-badge={primarySpec.shortTag}
                        transform={`translate(${sx.toFixed(1)}, 0)`}
                        style={{ cursor: onClickSpecBadge ? 'pointer' : 'default' }}
                        onClick={(e) => {
                          if (!onClickSpecBadge) return;
                          e.stopPropagation();
                          onClickSpecBadge(primarySpec);
                        }}
                      >
                        <title>{`${primarySpec.specName}${primarySpec.sectionRef ? ` · ${primarySpec.sectionRef}` : ''} — click to highlight governed blocks`}</title>
                        <rect
                          x={0}
                          y={0}
                          width={primarySpecW}
                          height={15}
                          rx={7.5}
                          fill={hexToRgba(primarySpec.color, isDark ? 0.26 : 0.12)}
                          stroke={hexToRgba(primarySpec.color, isDark ? 0.62 : 0.44)}
                          strokeWidth={0.8}
                        />
                        <text
                          x={primarySpecW * 0.5}
                          y={10.3}
                          textAnchor="middle"
                          fill={isDark ? '#F8FAFC' : primarySpec.color}
                          fontSize={7.5}
                          fontWeight={800}
                          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                        >
                          {primarySpec.shortTag}
                        </text>
                      </g>
                    );
                  })()}
                  {kpiLayouts.map((kpi) => {
                    if (mx + kpi.w > cardW - 6) return null;
                    const kx = mx;
                    mx += kpi.w + 4;
                    return (
                      <g
                        key={`${kpi.metric.label}-${kpi.label}`}
                        data-zone-kpi-chip={kpi.label}
                        transform={`translate(${kx.toFixed(1)}, 0)`}
                        pointerEvents="none"
                      >
                        <rect
                          x={0}
                          y={0}
                          width={kpi.w}
                          height={15}
                          rx={4.5}
                          fill={isDark ? 'rgba(30, 41, 59, 0.92)' : '#F8FAFC'}
                          stroke={hexToRgba(kpi.color, isDark ? 0.5 : 0.36)}
                          strokeWidth={0.75}
                        />
                        <circle cx={5.5} cy={7.5} r={2.2} fill={kpi.color} />
                        <text
                          x={10}
                          y={10.4}
                          fill={isDark ? '#E2E8F0' : '#0F172A'}
                          fontSize={7.3}
                          fontWeight={700}
                          fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                        >
                          {kpi.label}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })()}
            </g>
          </g>
        );
      })() : showPill && isStackedFloor && westDeckEdgeIso && bandMat ? (
        <g
          data-iso-ui="stack-floor-header"
          style={{
            opacity: pillOpacity,
            transition: 'opacity 220ms ease',
          }}
        >
          {/* Colored 45-deg chamfered CAD leader + anchor dot below West tip bevel so card & leader clear ALL block pills */}
          <path
            d={`M ${(westDeckEdgeIso.x - 62).toFixed(1)} ${(westDeckEdgeIso.y + floorLiftY + 24).toFixed(1)} L ${(westDeckEdgeIso.x - 24).toFixed(1)} ${(westDeckEdgeIso.y + floorLiftY + 24).toFixed(1)} L ${westDeckEdgeIso.x.toFixed(1)} ${(westDeckEdgeIso.y + floorLiftY).toFixed(1)}`}
            fill="none"
            stroke={bandMat.accent}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />
          <circle
            cx={westDeckEdgeIso.x}
            cy={westDeckEdgeIso.y + floorLiftY}
            r={3.4}
            fill={bandMat.accent}
            stroke={isDark ? '#0F172A' : '#FFFFFF'}
            strokeWidth={1.3}
            pointerEvents="none"
          />
          <g
            transform={`${getCadCounterTransform(westDeckEdgeIso.x - 62, westDeckEdgeIso.y + floorLiftY + 24, cadViewPreset)} scale(${floorHeaderFactor.toFixed(3)}) translate(${(-floorCardW).toFixed(1)}, ${(-floorCardH * 0.5).toFixed(1)})`}
          >
            <rect
              x={0}
              y={0}
              width={floorCardW}
              height={floorCardH}
              rx={8}
              fill={
                isTraceFocus && !lensGlowColor
                  ? isDark
                    ? '#F8FAFC'
                    : '#0F172A'
                  : isDark
                    ? 'rgba(15, 23, 42, 0.96)'
                    : '#FFFFFF'
              }
              stroke={
                isPreviewAdd
                  ? isDark
                    ? '#34D399'
                    : '#059669'
                  : isPreviewBypass
                    ? isDark
                      ? '#FBBF24'
                      : '#D97706'
                    : isStackBypassed && (isHovered || isSelected)
                      ? '#F59E0B'
                      : lensGlowColor
                        ? lensGlowColor
                        : isFocused
                          ? '#FBBF24'
                          : isSelected || isHovered
                            ? bandMat.accent
                            : hexToRgba(bandMat.accent, isDark ? 0.65 : 0.48)
              }
              strokeWidth={
                hasStackPreview || lensGlowColor || isHovered || isSelected || isFocused ? 2.0 : 1.35
              }
              strokeDasharray={
                isPreviewBypass
                  ? '4 2.5'
                  : isPreviewAdd
                    ? undefined
                    : isStackBypassed
                      ? '4 2.5'
                      : undefined
              }
              style={{
                filter: isDark
                  ? 'drop-shadow(0 4px 10px rgba(2, 6, 23, 0.68))'
                  : 'drop-shadow(0 3px 9px rgba(15, 23, 42, 0.14))',
              }}
            />
            <rect
              x={3.5}
              y={4}
              width={4}
              height={floorCardH - 8}
              rx={2}
              fill={bandMat.accent}
            />
            <text
              x={13}
              y={floorCardH * 0.5 + 3.8}
              fill={
                isTraceFocus && !lensGlowColor
                  ? isDark
                    ? '#0F172A'
                    : '#FFFFFF'
                  : isDark
                    ? '#F8FAFC'
                    : '#0F172A'
              }
              fontSize={11.2}
              fontWeight={800}
              letterSpacing="0.03em"
              fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
            >
              {floorHeaderLabel}
            </text>
            {floorCountBadgeText && (
              <g transform={`translate(${13 + floorLabelW - 4}, ${(floorCardH * 0.5 - 8).toFixed(1)})`}>
                <rect
                  x={0}
                  y={0}
                  width={floorCountW}
                  height={16}
                  rx={8}
                  fill={bandMat.badgeBg}
                  stroke={hexToRgba(bandMat.accent, 0.35)}
                  strokeWidth={0.7}
                />
                <text
                  x={floorCountW * 0.5}
                  y={11.2}
                  textAnchor="middle"
                  fill={bandMat.badgeText}
                  fontSize={8.8}
                  fontWeight={800}
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  {floorCountBadgeText}
                </text>
              </g>
            )}
            {!isUnifiedZone && totalDescendantCount > 0 && (
              <g
                transform={`translate(${floorCardW - 18}, ${(floorCardH * 0.5 - 6).toFixed(1)})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onDrillDown(entity.id);
                }}
              >
                <title>{`Drill into ${entity.name}`}</title>
                <ZoomIn size={12} color={bandMat.accent} strokeWidth={2.4} />
              </g>
            )}
            {isStackBypassed && !hasStackPreview && (isHovered || isSelected) && (
              <g
                data-iso-ui="bypassed-badge"
                transform={`translate(${(floorCardW * 0.5 - 29).toFixed(1)}, -15.5)`}
                pointerEvents="none"
              >
                {stackBypassReason && <title>{stackBypassReason}</title>}
                <rect
                  x={0}
                  y={0}
                  width={58}
                  height={13}
                  rx={6.5}
                  fill="#D97706"
                  stroke={isDark ? '#0F172A' : '#FFFFFF'}
                  strokeWidth={1.1}
                />
                <text
                  x={29}
                  y={9.2}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={7.3}
                  fontWeight={800}
                  letterSpacing="0.06em"
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  BYPASSED
                </text>
              </g>
            )}
            {hasStackPreview && (
              <g
                data-iso-ui="stack-preview-tag"
                data-stack-preview-kind={stackPreviewState}
                transform={`translate(${(floorCardW - 2).toFixed(1)}, -2)`}
                pointerEvents="none"
              >
                <circle
                  cx={0}
                  cy={0}
                  r={7.5}
                  fill={isPreviewAdd ? '#059669' : '#D97706'}
                  stroke={isDark ? '#0F172A' : '#FFFFFF'}
                  strokeWidth={1.4}
                />
                <text
                  x={0}
                  y={3.6}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={11}
                  fontWeight={900}
                  fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                >
                  {isPreviewAdd ? '+' : '−'}
                </text>
              </g>
            )}
          </g>
        </g>
      ) : showPill ? (
        <g
          transform={`${getCadCounterTransform(topEdgeMid.x, topEdgeMid.y - pillLiftY, cadViewPreset)} scale(${pillFactor.toFixed(3)}) translate(${(-totalPillWidth * 0.5).toFixed(1)}, ${(-pillHeight * 0.5).toFixed(1)})`}
          style={{
            opacity: pillOpacity,
            transition: 'opacity 220ms ease',
          }}
        >
          {/* Spec Lens Numbered Square Marker (`1..N`) anchored cleanly at left side of pill */}
          {lensBadgeNumber != null && lensGlowColor && (
            <g transform={`translate(-22, ${(pillHeight * 0.5 - 9).toFixed(1)})`} pointerEvents="none">
              <rect
                x={0}
                y={0}
                width={18}
                height={18}
                rx={4.5}
                fill={lensGlowColor}
                stroke="#FFFFFF"
                strokeWidth={1.3}
                style={{
                  filter: `drop-shadow(0 2px 6px ${hexToRgba(lensGlowColor, 0.55)})`,
                }}
              />
              <text
                x={9}
                y={12.6}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={10.2}
                fontWeight={800}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {lensBadgeNumber}
              </text>
            </g>
          )}

          <rect
            x={0}
            y={0}
            width={totalPillWidth}
            height={pillHeight}
            rx={pillHeight * 0.5}
            fill={
              isTraceFocus && !lensGlowColor
                ? isDark
                  ? '#F8FAFC'
                  : '#0F172A'
                : isGlassSubstrate
                  ? isDark
                    ? 'rgba(15, 23, 42, 0.90)'
                    : 'rgba(248, 250, 252, 0.95)'
                  : isDark
                    ? 'rgba(15, 23, 42, 0.96)'
                    : '#FFFFFF'
            }
            stroke={
              isPreviewAdd
                ? isDark
                  ? '#34D399'
                  : '#059669'
                : isPreviewBypass
                  ? isDark
                    ? '#FBBF24'
                    : '#D97706'
                  : isStackBypassed && (isHovered || isSelected)
                    ? '#F59E0B'
                    : lensGlowColor
                      ? lensGlowColor
                      : isFocused
                        ? '#FBBF24'
                        : isSelected || isHovered
                          ? baseColor
                          : nonPhysicalGlass
                            ? hexToRgba(nonPhysicalGlass.accent, isDark ? 0.65 : 0.52)
                            : isDark
                              ? '#334155'
                              : '#CBD5E1'
            }
            strokeWidth={
              hasStackPreview || lensGlowColor || isHovered || isSelected || isFocused
                ? 1.9
                : isGlassSubstrate
                  ? 1.25
                  : 1.1
            }
            strokeDasharray={
              isPreviewBypass
                ? '4 2.5'
                : isPreviewAdd
                  ? undefined
                  : isStackBypassed
                    ? '3.5 2.5'
                    : isGlassSubstrate
                      ? '4 2.5'
                      : undefined
            }
            style={{
              filter: lensGlowColor
                ? `drop-shadow(0 3px 9px ${hexToRgba(lensGlowColor, 0.38)})`
                : isDark
                  ? 'drop-shadow(0 3px 8px rgba(2, 6, 23, 0.6))'
                  : 'drop-shadow(0 3px 8px rgba(15, 23, 42, 0.12))',
            }}
          />

          {bandBadgeText ? (
            <g transform={`translate(5.5, ${(pillHeight * 0.5 - 7.5).toFixed(1)})`}>
              <rect
                x={0}
                y={0}
                width={bandBadgeW}
                height={15}
                rx={7.5}
                fill={
                  nonPhysicalGlass && nonPhysicalGlass.tag === 'FIRMWARE'
                    ? nonPhysicalGlass.badgeBg
                    : bandMat
                      ? bandMat.badgeBg
                      : nonPhysicalGlass
                        ? nonPhysicalGlass.badgeBg
                        : isBlueprintBand
                          ? isDark
                            ? 'rgba(56, 189, 248, 0.2)'
                            : '#E0F2FE'
                          : isDark
                            ? 'rgba(16, 185, 129, 0.22)'
                            : '#ECFDF5'
                }
                stroke={hexToRgba(
                  nonPhysicalGlass && nonPhysicalGlass.tag === 'FIRMWARE'
                    ? nonPhysicalGlass.accent
                    : bandMat
                      ? bandMat.accent
                      : nonPhysicalGlass
                        ? nonPhysicalGlass.accent
                        : baseColor,
                  isDark ? 0.55 : 0.45,
                )}
                strokeWidth={0.75}
              />
              <text
                x={bandBadgeW * 0.5}
                y={10.4}
                textAnchor="middle"
                fill={
                  nonPhysicalGlass && nonPhysicalGlass.tag === 'FIRMWARE'
                    ? nonPhysicalGlass.badgeText
                    : bandMat
                      ? bandMat.badgeText
                      : nonPhysicalGlass
                        ? nonPhysicalGlass.badgeText
                        : isBlueprintBand
                          ? isDark
                            ? '#7DD3FC'
                            : '#0369A1'
                          : isDark
                            ? '#6EE7B7'
                            : '#047857'
                }
                fontSize={7.4}
                fontWeight={800}
                letterSpacing="0.04em"
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {bandBadgeText}
              </text>
            </g>
          ) : (
            <circle cx={10.5} cy={pillHeight * 0.5} r={3.2} fill={lensGlowColor ?? baseColor} />
          )}

          <text
            x={pillLeadX}
            y={pillHeight * 0.5 + 3.6}
            fill={
              isTraceFocus && !lensGlowColor
                ? isDark
                  ? '#0F172A'
                  : '#FFFFFF'
                : isDark
                  ? '#F8FAFC'
                  : '#0F172A'
            }
            fontSize={pillFontPx}
            fontWeight={700}
            letterSpacing={isUnifiedZone ? '0.01em' : '0.03em'}
            fontFamily={
              isUnifiedZone
                ? "var(--font-display, 'Space Grotesk', system-ui, sans-serif)"
                : "var(--font-mono, 'JetBrains Mono', monospace)"
            }
          >
            {pillLabel}
          </text>

          {/* Clickable Source-of-Truth Spec Pills on Unified Zone Headers */}
          {zoneSpecBadgeLayouts.length > 0 && (() => {
            let specOffsetX = pillLeadX + labelWidth + countWidth + zoomBtnWidth + 4;
            return (
              <g data-iso-ui="zone-spec-badges">
                {zoneSpecBadgeLayouts.map(({ badge, width }) => {
                  const xPos = specOffsetX;
                  specOffsetX += width + 4;
                  return (
                    <g
                      key={badge.shortTag}
                      data-zone-spec-badge={badge.shortTag}
                      transform={`translate(${xPos.toFixed(1)}, ${(pillHeight * 0.5 - 7.5).toFixed(1)})`}
                      style={{ cursor: onClickSpecBadge ? 'pointer' : 'default' }}
                      onClick={(e) => {
                        if (!onClickSpecBadge) return;
                        e.stopPropagation();
                        onClickSpecBadge(badge);
                      }}
                    >
                      <title>{`${badge.specName}${badge.sectionRef ? ` · ${badge.sectionRef}` : ''} — click to highlight governed blocks`}</title>
                      <rect
                        x={0}
                        y={0}
                        width={width}
                        height={15}
                        rx={7.5}
                        fill={hexToRgba(badge.color, isDark ? 0.26 : 0.12)}
                        stroke={hexToRgba(badge.color, isDark ? 0.65 : 0.45)}
                        strokeWidth={0.85}
                      />
                      <text
                        x={width * 0.5}
                        y={10.4}
                        textAnchor="middle"
                        fill={isDark ? '#F8FAFC' : badge.color}
                        fontSize={7.6}
                        fontWeight={800}
                        fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                      >
                        {badge.shortTag}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })()}

          {countBadgeText && (
            <g transform={`translate(${pillLeadX + labelWidth - 4.5}, ${(pillHeight * 0.5 - 7.4).toFixed(1)})`}>
              <rect
                x={0}
                y={0}
                width={countWidth}
                height={14.8}
                rx={7.4}
                fill={isDark ? 'rgba(30, 41, 59, 0.95)' : '#F1F5F9'}
              />
              <text
                x={countWidth * 0.5}
                y={10.5}
                textAnchor="middle"
                fill={isDark ? '#CBD5E1' : '#334155'}
                fontSize={8.4}
                fontWeight={700}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {countBadgeText}
              </text>
            </g>
          )}

          {!isUnifiedZone && totalDescendantCount > 0 && (
            <g
              transform={`translate(${pillLeadX + labelWidth - 4.5 + countWidth + 3}, ${(pillHeight * 0.5 - 8).toFixed(1)})`}
              onClick={(e) => {
                e.stopPropagation();
                onDrillDown(entity.id);
              }}
              style={{ cursor: 'zoom-in' }}
            >
              <title>{`Drill inside ${entity.name}`}</title>
              <circle
                cx={8}
                cy={8}
                r={7.8}
                fill={hexToRgba(baseColor, isDark ? 0.28 : 0.14)}
              />
              <g transform="translate(2.6, 2.6)">
                <ZoomIn
                  size={10.6}
                  strokeWidth={2.2}
                  color={isDark ? '#F1F5F9' : shadeHexColor(baseColor, -0.3)}
                />
              </g>
            </g>
          )}

          {/* Clean Fold ▴ button on expanded Unified Zone header */}
          {isUnifiedExpandable && !isUnifiedFoldedPad && onToggleExpand && (
            <g
              data-zone-fold-btn={entity.id}
              transform={`translate(${(pillLeadX + labelWidth + countWidth + zoomBtnWidth + zoneSpecBadgesTotalW + 4).toFixed(1)}, ${(pillHeight * 0.5 - 7.5).toFixed(1)})`}
              style={{ cursor: 'pointer' }}
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(entity.id);
              }}
            >
              <title>{`Fold ${entity.name} back to calm overview`}</title>
              <rect
                x={0}
                y={0}
                width={foldBtnWidth}
                height={15}
                rx={7.5}
                fill={hexToRgba('#0284C7', isDark ? 0.28 : 0.12)}
                stroke={hexToRgba('#0284C7', isDark ? 0.65 : 0.45)}
                strokeWidth={0.85}
              />
              <text
                x={foldBtnWidth * 0.5}
                y={10.4}
                textAnchor="middle"
                fill={isDark ? '#7DD3FC' : '#0369A1'}
                fontSize={7.8}
                fontWeight={800}
                fontFamily="var(--font-sans, Inter, system-ui, sans-serif)"
              >
                Fold ▴
              </text>
            </g>
          )}

          {isFocused && (
            <g
              transform={`translate(${pillLeadX + labelWidth - 4.5 + countWidth + zoomBtnWidth + zoneSpecBadgesTotalW + (foldBtnWidth > 0 ? foldBtnWidth + 5 : 0) + 5}, ${(pillHeight * 0.5 - 7.9).toFixed(1)})`}
              pointerEvents="none"
            >
              <rect
                x={0}
                y={0}
                width={52}
                height={15.8}
                rx={7.9}
                fill="#0F172A"
                stroke="#FBBF24"
                strokeWidth={1.25}
              />
              <text
                x={26}
                y={10.9}
                textAnchor="middle"
                fill="#FEF08A"
                fontSize={7.9}
                fontWeight={800}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                ⚡ I/O
              </text>
            </g>
          )}

          {/* Governing Spec Color Dots (up to 4) cleanly aligned at right end of pill */}
          {visibleSpecDots.length > 0 && (
            <g
              data-iso-ui="spec-dots"
              transform={`translate(${pillLeadX + labelWidth - 4.5 + countWidth + zoomBtnWidth + zoneSpecBadgesTotalW + (foldBtnWidth > 0 ? foldBtnWidth + 5 : 0) + (ioFlagWidth > 0 ? ioFlagWidth + 5 : 0) + 4}, ${(pillHeight * 0.5).toFixed(1)})`}
              pointerEvents="none"
            >
              {visibleSpecDots.map((dotColor, dIdx) => (
                <circle
                  key={`${dotColor}-${dIdx}`}
                  cx={3.2 + dIdx * 8.0}
                  cy={0}
                  r={3.2}
                  fill={dotColor}
                  stroke="#FFFFFF"
                  strokeWidth={1.1}
                />
              ))}
            </g>
          )}
          {/* Crisp amber BYPASSED badge when hovering or selecting a bypassed zone */}
          {isStackBypassed && !hasStackPreview && (isHovered || isSelected) && (
            <g
              data-iso-ui="bypassed-badge"
              transform={`translate(${(totalPillWidth * 0.5 - 29).toFixed(1)}, -15.5)`}
              pointerEvents="none"
            >
              {stackBypassReason && <title>{stackBypassReason}</title>}
              <rect
                x={0}
                y={0}
                width={58}
                height={13}
                rx={6.5}
                fill="#D97706"
                stroke={isDark ? '#0F172A' : '#FFFFFF'}
                strokeWidth={1.1}
              />
              <text
                x={29}
                y={9.2}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={7.3}
                fontWeight={800}
                letterSpacing="0.06em"
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                BYPASSED
              </text>
            </g>
          )}
          {hasStackPreview && (
            <g
              data-iso-ui="stack-preview-tag"
              data-stack-preview-kind={stackPreviewState}
              transform={`translate(${(totalPillWidth - 2).toFixed(1)}, -2)`}
              pointerEvents="none"
            >
              <circle
                cx={0}
                cy={0}
                r={7.5}
                fill={isPreviewAdd ? '#059669' : '#D97706'}
                stroke={isDark ? '#0F172A' : '#FFFFFF'}
                strokeWidth={1.4}
              />
              <text
                x={0}
                y={3.6}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={11}
                fontWeight={900}
                fontFamily="var(--font-mono, 'JetBrains Mono', monospace)"
              >
                {isPreviewAdd ? '+' : '−'}
              </text>
            </g>
          )}
        </g>
      ) : null}
    </g>
  );
};
