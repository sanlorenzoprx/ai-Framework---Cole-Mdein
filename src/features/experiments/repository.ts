import { randomUUID } from "node:crypto";

import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "@/core/database/client";
import { experimentRuns, experiments } from "@/core/database/schema";

import type {
  Experiment,
  ExperimentRun,
  MetricDirection,
  NewExperiment,
  NewExperimentRun,
} from "./models";

export function createExperiment(data: Omit<NewExperiment, "id" | "createdAt">): Experiment {
  const id = randomUUID();
  const inserted = db
    .insert(experiments)
    .values({
      id,
      programPath: data.programPath,
      programSha: data.programSha,
      task: data.task,
      metric: data.metric,
      metricDirection: data.metricDirection,
    })
    .returning()
    .all();
  const row = inserted[0];
  if (!row) {
    throw new Error("Failed to insert experiment");
  }
  return row;
}

export function findExperimentById(id: string): Experiment | undefined {
  return db.select().from(experiments).where(eq(experiments.id, id)).limit(1).all()[0];
}

export function listRecentExperiments(limit = 20): Experiment[] {
  return db.select().from(experiments).orderBy(desc(experiments.createdAt)).limit(limit).all();
}

export function findRunByIteration(
  experimentId: string,
  iteration: number,
): ExperimentRun | undefined {
  return db
    .select()
    .from(experimentRuns)
    .where(
      and(eq(experimentRuns.experimentId, experimentId), eq(experimentRuns.iteration, iteration)),
    )
    .limit(1)
    .all()[0];
}

export function appendRun(data: Omit<NewExperimentRun, "id" | "createdAt">): ExperimentRun {
  const id = randomUUID();
  const inserted = db
    .insert(experimentRuns)
    .values({
      id,
      experimentId: data.experimentId,
      iteration: data.iteration,
      hypothesis: data.hypothesis,
      diffSummary: data.diffSummary,
      commitSha: data.commitSha ?? null,
      metricValue: data.metricValue ?? null,
      status: data.status,
      notes: data.notes ?? null,
    })
    .returning()
    .all();
  const row = inserted[0];
  if (!row) {
    throw new Error("Failed to insert experiment run");
  }
  return row;
}

export function listRunsByExperiment(experimentId: string, limit = 100): ExperimentRun[] {
  return db
    .select()
    .from(experimentRuns)
    .where(eq(experimentRuns.experimentId, experimentId))
    .orderBy(desc(experimentRuns.iteration))
    .limit(limit)
    .all();
}

export function getBestMetricValue(
  experimentId: string,
  direction: MetricDirection,
): number | null {
  const aggregator =
    direction === "min"
      ? sql<number>`min(${experimentRuns.metricValue})`
      : sql<number>`max(${experimentRuns.metricValue})`;
  const rows = db
    .select({ value: aggregator.mapWith(Number) })
    .from(experimentRuns)
    .where(
      and(eq(experimentRuns.experimentId, experimentId), eq(experimentRuns.status, "accepted")),
    )
    .all();
  const value = rows[0]?.value;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
