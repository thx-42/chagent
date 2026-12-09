ALTER TABLE `workspace` ADD `code_enabled` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `workspace` SET `code_enabled` = 1 WHERE `id` IN (SELECT `workspace_id` FROM `project`);