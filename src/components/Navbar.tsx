"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Camera,
  Compass,
  Globe,
  Home,
  LogIn,
  LogOut,
  Moon,
  PlusSquare,
  Search,
  ShieldAlert,
  Sun,
  User,
} from "lucide-react";
import { useApp } from "./Providers";

interface NavbarProps {
  onOpenCreate: () => void;
}

export function Navbar({ onOpenCreate }: NavbarProps) {
  const pathname = usePathname();
  const { user, theme, toggleTheme, locale, setLocale, t, logout, setAuthModalOpen } =
    useApp();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    let active = true;
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { unreadCount?: number } | null) => {
        if (active && data?.unreadCount !== undefined) {
          setUnreadCount(data.unreadCount);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user, pathname]);

  const navItems = [
    { href: "/", label: t.nav.feed, icon: Home, show: true },
    { href: "/explore", label: t.nav.explore, icon: Compass, show: true },
    { href: "/search", label: t.nav.search, icon: Search, show: true },
    { href: "/notifications", label: t.nav.activity, icon: Bell, show: !!user, badge: unreadCount },
    {
      href: user ? `/u/${user.username}` : "/explore",
      label: t.nav.profile,
      icon: User,
      show: !!user,
    },
    {
      href: "/moderation",
      label: t.nav.moderation,
      icon: ShieldAlert,
      show: !!user && (user.role === "ADMIN" || user.role === "MODERATOR"),
    },
  ];

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between border-r border-zinc-200/80 bg-white/80 p-5 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/80 md:flex">
        <div>
          <Link href="/" className="mb-8 flex items-center gap-3 px-2">
            <div className="lumia-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight">{t.appName}</span>
              <span className="block text-[10px] uppercase tracking-widest text-zinc-400">
                {t.tagline}
              </span>
            </div>
          </Link>

          <nav className="space-y-1">
            {navItems
              .filter((i) => i.show)
              .map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href + item.label}
                    href={item.href}
                    className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-5 w-5" />
                      {item.label}
                    </span>
                    {item.badge && item.badge > 0 ? (
                      <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}

            <button
              type="button"
              onClick={() => (user ? onOpenCreate() : setAuthModalOpen(true))}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              <PlusSquare className="h-5 w-5 text-orange-500" />
              {t.nav.create}
            </button>
          </nav>
        </div>

        <div className="space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="theme-toggle"
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900"
              aria-label={theme === "dark" ? t.nav.themeLight : t.nav.themeDark}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>{theme === "dark" ? "Light" : "Dark"}</span>
            </button>

            <button
              type="button"
              onClick={() => setLocale(locale === "es" ? "en" : "es")}
              data-testid="locale-toggle"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold uppercase hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900"
              aria-label={t.nav.language}
            >
              <Globe className="h-4 w-4" />
              {locale}
            </button>
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => void logout()}
              className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-rose-600 dark:hover:bg-zinc-900"
            >
              <LogOut className="h-4 w-4" />
              {t.nav.logout} (@{user.username})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              data-testid="open-login-btn"
              className="lumia-gradient flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-white shadow-xs"
            >
              <LogIn className="h-4 w-4" />
              {t.nav.login}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-200/80 bg-white/85 px-4 py-3 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/85 md:hidden">
        <Link href="/" className="flex items-center gap-2">
          <div className="lumia-gradient flex h-8 w-8 items-center justify-center rounded-xl text-white">
            <Camera className="h-4 w-4" />
          </div>
          <span className="text-lg font-bold tracking-tight">{t.appName}</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-lg border border-zinc-200 p-2 dark:border-zinc-800"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setLocale(locale === "es" ? "en" : "es")}
            className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs font-bold uppercase dark:border-zinc-800"
          >
            {locale}
          </button>
          {user ? (
            <Link
              href="/notifications"
              className="relative rounded-lg border border-zinc-200 p-2 dark:border-zinc-800"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-rose-500" />
              )}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="lumia-gradient rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
            >
              {t.nav.login}
            </button>
          )}
        </div>
      </header>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-zinc-200/90 bg-white/95 py-2 backdrop-blur-md dark:border-zinc-800/90 dark:bg-zinc-950/95 md:hidden">
        <Link href="/" className="p-2 text-zinc-700 dark:text-zinc-200" aria-label={t.nav.feed}>
          <Home className="h-6 w-6" />
        </Link>
        <Link
          href="/explore"
          className="p-2 text-zinc-700 dark:text-zinc-200"
          aria-label={t.nav.explore}
        >
          <Compass className="h-6 w-6" />
        </Link>
        <button
          type="button"
          onClick={() => (user ? onOpenCreate() : setAuthModalOpen(true))}
          className="p-2 text-orange-500"
          aria-label={t.nav.create}
        >
          <PlusSquare className="h-6 w-6" />
        </button>
        <Link
          href="/search"
          className="p-2 text-zinc-700 dark:text-zinc-200"
          aria-label={t.nav.search}
        >
          <Search className="h-6 w-6" />
        </Link>
        <Link
          href={user ? `/u/${user.username}` : "/explore"}
          className="p-2 text-zinc-700 dark:text-zinc-200"
          aria-label={t.nav.profile}
        >
          <User className="h-6 w-6" />
        </Link>
      </nav>
    </>
  );
}
