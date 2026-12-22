"use server";

import { ObjectId } from "mongodb";
import { z } from "zod";
import { auth } from "@/auth";
import { getDb } from "@/lib/mongodb";
import type { WatchHistoryItem } from "@/lib/store/useAppStore";
import { mediaKey } from "@/lib/utils";

const limitSchema = z.number().int().min(1).max(20).catch(5);

export async function getCollaborativeRecommendations(
  limit: number = 5
): Promise<{ id: number; type: "movie" | "tv" }[]> {
  try {
    const session = await auth();
    const rawUserId = session?.user?.id;
    if (!rawUserId || !ObjectId.isValid(rawUserId)) return [];

    const safeLimit = limitSchema.parse(limit);
    const currentUserId = new ObjectId(rawUserId);
    const db = await getDb();

    const currentUser = await db.collection("users").findOne({ _id: currentUserId });
    const history = (currentUser?.watchHistory || []) as WatchHistoryItem[];
    if (history.length === 0) return [];

    const userLikeKeys = new Set<string>();
    const userDislikeKeys = new Set<string>();
    const userSeenKeys = new Set<string>();
    const userLikeIds = new Set<number>();

    for (const item of history) {
      const key = mediaKey(item);
      if (item.userRating === 2 || item.userRating === 1) {
        userLikeKeys.add(key);
        userLikeIds.add(item.id);
        userSeenKeys.add(key);
      } else if (item.userRating === -1) {
        userDislikeKeys.add(key);
        userSeenKeys.add(key);
      } else if (item.userRating === 0 || item.userRating === -0.5) {
        userSeenKeys.add(key);
      }
    }

    if (userLikeKeys.size === 0) return [];

    // Fetch candidate neighbors who liked at least one overlapping title
    const neighbors = await db
      .collection("users")
      .find(
        {
          _id: { $ne: currentUserId },
          watchHistory: {
            $elemMatch: {
              id: { $in: Array.from(userLikeIds) },
              userRating: { $in: [1, 2] },
            },
          },
        },
        { projection: { watchHistory: 1 } }
      )
      .limit(100)
      .toArray();

    // Score neighbors by weighted taste similarity (overlapping likes minus conflicting dislikes)
    const candidateScores = new Map<string, { id: number; type: "movie" | "tv"; score: number }>();

    for (const neighbor of neighbors) {
      const nHistory = (neighbor.watchHistory || []) as WatchHistoryItem[];
      let similarity = 0;

      for (const item of nHistory) {
        const key = mediaKey(item);
        const isPos = item.userRating === 2 || item.userRating === 1;
        const isNeg = item.userRating === -1;

        if (isPos && userLikeKeys.has(key)) {
          similarity += item.userRating === 2 ? 2 : 1;
        } else if (isNeg && userDislikeKeys.has(key)) {
          similarity += 1;
        } else if ((isPos && userDislikeKeys.has(key)) || (isNeg && userLikeKeys.has(key))) {
          similarity -= 1.5;
        }
      }

      if (similarity <= 0) continue;

      for (const item of nHistory) {
        const key = mediaKey(item);
        if (userSeenKeys.has(key)) continue;
        if (item.userRating !== 1 && item.userRating !== 2) continue;

        const baseType: "movie" | "tv" =
          item.type === "tv" || item.type === "anime" ? "tv" : "movie";
        const weight = similarity * (item.userRating === 2 ? 1.5 : 1);
        const existing = candidateScores.get(key);
        if (existing) {
          existing.score += weight;
        } else {
          candidateScores.set(key, { id: item.id, type: baseType, score: weight });
        }
      }
    }

    return Array.from(candidateScores.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, safeLimit)
      .map(({ id, type }) => ({ id, type }));
  } catch (error) {
    console.error("Failed to get collaborative recommendations:", error);
    return [];
  }
}

export async function getActiveBenchmarks(): Promise<{ id: number; type: "movie" | "tv" }[]> {
  try {
    const db = await getDb();
    const collection = db.collection("benchmark_sets");

    const latest = await collection.findOne({}, { sort: { createdAt: -1 } });
    if (latest && Array.isArray(latest.items) && latest.items.length > 0) {
      return latest.items
        .filter(
          (item: unknown): item is { id: number; type: "movie" | "tv" | "anime" } =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as { id?: unknown }).id === "number" &&
            ((item as { type?: unknown }).type === "movie" ||
              (item as { type?: unknown }).type === "tv" ||
              (item as { type?: unknown }).type === "anime")
        )
        .map((item) => ({
          id: item.id,
          type: item.type === "movie" ? "movie" : "tv",
        }));
    }

    // Fallback static list if benchmark cron hasn't run yet (correct TMDB movie/tv types)
    return [
      { id: 27205, type: "movie" }, // Inception
      { id: 238, type: "movie" }, // The Godfather
      { id: 129, type: "movie" }, // Spirited Away
      { id: 603, type: "movie" }, // The Matrix
      { id: 496243, type: "movie" }, // Parasite
      { id: 155, type: "movie" }, // The Dark Knight
      { id: 324857, type: "movie" }, // Spider-Man: Into the Spider-Verse
      { id: 194, type: "movie" }, // Amélie
      { id: 62, type: "movie" }, // 2001: A Space Odyssey
      { id: 545611, type: "movie" }, // Everything Everywhere All at Once
      { id: 1396, type: "tv" }, // Breaking Bad
      { id: 1399, type: "tv" }, // Game of Thrones
      { id: 2316, type: "tv" }, // The Office
      { id: 246, type: "tv" }, // Avatar: The Last Airbender
      { id: 67070, type: "tv" }, // Fleabag
    ];
  } catch (error) {
    console.error("Failed to get active benchmarks:", error);
    return [];
  }
}
