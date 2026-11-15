import { describe, it, expect } from "vitest";
import {
  buildTasteProfile,
  getBaseMediaType,
  mediaKey,
  sameMedia,
  shuffle,
  truncateCleverTag,
} from "@/lib/utils";
import type { WatchHistoryItem } from "@/lib/store/useAppStore";

function makeItem(overrides: Partial<WatchHistoryItem>): WatchHistoryItem {
  return {
    id: 1,
    title: "Test Title",
    imageUrl: "",
    rating: 8.0,
    type: "movie",
    watchedAt: 1700000000000,
    ...overrides,
  };
}

describe("mediaKey & sameMedia", () => {
  it("distinguishes movie and TV items with the same numeric TMDB ID", () => {
    const movie = { id: 100, type: "movie" };
    const tv = { id: 100, type: "tv" };
    expect(mediaKey(movie)).toBe("movie:100");
    expect(mediaKey(tv)).toBe("tv:100");
    expect(sameMedia(movie, tv)).toBe(false);
  });

  it("maps anime onto the tv base namespace", () => {
    expect(getBaseMediaType("anime")).toBe("tv");
    expect(sameMedia({ id: 246, type: "anime" }, { id: 246, type: "tv" })).toBe(true);
    expect(mediaKey({ id: 246, type: "anime" })).toBe("tv:246");
  });

  it("matches legacy entries missing type by numeric ID", () => {
    expect(sameMedia({ id: 42 }, { id: 42, type: "movie" })).toBe(true);
    expect(sameMedia({ id: 42, type: "tv" }, { id: 42 })).toBe(true);
  });
});

describe("truncateCleverTag", () => {
  it("keeps tags with 5 or fewer words unchanged", () => {
    expect(truncateCleverTag("Mind-bending Sci-Fi Thriller")).toBe("Mind-bending Sci-Fi Thriller");
    expect(truncateCleverTag("One   two\tthree")).toBe("One two three");
  });

  it("truncates tags longer than 5 words without trailing ellipsis", () => {
    expect(truncateCleverTag("A very long clever tag that exceeds five words")).toBe(
      "A very long clever tag"
    );
  });

  it("returns empty string for blank input", () => {
    expect(truncateCleverTag("   ")).toBe("");
  });
});

describe("shuffle", () => {
  it("returns a new array with identical elements", () => {
    const input = [1, 2, 3, 4, 5, 6];
    const result = shuffle(input);
    expect(result).not.toBe(input);
    expect(result.sort((a, b) => a - b)).toEqual(input);
  });
});

describe("buildTasteProfile", () => {
  it("weights Loved (2) higher than Liked (1) and ignores Seen (0), Snooze (-0.5), and legacy clicks (0.5)", () => {
    const history: WatchHistoryItem[] = [
      makeItem({ id: 1, title: "Loved Sci-Fi", userRating: 2, genreIds: [878] }),
      makeItem({ id: 2, title: "Liked Drama", userRating: 1, genreIds: [18] }),
      makeItem({ id: 3, title: "Disliked Horror", userRating: -1, genreIds: [27] }),
      makeItem({ id: 4, title: "Just Seen", userRating: 0, genreIds: [35] }),
      makeItem({ id: 5, title: "Not Tonight", userRating: -0.5, genreIds: [28] }),
      makeItem({ id: 6, title: "Legacy Click", userRating: 0.5, genreIds: [10749] }),
    ];

    const profile = buildTasteProfile(history);
    expect(profile.likedTitles).toEqual(["Loved Sci-Fi", "Liked Drama"]);
    expect(profile.dislikedTitles).toEqual(["Disliked Horror"]);
    expect(profile.likedGenres[0]).toBe(878);
    expect(profile.likedGenres).toContain(18);
    expect(profile.likedGenres).not.toContain(35);
    expect(profile.likedGenres).not.toContain(28);
    expect(profile.likedGenres).not.toContain(10749);
    expect(profile.dislikedGenres).toEqual([27]);
  });
});
