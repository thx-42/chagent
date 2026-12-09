ALTER TABLE `agent` ADD `banner_path` text;--> statement-breakpoint
ALTER TABLE `message` ADD `reply_to_id` text;--> statement-breakpoint
ALTER TABLE `message` ADD `during_run_id` text;--> statement-breakpoint
ALTER TABLE `message` ADD `delivery` text;--> statement-breakpoint
ALTER TABLE `message` ADD `delivered_at` integer;--> statement-breakpoint
ALTER TABLE `user` ADD `banner_path` text;