import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import cadSpritesSource from '../src/components/iso/cadHardwareSprites.ts?raw';
import isoBlockSource from '../src/components/iso/IsoBlock.tsx?raw';
import isoZoneSource from '../src/components/iso/IsoZone.tsx?raw';
import isoLegendSource from '../src/components/iso/IsoLegend.tsx?raw';
import {
  CAD_HARDWARE_SPRITES,
  resolveBlockCadSprite,
  resolveZoneCadSprite,
} from '../src/components/iso/cadHardwareSprites';
import {
  ENTITY_TYPE_BADGE_STYLES,
  IsoBlock,
  isNonPhysicalVisualKind,
  resolveEntityVisualKind,
} from '../src/components/iso/IsoBlock';
import { IsoLegend } from '../src/components/iso/IsoLegend';
import { IsoZone } from '../src/components/iso/IsoZone';
import {
  computeUnifiedSinglePageLayout,
  resolveEffectiveLayerKind,
  type IsoLayoutNode,
} from '../src/layout/elkIsoLayout';
import { loadAtlasRegistry } from '../src/registry/loader';
import {
  PlaneIdValues,
  type ArchitecturalLayerKind,
  type Entity,
  type PlaneId,
} from '../src/schema/atlas';

const NON_PHYSICAL_LAYER_KINDS = new Set<ArchitecturalLayerKind>([
  'software-plane',
  'protocol-plane',
  'logical-plane',
  'compliance-plane',
]);

function buildEntityMap(entities: Entity[]): Map<string, Entity> {
  return new Map(entities.map((e) => [e.id, e]));
}

function makeSyntheticNode(
  entity: Entity,
  overrides: Partial<IsoLayoutNode> = {},
): IsoLayoutNode {
  return {
    entity,
    kind: 'block',
    depth: 2,
    rect: { x: 40, y: 40, width: 140, height: 100 },
    isometricDepth: 12,
    isoTopFace: [
      { x: 0, y: 0 },
      { x: 80, y: 40 },
      { x: 0, y: 80 },
      { x: -80, y: 40 },
    ],
    isoLeftFace: [
      { x: -80, y: 40 },
      { x: 0, y: 80 },
      { x: 0, y: 92 },
      { x: -80, y: 52 },
    ],
    isoRightFace: [
      { x: 0, y: 80 },
      { x: 80, y: 40 },
      { x: 80, y: 52 },
      { x: 0, y: 92 },
    ],
    topPath: 'M 0 0 L 80 40 L 0 80 L -80 40 Z',
    leftPath: 'M -80 40 L 0 80 L 0 92 L -80 52 Z',
    rightPath: 'M 0 80 L 80 40 L 80 52 L 0 92 Z',
    centerIso: { x: 0, y: 40 },
    headerAnchorIso: { x: 0, y: 12 },
    painterOrder: 1,
    hasVisibleChildren: false,
    totalDescendantCount: 0,
    directChildCount: 0,
    internalLinkCount: 0,
    isCollapsed: false,
    visibleParentId: entity.parentId,
    previewChildren: [],
    isUnifiedBlock: true,
    sheetBand: 'hardware',
    layerKind: entity.layerKind,
    elevationTier: entity.elevationTier ?? 0,
    isFloatingGlassPlane: false,
    anchorTargets: [],
    floatingLiftPx: 0,
    ...overrides,
  };
}

