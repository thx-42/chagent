CREATE TABLE `machine` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`state` text NOT NULL,
	`description` text,
	`usage` text,
	`reserved_memory_bytes` integer DEFAULT 2147483648 NOT NULL,
	`updated_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
