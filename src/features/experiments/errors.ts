export class ExperimentError extends Error {
  public readonly code: string;
  public readonly statusCode: 400 | 401 | 403 | 404 | 409 | 500;

  constructor(message: string, code: string, statusCode: 400 | 401 | 403 | 404 | 409 | 500) {
    super(message);
    this.name = "ExperimentError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class ExperimentNotFoundError extends ExperimentError {
  constructor(id: string) {
    super(`Experiment not found: ${id}`, "EXPERIMENT_NOT_FOUND", 404);
  }
}

export class ExperimentRunConflictError extends ExperimentError {
  constructor(experimentId: string, iteration: number) {
    super(
      `Iteration ${iteration} already recorded for experiment ${experimentId}`,
      "EXPERIMENT_RUN_CONFLICT",
      409,
    );
  }
}
