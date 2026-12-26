import { trpc } from "@/lib/trpc";
import type { GameState } from "@shared/quiz/types";
import { useEffect, useRef, useState } from "react";

/** Consulta del estado de la partida con refresco periódico (sincroniza TV y control). */
export function useGame(id: string | undefined, opts: { interval?: number; enabled?: boolean } = {}) {
  return trpc.game.get.useQuery(
    { id: id ?? "" },
    {
      enabled: !!id && (opts.enabled ?? true),
      refetchInterval: opts.interval ?? 1500,
      refetchIntervalInBackground: true,
      refetchOnWindowFocus: true,
      retry: 2,
    },
  );
}

/** Reloj local de ~10 fps para animar temporizadores. */
export function useNow(active = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(t);
  }, [active]);
  return now;
}

/** Segundos restantes de un temporizador (0 cuando terminó). */
export function remaining(timer: { endsAt: number } | null | undefined, now: number) {
  if (!timer) return 0;
  return Math.max(0, (timer.endsAt - now) / 1000);
}

export function fmtSeconds(sec: number) {
  const s = Math.ceil(sec);
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : String(s);
}

/** Ejecuta un callback una vez cuando cambia un valor (para sonidos en eventos). */
export function useOnChange<T>(value: T, cb: (prev: T | undefined, next: T) => void) {
  const prev = useRef<T | undefined>(undefined);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      prev.current = value;
      return;
    }
    if (prev.current !== value) {
      cb(prev.current, value);
      prev.current = value;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
}

export function playerById(state: GameState, id: string | null | undefined) {
  if (!id) return null;
  return state.players.find(p => p.id === id) ?? null;
}

export function ranking(state: GameState) {
  return [...state.players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export function currentTurn(state: GameState) {
  if (!state.turnOrder.length) return null;
  return playerById(state, state.turnOrder[state.turnIndex % state.turnOrder.length]);
}
