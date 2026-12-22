import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  buildSpecGlossaryIndex,
  type ResolvedGlossaryEntry,
  type SpecGlossaryIndex,
} from '../../lib/specGlossary';
import type { ThemeMode } from '../../lib/theme';
import type { AtlasDataset, Entity } from '../../schema/atlas';

export interface ActiveGlossaryPopover {
  /** Unique key identifying the hovered/pinned token occurrence. */
  triggerId: string;
  /** Unique ID of the owning SpecRichText instance for unmount cleanup. */
  ownerId: string;
  /** Exact surface text matched in prose (e.g. a requirement ID or register field token). */
  matchedText: string;
  /** Resolved glossary metadata. */
  entry: ResolvedGlossaryEntry;
  /** Trigger element to anchor the portal popover against. */
  anchorEl: HTMLElement;
  /** True when the user clicked/tapped or pressed Enter/Space to pin open. */
  pinned: boolean;
}

export interface OpenGlossaryPopoverPayload {
  triggerId: string;
  ownerId: string;
  matchedText: string;
  entry: ResolvedGlossaryEntry;
  anchorEl: HTMLElement;
}

export interface SpecGlossaryContextValue {
  index: SpecGlossaryIndex;
  entityById: Map<string, Entity>;
  theme: ThemeMode;
  activePopover: ActiveGlossaryPopover | null;
  openHover: (payload: OpenGlossaryPopoverPayload) => void;
  openFocus: (payload: OpenGlossaryPopoverPayload) => void;
  togglePin: (payload: OpenGlossaryPopoverPayload) => void;
  pinActive: () => void;
  scheduleClose: (triggerId?: string, delayMs?: number) => void;
  scheduleBlurClose: (triggerId: string) => void;
  cancelClose: () => void;
  closePopover: () => void;
  clearIfOwner: (ownerId: string) => void;
  registerPopoverEl: (el: HTMLElement | null) => void;
  navigateToEntity: (entityId: string) => void;
}

const SpecGlossaryContext = createContext<SpecGlossaryContextValue | null>(null);

export interface SpecGlossaryProviderProps {
  dataset: AtlasDataset;
  theme: ThemeMode;
  onNavigateToEntity?: (entityId: string) => void;
  children: ReactNode;
}

const HOVER_OPEN_FRESH_DELAY_MS = 100;
const HOVER_OPEN_SWITCH_DELAY_MS = 60;
const HOVER_CLOSE_DEFAULT_DELAY_MS = 240;

