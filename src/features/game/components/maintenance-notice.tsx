import { Wrench } from "lucide-react";

export function MaintenanceNotice() {
  return (
    <section
      role="status"
      className="mx-4 my-8 flex max-w-xl flex-col items-center rounded-[15px] border border-black/40 bg-[#333831] p-8 text-center text-white shadow-[0_4px_8px_black]"
    >
      <Wrench aria-hidden className="size-10 text-[#d9c698]" />
      <h1 className="mt-4 text-3xl font-semibold">Maintenance in progress</h1>
      <p className="mt-3 text-white/80">
        We&apos;re updating the country catalog. The game will be back shortly.
      </p>
    </section>
  );
}
