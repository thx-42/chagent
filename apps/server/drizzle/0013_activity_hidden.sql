PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_event` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` text NOT NULL,
	`run_id` text,
	`type` text NOT NULL,
	`payload_json` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "event_type_valid" CHECK("__new_event"."type" IN ('run.started', 'run.text', 'run.waiting', 'run.activity', 'tool.updated', 'computer.updated', 'run.finished', 'run.failed', 'message.created', 'message.deleted', 'thread.created'))
);
--> statement-breakpoint
INSERT INTO `__new_event`("seq", "workspace_id", "run_id", "type", "payload_json", "created_at") SELECT "seq", "workspace_id", "run_id", "type", "payload_json", "created_at" FROM `event`;--> statement-breakpoint
DROP TABLE `event`;--> statement-breakpoint
ALTER TABLE `__new_event` RENAME TO `event`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `event_workspace_seq_index` ON `event` (`workspace_id`,`seq`);--> statement-breakpoint
ALTER TABLE `message` ADD `hidden` integer DEFAULT false NOT NULL;