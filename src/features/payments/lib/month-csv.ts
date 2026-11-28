import type { PaymentsPage } from "../schemas/payments.schema";

type MonthRow = PaymentsPage["months"][number];

/** Spreadsheets run a cell that starts with one of these as a formula: it is written as text instead. */
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function dollars(cents: number | null | undefined): string {
  return cents === null || cents === undefined ? "" : (cents / 100).toFixed(2);
}

/** The month view as a CSV for the accountant: the same rows and totals as the screen (FR-LEDG-06 AC-8). */
export function monthCsv(
  rows: MonthRow[],
  headers: readonly [string, string, string, string, string, string, string, string],
  vacant: string,
) {
  const lines = [headers.map(cell).join(",")];
  let charged = 0;
  let received = 0;
  for (const row of rows) {
    charged += row.chargedCents ?? 0;
    received += row.receivedCents ?? 0;
    lines.push(
      [
        cell(row.buildingName),
        cell(row.vacant ? `${row.unitLabel} (${vacant})` : row.unitLabel),
        dollars(row.chargedCents),
        dollars(row.receivedCents),
        dollars(row.differenceCents),
        row.settled?.dueOn ?? "",
        row.settled?.paidOn ?? "",
        row.settled ? String(row.settled.lateDays) : "",
      ].join(","),
    );
  }
  lines.push(["", "", dollars(charged), dollars(received), dollars(charged - received), "", "", ""].join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}
