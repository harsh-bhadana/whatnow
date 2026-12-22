"use server";

import { ObjectId, Document } from "mongodb";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { getDb } from "@/lib/mongodb";
import type { MediaCardProps } from "@/components/media/MediaCard";
import type { WatchHistoryItem } from "@/lib/store/useAppStore";
import { getBaseMediaType, type MediaRating } from "@/lib/utils";

export type UserData = {
  watchHistory: WatchHistoryItem[];
  watchlist: MediaCardProps[];
  settings?: {
    includeAdult?: boolean;
  };
};

const mediaTypeSchema = z.enum(["movie", "tv", "anime"]);
const ratingSchema = z.union([
  z.literal(2),
  z.literal(1),
  z.literal(0),
  z.literal(-0.5),
  z.literal(-1),
]);

const mediaSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1).max(300),
  imageUrl: z.string().max(1000).default(""),
  rating: z.number().finite().min(0).max(10).default(0),
  type: mediaTypeSchema,
  runtime: z.number().finite().positive().max(1000).optional(),
  genreIds: z.array(z.number().int()).max(20).optional(),
  overview: z.string().max(4000).optional(),
  reason: z.string().max(200).optional(),
  matchScore: z.number().finite().min(0).max(10).optional(),
  shape: z.string().max(40).optional(),
  isNewRelease: z.boolean().optional(),
  isNewSeason: z.boolean().optional(),
  streamingProvider: z.string().max(120).optional(),
});

async function getAuthenticatedUserId(): Promise<ObjectId | null> {
  const session = await auth();
  const rawId = session?.user?.id;
  if (!rawId || !ObjectId.isValid(rawId)) return null;
  return new ObjectId(rawId);
}

function getPullCondition(mediaId: number, mediaType?: "movie" | "tv" | "anime"): Document {
  if (!mediaType) return { id: mediaId };
  const baseType = getBaseMediaType(mediaType);
  if (baseType === "tv") {
    return {
      id: mediaId,
      $or: [{ type: { $in: ["tv", "anime"] } }, { type: { $exists: false } }],
    };
  }
  return {
    id: mediaId,
    $or: [{ type: "movie" }, { type: { $exists: false } }],
  };
}

export async function getUserData(): Promise<UserData | null> {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return null;

    const db = await getDb();
    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) return null;

    return {
      watchHistory: (user.watchHistory || []) as WatchHistoryItem[],
      watchlist: (user.watchlist || []) as MediaCardProps[],
      settings: user.settings || { includeAdult: false },
    };
  } catch (e) {
    console.error("Failed to fetch user data:", e);
    return null;
  }
}

export async function rateMedia(media: MediaCardProps, rating: MediaRating): Promise<boolean> {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    const parsedMedia = mediaSchema.safeParse(media);
    const parsedRating = ratingSchema.safeParse(rating);
    if (!parsedMedia.success || !parsedRating.success) {
      return false;
    }

    const db = await getDb();
    const baseType = getBaseMediaType(parsedMedia.data.type);
    const historyItem: WatchHistoryItem = {
      ...parsedMedia.data,
      watchedAt: Date.now(),
      userRating: parsedRating.data,
    };

    // Single atomic aggregation-pipeline update: remove existing matching item and prepend updated one
    const matchingTypes = baseType === "tv" ? ["tv", "anime"] : ["movie"];
    const result = await db.collection("users").updateOne(
      { _id: userId },
      [
        {
          $set: {
            watchHistory: {
              $concatArrays: [
                [historyItem],
                {
                  $filter: {
                    input: { $ifNull: ["$watchHistory", []] },
                    as: "item",
                    cond: {
                      $not: {
                        $and: [
                          { $eq: ["$$item.id", historyItem.id] },
                          {
                            $or: [
                              { $in: ["$$item.type", matchingTypes] },
                              { $eq: [{ $type: "$$item.type" }, "missing"] },
                            ],
                          },
                        ],
                      },
                    },
                  },
                },
              ],
            },
          },
        },
      ]
    );

    revalidatePath("/history");
    return result.matchedCount > 0;
  } catch (e) {
    console.error("Failed to rate media:", e);
    return false;
  }
}

export async function removeWatchedMedia(
  mediaId: number,
  mediaType?: "movie" | "tv" | "anime"
): Promise<boolean> {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    const parsedId = z.number().int().positive().safeParse(mediaId);
    const parsedType = mediaType ? mediaTypeSchema.safeParse(mediaType) : null;
    if (!parsedId.success || (parsedType && !parsedType.success)) return false;

    const db = await getDb();
    const result = await db.collection("users").updateOne(
      { _id: userId },
      { $pull: { watchHistory: getPullCondition(parsedId.data, parsedType?.data) } as Document }
    );

    revalidatePath("/history");
    return result.modifiedCount > 0;
  } catch (error) {
    console.error("Failed to remove from watch history:", error);
    return false;
  }
}

export async function addToWatchlist(media: MediaCardProps): Promise<boolean> {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    const parsedMedia = mediaSchema.safeParse(media);
    if (!parsedMedia.success) return false;

    const db = await getDb();
    const baseType = getBaseMediaType(parsedMedia.data.type);
    const matchingTypes = baseType === "tv" ? ["tv", "anime"] : ["movie"];

    // Idempotent atomic update: prepend only if not already in watchlist
    const result = await db.collection("users").updateOne(
      { _id: userId },
      [
        {
          $set: {
            watchlist: {
              $concatArrays: [
                [parsedMedia.data],
                {
                  $filter: {
                    input: { $ifNull: ["$watchlist", []] },
                    as: "item",
                    cond: {
                      $not: {
                        $and: [
                          { $eq: ["$$item.id", parsedMedia.data.id] },
                          {
                            $or: [
                              { $in: ["$$item.type", matchingTypes] },
                              { $eq: [{ $type: "$$item.type" }, "missing"] },
                            ],
                          },
                        ],
                      },
                    },
                  },
                },
              ],
            },
          },
        },
      ]
    );

    revalidatePath("/watchlist");
    return result.matchedCount > 0;
  } catch (error) {
    console.error("Failed to add to watchlist:", error);
    return false;
  }
}

export async function removeFromWatchlist(
  mediaId: number,
  mediaType?: "movie" | "tv" | "anime"
): Promise<boolean> {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    const parsedId = z.number().int().positive().safeParse(mediaId);
    const parsedType = mediaType ? mediaTypeSchema.safeParse(mediaType) : null;
    if (!parsedId.success || (parsedType && !parsedType.success)) return false;

    const db = await getDb();
    const result = await db.collection("users").updateOne(
      { _id: userId },
      { $pull: { watchlist: getPullCondition(parsedId.data, parsedType?.data) } as Document }
    );

    revalidatePath("/watchlist");
    return result.modifiedCount > 0;
  } catch (error) {
    console.error("Failed to remove from watchlist:", error);
    return false;
  }
}
