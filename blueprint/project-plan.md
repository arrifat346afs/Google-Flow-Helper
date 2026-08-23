# Project Plan

## 1. Problem - What problem are we solving?

Manually typing image/video creation prompts into the Google Flow editor
(labs.google/fx/tools/flow) one at a time is slow and repetitive. Creators who
need many assets waste time on copy-paste entry instead of generating.

## 2. Users - Who is this for?

Individual creators generating image/video assets at volume on Google Flow.

## 3. Features - What does the MVP need?

- Load a `.txt` file of prompts into the sidepanel and preview them
- Inject the next prompt into the Flow editor and trigger generation
- Auto-run the whole queue with lightweight validation (skip empty, malformed,
  or too-long prompts; log failures and continue)
- Show progress (completed / total) and a per-prompt outcome log

## 4. Data - What are we storing?

No app data stored. The `.txt` is read at run time and never persisted, and the
extension never sends prompts anywhere beyond the editor injection. Only
extension settings (e.g. run options) live in `browser.storage.local`.

## 5. Tech - What stack are we using?

- WXT 0.21 + React 19 + TypeScript, run through Bun
- Content script scoped to `labs.google/fx/tools/flow/*`, sidepanel UI, runtime
  messaging between the two
- Plain CSS for all styling
- Settings via `browser.storage.local`

## 6. Monetize - How will this make money?

Not monetized.

## 7. UI/UX - How should this look and feel?

A compact, dark, functional sidepanel that sits quietly beside the Flow editor.
Minimal controls: load file, start, progress, and outcome log.

## 8. Deployment - Where and how will this ship?

Chrome Web Store and Firefox AMO. WXT packages it: `bun zip` for Chrome and
`bun zip:firefox` for Firefox. It is a browser extension, so there is no backend,
hosting, database, env vars, or health checks.