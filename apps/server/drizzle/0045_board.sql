CREATE TABLE `board` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`position` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `board_workspace` ON `board` (`workspace_id`,`position`);--> statement-breakpoint
CREATE TABLE `board_card` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`column_id` text NOT NULL,
	`title` text NOT NULL,
	`description_md` text NOT NULL,
	`position` text NOT NULL,
	`archived_at` integer,
	`created_by_member_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`column_id`) REFERENCES `board_column`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `board_card_column` ON `board_card` (`column_id`,`position`);--> statement-breakpoint
CREATE TABLE `board_column` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`board_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`position` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`board_id`) REFERENCES `board`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `board_column_board` ON `board_column` (`board_id`,`position`);--> statement-breakpoint
CREATE TABLE `card_activity` (
	`id` text PRIMARY KEY NOT NULL,
	`card_id` text NOT NULL,
	`member_id` text NOT NULL,
	`kind` text NOT NULL,
	`body_md` text,
	`data_json` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`card_id`) REFERENCES `board_card`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `card_activity_card` ON `card_activity` (`card_id`,`id`);--> statement-breakpoint
CREATE TABLE `card_assignee` (
	`id` text PRIMARY KEY NOT NULL,
	`card_id` text NOT NULL,
	`member_id` text,
	`group_id` text,
	FOREIGN KEY (`card_id`) REFERENCES `board_card`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`) REFERENCES `agent_group`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "card_assignee_one_target" CHECK(("card_assignee"."member_id" IS NULL) <> ("card_assignee"."group_id" IS NULL))
);
--> statement-breakpoint
CREATE INDEX `card_assignee_card` ON `card_assignee` (`card_id`);