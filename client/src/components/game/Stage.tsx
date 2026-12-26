import { cn } from "@/lib/utils";
import { remaining, useNow } from "@/lib/game";
import { sfx } from "@/lib/sound";
import type { GameState, Player } from "@shared/quiz/types";
import { WILDCARD_INFO, type WildcardId } from "@shared/quiz/types";
import { motion } from "framer-motion";
import { Snowflake } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";

/** Temporizador grande con barra/aro. Se calcula desde la marca de tiempo del servidor. */
export function StageTimer({
  timer,
  size = "md",
  sound = false,
  className,
}: {
  timer: { endsAt: number; durationMs: number } | null;
  size?: "md" | "xl";
  sound?: boolean;
  className?: string;
}) {
  const now = useNow(!!timer);
  const left = remaining(timer, now);
  const pct = timer ? Math.min(1, left / (timer.durationMs / 1000)) : 0;
  const lastTick = useRef(-1);

  useEffect(() => {
    if (!sound || !timer) return;
    const sec = Math.ceil(left);
    if (sec !== lastTick.current) {
      lastTick.current = sec;
      if (sec > 0 && sec <= 5) sfx.tick();
      if (sec === 0) sfx.timeUp();
    }
  }, [left, sound, timer]);

  const urgent = left <= 5 && left > 0;
  const d = size === "xl" ? 200 : 132;
  const stroke = size === "xl" ? 14 : 10;
  const r = (d - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = urgent ? "#FF1F3D" : pct > 0.5 ? "#E8B923" : "#FF8C00";

  return (
    <div className={cn("relative shrink-0", className)} style={{ width: d, height: d }}>
      <svg width={d} height={d} className="-rotate-90">
        <circle cx={d / 2} cy={d / 2} r={r} stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} fill="none" />
        <circle
          cx={d / 2}
          cy={d / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{ transition: "stroke 0.3s", filter: `drop-shadow(0 0 10px ${color})` }}
        />
      </svg>
      <div
        className={cn(
          "absolute inset-0 flex items-center justify-center font-display tabular-nums",
          size === "xl" ? "text-7xl" : "text-5xl",
          urgent && "text-[#FF1F3D] animate-pulse",
        )}
      >
        {timer ? Math.ceil(left) : "—"}
      </div>
    </div>
  );
}

export function WildcardChip({ id, count, compact = false }: { id: WildcardId; count: number; compact?: boolean }) {
  const info = WILDCARD_INFO[id];
  return (
    <div
      title={info.description}
      className={cn(
        "flex items-center justify-center rounded border font-condensed font-semibold uppercase tracking-wide",
        count > 0 ? "border-[#E8B923]/50 bg-[#E8B923]/10 text-[#F6D77A]" : "border-white/10 bg-white/[0.02] text-white/25",
        compact ? "h-6 min-w-7 px-1.5 text-[10px]" : "h-8 px-2 text-xs",
      )}
    >
      <span className="truncate">{info.short}</span>
      <span className="ml-1 tabular-nums opacity-80">×{count}</span>
    </div>
  );
}

/** Franja de marcador para la vista de TV. */
export function ScoreStrip({ state, big = false }: { state: GameState; big?: boolean }) {
  const sorted = useMemo(
    () => [...state.players].map((p, i) => ({ p, i })).sort((a, b) => b.p.score - a.p.score || a.i - b.i),
    [state.players],
  );
  const leader = sorted[0]?.p.id;
  const turnId = state.turnOrder[state.turnIndex % state.turnOrder.length];
  const tie = sorted.length > 1 && sorted[0].p.score === sorted[1].p.score;
  return (
    <div className={cn("flex w-full gap-2 overflow-x-auto scrollbar-thin", big ? "gap-3" : "")}>
      {sorted.map(({ p }, idx) => (
        <motion.div
          layout
          key={p.id}
          className={cn(
            "relative flex min-w-[9rem] flex-1 flex-col justify-between rounded-md border px-3 py-2",
            p.id === turnId
              ? "border-[#C8102E] bg-gradient-to-b from-[#3a0a14] to-black red-glow"
              : "border-white/10 bg-black/60",
            big ? "min-w-[12rem] px-5 py-4" : "",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-condensed text-xs uppercase tracking-widest text-white/50">
              {idx + 1}º
            </span>
            <div className="flex gap-1">
              {p.freezeRemaining > 0 && (
                <span className="flex items-center gap-1 rounded bg-sky-400/20 px-1.5 text-[10px] font-semibold text-sky-200" title={`Congelado ${p.freezeRemaining} preguntas`}>
                  <Snowflake className="h-3 w-3" /> {p.freezeRemaining}
                </span>
              )}
              {p.id === leader && !tie && p.score > 0 && <span className="text-xs">👑</span>}
            </div>
          </div>
          <div className={cn("truncate font-condensed font-semibold uppercase", big ? "text-2xl" : "text-sm")}>{p.name}</div>
          <div className={cn("font-display tabular-nums", big ? "text-4xl" : "text-2xl", "gold-text")}>
            {p.score.toLocaleString("es-BO")}
          </div>
        </motion.div>
      ))}
    </div>
  );
}

export function PlayerAvatar({ p, className }: { p: Player; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E8B923]/50 bg-[#C8102E]/25 font-display text-sm",
        className,
      )}
    >
      {p.name.slice(0, 2).toUpperCase()}
    </span>
  );
}

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
export function optionLetter(i: number) {
  return LETTERS[i] ?? String(i + 1);
}

/** Confeti dorado y rojo para la gran final. */
export function Confetti({ count = 120 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        delay: Math.random() * 2.5,
        dur: 3 + Math.random() * 3,
        size: 6 + Math.random() * 8,
        color: ["#E8B923", "#C8102E", "#F6D77A", "#FF1F3D", "#FFF"][i % 5],
        rot: Math.random() * 360,
      })),
    [count],
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {pieces.map(p => (
        <motion.div
          key={p.id}
          className="absolute top-[-5%]"
          style={{ left: `${p.x}%`, width: p.size, height: p.size * 0.45, background: p.color, rotate: p.rot }}
          animate={{ y: ["0vh", "110vh"], rotate: [p.rot, p.rot + 540], opacity: [1, 1, 0.8] }}
          transition={{ duration: p.dur, delay: p.delay, repeat: Infinity, ease: "linear" }}
        />
      ))}
    </div>
  );
}
