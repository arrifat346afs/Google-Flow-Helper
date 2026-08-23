import { useCallback, useEffect, useRef, useState } from 'react';
import type { Browser } from '@wxt-dev/browser/src/gen/index';
import { typePromptAndPressEnter } from '../../src/lib/debugger-input';
import type {
  BatchProgress,
  DownloadScale,
  PersistedRunState,
  PromptOutcome,
  ScriptInjectedMessage,
} from '../../src/types/messages';


const STORAGE_KEY = 'runState';
const DOWNLOAD_SETTINGS_KEY = 'downloadSettings';
const GENERATION_TIMEOUT = 45_000;
const FLOW_URL = 'https://labs.google/fx/tools/flow';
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

async function findFlowTabs(log: (m: string) => void): Promise<number[]> {
  const tabs = await browser.tabs.query({});
  const matches = tabs.filter((candidate) => {
    const url = candidate.url ?? '';
    return candidate.id != null && (url === FLOW_URL || url.startsWith(`${FLOW_URL}/`));
  });
  log(
    matches.length > 0
      ? `found Flow tab(s): ${matches.map((t) => t.id).join(', ')}`
      : `no tab found at ${FLOW_URL}`,
  );
  return matches.map((t) => t.id as number);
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

  log('content script not responding - reloading Flow tab...');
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
  const [downloadScale, setDownloadScale] = useState<DownloadScale | 'off'>('1x');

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
    const listener = (
      message: ScriptInjectedMessage,
      sender: Browser.runtime.MessageSender,
    ) => {
      if (message?.type === 'script-injected') {
        logEvent(
          `content script came alive (source: ${message.source}, tab: ${sender.tab?.id ?? '?'}, frame: ${sender.frameId ?? '?'})`,
        );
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
    const tabIds = await findFlowTabs(logEvent);
    if (tabIds.length === 0) {
      logEvent('no Flow tab found for prompt input');
      return false;
    }

    let tabId: number | null = null;
    for (const candidate of tabIds) {
      if (await pingTab(candidate, logEvent, 1, 0)) {
        tabId = candidate;
        logEvent(`using tab ${candidate} (responds to ping)`);
        break;
      }
    }
    if (tabId === null) {
      tabId = tabIds[0] ?? null;
      logEvent(`no tab responds; using first tab ${tabId}`);
    }
    if (tabId === null) {
      logEvent('could not resolve a Flow tab');
      return false;
    }
    const targetTabId: number = tabId;

    if (!(await ensureContentScript(targetTabId, logEvent))) {
      logEvent(`could not reach content script on tab ${targetTabId}`);
      return false;
    }

    const focus = await browser.tabs
      .sendMessage(targetTabId, { type: 'focus-editor' })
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

    // Trusted path first: Flow's Slate editor ignores synthetic (untrusted)
    // key events, so submit only reliably fires via chrome.debugger input.
    try {
      await typePromptAndPressEnter(targetTabId, prompt);
      logEvent('prompt typed and submitted via trusted debugger input');
      return true;
    } catch (error) {
      logEvent(`debugger input failed: ${String(error)}; trying content-script typing`);
    }
    const result = await browser.tabs
      .sendMessage(targetTabId, { type: 'type-prompt', prompt })
      .catch((e) => {
        logEvent(`type-prompt threw: ${String(e)}`);
        return null;
      });
    if (result?.ok === true) {
      logEvent(`prompt typed via content script (${result.method})`);
      return true;
    }
    logEvent(`content-script typing failed: ${result?.error ?? 'no response'}`);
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
        if (downloadScale !== 'off') {
          const downloadTabIds = await findFlowTabs(logEvent);
          if (downloadTabIds.length > 0) {
            let downloadTabId: number | null = null;
            for (const candidate of downloadTabIds) {
              if (await pingTab(candidate, logEvent, 1, 0)) {
                downloadTabId = candidate;
                break;
              }
            }
            const target = downloadTabId ?? downloadTabIds[0] ?? 0;
            if (target === 0) {
              logEvent('download: no Flow tab found');
            } else {
              const result = await browser.tabs.sendMessage(target, {
                type: 'download-latest',
                scale: downloadScale,
              }).catch((error: unknown) => ({ ok: false, error: String(error) }));
              logEvent(result?.ok ? `downloaded latest image at ${downloadScale}` : `download failed: ${result?.error ?? 'unknown error'}`);
            }
          }
        }
      }
    } finally {
      busyRef.current = false;
    }
  }, [commit, downloadScale, runPromptInEditor]);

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
      const tabIds = await findFlowTabs(logEvent);
      if (tabIds.length === 0) {
        logEvent('check-editor: no Flow tab found');
        return false;
      }

      let tabId: number | null = null;
      for (const candidate of tabIds) {
        if (await pingTab(candidate, logEvent, 1, 0)) {
          tabId = candidate;
          break;
        }
      }
      tabId = tabId ?? tabIds[0] ?? null;
      if (tabId === null) {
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

  useEffect(() => {
    void browser.storage.local.get(DOWNLOAD_SETTINGS_KEY).then((stored) => {
      const value = stored[DOWNLOAD_SETTINGS_KEY];
      if (value === '1x' || value === '2x' || value === '4x' || value === 'off') setDownloadScale(value);
    });
  }, []);

  const updateDownloadScale = useCallback((scale: DownloadScale | 'off') => {
    setDownloadScale(scale);
    void browser.storage.local.set({ [DOWNLOAD_SETTINGS_KEY]: scale });
  }, []);

  return {
    progress,
    runPrompts: stateRef.current.prompts,
    running: stateRef.current.running,
    downloadScale,
    updateDownloadScale,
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
