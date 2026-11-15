import { describe, it, expect } from "vitest";
import { fallbackScoreAndRank } from "@/lib/ranking";
import type { MediaCardProps } from "@/components/media/MediaCard";

function makeCandidate(overrides: Partial<MediaCardProps>): MediaCardProps {
  return {
    id: 1,
    title: "Movie",
    imageUrl: "",
    rating: 7.5,
    type: "movie",
    genreIds: [],
    ...overrides,
  };
}

describe("fallbackScoreAndRank", () => {
  it("returns empty array for empty candidates", () => {
    expect(fallbackScoreAndRank([])).toEqual([]);
  });

  it("ranks liked-genre and mood matches above disliked-genre items", () => {
    const likedSciFi = makeCandidate({ id: 1, title: "Sci-Fi Hit", genreIds: [878, 9648], rating: 7.8 });
    const dislikedHorror = makeCandidate({ id: 2, title: "Horror Flick", genreIds: [27], rating: 8.5 });
    const neutral = makeCandidate({ id: 3, title: "Neutral Drama", genreIds: [18], rating: 7.5 });

    const ranked = fallbackScoreAndRank(
      [dislikedHorror, neutral, likedSciFi],
      ["Mind-bending"],
      [878],
      [27]
    );

    expect(ranked[0].id).toBe(1);
    expect(ranked[ranked.length - 1].id).toBe(2);
    expect((ranked[0].matchScore ?? 0)).toBeGreaterThan(ranked[2].matchScore ?? 0);
  });

  it("boosts liked-item and collaborative picks with concise <=5-word reason tags", () => {
    const collab = makeCandidate({
      id: 10,
      title: "Interstellar-like",
      genreIds: [878],
      isBasedOnLikes: true,
      basedOnLikeTitle: "The Dark Knight Rises Extended Edition",
      rating: 7.6,
    });

    const [top] = fallbackScoreAndRank([collab], [], [], []);
    expect(top.reason).toBe("Because you liked The Dark");
    expect(top.reason!.split(/\s+/).length).toBeLessThanOrEqual(5);
  });

  it("prioritizes new seasons for liked TV shows with New Season tag", () => {
    const newSeason = makeCandidate({
      id: 20,
      type: "tv",
      title: "Returning Show",
      isNewSeason: true,
      rating: 8.0,
    });

    const [top] = fallbackScoreAndRank([newSeason], [], [], []);
    expect(top.reason).toBe("New Season");
    expect((top.matchScore ?? 0)).toBeGreaterThanOrEqual(7);
  });
});
