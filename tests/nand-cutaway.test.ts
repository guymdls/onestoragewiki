import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import nandHierarchySource from '../src/lib/nandHierarchy.ts?raw';
import nandCutawayComponentSource from '../src/components/nand/NandHierarchy3DCutaway.tsx?raw';
import nandCutawayIndexSource from '../src/components/nand/index.ts?raw';
import nandSimulatorSource from '../src/components/nand/NandPhysicsSimulator.tsx?raw';
import isoCanvasSource from '../src/components/iso/IsoCanvas.tsx?raw';
import {
  NandHierarchy3DCutawayCard,
  NandHierarchy3DCutawaySvg,
  NandPhysicsSimulator,
  NAND_SIM_FDP_GC_MATRIX,
  NAND_SIM_OPS,
  NAND_SIM_OP_IDS,
  NAND_SIM_PAGE_MATRIX,
  NAND_SIM_TIMING_RANGES,
  TLC_VTH_STATES,
  computeIllustrativeWaf,
  getNandSimAssetPath,
  getNandSimPageMatrix,
  getNextNandSimOp,
  getVthHighlight,
} from '../src/components/nand';
import {
  deriveNandArraySpecPill,
  detectPhysicalNandArray,
  getTierDisplayMetrics,
  type NandTierRole,
} from '../src/lib/nandHierarchy';
import { loadAtlasRegistry } from '../src/registry/loader';
import type { BusLink, Entity } from '../src/schema/atlas';

function makeSyntheticEntity(
  overrides: Partial<Entity> & Pick<Entity, 'id' | 'category' | 'parentId'>,
): Entity {
  return {
    name: `Synthetic ${overrides.id}`,
    shortLabel: overrides.id,
    planeTags: ['in-band-data'],
    zoneColor: '#0D9488',
    iconType: 'layers',
    summary: `Synthetic media tier ${overrides.id}.`,
    deepDetails: 'Synthetic test fixture.',
    specOverlays: [
      {
        specName: 'Synthetic Flash Spec v1.2',
        sectionRef: 'Sec. 2.1',
        requirementLevel: 'mandatory',
        fieldsOrRegisters: [],
        notes: 'Test note.',
        sourceCitation: 'Synthetic Flash Spec v1.2 Sec. 2.1',
      },
    ],
    sourceCitation: 'Synthetic Flash Spec v1.2',
    ...overrides,
  };
}

