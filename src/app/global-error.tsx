"use client";

import { useEffect } from "react";

import "./globals.css";

/** Last-resort boundary for errors in the root layout. Replaces the layout, so it renders its own html and body. */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#333831] p-6 text-center text-white">
        <h1 className="text-4xl font-medium">Oops!</h1>
        <p>Something went wrong</p>
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-md bg-white/15 px-4 py-2 text-base hover:bg-white/25"
        >
          Try again
        </button>
      </body>
    </html>
  );
}
