import { PageHeader, PageShell } from "@/components/game/PageShell";
import { trpc } from "@/lib/trpc";
import { sfx } from "@/lib/sound";
import { cn } from "@/lib/utils";
import {
  WILDCARD_IDS,
  WILDCARD_INFO,
  defaultSettings,
  type GameSettings,
  type WildcardId,
} from "@shared/quiz/types";
import { AlertTriangle, Check, Minus, Plus, Shuffle, Sparkles, Trash2, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

type Participant = { name: string; members: string[] };

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card-stage rounded-lg p-5">
      <h2 className="font-display text-xl uppercase tracking-wide text-[#F5F1EA]">{title}</h2>
      {hint && <p className="mt-1 text-sm text-white/45">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; sub?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="grid gap-2 sm:grid-flow-col sm:auto-cols-fr">
      {options.map(o => (
        <button
          key={o.value}
          onClick={() => {
            sfx.click();
            onChange(o.value);
          }}
          className={cn(
            "rounded-md border px-4 py-3 text-left transition",
            value === o.value ? "border-[#C8102E] bg-[#C8102E]/15 red-glow" : "border-white/10 bg-black/40 hover:border-white/25",
          )}
        >
          <div className="font-condensed text-base font-semibold uppercase">{o.label}</div>
          {o.sub && <div className="text-xs text-white/45">{o.sub}</div>}
        </button>
      ))}
    </div>
  );
}

function Toggle({ checked, onChange, label, sub }: { checked: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) {
  return (
    <button onClick={() => { sfx.click(); onChange(!checked); }} className="flex w-full items-center gap-4 rounded-md border border-white/10 bg-black/40 px-4 py-3 text-left">
      <div className="flex-1">
        <div className="font-condensed font-semibold uppercase">{label}</div>
        {sub && <div className="text-xs text-white/45">{sub}</div>}
      </div>
      <div className={cn("relative h-7 w-12 rounded-full transition", checked ? "bg-[#C8102E]" : "bg-white/15")}>
        <div className={cn("absolute top-1 h-5 w-5 rounded-full bg-white transition-all", checked ? "left-6" : "left-1")} />
      </div>
    </button>
  );
}

function Stepper({ value, min, max, onChange, unit }: { value: number; min: number; max: number; onChange: (v: number) => void; unit?: string }) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  return (
    <div className="flex items-center gap-2">
      <button className="btn-ghost-stage h-10 w-10 rounded-md" onClick={() => set(value - 1)} aria-label="Menos">
        <Minus className="mx-auto h-4 w-4" />
      </button>
      <div className="min-w-24 text-center font-display text-2xl tabular-nums">
        {value}
        {unit && <span className="ml-1 text-sm text-white/50">{unit}</span>}
      </div>
      <button className="btn-ghost-stage h-10 w-10 rounded-md" onClick={() => set(value + 1)} aria-label="Más">
        <Plus className="mx-auto h-4 w-4" />
      </button>
    </div>
  );
}

