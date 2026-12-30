import React from 'react';
import type { StackBandKind } from '../../layout/elkIsoLayout';
import type {
  ArchitecturalLayerKind,
  Entity,
  InterconnectMedium,
  PlaneId,
} from '../../schema/atlas';

/**
 * Shared SVG gradient and filter IDs mounted once per `<svg>` via `<IsoSvgDefs theme={theme} />`.
 * Every gradient reference supports instant solid hex fallback (`url(#id) #fallback`).
 */
export const ISO_SHADER_IDS = {
  // Brushed Aluminum / Nickel Stepped IHS Lids (HOST CPU / FCBGA ASIC)
  nickelTop: 'iso-shader-nickel-top',
  nickelLeft: 'iso-shader-nickel-left',
  nickelRight: 'iso-shader-nickel-right',

  // Extruded Anodized Aluminum Longitudinal Heatsink Fins (kept for backward compatibility)
  heatsinkTop: 'iso-shader-heatsink-top',
  heatsinkLeft: 'iso-shader-heatsink-left',
  heatsinkRight: 'iso-shader-heatsink-right',
  heatsinkValley: 'iso-shader-heatsink-valley',

  // IC Packages: Satin Slate-Titanium in Light Mode, Matte Molded Epoxy in Dark Mode
  siliconTop: 'iso-shader-silicon-top',
  siliconLeft: 'iso-shader-silicon-left',
  siliconRight: 'iso-shader-silicon-right',
  epoxyBlackTop: 'iso-shader-epoxy-black-top',
  epoxyBlackLeft: 'iso-shader-epoxy-black-left',
  epoxyBlackRight: 'iso-shader-epoxy-black-right',
  icLightTop: 'iso-shader-ic-light-top',
  icLightLeft: 'iso-shader-ic-light-left',
  icLightRight: 'iso-shader-ic-light-right',
  tensorDieTop: 'iso-shader-tensor-die-top',

  // Dark-Theme Multi-Layer PCB Solder-Mask Substrates
  pcbNavyTop: 'iso-shader-pcb-navy-top',
  pcbNavyLeft: 'iso-shader-pcb-navy-left',
  pcbNavyRight: 'iso-shader-pcb-navy-right',
  pcbTop: 'iso-shader-pcb-top',
  pcbLeft: 'iso-shader-pcb-left',
  pcbRight: 'iso-shader-pcb-right',
  pcbSlateTop: 'iso-shader-pcb-slate-top',

  // Light-Theme Architectural CAD PCB Substrates (ZERO black bases!)
  pcbLightTitaniumTop: 'iso-shader-pcb-light-titanium-top',
  pcbLightTitaniumLeft: 'iso-shader-pcb-light-titanium-left',
  pcbLightTitaniumRight: 'iso-shader-pcb-light-titanium-right',
  pcbLightMintTop: 'iso-shader-pcb-light-mint-top',
  pcbLightMintLeft: 'iso-shader-pcb-light-mint-left',
  pcbLightMintRight: 'iso-shader-pcb-light-mint-right',
  pcbLightLavenderTop: 'iso-shader-pcb-light-lavender-top',
  pcbLightLavenderLeft: 'iso-shader-pcb-light-lavender-left',
  pcbLightLavenderRight: 'iso-shader-pcb-light-lavender-right',
  pcbLightTealTop: 'iso-shader-pcb-light-teal-top',
  pcbLightTealLeft: 'iso-shader-pcb-light-teal-left',
  pcbLightTealRight: 'iso-shader-pcb-light-teal-right',
  pcbDarkTealTop: 'iso-shader-pcb-dark-teal-top',
  pcbDarkTealLeft: 'iso-shader-pcb-dark-teal-left',
  pcbDarkTealRight: 'iso-shader-pcb-dark-teal-right',

  // Floating Holographic Glass Specular Diagonal Sheen
  glassSpecularSheen: 'iso-shader-glass-specular-sheen',

  // Virtualization, Container, Application & Kernel Sculptures
  virtGlassTop: 'iso-shader-virt-glass-top',
  virtGlassLeft: 'iso-shader-virt-glass-left',
  virtGlassRight: 'iso-shader-virt-glass-right',
  containerTealTop: 'iso-shader-container-teal-top',
  containerTealLeft: 'iso-shader-container-teal-left',
  containerTealRight: 'iso-shader-container-teal-right',
  appGlassTop: 'iso-shader-app-glass-top',
  appGlassLeft: 'iso-shader-app-glass-left',
  appGlassRight: 'iso-shader-app-glass-right',
  kernelTealTop: 'iso-shader-kernel-teal-top',
  kernelTealLeft: 'iso-shader-kernel-teal-left',
  kernelTealRight: 'iso-shader-kernel-teal-right',

  // Light-Theme Satin Emerald Chip Interposer
  interposerLightGreenTop: 'iso-shader-interposer-light-green-top',

  // 24K Gold Edge Fingers, Burnished Copper Microstrip Traces & Tantalum SMD Capacitors
  goldTop: 'iso-shader-gold-top',
  goldLeft: 'iso-shader-gold-left',
  goldRight: 'iso-shader-gold-right',
  copperTop: 'iso-shader-copper-top',
  copperLeft: 'iso-shader-copper-left',
  copperRight: 'iso-shader-copper-right',
  amberCylinder: 'iso-shader-amber-cylinder',
  tantalumTop: 'iso-shader-tantalum-top',
  capSilverTop: 'iso-shader-cap-silver-top',
  m3ScrewTop: 'iso-shader-m3-screw-top',

  // X-Ray / Cutaway 3D Wafer-Glass & Studio Sheen
  waferGlassTop: 'iso-shader-wafer-glass-top',
  waferGlassLeft: 'iso-shader-wafer-glass-left',
  waferGlassRight: 'iso-shader-wafer-glass-right',
  waferActiveTop: 'iso-shader-wafer-active-top',
  plinthSheen: 'iso-shader-plinth-sheen',
  zoneBoardSheen: 'iso-shader-zone-board-sheen',
  pedestalAo: 'iso-shader-pedestal-ao',
  aoDropFilter: 'iso-filter-ao-drop',
  ledGlowFilter: 'iso-filter-led-glow',
  traceGlowFilter: 'iso-filter-trace-glow',

  // L3 Silicon Die-Floorplan SVG Pattern Textures
  siliconDieReticle: 'iso-pattern-silicon-die-reticle',
  sramBitcellGrid: 'iso-pattern-sram-bitcell-grid',
  copperRdlTraces: 'iso-pattern-copper-rdl-traces',
} as const;

export type PcbBoardThemeKind =
  | 'navy-motherboard'
  | 'emerald-storage'
  | 'teal-stacked'
  | 'slate-mezzanine'
  | 'virtual-glass'
  | 'software-glass';

export interface StackBandMaterial {
  kind: StackBandKind;
  badge: string;
  subBadge: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
  topFill: string;
  leftWallFill: string;
  rightWallFill: string;
  borderStroke: string;
  borderDashArray?: string;
  innerFloorFill: string;
  silkscreenStroke: string;
  rimHighlight: string;
  railStripeFill: string;
  isSolidPcb: boolean;
  slabDepth: number;
}

/**
 * Domain-agnostic theme-aware palette for stacked horizontal architectural tier bands
 * (Application -> Virtualization/Tenancy -> Kernel -> Physical Silicon).
 */
