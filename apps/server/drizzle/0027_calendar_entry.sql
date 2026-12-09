CREATE TABLE `calendar_entry` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`sensor_id` text NOT NULL,
	`uid` text NOT NULL,
	`title` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`description` text NOT NULL,
	`fired_at` integer,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sensor_id`) REFERENCES `sensor`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_entry_sensor_uid_start_unique` ON `calendar_entry` (`sensor_id`,`uid`,`starts_at`);--> statement-breakpoint
CREATE INDEX `calendar_entry_starts_index` ON `calendar_entry` (`starts_at`);--> statement-breakpoint
CREATE TABLE `calendar_fire` (
	`entry_id` text NOT NULL,
	`workflow_id` text NOT NULL,
	`node_id` text NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `calendar_entry`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_fire_entry_workflow_node_unique` ON `calendar_fire` (`entry_id`,`workflow_id`,`node_id`);