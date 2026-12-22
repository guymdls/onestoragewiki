import { describe, expect, it } from 'vitest';
import {
  analyzeFlowPath,
  analyzeStepPath,
  buildAtlasGraphIndex,
  enumerateFlowVariants,
  getEntityConnections,
  getEntityLocation,
  validateAllFlowVariants,
  type FlowPathRuleId,
} from '../src/lib/flowPath';
import { loadAtlasRegistry } from '../src/registry/loader';
import type { AtlasDataset, Flow } from '../src/schema/atlas';

function makeSyntheticDataset(): AtlasDataset {
  return {
    entities: [
      {
        id: 'host-root',
        name: 'Host System',
        shortLabel: 'Host',
        category: 'system-root',
        planeTags: ['in-band-data', 'control-admin'],
        parentId: null,
        zoneColor: '#2563eb',
        iconType: 'server',
        layoutTier: 0,
        layerKind: 'physical-chassis',
        elevationTier: 0,
        summary: 'Host root chassis.',
        deepDetails: 'Host root.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 1',
      },
      {
        id: 'host-driver',
        name: 'Host NVMe Driver',
        shortLabel: 'NVMe Drv',
        category: 'kernel-driver',
        planeTags: ['in-band-data', 'control-admin'],
        parentId: 'host-root',
        zoneColor: '#2563eb',
        iconType: 'cpu',
        summary: 'Host kernel driver.',
        deepDetails: 'Issues NVMe commands.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 1.1',
      },
      {
        id: 'host-bmc-ctrl',
        name: 'Host BMC',
        shortLabel: 'BMC',
        category: 'management-controller',
        planeTags: ['oob-management'],
        parentId: 'host-root',
        zoneColor: '#0d9488',
        iconType: 'cpu',
        summary: 'OOB management controller.',
        deepDetails: 'Issues NVMe-MI commands.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 1.2',
      },
      {
        id: 'dev-root',
        name: 'NVMe Device',
        shortLabel: 'Device',
        category: 'subsystem-root',
        planeTags: ['in-band-data', 'control-admin'],
        parentId: null,
        zoneColor: '#7c3aed',
        iconType: 'chip',
        layoutTier: 2,
        layerKind: 'protocol-plane',
        elevationTier: 1,
        physicalAnchorIds: ['soc-root'],
        summary: 'Protocol subsystem.',
        deepDetails: 'NVMe subsystem.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 2',
      },
      {
        id: 'dev-ctrl',
        name: 'NVMe Controller',
        shortLabel: 'Ctrl',
        category: 'protocol-controller',
        planeTags: ['in-band-data', 'control-admin'],
        parentId: 'dev-root',
        zoneColor: '#7c3aed',
        iconType: 'cpu',
        summary: 'NVMe controller.',
        deepDetails: 'Processes queues.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 2.1',
      },
      {
        id: 'dev-sq',
        name: 'Admin SQ',
        shortLabel: 'ASQ',
        category: 'queue-structure',
        planeTags: ['control-admin'],
        parentId: 'dev-ctrl',
        zoneColor: '#0891b2',
        iconType: 'layers',
        summary: 'Admin submission queue.',
        deepDetails: 'Holds 64B SQEs.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 2.2',
      },
      {
        id: 'dev-mi',
        name: 'NVMe-MI Endpoint',
        shortLabel: 'MI EP',
        category: 'management-endpoint',
        planeTags: ['oob-management'],
        parentId: 'dev-root',
        zoneColor: '#0d9488',
        iconType: 'radio',
        summary: 'OOB management endpoint.',
        deepDetails: 'Handles MCTP/NVMe-MI.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 2.3',
      },
      {
        id: 'soc-root',
        name: 'SSD SoC Platform',
        shortLabel: 'SSD SoC',
        category: 'soc-root',
        planeTags: ['in-band-data'],
        parentId: null,
        zoneColor: '#059669',
        iconType: 'chip',
        layoutTier: 3,
        layerKind: 'physical-chassis',
        elevationTier: 0,
        summary: 'Physical SSD SoC.',
        deepDetails: 'Realizes controller and FTL.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 3',
      },
      {
        id: 'soc-ftl',
        name: 'FTL Engine',
        shortLabel: 'FTL',
        category: 'firmware-engine',
        planeTags: ['in-band-data'],
        parentId: 'soc-root',
        zoneColor: '#059669',
        iconType: 'cpu',
        summary: 'Flash Translation Layer.',
        deepDetails: 'LBA to PPA.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 3.1',
      },
      {
        id: 'soc-nand',
        name: 'NAND Die',
        shortLabel: 'NAND',
        category: 'media-die',
        planeTags: ['in-band-data'],
        parentId: 'soc-root',
        zoneColor: '#10b981',
        iconType: 'grid',
        summary: 'Flash die.',
        deepDetails: 'Stores pages.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 3.2',
      },
    ],
    buses: [
      {
        id: 'b-drv-ctrl',
        fromEntityId: 'host-driver',
        toEntityId: 'dev-ctrl',
        plane: 'control-admin',
        label: 'Doorbell & PCIe',
        protocolLayers: ['PCIe', 'NVMe'],
        summary: 'Host driver to controller.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 4.1',
      },
      {
        id: 'b-ctrl-sq',
        fromEntityId: 'dev-ctrl',
        toEntityId: 'dev-sq',
        plane: 'control-admin',
        label: 'SQ Fetch',
        protocolLayers: ['NVMe'],
        summary: 'Controller fetches SQE.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 4.2',
      },
      {
        id: 'b-ctrl-ftl',
        fromEntityId: 'dev-ctrl',
        toEntityId: 'soc-ftl',
        plane: 'in-band-data',
        label: 'Ctrl to FTL',
        protocolLayers: ['Internal'],
        summary: 'Controller invokes FTL.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 4.3',
      },
      {
        id: 'b-ftl-nand',
        fromEntityId: 'soc-ftl',
        toEntityId: 'soc-nand',
        plane: 'in-band-data',
        label: 'FTL to NAND',
        protocolLayers: ['ONFI'],
        summary: 'FTL programs NAND.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 4.4',
      },
      {
        id: 'b-bmc-mi',
        fromEntityId: 'host-bmc-ctrl',
        toEntityId: 'dev-mi',
        plane: 'oob-management',
        label: 'MCTP/SMBus',
        protocolLayers: ['MCTP', 'NVMe-MI'],
        summary: 'BMC OOB link.',
        specOverlays: [],
        sourceCitation: 'Synthetic Spec Sec 4.5',
      },
    ],
    flows: [],
  };
}

