CREATE TABLE `vm_run` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`machine_id` text,
	`machine_name` text NOT NULL,
	`hourly_price` real,
	`currency` text,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`machine_id`) REFERENCES `machine`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
ALTER TABLE `workspace_limit` ADD `vm_hours` integer;--> statement-breakpoint
ALTER TABLE `machine` ADD `size` text;--> statement-breakpoint
ALTER TABLE `machine` ADD `region` text;--> statement-breakpoint
ALTER TABLE `machine` ADD `hourly_price` real;--> statement-breakpoint
ALTER TABLE `machine` ADD `currency` text;--> statement-breakpoint
ALTER TABLE `machine` ADD `image_id` text;--> statement-breakpoint
ALTER TABLE `vm_account` ADD `sleep_after_hours` integer DEFAULT 24 NOT NULL;