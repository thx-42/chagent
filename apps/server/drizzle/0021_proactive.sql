CREATE TABLE `schedule` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`kind` text NOT NULL,
	`ref_id` text NOT NULL,
	`node_id` text,
	`cron` text,
	`timezone` text NOT NULL,
	`payload_json` text,
	`next_at` integer NOT NULL,
	`last_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `schedule_due` ON `schedule` (`next_at`);--> statement-breakpoint
CREATE INDEX `schedule_ref` ON `schedule` (`kind`,`ref_id`);--> statement-breakpoint
CREATE TABLE `sensor` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`config_json` text NOT NULL,
	`state_json` text,
	`error` text,
	`checked_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
