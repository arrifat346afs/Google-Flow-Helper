import {
  handleCheckEditor,
  handleFocusEditor,
  handleTypePrompt,
} from '../src/lib/flow-editor';
import type { ScriptInjectedMessage } from '../src/types/messages';

export default defineUnlistedScript({
  main() {
    browser.runtime.onMessage.addListener((message) => {
      if (message.type === 'ping') {
        return { ok: true };
      }

      if (message.type === 'focus-editor') {
        return handleFocusEditor();
      }

      if (message.type === 'check-editor') {
        return handleCheckEditor();
      }

      if (message.type === 'type-prompt') {
        return handleTypePrompt(message.prompt);
      }
    });

    const beacon: ScriptInjectedMessage = { type: 'script-injected', source: 'injected' };
    browser.runtime.sendMessage(beacon).catch(() => {
      /* no extension page listening yet */
    });
  },
});