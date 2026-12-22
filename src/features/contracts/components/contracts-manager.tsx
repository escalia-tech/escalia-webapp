"use client";

import { Fragment, useCallback, useReducer } from "react";

import { useRouter } from "next/navigation";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCalendarDate } from "@/lib/dates";
import { formatMoney } from "@/lib/format";

import type { Contractor, ServiceContract } from "../schemas/contracts.schema";
import { AddContractForm, AddContractorForm, EditContractForm, EndContractForm } from "./contract-forms";

type Building = { id: string; name: string };

export type ContractsPanelMode =
  | { kind: "idle" }
  | { kind: "add" }
  | { kind: "edit"; contractId: string }
  | { kind: "end"; contractId: string }
  | { kind: "contractor" };

export type ContractsPanelAction =
  | { type: "open-add" }
  | { type: "open-edit"; contractId: string }
  | { type: "open-end"; contractId: string }
  | { type: "open-contractor" }
  | { type: "close" }
  | { type: "saved" };

export function contractsPanelReducer(_mode: ContractsPanelMode, action: ContractsPanelAction): ContractsPanelMode {
  switch (action.type) {
    case "open-add":
      return { kind: "add" };
    case "open-edit":
      return { kind: "edit", contractId: action.contractId };
    case "open-end":
      return { kind: "end", contractId: action.contractId };
    case "open-contractor":
      return { kind: "contractor" };
    case "close":
    case "saved":
      return { kind: "idle" };
  }
}

export function canOpenContractor(mode: ContractsPanelMode, lookupsAvailable: boolean): boolean {
  return lookupsAvailable && mode.kind === "idle";
}

