import {
  formatCompactCadTracePill,
  resolveWireStyleFamily,
} from '../components/iso/isoMath';
import { resolveStackBandKind } from '../layout/elkIsoLayout';
import type {
  ArchitecturalLayerKind,
  AtlasDataset,
  BusLink,
  Entity,
  EntityMetricItem,
  PlaneId,
  StackDisplayMode,
} from '../schema/atlas';
import {
  buildAtlasGraphIndex,
  classifyEntityPlane,
  type AtlasGraphIndex,
} from './flowPath';
import {
  detectPhysicalNandArray,
  type DetectedNandArray,
} from './nandHierarchy';
import {
  getHeadlineMetrics,
  getPrimarySpecBadge,
  getZoneSpecBadges,
  type SpecAuthorityBadge,
} from './specBadges';
import type { ResolvedStackProfile } from './stackConfigurator';

export interface PipelineNodeItem {
  id: string;
  entity: Entity;
  title: string;
  subtitle: string;
  typeBadge: string;
  primarySpecBadge: SpecAuthorityBadge | null;
  headlineMetrics: EntityMetricItem[];
  isDirectlyActivated: boolean;
  isBypassed: boolean;
  isMutated: boolean;
  isFlowActive: boolean;
  isFlowFocus: boolean;
  groupLabel: string | null;
  previewDelta: 'add' | 'bypass' | null;
}

export interface PipelineStage {
  id: string;
  rootEntityId: string;
  entity: Entity;
  title: string;
  subtitle: string;
  lane: 'main' | 'sideband';
  order: number;
  accentColor: string;
  layerBadge: string;
  specBadges: SpecAuthorityBadge[];
  headlineMetrics: EntityMetricItem[];
  isExpanded: boolean;
  visibleNodes: PipelineNodeItem[];
  allActiveNodes: PipelineNodeItem[];
  totalActiveNodeCount: number;
  hiddenActiveNodeCount: number;
  isBypassed: boolean;
  activeLayerTags: string[];
}

export interface PipelineConnection {
  id: string;
  fromStageId: string;
  toStageId: string;
  fromNodeId: string | null;
  toNodeId: string | null;
  primaryBus: BusLink;
  buses: BusLink[];
  label: string;
  wireFamily: string;
  color: string;
  isDashed: boolean;
  isFlowActive: boolean;
  isBypassed: boolean;
  isSpecGovernance: boolean;
  count: number;
}

export interface PipelineGraph {
  mainStages: PipelineStage[];
  sidebandStages: PipelineStage[];
  nandArray: DetectedNandArray | null;
  connections: PipelineConnection[];
  summaryLine: string;
  activeBlockCount: number;
  activeBusCount: number;
}

export interface BuildStackPipelineParams {
  dataset: AtlasDataset;
  stackProfile: ResolvedStackProfile | null;
  stackDisplayMode: StackDisplayMode;
  expandedStageIds: string[];
  activePlanes: Set<PlaneId>;
  activeEntityIds?: string[];
  activeLinkIds?: string[];
  focusEntityId?: string | null;
  mutatedEntityIds?: string[];
  stackPreviewImpact?: {
    addsEntityIds: Set<string>;
    bypassesEntityIds: Set<string>;
  } | null;
  theme?: 'light' | 'dark';
}

const COLLAPSED_VISIBLE_LIMIT = 2;
const COLLAPSED_SIDEBAND_VISIBLE_LIMIT = 2;
const SUBTITLE_MAX_CHARS = 56;
const SUBTITLE_MAX_WORDS = 9;
const CONNECTION_LABEL_MAX_CHARS = 26;

const ABBREVIATION_END_RE =
  /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|rev|sec|fig|app|ch|no|vol|min|max|approx|std|ref)$/i;

const BOILERPLATE_PREFIX_RE =
  /^(?:(?:this\s+(?:block|module|unit|layer|stage|component|entity|subsystem|engine)\s+)?(?:represents|provides|handles|serves\s+as|acts\s+as)\s+(?:the\s+|a\s+|an\s+)?|(?:top-level|complete\s+internal|standardized)\s+)/i;

const PASSIVE_CLAUSE_SPLIT_RE =
  /\s+(?:structured|mapped|created|read|tracked|carried|composed|attached|connected|mounted|exposed|protected|partitioned|enumerated|executed|bound|indexed|backed|bypassed|powered|driven|paired|aligned|assigned|realized|organized)\s+(?:into|to|via|by|in|of|on|with|for)\b/;

const PARTICIPIAL_CLAUSE_SPLIT_RE =
  /\s+(?:containing|spanning|granting|providing|supporting|exposing|including|integrating|handling|connecting|managing|enabling|using|processing|executing|running|enforcing|reporting|signaling|carrying|governing|sharing|carving|covering|queuing|talking|hosting|delivering|isolating|tracking|extending|partitioning|mapping|linking|launching|issuing|sensing|bypassing|reducing|translating|scheduling|allocating|monitoring|submitting|orchestrating|filtering|verifying|protecting)\b/;

const SUBORDINATE_CLAUSE_SPLIT_RE =
  /\s+(?:that|which|where|while|when|without|even\s+when|inside|atop|against|toward|towards|alongside|directly\s+to)\b/;

const PREPOSITIONAL_CLAUSE_SPLIT_RE =
  /\s+(?:via|across|over|from|per|into|with|for|as|to|of)\b/;

const COORDINATED_VERB_SPLIT_RE =
  /\s+and\s+(?:performs|reports|triggers|dispatches|enforces|enables|caches|schedules|writes|services|manages|tracks|controls|provides|handles|validates|isolates|supports)\b/;

export const DANGLING_SUBTITLE_END_WORDS = new Set([
  // Prompt-specified dangling participles & verbs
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
  // Additional general English transitive participles & verbs
  'allocating',
  'bypassing',
  'carrying',
  'carving',
  'covering',
  'delivering',
  'driving',
  'enforcing',
  'executing',
  'extending',
  'filtering',
  'governing',
  'hosting',
  'implementing',
  'isolating',
  'issuing',
  'launching',
  'linking',
  'mapping',
  'monitoring',
  'orchestrating',
  'parsing',
  'partitioning',
  'performs',
  'processing',
  'protecting',
  'queuing',
  'reducing',
  'reporting',
  'routing',
  'running',
  'scheduling',
  'sensing',
  'sharing',
  'signaling',
  'storing',
  'submitting',
  'talking',
  'tracking',
  'translating',
  'verifying',
  // General English passive / past participles
  'aligned',
  'assigned',
  'attached',
  'backed',
  'bound',
  'carried',
  'composed',
  'connected',
  'created',
  'driven',
  'enumerated',
  'executed',
  'exposed',
  'indexed',
  'mapped',
  'mounted',
  'paired',
  'partitioned',
  'powered',
  'protected',
  'read',
  'realized',
  'structured',
  'tracked',
  // Prepositions, articles, conjunctions, relatives, pronouns, quantifiers
  'a',
  'across',
  'against',
  'all',
  'alongside',
  'an',
  'and',
  'as',
  'at',
  'atop',
  'between',
  'by',
  'each',
  'every',
  'for',
  'from',
  'in',
  'inside',
  'into',
  'its',
  'of',
  'on',
  'or',
  'over',
  'own',
  'per',
  'that',
  'the',
  'their',
  'through',
  'to',
  'toward',
  'towards',
  'under',
  'via',
  'when',
  'where',
  'which',
  'while',
  'with',
  'without',
  // Trailing dangling modifiers that require a following noun
  'diagnostic',
  'direct',
  'directly',
  'dual',
  'four',
  'general',
  'hard',
  'independent',
  'local',
  'multi-level',
  'multi-phase',
  'physical',
  'primary',
  'radix',
  'redundant',
  'secondary',
  'shared',
  'single',
  'strict',
  'three',
  'two',
  'user-space',
  'vertical',
  // Punctuation / connectors
  '&',
  '/',
  '-',
  '->',
  '–',
  '—',
]);

