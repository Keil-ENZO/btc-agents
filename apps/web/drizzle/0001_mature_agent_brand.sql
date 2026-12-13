ALTER TABLE "arena_runs" ADD COLUMN "ticks" integer;--> statement-breakpoint
ALTER TABLE "arena_runs" ADD COLUMN "replay_end" timestamp;--> statement-breakpoint
ALTER TABLE "arena_runs" ADD COLUMN "heartbeat_at" timestamp;