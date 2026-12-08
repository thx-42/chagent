CREATE TABLE `workspace_limit` (
	`workspace_id` text PRIMARY KEY NOT NULL,
	`memory_bytes` integer,
	`cpus` integer,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `provider` ADD `monthly_token_cap` integer;--> statement-breakpoint
ALTER TABLE `provider` ADD `input_price_per_million` real;--> statement-breakpoint
ALTER TABLE `provider` ADD `output_price_per_million` real;