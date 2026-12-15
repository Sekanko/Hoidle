"use client";

import { Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AttributeDefinition } from "@/shared/game-config.schema";
import type { GuessOption } from "@/shared/guess.schema";

import { saveCountry } from "../actions";
import { field, label, primary, useCatalogForm } from "./form";

type Props = {
  countries: GuessOption[];
  country: GuessOption;
  columns: AttributeDefinition[];
  values: Record<string, string>;
};

export function CountryEditor({ countries, country, columns, values }: Props) {
  const router = useRouter();
  const [loading, startTransition] = useTransition();
  const form = useCatalogForm(saveCountry);

  function selectCountry(slug: string) {
    startTransition(() => router.replace(`/admin?country=${encodeURIComponent(slug)}`, { scroll: false }));
  }

  return (
    <fieldset disabled={loading || form.pending} className="min-w-0 space-y-5">
      <label className={label}>
        Select country
        <select className={field} value={country.slug} onChange={(e) => selectCountry(e.target.value)}>
          {countries.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
        </select>
      </label>
      <form method="post" onSubmit={form.onSubmit} onChange={form.clear}
        className="space-y-5 border-t border-white/15 pt-5">
        <input type="hidden" name="slug" value={country.slug} />
        <label className={label}>
          Country name
          <Input key={country.name} className={field} name="name" defaultValue={country.name} required maxLength={160} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {columns.map((column) => (
            <AttributeField key={`${column.key}:${values[column.key]}`} column={column} value={values[column.key]} />
          ))}
        </div>
        {form.feedback}
        <Button type="submit" className={primary} disabled={loading || form.pending}>
          <Save aria-hidden />{form.pending ? "Saving…" : "Save country"}
        </Button>
      </form>
    </fieldset>
  );
}

function AttributeField({ column, value }: { column: AttributeDefinition; value: string }) {
  const { type, options, key } = column;
  const props = { name: `value.${key}`, defaultValue: value, className: field };
  const list = type === "array";
  if (list && options?.length) {
    return <OptionList column={column} value={value} />;
  }
  return (
    <div className={list ? "sm:col-span-2" : "min-w-0"}>
      <label className={label}>
        {column.label}
        {type === "boolean" || (type === "exact" && options?.length) ? (
          <select {...props} required>
            <option value="" disabled>Choose…</option>
            {type === "boolean" ? (
              <>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </>
            ) : options?.map((option) => <option key={option}>{option}</option>)}
          </select>
        ) : (
          <Input {...props} required={!list} type={type === "number" ? "number" : "text"}
            step={type === "number" ? "any" : undefined} placeholder={list ? "None" : undefined}
            aria-describedby={list ? `hint-${key}` : undefined} />
        )}
      </label>
      {list && (
        <p id={`hint-${key}`} className="mt-1 text-xs leading-5 text-white/70">
          Separate with commas. Leave blank for none.
        </p>
      )}
    </div>
  );
}

function OptionList({ column, value }: { column: AttributeDefinition; value: string }) {
  const [selected, setSelected] = useState(() => value ? value.split(", ") : []);
  return (
    <fieldset className="min-w-0 sm:col-span-2">
      <legend className={label}>{column.label}</legend>
      <input type="hidden" name={`value.${column.key}`} value={selected.join(", ")} />
      <div className="mt-2 flex flex-wrap gap-2">
        {column.options?.map((option) => (
          <label key={option} className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-black/15 px-3 py-2 text-sm wrap-anywhere has-checked:border-[#d9c698] has-checked:bg-[#d9c698]/10">
            <input type="checkbox" className="size-4 accent-[#d9c698]" checked={selected.includes(option)}
              onChange={(e) => setSelected(e.target.checked
                ? [...selected, option]
                : selected.filter((item) => item !== option))} />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
