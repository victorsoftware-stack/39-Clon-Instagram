import sharp from "sharp";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export type AllowedImageFormat = "jpeg" | "png" | "webp";

export interface SanitizedImage {
  buffer: Buffer;
  format: AllowedImageFormat;
  mimeType: string;
  extension: string;
  width: number;
  height: number;
}

/**
 * Inspects file magic bytes to strictly allow JPEG, PNG, and WebP.
 * Explicitly rejects SVG, HTML, XML, PDF, and executables to prevent Stored XSS.
 */
export function detectImageFormatByMagicBytes(buffer: Buffer): AllowedImageFormat | null {
  if (buffer.length < 12) return null;

  // Reject text-based/XML/SVG payloads early
  const headText = buffer.subarray(0, 256).toString("utf8").trimStart().toLowerCase();
  if (
    headText.startsWith("<svg") ||
    headText.startsWith("<?xml") ||
    headText.startsWith("<!doctype") ||
    headText.startsWith("<html") ||
    headText.startsWith("<script")
  ) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

/**
 * Validates size, verifies magic bytes, and re-encodes the image via sharp
 * to strip all EXIF/GPS metadata and neutralize polyglot payloads.
 */
export async function validateAndSanitizeImage(inputBuffer: Buffer): Promise<SanitizedImage> {
  if (inputBuffer.length === 0) {
    throw new Error("EMPTY_FILE");
  }
  if (inputBuffer.length > MAX_IMAGE_BYTES) {
    throw new Error("FILE_TOO_LARGE");
  }

  const detected = detectImageFormatByMagicBytes(inputBuffer);
  if (!detected) {
    throw new Error("UNSUPPORTED_FILE_TYPE");
  }

  // Re-encode without metadata (no .withMetadata() call -> strips EXIF, GPS, IPTC, XMP)
  const pipeline = sharp(inputBuffer, { failOn: "error" }).rotate();

  let outputBuffer: Buffer;
  let mimeType: string;
  let extension: string;

  if (detected === "jpeg") {
    outputBuffer = await pipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    mimeType = "image/jpeg";
    extension = "jpg";
  } else if (detected === "png") {
    outputBuffer = await pipeline.png({ compressionLevel: 8 }).toBuffer();
    mimeType = "image/png";
    extension = "png";
  } else {
    outputBuffer = await pipeline.webp({ quality: 88 }).toBuffer();
    mimeType = "image/webp";
    extension = "webp";
  }

  const meta = await sharp(outputBuffer).metadata();

  return {
    buffer: outputBuffer,
    format: detected,
    mimeType,
    extension,
    width: meta.width ?? 1080,
    height: meta.height ?? 1080,
  };
}
