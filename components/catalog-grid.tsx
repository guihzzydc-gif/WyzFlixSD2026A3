"use client";

import { memo, useLayoutEffect, useRef, useState } from "react";
import type { TitleSummary } from "@/lib/kingplus";
import { getCatalogWindow } from "@/lib/catalog-window";
import { TitleCard } from "./title-card";

export const CatalogGrid = memo(function CatalogGrid({ items }: { items: TitleSummary[] }) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState(() => getCatalogWindow(items.length, 320, 375, 800, 0));

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    let frame: number | null = null;
    function measure() {
      frame = null;
      if (!grid) return;
      const rect = grid.getBoundingClientRect();
      const next = getCatalogWindow(items.length, rect.width, window.innerWidth, window.innerHeight, -rect.top);
      setRange(current => current.start === next.start && current.end === next.end &&
        current.columns === next.columns && current.rowHeight === next.rowHeight && current.height === next.height
        ? current : next);
    }
    function schedule() {
      if (frame === null) frame = requestAnimationFrame(measure);
    }
    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(grid);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [items.length]);

  return (
    <div ref={gridRef} className="relative w-full" style={{ height: range.height }}>
      {Array.from({ length: range.end - range.start }, (_, offset) => {
        const row = range.start + offset;
        const start = row * range.columns;
        return (
          <div key={row} className="absolute left-0 right-0 grid" style={{ top: row * range.rowHeight, gap: range.gap, gridTemplateColumns: `repeat(${range.columns}, minmax(0, 1fr))` }}>
            {items.slice(start, start + range.columns).map(item => <TitleCard key={`${item.mediaType}:${item.id}`} item={item} fluid />)}
          </div>
        );
      })}
    </div>
  );
});
