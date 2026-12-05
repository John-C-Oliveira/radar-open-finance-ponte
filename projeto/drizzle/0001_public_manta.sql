CREATE TABLE `market_snapshots` (
	`id` int AUTO_INCREMENT NOT NULL,
	`vertical` enum('conta','investimentos') NOT NULL,
	`payload` text NOT NULL,
	`source` enum('fallback','public-directory') NOT NULL,
	`participantsCount` int,
	`fetchedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `market_snapshots_id` PRIMARY KEY(`id`)
);
