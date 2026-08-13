import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BatchProgress,
  PersistedRunState,
  PromptOutcome,
  ScriptInjectedMessage,
} from '../../src/types/messages';
import { typePromptAndPressEnter } from '../../src/lib/debugger-input';

const STORAGE_KEY = 'runState';
const GENERATION_TIMEOUT = 45_000;
const FLOW_URL = 'https://labs.google/fx/tools/flow/*';
const CONTENT_SCRIPT_FILE = 'flow-helper-inject.js' as unknown as Extract<
  import('wxt/browser').PublicPath,
  `${string}.js`
>;
const LOG_PREFIX = '[Google Flow Helper]';

interface RunState {
  prompts: string[];
  index: number;
  results: Record<number, PromptOutcome>;
  paused: boolean;
  running: boolean;
}

export interface LogEvent {
  id: number;
  time: string;
  message: string;
}

function emptyState(): RunState {
  return { prompts: [], index: 0, results: {}, paused: false, running: false };
}

function toProgress(state: RunState): BatchProgress {
  return {
    index: state.index,
    completed: Object.keys(state.results).length,
    total: state.prompts.length,
    results: state.results,
    paused: state.paused,
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function findFlowTab(log: (m: string) => void): Promise<number | null> {
  const tabs = await browser.tabs.query({ url: FLOW_URL });
  const tab = tabs.find((t) => t.id != null);
  if (tab == null) {
    log(`no tab found at ${FLOW_URL}`);
  } else {
    log(`found Flow tab ${tab.id}`);
  }
  return tab?.id ?? null;
}

async function pingTab(tabId: number, log: (m: string) => void, attempts = 3, gapMs = 300): Promise<boolean> {
  for (let i = 1; i <= attempts; i++) {
    if (i > 1) await sleep(gapMs);
    try {
      const response = await browser.tabs.sendMessage(tabId, { type: 'ping' });
      if (response?.ok === true) return true;
      log(`ping ${i}/${attempts} resolved but not ok: ${JSON.stringify(response)}`);
    } catch (error) {
      log(`ping ${i}/${attempts} threw: ${String(error)}`);
    }
  }
  return false;
}

async function waitForTabLoaded(tabId: number, log: (m: string) => void): Promise<void> {
  for (let i = 0; i < 30; i++) {
    const tab = await browser.tabs.get(tabId);
    if (tab.status === 'complete') {
      log('tab finished loading');
      return;
    }
    await sleep(500);
  }
  log('timed out waiting for tab to load');
}

async function ensureContentScript(tabId: number, log: (m: string) => void): Promise<boolean> {
  if (await pingTab(tabId, log)) {
    log('ping ok - content script already alive');
    return true;
  }

  try {
    log(`injecting flow-helper-inject.js on tab ${tabId}...`);
    const results = await browser.scripting.executeScript({
      target: { tabId },
      files: [CONTENT_SCRIPT_FILE],
    });
    log(`executeScript ok, ${results.length} injection result(s)`);
  } catch (error) {
    log(`injection failed: ${String(error)}`);
    return false;
  }

  if (await pingTab(tabId, log)) {
    log('post-inject ping ok');
    return true;
  }

  log('post-inject ping failed - reloading Flow tab to clear stale scripts...');
  try {
    await browser.tabs.reload(tabId);
    await waitForTabLoaded(tabId, log);
    if (await pingTab(tabId, log)) {
      log('ping ok after reload (manifest content script injected)');
      return true;
    }
    log('ping still failing after reload');
  } catch (error) {
    log(`reload failed: ${String(error)}`);
  }
  return false;
}

export function useBatchRunner() {
  const stateRef = useRef<RunState>(emptyState());
  const busyRef = useRef(false);
  const nextLogIdRef = useRef(1);
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const [checkPending, setCheckPending] = useState(false);
  const [events, setEvents] = useState<LogEvent[]>([]);

  const logEvent = useCallback((message: string) => {
    const event: LogEvent = {
      id: nextLogIdRef.current++,
      time: new Date().toLocaleTimeString(),
      message,
    };
    console.log(`${LOG_PREFIX} ${message}`);
    setEvents((prev) => [...prev.slice(-199), event]);
  }, []);

  const clearEvents = useCallback(() => {
    nextLogIdRef.current = 1;
    setEvents([]);
  }, []);

  useEffect(() => {
    const listener = (message: ScriptInjectedMessage) => {
      if (message?.type === 'script-injected') {
        logEvent(`content script came alive (source: ${message.source})`);
      }
    };
    browser.runtime.onMessage.addListener(listener);
    return () => browser.runtime.onMessage.removeListener(listener);
  }, [logEvent]);

  const commit = useCallback((next: RunState) => {
    stateRef.current = next;
    setProgress(next.prompts.length === 0 ? null : toProgress(next));
    const persisted: PersistedRunState = {
      prompts: next.prompts,
      index: next.index,
      results: next.results,
      paused: next.paused,
    };
    void browser.storage.local.set({ [STORAGE_KEY]: persisted });
  }, []);

  const runPromptInEditor = useCallback(async (prompt: string): Promise<boolean> => {
    logEvent(`typing: "${prompt.slice(0, 40)}..."`);
    const tabId = await findFlowTab(logEvent);
    if (tabId == null) {
      logEvent('no Flow tab found for prompt input');
      return false;
    }

    if (!(await ensureContentScript(tabId, logEvent))) {
      logEvent(`could not reach content script on tab ${tabId}`);
      return false;
    }

    const focus = await browser.tabs
      .sendMessage(tabId, { type: 'focus-editor' })
      .catch((e) => {
        logEvent(`focus-editor threw: ${String(e)}`);
        return null;
      });
    if (focus?.ok !== true) {
      logEvent(`focus-editor: could not focus the editor (${focus?.error ?? 'no response'})`);
    } else {
      logEvent('focus-editor: editor focused');
    }
    await sleep(300);

    try {
      await typePromptAndPressEnter(tabId, prompt);
      logEvent('prompt typed via debugger');
      return true;
    } catch (error) {
      logEvent(`debugger typing failed: ${String(error)}`);
    }

    logEvent('falling back to content-script type-prompt...');
    const fallback = await browser.tabs
      .sendMessage(tabId, { type: 'type-prompt', prompt })
      .catch((e) => {
        logEvent(`type-prompt threw: ${String(e)}`);
        return null;
      });
    if (fallback?.ok === true) {
      logEvent(`prompt typed via content script (${fallback.method})`);
      return true;
    }
    logEvent(`content-script typing failed: ${fallback?.error ?? 'no response'}`);
    return false;
  }, [logEvent]);

  const runNext = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;

    try {
      while (true) {
        const state = stateRef.current;
        if (!state.running || state.paused) break;
        if (state.index >= state.prompts.length) {
          logEvent('batch complete');
          commit({ ...state, running: false });
          break;
        }

        const prompt = state.prompts[state.index]!.trim();

        if (prompt.length === 0) {
          logEvent(`prompt ${state.index + 1} skipped (empty)`);
          commit({
            ...state,
            results: { ...state.results, [state.index]: 'skipped' },
            index: state.index + 1,
          });
          continue;
        }

        logEvent(`prompt ${state.index + 1}/${state.prompts.length}: "${prompt.slice(0, 40)}..."`);
        const ok = await runPromptInEditor(prompt);
        logEvent(`prompt ${state.index + 1} ${ok ? 'done' : 'failed'}`);

        const after = stateRef.current;
        if (!after.running || after.paused) break;

        commit({
          ...after,
          results: { ...after.results, [after.index]: ok ? 'done' : 'failed' },
          index: after.index + 1,
        });

        logEvent(`waiting ${GENERATION_TIMEOUT / 1000}s before next prompt`);
        await sleep(GENERATION_TIMEOUT);
      }
    } finally {
      busyRef.current = false;
    }
  }, [commit, runPromptInEditor]);

  const start = useCallback(
    (prompts: string[]) => {
      logEvent(`starting batch with ${prompts.length} prompts`);
      commit({ prompts, index: 0, results: {}, paused: false, running: true });
      void runNext();
    },
    [logEvent, commit, runNext]
  );

  const pause = useCallback(() => {
    const state = stateRef.current;
    logEvent('paused');
    commit({ ...state, paused: true });
  }, [logEvent, commit]);

  const resume = useCallback(() => {
    const state = stateRef.current;
    logEvent(`resumed at prompt ${state.index + 1}`);
    commit({ ...state, paused: false, running: true });
    void runNext();
  }, [logEvent, commit, runNext]);

  const stop = useCallback(() => {
    logEvent('stopped');
    commit(emptyState());
    void browser.storage.local.remove(STORAGE_KEY);
  }, [logEvent, commit]);

  const checkEditor = useCallback(async (): Promise<boolean> => {
    setCheckPending(true);
    try {
      const tabId = await findFlowTab(logEvent);
      if (tabId == null) {
        logEvent('check-editor: no Flow tab found');
        return false;
      }

      if (!(await ensureContentScript(tabId, logEvent))) {
        logEvent('check-editor: content script unreachable');
        return false;
      }

      const response = await browser.tabs
        .sendMessage(tabId, { type: 'check-editor' })
        .catch((e) => {
          logEvent(`check-editor threw: ${String(e)}`);
          return null;
        });

      logEvent(`check-editor: ${response?.ok ? 'editor found and highlighted' : response?.error ?? 'editor not found'}`);
      return response?.ok === true;
    } finally {
      setCheckPending(false);
    }
  }, [logEvent]);

  const testInput = useCallback(async (): Promise<boolean> => {
    logEvent('test-input: typing a test prompt');
    return runPromptInEditor('Hello from Google Flow Helper');
  }, [runPromptInEditor]);

  useEffect(() => {
    void (async () => {
      const stored = await browser.storage.local.get(STORAGE_KEY);
      const state = stored[STORAGE_KEY] as PersistedRunState | undefined;

      if (state && state.prompts.length > 0 && state.index < state.prompts.length) {
        commit({
          prompts: state.prompts,
          index: state.index,
          results: state.results,
          paused: state.paused,
          running: false,
        });
      }
    })();
  }, [commit]);

  return {
    progress,
    runPrompts: stateRef.current.prompts,
    running: stateRef.current.running,
    start,
    pause,
    resume,
    stop,
    checkEditor,
    checkPending,
    testInput,
    events,
    clearEvents,
  };
}
