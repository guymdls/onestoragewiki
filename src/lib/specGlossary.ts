import type {
  AtlasDataset,
  BitfieldStripVisual,
  GlossaryTerm,
  GlossaryTermKind,
  SpecFieldOrRegister,
  SpecOverlay,
} from '../schema/atlas';

export type GlossaryMatchSource = 'glossary' | 'prefix' | 'registry-field' | 'bitfield';

export interface ResolvedGlossaryEntry {
  id: string;
  term: string;
  kind: GlossaryTermKind;
  fullName: string;
  meaning: string;
  bitsOrValues?: string;
  specName: string;
  sectionRef?: string;
  sourceCitation: string;
  relatedEntityIds: string[];
  source: GlossaryMatchSource;
  /** Set when matched via GlossaryTerm.prefixPattern (e.g. 'PREFIX' for 'PREFIX-99') */
  matchedViaPrefix?: string;
  /** Owning entity ID when harvested from a registry entity, bitfield, or step overlay */
  ownerEntityId?: string;
}

export type SpecTextSegment =
  | { kind: 'text'; text: string }
  | {
      kind: 'term';
      /** Exact slice of input text that matched */
      text: string;
      /** Same as text (canonical matched surface string) */
      matchedText: string;
      entry: ResolvedGlossaryEntry;
    };

export interface SpecGlossaryIndex {
  readonly exactKeyCount: number;
  readonly prefixRuleCount: number;
  lookup(token: string, contextEntityId?: string | null): ResolvedGlossaryEntry | undefined;
}

interface Layer2Candidate {
  entry: ResolvedGlossaryEntry;
  /** True when the token came directly from a field/bitfield name (not a compound/range list) */
  isDirectFieldDefinition: boolean;
}

interface SurfaceBucket {
  /** Curated Layer 1 explicit entries (highest precedence globally) */
  explicitEntries: ResolvedGlossaryEntry[];
  /** Entity-scoped Layer 2 entries keyed by ownerEntityId */
  byEntity: Map<string, Layer2Candidate>;
  /** Best global Layer 2 fallback when no Layer 1 entry exists */
  globalFallback?: Layer2Candidate;
}

interface TrieNode<T> {
  children: Map<string, TrieNode<T>>;
  value?: T;
}

interface EntityHierarchy {
  readonly ancestorsById: Map<string, Set<string>>;
  readonly depthById: Map<string, number>;
  readonly rootById: Map<string, string>;
}

interface InternalSpecGlossaryIndex extends SpecGlossaryIndex {
  readonly exactTrie: TrieNode<SurfaceBucket>;
  readonly ciPhraseTrie: TrieNode<SurfaceBucket>;
  readonly prefixTrie: TrieNode<GlossaryTerm[]>;
  readonly hierarchy: EntityHierarchy;
}

interface ExcludedRange {
  start: number;
  end: number;
  /** 'overlap' blocks any overlapping match (URLs); 'contained' blocks matches wholly inside (hex literals) */
  mode: 'overlap' | 'contained';
}

const URL_REGEX = /\b(?:https?:\/\/|www\.)[^\s)<>"']+/gi;
const PURE_HEX_REGEX = /\b(?:0[xX][0-9A-Fa-f_]+|[0-9][0-9A-Fa-f_]*[hH])\b/g;
const PREFIX_SUFFIX_STICKY = /-(?:[A-Z][A-Z0-9]*-)?\d+/y;

const DOTTED_TOKEN_REGEX = /\b([A-Z][A-Z0-9_]*\.[A-Z][A-Z0-9_]*(?:\.[A-Z][A-Z0-9_]*)?)\b/g;
const DOTTED_CONT_STICKY = /\s*(?:\/|&)\s*([A-Z][A-Z0-9_]{2,})\b(?!\.)/y;
const REQ_ID_TOKEN_REGEX = /\b([A-Z][A-Z0-9]{1,}(?:-[A-Z][A-Z0-9]*)*-\d+)\b/g;
const REQ_RANGE_REGEX =
  /\b([A-Z][A-Z0-9]{1,}(?:-[A-Z][A-Z0-9]*)*)-(\d+)\.\.(?:\1-)?(\d+)\b/g;
const REQ_CONTINUATION_REGEX =
  /\b([A-Z][A-Z0-9]{1,}(?:-[A-Z][A-Z0-9]*)*)-(\d+)((?:\s*(?:,\s*|\/\s*-)\d+)+)\b/g;
const LABEL_HEX_TOKEN_REGEX =
  /\b([A-Z][A-Za-z]{1,9})(?:\s+(Page|ID))?\s+([0-9A-Fa-f]{2,4}h)\b/g;
const STANDALONE_MNEMONIC_REGEX = /^[A-Z][A-Z0-9_]{2,}(?:[a-z][A-Z0-9_]+)*#?$/;
const MIXED_REGISTER_REGEX = /^[A-Z][A-Za-z0-9_]{2,}#?$/;
const SINGLE_DOTTED_TOKEN_REGEX = /^[A-Z][A-Z0-9_]*\.[A-Z][A-Z0-9_]*(?:\.[A-Z][A-Z0-9_]*)?$/;
const SINGLE_REQ_TOKEN_REGEX =
  /^[A-Z][A-Z0-9]{1,}(?:-[A-Z][A-Z0-9]*)*-\d+(?:\.\.(?:[A-Z][A-Z0-9]{1,}(?:-[A-Z][A-Z0-9]*)*-)?\d+)?$/;
const TITLE_REGISTER_PREFIX_REGEX =
  /(?:\(|^)\s*([A-Z][A-Z0-9_]{1,15})(?:\[[^\]]+\])?\s*(?:—|–|-|\+|\)|,|@)/;
const PAREN_GROUP_REGEX = /\(([^()]{2,64})\)/g;
const RESERVED_NAME_REGEX = /(?:^|\.)(?:rsvd[a-z]?|reserved|undef)$/i;

