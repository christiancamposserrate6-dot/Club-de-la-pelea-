// Tablero fijo 5×5 (5 categorías × 5 dificultades). Lo comparten la vista de TV (solo lectura)
// y el Control (casillas pulsables para el turno actual).
import { cn } from "@/lib/utils";
import { BOARD_ROWS, DIFFICULTY_POINTS, type BoardCell, type GameState } from "@shared/quiz/types";
import { motion } from "framer-motion";
import { Ban } from "lucide-react";

type Props = {
  state: GameState;
  /** Si se pasa, las casillas jugables se vuelven botones (Control). */
  onSelect?: (cellId: string) => void;
  className?: string;
};

export function GameBoardView({ state, onSelect, className }: Props) {
  const board = state.board;
  if (!board || board.columns.length === 0) return null;
  const interactive = Boolean(onSelect);
  const cellFor = (categoryId: number, diff: string) => board.cells.find(c => c.categoryId === categoryId && c.difficulty === diff);

  const common = { state, onSelect, interactive, cellFor, name: (pid: string) => state.players.find(p => p.id === pid)?.name ?? "" };
  return (
    <div className={className}>
    {/* Móvil: una tarjeta por categoría con sus cinco niveles en fila */}
    <div className="flex flex-col gap-3 md:hidden">
      {board.columns.map((col, i) => (
        <motion.div
          key={col.categoryId}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.05 * i }}
          className="rounded-xl border border-white/10 bg-black/50 p-2"
          style={{ boxShadow: `inset 4px 0 0 ${col.color}` }}
        >
          <div className="flex items-center gap-2 px-2 pb-1.5 font-display text-lg uppercase leading-tight"><span className="h-4 w-1.5 shrink-0 rounded-full" style={{ background: col.color }} /><span className="truncate">{col.name}</span></div>
          <div className="grid grid-cols-5 gap-1">
            {BOARD_ROWS.map(diff => (
              <BoardCellView
                key={diff}
                cell={cellFor(col.categoryId, diff)}
                delay={0.03 * i}
                {...common}
              />
            ))}
          </div>
        </motion.div>
      ))}
    </div>

    <div className="hidden w-full flex-col gap-1.5 md:flex lg:gap-2.5">
      {/* Encabezados de categoría */}
      <div
        className="grid gap-1.5 sm:gap-2.5"
        style={{ gridTemplateColumns: `minmax(0, 1fr) repeat(${board.columns.length}, minmax(0, 3fr))` }}
      >
        
        {board.columns.map((col, i) => (
          <motion.div
            key={col.categoryId}
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * i }}
            className="relative flex min-h-[4.5rem] flex-col items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-gradient-to-b from-[#2a0a12] to-black px-2 py-3 text-center sm:min-h-[clamp(4.4rem,11vh,8rem)] sm:px-4"
            style={{ boxShadow: `inset 0 -4px 0 ${col.color}` }}
          >
            <div className="absolute inset-x-0 top-0 h-1" style={{ background: col.color }} />
            <div className="font-display text-[clamp(0.95rem,1.7vw,2.2rem)] uppercase leading-[1.05] text-[#F5F1EA] [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
              {col.name}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Filas de dificultad */}
      {BOARD_ROWS.map((diff, r) => (
        <div
          key={diff}
          className="grid gap-1.5 sm:gap-2.5"
          style={{ gridTemplateColumns: `minmax(0, 1fr) repeat(${board.columns.length}, minmax(0, 3fr))` }}
        >
          <div className="flex flex-col items-center justify-center rounded-lg border border-white/5 bg-black/40 text-center">
            <span className="font-condensed text-[clamp(0.7rem,1vw,1.1rem)] uppercase tracking-widest text-white/55">{DIFFICULTY_LABELS_SHORT[diff]}</span>
          </div>
          {board.columns.map((col, cIdx) => {
            const cell = cellFor(col.categoryId, diff);
            return (
              <BoardCellView
                key={`${col.categoryId}-${diff}`}
                cell={cell}
                state={state}
                delay={0.04 * (r + cIdx)}
                onSelect={onSelect}
                interactive={interactive}
                name={(pid) => state.players.find(p => p.id === pid)?.name ?? ""}
              />
            );
          })}
        </div>
      ))}
    </div>
    </div>
  );
}

