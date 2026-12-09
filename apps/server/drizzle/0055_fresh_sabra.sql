ALTER TABLE `channel` ADD `project_id` text REFERENCES project(id) ON DELETE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX `channel_project_unique` ON `channel` (`project_id`);