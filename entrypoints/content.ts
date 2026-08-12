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

//find the google flow slate editor
function findEditor(): HTMLDivElement | null {
  return document.querySelector(
    '[data-slate-editor="true"]'
  ) as HTMLDivElement | null;
}

/**
 * Insert text into the Focused Slate editor via a beforeinput event, which is
 * the input Slate listens to for insertions.
 */
function insertPrompt(editor: HTMLDivElement, prompt: string): boolean {
  editor.focus();

  const inputEvent = new InputEvent('beforeinput', {
    inputType: 'insertText',
    data: prompt,
    dataTransfer: null,
    isComposing: false,
    bubbles: true,
    cancelable: true,
    composed: true,
  });

  return editor.dispatchEvent(inputEvent);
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

  return {
    ok: injected,
    injected,
    generated: false,
    error: injected ? undefined : 'Could not insert the prompt into the editor.',
  };
}