"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { SearchableFormSelect } from "@/components/ui/combobox";

export function InboxFilters({
  tenant,
  unread,
  selectedScope,
  selectedType,
  scopeOptions,
  labels,
}: {
  tenant: boolean;
  unread: boolean;
  selectedScope: string;
  selectedType: string;
  scopeOptions: { value: string; label: string }[];
  labels: {
    unread: string;
    scope: string;
    scopePlaceholder: string;
    search: string;
    none: string;
    type: string;
    typePlaceholder: string;
    lease: string;
    building: string;
    all: string;
    repair: string;
    arrears: string;
    general: string;
    apply: string;
  };
}) {
  const [unreadOnly, setUnreadOnly] = useState(unread);
  const types = [
    { value: "", label: labels.all },
    { value: "LEASE", label: labels.lease },
    { value: "REPAIR", label: labels.repair },
    { value: "ARREARS", label: labels.arrears },
    { value: "GENERAL", label: labels.general },
  ];
  return (
    <form
      action={tenant ? "/tenant/messages" : "/messages"}
      className="bg-card grid gap-3 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-4"
      method="get"
    >
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input
          checked={unreadOnly}
          name="unread"
          onChange={(event) => setUnreadOnly(event.currentTarget.checked)}
          type="checkbox"
          value="true"
        />
        {labels.unread}
      </label>
      <div className="grid gap-1 text-sm">
        <span>{labels.scope}</span>
        <SearchableFormSelect
          ariaLabel={labels.scope}
          emptyLabel={labels.none}
          name={tenant ? "leaseId" : "buildingId"}
          options={scopeOptions}
          placeholder={labels.scopePlaceholder}
          searchLabel={labels.search}
          defaultValue={selectedScope}
        />
      </div>
      {!tenant ? (
        <div className="grid gap-1 text-sm">
          <span>{labels.type}</span>
          <SearchableFormSelect
            ariaLabel={labels.type}
            emptyLabel={labels.none}
            defaultValue={selectedType}
            name="type"
            options={types}
            placeholder={labels.typePlaceholder}
            searchLabel={labels.search}
          />
        </div>
      ) : null}
      <div className="flex items-end">
        <Button className="w-full" type="submit" variant="secondary">
          {labels.apply}
        </Button>
      </div>
    </form>
  );
}
