# Feature: Batch runner

**From build-plan:** feature 2
**Status:** not started

## Goal

Run a queue of prompts through the Google Flow editor: inject each prompt one at
a time, trigger generation, skip empty or malformed entries, show progress
(completed/total + per-prompt outcome), pause/resume the run, and persist state
across sessions so the user can close the browser and come back later to
continue.

This replaces the single-injection spec with the full batch behavior the user
needs.

## Design reference

No visual mockup exists and `/prototype` has not run. The layout follows the
compact, dark, functional utility direction from `project-plan.md` and the
plain-CSS convention in `coding-standards.md`. The sidepanel already has a
Start button and prompt list from the earlier single-injection work; this
feature expands that into a batch runner with progress, pause/resume, and
outcome logging.

## In scope

- Auto-run through the entire prompt list in order, injecting each into the
  Flow editor and triggering generation
- Skip empty, whitespace-only, or malformed entries (logged as `skipped`)
- Skip entries exceeding a configurable max length (logged as `skipped`)
- Trigger generation by clicking the Flow generate control (the `arrow_forward`
  button, not the `add_2` dialog trigger)
- Basic completion detection: wait for a fixed timeout after each generation
  trigger, then advance. Feature 3 will refine with reliable DOM observation.
- Progress display: completed / total count in the sidepanel
- Per-prompt outcome log: done, failed, or skipped, shown inline
- Pause/resume: stop advancing prompts without interrupting the current
  generation; resume from where paused
- Persist run state across sessions: save prompts, index, results, and pause
  state to `browser.storage.local`; restore on sidepanel open so the user can
  continue the next day
- Stop on failure option: if a generation fails, stop the queue (configurable;
  default is log-and-continue)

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
  the batch operation types: `StartBatch` (sidepanel -> background: prompts
  array), `PauseBatch`, `ResumeBatch`, `StopBatch`, `BatchProgress` (background
  -> sidepanel: index, results, completed count). Keep the existing
  `RunPromptResult` for single-prompt injection. Lock the shapes now because the
  background state machine and sidepanel UI both consume them. *Done when:* the
  types compile, the shapes are consistent across all consumers, and
  `bun compile` is green.
- [ ] **Step 2 - Fix generate button targeting** - in `entrypoints/content.ts`,
    replace `findGenerateButton` (which matched the wrong `add_2` dialog
  trigger) with a selector that targets the correct `arrow_forward` generate
  button. Use the icon's accessible name or a stable attribute, not the hashed
  styled classes. Verify by inspecting the real DOM. *Done when:* the content
    script clicks the `arrow_forward` button (not the `add_2` dialog), the
  generation trigger fires on the Flow page, and `bun compile` is green.
- [ ] **Step 3 - Background run state machine** - in `entrypoints/background.ts`,
  implement the batch runner logic: receive `StartBatch` from the sidepanel,
  iterate through prompts in order, for each prompt send `run-prompt` to the
  content script, wait for completion (fixed timeout), record the result
  (`done`/`failed`/`skipped`), advance to the next prompt, and send
  `BatchProgress` updates back to the sidepanel. Handle `PauseBatch` (stop
  advancing, let current generation finish), `ResumeBatch` (continue from
  current index), and `StopBatch` (reset state). Persist run state to
  `browser.storage.local` after each prompt. *Done when:* with a Flow tab open,
  sending `StartBatch` with 3 prompts runs them in order, advances after each
  timeout, sends progress updates, and persists state; pausing stops
  advancement and resuming continues; `bun compile` is green.
- [ ] **Step 4 - Sidepanel batch runner UI** - in `entrypoints/sidepanel/App.tsx`,
  expand the sidepanel: show a Start button when prompts are loaded, a
  progress bar (completed/total), a pause/resume toggle, a stop button, and a
  scrollable outcome log (per-prompt: done/failed/skipped with the prompt text).
  On Start, send `StartBatch` to the background. On progress updates, refresh
  the progress bar and log. On pause, send `PauseBatch`. On resume, send
  `ResumeBatch`. On stop, send `StopBatch` and reset the UI. Style the new
  elements in `App.css` following the existing dark utility pattern. *Done
  when:* load a multi-prompt file, click Start, the progress bar advances, each
  prompt shows its outcome in the log, pause stops advancement, resume
  continues, stop resets; `bun compile` and `bun run build` are green.