function makeFlow(steps: Flow['steps']): Flow {
  return {
    id: 'flow-synth',
    title: 'Synthetic Flow',
    domain: 'test',
    summary: 'Synthetic test flow.',
    triggerPaths: ['default', 'alt'],
    parameters: [
      {
        id: 'mode',
        label: 'Mode',
        type: 'enum',
        defaultValue: 'fast',
        options: [
          { value: 'fast', label: 'Fast' },
          { value: 'safe', label: 'Safe' },
        ],
      },
    ],
    steps,
    sourceCitation: 'Synthetic Spec Sec 5',
  };
}

describe('flowPath library unit tests', () => {
  it('computes entity location paths, inherited physical anchors, and external connections', () => {
    const ds = makeSyntheticDataset();
    const idx = buildAtlasGraphIndex(ds);

    const sqLoc = getEntityLocation(idx, 'dev-sq');
    expect(sqLoc).not.toBeNull();
    expect(sqLoc!.level).toBe(3);
    expect(sqLoc!.ancestorIds).toEqual(['dev-root', 'dev-ctrl', 'dev-sq']);
    expect(sqLoc!.breadcrumb).toBe('Device › Ctrl › ASQ');
    expect(sqLoc!.parentBreadcrumb).toBe('Device › Ctrl');
    expect(sqLoc!.physicalAnchorIds).toEqual([]);
    expect(sqLoc!.effectivePhysicalAnchors.map((a) => a.id)).toEqual(['soc-root']);
    expect(sqLoc!.effectivePhysicalAnchors[0].inheritedFromEntityId).toBe('dev-root');

    const conn = getEntityConnections(idx, 'dev-ctrl', { includeDescendants: true });
    // b-ctrl-sq is internal to dev-ctrl subtree and must be excluded
    expect(conn.all.map((c) => c.bus.id).sort()).toEqual(['b-ctrl-ftl', 'b-drv-ctrl']);
    expect(conn.byRemoteRootDomain.map((g) => g.remoteRootEntityId)).toEqual([
      'host-root',
      'soc-root',
    ]);
  });

  it('passes R1-R6 for a connected ordered host-initiated walk and computes initiator + span', () => {
    const ds = makeSyntheticDataset();
    const flow = makeFlow([
      {
        id: 'step-ok',
        title: 'Host submits command to FTL',
        explanation: 'Host driver issues an Admin command and controller updates FTL.',
        focusEntityId: 'dev-ctrl',
        activeEntityIds: ['host-driver', 'dev-ctrl', 'dev-sq', 'soc-ftl'],
        activeLinkIds: ['b-drv-ctrl', 'b-ctrl-sq', 'b-ctrl-ftl'],
        stateVisualPatches: [],
        branches: [],
        specOverlays: [],
        sourceCitation: 'Synthetic Spec',
      },
    ]);

    const res = analyzeStepPath(ds, flow, flow.steps[0]);
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.warnings).toEqual([]);
    expect(res.isConnected).toBe(true);
    expect(res.rawLinksFormOrderedWalk).toBe(true);
    expect(res.initiatorEntityId).toBe('host-driver');
    expect(res.initiatorRole).toBe('host');
    expect(res.orphanActiveEntityIds).toEqual([]);
    expect(res.missingConnectionPairs).toEqual([]);
    expect(res.spannedRootDomains.map((d) => d.rootEntityId)).toEqual([
      'host-root',
      'dev-root',
      'soc-root',
    ]);
  });

  it('enforces R1, R2, R3, R4, R5 errors and R6 warnings accurately', () => {
    const ds = makeSyntheticDataset();

    // R1: link endpoint not covered by activeEntityIds
    const flowR1 = makeFlow([
      {
        id: 's-r1',
        title: 'Internal FTL write',
        explanation: 'Controller updates FTL.',
        focusEntityId: 'soc-ftl',
        activeEntityIds: ['soc-ftl'],
        activeLinkIds: ['b-ctrl-ftl'],
        stateVisualPatches: [],
        branches: [],
        specOverlays: [],
        sourceCitation: 'Synthetic Spec',
      },
    ]);
    expect(analyzeStepPath(ds, flowR1, flowR1.steps[0]).errors.map((e) => e.rule)).toContain('R1');

    // R2 + R3 + R5: disconnected links, orphan entity, and missing host initiator
    const flowR235 = makeFlow([
      {
        id: 's-r235',
        title: 'Host enables feature',
        explanation: 'Host issues Set Features while NAND is updated.',
        focusEntityId: 'dev-ctrl',
        activeEntityIds: ['dev-ctrl', 'dev-sq', 'soc-ftl', 'soc-nand', 'dev-mi'],
        activeLinkIds: ['b-ctrl-sq', 'b-ftl-nand'],
        stateVisualPatches: [],
        branches: [],
        specOverlays: [],
        sourceCitation: 'Synthetic Spec',
      },
    ]);
    const res235 = analyzeStepPath(ds, flowR235, flowR235.steps[0]);
    const rules235 = new Set(res235.errors.map((e) => e.rule));
    expect(rules235.has('R2')).toBe(true);
    expect(rules235.has('R3')).toBe(true);
    expect(rules235.has('R5')).toBe(true);
    expect(res235.orphanActiveEntityIds).toContain('dev-mi');
    expect(res235.missingConnectionPairs.some((p) => p.suggestedBusIds.includes('b-ctrl-ftl'))).toBe(true);

    // R4: >=2 active entities with 0 links
    const flowR4 = makeFlow([
      {
        id: 's-r4',
        title: 'Internal transfer',
        explanation: 'FTL programs NAND page.',
        focusEntityId: 'soc-ftl',
        activeEntityIds: ['soc-ftl', 'soc-nand'],
        activeLinkIds: [],
        stateVisualPatches: [],
        branches: [],
        specOverlays: [],
        sourceCitation: 'Synthetic Spec',
      },
    ]);
    expect(analyzeStepPath(ds, flowR4, flowR4.steps[0]).errors.map((e) => e.rule)).toContain('R4');

    // R5 BMC check & noun-phrase non-false-positive
    const flowBmc = makeFlow([
      {
        id: 's-bmc',
        title: 'BMC polls MI health',
        explanation: 'BMC sends health status poll over MCTP.',
        focusEntityId: 'dev-mi',
        activeEntityIds: ['dev-mi'],
        activeLinkIds: [],
        stateVisualPatches: [],
        branches: [],
        specOverlays: [],
        sourceCitation: 'Synthetic Spec',
      },
      {
        id: 's-noun',
        title: 'Internal GC compaction',
        explanation: 'FTL compacts blocks so host writes do not stall and incoming host read data stays coherent.',
        focusEntityId: 'soc-ftl',
        activeEntityIds: ['soc-ftl', 'soc-nand'],
        activeLinkIds: ['b-ftl-nand'],
        stateVisualPatches: [],
        branches: [],
        specOverlays: [],
        sourceCitation: 'Synthetic Spec',
      },
    ]);
    expect(analyzeStepPath(ds, flowBmc, flowBmc.steps[0]).errors.map((e) => e.rule)).toContain('R5');
    expect(analyzeStepPath(ds, flowBmc, flowBmc.steps[1]).ok).toBe(true);

    // R6 warn-only: connected component but activeLinkIds out of consecutive walk order
    const flowR6 = makeFlow([
      {
        id: 's-r6',
        title: 'Host submits full write',
        explanation: 'Host issues write all the way to NAND.',
        focusEntityId: 'soc-nand',
        activeEntityIds: ['host-driver', 'dev-ctrl', 'soc-ftl', 'soc-nand'],
        activeLinkIds: ['b-drv-ctrl', 'b-ftl-nand', 'b-ctrl-ftl'],
        stateVisualPatches: [],
        branches: [],
        specOverlays: [],
        sourceCitation: 'Synthetic Spec',
      },
    ]);
    const resR6 = analyzeStepPath(ds, flowR6, flowR6.steps[0]);
    expect(resR6.ok).toBe(true);
    expect(resR6.warnings.map((w) => w.rule)).toEqual(['R6']);
    expect(resR6.orderedHops.map((h) => h.linkId)).toEqual([
      'b-drv-ctrl',
      'b-ctrl-ftl',
      'b-ftl-nand',
    ]);
  });

  it('orients reverse read chains properly and resolves flow variants + swimlanes', () => {
    const ds = makeSyntheticDataset();
    const flow = makeFlow([
      {
        id: 's-read-return',
        title: 'NAND Read Returns to Controller',
        explanation: 'Media returns page through FTL to controller.',
        focusEntityId: 'soc-ftl',
        activeEntityIds: ['soc-nand', 'soc-ftl', 'dev-ctrl'],
        activeLinkIds: ['b-ftl-nand', 'b-ctrl-ftl'],
        stateVisualPatches: [],
        branches: [],
        whenTriggerPaths: ['default'],
        whenParams: { mode: 'fast' },
        specOverlays: [],
        sourceCitation: 'Synthetic Spec',
      },
      {
        id: 's-safe-only',
        title: 'Safe Branch Step',
        explanation: 'Controller checks SQ.',
        focusEntityId: 'dev-ctrl',
        activeEntityIds: ['dev-ctrl', 'dev-sq'],
        activeLinkIds: ['b-ctrl-sq'],
        stateVisualPatches: [],
        branches: [],
        whenParams: { mode: 'safe' },
        specOverlays: [],
        sourceCitation: 'Synthetic Spec',
      },
    ]);

    const stepRes = analyzeStepPath(ds, flow, flow.steps[0]);
    expect(stepRes.orderedHops[0]).toMatchObject({
      linkId: 'b-ftl-nand',
      fromEntityId: 'soc-nand',
      toEntityId: 'soc-ftl',
      reversed: true,
    });
    expect(stepRes.orderedHops[1]).toMatchObject({
      linkId: 'b-ctrl-ftl',
      fromEntityId: 'soc-ftl',
      toEntityId: 'dev-ctrl',
      reversed: true,
    });
    expect(stepRes.initiatorEntityId).toBe('soc-nand');

    const variants = enumerateFlowVariants(flow);
    expect(variants.length).toBeGreaterThanOrEqual(2);

    const flowAnalysis = analyzeFlowPath(ds, flow, {
      triggerPath: 'default',
      paramValues: { mode: 'fast' },
    });
    expect(flowAnalysis.steps.map((s) => s.id)).toEqual(['s-read-return']);
    expect(flowAnalysis.swimlanes.map((l) => l.rootEntityId)).toEqual([
      'dev-root',
      'soc-root',
    ]);
  });
});

