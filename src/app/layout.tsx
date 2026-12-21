import type { Metadata } from "next";

import { PageBackground } from "@/components/layout/page-background";
import { SiteHeader } from "@/components/layout/site-header";
import { CookieConsent } from "@/features/cookies/cookie-consent";

import "./globals.css";

export const metadata: Metadata = {
  title: "Hoidle",
  description: "Daily Hearts of Iron IV guessing game",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <PageBackground />
        <SiteHeader />
        <main className="flex flex-1 flex-col items-center px-4 text-center">
          {children}
        </main>
        <CookieConsent />
      </body>
    </html>
  );
}
