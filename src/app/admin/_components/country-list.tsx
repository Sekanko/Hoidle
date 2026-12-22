"use client";

import { Plus, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AttributeDefinition } from "@/shared/game-config.schema";
import type { GuessOption } from "@/shared/guess.schema";

import { createCountry } from "../actions";
import { field, label, primary, secondary, useCatalogForm } from "./form";

/** `missing` holds the keys of the columns the country has no value for. */
export type ListedCountry = GuessOption & { missing: string[] };

const ANY = "*";

export function CountryList({ countries, columns, selected, editable }: {
  countries: ListedCountry[];
  columns: AttributeDefinition[];
  selected?: string;
  editable: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [adding, setAdding] = useState(false);
  const form = useCatalogForm(createCountry, (result) => {
    if (!result.slug) return;
    setAdding(false);
    router.replace(`/admin?country=${encodeURIComponent(result.slug)}`, { scroll: false });
    router.refresh();
  });

  // An empty catalog has nothing to pick, so the form stays open even after the last country is deleted.
  const showForm = editable && (adding || countries.length === 0);

  const labels = new Map(columns.map(({ key, label }) => [key, label]));
  const incomplete = countries.filter(({ missing }) => missing.length > 0).length;
  const gaps = columns
    .map(({ key, label }) => ({ key, label, count: countries.filter(({ missing }) => missing.includes(key)).length }))
    .filter(({ count }) => count > 0);
  // Once the last gap is closed its option disappears, and the full list comes back.
  const activeFilter = filter === ANY ? (incomplete ? ANY : "") : gaps.some(({ key }) => key === filter) ? filter : "";

  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("en");
    return countries.filter(({ name, slug, missing }) =>
      (!needle || name.toLocaleLowerCase("en").includes(needle) || slug.includes(needle)) &&
      (!activeFilter || (activeFilter === ANY ? missing.length > 0 : missing.includes(activeFilter))));
  }, [countries, query, activeFilter]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <label className={`${label} shrink-0`}>
        <span className="sr-only">Search countries</span>
        <span className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/45" />
          <Input
            className={`${field} pl-9`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            type="search"
            placeholder="Search countries"
            aria-label="Search countries"
          />
        </span>
      </label>

      {incomplete > 0 && (
        <select className={`${field} shrink-0`} aria-label="Filter countries" value={activeFilter}
          onChange={(event) => setFilter(event.target.value)}>
          <option value="">All countries ({countries.length})</option>
          <option value={ANY}>Any value not set ({incomplete})</option>
          {gaps.map(({ key, label, count }) => (
            <option key={key} value={key}>{label} not set ({count})</option>
          ))}
        </select>
      )}

      {showForm ? (
        <form method="post" onSubmit={form.onSubmit} onChange={form.clear} className="shrink-0 space-y-3 rounded-xl border border-[#d9c698]/30 bg-black/15 p-3">
          <label className={label}>
            New country
            <Input className={field} name="name" required maxLength={160} autoFocus placeholder="e.g. Italy" />
          </label>
          {form.feedback}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className={primary} disabled={form.pending}>
              {form.pending ? "Adding…" : "Create country"}
            </Button>
            {countries.length > 0 && (
              <Button type="button" className={secondary} onClick={() => setAdding(false)}>Cancel</Button>
            )}
          </div>
        </form>
      ) : (
        <Button className={`${secondary} shrink-0 self-start`} disabled={!editable} onClick={() => setAdding(true)}>
          <Plus aria-hidden />Add country
        </Button>
      )}

      <ul aria-label="Countries" className="min-h-0 flex-1 space-y-1 overflow-auto pr-1">
        {visible.map((country) => (
          <li key={country.slug}>
            <button
              type="button"
              aria-current={country.slug === selected}
              onClick={() => router.replace(`/admin?country=${encodeURIComponent(country.slug)}`, { scroll: false })}
              className={`w-full rounded-lg px-3 py-2 text-left transition-colors ${
                country.slug === selected
                  ? "bg-[#d9c698] text-[#242922]"
                  : "bg-black/15 text-white hover:bg-white/10"
              }`}
            >
              <span className="block font-medium wrap-anywhere">{country.name}</span>
              <span className={`block text-xs ${country.slug === selected ? "text-[#242922]/70" : "text-white/50"}`}>
                {country.slug}
              </span>
              {country.missing.length > 0 && (
                <span className={`mt-1 block text-xs font-medium wrap-anywhere ${
                  country.slug === selected ? "text-red-900" : "text-amber-300"}`}>
                  Not set: {country.missing.map((key) => labels.get(key)).join(", ")}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {visible.length === 0 && (
        <p className="text-sm text-white/70">{countries.length ? "No matching countries." : "No countries yet."}</p>
      )}
    </div>
  );
}
