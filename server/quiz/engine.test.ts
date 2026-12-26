import { describe, expect, it } from "vitest";
import * as e from "../../shared/quiz/engine";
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

const AVAIL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function setup(settings: Partial<GameSettings> = {}, names = ["Ana", "Beto", "Caro"]) {
  let s = e.createGame({
    id: "g1",
    code: "ABC123",
    settings: defaultSettings({ steal: { enabled: false, points: "completos", maxSteals: 1 }, ...settings }),
    participants: names.map(n => ({ name: n })),
  });
  s = e.startGame(s, AVAIL);
  s = e.finishDrawing(s);
  return s;
}

function pickFirst(s: ReturnType<typeof setup>, question = q()) {
  return e.selectCategory(s, s.roundCategories[0], question);
}

describe("flujo básico de partida", () => {
  it("sortea cinco categorías distintas y no las repite", () => {
    const s = setup();
    expect(s.roundCategories).toHaveLength(5);
    expect(new Set(s.roundCategories).size).toBe(5);
    expect(s.phase).toBe("select_category");
    expect(s.turnOrder[0]).toBe(s.players[0].id);
  });

  it("pulsadores: el primero que pulsa responde; acierta y suma", () => {
    let s = pickFirst(setup());
    expect(s.current?.status).toBe("buzz");
    s = e.buzz(s, s.players[1].id);
    expect(s.current?.answeringPlayerId).toBe(s.players[1].id);
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[1].score).toBe(200);
    expect(s.current?.status).toBe("resolved");
  });

  it("robo: tras fallar, otro pulsa y responde con mitad de puntos", () => {
    let s = pickFirst(setup({ steal: { enabled: true, points: "mitad", maxSteals: 2 } }));
    s = e.buzz(s, s.players[0].id);
    s = e.resolveAnswer(s, { correct: false, chosenOption: 0 });
    expect(s.current?.status).toBe("steal_buzz");
    expect(() => e.buzz(s, s.players[0].id)).toThrowError(/participó/);
    s = e.buzz(s, s.players[2].id);
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[2].score).toBe(100);
    expect(s.current?.status).toBe("resolved");
  });

  it("robo desactivado termina la pregunta", () => {
    let s = pickFirst(setup({ steal: { enabled: false, points: "completos", maxSteals: 1 } }));
    s = e.buzz(s, s.players[0].id);
    s = e.resolveAnswer(s, { correct: false, chosenOption: 0 });
    expect(s.current?.status).toBe("resolved");
  });

  it("turnos: el dueño del turno responde directamente y el turno rota", () => {
    let s = pickFirst(setup({ answerMode: "turnos" }));
    expect(s.current?.status).toBe("answering");
    expect(s.current?.answeringPlayerId).toBe(s.players[0].id);
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    s = e.continueAfterQuestion(s, AVAIL);
    expect(s.turnIndex).toBe(1);
    s = pickFirst(s, q({ categoryId: s.roundCategories[0] }));
    expect(s.current?.answeringPlayerId).toBe(s.players[1].id);
  });

  it("avanza turnos, vuelve a sortear al agotar las cinco y cierra la ronda", () => {
    let s = setup({ rounds: 3 });
    const catsUsed: number[] = [];
    for (let i = 0; i < 9; i++) {
      expect(s.phase).toBe("select_category");
      const cat = s.roundCategories[0];
      catsUsed.push(cat);
      s = e.selectCategory(s, cat, q({ categoryId: cat }));
      s = e.resolveAnswer(e.buzz(s, s.players[i % 3].id), { correct: false, chosenOption: 0 });
      s = e.continueAfterQuestion(s, AVAIL);
      if (i === 2) expect(s.phase).toBe("round_end");
      if (s.phase === "round_end" && s.round < 3) s = e.nextRound(s, AVAIL);
      if (s.phase === "drawing") {
        expect(s.roundCategories).toHaveLength(5);
        s = e.finishDrawing(s);
      }
    }
    expect(s.phase).toBe("round_end");
    expect(s.round).toBe(3);
  });

  it("no permite repetir pregunta en la partida", () => {
    let s = pickFirst(setup());
    const used = s.usedQuestionIds[0];
    s = e.continueAfterQuestion(e.resolveAnswer(e.buzz(s, s.players[0].id), { correct: false, chosenOption: 0 }), AVAIL);
    const same = { ...q(), id: used, uid: "x" };
    expect(() => e.selectCategory(s, s.roundCategories[0], same)).toThrowError(/ya se usó/);
  });
});

