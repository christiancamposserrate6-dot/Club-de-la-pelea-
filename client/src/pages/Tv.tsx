import { IMAGES, Logo, StageBackground } from "@/components/brand/Logo";
import { GameBoardView, playableCount, turnsRemainingThisRound } from "@/components/game/Board";
import { Confetti, optionLetter, ScoreStrip, StageTimer } from "@/components/game/Stage";
import { playerById, ranking, useGame, useOnChange } from "@/lib/game";
import { sfx } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { DIFFICULTY_LABELS, DIFFICULTY_POINTS, type GameState } from "@shared/quiz/types";
import { AnimatePresence, motion } from "framer-motion";
import { Snowflake } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "wouter";

export default function Tv() {
  const { id } = useParams<{ id: string }>();
  const game = useGame(id);
  const s = game.data;

  // Sonidos de escena.
  const sceneKey = s ? `${s.phase}-${s.round}-${s.current?.question.id ?? ""}-${s.current?.status ?? ""}-${s.current?.attempts.length ?? 0}-${s.tiebreak?.attempts.length ?? ""}` : "";
  useOnChange(sceneKey, (prev, next) => {
    if (!prev || !s) return;
    if (s.phase === "board") sfx.whoosh();
    if (s.phase === "finished") sfx.win();
    if (s.phase === "tiebreak") sfx.steal();
    const status = s.current?.status;
    if (status === "answering" || status === "steal_answering") sfx.buzz();
    if (status === "steal_buzz") sfx.steal();
    if (status === "resolved") {
      const a = s.current?.attempts.at(-1);
      if (s.phase === "tiebreak") {
        const t = s.tiebreak?.attempts.at(-1);
        t?.correct ? sfx.correct() : sfx.wrong();
      } else if (a) a.correct ? sfx.correct() : sfx.wrong();
      else sfx.wrong();
    }
    void next;
  });

  if (game.isLoading)
    return (
      <div className="stage-bg flex min-h-screen items-center justify-center">
        <div className="font-display text-4xl text-white/40">Cargando…</div>
      </div>
    );
  if (!s)
    return (
      <div className="stage-bg flex min-h-screen flex-col items-center justify-center gap-4">
        <Logo size="lg" />
        <p className="text-white/50">{game.error?.message ?? "Partida no encontrada"}</p>
      </div>
    );

  return (
    <div className="flex min-h-[100svh] flex-col overflow-hidden bg-transparent text-[#F5F1EA]">
      <StageBackground image={s.phase === "finished" ? IMAGES.final : undefined} dim={s.phase === "finished" ? 0.55 : s.phase === "board" ? 0.58 : 0.7} />
      <TvHeader state={s} />
      <main className={cn("relative flex min-h-0 flex-1 items-center justify-center py-2 sm:py-3", s.phase === "board" ? "px-2 sm:px-5" : "px-4 sm:px-10")}>
        <AnimatePresence mode="wait">
          <motion.div
            key={s.status === "finished" ? "finished" : s.phase === "question" ? `q-${s.current?.question.id}` : s.phase}
            initial={{ opacity: 0, y: 30, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -20, filter: "blur(8px)" }}
            transition={{ duration: 0.45 }}
            className="w-full max-w-[116rem]"
          >
            {s.status === "lobby" && <LobbyScreen state={s} />}
            {s.phase === "board" && s.status === "playing" && <BoardScreen state={s} />}
            {s.phase === "question" && s.current && <QuestionScreen state={s} />}
            {s.phase === "round_end" && <StandingsScreen state={s} />}
            {s.phase === "tiebreak" && <TiebreakScreen state={s} />}
            {s.phase === "finished" && <FinalScreen state={s} />}
          </motion.div>
        </AnimatePresence>
      </main>
      {s.status === "playing" && (
        <footer className="relative shrink-0 border-t border-white/10 bg-black/80 px-3 py-2 backdrop-blur sm:px-6 sm:py-2.5">
          <ScoreStrip state={s} big />
        </footer>
      )}
      {s.status === "finished" && <Confetti />}
    </div>
  );
}

