# Google Flow Helper

A browser extension that batch-runs image and video creation prompts in the
Google Flow editor (labs.google/fx/tools/flow). Give it a `.txt` file of prompts;
it reads the file, checks the prompts, injects each one into the Flow editor, and
completes the full queue.

## Commands

- Dev server: `bun dev` (load the extension from the launched browser)
- Dev (Firefox): `bun dev:firefox`
- Build: `bun build`
- Package: `bun zip`
- Typecheck: `bun compile`

## Project workflow

The AI Blueprint workflow documentation for this project lives in
`blueprint/README.md`.