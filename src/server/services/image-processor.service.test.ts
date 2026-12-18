// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  CLUE_IMAGE_WIDTH,
  renderClueImage,
  STORED_IMAGE_WIDTH,
  toStoredWebp,
} from "./image-processor.service";

function png(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 3, background: { r: 255, g: 255, b: 255 } },
  })
    .png()
    .toBuffer();
}

describe("toStoredWebp", () => {
  it("scales large images down to the stored width as WebP", async () => {
    const output = await toStoredWebp(await png(5600, 2400));

    const { format, width, height } = await sharp(output).metadata();
    expect({ format, width, height }).toEqual({ format: "webp", width: STORED_IMAGE_WIDTH, height: 686 });
  });

  it("refuses images with more pixels than the input limit", async () => {
    await expect(toStoredWebp(await png(8000, 7000))).rejects.toThrow(/pixel/i);
  });

  it("does not enlarge small images", async () => {
    const { width } = await sharp(await toStoredWebp(await png(300, 200))).metadata();

    expect(width).toBe(300);
  });

  it("drops EXIF metadata", async () => {
    const withExif = await sharp(await png(100, 100))
      .withExif({ IFD0: { Copyright: "secret-source" } })
      .jpeg()
      .toBuffer();

    const { exif } = await sharp(await toStoredWebp(withExif)).metadata();
    expect(exif).toBeUndefined();
  });

  it("rejects input that is not an image", async () => {
    await expect(toStoredWebp(Buffer.from("not an image"))).rejects.toThrow();
  });
});

describe("renderClueImage", () => {
  it("renders the clue as WebP at the clue width", async () => {
    const stored = await toStoredWebp(await png(5600, 2400));

    const output = await renderClueImage(stored);

    const { format, width } = await sharp(output).metadata();
    expect({ format, width }).toEqual({ format: "webp", width: CLUE_IMAGE_WIDTH });
    expect(output.equals(stored)).toBe(false);
  });
});
