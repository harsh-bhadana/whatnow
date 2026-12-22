"use server";

import { z } from "zod";
import { auth } from "@/auth";
import { env } from "@/env";
import { MediaCardProps } from "@/components/media/MediaCard";
import { MOOD_TO_TMDB_GENRE, MOOD_PRIMARY_GENRES, MOOD_TO_TMDB_KEYWORDS } from "@/lib/constants";

const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_BASE_URL = "https://image.tmdb.org/t/p/w500";
const FETCH_TIMEOUT_MS = 8000;

export interface TmdbGenre {
  id: number;
  name: string;
}

export interface TmdbCastMember {
  id: number;
  name: string;
  character?: string;
  profile_path?: string | null;
}

export interface TmdbVideo {
  id?: string;
  key: string;
  site: string;
  type: string;
  name?: string;
}

export interface TmdbProviderItem {
  provider_id: number;
  provider_name: string;
  logo_path: string;
  display_priority: number;
}

export interface TmdbCountryProviders {
  link: string;
  flatrate?: TmdbProviderItem[];
  rent?: TmdbProviderItem[];
  buy?: TmdbProviderItem[];
}

export interface TmdbMediaDetails {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  vote_average?: number;
  runtime?: number;
  episode_run_time?: number[];
  release_date?: string;
  first_air_date?: string;
  genres?: TmdbGenre[];
  credits?: { cast?: TmdbCastMember[] };
  videos?: { results?: TmdbVideo[] };
  "watch/providers"?: { results?: Record<string, TmdbCountryProviders> };
}

interface TmdbListItem {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  vote_average?: number;
  genre_ids?: number[];
  media_type?: string;
  original_language?: string;
  release_date?: string;
  first_air_date?: string;
  isBasedOnLikes?: boolean;
  basedOnLikeTitle?: string;
}

const mediaTypeSchema = z.enum(["all", "movie", "tv", "anime"]);
const singleMediaTypeSchema = z.enum(["movie", "tv", "anime"]);
const regionSchema = z
  .string()
  .regex(/^[A-Z]{2}$/)
  .default("IN");

function getApiKey(): string | null {
  const key = env.TMDB_API_KEY;
  if (!key || key === "your_key_here") return null;
  return key;
}

function getDeterministicShape(id: number): "asymmetric" | "pill" | "default" {
  const shapeMod = Math.abs(id) % 3;
  return shapeMod === 0 ? "asymmetric" : shapeMod === 1 ? "pill" : "default";
}

function parseIsNewRelease(item: { release_date?: string; first_air_date?: string }): boolean {
  const dateStr = item.release_date || item.first_air_date;
  if (!dateStr) return false;
  const releaseDate = new Date(dateStr).getTime();
  if (Number.isNaN(releaseDate)) return false;
  const diffDays = (Date.now() - releaseDate) / (1000 * 60 * 60 * 24);
  return diffDays >= -14 && diffDays <= 45;
}

function resolveMediaType(
  rawType: "movie" | "tv" | "anime",
  genreIds: number[],
  originalLanguage?: string
): "movie" | "tv" | "anime" {
  if (rawType === "anime") return "anime";
  if (rawType === "tv" && genreIds.includes(16) && originalLanguage === "ja") {
    return "anime";
  }
  return rawType;
}

function getItemKey(type: "movie" | "tv" | "anime", id: number): string {
  const baseType = type === "anime" ? "tv" : type;
  return `${baseType}:${id}`;
}

async function fetchJson<T>(url: string, revalidateSeconds: number = 3600): Promise<T | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      next: { revalidate: revalidateSeconds },
    });
    if (!res.ok) {
      console.error(`TMDB HTTP ${res.status} for ${url.replace(/api_key=[^&]+/, "api_key=***")}`);
      return null;
    }
    return (await res.json()) as T;
  } catch (error) {
    console.error("TMDB fetch error:", error);
    return null;
  }
}

async function fetchWatchProviderName(
  apiKey: string,
  id: number,
  type: "movie" | "tv",
  region: string
): Promise<string | undefined> {
  const data = await fetchJson<{ results?: Record<string, TmdbCountryProviders> }>(
    `${BASE_URL}/${type}/${id}/watch/providers?api_key=${apiKey}`,
    21600
  );
  const regionData = data?.results?.[region];
  return regionData?.flatrate?.[0]?.provider_name;
}