describe("temporizador", () => {
  it("al vencer sin respuesta, nadie suma", () => {
    let s = pickFirst(setup({ buzzSeconds: 5 }));
    s = e.applyTimeout(s, s.current!.timer!.endsAt + 1000);
    expect(s.current?.status).toBe("resolved");
    expect(s.players.every(p => p.score === 0)).toBe(true);
  });
  it("al vencer respondiendo cuenta como fallo", () => {
    let s = pickFirst(setup({ timeSeconds: 5, steal: { enabled: false, points: "completos", maxSteals: 1 } }));
    s = e.buzz(s, s.players[2].id);
    s = e.applyTimeout(s, s.current!.timer!.endsAt + 1000);
    expect(s.current?.attempts[0]).toMatchObject({ timedOut: true, correct: false, playerId: s.players[2].id });
  });
});

describe("comodines, apuestas y multiplicadores", () => {
  it("duplicar puntos", () => {
    let s = pickFirst(setup());
    s = e.buzz(s, s.players[0].id);
    s = e.useWildcard(s, { playerId: s.players[0].id, wildcard: "duplicar" });
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[0].score).toBe(400);
    expect(s.players[0].wildcards.duplicar).toBe(0);
  });

  it("eliminar dos deja la correcta y una incorrecta", () => {
    let s = pickFirst(setup());
    s = e.buzz(s, s.players[0].id);
    s = e.useWildcard(s, { playerId: s.players[0].id, wildcard: "eliminar_dos" });
    const el = s.current!.eliminatedOptions;
    expect(el).toHaveLength(2);
    expect(el).not.toContain(1);
  });

  it("cambiar pregunta reemplaza y marca la usada", () => {
    let s = pickFirst(setup());
    const first = s.current!.question.id;
    const nq = q({ categoryId: s.current!.question.categoryId });
    s = e.useWildcard(s, { playerId: s.turnOrder[0], wildcard: "cambiar", newQuestion: nq });
    expect(s.current!.question.id).toBe(nq.id);
    expect(s.usedQuestionIds).toContain(first);
  });

  it("robar toma la palabra", () => {
    let s = pickFirst(setup());
    s = e.useWildcard(s, { playerId: s.players[1].id, wildcard: "robar" });
    expect(s.current!.answeringPlayerId).toBe(s.players[1].id);
    expect(s.current!.status).toBe("answering");
  });

  it("congelar anula los puntos del rival durante N preguntas", () => {
    let s = pickFirst(setup({ wildcards: { enabled: true, uses: { duplicar: 1, eliminar_dos: 1, cambiar: 1, robar: 1, congelar: 2 }, freezeQuestions: 2 } }));
    s = e.buzz(s, s.players[0].id);
    s = e.useWildcard(s, { playerId: s.players[0].id, wildcard: "congelar", targetId: s.players[1].id });
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[0].score).toBe(200);
    expect(s.players[1].freezeRemaining).toBe(2);
    // Beto responde y acierta, pero está congelado.
    s = e.continueAfterQuestion(s, AVAIL);
    const cat = s.roundCategories[0];
    s = e.selectCategory(s, cat, q({ categoryId: cat }));
    s = e.resolveAnswer(e.buzz(s, s.players[1].id), { correct: true, chosenOption: 1 });
    expect(s.players[1].score).toBe(0);
    expect(s.current!.attempts[0].frozen).toBe(true);
  });

  it("apuesta: gana si acierta y pierde si falla", () => {
    let s = pickFirst(setup({ steal: { enabled: false, points: "completos", maxSteals: 1 } }));
    s = e.buzz(s, s.players[0].id);
    // Ana tiene 0 puntos, no puede apostar más que su marcador.
    expect(() => e.placeBet(s, { playerId: s.players[0].id, amount: 50 })).toThrowError(/inválida/);
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[0].score).toBe(200);
    // Segunda: apuesta 100 y falla.
    s = e.continueAfterQuestion(s, AVAIL);
    const cat = s.roundCategories[0];
    s = e.selectCategory(s, cat, q({ categoryId: cat }));
    s = e.buzz(s, s.players[0].id);
    s = e.placeBet(s, { playerId: s.players[0].id, amount: 100 });
    s = e.resolveAnswer(s, { correct: false, chosenOption: 0 });
    expect(s.players[0].score).toBe(100);
  });

  it("ronda relámpago: mitad de tiempo y puntos dobles", () => {
    let s = pickFirst(setup({ rounds: 2, lightningLastRound: true, timeSeconds: 30 }));
    s = e.resolveAnswer(e.buzz(s, s.players[0].id), { correct: true, chosenOption: 1 });
    s = e.continueAfterQuestion(s, AVAIL);
    s = { ...s, phase: "round_end", current: null, round: 1, turnsThisRound: s.turnOrder.length };
    s = e.nextRound(s, AVAIL);
    expect(s.round).toBe(2);
    expect(s.roundLightning).toBe(true);
    s = e.finishDrawing(s);
    s = e.selectCategory(s, s.roundCategories[0], q({ categoryId: s.roundCategories[0] }));
    expect(s.current!.timer!.durationMs).toBe(8000);
    expect(s.current!.multiplier).toBe(2);
    s = e.buzz(s, s.players[1].id);
    expect(s.current!.timer!.durationMs).toBe(15000);
    s = e.resolveAnswer(s, { correct: true, chosenOption: 1 });
    expect(s.players[1].score).toBe(400);
  });

  it("pregunta especial con multiplicador 2", () => {
    let s = pickFirst(setup(), q({ multiplier: 2 }));
    s = e.resolveAnswer(e.buzz(s, s.players[0].id), { correct: true, chosenOption: 1 });
    expect(s.players[0].score).toBe(400);
  });
});

