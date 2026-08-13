# Feature: Batch runner

**From build-plan:** feature 2
**Status:** in progress (step 1 done and committed. The step 2-5 code from the
re-spec sits in the working tree, uncommitted and unverified on the live page.
Step 2 was re-architected to run from the sidepanel page instead of the
background service worker - see the note in Goal - to fix the production build
where MV3 service-worker suspension killed the batch loop and detached the
debugger during the 45s waits. That is why `bun dev` worked but the packaged
`.output` did not.)

## Goal

Run a queue of prompts through the Google Flow editor: inject each prompt one at
a time, trigger generation, skip empty or malformed entries, show progress
(completed/total + per-prompt outcome), pause/resume the run, and persist state
across sessions so the user can close the browser and come back later to
continue.

This replaces the single-injection spec with the full batch behavior the user
needs. **Step 2 was re-spec'd:** the user confirmed a working reference
(`/home/rifat/Projects/NanoBanana-AI-Automator`) that drives the Flow editor via
the **Chrome Debugger API** (`Input.dispatchKeyEvent` + `Input.insertText`),
because synthetic DOM events (`execCommand`, `InputEvent`, `KeyboardEvent`) are
ignored by Flow's React/Slate input handlers. Do not try synthetic event
injection again; the debugger path is the accepted design.

**Production architecture (re-architected after `.output` failed):** the batch
loop, persistence, and debugger attach all run in the **sidepanel page**
(`useBatchRunner` hook), exactly like the reference's `sidepanel.js`. The MV3
background service worker is now a stub that only sets
`setPanelBehavior({ openPanelOnActionClick: true })`. Rationale: service workers
are suspended when idle, so in a packaged build the 45s `setTimeout` waits die
and the attached debugger is torn down mid-run - `bun dev` masked this because
WXT's dev server keeps the worker alive. A page stays alive while the panel is
open, matching how the reference works in production. This also makes the
Chrome "This extension is debugging this page" indicator appear from the panel
page, which the user wants parity with.

## Design reference

Working reference: `/home/rifat/Projects/NanoBanana-AI-Automator` (same use
case, works against Flow). Its mechanism:

- Content script finds and focuses the prompt editor, but does **not** insert
  text itself.
- A background/sidepanel function attaches the debugger to the tab
  (`chrome.debugger.attach(tabId, '1.3')`), then:
  1. `Ctrl+A` then Backspace (via `Input.dispatchKeyEvent`, modifiers = 2 for
     Ctrl) to clear the editor through the page's own handlers
  2. `Input.insertText` with the prompt text - behaves like real trusted typing
  3. `Enter` (via `Input.dispatchKeyEvent`) to submit
  - then detaches.
- Loop: focus -> clear -> type -> enter -> wait configured delay -> next.

That is the flow this feature implements. No visual mockup exists and
`/prototype` has not run. The layout follows the compact, dark, functional
utility direction from `project-plan.md` and the plain-CSS convention in
`coding-standards.md`. The sidepanel already has a Start button and prompt list
from the earlier single-injection work; this feature expands that into a batch
runner with progress, pause/resume, and outcome logging.

## In scope

- Auto-run through the entire prompt list in order, injecting each into the
  Flow editor and triggering generation via trusted Debugger input: attach
  debugger, Ctrl+A + Backspace to clear, `Input.insertText` for the prompt,
  `Enter` to submit, then detach
- The sidepanel page finds the Flow tab (`browser.tabs.query` by URL), ensures
  the content script is present (ping; inject `content-scripts/content.js` via
  `browser.scripting.executeScript` if missing - covers a Flow tab opened before
  the extension was installed), then drives the batch loop and debugger attach
  from the page context
- Skip empty, whitespace-only, or malformed entries (logged as `skipped`)
- `debugger`, `storage`, `sidePanel`, `scripting` permissions and
  `https://labs.google/fx/tools/flow/*` host permission in `wxt.config.ts`
- Basic completion detection: wait for a fixed timeout after each generation
  trigger, then advance. Feature 3 will refine with reliable DOM observation.
- Progress display: completed / total count in the sidepanel
- Per-prompt outcome log: done, failed, or skipped, shown inline
- Pause/resume: stop advancing prompts without interrupting the current
  generation; resume from where paused
- Persist run state across sessions: save prompts, index, results, and pause
  state to `browser.storage.local`; restore on sidepanel open so the user can
  continue the next day (Continue run button)
- Stop on failure option: if a generation fails, stop the queue (configurable;
  default is log-and-continue)
- Console diagnostics: every batch event (start, per-prompt progress,
  skip/done/failed, pause/resume/stop, completion) is logged to the browser
  console with a `[Google Flow Helper]` prefix, so a run can be observed even
  when the built extension is loaded in the main browser
- Check editor button: a sidepanel button that finds the Flow tab, ensures the
  content script is loaded, and asks it to locate the Slate text area and flash
  a red outline on it for 3 seconds as a visual confirmation, reporting
  found/not-found back in the panel

## Out of scope

- Reliable completion detection (DOM observation, Slate state, button state) -
  feature 3 will replace the fixed timeout with real detection
