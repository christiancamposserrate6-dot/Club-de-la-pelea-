// Tipos del dominio de EL CLUB DE LA PELEA. Compartidos por cliente y servidor.

export type Difficulty = "facil" | "media" | "dificil" | "muy_dificil" | "experto";
export type QuestionType = "multiple" | "verdadero_falso" | "abierta" | "visual";

export const DIFFICULTIES: Difficulty[] = ["facil", "media", "dificil", "muy_dificil", "experto"];

/** Orden de filas del tablero (de arriba hacia abajo: menos a más puntos). */
export const BOARD_ROWS: Difficulty[] = ["facil", "media", "dificil", "muy_dificil", "experto"];

export const DIFFICULTY_POINTS: Record<Difficulty, number> = {
  facil: 100,
  media: 200,
  dificil: 300,
  muy_dificil: 400,
  experto: 500,
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  facil: "Fácil",
  media: "Media",
  dificil: "Difícil",
  muy_dificil: "Muy difícil",
  experto: "Experto",
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple: "Opción múltiple",
  verdadero_falso: "Verdadero o falso",
  abierta: "Respuesta abierta",
  visual: "Visual",
};

export const WILDCARD_IDS = ["duplicar", "eliminar_dos", "cambiar", "robar", "congelar"] as const;
export type WildcardId = (typeof WILDCARD_IDS)[number];

export const WILDCARD_INFO: Record<
  WildcardId,
  { name: string; short: string; description: string; target: "self" | "rival" | "none" }
> = {
  duplicar: {
    name: "Duplicar puntos",
    short: "x2",
    description: "Duplica los puntos de tu respuesta actual.",
    target: "none",
  },
  eliminar_dos: {
    name: "Eliminar dos",
    short: "50/50",
    description: "Elimina dos alternativas incorrectas.",
    target: "none",
  },
  cambiar: {
    name: "Cambiar pregunta",
    short: "Cambiar",
    description: "Cambia tu pregunta por otra de la misma categoría.",
    target: "none",
  },
  robar: {
    name: "Robar pregunta",
    short: "Robar",
    description: "Toma el derecho a responder esta pregunta.",
    target: "none",
  },
  congelar: {
    name: "Congelar rival",
    short: "Congelar",
    description: "El rival elegido no suma puntos durante varias preguntas.",
    target: "rival",
  },
};

export type Mode = "individual" | "equipos";
export type AnswerMode = "pulsadores" | "turnos";
export type StealPoints = "completos" | "mitad";
export type CategoryMode = "manual" | "automatic";

export interface WildcardSettings {
  enabled: boolean;
  uses: Record<WildcardId, number>;
  freezeQuestions: number;
}

export interface GameSettings {
  mode: Mode;
  rounds: number;
  /** Cómo se definen las cinco columnas de cada ronda. */
  categoryMode: CategoryMode;
  /** Categorías elegidas manualmente, indexadas desde la ronda 1. */
  roundCategories: number[][];
  timeSeconds: number;
  buzzSeconds: number;
  /** Turnos de cada participante en cada ronda (el tablero puede agotarse antes). */
  turnsPerPlayer: number;
  answerMode: AnswerMode;
  wildcards: WildcardSettings;
  bets: { enabled: boolean };
  steal: { enabled: boolean; points: StealPoints; maxSteals: number };
  lightningLastRound: boolean;
  includeDemo: boolean;
}

export const DEFAULT_WILDCARD_USES: Record<WildcardId, number> = {
  duplicar: 1,
  eliminar_dos: 1,
  cambiar: 1,
  robar: 1,
  congelar: 1,
};

export function defaultSettings(overrides: Partial<GameSettings> = {}): GameSettings {
  return {
    mode: "individual",
    rounds: 5,
    categoryMode: "automatic",
    roundCategories: [],
    timeSeconds: 30,
    buzzSeconds: 15,
    turnsPerPlayer: 5,
    answerMode: "pulsadores",
    wildcards: { enabled: true, uses: { ...DEFAULT_WILDCARD_USES }, freezeQuestions: 2 },
    bets: { enabled: true },
    steal: { enabled: true, points: "completos", maxSteals: 2 },
    lightningLastRound: false,
    includeDemo: true,
    ...overrides,
  };
}