/**
 * Generic non-domain metadata/placeholder words skipped during Layer 2 bare-mnemonic
 * and label-hex auto-harvesting so generic labels never pollute the harvested index.
 * Explicit Layer 1 glossary terms bypass this filter completely.
 */
const LAYER2_BARE_STOPWORDS = new Set<string>([
  'RSVD',
  'RSVDZ',
  'RSVDP',
  'RESERVED',
  'UNDEF',
  'NONE',
  'NULL',
  'TRUE',
  'FALSE',
  'TIME',
  'TYPE',
  'MODE',
  'SIZE',
  'DATA',
  'INFO',
  'FLAG',
  'FLAGS',
  'STATE',
  'STATUS',
  'BITS',
  'BIT',
  'BYTE',
  'BYTES',
  'WORD',
  'DWORD',
  'READ',
  'WRITE',
  'LOAD',
  'SAVE',
  'SEND',
  'RECV',
  'HOST',
  'LINK',
  'PORT',
  'PATH',
  'BASE',
  'MASK',
  'INIT',
  'MAIN',
  'CORE',
  'STEP',
  'NEXT',
  'LAST',
  'OPEN',
  'FREE',
  'PASS',
  'FAIL',
  'TEST',
  'CODE',
  'NAME',
  'LIST',
  'NOTE',
  'NOTES',
  'TEXT',
  'VALUE',
  'FIELD',
  'INDEX',
  'ENTRY',
  'TABLE',
  'LIMIT',
  'START',
  'COUNT',
  'LEVEL',
  'CHECK',
  'ERROR',
  'RESET',
  'VALID',
  'ENABLE',
  'DISABLE',
  'OFFSET',
  'ADDR',
  'ADDRESS',
  'VERSION',
  'FIGURE',
  'SECTION',
  'CHAPTER',
  'PAGE',
  'PAGES',
  'WIDTH',
  'LENGTH',
  'DEFAULT',
  'HEADER',
  'CLASS',
  'RANGE',
  'GROUP',
  'BLOCK',
  'QUEUE',
  'BUFFER',
  'CACHE',
  'MEMORY',
  'DEVICE',
  'SYSTEM',
  'CONTROL',
  'CONFIG',
  'CMD',
  'STS',
  'HDR',
  'REG',
  'CTL',
  'CFG',
  'DEV',
  'PHY',
  'CRC',
  'GUID',
  'UUID',
  'COMMIT',
  'ALL',
  'AND',
  'FOR',
  'THE',
  'NOT',
  'WITH',
  'FROM',
  'INTO',
  'OVER',
  'PER',
  'VIA',
  'HEX',
  'BIN',
  'DEC',
  'MAX',
  'MIN',
  'NUM',
  'LEN',
]);

function createTrieNode<T>(): TrieNode<T> {
  return { children: new Map() };
}

function getOrCreateTrieValue<T>(
  root: TrieNode<T>,
  key: string,
  factory: () => T,
): T {
  let node = root;
  for (let i = 0; i < key.length; i += 1) {
    const ch = key[i];
    let next = node.children.get(ch);
    if (!next) {
      next = createTrieNode<T>();
      node.children.set(ch, next);
    }
    node = next;
  }
  if (node.value === undefined) {
    node.value = factory();
  }
  return node.value;
}

function lookupTrieExact<T>(root: TrieNode<T>, key: string): T | undefined {
  let node: TrieNode<T> | undefined = root;
  for (let i = 0; i < key.length; i += 1) {
    node = node.children.get(key[i]);
    if (!node) return undefined;
  }
  return node.value;
}

function createSurfaceBucket(): SurfaceBucket {
  return {
    explicitEntries: [],
    byEntity: new Map(),
  };
}

function isWordChar(ch: string): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) || // 0-9
    (code >= 65 && code <= 90) || // A-Z
    (code >= 97 && code <= 122) || // a-z
    code === 95 // _
  );
}

function isUpperOrDigit(ch: string): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90);
}

function isPureHexToken(token: string): boolean {
  return /^0[xX][0-9A-Fa-f_]+$/.test(token) || /^[0-9][0-9A-Fa-f_]*[hH]$/.test(token);
}

function isReservedToken(token: string): boolean {
  return RESERVED_NAME_REGEX.test(token);
}

function slugifyToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatFieldBitsOrValues(field: SpecFieldOrRegister): string | undefined {
  const parts: string[] = [];
  if (field.offset && field.offset.trim()) parts.push(`Offset ${field.offset.trim()}`);
  if (field.bits && field.bits.trim()) parts.push(`Bits ${field.bits.trim()}`);
  if (field.size && field.size.trim()) parts.push(`Size ${field.size.trim()}`);
  if (field.access && field.access.trim()) parts.push(`Access ${field.access.trim()}`);
  if (field.value && field.value.trim()) parts.push(`Value ${field.value.trim()}`);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

function extractBitfieldRegisterPrefix(title: string): string | undefined {
  const match = TITLE_REGISTER_PREFIX_REGEX.exec(title);
  if (!match) return undefined;
  const candidate = match[1];
  if (
    candidate.length < 2 ||
    isPureHexToken(candidate) ||
    isReservedToken(candidate) ||
    LAYER2_BARE_STOPWORDS.has(candidate)
  ) {
    return undefined;
  }
  return candidate;
}

function inferHarvestedKind(token: string): GlossaryTermKind {
  if (/^[A-Z]{2,}[0-9]?(?:-[A-Z][A-Z0-9]*)*-\d+$/.test(token)) {
    return 'requirement-id';
  }
  if (/^[A-Z][A-Za-z]{1,9}(?:\s+[A-Z][A-Za-z]{1,6})?\s+[0-9A-Fa-f]{2,4}h$/.test(token)) {
    return 'command-log';
  }
  return 'register-field';
}

function isStructuralMnemonic(token: string): boolean {
  if (token.length < 3) return false;
  if (STANDALONE_MNEMONIC_REGEX.test(token)) return true;
  // Allow structured mixed-case register mnemonics (e.g. MixedRegID) with >= 2 uppercase letters
  if (MIXED_REGISTER_REGEX.test(token)) {
    let upperCount = 0;
    for (let i = 0; i < token.length; i += 1) {
      const c = token.charCodeAt(i);
      if (c >= 65 && c <= 90) upperCount += 1;
    }
    return upperCount >= 2 && token.length >= 4;
  }
  return false;
}

function isHarvestableBareMnemonic(token: string): boolean {
  if (token.length < 3) return false;
  if (isReservedToken(token) || isPureHexToken(token)) return false;
  if (LAYER2_BARE_STOPWORDS.has(token.toUpperCase())) return false;
  return isStructuralMnemonic(token);
}

function isStandaloneLeadSegment(segment: string): boolean {
  return (
    isStructuralMnemonic(segment) ||
    SINGLE_DOTTED_TOKEN_REGEX.test(segment) ||
    SINGLE_REQ_TOKEN_REGEX.test(segment) ||
    /^-\d+$/.test(segment)
  );
}

interface ExtractedFieldToken {
  token: string;
  isDirect: boolean;
}

function extractTokensFromFieldName(rawName: string): ExtractedFieldToken[] {
  const tokenMap = new Map<string, boolean>();
  const addToken = (tok: string, isDirect: boolean): void => {
    const prev = tokenMap.get(tok);
    if (prev === undefined || (!prev && isDirect)) {
      tokenMap.set(tok, isDirect);
    }
  };

  const trimmed = rawName.trim();
  if (!trimmed) return [];

  const beforeParen = trimmed.split('(')[0].trim();
  const isSingleSubject = !/[\/&,]|\.\./.test(beforeParen);

  // 1. Dotted register/field paths (e.g. REG.FIELD, A.B.C) + shared-register continuations
  //    (e.g. "REG.FIELD1 / FIELD2 & FIELD3" -> REG.FIELD1, REG.FIELD2, REG.FIELD3)
  DOTTED_TOKEN_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = DOTTED_TOKEN_REGEX.exec(trimmed)) !== null) {
    const tok = m[1];
    if (!isReservedToken(tok) && !isPureHexToken(tok)) {
      addToken(tok, isSingleSubject && beforeParen === tok);
      // For 3-segment paths like CAP.REG.FIELD, also harvest REG.FIELD when non-trivial
      const parts = tok.split('.');
      if (parts.length === 3 && parts[1].length >= 3 && parts[2].length >= 2) {
        const shortDotted = `${parts[1]}.${parts[2]}`;
        if (!isReservedToken(shortDotted)) {
          addToken(shortDotted, false);
        }
      }
    }
    const dotIdx = tok.indexOf('.');
    if (dotIdx > 0) {
      const regPrefix = tok.slice(0, dotIdx);
      let cursor = m.index + m[0].length;
      while (cursor < trimmed.length) {
        DOTTED_CONT_STICKY.lastIndex = cursor;
        const cont = DOTTED_CONT_STICKY.exec(trimmed);
        if (!cont) break;
        const subField = cont[1];
        if (!isReservedToken(subField) && !isPureHexToken(subField)) {
          addToken(`${regPrefix}.${subField}`, false);
          if (isHarvestableBareMnemonic(subField)) {
            addToken(subField, false);
          }
        }
        cursor = cont.index + cont[0].length;
      }
    }
  }

  // 2. Hyphenated requirement IDs (e.g. PREFIX-12, PREFIX-SUB-2)
  REQ_ID_TOKEN_REGEX.lastIndex = 0;
  while ((m = REQ_ID_TOKEN_REGEX.exec(trimmed)) !== null) {
    const tok = m[1];
    if (!isPureHexToken(tok)) {
      addToken(tok, isSingleSubject && beforeParen === tok);
    }
  }

  // 3. Compact bounded requirement ranges (e.g. PREFIX-1..5 or PREFIX-1..PREFIX-5)
  REQ_RANGE_REGEX.lastIndex = 0;
  while ((m = REQ_RANGE_REGEX.exec(trimmed)) !== null) {
    const prefix = m[1];
    const startNum = Number.parseInt(m[2], 10);
    const endNum = Number.parseInt(m[3], 10);
    if (
      Number.isFinite(startNum) &&
      Number.isFinite(endNum) &&
      endNum > startNum &&
      endNum - startNum <= 25
    ) {
      for (let n = startNum; n <= endNum; n += 1) {
        addToken(`${prefix}-${n}`, false);
      }
    }
  }

  // 3b. Compact comma / slash-hyphen requirement lists (e.g. PREFIX-11,12,14 or PREFIX-1 / -2 / -4)
  REQ_CONTINUATION_REGEX.lastIndex = 0;
  while ((m = REQ_CONTINUATION_REGEX.exec(trimmed)) !== null) {
    const prefix = m[1];
    addToken(`${prefix}-${m[2]}`, false);
    const numMatches = m[3].match(/\d+/g);
    if (numMatches) {
      for (const num of numMatches) {
        addToken(`${prefix}-${num}`, false);
      }
    }
  }

  // 4. Structured "<Label> [Page|ID] <HexCode>h" command/log/feature/selector tokens
  LABEL_HEX_TOKEN_REGEX.lastIndex = 0;
  while ((m = LABEL_HEX_TOKEN_REGEX.exec(trimmed)) !== null) {
    const leadWord = m[1];
    const connectorWord = m[2];
    const hexCode = m[3];
    if (LAYER2_BARE_STOPWORDS.has(leadWord.toUpperCase())) continue;
    const fullPhrase = connectorWord
      ? `${leadWord} ${connectorWord} ${hexCode}`
      : `${leadWord} ${hexCode}`;
    addToken(fullPhrase, trimmed === fullPhrase);
    if (connectorWord) {
      addToken(`${leadWord} ${hexCode}`, false);
    }
  }

  // 5. Leading standalone or slash/comma-separated mnemonics before any parenthetical:
  //    ONLY harvest when EVERY segment is a standalone mnemonic/register/requirement token
  //    (never harvest abbreviations out of multi-word English descriptive titles).
  const leadParts = beforeParen
    .split(/\s*(?:\/|&|,)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (leadParts.length > 0 && leadParts.every(isStandaloneLeadSegment)) {
    for (const clean of leadParts) {
      if (isHarvestableBareMnemonic(clean)) {
        addToken(clean, leadParts.length === 1 && beforeParen === clean);
      }
    }
  }

  // 6. Parenthesized concise uppercase mnemonics: "(MNEMONIC)" or "(M1 / M2 / M3)"
  PAREN_GROUP_REGEX.lastIndex = 0;
  while ((m = PAREN_GROUP_REGEX.exec(trimmed)) !== null) {
    const inner = m[1].trim();
    const parts = inner.split(/\s*\/\s*/);
    if (parts.length > 0 && parts.every((p) => /^[A-Z][A-Z0-9_]{1,15}$/.test(p))) {
      for (const p of parts) {
        if (isHarvestableBareMnemonic(p)) {
          addToken(p, isSingleSubject && parts.length === 1);
        }
      }
    }
  }

  return Array.from(tokenMap.entries()).map(([token, isDirect]) => ({ token, isDirect }));
}

