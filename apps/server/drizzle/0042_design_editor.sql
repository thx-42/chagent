PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_artifact_comment` (
	`id` text PRIMARY KEY NOT NULL,
	`artifact_id` text NOT NULL,
	`version` integer NOT NULL,
	`board` text NOT NULL,
	`x` integer,
	`y` integer,
	`element` integer,
	`group_name` text,
	`scope` text,
	`text` text NOT NULL,
	`author_user_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`artifact_id`) REFERENCES `artifact`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_artifact_comment`("id", "artifact_id", "version", "board", "x", "y", "element", "group_name", "scope", "text", "author_user_id", "created_at") SELECT "id", "artifact_id", "version", "board", "x", "y", NULL, NULL, NULL, "text", "author_user_id", "created_at" FROM `artifact_comment`;--> statement-breakpoint
DROP TABLE `artifact_comment`;--> statement-breakpoint
ALTER TABLE `__new_artifact_comment` RENAME TO `artifact_comment`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `artifact_comment_index` ON `artifact_comment` (`artifact_id`,`created_at`);