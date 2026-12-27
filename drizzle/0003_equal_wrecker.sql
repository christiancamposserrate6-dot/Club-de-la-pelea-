ALTER TABLE `questions` ADD `context` enum('bolivia','internacional');--> statement-breakpoint
ALTER TABLE `questions` ADD `reviewStatus` enum('pendiente','verificada','observada') DEFAULT 'pendiente' NOT NULL;--> statement-breakpoint
ALTER TABLE `questions` ADD `reviewNotes` varchar(512);