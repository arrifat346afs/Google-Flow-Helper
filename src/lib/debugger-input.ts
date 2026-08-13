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

function target(tabId: TabId): DebuggerTarget {
  return { tabId };
}

async function dispatchKey(tabId: TabId, params: KeyEventParams) {
  await chrome.debugger.sendCommand(target(tabId), 'Input.dispatchKeyEvent', {
    ...params,
  });
}

async function pressKey(
  tabId: TabId,
  params: Omit<KeyEventParams, 'type'>
) {
  await dispatchKey(tabId, { ...params, type: 'rawKeyDown' });
  await dispatchKey(tabId, { ...params, type: 'keyUp' });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function clearEditor(tabId: TabId) {
  await pressKey(tabId, {
    key: 'a',
    code: 'KeyA',
    windowsVirtualKeyCode: 65,
    nativeVirtualKeyCode: 65,
    modifiers: CTRL_MODIFIER,
  });
  await sleep(120);
  await pressKey(tabId, {
    key: 'Backspace',
    code: 'Backspace',
    windowsVirtualKeyCode: 8,
    nativeVirtualKeyCode: 8,
  });
  await sleep(120);
}

export async function insertPromptText(tabId: TabId, prompt: string) {
  await chrome.debugger.sendCommand(target(tabId), 'Input.insertText', {
    text: prompt,
  });
  await sleep(500);
}

export async function pressEnter(tabId: TabId) {
  await pressKey(tabId, {
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
}

export async function typePromptAndPressEnter(tabId: TabId, prompt: string) {
  await chrome.debugger.attach(target(tabId), VERSION);

  try {
    await clearEditor(tabId);
    await insertPromptText(tabId, prompt);
    await pressEnter(tabId);
  } finally {
    try {
      await chrome.debugger.detach(target(tabId));
    } catch {
      // Ignore detach failures; the tab may already have detached.
    }
  }
}