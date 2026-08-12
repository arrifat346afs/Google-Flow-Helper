# Google Flow Helper - Project Overview

> A browser extension that batch-runs image and video creation prompts in the
> Google Flow editor (labs.google/fx/tools/flow).
> (Generated from the two plans. When the plans change, re-run `/overview`.)

## Problem

Typing image/video creation prompts into the Google Flow editor one at a time
is slow and repetitive. Creators who need many assets spend time on copy-paste
entry instead of generating. Google Flow Helper automates the queue: read a list
of prompts from a `.txt` file, inject each into the editor, and drive the whole
batch to completion.

## Users

- **Individual creators** - people generating image/video assets at volume on
  Google Flow. They want to load many prompts, start a run, and step away while
  the batch completes. No accounts, tiers, or access control.

## Features

In build-plan order. The headline is the batch runner.

1. **Prompt file loading** - pick a `.txt` in the sidepanel, parse it into a
   prompt list, and preview what was loaded.
2. **Batch runner** - inject prompts into Flow one at a time, trigger
   generation, skip empty/malformed/too-long entries, show progress
   (completed/total + per-prompt outcome), pause/resume, and persist state
   across sessions.
3. **Store readiness** - reliably detect when Flow finishes a generation, then
   package Chrome and Firefox zips and vet them against store requirements.

## Data model

No app data is stored, so there is no real data model. Prompts live only in
runtime memory for the current run and are never persisted or exfiltrated beyond
the editor injection.

### Prompt list (runtime only)

- `prompts` (string[]) - the parsed prompt text in file order, held for the
  current sidepanel session
- `index` (number) - position of the next prompt to inject
- `results` (map: index -> `done` | `failed` | `skipped`) - per-prompt outcome
  used by the progress log; cleared at the end of a run
- `paused` (boolean) - whether the run is paused

### Settings (persisted)

- stored via `browser.storage.local`
- `runOptions` (record) - run options, e.g. whether to stop on failure or skip
  and continue. Shape will lock in during feature 2 (batch runner).
- `runState` (record) - persisted run state for resume across sessions: prompts,
  index, results. Shape will lock in during feature 2.

> TODO: `runOptions` and `runState` shapes are not decided yet; lock them in
> during feature 2.

## Tech stack

- **WXT 0.21** - extension framework: manifest, entry points, dev/browser
  scripts, zip packaging.
- **React 19** - sidepanel UI.
- **TypeScript** - typed entry points and logic; `bun compile` is the build gate.
- **Bun** - package manager and script runner.
- **WebExtension `browser` API** - sidepanel, content script, runtime messaging,
  `storage.local` settings.
- **Plain CSS** - all styling.

## Monetization

Not monetized. Personal/v1 tool.

## UI/UX

A compact, dark, functional sidepanel that sits quietly beside the Flow editor.
Main screens:

- Load - pick a `.txt` file and preview the parsed prompts
- Run - start/pause/resume the queue, show progress (completed / total)
- Log - per-prompt outcome: done, failed, or skipped

## Deployment

Chrome Web Store and Firefox AMO.

- Build/package: `bun zip` (Chrome) and `bun zip:firefox` (Firefox)
- Artifacts land in WXT's `.output/`
- No backend, hosting, database, env vars, or health checks. Manifest settings
  (permissions, host match for `labs.google/fx/tools/flow/*`, sidepanel) must
  satisfy store policy; vet in feature 5.

## Open questions

- **Completion signal** - the batch runner needs a reliable "generation is
  finished, advance to the next prompt" signal from the Flow page. TBD during
  feature 2 (Slate editor state, disabled run button, or DOM observation).
- **Failure handling default** - plan says "log and continue"; the stop-on-first
  failure option is a candidate `runOptions` setting, not yet decided.
- **FF/Chrome parity** - confirm the content script and messaging behave the
  same on Firefox before feature 3.