import {
  handleCheckEditor,
  handleDownloadLatest,
  handleFocusEditor,
  handleTypePrompt,
} from '../src/lib/flow-editor';
import type { ScriptInjectedMessage } from '../src/types/messages';

export default defineContentScript({
  matches: [
    'https://labs.google/fx/tools/flow',
    'https://labs.google/fx/tools/flow/*',
  ],
  main() {
    browser.runtime.onMessage.addListener((message) => {
      if (message.type === 'ping') return { ok: true, href: window.location.href };
      if (message.type === 'focus-editor') return handleFocusEditor();
      if (message.type === 'check-editor') return handleCheckEditor();
      if (message.type === 'type-prompt') return handleTypePrompt(message.prompt);
      if (message.type === 'download-latest') return handleDownloadLatest(message.scale);
    });

    const beacon: ScriptInjectedMessage = { type: 'script-injected', source: 'manifest' };
    browser.runtime.sendMessage(beacon).catch(() => {
      /* no extension page listening yet */
    });
  },
});