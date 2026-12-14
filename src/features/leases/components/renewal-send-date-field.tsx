"use client";

import { useState } from "react";

import { enCA, frCA } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { useLocale } from "next-intl";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function parseDate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day, 12);
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? date : undefined;
}

function toDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function RenewalSendDateField({
  id,
  name,
  defaultValue,
  required,
  calendarLabel,
  suggestedLabel,
  todayLabel,
}: {
  id: string;
  name: string;
  defaultValue: string;
  required?: boolean;
  calendarLabel: string;
  suggestedLabel?: string;
  todayLabel?: string;
}) {
  const locale = useLocale();
  const [value, setValue] = useState(defaultValue);
  const selected = parseDate(value);
  const pickerLocale = locale === "fr-CA" ? frCA : enCA;

  return (
    <div className="grid gap-2">
      <div className="flex gap-2">
        <Input
          id={id}
          name={name}
          type="date"
          value={value}
          required={required}
          onChange={(event) => setValue(event.currentTarget.value)}
        />
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label={calendarLabel}
              className="pointer-coarse:min-h-11 pointer-coarse:min-w-11"
            >
              <CalendarDays aria-hidden />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto p-0">
            <Calendar
              mode="single"
              selected={selected}
              onSelect={(date) => setValue(date ? toDateInputValue(date) : "")}
              defaultMonth={selected}
              locale={pickerLocale}
              autoFocus
            />
          </PopoverContent>
        </Popover>
      </div>
      {suggestedLabel || todayLabel ? (
        <div className="flex flex-wrap gap-2">
          {suggestedLabel ? (
            <Button type="button" size="sm" variant="outline" onClick={() => setValue(defaultValue)}>
              {suggestedLabel}
            </Button>
          ) : null}
          {todayLabel ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => setValue(toDateInputValue(new Date()))}>
              {todayLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
