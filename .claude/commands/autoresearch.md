---
description: Run the autonomous autoresearch inner loop against ./program.md (Karpathy-style edit -> eval -> accept-or-revert). Optionally pass --refine to invoke the bilevel outer loop instead.
argument-hint: [--refine] [--auto]
---

# Autoresearch

Driver for the bilevel autoresearch system in this repo.

**Args**: $ARGUMENTS

## Behavior

- No args (or `--inner`): invoke the **`autoresearch`** skill (inner loop).
  - The skill checks `./program.md`; if missing, copies the template and stops for human edit.
  - Otherwise it runs iterations until `max_iterations`, `patience` exhausted, or interrupt.
  - If `program.md` sets `parallel_hypotheses > 1`, the skill hands off to `hyperagent` for fan-out rounds.

- `--refine` (or `--bilevel`): invoke the **`bilevel-refine`** skill (outer loop).
  - Reads `experiment_runs` and proposes a diff to `./program.md`.
  - Default is propose-only. Pass `--auto` together with `--refine` to apply + commit the proposed diff.

## Examples

```
/autoresearch                       # run inner loop
/autoresearch --refine              # propose program.md edits (no commit)
/autoresearch --refine --auto       # propose + apply + commit
```

## Cross-references

- Inner loop skill: `.claude/skills/autoresearch/SKILL.md`
- Fan-out skill:    `.claude/skills/hyperagent/SKILL.md`
- Outer loop skill: `.claude/skills/bilevel-refine/SKILL.md`
- Template:         `.claude/skills/autoresearch/program.md.template`
- CLI shim:         `scripts/experiments.ts` (run via `bun run experiments ...`)
- Schema:           `src/core/database/schema.ts` (`experiments`, `experiment_runs`)
- Service:          `src/features/experiments/`
