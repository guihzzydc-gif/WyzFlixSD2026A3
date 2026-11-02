import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TitleCard } from "./title-card";
import type { TitleSummary } from "@/lib/kingplus";

export function TitleRow({ 
  title, 
  items, 
  index, 
  subtitle,
  onCardClick 
}: { 
  title: string; 
  items: TitleSummary[]; 
  index?: string | number | undefined; 
  subtitle?: string | undefined;
  onCardClick?: ((item: TitleSummary) => void) | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const scrollBy = (direction: 1 | -1) => {
    if (!ref.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = ref.current;

    if (direction === 1) {
      if (scrollLeft + clientWidth >= scrollWidth - 30) {
        ref.current.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        ref.current.scrollBy({ left: clientWidth * 0.75, behavior: "smooth" });
      }
    } else {
      if (scrollLeft <= 30) {
        ref.current.scrollTo({ left: scrollWidth, behavior: "smooth" });
      } else {
        ref.current.scrollBy({ left: -clientWidth * 0.75, behavior: "smooth" });
      }
    }
  };

  if (items.length === 0) return null;

  const displayIndex = index !== undefined ? String(index).padStart(2, '0') : "02";

  return (
    <section className="wyz-title-row group/row relative py-6">
      <div className="wyz-row-heading mb-4 flex items-end justify-between px-4 md:px-10">
        <div>
          {subtitle && <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-rose-300/55 mb-2">
            {displayIndex} / {subtitle}
          </p>}
          <h2 className="flex items-center gap-3 text-xl sm:text-2xl font-semibold text-white tracking-tight"><span aria-hidden="true" className="h-5 w-[3px] rounded-full bg-gradient-to-b from-rose-400 to-rose-800 shadow-[0_0_14px_color-mix(in_srgb,_var(--t-accent)_25%,_transparent)]" />{title}</h2>
        </div>

        <div className="hidden gap-2 opacity-0 transition-opacity group-hover/row:opacity-100 md:flex">
          <button 
            onClick={() => scrollBy(-1)} 
            aria-label="Anterior" 
            className="w-10 h-10 rounded-full bg-neutral-900/90 hover:bg-white text-white hover:text-black border border-white/15 hover:border-white transition-all flex items-center justify-center shadow-2xl backdrop-blur-md cursor-pointer"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button 
            onClick={() => scrollBy(1)} 
            aria-label="Próximo" 
            className="w-10 h-10 rounded-full bg-neutral-900/90 hover:bg-white text-white hover:text-black border border-white/15 hover:border-white transition-all flex items-center justify-center shadow-2xl backdrop-blur-md cursor-pointer"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
      </div>

      <div ref={ref} className="wyz-row-scroll flex gap-3 sm:gap-4 overflow-x-auto px-4 pb-4 md:px-10 scrollbar-none touch-pan-x overscroll-x-contain">
        {items.map((item) => (
          <TitleCard 
            key={`${item.mediaType}-${item.id}`} 
            item={item} 
            onCardClick={onCardClick} 
          />
        ))}
      </div>
    </section>
  );
}

