import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Pause,
  Play,
  Route,
  Sliders,
  X,
} from 'lucide-react';
import { Flow } from '../../schema/atlas';
import { isStepVisible } from '../micro';

export interface StepScrubberProps {
  flow: Flow | null;
  stepIndex: number;
  isPlaying: boolean;
  playbackSpeed: 0.5 | 1 | 2;
  activeTriggerPath: string | null;
  paramValues: Record<string, string | boolean>;
  onStepChange: (index: number) => void;
  onTogglePlay: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onSpeedChange: (speed: 0.5 | 1 | 2) => void;
  onTriggerPathChange: (triggerPath: string | null) => void;
  onParamChange: (paramId: string, value: string | boolean) => void;
  onExitFlow: () => void;
}

const SPEED_OPTIONS: Array<0.5 | 1 | 2> = [0.5, 1, 2];

export function StepScrubber({
  flow,
  stepIndex,
  isPlaying,
  playbackSpeed,
  activeTriggerPath,
  paramValues,
  onStepChange,
  onTogglePlay,
  onPrevStep,
  onNextStep,
  onSpeedChange,
  onTriggerPathChange,
  onParamChange,
  onExitFlow,
}: StepScrubberProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  // Small screens: trigger-path / parameter row is collapsible to save height.
  const [showOptions, setShowOptions] = useState(false);

  const stepVisibility = useMemo(() => {
    if (!flow) return [];
    return flow.steps.map((step) =>
      isStepVisible(step, flow, activeTriggerPath, paramValues),
    );
  }, [flow, activeTriggerPath, paramValues]);

  if (!flow) return null;

  const currentStep = flow.steps[stepIndex] ?? flow.steps[0] ?? null;
  const hasOptions = flow.triggerPaths.length > 0 || flow.parameters.length > 0;
  const hoverStep =
    hoverIdx !== null && hoverIdx !== stepIndex ? flow.steps[hoverIdx] ?? null : null;

  return (
    <div className="pointer-events-auto z-30 mx-auto w-full max-w-5xl px-2 pb-2 sm:px-4 sm:pb-3">
      <div className="rounded-2xl border border-slate-200 bg-white/95 p-2 shadow-xl sm:p-3 backdrop-blur-md dark:border-slate-700/80 dark:bg-[#0F172A]/95">
        {/* Top Row: Flow Title, Transport Controls, Speed, Exit */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {/* Transport Buttons */}
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={onPrevStep}
                disabled={stepIndex <= 0}
                aria-label="Previous step"
                className="rounded-md p-1.5 text-slate-700 transition-colors hover:bg-white disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause flow playback' : 'Play flow'}
                className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={onNextStep}
                disabled={stepIndex >= flow.steps.length - 1}
                aria-label="Next step"
                className="rounded-md p-1.5 text-slate-700 transition-colors hover:bg-white disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Flow & Step Label */}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {flow.title}
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {stepIndex + 1}/{flow.steps.length}
                </span>
              </div>
              {hoverStep && hoverIdx !== null ? (
                <p className="truncate text-[11px] text-blue-700 dark:text-blue-300" aria-live="polite">
                  <span className="font-mono font-semibold tabular-nums">{hoverIdx + 1}.</span>{' '}
                  {hoverStep.title}
                </p>
              ) : (
                currentStep && (
                  <p className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                    {currentStep.title}
                  </p>
                )
              )}
            </div>
          </div>

          {/* Speed & Exit */}
          <div className="flex items-center gap-2">
            {hasOptions && (
              <button
                type="button"
                onClick={() => setShowOptions((v) => !v)}
                aria-expanded={showOptions}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium transition-colors sm:hidden ${
                  showOptions
                    ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <Sliders className="h-3 w-3" />
                <span>Options</span>
              </button>
            )}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900">
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onSpeedChange(spd)}
                  className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                    playbackSpeed === spd
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onExitFlow}
              aria-label="Exit active flow"
              title="Exit flow"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-rose-50 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Middle Row: Clickable Step Progress Dots/Pills + Branch Indicators */}
        <div
          className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {flow.steps.map((step, idx) => {
            const isActive = idx === stepIndex;
            const isVisited = idx < stepIndex;
            const visible = stepVisibility[idx] ?? true;
            const hasBranches = step.branches.length > 0;
            const patchCount = step.stateVisualPatches.length;

            return (
              <button
                key={step.id}
                type="button"
                onClick={() => onStepChange(idx)}
                onMouseEnter={() => setHoverIdx(idx)}
                onFocus={() => setHoverIdx(idx)}
                onBlur={() => setHoverIdx(null)}
                aria-label={`Step ${idx + 1}: ${step.title}`}
                aria-current={isActive ? 'step' : undefined}
                title={`${idx + 1}. ${step.title}${
                  hasBranches
                    ? ` | Branches: ${step.branches.map((b) => b.label).join(', ')}`
                    : ''
                }${patchCount > 0 ? ` | ${patchCount} state patch(es)` : ''}`}
                className={`group relative flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-mono tabular-nums transition-all shrink-0 ${
                  !visible ? 'opacity-40 border-dashed' : ''
                } ${
                  isActive
                    ? 'border-blue-500 bg-blue-600 font-semibold text-white shadow-sm'
                    : isVisited
                      ? 'border-blue-500/40 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-400/30 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span>{idx + 1}</span>
                {patchCount > 0 && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isActive ? 'bg-cyan-200' : 'bg-cyan-500'
                    }`}
                  />
                )}
                {hasBranches && (
                  <GitBranch
                    className={`h-2.5 w-2.5 ${
                      isActive ? 'text-amber-200' : 'text-amber-500'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Row: Trigger Path Selector + Interactive Parameter Pills */}
        {hasOptions && (
          <div
            className={`mt-2 flex-wrap items-center gap-2 border-t border-slate-100 pt-2 dark:border-slate-800 ${
              showOptions ? 'flex' : 'hidden'
            } sm:flex`}
          >
            {/* Trigger Paths */}
            {flow.triggerPaths.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Route className="h-3 w-3" />
                  <span>Path</span>
                </span>
                <button
                  type="button"
                  onClick={() => onTriggerPathChange(null)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    activeTriggerPath === null
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  All
                </button>
                {flow.triggerPaths.map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => onTriggerPathChange(tp)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      activeTriggerPath === tp
                        ? 'bg-cyan-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {tp}
                  </button>
                ))}
              </div>
            )}

            {/* Interactive Parameter Pills */}
            {flow.parameters.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Sliders className="h-3 w-3" />
                  <span>Params</span>
                </span>

                {flow.parameters.map((param) => {
                  const val =
                    param.id in paramValues
                      ? paramValues[param.id]
                      : param.defaultValue;

                  if (param.type === 'boolean') {
                    const boolVal = Boolean(val);
                    return (
                      <button
                        key={param.id}
                        type="button"
                        onClick={() => onParamChange(param.id, !boolVal)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                          boolVal
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                            : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <span>{param.label}:</span>
                        <span className="font-mono font-semibold">
                          {boolVal ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    );
                  }

                  const options = param.options ?? [];
                  return (
                    <div
                      key={param.id}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                    >
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        {param.label}:
                      </span>
                      {options.map((opt) => {
                        const isSelected = String(val) === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            title={opt.description ?? opt.label}
                            onClick={() => onParamChange(param.id, opt.value)}
                            className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                              isSelected
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