describe('detectPhysicalNandArray on live Atlas registry', () => {
  const dataset = loadAtlasRegistry();

  it('detects the physical 3D NAND array under the SSD chassis root with all 6 distinct tiers and 5 mediaEntityIds', () => {
    const detected = detectPhysicalNandArray(dataset.entities, dataset.buses);
    expect(detected).not.toBeNull();
    const nand = detected!;

    // Must anchor to the physical SSD chassis root, never the logical NVMe hierarchy
    expect(nand.hostChassisRootId).toBe('ssd-soc-platform');
    expect(nand.hostChassisRootId).not.toBe('nvme-storage-hierarchy');
    expect(nand.mediaRootId).toBe('nand-package');

    // mediaEntityIds holds ONLY the 5 media subtree entities (package..page), NOT channelEntity
    expect(nand.mediaEntityIds.size).toBe(5);
    expect(nand.channelEntity).not.toBeNull();
    expect(nand.channelEntity!.id).toBe('ssd-nand-channel-ctrl');
    expect(nand.mediaEntityIds.has(nand.channelEntity!.id)).toBe(false);
    expect(nand.mediaEntityIds.has(nand.hostChassisRootId)).toBe(false);

    // Incoming flash-channel bus connects channelEntity -> mediaRoot
    expect(nand.busFromController).not.toBeNull();
    expect(nand.busFromController!.medium).toBe('flash-channel');
    expect(nand.busFromController!.fromEntityId).toBe(nand.channelEntity!.id);
    expect(nand.busFromController!.toEntityId).toBe(nand.mediaRootId);

    // All 6 canonical roles present in ascending depth order 0..5 with distinct entities
    const expectedRoles: NandTierRole[] = [
      'channel',
      'package',
      'die',
      'plane',
      'block',
      'page',
    ];
    expect(nand.tiers.map((t) => t.role)).toEqual(expectedRoles);
    expect(nand.tiers.map((t) => t.depthIndex)).toEqual([0, 1, 2, 3, 4, 5]);

    const distinctEntityIds = new Set(nand.tiers.map((t) => t.entity.id));
    expect(distinctEntityIds.size).toBe(6);

    for (const role of expectedRoles) {
      const tier = nand.tierByRole[role];
      expect(tier, `missing tierByRole.${role}`).toBeDefined();
      expect(tier!.label.trim().length).toBeGreaterThan(0);
      expect(tier!.subtitle.trim().length).toBeGreaterThan(0);
      expect(tier!.isBypassed).toBe(false);
    }

    // Dynamic Source-of-Truth spec pill extracts real spec + bus standard without hardcoding
    const specPill = deriveNandArraySpecPill(nand);
    expect(specPill.length).toBeGreaterThan(3);
    expect(specPill).toContain('ONFI 5.1');
    expect(specPill).toContain('Inside SSDs');

    // Metric/spec extractor returns non-empty values for every tier
    for (const tier of nand.tiers) {
      expect(getTierDisplayMetrics(tier.entity, 2).length).toBeGreaterThan(0);
    }
  });

  it('never false-matches nvme-storage-hierarchy or hbf-cube-device subtrees', () => {
    const collectSubtree = (rootId: string): Entity[] => {
      const byParent = new Map<string | null, Entity[]>();
      for (const e of dataset.entities) {
        const list = byParent.get(e.parentId) ?? [];
        list.push(e);
        byParent.set(e.parentId, list);
      }
      const out: Entity[] = [];
      const root = dataset.entities.find((e) => e.id === rootId);
      if (!root) return out;
      const queue: Entity[] = [root];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        out.push(cur);
        for (const ch of byParent.get(cur.id) ?? []) queue.push(ch);
      }
      return out;
    };

    const nvmeHierarchyOnly = collectSubtree('nvme-storage-hierarchy');
    expect(nvmeHierarchyOnly.length).toBeGreaterThanOrEqual(5);
    expect(
      nvmeHierarchyOnly.filter((e) => e.visualArchetype === 'nand-3d-stack').length,
    ).toBeGreaterThanOrEqual(4);
    expect(detectPhysicalNandArray(nvmeHierarchyOnly, dataset.buses)).toBeNull();

    const hbfOnly = collectSubtree('hbf-cube-device');
    expect(hbfOnly.length).toBeGreaterThan(0);
    expect(detectPhysicalNandArray(hbfOnly, dataset.buses)).toBeNull();
  });

  it('propagates bypassedEntityIds accurately onto detected tiers', () => {
    const firstPass = detectPhysicalNandArray(dataset.entities, dataset.buses)!;
    const bypassed = new Set<string>([
      firstPass.tierByRole.block!.entity.id,
      firstPass.tierByRole.page!.entity.id,
    ]);
    const secondPass = detectPhysicalNandArray(dataset.entities, dataset.buses, bypassed)!;
    expect(secondPass.tierByRole.channel!.isBypassed).toBe(false);
    expect(secondPass.tierByRole.package!.isBypassed).toBe(false);
    expect(secondPass.tierByRole.block!.isBypassed).toBe(true);
    expect(secondPass.tierByRole.page!.isBypassed).toBe(true);
  });
});

