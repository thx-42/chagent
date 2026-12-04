PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_provider` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`preset` text NOT NULL,
	`name` text NOT NULL,
	`base_url` text NOT NULL,
	`api_key_ref` text,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_provider`("id", "workspace_id", "preset", "name", "base_url", "api_key_ref") SELECT "id", "workspace_id", "preset", "name", "base_url", "api_key_ref" FROM `provider`;--> statement-breakpoint
DROP TABLE `provider`;--> statement-breakpoint
ALTER TABLE `__new_provider` RENAME TO `provider`;--> statement-breakpoint
PRAGMA foreign_keys=ON;