function sourcePriority(source: GlossaryMatchSource): number {
  switch (source) {
    case 'glossary':
      return 4;
    case 'registry-field':
      return 3;
    case 'bitfield':
      return 2;
    case 'prefix':
      return 1;
  }
}

function shouldReplaceLayer2Candidate(
  existing: Layer2Candidate | undefined,
  candidate: Layer2Candidate,
): boolean {
  if (!existing) return true;
  if (candidate.isDirectFieldDefinition !== existing.isDirectFieldDefinition) {
    return candidate.isDirectFieldDefinition;
  }
  const existingPrio = sourcePriority(existing.entry.source);
  const candidatePrio = sourcePriority(candidate.entry.source);
  if (candidatePrio !== existingPrio) {
    return candidatePrio > existingPrio;
  }
  // Prefer richer descriptions and populated bits/values metadata
  const existingScore =
    existing.entry.meaning.length +
    (existing.entry.bitsOrValues ? 40 : 0) +
    (existing.entry.sectionRef ? 20 : 0);
  const candidateScore =
    candidate.entry.meaning.length +
    (candidate.entry.bitsOrValues ? 40 : 0) +
    (candidate.entry.sectionRef ? 20 : 0);
  return candidateScore > existingScore;
}

function buildEntityHierarchy(dataset: AtlasDataset): EntityHierarchy {
  const parentById = new Map<string, string | null>();
  for (const entity of dataset.entities) {
    parentById.set(entity.id, entity.parentId);
  }

  const ancestorsById = new Map<string, Set<string>>();
  const depthById = new Map<string, number>();
  const rootById = new Map<string, string>();

  for (const entity of dataset.entities) {
    const ancestors = new Set<string>();
    const visited = new Set<string>([entity.id]);
    let currentId = entity.id;
    let parentId = entity.parentId;
    let depth = 0;

    while (parentId !== null && parentById.has(parentId) && !visited.has(parentId)) {
      visited.add(parentId);
      ancestors.add(parentId);
      depth += 1;
      currentId = parentId;
      parentId = parentById.get(parentId) ?? null;
    }

    ancestorsById.set(entity.id, ancestors);
    depthById.set(entity.id, depth);
    rootById.set(entity.id, currentId);
  }

  return { ancestorsById, depthById, rootById };
}

/**
 * Ranks relationship between contextEntityId and a target entity ID using the
 * entity parentId hierarchy:
 * - Tier 4 (4000): exact match
 * - Tier 3 (3000 - depthDiff): direct ancestor/descendant lineage
 * - Tier 2 (2000 + lcaDepth * 10): shared root domain (closer common ancestor preferred)
 * - Tier 1 (0): unrelated domain
 */
function scoreEntityContextMatch(
  contextEntityId: string,
  targetEntityId: string,
  hierarchy: EntityHierarchy,
): number {
  if (contextEntityId === targetEntityId) {
    return 4000;
  }

  const contextAncestors = hierarchy.ancestorsById.get(contextEntityId);
  const targetAncestors = hierarchy.ancestorsById.get(targetEntityId);
  const contextDepth = hierarchy.depthById.get(contextEntityId) ?? 0;
  const targetDepth = hierarchy.depthById.get(targetEntityId) ?? 0;

  if (
    contextAncestors?.has(targetEntityId) ||
    targetAncestors?.has(contextEntityId)
  ) {
    return 3000 - Math.abs(contextDepth - targetDepth);
  }

  const contextRoot = hierarchy.rootById.get(contextEntityId);
  const targetRoot = hierarchy.rootById.get(targetEntityId);
  if (contextRoot !== undefined && targetRoot !== undefined && contextRoot === targetRoot) {
    let bestSharedDepth = 0;
    if (contextAncestors && targetAncestors) {
      for (const anc of contextAncestors) {
        if (targetAncestors.has(anc)) {
          const d = hierarchy.depthById.get(anc) ?? 0;
          if (d > bestSharedDepth) bestSharedDepth = d;
        }
      }
    }
    return 2000 + bestSharedDepth * 10;
  }

  return 0;
}