describe('detectPhysicalNandArray domain-agnostic synthetic behavior', () => {
  it('detects arbitrary custom IDs purely from schema hierarchy and bus/category metadata', () => {
    const entities: Entity[] = [
      makeSyntheticEntity({
        id: 'chassis-alpha',
        category: 'device-chassis',
        parentId: null,
        layerKind: 'physical-chassis',
        visualArchetype: 'controller-asic',
      }),
      makeSyntheticEntity({
        id: 'phy-beta',
        category: 'flash-channel-ctrl',
        parentId: 'chassis-alpha',
        visualArchetype: 'connector-phy',
      }),
      makeSyntheticEntity({
        id: 'tier-pkg',
        category: 'media-package',
        parentId: 'chassis-alpha',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 'tier-die',
        category: 'media-die',
        parentId: 'tier-pkg',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 'tier-plane',
        category: 'media-plane',
        parentId: 'tier-die',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 'tier-block',
        category: 'media-block',
        parentId: 'tier-plane',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 'tier-page',
        category: 'media-page',
        parentId: 'tier-block',
        visualArchetype: 'nand-3d-stack',
      }),
    ];

    const buses: BusLink[] = [
      {
        id: 'link-beta-pkg',
        fromEntityId: 'phy-beta',
        toEntityId: 'tier-pkg',
        plane: 'in-band-data',
        label: 'DDR Flash Link',
        protocolLayers: ['Toggle 5.0'],
        interconnectType: 'Toggle 5.0 DDR',
        medium: 'flash-channel',
        summary: 'Synthetic DDR flash channel.',
        specOverlays: [],
        sourceCitation: 'Synthetic Flash Spec v1.2',
      },
    ];

    const detected = detectPhysicalNandArray(entities, buses);
    expect(detected).not.toBeNull();
    expect(detected!.hostChassisRootId).toBe('chassis-alpha');
    expect(detected!.mediaRootId).toBe('tier-pkg');
    expect(detected!.channelEntity?.id).toBe('phy-beta');
    expect(detected!.busFromController?.id).toBe('link-beta-pkg');
    expect(detected!.mediaEntityIds).toEqual(
      new Set(['tier-pkg', 'tier-die', 'tier-plane', 'tier-block', 'tier-page']),
    );
    expect(detected!.tiers.map((t) => `${t.role}:${t.entity.id}`)).toEqual([
      'channel:phy-beta',
      'package:tier-pkg',
      'die:tier-die',
      'plane:tier-plane',
      'block:tier-block',
      'page:tier-page',
    ]);

    // Also detects channel purely by flash-channel bus even if category does not match regex
    const renamedCatEntities = entities.map((e) =>
      e.id === 'phy-beta' ? { ...e, category: 'generic-phy' } : e,
    );
    const byBusOnly = detectPhysicalNandArray(renamedCatEntities, buses);
    expect(byBusOnly?.channelEntity?.id).toBe('phy-beta');

    // Also detects channel purely by category regex even when no buses are provided
    const byCategoryOnly = detectPhysicalNandArray(entities, []);
    expect(byCategoryOnly?.channelEntity?.id).toBe('phy-beta');
    expect(byCategoryOnly?.busFromController).toBeNull();
  });

  it('rejects logical-plane roots, non-media categories, and shallow chains (< depth 4)', () => {
    const logicalEntities: Entity[] = [
      makeSyntheticEntity({
        id: 'logical-root',
        category: 'storage-root',
        parentId: null,
        layerKind: 'logical-plane',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 'l-1',
        category: 'media-package',
        parentId: 'logical-root',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 'l-2',
        category: 'media-die',
        parentId: 'l-1',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 'l-3',
        category: 'media-plane',
        parentId: 'l-2',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 'l-4',
        category: 'media-block',
        parentId: 'l-3',
        visualArchetype: 'nand-3d-stack',
      }),
    ];
    expect(detectPhysicalNandArray(logicalEntities, [])).toBeNull();

    const shallowEntities: Entity[] = [
      makeSyntheticEntity({
        id: 'phys-root',
        category: 'soc-root',
        parentId: null,
        layerKind: 'physical-chassis',
      }),
      makeSyntheticEntity({
        id: 's-1',
        category: 'media-package',
        parentId: 'phys-root',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 's-2',
        category: 'media-die',
        parentId: 's-1',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 's-3',
        category: 'media-block',
        parentId: 's-2',
        visualArchetype: 'nand-3d-stack',
      }),
    ];
    expect(detectPhysicalNandArray(shallowEntities, [])).toBeNull();

    const nonMediaCategoryEntities: Entity[] = [
      makeSyntheticEntity({
        id: 'phys-root-2',
        category: 'soc-root',
        parentId: null,
        layerKind: 'physical-chassis',
      }),
      makeSyntheticEntity({
        id: 'n-1',
        category: 'storage-group',
        parentId: 'phys-root-2',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 'n-2',
        category: 'storage-group',
        parentId: 'n-1',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 'n-3',
        category: 'storage-group',
        parentId: 'n-2',
        visualArchetype: 'nand-3d-stack',
      }),
      makeSyntheticEntity({
        id: 'n-4',
        category: 'storage-group',
        parentId: 'n-3',
        visualArchetype: 'nand-3d-stack',
      }),
    ];
    expect(detectPhysicalNandArray(nonMediaCategoryEntities, [])).toBeNull();
  });
});

