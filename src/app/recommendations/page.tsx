"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { useTransitionRouter as useRouter } from "next-view-transitions";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  Clock,
  BookmarkPlus,
  Sparkles,
} from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import {
  rateMedia,
  removeWatchedMedia,
  addToWatchlist,
  removeFromWatchlist,
} from "@/app/actions/user";
import { getCollaborativeRecommendations } from "@/app/actions/discovery";
import { fetchRecommendations, fetchMediaDetailsBulk, checkNewSeasons } from "@/lib/api/tmdb";
import { MOOD_TO_TMDB_GENRE } from "@/lib/constants";
import { scoreAndRank } from "@/lib/api/ai";
import { buildTasteProfile, mediaKey, sameMedia, shuffle, type MediaRating } from "@/lib/utils";
import { MediaCard, type MediaCardProps } from "@/components/media/MediaCard";
import { MediaCardSkeleton } from "@/components/media/MediaCardSkeleton";
import { MasonryGrid } from "@/components/common/MasonryGrid";
import { PreferenceTunerModal } from "@/components/modals/PreferenceTunerModal";

const MASONRY_BREAKPOINTS = {
  640: 3,
  768: 4,
  1024: 5,
  1280: 6,
};

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : useEffect;

export default function Recommendations() {
  const router = useRouter();
  const [isTunerOpen, setIsTunerOpen] = useState(false);
  const [isScoring, setIsScoring] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const {
    availableTime,
    selectedMoods,
    watchHistory,
    cachedRecommendations,
    setCachedRecommendations,
    setSelectedMedia,
    mediaType,
    userDataLoaded,
    includeAdult,
    watchRegion,
    rateMediaStore,
    removeFromHistory,
    watchlist,
    addToWatchlistStore,
    removeFromWatchlistStore,
  } = useAppStore();

  const candidatePoolRef = useRef<MediaCardProps[]>([]);
  const dislikeCountRef = useRef(0);
  const rescoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasRestoredCache = useRef(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isFetchingRef = useRef(false);
  const currentPage = useRef(1);

  const [results, setResults] = useState<MediaCardProps[]>(cachedRecommendations);
  const [loading, setLoading] = useState(cachedRecommendations.length === 0);

  useEffect(() => {
    return () => {
      if (rescoreTimerRef.current) clearTimeout(rescoreTimerRef.current);
    };
  }, []);

  const getExcludedKeys = useCallback((history = useAppStore.getState().watchHistory): string[] => {
    // Exclude explicitly rated items (2, 1, 0, -1) and snoozed (-0.5), but NOT legacy 0.5 click telemetry
    return history
      .filter((item) => item.userRating !== undefined && item.userRating !== 0.5)
      .map((item) => mediaKey(item));
  }, []);

  const getLikedMediaData = useCallback(
    (history = useAppStore.getState().watchHistory) => {
      const likedHistory = history.filter((item) => {
        if (item.userRating !== 1 && item.userRating !== 2) return false;
        if (mediaType === "movie") return item.type === "movie";
        if (mediaType === "tv") return item.type === "tv";
        if (mediaType === "anime") {
          return item.type === "anime" || (item.type === "tv" && (item.genreIds || []).includes(16));
        }
        return true;
      });

      let candidateLikes = likedHistory;
      if (selectedMoods.length > 0) {
        const targetGenreIds = new Set<number>();
        selectedMoods.forEach((mood) => {
          MOOD_TO_TMDB_GENRE[mood]?.forEach((id) => targetGenreIds.add(id));
        });
        candidateLikes = likedHistory.filter((item) =>
          item.genreIds?.some((id) => targetGenreIds.has(id))
        );
      }

      return shuffle(candidateLikes)
        .slice(0, 5)
        .map((item) => ({
          id: item.id,
          type: item.type,
          title: item.title,
        }));
    },
    [mediaType, selectedMoods]
  );

  const replaceDismissedCard = useCallback(
    (dismissed: MediaCardProps) => {
      setResults((prevResults) => {
        const filtered = prevResults.filter((r) => !sameMedia(r, dismissed));
        const displayedKeys = new Set(filtered.map((r) => mediaKey(r)));
        const dismissedKey = mediaKey(dismissed);
        const replacement = candidatePoolRef.current.find((c) => {
          const k = mediaKey(c);
          return !displayedKeys.has(k) && k !== dismissedKey;
        });
        const updated = replacement ? [...filtered, replacement] : filtered;
        setCachedRecommendations(updated);
        return updated;
      });
    },
    [setCachedRecommendations]
  );

  const handleRate = async (e: React.MouseEvent, item: MediaCardProps, rating: MediaRating) => {
    e.preventDefault();
    e.stopPropagation();

    const historyItem = useAppStore.getState().watchHistory.find((h) => sameMedia(h, item));
    if (historyItem?.userRating === rating) {
      removeFromHistory(item.id, item.type);
      const ok = await removeWatchedMedia(item.id, item.type);
      if (!ok) rateMediaStore(historyItem);
      return;
    }

    const newItem = {
      ...item,
      // eslint-disable-next-line react-hooks/purity
      watchedAt: Date.now(),
      userRating: rating,
    };
    rateMediaStore(newItem);
    const ok = await rateMedia(item, rating);
    if (!ok) {
      if (historyItem) {
        rateMediaStore(historyItem);
      } else {
        removeFromHistory(item.id, item.type);
      }
      return;
    }

    // Swap out card on Dislike (-1) or Not Tonight / Snooze (-0.5)
    if (rating === -1 || rating === -0.5) {
      replaceDismissedCard(item);
    }

    // Only trigger taste re-scoring on genuine dislikes (-1), reading fresh store state
    if (rating === -1) {
      dislikeCountRef.current += 1;
      if (dislikeCountRef.current >= 2) {
        dislikeCountRef.current = 0;
        if (rescoreTimerRef.current) clearTimeout(rescoreTimerRef.current);
        rescoreTimerRef.current = setTimeout(async () => {
          try {
            const state = useAppStore.getState();
            const freshProfile = buildTasteProfile(state.watchHistory);
            const currentResults = state.cachedRecommendations;
            if (currentResults.length > 0) {
              const rescored = await scoreAndRank(
                currentResults,
                selectedMoods,
                freshProfile.likedTitles,
                freshProfile.dislikedTitles,
                mediaType,
                freshProfile.likedGenres,
                freshProfile.dislikedGenres
              );
              const top12 = rescored.slice(0, 12);
              setResults(top12);
              setCachedRecommendations(top12);
            }
          } catch (error) {
            console.error("Re-scoring failed:", error);
          }
        }, 100);
      }
    }
  };

  const handleWatchlist = async (e: React.MouseEvent, item: MediaCardProps) => {
    e.preventDefault();
    e.stopPropagation();

    if (watchlist.some((w) => sameMedia(w, item))) {
      removeFromWatchlistStore(item.id, item.type);
      const ok = await removeFromWatchlist(item.id, item.type);
      if (!ok) addToWatchlistStore(item);
    } else {
      addToWatchlistStore(item);
      const ok = await addToWatchlist(item);
      if (!ok) removeFromWatchlistStore(item.id, item.type);
    }
  };

  useIsomorphicLayoutEffect(() => {
    if (typeof window !== "undefined") {
      window.history.scrollRestoration = "manual";
    }
    const savedScroll = sessionStorage.getItem("whatnow_scroll_y");
    if (savedScroll) {
      const container = document.getElementById("main-scroll-container");
      if (container) {
        container.scrollTo(0, parseInt(savedScroll, 10));
      }
    }
  }, []);

  const handleResuggest = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setLoading(true);

    try {
      const state = useAppStore.getState();
      const watchedKeys = getExcludedKeys(state.watchHistory);
      const likedMediaData = getLikedMediaData(state.watchHistory);

      currentPage.current += 1;

      let newResults = await fetchRecommendations(
        availableTime,
        selectedMoods,
        watchedKeys,
        mediaType,
        likedMediaData,
        includeAdult,
        currentPage.current,
        watchRegion
      );

      if (newResults.length === 0 && currentPage.current > 1) {
        currentPage.current = 1;
        newResults = await fetchRecommendations(
          availableTime,
          selectedMoods,
          watchedKeys,
          mediaType,
          likedMediaData,
          includeAdult,
          1,
          watchRegion
        );
      }

      if (newResults.length > 0) {
        try {
          const tasteProfile = buildTasteProfile(state.watchHistory);
          newResults = await scoreAndRank(
            newResults,
            selectedMoods,
            tasteProfile.likedTitles,
            tasteProfile.dislikedTitles,
            mediaType,
            tasteProfile.likedGenres,
            tasteProfile.dislikedGenres
          );
        } catch (error) {
          console.error("AI scoring failed:", error);
        }
      }

      candidatePoolRef.current = newResults;
      const top12 = newResults.slice(0, 12);
      setResults(top12);
      setCachedRecommendations(top12);

      const container = document.getElementById("main-scroll-container");
      if (container) {
        container.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (error) {
      console.error("Failed to refresh recommendations:", error);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
      isFetchingRef.current = false;
    }
  }, [
    availableTime,
    getExcludedKeys,
    getLikedMediaData,
    includeAdult,
    mediaType,
    selectedMoods,
    setCachedRecommendations,
    watchRegion,
  ]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);

    let rafId: number | null = null;
    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const container = document.getElementById("main-scroll-container");
        if (!container) return;

        if (isRefreshing || loading || isFetchingRef.current) return;

        const { scrollTop, scrollHeight, clientHeight } = container;
        const distanceToBottom = scrollHeight - scrollTop - clientHeight;

        if (scrollHeight > clientHeight && scrollTop > 0) {
          if (distanceToBottom <= 300) {
            const progress = Math.max(0, Math.min(1 - distanceToBottom / 300, 1));
            const progressBar = document.getElementById("pull-progress-bar");
            if (progressBar) progressBar.style.width = `${progress * 100}%`;
            const progressText = document.getElementById("pull-progress-text");
            if (progressText) {
              progressText.innerText = progress >= 0.95 ? "Refreshing..." : "Pull down to refetch";
            }
            if (progress >= 0.95) {
              setIsRefreshing(true);
              handleResuggest();
            }
          } else {
            const progressBar = document.getElementById("pull-progress-bar");
            if (progressBar) progressBar.style.width = "0%";
            const progressText = document.getElementById("pull-progress-text");
            if (progressText) progressText.innerText = "Pull down to refetch";
          }
        }
      });
    };

    const container = document.getElementById("main-scroll-container");
    if (container) {
      container.addEventListener("scroll", handleScroll, { passive: true });
      return () => {
        container.removeEventListener("scroll", handleScroll);
        if (rafId !== null) window.cancelAnimationFrame(rafId);
      };
    }
  }, [isRefreshing, loading, handleResuggest]);

  useEffect(() => {
    if (!isMounted || !userDataLoaded) return;

    let cancelled = false;

    async function loadData() {
      if (refreshTrigger === 0 && !hasRestoredCache.current && cachedRecommendations.length > 0) {
        hasRestoredCache.current = true;
        setResults(cachedRecommendations);
        setLoading(false);
        return;
      }

      hasRestoredCache.current = true;
      setLoading(true);

      const state = useAppStore.getState();
      const watchedKeys = getExcludedKeys(state.watchHistory);
      const watchedKeySet = new Set(watchedKeys);
      const likedMediaData = getLikedMediaData(state.watchHistory);

      // Phase 1: TMDB candidates
      let newResults = await fetchRecommendations(
        availableTime,
        selectedMoods,
        watchedKeys,
        mediaType,
        likedMediaData,
        includeAdult,
        1,
        watchRegion
      );

      if (cancelled) return;

      // Inject New Seasons for Liked/Loved TV Shows
      try {
        const likedTvIds = state.watchHistory
          .filter(
            (h) => (h.type === "tv" || h.type === "anime") && (h.userRating === 1 || h.userRating === 2)
          )
          .sort((a, b) => (b.watchedAt || 0) - (a.watchedAt || 0))
          .slice(0, 5)
          .map((h) => h.id);

        if (likedTvIds.length > 0) {
          const newSeasons = await checkNewSeasons(likedTvIds);
          if (!cancelled && newSeasons.length > 0) {
            const existingKeys = new Set(newResults.map((r) => mediaKey(r)));
            const uniqueNewSeasons = newSeasons.filter((ns) => !existingKeys.has(mediaKey(ns)));
            newResults = [...uniqueNewSeasons, ...newResults];
          }
        }
      } catch (e) {
        console.error("New season check failed:", e);
      }

      if (cancelled) return;

      // Inject Collaborative Filtering
      try {
        const collabIds = await getCollaborativeRecommendations(4);
        if (!cancelled && collabIds.length > 0) {
          const collabDetails = await fetchMediaDetailsBulk(collabIds);
          const markedCollab = collabDetails.map((c) => ({
            ...c,
            isBasedOnLikes: true,
            basedOnLikeTitle: "others with similar taste",
          }));
          const existingKeys = new Set(newResults.map((r) => mediaKey(r)));
          const uniqueCollab = markedCollab.filter((c) => {
            const k = mediaKey(c);
            return !existingKeys.has(k) && !watchedKeySet.has(k);
          });
          if (uniqueCollab.length > 0) {
            newResults = [...uniqueCollab, ...newResults];
          }
        }
      } catch (e) {
        console.error("Collaborative filtering failed:", e);
      }

      if (cancelled) return;

      if (newResults.length > 0) {
        setResults(newResults.slice(0, 12));
        setLoading(false);

        // Phase 2: AI Scoring & Reordering
        try {
          setIsScoring(true);
          const tasteProfile = buildTasteProfile(useAppStore.getState().watchHistory);
          newResults = await scoreAndRank(
            newResults,
            selectedMoods,
            tasteProfile.likedTitles,
            tasteProfile.dislikedTitles,
            mediaType,
            tasteProfile.likedGenres,
            tasteProfile.dislikedGenres
          );
        } catch (error) {
          console.error("AI scoring failed:", error);
        } finally {
          if (!cancelled) setIsScoring(false);
        }
      } else {
        setLoading(false);
      }

      if (cancelled) return;

      candidatePoolRef.current = newResults;
      const top12 = newResults.slice(0, 12);
      setResults(top12);
      setCachedRecommendations(top12);
    }

    loadData();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableTime, selectedMoods, userDataLoaded, isMounted, mediaType, includeAdult, watchRegion, refreshTrigger]);

  const handleCardClick = (item: MediaCardProps) => {
    // Save selected media for smooth view transitions & save scroll position.
    // Do NOT record clicks as taste ratings (0.5) so browsing never pollutes recommendations.
    setSelectedMedia(item);
    const container = document.getElementById("main-scroll-container");
    if (container) {
      sessionStorage.setItem("whatnow_scroll_y", container.scrollTop.toString());
    }
  };

  return (
    <main className="flex-1 flex flex-col p-6 sm:p-12 max-w-7xl mx-auto w-full">
      <div className="mb-6 sm:mb-8 flex flex-row items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-heading font-bold text-[var(--color-m3-primary)] leading-tight">
          Your Recommendations
        </h1>
        <div className="hidden sm:flex items-center gap-2">
          <button
            onClick={() => setIsTunerOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-pink-500/10 text-pink-300 border border-pink-500/20 hover:bg-pink-500/20 transition-all font-bold text-sm shadow-sm backdrop-blur-md"
          >
            <Sparkles className="w-4 h-4 fill-pink-400 text-pink-400" /> Tune Suggestions
          </button>
          <button
            onClick={() => router.push("/discover")}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--color-m3-surface-variant)] text-[var(--color-m3-on-surface-variant)] hover:bg-[var(--color-m3-primary)] hover:text-[var(--color-m3-on-primary)] transition-colors font-bold text-sm"
          >
            <ArrowLeft className="w-4 h-4" /> Mood change
          </button>
        </div>
      </div>

      <MasonryGrid breakpoints={MASONRY_BREAKPOINTS} defaultCols={2}>
        <div className="sm:hidden break-inside-avoid">
          <button
            onClick={() => router.push("/discover")}
            style={{ viewTransitionName: "mood-container" }}
            className="w-full h-full min-h-[140px] flex flex-col items-start justify-between p-5 text-left text-[var(--color-m3-on-surface)] transition-all hover:scale-[0.98] active:scale-95 bg-gradient-to-br from-[var(--color-m3-surface-container-high)] to-[var(--color-m3-surface-container)] rounded-3xl border border-[var(--color-m3-outline-variant)]/30 overflow-hidden relative group shadow-sm"
          >
            <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-[var(--color-m3-primary)]/10 rounded-full blur-2xl group-hover:bg-[var(--color-m3-primary)]/20 transition-colors" />
            <div className="p-2.5 bg-[var(--color-m3-surface)] rounded-full shadow-sm z-10">
              <ArrowLeft className="w-5 h-5 text-[var(--color-m3-primary)]" />
            </div>
            <div className="mt-6 relative z-10">
              <span className="block text-base font-bold mb-1">Mood change</span>
              <span className="block text-xs text-[var(--color-m3-outline)] font-medium leading-tight">
                Not feeling these? Refine your vibes and time.
              </span>
            </div>
          </button>
        </div>

        {loading
          ? Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="break-inside-avoid">
                <MediaCardSkeleton />
              </div>
            ))
          : results.map((item) => {
              const historyItem = watchHistory.find((h) => sameMedia(h, item));
              const userRating = historyItem?.userRating;
              const isWatchlisted = watchlist.some((w) => sameMedia(w, item));

              return (
                <motion.div
                  key={mediaKey(item)}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "0px 0px -50px 0px" }}
                  transition={{ duration: 0.45, ease: [0.25, 0.1, 0.25, 1] }}
                  className="break-inside-avoid block w-full h-full"
                >
                  <MediaCard
                    {...item}
                    isScoring={isScoring}
                    href={`/media/${item.type}/${item.id}`}
                    onClick={() => handleCardClick(item)}
                    actionButtons={
                      <div className="flex w-full items-center justify-center gap-2">
                        <button
                          onClick={(e) => handleRate(e, item, 1)}
                          aria-label={`Like ${item.title}`}
                          aria-pressed={userRating === 1 || userRating === 2}
                          className={`flex items-center justify-center p-2.5 rounded-full hover:brightness-110 hover:scale-110 transition-all shadow-[var(--shadow-m3-elevation-2)] ${
                            userRating === 1 || userRating === 2
                              ? "bg-[var(--color-m3-primary)] text-[var(--color-m3-on-primary)]"
                              : "bg-[var(--color-m3-surface-variant)] text-[var(--color-m3-on-surface-variant)]"
                          }`}
                          title="Like"
                        >
                          <ThumbsUp className={`w-3.5 h-3.5 ${userRating === 1 || userRating === 2 ? "fill-current" : ""}`} />
                        </button>
                        <button
                          onClick={(e) => handleRate(e, item, -0.5)}
                          aria-label={`Not tonight for ${item.title}`}
                          className="flex items-center justify-center p-2.5 rounded-full hover:brightness-110 hover:scale-110 transition-all shadow-[var(--shadow-m3-elevation-2)] bg-[var(--color-m3-surface-variant)] text-[var(--color-m3-on-surface-variant)]"
                          title="Not tonight"
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => handleRate(e, item, -1)}
                          aria-label={`Dislike ${item.title}`}
                          aria-pressed={userRating === -1}
                          className={`flex items-center justify-center p-2.5 rounded-full hover:brightness-110 hover:scale-110 transition-all shadow-[var(--shadow-m3-elevation-2)] ${
                            userRating === -1
                              ? "bg-[var(--color-m3-error)] text-[var(--color-m3-on-error)]"
                              : "bg-[var(--color-m3-surface-variant)] text-[var(--color-m3-on-surface-variant)]"
                          }`}
                          title="Dislike"
                        >
                          <ThumbsDown className={`w-3.5 h-3.5 ${userRating === -1 ? "fill-current" : ""}`} />
                        </button>
                        <button
                          onClick={(e) => handleWatchlist(e, item)}
                          aria-label={isWatchlisted ? `Remove ${item.title} from watchlist` : `Add ${item.title} to watchlist`}
                          aria-pressed={isWatchlisted}
                          className={`flex items-center justify-center p-2.5 rounded-full hover:brightness-110 hover:scale-110 transition-all shadow-[var(--shadow-m3-elevation-2)] ${
                            isWatchlisted
                              ? "bg-[var(--color-m3-tertiary)] text-[var(--color-m3-on-tertiary)]"
                              : "bg-[var(--color-m3-surface-variant)] text-[var(--color-m3-on-surface-variant)]"
                          }`}
                          title="Watch Later"
                        >
                          <BookmarkPlus className={`w-3.5 h-3.5 ${isWatchlisted ? "fill-current" : ""}`} />
                        </button>
                      </div>
                    }
                  />
                </motion.div>
              );
            })}
      </MasonryGrid>

      {!loading && results.length > 0 && (
        <div className="h-[300px] w-full flex flex-col items-center justify-center border-t border-[var(--color-m3-outline-variant)]/30 mt-8">
          <div className="flex flex-col items-center gap-3">
            {isRefreshing ? (
              <div className="flex items-center gap-3 bg-[var(--color-m3-surface-container-high)] text-[var(--color-m3-primary)] font-bold uppercase text-sm tracking-wider px-6 py-4 rounded-full shadow-lg border border-[var(--color-m3-outline-variant)]">
                <RefreshCw className="w-5 h-5 animate-spin" />
                <span>Refetching...</span>
              </div>
            ) : (
              <>
                <span
                  id="pull-progress-text"
                  className="text-sm font-bold uppercase tracking-wider text-[var(--color-m3-outline)]"
                >
                  Pull down to refetch
                </span>
                <div className="w-48 h-2 bg-[var(--color-m3-surface-variant)] rounded-full overflow-hidden shadow-inner">
                  <div
                    id="pull-progress-bar"
                    className="h-full bg-[var(--color-m3-primary)] transition-all duration-150 ease-out"
                    style={{ width: "0%" }}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {!loading && results.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center text-[var(--color-m3-outline)] space-y-4">
          <p className="text-lg font-medium">No matches found for your current moods.</p>
          <button
            onClick={() => router.push("/discover")}
            className="px-6 py-2 rounded-full bg-[var(--color-m3-surface-variant)] text-[var(--color-m3-on-surface-variant)] hover:bg-[var(--color-m3-primary)] hover:text-[var(--color-m3-on-primary)] transition-colors font-bold text-sm"
          >
            Change Mood
          </button>
        </div>
      )}

      <PreferenceTunerModal
        isOpen={isTunerOpen}
        onClose={() => setIsTunerOpen(false)}
        onFinished={() => {
          setIsTunerOpen(false);
          setCachedRecommendations([]);
          currentPage.current = 1;
          setRefreshTrigger((n) => n + 1);
        }}
      />
    </main>
  );
}
