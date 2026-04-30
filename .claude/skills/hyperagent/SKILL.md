---
name: hyperagent
description: Hierarchical planner that decomposes a single autoresearch task into K parallel hypotheses, runs each in its own git worktree via subagents, scores them, and merges the winning diff. Invoked by the autoresearch skill when program.md sets parallel_hypotheses > 1. Implements the "agent that composes agents" reading of the Hyperagents (ICLR 2026) paper.
allowed-tools: Bash(bun:*), Bash(git:*), Bash(sqlite3:*), Read, Edit, Write
---

# Hyperagent — hierarchical planner

This skill is the **fan-out** mode for `.claude/skills/autoresearch`. Instead of running iterations sequentially, the hyperagent:

1. Reads the same `./program.md`
2. Generates `K = parallel_hypotheses` *distinct* hypotheses for the next iteration
3. Spawns `K` subagents, each in an isolated git worktree
4. Each subagent runs **one** iteration of the autoresearch loop
5. The planner reads each subagent's reported metric, picks the winner, merges its commit into the working branch, and discards the others

## When to use

- Invoked by `autoresearch` skill when program.md has `parallel_hypotheses: N` with N > 1.
- Also usable directly: "run a hyperagent round on this task".
- A single hyperagent invocation = ONE round (one decision point). Looping multiple rounds is the caller's responsibility.

## Inputs

- `EXPERIMENT_ID` — the experiment row id (created by the parent autoresearch invocation). Required.
- `K` — number of parallel hypotheses (from program.md `parallel_hypotheses`). Required, 2 ≤ K ≤ 4.
- `ITERATION_BASE` — current iteration counter from the parent loop. Required. Subagent i records iteration `ITERATION_BASE + i` (0-indexed within the round).

If invoked without these, prompt the user once for them.

## Algorithm

### Step 1 — generate K distinct hypotheses

Read `./program.md` and the last 10 runs:
```bash
bun run experiments runs --experiment-id $EXPERIMENT_ID --limit 10
```

Generate exactly K hypotheses. Each must:
- Target a *different* mechanism (refactor X vs. inline Y vs. memoize Z — not three flavors of the same change).
- Touch only files in `allowed_files`.
- Be expressible in 1-2 sentences.

Reject your own duplicates and re-generate if two converge.

### Step 2 — fan out to subagents in parallel

In a **single message**, call the `Agent` tool K times in parallel. Each call:

- `subagent_type: "general-purpose"`
- `isolation: "worktree"` (built into the Agent tool — gives each subagent its own checkout)
- `description: "autoresearch hypothesis <i>"`
- `prompt:` use the template in `./prompt.subagent.md` (see below). The prompt MUST include:
  - the hypothesis (verbatim)
  - the `eval_command` from program.md
  - the `allowed_files` whitelist
  - the iteration index = `ITERATION_BASE + i`
  - the `EXPERIMENT_ID`
  - explicit instructions to run the eval, parse `METRIC=<n>`, and report back: hypothesis, metric value, commit_sha (if accepted), and a 1-line diff summary. The subagent SHOULD NOT itself record to the experiments DB — only the parent (this skill) records, to keep ordering deterministic.

### Step 3 — score and pick the winner

Collect K results. The winner is the one that:
1. Did not error
2. Has the best metric per `metric_direction`
3. On tie, prefers the smallest diff

If all K errored or none improved, declare the round a no-op.

### Step 4 — merge the winner

Each subagent ran in its own worktree, so the parent branch is untouched. To merge:

```bash
# Locate the winner worktree
git worktree list
# Cherry-pick the winner's commit (subagent reports it)
git cherry-pick <winner-commit-sha>
```

Discard losers:
```bash
# For each loser worktree
git worktree remove --force <path>
```

### Step 5 — record K rows

For each of the K subagent results (winner + losers), record one row:

```bash
bun run experiments record \
  --experiment-id $EXPERIMENT_ID \
  --iteration <ITERATION_BASE + i> \
  --hypothesis "<hypothesis i>" \
  --diff-summary "<one-line summary>" \
  --status <accepted (winner only) | reverted | errored> \
  [--commit-sha <sha if accepted>] \
  [--metric-value <n>] \
  --notes "hyperagent round, K=$K, hypothesis $i of $K"
```

Only the winner gets `accepted`. Losers get `reverted`. Failed subagents get `errored`.

## Guardrails

- **K ≤ 4**: Spawning more parallel worktrees is rarely worth it and can saturate the disk.
- **No nested hyperagent**: Subagents must not themselves invoke `hyperagent` — only the autoresearch inner loop. Otherwise fan-out explodes.
- **Worktree cleanup**: Always `git worktree remove --force` losers, even on error. Leaving stale worktrees breaks subsequent rounds.
- **Single source of truth for records**: Only this skill writes to `experiment_runs` for a hyperagent round. Subagents return results; they do not write.

## Subagent prompt template

The fan-out call's prompt should follow this shape (substitute `${...}`):

```
You are running ONE iteration of an autoresearch loop in an isolated git worktree.

Hypothesis: ${hypothesis}
Eval command: ${eval_command}
Allowed files (you may ONLY edit these): ${allowed_files joined}
Iteration: ${iteration}
Experiment id: ${experiment_id}

Steps:
1. Make the smallest possible edit that tests the hypothesis. Edit ONLY allowed files.
2. Run: ${eval_command}
3. Parse the line `METRIC=<n>` from the output. If absent or eval failed, report status=errored.
4. If improved, run: git add -A && git commit -m "hyperagent[${iteration}]: ${short_hypothesis}"; capture sha.
5. If not improved, do not commit; leave the worktree dirty (the parent will discard).

Report back ONLY this JSON, on its own line, no prose:
{"iteration": ${iteration}, "hypothesis": "...", "metric_value": <number|null>, "commit_sha": "<sha|null>", "diff_summary": "<one line>", "status": "accepted"|"reverted"|"errored", "worktree": "<absolute path>"}
```

Keep the parent's reading of these JSON lines deterministic: instruct the subagent to emit nothing else after the JSON line.