describe('NandHierarchy3DCutawaySvg & NandHierarchy3DCutawayCard pure-SVG rendering', () => {
  const dataset = loadAtlasRegistry();
  const nand = detectPhysicalNandArray(dataset.entities, dataset.buses)!;

  it('renders crisp native SVG with all 6 interactive tiers in both light and dark themes and zero foreignObject', () => {
    for (const theme of ['light', 'dark'] as const) {
      const svgMarkup = renderToStaticMarkup(
        React.createElement(
          'svg',
          { viewBox: '0 0 640 420' },
          React.createElement(NandHierarchy3DCutawaySvg, {
            nand,
            x: 0,
            y: 0,
            width: 620,
            height: 420,
            theme,
            selectedEntityId: nand.tierByRole.block!.entity.id,
            hoveredEntityId: nand.tierByRole.plane!.entity.id,
            activeEntityIds: new Set([nand.tierByRole.channel!.entity.id]),
            focusEntityId: nand.tierByRole.die!.entity.id,
            mutatedEntityIds: new Set([nand.tierByRole.page!.entity.id]),
            onSelectEntity: () => {},
            onHoverEntity: () => {},
          }),
        ),
      );

      expect(svgMarkup).not.toMatch(/foreignObject/i);
      expect(svgMarkup).toContain('3D NAND FLASH ARRAY');
      expect(svgMarkup).toContain('Click any tier to inspect');
      expect(svgMarkup).toContain('LUN 0');
      expect(svgMarkup).toContain('4-Plane IPR');
      expect(svgMarkup).toContain('WL0');
      expect(svgMarkup).toContain('WL231');
      expect(svgMarkup).toContain('4K Sector 0');
      expect(svgMarkup).toContain('4K Sector 3');
      expect(svgMarkup).toContain('LDPC Parity + OOB');

      for (const tier of nand.tiers) {
        expect(svgMarkup).toContain(`data-nand-tier="${tier.role}"`);
        expect(svgMarkup).toContain(`data-entity-id="${tier.entity.id}"`);
      }
    }

    const cardMarkup = renderToStaticMarkup(
      React.createElement(NandHierarchy3DCutawayCard, {
        nand,
        theme: 'light',
        selectedEntityId: null,
        onSelectEntity: () => {},
      }),
    );
    expect(cardMarkup).toContain('data-nand-cutaway="card"');
    expect(cardMarkup).toContain('viewBox="0 0 640 420"');
    expect(cardMarkup).not.toMatch(/foreignObject/i);
  });
});

