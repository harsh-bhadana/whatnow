import type { MediaCardProps } from "@/components/media/MediaCard";
import { MOOD_PRIMARY_GENRES, MOOD_TO_TMDB_GENRE } from "@/lib/constants";
import { truncateCleverTag } from "@/lib/utils";

/**
 * Deterministic taste-based fallback ranker used whenever Gemini is unavailable
 * (missing API key, quota/429, timeout, network error, empty output, or invalid JSON).
 *
 * Scores candidates on a 1–10 scale using:
 * - TMDB vote_average baseline
 * - Liked / disliked genre overlap from TasteProfile
 * - Current mood genre alignment
 * - Liked-item & collaborative filtering boost (isBasedOnLikes)
 * - New-season / new-release recency boost
 */
export function fallbackScoreAndRank(
  candidates: MediaCardProps[],
  moods: string[] = [],
  likedGenres: number[] = [],
  dislikedGenres: number[] = []
): MediaCardProps[] {
  if (candidates.length === 0) return [];

  const likedGenreSet = new Set(likedGenres);
  const dislikedGenreSet = new Set(dislikedGenres);
  const primaryMoodGenres = new Set<number>();
  const allMoodGenres = new Set<number>();

  moods.forEach((mood) => {
    MOOD_PRIMARY_GENRES[mood]?.forEach((id) => primaryMoodGenres.add(id));
    MOOD_TO_TMDB_GENRE[mood]?.forEach((id) => allMoodGenres.add(id));
  });

  const scored = candidates.map((candidate) => {
    const genreIds = candidate.genreIds ?? [];

    // Start from normalized TMDB rating (approx 5.0–7.5 baseline)
    const rawRating = typeof candidate.rating === "number" && Number.isFinite(candidate.rating)
      ? candidate.rating
      : 6;
    let score = Math.min(Math.max(rawRating * 0.72, 2), 7.2);

    // Taste profile genre weighting
    const likedHits = genreIds.filter((id) => likedGenreSet.has(id)).length;
    const dislikedHits = genreIds.filter((id) => dislikedGenreSet.has(id)).length;
    score += Math.min(likedHits * 0.9, 2.2);
    score -= Math.min(dislikedHits * 1.3, 3.0);

    // Mood genre alignment
    if (allMoodGenres.size > 0) {
      const primaryHits = genreIds.filter((id) => primaryMoodGenres.has(id)).length;
      const looseHits = genreIds.filter((id) => allMoodGenres.has(id)).length;
      if (primaryHits > 0) {
        score += 1.0;
      } else if (looseHits > 0) {
        score += 0.45;
      } else {
        score -= 0.7;
      }
    }

    // Collaborative / liked-item & freshness boosts
    if (candidate.isBasedOnLikes) score += 1.1;
    if (candidate.isNewSeason) score += 1.2;
    else if (candidate.isNewRelease) score += 0.4;

    const finalScore = Math.max(1, Math.min(10, Math.round(score)));

    // Concise ≤5-word fallback badge (never leaves paragraph overviews on cards)
    let tag = "";
    if (candidate.isNewSeason) {
      tag = "New Season";
    } else if (candidate.isBasedOnLikes && candidate.basedOnLikeTitle) {
      tag = truncateCleverTag(`Because you liked ${candidate.basedOnLikeTitle}`);
    } else if (finalScore >= 9) {
      tag = "Top Pick for You";
    } else if (likedHits > 0 && moods.length === 1) {
      tag = truncateCleverTag(`${moods[0]} Match`);
    }

    return {
      ...candidate,
      matchScore: finalScore,
      reason: tag,
    };
  });

  return scored.sort((a, b) => {
    const diff = (b.matchScore ?? 0) - (a.matchScore ?? 0);
    if (diff !== 0) return diff;
    return (b.rating ?? 0) - (a.rating ?? 0);
  });
}
