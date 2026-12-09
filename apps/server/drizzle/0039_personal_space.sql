ALTER TABLE `workspace` ADD `owner_user_id` text REFERENCES user(id);--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_owner_user_id_unique` ON `workspace` (`owner_user_id`);