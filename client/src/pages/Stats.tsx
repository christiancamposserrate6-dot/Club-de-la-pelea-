import { PageHeader, PageShell } from "@/components/game/PageShell";
import { trpc } from "@/lib/trpc";
import { WILDCARD_INFO, type WildcardId } from "@shared/quiz/types";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link } from "wouter";

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="card-stage rounded-lg p-4">
      <div className="font-condensed text-xs uppercase tracking-widest text-white/45">{label}</div>
      <div className="mt-1 font-display text-4xl gold-text">{value}</div>
      {sub && <div className="text-xs text-white/40">{sub}</div>}
    </div>
  );
}

export default function Stats() {
  const overview = trpc.stats.overview.useQuery();
  const bank = trpc.catalog.categories.useQuery();

  return (
    <PageShell>
      <PageHeader title="Estadísticas" />
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
        {overview.isLoading && <div className="text-white/50">Cargando…</div>}
        {overview.data && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Partidas jugadas" value={overview.data.finishedGames} sub={`${overview.data.inProgress} en curso`} />
              <Stat label="Respuestas correctas" value={`${overview.data.correctRate}%`} />
              <Stat label="Robos intentados" value={overview.data.steals} />
              <Stat label="Prom. preguntas/partida" value={overview.data.averageQuestionsPerGame} />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="card-stage rounded-lg p-5">
                <h2 className="font-display text-xl uppercase">Comodines usados</h2>
                {overview.data.wildcards.length === 0 ? (
                  <p className="mt-2 text-sm text-white/40">Todavía no se usaron comodines.</p>
                ) : (
                  <div className="mt-3 flex flex-col gap-2">
                    {overview.data.wildcards
                      .sort((a, b) => b.count - a.count)
                      .map(w => {
                        const max = Math.max(...overview.data!.wildcards.map(x => x.count));
                        return (
                          <div key={w.id} className="flex items-center gap-3">
                            <span className="w-36 text-sm">{WILDCARD_INFO[w.id as WildcardId]?.name ?? w.id}</span>
                            <div className="h-3 flex-1 overflow-hidden rounded bg-white/5">
                              <div className="h-full bg-gradient-to-r from-[#C8102E] to-[#E8B923]" style={{ width: `${(w.count / max) * 100}%` }} />
                            </div>
                            <span className="w-8 text-right font-display">{w.count}</span>
                          </div>
                        );
                      })}
                  </div>
                )}
              </section>

              <section className="card-stage rounded-lg p-5">
                <h2 className="font-display text-xl uppercase">Más victorias</h2>
                {overview.data.topWinners.length === 0 ? (
                  <p className="mt-2 text-sm text-white/40">Aún no hay campeones.</p>
                ) : (
                  <div className="mt-3 flex flex-col gap-1.5">
                    {overview.data.topWinners.map((w, i) => (
                      <div key={w.name} className="flex items-center gap-3 rounded border border-white/5 bg-black/30 px-3 py-2">
                        <span className="w-5 text-white/40">{i + 1}</span>
                        <span className="flex-1 font-condensed font-semibold uppercase">{w.name}</span>
                        <span className="font-display text-xl text-[#F6D77A]">{w.wins}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <section className="card-stage rounded-lg p-5">
              <h2 className="font-display text-xl uppercase">Últimas finales</h2>
              {overview.data.recent.length === 0 ? (
                <p className="mt-2 text-sm text-white/40">Aún no hay partidas terminadas.</p>
              ) : (
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {overview.data.recent.map(g => (
                    <Link key={g.id} href={`/tv/${g.id}`} className="block rounded-md border border-white/10 bg-black/30 p-3 transition hover:border-[#E8B923]/50">
                      <div className="flex items-center justify-between">
                        <span className="font-condensed text-lg font-semibold uppercase">{g.title}</span>
                        <span className="text-xs text-white/40">{g.finishedAt ? new Date(g.finishedAt).toLocaleDateString("es-BO") : ""}</span>
                      </div>
                      <div className="text-xs text-[#E8B923]">Campeón: {g.winnerNames.join(", ")}</div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {[...g.players].sort((a, b) => b.score - a.score).map(p => (
                          <span key={p.name} className="rounded bg-white/5 px-2 py-0.5 text-xs">
                            {p.name} <b className="text-[#F6D77A]">{p.score}</b>
                          </span>
                        ))}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        <section className="card-stage rounded-lg p-5">
          <h2 className="font-display text-xl uppercase">Banco de preguntas por categoría</h2>
          <p className="text-sm text-white/45">Cantidad real cargada (sin contar DEMO). Meta: más de 1.500 preguntas verificadas.</p>
          <div className="mt-4 h-72 w-full">
            {bank.data && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bank.data.map(c => ({ name: c.name, real: c.real, demo: c.total - c.real }))} margin={{ left: -20 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 10 }} interval={0} angle={-40} textAnchor="end" height={80} />
                  <YAxis tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "#120e0e", border: "1px solid rgba(255,255,255,0.1)" }} />
                  <Bar dataKey="real" name="Verificadas" stackId="a" fill="#C8102E" />
                  <Bar dataKey="demo" name="DEMO" stackId="a" fill="#6b6b6b" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>
    </PageShell>
  );
}
