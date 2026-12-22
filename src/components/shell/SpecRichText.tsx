import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, BookOpen, Pin, X } from 'lucide-react';
import { tokenizeSpecText, type ResolvedGlossaryEntry } from '../../lib/specGlossary';
import type { Entity, GlossaryTermKind } from '../../schema/atlas';
import {
  useSpecGlossary,
  type ActiveGlossaryPopover,
} from './SpecGlossaryContext';

export interface SpecRichTextProps {
  text: string;
  contextEntityId?: string | null;
  className?: string;
  /** When false, renders plain text without glossary underlines or popover triggers. */
  interactive?: boolean;
  /**
   * Hover-only trigger mode for prose placed inside clickable `<button>` parents
   * (e.g. FlowPickerModal cards or branch buttons): shows hover definitions without
   * nesting focusable/clickable controls or intercepting the parent button's click.
   */
  hoverOnly?: boolean;
}

interface KindStyleMeta {
  badgeLabel: string;
  accentHex: string;
  underlineClass: string;
  hoverClass: string;
  activeClass: string;
  badgeLightClass: string;
  badgeDarkClass: string;
}

const KIND_STYLE: Record<GlossaryTermKind, KindStyleMeta> = {
  'requirement-id': {
    badgeLabel: 'REQ ID',
    accentHex: '#7C3AED',
    underlineClass: 'decoration-violet-500/80 dark:decoration-violet-400/80',
    hoverClass:
      'hover:bg-violet-500/15 hover:text-violet-950 dark:hover:bg-violet-400/20 dark:hover:text-violet-100',
    activeClass:
      'bg-violet-500/15 text-violet-950 ring-1 ring-violet-500/40 dark:bg-violet-400/25 dark:text-violet-100 dark:ring-violet-400/50',
    badgeLightClass: 'border-violet-500/35 bg-violet-50 text-violet-700',
    badgeDarkClass: 'border-violet-400/35 bg-violet-500/15 text-violet-200',
  },
  'register-field': {
    badgeLabel: 'FIELD / REG',
    accentHex: '#0284C7',
    underlineClass: 'decoration-sky-500/80 dark:decoration-cyan-400/80',
    hoverClass:
      'hover:bg-sky-500/15 hover:text-sky-950 dark:hover:bg-cyan-400/20 dark:hover:text-cyan-100',
    activeClass:
      'bg-sky-500/15 text-sky-950 ring-1 ring-sky-500/40 dark:bg-cyan-400/25 dark:text-cyan-100 dark:ring-cyan-400/50',
    badgeLightClass: 'border-sky-500/35 bg-sky-50 text-sky-700',
    badgeDarkClass: 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200',
  },
  'command-log': {
    badgeLabel: 'CMD / LOG',
    accentHex: '#059669',
    underlineClass: 'decoration-emerald-500/80 dark:decoration-emerald-400/80',
    hoverClass:
      'hover:bg-emerald-500/15 hover:text-emerald-950 dark:hover:bg-emerald-400/20 dark:hover:text-emerald-100',
    activeClass:
      'bg-emerald-500/15 text-emerald-950 ring-1 ring-emerald-500/40 dark:bg-emerald-400/25 dark:text-emerald-100 dark:ring-emerald-400/50',
    badgeLightClass: 'border-emerald-500/35 bg-emerald-50 text-emerald-700',
    badgeDarkClass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
  },
  'protocol-concept': {
    badgeLabel: 'TERM',
    accentHex: '#0D9488',
    underlineClass: 'decoration-teal-500/75 dark:decoration-teal-400/75',
    hoverClass:
      'hover:bg-teal-500/15 hover:text-teal-950 dark:hover:bg-teal-400/20 dark:hover:text-teal-100',
    activeClass:
      'bg-teal-500/15 text-teal-950 ring-1 ring-teal-500/40 dark:bg-teal-400/25 dark:text-teal-100 dark:ring-teal-400/50',
    badgeLightClass: 'border-teal-500/35 bg-teal-50 text-teal-700',
    badgeDarkClass: 'border-teal-400/35 bg-teal-500/15 text-teal-200',
  },
};

type PopoverPlacement =
  | 'left-of-drawer'
  | 'right-of-caption'
  | 'left-of-caption'
  | 'top'
  | 'bottom';

interface PopoverGeometry {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
  placement: PopoverPlacement;
}