export function resolveStackBandMaterial(
  bandKind: StackBandKind,
  theme: 'light' | 'dark' = 'light',
): StackBandMaterial {
  const isDark = theme === 'dark';

  if (bandKind === 'application') {
    return isDark
      ? {
          kind: 'application',
          badge: 'APP',
          subBadge: 'WORKLOADS',
          accent: '#38BDF8',
          badgeBg: 'rgba(56, 189, 248, 0.24)',
          badgeText: '#BAE6FD',
          topFill: 'rgba(14, 165, 233, 0.14)',
          leftWallFill: 'rgba(2, 132, 199, 0.34)',
          rightWallFill: 'rgba(7, 89, 133, 0.42)',
          borderStroke: '#38BDF8',
          borderDashArray: '6 3.5',
          innerFloorFill: 'rgba(14, 165, 233, 0.06)',
          silkscreenStroke: 'rgba(125, 211, 252, 0.28)',
          rimHighlight: 'rgba(186, 230, 253, 0.55)',
          railStripeFill: '#38BDF8',
          isSolidPcb: false,
          slabDepth: 6,
        }
      : {
          kind: 'application',
          badge: 'APP',
          subBadge: 'WORKLOADS',
          accent: '#0284C7',
          badgeBg: '#E0F2FE',
          badgeText: '#0369A1',
          topFill: 'rgba(224, 242, 254, 0.80)',
          leftWallFill: '#7DD3FC',
          rightWallFill: '#38BDF8',
          borderStroke: '#0284C7',
          borderDashArray: '6 3.5',
          innerFloorFill: 'rgba(14, 165, 233, 0.05)',
          silkscreenStroke: 'rgba(2, 132, 199, 0.26)',
          rimHighlight: 'rgba(255, 255, 255, 0.92)',
          railStripeFill: '#0284C7',
          isSolidPcb: false,
          slabDepth: 6,
        };
  }

  if (bandKind === 'userspace') {
    return isDark
      ? {
          kind: 'userspace',
          badge: 'USER',
          subBadge: 'RING 3 I/O',
          accent: '#2DD4BF',
          badgeBg: 'rgba(20, 184, 166, 0.24)',
          badgeText: '#99F6E4',
          topFill: 'rgba(13, 148, 136, 0.16)',
          leftWallFill: 'rgba(15, 118, 110, 0.38)',
          rightWallFill: 'rgba(17, 94, 89, 0.46)',
          borderStroke: '#2DD4BF',
          borderDashArray: '6 3.5',
          innerFloorFill: 'rgba(20, 184, 166, 0.07)',
          silkscreenStroke: 'rgba(94, 234, 212, 0.30)',
          rimHighlight: 'rgba(153, 246, 228, 0.54)',
          railStripeFill: '#2DD4BF',
          isSolidPcb: false,
          slabDepth: 6.5,
        }
      : {
          kind: 'userspace',
          badge: 'USER',
          subBadge: 'RING 3 I/O',
          accent: '#0D9488',
          badgeBg: '#CCFBF1',
          badgeText: '#115E59',
          topFill: 'rgba(204, 251, 241, 0.82)',
          leftWallFill: '#5EEAD4',
          rightWallFill: '#2DD4BF',
          borderStroke: '#0D9488',
          borderDashArray: '6 3.5',
          innerFloorFill: 'rgba(13, 148, 136, 0.06)',
          silkscreenStroke: 'rgba(13, 148, 136, 0.28)',
          rimHighlight: 'rgba(255, 255, 255, 0.92)',
          railStripeFill: '#0D9488',
          isSolidPcb: false,
          slabDepth: 6.5,
        };
  }

  if (bandKind === 'virtualization') {
    return isDark
      ? {
          kind: 'virtualization',
          badge: 'VIRT',
          subBadge: 'TENANCY',
          accent: '#A78BFA',
          badgeBg: 'rgba(167, 139, 250, 0.24)',
          badgeText: '#DDD6FE',
          topFill: 'rgba(139, 92, 246, 0.16)',
          leftWallFill: 'rgba(109, 40, 217, 0.36)',
          rightWallFill: 'rgba(76, 29, 149, 0.44)',
          borderStroke: '#A78BFA',
          borderDashArray: '8 3 2 3',
          innerFloorFill: 'rgba(139, 92, 246, 0.07)',
          silkscreenStroke: 'rgba(196, 181, 253, 0.3)',
          rimHighlight: 'rgba(221, 214, 254, 0.52)',
          railStripeFill: '#A78BFA',
          isSolidPcb: false,
          slabDepth: 7,
        }
      : {
          kind: 'virtualization',
          badge: 'VIRT',
          subBadge: 'TENANCY',
          accent: '#7C3AED',
          badgeBg: '#EDE9FE',
          badgeText: '#5B21B6',
          topFill: 'rgba(237, 233, 254, 0.84)',
          leftWallFill: '#C4B5FD',
          rightWallFill: '#A78BFA',
          borderStroke: '#7C3AED',
          borderDashArray: '8 3 2 3',
          innerFloorFill: 'rgba(124, 58, 237, 0.06)',
          silkscreenStroke: 'rgba(124, 58, 237, 0.28)',
          rimHighlight: 'rgba(255, 255, 255, 0.92)',
          railStripeFill: '#7C3AED',
          isSolidPcb: false,
          slabDepth: 7,
        };
  }

  if (bandKind === 'kernel') {
    return isDark
      ? {
          kind: 'kernel',
          badge: 'KERNEL',
          subBadge: 'RING 0',
          accent: '#60A5FA',
          badgeBg: 'rgba(59, 130, 246, 0.24)',
          badgeText: '#BFDBFE',
          topFill: 'rgba(37, 99, 235, 0.18)',
          leftWallFill: 'rgba(29, 78, 216, 0.42)',
          rightWallFill: 'rgba(30, 64, 175, 0.48)',
          borderStroke: '#60A5FA',
          borderDashArray: '5 3',
          innerFloorFill: 'rgba(37, 99, 235, 0.08)',
          silkscreenStroke: 'rgba(147, 197, 253, 0.28)',
          rimHighlight: 'rgba(191, 219, 254, 0.5)',
          railStripeFill: '#60A5FA',
          isSolidPcb: false,
          slabDepth: 8,
        }
      : {
          kind: 'kernel',
          badge: 'KERNEL',
          subBadge: 'RING 0',
          accent: '#2563EB',
          badgeBg: '#DBEAFE',
          badgeText: '#1D4ED8',
          topFill: 'rgba(219, 234, 254, 0.84)',
          leftWallFill: '#93C5FD',
          rightWallFill: '#60A5FA',
          borderStroke: '#2563EB',
          borderDashArray: '5 3',
          innerFloorFill: 'rgba(37, 99, 235, 0.06)',
          silkscreenStroke: 'rgba(37, 99, 235, 0.26)',
          rimHighlight: 'rgba(255, 255, 255, 0.92)',
          railStripeFill: '#2563EB',
          isSolidPcb: false,
          slabDepth: 8,
        };
  }

  if (bandKind === 'protocol') {
    return isDark
      ? {
          kind: 'protocol',
          badge: 'PROTO',
          subBadge: 'PROTOCOL',
          accent: '#60A5FA',
          badgeBg: 'rgba(59, 130, 246, 0.22)',
          badgeText: '#BFDBFE',
          topFill: 'rgba(37, 99, 235, 0.16)',
          leftWallFill: 'rgba(29, 78, 216, 0.36)',
          rightWallFill: 'rgba(30, 64, 175, 0.44)',
          borderStroke: '#60A5FA',
          borderDashArray: '5 3',
          innerFloorFill: 'rgba(37, 99, 235, 0.06)',
          silkscreenStroke: 'rgba(147, 197, 253, 0.26)',
          rimHighlight: 'rgba(191, 219, 254, 0.48)',
          railStripeFill: '#60A5FA',
          isSolidPcb: false,
          slabDepth: 7,
        }
      : {
          kind: 'protocol',
          badge: 'PROTO',
          subBadge: 'PROTOCOL',
          accent: '#2563EB',
          badgeBg: '#DBEAFE',
          badgeText: '#1D4ED8',
          topFill: 'rgba(219, 234, 254, 0.82)',
          leftWallFill: '#93C5FD',
          rightWallFill: '#60A5FA',
          borderStroke: '#2563EB',
          borderDashArray: '5 3',
          innerFloorFill: 'rgba(37, 99, 235, 0.05)',
          silkscreenStroke: 'rgba(37, 99, 235, 0.24)',
          rimHighlight: 'rgba(255, 255, 255, 0.9)',
          railStripeFill: '#2563EB',
          isSolidPcb: false,
          slabDepth: 7,
        };
  }

  if (bandKind === 'logical') {
    return isDark
      ? {
          kind: 'logical',
          badge: 'LOGICAL',
          subBadge: 'STORAGE',
          accent: '#34D399',
          badgeBg: 'rgba(16, 185, 129, 0.22)',
          badgeText: '#A7F3D0',
          topFill: 'rgba(16, 185, 129, 0.15)',
          leftWallFill: 'rgba(5, 150, 105, 0.36)',
          rightWallFill: 'rgba(4, 120, 87, 0.44)',
          borderStroke: '#34D399',
          borderDashArray: '5 3',
          innerFloorFill: 'rgba(16, 185, 129, 0.06)',
          silkscreenStroke: 'rgba(110, 231, 183, 0.26)',
          rimHighlight: 'rgba(167, 243, 208, 0.48)',
          railStripeFill: '#34D399',
          isSolidPcb: false,
          slabDepth: 7,
        }
      : {
          kind: 'logical',
          badge: 'LOGICAL',
          subBadge: 'STORAGE',
          accent: '#059669',
          badgeBg: '#D1FAE5',
          badgeText: '#065F46',
          topFill: 'rgba(209, 250, 229, 0.82)',
          leftWallFill: '#6EE7B7',
          rightWallFill: '#34D399',
          borderStroke: '#059669',
          borderDashArray: '5 3',
          innerFloorFill: 'rgba(5, 150, 105, 0.05)',
          silkscreenStroke: 'rgba(5, 150, 105, 0.24)',
          rimHighlight: 'rgba(255, 255, 255, 0.9)',
          railStripeFill: '#059669',
          isSolidPcb: false,
          slabDepth: 7,
        };
  }

  if (bandKind === 'compliance') {
    return isDark
      ? {
          kind: 'compliance',
          badge: 'SPEC',
          subBadge: 'COMPLIANCE',
          accent: '#FBBF24',
          badgeBg: 'rgba(245, 158, 11, 0.22)',
          badgeText: '#FDE68A',
          topFill: 'rgba(245, 158, 11, 0.15)',
          leftWallFill: 'rgba(217, 119, 6, 0.36)',
          rightWallFill: 'rgba(180, 83, 9, 0.44)',
          borderStroke: '#FBBF24',
          borderDashArray: '5 3',
          innerFloorFill: 'rgba(245, 158, 11, 0.06)',
          silkscreenStroke: 'rgba(252, 211, 77, 0.26)',
          rimHighlight: 'rgba(253, 230, 138, 0.48)',
          railStripeFill: '#FBBF24',
          isSolidPcb: false,
          slabDepth: 7,
        }
      : {
          kind: 'compliance',
          badge: 'SPEC',
          subBadge: 'COMPLIANCE',
          accent: '#D97706',
          badgeBg: '#FEF3C7',
          badgeText: '#92400E',
          topFill: 'rgba(254, 243, 199, 0.82)',
          leftWallFill: '#FCD34D',
          rightWallFill: '#F59E0B',
          borderStroke: '#D97706',
          borderDashArray: '5 3',
          innerFloorFill: 'rgba(217, 119, 6, 0.05)',
          silkscreenStroke: 'rgba(217, 119, 6, 0.24)',
          rimHighlight: 'rgba(255, 255, 255, 0.9)',
          railStripeFill: '#D97706',
          isSolidPcb: false,
          slabDepth: 7,
        };
  }

  // 'hardware' — Solid thick multi-layer PCB silicon deck
  return isDark
    ? {
        kind: 'hardware',
        badge: 'SILICON',
        subBadge: 'PHYSICAL HW',
        accent: '#34D399',
        badgeBg: 'rgba(16, 185, 129, 0.22)',
        badgeText: '#6EE7B7',
        topFill: `url(#${ISO_SHADER_IDS.pcbNavyTop}) #1E2533`,
        leftWallFill: `url(#${ISO_SHADER_IDS.pcbNavyLeft}) #131823`,
        rightWallFill: `url(#${ISO_SHADER_IDS.pcbNavyRight}) #0C1018`,
        borderStroke: '#34D399',
        borderDashArray: undefined,
        innerFloorFill: 'rgba(15, 23, 42, 0.34)',
        silkscreenStroke: 'rgba(52, 211, 153, 0.26)',
        rimHighlight: 'rgba(148, 163, 184, 0.48)',
        railStripeFill: '#10B981',
        isSolidPcb: true,
        slabDepth: 12,
      }
    : {
        kind: 'hardware',
        badge: 'SILICON',
        subBadge: 'PHYSICAL HW',
        accent: '#059669',
        badgeBg: '#D1FAE5',
        badgeText: '#065F46',
        topFill: `url(#${ISO_SHADER_IDS.pcbLightTitaniumTop}) #E4ECF5`,
        leftWallFill: `url(#${ISO_SHADER_IDS.pcbLightTitaniumLeft}) #B2C3D8`,
        rightWallFill: `url(#${ISO_SHADER_IDS.pcbLightTitaniumRight}) #8CA2BD`,
        borderStroke: '#059669',
        borderDashArray: undefined,
        innerFloorFill: 'rgba(5, 150, 105, 0.06)',
        silkscreenStroke: 'rgba(5, 150, 105, 0.26)',
        rimHighlight: 'rgba(255, 255, 255, 0.92)',
        railStripeFill: '#059669',
        isSolidPcb: true,
        slabDepth: 12,
      };
}

