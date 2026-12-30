import { describe, expect, it } from "vitest";
import * as e from "../../shared/quiz/engine";
import { chooseAutomaticCategoryIds } from "../../shared/quiz/categorySelection";
import { defaultSettings, type GameSettings, type QuestionSnapshot } from "../../shared/quiz/types";

let qid = 1000;
function q(overrides: Partial<QuestionSnapshot> = {}): QuestionSnapshot {
  qid++;
  return {
    id: qid,
    uid: "q" + qid,
    categoryId: 1,
    categoryName: "Fútbol",
    categorySlug: "futbol",
    categoryColor: "#E63946",
    difficulty: "media",
    type: "multiple",
    prompt: "¿Pregunta?",
    correctAnswer: "B",
    options: ["A", "B", "C", "D"],
    explanation: null,
    source: "test",
    imageUrl: null,
    multiplier: 1,
    isDemo: false,
    ...overrides,
  };
}

const ROWS = ["facil", "media", "dificil", "muy_dificil", "experto"] as const;

/** Tablero de prueba: 5 categorías × 5 dificultades, cada casilla con su propia pregunta. */
function board(round = 1, cats = [1, 2, 3, 4, 5]) {
  return {
    round,
    columns: cats.map(id => ({ categoryId: id, name: "Cat " + id, color: "#C8102E" })),
    cells: cats.flatMap(cat =>
      ROWS.map(d => ({
        id: `${cat}-${d}`,
        categoryId: cat,
        difficulty: d,
        question: q({ categoryId: cat, categoryName: "Cat " + cat, difficulty: d }),
        used: false,
        usedBy: null,
        openedAt: null,
      })),
    ),
  };
}

function setup(settings: Partial<GameSettings> = {}, names = ["Ana", "Beto", "Caro"]) {
  let s = e.createGame({
    id: "g1",
    code: "ABC123",
    settings: defaultSettings({ steal: { enabled: false, points: "completos", maxSteals: 1 }, ...settings }),
    participants: names.map(n => ({ name: n })),
  });
  s = e.startGame(s, board());
  return s;
}

type S = ReturnType<typeof setup>;

function firstFree(s: S) {
  const c = s.board!.cells.find(c => c.question && !c.used);
  if (!c) throw new Error("sin casillas");
  return c;
}

/** Abre la primera casilla libre (o la indicada) con una pregunta concreta si se pasa. */
function open(s: S, question?: QuestionSnapshot, cellId?: string) {
  const target = structuredClone(s);
  const cell = (cellId ? target.board!.cells.find(c => c.id === cellId) : undefined) ?? firstFree(target);
  if (question) cell.question = question;
  return e.selectCell(target, cell.id);
}

const next = (s: S) => e.continueAfterQuestion(s);

