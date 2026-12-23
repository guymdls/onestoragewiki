import { describe, expect, it } from 'vitest';
import pipelineModelSource from '../src/lib/pipelineModel.ts?raw';
import stackPipelineLayoutSource from '../src/layout/stackPipelineLayout.ts?raw';
import stackPipelineCanvasSource from '../src/components/pipeline/StackPipelineCanvas.tsx?raw';
import pipelineStageColumnSource from '../src/components/pipeline/PipelineStageColumn.tsx?raw';
import pipelineNodeCardSource from '../src/components/pipeline/PipelineNodeCard.tsx?raw';
import pipelineEdgeLayerSource from '../src/components/pipeline/PipelineEdgeLayer.tsx?raw';
import { formatCompactCadTracePill } from '../src/components/iso/isoMath';
import {
  EXPANDED_GRID_STAGE_WIDTH,
  MIN_COLLAPSED_STAGE_WIDTH,
  MIN_EXPANDED_STAGE_WIDTH,
  computeStackPipelineLayout,
  type PipelineRect,
} from '../src/layout/stackPipelineLayout';
import {
  DANGLING_SUBTITLE_END_WORDS,
  buildStackPipelineGraph,
  derivePlainSubtitle,
  extractEntityRoleSentence,
  formatPipelineConnectionLabel,
  resolvePipelineStageIdForEntity,
  type PipelineGraph,
} from '../src/lib/pipelineModel';
import {
  encodeStackSelection,
  resolveActiveStackProfile,
  type StackSelection,
} from '../src/lib/stackConfigurator';
import { applyUrlState, parseHash, serializeState } from '../src/lib/urlState';
import { loadAtlasRegistry } from '../src/registry/loader';
import {
  PlaneIdValues,
  type AtlasDataset,
  type BusLink,
  type Entity,
  type PlaneId,
} from '../src/schema/atlas';
import { useAtlasStore } from '../src/store/atlasStore';

const ALL_PLANES = new Set<PlaneId>(PlaneIdValues);

