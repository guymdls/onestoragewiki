import {
  AtlasDataset,
  AtlasDatasetSchema,
  AtlasManifest,
  AtlasManifestSchema,
  BusLink,
  EngineeringWorkbench,
  Entity,
  Flow,
  GlossaryTerm,
  StackConfiguratorDefinition,
  StackLayerDefinition,
} from '../schema/atlas';

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

type RegistryModule = Record<string, unknown>;

function extractModuleArray<T>(modules: Record<string, RegistryModule>, primaryKey: string): T[] {
  const items: T[] = [];
  const sortedPaths = Object.keys(modules).sort();

  for (const filePath of sortedPaths) {
    const mod = modules[filePath];
    if (!mod || typeof mod !== 'object') continue;

    if (Array.isArray(mod[primaryKey])) {
      items.push(...(mod[primaryKey] as T[]));
    } else if (Array.isArray(mod.default)) {
      items.push(...(mod.default as T[]));
    } else {
      for (const value of Object.values(mod)) {
        if (Array.isArray(value)) {
          items.push(...(value as T[]));
        }
      }
    }
  }

  return items;
}

export function mergeStackConfiguratorModules(
  modules: Record<string, RegistryModule>,
): StackConfiguratorDefinition | undefined {
  const sortedPaths = Object.keys(modules).sort();
  if (sortedPaths.length === 0) {
    return undefined;
  }

  const layers: StackLayerDefinition[] = [];
  const baseActiveEntityIds: string[] = [];
  const baseActiveBusIds: string[] = [];
  const excludedEntityIds: string[] = [];
  const seenBaseEntities = new Set<string>();
  const seenBaseBuses = new Set<string>();
  const seenExcludedEntities = new Set<string>();

  for (const filePath of sortedPaths) {
    const mod = modules[filePath];
    if (!mod || typeof mod !== 'object') continue;

    const source: RegistryModule =
      mod.default && typeof mod.default === 'object' && !Array.isArray(mod.default)
        ? { ...(mod.default as RegistryModule), ...mod }
        : mod;

    if (Array.isArray(source.layers)) {
      layers.push(...(source.layers as StackLayerDefinition[]));
    }
    if (Array.isArray(source.baseActiveEntityIds)) {
      for (const id of source.baseActiveEntityIds as string[]) {
        if (!seenBaseEntities.has(id)) {
          seenBaseEntities.add(id);
          baseActiveEntityIds.push(id);
        }
      }
    }
    if (Array.isArray(source.baseActiveBusIds)) {
      for (const id of source.baseActiveBusIds as string[]) {
        if (!seenBaseBuses.has(id)) {
          seenBaseBuses.add(id);
          baseActiveBusIds.push(id);
        }
      }
    }
    if (Array.isArray(source.excludedEntityIds)) {
      for (const id of source.excludedEntityIds as string[]) {
        if (!seenExcludedEntities.has(id)) {
          seenExcludedEntities.add(id);
          excludedEntityIds.push(id);
        }
      }
    }
  }

  if (layers.length === 0) {
    return undefined;
  }

  layers.sort((a, b) => a.order - b.order);

  return {
    layers,
    baseActiveEntityIds,
    baseActiveBusIds,
    ...(excludedEntityIds.length > 0 ? { excludedEntityIds } : {}),
  };
}

function isWorkbenchLike(value: unknown): value is EngineeringWorkbench {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const rec = value as Record<string, unknown>;
  return typeof rec.id === 'string' && typeof rec.kind === 'string';
}

export function extractWorkbenchModules(
  modules: Record<string, RegistryModule>,
): EngineeringWorkbench[] {
  const items: EngineeringWorkbench[] = [];
  const sortedPaths = Object.keys(modules).sort();

  for (const filePath of sortedPaths) {
    const mod = modules[filePath];
    if (!mod || typeof mod !== 'object') continue;

    if (Array.isArray(mod.workbenches)) {
      items.push(...(mod.workbenches as EngineeringWorkbench[]));
    } else if (isWorkbenchLike(mod.workbench)) {
      items.push(mod.workbench);
    } else if (Array.isArray(mod.default)) {
      items.push(...(mod.default as EngineeringWorkbench[]));
    } else if (isWorkbenchLike(mod.default)) {
      items.push(mod.default);
    } else {
      for (const value of Object.values(mod)) {
        if (Array.isArray(value)) {
          for (const entry of value) {
            if (isWorkbenchLike(entry)) items.push(entry);
          }
        } else if (isWorkbenchLike(value)) {
          items.push(value);
        }
      }
    }
  }

  items.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.id.localeCompare(b.id));
  return items;
}

