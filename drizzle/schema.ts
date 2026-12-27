import {
  boolean,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";
import type { GameState } from "../shared/quiz/types";

/** Tabla de usuarios que respalda el flujo de autenticación de la plantilla. */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  teamRole: varchar("teamRole", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/** Categorías del juego (25 base + las creadas por el administrador). */
export const categories = mysqlTable("categories", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 128 }).notNull(),
  color: varchar("color", { length: 16 }).notNull().default("#C8102E"),
  active: boolean("active").notNull().default(true),
  sortOrder: int("sortOrder").notNull().default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Category = typeof categories.$inferSelect;

/** Banco de preguntas. */
export const questions = mysqlTable(
  "questions",
  {
    id: int("id").autoincrement().primaryKey(),
    uid: varchar("uid", { length: 40 }).notNull().unique(),
    categoryId: int("categoryId").notNull(),
    difficulty: mysqlEnum("difficulty", ["facil", "media", "dificil", "muy_dificil", "experto"]).notNull(),
    type: mysqlEnum("type", ["multiple", "verdadero_falso", "abierta", "visual"]).notNull(),
    prompt: text("prompt").notNull(),
    correctAnswer: text("correctAnswer").notNull(),
    options: json("options").$type<string[]>(),
    explanation: text("explanation"),
    source: varchar("source", { length: 512 }),
    imageUrl: varchar("imageUrl", { length: 1024 }),
    /** Contexto del contenido: Bolivia o internacional. */
    context: mysqlEnum("context", ["bolivia", "internacional"]),
    /** Estado de verificación editorial. */
    reviewStatus: mysqlEnum("reviewStatus", ["pendiente", "verificada", "observada"]).notNull().default("pendiente"),
    reviewNotes: varchar("reviewNotes", { length: 512 }),
    multiplier: int("multiplier").notNull().default(1),
    isDemo: boolean("isDemo").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  t => [index("questions_category_idx").on(t.categoryId)],
);

export type Question = typeof questions.$inferSelect;
export type InsertQuestion = typeof questions.$inferInsert;

/** Partidas: el estado completo se guarda como JSON para no perder progreso. */
export const games = mysqlTable("games", {
  id: varchar("id", { length: 24 }).primaryKey(),
  code: varchar("code", { length: 8 }).notNull(),
  title: varchar("title", { length: 128 }).notNull(),
  mode: mysqlEnum("mode", ["individual", "equipos"]).notNull(),
  status: mysqlEnum("status", ["lobby", "playing", "finished"]).notNull().default("lobby"),
  rounds: int("rounds").notNull(),
  state: json("state").$type<GameState>().notNull(),
  winnerNames: varchar("winnerNames", { length: 512 }),
  finishedAt: timestamp("finishedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type GameRow = typeof games.$inferSelect;

/** Historial: una fila por pregunta jugada. */
export const gameLog = mysqlTable(
  "game_log",
  {
    id: int("id").autoincrement().primaryKey(),
    gameId: varchar("gameId", { length: 24 }).notNull(),
    round: int("round").notNull(),
    kind: mysqlEnum("kind", ["normal", "desempate"]).notNull().default("normal"),
    playerId: varchar("playerId", { length: 32 }).notNull(),
    playerName: varchar("playerName", { length: 64 }).notNull(),
    categoryId: int("categoryId"),
    categoryName: varchar("categoryName", { length: 128 }),
    questionId: int("questionId"),
    questionUid: varchar("questionUid", { length: 40 }),
    difficulty: varchar("difficulty", { length: 16 }),
    questionText: text("questionText"),
    correct: boolean("correct").notNull(),
    stolen: boolean("stolen").notNull().default(false),
    points: int("points").notNull().default(0),
    wildcards: json("wildcards").$type<string[]>(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  t => [index("game_log_game_idx").on(t.gameId)],
);

export type GameLogRow = typeof gameLog.$inferSelect;

/** Configuración de la aplicación (PIN administrativo, valores por defecto). */
export const appSettings = mysqlTable("app_settings", {
  key: varchar("key", { length: 64 }).primaryKey(),
  value: json("value").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
