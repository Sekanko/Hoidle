"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Table2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supportsOptions } from "@/shared/admin.schema";
import { ATTRIBUTE_TYPES, type AttributeDefinition, type AttributeType } from "@/shared/game-config.schema";

import { changeColumn } from "../actions";
import { ColumnValues, type CountryValue } from "./column-values";
import type { ListedCountry } from "./country-list";
import { field, label, primary, secondary, unsetBadge, useCatalogForm } from "./form";
import { ValueInput } from "./value-input";

const typeNames = { exact: "Text", array: "List", number: "Number", boolean: "Yes / No" };

type ColumnEditorProps = {
  columns: AttributeDefinition[];
  countries: ListedCountry[];
  /** The column whose values are being edited for every country. */
  open?: { column: AttributeDefinition; countries: CountryValue[] };
};

export function ColumnEditor({ columns, countries, open: values }: ColumnEditorProps) {
  const router = useRouter();
  const [editing, setEditing] = useState<AttributeDefinition | "new" | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const form = useCatalogForm(changeColumn, () => setEditing(null));

  function change(key: string, intent: "up" | "down" | "delete") {
    const data = new FormData();
    data.set("key", key);
    data.set("intent", intent);
    form.submit(data);
  }

  function open(column: typeof editing) {
    form.clear();
    setConfirmingDelete(false);
    setEditing(column);
  }

  const countUnset = (key: string) => countries.filter(({ missing }) => missing.includes(key)).length;

  const editor = editing && (
    <form method="post" onSubmit={form.onSubmit} onChange={form.clear}
      className="space-y-4 rounded-xl border border-[#d9c698]/30 bg-black/15 p-3">
      {editing === "new"
        ? <ColumnFields unset={countries.length} />
        : <ColumnFields column={editing} unset={countUnset(editing.key)} />}
      {form.feedback}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className={primary} disabled={form.pending}>
          {form.pending ? "Saving…" : "Save column"}
        </Button>
        <Button type="button" className={secondary} onClick={() => open(null)}>Cancel</Button>
      </div>
      {editing !== "new" && (
        <div className="space-y-2 border-t border-white/15 pt-3">
          {confirmingDelete ? (
            <>
              <p role="alert" className="text-sm text-red-200">
                Delete {editing.label} and its values in {countries.length - countUnset(editing.key)} countries?
                This cannot be undone.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" className="h-10 bg-red-800 text-white hover:bg-red-700"
                  onClick={() => change(editing.key, "delete")}>
                  <Trash2 aria-hidden />Confirm delete
                </Button>
                <Button type="button" className={secondary} onClick={() => setConfirmingDelete(false)}>
                  Keep column
                </Button>
              </div>
            </>
          ) : (
            <Button type="button" className={secondary} onClick={() => setConfirmingDelete(true)}>
              <Trash2 aria-hidden />Delete column
            </Button>
          )}
        </div>
      )}
    </form>
  );

  return (
    <fieldset disabled={form.pending} className="min-w-0 space-y-3">
      {editing === "new" ? editor : (
        <Button className={secondary} disabled={!!editing} onClick={() => open("new")}>
          <Plus aria-hidden />Add column
        </Button>
      )}
      {!editing && form.feedback}
      <ol className="divide-y divide-white/10">
        {columns.map((column, index) => {
          const unset = countUnset(column.key);
          return (
          <li key={column.key} className="space-y-2 py-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#d9c698] tabular-nums">{String(index + 1).padStart(2, "0")}</span>
              <div className="min-w-0 flex-1 wrap-anywhere">
                <p className="font-medium">{column.label}</p>
                <p className="text-xs text-white/70">{typeNames[column.type]} · {column.key}</p>
                {unset > 0 && <span className={unsetBadge}>Not set in {unset} of {countries.length}</span>}
              </div>
              <div className="flex gap-1">
                <Button size="icon-lg" className={secondary} aria-label={`Move ${column.label} up`}
                  disabled={!!editing || index === 0} onClick={() => change(column.key, "up")}>
                  <ArrowUp aria-hidden />
                </Button>
                <Button size="icon-lg" className={secondary} aria-label={`Move ${column.label} down`}
                  disabled={!!editing || index === columns.length - 1} onClick={() => change(column.key, "down")}>
                  <ArrowDown aria-hidden />
                </Button>
                <Button size="icon-lg" className={secondary} aria-label={`Edit ${column.label} values`}
                  title="Values for all countries" disabled={!!editing}
                  onClick={() => router.replace(`/admin?column=${column.key}`, { scroll: false })}>
                  <Table2 aria-hidden />
                </Button>
                <Button size="icon-lg" className={secondary} aria-label={`Edit ${column.label}`}
                  disabled={!!editing} onClick={() => open(column)}>
                  <Pencil aria-hidden />
                </Button>
              </div>
            </div>
            {editing && editing !== "new" && editing.key === column.key && editor}
          </li>
          );
        })}
      </ol>
      {values && (
        <ColumnValues key={values.column.key} column={values.column} countries={values.countries}
          onClose={() => router.replace("/admin", { scroll: false })} />
      )}
    </fieldset>
  );
}

/** `unset` is the number of countries a starting value would be written to. */
function ColumnFields({ column, unset }: { column?: AttributeDefinition; unset: number }) {
  const [type, setType] = useState<AttributeType>(column?.type ?? "exact");
  const [options, setOptions] = useState(column?.options?.join(", ") ?? "");
  const [filling, setFilling] = useState(false);
  const [fill, setFill] = useState("");
  return (
    <>
      <input type="hidden" name="intent" value={column ? "edit" : "add"} />
      {column ? <input type="hidden" name="key" value={column.key} /> : (
        <>
          <label className={label}>
            Key
            <Input className={field} name="key" placeholder="e.g. focusTree" required maxLength={64}
              pattern="[a-zA-Z][a-zA-Z0-9]*" title="Start with a letter. Use letters and numbers only." />
          </label>
          <label className={label}>
            Type
            <select className={field} name="type" value={type}
              onChange={(e) => {
                setType(e.target.value as AttributeType);
                setFill("");
              }}>
              {ATTRIBUTE_TYPES.map((value) => <option key={value} value={value}>{typeNames[value]}</option>)}
            </select>
          </label>
          <p className="text-xs text-white/75">The key and type cannot be edited later.</p>
        </>
      )}
      <label className={label}>
        Label
        <Input className={field} name="label" defaultValue={column?.label} required maxLength={160} />
      </label>
      {supportsOptions(type) && (
        <label className={label}>
          Options
          <Input className={field} name="options" value={options}
            onChange={(e) => {
              setOptions(e.target.value);
              setFill("");
            }}
            placeholder="Comma-separated, or blank for any value" />
        </label>
      )}
      {column && unset === 0 ? (
        <p className="text-xs text-white/75">Every country has a value for this column.</p>
      ) : (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm font-medium text-white/85">
            <input type="checkbox" className="size-4 accent-[#d9c698]" checked={filling}
              onChange={(e) => setFilling(e.target.checked)} />
            {column ? `Set a starting value for ${unset} without a value` : "Set a starting value for all countries"}
          </label>
          {filling && (
            <ValueInput name="fill"
              column={{ type, options: options.split(",").map((option) => option.trim()).filter(Boolean) }} value={fill} required={type !== "array"}
              ariaLabel="Starting value" onChange={setFill} />
          )}
          <p className="text-xs text-white/75">
            {column
              ? "Optional. Values that are already set do not change."
              : "Optional. Without it the countries are marked as not set, and you can set a value for them later."}
          </p>
        </div>
      )}
    </>
  );
}
