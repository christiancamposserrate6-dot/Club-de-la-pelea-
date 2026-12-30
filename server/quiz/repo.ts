// Acceso a datos del banco de preguntas, categorías y partidas.
import { and, asc, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import {
  appSettings,
  categories,
  gameLog,
  games,
  questions,
  type Category,
  type GameRow,
  type InsertQuestion,
  type Question,
} from "../../drizzle/schema";
import { BASE_CATEGORIES } from "../../shared/quiz/categories";
import { chooseAutomaticCategoryIds } from "../../shared/quiz/categorySelection";
import { nanoid } from "nanoid";
import type { BoardCell, GameBoard, GameState, QuestionSnapshot, GameSummary } from "../../shared/quiz/types";
import { BOARD_ROWS } from "../../shared/quiz/types";
import { DEMO_QUESTIONS } from "./demoQuestions";
import { getDb } from "../db";

async function db() {
  const d = await getDb();
  if (!d) throw new Error("Base de datos no disponible");
  return d;
}

// ---------------------------------------------------------------------------
// Semilla idempotente
// ---------------------------------------------------------------------------
let seedPromise: Promise<void> | null = null;

export function ensureSeeded() {
  if (!seedPromise) {
    seedPromise = doSeed().catch(err => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function doSeed() {
  const d = await db();
  // Categorías base: se insertan solo las que faltan (no pisa cambios del admin).
  const existing = await d.select({ slug: categories.slug }).from(categories);
  const have = new Set(existing.map(c => c.slug));
  const missing = BASE_CATEGORIES.map((c, i) => ({ ...c, sortOrder: i + 1 })).filter(c => !have.has(c.slug));
  if (missing.length > 0) {
    await d.insert(categories).values(missing).onDuplicateKeyUpdate({ set: { slug: sql`slug` } });
  }
  // Preguntas DEMO (marcadas isDemo): se insertan solo las que faltan por texto, nunca tocan el banco real.
  const cats = await d.select().from(categories);
  const bySlug = new Map(cats.map(c => [c.slug, c.id]));
  const existingPrompts = new Set((await d.select({ p: questions.prompt }).from(questions)).map(r => r.p));
  const rows: InsertQuestion[] = DEMO_QUESTIONS.filter(q => bySlug.has(q.slug) && !existingPrompts.has(q.prompt)).map(q => ({
    uid: `demo-${q.slug}-${nanoid(8)}`,
    categoryId: bySlug.get(q.slug)!,
    difficulty: q.difficulty,
    type: q.type,
    prompt: q.prompt,
    correctAnswer: q.correctAnswer,
    options: q.options ?? null,
    explanation: q.explanation ?? null,
    source: q.source,
    isDemo: true,
    multiplier: 1,
  }));
  if (rows.length) await d.insert(questions).values(rows);
  // Configuración por defecto.
  await d.insert(appSettings).values({ key: "adminPin", value: "2001" }).onDuplicateKeyUpdate({ set: { key: sql`\`key\`` } });
}

// ---------------------------------------------------------------------------
// Configuración de la aplicación
// ---------------------------------------------------------------------------
export async function getSetting<T>(key: string): Promise<T | null> {
  const d = await db();
  const rows = await d.select().from(appSettings).where(eq(appSettings.key, key)).limit(1);
  return rows.length ? (rows[0].value as T) : null;
}

export async function setSetting(key: string, value: unknown) {
  const d = await db();
  await d.insert(appSettings).values({ key, value }).onDuplicateKeyUpdate({ set: { value } });
}

export async function checkAdminPin(pin: string | undefined | null): Promise<boolean> {
  const real = (await getSetting<string>("adminPin")) ?? "2001";
  return typeof pin === "string" && pin === real;
}

// ---------------------------------------------------------------------------
// Categorías
// ---------------------------------------------------------------------------
export async function listCategories(includeInactive = false): Promise<Category[]> {
  const d = await db();
  const q = d.select().from(categories);
  const rows = includeInactive ? await q.orderBy(asc(categories.sortOrder), asc(categories.id)) : await q.where(eq(categories.active, true)).orderBy(asc(categories.sortOrder), asc(categories.id));
  return rows;
}

export async function createCategory(input: { name: string; color: string }) {
  const d = await db();
  const slug = slugify(input.name);
  const [max] = await d.select({ m: sql<number>`coalesce(max(${categories.sortOrder}), 0)` }).from(categories);
  await d.insert(categories).values({ name: input.name.trim(), slug, color: input.color, sortOrder: Number(max.m) + 1 });
  return slug;
}

export async function updateCategory(id: number, input: { name?: string; color?: string; active?: boolean }) {
  const d = await db();
  const patch: Partial<Category> = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.color !== undefined) patch.color = input.color;
  if (input.active !== undefined) patch.active = input.active;
  if (Object.keys(patch).length) await d.update(categories).set(patch).where(eq(categories.id, id));
}

export function slugify(name: string) {
  return (
    name
      .toLocaleLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || `categoria-${nanoid(4)}`
  );
}

// ---------------------------------------------------------------------------
// Preguntas
// ---------------------------------------------------------------------------
export function toSnapshot(q: Question, c: Category | undefined): QuestionSnapshot {
  return {
    id: q.id,
    uid: q.uid,
    categoryId: q.categoryId,
    categoryName: c?.name ?? "Categoría",
    categorySlug: c?.slug ?? "",
    categoryColor: c?.color ?? "#C8102E",
    difficulty: q.difficulty,
    type: q.type,
    prompt: q.prompt,
    correctAnswer: q.correctAnswer,
    options: Array.isArray(q.options) ? q.options : q.type === "verdadero_falso" ? ["Verdadero", "Falso"] : [],
    explanation: q.explanation ?? null,
    source: q.source ?? null,
    imageUrl: q.imageUrl ?? null,
    multiplier: q.multiplier ?? 1,
    isDemo: q.isDemo,
  };
}

async function catsById() {
  const d = await db();
  const cats = await d.select().from(categories);
  return new Map(cats.map(c => [c.id, c]));
}

/** IDs de categorías activas con al menos una pregunta sin usar (y válida). */
export async function availableCategoryIds(usedIds: number[], includeDemo: boolean): Promise<number[]> {
  const d = await db();
  const conds = [eq(questions.active, true), eq(categories.active, true)];
  if (!includeDemo) conds.push(eq(questions.isDemo, false));
  if (usedIds.length) conds.push(sql`${questions.id} not in (${sql.join(usedIds.map(id => sql`${id}`), sql`, `)})`);
  const rows = await d
    .selectDistinct({ id: categories.id })
    .from(questions)
    .innerJoin(categories, eq(categories.id, questions.categoryId))
    .where(and(...conds));
  return rows.map(r => r.id);
}

export async function pickQuestion(input: {
  categoryId: number;
  excludeIds: number[];
  includeDemo: boolean;
  difficulty?: Question["difficulty"];
  preferReal?: boolean;
}): Promise<QuestionSnapshot | null> {
  const d = await db();
  const conds = [eq(questions.categoryId, input.categoryId), eq(questions.active, true)];
  if (!input.includeDemo) conds.push(eq(questions.isDemo, false));
  if (input.excludeIds.length) {
    conds.push(sql`${questions.id} not in (${sql.join(input.excludeIds.map(id => sql`${id}`), sql`, `)})`);
  }
  if (input.difficulty) conds.push(eq(questions.difficulty, input.difficulty));
  const pool = await d.select().from(questions).where(and(...conds));
  if (pool.length === 0) return null;
  let candidates = pool;
  if (input.preferReal !== false) {
    const real = pool.filter(q => !q.isDemo);
    if (real.length) candidates = real;
  }
  const q = candidates[Math.floor(Math.random() * candidates.length)];
  const cats = await catsById();
  return toSnapshot(q, cats.get(q.categoryId));
}

export async function getQuestionSnapshot(id: number): Promise<QuestionSnapshot | null> {
  const d = await db();
  const rows = await d.select().from(questions).where(eq(questions.id, id)).limit(1);
  if (!rows.length) return null;
  const cats = await catsById();
  return toSnapshot(rows[0], cats.get(rows[0].categoryId));
}

/** Pregunta aleatoria de cualquier categoría (desempates). */
export async function pickAnyQuestion(input: { excludeIds: number[]; includeDemo: boolean }): Promise<QuestionSnapshot | null> {
  const d = await db();
  const conds = [eq(questions.active, true)];
  if (!input.includeDemo) conds.push(eq(questions.isDemo, false));
  if (input.excludeIds.length) {
    conds.push(sql`${questions.id} not in (${sql.join(input.excludeIds.map(id => sql`${id}`), sql`, `)})`);
  }
  const pool = await d.select().from(questions).where(and(...conds));
  if (!pool.length) return null;
  const real = pool.filter(q => !q.isDemo);
  const from = real.length ? real : pool;
  const q = from[Math.floor(Math.random() * from.length)];
  const cats = await catsById();
  return toSnapshot(q, cats.get(q.categoryId));
}

export async function listQuestions(filter: {
  categoryId?: number;
  difficulty?: Question["difficulty"];
  type?: Question["type"];
  search?: string;
  demo?: "all" | "only" | "real";
  page: number;
  pageSize: number;
}) {
  const d = await db();
  const conds = [];
  if (filter.categoryId) conds.push(eq(questions.categoryId, filter.categoryId));
  if (filter.difficulty) conds.push(eq(questions.difficulty, filter.difficulty));
  if (filter.type) conds.push(eq(questions.type, filter.type));
  if (filter.search) {
    const s = `%${filter.search.trim()}%`;
    conds.push(or(like(questions.prompt, s), like(questions.correctAnswer, s), like(questions.source, s)));
  }
  if (filter.demo === "only") conds.push(eq(questions.isDemo, true));
  if (filter.demo === "real") conds.push(eq(questions.isDemo, false));
  const where = conds.length ? and(...conds) : undefined;
  const [{ total }] = await d.select({ total: sql<number>`count(*)` }).from(questions).where(where);
  const rows = await d
    .select()
    .from(questions)
    .where(where)
    .orderBy(desc(questions.id))
    .limit(filter.pageSize)
    .offset((filter.page - 1) * filter.pageSize);
  const cats = await catsById();
  return {
    total: Number(total),
    rows: rows.map(r => ({ ...r, categoryName: cats.get(r.categoryId)?.name ?? "—", options: Array.isArray(r.options) ? r.options : [] })),
  };
}

export async function insertQuestions(rows: InsertQuestion[]) {
  const d = await db();
  let inserted = 0;
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    const res = await d.insert(questions).values(chunk);
    inserted += chunk.length;
    void res;
  }
  return inserted;
}

export async function updateQuestion(id: number, patch: Partial<InsertQuestion>) {
  const d = await db();
  await d.update(questions).set(patch).where(eq(questions.id, id));
}

export async function deleteQuestion(id: number) {
  const d = await db();
  await d.delete(questions).where(eq(questions.id, id));
}

export function normalizePrompt(text: string) {
  return text
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Grupos de posibles duplicados (mismo enunciado normalizado). */
export async function findDuplicates() {
  const d = await db();
  const rows = await d.select().from(questions);
  const cats = await catsById();
  const groups = new Map<string, Question[]>();
  for (const r of rows) {
    const key = normalizePrompt(r.prompt);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()]
    .filter(g => g.length > 1)
    .map(g => ({
      key: g[0].prompt,
      items: g.map(q => ({
        id: q.id,
        prompt: q.prompt,
        categoryName: cats.get(q.categoryId)?.name ?? "—",
        difficulty: q.difficulty,
        isDemo: q.isDemo,
      })),
    }));
}

export async function bankStats() {
  const d = await db();
  const cats = await d.select().from(categories).orderBy(asc(categories.sortOrder));
  const perCat = await d
    .select({
      categoryId: questions.categoryId,
      total: sql<number>`count(*)`,
      real: sql<number>`sum(case when ${questions.isDemo} then 0 else 1 end)`,
      facil: sql<number>`sum(case when ${questions.difficulty} = 'facil' then 1 else 0 end)`,
      media: sql<number>`sum(case when ${questions.difficulty} = 'media' then 1 else 0 end)`,
      dificil: sql<number>`sum(case when ${questions.difficulty} = 'dificil' then 1 else 0 end)`,
      muy_dificil: sql<number>`sum(case when ${questions.difficulty} = 'muy_dificil' then 1 else 0 end)`,
      experto: sql<number>`sum(case when ${questions.difficulty} = 'experto' then 1 else 0 end)`,
      bolivia: sql<number>`sum(case when ${questions.context} = 'bolivia' then 1 else 0 end)`,
      internacional: sql<number>`sum(case when ${questions.context} = 'internacional' then 1 else 0 end)`,
      pendientes: sql<number>`sum(case when ${questions.reviewStatus} = 'pendiente' then 1 else 0 end)`,
      observadas: sql<number>`sum(case when ${questions.reviewStatus} = 'observada' then 1 else 0 end)`,
    })
    .from(questions)
    .where(eq(questions.active, true))
    .groupBy(questions.categoryId);
  const map = new Map(perCat.map(r => [r.categoryId, r]));
  return cats.map(c => {
    const r = map.get(c.id);
    const n = (k?: number) => Number(k ?? 0);
    return {
      id: c.id,
      name: c.name,
      color: c.color,
      active: c.active,
      total: n(r?.total),
      real: n(r?.real),
      facil: n(r?.facil),
      media: n(r?.media),
      dificil: n(r?.dificil),
      muy_dificil: n(r?.muy_dificil),
      experto: n(r?.experto),
      bolivia: n(r?.bolivia),
      internacional: n(r?.internacional),
      pendientes: n(r?.pendientes),
      observadas: n(r?.observadas),
    };
  });
}

/** Resumen global del banco (lo que se ve en Administración → Resumen). */
export async function bankSummary() {
  const d = await db();
  const one = async (cond?: ReturnType<typeof sql>) => {
    const q = d.select({ n: sql<number>`count(*)` }).from(questions).where(and(eq(questions.active, true), eq(questions.isDemo, false), ...(cond ? [cond] : [])));
    const [r] = await q;
    return Number(r?.n ?? 0);
  };
  const [byDiff, byContext, pendientes, observadas, demo] = await Promise.all([
    d
      .select({ difficulty: questions.difficulty, n: sql<number>`count(*)` })
      .from(questions)
      .where(and(eq(questions.active, true), eq(questions.isDemo, false)))
      .groupBy(questions.difficulty),
    d
      .select({ context: questions.context, n: sql<number>`count(*)` })
      .from(questions)
      .where(and(eq(questions.active, true), eq(questions.isDemo, false)))
      .groupBy(questions.context),
    one(sql`${questions.reviewStatus} = 'pendiente'`),
    one(sql`${questions.reviewStatus} = 'observada'`),
    d.select({ n: sql<number>`count(*)` }).from(questions).where(and(eq(questions.active, true), eq(questions.isDemo, true))).then(r => Number(r[0]?.n ?? 0)),
  ]);
  const diff = Object.fromEntries(byDiff.map(r => [r.difficulty, Number(r.n)])) as Record<string, number>;
  const ctx = Object.fromEntries(byContext.map(r => [r.context ?? "sin_contexto", Number(r.n)])) as Record<string, number>;
  const total = Object.values(diff).reduce((a, b) => a + b, 0);
  return {
    total,
    porDificultad: diff,
    bolivia: ctx.bolivia ?? 0,
    internacional: ctx.internacional ?? 0,
    sinContexto: ctx.sin_contexto ?? 0,
    pendientes,
    observadas,
    demoActivas: demo,
  };
}

/** Preguntas pendientes de revisión u observadas (para la cola de revisión del admin). */
export async function reviewQueue(limit = 200) {
  const d = await db();
  const cats = await catsById();
  const rows = await d
    .select()
    .from(questions)
    .where(and(eq(questions.active, true), inArray(questions.reviewStatus, ["pendiente", "observada"])))
    .orderBy(asc(questions.reviewStatus), asc(questions.id))
    .limit(limit);
  return rows.map(q => ({
    id: q.id,
    category: cats.get(q.categoryId)?.name ?? "—",
    categoryId: q.categoryId,
    difficulty: q.difficulty,
    context: q.context,
    reviewStatus: q.reviewStatus,
    reviewNotes: q.reviewNotes,
    prompt: q.prompt,
    correctAnswer: q.correctAnswer,
    options: Array.isArray(q.options) ? q.options : [],
    source: q.source,
    isDemo: q.isDemo,
  }));
}

export async function questionTotals() {
  const d = await db();
  const [r] = await d
    .select({
      total: sql<number>`count(*)`,
      real: sql<number>`sum(case when ${questions.isDemo} then 0 else 1 end)`,
      demo: sql<number>`sum(case when ${questions.isDemo} then 1 else 0 end)`,
      bolivia: sql<number>`sum(case when ${questions.context} = 'bolivia' then 1 else 0 end)`,
      internacional: sql<number>`sum(case when ${questions.context} = 'internacional' then 1 else 0 end)`,
    })
    .from(questions);
  return {
    total: Number(r?.total ?? 0),
    real: Number(r?.real ?? 0),
    demo: Number(r?.demo ?? 0),
    bolivia: Number(r?.bolivia ?? 0),
    internacional: Number(r?.internacional ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Partidas
// ---------------------------------------------------------------------------
export async function insertGame(state: GameState) {
  const d = await db();
  await d.insert(games).values({
    id: state.id,
    code: state.code,
    title: state.title,
    mode: state.settings.mode,
    status: state.status,
    rounds: state.settings.rounds,
    state,
  });
}

export async function getGameRow(id: string): Promise<GameRow | null> {
  const d = await db();
  const rows = await d.select().from(games).where(eq(games.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getGameRowByCode(code: string): Promise<GameRow | null> {
  const d = await db();
  const rows = await d.select().from(games).where(eq(games.code, code.toUpperCase())).orderBy(desc(games.createdAt)).limit(1);
  return rows[0] ?? null;
}

/** Guarda el estado. Devuelve false si otro proceso lo modificó antes (control de versión). */
export async function saveGameState(state: GameState, expectedUpdatedAt: number | null): Promise<boolean> {
  const d = await db();
  const winnerNames = state.status === "finished"
    ? state.players.filter(p => state.winnerIds.includes(p.id)).map(p => p.name).join(", ")
    : null;
  const result = await d
    .update(games)
    .set({
      state,
      status: state.status,
      winnerNames,
      finishedAt: state.finishedAt ? new Date(state.finishedAt) : null,
      title: state.title,
    })
    .where(and(eq(games.id, state.id), sql`${games.state}->>'$.updatedAt' = ${String(expectedUpdatedAt)}`));
  const header = Array.isArray(result) ? result[0] : result;
  const affected = (header as { affectedRows?: number })?.affectedRows ?? 0;
  if (affected === 1) return true;
  // MySQL reporta 0 filas afectadas si el valor no cambió; distinguir leyendo de nuevo.
  const again = await getGameRow(state.id);
  return !!again && again.state.updatedAt === state.updatedAt;
}

export async function listGames(limit = 50): Promise<GameSummary[]> {
  const d = await db();
  const rows = await d.select().from(games).orderBy(desc(games.updatedAt)).limit(limit);
  return rows.map(r => ({
    id: r.id,
    code: r.code,
    title: r.title,
    status: r.status,
    mode: r.mode,
    players: r.state.players.length,
    round: r.state.round,
    rounds: r.rounds,
    updatedAt: new Date(r.updatedAt).getTime(),
    winnerNames: r.winnerNames ? r.winnerNames.split(", ") : [],
  }));
}

export async function deleteGame(id: string) {
  const d = await db();
  await d.delete(gameLog).where(eq(gameLog.gameId, id));
  await d.delete(games).where(eq(games.id, id));
}

export async function appendLog(rows: (typeof gameLog.$inferInsert)[]) {
  if (!rows.length) return;
  const d = await db();
  await d.insert(gameLog).values(rows);
}

export async function gamesStats() {
  const d = await db();
  const all = await d.select({ id: games.id, status: games.status, mode: games.mode, state: games.state, winnerNames: games.winnerNames, updatedAt: games.updatedAt, createdAt: games.createdAt, title: games.title, code: games.code, rounds: games.rounds }).from(games).orderBy(desc(games.updatedAt));
  const finished = all.filter(g => g.status === "finished");
  const winners = new Map<string, number>();
  for (const g of finished) {
    for (const n of (g.winnerNames ?? "").split(", ").filter(Boolean)) winners.set(n, (winners.get(n) ?? 0) + 1);
  }
  const wildcards = new Map<string, number>();
  let answersTotal = 0;
  let correctTotal = 0;
  let stealsTotal = 0;
  let gamesWithLog = finished.slice(0, 200);
  if (gamesWithLog.length) {
    const logs = await d
      .select()
      .from(gameLog)
      .where(inArray(gameLog.gameId, gamesWithLog.map(g => g.id)));
    for (const l of logs) {
      answersTotal++;
      if (l.correct) correctTotal++;
      if (l.stolen) stealsTotal++;
      for (const w of l.wildcards ?? []) wildcards.set(w, (wildcards.get(w) ?? 0) + 1);
    }
  }
  return {
    totalGames: all.length,
    inProgress: all.filter(g => g.status !== "finished").length,
    finishedGames: finished.length,
    averageQuestionsPerGame: finished.length ? Math.round(answersTotal / Math.min(finished.length, 200)) : 0,
    correctRate: answersTotal ? Math.round((correctTotal / answersTotal) * 100) : 0,
    steals: stealsTotal,
    wildcards: [...wildcards.entries()].map(([id, count]) => ({ id, count })),
    topWinners: [...winners.entries()].map(([name, wins]) => ({ name, wins })).sort((a, b) => b.wins - a.wins).slice(0, 10),
    recent: finished.slice(0, 10).map(g => ({
      id: g.id,
      title: g.title,
      winnerNames: (g.winnerNames ?? "").split(", ").filter(Boolean),
      players: g.state.players.map(p => ({ name: p.name, score: p.score })),
      finishedAt: g.state.finishedAt,
    })),
  };
}

export async function getQuestionUsage(gameIds: string[]) {
  if (!gameIds.length) return new Set<number>();
  const d = await db();
  const rows = await d.select({ qid: gameLog.questionId }).from(gameLog).where(inArray(gameLog.gameId, gameIds));
  return new Set(rows.map(r => r.qid).filter((x): x is number => x !== null));
}

// ---------------------------------------------------------------------------
// Tablero fijo 5×5
// ---------------------------------------------------------------------------

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Categorías activas con al menos una pregunta real/disponible en cada dificultad. */
export async function eligibleBoardCategoryIds(includeDemo: boolean): Promise<number[]> {
  const d = await db();
  const conds = [eq(questions.active, true), eq(categories.active, true)];
  if (!includeDemo) conds.push(eq(questions.isDemo, false));
  const rows = await d
    .select({ categoryId: questions.categoryId, difficulty: questions.difficulty })
    .from(questions)
    .innerJoin(categories, eq(categories.id, questions.categoryId))
    .where(and(...conds));
  const byCategory = new Map<number, Set<string>>();
  for (const row of rows) {
    const set = byCategory.get(row.categoryId) ?? new Set<string>();
    set.add(row.difficulty);
    byCategory.set(row.categoryId, set);
  }
  return [...byCategory.entries()]
    .filter(([, difficulties]) => BOARD_ROWS.every(row => difficulties.has(row)))
    .map(([categoryId]) => categoryId);
}

/** Materializa cinco categorías manuales o las sortea priorizando las no usadas. */
export async function pickRoundCategoryIds(input: {
  includeDemo: boolean;
  requestedIds?: number[];
  usedCategoryIds?: number[];
}): Promise<number[]> {
  const eligible = await eligibleBoardCategoryIds(input.includeDemo);
  if (input.requestedIds) {
    const requested = [...new Set(input.requestedIds)];
    return requested.length === 5 && requested.every(id => eligible.includes(id)) ? requested : [];
  }
  return chooseAutomaticCategoryIds(eligible, [input.usedCategoryIds ?? []]);
}

/**
 * Construye el tablero de una ronda: cinco categorías × cinco dificultades.
 * Cada casilla se elige por la combinación exacta categoría+dificultad. Primero
 * excluye todo el historial de la partida y solo reutiliza una combinación
 * agotada; nunca duplica una pregunta dentro del tablero materializado.
 */
export async function buildBoard(
  usedIds: number[],
  includeDemo: boolean,
  round: number,
  categoryIds: number[] = [],
): Promise<GameBoard> {
  const d = await db();
  const selectedIds = categoryIds.length ? [...new Set(categoryIds)] : await pickRoundCategoryIds({ includeDemo });
  if (selectedIds.length !== 5) return { round, columns: [], cells: [] };

  const conds = [eq(questions.active, true), eq(categories.active, true), inArray(questions.categoryId, selectedIds)];
  if (!includeDemo) conds.push(eq(questions.isDemo, false));
  const pool = await d
    .select({ q: questions, c: categories })
    .from(questions)
    .innerJoin(categories, eq(categories.id, questions.categoryId))
    .where(and(...conds));
  if (!pool.length) return { round, columns: [], cells: [] };

  const byCat = new Map<number, { c: Category; byDiff: Map<Question["difficulty"], Question[]> }>();
  for (const { q, c } of pool) {
    let entry = byCat.get(c.id);
    if (!entry) {
      entry = { c, byDiff: new Map() };
      byCat.set(c.id, entry);
    }
    const list = entry.byDiff.get(q.difficulty) ?? [];
    list.push(q);
    entry.byDiff.set(q.difficulty, list);
  }
  const chosen = selectedIds.map(id => byCat.get(id)).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  if (chosen.length !== 5) return { round, columns: [], cells: [] };

  const cells: BoardCell[] = [];
  const used = new Set(usedIds);
  const selectedQuestionIds = new Set<number>();
  for (const entry of chosen) {
    for (const diff of BOARD_ROWS) {
      const list = entry.byDiff.get(diff) ?? [];
      const real = list.filter(q => !q.isDemo);
      const fresh = list.filter(q => !used.has(q.id) && !selectedQuestionIds.has(q.id));
      const freshReal = fresh.filter(q => !q.isDemo);
      const reusable = list.filter(q => !selectedQuestionIds.has(q.id));
      const reusableReal = reusable.filter(q => !q.isDemo);
      const from = freshReal.length ? freshReal : reusableReal.length ? reusableReal : fresh.length ? fresh : reusable.length ? reusable : real.length ? real : list;
      const q = from.length ? from[Math.floor(Math.random() * from.length)] : null;
      if (q) selectedQuestionIds.add(q.id);
      cells.push({
        id: `${entry.c.id}-${diff}`,
        categoryId: entry.c.id,
        difficulty: diff,
        question: q ? toSnapshot(q, entry.c) : null,
        used: false,
        usedBy: null,
        openedAt: null,
      });
    }
  }
  return { round, columns: chosen.map(e => ({ categoryId: e.c.id, name: e.c.name, color: e.c.color })), cells };
}