export async function fetchRecommendations(
  timeLimit: number,
  moods: string[],
  watchedHistoryKeys: Array<number | string> = [],
  mediaType: "all" | "movie" | "tv" | "anime" = "all",
  likedMediaIds: { id: number; type: "movie" | "tv" | "anime"; title?: string }[] = [],
  includeAdult: boolean = false,
  page: number = 1,
  region: string = "IN"
): Promise<MediaCardProps[]> {
  const session = await auth();
  if (!session?.user?.id) return [];

  const apiKey = getApiKey();
  if (!apiKey) return [];

  const safeTimeLimit = z.number().int().min(15).max(300).catch(120).parse(timeLimit);
  const safeMoods = z.array(z.string().max(40)).max(10).catch([]).parse(moods);
  const safeMediaType = mediaTypeSchema.catch("all").parse(mediaType);
  const safePage = z.number().int().min(1).max(20).catch(1).parse(page);
  const safeRegion = regionSchema.catch("IN").parse(region);

  const watchedIdsSet = new Set<string>();
  const legacyWatchedIds = new Set<number>();
  watchedHistoryKeys.forEach((entry) => {
    if (typeof entry === "string") {
      watchedIdsSet.add(entry);
    } else if (typeof entry === "number") {
      legacyWatchedIds.add(entry);
    }
  });

  try {
    const allPromises: Promise<TmdbListItem[]>[] = [];

    const handleDiscoverFetch = async (
      url: string,
      type: "movie" | "tv" | "anime"
    ): Promise<TmdbListItem[]> => {
      const data = await fetchJson<{ results?: TmdbListItem[]; success?: boolean }>(url, 1800);
      if (!data || data.success === false || !Array.isArray(data.results)) {
        return [];
      }
      return data.results.map((item) => ({ ...item, media_type: type }));
    };

    // LIKED MEDIA FETCHES (per-promise error isolation)
    if (likedMediaIds.length > 0) {
      const safeLikes = likedMediaIds.slice(0, 5);
      const fetchPromises = safeLikes.map(async (media) => {
        const fetchType: "movie" | "tv" = media.type === "anime" ? "tv" : media.type;
        const data = await fetchJson<{ results?: TmdbListItem[]; success?: boolean }>(
          `${BASE_URL}/${fetchType}/${media.id}/recommendations?api_key=${apiKey}&language=en-US&page=${safePage}`,
          3600
        );
        if (!data || data.success === false || !Array.isArray(data.results)) {
          return [];
        }
        return data.results.map((item) => {
          const itemType = resolveMediaType(fetchType, item.genre_ids || [], item.original_language);
          return {
            ...item,
            media_type: itemType,
            isBasedOnLikes: true,
            basedOnLikeTitle: media.title,
          };
        });
      });
      allPromises.push(...fetchPromises);
    }

    // DISCOVER FETCHES
    if (safeMoods.length > 0 || likedMediaIds.length === 0) {
      const primaryGenreIds = new Set<number>();
      const allGenreIds = new Set<number>();
      const keywordIds = new Set<number>();

      safeMoods.forEach((mood) => {
        MOOD_PRIMARY_GENRES[mood]?.forEach((id) => primaryGenreIds.add(id));
        MOOD_TO_TMDB_GENRE[mood]?.forEach((id) => allGenreIds.add(id));
        MOOD_TO_TMDB_KEYWORDS[mood]?.forEach((id) => keywordIds.add(id));
      });

      // Only use strict AND genre matching when combining <= 2 primary genres
      const strictGenreParam =
        primaryGenreIds.size > 0 && primaryGenreIds.size <= 2
          ? Array.from(primaryGenreIds).join(",")
          : "";
      const looseGenreParam = Array.from(allGenreIds).join("|");
      const keywordParam = Array.from(keywordIds).join("|");

      const pagesToFetch = [safePage, safePage + 1];
      pagesToFetch.forEach((p) => {
        if (strictGenreParam) {
          const strictParams = `&api_key=${apiKey}&include_adult=${includeAdult}&page=${p}&vote_average.gte=6.5&vote_count.gte=100&with_genres=${strictGenreParam}&sort_by=popularity.desc`;
          if (safeMediaType === "movie" || safeMediaType === "all") {
            allPromises.push(
              handleDiscoverFetch(
                `${BASE_URL}/discover/movie?with_runtime.lte=${safeTimeLimit}${strictParams}`,
                "movie"
              )
            );
          }
          if (safeMediaType === "tv" || safeMediaType === "all") {
            allPromises.push(handleDiscoverFetch(`${BASE_URL}/discover/tv?${strictParams}`, "tv"));
          }
        }

        const looseParams = `&api_key=${apiKey}&include_adult=${includeAdult}&page=${p}&vote_average.gte=6.5&vote_count.gte=100${looseGenreParam ? `&with_genres=${looseGenreParam}` : ""}&sort_by=popularity.desc`;
        if (safeMediaType === "movie" || safeMediaType === "all") {
          allPromises.push(
            handleDiscoverFetch(
              `${BASE_URL}/discover/movie?with_runtime.lte=${safeTimeLimit}${looseParams}`,
              "movie"
            )
          );
        }
        if (safeMediaType === "tv" || safeMediaType === "all") {
          allPromises.push(handleDiscoverFetch(`${BASE_URL}/discover/tv?${looseParams}`, "tv"));
        }
        if (safeMediaType === "anime") {
          allPromises.push(
            handleDiscoverFetch(
              `${BASE_URL}/discover/tv?page=${p}&api_key=${apiKey}&include_adult=${includeAdult}&vote_average.gte=6.0&vote_count.gte=20&with_genres=16&with_original_language=ja&sort_by=popularity.desc`,
              "anime"
            )
          );
        }

        if (keywordParam && p === safePage) {
          const keywordParams = `&api_key=${apiKey}&include_adult=${includeAdult}&page=${p}&vote_average.gte=6.0&vote_count.gte=50&with_keywords=${keywordParam}&sort_by=vote_average.desc`;
          if (safeMediaType === "movie" || safeMediaType === "all") {
            allPromises.push(
              handleDiscoverFetch(
                `${BASE_URL}/discover/movie?with_runtime.lte=${safeTimeLimit}${keywordParams}`,
                "movie"
              )
            );
          }
          if (safeMediaType === "tv" || safeMediaType === "all") {
            allPromises.push(handleDiscoverFetch(`${BASE_URL}/discover/tv?${keywordParams}`, "tv"));
          }
        }
      });
    }

    const nestedResults = await Promise.all(allPromises);
    const flatResults = nestedResults.flat();

    // Deduplicate by composite key (baseType:id) so movie and TV IDs never collide
    const uniqueMap = new Map<string, TmdbListItem>();
    flatResults.forEach((item) => {
      if (!item?.id || (!item.title && !item.name)) return;
      const t = (item.media_type === "tv" || item.media_type === "anime" ? item.media_type : "movie") as
        | "movie"
        | "tv"
        | "anime";
      const key = getItemKey(t, item.id);
      if (!uniqueMap.has(key)) uniqueMap.set(key, item);
    });

    const filtered = Array.from(uniqueMap.values())
      .filter((item) => {
        const itemType = (item.media_type === "tv" || item.media_type === "anime" ? item.media_type : "movie") as
          | "movie"
          | "tv"
          | "anime";
        const key = getItemKey(itemType, item.id);
        if (watchedIdsSet.has(key) || legacyWatchedIds.has(item.id)) return false;
        if (safeMediaType === "movie") return itemType === "movie";
        if (safeMediaType === "tv") return itemType === "tv";
        if (safeMediaType === "anime") {
          return itemType === "anime" || (itemType === "tv" && (item.genre_ids || []).includes(16));
        }
        return true;
      })
      .sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));

    const finalResults = filtered.slice(0, 40).map((item): MediaCardProps => {
      const itemType = (item.media_type === "tv" || item.media_type === "anime" ? item.media_type : "movie") as
        | "movie"
        | "tv"
        | "anime";
      return {
        id: item.id,
        title: item.title || item.name || "Untitled",
        overview: item.overview || "",
        imageUrl: item.poster_path ? `${IMAGE_BASE_URL}${item.poster_path}` : "",
        rating: item.vote_average || 0,
        type: itemType,
        genreIds: item.genre_ids || [],
        shape: getDeterministicShape(item.id),
        isBasedOnLikes: item.isBasedOnLikes,
        basedOnLikeTitle: item.basedOnLikeTitle,
        isNewRelease: parseIsNewRelease(item),
      };
    });

    // Lightweight provider lookup only for new release movies (avoids N+1 full details)
    const providerPromises = finalResults.map(async (item) => {
      if (item.isNewRelease && item.type === "movie") {
        const provider = await fetchWatchProviderName(apiKey, item.id, "movie", safeRegion);
        if (provider) {
          return { ...item, streamingProvider: provider };
        }
      }
      return item;
    });

    return await Promise.all(providerPromises);
  } catch (error) {
    console.error("Failed to fetch TMDB recommendations:", error);
    return [];
  }
}

