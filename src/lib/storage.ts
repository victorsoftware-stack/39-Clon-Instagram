import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import type { SanitizedImage } from "./media-security";

export interface StoredMediaResult {
  url: string;
  publicId: string;
  width: number;
  height: number;
}

export interface MediaStorageAdapter {
  uploadImage(image: SanitizedImage): Promise<StoredMediaResult>;
  deleteImage(publicId: string): Promise<void>;
}

class LocalMediaStorageAdapter implements MediaStorageAdapter {
  private readonly uploadDir: string;

  constructor() {
    this.uploadDir = path.join(process.cwd(), "public", "uploads");
  }

  async uploadImage(image: SanitizedImage): Promise<StoredMediaResult> {
    await fs.mkdir(this.uploadDir, { recursive: true });
    const filename = `${crypto.randomUUID()}.${image.extension}`;
    const filePath = path.join(this.uploadDir, filename);
    await fs.writeFile(filePath, image.buffer);

    return {
      url: `/uploads/${filename}`,
      publicId: filename,
      width: image.width,
      height: image.height,
    };
  }

  async deleteImage(publicId: string): Promise<void> {
    const safeName = path.basename(publicId);
    const filePath = path.join(this.uploadDir, safeName);
    await fs.unlink(filePath).catch(() => undefined);
  }
}

class CloudinaryStorageAdapter implements MediaStorageAdapter {
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;

  constructor() {
    this.cloudName = process.env.CLOUDINARY_CLOUD_NAME || "";
    this.apiKey = process.env.CLOUDINARY_API_KEY || "";
    this.apiSecret = process.env.CLOUDINARY_API_SECRET || "";

    if (!this.cloudName || !this.apiKey || !this.apiSecret) {
      throw new Error(
        "Cloudinary credentials missing (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)"
      );
    }
  }

  private signParams(params: Record<string, string>): string {
    const sorted = Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join("&");
    return crypto
      .createHash("sha1")
      .update(`${sorted}${this.apiSecret}`)
      .digest("hex");
  }

  async uploadImage(image: SanitizedImage): Promise<StoredMediaResult> {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const publicId = `lumia/${crypto.randomUUID()}`;
    const signature = this.signParams({
      folder: "lumia",
      public_id: publicId,
      timestamp,
    });

    const formData = new FormData();
    const blob = new Blob([new Uint8Array(image.buffer)], { type: image.mimeType });
    formData.append("file", blob, `${publicId}.${image.extension}`);
    formData.append("api_key", this.apiKey);
    formData.append("timestamp", timestamp);
    formData.append("folder", "lumia");
    formData.append("public_id", publicId);
    formData.append("signature", signature);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${this.cloudName}/image/upload`,
      {
        method: "POST",
        body: formData,
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Cloudinary upload failed: ${errText}`);
    }

    const data = (await response.json()) as {
      secure_url: string;
      public_id: string;
      width: number;
      height: number;
    };

    return {
      url: data.secure_url,
      publicId: data.public_id,
      width: data.width ?? image.width,
      height: data.height ?? image.height,
    };
  }

  async deleteImage(publicId: string): Promise<void> {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = this.signParams({ public_id: publicId, timestamp });

    const formData = new FormData();
    formData.append("public_id", publicId);
    formData.append("api_key", this.apiKey);
    formData.append("timestamp", timestamp);
    formData.append("signature", signature);

    await fetch(`https://api.cloudinary.com/v1_1/${this.cloudName}/image/destroy`, {
      method: "POST",
      body: formData,
    }).catch(() => undefined);
  }
}

export function getMediaStorage(): MediaStorageAdapter {
  const provider = process.env.STORAGE_PROVIDER || "local";
  if (provider === "cloudinary") {
    return new CloudinaryStorageAdapter();
  }
  return new LocalMediaStorageAdapter();
}
