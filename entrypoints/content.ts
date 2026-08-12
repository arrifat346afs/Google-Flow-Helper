export default defineContentScript({
    matches: ["https://labs.google/fx/tools/flow/*"],
  main() {
    console.log('Google Flow content script loaded!');
    highlightEditor();
    focusEditor();
  },
});



//find the google flow slate editor
function findEditor(): HTMLDivElement | null {
  return document.querySelector(
    '[data-slate-editor="true"]'
  ) as HTMLDivElement | null;
}

setInterval(() => {
  const editor = findEditor();

  if (editor) {
    console.log("FOUND!", editor);
  } else {
    console.log("not found");
  }
}, 1000);




/**
 * Focus the editor.
 */
export function focusEditor(): boolean {
  const editor = findEditor();

  if (!editor) {
    console.log("Editor not found");
    return false;
  }

  editor.focus();
  console.log("Editor focused");

  return true;
}

export function highlightEditor() {
  const editor = findEditor();

  if (!editor) return;

  editor.style.outline = "3px solid red";
  editor.style.outlineOffset = "2px";

  setTimeout(() => {
    editor.style.outline = "";
    editor.style.outlineOffset = "";
  }, 2000);
}