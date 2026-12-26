import { setSoundEnabled, soundEnabled } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { Volume2, VolumeX } from "lucide-react";
import { useState, type ReactNode } from "react";

/** Contenedor común de páginas (excepto TV y Control, que tienen su propio layout). */
export function PageShell({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("min-h-screen bg-black text-[#F5F1EA]", className)}>{children}</div>;
}

export function SoundToggle({ className }: { className?: string }) {
  const [on, setOn] = useState(soundEnabled());
  return (
    <button
      onClick={() => {
        const v = !on;
        setOn(v);
        setSoundEnabled(v);
      }}
      className={cn("flex h-10 w-10 items-center justify-center rounded-md btn-ghost-stage", className)}
      title={on ? "Silenciar" : "Activar sonido"}
      aria-label={on ? "Silenciar" : "Activar sonido"}
    >
      {on ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 opacity-50" />}
    </button>
  );
}

export function PageHeader({ title, back = "/", right }: { title: string; back?: string | null; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/5 bg-black/80 px-4 py-3 backdrop-blur">
      {back && (
        <a href={back} className="font-condensed text-sm uppercase tracking-widest text-white/60 hover:text-white">
          ← Volver
        </a>
      )}
      <h1 className="font-display text-2xl uppercase">{title}</h1>
      <div className="ml-auto flex items-center gap-2">
        {right}
        <SoundToggle />
      </div>
    </header>
  );
}

export function PinGate({ onSubmit, error, loading }: { onSubmit: (pin: string) => void; error?: string | null; loading?: boolean }) {
  const [pin, setPin] = useState("");
  return (
    <form
      onSubmit={e => {
        e.preventDefault();
        if (pin.trim()) onSubmit(pin.trim());
      }}
      className="mx-auto mt-20 w-full max-w-sm px-6 text-center"
    >
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#C8102E]/50 bg-[#C8102E]/10">🔒</div>
      <h2 className="mt-6 font-display text-3xl">Acceso restringido</h2>
      <p className="mt-2 text-sm text-white/50">Ingresa el PIN de administración para gestionar el banco de preguntas.</p>
      <input
        type="password"
        inputMode="numeric"
        autoFocus
        value={pin}
        onChange={e => setPin(e.target.value)}
        placeholder="PIN"
        className="mt-6 w-full rounded-md border border-white/15 bg-black/60 px-4 py-4 text-center font-display text-3xl tracking-[0.5em] outline-none focus:border-[#E8B923]"
      />
      {error && <p className="mt-3 text-sm text-[#FF1F3D]">{error}</p>}
      <button type="submit" disabled={loading || !pin.trim()} className="btn-pelea mt-5 w-full rounded-md py-3 text-xl">
        Entrar
      </button>
      <p className="mt-4 text-xs text-white/30">PIN inicial: 2001 (cámbialo en Administración → Seguridad).</p>
    </form>
  );
}
