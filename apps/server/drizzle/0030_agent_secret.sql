CREATE TABLE `agent_secret` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`sites_json` text NOT NULL,
	`vault_name` text NOT NULL,
	`created_by_member_id` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agent_secret_workspace_name_unique` ON `agent_secret` (`workspace_id`,`name`);