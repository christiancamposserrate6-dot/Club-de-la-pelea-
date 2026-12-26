// Prueba E2E del flujo de partida (tablero fijo 5×5) contra el servidor de desarrollo.
// Usa las preguntas DEMO (marcadas como DEMO, no son preguntas reales) y borra las partidas al terminar.
const BASE = process.env.BASE ?? "http://localhost:3000/api/trpc";
async function q(proc, input) {
  const r = await fetch(`${BASE}/${proc}?input=${encodeURIComponent(JSON.stringify({ json: input }))}`);
  const j = await r.json();
  if (j.error) throw new Error(`${proc}: ${j.error.json.message}`);
  return j.result.data.json;
}
async function m(proc, input) {
  const r = await fetch(`${BASE}/${proc}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ json: input }) });
  const j = await r.json();
  if (j.error) throw new Error(`${proc}: ${j.error.json.message}`);
  return j.result.data.json;
}
async function fails(fn, re, msg) {
  try {
    await fn();
  } catch (e) {
    if (!re.test(e.message)) throw new Error(`${msg}: error inesperado «${e.message}»`);
    console.log("✓", msg);
    return;
  }
  throw new Error("FALLO: " + msg);
}
const ok = (c, msg) => { if (!c) throw new Error("FALLO: " + msg); console.log("✓", msg); };

const POINTS = { facil: 100, media: 200, dificil: 300, muy_dificil: 400, experto: 500 };
const settings = {
  mode: "individual", rounds: 2, turnsPerPlayer: 2, timeSeconds: 30, buzzSeconds: 15, answerMode: "turnos",
  wildcards: { enabled: true, uses: { duplicar: 1, eliminar_dos: 1, cambiar: 1, robar: 1, congelar: 1 }, freezeQuestions: 2 },
  bets: { enabled: true }, steal: { enabled: true, points: "mitad", maxSteals: 2 }, lightningLastRound: false, includeDemo: true,
};

// ---------- Partida 1: dos participantes, modo por turnos ----------
let s = await m("game.create", { title: "E2E tablero", settings, participants: [{ name: "Ana", members: [] }, { name: "Beto", members: [] }] });
ok(s.status === "lobby", "partida creada");
const id = s.id;
s = await m("game.start", { id });
const board = s.board;
ok(s.phase === "board" && board.columns.length === 5, "tablero con 5 categorías");
ok(board.cells.length === 25, "25 casillas (5 × 5)");
const withQ = board.cells.filter(c => c.question);
console.log(`  Casillas con pregunta: ${withQ.length}/25 (el resto queda «sin pregunta» hasta cargar más niveles)`);
ok(withQ.length > 0, "cada casilla jugable tiene su pregunta");
ok(withQ.every(c => c.question.categoryId === c.categoryId && c.question.difficulty === c.difficulty), "pregunta conectada a su categoría y nivel");
ok(new Set(withQ.map(c => c.question.id)).size === withQ.length, "sin preguntas duplicadas en el tablero");
const empty = board.cells.find(c => !c.question);
if (empty) await fails(() => m("game.selectCell", { id, cellId: empty.id }), /no tiene pregunta/, "casilla sin pregunta rechazada");

const ana = s.players[0].id, beto = s.players[1].id;
const free = () => s.board.cells.filter(c => c.question && !c.used);
const cellA = free().find(c => c.difficulty === "experto") ?? free()[0];
ok(s.turnOrder[s.turnIndex] === ana, "empieza Ana");
s = await m("game.selectCell", { id, cellId: cellA.id });
ok(s.phase === "question" && s.current.question.id === cellA.question.id, "Ana abre una casilla: su pregunta se carga");
ok(s.current.answeringPlayerId === ana, "responde Ana (dueña del turno)");
await fails(() => m("game.selectCell", { id, cellId: free()[0].id }), /casilla|toca|pregunta/i, "no se abre otra casilla con una pregunta en curso");
s = await m("game.answer", { id, correct: true, chosenOption: null });
ok(s.players[0].score === POINTS[cellA.difficulty], `acierto suma los puntos de la casilla (${cellA.difficulty}: ${POINTS[cellA.difficulty]})`);
s = await m("game.next", { id });
ok(s.phase === "board" && s.turnIndex === 1, "vuelve al tablero y pasa el turno a Beto");
const usedA = s.board.cells.find(c => c.id === cellA.id);
ok(usedA.used && usedA.usedBy === ana, "la casilla usada queda marcada");
await fails(() => m("game.selectCell", { id, cellId: cellA.id }), /ya fue jugada/, "no se puede reabrir una casilla usada");

const cellB = free()[free().length - 1];
s = await m("game.selectCell", { id, cellId: cellB.id });
ok(s.current.answeringPlayerId === beto, "Beto abre su casilla");
s = await m("game.answer", { id, correct: false, chosenOption: null });
ok(s.current.status === "steal_buzz", "fallo de Beto abre robo");
s = await m("game.buzz", { id, playerId: ana });
s = await m("game.answer", { id, correct: true, chosenOption: null });
const half = Math.round(POINTS[cellB.difficulty] / 2);
ok(s.players[0].score === POINTS[cellA.difficulty] + half, `robo a mitad de puntos: Ana total ${s.players[0].score}`);
ok(s.players[1].score === 0, "quien falla no suma");
s = await m("game.next", { id });

// Turnos 3 y 4 (turnsPerPlayer = 2): se juegan sin abrir robo.
const before = s.players.map(p => p.score);
const c3 = free()[1];
s = await m("game.selectCell", { id, cellId: c3.id });
ok(s.current.answeringPlayerId === ana, "turno 3 vuelve a Ana");
s = await m("game.answer", { id, correct: true, chosenOption: null });
s = await m("game.next", { id });
const c4 = free()[2];
s = await m("game.selectCell", { id, cellId: c4.id });
ok(s.current.answeringPlayerId === beto, "turno 4 es de Beto");
s = await m("game.answer", { id, correct: true, chosenOption: null });
s = await m("game.next", { id });
ok(s.phase === "round_end", "tras completar los turnos se cierra la ronda 1");
ok(s.players[0].score === before[0] + POINTS[c3.difficulty], "puntuaciones correctas al cerrar la ronda");
ok(s.players[1].score === POINTS[c4.difficulty], "Beto suma su casilla");
const usedIds = new Set(s.usedQuestionIds);

// Ronda 2: tablero nuevo sin repetir preguntas usadas.
s = await m("game.nextRound", { id });
ok(s.phase === "board" && s.round === 2 && s.turnsThisRound === 0, "abre el tablero de la ronda 2");
ok(s.board.cells.filter(c => c.question).every(c => !usedIds.has(c.question.id)), "la ronda 2 no repite preguntas usadas");
ok(s.board.cells.every(c => !c.used), "casillas de la ronda 2 todas disponibles");

// ---------- Partida 2: pulsadores + temporizador ----------
let s2 = await m("game.create", { title: "E2E timeout", settings: { ...settings, rounds: 1, answerMode: "pulsadores", timeSeconds: 6, buzzSeconds: 4 }, participants: [{ name: "Uno", members: [] }, { name: "Dos", members: [] }] });
s2 = await m("game.start", { id: s2.id });
s2 = await m("game.selectCell", { id: s2.id, cellId: s2.board.cells.find(c => c.question).id });
ok(s2.current.status === "buzz", "modo pulsadores: espera pulsación");
await new Promise(r => setTimeout(r, 5000));
s2 = await q("game.get", { id: s2.id });
ok(s2.current.status === "resolved", "temporizador vencido sin pulsar: pregunta desierta");

const view = await q("game.get", { id });
ok(view.phase === s.phase && view.board.cells.length === 25, "TV ve el mismo tablero");
const list = await q("game.list", {});
ok(list.find(g => g.id === id), "aparece en continuar partida");

await m("game.remove", { id: s2.id });
await m("game.remove", { id });
ok(true, "partidas de prueba eliminadas");