- Store readiness and packaging - feature 3
- `runOptions` settings UI (stop-on-failure toggle, timeout config) - deferred
  to a later pass; for now use sensible defaults (log-and-continue, 45s
  timeout)
- Multi-tab support (running in multiple Flow tabs simultaneously)

## Build loop

Build one step at a time, never the whole feature at once.

1. Plan mode lays out the step before any code.
2. The AI implements just that step.
3. It shows the diff (not full files); you read it and understand it.
4. You approve, then choose whether to commit a checkpoint or roll straight on.
   Checkpoints are optional; `/complete` makes the real feature-level commit at the end.

Never accept a step you haven't read. If a diff is too big to review, the step was too big, so split it.

## Build steps

- [x] **Step 1 - Batch message contract** - update `src/types/messages.ts` with
  the batch operation types: `BatchProgress` (index, results, completed count,
  paused), `PersistedRunState`, `PromptOutcome`, plus the content-script message
  types (`ping`, `focus-editor`, `FocusEditorResult`). Keep the shapes stable
  because the batch runner and sidepanel UI both consume them. *Done when:* the
  types compile, the shapes are consistent across all consumers, and
  `bun compile` is green.
- [ ] **Step 2 - Trusted input via Debugger API** - in `src/lib/debugger-input.ts`,
  implement the trusted input path modeled on the working reference
  `/home/rifat/Projects/NanoBanana-AI-Automator` `sidepanel.js`
  `typePromptAndPressEnterInTab`: attach the debugger to the tab, `Ctrl+A` +
  Backspace (clear), `Input.insertText` (prompt), `Enter` (submit), detach in a
  `finally`. Add `debugger`, `storage`, `sidePanel`, `scripting` permissions and
  the Flow host permission to `wxt.config.ts`. Reduce `entrypoints/content.ts`
  to a `ping` + `focus-editor` handler (report readiness and focus the editor;
  no text injection in the content script). *Done when:* sending a single prompt
  through the page -> debugger path lands the prompt in the Flow editor and
  submits it on the live page, and `bun compile` is green.
- [ ] **Step 3 - Sidepanel batch runner** - in `entrypoints/sidepanel/useBatchRunner.ts`,
  implement the batch state machine that runs in the sidepanel page (mirroring
  the reference): find the Flow tab (`tabs.query` by URL), ensure the content
  script is injected (ping, else `scripting.executeScript` with
  `/content-scripts/content.js`, then ping again), then for each prompt run the
  Step 2 debugger input path, wait the fixed completion timeout, record the
  result (`done`/`failed`/`skipped`), advance, and persist run state to
  `browser.storage.local` after each prompt. Handle pause (stop advancing, let
  current generation finish), resume (continue from current index), and stop
  (reset state and clear storage). *Done when:* with a Flow tab open, starting a
  3-prompt run advances in order, records outcomes, persists state, and
  pause/resume/stop behave; `bun compile` is green.
- [ ] **Step 4 - Sidepanel batch runner UI** - in `entrypoints/sidepanel/App.tsx`,
  wire the runner hook to the UI: Start button when prompts are loaded and no
  run exists, a progress bar (completed/total), a pause/resume toggle, a stop
  button, and a scrollable outcome log (per-prompt: done/failed/skipped with the
  prompt text). Show a Continue run button when a persisted run with prompts
  left is restored. Style the new elements in `App.css` following the existing
  dark utility pattern. *Done when:* load a multi-prompt file, click Start, the
  progress bar advances, each prompt shows its outcome in the log, pause stops
  advancement, resume continues, stop resets; `bun compile` and `bun run build`
  are green.
- [ ] **Step 5 - Persistence across sessions** - on `useBatchRunner` mount, read
  `browser.storage.local` `runState` and, when a run with prompts remaining
  exists, restore it (rendering progress and a Continue run button in the
  sidepanel). Continue run resumes from the persisted index. *Done when:* start
  a run, close the sidepanel, reopen it, the progress and outcome log are
  restored; the user can click "Continue run" to resume from where they left
  off; with no stored state the plain Start flow shows; `bun compile` and
  `bun run build` are green.

## Files / areas

- `src/types/messages.ts` - updated: batch operation types + `PromptOutcome` +
  content-script message types
- `src/lib/debugger-input.ts` - new: trusted input via Debugger API (attach,
  clear, insert, enter, detach), called from the sidepanel page
- `src/types/debugger.ts` - new: minimal `chrome.debugger` typing since the
  polyfill has no `debugger` namespace
- `entrypoints/content.ts` - reduced: `ping` + `focus-editor` handlers; no text
  injection in the content script
- `entrypoints/background.ts` - reduced to a stub: `setPanelBehavior({ openPanelOnActionClick: true })` only
- `wxt.config.ts` - updated: add `debugger`, `storage`, `scripting` permissions
  + `https://labs.google/fx/tools/flow/*` host permission
- `entrypoints/sidepanel/useBatchRunner.ts` - new: page-driven batch state
  machine, tab discovery, content-script injection fallback, persistence
- `entrypoints/sidepanel/App.tsx` - expanded: batch runner UI with progress bar,
  pause/resume/stop, outcome log, Continue run restore
