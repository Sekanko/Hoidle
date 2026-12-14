import type { ReactNode } from "react";

type ErrorCardProps = {
  title: string;
  subtitle: string;
  children?: ReactNode;
};

export function ErrorCard({ title, subtitle, children }: ErrorCardProps) {
  return (
    <section
      role="alert"
      className="mx-auto my-8 flex w-full max-w-[500px] flex-col items-center rounded-xl border-2 border-[#ff6b6b] bg-[#d6b0b0] p-8 text-[#333] shadow-[0_8px_20px_rgba(0,0,0,0.15)]"
    >
      <h1 className="my-2 text-4xl font-bold text-[#d32f2f] [text-shadow:1px_1px_2px_rgba(0,0,0,0.2)]">
        {title}
      </h1>
      <h2 className="my-2 text-2xl font-bold text-[#d32f2f] [text-shadow:1px_1px_2px_rgba(0,0,0,0.2)]">
        {subtitle}
      </h2>
      {children && <div className="mt-4 flex flex-col items-center gap-4 text-[#555]">{children}</div>}
    </section>
  );
}
