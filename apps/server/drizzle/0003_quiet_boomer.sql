CREATE TABLE `tool_call` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`thread_id` text NOT NULL,
	`call_id` text NOT NULL,
	`tool_name` text NOT NULL,
	`input_json` text NOT NULL,
	`summary` text NOT NULL,
	`verdict` text NOT NULL,
	`status` text NOT NULL,
	`decided_by` text,
	`result_text` text,
	`display_text` text,
	`exit_code` integer,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	FOREIGN KEY (`run_id`) REFERENCES `run`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tool_call_thread_index` ON `tool_call` (`thread_id`,`id`);--> statement-breakpoint
CREATE INDEX `tool_call_run_index` ON `tool_call` (`run_id`);--> statement-breakpoint
ALTER TABLE `run` ADD `steps_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `run` ADD `posted_chars` integer DEFAULT 0 NOT NULL;