import type {
  ChromeDebuggerWithEvents,
  DebuggerTarget,
  TabId,
} from '../types/debugger';

// The WebExtension `browser` polyfill has no `debugger` namespace; Chrome's
// `chrome.debugger` global is the only way to send trusted input events.
declare const chrome: { debugger: ChromeDebuggerWithEvents };

const VERSION = '1.3';
const CTRL_MODIFIER = 2;

interface KeyEventParams {
  type: 'rawKeyDown' | 'keyUp';
  key: string;
  code: string;
  windowsVirtualKeyCode: number;
  nativeVirtualKeyCode: number;
  modifiers?: number;
}

async function dispatchKey(
  tabId: TabId,
  params: Omit<KeyEventParams, 'type'>,
): Promise<void> {
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    ...params,
  });
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
    type: 'keyUp',
    ...params,
  });
}

function sleep(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
}

// Ctrl+A then Backspace clears the focused editor through the page's own
// input handlers, so no stale text survives between prompts.
export async function clearEditor(tabId: TabId): Promise<void> {
  await dispatchKey(tabId, {
    key: 'a',
    code: 'KeyA',
    windowsVirtualKeyCode: 65,
    nativeVirtualKeyCode: 65,
    modifiers: CTRL_MODIFIER,
  });
  await sleep(120);
  await dispatchKey(tabId, {
    key: 'Backspace',
    code: 'Backspace',
    windowsVirtualKeyCode: 8,
    nativeVirtualKeyCode: 8,
  });
  await sleep(120);
}

// Input.insertText behaves like real typed text for Slate/contenteditable.
export async function insertPromptText(tabId: TabId, prompt: string): Promise<void> {
  await chrome.debugger.sendCommand({ tabId }, 'Input.insertText', {
    text: prompt,
  });
  await sleep(500);
}

export async function pressEnter(tabId: TabId): Promise<void> {
  await dispatchKey(tabId, {
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
}

// Attach -> clear -> insert -> Enter -> detach. The attach/detach pairing must
// stay in this file so a failed command can never leave the tab attached.
export async function typePromptAndPressEnter(tabId: TabId, prompt: string): Promise<void> {
  await chrome.debugger.attach({ tabId }, VERSION);

  try {
    await clearEditor(tabId);
    await insertPromptText(tabId, prompt);
    await pressEnter(tabId);
  } finally {
    try {
      await chrome.debugger.detach({ tabId });
    } catch {
      // Ignore detach failures; the tab may already have detached.
    }
  }
}
