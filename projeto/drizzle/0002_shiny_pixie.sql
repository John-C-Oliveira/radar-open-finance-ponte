CREATE TABLE `openfinance_endpoint_inventory` (
	`id` int AUTO_INCREMENT NOT NULL,
	`institutionCode` varchar(64) NOT NULL,
	`organisationName` text NOT NULL,
	`registrationNumber` varchar(32),
	`organisationId` varchar(128),
	`phase` enum('fase1','fase4a') NOT NULL,
	`family` varchar(160) NOT NULL,
	`version` varchar(32),
	`status` varchar(32),
	`endpoint` varchar(1024) NOT NULL,
	`checkedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `openfinance_endpoint_inventory_id` PRIMARY KEY(`id`),
	CONSTRAINT `openfinance_endpoint_unique` UNIQUE(`institutionCode`,`phase`,`family`,`endpoint`)
);
--> statement-breakpoint
CREATE TABLE `openfinance_payloads` (
	`id` int AUTO_INCREMENT NOT NULL,
	`institutionCode` varchar(64) NOT NULL,
	`institutionName` text NOT NULL,
	`phase` enum('fase1','fase4a') NOT NULL,
	`family` varchar(160) NOT NULL,
	`endpoint` varchar(1024) NOT NULL,
	`httpStatus` int,
	`payload` text,
	`error` text,
	`fetchedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `openfinance_payloads_id` PRIMARY KEY(`id`),
	CONSTRAINT `openfinance_payload_unique` UNIQUE(`institutionCode`,`phase`,`family`,`endpoint`)
);
--> statement-breakpoint
ALTER TABLE `market_snapshots` ADD `endpointsDiscovered` int;
--> statement-breakpoint
ALTER TABLE `market_snapshots` ADD `endpointsSucceeded` int;
--> statement-breakpoint
ALTER TABLE `market_snapshots` ADD `endpointsFailed` int;
