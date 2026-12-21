import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import type { ImageProps } from "next/image";
import { afterEach, vi } from "vitest";

afterEach(cleanup);

// Vite resolves static image imports to URL strings and jsdom has no image optimizer,
// so next/image is replaced with a plain <img> that keeps the props tests assert on.
vi.mock("next/image", () => ({
  default: ({ src, alt, className }: ImageProps) => {
    const url = typeof src === "string" ? src : "default" in src ? src.default.src : src.src;
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={alt} className={className} />;
  },
}));