const entityModules = import.meta.glob<RegistryModule>('./entities/*.ts', { eager: true });
const busModules = import.meta.glob<RegistryModule>('./buses/*.ts', { eager: true });
const flowModules = import.meta.glob<RegistryModule>('./flows/*.ts', { eager: true });
const glossaryModules = import.meta.glob<RegistryModule>('./glossary/*.ts', { eager: true });
const configuratorModules = import.meta.glob<RegistryModule>('./configurator/*.ts', {
  eager: true,
});
const workbenchModules = import.meta.glob<RegistryModule>('./workbenches/*.ts', {
  eager: true,
});

export function loadAtlasRegistry(): AtlasDataset {
  const stackConfigurator = mergeStackConfiguratorModules(configuratorModules);
  const workbenches = extractWorkbenchModules(workbenchModules);
  return {
    entities: extractModuleArray<Entity>(entityModules, 'entities'),
    buses: extractModuleArray<BusLink>(busModules, 'buses'),
    flows: extractModuleArray<Flow>(flowModules, 'flows'),
    glossary: extractModuleArray<GlossaryTerm>(glossaryModules, 'glossary'),
    ...(stackConfigurator ? { stackConfigurator } : {}),
    ...(workbenches.length > 0 ? { workbenches } : {}),
  };
}

function detectParentCycles(
  items: Array<{ id: string; parentId: string | null }>,
  labelPrefix: string,
  errors: string[],
): void {
  const parentById = new Map<string, string | null>();
  for (const item of items) {
    if (!parentById.has(item.id)) {
      parentById.set(item.id, item.parentId);
    }
  }

  // 0 = unvisited, 1 = visiting, 2 = visited (acyclic)
  const state = new Map<string, 0 | 1 | 2>();

  for (const item of items) {
    if ((state.get(item.id) ?? 0) !== 0) continue;

    const path: string[] = [];
    const pathIndex = new Map<string, number>();
    let current: string | null = item.id;

    while (current !== null) {
      const currentState = state.get(current) ?? 0;
      if (currentState === 2) break;

      if (currentState === 1) {
        const startIdx = pathIndex.get(current) ?? 0;
        const cycle = [...path.slice(startIdx), current].join(' -> ');
        errors.push(`${labelPrefix}: cyclic parentId chain detected (${cycle})`);
        break;
      }

      state.set(current, 1);
      pathIndex.set(current, path.length);
      path.push(current);

      const nextParent = parentById.get(current);
      if (nextParent === undefined || nextParent === null) {
        current = null;
      } else {
        current = nextParent;
      }
    }

    for (const nodeId of path) {
      state.set(nodeId, 2);
    }
  }
}