// ---------------------------------------------------------------------------
// Live registry validation across every flow file (all steps + branch variants)
// ---------------------------------------------------------------------------

type FlowModule = { flows?: Flow[]; default?: Flow[] };

const flowModules = import.meta.glob<FlowModule>('../src/registry/flows/*.ts', {
  eager: true,
});

const liveDataset = loadAtlasRegistry();
const liveIndex = buildAtlasGraphIndex(liveDataset);

const flowEntriesByFile = Object.keys(flowModules)
  .sort()
  .map((filePath) => {
    const mod = flowModules[filePath];
    const flows = Array.isArray(mod.flows)
      ? mod.flows
      : Array.isArray(mod.default)
        ? mod.default
        : [];
    const fileName = filePath.split('/').pop() ?? filePath;
    return { fileName, filePath, flows };
  });

function emptyRuleCounts(): Record<FlowPathRuleId, number> {
  return { R1: 0, R2: 0, R3: 0, R4: 0, R5: 0, R6: 0 };
}

describe('live registry flow path rules (R1-R5 enforced, R6 warn-only)', () => {
  for (const { fileName, flows } of flowEntriesByFile) {
    it(`validates flow paths in ${fileName}`, () => {
      const fileCounts = emptyRuleCounts();
      let totalSteps = 0;
      let failingSteps = 0;
      const reportLines: string[] = [];

      for (const flow of flows) {
        const flowReport = validateAllFlowVariants(liveIndex, flow);
        const flowCounts = emptyRuleCounts();
        let flowFailingSteps = 0;

        for (const step of flow.steps) {
          totalSteps += 1;
          const sa = flowReport.stepAnalysesByStepId.get(step.id);
          if (!sa) continue;

          const stepRulesHit = new Set<FlowPathRuleId>();
          for (const issue of sa.issues) {
            stepRulesHit.add(issue.rule);
          }
          for (const rule of stepRulesHit) {
            flowCounts[rule] += 1;
            fileCounts[rule] += 1;
          }

          if (!sa.ok) {
            failingSteps += 1;
            flowFailingSteps += 1;
            const errSummary = sa.errors
              .map((e) => `[${e.rule}] ${e.message}`)
              .join(' | ');
            reportLines.push(`  FAIL ${flow.id} :: ${step.id} -> ${errSummary}`);
          } else if (sa.warnings.length > 0) {
            const warnSummary = sa.warnings
              .map((w) => `[${w.rule}] ${w.message}`)
              .join(' | ');
            reportLines.push(`  WARN ${flow.id} :: ${step.id} -> ${warnSummary}`);
          }
        }

        const status = flowFailingSteps === 0 ? 'PASS' : 'FAIL';
        reportLines.unshift(
          `  ${status} ${flow.id} (${flow.steps.length} steps, ${flowReport.variants.length} variants): ` +
            `failSteps=${flowFailingSteps} | R1=${flowCounts.R1} R2=${flowCounts.R2} R3=${flowCounts.R3} R4=${flowCounts.R4} R5=${flowCounts.R5} R6(warn)=${flowCounts.R6}`,
        );
      }

      const header =
        `[flow-paths] ${fileName}: ${flows.length} flows, ${totalSteps} steps, ` +
        `failingSteps=${failingSteps} | R1=${fileCounts.R1} R2=${fileCounts.R2} R3=${fileCounts.R3} R4=${fileCounts.R4} R5=${fileCounts.R5} R6(warn)=${fileCounts.R6}`;
      console.log(`${header}\n${reportLines.join('\n')}`);

      expect(
        failingSteps,
        `${header}\n${reportLines.filter((l) => l.includes('FAIL')).join('\n')}`,
      ).toBe(0);
    });
  }
});
