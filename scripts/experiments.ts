/**
 * CLI shim for the experiments feature.
 * Used by .claude/skills/autoresearch and .claude/skills/bilevel-refine
 * so that loop-runner skills can read/write the experiment log without
 * importing TypeScript directly.
 *
 * Usage:
 *   bun run scripts/experiments.ts start --program-path ./program.md \
 *     --program-sha abc1234 --task "..." --metric val_bpb --metric-direction min
 *   bun run scripts/experiments.ts record --experiment-id <id> --iteration 0 \
 *     --hypothesis "..." --diff-summary "..." --status accepted [--commit-sha <sha>] \
 *     [--metric-value <num>] [--notes "..."]
 *   bun run scripts/experiments.ts summary --experiment-id <id>
 *   bun run scripts/experiments.ts list [--limit 20]
 *   bun run scripts/experiments.ts runs --experiment-id <id> [--limit 100]
 */

import {
  getExperimentSummary,
  listRecentExperiments,
  listRunsByExperiment,
  RecordRunSchema,
  recordRun,
  StartExperimentSchema,
  startExperiment,
} from "@/features/experiments";
import { ExperimentError } from "@/features/experiments/errors";

type ArgMap = Record<string, string>;

function parseArgs(argv: string[]): ArgMap {
  const out: ArgMap = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token || !token.startsWith("--")) {
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      out[key] = "true";
    } else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

function requireArg(args: ArgMap, key: string): string {
  const value = args[key];
  if (!value) {
    throw new Error(`Missing required argument: --${key}`);
  }
  return value;
}

function parseOptionalNumber(value: string | undefined): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Expected a finite number, got: ${value}`);
  }
  return parsed;
}

function commandStart(args: ArgMap): void {
  const input = StartExperimentSchema.parse({
    programPath: requireArg(args, "program-path"),
    programSha: requireArg(args, "program-sha"),
    task: requireArg(args, "task"),
    metric: requireArg(args, "metric"),
    metricDirection: requireArg(args, "metric-direction"),
  });
  const experiment = startExperiment(input);
  process.stdout.write(`${JSON.stringify(experiment)}\n`);
}

function commandRecord(args: ArgMap): void {
  const iteration = parseOptionalNumber(requireArg(args, "iteration"));
  if (iteration === undefined) {
    throw new Error("Missing required argument: --iteration");
  }
  const input = RecordRunSchema.parse({
    experimentId: requireArg(args, "experiment-id"),
    iteration,
    hypothesis: requireArg(args, "hypothesis"),
    diffSummary: requireArg(args, "diff-summary"),
    commitSha: args["commit-sha"],
    metricValue: parseOptionalNumber(args["metric-value"]),
    status: requireArg(args, "status"),
    notes: args["notes"],
  });
  const run = recordRun(input);
  process.stdout.write(`${JSON.stringify(run)}\n`);
}

function commandSummary(args: ArgMap): void {
  const summary = getExperimentSummary(requireArg(args, "experiment-id"));
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

function commandList(args: ArgMap): void {
  const limit = parseOptionalNumber(args["limit"]) ?? 20;
  const experiments = listRecentExperiments(limit);
  process.stdout.write(`${JSON.stringify(experiments, null, 2)}\n`);
}

function commandRuns(args: ArgMap): void {
  const limit = parseOptionalNumber(args["limit"]) ?? 100;
  const runs = listRunsByExperiment(requireArg(args, "experiment-id"), limit);
  process.stdout.write(`${JSON.stringify(runs, null, 2)}\n`);
}

const HELP = `experiments CLI

Commands:
  start    Start a new experiment
  record   Record a run for an experiment
  summary  Print summary for an experiment
  list     List recent experiments
  runs     List runs for an experiment

Run with --help for argument details, or see scripts/experiments.ts.
`;

const handlers: Record<string, (args: ArgMap) => void> = {
  start: commandStart,
  record: commandRecord,
  summary: commandSummary,
  list: commandList,
  runs: commandRuns,
};

function dispatch(command: string, args: ArgMap): void {
  const handler = handlers[command];
  if (!handler) {
    process.stderr.write(`Unknown command: ${command}\n${HELP}`);
    process.exit(2);
  }
  handler(args);
}

function reportError(error: unknown): never {
  if (error instanceof ExperimentError) {
    process.stderr.write(`${error.code}: ${error.message}\n`);
    process.exit(error.statusCode === 404 ? 4 : 9);
  }
  if (error instanceof Error) {
    process.stderr.write(`Error: ${error.message}\n`);
    process.exit(1);
  }
  process.stderr.write(`Unknown error: ${String(error)}\n`);
  process.exit(1);
}

function main(): void {
  const [, , command, ...rest] = process.argv;
  if (!command || command === "--help" || command === "-h") {
    process.stdout.write(HELP);
    return;
  }
  try {
    dispatch(command, parseArgs(rest));
  } catch (error) {
    reportError(error);
  }
}

main();