describe("tablero fijo 5×5", () => {
  it("valida cinco categorías manuales por cada ronda y rechaza configuraciones incompletas", () => {
    expect(() => e.validateCategorySettings(defaultSettings({ categoryMode: "manual", rounds: 2, roundCategories: [[1, 2, 3, 4, 5], [6, 7, 8, 9, 10]] }))).not.toThrow();
    expect(() => e.validateCategorySettings(defaultSettings({ categoryMode: "manual", rounds: 2, roundCategories: [[1, 2, 3, 4, 5]] }))).toThrow(/ronda 2/);
  });

  it("sortea cinco categorías distintas y agota las nuevas antes de reutilizar", () => {
    const first = chooseAutomaticCategoryIds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [], () => 0.2);
    expect(first).toHaveLength(5);
    expect(new Set(first).size).toBe(5);
    const second = chooseAutomaticCategoryIds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [first], () => 0.7);
    expect(second.some(id => !first.includes(id))).toBe(true);
  });

  it("construye 25 casillas (5 categorías × 5 dificultades) y empieza con el primer turno", () => {
    const s = setup();
    expect(s.phase).toBe("board");
    expect(s.board!.columns).toHaveLength(5);
    expect(s.board!.cells).toHaveLength(25);
    expect(new Set(s.board!.cells.map(c => c.question!.id)).size).toBe(25);
    expect(s.board!.cells.map(c => c.difficulty)).toContain("muy_dificil");
    expect(s.turnOrder[0]).toBe(s.players[0].id);
  });

  it("pulsadores: el primero que pulsa responde; acierta y suma puntos de la casilla", () => {
    let s = open(setup(), undefined, "1-experto");
    expect(s.phase).toBe("question");
    expect(s.current?.status).toBe("buzz");
    s = e.buzz(s, s.players[1].id);
    expect(s.current?.answeringPlayerId).toBe(s.players[1].id);
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[1].score).toBe(500);
    expect(s.current?.status).toBe("resolved");
  });

  it("robo: tras fallar, otro pulsa y responde con mitad de puntos", () => {
    let s = open(setup({ steal: { enabled: true, points: "mitad", maxSteals: 2 } }));
    s = e.buzz(s, s.players[0].id);
    s = e.resolveAnswer(s, { correct: false, chosenOption: 0 });
    expect(s.current?.status).toBe("steal_buzz");
    expect(() => e.buzz(s, s.players[0].id)).toThrowError(/participó/);
    s = e.buzz(s, s.players[2].id);
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[2].score).toBe(50); // casilla fácil (100) a mitad
    expect(s.current?.status).toBe("resolved");
  });

  it("robo desactivado termina la pregunta", () => {
    let s = open(setup({ steal: { enabled: false, points: "completos", maxSteals: 1 } }));
    s = e.buzz(s, s.players[0].id);
    s = e.resolveAnswer(s, { correct: false, chosenOption: 0 });
    expect(s.current?.status).toBe("resolved");
  });

  it("al resolver vuelve al tablero, marca la casilla usada y rota el turno", () => {
    let s = open(setup({ answerMode: "turnos" }));
    const id = s.current!.cellId;
    expect(s.current?.status).toBe("answering");
    expect(s.current?.answeringPlayerId).toBe(s.players[0].id);
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    s = next(s);
    expect(s.phase).toBe("board");
    const cell = s.board!.cells.find(c => c.id === id)!;
    expect(cell.used).toBe(true);
    expect(cell.usedBy).toBe(s.players[0].id);
    expect(s.turnIndex).toBe(1);
    s = open(s);
    expect(s.current?.answeringPlayerId).toBe(s.players[1].id);
  });

  it("no permite abrir dos veces la misma casilla ni repetir una pregunta", () => {
    let s = open(setup());
    const id = s.current!.cellId;
    const used = s.current!.question.id;
    s = next(e.resolveAnswer(e.buzz(s, s.players[0].id), { correct: false, chosenOption: 0 }));
    expect(() => e.selectCell(s, id)).toThrowError(/ya fue jugada/);
    // Otra casilla con la misma pregunta (p. ej. comodín «cambiar» en una ronda anterior).
    const other = s.board!.cells.find(c => !c.used && c.id !== id)!;
    const clash = structuredClone(s);
    clash.board!.cells.find(c => c.id === other.id)!.question = { ...other.question!, id: used };
    expect(() => e.selectCell(clash, other.id)).toThrowError(/ya se usó/);
  });

  it("casilla sin pregunta está deshabilitada", () => {
    const s = setup();
    const empty = structuredClone(s);
    const cell = empty.board!.cells[3];
    cell.question = null;
    expect(() => e.selectCell(empty, cell.id)).toThrowError(/no tiene pregunta/);
  });

  it("cierra la ronda al completar los turnos por participante y abre tablero nuevo", () => {
    let s = setup({ rounds: 3, turnsPerPlayer: 1, answerMode: "turnos" });
    for (let i = 0; i < 3; i++) {
      s = open(s);
      s = next(e.resolveAnswer(s, { correct: false, chosenOption: 0 }));
    }
    expect(s.phase).toBe("round_end");
    s = e.nextRound(s, board(2));
    expect(s.round).toBe(2);
    expect(s.phase).toBe("board");
    expect(s.turnsThisRound).toBe(0);
    // Las preguntas de la ronda 1 siguen bloqueadas.
    expect(s.usedQuestionIds).toHaveLength(3);
  });

  it("cierra la ronda cuando se agotan todas las casillas del tablero", () => {
    let s = setup({ rounds: 3, turnsPerPlayer: 20, answerMode: "turnos" });
    for (let i = 0; i < 25; i++) {
      expect(s.phase).toBe("board");
      s = open(s);
      s = next(e.resolveAnswer(s, { correct: false, chosenOption: 0 }));
    }
    expect(s.phase).toBe("round_end");
  });

  it("salta turnos y también cierra la ronda", () => {
    let s = setup({ turnsPerPlayer: 1 });
    s = e.skipTurn(s);
    s = e.skipTurn(s);
    expect(s.phase).toBe("board");
    s = e.skipTurn(s);
    expect(s.phase).toBe("round_end");
  });
});

