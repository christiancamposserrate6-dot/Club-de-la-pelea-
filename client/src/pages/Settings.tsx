import { PageHeader, PageShell } from "@/components/game/PageShell";
import { sfx, setSoundEnabled, soundEnabled } from "@/lib/sound";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { defaultSettings, WILDCARD_IDS, WILDCARD_INFO, type GameSettings } from "@shared/quiz/types";
import { Save } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link } from "wouter";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 py-3 last:border-0">
      <span className="font-condensed uppercase text-white/70">{label}</span>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

export default function Settings() {
  const defaultsQ = trpc.config.defaults.useQuery();
  const [s, setS] = useState<GameSettings>(defaultSettings());
  const [pin, setPin] = useState("");
  const [sound, setSound] = useState(soundEnabled());
  const save = trpc.admin.saveDefaults.useMutation({
    onSuccess: () => toast.success("Configuración guardada. Se aplicará a las nuevas partidas."),
    onError: e => toast.error(e.message),
  });

  useEffect(() => {
    if (defaultsQ.data) {
      const d = defaultSettings();
      setS({ ...d, ...defaultsQ.data, wildcards: { ...d.wildcards, ...(defaultsQ.data.wildcards ?? {}), uses: { ...d.wildcards.uses, ...(defaultsQ.data.wildcards?.uses ?? {}) } } });
    }
  }, [defaultsQ.data]);

  const upd = <K extends keyof GameSettings>(k: K, v: GameSettings[K]) => setS(x => ({ ...x, [k]: v }));
  const num = (v: string, min: number, max: number, fallback: number) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };
  const choice = <T extends string>(v: T, opts: { v: T; l: string }[], on: (x: T) => void) => (
    <div className="flex flex-wrap gap-1.5">
      {opts.map(o => (
        <button key={o.v} onClick={() => { sfx.click(); on(o.v); }} className={cn("rounded border px-3 py-1.5 text-sm", v === o.v ? "border-[#C8102E] bg-[#C8102E]/20" : "border-white/10")}>
          {o.l}
        </button>
      ))}
    </div>
  );
  const toggle = (v: boolean, on: (x: boolean) => void) => (
    <button onClick={() => { sfx.click(); on(!v); }} className={cn("rounded border px-4 py-1.5 text-sm", v ? "border-[#E8B923] bg-[#E8B923]/15 text-[#F6D77A]" : "border-white/10 text-white/50")}>
      {v ? "Activado" : "Desactivado"}
    </button>
  );

  return (
    <PageShell>
      <PageHeader title="Configuración" />
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
        <section className="card-stage rounded-lg p-5">
          <h2 className="font-display text-xl uppercase">Valores por defecto de nuevas partidas</h2>
          <p className="text-sm text-white/45">Se cargan al abrir «Nueva partida». Cada partida puede cambiarlos luego.</p>
          <div className="mt-3">
            <Row label="Rondas">
              <input type="number" min={1} max={20} value={s.rounds} onChange={e => upd("rounds", num(e.target.value, 1, 20, s.rounds))} className="w-20 rounded border border-white/15 bg-black/60 px-2 py-1 text-right" />
            </Row>
            <Row label="Tiempo para responder (s)">
              <input type="number" min={5} max={180} value={s.timeSeconds} onChange={e => upd("timeSeconds", num(e.target.value, 5, 180, s.timeSeconds))} className="w-20 rounded border border-white/15 bg-black/60 px-2 py-1 text-right" />
            </Row>
            <Row label="Tiempo para pulsar (s)">
              <input type="number" min={3} max={120} value={s.buzzSeconds} onChange={e => upd("buzzSeconds", num(e.target.value, 3, 120, s.buzzSeconds))} className="w-20 rounded border border-white/15 bg-black/60 px-2 py-1 text-right" />
            </Row>
            <Row label="Modalidad">
              {choice(s.mode, [{ v: "individual", l: "Individual" }, { v: "equipos", l: "Equipos" }], v => upd("mode", v))}
            </Row>
            <Row label="Turnos por participante (ronda)">
              <input type="number" min={1} max={20} value={s.turnsPerPlayer ?? 5} onChange={e => upd("turnsPerPlayer", num(e.target.value, 1, 20, 5))} className="w-20 rounded border border-white/15 bg-black/60 px-2 py-1 text-right" />
            </Row>
            <Row label="Modo de respuesta">
              {choice(s.answerMode, [{ v: "pulsadores", l: "Pulsadores" }, { v: "turnos", l: "Por turnos" }], v => upd("answerMode", v))}
            </Row>
            <Row label="Comodines">{toggle(s.wildcards.enabled, v => upd("wildcards", { ...s.wildcards, enabled: v }))}</Row>
            {s.wildcards.enabled &&
              WILDCARD_IDS.map(id => (
                <Row key={id} label={`Usos: ${WILDCARD_INFO[id].name}`}>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={s.wildcards.uses[id] ?? 0}
                    onChange={e => upd("wildcards", { ...s.wildcards, uses: { ...s.wildcards.uses, [id]: num(e.target.value, 0, 10, 0) } })}
                    className="w-20 rounded border border-white/15 bg-black/60 px-2 py-1 text-right"
                  />
                </Row>
              ))}
            {s.wildcards.enabled && (
              <Row label="Congelamiento (preguntas)">
                <input type="number" min={1} max={10} value={s.wildcards.freezeQuestions} onChange={e => upd("wildcards", { ...s.wildcards, freezeQuestions: num(e.target.value, 1, 10, 2) })} className="w-20 rounded border border-white/15 bg-black/60 px-2 py-1 text-right" />
              </Row>
            )}
            <Row label="Apuestas">{toggle(s.bets.enabled, v => upd("bets", { enabled: v }))}</Row>
            <Row label="Robo de preguntas">{toggle(s.steal.enabled, v => upd("steal", { ...s.steal, enabled: v }))}</Row>
            <Row label="Puntos del robo">
              {choice(s.steal.points, [{ v: "completos", l: "Completos" }, { v: "mitad", l: "Mitad" }], v => upd("steal", { ...s.steal, points: v }))}
            </Row>
            <Row label="Ronda relámpago final">{toggle(s.lightningLastRound, v => upd("lightningLastRound", v))}</Row>
            <Row label="Incluir preguntas DEMO">{toggle(s.includeDemo, v => upd("includeDemo", v))}</Row>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={pin}
              onChange={e => setPin(e.target.value)}
              placeholder="PIN de administración"
              className="rounded border border-white/15 bg-black/60 px-3 py-2"
            />
            <button
              onClick={() => save.mutate({ pin, defaults: s })}
              disabled={!pin || save.isPending}
              className="btn-pelea flex items-center gap-2 rounded px-4 py-2"
            >
              <Save className="h-4 w-4" /> Guardar
            </button>
            <button onClick={() => setS(defaultSettings())} className="btn-ghost-stage rounded px-4 py-2 text-sm">
              Valores de fábrica
            </button>
          </div>
        </section>

        <section className="card-stage rounded-lg p-5">
          <h2 className="font-display text-xl uppercase">Pantalla y sonido</h2>
          <div className="mt-3">
            <Row label="Efectos de sonido">
              <button
                onClick={() => {
                  const v = !sound;
                  setSound(v);
                  setSoundEnabled(v);
                  if (v) sfx.correct();
                }}
                className={cn("rounded border px-4 py-1.5 text-sm", sound ? "border-[#E8B923] bg-[#E8B923]/15 text-[#F6D77A]" : "border-white/10 text-white/50")}
              >
                {sound ? "Activados" : "Silenciados"}
              </button>
            </Row>
          </div>
          <p className="mt-3 text-sm text-white/45">
            El sonido se configura por dispositivo: activa el sonido en la pantalla de TV para los efectos del programa.
          </p>
        </section>

        <section className="card-stage rounded-lg p-5">
          <h2 className="font-display text-xl uppercase">Acceso administrativo</h2>
          <p className="mt-1 text-sm text-white/50">El banco de preguntas se gestiona con un PIN desde el acceso discreto de la administración.</p>
          <Link href="/admin" className="btn-ghost-stage mt-3 inline-block rounded px-4 py-2 text-sm">
            Abrir administración de preguntas
          </Link>
        </section>
      </div>
    </PageShell>
  );
}
