CREATE TABLE `presence_choice` (
	`user_id` text PRIMARY KEY NOT NULL,
	`choice` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
