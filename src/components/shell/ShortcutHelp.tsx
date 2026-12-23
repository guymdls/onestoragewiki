import { useEffect } from 'react';
import { Keyboard } from 'lucide-react';
import { usePopover } from './usePopover';

const IS_MAC =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

interface ShortcutItem {
  keys: string[][];
  separator?: string;
  label: string;
  note?: string;
}

const NAVIGATION_SHORTCUTS: readonly ShortcutItem[] = [
  {
    keys: [
      ['Alt', '←'],
      ['Alt', '→'],
    ],
    separator: '/',
    label: 'Back / Forward',
    note: 'retrace navigation history',
  },
  { keys: [['F']], label: 'Focus selection', note: 'center selected block in viewport' },
  { keys: [['0']], label: 'Fit unified architecture', note: 'frame complete architecture sheet' },
  { keys: [['R']], label: 'Reset view', note: 'fit unified architecture, clear lens/trace/flow & camera' },
  { keys: [['L']], label: 'Toggle Legend', note: 'expand or collapse canvas legend' },
  { keys: [['Backspace']], label: 'Up one level', note: 'return to parent assembly' },
  {
    keys: [['Esc']],
    label: 'Clear lens/trace or step up',
    note: 'dialog → flow → lens → selection → zoom out',
  },
];

const GENERAL_SHORTCUTS: readonly ShortcutItem[] = [
  { keys: [[IS_MAC ? '⌘' : 'Ctrl', 'K'], ['/']], label: 'Open search' },
  { keys: [['Space']], label: 'Play / pause flow', note: 'while a flow is active' },
  { keys: [['←'], ['→']], separator: '/', label: 'Previous / next step', note: 'while a flow is active' },
  { keys: [['?']], label: 'Toggle this help' },
];

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="inline-flex min-w-[1.45rem] items-center justify-center rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-slate-700 shadow-[0_1px_0_rgba(15,23,42,0.12)] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
      {children}
    </kbd>
  );
}

function ShortcutList({ items }: { items: readonly ShortcutItem[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((s) => (
        <li key={s.label} className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-800 dark:text-slate-100">{s.label}</div>
            {s.note && (
              <div className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                {s.note}
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1 pt-0.5 text-[10px] text-slate-400">
            {s.keys.map((combo, ci) => (
              <span key={ci} className="flex items-center gap-0.5">
                {ci > 0 && <span className="px-0.5">{s.separator ?? 'or'}</span>}
                {combo.map((k, ki) => (
                  <span key={`${k}-${ki}`} className="flex items-center gap-0.5">
                    {ki > 0 && <span className="text-[9px] text-slate-400">+</span>}
                    <Kbd>{k}</Kbd>
                  </span>
                ))}
              </span>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Keyboard shortcut help: "?" button + popover, also toggled by the "?" key. */
export function ShortcutHelpPopover({ className = '' }: { className?: string }) {
  const { open, toggle, setOpen, ref } = usePopover<HTMLDivElement>();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '?') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts (?)"
        className={`inline-flex items-center justify-center rounded-lg border p-1.5 transition-colors ${
          open
            ? 'border-slate-400 bg-slate-100 text-slate-900 dark:border-slate-500 dark:bg-slate-800 dark:text-white'
            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
        }`}
      >
        <Keyboard className="h-4 w-4" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Keyboard shortcuts"
          className="fixed left-3 right-3 z-50 mt-2 max-h-[78vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-[#0F172A] sm:absolute sm:left-auto sm:right-0 sm:w-[356px]"
        >
          <div className="mb-2 font-display text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Navigation &amp; Canvas
          </div>
          <ShortcutList items={NAVIGATION_SHORTCUTS} />

          <div className="mt-3 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
            <div className="mb-2 font-display text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Search &amp; Guided Flows
            </div>
            <ShortcutList items={GENERAL_SHORTCUTS} />
          </div>

          <p className="mt-3 border-t border-slate-200 pt-2 text-[11px] leading-snug text-slate-600 dark:border-slate-800 dark:text-slate-300">
            Mouse: click a block to trace I/O &amp; inspect, click a region jump pill to focus,
            scroll/drag to pan &amp; zoom the canvas.
          </p>
        </div>
      )}
    </div>
  );
}
