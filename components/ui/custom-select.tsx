"use client";

import { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

export interface CustomSelectOption {
  value: string;
  label: string;
  badge?: string;
  badgeColor?: string;
  icon?: React.ReactNode;
  description?: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  className?: string;
  dropdownClassName?: string;
  disabled?: boolean;
}

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "Selecione uma opção",
  className,
  dropdownClassName,
  disabled = false,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={ref} className={cn("relative w-full", open ? "z-50" : "z-auto", className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "w-full h-11 px-3.5 rounded-xl bg-neutral-900/90 border border-white/10 hover:border-white/20 text-xs font-semibold text-white flex items-center justify-between gap-2 transition-all cursor-pointer select-none shadow-inner",
          open && "border-[var(--t-accent)] ring-2 ring-[var(--t-accent)]/30 shadow-lg shadow-[var(--t-accent)]/20 bg-neutral-900",
          disabled && "opacity-50 cursor-not-allowed"
        )}
      >
        <div className="flex items-center gap-2 truncate">
          {selectedOption?.icon && (
            <span className="shrink-0 text-[var(--t-accent)]">{selectedOption.icon}</span>
          )}
          <span className={cn("truncate font-medium", !selectedOption && "text-neutral-500")}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <span
              className={cn(
                "px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider shrink-0",
                selectedOption.badgeColor || "bg-[var(--t-accent)] text-white"
              )}
            >
              {selectedOption.badge}
            </span>
          )}
        </div>
        <ChevronDown
          size={15}
          className={cn(
            "text-neutral-400 shrink-0 transition-transform duration-200",
            open && "rotate-180 text-[var(--t-accent)]"
          )}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 4, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className={cn(
              "absolute top-full left-0 right-0 z-[100] mt-1.5 p-1.5 rounded-2xl bg-neutral-950 border border-white/15 shadow-2xl backdrop-blur-2xl max-h-64 overflow-y-auto divide-y divide-white/[0.04] scrollbar-thin scrollbar-thumb-white/10",
              dropdownClassName
            )}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-left flex items-center justify-between gap-2 transition-all cursor-pointer select-none group",
                    isSelected
                      ? "bg-[var(--t-accent)] text-white font-bold shadow-md shadow-[var(--t-accent)]/30"
                      : "text-neutral-300 hover:text-white hover:bg-white/[0.08]"
                  )}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    {opt.icon && (
                      <span
                        className={cn(
                          "shrink-0",
                          isSelected ? "text-white" : "text-[var(--t-accent)]"
                        )}
                      >
                        {opt.icon}
                      </span>
                    )}
                    <div className="truncate">
                      <span className="block truncate">{opt.label}</span>
                      {opt.description && (
                        <span
                          className={cn(
                            "text-[10px] block font-normal truncate",
                            isSelected ? "text-white/80" : "text-neutral-500"
                          )}
                        >
                          {opt.description}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {opt.badge && (
                      <span
                        className={cn(
                          "px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider",
                          isSelected
                            ? "bg-white/20 text-white"
                            : opt.badgeColor || "bg-[var(--t-accent)]/30 text-[var(--t-accent)] border border-[var(--t-accent)]/40"
                        )}
                      >
                        {opt.badge}
                      </span>
                    )}
                    {isSelected && <Check size={14} className="text-white shrink-0" />}
                  </div>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
