# 🍿 WhatNow - AI Content Recommendation Engine

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![Gemini 3.6 Flash](https://img.shields.io/badge/Gemini_3.6_Flash-AI-blue?style=for-the-badge&logo=google)](https://ai.google.dev/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Database-success?style=for-the-badge&logo=mongodb)](https://www.mongodb.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Framer Motion](https://img.shields.io/badge/Framer_Motion-black?style=for-the-badge&logo=framer)](https://www.framer.com/motion/)

WhatNow is a fast, personalized movie, TV, and anime recommendation app. Built on Next.js 16 and React 19, it removes decision fatigue from "What should I watch?" by combining deterministic TMDB discovery, weighted MongoDB collaborative filtering, and structured Gemini AI scoring.

## ✨ Key Features

- **🧠 Hybrid AI + Collaborative Filtering:** Matches your taste with other users via weighted overlap scoring (rewards shared loves/likes and penalizes conflicts), then scores and ranks TMDB candidates using Gemini (configurable via `GEMINI_MODEL`, default `gemini-3.6-flash`).
- **🎯 Clean 5-State Rating Signals:** Distinguish **Loved**, **Liked**, **Seen**, **Not Tonight (Snooze)**, and **Disliked**—and browsing a title's details never pollutes your taste profile.
- **⚡ Tinder-Style Swipe Tuner:** Swipe or tap curated benchmark titles to calibrate recommendations quickly, with weekly automated benchmark curation verified against TMDB.
- **🏷️ Concise AI `cleverTag` Badges:** Every pick gets a punchy ≤5-word AI tag (e.g., *"Mind-bending Sci-Fi"*) and a match score.
- **🌍 Region-Aware Streaming Availability:** Auto-detects your watch region from browser locale (with `IN` fallback) and persists your choice across sessions.
- **🔄 Dynamic Candidate Swapping:** Dismissing or snoozing a card swaps in a reserve candidate instantly without reloading the page.

## 🛠️ Tech Stack

- **Framework:** Next.js 16 (App Router, `proxy.ts`, Server Actions, Server Components) & React 19
- **AI Engine:** Google Gemini SDK (`@google/genai`, configurable `GEMINI_MODEL` defaulting to `gemini-3.6-flash`)
- **Database:** MongoDB (native `mongodb` driver + `@auth/mongodb-adapter`)
- **Authentication:** Auth.js / NextAuth.js v5 (Google OAuth, JWT sessions)
- **Validation:** Zod & `@t3-oss/env-nextjs`
- **Styling & Motion:** Tailwind CSS v4, Framer Motion, Material 3 custom palettes
- **State Management:** Zustand (persisted session filters, palette, and region)
- **Testing:** Vitest

## 🚀 Getting Started

1. **Install dependencies:**
   ```bash
   npm ci
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your credentials (see [docs/SETUP.md](docs/SETUP.md)).

3. **Run the development server:**
   ```bash
   npm run dev
   ```

4. **Run checks:**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

## 📄 Documentation

- [Architecture Details](docs/ARCHITECTURE.md)
- [Setup & Environment Variables](docs/SETUP.md)
