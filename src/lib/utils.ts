import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { WatchHistoryItem } from "@/lib/store/useAppStore";

export type MediaType = "movie" | "tv" | "anime";

/**
 * Clean 5-state user intent rating scale (backward-compatible with legacy 0.5 clicks):
 * - 2    = Loved (strong positive)
 * - 1    = Liked (positive)
 * - 0    = Seen / Neutral (excluded from future recs, neutral taste signal)
 * - -0.5 = Not Tonight / Snooze (skip for now, never poisons taste profile)
 * - -1   = Disliked (negative taste signal)
 */
export type MediaRating = 2 | 1 | 0 | -0.5 | -1;

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getBaseMediaType(type?: string): "movie" | "tv" {
  return type === "tv" || type === "anime" ? "tv" : "movie";
}

/**
 * Composite key preventing TMDB movie vs TV numeric ID collisions.
 */
export function mediaKey(item: { id: number; type?: string }): string {
  return `${getBaseMediaType(item.type)}:${item.id}`;
}

export function sameMedia(
  a: { id: number; type?: string },
  b: { id: number; type?: string }
): boolean {
  if (a.id !== b.id) return false;
  if (!a.type || !b.type) return true;
  return getBaseMediaType(a.type) === getBaseMediaType(b.type);
}

/**
 * Unbiased Fisher-Yates shuffle returning a new array.
 */
export function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Truncates AI clever tags to a strict 5-word maximum.
 */
export function truncateCleverTag(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "";
  const words = cleaned.split(" ");
  return words.length > 5 ? words.slice(0, 5).join(" ") : cleaned;
}

/**
 * Builds a same-origin proxied TMDB image URL so posters/logos load even where
 * image.tmdb.org is blocked or throttled by ISPs.
 */
export function tmdbImageUrl(
  path: string | null | undefined,
  size: "w45" | "w185" | "w500" | "original" = "w500"
): string {
  if (!path) return "";
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `/api/image?size=${size}&path=${encodeURIComponent(normalizedPath)}`;
}

/**
 * Rewrites legacy direct image.tmdb.org URLs (e.g. stored in MongoDB) to /api/image.
 */
export function normalizeImageUrl(
  url: string | null | undefined,
  overrideSize?: "w45" | "w185" | "w500" | "original"
): string {
  if (!url) return "";
  const match = url.match(
    /^https?:\/\/image\.tmdb\.org\/t\/p\/(w45|w92|w154|w185|w342|w500|w780|original)(\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp))$/i
  );
  if (match) {
    const size = overrideSize ?? match[1];
    return `/api/image?size=${size}&path=${encodeURIComponent(match[2])}`;
  }
  return url;
}

/**
 * Detects a 2-letter ISO region code from browser locale, falling back to "IN".
 */
export function detectDefaultRegion(fallback: string = "IN"): string {
  if (typeof navigator === "undefined") return fallback;
  const candidates = [...(navigator.languages || []), navigator.language].filter(Boolean);
  for (const locale of candidates) {
    const match = locale.match(/[-_]([A-Za-z]{2})$/);
    if (match?.[1]) {
      return match[1].toUpperCase();
    }
  }
  return fallback;
}

export interface TasteProfile {
  likedGenres: number[];
  dislikedGenres: number[];
  likedTitles: string[];
  dislikedTitles: string[];
}

export function buildTasteProfile(watchHistory: WatchHistoryItem[]): TasteProfile {
  const genreCounts: Record<number, number> = {};
  const dislikedGenreCounts: Record<number, number> = {};
  const likedTitles: string[] = [];
  const dislikedTitles: string[] = [];

  watchHistory.forEach((item) => {
    const rating = item.userRating;
    if (rating === 2 || rating === 1) {
      if (item.title) likedTitles.push(item.title);
      const weight = rating === 2 ? 2 : 1;
      item.genreIds?.forEach((id) => {
        genreCounts[id] = (genreCounts[id] || 0) + weight;
      });
    } else if (rating === -1) {
      if (item.title) dislikedTitles.push(item.title);
      item.genreIds?.forEach((id) => {
        dislikedGenreCounts[id] = (dislikedGenreCounts[id] || 0) + 1;
      });
    }
    // 0 (Seen/Neutral), -0.5 (Not Tonight/Snooze), and legacy 0.5 (click) do not skew taste profile.
  });

  const likedGenres = Object.entries(genreCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id]) => Number(id));

  const dislikedGenres = Object.entries(dislikedGenreCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => Number(id));

  return {
    likedGenres,
    dislikedGenres,
    likedTitles,
    dislikedTitles,
  };
}
