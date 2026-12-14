import Link from "next/link";

import { ErrorCard } from "@/components/feedback/error-card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return (
    <ErrorCard title="404" subtitle="This page doesn't exist">
      <Link href="/" className={cn(buttonVariants(), "h-auto px-4 py-2 text-base")}>
        Back to game modes
      </Link>
    </ErrorCard>
  );
}