export function SpecGlossaryProvider({
  dataset,
  theme,
  onNavigateToEntity,
  children,
}: SpecGlossaryProviderProps) {
  const index = useMemo(() => buildSpecGlossaryIndex(dataset), [dataset]);

  const entityById = useMemo(
    () => new Map<string, Entity>(dataset.entities.map((e) => [e.id, e])),
    [dataset.entities],
  );

  const [activePopover, setActivePopover] = useState<ActiveGlossaryPopover | null>(null);
  const activeRef = useRef<ActiveGlossaryPopover | null>(null);
  activeRef.current = activePopover;

  const popoverElRef = useRef<HTMLElement | null>(null);
  const hoverOpenTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const blurCloseTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    if (blurCloseTimerRef.current !== null) {
      window.clearTimeout(blurCloseTimerRef.current);
      blurCloseTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const closePopover = useCallback(() => {
    clearTimers();
    setActivePopover(null);
  }, [clearTimers]);

  const cancelClose = useCallback(() => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    if (blurCloseTimerRef.current !== null) {
      window.clearTimeout(blurCloseTimerRef.current);
      blurCloseTimerRef.current = null;
    }
  }, []);

  const openHover = useCallback(
    (payload: OpenGlossaryPopoverPayload) => {
      cancelClose();
      if (hoverOpenTimerRef.current !== null) {
        window.clearTimeout(hoverOpenTimerRef.current);
        hoverOpenTimerRef.current = null;
      }

      const current = activeRef.current;
      // Never steal focus from a pinned popover on casual pointer hover over another term.
      if (current?.pinned) {
        return;
      }
      if (current?.triggerId === payload.triggerId) {
        return;
      }

      const delay = current ? HOVER_OPEN_SWITCH_DELAY_MS : HOVER_OPEN_FRESH_DELAY_MS;
      hoverOpenTimerRef.current = window.setTimeout(() => {
        hoverOpenTimerRef.current = null;
        if (activeRef.current?.pinned) return;
        if (!payload.anchorEl.isConnected) return;
        setActivePopover({ ...payload, pinned: false });
      }, delay);
    },
    [cancelClose],
  );

  const openFocus = useCallback(
    (payload: OpenGlossaryPopoverPayload) => {
      clearTimers();
      const current = activeRef.current;
      if (current?.triggerId === payload.triggerId) {
        return;
      }
      if (!payload.anchorEl.isConnected) return;
      setActivePopover({ ...payload, pinned: false });
    },
    [clearTimers],
  );

  const togglePin = useCallback(
    (payload: OpenGlossaryPopoverPayload) => {
      clearTimers();
      const current = activeRef.current;
      if (current?.triggerId === payload.triggerId && current.pinned) {
        setActivePopover(null);
        return;
      }
      if (!payload.anchorEl.isConnected) return;
      setActivePopover({ ...payload, pinned: true });
    },
    [clearTimers],
  );

  const pinActive = useCallback(() => {
    cancelClose();
    setActivePopover((prev) => (prev ? { ...prev, pinned: true } : null));
  }, [cancelClose]);

  const scheduleClose = useCallback(
    (triggerId?: string, delayMs = HOVER_CLOSE_DEFAULT_DELAY_MS) => {
      if (hoverOpenTimerRef.current !== null) {
        window.clearTimeout(hoverOpenTimerRef.current);
        hoverOpenTimerRef.current = null;
      }
      const current = activeRef.current;
      if (!current || current.pinned) return;
      if (triggerId && current.triggerId !== triggerId) return;

      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current);
      }
      const expectedId = triggerId ?? current.triggerId;
      hoverCloseTimerRef.current = window.setTimeout(() => {
        hoverCloseTimerRef.current = null;
        setActivePopover((prev) => {
          if (!prev || prev.pinned) return prev;
          if (prev.triggerId !== expectedId) return prev;
          return null;
        });
      }, delayMs);
    },
    [],
  );

  const scheduleBlurClose = useCallback((triggerId: string) => {
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (blurCloseTimerRef.current !== null) {
      window.clearTimeout(blurCloseTimerRef.current);
    }
    blurCloseTimerRef.current = window.setTimeout(() => {
      blurCloseTimerRef.current = null;
      const activeEl = document.activeElement;
      if (activeEl && popoverElRef.current?.contains(activeEl)) {
        return;
      }
      setActivePopover((prev) => {
        if (!prev || prev.pinned) return prev;
        if (prev.triggerId !== triggerId) return prev;
        return null;
      });
    }, 90);
  }, []);

  const clearIfOwner = useCallback(
    (ownerId: string) => {
      if (activeRef.current?.ownerId === ownerId) {
        clearTimers();
        setActivePopover(null);
      }
    },
    [clearTimers],
  );

  const registerPopoverEl = useCallback((el: HTMLElement | null) => {
    popoverElRef.current = el;
  }, []);

  const navigateToEntity = useCallback(
    (entityId: string) => {
      closePopover();
      onNavigateToEntity?.(entityId);
    },
    [closePopover, onNavigateToEntity],
  );

  // Close on Escape (capture phase so we never trigger app-level Escape like exiting a flow)
  // and on pointerdown outside both the popover card and its anchor token.
  useEffect(() => {
    if (!activePopover) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        const anchor = activeRef.current?.anchorEl;
        const wasPinned = activeRef.current?.pinned ?? false;
        closePopover();
        if (wasPinned && anchor?.isConnected && anchor.tabIndex >= 0) {
          anchor.focus({ preventScroll: true });
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverElRef.current?.contains(target)) return;
      if (activeRef.current?.anchorEl.contains(target)) return;
      closePopover();
    };

    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [activePopover, closePopover]);

  const value = useMemo<SpecGlossaryContextValue>(
    () => ({
      index,
      entityById,
      theme,
      activePopover,
      openHover,
      openFocus,
      togglePin,
      pinActive,
      scheduleClose,
      scheduleBlurClose,
      cancelClose,
      closePopover,
      clearIfOwner,
      registerPopoverEl,
      navigateToEntity,
    }),
    [
      index,
      entityById,
      theme,
      activePopover,
      openHover,
      openFocus,
      togglePin,
      pinActive,
      scheduleClose,
      scheduleBlurClose,
      cancelClose,
      closePopover,
      clearIfOwner,
      registerPopoverEl,
      navigateToEntity,
    ],
  );

  return (
    <SpecGlossaryContext.Provider value={value}>
      {children}
    </SpecGlossaryContext.Provider>
  );
}

/**
 * Access the active Spec Glossary index and popover controller.
 * Returns `null` when rendered outside `<SpecGlossaryProvider>` so components degrade cleanly.
 */
export function useSpecGlossary(): SpecGlossaryContextValue | null {
  return useContext(SpecGlossaryContext);
}