describe('CAD hardware sprites & Physical vs Non-Physical visual distinction', () => {
  const dataset = loadAtlasRegistry();
  const byId = buildEntityMap(dataset.entities);

  it('never resolves a hardware CAD sprite for ANY non-physical or physicalAnchorIds-backed entity across the entire registry', () => {
    const nonPhysicalCategories = new Set([
      'firmware-engine',
      'background-engine',
      'firmware-unit',
    ]);

    let checkedNonPhysicalCount = 0;

    for (const ent of dataset.entities) {
      const effectiveLayerKind = resolveEffectiveLayerKind(ent, byId);
      const isNonPhysical =
        (effectiveLayerKind !== undefined && NON_PHYSICAL_LAYER_KINDS.has(effectiveLayerKind)) ||
        nonPhysicalCategories.has(ent.category) ||
        (Array.isArray(ent.physicalAnchorIds) && ent.physicalAnchorIds.length > 0);

      if (isNonPhysical) {
        checkedNonPhysicalCount += 1;
        expect(
          resolveBlockCadSprite(ent),
          `resolveBlockCadSprite(${ent.id}) must be null (category=${ent.category}, anchors=${ent.physicalAnchorIds?.length ?? 0})`,
        ).toBeNull();
        expect(
          resolveBlockCadSprite(ent, { effectiveLayerKind }),
          `resolveBlockCadSprite(${ent.id}, { effectiveLayerKind: ${effectiveLayerKind} }) must be null`,
        ).toBeNull();
        expect(
          resolveZoneCadSprite(ent, { effectiveLayerKind }),
          `resolveZoneCadSprite(${ent.id}, { effectiveLayerKind: ${effectiveLayerKind} }) must be null`,
        ).toBeNull();
      }
    }

    expect(checkedNonPhysicalCount).toBeGreaterThan(60);
  });

  it('never pastes full-board CAD sprites onto internal on-die silicon IP blocks', () => {
    const onDieIpBlocks = [
      'ssd-host-frontend',
      'ssd-axi-noc-crossbar',
      'ssd-embedded-cores',
      'ssd-ecc-ldpc-engine',
      'ssd-nand-channel-ctrl',
      'ssd-nor-spi-boot',
      'host-cpu-core',
      'rc-host-bridge',
      'pcie-edsff-connector',
      'ssd-ftl-engine',
      'ssd-gc-wear-leveling',
      'ssd-l2p-mapping-table',
    ];

    const fullBoardSpriteKeys = new Set([
      'ssd-controller-soc',
      'host-server-board',
      'pcie-fabric-switch',
    ]);

    for (const id of onDieIpBlocks) {
      const ent = byId.get(id);
      expect(ent, `entity ${id} must exist in registry`).toBeDefined();
      const sprite = resolveBlockCadSprite(ent!, {
        effectiveLayerKind: resolveEffectiveLayerKind(ent!, byId),
      });
      expect(
        sprite,
        `on-die / non-discrete block "${id}" must return null (got ${sprite?.key})`,
      ).toBeNull();
      if (sprite) {
        expect(fullBoardSpriteKeys.has(sprite.key)).toBe(false);
      }
    }
  });

  it('retains accurate discrete hardware CAD sprites for true discrete physical modules & folded root pads', () => {
    expect(resolveBlockCadSprite(byId.get('host-dram-memory')!)?.key).toBe('dram-dimm');
    expect(resolveBlockCadSprite(byId.get('ssd-dram-write-buffer')!)?.key).toBe('dram-dimm');
    expect(resolveBlockCadSprite(byId.get('ssd-pmic-plp-hw')!)?.key).toBe('capacitor-pmic');
    expect(resolveBlockCadSprite(byId.get('nand-package')!)?.key).toBe('nand-3d-stack');
    expect(resolveBlockCadSprite(byId.get('hbf-core-nand-stack')!)?.key).toBe('nand-3d-stack');
    expect(resolveBlockCadSprite(byId.get('pcie-switch-domain')!)?.key).toBe('pcie-fabric-switch');

    // Band B model-spec override always suppresses hardware sprites
    expect(
      resolveBlockCadSprite(byId.get('ssd-dram-write-buffer')!, { sheetBand: 'model-spec' }),
    ).toBeNull();

    // Folded root chassis / interconnect pads still resolve full-board sprites
    expect(resolveZoneCadSprite(byId.get('host-system')!)?.key).toBe('host-server-board');
    expect(resolveZoneCadSprite(byId.get('pcie-interconnect-root')!)?.key).toBe('pcie-fabric-switch');
    expect(resolveZoneCadSprite(byId.get('ssd-soc-platform')!)?.key).toBe('ssd-controller-soc');
    expect(resolveZoneCadSprite(byId.get('hbf-cube-device')!)?.key).toBe('nand-3d-stack');
    expect(Object.keys(CAD_HARDWARE_SPRITES)).toHaveLength(6);
  });

  it('classifies FTL / GC firmware as FW (never HW) and Band B protocol / logical / compliance entities as PROTO / LOGICAL / SPEC', () => {
    const gcEnt = byId.get('ssd-gc-wear-leveling')!;
    const ftlEnt = byId.get('ssd-ftl-engine')!;
    const l2pEnt = byId.get('ssd-l2p-mapping-table')!;

    for (const fwEnt of [gcEnt, ftlEnt, l2pEnt]) {
      const meta = resolveEntityVisualKind(fwEnt, {
        layerKind: resolveEffectiveLayerKind(fwEnt, byId),
      });
      expect(meta.kind, `${fwEnt.id} kind`).toBe('firmware-sw');
      expect(meta.typeBadge, `${fwEnt.id} badge`).toBe('FW');
      expect(isNonPhysicalVisualKind(meta.kind)).toBe(true);
    }

    // Protocol-plane entities -> PROTO (except explicit secondary-controller virtualization -> VIRT)
    for (const protoId of ['nvme-controller', 'nvme-admin-sq', 'nvme-bar0-registers', 'nvme-cmb-pmr']) {
      const ent = byId.get(protoId)!;
      const meta = resolveEntityVisualKind(ent, {
        layerKind: 'protocol-plane',
        sheetBand: 'model-spec',
      });
      expect(meta.kind, `${protoId} kind`).toBe('protocol-model');
      expect(meta.typeBadge, `${protoId} badge`).toBe('PROTO');
      expect(isNonPhysicalVisualKind(meta.kind)).toBe(true);
    }

    // Logical-plane entities -> LOGICAL (including nvme-namespace!)
    for (const logicalId of [
      'nvme-domain',
      'nvme-endurance-group',
      'nvme-namespace',
      'nvme-fdp-subsystem',
    ]) {
      const ent = byId.get(logicalId)!;
      const meta = resolveEntityVisualKind(ent, {
        layerKind: 'logical-plane',
        sheetBand: 'model-spec',
      });
      expect(meta.kind, `${logicalId} kind`).toBe('logical-model');
      expect(meta.typeBadge, `${logicalId} badge`).toBe('LOGICAL');
      expect(isNonPhysicalVisualKind(meta.kind)).toBe(true);
    }

    // Compliance-plane entities -> SPEC (firmware-unit stays FW)
    for (const specId of [
      'ocp-telemetry-engine',
      'ocp-smart-extended-c0',
      'ocp-plp-capacitor-ctrl',
      'nvme-mi-endpoint',
      'tcg-locking-sp',
    ]) {
      const ent = byId.get(specId)!;
      const meta = resolveEntityVisualKind(ent, {
        layerKind: 'compliance-plane',
        sheetBand: 'model-spec',
      });
      expect(meta.kind, `${specId} kind`).toBe('spec-policy');
      expect(meta.typeBadge, `${specId} badge`).toBe('SPEC');
      expect(isNonPhysicalVisualKind(meta.kind)).toBe(true);
    }

    // Physical on-die silicon blocks stay HW / MEM
    expect(
      resolveEntityVisualKind(byId.get('ssd-host-frontend')!, { layerKind: 'physical-chassis' })
        .typeBadge,
    ).toBe('HW');
    expect(
      resolveEntityVisualKind(byId.get('ssd-ecc-ldpc-engine')!, { layerKind: 'physical-chassis' })
        .typeBadge,
    ).toBe('HW');
    expect(
      resolveEntityVisualKind(byId.get('ssd-dram-write-buffer')!, { layerKind: 'physical-chassis' })
        .typeBadge,
    ).toBe('MEM');

    // Every EntityTypeBadgeCode has crisp light + dark styling
    for (const code of ['HW', 'MEM', 'SW', 'FW', 'VIRT', 'PROTO', 'LOGICAL', 'SPEC'] as const) {
      const style = ENTITY_TYPE_BADGE_STYLES[code];
      expect(style).toBeDefined();
      expect(style.code).toBe(code);
      expect(style.lightBg.length).toBeGreaterThan(0);
      expect(style.darkBg.length).toBeGreaterThan(0);
    }
  });

  it('renders non-physical blocks as dashed frosted-glass plates with anchor posts & ZERO hardware PCB sprites', () => {
    const commonBlockProps = {
      theme: 'light' as const,
      isActive: false,
      isFocused: false,
      isSelected: false,
      isHovered: false,
      isMutated: false,
      isDimmed: false,
      showCadSprites: true,
      showCalloutLabels: true,
      cadViewPreset: 'isometric' as const,
      onSelect: () => {},
      onHoverChange: () => {},
    };

    const gcEnt = byId.get('ssd-gc-wear-leveling')!;
    const gcSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoBlock, {
          ...commonBlockProps,
          node: makeSyntheticNode(gcEnt, { layerKind: 'software-plane', sheetBand: 'hardware' }),
        }),
      ),
    );
    expect(gcSvg).toContain('data-non-physical="true"');
    expect(gcSvg).toContain('data-type-badge="FW"');
    expect(gcSvg).toContain('data-iso-ui="non-physical-glass-fw"');
    expect(gcSvg).toContain('data-iso-ui="non-physical-anchor-posts"');
    expect(gcSvg).toContain('stroke-dasharray="4 2.5"');
    expect(gcSvg).not.toContain('data-cad-sprite=');

    const protoSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoBlock, {
          ...commonBlockProps,
          node: makeSyntheticNode(byId.get('nvme-admin-sq')!, {
            layerKind: 'protocol-plane',
            sheetBand: 'model-spec',
          }),
        }),
      ),
    );
    expect(protoSvg).toContain('data-non-physical="true"');
    expect(protoSvg).toContain('data-type-badge="PROTO"');
    expect(protoSvg).toContain('data-iso-ui="non-physical-glass-proto"');
    expect(protoSvg).not.toContain('data-cad-sprite=');

    const logicalSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoBlock, {
          ...commonBlockProps,
          node: makeSyntheticNode(byId.get('nvme-namespace')!, {
            layerKind: 'logical-plane',
            sheetBand: 'model-spec',
          }),
        }),
      ),
    );
    expect(logicalSvg).toContain('data-non-physical="true"');
    expect(logicalSvg).toContain('data-type-badge="LOGICAL"');
    expect(logicalSvg).toContain('data-iso-ui="non-physical-glass-logical"');
    expect(logicalSvg).not.toContain('data-cad-sprite=');

    const specSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoBlock, {
          ...commonBlockProps,
          node: makeSyntheticNode(byId.get('ocp-telemetry-engine')!, {
            layerKind: 'compliance-plane',
            sheetBand: 'model-spec',
          }),
        }),
      ),
    );
    expect(specSvg).toContain('data-non-physical="true"');
    expect(specSvg).toContain('data-type-badge="SPEC"');
    expect(specSvg).toContain('data-iso-ui="non-physical-glass-spec"');
    expect(specSvg).not.toContain('data-cad-sprite=');

    // Physical on-die block renders silicon die package (HW, no data-non-physical, no full-board sprite)
    const frontendSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoBlock, {
          ...commonBlockProps,
          node: makeSyntheticNode(byId.get('ssd-host-frontend')!, {
            layerKind: 'physical-chassis',
            sheetBand: 'hardware',
          }),
        }),
      ),
    );
    expect(frontendSvg).toContain('data-type-badge="HW"');
    expect(frontendSvg).not.toContain('data-non-physical="true"');
    expect(frontendSvg).not.toContain('data-cad-sprite=');
  });

  it('renders catch-all virtual-instance entities (virt-guest-kernel & virt-bare-metal-tenant) as floating violet frosted glass with ZERO silicon/epoxy IC fallthrough', () => {
    const commonBlockProps = {
      isActive: false,
      isFocused: false,
      isSelected: false,
      isHovered: false,
      isMutated: false,
      isDimmed: false,
      showCadSprites: true,
      showCalloutLabels: true,
      cadViewPreset: 'isometric' as const,
      onSelect: () => {},
      onHoverChange: () => {},
    };

    for (const virtId of ['virt-guest-kernel', 'virt-bare-metal-tenant'] as const) {
      const ent = byId.get(virtId);
      expect(ent, `${virtId} must exist in registry`).toBeDefined();

      for (const theme of ['light', 'dark'] as const) {
        const svg = renderToStaticMarkup(
          React.createElement(
            'svg',
            null,
            React.createElement(IsoBlock, {
              ...commonBlockProps,
              theme,
              node: makeSyntheticNode(ent!, {
                layerKind: resolveEffectiveLayerKind(ent!, byId),
                sheetBand: 'hardware',
              }),
            }),
          ),
        );

        expect(svg, `${virtId} (${theme}) badge`).toContain('data-type-badge="VIRT"');
        expect(svg, `${virtId} (${theme}) non-physical`).toContain('data-non-physical="true"');
        expect(svg, `${virtId} (${theme}) violet glass capsule`).toContain(
          'data-iso-ui="non-physical-glass-virt"',
        );
        expect(svg, `${virtId} (${theme}) anchor posts`).toContain(
          'data-iso-ui="non-physical-anchor-posts"',
        );
        expect(svg, `${virtId} (${theme}) dashed border`).toContain('stroke-dasharray="4 3"');
        expect(svg, `${virtId} (${theme}) no CAD sprite`).not.toContain('data-cad-sprite=');
        expect(svg, `${virtId} (${theme}) no dark epoxy fallthrough`).not.toContain(
          'iso-shader-epoxy-black-top',
        );
        expect(svg, `${virtId} (${theme}) no light IC fallthrough`).not.toContain(
          'iso-shader-ic-light-top',
        );
        expect(svg, `${virtId} (${theme}) no nickel IHS fallthrough`).not.toContain(
          'iso-shader-nickel-top',
        );
        expect(svg, `${virtId} (${theme}) no silicon die floorplan`).not.toContain(
          'silicon-die-floorplan',
        );
      }
    }
  });

  it('renders expanded non-physical subzones (e.g. FTL Engine) as translucent frosted glass with FIRMWARE tag and zero PCB screws', () => {
    const ftlEnt = byId.get('ssd-ftl-engine')!;
    const ftlZoneNode = makeSyntheticNode(ftlEnt, {
      kind: 'zone',
      depth: 2,
      rect: { x: 20, y: 20, width: 220, height: 140 },
      hasVisibleChildren: true,
      isUnifiedZone: true,
      isUnifiedBlock: false,
      layerKind: 'software-plane',
      sheetBand: 'hardware',
    });

    const ftlZoneSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoZone, {
          node: ftlZoneNode,
          theme: 'light',
          isActive: false,
          isFocused: false,
          isSelected: false,
          isHovered: false,
          isMutated: false,
          isDimmed: false,
          showCadSprites: true,
          showCalloutLabels: true,
          cadViewPreset: 'isometric',
          onSelect: () => {},
          onDrillDown: () => {},
          onHoverChange: () => {},
        }),
      ),
    );

    expect(ftlZoneSvg).toContain('data-non-physical="true"');
    expect(ftlZoneSvg).toContain('data-glass-substrate="true"');
    expect(ftlZoneSvg).toContain('data-zone-plane-tag="FIRMWARE"');
    expect(ftlZoneSvg).toContain('>FIRMWARE</text>');
    expect(ftlZoneSvg).toContain('stroke-dasharray="6 3.5"');
    expect(ftlZoneSvg).not.toContain('iso-shader-m3-screw-top');
    expect(ftlZoneSvg).not.toContain('iso-shader-pcb-light-mint-top');
    expect(ftlZoneSvg).not.toContain('data-cad-sprite=');

    // Unified expanded SSD layout also propagates non-physical layerKind cleanly
    const expandedSsd = computeUnifiedSinglePageLayout({
      entities: dataset.entities,
      buses: dataset.buses,
      zoomEntityId: null,
      activePlanes: PlaneIdValues as unknown as PlaneId[],
      expandedZoneIds: ['ssd-soc-platform'],
    });
    const gcLayoutBlock = expandedSsd.blocks.find((b) => b.entity.id === 'ssd-gc-wear-leveling');
    expect(gcLayoutBlock).toBeDefined();
    expect(gcLayoutBlock!.layerKind).toBe('software-plane');
    expect(
      resolveBlockCadSprite(gcLayoutBlock!.entity, {
        sheetBand: gcLayoutBlock!.sheetBand,
        effectiveLayerKind: gcLayoutBlock!.layerKind ?? gcLayoutBlock!.entity.layerKind,
      }),
    ).toBeNull();
  });

  it('renders IsoLegend with distinct Physical Hardware (Solid) vs Non-Physical Layers (Dashed Glass) badges', () => {
    const html = renderToStaticMarkup(
      React.createElement(IsoLegend, {
        theme: 'light',
        isOpen: true,
        onOpenChange: () => {},
      }),
    );

    expect(html).toContain('data-iso-ui="legend-3-line-styles"');
    expect(html).toContain('data-iso-ui="legend-physical-types"');
    expect(html).toContain('data-iso-ui="legend-non-physical-types"');
    for (const code of ['HW', 'MEM', 'SW', 'FW', 'VIRT', 'PROTO', 'LOGICAL', 'SPEC']) {
      expect(html).toContain(`>${code}<`);
    }
  });

  it('renders flat 2D code cards with runs-on hardware anchor pins and embedded memory-region stripes inside MEM chips', () => {
    const commonProps = {
      theme: 'light' as const,
      isActive: false,
      isFocused: false,
      isSelected: false,
      isHovered: true,
      isMutated: false,
      isDimmed: false,
      showCadSprites: true,
      showCalloutLabels: true,
      cadViewPreset: 'isometric' as const,
      onSelect: () => {},
      onHoverChange: () => {},
    };

    const nvmeDrv = byId.get('host-nvme-driver')!;
    const codeSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoBlock, {
          ...commonProps,
          hardwareAnchorLabel: 'Server Motherboard',
          node: makeSyntheticNode(nvmeDrv, { layerKind: 'software-plane', sheetBand: 'hardware' }),
        }),
      ),
    );
    expect(codeSvg).toContain('data-flat-code-card="true"');
    expect(codeSvg).toContain('data-iso-ui="runs-on-anchor"');
    expect(codeSvg).toContain('Server Motherbo');

    const dram = byId.get('host-dram-memory')!;
    const memSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoBlock, {
          ...commonProps,
          embeddedMemoryRegions: [
            { id: 'r1', label: 'SQ/CQ Rings', color: '#0284C7' },
            { id: 'r2', label: 'Page Cache', color: '#7C3AED' },
          ],
          node: makeSyntheticNode(dram, { layerKind: 'physical-chassis', sheetBand: 'hardware' }),
        }),
      ),
    );
    expect(memSvg).toContain('data-iso-ui="embedded-memory-regions"');
    expect(memSvg).not.toContain('data-flat-code-card="true"');
  });

  it('keeps owned isometric visual components 100% domain-agnostic (zero <foreignObject> and zero hardcoded entity IDs)', () => {
    const ownedFiles: Array<{ relPath: string; src: string }> = [
      { relPath: 'src/components/iso/cadHardwareSprites.ts', src: cadSpritesSource },
      { relPath: 'src/components/iso/IsoBlock.tsx', src: isoBlockSource },
      { relPath: 'src/components/iso/IsoZone.tsx', src: isoZoneSource },
      { relPath: 'src/components/iso/IsoLegend.tsx', src: isoLegendSource },
    ];
    const entityIds = dataset.entities.map((e) => e.id);

    for (const { relPath, src } of ownedFiles) {
      expect(src, `${relPath} must contain zero <foreignObject>`).not.toMatch(/<foreignObject/i);

      for (const id of entityIds) {
        const singleQuoted = `'${id}'`;
        const doubleQuoted = `"${id}"`;
        expect(src, `${relPath} must not hardcode entity ID ${singleQuoted}`).not.toContain(
          singleQuoted,
        );
        expect(src, `${relPath} must not hardcode entity ID ${doubleQuoted}`).not.toContain(
          doubleQuoted,
        );
      }
    }
  });
});
