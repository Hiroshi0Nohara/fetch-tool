import { sql } from "drizzle-orm";
import {
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const recoveryRuns = pgTable("recovery_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  status: text("status").notNull().default("running"),
  total: integer("total").notNull().default(0),
  recovered: integer("recovered").notNull().default(0),
  partial: integer("partial").notNull().default(0),
  blocked: integer("blocked").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const recoveryItems = pgTable(
  "recovery_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    runId: uuid("run_id")
      .notNull()
      .references(() => recoveryRuns.id, { onDelete: "cascade" }),
    sourceId: text("source_id").notNull(),
    status: text("status").notNull(),
    message: text("message").notNull(),
    artifactCount: integer("artifact_count").notNull().default(0),
    byteSize: integer("byte_size").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("recovery_items_run_source_unique").on(table.runId, table.sourceId),
    index("recovery_items_source_idx").on(table.sourceId),
  ],
);

export const artifacts = pgTable(
  "artifacts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    runId: uuid("run_id")
      .notNull()
      .references(() => recoveryRuns.id, { onDelete: "cascade" }),
    sourceId: text("source_id").notNull(),
    path: text("path").notNull(),
    originUrl: text("origin_url").notNull(),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    sha256: text("sha256").notNull(),
    payload: bytea("payload"),
    provenance: text("provenance").notNull().default("network"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("artifacts_run_path_unique").on(table.runId, table.sourceId, table.path),
    index("artifacts_source_idx").on(table.sourceId),
  ],
);

export const sourceNotes = pgTable("source_notes", {
  sourceId: text("source_id").primaryKey(),
  note: text("note").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
