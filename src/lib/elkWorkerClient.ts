/**
 * Drop-in replacement for `elkjs/lib/elk.bundled.js` that runs ELK layout in a
 * Web Worker so the 1.6 MB GWT layout engine is parsed and executed off the
 * main thread (and never lands in the main JS bundle).
 *
 * vite.config.ts aliases `elkjs/lib/elk.bundled.js` to this module for app
 * builds, so layout code keeps its normal `import ELK from 'elkjs/lib/elk.bundled.js'`.
 *
 * Robustness: if Workers are unavailable, the worker script fails to load, or
 * it does not answer within WORKER_BOOT_TIMEOUT_MS, we fall back to running the
 * same engine on the main thread (lazy-loaded chunk, only fetched on failure).
 */
import ElkApi from 'elkjs/lib/elk-api.js';
import type { ELK as ElkInterface, ElkLayoutArguments, ElkNode } from 'elkjs/lib/elk-api';
import elkWorkerUrl from 'elkjs/lib/elk-worker.min.js?url';

type ElkEngine = Pick<ElkInterface, 'layout'>;

type ElkApiCtor = new (options: {
  workerFactory: (url?: string) => Worker;
  defaultLayoutOptions?: Record<string, string>;
}) => ElkInterface;

const ElkApiClass = ElkApi as unknown as ElkApiCtor;

const WORKER_BOOT_TIMEOUT_MS = 20_000;

let sharedEngine: Promise<ElkEngine> | null = null;

function createWorkerEngine(): Promise<ElkEngine> {
  return new Promise<ElkEngine>((resolve, reject) => {
    if (typeof Worker === 'undefined') {
      reject(new Error('Web Workers are not available'));
      return;
    }

    let worker: Worker;
    try {
      worker = new Worker(elkWorkerUrl);
    } catch (err) {
      reject(err);
      return;
    }

    let settled = false;
    const fail = (reason: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      worker.removeEventListener('error', onError);
      worker.terminate();
      reject(reason);
    };
    const onError = (event: ErrorEvent) => {
      event.preventDefault();
      fail(new Error(`ELK worker failed to load: ${event.message || 'unknown error'}`));
    };
    const timer = window.setTimeout(
      () => fail(new Error('ELK worker boot timed out')),
      WORKER_BOOT_TIMEOUT_MS,
    );

    worker.addEventListener('error', onError);

    const engine = new ElkApiClass({ workerFactory: () => worker });
    // A cheap round-trip proves the worker script loaded and is responsive.
    engine
      .knownLayoutAlgorithms()
      .then(() => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        worker.removeEventListener('error', onError);
        resolve(engine);
      })
      .catch(fail);
  });
}

async function createMainThreadEngine(): Promise<ElkEngine> {
  const mod = (await import('elkjs/lib/elk-worker.min.js')) as unknown as Record<
    string,
    unknown
  > & { default?: Record<string, unknown> | (new () => Worker) };
  const FakeWorker = (mod.Worker ??
    (typeof mod.default === 'function' ? mod.default : mod.default?.Worker)) as
    | (new (url?: string) => Worker)
    | undefined;
  if (typeof FakeWorker !== 'function') {
    throw new Error('ELK main-thread fallback could not be initialised');
  }
  return new ElkApiClass({ workerFactory: (url) => new FakeWorker(url) });
}

function getEngine(): Promise<ElkEngine> {
  if (!sharedEngine) {
    sharedEngine = createWorkerEngine().catch((err) => {
      console.warn('[elk] falling back to main-thread layout:', err);
      return createMainThreadEngine();
    });
    // If even the fallback fails, allow a later retry instead of caching the failure.
    sharedEngine.catch(() => {
      sharedEngine = null;
    });
  }
  return sharedEngine;
}

/** Start booting the layout worker early (e.g. right after first paint). */
export function warmUpElk(): void {
  void getEngine();
}

/**
 * Minimal ELK-compatible class. All instances share one worker; the engine is
 * created lazily on the first `layout()` call (or `warmUpElk()`).
 */
export default class ELK {
  private readonly defaultLayoutOptions: Record<string, string> | undefined;

  constructor(options?: { defaultLayoutOptions?: Record<string, string> }) {
    this.defaultLayoutOptions = options?.defaultLayoutOptions;
  }

  async layout(graph: ElkNode, args?: ElkLayoutArguments): Promise<ElkNode> {
    const engine = await getEngine();
    const layoutArgs: ElkLayoutArguments | undefined =
      args ?? (this.defaultLayoutOptions ? { layoutOptions: this.defaultLayoutOptions } : undefined);
    return engine.layout(graph, layoutArgs);
  }
}
