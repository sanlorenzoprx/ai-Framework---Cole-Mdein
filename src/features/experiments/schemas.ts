import { z } from "zod/v4";

export const StartExperimentSchema = z.object({
  programPath: z.string().trim().min(1, "programPath is required").max(500),
  programSha: z.string().trim().min(1, "programSha is required").max(64),
  task: z.string().trim().min(1, "task is required").max(2000),
  metric: z.string().trim().min(1, "metric is required").max(100),
  metricDirection: z.enum(["min", "max"]),
});

export type StartExperimentInput = z.infer<typeof StartExperimentSchema>;

export const RecordRunSchema = z.object({
  experimentId: z.string().trim().min(1),
  iteration: z.number().int().nonnegative(),
  hypothesis: z.string().trim().min(1, "hypothesis is required").max(2000),
  diffSummary: z.string().trim().min(1, "diffSummary is required").max(4000),
  commitSha: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  metricValue: z.number().finite().optional(),
  status: z.enum(["accepted", "reverted", "errored"]),
  notes: z
    .string()
    .trim()
    .max(4000)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
});

export type RecordRunInput = z.infer<typeof RecordRunSchema>;
