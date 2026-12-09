CREATE TABLE `safe` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`kind` text NOT NULL,
	`owner_user_id` text,
	`name` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`owner_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `safe_workspace_idx` ON `safe` (`workspace_id`);--> statement-breakpoint
CREATE TABLE `safe_item` (
	`id` text PRIMARY KEY NOT NULL,
	`safe_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`subtitle` text NOT NULL,
	`sites_json` text NOT NULL,
	`all_agents` integer NOT NULL,
	`agent_ids_json` text NOT NULL,
	`created_by_agent_id` text,
	`ciphertext` blob NOT NULL,
	`iv` blob NOT NULL,
	`tag` blob NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`safe_id`) REFERENCES `safe`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `safe_item_workspace_name_unique` ON `safe_item` (`workspace_id`,`name`);--> statement-breakpoint
CREATE INDEX `safe_item_safe_idx` ON `safe_item` (`safe_id`);--> statement-breakpoint
CREATE TABLE `safe_member` (
	`safe_id` text NOT NULL,
	`member_id` text NOT NULL,
	`role` text NOT NULL,
	PRIMARY KEY(`safe_id`, `member_id`),
	FOREIGN KEY (`safe_id`) REFERENCES `safe`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `safe_use` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`agent_member_id` text NOT NULL,
	`run_id` text NOT NULL,
	`thread_id` text NOT NULL,
	`verdict` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `safe_item`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `safe_use_item_idx` ON `safe_use` (`item_id`,`created_at`);