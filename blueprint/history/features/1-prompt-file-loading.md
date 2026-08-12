# Feature: Prompt file loading

**From build-plan:** feature 1
**Status:** not started

## Goal

Let the user pick a `.txt` file of image/video prompts in the sidepanel, parse it
into a prompt list, and show a preview of what was loaded. This replaces the
starter demo UI and is the entry point every later feature (injection, queue,
logging) feeds from.

## Design reference

No visual mockup exists and `/prototype` has not run. The layout follows the
compact, dark, functional utility direction from `project-plan.md` §7 and the
plain-CSS convention in `coding-standards.md`. Minimal, functional first; style
is refindable later. If the user wants to lock the look before building, run
`/prototype` first.

## In scope

- Replace the WXT starter demo sidepanel with a compact dark utility panel
  titled "Google Flow Helper"
- A `.txt` file picker in the sidepanel
- Read the file text and parse it into prompts using blank-line separators:
  one or more consecutive blank lines delimit prompts, so prompts may span
  multiple lines
- Trim each prompt; skip chunks that are empty or whitespace-only
- Handle CRLF line endings from Windows-authored files
- Show the parsed count and a preview list of prompts (truncated per row)
- Clear/human-readable states: no file yet, successful load, empty file,
  read error

## Out of scope

- Injecting prompts into the Flow editor - feature 2
- Queueing, auto-run, progress, or completion log - features 3 and 4
- Persisting prompts anywhere - runtime-only per `project-overview.md`
- `runOptions` settings or validation rules beyond skipping empty chunks -
  features 3 and 4
- Store readiness and packaging - feature 5

## Build loop

Build one step at a time, never the whole feature at once.

1. Plan mode lays out the step before any code.
2. The AI implements just that step.
3. It shows the diff (not full files); you read it and understand it.
4. You approve, then choose whether to commit a checkpoint or roll straight on.
   Checkpoints are optional; `/complete` makes the real feature-level commit at the end.

Never accept a step you haven't read. If a diff is too big to review, the step was too big, so split it.

## Build steps

- [x] **Step 1 - Sidepanel shell** - replace the starter demo in
  `entrypoints/sidepanel/App.tsx` with a compact dark panel: title bar
  ("Google Flow Helper") and a file-load area (picker button + drop state).
  Remove the counter/logos; update `index.html` title and trim the starter
  CSS. *Done when:* `bun dev` shows the panel titled "Google Flow Helper" with
  an empty load state and no demo counter or logos.
- [x] **Step 2 - Prompt parser** - add `src/lib/prompts.ts` with a pure
  `parsePrompts(text: string): string[]` that splits on one-or-more blank lines,
  trims chunk whitespace and CRLF, and drops empty/whitespace-only chunks.
  *Done when:* parsing a sample multi-line, blank-line-separated, CRLF string
  yields the expected prompts and skips blank/whitespace chunks - verified in
  the browser devtools console or a one-off `bun` run.
- [x] **Step 3 - File picker and read** - wire a `<input type="file"
  accept=".txt">` to read the file with `FileReader`, parse with
  `parsePrompts`, and store `{ fileName, prompts, error }` in sidepanel state.
  A non-`.txt` selection or a read failure sets the error state; a file that
  parses to zero prompts is a valid load showing the empty state, not an
  error. *Done when:* picking a valid `.txt` shows the parsed count; a
  non-`.txt` file or a failed read shows a clear error and no preview; a file
  with only blank lines shows the empty state.
- [x] **Step 4 - Preview list** - render the count and a scrollable preview of
  prompts, one per row, truncated to a single line with full text on hover/tap.
  Keep the four states readable (idle / ready / error / empty). *Done when:* the
  loaded prompts render with an accurate count, a long prompt truncates without
  breaking layout, and the empty and error states have distinct visible text.
- [x] **Step 5 - Repair content.ts build crash** - remove the top-level debug
  `setInterval` in `entrypoints/content.ts` that calls `findEditor()` at module
  load; it throws in WXT's Node build context where `document` is undefined and
  breaks `bun run build`. *Done when:* `bun run build` completes with no
  `document` crash from `content.ts`.

## Files / areas

- `entrypoints/sidepanel/App.tsx` - replace the demo with the panel (steps 1, 3, 4)
- `entrypoints/sidepanel/App.css` - compact dark styles for the panel (keep
  lean; a real theme can come later)
- `entrypoints/sidepanel/style.css` - trim starter boilerplate; reduce
  font/contrast overrides to a minimal dark base
- `entrypoints/sidepanel/index.html` - title to "Google Flow Helper"
- `src/lib/prompts.ts` - new pure parser module (step 2)
- `src/types/prompts.ts` - `PromptsState` shape used by the panel

## Data / contracts

Load-bearing shape (features 2 and 3 consume `prompts`):

- `parsePrompts(text: string): string[]` - pure function; split on blank-line
  separators, trim each chunk, drop empty/whitespace-only chunks, normalize
  CRLF. No side effects, no browser APIs - unit-testable later.
- `PromptsState` (runtime-only, never persisted):
  - `status` (`'idle' | 'ready' | 'error'`) - what the panel shows
  - `fileName?` (`string`) - name of the loaded file
  - `prompts` (`string[]`) - parsed prompts in file order; empty when nothing
    loaded
  - `error?` (`string`) - human-readable message for the error state

This contract is locked now because features 2 and 3 build on it.

## Testing

No test runner is configured, so the test gate is off; verification is
screenshot plus build evidence (`bun compile`, `bun build`).

- Step 1: `bun dev`, inspect the panel in the sidepanel slot.
- Step 2: exercise `parsePrompts` in the devtools console or a one-off `bun`
  run against edge cases (multi-line prompt, consecutive blank lines, trailing
  whitespace, CRLF).
- Steps 3-4: pick a multi-prompt `.txt`, an empty file, and a non-`.txt`, and
  confirm the four states render correctly.
- If `/tests` runs later, `parsePrompts` is the first in-scope unit: blank-line
  separator splits, CRLF normalization, whitespace-only chunk skipping.

## Notes for the AI

- All logic runs in the sidepanel; no content-script changes in this feature.
- Keep the parser in `src/lib/prompts.ts` pure and browser-free so it stays
  testable; do not hide parsing inside the component.
- Do not persist anything - prompts are runtime-only for the session.
- Match the coding standards: TypeScript strict, no `any`, plain CSS, no em
  dashes in code or strings.
- The starter HMR note in the demo references `src/App.tsx`; ignore it - the
  real entry is `entrypoints/sidepanel/App.tsx`.