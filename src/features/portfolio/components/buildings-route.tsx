import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Streamed } from "@/components/feedback/streamed-section";
import { Can } from "@/components/layout/nav-audience";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { LinkTabs } from "@/components/ui/link-tabs";
import { ContractsSection } from "@/features/contracts/components/contracts-section";
import { BylawsPanel } from "@/features/leases/components/bylaws-route";
import { BuildingLeases, UnitLeases } from "@/features/leases/components/leases-route";
import { RentCalculatorSection } from "@/features/leases/components/rent-calculator-section";
import { UnitOccupants } from "@/features/leases/components/unit-occupants";
import { fetchLeasesByBuilding } from "@/features/leases/server/leases.service";
import { UnitListing } from "@/features/listings/components/unit-listing";
import { NoticesSection } from "@/features/notices/components/notices-section";
import { CreateOrganizationCard } from "@/features/organization/components/create-organization-card";
import { LoyersSection } from "@/features/payments/components/loyers-section";
import { OverviewSection } from "@/features/payments/components/overview-section";
import { PreventiveSection } from "@/features/preventive/components/preventive-section";
import { BuildingDepositEmail } from "@/features/rent-payments/components/building-deposit-email";
import { UnitEntries } from "@/features/showings/components/unit-entries";
import { Link } from "@/i18n/navigation";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState, isMissingOrganization } from "@/server/bff-pages/failure";
import { settle } from "@/server/bff-pages/sections";

import { parseBuildingsQuery } from "../schemas/portfolio.schema";
import { unitOccupancy, unitOccupancyFromFinances } from "../schemas/unit-occupancy";
import { fetchDocuments } from "../server/documents.service";
import { fetchBuilding, fetchBuildings, fetchUnitFinances } from "../server/portfolio.service";
import { fetchUnit } from "../server/unit.service";
import { BuildingOverviewSections } from "./building-overview-sections";
import { buildingTab } from "./building-tab";
import { BuildingView } from "./building-view";
import { BuildingsTable } from "./buildings-table";
import { DocumentsPanel } from "./documents-panel";
import { NewBuildingForm } from "./new-building-form";
import { UnitAttributesForm } from "./unit-attributes-form";
import { UnitCopyForm } from "./unit-copy-form";
import { UnitHistory } from "./unit-history";

type RawQuery = Record<string, string | string[] | undefined>;

async function crumbs(title: string) {
  const tNav = await getTranslations("shell.nav.items");
  return [{ label: tNav("dashboard"), href: "/dashboard" as const }, { label: title }];
}

/** The buildings list, fed by the platform core through the BFF. */
export async function BuildingsRoute({ rawQuery }: { rawQuery: RawQuery }) {
  const [t, tRepairs, locale] = await Promise.all([
    getTranslations("portfolio"),
    getTranslations("repairs"),
    getLocale(),
  ]);
  const query = parseBuildingsQuery(rawQuery);
  const header = (
    <PageHeader
      title={t("list.title")}
      description={t("list.description")}
      breadcrumbs={await crumbs(t("list.title"))}
      actions={
        <Button variant="outline" asChild>
          <Link href="/maintenance">{tRepairs("landlordTitle")}</Link>
        </Button>
      }
    />
  );
  try {
    const data = await fetchBuildings(query, locale);
    return (
      <>
        {header}
        <BuildingsTable data={data} query={query} />
      </>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, "/buildings");
    return (
      <>
        {header}
        {isMissingOrganization(error) ? (
          <CreateOrganizationCard />
        ) : (
          <Callout tone="warning">{t(`states.${failureState(error)}`)}</Callout>
        )}
      </>
    );
  }
}

