import type { InferInsertModel, InferSelectModel } from "drizzle-orm";

import type { experimentRuns, experiments } from "@/core/database/schema";

export type Experiment = InferSelectModel<typeof experiments>;
export type NewExperiment = InferInsertModel<typeof experiments>;

export type ExperimentRun = InferSelectModel<typeof experimentRuns>;
export type NewExperimentRun = InferInsertModel<typeof experimentRuns>;

export type RunStatus = "accepted" | "reverted" | "errored";
export type MetricDirection = "min" | "max";

export interface ExperimentSummary {
  experiment: Experiment;
  totalRuns: number;
  acceptedRuns: number;
  revertedRuns: number;
  erroredRuns: number;
  bestMetricValue: number | null;
  latestMetricValue: number | null;
}