describe("gran final y desempate", () => {
  it("termina con ganador único", () => {
    let s = pickFirst(setup({ rounds: 1 }));
    s = e.resolveAnswer(e.buzz(s, s.players[0].id), { correct: true, chosenOption: 1 });
    s = e.continueAfterQuestion(s, AVAIL);
    s = pickFirst(s, q({ categoryId: s.roundCategories[0] }));
    s = e.continueAfterQuestion(e.resolveAnswer(e.buzz(s, s.players[1].id), { correct: false, chosenOption: 0 }), AVAIL);
    s = pickFirst(s, q({ categoryId: s.roundCategories[0] }));
    s = e.continueAfterQuestion(e.resolveAnswer(e.buzz(s, s.players[2].id), { correct: false, chosenOption: 0 }), AVAIL);
    expect(s.phase).toBe("round_end");
    s = e.nextRound(s, AVAIL);
    expect(s.phase).toBe("finished");
    expect(s.winnerIds).toEqual([s.players[0].id]);
  });

  it("empate: desempate súbito hasta un ganador", () => {
    let s = pickFirst(setup({ rounds: 1 }));
    s = e.resolveAnswer(e.buzz(s, s.players[0].id), { correct: true, chosenOption: 1 });
    s = e.continueAfterQuestion(s, AVAIL);
    s = pickFirst(s, q({ categoryId: s.roundCategories[0] }));
    s = e.resolveAnswer(e.buzz(s, s.players[1].id), { correct: true, chosenOption: 1 });
    s = e.continueAfterQuestion(s, AVAIL);
    s = e.selectCategory(s, s.roundCategories[0], q({ categoryId: s.roundCategories[0] }));
    s = e.continueAfterQuestion(e.resolveAnswer(e.buzz(s, s.players[2].id), { correct: false, chosenOption: 0 }), AVAIL);
    expect(s.phase).toBe("round_end");
    s = e.nextRound(s, AVAIL);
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
