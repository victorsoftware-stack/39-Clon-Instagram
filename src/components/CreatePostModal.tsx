"use client";

import React, { useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { useApp } from "./Providers";

interface CreatePostModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

interface UploadedPreview {
  url: string;
  publicId: string;
  width: number;
  height: number;
  altText: string;
}

const FILTERS = [
  { id: "none", css: "" },
  { id: "warm", css: "sepia-[.25] saturate-125 contrast-105" },
  { id: "mono", css: "grayscale contrast-110" },
  { id: "vivid", css: "saturate-150 contrast-105" },
] as const;

export function CreatePostModal({ open, onClose, onCreated }: CreatePostModalProps) {
  const { t } = useApp();
  const [previews, setPreviews] = useState<UploadedPreview[]>([]);
  const [aspectRatio, setAspectRatio] = useState<"1:1" | "4:5" | "16:9">("1:1");
  const [filterId, setFilterId] = useState<(typeof FILTERS)[number]["id"]>("none");
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, 10 - previews.length);
    if (files.length === 0) return;

    setError(null);
    setUploading(true);

    try {
      const uploaded: UploadedPreview[] = [];
      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        if (!res.ok) {
          setError(t.composer.uploadError);
          continue;
        }
        const data = (await res.json()) as {
          url: string;
          publicId: string;
          width: number;
          height: number;
        };
        uploaded.push({ ...data, altText: "" });
      }
      setPreviews((prev) => [...prev, ...uploaded]);
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (previews.length === 0) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caption,
          location: location || null,
          media: previews.map((p) => ({
            url: p.url,
            publicId: p.publicId,
            altText: p.altText,
            aspectRatio,
            width: p.width,
            height: p.height,
          })),
        }),
      });

      if (!res.ok) {
        setError(t.auth.errorGeneric);
        return;
      }

      setPreviews([]);
      setCaption("");
      setLocation("");
      onCreated();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  const activeFilterCss = FILTERS.find((f) => f.id === filterId)?.css || "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{t.composer.title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50 p-6 text-center transition hover:border-orange-500 dark:border-zinc-700 dark:bg-zinc-900">
            <ImagePlus className="mb-2 h-8 w-8 text-orange-500" />
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
              {uploading ? t.feed.loading : t.composer.selectImages}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => void handleFileSelect(e)}
              className="hidden"
            />
          </label>

          {previews.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {previews.map((p, idx) => (
                <div key={p.publicId + idx} className="relative overflow-hidden rounded-xl">
                  <img
                    src={p.url}
                    alt={p.altText || "Preview"}
                    className={`aspect-square w-full object-cover ${activeFilterCss}`}
                  />
                  <button
                    type="button"
                    onClick={() => setPreviews((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
                    aria-label="Remove image"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-500">
                {t.composer.aspectRatio}
              </label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as "1:1" | "4:5" | "16:9")}
                className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="1:1">1:1 (Square)</option>
                <option value="4:5">4:5 (Portrait)</option>
                <option value="16:9">16:9 (Landscape)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-500">
                {t.composer.filter}
              </label>
              <select
                value={filterId}
                onChange={(e) =>
                  setFilterId(e.target.value as (typeof FILTERS)[number]["id"])
                }
                className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="none">{t.composer.filterNone}</option>
                <option value="warm">{t.composer.filterWarm}</option>
                <option value="mono">{t.composer.filterMono}</option>
                <option value="vivid">{t.composer.filterVivid}</option>
              </select>
            </div>
          </div>

          <textarea
            rows={3}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={t.composer.captionPlaceholder}
            className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-orange-500 dark:border-zinc-700"
          />

          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={t.composer.locationPlaceholder}
            className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-orange-500 dark:border-zinc-700"
          />

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || previews.length === 0}
            className="lumia-gradient w-full rounded-xl py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-50"
          >
            {submitting ? t.composer.publishing : t.composer.publish}
          </button>
        </form>
      </div>
    </div>
  );
}
