# Lumia — Visual Social Network (Instagram Clone)

Lumia is a privacy-first, 100% free-tier visual social network built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Drizzle ORM**, and **Neon Serverless PostgreSQL**, ready for deployment on **Vercel**.

## Key Features
- **Visual Feed & Discovery:** Reverse-chronological following feed with cursor-based pagination `(created_at DESC, id DESC)`, Explore grid, live `@username` & `#hashtag` search, and 24-hour ephemeral Stories.
- **Carousels & Client Filters:** Multi-image carousels (up to 10 photos), aspect ratios (`1:1`, `4:5`, `16:9`), and lightweight CSS preview filters.
- **Social Graph & Privacy:** Public/private accounts with follow request approval, bidirectional user blocking, idempotent likes & bookmarks, comments, and notifications.
- **Moderation & RBAC:** `USER`, `MODERATOR`, and `ADMIN` roles with a dedicated `/moderation` panel to hide reported content or suspend accounts.
- **Responsive UI, Light/Dark & i18n:** Mobile-first navigation, photography-inspired ambient background, system-aware Light/Dark mode, and full Spanish/English (`ES`/`EN`) support.
- **OWASP Top 10 Hardening:**
  - Server-side magic-bytes validation (JPEG, PNG, WebP only; SVG/HTML rejected) + EXIF/GPS stripping via `sharp`.
  - Parameterized queries via Drizzle ORM, Zod validation, `https://`-only link enforcement, and text sanitization.
  - Hardened HTTP security headers (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `HSTS`).
  - `bcryptjs` password hashing, `HttpOnly`/`SameSite=Lax` JWT session cookies, origin verification, and rate limiting.

## Local Setup

```bash
cp .env.example .env.local
npm install
npx drizzle-kit push
npm run db:seed
npm run dev
```

Demo account seeded: `elena_lens` / `LumiaDemo2026!` (Admin: `lumia_admin` / `LumiaDemo2026!`).

## Testing & Verification

```bash
npm run typecheck
npm run lint
npm run test:security
npm run test:integration
npm run test:e2e
```