describe('domain-agnosticism and hygiene guards for NAND cutaway modules', () => {
  const dataset = loadAtlasRegistry();
  const modules: Array<{ name: string; content: string }> = [
    { name: 'src/lib/nandHierarchy.ts', content: nandHierarchySource },
    { name: 'src/components/nand/NandHierarchy3DCutaway.tsx', content: nandCutawayComponentSource },
    { name: 'src/components/nand/index.ts', content: nandCutawayIndexSource },
    { name: 'src/components/nand/NandPhysicsSimulator.tsx', content: nandSimulatorSource },
  ];

  it('contains zero hardcoded entity, bus, flow, or configurator option IDs', () => {
    const allRegistryIds = new Set<string>();
    for (const e of dataset.entities) allRegistryIds.add(e.id);
    for (const b of dataset.buses) allRegistryIds.add(b.id);
    for (const f of dataset.flows) allRegistryIds.add(f.id);
    if (dataset.stackConfigurator) {
      for (const layer of dataset.stackConfigurator.layers) {
        allRegistryIds.add(layer.id);
        for (const opt of layer.options) {
          allRegistryIds.add(opt.id);
        }
      }
    }

    for (const { name, content } of modules) {
      for (const id of allRegistryIds) {
        const quotedHit =
          content.includes(`'${id}'`) ||
          content.includes(`"${id}"`) ||
          content.includes(`\`${id}\``);
        expect(
          quotedHit,
          `Hardcoded registry ID "${id}" found in ${name}`,
        ).toBe(false);
      }
    }
  });

  it('contains zero foreignObject elements and zero forbidden or privacy strings', () => {
    const forbiddenTerms = [
      ['/Users/', 'guymedalsi'].join(''),
      ['8608', '0760'].join(''),
      ['drive.', 'google.com'].join(''),
      ['iso', 'flow'].join(''),
      ['foss', 'flow'].join(''),
      ['CX', 'L'].join(''),
      ['NVMe-', 'oF'].join(''),
      ['Full ', 'Atlas'].join(''),
      ['Show ', 'All'].join(''),
      ['3D ', 'Labs'].join(''),
    ];

    for (const { name, content } of modules) {
      expect(content, `${name} must not contain foreignObject`).not.toMatch(/foreignObject/i);
      for (const term of forbiddenTerms) {
        expect(
          content.toLowerCase().includes(term.toLowerCase()),
          `Forbidden string detected in ${name}`,
        ).toBe(false);
      }
    }
  });
});

