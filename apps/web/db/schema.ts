import {
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"

// ─── Arena: AI agents paper-trading live Bitcoin ─────────────────────────────
// Paper money only: amounts are doubles, precision is not the point.

/** One experiment: a set of agents trading the same price feed. */
export const arenaRuns = pgTable(
  "arena_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** `live`: one tick per interval from the live feed. `replay`: historical candles, as fast as the agents answer. */
    mode: text("mode", { enum: ["live", "replay"] }).notNull(),
    symbol: text("symbol").notNull().default("BTCUSDT"),
    interval: text("interval").notNull().default("1m"),
    /** Set by the page or the CLI; the worker reads it every second. */
    status: text("status", { enum: ["running", "paused", "done", "failed"] })
      .notNull()
      .default("running"),
    startingCash: doublePrecision("starting_cash").notNull(),
    feeRate: doublePrecision("fee_rate").notNull(),
    /** Tick budget; null means until stopped (live only). */
    ticks: integer("ticks"),
    /** Replay only: close time of the last candle, fixed at creation so a resume replays the same series. */
    replayEnd: timestamp("replay_end"),
    /** Live only: when the run stops by itself; null means until stopped. */
    endsAt: timestamp("ends_at"),
    /** Seed of the Random agent's dice. */
    seed: integer("seed").notNull().default(0),
    /** Last sign of life of the worker driving the run. */
    heartbeatAt: timestamp("heartbeat_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("arena_runs_created_at_idx").on(table.createdAt)]
)

/** A trader inside a run, with its current paper portfolio. */
export const arenaAgents = pgTable(
  "arena_agents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => arenaRuns.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["random", "hold", "llm"] }).notNull(),
    /** Ollama model name, for `llm` agents. */
    model: text("model"),
    /** `naked`: prices only. `skilled`: indicators plus a strategy in the prompt. */
    profile: text("profile"),
    cash: doublePrecision("cash").notNull(),
    btc: doublePrecision("btc").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("arena_agents_run_id_idx").on(table.runId)]
)

/** One price observation of a run. */
export const arenaTicks = pgTable(
  "arena_ticks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => arenaRuns.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    /** Market time of the candle close. */
    at: timestamp("at").notNull(),
    price: doublePrecision("price").notNull(),
  },
  (table) => [
    uniqueIndex("arena_ticks_run_id_seq_key").on(table.runId, table.seq),
  ]
)

/** What one agent did at one tick, and the portfolio right after. */
export const arenaDecisions = pgTable(
  "arena_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => arenaRuns.id, { onDelete: "cascade" }),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => arenaAgents.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    action: text("action", { enum: ["buy", "sell", "hold"] }).notNull(),
    /** Share of cash spent (buy) or of BTC sold (sell), 0 to 1. */
    fraction: doublePrecision("fraction").notNull(),
    price: doublePrecision("price").notNull(),
    cash: doublePrecision("cash").notNull(),
    btc: doublePrecision("btc").notNull(),
    equity: doublePrecision("equity").notNull(),
    reason: text("reason"),
    latencyMs: integer("latency_ms"),
    /** Set when the agent failed to answer: the decision falls back to hold. */
    error: text("error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("arena_decisions_run_id_seq_idx").on(table.runId, table.seq),
    uniqueIndex("arena_decisions_agent_id_seq_key").on(
      table.agentId,
      table.seq
    ),
  ]
)
