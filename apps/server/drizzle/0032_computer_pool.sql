-- Computers belong to the workspace; agents take turns on them (tranche 8).
-- The old rows keep their id: the spawner's containers and files stay theirs.
CREATE TABLE `__new_computer` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text,
	`last_used_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_computer`(`id`, `workspace_id`, `name`, `last_used_at`, `created_at`)
SELECT `id`, `workspace_id`, NULL, `last_used_at`, `created_at` FROM `computer`
WHERE `workspace_id` IN (SELECT `id` FROM `workspace`);
--> statement-breakpoint
DROP TABLE `computer`;
--> statement-breakpoint
ALTER TABLE `__new_computer` RENAME TO `computer`;