const DANGLING_CONN_END_WORDS = new Set([
  'a',
  'across',
  'an',
  'and',
  'as',
  'at',
  'between',
  'by',
  'for',
  'from',
  'in',
  'into',
  'of',
  'on',
  'or',
  'over',
  'per',
  'the',
  'through',
  'to',
  'under',
  'via',
  'with',
  'without',
  '&',
  '/',
  '·',
  '-',
  '->',
  '–',
  '—',
]);

/**
 * Splits a summary paragraph into its concise first sentence and optional remainder
 * without breaking inside parentheses or on decimals/abbreviations (e.g. `6.0`, `v2.8`, `e.g.`).
 */
export function extractEntityRoleSentence(summary: string): {
  firstSentence: string;
  remainder: string | null;
} {
  const clean = summary.replace(/\s+/g, ' ').trim();
  if (!clean) {
    return { firstSentence: '', remainder: null };
  }

  let parenDepth = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === '(' || ch === '[') {
      parenDepth += 1;
      continue;
    }
    if (ch === ')' || ch === ']') {
      parenDepth = Math.max(0, parenDepth - 1);
      continue;
    }
    if (parenDepth > 0) continue;

    if (ch === '.' || ch === '!' || ch === '?') {
      const rest = clean.slice(i + 1);
      if (!/^\s+[A-Z0-9(“"']/.test(rest)) {
        continue;
      }
      if (ch === '.') {
        const before = clean.slice(0, i);
        if (ABBREVIATION_END_RE.test(before)) {
          continue;
        }
      }
      const firstSentence = clean.slice(0, i + 1).trim();
      const remainder = rest.trim();
      return {
        firstSentence,
        remainder: remainder.length > 0 ? remainder : null,
      };
    }
  }

  return { firstSentence: clean, remainder: null };
}

