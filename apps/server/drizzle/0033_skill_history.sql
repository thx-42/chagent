CREATE TABLE `skill_revision` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`action` text NOT NULL,
	`author_member_id` text,
	`description` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_member_id`) REFERENCES `member`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "skill_revision_action_valid" CHECK("skill_revision"."action" IN ('create', 'update', 'delete', 'restore'))
);
--> statement-breakpoint
CREATE INDEX `skill_revision_workspace_name_index` ON `skill_revision` (`workspace_id`,`name`,`created_at`);--> statement-breakpoint
CREATE TABLE `skill_use` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`agent_member_id` text NOT NULL,
	`thread_id` text,
	`used_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`agent_member_id`) REFERENCES `member`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `skill_use_workspace_name_index` ON `skill_use` (`workspace_id`,`name`);