export interface FloatingGlassMaterial {
  tag: string;
  stroke: string;
  accentDot: string;
  topFill: string;
  leftRimFill: string;
  rightRimFill: string;
  wireTileFill: string;
  wireTileStroke: string;
  beamColor: string;
  pillBadgeBg: string;
  pillBadgeText: string;
  labelColor: string;
  glow: string;
}

/**
 * Domain-agnostic frosted holographic glass palette for floating Z+1 / Z+2 planes.
 * Driven strictly by `layerKind`, `planeTags`, and `theme`.
 */
export function resolveFloatingGlassMaterial(
  layerKind: ArchitecturalLayerKind | undefined,
  planeTags: PlaneId[],
  theme: 'light' | 'dark' = 'light',
): FloatingGlassMaterial {
  const isDark = theme === 'dark';

  if (layerKind === 'software-plane') {
    return isDark
      ? {
          tag: 'SW',
          stroke: '#38BDF8',
          accentDot: '#38BDF8',
          topFill: 'rgba(56, 189, 248, 0.20)',
          leftRimFill: 'rgba(56, 189, 248, 0.28)',
          rightRimFill: 'rgba(2, 132, 199, 0.36)',
          wireTileFill: 'rgba(14, 165, 233, 0.16)',
          wireTileStroke: 'rgba(125, 211, 252, 0.68)',
          beamColor: '#38BDF8',
          pillBadgeBg: 'rgba(56, 189, 248, 0.22)',
          pillBadgeText: '#BAE6FD',
          labelColor: '#E0F2FE',
          glow: 'rgba(56, 189, 248, 0.45)',
        }
      : {
          tag: 'SW',
          stroke: '#0284C7',
          accentDot: '#0284C7',
          topFill: 'rgba(14, 165, 233, 0.16)',
          leftRimFill: 'rgba(14, 165, 233, 0.26)',
          rightRimFill: 'rgba(2, 132, 199, 0.30)',
          wireTileFill: 'rgba(224, 242, 254, 0.52)',
          wireTileStroke: 'rgba(2, 132, 199, 0.65)',
          beamColor: '#0284C7',
          pillBadgeBg: 'rgba(14, 165, 233, 0.14)',
          pillBadgeText: '#0369A1',
          labelColor: '#0C4A6E',
          glow: 'rgba(14, 165, 233, 0.38)',
        };
  }

  if (layerKind === 'protocol-plane') {
    return isDark
      ? {
          tag: 'PROTOCOL',
          stroke: '#60A5FA',
          accentDot: '#3B82F6',
          topFill: 'rgba(59, 130, 246, 0.22)',
          leftRimFill: 'rgba(59, 130, 246, 0.30)',
          rightRimFill: 'rgba(37, 99, 235, 0.38)',
          wireTileFill: 'rgba(37, 99, 235, 0.18)',
          wireTileStroke: 'rgba(147, 197, 253, 0.70)',
          beamColor: '#60A5FA',
          pillBadgeBg: 'rgba(59, 130, 246, 0.24)',
          pillBadgeText: '#BFDBFE',
          labelColor: '#DBEAFE',
          glow: 'rgba(59, 130, 246, 0.48)',
        }
      : {
          tag: 'PROTOCOL',
          stroke: '#2563EB',
          accentDot: '#2563EB',
          topFill: 'rgba(37, 99, 235, 0.15)',
          leftRimFill: 'rgba(37, 99, 235, 0.24)',
          rightRimFill: 'rgba(29, 78, 216, 0.29)',
          wireTileFill: 'rgba(219, 234, 254, 0.52)',
          wireTileStroke: 'rgba(37, 99, 235, 0.65)',
          beamColor: '#2563EB',
          pillBadgeBg: 'rgba(37, 99, 235, 0.13)',
          pillBadgeText: '#1D4ED8',
          labelColor: '#1E3A8A',
          glow: 'rgba(37, 99, 235, 0.38)',
        };
  }

  if (layerKind === 'logical-plane') {
    return isDark
      ? {
          tag: 'LOGICAL',
          stroke: '#34D399',
          accentDot: '#10B981',
          topFill: 'rgba(52, 211, 153, 0.20)',
          leftRimFill: 'rgba(52, 211, 153, 0.28)',
          rightRimFill: 'rgba(16, 185, 129, 0.36)',
          wireTileFill: 'rgba(16, 185, 129, 0.16)',
          wireTileStroke: 'rgba(110, 231, 183, 0.68)',
          beamColor: '#34D399',
          pillBadgeBg: 'rgba(52, 211, 153, 0.22)',
          pillBadgeText: '#A7F3D0',
          labelColor: '#D1FAE5',
          glow: 'rgba(52, 211, 153, 0.45)',
        }
      : {
          tag: 'LOGICAL',
          stroke: '#059669',
          accentDot: '#059669',
          topFill: 'rgba(16, 185, 129, 0.16)',
          leftRimFill: 'rgba(16, 185, 129, 0.25)',
          rightRimFill: 'rgba(5, 150, 105, 0.30)',
          wireTileFill: 'rgba(209, 250, 229, 0.52)',
          wireTileStroke: 'rgba(5, 150, 105, 0.65)',
          beamColor: '#059669',
          pillBadgeBg: 'rgba(16, 185, 129, 0.14)',
          pillBadgeText: '#047857',
          labelColor: '#064E3B',
          glow: 'rgba(16, 185, 129, 0.38)',
        };
  }

  // 'compliance-plane' (or generic floating spec plane fallback):
  // Dedicated OOB & Security planes (with oob-management + security-crypto, without control-admin)
  // render warm Amber 'OOB & SEC' glass; cross-cutting compliance profiles with control-admin
  // render crisp Violet-Purple 'SPEC' glass matching OverviewPanel badges.
  const isOobAndSecDedicated =
    planeTags.includes('oob-management') &&
    planeTags.includes('security-crypto') &&
    !planeTags.includes('control-admin');

  if (isOobAndSecDedicated) {
    return isDark
      ? {
          tag: 'OOB & SEC',
          stroke: '#FBBF24',
          accentDot: '#F59E0B',
          topFill: 'rgba(251, 191, 36, 0.19)',
          leftRimFill: 'rgba(251, 191, 36, 0.28)',
          rightRimFill: 'rgba(217, 119, 6, 0.35)',
          wireTileFill: 'rgba(245, 158, 11, 0.16)',
          wireTileStroke: 'rgba(252, 211, 77, 0.68)',
          beamColor: '#FBBF24',
          pillBadgeBg: 'rgba(251, 191, 36, 0.22)',
          pillBadgeText: '#FDE68A',
          labelColor: '#FEF3C7',
          glow: 'rgba(251, 191, 36, 0.45)',
        }
      : {
          tag: 'OOB & SEC',
          stroke: '#D97706',
          accentDot: '#D97706',
          topFill: 'rgba(245, 158, 11, 0.15)',
          leftRimFill: 'rgba(245, 158, 11, 0.24)',
          rightRimFill: 'rgba(217, 119, 6, 0.30)',
          wireTileFill: 'rgba(254, 243, 199, 0.54)',
          wireTileStroke: 'rgba(217, 119, 6, 0.65)',
          beamColor: '#D97706',
          pillBadgeBg: 'rgba(245, 158, 11, 0.15)',
          pillBadgeText: '#B45309',
          labelColor: '#78350F',
          glow: 'rgba(217, 119, 6, 0.38)',
        };
  }

  return isDark
    ? {
        tag: 'SPEC',
        stroke: '#A78BFA',
        accentDot: '#8B5CF6',
        topFill: 'rgba(167, 139, 250, 0.21)',
        leftRimFill: 'rgba(167, 139, 250, 0.29)',
        rightRimFill: 'rgba(124, 58, 237, 0.36)',
        wireTileFill: 'rgba(139, 92, 246, 0.18)',
        wireTileStroke: 'rgba(196, 181, 253, 0.70)',
        beamColor: '#A78BFA',
        pillBadgeBg: 'rgba(167, 139, 250, 0.24)',
        pillBadgeText: '#DDD6FE',
        labelColor: '#EDE9FE',
        glow: 'rgba(167, 139, 250, 0.48)',
      }
    : {
        tag: 'SPEC',
        stroke: '#7C3AED',
        accentDot: '#7C3AED',
        topFill: 'rgba(124, 58, 237, 0.15)',
        leftRimFill: 'rgba(124, 58, 237, 0.24)',
        rightRimFill: 'rgba(109, 40, 217, 0.29)',
        wireTileFill: 'rgba(237, 233, 254, 0.54)',
        wireTileStroke: 'rgba(124, 58, 237, 0.65)',
        beamColor: '#7C3AED',
        pillBadgeBg: 'rgba(124, 58, 237, 0.13)',
        pillBadgeText: '#6D28D9',
        labelColor: '#4C1D95',
        glow: 'rgba(124, 58, 237, 0.38)',
      };
}