const VIEWPORT_MARGIN = 12;
const ANCHOR_GAP = 8;
const DRAWER_GAP = 10;
const DESKTOP_DRAWER_MIN_VW = 1024;
const MAX_POPOVER_WIDTH = 340;
const INITIAL_EST_HEIGHT = 216;

function computePopoverGeometry(
  anchorEl: HTMLElement,
  measuredHeight: number,
): PopoverGeometry {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  const width = Math.min(MAX_POPOVER_WIDTH, Math.max(220, vw - VIEWPORT_MARGIN * 2));
  const maxHeight = Math.max(160, vh - VIEWPORT_MARGIN * 2);
  const popH = Math.min(Math.max(80, measuredHeight), maxHeight);

  const anchorRect = anchorEl.getBoundingClientRect();

  // Prefer placing cleanly to the LEFT of the right-hand InspectorDrawer on desktop
  // so the popover never obscures adjacent lines or clips past the right viewport edge.
  const drawerEl = anchorEl.closest('[data-inspector-drawer="true"]') as HTMLElement | null;
  if (drawerEl && vw >= DESKTOP_DRAWER_MIN_VW) {
    const drawerRect = drawerEl.getBoundingClientRect();
    if (drawerRect.left >= width + VIEWPORT_MARGIN + DRAWER_GAP) {
      const left = Math.max(VIEWPORT_MARGIN, drawerRect.left - width - DRAWER_GAP);
      const idealTop = anchorRect.top - 16;
      const top = Math.max(
        VIEWPORT_MARGIN,
        Math.min(vh - popH - VIEWPORT_MARGIN, idealTop),
      );
      return { left, top, width, maxHeight, placement: 'left-of-drawer' };
    }
  }

  // When hovering a token inside the floating IsoStepCaptionCard on desktop, anchor against
  // the entire caption card bounds (right -> left -> strictly above -> strictly below) and
  // respect top HUD bars, bottom StepScrubber, and open InspectorDrawer so overlapArea === 0.
  const captionCardEl = anchorEl.closest('[data-iso-ui="step-caption-card"]') as HTMLElement | null;
  if (captionCardEl && vw >= DESKTOP_DRAWER_MIN_VW) {
    const cardRect = captionCardEl.getBoundingClientRect();
    const openDrawerEl = document.querySelector('[data-inspector-drawer="true"]') as HTMLElement | null;
    const rightBound = openDrawerEl
      ? Math.min(vw - VIEWPORT_MARGIN, Math.floor(openDrawerEl.getBoundingClientRect().left) - DRAWER_GAP)
      : vw - VIEWPORT_MARGIN;
    const leftBound = VIEWPORT_MARGIN;

    let topBound = VIEWPORT_MARGIN;
    for (const sel of ['[data-iso-ui="flow-map-helper-bar"]', '[data-iso-ui="level-bar"]']) {
      const hudEl = document.querySelector(sel) as HTMLElement | null;
      if (hudEl) {
        const r = hudEl.getBoundingClientRect();
        if (r.height > 0 && r.bottom < vh * 0.45) {
          topBound = Math.max(topBound, Math.ceil(r.bottom) + ANCHOR_GAP);
        }
      }
    }

    let bottomBound = vh - VIEWPORT_MARGIN;
    for (const sel of ['[data-flow-ui="step-scrubber"]', '[data-iso-ui="cad-view-presets"]']) {
      const bottomHudEl = document.querySelector(sel) as HTMLElement | null;
      if (bottomHudEl) {
        const br = bottomHudEl.getBoundingClientRect();
        if (br.height > 0 && br.top > vh * 0.5) {
          bottomBound = Math.min(bottomBound, Math.floor(br.top) - ANCHOR_GAP);
        }
      }
    }

    const sideMaxHeight = Math.max(160, bottomBound - topBound);
    const sidePopH = Math.min(Math.max(80, measuredHeight), sideMaxHeight);

    // 1. Right of IsoStepCaptionCard
    if (cardRect.right + DRAWER_GAP + width <= rightBound) {
      const left = Math.ceil(cardRect.right) + DRAWER_GAP;
      const top = Math.max(topBound, Math.min(bottomBound - sidePopH, Math.round(cardRect.top)));
      return { left, top, width, maxHeight: sideMaxHeight, placement: 'right-of-caption' };
    }

    // 2. Left of IsoStepCaptionCard
    if (cardRect.left - DRAWER_GAP - width >= leftBound) {
      const left = Math.floor(cardRect.left) - DRAWER_GAP - width;
      const top = Math.max(topBound, Math.min(bottomBound - sidePopH, Math.round(cardRect.top)));
      return { left, top, width, maxHeight: sideMaxHeight, placement: 'left-of-caption' };
    }

    // 3. Strictly above or below the entire IsoStepCaptionCard (never overlapping cardRect)
    const clampedLeft = Math.max(leftBound, Math.min(rightBound - width, Math.round(cardRect.left)));
    const spaceAboveCard = Math.floor(cardRect.top) - ANCHOR_GAP - topBound;
    const spaceBelowCard = bottomBound - (Math.ceil(cardRect.bottom) + ANCHOR_GAP);

    if (spaceAboveCard >= spaceBelowCard) {
      const aboveMaxH = Math.max(140, Math.floor(cardRect.top) - ANCHOR_GAP - VIEWPORT_MARGIN);
      const abovePopH = Math.min(Math.max(80, measuredHeight), aboveMaxH);
      const top = Math.max(VIEWPORT_MARGIN, Math.floor(cardRect.top) - abovePopH - ANCHOR_GAP);
      return { left: clampedLeft, top, width, maxHeight: aboveMaxH, placement: 'top' };
    }

    const belowTop = Math.ceil(cardRect.bottom) + ANCHOR_GAP;
    const belowMaxH = Math.max(140, bottomBound - belowTop);
    return { left: clampedLeft, top: belowTop, width, maxHeight: belowMaxH, placement: 'bottom' };
  }

  // Fallback / mobile / canvas / scrubber / modal: center on token, clamped inside viewport,
  // and flip cleanly above or below depending on available vertical space.
  const idealLeft = anchorRect.left + anchorRect.width * 0.5 - width * 0.5;
  const left = Math.max(
    VIEWPORT_MARGIN,
    Math.min(vw - width - VIEWPORT_MARGIN, idealLeft),
  );

  const spaceBelow = vh - anchorRect.bottom - VIEWPORT_MARGIN;
  const spaceAbove = anchorRect.top - VIEWPORT_MARGIN;

  let placement: PopoverPlacement;
  let rawTop: number;
  if (spaceBelow >= popH + ANCHOR_GAP || (spaceBelow >= spaceAbove && spaceBelow >= 140)) {
    placement = 'bottom';
    rawTop = anchorRect.bottom + ANCHOR_GAP;
  } else {
    placement = 'top';
    rawTop = anchorRect.top - popH - ANCHOR_GAP;
  }

  const top = Math.max(
    VIEWPORT_MARGIN,
    Math.min(vh - popH - VIEWPORT_MARGIN, rawTop),
  );

  return { left, top, width, maxHeight, placement };
}

