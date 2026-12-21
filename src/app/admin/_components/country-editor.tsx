"use client";

import { ImagePlus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AttributeDefinition } from "@/shared/game-config.schema";
import type { GuessOption } from "@/shared/guess.schema";

import { deleteCountry, saveCountry } from "../actions";
import { field, label, primary, secondary, useCatalogForm } from "./form";

type Props = {
  country: GuessOption;
  columns: AttributeDefinition[];
  values: Record<string, string>;
  hasImage: boolean;
};

export function CountryEditor({ country, columns, values, hasImage }: Props) {
  const router = useRouter();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, startDelete] = useTransition();
  const form = useCatalogForm(saveCountry);

  function remove() {
    startDelete(async () => {
      const result = await deleteCountry(country.slug);
      if (!result.ok) return;
      router.replace("/admin", { scroll: false });
      router.refresh();
    });
  }

  return (
    <div className="min-w-0 space-y-5">
      <BorderImage slug={country.slug} hasImage={hasImage} />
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
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className={primary} disabled={form.pending || deleting}>
            <Save aria-hidden />{form.pending ? "Saving…" : "Save country"}
          </Button>
          {confirmingDelete ? (
            <>
              <Button type="button" className={secondary} disabled={deleting} onClick={remove}>
                <Trash2 aria-hidden />{deleting ? "Deleting…" : "Confirm delete"}
              </Button>
              <Button type="button" className={secondary} onClick={() => setConfirmingDelete(false)}>Cancel</Button>
            </>
          ) : (
            <Button type="button" className={secondary} onClick={() => setConfirmingDelete(true)}>
              <Trash2 aria-hidden />Delete country
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}

function BorderImage({ slug, hasImage }: { slug: string; hasImage: boolean }) {
  const [version, setVersion] = useState(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const image = new FormData(event.currentTarget).get("image");
    if (!(image instanceof File) || image.size === 0) return;
    setPending(true);
    setMessage(null);
    const data = new FormData();
    data.set("image", image);
    try {
      const response = await fetch(`/api/admin/countries/${slug}/image`, { method: "POST", body: data });
      const body = await response.json().catch(() => null) as { ok?: boolean; message?: string } | null;
      if (!response.ok || !body?.ok) {
        setFailed(true);
        setMessage(body?.message ?? "Couldn't save the border image.");
        return;
      }
      setFailed(false);
      setMessage(body.message ?? "Border image saved.");
      setVersion(Date.now());
      event.currentTarget.reset();
    } catch {
      setFailed(true);
      setMessage("Couldn't save the border image.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={upload} className="space-y-3">
      <p className={label}>Border image</p>
      {hasImage && (
        // The admin endpoint checks the role and is not the public clue.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/admin/countries/${slug}/image${version ? `?v=${version}` : ""}`}
          alt="Current border image"
          className="max-h-48 w-full rounded-lg bg-white object-contain"
        />
      )}
      <label className={label}>
        {hasImage ? "Replace image" : "Upload image"}
        <input name="image" type="file" accept="image/*" required className={`${field} py-1.5 file:mr-3 file:text-[#d9c698]`} />
      </label>
      {message && (
        <p role={failed ? "alert" : "status"} className={`rounded-lg px-3 py-2 text-sm ${failed ? "bg-red-950/70 text-red-100" : "bg-green-950/60 text-green-100"}`}>
          {message}
        </p>
      )}
      <Button type="submit" className={secondary} disabled={pending}>
        <ImagePlus aria-hidden />{pending ? "Uploading…" : "Save border image"}
      </Button>
    </form>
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
