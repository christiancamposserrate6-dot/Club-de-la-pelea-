// Prueba E2E del flujo de partida contra el servidor de desarrollo.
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
const ok = (c, msg) => { if (!c) throw new Error("FALLO: " + msg); console.log("✓", msg); };

const settings = {
  mode: "individual", rounds: 1, timeSeconds: 30, buzzSeconds: 15, categorySelection: "jugadores", answerMode: "pulsadores",
  wildcards: { enabled: true, uses: { duplicar: 1, eliminar_dos: 1, cambiar: 1, robar: 1, congelar: 1 }, freezeQuestions: 2 },
  bets: { enabled: true }, steal: { enabled: true, points: "mitad", maxSteals: 2 }, lightningLastRound: false, includeDemo: true,
};

let s = await m("game.create", { title: "E2E", settings, participants: [{ name: "Ana", members: [] }, { name: "Beto", members: [] }] });
ok(s.phase === "drawing" && s.status === "lobby", "partida creada");
const id = s.id;
s = await m("game.start", { id });
ok(s.round === 1 && s.phase === "drawing" && s.roundCategories.length === 5, "iniciada, 5 categorías sorteadas");
s = await m("game.finishDrawing", { id });
ok(s.phase === "select_category", "fase de selección");
const cat = s.roundCategories[0];
s = await m("game.selectCategory", { id, categoryId: cat });
ok(s.phase === "question" && s.current.status === "buzz", "pregunta cargada");
const q0 = s.current.question;
console.log("  Pregunta:", q0.prompt, "|", q0.options.join(" / "), "| correcta:", q0.correctAnswer);
const ana = s.players[0].id, beto = s.players[1].id;
s = await m("game.buzz", { id, playerId: ana });
ok(s.current.status === "answering" && s.current.answeringPlayerId === ana, "Ana pulsa primero");
try { await m("game.buzz", { id, playerId: beto }); throw new Error("debió fallar"); } catch (e) { ok(/No está abierta|ya tomó/.test(e.message), "segundo pulsador rechazado"); }
const correctIdx = q0.options.findIndex(o => o.toLowerCase() === q0.correctAnswer.toLowerCase());
const wrongIdx = correctIdx === 0 ? 1 : 0;
s = await m("game.answer", { id, correct: false, chosenOption: wrongIdx });
ok(s.current.status === "steal_buzz", "fallo abre robo");
s = await m("game.buzz", { id, playerId: beto });
ok(s.current.status === "steal_answering", "Beto roba");
s = await m("game.wildcard", { id, playerId: beto, wildcard: "duplicar" });
s = await m("game.answer", { id, correct: true, chosenOption: correctIdx < 0 ? null : correctIdx });
ok(s.current.status === "resolved", "pregunta resuelta");
const scorer = s.players.find(p => p.score > 0);
ok(scorer && scorer.id === beto && scorer.wildcards.duplicar === 0, `puntos del robo con x2 (mitad×2): ${scorer?.score}`);
s = await m("game.next", { id });
ok(s.turnIndex === 1, "turno avanza");
s = await m("game.selectCategory", { id, categoryId: s.roundCategories[0] });
s = await m("game.buzz", { id, playerId: ana });
s = await m("game.answer", { id, correct: false, chosenOption: null });
ok(s.current.status === "steal_buzz", "turno 2: fallo de Ana abre robo para Beto");
s = await m("game.buzz", { id, playerId: beto });
s = await m("game.answer", { id, correct: false, chosenOption: null });
ok(s.current.status === "resolved", "ambos fallaron: sin más robos posibles");
s = await m("game.next", { id });
ok(s.phase === "round_end", "fin de ronda");
s = await m("game.nextRound", { id });
ok(s.phase === "finished" || s.phase === "tiebreak", `final: ${s.phase}`);
const view = await q("game.get", { id });
ok(view.phase === s.phase, "TV ve el mismo estado");
const list = await q("game.list", {});
ok(list.find(g => g.id === id), "aparece en continuar partida");

// Temporizador: jugador con tiempo corto.
let s2 = await m("game.create", { title: "Timeout", settings: { ...settings, timeSeconds: 6, buzzSeconds: 4 }, participants: [{ name: "Uno", members: [] }, { name: "Dos", members: [] }] });
s2 = await m("game.start", { id: s2.id });
s2 = await m("game.finishDrawing", { id: s2.id });
s2 = await m("game.selectCategory", { id: s2.id, categoryId: s2.roundCategories[0] });
await new Promise(r => setTimeout(r, 5000));
s2 = await q("game.get", { id: s2.id });
ok(s2.current.status === "resolved", "temporizador vencido sin pulsar: pregunta desierta");
await m("game.remove", { id: s2.id });
await m("game.remove", { id });
ok(true, "partidas de prueba eliminadas");