export function validateAtlasDataset(dataset: unknown): ValidationResult {
  const parsed = AtlasDatasetSchema.safeParse(dataset);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : '<root>';
      return `Schema error at ${path}: ${issue.message}`;
    });
    return { ok: false, errors };
  }

  const data: AtlasDataset = parsed.data;
  const errors: string[] = [];

  // 1. Entities: duplicate IDs & lookup map
  const entityMap = new Map<string, Entity>();
  for (const entity of data.entities) {
    if (entityMap.has(entity.id)) {
      errors.push(`Duplicate entity ID "${entity.id}"`);
    } else {
      entityMap.set(entity.id, entity);
    }
    if (entity.sourceCitation.trim().length === 0) {
      errors.push(`Entity "${entity.id}" has empty sourceCitation`);
    }
  }

  // 2. Entities: dangling parentId & acyclic parentId chain
  for (const entity of data.entities) {
    if (entity.parentId !== null && !entityMap.has(entity.parentId)) {
      errors.push(
        `Entity "${entity.id}" references dangling parentId "${entity.parentId}"`,
      );
    }
  }
  detectParentCycles(data.entities, 'Entity registry', errors);

  // 3. Buses: duplicate IDs & dangling endpoint refs
  const busMap = new Map<string, BusLink>();
  for (const bus of data.buses) {
    if (busMap.has(bus.id)) {
      errors.push(`Duplicate bus ID "${bus.id}"`);
    } else {
      busMap.set(bus.id, bus);
    }
    if (!entityMap.has(bus.fromEntityId)) {
      errors.push(
        `Bus "${bus.id}" references dangling fromEntityId "${bus.fromEntityId}"`,
      );
    }
    if (!entityMap.has(bus.toEntityId)) {
      errors.push(
        `Bus "${bus.id}" references dangling toEntityId "${bus.toEntityId}"`,
      );
    }
    if (bus.sourceCitation.trim().length === 0) {
      errors.push(`Bus "${bus.id}" has empty sourceCitation`);
    }
  }

  // 4. Flows & steps
  const flowIds = new Set<string>();
  for (const flow of data.flows) {
    if (flowIds.has(flow.id)) {
      errors.push(`Duplicate flow ID "${flow.id}"`);
    } else {
      flowIds.add(flow.id);
    }
    if (flow.sourceCitation.trim().length === 0) {
      errors.push(`Flow "${flow.id}" has empty sourceCitation`);
    }

    const paramMap = new Map(flow.parameters.map((p) => [p.id, p]));
    if (paramMap.size !== flow.parameters.length) {
      const seenParams = new Set<string>();
      for (const param of flow.parameters) {
        if (seenParams.has(param.id)) {
          errors.push(`Flow "${flow.id}" has duplicate parameter ID "${param.id}"`);
        }
        seenParams.add(param.id);
      }
    }

    const stepIds = new Set<string>();
    for (const step of flow.steps) {
      if (stepIds.has(step.id)) {
        errors.push(`Flow "${flow.id}" has duplicate step ID "${step.id}"`);
      } else {
        stepIds.add(step.id);
      }
    }

    for (const step of flow.steps) {
      if (step.sourceCitation.trim().length === 0) {
        errors.push(
          `Flow "${flow.id}" step "${step.id}" has empty sourceCitation`,
        );
      }

      if (!entityMap.has(step.focusEntityId)) {
        errors.push(
          `Flow "${flow.id}" step "${step.id}" references dangling focusEntityId "${step.focusEntityId}"`,
        );
      }

      for (const activeEntityId of step.activeEntityIds) {
        if (!entityMap.has(activeEntityId)) {
          errors.push(
            `Flow "${flow.id}" step "${step.id}" references dangling activeEntityId "${activeEntityId}"`,
          );
        }
      }

      for (const activeLinkId of step.activeLinkIds) {
        if (!busMap.has(activeLinkId)) {
          errors.push(
            `Flow "${flow.id}" step "${step.id}" references dangling activeLinkId "${activeLinkId}"`,
          );
        }
      }

      for (const patch of step.stateVisualPatches) {
        const targetEntity = entityMap.get(patch.targetEntityId);
        if (!targetEntity) {
          errors.push(
            `Flow "${flow.id}" step "${step.id}" patch references dangling targetEntityId "${patch.targetEntityId}"`,
          );
          continue;
        }

        if (patch.visualOverride) {
          if (patch.kind !== patch.visualOverride.kind) {
            errors.push(
              `Flow "${flow.id}" step "${step.id}" patch on "${patch.targetEntityId}" has kind "${patch.kind}" mismatched with visualOverride.kind "${patch.visualOverride.kind}"`,
            );
          }
        } else {
          if (!targetEntity.defaultStateVisual) {
            errors.push(
              `Flow "${flow.id}" step "${step.id}" patch of kind "${patch.kind}" targets entity "${patch.targetEntityId}" which has no defaultStateVisual and no visualOverride`,
            );
          } else if (patch.kind !== targetEntity.defaultStateVisual.kind) {
            errors.push(
              `Flow "${flow.id}" step "${step.id}" patch kind "${patch.kind}" does not match target entity "${patch.targetEntityId}" defaultStateVisual.kind "${targetEntity.defaultStateVisual.kind}"`,
            );
          }
        }
      }

      for (const branch of step.branches) {
        if (!stepIds.has(branch.targetStepId)) {
          errors.push(
            `Flow "${flow.id}" step "${step.id}" branch "${branch.label}" references dangling targetStepId "${branch.targetStepId}"`,
          );
        }
      }

      if (step.whenParams) {
        for (const [paramKey, paramValue] of Object.entries(step.whenParams)) {
          const paramDef = paramMap.get(paramKey);
          if (!paramDef) {
            errors.push(
              `Flow "${flow.id}" step "${step.id}" whenParams references unknown parameter key "${paramKey}"`,
            );
          } else if (paramDef.type === 'boolean' && typeof paramValue !== 'boolean') {
            errors.push(
              `Flow "${flow.id}" step "${step.id}" whenParams["${paramKey}"] must be boolean`,
            );
          } else if (paramDef.type === 'enum') {
            if (typeof paramValue !== 'string') {
              errors.push(
                `Flow "${flow.id}" step "${step.id}" whenParams["${paramKey}"] must be string for enum parameter`,
              );
            } else if (
              paramDef.options &&
              paramDef.options.length > 0 &&
              !paramDef.options.some((opt) => opt.value === paramValue)
            ) {
              errors.push(
                `Flow "${flow.id}" step "${step.id}" whenParams["${paramKey}"] value "${paramValue}" is not in parameter options`,
              );
            }
          }
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

export function validateManifest(rawManifest: unknown): ValidationResult {
  const parsed = AtlasManifestSchema.safeParse(rawManifest);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : '<root>';
      return `Manifest schema error at ${path}: ${issue.message}`;
    });
    return { ok: false, errors };
  }

  const manifest: AtlasManifest = parsed.data;
  const errors: string[] = [];

  const specIds = new Set<string>();
  for (const spec of manifest.specs) {
    if (specIds.has(spec.id)) {
      errors.push(`Duplicate spec ID "${spec.id}" in manifest`);
    } else {
      specIds.add(spec.id);
    }
  }

  const entityDomainNames = new Set<string>();
  const allManifestEntities: Array<{ id: string; parentId: string | null }> = [];
  const entityIds = new Set<string>();

  for (const domain of manifest.entityDomains) {
    if (entityDomainNames.has(domain.domain)) {
      errors.push(`Duplicate entityDomain "${domain.domain}" in manifest`);
    } else {
      entityDomainNames.add(domain.domain);
    }

    for (const entity of domain.entities) {
      if (entityIds.has(entity.id)) {
        errors.push(`Duplicate entity ID "${entity.id}" in manifest`);
      } else {
        entityIds.add(entity.id);
      }
      allManifestEntities.push(entity);
    }
  }

  for (const entity of allManifestEntities) {
    if (entity.parentId !== null && !entityIds.has(entity.parentId)) {
      errors.push(
        `Manifest entity "${entity.id}" references dangling parentId "${entity.parentId}"`,
      );
    }
  }
  detectParentCycles(allManifestEntities, 'Manifest', errors);

  const busDomainNames = new Set<string>();
  const busIds = new Set<string>();
  for (const busDomain of manifest.busDomains) {
    if (busDomainNames.has(busDomain.domain)) {
      errors.push(`Duplicate busDomain "${busDomain.domain}" in manifest`);
    } else {
      busDomainNames.add(busDomain.domain);
    }

    for (const bus of busDomain.buses) {
      if (busIds.has(bus.id)) {
        errors.push(`Duplicate bus ID "${bus.id}" in manifest`);
      } else {
        busIds.add(bus.id);
      }

      if (!entityIds.has(bus.fromEntityId)) {
        errors.push(
          `Manifest bus "${bus.id}" references dangling fromEntityId "${bus.fromEntityId}"`,
        );
      }
      if (!entityIds.has(bus.toEntityId)) {
        errors.push(
          `Manifest bus "${bus.id}" references dangling toEntityId "${bus.toEntityId}"`,
        );
      }
    }
  }

  const flowFamilyNames = new Set<string>();
  const flowIds = new Set<string>();
  for (const family of manifest.flowFamilies) {
    if (flowFamilyNames.has(family.family)) {
      errors.push(`Duplicate flowFamily "${family.family}" in manifest`);
    } else {
      flowFamilyNames.add(family.family);
    }

    for (const flow of family.flows) {
      if (flowIds.has(flow.id)) {
        errors.push(`Duplicate flow ID "${flow.id}" in manifest`);
      } else {
        flowIds.add(flow.id);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}
