import { StageBackground } from "@/components/brand/Logo";
import { optionLetter, StageTimer } from "@/components/game/Stage";
import { SoundToggle } from "@/components/game/PageShell";
import { currentTurn, playerById, ranking, useGame, useOnChange } from "@/lib/game";
import { sfx } from "@/lib/sound";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { DIFFICULTY_LABELS, DIFFICULTY_POINTS, WILDCARD_INFO, type GameState, type Player, type WildcardId } from "@shared/quiz/types";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, HelpCircle, MonitorPlay, RotateCcw, SkipForward, Snowflake, Trophy, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation, useParams } from "wouter";

function normalize(t: string) {
  return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

export default function Control() {
  const { id } = useParams<{ id: string }>();
  const game = useGame(id);
  const utils = trpc.useUtils();
  const refresh = () => utils.game.get.invalidate({ id });

  const start = trpc.game.start.useMutation();
  const finishDrawing = trpc.game.finishDrawing.useMutation();
  const redraw = trpc.game.redraw.useMutation();
  const selectCategory = trpc.game.selectCategory.useMutation();
  const buzz = trpc.game.buzz.useMutation();
  const answer = trpc.game.answer.useMutation();
  const wildcard = trpc.game.wildcard.useMutation();
  const bet = trpc.game.bet.useMutation();
  const next = trpc.game.next.useMutation();
  const skip = trpc.game.skip.useMutation();
  const nextRound = trpc.game.nextRound.useMutation();
  const tbAnswer = trpc.game.tiebreakAnswer.useMutation();
  const tbNext = trpc.game.tiebreakNext.useMutation();

  const act = (p: Promise<unknown>, onConflict?: string) =>
    p
      .then(() => refresh())
      .catch((e: Error) => {
        toast.error(e.message || onConflict || "No se pudo completar la acción");
        refresh();
      });

  const [showScores, setShowScores] = useState(false);

  if (game.isLoading) return <ControlFrame id={id}><div className="p-8 text-center text-white/50">Cargando partida…</div></ControlFrame>;
  if (game.error || !game.data)
    return (
      <ControlFrame id={id}>
        <div className="p-8 text-center">
          <p className="text-white/60">{game.error?.message ?? "Partida no encontrada"}</p>
          <a href="/" className="btn-ghost-stage mt-4 inline-block rounded px-4 py-2">Volver al inicio</a>
        </div>
      </ControlFrame>
    );
  const s = game.data;

  return (
    <ControlFrame id={id} state={s}>
      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => setShowScores(v => !v)} className="btn-ghost-stage flex flex-1 items-center gap-2 rounded px-3 py-2 text-sm">
          <Trophy className="h-4 w-4 text-[#E8B923]" />
          Marcador
          <ChevronDown className={cn("ml-auto h-4 w-4 transition", showScores && "rotate-180")} />
        </button>
      </div>
      <AnimatePresence>
        {showScores && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mb-3 flex flex-col gap-1.5">
              {ranking(s).map((p, i) => (
                <div key={p.id} className="flex items-center gap-2 rounded border border-white/5 bg-black/40 px-3 py-2 text-sm">
                  <span className="w-5 text-white/40">{i + 1}</span>
                  <span className="flex-1 truncate font-condensed font-semibold uppercase">{p.name}</span>
                  {p.freezeRemaining > 0 && <Snowflake className="h-3.5 w-3.5 text-sky-300" />}
                  <span className="font-display text-lg text-[#F6D77A] tabular-nums">{p.score}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {s.status === "lobby" && (
        <div className="flex flex-col gap-4">
          <div className="card-stage rounded-lg p-5">
            <h2 className="font-display text-2xl">Sala de espera</h2>
            <p className="mt-1 text-sm text-white/50">
              {s.settings.mode === "equipos" ? "Equipos" : "Jugadores"}: {s.players.map(p => p.name).join(" · ")}
            </p>
            <p className="mt-1 text-xs text-white/40">
              {s.settings.rounds} rondas · {s.settings.timeSeconds}s para responder · {s.settings.answerMode === "turnos" ? "por turnos" : "pulsadores"}
            </p>
          </div>
          <button onClick={() => act(start.mutateAsync({ id }))} className="btn-pelea rounded-lg py-6 text-3xl">
            Iniciar partida
          </button>
        </div>
      )}

      {s.phase === "drawing" && s.status === "playing" && (
        <div className="flex flex-col gap-4">
          <div className="card-stage rounded-lg p-5 text-center">
            <div className="font-condensed text-sm uppercase tracking-[0.3em] text-white/50">Ronda {s.round} de {s.settings.rounds}</div>
            <div className="mt-2 font-display text-3xl">Sorteo de categorías</div>
            <p className="mt-2 text-sm text-white/50">La pantalla de TV muestra la animación del sorteo.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {s.roundCategories.map(c => (
                <RoundCategoryChip key={c} id={c} />
              ))}
            </div>
          </div>
          <button onClick={() => act(finishDrawing.mutateAsync({ id }))} className="btn-pelea rounded-lg py-6 text-3xl">
            ¡Al tablero!
          </button>
          <button onClick={() => act(redraw.mutateAsync({ id }))} className="btn-ghost-stage flex items-center justify-center gap-2 rounded-lg py-3">
            <RotateCcw className="h-4 w-4" /> Volver a sortear
          </button>
        </div>
      )}

      {s.phase === "select_category" && !s.current && (
        <SelectCategoryPanel
          state={s}
          onPick={(categoryId, questionId) => act(selectCategory.mutateAsync({ id, categoryId, questionId }))}
          onRedraw={() => act(redraw.mutateAsync({ id }))}
          onSkip={() => act(skip.mutateAsync({ id }))}
        />
      )}

      {s.phase === "question" && s.current && (
        <QuestionPanel
          state={s}
          onBuzz={pid => {
            sfx.buzz();
            act(buzz.mutateAsync({ id, playerId: pid }));
          }}
          onAnswer={(correct, chosenOption) => act(answer.mutateAsync({ id, correct, chosenOption }))}
          onWildcard={(pid, w, targetId) => {
            sfx.wildcard();
            act(wildcard.mutateAsync({ id, playerId: pid, wildcard: w, targetId }));
          }}
          onBet={(pid, amount) => act(bet.mutateAsync({ id, playerId: pid, amount }))}
          onNext={() => act(next.mutateAsync({ id }))}
        />
      )}

      {s.phase === "round_end" && (
        <div className="flex flex-col gap-4">
          <div className="card-stage rounded-lg p-5">
            <div className="font-condensed text-sm uppercase tracking-[0.3em] text-[#E8B923]">Fin de la ronda {s.round}</div>
            <div className="mt-3 flex flex-col gap-1.5">
              {ranking(s).map((p, i) => (
                <div key={p.id} className="flex items-center gap-2 rounded border border-white/5 bg-black/40 px-3 py-2">
                  <span className="w-5 text-white/40">{i + 1}</span>
                  <span className="flex-1 truncate font-condensed font-semibold uppercase">{p.name}</span>
                  <span className="font-display text-xl text-[#F6D77A] tabular-nums">{p.score}</span>
                </div>
              ))}
            </div>
          </div>
          <button onClick={() => act(nextRound.mutateAsync({ id }))} className="btn-pelea rounded-lg py-6 text-3xl">
            {s.round >= s.settings.rounds ? "Gran final" : `Ronda ${s.round + 1}`}
          </button>
        </div>
      )}

      {s.phase === "tiebreak" && (
        <TiebreakPanel state={s} onAnswer={c => act(tbAnswer.mutateAsync({ id, correct: c }))} onNext={() => act(tbNext.mutateAsync({ id }))} />
      )}

      {s.phase === "finished" && <FinishedPanel state={s} />}
    </ControlFrame>
  );
}

function ControlFrame({ id, state, children }: { id: string; state?: GameState; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-black text-[#F5F1EA]">
      <StageBackground dim={0.88} />
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/5 bg-black/85 px-3 py-2.5 backdrop-blur">
        <a href="/" className="font-condensed text-sm uppercase text-white/60 hover:text-white">←</a>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-lg uppercase leading-tight">{state?.title ?? "Control"}</div>
          {state && state.status !== "lobby" && (
            <div className="font-condensed text-[11px] uppercase tracking-widest text-white/45">
              Ronda {state.round}/{state.settings.rounds} · código {state.code}
              {state.roundLightning && <span className="ml-1 text-[#FF1F3D]">⚡ relámpago</span>}
            </div>
          )}
        </div>
        <SoundToggle className="h-9 w-9" />
        <a href={`/tv/${id}`} target="_blank" rel="noreferrer" className="btn-gold flex h-9 items-center gap-1.5 rounded px-3 text-sm" title="Abrir vista de TV en otra pantalla">
          <MonitorPlay className="h-4 w-4" /> TV
        </a>
      </header>
      <main className="relative mx-auto max-w-xl px-3 pb-32 pt-3">{children}</main>
    </div>
  );
}

function RoundCategoryChip({ id }: { id: number }) {
  const cats = trpc.catalog.categories.useQuery(undefined, { staleTime: 60_000 });
  const c = cats.data?.find(x => x.id === id);
  return (
    <span className="rounded-full border border-white/15 px-3 py-1 font-condensed text-sm uppercase" style={{ borderColor: c?.color }}>
      {c?.name ?? `#${id}`}
    </span>
  );
}

function SelectCategoryPanel({
  state,
  onPick,
  onRedraw,
  onSkip,
}: {
  state: GameState;
  onPick: (categoryId: number, questionId?: number) => void;
  onRedraw: () => void;
  onSkip: () => void;
}) {
  const cats = trpc.catalog.categories.useQuery(undefined, { staleTime: 30_000 });
  const turn = currentTurn(state);
  const auto = state.settings.categorySelection === "automatica";
  return (
    <div className="flex flex-col gap-3">
      <div className="card-stage rounded-lg p-4">
        <div className="font-condensed text-xs uppercase tracking-[0.3em] text-white/45">Turno de</div>
        <div className="font-display text-4xl uppercase text-[#FF1F3D]">{turn?.name ?? "—"}</div>
        {auto && <div className="mt-1 text-xs text-white/50">Selección automática activada: el sistema elige la categoría.</div>}
      </div>
      <div className="grid grid-cols-1 gap-2">
        {state.roundCategories.map(cid => {
          const c = cats.data?.find(x => x.id === cid);
          return (
            <div key={cid} className="overflow-hidden rounded-md border border-white/10 bg-black/50">
              <button
                onClick={() => {
                  sfx.click();
                  onPick(cid);
                }}
                className="flex w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-white/5"
              >
                <span className="h-10 w-1.5 rounded-full" style={{ background: c?.color ?? "#C8102E" }} />
                <span className="flex-1 font-display text-2xl uppercase">{c?.name ?? `Categoría ${cid}`}</span>
                {c && c.total === 0 && <span className="text-xs text-[#FF8C00]">sin preguntas</span>}
              </button>
              <ManualPicker categoryId={cid} onPick={qid => onPick(cid, qid)} />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-2">
        <button onClick={onRedraw} className="btn-ghost-stage flex flex-1 items-center justify-center gap-2 rounded py-3 text-sm">
          <RotateCcw className="h-4 w-4" /> Volver a sortear
        </button>
        <button onClick={onSkip} className="btn-ghost-stage flex flex-1 items-center justify-center gap-2 rounded py-3 text-sm">
          <SkipForward className="h-4 w-4" /> Saltar turno
        </button>
      </div>
    </div>
  );
}

/** Selección manual de pregunta dentro de una categoría (el moderador elige). */
function ManualPicker({ categoryId, onPick }: { categoryId: number; onPick: (questionId: number) => void }) {
  const [open, setOpen] = useState(false);
  const list = trpc.catalog.list.useQuery(
    { categoryId, page: 1, pageSize: 100, demo: "all" },
    { enabled: open },
  );
  return (
    <div className="border-t border-white/5">
      <button onClick={() => setOpen(v => !v)} className="flex w-full items-center gap-2 px-4 py-2 text-xs uppercase tracking-widest text-white/45 hover:text-white">
        <HelpCircle className="h-3.5 w-3.5" /> {open ? "Ocultar preguntas" : "Elegir pregunta manualmente"}
      </button>
      {open && (
        <div className="max-h-72 overflow-y-auto px-2 pb-2 scrollbar-thin">
          {list.isLoading && <div className="p-3 text-sm text-white/40">Cargando…</div>}
          {list.data?.rows.length === 0 && <div className="p-3 text-sm text-white/40">No hay preguntas en esta categoría.</div>}
          {list.data?.rows.map(q => (
            <button
              key={q.id}
              onClick={() => {
                sfx.click();
                onPick(q.id);
              }}
              className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-white/5"
            >
              <span className="mr-2 font-condensed text-xs uppercase text-[#E8B923]">{DIFFICULTY_LABELS[q.difficulty]} · {DIFFICULTY_POINTS[q.difficulty]}</span>
              {q.isDemo && <span className="mr-2 rounded bg-white/10 px-1 text-[10px] uppercase text-white/60">demo</span>}
              <span className="text-white/85">{q.prompt}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function QuestionPanel({
  state,
  onBuzz,
  onAnswer,
  onWildcard,
  onBet,
  onNext,
}: {
  state: GameState;
  onBuzz: (playerId: string) => void;
  onAnswer: (correct: boolean, chosenOption: number | null) => void;
  onWildcard: (playerId: string, w: WildcardId, targetId?: string) => void;
  onBet: (playerId: string, amount: number) => void;
  onNext: () => void;
}) {
  const c = state.current!;
  const q = c.question;
  const answerer = playerById(state, c.answeringPlayerId);
  const buzzing = c.status === "buzz" || c.status === "steal_buzz";
  const answering = c.status === "answering" || c.status === "steal_answering";
  const resolved = c.status === "resolved";

  // Sonidos al cambiar de estado de la pregunta.
  useOnChange(`${q.id}-${c.status}-${c.attempts.length}`, (prev, nextKey) => {
    if (!prev) return;
    const [, status] = nextKey.split("-").slice(1);
    if (status === "steal_buzz") sfx.steal();
  });
  const lastAttempt = c.attempts[c.attempts.length - 1];
  useOnChange(lastAttempt?.at ?? null, v => {
    if (!v || !lastAttempt) return;
    if (lastAttempt.correct) sfx.correct();
    else sfx.wrong();
  });

  const correctIdx = q.options.findIndex(o => normalize(o) === normalize(q.correctAnswer));
  const hasOptions = q.type === "multiple" || q.type === "verdadero_falso";

  return (
    <div className="flex flex-col gap-3">
      <div className="card-stage rounded-lg p-4">
        <div className="flex items-center justify-between text-xs uppercase tracking-widest text-white/50">
          <span style={{ color: q.categoryColor }}>{q.categoryName}</span>
          <span>
            {DIFFICULTY_LABELS[q.difficulty]} · {DIFFICULTY_POINTS[q.difficulty] * c.multiplier} pts
            {c.multiplier > 1 && <span className="ml-1 text-[#FF1F3D]">×{c.multiplier}</span>}
          </span>
        </div>
        <div className="mt-2 font-condensed text-xl leading-snug">{q.prompt}</div>
        {q.imageUrl && <img src={q.imageUrl} alt="Imagen de la pregunta" className="mt-2 max-h-48 rounded object-contain" />}
        <div className="mt-3 rounded bg-black/60 px-3 py-2 text-sm">
          <span className="text-white/40">Respuesta: </span>
          <span className="font-semibold text-[#F6D77A]">{q.correctAnswer}</span>
          {q.source && <span className="block text-[10px] text-white/30">Fuente: {q.source}</span>}
        </div>
      </div>

      {buzzing && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <StageTimer timer={c.timer} sound />
            <div>
              <div className={cn("font-display text-3xl uppercase", c.status === "steal_buzz" && "text-[#E8B923] pulse-red rounded px-2")}>
                {c.status === "steal_buzz" ? "¡ROBO!" : "¡Pulsen!"}
              </div>
              <div className="text-xs text-white/50">Toca el nombre de quien pulsó primero</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {state.players
              .filter(p => !c.participants.includes(p.id))
              .map(p => (
                <BuzzButton key={p.id} player={p} onClick={() => onBuzz(p.id)} />
              ))}
          </div>
          <WildcardBar state={state} phase="buzz" onWildcard={onWildcard} />
        </div>
      )}

      {answering && answerer && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3 rounded-lg border border-[#C8102E]/50 bg-[#C8102E]/10 p-3">
            <StageTimer timer={c.timer} sound />
            <div className="min-w-0">
              <div className="font-condensed text-xs uppercase tracking-widest text-white/50">
                {c.status === "steal_answering" ? "Robando" : "Responde"}
              </div>
              <div className="truncate font-display text-3xl uppercase">{answerer.name}</div>
              {c.doubled && <div className="text-xs text-[#E8B923]">Puntos duplicados ×2</div>}
              {c.bet && <div className="text-xs text-[#FF8C00]">Apuesta: {c.bet.amount} pts</div>}
            </div>
          </div>

          {hasOptions ? (
            <div className="grid grid-cols-1 gap-2">
              <div className="text-xs uppercase tracking-widest text-white/45">¿Qué alternativa dijo? Toca para validar</div>
              {q.options.map((o, i) => (
                <div key={i} className="flex gap-2">
                  <button
                    disabled={c.eliminatedOptions.includes(i)}
                    onClick={() => {
                      sfx.click();
                      onAnswer(i === correctIdx, i);
                    }}
                    className={cn(
                      "flex flex-1 items-center gap-3 rounded-md border px-4 py-3 text-left transition",
                      c.eliminatedOptions.includes(i)
                        ? "border-white/5 bg-black/20 text-white/20 line-through"
                        : "border-white/15 bg-black/50 hover:border-[#C8102E] hover:bg-[#C8102E]/10",
                    )}
                  >
                    <span className="font-display text-xl text-[#E8B923]">{optionLetter(i)}</span>
                    <span className="font-condensed text-lg">{o}</span>
                  </button>
                  {!c.eliminatedOptions.includes(i) && (
                    <button
                      onClick={() => onWildcard(answerer.id, "eliminar_dos")}
                      title="Usar comodín Eliminar dos"
                      disabled={!state.settings.wildcards.enabled || answerer.wildcards.eliminar_dos <= 0 || q.type !== "multiple"}
                      className="btn-ghost-stage w-12 rounded-md text-xs disabled:opacity-20"
                    >
                      50/50
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => onAnswer(true, null)} className="btn-gold flex items-center justify-center gap-2 rounded-lg py-6 text-2xl">
                <Check className="h-6 w-6" /> Correcta
              </button>
              <button onClick={() => onAnswer(false, null)} className="btn-pelea flex items-center justify-center gap-2 rounded-lg py-6 text-2xl">
                <X className="h-6 w-6" /> Incorrecta
              </button>
              <p className="col-span-2 text-center text-xs text-white/45">En respuestas abiertas el moderador valida lo que dijo el participante.</p>
            </div>
          )}

          <BetPanel state={state} player={answerer} onBet={amount => onBet(answerer.id, amount)} />
          <WildcardBar state={state} phase="answering" answererId={answerer.id} onWildcard={onWildcard} />
        </div>
      )}

      {resolved && (
        <div className="flex flex-col gap-3">
          <ResultCard state={state} />
          <button onClick={() => { sfx.whoosh(); onNext(); }} className="btn-pelea rounded-lg py-5 text-3xl">
            Siguiente
          </button>
        </div>
      )}
    </div>
  );
}

function BuzzButton({ player, onClick }: { player: Player; onClick: () => void }) {
  return (
    <motion.button
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      className="btn-pelea flex min-h-24 flex-col items-center justify-center rounded-xl px-3 py-4"
    >
      <span className="text-2xl leading-tight">{player.name}</span>
      <span className="font-condensed text-xs font-normal tracking-widest text-white/70">{player.score} pts · TOCAR</span>
    </motion.button>
  );
}

function BetPanel({ state, player, onBet }: { state: GameState; player: Player; onBet: (amount: number) => void }) {
  if (!state.settings.bets.enabled) return null;
  const max = player.score;
  const current = state.current?.bet?.amount ?? 0;
  const opts = [0.1, 0.25, 0.5, 1].map(f => Math.floor(max * f));
  return (
    <div className="rounded-lg border border-white/10 bg-black/40 p-3">
      <div className="flex items-center justify-between">
        <span className="font-condensed text-sm uppercase tracking-wide text-white/70">Apuesta</span>
        <span className="text-xs text-white/45">Marcador: {max}</span>
      </div>
      {max <= 0 ? (
        <p className="mt-1 text-xs text-white/40">Sin puntos que apostar.</p>
      ) : (
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {opts.map((v, i) => (
            <button
              key={i}
              onClick={() => onBet(v)}
              className={cn(
                "rounded border py-2 font-display text-lg",
                current === v ? "border-[#E8B923] bg-[#E8B923]/20 text-[#F6D77A]" : "border-white/10 hover:border-white/30",
              )}
            >
              {v === max ? "ALL-IN" : v}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function WildcardBar({
  state,
  phase,
  answererId,
  onWildcard,
}: {
  state: GameState;
  phase: "buzz" | "answering";
  answererId?: string;
  onWildcard: (playerId: string, w: WildcardId, targetId?: string) => void;
}) {
  const [freezeOpen, setFreezeOpen] = useState(false);
  const c = state.current!;
  if (!state.settings.wildcards.enabled) return null;
  const turnOwner = currentTurn(state);

  if (phase === "answering" && answererId) {
    const p = playerById(state, answererId)!;
    const rivals = state.players.filter(x => x.id !== p.id && x.freezeRemaining === 0);
    return (
      <div className="rounded-lg border border-white/10 bg-black/40 p-3">
        <div className="mb-2 font-condensed text-sm uppercase tracking-wide text-[#E8B923]">Comodines de {p.name}</div>
        <div className="grid grid-cols-2 gap-2">
          {(["duplicar", "eliminar_dos", "congelar"] as WildcardId[]).map(w => (
            <button
              key={w}
              disabled={p.wildcards[w] <= 0 || c.doubled || (w === "eliminar_dos" && c.question.type !== "multiple") || (w === "eliminar_dos" && c.eliminatedOptions.length > 0)}
              onClick={() => {
                if (w === "congelar") setFreezeOpen(true);
                else onWildcard(p.id, w);
              }}
              className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-black/60 px-3 py-2 text-left text-sm hover:border-[#E8B923]/50 disabled:opacity-25"
            >
              <span>{WILDCARD_INFO[w].name}</span>
              <span className="font-display text-[#F6D77A]">×{p.wildcards[w]}</span>
            </button>
          ))}
        </div>
        <AnimatePresence>
          {freezeOpen && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-2 overflow-hidden">
              <div className="text-xs uppercase tracking-widest text-white/45">¿A quién congelar? ({state.settings.wildcards.freezeQuestions} preguntas)</div>
              <div className="mt-1 grid grid-cols-2 gap-1.5">
                {rivals.map(r => (
                  <button
                    key={r.id}
                    onClick={() => {
                      sfx.freeze();
                      setFreezeOpen(false);
                      onWildcard(p.id, "congelar", r.id);
                    }}
                    className="rounded border border-sky-400/30 bg-sky-400/10 px-2 py-2 text-sm hover:bg-sky-400/20"
                  >
                    {r.name}
                  </button>
                ))}
                {rivals.length === 0 && <span className="text-xs text-white/40">No hay rivales por congelar.</span>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // Fase de pulsación: robar / cambiar.
  const canChange = c.status === "buzz" && turnOwner && turnOwner.wildcards.cambiar > 0;
  const stealers = state.players.filter(p => !c.participants.includes(p.id) && p.wildcards.robar > 0);
  return (
    <div className="rounded-lg border border-white/10 bg-black/40 p-3">
      <div className="mb-2 font-condensed text-sm uppercase tracking-wide text-[#E8B923]">Comodines</div>
      <div className="flex flex-col gap-2">
        {canChange && (
          <button onClick={() => onWildcard(turnOwner!.id, "cambiar")} className="flex items-center justify-between rounded-md border border-white/10 bg-black/60 px-3 py-2 text-sm hover:border-[#E8B923]/50">
            <span>{turnOwner!.name}: cambiar pregunta</span>
            <span className="font-display text-[#F6D77A]">×{turnOwner!.wildcards.cambiar}</span>
          </button>
        )}
        {stealers.map(p => (
          <button key={p.id} onClick={() => onWildcard(p.id, "robar")} className="flex items-center justify-between rounded-md border border-white/10 bg-black/60 px-3 py-2 text-sm hover:border-[#E8B923]/50">
            <span>{p.name}: robar pregunta</span>
            <span className="font-display text-[#F6D77A]">×{p.wildcards.robar}</span>
          </button>
        ))}
        {!canChange && stealers.length === 0 && <span className="text-xs text-white/40">Nadie tiene comodines para esta fase.</span>}
      </div>
    </div>
  );
}

function ResultCard({ state }: { state: GameState }) {
  const c = state.current!;
  if (c.attempts.length === 0) {
    return (
      <div className="rounded-lg border border-white/10 bg-black/50 p-5 text-center">
        <div className="font-display text-3xl text-white/70">NADIE SE ATREVIÓ</div>
        <div className="mt-1 text-sm text-white/45">La pregunta queda desierta.</div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {c.attempts.map((a, i) => (
        <div key={i} className={cn("rounded-lg border p-4", a.correct ? "border-[#E8B923] bg-[#E8B923]/10" : "border-[#C8102E]/50 bg-[#C8102E]/10")}>
          <div className="flex items-center justify-between">
            <div className="font-display text-2xl uppercase">
              {a.playerName} {a.timedOut ? "· sin tiempo" : a.correct ? "· ¡ACERTÓ!" : "· falló"}
            </div>
            <div className={cn("font-display text-3xl tabular-nums", a.points > 0 ? "gold-text" : "text-white/50")}>
              {a.points > 0 ? "+" : ""}
              {a.points}
            </div>
          </div>
          <div className="mt-1 flex flex-wrap gap-2 text-xs text-white/60">
            {a.stolen && <span className="rounded bg-white/10 px-1.5">robo</span>}
            {a.doubled && <span className="rounded bg-white/10 px-1.5">×2</span>}
            {a.bet > 0 && <span className="rounded bg-white/10 px-1.5">apuesta {a.bet}</span>}
            {a.frozen && <span className="rounded bg-sky-400/20 px-1.5 text-sky-200">congelado</span>}
          </div>
        </div>
      ))}
      {c.question.explanation && (
        <div className="rounded-md border border-white/5 bg-black/40 p-3 text-sm text-white/70">
          <span className="text-white/40">Explicación: </span>
          {c.question.explanation}
        </div>
      )}
    </div>
  );
}

function TiebreakPanel({ state, onAnswer, onNext }: { state: GameState; onAnswer: (correct: boolean) => void; onNext: () => void }) {
  const t = state.tiebreak!;
  const current = playerById(state, t.candidates[t.currentIdx]);
  const q = state.current?.question;
  const resolved = state.current?.status === "resolved";
  return (
    <div className="flex flex-col gap-3">
      <div className="hazard-tape h-3 rounded" />
      <div className="card-stage rounded-lg p-4 text-center">
        <div className="font-display text-4xl text-[#E8B923]">DESEMPATE</div>
        <div className="text-xs uppercase tracking-widest text-white/50">
          Muerte súbita · ronda {t.round} · candidatos: {t.candidates.map(id => playerById(state, id)?.name).join(", ")}
        </div>
      </div>
      {q ? (
        <div className="card-stage rounded-lg p-4">
          <div className="text-xs uppercase tracking-widest" style={{ color: q.categoryColor }}>{q.categoryName}</div>
          <div className="mt-1 font-condensed text-xl">{q.prompt}</div>
          <div className="mt-2 text-sm"><span className="text-white/40">Respuesta: </span><span className="text-[#F6D77A]">{q.correctAnswer}</span></div>
        </div>
      ) : (
        <div className="p-6 text-center text-white/50">Preparando pregunta de desempate…</div>
      )}
      {!resolved && state.current && (
        <>
          <div className="flex items-center gap-3 rounded-lg border border-[#C8102E]/50 bg-[#C8102E]/10 p-3">
            <StageTimer timer={state.current.timer} sound />
            <div className="font-display text-3xl uppercase">{current?.name}</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => onAnswer(true)} className="btn-gold rounded-lg py-5 text-xl"><Check className="mr-1 inline h-5 w-5" /> Acierta</button>
            <button onClick={() => onAnswer(false)} className="btn-pelea rounded-lg py-5 text-xl"><X className="mr-1 inline h-5 w-5" /> Falla</button>
          </div>
        </>
      )}
      {resolved && (
        <button onClick={onNext} className="btn-pelea rounded-lg py-5 text-3xl">Continuar</button>
      )}
      {t.attempts.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-xs">
          {t.attempts.map((a, i) => (
            <span key={i} className={cn("rounded px-2 py-1", a.correct ? "bg-[#E8B923]/20 text-[#F6D77A]" : "bg-white/5 text-white/50")}>
              {a.playerName}: {a.correct ? "✓" : "✗"}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function FinishedPanel({ state }: { state: GameState }) {
  const [, navigate] = useLocation();
  const winners = state.players.filter(p => state.winnerIds.includes(p.id));
  const r = useMemo(() => ranking(state), [state]);
  return (
    <div className="flex flex-col gap-3">
      <div className="card-stage rounded-lg p-5 text-center">
        <Trophy className="mx-auto h-10 w-10 text-[#E8B923]" />
        <div className="mt-2 font-condensed text-xs uppercase tracking-[0.3em] text-white/50">Campeón</div>
        <div className="font-display text-5xl uppercase gold-text">{winners.map(w => w.name).join(" & ")}</div>
      </div>
      <div className="flex flex-col gap-1.5">
        {r.map((p, i) => (
          <div key={p.id} className="flex items-center gap-2 rounded border border-white/5 bg-black/40 px-3 py-2">
            <span className="w-5 text-white/40">{i + 1}</span>
            <span className="flex-1 truncate font-condensed font-semibold uppercase">{p.name}</span>
            <span className="font-display text-xl text-[#F6D77A] tabular-nums">{p.score}</span>
          </div>
        ))}
      </div>
      <button onClick={() => navigate("/nueva")} className="btn-pelea rounded-lg py-5 text-3xl">Nueva partida</button>
      <a href={`/tv/${state.id}`} target="_blank" rel="noreferrer" className="btn-ghost-stage flex items-center justify-center gap-2 rounded-lg py-3">
        <MonitorPlay className="h-4 w-4" /> Ver la final en TV
      </a>
    </div>
  );
}