export interface Player {
  id: string;
  name: string;
  members: string[];
  score: number;
  wildcards: Record<WildcardId, number>;
  freezeRemaining: number;
  freezeGrantedAtTurn: number;
  wildcardsUsed: WildcardId[];
}

export interface QuestionSnapshot {
  id: number;
  uid: string;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  categoryColor: string;
  difficulty: Difficulty;
  type: QuestionType;
  prompt: string;
  correctAnswer: string;
  options: string[];
  explanation: string | null;
  source: string | null;
  imageUrl: string | null;
  multiplier: number;
  isDemo: boolean;
}

export interface QuestionTimer {
  kind: "buzz" | "answer";
  startedAt: number;
  endsAt: number;
  durationMs: number;
}

export interface QuestionAttempt {
  playerId: string;
  playerName: string;
  correct: boolean;
  timedOut: boolean;
  chosenOption: number | null;
  stolen: boolean;
  points: number;
  basePoints: number;
  doubled: boolean;
  bet: number;
  betWon: boolean | null;
  frozen: boolean;
  at: number;
}

export type CurrentStatus = "buzz" | "answering" | "steal_buzz" | "steal_answering" | "resolved";

export interface CurrentQuestion {
  cellId: string;
  question: QuestionSnapshot;
  status: CurrentStatus;
  answeringPlayerId: string | null;
  participants: string[];
  stealCount: number;
  timer: QuestionTimer | null;
  eliminatedOptions: number[];
  multiplier: number;
  doubled: boolean;
  doubledBy: string | null;
  bet: { playerId: string; amount: number } | null;
  frozenTargetId: string | null;
  changedCount: number;
  attempts: QuestionAttempt[];
  result: QuestionAttempt | null;
  resolvedAt: number | null;
  timeoutReason: "nadie" | null;
}

export type Phase = "board" | "question" | "round_end" | "tiebreak" | "finished";

export interface GameEvent {
  id: string;
  at: number;
  kind: "info" | "correct" | "wrong" | "steal" | "wildcard" | "freeze" | "round" | "win";
  text: string;
}

export interface TiebreakState {
  candidates: string[];
  originalCandidates: string[];
  eliminated: string[];
  currentIdx: number;
  round: number;
  attempts: { playerId: string; playerName: string; correct: boolean; round: number }[];
  needsQuestion: boolean;
}

export interface BoardColumn {
  categoryId: number;
  name: string;
  color: string;
}

/** Una casilla del tablero fijo. `question` es null si el banco no tiene preguntas de esa dificultad. */
export interface BoardCell {
  id: string;
  categoryId: number;
  difficulty: Difficulty;
  question: QuestionSnapshot | null;
  used: boolean;
  usedBy: string | null;
  openedAt: number | null;
}

export interface GameBoard {
  round: number;
  columns: BoardColumn[];
  cells: BoardCell[];
}

export interface GameState {
  id: string;
  code: string;
  title: string;
  status: "lobby" | "playing" | "finished";
  settings: GameSettings;
  players: Player[];
  turnOrder: string[];
  turnIndex: number;
  round: number;
  /** Historial de columnas materializadas por ronda; evita repetir en sorteos automáticos. */
  categoryHistory: number[][];
  turnCounter: number;
  turnsThisRound: number;
  usedQuestionIds: number[];
  board: GameBoard | null;
  roundLightning: boolean;
  phase: Phase;
  current: CurrentQuestion | null;
  tiebreak: TiebreakState | null;
  winnerIds: string[];
  events: GameEvent[];
  createdAt: number;
  updatedAt: number;
  finishedAt: number | null;
}

export interface GameSummary {
  id: string;
  code: string;
  title: string;
  status: GameState["status"];
  mode: Mode;
  players: number;
  round: number;
  rounds: number;
  updatedAt: number;
  winnerNames: string[];
}
