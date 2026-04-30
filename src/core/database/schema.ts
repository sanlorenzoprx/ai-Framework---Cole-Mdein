import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`).notNull(),
};

export const polls = sqliteTable("polls", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  ...timestamps,
});

export const pollOptions = sqliteTable("poll_options", {
  id: text("id").primaryKey(),
  pollId: text("poll_id")
    .notNull()
    .references(() => polls.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  position: integer("position").notNull().default(0),
});

export const votes = sqliteTable("votes", {
  id: text("id").primaryKey(),
  pollId: text("poll_id")
    .notNull()
    .references(() => polls.id, { onDelete: "cascade" }),
  optionId: text("option_id")
    .notNull()
    .references(() => pollOptions.id, { onDelete: "cascade" }),
  voterToken: text("voter_token").notNull(),
  ...timestamps,
});

export const experiments = sqliteTable("experiments", {
  id: text("id").primaryKey(),
  programPath: text("program_path").notNull(),
  programSha: text("program_sha").notNull(),
  task: text("task").notNull(),
  metric: text("metric").notNull(),
  metricDirection: text("metric_direction", { enum: ["min", "max"] }).notNull(),
  ...timestamps,
});

export const experimentRuns = sqliteTable("experiment_runs", {
  id: text("id").primaryKey(),
  experimentId: text("experiment_id")
    .notNull()
    .references(() => experiments.id, { onDelete: "cascade" }),
  iteration: integer("iteration").notNull(),
  hypothesis: text("hypothesis").notNull(),
  diffSummary: text("diff_summary").notNull(),
  commitSha: text("commit_sha"),
  metricValue: real("metric_value"),
  status: text("status", { enum: ["accepted", "reverted", "errored"] }).notNull(),
  notes: text("notes"),
  ...timestamps,
});
