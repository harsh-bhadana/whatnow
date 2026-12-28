"use client";

import { useEffect, useState, useTransition, use } from "react";
import { useTransitionRouter as useRouter } from "next-view-transitions";
import {
  ArrowLeft,
  Star,
  Clock,
  Heart,
  ThumbsUp,
  ThumbsDown,
  Eye,
  Bookmark,
  BookmarkCheck,
  ChevronUp,
} from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { fetchMediaDetails, type TmdbMediaDetails } from "@/lib/api/tmdb";
import {
  rateMedia,
  removeWatchedMedia,
  addToWatchlist,
  removeFromWatchlist,
} from "@/app/actions/user";
import type { MediaCardProps } from "@/components/media/MediaCard";
import { WatchProviders } from "@/components/media/WatchProviders";
import { TMDB_GENRE_MAP } from "@/lib/constants";
import { normalizeImageUrl, sameMedia, tmdbImageUrl, type MediaRating, type MediaType } from "@/lib/utils";

interface PageProps {
  params: Promise<{ type: string; id: string }>;
}

const VALID_TYPES = new Set<MediaType>(["movie", "tv", "anime"]);

export default function MediaDetailPage({ params }: PageProps) {
  const resolvedParams = use(params);
  const router = useRouter();
  const {
    selectedMedia,
    watchHistory,
    rateMediaStore,
    removeFromHistory,
    watchlist,
    addToWatchlistStore,
    removeFromWatchlistStore,
  } = useAppStore();

  const numericId = Number(resolvedParams.id);
  const isValidRoute =
    VALID_TYPES.has(resolvedParams.type as MediaType) &&
    Number.isInteger(numericId) &&
    numericId > 0;
  const routeType: MediaType = isValidRoute ? (resolvedParams.type as MediaType) : "movie";

  const [details, setDetails] = useState<TmdbMediaDetails | null>(null);
  const [loading, setLoading] = useState(isValidRoute);
  const [notFoundError, setNotFoundError] = useState(!isValidRoute);
  const [, startTransition] = useTransition();

  const targetRef = { id: numericId, type: routeType };
  const watchedItem = watchHistory.find((item) => sameMedia(item, targetRef));
  const userRating = watchedItem?.userRating;
  const isWatchlisted = watchlist.some((item) => sameMedia(item, targetRef));

  const isDirectLink = !selectedMedia || !sameMedia(selectedMedia, targetRef);

  const mediaContext: MediaCardProps = isDirectLink
    ? {
        id: numericId,
        type: routeType,
        title: details?.title || details?.name || "Loading...",
        imageUrl: tmdbImageUrl(details?.poster_path, "w500"),
        rating: details?.vote_average || 0,
        runtime: details?.runtime ?? details?.episode_run_time?.[0],
      }
    : selectedMedia;

  const targetMedia: MediaCardProps | null = isDirectLink
    ? details
      ? {
          id: numericId,
          type: routeType,
          title: details.title || details.name || "",
          imageUrl: tmdbImageUrl(details.poster_path, "w500"),
          rating: details.vote_average || 0,
          runtime: details.runtime ?? details.episode_run_time?.[0],
          genreIds: details.genres?.map((g) => g.id),
          overview: details.overview,
        }
      : null
    : selectedMedia;

  useEffect(() => {
    if (!isValidRoute) return;
    let active = true;

    fetchMediaDetails(numericId, routeType)
      .then((data) => {
        if (!active) return;
        startTransition(() => {
          if (!data) {
            setNotFoundError(true);
          } else {
            setDetails(data);
          }
          setLoading(false);
        });
      })
      .catch((e) => {
        console.error(e);
        if (!active) return;
        setNotFoundError(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isValidRoute, numericId, routeType]);

  const handleRate = async (rating: MediaRating) => {
    if (!targetMedia) return;

    if (userRating === rating) {
      removeFromHistory(targetMedia.id, targetMedia.type);
      await removeWatchedMedia(targetMedia.id, targetMedia.type);
    } else {
      const historyItem = {
        ...targetMedia,
        watchedAt: Date.now(),
        userRating: rating,
      };
      rateMediaStore(historyItem);
      const ok = await rateMedia(targetMedia, rating);
      if (!ok) {
        if (watchedItem) {
          rateMediaStore(watchedItem);
        } else {
          removeFromHistory(targetMedia.id, targetMedia.type);
        }
      }
    }
  };

  const handleToggleWatchlist = async () => {
    if (!targetMedia) return;

    if (isWatchlisted) {
      removeFromWatchlistStore(targetMedia.id, targetMedia.type);
      const ok = await removeFromWatchlist(targetMedia.id, targetMedia.type);
      if (!ok) addToWatchlistStore(targetMedia);
    } else {
      addToWatchlistStore(targetMedia);
      const ok = await addToWatchlist(targetMedia);
      if (!ok) removeFromWatchlistStore(targetMedia.id, targetMedia.type);
    }
  };

  if (notFoundError && !loading && isDirectLink) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4">
        <h1 className="text-2xl font-heading font-bold text-[var(--color-m3-on-background)]">
          Title not found
        </h1>
        <p className="text-sm text-[var(--color-m3-outline)]">
          We couldn&apos;t load details for this movie or show.
        </p>
        <button
          onClick={() => router.back()}
          className="px-6 py-2.5 rounded-full bg-[var(--color-m3-primary)] text-[var(--color-m3-on-primary)] font-bold text-sm"
        >
          Go Back
        </button>
      </main>
    );
  }

  const runtimeMinutes =
    mediaContext.runtime ?? details?.runtime ?? details?.episode_run_time?.[0];
  const genreList: string[] = details?.genres
    ? details.genres.map((g) => g.name)
    : (selectedMedia?.genreIds || []).map((id) => TMDB_GENRE_MAP[id]).filter(Boolean);
  const cast = details?.credits?.cast || [];
  const trailer = details?.videos?.results?.find(
    (v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser")
  );

  return (
    <main className="flex-1 w-full relative flex flex-col md:flex-row bg-[var(--color-m3-background)] md:h-full md:overflow-hidden">
      {/* LEFT SIDE: Bleed Poster Image */}
      <div className="relative flex flex-col w-full h-[55vh] sm:h-[60vh] md:h-full md:w-[35vw] lg:w-[30vw] xl:w-[25vw] shrink-0 z-10 md:border-r md:border-[var(--color-m3-outline-variant)] md:shadow-2xl bg-[var(--color-m3-surface)] overflow-hidden">
        <button
          onClick={() => router.back()}
          aria-label="Go back"
          className="absolute top-4 left-4 md:top-6 md:left-6 z-30 p-3 rounded-full bg-[var(--color-m3-surface-container-highest)]/80 hover:bg-black/60 backdrop-blur-xl transition-colors text-[var(--color-m3-on-background)] border border-[var(--color-m3-outline-variant)]"
        >
          <ArrowLeft className="w-6 h-6" />
        </button>

        {mediaContext.imageUrl ? (
          <div className="relative w-full h-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              style={{ viewTransitionName: `card-image-${mediaContext.type}-${mediaContext.id}` }}
              src={normalizeImageUrl(mediaContext.imageUrl, "w500")}
              alt={mediaContext.title}
              className="w-full h-full object-cover absolute inset-0 z-0"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                normalizeImageUrl(mediaContext.imageUrl, "original").replace(
                  "size=w500",
                  "size=original"
                )
              }
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover absolute inset-0 z-10 transition-opacity duration-700 ease-in-out"
              onLoad={(e) => (e.currentTarget.style.opacity = "1")}
              style={{ opacity: 0 }}
            />
          </div>
        ) : (
          <div
            style={{ viewTransitionName: `card-image-${mediaContext.type}-${mediaContext.id}` }}
            className="w-full h-full flex flex-col items-center justify-center bg-[var(--color-m3-surface-container)] text-[var(--color-m3-on-surface-variant)]"
          >
            <span className="text-xs font-bold text-center px-4 leading-tight">
              {mediaContext.title}
            </span>
          </div>
        )}

        {/* Mobile Gradient & Blur Overlay */}
        <div className="absolute inset-0 top-[40%] bg-gradient-to-t from-[var(--color-m3-background)] via-[var(--color-m3-background)]/80 to-transparent md:hidden z-20 pointer-events-none" />
        <div
          className="absolute inset-0 top-[40%] backdrop-blur-3xl md:hidden z-20 pointer-events-none"
          style={{
            maskImage: "linear-gradient(to top, black 25%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to top, black 25%, transparent 100%)",
          }}
        />
      </div>

      {/* RIGHT SIDE: Info Section */}
      <div className="flex-1 relative z-20 md:overflow-y-auto scrollbar-hide flex flex-col -mt-[15vh] md:mt-0 min-h-0">
        {/* Immersive Ambient Background for right side on desktop */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none hidden md:block">
          {mediaContext.imageUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={normalizeImageUrl(mediaContext.imageUrl, "w500")}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover opacity-10 scale-125 blur-3xl saturate-200"
            />
          )}
        </div>

        <div className="relative z-10 p-6 sm:p-10 lg:p-16 max-w-4xl w-full flex flex-col min-h-full pb-24 md:pt-16">
          <div className="shrink-0 mb-6 md:mb-0 relative pr-12 md:pr-0">
            <h1
              style={{ viewTransitionName: `card-title-${mediaContext.type}-${mediaContext.id}` }}
              className="text-4xl sm:text-5xl lg:text-7xl font-heading font-extrabold text-[var(--color-m3-on-background)] leading-tight tracking-tight drop-shadow-lg w-fit"
            >
              {mediaContext.title || details?.title || details?.name}
            </h1>
            <div className="md:hidden absolute right-0 bottom-2 text-[var(--color-m3-on-background)]/80 animate-bounce" aria-hidden="true">
              <ChevronUp className="w-8 h-8 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" />
            </div>
          </div>

          <div className="flex-1 bg-[var(--color-m3-background)] md:bg-transparent -mx-6 px-6 sm:-mx-10 sm:px-10 lg:-mx-16 lg:px-16 pt-6 md:pt-0 rounded-t-3xl md:rounded-none md:mt-6">
            <div className="flex flex-wrap items-center gap-3 text-sm sm:text-base font-medium text-[var(--color-m3-on-surface)] shrink-0">
              <span
                style={{ viewTransitionName: `card-tag-${mediaContext.type}-${mediaContext.id}` }}
                className={`uppercase tracking-wider px-4 py-1.5 backdrop-blur-md border rounded-full font-bold shadow-sm ${
                  mediaContext.type === "movie"
                    ? "bg-blue-500/20 text-blue-300 border-blue-400/40"
                    : mediaContext.type === "tv"
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                      : "bg-purple-500/20 text-purple-300 border-purple-400/40"
                }`}
              >
                {mediaContext.type}
              </span>
              <div
                style={{ viewTransitionName: `card-rating-${mediaContext.type}-${mediaContext.id}` }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-[var(--color-m3-surface-container-highest)]/80 rounded-full border border-[var(--color-m3-outline-variant)]/50"
              >
                <Star className="w-5 h-5 text-yellow-400 fill-current drop-shadow-md" />
                <span className="text-[var(--color-m3-on-background)] font-semibold">
                  {(mediaContext.rating || details?.vote_average || 0).toFixed(1)}
                </span>
              </div>
              {runtimeMinutes ? (
                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[var(--color-m3-surface-container-highest)]/80 rounded-full border border-[var(--color-m3-outline-variant)]/50">
                  <Clock className="w-5 h-5 text-[var(--color-m3-on-surface-variant)]" />
                  <span>{runtimeMinutes}m</span>
                </div>
              ) : null}
              {genreList.length > 0 && (
                <div className="flex flex-wrap gap-2 items-center">
                  {genreList.map((genreName) => (
                    <span
                      key={genreName}
                      className="text-xs font-semibold px-3 py-1 bg-white/10 text-white/90 backdrop-blur-md rounded-full border border-white/10 shadow-sm"
                    >
                      {genreName}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-8 sm:mt-10 text-[var(--color-m3-on-surface)] text-base sm:text-lg leading-relaxed max-w-3xl shrink-0">
              {loading ? (
                <div className="animate-pulse flex flex-col gap-3">
                  <div className="h-5 bg-[var(--color-m3-surface-variant)] rounded-full w-full" />
                  <div className="h-5 bg-[var(--color-m3-surface-variant)] rounded-full w-5/6" />
                  <div className="h-5 bg-[var(--color-m3-surface-variant)] rounded-full w-4/6" />
                </div>
              ) : details?.overview ? (
                <p className="text-[var(--color-m3-outline)] leading-relaxed">{details.overview}</p>
              ) : (
                <p className="text-[var(--color-m3-outline)]">No description available.</p>
              )}
            </div>

            {/* Clean Rating & Watchlist Actions */}
            <div className="mt-8 sm:mt-12 flex flex-col sm:flex-row gap-3 max-w-2xl shrink-0">
              <div className="flex-1 grid grid-cols-4 gap-2">
                <button
                  onClick={() => handleRate(2)}
                  disabled={!targetMedia}
                  aria-pressed={userRating === 2}
                  className={`flex flex-col items-center justify-center gap-1 px-3 py-3 rounded-2xl font-bold transition-all active:scale-95 shadow-sm text-xs sm:text-sm border ${
                    userRating === 2
                      ? "bg-pink-500/20 text-pink-300 border-pink-500/50"
                      : "bg-[var(--color-m3-surface-variant)]/50 text-[var(--color-m3-on-surface-variant)] hover:bg-[var(--color-m3-surface-variant)] border-[var(--color-m3-outline-variant)]/50"
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  <Heart className={`w-5 h-5 ${userRating === 2 ? "fill-current" : ""}`} />
                  <span>Loved</span>
                </button>
                <button
                  onClick={() => handleRate(1)}
                  disabled={!targetMedia}
                  aria-pressed={userRating === 1}
                  className={`flex flex-col items-center justify-center gap-1 px-3 py-3 rounded-2xl font-bold transition-all active:scale-95 shadow-sm text-xs sm:text-sm border ${
                    userRating === 1
                      ? "bg-green-500/20 text-green-400 border-green-500/50"
                      : "bg-[var(--color-m3-surface-variant)]/50 text-[var(--color-m3-on-surface-variant)] hover:bg-[var(--color-m3-surface-variant)] border-[var(--color-m3-outline-variant)]/50"
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  <ThumbsUp className={`w-5 h-5 ${userRating === 1 ? "fill-current" : ""}`} />
                  <span>Liked</span>
                </button>
                <button
                  onClick={() => handleRate(0)}
                  disabled={!targetMedia}
                  aria-pressed={userRating === 0}
                  className={`flex flex-col items-center justify-center gap-1 px-3 py-3 rounded-2xl font-bold transition-all active:scale-95 shadow-sm text-xs sm:text-sm border ${
                    userRating === 0
                      ? "bg-blue-500/20 text-blue-300 border-blue-500/50"
                      : "bg-[var(--color-m3-surface-variant)]/50 text-[var(--color-m3-on-surface-variant)] hover:bg-[var(--color-m3-surface-variant)] border-[var(--color-m3-outline-variant)]/50"
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  <Eye className="w-5 h-5" />
                  <span>Seen</span>
                </button>
                <button
                  onClick={() => handleRate(-1)}
                  disabled={!targetMedia}
                  aria-pressed={userRating === -1}
                  className={`flex flex-col items-center justify-center gap-1 px-3 py-3 rounded-2xl font-bold transition-all active:scale-95 shadow-sm text-xs sm:text-sm border ${
                    userRating === -1
                      ? "bg-red-500/20 text-red-400 border-red-500/50"
                      : "bg-[var(--color-m3-surface-variant)]/50 text-[var(--color-m3-on-surface-variant)] hover:bg-[var(--color-m3-surface-variant)] border-[var(--color-m3-outline-variant)]/50"
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  <ThumbsDown className={`w-5 h-5 ${userRating === -1 ? "fill-current" : ""}`} />
                  <span>Disliked</span>
                </button>
              </div>
              <button
                onClick={handleToggleWatchlist}
                disabled={!targetMedia}
                aria-pressed={isWatchlisted}
                className="flex items-center justify-center gap-2.5 px-6 py-4 rounded-2xl font-bold transition-all active:scale-95 shadow-lg text-sm sm:text-base bg-[var(--color-m3-surface-variant)] text-[var(--color-m3-on-background)] hover:brightness-110 border border-[var(--color-m3-outline-variant)] disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
              >
                {isWatchlisted ? (
                  <>
                    <BookmarkCheck className="w-5 h-5" />
                    <span>In Watchlist</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-5 h-5" />
                    <span>Watch Later</span>
                  </>
                )}
              </button>
            </div>

            {/* Single Watch Providers Section */}
            <WatchProviders providers={details?.["watch/providers"]} />

            {/* Cast Section */}
            {cast.length > 0 && (
              <div className="mt-10 sm:mt-14 border-t border-[var(--color-m3-outline-variant)] pt-6 sm:pt-8 shrink-0">
                <h3 className="text-xl sm:text-2xl font-heading font-semibold text-[var(--color-m3-on-background)] mb-4 sm:mb-6">
                  Top Cast
                </h3>
                <div className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/10 hover:scrollbar-thumb-white/20">
                  {cast.slice(0, 12).map((c) => (
                    <div
                      key={c.id}
                      className="snap-start shrink-0 w-28 sm:w-32 flex flex-col items-center text-center"
                    >
                      {c.profile_path ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={tmdbImageUrl(c.profile_path, "w185")}
                          alt={c.name}
                          loading="lazy"
                          className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover mb-3 shadow-lg border-2 border-[var(--color-m3-surface-container)]"
                        />
                      ) : (
                        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[var(--color-m3-surface-variant)]/50 border-2 border-[var(--color-m3-outline-variant)] mb-3 flex items-center justify-center text-[var(--color-m3-on-background)]/30">
                          <span className="text-2xl">{c.name.charAt(0)}</span>
                        </div>
                      )}
                      <span className="text-sm font-medium text-[var(--color-m3-on-background)] leading-tight">
                        {c.name}
                      </span>
                      <span className="text-xs text-[var(--color-m3-on-background)]/50 mt-1 line-clamp-2">
                        {c.character}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Trailer Section */}
            {trailer && (
              <div className="mt-10 sm:mt-14 border-t border-[var(--color-m3-outline-variant)] pt-6 sm:pt-8 shrink-0 pb-12">
                <h3 className="text-xl sm:text-2xl font-heading font-semibold text-[var(--color-m3-on-background)] mb-4 sm:mb-6">
                  Trailer
                </h3>
                <div className="relative w-full aspect-video rounded-3xl overflow-hidden shadow-2xl border border-[var(--color-m3-outline-variant)] bg-black/50">
                  <iframe
                    src={`https://www.youtube.com/embed/${trailer.key}?modestbranding=1&rel=0`}
                    title={`${mediaContext.title} trailer`}
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="absolute inset-0 w-full h-full border-0"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