function scoreRelatedEntities(
  contextEntityId: string,
  relatedEntityIds: readonly string[],
  hierarchy: EntityHierarchy,
): number {
  let best = 0;
  for (let i = 0; i < relatedEntityIds.length; i += 1) {
    const score = scoreEntityContextMatch(contextEntityId, relatedEntityIds[i], hierarchy);
    if (score > best) {
      best = score;
      if (best === 4000) return best;
    }
  }
  return best;
}

function resolveBucket(
  bucket: SurfaceBucket,
  hierarchy: EntityHierarchy,
  contextEntityId?: string | null,
): ResolvedGlossaryEntry | undefined {
  const localLayer2 = contextEntityId ? bucket.byEntity.get(contextEntityId) : undefined;

  if (bucket.explicitEntries.length > 0) {
    if (contextEntityId) {
      // 1. Rank Layer 1 candidates: exact match > ancestor/descendant > same root domain > fallback
      let bestExplicit: ResolvedGlossaryEntry | undefined;
      let bestScore = 0;
      for (let i = 0; i < bucket.explicitEntries.length; i += 1) {
        const entry = bucket.explicitEntries[i];
        const score = scoreRelatedEntities(contextEntityId, entry.relatedEntityIds, hierarchy);
        if (score > bestScore) {
          bestScore = score;
          bestExplicit = entry;
          if (bestScore === 4000) break;
        }
      }
      if (bestExplicit && bestScore > 0) {
        return bestExplicit;
      }

      // 2. If the active entity directly defines this register/field locally AND every explicit
      // Layer 1 entry is strictly scoped to unrelated entity domains, honor the local definition.
      if (
        localLayer2 &&
        localLayer2.isDirectFieldDefinition &&
        localLayer2.entry.kind === 'register-field'
      ) {
        const allExplicitScopedElsewhere = bucket.explicitEntries.every(
          (entry) =>
            entry.relatedEntityIds.length > 0 &&
            scoreRelatedEntities(contextEntityId, entry.relatedEntityIds, hierarchy) === 0,
        );
        if (allExplicitScopedElsewhere) {
          return localLayer2.entry;
        }
      }
    }

    return bucket.explicitEntries[0];
  }

  if (localLayer2) {
    return localLayer2.entry;
  }

  if (contextEntityId && bucket.byEntity.size > 0) {
    let bestLocal: Layer2Candidate | undefined;
    let bestScore = 0;
    for (const [ownerId, candidate] of bucket.byEntity) {
      const score = scoreEntityContextMatch(contextEntityId, ownerId, hierarchy);
      if (score > bestScore) {
        bestScore = score;
        bestLocal = candidate;
      }
    }
    if (bestLocal && bestScore > 0) {
      return bestLocal.entry;
    }
  }

  return bucket.globalFallback?.entry;
}

function toPrefixResolvedEntry(term: GlossaryTerm): ResolvedGlossaryEntry {
  return {
    id: term.id,
    term: term.term,
    kind: term.kind,
    fullName: term.fullName,
    meaning: term.meaning,
    bitsOrValues: term.bitsOrValues,
    specName: term.specName,
    sectionRef: term.sectionRef,
    sourceCitation: term.sourceCitation,
    relatedEntityIds: term.relatedEntityIds ? [...term.relatedEntityIds] : [],
    source: 'prefix',
    matchedViaPrefix: term.prefixPattern,
  };
}

function resolvePrefixTerms(
  terms: GlossaryTerm[],
  hierarchy: EntityHierarchy,
  contextEntityId?: string | null,
): ResolvedGlossaryEntry {
  if (contextEntityId && terms.length > 1) {
    let bestTerm: GlossaryTerm | undefined;
    let bestScore = 0;
    for (let i = 0; i < terms.length; i += 1) {
      const term = terms[i];
      if (!term.relatedEntityIds?.length) continue;
      const score = scoreRelatedEntities(contextEntityId, term.relatedEntityIds, hierarchy);
      if (score > bestScore) {
        bestScore = score;
        bestTerm = term;
        if (bestScore === 4000) break;
      }
    }
    if (bestTerm && bestScore > 0) {
      return toPrefixResolvedEntry(bestTerm);
    }
  }
  return toPrefixResolvedEntry(terms[0]);
}

function computeExcludedRanges(text: string): ExcludedRange[] {
  const ranges: ExcludedRange[] = [];

  URL_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = URL_REGEX.exec(text)) !== null) {
    ranges.push({ start: m.index, end: m.index + m[0].length, mode: 'overlap' });
  }

  PURE_HEX_REGEX.lastIndex = 0;
  while ((m = PURE_HEX_REGEX.exec(text)) !== null) {
    ranges.push({ start: m.index, end: m.index + m[0].length, mode: 'contained' });
  }

  if (ranges.length > 1) {
    ranges.sort((a, b) => a.start - b.start || b.end - a.end);
  }
  return ranges;
}

function isExcludedCandidate(
  start: number,
  end: number,
  excluded: ExcludedRange[],
): boolean {
  for (let i = 0; i < excluded.length; i += 1) {
    const r = excluded[i];
    if (r.start >= end) break;
    if (r.mode === 'overlap') {
      if (start < r.end && end > r.start) return true;
    } else {
      if (start >= r.start && end <= r.end) return true;
    }
  }
  return false;
}

