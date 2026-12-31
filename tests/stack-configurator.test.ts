import { describe, expect, it } from 'vitest';
import { buildSpecCatalog } from '../src/lib/specTrace';
import {
  applyStackSelectionChange,
  clearStackLayer,
  decodeStackSelection,
  encodeStackSelection,
  getOptionAvailability,
  getOptionImpact,
  getOptionRequirements,
  matchesConstraintClause,
  normalizeStackSelection,
  reconcileAndSelectOption,
  resolveActiveStackProfile,
  type StackSelection,
} from '../src/lib/stackConfigurator';
import { applyUrlState, parseHash, serializeState } from '../src/lib/urlState';
import { loadAtlasRegistry } from '../src/registry/loader';
import {
  StackDisplayModeValues,
  type AtlasDataset,
  type StackConfiguratorDefinition,
} from '../src/schema/atlas';
import { useAtlasStore } from '../src/store/atlasStore';

function makeSyntheticFixture(): {
  dataset: AtlasDataset;
  config: StackConfiguratorDefinition;
} {
  const config: StackConfiguratorDefinition = {
    baseActiveEntityIds: ['host-cpu', 'ctrl-core', 'media-array'],
    baseActiveBusIds: ['bus-ctrl-media'],
    excludedEntityIds: ['alt-domain'],
    layers: [
      {
        id: 'layer-compute',
        order: 2, // intentionally out-of-order in input to verify order sorting
        title: 'Execution Engine',
        shortTitle: 'Engine',
        layerGroup: 'host-sw',
        summary: 'Selects host submission driver path.',
        question: 'How does the application submit I/O?',
        whyItMatters:
          'The submission engine decides whether requests cross kernel syscalls or bypass directly to device queues. It governs peak IOPS, latency, and OS feature compatibility.',
        options: [
          {
            id: 'eng-kernel',
            label: 'Kernel Driver Path',
            shortLabel: 'Kernel',
            tagline: 'Standard OS kernel driver.',
            pros: ['Broad compatibility'],
            cons: ['Higher syscall overhead'],
            tradeoffNote: 'Routes through kernel queue layer.',
            impactTags: ['Portable', 'IRQ-based'],
            metrics: {
              latency: 3,
              iops: 3,
              cpuEfficiency: 4,
              isolation: 4,
              wafEndurance: 3,
            },
            activatesEntityIds: ['host-vfs', 'host-kernel-drv'],
            activatesBusIds: ['bus-app-vfs', 'bus-drv-ctrl'],
            recommendedFlowIds: ['flow-a'],
            flowParamOverrides: {
              'flow-a': { mode: 'standard', polling: false },
            },
            disabledWhen: [
              {
                when: { 'layer-env': ['env-direct-vf'] },
                reason: 'Host kernel driver is bypassed when VF is assigned directly to guest.',
                reconcileTo: { 'layer-env': 'env-bare' },
              },
            ],
            sourceCitation: 'Synthetic Spec 1.0, Section 2.1',
          },
          {
            id: 'eng-userspace',
            label: 'User-Space Polled Driver',
            shortLabel: 'User-Space',
            tagline: 'Direct user-space MMIO submission.',
            pros: ['Minimal latency'],
            cons: ['Dedicated CPU core'],
            tradeoffNote: 'Bypasses VFS and kernel driver via user-space mapping.',
            impactTags: ['Zero Syscall', 'Polled'],
            metrics: {
              latency: 5,
              iops: 5,
              cpuEfficiency: 2,
              isolation: 3,
              wafEndurance: 4,
            },
            activatesEntityIds: ['host-userspace-pmd'],
            bypassesEntityIds: ['host-vfs', 'host-kernel-drv'],
            bypassReason:
              'User-space polled driver talks straight to controller MMIO, bypassing VFS and kernel driver.',
            activatesBusIds: ['bus-pmd-ctrl'],
            bypassesBusIds: ['bus-app-vfs', 'bus-drv-ctrl', 'bus-ctrl-irq'],
            recommendedFlowIds: ['flow-b'],
            flowParamOverrides: {
              'flow-a': { mode: 'fast', polling: true },
            },
            disabledWhen: [
              {
                when: { 'layer-env': ['env-direct-vf'] },
                reason: 'Host user-space driver cannot own a VF already passed into a guest.',
                reconcileTo: { 'layer-env': 'env-bare' },
              },
            ],
            sourceCitation: 'Synthetic Spec 1.0, Section 2.2',
          },
          {
            id: 'eng-guest-vf',
            label: 'Guest Direct VF Driver',
            shortLabel: 'Guest VF',
            tagline: 'Guest owns hardware VF directly.',
            pros: ['Near-native VM latency'],
            cons: ['Requires SR-IOV hardware'],
            tradeoffNote: 'Eliminates hypervisor data-path mediation.',
            impactTags: ['VM Direct', 'VFIO'],
            metrics: {
              latency: 4,
              iops: 4,
              cpuEfficiency: 4,
              isolation: 5,
              wafEndurance: 3,
            },
            activatesEntityIds: ['guest-vf-drv'],
            bypassesEntityIds: ['host-vfs', 'host-kernel-drv'],
            bypassReason:
              'Guest VF driver submits directly to hardware VF queues, bypassing host VFS and kernel driver.',
            activatesBusIds: ['bus-vf-ctrl'],
            recommendedFlowIds: ['flow-b'],
            disabledWhen: [
              {
                when: { 'layer-env': ['env-bare'] },
                reason: 'Guest Direct VF driver requires a VM direct-VF environment.',
                reconcileTo: { 'layer-env': 'env-direct-vf' },
              },
            ],
            sourceCitation: 'Synthetic Spec 1.0, Section 2.3',
          },
        ],
      },
      {
        id: 'layer-env',
        order: 1,
        title: 'Deployment Environment',
        shortTitle: 'Environment',
        layerGroup: 'host-sw',
        summary: 'Selects host tenancy and isolation boundary.',
        question: 'How is the host shared across tenants?',
        whyItMatters:
          'Tenancy defines the isolation boundary between workloads and hardware functions. It gates which drivers and virtualization components participate in the I/O path.',
        options: [
          {
            id: 'env-bare',
            label: 'Single-Tenant Bare Metal',
            shortLabel: 'Bare Metal',
            tagline: 'Direct hardware ownership.',
            pros: ['Zero hypervisor overhead'],
            cons: ['Single tenant'],
            tradeoffNote: 'No virtualization layer in the I/O path.',
            impactTags: ['0% VMM Overhead'],
            metrics: {
              latency: 5,
              iops: 5,
              cpuEfficiency: 5,
              isolation: 2,
              wafEndurance: 4,
            },
            activatesEntityIds: ['host-app'],
            bypassesEntityIds: ['virt-subsystem'],
            bypassReason:
              'Bare-metal deployment runs directly on host hardware without a virtualization layer.',
            sourceCitation: 'Synthetic Spec 1.0, Section 1.1',
          },
          {
            id: 'env-direct-vf',
            label: 'Virtualized Direct VF',
            shortLabel: 'Direct VF',
            tagline: 'Hardware virtual function assigned to VM.',
            pros: ['Strong tenant isolation'],
            cons: ['Requires IOMMU translation'],
            tradeoffNote: 'Hardware virtualization isolates guest DMA.',
            impactTags: ['Hardware VF', 'Multi-Tenant'],
            metrics: {
              latency: 4,
              iops: 4,
              cpuEfficiency: 4,
              isolation: 5,
              wafEndurance: 4,
            },
            activatesEntityIds: ['virt-subsystem', 'guest-vf-drv'],
            sourceCitation: 'Synthetic Spec 1.0, Section 1.2',
          },
        ],
      },
      {
        id: 'layer-cache',
        order: 3,
        title: 'Buffer & Caching Mode',
        shortTitle: 'Buffering',
        layerGroup: 'host-sw',
        summary: 'Selects OS page cache vs pinned zero-copy buffers.',
        question: 'How are I/O data buffers managed in memory?',
        whyItMatters:
          'Buffer management controls whether payloads copy through kernel DRAM or stream zero-copy via pinned DMA pools. It directly affects cache behavior and latency jitter.',
        options: [
          {
            id: 'buf-page-cache',
            label: 'Buffered Page Cache',
            shortLabel: 'Page Cache',
            tagline: 'OS manages DRAM caching.',
            pros: ['Fast hot reads'],
            cons: ['Double memory copy'],
            tradeoffNote: 'Uses kernel page cache for read-ahead and write-back.',
            impactTags: ['DRAM Cache'],
            metrics: {
              latency: 3,
              iops: 3,
              cpuEfficiency: 3,
              isolation: 3,
              wafEndurance: 3,
            },
            activatesEntityIds: ['host-page-cache'],
            disabledWhen: [
              {
                when: { 'layer-compute': ['eng-userspace'] },
                reason:
                  'OS Page Cache is unavailable when using a user-space kernel-bypass driver.',
                reconcileTo: { 'layer-compute': 'eng-kernel' },
              },
              {
                when: { 'layer-media': ['media-zoned'] },
                reason: 'Zoned append-only namespaces bypass buffered OS page cache.',
                reconcileTo: { 'layer-media': 'media-standard' },
              },
            ],
            sourceCitation: 'Synthetic Spec 1.0, Section 3.1',
          },
          {
            id: 'buf-pinned',
            label: 'Pinned Zero-Copy DMA',
            shortLabel: 'Pinned DMA',
            tagline: 'Pre-registered huge-page DMA buffers.',
            pros: ['Zero memory copy'],
            cons: ['Manual buffer pool'],
            tradeoffNote: 'Pins buffers ahead of time for direct device DMA.',
            impactTags: ['Zero Copy'],
            metrics: {
              latency: 5,
              iops: 5,
              cpuEfficiency: 4,
              isolation: 4,
              wafEndurance: 4,
            },
            activatesEntityIds: ['host-pinned-pool'],
            bypassesEntityIds: ['host-page-cache'],
            bypassReason: 'Pinned DMA buffers bypass the kernel OS page cache.',
            sourceCitation: 'Synthetic Spec 1.0, Section 3.2',
          },
          {
            id: 'buf-locked-no-reconcile',
            label: 'Special Mode Without Reconcile Patch',
            shortLabel: 'Locked Special',
            tagline: 'Tests missing reconcileTo handling.',
            pros: ['Test case'],
            cons: ['No auto-reconcile patch'],
            tradeoffNote: 'Used to validate safe behavior when a rule omits reconcileTo.',
            impactTags: ['Test'],
            metrics: {
              latency: 2,
              iops: 2,
              cpuEfficiency: 2,
              isolation: 2,
              wafEndurance: 2,
            },
            activatesEntityIds: ['host-pinned-pool'],
            disabledWhen: [
              {
                when: { 'layer-env': ['env-bare'] },
                reason: 'Requires non-bare environment (no reconcileTo provided).',
              },
            ],
            sourceCitation: 'Synthetic Spec 1.0, Section 3.3',
          },
        ],
      },
      {
        id: 'layer-media',
        order: 4,
        title: 'Media Placement & PLP',
        shortTitle: 'Media',
        layerGroup: 'ssd-media',
        summary: 'Selects media placement and power-loss protection.',
        question: 'What SSD media placement and PLP hardware back this stack?',
        whyItMatters:
          'Media placement determines whether the SSD FTL runs device-side garbage collection or delegates sequential zones to the host. Power-loss capacitors protect volatile write buffers during sudden outages.',
        options: [
          {
            id: 'media-standard',
            label: 'Enterprise Standard + PLP',
            shortLabel: 'Std + PLP',
            tagline: 'Full L2P and power-loss capacitors.',
            pros: ['Full durability'],
            cons: ['Higher cost'],
            tradeoffNote: 'Hardware capacitors flush DRAM write cache on power loss.',
            impactTags: ['PLP Hold-Up'],
            metrics: {
              latency: 4,
              iops: 4,
              cpuEfficiency: 4,
              isolation: 4,
              wafEndurance: 4,
            },
            activatesEntityIds: ['ctrl-plp'],
            sourceCitation: 'Synthetic Spec 1.0, Section 4.1',
          },
          {
            id: 'media-zoned',
            label: 'Zoned Placement (No PLP)',
            shortLabel: 'Zoned',
            tagline: 'Sequential zones minimizing WAF.',
            pros: ['WAF near 1.0x'],
            cons: ['Sequential write constraints'],
            tradeoffNote: 'Eliminates device garbage collection via host-managed zones.',
            impactTags: ['WAF ~1.0x'],
            metrics: {
              latency: 4,
              iops: 5,
              cpuEfficiency: 4,
              isolation: 4,
              wafEndurance: 5,
            },
            activatesEntityIds: ['ctrl-zns'],
            bypassesEntityIds: ['ctrl-plp'],
            bypassReason: 'This simplified media tier omits hardware PLP capacitors.',
            recommendedFlowIds: ['flow-a'],
            flowParamOverrides: {
              'flow-a': { polling: true },
            },
            disabledWhen: [
              {
                when: { 'layer-cache': ['buf-page-cache'] },
                reason: 'Zoned placement requires bypassing the OS page cache.',
                reconcileTo: { 'layer-cache': 'buf-pinned' },
              },
            ],
            sourceCitation: 'Synthetic Spec 1.0, Section 4.2',
          },
        ],
      },
    ],
  };

  const makeEntity = (id: string, parentId: string | null) => ({
    id,
    name: id,
    shortLabel: id,
    category: 'component',
    planeTags: ['in-band-data' as const],
    parentId,
    zoneColor: '#2563eb',
    iconType: 'cpu',
    summary: `Summary for ${id}`,
    deepDetails: `Details for ${id}`,
    specOverlays: [],
    sourceCitation: 'Synthetic Spec 1.0, p. 1',
  });

  const makeBus = (id: string, fromEntityId: string, toEntityId: string) => ({
    id,
    fromEntityId,
    toEntityId,
    plane: 'in-band-data' as const,
    label: id,
    protocolLayers: ['Test'],
    summary: `Bus ${id}`,
    specOverlays: [],
    sourceCitation: 'Synthetic Spec 1.0, p. 2',
  });

  const dataset: AtlasDataset = {
    entities: [
      makeEntity('host-root', null),
      makeEntity('host-cpu', 'host-root'),
      makeEntity('host-app', 'host-root'),
      makeEntity('host-unmentioned-sibling', 'host-root'),
      makeEntity('host-vfs', 'host-root'),
      makeEntity('host-page-cache', 'host-vfs'),
      makeEntity('host-kernel-drv', 'host-root'),
      makeEntity('host-userspace-pmd', 'host-root'),
      makeEntity('host-pinned-pool', 'host-root'),
      makeEntity('virt-subsystem', 'host-root'),
      makeEntity('guest-vf-drv', 'virt-subsystem'),
      makeEntity('guest-nested-child', 'virt-subsystem'),

      makeEntity('ssd-root', null),
      makeEntity('ctrl-core', 'ssd-root'),
      makeEntity('ctrl-plp', 'ctrl-core'),
      makeEntity('ctrl-zns', 'ctrl-core'),
      makeEntity('media-array', 'ssd-root'),
      makeEntity('media-die-0', 'media-array'),
      makeEntity('media-die-1', 'media-array'),

      makeEntity('alt-domain', null),
      makeEntity('alt-child-0', 'alt-domain'),
    ],
    buses: [
      makeBus('bus-app-vfs', 'host-app', 'host-vfs'),
      makeBus('bus-drv-ctrl', 'host-kernel-drv', 'ctrl-core'),
      makeBus('bus-pmd-ctrl', 'host-userspace-pmd', 'ctrl-core'),
      makeBus('bus-vf-ctrl', 'guest-vf-drv', 'ctrl-core'),
      makeBus('bus-ctrl-irq', 'ctrl-core', 'host-cpu'),
      makeBus('bus-ctrl-media', 'ctrl-core', 'media-array'),
      makeBus('bus-alt-link', 'host-cpu', 'alt-child-0'),
    ],
    flows: [
      {
        id: 'flow-a',
        title: 'Flow A',
        domain: 'test',
        summary: 'Test flow A',
        triggerPaths: ['host'],
        parameters: [
          {
            id: 'mode',
            label: 'Mode',
            type: 'enum',
            defaultValue: 'standard',
            options: [
              { value: 'standard', label: 'Standard' },
              { value: 'fast', label: 'Fast' },
            ],
          },
          {
            id: 'polling',
            label: 'Polling',
            type: 'boolean',
            defaultValue: false,
          },
        ],
        steps: [
          {
            id: 'step-1',
            title: 'Step 1',
            explanation: 'Executes step 1',
            focusEntityId: 'ctrl-core',
            activeEntityIds: ['ctrl-core'],
            activeLinkIds: ['bus-ctrl-media'],
            stateVisualPatches: [],
            branches: [],
            specOverlays: [],
            sourceCitation: 'Synthetic Spec 1.0, p. 3',
          },
        ],
        sourceCitation: 'Synthetic Spec 1.0, p. 3',
      },
      {
        id: 'flow-b',
        title: 'Flow B',
        domain: 'test',
        summary: 'Test flow B',
        triggerPaths: ['host'],
        parameters: [],
        steps: [
          {
            id: 'step-1',
            title: 'Step 1',
            explanation: 'Executes step 1',
            focusEntityId: 'ctrl-core',
            activeEntityIds: ['ctrl-core'],
            activeLinkIds: [],
            stateVisualPatches: [],
            branches: [],
            specOverlays: [],
            sourceCitation: 'Synthetic Spec 1.0, p. 4',
          },
        ],
        sourceCitation: 'Synthetic Spec 1.0, p. 4',
      },
    ],
    stackConfigurator: config,
  };

  return { dataset, config };
}

