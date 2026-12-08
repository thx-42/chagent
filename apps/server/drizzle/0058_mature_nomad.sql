CREATE TABLE `vm_account` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`api_key_ref` text NOT NULL,
	`region` text,
	`size` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `machine` ADD `vm_account_id` text REFERENCES vm_account(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `machine` ADD `external_id` text;