import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CAD_HARDWARE_SPRITES,
  resolveBlockCadSprite,
  resolveZoneCadSprite,
} from '../src/components/iso/cadHardwareSprites';
import { IsoBlock } from '../src/components/iso/IsoBlock';
import { IsoZone } from '../src/components/iso/IsoZone';
import { SyncedStackDeck } from '../src/components/iso/SyncedStackDeck';
import { formatCompactCadTracePill } from '../src/components/iso/isoMath';
import { computeUnifiedSinglePageLayout } from '../src/layout/elkIsoLayout';
import { computeStackMatrixLayout } from '../src/layout/stackMatrixLayout';
import {
  buildStackMatrixModel,
  resolvePhysicalHardwareAnchors,
} from '../src/lib/matrixModel';
import {
  FtlGcLiveStudio,
  OneShotOverview,
  PipelineEdgeLayer,
  PipelineNodeCard,
  PipelineStageColumn,
  StackPipelineCanvas,
  TrafficControlDock,
} from '../src/components/pipeline';
import {
  TRAFFIC_WORKLOAD_LIST,
  computeTrafficSummary,
  getTrafficTick,
} from '../src/lib/trafficSimulation';
import { InspectorDrawer, StackWelcome, TopBar } from '../src/components/shell';
import {
  GlobalSearchModal,
  computeGlobalSearchResults,
} from '../src/components/shell/GlobalSearchModal';
import { extractEntityValidationHooks } from '../src/components/shell/InspectorDrawer';
import { buildSpecCatalog } from '../src/lib/specTrace';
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
import {
  resolveFlowStepExpandedZoneIds,
  useAtlasStore,
} from '../src/store/atlasStore';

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
    // Strict left-to-right flow: Application -> User Space -> Tenancy -> OS Kernel (VFIO) -> Host Silicon -> PCIe -> NVMe -> Storage Hierarchy -> SSD SoC/NAND
    expect(mainIds).toEqual([
      'host-tier-application',
      'host-tier-userspace',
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
    // Physical 3D NAND array is cleanly split out of SSD Controller SoC with zero duplication
    expect(graph.nandArray).not.toBeNull();
    expect(graph.nandArray!.hostChassisRootId).toBe('ssd-soc-platform');
    expect(graph.nandArray!.mediaEntityIds.size).toBe(5);
    expect(graph.nandArray!.channelEntity?.id).toBe('ssd-nand-channel-ctrl');
    const ssdStage = graph.mainStages.find((s) => s.id === 'ssd-soc-platform')!;
    expect(ssdStage.allActiveNodes.some((n) => n.id === 'ssd-nand-channel-ctrl')).toBe(true);
    for (const stage of [...graph.mainStages, ...graph.sidebandStages]) {
      for (const node of stage.allActiveNodes) {
        expect(
          graph.nandArray!.mediaEntityIds.has(node.id),
          `NAND media entity "${node.id}" duplicated inside stage "${stage.id}"`,
        ).toBe(false);
      }
      expect(stage.specBadges.length, `stage "${stage.id}" missing specBadges`).toBeGreaterThan(0);
    }
    // Headline KPI chips and primary spec badges populate cleanly on nodes with structured metrics
    const allNodes = [...graph.mainStages, ...graph.sidebandStages].flatMap((s) => s.allActiveNodes);
    const nodesWithKpis = allNodes.filter((n) => n.headlineMetrics.length > 0);
    expect(nodesWithKpis.length).toBeGreaterThan(5);
    for (const n of nodesWithKpis) {
      expect(n.headlineMetrics.length).toBeLessThanOrEqual(2);
    }
    expect(allNodes.some((n) => n.primarySpecBadge !== null)).toBe(true);
    // Spec/compliance governance lines are tagged accurately and separated from main data/control paths
    expect(graph.connections.some((c) => c.isSpecGovernance)).toBe(true);
    expect(
      graph.connections
        .filter((c) => mainIds.includes(c.fromStageId) && mainIds.includes(c.toStageId))
        .every((c) => !c.isSpecGovernance),
    ).toBe(true);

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
      'host-tier-userspace',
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
    expect(expandable!.visibleNodes.length).toBeLessThanOrEqual(2);
    expect(expandable!.visibleNodes.length + expandable!.hiddenActiveNodeCount).toBe(
      expandable!.allActiveNodes.length,
    );
    expect(collapsed.mainStages.some((s) => s.headlineMetrics.length > 0)).toBe(true);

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

    // No two stages (or the embedded 3D NAND cutaway bay) overlap anywhere
    const allStageLayouts = [...desktop.mainStages, ...desktop.sidebandStages];
    for (let i = 0; i < allStageLayouts.length; i += 1) {
      for (let j = i + 1; j < allStageLayouts.length; j += 1) {
        expect(
          rectsOverlapStrict(allStageLayouts[i].rect, allStageLayouts[j].rect),
          `stages ${allStageLayouts[i].id} and ${allStageLayouts[j].id} overlap`,
        ).toBe(false);
      }
    }

    // Embedded 3D NAND cutaway bay sits cleanly to the right of SSD Controller SoC with non-overlapping connector
    expect(desktop.nandBay).not.toBeNull();
    const nandBay = desktop.nandBay!;
    const ssdLayout = desktop.stagesById[nandBay.hostStageId];
    expect(ssdLayout).toBeDefined();
    expect(nandBay.rect.x).toBeGreaterThan(ssdLayout.rect.x + ssdLayout.rect.width);
    expect(nandBay.connectorPath).toMatch(/^M\s/);
    expect(nandBay.connectorLabel.trim().length).toBeGreaterThan(0);
    for (const stage of allStageLayouts) {
      expect(
        rectsOverlapStrict(nandBay.rect, stage.rect),
        `3D NAND cutaway bay overlaps stage ${stage.id}`,
      ).toBe(false);
    }

    // Sideband rail sits cleanly below the main pipeline (including NAND cutaway) with centered divider & compact summary cards
    const mainMaxY = Math.max(
      ...desktop.mainStages.map((s) => s.rect.y + s.rect.height),
      nandBay.rect.y + nandBay.rect.height,
    );
    expect(desktop.sidebandDividerY).not.toBeNull();
    expect(desktop.sidebandCenterX).not.toBeNull();
    expect(desktop.sidebandDividerY!).toBeGreaterThan(mainMaxY);
    for (const sb of desktop.sidebandStages) {
      expect(sb.rect.y).toBeGreaterThan(desktop.sidebandDividerY!);
      expect(sb.isCompactSideband).toBe(true);
      expect(sb.rect.height).toBeLessThanOrEqual(210);
    }

    // Expanded stage with > 6 visible nodes uses crisp 2-column internal grid (468px wide)
    const expandedNvme = desktop.stagesById['nvme-subsystem'];
    expect(expandedNvme).toBeDefined();
    expect(expandedNvme.columnCount).toBe(2);
    expect(expandedNvme.rect.width).toBe(EXPANDED_GRID_STAGE_WIDTH);

    // Collapsed full-pipeline bounds (including right-end 3D NAND cutaway bay) stay compact on desktop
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
    expect(collapsedDesktop.nandBay).not.toBeNull();
    expect(collapsedDesktop.bounds.width).toBeLessThanOrEqual(3050);
    expect(collapsedDesktop.bounds.height).toBeLessThanOrEqual(1260);
    const fitScaleAt1440 = Math.min(
      (1440 - 28) / collapsedDesktop.bounds.width,
      (852 - 100) / collapsedDesktop.bounds.height,
    );
    expect(fitScaleAt1440).toBeGreaterThanOrEqual(0.45);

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

    // Foldable sideband rail & foldable 3D NAND cutaway bay shrink cleanly without overlap
    const collapsedSidebandLayout = computeStackPipelineLayout(collapsedGraph, {
      orientation: 'horizontal',
      sidebandCollapsed: true,
      nandBayFolded: true,
    });
    expect(collapsedSidebandLayout.sidebandStages).toHaveLength(0);
    expect(collapsedSidebandLayout.sidebandDividerY).not.toBeNull();
    expect(collapsedSidebandLayout.nandBay).not.toBeNull();
    expect(collapsedSidebandLayout.nandBay!.rect.width).toBeLessThan(
      collapsedDesktop.nandBay!.rect.width,
    );
    expect(collapsedSidebandLayout.bounds.height).toBeLessThan(
      collapsedDesktop.bounds.height,
    );

    // Compact mobile vertical layout stacks top-to-bottom within 390px viewport (including NAND bay)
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
    expect(mobile.nandBay).not.toBeNull();
    expect(mobile.nandBay!.rect.x + mobile.nandBay!.rect.width).toBeLessThanOrEqual(390);
    const lastMobileMain = mobile.mainStages[mobile.mainStages.length - 1];
    expect(mobile.nandBay!.rect.y).toBeGreaterThan(
      lastMobileMain.rect.y + lastMobileMain.rect.height,
    );
  });
});

