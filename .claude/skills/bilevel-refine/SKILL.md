---
name: bilevel-refine
description: Outer loop of the bilevel autoresearch system. Reads accumulated experiment_runs from the SQLite log, identifies systematic patterns (which hypothesis classes get accepted vs reverted, whether the metric is plateauing, whether eval budget is mis-set), and proposes a diff to the project-local ./program.md. Implements the recursive self-improvement idea: the inner loop optimizes code; this outer loop optimizes the program that drives the inner loop.
allowed-tools: Bash(bun:*), Bash(git:*), Bash(sqlite3:*), Read, Edit, Write
---

# Bilevel-refine — outer loop

The inner loop (`autoresearch`) edits *source code*. This skill edits the *program.md* that tells the inner loop what to do. That two-level structure is what "bilevel" means here:

| Level | Optimizes | State updated |
|---|---|---|
| Inner | Source code in `allowed_files` | Git history + `experiment_runs` rows |
| Outer (this skill) | `./program.md` itself | Git history of `program.md` |

## When to use

- After ≥10 inner iterations on the same `program.md`.
- When the inner loop has plateaued (accept rate dropping, metric stuck).
- When the user says "refine the program", "tune the autoresearch loop", or "/bilevel-refine".

## Inputs

- `EXPERIMENT_ID` (optional). If omitted, picks the most recent experiment.
- `--auto` flag (optional). If present, applies the proposed diff and commits it. Default is **propose-only** — print the diff for human review.

## Algorithm

### Step 1 — load context

```bash
# Most recent experiment if not given
bun run experiments list --limit 1

# Full run history for the chosen experiment
bun run experiments runs --experiment-id $EXPERIMENT_ID --limit 200

# Current program.md
cat ./program.md
```

### Step 2 — compute diagnostics

From the runs, compute (no LLM needed; pure aggregation — but you may also use the model's judgement on hypothesis text):

| Diagnostic | How to compute | What it suggests |
|---|---|---|
| **Accept rate** | accepted / (accepted+reverted) | < 0.2: hypotheses too aggressive or eval too strict; > 0.8: easy wins, increase difficulty |
| **Error rate** | errored / total | > 0.2: eval_command is brittle, fix it |
| **Metric trajectory** | sequence of accepted metric_values | flat for last 5 → plateau, change strategy |
| **Hypothesis diversity** | cluster hypothesis text | if dominant cluster covers >60% of runs, broaden |
| **Iteration cost** | wall time per iteration (if `notes` carries it) | tune `max_iterations` or `eval_command` to match |

### Step 3 — propose program.md edits

Given the diagnostics, propose ONE coherent set of edits. Examples:

- **Plateau** → narrow `task` to a more specific sub-goal; or add an "Experimentation" hint about what *not* to retry.
- **Low accept rate** → loosen `metric` (e.g. measure subset of warnings only); shorten `eval_command` so iterations are cheaper.
- **High error rate** → fix `eval_command` shell escaping; require it to print METRIC even on failure.
- **Dominant hypothesis cluster** → add an "anti-pattern" note in the Experimentation section listing the played-out approach.
- **Iterations too cheap (<5s)** → consider increasing `parallel_hypotheses` to 2 or 3.
- **Iterations too expensive (>5min)** → reduce eval scope, or split the task.

Write the proposed new `program.md` to `/tmp/program.md.proposed`. Then:

```bash
diff -u ./program.md /tmp/program.md.proposed
```

Print the diff plus a 5-bullet rationale citing the specific diagnostics that motivated each change.

### Step 4 — apply (only with --auto)

```bash
# Default: propose-only. Print the diff and stop.
# With --auto:
mv /tmp/program.md.proposed ./program.md
git add ./program.md
git commit -m "bilevel-refine: <one-line summary of changes>

Diagnostics:
- accept_rate: <n>
- error_rate: <n>
- metric_trajectory: <last 5 values>
- ..."
```

### Step 5 — record the bilevel iteration

The bilevel iteration itself is logged as an experiment_run with a special status. After applying:

```bash
NEW_SHA=$(git rev-parse HEAD:program.md)
bun run experiments record \
  --experiment-id $EXPERIMENT_ID \
  --iteration <next iteration number> \
  --hypothesis "bilevel: refined program.md" \
  --diff-summary "program.md updated: <fields changed>" \
  --status accepted \
  --commit-sha <commit sha> \
  --notes "bilevel-refine; new program_sha=$NEW_SHA"
```

This keeps a single, queryable timeline of both inner and outer loop activity.

## Guardrails

- **Propose-only by default**. Never edit `./program.md` without `--auto`.
- **One change per round**. Resist the temptation to rewrite the whole program. Small diffs make the impact attributable.
- **Never widen `allowed_files` automatically**. Widening scope is a security/blast-radius decision the human owns.
- **Never set `parallel_hypotheses > 4`** without explicit user confirmation.
- **Stop if the experiment has < 10 runs** — there is not enough signal yet. Tell the user to run more inner iterations first.

## Output to user

5-bullet diagnostic summary + the unified diff + a one-line recommendation:

```
- accept_rate: 0.30 (10 of 33 runs)
- error_rate:  0.06
- metric_trajectory: [12, 11, 10, 9, 9, 9, 9]   (plateaued)
- dominant cluster: "reorder imports" (40%)
- proposed change: narrow task to "reduce un-typed `any` usage in src/features/polls/service.ts"

Run `/bilevel-refine --auto` to apply, or edit /tmp/program.md.proposed yourself and commit.
```
