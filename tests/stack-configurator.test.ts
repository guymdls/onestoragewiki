import { describe, expect, it } from 'vitest';
import {
  applyStackSelectionChange,
  findMatchingPresetId,
  getDefaultStackSelection,
  getOptionAvailability,
  matchesConstraintClause,
  reconcileAndSelectOption,
  resolveActiveStackProfile,
} from '../src/lib/stackConfigurator';
import { loadAtlasRegistry } from '../src/registry/loader';
import type { AtlasDataset, StackConfiguratorDefinition } from '../src/schema/atlas';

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
        defaultOptionId: 'eng-kernel',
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
            bypassReason: 'User-space polled driver talks straight to controller MMIO, bypassing VFS and kernel driver.',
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
            bypassReason: 'Guest VF driver submits directly to hardware VF queues, bypassing host VFS and kernel driver.',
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
        defaultOptionId: 'env-bare',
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
            bypassReason: 'Bare-metal deployment runs directly on host hardware without a virtualization layer.',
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
        defaultOptionId: 'buf-page-cache',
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
                reason: 'OS Page Cache is unavailable when using a user-space kernel-bypass driver.',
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
        defaultOptionId: 'media-standard',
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
    presets: [
      {
        id: 'preset-standard',
        name: 'Standard OS Server',
        shortName: 'Standard OS',
        badge: 'Baseline',
        tagline: 'Classic kernel buffered path.',
        workloadSummary: 'General-purpose server workloads.',
        highlights: ['Full OS compatibility'],
        selection: {
          'layer-env': 'env-bare',
          'layer-compute': 'eng-kernel',
          'layer-cache': 'buf-page-cache',
          'layer-media': 'media-standard',
        },
        recommendedFlowIds: ['flow-a'],
        defaultDisplayMode: 'dim-bypassed',
      },
      {
        id: 'preset-userspace-zoned',
        name: 'User-Space Zoned Ultra',
        shortName: 'User-Space ZNS',
        badge: 'Peak IOPS',
        tagline: 'Kernel bypass + pinned DMA + zoned placement.',
        workloadSummary: 'Ultra-low latency storage nodes.',
        highlights: ['Zero syscalls', 'WAF ~1.0x'],
        selection: {
          'layer-env': 'env-bare',
          'layer-compute': 'eng-userspace',
          'layer-cache': 'buf-pinned',
          'layer-media': 'media-zoned',
        },
        recommendedFlowIds: ['flow-b', 'flow-a'],
        defaultDisplayMode: 'hide-bypassed',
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
  it('builds default stack selection in layer order and matches presets accurately', () => {
    const { config } = makeSyntheticFixture();
    const defaults = getDefaultStackSelection(config);

    expect(Object.keys(defaults)).toEqual([
      'layer-env',
      'layer-compute',
      'layer-cache',
      'layer-media',
    ]);
    expect(defaults).toEqual({
      'layer-env': 'env-bare',
      'layer-compute': 'eng-kernel',
      'layer-cache': 'buf-page-cache',
      'layer-media': 'media-standard',
    });

    expect(findMatchingPresetId(config, defaults)).toBe('preset-standard');
    expect(
      findMatchingPresetId(config, { ...defaults, 'layer-cache': 'buf-pinned' }),
    ).toBeNull();
  });

  it('evaluates matchesConstraintClause with AND semantics across referenced layers', () => {
    const selection = { a: '1', b: '2', c: '3' };
    expect(matchesConstraintClause(selection, { a: ['1', '9'] })).toBe(true);
    expect(matchesConstraintClause(selection, { a: ['1'], b: ['2'] })).toBe(true);
    expect(matchesConstraintClause(selection, { a: ['1'], b: ['9'] })).toBe(false);
    expect(matchesConstraintClause(selection, { missing: ['1'] })).toBe(false);
    expect(matchesConstraintClause(selection, {})).toBe(false);
  });

  it('computes option availability, merges multi-rule reconcile patches, and resolves transitive patches', () => {
    const { config } = makeSyntheticFixture();
    const defaults = getDefaultStackSelection(config);

    // Enabled option
    expect(getOptionAvailability(config, defaults, 'layer-compute', 'eng-userspace')).toEqual({
      enabled: true,
      reasons: [],
      primaryReason: null,
    });

    // Directly disabled option (single rule)
    const guestVfAvail = getOptionAvailability(config, defaults, 'layer-compute', 'eng-guest-vf');
    expect(guestVfAvail.enabled).toBe(false);
    expect(guestVfAvail.primaryReason).toContain('VM direct-VF');
    expect(guestVfAvail.reconcilePatch).toEqual({ 'layer-env': 'env-direct-vf' });

    // Multi-rule disabled option (both user-space engine AND zoned media disable page-cache)
    const userspaceZonedSel = {
      'layer-env': 'env-bare',
      'layer-compute': 'eng-userspace',
      'layer-cache': 'buf-pinned',
      'layer-media': 'media-zoned',
    };
    const pageCacheAvail = getOptionAvailability(
      config,
      userspaceZonedSel,
      'layer-cache',
      'buf-page-cache',
    );
    expect(pageCacheAvail.enabled).toBe(false);
    expect(pageCacheAvail.reasons).toHaveLength(2);
    expect(pageCacheAvail.reconcilePatch).toEqual({
      'layer-compute': 'eng-kernel',
      'layer-media': 'media-standard',
    });

    // Transitive reconcile check:
    // Suppose we are in env-direct-vf + eng-guest-vf + buf-pinned + media-zoned,
    // and we want eng-userspace? Wait: test transitive chain:
    // env-direct-vf -> eng-kernel disabled (reconcileTo env-bare)
    // Now add a synthetic 3-layer transitive test!
    const transitiveCfg: StackConfiguratorDefinition = {
      ...config,
      presets: [],
      layers: [
        config.layers[1], // layer-env (order 1)
        config.layers[0], // layer-compute (order 2): eng-userspace disabled when env-direct-vf -> reconcileTo env-bare
        {
          id: 'layer-downstream',
          order: 3,
          title: 'Downstream',
          shortTitle: 'Down',
          layerGroup: 'host-hw',
          summary: 'Depends on eng-userspace',
          defaultOptionId: 'down-a',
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

    const vfSel = {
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
    // Transitive resolution automatically pulls in layer-env: env-bare so eng-userspace is valid!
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
    expect(reconciled.autoAdjusted.map((n) => n.layerId)).toEqual(['layer-env', 'layer-compute']);
  });

  it('auto-adjusts downstream layers to fixed-point on applyStackSelectionChange', () => {
    const { config } = makeSyntheticFixture();
    const defaults = getDefaultStackSelection(config);

    // Switching compute engine to user-space disables page-cache -> auto-adjusts cache to buf-pinned!
    const res = applyStackSelectionChange(config, defaults, 'layer-compute', 'eng-userspace');
    expect(res.selection).toEqual({
      'layer-env': 'env-bare',
      'layer-compute': 'eng-userspace',
      'layer-cache': 'buf-pinned',
      'layer-media': 'media-standard',
    });
    expect(res.autoAdjusted).toHaveLength(1);
    expect(res.autoAdjusted[0]).toMatchObject({
      layerId: 'layer-cache',
      fromOptionId: 'buf-page-cache',
      toOptionId: 'buf-pinned',
    });
    expect(res.matchedPresetId).toBeNull();

    // Selecting media-zoned next completes preset-userspace-zoned
    const res2 = applyStackSelectionChange(config, res.selection, 'layer-media', 'media-zoned');
    expect(res2.matchedPresetId).toBe('preset-userspace-zoned');
    expect(res2.autoAdjusted).toEqual([]);

    // Switching layer-env to env-direct-vf disables eng-userspace -> auto-adjusts to eng-guest-vf
    const res3 = applyStackSelectionChange(config, defaults, 'layer-env', 'env-direct-vf');
    expect(res3.selection['layer-env']).toBe('env-direct-vf');
    expect(res3.selection['layer-compute']).toBe('eng-guest-vf');
    expect(res3.autoAdjusted.some((n) => n.layerId === 'layer-compute')).toBe(true);
  });

  it('refuses to corrupt selection when applyStackSelectionChange targets a disabled option, and reconciles cleanly via reconcileAndSelectOption', () => {
    const { config } = makeSyntheticFixture();
    const defaults = getDefaultStackSelection(config);

    // Direct selection of disabled eng-guest-vf under env-bare is a safe no-op
    const blocked = applyStackSelectionChange(config, defaults, 'layer-compute', 'eng-guest-vf');
    expect(blocked.selection).toEqual(defaults);
    expect(blocked.autoAdjusted).toEqual([]);

    // 1-click reconcile switches env-bare -> env-direct-vf and selects eng-guest-vf
    const reconciled = reconcileAndSelectOption(config, defaults, 'layer-compute', 'eng-guest-vf');
    expect(reconciled.selection['layer-env']).toBe('env-direct-vf');
    expect(reconciled.selection['layer-compute']).toBe('eng-guest-vf');
    expect(reconciled.autoAdjusted).toHaveLength(1);
    expect(reconciled.autoAdjusted[0].layerId).toBe('layer-env');

    // Multi-rule reconcile: from preset-userspace-zoned, switch compatible to buf-page-cache
    const userspaceZonedSel = config.presets[1].selection;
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
    expect(multiReconcile.matchedPresetId).toBe('preset-standard');
    expect(multiReconcile.autoAdjusted.map((n) => n.layerId)).toEqual([
      'layer-compute',
      'layer-media',
    ]);

    // Disabled option with NO reconcileTo safely leaves selection unchanged
    const noReconcile = reconcileAndSelectOption(
      config,
      defaults,
      'layer-cache',
      'buf-locked-no-reconcile',
    );
    expect(noReconcile.selection).toEqual(defaults);
    expect(noReconcile.autoAdjusted).toEqual([]);
  });

  it('resolves active/bypassed entities, ancestor containers, descendant propagation, excluded domains, buses, scorecard, and flow overrides', () => {
    const { dataset, config } = makeSyntheticFixture();

    // 1. Show All mode: 100% entities and buses active, 0 bypassed
    const allProfile = resolveActiveStackProfile(
      dataset,
      config,
      config.presets[1].selection,
      'all',
    );
    expect(allProfile.activeEntityCount).toBe(dataset.entities.length);
    expect(allProfile.bypassedEntityCount).toBe(0);
    expect(allProfile.activeBusCount).toBe(dataset.buses.length);
    expect(allProfile.bypassedBusCount).toBe(0);
    expect(allProfile.activeEntityIds.has('alt-domain')).toBe(true);
    expect(allProfile.activeEntityIds.has('alt-child-0')).toBe(true);
    expect(allProfile.matchedPreset?.id).toBe('preset-userspace-zoned');

    // 2. Dim-bypassed mode on preset-userspace-zoned
    const profile = resolveActiveStackProfile(
      dataset,
      config,
      config.presets[1].selection,
      'dim-bypassed',
    );

    // Exact partition invariants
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

    // Explicitly bypassed entities + their children carry exact custom bypassReason
    expect(profile.bypassedEntityIds.has('host-vfs')).toBe(true);
    expect(profile.bypassedEntityIds.has('host-kernel-drv')).toBe(true);
    expect(profile.bypassedEntityIds.has('host-page-cache')).toBe(true);
    expect(profile.bypassReasonByEntityId['host-vfs']).toContain('bypassing VFS');
    expect(profile.bypassedEntityIds.has('virt-subsystem')).toBe(true);
    expect(profile.bypassedEntityIds.has('guest-vf-drv')).toBe(true);
    expect(profile.bypassedEntityIds.has('guest-nested-child')).toBe(true);
    expect(profile.bypassedEntityIds.has('ctrl-plp')).toBe(true);
    expect(profile.bypassReasonByEntityId['ctrl-plp']).toContain('PLP');

    // Active path nodes
    expect(profile.activeEntityIds.has('host-userspace-pmd')).toBe(true);
    expect(profile.activeEntityIds.has('host-pinned-pool')).toBe(true);
    expect(profile.activeEntityIds.has('ctrl-zns')).toBe(true);

    // Excluded domain + subtree cleanly bypassed
    expect(profile.bypassedEntityIds.has('alt-domain')).toBe(true);
    expect(profile.bypassedEntityIds.has('alt-child-0')).toBe(true);
    expect(profile.bypassReasonByEntityId['alt-domain']).toContain('Show All');

    // Bus routing: active endpoints + bypassesBusIds strict override
    expect(profile.activeBusIds.has('bus-pmd-ctrl')).toBe(true);
    expect(profile.activeBusIds.has('bus-ctrl-media')).toBe(true);
    // bus-ctrl-irq connects two active entities (ctrl-core -> host-cpu) BUT is in bypassesBusIds!
    expect(profile.bypassedBusIds.has('bus-ctrl-irq')).toBe(true);
    expect(profile.bypassedBusIds.has('bus-app-vfs')).toBe(true);
    expect(profile.bypassedBusIds.has('bus-drv-ctrl')).toBe(true);
    expect(profile.bypassedBusIds.has('bus-vf-ctrl')).toBe(true);
    expect(profile.bypassedBusIds.has('bus-alt-link')).toBe(true);

    // Every active bus has both endpoints active (safe for hide-bypassed graph pruning)
    const busById = new Map(dataset.buses.map((b) => [b.id, b]));
    for (const busId of profile.activeBusIds) {
      const bus = busById.get(busId)!;
      expect(profile.activeEntityIds.has(bus.fromEntityId)).toBe(true);
      expect(profile.activeEntityIds.has(bus.toEntityId)).toBe(true);
    }

    // Scorecard averages across 4 selected options:
    // latency: (5+5+5+4)/4 = 4.75 -> 4.8
    // iops: (5+5+5+5)/4 = 5.0
    // cpuEfficiency: (5+2+4+4)/4 = 3.75 -> 3.8
    // isolation: (2+3+4+4)/4 = 3.25 -> 3.3
    // wafEndurance: (4+4+4+5)/4 = 4.25 -> 4.3
    expect(profile.scorecard).toEqual({
      latency: 4.8,
      iops: 5,
      cpuEfficiency: 3.8,
      isolation: 3.3,
      wafEndurance: 4.3,
    });

    // Recommended flows prioritize matchedPreset order and deduplicate
    expect(profile.recommendedFlowIds).toEqual(['flow-b', 'flow-a']);

    // Flow parameter overrides merge cleanly across layers in order
    expect(profile.flowParamOverrides).toEqual({
      'flow-a': { mode: 'fast', polling: true },
    });

    // Selected options sorted by layer.order (1..4)
    expect(profile.selectedOptions.map((s) => s.layer.id)).toEqual([
      'layer-env',
      'layer-compute',
      'layer-cache',
      'layer-media',
    ]);
  });

  it('excludes recommended flows whose effective steps focus explicitly bypassed or excluded entities while preserving active parameter variants', () => {
    const { dataset, config } = makeSyntheticFixture();

    // Add 3 flows:
    // 1. flow-bypassed-vfs: unconditionally focuses host-vfs (explicitly bypassed by eng-userspace)
    // 2. flow-excluded-alt: unconditionally focuses alt-child-0 (descendant of excludedEntityIds alt-domain)
    // 3. flow-param-dual: focuses host-vfs when mode==='standard', focuses host-userspace-pmd when mode==='fast'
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

    const userspaceZonedSel = extendedConfig.presets[1].selection;

    const dimProfile = resolveActiveStackProfile(
      extendedDataset,
      extendedConfig,
      userspaceZonedSel,
      'dim-bypassed',
    );
    // Explicitly bypassed VFS flow and excluded alt-domain flow are filtered out
    expect(dimProfile.recommendedFlowIds).not.toContain('flow-bypassed-vfs');
    expect(dimProfile.recommendedFlowIds).not.toContain('flow-excluded-alt');
    // Dual-mode flow STAYS recommended because flowParamOverrides activates the non-bypassed 'fast' branch
    expect(dimProfile.recommendedFlowIds).toContain('flow-param-dual');
    expect(dimProfile.recommendedFlowIds).toContain('flow-b');
    expect(dimProfile.recommendedFlowIds).toContain('flow-a');

    // In 'all' mode, Show All does not apply bypass filtering
    const allProfile = resolveActiveStackProfile(
      extendedDataset,
      extendedConfig,
      userspaceZonedSel,
      'all',
    );
    expect(allProfile.recommendedFlowIds).toContain('flow-bypassed-vfs');
    expect(allProfile.recommendedFlowIds).toContain('flow-excluded-alt');
  });
});

describe('live stackConfigurator registry integration (when present on disk)', () => {
  it('verifies defaults, presets, graph invariants, and 1-click reconciliation across all live options', () => {
    const dataset = loadAtlasRegistry();
    const config = dataset.stackConfigurator;
    if (!config) {
      // Configurator data modules not yet mounted on disk; nothing to assert yet.
      return;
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

    // 1. Default selection has zero constraint violations
    const defaults = getDefaultStackSelection(config);
    for (const layer of config.layers) {
      const avail = getOptionAvailability(config, defaults, layer.id, defaults[layer.id]);
      expect(avail.enabled, `Default ${layer.id}.${defaults[layer.id]} failed: ${avail.primaryReason}`).toBe(true);
    }

    // 2. Every preset matches findMatchingPresetId, has zero violations, and satisfies graph invariants
    for (const preset of config.presets) {
      expect(findMatchingPresetId(config, preset.selection)).toBe(preset.id);

      for (const layer of config.layers) {
        const optId = preset.selection[layer.id];
        const avail = getOptionAvailability(config, preset.selection, layer.id, optId);
        expect(
          avail.enabled,
          `Preset "${preset.id}" has disabled option ${layer.id}.${optId}: ${avail.primaryReason}`,
        ).toBe(true);
      }

      const profile = resolveActiveStackProfile(dataset, config, preset.selection, 'hide-bypassed');
      expect(profile.activeEntityCount + profile.bypassedEntityCount).toBe(dataset.entities.length);
      expect(profile.activeBusCount + profile.bypassedBusCount).toBe(dataset.buses.length);
      expect(profile.activeEntityCount).toBeGreaterThan(0);
      expect(profile.bypassedEntityCount).toBeGreaterThan(0);

      // Zero orphan active nodes
      for (const entityId of profile.activeEntityIds) {
        const parentId = entityById.get(entityId)?.parentId;
        if (parentId !== null && parentId !== undefined) {
          expect(profile.activeEntityIds.has(parentId)).toBe(true);
        }
      }

      // Zero dangling active buses
      for (const busId of profile.activeBusIds) {
        const bus = busById.get(busId)!;
        expect(profile.activeEntityIds.has(bus.fromEntityId)).toBe(true);
        expect(profile.activeEntityIds.has(bus.toEntityId)).toBe(true);
      }

      // Excluded entities are bypassed in filtered mode and visible in Show All mode
      for (const excludedId of config.excludedEntityIds ?? []) {
        expect(profile.bypassedEntityIds.has(excludedId)).toBe(true);
      }
      const allProfile = resolveActiveStackProfile(dataset, config, preset.selection, 'all');
      for (const excludedId of config.excludedEntityIds ?? []) {
        expect(allProfile.activeEntityIds.has(excludedId)).toBe(true);
      }

      // 3. Zero recommended flows may have an effective step focusing an explicitly bypassed or excluded entity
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

      expect(profile.recommendedFlowIds.length).toBeGreaterThan(0);
      for (const curatedFlowId of preset.recommendedFlowIds) {
        expect(
          profile.recommendedFlowIds,
          `Preset "${preset.id}" curated flow "${curatedFlowId}" was unexpectedly filtered out`,
        ).toContain(curatedFlowId);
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
            `Preset "${preset.id}" recommended flow "${recFlowId}" step "${step.id}" focuses explicitly bypassed entity "${step.focusEntityId}"`,
          ).toBe(false);
        }
      }

      // 4. Every disabled option with reconcilePatch cleanly reconciles to a valid zero-violation stack
      for (const layer of config.layers) {
        for (const opt of layer.options) {
          const avail = getOptionAvailability(config, preset.selection, layer.id, opt.id);
          if (!avail.enabled && avail.reconcilePatch) {
            const next = reconcileAndSelectOption(config, preset.selection, layer.id, opt.id);
            expect(
              next.selection[layer.id],
              `Reconcile from preset "${preset.id}" -> ${layer.id}.${opt.id} did not select target option`,
            ).toBe(opt.id);

            for (const checkLayer of config.layers) {
              const checkOpt = next.selection[checkLayer.id];
              const checkAvail = getOptionAvailability(config, next.selection, checkLayer.id, checkOpt);
              expect(
                checkAvail.enabled,
                `Post-reconcile from "${preset.id}" -> ${layer.id}.${opt.id} left ${checkLayer.id}.${checkOpt} disabled: ${checkAvail.primaryReason}`,
              ).toBe(true);
            }
          }
        }
      }
    }
  });
});
