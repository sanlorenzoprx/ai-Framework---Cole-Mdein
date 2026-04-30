import { describe, expect, it } from "bun:test";

import { RecordRunSchema, StartExperimentSchema } from "@/features/experiments/schemas";

describe("StartExperimentSchema", () => {
  it("accepts a valid experiment", () => {
    const result = StartExperimentSchema.safeParse({
      programPath: "./program.md",
      programSha: "abc1234",
      task: "Reduce lint warnings in src/features/polls",
      metric: "lint_warnings",
      metricDirection: "min",
    });
    expect(result.success).toBe(true);
  });

  it("rejects an empty task", () => {
    const result = StartExperimentSchema.safeParse({
      programPath: "./program.md",
      programSha: "abc1234",
      task: "",
      metric: "lint_warnings",
      metricDirection: "min",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid metric direction", () => {
    const result = StartExperimentSchema.safeParse({
      programPath: "./program.md",
      programSha: "abc1234",
      task: "task",
      metric: "lint_warnings",
      metricDirection: "lower",
    });
    expect(result.success).toBe(false);
  });
});

describe("RecordRunSchema", () => {
  it("accepts a valid accepted run", () => {
    const result = RecordRunSchema.safeParse({
      experimentId: "exp-1",
      iteration: 0,
      hypothesis: "Reordering imports reduces warnings",
      diffSummary: "src/features/polls/service.ts: reordered imports",
      commitSha: "deadbeef",
      metricValue: 3,
      status: "accepted",
    });
    expect(result.success).toBe(true);
  });

  it("normalizes empty optional strings to undefined", () => {
    const parsed = RecordRunSchema.parse({
      experimentId: "exp-1",
      iteration: 1,
      hypothesis: "Try X",
      diffSummary: "diff",
      commitSha: "",
      status: "reverted",
      notes: "",
    });
    expect(parsed.commitSha).toBeUndefined();
    expect(parsed.notes).toBeUndefined();
  });

  it("rejects a negative iteration", () => {
    const result = RecordRunSchema.safeParse({
      experimentId: "exp-1",
      iteration: -1,
      hypothesis: "Try X",
      diffSummary: "diff",
      status: "accepted",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid status", () => {
    const result = RecordRunSchema.safeParse({
      experimentId: "exp-1",
      iteration: 0,
      hypothesis: "Try X",
      diffSummary: "diff",
      status: "kept",
    });
    expect(result.success).toBe(false);
  });
});