function TvHeader({ state }: { state: GameState }) {
  return (
    <header className="relative z-10 flex items-center justify-between px-4 py-3 sm:px-10">
      <Logo size="sm" />
      {state.status !== "lobby" && (
        <div className="flex items-center gap-3 font-condensed uppercase tracking-[0.3em] text-white/60">
          {state.roundLightning && <span className="rounded bg-[#C8102E] px-2 py-0.5 text-white pulse-red">⚡ Relámpago</span>}
          <span>
            Ronda {state.round} / {state.settings.rounds}
          </span>
        </div>
      )}
    </header>
  );
}

function LobbyScreen({ state }: { state: GameState }) {
  return (
    <div className="flex flex-col items-center gap-8 text-center">
      <Logo size="xl" className="flicker" />
      <div className="max-w-5xl">
        <div className="font-condensed text-sm uppercase tracking-[0.4em] text-[#C8102E]">{state.title}</div>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {state.players.map((p, i) => (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3 + i * 0.15 }}
              className="rounded-lg border border-white/10 bg-black/50 px-6 py-4"
            >
              <div className="font-display text-3xl uppercase">{p.name}</div>
              {p.members.length > 0 && <div className="text-xs text-white/50">{p.members.join(" · ")}</div>}
            </motion.div>
          ))}
        </div>
        <p className="mt-8 font-condensed text-lg uppercase tracking-[0.4em] text-white/40 shimmer">Esperando el inicio…</p>
      </div>
    </div>
  );
}

