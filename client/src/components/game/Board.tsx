// Tablero fijo 5×5 (5 categorías × 5 dificultades). Lo comparten la vista de TV (solo lectura)
// y el Control (casillas pulsables para el turno actual).
import { cn } from "@/lib/utils";
import { BOARD_ROWS, DIFFICULTY_POINTS, type BoardCell, type Difficulty, type GameState } from "@shared/quiz/types";
import { motion } from "framer-motion";
import { Ban, Check } from "lucide-react";

type Props = {
  state: GameState;
  /** Si se pasa, las casillas jugables se vuelven botones (Control). */
  onSelect?: (cellId: string) => void;
  className?: string;
};

const DIFFICULTY_LABELS_SHORT: Record<Difficulty, string> = {
  facil: "Fácil",
  media: "Medio",
  dificil: "Difícil",
  muy_dificil: "Muy difícil",
  experto: "Experto",
};

export function GameBoardView({ state, onSelect, className }: Props) {
  const board = state.board;
  if (!board || board.columns.length === 0) return null;
  const interactive = Boolean(onSelect);
  const cellFor = (categoryId: number, diff: Difficulty) => board.cells.find(c => c.categoryId === categoryId && c.difficulty === diff);
  const name = (pid: string) => state.players.find(p => p.id === pid)?.name ?? "";

  return (
    <div className={cn("w-full", className)}>
      {/* En celular se conserva una lectura táctil cómoda sin comprimir cinco columnas en una sola fila. */}
      <div className="flex flex-col gap-3 md:hidden">
        {board.columns.map((col, i) => (
          <motion.section
            key={col.categoryId}
            initial={{ opacity: 0, x: -18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.05 * i }}
            className="overflow-hidden rounded-xl border border-white/15 bg-[#100909]/90 shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
            style={{ boxShadow: `inset 4px 0 0 ${col.color}, 0 12px 28px rgba(0,0,0,0.35)` }}
          >
            <div className="flex items-center gap-2 border-b border-white/10 bg-gradient-to-r from-white/[0.08] to-transparent px-3 py-2">
              <span className="h-5 w-1.5 shrink-0 rounded-full" style={{ background: col.color }} />
              <span className="truncate font-display text-lg uppercase leading-tight">{col.name}</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 p-2">
              {BOARD_ROWS.map(diff => (
                <BoardCellView
                  key={diff}
                  cell={cellFor(col.categoryId, diff)}
                  state={state}
                  delay={0.03 * i}
                  onSelect={onSelect}
                  interactive={interactive}
                  name={name}
                />
              ))}
            </div>
          </motion.section>
        ))}
      </div>

      {/* TV/escritorio: esquina de dificultad + cinco columnas perfectamente alineadas. */}
      <div className="hidden w-full gap-2 md:grid lg:gap-3" style={{ gridTemplateColumns: `clamp(4.5rem, 8vw, 8rem) repeat(${board.columns.length}, minmax(0, 1fr))` }}>
        <div className="flex min-h-[clamp(4.2rem,10vh,7rem)] items-end justify-center rounded-xl border border-white/10 bg-black/45 p-2 text-center">
          <span className="font-condensed text-[clamp(0.6rem,0.8vw,0.9rem)] uppercase tracking-[0.2em] text-white/40">Nivel</span>
        </div>
        {board.columns.map((col, i) => (
          <motion.div
            key={col.categoryId}
            initial={{ opacity: 0, y: -18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * i }}
            className="relative flex min-h-[clamp(4.2rem,10vh,7rem)] items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-gradient-to-b from-[#3b101a] via-[#19080c] to-[#080506] px-2 py-3 text-center shadow-[0_10px_25px_rgba(0,0,0,0.38)]"
            style={{ boxShadow: `inset 0 -5px 0 ${col.color}, 0 10px 25px rgba(0,0,0,0.38)` }}
          >
            <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: col.color }} />
            <div className="font-display text-[clamp(0.9rem,1.65vw,2.25rem)] uppercase leading-[1.02] text-[#FFF9F1] [text-shadow:0_2px_14px_rgba(0,0,0,0.9)]">{col.name}</div>
          </motion.div>
        ))}

        {BOARD_ROWS.map((diff, r) => (
          <div key={diff} className="contents">
            <div className="flex min-h-[clamp(4rem,10.5vh,8.5rem)] flex-col items-center justify-center rounded-xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-black/40 px-1 text-center shadow-inner">
              <span className="font-condensed text-[clamp(0.65rem,0.95vw,1.05rem)] font-semibold uppercase tracking-[0.12em] text-white/75">{DIFFICULTY_LABELS_SHORT[diff]}</span>
              <span className="mt-1 font-display text-[clamp(1rem,1.55vw,1.7rem)] text-[#F6D77A]">{DIFFICULTY_POINTS[diff]}</span>
            </div>
            {board.columns.map((col, cIdx) => (
              <BoardCellView
                key={`${col.categoryId}-${diff}`}
                cell={cellFor(col.categoryId, diff)}
                state={state}
                delay={0.035 * (r + cIdx)}
                onSelect={onSelect}
                interactive={interactive}
                name={name}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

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
    "group relative flex min-h-[clamp(4rem,10.5vh,8.5rem)] w-full items-center justify-center overflow-hidden rounded-xl border-2 text-center select-none transition-all",
    empty && "cursor-not-allowed border-white/8 bg-black/35 opacity-55",
    used && !empty && "cursor-default border-white/12 bg-[#080707]",
    isCurrent && "border-[#E8B923] ring-4 ring-[#E8B923]/20",
    playable && !isCurrent && "border-white/20 bg-gradient-to-b from-[#5a1422] via-[#260811] to-[#0c0507] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_8px_20px_rgba(0,0,0,0.42)]",
    playable && interactive && "cursor-pointer hover:-translate-y-0.5 hover:border-[#F6D77A] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_0_30px_rgba(232,185,35,0.38)] active:translate-y-0 active:scale-[0.98]",
  );

  const content = (
    <>
      {!empty && <div className="hazard-tape absolute inset-x-0 top-0 h-1.5 opacity-85" />}
      {empty ? (
        <span className="flex flex-col items-center gap-1 px-1 font-condensed text-[10px] uppercase tracking-widest text-white/35 sm:text-xs">
          <Ban className="h-4 w-4" /> Sin pregunta
        </span>
      ) : used ? (
        <span className="flex flex-col items-center px-1">
          <span className="flex items-center gap-1 font-display text-[clamp(1.1rem,2.2vw,2.4rem)] text-white/35 line-through decoration-[#FF1F3D] decoration-2">
            {points}
            <Check className="h-4 w-4 text-[#C8102E] no-underline sm:h-5 sm:w-5" />
          </span>
          <span className="mt-1 max-w-full truncate font-condensed text-[9px] uppercase tracking-[0.14em] text-white/45 sm:text-[11px]">{name(cell!.usedBy ?? "") || "Jugada"}</span>
        </span>
      ) : (
        <span className="flex flex-col items-center">
          <span className="font-display text-[clamp(1.8rem,3.6vw,4rem)] leading-none tabular-nums bg-gradient-to-b from-[#FFF6CF] via-[#F6D77A] to-[#B8860B] bg-clip-text text-transparent drop-shadow-[0_0_12px_rgba(232,185,35,0.62)]">{points}</span>
          <span className="mt-1 font-condensed text-[9px] uppercase tracking-[0.3em] text-white/55 sm:text-[11px]">puntos</span>
        </span>
      )}
    </>
  );

  return (
    <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay }} style={playable ? { borderBottomColor: color } : undefined}>
      {playable && onSelect ? (
        <button type="button" onClick={() => onSelect(cell!.id)} className={base} aria-label={`${points} puntos, ${cell!.question!.categoryName}, ${DIFFICULTY_LABELS_SHORT[cell!.difficulty]}`}>
          {content}
        </button>
      ) : (
        <div className={base}>{content}</div>
      )}
    </motion.div>
  );
}

export function turnsRemainingThisRound(state: GameState) {
  const per = Math.max(1, state.settings.turnsPerPlayer || 5);
  return Math.max(0, per * state.turnOrder.length - state.turnsThisRound);
}

export function playableCount(state: GameState) {
  return (state.board?.cells ?? []).filter(c => c.question && !c.used).length;
}
