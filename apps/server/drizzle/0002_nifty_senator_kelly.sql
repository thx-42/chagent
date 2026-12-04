PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_event` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` text NOT NULL,
	`run_id` text,
	`type` text NOT NULL,
	`payload_json` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "event_type_valid" CHECK("__new_event"."type" IN ('run.started', 'run.text', 'run.waiting', 'tool.updated', 'computer.updated', 'run.finished', 'run.failed', 'message.created', 'thread.created'))
);
--> statement-breakpoint
INSERT INTO `__new_event`("seq", "workspace_id", "run_id", "type", "payload_json", "created_at") SELECT "seq", "workspace_id", "run_id", "type", "payload_json", "created_at" FROM `event`;--> statement-breakpoint
DROP TABLE `event`;--> statement-breakpoint
ALTER TABLE `__new_event` RENAME TO `event`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `event_workspace_seq_index` ON `event` (`workspace_id`,`seq`);--> statement-breakpoint
CREATE TABLE `__new_run` (
	`id` text PRIMARY KEY NOT NULL,
	`thread_id` text NOT NULL,
	`agent_member_id` text NOT NULL,
	`status` text NOT NULL,
	`provider_id` text NOT NULL,
	`model` text NOT NULL,
	`usage_json` text,
	`error` text,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	FOREIGN KEY (`thread_id`) REFERENCES `thread`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "run_status_valid" CHECK("__new_run"."status" IN ('running', 'waiting', 'done', 'error', 'cancelled', 'interrupted'))
);
--> statement-breakpoint
INSERT INTO `__new_run`("id", "thread_id", "agent_member_id", "status", "provider_id", "model", "usage_json", "error", "started_at", "ended_at") SELECT "id", "thread_id", "agent_member_id", "status", "provider_id", "model", "usage_json", "error", "started_at", "ended_at" FROM `run`;--> statement-breakpoint
DROP TABLE `run`;--> statement-breakpoint
ALTER TABLE `__new_run` RENAME TO `run`;