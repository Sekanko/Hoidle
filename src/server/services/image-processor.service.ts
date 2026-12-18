import "server-only";

import sharp from "sharp";

export const WEBP_CONTENT_TYPE = "image/webp";

/** Width stored in object storage; larger uploads are scaled down. */
export const STORED_IMAGE_WIDTH = 1600;

/** Width of the clue image sent to players. */
export const CLUE_IMAGE_WIDTH = 1200;

/** Refuses decompression bombs: an image with more pixels than this is not decoded. */
export const MAX_INPUT_PIXELS = 50_000_000;

/**
 * Normalizes an uploaded image for storage: applies EXIF orientation, scales it down and
 * re-encodes it as WebP. sharp drops metadata (EXIF, GPS, ICC names) unless asked to keep it.
 */
export async function toStoredWebp(input: Buffer): Promise<Buffer> {
  return sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize({ width: STORED_IMAGE_WIDTH, withoutEnlargement: true })
    .webp({ quality: 90 })
    .toBuffer();
}

/** Renders the clue players see. Re-encoding means the stored object is never sent as-is. */
export async function renderClueImage(input: Buffer): Promise<Buffer> {
  return sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
    .resize({ width: CLUE_IMAGE_WIDTH, withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer();
}