/** Pantalla principal del juego: tablero fijo 5×5 + indicador de turno. */
function BoardScreen({ state }: { state: GameState }) {
  const [showDraw, setShowDraw] = useState(true);
  useEffect(() => {
    setShowDraw(true);
    const timer = window.setTimeout(() => setShowDraw(false), 1900);
    return () => window.clearTimeout(timer);
  }, [state.round]);
  const turn = playerById(state, state.turnOrder[state.turnIndex % state.turnOrder.length]);
  const left = playableCount(state);
  const remaining = Math.min(turnsRemainingThisRound(state), left);
  return (
    <div className="relative flex w-full flex-col gap-2 sm:gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2 px-1 sm:gap-3">
        <div className="flex items-center gap-3 sm:gap-5">
          <motion.div
            animate={{ boxShadow: ["0 0 0px rgba(255,31,61,0.0)", "0 0 30px rgba(255,31,61,0.55)", "0 0 0px rgba(255,31,61,0.0)"] }}
            transition={{ repeat: Infinity, duration: 1.6 }}
            className="rounded-lg border-2 border-[#C8102E] bg-[#C8102E]/20 px-3 py-1.5 sm:px-5 sm:py-2"
          >
            <div className="font-condensed text-[9px] uppercase tracking-[0.4em] text-white/65 sm:text-xs">Turno de</div>
            <div className="font-display text-2xl uppercase leading-none text-[#FF2A47] [text-shadow:0_0_24px_rgba(255,31,61,0.7)] sm:text-5xl lg:text-6xl">{turn?.name ?? "—"}</div>
          </motion.div>
          <div className="font-display text-xl uppercase leading-none sm:text-4xl lg:text-5xl">
            Tablero <span className="gold-text">Ronda {state.round}</span>
          </div>
        </div>
        <div className="font-condensed text-[10px] uppercase tracking-[0.22em] text-white/65 sm:text-sm lg:text-base">
          {left === 0 ? "Tablero agotado" : `${remaining} ${remaining === 1 ? "pregunta restante" : "preguntas restantes"} · ${left} casillas jugables`}
        </div>
      </div>
      <GameBoardView state={state} className="tv-board flex-1" />
      <AnimatePresence>
        {showDraw && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 1.04, y: -12 }}
            transition={{ duration: 0.45 }}
            className="pointer-events-none absolute inset-x-3 top-1/2 z-20 -translate-y-1/2 rounded-2xl border border-[#E8B923]/50 bg-[#090506]/90 p-5 text-center shadow-[0_0_80px_rgba(200,16,46,0.48)] backdrop-blur-md sm:inset-x-16 sm:p-7"
          >
            <div className="font-condensed text-xs uppercase tracking-[0.45em] text-[#E8B923]">{state.settings.categoryMode === "automatic" ? "Sorteo automático" : "Categorías elegidas"}</div>
            <div className="mt-1 font-display text-4xl uppercase text-white sm:text-6xl">Ronda {state.round}</div>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {(state.categoryHistory?.[state.round - 1] ?? state.board?.columns.map(c => c.categoryId) ?? []).map((id, i) => {
                const column = state.board?.columns.find(c => c.categoryId === id);
                return <motion.span key={id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 + i * 0.1 }} className="rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 font-condensed text-sm font-semibold uppercase" style={{ borderColor: `${column?.color ?? "#E8B923"}88` }}>{column?.name ?? "Categoría"}</motion.span>;
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function QuestionScreen({ state }: { state: GameState }) {
  const c = state.current!;
  const q = c.question;
  const answerer = playerById(state, c.answeringPlayerId);
  const result = c.status === "resolved" ? (c.attempts.at(-1) ?? null) : null;
  const hasOptions = q.type === "multiple" || q.type === "verdadero_falso";
  const long = q.prompt.length > 110;

  return (
    <div className="mx-auto flex w-full max-w-[112rem] flex-col gap-4 sm:gap-5 lg:gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="h-12 w-2 rounded-full" style={{ background: q.categoryColor }} />
          <div>
            <div className="font-display text-3xl uppercase sm:text-5xl" style={{ color: q.categoryColor }}>{q.categoryName}</div>
            <div className="font-condensed text-sm uppercase tracking-[0.3em] text-white/50">
              {DIFFICULTY_LABELS[q.difficulty]} · {DIFFICULTY_POINTS[q.difficulty] * c.multiplier} puntos
              {q.isDemo && <span className="ml-2 rounded bg-white/10 px-1.5 text-[10px] text-white/60">DEMO</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {c.doubled && <span className="rounded bg-[#E8B923] px-3 py-1 font-display text-xl text-black">×2</span>}
          {c.bet && <span className="rounded border border-[#FF8C00] px-3 py-1 font-display text-xl text-[#FF8C00]">APUESTA {c.bet.amount}</span>}
          {(c.status === "buzz" || c.status === "answering" || c.status === "steal_answering") && <StageTimer timer={c.timer} size="xl" sound />}
        </div>
      </div>

      <div className="rounded-2xl border border-white/15 bg-gradient-to-b from-white/[0.09] via-white/[0.035] to-transparent p-5 text-center shadow-[0_18px_50px_rgba(0,0,0,0.3)] sm:p-8 lg:p-12">
        {q.imageUrl && <img src={q.imageUrl} alt="Pregunta visual" className="mx-auto mb-6 max-h-[38vh] rounded-lg object-contain" />}
        <div className={cn("mx-auto max-w-6xl font-display uppercase leading-[1.08] text-[#FFF9F1] [text-shadow:0_3px_20px_rgba(0,0,0,0.55)]", long ? "text-[clamp(1.65rem,3.2vw,3.7rem)]" : "text-[clamp(2rem,4.8vw,5.8rem)]")}>
          {q.prompt}
        </div>
      </div>

      {hasOptions && !result && (
        <div className={cn("grid gap-3", q.options.length > 4 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
          {q.options.map((o, i) => {
            const eliminated = c.eliminatedOptions.includes(i);
            return (
              <motion.div
                key={i}
                animate={eliminated ? { opacity: 0.18, scale: 0.96, filter: "grayscale(1)" } : { opacity: 1 }}
                className={cn(
                  "flex items-center gap-4 rounded-xl border bg-black/70 px-5 py-4 shadow-[0_10px_25px_rgba(0,0,0,0.25)] sm:px-7 sm:py-5",
                  eliminated ? "border-white/5" : "border-white/15",
                )}
              >
                <span className="font-display text-4xl text-[#E8B923]">{optionLetter(i)}</span>
                <span className="font-condensed text-xl font-semibold sm:text-2xl lg:text-3xl">{o}</span>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Banner de estado */}
      <div className="min-h-[7rem]">
        {c.status === "buzz" && (
          <motion.div animate={{ scale: [1, 1.04, 1] }} transition={{ repeat: Infinity, duration: 1 }} className="rounded-xl border-2 border-[#C8102E] bg-[#C8102E]/15 py-6 text-center">
            <div className="font-display text-5xl uppercase sm:text-7xl">¡Pulsen!</div>
            <div className="font-condensed uppercase tracking-[0.4em] text-white/60">El primero que pulse responde</div>
          </motion.div>
        )}
        {c.status === "steal_buzz" && (
          <motion.div animate={{ scale: [1, 1.05, 1] }} transition={{ repeat: Infinity, duration: 0.8 }} className="rounded-xl border-2 border-[#E8B923] bg-[#E8B923]/10 py-6 text-center gold-glow">
            <div className="font-display text-5xl uppercase sm:text-7xl gold-text">¡ROBO!</div>
            <div className="font-condensed uppercase tracking-[0.4em] text-white/60">Quien pulse primero puede llevarse la pregunta</div>
          </motion.div>
        )}
        {(c.status === "answering" || c.status === "steal_answering") && answerer && (
          <div className="rounded-xl border border-[#C8102E]/60 bg-gradient-to-r from-[#C8102E]/25 via-[#C8102E]/10 to-transparent px-8 py-5">
            <div className="font-condensed text-sm uppercase tracking-[0.4em] text-white/60">{c.status === "steal_answering" ? "Robando" : "Responde"}</div>
            <div className="font-display text-6xl uppercase sm:text-8xl">{answerer.name}</div>
          </div>
        )}
        {result && (
          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 14 }}
            className={cn(
              "rounded-xl border-2 px-8 py-5",
              result.correct ? "border-[#E8B923] bg-[#E8B923]/10 gold-glow" : "border-[#C8102E] bg-[#C8102E]/10",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className={cn("font-display text-6xl uppercase sm:text-8xl", result.correct ? "gold-text" : "text-[#FF1F3D]")}>
                  {result.timedOut ? "¡Sin tiempo!" : result.correct ? "¡Correcto!" : "¡Incorrecto!"}
                </div>
                <div className="font-condensed text-xl uppercase tracking-[0.2em] text-white/70">
                  {result.playerName}
                  {result.frozen && " · puntos congelados"}
                </div>
                {!result.correct && (
                  <div className="mt-1 font-condensed text-lg text-white/60">
                    La respuesta era: <span className="font-semibold text-[#F6D77A]">{q.correctAnswer}</span>
                  </div>
                )}
              </div>
              <div className={cn("font-display text-7xl tabular-nums sm:text-8xl", result.points > 0 ? "gold-text" : "text-white/40")}>
                {result.points > 0 ? "+" : ""}
                {result.points}
              </div>
            </div>
          </motion.div>
        )}
        {c.status === "resolved" && !result && (
          <div className="rounded-xl border border-white/10 py-6 text-center font-display text-5xl uppercase text-white/60">Nadie se atrevió</div>
        )}
      </div>
    </div>
  );
}

function StandingsScreen({ state }: { state: GameState }) {
  const r = ranking(state);
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="text-center">
        <div className="font-condensed text-lg uppercase tracking-[0.5em] text-[#E8B923]">Fin de la ronda {state.round}</div>
        <div className="font-display text-6xl uppercase sm:text-8xl">Clasificación</div>
      </div>
      <div className="flex flex-col gap-2">
        {r.map((p, i) => (
          <motion.div
            key={p.id}
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.1 }}
            className={cn(
              "flex items-center gap-4 rounded-lg border px-5 py-3",
              i === 0 ? "border-[#E8B923] bg-[#E8B923]/10 gold-glow" : "border-white/10 bg-black/50",
            )}
          >
            <span className={cn("w-12 font-display text-4xl", i === 0 ? "gold-text" : "text-white/40")}>{i + 1}</span>
            <span className="flex-1 truncate font-display text-3xl uppercase">{p.name}</span>
            <span className="font-display text-4xl tabular-nums gold-text">{p.score.toLocaleString("es-BO")}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function TiebreakScreen({ state }: { state: GameState }) {
  const t = state.tiebreak!;
  const current = playerById(state, t.candidates[t.currentIdx]);
  const q = state.current?.question;
  const last = state.current?.status === "resolved" ? t.attempts.at(-1) : null;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="hazard-tape mb-2 h-2 w-40 rounded" />
          <div className="font-display text-6xl uppercase gold-text sm:text-8xl">Desempate</div>
          <div className="font-condensed uppercase tracking-[0.3em] text-white/50">
            Muerte súbita · {t.candidates.map(id => playerById(state, id)?.name).join(" vs ")}
          </div>
        </div>
        {state.current?.timer && !last && <StageTimer timer={state.current.timer} size="xl" sound />}
      </div>
      {q && (
        <div className="rounded-2xl border border-white/10 bg-black/50 p-8 text-center">
          <div className="font-condensed uppercase tracking-[0.3em]" style={{ color: q.categoryColor }}>{q.categoryName}</div>
          <div className="mt-3 font-display text-[clamp(2rem,4.5vw,4.5rem)] uppercase leading-tight">{q.prompt}</div>
        </div>
      )}
      <div className="min-h-[6rem]">
        {!last && current && (
          <div className="rounded-xl border border-[#C8102E]/60 bg-[#C8102E]/10 px-8 py-4">
            <div className="font-condensed text-sm uppercase tracking-[0.4em] text-white/60">Le toca</div>
            <div className="font-display text-6xl uppercase">{current.name}</div>
          </div>
        )}
        {last && (
          <div className={cn("rounded-xl border-2 px-8 py-4", last.correct ? "border-[#E8B923] gold-glow" : "border-[#C8102E]")}>
            <div className={cn("font-display text-6xl uppercase", last.correct ? "gold-text" : "text-[#FF1F3D]")}>
              {last.playerName}: {last.correct ? "¡Pasa!" : "¡Eliminado!"}
            </div>
          </div>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {t.candidates.map(id => {
          const p = playerById(state, id)!;
          const eliminated = t.eliminated.includes(id);
          const isCurrent = current?.id === id;
          return (
            <div key={id} className={cn("rounded-lg border px-5 py-3", eliminated ? "border-white/5 opacity-40" : isCurrent ? "border-[#C8102E] red-glow" : "border-white/10")}>
              <div className="flex items-center gap-2 font-display text-2xl uppercase">
                {p.name} {p.freezeRemaining > 0 && <Snowflake className="h-4 w-4 text-sky-300" />}
              </div>
              <div className="font-display text-xl text-[#F6D77A]">{p.score.toLocaleString("es-BO")}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FinalScreen({ state }: { state: GameState }) {
  const winners = state.players.filter(p => state.winnerIds.includes(p.id));
  const r = useMemo(() => ranking(state), [state]);
  const isTie = winners.length > 1;
  return (
    <div className="flex flex-col items-center gap-8">
      <motion.div initial={{ scale: 0.4, opacity: 0, rotate: -6 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 160, damping: 12, delay: 0.2 }} className="text-center">
        <div className="font-condensed text-xl uppercase tracking-[0.6em] text-[#E8B923]">{isTie ? "Campeones" : "Campeón"}</div>
        <div className="font-display text-[clamp(3.5rem,10vw,10rem)] uppercase leading-none gold-text drop-shadow-[0_0_60px_rgba(232,185,35,0.4)]">
          {winners.map(w => w.name).join(" & ")}
        </div>
        <div className="font-condensed text-2xl uppercase tracking-[0.3em] text-white/60">
          {winners.reduce((a, w) => a + w.score, 0).toLocaleString("es-BO")} puntos · {state.title}
        </div>
      </motion.div>
      <div className="grid w-full max-w-5xl gap-2 sm:grid-cols-2">
        {r.map((p, i) => (
          <motion.div
            key={p.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8 + i * 0.08 }}
            className={cn("flex items-center gap-3 rounded-lg border px-4 py-2", i === 0 ? "border-[#E8B923]/60 bg-[#E8B923]/10" : "border-white/10 bg-black/40")}
          >
            <span className="w-8 font-display text-2xl text-white/40">{i + 1}</span>
            <span className="flex-1 truncate font-display text-2xl uppercase">{p.name}</span>
            <span className="font-display text-2xl gold-text">{p.score.toLocaleString("es-BO")}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
