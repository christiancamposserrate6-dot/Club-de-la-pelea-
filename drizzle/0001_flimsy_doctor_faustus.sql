CREATE TABLE `app_settings` (
	`key` varchar(64) NOT NULL,
	`value` json NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `app_settings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(64) NOT NULL,
	`name` varchar(128) NOT NULL,
	`color` varchar(16) NOT NULL DEFAULT '#C8102E',
	`active` boolean NOT NULL DEFAULT true,
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `categories_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `game_log` (
	`id` int AUTO_INCREMENT NOT NULL,
	`gameId` varchar(24) NOT NULL,
	`round` int NOT NULL,
	`kind` enum('normal','desempate') NOT NULL DEFAULT 'normal',
	`playerId` varchar(32) NOT NULL,
	`playerName` varchar(64) NOT NULL,
	`categoryId` int,
	`categoryName` varchar(128),
	`questionId` int,
	`questionUid` varchar(40),
	`difficulty` varchar(16),
	`questionText` text,
	`correct` boolean NOT NULL,
	`stolen` boolean NOT NULL DEFAULT false,
	`points` int NOT NULL DEFAULT 0,
	`wildcards` json,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `game_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `games` (
	`id` varchar(24) NOT NULL,
	`code` varchar(8) NOT NULL,
	`title` varchar(128) NOT NULL,
	`mode` enum('individual','equipos') NOT NULL,
	`status` enum('lobby','playing','finished') NOT NULL DEFAULT 'lobby',
	`rounds` int NOT NULL,
	`state` json NOT NULL,
	`winnerNames` varchar(512),
	`finishedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `games_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `questions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`uid` varchar(40) NOT NULL,
	`categoryId` int NOT NULL,
	`difficulty` enum('facil','media','dificil','experto') NOT NULL,
	`type` enum('multiple','verdadero_falso','abierta','visual') NOT NULL,
	`prompt` text NOT NULL,
	`correctAnswer` text NOT NULL,
	`options` json,
	`explanation` text,
	`source` varchar(512),
	`imageUrl` varchar(1024),
	`multiplier` int NOT NULL DEFAULT 1,
	`isDemo` boolean NOT NULL DEFAULT false,
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `questions_id` PRIMARY KEY(`id`),
	CONSTRAINT `questions_uid_unique` UNIQUE(`uid`)
);
--> statement-breakpoint
CREATE INDEX `game_log_game_idx` ON `game_log` (`gameId`);--> statement-breakpoint
CREATE INDEX `questions_category_idx` ON `questions` (`categoryId`);