export async function checkNewSeasons(tvIds: number[]): Promise<MediaCardProps[]> {
  const session = await auth();
  if (!session?.user?.id) return [];

  const apiKey = getApiKey();
  if (!apiKey || tvIds.length === 0) return [];

  const safeIds = z.array(z.number().int().positive()).max(10).catch([]).parse(tvIds);

  try {
    const promises = safeIds.map(async (id) => {
      const data = await fetchJson<{
        id: number;
        name?: string;
        overview?: string;
        poster_path?: string | null;
        vote_average?: number;
        genres?: TmdbGenre[];
        last_air_date?: string;
        next_episode_to_air?: { air_date?: string };
        success?: boolean;
      }>(`${BASE_URL}/tv/${id}?api_key=${apiKey}&language=en-US`, 3600);

      if (!data || data.success === false || !data.name) return null;

      const lastAirDate = data.last_air_date || data.next_episode_to_air?.air_date;
      if (!lastAirDate) return null;

      const airDateMs = new Date(lastAirDate).getTime();
      if (Number.isNaN(airDateMs)) return null;
      const diffDays = (Date.now() - airDateMs) / (1000 * 60 * 60 * 24);
      if (diffDays >= -14 && diffDays <= 45) {
        return {
          id: data.id,
          title: data.name,
          overview: data.overview || "",
          imageUrl: data.poster_path ? `${IMAGE_BASE_URL}${data.poster_path}` : "",
          rating: data.vote_average || 0,
          type: "tv" as const,
          genreIds: data.genres?.map((g) => g.id) || [],
          shape: getDeterministicShape(data.id),
          isNewRelease: true,
          isNewSeason: true,
        };
      }
      return null;
    });

    const results = await Promise.all(promises);
    return results.filter((item): item is NonNullable<typeof item> => item !== null);
  } catch (error) {
    console.error("Failed to check new seasons:", error);
    return [];
  }
}