function hasValidBoundaries(
  text: string,
  start: number,
  end: number,
  isPrefixMatch: boolean,
  entryKind: GlossaryTermKind,
): boolean {
  const tokenLen = end - start;
  const firstChar = text[start];
  const lastChar = text[end - 1];
  const prevChar = start > 0 ? text[start - 1] : '';
  const nextChar = end < text.length ? text[end] : '';

  // Left word boundary
  if (isWordChar(firstChar) && isWordChar(prevChar)) {
    return false;
  }

  // Right word boundary (also prevents gluing letters/digits after trailing '#' tokens)
  if ((isWordChar(lastChar) || lastChar === '#') && isWordChar(nextChar)) {
    return false;
  }

  // Guard compound hyphenated identifiers on the left
  if (prevChar === '-' && start >= 2) {
    const prevPrev = text[start - 2];
    if (tokenLen <= 2 && isWordChar(prevPrev)) {
      return false;
    }
    if ((isPrefixMatch || entryKind === 'requirement-id') && isUpperOrDigit(prevPrev)) {
      return false;
    }
  }

  // Guard compound hyphenated identifiers on the right
  if (nextChar === '-' && end + 1 < text.length) {
    const afterHyphen = text[end + 1];
    if (tokenLen <= 2 && isWordChar(afterHyphen)) {
      return false;
    }
    if (entryKind === 'requirement-id' && isUpperOrDigit(afterHyphen)) {
      return false;
    }
  }

  return true;
}

function lookupInternal(
  index: InternalSpecGlossaryIndex,
  rawToken: string,
  contextEntityId?: string | null,
): ResolvedGlossaryEntry | undefined {
  const token = rawToken.trim();
  if (!token) return undefined;

  // 1. Exact case-sensitive lookup
  const exactBucket = lookupTrieExact(index.exactTrie, token);
  if (exactBucket) {
    return resolveBucket(exactBucket, index.hierarchy, contextEntityId);
  }

  // 2. Multi-word case-insensitive lookup
  if (token.length >= 5 && token.includes(' ')) {
    const ciBucket = lookupTrieExact(index.ciPhraseTrie, token.toLowerCase());
    if (ciBucket) {
      return resolveBucket(ciBucket, index.hierarchy, contextEntityId);
    }
  }

  // 3. Prefix-pattern fallback lookup (must match the entire token)
  let node: TrieNode<GlossaryTerm[]> | undefined = index.prefixTrie;
  let bestPrefixTerms: GlossaryTerm[] | undefined;
  for (let i = 0; i < token.length; i += 1) {
    node = node.children.get(token[i]);
    if (!node) break;
    if (node.value && i + 1 < token.length && token[i + 1] === '-') {
      PREFIX_SUFFIX_STICKY.lastIndex = i + 1;
      const m = PREFIX_SUFFIX_STICKY.exec(token);
      if (m && m.index + m[0].length === token.length) {
        bestPrefixTerms = node.value;
      }
    }
  }
  if (bestPrefixTerms) {
    return resolvePrefixTerms(bestPrefixTerms, index.hierarchy, contextEntityId);
  }

  return undefined;
}

