// Motor de reglas puro de EL CLUB DE LA PELEA.
// Todas las funciones reciben el estado y devuelven un estado NUEVO (inmutable).
// No accede a base de datos ni a red: el servidor carga las preguntas y las pasa aquí.
import { nanoid } from "nanoid";
import {
  DIFFICULTY_POINTS,
  WILDCARD_IDS,
  WILDCARD_INFO,
  type CurrentQuestion,
  type GameEvent,
  type GameEvent as Ev,
  type GameSettings,
  type GameState,
  type Player,
  type QuestionSnapshot,
  type WildcardId,
} from "./types";

export class EngineError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "EngineError";
  }
}

const MAX_EVENTS = 40;
const CATEGORIES_PER_DRAW = 5;
export const PARTICIPANTS_MIN = 2;
export const PARTICIPANTS_MAX = 10;

function clone<T>(value: T): T {
  return structuredClone(value);
}

function fail(code: string, message: string): never {
  throw new EngineError(code, message);
}

export function findPlayer(state: GameState, playerId: string): Player {
  const p = state.players.find(x => x.id === playerId);
  if (!p) fail("PLAYER_NOT_FOUND", "Participante no encontrado");
  return p;
}

function pushEvent(state: GameState, kind: GameEvent["kind"], text: string) {
  const ev: Ev = { id: nanoid(8), at: Date.now(), kind, text };
  state.events = [...state.events, ev].slice(-MAX_EVENTS);
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function turnPlayerId(state: GameState): string | null {
  if (state.turnOrder.length === 0) return null;
  return state.turnOrder[state.turnIndex % state.turnOrder.length] ?? null;
}

export function turnPlayer(state: GameState): Player | null {
  const id = turnPlayerId(state);
  return id ? state.players.find(p => p.id === id) ?? null : null;
}

export function rankedPlayers(state: GameState): Player[] {
  return [...state.players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export function eligibleBuzzers(state: GameState): Player[] {
  const c = state.current;
  if (!c) return [];
  return state.players.filter(p => !c.participants.includes(p.id) && p.id !== c.answeringPlayerId);
}

function buildTimer(kind: "buzz" | "answer", seconds: number): CurrentQuestion["timer"] {
  const now = Date.now();
  const durationMs = Math.max(1, seconds) * 1000;
  return { kind, startedAt: now, endsAt: now + durationMs, durationMs };
}

function timerSeconds(state: GameState, kind: "buzz" | "answer"): number {
  const base = kind === "buzz" ? state.settings.buzzSeconds : state.settings.timeSeconds;
  return state.roundLightning ? Math.max(5, Math.round(base / 2)) : base;
}

// ---------------------------------------------------------------------------
// Creación
// ---------------------------------------------------------------------------

export interface ParticipantInput {
  name: string;
  members?: string[];
}

export function createGame(input: {
  id: string;
  code: string;
  title?: string;
  settings: GameSettings;
  participants: ParticipantInput[];
}): GameState {
  const { settings, participants } = input;
  if (participants.length < PARTICIPANTS_MIN || participants.length > PARTICIPANTS_MAX) {
    fail("INVALID_PLAYERS", `La partida requiere entre ${PARTICIPANTS_MIN} y ${PARTICIPANTS_MAX} participantes`);
  }
  const names = participants.map(p => p.name.trim());
  if (names.some(n => n.length === 0)) fail("INVALID_NAME", "Todos los participantes necesitan nombre");
  const lower = names.map(n => n.toLocaleLowerCase());
  if (new Set(lower).size !== lower.length) fail("DUPLICATE_NAME", "Hay nombres repetidos");

  const uses = settings.wildcards.enabled ? settings.wildcards.uses : zeroUses();
  const players: Player[] = participants.map((p, i) => ({
    id: `p${i + 1}_${nanoid(6)}`,
    name: p.name.trim().slice(0, 40),
    members: (p.members ?? []).map(m => m.trim()).filter(Boolean).slice(0, 20),
    score: 0,
    wildcards: { ...uses },
    freezeRemaining: 0,
    freezeGrantedAtTurn: -1,
    wildcardsUsed: [],
  }));

  const now = Date.now();
  const state: GameState = {
    id: input.id,
    code: input.code,
    title: input.title?.trim() || "Partida",
    status: "lobby",
    settings,
    players,
    turnOrder: players.map(p => p.id),
    turnIndex: 0,
    round: 0,
    turnCounter: 0,
    turnsThisRound: 0,
    usedQuestionIds: [],
    usedCategoriesThisRound: [],
    roundCategories: [],
    roundLightning: false,
    phase: "drawing",
    current: null,
    tiebreak: null,
    winnerIds: [],
    events: [],
    createdAt: now,
    updatedAt: now,
    finishedAt: null,
  };
  pushEvent(state, "info", `Se abren las puertas de EL CLUB DE LA PELEA: ${players.length} participantes.`);
  return state;
}

function zeroUses(): Record<WildcardId, number> {
  return { duplicar: 0, eliminar_dos: 0, cambiar: 0, robar: 0, congelar: 0 };
}

// ---------------------------------------------------------------------------
// Sorteo de categorías
// ---------------------------------------------------------------------------

function drawCategories(state: GameState, availableCategoryIds: number[]): number[] {
  const pool = availableCategoryIds.filter(
    id => !state.usedCategoriesThisRound.includes(id) && !state.roundCategories.includes(id),
  );
  return shuffle(pool).slice(0, CATEGORIES_PER_DRAW);
}

function enterDrawing(state: GameState, availableCategoryIds: number[], keepRemaining: boolean) {
  const drawn = drawCategories(state, availableCategoryIds);
  state.roundCategories = keepRemaining ? [...state.roundCategories, ...drawn] : drawn;
  if (state.roundCategories.length === 0) {
    fail("NO_CATEGORIES", "No hay categorías con preguntas disponibles para sortear");
  }
  state.phase = "drawing";
  state.current = null;
  pushEvent(state, "round", `Ronda ${state.round}: se sortean ${drawn.length} categorías.`);
}

/** Inicia la partida y sortea las categorías de la primera ronda. */
export function startGame(state: GameState, availableCategoryIds: number[]): GameState {
  if (state.status !== "lobby") fail("INVALID_PHASE", "La partida ya fue iniciada");
  const s = clone(state);
  s.status = "playing";
  s.round = 1;
  s.turnIndex = 0;
  s.turnsThisRound = 0;
  s.usedCategoriesThisRound = [];
  s.roundLightning = false;
  enterDrawing(s, availableCategoryIds, false);
  return touch(s);
}

/** Termina la animación de sorteo: pasa a elegir categoría. */
export function finishDrawing(state: GameState): GameState {
  if (state.phase !== "drawing") fail("INVALID_PHASE", "Ahora no se está sorteando");
  const s = clone(state);
  s.phase = "select_category";
  return touch(s);
}

/** Vuelve a sortear las categorías de la ronda (mientras se está sorteando o eligiendo). */
export function redrawCategories(state: GameState, availableCategoryIds: number[]): GameState {
  if (state.phase !== "drawing" && state.phase !== "select_category") {
    fail("INVALID_PHASE", "Solo se puede volver a sortear antes de elegir categoría");
  }
  if (state.current) fail("INVALID_PHASE", "Ya hay una pregunta en curso");
  const s = clone(state);
  enterDrawing(s, availableCategoryIds, false);
  return touch(s);
}

/** En selección automática: categoría elegida al azar entre las cinco. */
export function autoPickCategory(state: GameState): number {
  if (state.phase !== "select_category") fail("INVALID_PHASE", "No toca elegir categoría");
  const options = state.roundCategories.filter(id => !state.usedCategoriesThisRound.includes(id));
  if (options.length === 0) fail("NO_CATEGORIES", "No quedan categorías en esta ronda");
  return options[Math.floor(Math.random() * options.length)];
}

/** Carga la pregunta elegida y comienza a responder. */
export function selectCategory(state: GameState, categoryId: number, question: QuestionSnapshot): GameState {
  if (state.phase !== "select_category") fail("INVALID_PHASE", "No toca elegir categoría");
  if (!state.roundCategories.includes(categoryId)) fail("CATEGORY_NOT_DRAWN", "Esa categoría no está en el sorteo");
  if (state.usedQuestionIds.includes(question.id)) fail("QUESTION_USED", "Esa pregunta ya se usó en la partida");
  const s = clone(state);
  s.roundCategories = s.roundCategories.filter(id => id !== categoryId);
  s.usedCategoriesThisRound = [...s.usedCategoriesThisRound, categoryId];
  s.usedQuestionIds = [...s.usedQuestionIds, question.id];
  const owner = turnPlayerId(s);
  const turnos = s.settings.answerMode === "turnos";
  s.current = {
    question,
    status: turnos ? "answering" : "buzz",
    answeringPlayerId: turnos ? owner : null,
    participants: turnos && owner ? [owner] : [],
    stealCount: 0,
    timer: buildTimer(turnos ? "answer" : "buzz", timerSeconds(s, turnos ? "answer" : "buzz")),
    eliminatedOptions: [],
    multiplier: (s.roundLightning ? 2 : 1) * Math.max(1, question.multiplier || 1),
    doubled: false,
    doubledBy: null,
    bet: null,
    frozenTargetId: null,
    changedCount: 0,
    attempts: [],
    result: null,
    resolvedAt: null,
    timeoutReason: null,
  };
  s.phase = "question";
  const chooser = turnPlayer(s);
  pushEvent(
    s,
    "info",
    `${chooser?.name ?? "—"} elige ${question.categoryName} (${DIFFICULTY_POINTS[question.difficulty]} pts).`,
  );
  return touch(s);
}

function requireQuestionPhase(state: GameState): GameState {
  if (state.phase !== "question" || !state.current) fail("INVALID_PHASE", "No hay una pregunta activa");
  if (state.current.status === "resolved") fail("QUESTION_RESOLVED", "La pregunta ya fue resuelta");
  return state;
}

/** Un participante pulsa para responder primero. */
export function buzz(state: GameState, playerId: string): GameState {
  const s = clone(requireQuestionPhase(state));
  const c = s.current!;
  if (c.status !== "buzz" && c.status !== "steal_buzz") fail("NOT_BUZZING", "No está abierta la pulsación");
  const p = findPlayer(s, playerId);
  if (c.participants.includes(p.id)) fail("ALREADY_PARTICIPATED", "Ya participó en esta pregunta");
  if (c.answeringPlayerId) fail("TAKEN", "Otro participante ya tomó la palabra");
  const stealing = c.status === "steal_buzz";
  c.answeringPlayerId = p.id;
  c.status = stealing ? "steal_answering" : "answering";
  c.timer = buildTimer("answer", timerSeconds(s, "answer"));
  pushEvent(s, stealing ? "steal" : "info", stealing ? `¡${p.name} va al robo!` : `${p.name} pulsa primero.`);
  return touch(s);
}

/** El moderador asigna manualmente quién responde (pulsadores). */
export function beginAnswer(state: GameState, playerId: string): GameState {
  return buzz(state, playerId);
}

function questionBasePoints(state: GameState, c: CurrentQuestion, stolen: boolean, doubled: boolean): number {
  let pts = DIFFICULTY_POINTS[c.question.difficulty] * c.multiplier;
  if (doubled) pts *= 2;
  if (stolen && state.settings.steal.points === "mitad") pts = Math.round(pts / 2);
  return Math.round(pts);
}

function freezeIsActive(p: Player) {
  return p.freezeRemaining > 0;
}

function resolveAttempt(
  s: GameState,
  input: { correct: boolean; chosenOption: number | null; timedOut: boolean },
): GameState {
  const c = s.current!;
  const playerId = c.answeringPlayerId;
  if (!playerId) fail("NO_ANSWERER", "Nadie está respondiendo");
  const p = findPlayer(s, playerId);
  const stolen = c.status === "steal_answering";
  const doubled = c.doubled && c.doubledBy === p.id;
  const base = input.correct ? questionBasePoints(s, c, stolen, doubled) : 0;
  const frozen = input.correct && base > 0 && freezeIsActive(p);
  let points = input.correct ? (frozen ? 0 : base) : 0;

  // Apuesta: se suma si acierta, se resta si falla o se agota el tiempo.
  let betAmount = 0;
  let betWon: boolean | null = null;
  if (c.bet && c.bet.playerId === p.id) {
    betAmount = Math.min(c.bet.amount, p.score);
    if (input.correct) {
      points += frozen ? 0 : betAmount;
      betWon = !frozen;
    } else {
      points -= betAmount;
      betWon = false;
    }
  }
  p.score = Math.max(0, p.score + points);
  if (!c.participants.includes(p.id)) c.participants = [...c.participants, p.id];

  const attempt = {
    playerId: p.id,
    playerName: p.name,
    correct: input.correct,
    timedOut: input.timedOut,
    chosenOption: input.chosenOption,
    stolen,
    points,
    basePoints: base,
    doubled,
    bet: betAmount,
    betWon,
    frozen,
    at: Date.now(),
  };
  c.attempts = [...c.attempts, attempt];

  if (input.correct) {
    const betText = betAmount ? ` (apuesta ${betWon ? "+" : "−"}${betAmount})` : "";
    pushEvent(
      s,
      "correct",
      frozen
        ? `${p.name} acierta, pero sus puntos están CONGELADOS.`
        : `${p.name} acierta${stolen ? " robando" : ""}: +${points} pts${betText}.`,
    );
    finalizeQuestion(s);
    return s;
  }

  pushEvent(
    s,
    "wrong",
    input.timedOut
      ? `${p.name} se quedó sin tiempo${betAmount ? ` (−${betAmount} por apuesta)` : ""}.`
      : `${p.name} falla${betAmount ? ` (−${betAmount} por apuesta)` : ""}.`,
  );

  const others = eligibleBuzzers(s);
  const canSteal =
    s.settings.steal.enabled && c.stealCount < Math.max(1, s.settings.steal.maxSteals) && others.length > 0;
  if (canSteal) {
    c.status = "steal_buzz";
    c.answeringPlayerId = null;
    c.stealCount += 1;
    c.timer = buildTimer("buzz", timerSeconds(s, "buzz"));
    pushEvent(s, "steal", "¡ROBO! Quien pulse primero puede llevarse la pregunta.");
  } else {
    finalizeQuestion(s);
  }
  return s;
}

/** Valida la respuesta del jugador que está respondiendo. */
export function resolveAnswer(
  state: GameState,
  input: { correct: boolean; chosenOption: number | null },
): GameState {
  const s = clone(requireQuestionPhase(state));
  const c = s.current!;
  if (c.status !== "answering" && c.status !== "steal_answering") {
    fail("NOT_ANSWERING", "Nadie está respondiendo todavía");
  }
  return touch(resolveAttempt(s, { ...input, timedOut: false }));
}

function finalizeQuestion(s: GameState) {
  const c = s.current!;
  if (c.attempts.length === 0) {
    // Nadie pulsó.
    c.timeoutReason = "nadie";
    pushEvent(s, "info", "Nadie se atrevió. La pregunta queda desierta.");
  }
  c.status = "resolved";
  c.timer = null;
  c.answeringPlayerId = null;
  c.result = c.attempts.length > 0 ? c.attempts[c.attempts.length - 1] : null;
  c.resolvedAt = Date.now();
  // Envejecer congelamientos (el recién congelado empieza a contar desde este turno).
  for (const p of s.players) {
    if (p.freezeRemaining > 0 && p.freezeGrantedAtTurn !== s.turnCounter) {
      p.freezeRemaining = Math.max(0, p.freezeRemaining - 1);
    }
  }
}

/** Aplica la expiración del temporizador. Idempotente. */
export function applyTimeout(state: GameState, now = Date.now()): GameState {
  const c = state.current;
  if (state.phase !== "question" || !c || c.status === "resolved" || !c.timer) return state;
  if (now < c.timer.endsAt + 400) return state;
  const s = clone(state);
  const cur = s.current!;
  if (cur.status === "answering" || cur.status === "steal_answering") {
    resolveAttempt(s, { correct: false, chosenOption: null, timedOut: true });
  } else {
    finalizeQuestion(s);
  }
  return touch(s);
}

/** Avanza al siguiente turno/ronda tras una pregunta resuelta. */
export function continueAfterQuestion(state: GameState, availableCategoryIds: number[]): GameState {
  const c = state.current;
  if (state.phase !== "question" || !c || c.status !== "resolved") {
    fail("INVALID_PHASE", "La pregunta actual no está resuelta");
  }
  const s = clone(state);
  s.turnCounter += 1;
  s.turnIndex = (s.turnIndex + 1) % s.turnOrder.length;
  s.turnsThisRound += 1;
  s.current = null;

  if (s.turnsThisRound >= s.turnOrder.length) {
    s.phase = "round_end";
    pushEvent(s, "round", `Fin de la ronda ${s.round}.`);
    return touch(s);
  }
  const remaining = s.roundCategories.filter(id => availableCategoryIds.includes(id));
  if (remaining.length === 0) {
    s.roundCategories = [];
    enterDrawing(s, availableCategoryIds, false);
  } else {
    s.roundCategories = remaining;
    s.phase = "select_category";
  }
  return touch(s);
}

/** Salta el turno actual (p. ej. participante ausente). */
export function skipTurn(state: GameState, availableCategoryIds: number[]): GameState {
  if (state.phase !== "select_category") fail("INVALID_PHASE", "Solo se puede saltar un turno antes de la pregunta");
  const s = clone(state);
  const skipped = turnPlayer(s);
  s.turnCounter += 1;
  s.turnIndex = (s.turnIndex + 1) % s.turnOrder.length;
  s.turnsThisRound += 1;
  if (skipped) pushEvent(s, "info", `Se salta el turno de ${skipped.name}.`);
  if (s.turnsThisRound >= s.turnOrder.length) {
    s.phase = "round_end";
  } else if (s.roundCategories.length === 0) {
    enterDrawing(s, availableCategoryIds, false);
  }
  return touch(s);
}

// ---------------------------------------------------------------------------
// Comodines
// ---------------------------------------------------------------------------

function consumeWildcard(p: Player, id: WildcardId) {
  if (!WILDCARD_INFO[id]) fail("BAD_WILDCARD", "Comodín desconocido");
  if (p.wildcards[id] <= 0) fail("NO_WILDCARD", `${p.name} no tiene más comodines «${WILDCARD_INFO[id].name}»`);
  p.wildcards[id] -= 1;
  p.wildcardsUsed = [...p.wildcardsUsed, id];
}

/**
 * Usa un comodín. Para `cambiar`, `newQuestion` debe venir del servidor.
 */
export function useWildcard(
  state: GameState,
  input: { playerId: string; wildcard: WildcardId; targetId?: string; newQuestion?: QuestionSnapshot },
): GameState {
  if (!state.settings.wildcards.enabled) fail("WILDCARDS_OFF", "Los comodines están desactivados en esta partida");
  const s = clone(requireQuestionPhase(state));
  const c = s.current!;
  const p = findPlayer(s, input.playerId);
  const turnOwner = turnPlayerId(s);

  switch (input.wildcard) {
    case "duplicar": {
      if (c.answeringPlayerId !== p.id) fail("NOT_ANSWERER", "Solo quien responde puede duplicar");
      if (c.doubled) fail("ALREADY_DOUBLED", "Los puntos ya están duplicados");
      consumeWildcard(p, "duplicar");
      c.doubled = true;
      c.doubledBy = p.id;
      break;
    }
    case "eliminar_dos": {
      if (c.answeringPlayerId !== p.id) fail("NOT_ANSWERER", "Solo quien responde puede usar este comodín");
      if (c.question.type !== "multiple") fail("NOT_MULTIPLE", "Solo aplica a preguntas de opción múltiple");
      const wrong = c.question.options
        .map((_, i) => i)
        .filter(i => i !== correctIndex(c.question) && !c.eliminatedOptions.includes(i));
      if (wrong.length < 2) fail("NO_OPTIONS", "Ya no quedan opciones por eliminar");
      consumeWildcard(p, "eliminar_dos");
      c.eliminatedOptions = [...c.eliminatedOptions, ...shuffle(wrong).slice(0, 2)].sort((a, b) => a - b);
      break;
    }
    case "cambiar": {
      if (p.id !== turnOwner) fail("NOT_TURN_OWNER", "Solo el dueño del turno puede cambiar su pregunta");
      if (c.status !== "buzz") fail("NOT_ALLOWED_NOW", "Solo antes de que alguien responda");
      if (!input.newQuestion) fail("MISSING_QUESTION", "Falta la nueva pregunta");
      if (s.usedQuestionIds.includes(input.newQuestion.id)) fail("QUESTION_USED", "Esa pregunta ya se usó");
      consumeWildcard(p, "cambiar");
      s.usedQuestionIds = [...s.usedQuestionIds, input.newQuestion.id];
      c.question = input.newQuestion;
      c.changedCount += 1;
      c.eliminatedOptions = [];
      c.timer = buildTimer("buzz", timerSeconds(s, "buzz"));
      pushEvent(s, "wildcard", `${p.name} cambia la pregunta.`);
      break;
    }
    case "robar": {
      if (c.participants.includes(p.id)) fail("ALREADY_PARTICIPATED", `${p.name} ya participó en esta pregunta`);
      if (c.status !== "buzz" && c.status !== "steal_buzz") {
        fail("NOT_ALLOWED_NOW", "No se puede robar en este momento");
      }
      consumeWildcard(p, "robar");
      const stealing = c.status === "steal_buzz";
      c.answeringPlayerId = p.id;
      c.status = stealing ? "steal_answering" : "answering";
      c.timer = buildTimer("answer", timerSeconds(s, "answer"));
      pushEvent(s, "wildcard", `${p.name} usa ROBAR y toma la palabra.`);
      break;
    }
    case "congelar": {
      if (c.answeringPlayerId !== p.id) fail("NOT_ANSWERER", "Solo quien responde puede congelar a un rival");
      const target = s.players.find(x => x.id === input.targetId);
      if (!target || target.id === p.id) fail("BAD_TARGET", "Elige un rival válido para congelar");
      if (freezeIsActive(target)) fail("ALREADY_FROZEN", `${target.name} ya está congelado`);
      consumeWildcard(p, "congelar");
      target.freezeRemaining = Math.max(1, s.settings.wildcards.freezeQuestions);
      target.freezeGrantedAtTurn = s.turnCounter;
      c.frozenTargetId = target.id;
      pushEvent(s, "freeze", `${p.name} congela a ${target.name} por ${target.freezeRemaining} preguntas.`);
      break;
    }
    default:
      fail("BAD_WILDCARD", "Comodín desconocido");
  }
  return touch(s);
}

export function correctIndex(q: QuestionSnapshot): number {
  const idx = q.options.findIndex(o => normalize(o) === normalize(q.correctAnswer));
  return idx;
}

function normalize(text: string) {
  return text
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Registra (o retira) la apuesta del jugador que responde. */
export function placeBet(state: GameState, input: { playerId: string; amount: number }): GameState {
  if (!state.settings.bets.enabled) fail("BETS_OFF", "Las apuestas están desactivadas en esta partida");
  const s = clone(requireQuestionPhase(state));
  const c = s.current!;
  if (c.answeringPlayerId !== input.playerId) fail("NOT_ANSWERER", "Solo quien responde puede apostar");
  if (c.status !== "answering" && c.status !== "steal_answering") fail("NOT_ANSWERER", "Nadie está respondiendo");
  const p = findPlayer(s, input.playerId);
  const amount = Math.floor(input.amount);
  if (!Number.isFinite(amount) || amount < 0 || amount > p.score) fail("BAD_BET", "Apuesta inválida");
  c.bet = amount > 0 ? { playerId: p.id, amount } : null;
  if (amount > 0) pushEvent(s, "info", `${p.name} apuesta ${amount} puntos.`);
  return touch(s);
}

// ---------------------------------------------------------------------------
// Rondas y final
// ---------------------------------------------------------------------------

/** Pasa a la siguiente ronda o a la gran final. */
export function nextRound(state: GameState, availableCategoryIds: number[]): GameState {
  if (state.phase !== "round_end") fail("INVALID_PHASE", "La ronda no ha terminado");
  const s = clone(state);
  if (s.round >= s.settings.rounds) return touch(beginFinale(s));
  s.round += 1;
  s.turnsThisRound = 0;
  s.usedCategoriesThisRound = [];
  s.roundCategories = [];
  s.roundLightning = s.settings.lightningLastRound && s.round === s.settings.rounds;
  if (s.roundLightning) pushEvent(s, "round", "¡RONDA RELÁMPAGO! Menos tiempo, puntos dobles.");
  enterDrawing(s, availableCategoryIds, false);
  return touch(s);
}

function beginFinale(s: GameState): GameState {
  const ranked = rankedPlayers(s);
  const top = ranked[0]?.score ?? 0;
  const leaders = ranked.filter(p => p.score === top);
  if (leaders.length > 1) {
    s.phase = "tiebreak";
    s.current = null;
    s.tiebreak = {
      candidates: leaders.map(p => p.id),
      originalCandidates: leaders.map(p => p.id),
      eliminated: [],
      currentIdx: 0,
      round: 1,
      attempts: [],
      needsQuestion: true,
    };
    pushEvent(s, "round", `¡EMPATE EN LA CIMA! Desempate entre ${leaders.map(l => l.name).join(", ")}.`);
    return s;
  }
  s.phase = "finished";
  s.status = "finished";
  s.winnerIds = leaders.map(p => p.id);
  s.finishedAt = Date.now();
  pushEvent(s, "win", `¡${leaders[0]?.name ?? "Nadie"} es CAMPEÓN de EL CLUB DE LA PELEA!`);
  return s;
}

/** Carga la pregunta de desempate preparada por el servidor. */
export function loadTiebreakQuestion(state: GameState, question: QuestionSnapshot): GameState {
  if (state.phase !== "tiebreak" || !state.tiebreak) fail("INVALID_PHASE", "No hay desempate");
  const s = clone(state);
  const t = s.tiebreak!;
  const p = findPlayer(s, t.candidates[t.currentIdx]);
  s.usedQuestionIds = [...s.usedQuestionIds, question.id];
  s.current = {
    question,
    status: "answering",
    answeringPlayerId: p.id,
    participants: [],
    stealCount: 0,
    timer: buildTimer("answer", s.settings.timeSeconds),
    eliminatedOptions: [],
    multiplier: 1,
    doubled: false,
    doubledBy: null,
    bet: null,
    frozenTargetId: null,
    changedCount: 0,
    attempts: [],
    result: null,
    resolvedAt: null,
    timeoutReason: null,
  };
  t.needsQuestion = false;
  return touch(s);
}

export function tiebreakCurrentPlayer(state: GameState): Player | null {
  const t = state.tiebreak;
  if (!t) return null;
  return state.players.find(p => p.id === t.candidates[t.currentIdx]) ?? null;
}

/** Valida la respuesta de desempate del candidato actual. */
export function resolveTiebreak(state: GameState, correct: boolean): GameState {
  if (state.phase !== "tiebreak" || !state.tiebreak || !state.current) fail("INVALID_PHASE", "No hay desempate activo");
  const s = clone(state);
  const t = s.tiebreak!;
  const c = s.current!;
  const playerId = t.candidates[t.currentIdx];
  const p = findPlayer(s, playerId);
  c.attempts = [
    ...c.attempts,
    {
      playerId,
      playerName: p.name,
      correct,
      timedOut: false,
      chosenOption: null,
      stolen: false,
      points: 0,
      basePoints: 0,
      doubled: false,
      bet: 0,
      betWon: null,
      frozen: false,
      at: Date.now(),
    },
  ];
  c.status = "resolved";
  c.timer = null;
  c.answeringPlayerId = null;
  c.result = c.attempts[0];
  c.resolvedAt = Date.now();
  t.attempts = [...t.attempts, { playerId, playerName: p.name, correct, round: t.round }];
  if (!correct) t.eliminated = [...t.eliminated, playerId];
  pushEvent(s, correct ? "correct" : "wrong", `Desempate: ${p.name} ${correct ? "acierta" : "falla"}.`);
  s.current = c;
  return touch(s);
}

/** Tras validar, pasa al siguiente candidato o resuelve el desempate. */
export function tiebreakNext(state: GameState): GameState {
  if (state.phase !== "tiebreak" || !state.tiebreak) fail("INVALID_PHASE", "No hay desempate activo");
  const s = clone(state);
  const t = s.tiebreak!;
  if (s.current && s.current.status !== "resolved") fail("INVALID_PHASE", "La respuesta no ha sido validada");
  s.current = null;
  if (t.currentIdx + 1 < t.candidates.length) {
    t.currentIdx += 1;
    t.needsQuestion = true;
    return touch(s);
  }
  // Fin de la ronda de desempate.
  let survivors = t.candidates.filter(id => !t.eliminated.includes(id));
  if (survivors.length === 0) {
    // Todos fallaron: nueva ronda entre todos.
    survivors = [...t.candidates];
    t.eliminated = [];
    t.round += 1;
    pushEvent(s, "round", "Todos fallaron. Nueva pregunta de desempate.");
  } else if (survivors.length > 1) {
    pushEvent(s, "round", `Pasan al siguiente desempate: ${survivors.map(id => findPlayer(s, id).name).join(", ")}.`);
    t.eliminated = [];
    t.round += 1;
  }
  t.candidates = survivors;
  t.currentIdx = 0;
  if (survivors.length === 1) {
    s.phase = "finished";
    s.status = "finished";
    s.winnerIds = survivors;
    s.finishedAt = Date.now();
    pushEvent(s, "win", `¡${findPlayer(s, survivors[0]).name} gana el desempate y es CAMPEÓN!`);
    return touch(s);
  }
  t.needsQuestion = true;
  return touch(s);
}

/** Desempate por expiración de tiempo. */
export function applyTiebreakTimeout(state: GameState, now = Date.now()): GameState {
  const c = state.current;
  if (state.phase !== "tiebreak" || !c || c.status === "resolved" || !c.timer) return state;
  if (now < c.timer.endsAt + 400) return state;
  return resolveTiebreak(state, false);
}

function touch(s: GameState): GameState {
  s.updatedAt = Date.now();
  return s;
}

export { WILDCARD_IDS };
