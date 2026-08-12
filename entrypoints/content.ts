import type { RunPromptResult } from '../src/types/messages';

export default defineContentScript({
  matches: ['https://labs.google/fx/tools/flow/*'],
  main() {
    // Tell the background this tab is ready to receive prompts.
    browser.runtime.sendMessage({ type: 'content-ready' });

    browser.runtime.onMessage.addListener((message) => {
      if (message.type === 'run-prompt') {
        return handleRunPrompt(message.prompt);
      }
    });
  },
});

function findEditor(): HTMLDivElement | null {
  return document.querySelector(
    '[data-slate-editor="true"]'
  ) as HTMLDivElement | null;
}

function insertPrompt(editor: HTMLDivElement, prompt: string): boolean {
  editor.focus();

  const inputEvent = new InputEvent('beforeinput', {
    inputType: 'insertText',
    data: prompt,
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  editor.dispatchEvent(inputEvent);

  if (editor.textContent?.includes(prompt)) {
    return true;
  }

  document.execCommand('insertText', false, prompt);

  return editor.textContent?.includes(prompt) ?? false;
}

function triggerGeneration(editor: HTMLDivElement): boolean {
  editor.focus();

  const enterEvent = new KeyboardEvent('keydown', {
    key: 'Enter',
    code: 'Enter',
    keyCode: 13,
    which: 13,
    bubbles: true,
    cancelable: true,
    composed: true,
  });

  return editor.dispatchEvent(enterEvent);
}

async function handleRunPrompt(prompt: string): Promise<RunPromptResult> {
  const editor = findEditor();

  if (!editor) {
    return {
      ok: false,
      injected: false,
      generated: false,
      error: 'Flow editor not found. Open the Flow page and try again.',
    };
  }

  const injected = insertPrompt(editor, prompt);

  if (!injected) {
    return {
      ok: false,
      injected: false,
      generated: false,
      error: 'Could not insert the prompt into the editor.',
    };
  }

  // Wait for the editor to register the input before pressing Enter
  await new Promise((resolve) => setTimeout(resolve, 2000));

  triggerGeneration(editor);

  return { ok: true, injected: true, generated: true };
}