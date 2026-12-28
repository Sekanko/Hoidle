"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { AttributeDefinition } from "@/shared/game-config.schema";

import { changeColumn, saveColumnValues } from "../actions";
import { label, primary, secondary, unsetBadge, useCatalogForm } from "./form";
import { ValueInput } from "./value-input";

/** `value` is `null` while the country has none. */
export type CountryValue = { slug: string; name: string; value: string | null };

/** One column's value for every country. Only edited rows are submitted, so the rest can stay unset. */
export function ColumnValues({ column, countries, onClose }: {
  column: AttributeDefinition;
  countries: CountryValue[];
  onClose: () => void;
}) {
  const list = column.type === "array";
  const values = useCatalogForm(saveColumnValues);
  const starting = useCatalogForm(changeColumn);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [fill, setFill] = useState("");
  const [onlyUnset, setOnlyUnset] = useState(false);

  const unsetCount = countries.filter(({ value }) => value === null).length;
  // Edited rows stay visible, so nothing is submitted (or rejected) out of sight.
  const visible = countries.filter(({ slug, value }) => !onlyUnset || value === null || slug in edits);

  const edit = (slug: string, value: string) => {
    values.clear();
    setEdits((current) => ({ ...current, [slug]: value }));
  };

  /** Clearing a list means "none"; clearing any other value that was never set leaves it unset. */
  const isUnset = ({ slug, value }: CountryValue) =>
    value === null && (!(slug in edits) || (!list && edits[slug].trim() === ""));

  const changed = countries.some((country) => country.slug in edits && !isUnset(country));

  return (
    <div className="mt-5 space-y-4 border-t border-white/15 pt-5">
      <h3 className="text-lg font-semibold">{column.label}: all countries</h3>
      {list && (
        <p className="text-xs text-white/75">
          Separate with commas.
          {column.options?.length ? ` Options: ${column.options.join(", ")}.` : ""}
        </p>
      )}
      {unsetCount > 0 && (
        <form method="post" onSubmit={starting.onSubmit} onChange={starting.clear}
          className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="intent" value="fill" />
          <input type="hidden" name="key" value={column.key} />
          <div className="w-full max-w-xs">
            <label className={label}>
              Starting value
              <ValueInput column={column} name="fill" value={fill} required={!list} onChange={setFill} />
            </label>
          </div>
          <Button type="submit" className={secondary} disabled={starting.pending}>
            {starting.pending ? "Saving…" : `Set for ${unsetCount} without a value`}
          </Button>
        </form>
      )}
      {starting.feedback}
      {unsetCount > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[#d9c698]" checked={onlyUnset}
            onChange={(event) => setOnlyUnset(event.target.checked)} />
          Show only countries without a value
        </label>
      )}
      <form method="post" onSubmit={values.onSubmit} className="space-y-4">
        <input type="hidden" name="key" value={column.key} />
        <div className="grid max-h-[32rem] gap-3 overflow-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((country) => {
            const { slug, name, value } = country;
            const unset = isUnset(country);
            return (
              <div key={slug} className="min-w-0">
                <label className={label}>
                  {name}
                  <ValueInput
                    column={column}
                    name={slug in edits && !unset ? `value.${slug}` : undefined}
                    value={edits[slug] ?? value ?? ""}
                    required={!unset && !list}
                    placeholder={unset ? "" : undefined}
                    onChange={(next) => edit(slug, next)}
                  />
                </label>
                {unset && (
                  <p className="mt-1.5 flex items-center gap-2">
                    <span className={unsetBadge}>Not set</span>
                    {list && (
                      <button type="button" className="text-xs underline underline-offset-4"
                        aria-label={`Set ${name} to none`} onClick={() => edit(slug, "")}>
                        Set to none
                      </button>
                    )}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        {values.feedback}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className={primary} disabled={values.pending || !changed}>
            {values.pending ? "Saving…" : "Save values"}
          </Button>
          <Button type="button" className={secondary} onClick={onClose}>Close</Button>
        </div>
      </form>
    </div>
  );
}
