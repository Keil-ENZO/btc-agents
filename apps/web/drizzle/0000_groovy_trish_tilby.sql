CREATE TABLE "arena_agents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"model" text,
	"profile" text,
	"cash" double precision NOT NULL,
	"btc" double precision DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "arena_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"action" text NOT NULL,
	"fraction" double precision NOT NULL,
	"price" double precision NOT NULL,
	"cash" double precision NOT NULL,
	"btc" double precision NOT NULL,
	"equity" double precision NOT NULL,
	"reason" text,
	"latency_ms" integer,
	"error" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "arena_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"mode" text NOT NULL,
	"symbol" text DEFAULT 'BTCUSDT' NOT NULL,
	"interval" text DEFAULT '1m' NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"starting_cash" double precision NOT NULL,
	"fee_rate" double precision NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "arena_ticks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"at" timestamp NOT NULL,
	"price" double precision NOT NULL
);
--> statement-breakpoint
ALTER TABLE "arena_agents" ADD CONSTRAINT "arena_agents_run_id_arena_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."arena_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arena_decisions" ADD CONSTRAINT "arena_decisions_run_id_arena_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."arena_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arena_decisions" ADD CONSTRAINT "arena_decisions_agent_id_arena_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."arena_agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arena_ticks" ADD CONSTRAINT "arena_ticks_run_id_arena_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."arena_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "arena_agents_run_id_idx" ON "arena_agents" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "arena_decisions_run_id_seq_idx" ON "arena_decisions" USING btree ("run_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "arena_decisions_agent_id_seq_key" ON "arena_decisions" USING btree ("agent_id","seq");--> statement-breakpoint
CREATE INDEX "arena_runs_created_at_idx" ON "arena_runs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "arena_ticks_run_id_seq_key" ON "arena_ticks" USING btree ("run_id","seq");