export function ContractsManager({
  buildingId,
  contracts,
  contractors,
  buildings,
  lookupsAvailable,
  locale,
}: {
  buildingId: string;
  contracts: ServiceContract[];
  contractors: Contractor[];
  buildings: Building[];
  lookupsAvailable: boolean;
  locale: string;
}) {
  const t = useTranslations("contracts");
  const router = useRouter();
  const [mode, dispatch] = useReducer(contractsPanelReducer, { kind: "idle" });
  const money = (cents: number) => formatMoney(cents, locale) ?? "";
  const day = (iso: string) => formatCalendarDate(iso, locale);
  const buildingNames = new Map(buildings.map((building) => [building.id, building.name]));
  const refreshAfterSave = useCallback(() => {
    dispatch({ type: "saved" });
    router.refresh();
  }, [router]);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap justify-end gap-3">
        {lookupsAvailable && contracts.length > 0 && mode.kind !== "add" ? (
          <Button type="button" onClick={() => dispatch({ type: "open-add" })}>
            <Plus aria-hidden />
            {t("add.open")}
          </Button>
        ) : null}
      </div>

      {contracts.length === 0 ? (
        <EmptyState
          icon={Plus}
          title={t("empty")}
          description={t("emptyHint")}
          className="py-10"
          actions={
            lookupsAvailable && mode.kind !== "add" ? (
              <Button type="button" onClick={() => dispatch({ type: "open-add" })}>
                <Plus aria-hidden />
                {t("add.open")}
              </Button>
            ) : null
          }
        />
      ) : (
        <Table scrollLabel={t("tableLabel")}>
          <caption className="sr-only">{t("title")}</caption>
          <TableHeader>
            <TableRow>
              <TableHead>{t("columns.contract")}</TableHead>
              <TableHead>{t("columns.actions")}</TableHead>
              <TableHead>{t("columns.state")}</TableHead>
              <TableHead>{t("columns.term")}</TableHead>
              <TableHead className="text-right">{t("columns.amount")}</TableHead>
              <TableHead className="text-right">{t("columns.monthly")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {contracts.map((contract) => (
              <Fragment key={contract.id}>
                <TableRow key={contract.id}>
                  <TableCell>
                    <div className="font-medium">{contract.label ?? t(`category.${contract.category}`)}</div>
                    <div className="text-muted-foreground text-xs">
                      {[t(`category.${contract.category}`), contract.contractorName].filter(Boolean).join(" · ")}
                    </div>
                    {contract.requiredByText ? (
                      <div className="text-muted-foreground text-xs">
                        {t("requiredBy", { text: contract.requiredByText })}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {lookupsAvailable ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-expanded={mode.kind === "edit" && mode.contractId === contract.id}
                          onClick={() =>
                            dispatch(
                              mode.kind === "edit" && mode.contractId === contract.id
                                ? { type: "close" }
                                : { type: "open-edit", contractId: contract.id },
                            )
                          }
                        >
                          {t("edit.open")}
                        </Button>
                      ) : null}
                      {contract.state !== "ENDED" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-expanded={mode.kind === "end" && mode.contractId === contract.id}
                          onClick={() =>
                            dispatch(
                              mode.kind === "end" && mode.contractId === contract.id
                                ? { type: "close" }
                                : { type: "open-end", contractId: contract.id },
                            )
                          }
                        >
                          {t("end.open")}
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>{t(`state.${contract.state}`)}</TableCell>
                  <TableCell>
                    {day(contract.startsOn)}
                    {(contract.currentTermEndsOn ?? contract.endsOn)
                      ? ` → ${day(contract.currentTermEndsOn ?? contract.endsOn ?? "")}`
                      : ""}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {money(contract.amountCents)} · {t(`billing.${contract.billingPeriod}`)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {money(
                      contract.buildings.find((share) => share.buildingId === buildingId)?.monthlyCents ??
                        contract.monthlyCents,
                    )}
                    {contract.buildings.length > 1 ? (
                      <div className="text-muted-foreground text-xs">
                        {t("sharedWithNames", {
                          names: contract.buildings
                            .filter((share) => share.buildingId !== buildingId)
                            .map((share) => buildingNames.get(share.buildingId) ?? t("otherBuilding"))
                            .join(", "),
                        })}
                      </div>
                    ) : null}
                  </TableCell>
                </TableRow>
                {mode.kind === "edit" && mode.contractId === contract.id ? (
                  <TableRow key={`${contract.id}-edit`}>
                    <TableCell colSpan={6} className="bg-muted/20 py-4">
                      <EditContractForm
                        contract={contract}
                        contractors={contractors}
                        buildings={buildings}
                        onCancel={() => dispatch({ type: "close" })}
                        onSaved={refreshAfterSave}
                      />
                    </TableCell>
                  </TableRow>
                ) : null}
                {mode.kind === "end" && mode.contractId === contract.id ? (
                  <TableRow key={`${contract.id}-end`}>
                    <TableCell colSpan={6} className="bg-muted/20 py-4">
                      <EndContractForm
                        contractId={contract.id}
                        onCancel={() => dispatch({ type: "close" })}
                        onSaved={refreshAfterSave}
                      />
                    </TableCell>
                  </TableRow>
                ) : null}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      )}

      {lookupsAvailable && mode.kind === "add" ? (
        <section
          aria-label={t("add.title")}
          className="bg-card motion-safe:animate-in motion-safe:fade-in-0 rounded-lg border p-4 motion-safe:duration-150"
        >
          <AddContractForm
            buildingId={buildingId}
            contractors={contractors}
            others={buildings.filter((building) => building.id !== buildingId)}
            onCancel={() => dispatch({ type: "close" })}
            onSaved={refreshAfterSave}
          />
        </section>
      ) : null}

      {lookupsAvailable && mode.kind === "contractor" ? (
        <section className="bg-card motion-safe:animate-in motion-safe:fade-in-0 rounded-lg border p-4 motion-safe:duration-150">
          <AddContractorForm onCancel={() => dispatch({ type: "close" })} onSaved={refreshAfterSave} />
        </section>
      ) : null}
      {canOpenContractor(mode, lookupsAvailable) ? (
        <div>
          <Button type="button" variant="link" size="sm" onClick={() => dispatch({ type: "open-contractor" })}>
            {t("contractor.open")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
