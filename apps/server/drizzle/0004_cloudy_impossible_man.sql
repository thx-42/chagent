CREATE TABLE `computer` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_member_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`last_used_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`agent_member_id`) REFERENCES `member`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `computer_agent_member_id_unique` ON `computer` (`agent_member_id`);