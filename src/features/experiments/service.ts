import { getLogger } from "@/core/logging";

import { ExperimentNotFoundError, ExperimentRunConflictError } from "./errors";
import type { Experiment, ExperimentRun, ExperimentSummary } from "./models";
import * as repository from "./repository";
import type { RecordRunInput, StartExperimentInput } from "./schemas";

const logger = getLogger("experiments.service");

export function startExperiment(input: StartExperimentInput): Experiment {
  logger.info(
    { task: input.task, metric: input.metric, programPath: input.programPath },
    "experiment.start_started",
  );
  const experiment = repository.createExperiment({
    programPath: input.programPath,
    programSha: input.programSha,
    task: input.task,
    metric: input.metric,
    metricDirection: input.metricDirection,
  });
  logger.info({ experimentId: experiment.id }, "experiment.start_completed");
  return experiment;
}

export function recordRun(input: RecordRunInput): ExperimentRun {
  logger.info(
    {
      experimentId: input.experimentId,
      iteration: input.iteration,
      status: input.status,
    },
    "experiment.record_run_started",
  );

  const experiment = repository.findExperimentById(input.experimentId);
  if (!experiment) {
    logger.error({ experimentId: input.experimentId }, "experiment.record_run_failed");
    throw new ExperimentNotFoundError(input.experimentId);
  }

  const existing = repository.findRunByIteration(input.experimentId, input.iteration);
  if (existing) {
    logger.error(
      { experimentId: input.experimentId, iteration: input.iteration },
      "experiment.record_run_failed",
    );
    throw new ExperimentRunConflictError(input.experimentId, input.iteration);
  }

  const run = repository.appendRun({
    experimentId: input.experimentId,
    iteration: input.iteration,
    hypothesis: input.hypothesis,
    diffSummary: input.diffSummary,
    commitSha: input.commitSha,
    metricValue: input.metricValue,
    status: input.status,
    notes: input.notes,
  });
  logger.info(
    { experimentId: input.experimentId, runId: run.id, iteration: input.iteration },
    "experiment.record_run_completed",
  );
  return run;
}

export function getExperimentSummary(experimentId: string): ExperimentSummary {
  const experiment = repository.findExperimentById(experimentId);
  if (!experiment) {
    throw new ExperimentNotFoundError(experimentId);
  }

  const runs = repository.listRunsByExperiment(experimentId);
  let acceptedRuns = 0;
  let revertedRuns = 0;
  let erroredRuns = 0;
  for (const run of runs) {
    if (run.status === "accepted") {
      acceptedRuns += 1;
    } else if (run.status === "reverted") {
      revertedRuns += 1;
    } else {
      erroredRuns += 1;
    }
  }

  const bestMetricValue = repository.getBestMetricValue(experimentId, experiment.metricDirection);
  const latestRun = runs[0];
  const latestMetricValue =
    latestRun && typeof latestRun.metricValue === "number" ? latestRun.metricValue : null;

  return {
    experiment,
    totalRuns: runs.length,
    acceptedRuns,
    revertedRuns,
    erroredRuns,
    bestMetricValue,
    latestMetricValue,
  };
}

export function listRecentExperiments(limit = 20): Experiment[] {
  return repository.listRecentExperiments(limit);
}

export function listRunsByExperiment(experimentId: string, limit = 100): ExperimentRun[] {
  const experiment = repository.findExperimentById(experimentId);
  if (!experiment) {
    throw new ExperimentNotFoundError(experimentId);
  }
  return repository.listRunsByExperiment(experimentId, limit);
}
