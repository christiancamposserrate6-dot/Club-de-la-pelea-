import { cn } from "@/lib/utils";

function Belt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 40" className={cn("inline-block", className)} aria-hidden>
      <defs>
        <linearGradient id="beltGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF1B8" />
          <stop offset="0.5" stopColor="#E8B923" />
          <stop offset="1" stopColor="#8C6400" />
        </linearGradient>
      </defs>
      <path d="M0 14 H40 L46 8 H74 L80 14 H120 V26 H80 L74 32 H46 L40 26 H0 Z" fill="url(#beltGold)" />
      <circle cx="60" cy="20" r="14" fill="url(#beltGold)" stroke="#5A0A14" strokeWidth="2" />
      <circle cx="60" cy="20" r="9" fill="#C8102E" stroke="#FFF1B8" strokeWidth="1" />
      <path d="M52 22 L60 13 L68 22 L64 21 L64 27 H56 V21 Z" fill="#E8B923" />
    </svg>
  );
}

export function Logo({ size = "lg", className }: { size?: "sm" | "md" | "lg" | "xl"; className?: string }) {
  const sizes = {
    sm: { top: "text-[10px]", main: "text-2xl", belt: "h-3 w-9" },
    md: { top: "text-xs", main: "text-4xl", belt: "h-5 w-14" },
    lg: { top: "text-sm sm:text-base", main: "text-6xl sm:text-7xl", belt: "h-8 w-24" },
    xl: { top: "text-base sm:text-xl", main: "text-7xl sm:text-8xl lg:text-9xl", belt: "h-10 sm:h-12 w-32 sm:w-40" },
  }[size];
  return (
    <div className={cn("font-display leading-none select-none", className)}>
      <div className={cn("flex items-center gap-3 text-[#F5F1EA]/80 tracking-[0.5em]", sizes.top)}>
        <span className="h-px w-8 bg-[#C8102E]" />
        EL CLUB
        <span className="h-px w-8 bg-[#C8102E]" />
      </div>
      <div className="mt-1 flex items-center gap-3">
        <span className="text-[#C8102E] drop-shadow-[0_0_18px_rgba(200,16,46,0.7)]">DE LA</span>
        <Belt className={sizes.belt} />
        <span className="gold-text drop-shadow-[0_0_24px_rgba(232,185,35,0.35)]">PELEA</span>
      </div>
    </div>
  );
}

export function StageBackground({ image, dim = 0.75, className }: { image?: string; dim?: number; className?: string }) {
  return (
    <div className={cn("stage-bg pointer-events-none fixed inset-0 -z-10 overflow-hidden", className)}>
      {image && (
        <img
          src={image}
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-60"
          style={{ maskImage: "linear-gradient(180deg, #000 0%, rgba(0,0,0,0.6) 60%, transparent 100%)" }}
        />
      )}
      <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${dim})` }} />
      {/* Haces de luz rojos */}
      <div className="absolute -top-40 left-1/2 h-[70vh] w-[140vw] -translate-x-1/2 bg-[radial-gradient(closest-side,rgba(200,16,46,0.25),transparent)]" />
    </div>
  );
}

export const IMAGES = {
  menu: "/manus-storage/public/async-images/KLNH4XbWpIRpFURqQNUHQS/image-1.webp",
  final: "/manus-storage/public/async-images/KLNH4XbWpIRpFURqQNUHQS/image-2.webp",
};
