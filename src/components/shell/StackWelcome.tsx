import { useEffect } from 'react';
import { Globe, Layers, SlidersHorizontal, X } from 'lucide-react';

export interface StackWelcomeProps {
  isOpen: boolean;
  appTitle: string;
  entityCount: number;
  busCount: number;
  flowCount: number;
  layerCount: number;
  onExploreFullAtlas: () => void;
  onBuildCustomStack: () => void;
}

export function StackWelcome({
  isOpen,
  appTitle,
  entityCount,
  busCount,
  flowCount,
  layerCount,
  onExploreFullAtlas,
  onBuildCustomStack,
}: StackWelcomeProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onExploreFullAtlas();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onExploreFullAtlas]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      onClick={onExploreFullAtlas}
      role="dialog"
      aria-modal="true"
      aria-label="Choose how to explore the atlas"
      data-stack-welcome="true"
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-[#0F172A]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 pt-5 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
                {appTitle}
              </h2>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {entityCount} blocks · {busCount} interconnects · {flowCount} flows
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onExploreFullAtlas}
            aria-label="Dismiss welcome and explore full atlas"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Explore the complete unfiltered architecture map, or build your own custom stack
            across {layerCount} layers with live 3D datapath highlighting.
          </p>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={onExploreFullAtlas}
              data-welcome-full-atlas="true"
              className="group flex w-full items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-left text-white shadow-sm transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 dark:bg-slate-900/10">
                <Globe className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-display text-sm font-bold">
                  Explore Full Atlas
                </div>
                <div className="text-[11px] opacity-80">
                  All subsystems, buses, and technologies unfiltered (default)
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onBuildCustomStack}
              data-welcome-build-custom="true"
              className="group flex w-full items-center gap-3 rounded-xl border border-indigo-500/40 bg-indigo-50/70 px-4 py-3 text-left text-indigo-950 transition-colors hover:border-indigo-500 hover:bg-indigo-50 dark:border-indigo-400/40 dark:bg-indigo-950/40 dark:text-indigo-100 dark:hover:border-indigo-400 dark:hover:bg-indigo-950/70"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm dark:bg-indigo-500">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-display text-sm font-bold">
                  Build My Own Stack
                </div>
                <div className="text-[11px] text-indigo-800/85 dark:text-indigo-200/85">
                  Pick layer-by-layer choices and watch the 3D map adapt live
                </div>
              </div>
            </button>
          </div>

          <p className="pt-1 text-center text-[11px] text-slate-400 dark:text-slate-500">
            Switch between Full Atlas and Custom Stack anytime from the top bar.
          </p>
        </div>
      </div>
    </div>
  );
}
