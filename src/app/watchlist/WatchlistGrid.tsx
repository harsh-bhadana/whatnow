"use client";

import { useOptimistic, useTransition } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bookmark, Inbox, Trash2, ThumbsUp } from "lucide-react";
import { MediaCard, type MediaCardProps } from "@/components/media/MediaCard";
import { removeFromWatchlist, addToWatchlist, rateMedia, removeWatchedMedia } from "@/app/actions/user";
import { useAppStore } from "@/lib/store/useAppStore";
import { mediaKey, sameMedia, type MediaRating } from "@/lib/utils";

export function WatchlistGrid({ initialWatchlist }: { initialWatchlist: MediaCardProps[] }) {
  const {
    setSelectedMedia,
    removeFromWatchlistStore,
    addToWatchlistStore,
    watchHistory,
    rateMediaStore,
    removeFromHistory,
  } = useAppStore();
  const [, startTransition] = useTransition();

  const [optimisticWatchlist, setOptimisticWatchlist] = useOptimistic(
    initialWatchlist,
    (state, target: { id: number; type?: string }) =>
      state.filter((item) => !sameMedia(item, target))
  );

  const handleRate = async (e: React.MouseEvent, item: MediaCardProps, rating: MediaRating) => {
    e.preventDefault();
    e.stopPropagation();

    const historyItem = watchHistory.find((h) => sameMedia(h, item));
    if (historyItem?.userRating === rating) {
      removeFromHistory(item.id, item.type);
      const ok = await removeWatchedMedia(item.id, item.type);
      if (!ok) rateMediaStore(historyItem);
    } else {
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
      }
    }
  };

  const handleDelete = async (e: React.MouseEvent, item: MediaCardProps) => {
    e.preventDefault();
    e.stopPropagation();

    startTransition(() => {
      setOptimisticWatchlist({ id: item.id, type: item.type });
    });
    removeFromWatchlistStore(item.id, item.type);
    const ok = await removeFromWatchlist(item.id, item.type);
    if (!ok) {
      addToWatchlistStore(item);
    }
  };

  return (
    <main className="flex-1 flex flex-col p-6 sm:p-12 max-w-7xl mx-auto w-full">
      <div className="flex items-center gap-4 mb-8 shrink-0">
        <div className="p-3 bg-[var(--color-m3-primary)]/10 rounded-2xl">
          <Bookmark className="w-8 h-8 text-[var(--color-m3-primary)]" />
        </div>
        <div>
          <h1 className="text-3xl font-heading font-bold text-[var(--color-m3-primary)]">
            Watch Later
          </h1>
          <p className="text-[var(--color-m3-outline)] text-sm mt-1">
            Movies and shows you want to watch.
          </p>
        </div>
      </div>

      {optimisticWatchlist.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-[var(--color-m3-surface-container)]/30 rounded-3xl border border-[var(--color-m3-outline)]/10">
          <div className="w-16 h-16 bg-[var(--color-m3-surface-variant)] rounded-full flex items-center justify-center mb-4 text-[var(--color-m3-on-surface-variant)]">
            <Inbox size={32} />
          </div>
          <h2 className="text-xl font-bold text-[var(--color-m3-on-surface)] mb-2">
            Your Watchlist is Empty
          </h2>
          <p className="text-[var(--color-m3-on-surface-variant)] max-w-md">
            Save movies and TV shows you want to watch later by clicking the &quot;Watch Later&quot; button on any media page.
          </p>
        </div>
      ) : (
        <motion.div
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-6 w-full"
          initial="hidden"
          animate="show"
          variants={{
            hidden: { opacity: 0 },
            show: {
              opacity: 1,
              transition: { staggerChildren: 0.04 },
            },
          }}
        >
          <AnimatePresence>
            {optimisticWatchlist.map((item, index) => {
              const historyItem = watchHistory.find((h) => sameMedia(h, item));
              const isLiked = historyItem?.userRating === 1 || historyItem?.userRating === 2;

              return (
                <motion.div
                  key={mediaKey(item)}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ delay: Math.min(index * 0.03, 0.25) }}
                >
                  <MediaCard
                    {...item}
                    href={`/media/${item.type}/${item.id}`}
                    onClick={() => setSelectedMedia(item)}
                    actionButtons={
                      <div className="flex w-full items-center justify-center gap-3">
                        <button
                          onClick={(e) => handleRate(e, item, 1)}
                          aria-label={`Like ${item.title}`}
                          aria-pressed={isLiked}
                          className={`flex items-center justify-center p-3 rounded-full hover:brightness-110 hover:scale-110 transition-all shadow-[var(--shadow-m3-elevation-2)] ${
                            isLiked
                              ? "bg-[var(--color-m3-primary)] text-[var(--color-m3-on-primary)]"
                              : "bg-[var(--color-m3-surface-variant)] text-[var(--color-m3-on-surface-variant)]"
                          }`}
                          title="Like"
                        >
                          <ThumbsUp className={`w-4 h-4 ${isLiked ? "fill-current" : ""}`} />
                        </button>
                        <button
                          onClick={(e) => handleDelete(e, item)}
                          aria-label={`Remove ${item.title} from watchlist`}
                          className="flex items-center justify-center p-3 bg-[var(--color-m3-error)] text-[var(--color-m3-on-error)] rounded-full hover:brightness-110 hover:scale-110 transition-all shadow-[var(--shadow-m3-elevation-2)]"
                          title="Remove"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    }
                  />
                </motion.div>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}
    </main>
  );
}