describe('NandPhysicsSimulator — Cell & GC simulator driven by Blender renders', () => {
  const dataset = loadAtlasRegistry();
  const nand = detectPhysicalNandArray(dataset.entities, dataset.buses)!;

  it('exposes the 5 operations in cycle order with timing keys and wraps the play cycle', () => {
    expect(NAND_SIM_OP_IDS).toEqual(['idle', 'program', 'read', 'gc', 'erase']);
    expect(NAND_SIM_OPS.map((o) => o.label)).toEqual([
      'Idle',
      'Program (tPROG)',
      'Read (tR)',
      'GC Relocation',
      'Block Erase (tBERS)',
    ]);
    expect(NAND_SIM_OPS.map((o) => o.timingKey)).toEqual([null, 'tPROG', 'tR', null, 'tBERS']);
    expect(getNextNandSimOp('idle')).toBe('program');
    expect(getNextNandSimOp('gc')).toBe('erase');
    expect(getNextNandSimOp('erase')).toBe('idle');
    expect(NAND_SIM_TIMING_RANGES).toEqual({
      tR: '~35–90 µs',
      tPROG: '~0.3–3 ms',
      tBERS: '~3–15 ms',
    });
  });

  it('resolves the 5 Blender render asset paths under the Vite base URL', () => {
    for (const op of NAND_SIM_OP_IDS) {
      const path = getNandSimAssetPath(op);
      expect(path).toBe(`${import.meta.env.BASE_URL}cad-sprites/nand-sim/nand-state-${op}.png`);
      expect(path.endsWith(`cad-sprites/nand-sim/nand-state-${op}.png`)).toBe(true);
    }
  });

  it('computes the illustrative WAF from the page matrix: standard LBA > 1, FDP reclaim unit = 1', () => {
    const std = computeIllustrativeWaf(NAND_SIM_PAGE_MATRIX.gc.victim);
    expect(std).toEqual({ victimPages: 6, relocatedPages: 2, hostPages: 4, nandPages: 6, waf: 1.5 });
    expect(std.waf).toBeGreaterThan(1);

    const fdp = computeIllustrativeWaf(NAND_SIM_FDP_GC_MATRIX.victim);
    expect(fdp.relocatedPages).toBe(0);
    expect(fdp.waf).toBe(1);

    expect(getNandSimPageMatrix('gc', 'fdp')).toBe(NAND_SIM_FDP_GC_MATRIX);
    expect(getNandSimPageMatrix('gc', 'standard')).toBe(NAND_SIM_PAGE_MATRIX.gc);
    expect(getNandSimPageMatrix('erase', 'fdp')).toBe(NAND_SIM_PAGE_MATRIX.erase);
    expect(computeIllustrativeWaf(['valid', 'valid']).waf).toBe(Number.POSITIVE_INFINITY);
  });

  it('mirrors the render page states per op on 6 wordlines', () => {
    for (const op of NAND_SIM_OP_IDS) {
      expect(NAND_SIM_PAGE_MATRIX[op].victim).toHaveLength(6);
      expect(NAND_SIM_PAGE_MATRIX[op].open).toHaveLength(6);
    }
    expect(NAND_SIM_PAGE_MATRIX.program.victim).toContain('program');
    expect(NAND_SIM_PAGE_MATRIX.read.victim).toContain('read');
    expect(NAND_SIM_PAGE_MATRIX.gc.open.filter((s) => s === 'gc')).toHaveLength(
      NAND_SIM_PAGE_MATRIX.gc.victim.filter((s) => s === 'gc').length,
    );
    expect(NAND_SIM_PAGE_MATRIX.erase.victim.every((s) => s === 'erase')).toBe(true);
  });

  it('tells one monotonic story across the Play cycle (no stale→valid without erase)', () => {
    const m = NAND_SIM_PAGE_MATRIX;
    expect(m.idle).toEqual({
      victim: ['valid', 'valid', 'stale', 'valid', 'free', 'free'],
      open: ['free', 'free', 'free', 'free', 'free', 'free'],
    });
    // Program writes the next free wordline after idle (WL4)
    expect(m.idle.victim.indexOf('free')).toBe(4);
    expect(m.program.victim.indexOf('program')).toBe(4);
    expect(m.program.victim[5]).toBe('free');
    // Read senses WL1 of Block 0; WL4 is now valid; Block 1 untouched
    expect(m.read.victim.indexOf('read')).toBe(1);
    expect(m.read.victim[4]).toBe('valid');
    expect(m.read.open.every((s) => s === 'free')).toBe(true);
    // GC relocates exactly the still-valid WL1 + WL3 into Block 1 WL0-WL1
    expect(m.gc.victim).toEqual(['stale', 'gc', 'stale', 'gc', 'stale', 'stale']);
    expect(m.gc.open).toEqual(['gc', 'gc', 'free', 'free', 'free', 'free']);
    // Erase frees Block 0; relocated pages are valid in Block 1
    expect(m.erase.open).toEqual(['valid', 'valid', 'free', 'free', 'free', 'free']);
    // Pages never go stale → valid/read/gc between consecutive steps (only erase resets)
    const order = ['idle', 'program', 'read', 'gc'] as const;
    for (let i = 1; i < order.length; i += 1) {
      const prev = m[order[i - 1]].victim;
      const next = m[order[i]].victim;
      prev.forEach((s, wl) => {
        if (s === 'stale') expect(next[wl]).toBe('stale');
      });
    }
    expect(NAND_SIM_FDP_GC_MATRIX.open.every((s) => s === 'free')).toBe(true);
    expect(nandSimulatorSource).toContain('next free wordline (WL4)');
    expect(nandSimulatorSource).not.toContain('WL3)');
  });

  it('highlights the TLC Vth strip per op: program shifts right, read shows 7 refs, erase collapses to ER', () => {
    expect(TLC_VTH_STATES.map((s) => s.name)).toEqual(['ER', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7']);
    expect(TLC_VTH_STATES.map((s) => s.gray)).toEqual([
      '111', '110', '100', '000', '010', '011', '001', '101',
    ]);
    // Gray ordering: adjacent states differ by exactly one bit
    for (let i = 1; i < TLC_VTH_STATES.length; i += 1) {
      const a = TLC_VTH_STATES[i - 1].gray;
      const b = TLC_VTH_STATES[i].gray;
      expect([...a].filter((ch, k) => ch !== b[k])).toHaveLength(1);
    }

    const idle = getVthHighlight('idle');
    expect(idle.roles.every((r) => r === 'populated')).toBe(true);
    expect(idle.readRefCount).toBe(0);

    const program = getVthHighlight('program');
    expect(program.shift).toBe('right');
    expect(program.roles[0]).toBe('source');
    expect(program.roles.slice(1).every((r) => r === 'target')).toBe(true);

    const read = getVthHighlight('read');
    expect(read.readRefCount).toBe(7);
    expect(read.roles.every((r) => r === 'sensed')).toBe(true);

    const gc = getVthHighlight('gc');
    expect(gc.readRefCount).toBe(7);
    expect(gc.roles.every((r) => r === 'relocate')).toBe(true);

    const erase = getVthHighlight('erase');
    expect(erase.shift).toBe('collapse');
    expect(erase.roles[0]).toBe('erased');
    expect(erase.roles.slice(1).every((r) => r === 'collapsed')).toBe(true);
  });

  it('stays collapsed by default (calm card) and renders the full simulator when opened', () => {
    const cardMarkup = renderToStaticMarkup(
      React.createElement(NandHierarchy3DCutawayCard, {
        nand,
        theme: 'light',
        selectedEntityId: null,
        onSelectEntity: () => {},
      }),
    );
    expect(cardMarkup).toContain('data-nand-sim-toggle="true"');
    expect(cardMarkup).toContain('Cell &amp; GC Simulator ▸');
    expect(cardMarkup).not.toContain('data-nand-sim-panel');
    expect(cardMarkup).not.toContain('nand-state-');
    expect(cardMarkup).not.toMatch(/\bL[1-4]\b/);

    for (const theme of ['light', 'dark'] as const) {
      const html = renderToStaticMarkup(
        React.createElement(NandPhysicsSimulator, {
          theme,
          nand,
          selectedEntityId: nand.tierByRole.block!.entity.id,
          onSelectEntity: () => {},
          defaultOpen: true,
          defaultOp: 'gc',
        }),
      );
      expect(html).not.toMatch(/foreignObject/i);
      expect(html).toContain('data-nand-sim-panel="true"');
      expect(html).toContain('data-pipeline-no-pan="true"');
      for (const op of NAND_SIM_OP_IDS) {
        expect(html).toContain(`data-nand-sim-frame="${op}"`);
        expect(html).toContain(`cad-sprites/nand-sim/nand-state-${op}.png`);
        expect(html).toContain(`data-nand-sim-op="${op}"`);
      }
      expect(html).toContain('Rendered in Blender 5.3 Cycles');
      expect(html).toContain('typical ranges, vendor-specific');
      expect(html).toContain('Inside Solid State Drives (2nd ed.); vendor datasheets');
      expect(html).toContain('example Gray code; encoding is vendor-specific');
      expect(html).toContain('Standard LBA');
      expect(html).toContain('FDP');
      expect(html).toContain('= 1.50');
      expect((html.match(/data-vth-read-ref=/g) ?? []).length).toBe(7);
      expect(html).not.toMatch(/Reset View/i);
      expect(html).not.toMatch(/\bL[1-7]\b/);
      // Callouts map onto detected tiers (no hardcoded IDs) and reflect the current selection
      for (const role of ['channel', 'die', 'plane', 'block', 'page'] as const) {
        expect(html).toContain(`data-nand-sim-tier="${role}"`);
      }
      expect(html).toContain('aria-pressed="true" aria-label="Block 0 victim"');
    }

    const fdpHtml = renderToStaticMarkup(
      React.createElement(NandPhysicsSimulator, {
        theme: 'dark',
        defaultOpen: true,
        defaultOp: 'gc',
        defaultGcMode: 'fdp',
      }),
    );
    expect(fdpHtml).toContain('= 1.00');
    expect(fdpHtml).toContain('Reclaim unit');

    const eraseHtml = renderToStaticMarkup(
      React.createElement(NandPhysicsSimulator, { theme: 'light', defaultOpen: true, defaultOp: 'erase' }),
    );
    expect(eraseHtml).toContain('data-vth-state="ER" data-vth-role="erased"');
    expect(eraseHtml).toContain('data-vth-state="P7" data-vth-role="collapsed"');
    expect(eraseHtml).not.toContain('data-vth-read-ref=');
  });

  it('is never mounted inside the IsoCanvas SVG and the SVG cutaway has zero foreignObject', () => {
    expect(isoCanvasSource).not.toMatch(/foreignObject/i);
    expect(isoCanvasSource).not.toContain('NandPhysicsSimulator');
    expect(isoCanvasSource).not.toContain('NandHierarchy3DCutawayCard');
    expect(nandCutawayComponentSource).not.toMatch(/foreignObject/i);
    expect(nandSimulatorSource).not.toMatch(/foreignObject/i);
  });
});