function capitalizePhrase(text: string): string {
  if (!text) return '';
  const firstToken = text.split(/\s+/)[0] ?? '';
  // Preserve intentional mixed/lowercase technical identifiers like `io_uring`, `vGPU`, `nvme.ko`
  if (/[A-Z]/.test(firstToken.slice(1)) || /[_.]/.test(firstToken)) {
    return text;
  }
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const DANGLING_MEASUREMENT_ADJECTIVE_RE = /^\d+-?(?:bit|byte|ch|hi|way|core)$/i;

function isDanglingSubtitleToken(token: string): boolean {
  const normalized = token.replace(/[,;:–—-]+$/, '').toLowerCase();
  if (!normalized) return true;
  if (DANGLING_SUBTITLE_END_WORDS.has(normalized)) return true;
  if (DANGLING_MEASUREMENT_ADJECTIVE_RE.test(normalized)) return true;
  return false;
}

function trimDanglingWords(words: string[]): string[] {
  const out = [...words];
  while (out.length > 1) {
    if (isDanglingSubtitleToken(out[out.length - 1])) {
      out.pop();
    } else {
      break;
    }
  }
  if (out.length > 0) {
    out[out.length - 1] = out[out.length - 1].replace(/[,;:–—-]+$/, '');
  }
  return out.filter(Boolean);
}

function fitWordsWithinBudget(
  raw: string,
  maxChars = SUBTITLE_MAX_CHARS,
  maxWords = SUBTITLE_MAX_WORDS,
): string {
  const cleaned = raw
    .replace(/\.{3,}|…/g, '')
    .replace(/\s+([,;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,:;–—-]+|[\s.,:;–—-]+$/g, '')
    .trim();
  if (!cleaned) return '';

  const tokens = cleaned.split(' ').filter(Boolean);
  const picked: string[] = [];

  for (const tok of tokens) {
    if (picked.length >= maxWords) break;
    const candidate = picked.length === 0 ? tok : `${picked.join(' ')} ${tok}`;
    if (candidate.length <= maxChars) {
      picked.push(tok);
    } else {
      break;
    }
  }

  // If the very first token exceeded maxChars, split cleanly at `/` or `·` boundary
  if (picked.length === 0 && tokens.length > 0) {
    const firstParts = tokens[0].split(/[\/·]/).filter(Boolean);
    let built = '';
    for (const part of firstParts) {
      const next = built ? `${built}/${part}` : part;
      if (next.length <= maxChars) {
        built = next;
      } else {
        break;
      }
    }
    return built || tokens[0];
  }

  const trimmed = trimDanglingWords(picked);
  return trimmed.join(' ').replace(/[\s.,:;–—-]+$/g, '').trim();
}

function splitBeforeFirstMatch(text: string, re: RegExp): string {
  const match = re.exec(text);
  if (!match || match.index <= 0) return '';
  return text.slice(0, match.index).replace(/[\s,:;–—-]+$/g, '').trim();
}

function endsWithDanglingSubtitleWord(phrase: string): boolean {
  const tokens = phrase.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  return isDanglingSubtitleToken(tokens[tokens.length - 1]);
}

/**
 * Derives a crisp, complete plain-English role phrase (<= 56 chars, zero ellipsis,
 * never truncated mid-word, never ending on a dangling preposition/participle)
 * dynamically from `entity.summary` with clean fallback.
 */
export function derivePlainSubtitle(entity: Entity): string {
  const { firstSentence } = extractEntityRoleSentence(entity.summary);

  let working = firstSentence
    .replace(/\.{3,}|…/g, '')
    // Strip parenthetical technical expansions to surface the plain-English role
    .replace(/\s*\([^)]*\)/g, ' ')
    .replace(/\s*\[[^\]]*\]/g, ' ')
    .replace(/\s*<[^>]*>/g, ' ')
    .replace(/\s+([,;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/[\s.,:;–—-]+$/g, '')
    .trim();

  // Strip overly verbose boilerplate lead-ins when meaningful text remains
  const stripped = working.replace(BOILERPLATE_PREFIX_RE, '').trim();
  if (stripped.split(/\s+/).length >= 2 && stripped.length >= 10) {
    working = stripped;
  }

  const workingWords = working.split(/\s+/).filter(Boolean);
  const fitsWhole =
    working.length <= SUBTITLE_MAX_CHARS &&
    workingWords.length <= SUBTITLE_MAX_WORDS &&
    !endsWithDanglingSubtitleWord(working);

  if (!fitsWhole) {
    // Prefer the main clause before colon/semicolon/em-dash when it conveys the complete role
    const majorClause = working.split(/\s*(?:[:;]|—|\s-\s)\s*/)[0]?.trim() ?? '';
    const majorWords = majorClause.split(/\s+/).filter(Boolean);
    if (
      majorClause.length >= 12 &&
      majorWords.length >= 2 &&
      majorWords.length <= SUBTITLE_MAX_WORDS &&
      majorClause.length <= SUBTITLE_MAX_CHARS &&
      !endsWithDanglingSubtitleWord(majorClause)
    ) {
      working = majorClause;
    } else {
      // Collect natural grammatical clause boundaries (preferring complete subject+object or full noun phrase)
      const commaParts = working.split(/,\s+/).filter(Boolean);
      const firstTwoComma =
        commaParts.length >= 2 ? `${commaParts[0]}, ${commaParts[1]}`.trim() : '';
      const rawCandidates = [
        majorClause,
        splitBeforeFirstMatch(working, COORDINATED_VERB_SPLIT_RE),
        firstTwoComma,
        commaParts[0]?.trim() ?? '',
        splitBeforeFirstMatch(working, PASSIVE_CLAUSE_SPLIT_RE),
        splitBeforeFirstMatch(working, PARTICIPIAL_CLAUSE_SPLIT_RE),
        splitBeforeFirstMatch(working, SUBORDINATE_CLAUSE_SPLIT_RE),
        splitBeforeFirstMatch(working, PREPOSITIONAL_CLAUSE_SPLIT_RE),
      ];

      // Also apply participle/passive split to majorClause when majorClause itself was slightly over budget
      if (majorClause && majorClause !== working) {
        rawCandidates.push(
          splitBeforeFirstMatch(majorClause, PASSIVE_CLAUSE_SPLIT_RE),
          splitBeforeFirstMatch(majorClause, PARTICIPIAL_CLAUSE_SPLIT_RE),
          splitBeforeFirstMatch(majorClause, PREPOSITIONAL_CLAUSE_SPLIT_RE),
        );
      }

      const validCandidates: string[] = [];
      for (const rawCand of rawCandidates) {
        if (!rawCand) continue;
        const cand = trimDanglingWords(rawCand.split(/\s+/).filter(Boolean))
          .join(' ')
          .replace(/[\s.,:;–—-]+$/g, '')
          .trim();
        const wordCount = cand.split(/\s+/).filter(Boolean).length;
        if (
          cand.length >= 12 &&
          cand.length <= SUBTITLE_MAX_CHARS &&
          wordCount >= 2 &&
          wordCount <= SUBTITLE_MAX_WORDS &&
          !endsWithDanglingSubtitleWord(cand)
        ) {
          validCandidates.push(cand);
        }
      }

      if (validCandidates.length > 0) {
        // Choose the richest complete clause within budget, preferring clauses without mid-list trailing commas
        validCandidates.sort((a, b) => {
          const aHasComma = a.includes(',') ? 1 : 0;
          const bHasComma = b.includes(',') ? 1 : 0;
          if (aHasComma !== bHasComma && Math.abs(a.length - b.length) <= 14) {
            return aHasComma - bHasComma;
          }
          return b.length - a.length;
        });
        working = validCandidates[0];
      }
    }
  }

  let phrase = fitWordsWithinBudget(working, SUBTITLE_MAX_CHARS, SUBTITLE_MAX_WORDS);

  if (!phrase) {
    const categoryFallback = entity.category
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    phrase = fitWordsWithinBudget(
      categoryFallback || entity.shortLabel || entity.name,
      SUBTITLE_MAX_CHARS,
      SUBTITLE_MAX_WORDS,
    );
  }

  return capitalizePhrase(phrase);
}

function classifyRootLane(
  root: Entity,
  activeDescendants: Entity[],
): 'main' | 'sideband' {
  if (root.layerKind === 'compliance-plane') {
    return 'sideband';
  }

  const hasInBandOnRoot = root.planeTags.includes('in-band-data');
  const hasSidebandPlane =
    root.planeTags.includes('oob-management') ||
    root.planeTags.includes('security-crypto');

  if (hasSidebandPlane && !hasInBandOnRoot) {
    if (activeDescendants.length === 0) {
      return 'sideband';
    }
    const inBandDescCount = activeDescendants.filter((e) =>
      e.planeTags.includes('in-band-data'),
    ).length;
    if (inBandDescCount <= activeDescendants.length * 0.5) {
      return 'sideband';
    }
  }

  return 'main';
}

function shouldPromoteMultiTierRoot(
  root: Entity,
  idx: AtlasGraphIndex,
): Entity[] | null {
  const directChildren = idx.childrenByParent.get(root.id) ?? [];
  const containerChildren = directChildren.filter(
    (child) => (idx.childrenByParent.get(child.id)?.length ?? 0) > 0,
  );
  if (containerChildren.length < 3) {
    return null;
  }

  const distinctLayerKinds = new Set<string>();
  const distinctElevations = new Set<number>();
  for (const child of containerChildren) {
    if (child.layerKind) distinctLayerKinds.add(child.layerKind);
    if (child.elevationTier !== undefined) distinctElevations.add(child.elevationTier);
  }

  if (distinctLayerKinds.size < 2 && distinctElevations.size < 2) {
    return null;
  }

  return [...containerChildren].sort((a, b) => {
    const elevDiff = (b.elevationTier ?? 0) - (a.elevationTier ?? 0);
    if (elevDiff !== 0) return elevDiff;
    const tierDiff = (a.layoutTier ?? 99) - (b.layoutTier ?? 99);
    if (tierDiff !== 0) return tierDiff;
    const bandDiff = resolveStackBandKind(a).rank - resolveStackBandKind(b).rank;
    if (bandDiff !== 0) return bandDiff;
    return a.name.localeCompare(b.name);
  });
}

function defaultTierForLayerKind(kind: ArchitecturalLayerKind | undefined): number {
  switch (kind) {
    case 'software-plane':
      return 0;
    case 'physical-interconnect':
      return 1;
    case 'protocol-plane':
      return 2;
    case 'logical-plane':
      return 3;
    case 'physical-chassis':
      return 3;
    case 'compliance-plane':
      return 4;
    default:
      return 2;
  }
}

function layerKindOrderPriority(
  kind: ArchitecturalLayerKind | undefined,
  rootTier: number,
): number {
  switch (kind) {
    case 'software-plane':
      return 10;
    case 'physical-chassis':
      return rootTier <= 1 ? 20 : 60;
    case 'physical-interconnect':
      return 30;
    case 'protocol-plane':
      return 40;
    case 'logical-plane':
      return 50;
    case 'compliance-plane':
      return 70;
    default:
      return 35;
  }
}

function resolveStageLayerBadge(
  stageEntity: Entity,
  rootEntity: Entity,
  lane: 'main' | 'sideband',
): string {
  if (lane === 'sideband' || stageEntity.layerKind === 'compliance-plane') {
    return 'SIDEBAND / SPEC';
  }
  const effectiveKind = stageEntity.layerKind ?? rootEntity.layerKind;
  if (effectiveKind === 'physical-interconnect') return 'INTERCONNECT';
  if (effectiveKind === 'protocol-plane') return 'PROTOCOL';
  if (effectiveKind === 'logical-plane') return 'LOGICAL MODEL';

  const band = resolveStackBandKind(stageEntity);
  if (band.kind === 'application') return 'APPLICATION';
  if (band.kind === 'userspace') return 'USER SPACE';
  if (band.kind === 'virtualization') return 'VIRTUALIZATION';
  if (band.kind === 'kernel') return 'OS KERNEL';

  const rootTier = rootEntity.layoutTier ?? defaultTierForLayerKind(effectiveKind);
  return rootTier <= 1 ? 'HOST SILICON' : 'DEVICE SILICON';
}

interface RawStageDescriptor {
  id: string;
  rootEntityId: string;
  entity: Entity;
  rootEntity: Entity;
  lane: 'main' | 'sideband';
  isBypassed: boolean;
  rootTier: number;
  kindPriority: number;
  subRank: number;
  hasExplicitMetadata: boolean;
  /** Entity IDs owned by this stage (self + strict descendants). */
  ownedEntityIds: Set<string>;
}

function compareStageArch(a: RawStageDescriptor, b: RawStageDescriptor): number {
  if (a.rootTier !== b.rootTier) {
    return a.rootTier - b.rootTier;
  }
  if (a.rootEntityId === b.rootEntityId && a.subRank !== b.subRank) {
    return a.subRank - b.subRank;
  }
  if (a.kindPriority !== b.kindPriority) {
    return a.kindPriority - b.kindPriority;
  }
  return a.entity.name.localeCompare(b.entity.name);
}

function canReachInDag(
  adj: Map<string, Set<string>>,
  startId: string,
  targetId: string,
): boolean {
  if (startId === targetId) return true;
  const visited = new Set<string>([startId]);
  const queue: string[] = [startId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nxt of adj.get(cur) ?? []) {
      if (nxt === targetId) return true;
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  return false;
}

function orderMainStagesLeftToRight(
  stages: RawStageDescriptor[],
  buses: BusLink[],
  stageIdByEntityId: Map<string, string>,
): RawStageDescriptor[] {
  if (stages.length <= 1) return [...stages];

  const stageById = new Map(stages.map((s) => [s.id, s]));
  const directedWeights = new Map<string, number>();

  for (const bus of buses) {
    if (bus.plane !== 'in-band-data' && bus.plane !== 'control-admin') {
      continue;
    }
    const fromStageId = stageIdByEntityId.get(bus.fromEntityId);
    const toStageId = stageIdByEntityId.get(bus.toEntityId);
    if (!fromStageId || !toStageId || fromStageId === toStageId) continue;
    if (!stageById.has(fromStageId) || !stageById.has(toStageId)) continue;

    const weight = bus.plane === 'in-band-data' ? 2 : 1;
    const key = `${fromStageId}->${toStageId}`;
    directedWeights.set(key, (directedWeights.get(key) ?? 0) + weight);
  }

  // Deduplicate unordered pairs to net directed flow edges
  const pairCandidates: Array<{
    fromId: string;
    toId: string;
    netWeight: number;
    archAligned: boolean;
  }> = [];
  const seenPairs = new Set<string>();

  for (const [key, fwdWeight] of directedWeights.entries()) {
    const [u, v] = key.split('->');
    const pairKey = u < v ? `${u}|${v}` : `${v}|${u}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);

    const revWeight = directedWeights.get(`${v}->${u}`) ?? 0;
    let fromId = u;
    let toId = v;
    let netWeight = fwdWeight - revWeight;
    if (netWeight < 0) {
      fromId = v;
      toId = u;
      netWeight = -netWeight;
    } else if (netWeight === 0) {
      const stageU = stageById.get(u)!;
      const stageV = stageById.get(v)!;
      if (compareStageArch(stageU, stageV) > 0) {
        fromId = v;
        toId = u;
      }
    }

    const fromStage = stageById.get(fromId)!;
    const toStage = stageById.get(toId)!;
    const archDiff = compareStageArch(fromStage, toStage);

    // When both stages declare explicit architectural tier/layer metadata and an edge
    // flows strictly right-to-left (e.g. interrupt/completion return path), do not invert.
    if (fromStage.hasExplicitMetadata && toStage.hasExplicitMetadata && archDiff > 0) {
      continue;
    }

    pairCandidates.push({
      fromId,
      toId,
      netWeight,
      archAligned: archDiff <= 0,
    });
  }

  pairCandidates.sort((a, b) => {
    if (a.archAligned !== b.archAligned) return a.archAligned ? -1 : 1;
    return b.netWeight - a.netWeight;
  });

  const adj = new Map<string, Set<string>>();
  const inDeg = new Map<string, number>();
  for (const stage of stages) {
    adj.set(stage.id, new Set<string>());
    inDeg.set(stage.id, 0);
  }

  // Keep consecutive promoted tiers of the same multi-tier root in strict descending elevation order
  const promotedByRoot = new Map<string, RawStageDescriptor[]>();
  for (const stage of stages) {
    if (stage.id !== stage.rootEntityId) {
      const list = promotedByRoot.get(stage.rootEntityId) ?? [];
      list.push(stage);
      promotedByRoot.set(stage.rootEntityId, list);
    }
  }
  for (const group of promotedByRoot.values()) {
    group.sort(compareStageArch);
    for (let i = 0; i < group.length - 1; i += 1) {
      const a = group[i].id;
      const b = group[i + 1].id;
      if (!adj.get(a)!.has(b) && !canReachInDag(adj, b, a)) {
        adj.get(a)!.add(b);
        inDeg.set(b, (inDeg.get(b) ?? 0) + 1);
      }
    }
  }

  for (const edge of pairCandidates) {
    if (adj.get(edge.fromId)!.has(edge.toId)) continue;
    if (canReachInDag(adj, edge.toId, edge.fromId)) continue;
    adj.get(edge.fromId)!.add(edge.toId);
    inDeg.set(edge.toId, (inDeg.get(edge.toId) ?? 0) + 1);
  }

  // Priority-queue Kahn's topological sort using architectural comparator as deterministic tie-breaker
  const remaining = new Set<string>(stages.map((s) => s.id));
  const ordered: RawStageDescriptor[] = [];

  while (remaining.size > 0) {
    const ready: RawStageDescriptor[] = [];
    for (const id of remaining) {
      if ((inDeg.get(id) ?? 0) === 0) {
        ready.push(stageById.get(id)!);
      }
    }

    ready.sort(compareStageArch);
    const next =
      ready[0] ??
      Array.from(remaining)
        .map((id) => stageById.get(id)!)
        .sort(compareStageArch)[0];

    remaining.delete(next.id);
    ordered.push(next);

    for (const neighborId of adj.get(next.id) ?? []) {
      if (remaining.has(neighborId)) {
        inDeg.set(neighborId, Math.max(0, (inDeg.get(neighborId) ?? 1) - 1));
      }
    }
  }

  return ordered;
}

function fitConnectionLabelWholeWords(
  raw: string,
  maxChars = CONNECTION_LABEL_MAX_CHARS,
): string {
  const cleaned = raw
    .replace(/\.{3,}|…/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s·/,-]+|[\s·/,-]+$/g, '')
    .trim();
  if (!cleaned) return '';

  const trimTrailingConnTokens = (tokens: string[]): string[] => {
    const out = [...tokens];
    while (out.length > 1) {
      const last = out[out.length - 1].replace(/[,;:·/-]+$/, '').toLowerCase();
      if (!last || DANGLING_CONN_END_WORDS.has(last)) {
        out.pop();
      } else {
        break;
      }
    }
    if (out.length > 0) {
      out[out.length - 1] = out[out.length - 1].replace(/[,;:·/]+$/, '');
    }
    return out.filter(Boolean);
  };

  if (cleaned.length <= maxChars) {
    return trimTrailingConnTokens(cleaned.split(' ').filter(Boolean)).join(' ');
  }

  const tokens = cleaned.split(' ').filter(Boolean);
  const picked: string[] = [];

  for (const tok of tokens) {
    const candidate = picked.length === 0 ? tok : `${picked.join(' ')} ${tok}`;
    if (candidate.length <= maxChars) {
      picked.push(tok);
    } else if (picked.length > 0 && /[\/·]/.test(tok)) {
      // Allow clean split on `/` or `·` boundary inside a compound token without cutting any word
      const sep = tok.includes('·') ? '·' : '/';
      const parts = tok.split(sep).filter(Boolean);
      let partial = '';
      for (const part of parts) {
        const nextTok = partial ? `${partial}${sep}${part}` : part;
        const cand = `${picked.join(' ')} ${nextTok}`;
        if (cand.length <= maxChars) {
          partial = nextTok;
        } else {
          break;
        }
      }
      if (partial) {
        picked.push(partial);
      }
      break;
    } else {
      break;
    }
  }

  // If the first token alone exceeded maxChars, split strictly on `/` or `·` boundaries (never mid-word)
  if (picked.length === 0 && tokens.length > 0) {
    const first = tokens[0];
    if (/[\/·]/.test(first)) {
      const sep = first.includes('·') ? '·' : '/';
      const parts = first.split(sep).filter(Boolean);
      let built = '';
      for (const part of parts) {
        const next = built ? `${built}${sep}${part}` : part;
        if (next.length <= maxChars) {
          built = next;
        } else {
          break;
        }
      }
      if (built) return built;
    }
    return first;
  }

  return trimTrailingConnTokens(picked).join(' ').trim();
}

/**
 * Formats a concise, whole-word connection pill label (never clipped mid-word,
 * trimmed strictly at whole-word / `/` / `·` boundaries up to ~26 chars without
 * trailing dangling prepositions or cut tokens).
 */
export function formatPipelineConnectionLabel(bus: BusLink, count: number): string {
  // Pass a generous maxLen so formatCompactCadTracePill performs engineering shorthand
  // compaction without invoking mid-word character truncation.
  const compacted = formatCompactCadTracePill(bus, 160)
    .replace(/\.{3,}|…/g, '')
    .replace(/(^|\s)-([A-Za-z])/g, '$1$2')
    .replace(/\s+/g, ' ')
    .replace(/^[\s·/-]+|[\s·/-]+$/g, '')
    .trim();

  const rawSource =
    compacted ||
    (bus.interconnectType ?? bus.label)
      .replace(/\.{3,}|…/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const cleanBase =
    fitConnectionLabelWholeWords(rawSource, CONNECTION_LABEL_MAX_CHARS) ||
    rawSource.split(/\s+/)[0] ||
    bus.id;

  if (count <= 1) {
    return cleanBase;
  }
  return `${cleanBase} ×${count}`;
}

/**
 * Resolves the owning pipeline stage ID (either a root entity or a promoted tier container)
 * for any entity ID in `entities`, using the exact same domain-agnostic promotion rule as
 * `buildStackPipelineGraph`. Useful for auto-expanding the containing stage on search.
 */
export function resolvePipelineStageIdForEntity(
  entities: Entity[],
  entityId: string,
): string | null {
  const idx = buildAtlasGraphIndex({ entities, buses: [] });
  if (!idx.entityById.has(entityId)) return null;

  const ancestors = idx.ancestorIdsByEntity.get(entityId) ?? [];
  if (ancestors.length === 0) return null;

  const rootId = ancestors[0];
  const rootEntity = idx.entityById.get(rootId);
  if (!rootEntity) return null;

  const rootDescendants = Array.from(idx.descendantIdsByEntity.get(rootId) ?? [])
    .map((id) => idx.entityById.get(id))
    .filter((e): e is Entity => Boolean(e));
  const lane = classifyRootLane(rootEntity, rootDescendants);

  if (lane === 'main') {
    const promoted = shouldPromoteMultiTierRoot(rootEntity, idx);
    if (promoted && ancestors.length >= 2) {
      const promotedIds = new Set(promoted.map((e) => e.id));
      if (promotedIds.has(ancestors[1])) {
        return ancestors[1];
      }
    }
  }

  return rootId;
}

/**
 * Derives a 100% domain-agnostic, left-to-right 2D Stack Pipeline graph from the active
 * `AtlasDataset` and `ResolvedStackProfile`.
 */
export function buildStackPipelineGraph(
  params: BuildStackPipelineParams,
): PipelineGraph {
  const {
    dataset,
    stackProfile,
    stackDisplayMode,
    expandedStageIds,
    activePlanes,
    activeEntityIds = [],
    activeLinkIds = [],
    focusEntityId = null,
    mutatedEntityIds = [],
    stackPreviewImpact = null,
    theme = 'light',
  } = params;

  const idx = buildAtlasGraphIndex(dataset);
  const expandedSet = new Set<string>(expandedStageIds);
  const flowActiveEntitySet = new Set<string>(activeEntityIds);
  const flowActiveLinkSet = new Set<string>(activeLinkIds);
  const mutatedSet = new Set<string>(mutatedEntityIds);
  const previewAddSet = stackPreviewImpact?.addsEntityIds ?? new Set<string>();
  const previewBypassSet = stackPreviewImpact?.bypassesEntityIds ?? new Set<string>();

  const hideBypassed = stackProfile !== null && stackDisplayMode === 'hide-bypassed';
  const isBypassedEntity = (id: string): boolean =>
    stackProfile !== null && stackProfile.bypassedEntityIds.has(id);
  const isBypassedBus = (id: string): boolean =>
    stackProfile !== null && stackProfile.bypassedBusIds.has(id);

  // Entities directly activated by decided stack options + layer attribution for stage badges
  const directlyActivatedIds = new Set<string>();
  const layerTagsByEntityId = new Map<string, string[]>();
  if (stackProfile) {
    for (const { option } of stackProfile.selectedOptions) {
      for (const eid of option.activatesEntityIds) {
        if (!idx.entityById.has(eid)) continue;
        directlyActivatedIds.add(eid);
        const list = layerTagsByEntityId.get(eid) ?? [];
        if (!list.includes(option.shortLabel)) {
          list.push(option.shortLabel);
          layerTagsByEntityId.set(eid, list);
        }
      }
    }
  }

  // Dataset order index for deterministic tie-breaking
  const datasetOrderById = new Map<string, number>();
  dataset.entities.forEach((e, i) => datasetOrderById.set(e.id, i));

  // Visibility helper: in hide-bypassed mode, exclude bypassed entities unless previewed as added
  const isEntityIncluded = (id: string): boolean => {
    if (!hideBypassed) return true;
    if (!isBypassedEntity(id)) return true;
    return previewAddSet.has(id);
  };

  // Subtree activity helper: true when entity itself OR any descendant is included
  const hasAnyIncludedInSubtree = (entityId: string): boolean => {
    if (isEntityIncluded(entityId)) return true;
    for (const descId of idx.descendantIdsByEntity.get(entityId) ?? []) {
      if (isEntityIncluded(descId)) return true;
    }
    return false;
  };

  // Step 1: Derive raw main & sideband stages from root entities (parentId === null)
  const roots = idx.childrenByParent.get(null) ?? [];
  const rawMainStages: RawStageDescriptor[] = [];
  const rawSidebandStages: RawStageDescriptor[] = [];

  for (const root of roots) {
    if (hideBypassed && !hasAnyIncludedInSubtree(root.id)) {
      continue;
    }

    const activeDescEntities: Entity[] = [];
    for (const descId of idx.descendantIdsByEntity.get(root.id) ?? []) {
      if (!isBypassedEntity(descId)) {
        const ent = idx.entityById.get(descId);
        if (ent) activeDescEntities.push(ent);
      }
    }

    const lane = classifyRootLane(root, activeDescEntities);

    if (lane === 'main') {
      const promotedContainers = shouldPromoteMultiTierRoot(root, idx);
      if (promotedContainers) {
        for (const tierChild of promotedContainers) {
          if (hideBypassed && !hasAnyIncludedInSubtree(tierChild.id)) {
            continue;
          }
          const owned = new Set<string>([tierChild.id]);
          for (const d of idx.descendantIdsByEntity.get(tierChild.id) ?? []) {
            owned.add(d);
          }
          const rootTier =
            root.layoutTier ?? defaultTierForLayerKind(tierChild.layerKind ?? root.layerKind);
          const effectiveKind = tierChild.layerKind ?? root.layerKind;
          const allOwnedBypassed = Array.from(owned).every((id) => isBypassedEntity(id));
          rawMainStages.push({
            id: tierChild.id,
            rootEntityId: root.id,
            entity: tierChild,
            rootEntity: root,
            lane: 'main',
            isBypassed: allOwnedBypassed,
            rootTier,
            kindPriority: layerKindOrderPriority(effectiveKind, rootTier),
            subRank:
              -(tierChild.elevationTier ?? 0) * 1000 +
              (tierChild.layoutTier ?? 99) * 10 +
              resolveStackBandKind(tierChild).rank,
            hasExplicitMetadata:
              root.layoutTier !== undefined ||
              tierChild.layoutTier !== undefined ||
              tierChild.layerKind !== undefined ||
              tierChild.elevationTier !== undefined,
            ownedEntityIds: owned,
          });
        }
        continue;
      }
    }

    const owned = new Set<string>([root.id]);
    for (const d of idx.descendantIdsByEntity.get(root.id) ?? []) {
      owned.add(d);
    }
    const rootTier = root.layoutTier ?? defaultTierForLayerKind(root.layerKind);
    const allOwnedBypassed = Array.from(owned).every((id) => isBypassedEntity(id));
    const desc: RawStageDescriptor = {
      id: root.id,
      rootEntityId: root.id,
      entity: root,
      rootEntity: root,
      lane,
      isBypassed: allOwnedBypassed,
      rootTier,
      kindPriority: layerKindOrderPriority(root.layerKind, rootTier),
      subRank: 0,
      hasExplicitMetadata:
        root.layoutTier !== undefined ||
        root.layerKind !== undefined ||
        root.elevationTier !== undefined,
      ownedEntityIds: owned,
    };

    if (lane === 'sideband') {
      rawSidebandStages.push(desc);
    } else {
      rawMainStages.push(desc);
    }
  }

  // Step 1b: Detect physical 3D NAND array strictly from schema hierarchy and lift
  // its media subtree (package..page) into a dedicated right-end cutaway bay so
  // SSD Controller SoC and 3D NAND Flash Array are cleanly separated without duplication.
  const rawDetectedNand = detectPhysicalNandArray(
    dataset.entities,
    dataset.buses,
    stackProfile?.bypassedEntityIds,
  );
  const nandArray: DetectedNandArray | null =
    rawDetectedNand &&
    rawMainStages.some((s) => s.id === rawDetectedNand.hostChassisRootId) &&
    (!hideBypassed ||
      Array.from(rawDetectedNand.mediaEntityIds).some((id) => isEntityIncluded(id)))
      ? rawDetectedNand
      : null;
  const liftedNandMediaIds = nandArray?.mediaEntityIds ?? new Set<string>();

  // Build entityId -> owning stageId lookup
  const stageIdByEntityId = new Map<string, string>();
  for (const stage of [...rawMainStages, ...rawSidebandStages]) {
    for (const eid of stage.ownedEntityIds) {
      stageIdByEntityId.set(eid, stage.id);
    }
  }

  // Filter visible buses for topological ordering and connection building
  const eligibleBuses = dataset.buses.filter((bus) => {
    if (!activePlanes.has(bus.plane)) return false;
    if (hideBypassed && isBypassedBus(bus.id)) return false;
    const fromStage = stageIdByEntityId.get(bus.fromEntityId);
    const toStage = stageIdByEntityId.get(bus.toEntityId);
    return Boolean(fromStage && toStage);
  });

  // Step 2: Order main stages strictly left-to-right (topological + deterministic architectural priority)
  const orderedRawMain = orderMainStagesLeftToRight(
    rawMainStages,
    eligibleBuses,
    stageIdByEntityId,
  );
  const orderedRawSideband = [...rawSidebandStages].sort(compareStageArch);

  // Precompute bus connectivity metrics per entity for node prioritization
  const crossStageEntityIds = new Set<string>();
  const activeBusDegreeByEntity = new Map<string, number>();
  for (const bus of eligibleBuses) {
    const fs = stageIdByEntityId.get(bus.fromEntityId);
    const ts = stageIdByEntityId.get(bus.toEntityId);
    if (!isBypassedBus(bus.id)) {
      activeBusDegreeByEntity.set(
        bus.fromEntityId,
        (activeBusDegreeByEntity.get(bus.fromEntityId) ?? 0) + 1,
      );
      activeBusDegreeByEntity.set(
        bus.toEntityId,
        (activeBusDegreeByEntity.get(bus.toEntityId) ?? 0) + 1,
      );
      if (fs && ts && fs !== ts) {
        crossStageEntityIds.add(bus.fromEntityId);
        crossStageEntityIds.add(bus.toEntityId);
      }
    }
  }

  // Helper to resolve grouping label for an operational node inside a stage
  const resolveGroupLabel = (entity: Entity, stageId: string): string | null => {
    if (entity.id === stageId || entity.parentId === stageId) {
      return null;
    }
    const ancestors = idx.ancestorIdsByEntity.get(entity.id) ?? [];
    const stagePos = ancestors.indexOf(stageId);
    if (stagePos < 0 || stagePos + 1 >= ancestors.length - 1) {
      return null;
    }
    const immediateSubContainer = idx.entityById.get(ancestors[stagePos + 1]);
    if (!immediateSubContainer || immediateSubContainer.id === entity.id) {
      return null;
    }
    return immediateSubContainer.shortLabel || immediateSubContainer.name;
  };

  // Step 3: Build PipelineStage instances with prioritized collapsed nodes and full expanded nodes
  const buildStage = (raw: RawStageDescriptor, order: number): PipelineStage => {
    const isExpanded = expandedSet.has(raw.id);
    const stageDescendants = Array.from(idx.descendantIdsByEntity.get(raw.id) ?? [])
      .filter((id) => isEntityIncluded(id) && !liftedNandMediaIds.has(id))
      .map((id) => idx.entityById.get(id)!)
      .filter(Boolean)
      .sort(
        (a, b) =>
          (datasetOrderById.get(a.id) ?? 0) - (datasetOrderById.get(b.id) ?? 0),
      );

    const includedDescSet = new Set(stageDescendants.map((e) => e.id));

    const operationalEntities: Entity[] = [];
    for (const ent of stageDescendants) {
      const datasetChildren = idx.childrenByParent.get(ent.id) ?? [];
      const visibleChildren = datasetChildren.filter((ch) => includedDescSet.has(ch.id));

      const isLeafAmongVisible = visibleChildren.length === 0;
      const isFlowTouched =
        focusEntityId === ent.id ||
        flowActiveEntitySet.has(ent.id) ||
        mutatedSet.has(ent.id);

      if (isLeafAmongVisible || isFlowTouched) {
        operationalEntities.push(ent);
        continue;
      }

      // Single-child operational wrappers (e.g. an active queue/IOMMU/die with an optional nested child)
      if (datasetChildren.length === 1 || visibleChildren.length === 1) {
        const directBuses = idx.busesByEntity.get(ent.id);
        const hasDirectBuses =
          (directBuses?.incoming.length ?? 0) + (directBuses?.outgoing.length ?? 0) > 0;
        if (
          hasDirectBuses ||
          Boolean(ent.defaultStateVisual) ||
          directlyActivatedIds.has(ent.id)
        ) {
          operationalEntities.push(ent);
        }
      }
    }

    // Fallback when a stage itself is a leaf domain with zero descendants
    if (operationalEntities.length === 0) {
      operationalEntities.push(raw.entity);
    }

    const toNodeItem = (ent: Entity): PipelineNodeItem => {
      const planeInfo = classifyEntityPlane(ent, raw.rootEntity);
      const previewDelta: 'add' | 'bypass' | null = previewAddSet.has(ent.id)
        ? 'add'
        : previewBypassSet.has(ent.id)
          ? 'bypass'
          : null;

      return {
        id: ent.id,
        entity: ent,
        title: ent.name,
        subtitle: derivePlainSubtitle(ent),
        typeBadge: planeInfo.badge,
        primarySpecBadge: getPrimarySpecBadge(ent),
        headlineMetrics: getHeadlineMetrics(ent, 2),
        isDirectlyActivated: directlyActivatedIds.has(ent.id),
        isBypassed: isBypassedEntity(ent.id),
        isMutated: mutatedSet.has(ent.id),
        isFlowActive: flowActiveEntitySet.has(ent.id),
        isFlowFocus: focusEntityId === ent.id,
        groupLabel: resolveGroupLabel(ent, raw.id),
        previewDelta,
      };
    };

    const allItems = operationalEntities.map(toNodeItem);

    // Organize expanded list cleanly: group by groupLabel (in dataset order), active before bypassed
    const groupFirstIndex = new Map<string, number>();
    allItems.forEach((item, index) => {
      const key = item.groupLabel ?? '__direct__';
      if (!groupFirstIndex.has(key)) {
        groupFirstIndex.set(key, index);
      }
    });

    const allActiveNodes = [...allItems].sort((a, b) => {
      const gA = groupFirstIndex.get(a.groupLabel ?? '__direct__') ?? 0;
      const gB = groupFirstIndex.get(b.groupLabel ?? '__direct__') ?? 0;
      if (gA !== gB) return gA - gB;
      if (a.isBypassed !== b.isBypassed) return a.isBypassed ? 1 : -1;
      return (datasetOrderById.get(a.id) ?? 0) - (datasetOrderById.get(b.id) ?? 0);
    });

    const scoreNodePriority = (item: PipelineNodeItem): number => {
      let score = 0;
      if (item.isFlowFocus) score += 1000;
      if (item.isFlowActive) score += 500;
      if (item.isMutated) score += 400;
      if (item.previewDelta !== null) score += 300;
      if (item.isDirectlyActivated) score += 120;
      if (!item.isBypassed) score += 80;
      if (crossStageEntityIds.has(item.id)) score += 45;
      if (item.entity.defaultStateVisual) score += 20;
      score += Math.min(activeBusDegreeByEntity.get(item.id) ?? 0, 10) * 3;
      return score;
    };

    let visibleNodes: PipelineNodeItem[];
    if (isExpanded) {
      visibleNodes = allActiveNodes;
    } else {
      const mandatory: PipelineNodeItem[] = [];
      const optional: PipelineNodeItem[] = [];
      for (const item of allActiveNodes) {
        if (
          item.isFlowFocus ||
          item.isFlowActive ||
          item.isMutated ||
          item.previewDelta !== null
        ) {
          mandatory.push(item);
        } else {
          optional.push(item);
        }
      }

      mandatory.sort(
        (a, b) =>
          scoreNodePriority(b) - scoreNodePriority(a) ||
          (datasetOrderById.get(a.id) ?? 0) - (datasetOrderById.get(b.id) ?? 0),
      );
      optional.sort(
        (a, b) =>
          scoreNodePriority(b) - scoreNodePriority(a) ||
          (datasetOrderById.get(a.id) ?? 0) - (datasetOrderById.get(b.id) ?? 0),
      );

      const collapsedLimit =
        raw.lane === 'sideband'
          ? COLLAPSED_SIDEBAND_VISIBLE_LIMIT
          : COLLAPSED_VISIBLE_LIMIT;
      const remainingSlots = Math.max(0, collapsedLimit - mandatory.length);
      visibleNodes = [...mandatory, ...optional.slice(0, remainingSlots)];
    }

    // Collect deduplicated active layer tags for this stage from selectedOptions
    const activeLayerTags: string[] = [];
    const seenTags = new Set<string>();
    if (stackProfile) {
      for (const { option } of stackProfile.selectedOptions) {
        const touchesStage = option.activatesEntityIds.some(
          (eid) => raw.ownedEntityIds.has(eid) && !isBypassedEntity(eid),
        );
        if (touchesStage && !seenTags.has(option.shortLabel)) {
          seenTags.add(option.shortLabel);
          activeLayerTags.push(option.shortLabel);
        }
      }
    }

    const nonBypassedCount = allActiveNodes.filter((n) => !n.isBypassed).length;
    const totalActiveNodeCount = hideBypassed ? allActiveNodes.length : nonBypassedCount;
    const hiddenActiveNodeCount = Math.max(0, allActiveNodes.length - visibleNodes.length);

    return {
      id: raw.id,
      rootEntityId: raw.rootEntityId,
      entity: raw.entity,
      title: raw.entity.name,
      subtitle: derivePlainSubtitle(raw.entity),
      lane: raw.lane,
      order,
      accentColor: raw.entity.zoneColor || raw.rootEntity.zoneColor || '#2563EB',
      layerBadge: resolveStageLayerBadge(raw.entity, raw.rootEntity, raw.lane),
      specBadges: getZoneSpecBadges(dataset.entities, raw.entity.id, 3),
      headlineMetrics: getHeadlineMetrics(raw.entity, 2),
      isExpanded,
      visibleNodes,
      allActiveNodes,
      totalActiveNodeCount,
      hiddenActiveNodeCount,
      isBypassed: raw.isBypassed,
      activeLayerTags,
    };
  };

  const mainStages = orderedRawMain.map((raw, i) => buildStage(raw, i));
  const sidebandStages = orderedRawSideband.map((raw, i) => buildStage(raw, i));
  const allStages = [...mainStages, ...sidebandStages];
  const stageById = new Map<string, PipelineStage>(allStages.map((s) => [s.id, s]));

  // Map visible node IDs per stage for clean endpoint attachment
  const visibleNodeIdsByStage = new Map<string, Set<string>>();
  for (const stage of allStages) {
    visibleNodeIdsByStage.set(stage.id, new Set(stage.visibleNodes.map((n) => n.id)));
  }

  const resolveVisibleEndpointNodeId = (
    entityId: string,
    stageId: string,
  ): string | null => {
    const visibleIds = visibleNodeIdsByStage.get(stageId);
    if (!visibleIds || visibleIds.size === 0) return null;
    if (visibleIds.has(entityId)) return entityId;

    const ancestors = idx.ancestorIdsByEntity.get(entityId) ?? [];
    for (let i = ancestors.length - 1; i >= 0; i -= 1) {
      const ancId = ancestors[i];
      if (visibleIds.has(ancId)) return ancId;
      if (ancId === stageId) break;
    }
    return null;
  };

  // Step 4: Build deduplicated, aggregated inter-stage connections
  interface ConnectionGroup {
    id: string;
    fromStageId: string;
    toStageId: string;
    wireFamily: string;
    color: string;
    isDashed: boolean;
    buses: BusLink[];
    pinnedFromNodeId: string | null;
    pinnedToNodeId: string | null;
  }

  const connGroups = new Map<string, ConnectionGroup>();
  const uniqueActivePipelineBusIds = new Set<string>();

  for (const bus of eligibleBuses) {
    const fromStageId = stageIdByEntityId.get(bus.fromEntityId);
    const toStageId = stageIdByEntityId.get(bus.toEntityId);
    if (!fromStageId || !toStageId || fromStageId === toStageId) continue;

    const fromStage = stageById.get(fromStageId);
    const toStage = stageById.get(toStageId);
    if (!fromStage || !toStage) continue;

    if (!isBypassedBus(bus.id)) {
      uniqueActivePipelineBusIds.add(bus.id);
    }

    const wireStyle = resolveWireStyleFamily(bus, theme);
    const fromVisible = resolveVisibleEndpointNodeId(bus.fromEntityId, fromStageId);
    const toVisible = resolveVisibleEndpointNodeId(bus.toEntityId, toStageId);

    // When a stage is expanded, separate connections by exact visible node endpoints;
    // when collapsed, keep stage-level aggregation per wire family for visual calm.
    const keyFromNode = fromStage.isExpanded ? (fromVisible ?? '') : '';
    const keyToNode = toStage.isExpanded ? (toVisible ?? '') : '';
    const groupKey = `${fromStageId}::${keyFromNode}->${toStageId}::${keyToNode}::${wireStyle.id}`;

    let group = connGroups.get(groupKey);
    if (!group) {
      group = {
        id: `pipe-conn:${groupKey}`,
        fromStageId,
        toStageId,
        wireFamily: wireStyle.id,
        color: wireStyle.color,
        isDashed: Boolean(wireStyle.dashArray),
        buses: [],
        pinnedFromNodeId: fromStage.isExpanded ? fromVisible : null,
        pinnedToNodeId: toStage.isExpanded ? toVisible : null,
      };
      connGroups.set(groupKey, group);
    }
    group.buses.push(bus);
  }

  const rankBusInGroup = (bus: BusLink, fromStageId: string, toStageId: string): number => {
    let score = 0;
    if (flowActiveLinkSet.has(bus.id)) score += 1000;
    if (!isBypassedBus(bus.id)) score += 200;
    if (resolveVisibleEndpointNodeId(bus.fromEntityId, fromStageId)) score += 30;
    if (resolveVisibleEndpointNodeId(bus.toEntityId, toStageId)) score += 30;
    if (bus.bandwidth) score += 12;
    if (bus.interconnectType) score += 8;
    return score;
  };

  const connections: PipelineConnection[] = Array.from(connGroups.values())
    .map((group) => {
      const sortedBuses = [...group.buses].sort(
        (a, b) =>
          rankBusInGroup(b, group.fromStageId, group.toStageId) -
            rankBusInGroup(a, group.fromStageId, group.toStageId) ||
          a.label.localeCompare(b.label) ||
          a.id.localeCompare(b.id),
      );
      const primaryBus = sortedBuses[0];
      const fromNodeId =
        group.pinnedFromNodeId ??
        resolveVisibleEndpointNodeId(primaryBus.fromEntityId, group.fromStageId);
      const toNodeId =
        group.pinnedToNodeId ??
        resolveVisibleEndpointNodeId(primaryBus.toEntityId, group.toStageId);
      const isFlowActive = sortedBuses.some((b) => flowActiveLinkSet.has(b.id));
      const isBypassed = sortedBuses.every((b) => isBypassedBus(b.id));
      const fromStageObj = stageById.get(group.fromStageId);
      const toStageObj = stageById.get(group.toStageId);
      const fromIsCompliance =
        fromStageObj?.entity.layerKind === 'compliance-plane' ||
        (fromStageObj
          ? idx.entityById.get(fromStageObj.rootEntityId)?.layerKind === 'compliance-plane'
          : false);
      const toIsCompliance =
        toStageObj?.entity.layerKind === 'compliance-plane' ||
        (toStageObj
          ? idx.entityById.get(toStageObj.rootEntityId)?.layerKind === 'compliance-plane'
          : false);
      const hasPhysicalSidebandHardware = sortedBuses.some(
        (b) => b.medium === 'sideband-oob' || b.plane === 'in-band-data',
      );
      const isSpecGovernance =
        (fromIsCompliance || toIsCompliance) && !hasPhysicalSidebandHardware;

      return {
        id: group.id,
        fromStageId: group.fromStageId,
        toStageId: group.toStageId,
        fromNodeId,
        toNodeId,
        primaryBus,
        buses: sortedBuses,
        label: formatPipelineConnectionLabel(primaryBus, sortedBuses.length),
        wireFamily: group.wireFamily,
        color: group.color,
        isDashed: group.isDashed,
        isFlowActive,
        isBypassed,
        isSpecGovernance,
        count: sortedBuses.length,
      };
    })
    .sort((a, b) => {
      const sa = stageById.get(a.fromStageId);
      const sb = stageById.get(b.fromStageId);
      const ta = stageById.get(a.toStageId);
      const tb = stageById.get(b.toStageId);
      if (sa && sb && sa.lane !== sb.lane) return sa.lane === 'main' ? -1 : 1;
      if (sa && sb && sa.order !== sb.order) return sa.order - sb.order;
      if (ta && tb && ta.order !== tb.order) return ta.order - tb.order;
      return a.id.localeCompare(b.id);
    });

  if (
    nandArray?.busFromController &&
    activePlanes.has(nandArray.busFromController.plane) &&
    !isBypassedBus(nandArray.busFromController.id)
  ) {
    uniqueActivePipelineBusIds.add(nandArray.busFromController.id);
  }

  const activeNandBlockCount = nandArray
    ? Array.from(nandArray.mediaEntityIds).filter(
        (id) => isEntityIncluded(id) && !isBypassedEntity(id),
      ).length
    : 0;
  const activeBlockCount =
    allStages.reduce((sum, stage) => sum + stage.totalActiveNodeCount, 0) +
    activeNandBlockCount;
  const activeBusCount = uniqueActivePipelineBusIds.size;

  const stageLabel = mainStages.length === 1 ? 'stage' : 'stages';
  const blockLabel = activeBlockCount === 1 ? 'active block' : 'active blocks';
  const summaryLine =
    stackProfile && stackProfile.decidedCount > 0
      ? `${mainStages.length} ${stageLabel} · ${activeBlockCount} ${blockLabel} · ${stackProfile.decidedCount}/${stackProfile.totalLayers} layers decided`
      : `${mainStages.length} ${stageLabel} · ${activeBlockCount} ${blockLabel}`;

  return {
    mainStages,
    sidebandStages,
    nandArray,
    connections,
    summaryLine,
    activeBlockCount,
    activeBusCount,
  };
}