/** One building with its units and common areas, and its rent grid on the "Loyers" tab (FR-LEDG-06). */
export async function BuildingRoute({ id, tab }: { id: string; tab?: string | undefined }) {
  const [t, tPayments, tOverview, tLeases, tContracts, tBylaws, tDocuments, locale] = await Promise.all([
    getTranslations("portfolio"),
    getTranslations("payments.loyers"),
    getTranslations("payments.overview"),
    getTranslations("leases.byBuilding"),
    getTranslations("contracts"),
    getTranslations("leases.bylaws"),
    getTranslations("documents"),
    getLocale(),
  ]);
  try {
    const [building, leases, unitFinances] = await Promise.all([
      fetchBuilding(id, locale),
      tab === "units" ? undefined : settle(fetchLeasesByBuilding(locale)),
      tab === "units" ? settle(fetchUnitFinances(id, locale)) : undefined,
    ]);
    const financeData = unitFinances?.ok ? unitFinances.value : undefined;
    const finances = financeData?.items;
    const fromLeases = leases?.ok ? unitOccupancy(building.id, leases.value) : undefined;
    const occupancy = unitOccupancyFromFinances(financeData) ?? fromLeases;
    const active = building.units.filter((unit) => !unit.archived);
    const occupied = active.filter((unit) => occupancy?.get(unit.id)).length;
    const { address } = building;
    const current = buildingTab(tab);
    return (
      <>
        <PageHeader
          title={building.displayName}
          description={[
            `${address.civicNumber} ${address.street}, ${address.city}`,
            occupancy
              ? t("detail.occupancy", { occupied, total: active.length })
              : t("detail.unitCount", { count: active.length }),
          ].join(" · ")}
          breadcrumbs={[
            ...(await crumbs(t("list.title"))).slice(0, 1),
            { label: t("list.title"), href: "/buildings" as const },
            { label: building.displayName },
          ]}
        />
        <LinkTabs
          label={building.displayName}
          current={current}
          tabs={[
            { key: "overview", href: `/buildings/${id}` as const, label: tOverview("tab") },
            { key: "units", href: `/buildings/${id}?tab=units` as const, label: tPayments("units") },
            { key: "leases", href: `/buildings/${id}?tab=leases` as const, label: tLeases("tab") },
            { key: "loyers", href: `/buildings/${id}?tab=loyers` as const, label: tPayments("tab") },
            { key: "contracts", href: `/buildings/${id}?tab=contracts` as const, label: tContracts("tab") },
            { key: "bylaws", href: `/buildings/${id}?tab=bylaws` as const, label: tBylaws("tab") },
            { key: "documents", href: `/buildings/${id}?tab=documents` as const, label: tDocuments("title") },
          ]}
        />
        {current === "overview" ? (
          <BuildingOverviewSections
            sections={{
              maintenance: (
                <Streamed>
                  <PreventiveSection
                    buildingId={building.id}
                    units={building.units
                      .filter((unit) => !unit.archived)
                      .map(({ id: unitId, label }) => ({ id: unitId, label }))}
                  />
                </Streamed>
              ),
              notices: (
                <Streamed>
                  <NoticesSection
                    buildingId={building.id}
                    units={building.units
                      .filter((unit) => !unit.archived)
                      .map(({ id: unitId, label }) => ({ id: unitId, label }))}
                  />
                </Streamed>
              ),
              finances: (
                <Streamed rows={3}>
                  <OverviewSection buildingId={building.id} />
                </Streamed>
              ),
              paymentSettings: (
                <Streamed rows={1}>
                  <BuildingDepositEmail buildingId={building.id} />
                </Streamed>
              ),
            }}
          />
        ) : null}
        {current === "leases" ? (
          <Streamed>
            <BuildingLeases buildingId={building.id} />
          </Streamed>
        ) : null}
        {current === "contracts" ? (
          <Streamed>
            <ContractsSection buildingId={building.id} />
          </Streamed>
        ) : null}
        {current === "bylaws" ? (
          <Streamed>
            <BylawsPanel buildingId={building.id} />
          </Streamed>
        ) : null}
        {current === "loyers" ? (
          <div className="grid gap-6">
            <Streamed>
              <LoyersSection buildingId={building.id} />
            </Streamed>
            <Streamed>
              <RentCalculatorSection buildingId={building.id} />
            </Streamed>
          </div>
        ) : null}
        {current === "documents" ? (
          <Streamed>
            <DocumentsSection subjectType="BUILDING" subjectId={building.id} />
          </Streamed>
        ) : null}
        {current === "units" ? (
          <BuildingView
            building={building}
            occupancy={occupancy}
            finances={finances}
            financesUnavailable={unitFinances !== undefined && !unitFinances.ok}
          />
        ) : null}
      </>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/buildings/${id}`);
    return (
      <>
        <PageHeader title={t("list.title")} breadcrumbs={await crumbs(t("list.title"))} />
        <Callout tone="warning">{t(`states.${failureState(error)}`)}</Callout>
      </>
    );
  }
}

/** The documents panel of a building or unit; a failure shows a message and leaves the rest of the page. */
async function DocumentsSection({ subjectType, subjectId }: { subjectType: "BUILDING" | "UNIT"; subjectId: string }) {
  const [t, locale] = await Promise.all([getTranslations("portfolio"), getLocale()]);
  try {
    return <DocumentsPanel page={await fetchDocuments(subjectType, subjectId, locale)} />;
  } catch (error) {
    return <Callout tone="warning">{t(`states.${failureState(error)}`)}</Callout>;
  }
}

/** The add-building form. */
export async function NewBuildingRoute() {
  const t = await getTranslations("portfolio");
  return (
    <>
      <PageHeader
        title={t("new.title")}
        description={t("new.description")}
        breadcrumbs={await crumbs(t("new.title"))}
      />
      <NewBuildingForm />
    </>
  );
}

/** One unit: its attributes (FR-PORT-02), copy to other units, and history. */
export async function UnitRoute({ id, tab }: { id: string; tab?: string | undefined }) {
  const [t, locale] = await Promise.all([getTranslations("portfolio"), getLocale()]);
  try {
    const unit = await fetchUnit(id, locale);
    const current = tab === "technical" || tab === "listing" || tab === "documents" ? tab : "overview";
    const title = t("unit.title", { label: unit.label });
    return (
      <>
        <PageHeader
          title={title}
          description={`${unit.buildingName} (${unit.buildingCode})`}
          breadcrumbs={[
            ...(await crumbs(t("list.title"))).slice(0, 1),
            { label: t("list.title"), href: "/buildings" as const },
            { label: unit.buildingName, href: `/buildings/${unit.buildingId}?tab=units` as `/${string}` },
            { label: title },
          ]}
        />
        <LinkTabs
          label={title}
          current={current}
          tabs={[
            { key: "overview", href: `/units/${id}` as const, label: t("unit.tabOverview") },
            { key: "technical", href: `/units/${id}?tab=technical` as const, label: t("unit.tabTechnical") },
            { key: "listing", href: `/units/${id}?tab=listing` as const, label: t("unit.tabListing") },
            { key: "documents", href: `/units/${id}?tab=documents` as const, label: t("unit.tabDocuments") },
          ]}
        />
        <div className="grid gap-5">
          {unit.archived ? <Callout tone="warning">{t("unit.archived")}</Callout> : null}
          {current === "overview" ? (
            <>
              <UnitOccupants unitId={unit.id} />
              <UnitLeases unitId={unit.id} />
            </>
          ) : null}
          {current === "technical" ? (
            <>
              <p className="text-muted-foreground text-sm">{t("unit.intro")}</p>
              <UnitAttributesForm
                key={unit.current?.version ?? 0}
                unitId={unit.id}
                current={unit.current?.attributes}
              />
              <details className="group rounded-lg border p-4">
                <summary className="cursor-pointer text-sm font-medium">{t("unit.copyDisclosure")}</summary>
                <div className="mt-4">
                  <Can flag="canEditBuildings">
                    <UnitCopyForm unit={unit} />
                  </Can>
                </div>
              </details>
              <UnitHistory history={unit.history} />
            </>
          ) : null}
          {current === "listing" ? (
            <>
              <UnitListing unitId={unit.id} />
              <UnitEntries unitId={unit.id} />
            </>
          ) : null}
          {current === "documents" ? <DocumentsSection subjectType="UNIT" subjectId={unit.id} /> : null}
        </div>
      </>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/units/${id}`);
    return (
      <>
        <PageHeader title={t("list.title")} breadcrumbs={await crumbs(t("list.title"))} />
        <Callout tone="warning">{t(`states.${failureState(error)}`)}</Callout>
      </>
    );
  }
}
