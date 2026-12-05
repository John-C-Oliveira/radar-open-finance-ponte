CREATE TABLE `openfinance_participants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`organisationId` varchar(128) NOT NULL,
	`organisationName` text NOT NULL,
	`registrationNumber` varchar(32),
	`status` varchar(32) NOT NULL,
	`families` mediumtext NOT NULL,
	`authorisationServers` mediumtext NOT NULL,
	`discoveredAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `openfinance_participants_id` PRIMARY KEY(`id`),
	CONSTRAINT `openfinance_participant_org_unique` UNIQUE(`organisationId`)
);