- [ ] **Step 5 - Persistence across sessions** - in `entrypoints/background.ts`,
  on startup, check `browser.storage.local` for a persisted run state (prompts,
  index, results, paused). If found, send a `BatchProgress` to the sidepanel so
  it shows the restored state. In `entrypoints/sidepanel/App.tsx`, on mount,
  request the current run state from the background and render it. Add a
  "Continue run" button when a persisted run exists, and a "Start new run" button
  when no run is active. *Done when:* start a run, close the sidepanel, reopen
  it, the progress and outcome log are restored; the user can click "Continue
  run" to resume from where they left off; `bun compile` and `bun run build`
  are green.

## Files / areas

- `src/types/messages.ts` - updated: batch operation types + `RunPromptResult`
- `entrypoints/content.ts` - fixed: `findGenerateButton` targets `arrow_forward`
  button; `run-prompt` handler unchanged otherwise
- `entrypoints/background.ts` - expanded: batch run state machine, persistence,
  progress updates, pause/resume/stop handling
- `entrypoints/sidepanel/App.tsx` - expanded: batch runner UI with progress bar,
  pause/resume/stop, outcome log, persistence restore
- `entrypoints/sidepanel/App.css` - expanded: styles for progress bar, outcome
  log, pause/resume/stop buttons
- `browser.storage.local` - persisted run state: prompts, index, results,
  paused flag

## Data / contracts

Load-bearing shapes, locked in this feature (feature 3 consumes them):

- `src/types/messages.ts`:
  - `type RuntimeMessage = ... | { type: 'start-batch'; prompts: string[] } | { type: 'pause-batch' } | { type: 'resume-batch' } | { type: 'stop-batch' }`
  - `interface BatchProgress { index: number; completed: number; total: number; results: Record<number, 'done' | 'failed' | 'skipped'>; paused: boolean }`
  - `interface PersistedRunState { prompts: string[]; index: number; results: Record<number, 'done' | 'failed' | 'skipped'>; paused: boolean }`
- `browser.storage.local` key `runState`: `PersistedRunState` or absent
- `runOptions` (future): stop-on-failure toggle, timeout config; for now use
  defaults (log-and-continue, 45s timeout)

## Testing

No test runner is configured (no `test` command in `AGENTS.md`), so the test
gate is off; verification is live-browser evidence plus the build gate
(`bun compile`).

- Steps 2-3 need the real Flow page: the dev Chromium from `bun dev`, open at
  `labs.google/fx/tools/flow`, with the extension loaded. The generate control
  and completion detection can only be verified on the live DOM.
- Step 4 is click-through in the sidepanel: load a file, Start, watch progress,
  pause, resume, stop, verify outcomes.
- Step 5 is persistence: start a run, close/reopen the sidepanel, verify state
  restored.
- If `/tests` runs later, the units worth testing are `parsePrompts` (already
  testable), the skip logic (empty/malformed/too-long), and the persistence
  save/restore functions.

## Notes for the AI

- The generate button on the Flow page has an `arrow_forward` icon and a
  visually-hidden `create` label. The `add_2` icon button also has a `create`
  label but opens a Radix dialog. Target the `arrow_forward` one specifically
  (match by icon text or `aria-haspopup` absence).
- The completion signal is currently a fixed 45-second timeout after each
  generation trigger. This is unreliable but functional for the first pass.
  Feature 3 will replace it with DOM observation. Do not over-engineer the
  timeout - just `setTimeout` + advance.
- Persistence uses `browser.storage.local`, which is async and has a ~5MB limit.
  The run state (prompts + results) fits easily within that.
- The sidepanel sends messages to the background, which orchestrates the run.
  The sidepanel does not talk to the content script directly for batch
  operations - the background owns the state machine.
- Entry points use the WXT globals (`defineBackground`, `defineContentScript`,
  `browser` from `wxt/browser`); no raw `chrome.*`.
- Conventions: TypeScript strict, no `any`, plain CSS, no em dashes in code or
  strings, no `console.log` left behind except where it helps this feature.