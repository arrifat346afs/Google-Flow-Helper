# Build Plan

## MVP

- [x] 1. **Prompt file loading** - pick a `.txt` in the sidepanel, parse it into
  a prompt list, and show a preview of what was loaded
- [ ] 2. **Single injection & start** - inject the next prompt into the Flow
  editor and trigger generation
- [ ] 3. **Auto-run whole queue** - run the remaining prompts in order, skipping
  empty, malformed, or too-long entries, and logging failures to continue
- [ ] 4. **Progress & completion log** - show completed / total and a per-prompt
  outcome: done, failed, or skipped
- [ ] 5. **Store readiness** - detect when Flow finishes a generation reliably,
  then package both Chrome and Firefox zips and vet them against store
  requirements