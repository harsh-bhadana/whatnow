# System Architecture

## Overview
WhatNow is a multi-user, personalized content recommendation platform built with Next.js 16 (App Router) and React 19.

## High-Level Architecture

### Frontend (Client)
- **Framework:** Next.js 16 (React 19) with `next-view-transitions`.
- **State Management:** Zustand holds ephemeral UI state plus persisted session filters, `activePalette`, and `watchRegion`. History and Watchlist pages render initial data from Server Components with React 19 `useOptimistic` updates.
- **Styling & UI:** Tailwind CSS v4 with Material 3 CSS variables (3 palettes × light/dark) and Framer Motion (`MotionConfig reducedMotion="user"`).

### Backend (Server)
- **Routing / Auth Boundary:** `src/proxy.ts` (Next.js 16 Proxy convention) redirects unauthenticated page visitors to `/auth/signin` while excluding static/PWA assets. Every Server Component, Server Action, and protected API route also verifies `auth()` independently.
- **Authentication:** Auth.js / NextAuth.js v5 with Google OAuth, JWT sessions, and `@auth/mongodb-adapter`.
- **AI & Discovery Pipeline:** Two-phase hybrid pipeline:
  1. **Deterministic + Collaborative Fetch:** Queries TMDB (`with_genres`, `with_keywords`, liked-item recommendations) concurrently with weighted MongoDB collaborative filtering (`getCollaborativeRecommendations`), deduplicating via composite `baseType:id` keys.
  2. **AI Enrichment:** Scores and ranks candidates with Gemini (`env.GEMINI_MODEL`, default `gemini-3.6-flash`) using structured JSON output validated by Zod, producing ≤5-word `cleverTag` badges.
- **Validation:** `@t3-oss/env-nextjs` (`src/env.ts`) and Zod across all Server Actions and cron routes.

### Database Layer
- **Database:** MongoDB via the native `mongodb` driver (`src/lib/mongodb.ts` lazy `getDb()` helper).
- **Collections:** NextAuth collections (`users`, `accounts`, `sessions`) plus `benchmark_sets` (versioned sets written by `/api/cron/rotate-benchmarks`, keeping the 3 most recent). Each user document stores `watchHistory`, `watchlist`, and `settings`.
- **Rating Semantics:** `2` (Loved), `1` (Liked), `0` (Seen/Neutral), `-0.5` (Not Tonight/Snooze), `-1` (Disliked). Card clicks are no longer persisted as ratings.

## Folder Structure
- `src/app/`: App Router pages, layouts, Server Actions (`actions/`), and Route Handlers (`api/`).
- `src/components/`: Reusable UI components (`common/`, `filters/`, `layout/`, `media/`, `modals/`, `providers/`, `search/`, `theme/`).
- `src/lib/`: Utilities, constants, MongoDB client, Zustand store, TMDB/AI clients, and unit tests (`__tests__/`).
- `src/proxy.ts`: Next.js 16 request proxy for optimistic route redirects.
- `public/`: Static assets (`icon.svg`, `sw.js`).
- `docs/`: Project documentation.
