CREATE TABLE `cli_session` (
	`thread_id` text NOT NULL,
	`agent_member_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`session_id` text NOT NULL,
	`tools_key` text NOT NULL,
	`seen_message_id` text,
	PRIMARY KEY(`thread_id`, `agent_member_id`),
	FOREIGN KEY (`thread_id`) REFERENCES `thread`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`provider_id`) REFERENCES `provider`(`id`) ON UPDATE no action ON DELETE cascade
);
