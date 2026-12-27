"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Trash2,
} from "lucide-react";
import type { PostFeedItem } from "@/services/social";
import { formatRelativeTime } from "@/lib/i18n";
import { useApp } from "./Providers";

interface CommentItem {
  id: string;
  body: string;
  createdAt: string;
  author: {
    id: string;
    username: string;
    avatarUrl: string | null;
  };
}

interface PostCardProps {
  post: PostFeedItem;
  onDeleted?: (postId: string) => void;
}

export function PostCard({ post, onDeleted }: PostCardProps) {
  const { user, locale, t, setAuthModalOpen } = useApp();
  const [slideIndex, setSlideIndex] = useState(0);
  const [liked, setLiked] = useState(post.isLiked);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [saved, setSaved] = useState(post.isSaved);
  const [commentCount, setCommentCount] = useState(post.commentCount);
  const [showHeartBurst, setShowHeartBurst] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsList, setCommentsList] = useState<CommentItem[]>([]);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [postingComment, setPostingComment] = useState(false);

  const currentMedia = post.media[slideIndex] || post.media[0];
  const isOwnerOrMod =
    user &&
    (user.id === post.author.id || user.role === "ADMIN" || user.role === "MODERATOR");

  async function handleLike(onlyIfNotLiked = false) {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (onlyIfNotLiked && liked) {
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 700);
      return;
    }

    const res = await fetch(`/api/posts/${post.id}/like`, { method: "POST" });
    if (res.ok) {
      const data = (await res.json()) as { liked: boolean; likeCount: number };
      setLiked(data.liked);
      setLikeCount(data.likeCount);
      if (data.liked) {
        setShowHeartBurst(true);
        setTimeout(() => setShowHeartBurst(false), 700);
      }
    }
  }

  async function handleSave() {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const res = await fetch(`/api/posts/${post.id}/save`, { method: "POST" });
    if (res.ok) {
      const data = (await res.json()) as { saved: boolean };
      setSaved(data.saved);
    }
  }

  async function loadComments() {
    setCommentsOpen((prev) => !prev);
    if (commentsLoaded) return;
    const res = await fetch(`/api/posts/${post.id}/comments`);
    if (res.ok) {
      const data = (await res.json()) as { comments: CommentItem[] };
      setCommentsList(data.comments);
      setCommentsLoaded(true);
    }
  }

  async function handleCommentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!newComment.trim()) return;
    setPostingComment(true);
    try {
      const res = await fetch(`/api/posts/${post.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: newComment }),
      });
      if (res.ok) {
        const data = (await res.json()) as { comment: CommentItem };
        setCommentsList((prev) => [...prev, data.comment]);
        setCommentCount((c) => c + 1);
        setNewComment("");
      }
    } finally {
      setPostingComment(false);
    }
  }

  async function handleDelete() {
    const res = await fetch(`/api/posts/${post.id}`, { method: "DELETE" });
    if (res.ok) {
      onDeleted?.(post.id);
    }
    setMenuOpen(false);
  }

  async function handleReport() {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const reason = window.prompt(t.post.reportPrompt);
    if (!reason || reason.trim().length < 3) return;
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "post",
        targetPostId: post.id,
        reason,
      }),
    });
    if (res.ok) {
      window.alert(t.post.reportSent);
    }
    setMenuOpen(false);
  }

  function renderCaption(text: string) {
    const parts = text.split(/(#[a-zA-Z0-9_]+|@[a-zA-Z0-9_.]+)/g);
    return parts.map((part, i) => {
      if (part.startsWith("#")) {
        const tag = part.slice(1).toLowerCase();
        return (
          <Link
            key={i}
            href={`/explore?tag=${encodeURIComponent(tag)}`}
            className="font-medium text-orange-600 hover:underline dark:text-orange-400"
          >
            {part}
          </Link>
        );
      }
      if (part.startsWith("@")) {
        const uname = part.slice(1).toLowerCase();
        return (
          <Link
            key={i}
            href={`/u/${encodeURIComponent(uname)}`}
            className="font-medium text-rose-600 hover:underline dark:text-rose-400"
          >
            {part}
          </Link>
        );
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white/90 shadow-xs backdrop-blur-xs dark:border-zinc-800/80 dark:bg-zinc-950/90">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <Link href={`/u/${post.author.username}`} className="flex items-center gap-3">
          <div className="h-9 w-9 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            {post.author.avatarUrl ? (
              <img
                src={post.author.avatarUrl}
                alt={post.author.username}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="lumia-gradient flex h-full w-full items-center justify-center text-xs font-bold text-white">
                {post.author.username[0]?.toUpperCase()}
              </div>
            )}
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight">{post.author.username}</p>
            {post.location && (
              <p className="flex items-center gap-1 text-[11px] text-zinc-500">
                <MapPin className="h-3 w-3" />
                {post.location}
              </p>
            )}
          </div>
        </Link>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            aria-label="Post options"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-9 z-20 w-48 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
              {isOwnerOrMod && (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                  {t.post.delete}
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleReport()}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Flag className="h-4 w-4" />
                {t.post.report}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Carousel */}
      {currentMedia && (
        <div
          className="relative select-none bg-zinc-100 dark:bg-zinc-900"
          onDoubleClick={() => void handleLike(true)}
        >
          <img
            src={currentMedia.url}
            alt={currentMedia.altText || post.caption || post.author.username}
            className={`w-full object-cover ${
              currentMedia.aspectRatio === "4:5"
                ? "aspect-[4/5]"
                : currentMedia.aspectRatio === "16:9"
                  ? "aspect-video"
                  : "aspect-square"
            }`}
          />

          {showHeartBurst && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Heart className="animate-heart-pop h-20 w-20 fill-white text-white drop-shadow-lg" />
            </div>
          )}

          {post.media.length > 1 && (
            <>
              {slideIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setSlideIndex((i) => i - 1)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white hover:bg-black/70"
                  aria-label="Previous slide"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              {slideIndex < post.media.length - 1 && (
                <button
                  type="button"
                  onClick={() => setSlideIndex((i) => i + 1)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white hover:bg-black/70"
                  aria-label="Next slide"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
                {post.media.map((m, idx) => (
                  <span
                    key={m.id}
                    className={`h-1.5 w-1.5 rounded-full transition ${
                      idx === slideIndex ? "bg-white" : "bg-white/50"
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Actions & Caption */}
      <div className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => void handleLike(false)}
              className="flex items-center gap-1.5 text-sm font-medium transition hover:opacity-75"
              aria-label={t.post.like}
              data-testid={`like-btn-${post.id}`}
            >
              <Heart
                className={`h-6 w-6 ${
                  liked ? "fill-rose-500 text-rose-500" : "text-zinc-700 dark:text-zinc-200"
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => void loadComments()}
              className="flex items-center gap-1.5 text-sm font-medium transition hover:opacity-75"
              aria-label={t.post.comment}
            >
              <MessageCircle className="h-6 w-6 text-zinc-700 dark:text-zinc-200" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleSave()}
            className="transition hover:opacity-75"
            aria-label={t.post.save}
            data-testid={`save-btn-${post.id}`}
          >
            <Bookmark
              className={`h-6 w-6 ${
                saved ? "fill-zinc-900 text-zinc-900 dark:fill-white dark:text-white" : "text-zinc-700 dark:text-zinc-200"
              }`}
            />
          </button>
        </div>

        <p className="mb-1 text-sm font-semibold">
          {likeCount} {t.post.likes}
        </p>

        {post.caption && (
          <p className="text-sm leading-relaxed">
            <Link href={`/u/${post.author.username}`} className="mr-1.5 font-semibold">
              {post.author.username}
            </Link>
            {renderCaption(post.caption)}
          </p>
        )}

        <div className="mt-2 flex items-center justify-between text-xs text-zinc-500">
          <button type="button" onClick={() => void loadComments()} className="hover:underline">
            {commentCount} {t.post.comments}
          </button>
          <span>{formatRelativeTime(post.createdAt, locale)}</span>
        </div>

        {commentsOpen && (
          <div className="mt-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <div className="max-h-48 space-y-2 overflow-y-auto">
              {commentsList.length === 0 ? (
                <p className="text-xs text-zinc-400">{t.post.noComments}</p>
              ) : (
                commentsList.map((c) => (
                  <div key={c.id} className="text-xs">
                    <Link
                      href={`/u/${c.author.username}`}
                      className="mr-1.5 font-semibold hover:underline"
                    >
                      {c.author.username}
                    </Link>
                    <span className="text-zinc-700 dark:text-zinc-300">{c.body}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleCommentSubmit} className="mt-3 flex items-center gap-2">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder={t.post.addComment}
                className="flex-1 rounded-xl border border-zinc-200 bg-transparent px-3 py-1.5 text-xs outline-none focus:border-orange-500 dark:border-zinc-800"
              />
              <button
                type="submit"
                disabled={postingComment || !newComment.trim()}
                className="text-xs font-semibold text-orange-600 disabled:opacity-40 dark:text-orange-400"
              >
                {t.post.postComment}
              </button>
            </form>
          </div>
        )}
      </div>
    </article>
  );
}
