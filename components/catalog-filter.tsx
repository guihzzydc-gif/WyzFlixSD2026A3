"use client";

import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { Check, ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import { normalizeSearchText } from "@/lib/search-text";
import "./catalog-filter.css";

type FilterOption = {
  value: string;
  label: string;
  count?: number;
  detail?: string;
};

type CatalogFilterProps = {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
};

export function CatalogFilter({ label, value, options, onChange, disabled }: CatalogFilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = options.find(option => option.value === value);
  const term = normalizeSearchText(query.trim());
  const visible = options.filter(option => normalizeSearchText(option.label).includes(term));

  return (
    <Popover.Root open={open} onOpenChange={next => { setOpen(next); setQuery(""); }}>
      <Popover.Trigger asChild>
        <button type="button" className="catalog-filter-trigger" disabled={disabled}
          aria-label={`${label}: ${selected?.label || "Selecionar"}`}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>{selected?.label || label}</span>
          <ChevronDown className="catalog-filter-chevron" size={16} aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="catalog-filter-menu" align="end" sideOffset={8}
          collisionPadding={12} aria-label={`Selecionar ${label.toLowerCase()}`}>
          <Command label={label} shouldFilter={false} defaultValue={value || "all-categories"}>
            <div className="catalog-filter-search">
              <Search size={17} aria-hidden="true" />
              <Command.Input value={query} onValueChange={setQuery} maxLength={120}
                placeholder={`Buscar ${label.toLowerCase()}…`} aria-label={`Buscar ${label.toLowerCase()}`} />
            </div>
            <Command.List className="catalog-filter-options" aria-label={label}>
              <Command.Empty className="catalog-filter-empty">Nenhuma opção encontrada.</Command.Empty>
              {visible.map(option => (
                <Command.Item key={option.value} value={option.value || "all-categories"}
                  className="catalog-filter-option" data-current={option.value === value}
                  onSelect={() => { onChange(option.value); setOpen(false); setQuery(""); }}>
                  <span className="catalog-filter-check" aria-hidden="true">
                    {option.value === value && <Check size={15} />}
                  </span>
                  <span className="catalog-filter-label">{option.label}
                    {option.detail && <small>{option.detail}</small>}
                  </span>
                  {option.count !== undefined && <span className="catalog-filter-count">{option.count.toLocaleString("pt-BR")}</span>}
                  {option.value === value && <span className="sr-only">Selecionado</span>}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
