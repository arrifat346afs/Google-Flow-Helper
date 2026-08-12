import type { RuntimeMessage, RunPromptResult } from '../src/types/messages';

let flowTabId: number | null = null;

export default defineBackground(() => {
  browser.sidePanel
    .setPanelBehavior({
      openPanelOnActionClick: true,
    })
    .catch(console.error);

  browser.runtime.onMessage.addListener(
    (
      message: RuntimeMessage,
      sender,
      sendResponse: (response?: RunPromptResult | void) => void
    ) => {
      if (message.type === 'content-ready' && sender.tab?.id != null) {
        flowTabId = sender.tab.id;
        return;
      }

      if (message.type === 'run-prompt') {
        forwardRunPrompt(message.prompt, sendResponse);
        return true;
      }
    }
  );
});

async function forwardRunPrompt(
  prompt: string,
  sendResponse: (response?: RunPromptResult | void) => void
) {
  if (flowTabId == null) {
    sendResponse({
      ok: false,
      injected: false,
      generated: false,
      error: 'No Google Flow tab is open. Open Flow and try again.',
    });
    return;
  }

  try {
    const result = (await browser.tabs.sendMessage(flowTabId, {
      type: 'run-prompt',
      prompt,
    })) as RunPromptResult;
    sendResponse(result);
  } catch {
    sendResponse({
      ok: false,
      injected: false,
      generated: false,
      error:
        'Could not reach the Flow tab. Reload the Flow page and try again.',
    });
  }
}