describe("temporizador", () => {
  it("al vencer sin respuesta, nadie suma", () => {
    let s = open(setup({ buzzSeconds: 5 }));
    s = e.applyTimeout(s, s.current!.timer!.endsAt + 1000);
    expect(s.current?.status).toBe("resolved");
    expect(s.players.every(p => p.score === 0)).toBe(true);
  });
  it("al vencer respondiendo cuenta como fallo", () => {
    let s = open(setup({ timeSeconds: 5, steal: { enabled: false, points: "completos", maxSteals: 1 } }));
    s = e.buzz(s, s.players[2].id);
    s = e.applyTimeout(s, s.current!.timer!.endsAt + 1000);
    expect(s.current?.attempts[0]).toMatchObject({ timedOut: true, correct: false, playerId: s.players[2].id });
  });
});

describe("comodines, apuestas y multiplicadores", () => {
  it("duplicar puntos", () => {
    let s = open(setup());
    s = e.buzz(s, s.players[0].id);
    s = e.useWildcard(s, { playerId: s.players[0].id, wildcard: "duplicar" });
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[0].score).toBe(200); // 100 duplicado
    expect(s.players[0].wildcards.duplicar).toBe(0);
  });

  it("eliminar dos deja la correcta y una incorrecta", () => {
    let s = open(setup());
    s = e.buzz(s, s.players[0].id);
    s = e.useWildcard(s, { playerId: s.players[0].id, wildcard: "eliminar_dos" });
    const el = s.current!.eliminatedOptions;
    expect(el).toHaveLength(2);
    expect(el).not.toContain(1);
  });

  it("cambiar pregunta reemplaza y marca la usada", () => {
    let s = open(setup());
    const first = s.current!.question.id;
    const nq = q({ categoryId: s.current!.question.categoryId });
    s = e.useWildcard(s, { playerId: s.turnOrder[0], wildcard: "cambiar", newQuestion: nq });
    expect(s.current!.question.id).toBe(nq.id);
    expect(s.usedQuestionIds).toContain(first);
  });

  it("robar toma la palabra", () => {
    let s = open(setup());
    s = e.useWildcard(s, { playerId: s.players[1].id, wildcard: "robar" });
    expect(s.current!.answeringPlayerId).toBe(s.players[1].id);
    expect(s.current!.status).toBe("answering");
  });

  it("congelar anula los puntos del rival durante N preguntas", () => {
    let s = open(setup({ wildcards: { enabled: true, uses: { duplicar: 1, eliminar_dos: 1, cambiar: 1, robar: 1, congelar: 2 }, freezeQuestions: 2 } }));
    s = e.buzz(s, s.players[0].id);
    s = e.useWildcard(s, { playerId: s.players[0].id, wildcard: "congelar", targetId: s.players[1].id });
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[0].score).toBe(100);
    expect(s.players[1].freezeRemaining).toBe(2);
    // Beto responde y acierta, pero está congelado.
    s = next(s);
    s = open(s);
    s = e.resolveAnswer(e.buzz(s, s.players[1].id), { correct: true, chosenOption: 1 });
    expect(s.players[1].score).toBe(0);
    expect(s.current!.attempts[0].frozen).toBe(true);
  });

  it("apuesta: gana si acierta y pierde si falla", () => {
    let s = open(setup({ steal: { enabled: false, points: "completos", maxSteals: 1 } }));
    s = e.buzz(s, s.players[0].id);
    // Ana tiene 0 puntos, no puede apostar más que su marcador.
    expect(() => e.placeBet(s, { playerId: s.players[0].id, amount: 50 })).toThrowError(/inválida/);
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[0].score).toBe(100);
    // Segunda: apuesta 100 y falla.
    s = next(s);
    s = open(s);
    s = e.buzz(s, s.players[0].id);
    s = e.placeBet(s, { playerId: s.players[0].id, amount: 100 });
    s = e.resolveAnswer(s, { correct: false, chosenOption: 0 });
    expect(s.players[0].score).toBe(0);
  });

  it("ronda relámpago: mitad de tiempo y puntos dobles", () => {
    let s = open(setup({ rounds: 2, lightningLastRound: true, timeSeconds: 30 }));
    s = e.resolveAnswer(e.buzz(s, s.players[0].id), { correct: true, chosenOption: 1 });
    s = next(s);
    s = { ...s, phase: "round_end", current: null, round: 1, turnsThisRound: 3 };
    s = e.nextRound(s, board(2));
    expect(s.round).toBe(2);
    expect(s.roundLightning).toBe(true);
    s = open(s, undefined, "2-facil");
    expect(s.current!.timer!.durationMs).toBe(8000);
    expect(s.current!.multiplier).toBe(2);
    s = e.buzz(s, s.players[1].id);
    expect(s.current!.timer!.durationMs).toBe(15000);
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[1].score).toBe(200); // fácil (100) × relámpago ×2
  });

  it("pregunta especial con multiplicador 2", () => {
    let s = open(setup(), q({ multiplier: 2 }));
    s = e.resolveAnswer(e.buzz(s, s.players[0].id), { correct: true, chosenOption: 1 });
    expect(s.players[0].score).toBe(400);
  });
});