function buildCitationLines(entry: ResolvedGlossaryEntry): {
  headerLine: string;
  detailLine: string | null;
} {
  const spec = entry.specName.trim();
  const sec = entry.sectionRef?.trim() ?? '';
  const citation = entry.sourceCitation.trim();

  if (!citation) {
    return { headerLine: sec ? `${spec} · ${sec}` : spec, detailLine: null };
  }

  // If sourceCitation already embeds page/figure/section info, keep line 1 crisp as Spec Name
  // (plus Section Ref only if not redundant with sourceCitation) to avoid near-duplicate 4-line footers.
  const normCitation = citation.toLowerCase();
  const secNumbers = sec.match(/\d+(?:\.\d+)*/g) ?? [];
  const citationCoversSection =
    sec.length > 0 &&
    (normCitation.includes(sec.toLowerCase()) ||
      (secNumbers.length > 0 && secNumbers.every((num) => normCitation.includes(num))));

  const headerLine = sec && !citationCoversSection ? `${spec} · ${sec}` : spec;
  if (
    normCitation === headerLine.toLowerCase() ||
    headerLine.toLowerCase().includes(normCitation)
  ) {
    return { headerLine, detailLine: null };
  }
  return { headerLine, detailLine: citation };
}

interface SpecGlossaryPopoverProps {
  active: ActiveGlossaryPopover;
  theme: 'light' | 'dark';
  entityById: Map<string, Entity>;
  onCancelClose: () => void;
  onScheduleClose: (triggerId?: string, delayMs?: number) => void;
  onPinActive: () => void;
  onClose: () => void;
  onNavigateToEntity: (entityId: string) => void;
  onRegisterEl: (el: HTMLElement | null) => void;
}

