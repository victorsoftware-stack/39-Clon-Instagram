"use client";

import React, { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { useApp } from "./Providers";

interface StoryItem {
  id: string;
  mediaUrl: string;
  caption: string | null;
  expiresAt: string;
  createdAt: string;
  viewed: boolean;
  author: {
    id: string;
    username: string;
    avatarUrl: string | null;
  };
}

export function StoriesBar() {
  const { user, t, setAuthModalOpen } = useApp();
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [activeStory, setActiveStory] = useState<StoryItem | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadStories = async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/stories", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { stories: StoryItem[] };
        setStories(data.stories);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadStories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  async function handleAddStory(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const up = await fetch("/api/upload", { method: "POST", body: fd });
      if (!up.ok) return;
      const uploaded = (await up.json()) as { url: string };
      await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaUrl: uploaded.url }),
      });
      await loadStories();
    } finally {
      setUploading(false);
    }
  }

  function openStory(story: StoryItem) {
    setActiveStory(story);
    if (!story.viewed) {
      fetch(`/api/stories/${story.id}/view`, { method: "POST" }).catch(() => undefined);
      setStories((prev) =>
        prev.map((s) => (s.id === story.id ? { ...s, viewed: true } : s))
      );
    }
  }

  if (!user) return null;

  return (
    <>
      <div className="mb-6 flex items-center gap-4 overflow-x-auto rounded-2xl border border-zinc-200/80 bg-white/80 p-4 backdrop-blur-sm dark:border-zinc-800/80 dark:bg-zinc-950/80">
        <label className="flex shrink-0 cursor-pointer flex-col items-center gap-1.5">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed border-zinc-300 bg-zinc-50 transition hover:border-orange-500 dark:border-zinc-700 dark:bg-zinc-900">
            <Plus className={`h-6 w-6 text-orange-500 ${uploading ? "animate-spin" : ""}`} />
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                if (!user) setAuthModalOpen(true);
                else void handleAddStory(e);
              }}
              className="hidden"
            />
          </div>
          <span className="max-w-[70px] truncate text-xs text-zinc-500">{t.feed.addStory}</span>
        </label>

        {stories.map((story) => (
          <button
            key={story.id}
            type="button"
            onClick={() => openStory(story)}
            className="flex shrink-0 flex-col items-center gap-1.5"
          >
            <div
              className={`rounded-full p-[2.5px] ${
                story.viewed ? "bg-zinc-300 dark:bg-zinc-700" : "lumia-gradient"
              }`}
            >
              <div className="h-14 w-14 overflow-hidden rounded-full border-2 border-white bg-zinc-200 dark:border-zinc-950 dark:bg-zinc-800">
                <img
                  src={story.author.avatarUrl || story.mediaUrl}
                  alt={story.author.username}
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
            <span className="max-w-[70px] truncate text-xs font-medium">
              {story.author.username}
            </span>
          </button>
        ))}
      </div>

      {activeStory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-h-[85vh] w-full max-w-sm overflow-hidden rounded-2xl bg-zinc-950 shadow-2xl">
            <div className="absolute left-0 right-0 top-0 z-10 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent p-4 text-white">
              <span className="text-sm font-semibold">@{activeStory.author.username}</span>
              <button
                type="button"
                onClick={() => setActiveStory(null)}
                className="rounded-full bg-black/40 p-1.5 hover:bg-black/70"
                aria-label="Close story"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={activeStory.mediaUrl}
              alt={activeStory.caption || activeStory.author.username}
              className="h-[75vh] w-full object-cover"
            />
            {activeStory.caption && (
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4 text-center text-sm text-white">
                {activeStory.caption}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
