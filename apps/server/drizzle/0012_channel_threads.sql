PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_event` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` text NOT NULL,
	`run_id` text,
	`type` text NOT NULL,
	`payload_json` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "event_type_valid" CHECK("__new_event"."type" IN ('run.started', 'run.text', 'run.waiting', 'tool.updated', 'computer.updated', 'run.finished', 'run.failed', 'message.created', 'message.deleted', 'thread.created'))
);
--> statement-breakpoint
INSERT INTO `__new_event`("seq", "workspace_id", "run_id", "type", "payload_json", "created_at") SELECT "seq", "workspace_id", "run_id", "type", "payload_json", "created_at" FROM `event`;--> statement-breakpoint
DROP TABLE `event`;--> statement-breakpoint
ALTER TABLE `__new_event` RENAME TO `event`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `event_workspace_seq_index` ON `event` (`workspace_id`,`seq`);--> statement-breakpoint
ALTER TABLE `channel` ADD `description` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `thread` ADD `is_main` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `thread` ADD `parent_thread_id` text;--> statement-breakpoint
ALTER TABLE `thread` ADD `parent_message_id` text;--> statement-breakpoint
ALTER TABLE `thread` ADD `forked` integer DEFAULT false NOT NULL;--> statement-breakpoint
-- The oldest conversation of each channel becomes the channel's own (D-056).
UPDATE `thread` SET `is_main` = 1 WHERE `id` = (SELECT `t`.`id` FROM `thread` AS `t` WHERE `t`.`channel_id` = `thread`.`channel_id` ORDER BY `t`.`created_at`, `t`.`id` LIMIT 1);
