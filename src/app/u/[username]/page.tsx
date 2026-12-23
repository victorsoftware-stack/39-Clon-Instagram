"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Bookmark, Grid3X3, Lock, ShieldBan, X } from "lucide-react";
import { PostCard } from "@/components/PostCard";
import { useApp } from "@/components/Providers";
import type { PostFeedItem } from "@/services/social";

interface ProfileData {
  id: string;
  username: string;
  fullName: string;
  bio: string;
  website: string | null;
  avatarUrl: string | null;
  isPrivate: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  followStatus: "none" | "pending" | "accepted";
  isBlockedByViewer: boolean;
  canViewPosts: boolean;
}

interface GridPost {
  id: string;
  caption: string;
  createdAt: string;
  coverUrl: string;
  mediaCount: number;
}

interface FollowRequestItem {
  followerId: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
}

export default function ProfilePage() {
  const params = useParams<{ username: string }>();
  const username = params?.username;
  const { user, t, refreshUser, setAuthModalOpen } = useApp();

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [posts, setPosts] = useState<GridPost[]>([]);
  const [savedPosts, setSavedPosts] = useState<PostFeedItem[]>([]);
  const [activeTab, setActiveTab] = useState<"posts" | "saved">("posts");
  const [loading, setLoading] = useState(true);
  const [selectedPost, setSelectedPost] = useState<PostFeedItem | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editFullName, setEditFullName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editWebsite, setEditWebsite] = useState("");
  const [editPrivate, setEditPrivate] = useState(false);
  const [followRequests, setFollowRequests] = useState<FollowRequestItem[]>([]);

  const isOwnProfile = !!user && user.username === profile?.username;

  const loadProfile = useCallback(async () => {
    if (!username) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(username)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setProfile(null);
        return;
      }
      const data = (await res.json()) as { profile: ProfileData; posts: GridPost[] };
      setProfile(data.profile);
      setPosts(data.posts);
      setEditFullName(data.profile.fullName);
      setEditBio(data.profile.bio);
      setEditWebsite(data.profile.website || "");
      setEditPrivate(data.profile.isPrivate);
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!isOwnProfile) return;
    fetch("/api/follow-requests")
      .then((r) => (r.ok ? r.json() : { requests: [] }))
      .then((d: { requests: FollowRequestItem[] }) => setFollowRequests(d.requests))
      .catch(() => undefined);
  }, [isOwnProfile]);

  async function handleFollowToggle() {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!profile) return;
    const res = await fetch(`/api/users/${profile.username}/follow`, { method: "POST" });
    if (res.ok) {
      await loadProfile();
    }
  }

  async function handleBlockToggle() {
    if (!user || !profile) return;
    const res = await fetch(`/api/users/${profile.username}/block`, { method: "POST" });
    if (res.ok) {
      await loadProfile();
    }
  }

  async function handleRespondRequest(requesterId: string, action: "accept" | "reject") {
    const res = await fetch("/api/follow-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requesterId, action }),
    });
    if (res.ok) {
      setFollowRequests((prev) => prev.filter((r) => r.followerId !== requesterId));
      await loadProfile();
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: editFullName,
        bio: editBio,
        website: editWebsite || null,
        isPrivate: editPrivate,
      }),
    });
    if (res.ok) {
      setEditOpen(false);
      await refreshUser();
      await loadProfile();
    }
  }

  async function openPostDetail(postId: string) {
    const res = await fetch(`/api/posts/${postId}`);
    if (res.ok) {
      const data = (await res.json()) as { post: PostFeedItem };
      setSelectedPost(data.post);
    }
  }

  async function loadSavedTab() {
    setActiveTab("saved");
    const res = await fetch("/api/posts?mode=saved");
    if (res.ok) {
      const data = (await res.json()) as { items: PostFeedItem[] };
      setSavedPosts(data.items);
    }
  }

  if (loading) {
    return <div className="p-10 text-center text-sm text-zinc-500">{t.feed.loading}</div>;
  }

  if (!profile) {
    return <div className="p-10 text-center text-sm text-zinc-500">404 — User not found</div>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header */}
      <section className="flex flex-col gap-6 rounded-2xl border border-zinc-200/80 bg-white/90 p-6 dark:border-zinc-800/80 dark:bg-zinc-950/90 sm:flex-row sm:items-center">
        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.username}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="lumia-gradient flex h-full w-full items-center justify-center text-2xl font-bold text-white">
              {profile.username[0]?.toUpperCase()}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-bold">@{profile.username}</h1>
            {isOwnProfile ? (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="rounded-xl border border-zinc-300 px-4 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                {t.profile.editProfile}
              </button>
            ) : (
              <>
                {!profile.isBlockedByViewer && (
                  <button
                    type="button"
                    onClick={() => void handleFollowToggle()}
                    className={`rounded-xl px-4 py-1.5 text-xs font-semibold ${
                      profile.followStatus === "none"
                        ? "lumia-gradient text-white"
                        : "border border-zinc-300 dark:border-zinc-700"
                    }`}
                  >
                    {profile.followStatus === "accepted"
                      ? t.profile.followingBtn
                      : profile.followStatus === "pending"
                        ? t.profile.requestedBtn
                        : t.profile.follow}
                  </button>
                )}
                {user && (
                  <button
                    type="button"
                    onClick={() => void handleBlockToggle()}
                    className="flex items-center gap-1 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
                  >
                    <ShieldBan className="h-3.5 w-3.5" />
                    {profile.isBlockedByViewer ? t.profile.unblock : t.profile.block}
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex gap-6 text-sm">
            <span>
              <strong>{profile.postsCount}</strong> {t.profile.posts}
            </span>
            <span>
              <strong>{profile.followersCount}</strong> {t.profile.followers}
            </span>
            <span>
              <strong>{profile.followingCount}</strong> {t.profile.following}
            </span>
          </div>

          <div className="text-sm">
            {profile.fullName && <p className="font-semibold">{profile.fullName}</p>}
            {profile.bio && (
              <p className="whitespace-pre-line text-zinc-600 dark:text-zinc-300">
                {profile.bio}
              </p>
            )}
            {profile.website && (
              <a
                href={profile.website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-orange-600 hover:underline dark:text-orange-400"
              >
                {profile.website}
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Follow Requests Inbox (Own Private Account) */}
      {isOwnProfile && followRequests.length > 0 && (
        <section className="rounded-2xl border border-zinc-200/80 bg-white/90 p-4 dark:border-zinc-800/80 dark:bg-zinc-950/90">
          <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-500">
            {t.profile.followRequests}
          </h2>
          <div className="space-y-2">
            {followRequests.map((req) => (
              <div key={req.followerId} className="flex items-center justify-between">
                <span className="text-sm font-semibold">@{req.username}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleRespondRequest(req.followerId, "accept")}
                    className="lumia-gradient rounded-lg px-3 py-1 text-xs font-semibold text-white"
                  >
                    {t.profile.accept}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRespondRequest(req.followerId, "reject")}
                    className="rounded-lg border border-zinc-300 px-3 py-1 text-xs font-semibold dark:border-zinc-700"
                  >
                    {t.profile.reject}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tabs */}
      {isOwnProfile && (
        <div className="flex justify-center gap-6 border-b border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setActiveTab("posts")}
            className={`flex items-center gap-1.5 border-b-2 pb-3 text-xs font-bold uppercase tracking-wider ${
              activeTab === "posts"
                ? "border-zinc-900 text-zinc-900 dark:border-white dark:text-white"
                : "border-transparent text-zinc-500"
            }`}
          >
            <Grid3X3 className="h-4 w-4" />
            {t.profile.tabPosts}
          </button>
          <button
            type="button"
            onClick={() => void loadSavedTab()}
            className={`flex items-center gap-1.5 border-b-2 pb-3 text-xs font-bold uppercase tracking-wider ${
              activeTab === "saved"
                ? "border-zinc-900 text-zinc-900 dark:border-white dark:text-white"
                : "border-transparent text-zinc-500"
            }`}
          >
            <Bookmark className="h-4 w-4" />
            {t.profile.tabSaved}
          </button>
        </div>
      )}

      {/* Content */}
      {!profile.canViewPosts ? (
        <div className="rounded-2xl border border-zinc-200 bg-white/85 p-10 text-center dark:border-zinc-800 dark:bg-zinc-950/85">
          <Lock className="mx-auto mb-3 h-9 w-9 text-zinc-400" />
          <h2 className="text-base font-bold">{t.profile.privateAccountTitle}</h2>
          <p className="mt-1 text-sm text-zinc-500">{t.profile.privateAccountDesc}</p>
        </div>
      ) : activeTab === "posts" ? (
        <div className="grid grid-cols-3 gap-1.5 md:gap-4">
          {posts.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => void openPostDetail(p.id)}
              className="aspect-square overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-900"
            >
              {p.coverUrl && (
                <img
                  src={p.coverUrl}
                  alt={p.caption || profile.username}
                  className="h-full w-full object-cover transition hover:scale-105"
                />
              )}
            </button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 md:gap-4">
          {savedPosts.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPost(p)}
              className="aspect-square overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-900"
            >
              {p.media[0] && (
                <img
                  src={p.media[0].url}
                  alt={p.caption || p.author.username}
                  className="h-full w-full object-cover"
                />
              )}
            </button>
          ))}
        </div>
      )}

      {/* Edit Profile Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="absolute right-4 top-4 rounded-full p-1 text-zinc-500"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
            <h2 className="mb-4 text-lg font-bold">{t.profile.editProfile}</h2>
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-500">
                  {t.auth.fullNameLabel}
                </label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-500">
                  {t.profile.bioLabel}
                </label>
                <textarea
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-500">
                  {t.profile.websiteLabel}
                </label>
                <input
                  type="url"
                  value={editWebsite}
                  onChange={(e) => setEditWebsite(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editPrivate}
                  onChange={(e) => setEditPrivate(e.target.checked)}
                />
                {t.profile.privateToggle}
              </label>
              <button
                type="submit"
                className="lumia-gradient w-full rounded-xl py-2.5 text-sm font-semibold text-white"
              >
                {t.profile.saveChanges}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Post Detail Modal */}
      {selectedPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedPost(null)}
              className="absolute right-3 top-3 z-20 rounded-full bg-black/60 p-1.5 text-white"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
            <PostCard
              post={selectedPost}
              onDeleted={() => {
                setSelectedPost(null);
                void loadProfile();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
