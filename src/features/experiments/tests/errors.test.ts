import { describe, expect, it } from "bun:test";

import {
  ExperimentError,
  ExperimentNotFoundError,
  ExperimentRunConflictError,
} from "@/features/experiments/errors";

describe("ExperimentError", () => {
  it("ExperimentNotFoundError carries 404 + code", () => {
    const error = new ExperimentNotFoundError("exp-1");
    expect(error).toBeInstanceOf(ExperimentError);
    expect(error.statusCode).toBe(404);
    expect(error.code).toBe("EXPERIMENT_NOT_FOUND");
    expect(error.message).toContain("exp-1");
  });

  it("ExperimentRunConflictError carries 409 + iteration in message", () => {
    const error = new ExperimentRunConflictError("exp-1", 7);
    expect(error.statusCode).toBe(409);
    expect(error.code).toBe("EXPERIMENT_RUN_CONFLICT");
    expect(error.message).toContain("7");
    expect(error.message).toContain("exp-1");
  });
});