export interface PcbBoardMaterial {
  kind: PcbBoardThemeKind;
  topFill: string;
  subZoneTopFill: string;
  leftWallFill: string;
  rightWallFill: string;
  wallStroke: string;
  rimHighlight: string;
  silkscreenStroke: string;
  innerFloorFill: string;
  screwCollarFill: string;
  copperPlaneColor: string;
  hasEdgeGoldFingers: boolean;
}

/**
 * Strictly theme-aware, domain-agnostic 3D multi-layer PCB solder-mask resolver:
 *  - When `theme === 'light'`: Crisp Light Architectural CAD PCBs (Light Brushed Titanium `#E8EFF7`,
 *    Light Satin Mint-Emerald `#DCF7E8`, Light Satin Pewter-Lavender `#ECEAF9` — ZERO black bases!)
 *  - When `theme === 'dark'`: Rich Dark Blueprint PCBs (Matte Navy `#1E2533`, Deep Emerald `#133E29`,
 *    Dark Slate `#202634`).
 */
export function resolvePcbSubstrateMaterial(
  entity: Pick<Entity, 'visualArchetype' | 'iconType' | 'category' | 'planeTags'> & {
    layerKind?: ArchitecturalLayerKind;
  },
  theme: 'light' | 'dark' = 'light',
): PcbBoardMaterial {
  const isDark = theme === 'dark';
  const tokens = [entity.visualArchetype, entity.category, entity.iconType]
    .filter(Boolean)
    .map((s) => s!.trim().toLowerCase().replace(/[\s_]+/g, '-'))
    .join(' ');

  const isVirtualPlaneBoard =
    /\b(virtualization|virtualization-tier|hypervisor|guest-vm|virtual-machine|container-runtime|container|gpu-slice|gpu-tenancy|vgpu|mxgpu)\b/.test(
      tokens,
    ) ||
    (entity.layerKind === 'software-plane' && /\b(vm|virt|tenant)\b/.test(tokens));

  if (isVirtualPlaneBoard) {
    if (!isDark) {
      return {
        kind: 'virtual-glass',
        topFill: '#F3F0FF',
        subZoneTopFill: '#EDE9FE',
        leftWallFill: '#C4B5FD',
        rightWallFill: '#A78BFA',
        wallStroke: '#7C3AED',
        rimHighlight: 'rgba(255, 255, 255, 0.92)',
        silkscreenStroke: 'rgba(124, 58, 237, 0.28)',
        innerFloorFill: 'rgba(124, 58, 237, 0.06)',
        screwCollarFill: '#7C3AED',
        copperPlaneColor: '#A78BFA',
        hasEdgeGoldFingers: false,
      };
    }
    return {
      kind: 'virtual-glass',
      topFill: '#1B1633',
      subZoneTopFill: '#241C47',
      leftWallFill: '#151029',
      rightWallFill: '#0E0A1D',
      wallStroke: 'rgba(167, 139, 250, 0.55)',
      rimHighlight: 'rgba(221, 214, 254, 0.4)',
      silkscreenStroke: 'rgba(167, 139, 250, 0.25)',
      innerFloorFill: 'rgba(139, 92, 246, 0.1)',
      screwCollarFill: '#4C1D95',
      copperPlaneColor: '#A78BFA',
      hasEdgeGoldFingers: false,
    };
  }

  const isSoftwarePlaneBoard =
    entity.layerKind === 'software-plane' ||
    /\b(software-tier|kernel-tier|kernel-subsystem|software-layer|app)\b/.test(tokens);

  if (isSoftwarePlaneBoard) {
    if (!isDark) {
      return {
        kind: 'software-glass',
        topFill: '#EDF8FF',
        subZoneTopFill: '#E0F2FE',
        leftWallFill: '#7DD3FC',
        rightWallFill: '#38BDF8',
        wallStroke: '#0284C7',
        rimHighlight: 'rgba(255, 255, 255, 0.92)',
        silkscreenStroke: 'rgba(2, 132, 199, 0.26)',
        innerFloorFill: 'rgba(14, 165, 233, 0.06)',
        screwCollarFill: '#0284C7',
        copperPlaneColor: '#38BDF8',
        hasEdgeGoldFingers: false,
      };
    }
    return {
      kind: 'software-glass',
      topFill: '#0E2238',
      subZoneTopFill: '#132D47',
      leftWallFill: '#0A1A2B',
      rightWallFill: '#07121F',
      wallStroke: 'rgba(56, 189, 248, 0.5)',
      rimHighlight: 'rgba(186, 230, 253, 0.38)',
      silkscreenStroke: 'rgba(56, 189, 248, 0.24)',
      innerFloorFill: 'rgba(14, 165, 233, 0.09)',
      screwCollarFill: '#0369A1',
      copperPlaneColor: '#38BDF8',
      hasEdgeGoldFingers: false,
    };
  }

  const isStackedCubePcb = entity.visualArchetype === 'hbf-cube';

  if (isStackedCubePcb) {
    if (!isDark) {
      return {
        kind: 'teal-stacked',
        topFill: `url(#${ISO_SHADER_IDS.pcbLightTealTop}) #D1FAE5`,
        subZoneTopFill: '#CCFBF1',
        leftWallFill: `url(#${ISO_SHADER_IDS.pcbLightTealLeft}) #5EEAD4`,
        rightWallFill: `url(#${ISO_SHADER_IDS.pcbLightTealRight}) #14B8A6`,
        wallStroke: '#0D9488',
        rimHighlight: 'rgba(255, 255, 255, 0.88)',
        silkscreenStroke: 'rgba(13, 148, 136, 0.26)',
        innerFloorFill: 'rgba(20, 184, 166, 0.08)',
        screwCollarFill: '#64748B',
        copperPlaneColor: '#0D9488',
        hasEdgeGoldFingers: false,
      };
    }
    return {
      kind: 'teal-stacked',
      topFill: `url(#${ISO_SHADER_IDS.pcbDarkTealTop}) #113A35`,
      subZoneTopFill: '#154741',
      leftWallFill: `url(#${ISO_SHADER_IDS.pcbDarkTealLeft}) #0C2926`,
      rightWallFill: `url(#${ISO_SHADER_IDS.pcbDarkTealRight}) #081B19`,
      wallStroke: 'rgba(20, 184, 166, 0.5)',
      rimHighlight: 'rgba(94, 234, 212, 0.4)',
      silkscreenStroke: 'rgba(94, 234, 212, 0.22)',
      innerFloorFill: 'rgba(8, 27, 25, 0.32)',
      screwCollarFill: '#090D14',
      copperPlaneColor: '#14B8A6',
      hasEdgeGoldFingers: false,
    };
  }

  const isStoragePcb =
    /\b(nand|hbf|media|storage|placement|namespace|soc-root|protocol-controller|flash|hard-drive|hard-disk|database|layers|square-stack|ecc|capacitor|power|thermal)\b/.test(
      tokens,
    );

  if (isStoragePcb) {
    if (!isDark) {
      return {
        kind: 'emerald-storage',
        topFill: `url(#${ISO_SHADER_IDS.pcbLightMintTop}) #DCF7E8`,
        subZoneTopFill: '#CBEFD9',
        leftWallFill: `url(#${ISO_SHADER_IDS.pcbLightMintLeft}) #74CA9E`,
        rightWallFill: `url(#${ISO_SHADER_IDS.pcbLightMintRight}) #49A678`,
        wallStroke: '#3D9469',
        rimHighlight: 'rgba(255, 255, 255, 0.85)',
        silkscreenStroke: 'rgba(4, 120, 87, 0.24)',
        innerFloorFill: 'rgba(16, 185, 129, 0.08)',
        screwCollarFill: '#64748B',
        copperPlaneColor: '#D97706',
        hasEdgeGoldFingers: true,
      };
    }
    return {
      kind: 'emerald-storage',
      topFill: `url(#${ISO_SHADER_IDS.pcbTop}) #133E29`,
      subZoneTopFill: '#174A31',
      leftWallFill: `url(#${ISO_SHADER_IDS.pcbLeft}) #0C2A1C`,
      rightWallFill: `url(#${ISO_SHADER_IDS.pcbRight}) #071B12`,
      wallStroke: 'rgba(15, 23, 42, 0.88)',
      rimHighlight: 'rgba(110, 231, 183, 0.36)',
      silkscreenStroke: 'rgba(110, 231, 183, 0.2)',
      innerFloorFill: 'rgba(7, 26, 17, 0.28)',
      screwCollarFill: '#090D14',
      copperPlaneColor: '#D97706',
      hasEdgeGoldFingers: true,
    };
  }

  const isMezzaninePcb =
    /\b(bmc|management|security|crypto|attestation|policy|session|shield|lock|key|radio|gauge)\b/.test(
      tokens,
    ) ||
    (entity.planeTags.length === 1 &&
      (entity.planeTags[0] === 'oob-management' || entity.planeTags[0] === 'security-crypto'));

  if (isMezzaninePcb) {
    if (!isDark) {
      return {
        kind: 'slate-mezzanine',
        topFill: `url(#${ISO_SHADER_IDS.pcbLightLavenderTop}) #ECEAF9`,
        subZoneTopFill: '#DFDCF5',
        leftWallFill: `url(#${ISO_SHADER_IDS.pcbLightLavenderLeft}) #B0A6E3`,
        rightWallFill: `url(#${ISO_SHADER_IDS.pcbLightLavenderRight}) #8B7EC9`,
        wallStroke: '#7C6FBD',
        rimHighlight: 'rgba(255, 255, 255, 0.85)',
        silkscreenStroke: 'rgba(109, 40, 217, 0.2)',
        innerFloorFill: 'rgba(139, 92, 246, 0.07)',
        screwCollarFill: '#64748B',
        copperPlaneColor: '#D97706',
        hasEdgeGoldFingers: false,
      };
    }
    return {
      kind: 'slate-mezzanine',
      topFill: `url(#${ISO_SHADER_IDS.pcbSlateTop}) #202634`,
      subZoneTopFill: '#272F40',
      leftWallFill: '#141923',
      rightWallFill: '#0C0F17',
      wallStroke: 'rgba(15, 23, 42, 0.88)',
      rimHighlight: 'rgba(148, 163, 184, 0.38)',
      silkscreenStroke: 'rgba(148, 163, 184, 0.2)',
      innerFloorFill: 'rgba(8, 12, 20, 0.26)',
      screwCollarFill: '#090D14',
      copperPlaneColor: '#F59E0B',
      hasEdgeGoldFingers: false,
    };
  }

  if (!isDark) {
    return {
      kind: 'navy-motherboard',
      topFill: `url(#${ISO_SHADER_IDS.pcbLightTitaniumTop}) #E8EFF7`,
      subZoneTopFill: '#DCE6F2',
      leftWallFill: `url(#${ISO_SHADER_IDS.pcbLightTitaniumLeft}) #B2C3D8`,
      rightWallFill: `url(#${ISO_SHADER_IDS.pcbLightTitaniumRight}) #8CA2BD`,
      wallStroke: '#7B93B0',
      rimHighlight: 'rgba(255, 255, 255, 0.9)',
      silkscreenStroke: 'rgba(71, 85, 105, 0.22)',
      innerFloorFill: 'rgba(148, 163, 184, 0.14)',
      screwCollarFill: '#64748B',
      copperPlaneColor: '#D97706',
      hasEdgeGoldFingers: false,
    };
  }

  return {
    kind: 'navy-motherboard',
    topFill: `url(#${ISO_SHADER_IDS.pcbNavyTop}) #1E2533`,
    subZoneTopFill: '#232B3B',
    leftWallFill: `url(#${ISO_SHADER_IDS.pcbNavyLeft}) #131823`,
    rightWallFill: `url(#${ISO_SHADER_IDS.pcbNavyRight}) #0C1018`,
    wallStroke: 'rgba(15, 23, 42, 0.88)',
    rimHighlight: 'rgba(148, 163, 184, 0.38)',
    silkscreenStroke: 'rgba(148, 163, 184, 0.2)',
    innerFloorFill: 'rgba(8, 12, 20, 0.26)',
    screwCollarFill: '#090D14',
    copperPlaneColor: '#D97706',
    hasEdgeGoldFingers: false,
  };
}

