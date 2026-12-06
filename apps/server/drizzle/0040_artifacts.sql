CREATE TABLE `artifact` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`slug` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`visibility` text NOT NULL,
	`author_member_id` text,
	`thread_id` text,
	`owner_user_id` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_member_id`) REFERENCES `member`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`thread_id`) REFERENCES `thread`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`owner_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "artifact_kind_valid" CHECK("artifact"."kind" IN ('app', 'design')),
	CONSTRAINT "artifact_visibility_valid" CHECK("artifact"."visibility" IN ('private', 'workspace', 'public'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `artifact_slug_unique` ON `artifact` (`slug`);--> statement-breakpoint
CREATE INDEX `artifact_workspace_index` ON `artifact` (`workspace_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `artifact_blob` (
	`hash` text PRIMARY KEY NOT NULL,
	`content` text NOT NULL,
	`size` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `artifact_comment` (
	`id` text PRIMARY KEY NOT NULL,
	`artifact_id` text NOT NULL,
	`version` integer NOT NULL,
	`board` text NOT NULL,
	`x` integer NOT NULL,
	`y` integer NOT NULL,
	`text` text NOT NULL,
	`author_user_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`artifact_id`) REFERENCES `artifact`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `artifact_comment_index` ON `artifact_comment` (`artifact_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `artifact_datum` (
	`artifact_id` text NOT NULL,
	`owner` text NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`artifact_id`, `owner`, `key`),
	FOREIGN KEY (`artifact_id`) REFERENCES `artifact`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `artifact_file` (
	`artifact_id` text NOT NULL,
	`version` integer NOT NULL,
	`path` text NOT NULL,
	`hash` text NOT NULL,
	PRIMARY KEY(`artifact_id`, `version`, `path`),
	FOREIGN KEY (`artifact_id`) REFERENCES `artifact`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`hash`) REFERENCES `artifact_blob`(`hash`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `artifact_version` (
	`artifact_id` text NOT NULL,
	`number` integer NOT NULL,
	`author_member_id` text,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`artifact_id`, `number`),
	FOREIGN KEY (`artifact_id`) REFERENCES `artifact`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_member_id`) REFERENCES `member`(`id`) ON UPDATE no action ON DELETE set null
);