function CategoryPicker({
  categories,
  selected,
  includeDemo,
  onToggle,
}: {
  categories: { id: number; name: string; color: string; total: number; real: number; active: boolean }[];
  selected: number[];
  includeDemo: boolean;
  onToggle: (id: number) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {categories.map(category => {
        const checked = selected.includes(category.id);
        const available = (includeDemo ? category.total : category.real) > 0;
        return (
          <button
            key={category.id}
            type="button"
            disabled={!available && !checked}
            aria-pressed={checked}
            onClick={() => onToggle(category.id)}
            className={cn(
              "relative min-h-16 overflow-hidden rounded-lg border px-3 py-2 text-left transition",
              checked ? "border-[#E8B923] bg-[#E8B923]/15 gold-glow" : "border-white/10 bg-black/35 hover:border-white/30",
              !available && !checked && "cursor-not-allowed opacity-35",
            )}
          >
            <span className="absolute inset-y-0 left-0 w-1" style={{ background: category.color }} />
            <span className="flex items-start gap-2 pl-1">
              <span className="min-w-0 flex-1 font-condensed text-sm font-semibold uppercase leading-tight">{category.name}</span>
              {checked && <Check className="h-4 w-4 shrink-0 text-[#E8B923]" />}
            </span>
            <span className="mt-1 block pl-1 text-[10px] uppercase tracking-wider text-white/40">
              {available ? `${includeDemo ? category.total : category.real} preguntas` : "Sin banco disponible"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default function Setup() {
  const [, navigate] = useLocation();
  const defaultsQ = trpc.config.defaults.useQuery();
  const catsQ = trpc.catalog.categories.useQuery();
  const [title, setTitle] = useState("La Gran Noche");
  const [settings, setSettings] = useState<GameSettings>(defaultSettings());
  const [participants, setParticipants] = useState<Participant[]>([{ name: "", members: [] }, { name: "", members: [] }]);
  const [randomCount, setRandomCount] = useState(4);
  const [randomNames, setRandomNames] = useState("");

  useEffect(() => {
    if (defaultsQ.data) setSettings({ ...defaultSettings(), ...defaultsQ.data, wildcards: { ...defaultSettings().wildcards, ...(defaultsQ.data.wildcards ?? {}) } });
  }, [defaultsQ.data]);

  const create = trpc.game.create.useMutation({
    onSuccess: state => {
      sfx.whoosh();
      navigate(`/control/${state.id}`);
    },
    onError: e => toast.error(e.message),
  });

  const upd = <K extends keyof GameSettings>(k: K, v: GameSettings[K]) => setSettings(s => ({ ...s, [k]: v }));
  const isTeams = settings.mode === "equipos";
  const categories = catsQ.data ?? [];
  const roundCategories = settings.roundCategories ?? [];

  const playable = useMemo(() => {
    const cats = catsQ.data ?? [];
    return {
      withQuestions: cats.filter(c => (settings.includeDemo ? c.total : c.real) > 0).length,
      empty: cats.filter(c => (settings.includeDemo ? c.total : c.real) === 0),
    };
  }, [catsQ.data, settings.includeDemo]);

  const setCount = (n: number) => {
    const c = Math.max(2, Math.min(10, n));
    setParticipants(prev => {
      const next = [...prev];
      while (next.length < c) next.push({ name: "", members: [] });
      return next.slice(0, c);
    });
  };

  const randomizeTeams = () => {
    const members = randomNames.split(/[,\n;]+/).map(s => s.trim()).filter(Boolean);
    const teams: Participant[] = Array.from({ length: randomCount }, (_, i) => ({ name: `Equipo ${i + 1}`, members: [] }));
    members.forEach((m, i) => teams[i % teams.length].members.push(m));
    setParticipants(teams);
    sfx.wildcard();
  };

  const randomizeIndividuals = () => {
    const names = randomNames.split(/[,\n;]+/).map(s => s.trim()).filter(Boolean).slice(0, 10);
    if (names.length < 2) {
      toast.error("Escribe al menos dos nombres separados por coma");
      return;
    }
    setParticipants(names.map(n => ({ name: n, members: [] })));
    sfx.wildcard();
  };

  const submit = () => {
    const names = participants.map(p => p.name.trim());
    if (names.some(n => !n)) return toast.error(isTeams ? "Todos los equipos necesitan nombre" : "Todos los participantes necesitan nombre");
    if (new Set(names.map(n => n.toLowerCase())).size !== names.length) return toast.error("Hay nombres repetidos");
    if (settings.categoryMode === "manual") {
      const missing = Array.from({ length: settings.rounds }, (_, i) => (roundCategories[i] ?? []).length !== 5 ? i + 1 : 0).filter(Boolean);
      if (missing.length) return toast.error(`Elige exactamente cinco categorías para la ronda ${missing[0]}`);
    }
    create.mutate({ title, settings, participants });
  };

  const updateRounds = (rounds: number) => {
    setSettings(prev => ({ ...prev, rounds, roundCategories: (prev.roundCategories ?? []).slice(0, rounds) }));
  };

  const toggleRoundCategory = (roundIndex: number, categoryId: number) => {
    setSettings(prev => {
      const next = Array.from({ length: Math.max(prev.rounds, roundIndex + 1) }, (_, i) => [...(prev.roundCategories?.[i] ?? [])]);
      const current = next[roundIndex] ?? [];
      if (current.includes(categoryId)) next[roundIndex] = current.filter(id => id !== categoryId);
      else if (current.length >= 5) {
        toast.error("Cada ronda admite exactamente cinco categorías");
        return prev;
      } else next[roundIndex] = [...current, categoryId];
      return { ...prev, roundCategories: next };
    });
  };

  return (
    <PageShell>
      <PageHeader title="Nueva partida" />
      <div className="mx-auto grid max-w-6xl gap-5 px-4 py-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col gap-5">
          <Section title="Título de la partida">
            <input
              value={title}
              maxLength={80}
              onChange={e => setTitle(e.target.value)}
              className="w-full rounded-md border border-white/15 bg-black/60 px-4 py-3 font-condensed text-xl outline-none focus:border-[#E8B923]"
              placeholder="Ej. Navidad 2026"
            />
          </Section>

          <Section title="Modalidad" hint="Juegan personas o equipos. El marcador, los comodines y el robo funcionan igual.">
            <Segmented
              value={settings.mode}
              onChange={v => upd("mode", v)}
              options={[
                { value: "individual", label: "Individual", sub: "2 a 10 jugadores" },
                { value: "equipos", label: "Por equipos", sub: "2 a 10 equipos" },
              ]}
            />
          </Section>

          <Section title={isTeams ? "Equipos y jugadores" : "Participantes"} hint={isTeams ? "Crea los equipos manualmente o reparte los nombres al azar." : "Registra entre 2 y 10 nombres."}>
            <div className="mb-4 flex items-center gap-4">
              <Users className="h-5 w-5 text-[#E8B923]" />
              <Stepper value={participants.length} min={2} max={10} onChange={setCount} unit={isTeams ? "equipos" : "jugadores"} />
            </div>
            <div className="flex flex-col gap-3">
              {participants.map((p, i) => (
                <div key={i} className="rounded-md border border-white/10 bg-black/40 p-3">
                  <div className="flex items-center gap-2">
                    <span className="w-6 text-center font-display text-white/40">{i + 1}</span>
                    <input
                      value={p.name}
                      maxLength={40}
                      onChange={e => setParticipants(prev => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      placeholder={isTeams ? `Equipo ${i + 1}` : `Jugador ${i + 1}`}
                      className="min-w-0 flex-1 rounded border border-white/10 bg-black/60 px-3 py-2 font-condensed text-lg outline-none focus:border-[#C8102E]"
                    />
                  </div>
                  {isTeams && (
                    <div className="mt-2 flex items-center gap-2 pl-8">
                      <input
                        value={p.members.join(", ")}
                        onChange={e => setParticipants(prev => prev.map((x, j) => (j === i ? { ...x, members: e.target.value.split(",").map(s => s.trim()).filter(Boolean).slice(0, 20) } : x)))}
                        placeholder="Integrantes (separados por coma, opcional)"
                        className="min-w-0 flex-1 rounded border border-white/5 bg-black/30 px-3 py-1.5 text-sm text-white/80 outline-none focus:border-[#C8102E]"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-md border border-dashed border-white/15 p-4">
              <div className="font-condensed text-sm font-semibold uppercase tracking-wide text-[#E8B923]">
                {isTeams ? "Creación aleatoria de equipos" : "Registro rápido por lista"}
              </div>
              {isTeams && (
                <div className="mt-3 flex items-center gap-3">
                  <span className="text-sm text-white/60">Número de equipos</span>
                  <Stepper value={randomCount} min={2} max={10} onChange={setRandomCount} />
                </div>
              )}
              <textarea
                value={randomNames}
                onChange={e => setRandomNames(e.target.value)}
                rows={2}
                placeholder={isTeams ? "Ana, Beto, Caro, Dani, Efraín, Fátima…" : "Ana, Beto, Caro, Dani…"}
                className="mt-3 w-full rounded border border-white/10 bg-black/60 px-3 py-2 text-sm outline-none focus:border-[#C8102E]"
              />
              <button
                onClick={isTeams ? randomizeTeams : randomizeIndividuals}
                className="btn-gold mt-3 flex items-center gap-2 rounded px-4 py-2 text-sm"
              >
                <Shuffle className="h-4 w-4" /> {isTeams ? "Repartir nombres al azar" : "Usar lista de nombres"}
              </button>
            </div>
          </Section>
        </div>

        <div className="flex flex-col gap-5">
          <Section title="Estructura">
            <div className="grid grid-cols-1 gap-4">
              <div className="flex items-center justify-between">
                <span className="font-condensed uppercase text-white/70">Rondas</span>
                <Stepper value={settings.rounds} min={1} max={20} onChange={updateRounds} />
              </div>
              <div className="flex items-center justify-between">
                <span className="font-condensed uppercase text-white/70">Tiempo para responder</span>
                <Stepper value={settings.timeSeconds} min={5} max={180} onChange={v => upd("timeSeconds", v)} unit="s" />
              </div>
              <div className="flex items-center justify-between">
                <span className="font-condensed uppercase text-white/70">Tiempo para pulsar</span>
                <Stepper value={settings.buzzSeconds} min={3} max={120} onChange={v => upd("buzzSeconds", v)} unit="s" />
              </div>
              <Toggle checked={settings.lightningLastRound} onChange={v => upd("lightningLastRound", v)} label="Ronda relámpago final" sub="La última ronda: mitad de tiempo y puntos dobles" />
            </div>
          </Section>

          <Section title="Categorías del tablero" hint="Cada ronda muestra cinco columnas y 25 preguntas reales, una por categoría y dificultad.">
            <Segmented
              value={settings.categoryMode}
              onChange={v => upd("categoryMode", v)}
              options={[
                { value: "manual", label: "Elegir categorías", sub: "Selecciona cinco por ronda" },
                { value: "automatic", label: "Sorteo automático", sub: "Rota categorías al azar" },
              ]}
            />
            {settings.categoryMode === "automatic" ? (
              <div className="mt-4 flex items-start gap-3 rounded-lg border border-[#C8102E]/30 bg-[#C8102E]/10 p-4 text-sm">
                <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#E8B923]" />
                <div>
                  <div className="font-condensed text-base font-semibold uppercase text-[#F6D77A]">Sorteo persistido por ronda</div>
                  <p className="mt-1 text-white/55">El servidor sortea cinco categorías distintas, evita repetirlas hasta agotar las disponibles y guarda el resultado para que TV y control vean el mismo tablero.</p>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-4">
                {Array.from({ length: settings.rounds }, (_, roundIndex) => {
                  const selected = roundCategories[roundIndex] ?? [];
                  return (
                    <div key={roundIndex} className="rounded-lg border border-white/10 bg-black/25 p-3">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div className="font-display text-lg uppercase">Ronda {roundIndex + 1}</div>
                        <div className={cn("font-condensed text-sm uppercase tracking-wider", selected.length === 5 ? "text-[#E8B923]" : "text-white/45")}>{selected.length}/5 seleccionadas</div>
                      </div>
                      <CategoryPicker categories={categories} selected={selected} includeDemo={settings.includeDemo} onToggle={id => toggleRoundCategory(roundIndex, id)} />
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          <Section title="Tablero y turnos">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-condensed uppercase text-white/70">Turnos por participante en cada ronda</span>
              <Stepper value={settings.turnsPerPlayer ?? 5} min={1} max={20} onChange={v => upd("turnsPerPlayer", v)} />
            </div>
            <p className="text-xs text-white/45">
              Cada ronda abre un tablero de 5 categorías × 5 niveles (100 a 500 pts). El turno puede abrir cualquier casilla; la ronda termina al completar los turnos o agotar el tablero.
            </p>
            <div className="mt-4">
              <div className="mb-2 font-condensed text-sm uppercase text-white/70">Modo de respuesta</div>
              <Segmented
                value={settings.answerMode}
                onChange={v => upd("answerMode", v)}
                options={[
                  { value: "pulsadores", label: "Pulsadores", sub: "El primero que pulse responde" },
                  { value: "turnos", label: "Por turnos", sub: "Responde el dueño del turno" },
                ]}
              />
            </div>
          </Section>

          <Section title="Reglas especiales">
            <div className="flex flex-col gap-3">
              <Toggle
                checked={settings.wildcards.enabled}
                onChange={v => upd("wildcards", { ...settings.wildcards, enabled: v })}
                label="Comodines"
                sub="Duplicar · Eliminar dos · Cambiar · Robar · Congelar"
              />
              {settings.wildcards.enabled && (
                <div className="grid grid-cols-1 gap-2 rounded-md border border-white/10 bg-black/30 p-3 sm:grid-cols-2">
                  {WILDCARD_IDS.map(id => (
                    <div key={id} className="flex items-center justify-between gap-2">
                      <span className="text-sm" title={WILDCARD_INFO[id].description}>{WILDCARD_INFO[id].name}</span>
                      <Stepper
                        value={settings.wildcards.uses[id] ?? 0}
                        min={0}
                        max={10}
                        onChange={v => upd("wildcards", { ...settings.wildcards, uses: { ...settings.wildcards.uses, [id]: v } })}
                      />
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-2 sm:col-span-2">
                    <span className="text-sm">Duración del congelamiento</span>
                    <Stepper value={settings.wildcards.freezeQuestions} min={1} max={10} onChange={v => upd("wildcards", { ...settings.wildcards, freezeQuestions: v })} unit="preg." />
                  </div>
                </div>
              )}
              <Toggle checked={settings.bets.enabled} onChange={v => upd("bets", { enabled: v })} label="Apuestas" sub="Arriesgar puntos antes de responder" />
              <Toggle checked={settings.steal.enabled} onChange={v => upd("steal", { ...settings.steal, enabled: v })} label="Robo de preguntas" sub="Si alguien falla, los demás pueden robar" />
              {settings.steal.enabled && (
                <div className="grid gap-2 rounded-md border border-white/10 bg-black/30 p-3">
                  <Segmented
                    value={settings.steal.points}
                    onChange={v => upd("steal", { ...settings.steal, points: v })}
                    options={[
                      { value: "completos", label: "Puntos completos" },
                      { value: "mitad", label: "Mitad de puntos" },
                    ]}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Máximo de robos por pregunta</span>
                    <Stepper value={settings.steal.maxSteals} min={1} max={10} onChange={v => upd("steal", { ...settings.steal, maxSteals: v })} />
                  </div>
                </div>
              )}
            </div>
          </Section>

          <Section title="Banco de preguntas" hint="Las preguntas DEMO están marcadas en pantalla y no cuentan como banco real.">
            <Toggle checked={settings.includeDemo} onChange={v => upd("includeDemo", v)} label="Incluir preguntas DEMO" sub="Útil para probar; desactívalo para usar solo preguntas verificadas" />
            <div className="mt-3 flex items-start gap-2 rounded-md border border-[#E8B923]/30 bg-[#E8B923]/5 p-3 text-sm">
              {playable.withQuestions === 0 ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF1F3D]" /> : <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#E8B923]" />}
              <div>
                <div>
                  <b>{playable.withQuestions}</b> de {(catsQ.data ?? []).length || 25} categorías tienen preguntas disponibles.
                </div>
                {playable.empty.length > 0 && playable.withQuestions > 0 && (
                  <div className="mt-1 text-white/50">Sin preguntas: {playable.empty.map(c => c.name).join(", ")}</div>
                )}
                {playable.withQuestions === 0 && (
                  <div className="mt-1 text-white/60">Importa preguntas desde Administración o activa las DEMO para jugar ahora.</div>
                )}
              </div>
            </div>
          </Section>

          <button onClick={submit} disabled={create.isPending} className="btn-pelea rounded-lg py-5 text-3xl shadow-2xl">
            {create.isPending ? "Creando…" : "Abrir las puertas"}
          </button>
          <button
            onClick={() => {
              setSettings(defaultSettings());
              setParticipants([{ name: "", members: [] }, { name: "", members: [] }]);
              setRandomNames("");
              setTitle("La Gran Noche");
              toast.success("Formulario restablecido");
            }}
            className="mb-6 flex items-center justify-center gap-2 text-sm text-white/40 hover:text-white"
          >
            <Trash2 className="h-4 w-4" /> Restablecer formulario
          </button>
        </div>
      </div>
    </PageShell>
  );
}