function SpecGlossaryPopover({
  active,
  theme,
  entityById,
  onCancelClose,
  onScheduleClose,
  onPinActive,
  onClose,
  onNavigateToEntity,
  onRegisterEl,
}: SpecGlossaryPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [measuredHeight, setMeasuredHeight] = useState<number>(INITIAL_EST_HEIGHT);
  const [, setLayoutTick] = useState(0);

  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      popoverRef.current = node;
      onRegisterEl(node);
    },
    [onRegisterEl],
  );

  useEffect(() => () => onRegisterEl(null), [onRegisterEl]);

  useLayoutEffect(() => {
    const el = popoverRef.current;
    if (!el) return;
    const h = Math.ceil(el.getBoundingClientRect().height);
    if (h > 24 && Math.abs(h - measuredHeight) > 2) {
      setMeasuredHeight(h);
    }
  }, [active.triggerId, active.entry.id, active.pinned, measuredHeight]);

  // Reposition smoothly on scroll or viewport resize; close if anchor detaches or scrolls out of view.
  useEffect(() => {
    let rafId = 0;
    const scheduleReposition = (e?: Event) => {
      if (e && e.type === 'scroll' && e.target instanceof Node) {
        if (popoverRef.current?.contains(e.target)) return;
      }
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (!active.anchorEl.isConnected) {
          onClose();
          return;
        }
        const rect = active.anchorEl.getBoundingClientRect();
        const vh = window.innerHeight;
        if (!active.pinned && (rect.bottom < 0 || rect.top > vh)) {
          onClose();
          return;
        }
        setLayoutTick((n) => n + 1);
      });
    };

    window.addEventListener('resize', scheduleReposition);
    window.addEventListener('scroll', scheduleReposition, true);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleReposition);
      window.removeEventListener('scroll', scheduleReposition, true);
    };
  }, [active.anchorEl, active.pinned, onClose]);

  const geom = computePopoverGeometry(active.anchorEl, measuredHeight);
  const isDark = theme === 'dark';
  const entry = active.entry;
  const style = KIND_STYLE[entry.kind] ?? KIND_STYLE['protocol-concept'];
  const { headerLine, detailLine } = buildCitationLines(entry);

  const relatedEntities = useMemo(() => {
    const seen = new Set<string>();
    const list: Entity[] = [];
    const candidateIds = [
      ...entry.relatedEntityIds,
      ...(entry.ownerEntityId ? [entry.ownerEntityId] : []),
    ];
    for (const eid of candidateIds) {
      if (seen.has(eid)) continue;
      const ent = entityById.get(eid);
      if (ent) {
        seen.add(eid);
        list.push(ent);
        if (list.length >= 3) break;
      }
    }
    return list;
  }, [entry.relatedEntityIds, entry.ownerEntityId, entityById]);

  const showCanonicalAlias =
    !entry.matchedViaPrefix &&
    entry.term.trim().toLowerCase() !== active.matchedText.trim().toLowerCase();

  const showFullName =
    entry.fullName.trim().length > 0 &&
    entry.fullName.trim().toLowerCase() !== active.matchedText.trim().toLowerCase();

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={setRef}
      role="dialog"
      aria-label={`${active.matchedText}: ${entry.fullName}`}
      data-glossary-popover="true"
      data-glossary-popover-term={entry.term}
      data-glossary-popover-pinned={active.pinned ? 'true' : 'false'}
      data-glossary-popover-placement={geom.placement}
      onMouseEnter={onCancelClose}
      onMouseLeave={() => {
        if (!active.pinned) {
          onScheduleClose(active.triggerId, 160);
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        left: Math.round(geom.left),
        top: Math.round(geom.top),
        width: Math.round(geom.width),
        maxHeight: Math.round(geom.maxHeight),
      }}
      className={`z-[90] flex flex-col overflow-hidden rounded-xl border backdrop-blur-md transition-[opacity] duration-150 ${
        isDark
          ? 'border-slate-700/90 bg-[#0F172A]/[0.97] text-slate-100 shadow-[0_20px_50px_-12px_rgba(2,6,23,0.9)]'
          : 'border-slate-200/95 bg-white/[0.98] text-slate-900 shadow-[0_18px_42px_-12px_rgba(15,23,42,0.25)]'
      }`}
    >
      {/* Top kind-colored accent bar */}
      <div className="h-[2.5px] w-full shrink-0" style={{ backgroundColor: style.accentHex }} />

      <div className="space-y-2 overflow-y-auto px-3.5 py-2.5">
        {/* Top Row: Monospace token + Kind badge + Pin/Close controls */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span
                className={`break-words font-mono text-[12.5px] font-bold tracking-tight ${
                  isDark ? 'text-white' : 'text-slate-950'
                }`}
              >
                {active.matchedText}
              </span>
              {showCanonicalAlias && (
                <span
                  className={`font-mono text-[10px] font-medium ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  ({entry.term})
                </span>
              )}
            </div>

            {entry.matchedViaPrefix && (
              <div className="mt-1">
                <span
                  data-glossary-prefix-badge={entry.matchedViaPrefix}
                  className={`inline-flex items-center rounded border px-1.5 py-[1px] font-mono text-[9.5px] font-semibold ${
                    isDark
                      ? 'border-violet-400/35 bg-violet-500/15 text-violet-200'
                      : 'border-violet-500/30 bg-violet-50 text-violet-700'
                  }`}
                >
                  Family: {entry.matchedViaPrefix}-*
                </span>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <span
              className={`rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${
                isDark ? style.badgeDarkClass : style.badgeLightClass
              }`}
            >
              {style.badgeLabel}
            </span>

            {active.pinned ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close glossary definition"
                title="Close (Esc)"
                className={`inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md transition-colors ${
                  isDark
                    ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onPinActive}
                aria-label="Pin glossary definition"
                title="Pin definition (or click term)"
                className={`inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md transition-colors ${
                  isDark
                    ? 'text-slate-500 hover:bg-slate-800 hover:text-slate-200'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                }`}
              >
                <Pin className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Bold Full Name */}
        {showFullName && (
          <div
            className={`font-display text-[13px] font-semibold leading-snug ${
              isDark ? 'text-slate-50' : 'text-slate-900'
            }`}
          >
            {entry.fullName}
          </div>
        )}

        {/* Clear Meaning Prose */}
        <p
          className={`text-[12px] leading-relaxed ${
            isDark ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          {entry.meaning}
        </p>

        {/* Optional Mono Chip Box for Bits / Values */}
        {entry.bitsOrValues && entry.bitsOrValues.trim().length > 0 && (
          <div
            className={`break-words rounded-lg border px-2.5 py-1.5 font-mono text-[10.5px] leading-snug ${
              isDark
                ? 'border-slate-700/80 bg-slate-950/75 text-sky-200'
                : 'border-slate-200/90 bg-slate-50/95 text-slate-800'
            }`}
          >
            {entry.bitsOrValues}
          </div>
        )}

        {/* Footer: Spec Citation + Clickable Jump-to-Block Pills */}
        <div
          className={`space-y-2 border-t pt-2 ${
            isDark ? 'border-slate-800' : 'border-slate-100'
          }`}
        >
          <div
            className={`flex items-start gap-1.5 font-mono text-[10px] leading-snug ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            <BookOpen className="mt-0.5 h-3 w-3 shrink-0 opacity-75" />
            <div className="min-w-0 flex-1 space-y-0.5 break-words">
              <div className={isDark ? 'text-slate-300' : 'text-slate-600'}>
                {headerLine}
              </div>
              {detailLine && <div className="opacity-80">{detailLine}</div>}
            </div>
          </div>

          {relatedEntities.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <span
                className={`mr-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider ${
                  isDark ? 'text-slate-400' : 'text-slate-400'
                }`}
              >
                Jump to:
              </span>
              {relatedEntities.map((ent) => (
                <button
                  key={ent.id}
                  type="button"
                  data-glossary-jump-entity={ent.id}
                  onClick={() => onNavigateToEntity(ent.id)}
                  title={`Jump to block: ${ent.name}`}
                  className={`inline-flex max-w-full cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[9.5px] font-semibold transition-colors ${
                    isDark
                      ? 'border-sky-400/35 bg-sky-950/60 text-sky-200 hover:border-sky-400 hover:bg-sky-600 hover:text-white'
                      : 'border-blue-500/30 bg-blue-50 text-blue-700 hover:border-blue-500 hover:bg-blue-600 hover:text-white'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: ent.zoneColor || '#0284C7' }}
                  />
                  <span className="truncate">
                    {ent.shortLabel || ent.name}
                  </span>
                  <ArrowRight className="h-2.5 w-2.5 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function SpecRichText({
  text,
  contextEntityId = null,
  className,
  interactive = true,
  hoverOnly = false,
}: SpecRichTextProps) {
  const glossary = useSpecGlossary();
  const ownerId = useId();

  // Clean up any popover owned by this instance when unmounting or when the source prose changes.
  useEffect(() => {
    return () => {
      glossary?.clearIfOwner(ownerId);
    };
  }, [glossary?.clearIfOwner, ownerId, text]);

  const index = glossary?.index ?? null;

  const segments = useMemo(() => {
    if (!interactive || !index || !text) return null;
    return tokenizeSpecText(text, index, contextEntityId);
  }, [interactive, index, text, contextEntityId]);

  const hasMatches = useMemo(
    () => Boolean(segments && segments.some((seg) => seg.kind === 'term')),
    [segments],
  );

  if (!text) return null;

  if (!interactive || !glossary || !segments || !hasMatches) {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }

  const activeForOwner =
    glossary.activePopover?.ownerId === ownerId ? glossary.activePopover : null;

  const content = segments.map((seg, idx) => {
    if (seg.kind === 'text') {
      return <Fragment key={idx}>{seg.text}</Fragment>;
    }

    const triggerId = `${ownerId}:${idx}`;
    const style = KIND_STYLE[seg.entry.kind] ?? KIND_STYLE['protocol-concept'];
    const isActive = activeForOwner?.triggerId === triggerId;
    const isPinned = Boolean(isActive && activeForOwner?.pinned);

    const buildPayload = (anchorEl: HTMLElement) => ({
      triggerId,
      ownerId,
      matchedText: seg.matchedText,
      entry: seg.entry,
      anchorEl,
    });

    const keepTogether = !seg.text.includes(' ') && seg.text.length <= 24;
    const tokenClasses = `inline ${
      keepTogether ? 'whitespace-nowrap ' : ''
    }cursor-help rounded-[3px] px-[1.5px] -mx-[1.5px] underline decoration-dotted decoration-[1.25px] underline-offset-[3px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500/60 ${
      style.underlineClass
    } ${isActive ? style.activeClass : style.hoverClass}`;

    if (hoverOnly) {
      return (
        <span
          key={triggerId}
          data-glossary-term={seg.entry.term}
          data-glossary-matched={seg.matchedText}
          data-glossary-kind={seg.entry.kind}
          data-glossary-active={isActive ? 'hover' : undefined}
          onMouseEnter={(e) => glossary.openHover(buildPayload(e.currentTarget))}
          onMouseLeave={() => glossary.scheduleClose(triggerId)}
          className={tokenClasses}
        >
          {seg.text}
        </span>
      );
    }

    const handleClick = (e: MouseEvent<HTMLSpanElement>) => {
      e.stopPropagation();
      glossary.togglePin(buildPayload(e.currentTarget));
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLSpanElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        glossary.togglePin(buildPayload(e.currentTarget));
      }
    };

    return (
      <span
        key={triggerId}
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        aria-expanded={isActive}
        data-glossary-term={seg.entry.term}
        data-glossary-matched={seg.matchedText}
        data-glossary-kind={seg.entry.kind}
        data-glossary-active={isActive ? (isPinned ? 'pinned' : 'hover') : undefined}
        onMouseEnter={(e) => glossary.openHover(buildPayload(e.currentTarget))}
        onMouseLeave={() => glossary.scheduleClose(triggerId)}
        onFocus={(e) => glossary.openFocus(buildPayload(e.currentTarget))}
        onBlur={() => glossary.scheduleBlurClose(triggerId)}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={tokenClasses}
      >
        {seg.text}
      </span>
    );
  });

  return (
    <>
      {className ? <span className={className}>{content}</span> : content}
      {activeForOwner && (
        <SpecGlossaryPopover
          active={activeForOwner}
          theme={glossary.theme}
          entityById={glossary.entityById}
          onCancelClose={glossary.cancelClose}
          onScheduleClose={glossary.scheduleClose}
          onPinActive={glossary.pinActive}
          onClose={glossary.closePopover}
          onNavigateToEntity={glossary.navigateToEntity}
          onRegisterEl={glossary.registerPopoverEl}
        />
      )}
    </>
  );
}