export async function fetchMediaDetails(
  id: number,
  type: "movie" | "tv" | "anime" = "movie"
): Promise<TmdbMediaDetails | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  const apiKey = getApiKey();
  if (!apiKey) return null;

  const safeId = z.number().int().positive().safeParse(id);
  const safeType = singleMediaTypeSchema.safeParse(type);
  if (!safeId.success || !safeType.success) return null;

  const fetchType = safeType.data === "anime" ? "tv" : safeType.data;
  const data = await fetchJson<TmdbMediaDetails & { success?: boolean }>(
    `${BASE_URL}/${fetchType}/${safeId.data}?api_key=${apiKey}&append_to_response=credits,videos,watch/providers`,
    3600
  );
  if (!data || data.success === false) return null;
  return data;
}

export async function searchMedia(
  query: string,
  includeAdult: boolean = false
): Promise<MediaCardProps[]> {
  const session = await auth();
  if (!session?.user?.id) return [];

  const apiKey = getApiKey();
  if (!apiKey) return [];

  const safeQuery = z.string().trim().min(1).max(120).safeParse(query);
  if (!safeQuery.success) return [];

  const data = await fetchJson<{ results?: TmdbListItem[] }>(
    `${BASE_URL}/search/multi?api_key=${apiKey}&query=${encodeURIComponent(safeQuery.data)}&include_adult=${includeAdult}&language=en-US&page=1`,
    300
  );
  if (!data?.results) return [];

  return data.results
    .filter((item) => item.media_type === "movie" || item.media_type === "tv")
    .map((item): MediaCardProps => {
      const baseType = item.media_type === "tv" ? "tv" : "movie";
      const itemType = resolveMediaType(baseType, item.genre_ids || [], item.original_language);
      return {
        id: item.id,
        title: item.title || item.name || "Untitled",
        imageUrl: item.poster_path ? `${IMAGE_BASE_URL}${item.poster_path}` : "",
        rating: item.vote_average || 0,
        type: itemType,
        genreIds: item.genre_ids || [],
        shape: getDeterministicShape(item.id),
        isNewRelease: parseIsNewRelease(item),
      };
    });
}