describe('stackConfigurator pure engine', () => {
  it('normalizes partial selections without forcing defaults and supports clearing a layer', () => {
    const { config } = makeSyntheticFixture();

    expect(normalizeStackSelection(config, {})).toEqual({});

    const partial = normalizeStackSelection(config, {
      'layer-media': 'media-zoned',
      'layer-env': 'env-bare',
      'unknown-layer': 'foo',
      'layer-compute': 'non-existent-option',
    });
    expect(Object.keys(partial)).toEqual(['layer-env', 'layer-media']);
    expect(partial).toEqual({
      'layer-env': 'env-bare',
      'layer-media': 'media-zoned',
    });

    const cleared = clearStackLayer(config, partial, 'layer-env');
    expect(cleared).toEqual({ 'layer-media': 'media-zoned' });
    expect(clearStackLayer(config, cleared, 'layer-env')).toEqual(cleared);
  });

  it('evaluates matchesConstraintClause with AND semantics and treats undecided layers as non-matching', () => {
    const selection: StackSelection = { a: '1', b: '2' };
    expect(matchesConstraintClause(selection, { a: ['1', '9'] })).toBe(true);
    expect(matchesConstraintClause(selection, { a: ['1'], b: ['2'] })).toBe(true);
    expect(matchesConstraintClause(selection, { a: ['1'], b: ['9'] })).toBe(false);
    // Undecided layer c never triggers a match
    expect(matchesConstraintClause(selection, { a: ['1'], c: ['3'] })).toBe(false);
    expect(matchesConstraintClause({}, { a: ['1'] })).toBe(false);
    expect(matchesConstraintClause(selection, {})).toBe(false);
  });

  it('handles partial-selection availability, multi-rule reconcile patches, and transitive reconcile patches', () => {
    const { config } = makeSyntheticFixture();

    // When all layers are undecided, EVERY option is enabled
    for (const layer of config.layers) {
      for (const opt of layer.options) {
        expect(getOptionAvailability(config, {}, layer.id, opt.id)).toEqual({
          enabled: true,
          reasons: [],
          primaryReason: null,
        });
      }
    }

    // With only layer-env decided, layer-compute.eng-guest-vf is disabled
    const envOnly: StackSelection = { 'layer-env': 'env-bare' };
    const guestVfAvail = getOptionAvailability(config, envOnly, 'layer-compute', 'eng-guest-vf');
    expect(guestVfAvail.enabled).toBe(false);
    expect(guestVfAvail.primaryReason).toContain('VM direct-VF');
    expect(guestVfAvail.reconcilePatch).toEqual({ 'layer-env': 'env-direct-vf' });

    // Multi-rule disabled option (both user-space engine AND zoned media disable page-cache)
    const partialConflict: StackSelection = {
      'layer-compute': 'eng-userspace',
      'layer-media': 'media-zoned',
    };
    const pageCacheAvail = getOptionAvailability(
      config,
      partialConflict,
      'layer-cache',
      'buf-page-cache',
    );
    expect(pageCacheAvail.enabled).toBe(false);
    expect(pageCacheAvail.reasons).toHaveLength(2);
    expect(pageCacheAvail.reconcilePatch).toEqual({
      'layer-compute': 'eng-kernel',
      'layer-media': 'media-standard',
    });

    // Transitive reconcile check across 3 layers
    const transitiveCfg: StackConfiguratorDefinition = {
      ...config,
      layers: [
        config.layers[1], // layer-env (order 1)
        config.layers[0], // layer-compute (order 2)
        {
          id: 'layer-downstream',
          order: 3,
          title: 'Downstream',
          shortTitle: 'Down',
          layerGroup: 'host-hw',
          summary: 'Depends on eng-userspace',
          question: 'Which downstream acceleration mode?',
          whyItMatters:
            'Downstream acceleration relies on direct user-space queues. It illustrates transitive compatibility patches.',
          options: [
            {
              id: 'down-a',
              label: 'Down A',
              shortLabel: 'A',
              tagline: 'Default',
              pros: ['p'],
              cons: ['c'],
              tradeoffNote: 't',
              impactTags: ['tag'],
              metrics: { latency: 3, iops: 3, cpuEfficiency: 3, isolation: 3, wafEndurance: 3 },
              activatesEntityIds: [],
              sourceCitation: 'Synthetic Spec 1.0',
            },
            {
              id: 'down-needs-userspace',
              label: 'Down Needs Userspace',
              shortLabel: 'Needs US',
              tagline: 'Requires user-space driver',
              pros: ['p'],
              cons: ['c'],
              tradeoffNote: 't',
              impactTags: ['tag'],
              metrics: { latency: 5, iops: 5, cpuEfficiency: 3, isolation: 3, wafEndurance: 3 },
              activatesEntityIds: [],
              disabledWhen: [
                {
                  when: { 'layer-compute': ['eng-kernel', 'eng-guest-vf'] },
                  reason: 'Requires user-space driver.',
                  reconcileTo: { 'layer-compute': 'eng-userspace' },
                },
              ],
              sourceCitation: 'Synthetic Spec 1.0',
            },
          ],
        },
      ],
    };

    const vfSel: StackSelection = {
      'layer-env': 'env-direct-vf',
      'layer-compute': 'eng-guest-vf',
      'layer-downstream': 'down-a',
    };
    const transitiveAvail = getOptionAvailability(
      transitiveCfg,
      vfSel,
      'layer-downstream',
      'down-needs-userspace',
    );
    expect(transitiveAvail.enabled).toBe(false);
    expect(transitiveAvail.reconcilePatch).toEqual({
      'layer-compute': 'eng-userspace',
      'layer-env': 'env-bare',
    });

    const reconciled = reconcileAndSelectOption(
      transitiveCfg,
      vfSel,
      'layer-downstream',
      'down-needs-userspace',
    );
    expect(reconciled.selection).toEqual({
      'layer-env': 'env-bare',
      'layer-compute': 'eng-userspace',
      'layer-downstream': 'down-needs-userspace',
    });
    expect(reconciled.autoAdjusted.map((n) => ({ id: n.layerId, action: n.action }))).toEqual([
      { id: 'layer-env', action: 'switched' },
      { id: 'layer-compute', action: 'switched' },
    ]);
  });

  it('clears conflicting downstream decided layers back to undecided on applyStackSelectionChange', () => {
    const { config } = makeSyntheticFixture();
    const initial: StackSelection = {
      'layer-env': 'env-bare',
      'layer-compute': 'eng-kernel',
      'layer-cache': 'buf-page-cache',
      'layer-media': 'media-standard',
    };

    // Switching compute engine to user-space disables page-cache -> CLEARS layer-cache to undecided (does NOT silently pick buf-pinned!)
    const res = applyStackSelectionChange(config, initial, 'layer-compute', 'eng-userspace');
    expect(res.selection).toEqual({
      'layer-env': 'env-bare',
      'layer-compute': 'eng-userspace',
      'layer-media': 'media-standard',
    });
    expect(res.selection['layer-cache']).toBeUndefined();
    expect(res.autoAdjusted).toHaveLength(1);
    expect(res.autoAdjusted[0]).toMatchObject({
      layerId: 'layer-cache',
      layerTitle: 'Buffer & Caching Mode',
      fromOptionId: 'buf-page-cache',
      fromLabel: 'Buffered Page Cache',
      action: 'cleared',
    });
    expect(res.autoAdjusted[0].toOptionId).toBeUndefined();
    expect(res.autoAdjusted[0].toLabel).toBeUndefined();

    // Switching layer-env to env-direct-vf disables eng-kernel -> CLEARS layer-compute to undecided
    const res2 = applyStackSelectionChange(config, initial, 'layer-env', 'env-direct-vf');
    expect(res2.selection).toEqual({
      'layer-env': 'env-direct-vf',
      'layer-cache': 'buf-page-cache',
      'layer-media': 'media-standard',
    });
    expect(res2.autoAdjusted).toHaveLength(1);
    expect(res2.autoAdjusted[0]).toMatchObject({
      layerId: 'layer-compute',
      fromOptionId: 'eng-kernel',
      action: 'cleared',
    });
  });

  it('keeps selection unchanged when targeting a disabled option directly and reconciles cleanly via reconcileAndSelectOption', () => {
    const { config } = makeSyntheticFixture();
    const standardSel: StackSelection = {
      'layer-env': 'env-bare',
      'layer-compute': 'eng-kernel',
      'layer-cache': 'buf-page-cache',
      'layer-media': 'media-standard',
    };

    // Direct selection of disabled eng-guest-vf under env-bare is a safe no-op
    const blocked = applyStackSelectionChange(config, standardSel, 'layer-compute', 'eng-guest-vf');
    expect(blocked.selection).toEqual(standardSel);
    expect(blocked.autoAdjusted).toEqual([]);

    // 1-click reconcile switches env-bare -> env-direct-vf and selects eng-guest-vf
    const reconciled = reconcileAndSelectOption(config, standardSel, 'layer-compute', 'eng-guest-vf');
    expect(reconciled.selection).toEqual({
      'layer-env': 'env-direct-vf',
      'layer-compute': 'eng-guest-vf',
      'layer-cache': 'buf-page-cache',
      'layer-media': 'media-standard',
    });
    expect(reconciled.autoAdjusted).toHaveLength(1);
    expect(reconciled.autoAdjusted[0]).toMatchObject({
      layerId: 'layer-env',
      fromOptionId: 'env-bare',
      toOptionId: 'env-direct-vf',
      action: 'switched',
    });

    // Multi-rule reconcile: switch compatible to buf-page-cache from userspace + zoned
    const userspaceZonedSel: StackSelection = {
      'layer-env': 'env-bare',
      'layer-compute': 'eng-userspace',
      'layer-cache': 'buf-pinned',
      'layer-media': 'media-zoned',
    };
    const multiReconcile = reconcileAndSelectOption(
      config,
      userspaceZonedSel,
      'layer-cache',
      'buf-page-cache',
    );
    expect(multiReconcile.selection).toEqual({
      'layer-env': 'env-bare',
      'layer-compute': 'eng-kernel',
      'layer-cache': 'buf-page-cache',
      'layer-media': 'media-standard',
    });
    expect(multiReconcile.autoAdjusted.map((n) => ({ id: n.layerId, action: n.action }))).toEqual([
      { id: 'layer-compute', action: 'switched' },
      { id: 'layer-media', action: 'switched' },
    ]);

    // Disabled option with NO reconcileTo safely leaves selection unchanged
    const noReconcile = reconcileAndSelectOption(
      config,
      standardSel,
      'layer-cache',
      'buf-locked-no-reconcile',
    );
    expect(noReconcile.selection).toEqual(standardSel);
    expect(noReconcile.autoAdjusted).toEqual([]);
  });

  it('keeps undecided layers neutral/visible in resolveActiveStackProfile and returns null scorecard when none decided', () => {
    const { dataset, config } = makeSyntheticFixture();

    // 0/4 decided in dim-bypassed mode: undecided layers' entities stay neutral/visible; only excludedEntityIds (and unmentioned siblings) bypassed
    const emptyProfile = resolveActiveStackProfile(dataset, config, {}, 'dim-bypassed');
    expect(emptyProfile.decidedCount).toBe(0);
    expect(emptyProfile.totalLayers).toBe(4);
    expect(emptyProfile.undecidedLayerIds).toEqual([
      'layer-env',
      'layer-compute',
      'layer-cache',
      'layer-media',
    ]);
    expect(emptyProfile.scorecard).toBeNull();
    expect(emptyProfile.recommendedFlowIds).toEqual([]);
    // All layer options' entities stay neutral/active
    expect(emptyProfile.activeEntityIds.has('host-app')).toBe(true);
    expect(emptyProfile.activeEntityIds.has('virt-subsystem')).toBe(true);
    expect(emptyProfile.activeEntityIds.has('host-vfs')).toBe(true);
    expect(emptyProfile.activeEntityIds.has('host-userspace-pmd')).toBe(true);
    expect(emptyProfile.activeEntityIds.has('host-page-cache')).toBe(true);
    expect(emptyProfile.activeEntityIds.has('host-pinned-pool')).toBe(true);
    expect(emptyProfile.activeEntityIds.has('ctrl-plp')).toBe(true);
    expect(emptyProfile.activeEntityIds.has('ctrl-zns')).toBe(true);
    // Excluded domain is bypassed
    expect(emptyProfile.bypassedEntityIds.has('alt-domain')).toBe(true);
    expect(emptyProfile.bypassedEntityIds.has('alt-child-0')).toBe(true);

    // 1/4 decided: layer-env = env-bare -> bypasses virt-subsystem + subtree, while undecided layers' entities stay active!
    const oneLayerProfile = resolveActiveStackProfile(
      dataset,
      config,
      { 'layer-env': 'env-bare' },
      'dim-bypassed',
    );
    expect(oneLayerProfile.decidedCount).toBe(1);
    expect(oneLayerProfile.undecidedLayerIds).toEqual([
      'layer-compute',
      'layer-cache',
      'layer-media',
    ]);
    // Scorecard equals layer-env.env-bare metrics alone
    expect(oneLayerProfile.scorecard).toEqual({
      latency: 5,
      iops: 5,
      cpuEfficiency: 5,
      isolation: 2,
      wafEndurance: 4,
    });
    // Explicitly bypassed by env-bare + attributed to layer-env
    expect(oneLayerProfile.bypassedEntityIds.has('virt-subsystem')).toBe(true);
    expect(oneLayerProfile.bypassedEntityIds.has('guest-vf-drv')).toBe(true);
    expect(oneLayerProfile.bypassedEntityIds.has('guest-nested-child')).toBe(true);
    expect(oneLayerProfile.bypassLayerIdByEntityId['virt-subsystem']).toBe('layer-env');
    expect(oneLayerProfile.bypassLayerIdByEntityId['guest-vf-drv']).toBe('layer-env');
    // Undecided layers (compute, cache, media) stay neutral/visible!
    expect(oneLayerProfile.activeEntityIds.has('host-vfs')).toBe(true);
    expect(oneLayerProfile.activeEntityIds.has('host-userspace-pmd')).toBe(true);
    expect(oneLayerProfile.activeEntityIds.has('host-page-cache')).toBe(true);
    expect(oneLayerProfile.activeEntityIds.has('host-pinned-pool')).toBe(true);
    expect(oneLayerProfile.activeEntityIds.has('ctrl-plp')).toBe(true);
    expect(oneLayerProfile.activeEntityIds.has('ctrl-zns')).toBe(true);
  });

  it('resolves full-stack active/bypassed entities, ancestor containers, descendant propagation, excluded domains, buses, scorecard, and flow overrides', () => {
    const { dataset, config } = makeSyntheticFixture();
    const userspaceZonedSel: StackSelection = {
      'layer-env': 'env-bare',
      'layer-compute': 'eng-userspace',
      'layer-cache': 'buf-pinned',
      'layer-media': 'media-zoned',
    };

    // 1. Default displayMode is 'hide-bypassed' and 'all' is removed from StackDisplayModeValues
    expect(StackDisplayModeValues).toEqual(['dim-bypassed', 'hide-bypassed']);
    const defaultProfile = resolveActiveStackProfile(dataset, config, userspaceZonedSel);
    expect(defaultProfile.displayMode).toBe('hide-bypassed');
    expect(defaultProfile.activeEntityCount + defaultProfile.bypassedEntityCount).toBe(
      dataset.entities.length,
    );
    expect(defaultProfile.activeBusCount + defaultProfile.bypassedBusCount).toBe(
      dataset.buses.length,
    );
    expect(defaultProfile.bypassedEntityIds.has('alt-domain')).toBe(true);
    expect(defaultProfile.bypassedEntityIds.has('alt-child-0')).toBe(true);
    expect(defaultProfile.decidedCount).toBe(4);
    expect(defaultProfile.undecidedLayerIds).toEqual([]);

    // 2. Dim-bypassed mode produces the same active/bypassed partition on full 4-layer stack
    const profile = resolveActiveStackProfile(dataset, config, userspaceZonedSel, 'dim-bypassed');
    expect(profile.activeEntityIds).toEqual(defaultProfile.activeEntityIds);
    expect(profile.bypassedEntityIds).toEqual(defaultProfile.bypassedEntityIds);
    expect(profile.activeBusIds).toEqual(defaultProfile.activeBusIds);
    expect(profile.bypassedBusIds).toEqual(defaultProfile.bypassedBusIds);
    expect(profile.activeEntityCount + profile.bypassedEntityCount).toBe(dataset.entities.length);
    expect(profile.activeBusCount + profile.bypassedBusCount).toBe(dataset.buses.length);
    for (const id of profile.activeEntityIds) {
      expect(profile.bypassedEntityIds.has(id)).toBe(false);
    }

    // Ancestor containers preserved for every active entity
    const entityById = new Map(dataset.entities.map((e) => [e.id, e]));
    for (const id of profile.activeEntityIds) {
      const parentId = entityById.get(id)?.parentId;
      if (parentId !== null && parentId !== undefined) {
        expect(profile.activeEntityIds.has(parentId)).toBe(true);
      }
    }

    // Directly seeded container (media-array) propagates to unmentioned descendants (media-die-0/1)
    expect(profile.activeEntityIds.has('media-array')).toBe(true);
    expect(profile.activeEntityIds.has('media-die-0')).toBe(true);
    expect(profile.activeEntityIds.has('media-die-1')).toBe(true);

    // Ancestor-only container (host-root) stays active WITHOUT activating unmentioned sibling
    expect(profile.activeEntityIds.has('host-root')).toBe(true);
    expect(profile.bypassedEntityIds.has('host-unmentioned-sibling')).toBe(true);

    // Explicitly bypassed entities + their children carry custom bypassReason & layer attribution
    expect(profile.bypassedEntityIds.has('host-vfs')).toBe(true);
    expect(profile.bypassedEntityIds.has('host-kernel-drv')).toBe(true);
    expect(profile.bypassedEntityIds.has('host-page-cache')).toBe(true);
    expect(profile.bypassReasonByEntityId['host-vfs']).toContain('bypassing VFS');
    expect(profile.bypassLayerIdByEntityId['host-vfs']).toBe('layer-compute');
    expect(profile.bypassLayerIdByEntityId['ctrl-plp']).toBe('layer-media');

    // Excluded domain + subtree cleanly bypassed (no layer attribution)
    expect(profile.bypassedEntityIds.has('alt-domain')).toBe(true);
    expect(profile.bypassedEntityIds.has('alt-child-0')).toBe(true);
    expect(profile.bypassLayerIdByEntityId['alt-domain']).toBeUndefined();

    // Bus routing: active endpoints + bypassesBusIds strict override
    expect(profile.activeBusIds.has('bus-pmd-ctrl')).toBe(true);
    expect(profile.activeBusIds.has('bus-ctrl-media')).toBe(true);
    expect(profile.bypassedBusIds.has('bus-ctrl-irq')).toBe(true);
    expect(profile.bypassedBusIds.has('bus-app-vfs')).toBe(true);
    expect(profile.bypassedBusIds.has('bus-drv-ctrl')).toBe(true);
    expect(profile.bypassedBusIds.has('bus-vf-ctrl')).toBe(true);
    expect(profile.bypassedBusIds.has('bus-alt-link')).toBe(true);

    // Scorecard averages across 4 selected options
    expect(profile.scorecard).toEqual({
      latency: 4.8,
      iops: 5,
      cpuEfficiency: 3.8,
      isolation: 3.3,
      wafEndurance: 4.3,
    });

    // Per-option recommended flows deduplicated in layer order
    expect(profile.recommendedFlowIds).toEqual(['flow-b', 'flow-a']);

    // Flow parameter overrides merge cleanly across layers in order
    expect(profile.flowParamOverrides).toEqual({
      'flow-a': { mode: 'fast', polling: true },
    });
  });

  it('computes accurate option impact diffs including added/bypassed entities, buses, newly disabled options, and cleared decisions', () => {
    const { dataset, config } = makeSyntheticFixture();

    // 1. From empty selection {}, hovering env-bare bypasses virt-subsystem subtree & disables eng-guest-vf + buf-locked-no-reconcile
    const impactFromEmpty = getOptionImpact(dataset, config, {}, 'layer-env', 'env-bare');
    expect(impactFromEmpty.addsEntityIds).toEqual([]);
    expect(impactFromEmpty.bypassesEntityIds).toEqual(
      expect.arrayContaining(['virt-subsystem', 'guest-vf-drv', 'guest-nested-child']),
    );
    expect(impactFromEmpty.bypassesBusIds).toContain('bus-vf-ctrl');
    expect(impactFromEmpty.disablesOptions.map((d) => `${d.layerId}.${d.optionId}`)).toEqual(
      expect.arrayContaining(['layer-compute.eng-guest-vf', 'layer-cache.buf-locked-no-reconcile']),
    );
    expect(impactFromEmpty.clearsDecided).toEqual([]);

    // 2. From kernel + page-cache, hovering eng-userspace adds host-userspace-pmd, bypasses host-vfs/host-kernel-drv,
    //    bypasses bus-ctrl-irq, and CLEARS decided layer-cache (buf-page-cache)
    const kernelSel: StackSelection = {
      'layer-env': 'env-bare',
      'layer-compute': 'eng-kernel',
      'layer-cache': 'buf-page-cache',
    };
    const userspaceImpact = getOptionImpact(
      dataset,
      config,
      kernelSel,
      'layer-compute',
      'eng-userspace',
    );
    expect(userspaceImpact.addsEntityIds).toContain('host-userspace-pmd');
    expect(userspaceImpact.addsEntityIds).toContain('host-pinned-pool'); // layer-cache cleared -> pinned pool becomes neutral/visible again
    expect(userspaceImpact.bypassesEntityIds).toEqual(
      expect.arrayContaining(['host-vfs', 'host-page-cache', 'host-kernel-drv']),
    );
    expect(userspaceImpact.addsBusIds).toContain('bus-pmd-ctrl');
    expect(userspaceImpact.bypassesBusIds).toEqual(
      expect.arrayContaining(['bus-app-vfs', 'bus-drv-ctrl', 'bus-ctrl-irq']),
    );
    expect(userspaceImpact.disablesOptions.map((d) => `${d.layerId}.${d.optionId}`)).toContain(
      'layer-cache.buf-page-cache',
    );
    expect(userspaceImpact.clearsDecided).toEqual([
      expect.objectContaining({
        layerId: 'layer-cache',
        layerTitle: 'Buffer & Caching Mode',
        optionId: 'buf-page-cache',
        label: 'Buffered Page Cache',
      }),
    ]);

    // 3. Hovering already-selected option returns an empty diff
    const sameImpact = getOptionImpact(dataset, config, kernelSel, 'layer-compute', 'eng-kernel');
    expect(sameImpact).toEqual({
      addsEntityIds: [],
      bypassesEntityIds: [],
      addsBusIds: [],
      bypassesBusIds: [],
      disablesOptions: [],
      clearsDecided: [],
    });

    // 4. Hovering disabled option WITH reconcileTo previews reconciled diff
    //    (buf-page-cache stays selected here so host-vfs remains promoted as host-page-cache's parent,
    //     while host-app and host-kernel-drv are bypassed)
    const disabledImpact = getOptionImpact(
      dataset,
      config,
      kernelSel,
      'layer-compute',
      'eng-guest-vf',
    );
    expect(disabledImpact.addsEntityIds).toEqual(
      expect.arrayContaining(['virt-subsystem', 'guest-vf-drv']),
    );
    expect(disabledImpact.bypassesEntityIds).toEqual(
      expect.arrayContaining(['host-app', 'host-kernel-drv']),
    );

    // When buf-pinned is selected instead, reconciling to eng-guest-vf bypasses host-vfs too
    const pinnedKernelSel: StackSelection = {
      'layer-env': 'env-bare',
      'layer-compute': 'eng-kernel',
      'layer-cache': 'buf-pinned',
    };
    const disabledPinnedImpact = getOptionImpact(
      dataset,
      config,
      pinnedKernelSel,
      'layer-compute',
      'eng-guest-vf',
    );
    expect(disabledPinnedImpact.bypassesEntityIds).toEqual(
      expect.arrayContaining(['host-app', 'host-vfs', 'host-kernel-drv']),
    );

    // 5. Hovering disabled option WITHOUT reconcileTo returns empty diff
    const lockedImpact = getOptionImpact(
      dataset,
      config,
      kernelSel,
      'layer-cache',
      'buf-locked-no-reconcile',
    );
    expect(lockedImpact.addsEntityIds).toEqual([]);
    expect(lockedImpact.bypassesEntityIds).toEqual([]);
  });

  it('derives human-readable option requirements with blocking/allowed labels and active status', () => {
    const { config } = makeSyntheticFixture();

    // Option with no disabledWhen returns []
    expect(getOptionRequirements(config, 'layer-env', 'env-bare')).toEqual([]);

    // Static requirements (3 args)
    const staticReqs = getOptionRequirements(config, 'layer-cache', 'buf-page-cache');
    expect(staticReqs).toHaveLength(2);
    expect(staticReqs[0]).toMatchObject({
      layerId: 'layer-compute',
      layerTitle: 'Execution Engine',
      layerShortTitle: 'Engine',
      blockingOptionIds: ['eng-userspace'],
      blockingLabels: ['User-Space Polled Driver'],
      blockingShortLabels: ['User-Space'],
      allowedOptionIds: ['eng-kernel', 'eng-guest-vf'],
      currentlyBlocked: false,
      reconcileTo: { 'layer-compute': 'eng-kernel' },
    });
    expect(staticReqs[1]).toMatchObject({
      layerId: 'layer-media',
      layerTitle: 'Media Placement & PLP',
      blockingOptionIds: ['media-zoned'],
      blockingLabels: ['Zoned Placement (No PLP)'],
      allowedOptionIds: ['media-standard'],
      currentlyBlocked: false,
    });

    // With selection (4th arg), marks ONLY currently blocking rules as currentlyBlocked: true
    const activeReqs = getOptionRequirements(config, 'layer-cache', 'buf-page-cache', {
      'layer-compute': 'eng-userspace',
    });
    expect(activeReqs[0].currentlyBlocked).toBe(true);
    expect(activeReqs[1].currentlyBlocked).toBe(false);
  });

  it('round-trips empty, partial, and full selections through shareable codec and handles invalid/conflicting tokens gracefully', () => {
    const { config } = makeSyntheticFixture();

    // Empty selection
    const emptyCode = encodeStackSelection(config, {});
    expect(emptyCode).toBe('v1.----');
    expect(decodeStackSelection(config, emptyCode)).toEqual({});

    // Partial selection
    const partialSel: StackSelection = {
      'layer-env': 'env-bare',
      'layer-cache': 'buf-pinned',
    };
    const partialCode = encodeStackSelection(config, partialSel);
    expect(partialCode).toBe('v1.0-1-');
    expect(partialCode).toMatch(/^v1\.[0-9a-z-]+$/);
    expect(decodeStackSelection(config, partialCode)).toEqual(partialSel);

    // Full valid selection
    const fullSel: StackSelection = {
      'layer-env': 'env-bare',
      'layer-compute': 'eng-userspace',
      'layer-cache': 'buf-pinned',
      'layer-media': 'media-zoned',
    };
    const fullCode = encodeStackSelection(config, fullSel);
    expect(fullCode).toBe('v1.0111');
    expect(decodeStackSelection(config, fullCode)).toEqual(fullSel);

    // Unknown version / empty / garbage input returns {}
    expect(decodeStackSelection(config, '')).toEqual({});
    expect(decodeStackSelection(config, 'v2.0000')).toEqual({});
    expect(decodeStackSelection(config, 'not-valid')).toEqual({});
    expect(decodeStackSelection(config, 'v1.???9')).toEqual({});

    // Truncated / extra characters ignored gracefully
    expect(decodeStackSelection(config, 'v1.01')).toEqual({
      'layer-env': 'env-bare',
      'layer-compute': 'eng-userspace',
    });
    expect(decodeStackSelection(config, 'v1.0111zzzz')).toEqual(fullSel);

    // Hand-edited conflicting code (env-bare + eng-guest-vf): drops conflicting later layer cleanly
    const conflictDecoded = decodeStackSelection(config, 'v1.021-');
    expect(conflictDecoded).toEqual({
      'layer-env': 'env-bare',
      'layer-cache': 'buf-pinned',
    });
  });

  it('excludes recommended flows whose effective steps focus explicitly bypassed or excluded entities while preserving active parameter variants', () => {
    const { dataset, config } = makeSyntheticFixture();

    const extendedDataset: AtlasDataset = {
      ...dataset,
      flows: [
        ...dataset.flows,
        {
          id: 'flow-bypassed-vfs',
          title: 'Kernel VFS Flow',
          domain: 'test',
          summary: 'Focuses host-vfs unconditionally.',
          triggerPaths: ['host'],
          parameters: [],
          steps: [
            {
              id: 's1',
              title: 'VFS Step',
              explanation: 'Touches VFS.',
              focusEntityId: 'host-vfs',
              activeEntityIds: ['host-vfs'],
              activeLinkIds: [],
              stateVisualPatches: [],
              branches: [],
              specOverlays: [],
              sourceCitation: 'Synthetic Spec 1.0, p. 5',
            },
          ],
          sourceCitation: 'Synthetic Spec 1.0, p. 5',
        },
        {
          id: 'flow-excluded-alt',
          title: 'Excluded Alt Domain Flow',
          domain: 'test',
          summary: 'Focuses descendant of excluded domain.',
          triggerPaths: ['host'],
          parameters: [],
          steps: [
            {
              id: 's1',
              title: 'Alt Step',
              explanation: 'Touches alt-child-0.',
              focusEntityId: 'alt-child-0',
              activeEntityIds: ['alt-child-0'],
              activeLinkIds: [],
              stateVisualPatches: [],
              branches: [],
              specOverlays: [],
              sourceCitation: 'Synthetic Spec 1.0, p. 6',
            },
          ],
          sourceCitation: 'Synthetic Spec 1.0, p. 6',
        },
        {
          id: 'flow-param-dual',
          title: 'Dual Mode Flow',
          domain: 'test',
          summary: 'Selects VFS or PMD step via mode param.',
          triggerPaths: ['host'],
          parameters: [
            {
              id: 'mode',
              label: 'Mode',
              type: 'enum',
              defaultValue: 'standard',
              options: [
                { value: 'standard', label: 'Standard' },
                { value: 'fast', label: 'Fast' },
              ],
            },
          ],
          steps: [
            {
              id: 's-std',
              title: 'Standard VFS Step',
              explanation: 'Runs only under standard mode.',
              focusEntityId: 'host-vfs',
              activeEntityIds: ['host-vfs'],
              activeLinkIds: [],
              stateVisualPatches: [],
              branches: [],
              whenParams: { mode: 'standard' },
              specOverlays: [],
              sourceCitation: 'Synthetic Spec 1.0, p. 7',
            },
            {
              id: 's-fast',
              title: 'Fast User-Space Step',
              explanation: 'Runs under fast mode.',
              focusEntityId: 'host-userspace-pmd',
              activeEntityIds: ['host-userspace-pmd'],
              activeLinkIds: [],
              stateVisualPatches: [],
              branches: [],
              whenParams: { mode: 'fast' },
              specOverlays: [],
              sourceCitation: 'Synthetic Spec 1.0, p. 7',
            },
          ],
          sourceCitation: 'Synthetic Spec 1.0, p. 7',
        },
      ],
    };

    const extendedConfig: StackConfiguratorDefinition = {
      ...config,
      layers: config.layers.map((layer) => {
        if (layer.id === 'layer-cache') {
          return {
            ...layer,
            options: layer.options.map((opt) =>
              opt.id === 'buf-pinned'
                ? {
                    ...opt,
                    recommendedFlowIds: [
                      'flow-bypassed-vfs',
                      'flow-excluded-alt',
                      'flow-param-dual',
                    ],
                  }
                : opt,
            ),
          };
        }
        if (layer.id === 'layer-compute') {
          return {
            ...layer,
            options: layer.options.map((opt) =>
              opt.id === 'eng-userspace'
                ? {
                    ...opt,
                    flowParamOverrides: {
                      ...opt.flowParamOverrides,
                      'flow-param-dual': { mode: 'fast' },
                    },
                  }
                : opt,
            ),
          };
        }
        return layer;
      }),
    };

    const userspaceZonedSel: StackSelection = {
      'layer-env': 'env-bare',
      'layer-compute': 'eng-userspace',
      'layer-cache': 'buf-pinned',
      'layer-media': 'media-zoned',
    };

    const dimProfile = resolveActiveStackProfile(
      extendedDataset,
      extendedConfig,
      userspaceZonedSel,
      'dim-bypassed',
    );
    expect(dimProfile.recommendedFlowIds).not.toContain('flow-bypassed-vfs');
    expect(dimProfile.recommendedFlowIds).not.toContain('flow-excluded-alt');
    expect(dimProfile.recommendedFlowIds).toContain('flow-param-dual');
    expect(dimProfile.recommendedFlowIds).toContain('flow-b');
    expect(dimProfile.recommendedFlowIds).toContain('flow-a');

    const hideProfile = resolveActiveStackProfile(
      extendedDataset,
      extendedConfig,
      userspaceZonedSel,
    );
    expect(hideProfile.displayMode).toBe('hide-bypassed');
    expect(hideProfile.recommendedFlowIds).toEqual(dimProfile.recommendedFlowIds);
  });
});

