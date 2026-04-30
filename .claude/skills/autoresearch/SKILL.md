---
name: autoresearch
description: Run an autonomous edit → eval → accept-or-revert loop driven by a project-local program.md. Mirrors Karpathy's autoresearch pattern (https://github.com/karpathy/autoresearch). Use when the user wants to optimize a measurable metric (lint warnings, test failures, perf benchmark, etc.) without supervising every iteration. The user must have a ./program.md at the repo root; if missing, copy program.md.template.
allowed-tools: Bash(bun:*), Bash(npx tsc:*), Bash(git:*), Bash(sqlite3:*), Read, Edit, Write, Grep, Glob
---

# Autoresearch — inner loop

This skill runs Karpathy's autoresearch pattern against the *current repo*. It is the **inner loop** of a bilevel system: program.md is the human-authored "skill" that defines the task; this skill executes it.

## When to use this skill

Trigger when the user says any of:
- "run autoresearch"
- "optimize <metric> autonomously"
- "/autoresearch"
- "iterate on the polls feature until lint warnings = 0"

Do NOT trigger if there is no `./program.md` (Setup step handles that).

## Setup (run once at start)

1. Check `./program.md` exists:
   ```bash
   test -f ./program.md && echo OK || echo MISSING
   ```
2. If `MISSING`, copy the template, tell the user to fill it in, and stop:
   ```bash
   cp .claude/skills/autoresearch/program.md.template ./program.md
   ```
   Then say: "I created `./program.md`. Edit it (set task, eval_command, metric, allowed_files), then run `/autoresearch` again."
3. If `OK`, parse program.md (see "Parsing program.md" below) and continue.
4. Verify the working tree is clean:
   ```bash
   git status --porcelain
   ```
   If output is non-empty, ask the user to commit/stash before starting. The loop relies on `git restore`/`git reset --hard` to revert failed iterations.
5. Capture the program.md sha:
   ```bash
   git rev-parse HEAD:program.md
   ```
6. Start the experiment record:
   ```bash
   bun run experiments start \
     --program-path ./program.md \
     --program-sha <sha> \
     --task "<task from program.md>" \
     --metric "<metric from program.md>" \
     --metric-direction <min|max>
   ```
   Stdout returns JSON `{"id": "...", ...}`. Save the `id` as `EXPERIMENT_ID` for the run.

## Parsing program.md

`./program.md` is human-readable Markdown with one fenced YAML block tagged `autoresearch`. Extract:

- `task` — short description (string)
- `metric` — name of the scalar to optimize (string)
- `metric_direction` — `min` or `max`
- `eval_command` — bash command run each iteration; must print exactly one line `METRIC=<number>` to stdout (or stderr) for the loop to read
- `allowed_files` — list of glob patterns the agent may edit. Anything else is off-limits.
- `max_iterations` — stop after this many iterations (default 12)
- `patience` — stop after this many consecutive non-improvements (default 5)
- `parallel_hypotheses` — if > 1, delegate to the `hyperagent` skill instead of running sequentially (default 1)

If any required field is missing, stop and ask the user to fix program.md.

## Iteration contract

For each iteration `i = 0, 1, 2, ...`:

1. **Hypothesize**. Read program.md and the recent run history:
   ```bash
   bun run experiments runs --experiment-id $EXPERIMENT_ID --limit 10
   ```
   Form ONE specific, testable hypothesis. Write it down (1-2 sentences).
2. **Edit**. Modify only files matching `allowed_files`. Refuse to edit anything else.
3. **Evaluate**. Run the `eval_command` from program.md. Capture the `METRIC=<n>` line:
   ```bash
   <eval_command> 2>&1 | tee /tmp/autoresearch-$i.log
   ```
   Parse the metric value. If the eval fails (non-zero exit, no METRIC= line), treat the iteration as `errored` and revert.
4. **Compare**. Read the best metric so far:
   ```bash
   bun run experiments summary --experiment-id $EXPERIMENT_ID
   ```
   - direction=min → improvement iff `new < best`
   - direction=max → improvement iff `new > best`
   - first iteration always counts as improvement
5. **Accept or revert**.
   - **Accept**: `git add -A && git commit -m "autoresearch[$i]: <hypothesis> ($metric=<n>)"`. Capture the commit sha.
   - **Revert**: `git restore --staged --worktree .` and `git clean -fd` to drop new files. No commit. No commit_sha.
6. **Record**:
   ```bash
   bun run experiments record \
     --experiment-id $EXPERIMENT_ID \
     --iteration $i \
     --hypothesis "<one-line hypothesis>" \
     --diff-summary "<short summary of files touched>" \
     --status <accepted|reverted|errored> \
     [--commit-sha <sha>] \
     [--metric-value <n>] \
     [--notes "<short note, e.g. why eval failed>"]
   ```
7. **Continue**. Increment `i`. Stop when any of: `i >= max_iterations`, last `patience` iterations all reverted/errored, or the user interrupts.

## Stopping rules (hard-coded, do not override)

- Stop immediately on any change to a file *outside* `allowed_files` (revert and report).
- Stop if `eval_command` modifies files outside the worktree (e.g. pushes to remote).
- Never run destructive git commands beyond `git restore`, `git clean -fd`, `git reset --hard HEAD`. Never `git push --force`. Never operate on branches other than the current one.
- Do not run `--no-verify` on commits. Pre-commit hooks are part of the eval.

## Output to user

At the end (or on interrupt), print a 5-line summary:
```
Experiment: <id>
Iterations: <n> (accepted=<a>, reverted=<r>, errored=<e>)
Best <metric>: <value>  (commit <sha>)
Latest <metric>: <value>
Run `bun run experiments summary --experiment-id <id>` for full details.
```

## Hand-off to hyperagent

If `parallel_hypotheses > 1` in program.md, instead of running iterations sequentially, invoke the `hyperagent` skill with the same `EXPERIMENT_ID`. It will fan out hypotheses into worktree subagents and merge the winner.
