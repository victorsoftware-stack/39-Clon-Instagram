"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { useApp } from "@/components/Providers";
import { formatRelativeTime } from "@/lib/i18n";

interface NotificationItem {
  id: string;
  type: "follow" | "follow_request" | "follow_accepted" | "like" | "comment" | "mention";
  postId: string | null;
  isRead: boolean;
  createdAt: string;
  actor: {
    id: string;
    username: string;
    avatarUrl: string | null;
  };
}

export default function NotificationsPage() {
  const { user, locale, t } = useApp();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    fetch("/api/notifications", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { notifications: [] }))
      .then((d: { notifications: NotificationItem[] }) => setItems(d.notifications))
      .finally(() => setLoading(false));
  }, [user]);

  async function markAllRead() {
    await fetch("/api/notifications", { method: "PATCH" });
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Bell className="h-6 w-6 text-orange-500" />
          {t.notifications.title}
        </h1>
        {items.some((n) => !n.isRead) && (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            <CheckCheck className="h-4 w-4" />
            {t.notifications.markAllRead}
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-zinc-500">{t.feed.loading}</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white/85 p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/85">
          {t.notifications.empty}
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((n) => (
            <div
              key={n.id}
              className={`flex items-center justify-between rounded-2xl border p-4 ${
                n.isRead
                  ? "border-zinc-200/80 bg-white/80 dark:border-zinc-800/80 dark:bg-zinc-950/80"
                  : "border-orange-300 bg-orange-50/70 dark:border-orange-900/50 dark:bg-orange-950/20"
              }`}
            >
              <div className="text-sm">
                <Link
                  href={`/u/${n.actor.username}`}
                  className="mr-1.5 font-semibold hover:underline"
                >
                  @{n.actor.username}
                </Link>
                <span>{t.notifications[n.type]}</span>
              </div>
              <span className="text-xs text-zinc-400">
                {formatRelativeTime(n.createdAt, locale)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