describe('live stackConfigurator registry integration', () => {
  /** Backtracking solver to prove an option is reachable inside a complete valid 9-layer stack. */
  function findCompleteValidSelection(
    config: StackConfiguratorDefinition,
    seed: StackSelection,
  ): StackSelection | null {
    const layers = [...config.layers].sort((a, b) => a.order - b.order);

    const isConsistent = (sel: StackSelection): boolean =>
      Object.entries(sel).every(
        ([lid, oid]) => getOptionAvailability(config, sel, lid, oid).enabled,
      );

    if (!isConsistent(seed)) return null;

    const remaining = layers.filter((l) => !(l.id in seed));
    const solve = (idx: number, current: StackSelection): StackSelection | null => {
      if (idx >= remaining.length) return current;
      const layer = remaining[idx];
      for (const opt of layer.options) {
        if (!getOptionAvailability(config, current, layer.id, opt.id).enabled) continue;
        const next: StackSelection = { ...current, [layer.id]: opt.id };
        if (!isConsistent(next)) continue;
        const found = solve(idx + 1, next);
        if (found) return found;
      }
      return null;
    };

    return solve(0, { ...seed });
  }

  it('verifies layer order, copy, reachability, graph invariants, partial semantics, reconcile patches, and codec round-trips across all live options', () => {
    const dataset = loadAtlasRegistry();
    const config = dataset.stackConfigurator;
    expect(config).toBeDefined();
    if (!config) return;

    // 1. Exact top-down 9-layer order, non-empty question/whyItMatters, no presets field
    expect(config.layers.map((l) => l.id)).toEqual([
      'tenancy',
      'io-engine',
      'buffer-mode',
      'memory-iommu',
      'completion',
      'pcie-security',
      'nvme-descriptors',
      'command-set',
      'ssd-media',
    ]);
    expect('presets' in config).toBe(false);
    for (const layer of config.layers) {
      expect(layer.question.trim().length).toBeGreaterThan(10);
      expect(layer.whyItMatters.trim().length).toBeGreaterThan(20);
      expect('defaultOptionId' in layer).toBe(false);
    }

    const entityById = new Map(dataset.entities.map((e) => [e.id, e]));
    const busById = new Map(dataset.buses.map((b) => [b.id, b]));
    const flowById = new Map(dataset.flows.map((f) => [f.id, f]));
    const childrenById = new Map<string, string[]>();
    for (const entity of dataset.entities) {
      if (entity.parentId !== null && entityById.has(entity.parentId)) {
        const list = childrenById.get(entity.parentId) ?? [];
        list.push(entity.id);
        childrenById.set(entity.parentId, list);
      }
    }

    const collectSubtreeIds = (rootId: string): string[] => {
      if (!entityById.has(rootId)) return [];
      const out: string[] = [];
      const visited = new Set<string>([rootId]);
      const stack = [rootId];
      while (stack.length > 0) {
        const cur = stack.pop()!;
        out.push(cur);
        for (const childId of childrenById.get(cur) ?? []) {
          if (!visited.has(childId)) {
            visited.add(childId);
            stack.push(childId);
          }
        }
      }
      return out;
    };

    const assertGraphInvariants = (label: string, sel: StackSelection) => {
      const profile = resolveActiveStackProfile(dataset, config, sel, 'hide-bypassed');
      expect(profile.activeEntityCount + profile.bypassedEntityCount).toBe(dataset.entities.length);
      expect(profile.activeBusCount + profile.bypassedBusCount).toBe(dataset.buses.length);
      expect(profile.activeEntityCount).toBeGreaterThan(0);

      // Zero orphan active nodes
      for (const entityId of profile.activeEntityIds) {
        const parentId = entityById.get(entityId)?.parentId;
        if (parentId !== null && parentId !== undefined) {
          expect(profile.activeEntityIds.has(parentId), `${label}: orphan ${entityId}`).toBe(true);
        }
      }

      // Zero dangling active buses
      for (const busId of profile.activeBusIds) {
        const bus = busById.get(busId)!;
        expect(profile.activeEntityIds.has(bus.fromEntityId), `${label}: bus ${busId} from`).toBe(
          true,
        );
        expect(profile.activeEntityIds.has(bus.toEntityId), `${label}: bus ${busId} to`).toBe(true);
      }

      // Excluded entities are always bypassed in both hide-bypassed (default) and dim-bypassed modes
      for (const excludedId of config.excludedEntityIds ?? []) {
        expect(profile.bypassedEntityIds.has(excludedId)).toBe(true);
      }
      const dimProfile = resolveActiveStackProfile(dataset, config, sel, 'dim-bypassed');
      for (const excludedId of config.excludedEntityIds ?? []) {
        expect(dimProfile.bypassedEntityIds.has(excludedId)).toBe(true);
      }

      // Zero recommended flows focus explicitly bypassed or excluded entities
      const explicitlyBypassedSet = new Set<string>();
      for (const { option } of profile.selectedOptions) {
        for (const rootId of option.bypassesEntityIds ?? []) {
          for (const id of collectSubtreeIds(rootId)) {
            if (profile.bypassedEntityIds.has(id)) {
              explicitlyBypassedSet.add(id);
            }
          }
        }
      }
      for (const rootId of config.excludedEntityIds ?? []) {
        for (const id of collectSubtreeIds(rootId)) {
          if (profile.bypassedEntityIds.has(id)) {
            explicitlyBypassedSet.add(id);
          }
        }
      }

      for (const recFlowId of profile.recommendedFlowIds) {
        const flow = flowById.get(recFlowId)!;
        const overrides = profile.flowParamOverrides[recFlowId];
        const activeSteps = flow.steps.filter((step) => {
          if (!step.whenParams) return true;
          return Object.entries(step.whenParams).every(([key, expected]) => {
            const provided = overrides && key in overrides ? overrides[key] : undefined;
            const fallback = flow.parameters.find((p) => p.id === key)?.defaultValue;
            const effective = provided !== undefined ? provided : fallback;
            return effective === undefined || effective === expected;
          });
        });
        const stepsToCheck = activeSteps.length > 0 ? activeSteps : flow.steps;
        for (const step of stepsToCheck) {
          expect(
            explicitlyBypassedSet.has(step.focusEntityId),
            `${label}: recommended flow "${recFlowId}" step "${step.id}" focuses explicitly bypassed entity "${step.focusEntityId}"`,
          ).toBe(false);
        }
      }
    };

    // 2. Empty (0/9) and partial (4/9 SPDK) stacks satisfy undecided semantics + invariants + codec
    const emptyProfile = resolveActiveStackProfile(dataset, config, {}, 'dim-bypassed');
    expect(emptyProfile.decidedCount).toBe(0);
    expect(emptyProfile.totalLayers).toBe(9);
    expect(emptyProfile.scorecard).toBeNull();
    // Only excluded domain (hbf-cube-device subtree) is bypassed when nothing is decided
    const excludedSubtree = new Set(
      (config.excludedEntityIds ?? []).flatMap((id) => collectSubtreeIds(id)),
    );
    expect(emptyProfile.bypassedEntityCount).toBe(excludedSubtree.size);
    assertGraphInvariants('empty-0-of-9', {});

    const partialSpdk: StackSelection = {
      tenancy: 'bare-metal',
      'io-engine': 'spdk-pmd',
      'buffer-mode': 'pinned-zero-copy',
      completion: 'phase-tag-poll',
    };
    const partialProfile = resolveActiveStackProfile(dataset, config, partialSpdk, 'dim-bypassed');
    expect(partialProfile.decidedCount).toBe(4);
    expect(partialProfile.undecidedLayerIds).toEqual([
      'memory-iommu',
      'pcie-security',
      'nvme-descriptors',
      'command-set',
      'ssd-media',
    ]);
    expect(partialProfile.scorecard).not.toBeNull();
    // Undecided command-set and ssd-media entities remain visible
    expect(partialProfile.activeEntityIds.has('nvme-fdp-subsystem')).toBe(true);
    expect(partialProfile.activeEntityIds.has('ocp-dssd-platform')).toBe(true);
    // Explicitly bypassed by SPDK + Bare Metal
    expect(partialProfile.bypassedEntityIds.has('host-vfs-page-cache')).toBe(true);
    expect(partialProfile.bypassedEntityIds.has('host-blk-mq')).toBe(true);
    expect(partialProfile.bypassedEntityIds.has('virt-kvm-hypervisor')).toBe(true);
    assertGraphInvariants('partial-spdk-4-of-9', partialSpdk);
    expect(decodeStackSelection(config, encodeStackSelection(config, partialSpdk))).toEqual(
      partialSpdk,
    );

    // 3. Every option in every layer is reachable in a complete 9-layer valid stack,
    //    satisfies graph invariants, and round-trips through the shareable codec
    const seenCompleteStacks = new Map<string, StackSelection>();
    for (const layer of config.layers) {
      for (const opt of layer.options) {
        const complete = findCompleteValidSelection(config, { [layer.id]: opt.id });
        expect(
          complete,
          `Live option "${layer.id}.${opt.id}" is unreachable (no valid complete 9-layer stack enables it)`,
        ).not.toBeNull();
        if (!complete) continue;

        const code = encodeStackSelection(config, complete);
        expect(decodeStackSelection(config, code)).toEqual(complete);
        if (!seenCompleteStacks.has(code)) {
          seenCompleteStacks.set(code, complete);
          assertGraphInvariants(`complete-${layer.id}.${opt.id}`, complete);
        }

        // Verify requirements view works cleanly for every option
        const reqs = getOptionRequirements(config, layer.id, opt.id, complete);
        expect(reqs.every((r) => !r.currentlyBlocked)).toBe(true);
        for (const req of reqs) {
          expect(req.blockingLabels.length).toBeGreaterThan(0);
          expect(req.allowedLabels.length).toBeGreaterThan(0);
        }
      }
    }

    // 4. Every disabledWhen rule's reconcile patch works both on minimal triggers AND from complete stacks
    for (const layer of config.layers) {
      for (const opt of layer.options) {
        for (const rule of opt.disabledWhen ?? []) {
          const triggerSel: StackSelection = {};
          for (const [refLayerId, refOptionIds] of Object.entries(rule.when)) {
            triggerSel[refLayerId] = refOptionIds[0];
          }
          const avail = getOptionAvailability(config, triggerSel, layer.id, opt.id);
          expect(
            avail.enabled,
            `Rule on ${layer.id}.${opt.id} did not disable option under trigger ${JSON.stringify(triggerSel)}`,
          ).toBe(false);
          expect(
            avail.reconcilePatch,
            `Rule on ${layer.id}.${opt.id} missing working reconcilePatch under trigger ${JSON.stringify(triggerSel)}`,
          ).toBeDefined();

          const reconciled = reconcileAndSelectOption(config, triggerSel, layer.id, opt.id);
          expect(
            reconciled.selection[layer.id],
            `Reconcile from trigger -> ${layer.id}.${opt.id} did not select target`,
          ).toBe(opt.id);
          for (const [checkLayerId, checkOptId] of Object.entries(reconciled.selection)) {
            const checkAvail = getOptionAvailability(
              config,
              reconciled.selection,
              checkLayerId,
              checkOptId,
            );
            expect(
              checkAvail.enabled,
              `Post-reconcile trigger -> ${layer.id}.${opt.id} left ${checkLayerId}.${checkOptId} disabled: ${checkAvail.primaryReason}`,
            ).toBe(true);
          }
        }
      }
    }

    // Also test reconcile from every distinct complete stack against every disabled option
    for (const [stackCode, completeSel] of seenCompleteStacks.entries()) {
      for (const layer of config.layers) {
        for (const opt of layer.options) {
          const avail = getOptionAvailability(config, completeSel, layer.id, opt.id);
          if (!avail.enabled) {
            expect(
              avail.reconcilePatch,
              `Complete stack ${stackCode} -> disabled ${layer.id}.${opt.id} has no working reconcilePatch`,
            ).toBeDefined();
            const reconciled = reconcileAndSelectOption(config, completeSel, layer.id, opt.id);
            expect(reconciled.selection[layer.id]).toBe(opt.id);
            for (const [checkLayerId, checkOptId] of Object.entries(reconciled.selection)) {
              const checkAvail = getOptionAvailability(
                config,
                reconciled.selection,
                checkLayerId,
                checkOptId,
              );
              expect(
                checkAvail.enabled,
                `Post-reconcile from ${stackCode} -> ${layer.id}.${opt.id} left ${checkLayerId}.${checkOptId} disabled: ${checkAvail.primaryReason}`,
              ).toBe(true);
            }
          }
        }
      }
    }
  });
});

