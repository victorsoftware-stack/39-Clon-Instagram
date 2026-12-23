"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Hash, Search as SearchIcon } from "lucide-react";
import { useApp } from "@/components/Providers";

interface SearchUser {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
}

interface SearchTag {
  id: string;
  tag: string;
  postCount: number;
}

export default function SearchPage() {
  const { t } = useApp();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<SearchUser[]>([]);
  const [hashtags, setHashtags] = useState<SearchTag[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      fetch(`/api/search?q=${encodeURIComponent(query)}`)
        .then((r) => (r.ok ? r.json() : { users: [], hashtags: [] }))
        .then((d: { users: SearchUser[]; hashtags: SearchTag[] }) => {
          setUsers(d.users);
          setHashtags(d.hashtags);
        })
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="relative mb-6">
        <SearchIcon className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.search.placeholder}
          className="w-full rounded-2xl border border-zinc-200 bg-white/90 py-3 pl-12 pr-4 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950/90"
        />
      </div>

      {loading ? (
        <p className="text-center text-sm text-zinc-500">{t.feed.loading}</p>
      ) : (
        <div className="space-y-6">
          {users.length > 0 && (
            <section className="rounded-2xl border border-zinc-200/80 bg-white/90 p-4 dark:border-zinc-800/80 dark:bg-zinc-950/90">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-500">
                {t.search.users}
              </h2>
              <div className="space-y-2">
                {users.map((u) => (
                  <Link
                    key={u.id}
                    href={`/u/${u.username}`}
                    className="flex items-center gap-3 rounded-xl p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  >
                    <div className="h-10 w-10 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                      {u.avatarUrl ? (
                        <img
                          src={u.avatarUrl}
                          alt={u.username}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="lumia-gradient flex h-full w-full items-center justify-center text-xs font-bold text-white">
                          {u.username[0]?.toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold">@{u.username}</p>
                      <p className="text-xs text-zinc-500">{u.fullName}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {hashtags.length > 0 && (
            <section className="rounded-2xl border border-zinc-200/80 bg-white/90 p-4 dark:border-zinc-800/80 dark:bg-zinc-950/90">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-500">
                {t.search.hashtags}
              </h2>
              <div className="space-y-2">
                {hashtags.map((h) => (
                  <Link
                    key={h.id}
                    href={`/explore?tag=${encodeURIComponent(h.tag)}`}
                    className="flex items-center justify-between rounded-xl p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <Hash className="h-4 w-4 text-orange-500" />
                      {h.tag}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {h.postCount} {t.profile.posts}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {query && users.length === 0 && hashtags.length === 0 && (
            <p className="text-center text-sm text-zinc-500">{t.search.noResults}</p>
          )}
        </div>
      )}
    </div>
  );
}
