CREATE TABLE `openfinance_endpoint_catalog` (
	`id` int AUTO_INCREMENT NOT NULL,
	`organisationId` varchar(128) NOT NULL,
	`institutionCode` varchar(96) NOT NULL,
	`organisationName` text NOT NULL,
	`registrationNumber` varchar(32),
	`phase` varchar(32),
	`family` varchar(160) NOT NULL,
	`category` varchar(96) NOT NULL,
	`modality` varchar(64),
	`version` varchar(32),
	`endpoint` varchar(1024) NOT NULL,
	`directoryStatus` varchar(32),
	`selectionStatus` varchar(32) NOT NULL,
	`selectionReason` text NOT NULL,
	`discoveredAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `openfinance_endpoint_catalog_id` PRIMARY KEY(`id`),
	CONSTRAINT `openfinance_endpoint_catalog_unique` UNIQUE(`organisationId`,`family`,`version`,`endpoint`)
);
