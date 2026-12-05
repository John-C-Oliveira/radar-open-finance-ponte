CREATE TABLE `openfinance_endpoint_attempts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`endpointCatalogId` int NOT NULL,
	`worker` int NOT NULL,
	`institutionCode` varchar(96) NOT NULL,
	`organisationName` text NOT NULL,
	`phase` varchar(32),
	`family` varchar(160) NOT NULL,
	`endpoint` varchar(1024) NOT NULL,
	`status` varchar(32) NOT NULL,
	`httpStatus` int,
	`error` text,
	`payloadAccepted` int NOT NULL DEFAULT 0,
	`attemptedAt` timestamp NOT NULL DEFAULT (now()),
	`completedAt` timestamp,
	CONSTRAINT `openfinance_endpoint_attempts_id` PRIMARY KEY(`id`)
);
