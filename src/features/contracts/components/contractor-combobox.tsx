"use client";

import { useState } from "react";

import { Check, ChevronsUpDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import type { Contractor } from "../schemas/contracts.schema";

export function selectedContractorLabel(
  contractors: Contractor[],
  selectedId: string,
  savedName: string | null | undefined,
  emptyLabel: string,
): string {
  if (!selectedId) return emptyLabel;
  return contractors.find((contractor) => contractor.id === selectedId)?.name ?? savedName ?? emptyLabel;
}

export function ContractorCombobox({
  id,
  name,
  contractors,
  initialValue,
  savedName,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  required,
}: {
  id?: string;
  name: string;
  contractors: Contractor[];
  initialValue: string;
  savedName: string | null | undefined;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  required?: boolean;
}) {
  const t = useTranslations("contracts.fields");
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(initialValue);
  const label = selectedContractorLabel(contractors, value, savedName, t("noContractor"));

  function select(next: string) {
    setValue(next);
    setOpen(false);
  }

  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            aria-required={required ? true : undefined}
            className="w-full justify-between font-normal"
          >
            <span className="truncate">{label}</span>
            <ChevronsUpDown aria-hidden className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
          <Command>
            <CommandInput aria-label={t("searchContractors")} placeholder={t("searchContractors")} />
            <CommandList>
              <CommandEmpty>{t("noContractorsFound")}</CommandEmpty>
              <CommandGroup>
                <CommandItem value={`none ${t("noContractor")}`} onSelect={() => select("")}>
                  <Check aria-hidden className={cn("mr-2", value ? "opacity-0" : "opacity-100")} />
                  {t("noContractor")}
                </CommandItem>
                {contractors.map((contractor) => (
                  <CommandItem key={contractor.id} value={contractor.name} onSelect={() => select(contractor.id)}>
                    <Check aria-hidden className={cn("mr-2", value === contractor.id ? "opacity-100" : "opacity-0")} />
                    {contractor.name}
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