/**
 * Semantic CAD callout dot & live packet dot color matching the CAD Studio LIVE DATA PATHS legend.
 */
export function resolveCadPacketColor(
  plane: PlaneId,
  medium?: InterconnectMedium,
): { dot: string; core: string; glow: string } {
  if (plane === 'security-crypto') {
    return { dot: '#7C3AED', core: '#EDE9FE', glow: 'rgba(124, 58, 237, 0.65)' };
  }
  if (plane === 'oob-management' || medium === 'sideband-oob') {
    return { dot: '#D97706', core: '#FEF08A', glow: 'rgba(217, 119, 6, 0.65)' };
  }
  if (medium === 'flash-channel' || medium === 'die-interposer') {
    return { dot: '#059669', core: '#D1FAE5', glow: 'rgba(5, 150, 105, 0.64)' };
  }
  if (plane === 'control-admin' || medium === 'software-ipc') {
    return { dot: '#DB2777', core: '#FBCFE8', glow: 'rgba(219, 39, 119, 0.65)' };
  }
  if (plane === 'mutation-fault') {
    return { dot: '#EA580C', core: '#FED7AA', glow: 'rgba(234, 88, 12, 0.65)' };
  }
  if (medium === 'memory-bus' || medium === 'on-die-crossbar') {
    return { dot: '#0891B2', core: '#CFFAFE', glow: 'rgba(8, 145, 178, 0.64)' };
  }
  return { dot: '#2563EB', core: '#DBEAFE', glow: 'rgba(37, 99, 235, 0.65)' };
}

