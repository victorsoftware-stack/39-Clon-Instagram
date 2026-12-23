import sharp from "sharp";
import { describe, expect, it } from "vitest";
import nextConfig from "@/../next.config";
import {
  detectImageFormatByMagicBytes,
  MAX_IMAGE_BYTES,
  validateAndSanitizeImage,
} from "@/lib/media-security";
import {
  checkRateLimit,
  extractHashtags,
  extractMentions,
  sanitizeText,
  validateHttpsUrl,
} from "@/lib/security";

describe("Security Controls (OWASP Top 10)", () => {
  it("rejects SVG payloads to prevent Stored XSS", async () => {
    const svgBuffer = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    );
    expect(detectImageFormatByMagicBytes(svgBuffer)).toBeNull();
    await expect(validateAndSanitizeImage(svgBuffer)).rejects.toThrow(
      "UNSUPPORTED_FILE_TYPE"
    );
  });

  it("rejects disguised executables or HTML files", async () => {
    const htmlBuffer = Buffer.from("<!DOCTYPE html><html><script>alert(1)</script></html>");
    expect(detectImageFormatByMagicBytes(htmlBuffer)).toBeNull();
    await expect(validateAndSanitizeImage(htmlBuffer)).rejects.toThrow(
      "UNSUPPORTED_FILE_TYPE"
    );
  });

  it("rejects files exceeding MAX_IMAGE_BYTES (5 MB)", async () => {
    const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 10);
    await expect(validateAndSanitizeImage(oversized)).rejects.toThrow("FILE_TOO_LARGE");
  });

  it("accepts valid JPEG and strips EXIF metadata via re-encoding", async () => {
    const rawJpegWithExif = await sharp({
      create: {
        width: 32,
        height: 32,
        channels: 3,
        background: { r: 225, g: 29, b: 72 },
      },
    })
      .jpeg()
      .withMetadata({ exif: { IFD0: { ImageDescription: "SecretGPSCoords" } } })
      .toBuffer();

    const sanitized = await validateAndSanitizeImage(rawJpegWithExif);
    expect(sanitized.format).toBe("jpeg");
    expect(sanitized.mimeType).toBe("image/jpeg");

    const meta = await sharp(sanitized.buffer).metadata();
    expect(meta.exif).toBeUndefined();
  });

  it("sanitizes text and blocks dangerous URL schemes", () => {
    expect(sanitizeText("<script>alert(1)</script>Hello")).toBe("scriptalert(1)/scriptHello");
    expect(validateHttpsUrl("javascript:alert(1)")).toBeNull();
    expect(validateHttpsUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(validateHttpsUrl("http://insecure.example.com")).toBeNull();
    expect(validateHttpsUrl("https://lumia.app/portfolio")).toBe(
      "https://lumia.app/portfolio"
    );
  });

  it("extracts hashtags and mentions cleanly", () => {
    const tags = extractHashtags("Sunset #Madrid #GoldenHour #madrid");
    expect(tags).toEqual(["madrid", "goldenhour"]);

    const mentions = extractMentions("Photo with @Elena_Lens and @mateo.frames!");
    expect(mentions).toEqual(["elena_lens", "mateo.frames"]);
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(false);
  });

  it("configures hardened HTTP security headers in next.config.ts", async () => {
    const headerRules = await nextConfig.headers?.();
    expect(headerRules).toBeDefined();
    const headers = headerRules?.[0]?.headers ?? [];
    const keys = headers.map((h) => h.key);
    expect(keys).toContain("Content-Security-Policy");
    expect(keys).toContain("X-Frame-Options");
    expect(keys).toContain("X-Content-Type-Options");
    expect(keys).toContain("Referrer-Policy");
  });
});