describe('atlasStore calm defaults, setup gate & urlState contract', () => {
  it('initializes with calm UI defaults, setup gate open, hide-bypassed mode, and zero unfiltered-atlas state', () => {
    const state = useAtlasStore.getState();

    expect(state.viewMode).toBe('pipeline');
    expect(state.layoutMode).toBe('unified');
    expect(state.expandedIsoZoneIds).toEqual([]);
    expect(state.showSpecGovernanceLinks).toBe(false);
    expect(state.cameraFocusRegionId).toBeNull();
    expect(state.stackDisplayMode).toBe('hide-bypassed');
    expect(state.stackSetupGateOpen).toBe(true);
    expect(state.stackBuilderOpen).toBe(false);
    expect(state.stackBuilderCollapsed).toBe(false);
    expect(state.showLegend).toBe(false);
    expect(state.showSpecDots).toBe(false);
    expect(state.showSpecBar).toBe(false);
    expect(state.inspectorOpen).toBe(false);
    expect('stackMode' in state).toBe(false);
    expect('goFullAtlas' in state).toBe(false);
    expect('stackWelcomeOpen' in state).toBe(false);
  });

  it('handles setup gate confirmation, builder collapse without rail, spec bar auto-open, inspector auto-open, and resetCadView preserving stack', () => {
    const store = useAtlasStore;
    const config = store.getState().stackConfigurator!;
    const firstLayer = [...config.layers].sort((a, b) => a.order - b.order)[0];
    const firstOpt = firstLayer.options[0];
    const firstEntity = store.getState().entities[0];
    const firstBus = store.getState().buses[0];
    const specCatalog = buildSpecCatalog(store.getState().entities, store.getState().buses);
    const firstSpec = specCatalog.specs[0];

    try {
      // Pick an option inside setup gate and confirm
      store.getState().selectOption(firstLayer.id, firstOpt.id);
      expect(store.getState().stackSetupGateOpen).toBe(true);
      expect(store.getState().stackSelection).toEqual({ [firstLayer.id]: firstOpt.id });

      store.getState().toggleIsoZone(firstEntity.id);
      expect(store.getState().expandedIsoZoneIds).toEqual([firstEntity.id]);
      store.getState().confirmSetupAndShowLayout();
      expect(store.getState().viewMode).toBe('pipeline');
      expect(store.getState().expandedIsoZoneIds).toEqual([]);
      expect(store.getState().stackSetupGateOpen).toBe(false);
      expect(store.getState().stackBuilderOpen).toBe(false);
      expect(store.getState().stackDisplayMode).toBe('hide-bypassed');
      expect(store.getState().zoomEntityId).toBeNull();
      expect(store.getState().layoutMode).toBe('unified');
      expect(store.getState().showSpecGovernanceLinks).toBe(false);
      expect(store.getState().inspectorOpen).toBe(false);

      // Collapsing builder closes it completely (no permanent 48px rail)
      store.getState().openBuilder();
      expect(store.getState().stackBuilderOpen).toBe(true);
      store.getState().setBuilderCollapsed(true);
      expect(store.getState().stackBuilderOpen).toBe(false);
      expect(store.getState().stackBuilderCollapsed).toBe(false);

      // Clicking entity / bus auto-opens inspector
      store.getState().selectEntity(firstEntity.id);
      expect(store.getState().inspectorOpen).toBe(true);
      store.getState().setInspectorOpen(false);
      store.getState().selectBus(firstBus.id);
      expect(store.getState().inspectorOpen).toBe(true);

      // Spec bar toggles cleanly and auto-opens when a spec lens is activated
      store.getState().setShowSpecBar(false);
      store.getState().setInspectorOpen(false);
      store.getState().setActiveSpecLensId(firstSpec.id);
      expect(store.getState().showSpecBar).toBe(true);
      expect(store.getState().inspectorOpen).toBe(true);
      store.getState().toggleSpecBar();
      expect(store.getState().showSpecBar).toBe(false);

      // Change display mode to dim-bypassed, turn on legend/dots/spec-links, then resetCadView:
      // keeps custom stackSelection & stackDisplayMode intact while restoring calm defaults
      store.getState().setStackDisplayMode('dim-bypassed');
      store.getState().setShowLegend(true);
      store.getState().setShowSpecDots(true);
      store.getState().setShowSpecBar(true);
      store.getState().setShowSpecGovernanceLinks(true);
      store.getState().expandAllIsoZones([firstEntity.id]);
      expect(store.getState().expandedIsoZoneIds).toEqual([firstEntity.id]);
      store.getState().resetCadView();

      const afterReset = store.getState();
      expect(afterReset.stackSelection).toEqual({ [firstLayer.id]: firstOpt.id });
      expect(afterReset.stackDisplayMode).toBe('dim-bypassed');
      expect(afterReset.zoomEntityId).toBeNull();
      expect(afterReset.layoutMode).toBe('unified');
      expect(afterReset.expandedIsoZoneIds).toEqual([]);
      expect(afterReset.cameraFocusRegionId).toBeNull();
      expect(afterReset.showSpecGovernanceLinks).toBe(false);
      expect(afterReset.showLegend).toBe(false);
      expect(afterReset.showSpecDots).toBe(false);
      expect(afterReset.showSpecBar).toBe(false);
      expect(afterReset.activeSpecLensId).toBeNull();

      // openSetupGate re-opens the custom setup picker
      store.getState().openSetupGate();
      expect(store.getState().stackSetupGateOpen).toBe(true);
      expect(store.getState().stackBuilderOpen).toBe(false);
    } finally {
      store.setState({
        viewMode: 'pipeline',
        layoutMode: 'unified',
        expandedIsoZoneIds: [],
        showSpecGovernanceLinks: false,
        cameraFocusRegionId: null,
        stackSelection: {},
        stackDisplayMode: 'hide-bypassed',
        stackSetupGateOpen: true,
        stackBuilderOpen: false,
        stackBuilderCollapsed: false,
        showLegend: false,
        showSpecDots: false,
        showSpecBar: false,
        inspectorOpen: false,
        selectedEntityId: null,
        selectedBusId: null,
        activeSpecLensId: null,
      });
    }
  });

  it('serializes and restores #stack, optional &sm=dim, #flow, and #spec without unfiltered-atlas fallback', () => {
    const store = useAtlasStore;
    const config = store.getState().stackConfigurator!;
    const firstLayer = [...config.layers].sort((a, b) => a.order - b.order)[0];
    const firstOpt = firstLayer.options[0];
    const code = encodeStackSelection(config, { [firstLayer.id]: firstOpt.id });
    const firstFlow = store.getState().flows[0];
    const specCatalog = buildSpecCatalog(store.getState().entities, store.getState().buses);
    const firstSpec = specCatalog.specs[0];

    try {
      // While setup gate is open, serializeState omits stack= so refreshes keep the gate open
      store.setState({
        stackSetupGateOpen: true,
        stackSelection: {},
        stackDisplayMode: 'hide-bypassed',
        activeSpecLensId: null,
      });
      const gateHash = serializeState(store.getState());
      expect(gateHash).not.toContain('stack=');
      expect(gateHash).not.toContain('sm=');

      // Once confirmed in default hide-bypassed mode, serializeState writes stack= and omits sm=hide
      store.getState().selectOption(firstLayer.id, firstOpt.id);
      store.getState().confirmSetupAndShowLayout('hide-bypassed');
      const hideHash = serializeState(store.getState());
      expect(hideHash).toContain(`stack=${code}`);
      expect(hideHash).not.toContain('sm=');

      // In dim-bypassed mode, serializeState writes sm=dim
      store.getState().setStackDisplayMode('dim-bypassed');
      const dimHash = serializeState(store.getState());
      expect(dimHash).toContain(`stack=${code}`);
      expect(dimHash).toContain('sm=dim');

      // parseHash ignores legacy sm=all and parses dim/hide/spec cleanly
      expect(parseHash('#sm=all').stackDisplayMode).toBeUndefined();
      expect(parseHash('#sm=dim').stackDisplayMode).toBe('dim-bypassed');
      expect(parseHash('#sm=hide').stackDisplayMode).toBe('hide-bypassed');
      expect(parseHash(`#stack=${code}&spec=${firstSpec.id}`)).toMatchObject({
        stack: code,
        spec: firstSpec.id,
      });

      // applyUrlState loads valid #stack=v1.<code> directly into hide-bypassed with gate closed
      store.setState({ stackSetupGateOpen: true, stackSelection: {}, showSpecBar: false });
      applyUrlState(parseHash(`#stack=${code}&spec=${firstSpec.id}`));
      expect(store.getState().stackSetupGateOpen).toBe(false);
      expect(store.getState().stackDisplayMode).toBe('hide-bypassed');
      expect(store.getState().stackSelection).toEqual({ [firstLayer.id]: firstOpt.id });
      expect(store.getState().showSpecBar).toBe(true);
      expect(store.getState().activeSpecLensId).toBe(firstSpec.id);

      // applyUrlState with #flow= bypasses setup gate and opens inspector
      store.setState({
        stackSetupGateOpen: true,
        activeFlowId: null,
        inspectorOpen: false,
      });
      applyUrlState(parseHash(`#flow=${firstFlow.id}`));
      expect(store.getState().stackSetupGateOpen).toBe(false);
      expect(store.getState().activeFlowId).toBe(firstFlow.id);
      expect(store.getState().inspectorOpen).toBe(true);

      // Empty/invalid stack hash keeps setup gate open and hide-bypassed mode (never 'all')
      applyUrlState(parseHash('#stack=legacy-bad&sm=all'));
      expect(store.getState().stackSetupGateOpen).toBe(true);
      expect(store.getState().stackDisplayMode).toBe('hide-bypassed');
    } finally {
      store.getState().exitFlow();
      store.setState({
        stackSelection: {},
        stackDisplayMode: 'hide-bypassed',
        stackSetupGateOpen: true,
        stackBuilderOpen: false,
        stackBuilderCollapsed: false,
        showLegend: false,
        showSpecDots: false,
        showSpecBar: false,
        inspectorOpen: false,
        selectedEntityId: null,
        selectedBusId: null,
        activeSpecLensId: null,
      });
    }
  });
});
