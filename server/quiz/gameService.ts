// Servicio de partidas: carga el estado, aplica transiciones del motor puro y guarda.
// Serializa las acciones por partida para resolver correctamente a los pulsadores.
import { TRPCError } from "@trpc/server";
import { nanoid, customAlphabet } from "nanoid";
import * as engine from "../../shared/quiz/engine";
import type { GameSettings, GameState, QuestionSnapshot, WildcardId } from "../../shared/quiz/types";
import * as repo from "./repo";

const makeCode = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6);

const locks = new Map<string, Promise<unknown>>();

/** Ejecuta `fn` en exclusión mutua por partida. */
function withLock<T>(gameId: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(gameId) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(
    gameId,
    next.catch(() => undefined).finally(() => {
      if (locks.get(gameId) === next) locks.delete(gameId);
    }),
  );
  return next;
}

function toTrpcError(err: unknown): never {
  if (err instanceof engine.EngineError) {
    const kind =
      err.code === "NO_CATEGORIES" ? "PRECONDITION_FAILED" : err.code === "TAKEN" ? "CONFLICT" : "BAD_REQUEST";
    throw new TRPCError({ code: kind, message: err.message, cause: err });
  }
  if (err instanceof TRPCError) throw err;
  throw err;
}

async function requireGame(id: string): Promise<GameState> {
  const row = await repo.getGameRow(id);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Partida no encontrada" });
  return row.state;
}

/** Transición atómica: carga, aplica `fn` (puede ser async y usar el estado), guarda. */
async function mutate(
  id: string,
  fn: (state: GameState) => Promise<GameState> | GameState,
): Promise<GameState> {
  return withLock(id, async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const state = await requireGame(id);
      const baseVersion = state.updatedAt;
      const next = await fn(structuredClone(state));
      const logs = buildLogs(state, next);
      const ok = await repo.saveGameState(next, baseVersion);
      if (ok) {
        await repo.appendLog(logs);
        return next;
      }
    }
    throw new TRPCError({ code: "CONFLICT", message: "La partida cambió mientras se procesaba. Intenta de nuevo." });
  });
}

/** Convierte las nuevas respuestas resueltas en filas de historial. */
function buildLogs(before: GameState, after: GameState): Parameters<typeof repo.appendLog>[0] {
  const out: Parameters<typeof repo.appendLog>[0] = [];
  const beforeAttempts = new Map<string, number>();
  if (before.current) beforeAttempts.set("q" + before.current.question.id, before.current.attempts.length);
  const tbBefore = before.tiebreak?.attempts.length ?? 0;

  if (after.current && after.current.attempts.length > (beforeAttempts.get("q" + after.current.question.id) ?? 0)) {
    const q = after.current.question;
    for (const a of after.current.attempts) {
      const player = after.players.find(p => p.id === a.playerId);
      out.push({
        gameId: after.id,
        round: after.round,
        kind: "normal",
        playerId: a.playerId,
        playerName: a.playerName,
        categoryId: q.categoryId,
        categoryName: q.categoryName,
        questionId: q.id,
        questionUid: q.uid,
        difficulty: q.difficulty,
        questionText: q.prompt,
        correct: a.correct,
        stolen: a.stolen,
        points: a.points,
        wildcards: (player?.wildcardsUsed ?? []).slice(-3),
      });
    }
  }
  const tbAfter = after.tiebreak?.attempts ?? [];
  if (after.tiebreak && tbAfter.length > tbBefore) {
    for (const a of tbAfter.slice(tbBefore)) {
      const q = after.current?.question;
      out.push({
        gameId: after.id,
        round: after.round,
        kind: "desempate",
        playerId: a.playerId,
        playerName: a.playerName,
        categoryId: q?.categoryId ?? null,
        categoryName: q?.categoryName ?? null,
        questionId: q?.id ?? null,
        questionUid: q?.uid ?? null,
        difficulty: q?.difficulty ?? null,
        questionText: q?.prompt ?? null,
        correct: a.correct,
        stolen: false,
        points: 0,
        wildcards: [],
      });
    }
  }
  return out;
}

/** Carga la pregunta de desempate cuando el motor la solicita. */
async function loadTiebreakIfNeeded(state: GameState): Promise<GameState> {
  if (state.phase !== "tiebreak" || !state.tiebreak?.needsQuestion) return state;
  const q = await repo.pickAnyQuestion({ excludeIds: state.usedQuestionIds, includeDemo: state.settings.includeDemo });
  if (!q) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "No hay preguntas disponibles para el desempate" });
  }
  return engine.loadTiebreakQuestion(state, q);
}

/** Si la selección de categorías es automática, elige y carga la pregunta. */
async function autoSelectIfNeeded(state: GameState): Promise<GameState> {
  if (state.phase !== "select_category" || state.settings.categorySelection !== "automatica" || state.current) {
    return state;
  }
  const available = await repo.availableCategoryIds(state.usedQuestionIds, state.settings.includeDemo);
  const remaining = state.roundCategories.filter(id => available.includes(id));
  if (remaining.length === 0) {
    return engine.redrawCategories(state, available);
  }
  const categoryId = engine.autoPickCategory({ ...state, roundCategories: remaining });
  const q = await repo.pickQuestion({ categoryId, excludeIds: state.usedQuestionIds, includeDemo: state.settings.includeDemo });
  if (!q) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "La categoría no tiene preguntas disponibles" });
  return engine.selectCategory({ ...state, roundCategories: remaining }, categoryId, q);
}