describe('atlasStore & urlState unified 3D default and 2D Pipeline actions', () => {
  it('defaults to unified iso mode and supports 2D pipeline actions, openStageInIso, selectFromSearch, and resetCadView cleanly', () => {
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
      expect(store.getState().layoutMode).toBe('unified');
      expect(store.getState().showSpecGovernanceLinks).toBe(false);
      expect(store.getState().cameraFocusRegionId).toBeNull();
      expect(store.getState().expandedPipelineStageIds).toEqual([]);

      // confirmSetupAndShowLayout lands on primary 2D Matrix ('pipeline') and resets expanded cells & spec links
      store.getState().selectOption(firstLayer.id, firstOpt.id);
      store.getState().setShowSpecGovernanceLinks(true);
      store.getState().togglePipelineStage(expectedStageId);
      store.getState().confirmSetupAndShowLayout();
      expect(store.getState().viewMode).toBe('pipeline');
      expect(store.getState().layoutMode).toBe('unified');
      expect(store.getState().showSpecGovernanceLinks).toBe(false);
      expect(store.getState().expandedPipelineStageIds).toEqual([]);

      // Toggle to 3D Bench ('iso') and back to 2D Matrix ('pipeline')
      store.getState().setViewMode('iso');
      expect(store.getState().viewMode).toBe('iso');
      store.getState().setViewMode('pipeline');
      expect(store.getState().viewMode).toBe('pipeline');

      store.getState().togglePipelineStage(expectedStageId);
      expect(store.getState().expandedPipelineStageIds).toEqual([expectedStageId]);
      store.getState().togglePipelineStage(expectedStageId);
      expect(store.getState().expandedPipelineStageIds).toEqual([]);
      store.getState().expandAllPipelineStages([expectedStageId, expectedStageId, 'other']);
      expect(store.getState().expandedPipelineStageIds).toEqual([expectedStageId, 'other']);
      store.getState().collapseAllPipelineStages();
      expect(store.getState().expandedPipelineStageIds).toEqual([]);

      // selectFromSearch in 'pipeline' stays in 'pipeline' and auto-expands containing stage
      store.getState().selectFromSearch('entity', sampleLeaf.id, null);
      expect(store.getState().viewMode).toBe('pipeline');
      expect(store.getState().selectedEntityId).toBe(sampleLeaf.id);
      expect(store.getState().inspectorOpen).toBe(true);
      expect(store.getState().expandedPipelineStageIds).toContain(expectedStageId);

      // resetCadView in 'pipeline' stays in 'pipeline', collapses stages, keeps stack, resets spec links, bumps fitAllNonce
      store.getState().setShowSpecGovernanceLinks(true);
      const nonceBefore = store.getState().fitAllNonce;
      store.getState().resetCadView();
      expect(store.getState().viewMode).toBe('pipeline');
      expect(store.getState().expandedPipelineStageIds).toEqual([]);
      expect(store.getState().showSpecGovernanceLinks).toBe(false);
      expect(store.getState().stackSelection).toEqual({ [firstLayer.id]: firstOpt.id });
      expect(store.getState().fitAllNonce).toBe(nonceBefore + 1);

      // openStageInIso switches to unified 'iso' focusing region and pushes history so goBack returns to 'pipeline'
      store.getState().openStageInIso(expectedStageId);
      expect(store.getState().viewMode).toBe('iso');
      expect(store.getState().zoomEntityId).toBeNull();
      expect(store.getState().layoutMode).toBe('unified');
      expect(store.getState().cameraFocusRegionId).toBe(expectedStageId);
      expect(store.getState().selectedBusId).toBeNull();

      store.getState().goBack();
      expect(store.getState().viewMode).toBe('pipeline');
    } finally {
      store.setState({
        viewMode: 'pipeline',
        expandedPipelineStageIds: [],
        zoomEntityId: null,
        layoutMode: 'unified',
        showSpecGovernanceLinks: false,
        cameraFocusRegionId: null,
        selectedEntityId: null,
        selectedBusId: null,
        inspectorOpen: false,
        stackSelection: {},
        stackDisplayMode: 'hide-bypassed',
        stackSetupGateOpen: true,
      });
    }
  });

  it('serializes and restores iso/pipeline/micro URLs while mapping legacy #zoom= and #lvl= links into unified iso camera focus', () => {
    const store = useAtlasStore;
    const config = store.getState().stackConfigurator!;
    const firstLayer = [...config.layers].sort((a, b) => a.order - b.order)[0];
    const firstOpt = firstLayer.options[0];
    const code = encodeStackSelection(config, { [firstLayer.id]: firstOpt.id });
    const firstRoot = store.getState().entities.find((e) => e.parentId === null)!;

    try {
      // Default 2D Matrix ('pipeline') mode omits view= when no active flow
      store.getState().selectOption(firstLayer.id, firstOpt.id);
      store.getState().confirmSetupAndShowLayout();
      const matrixHash = serializeState(store.getState());
      expect(matrixHash).toContain(`stack=${code}`);
      expect(matrixHash).not.toContain('view=');

      // Switching to 3D Bench ('iso') or Micro emits view=iso / view=micro
      store.getState().setViewMode('iso');
      expect(serializeState(store.getState())).toContain('view=iso');
      store.getState().setViewMode('micro');
      expect(serializeState(store.getState())).toContain('view=micro');

      // #stack=v1.<code> without view= defaults to 'pipeline' (2D Matrix)
      applyUrlState(parseHash(`#stack=${code}`));
      expect(store.getState().viewMode).toBe('pipeline');
      expect(store.getState().stackSetupGateOpen).toBe(false);

      // #stack=v1.<code>&view=iso (or view=matrix) toggles cleanly
      applyUrlState(parseHash(`#stack=${code}&view=iso`));
      expect(store.getState().viewMode).toBe('iso');
      applyUrlState(parseHash(`#stack=${code}&view=matrix`));
      expect(store.getState().viewMode).toBe('pipeline');

      // Legacy #zoom=<id>&lvl=overview without explicit view= switches to unified 'iso' camera focus
      store.getState().setViewMode('pipeline');
      applyUrlState(parseHash(`#stack=${code}&zoom=${firstRoot.id}&lvl=overview`));
      expect(store.getState().viewMode).toBe('iso');
      expect(store.getState().zoomEntityId).toBeNull();
      expect(store.getState().layoutMode).toBe('unified');
      expect(store.getState().cameraFocusRegionId).toBe(firstRoot.id);

      // Explicit view=pipeline stays on 'pipeline'
      applyUrlState(parseHash(`#stack=${code}&zoom=${firstRoot.id}&view=pipeline`));
      expect(store.getState().viewMode).toBe('pipeline');
    } finally {
      store.setState({
        viewMode: 'pipeline',
        expandedPipelineStageIds: [],
        zoomEntityId: null,
        layoutMode: 'unified',
        showSpecGovernanceLinks: false,
        cameraFocusRegionId: null,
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
  it('contains zero hardcoded entity, bus, flow, or configurator option IDs across pipeline, elkIsoLayout, iso, and nand modules', () => {
    const dataset = loadAtlasRegistry();

    const rawModules = import.meta.glob<string>(
      [
        '../src/lib/pipelineModel.ts',
        '../src/lib/matrixModel.ts',
        '../src/lib/trafficSimulation.ts',
        '../src/lib/nandHierarchy.ts',
        '../src/lib/specBadges.ts',
        '../src/layout/stackPipelineLayout.ts',
        '../src/layout/stackMatrixLayout.ts',
        '../src/layout/elkIsoLayout.ts',
        '../src/store/atlasStore.ts',
        '../src/components/shell/GlobalSearchModal.tsx',
        '../src/components/shell/InspectorDrawer.tsx',
        '../src/components/pipeline/*.{ts,tsx}',
        '../src/components/iso/cadHardwareSprites.ts',
        '../src/components/iso/*.{ts,tsx}',
        '../src/components/nand/*.{ts,tsx}',
      ],
      { query: '?raw', import: 'default', eager: true },
    );

    const coreFiles = Object.entries(rawModules)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, content]) => ({
        name: name.replace(/^\.\.\//, ''),
        content,
      }));

    expect(coreFiles.length).toBeGreaterThanOrEqual(18);
    expect(coreFiles.some((f) => f.name === 'src/layout/elkIsoLayout.ts')).toBe(true);
    expect(coreFiles.some((f) => f.name === 'src/store/atlasStore.ts')).toBe(true);
    expect(coreFiles.some((f) => f.name === 'src/components/shell/GlobalSearchModal.tsx')).toBe(true);
    expect(coreFiles.some((f) => f.name === 'src/components/shell/InspectorDrawer.tsx')).toBe(true);
    expect(coreFiles.some((f) => f.name === 'src/components/iso/IsoCanvas.tsx')).toBe(true);
    expect(coreFiles.some((f) => f.name === 'src/components/iso/cadHardwareSprites.ts')).toBe(true);
    expect(coreFiles.some((f) => f.name.startsWith('src/components/iso/'))).toBe(true);
    expect(coreFiles.some((f) => f.name.startsWith('src/components/nand/'))).toBe(true);
    expect(coreFiles.some((f) => f.name.startsWith('src/components/pipeline/'))).toBe(true);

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

  it('renders Inspector KPI section, TopBar 3D|2D switch, StackWelcome Architecture CTA, and Pipeline spec/KPI/governance UI cleanly with zero L1/L2/L3 badges', () => {
    const dataset = loadAtlasRegistry();
    const config = dataset.stackConfigurator!;
    const specCatalog = buildSpecCatalog(dataset.entities, dataset.buses);
    const metricEntity = dataset.entities.find((e) => e.metrics && e.metrics.length > 0)!;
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
    const profile = resolveActiveStackProfile(dataset, config, selection, 'hide-bypassed');
    const graph = buildStackPipelineGraph({
      dataset,
      stackProfile: profile,
      stackDisplayMode: 'hide-bypassed',
      expandedStageIds: [],
      activePlanes: ALL_PLANES,
    });
    const layout = computeStackPipelineLayout(graph, { orientation: 'horizontal' });

    // 1. InspectorDrawer renders Performance & Key Parameters section with Key Fields folded by default and zero L1/L2/L3/L4 level badges
    const metricAndFieldsEntity =
      dataset.entities.find(
        (e) =>
          e.metrics &&
          e.metrics.length > 0 &&
          e.specOverlays.some((ov) => ov.fieldsOrRegisters.length > 0),
      ) ?? metricEntity;
    const inspectorHtml = renderToStaticMarkup(
      React.createElement(InspectorDrawer, {
        entities: dataset.entities,
        buses: dataset.buses,
        flows: dataset.flows,
        selectedEntityId: metricAndFieldsEntity.id,
        selectedBusId: null,
        activeFlow: null,
        stepIndex: 0,
        paramValues: {},
        onParamChange: () => {},
        onSelectEntity: () => {},
        onDrillDown: () => {},
        onJumpToStep: () => {},
        specCatalog,
      }),
    );
    expect(inspectorHtml).toContain('data-inspector-metrics-section="true"');
    expect(inspectorHtml).toContain('Performance &amp; Key Parameters');
    expect(inspectorHtml).toContain('data-inspector-fields-open="false"');
    expect(inspectorHtml).not.toMatch(/\bL[1-4]\b/);

    // 2. TopBar renders 3D Schematic | 2D Schematic segmented switch with zero L1/L2/L3 labels
    const topBarHtml = renderToStaticMarkup(
      React.createElement(TopBar, {
        title: 'OneStorageWiki',
        entities: dataset.entities,
        flows: dataset.flows,
        zoomEntityId: null,
        onZoomChange: () => {},
        activeFlowId: null,
        compareFlowId: null,
        compareEnabled: false,
        onOpenFlowPicker: () => {},
        onToggleCompare: () => {},
        viewMode: 'iso',
        onViewModeChange: () => {},
        theme: 'light',
        onToggleTheme: () => {},
        onOpenSearch: () => {},
        hasStackConfigurator: true,
        stackDecidedCount: 9,
        stackTotalLayers: 9,
        onOpenStackBuilder: () => {},
        showSpecGovernanceLinks: false,
        onToggleSpecGovernanceLinks: () => {},
      }),
    );
    expect(topBarHtml).toContain('data-topbar-mode-switch="true"');
    expect(topBarHtml).toContain('3D');
    expect(topBarHtml).toContain('2D');
    expect(topBarHtml).not.toMatch(/\bL[1-4]\b/);

    // 3. StackWelcome renders Show My Architecture / Build My Architecture CTAs
    const welcomeWithSelectionHtml = renderToStaticMarkup(
      React.createElement(StackWelcome, {
        isOpen: true,
        config,
        selection,
        profile,
        displayMode: 'hide-bypassed',
        autoAdjustedNotices: [],
        savedStacks: [],
        onSelectOption: () => {},
        onClearLayer: () => {},
        onDismissNotices: () => {},
        onSetDisplayMode: () => {},
        onLoadSavedStackAndShow: () => {},
        onConfirmLayout: () => {},
      }),
    );
    expect(welcomeWithSelectionHtml).toContain('Show My Architecture');

    const emptyProfile = resolveActiveStackProfile(dataset, config, {}, 'hide-bypassed');
    const welcomeEmptyHtml = renderToStaticMarkup(
      React.createElement(StackWelcome, {
        isOpen: true,
        config,
        selection: {},
        profile: emptyProfile,
        displayMode: 'hide-bypassed',
        autoAdjustedNotices: [],
        savedStacks: [],
        onSelectOption: () => {},
        onClearLayer: () => {},
        onDismissNotices: () => {},
        onSetDisplayMode: () => {},
        onLoadSavedStackAndShow: () => {},
        onConfirmLayout: () => {},
      }),
    );
    expect(welcomeEmptyHtml).toContain('Build My Architecture');

    // 4. PipelineStageColumn & PipelineNodeCard render Source-of-Truth spec badges & KPI chips
    const stageWithKpi = graph.mainStages.find((s) =>
      s.visibleNodes.some((n) => n.headlineMetrics.length > 0),
    )!;
    const nodeWithKpi = stageWithKpi.visibleNodes.find((n) => n.headlineMetrics.length > 0)!;
    const stageHtml = renderToStaticMarkup(
      React.createElement(PipelineStageColumn, {
        stage: stageWithKpi,
        mode: 'desktop',
        theme: 'light',
        selectedEntityId: null,
        hoveredEntityId: null,
        spotlightEntityIds: new Set<string>(),
        spotlightStageIds: new Set<string>(),
        hasSpotlight: false,
        activeSpecLensId: null,
        specCatalog,
        onToggleStage: () => {},
        onSelectEntity: () => {},
        onHoverEntity: () => {},
        onHoverStage: () => {},
        onOpenStageInIso: () => {},
      }),
    );
    expect(stageHtml).toContain('data-pipeline-stage-spec-badges="true"');
    if (stageWithKpi.headlineMetrics.length > 0) {
      expect(stageHtml).toContain('data-pipeline-stage-kpi-chips="true"');
    }
    const foldedSpecBadgeMatches = stageHtml.match(/data-pipeline-spec-badge="/g) ?? [];
    expect(foldedSpecBadgeMatches.length).toBeLessThanOrEqual(1);

    const nodeHtml = renderToStaticMarkup(
      React.createElement(PipelineNodeCard, {
        item: nodeWithKpi,
        theme: 'light',
        stageAccentColor: stageWithKpi.accentColor,
        isSelected: false,
        isHovered: false,
        isConnectedToSpotlight: false,
        isDimmedBySpotlight: false,
        specLensActive: false,
        isSpecLensLit: false,
        specLensColor: null,
        specDots: [],
        onSelect: () => {},
        onHoverChange: () => {},
      }),
    );
    expect(nodeHtml).toContain('data-pipeline-node-kpi-chips="true"');
    expect(nodeHtml).toContain('data-pipeline-node-spec-badge="true"');

    // 5. PipelineEdgeLayer hides spec governance links when showSpecGovernanceLinks=false and shows them when true
    const governanceEdge = layout.edges.find((e) => e.connection.isSpecGovernance)!;
    expect(governanceEdge).toBeDefined();
    const edgesHiddenHtml = renderToStaticMarkup(
      React.createElement(PipelineEdgeLayer, {
        edges: layout.edges,
        bounds: layout.bounds,
        theme: 'light',
        selectedLinkId: null,
        hoveredEdgeId: null,
        spotlightEdgeIds: new Set<string>(),
        hasSpotlight: false,
        activeSpecLensId: null,
        specCatalog,
        livePacketsActive: false,
        showSpecGovernanceLinks: false,
        nandBay: layout.nandBay,
        sidebandDividerY: layout.sidebandDividerY,
        sidebandCenterX: layout.sidebandCenterX,
        dividerSpanX: { minX: layout.bounds.minX, maxX: layout.bounds.maxX },
        onSelectLink: () => {},
        onHoverEdge: () => {},
      }),
    );
    const escapedGovId = governanceEdge.id.replace(/>/g, '&gt;');
    expect(edgesHiddenHtml).not.toContain(`data-pipeline-edge="${escapedGovId}"`);
    expect(edgesHiddenHtml).toContain('data-pipeline-nand-connector="true"');
    expect(edgesHiddenHtml).toContain('ONFI / Toggle');

    const edgesShownHtml = renderToStaticMarkup(
      React.createElement(PipelineEdgeLayer, {
        edges: layout.edges,
        bounds: layout.bounds,
        theme: 'light',
        selectedLinkId: null,
        hoveredEdgeId: null,
        spotlightEdgeIds: new Set<string>(),
        hasSpotlight: false,
        activeSpecLensId: null,
        specCatalog,
        livePacketsActive: false,
        showSpecGovernanceLinks: true,
        nandBay: layout.nandBay,
        sidebandDividerY: layout.sidebandDividerY,
        sidebandCenterX: layout.sidebandCenterX,
        dividerSpanX: { minX: layout.bounds.minX, maxX: layout.bounds.maxX },
        onSelectLink: () => {},
        onHoverEdge: () => {},
      }),
    );
    expect(edgesShownHtml).toContain(`data-pipeline-edge="${escapedGovId}"`);

    // 6. Full StackPipelineCanvas SSR: calm 3-control bar (Fold/Expand, Signals popover, Edit Setup),
    //    foldable 3D NAND bay & Sideband divider pill, zero L1-L4 badges, and EXACTLY ONE Reset View button
    const canvasHtml = renderToStaticMarkup(
      React.createElement(StackPipelineCanvas, {
        dataset,
        stackProfile: profile,
        stackDisplayMode: 'hide-bypassed',
        stackConfigurator: config,
        stackPreview: null,
        expandedStageIds: [],
        activePlanes: ALL_PLANES,
        selectedEntityId: null,
        selectedLinkId: null,
        activeFlow: null,
        activeStep: null,
        mutatedEntityIds: [],
        activeSpecLensId: null,
        specCatalog,
        showLegend: false,
        livePacketsActive: false,
        showSpecGovernanceLinks: false,
        cameraFocusRegionId: null,
        cameraFocusNonce: 0,
        theme: 'light',
        leftPanelWidth: 0,
        fitAllNonce: 0,
        onToggleStage: () => {},
        onExpandAllStages: () => {},
        onCollapseAllStages: () => {},
        onSelectEntity: () => {},
        onSelectLink: () => {},
        onOpenStageInIso: () => {},
        onOpenStackBuilder: () => {},
        onSetShowLegend: () => {},
        onTogglePlane: () => {},
        onSetShowSpecGovernanceLinks: () => {},
        onFocusRegion: () => {},
        onResetView: () => {},
      }),
    );
    expect(canvasHtml).toContain('data-pipeline-ui="expand-collapse-all"');
    expect(canvasHtml).toContain('data-pipeline-ui="signals-menu"');
    expect(canvasHtml).toContain('data-pipeline-ui="edit-setup"');
    expect(canvasHtml).toContain('data-pipeline-nand-toggle="true"');
    expect(canvasHtml).toContain('data-pipeline-sideband-toggle="true"');
    expect((canvasHtml.match(/data-reset-view-button="true"/g) ?? []).length).toBe(1);
    // Strip HTML title tooltips (raw registry CPU cache summaries) and valid CPU cache metrics before asserting zero L1-L4 badges
    const canvasWithoutTooltipsAndCache = canvasHtml
      .replace(/title="[^"]*"/g, '')
      .replace(/\bL[1-3]\/Core\b/g, '');
    expect(canvasWithoutTooltipsAndCache).not.toMatch(/\bL[1-4]\b/);

    // 7. Makeover A (4x3 Stack x I/O Matrix) & Makeover B (SyncedStackDeck) layout & cross-deck anchor sync
    const matrixModel = buildStackMatrixModel({
      dataset,
      stackProfile: profile,
      stackDisplayMode: 'hide-bypassed',
      expandedCellIds: [],
      activePlanes: ALL_PLANES,
    });
    expect(matrixModel.columns).toHaveLength(4);
    expect(matrixModel.rows).toHaveLength(3);
    expect(matrixModel.nandArray).not.toBeNull();
    const matrixLayout = computeStackMatrixLayout(matrixModel, { orientation: 'horizontal' });
    expect(matrixLayout.columnHeaders).toHaveLength(4);
    expect(matrixLayout.rowHeaders).toHaveLength(3);
    for (let i = 0; i < matrixLayout.cells.length; i += 1) {
      for (let j = i + 1; j < matrixLayout.cells.length; j += 1) {
        expect(
          rectsOverlapStrict(matrixLayout.cells[i]!.rect, matrixLayout.cells[j]!.rect),
          `matrix cells ${matrixLayout.cells[i]!.id} and ${matrixLayout.cells[j]!.id} overlap`,
        ).toBe(false);
      }
    }
    expect(
      resolvePhysicalHardwareAnchors('host-app-spdk-userspace', dataset.entities, dataset.buses)
        .length,
    ).toBeGreaterThan(0);
    const deckHtml = renderToStaticMarkup(
      React.createElement(SyncedStackDeck, {
        entities: dataset.entities,
        buses: dataset.buses,
        activePlanes: [...PlaneIdValues],
        stackProfile: profile,
        stackDisplayMode: 'hide-bypassed',
        selectedEntityId: null,
        hoveredCanvasEntityId: null,
        activeStep: null,
        mutatedEntityIds: [],
        leftPanelWidth: 0,
        isOpen: true,
        onToggleOpen: () => {},
        theme: 'light',
        onSelectEntity: () => {},
        onHoverDeckEntity: () => {},
      }),
    );
    expect(deckHtml).toContain('data-iso-ui="synced-stack-deck"');
    expect(deckHtml).toContain('data-synced-deck-col="hostCol"');
    expect(deckHtml).toContain('data-synced-deck-col="fabricCol"');
    expect(deckHtml).toContain('data-synced-deck-col="deviceCol"');
    expect(deckHtml).toContain('data-synced-deck-col="mediaCol"');
  });

  it('resolves Build123d CAD hardware sprites strictly for physical hardware and renders native SVG <image> with zero foreignObject', () => {
    const dataset = loadAtlasRegistry();
    const byId = new Map(dataset.entities.map((e) => [e.id, e]));

    // 1. All 6 catalog specs expose valid cad-sprites/*.png hrefs and natural dimensions
    const spriteSpecs = Object.values(CAD_HARDWARE_SPRITES);
    expect(spriteSpecs).toHaveLength(6);
    for (const spec of spriteSpecs) {
      expect(spec.href).toMatch(/cad-sprites\/[a-z0-9-]+\.png$/);
      expect(spec.naturalWidth).toBeGreaterThanOrEqual(640);
      expect(spec.naturalHeight).toBeGreaterThanOrEqual(440);
      expect(spec.label.trim().length).toBeGreaterThan(10);
    }

    // 2. Zone-level resolution: physical hardware roots resolve to exact CAD models; mental-model & SW planes return null
    expect(resolveZoneCadSprite(byId.get('host-system')!)?.key).toBe('host-server-board');
    expect(resolveZoneCadSprite(byId.get('pcie-interconnect-root')!)?.key).toBe('pcie-fabric-switch');
    expect(resolveZoneCadSprite(byId.get('ssd-soc-platform')!)?.key).toBe('ssd-controller-soc');
    expect(resolveZoneCadSprite(byId.get('hbf-cube-device')!)?.key).toBe('nand-3d-stack');

    for (const ent of dataset.entities) {
      if (
        ent.layerKind === 'protocol-plane' ||
        ent.layerKind === 'logical-plane' ||
        ent.layerKind === 'compliance-plane' ||
        ent.layerKind === 'software-plane'
      ) {
        expect(
          resolveZoneCadSprite(ent),
          `zone sprite must be null for non-physical entity "${ent.id}" (${ent.layerKind})`,
        ).toBeNull();
        expect(
          resolveBlockCadSprite(ent),
          `block sprite must be null for non-physical entity "${ent.id}" (${ent.layerKind})`,
        ).toBeNull();
      }
    }

    // 3. Block-level resolution: discrete physical hardware modules resolve accurately;
    //    internal on-die IP blocks, connectors, logical/model, firmware & SW blocks return null
    expect(resolveBlockCadSprite(byId.get('host-dram-memory')!)?.key).toBe('dram-dimm');
    expect(resolveBlockCadSprite(byId.get('ssd-dram-write-buffer')!)?.key).toBe('dram-dimm');
    expect(resolveBlockCadSprite(byId.get('ssd-pmic-plp-hw')!)?.key).toBe('capacitor-pmic');
    expect(resolveBlockCadSprite(byId.get('nand-package')!)?.key).toBe('nand-3d-stack');
    expect(resolveBlockCadSprite(byId.get('pcie-switch-domain')!)?.key).toBe('pcie-fabric-switch');
    expect(resolveBlockCadSprite(byId.get('pcie-edsff-connector')!)).toBeNull();
    expect(resolveBlockCadSprite(byId.get('rc-host-bridge')!)).toBeNull();
    expect(resolveBlockCadSprite(byId.get('host-cpu-core')!)).toBeNull();
    expect(resolveBlockCadSprite(byId.get('ssd-host-frontend')!)).toBeNull();

    // Logical NAND archetypes (non-media-* categories) & model-spec band blocks must NEVER match CAD sprites
    expect(resolveBlockCadSprite(byId.get('nvme-namespace')!)).toBeNull();
    expect(resolveBlockCadSprite(byId.get('nvme-endurance-group')!)).toBeNull();
    expect(resolveBlockCadSprite(byId.get('nvme-cmb-pmr')!)).toBeNull();
    expect(resolveBlockCadSprite(byId.get('nvme-controller')!)).toBeNull();
    expect(resolveBlockCadSprite(byId.get('ocp-telemetry-engine')!)).toBeNull();
    expect(resolveBlockCadSprite(byId.get('ssd-pmic-plp-hw')!, { sheetBand: 'model-spec' })).toBeNull();

    // 4. Native SVG <image> rendering on folded physical zone (unobstructed CAD board + SW callout card)
    //    vs clean vector blueprint on folded Band B zone & clean fallback when showCadSprites=false or top-down
    const foldedLayout = computeUnifiedSinglePageLayout({
      entities: dataset.entities,
      buses: dataset.buses,
      zoomEntityId: null,
      activePlanes: PlaneIdValues as unknown as PlaneId[],
      expandedZoneIds: [],
    });
    const hostFoldedNode = foldedLayout.zones.find((z) => z.entity.id === 'host-system')!;
    const nvmeFoldedNode = foldedLayout.zones.find((z) => z.entity.id === 'nvme-subsystem')!;
    expect(hostFoldedNode).toBeDefined();
    expect(nvmeFoldedNode).toBeDefined();

    const commonZoneProps = {
      theme: 'light' as const,
      isActive: false,
      isFocused: false,
      isSelected: false,
      isHovered: false,
      isMutated: false,
      isDimmed: false,
      onSelect: () => {},
      onDrillDown: () => {},
      onHoverChange: () => {},
    };

    const hostSpriteSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoZone, {
          ...commonZoneProps,
          node: hostFoldedNode,
          showCadSprites: true,
          cadViewPreset: 'isometric',
        }),
      ),
    );
    expect(hostSpriteSvg).toContain('data-cad-sprite="host-server-board"');
    expect(hostSpriteSvg).toContain('data-folded-cad-callout="true"');
    expect(hostSpriteSvg).toContain('data-iso-ui="folded-cad-leader"');
    expect(hostSpriteSvg).not.toMatch(/foreignObject/i);

    const hostVectorFallbackSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoZone, {
          ...commonZoneProps,
          node: hostFoldedNode,
          showCadSprites: false,
          cadViewPreset: 'isometric',
        }),
      ),
    );
    expect(hostVectorFallbackSvg).not.toContain('data-cad-sprite=');
    expect(hostVectorFallbackSvg).not.toContain('data-folded-cad-callout="true"');

    const hostTopDownSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoZone, {
          ...commonZoneProps,
          node: hostFoldedNode,
          showCadSprites: true,
          cadViewPreset: 'top-down',
        }),
      ),
    );
    expect(hostTopDownSvg).not.toContain('data-cad-sprite=');

    const nvmeBlueprintSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoZone, {
          ...commonZoneProps,
          node: nvmeFoldedNode,
          showCadSprites: true,
          cadViewPreset: 'isometric',
        }),
      ),
    );
    expect(nvmeBlueprintSvg).not.toContain('data-cad-sprite=');
    expect(nvmeBlueprintSvg).not.toMatch(/foreignObject/i);

    // 5. Expanded physical silicon block renders native SVG <image> when showCadSprites=true
    const expandedSsdLayout = computeUnifiedSinglePageLayout({
      entities: dataset.entities,
      buses: dataset.buses,
      zoomEntityId: null,
      activePlanes: PlaneIdValues as unknown as PlaneId[],
      expandedZoneIds: ['ssd-soc-platform'],
    });
    const plpBlockNode = expandedSsdLayout.blocks.find((b) => b.entity.id === 'ssd-pmic-plp-hw')!;
    expect(plpBlockNode).toBeDefined();
    const plpBlockSvg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(IsoBlock, {
          node: plpBlockNode,
          theme: 'light',
          isActive: false,
          isFocused: false,
          isSelected: false,
          isHovered: false,
          isMutated: false,
          isDimmed: false,
          showCadSprites: true,
          cadViewPreset: 'isometric',
          onSelect: () => {},
          onHoverChange: () => {},
        }),
      ),
    );
    expect(plpBlockSvg).toContain('data-cad-sprite="capacitor-pmic"');
    expect(plpBlockSvg).not.toMatch(/foreignObject/i);

    // 6. Store default, toggle, and resetCadView behavior for showCadSprites
    const store = useAtlasStore;
    try {
      expect(store.getState().showCadSprites).toBe(true);
      store.getState().setShowCadSprites(false);
      expect(store.getState().showCadSprites).toBe(false);
      store.getState().resetCadView();
      expect(store.getState().showCadSprites).toBe(true);
    } finally {
      store.setState({ showCadSprites: true });
    }
  });

  it('supercharges GlobalSearchModal across KPIs, parameters, logs, registers, and OCP spec requirements with zero L1-L4 or Show All labels', () => {
    const dataset = loadAtlasRegistry();

    const search = (query: string) =>
      computeGlobalSearchResults({
        query,
        entities: dataset.entities,
        buses: dataset.buses,
        flows: dataset.flows,
      });

    // 1. KPI & parameter queries find matching entities AND KPI items with crisp KPI match badges
    const wafResults = search('WAF');
    const wafKpis = wafResults.filter((r) => r.kind === 'kpi');
    const wafEntities = wafResults.filter((r) => r.kind === 'entity');
    expect(wafKpis.length).toBeGreaterThan(0);
    expect(wafKpis.some((k) => k.matchBadge.startsWith('KPI:') && /WAF/i.test(k.matchBadge))).toBe(true);
    expect(wafEntities.length).toBeGreaterThan(0);
    expect(
      wafEntities.some((e) =>
        e.matchReasons.some((m) => m.kind === 'kpi' && /WAF/i.test(m.text)),
      ),
    ).toBe(true);

    const opResults = search('OP');
    expect(opResults.some((r) => r.kind === 'kpi' && /\bOP\b/i.test(`${r.title} ${r.matchBadge}`))).toBe(
      true,
    );

    const kiopsResults = search('KIOPS');
    expect(kiopsResults.some((r) => r.kind === 'kpi' && /KIOPS/i.test(r.metricValue))).toBe(true);

    const tprogResults = search('tPROG');
    expect(tprogResults.some((r) => r.kind === 'kpi' && /tPROG/i.test(`${r.title} ${r.matchBadge}`))).toBe(
      true,
    );
    expect(tprogResults.some((r) => r.kind === 'entity')).toBe(true);

    const tbersResults = search('tBERS');
    expect(tbersResults.some((r) => r.kind === 'kpi' && /tBERS/i.test(`${r.title} ${r.matchBadge}`))).toBe(
      true,
    );

    const uberResults = search('UBER');
    expect(uberResults.some((r) => r.kind === 'kpi' && /UBER/i.test(`${r.title} ${r.matchBadge}`))).toBe(
      true,
    );

    // 2. OCP requirement, log & register queries surface Registers & Specs + match-reason badges
    const smart19Results = search('SMART-19');
    expect(smart19Results[0]?.kind).toBe('spec');
    expect(smart19Results[0]?.title).toMatch(/^SMART-19\b/i);
    expect(
      smart19Results.some(
        (r) =>
          r.kind === 'spec' &&
          /SMART-19/i.test(r.title) &&
          r.matchReasons.some((m) => m.kind === 'reg') &&
          r.matchReasons.some((m) => m.kind === 'spec' && /§4\.8\.6/.test(m.text)),
      ),
    ).toBe(true);
    expect(
      smart19Results.some(
        (r) =>
          r.kind === 'entity' &&
          r.matchReasons.some((m) => /SMART-19|4\.8\.6/i.test(m.text)),
      ),
    ).toBe(true);

    // Duplicate titles across entities are disambiguated by entity shortLabel
    const wafTitles = wafResults.map((r) => r.title.trim().toLowerCase());
    expect(new Set(wafTitles).size).toBe(wafTitles.length);

    const crash5Results = search('CRASH-5');
    expect(crash5Results.some((r) => r.kind === 'kpi' && /CRASH-5/i.test(r.title))).toBe(true);
    expect(crash5Results.some((r) => r.kind === 'spec')).toBe(true);

    const logC0Results = search('Log C0h');
    expect(logC0Results.some((r) => r.kind === 'spec' && /Log C0h/i.test(r.offset ?? r.subtitle))).toBe(
      true,
    );

    const secSectionResults = search('OCP v2.8 §4.8.6');
    expect(
      secSectionResults.some(
        (r) =>
          r.kind === 'spec' &&
          r.matchReasons.some((m) => m.kind === 'spec' && /OCP v2\.8 §4\.8\.6/.test(m.text)),
      ),
    ).toBe(true);

    // 3. GlobalSearchModal SSR renders all 6 quick filter pills with zero Show All and zero L1-L4 badges
    const modalHtml = renderToStaticMarkup(
      React.createElement(GlobalSearchModal, {
        isOpen: true,
        onClose: () => {},
        entities: dataset.entities,
        buses: dataset.buses,
        flows: dataset.flows,
        onSelectEntity: () => {},
        onSelectFlow: () => {},
        onSelectBus: () => {},
      }),
    );
    expect(modalHtml).toContain('data-search-filter="all"');
    expect(modalHtml).toContain('data-search-filter="entity"');
    expect(modalHtml).toContain('data-search-filter="kpi"');
    expect(modalHtml).toContain('data-search-filter="spec"');
    expect(modalHtml).toContain('data-search-filter="flow"');
    expect(modalHtml).toContain('data-search-filter="bus"');
    expect(modalHtml).toContain('aria-pressed="true"');
    expect(modalHtml).toContain('role="listbox"');
    expect(modalHtml).toContain('role="option"');
    expect(modalHtml).toContain('aria-activedescendant="global-search-option-0"');
    expect(modalHtml).toContain('data-idx="0"');
    expect(modalHtml).toContain('KPIs &amp; Params');
    expect(modalHtml).toContain('Registers &amp; Specs');
    expect(modalHtml).not.toContain('Show All');
    expect(modalHtml).not.toMatch(/\bL[1-4]\b/);
  });

  it('extracts and renders collapsed-by-default Validation & Telemetry Hooks accordion in InspectorDrawer', () => {
    const dataset = loadAtlasRegistry();
    const specCatalog = buildSpecCatalog(dataset.entities, dataset.buses);

    // Pick a real entity with mandatory OCP overlays / SMART-19 / Log C0h hooks
    const hookEntity = dataset.entities.find(
      (e) =>
        e.specOverlays.some((ov) => ov.requirementLevel === 'mandatory') &&
        (e.metrics?.length ?? 0) > 0,
    )!;
    expect(hookEntity).toBeDefined();

    const hooks = extractEntityValidationHooks(hookEntity);
    expect(hooks.length).toBeGreaterThan(0);
    expect(hooks[0].kind).toBe('mandatory');
    expect(hooks.every((h) => h.specRef.trim().length > 0)).toBe(true);

    const html = renderToStaticMarkup(
      React.createElement(InspectorDrawer, {
        entities: dataset.entities,
        buses: dataset.buses,
        flows: dataset.flows,
        selectedEntityId: hookEntity.id,
        selectedBusId: null,
        activeFlow: null,
        stepIndex: 0,
        paramValues: {},
        onParamChange: () => {},
        onSelectEntity: () => {},
        onDrillDown: () => {},
        onJumpToStep: () => {},
        specCatalog,
      }),
    );
    expect(html).toContain('data-inspector-validation-section="true"');
    expect(html).toContain('data-inspector-validation-open="false"');
    expect(html).toContain(`Validation &amp; Telemetry Hooks (${hooks.length})`);
    expect(html).not.toMatch(/\bL[1-4]\b/);

    // Entity with no mandatory overlays or telemetry signals stays calm (omits validation accordion)
    const calmEntity: Entity = {
      id: 'calm-test-block',
      name: 'Calm Test Block',
      shortLabel: 'Calm Block',
      category: 'hardware-unit',
      planeTags: ['in-band-data'],
      parentId: null,
      zoneColor: '#2563EB',
      iconType: 'chip',
      summary: 'Simple stateless routing stage.',
      deepDetails: '',
      specOverlays: [
        {
          specName: 'Internal Spec 1.0',
          sectionRef: 'Sec. 1.1',
          requirementLevel: 'informative',
          fieldsOrRegisters: [],
          notes: 'Informative overview note.',
          sourceCitation: 'Internal Spec 1.0 Sec. 1.1',
        },
      ],
      sourceCitation: 'Internal Spec 1.0',
    };
    expect(extractEntityValidationHooks(calmEntity)).toHaveLength(0);
    const calmHtml = renderToStaticMarkup(
      React.createElement(InspectorDrawer, {
        entities: [calmEntity],
        buses: [],
        flows: [],
        selectedEntityId: calmEntity.id,
        selectedBusId: null,
        activeFlow: null,
        stepIndex: 0,
        paramValues: {},
        onParamChange: () => {},
        onSelectEntity: () => {},
        onDrillDown: () => {},
        onJumpToStep: () => {},
        specCatalog: buildSpecCatalog([calmEntity], []),
      }),
    );
    expect(calmHtml).not.toContain('data-inspector-validation-section="true"');

    // Textbook / informative overlays never leak into validation hooks, and fieldless normative
    // overlays format titles as "<shortSpec> · <section>" rather than raw sectionRef strings.
    const mixedOverlayEntity: Entity = {
      ...calmEntity,
      id: 'mixed-overlay-test-block',
      specOverlays: [
        {
          specName: 'Inside Solid State Drives (2nd Ed.)',
          sectionRef: 'Sec. 7.3 (Tables 7.2-7.3), Sec. 9.1.3.8 (Fig. 9.3)',
          requirementLevel: 'mandatory',
          fieldsOrRegisters: [],
          notes: 'Textbook discussion of PLP capacitor sizing and SMART telemetry.',
          sourceCitation: 'Inside Solid State Drives (2nd Ed.) Sec. 7.3',
        },
        {
          specName: 'OCP Datacenter NVMe SSD Specification v2.8',
          sectionRef: 'Sec. 4.8.6 (Table 42)',
          requirementLevel: 'informative',
          fieldsOrRegisters: [],
          notes: 'Informative SMART-19 background note.',
          sourceCitation: 'OCP DSSD v2.8 §4.8.6',
        },
        {
          specName: 'OCP Datacenter NVMe SSD Specification v2.8',
          sectionRef: 'Sec. 4.10.2 (Table 55), Sec. 4.10.3',
          requirementLevel: 'mandatory',
          fieldsOrRegisters: [],
          notes: 'PLP-1 mandatory power loss hold-up requirement.',
          sourceCitation: 'OCP DSSD v2.8 §4.10.2',
        },
      ],
    };
    const mixedHooks = extractEntityValidationHooks(mixedOverlayEntity);
    expect(mixedHooks).toHaveLength(1);
    expect(mixedHooks[0].title).toBe('OCP v2.8 · Sec. 4.10.2');
    expect(mixedHooks[0].kind).toBe('mandatory');
  });

  it('maintains expanded 3D block/subzone breathing room and auto-focuses only active flow root domains in Map mode', () => {
    const dataset = loadAtlasRegistry();

    // 1. Expanded SSD Controller SoC block vertical gap >= 44u (prevents adjacent KPI pill touch)
    const expandedSsd = computeUnifiedSinglePageLayout({
      entities: dataset.entities,
      buses: dataset.buses,
      zoomEntityId: null,
      activePlanes: PlaneIdValues as unknown as PlaneId[],
      expandedZoneIds: ['ssd-soc-platform'],
    });
    const ssdBlocks = expandedSsd.blocks.filter((b) => b.visibleParentId === 'ssd-soc-platform');
    const col0Blocks = ssdBlocks
      .filter((b) => Math.abs(b.rect.x - ssdBlocks[0].rect.x) < 1)
      .sort((a, b) => a.rect.y - b.rect.y);
    expect(col0Blocks.length).toBeGreaterThanOrEqual(2);
    const rowGapY = col0Blocks[1].rect.y - (col0Blocks[0].rect.y + col0Blocks[0].rect.height);
    expect(rowGapY).toBeGreaterThanOrEqual(44);

    // 2. Expanded Host System dissolves shared outer board into 5 detached tier decks with >= 90u open corridors
    const expandedHost = computeUnifiedSinglePageLayout({
      entities: dataset.entities,
      buses: dataset.buses,
      zoomEntityId: null,
      activePlanes: PlaneIdValues as unknown as PlaneId[],
      expandedZoneIds: ['host-system'],
    });
    const hostRootNode = expandedHost.zones.find((z) => z.entity.id === 'host-system')!;
    expect(hostRootNode.isFramelessDomainGroup).toBe(true);
    const hostSubZones = expandedHost.zones
      .filter((z) => z.depth === 2 && z.visibleParentId === 'host-system')
      .sort((a, b) => a.rect.y - b.rect.y);
    expect(hostSubZones.map((z) => z.entity.id)).toEqual([
      'host-tier-application',
      'host-tier-userspace',
      'host-tier-virtualization',
      'host-os-kernel',
      'host-tier-hardware',
    ]);
    expect(hostSubZones.map((z) => z.stackBandKind)).toEqual([
      'application',
      'userspace',
      'virtualization',
      'kernel',
      'hardware',
    ]);
    for (let i = 0; i < hostSubZones.length - 1; i += 1) {
      const gapY =
        hostSubZones[i + 1].rect.y - (hostSubZones[i].rect.y + hostSubZones[i].rect.height);
      expect(gapY).toBeGreaterThanOrEqual(90);
    }
    // Only Physical HW Board is physical-chassis; Application, User Space, Virt & OS Kernel are software-plane detached decks
    expect(hostSubZones.filter((z) => z.layerKind === 'physical-chassis').map((z) => z.entity.id)).toEqual([
      'host-tier-hardware',
    ]);
    // Inside Physical HW Board, CPU/DDR5 silicon rows sit cleanly separated above PCIe Root Complex / IOMMU rows
    const cpuCoreBlock = expandedHost.nodesById['host-cpu-core'];
    const dramBlock = expandedHost.nodesById['host-dram-memory'];
    const iommuBlock = expandedHost.nodesById['host-iommu'];
    const rootPortsBlock = expandedHost.nodesById['rc-root-ports'];
    expect(cpuCoreBlock && dramBlock && iommuBlock && rootPortsBlock).toBeTruthy();
    expect(Math.max(cpuCoreBlock.rect.y, dramBlock.rect.y)).toBeLessThan(
      Math.min(iommuBlock.rect.y, rootPortsBlock.rect.y),
    );

    // 3. Switching a guided flow to Map mode & stepping auto-expands ONLY the step's focus root domain(s)
    const store = useAtlasStore;
    const entities = store.getState().entities;
    const buses = store.getState().buses;
    const rootIds = entities.filter((e) => e.parentId === null).map((e) => e.id);
    const multiDomainFlow = store.getState().flows.find((flow) => {
      const domainSet = new Set(
        flow.steps.flatMap((s) => resolveFlowStepExpandedZoneIds(entities, buses, s)),
      );
      return domainSet.size >= 2;
    })!;
    expect(multiDomainFlow).toBeDefined();

    try {
      // Pre-expand 3 root domains before starting the flow
      const preExpanded = rootIds.slice(0, 3);
      store.getState().expandAllIsoZones(preExpanded);
      expect(store.getState().expandedIsoZoneIds).toEqual(preExpanded);

      store.getState().selectFlow(multiDomainFlow.id);
      const step0 = multiDomainFlow.steps[store.getState().stepIndex];
      const expectedStep0Domains = resolveFlowStepExpandedZoneIds(entities, buses, step0);
      expect(expectedStep0Domains.length).toBeGreaterThanOrEqual(1);
      expect(expectedStep0Domains.length).toBeLessThanOrEqual(2);

      // Switch to Map mode -> replaces stale expanded zones with ONLY step0's focus root domain(s)
      store.getState().setFlowViewMode('map');
      expect(store.getState().flowViewMode).toBe('map');
      expect(store.getState().expandedIsoZoneIds).toEqual(expectedStep0Domains);

      // Step to a step in a DIFFERENT root domain -> cleanly switches expanded domain without accumulating
      const otherStepIdx = multiDomainFlow.steps.findIndex((s) => {
        const doms = resolveFlowStepExpandedZoneIds(entities, buses, s);
        return doms.length > 0 && doms.join(',') !== expectedStep0Domains.join(',');
      });
      expect(otherStepIdx).toBeGreaterThanOrEqual(0);
      const expectedOtherDomains = resolveFlowStepExpandedZoneIds(
        entities,
        buses,
        multiDomainFlow.steps[otherStepIdx],
      );
      store.getState().setStepIndex(otherStepIdx);
      expect(store.getState().expandedIsoZoneIds).toEqual(expectedOtherDomains);

      // Exiting the flow restores pre-flow expanded zone state cleanly
      store.getState().exitFlow();
      expect(store.getState().expandedIsoZoneIds).toEqual(preExpanded);
    } finally {
      store.getState().exitFlow();
      store.setState({
        expandedIsoZoneIds: [],
        flowViewMode: 'path',
        selectedEntityId: null,
        selectedBusId: null,
        inspectorOpen: false,
      });
    }
  });

  it('trafficSimulation engine & Deep Makeover UI components render cleanly across workloads', () => {
    const dataset = loadAtlasRegistry();
    for (const wl of TRAFFIC_WORKLOAD_LIST) {
      const summary = computeTrafficSummary(wl.id);
      expect(summary.summaryLine.length).toBeGreaterThan(0);
      for (let t = 0; t < wl.tickCount; t += 1) {
        const snap = getTrafficTick(wl.id, t);
        expect(snap.workloadId).toBe(wl.id);
        expect(snap.victimBlockPages.length).toBe(8);
        expect(snap.openBlockPages.length).toBe(8);
        expect(snap.l2pRows.length).toBeGreaterThan(0);
        expect(snap.activePacketAnatomy.fields.length).toBeGreaterThanOrEqual(3);
      }
    }

    const gcTick = getTrafficTick('wl-rand-write-gc', 3);
    const fdpTick = getTrafficTick('wl-fdp-isolated', 3);
    expect(gcTick.telemetry.wafValue).toBeGreaterThan(fdpTick.telemetry.wafValue);
    expect(gcTick.victimBlockPages.filter((p) => p === 'gc').length).toBeGreaterThan(0);
    expect(fdpTick.victimBlockPages.filter((p) => p === 'gc').length).toBe(0);

    const oobTick = getTrafficTick('wl-oob-health', 3);
    expect(oobTick.oobRailActive).toBe(true);
    expect(oobTick.packets.some((p) => p.isOobRail)).toBe(true);

    const readSuspendTick = getTrafficTick('wl-read-suspend', 3);
    expect(readSuspendTick.telemetry.programSuspendActive).toBe(true);

    const model = buildStackMatrixModel({
      dataset,
      stackProfile: null,
      stackDisplayMode: 'hide-bypassed',
      expandedCellIds: [],
      activePlanes: ALL_PLANES,
      theme: 'light',
    });

    const overviewHtml = renderToStaticMarkup(
      React.createElement(OneShotOverview, {
        model,
        tick: gcTick,
        theme: 'light',
        leftPanelWidth: 0,
        oobCollapsed: false,
        onToggleOobCollapsed: () => {},
        onFocusColumn: () => {},
        onOpenLab: () => {},
        onOpenNandCutaway: () => {},
      }),
    );
    expect(overviewHtml).toContain('data-oneshot-overview="true"');
    expect(overviewHtml).toContain('host-os-cutaway.png');
    expect(overviewHtml).toContain('pcie-link-cutaway.png');
    expect(overviewHtml).toContain('controller-soc-cutaway.png');
    expect(overviewHtml).toContain('nand-state-');
    expect(overviewHtml).toContain('data-oneshot-subtier="host-tenancy"');
    expect(overviewHtml).toContain('data-oneshot-subtier="host-user"');
    expect(overviewHtml).toContain('data-oneshot-subtier="host-kernel"');
    expect(overviewHtml).toContain('data-oneshot-subtier="host-hw"');
    expect(overviewHtml).toContain('data-oneshot-subtier="pcie-phy"');
    expect(overviewHtml).toContain('data-oneshot-subtier="pcie-retimer"');
    expect(overviewHtml).toContain('data-oneshot-subtier="pcie-slot"');
    expect(overviewHtml).toContain('data-oneshot-subtier="pcie-endpoint"');
    expect(overviewHtml).toContain('data-oneshot-subtier="ctrl-fe"');
    expect(overviewHtml).toContain('data-oneshot-subtier="ctrl-ftl"');
    expect(overviewHtml).toContain('data-oneshot-subtier="ctrl-dram-sec"');
    expect(overviewHtml).toContain('data-oneshot-subtier="ctrl-be"');
    expect(overviewHtml).toContain('data-oneshot-subtier="media-silicon-hierarchy"');
    expect(overviewHtml).toContain('data-oneshot-ftl-heartbeat="true"');
    expect(overviewHtml).toContain('data-pipeline-nand-toggle="true"');
    expect(overviewHtml).toContain('data-pipeline-sideband-toggle="true"');
    expect(
      overviewHtml.replace(/title="[^"]*"/g, '').replace(/\bL[1-3]\/Core\b/g, ''),
    ).not.toMatch(/\bL[1-4]\b/);

    const labHtml = renderToStaticMarkup(
      React.createElement(FtlGcLiveStudio, {
        workloadId: 'wl-rand-write-gc',
        tick: gcTick,
        isPlaying: true,
        theme: 'dark',
        onBackToSystem: () => {},
        onSelectWorkload: () => {},
        onTogglePlay: () => {},
        onStepNext: () => {},
      }),
    );
    expect(labHtml).toContain('data-ftl-gc-studio="true"');
    expect(labHtml).toContain('ftl-gc-cutaway.png');
    expect(labHtml).toContain('Rendered in Blender 5.3 Cycles');

    const dockHtml = renderToStaticMarkup(
      React.createElement(TrafficControlDock, {
        workloadId: 'wl-rand-write-gc',
        tick: gcTick,
        isPlaying: true,
        theme: 'light',
        leftPanelWidth: 0,
        onSelectWorkload: () => {},
        onTogglePlay: () => {},
        onStepNext: () => {},
      }),
    );
    expect(dockHtml).toContain('data-traffic-dock="true"');
    expect(dockHtml).toContain('WAF 2.00×');
  });
});
