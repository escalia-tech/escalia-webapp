"use client";

import { useEffect, useState, type ComponentProps } from "react";

import { Check, ChevronsUpDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Searchable single-value form field. A hidden input preserves ordinary FormData contracts. */
export function Combobox({
  id,
  name,
  value,
  options,
  placeholder,
  searchLabel,
  emptyLabel,
  describedBy,
  invalid,
  ariaLabel,
  onValueChange,
}: {
  id?: string;
  name: string;
  value: string;
  options: { value: string; label: string }[];
  placeholder: string;
  searchLabel: string;
  emptyLabel: string;
  describedBy?: string;
  invalid?: boolean;
  ariaLabel: string;
  onValueChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={id} type="button" role="combobox" variant="outline" aria-expanded={open} aria-invalid={invalid} aria-describedby={describedBy} aria-label={ariaLabel} className="w-full justify-between font-normal">
            <span className="truncate">{selected?.label ?? placeholder}</span>
            <ChevronsUpDown aria-hidden className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
          <Command>
            <CommandInput aria-label={searchLabel} placeholder={searchLabel} />
            <CommandList>
              <CommandEmpty>{emptyLabel}</CommandEmpty>
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem key={option.value} value={option.label} onSelect={() => { onValueChange(option.value); setOpen(false); }}>
                    <Check aria-hidden className={cn("mr-2", value === option.value ? "opacity-100" : "opacity-0")} />
                    {option.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </>
  );
}

/** Uncontrolled-in-form variant for GET filters and action forms. */
export function SearchableFormSelect({
  defaultValue,
  ...props
}: Omit<ComponentProps<typeof Combobox>, "value" | "onValueChange"> & { defaultValue: string }) {
  const [value, setValue] = useState(defaultValue);
  useEffect(() => {
    const form = document.getElementById(props.id ?? "")?.closest("form");
    if (!form) return;
    const reset = () => setValue(defaultValue);
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [defaultValue, props.id]);
  return <Combobox {...props} value={value} onValueChange={setValue} />;
}
