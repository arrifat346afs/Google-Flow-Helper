# Build Plan

## MVP

- [x] 1. **Prompt file loading** - pick a `.txt` in the sidepanel, parse it into
  a prompt list, and show a preview of what was loaded
- [ ] 2. **Batch runner** - inject prompts into Flow one at a time, trigger
  generation, skip empty/malformed entries, show progress (completed/total +
  per-prompt outcome), pause/resume, persist state across sessions
- [ ] 3. **Store readiness** - detect when Flow finishes a generation reliably,
  then package both Chrome and Firefox zips and vet them against store
  requirements