describe("gran final y desempate", () => {
  it("termina con ganador único", () => {
    let s = open(setup({ rounds: 1, turnsPerPlayer: 1 }));
    s = e.resolveAnswer(e.buzz(s, s.players[0].id), { correct: true, chosenOption: 1 });
    s = next(s);
    s = open(s);
    s = e.continueAfterQuestion(e.resolveAnswer(e.buzz(s, s.players[1].id), { correct: false, chosenOption: 0 }));
    s = open(s);
    s = e.continueAfterQuestion(e.resolveAnswer(e.buzz(s, s.players[2].id), { correct: false, chosenOption: 0 }));
    expect(s.phase).toBe("round_end");
    s = e.nextRound(s, board(2));
    expect(s.phase).toBe("finished");
    expect(s.winnerIds).toEqual([s.players[0].id]);
  });

  it("empate: desempate súbito hasta un ganador", () => {
    let s = open(setup({ rounds: 1, turnsPerPlayer: 1 }));
    s = e.resolveAnswer(e.buzz(s, s.players[0].id), { correct: true, chosenOption: 1 });
    s = next(s);
    s = open(s, undefined, "2-facil");
    s = e.resolveAnswer(e.buzz(s, s.players[1].id), { correct: true, chosenOption: 1 });
    s = next(s);
    s = open(s);
    s = e.continueAfterQuestion(e.resolveAnswer(e.buzz(s, s.players[2].id), { correct: false, chosenOption: 0 }));
    expect(s.phase).toBe("round_end");
    s = e.nextRound(s, board(2));
    expect(s.phase).toBe("tiebreak");
    expect(s.tiebreak!.candidates).toHaveLength(2);
    expect(s.tiebreak!.needsQuestion).toBe(true);
    s = e.loadTiebreakQuestion(s, q({ difficulty: "experto" }));
    s = e.resolveTiebreak(s, true);
    s = e.tiebreakNext(s);
    s = e.loadTiebreakQuestion(s, q({ difficulty: "experto" }));
    s = e.resolveTiebreak(s, false);
    s = e.tiebreakNext(s);
    expect(s.phase).toBe("finished");
    expect(s.winnerIds).toEqual([s.players[0].id]);
  });
});
