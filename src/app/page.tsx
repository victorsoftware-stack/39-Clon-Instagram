"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Crown } from "lucide-react";
import { PostCard } from "@/components/PostCard";
import { useApp } from "@/components/Providers";
import { StoriesBar } from "@/components/StoriesBar";
import type { PostFeedItem } from "@/services/social";

interface SuggestedUser {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
}

export default function HomePage() {
  const { user, authLoading, t } = useApp();
  const [posts, setPosts] = useState<PostFeedItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [suggested, setSuggested] = useState<SuggestedUser[]>([]);

  const fetchFeed = useCallback(
    async (cursor?: string | null) => {
      const mode = user ? "following" : "explore";
      const params = new URLSearchParams({ mode, limit: "10" });
      if (cursor) params.set("cursor", cursor);

      const res = await fetch(`/api/posts?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items: PostFeedItem[];
        nextCursor: string | null;
      };
      if (cursor) {
        setPosts((prev) => [...prev, ...data.items]);
      } else {
        setPosts(data.items);
      }
      setNextCursor(data.nextCursor);
    },
    [user]
  );

  useEffect(() => {
    if (authLoading) return;
    setLoading(true);
    Promise.all([
      fetchFeed(null),
      fetch("/api/search")
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { users?: SuggestedUser[] } | null) => {
          if (d?.users) setSuggested(d.users);
        }),
    ]).finally(() => setLoading(false));
  }, [authLoading, fetchFeed]);

  useEffect(() => {
    const handler = () => void fetchFeed(null);
    window.addEventListener("lumia:post-created", handler);
    return () => window.removeEventListener("lumia:post-created", handler);
  }, [fetchFeed]);

  async function handleLoadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    await fetchFeed(nextCursor);
    setLoadingMore(false);
  }

  return (
    <div className="mx-auto grid max-w-4xl grid-cols-1 gap-8 lg:grid-cols-12">
      <div className="lg:col-span-8">
        <StoriesBar />

        {loading ? (
          <div className="space-y-6">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-96 animate-pulse rounded-2xl border border-zinc-200 bg-white/60 dark:border-zinc-800 dark:bg-zinc-900/60"
              />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 bg-white/85 p-10 text-center dark:border-zinc-800 dark:bg-zinc-950/85">
            <Crown className="mx-auto mb-3 h-10 w-10 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-lg font-bold">{t.feed.emptyTitle}</h2>
            <p className="mt-1 text-sm text-zinc-500">{t.feed.emptySubtitle}</p>
            <Link
              href="/explore"
              className="lumia-gradient mt-4 inline-block rounded-xl px-5 py-2 text-sm font-semibold text-white"
            >
              {t.feed.goExplore}
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onDeleted={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
              />
            ))}

            {nextCursor && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => void handleLoadMore()}
                  disabled={loadingMore}
                  className="rounded-xl border border-zinc-300 bg-white px-5 py-2 text-sm font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                >
                  {loadingMore ? t.feed.loading : t.feed.loadMore}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Desktop Suggested Sidebar */}
      <aside className="hidden lg:col-span-4 lg:block">
        <div className="sticky top-6 rounded-2xl border border-zinc-200/80 bg-white/85 p-5 backdrop-blur-xs dark:border-zinc-800/80 dark:bg-zinc-950/85">
          <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-zinc-500">
            {t.feed.suggestedUsers}
          </h3>
          <div className="space-y-3">
            {suggested.map((su) => (
              <Link
                key={su.id}
                href={`/u/${su.username}`}
                className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <div className="h-10 w-10 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  {su.avatarUrl ? (
                    <img
                      src={su.avatarUrl}
                      alt={su.username}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="lumia-gradient flex h-full w-full items-center justify-center text-xs font-bold text-white">
                      {su.username[0]?.toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{su.username}</p>
                  <p className="truncate text-xs text-zinc-500">{su.fullName}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
