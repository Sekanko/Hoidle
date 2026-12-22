import { type SubmitEvent, useState, useTransition } from "react";

export const field = "h-10 w-full min-w-0 rounded-lg border border-white/25 bg-[#242922] px-3 text-base font-normal text-white placeholder:text-white/45 focus-visible:ring-2 focus-visible:ring-[#d9c698] focus-visible:outline-none";
export const label = "grid min-w-0 gap-1.5 text-sm font-medium text-white/85";
export const primary = "h-10 bg-[#d9c698] px-4 text-[#242922] hover:bg-[#efdfba]";
export const secondary = "h-10 bg-white/10 text-white hover:bg-white/20 hover:text-white";

export const unsetBadge = "rounded bg-amber-300 px-1.5 py-0.5 text-xs font-semibold text-black";

type Notice = { ok: boolean; message: string; slug?: string };

export function useCatalogForm(
  action: (data: FormData) => Promise<Notice>,
  onSaved?: (result: Notice) => void,
) {
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<Notice | null>(null);

  function submit(data: FormData) {
    setNotice(null);
    startTransition(async () => {
      const result = await action(data);
      setNotice(result);
      if (result.ok) onSaved?.(result);
    });
  }

  // Keep uncontrolled inputs intact on validation errors instead of resetting the form.
  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    submit(new FormData(event.currentTarget));
  }

  const feedback = notice && (
    <p role={notice.ok ? "status" : "alert"}
      className={`rounded-lg px-3 py-2 text-sm ${notice.ok ? "bg-green-950/60 text-green-100" : "bg-red-950/70 text-red-100"}`}>
      {notice.message}
    </p>
  );

  return { pending, onSubmit, submit, feedback, clear: () => setNotice(null) };
}