function rectsOverlapStrict(a: PipelineRect, b: PipelineRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

const PROMPT_DANGLING_END_WORDS = new Set([
  'containing',
  'spanning',
  'granting',
  'providing',
  'supporting',
  'exposing',
  'including',
  'integrating',
  'handling',
  'connecting',
  'managing',
  'enabling',
  'using',
  'via',
  'with',
  'for',
  'of',
  'to',
  'in',
  'on',
  'by',
  'from',
  'and',
  'or',
  'the',
  'a',
  'an',
  'that',
  'which',
  'where',
  'into',
  'across',
  'between',
  'through',
  'under',
  'over',
]);

function assertNoDanglingSubtitle(subtitle: string, context: string): void {
  expect(subtitle.trim().length, `${context}: empty subtitle`).toBeGreaterThan(0);
  expect(subtitle.length, `${context}: subtitle "${subtitle}" > 56`).toBeLessThanOrEqual(56);
  expect(subtitle, `${context}: subtitle "${subtitle}" has ellipsis`).not.toMatch(/\.{3}|…/);
  const lastToken = (subtitle.trim().split(/\s+/).pop() ?? '')
    .replace(/[,;:–—-]+$/, '')
    .toLowerCase();
  expect(
    PROMPT_DANGLING_END_WORDS.has(lastToken),
    `${context}: subtitle "${subtitle}" ends with dangling word "${lastToken}"`,
  ).toBe(false);
  expect(
    DANGLING_SUBTITLE_END_WORDS.has(lastToken),
    `${context}: subtitle "${subtitle}" ends with dangling word "${lastToken}"`,
  ).toBe(false);
}

function assertPipelineTextQuality(graph: PipelineGraph, label: string): void {
  const allStages = [...graph.mainStages, ...graph.sidebandStages];
  expect(allStages.length, `${label}: expected non-empty stages`).toBeGreaterThan(0);

  for (const stage of allStages) {
    expect(stage.title.trim().length, `${label}: stage ${stage.id} empty title`).toBeGreaterThan(0);
    assertNoDanglingSubtitle(stage.subtitle, `${label}: stage ${stage.id}`);
    expect(stage.title, `${label}: stage ${stage.id} title has ellipsis`).not.toMatch(/\.{3}|…/);
    expect(stage.hiddenActiveNodeCount).toBe(
      Math.max(0, stage.allActiveNodes.length - stage.visibleNodes.length),
    );

    for (const node of stage.allActiveNodes) {
      expect(node.title.trim().length, `${label}: node ${node.id} empty title`).toBeGreaterThan(0);
      assertNoDanglingSubtitle(node.subtitle, `${label}: node ${node.id}`);
      expect(node.title, `${label}: node ${node.id} title has ellipsis`).not.toMatch(/\.{3}|…/);
    }
  }

  for (const conn of graph.connections) {
    expect(conn.label.trim().length, `${label}: conn ${conn.id} empty label`).toBeGreaterThan(0);
    expect(conn.label, `${label}: conn ${conn.id} label has ellipsis`).not.toMatch(/\.{3}|…/);
    expect(conn.count).toBe(conn.buses.length);
  }
}

describe('extractEntityRoleSentence & derivePlainSubtitle', () => {
  it('splits sentences cleanly without breaking on versions, decimals, filenames, or abbreviations', () => {
    expect(
      extractEntityRoleSentence(
        'Translates virtual addresses (VA) to host physical addresses. Also caches page walks in multi-level TLBs.',
      ),
    ).toEqual({
      firstSentence: 'Translates virtual addresses (VA) to host physical addresses.',
      remainder: 'Also caches page walks in multi-level TLBs.',
    });

    expect(
      extractEntityRoleSentence(
        'Supports e.g. PCIe 6.0 and OCP v2.8 via nvme.ko driver. Enforces strict ordering.',
      ),
    ).toEqual({
      firstSentence: 'Supports e.g. PCIe 6.0 and OCP v2.8 via nvme.ko driver.',
      remainder: 'Enforces strict ordering.',
    });

    expect(
      extractEntityRoleSentence(
        'Implements TCG Core 2.01 / Opal 2.30 over NVMe Security Send/Receive (Protocols 01h/02h)',
      ),
    ).toEqual({
      firstSentence:
        'Implements TCG Core 2.01 / Opal 2.30 over NVMe Security Send/Receive (Protocols 01h/02h)',
      remainder: null,
    });

    expect(extractEntityRoleSentence('   ')).toEqual({
      firstSentence: '',
      remainder: null,
    });
  });

  it('strips verbose boilerplate and derives crisp non-dangling <= 56 char subtitles without ellipsis across every live entity', () => {
    const sampleEntity = (summary: string): Entity => ({
      id: 'sample-block',
      name: 'Sample Hardware Block',
      shortLabel: 'Sample Block',
      category: 'hardware-unit',
      planeTags: ['in-band-data'],
      parentId: null,
      zoneColor: '#2563EB',
      iconType: 'chip',
      summary,
      deepDetails: '',
      specOverlays: [],
      sourceCitation: 'Test Spec 1.0',
    });

    const sub1 = derivePlainSubtitle(
      sampleEntity('Represents the primary host DMA engine that schedules scatter-gather bursts.'),
    );
    expect(sub1).not.toMatch(/^Represents\b/i);
    assertNoDanglingSubtitle(sub1, 'sample-1');

    const sub2 = derivePlainSubtitle(
      sampleEntity('Provides the hardware queue arbitration unit across priority tiers.'),
    );
    expect(sub2).not.toMatch(/^Provides\b/i);
    assertNoDanglingSubtitle(sub2, 'sample-2');

    const sub3 = derivePlainSubtitle(
      sampleEntity('Top user-space execution tier containing general POSIX/io_uring applications and frameworks.'),
    );
    assertNoDanglingSubtitle(sub3, 'sample-containing');
    expect(sub3).not.toMatch(/\bcontaining$/i);

    const dataset = loadAtlasRegistry();
    expect(dataset.entities.length).toBeGreaterThan(50);
    for (const entity of dataset.entities) {
      const sub = derivePlainSubtitle(entity);
      assertNoDanglingSubtitle(sub, `entity "${entity.id}"`);
    }
  });

  it('formats whole-word connection labels without mid-word clipping or dangling trailing tokens across every live bus', () => {
    const makeBus = (interconnectType: string, label = interconnectType): BusLink => ({
      id: 'test-bus',
      fromEntityId: 'a',
      toEntityId: 'b',
      plane: 'in-band-data',
      label,
      interconnectType,
      protocolLayers: ['Test'],
      summary: 'Test link',
      specOverlays: [],
      sourceCitation: 'Test 1.0',
    });

    expect(formatPipelineConnectionLabel(makeBus('Bare-Metal Native Execution Context'), 1)).toBe(
      'Bare-Metal Native',
    );
    expect(formatPipelineConnectionLabel(makeBus('VFIO / iommufd Stage-2 Control IPC'), 1)).toBe(
      'VFIO / iommufd Stage-2',
    );
    expect(formatPipelineConnectionLabel(makeBus('PCIe 6.0 DMA MRd/CplD (SQE & PRP/SGL)'), 1)).toBe(
      'PCIe 6.0 DMA MRd/CplD',
    );
    expect(
      formatPipelineConnectionLabel(makeBus('SoC Front-End to FTL Control & Telemetry IPC'), 1),
    ).toBe('SoC Front-End to FTL');
    expect(
      formatPipelineConnectionLabel(makeBus('Controller Logical Endurance Group Control'), 2),
    ).toBe('Ctrl Logical Endurance ×2');

    const dataset = loadAtlasRegistry();
    expect(dataset.buses.length).toBeGreaterThan(50);

    for (const bus of dataset.buses) {
      const formatted = formatPipelineConnectionLabel(bus, 1);
      expect(formatted.length, `bus "${bus.id}" label empty`).toBeGreaterThan(0);
      expect(formatted.length, `bus "${bus.id}" label "${formatted}" > 26`).toBeLessThanOrEqual(26);
      expect(formatted, `bus "${bus.id}" label has ellipsis`).not.toMatch(/\.{3}|…/);
      expect(formatted, `bus "${bus.id}" has trailing dangling preposition/separator`).not.toMatch(
        /(?:\s(?:to|of|for|with|via|in|on|by|from|and|or|the|a|an)|[\/·-])$/i,
      );

      // Every whitespace/slash/dot-separated word in the formatted label must be a whole token
      // from the un-truncated compacted source (NEVER a strict mid-word prefix chop!)
      const unclipped = formatCompactCadTracePill(bus, 160)
        .replace(/\.{3,}|…/g, '')
        .replace(/(^|\s)-([A-Za-z])/g, '$1$2')
        .replace(/\s+/g, ' ')
        .trim();
      const sourceTokens = new Set(
        unclipped
          .split(/[\s\/·]+/)
          .map((t) => t.replace(/^[,;:]+|[,;:]+$/g, ''))
          .filter(Boolean),
      );
      const outTokens = formatted
        .split(/[\s\/·]+/)
        .map((t) => t.replace(/^[,;:]+|[,;:]+$/g, ''))
        .filter(Boolean);
      for (const tok of outTokens) {
        expect(
          sourceTokens.has(tok),
          `bus "${bus.id}": token "${tok}" in "${formatted}" appears clipped from "${unclipped}"`,
        ).toBe(true);
      }
    }
  });
});

describe('buildStackPipelineGraph across live registry selections', () => {
  const dataset = loadAtlasRegistry();
  const config = dataset.stackConfigurator!;

  const runSelection = (
    selection: StackSelection,
    options?: {
      displayMode?: 'hide-bypassed' | 'dim-bypassed';
      expandedStageIds?: string[];
      activePlanes?: Set<PlaneId>;
      activeEntityIds?: string[];
      activeLinkIds?: string[];
      focusEntityId?: string | null;
      mutatedEntityIds?: string[];
      stackPreviewImpact?: { addsEntityIds: Set<string>; bypassesEntityIds: Set<string> } | null;
    },
  ) => {
    const displayMode = options?.displayMode ?? 'hide-bypassed';
    const profile = resolveActiveStackProfile(dataset, config, selection, displayMode);
    const graph = buildStackPipelineGraph({
      dataset,
      stackProfile: profile,
      stackDisplayMode: displayMode,
      expandedStageIds: options?.expandedStageIds ?? [],
      activePlanes: options?.activePlanes ?? ALL_PLANES,
      activeEntityIds: options?.activeEntityIds,
      activeLinkIds: options?.activeLinkIds,
      focusEntityId: options?.focusEntityId,
      mutatedEntityIds: options?.mutatedEntityIds,
      stackPreviewImpact: options?.stackPreviewImpact,
    });
    return { profile, graph };
  };

  it('orders Bare Metal + SPDK + FDP + OCP TLC strictly left-to-right with zero bypassed or excluded stages', () => {
    const selection: StackSelection = {
      tenancy: 'bare-metal',
      'io-engine': 'spdk-pmd',
      'buffer-mode': 'pinned-zero-copy',
      'memory-iommu': '2m-huge-vfio-iommu',
      completion: 'phase-tag-poll',
      'pcie-security': 'pcie-standard-x4',
      'nvme-descriptors': 'prp-host-dram',
      'command-set': 'nvm-fdp',
      'ssd-media': 'ocp-enterprise-tlc-plp',
    };

    const { profile, graph } = runSelection(selection);
    assertPipelineTextQuality(graph, 'bare-metal-spdk-fdp');

    const mainIds = graph.mainStages.map((s) => s.id);
    // Strict left-to-right flow: Application -> Tenancy -> OS Kernel (VFIO) -> Host Silicon -> PCIe -> NVMe -> Storage Hierarchy -> SSD SoC/NAND
    expect(mainIds).toEqual([
      'host-tier-application',
      'host-tier-virtualization',
      'host-os-kernel',
      'host-tier-hardware',
      'pcie-interconnect-root',
      'nvme-subsystem',
      'nvme-storage-hierarchy',
      'ssd-soc-platform',
    ]);
    // Bare-Metal keeps only its single-tenant profile in the tenancy tier and hides all VM/KVM/container blocks
    const tenancyStage = graph.mainStages.find((s) => s.id === 'host-tier-virtualization')!;
    expect(tenancyStage.allActiveNodes.map((n) => n.id)).toEqual(['virt-bare-metal-tenant']);
    // SPDK keeps only VFIO passthrough in OS Kernel and hides VFS, blk-mq, nvme.ko, DMA API, and IRQ handlers
    const kernelStage = graph.mainStages.find((s) => s.id === 'host-os-kernel')!;
    expect(kernelStage.allActiveNodes.map((n) => n.id)).toEqual(['host-kernel-vfio']);
    // Excluded domain (HBF) is completely absent
    for (const excludedId of config.excludedEntityIds ?? []) {
      expect(mainIds).not.toContain(excludedId);
      expect(graph.sidebandStages.map((s) => s.id)).not.toContain(excludedId);
    }
    // Zero bypassed stages or nodes in hide-bypassed mode
    for (const stage of [...graph.mainStages, ...graph.sidebandStages]) {
      expect(stage.isBypassed).toBe(false);
      for (const node of stage.allActiveNodes) {
        expect(node.isBypassed).toBe(false);
        expect(profile.bypassedEntityIds.has(node.id)).toBe(false);
      }
    }
    // Sideband stages hold compliance/OOB/security planes separately from the main data pipeline
    expect(graph.sidebandStages.map((s) => s.id)).toEqual([
      'ocp-dssd-platform',
      'oob-security-root',
    ]);
    // Stage orders are strictly monotonic 0..N-1
    expect(graph.mainStages.map((s) => s.order)).toEqual(
      graph.mainStages.map((_, idx) => idx),
    );
    expect(graph.activeBlockCount).toBeGreaterThan(15);
    expect(graph.activeBusCount).toBeGreaterThan(5);
    expect(graph.summaryLine).toContain('9/9 layers decided');
  });

  it('orders KVM VM + virtio-blk with Virtualization and OS Kernel stages strictly left-to-right', () => {
    const selection: StackSelection = {
      tenancy: 'vm-virtio',
      'io-engine': 'io-uring',
      'buffer-mode': 'page-cache',
      'memory-iommu': '4k-iommu-strict',
      completion: 'msix-irq',
      'pcie-security': 'pcie-standard-x4',
      'nvme-descriptors': 'prp-host-dram',
      'command-set': 'nvm-standard',
      'ssd-media': 'ocp-enterprise-tlc-plp',
    };

    const { graph } = runSelection(selection);
    assertPipelineTextQuality(graph, 'kvm-vm-virtio');

    expect(graph.mainStages.map((s) => s.id)).toEqual([
      'host-tier-application',
      'host-tier-virtualization',
      'host-os-kernel',
      'host-tier-hardware',
      'pcie-interconnect-root',
      'nvme-subsystem',
      'nvme-storage-hierarchy',
      'ssd-soc-platform',
    ]);
    // Ensure zero bypassed nodes leak into hide-bypassed mode
    expect(
      [...graph.mainStages, ...graph.sidebandStages].every(
        (s) => !s.isBypassed && s.allActiveNodes.every((n) => !n.isBypassed),
      ),
    ).toBe(true);
  });

  it('handles SR-IOV VF, ZNS, and partial undecided selections cleanly', () => {
    // 1. SR-IOV VF stack
    const sriovSel: StackSelection = {
      tenancy: 'vm-sriov-vf',
      'io-engine': 'guest-native-vf',
      'buffer-mode': 'o-direct',
      'memory-iommu': '2m-guest-stage2-ats',
      completion: 'posted-vf-msix',
      'pcie-security': 'pcie-sriov-ide-spdm',
      'nvme-descriptors': 'shadow-doorbell-vf',
      'command-set': 'nvm-fdp',
      'ssd-media': 'ocp-enterprise-tlc-plp',
    };
    const { graph: sriovGraph } = runSelection(sriovSel);
    assertPipelineTextQuality(sriovGraph, 'sriov-vf');
    const sriovMainIds = sriovGraph.mainStages.map((s) => s.id);
    expect(sriovMainIds.indexOf('host-tier-virtualization')).toBeGreaterThanOrEqual(0);
    expect(sriovMainIds.indexOf('host-tier-virtualization')).toBeLessThan(
      sriovMainIds.indexOf('host-tier-hardware'),
    );
    expect(sriovMainIds.indexOf('host-tier-hardware')).toBeLessThan(
      sriovMainIds.indexOf('pcie-interconnect-root'),
    );
    expect(sriovMainIds.indexOf('pcie-interconnect-root')).toBeLessThan(
      sriovMainIds.indexOf('nvme-subsystem'),
    );
    expect(sriovMainIds.indexOf('nvme-subsystem')).toBeLessThan(
      sriovMainIds.indexOf('nvme-storage-hierarchy'),
    );
    expect(sriovMainIds.indexOf('nvme-storage-hierarchy')).toBeLessThan(
      sriovMainIds.indexOf('ssd-soc-platform'),
    );

    // 2. ZNS stack (FDP bypassed, ZNS active)
    const znsSel: StackSelection = {
      tenancy: 'bare-metal',
      'io-engine': 'io-uring-cmd',
      'buffer-mode': 'o-direct',
      'memory-iommu': '2m-huge-iommu-pt',
      completion: 'hybrid-iopoll',
      'pcie-security': 'pcie-standard-x4',
      'nvme-descriptors': 'sgl-host-dram',
      'command-set': 'zns-zones',
      'ssd-media': 'high-density-qlc-16k-iu',
    };
    const { graph: znsGraph } = runSelection(znsSel);
    assertPipelineTextQuality(znsGraph, 'zns-zones');
    const storageStage = znsGraph.mainStages.find((s) => s.id === 'nvme-storage-hierarchy');
    expect(storageStage).toBeDefined();
    expect(storageStage!.allActiveNodes.some((n) => n.id === 'nvme-zns-kv-extensions')).toBe(true);
    expect(storageStage!.allActiveNodes.some((n) => n.id === 'nvme-fdp-subsystem')).toBe(false);

    // 3. Partial undecided selection (2/9 decided): undecided layers stay active, explicitly bypassed blocks hidden
    const partialSel: StackSelection = {
      tenancy: 'bare-metal',
      'command-set': 'nvm-fdp',
    };
    const { graph: partialGraph } = runSelection(partialSel);
    assertPipelineTextQuality(partialGraph, 'partial-undecided');
    const partialTenancy = partialGraph.mainStages.find(
      (s) => s.id === 'host-tier-virtualization',
    )!;
    expect(partialTenancy.allActiveNodes.some((n) => n.id === 'virt-kvm-hypervisor')).toBe(false);
    expect(partialGraph.summaryLine).toContain('2/9 layers decided');

    // 4. Dim-bypassed mode retains bypassed nodes and excluded stages flagged with isBypassed=true
    const { graph: dimGraph } = runSelection(partialSel, { displayMode: 'dim-bypassed' });
    const virtDimStage = dimGraph.mainStages.find((s) => s.id === 'host-tier-virtualization');
    expect(virtDimStage).toBeDefined();
    const kvmDimNode = virtDimStage!.allActiveNodes.find((n) => n.id === 'virt-kvm-hypervisor');
    expect(kvmDimNode).toBeDefined();
    expect(kvmDimNode!.isBypassed).toBe(true);
    for (const excludedId of config.excludedEntityIds ?? []) {
      const excludedDimStage = [...dimGraph.mainStages, ...dimGraph.sidebandStages].find(
        (s) => s.id === excludedId,
      );
      expect(excludedDimStage).toBeDefined();
      expect(excludedDimStage!.isBypassed).toBe(true);
    }
  });

  it('expands stages in-place without changing stage order and always surfaces flow/preview nodes even when collapsed', () => {
    const selection: StackSelection = {
      tenancy: 'vm-virtio',
      'io-engine': 'io-uring',
      'buffer-mode': 'page-cache',
      'memory-iommu': '4k-iommu-strict',
      completion: 'msix-irq',
      'pcie-security': 'pcie-standard-x4',
      'nvme-descriptors': 'prp-host-dram',
      'command-set': 'nvm-standard',
      'ssd-media': 'ocp-enterprise-tlc-plp',
    };

    const { graph: collapsed } = runSelection(selection);
    const expandable = collapsed.mainStages.find((s) => s.hiddenActiveNodeCount > 0);
    expect(expandable).toBeDefined();
    expect(expandable!.isExpanded).toBe(false);
    expect(expandable!.visibleNodes.length).toBeLessThanOrEqual(4);
    expect(expandable!.visibleNodes.length + expandable!.hiddenActiveNodeCount).toBe(
      expandable!.allActiveNodes.length,
    );

    // Expand that stage in-place
    const { graph: expanded } = runSelection(selection, {
      expandedStageIds: [expandable!.id],
    });
    expect(expanded.mainStages.map((s) => s.id)).toEqual(
      collapsed.mainStages.map((s) => s.id),
    );
    const expandedStage = expanded.mainStages.find((s) => s.id === expandable!.id)!;
    expect(expandedStage.isExpanded).toBe(true);
    expect(expandedStage.visibleNodes.length).toBe(expandedStage.allActiveNodes.length);
    expect(expandedStage.hiddenActiveNodeCount).toBe(0);

    // Pick a node that was hidden while collapsed and mark it as flowFocus / previewDelta
    const visibleIds = new Set(expandable!.visibleNodes.map((n) => n.id));
    const hiddenNode = expandable!.allActiveNodes.find((n) => !visibleIds.has(n.id));
    expect(hiddenNode).toBeDefined();

    const { graph: withFocus } = runSelection(selection, {
      focusEntityId: hiddenNode!.id,
      activeEntityIds: [hiddenNode!.id],
      stackPreviewImpact: {
        addsEntityIds: new Set(),
        bypassesEntityIds: new Set([hiddenNode!.id]),
      },
    });
    const focusedStage = withFocus.mainStages.find((s) => s.id === expandable!.id)!;
    const surfaced = focusedStage.visibleNodes.find((n) => n.id === hiddenNode!.id);
    expect(surfaced).toBeDefined();
    expect(surfaced!.isFlowFocus).toBe(true);
    expect(surfaced!.previewDelta).toBe('bypass');
  });

  it('respects activePlanes filtering and topologically orders synthetic metadata-free DAGs left-to-right', () => {
    const selection: StackSelection = {
      tenancy: 'bare-metal',
      'io-engine': 'spdk-pmd',
    };
    const { graph: allPlanesGraph } = runSelection(selection, {
      activePlanes: ALL_PLANES,
    });
    const { graph: inBandOnlyGraph } = runSelection(selection, {
      activePlanes: new Set<PlaneId>(['in-band-data']),
    });
    expect(inBandOnlyGraph.connections.length).toBeLessThan(allPlanesGraph.connections.length);
    expect(
      inBandOnlyGraph.connections.every((c) =>
        c.buses.every((b) => b.plane === 'in-band-data'),
      ),
    ).toBe(true);

    // Synthetic dataset with NO layoutTier/layerKind: verifies pure topological ordering
    const mkEnt = (id: string, parentId: string | null): Entity => ({
      id,
      name: `Stage ${id}`,
      shortLabel: id,
      category: 'component',
      planeTags: ['in-band-data'],
      parentId,
      zoneColor: '#2563EB',
      iconType: 'box',
      summary: `Handles processing step for ${id} stage cleanly.`,
      deepDetails: '',
      specOverlays: [],
      sourceCitation: 'Synthetic 1.0',
    });
    const syntheticDataset: AtlasDataset = {
      entities: [
        mkEnt('stage-c', null),
        mkEnt('leaf-c', 'stage-c'),
        mkEnt('stage-a', null),
        mkEnt('leaf-a', 'stage-a'),
        mkEnt('stage-b', null),
        mkEnt('leaf-b', 'stage-b'),
      ],
      buses: [
        {
          id: 'bus-ab',
          fromEntityId: 'leaf-a',
          toEntityId: 'leaf-b',
          plane: 'in-band-data',
          label: 'Link A to B',
          protocolLayers: ['Test'],
          summary: 'A to B',
          specOverlays: [],
          sourceCitation: 'Synthetic 1.0',
        },
        {
          id: 'bus-bc',
          fromEntityId: 'leaf-b',
          toEntityId: 'leaf-c',
          plane: 'in-band-data',
          label: 'Link B to C',
          protocolLayers: ['Test'],
          summary: 'B to C',
          specOverlays: [],
          sourceCitation: 'Synthetic 1.0',
        },
      ],
      flows: [],
    };
    const synthGraph = buildStackPipelineGraph({
      dataset: syntheticDataset,
      stackProfile: null,
      stackDisplayMode: 'hide-bypassed',
      expandedStageIds: [],
      activePlanes: ALL_PLANES,
    });
    expect(synthGraph.mainStages.map((s) => s.id)).toEqual(['stage-a', 'stage-b', 'stage-c']);
  });
});

describe('computeStackPipelineLayout desktop horizontal & mobile vertical geometry', () => {
  const dataset = loadAtlasRegistry();
  const config = dataset.stackConfigurator!;

  it('computes non-overlapping stage columns with generous widths, sideband rail, and collision-free connector labels', () => {
    const selection: StackSelection = {
      tenancy: 'vm-virtio',
      'io-engine': 'io-uring',
      'buffer-mode': 'page-cache',
      'memory-iommu': '4k-iommu-strict',
      completion: 'msix-irq',
      'pcie-security': 'pcie-standard-x4',
      'nvme-descriptors': 'prp-host-dram',
      'command-set': 'nvm-fdp',
      'ssd-media': 'ocp-enterprise-tlc-plp',
    };
    const profile = resolveActiveStackProfile(dataset, config, selection, 'hide-bypassed');
    const graph = buildStackPipelineGraph({
      dataset,
      stackProfile: profile,
      stackDisplayMode: 'hide-bypassed',
      expandedStageIds: ['nvme-subsystem'],
      activePlanes: ALL_PLANES,
    });

    const desktop = computeStackPipelineLayout(graph, { orientation: 'horizontal' });
    expect(desktop.mainStages.length).toBe(graph.mainStages.length);
    expect(desktop.sidebandStages.length).toBe(graph.sidebandStages.length);

    // Stage width invariants & strictly increasing left-to-right X without overlap
    for (let i = 0; i < desktop.mainStages.length; i += 1) {
      const stage = desktop.mainStages[i];
      if (stage.stage.isExpanded) {
        expect(stage.rect.width).toBeGreaterThanOrEqual(MIN_EXPANDED_STAGE_WIDTH);
      } else {
        expect(stage.rect.width).toBeGreaterThanOrEqual(MIN_COLLAPSED_STAGE_WIDTH);
      }
      if (i > 0) {
        const prev = desktop.mainStages[i - 1];
        expect(stage.rect.x).toBeGreaterThan(prev.rect.x + prev.rect.width);
      }
    }

    // No two stages overlap anywhere (main or sideband)
    const allStageLayouts = [...desktop.mainStages, ...desktop.sidebandStages];
    for (let i = 0; i < allStageLayouts.length; i += 1) {
      for (let j = i + 1; j < allStageLayouts.length; j += 1) {
        expect(
          rectsOverlapStrict(allStageLayouts[i].rect, allStageLayouts[j].rect),
          `stages ${allStageLayouts[i].id} and ${allStageLayouts[j].id} overlap`,
        ).toBe(false);
      }
    }

    // Sideband rail sits cleanly below the main pipeline with centered divider & compact summary cards
    const mainMaxY = Math.max(...desktop.mainStages.map((s) => s.rect.y + s.rect.height));
    expect(desktop.sidebandDividerY).not.toBeNull();
    expect(desktop.sidebandCenterX).not.toBeNull();
    expect(desktop.sidebandDividerY!).toBeGreaterThan(mainMaxY);
    for (const sb of desktop.sidebandStages) {
      expect(sb.rect.y).toBeGreaterThan(desktop.sidebandDividerY!);
      expect(sb.isCompactSideband).toBe(true);
      expect(sb.rect.height).toBeLessThanOrEqual(190);
    }

    // Expanded stage with > 6 visible nodes uses crisp 2-column internal grid (468px wide)
    const expandedNvme = desktop.stagesById['nvme-subsystem'];
    expect(expandedNvme).toBeDefined();
    expect(expandedNvme.columnCount).toBe(2);
    expect(expandedNvme.rect.width).toBe(EXPANDED_GRID_STAGE_WIDTH);

    // Collapsed full-pipeline bounds fit 1400px+ desktop comfortably at ~63%+ zoom
    const collapsedGraph = buildStackPipelineGraph({
      dataset,
      stackProfile: profile,
      stackDisplayMode: 'hide-bypassed',
      expandedStageIds: [],
      activePlanes: ALL_PLANES,
    });
    const collapsedDesktop = computeStackPipelineLayout(collapsedGraph, {
      orientation: 'horizontal',
    });
    expect(collapsedDesktop.bounds.width).toBeLessThanOrEqual(2260);
    expect(collapsedDesktop.bounds.height).toBeLessThanOrEqual(1120);
    const fitScaleAt1440 = Math.min(
      (1440 - 28) / collapsedDesktop.bounds.width,
      (852 - 100) / collapsedDesktop.bounds.height,
    );
    expect(fitScaleAt1440).toBeGreaterThanOrEqual(0.62);

    // Expanding a sideband stage switches it out of compact summary mode into a 2-column grid
    const expandedSbGraph = buildStackPipelineGraph({
      dataset,
      stackProfile: profile,
      stackDisplayMode: 'hide-bypassed',
      expandedStageIds: ['ocp-dssd-platform'],
      activePlanes: ALL_PLANES,
    });
    const expandedSbLayout = computeStackPipelineLayout(expandedSbGraph, {
      orientation: 'horizontal',
    });
    const ocpStage = expandedSbLayout.stagesById['ocp-dssd-platform'];
    expect(ocpStage.isCompactSideband).toBe(false);
    expect(ocpStage.columnCount).toBe(2);
    expect(ocpStage.rect.width).toBe(EXPANDED_GRID_STAGE_WIDTH);

    // All edges have valid orthogonal SVG paths, non-overlapping label pills, and skip wires clear stage boxes
    expect(desktop.edges.length).toBe(graph.connections.length);
    const mainTopY = Math.min(...desktop.mainStages.map((s) => s.rect.y));
    for (let i = 0; i < desktop.edges.length; i += 1) {
      const edge = desktop.edges[i];
      expect(edge.svgPath).toMatch(/^M\s/);
      expect(edge.svgPath).toContain('L ');
      if (!edge.isSideband && !edge.isAdjacentMain && !edge.isReverseFlow) {
        // Forward skip rail must stay strictly above all main stage headers
        const railY = edge.points[1]?.y ?? 0;
        expect(railY).toBeLessThanOrEqual(mainTopY - 18);
      }
      for (let j = i + 1; j < desktop.edges.length; j += 1) {
        expect(
          rectsOverlapStrict(edge.labelRect, desktop.edges[j].labelRect),
          `edge labels ${edge.id} and ${desktop.edges[j].id} overlap`,
        ).toBe(false);
      }
    }

    // Compact mobile vertical layout stacks top-to-bottom within 390px viewport
    const mobile = computeStackPipelineLayout(graph, {
      orientation: 'vertical',
      compactWidth: 354,
    });
    for (let i = 0; i < mobile.mainStages.length; i += 1) {
      const stage = mobile.mainStages[i];
      expect(stage.rect.x + stage.rect.width).toBeLessThanOrEqual(390);
      if (i > 0) {
        const prev = mobile.mainStages[i - 1];
        expect(stage.rect.y).toBeGreaterThan(prev.rect.y + prev.rect.height);
      }
    }
  });
});

describe('atlasStore & urlState 2D Pipeline defaults and actions', () => {
  it('defaults to pipeline mode, supports pipeline actions, openStageInIso, selectFromSearch, and resetCadView cleanly', () => {
    const store = useAtlasStore;
    const config = store.getState().stackConfigurator!;
    const firstLayer = [...config.layers].sort((a, b) => a.order - b.order)[0];
    const firstOpt = firstLayer.options[0];
    const entities = store.getState().entities;
    const sampleLeaf = entities.find(
      (e) =>
        e.parentId !== null &&
        !entities.some((child) => child.parentId === e.id) &&
        resolvePipelineStageIdForEntity(entities, e.id) !== e.id,
    )!;
    const expectedStageId = resolvePipelineStageIdForEntity(entities, sampleLeaf.id)!;

    try {
      expect(store.getState().viewMode).toBe('pipeline');
      expect(store.getState().expandedPipelineStageIds).toEqual([]);

      // Pipeline stage expand / toggle / collapse
      store.getState().togglePipelineStage(expectedStageId);
      expect(store.getState().expandedPipelineStageIds).toEqual([expectedStageId]);
      store.getState().togglePipelineStage(expectedStageId);
      expect(store.getState().expandedPipelineStageIds).toEqual([]);
      store.getState().expandAllPipelineStages([expectedStageId, expectedStageId, 'other']);
      expect(store.getState().expandedPipelineStageIds).toEqual([expectedStageId, 'other']);
      store.getState().collapseAllPipelineStages();
      expect(store.getState().expandedPipelineStageIds).toEqual([]);

      // confirmSetupAndShowLayout lands on 'pipeline' and resets expanded stages
      store.getState().selectOption(firstLayer.id, firstOpt.id);
      store.getState().togglePipelineStage(expectedStageId);
      store.getState().confirmSetupAndShowLayout();
      expect(store.getState().viewMode).toBe('pipeline');
      expect(store.getState().expandedPipelineStageIds).toEqual([]);

      // selectFromSearch in 'pipeline' stays in 'pipeline' and auto-expands containing stage
      store.getState().selectFromSearch('entity', sampleLeaf.id, null);
      expect(store.getState().viewMode).toBe('pipeline');
      expect(store.getState().selectedEntityId).toBe(sampleLeaf.id);
      expect(store.getState().inspectorOpen).toBe(true);
      expect(store.getState().expandedPipelineStageIds).toContain(expectedStageId);

      // resetCadView in 'pipeline' stays in 'pipeline', collapses stages, keeps stack, bumps fitAllNonce
      const nonceBefore = store.getState().fitAllNonce;
      store.getState().resetCadView();
      expect(store.getState().viewMode).toBe('pipeline');
      expect(store.getState().expandedPipelineStageIds).toEqual([]);
      expect(store.getState().stackSelection).toEqual({ [firstLayer.id]: firstOpt.id });
      expect(store.getState().fitAllNonce).toBe(nonceBefore + 1);

      // openStageInIso switches to 'iso' with zoomEntityId and pushes history so goBack returns to 'pipeline'
      store.getState().openStageInIso(expectedStageId);
      expect(store.getState().viewMode).toBe('iso');
      expect(store.getState().zoomEntityId).toBe(expectedStageId);
      expect(store.getState().layoutMode).toBe('auto');
      expect(store.getState().selectedBusId).toBeNull();

      store.getState().goBack();
      expect(store.getState().viewMode).toBe('pipeline');
    } finally {
      store.setState({
        viewMode: 'pipeline',
        expandedPipelineStageIds: [],
        zoomEntityId: null,
        layoutMode: 'auto',
        selectedEntityId: null,
        selectedBusId: null,
        inspectorOpen: false,
        stackSelection: {},
        stackDisplayMode: 'hide-bypassed',
        stackSetupGateOpen: true,
      });
    }
  });

  it('serializes and restores pipeline/iso/micro URLs while keeping legacy #zoom= and #lvl= links opening iso', () => {
    const store = useAtlasStore;
    const config = store.getState().stackConfigurator!;
    const firstLayer = [...config.layers].sort((a, b) => a.order - b.order)[0];
    const firstOpt = firstLayer.options[0];
    const code = encodeStackSelection(config, { [firstLayer.id]: firstOpt.id });
    const firstRoot = store.getState().entities.find((e) => e.parentId === null)!;

    try {
      // Default pipeline mode omits view= when no active flow
      store.getState().selectOption(firstLayer.id, firstOpt.id);
      store.getState().confirmSetupAndShowLayout();
      const pipelineHash = serializeState(store.getState());
      expect(pipelineHash).toContain(`stack=${code}`);
      expect(pipelineHash).not.toContain('view=');

      // Switching to iso or micro emits view=iso / view=micro
      store.getState().setViewMode('iso');
      expect(serializeState(store.getState())).toContain('view=iso');
      store.getState().setViewMode('micro');
      expect(serializeState(store.getState())).toContain('view=micro');

      // #stack=v1.<code> without view= defaults to 'pipeline'
      applyUrlState(parseHash(`#stack=${code}`));
      expect(store.getState().viewMode).toBe('pipeline');
      expect(store.getState().stackSetupGateOpen).toBe(false);

      // #stack=v1.<code>&view=iso opens 'iso'
      applyUrlState(parseHash(`#stack=${code}&view=iso`));
      expect(store.getState().viewMode).toBe('iso');

      // Legacy #zoom=<id> or #lvl=overview without explicit view= switches to 'iso'
      store.getState().setViewMode('pipeline');
      applyUrlState(parseHash(`#stack=${code}&zoom=${firstRoot.id}&lvl=overview`));
      expect(store.getState().viewMode).toBe('iso');
      expect(store.getState().zoomEntityId).toBe(firstRoot.id);
      expect(store.getState().layoutMode).toBe('overview');

      // Explicit view=pipeline overrides zoom fallback
      applyUrlState(parseHash(`#stack=${code}&zoom=${firstRoot.id}&view=pipeline`));
      expect(store.getState().viewMode).toBe('pipeline');
    } finally {
      store.setState({
        viewMode: 'pipeline',
        expandedPipelineStageIds: [],
        zoomEntityId: null,
        layoutMode: 'auto',
        selectedEntityId: null,
        selectedBusId: null,
        inspectorOpen: false,
        stackSelection: {},
        stackDisplayMode: 'hide-bypassed',
        stackSetupGateOpen: true,
      });
    }
  });
});

describe('domain-agnosticism and hygiene guards', () => {
  it('contains zero hardcoded entity, bus, flow, or configurator option IDs across all pipeline modules', () => {
    const dataset = loadAtlasRegistry();
    const coreFiles: Array<{ name: string; content: string }> = [
      { name: 'src/lib/pipelineModel.ts', content: pipelineModelSource },
      { name: 'src/layout/stackPipelineLayout.ts', content: stackPipelineLayoutSource },
      { name: 'src/components/pipeline/StackPipelineCanvas.tsx', content: stackPipelineCanvasSource },
      { name: 'src/components/pipeline/PipelineStageColumn.tsx', content: pipelineStageColumnSource },
      { name: 'src/components/pipeline/PipelineNodeCard.tsx', content: pipelineNodeCardSource },
      { name: 'src/components/pipeline/PipelineEdgeLayer.tsx', content: pipelineEdgeLayerSource },
    ];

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

    for (const { name, content } of coreFiles) {
      for (const id of allRegistryIds) {
        // Check string literal references (single/double/backtick quotes)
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
});
