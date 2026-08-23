---
description: Interactive project onboarding — generates agent-ready docs through structured interview
---

You are running the /onboard command for this project.

Your goal: interview the developer and generate complete, agent-ready project
documentation through structured conversation.

## Instructions

1. Read \`.agents/skills/onboard/SKILL.md\` for an overview of the process.
2. Survey the project: package manager and lockfile, manifest scripts, framework
   and runtime config, source layout, existing \`.gitignore\`, adapters present
   (\`.agents/\`, \`.claude/\`, \`CLAUDE.md\`), Blueprint file git tracking, and the
   two planning docs.
3. Based on what exists:
   - FRESH → plans and setup files mostly empty or worksheet-like; run the full
     interview (SKILL.md steps 0-7)
   - PARTIAL → setup partly tuned; skip items already answered by existing files
   - REFINE → docs already populated; summarize what's defined and ask what to
     change, preserving unchanged sections
4. Write files to the project root as the SKILL.md steps describe.

## Behavior rules
- Ask ONE question at a time
- Reflect each answer back in one sentence before moving on
- Suggest opinionated defaults when the developer is unsure
- Never dump all questions at once
- In refine mode: preserve unchanged sections
- Write files to the project root

$ARGUMENTS
