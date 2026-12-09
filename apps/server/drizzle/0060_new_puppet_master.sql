ALTER TABLE `channel` ADD `principal_group_id` text REFERENCES agent_group(id) ON DELETE set null;
