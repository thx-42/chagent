ALTER TABLE `agent` ADD `owner_user_id` text REFERENCES user(id);--> statement-breakpoint
ALTER TABLE `memory` ADD `travels` integer DEFAULT false NOT NULL;