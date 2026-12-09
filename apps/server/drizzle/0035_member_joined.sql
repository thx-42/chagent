ALTER TABLE `member` ADD `joined_at` integer;--> statement-breakpoint
UPDATE `member` SET `joined_at` = (SELECT `created_at` FROM `user` WHERE `user`.`id` = `member`.`user_id`) WHERE `user_id` IS NOT NULL;--> statement-breakpoint
UPDATE `member` SET `joined_at` = COALESCE((SELECT MIN(`created_at`) FROM `message` WHERE `message`.`author_member_id` = `member`.`id`), (SELECT `created_at` FROM `workspace` WHERE `workspace`.`id` = `member`.`workspace_id`)) WHERE `joined_at` IS NULL;