async function loadForCategory(state: GameState, categoryId: number, difficulty?: QuestionSnapshot["difficulty"]) {
  const q = await repo.pickQuestion({
    categoryId,
    excludeIds: state.usedQuestionIds,
    includeDemo: state.settings.includeDemo,
    difficulty,
  });
  if (!q) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "No hay preguntas disponibles para esa categoría",
    });
  }
  return q;
}

/** Estado listo para mostrar: aplica tiempos vencidos y elecciones automáticas pendientes. */
export async function viewGame(id: string): Promise<GameState> {
  let state = await requireGame(id);
  if (state.status !== "playing") return state;
  const now = Date.now();
  const timed = engine.applyTiebreakTimeout(engine.applyTimeout(state, now), now);
  const needsAuto =
    timed.phase === "select_category" && timed.settings.categorySelection === "automatica" && !timed.current;
  const needsTb = timed.phase === "tiebreak" && timed.tiebreak?.needsQuestion;
  if (timed === state && !needsAuto && !needsTb) return state;
  state = await mutate(id, async s => {
    let next = engine.applyTiebreakTimeout(engine.applyTimeout(s, now), now);
    next = await loadTiebreakIfNeeded(next);
    next = await autoSelectIfNeeded(next);
    return next;
  });
  return state;
}

export async function createGame(input: {
  title: string;
  settings: GameSettings;
  participants: { name: string; members: string[] }[];
}): Promise<GameState> {
  const id = nanoid(12);
  const state = engine.createGame({ id, code: makeCode(), title: input.title, settings: input.settings, participants: input.participants });
  await repo.insertGame(state);
  return state;
}

export async function startGame(id: string) {
  return mutate(id, async s => {
    const available = await repo.availableCategoryIds(s.usedQuestionIds, s.settings.includeDemo);
    if (available.length === 0) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "No hay preguntas cargadas. Importa preguntas en Administración o habilita las DEMO.",
      });
    }
    const next = engine.startGame(s, available);
    return autoSelectIfNeeded(next);
  });
}

export async function finishDrawing(id: string) {
  return mutate(id, async s => autoSelectIfNeeded(engine.finishDrawing(s)));
}

export async function redraw(id: string) {
  return mutate(id, async s => {
    const available = await repo.availableCategoryIds(s.usedQuestionIds, s.settings.includeDemo);
    return engine.redrawCategories(s, available);
  });
}

export async function selectCategory(id: string, categoryId: number, questionId?: number) {
  return mutate(id, async s => {
    let q: QuestionSnapshot | null = null;
    if (questionId) {
      q = await repo.getQuestionSnapshot(questionId);
      if (!q || q.categoryId !== categoryId) throw new TRPCError({ code: "BAD_REQUEST", message: "Pregunta inválida para esa categoría" });
    } else {
      q = await loadForCategory(s, categoryId);
    }
    return engine.selectCategory(s, categoryId, q);
  });
}

export async function buzz(id: string, playerId: string) {
  return mutate(id, s => engine.buzz(s, playerId));
}

export async function answer(id: string, input: { correct: boolean; chosenOption: number | null }) {
  return mutate(id, s => engine.resolveAnswer(s, input));
}

export async function wildcard(id: string, input: { playerId: string; wildcard: WildcardId; targetId?: string }) {
  return mutate(id, async s => {
    let newQuestion: QuestionSnapshot | undefined;
    if (input.wildcard === "cambiar" && s.current) {
      const q = await repo.pickQuestion({
        categoryId: s.current.question.categoryId,
        excludeIds: s.usedQuestionIds,
        includeDemo: s.settings.includeDemo,
      });
      if (!q) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "No hay otra pregunta de esa categoría" });
      newQuestion = q;
    }
    return engine.useWildcard(s, { ...input, newQuestion });
  });
}

export async function bet(id: string, input: { playerId: string; amount: number }) {
  return mutate(id, s => engine.placeBet(s, input));
}

export async function next(id: string) {
  return mutate(id, async s => {
    const available = await repo.availableCategoryIds(s.usedQuestionIds, s.settings.includeDemo);
    const nextState = engine.continueAfterQuestion(s, available);
    let out = await loadTiebreakIfNeeded(nextState);
    out = await autoSelectIfNeeded(out);
    return out;
  });
}

export async function skip(id: string) {
  return mutate(id, async s => {
    const available = await repo.availableCategoryIds(s.usedQuestionIds, s.settings.includeDemo);
    return autoSelectIfNeeded(engine.skipTurn(s, available));
  });
}

export async function roundAdvance(id: string) {
  return mutate(id, async s => {
    const available = await repo.availableCategoryIds(s.usedQuestionIds, s.settings.includeDemo);
    let out = engine.nextRound(s, available);
    out = await loadTiebreakIfNeeded(out);
    out = await autoSelectIfNeeded(out);
    return out;
  });
}

export async function tiebreakAnswer(id: string, correct: boolean) {
  return mutate(id, s => engine.resolveTiebreak(s, correct));
}

export async function tiebreakNext(id: string) {
  return mutate(id, async s => {
    const nextState = engine.tiebreakNext(s);
    return loadTiebreakIfNeeded(nextState);
  });
}

/** "Pregunta manual": el moderador puede cargar directamente otra pregunta durante el juego. */
export async function availableForGame(id: string) {
  const state = await requireGame(id);
  return repo.availableCategoryIds(state.usedQuestionIds, state.settings.includeDemo);
}

export { toTrpcError };
