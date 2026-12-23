"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Hash, X } from "lucide-react";
import { PostCard } from "@/components/PostCard";
import { useApp } from "@/components/Providers";
import type { PostFeedItem } from "@/services/social";

function ExploreContent() {
  const { t } = useApp();
  const searchParams = useSearchParams();
  const tag = searchParams.get("tag");
  const [posts, setPosts] = useState<PostFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPost, setSelectedPost] = useState<PostFeedItem | null>(null);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      mode: tag ? "hashtag" : "explore",
      limit: "24",
    });
    if (tag) params.set("tag", tag);

    fetch(`/api/posts?${params.toString()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data: { items: PostFeedItem[] }) => setPosts(data.items))
      .finally(() => setLoading(false));
  }, [tag]);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          {tag ? (
            <>
              <Hash className="h-6 w-6 text-orange-500" />
              {tag}
            </>
          ) : (
            t.nav.explore
          )}
        </h1>
      </div>

      {loading ? (
        <div className="grid grid-cols-3 gap-2 md:gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="aspect-square animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 md:gap-4">
          {posts.map((post) => (
            <button
              key={post.id}
              type="button"
              onClick={() => setSelectedPost(post)}
              className="group relative aspect-square overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-900"
            >
              {post.media[0] && (
                <img
                  src={post.media[0].url}
                  alt={post.media[0].altText || post.caption || post.author.username}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
              )}
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
                <span className="text-sm font-bold text-white">
                  ♥ {post.likeCount} · 💬 {post.commentCount}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {selectedPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedPost(null)}
              className="absolute right-3 top-3 z-20 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
            <PostCard
              post={selectedPost}
              onDeleted={(id) => {
                setPosts((prev) => prev.filter((p) => p.id !== id));
                setSelectedPost(null);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-zinc-500">...</div>}>
      <ExploreContent />
    </Suspense>
  );
}
