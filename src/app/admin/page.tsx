import { Columns3, Gamepad2, Globe } from "lucide-react";
import type { Metadata } from "next";

import { requireAdmin } from "@/server/auth/current-user";
import { listCountries } from "@/server/db/repositories/admin.repository";
import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";
import { createMongoEntityRepository } from "@/server/db/repositories/entity.repository";
import { createMongoGameConfigRepository } from "@/server/db/repositories/game-config.repository";
import { missingColumns, toInputValue } from "@/server/services/admin-catalog.service";

import { ColumnEditor } from "./_components/column-editor";
import { CountryEditor } from "./_components/country-editor";
import { CountryList } from "./_components/country-list";
import { MaintenancePanel } from "./_components/maintenance-panel";
import { ModePanel } from "./_components/mode-panel";

export const metadata: Metadata = { title: "Country catalog | Hoidle", robots: { index: false } };

const card = "min-w-0 rounded-[15px] border border-black/40 bg-[#333831] p-4 shadow-[0_4px_8px_black] sm:p-6";
const heading = "mb-4 flex items-center gap-2 text-xl font-semibold [&_svg]:size-5 [&_svg]:text-[#d9c698]";

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  await requireAdmin();
  const [{ country, column }, countries, columns, { maintenance, disabledModes }] = await Promise.all([
    searchParams, listCountries(), createMongoGameConfigRepository().getAttributes(),
    getCatalogState(),
  ]);
  const selected = countries.find(({ slug }) => slug === country) ?? countries[0];
  const record = selected ? await createMongoEntityRepository().findBySlug(selected.slug) : null;

  // Only the selected country's active, editable fields cross the client boundary.
  const values = Object.fromEntries(columns.map((definition) =>
    [definition.key, toInputValue(definition, record?.attributes[definition.key])]));

  const openColumn = columns.find(({ key }) => key === column);
  const columnValues = openColumn && countries.map(({ slug, name, attributes }) =>
    ({ slug, name, value: toInputValue(openColumn, attributes[openColumn.key]) }));
  const listed = countries.map(({ slug, name, attributes }) =>
    ({ slug, name, missing: missingColumns(columns, attributes).map(({ key }) => key) }));

  return (
    <div className="mb-12 w-full max-w-6xl text-left text-white">
      <header className="mb-5 drop-shadow-md">
        <p className="text-xs font-bold tracking-[0.2em] text-[#e4d3ab] uppercase">Administration</p>
        <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">Country catalog</h1>
      </header>
      <MaintenancePanel active={maintenance} />
      <div className="grid items-stretch gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="relative lg:min-h-[28rem]">
          <section className={`${card} flex flex-col lg:absolute lg:inset-0 lg:overflow-hidden`}>
            <h2 className={`${heading} shrink-0`}><Globe aria-hidden />Countries</h2>
            <CountryList countries={listed} columns={columns} selected={record?.slug} editable={maintenance} />
          </section>
        </div>
        <section className={card}>
          {record ? (
            <fieldset disabled={!maintenance} className="min-w-0 disabled:opacity-60">
              <CountryEditor
                key={record.slug}
                country={{ slug: record.slug, name: record.name }}
                values={values}
                columns={columns}
                hasImage={record.media !== null}
              />
            </fieldset>
          ) : <p className="text-white/75">{maintenance ? "Add a country to start editing it." : "No countries yet. Start maintenance to add one."}</p>}
        </section>
      </div>
      <section className={`${card} mt-5`}>
        <h2 className={heading}><Columns3 aria-hidden />Columns</h2>
        <fieldset disabled={!maintenance} className="min-w-0 disabled:opacity-60">
          <ColumnEditor columns={columns} countries={listed} open={openColumn && columnValues
            ? { column: openColumn, countries: columnValues } : undefined} />
        </fieldset>
      </section>
      <section className={`${card} mt-5`}>
        <h2 className={heading}><Gamepad2 aria-hidden />Game modes</h2>
        <ModePanel disabledModes={disabledModes} />
      </section>
    </div>
  );
}