export async function fetchTrendingMedia(
  mediaType: "all" | "movie" | "tv" | "anime" = "all",
  page: number = 1
): Promise<MediaCardProps[]> {
  const session = await auth();
  if (!session?.user?.id) return [];

  const apiKey = getApiKey();
  if (!apiKey) return [];

  const safeType = mediaTypeSchema.catch("all").parse(mediaType);
  const safePage = z.number().int().min(1).max(20).catch(1).parse(page);

  let endpoint = `${BASE_URL}/trending/all/day?api_key=${apiKey}&page=${safePage}&language=en-US`;
  if (safeType === "movie") {
    endpoint = `${BASE_URL}/trending/movie/day?api_key=${apiKey}&page=${safePage}&language=en-US`;
  } else if (safeType === "tv") {
    endpoint = `${BASE_URL}/trending/tv/day?api_key=${apiKey}&page=${safePage}&language=en-US`;
  } else if (safeType === "anime") {
    endpoint = `${BASE_URL}/discover/tv?api_key=${apiKey}&page=${safePage}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&vote_count.gte=50`;
  }

  const data = await fetchJson<{ results?: TmdbListItem[] }>(endpoint, 1800);
  if (!data?.results) return [];

  return data.results
    .filter((item) => item.poster_path && (item.title || item.name))
    .map((item): MediaCardProps => {
      const baseType =
        item.media_type === "movie" || safeType === "movie"
          ? "movie"
          : safeType === "anime"
            ? "anime"
            : "tv";
      const itemType = resolveMediaType(baseType, item.genre_ids || [], item.original_language);
      return {
        id: item.id,
        title: item.title || item.name || "Untitled",
        imageUrl: item.poster_path ? `${IMAGE_BASE_URL}${item.poster_path}` : "",
        rating: item.vote_average || 0,
        type: itemType,
        genreIds: item.genre_ids || [],
        overview: item.overview || "",
        shape: getDeterministicShape(item.id),
        isNewRelease: parseIsNewRelease(item),
      };
    });
}

export async function fetchMediaDetailsBulk(
  mediaItems: { id: number; type: "movie" | "tv" | "anime" }[]
): Promise<MediaCardProps[]> {
  const session = await auth();
  if (!session?.user?.id) return [];

  const apiKey = getApiKey();
  if (!apiKey || mediaItems.length === 0) return [];

  const safeItems = z
    .array(z.object({ id: z.number().int().positive(), type: singleMediaTypeSchema }))
    .max(30)
    .catch([])
    .parse(mediaItems);

  const fetchPromises = safeItems.map(async (media) => {
    const fetchType = media.type === "anime" ? "tv" : media.type;
    const data = await fetchJson<TmdbMediaDetails & { original_language?: string; success?: boolean }>(
      `${BASE_URL}/${fetchType}/${media.id}?api_key=${apiKey}&language=en-US`,
      3600
    );
    if (!data || data.success === false || (!data.title && !data.name)) return null;
    const genreIds = (data.genres || []).map((g) => g.id);
    const itemType = resolveMediaType(media.type, genreIds, data.original_language);
    return {
      id: data.id,
      title: data.title || data.name || "Untitled",
      imageUrl: data.poster_path ? `${IMAGE_BASE_URL}${data.poster_path}` : "",
      rating: data.vote_average || 0,
      type: itemType,
      genreIds,
      overview: data.overview || "",
      shape: getDeterministicShape(data.id),
      isNewRelease: parseIsNewRelease(data),
    } satisfies MediaCardProps;
  });

  const results = await Promise.all(fetchPromises);
  return results.filter((item): item is NonNullable<typeof item> => item !== null);
}