const DIFFICULTY_LABELS_SHORT = {
  facil: "Fácil",
  media: "Medio",
  dificil: "Difícil",
  muy_dificil: "Muy difícil",
  experto: "Experto",
} as const;

function BoardCellView({
  cell,
  state,
  delay,
  onSelect,
  interactive,
  name,
}: {
  cell: BoardCell | undefined;
  state: GameState;
  delay: number;
  onSelect?: (id: string) => void;
  interactive: boolean;
  name: (pid: string) => string;
}) {
  const empty = !cell || !cell.question;
  const used = Boolean(cell?.used);
  const playable = !empty && !used;
  const isCurrent = state.current?.cellId === cell?.id && state.phase === "question";
  const points = cell ? DIFFICULTY_POINTS[cell.difficulty] : 0;
  const color = state.board?.columns.find(c => c.categoryId === cell?.categoryId)?.color ?? "#C8102E";

  const base = cn(
    "group relative flex min-h-[3.6rem] items-center justify-center overflow-hidden rounded-lg border-2 text-center transition select-none",
    "sm:min-h-[clamp(4.2rem,10.5vh,8.5rem)]",
    empty && "cursor-not-allowed border-white/5 bg-black/30",
    used && !empty && "cursor-default border-white/5 bg-black/60",
    isCurrent && "border-[#E8B923] red-glow",
    playable && !isCurrent && "border-[#E8B923]/40 bg-gradient-to-b from-[#3a0a14] via-[#1a0408] to-black shadow-[0_0_18px_rgba(232,185,35,0.12)]",
    playable && interactive && "hover:scale-[1.03] hover:border-[#E8B923] hover:shadow-[0_0_28px_rgba(232,185,35,0.45)] active:scale-95 cursor-pointer",
  );

  const content = (
    <>
      {!empty && <div className="hazard-tape absolute inset-x-0 top-0 h-1 opacity-70" />}
      {empty ? (
        <span className="flex flex-col items-center gap-0.5 px-1 font-condensed text-[10px] uppercase tracking-widest text-white/25 sm:text-xs">
          <Ban className="h-4 w-4" /> Sin pregunta
        </span>
      ) : used ? (
        <span className="flex flex-col items-center px-1">
          <span className="font-display text-lg line-through decoration-[#C8102E] decoration-2 opacity-40 sm:text-2xl">{points}</span>
          <span className="max-w-full truncate font-condensed text-[9px] uppercase tracking-widest text-white/35 sm:text-[11px]">
            {name(cell!.usedBy ?? "") || "jugada"}
          </span>
        </span>
      ) : (
        <span className="flex flex-col items-center">
          <span
            className={cn(
              "font-display text-xl leading-none tabular-nums sm:text-[clamp(1.5rem,3vw,3.4rem)]",
              "bg-gradient-to-b from-[#FFF3C4] via-[#F6D77A] to-[#B8860B] bg-clip-text text-transparent drop-shadow-[0_0_10px_rgba(232,185,35,0.5)]",
            )}
          >
            {points}
          </span>
          <span className="mt-0.5 font-condensed text-[9px] uppercase tracking-[0.25em] text-white/40 sm:text-[10px]">pts</span>
        </span>
      )}
    </>
  );

  return (
    <motion.div initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay }} style={playable ? { borderBottomColor: color } : undefined}>
      {playable && onSelect ? (
        <button type="button" onClick={() => onSelect(cell!.id)} className={cn(base, "w-full")} aria-label={`${points} puntos`}>
          {content}
        </button>
      ) : (
        <div className={base}>{content}</div>
      )}
    </motion.div>
  );
}

/** Cuántos turnos faltan como máximo para cerrar la ronda (límite por participante). */
export function turnsRemainingThisRound(state: GameState) {
  const per = Math.max(1, state.settings.turnsPerPlayer || 5);
  return Math.max(0, per * state.turnOrder.length - state.turnsThisRound);
}

/** Casillas aún jugables en el tablero. */
export function playableCount(state: GameState) {
  return (state.board?.cells ?? []).filter(c => c.question && !c.used).length;
}
