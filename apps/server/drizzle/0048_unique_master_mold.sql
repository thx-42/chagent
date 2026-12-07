CREATE TABLE `project` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`machine_id` text NOT NULL,
	`name` text NOT NULL,
	`source` text NOT NULL,
	`size` text NOT NULL,
	`cpus` integer NOT NULL,
	`memory_bytes` integer NOT NULL,
	`disk_bytes` integer NOT NULL,
	`idle_minutes` integer,
	`local_network` integer DEFAULT false NOT NULL,
	`variables` text NOT NULL,
	`state` text DEFAULT 'stopped' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`machine_id`) REFERENCES `machine`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_workspace_name_unique` ON `project` (`workspace_id`,`name`);