export interface IsoSvgDefsProps {
  theme: 'light' | 'dark';
}

export const IsoSvgDefs: React.FC<IsoSvgDefsProps> = React.memo(({ theme }) => {
  const isDark = theme === 'dark';

  return (
    <defs data-iso-shaders={theme}>
      {/* Brushed Aluminum / Nickel Stepped IHS Heatspreader (HOST CPU / FCBGA) */}
      <linearGradient id={ISO_SHADER_IDS.nickelTop} x1="8%" y1="6%" x2="92%" y2="94%">
        <stop offset="0%" stopColor={isDark ? '#E5EBF3' : '#F8FAFC'} />
        <stop offset="38%" stopColor={isDark ? '#CBD5E1' : '#E2E8F0'} />
        <stop offset="68%" stopColor={isDark ? '#D6DFE9' : '#EEF2F7'} />
        <stop offset="100%" stopColor={isDark ? '#94A3B8' : '#CBD5E1'} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.nickelLeft} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#B8C4D4' : '#CBD5E1'} />
        <stop offset="100%" stopColor={isDark ? '#64748B' : '#94A3B8'} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.nickelRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#8695A8' : '#94A3B8'} />
        <stop offset="100%" stopColor={isDark ? '#475569' : '#64748B'} />
      </linearGradient>

      {/* Extruded Brushed Aluminum Fins */}
      <linearGradient id={ISO_SHADER_IDS.heatsinkTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#CBD5E1' : '#F1F5F9'} />
        <stop offset="52%" stopColor={isDark ? '#94A3B8' : '#CBD5E1'} />
        <stop offset="100%" stopColor={isDark ? '#758599' : '#94A3B8'} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.heatsinkLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#94A3B8" />
        <stop offset="100%" stopColor="#64748B" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.heatsinkRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#64748B" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.heatsinkValley} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#3E4A5B' : '#94A3B8'} />
        <stop offset="100%" stopColor={isDark ? '#1E2633' : '#64748B'} />
      </linearGradient>

      {/* Light-Theme Satin Slate-Titanium / Gunmetal IC Package (ZERO pitch-black!) */}
      <linearGradient id={ISO_SHADER_IDS.icLightTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#5B6B82" />
        <stop offset="50%" stopColor="#475569" />
        <stop offset="100%" stopColor="#384456" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.icLightLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#475569" />
        <stop offset="100%" stopColor="#334155" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.icLightRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#334155" />
        <stop offset="100%" stopColor="#1E293B" />
      </linearGradient>

      {/* Dark-Theme Matte-Black Molded Epoxy BGA / QFN / 3D NAND IC Package */}
      <linearGradient id={ISO_SHADER_IDS.epoxyBlackTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#262F3D" />
        <stop offset="48%" stopColor="#171D27" />
        <stop offset="100%" stopColor="#0E1219" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.epoxyBlackLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#19202B" />
        <stop offset="100%" stopColor="#0B0E14" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.epoxyBlackRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#10151D" />
        <stop offset="100%" stopColor="#05070B" />
      </linearGradient>

      {/* Silicon & Tensor Die */}
      <linearGradient id={ISO_SHADER_IDS.siliconTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#2A3444' : '#4E5E74'} />
        <stop offset="50%" stopColor={isDark ? '#18202C' : '#3B485B'} />
        <stop offset="100%" stopColor={isDark ? '#0E131B' : '#2C3748'} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.siliconLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#1A2230' : '#3E4C5F'} />
        <stop offset="100%" stopColor={isDark ? '#090D14' : '#2A3444'} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.siliconRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#101620' : '#303B4C'} />
        <stop offset="100%" stopColor={isDark ? '#030509' : '#1E293B'} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.tensorDieTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#334155" />
        <stop offset="35%" stopColor="#1E293B" />
        <stop offset="70%" stopColor="#1E3A8A" />
        <stop offset="100%" stopColor="#172554" />
      </linearGradient>

      {/* Light-Theme Brushed Titanium / Ceramic-Slate Host Motherboard PCB */}
      <linearGradient id={ISO_SHADER_IDS.pcbLightTitaniumTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#EDF3F9" />
        <stop offset="52%" stopColor="#E4ECF5" />
        <stop offset="100%" stopColor="#D6E1EE" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbLightTitaniumLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#BDD0E4" />
        <stop offset="100%" stopColor="#A6B9D0" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbLightTitaniumRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#98AEC8" />
        <stop offset="100%" stopColor="#8298B3" />
      </linearGradient>

      {/* Light-Theme Satin Mint-Emerald Enterprise SSD / Storage PCB */}
      <linearGradient id={ISO_SHADER_IDS.pcbLightMintTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#E3F9EE" />
        <stop offset="52%" stopColor="#D1F3E0" />
        <stop offset="100%" stopColor="#BBEAD1" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbLightMintLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#82D3A8" />
        <stop offset="100%" stopColor="#67C092" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbLightMintRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#58B486" />
        <stop offset="100%" stopColor="#419B6E" />
      </linearGradient>

      {/* Light-Theme Satin Pewter-Lavender OOB / Security Mezzanine PCB */}
      <linearGradient id={ISO_SHADER_IDS.pcbLightLavenderTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F1EFFB" />
        <stop offset="52%" stopColor="#E6E3F8" />
        <stop offset="100%" stopColor="#D8D4F5" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbLightLavenderLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#BCB3EA" />
        <stop offset="100%" stopColor="#A499DD" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbLightLavenderRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#978BD3" />
        <stop offset="100%" stopColor="#8073BE" />
      </linearGradient>

      {/* Light-Theme Satin Teal-Mint 3D-Stacked Interposer Cube PCB */}
      <linearGradient id={ISO_SHADER_IDS.pcbLightTealTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#E6FFFA" />
        <stop offset="52%" stopColor="#D1FAE5" />
        <stop offset="100%" stopColor="#99F6E4" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbLightTealLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#5EEAD4" />
        <stop offset="100%" stopColor="#2DD4BF" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbLightTealRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#14B8A6" />
        <stop offset="100%" stopColor="#0D9488" />
      </linearGradient>

      {/* Dark-Theme Deep Teal 3D-Stacked Interposer Cube PCB */}
      <linearGradient id={ISO_SHADER_IDS.pcbDarkTealTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#164A43" />
        <stop offset="52%" stopColor="#113A35" />
        <stop offset="100%" stopColor="#0B2926" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbDarkTealLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#0E302C" />
        <stop offset="100%" stopColor="#081E1C" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbDarkTealRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#09201E" />
        <stop offset="100%" stopColor="#041110" />
      </linearGradient>

      {/* Holographic Glass Diagonal Specular Sheen */}
      <linearGradient id={ISO_SHADER_IDS.glassSpecularSheen} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.24 : 0.44} />
        <stop offset="28%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.05 : 0.10} />
        <stop offset="52%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.16 : 0.30} />
        <stop offset="72%" stopColor="#FFFFFF" stopOpacity={0} />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.08 : 0.16} />
      </linearGradient>

      {/* Virtualization Frosted Violet Glass (VMs / Hypervisors / VF Slices) */}
      <linearGradient id={ISO_SHADER_IDS.virtGlassTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#7C3AED' : '#DDD6FE'} stopOpacity={isDark ? 0.42 : 0.88} />
        <stop offset="55%" stopColor={isDark ? '#6D28D9' : '#C4B5FD'} stopOpacity={isDark ? 0.34 : 0.78} />
        <stop offset="100%" stopColor={isDark ? '#4C1D95' : '#A78BFA'} stopOpacity={isDark ? 0.46 : 0.82} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.virtGlassLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#6D28D9' : '#A78BFA'} stopOpacity={isDark ? 0.52 : 0.84} />
        <stop offset="100%" stopColor={isDark ? '#3B0764' : '#7C3AED'} stopOpacity={isDark ? 0.62 : 0.88} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.virtGlassRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#4C1D95' : '#8B5CF6'} stopOpacity={isDark ? 0.58 : 0.86} />
        <stop offset="100%" stopColor={isDark ? '#2E1065' : '#6D28D9'} stopOpacity={isDark ? 0.68 : 0.9} />
      </linearGradient>

      {/* Container Corrugated Teal-Indigo Cargo Finish */}
      <linearGradient id={ISO_SHADER_IDS.containerTealTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#2DD4BF' : '#5EEAD4'} />
        <stop offset="52%" stopColor={isDark ? '#0D9488' : '#14B8A6'} />
        <stop offset="100%" stopColor={isDark ? '#0F766E' : '#0D9488'} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.containerTealLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#0F766E' : '#0D9488'} />
        <stop offset="100%" stopColor={isDark ? '#115E59' : '#0F766E'} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.containerTealRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#115E59' : '#0F766E'} />
        <stop offset="100%" stopColor={isDark ? '#042F2E' : '#115E59'} />
      </linearGradient>

      {/* Application Process Frosted Sky Glass */}
      <linearGradient id={ISO_SHADER_IDS.appGlassTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#38BDF8' : '#E0F2FE'} stopOpacity={isDark ? 0.36 : 0.94} />
        <stop offset="55%" stopColor={isDark ? '#0284C7' : '#BAE6FD'} stopOpacity={isDark ? 0.28 : 0.86} />
        <stop offset="100%" stopColor={isDark ? '#0369A1' : '#7DD3FC'} stopOpacity={isDark ? 0.38 : 0.88} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.appGlassLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#0284C7' : '#7DD3FC'} stopOpacity={isDark ? 0.46 : 0.86} />
        <stop offset="100%" stopColor={isDark ? '#0C4A6E' : '#38BDF8'} stopOpacity={isDark ? 0.56 : 0.9} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.appGlassRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#0369A1' : '#38BDF8'} stopOpacity={isDark ? 0.52 : 0.88} />
        <stop offset="100%" stopColor={isDark ? '#082F49' : '#0284C7'} stopOpacity={isDark ? 0.62 : 0.92} />
      </linearGradient>

      {/* OS Kernel Ring-0 Cyan-Teal Glass Slab */}
      <linearGradient id={ISO_SHADER_IDS.kernelTealTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#22D3EE' : '#CFFAFE'} stopOpacity={isDark ? 0.36 : 0.94} />
        <stop offset="55%" stopColor={isDark ? '#0891B2' : '#A5F3FC'} stopOpacity={isDark ? 0.3 : 0.86} />
        <stop offset="100%" stopColor={isDark ? '#0E7490' : '#67E8F9'} stopOpacity={isDark ? 0.4 : 0.88} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.kernelTealLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#0891B2' : '#67E8F9'} stopOpacity={isDark ? 0.48 : 0.88} />
        <stop offset="100%" stopColor={isDark ? '#164E63' : '#22D3EE'} stopOpacity={isDark ? 0.58 : 0.9} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.kernelTealRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#0E7490' : '#22D3EE'} stopOpacity={isDark ? 0.54 : 0.88} />
        <stop offset="100%" stopColor={isDark ? '#083344' : '#0891B2'} stopOpacity={isDark ? 0.64 : 0.92} />
      </linearGradient>

      {/* Light-Theme Satin Emerald Chip Package Interposer */}
      <linearGradient id={ISO_SHADER_IDS.interposerLightGreenTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#3B9B72" />
        <stop offset="100%" stopColor="#267352" />
      </linearGradient>

      {/* Dark-Theme Matte Navy-Charcoal Host Motherboard PCB */}
      <linearGradient id={ISO_SHADER_IDS.pcbNavyTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#252D3D" />
        <stop offset="52%" stopColor="#1D2432" />
        <stop offset="100%" stopColor="#151B26" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbNavyLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#171D29" />
        <stop offset="100%" stopColor="#0E121B" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbNavyRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#10151E" />
        <stop offset="100%" stopColor="#080B10" />
      </linearGradient>

      {/* Dark-Theme Deep Matte Emerald Solder-Mask Enterprise SSD / Storage PCB */}
      <linearGradient id={ISO_SHADER_IDS.pcbTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#184C32' : '#358F68'} />
        <stop offset="52%" stopColor={isDark ? '#133E29' : '#2A7A57'} />
        <stop offset="100%" stopColor={isDark ? '#0D2D1D' : '#1F6345'} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#103623' : '#256E4E'} />
        <stop offset="100%" stopColor={isDark ? '#092014' : '#1B553B'} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.pcbRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#0B2618' : '#1D593E'} />
        <stop offset="100%" stopColor={isDark ? '#05140C' : '#14422D'} />
      </linearGradient>

      {/* Dark-Theme Matte Slate Mezzanine PCB */}
      <linearGradient id={ISO_SHADER_IDS.pcbSlateTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#283040" />
        <stop offset="100%" stopColor="#191F2B" />
      </linearGradient>

      {/* 24K Gold Contact Fingers & Pins */}
      <linearGradient id={ISO_SHADER_IDS.goldTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="45%" stopColor="#FBBF24" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.goldLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FCD34D" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.goldRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#D97706" />
        <stop offset="100%" stopColor="#78350F" />
      </linearGradient>

      {/* Burnished Copper Microstrip & Heatpipes */}
      <linearGradient id={ISO_SHADER_IDS.copperTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FDBA74" />
        <stop offset="45%" stopColor="#EA580C" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.copperLeft} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#EA580C" />
        <stop offset="100%" stopColor="#9A3412" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.copperRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#C2410C" />
        <stop offset="100%" stopColor="#6C210A" />
      </linearGradient>

      {/* SMD Amber-Yellow Tantalum Capacitors & Cylindrical PLP */}
      <linearGradient id={ISO_SHADER_IDS.tantalumTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FDE047" />
        <stop offset="50%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.amberCylinder} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#92400E" />
        <stop offset="28%" stopColor="#F59E0B" />
        <stop offset="42%" stopColor="#FEF08A" />
        <stop offset="72%" stopColor="#D97706" />
        <stop offset="100%" stopColor="#78350F" />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.capSilverTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="55%" stopColor="#CBD5E1" />
        <stop offset="100%" stopColor="#94A3B8" />
      </linearGradient>

      {/* M3 Cylindrical Stainless Mounting Screw Head */}
      <linearGradient id={ISO_SHADER_IDS.m3ScrewTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={isDark ? '#94A3B8' : '#F8FAFC'} />
        <stop offset="50%" stopColor={isDark ? '#64748B' : '#CBD5E1'} />
        <stop offset="100%" stopColor={isDark ? '#334155' : '#94A3B8'} />
      </linearGradient>

      {/* Translucent 3D Wafer-Glass Cutaway Cube & Active Wordline Tier */}
      <linearGradient id={ISO_SHADER_IDS.waferGlassTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#BAE6FD" stopOpacity={0.68} />
        <stop offset="48%" stopColor="#38BDF8" stopOpacity={0.42} />
        <stop offset="100%" stopColor="#0284C7" stopOpacity={0.48} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.waferGlassLeft} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#38BDF8" stopOpacity={0.52} />
        <stop offset="100%" stopColor="#0369A1" stopOpacity={0.58} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.waferGlassRight} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#0284C7" stopOpacity={0.55} />
        <stop offset="100%" stopColor="#1E3A8A" stopOpacity={0.65} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.waferActiveTop} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F0F9FF" stopOpacity={0.95} />
        <stop offset="45%" stopColor="#38BDF8" stopOpacity={0.88} />
        <stop offset="100%" stopColor="#0284C7" stopOpacity={0.85} />
      </linearGradient>

      {/* Subtle Directional CAD Studio Lighting Sheen */}
      <linearGradient id={ISO_SHADER_IDS.plinthSheen} x1="10%" y1="4%" x2="88%" y2="94%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.14 : 0.35} />
        <stop offset="48%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.03 : 0.08} />
        <stop offset="100%" stopColor="#000000" stopOpacity={isDark ? 0.18 : 0.04} />
      </linearGradient>
      <linearGradient id={ISO_SHADER_IDS.zoneBoardSheen} x1="8%" y1="0%" x2="92%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.08 : 0.38} />
        <stop offset="50%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.01 : 0.06} />
        <stop offset="100%" stopColor="#0F172A" stopOpacity={isDark ? 0.22 : 0.04} />
      </linearGradient>

      {/* Soft Radial Ambient-Occlusion Contact Shadow on PCB Deck */}
      <radialGradient id={ISO_SHADER_IDS.pedestalAo} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#0F172A" stopOpacity={isDark ? 0.65 : 0.2} />
        <stop offset="60%" stopColor="#0F172A" stopOpacity={isDark ? 0.3 : 0.08} />
        <stop offset="100%" stopColor="#0F172A" stopOpacity={0} />
      </radialGradient>

      {/* Crisp Ambient-Occlusion Shadow Filter */}
      <filter id={ISO_SHADER_IDS.aoDropFilter} x="-18%" y="-18%" width="136%" height="142%">
        <feDropShadow
          dx="0"
          dy={isDark ? '4' : '3'}
          stdDeviation={isDark ? '3.5' : '2.6'}
          floodColor="#0F172A"
          floodOpacity={isDark ? '0.56' : '0.16'}
        />
      </filter>

      {/* Neon Packet Dot Glow Filter */}
      <filter id={ISO_SHADER_IDS.ledGlowFilter} x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation="1.8" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>

      {/* Directional I/O Trace & Spec Lens Halo Glow Filter */}
      <filter id={ISO_SHADER_IDS.traceGlowFilter} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.8" />
      </filter>

      {/* L3 Silicon Die-Floorplan Lithography Reticle Pattern (Isometric 2:1 Micro-Grid) */}
      <pattern
        id={ISO_SHADER_IDS.siliconDieReticle}
        width="17.32"
        height="10"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M 0 5 L 8.66 0 L 17.32 5 L 8.66 10 Z"
          fill="none"
          stroke={isDark ? 'rgba(148, 163, 184, 0.17)' : 'rgba(241, 245, 249, 0.24)'}
          strokeWidth="0.55"
        />
        <path
          d="M 4.33 2.5 L 12.99 7.5 M 12.99 2.5 L 4.33 7.5"
          fill="none"
          stroke={isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(203, 213, 225, 0.16)'}
          strokeWidth="0.4"
        />
        <circle
          cx="8.66"
          cy="5"
          r="0.55"
          fill={isDark ? 'rgba(125, 211, 252, 0.25)' : 'rgba(255, 255, 255, 0.34)'}
        />
      </pattern>

      {/* L3 High-Density SRAM / DRAM Bitcell Array Pattern (Isometric Wordline/Bitline Matrix) */}
      <pattern
        id={ISO_SHADER_IDS.sramBitcellGrid}
        width="13.86"
        height="8"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M 0 4 L 6.93 0 L 13.86 4 L 6.93 8 Z"
          fill="none"
          stroke={isDark ? 'rgba(56, 189, 248, 0.22)' : 'rgba(2, 132, 199, 0.22)'}
          strokeWidth="0.55"
        />
        <path
          d="M 3.46 2 L 10.39 6 M 3.46 6 L 10.39 2"
          fill="none"
          stroke={isDark ? 'rgba(14, 165, 233, 0.16)' : 'rgba(14, 165, 233, 0.18)'}
          strokeWidth="0.45"
        />
        <rect
          x="6.2"
          y="3.3"
          width="1.45"
          height="1.45"
          fill={isDark ? 'rgba(186, 230, 253, 0.24)' : 'rgba(2, 132, 199, 0.22)'}
        />
      </pattern>

      {/* L3 Copper Redistribution Layer (RDL) Micro-Trace Pattern with Gold Micro-Vias */}
      <pattern
        id={ISO_SHADER_IDS.copperRdlTraces}
        width="20.78"
        height="12"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M 0 6 L 10.39 0 M 10.39 12 L 20.78 6 M 0 6 L 10.39 12 M 10.39 0 L 20.78 6"
          fill="none"
          stroke={isDark ? 'rgba(245, 158, 11, 0.22)' : 'rgba(217, 119, 6, 0.24)'}
          strokeWidth="0.6"
        />
        <path
          d="M 3.46 4 L 13.86 10 M 6.93 2 L 17.32 8"
          fill="none"
          stroke={isDark ? 'rgba(251, 191, 36, 0.14)' : 'rgba(180, 83, 9, 0.16)'}
          strokeWidth="0.45"
        />
        <circle
          cx="10.39"
          cy="6"
          r="0.75"
          fill={isDark ? 'rgba(251, 191, 36, 0.36)' : 'rgba(217, 119, 6, 0.34)'}
        />
      </pattern>
    </defs>
  );
});

IsoSvgDefs.displayName = 'IsoSvgDefs';