export function buildSpecGlossaryIndex(dataset: AtlasDataset): SpecGlossaryIndex {
  const exactTrie = createTrieNode<SurfaceBucket>();
  const ciPhraseTrie = createTrieNode<SurfaceBucket>();
  const prefixTrie = createTrieNode<GlossaryTerm[]>();
  const exactKeys = new Set<string>();
  const prefixKeys = new Set<string>();

  const registerLayer1Surface = (surface: string, entry: ResolvedGlossaryEntry): void => {
    const trimmed = surface.trim();
    if (!trimmed || isPureHexToken(trimmed)) return;

    const bucket = getOrCreateTrieValue(exactTrie, trimmed, createSurfaceBucket);
    if (!bucket.explicitEntries.some((existing) => existing.id === entry.id)) {
      bucket.explicitEntries.push(entry);
    }
    exactKeys.add(trimmed);

    // Multi-word Layer 1 concept/command phrases also support case-insensitive matching
    if (trimmed.length >= 5 && trimmed.includes(' ')) {
      const ciBucket = getOrCreateTrieValue(
        ciPhraseTrie,
        trimmed.toLowerCase(),
        createSurfaceBucket,
      );
      if (!ciBucket.explicitEntries.some((existing) => existing.id === entry.id)) {
        ciBucket.explicitEntries.push(entry);
      }
    }
  };

  const registerLayer2Surface = (
    surface: string,
    entry: ResolvedGlossaryEntry,
    isDirectFieldDefinition: boolean,
  ): void => {
    const trimmed = surface.trim();
    if (!trimmed || isPureHexToken(trimmed) || isReservedToken(trimmed)) return;

    const candidate: Layer2Candidate = { entry, isDirectFieldDefinition };
    const bucket = getOrCreateTrieValue(exactTrie, trimmed, createSurfaceBucket);
    exactKeys.add(trimmed);

    if (entry.ownerEntityId) {
      const existingLocal = bucket.byEntity.get(entry.ownerEntityId);
      if (shouldReplaceLayer2Candidate(existingLocal, candidate)) {
        bucket.byEntity.set(entry.ownerEntityId, candidate);
      }
    }

    if (shouldReplaceLayer2Candidate(bucket.globalFallback, candidate)) {
      bucket.globalFallback = candidate;
    }
  };

  // --- LAYER 1: Explicit GlossaryTerm definitions ---
  for (const term of dataset.glossary ?? []) {
    const resolved: ResolvedGlossaryEntry = {
      id: term.id,
      term: term.term,
      kind: term.kind,
      fullName: term.fullName,
      meaning: term.meaning,
      bitsOrValues: term.bitsOrValues,
      specName: term.specName,
      sectionRef: term.sectionRef,
      sourceCitation: term.sourceCitation,
      relatedEntityIds: term.relatedEntityIds ? [...term.relatedEntityIds] : [],
      source: 'glossary',
    };

    registerLayer1Surface(term.term, resolved);

    if (term.aliases) {
      for (const alias of term.aliases) {
        registerLayer1Surface(alias, resolved);
      }
    }

    if (term.prefixPattern) {
      const prefix = term.prefixPattern.trim();
      if (prefix) {
        const list = getOrCreateTrieValue(prefixTrie, prefix, () => []);
        if (!list.some((existing) => existing.id === term.id)) {
          list.push(term);
        }
        prefixKeys.add(prefix);
      }
    }
  }

  // --- LAYER 2: Auto-Harvested Registry Fields & Bitfields ---
  const harvestOverlay = (
    overlay: SpecOverlay,
    ownerEntityId: string | undefined,
    relatedEntityIds: string[],
    idPrefix: string,
  ): void => {
    for (const field of overlay.fieldsOrRegisters) {
      const description = field.description.trim();
      if (!description) continue;
      const tokens = extractTokensFromFieldName(field.name);
      if (tokens.length === 0) continue;

      const bitsOrValues = formatFieldBitsOrValues(field);
      for (const { token, isDirect } of tokens) {
        const entry: ResolvedGlossaryEntry = {
          id: `auto-${idPrefix}-${slugifyToken(token)}`,
          term: token,
          kind: inferHarvestedKind(token),
          fullName: field.name.trim(),
          meaning: description,
          bitsOrValues,
          specName: overlay.specName,
          sectionRef: overlay.sectionRef,
          sourceCitation: overlay.sourceCitation,
          relatedEntityIds: [...relatedEntityIds],
          source: 'registry-field',
          ownerEntityId,
        };
        registerLayer2Surface(token, entry, isDirect);
      }
    }
  };

  const harvestBitfieldVisual = (
    visual: BitfieldStripVisual,
    ownerEntityId: string,
    specName: string,
    sectionRef: string | undefined,
    sourceCitation: string,
    idPrefix: string,
  ): void => {
    const regPrefix = extractBitfieldRegisterPrefix(visual.title);

    for (const field of visual.fields) {
      const rawName = field.name.trim();
      const description = field.description.trim();
      if (!rawName || !description || isReservedToken(rawName)) continue;

      const bitRange =
        field.msb === field.lsb ? `Bit ${field.msb}` : `Bits ${field.msb}:${field.lsb}`;
      const enumSummary =
        field.enumOptions && field.enumOptions.length > 0
          ? field.enumOptions
              .slice(0, 4)
              .map((opt) => `${opt.hex}=${opt.label}`)
              .join(', ')
          : undefined;
      const bitsOrValues = enumSummary ? `${bitRange} · ${enumSummary}` : bitRange;

      const candidateTokens = new Set<string>();

      // Dotted bitfield names (e.g. REG.FIELD)
      if (/^[A-Z][A-Z0-9_]*\.[A-Z][A-Z0-9_]*$/.test(rawName) && !isReservedToken(rawName)) {
        candidateTokens.add(rawName);
      } else {
        // Strip bracketed bit slices like "FIELD[19:0]" -> "FIELD"
        const baseName = rawName.replace(/\[[^\]]+\]$/, '').trim();
        if (/^[A-Z][A-Z0-9_]+$/.test(baseName) && !isReservedToken(baseName)) {
          if (regPrefix && regPrefix !== baseName) {
            candidateTokens.add(`${regPrefix}.${baseName}`);
          }
          if (baseName.length >= 4 && isHarvestableBareMnemonic(baseName)) {
            candidateTokens.add(baseName);
          }
        } else {
          // Extract parenthesized mnemonic like "Descriptive Label (TOKEN)" -> "TOKEN"
          PAREN_GROUP_REGEX.lastIndex = 0;
          let m: RegExpExecArray | null;
          while ((m = PAREN_GROUP_REGEX.exec(rawName)) !== null) {
            const inner = m[1].trim();
            if (/^[A-Z][A-Z0-9_]{2,15}$/.test(inner) && isHarvestableBareMnemonic(inner)) {
              candidateTokens.add(inner);
            }
          }
        }
      }

      for (const token of candidateTokens) {
        const entry: ResolvedGlossaryEntry = {
          id: `auto-bf-${idPrefix}-${slugifyToken(token)}`,
          term: token,
          kind: 'register-field',
          fullName: `${visual.title} — ${rawName}`,
          meaning: description,
          bitsOrValues,
          specName,
          sectionRef,
          sourceCitation,
          relatedEntityIds: [ownerEntityId],
          source: 'bitfield',
          ownerEntityId,
        };
        registerLayer2Surface(token, entry, true);
      }
    }
  };

  // Entities first (highest Layer 2 authority)
  for (const entity of dataset.entities) {
    const primaryOverlay = entity.specOverlays[0];
    for (const overlay of entity.specOverlays) {
      harvestOverlay(overlay, entity.id, [entity.id], `ent-${entity.id}`);
    }
    if (entity.defaultStateVisual?.kind === 'BitfieldStrip') {
      harvestBitfieldVisual(
        entity.defaultStateVisual,
        entity.id,
        primaryOverlay?.specName ?? entity.name,
        primaryOverlay?.sectionRef,
        primaryOverlay?.sourceCitation ?? entity.sourceCitation,
        `ent-${entity.id}`,
      );
    }
  }

  // Buses
  for (const bus of dataset.buses) {
    const endpoints =
      bus.fromEntityId === bus.toEntityId
        ? [bus.fromEntityId]
        : [bus.fromEntityId, bus.toEntityId];
    for (const overlay of bus.specOverlays) {
      harvestOverlay(overlay, undefined, endpoints, `bus-${bus.id}`);
    }
  }

  // Flows & steps
  for (const flow of dataset.flows) {
    for (const step of flow.steps) {
      const primaryOverlay = step.specOverlays[0];
      for (const overlay of step.specOverlays) {
        harvestOverlay(
          overlay,
          step.focusEntityId,
          [step.focusEntityId],
          `step-${flow.id}-${step.id}`,
        );
      }
      for (const patch of step.stateVisualPatches) {
        if (patch.visualOverride?.kind === 'BitfieldStrip') {
          harvestBitfieldVisual(
            patch.visualOverride,
            patch.targetEntityId,
            primaryOverlay?.specName ?? flow.title,
            primaryOverlay?.sectionRef,
            primaryOverlay?.sourceCitation ?? step.sourceCitation,
            `step-${flow.id}-${step.id}-${patch.targetEntityId}`,
          );
        }
      }
    }
  }

  const hierarchy = buildEntityHierarchy(dataset);

  const index: InternalSpecGlossaryIndex = {
    exactKeyCount: exactKeys.size,
    prefixRuleCount: prefixKeys.size,
    exactTrie,
    ciPhraseTrie,
    prefixTrie,
    hierarchy,
    lookup(token: string, contextEntityId?: string | null): ResolvedGlossaryEntry | undefined {
      return lookupInternal(index, token, contextEntityId);
    },
  };

  return index;
}

