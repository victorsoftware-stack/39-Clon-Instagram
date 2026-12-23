"use client";

import React, { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { useApp } from "@/components/Providers";

interface ReportItem {
  id: string;
  targetType: "post" | "comment" | "user";
  targetPostId: string | null;
  targetCommentId: string | null;
  targetUserId: string | null;
  reason: string;
  status: "open" | "resolved_removed" | "dismissed";
  createdAt: string;
  reporterUsername: string;
}

export default function ModerationPage() {
  const { user, t } = useApp();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loading, setLoading] = useState(true);

  const isMod = user && (user.role === "ADMIN" || user.role === "MODERATOR");

  useEffect(() => {
    if (!isMod) {
      setLoading(false);
      return;
    }
    fetch("/api/moderation/reports", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { reports: [] }))
      .then((d: { reports: ReportItem[] }) => setReports(d.reports))
      .finally(() => setLoading(false));
  }, [isMod]);

  async function resolveReport(
    reportId: string,
    action: "remove_content" | "dismiss" | "suspend_user"
  ) {
    const res = await fetch("/api/moderation/reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportId, action }),
    });
    if (res.ok) {
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, status: action === "dismiss" ? "dismissed" : "resolved_removed" }
            : r
        )
      );
    }
  }

  if (!isMod) {
    return (
      <div className="p-10 text-center text-sm text-rose-500">403 — Moderator access required</div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <ShieldAlert className="h-6 w-6 text-orange-500" />
          {t.moderation.title}
        </h1>
        <p className="text-sm text-zinc-500">{t.moderation.subtitle}</p>
      </div>

      {loading ? (
        <p className="text-sm text-zinc-500">{t.feed.loading}</p>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white/85 p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/85">
          {t.moderation.empty}
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((rep) => (
            <div
              key={rep.id}
              className="rounded-2xl border border-zinc-200/80 bg-white/90 p-4 dark:border-zinc-800/80 dark:bg-zinc-950/90"
            >
              <div className="mb-2 flex items-center justify-between text-xs text-zinc-500">
                <span>
                  {rep.targetType.toUpperCase()} · @{rep.reporterUsername}
                </span>
                <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-semibold dark:bg-zinc-800">
                  {rep.status === "open"
                    ? t.moderation.statusOpen
                    : rep.status === "dismissed"
                      ? t.moderation.statusDismissed
                      : t.moderation.statusResolved}
                </span>
              </div>
              <p className="mb-3 text-sm">{rep.reason}</p>
              {rep.status === "open" && (
                <div className="flex flex-wrap gap-2">
                  {rep.targetType !== "user" && (
                    <button
                      type="button"
                      onClick={() => void resolveReport(rep.id, "remove_content")}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {t.moderation.removeContent}
                    </button>
                  )}
                  {rep.targetUserId && (
                    <button
                      type="button"
                      onClick={() => void resolveReport(rep.id, "suspend_user")}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {t.moderation.suspendUser}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void resolveReport(rep.id, "dismiss")}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold dark:border-zinc-700"
                  >
                    {t.moderation.dismiss}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
