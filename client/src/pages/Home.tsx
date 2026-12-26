import { IMAGES, Logo, StageBackground } from "@/components/brand/Logo";
import { PageShell } from "@/components/game/PageShell";
import { trpc } from "@/lib/trpc";
import { sfx } from "@/lib/sound";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, ChevronRight, Lock, MonitorPlay, Play, Plus, Settings2, Smartphone, Trash2, Trophy, X } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "wouter";

export default function Home() {
  const [, navigate] = useLocation();
  const [continueOpen, setContinueOpen] = useState(false);
  const games = trpc.game.list.useQuery(undefined, { refetchInterval: 5000 });
  const totals = trpc.catalog.totals.useQuery();
  const utils = trpc.useUtils();
  const remove = trpc.game.remove.useMutation({ onSuccess: () => utils.game.list.invalidate() });

  const active = (games.data ?? []).filter(g => g.status !== "finished");
  const finished = (games.data ?? []).filter(g => g.status === "finished").slice(0, 5);

  const go = (href: string) => {
    sfx.click();
    navigate(href);
  };

  const items = [
    { label: "Nueva partida", icon: Plus, onClick: () => go("/nueva"), primary: true },
    { label: "Continuar partida", icon: Play, onClick: () => { sfx.click(); setContinueOpen(true); }, badge: active.length || undefined },
    { label: "Estadísticas", icon: BarChart3, onClick: () => go("/estadisticas") },
    { label: "Configuración", icon: Settings2, onClick: () => go("/configuracion") },
    { label: "Administración de preguntas", icon: Lock, onClick: () => go("/admin") },
  ];

  return (
    <PageShell className="bg-transparent">
      <StageBackground image={IMAGES.menu} />
      <div className="relative flex min-h-screen flex-col px-5 py-8 sm:px-10 lg:px-16">
        <motion.header initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="pt-[8vh]">
          <Logo size="xl" className="flicker" />
          <p className="mt-5 max-w-xl font-condensed text-lg uppercase tracking-[0.3em] text-white/60">
            Concurso de conocimientos · amigos y familia · una sola noche
          </p>
        </motion.header>

        <motion.nav
          initial="hidden"
          animate="show"
          variants={{ show: { transition: { staggerChildren: 0.07, delayChildren: 0.25 } } }}
          className="mt-12 flex max-w-xl flex-col gap-3"
        >
          {items.map(it => (
            <motion.button
              key={it.label}
              variants={{ hidden: { opacity: 0, x: -30 }, show: { opacity: 1, x: 0 } }}
              onClick={it.onClick}
              className={`group flex items-center gap-4 rounded-md border px-5 py-4 text-left transition-all ${
                it.primary
                  ? "btn-pelea h-16 text-2xl"
                  : "btn-ghost-stage font-display text-xl uppercase tracking-wide hover:translate-x-1"
              }`}
            >
              <it.icon className="h-6 w-6 shrink-0 opacity-80" />
              <span className="flex-1">{it.label}</span>
              {it.badge ? <span className="rounded-full bg-[#E8B923] px-2 py-0.5 text-sm text-black">{it.badge}</span> : null}
              {!it.primary && <ChevronRight className="h-5 w-5 opacity-40 transition group-hover:translate-x-1 group-hover:opacity-100" />}
            </motion.button>
          ))}
        </motion.nav>

        <footer className="mt-auto flex flex-wrap items-end justify-between gap-4 pt-12 text-xs text-white/40">
          <div className="font-condensed uppercase tracking-widest">
            Banco de preguntas:{" "}
            <span className="text-[#F6D77A]">
              {totals.data ? `${totals.data.real.toLocaleString("es-BO")} verificadas` : "…"}
            </span>
            {totals.data?.demo ? <span className="text-white/30"> · {totals.data.demo} DEMO de prueba</span> : null}
          </div>
          <div className="text-white/25">v1.0 · El progreso se guarda automáticamente</div>
        </footer>
      </div>

      <AnimatePresence>
        {continueOpen && (
          <motion.div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setContinueOpen(false)}
          >
            <motion.div
              className="card-stage max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl p-6 sm:rounded-xl"
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-3xl">Continuar partida</h2>
                <button onClick={() => setContinueOpen(false)} className="rounded p-2 hover:bg-white/10" aria-label="Cerrar">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mt-2 text-sm text-white/50">Partidas guardadas en la base de datos. Ninguna recarga borra el progreso.</p>

              <h3 className="mt-6 font-condensed text-sm uppercase tracking-widest text-[#C8102E]">En curso</h3>
              {active.length === 0 && <p className="mt-2 text-sm text-white/40">No hay partidas en curso.</p>}
              <div className="mt-2 flex flex-col gap-2">
                {active.map(g => (
                  <div key={g.id} className="flex flex-wrap items-center gap-3 rounded-md border border-white/10 bg-black/40 p-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-condensed text-lg font-semibold uppercase">{g.title}</div>
                      <div className="text-xs text-white/50">
                        Código {g.code} · {g.players} {g.mode === "equipos" ? "equipos" : "jugadores"} · {g.status === "lobby" ? "sin iniciar" : `ronda ${g.round}/${g.rounds}`}
                      </div>
                    </div>
                    <Link href={`/control/${g.id}`} className="btn-pelea flex items-center gap-2 rounded px-3 py-2 text-sm">
                      <Smartphone className="h-4 w-4" /> Control
                    </Link>
                    <Link href={`/tv/${g.id}`} className="btn-ghost-stage flex items-center gap-2 rounded px-3 py-2 text-sm">
                      <MonitorPlay className="h-4 w-4" /> TV
                    </Link>
                    <button
                      onClick={() => {
                        if (confirm(`¿Eliminar la partida «${g.title}» y su historial? Esta acción no se puede deshacer.`)) remove.mutate({ id: g.id });
                      }}
                      className="rounded p-2 text-white/40 hover:bg-white/10 hover:text-red-400"
                      title="Eliminar partida"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <h3 className="mt-8 font-condensed text-sm uppercase tracking-widest text-[#E8B923]">Finalizadas recientes</h3>
              {finished.length === 0 && <p className="mt-2 text-sm text-white/40">Todavía no hay partidas terminadas.</p>}
              <div className="mt-2 flex flex-col gap-2">
                {finished.map(g => (
                  <div key={g.id} className="flex items-center gap-3 rounded-md border border-white/5 bg-black/30 p-3">
                    <Trophy className="h-4 w-4 shrink-0 text-[#E8B923]" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-condensed uppercase">{g.title}</div>
                      <div className="truncate text-xs text-white/50">Campeón: {g.winnerNames.join(", ") || "—"}</div>
                    </div>
                    <Link href={`/tv/${g.id}`} className="text-sm text-white/60 underline-offset-4 hover:underline">Ver final</Link>
                    <button
                      onClick={() => {
                        if (confirm("¿Eliminar esta partida del historial?")) remove.mutate({ id: g.id });
                      }}
                      className="rounded p-2 text-white/30 hover:text-red-400"
                      title="Eliminar"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </PageShell>
  );
}
