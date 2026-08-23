import type {
  CheckEditorResult,
  DownloadLatestResult,
  DownloadScale,
  FocusEditorResult,
  TypePromptResult,
} from '../types/messages';

export const LOG_PREFIX = '[Google Flow Helper]';

function visible(element: Element): boolean {
  const node = element as HTMLElement;
  const rect = node.getBoundingClientRect();
  const style = window.getComputedStyle(node);
  return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
}


export function findEditor(): HTMLElement | null {
  const selectors = [
    '[data-slate-editor="true"]',
    '[data-lexical-editor="true"]',
    '[role="textbox"][aria-multiline="true"]',
    'div[contenteditable="true"][role="textbox"]',
    'div[contenteditable="true"][aria-multiline="true"]',
    'div[contenteditable="plaintext-only"][aria-multiline="true"]',
    'div[contenteditable="true"]',
    'textarea',
  ];
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el instanceof HTMLElement && isVisible(el)) {
      return el;
    }
  }
  return null;
}

function isVisible(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    style.display !== 'none' &&
    style.visibility !== 'hidden'
  );
}

function placeCaretAtEnd(element: HTMLElement): void {
  element.focus();
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function focusEditor(element: HTMLElement): void {
  element.scrollIntoView({ block: 'center', inline: 'center' });
  element.focus();
  element.click();
  placeCaretAtEnd(element);
}

function editorText(element: HTMLElement): string {
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    return element.value;
  }
  return element.innerText || element.textContent || '';
}

function flashHighlight(editor: HTMLElement): void {
  const originalOutline = editor.style.outline;
  const originalOutlineOffset = editor.style.outlineOffset;
  const originalTransition = editor.style.transition;

  editor.style.outline = '3px solid #ff3b3b';
  editor.style.outlineOffset = '2px';
  editor.style.transition = 'outline 0.2s ease, opacity 0.3s ease';

  setTimeout(() => {
    editor.style.outline = originalOutline;
    editor.style.outlineOffset = originalOutlineOffset;
    editor.style.transition = originalTransition;
  }, 3000);
}

export function handleCheckEditor(): CheckEditorResult {
  const editor = findEditor();

  if (!editor) {
    console.log(`${LOG_PREFIX} check-editor: editor not found`);
    return {
      ok: false,
      error: 'Flow editor not found. Open the Flow page and try again.',
    };
  }

  console.log(`${LOG_PREFIX} check-editor: editor found`);
  editor.scrollIntoView({ block: 'center' });
  flashHighlight(editor);

  return { ok: true };
}

export function handleFocusEditor(): FocusEditorResult {
  const editor = findEditor();

  if (!editor) {
    return {
      ok: false,
      error: 'Flow editor not found. Open the Flow page and try again.',
    };
  }

  editor.scrollIntoView({ block: 'center' });
  focusEditor(editor);

  return {
    ok: document.activeElement === editor || editor.contains(document.activeElement),
    error: undefined,
  };
}

export function handleTypePrompt(prompt: string): TypePromptResult {
  const editor = findEditor();

  if (!editor) {
    return { ok: false, error: 'Flow editor not found. Open the Flow page and try again.' };
  }

  focusEditor(editor);

  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(editor);
  selection?.removeAllRanges();
  selection?.addRange(range);

  let method = '';
  try {
    document.execCommand('insertText', false, prompt);
    method = 'execCommand-insertText';
  } catch {
    try {
      document.execCommand('insertHTML', false, prompt.replace(/\r?\n/g, '<br>'));
      method = 'execCommand-insertHTML';
    } catch {
      method = 'none';
    }
  }

  if (method === 'none') {
    editor.textContent = prompt;
    method = 'textContent';
  }

  const landed = editorText(editor).trim().length > 0;
  if (!landed) {
    return { ok: false, error: 'Text insertion did not stick in the editor.', method };
  }

  const didInsert = editorText(editor).includes(prompt.trim().slice(0, 20));
  if (!didInsert) {
    return { ok: false, error: 'Text was set but the editor does not show the prompt.', method };
  }

  let enterMethod = '';
  try {
    editor.dispatchEvent(
      new InputEvent('beforeinput', {
        inputType: 'insertParagraphBreak',
        bubbles: true,
        cancelable: true,
        data: '\n',
      }),
    );
    enterMethod = 'beforeinput-insertParagraphBreak';
  } catch {
    enterMethod = '';
  }

  if (!enterMethod) {
    try {
      document.execCommand('insertLineBreak', false);
      enterMethod = 'execCommand-insertLineBreak';
    } catch {
      enterMethod = '';
    }
  }

  if (!enterMethod) {
    for (const type of ['keydown', 'keypress', 'keyup'] as const) {
      editor.dispatchEvent(
        new KeyboardEvent(type, {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          composed: true,
          cancelable: true,
        }),
      );
    }
    enterMethod = 'synthetic-KeyboardEvent';
  }

  console.log(`${LOG_PREFIX} type-prompt: inserted via ${method}, enter via ${enterMethod}`);
  return { ok: true, method };
}
function latestGeneratedImage(): HTMLImageElement | null {
  const images = Array.from(document.querySelectorAll('img')).filter((image) => {
    const alt = image.getAttribute('alt')?.toLowerCase() ?? '';
    return isVisible(image) && (alt.includes('generated') || image.closest('[data-tile-id]') !== null);
  });
  return images.at(-1) ?? null;
}

function clickScaledDownload(image: HTMLImageElement, scale: DownloadScale): boolean {
  const tile = image.closest('[data-tile-id], [data-item-index], article, li') ?? image.parentElement;
  if (!tile) return false;
  const menuButton = Array.from(tile.querySelectorAll('button, [role="button"]')).find((button) => {
    const text = `${button.textContent ?? ''} ${button.getAttribute('aria-label') ?? ''}`.toLowerCase();
    return isVisible(button as HTMLElement) && (text.includes('more') || text.includes('menu') || text.includes('options'));
  });
  if (!(menuButton instanceof HTMLElement)) return false;
  menuButton.click();
  const target = scale === '2x' ? '2k' : '4k';
  const option = Array.from(document.querySelectorAll('[role="menuitem"], [role="option"], button, [role="button"]')).find((item) => {
    const text = `${item.textContent ?? ''} ${item.getAttribute('aria-label') ?? ''}`.toLowerCase();
    return isVisible(item as HTMLElement) && text.includes(target) && (text.includes('download') || item.closest('[role="menu"]') !== null);
  });
  if (!(option instanceof HTMLElement)) return false;
  option.click();
  return true;
}

export async function handleDownloadLatest(scale: DownloadScale): Promise<DownloadLatestResult> {
  const image = latestGeneratedImage();
  if (!image) return { ok: false, error: 'No generated image is visible in Flow.' };
  if (scale !== '1x') {
    return clickScaledDownload(image, scale)
      ? { ok: true, scale }
      : { ok: false, error: `${scale} download option was not found for the latest image.` };
  }
  const url = image.currentSrc || image.src;
  if (!url) return { ok: false, error: 'The latest generated image has no downloadable URL.' };
  const response = await browser.runtime.sendMessage({
    type: 'download-image',
    url,
    filename: `GoogleFlow/${new Date().toISOString().replace(/[:.]/g, '-')}.png`,
  });
  return response?.ok === true
    ? { ok: true, scale }
    : { ok: false, error: response?.error ?? 'The browser download did not start.' };
}