"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { AUTH_BUTTON_CLASS } from "@/features/auth/components/auth-button-class";

import {
  acceptNecessaryCookies,
  consentGrantedOnServer,
  hasNecessaryCookieConsent,
  subscribeCookieConsent,
} from "./consent";

/** Blocks the page until the visitor accepts the cookies required to sign in. */
export function CookieConsent() {
  const accepted = useSyncExternalStore(
    subscribeCookieConsent,
    hasNecessaryCookieConsent,
    consentGrantedOnServer,
  );
  const acceptRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (accepted) return;
    acceptRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [accepted]);

  if (accepted) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cookie-consent-title"
        aria-describedby="cookie-consent-description"
        className="w-full max-w-md rounded-md border border-white/15 bg-[rgb(32,36,31)] px-5 py-4 text-left text-[#f5f5e8] shadow-[0_12px_32px_rgba(0,0,0,0.85)]"
        onKeyDown={(event) => {
          if (event.key === "Escape" || event.key === "Tab") event.preventDefault();
        }}
      >
        <h2 id="cookie-consent-title" className="text-lg font-semibold">
          Necessary cookies
        </h2>
        <p id="cookie-consent-description" className="mt-2 text-sm leading-relaxed text-[#f5f5e8]/90">
          Hoidle uses only the cookies required to sign you in and keep that session. Playing without an
          account does not set a cookie. Accepting stores this choice in this browser and does not add one.
        </p>
        <div className="mt-4 flex justify-center">
          <Button
            ref={acceptRef}
            type="button"
            variant="outline"
            className={AUTH_BUTTON_CLASS}
            onClick={() => {
              acceptNecessaryCookies();
            }}
          >
            Accept
          </Button>
        </div>
      </div>
    </div>
  );
}