export function lookupSpecTerm(
  token: string,
  index: SpecGlossaryIndex,
  contextEntityId?: string | null,
): ResolvedGlossaryEntry | undefined {
  return index.lookup(token, contextEntityId);
}

interface CandidateMatch {
  end: number;
  /** Higher rank breaks equal-length ties: 3 = exact case, 2 = CI phrase, 1 = prefix fallback */
  rank: number;
  entry: ResolvedGlossaryEntry;
}

export function tokenizeSpecText(
  text: string,
  index: SpecGlossaryIndex,
  contextEntityId?: string | null,
): SpecTextSegment[] {
  if (!text) return [];

  const internal = index as InternalSpecGlossaryIndex;
  if (internal.exactKeyCount === 0 && internal.prefixRuleCount === 0) {
    return [{ kind: 'text', text }];
  }

  const excluded = computeExcludedRanges(text);
  const segments: SpecTextSegment[] = [];
  let plainStart = 0;
  let i = 0;
  let excludedCursor = 0;
  const len = text.length;

  while (i < len) {
    // Advance excluded cursor past ranges ending before i
    while (excludedCursor < excluded.length && excluded[excludedCursor].end <= i) {
      excludedCursor += 1;
    }

    // Fast-skip URL ranges
    if (
      excludedCursor < excluded.length &&
      excluded[excludedCursor].mode === 'overlap' &&
      i >= excluded[excludedCursor].start &&
      i < excluded[excludedCursor].end
    ) {
      i = excluded[excludedCursor].end;
      continue;
    }

    // Skip characters that cannot start a word-bounded token
    if (i > 0 && isWordChar(text[i]) && isWordChar(text[i - 1])) {
      i += 1;
      continue;
    }

    let best: CandidateMatch | undefined;

    // 1. Exact case-sensitive trie walk
    let exactNode: TrieNode<SurfaceBucket> | undefined = internal.exactTrie;
    for (let j = i; j < len; j += 1) {
      exactNode = exactNode.children.get(text[j]);
      if (!exactNode) break;
      if (exactNode.value) {
        const end = j + 1;
        const resolved = resolveBucket(exactNode.value, internal.hierarchy, contextEntityId);
        if (
          resolved &&
          !isExcludedCandidate(i, end, excluded) &&
          hasValidBoundaries(text, i, end, false, resolved.kind)
        ) {
          if (!best || end > best.end || (end === best.end && 3 > best.rank)) {
            best = { end, rank: 3, entry: resolved };
          }
        }
      }
    }

    // 2. Case-insensitive multi-word Layer 1 phrase trie walk
    if (internal.ciPhraseTrie.children.size > 0) {
      let ciNode: TrieNode<SurfaceBucket> | undefined = internal.ciPhraseTrie;
      for (let j = i; j < len; j += 1) {
        ciNode = ciNode.children.get(text[j].toLowerCase());
        if (!ciNode) break;
        if (ciNode.value) {
          const end = j + 1;
          const resolved = resolveBucket(ciNode.value, internal.hierarchy, contextEntityId);
          if (
            resolved &&
            !isExcludedCandidate(i, end, excluded) &&
            hasValidBoundaries(text, i, end, false, resolved.kind)
          ) {
            if (!best || end > best.end || (end === best.end && 2 > best.rank)) {
              best = { end, rank: 2, entry: resolved };
            }
          }
        }
      }
    }

    // 3. Prefix-pattern trie walk (e.g. PREFIX-12, PREFIX-SUB-2)
    if (internal.prefixTrie.children.size > 0) {
      let prefixNode: TrieNode<GlossaryTerm[]> | undefined = internal.prefixTrie;
      for (let j = i; j < len; j += 1) {
        prefixNode = prefixNode.children.get(text[j]);
        if (!prefixNode) break;
        const afterPrefix = j + 1;
        if (prefixNode.value && afterPrefix < len && text[afterPrefix] === '-') {
          PREFIX_SUFFIX_STICKY.lastIndex = afterPrefix;
          const suffixMatch = PREFIX_SUFFIX_STICKY.exec(text);
          if (suffixMatch) {
            const end = afterPrefix + suffixMatch[0].length;
            if (!best || end > best.end) {
              const resolved = resolvePrefixTerms(
                prefixNode.value,
                internal.hierarchy,
                contextEntityId,
              );
              if (
                !isExcludedCandidate(i, end, excluded) &&
                hasValidBoundaries(text, i, end, true, resolved.kind)
              ) {
                best = { end, rank: 1, entry: resolved };
              }
            }
          }
        }
      }
    }

    if (best) {
      if (i > plainStart) {
        segments.push({ kind: 'text', text: text.slice(plainStart, i) });
      }
      const matched = text.slice(i, best.end);
      segments.push({
        kind: 'term',
        text: matched,
        matchedText: matched,
        entry: best.entry,
      });
      i = best.end;
      plainStart = best.end;
    } else {
      i += 1;
    }
  }

  if (plainStart < len) {
    segments.push({ kind: 'text', text: text.slice(plainStart) });
  }

  return segments;
}
