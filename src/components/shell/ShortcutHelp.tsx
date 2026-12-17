import { useEffect } from 'react';
import { Keyboard } from 'lucide-react';
import { usePopover } from './usePopover';

const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

const SHORTCUTS: Array<{ keys: string[][]; label: string; note?: string }> = [
  { keys: [[IS_MAC ? '⌘' : 'Ctrl', 'K'], ['/']], label: 'Open search' },
  { keys: [['Space']], label: 'Play / pause flow', note: 'while a flow is active' },
  { keys: [['←'], ['→']], label: 'Previous / next step', note: 'while a flow is active' },
  {
    keys: [['Esc']],
    label: 'Close dialog → exit flow → clear selection → zoom out',
  },
  { keys: [['?']], label: 'Toggle this help' },
];

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="inline-flex min-w-[1.5rem] items-center justify-center rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 shadow-[0_1px_0_rgba(15,23,42,0.12)] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
      {children}
    </kbd>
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
          className="fixed left-3 right-3 z-50 mt-2 rounded-xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-[#0F172A] sm:absolute sm:left-auto sm:right-0 sm:w-80"
        >
          <div className="mb-2 font-display text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Keyboard shortcuts
          </div>
          <ul className="space-y-2">
            {SHORTCUTS.map((s) => (
              <li key={s.label} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-800 dark:text-slate-100">{s.label}</div>
                  {s.note && (
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">{s.note}</div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1 text-[10px] text-slate-400">
                  {s.keys.map((combo, ci) => (
                    <span key={ci} className="flex items-center gap-0.5">
                      {ci > 0 && <span className="px-0.5">or</span>}
                      {combo.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 border-t border-slate-200 pt-2 text-[11px] leading-snug text-slate-600 dark:border-slate-800 dark:text-slate-300">
            Mouse: click a block to inspect it, double-click a zone to drill in, scroll/drag to
            pan &amp; zoom the canvas.
          </p>
        </div>
      )}
    </div>
  );
}