- `entrypoints/sidepanel/App.css` - expanded: styles for progress bar, outcome
  log, pause/resume/stop buttons
- `browser.storage.local` - persisted run state: prompts, index, results,
  paused flag

## Data / contracts

Load-bearing shapes, locked in this feature (feature 3 consumes them):

- `src/types/messages.ts`:
  - `type PromptOutcome = 'done' | 'failed' | 'skipped'`
  - `interface BatchProgress { index: number; completed: number; total: number; results: Record<number, PromptOutcome>; paused: boolean }`
  - `interface PersistedRunState { prompts: string[]; index: number; results: Record<number, PromptOutcome>; paused: boolean }`
  - `type RuntimeMessage = { type: 'focus-editor' } | { type: 'ping' }` - content
    script contract only; the batch loop runs in the sidepanel page and talks to
    the content script directly
- `browser.storage.local` key `runState`: `PersistedRunState` or absent
- `runOptions` (future): stop-on-failure toggle, timeout config; for now use
  defaults (log-and-continue, 45s timeout)

## Testing

No test runner is configured (no `test` command in `AGENTS.md`), so the test
gate is off; verification is live-browser evidence plus the build gate
(`bun compile`).

- Steps 2-3 need the real Flow page: the dev Chromium from `bun dev`, open at
  `labs.google/fx/tools/flow`, with the extension loaded. The generate control
  and completion detection can only be verified on the live DOM. Before
  trusting the packaged build, verify `bun run build` output (`.output/chrome-mv3`)
  behaves the same as dev - the service-worker suspension bug only shows up in
  the packaged build, so confirm the batch loop survives there too.
- Step 4 is click-through in the sidepanel: load a file, Start, watch progress,
  pause, resume, stop, verify outcomes.
- Step 5 is persistence: start a run, close/reopen the sidepanel, verify state
  restored.
- If `/tests` runs later, the units worth testing are `parsePrompts` (already
  testable), the skip logic (empty/malformed/too-long), and the persistence
  save/restore functions.

## Notes for the AI

- Synthetic DOM events (`execCommand`, `InputEvent`, `KeyboardEvent`) are
  unreliable against Flow's React/Slate editor. The accepted approach is the
  Chrome Debugger API: attach (`chrome.debugger.attach(tabId, '1.3')`), send
  `Input.dispatchKeyEvent` for Ctrl+A (modifiers 2) + Backspace + Enter, and
  `Input.insertText` for the prompt, then detach. Reference:
  `/home/rifat/Projects/NanoBanana-AI-Automator`, function
  `typePromptAndPressEnterInTab` in `sidepanel.js`.
- **The batch loop must run in the sidepanel page, not the background service
  worker.** MV3 service workers are suspended when idle, so the 45s completion
  timeouts and any long `setTimeout` chain die in a packaged build, and an
  attached debugger is torn down with the worker. `bun dev` masks this because
  the WXT dev server keeps the worker alive. The reference avoids the problem by
  driving everything from `sidepanel.js`. Keep `entrypoints/background.ts` as a
  stub (only `setPanelBehavior`) and keep all batch logic in
  `entrypoints/sidepanel/useBatchRunner.ts`.
- The sidepanel page discovers the Flow tab with `browser.tabs.query({ url:
  'https://labs.google/fx/tools/flow/*' })`. If ping fails on that tab, inject
  the content script with `browser.scripting.executeScript({ target: { tabId },
  files: ['/content-scripts/content.js'] })` then retry - this handles a Flow
  tab that was opened before the extension was installed or reloaded, which is
  the common case when Load unpacked is used (the reference does the same with
  `chrome.scripting.executeScript`). This requires the `scripting` permission
  and the host permission in the manifest.
- Content script (`entrypoints/content.ts`) answers `ping`, `focus-editor`
  (find `[data-slate-editor="true"]`, focus it, collapse caret to end), and
  `check-editor` (find the editor, scroll it into view, flash a 3px red
  outline for 3 seconds, return ok/error). All text injection goes through the
  debugger.
- The batch runner logs every step to the browser console with a
  `[Google Flow Helper]` prefix. Console logs in the page context (the
  content script's `check-editor` handler) appear in the Flow page console;
  sidepanel page logs appear in the extension's own console. Both are useful
  when the packaged build misbehaves in the main browser.
- The debugger APIs (`chrome.debugger`) are only on the `chrome` namespace, not
  the WXT `browser` polyfill, so `src/lib/debugger-input.ts` declares a local
  `chrome` global. This runs fine from the sidepanel page with the `debugger`
  permission.
- The completion signal is currently a fixed 45-second timeout after each
  generation trigger. This is unreliable but functional for the first pass.
  Feature 3 will replace it with DOM observation. Do not over-engineer the
  timeout - just `setTimeout` + advance.
- Persistence uses `browser.storage.local`, which is async and has a ~5MB limit.
  The run state (prompts + results) fits easily within that. Pause/resume/stop
  apply to the hook's state ref, and every commit writes the persisted state.
- Conventions: TypeScript strict, no `any`, plain CSS, no em dashes in code or
  strings, no `console.log` left behind except where it helps this feature.