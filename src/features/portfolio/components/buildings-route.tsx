import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { PageHeader } from "@/components/layout/page-header";
import { ContractsSection } from "@/features/contracts/components/contracts-section";
import { BylawsPanel } from "@/features/leases/components/bylaws-route";
import { BuildingLeases, UnitLeases, UnitOccupants } from "@/features/leases/components/leases-route";
import { UnitListing } from "@/features/listings/components/unit-listing";
import { NoticesSection } from "@/features/notices/components/notices-section";
import { CreateOrganizationCard } from "@/features/organization/components/create-organization-card";
import { LoyersSection } from "@/features/payments/components/loyers-section";
import { OverviewSection } from "@/features/payments/components/overview-section";
import { BuildingDepositEmail } from "@/features/rent-payments/components/building-deposit-email";
import { UnitEntries } from "@/features/showings/components/unit-entries";
import { Link } from "@/i18n/navigation";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";
import { failureState, isMissingOrganization } from "@/server/bff-pages/failure";

import { parseBuildingsQuery } from "../schemas/portfolio.schema";
import { fetchDocuments } from "../server/documents.service";
import { fetchBuilding, fetchBuildings } from "../server/portfolio.service";
import { fetchUnit } from "../server/unit.service";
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
  const [t, locale] = await Promise.all([getTranslations("portfolio"), getLocale()]);
  const query = parseBuildingsQuery(rawQuery);
  const header = (
    <PageHeader
      title={t("list.title")}
      description={t("list.description")}
      breadcrumbs={await crumbs(t("list.title"))}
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
    const building = await fetchBuilding(id, locale);
    const current =
      tab === "loyers" ||
      tab === "units" ||
      tab === "leases" ||
      tab === "contracts" ||
      tab === "bylaws" ||
      tab === "documents"
        ? tab
        : "overview";
    return (
      <>
        <PageHeader title={building.displayName} breadcrumbs={await crumbs(building.displayName)} />
        <nav aria-label={building.displayName} className="mb-4 flex gap-2">
          {[
            { key: "overview", href: `/buildings/${id}` as const, label: tOverview("tab") },
            { key: "units", href: `/buildings/${id}?tab=units` as const, label: tPayments("units") },
            { key: "leases", href: `/buildings/${id}?tab=leases` as const, label: tLeases("tab") },
            { key: "loyers", href: `/buildings/${id}?tab=loyers` as const, label: tPayments("tab") },
            { key: "contracts", href: `/buildings/${id}?tab=contracts` as const, label: tContracts("tab") },
            { key: "bylaws", href: `/buildings/${id}?tab=bylaws` as const, label: tBylaws("tab") },
            { key: "documents", href: `/buildings/${id}?tab=documents` as const, label: tDocuments("title") },
          ].map((item) => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={item.key === current ? "page" : undefined}
              className={`rounded-md border px-3 py-1.5 text-sm ${item.key === current ? "bg-primary text-primary-foreground" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        {current === "overview" ? (
          <div className="grid gap-6">
            <OverviewSection buildingId={building.id} />
            <NoticesSection
              buildingId={building.id}
              units={building.units
                .filter((unit) => !unit.archived)
                .map(({ id: unitId, label }) => ({ id: unitId, label }))}
            />
            <BuildingDepositEmail buildingId={building.id} />
          </div>
        ) : null}
        {current === "leases" ? <BuildingLeases buildingId={building.id} /> : null}
        {current === "contracts" ? <ContractsSection buildingId={building.id} /> : null}
        {current === "bylaws" ? <BylawsPanel buildingId={building.id} /> : null}
        {current === "loyers" ? <LoyersSection buildingId={building.id} /> : null}
        {current === "documents" ? <DocumentsSection subjectType="BUILDING" subjectId={building.id} /> : null}
        {current === "units" ? <BuildingView building={building} /> : null}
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
  const [t, tLeases, locale] = await Promise.all([
    getTranslations("portfolio"),
    getTranslations("leases"),
    getLocale(),
  ]);
  try {
    const unit = await fetchUnit(id, locale);
    const current = tab === "occupants" || tab === "leases" ? tab : "technical";
    const title = t("unit.title", { label: unit.label });
    return (
      <>
        <PageHeader
          title={title}
          description={`${unit.buildingName} (${unit.buildingCode})`}
          breadcrumbs={[
            ...(await crumbs(t("list.title"))).slice(0, 1),
            { label: unit.buildingName, href: `/buildings/${unit.buildingId}` as `/${string}` },
            { label: title },
          ]}
        />
        <nav aria-label={title} className="mb-4 flex gap-2">
          {[
            { key: "technical", href: `/units/${id}` as const, label: t("unit.tabTechnical") },
            { key: "occupants", href: `/units/${id}?tab=occupants` as const, label: t("unit.tabOccupants") },
            { key: "leases", href: `/units/${id}?tab=leases` as const, label: tLeases("byBuilding.tab") },
          ].map((item) => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={item.key === current ? "page" : undefined}
              className={`rounded-md border px-3 py-1.5 text-sm ${item.key === current ? "bg-primary text-primary-foreground" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="grid gap-5">
          {unit.archived ? <Callout tone="warning">{t("unit.archived")}</Callout> : null}
          {current === "technical" ? (
            <>
              <p className="text-muted-foreground text-sm">{t("unit.intro")}</p>
              <UnitAttributesForm
                key={unit.current?.version ?? 0}
                unitId={unit.id}
                current={unit.current?.attributes}
              />
              <UnitCopyForm unit={unit} />
              <UnitHistory history={unit.history} />
            </>
          ) : null}
          {current === "occupants" ? (
            <>
              <UnitOccupants unitId={unit.id} />
              <UnitEntries unitId={unit.id} />
            </>
          ) : null}
          {current === "leases" ? (
            <>
              <UnitListing unitId={unit.id} />
              <UnitLeases unitId={unit.id} />
              <DocumentsSection subjectType="UNIT" subjectId={unit.id} />
            </>
          ) : null}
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
